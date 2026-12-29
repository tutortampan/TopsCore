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
import { detectClassDiscipline, calculateGrade, formatGradeBadgeHtml, getDynamicScoreColor, resolveExamSlotFromTest, isManualEvaluationClass } from '../grading.js?v=20261202_v703';
import { renderSmartStudentName, cleanStudentName, autoFitStudentNames } from '../api.js?v=20261125_v688';
import { syncToSheets, normalizeAcademicSubjectCode, normalizeAcademicSlotKey, upsertAcademicAssessmentToSupabase, deleteAcademicAssessmentFromSupabase } from '../sheets-sync.js?v=20261201_v2';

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

function normalizeGradeSlotKey(rawKey, subjectCode = '') {
  const k = String(rawKey || '').trim().toUpperCase();
  const subj = String(subjectCode || '').trim().toUpperCase();
  const isPeriodicUSubj = ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(subj);
  if (k === 'U1') return 'EX1';
  if (k === 'U2') return 'EX2';
  if (k === 'U3') return 'EX3';
  if (!isPeriodicUSubj) {
    if (k === 'W1') return 'EX1';
    if (k === 'W2') return 'EX2';
    if (k === 'W3') return 'EX3';
    if (k === 'W4') return 'EX4';
  }
  return k;
}

/**
 * Schema definition for each class's columns and exam targets (Official Step 1/2/3 Min & Max SSOT)
 */
function getSubjectSchema(subjectCode, stepLevel, passPct = 0.60) {
  switch (subjectCode) {
    case 'VOCABULARY': {
      const ptTarget = stepLevel === 1 ? 30 : 50;
      const vTargets = stepLevel === 2
        ? { EX1: 120, EX2: 280, EX3: 440, EX4: 600 }
        : (stepLevel === 3
            ? { EX1: 200, EX2: 400, EX3: 600, EX4: 800 }
            : { EX1: 90, EX2: 210, EX3: 300, EX4: 450 });
      const vMins = stepLevel === 2
        ? { EX1: 75, EX2: 155, EX3: 235, EX4: 315 }
        : {
            EX1: Math.round(vTargets.EX1 * passPct),
            EX2: Math.round(vTargets.EX2 * passPct),
            EX3: Math.round(vTargets.EX3 * passPct),
            EX4: Math.round(vTargets.EX4 * passPct)
          };
      return {
        groups: [
          ...(stepLevel !== 3 ? [{
            title: 'DIAGNOSTIC',
            colorVar: '--primary-tactical',
            cols: [
              { key: 'PT', type: 'DIAGNOSTIC', min: null, target: ptTarget, label: 'PT' }
            ]
          }] : []),
          {
            title: 'WEEKLY WORD DEPOSITS',
            colorVar: '--grade-b',
            cols: [
              { key: 'EX1', type: 'WEEKLY_DEPOSIT', min: vMins.EX1, target: vTargets.EX1, label: 'EXP-1' },
              { key: 'EX2', type: 'WEEKLY_DEPOSIT', min: vMins.EX2, target: vTargets.EX2, label: 'EXP-2' },
              { key: 'EX3', type: 'WEEKLY_DEPOSIT', min: vMins.EX3, target: vTargets.EX3, label: 'EXP-3' },
              { key: 'EX4', type: 'WEEKLY_DEPOSIT', min: vMins.EX4, target: vTargets.EX4, label: 'EXP-4' }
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
        hideCompositeGrade: true,
        groups: [
          {
            title: 'WEEKLY PERFORMANCE EXAMS',
            colorVar: '--grade-d',
            cols: [
              { key: 'EX1', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EXP-1' },
              { key: 'EX2', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EXP-2' },
              { key: 'EX3', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EXP-3' },
              { key: 'EX4', type: 'WEEKLY_DEPOSIT', min: 3, target: 5, label: 'EXP-4' }
            ]
          }
        ],
        calcFinal: (scores) => {
          const keys = ['EX1', 'EX2', 'EX3', 'EX4'];
          const valid = keys.map(k => scores[k]?.raw_score).filter(v => v != null && v !== '');
          if (!valid.length) return { score: null, pct: null, grade: '—' };
          const avg = valid.reduce((a, b) => a + Number(b), 0) / valid.length;
          const pct = Math.round((avg / 5) * 100);
          return { score: avg.toFixed(2), pct, grade: calculateGrade(pct, { passThreshold: 40 }) };
        }
      };

    case 'GFS':
      return {
        groups: [
          {
            title: 'PERIODICAL EXAMS',
            colorVar: '--grade-a',
            cols: [
              { key: 'EX1', type: 'PERIODIC_EXAM', min: 12, target: 20, label: 'EXP-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: 12, target: 20, label: 'EXP-2' }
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
              { key: 'EX1', type: 'PERIODIC_EXAM', min: 10, target: 25, label: 'EXP-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: 10, target: 25, label: 'EXP-2' }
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
          ...(stepLevel !== 3 ? [{
            title: 'DIAGNOSTIC',
            colorVar: '--primary-tactical',
            cols: [
              { key: 'PT', type: 'DIAGNOSTIC', min: ptMin, target: ptTarget, label: 'PT' }
            ]
          }] : []),
          {
            title: 'PERIODICAL EXAMS',
            colorVar: '--grade-a',
            cols: [
              { key: 'EX1', type: 'PERIODIC_EXAM', min: gEx1Min, target: gEx1Target, label: 'EXP-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: gEx2Min, target: gEx2Target, label: 'EXP-2' }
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
      const ex1Label = ex1Test?.title ? `EXP-1 - ${ex1Test.title}` : 'EXP-1 - Tell Me What You See';
      const ex2Label = ex2Test?.title ? `EXP-2 - ${ex2Test.title}` : 'EXP-2 - 100 Questions';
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
              { key: 'EX1', type: 'PERIODIC_EXAM', min: spkExamMin, target: 25, label: 'EXP-1' },
              { key: 'EX2', type: 'PERIODIC_EXAM', min: spkExamMin, target: 25, label: 'EXP-2' },
              ...(stepLevel === 1 ? [{ key: 'PRACTICE', type: 'PRACTICE', min: 5, target: 25, label: 'EXP-3' }] : (stepLevel === 3 ? [{ key: 'EX3', type: 'PERIODIC_EXAM', min: spkExamMin, target: 25, label: 'EXP-3' }] : []))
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
export async function renderAcademicGradebook({ container, currentClass, students = [], batchMap = {}, levelMap = {}, skipInfobar = false, cbtTests = null, _preloadedSheetsRows = null }) {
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
  const isManualClass = isManualEvaluationClass(currentClass);
  const isCbtVocab = subjectCode === 'VOCABULARY' && !isManualClass;

  // Prepare unified CBT exam map upfront using SSOT resolveExamSlotFromTest
  const colMetaMap = {};
  (schema?.groups || []).forEach(g => (g.cols || []).forEach(c => { colMetaMap[c.key] = c; }));
  const examMap = {};
  let examTestIds = [];
  if (_cachedCbtTests.length > 0 && studentIds.length > 0) {
    _cachedCbtTests.forEach((t, idx) => {
      let slot = resolveExamSlotFromTest(t, subjectCode, stepLevel);
      if (subjectCode === 'BASIC') {
        const code = String(t.shell_code || '').toUpperCase();
        const title = String(t.title || '').toLowerCase();
        const themeCode = String(t.payload?.theme_code || '').toUpperCase();
        if (title.includes('tell me') || code.includes('1BSC-A') || code.includes('1BAS-A') || themeCode === 'A') {
          slot = 'EX1';
        } else if (title.includes('100 question') || title.includes('selection') || code.includes('1BSC-B') || code.includes('1BSC-C') || code.includes('1BAS-B') || code.includes('1BAS-C') || themeCode === 'B' || themeCode === 'C') {
          slot = 'EX2';
        } else if (!slot) {
          slot = idx === 0 ? 'EX1' : (idx === 1 ? 'EX2' : null);
        }
      }
      if (!slot) return;
      const colMeta = colMetaMap[slot];
      if (!colMeta || (isManualClass && colMeta.type === 'WEEKLY_DEPOSIT')) return;
      examMap[t.id] = { slot, test: t };
    });
    examTestIds = Object.keys(examMap);
  }

  if (studentIds.length > 0) {
    const sheetsPromise = (!isCbtVocab)
      ? (async () => {
          try {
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
        })()
      : Promise.resolve({ ok: true, rows: [] });

    const cbtPromise = examTestIds.length > 0
      ? supabase
          .from('attempts')
          .select('student_id, test_id, score, total_questions, percentage, effective_score, status, is_manual_override, is_forgiven, forgiven_reason, is_remedial, is_remedial_unlocked')
          .in('student_id', studentIds)
          .in('test_id', examTestIds)
          .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded', 'completed', 'SUBMITTED', 'AUTO_SUBMITTED', 'EVALUATED', 'GRADED', 'COMPLETED'])
      : Promise.resolve({ data: null });

    const sbSubjectCode = normalizeAcademicSubjectCode(subjectCode);
    const sbSaaPromise = (!isCbtVocab && [1, 2, 3].includes(Number(stepLevel)) && sbSubjectCode)
      ? supabase
          .from('student_academic_assessments')
          .select('student_id, step_level, subject_code, assessment_key, raw_score, target_score, percentage, grade')
          .in('student_id', studentIds)
          .eq('step_level', Number(stepLevel))
          .eq('subject_code', sbSubjectCode)
      : Promise.resolve({ data: null });

    // Supabase-First Non-Blocking Render: render immediately from Supabase (~200ms);
    // hydrate from Google Sheets in the background only if not already preloaded.
    const [sbSaaRes, cbtRes] = await Promise.all([sbSaaPromise, cbtPromise]);
    if (!isCbtVocab) {
      const sheetRows = Array.isArray(_preloadedSheetsRows) ? _preloadedSheetsRows : [];
      const sbRows = Array.isArray(sbSaaRes?.data)
        ? sbSaaRes.data.map(r => ({
            student_id: r.student_id,
            step_level: r.step_level,
            subject_code: r.subject_code,
            exam_key: r.assessment_key,
            raw_score: r.raw_score,
            target_score: r.target_score,
            percentage: r.percentage,
            grade: r.grade
          }))
        : [];
      const mergedMap = new Map();
      const isPeriodicUSubj = ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(sbSubjectCode);
      sheetRows.forEach(r => {
        const rawK = String(r.exam_key || '').trim().toUpperCase();
        if (isPeriodicUSubj && /^W[1-4]$/.test(rawK)) return;
        const ek = normalizeGradeSlotKey(rawK, sbSubjectCode);
        if (r.student_id && ek) mergedMap.set(`${r.student_id}::${ek}`, { ...r, exam_key: ek });
      });
      const sbKeys = new Set();
      sbRows.forEach(r => {
        const rawK = String(r.exam_key || '').trim().toUpperCase();
        if (isPeriodicUSubj && /^W[1-4]$/.test(rawK)) return;
        if (sbSubjectCode === 'VOCABULARY' && /^EX[1-4]$/.test(rawK) && Number(r.target_score || 0) >= 200 && Number(r.raw_score || 0) <= 100) return;
        const ek = normalizeGradeSlotKey(rawK, sbSubjectCode);
        if (r.student_id && ek) {
          sbKeys.add(`${r.student_id}::${ek}`);
          if (!mergedMap.has(`${r.student_id}::${ek}`)) {
            mergedMap.set(`${r.student_id}::${ek}`, { ...r, exam_key: ek });
          }
        }
      });
      exams = Array.from(mergedMap.values());

      if (_preloadedSheetsRows === null) {
        sheetsPromise.then(sheetsRes => {
          const bgRows = Array.isArray(sheetsRes?.rows) ? sheetsRes.rows : [];
          if (!bgRows.length) return;
          const hasNewFromSheets = bgRows.some(r => {
            const ek = normalizeGradeSlotKey(r.exam_key);
            return r.student_id && ek && !sbKeys.has(`${r.student_id}::${ek}`);
          });
          if (hasNewFromSheets && document.body.contains(container) && _activeClassId === currentClass.id) {
            renderAcademicGradebook({ container, currentClass, students, batchMap, levelMap, skipInfobar, cbtTests, _preloadedSheetsRows: bgRows });
          }
        }).catch(() => {});
      }
    }

    // Load CBT Periodic Exams & Admin Overrides (Words+Phrases bucketed for CBT Vocab; Admin Override wins)
    const cbtAtts = cbtRes?.data;
    if (Array.isArray(cbtAtts)) {
      const bestByStudentKey = {};
      const vocabBuckets = new Map();

      cbtAtts.forEach(att => {
        const entry = examMap[att.test_id];
        if (!entry) return;
        const exKey = entry.slot;
        const tObj = entry.test || {};
        const targetScore = Number(colMetaMap[exKey]?.target || 100);
        const isAdminOverride = Boolean(att.is_manual_override);
        const isRem = Boolean(att.is_remedial_unlocked || att.is_remedial);
        const isForgiven = Boolean(att.is_forgiven);
        const fr = String(att.forgiven_reason || '');

        if (isCbtVocab) {
          const rawSc = att.score != null ? Number(att.score) : null;
          const tq = Number(att.total_questions || 0);
          const shellUp = String(tObj.shell_code || '').toUpperCase();
          const titleUp = String(tObj.title || '').toUpperCase();
          const isExplicitWords = fr.includes('[SECTION: WORDS]');
          const isExplicitPhrases = fr.includes('[SECTION: PHRASES]');
          const isPhrases = isExplicitPhrases || (!isExplicitWords && (shellUp.includes('PHRASES') || titleUp.includes('PHRASES') || (tq > 0 && tq <= 100 && tq < targetScore * 0.4)));
          const isUnified = !isExplicitWords && !isExplicitPhrases && tq > 0 && tq >= targetScore;
          const sectionCap = isUnified ? targetScore : (tq > 0 ? tq : targetScore);
          let sc = rawSc;
          if (isRem && !isAdminOverride && !isForgiven && sc !== null && !isNaN(sc)) {
            sc = Math.min(sc, Math.round(sectionCap * 0.6));
          }
          if (isForgiven || isAdminOverride || att.effective_score != null) {
            let effPct = isForgiven
              ? Math.max(60, Number(att.effective_score ?? att.percentage ?? 60))
              : (att.effective_score != null ? Number(att.effective_score) : null);
            if (effPct != null && !isNaN(effPct)) {
              if (isRem && !isAdminOverride && !isForgiven) effPct = Math.min(effPct, 60);
              const effPts = Math.round((effPct / 100) * sectionCap);
              if (sc === null || isNaN(sc) || isAdminOverride || (isForgiven && effPts > sc)) {
                sc = effPts;
              }
            }
          }
          if (sc === null || isNaN(sc)) return;
          const mapKey = `${att.student_id}:${exKey}`;
          if (!vocabBuckets.has(mapKey)) {
            vocabBuckets.set(mapKey, { student_id: att.student_id, exam_key: exKey, unified: null, unifiedOverride: false, words: null, wordsOverride: false, phrases: null, phrasesOverride: false, targetScore });
          }
          const b = vocabBuckets.get(mapKey);
          if (isUnified) {
            if (isAdminOverride || (!b.unifiedOverride && (b.unified === null || sc > b.unified))) {
              b.unified = sc;
              if (isAdminOverride) b.unifiedOverride = true;
            }
          } else if (isPhrases) {
            if (isAdminOverride || (!b.phrasesOverride && (b.phrases === null || sc > b.phrases))) {
              b.phrases = sc;
              if (isAdminOverride) b.phrasesOverride = true;
            }
          } else {
            if (isAdminOverride || (!b.wordsOverride && (b.words === null || sc > b.words))) {
              b.words = sc;
              if (isAdminOverride) b.wordsOverride = true;
            }
          }
          return;
        }

        const tq = Number(att.total_questions || 100);
        let pct = att.effective_score != null
          ? Number(att.effective_score)
          : (att.percentage != null ? Number(att.percentage) : (tq > 0 ? (Number(att.score || 0) / tq) * 100 : 0));
        if (isForgiven) pct = Math.max(60, pct);
        if (isRem && !isAdminOverride && !isForgiven) pct = Math.min(pct, 60);
        let rawScore = targetScore === 100 && (att.effective_score != null || att.percentage != null || isForgiven || isRem)
          ? Math.round(pct)
          : (att.score != null ? Number(att.score) : Math.round((pct / 100) * targetScore));
        if (isRem && !isAdminOverride && !isForgiven) {
          const capVal = targetScore <= 5 ? Math.round((0.6 * targetScore) * 10) / 10 : Math.round(0.6 * targetScore);
          rawScore = Math.min(rawScore, capVal);
        }
        const effectivePct = targetScore > 0 ? Math.min(100, Math.round((rawScore / targetScore) * 10000) / 100) : pct;
        const mapKey = `${att.student_id}:${exKey}`;
        const prev = bestByStudentKey[mapKey];
        if (isAdminOverride || !prev || (!prev.is_manual_override && rawScore > prev.raw_score)) {
          bestByStudentKey[mapKey] = {
            student_id: att.student_id,
            exam_key: exKey,
            raw_score: rawScore,
            percentage: effectivePct,
            grade: calculateGrade(effectivePct),
            is_cbt_fallback: true,
            is_manual_override: isAdminOverride
          };
        }
      });

      if (isCbtVocab) {
        vocabBuckets.forEach((b, mapKey) => {
          const splitSum = (b.words || 0) + (b.phrases || 0);
          const hasSplit = b.words !== null || b.phrases !== null;
          const best = b.unified !== null && (!hasSplit || b.unified >= splitSum) ? b.unified : splitSum;
          if (best !== null && !isNaN(best)) {
            const rawScore = Math.min(b.targetScore, Math.round(best));
            const effectivePct = b.targetScore > 0 ? Math.min(100, Math.round((rawScore / b.targetScore) * 10000) / 100) : 0;
            bestByStudentKey[mapKey] = {
              student_id: b.student_id,
              exam_key: b.exam_key,
              raw_score: rawScore,
              percentage: effectivePct,
              grade: calculateGrade(effectivePct),
              is_cbt_fallback: true,
              is_manual_override: b.unifiedOverride || b.wordsOverride || b.phrasesOverride
            };
          }
        });
      }

      Object.values(bestByStudentKey).forEach(fb => {
        const hasManual = exams.some(a => a.student_id === fb.student_id && normalizeGradeSlotKey(a.exam_key) === fb.exam_key);
        if (!hasManual || fb.is_manual_override) {
          if (hasManual) {
            exams = exams.filter(a => !(a.student_id === fb.student_id && normalizeGradeSlotKey(a.exam_key) === fb.exam_key));
          }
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

  // Build dynamic <colgroup> so table-layout:fixed fits 100% on desktop with zero horizontal scroll
  const gbAvailW = Math.max(960, (container?.clientWidth || window.innerWidth || 1280) - 2);
  const gbDataColCount = allCols.reduce((acc, c) => acc + (c.min != null ? 3 : 2), 0);
  const gbBtcW = 48, gbNisW = 64;
  const gbScrW = schema.hideCompositeScoreGrade ? 0 : 72;
  const gbStsW = 68;
  const gbNameW = Math.max(150, Math.min(220, Math.round(gbAvailW * 0.165)));
  const gbRemainW = Math.max(120, gbAvailW - gbBtcW - gbNisW - gbNameW - gbScrW - gbStsW);
  const gbDataW = Math.max(24, Math.floor(gbRemainW / Math.max(1, gbDataColCount)));
  const gbFinalNameW = gbNameW + Math.max(0, gbAvailW - (gbBtcW + gbNisW + gbNameW + gbDataW * gbDataColCount + gbScrW + gbStsW));
  const gbCompCols = `${schema.hideCompositeScoreGrade ? '' : `<col style="width:${gbScrW}px;">`}<col style="width:${gbStsW}px;">`;
  const gbColgroupHtml = `<colgroup><col style="width:${gbBtcW}px;"><col style="width:${gbNisW}px;"><col style="width:${gbFinalNameW}px;">${`<col style="width:${gbDataW}px;">`.repeat(gbDataColCount)}${gbCompCols}</colgroup>`;

  // Build HTML Table Matrix (Strict Single Perimeter Ownership & 3-Tier Sticky Header with PTS | MIN | MAX)
  let html = `
    <div class="academic-gradebook-wrapper table-wrap" style="flex:1 1 0; min-height:0; display:flex; flex-direction:column; overflow-y:auto; overflow-x:hidden; position:relative; background:var(--admin-surface-card); border-radius:10px;">
      <table class="topscore-table gradebook-table datagrid-table" id="academic-gradebook-grid" style="table-layout:fixed; width:100%; max-width:100%; min-width:0; border-collapse:collapse; font-size:12px !important; text-align:left;">
        ${gbColgroupHtml}
        <thead class="datagrid-thead has-super-headers">
          <!-- TIER 1: GROUP SUPER-HEADERS (top:0, height:30px) -->
          <tr class="datagrid-super-header-row" style="position:sticky; top:0; z-index:11; background:var(--admin-header-bg, #111111);">
            <th colspan="3" class="super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider" style="height:30px; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); text-transform:uppercase; letter-spacing:0.4px; color:var(--admin-text-main, #f8fafc); text-align:center; background:var(--admin-header-bg, #111111);">
              STUDENTS DATA
            </th>
            ${schema.groups.map(g => {
              const gSpan = g.cols.reduce((acc, c) => acc + (c.min != null ? 3 : 2), 0);
              return `
                <th colspan="${gSpan}" class="super-hdr super-hdr-divider" style="height:30px; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); text-transform:uppercase; letter-spacing:0.4px; color:var(${g.colorVar || '--primary-tactical'}); text-align:center; background:var(--admin-header-bg, #111111);">
                  ${escapeHtml(g.title)}
                </th>
              `;
            }).join('')}
            <th colspan="${schema.hideCompositeScoreGrade ? 1 : 2}" class="super-hdr" style="height:30px; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); text-transform:uppercase; letter-spacing:0.4px; color:var(--admin-header-text, #ffffff); text-align:center; background:var(--admin-header-bg, #111111);">
              CLASS COMPOSITE
            </th>
          </tr>

          <!-- TIER 2: EXAM SUB-HEADERS (top:30px, height:30px) -->
          <tr class="datagrid-sub-header-row" style="position:sticky; top:30px; z-index:10; background:var(--admin-header-bg, #111111);">
            <th rowspan="2" class="datagrid-rowspan-2-header" style="text-align:center; padding:0 4px; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); background:var(--admin-header-bg, #111111); white-space:nowrap;">BATCH</th>
            <th rowspan="2" class="datagrid-rowspan-2-header" style="text-align:center; padding:0 4px; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); background:var(--admin-header-bg, #111111); white-space:nowrap;">NIS</th>
            <th rowspan="2" class="datagrid-rowspan-2-header super-hdr-divider col-name" style="text-align:center !important; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); background:var(--admin-header-bg, #111111); white-space:nowrap;">STUDENT NAME</th>

            ${allCols.map(col => {
              const cSpan = col.min != null ? 3 : 2;
              return `
                <th colspan="${cSpan}" class="${col.isGroupEnd ? 'super-hdr-divider' : ''}" style="text-align:center; height:30px; padding:0 4px; font-size:12px; font-weight:var(--fw-strong); color:var(${col.groupColor || '--primary-tactical'}); background:var(--admin-header-bg, #111111); white-space:nowrap;">
                  ${escapeHtml(col.label)}
                </th>
              `;
            }).join('')}

            ${schema.hideCompositeScoreGrade ? '' : `
            <th rowspan="2" class="datagrid-rowspan-2-header" style="text-align:center; padding:0 4px; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-header-text, #ffffff); background:var(--admin-header-bg, #111111); white-space:nowrap;">SCR</th>
            `}
            <th rowspan="2" class="datagrid-rowspan-2-header" style="text-align:center; padding:0 4px; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-header-text, #ffffff); background:var(--admin-header-bg, #111111); white-space:nowrap;">STATUS</th>
          </tr>

          <!-- TIER 3: PTS | MIN | MAX SUB-SUB HEADERS (top:60px, height:30px) -->
          <tr class="datagrid-sub-sub-header-row" style="position:sticky; top:60px; z-index:9; background:var(--admin-header-bg, #111111);">
            ${allCols.map(col => `
              <th class="datagrid-sub-sub-header" style="text-align:center; height:30px; padding:0 2px; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); background:var(--admin-header-bg, #111111); white-space:nowrap;">EXP</th>
              ${col.min != null ? `<th class="datagrid-sub-sub-header" style="text-align:center; height:30px; padding:0 2px; font-size:12px; font-weight:400; color:var(--admin-text-muted); background:var(--admin-header-bg, #111111); white-space:nowrap;">MIN</th>` : ''}
              <th class="datagrid-sub-sub-header ${col.isGroupEnd ? 'super-hdr-divider' : ''}" style="text-align:center; height:30px; padding:0 2px; font-size:12px; font-weight:400; color:var(--admin-text-muted); background:var(--admin-header-bg, #111111); white-space:nowrap;">MAX</th>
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
              <tr data-student-id="${s.id}" style="transition:background 0.15s ease;">
                <td style="text-align:center; padding:0 4px; font-variant-numeric:tabular-nums;">
                  <span style="color:var(--clr-text-3); font-size:12px; font-weight:var(--fw-body);">${escapeHtml(bName)}</span>
                </td>
                <td style="text-align:center; padding:0 4px; font-variant-numeric:tabular-nums;">
                  <span style="color:${s.nis ? 'var(--clr-text-1)' : 'var(--clr-text-3)'}; font-size:12px; font-weight:${s.nis ? 'var(--fw-strong)' : 'var(--fw-body)'};">${escapeHtml(s.nis || '—')}</span>
                </td>
                <td class="super-hdr-divider" style="text-align:left !important; padding:0 10px !important; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); white-space:nowrap;">
                  ${renderSmartStudentName(s.name, { nickname: s.nickname || '', studentId: s.id })}
                </td>

                ${allCols.map(col => {
                  const item = row.scores[col.key];
                  const raw = item?.raw_score != null ? Number(item.raw_score) : '';
                  const cellId = `cell-${s.id}-${col.key}`;
                  const minCell = col.min != null
                    ? `<td style="text-align:center; padding:0 3px; font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:var(--clr-text-3);">${col.min}</td>`
                    : '';
                  const maxCell = `<td class="${col.isGroupEnd ? 'super-hdr-divider' : ''}" style="text-align:center; padding:0 3px; font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:var(--clr-text-3);">${col.target}</td>`;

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
                               onfocus="this.style.boxShadow='inset 0 0 0 1.5px var(--primary-tactical)'; this.style.background='transparent';"
                               onblur="this.style.boxShadow='none'; this.style.background='transparent';"
                               style="width:100%; height:20px; line-height:20px; padding:0; text-align:center; background:transparent; border:none; border-radius:0; color:var(--clr-text-1); font-size:12px; font-weight:400; outline:none; box-sizing:border-box; min-width:0;" />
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
                        <span style="font-weight:var(--fw-strong); color:${ptsColor};">
                          ${scoreDisplay}
                        </span>
                      </td>
                      ${minCell}
                      ${maxCell}
                    `;
                  }
                }).join('')}

                ${schema.hideCompositeScoreGrade ? '' : `
                <!-- COMPOSITE SCR -->
                <td id="final-score-${s.id}" style="text-align:center; padding:6px; font-weight:var(--fw-strong); color:var(--clr-text-1);">
                  ${fin.score != null ? (String(fin.score).includes('%') ? fin.score : `${fin.score} <span style="font-size: 12px; font-weight:var(--fw-body); color:var(--clr-text-3);">(${fin.pct}%)</span>`) : '—'}
                </td>
                `}

                <!-- COMPOSITE STATUS -->
                <td id="final-status-${s.id}" style="text-align:center; padding:6px; font-weight:var(--fw-strong); font-size: 12px; color:${statusColor};">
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
  autoFitStudentNames(container);

  // Bind Inline Auto-Save and Edit Handlers
  setupGradebookInteractions(container, currentClass, batchMap, levelMap, schema);

  // Sync Authoritative Sub-Panel (40px Lower Panel SSOT)
  if (!skipInfobar && typeof window.setBottomInfobar === 'function') {
    const neutralGhostStyle = 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--dark-chrome, #222222);border:none;color:#e5e7eb;transition:all 0.15s ease;';
    const editActiveStyle = 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--quad-c);border:1px solid var(--quad-c);color:#ffffff;transition:all 0.15s ease;';
    const leftHtml = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="background:var(--dark-chrome, #222222); color:#e5e7eb; font-weight:var(--fw-strong); padding:0 10px; height:30px; line-height:30px; border-radius:10px; font-size:12px; text-transform:uppercase; letter-spacing:0.03em; display:inline-flex; align-items:center;">
          ${escapeHtml(discipline)} MANUAL GRADEBOOK
        </span>
      </div>
    `;

    const centerHtml = `
      <div style="display:flex; align-items:center; gap:10px; font-size:12px;">
        <span style="color:var(--clr-text-2);">${students.length} Enrolled • Step ${stepLevel}</span>
        <span>·</span>
        <span>Class Avg: <strong style="color:var(--grade-a);">${classAvgPct}%</strong></span>
        <span>·</span>
        <span>Passing Rate: <strong style="color:var(--grade-c, #facc15);">${passRate}%</strong></span>
      </div>
    `;

    const speechReevalBtn = discipline === 'STORYTELLING'
      ? `<button type="button" class="btn btn-sm" id="btn-gb-speech-reeval" style="height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12);border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45);color:var(--quad-c);transition:all 0.15s ease;">${getSvgIcon('mic', 12)} Speech re-Evaluation</button>`
      : '';

    const rightHtml = `
      <div style="display:flex; align-items:center; gap:8px;">
        ${speechReevalBtn}
        <button type="button" class="btn btn-sm" id="btn-export-gb-csv" style="${neutralGhostStyle}">
          ${getSvgIcon('download', 12)} Export CSV
        </button>
        <button type="button" class="btn btn-sm" id="btn-toggle-gb-edit" style="${_activeGradebookEditMode ? editActiveStyle : neutralGhostStyle}">
          ${_activeGradebookEditMode ? 'Finish Editing' : 'Toggle Edit Mode (M)'}
        </button>
      </div>
    `;

    window.setBottomInfobar(leftHtml, rightHtml, centerHtml);

    // Bind bottom infobar buttons
    document.getElementById('btn-gb-speech-reeval')?.addEventListener('click', () => {
      if (typeof window.openStorytellingReevalModal === 'function') {
        window.openStorytellingReevalModal(currentClass?.id || '', currentClass?.name || 'Storytelling');
      }
    });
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
        // Clear manual grade (and Admin Override in attempts for CBT/System classes)
        try {
          const sb = await getSupabase();
          if (!isManualEvaluationClass(currentClass)) {
            const matchingTest = (_cachedCbtTests || []).find(t => resolveExamSlotFromTest(t, subjectCode, stepLevel) === key);
            if (matchingTest) {
              await sb.from('attempts').delete().eq('student_id', studentId).eq('test_id', matchingTest.id).eq('is_manual_override', true);
            }
          }
          await Promise.all([
            deleteAcademicAssessmentFromSupabase(sb, {
              studentId,
              stepLevel,
              subjectCode,
              assessmentKey: key
            }),
            syncToSheets('deleteGrade', {
              institution: instCode,
              program: stuProgramName,
              batch: stuBatchName,
              stepLevel: Number(stepLevel || 1),
              student_id: studentId,
              subject_code: subjectCode,
              exam_key: key,
              field: colLabel
            })
          ]);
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
      el.style.background = 'rgba(108, 230, 21, 0.15)';

      let saveRes = null;
      const isManualClass = isManualEvaluationClass(currentClass);
      try {
        // For CBT/System classes (Basic English, Vocab L2/L3, TOP Vocab), persist Admin Override directly to `attempts`
        // so Workstation (app.js), Raport (student-management.js), and Tutor Desk (tutor.js) stay 100% synced!
        if (!isManualClass) {
          const matchingTest = (_cachedCbtTests || []).find(t => resolveExamSlotFromTest(t, subjectCode, stepLevel) === key);
          if (matchingTest) {
            const sb = await getSupabase();
            const { data: existingOvr } = await sb
              .from('attempts')
              .select('id')
              .eq('student_id', studentId)
              .eq('test_id', matchingTest.id)
              .eq('is_manual_override', true)
              .limit(1);
            const nowIso = new Date().toISOString();
            if (Array.isArray(existingOvr) && existingOvr.length > 0) {
              const { error: upErr } = await sb.from('attempts').update({
                score: numVal,
                total_questions: target,
                percentage: pct,
                effective_score: pct,
                grade,
                is_passed: pct >= 60,
                status: 'evaluated',
                submitted_at: nowIso
              }).eq('id', existingOvr[0].id);
              if (!upErr) saveRes = { ok: true };
            } else {
              const { error: insErr } = await sb.from('attempts').insert({
                student_id: studentId,
                test_id: matchingTest.id,
                score: numVal,
                total_questions: target,
                percentage: pct,
                effective_score: pct,
                grade,
                is_passed: pct >= 60,
                is_manual_override: true,
                status: 'evaluated',
                submitted_at: nowIso,
                test_shell_code: matchingTest.shell_code || null,
                test_title: matchingTest.title || null,
                test_type: matchingTest.test_type || null
              });
              if (!insErr) saveRes = { ok: true };
            }
          }
        }

        const sb = await getSupabase();
        const action = stepLevel === 99 ? 'upsertFinalEvaluation' : 'upsertGrades';
        const [sbSaveRes, sheetsSave] = await Promise.all([
          stepLevel !== 99
            ? upsertAcademicAssessmentToSupabase(sb, {
                studentId,
                batchId: stuObj?.batch_id,
                classId: _activeClassId,
                stepLevel,
                subjectCode,
                assessmentKey: key,
                rawScore: numVal,
                targetScore: target,
                percentage: pct,
                grade
              })
            : Promise.resolve({ ok: false, skipped: true }),
          syncToSheets(action, {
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
          })
        ]);
        if (!saveRes) {
          saveRes = (sheetsSave && sheetsSave.ok !== false)
            ? sheetsSave
            : (sbSaveRes && sbSaveRes.ok ? sbSaveRes : sheetsSave);
        }
      } catch (_) {}

      setTimeout(() => {
        el.style.borderColor = saveRes && saveRes.ok !== false ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45)' : 'var(--grade-e)';
        el.style.background = saveRes && saveRes.ok !== false ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.08)' : 'rgba(239, 68, 68, 0.12)';
      }, 800);

      if (saveRes && saveRes.ok !== false) {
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
    scoreEl.innerHTML = fin.score != null ? (String(fin.score).includes('%') ? fin.score : `${fin.score} <span style="font-size: 12px; font-weight:var(--fw-body); color:var(--clr-text-3);">(${fin.pct}%)</span>`) : '—';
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
