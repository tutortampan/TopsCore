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
  clearAdminCache,
  adminFetchAll,
  escapeHtml,
  showToast
} from '../api.js?v=20261125_v688';
import { getSupabase } from '../supabase.js?v=20261027c';
import { getSvgIcon } from '../svg-icons.js?v=20261114_v487';
import { isVocabularyClass } from '../grading.js?v=20261106_v160';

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
    let settings = {
      taskRepetitions: 7,
      taskMinScore: 70,
      examMinScore: 60,
      taskQuestionOrder: 'random',
      examQuestionOrder: 'random',
      wordsTaskQuestions: 'ALL',
      phrasesTaskQuestions: 'ALL',
      wordsTaskAnswer: 'spoken',
      phrasesTaskAnswer: 'spoken',
      wordsTaskPace: 10,
      phrasesTaskPace: 20,
      wordsTaskDur: 7,
      phrasesTaskDur: 4,
      wordsExamQuestions: 'ALL',
      phrasesExamQuestions: 'ALL',
      wordsExamAnswer: 'spoken',
      phrasesExamAnswer: 'selection',
      wordsExamPace: 10,
      phrasesExamPace: 10,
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

    enriched.push({
      ...kc,
      id: classId,
      vaultWordsPerTask,
      vaultPhrasesPerTask,
      vaultWordsPerExam,
      vaultPhrasesPerExam,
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
  let rowsHtml = '';
  const classesToRender = filterClassId
    ? vocabClasses.filter(c => String(c.id) === String(filterClassId))
    : vocabClasses;

  const getProgBadge = (prog) => {
    return `<span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:600;">${escapeHtml(prog || '—')}</span>`;
  };

  classesToRender.forEach(c => {
    const isThisActive = isAllUnlocked || (activeClassId && String(c.id) === String(activeClassId));
    const instBadge = `<span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:700;">${escapeHtml(c.institution)}</span>`;

    const progBadge = getProgBadge(c.program);
    const levelBadge = `<span style="color:var(--admin-text-muted, #94a3b8); font-size:12px; font-weight:600; font-variant-numeric:tabular-nums;">${escapeHtml(c.levelLabel)}</span>`;

    const statusBadge = isThisActive
      ? '<span style="color:var(--grade-b,#95ff00); font-size:12px; font-weight:800; display:inline-flex; align-items:center; gap:4px; white-space:nowrap;">● ACTIVE</span>'
      : `<button type="button" class="btn btn-ghost btn-sm btn-unlock-row" data-class-id="${c.id}" style="font-size:12px; padding:2px 8px; color:var(--admin-text-muted, #94a3b8); border:1px solid rgba(255,255,255,0.12); border-radius:4px; cursor:pointer; white-space:nowrap;" title="Unlock this class for editing">${getSvgIcon('lock', 12)} LOCKED</button>`;

    const s = c.settings || {};
    const taskReps = s.taskRepetitions === 14 ? 7 : (s.taskRepetitions || 7);

    // Helper for input generator
    const makeInput = (field, val, type = 'number', width = '55px', suffix = '', extra = '') => {
      if (!isThisActive) {
        return `<span style="font-weight:var(--fw-strong, 600); color:var(--admin-text-main, #f8fafc); font-size:12px; font-variant-numeric:tabular-nums; white-space:nowrap;">${escapeHtml(String(val))}${suffix}</span>`;
      }
      return `
        <div style="display:inline-flex; align-items:center; justify-content:center; gap:3px;">
          <input type="${type}" class="form-control form-control-sm matrix-input" data-class-id="${c.id}" data-field="${field}" value="${escapeHtml(String(val))}" style="height:30px !important; width:${width}; font-size:12px; font-weight:var(--fw-strong, 700); text-align:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid var(--admin-border-active, rgba(56,189,248,0.4)); border-radius:4px; color:var(--admin-text-main, #ffffff); padding:0 3px;" ${extra} />
          ${suffix ? `<span style="font-size:12px; font-weight:var(--fw-strong, 700); color:var(--admin-text-muted, #94a3b8);">${suffix}</span>` : ''}
        </div>
      `;
    };

    const makeSelect = (field, currentVal, options, width = '190px') => {
      const opt = options.find(o => o.value === currentVal);
      const label = opt ? opt.label : currentVal;
      if (!isThisActive) {
        return `<span style="font-size:12px; font-weight:var(--fw-strong, 600); color:var(--admin-text-main, #cbd5e1); white-space:nowrap;">${escapeHtml(label)}</span>`;
      }
      return `
        <select class="form-control form-control-sm matrix-select" data-class-id="${c.id}" data-field="${field}" style="height:30px !important; width:${width}; font-size:12px; font-weight:var(--fw-strong, 600); background:var(--admin-surface-subtle, #0d1424); border:1px solid var(--admin-border-active, rgba(56,189,248,0.4)); border-radius:4px; color:var(--admin-text-main, #ffffff); padding:0 6px; white-space:nowrap;">
          ${options.map(o => `<option value="${o.value}" ${o.value === currentVal ? 'selected' : ''} style="background:var(--admin-bg-card, #0f172a); color:var(--admin-text-main, #f8fafc);">${escapeHtml(o.label)}</option>`).join('')}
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

    const rowBg = isThisActive ? 'background:rgba(56,189,248,0.04);' : 'opacity:0.85;';
    const tdBase = 'padding:0 8px; height:30px; vertical-align:middle; white-space:nowrap; overflow:visible !important; text-overflow:clip !important;';

    // 1. Words Task Row
    rowsHtml += `
      <tr class="matrix-row ${isThisActive ? 'row-active' : 'row-locked'}" data-class-id="${c.id}" data-vault-q="${c.vaultWordsPerTask || 20}" style="${rowBg} border-bottom:1px solid rgba(255,255,255,0.06);">
        <td style="${tdBase} text-align:center;">${instBadge}</td>
        <td style="${tdBase} text-align:center;">${progBadge}</td>
        <td style="${tdBase} text-align:center;">${levelBadge}</td>
        <td class="super-hdr-divider" style="${tdBase} font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--task-color, #95ff00); font-weight:800; font-size:12px;">TASK</span></td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:700; font-size:12px;">WORD</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskRepetitions', taskReps, 'number', '55px', '', 'min="1" max="7"')}</td>
        <td style="${tdBase}">${makeSelect('wordsTaskAnswer', s.wordsTaskAnswer || 'spoken', answerModeOptions, '190px')}</td>
        <td style="${tdBase} text-align:center;">${makeSelect('taskQuestionOrder', s.taskQuestionOrder || 'random', orderOptions, '95px')}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsTaskPace', s.wordsTaskPace || 10, 'number', '50px', 's', 'min="5" max="60"')}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsTaskDur', s.wordsTaskDur || 7, 'number', '50px', 'm', 'min="1" max="120"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskMinScore', s.taskMinScore || 70, 'number', '50px', '%', 'min="1" max="100"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('wordsTaskQuestions', s.wordsTaskQuestions || 'ALL', 'text', '60px')}</td>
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
          <td class="super-hdr-divider" style="${tdBase} font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--task-color, #95ff00); font-weight:800; font-size:12px;">TASK</span></td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:700; font-size:12px;">PHRASE</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskRepetitions', taskReps, 'number', '55px', '', 'min="1" max="7"')}</td>
          <td style="${tdBase}">${makeSelect('phrasesTaskAnswer', s.phrasesTaskAnswer || 'spoken', answerModeOptions, '190px')}</td>
          <td style="${tdBase} text-align:center;">${makeSelect('taskQuestionOrder', s.taskQuestionOrder || 'random', orderOptions, '95px')}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesTaskPace', s.phrasesTaskPace || 20, 'number', '50px', 's', 'min="5" max="60"')}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesTaskDur', s.phrasesTaskDur || 4, 'number', '50px', 'm', 'min="1" max="120"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('taskMinScore', s.taskMinScore || 70, 'number', '50px', '%', 'min="1" max="100"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('phrasesTaskQuestions', s.phrasesTaskQuestions || 'ALL', 'text', '60px')}</td>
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
        <td class="super-hdr-divider" style="${tdBase} font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--exam-color, #ff2d87); font-weight:800; font-size:12px;">EXAM</span></td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:700; font-size:12px;">WORD</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:#64748b; font-size:12px; font-weight:700;">1x (Final)</span></td>
        <td style="${tdBase}">${makeSelect('wordsExamAnswer', s.wordsExamAnswer || 'spoken', answerModeOptions, '190px')}</td>
        <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions, '95px')}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsExamPace', s.wordsExamPace || 10, 'number', '50px', 's', 'min="5" max="60"')}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsExamDur', s.wordsExamDur || (c.hasPhrases ? 27 : 20), 'number', '50px', 'm', 'min="1" max="120"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '50px', '%', 'min="1" max="100"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('wordsExamQuestions', s.wordsExamQuestions || 'ALL', 'text', '60px')}</td>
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
          <td class="super-hdr-divider" style="${tdBase} font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--exam-color, #ff2d87); font-weight:800; font-size:12px;">EXAM</span></td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:700; font-size:12px;">PHRASE</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:#64748b; font-size:12px; font-weight:700;">1x (Final)</span></td>
          <td style="${tdBase}">${makeSelect('phrasesExamAnswer', s.phrasesExamAnswer || 'selection', answerModeOptions, '190px')}</td>
          <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions, '95px')}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesExamPace', s.phrasesExamPace || 10, 'number', '50px', 's', 'min="5" max="60"')}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesExamDur', s.phrasesExamDur || 7, 'number', '50px', 'm', 'min="1" max="120"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '50px', '%', 'min="1" max="100"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('phrasesExamQuestions', s.phrasesExamQuestions || 'ALL', 'text', '60px')}</td>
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
        <td class="super-hdr-divider" style="${tdBase} font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
        <td style="${tdBase} text-align:center;"><span style="color:#facc15; font-weight:800; font-size:12px;">REMEDIAL</span></td>
        <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:700; font-size:12px;">WORD</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:#facc15; font-size:12px; font-weight:700;">${s.remedialMaxFails || 3}x / ${s.remedialCooldownMinutes || 60}m</span></td>
        <td style="${tdBase}">${makeSelect('wordsRemedialAnswer', s.wordsRemedialAnswer || 'spoken', answerModeOptions, '190px')}</td>
        <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions, '95px')}</td>
        <td style="${tdBase} text-align:center;">${makeInput('wordsRemedialPace', s.wordsRemedialPace || 5, 'number', '50px', 's', 'min="1" max="60"')}</td>
        <td style="${tdBase} text-align:center;"><span style="color:#facc15; font-size:12px; font-weight:700;">${remWinHrs}h win</span></td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '50px', '%', 'min="1" max="100"')}</td>
        <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:700;">${escapeHtml(s.wordsRemedialQuestions || 'ALL')}</span></td>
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
          <td class="super-hdr-divider" style="${tdBase} font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(c.name)}</td>
          <td style="${tdBase} text-align:center;"><span style="color:#facc15; font-weight:800; font-size:12px;">REMEDIAL</span></td>
          <td style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-weight:700; font-size:12px;">PHRASE</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:#facc15; font-size:12px; font-weight:700;">${s.remedialMaxFails || 3}x / ${s.remedialCooldownMinutes || 60}m</span></td>
          <td style="${tdBase}">${makeSelect('phrasesRemedialAnswer', s.phrasesRemedialAnswer || 'spoken', answerModeOptions, '190px')}</td>
          <td style="${tdBase} text-align:center;">${makeSelect('examQuestionOrder', s.examQuestionOrder || 'random', orderOptions, '95px')}</td>
          <td style="${tdBase} text-align:center;">${makeInput('phrasesRemedialPace', s.phrasesRemedialPace || 10, 'number', '50px', 's', 'min="1" max="60"')}</td>
          <td style="${tdBase} text-align:center;"><span style="color:#facc15; font-size:12px; font-weight:700;">${remWinHrs}h win</span></td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;">${makeInput('examMinScore', s.examMinScore || 60, 'number', '50px', '%', 'min="1" max="100"')}</td>
          <td class="super-hdr-divider" style="${tdBase} text-align:center;"><span style="color:var(--admin-text-main, #f8fafc); font-size:12px; font-weight:700;">${escapeHtml(s.phrasesRemedialQuestions || 'ALL')}</span></td>
          <td style="${tdBase} text-align:center;">${statusBadge}</td>
        </tr>
      `;
    }
  });

  return `
    <div class="table-wrap vocab-matrix-wrap" style="overflow-x:auto !important; overflow-y:auto !important; flex:1 1 0; min-height:0; width:100%; border:1px solid rgba(255,255,255,0.1); border-radius:6px; background:var(--admin-bg-card, #0f172a);">
      <style>
        .vocab-matrix-wrap {
          overflow-x: auto !important;
          overflow-y: auto !important;
        }
        .vocab-matrix-table {
          table-layout: auto !important;
        }
        .vocab-matrix-table td,
        .vocab-matrix-table th {
          overflow: visible !important;
          text-overflow: clip !important;
          white-space: nowrap !important;
          padding: 0 8px !important;
        }
        .vocab-matrix-table tbody tr,
        .vocab-matrix-table tbody td {
          height: 30px !important;
          min-height: 30px !important;
          vertical-align: middle !important;
          box-sizing: border-box !important;
        }
      </style>
      <table class="table vocab-matrix-table datagrid-table" style="min-width:100%; width:max-content; border-collapse:collapse; font-size:12px; white-space:nowrap;">
        <thead class="datagrid-thead has-super-headers" style="position:sticky; top:0; z-index:10; background:var(--admin-header-bg, #1e293b);">
          <tr class="datagrid-super-header-row" style="height:30px;">
            <th colspan="4" class="super-hdr super-hdr-divider" style="text-align:center; font-weight:800; color:#38bdf8; font-size:12px; text-transform:uppercase;">CURRICULUM IDENTITY</th>
            <th colspan="3" class="super-hdr super-hdr-divider" style="text-align:center; font-weight:800; color:#95ff00; font-size:12px; text-transform:uppercase;">TEST STRUCTURE</th>
            <th colspan="5" class="super-hdr super-hdr-divider" style="text-align:center; font-weight:800; color:var(--grade-star, #a855f7); font-size:12px; text-transform:uppercase;">RULES &amp; TIMING</th>
            <th colspan="1" class="super-hdr super-hdr-divider" style="text-align:center; font-weight:800; color:#a5b4fc; font-size:12px; text-transform:uppercase;">CONTENT</th>
            <th colspan="1" class="super-hdr" style="text-align:center; font-weight:800; color:#38bdf8; font-size:12px; text-transform:uppercase;">GOVERNANCE</th>
          </tr>
          <tr class="datagrid-sub-header-row" style="height:30px;">
            <th style="width:85px; min-width:85px; padding:0 6px; text-align:center; color:#38bdf8; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">INSTITUTION</th>
            <th style="width:85px; min-width:85px; padding:0 6px; text-align:center; color:#38bdf8; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">PROGRAM</th>
            <th style="width:65px; min-width:65px; padding:0 6px; text-align:center; color:#38bdf8; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">LEVEL</th>
            <th class="super-hdr-divider" style="width:190px; min-width:190px; padding:0 8px; text-align:left; color:#38bdf8; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">CLASS</th>
            <th style="width:70px; min-width:70px; padding:0 6px; text-align:center; color:#95ff00; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">TYPE</th>
            <th style="width:75px; min-width:75px; padding:0 6px; text-align:center; color:#95ff00; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">FORMAT</th>
            <th class="super-hdr-divider" style="width:95px; min-width:95px; padding:0 6px; text-align:center; color:#95ff00; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">REPETITIONS</th>
            <th style="width:180px; min-width:180px; padding:0 8px; text-align:left; color:var(--grade-star, #a855f7); font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">MODULE</th>
            <th style="width:85px; min-width:85px; padding:0 6px; text-align:center; color:var(--grade-star, #a855f7); font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">ORDER</th>
            <th style="width:105px; min-width:105px; padding:0 6px; text-align:center; color:var(--grade-star, #a855f7); font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">DUR / QUESTION</th>
            <th style="width:80px; min-width:80px; padding:0 6px; text-align:center; color:var(--grade-star, #a855f7); font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">DURATION</th>
            <th class="super-hdr-divider" style="width:85px; min-width:85px; padding:0 6px; text-align:center; color:var(--grade-star, #a855f7); font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">PASS RATE</th>
            <th class="super-hdr-divider" style="width:80px; min-width:80px; padding:0 6px; text-align:center; color:#a5b4fc; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">QUESTIONS</th>
            <th style="width:85px; min-width:85px; padding:0 6px; text-align:center; color:#38bdf8; font-size:12px; text-transform:uppercase; letter-spacing:0.04em;">STATUS</th>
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
    taskRepetitions: Math.max(1, parseInt(values.taskRepetitions, 10) || 7),
    taskMinScore: Math.min(100, Math.max(1, parseInt(values.taskMinScore, 10) || 70)),
    examMinScore: Math.min(100, Math.max(1, parseInt(values.examMinScore, 10) || 60)),
    taskQuestionOrder: values.taskQuestionOrder === 'sequential' ? 'sequential' : 'random',
    examQuestionOrder: values.examQuestionOrder === 'sequential' ? 'sequential' : 'random',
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
            label: 'CEC — Cake English Course',
            icon: getSvgIcon('book', 14),
            val: cecVocabClasses.length,
            valColor: '#ff2d87'
          },
          {
            id: 'TOP',
            label: 'TOP — Top Occupational Program',
            icon: getSvgIcon('award', 14),
            val: topVocabClasses.length,
            valColor: '#38bdf8'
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
        <div style="display:inline-flex; align-items:center; gap:2px; background:var(--admin-input-bg, rgba(255,255,255,0.05)); border:1px solid var(--admin-border-subtle, rgba(255,255,255,0.12)); border-radius:4px; padding:2px; margin-right:6px;">
          <button type="button" onclick="window._switchVocabSystemTenant('CEC')" style="height:30px; padding:0 8px; font-size:12px; font-weight:800; border:none; border-radius:3px; cursor:pointer; background:${activeVocabTenant === 'CEC' ? 'rgba(255,45,135,0.2)' : 'transparent'}; color:${activeVocabTenant === 'CEC' ? '#ff2d87' : 'var(--admin-text-muted, #94a3b8)'};">CEC (${cecVocabClasses.length})</button>
          <button type="button" onclick="window._switchVocabSystemTenant('TOP')" style="height:30px; padding:0 8px; font-size:12px; font-weight:800; border:none; border-radius:3px; cursor:pointer; background:${activeVocabTenant === 'TOP' ? 'rgba(56,189,248,0.2)' : 'transparent'}; color:${activeVocabTenant === 'TOP' ? '#38bdf8' : 'var(--admin-text-muted, #94a3b8)'};">TOP (${topVocabClasses.length})</button>
        </div>
      ` : '';
      const leftHtml = `
        <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-main, #cbd5e1); font-weight:600; white-space:nowrap;">
          ${tenantPillHtml}
          <span style="font-weight:800; color:${activeVocabTenant === 'CEC' ? '#ff2d87' : '#38bdf8'}; text-transform:uppercase;">${activeVocabTenant} VOCABULARY SYSTEM:</span>
          <span>Target: <strong style="color:var(--admin-text-main, #f8fafc);">${isAllUnlocked ? `All ${activeVocabTenant} Vocabulary Classes` : escapeHtml(activeClass?.name || '—')}</strong></span>
          ${isAllUnlocked ? '<span class="badge" style="background:rgba(255,140,0,0.2); color:#FF8C00; font-weight:700;">ALL UNLOCKED</span>' : ''}
        </div>
      `;

      const rightHtml = `
        <div style="display:inline-flex; align-items:center; gap:8px; white-space:nowrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-toggle-unlock-all" style="height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:700; border-radius:4px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; border-color:${isAllUnlocked ? '#FF8C00' : 'rgba(255,255,255,0.2)'}; color:${isAllUnlocked ? '#FF8C00' : '#cbd5e1'};" title="Toggle full matrix editing">
            ${getSvgIcon('unlock', 13)} ${isAllUnlocked ? 'Lock Other Classes' : 'Unlock All Classes'}
          </button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-page-open-vault" style="height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:700; border-radius:4px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; border-color:var(--grade-star, #a855f7); color:var(--grade-star, #a855f7);" title="Open Topic Blueprint &amp; Vocabulary Vault">
            ${getSvgIcon('book-open', 13)} Vault ↗
          </button>
          <button type="button" class="btn btn-outline btn-sm" onclick="if(window.toggleClassesHubView){window.toggleClassesHubView('CARDS');}" style="height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:700; border-radius:4px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; border-color:var(--admin-text-muted, #94a3b8); color:var(--admin-text-muted, #94a3b8);" title="Switch to Class Directory Overview">
            ${getSvgIcon('grid', 13)} Directory Cards
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-save-page-settings" style="height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:700; border-radius:4px; cursor:pointer; display:inline-flex; align-items:center; gap:5px;" title="Save settings without generating new tests">
            ${getSvgIcon('save', 14)} Update Settings
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-sync-page-all" style="height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:800; border-radius:4px; cursor:pointer; background:var(--primary-tactical, #38bdf8); color:#0f172a; display:inline-flex; align-items:center; gap:5px;" title="Generate and synchronize tests for active class">
            ${getSvgIcon('zap', 14)} Generate &amp; Sync
          </button>
        </div>
      `;

      if (typeof window.setBottomInfobar === 'function') {
        window.setBottomInfobar(leftHtml, rightHtml);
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
        <p style="font-weight:700;">Failed to load Vocabulary System Matrix</p>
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
  loading.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:var(--admin-bg-card, #0f172a);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;color:white;';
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
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.8);backdrop-filter:blur(6px);z-index:10000;display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;animation:fadeIn 0.15s ease-out;';

    let currentScope = 'this';
    let selectedThemes = null; // null = ALL THEMES, Set<string> = specific theme codes
    let previewFilterMode = 'active'; // 'active' (4 rows) or 'all' (24 rows)
    let isPreviewVisible = false;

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
        ? 'background:rgba(56,189,248,0.25); border:1px solid #38bdf8; color:#38bdf8; font-weight:800;'
        : 'background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.15); color:var(--admin-text-muted, #94a3b8); font-weight:700;';

      const themePillsHtml = availableThemes.map(t => {
        const isSelected = !isAllMode && selectedThemes.has(t.code);
        const pillStyle = isSelected
          ? 'background:rgba(56,189,248,0.22); border:1px solid #38bdf8; color:#ffffff; font-weight:800;'
          : 'background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); color:var(--admin-text-main, #cbd5e1); font-weight:600;';
        return `
          <button type="button" class="wiz-theme-pill-btn ${isSelected ? 'active' : ''}" data-theme-code="${escapeHtml(t.code)}" style="height:30px; padding:0 10px; border-radius:4px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; white-space:nowrap; transition:all 0.12s ease; ${pillStyle}" title="Toggle Theme ${escapeHtml(t.displayCode)} — ${escapeHtml(t.name)}">
            <span style="color:${isSelected ? '#38bdf8' : '#94a3b8'}; font-weight:800;">${escapeHtml(t.displayCode)}</span>
            <span>— ${escapeHtml(t.name)}</span>
          </button>
        `;
      }).join('');

      const hintText = availableThemes.length === 0
        ? 'No themes found in Vocabulary Vault'
        : (isAllMode
            ? `Applying to all ${availableThemes.length} theme(s)`
            : `Applying to ${selectedThemes.size} of ${availableThemes.length} theme(s) only`);
      const hintColor = (!isAllMode && availableThemes.length > 0) ? '#fbbf24' : '#94a3b8';

      return `
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; border-top:1px solid rgba(56,189,248,0.15); padding-top:8px;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex:1;">
            <span style="color:#38bdf8;">${getSvgIcon('layers', 15)}</span>
            <span style="font-size:12px; font-weight:800; color:#38bdf8; text-transform:uppercase; letter-spacing:0.04em; white-space:nowrap;">APPLY TO THEMES:</span>
            <div id="wiz-theme-pills-wrap" style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <button type="button" id="wiz-theme-all-btn" class="wiz-theme-all-btn ${isAllMode ? 'active' : ''}" style="height:30px; padding:0 10px; border-radius:4px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; white-space:nowrap; transition:all 0.12s ease; ${allBtnStyle}">
                ALL THEMES
              </button>
              ${themePillsHtml}
            </div>
          </div>
          <span id="wiz-theme-selection-hint" style="font-size:12px; font-weight:700; color:${hintColor}; white-space:nowrap;">${escapeHtml(hintText)}</span>
        </div>
      `;
    };

    const buildWizardPanelsHtml = (activeClass) => {
      const s = activeClass.settings || {};
      const taskReps = s.taskRepetitions === 14 ? 7 : (s.taskRepetitions || 7);

      const isWordsTaskCustom = Boolean(s.wordsTaskQuestionsCustom) && s.wordsTaskQuestions && String(s.wordsTaskQuestions).toUpperCase() !== 'ALL';
      const wordsTaskNum = (s.wordsTaskQuestions && String(s.wordsTaskQuestions).toUpperCase() !== 'ALL') ? String(s.wordsTaskQuestions) : '10';

      const isPhrasesTaskCustom = Boolean(s.phrasesTaskQuestionsCustom) && s.phrasesTaskQuestions && String(s.phrasesTaskQuestions).toUpperCase() !== 'ALL';
      const phrasesTaskNum = (s.phrasesTaskQuestions && String(s.phrasesTaskQuestions).toUpperCase() !== 'ALL') ? String(s.phrasesTaskQuestions) : '10';

      const isWordsExamCustom = Boolean(s.wordsExamQuestionsCustom) && s.wordsExamQuestions && String(s.wordsExamQuestions).toUpperCase() !== 'ALL';
      const wordsExamNum = (s.wordsExamQuestions && String(s.wordsExamQuestions).toUpperCase() !== 'ALL') ? String(s.wordsExamQuestions) : (activeClass.hasPhrases ? '30' : '20');

      const isPhrasesExamCustom = Boolean(s.phrasesExamQuestionsCustom) && s.phrasesExamQuestions && String(s.phrasesExamQuestions).toUpperCase() !== 'ALL';
      const phrasesExamNum = (s.phrasesExamQuestions && String(s.phrasesExamQuestions).toUpperCase() !== 'ALL') ? String(s.phrasesExamQuestions) : '10';

      return `
        <!-- Wizard Scope & Active Class Bar -->
        <div class="wizard-panel card-scope" style="background:#131c31; border:1px solid rgba(56,189,248,0.25); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="color:#38bdf8;">${getSvgIcon('book-open', 16)}</span>
              <span style="font-size:12px; font-weight:800; color:#38bdf8; text-transform:uppercase; letter-spacing:0.04em;">CONFIGURE TARGET:</span>
              <select id="wiz-active-class-select" style="height:30px; min-width:280px; font-size:12px; font-weight:700; background:var(--admin-surface-subtle, #0d1424); border:1.5px solid #38bdf8; border-radius:6px; color:#ffffff; padding:0 8px; cursor:pointer;">
                ${vocabClasses.map(c => `
                  <option value="${c.id}" ${String(c.id) === String(activeClass.id) ? 'selected' : ''}>
                    ${escapeHtml(c.institution || 'CEC')} • ${escapeHtml(c.program || 'Camp')} • ${escapeHtml(c.levelLabel)} — ${escapeHtml(c.name)}
                  </option>
                `).join('')}
              </select>
            </div>

            <!-- Segmented Scope Control -->
            <div class="wiz-scope-segmented" style="display:inline-flex; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(56,189,248,0.35); border-radius:6px; overflow:hidden; height:30px;">
              <button type="button" class="wiz-scope-btn ${currentScope === 'this' ? 'active' : ''}" data-scope="this" style="padding:0 10px; font-size:12px; font-weight:800; border:none; background:${currentScope === 'this' ? 'rgba(56,189,248,0.25)' : 'transparent'}; color:${currentScope === 'this' ? '#38bdf8' : '#94a3b8'}; cursor:pointer; transition:all 0.12s ease;">
                Apply to Active Class Only
              </button>
              <button type="button" class="wiz-scope-btn ${currentScope === 'all' ? 'active' : ''}" data-scope="all" style="padding:0 10px; font-size:12px; font-weight:700; border:none; background:${currentScope === 'all' ? 'rgba(56,189,248,0.25)' : 'transparent'}; color:${currentScope === 'all' ? '#38bdf8' : '#94a3b8'}; cursor:pointer; transition:all 0.12s ease;">
                Apply to All 6 Classes
              </button>
            </div>
          </div>
          <div id="wiz-theme-selector-container">
            ${buildThemeSelectorRowHtml(activeClass)}
          </div>
        </div>

        <!-- Three-Pillar Configuration Grid (Tasks | Exams | Remedial) -->
        <div class="wiz-three-pillar-grid" style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; width:100%; box-sizing:border-box;">
          
          <!-- Pillar 1: Formative Tasks Engine (Lime Theme) -->
          <div class="wizard-panel card-tasks" style="min-width:0; background:#131c31; border:1.5px solid rgba(149,255,0,0.45); border-radius:8px; overflow:hidden; display:flex; flex-direction:column;">
            <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; background:#15803d; border-bottom:1.5px solid rgba(255,255,255,0.16); padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
              <span style="font-size:12px; font-weight:800; color:#ffffff; text-transform:uppercase; letter-spacing:0.04em;">FORMATIVE TASKS CONFIGURATION</span>
              <span style="color:#ffffff; display:inline-flex; flex-shrink:0;">${getSvgIcon('repeat', 16)}</span>
            </div>
            <div class="wiz-card-body" style="padding:10px; display:flex; flex-direction:column; gap:10px; flex:1;">

            <!-- Top Controls Grid: Reps, Threshold, Order -->
            <div class="wiz-subpanel" style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; background:rgba(0,0,0,0.25); border-radius:6px; padding:10px; min-height:100px; box-sizing:border-box;">
              <!-- Repetitions Target -->
              <div>
                <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase;">Repetitions Target</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(149,255,0,0.4); border-radius:4px; padding:0 8px; height:30px; width:88px; box-sizing:border-box;">
                  <input type="number" id="wiz-task-reps" value="${taskReps}" min="1" max="7" style="width:40px; border:none; background:transparent; color:#ffffff; font-size: 12px; font-weight:800; text-align:center; padding:0;" />
                  <span style="font-size:12px; font-weight:700; color:#95ff00;">reps</span>
                </div>
                <div style="display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); gap:4px; margin-top:10px;">
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${taskReps === 1 ? 'active' : ''}" data-target="wiz-task-reps" data-val="1" style="padding:0 !important; min-width:0;">1x</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${taskReps === 2 ? 'active' : ''}" data-target="wiz-task-reps" data-val="2" style="padding:0 !important; min-width:0;">2x</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${taskReps === 3 ? 'active' : ''}" data-target="wiz-task-reps" data-val="3" style="padding:0 !important; min-width:0;">3x</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${taskReps === 4 ? 'active' : ''}" data-target="wiz-task-reps" data-val="4" style="padding:0 !important; min-width:0;">4x</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${taskReps === 5 ? 'active' : ''}" data-target="wiz-task-reps" data-val="5" style="padding:0 !important; min-width:0;">5x</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${taskReps === 6 ? 'active' : ''}" data-target="wiz-task-reps" data-val="6" style="padding:0 !important; min-width:0;">6x</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${taskReps === 7 ? 'active' : ''}" data-target="wiz-task-reps" data-val="7" style="padding:0 !important; min-width:0;">7x</button>
                </div>
              </div>

              <!-- Passing Threshold -->
              <div>
                <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase;">Passing Threshold</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(149,255,0,0.4); border-radius:4px; padding:0 8px; height:30px; width:80px; box-sizing:border-box;">
                  <input type="number" id="wiz-task-min-score" value="${s.taskMinScore || 70}" min="1" max="100" style="width:38px; border:none; background:transparent; color:#ffffff; font-size: 12px; font-weight:800; text-align:center; padding:0;" />
                  <span style="font-size:12px; font-weight:700; color:#95ff00;">%</span>
                </div>
                <div style="display:flex; gap:5px; margin-top:10px;">
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${(s.taskMinScore || 70) === 60 ? 'active' : ''}" data-target="wiz-task-min-score" data-val="60">60%</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${(s.taskMinScore || 70) === 70 ? 'active' : ''}" data-target="wiz-task-min-score" data-val="70">70%</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-lime ${(s.taskMinScore || 70) === 80 ? 'active' : ''}" data-target="wiz-task-min-score" data-val="80">80%</button>
                </div>
              </div>

              <!-- Question Order & Tab Limit -->
              <div>
                <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase;">Order &amp; Tab</label>
                <input type="hidden" id="wiz-task-order" value="${s.taskQuestionOrder || 'random'}" />
                <div class="wiz-segmented-order" style="display:flex; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(149,255,0,0.4); border-radius:4px; overflow:hidden;">
                  <button type="button" class="wiz-order-task-btn ${(s.taskQuestionOrder || 'random') === 'random' ? 'active' : ''}" data-val="random" style="flex:1; border:none; background:${(s.taskQuestionOrder || 'random') === 'random' ? 'rgba(149,255,0,0.22)' : 'transparent'}; color:${(s.taskQuestionOrder || 'random') === 'random' ? '#95ff00' : '#94a3b8'}; font-size:12px; font-weight:800; cursor:pointer;">Rand</button>
                  <button type="button" class="wiz-order-task-btn ${(s.taskQuestionOrder || 'random') === 'sequential' ? 'active' : ''}" data-val="sequential" style="flex:1; border:none; background:${(s.taskQuestionOrder || 'random') === 'sequential' ? 'rgba(149,255,0,0.22)' : 'transparent'}; color:${(s.taskQuestionOrder || 'random') === 'sequential' ? '#95ff00' : '#94a3b8'}; font-size:12px; font-weight:700; cursor:pointer;">Seq</button>
                </div>
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; margin-top:10px;">
                  <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">Tab:</span>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(149,255,0,0.4); border-radius:4px; padding:0 6px; height:30px; width:64px; box-sizing:border-box;">
                    <input type="number" id="wiz-task-tab-limit" value="${s.taskTabSwitchLimit ?? 0}" min="0" max="10" style="width:34px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" title="Tab-switch limit (0 = Off)" />
                    <span style="font-size:12px; font-weight:700; color:#95ff00;">x</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Side-by-Side: Words Task & Phrases Task -->
            <div style="display:grid; grid-template-columns:${activeClass.hasPhrases ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)'}; gap:8px; flex:1;">
              <!-- Sub-Card: Words Task -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.08); border-radius:6px; padding:10px; display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:800; color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Words Task</span>
                  <div style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:600; white-space:nowrap;">
                    <strong id="wiz-words-task-dur-display" style="color:#95ff00; font-size:12px; font-weight:800;">${s.wordsTaskDur || 5}m</strong>
                  </div>
                </div>

                <!-- Row 1: Questions & Answer Mode -->
                <div style="display:grid; grid-template-columns:96px minmax(0, 1fr); gap:6px; align-items:center;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Questions</label>
                    <div class="wiz-q-capsule" id="wiz-words-task-capsule" style="display:inline-flex; align-items:center; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isWordsTaskCustom ? '#95ff00' : 'rgba(255,255,255,0.2)'}; border-radius:4px; overflow:hidden; box-sizing:border-box;">
                      <button type="button" class="wiz-q-btn-all" id="wiz-words-task-btn-all" data-target-check="wiz-words-task-custom" style="height:100%; border:none; padding:0 10px; font-size:12px; font-weight:${!isWordsTaskCustom ? '800' : '700'}; cursor:pointer; background:${!isWordsTaskCustom ? 'rgba(149,255,0,0.22)' : 'transparent'}; color:${!isWordsTaskCustom ? '#95ff00' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                      <div style="width:1px; height:20px; background:rgba(255,255,255,0.12);"></div>
                      <label id="wiz-words-task-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 6px; gap:4px; cursor:pointer; background:${isWordsTaskCustom ? 'rgba(149,255,0,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                        <input type="checkbox" id="wiz-words-task-custom" class="wiz-q-custom-check" data-target="wiz-words-task-questions" data-capsule="wiz-words-task-capsule" data-btn-all="wiz-words-task-btn-all" data-custom-label="wiz-words-task-custom-label" data-color="#95ff00" data-rgb="149,255,0" ${isWordsTaskCustom ? 'checked' : ''} style="cursor:pointer; accent-color:#95ff00; width:13px; height:10px; margin:0;" />
                        <input type="number" id="wiz-words-task-questions" class="wiz-q-num-input" data-check="wiz-words-task-custom" value="${wordsTaskNum}" min="1" max="200" ${!isWordsTaskCustom ? 'disabled' : ''} style="height:30px; width:36px; text-align:center; font-size:12px; font-weight:800; background:transparent; border:none; color:${isWordsTaskCustom ? '#ffffff' : '#64748b'}; padding:0; outline:none; ${!isWordsTaskCustom ? 'opacity:0.4;' : ''}" />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Answer Mode</label>
                    <select id="wiz-words-task-answer" style="height:30px; width:100%; font-size:12px; font-weight:600; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:4px; color:#ffffff; padding:0 8px;">
                      <option value="spoken" ${(s.wordsTaskAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.wordsTaskAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.wordsTaskAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.wordsTaskAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed (Hybrid)</option>
                    </select>
                  </div>
                </div>

                <!-- Row 2: Pace / Question -->
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace / Question</label>
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:0 4px; height:30px; width:46px; flex-shrink:0; box-sizing:border-box;">
                      <input type="number" id="wiz-words-task-pace" value="${s.wordsTaskPace || 10}" min="5" max="60" style="width:24px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                    <div style="display:flex; gap:3px; flex-wrap:nowrap;">
                      ${[5, 10, 15, 20].map(v => `<button type="button" class="wiz-preset-pill-mini wiz-preset-pill-lime ${(s.wordsTaskPace || 10) === v ? 'active' : ''}" data-target="wiz-words-task-pace" data-val="${v}" style="padding:0 5px !important;">${v}s</button>`).join('')}
                    </div>
                  </div>
                </div>
              </div>

              ${activeClass.hasPhrases ? `<!-- Sub-Card: Phrases Task -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(255,140,0,0.2); border-radius:6px; padding:10px; display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:800; color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Phrases Task</span>
                  <div style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:600; white-space:nowrap;">
                    <strong id="wiz-phrases-task-dur-display" style="color:#FF8C00; font-size:12px; font-weight:800;">${s.phrasesTaskDur || 4}m</strong>
                  </div>
                </div>

                <!-- Row 1: Questions & Answer Mode -->
                <div style="display:grid; grid-template-columns:96px minmax(0, 1fr); gap:6px; align-items:center;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Questions</label>
                    <div class="wiz-q-capsule" id="wiz-phrases-task-capsule" style="display:inline-flex; align-items:center; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isPhrasesTaskCustom ? '#FF8C00' : 'rgba(255,255,255,0.2)'}; border-radius:4px; overflow:hidden; box-sizing:border-box;">
                      <button type="button" class="wiz-q-btn-all" id="wiz-phrases-task-btn-all" data-target-check="wiz-phrases-task-custom" style="height:100%; border:none; padding:0 10px; font-size:12px; font-weight:${!isPhrasesTaskCustom ? '800' : '700'}; cursor:pointer; background:${!isPhrasesTaskCustom ? 'rgba(255,140,0,0.25)' : 'transparent'}; color:${!isPhrasesTaskCustom ? '#FF8C00' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                      <div style="width:1px; height:20px; background:rgba(255,255,255,0.12);"></div>
                      <label id="wiz-phrases-task-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 6px; gap:4px; cursor:pointer; background:${isPhrasesTaskCustom ? 'rgba(255,140,0,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                        <input type="checkbox" id="wiz-phrases-task-custom" class="wiz-q-custom-check" data-target="wiz-phrases-task-questions" data-capsule="wiz-phrases-task-capsule" data-btn-all="wiz-phrases-task-btn-all" data-custom-label="wiz-phrases-task-custom-label" data-color="#FF8C00" data-rgb="255,140,0" ${isPhrasesTaskCustom ? 'checked' : ''} style="cursor:pointer; accent-color:#FF8C00; width:13px; height:10px; margin:0;" />
                        <input type="number" id="wiz-phrases-task-questions" class="wiz-q-num-input" data-check="wiz-phrases-task-custom" value="${phrasesTaskNum}" min="1" max="200" ${!isPhrasesTaskCustom ? 'disabled' : ''} style="height:30px; width:36px; text-align:center; font-size:12px; font-weight:800; background:transparent; border:none; color:${isPhrasesTaskCustom ? '#ffffff' : '#64748b'}; padding:0; outline:none; ${!isPhrasesTaskCustom ? 'opacity:0.4;' : ''}" />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Answer Mode</label>
                    <select id="wiz-phrases-task-answer" style="height:30px; width:100%; font-size:12px; font-weight:600; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:4px; color:#ffffff; padding:0 8px;">
                      <option value="spoken" ${(s.phrasesTaskAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.phrasesTaskAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.phrasesTaskAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.phrasesTaskAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed (Hybrid)</option>
                    </select>
                  </div>
                </div>

                <!-- Row 2: Pace / Question -->
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace / Question</label>
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:0 4px; height:30px; width:46px; flex-shrink:0; box-sizing:border-box;">
                      <input type="number" id="wiz-phrases-task-pace" value="${s.phrasesTaskPace || 20}" min="5" max="60" style="width:24px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                    <div style="display:flex; gap:3px; flex-wrap:nowrap;">
                      ${[5, 10, 15, 20].map(v => `<button type="button" class="wiz-preset-pill-mini wiz-preset-pill-orange ${(s.phrasesTaskPace || 20) === v ? 'active' : ''}" data-target="wiz-phrases-task-pace" data-val="${v}" style="padding:0 5px !important;">${v}s</button>`).join('')}
                    </div>
                  </div>
                </div>
              </div>` : ''}
            </div>
            </div>
          </div>

          <!-- Pillar 2: Milestone Exams Engine (Pink Theme) -->
          <div class="wizard-panel card-exams" style="min-width:0; background:#131c31; border:1.5px solid rgba(255,45,135,0.45); border-radius:8px; overflow:hidden; display:flex; flex-direction:column;">
            <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; background:#be185d; border-bottom:1.5px solid rgba(255,255,255,0.16); padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
              <span style="font-size:12px; font-weight:800; color:#ffffff; text-transform:uppercase; letter-spacing:0.04em;">MILESTONE EXAMS CONFIGURATION</span>
              <span style="color:#ffffff; display:inline-flex; flex-shrink:0;">${getSvgIcon('award', 16)}</span>
            </div>
            <div class="wiz-card-body" style="padding:10px; display:flex; flex-direction:column; gap:10px; flex:1;">

            <!-- Top Controls Grid: Reps, Threshold, Order -->
            <div class="wiz-subpanel" style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; background:rgba(0,0,0,0.25); border-radius:6px; padding:10px; min-height:100px; box-sizing:border-box;">
              <!-- Repetitions (Fixed 1x) -->
              <div>
                <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase; white-space:nowrap;">Repetitions</label>
                <div style="height:30px; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:800; color:var(--admin-text-main, #f8fafc); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,45,135,0.4); border-radius:4px; padding:0 8px; width:100%; box-sizing:border-box;">
                  1x (Final Exam)
                </div>
                <span style="font-size:12px; color:#64748b; font-weight:600; line-height:20px; display:block; margin-top:10px;">Non-repetitive milestone</span>
              </div>

              <!-- Exam Passing Threshold -->
              <div>
                <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase;">Passing Threshold</label>
                <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,45,135,0.4); border-radius:4px; padding:0 8px; height:30px; width:80px; box-sizing:border-box;">
                  <input type="number" id="wiz-exam-min-score" value="${s.examMinScore || 60}" min="1" max="100" style="width:38px; border:none; background:transparent; color:#ffffff; font-size: 12px; font-weight:800; text-align:center; padding:0;" />
                  <span style="font-size:12px; font-weight:700; color:#ff2d87;">%</span>
                </div>
                <div style="display:flex; gap:5px; margin-top:10px;">
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-pink ${(s.examMinScore || 60) === 60 ? 'active' : ''}" data-target="wiz-exam-min-score" data-val="60">60%</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-pink ${(s.examMinScore || 60) === 70 ? 'active' : ''}" data-target="wiz-exam-min-score" data-val="70">70%</button>
                  <button type="button" class="wiz-preset-pill wiz-preset-pill-pink ${(s.examMinScore || 60) === 80 ? 'active' : ''}" data-target="wiz-exam-min-score" data-val="80">80%</button>
                </div>
              </div>

              <!-- Question Order & Tab Limit -->
              <div>
                <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-main, #cbd5e1); margin-bottom:4px; text-transform:uppercase;">Order &amp; Tab</label>
                <input type="hidden" id="wiz-exam-order" value="${s.examQuestionOrder || 'random'}" />
                <div class="wiz-segmented-order" style="display:flex; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,45,135,0.4); border-radius:4px; overflow:hidden;">
                  <button type="button" class="wiz-order-exam-btn ${(s.examQuestionOrder || 'random') === 'random' ? 'active' : ''}" data-val="random" style="flex:1; border:none; background:${(s.examQuestionOrder || 'random') === 'random' ? 'rgba(255,45,135,0.22)' : 'transparent'}; color:${(s.examQuestionOrder || 'random') === 'random' ? '#ff2d87' : '#94a3b8'}; font-size:12px; font-weight:800; cursor:pointer;">Rand</button>
                  <button type="button" class="wiz-order-exam-btn ${(s.examQuestionOrder || 'random') === 'sequential' ? 'active' : ''}" data-val="sequential" style="flex:1; border:none; background:${(s.examQuestionOrder || 'random') === 'sequential' ? 'rgba(255,45,135,0.22)' : 'transparent'}; color:${(s.examQuestionOrder || 'random') === 'sequential' ? '#ff2d87' : '#94a3b8'}; font-size:12px; font-weight:700; cursor:pointer;">Seq</button>
                </div>
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; margin-top:10px;">
                  <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">Tab:</span>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,45,135,0.4); border-radius:4px; padding:0 6px; height:30px; width:64px; box-sizing:border-box;">
                    <input type="number" id="wiz-exam-tab-limit" value="${s.examTabSwitchLimit ?? 0}" min="0" max="10" style="width:34px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" title="Tab-switch limit (0 = Off)" />
                    <span style="font-size:12px; font-weight:700; color:#ff2d87;">x</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Side-by-Side: Words Exam & Phrases Exam -->
            <div style="display:grid; grid-template-columns:${activeClass.hasPhrases ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)'}; gap:8px; flex:1;">
              <!-- Sub-Card: Words Periodic Exam -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.08); border-radius:6px; padding:10px; display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:800; color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Words Exam</span>
                  <div style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:600; white-space:nowrap;">
                    <strong id="wiz-words-exam-dur-display" style="color:#ff2d87; font-size:12px; font-weight:800;">${s.wordsExamDur || (activeClass.hasPhrases ? 30 : 25)}m</strong>
                  </div>
                </div>

                <!-- Row 1: Questions & Answer Mode -->
                <div style="display:grid; grid-template-columns:96px minmax(0, 1fr); gap:6px; align-items:center;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Questions</label>
                    <div class="wiz-q-capsule" id="wiz-words-exam-capsule" style="display:inline-flex; align-items:center; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isWordsExamCustom ? '#ff2d87' : 'rgba(255,255,255,0.2)'}; border-radius:4px; overflow:hidden; box-sizing:border-box;">
                      <button type="button" class="wiz-q-btn-all" id="wiz-words-exam-btn-all" data-target-check="wiz-words-exam-custom" style="height:100%; border:none; padding:0 10px; font-size:12px; font-weight:${!isWordsExamCustom ? '800' : '700'}; cursor:pointer; background:${!isWordsExamCustom ? 'rgba(255,45,135,0.25)' : 'transparent'}; color:${!isWordsExamCustom ? '#ff2d87' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                      <div style="width:1px; height:20px; background:rgba(255,255,255,0.12);"></div>
                      <label id="wiz-words-exam-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 6px; gap:4px; cursor:pointer; background:${isWordsExamCustom ? 'rgba(255,45,135,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                        <input type="checkbox" id="wiz-words-exam-custom" class="wiz-q-custom-check" data-target="wiz-words-exam-questions" data-capsule="wiz-words-exam-capsule" data-btn-all="wiz-words-exam-btn-all" data-custom-label="wiz-words-exam-custom-label" data-color="#ff2d87" data-rgb="255,45,135" ${isWordsExamCustom ? 'checked' : ''} style="cursor:pointer; accent-color:#ff2d87; width:13px; height:10px; margin:0;" />
                        <input type="number" id="wiz-words-exam-questions" class="wiz-q-num-input" data-check="wiz-words-exam-custom" value="${wordsExamNum}" min="1" max="200" ${!isWordsExamCustom ? 'disabled' : ''} style="height:30px; width:36px; text-align:center; font-size:12px; font-weight:800; background:transparent; border:none; color:${isWordsExamCustom ? '#ffffff' : '#64748b'}; padding:0; outline:none; ${!isWordsExamCustom ? 'opacity:0.4;' : ''}" />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Answer Mode</label>
                    <select id="wiz-words-exam-answer" style="height:30px; width:100%; font-size:12px; font-weight:600; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:4px; color:#ffffff; padding:0 8px;">
                      <option value="spoken" ${(s.wordsExamAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="selection" ${(s.wordsExamAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="written" ${(s.wordsExamAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.wordsExamAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed (Hybrid)</option>
                    </select>
                  </div>
                </div>

                <!-- Row 2: Pace / Question -->
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace / Question</label>
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:0 4px; height:30px; width:46px; flex-shrink:0; box-sizing:border-box;">
                      <input type="number" id="wiz-words-exam-pace" value="${s.wordsExamPace || 10}" min="5" max="60" style="width:24px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                    <div style="display:flex; gap:3px; flex-wrap:nowrap;">
                      ${[5, 10, 15, 20].map(v => `<button type="button" class="wiz-preset-pill-mini wiz-preset-pill-pink ${(s.wordsExamPace || 10) === v ? 'active' : ''}" data-target="wiz-words-exam-pace" data-val="${v}" style="padding:0 5px !important;">${v}s</button>`).join('')}
                    </div>
                  </div>
                </div>
              </div>

              ${activeClass.hasPhrases ? `<!-- Sub-Card: Phrases Periodic Exam -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(255,140,0,0.2); border-radius:6px; padding:10px; display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:800; color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Phrases Exam</span>
                  <div style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:600; white-space:nowrap;">
                    <strong id="wiz-phrases-exam-dur-display" style="color:#FF8C00; font-size:12px; font-weight:800;">${s.phrasesExamDur || 10}m</strong>
                  </div>
                </div>

                <!-- Row 1: Questions & Answer Mode -->
                <div style="display:grid; grid-template-columns:96px minmax(0, 1fr); gap:6px; align-items:center;">
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Questions</label>
                    <div class="wiz-q-capsule" id="wiz-phrases-exam-capsule" style="display:inline-flex; align-items:center; height:30px; background:var(--admin-surface-subtle, #0d1424); border:1px solid ${isPhrasesExamCustom ? '#FF8C00' : 'rgba(255,255,255,0.2)'}; border-radius:4px; overflow:hidden; box-sizing:border-box;">
                      <button type="button" class="wiz-q-btn-all" id="wiz-phrases-exam-btn-all" data-target-check="wiz-phrases-exam-custom" style="height:100%; border:none; padding:0 10px; font-size:12px; font-weight:${!isPhrasesExamCustom ? '800' : '700'}; cursor:pointer; background:${!isPhrasesExamCustom ? 'rgba(255,140,0,0.25)' : 'transparent'}; color:${!isPhrasesExamCustom ? '#FF8C00' : '#64748b'}; transition:all 0.12s ease;">ALL</button>
                      <div style="width:1px; height:20px; background:rgba(255,255,255,0.12);"></div>
                      <label id="wiz-phrases-exam-custom-label" style="display:inline-flex; align-items:center; height:100%; padding:0 6px; gap:4px; cursor:pointer; background:${isPhrasesExamCustom ? 'rgba(255,140,0,0.12)' : 'transparent'}; transition:all 0.12s ease;" title="Check to set custom question count">
                        <input type="checkbox" id="wiz-phrases-exam-custom" class="wiz-q-custom-check" data-target="wiz-phrases-exam-questions" data-capsule="wiz-phrases-exam-capsule" data-btn-all="wiz-phrases-exam-btn-all" data-custom-label="wiz-phrases-exam-custom-label" data-color="#FF8C00" data-rgb="255,140,0" ${isPhrasesExamCustom ? 'checked' : ''} style="cursor:pointer; accent-color:#FF8C00; width:13px; height:10px; margin:0;" />
                        <input type="number" id="wiz-phrases-exam-questions" class="wiz-q-num-input" data-check="wiz-phrases-exam-custom" value="${phrasesExamNum}" min="1" max="200" ${!isPhrasesExamCustom ? 'disabled' : ''} style="height:30px; width:36px; text-align:center; font-size:12px; font-weight:800; background:transparent; border:none; color:${isPhrasesExamCustom ? '#ffffff' : '#64748b'}; padding:0; outline:none; ${!isPhrasesExamCustom ? 'opacity:0.4;' : ''}" />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Answer Mode</label>
                    <select id="wiz-phrases-exam-answer" style="height:30px; width:100%; font-size:12px; font-weight:600; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:4px; color:#ffffff; padding:0 8px;">
                      <option value="selection" ${(s.phrasesExamAnswer || 'selection') === 'selection' ? 'selected' : ''}>Recognition</option>
                      <option value="spoken" ${(s.phrasesExamAnswer || 'selection') === 'spoken' ? 'selected' : ''}>Spoken</option>
                      <option value="written" ${(s.phrasesExamAnswer || 'selection') === 'written' ? 'selected' : ''}>Written</option>
                      <option value="mixed" ${(s.phrasesExamAnswer || 'selection') === 'mixed' ? 'selected' : ''}>Mixed (Hybrid)</option>
                    </select>
                  </div>
                </div>

                <!-- Row 2: Pace / Question -->
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Pace / Question</label>
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:0 4px; height:30px; width:46px; flex-shrink:0; box-sizing:border-box;">
                      <input type="number" id="wiz-phrases-exam-pace" value="${s.phrasesExamPace || 10}" min="5" max="60" style="width:24px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                    <div style="display:flex; gap:3px; flex-wrap:nowrap;">
                      ${[5, 10, 15, 20].map(v => `<button type="button" class="wiz-preset-pill-mini wiz-preset-pill-orange ${(s.phrasesExamPace || 10) === v ? 'active' : ''}" data-target="wiz-phrases-exam-pace" data-val="${v}" style="padding:0 5px !important;">${v}s</button>`).join('')}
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
          <div class="wizard-panel card-remedial" style="min-width:0; background:#131c31; border:1.5px solid rgba(250,204,21,0.45); border-radius:8px; overflow:hidden; display:flex; flex-direction:column;">
            <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; background:#b45309; border-bottom:1.5px solid rgba(255,255,255,0.16); padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
              <span style="font-size:12px; font-weight:800; color:#ffffff; text-transform:uppercase; letter-spacing:0.04em;">REMEDIAL EXAMS CONFIGURATION</span>
              <span style="color:#ffffff; display:inline-flex; flex-shrink:0;">${getSvgIcon('zap', 16)}</span>
            </div>
            <div class="wiz-card-body" style="padding:10px; display:flex; flex-direction:column; gap:10px; flex:1;">

            <!-- Top Controls Grid: Row 1 Open Window, Row 2 Max Fails / Cooldown / Tab Limit / Backtrack -->
            <div class="wiz-subpanel" style="display:flex; flex-direction:column; justify-content:space-between; gap:8px; background:rgba(0,0,0,0.25); border-radius:6px; padding:10px; min-height:100px; box-sizing:border-box;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                <label style="font-size:12px; font-weight:700; color:var(--admin-text-main, #cbd5e1); text-transform:uppercase; white-space:nowrap;">Open Window</label>
                <div style="display:flex; align-items:center; gap:6px;">
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.45); border-radius:4px; padding:0 6px; height:30px; width:64px; box-sizing:border-box;">
                    <input type="number" id="wiz-rem-window-hours" value="${remWinHrs}" min="1" max="168" style="width:36px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                    <span style="font-size:12px; font-weight:700; color:#facc15;">h</span>
                  </div>
                  <div style="display:flex; gap:4px;">
                    <button type="button" class="wiz-preset-pill wiz-preset-pill-yellow ${remWinHrs === 6 ? 'active' : ''}" data-target="wiz-rem-window-hours" data-val="6">6h</button>
                    <button type="button" class="wiz-preset-pill wiz-preset-pill-yellow ${remWinHrs === 12 ? 'active' : ''}" data-target="wiz-rem-window-hours" data-val="12">12h</button>
                    <button type="button" class="wiz-preset-pill wiz-preset-pill-yellow ${remWinHrs === 24 ? 'active' : ''}" data-target="wiz-rem-window-hours" data-val="24">24h</button>
                  </div>
                </div>
              </div>
              <div style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:8px;">
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Max Fails</label>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.35); border-radius:4px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                    <input type="number" id="wiz-rem-max-fails" value="${remMaxFails}" min="1" max="10" style="width:100%; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                    <span style="font-size:12px; font-weight:700; color:#facc15;">x</span>
                  </div>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Cooldown</label>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.35); border-radius:4px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                    <input type="number" id="wiz-rem-cooldown-mins" value="${remCooldownMins}" min="1" max="1440" style="width:100%; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                    <span style="font-size:12px; font-weight:700; color:#facc15;">m</span>
                  </div>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Tab Limit</label>
                  <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.35); border-radius:4px; padding:0 6px; height:30px; width:100%; box-sizing:border-box;">
                    <input type="number" id="wiz-rem-tab-limit" value="${remTabLimit}" min="1" max="10" style="width:100%; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                    <span style="font-size:12px; font-weight:700; color:#facc15;">x</span>
                  </div>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px; white-space:nowrap;">Backtrack</label>
                  <select id="wiz-rem-no-backtrack" style="height:30px; width:100%; font-size:12px; font-weight:700; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(250,204,21,0.35); border-radius:4px; color:#ffffff; padding:0 6px;">
                    <option value="true" ${remNoBacktrack ? 'selected' : ''}>Locked</option>
                    <option value="false" ${!remNoBacktrack ? 'selected' : ''}>Allowed</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Side-by-Side: Words Remedial & Phrases Remedial -->
            <div style="display:grid; grid-template-columns:${activeClass.hasPhrases ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)'}; gap:8px; flex:1;">
              <!-- Sub-Card: Words Remedial -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(250,204,21,0.2); border-radius:6px; padding:10px; display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:800; color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Words Remedial</span>
                  <span style="font-size:12px; font-weight:800; color:#facc15; white-space:nowrap;">${wRemPace}s/Q</span>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Answer Mode</label>
                  <select id="wiz-words-rem-answer" style="height:30px; width:100%; font-size:12px; font-weight:600; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:4px; color:#ffffff; padding:0 8px;">
                    <option value="spoken" ${(s.wordsRemedialAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                    <option value="selection" ${(s.wordsRemedialAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                    <option value="written" ${(s.wordsRemedialAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                    <option value="mixed" ${(s.wordsRemedialAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed (Hybrid)</option>
                  </select>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Timer / Question</label>
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:0 4px; height:30px; width:46px; flex-shrink:0; box-sizing:border-box;">
                      <input type="number" id="wiz-words-rem-pace" value="${wRemPace}" min="1" max="60" style="width:24px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                    <div style="display:flex; gap:3px; flex-wrap:nowrap;">
                      ${[5, 10, 15, 20].map(v => `<button type="button" class="wiz-preset-pill-mini wiz-preset-pill-yellow ${wRemPace === v ? 'active' : ''}" data-target="wiz-words-rem-pace" data-val="${v}" style="padding:0 5px !important;">${v}s</button>`).join('')}
                    </div>
                  </div>
                </div>
              </div>

              ${activeClass.hasPhrases ? `<!-- Sub-Card: Phrases Remedial -->
              <div class="wiz-subcard" style="min-width:0; background:rgba(0,0,0,0.3); border:1px solid rgba(255,140,0,0.25); border-radius:6px; padding:10px; display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                  <span style="font-size:12px; font-weight:800; color:var(--admin-text-main, #f8fafc); white-space:nowrap;">Phrases Remedial</span>
                  <span style="font-size:12px; font-weight:800; color:#FF8C00; white-space:nowrap;">${pRemPace}s/Q</span>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Answer Mode</label>
                  <select id="wiz-phrases-rem-answer" style="height:30px; width:100%; font-size:12px; font-weight:600; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.15); border-radius:4px; color:#ffffff; padding:0 8px;">
                    <option value="spoken" ${(s.phrasesRemedialAnswer || 'spoken') === 'spoken' ? 'selected' : ''}>Spoken</option>
                    <option value="selection" ${(s.phrasesRemedialAnswer || 'spoken') === 'selection' ? 'selected' : ''}>Recognition</option>
                    <option value="written" ${(s.phrasesRemedialAnswer || 'spoken') === 'written' ? 'selected' : ''}>Written</option>
                    <option value="mixed" ${(s.phrasesRemedialAnswer || 'spoken') === 'mixed' ? 'selected' : ''}>Mixed (Hybrid)</option>
                  </select>
                </div>
                <div>
                  <label style="display:block; font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:4px;">Timer / Question</label>
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
                    <div style="display:inline-flex; align-items:center; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.2); border-radius:4px; padding:0 4px; height:30px; width:46px; flex-shrink:0; box-sizing:border-box;">
                      <input type="number" id="wiz-phrases-rem-pace" value="${pRemPace}" min="1" max="60" style="width:24px; border:none; background:transparent; color:#ffffff; font-size:12px; font-weight:800; text-align:center; padding:0;" />
                      <span style="font-size:12px; font-weight:700; color:var(--admin-text-muted, #94a3b8);">s</span>
                    </div>
                    <div style="display:flex; gap:3px; flex-wrap:nowrap;">
                      ${[5, 10, 15, 20].map(v => `<button type="button" class="wiz-preset-pill-mini wiz-preset-pill-orange ${pRemPace === v ? 'active' : ''}" data-target="wiz-phrases-rem-pace" data-val="${v}" style="padding:0 5px !important;">${v}s</button>`).join('')}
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
        <div class="wizard-panel card-preview" style="background:#131c31; border:1.5px solid rgba(56,189,248,0.35); border-radius:8px; overflow:hidden; display:flex; flex-direction:column;">
          <div class="wiz-card-title-area" style="height:40px; min-height:40px; max-height:40px; background:#0369a1; border-bottom:1.5px solid rgba(255,255,255,0.16); padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="color:#ffffff; display:inline-flex;">${getSvgIcon('grid', 15)}</span>
              <span style="font-size:12px; font-weight:800; color:#ffffff; text-transform:uppercase; letter-spacing:0.04em;">SYNCHRONIZED CURRICULUM MATRIX PREVIEW</span>
            </div>

            <div style="display:flex; align-items:center; gap:8px;">
              <!-- Toggle Preview Scope: Active Class Only vs All Classes -->
              <div style="display:inline-flex; background:rgba(15,23,42,0.55); border:1px solid rgba(255,255,255,0.28); border-radius:4px; overflow:hidden; height:30px;">
                <button type="button" id="wiz-btn-filter-active" class="btn-preview-filter ${previewFilterMode === 'active' ? 'active' : ''}" style="border:none; padding:0 10px; font-size:12px; font-weight:800; background:${previewFilterMode === 'active' ? 'rgba(255,255,255,0.22)' : 'transparent'}; color:${previewFilterMode === 'active' ? '#ffffff' : 'rgba(255,255,255,0.75)'}; cursor:pointer;">Active Class (${activeClass.hasPhrases ? '6' : '3'} Rows)</button>
                <button type="button" id="wiz-btn-filter-all" class="btn-preview-filter ${previewFilterMode === 'all' ? 'active' : ''}" style="border:none; padding:0 10px; font-size:12px; font-weight:700; background:${previewFilterMode === 'all' ? 'rgba(255,255,255,0.22)' : 'transparent'}; color:${previewFilterMode === 'all' ? '#ffffff' : 'rgba(255,255,255,0.75)'}; cursor:pointer;">All 6 Classes</button>
              </div>

              <!-- Toggle Collapse/Expand -->
              <button type="button" id="wiz-btn-toggle-matrix" style="border:1px solid rgba(255,255,255,0.28); border-radius:4px; background:rgba(15,23,42,0.55); color:#ffffff; font-size:12px; font-weight:700; height:30px; padding:0 10px; cursor:pointer;">
                ${isPreviewVisible ? '▾ Hide Preview' : '▸ Show Preview'}
              </button>
            </div>
          </div>

          <div class="wiz-card-body" style="padding:10px;">
            <div id="modal-matrix-table-wrap" style="${isPreviewVisible ? '' : 'display:none;'} max-height:${previewFilterMode === 'active' ? '280px' : '360px'}; min-height:240px; overflow-y:auto; overflow-x:auto;">
              ${buildMatrixHtml(vocabClasses, activeClass.id, false, previewFilterMode === 'active' ? activeClass.id : null)}
            </div>
          </div>
        </div>
      `;
    };

    overlay.innerHTML = `
      <style>
        #vocabulary-system-modal-overlay .modal-card {
          background: var(--admin-bg-card, #0f172a); border: 1.5px solid rgba(255, 255, 255, 0.16); border-radius: 12px;
          width: 97vw !important; max-width: 1580px !important; max-height: 80vh !important; display: flex; flex-direction: column;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7); overflow: hidden; color: var(--admin-text-main, #f8fafc);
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
          height: 60px !important; min-height: 60px !important; max-height: 60px !important;
          border-bottom: 1.5px solid rgba(255, 255, 255, 0.16) !important;
          display: flex; align-items: center; justify-content: flex-start;
          background: #0284c7 !important; box-sizing: border-box; padding: 0 20px;
        }
        #vocabulary-system-modal-overlay .title-area h2 {
          margin: 0; font-family: var(--fm-font-display, 'Inter', sans-serif);
          font-size: 16px; font-weight: var(--fw-title, 800); text-transform: uppercase;
          letter-spacing: 0.04em; color: #FFFFFF !important; width: 100%;
          display: flex; align-items: center; justify-content: space-between; gap: 10px;
        }
        #vocabulary-system-modal-overlay .modal-body {
          padding: 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; box-sizing: border-box;
          max-height: calc(80vh - 120px) !important;
        }
        #vocabulary-system-modal-overlay .cta-area {
          height: 60px !important; min-height: 60px !important; max-height: 60px !important;
          border-top: 1.5px solid rgba(255, 255, 255, 0.16) !important;
          background: var(--admin-header-bg, #0f172a) !important; display: flex !important; justify-content: space-between !important;
          align-items: center !important; gap: 10px; padding: 0 10px !important; box-sizing: border-box;
        }
        #vocabulary-system-modal-overlay .btn-cta-close {
          height: 40px !important; line-height: 40px !important; padding: 0 20px !important; border-radius: 6px !important;
          font-family: var(--fm-font-display, 'Inter', sans-serif) !important; font-size: 12px !important;
          font-weight: var(--fw-title, 800) !important; text-transform: uppercase; letter-spacing: 0.03em;
          background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.2);
          color: #cbd5e1; cursor: pointer; transition: all 0.15s ease;
        }
        #vocabulary-system-modal-overlay .btn-cta-close:hover {
          background: rgba(255,255,255,0.14) !important; color: #ffffff !important;
        }
        #vocabulary-system-modal-overlay .btn-cta-save {
          height: 40px !important; line-height: 40px !important; padding: 0 20px !important; border-radius: 6px !important;
          font-family: var(--fm-font-display, 'Inter', sans-serif) !important; font-size: 12px !important;
          font-weight: var(--fw-title, 800) !important; text-transform: uppercase; letter-spacing: 0.03em;
          background: transparent; border: 1.5px solid #38bdf8; color: #38bdf8; cursor: pointer;
          display: inline-flex; align-items: center; gap: 6px; transition: all 0.15s ease;
        }
        #vocabulary-system-modal-overlay .btn-cta-save:hover {
          background: #38bdf8; color: #0f172a;
        }
        #vocabulary-system-modal-overlay .btn-cta-sync {
          height: 40px !important; line-height: 40px !important; padding: 0 20px !important; border-radius: 6px !important;
          font-family: var(--fm-font-display, 'Inter', sans-serif) !important; font-size: 12px !important;
          font-weight: var(--fw-title, 800) !important; text-transform: uppercase; letter-spacing: 0.03em;
          background: transparent; border: 1.5px solid var(--primary-tactical, #38bdf8); color: #38bdf8; cursor: pointer;
          display: inline-flex; align-items: center; gap: 6px; transition: all 0.15s ease;
        }
        #vocabulary-system-modal-overlay .btn-cta-sync:hover {
          background: #facc15; border-color: #facc15; color: #0f172a;
        }

        /* Light Mode Full Calibration for Vocabulary System Wizard Modal */
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .modal-card {
          background: #cbd5e1 !important;
          border: 1.5px solid #475569 !important;
          color: #0f172a !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel {
          background: #ffffff !important;
          border-color: #94a3b8 !important;
          color: #0f172a !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel.card-tasks {
          border-color: #15803d !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel.card-exams {
          border-color: #be185d !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wizard-panel.card-remedial {
          border-color: #b45309 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subpanel,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subcard {
          background: #f1f5f9 !important;
          border: 1px solid #cbd5e1 !important;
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
          border-color: #64748b !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subpanel > div > div[style*="inline-flex"] {
          background: #ffffff !important;
          border-color: #64748b !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subcard div[style*="inline-flex"][style*="width:62px"] {
          background: #ffffff !important;
          border-color: #64748b !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay label,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-subcard span {
          color: #0f172a;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-pill-btn:not(.active),
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-all-btn:not(.active),
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill:not(.active),
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini:not(.active),
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay #wiz-btn-toggle-matrix {
          background: #ffffff !important;
          border: 1px solid #94a3b8 !important;
          color: #334155 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-preview .wiz-card-title-area .btn-preview-filter.active {
          background: rgba(255, 255, 255, 0.28) !important;
          border-color: #ffffff !important;
          color: #ffffff !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-pill-btn.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-theme-all-btn.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-scope-btn.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .btn-preview-filter.active {
          background: rgba(19, 28, 49, 0.1) !important;
          border-color: #131c31 !important;
          color: #131c31 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-accent-lime {
          color: #15803d !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-accent-pink {
          color: #be185d !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-accent-yellow {
          color: #b45309 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-scope span[style*="#38bdf8"],
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .card-preview span[style*="#38bdf8"] {
          color: #131c31 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-lime.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-lime.active {
          background: rgba(21, 128, 61, 0.14) !important;
          border-color: #15803d !important;
          color: #15803d !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-pink.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-pink.active {
          background: rgba(190, 24, 93, 0.14) !important;
          border-color: #be185d !important;
          color: #be185d !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-orange.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-orange.active {
          background: rgba(180, 83, 9, 0.14) !important;
          border-color: #b45309 !important;
          color: #b45309 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-yellow.active,
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .wiz-preset-pill-mini.wiz-preset-pill-yellow.active {
          background: rgba(180, 83, 9, 0.14) !important;
          border-color: #b45309 !important;
          color: #b45309 !important;
        }
        body.admin-body[data-theme="light"] #vocabulary-system-modal-overlay .vocab-matrix-wrap {
          background: #ffffff !important;
          border-color: #94a3b8 !important;
        }
        .wiz-preset-pill {
          height: 30px !important; line-height: 30px !important; padding: 0 8px !important; font-size: 12px !important; font-weight: 700 !important;
          border-radius: 4px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15);
          color: var(--admin-text-muted, #94a3b8); cursor: pointer; transition: all 0.12s ease;
        }
        .wiz-preset-pill:hover, .wiz-preset-pill.active {
          background: rgba(149,255,0,0.2) !important; border-color: #95ff00 !important; color: #95ff00 !important;
        }
        .wiz-preset-pill-lime:hover, .wiz-preset-pill-lime.active {
          background: rgba(149,255,0,0.2) !important; border-color: #95ff00 !important; color: #95ff00 !important;
        }
        .wiz-preset-pill-pink:hover, .wiz-preset-pill-pink.active {
          background: rgba(255,45,135,0.22) !important; border-color: #ff2d87 !important; color: #ff2d87 !important;
        }
        .wiz-preset-pill-orange:hover, .wiz-preset-pill-orange.active {
          background: rgba(255,140,0,0.22) !important; border-color: #FF8C00 !important; color: #FF8C00 !important;
        }
        .wiz-preset-pill-yellow:hover, .wiz-preset-pill-yellow.active {
          background: rgba(250,204,21,0.22) !important; border-color: #facc15 !important; color: #facc15 !important;
        }
        .wiz-preset-pill-mini {
          height: 30px !important; line-height: 30px !important; padding: 0 8px !important; font-size: 12px !important; font-weight: 700 !important;
          border-radius: 4px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15);
          color: var(--admin-text-muted, #94a3b8); cursor: pointer; transition: all 0.12s ease;
        }
        .wiz-preset-pill-mini:hover, .wiz-preset-pill-mini.active {
          background: rgba(149,255,0,0.2) !important; border-color: #95ff00 !important; color: #95ff00 !important;
        }
        .wiz-preset-pill-mini.wiz-preset-pill-lime:hover, .wiz-preset-pill-mini.wiz-preset-pill-lime.active {
          background: rgba(149,255,0,0.2) !important; border-color: #95ff00 !important; color: #95ff00 !important;
        }
        .wiz-preset-pill-mini.wiz-preset-pill-pink:hover, .wiz-preset-pill-mini.wiz-preset-pill-pink.active {
          background: rgba(255,45,135,0.22) !important; border-color: #ff2d87 !important; color: #ff2d87 !important;
        }
        .wiz-preset-pill-mini.wiz-preset-pill-orange:hover, .wiz-preset-pill-mini.wiz-preset-pill-orange.active {
          background: rgba(255,140,0,0.22) !important; border-color: #FF8C00 !important; color: #FF8C00 !important;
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
          <h2><span>VOCABULARY SYSTEM WIZARD</span>${getSvgIcon('settings', 16)}</h2>
        </div>

        <!-- Modal Body -->
        <div class="modal-body" id="vocab-modal-body-content">
          ${buildWizardPanelsHtml(matchedClass)}
        </div>

        <!-- Dedicated 60px CTA Area -->
        <div class="cta-area">
          <button type="button" class="btn-cta-close" id="modal-btn-close">CLOSE</button>
          <div style="display:flex; align-items:center; gap:8px;">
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
        taskRepetitions: getInt('#wiz-task-reps', 7),
        taskMinScore: Math.min(100, Math.max(1, getInt('#wiz-task-min-score', 70))),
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
        wordsExamAnswer: getVal('#wiz-words-exam-answer', 'spoken'),
        phrasesExamAnswer: getVal('#wiz-phrases-exam-answer', 'selection'),
        wordsExamPace,
        phrasesExamPace,
        wordsExamDur,
        phrasesExamDur,
        taskTabSwitchLimit: Math.max(0, getInt('#wiz-task-tab-limit', 0)),
        examTabSwitchLimit: Math.max(0, getInt('#wiz-exam-tab-limit', 0)),
        remedialWindowMinutes: Math.max(1, getInt('#wiz-rem-window-hours', 24)) * 60,
        remedialMinScore: Math.min(100, Math.max(1, getInt('#wiz-exam-min-score', 60))),
        remedialQuestionOrder: getVal('#wiz-exam-order', 'random') === 'sequential' ? 'sequential' : 'random',
        remedialMaxFails: Math.max(1, getInt('#wiz-rem-max-fails', 3)),
        remedialCooldownMinutes: Math.max(1, getInt('#wiz-rem-cooldown-mins', 60)),
        remedialTabSwitchLimit: Math.max(1, getInt('#wiz-rem-tab-limit', 3)),
        remedialNoBacktrack: getVal('#wiz-rem-no-backtrack', 'true') !== 'false',
        wordsRemedialAnswer: getVal('#wiz-words-rem-answer', 'spoken'),
        phrasesRemedialAnswer: getVal('#wiz-phrases-rem-answer', 'spoken'),
        wordsRemedialPace: Math.max(1, getInt('#wiz-words-rem-pace', 5)),
        phrasesRemedialPace: Math.max(1, getInt('#wiz-phrases-rem-pace', 10))
      };
    };

    const syncWizardValuesToSettings = () => {
      const vals = readWizardFormValues();
      const targets = currentScope === 'all' ? vocabClasses : [matchedClass];
      targets.forEach(c => {
        c.settings = { ...c.settings, ...vals };
      });

      // Update Live Duration Displays
      const wordsTaskDurEl = overlay.querySelector('#wiz-words-task-dur-display');
      if (wordsTaskDurEl) wordsTaskDurEl.textContent = `${vals.wordsTaskDur}m`;

      const phrasesTaskDurEl = overlay.querySelector('#wiz-phrases-task-dur-display');
      if (phrasesTaskDurEl) phrasesTaskDurEl.textContent = `${matchedClass.hasPhrases ? vals.phrasesTaskDur : 0}m`;

      const wordsExamDurEl = overlay.querySelector('#wiz-words-exam-dur-display');
      if (wordsExamDurEl) wordsExamDurEl.textContent = `${vals.wordsExamDur}m`;

      const phrasesExamDurEl = overlay.querySelector('#wiz-phrases-exam-dur-display');
      if (phrasesExamDurEl) phrasesExamDurEl.textContent = `${matchedClass.hasPhrases ? vals.phrasesExamDur : 0}m`;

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
            b.style.background = isActive ? 'rgba(56,189,248,0.25)' : 'transparent';
            b.style.color = isActive ? '#38bdf8' : '#94a3b8';
            b.style.fontWeight = isActive ? '800' : '700';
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
            b.style.background = isActive ? 'rgba(149,255,0,0.22)' : 'transparent';
            b.style.color = isActive ? '#95ff00' : '#94a3b8';
            b.style.fontWeight = isActive ? '800' : '700';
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
            b.style.background = isActive ? 'rgba(255,45,135,0.22)' : 'transparent';
            b.style.color = isActive ? '#ff2d87' : '#94a3b8';
            b.style.fontWeight = isActive ? '800' : '700';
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
        const accentColor = chk.dataset.color || '#95ff00';
        const accentRgb = chk.dataset.rgb || '149,255,0';
        const isChecked = chk.checked;

        if (capsule) {
          capsule.style.borderColor = isChecked ? accentColor : 'rgba(255,255,255,0.2)';
        }
        if (btnAll) {
          btnAll.style.background = !isChecked ? `rgba(${accentRgb},0.25)` : 'transparent';
          btnAll.style.color = !isChecked ? accentColor : '#64748b';
          btnAll.style.fontWeight = !isChecked ? '800' : '700';
        }
        if (customLabel) {
          customLabel.style.background = isChecked ? `rgba(${accentRgb},0.12)` : 'transparent';
        }
        if (inp) {
          inp.disabled = !isChecked;
          inp.style.color = isChecked ? '#ffffff' : '#64748b';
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
      overlay.querySelectorAll('#wiz-task-reps, #wiz-task-min-score, #wiz-task-tab-limit, #wiz-words-task-questions, #wiz-words-task-answer, #wiz-words-task-pace, #wiz-phrases-task-questions, #wiz-phrases-task-answer, #wiz-phrases-task-pace, #wiz-exam-min-score, #wiz-exam-tab-limit, #wiz-words-exam-questions, #wiz-words-exam-answer, #wiz-words-exam-pace, #wiz-phrases-exam-questions, #wiz-phrases-exam-answer, #wiz-phrases-exam-pace, #wiz-rem-window-hours, #wiz-rem-max-fails, #wiz-rem-cooldown-mins, #wiz-rem-tab-limit, #wiz-rem-no-backtrack, #wiz-words-rem-answer, #wiz-words-rem-pace, #wiz-phrases-rem-answer, #wiz-phrases-rem-pace').forEach(el => {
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
          btnFilterActive.style.background = 'rgba(56,189,248,0.25)';
          btnFilterActive.style.color = '#38bdf8';
          btnFilterActive.style.fontWeight = '800';
          btnFilterAll.style.background = 'transparent';
          btnFilterAll.style.color = '#94a3b8';
          btnFilterAll.style.fontWeight = '700';
          const wrap = overlay.querySelector('#modal-matrix-table-wrap');
          if (wrap) {
            wrap.style.maxHeight = '250px';
            wrap.innerHTML = buildMatrixHtml(vocabClasses, matchedClass.id, false, matchedClass.id);
            wirePreviewTableTriggers();
          }
        };
        btnFilterAll.onclick = () => {
          previewFilterMode = 'all';
          btnFilterAll.style.background = 'rgba(56,189,248,0.25)';
          btnFilterAll.style.color = '#38bdf8';
          btnFilterAll.style.fontWeight = '800';
          btnFilterActive.style.background = 'transparent';
          btnFilterActive.style.color = '#94a3b8';
          btnFilterActive.style.fontWeight = '700';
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
          btnToggleMatrix.textContent = isPreviewVisible ? '▾ Hide Preview' : '▸ Show Preview';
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
