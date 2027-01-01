// TOPS CORE — Vocabulary System (Master Curriculum Matrix)
// Single Source of Truth (SSOT) for all Vocabulary classes across CEC & TOP institutions.
// Dual-Mode Presentation:
// 1. Modal Dialog Mode: openVocabularySystemModal / openAutoGenerateModal
// 2. Full-Page View Mode: renderVocabularySystemPage (Curriculum Management #class-hub)

import {
  fetchInstitutions,
  fetchVaultWords,
  autoGenerateTestsHierarchy,
  updateClassTestsConfig,
  fetchClassTestSettings,
  saveClassTestSettings,
  resolveProgramVocabDefaults,
  clearAdminCache,
  adminFetchAll,
  escapeHtml,
  showToast
} from '../api.js?v=20270101_v735';
import { getSupabase } from '../supabase.js?v=20270101_v735';
import { getSvgIcon } from '../svg-icons.js?v=20270101_v735';
import { isVocabularyClass } from '../grading.js?v=20270101_v735';

// Canonical list of Vocabulary Classes in TopsCore
const KNOWN_VOCAB_CLASSES = [
  { code: 'CAMP-1VOCAB', name: 'Camp 1st Vocabulary', institution: 'CEC', program: 'Camp', levelNumber: 1, levelLabel: '1st', hasPhrases: true },
  { code: 'CAMP-2VOCAB', name: 'Camp 2nd Vocabulary', institution: 'CEC', program: 'Camp', levelNumber: 2, levelLabel: '2nd', hasPhrases: false }, // 100% Words Only (DECISION-083)
  { code: 'CAMP-3VOCAB', name: 'Camp 3rd Vocabulary', institution: 'CEC', program: 'Camp', levelNumber: 3, levelLabel: '3rd', hasPhrases: true },
  { code: 'EVNK-VOCAB',  name: 'Evnikom Vocabulary',  institution: 'TOP', program: 'Evnikom', levelNumber: 0, levelLabel: '0',   hasPhrases: false }, // Level 0 Words-Only
  { code: 'SHRT-VOCAB',  name: 'Sheraton Vocabulary', institution: 'TOP', program: 'Sheraton', levelNumber: 0, levelLabel: '0',   hasPhrases: false }, // Level 0 Words-Only
  { code: 'TPTC-VOCAB',  name: 'Tamata Vocabulary',   institution: 'TOP', program: 'Tamata', levelNumber: 0, levelLabel: '0',   hasPhrases: false }  // Level 0 Words-Only
];

/**
 * Loads metadata and active configuration for all vocabulary classes
 */
async function loadAllVocabClassesData() {
  const sb = await getSupabase();
  const [allClasses, allLevels, institutions, programs, allVaultWords, tpaRes] = await Promise.all([
    adminFetchAll('classes', 'id, name, code, is_active, program_id, level_id, institution_id, deleted_at').catch(() => []),
    adminFetchAll('levels', 'id, name, level_number').catch(() => []),
    fetchInstitutions().catch(() => []),
    adminFetchAll('programs', 'id, name, code, institution_id').catch(() => []),
    fetchVaultWords({ limit: 10000 }).catch(() => []),
    sb.from('theme_program_assignments').select('theme_code, program_id, target_level').eq('is_active', true).then(r => r.data || []).catch(() => [])
  ]);
  const tpaRows = Array.isArray(tpaRes) ? tpaRes : [];

  const levelMap = new Map((allLevels || []).map(l => [l.id, l]));
  const instMap = new Map((institutions || []).map(i => [i.id, i]));
  const progMap = new Map((programs || []).map(p => [p.id, p]));

  // Match database classes with vocabulary modality
  const vocabClasses = (allClasses || []).filter(c => !c.deleted_at && isVocabularyClass(c));

  const enriched = [];
  for (const kc of KNOWN_VOCAB_CLASSES) {
    const matched = vocabClasses.find(c => {
      const cCode = String(c.code || '').toUpperCase();
      const cName = String(c.name || '').toLowerCase();
      return cCode === kc.code || cName.includes(kc.name.toLowerCase()) || (kc.code.includes('CAMP-1') && cCode.includes('1VOCAB'));
    }) || vocabClasses.find(c => String(c.name || '').toLowerCase() === kc.name.toLowerCase());

    const classId = matched ? matched.id : null;
    const progDef = resolveProgramVocabDefaults(kc.code);
    let settings = {
      ...progDef,
      taskQuestionOrder: 'random',
      examQuestionOrder: 'random',
      wordsTaskQuestions: 'ALL',
      phrasesTaskQuestions: 'ALL',
      wordsTaskDur: 7,
      phrasesTaskDur: 4,
      wordsExamQuestions: 'ALL',
      phrasesExamQuestions: 'ALL',
      wordsExamDur: 27,
      phrasesExamDur: 7
    };

    if (classId) {
      try {
        const fetched = await fetchClassTestSettings(classId);
        if (fetched) {
          settings = { ...settings, ...fetched };
          // Ensure default is strictly 'ALL' unless explicitly saved as custom
          if (!fetched.wordsTaskQuestionsCustom) settings.wordsTaskQuestions = 'ALL';
          if (!fetched.phrasesTaskQuestionsCustom) settings.phrasesTaskQuestions = 'ALL';
          if (!fetched.wordsExamQuestionsCustom) settings.wordsExamQuestions = 'ALL';
          if (!fetched.phrasesExamQuestionsCustom) settings.phrasesExamQuestions = 'ALL';
        }
      } catch (_) {}
    }

    // Compute available themes for this class from cached vocabulary_vault + theme_program_assignments
    const programId = matched?.program_id || null;
    const tpaForLevel = tpaRows.filter(a => Number(a.target_level) === Number(kc.levelNumber));
    const myThemes = new Set(tpaForLevel.filter(a => String(a.program_id) === String(programId)).map(a => String(a.theme_code || '').toUpperCase()));
    const claimedByOthers = new Set(tpaForLevel.filter(a => String(a.program_id) !== String(programId)).map(a => String(a.theme_code || '').toUpperCase()));
    const themeMap = new Map();
    const topicWordsCount = new Map();
    const topicPhrasesCount = new Map();
    const themeWordsCount = new Map();
    const themePhrasesCount = new Map();

    for (const w of (allVaultWords || [])) {
      if (Number(w.target_level) !== Number(kc.levelNumber)) continue;
      if (w.program_id && programId && String(w.program_id) !== String(programId)) continue;
      const tc = String(w.theme_code || '').trim().toUpperCase();
      if (!tc) continue;
      if (myThemes.size > 0 && !myThemes.has(tc)) continue;
      if (myThemes.size === 0 && claimedByOthers.size > 0 && claimedByOthers.has(tc)) continue;
      if (!themeMap.has(tc)) {
        themeMap.set(tc, {
          code: tc,
          displayCode: kc.levelNumber === 0 ? `0${tc}` : tc,
          name: String(w.theme || `Theme ${tc}`).trim()
        });
      }
      const wt = String(w.word_type || '').toLowerCase();
      const isPhrase = ['expression', 'idiom', 'proverb', 'phrase'].includes(wt) || w.category === 'phrases';
      const topCode = String(w.topic_code || '').trim().toUpperCase();
      if (isPhrase) {
        themePhrasesCount.set(tc, (themePhrasesCount.get(tc) || 0) + 1);
        if (topCode) topicPhrasesCount.set(topCode, (topicPhrasesCount.get(topCode) || 0) + 1);
      } else {
        themeWordsCount.set(tc, (themeWordsCount.get(tc) || 0) + 1);
        if (topCode) topicWordsCount.set(topCode, (topicWordsCount.get(topCode) || 0) + 1);
      }
    }
    const themes = Array.from(themeMap.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }));
    const avgOfMap = (m, fallback) => {
      const vals = Array.from(m.values()).filter(n => n > 0);
      return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : fallback;
    };
    const vaultWordsPerTask = avgOfMap(topicWordsCount, 20);
    const vaultPhrasesPerTask = avgOfMap(topicPhrasesCount, 10);
    const vaultWordsPerExam = avgOfMap(themeWordsCount, kc.hasPhrases ? 30 : 20);
    const vaultPhrasesPerExam = avgOfMap(themePhrasesCount, 10);

    const taskWordsCounts = Array.from(topicWordsCount.values()).filter(n => n > 0);
    const taskPhrasesCounts = Array.from(topicPhrasesCount.values()).filter(n => n > 0);
    const isCumulativeExam = Number(kc.levelNumber) > 0;
    const examWordsCounts = [];
    const examPhrasesCounts = [];
    let cumW = 0;
    let cumP = 0;
    for (const th of themes) {
      const wCnt = themeWordsCount.get(th.code) || 0;
      const pCnt = themePhrasesCount.get(th.code) || 0;
      if (isCumulativeExam) {
        cumW += wCnt;
        cumP += pCnt;
        if (cumW > 0) examWordsCounts.push(cumW);
        if (cumP > 0) examPhrasesCounts.push(cumP);
      } else {
        if (wCnt > 0) examWordsCounts.push(wCnt);
        if (pCnt > 0) examPhrasesCounts.push(pCnt);
      }
    }

    enriched.push({
      ...kc,
      id: classId,
      vaultWordsPerTask,
      vaultPhrasesPerTask,
      vaultWordsPerExam,
      vaultPhrasesPerExam,
      taskWordsCounts,
      taskPhrasesCounts,
      examWordsCounts,
      examPhrasesCounts,
      rawClass: matched || null,
      programId,
      institutionId: matched?.institution_id || null,
      themes,
      settings
    });
  }

  return { enriched, institutions, programs, levels: allLevels };
}

/**
 * Builds the Master Matrix HTML markup
 */
function buildMatrixHtml(vocabClasses, activeClassId, isAllUnlocked = false, filterClassId = null) {
  const formatDurationPreview = (counts, pace, isCustom, customQ) => {
    const p = Math.max(1, Number(pace) || 10);
    if (isCustom) {
      const n = Math.max(1, parseInt(customQ, 10) || 10);
      return `${Math.max(1, Math.ceil((n * p) / 60))}m`;
    }
    const valid = (Array.isArray(counts) ? counts : []).filter(n => n > 0);
    if (valid.length === 0) return '—';
    const uniqueDurs = Array.from(new Set(valid.map(n => Math.max(1, Math.ceil((n * p) / 60))))).sort((a, b) => a - b);
    return uniqueDurs.map(d => `${d}m`).join(' / ');
  };

  let rowsHtml = '';
  const classesToRender = filterClassId
    ? vocabClasses.filter(c => String(c.id) === String(filterClassId))
    : vocabClasses;

  const getProgBadge = (prog) => {
    return `<span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:var(--fw-strong);">${escapeHtml(prog || '—')}</span>`;
  };

  classesToRender.forEach(c => {
    const isThisActive = isAllUnlocked || (activeClassId && String(c.id) === String(activeClassId));
    const instBadge = `<span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:var(--fw-strong);">${escapeHtml(c.institution)}</span>`;

    const progBadge = getProgBadge(c.program);
    const levelBadge = `<span style="color:var(--admin-text-muted, #94a3b8); font-size:12px; font-weight:var(--fw-strong); font-variant-numeric:tabular-nums;">${escapeHtml(c.levelLabel)}</span>`;

    const statusBadge = isThisActive
      ? '<span style="color:var(--grade-a); font-size:12px; font-weight:var(--fw-strong); white-space:nowrap;">ACTIVE</span>'
      : `<button type="button" class="btn btn-ghost btn-sm btn-unlock-row" data-class-id="${c.id}" style="font-size:12px; padding:0 10px; height:30px; color:var(--admin-text-muted, #94a3b8); border:1px solid rgba(255,255,255,0.12); border-radius:10px; cursor:pointer; white-space:nowrap;" title="Unlock this class for editing">${getSvgIcon('lock', 12)} LOCKED</button>`;

    const s = c.settings || {};
    const taskReps = s.taskRepetitions === 14 ? 3 : (s.taskRepetitions || 3);

    // Helper for input generator
    const makeInput = (field, val, type = 'number', width = '46px', suffix = '', extra = '') => {
      if (!isThisActive) {
        return `<span style="font-weight:var(--fw-strong, 600); color:#0f172a; font-size:12px; font-variant-numeric:tabular-nums;">${escapeHtml(String(val))}${suffix}</span>`;
      }
      return `
        <div class="wiz-tbl-input-wrap" style="display:inline-flex; align-items:center; justify-content:center; gap:2px; max-width:100%;">
          <input type="${type}" class="form-control form-control-sm matrix-input" data-class-id="${c.id}" data-field="${field}" value="${escapeHtml(String(val))}" style="height:30px !important; width:${width}; max-width:100%; min-width:0; font-size:12px; font-weight:var(--fw-strong, 600); text-align:center; background:#f1f5f9; border:none; border-radius:10px; color:#0f172a; padding:0 3px; box-shadow:inset 0 2px 4px rgba(15,23,42,0.08);" ${extra} />
          ${suffix ? `<span style="font-size:12px; font-weight:var(--fw-strong, 600); color:#475569;">${suffix}</span>` : ''}
        </div>
      `;
    };

    const makeSelect = (field, currentVal, options) => {
      const opt = options.find(o => o.value === currentVal);
      const label = opt ? opt.label : currentVal;
      if (!isThisActive) {
        return `<span style="font-size:12px; font-weight:var(--fw-strong, 600); color:#0f172a;">${escapeHtml(label)}</span>`;
      }
      return `
        <select class="form-control form-control-sm matrix-select" data-class-id="${c.id}" data-field="${field}" style="height:30px !important; width:100%; min-width:0; font-size:12px; font-weight:var(--fw-strong, 600); background:#f1f5f9; border:none; border-radius:10px; color:#0f172a; padding:0 6px; box-shadow:inset 0 2px 4px rgba(15,23,42,0.08);">
          ${options.map(o => `<option value="${o.value}" ${o.value === currentVal ? 'selected' : ''} style="background:#ffffff; color:#0f172a;">${escapeHtml(o.label)}</option>`).join('')}
        </select>
      `;
    };

    const answerModeOptions = [
      { value: 'spoken', label: 'Spoken Module' },
      { value: 'selection', label: 'Recognition Module' },
      { value: 'written', label: 'Written Module' },
      { value: 'mixed', label: 'Mixed (Hybrid)' }
    ];

    const orderOptions = [
      { value: 'random', label: 'Random' },
      { value: 'sequential', label: 'Sequential' }
    ];

    const rowBg = isThisActive ? 'background:#ffffff;' : '';
    const tdBase = 'padding:4px 4px; min-height:30px; vertical-align:middle; white-space:normal; word-break:break-word; overflow-wrap:anywhere; line-height:1.2;';

    // 1. Words Task Row
    rowsHtml += `
      <tr class="matrix-row ${isThisActive ? 'row-active' : 'row-locked'}" data-class-id="${c.id}" data-vault-q="${c.vaultWordsPerTask || 20}" style="${rowBg} border-bottom:1px solid rgba(255,255,255,0.06);">
        <td style="${tdBase} text-align:center;">${instBadge}</td>
        <td style="${tdBase} text-align:center;">${progBadge}</td>
        <td style="${tdBase} text-align:center;">${levelBadge}</td>
        <td class="super-hdr-divider" style="${tdBase} font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--task-color, #6ce615); font-weight:var(--fw-strong); font-size:12px;">TASK</span></td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:var(--fw-strong); font-size:12px;">WORD</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskRepetitions', taskReps, 'number', '40px', '', 'min="1" max="7"')}</td>
        <td style="${tdBase}">${makeSelect('wordsTaskAnswer', s.wordsTaskAnswer || 'spoken', answerModeOptions)}</td>
        <td style="${tdBase} text-align:center;">${makeSelect('taskQuestionOrder', s.taskQuestionOrder || 'random', orderOptions)}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsTaskPace', s.wordsTaskPace || 10, 'number', '38px', 's', 'min="5" max="60"')}</td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--quad-c); font-size:12px; font-weight:var(--fw-strong);">${formatDurationPreview(c.taskWordsCounts, s.wordsTaskPace || 10, Boolean(s.wordsTaskQuestionsCustom), s.wordsTaskQuestions)}</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskMinScore', s.taskMinScore || 60, 'number', '40px', '%', 'min="1" max="100"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('wordsTaskQuestions', s.wordsTaskQuestions || 'ALL', 'text', '46px')}</td>
        <td style="${tdBase} text-align:center;">${statusBadge}</td>
      </tr>
    `;

    // 2. Phrases Task Row (Omitted for Camp 2nd Vocab / Words-Only)
    if (c.hasPhrases) {
      rowsHtml += `
        <tr class="matrix-row ${isThisActive ? 'row-active' : 'row-locked'}" data-class-id="${c.id}" data-vault-q="${c.vaultPhrasesPerTask || 10}" style="${rowBg} border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="${tdBase} text-align:center;">${instBadge}</td>
          <td style="${tdBase} text-align:center;">${progBadge}</td>
          <td style="${tdBase} text-align:center;">${levelBadge}</td>
          <td class="super-hdr-divider" style="${tdBase} font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--task-color, #6ce615); font-weight:var(--fw-strong); font-size:12px;">TASK</span></td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:var(--fw-strong); font-size:12px;">PHRASE</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskRepetitions', taskReps, 'number', '40px', '', 'min="1" max="7"')}</td>
          <td style="${tdBase}">${makeSelect('phrasesTaskAnswer', s.phrasesTaskAnswer || 'spoken', answerModeOptions)}</td>
          <td style="${tdBase} text-align:center;">${makeSelect('taskQuestionOrder', s.taskQuestionOrder || 'random', orderOptions)}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesTaskPace', s.phrasesTaskPace || 20, 'number', '38px', 's', 'min="5" max="60"')}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--quad-b); font-size:12px; font-weight:var(--fw-strong);">${formatDurationPreview(c.taskPhrasesCounts, s.phrasesTaskPace || 20, Boolean(s.phrasesTaskQuestionsCustom), s.phrasesTaskQuestions)}</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskMinScore', s.taskMinScore || 60, 'number', '40px', '%', 'min="1" max="100"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('phrasesTaskQuestions', s.phrasesTaskQuestions || 'ALL', 'text', '46px')}</td>
          <td style="${tdBase} text-align:center;">${statusBadge}</td>
        </tr>
      `;
    }

    // 3. Words Exam Row
    rowsHtml += `
      <tr class="matrix-row ${isThisActive ? 'row-active' : 'row-locked'}" data-class-id="${c.id}" data-vault-q="${c.vaultWordsPerExam || (c.hasPhrases ? 30 : 20)}" style="${rowBg} border-bottom:1px solid rgba(255,255,255,0.06);">
        <td style="${tdBase} text-align:center;">${instBadge}</td>
        <td style="${tdBase} text-align:center;">${progBadge}</td>
        <td style="${tdBase} text-align:center;">${levelBadge}</td>
        <td class="super-hdr-divider" style="${tdBase} font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--exam-color, #ef4444); font-weight:var(--fw-strong); font-size:12px;">EXAM</span></td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:var(--fw-strong); font-size:12px;">WORD</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:#64748b; font-size:12px; font-weight:var(--fw-strong);">1x (Final)</span></td>
        <td style="${tdBase}">${makeSelect('wordsExamAnswer', s.wordsExamAnswer || 'spoken', answerModeOptions)}</td>
        <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions)}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsExamPace', s.wordsExamPace || 10, 'number', '38px', 's', 'min="5" max="60"')}</td>
        <td style="${tdBase} text-align:center;"><span style="color:#ef4444; font-size:12px; font-weight:var(--fw-strong);">${formatDurationPreview(c.examWordsCounts, s.wordsExamPace || 10, Boolean(s.wordsExamQuestionsCustom), s.wordsExamQuestions)}</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '40px', '%', 'min="1" max="100"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('wordsExamQuestions', s.wordsExamQuestions || 'ALL', 'text', '46px')}</td>
        <td style="${tdBase} text-align:center;">${statusBadge}</td>
      </tr>
    `;

    // 4. Phrases Exam Row (Omitted for Camp 2nd Vocab / Words-Only)
    if (c.hasPhrases) {
      rowsHtml += `
        <tr class="matrix-row ${isThisActive ? 'row-active' : 'row-locked'}" data-class-id="${c.id}" data-vault-q="${c.vaultPhrasesPerExam || 10}" style="${rowBg} border-bottom:1px solid rgba(255,255,255,0.06);">
          <td style="${tdBase} text-align:center;">${instBadge}</td>
          <td style="${tdBase} text-align:center;">${progBadge}</td>
          <td style="${tdBase} text-align:center;">${levelBadge}</td>
          <td class="super-hdr-divider" style="${tdBase} font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--exam-color, #ef4444); font-weight:var(--fw-strong); font-size:12px;">EXAM</span></td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:var(--fw-strong); font-size:12px;">PHRASE</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:#64748b; font-size:12px; font-weight:var(--fw-strong);">1x (Final)</span></td>
          <td style="${tdBase}">${makeSelect('phrasesExamAnswer', s.phrasesExamAnswer || 'selection', answerModeOptions)}</td>
          <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions)}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesExamPace', s.phrasesExamPace || 10, 'number', '38px', 's', 'min="5" max="60"')}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--quad-b); font-size:12px; font-weight:var(--fw-strong);">${formatDurationPreview(c.examPhrasesCounts, s.phrasesExamPace || 10, Boolean(s.phrasesExamQuestionsCustom), s.phrasesExamQuestions)}</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '40px', '%', 'min="1" max="100"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('phrasesExamQuestions', s.phrasesExamQuestions || 'ALL', 'text', '46px')}</td>
          <td style="${tdBase} text-align:center;">${statusBadge}</td>
        </tr>
      `;
    }

    // 5. Words Remedial Row
    const remWinHrs = Math.max(1, Math.round((s.remedialWindowMinutes || 1440) / 60));
    rowsHtml += `
      <tr class="matrix-row ${isThisActive ? 'row-active' : 'row-locked'}" data-class-id="${c.id}" data-vault-q="${c.vaultWordsPerExam || (c.hasPhrases ? 30 : 20)}" style="${rowBg} border-bottom:1px solid rgba(255,255,255,0.06);">
        <td style="${tdBase} text-align:center;">${instBadge}</td>
        <td style="${tdBase} text-align:center;">${progBadge}</td>
        <td style="${tdBase} text-align:center;">${levelBadge}</td>
        <td class="super-hdr-divider" style="${tdBase} font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--grade-c); font-weight:var(--fw-strong); font-size:12px;">REMEDIAL</span></td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:var(--fw-strong); font-size:12px;">WORD</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:var(--grade-c); font-size:12px; font-weight:var(--fw-strong);">${s.remedialMaxFails || 3}x / ${s.remedialCooldownMinutes || 60}m</span></td>
        <td style="${tdBase}">${makeSelect('wordsRemedialAnswer', s.wordsRemedialAnswer || 'spoken', answerModeOptions)}</td>
        <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions)}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsRemedialPace', s.wordsRemedialPace || 5, 'number', '38px', 's', 'min="1" max="60"')}</td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--grade-c); font-size:12px; font-weight:var(--fw-strong);">${remWinHrs}h win</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '40px', '%', 'min="1" max="100"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:var(--fw-strong);">${escapeHtml(s.wordsRemedialQuestions || 'ALL')}</span></td>
        <td style="${tdBase} text-align:center;">${statusBadge}</td>
      </tr>
    `;

    // 6. Phrases Remedial Row (Omitted for Words-Only)
    if (c.hasPhrases) {
      rowsHtml += `
        <tr class="matrix-row ${isThisActive ? 'row-active' : 'row-locked'}" data-class-id="${c.id}" data-vault-q="${c.vaultPhrasesPerExam || 10}" style="${rowBg} border-bottom:1.5px solid rgba(255,255,255,0.12);">
          <td style="${tdBase} text-align:center;">${instBadge}</td>
          <td style="${tdBase} text-align:center;">${progBadge}</td>
          <td style="${tdBase} text-align:center;">${levelBadge}</td>
          <td class="super-hdr-divider" style="${tdBase} font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--grade-c); font-weight:var(--fw-strong); font-size:12px;">REMEDIAL</span></td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:var(--fw-strong); font-size:12px;">PHRASE</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:var(--grade-c); font-size:12px; font-weight:var(--fw-strong);">${s.remedialMaxFails || 3}x / ${s.remedialCooldownMinutes || 60}m</span></td>
          <td style="${tdBase}">${makeSelect('phrasesRemedialAnswer', s.phrasesRemedialAnswer || 'spoken', answerModeOptions)}</td>
          <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions)}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesRemedialPace', s.phrasesRemedialPace || 10, 'number', '38px', 's', 'min="1" max="60"')}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--grade-c); font-size:12px; font-weight:var(--fw-strong);">${remWinHrs}h win</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '40px', '%', 'min="1" max="100"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:var(--fw-strong);">${escapeHtml(s.phrasesRemedialQuestions || 'ALL')}</span></td>
          <td style="${tdBase} text-align:center;">${statusBadge}</td>
        </tr>
      `;
    }
  });

  return `
    <div class="table-wrap vocab-matrix-wrap" style="overflow-x:hidden !important; overflow-y:auto !important; width:100%; border:none; border-radius:0; background:#ffffff;">
      <style>
        .vocab-matrix-wrap {
          overflow-x: hidden !important;
          overflow-y: auto !important;
          width: 100% !important;
          box-sizing: border-box !important;
        }
        .vocab-matrix-table {
          width: 100% !important;
          max-width: 100% !important;
          table-layout: fixed !important;
          border-collapse: collapse !important;
        }
        .vocab-matrix-table td,
        .vocab-matrix-table th {
          overflow: visible !important;
          text-overflow: clip !important;
          white-space: normal !important;
          word-break: normal !important;
          overflow-wrap: break-word !important;
          padding: 4px 4px !important;
          line-height: 1.2 !important;
          box-sizing: border-box !important;
        }
        .vocab-matrix-table tbody tr,
        .vocab-matrix-table tbody td {
          min-height: 40px !important;
          height: auto !important;
          vertical-align: middle !important;
        }
      </style>
      <table class="table vocab-matrix-table datagrid-table" style="width:100%; max-width:100%; table-layout:fixed !important; border-collapse:collapse; font-size:12px;">
        <colgroup>
          <col style="width:4.5%;" />
          <col style="width:5.5%;" />
          <col style="width:4%;" />
          <col style="width:11.5%;" />
          <col style="width:6%;" />
          <col style="width:6%;" />
          <col style="width:6.5%;" />
          <col style="width:12%;" />
          <col style="width:7.5%;" />
          <col style="width:5.5%;" />
          <col style="width:10.5%;" />
          <col style="width:6%;" />
          <col style="width:6%;" />
          <col style="width:8.5%;" />
        </colgroup>
        <thead class="datagrid-thead has-super-headers" style="position:sticky; top:0; z-index:10; background:var(--hdr-dark, #111111);">
          <tr class="datagrid-super-header-row" style="height:30px;">
            <th colspan="4" class="super-hdr super-hdr-divider wiz-grp-id" style="text-align:center; font-weight:var(--fw-strong); font-size:12px; text-transform:uppercase;">CURRICULUM IDENTITY</th>
            <th colspan="3" class="super-hdr super-hdr-divider wiz-grp-struct" style="text-align:center; font-weight:var(--fw-strong); font-size:12px; text-transform:uppercase;">TEST STRUCTURE</th>
            <th colspan="5" class="super-hdr super-hdr-divider wiz-grp-rules" style="text-align:center; font-weight:var(--fw-strong); font-size:12px; text-transform:uppercase;">RULES &amp; TIMING</th>
            <th colspan="1" class="super-hdr super-hdr-divider wiz-grp-content" style="text-align:center; font-weight:var(--fw-strong); font-size:12px; text-transform:uppercase;">CONTENT</th>
            <th colspan="1" class="super-hdr wiz-grp-gov" style="text-align:center; font-weight:var(--fw-strong); font-size:12px; text-transform:uppercase;">GOVERNANCE</th>
          </tr>
          <tr class="datagrid-sub-header-row" style="min-height:30px;">
            <th class="wiz-grp-id" style="text-align:center; font-size:12px; text-transform:uppercase;">INST</th>
            <th class="wiz-grp-id" style="text-align:center; font-size:12px; text-transform:uppercase;">PROG</th>
            <th class="wiz-grp-id" style="text-align:center; font-size:12px; text-transform:uppercase;">LVL</th>
            <th class="super-hdr-divider wiz-grp-id" style="text-align:left; font-size:12px; text-transform:uppercase;">CLASS</th>
            <th class="wiz-grp-struct" style="text-align:center; font-size:12px; text-transform:uppercase;">TYPE</th>
            <th class="wiz-grp-struct" style="text-align:center; font-size:12px; text-transform:uppercase;">FORMAT</th>
            <th class="super-hdr-divider wiz-grp-struct" style="text-align:center; font-size:12px; text-transform:uppercase;">REPS</th>
            <th class="wiz-grp-rules" style="text-align:left; font-size:12px; text-transform:uppercase;">MODULE</th>
            <th class="wiz-grp-rules" style="text-align:center; font-size:12px; text-transform:uppercase;">ORDER</th>
            <th class="wiz-grp-rules" style="text-align:center; font-size:12px; text-transform:uppercase;">DUR / Q</th>
            <th class="wiz-grp-rules" style="text-align:center; font-size:12px; text-transform:uppercase;">DURATION</th>
            <th class="super-hdr-divider wiz-grp-rules" style="text-align:center; font-size:12px; text-transform:uppercase;">PASS</th>
            <th class="super-hdr-divider wiz-grp-content" style="text-align:center; font-size:12px; text-transform:uppercase;">QUEST</th>
            <th class="wiz-grp-gov" style="text-align:center; font-size:12px; text-transform:uppercase;">STATUS</th>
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
 * Extracts form values for a given class ID
 */
function readMatrixInputs(rootEl, classId) {
  const inputs = rootEl.querySelectorAll(`.matrix-input[data-class-id="${classId}"], .matrix-select[data-class-id="${classId}"]`);
  const values = {};
  inputs.forEach(inp => {
    const field = inp.dataset.field;
    if (field) {
      values[field] = inp.value;
    }
  });

  return {
    taskRepetitions: Math.max(1, parseInt(values.taskRepetitions, 10) || 3),
    taskMinScore: Math.min(100, Math.max(1, parseInt(values.taskMinScore, 10) || 60)),
    examMinScore: Math.min(100, Math.max(1, parseInt(values.examMinScore, 10) || 60)),
    taskQuestionOrder: values.taskQuestionOrder === 'sequential' ? 'sequential' : 'random',
    examQuestionOrder: values.examQuestionOrder === 'sequential' ? 'sequential' : 'random',
    examNoBacktrack: true,
    remedialNoBacktrack: true,
    wordsTaskQuestions: String(values.wordsTaskQuestions || 'ALL').toUpperCase() === 'ALL' ? 'ALL' : (values.wordsTaskQuestions || 'ALL'),
    wordsTaskQuestionsCustom: Boolean(values.wordsTaskQuestions && String(values.wordsTaskQuestions).toUpperCase() !== 'ALL'),
    phrasesTaskQuestions: String(values.phrasesTaskQuestions || 'ALL').toUpperCase() === 'ALL' ? 'ALL' : (values.phrasesTaskQuestions || 'ALL'),
    phrasesTaskQuestionsCustom: Boolean(values.phrasesTaskQuestions && String(values.phrasesTaskQuestions).toUpperCase() !== 'ALL'),
    wordsTaskAnswer: values.wordsTaskAnswer || 'spoken',
    phrasesTaskAnswer: values.phrasesTaskAnswer || 'spoken',
    wordsTaskPace: parseInt(values.wordsTaskPace, 10) || 10,
    phrasesTaskPace: parseInt(values.phrasesTaskPace, 10) || 20,
    wordsTaskDur: parseInt(values.wordsTaskDur, 10) || 7,
    phrasesTaskDur: parseInt(values.phrasesTaskDur, 10) || 4,
    wordsExamQuestions: String(values.wordsExamQuestions || 'ALL').toUpperCase() === 'ALL' ? 'ALL' : (values.wordsExamQuestions || 'ALL'),
    wordsExamQuestionsCustom: Boolean(values.wordsExamQuestions && String(values.wordsExamQuestions).toUpperCase() !== 'ALL'),
    phrasesExamQuestions: String(values.phrasesExamQuestions || 'ALL').toUpperCase() === 'ALL' ? 'ALL' : (values.phrasesExamQuestions || 'ALL'),
    phrasesExamQuestionsCustom: Boolean(values.phrasesExamQuestions && String(values.phrasesExamQuestions).toUpperCase() !== 'ALL'),
    wordsExamAnswer: values.wordsExamAnswer || 'spoken',
    phrasesExamAnswer: values.phrasesExamAnswer || 'selection',
    wordsExamPace: parseInt(values.wordsExamPace, 10) || 10,
    phrasesExamPace: parseInt(values.phrasesExamPace, 10) || 10,
    wordsExamDur: parseInt(values.wordsExamDur, 10) || 27,
    phrasesExamDur: parseInt(values.phrasesExamDur, 10) || 7
  };
}

/**
 * 1. FULL-PAGE VIEW MODE
 * Renders the master matrix directly into #admin-content-area (Curriculum Management #class-hub)
 */
export async function renderVocabularySystemPage(container, options = {}) {
  if (!container) return;

  container.innerHTML = `
    <div id="vocabulary-system-page-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; height:100%; box-sizing:border-box;">
      <div class="topscore-loading-center" style="min-height: 200px !important;">
        <div class="spinner"></div>
        <p class="loading-text">Loading Vocabulary System Matrix...</p>
      </div>
    </div>
  `;

  try {
    const { enriched: vocabClasses } = await loadAllVocabClassesData();
    const cecVocabClasses = vocabClasses.filter(c => String(c.institution || '').toUpperCase() === 'CEC');
    const topVocabClasses = vocabClasses.filter(c => String(c.institution || '').toUpperCase() === 'TOP');
    const globalTenant = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
    let activeVocabTenant = (globalTenant === 'CEC' || globalTenant === 'TOP')
      ? globalTenant
      : (window._classesHubActiveTenant || 'CEC');
    const initialList = activeVocabTenant === 'CEC' ? cecVocabClasses : topVocabClasses;
    let currentActiveClassId = (options.explicitClassId && initialList.some(c => String(c.id) === String(options.explicitClassId)))
      ? options.explicitClassId
      : (initialList[0]?.id || null);
    let isAllUnlocked = false;

    const render = () => {
      const pageContainer = document.getElementById('vocabulary-system-page-container');
      if (!pageContainer) return;

      const curGlobalTenant = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
      if (curGlobalTenant === 'CEC' || curGlobalTenant === 'TOP') {
        activeVocabTenant = curGlobalTenant;
      }
      const filteredVocabClasses = activeVocabTenant === 'CEC' ? cecVocabClasses : topVocabClasses;
      if (!filteredVocabClasses.some(c => String(c.id) === String(currentActiveClassId))) {
        currentActiveClassId = filteredVocabClasses[0]?.id || null;
      }
      const activeClass = filteredVocabClasses.find(c => String(c.id) === String(currentActiveClassId)) || filteredVocabClasses[0];

      window._switchVocabSystemTenant = (tenant) => {
        if (activeVocabTenant === tenant) return;
        activeVocabTenant = tenant;
        window._classesHubActiveTenant = tenant;
        const nextList = tenant === 'CEC' ? cecVocabClasses : topVocabClasses;
        currentActiveClassId = nextList[0]?.id || null;
        isAllUnlocked = false;
        render();
      };

      if (typeof window.setTopbarTabs === 'function' && typeof window.switchCurriculumTab !== 'function') {
        const vocabTenantTabs = [
          {
            id: 'CEC',
            label: 'CEC',
            icon: getSvgIcon('book', 14),
            val: cecVocabClasses.length,
            valColor: '#ef4444'
          },
          {
            id: 'TOP',
            label: 'TOP',
            icon: getSvgIcon('award', 14),
            val: topVocabClasses.length,
            valColor: 'var(--quad-c)'
          }
        ];
        const visibleTabs = curGlobalTenant === 'ALL'
          ? vocabTenantTabs
          : vocabTenantTabs.filter(t => t.id === curGlobalTenant);
        window.setTopbarTabs(visibleTabs, activeVocabTenant, 'window._switchVocabSystemTenant');
      }

      // Strict Top Element Invariant: Direct Ceiling Docking (Zero floating sub-header bar above table)
      pageContainer.innerHTML = buildMatrixHtml(filteredVocabClasses, currentActiveClassId, isAllUnlocked);

      // Wire Unlock Row triggers
      pageContainer.querySelectorAll('.btn-unlock-row').forEach(btn => {
        btn.onclick = () => {
          currentActiveClassId = btn.dataset.classId;
          isAllUnlocked = false;
          render();
        };
      });

      // Wire Live Duration Auto-Calculation (supports 'ALL' via row's data-vault-q)
      pageContainer.querySelectorAll('.matrix-input').forEach(inp => {
        inp.addEventListener('input', () => {
          const targetRow = inp.closest('tr');
          if (!targetRow) return;
          const rawQ = String(targetRow.querySelector('[data-field$="Questions"]')?.value || 'ALL').trim().toUpperCase();
          const vaultFallback = parseInt(targetRow.dataset.vaultQ, 10) || 20;
          const qVal = rawQ === 'ALL' ? vaultFallback : (parseInt(rawQ, 10) || vaultFallback);
          const pVal = parseInt(targetRow.querySelector('[data-field$="Pace"]')?.value, 10) || 10;
          const durInput = targetRow.querySelector('[data-field$="Dur"]');
          if (durInput && qVal && pVal) {
            durInput.value = Math.max(1, Math.ceil((qVal * pVal) / 60));
          }
        });
      });

      // Sub Panel Monopoly for Status & Actions (AGENTS.md §0.2.3)
      const tenantPillHtml = curGlobalTenant === 'ALL' ? `
        <div style="display:inline-flex; align-items:center; gap:2px; background:var(--admin-input-bg, rgba(255,255,255,0.05)); border:1px solid var(--admin-border-subtle, rgba(255,255,255,0.12)); border-radius:10px; padding:2px; margin-right:6px;">
          <button type="button" onclick="window._switchVocabSystemTenant('CEC')" style="height:30px; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); border:none; border-radius:3px; cursor:pointer; background:${activeVocabTenant === 'CEC' ? 'rgba(239, 68, 68,0.2)' : 'transparent'}; color:${activeVocabTenant === 'CEC' ? '#ef4444' : 'var(--admin-text-muted, #94a3b8)'};">CEC (${cecVocabClasses.length})</button>
          <button type="button" onclick="window._switchVocabSystemTenant('TOP')" style="height:30px; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); border:none; border-radius:3px; cursor:pointer; background:${activeVocabTenant === 'TOP' ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.2)' : 'transparent'}; color:${activeVocabTenant === 'TOP' ? 'var(--quad-c)' : 'var(--admin-text-muted, #94a3b8)'};">TOP (${topVocabClasses.length})</button>
        </div>
      ` : '';
      const neutralGhostBtn = 'height:30px !important; min-height:30px !important; max-height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; background:var(--dark-chrome, #222222); border:none; color:#e5e7eb; transition:all 0.15s ease;';
      const leftHtml = `
        <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-main, #cbd5e1); font-weight:var(--fw-strong); white-space:nowrap;">
          ${tenantPillHtml}
        </div>
      `;
      const centerHtml = `
        <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-main, #cbd5e1); font-weight:var(--fw-strong); white-space:nowrap;">
          <span style="font-weight:var(--fw-strong); color:${activeVocabTenant === 'CEC' ? '#ef4444' : 'var(--quad-c)'}; text-transform:uppercase;">${activeVocabTenant} VOCABULARY SYSTEM:</span>
          <span>Target: <strong style="color:var(--admin-text-main, #f8fafc);">${isAllUnlocked ? `All ${activeVocabTenant} Vocabulary Classes` : escapeHtml(activeClass?.name || '—')}</strong></span>
          ${isAllUnlocked ? '<span class="badge" style="background:rgba(244, 124, 45,0.2); color:var(--quad-b); font-weight:var(--fw-strong);">ALL UNLOCKED</span>' : ''}
        </div>
      `;

      const rightHtml = `
        <div style="display:inline-flex; align-items:center; gap:8px; white-space:nowrap;">
          <button type="button" class="btn btn-sm" id="btn-toggle-unlock-all" style="${isAllUnlocked ? 'height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; background:var(--quad-b); border:1px solid var(--quad-b); color:#ffffff;' : neutralGhostBtn}" title="Toggle full matrix editing">
            ${getSvgIcon('unlock', 13)} ${isAllUnlocked ? 'Lock Other Classes' : 'Unlock All Classes'}
          </button>
          <button type="button" class="btn btn-sm" id="btn-page-open-vault" style="${neutralGhostBtn}" title="Open Topic Blueprint &amp; Vocabulary Vault">
            ${getSvgIcon('book-open', 13)} Vault ↗
          </button>
          <button type="button" class="btn btn-sm" onclick="if(window.toggleClassesHubView){window.toggleClassesHubView('CARDS');}" style="${neutralGhostBtn}" title="Switch to Class Directory Overview">
            ${getSvgIcon('grid', 13)} Directory Cards
          </button>
          <button type="button" class="btn btn-sm" id="btn-save-page-settings" style="${neutralGhostBtn}" title="Save settings without generating new tests">
            ${getSvgIcon('save', 14)} Update Settings
          </button>
          <button type="button" class="btn btn-sm" id="btn-sync-page-all" style="${neutralGhostBtn}" title="Generate and synchronize tests for active class">
            ${getSvgIcon('zap', 14)} Generate &amp; Sync
          </button>
        </div>
      `;

      if (typeof window.setBottomInfobar === 'function') {
        window.setBottomInfobar(leftHtml, rightHtml, centerHtml);
      }

      // Wire Bottom Toolbar triggers
      document.getElementById('btn-toggle-unlock-all')?.addEventListener('click', () => {
        isAllUnlocked = !isAllUnlocked;
        render();
      });

      document.getElementById('btn-page-open-vault')?.addEventListener('click', () => {
        if (typeof window.loadSection === 'function') window.loadSection('vocab_vault');
        else window.location.hash = '#vocab_vault';
      });

      // Wire Save Handler
      document.getElementById('btn-save-page-settings')?.addEventListener('click', async () => {
        const targetIds = isAllUnlocked ? filteredVocabClasses.map(c => c.id).filter(Boolean) : [currentActiveClassId];
        const saveBtn = document.getElementById('btn-save-page-settings');
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.innerHTML = `${getSvgIcon('clock', 14)} Saving...`;
        }

        try {
          let count = 0;
          for (const cid of targetIds) {
            const vals = readMatrixInputs(pageContainer, cid);
            await saveClassTestSettings(cid, vals, true);
            await updateClassTestsConfig({
              classId: cid,
              taskRepetitions: vals.taskRepetitions,
              taskPassingScore: vals.taskMinScore,
              testPassingScore: vals.examMinScore,
              taskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
              wordsTaskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
              phrasesTaskDurationMinutes: vals.phrasesTaskQuestionsCustom ? vals.phrasesTaskDur : null,
              wordsExamDurationMinutes: vals.wordsExamQuestionsCustom ? vals.wordsExamDur : null,
              phrasesExamDurationMinutes: vals.phrasesExamQuestionsCustom ? vals.phrasesExamDur : null,
              wordsTaskPaceSeconds: vals.wordsTaskPace,
              phrasesTaskPaceSeconds: vals.phrasesTaskPace,
              wordsExamPaceSeconds: vals.wordsExamPace,
              phrasesExamPaceSeconds: vals.phrasesExamPace,
              wordsTaskAnswerType: vals.wordsTaskAnswer,
              phrasesTaskAnswerType: vals.phrasesTaskAnswer,
              wordsTestAnswerType: vals.wordsExamAnswer,
              phrasesTestAnswerType: vals.phrasesExamAnswer,
              taskQuestionOrder: vals.taskQuestionOrder,
              examQuestionOrder: vals.examQuestionOrder
            });
            count++;
          }
          showToast(`Successfully saved settings for ${count} Vocabulary class(es)!`, 'success');
          render();
        } catch (err) {
          console.error('[renderVocabularySystemPage] Save error:', err);
          showToast('Failed to save settings: ' + err.message, 'error');
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = `${getSvgIcon('save', 14)} Update Settings`;
          }
        }
      });

      // Wire Sync Handler
      document.getElementById('btn-sync-page-all')?.addEventListener('click', async () => {
        if (!currentActiveClassId) return;
        const targetClass = vocabClasses.find(c => String(c.id) === String(currentActiveClassId));
        const syncBtn = document.getElementById('btn-sync-page-all');
        if (syncBtn) {
          syncBtn.disabled = true;
          syncBtn.innerHTML = `${getSvgIcon('clock', 14)} Syncing...`;
        }

        try {
          const vals = readMatrixInputs(pageContainer, currentActiveClassId);
          await saveClassTestSettings(currentActiveClassId, vals, true);
          const res = await autoGenerateTestsHierarchy([targetClass.levelNumber], {
            programId: targetClass.programId,
            institutionId: targetClass.institutionId,
            explicitClassId: currentActiveClassId,
            category: targetClass.hasPhrases ? 'all' : 'words',
            taskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
            wordsTaskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
            phrasesTaskDurationMinutes: vals.phrasesTaskQuestionsCustom ? vals.phrasesTaskDur : null,
            wordsExamDurationMinutes: vals.wordsExamQuestionsCustom ? vals.wordsExamDur : null,
            phrasesExamDurationMinutes: vals.phrasesExamQuestionsCustom ? vals.phrasesExamDur : null,
            wordsTaskPaceSeconds: vals.wordsTaskPace,
            phrasesTaskPaceSeconds: vals.phrasesTaskPace,
            wordsExamPaceSeconds: vals.wordsExamPace,
            phrasesExamPaceSeconds: vals.phrasesExamPace,
            wordsTaskAnswerType: vals.wordsTaskAnswer,
            phrasesTaskAnswerType: vals.phrasesTaskAnswer,
            wordsTestAnswerType: vals.wordsExamAnswer,
            phrasesTestAnswerType: vals.phrasesExamAnswer,
            taskPassingScore: vals.taskMinScore,
            testPassingScore: vals.examMinScore,
            taskQuestionOrder: vals.taskQuestionOrder,
            examQuestionOrder: vals.examQuestionOrder
          });
          showToast(`Synchronized ${res.tasks ?? 0} Tasks & ${res.exams ?? 0} Exams for ${targetClass.name}!`, 'success');
          render();
        } catch (err) {
          console.error('[renderVocabularySystemPage] Sync error:', err);
          showToast('Failed to sync tests: ' + err.message, 'error');
          if (syncBtn) {
            syncBtn.disabled = false;
            syncBtn.innerHTML = `${getSvgIcon('zap', 14)} Generate &amp; Sync`;
          }
        }
      });
    };

    render();
  } catch (err) {
    console.error('[renderVocabularySystemPage] Error:', err);
    container.innerHTML = `
      <div style="padding:20px; text-align:center; color:var(--grade-e);">
        <p style="font-weight:var(--fw-strong);">Failed to load Vocabulary System Matrix</p>
        <p style="font-size:12px; color:var(--admin-text-muted, #94a3b8);">${err?.message || err}</p>
      </div>
    `;
  }
}

/**
 * 2. MODAL DIALOG MODE (openVocabularySystemModal / openAutoGenerateModal)
 * Opened from Class Tests tab or Vocabulary Vault
 */
export async function openVocabularySystemModal(options = {}) {
  const {
    explicitClassId = null,
    onComplete = null
  } = options;

  // Remove existing modal if any
  document.getElementById('vocabulary-system-modal-overlay')?.remove();

  // Show canonical centered loading indicator while preparing modal data
  const loading = document.createElement('div');
  loading.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:var(--admin-bg-card, #111111);backdrop-filter: none;z-index:9999;display:flex;align-items:center;justify-content:center;color:#cccccc;';
  loading.innerHTML = `
    <div class="topscore-loading-center" style="min-height: 140px !important;">
      <div class="spinner"></div>
      <p class="loading-text">Preparing Vocabulary System Matrix...</p>
    </div>
  `;
  document.body.appendChild(loading);

  try {
    const { enriched: vocabClasses } = await loadAllVocabClassesData();
    loading.remove();

    // Determine current active class (default to explicitClassId or selected class)
    const currentClassId = explicitClassId || window._selectedClassId || localStorage.getItem('topscore_selected_class_id');
    let matchedClass = vocabClasses.find(c => String(c.id) === String(currentClassId)) || vocabClasses[0];

    const overlay = document.createElement('div');
    overlay.className = 'topscore-modal-overlay';
    overlay.id = 'vocabulary-system-modal-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.58);backdrop-filter:blur(4px);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;animation:fadeIn 0.15s ease-out;';

    let currentScope = 'this';
    let selectedThemes = null; // null = ALL THEMES, Set<string> = specific theme codes
    let previewFilterMode = 'active'; // 'active' (4 rows) or 'all' (24 rows)
    let isPreviewVisible = true;

    const getAvailableThemesForScope = (activeClass) => {
      if (currentScope === 'all') {
        const unionMap = new Map();
        for (const vc of vocabClasses) {
          for (const t of (vc.themes || [])) {
            if (!unionMap.has(t.code)) {
              unionMap.set(t.code, { code: t.code, displayCode: t.code, name: t.name });
            }
          }
        }
        return Array.from(unionMap.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }));
      }
      return activeClass?.themes || [];
    };

    const buildThemeSelectorRowHtml = (activeClass) => {
      const availableThemes = getAvailableThemesForScope(activeClass);
      const isAllMode = !selectedThemes || selectedThemes.size === 0;
      const allBtnStyle = isAllMode
        ? 'background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25); border:1px solid var(--quad-c); color:var(--quad-c); font-weight:var(--fw-strong);'
        : 'background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.15); color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);';

      const themePillsHtml = availableThemes.map(t => {
        const isSelected = !isAllMode && selectedThemes.has(t.code);
        const pillStyle = isSelected
          ? 'background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.22); border:1px solid var(--quad-c); color:#cccccc; font-weight:var(--fw-strong);'
          : 'background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); color:var(--admin-text-main, #cbd5e1); font-weight:var(--fw-strong);';
        return `
          <button type="button" class="wiz-theme-pill-btn ${isSelected ? 'active' : ''}" data-theme-code="${escapeHtml(t.code)}" style="height:30px; padding:0 8px; border-radius:10px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; flex-shrink:0; transition:all 0.12s ease; ${pillStyle}" title="Toggle Theme ${escapeHtml(t.displayCode)} — ${escapeHtml(t.name)}">
            <span style="color:${isSelected ? 'var(--quad-c)' : '#94a3b8'}; font-weight:var(--fw-strong);">${escapeHtml(t.displayCode)}</span>
            <span>— ${escapeHtml(t.name)}</span>
          </button>
        `;
      }).join('');

      return `
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap; overflow-x:auto; min-width:0;">
          <div id="wiz-theme-pills-wrap" style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
            <button type="button" id="wiz-theme-all-btn" class="wiz-theme-all-btn ${isAllMode ? 'active' : ''}" style="height:30px; padding:0 10px; border-radius:10px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; flex-shrink:0; transition:all 0.12s ease; ${allBtnStyle}">
              ALL THEMES
            </button>
            ${themePillsHtml}
          </div>
        </div>
      `;
    };

    const buildWizardPanelsHtml = (activeClass) => {
      const s = activeClass.settings || {};
      const taskReps = s.taskRepetitions === 14 ? 3 : (s.taskRepetitions || 3);

      const isWordsTaskCustom = Boolean(s.wordsTaskQuestionsCustom) && s.wordsTaskQuestions && String(s.wordsTaskQuestions).toUpperCase() !== 'ALL';
      const wordsTaskNum = (s.wordsTaskQuestions && String(s.wordsTaskQuestions).toUpperCase() !== 'ALL') ? String(s.wordsTaskQuestions) : '10';

      const isPhrasesTaskCustom = Boolean(s.phrasesTaskQuestionsCustom) && s.phrasesTaskQuestions && String(s.phrasesTaskQuestions).toUpperCase() !== 'ALL';
      const phrasesTaskNum = (s.phrasesTaskQuestions && String(s.phrasesTaskQuestions).toUpperCase() !== 'ALL') ? String(s.phrasesTaskQuestions) : '10';

      const isWordsExamCustom = Boolean(s.wordsExamQuestionsCustom) && s.wordsExamQuestions && String(s.wordsExamQuestions).toUpperCase() !== 'ALL';
      const wordsExamNum = (s.wordsExamQuestions && String(s.wordsExamQuestions).toUpperCase() !== 'ALL') ? String(s.wordsExamQuestions) : (activeClass.hasPhrases ? '30' : '20');

      const isPhrasesExamCustom = Boolean(s.phrasesExamQuestionsCustom) && s.phrasesExamQuestions && String(s.phrasesExamQuestions).toUpperCase() !== 'ALL';
      const phrasesExamNum = (s.phrasesExamQuestions && String(s.phrasesExamQuestions).toUpperCase() !== 'ALL') ? String(s.phrasesExamQuestions) : '10';

      const longestClassLabel = Math.max(28, ...vocabClasses.map(c => `${c.institution || 'CEC'} • ${c.program || 'Camp'} • ${c.levelLabel} — ${c.name}`.length));
      return `
        <datalist id="wiz-dl-reps">
          <option value="1"><option value="2"><option value="3"><option value="4"><option value="5"><option value="6"><option value="7">
        </datalist>
        <datalist id="wiz-dl-pass">
          <option value="60"><option value="70"><option value="75"><option value="80"><option value="85"><option value="90">
        </datalist>
        <datalist id="wiz-dl-pace">
          <option value="5"><option value="10"><option value="15"><option value="20"><option value="30"><option value="45"><option value="60">
        </datalist>
        <datalist id="wiz-dl-win">
          <option value="6"><option value="12"><option value="24"><option value="48">
        </datalist>
        <!-- Wizard Scope, Target Class & Themes (Single Compact Row) -->
        <div class="wizard-panel card-scope" style="flex-shrink:0; background:var(--tier-card, #ffffff); border:none; border-radius:10px; padding:10px; display:flex; flex-direction:row; align-items:center; justify-content:space-between; gap:10px; flex-wrap:nowrap;">
          <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
            <span style="color:var(--quad-c); display:inline-flex;">${getSvgIcon('book-open', 15)}</span>
            <select id="wiz-active-class-select" style="height:30px; width:${longestClassLabel + 4}ch; min-width:280px; max-width:440px; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1.5px solid var(--quad-c); border-radius:10px; color:#cccccc; padding:0 8px; cursor:pointer;">
              ${vocabClasses.map(c => `
                <option value="${c.id}" ${String(c.id) === String(activeClass.id) ? 'selected' : ''}>
                  ${escapeHtml(c.institution || 'CEC')} • ${escapeHtml(c.program || 'Camp')} • ${escapeHtml(c.levelLabel)} — ${escapeHtml(c.name)}
                </option>
              `).join('')}
            </select>
          </div>

          <div id="wiz-theme-selector-container" style="flex:1; min-width:0;">
            ${buildThemeSelectorRowHtml(activeClass)}
          </div>

          <!-- Segmented Scope Control -->
          <div class="wiz-scope-segmented" style="display:inline-flex; flex-shrink:0; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.35); border-radius:10px; overflow:hidden; height:30px;">
            <button type="button" class="wiz-scope-btn ${currentScope === 'this' ? 'active' : ''}" data-scope="this" style="padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border:none; background:${currentScope === 'this' ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25)' : 'transparent'}; color:${currentScope === 'this' ? 'var(--quad-c)' : '#94a3b8'}; cursor:pointer; white-space:nowrap; transition:all 0.12s ease;">
              Active Class
            </button>
            <button type="button" class="wiz-scope-btn ${currentScope === 'all' ? 'active' : ''}" data-scope="all" style="padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border:none; background:${currentScope === 'all' ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25)' : 'transparent'}; color:${currentScope === 'all' ? 'var(--quad-c)' : '#94a3b8'}; cursor:pointer; white-space:nowrap; transition:all 0.12s ease;">
              All 6 Classes
            </button>
          </div>
        </div>

        <!-- Three-Pillar Configuration Grid (Tasks | Exams | Remedial) -->
        <div class="wiz-three-pillar-grid" style="flex-shrink:0; display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; width:100%; box-sizing:border-box;">
          
          <!-- Pillar 1: Formative Tasks Engine (Lime Theme) -->
          <div class="wizard-panel card-tasks" style="min-width:0; background:#011724; border:1.5px solid rgba(108, 230, 21,0.45); border-radius:10px; overflow:hidden; display:flex; flex-direction:column;">
            <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; background:var(--grade-a); border-bottom:none; padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
              <span style="font-size:12px; font-weight:var(--fw-strong); color:#cccccc; text-transform:uppercase; letter-spacing:0.04em;">FORMATIVE TASKS CONFIGURATION</span>
              <span style="color:#cccccc; display:inline-flex; flex-shrink:0;">${getSvgIcon('repeat', 16)}</span>
            </div>
            <div class="wiz-card-body" style="padding:10px; display:flex; flex-direction:column; gap:10px; flex:1;">

            <!-- Top Controls Grid: Reps, Pass Score, Order, Tab Limit (Single Row) -->
            <div class="wiz-subpanel" style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px; background:rgba(0,0,0,0.25); border-radius:10px; padding:8px; box-sizing:border-box;">
              <!-- Repetitions Target (Editable Dropdown) -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Reps</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(108, 230, 21,0.4); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                  <input type="number" id="wiz-task-reps" list="wiz-dl-reps" value="${taskReps}" min="1" max="7" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c);">x</span>
                </div>
              </div>

              <!-- Passing Threshold (Editable Dropdown) -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Pass</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(108, 230, 21,0.4); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                  <input type="number" id="wiz-task-min-score" list="wiz-dl-pass" value="${s.taskMinScore || 60}" min="1" max="100" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c);">%</span>
                </div>
              </div>

              <!-- Question Order -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Order</label>
                <input type="hidden" id="wiz-task-order" value="${s.taskQuestionOrder || 'random'}" />
                <div class="wiz-segmented-order" style="display:flex; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(108, 230, 21,0.4); border-radius:10px; overflow:hidden; box-sizing:border-box;">
                  <button type="button" class="wiz-order-task-btn ${(s.taskQuestionOrder || 'random') === 'random' ? 'active' : ''}" data-val="random" style="flex:1; border:none; background:${(s.taskQuestionOrder || 'random') === 'random' ? 'rgba(108, 230, 21,0.22)' : 'transparent'}; color:${(s.taskQuestionOrder || 'random') === 'random' ? 'var(--quad-c)' : '#94a3b8'}; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Rand</button>
                  <button type="button" class="wiz-order-task-btn ${(s.taskQuestionOrder || 'random') === 'sequential' ? 'active' : ''}" data-val="sequential" style="flex:1; border:none; background:${(s.taskQuestionOrder || 'random') === 'sequential' ? 'rgba(108, 230, 21,0.22)' : 'transparent'}; color:${(s.taskQuestionOrder || 'random') === 'sequential' ? 'var(--quad-c)' : '#94a3b8'}; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Seq</button>
                </div>
              </div>

              <!-- Tab Limit -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Tab Limit</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(108, 230, 21,0.4); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                  <input type="number" id="wiz-task-tab-limit" value="${s.taskTabSwitchLimit ?? 0}" min="0" max="10" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" title="Tab-switch limit (0 = Off)" />
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c);">x</span>
                </div>
              </div>
            </div>

            <!-- Side-by-Side: Words Task & Phrases Task -->
            <div style="display:grid; grid-template-columns:${activeClass.hasPhrases ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)'}; gap:8px; flex:1;">
              <!-- Sub-Card: Words Task -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:none; border-radius:10px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Words Task <strong id="wiz-words-task-dur-display" style="color:var(--quad-c); font-size:12px; font-weight:var(--fw-strong);">${isWordsTaskCustom ? `(${s.wordsTaskDur || 5}m)` : ''}</strong></span>
                  <div class="wiz-q-capsule" id="wiz-words-task-capsule" style="display:inline-flex; align-items:center; height:20px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isWordsTaskCustom ? 'var(--quad-c)' : 'rgba(255,255,255,0.2)'}; border-radius:10px; overflow:hidden; box-sizing:border-box;">
                    <button type="button" class="wiz-q-btn-all" id="wiz-words-task-btn-all" data-target-check="wiz-words-task-custom" style="height:100%; border:none; padding:0 8px; font-size:12px; font-weight:${!isWordsTaskCustom ? 'var(--fw-strong)' : 'var(--fw-body)'}; cursor:pointer; background:${!isWordsTaskCustom ? 'rgba(108, 230, 21,0.22)' : 'transparent'}; color:${!isWordsTaskCustom ? 'var(--quad-c)' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                    <div style="width:1px; height:10px; background:rgba(255,255,255,0.12);"></div>
                    <label id="wiz-words-task-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 5px; gap:3px; cursor:pointer; background:${isWordsTaskCustom ? 'rgba(108, 230, 21,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                      <input type="checkbox" id="wiz-words-task-custom" class="wiz-q-custom-check" data-target="wiz-words-task-questions" data-capsule="wiz-words-task-capsule" data-btn-all="wiz-words-task-btn-all" data-custom-label="wiz-words-task-custom-label" data-color="var(--quad-c)" data-rgb="108, 230, 21" ${isWordsTaskCustom ? 'checked' : ''} style="cursor:pointer; accent-color:var(--quad-c); width:10px; height:10px; margin:0;" />
                      <input type="number" id="wiz-words-task-questions" class="wiz-q-num-input" data-check="wiz-words-task-custom" value="${wordsTaskNum}" min="1" max="200" ${!isWordsTaskCustom ? 'disabled' : ''} style="height:20px; width:30px; text-align:center; font-size:12px; font-weight:var(--fw-strong); background:transparent; border:none; color:${isWordsTaskCustom ? '#cccccc' : '#64748b'}; padding:0; outline:none; ${!isWordsTaskCustom ? 'opacity:0.4;' : ''}" />
                    </label>
                  </div>
                </div>

                <!-- Compact 1-Row: Answer Mode + Pace -->
                <div style="display:grid; grid-template-columns:minmax(0, 1fr) 74px; gap:6px; align-items:end;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Mode</label>
                    <select id="wiz-words-task-answer" style="height:30px; width:100%; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:10px; color:#cccccc; padding:0 6px;">
                      <option value="spoken" ${(s.wordsTaskAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.wordsTaskAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.wordsTaskAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.wordsTaskAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace</label>
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:10px; padding:0 5px; height:30px; width:100%; box-sizing:border-box;">
                      <input type="number" id="wiz-words-task-pace" list="wiz-dl-pace" value="${s.wordsTaskPace || 10}" min="5" max="60" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                  </div>
                </div>
              </div>

              ${activeClass.hasPhrases ? `<!-- Sub-Card: Phrases Task -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(244, 124, 45,0.2); border-radius:10px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Phrases Task <strong id="wiz-phrases-task-dur-display" style="color:var(--quad-b); font-size:12px; font-weight:var(--fw-strong);">${isPhrasesTaskCustom ? `(${s.phrasesTaskDur || 4}m)` : ''}</strong></span>
                  <div class="wiz-q-capsule" id="wiz-phrases-task-capsule" style="display:inline-flex; align-items:center; height:20px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isPhrasesTaskCustom ? 'var(--quad-b)' : 'rgba(255,255,255,0.2)'}; border-radius:10px; overflow:hidden; box-sizing:border-box;">
                    <button type="button" class="wiz-q-btn-all" id="wiz-phrases-task-btn-all" data-target-check="wiz-phrases-task-custom" style="height:100%; border:none; padding:0 8px; font-size:12px; font-weight:${!isPhrasesTaskCustom ? 'var(--fw-strong)' : 'var(--fw-body)'}; cursor:pointer; background:${!isPhrasesTaskCustom ? 'rgba(244, 124, 45,0.25)' : 'transparent'}; color:${!isPhrasesTaskCustom ? 'var(--quad-b)' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                    <div style="width:1px; height:10px; background:rgba(255,255,255,0.12);"></div>
                    <label id="wiz-phrases-task-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 5px; gap:3px; cursor:pointer; background:${isPhrasesTaskCustom ? 'rgba(244, 124, 45,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                      <input type="checkbox" id="wiz-phrases-task-custom" class="wiz-q-custom-check" data-target="wiz-phrases-task-questions" data-capsule="wiz-phrases-task-capsule" data-btn-all="wiz-phrases-task-btn-all" data-custom-label="wiz-phrases-task-custom-label" data-color="var(--quad-b)" data-rgb="255,140,0" ${isPhrasesTaskCustom ? 'checked' : ''} style="cursor:pointer; accent-color:var(--quad-b); width:10px; height:10px; margin:0;" />
                      <input type="number" id="wiz-phrases-task-questions" class="wiz-q-num-input" data-check="wiz-phrases-task-custom" value="${phrasesTaskNum}" min="1" max="200" ${!isPhrasesTaskCustom ? 'disabled' : ''} style="height:20px; width:30px; text-align:center; font-size:12px; font-weight:var(--fw-strong); background:transparent; border:none; color:${isPhrasesTaskCustom ? '#cccccc' : '#64748b'}; padding:0; outline:none; ${!isPhrasesTaskCustom ? 'opacity:0.4;' : ''}" />
                    </label>
                  </div>
                </div>

                <!-- Compact 1-Row: Answer Mode + Pace -->
                <div style="display:grid; grid-template-columns:minmax(0, 1fr) 74px; gap:6px; align-items:end;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Mode</label>
                    <select id="wiz-phrases-task-answer" style="height:30px; width:100%; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:10px; color:#cccccc; padding:0 6px;">
                      <option value="spoken" ${(s.phrasesTaskAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.phrasesTaskAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.phrasesTaskAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.phrasesTaskAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace</label>
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:10px; padding:0 5px; height:30px; width:100%; box-sizing:border-box;">
                      <input type="number" id="wiz-phrases-task-pace" list="wiz-dl-pace" value="${s.phrasesTaskPace || 20}" min="5" max="60" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                  </div>
                </div>
              </div>` : ''}
            </div>
            </div>
          </div>

          <!-- Pillar 2: Milestone Exams Engine (Grade E Theme) -->
          <div class="wizard-panel card-exams" style="min-width:0; background:#011724; border:none; border-radius:10px; overflow:hidden; display:flex; flex-direction:column;">
            <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; background:var(--grade-e); border-bottom:none; padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
              <span style="font-size:12px; font-weight:var(--fw-strong); color:#ffffff; text-transform:uppercase; letter-spacing:0.04em;">MILESTONE EXAMS CONFIGURATION</span>
              <span style="color:#ffffff; display:inline-flex; flex-shrink:0;">${getSvgIcon('award', 16)}</span>
            </div>
            <div class="wiz-card-body" style="padding:10px; display:flex; flex-direction:column; gap:10px; flex:1;">

            <!-- Top Controls Grid: Reps, Pass Score, Order, Tab Limit (Single Row) -->
            <div class="wiz-subpanel" style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px; background:rgba(0,0,0,0.25); border-radius:10px; padding:8px; box-sizing:border-box;">
              <!-- Repetitions (Fixed 1x) -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Reps</label>
                <div style="height:30px; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(239, 68, 68,0.4); border-radius:10px; padding:0 4px; width:100%; box-sizing:border-box;">
                  1x
                </div>
              </div>

              <!-- Exam Passing Threshold (Editable Dropdown) -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Pass</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(239, 68, 68,0.4); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                  <input type="number" id="wiz-exam-min-score" list="wiz-dl-pass" value="${s.examMinScore || 60}" min="1" max="100" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:#ef4444;">%</span>
                </div>
              </div>

              <!-- Question Order -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Order</label>
                <input type="hidden" id="wiz-exam-order" value="${s.examQuestionOrder || 'random'}" />
                <div class="wiz-segmented-order" style="display:flex; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(239, 68, 68,0.4); border-radius:10px; overflow:hidden; box-sizing:border-box;">
                  <button type="button" class="wiz-order-exam-btn ${(s.examQuestionOrder || 'random') === 'random' ? 'active' : ''}" data-val="random" style="flex:1; border:none; background:${(s.examQuestionOrder || 'random') === 'random' ? 'rgba(239, 68, 68,0.22)' : 'transparent'}; color:${(s.examQuestionOrder || 'random') === 'random' ? '#ef4444' : '#94a3b8'}; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Rand</button>
                  <button type="button" class="wiz-order-exam-btn ${(s.examQuestionOrder || 'random') === 'sequential' ? 'active' : ''}" data-val="sequential" style="flex:1; border:none; background:${(s.examQuestionOrder || 'random') === 'sequential' ? 'rgba(239, 68, 68,0.22)' : 'transparent'}; color:${(s.examQuestionOrder || 'random') === 'sequential' ? '#ef4444' : '#94a3b8'}; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Seq</button>
                </div>
              </div>

              <!-- Tab Limit -->
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Tab Limit</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(239, 68, 68,0.4); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                  <input type="number" id="wiz-exam-tab-limit" value="${s.examTabSwitchLimit ?? 0}" min="0" max="10" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" title="Tab-switch limit (0 = Off)" />
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:#ef4444;">x</span>
                </div>
              </div>
            </div>

            <!-- Side-by-Side: Words Exam & Phrases Exam -->
            <div style="display:grid; grid-template-columns:${activeClass.hasPhrases ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)'}; gap:8px; flex:1;">
              <!-- Sub-Card: Words Periodic Exam -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:none; border-radius:10px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Words Exam <strong id="wiz-words-exam-dur-display" style="color:#ef4444; font-size:12px; font-weight:var(--fw-strong);">${isWordsExamCustom ? `(${s.wordsExamDur || 30}m)` : ''}</strong></span>
                  <div class="wiz-q-capsule" id="wiz-words-exam-capsule" style="display:inline-flex; align-items:center; height:20px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isWordsExamCustom ? '#ef4444' : 'rgba(255,255,255,0.2)'}; border-radius:10px; overflow:hidden; box-sizing:border-box;">
                    <button type="button" class="wiz-q-btn-all" id="wiz-words-exam-btn-all" data-target-check="wiz-words-exam-custom" style="height:100%; border:none; padding:0 8px; font-size:12px; font-weight:${!isWordsExamCustom ? 'var(--fw-strong)' : 'var(--fw-body)'}; cursor:pointer; background:${!isWordsExamCustom ? 'rgba(239, 68, 68,0.25)' : 'transparent'}; color:${!isWordsExamCustom ? '#ef4444' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                    <div style="width:1px; height:10px; background:rgba(255,255,255,0.12);"></div>
                    <label id="wiz-words-exam-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 5px; gap:3px; cursor:pointer; background:${isWordsExamCustom ? 'rgba(239, 68, 68,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                      <input type="checkbox" id="wiz-words-exam-custom" class="wiz-q-custom-check" data-target="wiz-words-exam-questions" data-capsule="wiz-words-exam-capsule" data-btn-all="wiz-words-exam-btn-all" data-custom-label="wiz-words-exam-custom-label" data-color="#ef4444" data-rgb="239, 68, 68" ${isWordsExamCustom ? 'checked' : ''} style="cursor:pointer; accent-color:#ef4444; width:10px; height:10px; margin:0;" />
                      <input type="number" id="wiz-words-exam-questions" class="wiz-q-num-input" data-check="wiz-words-exam-custom" value="${wordsExamNum}" min="1" max="200" ${!isWordsExamCustom ? 'disabled' : ''} style="height:20px; width:30px; text-align:center; font-size:12px; font-weight:var(--fw-strong); background:transparent; border:none; color:${isWordsExamCustom ? '#cccccc' : '#64748b'}; padding:0; outline:none; ${!isWordsExamCustom ? 'opacity:0.4;' : ''}" />
                    </label>
                  </div>
                </div>

                <!-- Compact 1-Row: Answer Mode + Pace -->
                <div style="display:grid; grid-template-columns:minmax(0, 1fr) 74px; gap:6px; align-items:end;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Mode</label>
                    <select id="wiz-words-exam-answer" style="height:30px; width:100%; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:10px; color:#cccccc; padding:0 6px;">
                      <option value="spoken" ${(s.wordsExamAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.wordsExamAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.wordsExamAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.wordsExamAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace</label>
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:10px; padding:0 5px; height:30px; width:100%; box-sizing:border-box;">
                      <input type="number" id="wiz-words-exam-pace" list="wiz-dl-pace" value="${s.wordsExamPace || 10}" min="5" max="60" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                  </div>
                </div>
              </div>

              ${activeClass.hasPhrases ? `<!-- Sub-Card: Phrases Periodic Exam -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(244, 124, 45,0.2); border-radius:10px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Phrases Exam <strong id="wiz-phrases-exam-dur-display" style="color:var(--quad-b); font-size:12px; font-weight:var(--fw-strong);">${isPhrasesExamCustom ? `(${s.phrasesExamDur || 10}m)` : ''}</strong></span>
                  <div class="wiz-q-capsule" id="wiz-phrases-exam-capsule" style="display:inline-flex; align-items:center; height:20px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isPhrasesExamCustom ? 'var(--quad-b)' : 'rgba(255,255,255,0.2)'}; border-radius:10px; overflow:hidden; box-sizing:border-box;">
                    <button type="button" class="wiz-q-btn-all" id="wiz-phrases-exam-btn-all" data-target-check="wiz-phrases-exam-custom" style="height:100%; border:none; padding:0 8px; font-size:12px; font-weight:${!isPhrasesExamCustom ? 'var(--fw-strong)' : 'var(--fw-body)'}; cursor:pointer; background:${!isPhrasesExamCustom ? 'rgba(244, 124, 45,0.25)' : 'transparent'}; color:${!isPhrasesExamCustom ? 'var(--quad-b)' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                    <div style="width:1px; height:10px; background:rgba(255,255,255,0.12);"></div>
                    <label id="wiz-phrases-exam-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 5px; gap:3px; cursor:pointer; background:${isPhrasesExamCustom ? 'rgba(244, 124, 45,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                      <input type="checkbox" id="wiz-phrases-exam-custom" class="wiz-q-custom-check" data-target="wiz-phrases-exam-questions" data-capsule="wiz-phrases-exam-capsule" data-btn-all="wiz-phrases-exam-btn-all" data-custom-label="wiz-phrases-exam-custom-label" data-color="var(--quad-b)" data-rgb="255,140,0" ${isPhrasesExamCustom ? 'checked' : ''} style="cursor:pointer; accent-color:var(--quad-b); width:10px; height:10px; margin:0;" />
                      <input type="number" id="wiz-phrases-exam-questions" class="wiz-q-num-input" data-check="wiz-phrases-exam-custom" value="${phrasesExamNum}" min="1" max="200" ${!isPhrasesExamCustom ? 'disabled' : ''} style="height:20px; width:30px; text-align:center; font-size:12px; font-weight:var(--fw-strong); background:transparent; border:none; color:${isPhrasesExamCustom ? '#cccccc' : '#64748b'}; padding:0; outline:none; ${!isPhrasesExamCustom ? 'opacity:0.4;' : ''}" />
                    </label>
                  </div>
                </div>

                <!-- Compact 1-Row: Answer Mode + Pace -->
                <div style="display:grid; grid-template-columns:minmax(0, 1fr) 74px; gap:6px; align-items:end;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Mode</label>
                    <select id="wiz-phrases-exam-answer" style="height:30px; width:100%; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:10px; color:#cccccc; padding:0 6px;">
                      <option value="selection" ${(s.phrasesExamAnswer || 'selection') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="spoken" ${(s.phrasesExamAnswer || 'selection') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="written" ${(s.phrasesExamAnswer || 'selection') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.phrasesExamAnswer || 'selection') === 'mixed' ? 'selected' : ''}>Mixed</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace</label>
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:10px; padding:0 5px; height:30px; width:100%; box-sizing:border-box;">
                      <input type="number" id="wiz-phrases-exam-pace" list="wiz-dl-pace" value="${s.phrasesExamPace || 10}" min="5" max="60" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                  </div>
                </div>
              </div>` : ''}
            </div>
            </div>
          </div>

          <!-- Pillar 3: Remedial Exams Engine (Yellow Theme) -->
          ${(() => {
            const remWinHrs = Math.max(1, Math.round((s.remedialWindowMinutes || 1440) / 60));
            const remMaxFails = s.remedialMaxFails || 3;
            const remCooldownMins = s.remedialCooldownMinutes || 60;
            const remTabLimit = s.remedialTabSwitchLimit || 3;
            const remNoBacktrack = s.remedialNoBacktrack !== false;
            const wRemPace = s.wordsRemedialPace || 5;
            const pRemPace = s.phrasesRemedialPace || 10;
            return `
          <div class="wizard-panel card-remedial" style="min-width:0; background:#011724; border:1.5px solid rgba(250,204,21,0.45); border-radius:10px; overflow:hidden; display:flex; flex-direction:column;">
            <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; background:var(--grade-c); border-bottom:none; padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
              <span style="font-size:12px; font-weight:var(--fw-strong); color:#cccccc; text-transform:uppercase; letter-spacing:0.04em;">REMEDIAL EXAMS CONFIGURATION</span>
              <span style="color:#cccccc; display:inline-flex; flex-shrink:0;">${getSvgIcon('zap', 16)}</span>
            </div>
            <div class="wiz-card-body" style="padding:10px; display:flex; flex-direction:column; gap:10px; flex:1;">

            <!-- Top Controls Grid: Open Window, Max Fails, Cooldown, Tab Limit (Single Compact Row) -->
            <div class="wiz-subpanel" style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px; background:rgba(0,0,0,0.25); border-radius:10px; padding:8px; box-sizing:border-box;">
              <div>
                <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Window</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.45); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                  <input type="number" id="wiz-rem-window-hours" list="wiz-dl-win" value="${remWinHrs}" min="1" max="168" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:#facc15;">h</span>
                </div>
              </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Max Fails</label>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.35); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                    <input type="number" id="wiz-rem-max-fails" value="${remMaxFails}" min="1" max="10" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                    <span style="font-size:12px; font-weight:var(--fw-strong); color:#facc15;">x</span>
                  </div>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Cooldown</label>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.35); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                    <input type="number" id="wiz-rem-cooldown-mins" value="${remCooldownMins}" min="1" max="1440" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                    <span style="font-size:12px; font-weight:var(--fw-strong); color:#facc15;">m</span>
                  </div>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Tab Limit</label>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.35); border-radius:10px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                    <input type="number" id="wiz-rem-tab-limit" value="${remTabLimit}" min="1" max="10" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                    <span style="font-size:12px; font-weight:var(--fw-strong); color:#facc15;">x</span>
                  </div>
                </div>
            </div>

            <!-- Side-by-Side: Words Remedial & Phrases Remedial -->
            <div style="display:grid; grid-template-columns:${activeClass.hasPhrases ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)'}; gap:8px; flex:1;">
              <!-- Sub-Card: Words Remedial -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(250,204,21,0.2); border-radius:10px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Words Remedial</span>
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:#facc15; white-space:nowrap;">${wRemPace}s/Q</span>
                </div>
                <div style="display:grid; grid-template-columns:minmax(0, 1fr) 74px; gap:6px; align-items:end;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Mode</label>
                    <select id="wiz-words-rem-answer" style="height:30px; width:100%; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:10px; color:#cccccc; padding:0 6px;">
                      <option value="spoken" ${(s.wordsRemedialAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.wordsRemedialAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.wordsRemedialAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.wordsRemedialAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Timer</label>
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:10px; padding:0 5px; height:30px; width:100%; box-sizing:border-box;">
                      <input type="number" id="wiz-words-rem-pace" list="wiz-dl-pace" value="${wRemPace}" min="1" max="60" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                  </div>
                </div>
              </div>

              ${activeClass.hasPhrases ? `<!-- Sub-Card: Phrases Remedial -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(244, 124, 45,0.25); border-radius:10px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Phrases Remedial</span>
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-b); white-space:nowrap;">${pRemPace}s/Q</span>
                </div>
                <div style="display:grid; grid-template-columns:minmax(0, 1fr) 74px; gap:6px; align-items:end;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Mode</label>
                    <select id="wiz-phrases-rem-answer" style="height:30px; width:100%; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:10px; color:#cccccc; padding:0 6px;">
                      <option value="spoken" ${(s.phrasesRemedialAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.phrasesRemedialAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.phrasesRemedialAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.phrasesRemedialAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Timer</label>
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:10px; padding:0 5px; height:30px; width:100%; box-sizing:border-box;">
                      <input type="number" id="wiz-phrases-rem-pace" list="wiz-dl-pace" value="${pRemPace}" min="1" max="60" style="width:100%; border:none; background:transparent; color:#cccccc; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                  </div>
                </div>
              </div>` : ''}
            </div>
            </div>
          </div>
            `;
          })()}

        </div>

        <!-- Panel 3: Live Synchronized Master Matrix Preview -->
        <div class="wizard-panel card-preview" style="flex:0 1 auto; min-height:0; background:var(--tier-card, #ffffff); border:none; border-radius:10px; overflow:hidden; display:flex; flex-direction:column;">
          <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; flex-shrink:0; background:var(--hdr-dark); border-bottom:none; padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="color:#ffffff; display:inline-flex;">${getSvgIcon('grid', 15)}</span>
              <span style="font-size:12px; font-weight:var(--fw-strong); color:#ffffff; text-transform:uppercase; letter-spacing:0.04em;">SYNCHRONIZED CURRICULUM MATRIX PREVIEW</span>
            </div>

            <div style="display:flex; align-items:center; gap:10px;">
              <!-- Toggle Preview Scope: Active Class Only vs All Classes -->
              <div style="display:inline-flex; background:var(--hdr-dark); border:1px solid rgba(255,255,255,0.28); border-radius:10px; overflow:hidden; height:30px;">
                <button type="button" id="wiz-btn-filter-active" class="btn-preview-filter ${previewFilterMode === 'active' ? 'active' : ''}" style="border:none; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:${previewFilterMode === 'active' ? 'rgba(255,255,255,0.22)' : 'transparent'}; color:${previewFilterMode === 'active' ? '#cccccc' : 'rgba(255,255,255,0.75)'}; cursor:pointer;">Active Class (${activeClass.hasPhrases ? '6' : '3'} Rows)</button>
                <button type="button" id="wiz-btn-filter-all" class="btn-preview-filter ${previewFilterMode === 'all' ? 'active' : ''}" style="border:none; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:${previewFilterMode === 'all' ? 'rgba(255,255,255,0.22)' : 'transparent'}; color:${previewFilterMode === 'all' ? '#cccccc' : 'rgba(255,255,255,0.75)'}; cursor:pointer;">All 6 Classes</button>
              </div>

              <!-- Toggle Collapse/Expand -->
              <button type="button" id="wiz-btn-toggle-matrix" style="border:1px solid rgba(255,255,255,0.28); border-radius:10px; background:var(--hdr-dark); color:#cccccc; font-size:12px; font-weight:var(--fw-strong); height:30px; padding:0 10px; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                ${isPreviewVisible ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg><span>Hide Preview</span>' : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg><span>Show Preview</span>'}
              </button>
            </div>
          </div>

          <div class="wiz-card-body" style="padding:0; display:flex; flex-direction:column; min-height:0;">
            <div id="modal-matrix-table-wrap" style="${isPreviewVisible ? 'display:block;' : 'display:none;'} width:100%; max-height:360px; overflow-y:auto; overflow-x:hidden;">
              ${buildMatrixHtml(vocabClasses, activeClass.id, false, previewFilterMode === 'active' ? activeClass.id : null)}
            </div>
          </div>
        </div>
      `;
    };

    overlay.innerHTML = `
      <style>
        #vocabulary-system-modal-overlay .modal-card {
          background: var(--clr-surface-2, #e6edf1); border: none; border-radius: 10px;
          width: 100% !important; max-width: 1400px !important; height: auto !important; max-height: calc(100vh - 40px) !important; display: flex; flex-direction: column;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.44); overflow: hidden; color: #0f172a;
        }
        @media (max-width: 1200px) {
          #vocabulary-system-modal-overlay .wiz-three-pillar-grid {
            grid-template-columns: minmax(0, 1fr) !important;
          }
        }
        #vocabulary-system-modal-overlay input[type=number]::-webkit-inner-spin-button,
        #vocabulary-system-modal-overlay input[type=number]::-webkit-outer-spin-button {
          -webkit-appearance: none !important;
          margin: 0 !important;
        }
        #vocabulary-system-modal-overlay input[type=number] {
          -moz-appearance: textfield !important;
        }
        #vocabulary-system-modal-overlay .title-area {
          height: 40px !important; min-height: 40px !important; max-height: 40px !important;
          border-bottom: none !important;
          display: flex !important; align-items: center !important; justify-content: space-between !important;
          background: var(--hdr-dark, #011724) !important; box-sizing: border-box; padding: 0 10px !important;
          width: 100% !important;
        }
        #vocabulary-system-modal-overlay .title-area h2 {
          margin: 0 !important; font-family: var(--fm-font-display, 'Inter', sans-serif);
          font-size: 16px; font-weight: var(--fw-title, 800); text-transform: uppercase;
          letter-spacing: 0.04em; color: #ffffff !important; width: auto !important;
          flex: 1 1 auto !important; display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 10px;
        }
        #vocabulary-system-modal-overlay .title-area .wiz-title-icon {
          display: inline-flex !important; align-items: center !important; justify-content: center !important;
          color: #ffffff !important; flex-shrink: 0 !important; margin-left: auto !important;
        }
        #vocabulary-system-modal-overlay .modal-body {
          padding: 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; box-sizing: border-box;
          flex: 0 1 auto !important; min-height: 0 !important; max-height: calc(100vh - 140px) !important;
        }
        #vocabulary-system-modal-overlay .cta-area {
          height: 60px !important; min-height: 60px !important; max-height: 60px !important;
          border-top: none !important;
          background: var(--hdr-dark, #011724) !important; display: flex !important; justify-content: space-between !important;
          align-items: center !important; gap: 10px; padding: 10px !important; box-sizing: border-box;
        }
        #vocabulary-system-modal-overlay .btn-cta-close,
        #vocabulary-system-modal-overlay .btn-cta-save,
        #vocabulary-system-modal-overlay .btn-cta-sync {
          height: 40px !important; min-height: 40px !important; max-height: 40px !important;
          line-height: 1 !important; padding: 0 20px !important; margin: 0 !important;
          border: none !important; border-radius: 10px !important; box-sizing: border-box !important;
          font-family: var(--fm-font-display, 'Inter', sans-serif) !important; font-size: 12px !important;
          font-weight: var(--fw-title, 800) !important; text-transform: uppercase; letter-spacing: 0.03em;
          display: inline-flex !important; align-items: center !important; justify-content: center !important;
          gap: 6px !important; cursor: pointer !important; white-space: nowrap !important;
          transition: filter 0.15s ease, transform 0.12s ease !important;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.24), inset 0 -3px 6px rgba(0, 0, 0, 0.22) !important;
        }
        #vocabulary-system-modal-overlay .btn-cta-close {
          background: rgba(255,255,255,0.16) !important; color: #ffffff !important;
        }
        #vocabulary-system-modal-overlay .btn-cta-close:hover {
          background: rgba(255,255,255,0.26) !important; color: #ffffff !important;
        }
        #vocabulary-system-modal-overlay .btn-cta-save {
          background: var(--grade-c) !important; color: #ffffff !important;
        }
        #vocabulary-system-modal-overlay .btn-cta-save:hover {
          filter: brightness(1.08);
        }
        #vocabulary-system-modal-overlay .btn-cta-sync {
          background: var(--grade-a) !important; color: #ffffff !important;
        }
        #vocabulary-system-modal-overlay .btn-cta-sync:hover {
          filter: brightness(1.08);
        }

        /* Light Mode Full Calibration for Vocabulary System Wizard Modal (True Borderless Claymorphism, 20px Window Margin, 10px Gaps) */
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .modal-card {
          background: var(--clr-surface-2, #e6edf1) !important;
          border: none !important;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.48), inset 0 -4px 10px rgba(15, 23, 42, 0.08) !important;
          color: #0f172a !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .title-area {
          box-shadow: inset 0 -5px 10px rgba(0, 0, 0, 0.42) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .cta-area {
          box-shadow: inset 0 -5px 10px rgba(0, 0, 0, 0.42) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel {
          background: #ffffff !important;
          border: none !important;
          border-radius: 10px !important;
          box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12), inset 0 -4px 8px rgba(15, 23, 42, 0.06) !important;
          color: #0f172a !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel .wiz-card-title-area {
          border-bottom: none !important;
          color: #ffffff !important;
          box-shadow: inset 0 -4px 8px rgba(0, 0, 0, 0.22) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel .wiz-card-title-area span,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel .wiz-card-title-area svg {
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel.card-tasks .wiz-card-title-area {
          background: var(--grade-a) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel.card-exams .wiz-card-title-area {
          background: var(--grade-e) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel.card-remedial .wiz-card-title-area {
          background: var(--grade-c) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel.card-preview .wiz-card-title-area {
          background: var(--hdr-dark) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subpanel,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subcard {
          background: #eef2f6 !important;
          border: none !important;
          padding: 10px !important;
          gap: 10px !important;
          border-radius: 10px !important;
          box-shadow: inset 0 2px 5px rgba(15, 23, 42, 0.08) !important;
          color: #0f172a !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay select,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay input[type="number"],
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay input[type="text"],
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-q-capsule,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-segmented-order,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-scope-segmented {
          background: #ffffff !important;
          color: #0f172a !important;
          border: none !important;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.10), inset 0 -2px 4px rgba(15, 23, 42, 0.05) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subpanel > div > div[style*="inline-flex"],
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subcard div[style*="inline-flex"] {
          background: #ffffff !important;
          border: none !important;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.10), inset 0 -2px 4px rgba(15, 23, 42, 0.05) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay label,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subcard span {
          color: #0f172a;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-remedial .wiz-subcard span[style*="#facc15"],
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-remedial .wiz-subpanel span[style*="#facc15"] {
          color: var(--grade-c) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-tasks .wiz-subpanel span[style*="var(--quad-c)"] {
          color: var(--grade-a) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-exams .wiz-subpanel span[style*="#ef4444"] {
          color: var(--grade-e) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-order-task-btn.active {
          background: var(--grade-a) !important;
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-order-exam-btn.active {
          background: var(--grade-e) !important;
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-order-task-btn:not(.active),
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-order-exam-btn:not(.active) {
          background: transparent !important;
          color: #475569 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-pill-btn:not(.active),
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-all-btn:not(.active),
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-scope-btn:not(.active) {
          background: #eef2f6 !important;
          border: none !important;
          color: #334155 !important;
          box-shadow: 0 2px 5px rgba(15, 23, 42, 0.08), inset 0 -2px 3px rgba(15, 23, 42, 0.04) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-pill-btn:not(.active) span {
          color: #334155 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay #wiz-btn-toggle-matrix {
          background: rgba(255, 255, 255, 0.16) !important;
          border: none !important;
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-pill-btn.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-all-btn.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-scope-btn.active {
          background: var(--hdr-dark) !important;
          border: none !important;
          color: #ffffff !important;
          box-shadow: inset 0 -3px 6px rgba(0, 0, 0, 0.34) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-pill-btn.active span {
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-preview .wiz-card-title-area .btn-preview-filter.active {
          background: rgba(255, 255, 255, 0.24) !important;
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-preview .wiz-card-title-area .btn-preview-filter:not(.active) {
          background: transparent !important;
          color: rgba(255, 255, 255, 0.72) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-wrap {
          background: #ffffff !important;
          border: none !important;
          border-radius: 0 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-table tbody tr.row-active {
          background: #ffffff !important;
          border-bottom: 1px solid #e2e8f0 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-table tbody td {
          color: #0f172a !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-table thead th.wiz-grp-id {
          color: #38bdf8 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-table thead th.wiz-grp-struct {
          color: #34d399 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-table thead th.wiz-grp-rules {
          color: #c084fc !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-table thead th.wiz-grp-content {
          color: #fbbf24 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-table thead th.wiz-grp-gov {
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-accent-lime {
          color: var(--grade-a) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-accent-pink {
          color: var(--grade-e) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-accent-yellow {
          color: var(--grade-c) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-scope span[style*="var(--quad-c)"],
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-preview span[style*="var(--quad-c)"] {
          color: var(--hdr-dark) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-lime.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-lime.active {
          background: rgba(21, 128, 61, 0.14) !important;
          border-color: var(--grade-a) !important;
          color: var(--grade-a) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-pink.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-pink.active {
          background: rgba(185, 28, 46, 0.14) !important;
          border-color: var(--grade-e) !important;
          color: var(--grade-e) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-orange.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-orange.active {
          background: rgba(245, 158, 11, 0.14) !important;
          border-color: var(--grade-c) !important;
          color: var(--grade-c) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-yellow.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-yellow.active {
          background: rgba(245, 158, 11, 0.14) !important;
          border-color: var(--grade-c) !important;
          color: var(--grade-c) !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-wrap {
          background: #cccccc !important;
          border-color: #94a3b8 !important;
        }
        .wiz-preset-pill {
          height: 30px !important; line-height: 30px !important; padding: 0 8px !important; font-size: 12px !important; font-weight:var(--fw-strong) !important;
          border-radius: 10px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15);
          color: var(--admin-text-muted, #94a3b8); cursor: pointer; transition: all 0.12s ease;
        }
        .wiz-preset-pill:hover, .wiz-preset-pill.active {
          background: rgba(108, 230, 21,0.2) !important; border-color: var(--quad-c) !important; color: var(--quad-c) !important;
        }
        .wiz-preset-pill-lime:hover, .wiz-preset-pill-lime.active {
          background: rgba(108, 230, 21,0.2) !important; border-color: var(--quad-c) !important; color: var(--quad-c) !important;
        }
        .wiz-preset-pill-pink:hover, .wiz-preset-pill-pink.active {
          background: rgba(239, 68, 68,0.22) !important; border-color: #ef4444 !important; color: #ef4444 !important;
        }
        .wiz-preset-pill-orange:hover, .wiz-preset-pill-orange.active {
          background: rgba(244, 124, 45,0.22) !important; border-color: var(--quad-b) !important; color: var(--quad-b) !important;
        }
        .wiz-preset-pill-yellow:hover, .wiz-preset-pill-yellow.active {
          background: rgba(250,204,21,0.22) !important; border-color: #facc15 !important; color: #facc15 !important;
        }
        .wiz-preset-pill-mini {
          height: 30px !important; line-height: 30px !important; padding: 0 8px !important; font-size: 12px !important; font-weight:var(--fw-strong) !important;
          border-radius: 10px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15);
          color: var(--admin-text-muted, #94a3b8); cursor: pointer; transition: all 0.12s ease;
        }
        .wiz-preset-pill-mini:hover, .wiz-preset-pill-mini.active {
          background: rgba(108, 230, 21,0.2) !important; border-color: var(--quad-c) !important; color: var(--quad-c) !important;
        }
        .wiz-preset-pill-mini.wiz-preset-pill-lime:hover, .wiz-preset-pill-mini.wiz-preset-pill-lime.active {
          background: rgba(108, 230, 21,0.2) !important; border-color: var(--quad-c) !important; color: var(--quad-c) !important;
        }
        .wiz-preset-pill-mini.wiz-preset-pill-pink:hover, .wiz-preset-pill-mini.wiz-preset-pill-pink.active {
          background: rgba(239, 68, 68,0.22) !important; border-color: #ef4444 !important; color: #ef4444 !important;
        }
        .wiz-preset-pill-mini.wiz-preset-pill-orange:hover, .wiz-preset-pill-mini.wiz-preset-pill-orange.active {
          background: rgba(244, 124, 45,0.22) !important; border-color: var(--quad-b) !important; color: var(--quad-b) !important;
        }
        .wiz-preset-pill-mini.wiz-preset-pill-yellow:hover, .wiz-preset-pill-mini.wiz-preset-pill-yellow.active {
          background: rgba(250,204,21,0.22) !important; border-color: #facc15 !important; color: #facc15 !important;
        }
        .wiz-q-capsule {
          transition: border-color 0.15s ease;
        }
        .wiz-q-capsule .wiz-q-btn-all:hover {
          filter: brightness(1.15);
        }
      </style>

      <div class="modal-card">
        <!-- Title Area -->
        <div class="title-area">
          <h2><span>VOCABULARY SYSTEM WIZARD</span></h2>
          <span class="wiz-title-icon">${getSvgIcon('settings', 16)}</span>
        </div>

        <!-- Modal Body -->
        <div class="modal-body" id="vocab-modal-body-content">
          ${buildWizardPanelsHtml(matchedClass)}
        </div>

        <!-- Dedicated 60px CTA Area -->
        <div class="cta-area">
          <button type="button" class="btn-cta-close" id="modal-btn-close">CLOSE</button>
          <div style="display:flex; align-items:center; gap:10px;">
            <button type="button" class="btn-cta-save" id="modal-btn-update-only">
              ${getSvgIcon('zap', 14)} UPDATE SETTINGS ONLY
            </button>
            <button type="button" class="btn-cta-sync" id="modal-btn-generate-sync">
              ${getSvgIcon('zap', 14)} GENERATE &amp; SYNC ALL
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();
    overlay.querySelector('#modal-btn-close').onclick = closeModal;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });

    const readWizardFormValues = () => {
      const getVal = (id, fallback) => overlay.querySelector(id)?.value ?? fallback;
      const getInt = (id, fallback) => {
        const n = parseInt(overlay.querySelector(id)?.value, 10);
        return isNaN(n) ? fallback : n;
      };

      const wordsTaskCustom = overlay.querySelector('#wiz-words-task-custom')?.checked ?? false;
      const wordsTaskQ = wordsTaskCustom ? (getVal('#wiz-words-task-questions', '10') || '10') : 'ALL';
      const wordsTaskPace = getInt('#wiz-words-task-pace', 10);
      const wordsTaskCount = wordsTaskCustom ? (parseInt(wordsTaskQ, 10) || 10) : (matchedClass?.vaultWordsPerTask || 20);
      const wordsTaskDur = Math.max(1, Math.ceil(wordsTaskCount * wordsTaskPace / 60));

      const phrasesTaskCustom = overlay.querySelector('#wiz-phrases-task-custom')?.checked ?? false;
      const phrasesTaskQ = phrasesTaskCustom ? (getVal('#wiz-phrases-task-questions', '10') || '10') : 'ALL';
      const phrasesTaskPace = getInt('#wiz-phrases-task-pace', 20);
      const phrasesTaskCount = phrasesTaskCustom ? (parseInt(phrasesTaskQ, 10) || 10) : (matchedClass?.vaultPhrasesPerTask || 10);
      const phrasesTaskDur = Math.max(1, Math.ceil(phrasesTaskCount * phrasesTaskPace / 60));

      const wordsExamCustom = overlay.querySelector('#wiz-words-exam-custom')?.checked ?? false;
      const wordsExamQ = wordsExamCustom ? (getVal('#wiz-words-exam-questions', matchedClass.hasPhrases ? '30' : '20') || (matchedClass.hasPhrases ? '30' : '20')) : 'ALL';
      const wordsExamPace = getInt('#wiz-words-exam-pace', 10);
      const wordsExamCount = wordsExamCustom ? (parseInt(wordsExamQ, 10) || 30) : (matchedClass?.vaultWordsPerExam || (matchedClass.hasPhrases ? 30 : 20));
      const wordsExamDur = Math.max(1, Math.ceil(wordsExamCount * wordsExamPace / 60));

      const phrasesExamCustom = overlay.querySelector('#wiz-phrases-exam-custom')?.checked ?? false;
      const phrasesExamQ = phrasesExamCustom ? (getVal('#wiz-phrases-exam-questions', '10') || '10') : 'ALL';
      const phrasesExamPace = getInt('#wiz-phrases-exam-pace', 10);
      const phrasesExamCount = phrasesExamCustom ? (parseInt(phrasesExamQ, 10) || 10) : (matchedClass?.vaultPhrasesPerExam || 10);
      const phrasesExamDur = Math.max(1, Math.ceil(phrasesExamCount * phrasesExamPace / 60));

      return {
        taskRepetitions: getInt('#wiz-task-reps', 3),
        taskMinScore: Math.min(100, Math.max(1, getInt('#wiz-task-min-score', 60))),
        examMinScore: Math.min(100, Math.max(1, getInt('#wiz-exam-min-score', 60))),
        taskQuestionOrder: getVal('#wiz-task-order', 'random') === 'sequential' ? 'sequential' : 'random',
        examQuestionOrder: getVal('#wiz-exam-order', 'random') === 'sequential' ? 'sequential' : 'random',
        wordsTaskQuestions: wordsTaskQ,
        wordsTaskQuestionsCustom: wordsTaskCustom,
        phrasesTaskQuestions: phrasesTaskQ,
        phrasesTaskQuestionsCustom: phrasesTaskCustom,
        wordsTaskAnswer: getVal('#wiz-words-task-answer', 'spoken'),
        phrasesTaskAnswer: getVal('#wiz-phrases-task-answer', 'spoken'),
        wordsTaskPace,
        phrasesTaskPace,
        wordsTaskDur,
        phrasesTaskDur,
        wordsExamQuestions: wordsExamQ,
        wordsExamQuestionsCustom: wordsExamCustom,
        phrasesExamQuestions: phrasesExamQ,
        phrasesExamQuestionsCustom: phrasesExamCustom,
        wordsExamAnswer: getVal('#wiz-words-exam-answer', 'selection'),
        phrasesExamAnswer: getVal('#wiz-phrases-exam-answer', 'selection'),
        wordsExamPace,
        phrasesExamPace,
        wordsExamDur,
        phrasesExamDur,
        taskTabSwitchLimit: Math.max(0, getInt('#wiz-task-tab-limit', 0)),
        examTabSwitchLimit: Math.max(0, getInt('#wiz-exam-tab-limit', 0)),
        examNoBacktrack: true,
        remedialWindowMinutes: Math.max(1, getInt('#wiz-rem-window-hours', 24)) * 60,
        remedialMinScore: Math.min(100, Math.max(1, getInt('#wiz-exam-min-score', 60))),
        remedialQuestionOrder: getVal('#wiz-exam-order', 'random') === 'sequential' ? 'sequential' : 'random',
        remedialMaxFails: Math.max(1, getInt('#wiz-rem-max-fails', 3)),
        remedialCooldownMinutes: Math.max(1, getInt('#wiz-rem-cooldown-mins', 60)),
        remedialTabSwitchLimit: Math.max(1, getInt('#wiz-rem-tab-limit', 3)),
        remedialNoBacktrack: true,
        wordsRemedialAnswer: getVal('#wiz-words-rem-answer', 'written'),
        phrasesRemedialAnswer: getVal('#wiz-phrases-rem-answer', 'written'),
        wordsRemedialPace: Math.max(1, getInt('#wiz-words-rem-pace', 20)),
        phrasesRemedialPace: Math.max(1, getInt('#wiz-phrases-rem-pace', 30))
      };
    };

    const syncWizardValuesToSettings = () => {
      const vals = readWizardFormValues();
      const targets = currentScope === 'all' ? vocabClasses : [matchedClass];
      targets.forEach(c => {
        c.settings = { ...c.settings, ...vals };
      });

      // Update Live Duration Displays (only shown when Custom question count is active; hidden when ALL)
      const wordsTaskDurEl = overlay.querySelector('#wiz-words-task-dur-display');
      if (wordsTaskDurEl) wordsTaskDurEl.textContent = vals.wordsTaskQuestionsCustom ? `${vals.wordsTaskDur}m` : '';

      const phrasesTaskDurEl = overlay.querySelector('#wiz-phrases-task-dur-display');
      if (phrasesTaskDurEl) phrasesTaskDurEl.textContent = (matchedClass.hasPhrases && vals.phrasesTaskQuestionsCustom) ? `${vals.phrasesTaskDur}m` : '';

      const wordsExamDurEl = overlay.querySelector('#wiz-words-exam-dur-display');
      if (wordsExamDurEl) wordsExamDurEl.textContent = vals.wordsExamQuestionsCustom ? `${vals.wordsExamDur}m` : '';

      const phrasesExamDurEl = overlay.querySelector('#wiz-phrases-exam-dur-display');
      if (phrasesExamDurEl) phrasesExamDurEl.textContent = (matchedClass.hasPhrases && vals.phrasesExamQuestionsCustom) ? `${vals.phrasesExamDur}m` : '';

      // Update Preview Table
      const previewTableWrap = overlay.querySelector('#modal-matrix-table-wrap');
      if (previewTableWrap) {
        previewTableWrap.innerHTML = buildMatrixHtml(
          vocabClasses,
          matchedClass.id,
          false,
          previewFilterMode === 'active' ? matchedClass.id : null
        );
        wirePreviewTableTriggers();
      }
    };

    const wirePreviewTableTriggers = () => {
      overlay.querySelectorAll('.btn-unlock-row').forEach(btn => {
        btn.onclick = () => {
          const cid = btn.dataset.classId;
          const found = vocabClasses.find(c => String(c.id) === String(cid));
          if (found) {
            matchedClass = found;
            selectedThemes = null;
            reRenderWizardBody();
          }
        };
      });
    };

    const wireThemeSelector = () => {
      const themeContainer = overlay.querySelector('#wiz-theme-selector-container');
      if (!themeContainer) return;
      const availableThemes = getAvailableThemesForScope(matchedClass);

      const refreshThemeRow = () => {
        themeContainer.innerHTML = buildThemeSelectorRowHtml(matchedClass);
        wireThemeSelector();
      };

      themeContainer.querySelector('#wiz-theme-all-btn')?.addEventListener('click', () => {
        selectedThemes = null;
        refreshThemeRow();
      });

      themeContainer.querySelectorAll('.wiz-theme-pill-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const code = String(btn.dataset.themeCode || '').trim().toUpperCase();
          if (!code) return;
          if (!selectedThemes) {
            selectedThemes = new Set([code]);
          } else if (selectedThemes.has(code)) {
            selectedThemes.delete(code);
            if (selectedThemes.size === 0) selectedThemes = null;
          } else {
            selectedThemes.add(code);
            if (availableThemes.length > 0 && selectedThemes.size >= availableThemes.length) {
              selectedThemes = null;
            }
          }
          refreshThemeRow();
        });
      });
    };

    const wireWizardInputs = () => {
      // 1. Target Class Selection dropdown
      const classSelect = overlay.querySelector('#wiz-active-class-select');
      if (classSelect) {
        classSelect.onchange = () => {
          const found = vocabClasses.find(c => String(c.id) === String(classSelect.value));
          if (found) {
            matchedClass = found;
            selectedThemes = null;
            reRenderWizardBody();
          }
        };
      }

      // 2. Segmented Scope Toggle
      overlay.querySelectorAll('.wiz-scope-btn').forEach(btn => {
        btn.onclick = () => {
          currentScope = btn.dataset.scope || 'this';
          selectedThemes = null;
          overlay.querySelectorAll('.wiz-scope-btn').forEach(b => {
            const isActive = b.dataset.scope === currentScope;
            b.classList.toggle('active', isActive);
            b.style.background = isActive ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25)' : 'transparent';
            b.style.color = isActive ? 'var(--quad-c)' : '#94a3b8';
            b.style.fontWeight = isActive ? 'var(--fw-strong)' : 'var(--fw-body)';
          });
          const themeContainer = overlay.querySelector('#wiz-theme-selector-container');
          if (themeContainer) {
            themeContainer.innerHTML = buildThemeSelectorRowHtml(matchedClass);
            wireThemeSelector();
          }
          syncWizardValuesToSettings();
        };
      });

      wireThemeSelector();

      // 3. Question Order Segmented Toggles
      overlay.querySelectorAll('.wiz-order-task-btn').forEach(btn => {
        btn.onclick = () => {
          const val = btn.dataset.val;
          const hiddenInp = overlay.querySelector('#wiz-task-order');
          if (hiddenInp) hiddenInp.value = val;
          overlay.querySelectorAll('.wiz-order-task-btn').forEach(b => {
            const isActive = b.dataset.val === val;
            b.classList.toggle('active', isActive);
            b.style.background = isActive ? 'rgba(108, 230, 21,0.22)' : 'transparent';
            b.style.color = isActive ? 'var(--quad-c)' : '#94a3b8';
            b.style.fontWeight = isActive ? 'var(--fw-strong)' : 'var(--fw-body)';
          });
          syncWizardValuesToSettings();
        };
      });

      overlay.querySelectorAll('.wiz-order-exam-btn').forEach(btn => {
        btn.onclick = () => {
          const val = btn.dataset.val;
          const hiddenInp = overlay.querySelector('#wiz-exam-order');
          if (hiddenInp) hiddenInp.value = val;
          overlay.querySelectorAll('.wiz-order-exam-btn').forEach(b => {
            const isActive = b.dataset.val === val;
            b.classList.toggle('active', isActive);
            b.style.background = isActive ? 'rgba(239, 68, 68,0.22)' : 'transparent';
            b.style.color = isActive ? '#ef4444' : '#94a3b8';
            b.style.fontWeight = isActive ? 'var(--fw-strong)' : 'var(--fw-body)';
          });
          syncWizardValuesToSettings();
        };
      });

      // 4. Preset Pill Buttons
      overlay.querySelectorAll('.wiz-preset-pill, .wiz-preset-pill-mini').forEach(btn => {
        btn.onclick = () => {
          const targetId = btn.dataset.target;
          const val = btn.dataset.val;
          const inp = overlay.querySelector('#' + targetId);
          if (inp && val !== undefined) {
            inp.value = val;
            btn.parentElement?.querySelectorAll('.active')?.forEach(a => a.classList.remove('active'));
            btn.classList.add('active');
            syncWizardValuesToSettings();
          }
        };
      });

      // 5. Questions Unified Capsule Toggles & Listeners
      const updateCapsuleUi = (chk) => {
        const capsule = overlay.querySelector('#' + chk.dataset.capsule);
        const inp = overlay.querySelector('#' + chk.dataset.target);
        const btnAll = overlay.querySelector('#' + chk.dataset.btnAll);
        const customLabel = overlay.querySelector('#' + chk.dataset.customLabel);
        const accentColor = chk.dataset.color || 'var(--quad-c)';
        const accentRgb = chk.dataset.rgb || '108, 230, 21';
        const isChecked = chk.checked;

        if (capsule) {
          capsule.style.borderColor = isChecked ? accentColor : 'rgba(255,255,255,0.2)';
        }
        if (btnAll) {
          btnAll.style.background = !isChecked ? `rgba(${accentRgb},0.25)` : 'transparent';
          btnAll.style.color = !isChecked ? accentColor : '#64748b';
          btnAll.style.fontWeight = !isChecked ? 'var(--fw-strong)' : 'var(--fw-body)';
        }
        if (customLabel) {
          customLabel.style.background = isChecked ? `rgba(${accentRgb},0.12)` : 'transparent';
        }
        if (inp) {
          inp.disabled = !isChecked;
          inp.style.color = isChecked ? '#cccccc' : '#64748b';
          inp.style.opacity = isChecked ? '1' : '0.4';
          if (isChecked) inp.focus();
        }
      };

      overlay.querySelectorAll('.wiz-q-custom-check').forEach(chk => {
        chk.onchange = () => {
          updateCapsuleUi(chk);
          syncWizardValuesToSettings();
        };
      });

      overlay.querySelectorAll('.wiz-q-btn-all').forEach(btn => {
        btn.onclick = (e) => {
          e.preventDefault();
          const chk = overlay.querySelector('#' + btn.dataset.targetCheck);
          if (chk && chk.checked) {
            chk.checked = false;
            updateCapsuleUi(chk);
            syncWizardValuesToSettings();
          }
        };
      });

      overlay.querySelectorAll('.wiz-q-num-input').forEach(inp => {
        inp.addEventListener('focus', () => {
          const chk = overlay.querySelector('#' + inp.dataset.check);
          if (chk && !chk.checked) {
            chk.checked = true;
            updateCapsuleUi(chk);
            syncWizardValuesToSettings();
          }
        });
      });

      // 6. Live Input & Select Listeners
      overlay.querySelectorAll('#wiz-task-reps, #wiz-task-min-score, #wiz-task-tab-limit, #wiz-words-task-questions, #wiz-words-task-answer, #wiz-words-task-pace, #wiz-phrases-task-questions, #wiz-phrases-task-answer, #wiz-phrases-task-pace, #wiz-exam-min-score, #wiz-exam-tab-limit, #wiz-words-exam-questions, #wiz-words-exam-answer, #wiz-words-exam-pace, #wiz-phrases-exam-questions, #wiz-phrases-exam-answer, #wiz-phrases-exam-pace, #wiz-rem-window-hours, #wiz-rem-max-fails, #wiz-rem-cooldown-mins, #wiz-rem-tab-limit, #wiz-words-rem-answer, #wiz-words-rem-pace, #wiz-phrases-rem-answer, #wiz-phrases-rem-pace').forEach(el => {
        el.addEventListener('input', syncWizardValuesToSettings);
        el.addEventListener('change', syncWizardValuesToSettings);
      });

      // Suggest default pace per DECISION-063 SSOT when Answer Mode changes (Words vs Phrases)
      const ANSWER_PACE_PAIRS = [
        ['#wiz-words-task-answer', 'wiz-words-task-pace', 'words'],
        ['#wiz-phrases-task-answer', 'wiz-phrases-task-pace', 'phrases'],
        ['#wiz-words-exam-answer', 'wiz-words-exam-pace', 'words'],
        ['#wiz-phrases-exam-answer', 'wiz-phrases-exam-pace', 'phrases']
      ];
      const WORDS_PACE_BY_MODE = { spoken: 10, selection: 10, written: 15, mixed: 15 };
      const PHRASES_PACE_BY_MODE = { spoken: 20, selection: 10, written: 20, mixed: 15 };
      ANSWER_PACE_PAIRS.forEach(([ansSel, paceId, category]) => {
        const ansEl = overlay.querySelector(ansSel);
        if (!ansEl) return;
        ansEl.addEventListener('change', () => {
          const map = category === 'phrases' ? PHRASES_PACE_BY_MODE : WORDS_PACE_BY_MODE;
          const suggested = map[ansEl.value] ?? (category === 'phrases' ? 20 : 10);
          const paceInp = overlay.querySelector('#' + paceId);
          if (paceInp && !paceInp.disabled) {
            paceInp.value = String(suggested);
            overlay.querySelectorAll(`[data-target="${paceId}"]`).forEach(p => {
              p.classList.toggle('active', parseInt(p.dataset.val, 10) === suggested);
            });
            syncWizardValuesToSettings();
          }
        });
      });

      // 7. Preview Table Filter & Collapse Controls
      const btnFilterActive = overlay.querySelector('#wiz-btn-filter-active');
      const btnFilterAll = overlay.querySelector('#wiz-btn-filter-all');
      if (btnFilterActive && btnFilterAll) {
        btnFilterActive.onclick = () => {
          previewFilterMode = 'active';
          btnFilterActive.style.background = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25)';
          btnFilterActive.style.color = 'var(--quad-c)';
          btnFilterActive.style.fontWeight = 'var(--fw-strong)';
          btnFilterAll.style.background = 'transparent';
          btnFilterAll.style.color = '#94a3b8';
          btnFilterAll.style.fontWeight = 'var(--fw-body)';
          const wrap = overlay.querySelector('#modal-matrix-table-wrap');
          if (wrap) {
            wrap.style.maxHeight = '250px';
            wrap.innerHTML = buildMatrixHtml(vocabClasses, matchedClass.id, false, matchedClass.id);
            wirePreviewTableTriggers();
          }
        };
        btnFilterAll.onclick = () => {
          previewFilterMode = 'all';
          btnFilterAll.style.background = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25)';
          btnFilterAll.style.color = 'var(--quad-c)';
          btnFilterAll.style.fontWeight = 'var(--fw-strong)';
          btnFilterActive.style.background = 'transparent';
          btnFilterActive.style.color = '#94a3b8';
          btnFilterActive.style.fontWeight = 'var(--fw-body)';
          const wrap = overlay.querySelector('#modal-matrix-table-wrap');
          if (wrap) {
            wrap.style.maxHeight = '320px';
            wrap.innerHTML = buildMatrixHtml(vocabClasses, matchedClass.id, false, null);
            wirePreviewTableTriggers();
          }
        };
      }

      const btnToggleMatrix = overlay.querySelector('#wiz-btn-toggle-matrix');
      if (btnToggleMatrix) {
        btnToggleMatrix.onclick = () => {
          isPreviewVisible = !isPreviewVisible;
          const wrap = overlay.querySelector('#modal-matrix-table-wrap');
          if (wrap) wrap.style.display = isPreviewVisible ? 'block' : 'none';
          btnToggleMatrix.innerHTML = isPreviewVisible
            ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg><span>Hide Preview</span>'
            : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg><span>Show Preview</span>';
        };
      }

      wirePreviewTableTriggers();
    };

    const reRenderWizardBody = () => {
      const bodyContent = overlay.querySelector('#vocab-modal-body-content');
      if (bodyContent) {
        bodyContent.innerHTML = buildWizardPanelsHtml(matchedClass);
        wireWizardInputs();
      }
    };

    wireWizardInputs();

    // 1. UPDATE SETTINGS ONLY
    overlay.querySelector('#modal-btn-update-only').onclick = async () => {
      const isApplyAll = currentScope === 'all';
      const targetIds = isApplyAll ? vocabClasses.map(c => c.id).filter(Boolean) : [matchedClass.id];
      const selectedThemeCodes = (selectedThemes && selectedThemes.size > 0) ? Array.from(selectedThemes) : null;

      const btn = overlay.querySelector('#modal-btn-update-only');
      btn.disabled = true;
      btn.innerHTML = `${getSvgIcon('clock', 14)} UPDATING...`;

      try {
        let updatedCount = 0;
        const vals = readWizardFormValues();
        for (const cid of targetIds) {
          if (!selectedThemeCodes) {
            await saveClassTestSettings(cid, vals, true);
          }
          await updateClassTestsConfig({
            classId: cid,
            themeCodes: selectedThemeCodes,
            taskRepetitions: vals.taskRepetitions,
            taskPassingScore: vals.taskMinScore,
            testPassingScore: vals.examMinScore,
            taskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
            wordsTaskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
            phrasesTaskDurationMinutes: vals.phrasesTaskQuestionsCustom ? vals.phrasesTaskDur : null,
            wordsExamDurationMinutes: vals.wordsExamQuestionsCustom ? vals.wordsExamDur : null,
            phrasesExamDurationMinutes: vals.phrasesExamQuestionsCustom ? vals.phrasesExamDur : null,
            wordsTaskPaceSeconds: vals.wordsTaskPace,
            phrasesTaskPaceSeconds: vals.phrasesTaskPace,
            wordsExamPaceSeconds: vals.wordsExamPace,
            phrasesExamPaceSeconds: vals.phrasesExamPace,
            wordsTaskAnswerType: vals.wordsTaskAnswer,
            phrasesTaskAnswerType: vals.phrasesTaskAnswer,
            wordsTestAnswerType: vals.wordsExamAnswer,
            phrasesTestAnswerType: vals.phrasesExamAnswer,
            taskQuestionOrder: vals.taskQuestionOrder,
            examQuestionOrder: vals.examQuestionOrder
          });
          updatedCount++;
        }

        const themeNote = selectedThemeCodes ? ` (Theme: ${selectedThemeCodes.join(', ')})` : '';
        showToast(`Settings updated successfully for ${updatedCount} Vocabulary class(es)${themeNote}!`, 'success');
        overlay.remove();
        if (onComplete) onComplete({ success: true, count: updatedCount });
      } catch (err) {
        console.error('[openVocabularySystemModal] Update error:', err);
        showToast('Failed to update settings: ' + err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = `${getSvgIcon('zap', 14)} UPDATE SETTINGS ONLY`;
      }
    };

    // 2. GENERATE & SYNC ALL
    overlay.querySelector('#modal-btn-generate-sync').onclick = async () => {
      const isApplyAll = currentScope === 'all';
      const targetClasses = isApplyAll ? vocabClasses : [matchedClass];
      const selectedThemeCodes = (selectedThemes && selectedThemes.size > 0) ? Array.from(selectedThemes) : null;

      const btn = overlay.querySelector('#modal-btn-generate-sync');
      btn.disabled = true;
      btn.innerHTML = `${getSvgIcon('clock', 14)} GENERATING & SYNCING...`;

      try {
        let totalTasks = 0;
        let totalExams = 0;
        const vals = readWizardFormValues();

        for (const tc of targetClasses) {
          if (!tc.id) continue;
          if (!selectedThemeCodes) {
            await saveClassTestSettings(tc.id, vals, true);
          }

          const res = await autoGenerateTestsHierarchy([tc.levelNumber], {
            programId: tc.programId,
            institutionId: tc.institutionId,
            explicitClassId: tc.id,
            themeCodes: selectedThemeCodes,
            category: tc.hasPhrases ? 'all' : 'words',
            taskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
            wordsTaskDurationMinutes: vals.wordsTaskQuestionsCustom ? vals.wordsTaskDur : null,
            phrasesTaskDurationMinutes: vals.phrasesTaskQuestionsCustom ? vals.phrasesTaskDur : null,
            wordsExamDurationMinutes: vals.wordsExamQuestionsCustom ? vals.wordsExamDur : null,
            phrasesExamDurationMinutes: vals.phrasesExamQuestionsCustom ? vals.phrasesExamDur : null,
            wordsTaskPaceSeconds: vals.wordsTaskPace,
            phrasesTaskPaceSeconds: vals.phrasesTaskPace,
            wordsExamPaceSeconds: vals.wordsExamPace,
            phrasesExamPaceSeconds: vals.phrasesExamPace,
            wordsTaskAnswerType: vals.wordsTaskAnswer,
            phrasesTaskAnswerType: vals.phrasesTaskAnswer,
            wordsTestAnswerType: vals.wordsExamAnswer,
            phrasesTestAnswerType: vals.phrasesExamAnswer,
            taskPassingScore: vals.taskMinScore,
            testPassingScore: vals.examMinScore,
            taskQuestionOrder: vals.taskQuestionOrder,
            examQuestionOrder: vals.examQuestionOrder
          });
          totalTasks += (res.tasks ?? 0);
          totalExams += (res.exams ?? 0);
        }

        if (typeof clearAdminCache === 'function') clearAdminCache('tests');
        const themeNote = selectedThemeCodes ? ` (Themes: ${selectedThemeCodes.join(', ')})` : '';
        showToast(`Auto-Gen Success${themeNote}: ${totalTasks} Tasks, ${totalExams} Exams synchronized!`, 'success');
        overlay.remove();
        if (onComplete) onComplete({ success: true, tasks: totalTasks, exams: totalExams });
      } catch (err) {
        console.error('[openVocabularySystemModal] Sync error:', err);
        showToast('Auto-Generate Failed: ' + err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = `${getSvgIcon('zap', 14)} GENERATE &amp; SYNC ALL`;
      }
    };

  } catch (err) {
    if (loading.parentNode) loading.remove();
    console.error('[openVocabularySystemModal] Error:', err);
    showToast('Failed to open Vocabulary System: ' + err.message, 'error');
  }
}

// Canonical Aliases for Backward Compatibility
export const openAutoGenerateModal = openVocabularySystemModal;
