/**
 * TopsCore LMS — Academic Gradebook for Manual Input Classes
 * (Speaking, Storytelling, Grammar, Grammar for Speaking, Pronunciation)
 *
 * Rules:
 * - Direct manual input & evaluation by tutors/admins
 * - 100% English SSOT, 12px uniform typography, 100vh locked datagrid
 * - Single Perimeter Ownership: Zero nested container padding
 * - Two-tier sticky header (Super-headers top:0, Sub-headers top:30px)
 * - Live auto-save to student_grades table
 */

import { getSupabase } from '../supabase.js';
import { getSvgIcon } from '../svg-icons.js';
import { escapeHtml } from '../app.js?v=20261106_v160';
import { detectClassDiscipline, calculateGrade, formatGradeBadgeHtml, getDynamicScoreColor } from '../grading.js?v=20261202_v703';
import { renderSmartStudentName, cleanStudentName } from '../api.js?v=20261125_v688';

let _activeGradebookEditMode = false;
let _cachedGrades = [];
let _cachedStudents = [];
let _activeClassId = null;
let _cachedCbtTests = [];

/**
 * Infer subject_code and step_level for database matching
 */
function resolveClassSubjectAndStep(currentClass, levelMap = {}) {
  const discipline = detectClassDiscipline(currentClass);
  let subjectCode = 'SPEAKING';
  if (discipline === 'STORYTELLING') subjectCode = 'STORYTELLING';
  else if (discipline === 'GRAMMAR') subjectCode = 'GRAMMAR';
  else if (discipline === 'GFS') subjectCode = 'GFS';
  else if (discipline === 'PRONUNCIATION') subjectCode = 'PRONUNCIATION';
  else if (discipline === 'VOCABULARY') subjectCode = 'VOCABULARY';
  else if (discipline === 'BASIC_ENGLISH') subjectCode = 'BASIC';

  let stepLevel = 1;
  if (currentClass?.level_id && levelMap[currentClass.level_id]?.level_number) {
    stepLevel = levelMap[currentClass.level_id].level_number;
  } else if (/2nd|level\s*2|-2/i.test(currentClass?.name || '') || /-2/i.test(currentClass?.code || '')) {
    stepLevel = 2;
  } else if (/3rd|level\s*3|-3/i.test(currentClass?.name || '') || /-3/i.test(currentClass?.code || '')) {
    stepLevel = 3;
  }
  return { discipline, subjectCode, stepLevel };
}

function getMinMaxCellColor(raw, min, max) {
  if (raw === '' || raw === null || raw === undefined || isNaN(Number(raw))) return 'var(--clr-text-3)';
  return getDynamicScoreColor(Number(raw), min != null ? min : null, max || 100);
}

function normalizeGradeSlotKey(rawKey) {
  const k = String(rawKey || '').trim().toUpperCase();
  if (k === 'W1' || k === 'U1') return 'EX1';
  if (k === 'W2' || k === 'U2') return 'EX2';
  if (k === 'W3' || k === 'U3') return 'EX3';
  if (k === 'W4') return 'EX4';
  return k;
}

/**
 * Schema definition for each class's columns and exam targets (Official Step 1/2/3 Min & Max SSOT)
 */
function getSubjectSchema(subjectCode, stepLevel) {
  switch (subjectCode) {
    case 'VOCABULARY': {
      const ptTarget = stepLevel === 1 ? 30 : 50;
      const vTargets = stepLevel === 2
        ? { EX1: 120, EX2: 280, EX3: 440, EX4: 600 }
        : (stepLevel === 3
            ? { EX1: 150, EX2: 400, EX3: 650, EX4: 800 }
            : { EX1: 90, EX2: 210, EX3: 300, EX4: 450 });
      const vMins = stepLevel === 2
        ? { EX1: 75, EX2: 155, EX3: 235, EX4: 315 }
        : (stepLevel === 3
            ? { EX1: 90, EX2: 215, EX3: 340, EX4: 415 }
            : { EX1: 60, EX2: 120, EX3: 180, EX4: 240 });
      return {
        groups: [
          {
            title: 'DIAGNOSTIC',
            colorVar: '--primary-tactical',
            cols: [
              { key: 'PT', type: 'DIAGNOSTIC', min: null, target: ptTarget, label: 'PT' }
            ]
          },
          {
            title: 'WEEKLY WORD DEPOSITS',
            colorVar: '--grade-b',
            cols: [
              { key: 'EX1', type: 'WEEKLY_DEPOSIT', min: vMins.EX1, target: vTargets.EX1, label: 'EX-1' },
              { key: 'EX2', type: 'WEEKLY_DEPOSIT', min: vMins.EX2, target: vTargets.EX2, label: 'EX-2' },
              { key: 'EX3', type: 'WEEKLY_DEPOSIT', min: vMins.EX3, target: vTargets.EX3, label: 'EX-3' },
              { key: 'EX4', type: 'WEEKLY_DEPOSIT', min: vMins.EX4, target: vTargets.EX4, label: 'EX-4' }
            ]
          }
        ],
        calcFinal: (scores) => {
          const exKeys = ['EX1', 'EX2', 'EX3', 'EX4'];
          const pcts = [];
          exKeys.forEach(k => {
            const raw = scores[k]?.raw_score;
            if (raw != null && raw !== '') {
              const p = Math.min(100, Math.round((Number(raw) / vTargets[k]) * 100));
              pcts.push(p);
            }
          });
          if (!pcts.length) return { score: null, pct: null, grade: '—' };
          const avgPct = Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
          const latestRaw = scores['EX4']?.raw_score || scores['EX3']?.raw_score || scores['EX2']?.raw_score || scores['EX1']?.raw_score;
          return { score: `${latestRaw || 0} wds`, pct: avgPct, grade: calculateGrade(avgPct) };
        }
      };
    }

    case 'STORYTELLING':
      return {
        groups: [
          {
            title: 'WEEKLY PERFORMANCE EXAMS',
            colorVar: '--grade-d',
            cols: [
              { key: 'EX1', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EX-1' },
              { key: 'EX2', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EX-2' },
              { key: 'EX3', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EX-3' },
              { key: 'EX4', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EX-4' }
            ]
          }
        ],
        calcFinal: (scores) => {
          const keys = ['EX1', 'EX2', 'EX3', 'EX4'];
          const valid = keys.map(k => scores[k]?.raw_score).filter(v => v != null && v !== '');
          if (!valid.length) return { score: null, pct: null, grade: '—' };
          const avg = valid.reduce((a, b) => a + Number(b), 0) / valid.length;
          const pct = Math.round((avg / 5) * 100);
          return { score: avg.toFixed(2), pct, grade: calculateGrade(pct) };
        }
      };

    case 'GFS':
      return {
        groups: [
          {
            title: 'PERIODICAL EXAMS',
            colorVar: '--grade-a',
            cols: [
              { key: 'EX1', type: 'PERIODIC_EXAM', min: 12, target: 20, label: 'EX-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: 12, target: 20, label: 'EX-2' }
            ]
          }
        ],
        calcFinal: (scores) => {
          const exams = ['EX1', 'EX2'].map(k => scores[k]?.raw_score).filter(v => v != null && v !== '').map(Number);
          if (!exams.length) return { score: null, pct: null, grade: '—' };
          const avg = exams.reduce((a, b) => a + b, 0) / exams.length;
          const pct = Math.min(100, Math.round((avg / 20) * 100));
          return { score: avg.toFixed(1), pct, grade: calculateGrade(pct) };
        }
      };

    case 'PRONUNCIATION':
      return {
        groups: [
          {
            title: 'PERIODICAL EXAMS',
            colorVar: '--grade-a',
            cols: [
              { key: 'EX1', type: 'PERIODIC_EXAM', min: 10, target: 25, label: 'EX-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: 10, target: 25, label: 'EX-2' }
            ]
          }
        ],
        calcFinal: (scores) => {
          const exams = ['EX1', 'EX2'].map(k => scores[k]?.raw_score).filter(v => v != null && v !== '').map(Number);
          if (!exams.length) return { score: null, pct: null, grade: '—' };
          const avg = exams.reduce((a, b) => a + b, 0) / exams.length;
          const pct = Math.min(100, Math.round((avg / 25) * 100));
          return { score: avg.toFixed(1), pct, grade: calculateGrade(pct) };
        }
      };

    case 'GRAMMAR': {
      const ptTarget = stepLevel === 2 ? 30 : (stepLevel === 3 ? 15 : 25);
      const ptMin = stepLevel === 2 ? 10 : null;
      const gEx1Target = stepLevel === 2 ? 30 : 15;
      const gEx2Target = stepLevel === 1 ? 20 : (stepLevel === 2 ? 30 : 15);
      const gEx1Min = stepLevel === 2 ? 17 : 8;
      const gEx2Min = stepLevel === 1 ? 12 : (stepLevel === 2 ? 17 : 8);
      return {
        groups: [
          {
            title: 'DIAGNOSTIC',
            colorVar: '--primary-tactical',
            cols: [
              { key: 'PT', type: 'DIAGNOSTIC', min: ptMin, target: ptTarget, label: 'PT' }
            ]
          },
          {
            title: 'PERIODICAL EXAMS',
            colorVar: '--grade-a',
            cols: [
              { key: 'EX1', type: 'PERIODIC_EXAM', min: gEx1Min, target: gEx1Target, label: 'EX-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: gEx2Min, target: gEx2Target, label: 'EX-2' }
            ]
          }
        ],
        calcFinal: (scores) => {
          const ex1 = scores['EX1']?.raw_score;
          const ex2 = scores['EX2']?.raw_score;
          const pcts = [];
          if (ex1 != null && ex1 !== '') pcts.push(Math.min(100, (Number(ex1) / gEx1Target) * 100));
          if (ex2 != null && ex2 !== '') pcts.push(Math.min(100, (Number(ex2) / gEx2Target) * 100));
          if (!pcts.length) return { score: null, pct: null, grade: '—' };
          const avgPct = Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
          const avgRaw = ((ex1 != null && ex1 !== '' ? Number(ex1) : 0) + (ex2 != null && ex2 !== '' ? Number(ex2) : 0)) / pcts.length;
          return { score: avgRaw.toFixed(1), pct: avgPct, grade: calculateGrade(avgPct) };
        }
      };
    }

    case 'BASIC': {
      const ex1Test = (_cachedCbtTests || []).find(t => {
        const code = String(t.shell_code || '').toUpperCase();
        const title = String(t.title || '').toLowerCase();
        const themeCode = String(t.payload?.theme_code || '').toUpperCase();
        return title.includes('tell me') || code.includes('1BSC-A') || code.includes('1BAS-A') || themeCode === 'A';
      });
      const ex2Test = (_cachedCbtTests || []).find(t => {
        const code = String(t.shell_code || '').toUpperCase();
        const title = String(t.title || '').toLowerCase();
        const themeCode = String(t.payload?.theme_code || '').toUpperCase();
        return title.includes('100 question') || title.includes('selection') || code.includes('1BSC-B') || code.includes('1BSC-C') || code.includes('1BAS-B') || code.includes('1BAS-C') || themeCode === 'B' || themeCode === 'C';
      });
      const ex1Label = ex1Test?.title ? `EX-1 - ${ex1Test.title}` : 'EX-1 - Tell Me What You See';
      const ex2Label = ex2Test?.title ? `EX-2 - ${ex2Test.title}` : 'EX-2 - 100 Questions';
      return {
        hideCompositeScoreGrade: true,
        groups: [
          {
            title: 'PERIODICAL EXAMS',
            colorVar: '--grade-a',
            cols: [
              { key: 'EX1', type: 'PERIODIC_EXAM', min: 60, target: 100, label: ex1Label },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: 60, target: 100, label: ex2Label }
            ]
          }
        ],
        calcFinal: (scores) => {
          // Graduation & final score for Basic English are determined by the final exam (EX-2).
          // EX-1 (Tell Me What You See) acts as the prerequisite for EX-2.
          const ex2 = scores['EX2']?.raw_score;
          if (ex2 == null || ex2 === '') return { score: null, pct: null, grade: '—' };
          const pct = Math.min(100, Math.max(0, Math.round(Number(ex2))));
          return { score: `${pct}%`, pct, grade: calculateGrade(pct) };
        }
      };
    }

    case 'SPEAKING':
    default: {
      const spkExamMin = stepLevel === 1 ? 10 : (stepLevel === 2 ? 12 : 15);
      return {
        groups: [
          {
            title: 'DIAGNOSTIC',
            colorVar: '--primary-tactical',
            cols: [
              { key: 'PT', type: 'DIAGNOSTIC', min: 5, target: 25, label: 'PT' }
            ]
          },
          {
            title: 'PERIODICAL EXAMS',
            colorVar: '--grade-a',
            cols: [
              { key: 'EX1', type: 'PERIODIC_EXAM', min: spkExamMin, target: 25, label: 'EX-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: spkExamMin, target: 25, label: 'EX-2' },
              ...(stepLevel === 1 ? [{ key: 'PRACTICE', type: 'PRACTICE', min: 5, target: 25, label: 'EX-3' }] : (stepLevel === 3 ? [{ key: 'EX3', type: 'PERIODIC_EXAM', min: spkExamMin, target: 25, label: 'EX-3' }] : []))
            ]
          }
        ],
        calcFinal: (scores) => {
          const ex1 = scores['EX1']?.raw_score;
          const ex2 = scores['EX2']?.raw_score;
          const ex3 = scores['EX3']?.raw_score;
          const pr = scores['PRACTICE']?.raw_score;
          const exams = [ex1, ex2, ex3, pr].filter(v => v != null && v !== '').map(Number);
          if (!exams.length) return { score: null, pct: null, grade: '—' };
          const avg = exams.reduce((a, b) => a + b, 0) / exams.length;
          const pct = Math.min(100, Math.round((avg / 25) * 100));
          return { score: avg.toFixed(1), pct, grade: calculateGrade(pct) };
        }
      };
    }
  }
}

/**
 * Main Renderer for Manual Academic Gradebook
 */
export async function renderAcademicGradebook({ container, currentClass, students = [], batchMap = {}, levelMap = {}, skipInfobar = false, cbtTests = null }) {
  if (!container || !currentClass) return;
  _activeClassId = currentClass.id;
  _cachedStudents = students;
  if (Array.isArray(cbtTests)) {
    _cachedCbtTests = cbtTests;
  }

  const _clsCode = String(currentClass.code || '').toUpperCase();
  const _clsName = String(currentClass.name || '');
  const _isTopClass = /^(SHRT|EVNK|TPTC)-/i.test(_clsCode) || /^(Sheraton|Evnikom|Tamata)\b/i.test(_clsName) || String(currentClass.institutions?.code || '').toUpperCase() === 'TOP';
  if (typeof globalThis !== 'undefined') {
    globalThis.__TOPSCORE_ACTIVE_INSTITUTION__ = _isTopClass ? 'TOP' : 'CEC';
  }

  const { discipline, subjectCode, stepLevel } = resolveClassSubjectAndStep(currentClass, levelMap);
  const schema = getSubjectSchema(subjectCode, stepLevel);

  // Fetch exams from database for students in this class
  const supabase = await getSupabase();
  const studentIds = students.map(s => s.id);

  let exams = [];
  // Prepare Basic English CBT exam fallback map upfront so it can run in parallel with Sheets getGrades
  const examMap = {};
  let examTestIds = [];
  if (subjectCode === 'BASIC' && _cachedCbtTests.length > 0 && studentIds.length > 0) {
    _cachedCbtTests.forEach(t => {
      const code = String(t.shell_code || '').toUpperCase();
      const title = String(t.title || '').toLowerCase();
      const themeCode = String(t.payload?.theme_code || '').toUpperCase();
      if (title.includes('tell me') || code.includes('1BSC-A') || code.includes('1BAS-A') || themeCode === 'A') {
        examMap[t.id] = 'EX1';
      } else if (title.includes('100 question') || title.includes('selection') || code.includes('1BSC-B') || code.includes('1BSC-C') || code.includes('1BAS-B') || code.includes('1BAS-C') || themeCode === 'B' || themeCode === 'C') {
        examMap[t.id] = 'EX2';
      }
    });
    examTestIds = Object.keys(examMap);
  }

  if (studentIds.length > 0) {
    const sheetsPromise = (async () => {
      try {
        const { syncToSheets } = await import('../sheets-sync.js');
        const instCode = String(currentClass?.institution_code || students[0]?.institution_code || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
        const grpMap = new Map();
        students.forEach(st => {
          const sInst = String(st?.institution_code || instCode).toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
          const sProg = st?.program_name || (sInst === 'CEC' ? 'Camp' : 'General');
          const sBatch = st?.batch_name || batchMap[st?.batch_id]?.name || '';
          if (!sBatch) return;
          const gk = `${sInst}::${sProg}::${sBatch}`;
          if (!grpMap.has(gk)) grpMap.set(gk, { institution: sInst, program: sProg, batch: sBatch, stepLevel, studentIds: [] });
          grpMap.get(gk).studentIds.push(st.id);
        });
        const batchGroups = Array.from(grpMap.values());
        return await syncToSheets('getGrades', {
          institution: instCode,
          program: students[0]?.program_name || (instCode === 'CEC' ? 'Camp' : 'General'),
          batch: students[0]?.batch_name || batchMap[students[0]?.batch_id]?.name || '',
          ...(batchGroups.length > 0 ? { batchGroups } : {}),
          stepLevel,
          subjectCode,
          studentIds
        });
      } catch (_) {
        return null;
      }
    })();

    const cbtPromise = examTestIds.length > 0
      ? supabase
          .from('attempts')
          .select('student_id, test_id, score, total_questions, percentage, status')
          .in('student_id', studentIds)
          .in('test_id', examTestIds)
          .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded'])
      : Promise.resolve({ data: null });

    const [sheetsRes, cbtRes] = await Promise.all([sheetsPromise, cbtPromise]);
    if (Array.isArray(sheetsRes?.rows)) {
      exams = sheetsRes.rows;
    }

    // Fallback for Basic English CBT exams (EX-1: Tell Me What You See, EX-2: 100 Questions Exam)
    const cbtAtts = cbtRes?.data;
    if (Array.isArray(cbtAtts)) {
      const bestByStudentKey = {};
      cbtAtts.forEach(att => {
        const exKey = examMap[att.test_id];
        if (!exKey) return;
        const tq = Number(att.total_questions || 100);
        const pct = att.percentage != null ? Number(att.percentage) : (tq > 0 ? (Number(att.score || 0) / tq) * 100 : 0);
        const rawScore = Math.round(pct);
        const mapKey = `${att.student_id}:${exKey}`;
        if (!bestByStudentKey[mapKey] || rawScore > bestByStudentKey[mapKey].raw_score) {
          bestByStudentKey[mapKey] = {
            student_id: att.student_id,
            exam_key: exKey,
            raw_score: rawScore,
            percentage: Math.round(pct * 100) / 100,
            grade: calculateGrade(pct),
            is_cbt_fallback: true
          };
        }
      });
      Object.values(bestByStudentKey).forEach(fb => {
        const hasManual = exams.some(a => a.student_id === fb.student_id && normalizeGradeSlotKey(a.exam_key) === fb.exam_key);
        if (!hasManual) {
          exams.push(fb);
        }
      });
    }
  }
  _cachedGrades = exams;

  // Build map: studentId -> { [key]: record }
  const studentScoreMap = {};
  students.forEach(s => { studentScoreMap[s.id] = {}; });
  exams.forEach(a => {
    if (!studentScoreMap[a.student_id]) studentScoreMap[a.student_id] = {};
    const normKey = normalizeGradeSlotKey(a.exam_key);
    studentScoreMap[a.student_id][normKey] = a;
  });

  // Sort students alphabetically A -> Z (numeric: true)
  const sortedStudents = [...students].sort((a, b) =>
    cleanStudentName(a.name).localeCompare(cleanStudentName(b.name), undefined, { sensitivity: 'base', numeric: true })
  );

  // Calculate final scores for stats
  const rowStats = sortedStudents.map(s => {
    const scores = studentScoreMap[s.id] || {};
    const final = schema.calcFinal(scores);
    return { student: s, scores, final };
  });

  const validPcts = rowStats.map(r => r.final.pct).filter(p => p != null && !isNaN(p));
  const classAvgPct = validPcts.length ? Math.round(validPcts.reduce((a, b) => a + b, 0) / validPcts.length) : 0;
  const passedCount = validPcts.filter(p => p >= 60).length;
  const passRate = validPcts.length ? Math.round((passedCount / validPcts.length) * 100) : 0;

  // Flatten cols for thead & tbody
  const allCols = [];
  schema.groups.forEach(g => {
    g.cols.forEach((c, cIdx) => allCols.push({ ...c, groupTitle: g.title, groupColor: g.colorVar, isGroupEnd: cIdx === g.cols.length - 1 }));
  });

  // Build HTML Table Matrix (Strict Single Perimeter Ownership & 3-Tier Sticky Header with PTS | MIN | MAX)
  let html = `
    <div class="academic-gradebook-wrapper table-wrap" style="flex:1 1 0; min-height:0; display:flex; flex-direction:column; overflow:auto; position:relative; background:var(--admin-surface-card); border-radius:6px;">
      <table class="topscore-table gradebook-table datagrid-table" id="academic-gradebook-grid" style="width:max-content; min-width:100%; border-collapse:collapse; font-size:12px !important; text-align:left;">
        <thead class="datagrid-thead has-super-headers">
          <!-- TIER 1: GROUP SUPER-HEADERS (top:0, height:30px) -->
          <tr class="datagrid-super-header-row" style="position:sticky; top:0; z-index:11; background:var(--admin-header-bg, #0b1120);">
            <th colspan="2" class="super-hdr super-hdr-divider" style="height:30px; padding:0 8px; font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:0.4px; color:var(--admin-text-main, #f8fafc); text-align:center; background:var(--admin-header-bg, #0b1120);">
              STUDENTS DATA
            </th>
            ${schema.groups.map(g => {
              const gSpan = g.cols.reduce((acc, c) => acc + (c.min != null ? 3 : 2), 0);
              return `
                <th colspan="${gSpan}" class="super-hdr super-hdr-divider" style="height:30px; padding:0 8px; font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:0.4px; color:var(${g.colorVar || '--primary-tactical'}); text-align:center; background:var(--admin-header-bg, #0b1120);">
                  ${escapeHtml(g.title)}
                </th>
              `;
            }).join('')}
            <th colspan="${schema.hideCompositeScoreGrade ? 1 : 3}" class="super-hdr" style="height:30px; padding:0 8px; font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:0.4px; color:#ffffff; text-align:center; background:var(--admin-header-bg, #0b1120);">
              CLASS COMPOSITE
            </th>
          </tr>

          <!-- TIER 2: EXAM SUB-HEADERS (top:30px, height:30px) -->
          <tr class="datagrid-sub-header-row" style="position:sticky; top:30px; z-index:10; background:var(--admin-header-bg, #0f172a);">
            <th rowspan="2" class="datagrid-rowspan-2-header" style="width:56px; min-width:56px; text-align:center; padding:0 4px; font-size:12px; font-weight:700; color:var(--admin-text-main, #f8fafc); background:var(--admin-header-bg, #0f172a); white-space:nowrap;">BATCH</th>
            <th rowspan="2" class="datagrid-rowspan-2-header super-hdr-divider" style="min-width:240px; text-align:left !important; padding:0 10px; font-size:12px; font-weight:700; color:var(--admin-text-main, #f8fafc); background:var(--admin-header-bg, #0f172a); white-space:nowrap;">STUDENT NAME</th>

            ${allCols.map(col => {
              const cSpan = col.min != null ? 3 : 2;
              return `
                <th colspan="${cSpan}" class="${col.isGroupEnd ? 'super-hdr-divider' : ''}" style="text-align:center; height:30px; padding:0 4px; font-size:12px; font-weight:700; color:var(${col.groupColor || '--primary-tactical'}); background:var(--admin-header-bg, #0f172a); white-space:nowrap;">
                  ${escapeHtml(col.label)}
                </th>
              `;
            }).join('')}

            ${schema.hideCompositeScoreGrade ? '' : `
            <th rowspan="2" class="datagrid-rowspan-2-header" style="width:78px; min-width:74px; text-align:center; padding:0 6px; font-size:12px; font-weight:700; color:#ffffff; background:var(--admin-header-bg, #0f172a); white-space:nowrap;">SCORE</th>
            <th rowspan="2" class="datagrid-rowspan-2-header" style="width:56px; min-width:54px; text-align:center; padding:0 4px; font-size:12px; font-weight:700; color:#ffffff; background:var(--admin-header-bg, #0f172a); white-space:nowrap;">GRADE</th>
            `}
            <th rowspan="2" class="datagrid-rowspan-2-header" style="width:76px; min-width:72px; text-align:center; padding:0 4px; font-size:12px; font-weight:700; color:#ffffff; background:var(--admin-header-bg, #0f172a); white-space:nowrap;">STATUS</th>
          </tr>

          <!-- TIER 3: PTS | MIN | MAX SUB-SUB HEADERS (top:60px, height:20px) -->
          <tr class="datagrid-sub-sub-header-row" style="position:sticky; top:60px; z-index:9; background:var(--admin-header-bg, #111827);">
            ${allCols.map(col => `
              <th class="datagrid-sub-sub-header" style="width:46px; min-width:44px; text-align:center; height:20px; padding:0 3px; font-size: 12px; font-weight:700; color:var(--admin-text-main, #f8fafc); background:var(--admin-header-bg, #111827); white-space:nowrap;">PTS</th>
              ${col.min != null ? `<th class="datagrid-sub-sub-header" style="width:38px; min-width:36px; text-align:center; height:20px; padding:0 3px; font-size: 12px; font-weight:600; color:#64748b; background:var(--admin-header-bg, #0b1120); white-space:nowrap;">MIN</th>` : ''}
              <th class="datagrid-sub-sub-header ${col.isGroupEnd ? 'super-hdr-divider' : ''}" style="width:38px; min-width:36px; text-align:center; height:20px; padding:0 3px; font-size: 12px; font-weight:600; color:#64748b; background:var(--admin-header-bg, #0b1120); white-space:nowrap;">MAX</th>
            `).join('')}
          </tr>
        </thead>
        <tbody id="gradebook-tbody">
          ${rowStats.map((row, idx) => {
            const s = row.student;
            const bName = batchMap[s.batch_id]?.name || '—';
            const fin = row.final;
            const isPassed = fin.pct != null && fin.pct >= 60;
            const statusLabel = fin.pct == null ? '—' : (isPassed ? 'PASSED' : 'REMEDIAL');
            const statusColor = fin.pct == null ? 'var(--clr-text-3)' : (isPassed ? 'var(--grade-a)' : 'var(--grade-e)');

            return `
              <tr data-student-id="${s.id}" style="height:30px; transition:background 0.15s ease;">
                <td style="text-align:center; padding:0 4px; font-variant-numeric:tabular-nums;">
                  <span style="color:#64748b; font-size:12px; font-weight:500;">${escapeHtml(bName)}</span>
                </td>
                <td class="super-hdr-divider" style="text-align:left !important; padding:0 10px !important; font-weight:600; color:var(--admin-text-main, #f8fafc); white-space:nowrap;">
                  ${renderSmartStudentName(s.name, { nickname: s.nickname || '', studentId: s.id })}
                </td>

                ${allCols.map(col => {
                  const item = row.scores[col.key];
                  const raw = item?.raw_score != null ? Number(item.raw_score) : '';
                  const cellId = `cell-${s.id}-${col.key}`;
                  const minCell = col.min != null
                    ? `<td style="text-align:center; padding:0 3px; font-size:12px; font-weight:500; font-variant-numeric:tabular-nums; color:#64748b;">${col.min}</td>`
                    : '';
                  const maxCell = `<td class="${col.isGroupEnd ? 'super-hdr-divider' : ''}" style="text-align:center; padding:0 3px; font-size:12px; font-weight:500; font-variant-numeric:tabular-nums; color:#64748b;">${col.target}</td>`;

                  if (_activeGradebookEditMode) {
                    return `
                      <td style="text-align:center; padding:0;">
                        <input type="number"
                               step="0.5"
                               min="0"
                               max="${col.target * 1.5}"
                               class="gradebook-cell-input"
                               id="${cellId}"
                               data-student-id="${s.id}"
                               data-key="${col.key}"
                               data-type="${col.type}"
                               data-target="${col.target}"
                               value="${raw}"
                               placeholder="—"
                               onfocus="this.style.borderColor='#38bdf8'; this.style.background='rgba(56, 189, 248, 0.18)';"
                               onblur="this.style.borderColor='rgba(56, 189, 248, 0.45)'; this.style.background='rgba(56, 189, 248, 0.08)';"
                               style="width:100%; height:26px; text-align:center; background:rgba(56, 189, 248, 0.08); border:1px solid rgba(56, 189, 248, 0.45); border-radius:3px; color:#fff; font-size:12px; font-weight:700; outline:none; box-sizing:border-box;" />
                      </td>
                      ${minCell}
                      ${maxCell}
                    `;
                  } else {
                    const scoreDisplay = raw !== '' ? raw : '<span style="color:var(--clr-text-muted);">—</span>';
                    const ptsColor = raw !== '' ? getMinMaxCellColor(raw, col.min, col.target) : 'inherit';

                    return `
                      <td id="${cellId}"
                          class="gradebook-interactive-cell"
                          data-student-id="${s.id}"
                          data-key="${col.key}"
                          data-type="${col.type}"
                          data-target="${col.target}"
                          style="text-align:center; padding:0 4px; cursor:pointer; font-variant-numeric:tabular-nums;"
                          title="${col.label}: ${raw !== '' ? raw : '—'} (Min ${col.min ?? '—'} / Max ${col.target})">
                        <span style="font-weight:700; color:${ptsColor};">
                          ${scoreDisplay}
                        </span>
                      </td>
                      ${minCell}
                      ${maxCell}
                    `;
                  }
                }).join('')}

                ${schema.hideCompositeScoreGrade ? '' : `
                <!-- COMPOSITE SCORE -->
                <td id="final-score-${s.id}" style="text-align:center; padding:6px; font-weight:700; color:var(--clr-text-1);">
                  ${fin.score != null ? (String(fin.score).includes('%') ? fin.score : `${fin.score} <span style="font-size: 12px; font-weight:400; color:var(--clr-text-3);">(${fin.pct}%)</span>`) : '—'}
                </td>

                <!-- COMPOSITE GRADE -->
                <td id="final-grade-${s.id}" style="text-align:center; padding:6px;">
                  ${fin.grade !== '—' ? formatGradeBadgeHtml(fin.grade, fin.pct) : '<span style="color:var(--clr-text-muted);">—</span>'}
                </td>
                `}

                <!-- COMPOSITE STATUS -->
                <td id="final-status-${s.id}" style="text-align:center; padding:6px; font-weight:700; font-size: 12px; color:${statusColor};">
                  ${statusLabel}
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.innerHTML = html;

  // Bind Inline Auto-Save and Edit Handlers
  setupGradebookInteractions(container, currentClass, batchMap, levelMap, schema);

  // Sync Authoritative Sub-Panel (40px Lower Panel SSOT)
  if (!skipInfobar && typeof window.setBottomInfobar === 'function') {
    const leftHtml = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:var(--primary-tactical); color:#000; font-weight:700; padding:3px 8px; border-radius:4px; font-size: 12px;">
          ${escapeHtml(discipline)} MANUAL GRADEBOOK
        </span>
        <span style="color:var(--clr-text-2); font-size:12px;">
          ${students.length} Enrolled • Step ${stepLevel}
        </span>
      </div>
    `;

    const centerHtml = `
      <div style="display:flex; align-items:center; gap:20px; font-size:12px;">
        <span>Class Avg: <strong style="color:var(--grade-a);">${classAvgPct}%</strong></span>
        <span>Passing Rate: <strong style="color:${getDynamicScoreColor(passRate)};">${passRate}%</strong></span>
      </div>
    `;

    const rightHtml = `
      <div style="display:flex; align-items:center; gap:8px;">
        <button type="button" class="btn btn-sm ${_activeGradebookEditMode ? 'btn-primary' : 'btn-secondary'}" id="btn-toggle-gb-edit" style="height:30px; padding:0 10px; font-size: 12px; font-weight:600;">
          ${_activeGradebookEditMode ? 'Finish Editing' : 'Toggle Edit Mode (M)'}
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-export-gb-csv" style="height:30px; padding:0 10px; font-size: 12px; font-weight:600;">
          ${getSvgIcon('download', 12)} Export CSV
        </button>
      </div>
    `;

    window.setBottomInfobar(leftHtml, rightHtml, centerHtml);

    // Bind bottom infobar buttons
    document.getElementById('btn-toggle-gb-edit')?.addEventListener('click', () => {
      _activeGradebookEditMode = !_activeGradebookEditMode;
      renderAcademicGradebook({ container, currentClass, students, batchMap, levelMap });
    });

    document.getElementById('btn-export-gb-csv')?.addEventListener('click', () => {
      exportGradebookCsv(currentClass, rowStats, allCols);
    });
  }
}

/**
 * Setup interactions: live input change, blur auto-save, and keyboard navigation
 */
function setupGradebookInteractions(container, currentClass, batchMap, levelMap, schema) {
  const inputs = container.querySelectorAll('.gradebook-cell-input');

  inputs.forEach(input => {
    input.addEventListener('change', async (e) => {
      const el = e.target;
      const studentId = el.dataset.studentId;
      const key = el.dataset.key;
      const type = el.dataset.type;
      const target = Number(el.dataset.target) || 20;
      const rawVal = el.value.trim();

      const { subjectCode, stepLevel } = resolveClassSubjectAndStep(currentClass, levelMap);
      const stuObj = _cachedStudents.find(s => String(s.id) === String(studentId));
      const instCode = String(currentClass?.institution_code || stuObj?.institution_code || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
      const stuBatchName = stuObj?.batch_name || batchMap[stuObj?.batch_id]?.name || '';
      const stuProgramName = stuObj?.program_name || (instCode === 'CEC' ? 'Camp' : 'General');
      const subjPrefix = subjectCode.includes('STORY') ? 'Story' : (subjectCode.includes('GRAMMAR') ? 'Grammar' : (subjectCode.includes('SPEAK') ? 'Speaking' : (subjectCode.includes('GFS') ? 'GFS' : (subjectCode.includes('PRON') ? 'Pronunciation' : (subjectCode.includes('VOCAB') ? 'Vocab' : (subjectCode.includes('BASIC') ? 'Basic' : subjectCode))))));
      const colLabel = `${subjPrefix} ${key}`;

      if (rawVal === '') {
        // Clear manual grade in Google Sheets
        try {
          const { syncToSheets } = await import('../sheets-sync.js');
          await syncToSheets('deleteGrade', {
            institution: instCode,
            program: stuProgramName,
            batch: stuBatchName,
            stepLevel: Number(stepLevel || 1),
            student_id: studentId,
            subject_code: subjectCode,
            exam_key: key,
            field: colLabel
          });
        } catch (_) {}
        _cachedGrades = _cachedGrades.filter(a => !(a.student_id === studentId && normalizeGradeSlotKey(a.exam_key) === key));
        recalcStudentRow(studentId, schema);
        return;
      }

      const numVal = parseFloat(rawVal);
      if (isNaN(numVal) || numVal < 0) {
        el.style.borderColor = 'var(--grade-e)';
        return;
      }

      const pct = target > 0 ? Math.min(100, Math.round((numVal / target) * 10000) / 100) : 0;
      const grade = calculateGrade(pct);

      el.style.borderColor = 'var(--grade-b)';
      el.style.background = 'rgba(149, 255, 0, 0.15)';

      let saveRes = null;
      try {
        const { syncToSheets } = await import('../sheets-sync.js');
        const action = stepLevel === 99 ? 'upsertFinalEvaluation' : 'upsertGrades';
        saveRes = await syncToSheets(action, {
          institution: instCode,
          stepLevel: Number(stepLevel || 1),
          subjectCode,
          rows: [{
            student_id: studentId,
            batch: stuBatchName,
            level: stepLevel,
            name: stuObj?.name || '',
            program: stuProgramName,
            fields: { [colLabel]: numVal }
          }]
        });
      } catch (_) {}

      setTimeout(() => {
        el.style.borderColor = 'rgba(56, 189, 248, 0.45)';
        el.style.background = 'rgba(56, 189, 248, 0.08)';
      }, 800);

      if (saveRes?.ok !== false) {
        // Update in-memory cached grade
        let found = _cachedGrades.find(a => a.student_id === studentId && normalizeGradeSlotKey(a.exam_key) === key);
        if (found) {
          found.raw_score = numVal;
          found.percentage = pct;
          found.grade = grade;
        } else {
          _cachedGrades.push({ student_id: studentId, exam_key: key, raw_score: numVal, percentage: pct, grade: grade });
        }
        recalcStudentRow(studentId, schema);
      }
    });
  });

  // Click on interactive non-edit cells to turn into edit mode
  container.querySelectorAll('.gradebook-interactive-cell').forEach(cell => {
    cell.addEventListener('dblclick', () => {
      _activeGradebookEditMode = true;
      renderAcademicGradebook({ container, currentClass, students: window._currentClassStudents || [], batchMap, levelMap });
    });
  });
}

/**
 * Live recalculation of student row after inline edit
 */
function recalcStudentRow(studentId, schema) {
  const studentGrades = _cachedGrades.filter(a => a.student_id === studentId);
  const scores = {};
  studentGrades.forEach(a => { scores[a.exam_key] = a; });
  const fin = schema.calcFinal(scores);

  const scoreEl = document.getElementById(`final-score-${studentId}`);
  const gradeEl = document.getElementById(`final-grade-${studentId}`);
  const statusEl = document.getElementById(`final-status-${studentId}`);

  if (scoreEl) {
    scoreEl.innerHTML = fin.score != null ? (String(fin.score).includes('%') ? fin.score : `${fin.score} <span style="font-size: 12px; font-weight:400; color:var(--clr-text-3);">(${fin.pct}%)</span>`) : '—';
  }
  if (gradeEl) {
    gradeEl.innerHTML = fin.grade !== '—' ? formatGradeBadgeHtml(fin.grade, fin.pct) : '<span style="color:var(--clr-text-muted);">—</span>';
  }
  if (statusEl) {
    const isPassed = fin.pct != null && fin.pct >= 60;
    statusEl.textContent = fin.pct == null ? '—' : (isPassed ? 'PASSED' : 'REMEDIAL');
    statusEl.style.color = fin.pct == null ? 'var(--clr-text-3)' : (isPassed ? 'var(--grade-a)' : 'var(--grade-e)');
  }
}

/**
 * Export Gradebook to CSV
 */
function exportGradebookCsv(currentClass, rowStats, allCols) {
  const headers = ['NO', 'NIS', 'STUDENT NAME', 'BATCH', ...allCols.map(c => `${c.label} (/${c.target})`), 'SCORE', 'GRADE', 'STATUS'];
  const lines = [headers.join(',')];

  rowStats.forEach((r, idx) => {
    const s = r.student;
    const row = [
      idx + 1,
      `"${s.nis || ''}"`,
      `"${cleanStudentName(s.name)}"`,
      `"${s.batch_name || '134'}"`,
      ...allCols.map(c => r.scores[c.key]?.raw_score ?? ''),
      r.final.score ?? '',
      r.final.grade ?? '',
      r.final.pct != null && r.final.pct >= 60 ? 'PASSED' : 'REMEDIAL'
    ];
    lines.push(row.join(','));
  });

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Gradebook_${currentClass.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
