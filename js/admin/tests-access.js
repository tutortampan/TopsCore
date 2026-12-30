/**
 * TopsCore — Test Access & Live Test Sessions Controller (v5.8.0)
 * Integrated under Domain C: Class Hub (Vocabulary Class & Curriculum).
 *
 * Features:
 * 1. Unified Theme Test Cards (Theme A, B, C, D): Words Test & Phrases Test unified into 1 Theme Card.
 * 2. 2 Distinct Session Opening Triggers: "Open Normal Session" & "Open Remedial Session".
 * 3. Smart Eligibility Engine:
 *    - Normal Mode: Prerequisite tasks completed (>= 60%). Passed students remain visible for score improvement.
 *    - Remedial Mode: Prerequisite tasks completed (>= 60%) & not passed (< 60% or not taken). Passed students are excluded from remedial.
 * 4. Late Student Addition (+ Late Arrival):
 *    - ONLY displays eligible students who are NOT yet enrolled in the exam session.
 *    - Enrolled students are 100% hidden.
 *    - Automatically inherits session mode (Normal / Remedial) without manual toggles.
 *    - Remaining time tracks running global session duration.
 * 5. 1-Click Dual Activation: Opens/closes Words Test and Phrases Test synchronously in database.
 */

import {
  openTestSession,
  addLateStudentsToSession,
  removeStudentFromTestSession,
  fetchLiveTestSessionData,
  closeTestSession,
  extendTestSessionTime,
  extendIndividualAttemptTime,
  reopenStudentAttempt,
  updateLiveSessionModality,
  getGrade,
  getBatchScheduleConfig,
  cleanStudentName,
  isCecVocabularyTest,
  getServerTimeWita,
  resetStudentTestAlarms,
  clearAdminCache
} from '../api.js?v=20261230_v726';
import { getSupabase } from '../supabase.js?v=20261230_v726';
import { getStudentEnglishAreaDebtMap } from '../english-area-store.js?v=20261230_v726';
import { getGradeColorByScore, getDynamicScoreColor, getInvertedGradeColor, detectClassDiscipline } from '../grading.js?v=20261230_v726';
import { showToast, showLoading, hideLoading, escapeHtml } from '../app.js?v=20261230_v726';
import { getSvgIcon } from '../svg-icons.js?v=20261230_v726';
import { formatExamDuration, formatExamClockHm, renderExamCardMetaRows } from '../components/exam-card.js?v=20261230_v726';

const THEME_PALETTES = {
  'A': { color: 'var(--quad-a, #ef4444)', bgRgba: 'rgba(var(--quad-a-rgb, 239, 68, 68), 0.08)', borderRgba: 'rgba(var(--quad-a-rgb, 239, 68, 68), 0.35)' },
  'B': { color: 'var(--quad-b, #f47c2d)', bgRgba: 'rgba(var(--quad-b-rgb, 244, 124, 45), 0.08)', borderRgba: 'rgba(var(--quad-b-rgb, 244, 124, 45), 0.35)' },
  'C': { color: 'var(--quad-c, #6ce615)', bgRgba: 'rgba(var(--quad-c-rgb, 108, 230, 21), 0.08)', borderRgba: 'rgba(var(--quad-c-rgb, 108, 230, 21), 0.35)' },
  'D': { color: 'var(--quad-d)', bgRgba: 'rgba(var(--quad-d-rgb, 56, 189, 248), 0.08)', borderRgba: 'rgba(var(--quad-d-rgb, 56, 189, 248), 0.35)' },
  'G': { color: 'var(--quad-a, #ef4444)', bgRgba: 'rgba(var(--quad-a-rgb, 239, 68, 68), 0.08)', borderRgba: 'rgba(var(--quad-a-rgb, 239, 68, 68), 0.35)' }
};
const DEFAULT_THEME_PALETTE = { color: 'var(--quad-a, #ef4444)', bgRgba: 'rgba(var(--quad-a-rgb, 239, 68, 68), 0.08)', borderRgba: 'rgba(var(--quad-a-rgb, 239, 68, 68), 0.35)' };

let _activeClassHubContext = null;
let _selectedBatchId = null;
let _selectedMatrixTheme = 'A';
let _selectedExamKey = null;
let _selectedExamClassId = null;
let _currentOpenModalTheme = null;
let _currentOpenModalMode = 'normal'; // 'normal' | 'remedial'
let _currentLateModalTheme = null;

const _roomExamSyncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('topscore_exam_session_sync') : null;

function broadcastRoomExamSync(payload = {}) {
  try {
    if (_roomExamSyncChannel) {
      _roomExamSyncChannel.postMessage({ ...payload, source: 'room', ts: Date.now() });
    }
  } catch (_) {}
  try {
    window._roomCrossDeviceSyncHandle?.notify?.(payload);
  } catch (_) {}
}

if (_roomExamSyncChannel) {
  _roomExamSyncChannel.onmessage = (ev) => {
    const msg = ev?.data;
    if (!msg || msg.source === 'room') return;
    if (window._classHubCache) {
      if (msg.classId) delete window._classHubCache[msg.classId];
      else window._classHubCache = {};
    }
    if (typeof clearAdminCache === 'function') {
      try { clearAdminCache('tests'); } catch (_) {}
    }
    const testSessEl = document.getElementById('class-test-sessions-container');
    const feEl = document.getElementById('class-final-exam-container');
    if ((testSessEl || feEl) && typeof window.renderClassHub === 'function') {
      window._forceClassHubRefresh = true;
      window.renderClassHub(document.getElementById('admin-content-area'));
    }
  };
}

function invalidateClassHubCache(context) {
  if (window._classHubCache && context?.classId) {
    delete window._classHubCache[context.classId];
  }
  broadcastRoomExamSync({ type: 'CBT_SESSION_UPDATED', classId: context?.classId || null });
}

function getExamItemKey(t, idx = 0) {
  if (!t) return '';
  return String(t.examTest?.id || t.wordsTest?.id || t.phrasesTest?.id || `${t.code || 'EXAM'}_${idx}`);
}

function findThemeByEventTarget(el, themesData) {
  const examKey = el?.getAttribute('data-exam-key');
  if (examKey) {
    const byKey = themesData.find((t, idx) => getExamItemKey(t, idx) === examKey);
    if (byKey) return byKey;
  }
  const themeCode = el?.getAttribute('data-theme');
  return themesData.find(t => t.code === themeCode);
}

/**
 * Dynamic Test Theme Code Extractor SSOT
 * Extracts Theme Code ('A', 'B', 'C', 'D', 'G', etc.) across all legacy and standard test formulas.
 */
export function getTestThemeCode(t) {
  if (!t) return '';
  const pl = t.payload || {};
  if (pl.theme_code) return String(pl.theme_code).toUpperCase();
  const shell = String(t.shell_code || pl.shell_code || '').toUpperCase();
  if (shell) {
    const parts = shell.split('-');
    if (parts.length >= 4 && parts[2]) {
      const m = parts[2].match(/^([A-Za-z])/);
      if (m) return m[1].toUpperCase();
    }
    const legacy = shell.replace(/^[0-9]+/, '');
    if (legacy && /^[A-Za-z]/.test(legacy)) {
      return legacy.charAt(0).toUpperCase();
    }
  }
  const title = String(t.title || '');
  const mTheme = title.match(/Theme\s+([A-Za-z])/i);
  if (mTheme) return mTheme[1].toUpperCase();
  const mCode = title.match(/\b(?:Task|Exam)\s+([A-Za-z])/i) || title.match(/\b([A-Za-z])[0-9]?\s+(?:Words|Phrases|Task|Exam)\b/i);
  if (mCode) return mCode[1].toUpperCase();
  return '';
}

/**
 * Builds and evaluates themesData for class tests & eligibility
 */
export function buildClassThemesData(classTests = [], context = {}, selectedBatchId = null, activeBatchStudents = []) {
  const currentClass = context.currentClass;
  const className = context.className;
  const allAttempts = context.allAttempts || [];
  const discipline = detectClassDiscipline(currentClass || className);
  const isVocab = discipline === 'VOCABULARY';

  let themesData = [];

  if (isVocab) {
    const discoveredCodes = [...new Set(classTests.map(t => getTestThemeCode(t)).filter(Boolean))].sort();
    const themeCodes = discoveredCodes.length > 0 ? discoveredCodes : ['A', 'B', 'C', 'D'];
    if (!_selectedMatrixTheme || !themeCodes.includes(_selectedMatrixTheme)) {
      _selectedMatrixTheme = themeCodes[0];
    }

    themesData = themeCodes.map(code => {
      const palette = THEME_PALETTES[code] || DEFAULT_THEME_PALETTE;

      const wordsTest = classTests.find(a => {
        const pl = a.payload || {};
        const tc = getTestThemeCode(a);
        if (tc !== code) return false;
        const type = (a.test_type || '').toLowerCase();
        const subtype = (a.test_subtype || '').toUpperCase();
        const shell = (a.shell_code || pl.shell_code || '').toUpperCase();
        const title = (a.title || '').toLowerCase();
        const isTask = type === 'quiz' || type === 'task' || a.category === 'QUIZ' || a.category === 'TASK' || subtype.includes('QUIZ') || subtype.includes('TASK') || shell.includes('-QUIZ') || shell.includes('-TASK') || title.includes('quiz') || title.includes('task');
        if (isTask) return false;
        const isExam = type === 'exam' || a.category === 'EXAM' || a.category === 'TEST' || subtype.includes('EXAM') || subtype.includes('TEST') || shell.endsWith('-EXAM') || shell.endsWith('-TEST') || title.includes('exam') || title.includes('test');
        if (!isExam) return false;
        const isExplicitWords = subtype === 'WORDS_EXAM' || shell.includes('-WORDS-EXAM') || shell.includes('-WORDS-TEST') || title.includes('words exam') || title.includes('words test');
        return isExplicitWords && !pl.is_unified && !pl.is_unified_test && !shell.match(/-[A-D]-EXAM$/);
      });

      const phrasesTest = classTests.find(a => {
        const pl = a.payload || {};
        const tc = getTestThemeCode(a);
        if (tc !== code) return false;
        const cat = (pl.category || '').toLowerCase();
        const type = (a.test_type || '').toLowerCase();
        const subtype = (a.test_subtype || '').toUpperCase();
        const shell = (a.shell_code || pl.shell_code || '').toUpperCase();
        const title = (a.title || '').toLowerCase();
        const isTask = type === 'quiz' || type === 'task' || a.category === 'QUIZ' || a.category === 'TASK' || subtype.includes('QUIZ') || subtype.includes('TASK') || shell.includes('-QUIZ') || shell.includes('-TASK') || title.includes('quiz') || title.includes('task');
        if (isTask) return false;
        const isExam = type === 'exam' || a.category === 'EXAM' || a.category === 'TEST' || subtype.includes('EXAM') || subtype.includes('TEST') || shell.endsWith('-EXAM') || shell.endsWith('-TEST') || title.includes('exam') || title.includes('test');
        if (!isExam) return false;
        const isExplicitPhrases = cat === 'phrases' || subtype === 'PHRASE_EXAM' || subtype === 'PHRASE_TEST' || shell.includes('-PHRASES-EXAM') || shell.includes('-PHRASE-EXAM') || shell.includes('-PHRASES-TEST') || title.includes('phrases exam') || title.includes('phrases test');
        return isExplicitPhrases && !pl.is_unified && !pl.is_unified_test && !shell.match(/-[A-D]-EXAM$/);
      });

      const examTest = classTests.find(a => {
        const pl = a.payload || {};
        const tc = getTestThemeCode(a);
        if (tc !== code) return false;
        const type = (a.test_type || '').toLowerCase();
        const subtype = (a.test_subtype || '').toUpperCase();
        const shell = (a.shell_code || pl.shell_code || '').toUpperCase();
        const title = (a.title || '').toLowerCase();
        const isTask = type === 'quiz' || type === 'task' || a.category === 'QUIZ' || a.category === 'TASK' || subtype.includes('QUIZ') || subtype.includes('TASK') || shell.includes('-QUIZ') || shell.includes('-TASK') || title.includes('quiz') || title.includes('task');
        if (isTask) return false;
        const isExam = type === 'exam' || a.category === 'EXAM' || a.category === 'TEST' || subtype.includes('EXAM') || subtype.includes('TEST') || shell.endsWith('-EXAM') || shell.endsWith('-TEST') || title.includes('exam') || title.includes('test');
        if (!isExam) return false;
        if (wordsTest && a.id === wordsTest.id) return false;
        if (phrasesTest && a.id === phrasesTest.id) return false;
        return true;
      });

      const tasks = classTests.filter(a => {
        if (a.deleted_at || String(a.status || 'PUBLISHED').toUpperCase() !== 'PUBLISHED') return false;
        const pl = a.payload || {};
        const tc = getTestThemeCode(a);
        const type = (a.test_type || '').toLowerCase();
        const subtype = (a.test_subtype || '').toUpperCase();
        const shell = (a.shell_code || pl.shell_code || '').toUpperCase();
        const title = (a.title || '').toLowerCase();
        const isTask = type === 'quiz' || type === 'task' || a.category === 'QUIZ' || a.category === 'TASK' || subtype.includes('QUIZ') || subtype.includes('TASK') || shell.includes('-QUIZ') || shell.includes('-TASK') || title.includes('quiz') || title.includes('task');
        return tc === code && isTask;
      }).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

      let topicName = '';
      const directTopicName = examTest?.topics?.name || wordsTest?.topics?.name || phrasesTest?.topics?.name || tasks[0]?.topics?.name || examTest?.payload?.topic_name || wordsTest?.payload?.topic_name;
      if (directTopicName) {
        topicName = directTopicName.trim();
      } else if (examTest?.title) {
        const m = examTest.title.match(/-\s*([^-\n]+)$/);
        topicName = m ? m[1].trim() : examTest.title;
      } else if (wordsTest?.title) {
        const m = wordsTest.title.match(/-\s*([^-\n]+)$/);
        topicName = m ? m[1].trim() : wordsTest.title;
      } else if (phrasesTest?.title) {
        const m = phrasesTest.title.match(/-\s*([^-\n]+)$/);
        topicName = m ? m[1].trim() : phrasesTest.title;
      } else if (tasks.length > 0 && tasks[0].title) {
        const m = tasks[0].title.match(/-\s*([^-\n]+)$/);
        topicName = m ? m[1].trim() : `Theme ${code}`;
      } else {
        topicName = `Theme ${code} Curriculum`;
      }

      const now = Number(context?.serverNowMs) || Date.now();
      const canAutoCloseWithServerTime = Boolean(context?.hasConfirmedServerTime);
      const sessE = examTest?.payload?.test_session;
      const sessW = wordsTest?.payload?.test_session;
      const sessP = phrasesTest?.payload?.test_session;
      const remSessE = examTest?.payload?.remedial_session;
      const remSessW = wordsTest?.payload?.remedial_session;
      const remSessP = phrasesTest?.payload?.remedial_session;

      const _sessIsLive = (s) => {
        if (!s || (s.status !== 'UNLOCKED' && s.status !== 'REMEDIAL')) return false;
        const ac = s.auto_close_at ? new Date(s.auto_close_at).getTime() : 0;
        return ac > now;
      };

      const _expireSlotIfNeeded = (testObj, slotObj, modeArg) => {
        if (testObj && slotObj && (slotObj.status === 'UNLOCKED' || slotObj.status === 'REMEDIAL')) {
          const ac = slotObj.auto_close_at ? new Date(slotObj.auto_close_at).getTime() : 0;
          if (ac && ac <= now) {
            if (canAutoCloseWithServerTime) {
              closeTestSession(testObj.id, modeArg).catch(err => console.warn('[Auto-sync] Close expired test notice:', err?.message || err));
            }
            slotObj.status = 'LOCKED';
          }
        }
      };

      _expireSlotIfNeeded(examTest, sessE, 'normal');
      _expireSlotIfNeeded(wordsTest, sessW, 'normal');
      _expireSlotIfNeeded(phrasesTest, sessP, 'normal');
      _expireSlotIfNeeded(examTest, remSessE, 'remedial');
      _expireSlotIfNeeded(wordsTest, remSessW, 'remedial');
      _expireSlotIfNeeded(phrasesTest, remSessP, 'remedial');

      const _pickLive = (...slots) => slots.find(s => _sessIsLive(s)) || null;
      const liveNorm = _pickLive(
        sessE?.status === 'UNLOCKED' ? sessE : null,
        sessW?.status === 'UNLOCKED' ? sessW : null,
        sessP?.status === 'UNLOCKED' ? sessP : null
      );
      const liveRem = _pickLive(
        remSessE, remSessW, remSessP,
        sessE?.status === 'REMEDIAL' ? sessE : null,
        sessW?.status === 'REMEDIAL' ? sessW : null,
        sessP?.status === 'REMEDIAL' ? sessP : null
      );

      const isNormalLive = Boolean(liveNorm);
      const isRemedialLive = Boolean(liveRem);
      const isLive = isNormalLive || isRemedialLive;
      const activeSess = liveNorm || liveRem;

      const normalRemainingMinutes = liveNorm ? Math.max(0, Math.ceil((new Date(liveNorm.auto_close_at).getTime() - now) / 60000)) : 0;
      const remedialRemainingMinutes = liveRem ? Math.max(0, Math.ceil((new Date(liveRem.auto_close_at).getTime() - now) / 60000)) : 0;
      const normalAutoCloseAt = liveNorm?.auto_close_at || null;
      const remedialAutoCloseAt = liveRem?.auto_close_at || null;
      const normalAllowedStudentIds = liveNorm?.allowed_student_ids || [];
      const remedialAllowedStudentIds = liveRem?.allowed_student_ids || [];

      let remainingMinutes = 0;
      let liveBatchName = '';
      let liveBatchId = null;
      let allowedStudentIds = [];
      let isRemedial = false;
      let activeUnlockedAt = null;
      let activeAutoCloseAt = null;
      let activeAllocatedMinutes = null;

      if (isLive && activeSess) {
        const autoClose = new Date(activeSess.auto_close_at).getTime();
        remainingMinutes = Math.max(0, Math.ceil((autoClose - now) / 60000));
        liveBatchId = activeSess.batch_id || null;
        liveBatchName = context.batchMap?.[liveBatchId]?.name || activeSess.batch_name || 'Batch';
        allowedStudentIds = activeSess.allowed_student_ids || [];
        isRemedial = Boolean(isRemedialLive && !isNormalLive);
        activeUnlockedAt = activeSess.unlocked_at || null;
        activeAutoCloseAt = activeSess.auto_close_at || null;
        activeAllocatedMinutes = Number(activeSess.allocated_minutes || 0) || null;
      }

      const themeObj = {
        code,
        name: topicName,
        color: palette.color,
        bgRgba: palette.bgRgba,
        borderRgba: palette.borderRgba,
        wordsTest,
        phrasesTest,
        examTest,
        tasks,
        isLive,
        isNormalLive,
        isRemedialLive,
        normalRemainingMinutes,
        remedialRemainingMinutes,
        normalAutoCloseAt,
        remedialAutoCloseAt,
        normalAllowedStudentIds,
        remedialAllowedStudentIds,
        remainingMinutes,
        activeUnlockedAt,
        activeAutoCloseAt,
        activeAllocatedMinutes,
        liveBatchName,
        liveBatchId,
        allowedStudentIds,
        isRemedial
      };

      const normalEvals = evaluateStudentsEligibility({
        students: activeBatchStudents,
        theme: themeObj,
        themeTasks: tasks,
        wordsTest,
        phrasesTest,
        examTest,
        classTests,
        allAttempts,
        mode: 'normal',
        classTestSettings: context.classTestSettings || null
      });
      const eligibleNormalCount = normalEvals.filter(e => e.isEligible).length;

      const remedialEvals = evaluateStudentsEligibility({
        students: activeBatchStudents,
        theme: themeObj,
        themeTasks: tasks,
        wordsTest,
        phrasesTest,
        examTest,
        classTests,
        allAttempts,
        mode: 'remedial',
        classTestSettings: context.classTestSettings || null
      });
      const eligibleRemedialCount = remedialEvals.filter(e => e.isEligible).length;

      themeObj.eligibleNormalCount = eligibleNormalCount;
      themeObj.eligibleRemedialCount = eligibleRemedialCount;
      themeObj.normalEvals = normalEvals;
      themeObj.remedialEvals = remedialEvals;
      themeObj.batchTotalStudents = activeBatchStudents.length;

      return themeObj;
    });
  } else {
    // Non-vocabulary classes
    const classExams = classTests.filter(t => {
      const st = String(t.shell_code || '').toUpperCase();
      const tt = String(t.test_type || '').toLowerCase();
      return tt === 'exam' || st.endsWith('-EXAM') || st.includes('-EXAM-');
    });
    const candidateTests = classExams.length > 0 ? classExams : classTests;

    themesData = candidateTests.map((t, idx) => {
      const shell = String(t.shell_code || '').toUpperCase();
      const codeMatch = shell.match(/-([A-Z0-9]+)-(?:EXAM|TASK|QUIZ)/);
      const code = codeMatch ? codeMatch[1] : (String.fromCharCode(65 + idx));
      const palette = THEME_PALETTES[code] || THEME_PALETTES['A'];

      const now = Number(context?.serverNowMs) || Date.now();
      const canAutoCloseWithServerTime = Boolean(context?.hasConfirmedServerTime);
      const sess = t.payload?.test_session;
      const remSess = t.payload?.remedial_session;
      const _sessIsLive = (s) => {
        if (!s || (s.status !== 'UNLOCKED' && s.status !== 'REMEDIAL')) return false;
        const ac = s.auto_close_at ? new Date(s.auto_close_at).getTime() : 0;
        return ac > now;
      };

      if (sess && (sess.status === 'UNLOCKED' || sess.status === 'REMEDIAL')) {
        const ac = sess.auto_close_at ? new Date(sess.auto_close_at).getTime() : 0;
        if (ac && ac <= now) {
          if (canAutoCloseWithServerTime) {
            closeTestSession(t.id, 'normal').catch(err => console.warn('[Auto-sync] Close expired test notice:', err?.message || err));
          }
          sess.status = 'LOCKED';
        }
      }
      if (remSess && (remSess.status === 'UNLOCKED' || remSess.status === 'REMEDIAL')) {
        const ac = remSess.auto_close_at ? new Date(remSess.auto_close_at).getTime() : 0;
        if (ac && ac <= now) {
          if (canAutoCloseWithServerTime) {
            closeTestSession(t.id, 'remedial').catch(err => console.warn('[Auto-sync] Close expired remedial notice:', err?.message || err));
          }
          remSess.status = 'LOCKED';
        }
      }

      const liveNorm = _sessIsLive(sess?.status === 'UNLOCKED' ? sess : null) ? sess : null;
      const liveRem = _sessIsLive(remSess) ? remSess : (_sessIsLive(sess?.status === 'REMEDIAL' ? sess : null) ? sess : null);
      const isNormalLive = Boolean(liveNorm);
      const isRemedialLive = Boolean(liveRem);
      const isLive = isNormalLive || isRemedialLive;
      const activeSess = liveNorm || liveRem;

      const normalRemainingMinutes = liveNorm ? Math.max(0, Math.ceil((new Date(liveNorm.auto_close_at).getTime() - now) / 60000)) : 0;
      const remedialRemainingMinutes = liveRem ? Math.max(0, Math.ceil((new Date(liveRem.auto_close_at).getTime() - now) / 60000)) : 0;
      const normalAutoCloseAt = liveNorm?.auto_close_at || null;
      const remedialAutoCloseAt = liveRem?.auto_close_at || null;
      const normalAllowedStudentIds = liveNorm?.allowed_student_ids || [];
      const remedialAllowedStudentIds = liveRem?.allowed_student_ids || [];

      let remainingMinutes = 0;
      let liveBatchName = '';
      let liveBatchId = null;
      let allowedStudentIds = [];
      let isRemedial = false;
      let activeUnlockedAt = null;
      let activeAutoCloseAt = null;
      let activeAllocatedMinutes = null;

      if (isLive && activeSess) {
        const autoClose = new Date(activeSess.auto_close_at).getTime();
        remainingMinutes = Math.max(0, Math.ceil((autoClose - now) / 60000));
        liveBatchId = activeSess.batch_id || null;
        liveBatchName = context.batchMap?.[liveBatchId]?.name || activeSess.batch_name || 'Batch';
        allowedStudentIds = activeSess.allowed_student_ids || [];
        isRemedial = Boolean(isRemedialLive && !isNormalLive);
        activeUnlockedAt = activeSess.unlocked_at || null;
        activeAutoCloseAt = activeSess.auto_close_at || null;
        activeAllocatedMinutes = Number(activeSess.allocated_minutes || 0) || null;
      }

      const allClassTasks = classTests.filter(other => {
        if (other.id === t.id) return false;
        if (other.deleted_at || String(other.status || 'PUBLISHED').toUpperCase() !== 'PUBLISHED') return false;
        const type = (other.test_type || '').toLowerCase();
        const subtype = (other.test_subtype || '').toUpperCase();
        const shellCode = (other.shell_code || '').toUpperCase();
        return type === 'quiz' || type === 'task' || other.category === 'QUIZ' || other.category === 'TASK' || subtype.includes('QUIZ') || subtype.includes('TASK') || shellCode.includes('-QUIZ') || shellCode.includes('-TASK');
      });
      const themeMatchedTasks = allClassTasks.filter(other => {
        const tc = String(other.payload?.theme_code || getTestThemeCode(other) || '').toUpperCase();
        return tc && tc === String(code).toUpperCase();
      });
      const tasks = themeMatchedTasks.length > 0 ? themeMatchedTasks : allClassTasks;

      const themeObj = {
        code,
        name: t.title || `Exam ${code}`,
        isNonVocab: true,
        color: palette.color,
        bgRgba: palette.bgRgba,
        borderRgba: palette.borderRgba,
        wordsTest: null,
        phrasesTest: null,
        examTest: t,
        tasks,
        duration: t.working_duration_minutes || t.payload?.working_duration_minutes || 60,
        totalQuestions: t.payload?.topic_questions_count ?? t.total_questions ?? t.payload?.total_questions ?? (Array.isArray(t.questions) ? t.questions.length : 20),
        moduleName: (() => {
          const m = String(t.answer_type || t.payload?.answer_type || t.payload?.module_key || '').trim();
          return m ? (m.charAt(0).toUpperCase() + m.slice(1)) : (t.test_type || 'Exam Module');
        })(),
        isLive,
        isNormalLive,
        isRemedialLive,
        normalRemainingMinutes,
        remedialRemainingMinutes,
        normalAutoCloseAt,
        remedialAutoCloseAt,
        normalAllowedStudentIds,
        remedialAllowedStudentIds,
        remainingMinutes,
        activeUnlockedAt,
        activeAutoCloseAt,
        activeAllocatedMinutes,
        liveBatchName,
        liveBatchId,
        allowedStudentIds,
        isRemedial
      };

      const normalEvals = evaluateStudentsEligibility({
        students: activeBatchStudents,
        theme: themeObj,
        themeTasks: tasks,
        wordsTest: null,
        phrasesTest: null,
        examTest: t,
        classTests,
        allAttempts,
        mode: 'normal',
        classTestSettings: context.classTestSettings || null
      });
      themeObj.eligibleNormalCount = normalEvals.filter(e => e.isEligible).length;
      themeObj.normalEvals = normalEvals;

      const remedialEvals = evaluateStudentsEligibility({
        students: activeBatchStudents,
        theme: themeObj,
        themeTasks: tasks,
        wordsTest: null,
        phrasesTest: null,
        examTest: t,
        classTests,
        allAttempts,
        mode: 'remedial',
        classTestSettings: context.classTestSettings || null
      });
      themeObj.eligibleRemedialCount = remedialEvals.filter(e => e.isEligible).length;
      themeObj.remedialEvals = remedialEvals;
      themeObj.batchTotalStudents = activeBatchStudents.length;

      return themeObj;
    });
  }

  return themesData;
}

/**
 * Renders a compact per-Exam Student Eligibility Table directly beneath its Exam Card.
 */
function renderExamColumnStudentTable(theme, activeBatchStudents, context = {}, cardIdx = 0) {
  const { allAttempts = [] } = context;
  const normalEvals = theme?.normalEvals || [];
  const remedialEvals = theme?.remedialEvals || [];
  const normById = new Map(normalEvals.map(e => [e.student?.id, e]));
  const remById = new Map(remedialEvals.map(e => [e.student?.id, e]));

  const getBestStats = (studentId) => {
    const testIds = [theme?.examTest?.id, theme?.wordsTest?.id, theme?.phrasesTest?.id].filter(Boolean);
    if (testIds.length === 0) return { pct: null, pts: null };
    const atts = allAttempts.filter(a => {
      const st = String(a.status || '').toLowerCase();
      return a.student_id === studentId && testIds.includes(a.test_id) && !a.deleted_at &&
        ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st);
    });
    if (atts.length === 0) return { pct: null, pts: null };
    const pickBest = (list) => list.reduce((best, cur) => {
      const bScore = Number(best?.effective_score ?? best?.percentage ?? -1);
      const cScore = Number(cur?.effective_score ?? cur?.percentage ?? -1);
      return cScore > bScore ? cur : best;
    }, null);

    if (theme?.examTest?.id) {
      const exAtts = atts.filter(a => a.test_id === theme.examTest.id);
      if (exAtts.length === 0) return { pct: null, pts: null };
      const targetExam = theme.examTest;
      const isUnifiedExam = Boolean(
        !theme?.isNonVocab && (
          targetExam?.payload?.is_unified ||
          targetExam?.category === 'unified' ||
          (targetExam?.test_subtype && targetExam.test_subtype.startsWith('UNIFIED')) ||
          (theme?.tasks || []).some(t => t.payload?.is_unified || t.payload?.category === 'phrases' || /PHRASE/i.test(t.shell_code || t.title || ''))
        )
      );

      if (isUnifiedExam) {
        const rawTc = String(theme?.code || targetExam?.payload?.theme_code || 'A').toUpperCase();
        const expW = rawTc === 'B' ? 320 : rawTc === 'C' ? 480 : rawTc === 'D' ? 640 : 160;
        const expP = expW / 4;

        const wordsAtts = exAtts.filter(a => {
          const fr = String(a.forgiven_reason || '');
          const tQ = Number(a.total_questions || 0);
          if (fr.includes('[SECTION: PHRASES]')) return false;
          return fr.includes('[SECTION: WORDS]') || (tQ > expP && tQ <= expW);
        });
        const phrasesAtts = exAtts.filter(a => {
          const fr = String(a.forgiven_reason || '');
          const tQ = Number(a.total_questions || 0);
          if (fr.includes('[SECTION: WORDS]')) return false;
          return fr.includes('[SECTION: PHRASES]') || (tQ > 0 && tQ <= expP);
        });
        const fullAtts = exAtts.filter(a => {
          const fr = String(a.forgiven_reason || '');
          if (fr.includes('[SECTION: WORDS]') || fr.includes('[SECTION: PHRASES]')) return false;
          return Number(a.total_questions || 0) > expW;
        });

        let wBestPts = null;
        let wBestPct = null;
        if (wordsAtts.length > 0) {
          const wb = pickBest(wordsAtts);
          wBestPct = Number(wb.effective_score ?? wb.percentage ?? 0);
          wBestPts = wb.score != null ? Number(wb.score) : (wb.correct_count != null ? Number(wb.correct_count) : Math.round((wBestPct / 100) * expW));
        }
        fullAtts.forEach(a => {
          const wSc = Math.min(expW, Number(a.score ?? a.correct_count ?? 0));
          const wPct = (wSc / expW) * 100;
          if (wBestPts === null || wSc > wBestPts) wBestPts = wSc;
          if (wBestPct === null || wPct > wBestPct) wBestPct = wPct;
        });

        let pBestPts = null;
        let pBestPct = null;
        if (phrasesAtts.length > 0) {
          const pb = pickBest(phrasesAtts);
          pBestPct = Number(pb.effective_score ?? pb.percentage ?? 0);
          pBestPts = pb.score != null ? Number(pb.score) : (pb.correct_count != null ? Number(pb.correct_count) : Math.round((pBestPct / 100) * expP));
        }
        fullAtts.forEach(a => {
          const rawSc = Number(a.score ?? a.correct_count ?? 0);
          if (rawSc > expW) {
            const pSc = Math.min(expP, rawSc - expW);
            const pPct = (pSc / expP) * 100;
            if (pBestPts === null || pSc > pBestPts) pBestPts = pSc;
            if (pBestPct === null || pPct > pBestPct) pBestPct = pPct;
          }
        });

        const totalPts = Math.round((wBestPts || 0) + (pBestPts || 0));
        const hasAny = wBestPts !== null || pBestPts !== null;
        if (!hasAny) return { pct: null, pts: null };
        const pct = (wBestPts !== null && pBestPts !== null)
          ? Math.round((totalPts / (expW + expP)) * 100)
          : Math.round(wBestPct ?? pBestPct ?? 0);
        return { pct, pts: totalPts };
      }

      const best = pickBest(exAtts);
      const pct = Math.round(Number(best.effective_score ?? best.percentage ?? 0));
      const isStoryExam = /STR|STT|STORY/i.test(`${theme?.examTest?.shell_code || ''} ${theme?.examTest?.title || ''}`);
      const pts = isStoryExam
        ? pct
        : (best.score != null ? Math.round(Number(best.score)) : (best.correct_count != null ? Math.round(Number(best.correct_count)) : null));
      return { pct, pts };
    }
    const wAtts = atts.filter(a => a.test_id === theme?.wordsTest?.id);
    const pAtts = atts.filter(a => a.test_id === theme?.phrasesTest?.id);
    const wBest = wAtts.length > 0 ? pickBest(wAtts) : null;
    const pBest = pAtts.length > 0 ? pickBest(pAtts) : null;
    const wPct = wBest ? Number(wBest.effective_score ?? wBest.percentage ?? 0) : null;
    const pPct = pBest ? Number(pBest.effective_score ?? pBest.percentage ?? 0) : null;
    const pct = (wPct !== null && pPct !== null) ? Math.round((wPct + pPct) / 2) : (wPct !== null ? Math.round(wPct) : (pPct !== null ? Math.round(pPct) : null));
    const wPts = wBest ? Number(wBest.score ?? wBest.correct_count ?? 0) : 0;
    const pPts = pBest ? Number(pBest.score ?? pBest.correct_count ?? 0) : 0;
    const pts = (wBest || pBest) ? Math.round(wPts + pPts) : null;
    return { pct, pts };
  };

  const minPassScore = Number(theme?.examTest?.minimum_required_score || theme?.wordsTest?.minimum_required_score || theme?.examTest?.payload?.min_score || 60);

  const isLiveSession = Boolean(theme?.isLive);
  const enrolledLiveSet = new Set([
    ...(theme?.normalAllowedStudentIds || []),
    ...(theme?.remedialAllowedStudentIds || [])
  ]);
  const sessionTestIds = [theme?.examTest?.id, theme?.wordsTest?.id, theme?.phrasesTest?.id].filter(Boolean);
  const unlockedAtMs = theme?.activeUnlockedAt ? new Date(theme.activeUnlockedAt).getTime() : 0;
  const nowMs = Date.now();
  const cardExamKey = getExamItemKey(theme, cardIdx);

  const items = (activeBatchStudents || []).map(student => {
    const nEval = normById.get(student.id);
    const rEval = remById.get(student.id);
    const isNormal = Boolean(nEval?.isEligible);
    const isRemedial = !isNormal && Boolean(rEval?.isEligible);
    const isPassed = !isNormal && nEval?.statusType === 'success';
    const bestStats = getBestStats(student.id);
    const rank = isNormal ? 0 : (isRemedial ? 1 : (isPassed ? 2 : 3));
    const isEnrolledLive = isLiveSession && enrolledLiveSet.has(student.id);

    let statusText = 'Not Ready';
    let statusColor = 'var(--grade-e, #ef4444)';
    let tooltipText = nEval?.reason || nEval?.statusLabel || 'Prerequisites incomplete';
    let liveSubRank = 9;

    let tasksDone = -1;
    let latestAtt = null;
    let latestSt = '';
    if (isEnrolledLive) {
      const stuAtts = allAttempts
        .filter(a => a.student_id === student.id && sessionTestIds.includes(a.test_id) && !a.deleted_at)
        .sort((a, b) => new Date(b.started_at || b.created_at || 0).getTime() - new Date(a.started_at || a.created_at || 0).getTime());
      latestAtt = stuAtts[0] || null;
      latestSt = String(latestAtt?.status || '').toLowerCase();
      const latestTimeMs = latestAtt ? new Date(latestAtt.submitted_at || latestAtt.started_at || latestAtt.created_at || 0).getTime() : 0;
      const isFromCurrentSession = !unlockedAtMs || latestTimeMs >= (unlockedAtMs - 120000);

      if (latestAtt && latestSt === 'in_progress') {
        const lastActMs = new Date(latestAtt.updated_at || latestAtt.started_at || 0).getTime();
        const inactiveMins = lastActMs > 0 ? Math.floor((nowMs - lastActMs) / 60000) : 0;
        if (inactiveMins >= 3) {
          statusText = `Inactive ${inactiveMins}m`;
          statusColor = 'var(--grade-e, #ef4444)';
          liveSubRank = 0;
        } else {
          statusText = 'In Progress';
          statusColor = 'var(--grade-a, #22c55e)';
          liveSubRank = 1;
        }
        tooltipText = 'Currently taking live exam';
      } else if (latestAtt && ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(latestSt) && isFromCurrentSession) {
        const pct = Math.round(Number(latestAtt.effective_score ?? latestAtt.percentage ?? 0));
        statusText = `Submitted (${pct}%)`;
        statusColor = typeof getDynamicScoreColor === 'function' ? getDynamicScoreColor(pct, minPassScore) : 'var(--grade-a, #22c55e)';
        tooltipText = `Submitted this session (${pct}%)`;
        liveSubRank = 3;
      } else {
        statusText = 'Not Started';
        statusColor = 'var(--grade-c, #facc15)';
        tooltipText = 'Enrolled in live session — has not started yet';
        liveSubRank = 2;
      }
    } else if (isNormal) {
      statusText = 'Eligible';
      statusColor = 'var(--admin-text-main, #111111)';
      tooltipText = 'Eligible for Normal Exam';
    } else if (isRemedial) {
      statusText = bestStats.pts !== null ? `Remedial (${bestStats.pts} PTS)` : 'Remedial';
      statusColor = 'var(--grade-c, #b58900)';
      tooltipText = rEval?.statusLabel || rEval?.reason || 'Eligible for Remedial Session';
    } else if (isPassed) {
      statusText = bestStats.pts !== null ? `Passed (${bestStats.pts} PTS)` : 'Passed';
      statusColor = 'var(--grade-a, #0369a1)';
      tooltipText = bestStats.pct !== null ? `Passed (${bestStats.pct}% • ${bestStats.pts ?? '—'} PTS)` : (nEval?.statusLabel || 'Already passed');
    } else {
      const taskMatch = String(nEval?.statusLabel || '').match(/\((\d+)\s*\/\s*(\d+)\)/);
      if (taskMatch) {
        tasksDone = Number(taskMatch[1]);
        statusText = `Tasks ${taskMatch[1]}/${taskMatch[2]}`;
        statusColor = 'var(--grade-e, #b91c2e)';
      } else {
        statusText = 'Not Ready';
        statusColor = 'var(--grade-e, #b91c2e)';
      }
    }

    const ptsVal = bestStats.pts !== null ? Number(bestStats.pts) : -1;
    const pctVal = bestStats.pct !== null ? Number(bestStats.pct) : -1;
    // Tier -1 (Live Enrolled): Active/Inactive -> Not Started -> Submitted; Tier 0..3: Standby Eligibility
    const sortTier = isEnrolledLive ? -1 : ((ptsVal >= 0 || pctVal >= 0) ? 0 : (isNormal ? 1 : (tasksDone >= 0 ? 2 : 3)));

    const sortNumeric = isEnrolledLive ? (20000 - liveSubRank) : ((ptsVal >= 0) ? (10000 + ptsVal) : (pctVal >= 0 ? (10000 + pctVal) : (isNormal ? 5000 : (tasksDone >= 0 ? (1000 + tasksDone) : 0))));

    return { student, rank, sortTier, liveSubRank, isEnrolledLive, latestAtt, latestSt, ptsVal, pctVal, tasksDone, sortNumeric, statusText, statusColor, tooltipText };
  }).sort((a, b) => {
    if (a.sortTier !== b.sortTier) return a.sortTier - b.sortTier;
    if (a.sortTier === -1 && a.liveSubRank !== b.liveSubRank) return a.liveSubRank - b.liveSubRank;
    if (a.sortTier === 0) {
      if (b.ptsVal !== a.ptsVal) return b.ptsVal - a.ptsVal;
      if (b.pctVal !== a.pctVal) return b.pctVal - a.pctVal;
    }
    if (a.sortTier === 2 && b.tasksDone !== a.tasksDone) {
      return b.tasksDone - a.tasksDone;
    }
    return String(a.student.name || '').localeCompare(String(b.student.name || ''), undefined, { sensitivity: 'base', numeric: true });
  });

  const rowsHtml = items.length === 0
    ? `<tr><td colspan="${isLiveSession ? 3 : 2}" style="padding:20px; text-align:center; color:#64748b; font-size:12px;">No students in batch</td></tr>`
    : items.map(item => {
        const displayName = typeof window.renderSmartStudentName === 'function'
          ? window.renderSmartStudentName(item.student.name, { nickname: item.student.nickname || '', studentId: item.student.id })
          : escapeHtml(item.student.name);
        let actionCellHtml = `<span style="color:#64748b;">—</span>`;
        if (item.isEnrolledLive) {
          const attId = item.latestAtt?.id || '';
          const isSubmitted = ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(item.latestSt);
          const timeBtnHtml = (attId && !isSubmitted)
            ? `<button type="button" class="btn-inline-add-time" data-attempt-id="${escapeHtml(attId)}" data-student-name="${escapeHtml(item.student.name)}" title="Adjust Time (±mins) for ${escapeHtml(item.student.name)}" style="background:rgba(250,204,21,0.12); border:1px solid rgba(250,204,21,0.45); color:#facc15; border-radius:10px; padding:2px 6px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; line-height:1.2;">&plusmn;Time</button>`
            : '';
          const reopenBtnHtml = (attId && isSubmitted)
            ? `<button type="button" class="btn-inline-reopen-attempt" data-attempt-id="${escapeHtml(attId)}" data-student-name="${escapeHtml(item.student.name)}" title="Reopen Exam (+30m) for ${escapeHtml(item.student.name)}" style="background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45); color:var(--quad-c); border-radius:10px; padding:2px 6px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; line-height:1.2;">Reopen</button>`
            : '';
          const expelBtnHtml = `<button type="button" class="btn-inline-expel-student" data-student-id="${escapeHtml(item.student.id)}" data-student-name="${escapeHtml(item.student.name)}" data-theme="${escapeHtml(theme?.code || '')}" data-exam-key="${escapeHtml(cardExamKey)}" title="Expel ${escapeHtml(item.student.name)} from Exam" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.45); color:#ef4444; border-radius:10px; padding:2px 6px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; line-height:1.2;">Expel</button>`;
          actionCellHtml = `<div style="display:inline-flex; align-items:center; justify-content:center; gap:5px;">${timeBtnHtml}${reopenBtnHtml}${expelBtnHtml}</div>`;
        }
        return `
          <tr style="height:40px; border-bottom:1px solid rgba(255,255,255,0.06);" title="${escapeHtml(item.student.name)} — ${escapeHtml(item.tooltipText)}">
            <td style="padding:0 10px; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; white-space:nowrap; overflow:hidden; ">${displayName}</td>
            <td data-sort-val="${item.sortNumeric}" style="padding:0 10px; text-align:right; color:${item.statusColor} !important; font-weight:var(--fw-strong); font-size:12px; white-space:nowrap; font-variant-numeric:tabular-nums;">${escapeHtml(item.statusText)}</td>
            ${isLiveSession ? `<td style="padding:0 6px; text-align:center; white-space:nowrap;">${actionCellHtml}</td>` : ''}
          </tr>
        `;
      }).join('');

  return `
    <div class="table-wrap analytics-table-wrap" style="flex: 1 1 0 !important; min-height: 0 !important; height: 100% !important; overflow-y: auto !important; position: relative !important; background: var(--admin-surface-card, #ffffff); border: 1px solid var(--admin-border-subtle, rgba(0,0,0,0.08)); border-radius: 10px; box-sizing: border-box;">
      <table class="table admin-standard-table" style="width: 100%; border-collapse: collapse; font-size: 12px; table-layout: fixed; margin: 0;">
        <thead>
          <tr style="height: 30px;">
            <th style="padding: 0 10px; text-align: left; color: var(--admin-text-muted, #94a3b8); position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; font-size: 12px; font-weight:var(--fw-strong);">STUDENT NAME</th>
            <th style="width: ${isLiveSession ? '125px' : '135px'}; padding: 0 10px; text-align: right; color: var(--admin-text-muted, #94a3b8); position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; font-size: 12px; font-weight:var(--fw-strong);">STATUS</th>
            ${isLiveSession ? '<th style="width: 125px; padding: 0 6px; text-align: center; color: var(--admin-text-muted, #94a3b8); position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; font-size: 12px; font-weight:var(--fw-strong);">ACTION</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Renders Lower Right Table: Exam Eligibility Monitor (Directly below Exam Session card)
 */
function renderExamEligibleStudentsTable(activeTheme, activeBatchStudents, themesData = [], context = {}) {
  const { allAttempts = [] } = context;
  const normalEvals = activeTheme?.normalEvals || [];
  const remedialEvals = activeTheme?.remedialEvals || [];
  const remById = new Map(remedialEvals.map(e => [e.student?.id, e]));

  const examThemes = (themesData || []).filter(t => t.examTest || t.wordsTest || t.phrasesTest);

  const getStudentThemeExamScore = (studentId, th) => {
    const getBestForTest = (testId) => {
      if (!testId) return null;
      const atts = allAttempts.filter(a => a.student_id === studentId && a.test_id === testId && !a.deleted_at);
      if (atts.length === 0) return null;
      return Math.max(...atts.map(a => Number(a.effective_score ?? a.percentage ?? 0)));
    };
    if (th.examTest) {
      const pct = getBestForTest(th.examTest.id);
      return pct !== null ? Math.round(pct) : null;
    }
    const wPct = getBestForTest(th.wordsTest?.id);
    const pPct = getBestForTest(th.phrasesTest?.id);
    if (wPct !== null && pPct !== null) return Math.round((wPct + pPct) / 2);
    if (wPct !== null) return Math.round(wPct);
    if (pPct !== null) return Math.round(pPct);
    return null;
  };

  const items = (activeBatchStudents || []).map(student => {
    const nEval = normalEvals.find(e => e.student?.id === student.id);
    const rEval = remById.get(student.id);
    const isNormal = Boolean(nEval?.isEligible);
    const isRemedial = !isNormal && Boolean(rEval?.isEligible);
    const rank = isNormal ? 0 : (isRemedial ? 1 : 2);
    const badgeLabel = isNormal ? 'ELIGIBLE' : (isRemedial ? 'REMEDIAL' : (nEval?.statusType === 'success' ? 'PASSED' : 'NOT READY'));
    const badgeColor = isNormal
      ? 'var(--grade-a, #22c55e)'
      : (isRemedial ? 'var(--grade-c, #facc15)' : (nEval?.statusType === 'success' ? 'var(--quad-c)' : 'var(--grade-e, #ef4444)'));
    const detail = isNormal
      ? 'Ready for Exam'
      : (isRemedial ? (rEval?.statusLabel || 'Eligible for Remedial') : (nEval?.statusLabel || 'Prerequisites Incomplete'));
    let detailColor = '#64748b';
    if (isNormal || nEval?.statusType === 'success') {
      detailColor = 'var(--grade-a, #22c55e)';
    } else if (isRemedial) {
      detailColor = 'var(--grade-c, #facc15)';
    } else {
      const taskMatch = String(detail).match(/\((\d+)\s*\/\s*(\d+)\)/);
      if (taskMatch) {
        const done = Number(taskMatch[1]);
        const tot = Number(taskMatch[2]);
        detailColor = (tot > 0 && done >= tot) ? 'var(--grade-a, #22c55e)' : (done > 0 ? 'var(--quad-c)' : '#64748b');
      }
    }
    const examScores = examThemes.map(th => getStudentThemeExamScore(student.id, th));
    const maxExScore = examScores.reduce((mx, v) => (v !== null && v > mx ? v : mx), -1);
    return { student, rank, maxExScore, badgeLabel, badgeColor, detail, detailColor, examScores };
  }).sort((a, b) => {
    if (a.maxExScore >= 0 || b.maxExScore >= 0) {
      if (b.maxExScore !== a.maxExScore) return b.maxExScore - a.maxExScore;
    }
    if (a.rank !== b.rank) return a.rank - b.rank;
    return String(a.student.name || '').localeCompare(String(b.student.name || ''), undefined, { sensitivity: 'base', numeric: true });
  });

  const isSameExamCol = (th) => Boolean(activeTheme && th && (th === activeTheme || (th.examTest?.id && activeTheme.examTest?.id ? th.examTest.id === activeTheme.examTest.id : th.code === activeTheme.code)));

  const eligibleTotal = items.filter(i => i.rank < 2).length;
  const examHeadersHtml = examThemes.map((th, i) => {
    const exTitle = th.examTest?.title || `${th.code} - ${th.name}`;
    const isActiveCol = isSameExamCol(th);
    const hdrColor = isActiveCol ? '#ef4444' : 'var(--quad-c)';
    return `<th style="min-width: 78px; padding: 6px 6px; text-align: center; color: ${hdrColor}; position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; white-space: nowrap;" title="${escapeHtml(exTitle)}">EX-${i + 1}</th>`;
  }).join('');

  const totalCols = 2 + examThemes.length;
  const rowsHtml = items.length === 0
    ? `<tr><td colspan="${totalCols}" style="padding:20px; text-align:center; color:#64748b; font-size:12px;">No students enrolled in this batch</td></tr>`
    : items.map((item) => {
        const examCellsHtml = item.examScores.map((sc, i) => {
          const th = examThemes[i];
          const isActiveCol = isSameExamCol(th);
          if (isActiveCol && item.badgeLabel !== 'PASSED') {
            return `<td style="padding:6px 6px; text-align:center; color:${item.badgeColor}; font-size:12px; font-weight:var(--fw-strong); white-space:nowrap;" title="EX-${i + 1}: ${escapeHtml(item.detail)}">${item.badgeLabel}</td>`;
          }
          if (sc === null) {
            return `<td style="padding:6px 6px; text-align:center; color:#64748b; font-size:12px; font-weight:var(--fw-body);">—</td>`;
          }
          const scColor = typeof getGradeColorByScore === 'function'
            ? getGradeColorByScore(sc)
            : (sc >= 60 ? 'var(--grade-a, #22c55e)' : 'var(--grade-e, #ef4444)');
          return `<td style="padding:6px 6px; text-align:center; color:${scColor}; font-size:12px; font-weight:var(--fw-strong); font-variant-numeric:tabular-nums;" title="EX-${i + 1}: ${sc}%">${sc}%</td>`;
        }).join('');

        return `
          <tr style="border-bottom:1px solid rgba(255,255,255,0.06); transition:background 0.15s ease;" onmouseover="this.style.background='rgba(255,255,255,0.03)'" onmouseout="this.style.background='transparent'">
            <td style="padding:6px 8px; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; white-space:nowrap;">${typeof window.renderSmartStudentName === 'function' ? window.renderSmartStudentName(item.student.name, { nickname: item.student.nickname || '', studentId: item.student.id }) : escapeHtml(item.student.name)}</td>
            ${examCellsHtml}
            <td style="padding:6px 8px; color:${item.detailColor}; font-weight:var(--fw-strong); font-size:12px; white-space:nowrap;">${escapeHtml(item.detail)}</td>
          </tr>
        `;
      }).join('');

  return `
    <div class="card" style="background: var(--admin-bg-card, #111111); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 10px; box-sizing: border-box; display: flex; flex-direction: column; flex: 1 1 0; min-height: 0; height: 100%; overflow: hidden;">
      <div style="font-size: 12px; font-weight:var(--fw-strong); color: #cccccc; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 6px; flex-shrink: 0;">
        <span style="font-size: 12px; font-weight:var(--fw-strong); color: #ef4444; text-transform: uppercase; letter-spacing: 0.04em;">
          EXAM ELIGIBILITY &bull; STUDENT MONITOR
        </span>
        <span style="font-size: 12px; color: var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
          ${examThemes.length} Exams &bull; ${eligibleTotal}/${items.length} Eligible
        </span>
      </div>
      <div class="table-wrap analytics-table-wrap" style="flex: 1 1 0 !important; min-height: 0 !important; height: 100% !important; overflow: auto !important; position: relative !important; border-radius: 10px;">
        <table class="table admin-standard-table" style="width: max-content; min-width: 100%; border-collapse: collapse; font-size: 12px;">
          <thead>
            <tr>
              <th style="min-width: 160px; padding: 6px 8px; text-align: left; color: var(--admin-text-muted, #94a3b8); position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; white-space: nowrap;">STUDENT NAME</th>
              ${examHeadersHtml}
              <th style="min-width: 165px; padding: 6px 8px; text-align: left; color: var(--admin-text-muted, #94a3b8); position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; white-space: nowrap;">ELIGIBILITY DETAIL</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * Main renderer inside Class Hub: Tab "Test Sessions"
 */
export async function renderClassTestSessions(container, context = {}) {
  _activeClassHubContext = context;
  try {
    const cid = context?.classId;
    if (cid && (!window._roomCrossDeviceSyncHandle || window._roomCrossDeviceSyncClassId !== cid)) {
      window._roomCrossDeviceSyncHandle?.close?.();
      window._roomCrossDeviceSyncClassId = cid;
      Promise.all([getSupabase(), import('../waiting-pool-desk.js?v=20261230_v726')]).then(([sb, mod]) => {
        if (!sb || !mod?.connectExamSessionBroadcast || window._roomCrossDeviceSyncClassId !== cid) return;
        window._roomCrossDeviceSyncHandle = mod.connectExamSessionBroadcast({
          sb,
          classId: cid,
          onUpdate: () => {
            if (window._classHubCache && cid) delete window._classHubCache[cid];
            if (typeof clearAdminCache === 'function') {
              try { clearAdminCache('tests'); } catch (_) {}
            }
            const testSessEl = document.getElementById('class-test-sessions-container');
            if (testSessEl && typeof window.renderClassHub === 'function') {
              window._forceClassHubRefresh = true;
              window.renderClassHub(document.getElementById('admin-content-area'));
            }
          }
        });
      }).catch(() => {});
    }
  } catch (_) {}
  // Clean up any stale #modal-theme-open-session previously hoisted to document.body from another class
  document.querySelectorAll('#modal-theme-open-session').forEach(el => {
    if (!container || !container.contains(el)) el.remove();
  });
  const {
    classId,
    className,
    currentClass,
    classTests = [],
    allStudents = [],
    classStudents = [],
    allBatches = [],
    allLevels = [],
    allAttempts = [],
    batchMap = {},
    levelMap = {}
  } = context;

  // Dedicated 3rd Step Speaking Overview (EX-1..EX-4 + live student_projects submissions)
  const _spkCode = String(currentClass?.code || '').toUpperCase();
  const _spkName = String(className || currentClass?.name || '').toLowerCase();
  const _is3rdSpeaking = _spkCode.includes('3SPEAK') || (_spkName.includes('speaking') && /3rd|level\s*3/i.test(_spkName));
  if (_is3rdSpeaking && classTests.length === 0) {
    const exams = [
      { key: 'EX-1', title: 'EX-1 — Interview Project', mode: '4-Pillar Speaking / Interview Prep', store: 'Tutor Desk (EX-1) + Interview Project' },
      { key: 'EX-2', title: 'EX-2 — Tour Guide Project', mode: 'Group Presentation (4-Pillar)', store: 'Tutor Desk (EX-2)' },
      { key: 'EX-3', title: 'EX-3 — Culture Project', mode: 'Local & International Group (4-Pillar)', store: 'Tutor Desk (EX-3)' },
      { key: 'EX-4', title: 'EX-4 — Final Exam', mode: 'Individual 2-Panel Final Exam', store: 'Tutor Desk (EX-4 / Final Exam)' }
    ];
    let projectRows = [];
    let studentNameMap = new Map((allStudents || []).map(s => [s.id, s]));
    try {
      const sb = await getSupabase();
      if (sb) {
        const { data: pr } = await sb
          .from('student_projects')
          .select('student_id, step_key, status, ai_score, updated_at')
          .eq('project_code', '3SPK-P1-INTERVIEW')
          .order('updated_at', { ascending: false })
          .limit(200);
        projectRows = pr || [];
        const missingIds = [...new Set(projectRows.map(r => r.student_id).filter(id => id && !studentNameMap.has(id)))];
        if (missingIds.length) {
          const { data: extraStudents } = await sb.from('students').select('id, name, batch_id, program_status').in('id', missingIds);
          (extraStudents || []).forEach(s => studentNameMap.set(s.id, s));
        }
      }
    } catch (_) {}

    const byStudent = new Map();
    projectRows.forEach(r => {
      if (!byStudent.has(r.student_id)) byStudent.set(r.student_id, {});
      byStudent.get(r.student_id)[r.step_key] = r;
    });

    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fmtScore = (row) => {
      if (!row) return '<span style="color:#64748b;">—</span>';
      const sc = row.ai_score != null ? `${row.ai_score}` : 'DRAFT';
      const clr = row.ai_score >= 87 ? 'var(--grade-a, #22c55e)' : (row.ai_score >= 60 ? 'var(--grade-c, #facc15)' : 'var(--grade-e, #ef4444)');
      return `<strong style="color:${row.ai_score != null ? clr : '#94a3b8'};">${esc(sc)}</strong>`;
    };

    const groupedList = Array.from(byStudent.entries());
    container.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:10px; height:100%; min-height:0; overflow-y:auto;">
        <div style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px;">
          ${exams.map(ex => `
            <div class="panel-card" style="background:var(--admin-bg-card, #141414); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:6px; box-sizing:border-box;">
              <div style="font-size: 12px; font-weight:800; color:#ffffff;">${esc(ex.title)}</div>
              <div style="font-size:12px; color:#cbd5e1;">${esc(ex.mode)}</div>
              <div style="font-size: 12px; color:#94a3b8;">${esc(ex.store)}</div>
            </div>
          `).join('')}
        </div>
        <div class="table-wrap" style="border-radius:10px; overflow:hidden; border:1px solid rgba(255,255,255,0.12); background:var(--admin-bg-card, #141414);">
          <table style="width:100%; border-collapse:collapse; table-layout:fixed;">
            <colgroup>
              <col style="width:28%;">
              <col style="width:12%;">
              <col style="width:15%;">
              <col style="width:15%;">
              <col style="width:15%;">
              <col style="width:15%;">
            </colgroup>
            <thead>
              <tr style="background:#0f172a; color:#f8fafc; font-size:12px; height:40px;">
                <th style="text-align:left; padding:0 10px;">STUDENT</th>
                <th style="text-align:center;">BATCH</th>
                <th style="text-align:center;">PASSION</th>
                <th style="text-align:center;">CV MAKER</th>
                <th style="text-align:center;">COVER LTR</th>
                <th style="text-align:center;">INTERVIEW</th>
              </tr>
            </thead>
            <tbody>
              ${groupedList.length ? groupedList.map(([sid, steps]) => {
                const st = studentNameMap.get(sid);
                const bObj = st?.batch_id ? (batchMap?.[st.batch_id] || (allBatches || []).find(b => b.id === st.batch_id)) : null;
                const bName = bObj?.name || '—';
                return `
                  <tr style="height:40px; border-top:1px solid rgba(255,255,255,0.08); font-size:12px; color:#f8fafc;">
                    <td style="padding:0 10px; font-weight:700;">${esc(st?.name || 'Unknown Student')}</td>
                    <td style="text-align:center; color:#cbd5e1;">${esc(bName)}</td>
                    <td style="text-align:center;">${fmtScore(steps.passion_5w1h)}</td>
                    <td style="text-align:center;">${fmtScore(steps.cv_maker)}</td>
                    <td style="text-align:center;">${fmtScore(steps.cover_letter)}</td>
                    <td style="text-align:center;">${fmtScore(steps.interview_prep)}</td>
                  </tr>
                `;
              }).join('') : `
                <tr style="height:50px;"><td colspan="6" style="text-align:center; color:#94a3b8; font-size:12px;">No Interview Project submissions yet.</td></tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    `;
    if (typeof window.setBottomInfobar === 'function') {
      window.setBottomInfobar(
        `<span>Class: <strong>Camp 3rd Speaking</strong> &bull; 4 Speaking Exams (EX-1 to EX-4)</span>`,
        `<span>${groupedList.length} Interview Project Student${groupedList.length === 1 ? '' : 's'}</span>`
      );
    }
    return;
  }

  if (!context.classTestSettings && classId && typeof window.fetchClassTestSettings === 'function') {
    context.classTestSettings = await window.fetchClassTestSettings(classId).catch(() => null);
  }

  // Sync authoritative server time once if any session is active so skewed client clocks cannot falsely lock live exams
  const hasAnyActiveSess = (classTests || []).some(t => {
    const s = t.payload?.test_session;
    const rs = t.payload?.remedial_session;
    return (s && (s.status === 'UNLOCKED' || s.status === 'REMEDIAL')) ||
           (rs && (rs.status === 'UNLOCKED' || rs.status === 'REMEDIAL'));
  });
  if (hasAnyActiveSess && typeof getServerTimeWita === 'function') {
    try {
      const serverDate = await getServerTimeWita();
      if (serverDate && !Number.isNaN(serverDate.getTime())) {
        context.serverNowMs = serverDate.getTime();
        context.hasConfirmedServerTime = true;
      }
    } catch (_) {}
  }

  // Program isolation: determine current class's program_id
  const classProgramId = currentClass?.program_id ||
    context.classProgramId ||
    (context.allClasses?.find(c => c.id === classId)?.program_id);
  const classProgramName = currentClass?.programs?.name ||
    context.programName ||
    (context.allPrograms?.find(p => p.id === classProgramId)?.name) || '';

  // Active batches strictly filtered by program_id to prevent cross-program leak
  const activeBatches = (allBatches || []).filter(b =>
    !b.deleted_at &&
    b.is_active !== false &&
    (!classProgramId || b.program_id === classProgramId)
  );

  // Batches belonging to this specific class (Class-Enrolled Batches)
  const enrolledBatchIds = new Set((classStudents || []).map(s => s.batch_id).filter(Boolean));
  const classBatches = activeBatches.filter(b => enrolledBatchIds.has(b.id));
  const effectiveBatches = classBatches.length > 0 ? classBatches : activeBatches;

  if (!_selectedBatchId || !effectiveBatches.some(b => b.id === _selectedBatchId)) {
    // Default to the first active batch with students or active batch in storage
    const saved = localStorage.getItem('topscore_active_test_batch');
    if (saved && effectiveBatches.some(b => b.id === saved)) {
      _selectedBatchId = saved;
    } else {
      _selectedBatchId = effectiveBatches[0]?.id || '';
    }
  }

  // Active batch students
  const activeBatchStudents = (allStudents || []).filter(s =>
    s.batch_id === _selectedBatchId &&
    !s.deleted_at &&
    s.is_active !== false
  );

  const isSingleBatch = effectiveBatches.length <= 1;

  // Strict Discipline Isolation SSOT
  const discipline = detectClassDiscipline(currentClass || className);
  const isVocab = discipline === 'VOCABULARY';

  const themesData = buildClassThemesData(classTests, context, _selectedBatchId, activeBatchStudents);

  // Count active sessions
  const liveCount = themesData.filter(t => t.isLive).length;

  if (_selectedExamClassId !== classId) {
    _selectedExamKey = null;
    _selectedExamClassId = classId;
  }
  if (!_selectedExamKey && classId) {
    try {
      const savedKey = localStorage.getItem(`topscore_card_exam_sel_${classId}`);
      if (savedKey) _selectedExamKey = savedKey;
    } catch (_) {}
  }

  let activeTheme = _selectedExamKey
    ? themesData.find((t, idx) => getExamItemKey(t, idx) === _selectedExamKey)
    : null;
  if (!activeTheme) {
    activeTheme = themesData.find(t => t.isLive) ||
      themesData.find(t => t.eligibleNormalCount > 0 || t.eligibleRemedialCount > 0) ||
      themesData[0];
  }
  if (activeTheme) {
    const activeIdx = themesData.indexOf(activeTheme);
    _selectedExamKey = getExamItemKey(activeTheme, activeIdx >= 0 ? activeIdx : 0);
    _selectedMatrixTheme = activeTheme.code;
  }

  const updateBottomInfobarForTheme = (selTheme) => {
    if (typeof window.setBottomInfobar !== 'function') return;
    const totalExamsCount = isVocab
      ? themesData.reduce((acc, t) => acc + (t.examTest ? 1 : ((t.wordsTest ? 1 : 0) + (t.phrasesTest ? 1 : 0))), 0)
      : themesData.length;
    const selectedBatch = effectiveBatches.find(b => b.id === _selectedBatchId) || effectiveBatches[0];
    const targetTheme = selTheme || themesData[0];
    const readyRatio = targetTheme ? `${targetTheme.eligibleNormalCount}/${targetTheme.batchTotalStudents}` : '0/0';
    const readyPct = targetTheme && targetTheme.batchTotalStudents > 0 ? Math.round((targetTheme.eligibleNormalCount / targetTheme.batchTotalStudents) * 100) : 0;

    const leftHtml = isVocab ? `
      <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
        <span>Scope: <strong style="color:#cccccc;">${themesData.length} Themes (${totalExamsCount} Exams)</strong></span>
        <span>&bull;</span>
        <span>${classTests.length} Total Modules</span>
      </div>
    ` : `
      <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
        <span>Class: <strong style="color:#cccccc;">${escapeHtml(className || 'Basic English')}</strong></span>
        <span>&bull;</span>
        <span>${classTests.length} Total Tests</span>
      </div>
    `;
    const centerHtml = isVocab ? `
      <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px;">
        <span style="color:var(--admin-text-main, #cbd5e1); font-weight:var(--fw-strong);">Batch ${escapeHtml(selectedBatch?.name || '')} (${activeBatchStudents.length} Students):</span>
        <span style="color:${getGradeColorByScore(readyPct)}; font-weight:var(--fw-strong);">Theme ${targetTheme?.code || 'A'}: ${readyRatio} Ready (${readyPct}%)</span>
      </div>
    ` : `
      <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px;">
        <span style="color:var(--admin-text-main, #cbd5e1); font-weight:var(--fw-strong);">Batch ${escapeHtml(selectedBatch?.name || '')} (${activeBatchStudents.length} Students):</span>
        <span style="color:${getGradeColorByScore(readyPct)}; font-weight:var(--fw-strong);">Ready: ${readyRatio} (${readyPct}%)</span>
      </div>
    `;
    const rightHtml = `
      <div style="display:inline-flex; align-items:center; gap:8px;">
        <span style="color:${liveCount > 0 ? 'var(--grade-a)' : 'var(--admin-text-muted, #94a3b8)'}; font-size: 12px; font-weight:var(--fw-strong); letter-spacing:0.04em;">
          ${liveCount > 0 ? `${liveCount} SESSIONS LIVE` : 'SESSIONS STANDBY (0 LIVE)'}
        </span>
      </div>
    `;
    window.setBottomInfobar(leftHtml, rightHtml, centerHtml);
  };

  context.activeBatchStudents = activeBatchStudents;
  context.updateBottomInfobarForTheme = updateBottomInfobarForTheme;
  updateBottomInfobarForTheme(activeTheme);

  // 1. Attendance & Active Regular Session Data
  let activeRegularSession = null;
  const sessionAttendanceMap = new Map();
  let totalViolationsDebt = 0;
  let currentMeetingNum = 1;
  const bSched = getBatchScheduleConfig(_selectedBatchId, currentClass);
  const totalMeetingsCount = bSched.isCustom ? bSched.totalMeetings : (currentClass?.total_meetings || bSched.totalMeetings || 24);

  try {
    const sb = await getSupabase();
    if (sb) {
      // Check for active regular session
      const { data: sessData } = await sb
        .from('class_sessions')
        .select('id, class_id, batch_id, session_number, session_type, status, started_at, created_at')
        .eq('class_id', classId)
        .eq('batch_id', _selectedBatchId)
        .eq('session_type', 'REGULAR')
        .eq('status', 'ACTIVE')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (sessData) {
        activeRegularSession = sessData;
        currentMeetingNum = sessData.session_number || 1;

        const { data: attData } = await sb
          .from('session_attendance')
          .select('student_id, status')
          .eq('session_id', sessData.id);

        (attData || []).forEach(r => sessionAttendanceMap.set(r.student_id, r.status));
      } else {
        const { data: latestSess } = await sb
          .from('class_sessions')
          .select('session_number')
          .eq('class_id', classId)
          .eq('batch_id', _selectedBatchId)
          .order('session_number', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (latestSess?.session_number) {
          currentMeetingNum = Math.min(totalMeetingsCount, latestSess.session_number + 1);
        }
      }

      // Query English Area debt from Supabase for active batch students
      const sIds = activeBatchStudents.map(s => s.id).filter(Boolean);
      if (sIds.length > 0) {
        const debtMap = await getStudentEnglishAreaDebtMap();
        totalViolationsDebt = sIds.reduce((acc, sid) => acc + (debtMap.get(String(sid)) || 0), 0);
      }
    }
  } catch (err) {
    console.warn('[ClassSessions] Non-blocking attendance query error:', err?.message || err);
  }

  const isRegularLive = Boolean(activeRegularSession);
  const regularLiveCode = activeRegularSession?.payload?.dynamic_code || '6X9A2F';
  let regularPresentCount = 0;
  let regularUncheckedCount = 0;
  activeBatchStudents.forEach(s => {
    const st = sessionAttendanceMap.get(s.id) || 'UNCHECKED';
    if (String(st).startsWith('PRESENT')) regularPresentCount++;
    else regularUncheckedCount++;
  });

  container.innerHTML = `
    <div class="test-sessions-tab-wrapper" style="display: flex; flex-direction: column; flex: 1 1 0; min-height: 0; height: 100%; overflow: hidden; padding: 0;">
      <!-- Multi-Exam Columns (Option B: 1 Card + Per-Exam Student Eligibility List Underneath Each Card) -->
      <div id="exam-session-active-card-container" style="display: grid; grid-template-columns: ${themesData.length <= 4 ? `repeat(${Math.max(1, themesData.length)}, minmax(0, 1fr))` : 'repeat(auto-fit, minmax(260px, 1fr))'}; gap: 10px; flex: 1 1 0; min-height: 0; height: 100%; overflow: hidden;">
        ${themesData.length > 0
          ? themesData.map((tItem, idx) => `
              <div class="exam-session-column" data-exam-col-key="${escapeHtml(getExamItemKey(tItem, idx))}" style="display: flex; flex-direction: column; flex: 1 1 0; min-height: 0; height: 100%; overflow: hidden;">
                ${renderThemeCard(tItem, context, themesData, idx, { unifiedRosterHtml: renderExamColumnStudentTable(tItem, activeBatchStudents, context, idx) })}
              </div>
            `).join('')
          : `
              <div style="display: flex; flex-direction: column; gap: 10px; flex: 1 1 0; min-height: 0; height: 100%; overflow: hidden;">
                ${renderThemeCard(null, context, themesData, 0)}
              </div>
            `}
      </div>
    </div>

    <!-- Modal 1: Open Test Session (Normal / Remedial) — Standardized Slim Floating Window (Phase 610 Mobile-Ready) -->
    <div id="modal-theme-open-session" class="modal-backdrop hidden" style="position:fixed; inset:0; background:rgba(0,0,0,0.8); display:flex; align-items:center; justify-content:center; z-index:9999; padding:10px;">
      <div class="modal-box" style="background:var(--admin-bg-card, #111111); border:1.5px solid rgba(255,255,255,0.18); border-radius:10px; width:100%; max-width:580px; max-height:90vh; height:700px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.9); padding:0 !important;">

        <!-- 1. Header (Standardized 40px Dark Banner, Single-Line ALL CAPS) -->
        <div class="modal-header title-area" style="height:40px; min-height:40px; max-height:40px; padding:0 10px; border-bottom:none; display:flex; justify-content:flex-start; align-items:center; background:var(--admin-header-bg, #111111); box-sizing:border-box; flex-shrink:0; margin:0 !important; overflow:hidden;">
          <h2 id="open-modal-title" style="margin:0; font-family:var(--fm-font-display, 'Inter', sans-serif); font-size:14px; font-weight:var(--fw-title); color:#ffffff; line-height:1.2; letter-spacing:0.04em; text-transform:uppercase; white-space:nowrap; overflow:hidden; width:100%;">THEME A — WORKPLACE • EXAM SESSION</h2>
        </div>

        <!-- 2. Modal Body: Streamlined Vertical Stack (Compact Settings Top, Full Student Table Bottom) -->
        <div style="display:flex; flex-direction:column; flex:1; min-height:0; overflow:hidden; background:var(--admin-surface-card, #ffffff);">

          <!-- TOP CONFIG SECTION: Exam Selector (if >1 exam), Batch, Modules (Dropdowns), Duration, Tutor Override -->
          <div style="padding:10px; display:flex; flex-direction:column; gap:10px; background:var(--admin-surface-subtle, var(--tier-surface, #f2f2f2)); border-bottom:1px solid #cbd5e1; flex-shrink:0;">

            <!-- Row 0: Exam Selector (Shown when class has multiple exams) -->
            <div id="open-modal-exam-select-row" style="${themesData.length > 1 ? 'display:block;' : 'display:none;'}">
              <label for="open-modal-exam-select" class="form-label" style="font-weight:var(--fw-strong); font-size:12px; color:var(--quad-c); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px; display:block;">1. Select Exam</label>
              <select id="open-modal-exam-select" class="form-control" style="width:100%; height:30px; background:var(--admin-bg-card, #111111); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); color:#cccccc; padding:2px 8px; border-radius:10px; font-weight:var(--fw-strong); font-size:12px; cursor:pointer;">
                ${themesData.map((t, idx) => {
                  const key = getExamItemKey(t, idx);
                  const label = t.isNonVocab
                    ? `EX-${idx + 1} • ${t.name}`
                    : `EX-${idx + 1} • ${t.code} - ${t.name}`;
                  const statusStr = t.isLive ? ` (LIVE ${t.remainingMinutes}m)` : ` (${t.eligibleNormalCount}/${t.batchTotalStudents} Ready)`;
                  return `<option value="${escapeHtml(key)}">${escapeHtml(label + statusStr)}</option>`;
                }).join('')}
              </select>
            </div>

            <!-- Row 1: Target Batch & Enrolled Counter -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; align-items:flex-end;">
              <div>
                <label class="form-label" style="font-weight:var(--fw-strong); font-size:12px; color:#cccccc; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px; display:block;">${themesData.length > 1 ? '2. Target Batch' : '1. Target Batch'}</label>
                ${isSingleBatch ? `
                  <div style="height:30px; background:var(--admin-bg-card, #111111); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.3); border-radius:10px; padding:0 10px; display:flex; align-items:center; color:var(--quad-c); font-weight:var(--fw-strong); font-size:12px;">
                    Batch ${escapeHtml(effectiveBatches[0]?.name || _selectedBatchId || '—')}
                  </div>
                  <select id="open-modal-batch-select" class="form-control" style="display:none;">
                    <option value="${_selectedBatchId}" selected>Batch ${escapeHtml(effectiveBatches[0]?.name || _selectedBatchId || '—')}</option>
                  </select>
                ` : `
                  <select id="open-modal-batch-select" class="form-control" style="width:100%; height:30px; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.22); color:#cccccc; padding:2px 8px; border-radius:10px; font-weight:var(--fw-strong); font-size:12px;">
                    ${effectiveBatches.map(b => `<option value="${b.id}" ${b.id === _selectedBatchId ? 'selected' : ''}>Batch ${escapeHtml(b.name || b.id)}</option>`).join('')}
                  </select>
                `}
              </div>

              <!-- Enrolled Students Counter Badge -->
              <div style="height:30px; padding:0 10px; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.16); border-radius:10px; display:flex; align-items:center; justify-content:space-between; gap:8px; box-sizing:border-box; white-space:nowrap;">
                <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); text-transform:uppercase; letter-spacing:0.04em; white-space:nowrap;">Enrolled</span>
                <span id="open-modal-student-count" style="color:var(--primary-tactical); font-weight:var(--fw-strong); font-size:12px; white-space:nowrap;">0 / 0 selected</span>
              </div>
            </div>

            <!-- Row 2A: Words Module & Phrases Module (Strictly for Vocabulary Classes) -->
            <div id="open-modal-vocab-modules-row" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div>
                <label class="form-label" style="font-weight:var(--fw-strong); font-size:12px; color:var(--primary-tactical); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px; display:block;">Words Module</label>
                <select id="open-modal-words-module-select" class="form-control" style="width:100%; height:30px; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.22); color:#cccccc; padding:2px 8px; border-radius:10px; font-weight:var(--fw-strong); font-size:12px;">
                  <option value="multiple_choice">Recognition Module</option>
                  <option value="spoken">Spoken Module</option>
                  <option value="written" selected>Written Module</option>
                </select>
              </div>

              <div>
                <label class="form-label" style="font-weight:var(--fw-strong); font-size:12px; color:var(--quad-d); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px; display:block;">Phrases Module</label>
                <select id="open-modal-phrases-module-select" class="form-control" style="width:100%; height:30px; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.22); color:#cccccc; padding:2px 8px; border-radius:10px; font-weight:var(--fw-strong); font-size:12px;">
                  <option value="multiple_choice" selected>Recognition Module</option>
                  <option value="spoken">Spoken Module</option>
                  <option value="written">Written Module</option>
                </select>
              </div>
            </div>

            <!-- Row 2B: Non-Vocab Class Exam Details (Dedicated for Basic English, Speaking, Storytelling, etc.) -->
            <div id="open-modal-nonvocab-details-row" class="hidden" style="background:var(--admin-bg-card, #111111); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25); border-radius:10px; padding:8px 10px; display:none; flex-direction:column; gap:4px;">
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                <span style="color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong); text-transform:uppercase;">Exam:</span>
                <span id="open-modal-nonvocab-exam-title" style="color:#cccccc; font-weight:var(--fw-strong); white-space:nowrap; overflow:hidden; max-width:320px;">—</span>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                <span style="color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong); text-transform:uppercase;">Engine / Questions:</span>
                <span id="open-modal-nonvocab-engine-info" style="color:var(--quad-c); font-weight:var(--fw-strong);">—</span>
              </div>
            </div>

            <!-- Row 3: Duration Allocation & Tutor Override -->
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
              <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">
                <label class="form-label" style="font-weight:var(--fw-strong); font-size:12px; color:#cccccc; text-transform:uppercase; letter-spacing:0.04em; margin:0; white-space:nowrap;">Duration:</label>
                <input type="number" id="open-modal-duration-input" class="form-control" value="60" min="5" max="360" step="5" style="width:65px; height:30px; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.25); color:#cccccc; padding:2px 6px; border-radius:10px; font-weight:var(--fw-strong); font-size:12px; text-align:center; flex-shrink:0;">
                <span id="open-modal-duration-suggestion-text" style="font-size:12px; color:var(--grade-c); font-weight:var(--fw-strong); white-space:nowrap; overflow:hidden; ">60 min</span>
              </div>

              <label id="open-modal-override-wrapper" style="font-size:12px; color:var(--grade-c); display:flex; align-items:center; gap:6px; cursor:pointer; margin:0; white-space:nowrap; flex-shrink:0;" title="Allow students who haven't completed tasks to participate">
                <input type="checkbox" id="open-modal-override-checkbox" style="cursor:pointer; width:15px; height:20px; accent-color:var(--grade-c);">
                <span style="font-weight:var(--fw-strong); letter-spacing:0.03em; text-transform:uppercase; white-space:nowrap;">Tutor Override</span>
              </label>
            </div>

          </div>

          <!-- BOTTOM SECTION: Full Student Table with Filter Controls -->
          <div style="padding:10px; display:flex; flex-direction:column; gap:10px; flex:1; min-height:0; overflow:hidden;">

            <!-- Search + sort + select buttons with Strict 10px Gap -->
            <div style="display:flex; gap:10px; align-items:center; flex-shrink:0;">
              <input type="text" id="open-modal-student-search" placeholder="Search student..." class="form-control" style="font-size:12px; height:30px; padding:0 10px; flex:1; min-width:100px; background:#ffffff; border:1px solid #cbd5e1; color:#141414; border-radius:10px; font-weight:var(--fw-body);">
              <button type="button" class="btn btn-secondary btn-xs" id="btn-open-modal-sort" style="height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); white-space:nowrap; background:var(--tier-surface, #f2f2f2); border:1px solid #cbd5e1; color:#141414; border-radius:10px;">A → Z</button>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-open-modal-select-all" style="height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:var(--tier-surface, #f2f2f2); border:1px solid #cbd5e1; color:#141414; border-radius:10px;">All</button>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-open-modal-deselect-all" style="height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:var(--tier-surface, #f2f2f2); border:1px solid #cbd5e1; color:#141414; border-radius:10px;">None</button>
            </div>

            <!-- Student Table (Scrollable within container) -->
            <div class="table-wrap" style="flex:1; min-height:180px; overflow-y:auto; border:1px solid rgba(255,255,255,0.12); border-radius:10px; background:var(--admin-surface-subtle, #0d1424);">
              <table class="table" style="width:100%; border-collapse:collapse; font-size:12px; display:table; margin:0; table-layout:fixed;">
                <thead>
                  <tr style="background:var(--admin-bg-card, #111111); border-bottom:1.5px solid rgba(255,255,255,0.18); height:40px;">
                    <th style="position:sticky; top:0; background:var(--admin-header-bg, #222222); z-index:5; padding:6px 6px; text-align:center; font-size:12px; color:#cccccc; text-transform:uppercase; font-weight:var(--fw-strong); letter-spacing:0.05em; width:40px;">SEL</th>
                    <th style="position:sticky; top:0; background:var(--admin-header-bg, #222222); z-index:5; padding:6px 10px; text-align:left; font-size:12px; color:#cccccc; text-transform:uppercase; font-weight:var(--fw-strong); letter-spacing:0.05em;">NAME</th>
                    <th style="position:sticky; top:0; background:var(--admin-header-bg, #222222); z-index:5; padding:6px 8px; text-align:right; font-size:12px; color:#cccccc; text-transform:uppercase; font-weight:var(--fw-strong); letter-spacing:0.05em; width:215px;">STATUS</th>
                  </tr>
                </thead>
                <tbody id="open-modal-students-table-body">
                  <!-- Populated dynamically with ALL students -->
                </tbody>
              </table>
            </div>

          </div>
        </div>

        <!-- 3. Modal Footer: Standardized 60px CTA Area (Borderless Clay SSOT) -->
        <div class="modal-footer" style="height:60px; min-height:60px; max-height:60px; padding:0 10px; gap:10px; border-top:none; display:flex; justify-content:space-between; align-items:center; background:var(--admin-header-bg, #111111); box-sizing:border-box; flex-shrink:0; margin:0 !important;">
          <!-- Close Button: Strictly on Left -->
          <button type="button" class="btn btn-secondary btn-modal-close-left" id="btn-cancel-open-modal" style="height:40px; min-height:40px; line-height:40px; padding:0 20px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; color:#ffffff; background:#2b2b2b; border:none; box-shadow:none; cursor:pointer; text-transform:uppercase;">
            CLOSE
          </button>

          <!-- Middle Student Count Summary -->
          <div id="open-modal-footer-summary" style="font-size:12px; color:#eeeeee; font-weight:var(--fw-strong); text-align:center;"></div>

          <!-- Confirm Unlock Button: Strictly on Right -->
          <button type="button" class="btn btn-primary" id="btn-confirm-open-session" style="height:40px; min-height:40px; line-height:40px; font-weight:var(--fw-strong); padding:0 20px; display:inline-flex; align-items:center; gap:10px; font-size:12px; border-radius:10px; letter-spacing:0.04em; text-transform:uppercase; background:var(--grade-a); color:#ffffff; border:none; box-shadow:none; cursor:pointer;">
            Unlock Test Now
          </button>
        </div>
      </div>
    </div>

    <!-- Modal 2: Add Late Arrival Students to Live Session (Window L3) -->
    <div id="modal-theme-add-late" class="modal-backdrop hidden" style="position:fixed; inset:0; background:rgba(0,0,0,0.85); display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px;">
      <div class="modal-box card" style="background:var(--admin-bg-card, #111111); border:1.5px solid rgba(255,255,255,0.18); border-radius:10px; width:95vw; max-width:520px; height:560px; max-height:85vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.9);">
        <!-- Standardized 60px Solid Navy Dual-Line Title Area (§1.5.1 Centered Title & Stacked Subtitle Invariant) -->
        <div class="title-area dual-line" style="position:relative; padding:0 10px; height:60px; min-height:60px; max-height:60px; border-bottom:none; display:flex; justify-content:center; align-items:center; background:var(--admin-header-bg, #111111); box-sizing:border-box; flex-shrink:0;">
          <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; max-width:calc(100% - 40px); overflow:hidden;">
            <h3 id="late-modal-theme-title" style="margin:0; font-size:16px; font-weight:var(--fw-strong); font-family:var(--fm-font-display, 'Inter', sans-serif); color:#cccccc; letter-spacing:0.04em; text-transform:uppercase; text-align:center; white-space:nowrap; overflow:hidden; ">
              THEME G — GENERAL • LATE ARRIVAL
            </h3>
            <span id="late-modal-batch-name" style="font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:var(--admin-text-muted, #94a3b8); margin-top:2px; text-align:center; white-space:nowrap; overflow:hidden; ">
              Batch Name
            </span>
          </div>
        </div>

        <!-- Top Info & Toolbar Settings Container (Strict 10px Padding & Gaps) -->
        <div style="padding:10px 20px; display:flex; flex-direction:column; gap:10px; background:var(--admin-bg-card, #111111); border-bottom:1px solid rgba(255,255,255,0.08); box-sizing:border-box; flex-shrink:0;">
          <!-- Session Info Row (Mode Badge, Remaining Time, Tutor Override) -->
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:nowrap;">
            <div style="display:flex; align-items:center; gap:8px;">
              <span id="late-modal-mode-badge" style="font-size:12px; font-weight:var(--fw-strong); padding:3px 10px; border-radius:10px; text-transform:uppercase; background:rgba(34, 197, 94,0.12); border:1px solid var(--grade-a); color:var(--grade-a);">
                EXAM SESSION
              </span>
              <span style="font-size:12px; color:var(--admin-text-main, #cbd5e1); font-weight:var(--fw-strong); display:inline-flex; align-items:center; gap:4px;">
                <span style="color:var(--admin-text-muted, #94a3b8);">TIME LEFT:</span>
                <span id="late-modal-remaining-time" style="color:var(--grade-c); font-weight:var(--fw-strong); font-variant-numeric:tabular-nums;">-- Mins</span>
              </span>
            </div>
            <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-size:12px; font-weight:var(--fw-strong); color:var(--grade-c); margin:0; user-select:none; white-space:nowrap;">
              <input type="checkbox" id="late-modal-override-checkbox" style="width:14px; height:10px; cursor:pointer; accent-color:var(--grade-c);">
              <span>TUTOR OVERRIDE</span>
            </label>
          </div>

          <!-- Search & Selection Toolbar Row (Strict 30px Height Controls) -->
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
            <input type="text" id="late-modal-search" placeholder="Search student..." class="form-control" style="font-size:12px; height:30px; padding:0 10px; flex:1; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.18); color:#cccccc; border-radius:10px;">
            <div style="display:flex; gap:8px; align-items:center;">
              <button type="button" class="btn btn-secondary btn-xs" id="btn-late-modal-select-all" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.22); color:#cccccc;">All</button>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-late-modal-deselect-all" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.22); color:#cccccc;">None</button>
            </div>
          </div>
        </div>

        <!-- Student Table Container (Zero-Truncation & Standardized Dimensions per §4.2) -->
        <div style="padding:10px 20px; overflow-y:auto; flex:1; display:flex; flex-direction:column; box-sizing:border-box; min-height:220px;">
          <div class="table-wrap" style="overflow-x:hidden; overflow-y:auto; flex:1; border-radius:10px;">
            <table class="admin-standard-table" style="width:100%; table-layout:fixed; border-collapse:collapse; font-size:12px; font-family:var(--fm-font-sans, 'Inter', sans-serif);">
              <colgroup>
                <col style="width:40px;">
                <col style="min-width:160px;">
                <col style="width:215px;">
              </colgroup>
              <thead>
                <tr style="height:40px;">
                  <th style="padding:6px 4px; text-align:center; font-size:12px; font-weight:var(--fw-strong);">SEL</th>
                  <th style="padding:6px 10px; text-align:left; font-size:12px; font-weight:var(--fw-strong);">STUDENT NAME</th>
                  <th style="padding:6px 8px; text-align:right; font-size:12px; font-weight:var(--fw-strong);">STATUS</th>
                </tr>
              </thead>
              <tbody id="late-modal-students-table-body">
                <!-- Populated dynamically -->
              </tbody>
            </table>
          </div>
          <div id="late-modal-students-list" style="display:none;"></div>
        </div>

        <!-- Standardized 60px CTA Area (Borderless Clay SSOT) -->
        <div class="modal-footer" style="height:60px; min-height:60px; max-height:60px; padding:0 10px; gap:10px; border-top:none; display:flex; justify-content:space-between; align-items:center; background:var(--admin-bg-card, #111111); box-sizing:border-box; flex-shrink:0; margin:0 !important;">
          <!-- Close Button: Strictly on Left with Red Accent -->
          <button type="button" class="btn btn-secondary btn-modal-close-left" id="btn-cancel-late-modal" style="height:40px; min-height:40px; line-height:40px; padding:0 20px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; color:#cccccc; background:rgba(255,0,0,0.15); border:1.5px solid var(--grade-e); box-shadow: none !important; cursor:pointer; text-transform:uppercase;">
            CLOSE
          </button>

          <!-- Middle Student Count Summary -->
          <div style="font-size:12px; color:var(--admin-text-main, #cbd5e1); font-weight:var(--fw-strong); text-align:center;">
            Selected: <span id="late-modal-selected-count" style="color:var(--primary-tactical);">0</span> Students
          </div>

          <!-- Confirm Add Button: Strictly on Right with Green Accent -->
          <button type="button" class="btn btn-primary" id="btn-confirm-add-late" style="height:40px; min-height:40px; line-height:40px; font-weight:var(--fw-strong); padding:0 20px; display:inline-flex; align-items:center; gap:8px; font-size:12px; border-radius:10px; letter-spacing:0.04em; text-transform:uppercase; background:var(--grade-a); color:#ffffff; border:1.5px solid var(--grade-a); box-shadow: none !important; cursor:pointer;">
            Add to Test Now
          </button>
        </div>
      </div>
    </div>

    <!-- Modal 3: Live Test Session Monitor & Student Controller (Window L2) -->
    <div id="modal-theme-live-monitor" class="modal-backdrop hidden" style="position:fixed; inset:0; background:rgba(0,0,0,0.85); display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px;">
      <div class="modal-box card" style="background:var(--admin-bg-card, #111111); border:1.5px solid rgba(255,255,255,0.18); border-radius:10px; width:95vw; max-width:860px; max-height:85vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.9);">
        <!-- Standardized 60px Solid Navy Dual-Line Title Area (§1.5.1 Centered Title & Stacked Subtitle Invariant) -->
        <div class="title-area dual-line" style="position:relative; padding:0 10px; height:60px; min-height:60px; max-height:60px; border-bottom:none; display:flex; justify-content:center; align-items:center; background:var(--admin-header-bg, #111111); box-sizing:border-box; flex-shrink:0;">
          <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; max-width:calc(100% - 40px); overflow:hidden;">
            <span id="live-modal-theme-badge" style="display:none;"></span>
            <h3 id="live-modal-title" style="margin:0; font-size:16px; font-weight:var(--fw-strong); font-family:var(--fm-font-display, 'Inter', sans-serif); color:#cccccc; letter-spacing:0.04em; text-transform:uppercase; text-align:center; white-space:nowrap; overflow:hidden; ">
              LIVE TEST SESSION MONITOR
            </h3>
            <span id="live-modal-subtitle" style="font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:var(--admin-text-muted, #94a3b8); margin-top:2px; text-align:center; white-space:nowrap; overflow:hidden; ">
              Real-time Progress, Alarm &amp; Scoring
            </span>
          </div>
        </div>

        <!-- Standardized In-Window Sub-Panel & Toolbar (40px Height, 10px Gap) -->
        <div style="padding:0 20px; height:40px; min-height:40px; max-height:40px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:nowrap; background:var(--admin-bg-card, #111111); border-bottom:1px solid rgba(255,255,255,0.08); box-sizing:border-box; flex-shrink:0;">
          <div style="display:flex; gap:8px; flex-wrap:nowrap; align-items:center;" id="live-modal-filter-tabs">
            <button type="button" class="btn live-filter-btn active" data-filter="all" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; white-space:nowrap;">All (<span id="tab-cnt-all">0</span>)</button>
            <button type="button" class="btn live-filter-btn" data-filter="in_progress" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; white-space:nowrap;">In Progress (<span id="tab-cnt-in-progress">0</span>)</button>
            <button type="button" class="btn live-filter-btn" data-filter="submitted" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; white-space:nowrap;">Submitted (<span id="tab-cnt-submitted">0</span>)</button>
            <button type="button" class="btn live-filter-btn" data-filter="not_started" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; white-space:nowrap;">Not Started (<span id="tab-cnt-not-started">0</span>)</button>
            <button type="button" class="btn live-filter-btn" data-filter="alarm" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; white-space:nowrap;">Alarm (<span id="tab-cnt-alarm">0</span>)</button>
          </div>

          <div style="display:flex; align-items:center; gap:10px; flex-shrink:0;">
            <button type="button" class="btn btn-secondary" id="btn-live-modal-refresh" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); display:inline-flex; align-items:center; gap:6px; border-radius:10px; color:#cccccc; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.22); white-space:nowrap; cursor:pointer;" title="Manual Refresh">
              Refresh
            </button>
            <select id="live-modal-poll-interval" class="form-control" style="font-size:12px; height:30px; padding:0 6px; width:95px; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.18); color:var(--admin-text-main, #cbd5e1); border-radius:10px; cursor:pointer;" title="Auto-Refresh Interval (Default: Off)">
              <option value="0" selected>Off (Manual)</option>
              <option value="30">Every 30s</option>
              <option value="60">Every 60s</option>
            </select>
            <span id="live-modal-last-refreshed" style="font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-muted, #94a3b8); white-space:nowrap;">Manual Refresh</span>
            <input type="text" id="live-modal-search" placeholder="Search student..." class="form-control" style="font-size:12px; height:30px; padding:0 10px; width:130px; background:var(--admin-bg-card, #111111); border:1px solid rgba(255,255,255,0.18); color:#cccccc; border-radius:10px;">
          </div>
        </div>

        <!-- Sortable Live Monitor Table Container (Zero Horizontal Scroll & Fixed Layout per §1.1 & §4.4) -->
        <div style="padding:10px 20px; overflow-y:auto; flex:1; display:flex; flex-direction:column; box-sizing:border-box;">
          <div class="table-wrap live-monitor-table-wrapper" style="overflow-x:hidden; overflow-y:auto; flex:1; border-radius:10px;">
            <table class="live-monitor-table admin-standard-table" style="width:100%; table-layout:fixed; border-collapse:collapse; font-size:12px; font-family:var(--fm-font-sans, 'Inter', sans-serif);">
              <colgroup>
                <col style="width:75px;">
                <col style="min-width:180px;">
                <col style="width:130px;">
                <col style="width:130px;">
                <col style="width:90px;">
                <col style="width:80px;">
                <col style="width:130px;">
              </colgroup>
              <thead>
                <tr style="height:40px;">
                  <th style="padding:6px 4px; text-align:center; font-size:12px; font-weight:var(--fw-strong);">BATCH</th>
                  <th class="sortable-th" data-sort-key="name" style="padding:6px 10px; text-align:left; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">NAME <span class="sort-icon" id="th-sort-name"></span></th>
                  <th class="sortable-th" data-sort-key="status" style="padding:6px 6px; text-align:center; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">TEST STATUS <span class="sort-icon" id="th-sort-status"></span></th>
                  <th class="sortable-th" data-sort-key="progress" style="padding:6px 6px; text-align:center; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">DONE <span class="sort-icon" id="th-sort-progress"></span></th>
                  <th class="sortable-th" data-sort-key="score" style="padding:6px 6px; text-align:center; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">SCR <span class="sort-icon" id="th-sort-score"></span></th>
                  <th class="sortable-th" data-sort-key="alarm" style="padding:6px 6px; text-align:center; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">ALARM <span class="sort-icon" id="th-sort-alarm"></span></th>
                  <th style="padding:6px 4px; text-align:center; font-size:12px; font-weight:var(--fw-strong);">ACTION</th>
                </tr>
              </thead>
              <tbody id="live-modal-table-body">
                <!-- Populated dynamically -->
              </tbody>
            </table>
          </div>
          <div id="live-modal-students-container" style="display:none;"></div>
        </div>

        <!-- Standardized 60px CTA Panel (Borderless Clay SSOT) -->
        <div class="modal-footer" style="height:60px; min-height:60px; max-height:60px; padding:0 10px; gap:10px; border-top:none; display:flex; justify-content:space-between; align-items:center; background:var(--admin-bg-card, #111111); box-sizing:border-box; flex-shrink:0; margin:0 !important;">
          <!-- Left: Bottom-Left Close CTA Invariant (Red Accent) -->
          <button type="button" class="btn btn-secondary btn-modal-close-left" id="btn-close-live-modal-footer" style="height:40px; min-height:40px; line-height:40px; padding:0 20px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; color:#cccccc; background:rgba(255,0,0,0.15); border:1.5px solid var(--grade-e); box-shadow: none !important; cursor:pointer; text-transform:uppercase;">
            CLOSE
          </button>

          <!-- Right Operational Controls: NORMAL/REMEDIAL -> EDIT TIME -> TIME (Standard 40px Height) -->
          <div style="display:flex; align-items:center; gap:10px;">
            <!-- 1. Keterangan Normal/Remedial (40px Height) -->
            <button type="button" class="btn btn-session-mode mode-normal" id="live-modal-mode-badge" style="height:40px; min-height:40px; line-height:40px; padding:0 20px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; border:1.5px solid rgba(34, 197, 94,0.4); background:rgba(34, 197, 94,0.08); color:var(--grade-a); cursor:default; text-transform:uppercase; white-space:nowrap;" title="Session Mode">
              NORMAL (FULL SCORE)
            </button>

            <!-- 2. Edit Session Time Button (40px Height) -->
            <div style="position:relative; display:inline-block;" id="live-modal-add-time-wrapper">
              <button type="button" class="btn btn-session-edit-time" id="btn-live-modal-add-time" style="height:40px; min-height:40px; line-height:40px; padding:0 20px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; background:rgba(255,255,255,0.08); border:1.5px solid rgba(255,255,255,0.22); color:var(--grade-c); cursor:pointer; display:inline-flex; align-items:center; gap:8px; text-transform:uppercase; white-space:nowrap;" title="Adjust Remaining Exam Time (+ / -)">
                <span>EDIT TIME</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>
              </button>
              <div id="live-modal-add-time-menu" class="hidden" style="position:absolute; right:0; bottom:calc(100% + 8px); background:var(--admin-bg-card, #111111); border:2px solid var(--grade-c); border-radius:10px; box-shadow:0 16px 36px rgba(0,0,0,0.92); z-index:99999; width:220px; padding:8px; display:none; flex-direction:column; gap:6px;">
                <!-- Yellow Header Banner -->
                <div style="background:rgba(var(--grade-c-rgb), 0.12); border:1px solid rgba(var(--grade-c-rgb), 0.4); color:var(--grade-c); font-weight:var(--fw-strong); font-size:12px; padding:5px 8px; border-radius:10px; text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; justify-content:space-between;">
                  <span>ADJUST SESSION TIME</span>
                  <span style="font-size:12px; background:var(--admin-bg-card, #111111); color:var(--grade-c); padding:1px 5px; border-radius:3px;">LIVE</span>
                </div>

                <!-- Section 1: Add Time (+) -->
                <div>
                  <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-a, #22c55e); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px; display:flex; align-items:center; gap:4px;">
                    ADD TIME (+)
                  </div>
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                    <button type="button" class="btn-add-time-option" data-mins="5" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      +5 Min
                    </button>
                    <button type="button" class="btn-add-time-option" data-mins="10" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      +10 Min
                    </button>
                    <button type="button" class="btn-add-time-option" data-mins="15" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      +15 Min
                    </button>
                    <button type="button" class="btn-add-time-option" data-mins="30" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      +30 Min
                    </button>
                  </div>
                </div>

                <!-- Section 2: Reduce Time (-) -->
                <div>
                  <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-e, #ef4444); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px; display:flex; align-items:center; gap:4px;">
                    REDUCE TIME (-)
                  </div>
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                    <button type="button" class="btn-add-time-option" data-mins="-5" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      -5 Min
                    </button>
                    <button type="button" class="btn-add-time-option" data-mins="-10" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      -10 Min
                    </button>
                    <button type="button" class="btn-add-time-option" data-mins="-15" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      -15 Min
                    </button>
                    <button type="button" class="btn-add-time-option" data-mins="-30" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:3px;">
                      -30 Min
                    </button>
                  </div>
                </div>

                <!-- Section 3: Custom Button -->
                <button type="button" id="btn-add-time-custom" style="width:100%; text-align:center; background:rgba(var(--grade-c-rgb), 0.07); border:1px dashed rgba(var(--grade-c-rgb), 0.5); color:var(--grade-c); padding:6px 8px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px; margin-top:2px;">
                  Custom Minutes (+ / -)...
                </button>
              </div>
            </div>

            <!-- 3. Time Button (40px Height) -->
            <button type="button" class="btn btn-session-time" id="btn-live-modal-time" style="height:40px; min-height:40px; line-height:40px; padding:0 20px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; background:rgba(255,255,255,0.06); border:1.5px solid rgba(255,255,255,0.15); color:#cccccc; display:inline-flex; align-items:center; gap:6px; cursor:default; white-space:nowrap;" title="Remaining Exam Time">
              <span style="font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">TIME:</span>
              <span id="live-modal-remaining" style="font-weight:var(--fw-strong); font-variant-numeric:tabular-nums; color:#cccccc;">--m</span>
            </button>
          </div>
        </div>
      </div>
    </div>
      </div>
    </div>

    <!-- Modal 4: Kick Student Confirmation Modal -->
    <div id="modal-kick-student-confirm" class="modal-backdrop hidden" style="position:fixed; inset:0; background:rgba(0,0,0,0.85); display:flex; align-items:center; justify-content:center; z-index:10005; padding:20px;">
      <div class="modal-box card" style="background:var(--admin-bg-card, #111111); border:2px solid var(--grade-e); border-radius:10px; width:100%; max-width:480px; overflow:hidden; box-shadow:0 20px 50px rgba(var(--grade-e-rgb),0.35);">
        <div style="height:60px; min-height:60px; max-height:60px; padding:0 20px; background:var(--admin-bg-card, #111111); border-bottom:1px solid rgba(255,255,255,0.08); display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; box-sizing:border-box;">
          <h4 style="margin:0; font-family:'Inter',sans-serif; font-size:16px; font-weight:var(--fw-strong); color:var(--grade-e); text-transform:uppercase; letter-spacing:0.5px;">EXPEL STUDENT FROM EXAM</h4>
          <div id="kick-confirm-student-name" style="font-family:'Inter',sans-serif; font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-muted, #94a3b8); margin-top:2px;">Student Name</div>
        </div>
        <div style="padding:20px 20px; font-size:12px; color:var(--admin-text-main, #cbd5e1); display:flex; flex-direction:column; gap:10px; box-sizing:border-box;">
          <div style="font-family:'Inter',sans-serif; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1);">Select an action for the student's active exam attempt:</div>
          <label style="display:flex; align-items:flex-start; gap:10px; background:rgba(255,255,255,0.04); padding:10px 10px; border-radius:10px; border:1px solid rgba(255,255,255,0.08); cursor:pointer;">
            <input type="radio" name="kick_action" value="submit" checked style="margin-top:2px; cursor:pointer;">
            <div>
              <div style="font-family:'Inter',sans-serif; font-weight:var(--fw-strong); color:#cccccc; font-size:12px;">Submit &amp; Grade Current Answers</div>
              <div style="font-family:'Inter',sans-serif; font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-muted, #94a3b8); margin-top:2px;">Student's exam is stopped immediately. Current answers are saved and graded automatically.</div>
            </div>
          </label>
          <label style="display:flex; align-items:flex-start; gap:10px; background:rgba(255,255,255,0.04); padding:10px 10px; border-radius:10px; border:1px solid rgba(255,255,255,0.08); cursor:pointer;">
            <input type="radio" name="kick_action" value="cancel" style="margin-top:2px; cursor:pointer;">
            <div>
              <div style="font-family:'Inter',sans-serif; font-weight:var(--fw-strong); color:var(--grade-e); font-size:12px;">Cancel Exam (Score 0 / Cancelled)</div>
              <div style="font-family:'Inter',sans-serif; font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-muted, #94a3b8); margin-top:2px;">Exam is voided and the attempt status is set to 'cancelled' with score 0.</div>
            </div>
          </label>
        </div>
        <div style="height:60px; min-height:60px; max-height:60px; padding:0 10px; gap:10px; border-top:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between; align-items:center; background:var(--dark-anchor); box-sizing:border-box;">
          <button type="button" class="btn btn-modal-close-left" id="btn-cancel-kick" style="height:40px; min-height:40px; line-height:40px; background:rgba(255,0,0,0.15); border:1.5px solid var(--grade-e); color:#ffffff; font-weight:var(--fw-strong); font-size:12px; padding:0 20px; border-radius:10px; box-sizing:border-box; cursor:pointer;">CLOSE</button>
          <button type="button" class="btn" id="btn-confirm-kick" style="height:40px; min-height:40px; line-height:40px; background:var(--grade-e) !important; border:1.5px solid var(--grade-e) !important; color:#ffffff !important; font-weight:var(--fw-strong); font-size:12px; padding:0 20px; border-radius:10px; box-sizing:border-box; display:inline-flex; align-items:center; gap:6px; cursor:pointer; box-shadow: none !important;">
            Expel Now
          </button>
        </div>
      </div>
    </div>

    <!-- Modal 5: Student Alarm Detail & Forgive Modal -->
    <div id="modal-student-alarm-detail" class="modal-backdrop hidden" style="position:fixed; inset:0; background:rgba(0,0,0,0.85); backdrop-filter: none; display:flex; align-items:center; justify-content:center; z-index:10010; padding:20px;">
      <div class="modal-box card" style="background:var(--admin-bg-card, #111111); border:1.5px solid rgba(var(--grade-e-rgb),0.35); border-radius:10px; width:100%; max-width:480px; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.9);">
        <div style="height:60px; min-height:60px; max-height:60px; padding:0 20px; background:var(--admin-bg-card, #111111); border-bottom:1px solid rgba(255,255,255,0.08); display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; box-sizing:border-box;">
          <h4 id="alarm-detail-student-name" style="margin:0; font-family:'Inter',sans-serif; font-size:16px; font-weight:var(--fw-strong); color:#cccccc; text-transform:uppercase; letter-spacing:0.5px;">STUDENT INTEGRITY &amp; TAB-SWITCH ALARMS</h4>
        </div>
        <div id="alarm-detail-logs-list" style="padding:10px 20px; max-height:50vh; overflow-y:auto; display:flex; flex-direction:column; gap:10px; box-sizing:border-box;">
          <!-- Items injected dynamically -->
        </div>
        <div style="height:60px; min-height:60px; max-height:60px; padding:10px 20px; border-top:1px solid rgba(255,255,255,0.08); background:var(--admin-bg-card, #111111); display:flex; justify-content:space-between; align-items:center; box-sizing:border-box;">
          <button type="button" class="btn btn-modal-close-left" id="btn-dismiss-alarm-detail" style="height:30px; min-height:30px; line-height:30px; background:rgba(255,0,0,0.15); border:1.5px solid var(--grade-e); color:#cccccc; font-weight:var(--fw-strong); font-size:12px; padding:0 20px; border-radius:10px; box-sizing:border-box; cursor:pointer;">CLOSE</button>
          <button type="button" class="btn" id="btn-clear-student-alarms" style="height:40px; min-height:40px; line-height:40px; background:rgba(255,255,0,0.12); border:1.5px solid var(--grade-c); color:var(--grade-c); font-size:12px; font-weight:var(--fw-strong); padding:0 20px; border-radius:10px; cursor:pointer; box-sizing:border-box;">
            Reset / Forgive Student Alarms
          </button>
        </div>
      </div>
    </div>
  `;

  bindTestSessionsEvents(container, themesData, context);
}

/**
 * Loads empirical exam mistake analytics across themes
 */
export async function loadThemeExamAnalyticsData(themesData, context = {}) {
  // 1. In-memory cache check
  if (window._testSessionsAnalyticsCache) {
    return window._testSessionsAnalyticsCache;
  }

  // 3. Authoritative Query: Aggregates attempt_answers across all tests in active class
  // Identical data source powering the Class Test Analytics tab (class-analytics.js)
  try {
    const sb = await getSupabase();
    if (!sb) return {};

    const classTests = context.classTests || [];
    const testIds = [];
    const testIdToTheme = {};

    // Map theme exams and tasks from themesData
    (themesData || []).forEach(t => {
      if (t.examTest?.id) {
        testIds.push(t.examTest.id);
        testIdToTheme[t.examTest.id] = t.code;
      }
      if (t.wordsTest?.id) {
        testIds.push(t.wordsTest.id);
        testIdToTheme[t.wordsTest.id] = t.code;
      }
      if (t.phrasesTest?.id) {
        testIds.push(t.phrasesTest.id);
        testIdToTheme[t.phrasesTest.id] = t.code;
      }
      (t.tasks || []).forEach(tsk => {
        if (tsk.id) {
          testIds.push(tsk.id);
          testIdToTheme[tsk.id] = t.code;
        }
      });
    });

    // Also map any remaining tests in context.classTests
    classTests.forEach(t => {
      if (!t.id || testIdToTheme[t.id]) return;
      testIds.push(t.id);
      const pl = t.payload || {};
      const tc = (pl.theme_code || (t.shell_code ? t.shell_code.replace(/^[0-9]+/, '').charAt(0) : '')).toUpperCase();
      if (['A', 'B', 'C', 'D'].includes(tc)) {
        testIdToTheme[t.id] = tc;
      }
    });

    if (testIds.length === 0) return {};

    const { data: attempts, error: attErr } = await sb.from('attempts')
      .select('id, test_id, student_id, percentage, is_best_score')
      .in('test_id', testIds)
      .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded'])
      .order('created_at', { ascending: false })
      .limit(600);

    if (attErr || !attempts || attempts.length === 0) return {};

    // Deduplicate best attempt per student per test exactly like class-analytics.js
    const bestAttemptsMap = new Map();
    for (const a of attempts) {
      const key = `${a.student_id || ''}_${a.test_id}`;
      if (!bestAttemptsMap.has(key)) {
        bestAttemptsMap.set(key, a);
      } else {
        const existing = bestAttemptsMap.get(key);
        if (a.is_best_score && !existing.is_best_score) {
          bestAttemptsMap.set(key, a);
        } else if ((a.percentage ?? 0) > (existing.percentage ?? 0)) {
          bestAttemptsMap.set(key, a);
        }
      }
    }
    const repAttempts = Array.from(bestAttemptsMap.values());
    const attemptIds = repAttempts.map(a => a.id);

    const attemptToTheme = {};
    repAttempts.forEach(a => {
      attemptToTheme[a.id] = testIdToTheme[a.test_id] || 'A';
    });

    const allAnswers = [];
    const CHUNK_SIZE = 50;
    const chunkPromises = [];
    for (let i = 0; i < attemptIds.length; i += CHUNK_SIZE) {
      const chunk = attemptIds.slice(i, i + CHUNK_SIZE);
      chunkPromises.push(
        sb.from('attempt_answers')
          .select('attempt_id, student_answer, correct_answer_snapshot, is_correct, evaluation_result, question_snapshot')
          .in('attempt_id', chunk)
          .limit(1000)
      );
    }
    const chunkResults = await Promise.allSettled(chunkPromises);
    chunkResults.forEach(res => {
      if (res.status === 'fulfilled' && res.value?.data && Array.isArray(res.value.data)) {
        allAnswers.push(...res.value.data);
      } else if (res.status === 'rejected') {
        console.warn('[tests-access] Chunk fetch error:', res.reason?.message || res.reason);
      }
    });

    const themeMaps = { A: {}, B: {}, C: {}, D: {} };

    allAnswers.forEach(ans => {
      const qSnap = ans.question_snapshot || {};
      const target = (ans.correct_answer_snapshot || qSnap.target_word || qSnap.prompt || qSnap.question_text || '').trim();
      if (!target) return;

      const themeCode = qSnap.theme_code || attemptToTheme[ans.attempt_id] || 'A';
      if (!themeMaps[themeCode]) themeMaps[themeCode] = {};
      const qMap = themeMaps[themeCode];

      if (!qMap[target]) {
        qMap[target] = {
          target,
          total: 0,
          fail: 0,
          wrongAnswersCount: {},
          evalTypes: {}
        };
      }

      const qItem = qMap[target];
      qItem.total++;

      const rawAns = (ans.student_answer != null && typeof ans.student_answer === 'string') ? ans.student_answer.trim() : '';
      const isTimeout = !rawAns || rawAns.toLowerCase() === 'timeout' || rawAns.toLowerCase() === '[timeout]' || rawAns.toLowerCase() === 'timed out' || rawAns.toLowerCase() === 'null';

      if (isTimeout) return;

      if (!ans.is_correct) {
        qItem.fail++;
        qItem.wrongAnswersCount[rawAns] = (qItem.wrongAnswersCount[rawAns] || 0) + 1;
        const ev = ans.evaluation_result || 'spelling';
        qItem.evalTypes[ev] = (qItem.evalTypes[ev] || 0) + 1;
      }
    });

    const result = {};
    (themesData || []).forEach(t => {
      const code = t.code;
      const qList = Object.values(themeMaps[code] || {}).filter(q => q.fail >= 1);
      result[code] = qList.map(q => {
        const sortedWrongs = Object.entries(q.wrongAnswersCount).sort((a, b) => b[1] - a[1]);
        let rawWrong = sortedWrongs[0] ? sortedWrongs[0][0] : '—';
        let cleanWrong = String(rawWrong || '').replace(/^["']|["']$/g, '').trim() || '—';
        const failRate = q.total > 0 ? Math.round((q.fail / q.total) * 100) : 0;

        let dominantType = 'Spelling';
        const sortedTypes = Object.entries(q.evalTypes).sort((a, b) => b[1] - a[1]);
        if (sortedTypes[0]) {
          const tType = sortedTypes[0][0].toLowerCase();
          if (tType.includes('literal')) dominantType = 'Literal';
          else if (tType.includes('form')) dominantType = 'Word Form';
          else if (tType.includes('vocab')) dominantType = 'Vocab Gap';
          else dominantType = 'Spelling';
        }

        return {
          text: q.target,
          commonWrong: cleanWrong,
          fail: q.fail,
          failRate,
          dominantErrorLabel: dominantType
        };
      }).sort((a, b) => b.failRate - a.failRate || b.fail - a.fail);
    });

    window._testSessionsAnalyticsCache = result;
    return result;
  } catch (err) {
    console.warn('[tests-access] Error loading analytics:', err);
    return {};
  }
}

/**
 * Renders an individual theme's 4-column analytics table (TARGET | MISTAKE | COUNT | RATE)
 * Strictly flat text, zero capsules, electric blue typography (#38bdf8) for Mistake, and Inverted Score Color for Error Rate
 */
export function renderThemeAnalyticsColumn(theme, questions = []) {
  const code = theme.code;
  const name = theme.name || `Theme ${code}`;
  const color = theme.color || 'var(--quad-c)';
  const borderRgba = theme.borderRgba || 'rgba(255, 255, 255, 0.08)';

  const rowsHtml = (!questions || questions.length === 0)
    ? `<tr><td colspan="4" style="padding:10px 8px; text-align:center; color:#64748b; font-size: 12px;">No missed questions recorded yet</td></tr>`
    : questions.map(q => {
        const target = q.text || q.target || '—';
        let rawMistake = q.commonWrong || (q.topErrors && q.topErrors[0] ? q.topErrors[0].answer : '') || '—';
        // Strip any wrapping quotes per user directive
        const cleanMistake = String(rawMistake).replace(/^["']|["']$/g, '').trim() || '—';
        const failCount = q.fail != null ? q.fail : (q.failCount != null ? q.failCount : 0);
        const failRate = q.failRate != null ? q.failRate : 0;
        const rateColor = typeof getInvertedGradeColor === 'function' ? getInvertedGradeColor(failRate) : 'var(--grade-e)';

        return `
          <tr class="analytics-data-row" style="border-bottom:1px solid rgba(255,255,255,0.06); transition:background 0.15s ease;">
            <td class="col-analytics-target" style="padding:6px 8px; color:var(--admin-text-main, #cccccc); font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; white-space:nowrap !important; overflow:hidden; border-bottom:1px solid rgba(255,255,255,0.06); text-shadow:none;" title="${escapeHtml(target)}">${escapeHtml(target)}</td>
            <td class="col-analytics-mistake" style="padding:6px 8px; color:var(--primary-tactical); font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; white-space:nowrap !important; overflow:hidden; border-bottom:1px solid rgba(255,255,255,0.06); text-shadow:none;" title="${escapeHtml(cleanMistake)}">${escapeHtml(cleanMistake)}</td>
            <td class="col-analytics-count" style="padding:6px 4px; text-align:center; color:${rateColor}; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; font-variant-numeric:tabular-nums; border-bottom:1px solid rgba(255,255,255,0.06); width:50px; text-shadow:none;">${failCount}</td>
            <td class="col-analytics-rate" style="padding:6px 4px; text-align:center; color:${rateColor}; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; font-variant-numeric:tabular-nums; border-bottom:1px solid rgba(255,255,255,0.06); width:52px; text-shadow:none;" title="Error Rate: ${failRate}%">${failRate}%</td>
          </tr>
        `;
      }).join('');

  const countLabel = (!questions || questions.length === 0) ? '0 Missed Items' : `${questions.length} Missed Items`;

  return `
    <div class="card" style="background: var(--admin-bg-card, #111111); border: 1px solid ${borderRgba}; border-radius: 10px; padding: 10px; box-sizing: border-box; display: flex; flex-direction: column; box-shadow: 0 4px 16px rgba(0,0,0,0.3); flex: 1 1 0; min-height: 0; height: 100%; overflow: hidden;">
      <div class="analytics-card-header" style="font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-main, #cccccc); margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 6px; flex-shrink: 0;">
        <span style="white-space: nowrap; overflow: hidden; font-size: 12px; font-weight:var(--fw-strong); color: ${color};">
          <span style="color: ${color};">${code}</span> - ${escapeHtml(name)} <span class="analytics-card-subtitle" style="color: var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">Analytics</span>
        </span>
        <span class="analytics-card-count" style="font-size: 12px; color: var(--admin-text-muted, #94a3b8); font-weight:var(--fw-body); flex-shrink: 0;">${countLabel}</span>
      </div>
      <div class="table-wrap analytics-table-wrap" style="flex: 1 1 0 !important; min-height: 0 !important; height: 100% !important; overflow-y: auto !important; overflow-x: hidden; position: relative !important; border-radius: 10px;">
        <table class="table admin-standard-table" style="width: 100%; border-collapse: collapse; font-size: 12px; display: table; margin: 0; table-layout: fixed;">
          <thead>
            <tr>
              <th style="position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; padding: 6px 8px; text-align: center; font-size: 12px; color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; white-space: nowrap !important; font-weight:var(--fw-strong); overflow: hidden; ">TARGET</th>
              <th style="position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; padding: 6px 8px; text-align: center; font-size: 12px; color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; white-space: nowrap !important; font-weight:var(--fw-strong); overflow: hidden; ">MISTAKE</th>
              <th style="position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; padding: 6px 4px; text-align: center; font-size: 12px; color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; white-space: nowrap !important; font-weight:var(--fw-strong); width: 50px;">COUNT</th>
              <th style="position: sticky; top: 0; background: var(--admin-header-bg, #222222); z-index: 5; padding: 6px 4px; text-align: center; font-size: 12px; color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; white-space: nowrap !important; font-weight:var(--fw-strong); width: 52px;" title="Error Rate (% Missed)">RATE</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * Renders the 4-Theme Exam Analytics Board with 4-Column Zero-Capsule Tables
 */
export function renderThemeExamAnalyticsBoard(themesData, context, analyticsData = {}) {
  if (!themesData || themesData.length === 0) return '';

  return `
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px; flex: 1 1 0; min-height: 0; height: 100%;">
      ${themesData.map(theme => renderThemeAnalyticsColumn(theme, analyticsData[theme.code] || [])).join('')}
    </div>
  `;
}

/**
 * Backward compatibility alias for renderBatchReadinessMatrix
 */
function renderBatchReadinessMatrix(students, themesData, context, _ignoredThemeCode) {
  return renderThemeExamAnalyticsBoard(themesData, context);
}

/**
 * Renders a single unified Theme Card - 250px Zero-Overflow Glassmorphism with Standard 12px Font & 10px Gap
 */
function resolveLiveVaultBreakdown(testObj, context) {
  const vault = context?.allVault;
  if (!testObj || !Array.isArray(vault) || vault.length === 0) return null;
  const pl = testObj.payload || {};
  if (!pl.is_dynamic_shell && !testObj.is_dynamic_shell) return null;
  const lvlObj = context?.levelMap?.[testObj.level_id] || context?.levelMap?.[context?.currentClass?.level_id] || testObj.levels;
  const lvlNum = lvlObj?.level_number != null ? Number(lvlObj.level_number) : null;
  if (lvlNum === null || isNaN(lvlNum)) return null;
  const allThemes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  let themes = (Array.isArray(pl.themes) && pl.themes.length > 0) ? pl.themes.map(t => String(t).toUpperCase()) : null;
  if (!themes && pl.theme_code) {
    const tcUpper = String(pl.theme_code).toUpperCase();
    const idx = lvlNum !== 0 ? allThemes.indexOf(tcUpper) : -1;
    themes = idx >= 0 ? allThemes.slice(0, idx + 1) : [tcUpper];
  }
  const cat = String(pl.category || testObj.category || '').toLowerCase();
  const isExplicitWordsOnly = cat === 'words' && !pl.is_unified && !pl.is_unified_test;
  const isExplicitPhrasesOnly = cat === 'phrases' && !pl.is_unified && !pl.is_unified_test;
  const phraseTypes = ['expression', 'idiom', 'proverb', 'phrase'];
  let wCount = 0;
  let pCount = 0;
  for (const v of vault) {
    if (v.deleted_at) continue;
    if (Number(v.target_level) !== lvlNum) continue;
    if (testObj.program_id && v.program_id && String(v.program_id) !== String(testObj.program_id)) continue;
    if (themes && !themes.includes(String(v.theme_code || '').toUpperCase())) continue;
    const isPhr = phraseTypes.includes(String(v.word_type || '').toLowerCase()) || v.category === 'phrases';
    if (isPhr) {
      if (!isExplicitWordsOnly) pCount++;
    } else {
      if (!isExplicitPhrasesOnly) wCount++;
    }
  }
  if (wCount + pCount === 0) return null;
  return { wCount, pCount, total: wCount + pCount };
}

function renderThemeCard(theme, context, themesData = [], cardIdx = 0, opts = {}) {
  if (!theme) {
    return `
      <div class="panel-card" style="height: 250px; background: var(--admin-bg-card, #111111); border: 1px dashed rgba(255,255,255,0.15); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; box-sizing: border-box; text-align: center;">
        <span style="font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.05em;">No Active Theme Exam</span>
        <span style="font-size: 12px; color: #64748b; margin-top: 4px;">This class does not have thematic exam milestones configured.</span>
      </div>
    `;
  }
  const {
    code,
    name,
    color,
    bgRgba,
    borderRgba,
    wordsTest,
    phrasesTest,
    examTest,
    tasks,
    isLive,
    isNormalLive = false,
    isRemedialLive = false,
    normalRemainingMinutes = 0,
    remedialRemainingMinutes = 0,
    normalAutoCloseAt = null,
    remedialAutoCloseAt = null,
    normalAllowedStudentIds = [],
    remedialAllowedStudentIds = [],
    remainingMinutes,
    liveBatchName,
    allowedStudentIds = [],
    isRemedial,
    eligibleNormalCount = 0,
    eligibleRemedialCount = 0,
    batchTotalStudents = 0
  } = theme;

  const isNonVocab = Boolean(theme.isNonVocab);
  const examKey = getExamItemKey(theme);
  const liveBreakdown = !isNonVocab ? resolveLiveVaultBreakdown(examTest, context) : null;
  const liveWordsBreakdown = (!isNonVocab && !examTest && wordsTest) ? resolveLiveVaultBreakdown(wordsTest, context) : null;
  const livePhrasesBreakdown = (!isNonVocab && !examTest && phrasesTest) ? resolveLiveVaultBreakdown(phrasesTest, context) : null;
  const wordsQ = liveWordsBreakdown ? liveWordsBreakdown.wCount : (wordsTest?.total_questions || wordsTest?.payload?.total_questions || (Array.isArray(wordsTest?.questions) ? wordsTest.questions.length : 0));
  const phrasesQ = livePhrasesBreakdown ? livePhrasesBreakdown.pCount : (phrasesTest?.total_questions || phrasesTest?.payload?.total_questions || (Array.isArray(phrasesTest?.questions) ? phrasesTest.questions.length : 0));
  const examQ = liveBreakdown ? liveBreakdown.total : (examTest?.total_questions || examTest?.payload?.total_questions || (Array.isArray(examTest?.questions) ? examTest.questions.length : 0));
  const totalQ = isNonVocab ? (theme.totalQuestions || 20) : (examTest ? examQ : (wordsQ + phrasesQ));

  const enrolledCount = (allowedStudentIds && allowedStudentIds.length) ? allowedStudentIds.length : 0;
  const hasWords = Boolean(wordsTest);
  const hasPhrases = Boolean(phrasesTest);
  const hasExam = Boolean(examTest);
  const readinessPct = batchTotalStudents > 0 ? Math.round((eligibleNormalCount / batchTotalStudents) * 100) : 0;

  // Standar Pacing SSOT (DECISION-063 Khusus Vocabulary Class):
  // Words: 10s spoken / 15s written / 10s selection
  // Phrases: 20s spoken / 10s selection / 20s written
  let autoDur = 45;
  let wCount = 0;
  let pCount = 0;

  let perQuestionPaceStr = '';
  let cardEffWPace = 0;
  let cardEffPPace = 0;
  let cardWCalcMins = 0;
  let cardPCalcMins = 0;
  let cardCalcTotalMins = 0;
  if (isNonVocab) {
    autoDur = theme.duration || examTest?.working_duration_minutes || 40;
    const pqSec = Number(examTest?.per_question_seconds || examTest?.payload?.per_question_seconds || 0);
    const rawPaceSec = pqSec > 0 ? pqSec : Math.round((autoDur * 60) / Math.max(1, totalQ));
    const fmtPacePerQ = (sec, approx) => {
      const prefix = approx ? '~' : '';
      if (sec >= 60) {
        const mins = sec / 60;
        const minsLabel = Number.isInteger(mins) ? `${mins}` : mins.toFixed(1).replace(/\.0$/, '');
        return `${prefix}${minsLabel} ${Number(minsLabel) === 1 ? 'min' : 'mins'} / question`;
      }
      return `${prefix}${sec}s / question`;
    };
    perQuestionPaceStr = fmtPacePerQ(rawPaceSec, pqSec <= 0);
    cardCalcTotalMins = autoDur;
  } else {
    const clsCfg = context?.classTestSettings || {};
    const curModes = examTest?.payload?.test_session?.answering_modes || wordsTest?.payload?.test_session?.answering_modes || {};
    const curMode = examTest?.payload?.test_session?.answering_mode || wordsTest?.payload?.test_session?.answering_mode || '';
    const wordsAns = (curModes.words || curMode || examTest?.payload?.words_answer_type || examTest?.answer_type || clsCfg.wordsExamAnswer || 'written').toLowerCase();
    const phrasesAns = (curModes.phrases || examTest?.payload?.phrases_answer_type || phrasesTest?.answer_type || clsCfg.phrasesExamAnswer || 'multiple_choice').toLowerCase();

    const wPace = Number(examTest?.payload?.words_pace_seconds || clsCfg.wordsExamPace || 0) || ((wordsAns === 'written') ? 15 : 10);
    const pPace = Number(examTest?.payload?.phrases_pace_seconds || clsCfg.phrasesExamPace || 0) || ((phrasesAns === 'selection' || phrasesAns === 'multiple_choice' || phrasesAns === 'recognition') ? 10 : 20);

    if (hasExam) {
      if (liveBreakdown) {
        wCount = liveBreakdown.wCount;
        pCount = liveBreakdown.pCount;
      } else {
        const isUnified = examTest.payload?.is_unified || examTest.payload?.category === 'unified' || examQ === 200;
        if (isUnified && examQ > 0) {
          if (Array.isArray(examTest.payload?.questions) && examTest.payload.questions.length > 0) {
            examTest.payload.questions.forEach(q => {
              if (q.test_section === 'phrases' || q.category === 'phrases') pCount++;
              else wCount++;
            });
          }
          if (wCount === 0 && pCount === 0) {
            if (examQ === 200) {
              wCount = 160;
              pCount = 40;
            } else if (examQ === 50) {
              wCount = 40;
              pCount = 10;
            } else {
              pCount = Math.round(examQ * 0.2);
              wCount = examQ - pCount;
            }
          }
        } else {
          const cat = (examTest.payload?.category || examTest.category || '').toLowerCase();
          if (cat === 'phrases') {
            pCount = examQ;
          } else {
            wCount = examQ;
          }
        }
      }
    } else {
      wCount = wordsQ;
      pCount = phrasesQ;
    }

    const totalSeconds = (wCount * wPace) + (pCount * pPace);
    const primaryExam = examTest || wordsTest || phrasesTest;
    const savedWordsDur = Number(primaryExam?.payload?.words_duration_minutes || primaryExam?.payload?.wordsDurationMinutes || 0);
    const savedPhrasesDur = Number(primaryExam?.payload?.phrases_duration_minutes || primaryExam?.payload?.phrasesDurationMinutes || 0);
    const savedExamDur = (savedWordsDur > 0 && pCount > 0 && savedPhrasesDur > 0)
      ? (savedWordsDur + savedPhrasesDur)
      : Number(primaryExam?.working_duration_minutes || primaryExam?.payload?.working_duration_minutes || 0);
    autoDur = savedExamDur > 0
      ? savedExamDur
      : (totalSeconds > 0 ? Math.max(5, Math.ceil(totalSeconds / 60)) : 45);

    const effWPace = (isRemedialLive && !isNormalLive)
      ? (Number(context?.classTestSettings?.wordsRemedialPace) || 5)
      : wPace;
    const effPPace = (isRemedialLive && !isNormalLive)
      ? (Number(context?.classTestSettings?.phrasesRemedialPace) || 10)
      : pPace;
    cardEffWPace = effWPace;
    cardEffPPace = effPPace;
    cardWCalcMins = wCount > 0 ? Math.max(1, Math.ceil((wCount * effWPace) / 60)) : 0;
    cardPCalcMins = pCount > 0 ? Math.max(1, Math.ceil((pCount * effPPace) / 60)) : 0;
    cardCalcTotalMins = cardWCalcMins + cardPCalcMins;
    perQuestionPaceStr = pCount > 0
      ? `Words: ${effWPace}s/Q, Phrases: ${effPPace}s/Q`
      : `${effWPace}s / question`;
  }

  const rawExamTitleStr = isNonVocab
    ? String(theme.name || '')
    : (hasExam
        ? String(examTest.title || `Theme ${code} Exam`)
        : (hasWords && hasPhrases
            ? 'Words Exam & Phrases Exam'
            : (hasWords ? 'Words Exam' : (hasPhrases ? 'Phrases Exam' : 'Tasks Only'))));
  const examTopicPart = rawExamTitleStr.includes(' - ')
    ? rawExamTitleStr.split(' - ').slice(1).join(' - ').trim()
    : rawExamTitleStr;
  const examTitleStr = escapeHtml(examTopicPart || rawExamTitleStr);

  const questionCountStr = isNonVocab
    ? `${theme.totalQuestions || 20} Questions &bull; ${escapeHtml(theme.moduleName || 'Exam Engine')}`
    : (hasExam
        ? (pCount > 0 ? `Words: ${wCount}, Phrases: ${pCount} &bull; ${examQ} Qs` : `Words: ${wCount}, Phrases: 0 &bull; ${examQ} Qs`)
        : `Words: ${wordsQ}, Phrases: ${phrasesQ}`);

  const listThemes = Array.isArray(themesData) && themesData.length > 0 ? themesData : (context?.themesData || []);
  const resolvedIdx = listThemes.indexOf(theme) >= 0 ? listThemes.indexOf(theme) : cardIdx;
  const activeKey = getExamItemKey(theme, resolvedIdx);
  const normalEnrolled = normalAllowedStudentIds.length;
  const remedialEnrolled = remedialAllowedStudentIds.length;

  // Top Group: Canonical 40px .title-area (100% identical to Wizards, Windows & Popups per §1.5.1)
  const topBlock = `
    <div style="display: flex; flex-direction: column;">
      <!-- Line 1: Canonical 40px Title Area (Zero Pill, 16px Inter 800 ALL CAPS, Left-Aligned + Icon) -->
      <div class="title-area title-area-board" style="border-radius: 10px 10px 0 0 !important; padding: 0 10px !important;">
        <div class="title-left-group" style="min-width: 0; flex: 1;">
          <div class="title-icon-box">${getSvgIcon('zap', 16)}</div>
          <h3 class="title-text" style="margin: 0; white-space: nowrap; overflow: hidden; " title="Exam ${resolvedIdx + 1} - ${isNonVocab ? escapeHtml(name) : `${code} - ${escapeHtml(name)}`}">
            EXAM ${resolvedIdx + 1} - ${escapeHtml(name)}
          </h3>
        </div>
      </div>

      <!-- Card Body Top: Exam Subtitle + Metadata Box (10px Perimeter) -->
      <div style="padding: 10px 10px 0 10px; display: flex; flex-direction: column; gap: 6px;">
        <!-- Line 2: Associated Exam Title + Readiness/Live Status -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); line-height: 1.3;">
          <span style="white-space: nowrap; overflow: hidden; min-width: 0;">
            ${isLive ? `${examTitleStr} &bull; ${escapeHtml(liveBatchName || '')} (${enrolledCount})` : examTitleStr}
          </span>
          <span style="flex-shrink: 0; font-weight:var(--fw-strong); font-variant-numeric: tabular-nums; color: ${isLive ? (isRemedialLive && !isNormalLive ? 'var(--grade-c, #facc15)' : 'var(--grade-a, #22c55e)') : 'var(--admin-text-main, #cbd5e1)'};">
            ${isNormalLive && isRemedialLive
              ? `<span data-card-remaining-badge="${code}" data-card-autoclose="${escapeHtml(normalAutoCloseAt || '')}" data-card-prefix="LIVE" data-card-exam-key="${escapeHtml(examKey)}" data-card-slot-mode="normal">LIVE ${normalRemainingMinutes}m</span> &bull; <span data-card-remaining-badge="${code}-REM" data-card-autoclose="${escapeHtml(remedialAutoCloseAt || '')}" data-card-prefix="REM" data-card-exam-key="${escapeHtml(examKey)}" data-card-slot-mode="remedial" style="color:var(--grade-c, #facc15);">REM ${remedialRemainingMinutes}m</span>`
              : (isNormalLive
                  ? `<span data-card-remaining-badge="${code}" data-card-autoclose="${escapeHtml(normalAutoCloseAt || '')}" data-card-prefix="LIVE" data-card-exam-key="${escapeHtml(examKey)}" data-card-slot-mode="normal">LIVE ${normalRemainingMinutes}m</span>`
                  : (isRemedialLive
                      ? `<span data-card-remaining-badge="${code}-REM" data-card-autoclose="${escapeHtml(remedialAutoCloseAt || '')}" data-card-prefix="REM" data-card-exam-key="${escapeHtml(examKey)}" data-card-slot-mode="remedial">REM ${remedialRemainingMinutes}m</span>`
                      : `${eligibleNormalCount}/${batchTotalStudents} Ready (${readinessPct}%)`))}
          </span>
        </div>

        <!-- Line 3: Standard 12px Metadata Box (Shared SSOT renderer: js/components/exam-card.js) -->
        <div style="background: var(--admin-surface-subtle, rgba(0, 0, 0, 0.35)); border: 1px solid var(--admin-border-subtle, rgba(255, 255, 255, 0.06)); border-radius: 10px; padding: 6px 10px; display: flex; flex-direction: column; gap: 4px; line-height: 1.4;">
          ${renderExamCardMetaRows([
            { label: 'Question Count:', valueHtml: String(isNonVocab ? questionCountStr : (hasExam ? examQ : (wCount + pCount))) },
            ...(!isNonVocab ? [
              { label: 'Words:', valueHtml: `${cardEffWPace}s/Q &times; ${wCount} = ${formatExamDuration(cardWCalcMins)}` },
              { label: 'Phrases:', valueHtml: pCount > 0 ? `${cardEffPPace}s/Q &times; ${pCount} = ${formatExamDuration(cardPCalcMins)}` : '—' }
            ] : [
              { label: 'Time / Question:', valueHtml: String(perQuestionPaceStr) }
            ]),
            { label: 'Exam Duration:', valueHtml: formatExamDuration(isLive ? (theme.activeAllocatedMinutes || autoDur) : autoDur) },
            { label: 'Schedule:', valueHtml: isLive ? `${formatExamClockHm(theme.activeUnlockedAt)} – ${formatExamClockHm(theme.activeAutoCloseAt || normalAutoCloseAt || remedialAutoCloseAt)}` : '—' },
            {
              label: 'Remaining Time:',
              valueHtml: isLive ? formatExamDuration(remainingMinutes) : '—',
              valueAttrs: isLive ? `data-card-remaining-value="${code}" data-card-autoclose="${escapeHtml(normalAutoCloseAt || remedialAutoCloseAt || '')}"` : '',
              valueStyle: `color: ${isLive ? (remainingMinutes <= 5 ? 'var(--grade-e, #ef4444)' : (isRemedial ? 'var(--grade-c, #facc15)' : 'var(--grade-a, #22c55e)')) : 'var(--admin-text-muted, #94a3b8)'};`
            }
          ], { variant: 'admin' })}
        </div>
      </div>
    </div>
  `;

  // Row 2: Primary Action Row (Hidden when LIVE — live status & actions are in the table below)
  let row2Content = '';
  const halfBtnStyle = 'flex: 1 1 0 !important; width: auto !important; min-width: 0 !important; white-space: nowrap; overflow: hidden; ';
  if (!isLive) {
    row2Content = `
      <div class="card-block-row-buttons" style="display:flex; gap:10px;">
        <button type="button" class="btn btn-wireframe-normal btn-theme-open-session" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mode="normal" style="${halfBtnStyle}" title="Open Normal Session (Full Score) - ${eligibleNormalCount} Eligible">
          NORMAL (${eligibleNormalCount})
        </button>
        <button type="button" class="btn btn-wireframe-remidi ${eligibleRemedialCount === 0 ? 'btn-dimmed' : ''} btn-theme-open-session" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mode="remedial" style="${halfBtnStyle}" title="Open Remedial Session (Max 60%) - ${eligibleRemedialCount} Eligible" ${eligibleRemedialCount === 0 ? 'disabled' : ''}>
          REMEDIAL (${eligibleRemedialCount})
        </button>
      </div>
    `;
  }

  // Row 3: Secondary Action / Standby Box
  let row3Content = '';
  if (isLive) {
    const curWordsMode = theme.examTest?.payload?.test_session?.answering_modes?.words ||
                         theme.wordsTest?.payload?.test_session?.answering_modes?.words ||
                         theme.examTest?.payload?.test_session?.answering_mode || 'written';
    const curPhrasesMode = theme.examTest?.payload?.test_session?.answering_modes?.phrases ||
                           theme.phrasesTest?.payload?.test_session?.answering_modes?.phrases ||
                           'multiple_choice';

    row3Content = `
      <div class="card-block-row-buttons" style="position:relative; display:flex; gap:6px;">
        <button type="button" class="btn btn-wireframe-late btn-theme-add-late" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" style="padding:4px 6px;" title="Add Late Arrival Students">
          +LATE
        </button>

        <!-- Edit Time Popover -->
        <div style="position:relative; flex:1; height:100%; display:flex;">
          <button type="button" class="btn btn-wireframe-edit-time btn-card-add-time" data-theme="${code}" style="padding:4px 6px;" title="Edit Exam Time (+ / -)">
            TIME
          </button>
          <div id="card-add-time-menu-${code}" class="card-add-time-menu" style="display:none; position:absolute; left:50%; transform:translateX(-50%); bottom:calc(100% + 8px); background:var(--dark-anchor); border:2px solid var(--grade-c); border-radius:10px; box-shadow:0 16px 36px rgba(0,0,0,0.92), 0 0 14px rgba(var(--grade-c-rgb), 0.18); z-index:99999; width:220px; padding:8px; flex-direction:column; gap:6px;">
            <div style="background:var(--grade-c); color:#ffffff; font-weight:var(--fw-strong); font-size: 12px; padding:5px 8px; border-radius:10px; text-transform:uppercase; letter-spacing:0.04em; display:flex; align-items:center; justify-content:space-between;">
              <span>EDIT TIME &bull; THEME ${code}</span>
              <span style="font-size: 12px; background:rgba(0,0,0,0.25); color:#ffffff; padding:1px 5px; border-radius:3px; font-weight:var(--fw-strong);">SESSION</span>
            </div>

            <!-- Add Time (+) -->
            <div>
              <div style="font-size: 12px; font-weight:var(--fw-strong); color:var(--grade-a, #22c55e); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px; display:flex; align-items:center; gap:4px;">
                ADD TIME (+)
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px;">
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="5" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">+5m</button>
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="10" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">+10m</button>
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="15" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">+15m</button>
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="30" style="background:rgba(var(--grade-a-rgb), 0.08); border:1px solid rgba(var(--grade-a-rgb), 0.4); color:var(--grade-a, #22c55e); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">+30m</button>
              </div>
            </div>

            <!-- Reduce Time (-) -->
            <div>
              <div style="font-size: 12px; font-weight:var(--fw-strong); color:var(--grade-e, #ef4444); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px; display:flex; align-items:center; gap:4px;">
                REDUCE TIME (-)
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px;">
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="-5" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">-5m</button>
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="-10" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">-10m</button>
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="-15" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">-15m</button>
                <button type="button" class="btn-card-add-time-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-mins="-30" style="background:rgba(var(--grade-e-rgb), 0.08); border:1px solid rgba(var(--grade-e-rgb), 0.4); color:var(--grade-e, #ef4444); padding:5px 6px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer;">-30m</button>
              </div>
            </div>

            <button type="button" class="btn-card-add-time-custom" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" style="width:100%; text-align:center; background:rgba(var(--grade-c-rgb), 0.07); border:1px dashed rgba(var(--grade-c-rgb), 0.5); color:var(--grade-c); padding:6px 8px; border-radius:10px; font-size: 12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px; margin-top:2px;">
              Custom Minutes (+ / -)...
            </button>
          </div>
        </div>

        <!-- Live Modality Switch Popover -->
        <div style="position:relative; flex:1; height:100%; display:flex;">
          <button type="button" class="btn btn-wireframe-edit-mode btn-card-edit-mode" data-theme="${code}" style="padding:4px 6px;" title="Live Modality Switch (Written / Selection / Spoken)">
            MODE
          </button>
          <div id="card-edit-mode-menu-${code}" class="card-edit-mode-menu" style="display:none; position:absolute; left:50%; transform:translateX(-50%); bottom:calc(100% + 8px); background:var(--admin-bg-card, #111111); border:2px solid var(--quad-c); border-radius:10px; box-shadow:0 16px 36px rgba(0,0,0,0.92), 0 0 14px rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25); z-index:99999; width:230px; padding:8px; flex-direction:column; gap:6px;">
            <div style="background:var(--quad-c); color:#ffffff; font-weight:var(--fw-strong); font-size:12px; padding:5px 8px; border-radius:10px; text-transform:uppercase; letter-spacing:0.04em; display:flex; align-items:center; justify-content:space-between;">
              <span>LIVE MODALITY &bull; THEME ${code}</span>
              <span style="font-size:12px; background:rgba(0,0,0,0.25); color:#ffffff; padding:1px 5px; border-radius:3px; font-weight:var(--fw-strong);">AUTO NEXT</span>
            </div>

            <!-- Words Module Selection -->
            <div>
              <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:3px; display:flex; justify-content:space-between;">
                <span>Words Module</span>
                <span id="label-live-words-${code}" style="color:#cccccc; font-weight:var(--fw-strong);">${curWordsMode}</span>
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:3px;">
                <button type="button" class="btn-live-mode-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-section="words" data-mode="written" style="background:${curWordsMode === 'written' ? 'var(--quad-c)' : 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.1)'}; color:${curWordsMode === 'written' ? '#ffffff' : '#cbd5e1'}; border:1px solid var(--quad-c); padding:4px 2px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Written</button>
                <button type="button" class="btn-live-mode-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-section="words" data-mode="multiple_choice" style="background:${curWordsMode === 'multiple_choice' ? 'var(--quad-c)' : 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.1)'}; color:${curWordsMode === 'multiple_choice' ? '#ffffff' : '#cbd5e1'}; border:1px solid var(--quad-c); padding:4px 2px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Select</button>
                <button type="button" class="btn-live-mode-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-section="words" data-mode="spoken" style="background:${curWordsMode === 'spoken' ? 'var(--quad-c)' : 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.1)'}; color:${curWordsMode === 'spoken' ? '#ffffff' : '#cbd5e1'}; border:1px solid var(--quad-c); padding:4px 2px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Spoken</button>
              </div>
            </div>

            <!-- Phrases Module Selection -->
            <div>
              <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-d); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:3px; display:flex; justify-content:space-between;">
                <span>Phrases Module</span>
                <span id="label-live-phrases-${code}" style="color:#cccccc; font-weight:var(--fw-strong);">${curPhrasesMode}</span>
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:3px;">
                <button type="button" class="btn-live-mode-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-section="phrases" data-mode="written" style="background:${curPhrasesMode === 'written' ? 'var(--quad-d)' : 'rgba(192, 132, 252, 0.1)'}; color:${curPhrasesMode === 'written' ? '#ffffff' : '#cbd5e1'}; border:1px solid var(--quad-d); padding:4px 2px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Written</button>
                <button type="button" class="btn-live-mode-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-section="phrases" data-mode="multiple_choice" style="background:${curPhrasesMode === 'multiple_choice' ? 'var(--quad-d)' : 'rgba(192, 132, 252, 0.1)'}; color:${curPhrasesMode === 'multiple_choice' ? '#ffffff' : '#cbd5e1'}; border:1px solid var(--quad-d); padding:4px 2px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Select</button>
                <button type="button" class="btn-live-mode-opt" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" data-section="phrases" data-mode="spoken" style="background:${curPhrasesMode === 'spoken' ? 'var(--quad-d)' : 'rgba(192, 132, 252, 0.1)'}; color:${curPhrasesMode === 'spoken' ? '#ffffff' : '#cbd5e1'}; border:1px solid var(--quad-d); padding:4px 2px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Spoken</button>
              </div>
            </div>

            <div style="font-size:12px; color:var(--admin-text-muted, #94a3b8); text-align:center; margin-top:2px; line-height:1.2;">
              Updates instantly on student's next question
            </div>
          </div>
        </div>

        <!-- Close Session -->
        <button type="button" class="btn btn-wireframe-close btn-theme-close-session" data-theme="${code}" data-exam-key="${escapeHtml(examKey)}" style="padding:4px 6px;" title="Close Active Exam Session">
          CLOSE
        </button>
      </div>
    `;
  } else {
    row3Content = '';
  }

  const unifiedRosterHtml = opts?.unifiedRosterHtml || '';
  const cardActionRows = [row2Content, row3Content].filter(Boolean).join('');

  if (unifiedRosterHtml) {
    // Split topBlock right after the 40px title-area so header stays pinned while body swaps into wizard
    const bodyMarker = '<!-- Card Body Top: Exam Subtitle + Metadata Box (10px Perimeter) -->';
    const markerIdx = topBlock.indexOf(bodyMarker);
    const headerPart = markerIdx >= 0
      ? topBlock.slice(0, markerIdx)
      : '';
    // Strip the single trailing </div> that originally closed topBlock's outer flex wrapper
    const metaBodyPart = markerIdx >= 0
      ? topBlock.slice(markerIdx).replace(/<\/div>\s*$/, '')
      : topBlock;
    return `
      <div class="theme-test-card-frame exam-unified-card" style="flex: 1 1 0 !important; min-height: 0 !important; height: 100% !important; padding:0 !important; box-sizing:border-box !important; border:1px solid var(--admin-border-subtle, rgba(255,255,255,0.1)) !important; background:var(--admin-surface-card, #ffffff) !important; border-radius:10px !important; display:flex !important; flex-direction:column !important; overflow:hidden !important;">
        ${headerPart}${markerIdx >= 0 ? '</div>' : ''}
        <div class="exam-unified-body">
          <div class="exam-unified-meta-wrap">${metaBodyPart}</div>
          <div class="exam-unified-roster-slot">${unifiedRosterHtml}</div>
        </div>
        ${cardActionRows ? `<div class="exam-unified-footer">${cardActionRows}</div>` : ''}
      </div>
    `;
  }

  return `
    <div class="theme-test-card-frame" style="flex-shrink:0 !important; padding:0 !important; box-sizing:border-box !important; border:1px solid var(--admin-border-subtle, rgba(255,255,255,0.1)) !important; background:var(--admin-bg-card, #111111) !important; border-radius:10px !important; display:flex !important; flex-direction:column !important; justify-content:space-between !important; overflow:visible !important;">
      <div class="theme-test-card-inner" style="display:flex !important; flex-direction:column !important; justify-content:space-between !important; background:transparent !important; border:none !important; padding:0 !important; gap:10px !important; overflow:visible !important;">
        ${topBlock}
        ${cardActionRows ? `<div style="padding:0 10px 10px 10px; display:flex; flex-direction:column; gap:10px;">${cardActionRows}</div>` : ''}
      </div>
    </div>
  `;
}

function activateInlineColumnWizard(colEl, container, theme, mode, context, themesData = []) {
  const cardEl = colEl?.querySelector('.exam-unified-card') || colEl;
  const bodyEl = cardEl?.querySelector('.exam-unified-body') || colEl?.querySelector('.exam-col-bottom-panel');
  const footerEl = cardEl?.querySelector('.exam-unified-footer');
  if (!bodyEl || !theme) return;

  const isRemedial = mode === 'remedial';
  const targetBatchId = context?.activeBatchId || context?.selectedBatchId || context?.activeBatchStudents?.[0]?.batch_id || _selectedBatchId || '';
  const defaultDuration = Math.max(
    10,
    Math.round(Number(theme.defaultDuration || theme.examTest?.working_duration_minutes || theme.examTest?.duration_minutes || theme.examTest?.payload?.duration_minutes || (isRemedial ? 1440 : 120)))
  );

  // Snapshot original standby body + footer once so CLOSE restores identically
  if (bodyEl.dataset.standbyBodyHtml == null) {
    bodyEl.dataset.standbyBodyHtml = bodyEl.innerHTML;
  }
  if (footerEl && footerEl.dataset.standbyFooterHtml == null) {
    footerEl.dataset.standbyFooterHtml = footerEl.innerHTML;
  }

  function exitInlineColumnWizard() {
    bodyEl.removeAttribute('data-wizard-mode');
    if (bodyEl.dataset.standbyBodyHtml != null) {
      bodyEl.innerHTML = bodyEl.dataset.standbyBodyHtml;
      delete bodyEl.dataset.standbyBodyHtml;
    }
    if (footerEl && footerEl.dataset.standbyFooterHtml != null) {
      footerEl.innerHTML = footerEl.dataset.standbyFooterHtml;
      delete footerEl.dataset.standbyFooterHtml;
      footerEl.classList.remove('is-wiz-footer');
    }
    bindThemeCardEvents(cardEl, container, themesData, context);
  }

  bodyEl.setAttribute('data-wizard-mode', mode);

  const evals = isRemedial ? (theme.remedialEvals || []) : (theme.normalEvals || []);
  let tutorOverrideActive = false;
  let sortAsc = true;
  let searchQuery = '';
  const checkedStudentIds = new Set(evals.filter(e => e.isEligible && e.student?.id).map(e => e.student.id));

  const isStorytellingExam = Boolean(
    theme.isNonVocab && (
      String(context?.className || '').toLowerCase().includes('storytelling') ||
      String(theme.examTest?.answer_type || theme.examTest?.payload?.answer_type || '').toLowerCase() === 'dialogue'
    )
  );
  const currentStoryMode = String(theme.examTest?.answer_type || theme.examTest?.payload?.answer_type || 'dialogue').toLowerCase() === 'monologue' ? 'monologue' : 'dialogue';

  bodyEl.innerHTML = `
    <div class="inline-wiz-shell${isRemedial ? ' is-remedial' : ''}">
      <div class="inline-wiz-controls">
        <div class="inline-wiz-ctrl-row">
          <span class="inline-wiz-mode-tag">${isRemedial ? 'REMEDIAL' : 'NORMAL'}</span>
          <label class="inline-wiz-dur-wrap">
            <span class="inline-wiz-label">DURATION:</span>
            <input type="number" class="inline-wiz-dur-input" min="5" max="1440" value="${defaultDuration}" />
          </label>
          <label class="inline-wiz-override-wrap" title="Allow selecting students who have not completed prerequisites">
            <input type="checkbox" class="inline-wiz-override-cb" />
            <span>OVERRIDE</span>
          </label>
        </div>
        ${isStorytellingExam ? `
        <div class="inline-wiz-ctrl-row">
          <span class="inline-wiz-label">MODE:</span>
          <select class="inline-wiz-dur-input inline-wiz-exam-mode" style="flex:1 1 0; width:auto; text-align:left;">
            <option value="dialogue"${currentStoryMode === 'dialogue' ? ' selected' : ''}>DIALOGUE (Pair / Trio)</option>
            <option value="monologue"${currentStoryMode === 'monologue' ? ' selected' : ''}>MONOLOGUE (Solo 11 Topics)</option>
          </select>
        </div>` : ''}
        <div class="inline-wiz-ctrl-row">
          <input type="text" class="inline-wiz-search" placeholder="Search student..." />
          <button type="button" class="inline-wiz-ctrl-btn inline-wiz-sort" title="Sort Name A–Z / Z–A">A → Z</button>
          <button type="button" class="inline-wiz-ctrl-btn inline-wiz-all">All</button>
          <button type="button" class="inline-wiz-ctrl-btn inline-wiz-none">None</button>
        </div>
      </div>
      <div class="table-wrap inline-wiz-table-wrap">
        <table class="table admin-standard-table inline-wiz-table">
          <thead>
            <tr>
              <th class="inline-wiz-col-sel">SEL</th>
              <th class="inline-wiz-col-name">NAME</th>
              <th class="inline-wiz-col-status">STATUS</th>
            </tr>
          </thead>
          <tbody class="inline-wiz-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  if (footerEl) {
    footerEl.classList.add('is-wiz-footer');
    footerEl.innerHTML = `
      <div class="inline-wiz-footer-inner">
        <button type="button" class="inline-wiz-btn inline-wiz-btn--close">CLOSE</button>
        <span class="inline-wiz-count">0 selected</span>
        <button type="button" class="inline-wiz-btn inline-wiz-btn--start">START</button>
      </div>
    `;
  }

  const tbody = bodyEl.querySelector('.inline-wiz-tbody');
  const countEl = (footerEl || bodyEl).querySelector('.inline-wiz-count');
  const startBtn = (footerEl || bodyEl).querySelector('.inline-wiz-btn--start');
  const closeBtn = (footerEl || bodyEl).querySelector('.inline-wiz-btn--close');
  const durInput = bodyEl.querySelector('.inline-wiz-dur-input');
  const overrideCb = bodyEl.querySelector('.inline-wiz-override-cb');
  const searchInput = bodyEl.querySelector('.inline-wiz-search');
  const sortBtn = bodyEl.querySelector('.inline-wiz-sort');

  const isRowSelectable = (ev) => {
    if (!ev?.student?.id) return false;
    if (tutorOverrideActive) return true;
    return Boolean(ev.isEligible);
  };

  const syncFooter = () => {
    const cnt = checkedStudentIds.size;
    if (countEl) countEl.textContent = `${cnt} selected`;
    if (startBtn) {
      startBtn.disabled = cnt === 0;
      startBtn.textContent = cnt > 0 ? `START (${cnt})` : 'START';
    }
  };

  const getStatusRank = (ev) => {
    if (ev.isEligible) return 0;
    if (ev.statusType === 'amber' || ev.statusType === 'warning') return 1;
    if (!ev.prereqMet || ev.statusType === 'danger') return 2;
    return 3;
  };

  const renderRows = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = evals
      .filter(ev => !q || String(ev.student?.name || '').toLowerCase().includes(q))
      .sort((a, b) => {
        const ra = getStatusRank(a);
        const rb = getStatusRank(b);
        if (ra !== rb) return ra - rb;
        const cmp = String(a.student?.name || '').localeCompare(String(b.student?.name || ''), undefined, { sensitivity: 'base' });
        return sortAsc ? cmp : -cmp;
      });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="3" class="inline-wiz-empty">No matching students</td></tr>`;
      syncFooter();
      return;
    }

    tbody.innerHTML = filtered.map(ev => {
      const sid = ev.student?.id || '';
      const selectable = isRowSelectable(ev);
      const checked = selectable && checkedStudentIds.has(sid);
      const fullStatusLabel = String(ev.statusLabel || '');
      const taskMatch = fullStatusLabel.match(/Incomplete Tasks\s*\((\d+\s*\/\s*\d+)\)/i);
      const displayStatus = taskMatch
        ? `Tasks ${taskMatch[1].replace(/\s+/g, '')}`
        : fullStatusLabel.replace(/\s*•\s*Remedial Ineligible/i, '').replace(/\s*\(Take Normal First\)/i, '');
      const stCls = (ev.statusType === 'danger' || !ev.prereqMet || /Incomplete|Not Ready/i.test(fullStatusLabel))
        ? 'is-danger'
        : (ev.statusType === 'amber' || ev.statusType === 'warning')
          ? 'is-remedial'
          : ev.statusType === 'success'
            ? 'is-passed'
            : 'is-neutral';
      const stColorStyle = stCls === 'is-danger'
        ? ' style="color:var(--grade-e, #ef4444) !important;"'
        : stCls === 'is-remedial'
          ? ' style="color:var(--grade-c, #b58900) !important;"'
          : stCls === 'is-passed'
            ? ' style="color:var(--grade-a, #0369a1) !important;"'
            : '';
      const displayName = typeof window.renderSmartStudentName === 'function'
        ? window.renderSmartStudentName(ev.student.name, { nickname: ev.student.nickname || '', studentId: sid })
        : escapeHtml(ev.student.name);
      return `
        <tr class="inline-wiz-row${checked ? ' is-selected' : ''}${selectable ? '' : ' is-locked'}" data-student-id="${escapeHtml(sid)}" title="${escapeHtml(ev.student?.name || '')} — ${escapeHtml(ev.reason || fullStatusLabel)}">
          <td class="inline-wiz-cell-sel">
            <input type="checkbox" class="inline-wiz-cb" value="${escapeHtml(sid)}" ${checked ? 'checked' : ''} ${selectable ? '' : 'disabled'} />
          </td>
          <td class="inline-wiz-cell-name">${displayName}</td>
          <td class="inline-wiz-cell-status ${stCls}"${stColorStyle}>${escapeHtml(displayStatus)}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.inline-wiz-row').forEach(row => {
      row.addEventListener('click', (ev) => {
        const cb = row.querySelector('.inline-wiz-cb');
        if (!cb || cb.disabled) return;
        const sid = cb.value;
        if (ev.target !== cb) cb.checked = !cb.checked;
        if (cb.checked) checkedStudentIds.add(sid);
        else checkedStudentIds.delete(sid);
        row.classList.toggle('is-selected', cb.checked);
        syncFooter();
      });
    });

    syncFooter();
  };

  overrideCb?.addEventListener('change', () => {
    tutorOverrideActive = Boolean(overrideCb.checked);
    if (!tutorOverrideActive) {
      evals.forEach(ev => {
        if (!ev.isEligible && ev.student?.id) checkedStudentIds.delete(ev.student.id);
      });
    }
    renderRows();
  });

  searchInput?.addEventListener('input', (e) => {
    searchQuery = String(e.target.value || '');
    renderRows();
  });

  sortBtn?.addEventListener('click', () => {
    sortAsc = !sortAsc;
    sortBtn.textContent = sortAsc ? 'A → Z' : 'Z → A';
    renderRows();
  });

  bodyEl.querySelector('.inline-wiz-all')?.addEventListener('click', () => {
    const q = searchQuery.trim().toLowerCase();
    evals.forEach(ev => {
      if (q && !String(ev.student?.name || '').toLowerCase().includes(q)) return;
      if (isRowSelectable(ev)) checkedStudentIds.add(ev.student.id);
    });
    renderRows();
  });

  bodyEl.querySelector('.inline-wiz-none')?.addEventListener('click', () => {
    checkedStudentIds.clear();
    renderRows();
  });

  closeBtn?.addEventListener('click', exitInlineColumnWizard);

  startBtn?.addEventListener('click', async () => {
    const allowedStudentIds = Array.from(checkedStudentIds);
    if (allowedStudentIds.length === 0) {
      showToast('Please select at least 1 student to start.', 'warning');
      return;
    }
    if (!targetBatchId) {
      showToast('Target batch not found for this class.', 'error');
      return;
    }
    const duration = Math.max(5, parseInt(durInput?.value, 10) || defaultDuration);
    const examModeSel = bodyEl.querySelector('.inline-wiz-exam-mode');
    const clsCfg = context?.classTestSettings || {};
    const normalizeModeVal = (v, fallback) => {
      const norm = String(v || '').toLowerCase();
      if (norm === 'selection' || norm === 'recognition') return 'multiple_choice';
      if (['multiple_choice', 'spoken', 'written'].includes(norm)) return norm;
      return fallback;
    };
    const isStrictCecRemedial = isRemedial && isCecVocabularyTest(theme.examTest || theme.wordsTest || theme.phrasesTest);
    const existingSessModes = theme.examTest?.payload?.test_session?.answering_modes ||
      theme.wordsTest?.payload?.test_session?.answering_modes ||
      theme.phrasesTest?.payload?.test_session?.answering_modes;
    const existingSessMode = theme.examTest?.payload?.test_session?.answering_mode ||
      theme.wordsTest?.payload?.test_session?.answering_mode;
    const existingRemModes = theme.examTest?.payload?.remedial_session?.answering_modes ||
      theme.wordsTest?.payload?.remedial_session?.answering_modes;
    const existingRemMode = theme.examTest?.payload?.remedial_session?.answering_mode ||
      theme.wordsTest?.payload?.remedial_session?.answering_mode;
    const selectedWordsMode = isStrictCecRemedial
      ? normalizeModeVal(existingRemModes?.words || existingRemMode || clsCfg.wordsRemedialAnswer, 'spoken')
      : normalizeModeVal(existingSessModes?.words || existingSessMode || theme.examTest?.payload?.words_answer_type || theme.examTest?.answer_type || clsCfg.wordsExamAnswer, 'written');
    const selectedPhrasesMode = isStrictCecRemedial
      ? normalizeModeVal(existingRemModes?.phrases || existingRemMode || clsCfg.phrasesRemedialAnswer, 'spoken')
      : normalizeModeVal(existingSessModes?.phrases || theme.examTest?.payload?.phrases_answer_type || clsCfg.phrasesExamAnswer, 'multiple_choice');

    showLoading();
    try {
      const promises = [];
      if (theme.examTest) {
        const resolvedNonVocabMode =
          examModeSel?.value ||
          theme.examTest.answer_type ||
          theme.examTest.payload?.answer_type ||
          theme.examTest.payload?.module_key ||
          theme.examTest.payload?.answering_mode ||
          'description';
        promises.push(openTestSession({
          testId: theme.examTest.id,
          batchId: targetBatchId,
          allocatedMinutes: duration,
          allowedStudentIds,
          isRemedial,
          sessionStatus: isRemedial ? 'REMEDIAL' : 'UNLOCKED',
          strictRemedial: Boolean(isRemedial),
          remedialStudentIds: isRemedial ? allowedStudentIds : [],
          tutorOverride: Boolean(tutorOverrideActive),
          overrideStudentIds: tutorOverrideActive ? allowedStudentIds : [],
          answeringMode: theme.isNonVocab ? resolvedNonVocabMode : selectedWordsMode,
          answeringModes: theme.isNonVocab
            ? null
            : { words: selectedWordsMode, phrases: selectedPhrasesMode }
        }));
      }
      if (theme.wordsTest && (!theme.examTest || theme.wordsTest.id !== theme.examTest.id)) {
        promises.push(openTestSession({
          testId: theme.wordsTest.id,
          batchId: targetBatchId,
          allocatedMinutes: duration,
          allowedStudentIds,
          isRemedial,
          sessionStatus: isRemedial ? 'REMEDIAL' : 'UNLOCKED',
          strictRemedial: Boolean(isRemedial),
          remedialStudentIds: isRemedial ? allowedStudentIds : [],
          tutorOverride: Boolean(tutorOverrideActive),
          overrideStudentIds: tutorOverrideActive ? allowedStudentIds : [],
          answeringMode: selectedWordsMode,
          answeringModes: { words: selectedWordsMode, phrases: selectedPhrasesMode }
        }));
      }
      if (theme.phrasesTest && (!theme.examTest || theme.phrasesTest.id !== theme.examTest.id)) {
        promises.push(openTestSession({
          testId: theme.phrasesTest.id,
          batchId: targetBatchId,
          allocatedMinutes: duration,
          allowedStudentIds,
          isRemedial,
          sessionStatus: isRemedial ? 'REMEDIAL' : 'UNLOCKED',
          strictRemedial: Boolean(isRemedial),
          remedialStudentIds: isRemedial ? allowedStudentIds : [],
          tutorOverride: Boolean(tutorOverrideActive),
          overrideStudentIds: tutorOverrideActive ? allowedStudentIds : [],
          answeringMode: selectedPhrasesMode,
          answeringModes: { words: selectedWordsMode, phrases: selectedPhrasesMode }
        }));
      }

      if (promises.length === 0) {
        throw new Error(`No test modules found for ${theme.name || theme.code}.`);
      }

      await Promise.all(promises);
      const targetTitle = theme.isNonVocab ? theme.name : `Theme ${theme.code}`;
      showToast(`Test session "${targetTitle}" (${mode.toUpperCase()}) opened for ${allowedStudentIds.length} students (${duration} mins)!`, 'success');
      exitInlineColumnWizard();
      invalidateClassHubCache(context);
      if (window.renderClassHub) {
        await window.renderClassHub(document.getElementById('admin-content-area'));
      }
    } catch (err) {
      console.error('Error unlocking inline session:', err);
      showToast('Failed to open test session: ' + (err?.message || err), 'error');
    } finally {
      hideLoading();
    }
  });

  renderRows();
}

function bindThemeCardEvents(cardRoot, container, themesData, context) {
  if (!cardRoot) return;

  // 1. Exam Selector Dropdown (Instant Zero-Egress Card + Table Sync)
  const cardExamSelect = cardRoot.querySelector('#card-exam-selector');
  if (cardExamSelect) {
    cardExamSelect.addEventListener('change', (e) => {
      const newKey = e.target.value;
      const newIdx = themesData.findIndex((t, idx) => getExamItemKey(t, idx) === newKey);
      if (newIdx < 0) return;
      const nextTheme = themesData[newIdx];
      _selectedExamKey = newKey;
      _selectedMatrixTheme = nextTheme.code;
      if (context?.classId) {
        try {
          localStorage.setItem(`topscore_card_exam_sel_${context.classId}`, newKey);
        } catch (_) {}
      }
      cardRoot.innerHTML = renderThemeCard(nextTheme, context, themesData);
      bindThemeCardEvents(cardRoot, container, themesData, context);
      const eligContainer = container?.querySelector('#exam-eligible-students-container');
      if (eligContainer && context?.activeBatchStudents) {
        eligContainer.innerHTML = renderExamEligibleStudentsTable(nextTheme, context.activeBatchStudents, themesData, context);
      }
      if (typeof context?.updateBottomInfobarForTheme === 'function') {
        context.updateBottomInfobarForTheme(nextTheme);
      }
    });
  }

  // 2. Open Session Triggers — Transform bottom panel directly into inline wizard (no modal popup)
  cardRoot.querySelectorAll('.btn-theme-open-session').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const mode = e.currentTarget.getAttribute('data-mode') || 'normal';
      const theme = findThemeByEventTarget(e.currentTarget, themesData);
      if (!theme) return;

      const colEl = e.currentTarget.closest('.exam-session-column');
      if (colEl && (colEl.querySelector('.exam-unified-body') || colEl.querySelector('.exam-col-bottom-panel'))) {
        activateInlineColumnWizard(colEl, container, theme, mode, context, themesData);
      } else {
        openThemeSessionModal(container, theme, mode, context, themesData);
      }
    });
  });

  // 3. Add Late Student Triggers
  cardRoot.querySelectorAll('.btn-theme-add-late').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const theme = findThemeByEventTarget(e.currentTarget, themesData);
      if (!theme) return;

      openThemeLateModal(container, theme, context);
    });
  });

  // 3b. Inline Expel Triggers (directly in the per-exam student table below each card)
  cardRoot.querySelectorAll('.btn-inline-expel-student').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const studentId = e.currentTarget.getAttribute('data-student-id');
      const studentName = e.currentTarget.getAttribute('data-student-name') || 'Student';
      const theme = findThemeByEventTarget(e.currentTarget, themesData);
      if (!theme || !studentId) return;
      openKickConfirmationModal(container, studentId, studentName, theme, async () => {
        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          window.renderClassHub(document.getElementById('admin-content-area'));
        }
      });
    });
  });

  // 3b-inline. Inline ±Time & Reopen Triggers (directly in the per-exam student table)
  cardRoot.querySelectorAll('.btn-inline-add-time').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const attemptId = e.currentTarget.getAttribute('data-attempt-id');
      const studentName = e.currentTarget.getAttribute('data-student-name') || 'Student';
      if (!attemptId) return;

      const input = await window.showAdminPrompt({
        title: 'ADJUST STUDENT TIME',
        message: `Adjust remaining time for ${studentName}:\n• Enter a positive number to extend (e.g. 10 or +10)\n• Enter a negative number to reduce (e.g. -5)\nAllowed range: -180 to +180 minutes (cannot be 0).`,
        defaultValue: '10',
        confirmText: 'APPLY'
      });
      if (input === null) return;
      const mins = parseInt(input.trim(), 10);
      if (isNaN(mins) || mins === 0 || mins < -180 || mins > 180) {
        showToast('Invalid minutes (enter a number between -180 and +180, non-zero)', 'warning');
        return;
      }

      const actionText = mins > 0 ? `extended by +${mins} minutes` : `reduced by ${Math.abs(mins)} minutes`;
      showLoading();
      try {
        await extendIndividualAttemptTime(attemptId, mins);
        showToast(`Time for ${studentName} successfully ${actionText}!`, 'success');
        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          window.renderClassHub(document.getElementById('admin-content-area'));
        }
      } catch (err) {
        showToast('Failed to adjust student time: ' + err.message, 'error');
      } finally {
        hideLoading();
      }
    });
  });

  cardRoot.querySelectorAll('.btn-inline-reopen-attempt').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const attemptId = e.currentTarget.getAttribute('data-attempt-id');
      const studentName = e.currentTarget.getAttribute('data-student-name') || 'Student';
      if (!attemptId) return;

      const confirmed = await window.showAdminConfirm({
        title: 'REOPEN EXAM SESSION',
        message: `Reopen exam session for ${studentName}?\nStatus will be restored to 'in_progress' and exam time extended by +30 minutes so the student can resume.`,
        confirmText: 'REOPEN'
      });
      if (!confirmed) return;

      showLoading();
      try {
        await reopenStudentAttempt(attemptId, 30);
        showToast(`Exam for ${studentName} reopened successfully!`, 'success');
        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          window.renderClassHub(document.getElementById('admin-content-area'));
        }
      } catch (err) {
        showToast('Failed to reopen exam: ' + err.message, 'error');
      } finally {
        hideLoading();
      }
    });
  });

  // 3c. Card Direct Extend Time Triggers ('Di Luar')
  cardRoot.querySelectorAll('.btn-card-add-time').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const themeCode = e.currentTarget.getAttribute('data-theme');
      const menu = cardRoot.querySelector(`#card-add-time-menu-${themeCode}`);
      if (!menu) return;

      // Close all other menus first
      cardRoot.querySelectorAll('.card-add-time-menu').forEach(m => {
        if (m !== menu) m.style.display = 'none';
      });

      // Toggle current menu
      menu.style.display = (menu.style.display === 'flex' || menu.style.display === 'block') ? 'none' : 'flex';
    });
  });

  // Quick preset buttons (+5, +10, +15, +30, -5, -10, -15, -30)
  cardRoot.querySelectorAll('.btn-card-add-time-opt').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const themeCode = e.currentTarget.getAttribute('data-theme');
      const mins = parseInt(e.currentTarget.getAttribute('data-mins'), 10);
      const theme = findThemeByEventTarget(e.currentTarget, themesData);
      if (!theme || isNaN(mins) || mins === 0) return;

      // Close menu
      const menu = cardRoot.querySelector(`#card-add-time-menu-${themeCode}`);
      if (menu) menu.style.display = 'none';

      const actionText = mins > 0 ? `extended by +${mins} minutes` : `reduced by ${Math.abs(mins)} minutes`;
      showLoading();
      try {
        const promises = [];
        const testIds = Array.from(new Set([theme.examTest?.id, theme.wordsTest?.id, theme.phrasesTest?.id].filter(Boolean)));
        const res = await extendTestSessionTime({ testIds, additionalMinutes: mins });
        if (res?.remainingMinutes != null) {
          theme.remainingMinutes = res.remainingMinutes;
          const cardBadge = document.querySelector(`[data-card-remaining-badge="${theme.code}"]`);
          if (cardBadge) cardBadge.textContent = `LIVE (${res.remainingMinutes}m)`;
          const cardVal = document.querySelector(`[data-card-remaining-value="${theme.code}"]`);
          if (cardVal) cardVal.textContent = `${res.remainingMinutes} mins`;
        }

        const targetName = theme.isNonVocab ? theme.name : `Theme ${theme.code}`;
        showToast(`Exam timer for ${targetName} successfully ${actionText}!`, 'success');
        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          window.renderClassHub(document.getElementById('admin-content-area'));
        }
      } catch (err) {
        console.error('Error adjusting session time from card:', err);
        showToast('Failed to adjust exam timer: ' + err.message, 'error');
      } finally {
        hideLoading();
      }
    });
  });

  // Custom minute button (+ / -)
  cardRoot.querySelectorAll('.btn-card-add-time-custom').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const themeCode = e.currentTarget.getAttribute('data-theme');
      const theme = findThemeByEventTarget(e.currentTarget, themesData);
      if (!theme) return;

      // Close menu
      const menu = cardRoot.querySelector(`#card-add-time-menu-${themeCode}`);
      if (menu) menu.style.display = 'none';

      const targetLabel = theme.isNonVocab ? theme.name : `Theme ${theme.code}`;
      const input = await window.showAdminPrompt({
        title: 'ADJUST EXAM TIME',
        message: `Adjust exam time for ${targetLabel}:\n• Enter a positive number to extend (e.g. 15 or +15)\n• Enter a negative number to reduce (e.g. -10)\nAllowed range: -180 to +180 minutes (cannot be 0).`,
        defaultValue: '10',
        confirmText: 'APPLY'
      });
      if (input === null) return;
      const cleanInput = input.trim();
      const mins = parseInt(cleanInput, 10);
      if (isNaN(mins) || mins === 0 || mins < -180 || mins > 180) {
        showToast('Invalid minutes (enter a number between -180 and +180, non-zero)', 'warning');
        return;
      }

      const actionText = mins > 0 ? `extended by +${mins} minutes` : `reduced by ${Math.abs(mins)} minutes`;
      showLoading();
      try {
        const promises = [];
        const testIds = Array.from(new Set([theme.examTest?.id, theme.wordsTest?.id, theme.phrasesTest?.id].filter(Boolean)));
        const res = await extendTestSessionTime({ testIds, additionalMinutes: mins });
        if (res?.remainingMinutes != null) {
          theme.remainingMinutes = res.remainingMinutes;
          const cardBadge = document.querySelector(`[data-card-remaining-badge="${theme.code}"]`);
          if (cardBadge) cardBadge.textContent = `LIVE (${res.remainingMinutes}m)`;
          const cardVal = document.querySelector(`[data-card-remaining-value="${theme.code}"]`);
          if (cardVal) cardVal.textContent = `${res.remainingMinutes} mins`;
        }

        showToast(`Exam timer for ${targetLabel} successfully ${actionText}!`, 'success');
        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          window.renderClassHub(document.getElementById('admin-content-area'));
        }
      } catch (err) {
        console.error('Error adjusting session time from card:', err);
        showToast('Failed to adjust exam timer: ' + err.message, 'error');
      } finally {
        hideLoading();
      }
    });
  });

  // 3d. Card Direct Edit Modality Triggers (Live Answering Mode Switch)
  cardRoot.querySelectorAll('.btn-card-edit-mode').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const themeCode = e.currentTarget.getAttribute('data-theme');
      const menu = cardRoot.querySelector(`#card-edit-mode-menu-${themeCode}`);
      if (!menu) return;

      // Close all other menus first
      cardRoot.querySelectorAll('.card-add-time-menu, .card-edit-mode-menu').forEach(m => {
        if (m !== menu) m.style.display = 'none';
      });

      menu.style.display = (menu.style.display === 'flex' || menu.style.display === 'block') ? 'none' : 'flex';
    });
  });

  // Quick live mode opt buttons
  cardRoot.querySelectorAll('.btn-live-mode-opt').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const section = e.currentTarget.getAttribute('data-section');
      const mode = e.currentTarget.getAttribute('data-mode');
      const theme = findThemeByEventTarget(e.currentTarget, themesData);
      if (!theme || !section || !mode) return;

      const examTest = theme.examTest || theme.wordsTest || theme.phrasesTest;
      if (!examTest) return;

      const currentSession = examTest.payload?.test_session || {};
      const currentModes = currentSession.answering_modes || {};

      const newWordsMode = section === 'words' ? mode : (currentModes.words || currentSession.answering_mode || 'written');
      const newPhrasesMode = section === 'phrases' ? mode : (currentModes.phrases || currentSession.answering_mode || 'written');

      showLoading();
      try {
        const promises = [];
        if (theme.examTest) {
          promises.push(updateLiveSessionModality({ testId: theme.examTest.id, wordsMode: newWordsMode, phrasesMode: newPhrasesMode }));
        }
        if (theme.wordsTest && (!theme.examTest || theme.wordsTest.id !== theme.examTest.id)) {
          promises.push(updateLiveSessionModality({ testId: theme.wordsTest.id, wordsMode: newWordsMode, phrasesMode: newPhrasesMode }));
        }
        if (theme.phrasesTest && (!theme.examTest || theme.phrasesTest.id !== theme.examTest.id)) {
          promises.push(updateLiveSessionModality({ testId: theme.phrasesTest.id, wordsMode: newWordsMode, phrasesMode: newPhrasesMode }));
        }
        await Promise.all(promises);

        const targetLabel = theme.isNonVocab ? theme.name : `Theme ${theme.code}`;
        const secLabel = section === 'words' ? 'Words' : 'Phrases';
        showToast(`Live modality for ${targetLabel} (${secLabel}) changed to ${mode.toUpperCase()}! Students will automatically switch on their next question.`, 'success');

        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          window.renderClassHub(document.getElementById('admin-content-area'));
        }
      } catch (err) {
        console.error('Error updating session modality:', err);
        showToast('Failed to update modality: ' + err.message, 'error');
      } finally {
        hideLoading();
      }
    });
  });

  // 4. Close Session Triggers
  cardRoot.querySelectorAll('.btn-theme-close-session').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const theme = findThemeByEventTarget(e.currentTarget, themesData);
      if (!theme) return;

      const targetSessionLabel = theme.isNonVocab ? theme.name : `THEME ${theme.code} (${theme.name})`;
      const confirmed = await window.showAdminConfirm({
        title: 'CLOSE TEST SESSION',
        message: `Close test session for ${targetSessionLabel} for ${theme.liveBatchName}?\nStudents will no longer be able to access the test once closed.`,
        confirmText: 'CLOSE SESSION',
        danger: true
      });
      if (!confirmed) return;

      showLoading();
      try {
        const promises = [];
        if (theme.examTest) promises.push(closeTestSession(theme.examTest.id));
        if (theme.wordsTest && (!theme.examTest || theme.wordsTest.id !== theme.examTest.id)) promises.push(closeTestSession(theme.wordsTest.id));
        if (theme.phrasesTest && (!theme.examTest || theme.phrasesTest.id !== theme.examTest.id)) promises.push(closeTestSession(theme.phrasesTest.id));
        await Promise.all(promises);

        showToast(`Test session "${theme.name}" closed successfully.`, 'success');
        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          window.renderClassHub(document.getElementById('admin-content-area'));
        }
      } catch (err) {
        console.error('Error closing test session:', err);
        showToast('Failed to close session: ' + err.message, 'error');
      } finally {
        hideLoading();
      }
    });
  });
}

/**
 * Event binding and interactive modal controller
 */
function bindTestSessionsEvents(container, themesData, context) {
  const { allStudents = [], allAttempts = [], batchMap = {} } = context;

  // Close card popovers when clicking outside (bound once per container)
  if (!container.dataset.cardMenuDocClickBound) {
    container.dataset.cardMenuDocClickBound = 'true';
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.btn-card-add-time') && !e.target.closest('.card-add-time-menu')) {
        container.querySelectorAll('.card-add-time-menu').forEach(m => {
          m.style.display = 'none';
        });
      }
      if (!e.target.closest('.btn-card-edit-mode') && !e.target.closest('.card-edit-mode-menu')) {
        container.querySelectorAll('.card-edit-mode-menu').forEach(m => {
          m.style.display = 'none';
        });
      }
    });
  }

  const initialCardRoot = container.querySelector('#exam-session-active-card-container') || container;
  bindThemeCardEvents(initialCardRoot, container, themesData, context);

  // Real-time 1s client-side countdown ticker for live exam cards (Zero DB Egress)
  if (window._classSessionsCountdownTimer) {
    clearInterval(window._classSessionsCountdownTimer);
    window._classSessionsCountdownTimer = null;
  }
  const _autoClosingKeys = new Set();
  const tickCardCountdowns = () => {
    const nowMs = Date.now();
    const els = initialCardRoot.querySelectorAll('[data-card-autoclose]');
    if (!els.length) return;
    els.forEach(el => {
      const iso = el.getAttribute('data-card-autoclose');
      if (!iso) return;
      const endMs = new Date(iso).getTime();
      if (isNaN(endMs)) return;
      const remSec = Math.max(0, Math.floor((endMs - nowMs) / 1000));
      const mm = Math.floor(remSec / 60);
      const ss = String(remSec % 60).padStart(2, '0');
      if (el.hasAttribute('data-card-remaining-badge')) {
        const prefix = el.getAttribute('data-card-prefix') || 'LIVE';
        el.textContent = `${prefix} ${mm}:${ss}`;
        if (remSec <= 0) {
          const examKeyAttr = el.getAttribute('data-card-exam-key');
          const slotMode = el.getAttribute('data-card-slot-mode') || 'normal';
          const guardKey = `${examKeyAttr || ''}:${slotMode}`;
          if (examKeyAttr && !_autoClosingKeys.has(guardKey)) {
            _autoClosingKeys.add(guardKey);
            const targetTheme = themesData.find((t, idx) => getExamItemKey(t, idx) === examKeyAttr);
            if (targetTheme) {
              const testIds = Array.from(new Set([targetTheme.examTest?.id, targetTheme.wordsTest?.id, targetTheme.phrasesTest?.id].filter(Boolean)));
              Promise.all(testIds.map(tid => closeTestSession(tid, slotMode)))
                .then(() => {
                  if (window._classSessionsCountdownTimer) {
                    clearInterval(window._classSessionsCountdownTimer);
                    window._classSessionsCountdownTimer = null;
                  }
                  showToast(`Exam session "${targetTheme.name || targetTheme.code}" time expired and closed automatically.`, 'info');
                  invalidateClassHubCache(context);
                  if (window.renderClassHub) {
                    window.renderClassHub(document.getElementById('admin-content-area'));
                  }
                })
                .catch(err => console.warn('[AutoClose] Failed to close expired session:', err?.message || err));
            }
          }
        }
      } else if (el.hasAttribute('data-card-remaining-value')) {
        el.textContent = `${mm}:${ss}`;
        if (mm < 5) el.style.color = 'var(--grade-e, #ef4444)';
      }
    });
  };
  tickCardCountdowns();
  window._classSessionsCountdownTimer = setInterval(() => {
    if (!document.body.contains(initialCardRoot)) {
      clearInterval(window._classSessionsCountdownTimer);
      window._classSessionsCountdownTimer = null;
      return;
    }
    tickCardCountdowns();
  }, 1000);

  // 1. Batch Selection Toolbar
  const batchSelect = container.querySelector('#test-session-batch-select');
  batchSelect?.addEventListener('change', (e) => {
    _selectedBatchId = e.target.value;
    window._testSessionsAnalyticsCache = null;
    try {
      localStorage.setItem('topscore_active_test_batch', _selectedBatchId);
    } catch(err) {}
    renderClassTestSessions(container, context);
  });

  // Matrix now shows all themes simultaneously (no filter dropdown)

  // Refresh status
  container.querySelector('#btn-refresh-test-sessions')?.addEventListener('click', () => {
    window._testSessionsAnalyticsCache = null;
    invalidateClassHubCache(context);
    if (window.renderClassHub) {
      window.renderClassHub(document.getElementById('admin-content-area'));
    }
  });

  // 1b. Regular Attendance Session Events
  container.querySelector('.btn-start-regular-session')?.addEventListener('click', async () => {
    try {
      const sb = await getSupabase();
      const meetingNum = parseInt(context.currentMeetingNum || '1', 10);
      const newSession = {
        class_id: context.classId,
        batch_id: _selectedBatchId,
        session_number: meetingNum,
        session_type: 'REGULAR',
        status: 'ACTIVE',
        beacon_radius_meters: 10.0,
        started_at: new Date().toISOString()
      };
      if (sb) await sb.from('class_sessions').insert(newSession);
      renderClassTestSessions(container, context);
    } catch(err) {
      console.error('[RegularSession] Error starting session:', err);
      renderClassTestSessions(container, context);
    }
  });

  container.querySelector('.btn-close-regular-session')?.addEventListener('click', async () => {
    try {
      const sb = await getSupabase();
      if (sb) {
        await sb.from('class_sessions')
          .update({ status: 'CLOSED', closed_at: new Date().toISOString() })
          .eq('class_id', context.classId)
          .eq('batch_id', _selectedBatchId)
          .eq('status', 'ACTIVE');
      }
      renderClassTestSessions(container, context);
    } catch(err) {
      console.error('[RegularSession] Error closing session:', err);
      renderClassTestSessions(container, context);
    }
  });

  container.querySelector('.btn-copy-code')?.addEventListener('click', (e) => {
    const code = e.currentTarget.getAttribute('data-code');
    if (code) {
      navigator.clipboard?.writeText(code);
      const orig = e.currentTarget.textContent;
      e.currentTarget.textContent = 'COPIED!';
      setTimeout(() => { e.currentTarget.textContent = orig; }, 1500);
    }
  });

  // 1c. Class Roster Attendance Pills (P, E, S, A)
  container.querySelectorAll('.btn-roster-att-pill').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const studentId = e.currentTarget.getAttribute('data-student-id');
      const status = e.currentTarget.getAttribute('data-status');
      const parent = e.currentTarget.parentElement;
      const prevStyles = Array.from(parent.querySelectorAll('.btn-roster-att-pill')).map(b => ({
        el: b,
        bg: b.style.background,
        color: b.style.color,
        borderColor: b.style.borderColor
      }));
      parent.querySelectorAll('.btn-roster-att-pill').forEach(b => {
        b.style.background = 'transparent';
        b.style.color = '#94a3b8';
        b.style.borderColor = 'rgba(255,255,255,0.15)';
      });
      const colorMap = { PRESENT: 'var(--grade-a, #22c55e)', EXCUSED: 'var(--primary-tactical)', SICK: 'var(--grade-d, #f47c2d)', ABSENT: 'var(--grade-e, #ef4444)' };
      const selColor = colorMap[status] || 'var(--grade-a, #22c55e)';
      e.currentTarget.style.background = selColor;
      e.currentTarget.style.color = '#cccccc';
      e.currentTarget.style.borderColor = selColor;

      const dbStatus = status === 'PRESENT' ? 'PRESENT_PROXIMITY'
        : status === 'ABSENT' ? 'ALPHA'
        : (status === 'EXCUSED' || status === 'SICK' || status === 'LATE') ? status
        : 'ALPHA';

      try {
        const sb = await getSupabase();
        if (!sb) throw new Error('Supabase not available');
        const { data: sess, error: sessErr } = await sb.from('class_sessions')
          .select('id')
          .eq('class_id', context.classId)
          .eq('batch_id', _selectedBatchId)
          .eq('status', 'ACTIVE')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (sessErr) throw sessErr;
        if (!sess) {
          throw new Error('No active session open for this class & batch');
        }
        const { error: upErr } = await sb.from('session_attendance').upsert({
          session_id: sess.id,
          student_id: studentId,
          status: dbStatus,
          checked_in_at: dbStatus === 'PRESENT_PROXIMITY' ? new Date().toISOString() : null
        }, { onConflict: 'session_id,student_id' });
        if (upErr) throw upErr;
      } catch (err) {
        console.warn('[Attendance] Error saving status:', err);
        prevStyles.forEach(p => {
          p.el.style.background = p.bg;
          p.el.style.color = p.color;
          p.el.style.borderColor = p.borderColor;
        });
        if (typeof showToast === 'function') {
          showToast(`Failed to save attendance: ${err?.message || 'Database error'}`, 'error');
        }
      }
    });
  });

}

/**
 * Open Modal: Buka Sesi Ujian (Normal / Remidi)
 */
function openThemeSessionModal(container, theme, mode, context, themesData = []) {
  let activeModalTheme = theme;
  _currentOpenModalTheme = activeModalTheme;
  _currentOpenModalMode = mode;

  let modal = container ? container.querySelector('#modal-theme-open-session') : null;
  if (modal) {
    document.querySelectorAll('#modal-theme-open-session').forEach(el => {
      if (el !== modal) el.remove();
    });
  } else {
    modal = document.getElementById('modal-theme-open-session');
  }
  if (!modal) return;
  if (modal.parentElement !== document.body) {
    document.body.appendChild(modal);
  }

  const titleEl = modal.querySelector('#open-modal-title');
  const badgeEl = modal.querySelector('#open-modal-theme-badge');
  const examSelectRow = modal.querySelector('#open-modal-exam-select-row');
  const examSelect = modal.querySelector('#open-modal-exam-select');
  const batchSelect = modal.querySelector('#open-modal-batch-select');
  const wordsModuleSelect = modal.querySelector('#open-modal-words-module-select');
  const phrasesModuleSelect = modal.querySelector('#open-modal-phrases-module-select');
  const vocabModulesRow = modal.querySelector('#open-modal-vocab-modules-row');
  const nonVocabDetailsRow = modal.querySelector('#open-modal-nonvocab-details-row');
  const durationInput = modal.querySelector('#open-modal-duration-input');
  if (durationInput) {
    delete durationInput.dataset.userSet;
    durationInput.oninput = () => { durationInput.dataset.userSet = '1'; };
    durationInput.onchange = () => { durationInput.dataset.userSet = '1'; };
  }

  const allExamsList = Array.isArray(themesData) && themesData.length > 0 ? themesData : [theme];
  if (examSelectRow && examSelect) {
    if (allExamsList.length > 1) {
      examSelectRow.style.display = 'block';
      examSelect.innerHTML = allExamsList.map((t, idx) => {
        const key = getExamItemKey(t, idx);
        const label = t.isNonVocab
          ? `EX-${idx + 1} • ${t.name}`
          : `EX-${idx + 1} • ${t.code} - ${t.name}`;
        const statusStr = t.isLive ? ` (LIVE ${t.remainingMinutes}m)` : ` (${t.eligibleNormalCount}/${t.batchTotalStudents} Ready)`;
        return `<option value="${escapeHtml(key)}">${escapeHtml(label + statusStr)}</option>`;
      }).join('');
      const initialIdx = allExamsList.indexOf(activeModalTheme);
      examSelect.value = getExamItemKey(activeModalTheme, initialIdx >= 0 ? initialIdx : 0);
    } else {
      examSelectRow.style.display = 'none';
    }
  }

  const normalizeRemModalVal = (v, fallback) => {
    const norm = String(v || '').toLowerCase();
    if (norm === 'selection' || norm === 'recognition') return 'multiple_choice';
    if (['multiple_choice', 'spoken', 'written'].includes(norm)) return norm;
    return fallback;
  };
  const _clsRemCfg = context?.classTestSettings || {};
  const _remWordsAns = normalizeRemModalVal(_clsRemCfg.wordsRemedialAnswer, 'spoken');
  const _remPhrasesAns = normalizeRemModalVal(_clsRemCfg.phrasesRemedialAnswer, 'spoken');
  const _remWinMins = String(_clsRemCfg.remedialWindowMinutes || 1440);
  let _selectedAnswerModeWords = (mode === 'remedial' && isCecVocabularyTest(activeModalTheme.examTest || activeModalTheme.wordsTest))
    ? _remWordsAns
    : (wordsModuleSelect ? wordsModuleSelect.value : 'written');
  let _selectedAnswerModePhrases = (mode === 'remedial' && isCecVocabularyTest(activeModalTheme.examTest || activeModalTheme.phrasesTest))
    ? _remPhrasesAns
    : (phrasesModuleSelect ? phrasesModuleSelect.value : 'multiple_choice');
  if (mode === 'remedial' && isCecVocabularyTest(activeModalTheme.examTest || activeModalTheme.wordsTest)) {
    if (wordsModuleSelect) wordsModuleSelect.value = _remWordsAns;
    if (phrasesModuleSelect) phrasesModuleSelect.value = _remPhrasesAns;
    if (durationInput && !durationInput.dataset.userSet) {
      durationInput.value = _remWinMins;
    }
  }

  // ── Auto-duration calculation (SSOT DECISION-063 Khusus Vocabulary Class) ────
  // Words: 10s spoken / 15s written / 10s selection
  // Phrases: 20s spoken / 10s selection / 20s written
  const recalcVocabDuration = () => {
    const curTheme = activeModalTheme;
    if (Boolean(curTheme.isNonVocab)) return;
    const wordsAns = (_selectedAnswerModeWords || 'written').toLowerCase();
    const phrasesAns = (_selectedAnswerModePhrases || 'multiple_choice').toLowerCase();

    const primaryExamForPace = curTheme.examTest || curTheme.wordsTest || curTheme.phrasesTest;
    const wPace = modal.dataset.modeChanged === 'true'
      ? ((wordsAns === 'written') ? 15 : 10)
      : (Number(primaryExamForPace?.payload?.words_pace_seconds || _clsRemCfg.wordsExamPace || 0) || ((wordsAns === 'written') ? 15 : 10));
    const pPace = modal.dataset.modeChanged === 'true'
      ? ((phrasesAns === 'selection' || phrasesAns === 'multiple_choice' || phrasesAns === 'recognition') ? 10 : 20)
      : (Number(primaryExamForPace?.payload?.phrases_pace_seconds || _clsRemCfg.phrasesExamPace || 0) || ((phrasesAns === 'selection' || phrasesAns === 'multiple_choice' || phrasesAns === 'recognition') ? 10 : 20));

    const modalLiveBreakdown = resolveLiveVaultBreakdown(curTheme.examTest, context);
    const _examQ = modalLiveBreakdown ? modalLiveBreakdown.total : (curTheme.examTest?.total_questions || curTheme.examTest?.payload?.total_questions || (Array.isArray(curTheme.examTest?.questions) ? curTheme.examTest.questions.length : 0) || 0);
    let wCount = modalLiveBreakdown ? modalLiveBreakdown.wCount : 0;
    let pCount = modalLiveBreakdown ? modalLiveBreakdown.pCount : 0;

    const isUnified = curTheme.examTest?.payload?.is_unified || curTheme.examTest?.payload?.category === 'unified' || _examQ === 200;
    if (isUnified && _examQ > 0 && !modalLiveBreakdown) {
      if (Array.isArray(curTheme.examTest?.payload?.questions) && curTheme.examTest.payload.questions.length > 0) {
        curTheme.examTest.payload.questions.forEach(q => {
          if (q.test_section === 'phrases' || q.category === 'phrases') pCount++;
          else wCount++;
        });
      }
      if (wCount === 0 && pCount === 0) {
        if (_examQ === 200) {
          wCount = 160;
          pCount = 40;
        } else if (_examQ === 50) {
          wCount = 40;
          pCount = 10;
        } else {
          pCount = Math.round(_examQ * 0.2);
          wCount = _examQ - pCount;
        }
      }
    } else if (curTheme.examTest) {
      const cat = (curTheme.examTest.payload?.category || curTheme.examTest.category || '').toLowerCase();
      if (cat === 'phrases') {
        pCount = _examQ;
      } else {
        wCount = _examQ;
      }
    } else {
      const wLive = resolveLiveVaultBreakdown(curTheme.wordsTest, context);
      const pLive = resolveLiveVaultBreakdown(curTheme.phrasesTest, context);
      wCount = wLive ? wLive.wCount : (curTheme.wordsTest?.payload?.total_questions || curTheme.wordsTest?.total_questions || 0);
      pCount = pLive ? pLive.pCount : (curTheme.phrasesTest?.payload?.total_questions || curTheme.phrasesTest?.total_questions || 0);
    }

    if (phrasesModuleSelect && phrasesModuleSelect.parentElement && vocabModulesRow) {
      const hasPhrasesInExam = pCount > 0 || Boolean(curTheme.phrasesTest);
      phrasesModuleSelect.parentElement.style.display = hasPhrasesInExam ? '' : 'none';
      vocabModulesRow.style.gridTemplateColumns = hasPhrasesInExam ? '1fr 1fr' : '1fr';
    }

    const totalSeconds = (wCount * wPace) + (pCount * pPace);
    const primaryExam = curTheme.examTest || curTheme.wordsTest || curTheme.phrasesTest;
    const savedWordsDur = Number(primaryExam?.payload?.words_duration_minutes || primaryExam?.payload?.wordsDurationMinutes || 0);
    const savedPhrasesDur = Number(primaryExam?.payload?.phrases_duration_minutes || primaryExam?.payload?.phrasesDurationMinutes || 0);
    const savedExamDur = (savedWordsDur > 0 && pCount > 0 && savedPhrasesDur > 0)
      ? (savedWordsDur + savedPhrasesDur)
      : Number(primaryExam?.working_duration_minutes || primaryExam?.payload?.working_duration_minutes || 0);
    const useExamSavedDur = !modal.dataset.modeChanged && savedExamDur > 0;
    const autoDur = useExamSavedDur
      ? savedExamDur
      : (totalSeconds > 0
          ? Math.max(5, Math.ceil(totalSeconds / 60))
          : (primaryExam?.working_duration_minutes || 45));

    const _suggEl = modal.querySelector('#open-modal-duration-suggestion-text');
    if (_suggEl) {
      if (useExamSavedDur) {
        _suggEl.textContent = `Exam Default: ${autoDur} min`;
      } else {
        const breakdownStr = pCount > 0
          ? `${wCount} Words @ ${wPace}s + ${pCount} Phrases @ ${pPace}s`
          : `${wCount} Questions @ ${wPace}s`;
        _suggEl.textContent = `Auto: ${autoDur} min (${breakdownStr})`;
      }
    }

    if (durationInput && !durationInput.dataset.userSet) {
      const isStrictCecRemedial = mode === 'remedial' && isCecVocabularyTest(curTheme.examTest || curTheme.wordsTest);
      durationInput.value = isStrictCecRemedial ? 1440 : autoDur;
    }
  };

  const applyThemeConfigToModal = (curTheme) => {
    activeModalTheme = curTheme;
    _currentOpenModalTheme = curTheme;

    const existingSessModes = curTheme.examTest?.payload?.test_session?.answering_modes ||
                              curTheme.wordsTest?.payload?.test_session?.answering_modes;
    const existingSessMode = curTheme.examTest?.payload?.test_session?.answering_mode ||
                             curTheme.wordsTest?.payload?.test_session?.answering_mode;

    const existingRemModes = curTheme.examTest?.payload?.remedial_session?.answering_modes ||
                              curTheme.wordsTest?.payload?.remedial_session?.answering_modes;
    const existingRemMode = curTheme.examTest?.payload?.remedial_session?.answering_mode ||
                             curTheme.wordsTest?.payload?.remedial_session?.answering_mode;
    const isStrictCecRemedial = mode === 'remedial' && isCecVocabularyTest(curTheme.examTest || curTheme.wordsTest);
    if (wordsModuleSelect) {
      wordsModuleSelect.value = isStrictCecRemedial
        ? normalizeRemModalVal(existingRemModes?.words || existingRemMode, _remWordsAns)
        : normalizeRemModalVal(existingSessModes?.words || existingSessMode || curTheme.examTest?.payload?.words_answer_type || curTheme.examTest?.answer_type || _clsRemCfg.wordsExamAnswer, 'written');
    }
    if (phrasesModuleSelect) {
      phrasesModuleSelect.value = isStrictCecRemedial
        ? normalizeRemModalVal(existingRemModes?.phrases || existingRemMode, _remPhrasesAns)
        : normalizeRemModalVal(existingSessModes?.phrases || curTheme.examTest?.payload?.phrases_answer_type || _clsRemCfg.phrasesExamAnswer, 'multiple_choice');
    }
    _selectedAnswerModeWords = wordsModuleSelect ? wordsModuleSelect.value : (isStrictCecRemedial ? _remWordsAns : 'written');
    _selectedAnswerModePhrases = phrasesModuleSelect ? phrasesModuleSelect.value : (isStrictCecRemedial ? _remPhrasesAns : 'multiple_choice');

    delete modal.dataset.modeChanged;
    if (durationInput) delete durationInput.dataset.userSet;

    const curIsNonVocab = Boolean(curTheme.isNonVocab);
    if (curIsNonVocab) {
      if (vocabModulesRow) vocabModulesRow.style.display = 'none';
      if (nonVocabDetailsRow) nonVocabDetailsRow.style.display = 'flex';
      const nonVocabTitleEl = modal.querySelector('#open-modal-nonvocab-exam-title');
      const nonVocabInfoEl = modal.querySelector('#open-modal-nonvocab-engine-info');
      if (nonVocabTitleEl) nonVocabTitleEl.textContent = (curTheme.examTest?.title || curTheme.name);
      const qCount = curTheme.examTest?.total_questions || curTheme.examTest?.payload?.total_questions || (Array.isArray(curTheme.examTest?.questions) ? curTheme.examTest.questions.length : 0) || (curTheme.totalQuestions || 20);
      const engName = curTheme.moduleName || 'Exam Engine';
      if (nonVocabInfoEl) nonVocabInfoEl.textContent = `${engName} • ${qCount} Questions`;

      const autoDur = curTheme.duration || 40;
      const _suggEl = modal.querySelector('#open-modal-duration-suggestion-text');
      if (_suggEl) _suggEl.textContent = `Default: ${autoDur} min`;
      if (durationInput && !durationInput.dataset.userSet) durationInput.value = autoDur;
    } else {
      if (vocabModulesRow) vocabModulesRow.style.display = 'grid';
      if (nonVocabDetailsRow) nonVocabDetailsRow.style.display = 'none';
      recalcVocabDuration();
    }

    const sessionTypeLabel = mode === 'normal' ? 'EXAM SESSION' : 'REMEDIAL SESSION';
    if (titleEl) {
      titleEl.textContent = curIsNonVocab
        ? `${curTheme.name} • ${sessionTypeLabel}`.toUpperCase()
        : `THEME ${curTheme.code || 'A'} — ${curTheme.name || 'WORKPLACE'} • ${sessionTypeLabel}`.toUpperCase();
    }
  };

  if (wordsModuleSelect) {
    wordsModuleSelect.onchange = (e) => {
      _selectedAnswerModeWords = e.target.value;
      modal.dataset.modeChanged = 'true';
      recalcVocabDuration();
    };
  }
  if (phrasesModuleSelect) {
    phrasesModuleSelect.onchange = (e) => {
      _selectedAnswerModePhrases = e.target.value;
      modal.dataset.modeChanged = 'true';
      recalcVocabDuration();
    };
  }

  applyThemeConfigToModal(activeModalTheme);

  const confirmBtn = modal.querySelector('#btn-confirm-open-session');
  if (badgeEl) {
    badgeEl.style.display = 'none';
  }

  // Set selected batch
  if (_selectedBatchId) {
    batchSelect.value = _selectedBatchId;
  }

  // Clean student name helper: removes honorifics/titles (Mr., Miss, Mrs., Ms.)
  const cleanStudentName = (rawName) => {
    return String(rawName || 'Unnamed')
      .replace(/^(Mr\.|Miss|Mrs\.|Ms\.)\s+/i, '')
      .trim();
  };

  // State for student checklist inside modal
  let checkedStudentIds = new Set();
  let studentSearchQuery = '';
  let studentSortOrder = 'asc';
  let tutorOverrideActive = false;
  let hasInitializedSelection = false;

  const overrideCheckbox = modal.querySelector('#open-modal-override-checkbox');

  let lastEvaluatedStudents = [];
  const basicEx1SheetCache = new Map();

  const renderModalStudents = async () => {
    const curBatchId = batchSelect.value;
    const batchStudents = (context.allStudents || []).filter(s => s.batch_id === curBatchId && !s.deleted_at && s.is_active !== false);

    const isBasicModal = /basic\s*english|1BSC|1BAS/i.test(String(activeModalTheme?.examTest?.shell_code || activeModalTheme?.examTest?.title || activeModalTheme?.title || ''));
    let basicEx1SheetMap = basicEx1SheetCache.get(curBatchId) || null;
    if (isBasicModal && !basicEx1SheetMap && batchStudents.length > 0) {
      basicEx1SheetMap = {};
      try {
        const { syncToSheets } = await import('../sheets-sync.js?v=20261230_v726');
        const bObj = (context.allBatches || []).find(b => b.id === curBatchId);
        const s0 = batchStudents[0];
        const bName = String(bObj?.name || s0?.batch_name || '').replace(/^Batch\s+/i, '').trim();
        if (bName) {
          const res = await syncToSheets('getGrades', {
            institution: 'CEC',
            program: s0?.program_name || 'Camp',
            batch: bName,
            stepLevel: 1,
            subjectCode: 'BASIC',
            studentIds: batchStudents.map(s => s.id)
          });
          if (Array.isArray(res?.rows)) {
            res.rows.forEach(r => {
              if (r.exam_key === 'EX1' && r.raw_score != null) {
                basicEx1SheetMap[r.student_id] = Number(r.raw_score);
              }
            });
          }
        }
      } catch (_) {}
      basicEx1SheetCache.set(curBatchId, basicEx1SheetMap);
    }

    // Evaluate eligibility
    const evaluated = evaluateStudentsEligibility({
      students: batchStudents,
      theme: activeModalTheme,
      themeTasks: activeModalTheme.tasks,
      wordsTest: activeModalTheme.wordsTest,
      phrasesTest: activeModalTheme.phrasesTest,
      examTest: activeModalTheme.examTest,
      classTests: context.classTests || [],
      allAttempts: context.allAttempts || [],
      mode,
      classTestSettings: context.classTestSettings || null,
      basicEx1SheetMap
    });
    lastEvaluatedStudents = evaluated;

    const eligibleList = evaluated.filter(e => e.isEligible);

    // Tutor Override is strictly manual (never auto-activated) so prerequisites are always respected by default
    tutorOverrideActive = Boolean(overrideCheckbox && overrideCheckbox.checked);

    // Selectable condition:
    // If Tutor Override is active -> any student is selectable (including already-passed students in normal or remedial mode)
    // If Tutor Override is inactive -> eligible students + already-passed students in normal mode (unchecked by default, manually selectable for retake)
    const isStudentSelectable = (item) => {
      if (tutorOverrideActive) {
        return true;
      }
      if (mode === 'normal' && item.isAlreadyPassed) {
        return true;
      }
      return item.isEligible;
    };

    const selectableList = evaluated.filter(isStudentSelectable);

    // Initial check ONLY strictly eligible students by default on first initialization
    // (Already-passed students remain unchecked by default so tutor can opt them in for retake)
    if (!hasInitializedSelection && eligibleList.length > 0) {
      eligibleList.forEach(e => checkedStudentIds.add(e.student.id));
      hasInitializedSelection = true;
    }

    // Update count display in left panel
    const countEl = modal.querySelector('#open-modal-student-count');
    if (countEl) countEl.textContent = `${checkedStudentIds.size} / ${selectableList.length} selected`;

    // ALL students from the batch are rendered in the table (zero hidden voids)
    let displayList = evaluated;
    const q = studentSearchQuery.trim().toLowerCase();
    if (q) {
      displayList = displayList.filter(e => {
        const raw = (e.student.name || '').toLowerCase();
        const clean = cleanStudentName(e.student.name).toLowerCase();
        return raw.includes(q) || clean.includes(q);
      });
    }

    // Sort eligible students at the top and non-eligible at the bottom, then by clean name
    displayList.sort((a, b) => {
      const eligA = a.isEligible ? 0 : 1;
      const eligB = b.isEligible ? 0 : 1;
      if (eligA !== eligB) return eligA - eligB;
      const nA = cleanStudentName(a.student.name);
      const nB = cleanStudentName(b.student.name);
      const cmp = nA.localeCompare(nB, undefined, { sensitivity: 'base', numeric: true });
      return studentSortOrder === 'asc' ? cmp : -cmp;
    });

    const tableBody = modal.querySelector('#open-modal-students-table-body');
    if (!tableBody) return;

    if (displayList.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="3" style="padding:20px 20px; text-align:center; color:var(--admin-text-muted, #94a3b8); font-size:12px;">
            ${q ? `No students match "${escapeHtml(q)}".` : 'No students found in this batch.'}
          </td>
        </tr>
      `;
    } else {
      tableBody.innerHTML = displayList.map((item, idx) => {
        const s = item.student;
        const selectable = isStudentSelectable(item);
        const isChecked = checkedStudentIds.has(s.id) && selectable;
        const cleanName = cleanStudentName(s.name);

        let statusColor = 'var(--primary-tactical)';

        if (item.statusType === 'success' || item.isEligible) {
          statusColor = 'var(--grade-a)';
        } else if (item.statusType === 'amber' || item.statusType === 'warning') {
          statusColor = 'var(--grade-c)';
        } else if (item.statusType === 'danger') {
          statusColor = 'var(--grade-e)';
        }

        const disabledAttr = selectable ? '' : 'disabled';
        const cursorStyle = selectable ? 'cursor:pointer;' : 'cursor:not-allowed;';
        const tooltipTitle = selectable ? escapeHtml(cleanName) : `Ineligible: ${escapeHtml(item.reason || item.statusLabel)}. Check Tutor Override to enable.`;

        return `
          <tr style="border-bottom:1px solid rgba(255,255,255,0.08); transition:background 0.15s ease;" onmouseover="this.style.background='rgba(255,255,255,0.04)'" onmouseout="this.style.background='transparent'" title="${tooltipTitle}">
            <td style="padding:6px 6px; text-align:center; border-bottom:1px solid rgba(255,255,255,0.08); width:40px;">
              <label style="display:flex; align-items:center; justify-content:center; ${cursorStyle} margin:0;">
                <input type="checkbox" class="open-student-checkbox" value="${s.id}" ${isChecked ? 'checked' : ''} ${disabledAttr} style="width:15px; height:20px; accent-color:var(--primary-tactical); ${cursorStyle}">
              </label>
            </td>
            <td style="padding:6px 10px; text-align:left; border-bottom:1px solid rgba(255,255,255,0.08); color:${selectable ? '#cccccc' : '#cbd5e1'}; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size:12px; white-space:nowrap;">
              ${escapeHtml(cleanName)}
            </td>
            <td style="padding:6px 8px; text-align:right; border-bottom:1px solid rgba(255,255,255,0.08); font-size:12px; white-space:nowrap; width:215px;">
              <span style="font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size:12px; letter-spacing:0.02em; color:${statusColor}; text-shadow:none;">
                ${escapeHtml(item.statusLabel)}
              </span>
            </td>
          </tr>
        `;
      }).join('');
    }

    // Footer summary
    const summaryEl = modal.querySelector('#open-modal-footer-summary');
    if (summaryEl) {
      summaryEl.textContent = `Ready to unlock for ${checkedStudentIds.size} student${checkedStudentIds.size === 1 ? '' : 's'}`;
      summaryEl.style.color = '#cccccc';
      summaryEl.style.fontWeight = 'var(--fw-strong)';
    }

    // Zero-selected button guard & dynamic confirm text (White Accent Invariant)
    if (confirmBtn) {
      const hasSelected = checkedStudentIds.size > 0;
      confirmBtn.disabled = !hasSelected;
      confirmBtn.textContent = hasSelected
        ? `Unlock for ${checkedStudentIds.size} Student${checkedStudentIds.size === 1 ? '' : 's'}`
        : 'Unlock Test Now';

      if (hasSelected) {
        confirmBtn.style.setProperty('background', 'var(--grade-a)', 'important');
        confirmBtn.style.setProperty('border', '1.5px solid var(--grade-a)', 'important');
        confirmBtn.style.setProperty('color', '#090D16', 'important');
        confirmBtn.style.setProperty('box-shadow', '0 0 14px rgba(34, 197, 94, 0.45)', 'important');
        confirmBtn.style.setProperty('cursor', 'pointer', 'important');
        confirmBtn.style.setProperty('opacity', '1', 'important');
        confirmBtn.removeAttribute('title');
      } else {
        confirmBtn.style.setProperty('background', 'rgba(255,255,255,0.08)', 'important');
        confirmBtn.style.setProperty('border', '1.5px solid rgba(255,255,255,0.15)', 'important');
        confirmBtn.style.setProperty('color', 'rgba(255,255,255,0.4)', 'important');
        confirmBtn.style.setProperty('box-shadow', 'none', 'important');
        confirmBtn.style.setProperty('cursor', 'not-allowed', 'important');
        confirmBtn.style.setProperty('opacity', '0.6', 'important');
        confirmBtn.title = 'Select at least 1 student to unlock test';
      }
    }
  };

  // Checkbox listener on table body (use onchange to avoid stacking listeners on re-open)
  const studentsTbody = modal.querySelector('#open-modal-students-table-body');
  if (studentsTbody) {
    studentsTbody.onchange = (e) => {
      if (e.target.classList.contains('open-student-checkbox')) {
        if (e.target.checked) checkedStudentIds.add(e.target.value);
        else checkedStudentIds.delete(e.target.value);
        renderModalStudents();
      }
    };
  }

  // Override checkbox listener
  if (overrideCheckbox) {
    overrideCheckbox.onchange = (e) => {
      overrideCheckbox.dataset.userInteracted = 'true';
      tutorOverrideActive = e.target.checked;
      // When override turned ON, auto-check all previously ineligible students
      if (tutorOverrideActive) {
        (lastEvaluatedStudents || []).forEach(e => {
          checkedStudentIds.add(e.student.id);
        });
      } else {
        // When override turned OFF, purge ineligible students from checked set (keep passed students in normal mode)
        (lastEvaluatedStudents || []).forEach(e => {
          if (!e.isEligible && !(mode === 'normal' && e.isAlreadyPassed)) {
            checkedStudentIds.delete(e.student.id);
          }
        });
      }
      renderModalStudents();
    };
  }

  // Exam changed inside wizard
  if (examSelect) {
    examSelect.onchange = () => {
      const selectedKey = examSelect.value;
      const matched = allExamsList.find((t, idx) => getExamItemKey(t, idx) === selectedKey);
      if (!matched) return;
      applyThemeConfigToModal(matched);
      checkedStudentIds.clear();
      hasInitializedSelection = false;
      if (overrideCheckbox) {
        overrideCheckbox.checked = false;
        delete overrideCheckbox.dataset.userInteracted;
      }
      renderModalStudents();
    };
  }

  // Batch changed
  batchSelect.onchange = () => {
    checkedStudentIds.clear();
    hasInitializedSelection = false;
    if (overrideCheckbox) delete overrideCheckbox.dataset.userInteracted;
    renderModalStudents();
  };

  // Search input
  const searchInput = modal.querySelector('#open-modal-student-search');
  if (searchInput) {
    searchInput.oninput = (e) => {
      studentSearchQuery = e.target.value;
      renderModalStudents();
    };
  }

  // Sort toggle
  const sortBtn = modal.querySelector('#btn-open-modal-sort');
  if (sortBtn) {
    sortBtn.onclick = () => {
      studentSortOrder = studentSortOrder === 'asc' ? 'desc' : 'asc';
      sortBtn.textContent = studentSortOrder === 'asc' ? 'A → Z' : 'Z → A';
      renderModalStudents();
    };
  }

  // Select all / deselect all
  const selectAllBtn = modal.querySelector('#btn-open-modal-select-all');
  if (selectAllBtn) {
    selectAllBtn.onclick = () => {
      hasInitializedSelection = true;
      (lastEvaluatedStudents || []).forEach(e => {
        const selectable = tutorOverrideActive || (mode === 'normal' && e.isAlreadyPassed) || e.isEligible;
        if (selectable) {
          checkedStudentIds.add(e.student.id);
        }
      });
      renderModalStudents();
    };
  }

  const deselectAllBtn = modal.querySelector('#btn-open-modal-deselect-all');
  if (deselectAllBtn) {
    deselectAllBtn.onclick = () => {
      checkedStudentIds.clear();
      hasInitializedSelection = true;
      renderModalStudents();
    };
  }

  // Safe removal / guard of ineligible toggle button
  let showIneligible = false;
  const toggleIneligBtn = modal.querySelector('#btn-toggle-ineligible-view');
  if (toggleIneligBtn) {
    toggleIneligBtn.onclick = () => {
      const details = modal.querySelector('#open-modal-ineligible-details');
      if (details) {
        showIneligible = !showIneligible;
        details.classList.toggle('hidden', !showIneligible);
        toggleIneligBtn.textContent = showIneligible ? 'Hide Details' : 'View Details';
      }
    };
  }

  // Close handlers
  const closeModal = () => modal.classList.add('hidden');
  const closeBtn = modal.querySelector('#btn-close-open-modal');
  if (closeBtn) closeBtn.onclick = closeModal;
  const cancelBtn = modal.querySelector('#btn-cancel-open-modal');
  if (cancelBtn) cancelBtn.onclick = closeModal;

  // Confirm Unlock Session
  confirmBtn.onclick = async () => {
    const targetBatchId = batchSelect.value;
    if (!targetBatchId) {
      showToast('Please select a target batch first.', 'error');
      return;
    }

    const allowedStudentIds = Array.from(checkedStudentIds);
    if (allowedStudentIds.length === 0) {
      showToast('Please select at least 1 eligible student for the test.', 'warning');
      return;
    }

    const duration = parseInt(durationInput.value, 10) || 60;
    const isRemedial = (mode === 'remedial');
    const selectedWordsMode = wordsModuleSelect ? wordsModuleSelect.value : (_selectedAnswerModeWords || 'written');
    const selectedPhrasesMode = phrasesModuleSelect ? phrasesModuleSelect.value : (_selectedAnswerModePhrases || 'multiple_choice');

    showLoading();
    try {
      const targetTheme = activeModalTheme;
      const promises = [];
      if (targetTheme.examTest) {
        const resolvedNonVocabMode =
          targetTheme.examTest.answer_type ||
          targetTheme.examTest.payload?.answer_type ||
          targetTheme.examTest.payload?.module_key ||
          targetTheme.examTest.payload?.answering_mode ||
          'description';
        promises.push(openTestSession({
          testId: targetTheme.examTest.id,
          batchId: targetBatchId,
          allocatedMinutes: duration,
          allowedStudentIds: allowedStudentIds,
          isRemedial: isRemedial,
          sessionStatus: isRemedial ? 'REMEDIAL' : 'UNLOCKED',
          strictRemedial: Boolean(isRemedial),
          remedialStudentIds: isRemedial ? allowedStudentIds : [],
          tutorOverride: Boolean(tutorOverrideActive),
          overrideStudentIds: tutorOverrideActive ? allowedStudentIds : [],
          answeringMode: targetTheme.isNonVocab ? resolvedNonVocabMode : selectedWordsMode,
          answeringModes: targetTheme.isNonVocab
            ? null
            : { words: selectedWordsMode, phrases: selectedPhrasesMode }
        }));
      }
      if (targetTheme.wordsTest && (!targetTheme.examTest || targetTheme.wordsTest.id !== targetTheme.examTest.id)) {
        promises.push(openTestSession({
          testId: targetTheme.wordsTest.id,
          batchId: targetBatchId,
          allocatedMinutes: duration,
          allowedStudentIds: allowedStudentIds,
          isRemedial: isRemedial,
          sessionStatus: isRemedial ? 'REMEDIAL' : 'UNLOCKED',
          strictRemedial: Boolean(isRemedial),
          remedialStudentIds: isRemedial ? allowedStudentIds : [],
          tutorOverride: Boolean(tutorOverrideActive),
          overrideStudentIds: tutorOverrideActive ? allowedStudentIds : [],
          answeringMode: selectedWordsMode,
          answeringModes: {
            words: selectedWordsMode,
            phrases: selectedPhrasesMode
          }
        }));
      }
      if (targetTheme.phrasesTest && (!targetTheme.examTest || targetTheme.phrasesTest.id !== targetTheme.examTest.id)) {
        // Sequential prerequisite (Phrases requires Words Exam >= 60%) is dynamically enforced
        // on the student dashboard at test attempt time
        promises.push(openTestSession({
          testId: targetTheme.phrasesTest.id,
          batchId: targetBatchId,
          allocatedMinutes: duration,
          allowedStudentIds: allowedStudentIds,
          isRemedial: isRemedial,
          sessionStatus: isRemedial ? 'REMEDIAL' : 'UNLOCKED',
          strictRemedial: Boolean(isRemedial),
          remedialStudentIds: isRemedial ? allowedStudentIds : [],
          tutorOverride: Boolean(tutorOverrideActive),
          overrideStudentIds: tutorOverrideActive ? allowedStudentIds : [],
          answeringMode: selectedPhrasesMode,
          answeringModes: {
            words: selectedWordsMode,
            phrases: selectedPhrasesMode
          }
        }));
      }

      if (promises.length === 0) {
        throw new Error(`No test modules found for ${targetTheme.name || targetTheme.code}.`);
      }

      await Promise.all(promises);

      const targetTitle = targetTheme.isNonVocab ? targetTheme.name : `Theme ${targetTheme.code}`;
      showToast(`Test session "${targetTitle}" (${mode.toUpperCase()}) successfully opened for ${allowedStudentIds.length} students (${duration} mins)!`, 'success');
      closeModal();
      invalidateClassHubCache(context);
      if (window.renderClassHub) {
        window.renderClassHub(document.getElementById('admin-content-area'));
      }
    } catch (err) {
      console.error('Error unlocking session:', err);
      showToast('Failed to open test session: ' + err.message, 'error');
    } finally {
      hideLoading();
    }
  };

  renderModalStudents();
  modal.classList.remove('hidden');
}

/**
 * Open Modal: Add Late Arrival Students to Running Session
 */
function openThemeLateModal(container, theme, context) {
  _currentLateModalTheme = theme;
  const modal = container?.querySelector('#modal-theme-add-late') || document.getElementById('modal-theme-add-late');
  if (!modal) {
    if (typeof showToast === 'function') showToast('Late Arrival modal not found.', 'error');
    return;
  }
  try {

  const titleEl = modal.querySelector('#late-modal-theme-title');
  const batchNameEl = modal.querySelector('#late-modal-batch-name');
  const remainingEl = modal.querySelector('#late-modal-remaining-time');
  const modeBadgeEl = modal.querySelector('#late-modal-mode-badge');
  const confirmBtn = modal.querySelector('#btn-confirm-add-late');

  const isNonVocab = Boolean(theme.isNonVocab);
  const examKey = getExamItemKey(theme);
  titleEl.textContent = isNonVocab
    ? `${(theme.name || 'EXAM').toUpperCase()} • LATE ARRIVAL`
    : `THEME ${theme.code || 'G'} — ${(theme.name || 'GENERAL').toUpperCase()} • LATE ARRIVAL`;
  batchNameEl.textContent = `${theme.liveBatchName || 'Batch'} • ${(theme.allowedStudentIds?.length || 0)} Enrolled`;
  remainingEl.textContent = `${theme.remainingMinutes || 0} Mins`;

  if (theme.isRemedial) {
    modeBadgeEl.style.background = 'rgba(255, 255, 0, 0.12)';
    modeBadgeEl.style.border = '1px solid var(--grade-c)';
    modeBadgeEl.style.color = 'var(--grade-c)';
    modeBadgeEl.textContent = 'REMEDIAL SESSION';
  } else {
    modeBadgeEl.style.background = 'rgba(34, 197, 94, 0.12)';
    modeBadgeEl.style.border = '1px solid var(--grade-a)';
    modeBadgeEl.style.color = 'var(--grade-a)';
    modeBadgeEl.textContent = 'EXAM SESSION';
  }

  // Filter ONLY unenrolled batch students!
  const rawBatchId = theme.liveBatchId || _selectedBatchId;
  const targetBatchId = (rawBatchId && rawBatchId !== 'ALL') ? rawBatchId : null;
  const studentSource = (context.allStudents && context.allStudents.length > 0) ? context.allStudents : (context.classStudents || []);
  const batchStudents = studentSource.filter(s =>
    (!targetBatchId || String(s.batch_id) === String(targetBatchId)) &&
    !s.deleted_at &&
    s.is_active !== false
  );
  const enrolledSet = new Set(theme.allowedStudentIds || []);

  // Exclude enrolled students completely!
  const unenrolledStudents = batchStudents.filter(s => !enrolledSet.has(s.id));

  // Evaluate eligibility for the session mode
  const mode = theme.isRemedial ? 'remedial' : 'normal';
  const evaluated = evaluateStudentsEligibility({
    students: unenrolledStudents,
    theme,
    themeTasks: theme.tasks,
    wordsTest: theme.wordsTest,
    phrasesTest: theme.phrasesTest,
    examTest: theme.examTest,
    classTests: context.classTests || [],
    allAttempts: context.allAttempts || [],
    mode,
    classTestSettings: context.classTestSettings || null
  });

  const eligibleLateList = evaluated.filter(e => e.isEligible || (mode === 'normal' && e.isAlreadyPassed));

  let checkedLateIds = new Set();
  let lateSearchQuery = '';
  // If no strictly-eligible unenrolled students remain, auto-enable Override so tutor can still add late arrivals
  let lateOverrideActive = eligibleLateList.length === 0 && evaluated.length > 0;

  const lateOverrideCheckbox = modal.querySelector('#late-modal-override-checkbox');
  if (lateOverrideCheckbox) {
    lateOverrideCheckbox.checked = lateOverrideActive;
    lateOverrideCheckbox.onchange = () => {
      lateOverrideActive = lateOverrideCheckbox.checked;
      renderLateList();
    };
  }

  const renderLateList = () => {
    let list = lateOverrideActive ? evaluated : eligibleLateList;
    const q = lateSearchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(e => {
        const raw = (e.student.name || '').toLowerCase();
        const clean = cleanStudentName(e.student.name).toLowerCase();
        return raw.includes(q) || clean.includes(q);
      });
    }

    list.sort((a, b) => {
      const nA = cleanStudentName(a.student.name);
      const nB = cleanStudentName(b.student.name);
      return nA.localeCompare(nB, undefined, { sensitivity: 'base', numeric: true });
    });

    const selectedCountEl = modal.querySelector('#late-modal-selected-count');
    if (selectedCountEl) selectedCountEl.textContent = String(checkedLateIds.size);

    const tableBody = modal.querySelector('#late-modal-students-table-body');
    if (!tableBody) return;

    if (list.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="3" style="padding:20px 20px; text-align:center; color:var(--admin-text-muted, #94a3b8); font-size:12px;">
            ${q ? `No students match "${escapeHtml(q)}".` : 'All eligible students in this batch are already enrolled in the test.'}
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = list.map((item, idx) => {
      const s = item.student;
      const isChecked = checkedLateIds.has(s.id);
      const cleanName = cleanStudentName(s.name);

      let statusColor = 'var(--primary-tactical)';
      if (item.statusType === 'success' || item.isEligible) {
        statusColor = 'var(--grade-a)';
      } else if (item.statusType === 'amber' || item.statusType === 'warning') {
        statusColor = 'var(--grade-c)';
      } else if (item.statusType === 'danger' || !item.isEligible) {
        statusColor = 'var(--grade-e)';
      }

      return `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08); transition:background 0.15s ease;" onmouseover="this.style.background='rgba(255,255,255,0.04)'" onmouseout="this.style.background='transparent'">
          <td style="padding:6px 6px; text-align:center; border-bottom:1px solid rgba(255,255,255,0.08); width:40px;">
            <label style="display:flex; align-items:center; justify-content:center; cursor:pointer; margin:0;">
              <input type="checkbox" class="late-student-checkbox" value="${s.id}" ${isChecked ? 'checked' : ''} style="width:15px; height:20px; accent-color:var(--primary-tactical); cursor:pointer;">
            </label>
          </td>
          <td style="padding:6px 10px; text-align:left; border-bottom:1px solid rgba(255,255,255,0.08); color:#cccccc; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size:12px; white-space:nowrap;">
            ${escapeHtml(cleanName)}
          </td>
          <td style="padding:6px 8px; text-align:right; border-bottom:1px solid rgba(255,255,255,0.08); font-size:12px; white-space:nowrap; width:215px;">
            <span style="font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); font-size:12px; letter-spacing:0.02em; color:${statusColor}; text-shadow:none;">
              ${escapeHtml(item.statusLabel)}
            </span>
          </td>
        </tr>
      `;
    }).join('');
  };

  const tableBodyEl = modal.querySelector('#late-modal-students-table-body');
  if (tableBodyEl) {
    tableBodyEl.onchange = (e) => {
      if (e.target.classList.contains('late-student-checkbox')) {
        if (e.target.checked) checkedLateIds.add(e.target.value);
        else checkedLateIds.delete(e.target.value);
        const selectedCountEl = modal.querySelector('#late-modal-selected-count');
        if (selectedCountEl) selectedCountEl.textContent = String(checkedLateIds.size);
      }
    };
  }

  modal.querySelector('#late-modal-search').oninput = (e) => {
    lateSearchQuery = e.target.value;
    renderLateList();
  };

  modal.querySelector('#btn-late-modal-select-all').onclick = () => {
    const listToSelect = lateOverrideActive ? evaluated : eligibleLateList;
    listToSelect.forEach(e => checkedLateIds.add(e.student.id));
    renderLateList();
  };

  modal.querySelector('#btn-late-modal-deselect-all').onclick = () => {
    checkedLateIds.clear();
    renderLateList();
  };

  const closeModal = () => modal.classList.add('hidden');
  modal.querySelector('#btn-cancel-late-modal').onclick = closeModal;

  confirmBtn.onclick = async () => {
    const studentIds = Array.from(checkedLateIds);
    if (studentIds.length === 0) {
      showToast('Please select at least 1 late arrival student to add.', 'warning');
      return;
    }

    const isRem = theme.isRemedial;
    showLoading();
    try {
      const candidateTests = [];
      const seenTestIds = new Set();
      [theme.examTest, theme.wordsTest, theme.phrasesTest].forEach(t => {
        if (t && t.id && !seenTestIds.has(t.id)) {
          seenTestIds.add(t.id);
          candidateTests.push(t);
        }
      });
      const unlockedTests = candidateTests.filter(t => t.payload?.test_session?.status === 'UNLOCKED' || t.payload?.test_session?.status === 'REMEDIAL');
      const targets = unlockedTests.length > 0 ? unlockedTests : candidateTests.slice(0, 1);

      const promises = targets.map(t => addLateStudentsToSession({
        testId: t.id,
        studentIds: studentIds,
        remedialStudentIds: isRem ? studentIds : [],
        mode: isRem ? 'remedial' : 'normal',
        tutorOverride: Boolean(lateOverrideActive)
      }));

      await Promise.all(promises);

      const targetTitle = theme.isNonVocab ? theme.name : `Theme ${theme.code}`;
      showToast(`Successfully added ${studentIds.length} late student(s) to ${targetTitle}! (${isRem ? 'Status: REMEDIAL' : 'Status: NORMAL'})`, 'success');
      closeModal();
      if (window._classHubCache && context?.classId) {
        delete window._classHubCache[context.classId];
      }
      if (window.renderClassHub) {
        window.renderClassHub(document.getElementById('admin-content-area'));
      }
    } catch (err) {
      console.error('Error adding late students:', err);
      showToast('Failed to add late arrival students: ' + err.message, 'error');
    } finally {
      hideLoading();
    }
  };

  renderLateList();
  modal.classList.remove('hidden');
  } catch (err) {
    console.error('[openThemeLateModal] Error:', err);
    if (typeof showToast === 'function') showToast('Failed to open Late Students modal: ' + (err?.message || err), 'error');
  }
}

let _livePollingTimer = null;
let _liveSecondCountdownTimer = null;
let _liveMonitorActiveFilter = 'all';
let _liveMonitorSearchQuery = '';

/**
 * Open Modal: Live Test Session Monitor & Student Controller
 */
/**
 * Open Modal: Live Test Session Monitor & Student Controller
 */
async function openThemeLiveMonitorModal(container, theme, context) {
  const modal = container.querySelector('#modal-theme-live-monitor');
  if (!modal) return;

  if (_livePollingTimer) {
    clearInterval(_livePollingTimer);
    _livePollingTimer = null;
  }
  if (_liveSecondCountdownTimer) {
    clearInterval(_liveSecondCountdownTimer);
    _liveSecondCountdownTimer = null;
  }

  // Header Elements
  const themeBadgeEl = modal.querySelector('#live-modal-theme-badge');
  const titleEl = modal.querySelector('#live-modal-title');
  const subtitleEl = modal.querySelector('#live-modal-subtitle');
  const modeBadgeEl = modal.querySelector('#live-modal-mode-badge');
  const remainingEl = modal.querySelector('#live-modal-remaining');
  const studentsContainer = modal.querySelector('#live-modal-students-container');
  const tableBody = modal.querySelector('#live-modal-table-body') || studentsContainer;
  const searchInput = modal.querySelector('#live-modal-search');
  const refreshBtn = modal.querySelector('#btn-live-modal-refresh');
  const lastRefreshedEl = modal.querySelector('#live-modal-last-refreshed');
  const footerInfoEl = modal.querySelector('#live-modal-footer-info');

  if (themeBadgeEl) {
    themeBadgeEl.textContent = theme.isNonVocab ? 'Exam' : `Theme ${theme.code}`;
  }

  titleEl.innerHTML = theme.isNonVocab
    ? `${(theme.name || 'EXAM').toUpperCase()} • LIVE MONITOR`
    : `THEME ${theme.code || 'G'} — ${(theme.name || 'EXAM').toUpperCase()} • LIVE MONITOR`;
  const modLabel = theme.isNonVocab
    ? (theme.moduleName || 'Exam Engine')
    : ((theme.wordsTest && theme.phrasesTest) ? 'Words & Phrases Modules' : (theme.wordsTest ? 'Words Module' : (theme.phrasesTest ? 'Phrases Module' : 'Tasks Module')));
  subtitleEl.textContent = `${theme.name} Test • ${theme.liveBatchName || 'Batch'} • ${modLabel}`;

  if (modeBadgeEl) {
    if (theme.isRemedial) {
      modeBadgeEl.className = 'btn btn-session-mode mode-remedial';
      modeBadgeEl.textContent = 'REMEDIAL (MAX 60%)';
      modeBadgeEl.style.borderColor = 'rgba(255,255,0,0.4)';
      modeBadgeEl.style.background = 'rgba(255,255,0,0.08)';
      modeBadgeEl.style.color = 'var(--grade-c)';
    } else {
      modeBadgeEl.className = 'btn btn-session-mode mode-normal';
      modeBadgeEl.textContent = 'NORMAL (FULL SCORE)';
      modeBadgeEl.style.borderColor = 'rgba(34, 197, 94,0.4)';
      modeBadgeEl.style.background = 'rgba(34, 197, 94,0.08)';
      modeBadgeEl.style.color = 'var(--grade-a)';
    }
  }

  // 1-Second Live Countdown Ticker
  const nonVocabAutoClose = theme.examTest?.payload?.test_session?.auto_close_at;
  const targetEndMs = (nonVocabAutoClose || theme.wordsTest?.payload?.test_session?.auto_close_at || theme.phrasesTest?.payload?.test_session?.auto_close_at)
    ? new Date(nonVocabAutoClose || theme.wordsTest?.payload?.test_session?.auto_close_at || theme.phrasesTest?.payload?.test_session?.auto_close_at).getTime()
    : Date.now() + (theme.remainingMinutes || 60) * 60000;

  const updateRemainingDisplay = () => {
    const diffMs = targetEndMs - Date.now();
    if (diffMs <= 0) {
      remainingEl.innerHTML = '<span style="color:var(--grade-e); font-weight:var(--fw-strong);">EXPIRED</span>';
    } else {
      const mins = Math.floor(diffMs / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      remainingEl.innerHTML = `<span style="color:#cccccc; font-weight:var(--fw-strong);">${mins}m ${secs < 10 ? '0' : ''}${secs}s</span>`;
    }
  };
  updateRemainingDisplay();
  _liveSecondCountdownTimer = setInterval(updateRemainingDisplay, 1000);
  if (searchInput) searchInput.value = '';
  _liveMonitorSearchQuery = '';
  _liveMonitorActiveFilter = 'all';
  let _liveSortKey = 'alarm';
  let _liveSortDirection = 'desc';

  // Attach header sort click listeners
  modal.querySelectorAll('.sortable-th').forEach(th => {
    th.onclick = (e) => {
      const key = e.currentTarget.getAttribute('data-sort-key');
      if (_liveSortKey === key) {
        _liveSortDirection = _liveSortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        _liveSortKey = key;
        _liveSortDirection = (key === 'name') ? 'asc' : 'desc';
      }
      renderLiveMonitorUI();
    };
  });

  let processedStudents = [];
  let _realtimeChannel = null;
  let _realtimeDebounce = null;

  // Question count reference per Theme (cumulative vault sizes)
  const THEME_EXPECTED_COUNTS = {
    'A': { words: 120, phrases: 30 },
    'B': { words: 280, phrases: 70 },
    'C': { words: 480, phrases: 120 },
    'D': { words: 640, phrases: 160 }
  };

  function countCorrectAnswers(answersList) {
    let count = 0;
    (answersList || []).forEach(ans => {
      if (ans.is_correct === true || (ans.score != null && ans.score >= 1)) {
        count++;
        return;
      }
      const val = (ans.student_answer || '').trim().toLowerCase();
      if (!val) return;
      let accepted = ans.accepted_answers_snapshot || [];
      if (typeof accepted === 'string') {
        try { accepted = JSON.parse(accepted); } catch { accepted = []; }
      }
      if (!Array.isArray(accepted) && typeof accepted === 'string') {
        accepted = [accepted];
      }
      const correctSnap = String(ans.correct_answer_snapshot || '').split(/[;/|,]/).map(s => s.trim().toLowerCase()).filter(Boolean);
      const acceptedClean = (accepted || []).flatMap(s => String(s).split(/[;/|,]/)).map(s => s.trim().toLowerCase()).filter(Boolean);
      const allValid = [...new Set([...correctSnap, ...acceptedClean])];
      if (allValid.includes(val)) {
        count++;
      }
    });
    return count;
  }

  async function loadLiveData(silent = false) {
    if (!silent) {
      studentsContainer.innerHTML = (typeof window !== 'undefined' && typeof window.getLoadingStateHtml === 'function')
        ? window.getLoadingStateHtml('Fetching live student status, answer progression, & alarms...')
        : `
          <div class="topscore-loading-center" style="min-height: 140px !important;">
            <div class="spinner"></div>
            <p class="loading-text">Fetching live student status, answer progression, & alarms...</p>
          </div>
        `;
    }

    try {
      const testIds = [theme.examTest?.id, theme.wordsTest?.id, theme.phrasesTest?.id].filter(Boolean);
      const studentIds = theme.allowedStudentIds || [];
      const sessionData = await fetchLiveTestSessionData({
        testIds,
        studentIds,
        unlockedAt: theme.unlockedAt
      });

      const allStudents = context.allStudents || [];
      const enrolledStudents = allStudents.filter(s => studentIds.includes(s.id) && !s.deleted_at && s.is_active !== false);

      const themeCodeUpper = (theme.code || 'B').toUpperCase();
      const themeCounts = THEME_EXPECTED_COUNTS[themeCodeUpper] || { words: 280, phrases: 70 };

      // Helper to prioritize in_progress attempts, then newest created_at / started_at DESC
      const getActiveOrLatestAttempt = (attempts, testId) => {
        if (!testId || !attempts || attempts.length === 0) return null;
        const matching = attempts.filter(a => a.test_id === testId);
        if (matching.length === 0) return null;
        matching.sort((a, b) => {
          if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
          if (b.status === 'in_progress' && a.status !== 'in_progress') return 1;
          const timeA = new Date(a.created_at || a.started_at || 0).getTime();
          const timeB = new Date(b.created_at || b.started_at || 0).getTime();
          return timeB - timeA;
        });
        return matching[0];
      };

      processedStudents = enrolledStudents.map(student => {
        const studAttempts = (sessionData.attempts || []).filter(a => a.student_id === student.id);
        const wAtt = getActiveOrLatestAttempt(studAttempts, theme.wordsTest?.id);
        const pAtt = getActiveOrLatestAttempt(studAttempts, theme.phrasesTest?.id);
        const exAtt = getActiveOrLatestAttempt(studAttempts, theme.examTest?.id);

        const totalAttemptCount = studAttempts.length;
        const isRetake = totalAttemptCount > 1;

        const inProgressAtt = (exAtt && exAtt.status === 'in_progress')
          ? exAtt
          : [wAtt, pAtt].find(a => a && a.status === 'in_progress');
        const hasSubmitted = (exAtt && ['submitted', 'auto_submitted', 'evaluated'].includes(exAtt.status)) ||
          [wAtt, pAtt].some(a => a && ['submitted', 'auto_submitted', 'evaluated'].includes(a.status));
        const hasCancelled = (exAtt && exAtt.status === 'cancelled') ||
          [wAtt, pAtt].some(a => a && a.status === 'cancelled');

        let status = 'not_started';
        let statusText = 'Not Started';
        let statusColor = 'var(--grade-c)';

        if (inProgressAtt) {
          status = 'in_progress';
          statusText = isRetake ? 'In Progress (Retake)' : 'In Progress';
          statusColor = 'var(--quad-c)';
        } else if (hasSubmitted) {
          status = 'submitted';
          statusText = isRetake ? 'Submitted (Retake)' : 'Submitted';
          statusColor = 'var(--grade-a)';
        } else if (hasCancelled) {
          status = 'cancelled';
          statusText = 'Cancelled / Ejected';
          statusColor = 'var(--grade-e)';
        }

        // Active module identification
        let activeModule = 'None';
        let targetAtt = null;
        if (theme.isNonVocab || (theme.examTest && !theme.wordsTest && !theme.phrasesTest)) {
          targetAtt = inProgressAtt || exAtt;
          activeModule = (theme.isNonVocab ? theme.moduleName : (theme.examTest?.title || 'Exam'));
        } else if (inProgressAtt) {
          targetAtt = inProgressAtt;
          activeModule = (inProgressAtt.test_id === theme.wordsTest?.id) ? 'Words Exam' : 'Phrases Exam';
        } else if (hasSubmitted) {
          targetAtt = pAtt || wAtt || exAtt;
          activeModule = (wAtt && pAtt) ? 'Words & Phrases' : (wAtt ? 'Words Exam' : (pAtt ? 'Phrases Exam' : (theme.examTest?.title || 'Exam')));
        }

        // Answers belonging specifically to target attempt
        const targetAnswers = targetAtt
          ? (sessionData.answers || []).filter(ans => ans.attempt_id === targetAtt.id)
          : (studAttempts.length > 0
              ? (sessionData.answers || []).filter(ans => studAttempts.some(a => a.id === ans.attempt_id))
              : []);

        const validAnswers = targetAnswers.filter(ans => ans.student_answer ? ans.student_answer.trim() : true);
        const answeredCount = (status === 'submitted' && targetAtt?.total_questions > 0)
          ? targetAtt.total_questions
          : validAnswers.length;

        // Accurate total questions calculation
        let totalQuestions = 0;
        if (targetAtt && targetAtt.total_questions > 0) {
          totalQuestions = targetAtt.total_questions;
        } else if (targetAnswers.length > 0) {
          totalQuestions = targetAnswers.length;
        } else if (studAttempts.length > 0) {
          totalQuestions = studAttempts.reduce((acc, a) => acc + (a.total_questions || 0), 0);
        }

        if (totalQuestions === 0) {
          const isPhrases = inProgressAtt ? (inProgressAtt.test_id === theme.phrasesTest?.id) : false;
          totalQuestions = isPhrases ? themeCounts.phrases : themeCounts.words;
        }

        const answeredPercent = totalQuestions > 0 ? Math.min(100, Math.round((answeredCount / totalQuestions) * 100)) : 0;

        // Telemetry: Heartbeat & Last Activity (robust maximum timestamp across valid answers)
        let lastActivityTime = null;
        if (validAnswers.length > 0) {
          for (const ans of validAnswers) {
            const t = ans.answered_at || ans.updated_at || ans.created_at;
            if (t) {
              const ms = new Date(t).getTime();
              if (!isNaN(ms) && (!lastActivityTime || ms > new Date(lastActivityTime).getTime())) {
                lastActivityTime = t;
              }
            }
          }
        }
        if (!lastActivityTime && targetAtt?.started_at) {
          lastActivityTime = targetAtt.started_at;
        }
        const activitySecAgo = lastActivityTime ? Math.max(0, Math.floor((Date.now() - new Date(lastActivityTime).getTime()) / 1000)) : null;

        let heartbeat = 'not_started';
        let heartbeatText = 'Not Joined';
        let heartbeatColor = '#94a3b8';
        let isPulsing = false;

        if (status === 'in_progress') {
          if (activitySecAgo !== null && activitySecAgo <= 90) {
            heartbeat = 'active';
            heartbeatText = isRetake ? 'Actively Answering (Retake)' : 'Actively Answering';
            heartbeatColor = 'var(--grade-a)';
            isPulsing = true;
          } else if (activitySecAgo !== null && activitySecAgo <= 300) {
            heartbeat = 'idle';
            heartbeatText = isRetake ? `Idle ${Math.floor(activitySecAgo / 60)}m (Retake)` : `Idle ${Math.floor(activitySecAgo / 60)}m`;
            heartbeatColor = 'var(--grade-c)';
          } else if (activitySecAgo !== null && activitySecAgo > 300) {
            heartbeat = 'away';
            heartbeatText = isRetake ? `Inactive ${Math.floor(activitySecAgo / 60)}m (Retake)` : `Inactive ${Math.floor(activitySecAgo / 60)}m`;
            heartbeatColor = 'var(--grade-e)';
          } else {
            heartbeat = 'starting';
            heartbeatText = isRetake ? 'Starting Retake' : 'Starting Exam';
            heartbeatColor = 'var(--quad-c)';
            isPulsing = true;
          }
        } else if (status === 'submitted') {
          heartbeat = 'completed';
          heartbeatText = isRetake ? 'Finished (Retake)' : 'Finished';
          heartbeatColor = 'var(--grade-a)';
        }

        // Micro-activity feed
        let activityFeed = '';
        if (status === 'in_progress') {
          if (answeredCount > 0 && activitySecAgo !== null) {
            const agoStr = activitySecAgo < 60 ? `${activitySecAgo}s ago` : `${Math.floor(activitySecAgo / 60)}m ago`;
            activityFeed = `Last: Question #${answeredCount} (${agoStr})`;
          } else {
            activityFeed = 'No questions answered yet';
          }
        } else if (status === 'submitted') {
          activityFeed = 'All questions submitted';
        } else {
          activityFeed = 'Waiting for student to start exam';
        }

        // Velocity & ETA
        let velocityText = '';
        if (status === 'in_progress' && answeredCount > 1 && targetAtt?.started_at) {
          const elapsedMins = Math.max(0.5, (Date.now() - new Date(targetAtt.started_at).getTime()) / 60000);
          const qPerMin = (answeredCount / elapsedMins).toFixed(1);
          const remainingQ = Math.max(0, totalQuestions - answeredCount);
          const etaMins = qPerMin > 0 ? Math.ceil(remainingQ / qPerMin) : 0;
          velocityText = `${qPerMin} q/m · ETA ~${etaMins}m`;
        }

        // Polished running score & evaluation
        let rawScore = 0;
        let effectiveScore = 0;
        let isEvaluated = false;
        let scoreLabel = 'No Score Yet';

        if (status === 'submitted') {
          const validSub = [exAtt, wAtt, pAtt].filter(a => a && ['submitted', 'auto_submitted', 'evaluated'].includes(a.status));
          if (validSub.length > 0) {
            let sumEff = 0;
            validSub.forEach(a => {
              let eff = parseFloat(a.effective_score ?? a.percentage ?? 0);
              if (eff === 0) {
                const subAnswers = (sessionData.answers || []).filter(ans => ans.attempt_id === a.id);
                const subAnswered = subAnswers.filter(ans => ans.student_answer && ans.student_answer.trim()).length;
                if (subAnswered > 0) {
                  const correct = countCorrectAnswers(subAnswers);
                  const tq = a.total_questions || subAnswers.length || 1;
                  const recomputedPct = Math.round((correct / tq) * 100);
                  eff = theme.isRemedial ? Math.min(recomputedPct, 60) : recomputedPct;
                }
              }
              sumEff += eff;
            });
            effectiveScore = Math.round(sumEff / validSub.length);
            rawScore = effectiveScore;
            isEvaluated = true;
            scoreLabel = effectiveScore >= 60 ? 'Passing' : 'Below Passing';
          }
        } else if (status === 'in_progress' && targetAtt) {
          // Official scoring occurs on submit; in-progress attempts display clean un-evaluated state (—)
          isEvaluated = false;
          rawScore = 0;
          effectiveScore = 0;
          scoreLabel = answeredCount > 0 ? `In Progress (${answeredCount}/${totalQuestions})` : 'Starting Exam...';
        }

        const grade = isEvaluated ? getGrade(effectiveScore) : '-';

        // Alarms / Anti-cheat details
        const studCheats = (sessionData.cheatLogs || []).filter(c => c.actor_user_id === student.id);
        const alarmCount = studCheats.length;
        const alarmList = studCheats.map(c => ({
          reason: c.new_value?.reason || 'Security Warning',
          time: c.created_at,
          strike: c.new_value?.strike || 1
        }));

        return {
          student,
          status,
          statusText,
          statusColor,
          activeModule,
          targetAtt,
          targetAnswers,
          answeredCount,
          totalQuestions,
          answeredPercent,
          rawScore,
          effectiveScore,
          isEvaluated,
          scoreLabel,
          grade,
          alarmCount,
          alarmList,
          heartbeat,
          heartbeatText,
          heartbeatColor,
          isPulsing,
          activityFeed,
          velocityText,
          hasAttempts: studAttempts.length > 0
        };
      });

      renderLiveMonitorUI();

      if (footerInfoEl) {
        const timeStr = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        footerInfoEl.textContent = `Last updated: ${timeStr} • Real-time synchronized`;
      }
    } catch (err) {
      console.error('Error loading live test session data:', err);
      studentsContainer.innerHTML = `
        <div style="padding: 30px; text-align: center; color: var(--grade-e);">
          <div>Failed to load live monitor data: ${escapeHtml(err.message)}</div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-retry-live-load" style="margin-top: 10px;">Retry</button>
        </div>
      `;
      modal.querySelector('#btn-retry-live-load')?.addEventListener('click', () => loadLiveData(false));
    }
  }

  function renderLiveMonitorUI() {
    // 1. Update KPI numbers
    const total = processedStudents.length;
    const inProgress = processedStudents.filter(s => s.status === 'in_progress').length;
    const submitted = processedStudents.filter(s => s.status === 'submitted').length;
    const notStarted = processedStudents.filter(s => s.status === 'not_started').length;
    const totalAlarms = processedStudents.reduce((acc, s) => acc + s.alarmCount, 0);
    const studentsWithAlarms = processedStudents.filter(s => s.alarmCount > 0).length;

    // 1. Safe KPI updates (guarded for single triage bar where full KPI cards are streamlined)
    const elKpiTotal = modal.querySelector('#kpi-live-total');
    if (elKpiTotal) elKpiTotal.textContent = String(total);
    const elKpiProg = modal.querySelector('#kpi-live-in-progress');
    if (elKpiProg) elKpiProg.textContent = String(inProgress);
    const elKpiSub = modal.querySelector('#kpi-live-submitted');
    if (elKpiSub) elKpiSub.textContent = String(submitted);
    const elKpiNot = modal.querySelector('#kpi-live-not-started');
    if (elKpiNot) elKpiNot.textContent = String(notStarted);

    const kpiAlarmsCard = modal.querySelector('#kpi-card-alarms');
    const kpiAlarmsTitle = modal.querySelector('#kpi-title-alarms');
    const kpiAlarmsValue = modal.querySelector('#kpi-live-alarms');

    if (totalAlarms > 0) {
      if (kpiAlarmsCard) {
        kpiAlarmsCard.style.background = 'rgba(var(--grade-e-rgb), 0.1)';
        kpiAlarmsCard.style.borderColor = 'var(--grade-e)';
      }
      if (kpiAlarmsTitle) kpiAlarmsTitle.style.color = 'var(--grade-e)';
      if (kpiAlarmsValue) {
        kpiAlarmsValue.style.color = 'var(--grade-e)';
        kpiAlarmsValue.innerHTML = `${totalAlarms} <span style="font-size: 12px; font-weight:var(--fw-strong); color:var(--grade-e, #ef4444);">(${studentsWithAlarms} Students)</span>`;
      }
    } else {
      if (kpiAlarmsCard) {
        kpiAlarmsCard.style.background = 'rgba(255,255,255,0.03)';
        kpiAlarmsCard.style.borderColor = 'rgba(255,255,255,0.08)';
      }
      if (kpiAlarmsTitle) kpiAlarmsTitle.style.color = '#94a3b8';
      if (kpiAlarmsValue) {
        kpiAlarmsValue.style.color = '#cccccc';
        kpiAlarmsValue.innerHTML = `0 <span style="font-size: 12px; font-weight:var(--fw-body); color:#64748b;">(0 Students)</span>`;
      }
    }

    // Streamlined Single Triage Bar Counters
    const tabCntAll = modal.querySelector('#tab-cnt-all');
    if (tabCntAll) tabCntAll.textContent = String(total);
    const tabCntProg = modal.querySelector('#tab-cnt-in-progress');
    if (tabCntProg) tabCntProg.textContent = String(inProgress);
    const tabCntSub = modal.querySelector('#tab-cnt-submitted');
    if (tabCntSub) tabCntSub.textContent = String(submitted);
    const tabCntNot = modal.querySelector('#tab-cnt-not-started');
    if (tabCntNot) tabCntNot.textContent = String(notStarted);
    const tabCntAlarm = modal.querySelector('#tab-cnt-alarm');
    if (tabCntAlarm) tabCntAlarm.textContent = String(studentsWithAlarms);

    const alarmTabBtn = modal.querySelector('.live-filter-btn[data-filter="alarm"]');
    if (alarmTabBtn) {
      if (studentsWithAlarms > 0) {
        alarmTabBtn.classList.add('has-alarms');
      } else {
        alarmTabBtn.classList.remove('has-alarms');
      }
    }

    // 2. Filter tabs active class
    modal.querySelectorAll('.live-filter-btn').forEach(btn => {
      const f = btn.getAttribute('data-filter');
      if (f === _liveMonitorActiveFilter) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // 3. Filter & Search
    let displayList = processedStudents;
    if (_liveMonitorActiveFilter === 'in_progress') {
      displayList = displayList.filter(s => s.status === 'in_progress');
    } else if (_liveMonitorActiveFilter === 'submitted') {
      displayList = displayList.filter(s => s.status === 'submitted');
    } else if (_liveMonitorActiveFilter === 'not_started') {
      displayList = displayList.filter(s => s.status === 'not_started');
    } else if (_liveMonitorActiveFilter === 'alarm') {
      displayList = displayList.filter(s => s.alarmCount > 0);
    }

    const q = _liveMonitorSearchQuery.trim().toLowerCase();
    if (q) {
      displayList = displayList.filter(s => (s.student.name || '').toLowerCase().includes(q));
    }

    // Dynamic Column Sorting
    displayList.sort((a, b) => {
      let cmp = 0;
      if (_liveSortKey === 'name') {
        cmp = (a.student.name || '').localeCompare(b.student.name || '');
      } else if (_liveSortKey === 'status') {
        const order = { 'in_progress': 1, 'submitted': 2, 'not_started': 3, 'cancelled': 4 };
        cmp = (order[a.status] || 5) - (order[b.status] || 5);
      } else if (_liveSortKey === 'progress') {
        cmp = (a.answeredPercent || 0) - (b.answeredPercent || 0);
      } else if (_liveSortKey === 'score') {
        const sA = a.isEvaluated ? a.effectiveScore : -1;
        const sB = b.isEvaluated ? b.effectiveScore : -1;
        cmp = sA - sB;
      } else if (_liveSortKey === 'alarm') {
        cmp = (a.alarmCount || 0) - (b.alarmCount || 0);
      }
      return _liveSortDirection === 'asc' ? cmp : -cmp;
    });

    // Update Header Sort Highlight (Cyan Box Highlight via .datagrid-sorted-active)
    modal.querySelectorAll('.sortable-th').forEach(th => {
      const key = th.getAttribute('data-sort-key');
      const icon = th.querySelector('.sort-icon');
      if (icon) icon.textContent = '';
      if (key === _liveSortKey) {
        th.classList.add('active-sort', 'datagrid-sorted-active');
      } else {
        th.classList.remove('active-sort', 'datagrid-sorted-active');
      }
    });

    if (displayList.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="8" style="padding: 40px 20px; text-align: center; color: var(--admin-text-muted, #94a3b8); font-size: 12px;">
            ${q ? `No students matching "${escapeHtml(q)}".` : 'No students found in this filter.'}
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = displayList.map(item => {
      const s = item.student;
      const studentName = String(s.name || 'Unnamed').replace(/^(mr\.?|miss|mrs\.?|ms\.?)\s+/i, '').trim();
      const initial = (studentName || 'S').charAt(0).toUpperCase();
      const scoreColor = item.isEvaluated ? getGradeColorByScore(item.effectiveScore) : '#64748b';
      const isRemedialCap = theme.isRemedial;
      const scoreDisplay = item.isEvaluated
        ? `${item.effectiveScore}%${isRemedialCap ? '<sup style="font-size:12px; font-weight:var(--fw-strong); color:inherit; margin-left:1px;">R</sup>' : ''}`
        : '—';

      const isStar = item.isEvaluated && (item.grade === '★' || item.grade === 'Star' || item.grade === 'S' || item.effectiveScore === 100);
      const gradeText = isStar ? '★' : (item.isEvaluated ? item.grade : '—');
      const circleText = isStar ? '#0f172a' : (item.isEvaluated ? '#0f172a' : '#64748b');
      const circleClass = isStar ? 'grade-circle-star' : `grade-circle-${(item.grade || 'e').toLowerCase()}`;

      const hasAlarmAlert = item.alarmCount > 0;
      const rowClass = hasAlarmAlert ? 'live-table-row row-alarm-highlight' : 'live-table-row';

      // Progress text & color per Rule 2.10
      let progressColor = '#94a3b8';
      let progressText = `${item.answeredCount} / ${item.totalQuestions} (0%)`;
      if (item.status === 'not_started') {
        progressColor = '#94a3b8';
        progressText = `0 / ${item.totalQuestions} (0%)`;
      } else {
        progressColor = getGradeColorByScore(item.answeredPercent);
        progressText = `${item.answeredCount} / ${item.totalQuestions} (${item.answeredPercent}%)`;
      }

      return `
        <tr class="${rowClass}" style="border-bottom:1px solid rgba(255,255,255,0.08); transition:background 0.15s ease;" onmouseover="this.style.background='rgba(255,255,255,0.04)'" onmouseout="this.style.background='transparent'">
          <!-- 1. BATCH: Dedicated Column to the left of Name -->
          <td style="padding:6px 4px; text-align:center; white-space:nowrap; font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:var(--admin-text-muted, #94a3b8); border-bottom:1px solid rgba(255,255,255,0.08);">
            ${escapeHtml(theme.liveBatchName || '—')}
          </td>

          <!-- 2. NAME: Flex Primary Column (Student Name only, zero parentheses, zero avatar/circle) -->
          <td style="padding:6px 10px; text-align:left; white-space:nowrap; overflow:hidden; border-bottom:1px solid rgba(255,255,255,0.08);">
            <div style="white-space:nowrap; overflow:hidden; font-size:12px;">
              <span style="font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:#cccccc;">${escapeHtml(studentName)}</span>
            </div>
          </td>

          <!-- 3. TEST STATUS: Borderless semantic text on single line, centered (No Capsule, No Glow) -->
          <td style="padding:6px 6px; text-align:center; white-space:nowrap; border-bottom:1px solid rgba(255,255,255,0.08);">
            <span style="display:inline-flex; align-items:center; gap:6px; color:${item.heartbeatColor}; font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); text-shadow:none;">
              <span style="width:7px; height:7px; border-radius:50%; background:${item.heartbeatColor}; display:inline-block; flex-shrink:0;"></span>
              ${item.heartbeatText}
            </span>
          </td>

          <!-- 4. PROGRESS: Tabular single line, neutral when unstarted, centered (No Capsule, No Glow) -->
          <td style="padding:6px 6px; text-align:center; white-space:nowrap; border-bottom:1px solid rgba(255,255,255,0.08);">
            <span style="font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:${progressColor}; font-variant-numeric:tabular-nums; text-shadow:none;">
              ${progressText}
            </span>
          </td>

          <!-- 5. SCORE: Single line, em dash if un-evaluated, centered (No Glow) -->
          <td style="padding:6px 6px; text-align:center; white-space:nowrap; border-bottom:1px solid rgba(255,255,255,0.08);">
            ${item.isEvaluated ? `
              <span style="display:inline-flex; align-items:center; gap:6px; text-shadow:none;">
                <span class="grade-circle ${circleClass}" style="width:20px; height:20px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:12px; font-weight:var(--fw-strong); background:${scoreColor}; color:${circleText}; flex-shrink:0; text-shadow:none;">
                  ${gradeText}
                </span>
                <span style="font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:${scoreColor}; font-variant-numeric:tabular-nums; text-shadow:none;">
                  ${scoreDisplay}
                </span>
              </span>
            ` : `
              <span style="font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:#64748b; font-variant-numeric:tabular-nums; text-shadow:none;">—</span>
            `}
          </td>

          <!-- 6. ALARM: Borderless text (Green if 0, Red if > 0), centered (No Capsule, No Glow) -->
          <td style="padding:6px 6px; text-align:center; white-space:nowrap; border-bottom:1px solid rgba(255,255,255,0.08);">
            ${item.alarmCount === 0 ? `
              <span style="font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:var(--grade-a); text-shadow:none;">
                0 Clean
              </span>
            ` : `
              <span class="btn-inspect-student-alarms" data-student-id="${s.id}" data-student-name="${escapeHtml(studentName)}" style="font-size:12px; font-weight:var(--fw-body); font-family:var(--fm-font-sans, 'Inter', sans-serif); color:var(--grade-e); cursor:pointer; text-decoration:underline; text-shadow:none;" title="Click to view details of ${item.alarmCount} anti-cheat alarms">
                ${item.alarmCount}x Alarm
              </span>
            `}
          </td>

          <!-- 7. ACTION: Reopen / ±Time / Expel -->
          <td style="padding:6px 4px; text-align:center; white-space:nowrap; border-bottom:1px solid rgba(255,255,255,0.08);">
            <div style="display:inline-flex; align-items:center; justify-content:center; gap:6px;">
              ${item.targetAtt?.id && item.status === 'submitted' ? `
                <button type="button" class="btn btn-xs btn-student-reopen-attempt" data-attempt-id="${item.targetAtt.id}" data-student-name="${escapeHtml(studentName)}" style="padding:3px 7px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; border:1px solid var(--quad-c); background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); color:var(--quad-c); cursor:pointer;" title="Reopen submitted/auto-submitted exam (+30m)">
                  Reopen
                </button>
              ` : ''}
              ${item.targetAtt?.id && item.status === 'in_progress' ? `
                <button type="button" class="btn btn-xs btn-student-add-time" data-attempt-id="${item.targetAtt.id}" data-student-name="${escapeHtml(studentName)}" style="padding:3px 7px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; border:1px solid #facc15; background:rgba(250,204,21,0.12); color:#facc15; cursor:pointer;" title="Adjust remaining time for this student">
                  ±Time
                </button>
              ` : ''}
              <button type="button" class="btn-kick-student" data-student-id="${s.id}" data-student-name="${escapeHtml(studentName)}" style="background:transparent; border:none; padding:4px; color:var(--grade-e); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:color 0.15s ease, transform 0.15s ease;" title="Expel student from exam session">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="8.5" cy="7" r="4"></circle>
                  <line x1="18" y1="8" x2="23" y2="13"></line>
                  <line x1="23" y1="8" x2="18" y2="13"></line>
                </svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Attach kick listener
    tableBody.querySelectorAll('.btn-kick-student').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const studentId = e.currentTarget.getAttribute('data-student-id');
        const studentName = e.currentTarget.getAttribute('data-student-name');
        if (!studentId) return;

        openKickConfirmationModal(container, studentId, studentName, theme, async () => {
          theme.allowedStudentIds = (theme.allowedStudentIds || []).filter(id => id !== studentId);
          await loadLiveData(false);
          const enrolledLabel = container.querySelector(`.btn-theme-live-monitor[data-theme="${theme.code}"]`);
          if (enrolledLabel) {
            const prefix = enrolledLabel.textContent.trim().split('(')[0].trim() || 'LIVE SESSION';
            enrolledLabel.textContent = `${prefix} (${theme.allowedStudentIds.length})`;
          }
          invalidateClassHubCache(context);
          if (window.renderClassHub) {
            // Background sync Class Hub if open
          }
        });
      });
    });

    // Attach Individual ±Time listener
    tableBody.querySelectorAll('.btn-student-add-time').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const attemptId = e.currentTarget.getAttribute('data-attempt-id');
        const studentName = e.currentTarget.getAttribute('data-student-name') || 'Student';
        if (!attemptId) return;

        const input = await window.showAdminPrompt({
          title: 'ADJUST STUDENT TIME',
          message: `Adjust remaining time for ${studentName}:\n• Enter a positive number to extend (e.g. 10 or +10)\n• Enter a negative number to reduce (e.g. -5)\nAllowed range: -180 to +180 minutes (cannot be 0).`,
          defaultValue: '10',
          confirmText: 'APPLY'
        });
        if (input === null) return;
        const mins = parseInt(input.trim(), 10);
        if (isNaN(mins) || mins === 0 || mins < -180 || mins > 180) {
          showToast('Invalid minutes (enter a number between -180 and +180, non-zero)', 'warning');
          return;
        }

        const actionText = mins > 0 ? `extended by +${mins} minutes` : `reduced by ${Math.abs(mins)} minutes`;
        showLoading();
        try {
          await extendIndividualAttemptTime(attemptId, mins);
          showToast(`Time for ${studentName} successfully ${actionText}!`, 'success');
          await loadLiveData(true);
        } catch (err) {
          showToast('Failed to adjust student time: ' + err.message, 'error');
        } finally {
          hideLoading();
        }
      });
    });

    // Attach Reopen / Resume Attempt listener
    tableBody.querySelectorAll('.btn-student-reopen-attempt').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const attemptId = e.currentTarget.getAttribute('data-attempt-id');
        const studentName = e.currentTarget.getAttribute('data-student-name') || 'Student';
        if (!attemptId) return;

        const confirmed = await window.showAdminConfirm({
        title: 'REOPEN EXAM SESSION',
        message: `Reopen exam session for ${studentName}?\nStatus will be restored to 'in_progress' and exam time extended by +30 minutes so the student can resume.`,
        confirmText: 'REOPEN'
      });
        if (!confirmed) return;

        showLoading();
        try {
          await reopenStudentAttempt(attemptId, 30);
          showToast(`Exam for ${studentName} reopened successfully!`, 'success');
          await loadLiveData(false);
        } catch (err) {
          showToast('Failed to reopen exam: ' + err.message, 'error');
        } finally {
          hideLoading();
        }
      });
    });

    // Attach inspect alarm detail listener
    tableBody.querySelectorAll('.btn-inspect-student-alarms').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const studentId = e.currentTarget.getAttribute('data-student-id');
        const found = processedStudents.find(p => p.student.id === studentId);
        if (found) {
          openStudentAlarmDetailModal(container, found.student, found.alarmList, theme, async () => {
            await loadLiveData(true);
          });
        }
      });
    });
  }

  // Filter tab listeners
  modal.querySelectorAll('.live-filter-btn').forEach(btn => {
    btn.onclick = () => {
      _liveMonitorActiveFilter = btn.getAttribute('data-filter') || 'all';
      renderLiveMonitorUI();
    };
  });

  // Search input
  if (searchInput) {
    searchInput.oninput = (e) => {
      _liveMonitorSearchQuery = e.target.value;
      renderLiveMonitorUI();
    };
  }

  // Refresh button (Strict Manual-Only Refresh per SSOT Quota Policy)
  if (refreshBtn) {
    refreshBtn.onclick = async () => {
      refreshBtn.disabled = true;
      const originalText = refreshBtn.innerHTML;
      refreshBtn.innerHTML = 'Refreshing...';
      try {
        await loadLiveData(true);
      } finally {
        refreshBtn.disabled = false;
        refreshBtn.innerHTML = originalText;
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const lastRefreshedEl = modal.querySelector('#live-modal-last-refreshed');
        if (lastRefreshedEl) lastRefreshedEl.textContent = `Updated ${timeStr}`;
      }
    };
  }

  // Optional Long-Poll Interval Selector (Strictly Off/Manual by Default per DECISION-054)
  const pollIntervalSel = modal.querySelector('#live-modal-poll-interval');
  if (pollIntervalSel) {
    pollIntervalSel.value = '0'; // Default: Off (Manual)
    pollIntervalSel.onchange = () => {
      if (_livePollingTimer) {
        clearInterval(_livePollingTimer);
        _livePollingTimer = null;
      }
      const val = parseInt(pollIntervalSel.value || '0', 10);
      if (val > 0) {
        _livePollingTimer = setInterval(() => {
          if (!modal.classList.contains('hidden') && !document.hidden) {
            loadLiveData(true);
          } else if (modal.classList.contains('hidden')) {
            clearInterval(_livePollingTimer);
            _livePollingTimer = null;
          }
        }, val * 1000);
      }
    };
  }

  // Time Extension Controls (+ Add Time)
  const addTimeBtn = modal.querySelector('#btn-live-modal-add-time');
  const addTimeMenu = modal.querySelector('#live-modal-add-time-menu');

  if (addTimeBtn && addTimeMenu) {
    addTimeBtn.onclick = (e) => {
      e.stopPropagation();
      const isHidden = addTimeMenu.style.display === 'none' || addTimeMenu.classList.contains('hidden');
      addTimeMenu.style.display = isHidden ? 'flex' : 'none';
      addTimeMenu.classList.toggle('hidden', !isHidden);
    };

    document.addEventListener('click', () => {
      addTimeMenu.style.display = 'none';
      addTimeMenu.classList.add('hidden');
    });

    modal.querySelectorAll('.btn-add-time-option').forEach(opt => {
      opt.onclick = async (e) => {
        e.stopPropagation();
        const mins = parseInt(opt.getAttribute('data-mins'), 10);
        addTimeMenu.style.display = 'none';
        addTimeMenu.classList.add('hidden');
        await doExtendTime(mins);
      };
    });

    const customBtn = modal.querySelector('#btn-add-time-custom');
    if (customBtn) {
      customBtn.onclick = async (e) => {
        e.stopPropagation();
        addTimeMenu.style.display = 'none';
        addTimeMenu.classList.add('hidden');
        const inputStr = await window.showAdminPrompt({
          title: 'ADJUST LIVE EXAM TIME',
          message: `Adjust live exam session time:\n• Enter a positive number to extend (e.g. 15 or +15)\n• Enter a negative number to reduce (e.g. -10)\nAllowed range: -180 to +180 minutes (cannot be 0).`,
          defaultValue: '10',
          confirmText: 'APPLY'
        });
        if (!inputStr) return;
        const mins = parseInt(inputStr.trim(), 10);
        if (isNaN(mins) || mins === 0 || mins < -180 || mins > 180) {
          if (window.showToast) window.showToast('Minutes must be a number between -180 and +180 and cannot be 0.', 'warning');
          return;
        }
        await doExtendTime(mins);
      };
    }
  }

  async function doExtendTime(mins) {
    const testIds = [theme.examTest?.id, theme.wordsTest?.id, theme.phrasesTest?.id].filter(Boolean);
    if (!testIds.length) {
      showToast('No active tests available to adjust time.', 'error');
      return;
    }

    const actionText = mins > 0 ? `+${mins} min` : `${mins} min`;
    try {
      showToast(`Adjusting exam time (${actionText})...`, 'info', 2500);
      const res = await extendTestSessionTime({ testIds, additionalMinutes: mins });
      if (res.success) {
        theme.remainingMinutes = res.remainingMinutes;
        remainingEl.textContent = `${res.remainingMinutes}m`;
        const cardBadge = document.querySelector(`[data-card-remaining-badge="${theme.code}"]`);
        if (cardBadge) cardBadge.textContent = `LIVE (${res.remainingMinutes}m)`;
        const cardVal = document.querySelector(`[data-card-remaining-value="${theme.code}"]`);
        if (cardVal) {
          cardVal.textContent = `${res.remainingMinutes} mins`;
          cardVal.style.color = res.remainingMinutes <= 5
            ? 'var(--grade-e, #ef4444)'
            : (theme.isRemedial ? 'var(--grade-c, #facc15)' : 'var(--grade-a, #22c55e)');
        }
        const resultMsg = mins > 0
          ? `Exam timer successfully extended by +${mins} minutes! Remaining time: ${res.remainingMinutes}m`
          : `Exam timer successfully reduced by ${Math.abs(mins)} minutes! Remaining time: ${res.remainingMinutes}m`;
        showToast(resultMsg, 'success', 5000);
        await loadLiveData(true);
        invalidateClassHubCache(context);
        if (window.renderClassHub) {
          // Background sync
        }
      }
    } catch (err) {
      console.error('Failed to adjust test time:', err);
      showToast('Failed to adjust exam timer: ' + err.message, 'error');
    }
  }

  // Close handlers
  const closeModal = () => {
    if (_livePollingTimer) {
      clearInterval(_livePollingTimer);
      _livePollingTimer = null;
    }
    if (_liveSecondCountdownTimer) {
      clearInterval(_liveSecondCountdownTimer);
      _liveSecondCountdownTimer = null;
    }
    modal.classList.add('hidden');
  };

  modal.querySelector('#btn-close-live-modal-footer').onclick = closeModal;

  await loadLiveData(false);
  const initialTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const initialLastRefreshedEl = modal.querySelector('#live-modal-last-refreshed');
  if (initialLastRefreshedEl) initialLastRefreshedEl.textContent = `Updated ${initialTimeStr}`;
  modal.classList.remove('hidden');
}

/**
 * Open Modal: Anti-Cheat Alarm Details & Student Alarm Reset
 */
function openStudentAlarmDetailModal(container, student, alarmsList = [], theme, onDone) {
  const alarmModal = container.querySelector('#modal-student-alarm-detail');
  if (!alarmModal) return;

  const nameEl = alarmModal.querySelector('#alarm-detail-student-name');
  const metaEl = alarmModal.querySelector('#alarm-detail-meta');
  const listEl = alarmModal.querySelector('#alarm-detail-logs-list');

  const studentName = String(student.name || 'Student').replace(/^(mr\.?|miss|mrs\.?|ms\.?)\s+/i, '').trim();
  if (nameEl) nameEl.textContent = 'STUDENT INTEGRITY & TAB-SWITCH ALARMS';
  if (metaEl) metaEl.textContent = `${studentName} • ${alarmsList.length} Alarm${alarmsList.length === 1 ? '' : 's'} Recorded • ${theme.isNonVocab ? theme.name : `Theme ${theme.code}`}`;

  if (listEl) {
    if (alarmsList.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center; color:var(--grade-a); padding:20px 10px; font-family:'Inter',sans-serif; font-size:12px; font-weight:var(--fw-strong);">
          No integrity alarm records for this student.
        </div>
      `;
    } else {
      listEl.innerHTML = alarmsList.map((item, idx) => {
        const timeStr = item.time
          ? new Date(item.time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          : '-';
        return `
          <div style="background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.25); border-radius:10px; padding:10px 10px; display:flex; justify-content:space-between; align-items:center; gap:10px; box-sizing:border-box;">
            <div>
              <div style="font-family:'Inter',sans-serif; font-size:12px; display:flex; align-items:center; gap:6px;">
                <span style="font-weight:var(--fw-strong); color:var(--grade-e);">Incident #${idx + 1}</span>
                <span style="font-weight:var(--fw-body); color:var(--admin-text-main, #cbd5e1);">(Strike ${item.strike || 1})</span>
              </div>
              <div style="font-family:'Inter',sans-serif; font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-muted, #94a3b8); margin-top:3px;">${escapeHtml(item.reason)}</div>
            </div>
            <div style="font-family:'Inter',sans-serif; font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-muted, #94a3b8); white-space:nowrap;">
              ${timeStr}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  const closeAlarmModal = () => alarmModal.classList.add('hidden');
  alarmModal.querySelector('#btn-dismiss-alarm-detail').onclick = closeAlarmModal;

  const resetBtn = alarmModal.querySelector('#btn-clear-student-alarms');
  if (resetBtn) {
    resetBtn.onclick = async () => {
      const testIds = [theme.examTest?.id, theme.wordsTest?.id, theme.phrasesTest?.id].filter(Boolean);
      const ok = await window.showAdminConfirm({
        title: 'RESET INTEGRITY ALARMS',
        message: `Reset all exam integrity alarms for ${student.name}? This will treat previous warnings as false alarms.`,
        confirmText: 'RESET ALARMS',
        danger: true
      });
      if (!ok) return;

      try {
        await resetStudentTestAlarms({ studentId: student.id, testIds });
        showToast(`All alarms for ${student.name} successfully reset.`, 'success');
        closeAlarmModal();
        if (onDone) onDone();
      } catch (err) {
        showToast('Failed to reset alarms: ' + err.message, 'error');
      }
    };
  }

  alarmModal.classList.remove('hidden');
}

/**
 * Open Modal: Confirm Expel Student from Exam
 */
function openKickConfirmationModal(container, studentId, studentName, theme, onDone) {
  const kickModal = container.querySelector('#modal-kick-student-confirm');
  if (!kickModal) return;

  const nameEl = kickModal.querySelector('#kick-confirm-student-name');
  if (nameEl) {
    nameEl.textContent = `${studentName} • ${theme.isNonVocab ? theme.name : `Theme ${theme.code} (${theme.name})`}`;
  }

  const cancelBtn = kickModal.querySelector('#btn-cancel-kick');
  const confirmBtn = kickModal.querySelector('#btn-confirm-kick');

  const closeKickModal = () => kickModal.classList.add('hidden');
  cancelBtn.onclick = closeKickModal;

  confirmBtn.onclick = async () => {
    const actionRadios = kickModal.querySelectorAll('input[name="kick_action"]');
    let chosenAction = 'submit';
    actionRadios.forEach(r => {
      if (r.checked) chosenAction = r.value;
    });

    closeKickModal();
    showLoading();
    try {
      const promises = [];
      if (theme.examTest) {
        promises.push(removeStudentFromTestSession({
          testId: theme.examTest.id,
          studentId: studentId,
          action: chosenAction
        }));
      }
      if (theme.wordsTest && (!theme.examTest || theme.wordsTest.id !== theme.examTest.id)) {
        promises.push(removeStudentFromTestSession({
          testId: theme.wordsTest.id,
          studentId: studentId,
          action: chosenAction
        }));
      }
      if (theme.phrasesTest && (!theme.examTest || theme.phrasesTest.id !== theme.examTest.id)) {
        promises.push(removeStudentFromTestSession({
          testId: theme.phrasesTest.id,
          studentId: studentId,
          action: chosenAction
        }));
      }

      await Promise.all(promises);

      const actionText = chosenAction === 'submit' ? 'Answers Submitted & Graded' : 'Exam Cancelled (Score 0)';
      showToast(`${studentName} successfully removed from exam session (${actionText}).`, 'success');
      if (typeof onDone === 'function') {
        await onDone();
      }
    } catch (err) {
      console.error('Error kicking student:', err);
      showToast('Failed to expel student: ' + err.message, 'error');
    } finally {
      hideLoading();
    }
  };

  kickModal.classList.remove('hidden');
}

/**
 * Smart Eligibility Engine:
 * Evaluates whether students meet prerequisite tasks and prior exam status.
 */
function evaluateStudentsEligibility({ students, theme, themeTasks, themeQuizzes, wordsTest, phrasesTest, examTest, classTests = [], allAttempts = [], mode, classTestSettings = null, basicEx1SheetMap = null }) {
  const targetExam = examTest || theme?.examTest;
  const isNonVocab = Boolean(theme?.isNonVocab);
  const isBasicEnglishExam = /basic\s*english|1BSC|1BAS/i.test(String(targetExam?.shell_code || targetExam?.title || theme?.title || ''));
  const hasTargetExam = Boolean(targetExam);
  const testMap = Object.fromEntries((classTests || []).map(t => [t.id, t]));
  const results = [];
  const activeTasks = (themeTasks || themeQuizzes || theme?.tasks || theme?.quizzes || [])
    .filter(t => !t.deleted_at && String(t.status || 'PUBLISHED').toUpperCase() === 'PUBLISHED');

  let resolvedSettings = classTestSettings;
  if (!resolvedSettings && typeof window !== 'undefined' && window.localStorage) {
    const cid = theme?.classId || targetExam?.class_id || activeTasks[0]?.class_id || classTests[0]?.class_id;
    if (cid) {
      try {
        const cached = window.localStorage.getItem(`topscore_test_settings_${cid}`);
        if (cached) resolvedSettings = JSON.parse(cached);
      } catch (_) {}
    }
  }
  const globalTargetReps = Math.max(1, Number(resolvedSettings?.taskRepetitions) || 7);
  const taskMinScore = Number(resolvedSettings?.taskMinScore) || 60;

  students.forEach(student => {
    const studAtts = (allAttempts || []).filter(a => a.student_id === student.id);

    // 1. Prerequisite tasks check:
    let prereqMet = true;
    let completedTaskCount = 0;

    if (activeTasks.length > 0) {
      for (const task of activeTasks) {
        const rawTaskReps = Number(task?.payload?.task_repetitions || task?.required_repetitions || globalTargetReps) || 7;
        const compTargetReps = rawTaskReps >= 14 ? Math.round(rawTaskReps / 2) : Math.max(1, rawTaskReps);
        const taskAtts = studAtts.filter(a => (a.test_id || a.Test_id) === task.id);
        const isUni = task.payload?.is_unified === true || task.category === 'unified' || (task.test_subtype && task.test_subtype.startsWith('UNIFIED'));
        const isForgiven = taskAtts.some(a => a.is_forgiven || a.is_manual_override);

        let hasPassed = false;
        if (isForgiven) {
          hasPassed = true;
        } else if (isUni) {
          let wPass = 0;
          let pPass = 0;
          taskAtts.forEach(a => {
            const fr = String(a.forgiven_reason || '');
            const mMatch = fr.match(/MANUAL_REPS:?\s*(\d+)(?:\/(\d+))?(?:\s*(WORDS|PHRASES))?/i);
            if (mMatch) {
              const rawM = parseInt(mMatch[1], 10);
              const comp = (mMatch[3] || '').toUpperCase();
              if (comp === 'PHRASES') pPass = Math.max(pPass, Math.min(compTargetReps, rawM));
              else if (comp === 'WORDS') wPass = Math.max(wPass, Math.min(compTargetReps, rawM));
              else {
                wPass = Math.max(wPass, Math.min(compTargetReps, rawM));
                pPass = Math.max(pPass, Math.min(compTargetReps, rawM));
              }
            }
            const st = String(a.status || '').toLowerCase();
            const isSub = ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st);
            const pct = parseFloat(a.effective_score ?? a.percentage ?? 0);
            if (isSub && pct >= taskMinScore) {
              const tQ = Number(a.total_questions || 0);
              const cCount = Number(a.correct_count || a.score || 0);
              const isPhr = (tQ > 0 && tQ <= 20) || (cCount > 0 && cCount <= 10 && tQ <= 20) || /PHRASES/i.test(fr);
              if (isPhr) pPass++;
              else wPass++;
            }
          });
          hasPassed = (wPass >= compTargetReps && pPass >= compTargetReps) || (wPass + pPass >= compTargetReps * 2);
        } else {
          const reqPasses = isNonVocab ? 1 : compTargetReps;
          let passCount = 0;
          taskAtts.forEach(a => {
            const fr = String(a.forgiven_reason || '');
            const mMatch = fr.match(/MANUAL_REPS:?\s*(\d+)/i);
            if (mMatch) {
              passCount = Math.max(passCount, Math.min(reqPasses, parseInt(mMatch[1], 10)));
            }
            const st = String(a.status || '').toLowerCase();
            const isSub = ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st);
            const pct = parseFloat(a.effective_score ?? a.percentage ?? 0);
            if (isSub && pct >= taskMinScore) passCount++;
          });
          hasPassed = passCount >= reqPasses;
        }

        if (hasPassed) {
          completedTaskCount++;
        } else {
          prereqMet = false;
        }
      }
    }

    // 1b. Cross-Theme Sequential Exam Prerequisite:
    // If evaluating Theme B, C, or D: must have passed prior theme's exams (>= 60%)
    const themeSeq = ['A', 'B', 'C', 'D'];
    const curThemeIdx = themeSeq.indexOf(String(theme?.code || '').toUpperCase());
    let priorThemePassed = true;
    let priorThemeCode = null;

    if (curThemeIdx > 0 && (!isNonVocab || isBasicEnglishExam)) {
      priorThemeCode = themeSeq[curThemeIdx - 1];
      const priorExamAtts = studAtts.filter(a => {
        const t = a.tests || a.test || testMap[a.test_id] || testMap[a.Test_id] || {};
        const shell = String(t.shell_code || a.shell_code || '');
        const title = String(t.title || a.title || '');
        const isEx = t.test_type === 'exam' || /EXAM/i.test(shell) || /EXAM/i.test(title);
        if (!isEx) return false;
        const m = shell.match(/^[0-9]+([A-Za-z])/);
        const tc = getTestThemeCode(t) || (m ? m[1].toUpperCase() : (title.match(/Theme\s+([A-Za-z])/i)?.[1]?.toUpperCase() || ''));
        return tc === priorThemeCode;
      });

      if (priorExamAtts.length === 0) {
        const sheetEx1 = basicEx1SheetMap && basicEx1SheetMap[student.id];
        if (isBasicEnglishExam && priorThemeCode === 'A' && typeof sheetEx1 === 'number' && !isNaN(sheetEx1)) {
          priorThemePassed = sheetEx1 >= 60;
        } else {
          priorThemePassed = false;
        }
      } else {
        const priorBestScores = {};
        priorExamAtts.forEach(a => {
          const tId = a.test_id || a.Test_id;
          const st = String(a.status || '').toLowerCase();
          if (['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st)) {
            const sc = parseFloat(a.effective_score ?? a.percentage ?? 0);
            if (!priorBestScores[tId] || sc > priorBestScores[tId]) {
              priorBestScores[tId] = sc;
            }
          }
        });
        // Dynamic prior exam count: count actual published exams for prior theme
        const priorPublishedExams = (classTests || []).filter(t => {
          const shell = String(t.shell_code || '');
          const title = String(t.title || '');
          const isEx = t.test_type === 'exam' || /EXAM/i.test(shell) || /EXAM/i.test(title);
          const m = shell.match(/^[0-9]+([A-Za-z])/);
          const tc = getTestThemeCode(t) || (m ? m[1].toUpperCase() : (title.match(/Theme\s+([A-Za-z])/i)?.[1]?.toUpperCase() || ''));
          const isPub = String(t.status || 'PUBLISHED').toUpperCase() === 'PUBLISHED' && !t.deleted_at;
          return isEx && tc === priorThemeCode && isPub;
        });
        const requiredPriorCount = Math.max(1, priorPublishedExams.length);
        const failedPrior = Object.keys(priorBestScores).length < requiredPriorCount || Object.values(priorBestScores).some(sc => sc < 60);
        if (failedPrior) {
          priorThemePassed = false;
        }
      }
    }

    // 2. Prior exam attempts:
    let wBestPct = null;
    let pBestPct = null;
    let examBestPct = null;
    let subE = [];

    if (hasTargetExam) {
      const eAtts = studAtts.filter(a => (a.test_id || a.Test_id) === targetExam.id);
      subE = eAtts.filter(a => ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase()));
      if (subE.length > 0) {
        examBestPct = Math.max(...subE.map(a => parseFloat(a.percentage ?? 0)));
      }
    } else {
      if (wordsTest) {
        const wAtts = studAtts.filter(a => (a.test_id || a.Test_id) === wordsTest.id);
        const subW = wAtts.filter(a => ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase()));
        if (subW.length > 0) {
          wBestPct = Math.max(...subW.map(a => parseFloat(a.percentage ?? 0)));
        }
      }
      if (phrasesTest) {
        const pAtts = studAtts.filter(a => (a.test_id || a.Test_id) === phrasesTest.id);
        const subP = pAtts.filter(a => ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase()));
        if (subP.length > 0) {
          pBestPct = Math.max(...subP.map(a => parseFloat(a.percentage ?? 0)));
        }
      }
    }

    let hasAttempted = false;
    let isAlreadyPassed = false;
    let isFailed = false;
    let avgScore = null;
    let hasTakenWords = false;
    let hasTakenPhrases = false;
    let wordsPassed = false;
    let phrasesPassed = false;

    if (hasTargetExam) {
      const isUnifiedExam = Boolean(
        targetExam?.payload?.is_unified ||
        targetExam?.category === 'unified' ||
        (targetExam?.test_subtype && targetExam.test_subtype.startsWith('UNIFIED')) ||
        (theme?.tasks || []).some(t => t.payload?.is_unified || t.payload?.category === 'phrases' || /PHRASE/i.test(t.shell_code || t.title || ''))
      );

      if (isUnifiedExam) {
        const rawTc = String(theme?.code || targetExam?.payload?.theme_code || 'A').toUpperCase();
        const expW = rawTc === 'B' ? 320 : rawTc === 'C' ? 480 : rawTc === 'D' ? 640 : 160;
        const expP = expW / 4;

        const wordsAtts = subE.filter(a => {
          const fr = String(a.forgiven_reason || '');
          const tQ = Number(a.total_questions || 0);
          if (fr.includes('[SECTION: PHRASES]')) return false;
          return fr.includes('[SECTION: WORDS]') || (tQ > expP && tQ <= expW);
        });
        const phrasesAtts = subE.filter(a => {
          const fr = String(a.forgiven_reason || '');
          const tQ = Number(a.total_questions || 0);
          if (fr.includes('[SECTION: WORDS]')) return false;
          return fr.includes('[SECTION: PHRASES]') || (tQ > 0 && tQ <= expP);
        });
        const fullAtts = subE.filter(a => {
          const fr = String(a.forgiven_reason || '');
          if (fr.includes('[SECTION: WORDS]') || fr.includes('[SECTION: PHRASES]')) return false;
          return Number(a.total_questions || 0) > expW;
        });

        const candidateWords = [];
        wordsAtts.forEach(a => candidateWords.push(parseFloat(a.percentage ?? 0)));
        fullAtts.forEach(a => {
          const wSc = Math.min(expW, Number(a.score || 0));
          candidateWords.push((wSc / expW) * 100);
        });
        if (candidateWords.length > 0) wBestPct = Math.max(...candidateWords);

        const candidatePhrases = [];
        phrasesAtts.forEach(a => candidatePhrases.push(parseFloat(a.percentage ?? 0)));
        fullAtts.forEach(a => {
          if (Number(a.score || 0) > expW) {
            const pSc = Math.min(expP, Number(a.score || 0) - expW);
            candidatePhrases.push((pSc / expP) * 100);
          }
        });
        if (candidatePhrases.length > 0) pBestPct = Math.max(...candidatePhrases);

        hasTakenWords = wBestPct !== null;
        hasTakenPhrases = pBestPct !== null;
        wordsPassed = hasTakenWords && wBestPct >= 60;
        phrasesPassed = hasTakenPhrases && pBestPct >= 60;

        hasAttempted = hasTakenWords || hasTakenPhrases;
        isAlreadyPassed = hasAttempted && wordsPassed && phrasesPassed;
        isFailed = hasAttempted && !isAlreadyPassed;

        if (hasTakenWords && hasTakenPhrases) {
          const wPts = Math.round((wBestPct / 100) * expW);
          const pPts = Math.round((pBestPct / 100) * expP);
          avgScore = Math.round(((wPts + pPts) / (expW + expP)) * 100);
        } else if (hasTakenWords) {
          avgScore = Math.round(wBestPct);
        } else if (hasTakenPhrases) {
          avgScore = Math.round(pBestPct);
        }
      } else {
        const hasTakenExam = examBestPct !== null;
        const examPassed = hasTakenExam && examBestPct >= 60;
        hasAttempted = hasTakenExam;
        isAlreadyPassed = hasAttempted && examPassed;
        isFailed = hasAttempted && !isAlreadyPassed;
        if (hasTakenExam) avgScore = Math.round(examBestPct);
        wordsPassed = examPassed;
        phrasesPassed = examPassed;
        hasTakenWords = hasTakenExam;
        hasTakenPhrases = hasTakenExam;
      }
    } else {
      hasTakenWords = wBestPct !== null;
      hasTakenPhrases = pBestPct !== null;
      wordsPassed = !wordsTest || (hasTakenWords && wBestPct >= 60);
      phrasesPassed = !phrasesTest || (hasTakenPhrases && pBestPct >= 60);

      hasAttempted = (Boolean(wordsTest) && hasTakenWords) || (Boolean(phrasesTest) && hasTakenPhrases);
      isAlreadyPassed = hasAttempted && wordsPassed && phrasesPassed;
      isFailed = hasAttempted && !isAlreadyPassed;

      if (hasTakenWords && hasTakenPhrases) avgScore = Math.round((wBestPct + pBestPct) / 2);
      else if (hasTakenWords) avgScore = Math.round(wBestPct);
      else if (hasTakenPhrases) avgScore = Math.round(pBestPct);
    }

    let isEligible = false;
    let statusLabel = '';
    let statusType = 'neutral';
    let reason = '';

    if (mode === 'normal') {
      // Normal Mode:
      // - Eligible ONLY if NOT yet taken the exam, prerequisites met, and prior theme passed.
      // - Students who passed (>=60%) can retake independently in the student portal (excluded here).
      // - Students who failed (<60%) must attend a Remedial session (excluded here).
      if (!priorThemePassed) {
        isEligible = false;
        statusType = 'danger';
        statusLabel = `Prior Theme ${priorThemeCode} Incomplete`;
        reason = `Must pass Theme ${priorThemeCode} Exams (≥60%) before taking Theme ${theme.code} Exam.`;
      } else if (!prereqMet) {
        isEligible = false;
        statusType = 'danger';
        statusLabel = `Incomplete Tasks (${completedTaskCount}/${activeTasks.length})`;
        reason = `Incomplete prerequisite tasks for Theme ${theme.code}.`;
      } else if (isAlreadyPassed) {
        isEligible = false;
        statusType = 'success';
        statusLabel = `Passed (${avgScore}%) • Retake Allowed`;
        reason = `Passed with ${avgScore}%. Select checkbox to include for a retake exam.`;
      } else if (isFailed) {
        isEligible = false;
        statusType = 'warning';
        statusLabel = `Failed (${avgScore}%) • Needs Remedial`;
        reason = `Exam attempted and score below 60%. Must take Remedial session.`;
      } else {
        isEligible = true;
        statusType = 'success';
        statusLabel = isNonVocab ? 'Exam Ready' : `Tasks Completed (Exam Ready)`;
        reason = isNonVocab ? 'All prerequisite requirements met. Eligible for normal exam.' : `All ${activeTasks.length} prerequisite tasks passed >= 60%. Eligible for normal exam.`;
      }
    } else {
      // Remedial Mode:
      // - Eligible ONLY if prerequisites met AND student previously took exam and scored < 60%.
      // - Students who have not taken the exam must take Normal first.
      // - Students who already passed (>= 60%) retake independently via student portal.
      if (!prereqMet) {
        isEligible = false;
        statusType = 'danger';
        statusLabel = `Incomplete Tasks (${completedTaskCount}/${activeTasks.length})`;
        reason = `Prerequisite tasks must be passed (≥60%) before taking remedial exam.`;
      } else if (!hasAttempted) {
        isEligible = false;
        statusType = 'neutral';
        statusLabel = `Exam Not Attempted (Take Normal First)`;
        reason = `Student has not taken the normal exam yet. Must take normal exam first.`;
      } else if (isAlreadyPassed) {
        isEligible = false;
        statusType = 'success';
        statusLabel = `Passed (${avgScore}%) • Remedial Ineligible`;
        reason = `Student already passed normal exam (>= 60%), ineligible for remedial.`;
      } else if (isFailed) {
        isEligible = true;
        statusType = 'amber';
        const failDetail = (!wordsPassed && !phrasesPassed) ? 'Both Parts' : (!wordsPassed ? 'Words' : 'Phrases');
        statusLabel = `Remedial (${failDetail} Needed)`;
        reason = `Previous score ${avgScore != null ? avgScore : '—'}%. ${failDetail} below passing threshold (60%). Eligible for remedial.`;
      } else {
        isEligible = false;
        statusType = 'neutral';
        statusLabel = `Ineligible for Remedial`;
        reason = `Student does not qualify for remedial session.`;
      }
    }

    results.push({
      student,
      isEligible,
      statusLabel,
      statusType,
      reason,
      avgScore,
      hasAttempted,
      isAlreadyPassed,
      isFailed,
      completedTaskCount,
      completedQuizCount: completedTaskCount, // Backward compatibility
      totalTasks: activeTasks.length,
      totalQuizzes: activeTasks.length, // Backward compatibility
      prereqMet,
      wordsPassed,
      phrasesPassed,
      hasTakenWords,
      hasTakenPhrases,
      wBestPct,
      pBestPct
    });
  });

  return results;
}
