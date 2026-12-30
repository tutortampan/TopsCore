/**
 * TopsCore LMS — Camp Sheet Translator (Parser & Exporter)
 * Bidirectional translator for LEMBAR_PENILAIAN_CAMP_XXX.xlsx <-> TopsCore Gradebook.
 * Supports Camp 130-134+ multi-block layouts, normalizes Excel date-formatted MIN/MAX
 * headers (e.g. 46167 -> "5/25", "2026-08-15" -> "8/15") and header typos.
 */

const SUBJECT_CODE_MAP = {
  1: {
    VOCABULARY: 'VOCABULARY',
    GRAMMAR: 'GRAMMAR',
    'BASIC ENGLISH': 'BASIC',
    SPEAKING: 'SPEAKING',
    STORYTELLING: 'STORYTELLING'
  },
  2: {
    VOCABULARY: 'VOCABULARY',
    GRAMMAR: 'GRAMMAR',
    GFS: 'GFS',
    SPEAKING: 'SPEAKING'
  },
  3: {
    VOCABULARY: 'VOCABULARY',
    GRAMMAR: 'GRAMMAR',
    PRONUNCIATION: 'PRONUNCIATION',
    SPEAKING: 'SPEAKING'
  }
};

const SUBJECT_PREFIX_MAP = {
  VOCABULARY: 'Vocab',
  GRAMMAR: 'Grammar',
  'BASIC ENGLISH': 'Basic',
  GFS: 'GFS',
  PRONUNCIATION: 'Pronunciation',
  SPEAKING: 'Speaking',
  STORYTELLING: 'Story'
};

export function normalizeHeaderText(val) {
  return String(val ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .replace(/PRONOUNCIATION/g, 'PRONUNCIATION')
    .replace(/VOCABULLARY/g, 'VOCABULARY')
    .replace(/CONPREHENSION/g, 'COMPREHENSION');
}

export function normalizeMinMaxToken(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'number' && val > 40000 && val < 60000) {
    // Excel serial date accidentally auto-formatted from "M/D" (e.g. 5/25 -> 46167)
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  }
  const s = String(val).replace(/\s+/g, '').trim();
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return `${parseInt(isoMatch[2], 10)}/${parseInt(isoMatch[3], 10)}`;
  }
  return s;
}

export function normalizeNis(val) {
  return String(val ?? '').replace(/[^a-zA-Z0-9]/g, '').trim();
}

export function normalizeStudentName(val) {
  return String(val ?? '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function parseNumericScore(val) {
  if (val == null || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const s = String(val).trim();
  if (!s || /^(-|—|#N\/A|#REF!|#DIV\/0!|#VALUE!)$/i.test(s)) return null;
  const num = Number(s.replace(/,/g, '.'));
  return Number.isFinite(num) ? num : null;
}

function canonicalSubjectName(raw) {
  const norm = normalizeHeaderText(raw);
  if (!norm) return null;
  if (norm.includes('VOCAB')) return 'VOCABULARY';
  if (norm.includes('GRAMMAR')) return 'GRAMMAR';
  if (norm.includes('BASIC')) return 'BASIC ENGLISH';
  if (norm === 'GFS' || norm.includes('GRAMMAR FOR SPEAKING')) return 'GFS';
  if (norm.includes('PRONUNCIATION')) return 'PRONUNCIATION';
  if (norm.includes('SPEAKING')) return 'SPEAKING';
  if (norm.includes('STORY')) return 'STORYTELLING';
  return null;
}

function canonicalSlotKey(subjName, rawSub) {
  const s = normalizeHeaderText(rawSub);
  if (!s) return null;
  if (s === 'PT' || s === 'PRE-TEST' || s === 'PRETEST') return 'PT';
  if (s === 'PRACTICE' || s === 'PRAC') return 'PRAC';
  const subj = canonicalSubjectName(subjName);
  const isPeriodicU = ['GRAMMAR', 'SPEAKING', 'BASIC', 'BASIC ENGLISH', 'GFS', 'PRONUNCIATION'].includes(subj);
  if (s === '1' || s === 'EX1' || s === 'EX-1' || s === 'U1' || (!isPeriodicU && s === 'W1')) return 'EX1';
  if (s === '2' || s === 'EX2' || s === 'EX-2' || s === 'U2' || (!isPeriodicU && s === 'W2')) return 'EX2';
  if (s === '3' || s === 'EX3' || s === 'EX-3' || s === 'U3' || (!isPeriodicU && s === 'W3')) return 'EX3';
  if (s === '4' || s === 'EX4' || s === 'EX-4' || (!isPeriodicU && s === 'W4')) return 'EX4';
  return null;
}

const TEMPLATE_DUMMY_NAMES = new Set(['reni', 'reny', 'elysa', 'yayak', 'yayayk', 'lehun']);
function isTemplateDummyName(name) {
  const clean = String(name || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  return TEMPLATE_DUMMY_NAMES.has(clean);
}

function findSheetByPatterns(wb, patterns) {
  const names = wb?.SheetNames || [];
  for (const pat of patterns) {
    const found = names.find(n => pat.test(normalizeHeaderText(n)));
    if (found) return found;
  }
  return null;
}

function parseDatabaseSheet(rows) {
  const out = [];
  let hdrIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const normRow = rows[i].map(normalizeHeaderText);
    if (normRow.includes('NIS') && normRow.some(c => c.includes('NAMA'))) {
      hdrIdx = i;
      break;
    }
  }
  if (hdrIdx < 0) return out;
  const hdr = rows[hdrIdx].map(normalizeHeaderText);
  const nisCol = hdr.indexOf('NIS');
  const nameCol = hdr.findIndex(c => c.includes('NAMA'));
  const tutorCol = hdr.findIndex(c => c === 'TUTOR');
  const phoneCol = hdr.findIndex(c => c.includes('WHATSAPP') || c.includes('HP') || c.includes('PHONE'));
  const progCol = hdr.findIndex(c => c === 'PROGRAM');

  for (let i = hdrIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const nis = normalizeNis(r[nisCol]);
    const name = String(r[nameCol] ?? '').trim();
    if (!name || /^#N\/A$/i.test(name) || isTemplateDummyName(name)) continue;
    out.push({
      nis,
      name,
      normName: normalizeStudentName(name),
      tutor: tutorCol >= 0 ? String(r[tutorCol] ?? '').trim() : '',
      phone: phoneCol >= 0 ? String(r[phoneCol] ?? '').trim() : '',
      program: progCol >= 0 ? String(r[progCol] ?? '').trim() : ''
    });
  }
  return out;
}

function parseNilaiTutorMateriSheet(rows) {
  const stepGrades = [];
  const warnings = [];
  let currentStep = null;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowJoined = row.slice(0, 5).map(normalizeHeaderText).join(' ');
    const stepMatch = rowJoined.match(/\b(1ST|2ND|3RD)\s*STEP\b/);
    if (stepMatch) {
      currentStep = stepMatch[1] === '1ST' ? 1 : (stepMatch[1] === '2ND' ? 2 : 3);
      continue;
    }

    const normRow = row.map(normalizeHeaderText);
    const hasNameCol = normRow.some(c => c === 'NAMA' || c === 'NAMA PESERTA');
    const hasNisCol = normRow.some(c => c === 'NIS' || c === 'NO. INDUK');
    if (!hasNameCol || !hasNisCol) continue;

    // Found a step block header row!
    const step = currentStep || 1;
    const nisCol = normRow.findIndex(c => c === 'NIS' || c === 'NO. INDUK');
    const nameCol = normRow.findIndex(c => c === 'NAMA' || c === 'NAMA PESERTA');
    const subRow = rows[i + 1] || [];
    const minMaxRow = rows[i + 2] || [];

    // Forward-fill subject group headers across merged cells
    const colSpecs = [];
    let activeSubj = null;
    const maxCols = Math.max(row.length, subRow.length);
    for (let c = Math.max(nisCol, nameCol) + 1; c < maxCols; c++) {
      const topNorm = normalizeHeaderText(row[c]);
      if (topNorm === 'TOTAL') {
        activeSubj = null;
        continue;
      }
      const detectedSubj = canonicalSubjectName(row[c]);
      if (detectedSubj) activeSubj = detectedSubj;
      if (!activeSubj) continue;

      const slotKey = canonicalSlotKey(activeSubj, subRow[c]);
      if (!slotKey) continue;

      const subjectCode = SUBJECT_CODE_MAP[step]?.[activeSubj];
      const prefix = SUBJECT_PREFIX_MAP[activeSubj];
      if (!subjectCode || !prefix) continue;

      const minMaxText = normalizeMinMaxToken(minMaxRow[c]);
      let targetMax = null;
      if (minMaxText.includes('/')) {
        const parts = minMaxText.split('/');
        targetMax = parseNumericScore(parts[1]);
      } else if (minMaxText.includes('-')) {
        const parts = minMaxText.split('-');
        targetMax = parseNumericScore(parts[1]);
      } else {
        targetMax = parseNumericScore(minMaxText);
      }

      colSpecs.push({
        colIndex: c,
        subjName: activeSubj,
        subjectCode,
        slotKey,
        colLabel: `${prefix} ${slotKey === 'PRAC' ? 'Practice' : slotKey}`,
        minMaxText,
        targetMax
      });
    }

    // Determine where student rows start (skip subRow and optional minMaxRow)
    let dataStart = i + 2;
    const checkMinMax = (rows[i + 2] || []).slice(0, 3).every(v => String(v ?? '').trim() === '');
    if (checkMinMax) dataStart = i + 3;

    for (let rIdx = dataStart; rIdx < rows.length; rIdx++) {
      const dr = rows[rIdx];
      const probe = dr.slice(0, 5).map(normalizeHeaderText).join(' ');
      if (/\b(1ST|2ND|3RD)\s*STEP\b/.test(probe)) {
        i = rIdx - 1;
        break;
      }
      const nis = normalizeNis(dr[nisCol]);
      const name = String(dr[nameCol] ?? '').trim();
      if (!name || /^#N\/A$/i.test(name) || isTemplateDummyName(name)) {
        // Stop if we hit 3 consecutive empty rows
        if (rIdx + 2 < rows.length && !rows[rIdx + 1]?.[nameCol] && !rows[rIdx + 2]?.[nameCol]) {
          i = rIdx;
          break;
        }
        continue;
      }

      const entries = [];
      for (const spec of colSpecs) {
        const score = parseNumericScore(dr[spec.colIndex]);
        if (score == null) continue;
        entries.push({
          stepLevel: step,
          subjName: spec.subjName,
          subjectCode: spec.subjectCode,
          slotKey: spec.slotKey,
          colLabel: spec.colLabel,
          rawScore: score,
          targetMax: spec.targetMax
        });
      }
      if (entries.length > 0) {
        stepGrades.push({
          stepLevel: step,
          nis,
          name,
          normName: normalizeStudentName(name),
          entries
        });
      }
      if (rIdx === rows.length - 1) i = rIdx;
    }
  }

  return { stepGrades, warnings };
}

function parseFinalExamSheet(rows) {
  const out = [];
  let hdrIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const normRow = rows[i].map(normalizeHeaderText);
    if (normRow.includes('NIS') && normRow.some(c => c.includes('NAMA'))) {
      hdrIdx = i;
      break;
    }
  }
  if (hdrIdx < 0) return out;

  const hdr = rows[hdrIdx].map(normalizeHeaderText);
  const nisCol = hdr.indexOf('NIS');
  const nameCol = hdr.findIndex(c => c.includes('NAMA'));
  const examinerCol = hdr.findIndex(c => c.includes('PENGUJI'));
  const repeatCol = hdr.findIndex(c => c.includes('MENGULANG'));

  // Fluency/Pronunciation/Grammar appear twice: first for Examiner, second for Tutor
  const fluencyCols = hdr.reduce((acc, c, idx) => (c === 'FLUENCY' ? [...acc, idx] : acc), []);
  const pronCols = hdr.reduce((acc, c, idx) => (c === 'PRONUNCIATION' ? [...acc, idx] : acc), []);
  const grammarCols = hdr.reduce((acc, c, idx) => (c === 'GRAMMAR' ? [...acc, idx] : acc), []);
  const ideaCol = hdr.findIndex(c => c === 'IDEA');
  const compCol = hdr.findIndex(c => c === 'COMPREHENSION');
  const pracCol = hdr.findIndex(c => c === 'NILAI PRACTICE');
  const finalPracCol = hdr.findIndex(c => c === 'FINAL SCORE PRACTICE');

  const startRow = (rows[hdrIdx + 1] || []).slice(0, 2).every(v => String(v ?? '').trim() === '') ? hdrIdx + 2 : hdrIdx + 1;
  for (let i = startRow; i < rows.length; i++) {
    const r = rows[i];
    const nis = normalizeNis(r[nisCol]);
    const name = String(r[nameCol] ?? '').trim();
    if (!name || /^#N\/A$/i.test(name) || isTemplateDummyName(name)) continue;

    const examinerName = examinerCol >= 0 ? String(r[examinerCol] ?? '').trim() : '';
    const repeatNote = repeatCol >= 0 ? String(r[repeatCol] ?? '').trim() : '';
    const exFlu = fluencyCols[0] != null ? parseNumericScore(r[fluencyCols[0]]) : null;
    const exPron = pronCols[0] != null ? parseNumericScore(r[pronCols[0]]) : null;
    const exIdea = ideaCol >= 0 ? parseNumericScore(r[ideaCol]) : null;
    const exGram = grammarCols[0] != null ? parseNumericScore(r[grammarCols[0]]) : null;
    const tuFlu = fluencyCols[1] != null ? parseNumericScore(r[fluencyCols[1]]) : null;
    const tuPron = pronCols[1] != null ? parseNumericScore(r[pronCols[1]]) : null;
    const tuGram = grammarCols[1] != null ? parseNumericScore(r[grammarCols[1]]) : null;
    const tuComp = compCol >= 0 ? parseNumericScore(r[compCol]) : null;
    const prac = pracCol >= 0 ? parseNumericScore(r[pracCol]) : null;
    const finalPrac = finalPracCol >= 0 ? parseNumericScore(r[finalPracCol]) : null;

    const hasAnyScore = [exFlu, exPron, exIdea, exGram, tuFlu, tuPron, tuGram, tuComp, prac, finalPrac].some(v => v != null) || Boolean(examinerName);
    if (!hasAnyScore) continue;

    out.push({
      nis,
      name,
      normName: normalizeStudentName(name),
      examiner_name: examinerName || null,
      repeat_note: repeatNote || null,
      examiner_fluency: exFlu,
      examiner_pronunciation: exPron,
      examiner_idea: exIdea,
      examiner_grammar: exGram,
      tutor_fluency: tuFlu,
      tutor_pronunciation: tuPron,
      tutor_grammar: tuGram,
      tutor_comprehension: tuComp,
      practice_score: prac,
      final_practice_score: finalPrac
    });
  }
  return out;
}

export function parseCampWorkbook(wb, XLSXLib) {
  const sheetNames = wb?.SheetNames || [];
  const dbSheetName = findSheetByPatterns(wb, [/^DATABASE$/]);
  const nilaiSheetName = findSheetByPatterns(wb, [/NILAI TUTOR MATERI/]);
  const examSheetName = findSheetByPatterns(wb, [/LEMBAR NILAI EXAM/]);

  const toRows = (name) => name ? XLSXLib.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' }) : [];

  const databaseRows = parseDatabaseSheet(toRows(dbSheetName));
  const { stepGrades, warnings } = parseNilaiTutorMateriSheet(toRows(nilaiSheetName));
  const finalExams = parseFinalExamSheet(toRows(examSheetName));

  // Guess batch number from NIS prefix (e.g. 134012 -> 134)
  let batchGuess = '';
  const firstNis = databaseRows[0]?.nis || stepGrades[0]?.nis || finalExams[0]?.nis || '';
  if (/^\d{6}$/.test(firstNis)) batchGuess = firstNis.slice(0, 3);

  return {
    meta: {
      sheetNames,
      dbSheetName,
      nilaiSheetName,
      examSheetName,
      batchGuess
    },
    databaseRows,
    stepGrades,
    finalExams,
    warnings
  };
}

export function buildCampWorkbook(students, opts, XLSXLib) {
  const wb = XLSXLib.utils.book_new();
  const sorted = [...(students || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

  // 1. DATABASE sheet
  const dbRows = [['NO', 'NIS', 'Nama Peserta', 'Tutor', 'Nomor Whatsapp', 'Program']];
  sorted.forEach((s, idx) => {
    dbRows.push([
      idx + 1,
      s.nis || '',
      s.name || '',
      s.pic_name || '',
      s.phone && s.phone !== '—' ? s.phone : '',
      s.progName || 'Camp'
    ]);
  });
  const wsDb = XLSXLib.utils.aoa_to_sheet(dbRows);
  XLSXLib.utils.book_append_sheet(wb, wsDb, 'DATABASE');

  // 2. NILAI TUTOR MATERI (1ST, 2ND, 3RD STEP stacked following Camp 134 layout)
  const nilaiRows = [];
  const getAcademicScore = (s, step, subjCodes, slotKey) => {
    const codes = Array.isArray(subjCodes) ? subjCodes : [subjCodes];
    const slots = slotKey === 'PRAC' ? ['PRAC', 'PRACTICE'] : [slotKey];
    for (const code of codes) {
      for (const sl of slots) {
        const rec = s.academicMap?.get?.(`${step}:${code}:${sl}`);
        if (rec && rec.raw_score != null) return Number(rec.raw_score);
      }
    }
    return '';
  };

  const stepConfigs = [
    {
      title: '1ST STEP',
      step: 1,
      fourthLabel: 'BASIC ENGLISH',
      fourthCodes: ['BASIC', 'BASIC ENGLISH', 'CAMP-1BASIC'],
      fourthMinMax: ['60-100', '60-100'],
      gramMinMax: [25, '8/15', '12/20'],
      vocabMinMax: [30, '60/90', '120/210', '180/300', '240/450'],
      speakingSlots: ['PT', 'EX1', 'EX2', 'PRAC'],
      speakingSubs: ['PT', 1, 2, 'Practice'],
      speakingMinMax: ['5/25', '10/25', '10/25', '']
    },
    {
      title: '2ND STEP',
      step: 2,
      fourthLabel: 'GFS',
      fourthCodes: ['GFS', 'CAMP-2GFS'],
      fourthMinMax: ['', ''],
      gramMinMax: ['10/30', '', '17/30'],
      vocabMinMax: [50, '75/120', '155/280', '235/440', '315/600'],
      speakingSlots: ['PT', 'EX1', 'EX2'],
      speakingSubs: ['PT', 1, 2],
      speakingMinMax: ['5/25', '12/25', '12/25']
    },
    {
      title: '3RD STEP',
      step: 3,
      fourthLabel: 'PRONUNCIATION',
      fourthCodes: ['PRONUNCIATION', 'CAMP-3PRON'],
      fourthMinMax: ['10/25', '10/25'],
      gramMinMax: [15, '', '8/15'],
      vocabMinMax: ['', '90/150', '215/400', '340/650', '415/800'],
      speakingSlots: ['EX1', 'EX2', 'EX3'],
      speakingSubs: [1, 2, 3],
      speakingMinMax: ['15/25', '15/25', '15/25']
    }
  ];

  stepConfigs.forEach((cfg, sIdx) => {
    if (sIdx > 0) nilaiRows.push([]);
    nilaiRows.push([cfg.title]);
    nilaiRows.push(['NO', 'NO. INDUK', 'NAMA', 'VOCABULARY', '', '', '', '', 'GRAMMAR', '', '', cfg.fourthLabel, '', 'SPEAKING']);
    nilaiRows.push(['', '', '', 'PT', 1, 2, 3, 4, 'PT', 1, 2, 1, 2, ...cfg.speakingSubs]);
    nilaiRows.push(['', '', '', ...cfg.vocabMinMax, ...cfg.gramMinMax, ...cfg.fourthMinMax, ...cfg.speakingMinMax]);

    sorted.forEach((s, idx) => {
      const st = cfg.step;
      nilaiRows.push([
        idx + 1,
        s.nis || '',
        s.name || '',
        getAcademicScore(s, st, ['VOCABULARY', `CAMP-${st}VOCAB`], 'PT'),
        getAcademicScore(s, st, ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX1'),
        getAcademicScore(s, st, ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX2'),
        getAcademicScore(s, st, ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX3'),
        getAcademicScore(s, st, ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX4'),
        getAcademicScore(s, st, ['GRAMMAR', `CAMP-${st}GRAMMAR`], 'PT'),
        getAcademicScore(s, st, ['GRAMMAR', `CAMP-${st}GRAMMAR`], 'EX1'),
        getAcademicScore(s, st, ['GRAMMAR', `CAMP-${st}GRAMMAR`], 'EX2'),
        getAcademicScore(s, st, cfg.fourthCodes, 'EX1'),
        getAcademicScore(s, st, cfg.fourthCodes, 'EX2'),
        ...cfg.speakingSlots.map(slot => getAcademicScore(s, st, ['SPEAKING', `CAMP-${st}SPEAK`], slot))
      ]);
    });
  });

  const wsNilai = XLSXLib.utils.aoa_to_sheet(nilaiRows);
  XLSXLib.utils.book_append_sheet(wb, wsNilai, 'NILAI TUTOR MATERI');

  // 3. LEMBAR NILAI EXAM
  const examRows = [
    ['PENILAIAN FINAL EXAM CAMP'],
    ['', '', '', 'EXAMINER', '', '', '', '', '', 'TUTOR SPEAKING'],
    ['NIS', 'NAMA', 'PENGUJI', 'MENGULANG/ TIDAK', 'FLUENCY', 'PRONUNCIATION', 'IDEA', 'GRAMMAR', 'TOTAL NILAI', 'FLUENCY', 'PRONUNCIATION', 'GRAMMAR', 'COMPREHENSION', 'TOTAL NILAI TUTOR', 'NILAI PRACTICE', 'FINAL SCORE PRACTICE'],
    ['', '', '', '', '1 - 25 POINT', '1 - 25 POINT', '1 - 25 POINT', '1 - 25 POINT', '', '1 - 25 POINT', '1 - 25 POINT', '1 - 25 POINT', '1 - 25 POINT', '', '', '']
  ];
  sorted.forEach((s) => {
    const fe = s.finalExam || {};
    const exTotal = [fe.examiner_fluency, fe.examiner_pronunciation, fe.examiner_idea, fe.examiner_grammar]
      .reduce((sum, v) => sum + (Number(v) || 0), 0);
    const tuTotal = [fe.tutor_fluency, fe.tutor_pronunciation, fe.tutor_grammar, fe.tutor_comprehension]
      .reduce((sum, v) => sum + (Number(v) || 0), 0);
    examRows.push([
      s.nis || '',
      s.name || '',
      fe.examiner_name || '',
      s.is_repeat ? (s.original_batch_name ? `Repeat (${s.original_batch_name})` : 'Repeat') : '',
      fe.examiner_fluency ?? '',
      fe.examiner_pronunciation ?? '',
      fe.examiner_idea ?? '',
      fe.examiner_grammar ?? '',
      exTotal || '',
      fe.tutor_fluency ?? '',
      fe.tutor_pronunciation ?? '',
      fe.tutor_grammar ?? '',
      fe.tutor_comprehension ?? '',
      tuTotal || '',
      fe.practice_score ?? '',
      fe.final_practice_score ?? ''
    ]);
  });
  const wsExam = XLSXLib.utils.aoa_to_sheet(examRows);
  XLSXLib.utils.book_append_sheet(wb, wsExam, 'LEMBAR NILAI EXAM');

  return wb;
}

function isStudentInactiveRecord(s) {
  return s?.is_active === false || String(s?.program_status || '').toUpperCase() === 'INACTIVE';
}

function matchStudents(parsed, students, currentBatchId = '') {
  const byNis = new Map();
  const byNameInBatch = new Map();
  const byNameCrossBatch = new Map();

  const isInBatch = (s) => !currentBatchId || s.batch_id === currentBatchId || s.original_batch_id === currentBatchId;
  // Priority: active in-batch -> inactive in-batch -> active cross-batch/repeat -> inactive cross-batch
  const ordered = [...(students || [])].sort((a, b) => {
    const aRank = (isInBatch(a) ? 0 : 2) + (isStudentInactiveRecord(a) ? 1 : 0);
    const bRank = (isInBatch(b) ? 0 : 2) + (isStudentInactiveRecord(b) ? 1 : 0);
    return aRank - bRank;
  });

  ordered.forEach(s => {
    const nis = normalizeNis(s.nis);
    if (nis && !byNis.has(nis)) byNis.set(nis, s);
    const nm = normalizeStudentName(s.name);
    if (nm) {
      if (isInBatch(s) && !byNameInBatch.has(nm)) byNameInBatch.set(nm, s);
      if (!byNameCrossBatch.has(nm)) byNameCrossBatch.set(nm, s);
    }
  });

  const findMatch = (nis, normName) => {
    if (nis && byNis.has(nis)) return byNis.get(nis);
    if (normName && byNameInBatch.has(normName)) return byNameInBatch.get(normName);
    if (normName && byNameCrossBatch.has(normName)) return byNameCrossBatch.get(normName);
    return null;
  };

  const matchedStepRows = [];
  const matchedInactiveNames = new Set();
  const matchedRepeatNames = new Set();
  const unmatchedNames = new Set();
  const recordMatchMeta = (stu) => {
    const label = `${stu.name}${stu.nis ? ` (${stu.nis})` : ''}`;
    if (currentBatchId && stu.batch_id && stu.batch_id !== currentBatchId) {
      matchedRepeatNames.add(`${label}${stu.batchName ? ` -> ${stu.batchName}` : ''}`);
    } else if (isStudentInactiveRecord(stu)) {
      matchedInactiveNames.add(label);
    }
  };

  parsed.stepGrades.forEach(row => {
    const stu = findMatch(row.nis, row.normName);
    if (stu) {
      matchedStepRows.push({ student: stu, ...row });
      recordMatchMeta(stu);
    } else {
      unmatchedNames.add(`${row.name}${row.nis ? ` (${row.nis})` : ''}`);
    }
  });

  const matchedExamRows = [];
  parsed.finalExams.forEach(row => {
    const stu = findMatch(row.nis, row.normName);
    if (stu) {
      matchedExamRows.push({ student: stu, ...row });
      recordMatchMeta(stu);
    } else {
      unmatchedNames.add(`${row.name}${row.nis ? ` (${row.nis})` : ''}`);
    }
  });

  return {
    matchedStepRows,
    matchedExamRows,
    matchedInactiveList: [...matchedInactiveNames],
    matchedRepeatList: [...matchedRepeatNames],
    unmatchedList: [...unmatchedNames]
  };
}

const CAMP_SHEET_LINKS_SETTING_KEY = 'camp_batch_sheet_links';
let _sheetLinksCache = null;

export function extractGoogleSheetId(urlOrId) {
  const s = String(urlOrId || '').trim();
  if (!s) return '';
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(s)) return s;
  return '';
}

export async function loadCampBatchSheetLinks(sb, force = false) {
  if (_sheetLinksCache && !force) return _sheetLinksCache;
  if (!sb) return {};
  try {
    const { data, error } = await sb
      .from('site_settings')
      .select('key, value')
      .eq('key', CAMP_SHEET_LINKS_SETTING_KEY)
      .maybeSingle();
    if (error) throw error;
    const parsed = data?.value ? (typeof data.value === 'string' ? JSON.parse(data.value) : data.value) : {};
    _sheetLinksCache = parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    console.warn('loadCampBatchSheetLinks error:', err);
    _sheetLinksCache = _sheetLinksCache || {};
  }
  return _sheetLinksCache;
}

export async function saveCampBatchSheetLink(sb, batchKey, batchName, url, extraLinks = null) {
  if (!sb || !batchKey) return null;
  const current = await loadCampBatchSheetLinks(sb);
  const existing = current?.[batchKey] || {};
  const mergedLinks = extraLinks
    ? {
        attendance: {
          1: String(extraLinks?.attendance?.[1] ?? existing?.links?.attendance?.[1] ?? '').trim(),
          2: String(extraLinks?.attendance?.[2] ?? existing?.links?.attendance?.[2] ?? '').trim(),
          3: String(extraLinks?.attendance?.[3] ?? existing?.links?.attendance?.[3] ?? '').trim()
        }
      }
    : (existing.links || {
        attendance: { 1: '', 2: '', 3: '' }
      });
  const primaryUrl = String(url ?? existing.url ?? '').trim();
  const next = {
    ...current,
    [batchKey]: {
      url: primaryUrl,
      batchName: String(batchName || existing.batchName || ''),
      sheetId: extractGoogleSheetId(primaryUrl),
      links: mergedLinks,
      updatedAt: new Date().toISOString()
    }
  };
  const { error } = await sb
    .from('site_settings')
    .upsert({ key: CAMP_SHEET_LINKS_SETTING_KEY, value: JSON.stringify(next) }, { onConflict: 'key' });
  if (error) throw error;
  _sheetLinksCache = next;
  return next[batchKey];
}

import { ensureXlsxLoaded } from '../api.js?v=20261230_v726';
import { escapeHtml } from '../app.js?v=20261230_v726';

export async function openCampSheetTranslatorModal({ students, batchId, batchName, institutionId, programId, programName, levelId, sb, syncToSheets, clearAdminCache, showToast, onSaved, autoFetchFromLink = false }) {
  let XLSXLib;
  try {
    XLSXLib = await ensureXlsxLoaded();
  } catch (err) {
    showToast?.(err?.message || 'Excel library (XLSX) failed to load.', 'error');
    return;
  }

  const batchKey = String(batchId || batchName || 'ALL');
  const existing = document.getElementById('camp-sheet-translator-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'camp-sheet-translator-modal';
  modal.className = 'modal-overlay';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.75);-webkit-backdrop-filter: none;backdrop-filter: none;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;';

  const titleProgram = String(programName || 'Camp').toUpperCase();
  const titleBatch = String(batchName || 'All Batches').toUpperCase();

  modal.innerHTML = `
    <style>
      #camp-sheet-translator-modal .cst-box {
        background: var(--admin-surface-card);
        border: none;
        border-radius: 10px;
        width: 100%;
        max-width: 780px;
        max-height: 80vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: 0 20px 50px rgba(0,0,0,0.5);
        color: var(--admin-text-main);
        font-family: var(--font-sans, 'Inter', sans-serif);
      }
      #camp-sheet-translator-modal .cst-title-area {
        height: 40px;
        min-height: 40px;
        max-height: 40px;
        flex-shrink: 0;
        padding: 0 20px;
        background: var(--hdr-dark);
        border-bottom: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        box-sizing: border-box;
      }
      #camp-sheet-translator-modal .cst-title-text {
        font-size: 16px;
        font-weight: var(--fw-title);
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #FFFFFF;
        line-height: 1.2;
        text-align: left;
      }
      #camp-sheet-translator-modal .cst-body {
        padding: 10px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1 1 auto;
        box-sizing: border-box;
      }
      #camp-sheet-translator-modal .cst-card {
        padding: 10px;
        border-radius: 10px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-sizing: border-box;
      }
      #camp-sheet-translator-modal .cst-card-violet {
        border: none;
        background: var(--admin-surface-subtle);
      }
      #camp-sheet-translator-modal .cst-card-cyan {
        border: none;
        background: var(--admin-surface-subtle);
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
      }
      #camp-sheet-translator-modal .cst-card-neutral {
        border: none;
        background: var(--admin-surface-card);
      }
      #camp-sheet-translator-modal .cst-input {
        flex: 1;
        min-width: 240px;
        height: 30px;
        padding: 0 10px;
        border-radius: 10px;
        border: 1px solid var(--admin-input-border, rgba(255,255,255,0.16));
        background: var(--admin-input-bg, #111111);
        color: var(--admin-text-main, #f8fafc);
        font-size: 12px;
        box-sizing: border-box;
      }
      #camp-sheet-translator-modal .cst-input:focus {
        outline: none;
        border-color: var(--admin-input-focus-border);
      }
      #camp-sheet-translator-modal .cst-panel-btn {
        height: 30px;
        line-height: 1;
        padding: 0 10px;
        font-size: 12px;
        font-weight: var(--fw-strong, 700);
        border-radius: 10px;
        cursor: pointer;
        white-space: nowrap;
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
        transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        transform: none !important;
      }
      #camp-sheet-translator-modal .cst-panel-btn-violet-ghost {
        background: var(--quad-d);
        border: none;
        color: #FFFFFF;
      }
      #camp-sheet-translator-modal .cst-panel-btn-violet-ghost:hover {
        background: var(--quad-d);
        color: #FFFFFF;
        box-shadow: none;
      }
      #camp-sheet-translator-modal .cst-panel-btn-violet-solid {
        background: var(--quad-d);
        border: none;
        color: #FFFFFF;
      }
      #camp-sheet-translator-modal .cst-panel-btn-violet-solid:hover {
        background: var(--quad-d);
        box-shadow: none;
      }
      #camp-sheet-translator-modal .cst-panel-btn-cyan {
        background: var(--quad-c);
        border: none;
        color: #FFFFFF;
      }
      #camp-sheet-translator-modal .cst-panel-btn-cyan:hover {
        background: var(--quad-c);
        color: #FFFFFF;
        box-shadow: none;
      }
      #camp-sheet-translator-modal .cst-panel-btn-neutral {
        background: var(--dark-chrome);
        border: none;
        color: #FFFFFF;
      }
      #camp-sheet-translator-modal .cst-panel-btn-neutral:hover {
        background: var(--dark-chrome);
      }
      #camp-sheet-translator-modal .cst-preview-box {
        font-size: 12px;
        line-height: 1.5;
        color: var(--admin-text-muted, #94a3b8);
        background: var(--admin-surface-subtle, #0d1424);
        border: 1px solid var(--admin-border-subtle, rgba(255,255,255,0.12));
        border-radius: 10px;
        padding: 10px;
        min-height: 60px;
        box-sizing: border-box;
      }
      #camp-sheet-translator-modal .cst-cta-area {
        height: 50px;
        min-height: 50px;
        max-height: 50px;
        flex-shrink: 0;
        padding: 10px 20px;
        border-top: none;
        background: var(--admin-surface-subtle);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        box-sizing: border-box;
      }
      #camp-sheet-translator-modal .cst-cta-btn {
        height: 30px;
        min-height: 30px;
        line-height: 30px;
        padding: 0 20px;
        font-size: 12px;
        font-weight: var(--fw-strong);
        text-transform: uppercase;
        border-radius: 10px;
        border: none;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transform: none !important;
        box-sizing: border-box;
      }
      #camp-sheet-translator-modal .cst-cta-close {
        background: var(--grade-e);
        color: #FFFFFF;
      }
      #camp-sheet-translator-modal .cst-cta-apply {
        background: var(--grade-a);
        color: #FFFFFF;
      }
      #camp-sheet-translator-modal .cst-cta-apply:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      body.admin-body[data-theme="light"] #camp-sheet-translator-modal .cst-card-violet {
        background: var(--admin-surface-subtle);
        border: none;
      }
      body.admin-body[data-theme="light"] #camp-sheet-translator-modal .cst-card-cyan {
        background: var(--admin-surface-subtle);
        border: none;
      }
    </style>
    <div class="cst-box">
      <div class="cst-title-area">
        <div class="cst-title-text">SYNC GRADES &amp; ATTENDANCE (${escapeHtml(titleProgram)} — ${escapeHtml(titleBatch)})</div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="8" y1="13" x2="16" y2="13"></line>
          <line x1="8" y1="17" x2="16" y2="17"></line>
        </svg>
      </div>

      <div class="cst-body">
        <div class="cst-card cst-card-violet">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="font-size:14px;font-weight:var(--fw-strong);color:var(--quad-d);">Grades Google Sheet Link (${escapeHtml(batchName || 'Selected Batch')})</div>
            <span id="cst-link-status" style="font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted);">Loading saved links...</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <input type="url" id="cst-sheet-url-input" class="cst-input" placeholder="Grades Sheet URL — 1 file per batch (https://docs.google.com/spreadsheets/d/...)" />
            <button type="button" id="cst-save-link-btn" class="cst-panel-btn cst-panel-btn-violet-ghost">Save Links</button>
            <button type="button" id="cst-fetch-link-btn" class="cst-panel-btn cst-panel-btn-violet-ghost">Fetch &amp; Compare</button>
          </div>
          <details id="cst-multi-links-panel" open style="padding-top:10px;border-top:1px solid var(--admin-border-subtle);">
            <summary style="cursor:pointer;font-size:12px;font-weight:var(--fw-strong);color:var(--quad-c);user-select:none;">Attendance Sheet Links (1<sup style="font-size:0.75em;vertical-align:super;line-height:0;">st</sup> / 2<sup style="font-size:0.75em;vertical-align:super;line-height:0;">nd</sup> / 3<sup style="font-size:0.75em;vertical-align:super;line-height:0;">rd</sup> Step)</summary>
            <div style="display:grid;gap:6px;margin-top:10px;">
              <label style="display:grid;grid-template-columns:40px 1fr;gap:6px;align-items:center;font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted);">
                <span>1<sup style="font-size:0.75em;vertical-align:super;line-height:0;">st</sup></span>
                <input type="url" id="cst-link-att-1" class="cst-input" style="height:30px;font-size:12px;" placeholder="1st Step Attendance Sheet URL" />
              </label>
              <label style="display:grid;grid-template-columns:40px 1fr;gap:6px;align-items:center;font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted);">
                <span>2<sup style="font-size:0.75em;vertical-align:super;line-height:0;">nd</sup></span>
                <input type="url" id="cst-link-att-2" class="cst-input" style="height:30px;font-size:12px;" placeholder="2nd Step Attendance Sheet URL" />
              </label>
              <label style="display:grid;grid-template-columns:40px 1fr;gap:6px;align-items:center;font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted);">
                <span>3<sup style="font-size:0.75em;vertical-align:super;line-height:0;">rd</sup></span>
                <input type="url" id="cst-link-att-3" class="cst-input" style="height:30px;font-size:12px;" placeholder="3rd Step Attendance Sheet URL" />
              </label>
            </div>
          </details>
        </div>

        <div class="cst-card cst-card-neutral">
          <div style="font-size:14px;font-weight:var(--fw-strong,700);color:var(--admin-text-main, #111111);">Sync Scope (Sheets ↔ System)</div>
          <div class="room-cst-check-grid" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;font-size:12px;color:var(--admin-text-main, #111111);align-items:center;">
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;color:var(--quad-c);font-weight:var(--fw-strong);white-space:nowrap;"><input type="checkbox" id="cst-chk-students" checked style="accent-color:var(--quad-c);margin:0;" /> Student Data (NIS / WA)</label>
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;"><input type="checkbox" id="cst-chk-grammar" checked style="accent-color:var(--primary-tactical,#0369a1);margin:0;" /> Grammar</label>
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;"><input type="checkbox" id="cst-chk-speaking" checked style="accent-color:var(--primary-tactical,#0369a1);margin:0;" /> Speaking</label>
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;"><input type="checkbox" id="cst-chk-fourth" checked style="accent-color:var(--primary-tactical,#0369a1);margin:0;" /> Basic / GFS / Pronunciation</label>
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;"><input type="checkbox" id="cst-chk-exam" checked style="accent-color:var(--primary-tactical,#0369a1);margin:0;" /> Final Exam</label>
          </div>
          <div id="cst-preview-box" class="cst-preview-box" style="display:grid;gap:10px;">
            <div style="border:none;border-radius:10px;padding:10px;background:var(--admin-surface-card);">
              <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--quad-d);margin-bottom:4px;">PULL (Google Sheets → System)</div>
              <div id="cst-pull-status" style="font-size:12px;color:var(--admin-text-muted);">Checking Google Sheet...</div>
            </div>
            <div style="border:none;border-radius:10px;padding:10px;background:var(--admin-surface-card);">
              <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--quad-c);margin-bottom:4px;">PUSH (System / CBT → Google Sheets)</div>
              <div id="cst-push-status" style="font-size:12px;color:var(--admin-text-muted);">Checking system scores...</div>
            </div>
          </div>
        </div>
      </div>

      <div class="cst-cta-area">
        <button type="button" id="cst-close-btn" class="cst-cta-btn cst-cta-close">CANCEL</button>
        <button type="button" id="cst-apply-btn" class="cst-cta-btn cst-cta-apply">SYNC</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const onCstEsc = (e) => { if (e.key === 'Escape') closeModal(); };
  const closeModal = () => {
    document.removeEventListener('keydown', onCstEsc);
    modal.remove();
  };
  document.addEventListener('keydown', onCstEsc);
  modal.querySelector('#cst-close-btn').onclick = closeModal;
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };

  const runPushToSheet = async () => {
    const sheetId = extractGoogleSheetId(urlInput.value.trim());
    if (!sheetId) {
      showToast?.('Please paste or save a valid Google Sheets URL first.', 'warning');
      urlInput.focus();
      return { ok: false, skipped: true };
    }
    if (typeof syncToSheets !== 'function') {
      showToast?.('Google Sheets sync bridge is unavailable.', 'error');
      return { ok: false, skipped: true };
    }
    try {
        const readVal = (s, step, codes, slot) => {
          const slots = slot === 'PRAC' ? ['PRAC', 'PRACTICE'] : [slot];
          for (const c of codes) {
            for (const sl of slots) {
              const rec = s.academicMap?.get?.(`${step}:${c}:${sl}`);
              if (rec && rec.raw_score != null) return Number(rec.raw_score);
            }
          }
          return null;
        };
        const rowsByStep = { '1': [], '2': [], '3': [] };
        const allPushStudents = await getAllBatchStudentsIncludingInactive(currentParsed || {});
        for (const s of allPushStudents) {
          if (!s.academicMap) continue;
          for (const st of [1, 2, 3]) {
            const values = {};
            const mapPairs = [
              ['Vocab PT', ['VOCABULARY', `CAMP-${st}VOCAB`], 'PT'],
              ['Vocab EX1', ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX1'],
              ['Vocab EX2', ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX2'],
              ['Vocab EX3', ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX3'],
              ['Vocab EX4', ['VOCABULARY', `CAMP-${st}VOCAB`], 'EX4'],
              ['Grammar PT', ['GRAMMAR', `CAMP-${st}GRAMMAR`], 'PT'],
              ['Grammar EX1', ['GRAMMAR', `CAMP-${st}GRAMMAR`], 'EX1'],
              ['Grammar EX2', ['GRAMMAR', `CAMP-${st}GRAMMAR`], 'EX2'],
              ['Speaking PT', ['SPEAKING', `CAMP-${st}SPEAK`], 'PT'],
              ['Speaking EX1', ['SPEAKING', `CAMP-${st}SPEAK`], 'EX1'],
              ['Speaking EX2', ['SPEAKING', `CAMP-${st}SPEAK`], 'EX2'],
              ['Speaking EX3', ['SPEAKING', `CAMP-${st}SPEAK`], 'EX3'],
              ['Speaking Practice', ['SPEAKING', `CAMP-${st}SPEAK`], 'PRAC']
            ];
            if (st === 1) {
              mapPairs.push(['Basic EX1', ['BASIC', 'BASIC ENGLISH', 'CAMP-1BASIC'], 'EX1']);
              mapPairs.push(['Basic EX2', ['BASIC', 'BASIC ENGLISH', 'CAMP-1BASIC'], 'EX2']);
            } else if (st === 2) {
              mapPairs.push(['GFS EX1', ['GFS', 'CAMP-2GFS'], 'EX1']);
              mapPairs.push(['GFS EX2', ['GFS', 'CAMP-2GFS'], 'EX2']);
            } else if (st === 3) {
              mapPairs.push(['Pronunciation EX1', ['PRONUNCIATION', 'CAMP-3PRON'], 'EX1']);
              mapPairs.push(['Pronunciation EX2', ['PRONUNCIATION', 'CAMP-3PRON'], 'EX2']);
            }
            mapPairs.forEach(([label, codes, slot]) => {
              const v = readVal(s, st, codes, slot);
              if (v !== null) values[label] = v;
            });
            if (Object.keys(values).length > 0) {
              rowsByStep[String(st)].push({ nis: s.nis || '', name: s.name || '', values });
            }
          }
        }
        const res = await syncToSheets('pushCampSheetValues', { spreadsheetId: sheetId, rowsByStep }, { timeoutMs: 30000 });
        if (!res?.ok) throw new Error(res?.error || 'GAS pushCampSheetValues failed (redeploy Code.js if not yet deployed)');
        showToast?.(`Pushed ${res.updatedCells || 0} cells (${res.matchedRows || 0} student rows) to Google Sheet!`, 'success');
        return { ok: true, updatedCells: res.updatedCells || 0, matchedRows: res.matchedRows || 0 };
      } catch (err) {
        console.error('Push to Sheet Link error:', err);
        showToast?.('Push failed: ' + err.message, 'error');
        return { ok: false, error: err.message };
      }
  };

  let currentParsed = null;
  let currentMatched = null;
  const previewBox = modal.querySelector('#cst-preview-box');
  const applyBtn = modal.querySelector('#cst-apply-btn');
  const urlInput = modal.querySelector('#cst-sheet-url-input');
  const linkStatus = modal.querySelector('#cst-link-status');
  const saveLinkBtn = modal.querySelector('#cst-save-link-btn');
  const fetchLinkBtn = modal.querySelector('#cst-fetch-link-btn');

  let _mergedStudentsCache = null;
  const getAllBatchStudentsIncludingInactive = async (parsed) => {
    if (_mergedStudentsCache) return _mergedStudentsCache;
    const mergedMap = new Map();
    (students || []).forEach(s => { if (s?.id) mergedMap.set(s.id, s); });
    if (sb) {
      try {
        const selectCols = 'id, name, nis, phone, batch_id, original_batch_id, is_repeat, program_id, is_active, program_status, deleted_at, batches!batch_id(name)';
        const queries = [];
        // Load ALL students in the same program/institution (including Alumni, Inactive, and Repeat across all batches)
        // so existing students are NEVER re-registered as duplicates on import.
        if (programId) {
          queries.push(sb.from('students').select(selectCols).eq('program_id', programId));
        } else if (institutionId) {
          queries.push(sb.from('students').select(selectCols).eq('institution_id', institutionId));
        } else if (batchId) {
          queries.push(sb.from('students').select(selectCols).eq('batch_id', batchId));
          queries.push(sb.from('students').select(selectCols).eq('original_batch_id', batchId));
        } else if (parsed?.meta?.batchGuess) {
          const { data: bRows } = await sb.from('batches').select('id, name').ilike('name', `%${parsed.meta.batchGuess}%`).limit(5);
          const bIds = (bRows || []).map(b => b.id).filter(Boolean);
          if (bIds.length > 0) {
            queries.push(sb.from('students').select(selectCols).in('batch_id', bIds));
            queries.push(sb.from('students').select(selectCols).in('original_batch_id', bIds));
          }
        }
        // Also pull cross-program NIS matches just in case a student transferred programs
        const sheetNisList = [...new Set([
          ...(parsed?.databaseRows || []).map(r => r.nis),
          ...(parsed?.stepGrades || []).map(r => r.nis),
          ...(parsed?.finalExams || []).map(r => r.nis)
        ].filter(Boolean))];
        if (sheetNisList.length > 0) {
          queries.push(sb.from('students').select(selectCols).in('nis', sheetNisList));
        }

        const results = await Promise.all(queries);
        results.forEach(({ data: dbStudents }) => {
          (dbStudents || []).forEach(ds => {
            if (!ds?.id || mergedMap.has(ds.id)) return;
            mergedMap.set(ds.id, {
              ...ds,
              batchName: ds.batches?.name || batchName || '',
              progName: programName || 'Camp'
            });
          });
        });
      } catch (err) {
        console.warn('Could not load inactive/repeat batch students:', err);
      }
    }
    _mergedStudentsCache = [...mergedMap.values()];
    // Hydrate academicMap from student_academic_assessments in chunks so PostgREST 1000-row cap never truncates
    if (sb && _mergedStudentsCache.length > 0) {
      try {
        const sIds = _mergedStudentsCache.map(x => x.id).filter(Boolean);
        const byStu = new Map();
        const chunkSize = 20;
        for (let ci = 0; ci < sIds.length; ci += chunkSize) {
          const chunk = sIds.slice(ci, ci + chunkSize);
          const { data: acadRows } = await sb
            .from('student_academic_assessments')
            .select('student_id, step_level, subject_code, assessment_key, raw_score, percentage')
            .in('student_id', chunk);
          (acadRows || []).forEach(ar => {
            if (!byStu.has(ar.student_id)) byStu.set(ar.student_id, new Map());
            byStu.get(ar.student_id).set(`${ar.step_level}:${ar.subject_code}:${ar.assessment_key}`, ar);
          });
        }
        _mergedStudentsCache.forEach(s => {
          const dbMap = byStu.get(s.id);
          if (!s.academicMap || typeof s.academicMap.get !== 'function') s.academicMap = new Map();
          if (dbMap) dbMap.forEach((val, key) => s.academicMap.set(key, val));
        });
      } catch (err) {
        console.warn('Could not hydrate academicMap for diff preview:', err);
      }
    }
    return _mergedStudentsCache;
  };

  const renderImportDiffPreview = () => {
    if (!currentParsed || !currentMatched) return;
    const includeStudents = Boolean(modal.querySelector('#cst-chk-students')?.checked);
    const includeGrammar = Boolean(modal.querySelector('#cst-chk-grammar')?.checked);
    const includeFourth = Boolean(modal.querySelector('#cst-chk-fourth')?.checked);
    const includeSpeaking = Boolean(modal.querySelector('#cst-chk-speaking')?.checked);
    const includeExam = Boolean(modal.querySelector('#cst-chk-exam')?.checked);

    const allowedSubj = new Set();
    if (includeGrammar) allowedSubj.add('GRAMMAR');
    if (includeFourth) { allowedSubj.add('BASIC ENGLISH'); allowedSubj.add('GFS'); allowedSubj.add('PRONUNCIATION'); }
    if (includeSpeaking) allowedSubj.add('SPEAKING');

    const lines = [];
    let totalChanges = 0;

    // 1. Student Data diff (new students & missing NIS/phone enrichments)
    if (includeStudents) {
      const newStudents = currentMatched.unmatchedList || [];
      if (newStudents.length > 0) {
        totalChanges += newStudents.length;
        lines.push(`<div style="color:var(--grade-c);"><b>+ ${newStudents.length} New Student(s):</b> ${newStudents.map(escapeHtml).join(', ')}</div>`);
      }
      const enriched = [];
      const seenEnr = new Set();
      (currentMatched.matchedDbRows || []).forEach(r => {
        const s = r.student;
        if (!s || s.deleted_at || seenEnr.has(s.id)) return;
        const fills = [];
        if (r.nis && !s.nis) fills.push('NIS');
        if (r.phone && (!s.phone || s.phone === '—')) fills.push('WA');
        if (fills.length > 0) {
          seenEnr.add(s.id);
          enriched.push(`${s.name} (${fills.join('/')})`);
        }
      });
      if (enriched.length > 0) {
        totalChanges += enriched.length;
        lines.push(`<div style="color:var(--quad-c);"><b>~ ${enriched.length} Student Info Update(s):</b> ${enriched.map(escapeHtml).join(', ')}</div>`);
      }
    }

    // 2. Final Exam diff
    if (includeExam) {
      const examFields = [
        'examiner_fluency', 'examiner_pronunciation', 'examiner_idea', 'examiner_grammar',
        'tutor_fluency', 'tutor_pronunciation', 'tutor_grammar', 'tutor_comprehension', 'practice_score'
      ];
      const changedExams = [];
      (currentMatched.matchedExamRows || []).forEach(r => {
        const prev = r.student?.finalExam || {};
        const diffs = examFields.filter(f => r[f] != null && r[f] !== '' && String(r[f]) !== String(prev[f] ?? ''));
        if (diffs.length > 0) changedExams.push(`${r.student?.name || r.name} (${diffs.length})`);
      });
      if (changedExams.length > 0) {
        totalChanges += changedExams.length;
        lines.push(`<div style="color:var(--grade-b);"><b>~ ${changedExams.length} Final Exam Update(s):</b> ${changedExams.map(escapeHtml).join(', ')}</div>`);
      }
    }

    // 3. Step Grade diff (for checked subjects)
    if (allowedSubj.size > 0) {
      const toDbSubjectCode = (e) => {
        const s = String(e?.subjName || '').toUpperCase().trim();
        if (s === 'BASIC ENGLISH') return 'BASIC';
        if (['GRAMMAR', 'SPEAKING', 'STORYTELLING', 'VOCABULARY', 'GFS', 'PRONUNCIATION'].includes(s)) return s;
        const c = String(e?.subjectCode || '').toUpperCase();
        if (c.includes('BASIC')) return 'BASIC';
        if (c.includes('GRAM')) return 'GRAMMAR';
        if (c.includes('SPEAK')) return 'SPEAKING';
        if (c.includes('STORY')) return 'STORYTELLING';
        if (c.includes('VOCAB')) return 'VOCABULARY';
        if (c.includes('GFS')) return 'GFS';
        if (c.includes('PRON')) return 'PRONUNCIATION';
        return s || c;
      };
      const slotFromEntry = (e) => {
        const sk = String(e.slotKey || '').toUpperCase().trim();
        if (sk === 'PT' || sk.includes('PRE')) return 'PT';
        if (sk === 'PRAC' || sk === 'PRACTICE') return 'PRACTICE';
        if (/^EX[1-4]$/.test(sk)) return sk.replace(/^EX/, 'U');
        const lbl = String(e.colLabel || '').toUpperCase();
        if (lbl.includes('PRACTICE')) return 'PRACTICE';
        if (/\bPT\b|PRE/.test(lbl)) return 'PT';
        const m = lbl.match(/(?:EX|EXP|W|U)\s*-?\s*([1-4])/);
        return m ? `U${m[1]}` : sk || lbl;
      };
      const changedByStep = { 1: 0, 2: 0, 3: 0 };
      const byStuTable = new Map();
      (currentMatched.matchedStepRows || []).forEach(r => {
        const entries = (r.entries || []).filter(e => allowedSubj.has(e.subjName));
        if (entries.length === 0) return;
        const acadMap = r.student?.academicMap;
        const diffs = [];
        for (const e of entries) {
          const subjCode = toDbSubjectCode(e);
          const slot = slotFromEntry(e);
          const altSlot = slot.replace(/^U([1-4])$/, 'EX$1');
          const wSlot = slot.replace(/^U([1-4])$/, 'W$1');
          const existing = acadMap?.get?.(`${r.stepLevel}:${subjCode}:${slot}`)
            || acadMap?.get?.(`${r.stepLevel}:${subjCode}:${altSlot}`)
            || acadMap?.get?.(`${r.stepLevel}:${subjCode}:${wSlot}`);
          const prevVal = existing && typeof existing === 'object' ? existing.raw_score : existing;
          const prevNum = prevVal != null && prevVal !== '' ? Math.round(Number(prevVal)) : null;
          const nextNum = Math.round(Number(e.rawScore));
          if (prevNum == null || prevNum !== nextNum) {
            diffs.push(`${e.colLabel}: ${prevNum ?? '—'} → ${nextNum}`);
          }
        }
        if (diffs.length > 0) {
          changedByStep[r.stepLevel] = (changedByStep[r.stepLevel] || 0) + 1;
          const stuKey = r.student?.id || r.student?.name || r.name;
          if (!byStuTable.has(stuKey)) {
            byStuTable.set(stuKey, { name: r.student?.name || r.name, 1: 0, 2: 0, 3: 0, titles: { 1: [], 2: [], 3: [] } });
          }
          const rec = byStuTable.get(stuKey);
          rec[r.stepLevel] += diffs.length;
          rec.titles[r.stepLevel].push(...diffs);
        }
      });
      const stepSum = changedByStep[1] + changedByStep[2] + changedByStep[3];
      if (stepSum > 0) {
        totalChanges += stepSum;
        const rowsHtml = [...byStuTable.values()]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(rec => {
            const cell = (lvl) => rec[lvl] > 0
              ? `<td style="text-align:center;padding:4px 8px;color:var(--grade-a);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;border-bottom:1px solid var(--admin-border-subtle);" title="${escapeHtml(rec.titles[lvl].join(' | '))}">${rec[lvl]}</td>`
              : `<td style="text-align:center;padding:4px 8px;color:var(--admin-text-muted);border-bottom:1px solid var(--admin-border-subtle);">—</td>`;
            return `<tr><td style="text-align:left;padding:4px 8px;color:var(--admin-text-main);white-space:nowrap;border-bottom:1px solid var(--admin-border-subtle);">${escapeHtml(rec.name)}</td>${cell(1)}${cell(2)}${cell(3)}</tr>`;
          }).join('');
        lines.push(`
          <div style="color:var(--grade-a);font-weight:var(--fw-strong);margin-bottom:4px;">~ ${stepSum} Step Grade Update(s) (1<sup style="font-size:0.75em;vertical-align:super;line-height:0;">st</sup>: ${changedByStep[1]} | 2<sup style="font-size:0.75em;vertical-align:super;line-height:0;">nd</sup>: ${changedByStep[2]} | 3<sup style="font-size:0.75em;vertical-align:super;line-height:0;">rd</sup>: ${changedByStep[3]})</div>
          <div style="max-height:140px;overflow-y:auto;border:1px solid var(--admin-border-subtle);border-radius:10px;">
            <table style="width:100%;border-collapse:separate;border-spacing:0;font-size:12px;">
              <thead style="position:sticky;top:0;background:var(--admin-header-bg);">
                <tr>
                  <th style="text-align:left;padding:4px 8px;color:#cccccc;font-weight:var(--fw-strong);border-bottom:1px solid var(--admin-border-subtle);">NAME</th>
                  <th style="text-align:center;padding:4px 8px;color:#cccccc;font-weight:var(--fw-strong);width:54px;border-bottom:1px solid var(--admin-border-subtle);">1<sup style="font-size:0.75em;vertical-align:super;line-height:0;text-transform:none;">st</sup></th>
                  <th style="text-align:center;padding:4px 8px;color:#cccccc;font-weight:var(--fw-strong);width:54px;border-bottom:1px solid var(--admin-border-subtle);">2<sup style="font-size:0.75em;vertical-align:super;line-height:0;text-transform:none;">nd</sup></th>
                  <th style="text-align:center;padding:4px 8px;color:#cccccc;font-weight:var(--fw-strong);width:54px;border-bottom:1px solid var(--admin-border-subtle);">3<sup style="font-size:0.75em;vertical-align:super;line-height:0;text-transform:none;">rd</sup></th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        `);
      }
    }

    if (totalChanges === 0) {
      previewBox.innerHTML = `<div style="color:var(--grade-a,#22c55e);font-weight:var(--fw-strong,700);display:flex;align-items:center;gap:6px;">No changes detected — data is already up to date.</div>`;
      applyBtn.disabled = true;
    } else {
      previewBox.innerHTML = `
        <div style="color:var(--admin-text-main,#f8fafc);font-weight:var(--fw-strong,700);margin-bottom:6px;">Changes ready to import (${totalChanges}):</div>
        <div style="display:flex;flex-direction:column;gap:4px;">${lines.join('')}</div>
      `;
      applyBtn.disabled = false;
    }
  };

  ['#cst-chk-students', '#cst-chk-grammar', '#cst-chk-fourth', '#cst-chk-speaking', '#cst-chk-exam'].forEach(sel => {
    modal.querySelector(sel)?.addEventListener('change', renderImportDiffPreview);
  });

  const renderParsedPreview = async (sourceLabel, buf) => {
    const wb = XLSXLib.read(buf, { type: 'array' });
    currentParsed = parseCampWorkbook(wb, XLSXLib);
    const allStudents = await getAllBatchStudentsIncludingInactive(currentParsed);
    currentMatched = matchStudents(currentParsed, allStudents, batchId);
    renderImportDiffPreview();
  };

  const fetchFromGoogleSheetUrl = async () => {
    const rawUrl = urlInput.value.trim();
    const sheetId = extractGoogleSheetId(rawUrl);
    if (!sheetId) {
      showToast?.('Please paste a valid Google Sheets URL first.', 'warning');
      urlInput.focus();
      return;
    }
    fetchLinkBtn.disabled = true;
    fetchLinkBtn.textContent = 'Fetching...';
    previewBox.innerHTML = '<span style="color:var(--cyan-adaptive);font-weight:var(--fw-strong,600);">Fetching Google Sheet (.xlsx)...</span>';
    const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx`;
    try {
      let arrayBuf = null;
      // 1. Try GAS proxy first (bypasses browser CORS cleanly for Any-With-Link sheets)
      if (typeof syncToSheets === 'function') {
        const gasRes = await syncToSheets('fetchExternalXlsx', { spreadsheetId: sheetId }).catch(() => null);
        if (gasRes?.ok && gasRes?.base64) {
          const binStr = atob(gasRes.base64);
          const bytes = new Uint8Array(binStr.length);
          for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
          arrayBuf = bytes.buffer;
        }
      }
      // 2. Fallback to direct browser fetch
      if (!arrayBuf) {
        const resp = await fetch(exportUrl);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        arrayBuf = await resp.arrayBuffer();
      }
      await renderParsedPreview(`Google Sheet (${sheetId.slice(0, 12)}...)`, arrayBuf);
      showToast?.('Fetched & parsed Google Sheet successfully!', 'success');
    } catch (err) {
      console.warn('Fetch sheet link fallback:', err);
      const pullEl = modal.querySelector('#cst-pull-status');
      const pushEl = modal.querySelector('#cst-push-status');
      const msgHtml = `<div style="color:var(--grade-c);font-weight:var(--fw-strong);">Could not read Google Sheet automatically (CORS / private link).</div><div style="font-size:12px;color:var(--admin-text-muted);margin-top:2px;">Nothing to pull right now. Push from System / CBT is still available via <strong>SYNC</strong>.</div>`;
      if (pullEl) {
        pullEl.innerHTML = msgHtml;
      } else {
        previewBox.innerHTML = `
          <div style="display:grid;gap:10px;">
            <div style="border:none;border-radius:10px;padding:10px;background:var(--admin-surface-card);">
              <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--quad-d);margin-bottom:4px;">PULL (Google Sheets → System)</div>
              ${msgHtml}
            </div>
            <div style="border:none;border-radius:10px;padding:10px;background:var(--admin-surface-card);">
              <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--quad-c);margin-bottom:4px;">PUSH (System / CBT → Google Sheets)</div>
              <div id="cst-push-status-fb" style="font-size:12px;color:var(--admin-text-muted);">${(Array.isArray(students) && students.length > 0) ? `Ready to push system/CBT scores for <strong>${students.length}</strong> student(s) via <strong>SYNC</strong>.` : 'Nothing to push.'}</div>
            </div>
          </div>
        `;
      }
      if (pushEl) {
        pushEl.innerHTML = (Array.isArray(students) && students.length > 0)
          ? `Ready to push system/CBT scores for <strong>${students.length}</strong> student(s) via <strong>SYNC</strong>.`
          : 'Nothing to push.';
      }
      applyBtn.disabled = false;
      applyBtn.textContent = 'SYNC';
    } finally {
      fetchLinkBtn.disabled = false;
      fetchLinkBtn.textContent = 'Fetch & Compare';
    }
  };

  const attInputs = {
    1: modal.querySelector('#cst-link-att-1'),
    2: modal.querySelector('#cst-link-att-2'),
    3: modal.querySelector('#cst-link-att-3')
  };
  const readMultiLinks = () => ({
    attendance: {
      1: attInputs[1]?.value.trim() || '',
      2: attInputs[2]?.value.trim() || '',
      3: attInputs[3]?.value.trim() || ''
    }
  });
  const countConfiguredLinks = (gradeUrl, ml) => {
    let n = extractGoogleSheetId(gradeUrl) ? 1 : 0;
    [1, 2, 3].forEach(s => {
      if (extractGoogleSheetId(ml?.attendance?.[s])) n++;
    });
    return n;
  };

  saveLinkBtn.onclick = async () => {
    const ml = readMultiLinks();
    const rawUrl = urlInput.value.trim();
    const allUrls = [rawUrl, ...Object.values(ml.attendance)].filter(Boolean);
    if (allUrls.length === 0) {
      showToast?.('Enter at least one Google Sheets URL.', 'warning');
      return;
    }
    const invalid = allUrls.find(u => !extractGoogleSheetId(u));
    if (invalid) {
      showToast?.('One or more Google Sheets URLs are invalid.', 'warning');
      return;
    }
    try {
      await saveCampBatchSheetLink(sb, batchKey, batchName, rawUrl, ml);
      const total = countConfiguredLinks(rawUrl, ml);
      linkStatus.textContent = `Saved (${total}/4 links)`;
      linkStatus.style.color = 'var(--grade-a, #22c55e)';
      showToast?.(`Saved ${total} Sheet link(s) for ${batchName || 'batch'}.`, 'success');
    } catch (err) {
      showToast?.('Failed to save links: ' + err.message, 'error');
    }
  };

  fetchLinkBtn.onclick = fetchFromGoogleSheetUrl;

  loadCampBatchSheetLinks(sb).then(map => {
    const rec = map?.[batchKey];
    const savedLinks = rec?.links || {};
    [1, 2, 3].forEach(s => {
      if (attInputs[s]) attInputs[s].value = savedLinks?.attendance?.[s] || '';
    });
    if (rec?.url) urlInput.value = rec.url;
    const total = countConfiguredLinks(rec?.url || '', savedLinks);
    if (total > 0) {
      linkStatus.textContent = `Saved (${total}/4 links · ${new Date(rec.updatedAt).toLocaleDateString()})`;
      linkStatus.style.color = 'var(--grade-a, #22c55e)';
      if (autoFetchFromLink && rec?.url) fetchFromGoogleSheetUrl();
    } else {
      linkStatus.textContent = 'No links saved for this batch yet';
      linkStatus.style.color = 'var(--admin-text-muted, #94a3b8)';
      if (autoFetchFromLink) urlInput.focus();
    }
  });

  // External file import/export removed: pure bidirectional System ↔ Google Sheets sync.

  applyBtn.onclick = async () => {
    if (!currentMatched || !currentParsed) {
      applyBtn.disabled = true;
      applyBtn.textContent = 'SYNCING...';
      try {
        await runPushToSheet();
        onSaved?.();
      } finally {
        applyBtn.disabled = false;
        applyBtn.textContent = 'SYNC';
      }
      return;
    }
    const includeStudents = modal.querySelector('#cst-chk-students')?.checked;
    const includeGrammar = modal.querySelector('#cst-chk-grammar').checked;
    const includeFourth = modal.querySelector('#cst-chk-fourth').checked;
    const includeSpeaking = modal.querySelector('#cst-chk-speaking').checked;
    const includeExam = Boolean(modal.querySelector('#cst-chk-exam')?.checked);

    const allowedSubj = new Set();
    if (includeGrammar) allowedSubj.add('GRAMMAR');
    if (includeFourth) {
      allowedSubj.add('BASIC ENGLISH');
      allowedSubj.add('GFS');
      allowedSubj.add('PRONUNCIATION');
    }
    if (includeSpeaking) allowedSubj.add('SPEAKING');

    applyBtn.disabled = true;
    applyBtn.textContent = 'IMPORTING...';

    try {
      let createdStudentsCount = 0;
      let updatedStudentsCount = 0;
      if (includeStudents && sb) {
        const allKnown = await getAllBatchStudentsIncludingInactive(currentParsed);
        const byNis = new Map();
        const byName = new Map();
        // Sort so non-deleted active/alumni students take priority over soft-deleted rows during deduplication
        const sortedKnown = [...allKnown].sort((a, b) => (a.deleted_at ? 1 : 0) - (b.deleted_at ? 1 : 0));
        sortedKnown.forEach(s => {
          const nis = normalizeNis(s.nis);
          if (nis && !byNis.has(nis)) byNis.set(nis, s);
          const nm = normalizeStudentName(s.name);
          if (nm && !byName.has(nm)) byName.set(nm, s);
        });

        // Consolidate unique student candidates from DATABASE, NILAI TUTOR MATERI, and LEMBAR NILAI EXAM
        const candidates = new Map();
        const addCandidate = (row) => {
          const normName = row?.normName || normalizeStudentName(row?.name);
          const nis = normalizeNis(row?.nis);
          if (!normName) return;
          const key = nis || normName;
          const prev = candidates.get(key) || { nis: '', name: '', normName, phone: '' };
          candidates.set(key, {
            nis: prev.nis || nis,
            name: prev.name || String(row.name || '').trim(),
            normName,
            phone: prev.phone || String(row.phone || '').trim()
          });
        };
        (currentParsed.databaseRows || []).forEach(addCandidate);
        (currentParsed.stepGrades || []).forEach(addCandidate);
        (currentParsed.finalExams || []).forEach(addCandidate);

        // Resolve target batch_id (selected batch or guessed from NIS prefix)
        let targetBatchId = batchId || null;
        let targetLevelId = levelId || null;
        if (!targetBatchId && currentParsed.meta?.batchGuess) {
          const { data: bMatch } = await sb
            .from('batches')
            .select('id, current_level_id')
            .ilike('name', `%${currentParsed.meta.batchGuess}%`)
            .limit(1)
            .maybeSingle();
          if (bMatch?.id) {
            targetBatchId = bMatch.id;
            if (!targetLevelId && bMatch.current_level_id) targetLevelId = bMatch.current_level_id;
          }
        }
        if (!targetLevelId) {
          const { data: lvl1 } = await sb.from('levels').select('id').eq('level_number', 1).limit(1).maybeSingle();
          if (lvl1?.id) targetLevelId = lvl1.id;
        }

        // Compute SHA-256 hash of default PIN '1234'
        const pinBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('1234'));
        const defaultPinHash = Array.from(new Uint8Array(pinBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

        // Check all existing NIS in students table (including soft-deleted) to avoid uq_students_institution_nis violation
        const candNisList = [...new Set([...candidates.values()].map(c => c.nis).filter(Boolean))];
        const occupiedNisSet = new Set();
        if (candNisList.length > 0) {
          const { data: occRows } = await sb.from('students').select('id, nis, institution_id').in('nis', candNisList);
          (occRows || []).forEach(r => {
            if (!institutionId || !r.institution_id || r.institution_id === institutionId) {
              const n = normalizeNis(r.nis);
              if (n) occupiedNisSet.add(n);
            }
          });
        }

        const toInsert = [];
        const seenInsertNames = new Set();
        for (const cand of candidates.values()) {
          const existingStu = (cand.nis && byNis.get(cand.nis)) || byName.get(cand.normName);
          if (existingStu) {
            if (!existingStu.deleted_at) {
              const patch = {};
              if (cand.nis && !existingStu.nis && !occupiedNisSet.has(cand.nis)) {
                patch.nis = cand.nis;
                occupiedNisSet.add(cand.nis);
              }
              if (cand.phone && (!existingStu.phone || existingStu.phone === '—')) patch.phone = cand.phone;
              if (Object.keys(patch).length > 0) {
                patch.updated_at = new Date().toISOString();
                const { error: uErr } = await sb.from('students').update(patch).eq('id', existingStu.id);
                if (!uErr) updatedStudentsCount++;
              }
            }
          } else if (targetBatchId && cand.nis && !seenInsertNames.has(cand.normName)) {
            seenInsertNames.add(cand.normName);
            const safeNis = (cand.nis && !occupiedNisSet.has(cand.nis)) ? cand.nis : null;
            if (safeNis) occupiedNisSet.add(safeNis);
            toInsert.push({
              name: cand.name,
              nis: safeNis,
              phone: cand.phone || null,
              institution_id: institutionId || null,
              program_id: programId || null,
              batch_id: targetBatchId,
              level_id: targetLevelId,
              pin: '1234',
              pin_hash: defaultPinHash,
              is_active: true,
              program_status: 'ACTIVE'
            });
          }
        }

        if (toInsert.length > 0) {
          const { data: insertedRows, error: insErr } = await sb
            .from('students')
            .insert(toInsert)
            .select('id, name, nis, batch_id, original_batch_id, is_repeat, program_id, is_active, program_status');
          if (insErr) throw insErr;
          createdStudentsCount = (insertedRows || []).length;
          (insertedRows || []).forEach(ns => {
            allKnown.push({ ...ns, batchName: batchName || '', progName: programName || 'Camp' });
          });
          // Re-match so newly created students get their grades & final exam imported in this same pass
          currentMatched = matchStudents(currentParsed, allKnown, batchId);
        }
      }
      // Group step grades by stepLevel for both Supabase direct upsert AND GAS sync
      const stepGroups = new Map();
      const sbAcadPayloads = new Map();
      const toDbSubjectCode = (e) => {
        const s = String(e?.subjName || '').toUpperCase().trim();
        if (s === 'BASIC ENGLISH') return 'BASIC';
        if (['GRAMMAR', 'SPEAKING', 'STORYTELLING', 'VOCABULARY', 'GFS', 'PRONUNCIATION'].includes(s)) return s;
        const c = String(e?.subjectCode || '').toUpperCase();
        if (c.includes('BASIC')) return 'BASIC';
        if (c.includes('GRAM')) return 'GRAMMAR';
        if (c.includes('SPEAK')) return 'SPEAKING';
        if (c.includes('STORY')) return 'STORYTELLING';
        if (c.includes('VOCAB')) return 'VOCABULARY';
        if (c.includes('GFS')) return 'GFS';
        if (c.includes('PRON')) return 'PRONUNCIATION';
        return s || c;
      };
      const toCanonicalSlot = (e) => {
        const sk = String(e.slotKey || '').toUpperCase().trim();
        if (sk === 'PT' || sk.includes('PRE')) return 'PT';
        if (sk === 'PRAC' || sk === 'PRACTICE') return 'PRACTICE';
        if (/^EX[1-4]$/.test(sk)) return sk.replace(/^EX/, 'U');
        const lbl = String(e.colLabel || '').toUpperCase();
        if (lbl.includes('PRACTICE')) return 'PRACTICE';
        if (/\bPT\b|PRE/.test(lbl)) return 'PT';
        const m = lbl.match(/(?:EX|EXP|W|U)\s*-?\s*([1-4])/);
        return m ? `U${m[1]}` : sk || lbl;
      };
      for (const row of currentMatched.matchedStepRows) {
        const stu = row.student;
        const fields = {};
        for (const entry of row.entries) {
          if (!allowedSubj.has(entry.subjName)) continue;
          fields[entry.colLabel] = entry.rawScore;
          const subjCode = toDbSubjectCode(entry);
          const slot = toCanonicalSlot(entry);
          const rawNum = Number(entry.rawScore);
          const targetNum = Number(entry.targetMax) || 100;
          if (!Number.isNaN(rawNum)) {
            const pk = `${stu.id}|${row.stepLevel}|${subjCode}|${slot}`;
            const assessmentType = slot === 'PT'
              ? 'DIAGNOSTIC'
              : (slot === 'PRACTICE'
                ? 'PRACTICE'
                : (/^W[1-4]$/.test(slot) ? 'WEEKLY_DEPOSIT' : 'PERIODIC_EXAM'));
            sbAcadPayloads.set(pk, {
              student_id: stu.id,
              batch_id: stu.batch_id || batchId || null,
              step_level: row.stepLevel,
              subject_code: subjCode,
              assessment_type: assessmentType,
              assessment_key: slot,
              raw_score: rawNum,
              target_score: targetNum,
              percentage: targetNum > 0 ? Math.round((rawNum / targetNum) * 10000) / 100 : rawNum,
              updated_at: new Date().toISOString()
            });
          }
        }
        if (Object.keys(fields).length === 0) continue;
        if (!stepGroups.has(row.stepLevel)) stepGroups.set(row.stepLevel, { stepLevel: row.stepLevel, rowsByStu: new Map() });
        const sg = stepGroups.get(row.stepLevel);
        const prevRow = sg.rowsByStu.get(stu.id);
        if (prevRow) {
          Object.assign(prevRow.fields, fields);
        } else {
          sg.rowsByStu.set(stu.id, {
            student_id: stu.id,
            batch: stu.batchName || batchName || '',
            level: row.stepLevel,
            name: stu.name || '',
            program: stu.progName || programName || 'Camp',
            fields
          });
        }
      }

      const batchErrors = [];
      // Direct Supabase upsert so student_academic_assessments ALWAYS matches Google Sheet immediately
      if (sb && sbAcadPayloads.size > 0) {
        const allSbRows = [...sbAcadPayloads.values()];
        for (let ci = 0; ci < allSbRows.length; ci += 200) {
          const chunk = allSbRows.slice(ci, ci + 200);
          const { error: sbUpErr } = await sb
            .from('student_academic_assessments')
            .upsert(chunk, { onConflict: 'student_id,step_level,subject_code,assessment_key' });
          if (sbUpErr) {
            console.warn('Supabase academic upsert warning:', sbUpErr);
            batchErrors.push(`DB upsert: ${sbUpErr.message}`);
          }
        }
      }

      let updatedBatches = 0;
      for (const sg of stepGroups.values()) {
        const rows = [...sg.rowsByStu.values()];
        if (rows.length === 0) continue;
        const res = await syncToSheets('upsertGrades', {
          institution: 'CEC',
          stepLevel: sg.stepLevel,
          rows
        }, { timeoutMs: 30000 });
        if (res?.ok) {
          updatedBatches++;
        } else {
          batchErrors.push(`Step ${sg.stepLevel}: ${res?.error || 'Sync failed'}`);
        }
      }

      let updatedExams = 0;
      if (includeExam && currentMatched.matchedExamRows.length > 0 && sb) {
        const examPayloads = currentMatched.matchedExamRows.map(r => {
          const prev = r.student.finalExam || {};
          return {
            student_id: r.student.id,
            batch_id: r.student.batch_id || prev.batch_id || batchId || null,
            examiner_name: r.examiner_name ?? prev.examiner_name ?? null,
            examiner_fluency: r.examiner_fluency ?? prev.examiner_fluency ?? null,
            examiner_pronunciation: r.examiner_pronunciation ?? prev.examiner_pronunciation ?? null,
            examiner_idea: r.examiner_idea ?? prev.examiner_idea ?? null,
            examiner_grammar: r.examiner_grammar ?? prev.examiner_grammar ?? null,
            tutor_fluency: r.tutor_fluency ?? prev.tutor_fluency ?? null,
            tutor_pronunciation: r.tutor_pronunciation ?? prev.tutor_pronunciation ?? null,
            tutor_grammar: r.tutor_grammar ?? prev.tutor_grammar ?? null,
            tutor_comprehension: r.tutor_comprehension ?? prev.tutor_comprehension ?? null,
            practice_score: r.practice_score ?? prev.practice_score ?? null,
            updated_at: new Date().toISOString()
          };
        });
        const { error } = await sb.from('student_final_examinations').upsert(examPayloads, { onConflict: 'student_id' });
        if (error) throw error;
        updatedExams = examPayloads.length;
      }

      if (batchErrors.length > 0 && updatedBatches === 0 && updatedExams === 0) {
        throw new Error(batchErrors[0]);
      }
      const studentSummary = (createdStudentsCount > 0 || updatedStudentsCount > 0)
        ? `${createdStudentsCount} new, ${updatedStudentsCount} enriched, `
        : '';
      if (batchErrors.length > 0) {
        showToast?.(`Imported ${studentSummary}${updatedBatches} grade groups, ${updatedExams} final exams (${batchErrors.length} group warning: ${batchErrors[0]}).`, 'warning');
      } else {
        showToast?.(`Imported Camp Sheet (${studentSummary}${updatedBatches} grade groups, ${updatedExams} final exams).`, 'success');
      }
      if (typeof clearAdminCache === 'function') {
        clearAdminCache('students');
      }
      closeModal();
      if (typeof onSaved === 'function') await onSaved();
    } catch (err) {
      console.error('Camp Sheet apply error:', err);
      showToast?.('Import failed: ' + err.message, 'error');
      applyBtn.disabled = false;
      applyBtn.textContent = 'SYNC';
    }
  };
}
