import {
  adminFetchAll,
  toShortLevel
} from '../api.js?v=20270101_v735';
import { showToast, escapeHtml } from '../app.js?v=20270101_v735';
import { detectClassDiscipline, INSTITUTION_GRADING_SCALES, calculateGrade } from '../grading.js?v=20270101_v735';
import { getSvgIcon } from '../svg-icons.js?v=20270101_v735';
import { openTestBuilderModal as openVocabWizard } from './vocab-vault.js?v=20270101_v735';
import { openTestBuilder } from './test-builder.js?v=20270101_v735';

export async function renderClassesHub(area) {
  if (!area.querySelector('.classes-hub-container') && !area.querySelector('.curriculum-hub-container')) {
    area.innerHTML = typeof window.getLoadingStateHtml === 'function'
      ? window.getLoadingStateHtml('Loading Curriculum Hub...')
      : '<div class="topscore-loading-center"><div class="spinner"></div><p class="loading-text">Loading Curriculum Hub...</p></div>';
  }

  try {
    const [institutions, programs, classes, levels, classLevels, students, batches, tests, vaultWords] = await Promise.all([
      adminFetchAll('institutions', 'id, name, code, is_active, deleted_at'),
      adminFetchAll('programs',    'id, name, code, institution_id, is_active, deleted_at'),
      adminFetchAll('classes',     'id, name, code, is_active, program_id, level_id, institution_id, deleted_at'),
      adminFetchAll('levels',      'id, name, level_number'),
      adminFetchAll('class_levels', 'class_id, level_id').catch(() => []),
      adminFetchAll('students',    'id, name, program_id, batch_id, level_id, is_active, program_status, deleted_at').catch(() => []),
      adminFetchAll('batches',     'id, program_id, current_level_id, is_active, deleted_at').catch(() => []),
      adminFetchAll('tests',       'id, title, category, test_type, class_id, level_id, minimum_required_score, question_order, payload, status, deleted_at').catch(() => []),
      adminFetchAll('vocabulary_vault', 'target_level, deleted_at').catch(() => [])
    ]);

    const activeInsts   = (institutions || []).filter(i => !i.deleted_at).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const activeProgs   = (programs    || []).filter(p => !p.deleted_at).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const activeClasses = (classes     || []).filter(c => !c.deleted_at).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const activeLevels  = (levels      || []).sort((a, b) => (a.level_number || 0) - (b.level_number || 0));
    const activeTests   = (tests       || []).filter(t => !t.deleted_at);

    const batchMap   = new Map((batches || []).filter(b => !b.deleted_at).map(b => [b.id, b]));
    const isStudentActiveRec = (s) => s.is_active !== false && (s.program_status || '').toUpperCase() !== 'INACTIVE';
    const currentCohortStudents = (students || []).filter(s => {
      if (s.deleted_at) return false;
      if ((s.program_status || '').toUpperCase() === 'ALUMNI') return false;
      const stuBatch = s.batch_id ? batchMap.get(s.batch_id) : null;
      if (stuBatch && stuBatch.is_active === false) return false;
      return true;
    });

    // Live Vocabulary Vault target_level counts
    const vaultCountsByLevel = { 0: 0, 1: 0, 2: 0, 3: 0, total: 0 };
    (vaultWords || []).filter(w => !w.deleted_at).forEach(v => {
      const lvl = v.target_level != null ? Number(v.target_level) : 0;
      if (vaultCountsByLevel[lvl] != null) vaultCountsByLevel[lvl]++;
      vaultCountsByLevel.total++;
    });

    const classLevelPairs = new Set();
    (classLevels || []).forEach(cl => {
      if (cl.class_id && cl.level_id) {
        classLevelPairs.add(cl.class_id + '_' + cl.level_id);
      }
    });

    const getStudentBreakdownForClass = (cls) => {
      let active = 0;
      let inactive = 0;
      for (const s of currentCohortStudents) {
        if (cls.program_id && s.program_id && s.program_id !== cls.program_id) continue;
        const studentLevel = s.level_id || (s.batch_id ? batchMap.get(s.batch_id)?.current_level_id : null);
        let matchesLevel = false;
        if (cls.level_id) {
          matchesLevel = (studentLevel === cls.level_id) || classLevelPairs.has(cls.id + '_' + studentLevel);
        } else {
          const classHasLevels = Array.from(classLevelPairs).some(pair => pair.startsWith(cls.id + '_'));
          matchesLevel = classHasLevels
            ? Boolean(studentLevel && classLevelPairs.has(cls.id + '_' + studentLevel))
            : true;
        }
        if (!matchesLevel) continue;
        if (isStudentActiveRec(s)) active++;
        else inactive++;
      }
      return { active, inactive, total: active + inactive };
    };
    const getEligibleStudentCountForClass = (cls) => getStudentBreakdownForClass(cls).active;

    const progMap  = new Map(activeProgs.map(p => [p.id, p]));
    const instMap  = new Map(activeInsts.map(i => [i.id, i]));
    const levelMap = new Map(activeLevels.map(l => [l.id, l]));

    // Group tests by class_id
    const testsByClass = new Map();
    activeTests.forEach(t => {
      if (!t.class_id) return;
      if (!testsByClass.has(t.class_id)) testsByClass.set(t.class_id, []);
      testsByClass.get(t.class_id).push(t);
    });

    // Helper: extract numeric minimum passing score for a test
    const getTestMinScore = (t) => {
      const raw = t.minimum_required_score ?? t.payload?.minimum_required_score ?? t.payload?.min_score;
      const num = Number(raw);
      return !isNaN(num) && num > 0 ? num : 60;
    };

    window._classesHubRecords = {};
    activeInsts.forEach(r   => window._classesHubRecords[r.id] = r);
    activeProgs.forEach(r   => window._classesHubRecords[r.id] = r);
    activeClasses.forEach(r => window._classesHubRecords[r.id] = r);
    activeLevels.forEach(r  => window._classesHubRecords[r.id] = r);
    activeTests.forEach(r   => window._classesHubRecords[r.id] = r);

    // Default UI states
    const globalTenant = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
    if (globalTenant === 'CEC' || globalTenant === 'TOP') {
      window._classesHubActiveTenant = globalTenant;
    } else if (!window._classesHubActiveTenant) {
      window._classesHubActiveTenant = 'CEC'; // 'CEC' | 'TOP'
    }
    if (!window._classesHubActiveInst) window._classesHubActiveInst = 'all'; // 'all' | instId
    if (!window._classesHubDiscipline) window._classesHubDiscipline = 'VOCABULARY'; // 'VOCABULARY' | 'BASIC_ENGLISH' | 'SPEAKING' | 'STORYTELLING' | 'ALL_CLASSES'
    if (!window._classesHubExpandedLevels || window._classesHubExpandedLevels.size === 0) {
      window._classesHubExpandedLevels = new Set(activeLevels.map(l => l.id));
      window._classesHubExpandedLevels.add('unassigned');
    }
    if (!window._classesHubExpandedTests) {
      window._classesHubExpandedTests = new Set();
    }

    // Discipline definitions & configuration metadata
    const DISCIPLINE_TABS = [
      {
        key: 'VOCABULARY',
        name: 'Vocabulary',
        badge: 'Tiered Discipline (L1–L3 + Non-Level)',
        icon: 'book',
        color: '#a855f7',
        description: 'One continuous tiered discipline sharing identical systemic rules across all levels (1st, 2nd, 3rd, Non-Level): 7×7 repetitive mastery, 4 themes (A–D), and exclusive Vocabulary Vault data binding.',
        levels: ['1st Level', '2nd Level', '3rd Level', 'Non-Level'],
        skus: ['CAMP-1VOCAB', 'CAMP-2VOCAB', 'CAMP-3VOCAB', 'EVNK-VOCAB', 'SHRT-VOCAB', 'TPTC-VOCAB'],
        exclusiveModules: ['Vocabulary Mastery - Recognition (10s)', 'Vocabulary Mastery - Spoken (10s)', 'Vocabulary Mastery - Written (15s)'],
        dataSourceLabel: 'Vocabulary Vault (Direct DB Link)'
      },
      {
        key: 'BASIC_ENGLISH',
        name: 'Basic English',
        badge: 'Foundation Discipline',
        icon: 'camera',
        color: 'var(--quad-c)',
        description: 'Elementary English foundations: Grammar structure, sentence formation, and turn-based photo description.',
        levels: ['1st Level', 'Foundation'],
        skus: ['CAMP-1BASIC', 'EVNK-BASIC', 'SHRT-BASIC', 'TPTC-BASIC'],
        exclusiveModules: ['Description', 'Selection'],
        dataSourceLabel: 'Questions Bank (Basic English Repository)'
      },
      {
        key: 'SPEAKING',
        name: 'Speaking',
        badge: 'Oral Performance & Speech',
        icon: 'mic',
        color: 'var(--grade-b, #6ce615)',
        description: 'Speech fluency, audio dialogue turn-taking, and pronunciation evaluation.',
        levels: ['2nd Level', 'Intermediate Speech'],
        skus: ['CAMP-2SPEAK', 'EVNK-SPEAK', 'SHRT-SPEAK', 'TPTC-SPEAK'],
        exclusiveModules: ['Speech', 'Dialogue'],
        dataSourceLabel: 'Item Bank (Public Speaking Topics)'
      },
      {
        key: 'STORYTELLING',
        name: 'Storytelling',
        badge: 'Monologue & Dialogue',
        icon: 'film',
        color: 'var(--grade-d, #f47c2d)',
        description: 'Guided 10-question monologue and live pair/trio dialogue evaluated via 4-Pillar Speech Evaluation.',
        levels: ['1st Level', '2nd Level', '3rd Level', 'Narrative Performance'],
        skus: ['CAMP-1STORY', 'CAMP-2STORY', 'CAMP-3STORY', 'EVNK-STORY', 'SHRT-STORY', 'TPTC-STORY'],
        exclusiveModules: ['Monologue', 'Dialogue'],
        dataSourceLabel: 'Item Bank (Story Audio & Scripts)'
      },
      {
        key: 'ALL_CLASSES',
        name: 'Master Directory',
        badge: 'All Institutions & Classes',
        icon: 'globe',
        color: '#cbd5e1',
        description: 'Comprehensive multi-institution inventory and cross-program class directory.',
        levels: ['All Levels'],
        skus: ['All SKUs'],
        exclusiveModules: ['All Engines'],
        dataSourceLabel: 'Central Database'
      }
    ];

    // Switch dual-tenant bilah (CEC vs TOP)
    window.switchClassesHubTenant = (tenant) => {
      window._classesHubActiveTenant = tenant;
      renderView();
    };

    window.openClassesHubAddClass = (levelId) => {
      if (!window.openCrudModal) return;
      const filterInst = window._classesHubActiveInst;
      const defaultProg = (filterInst && filterInst !== 'all')
        ? (activeProgs.find(p => p.institution_id === filterInst)?.id || null)
        : (activeProgs[0]?.id || null);
      window.openCrudModal('classes', { level_id: levelId || null, program_id: defaultProg, is_active: true });
    };

    window._classesHubSort = window._classesHubSort || { key: 'level', asc: true };
    window.sortClassesHub = (key) => {
      if (window._classesHubSort.key === key) {
        window._classesHubSort.asc = !window._classesHubSort.asc;
      } else {
        window._classesHubSort.key = key;
        window._classesHubSort.asc = true;
      }
      renderView();
    };

    window.openVocabVaultFromClassHub = () => {
      window._activeVaultTab = 'blueprint';
      try {
        localStorage.setItem('topscore_admin_vault_tab', 'blueprint');
      } catch (_) {}
      if (typeof window.loadSection === 'function') {
        window.loadSection('vocab_vault');
      } else {
        window.location.hash = '#vocab_vault';
      }
    };

    // Open Class-Aware Test Builder (Task, Exam, Quiz, Pre-Test, Try-Out)
    window.openClassTestBuilderFromHub = (classId, className) => {
      const n = String(className || '').toLowerCase();
      if (n.includes('vocab') || n.includes('phrase')) {
        openVocabWizard(null, { classId, className, testType: 'VOCAB_MASTERY' });
      } else {
        openTestBuilder(null, classId);
      }
    };

    // Open Full Class Test Settings & Blueprint Rules Modal directly from Classes Hub
    window.openClassTestSettingsFromHub = async (classId, className) => {
      try {
        const { openTestSystemSettingsModal } = await import('./test-system-settings-modal.js?v=20270101_v735');
        await openTestSystemSettingsModal({
          classId,
          className,
          onComplete: () => {
            renderView();
          }
        });
      } catch (err) {
        console.error(err);
        showToast('Failed to open test settings: ' + (err?.message || err), 'error');
      }
    };

    // Main Renderer (Strict Zero Scrolling & 100vh Single-Screen Lock — Pure Table Matrix)
    const renderView = async () => {
      const activeTenant = window._classesHubActiveTenant || 'CEC';
      const activeStepFilter = window._classesHubActiveStepFilter || 'ALL'; // 'ALL' | 1 | 2 | 3

      const isCecClass = (c) => {
        const prog = progMap.get(c.program_id);
        const inst = prog ? instMap.get(prog.institution_id) : (c.institution_id ? instMap.get(c.institution_id) : null);
        const instCode = (inst?.code || inst?.name || '').toUpperCase();
        const progName = (prog?.name || prog?.code || '').toUpperCase();
        const className = (c.name || c.code || '').toUpperCase();
        return instCode === 'CEC' || progName.includes('CAMP') || className.includes('CAMP');
      };

      const cecClasses = activeClasses.filter(isCecClass);
      const topClasses = activeClasses.filter(c => !isCecClass(c));
      const tenantClasses = activeTenant === 'CEC' ? cecClasses : topClasses;

      // ── Top Panel: Dual-Tenant Bilah Tabs (CEC vs TOP) ────
      const tenantTopTabs = [
        {
          id: 'CEC',
          label: 'CEC',
          icon: getSvgIcon('book', 14),
          val: cecClasses.length,
          valColor: '#ef4444',
          badge: 'Camp Step 1–3'
        },
        {
          id: 'TOP',
          label: 'TOP',
          icon: getSvgIcon('award', 14),
          val: topClasses.length,
          valColor: 'var(--quad-c)',
          badge: 'Vocational Level 0'
        }
      ];

      if (window.setTopbarTabs && typeof window.switchCurriculumTab !== 'function') {
        const currentGlobalTenant = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
        const visibleTenantTabs = currentGlobalTenant === 'ALL'
          ? tenantTopTabs
          : tenantTopTabs.filter(t => t.id === currentGlobalTenant);
        window.setTopbarTabs(visibleTenantTabs, activeTenant, 'window.switchClassesHubTenant');
      }

      window.toggleClassesHubView = () => {
        renderView();
      };

      window.setClassesHubStepFilter = (stepVal) => {
        window._classesHubActiveStepFilter = stepVal;
        renderView();
      };

      const searchQuery = (window._classesHubSearch !== undefined
        ? window._classesHubSearch
        : (document.getElementById('classes-hub-search')?.value || '')
      ).toLowerCase().trim();

      const filterClassesList = (clsList, query) => {
        if (!query) return clsList;
        return clsList.filter(c => {
          const prog = progMap.get(c.program_id);
          const inst = prog ? instMap.get(prog.institution_id) : (c.institution_id ? instMap.get(c.institution_id) : null);
          let lvl = c.level_id ? levelMap.get(c.level_id) : null;
          if (!lvl) {
            for (const cl of (classLevels || [])) {
              if (cl.class_id === c.id && cl.level_id && levelMap.has(cl.level_id)) {
                lvl = levelMap.get(cl.level_id);
                break;
              }
            }
          }
          const lvlName = lvl ? (lvl.name || '').toLowerCase() : '';
          const lvlNum = lvl?.level_number != null ? 'l' + lvl.level_number : '';
          return (c.name || '').toLowerCase().includes(query) ||
                 (c.code || '').toLowerCase().includes(query) ||
                 (prog && (prog.name || '').toLowerCase().includes(query)) ||
                 (inst && (inst.name || '').toLowerCase().includes(query)) ||
                 lvlName.includes(query) ||
                 lvlNum === query;
        });
      };

      const searchedClasses = filterClassesList(tenantClasses, searchQuery);

      const getSortClass = (key) => {
        const cur = window._classesHubSort || { key: 'level', asc: true };
        return cur.key === key ? ' datagrid-sorted-active' : '';
      };

      const sortClassList = (list) => {
        const { key, asc } = window._classesHubSort || { key: 'level', asc: true };
        return [...list].sort((a, b) => {
          let res = 0;
          if (key === 'institution') {
            const getInstCode = (c) => {
              const p = progMap.get(c.program_id);
              const i = p ? instMap.get(p.institution_id) : (c.institution_id ? instMap.get(c.institution_id) : null);
              return (i?.code || i?.name || '').toLowerCase();
            };
            res = getInstCode(a).localeCompare(getInstCode(b));
          } else if (key === 'level') {
            const getLvlNum = (c) => {
              if (c.level_id && levelMap.has(c.level_id)) return levelMap.get(c.level_id).level_number ?? 999;
              for (const cl of (classLevels || [])) {
                if (cl.class_id === c.id && cl.level_id && levelMap.has(cl.level_id)) {
                  return levelMap.get(cl.level_id).level_number ?? 999;
                }
              }
              return 999;
            };
            res = getLvlNum(a) - getLvlNum(b);
            if (res === 0) res = (a.name || '').localeCompare(b.name || '');
          } else if (key === 'name') {
            res = (a.name || '').localeCompare(b.name || '');
          } else if (key === 'program') {
            const pA = progMap.get(a.program_id)?.name || '';
            const pB = progMap.get(b.program_id)?.name || '';
            res = pA.localeCompare(pB);
          } else if (key === 'code') {
            const cA = a.code || a.name || '';
            const cB = b.code || b.name || '';
            res = cA.localeCompare(cB);
          } else if (key === 'students') {
            res = getEligibleStudentCountForClass(a) - getEligibleStudentCountForClass(b);
          } else if (key === 'task') {
            const tA = (testsByClass.get(a.id) || []).filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() !== 'EXAM').length;
            const tB = (testsByClass.get(b.id) || []).filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() !== 'EXAM').length;
            res = tA - tB;
          } else if (key === 'exam') {
            const eA = (testsByClass.get(a.id) || []).filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() === 'EXAM').length;
            const eB = (testsByClass.get(b.id) || []).filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() === 'EXAM').length;
            res = eA - eB;
          } else if (key === 'status') {
            res = (b.is_active ? 1 : 0) - (a.is_active ? 1 : 0);
          }
          return asc ? res : -res;
        });
      };

      const sortedClasses = sortClassList(searchedClasses);

      // Format class code: strictly PROGRAM-LEVELCLASS SSOT (e.g. CAMP-3VOCAB, CAMP-1BASIC, EVNK-VOCAB)
      const getStandardClassCode = (c, levelObj, progObj) => {
        if (c.code) return c.code;
        const rawName = (c.name || '').toUpperCase();
        let progAbbr = 'CAMP';
        if (rawName.includes('CAMP') || (progObj && (progObj.name || '').toUpperCase().includes('CAMP'))) {
          progAbbr = 'CAMP';
        } else if (rawName.includes('EVNIKOM') || (progObj && (progObj.name || '').toUpperCase().includes('EVNIKOM'))) {
          progAbbr = 'EVNK';
        } else if (rawName.includes('SHERATON') || (progObj && (progObj.name || '').toUpperCase().includes('SHERATON'))) {
          progAbbr = 'SHRT';
        } else if (rawName.includes('TAMATA') || (progObj && (progObj.name || '').toUpperCase().includes('TAMATA'))) {
          progAbbr = 'TPTC';
        } else if (progObj && progObj.code) {
          progAbbr = progObj.code.length >= 4 ? progObj.code.slice(0, 4).toUpperCase() : progObj.code.toUpperCase();
        }

        let lNum = levelObj?.level_number;
        if (lNum === 0 || (levelObj?.name || '').toLowerCase() === 'non-level') {
          lNum = '';
        } else if (!lNum) {
          if (rawName.includes('1ST')) lNum = 1;
          else if (rawName.includes('2ND')) lNum = 2;
          else if (rawName.includes('3RD')) lNum = 3;
          else lNum = '';
        }

        let classAbbr = 'VOCAB';
        if (rawName.includes('BASIC')) classAbbr = 'BASIC';
        else if (rawName.includes('STORY')) classAbbr = 'STORY';
        else if (rawName.includes('SPEAK')) classAbbr = 'SPEAK';
        else if (rawName.includes('VOCAB')) classAbbr = 'VOCAB';
        else {
          const words = rawName.split(/\s+/).filter(w => !['CAMP', '1ST', '2ND', '3RD', 'LEVEL'].includes(w));
          classAbbr = (words[0] || 'CLASS').slice(0, 5);
        }

        return `${progAbbr}-${lNum}${classAbbr}`;
      };

      // ── 1. Compact Official Grading System Standard Card (~68px) ────
      const gradingScale = INSTITUTION_GRADING_SCALES[activeTenant] || INSTITUTION_GRADING_SCALES.CEC;
      const gradingCardHtml = `
        <div style="background:var(--admin-surface-card); border:1px solid var(--admin-border-subtle); border-radius:10px; padding:6px 10px; display:flex; flex-direction:column; justify-content:space-between; box-sizing:border-box;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="display:inline-block; width:6px; height:6px; border-radius:50%; background:${activeTenant === 'CEC' ? 'var(--quad-a, #ef4444)' : 'var(--primary-tactical)'};"></span>
              <span style="font-size: 12px; font-weight:var(--fw-strong); color:${activeTenant === 'CEC' ? 'var(--quad-a, #ef4444)' : 'var(--primary-tactical)'}; text-transform:uppercase; letter-spacing:0.04em;">1. Official ${activeTenant} Grading System Standard</span>
            </div>
            <span style="font-size: 12px; font-weight:var(--fw-strong); color:var(--admin-text-muted); background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); padding:1px 5px; border-radius:3px; text-transform:uppercase;">SSOT Standard</span>
          </div>
          <div class="room-grading-scale-grid" style="display:grid; grid-template-columns:repeat(6, 1fr); gap:6px;">
            ${gradingScale.map(g => `
              <div style="background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); border-top:2px solid ${g.color}; border-radius:10px; padding:4px 4px; display:flex; flex-direction:column; align-items:center; text-align:center; gap:1px;">
                <div style="display:flex; align-items:center; gap:3px;">
                  <span style="font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; font-weight:var(--fw-strong); line-height:1; color:${g.color};">${g.symbol}</span>
                  <span style="font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; font-weight:var(--fw-strong); color:var(--admin-text-main);">${g.label}</span>
                </div>
                <span style="font-size: 12px; font-weight:var(--fw-strong); text-transform:uppercase; color:${g.color}; letter-spacing:0.03em;">${g.predicate}</span>
                <span style="font-size: 12px; color:var(--admin-text-muted); line-height:1; white-space:nowrap;">${g.note}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      // ── 2. Compact Step Composite Scoring & Rules Card (~68px) ────
      const stepScoringCardHtml = activeTenant === 'CEC' ? `
        <div style="background:var(--admin-surface-card); border:1px solid rgba(239, 68, 68,0.28); border-radius:10px; padding:6px 10px; display:flex; flex-direction:column; justify-content:space-between; box-sizing:border-box;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="font-size: 12px; font-weight:var(--fw-strong); color:var(--quad-a, #ef4444); text-transform:uppercase; letter-spacing:0.04em;">2. Step Composite Scoring &amp; Promotion Rules</span>
            <span style="font-size: 12px; font-weight:var(--fw-strong); color:var(--quad-a, #ef4444); background:rgba(239, 68, 68,0.12); border:1px solid rgba(239, 68, 68,0.3); padding:1px 5px; border-radius:3px; text-transform:uppercase;">Tiered Steps 1–3</span>
          </div>
          <div class="room-rules-two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <div style="background:var(--admin-surface-subtle); border-left:2px solid var(--quad-a, #ef4444); border-radius:0 10px 10px 0; padding:4px 6px; font-size: 12px; line-height:1.3; color:var(--admin-text-muted);">
              <strong style="color:var(--admin-text-main);">Passing Standard:</strong> Step Composite Average <strong style="color:var(--grade-c);">&ge; 60% (Grade C)</strong> with zero unresolved fails.
            </div>
            <div style="background:var(--admin-surface-subtle); border-left:2px solid var(--primary-tactical); border-radius:0 10px 10px 0; padding:4px 6px; font-size: 12px; line-height:1.3; color:var(--admin-text-muted);">
              <strong style="color:var(--admin-text-main);">Formula:</strong> <code>Avg(Milestone Exams)</code>. Remedial ceiling: <strong style="color:var(--grade-c);">60%</strong> clean score. 3rd Step &rarr; <strong style="color:var(--grade-star, #a855f7);">Alumni (Level X)</strong>.
            </div>
          </div>
        </div>
      ` : `
        <div style="background:var(--admin-surface-card); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.28); border-radius:10px; padding:6px 10px; display:flex; flex-direction:column; justify-content:space-between; box-sizing:border-box;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="font-size: 12px; font-weight:var(--fw-strong); color:var(--primary-tactical); text-transform:uppercase; letter-spacing:0.04em;">2. Program Completion, Passing Standards &amp; Alumni Status</span>
            <span style="font-size: 12px; font-weight:var(--fw-strong); color:var(--primary-tactical); background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.3); padding:1px 5px; border-radius:3px; text-transform:uppercase;">Level 0 (Non-Level)</span>
          </div>
          <div class="room-rules-two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <div style="background:var(--admin-surface-subtle); border-left:2px solid var(--primary-tactical); border-radius:0 10px 10px 0; padding:4px 6px; font-size: 12px; line-height:1.3; color:var(--admin-text-muted);">
              <strong style="color:var(--admin-text-main);">Graduation Standard:</strong> Final Composite <strong style="color:var(--grade-c);">&ge; 60% (Grade C)</strong>. Passing graduates officially become <strong style="color:var(--grade-star, #a855f7);">Alumni (Level X)</strong>.
            </div>
            <div style="background:var(--admin-surface-subtle); border-left:2px solid var(--grade-b); border-radius:0 10px 10px 0; padding:4px 6px; font-size: 12px; line-height:1.3; color:var(--admin-text-muted);">
              <strong style="color:var(--admin-text-main);">Formula:</strong> <code>Avg(Milestone Exams)</code>. Remedial ceiling: <strong style="color:var(--grade-c);">60%</strong> clean score. Single-tier completion.
            </div>
          </div>
        </div>
      `;

      // ── 3. Render Individual Class Card (Zero-Scroll Adaptive) ────
      const renderClassCard = (cls) => {
        const prog = progMap.get(cls.program_id);
        const inst = prog ? instMap.get(prog.institution_id) : (cls.institution_id ? instMap.get(cls.institution_id) : null);
        const instCode  = escapeHtml(inst?.code || inst?.name || (activeTenant === 'CEC' ? 'CEC' : 'TOP'));
        const progName  = prog ? escapeHtml(prog.name) : 'General Program';

        let lvl = cls.level_id ? levelMap.get(cls.level_id) : null;
        if (!lvl) {
          for (const cl of (classLevels || [])) {
            if (cl.class_id === cls.id && cl.level_id && levelMap.has(cl.level_id)) {
              lvl = levelMap.get(cl.level_id);
              break;
            }
          }
        }
        const lvlNum = lvl?.level_number != null ? Number(lvl.level_number) : null;
        const shortLvl = (lvl && lvl.level_number != null && lvl.level_number < 99)
          ? (lvl.level_number === 0 ? 'Level 0' : (typeof toShortLevel === 'function' ? toShortLevel(lvl.level_number) : `${lvl.level_number} Step`))
          : (activeTenant === 'TOP' ? 'Level 0' : '1st Step');

        const effectiveCode = getStandardClassCode(cls, lvl, prog);
        const studentCount = getEligibleStudentCountForClass(cls);
        const disc = detectClassDiscipline(cls);

        let modalityLabel = 'General English';
        let modalityColor = 'var(--admin-text-muted, #94a3b8)';
        if (disc === 'BASIC_ENGLISH') {
          modalityLabel = 'Description & Selection';
          modalityColor = 'var(--cyan-adaptive)';
        } else if (disc === 'GRAMMAR') {
          modalityLabel = 'Grammar & Structure';
          modalityColor = 'var(--cyan-adaptive)';
        } else if (disc === 'GFS') {
          modalityLabel = 'Grammar for Speaking';
          modalityColor = 'var(--grade-d, #f47c2d)';
        } else if (disc === 'PRONUNCIATION') {
          modalityLabel = 'Phonetics & Pronunciation';
          modalityColor = 'var(--grade-b, #6ce615)';
        } else if (disc === 'SPEAKING') {
          modalityLabel = 'Speech & Dialogue';
          modalityColor = 'var(--grade-b, #6ce615)';
        } else if (disc === 'STORYTELLING') {
          modalityLabel = 'Monologue Narrative';
          modalityColor = 'var(--grade-d, #f47c2d)';
        } else if (disc === 'VOCABULARY') {
          const isL2 = lvlNum === 2 || (cls.name || '').toUpperCase().includes('2ND') || effectiveCode.includes('2VOCAB');
          modalityLabel = isL2 ? 'Vocabulary (100% Words)' : 'Vocabulary (Words & Phrases)';
          modalityColor = 'var(--alumni-tag-color, #a855f7)';
        }

        const classTests = testsByClass.get(cls.id) || [];
        const tasks = classTests.filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() !== 'EXAM');
        const exams = classTests.filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() === 'EXAM');

        const examCountLabel = exams.length > 0 ? `${exams.length} Milestone Exams (EX-1..${exams.length})` : '4 Periodic Milestone Exams (EX-1..4)';
        const taskCountLabel = tasks.length > 0 ? `${tasks.length} Formative Tasks` : (disc === 'VOCABULARY' ? (lvlNum === 2 ? '7 Tasks (7×7 Reps)' : '14 Tasks (7×7 Reps)') : 'Formative Coursework');

        const examMinScore = exams.length > 0 ? Math.round(getTestMinScore(exams[0])) : 60;
        const taskMinScore = tasks.length > 0 ? Math.round(getTestMinScore(tasks[0])) : 60;

        return `
          <div style="background:var(--admin-surface-card); border:1px solid var(--admin-border-subtle); border-radius:10px; padding:10px; display:flex; flex-direction:column; justify-content:space-between; gap:10px; box-sizing:border-box; transition:border-color 0.15s ease;" onmouseenter="this.style.borderColor='rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4)'" onmouseleave="this.style.borderColor='var(--admin-border-subtle)'">
            <div>
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:4px;">
                <div style="min-width:0; overflow:hidden;">
                  <div style="font-size:14px; font-weight:var(--fw-strong); color:var(--admin-text-main); white-space:nowrap; overflow:hidden; ">${escapeHtml(cls.name)}</div>
                  <div style="font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; font-weight:var(--fw-strong); color:var(--cyan-adaptive); margin-top:2px;">${escapeHtml(effectiveCode)}</div>
                </div>
                <div style="display:flex; flex-direction:column; align-items:flex-end; gap:2px; flex-shrink:0;">
                  <span style="font-size: 12px; font-weight:var(--fw-strong); padding:1px 5px; border-radius:3px; background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); color:var(--admin-text-main); white-space:nowrap;">${escapeHtml(shortLvl)}</span>
                  <span style="font-size: 12px; color:${cls.is_active ? 'var(--grade-a)' : 'var(--grade-e)'}; font-weight:var(--fw-strong);">${cls.is_active ? 'ACTIVE' : 'INACTIVE'}</span>
                </div>
              </div>

              <div style="font-size: 12px; font-weight:var(--fw-strong); color:${modalityColor}; margin-bottom:6px; white-space:nowrap; overflow:hidden; ">
                ${modalityLabel}
              </div>

              <!-- Rules Matrix -->
              <div style="background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:4px; font-size: 12px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span style="color:var(--admin-text-muted);">Milestone Exams:</span>
                  <span style="font-weight:var(--fw-strong); color:var(--quad-a, #ef4444);">${examCountLabel}</span>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span style="color:var(--admin-text-muted);">Formative Tasks:</span>
                  <span style="font-weight:var(--fw-strong); color:var(--grade-a);">${taskCountLabel}</span>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--admin-border-subtle); padding-top:3px;">
                  <span style="color:var(--admin-text-muted);">Exam Pass (KKM):</span>
                  <span style="font-weight:var(--fw-strong); color:var(--grade-c); font-variant-numeric:tabular-nums;">${examMinScore}% (${calculateGrade(examMinScore, { institution: activeTenant, passThreshold: examMinScore })})</span>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span style="color:var(--admin-text-muted);">Task Pass Threshold:</span>
                  <span style="font-weight:var(--fw-strong); color:var(--grade-b, #6ce615); font-variant-numeric:tabular-nums;">${taskMinScore}% per rep</span>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span style="color:var(--admin-text-muted, #94a3b8);">Enrolled:</span>
                  <span style="font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); font-variant-numeric:tabular-nums;">${studentCount} students</span>
                </div>
              </div>

              <!-- Formula Box -->
              <div style="margin-top:6px; background:var(--admin-surface-subtle); border-left:2px solid var(--cyan-adaptive); border-radius:0 3px 3px 0; padding:6px 8px; font-size: 12px; color:var(--admin-text-main, #cbd5e1); line-height:1.3;">
                <strong>Formula:</strong> <code>Avg(EX-1 .. EX-4)</code> &rarr; Equal weight in ${activeTenant === 'CEC' ? shortLvl + ' Composite AVG' : 'Program Final Score'}.
              </div>
            </div>

            <!-- Action Ribbon -->
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; border-top:1px solid var(--admin-border-subtle); padding-top:8px;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="window.openClassTestSettingsFromHub('${cls.id}','${escapeHtml(cls.name).replace(/'/g, "\\'")}')" style="height:30px !important; line-height:1 !important; padding:0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; gap:4px;" title="Configure Test & Scoring Rules for this class">
                ${getSvgIcon('award', 12)} Rules
              </button>
              <button type="button" class="btn btn-primary btn-sm" onclick="window.openClassTestBuilderFromHub('${cls.id}','${escapeHtml(cls.name).replace(/'/g, "\\'")}')" style="height:30px !important; line-height:1 !important; padding:0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; background:var(--primary-tactical); color:#ffffff; border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.6);" title="Open Test Builder (Task, Exam, Quiz, Pre-Test, Try-Out)">
                ${getSvgIcon('plus', 12)} Test Builder
              </button>
              <button type="button" class="btn btn-outline btn-sm" onclick="if(typeof window.loadSection==='function'){window.loadSection('class-hub');}else{window.location.hash='#class-hub';}" style="height:30px !important; line-height:1 !important; padding:0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; color:var(--cyan-adaptive); border-color:var(--cyan-adaptive, rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4));" title="Open Workstation Binder">
                Workspace ↗
              </button>
            </div>
          </div>
        `;
      };

      // ── Class Execution Mode SSOT (System CBT vs Manual Input) ────
      const DEFAULT_SYSTEM_CBT_MAP = {
        'CAMP-1BASIC': 'System',
        'CAMP-3VOCAB': 'System',
        'EVNK-VOCAB':  'System',
        'EVNK-SPEAK':  'System',
        'EVNK-CONVR':  'System',
        'SHRT-VOCAB':  'System',
        'SHRT-SPEAK':  'System',
        'TPTC-VOCAB':  'System'
      };
      let savedModeMap = {};
      try {
        const rawModes = localStorage.getItem('topscore_class_mode_map');
        if (rawModes) savedModeMap = JSON.parse(rawModes) || {};
      } catch (_) {}
      const resolvedModeMap = Object.assign({}, DEFAULT_SYSTEM_CBT_MAP, savedModeMap);

      // ── Class Schedule & Target Benchmark SSOT (Merged from Master Quotas & Points) ────
      const CLASS_QUOTA_BENCHMARK_MAP = {
        'CAMP-1BASIC': { schedule: 'Exam 1 & 2',      benchmark: '60–100 Pts (Diagnostic)' },
        'CAMP-1GRMMR': { schedule: 'Exam 1 & 2',      benchmark: 'EX-1: 8/15 · EX-2: 12/20' },
        'CAMP-1SPEAK': { schedule: 'Weekly EX-1..4',  benchmark: '10/25 Pts (Rubric 1–5)' },
        'CAMP-1STORY': { schedule: 'Weekly EX-1..4',  benchmark: '10/25 Pts (Rubric 1–5)' },
        'CAMP-1VOCAB': { schedule: 'Weekly EX-1..4',  benchmark: '60/90 · 120/210 · 180/300 · 240/450' },
        'CAMP-2GRMMR': { schedule: 'Exam 1 & 2',      benchmark: 'EX-1: 10/30 · EX-2: 17/30' },
        'CAMP-2GFORS': { schedule: 'Exam 1 & 2',      benchmark: '12/20 Pts (Non-Gating)' },
        'CAMP-2SPEAK': { schedule: 'EX-1..EX-3',      benchmark: '12/25 Pts (Rubric 1–6)' },
        'CAMP-2STORY': { schedule: 'EX-1..EX-3',      benchmark: '12/25 Pts (Rubric 1–6)' },
        'CAMP-2VOCAB': { schedule: 'Weekly EX-1..4',  benchmark: '75/120 · 155/280 · 235/440 · 315/600' },
        'CAMP-3GRMMR': { schedule: 'Exam 1 & 2',      benchmark: 'EX-1: 8/15 · EX-2: 8/15' },
        'CAMP-3PRONC': { schedule: 'Week 1 & 2',      benchmark: '10/25 Pts (Phonetics)' },
        'CAMP-3SPEAK': { schedule: 'Week 1–3',        benchmark: '15/25 Pts (Topic Mastery)' },
        'CAMP-3STORY': { schedule: 'Week 1–3',        benchmark: '15/25 Pts (Topic Mastery)' },
        'CAMP-3VOCAB': { schedule: 'Weekly EX-1..4',  benchmark: '90/150 · 215/400 · 340/650 · 415/800' },
        'EVNK-VOCAB':  { schedule: 'Weekly EX-1..4',  benchmark: 'Mastery 70% Rep' },
        'EVNK-CONVR':  { schedule: 'EX-1..EX-4',      benchmark: 'Monologue & Dialogue' },
        'EVNK-SPEAK':  { schedule: 'Project Tasks',   benchmark: 'Culture · Tour Guide · Interview' },
        'SHRT-VOCAB':  { schedule: 'Weekly EX-1..4',  benchmark: 'Mastery 70% Rep' },
        'SHRT-SPEAK':  { schedule: 'TBD (VN & Video)', benchmark: 'Content Pending' },
        'TPTC-VOCAB':  { schedule: 'Weekly EX-1..4',  benchmark: 'Mastery 70% Rep' }
      };

      // ── Build Class Row for Unified Table Matrix ────
      const showProgramCol = activeTenant !== 'CEC';
      const showLevelCol = activeTenant === 'CEC';
      const identityColspan = (showProgramCol ? 1 : 0) + (showLevelCol ? 1 : 0) + 2; // [PROGRAM] + [LVL] + CODE + CLASS NAME
      const totalCols = identityColspan + 10; // + STUDENTS(3: ACTIVE, INACT, TOT) + EXECUTION(4) + PASSING(2) + STS(1)

      const buildClassRow = (cls, idx) => {
        const prog = progMap.get(cls.program_id);
        const progName = prog ? escapeHtml(prog.name) : 'No Program';

        let lvl = cls.level_id ? levelMap.get(cls.level_id) : null;
        if (!lvl) {
          for (const cl of (classLevels || [])) {
            if (cl.class_id === cls.id && cl.level_id && levelMap.has(cl.level_id)) {
              lvl = levelMap.get(cl.level_id);
              break;
            }
          }
        }
        const lvlNum = lvl?.level_number != null ? Number(lvl.level_number) : null;
        const shortLvl = (lvl && lvl.level_number != null && lvl.level_number < 99)
          ? (typeof toShortLevel === 'function' ? toShortLevel(lvl.level_number) : (lvl.level_number === 0 ? '0' : (lvl.name || '0')))
          : '—';
        const levelHtml = shortLvl !== '—'
          ? `<span style="color:var(--alumni-tag-color, #a855f7);font-weight:var(--fw-strong);font-size:12px;">${escapeHtml(shortLvl)}</span>`
          : '<span style="color:var(--admin-text-dim, #64748b);font-size:12px;">—</span>';

        const effectiveCode = getStandardClassCode(cls, lvl, prog);
        const codeHtml = `<span style="font-family: var(--fm-font-sans, 'Inter', sans-serif);font-size:12px;font-weight:var(--fw-strong);letter-spacing:0.03em;color:var(--cyan-adaptive);">${escapeHtml(effectiveCode)}</span>`;
        const stuStats = getStudentBreakdownForClass(cls);
        const activeStuHtml = stuStats.active > 0
          ? `<span style="color:var(--grade-a, #22c55e);font-weight:var(--fw-strong);font-size:12px;font-variant-numeric:tabular-nums;">${stuStats.active}</span>`
          : '<span style="color:var(--admin-text-dim, #64748b);font-size:12px;font-variant-numeric:tabular-nums;">0</span>';
        const inactiveStuHtml = stuStats.inactive > 0
          ? `<span style="color:var(--grade-e, #ef4444);font-weight:var(--fw-strong);font-size:12px;font-variant-numeric:tabular-nums;">${stuStats.inactive}</span>`
          : '<span style="color:var(--admin-text-dim, #64748b);font-size:12px;font-variant-numeric:tabular-nums;">0</span>';
        const totalStuHtml = stuStats.total > 0
          ? `<span style="color:var(--admin-text-main, #f8fafc);font-weight:var(--fw-strong);font-size:12px;font-variant-numeric:tabular-nums;">${stuStats.total}</span>`
          : '<span style="color:var(--admin-text-dim, #64748b);font-size:12px;font-variant-numeric:tabular-nums;">0</span>';

        const rawDisc = detectClassDiscipline(cls);
        const upperNameCode = `${(cls.name || '').toUpperCase()} ${effectiveCode.toUpperCase()}`;
        const disc = (upperNameCode.includes('GRAMMAR FOR SPEAKING') || upperNameCode.includes('GFORS') || upperNameCode.includes('GFS'))
          ? 'GFS'
          : rawDisc;

        const classMode = resolvedModeMap[effectiveCode] || 'Manual';
        const isSystemCbt = classMode === 'System';

        let scopeHtml = '<span style="color:var(--grade-d, #f47c2d);font-weight:var(--fw-strong);font-size:12px;">Manual Input</span>';
        let engineHtml = '<span style="color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);font-size:12px;">Tutor / Camp Sheet</span>';

        if (isSystemCbt) {
          scopeHtml = '<span style="color:var(--cyan-adaptive);font-weight:var(--fw-strong);font-size:12px;">System (CBT)</span>';
          if (disc === 'BASIC_ENGLISH') {
            engineHtml = '<span style="color:var(--cyan-adaptive);font-size:12px;font-weight:var(--fw-strong);">Description &amp; Selection</span>';
          } else if (disc === 'VOCABULARY') {
            engineHtml = '<span style="color:var(--alumni-tag-color, #a855f7);font-size:12px;font-weight:var(--fw-strong);">Vocabulary Mastery</span>';
          } else {
            engineHtml = '<span style="color:var(--cyan-adaptive);font-size:12px;font-weight:var(--fw-strong);">Web CBT Engine</span>';
          }
        }

        const classTests = testsByClass.get(cls.id) || [];
        const tasks = classTests.filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() !== 'EXAM');
        const exams = classTests.filter(t => (t.category || (t.test_type === 'exam' ? 'EXAM' : 'TASK')).toUpperCase() === 'EXAM');

        const taskScores = tasks.map(getTestMinScore);
        const taskLabel = (isSystemCbt || taskScores.length > 0)
          ? (taskScores.length > 0 ? `${Math.round(taskScores[0])}%` : (disc === 'VOCABULARY' ? '70%' : '60%'))
          : '—';
        const examScores = exams.map(getTestMinScore);
        const examLabel = examScores.length > 0 ? `${Math.round(examScores[0])}%` : '60%';
        const quotaInfo = CLASS_QUOTA_BENCHMARK_MAP[effectiveCode] || { schedule: 'Periodic', benchmark: '60% Standard' };
        const rowBg = idx % 2 === 1 ? 'var(--admin-row-zebra, rgba(255,255,255,0.015))' : 'transparent';

        return `
          <tr style="min-height:40px;height:auto;border-bottom:1px solid var(--admin-border-subtle, rgba(255,255,255,0.05));background:${rowBg};transition:background 0.15s ease;">
            ${showProgramCol ? `<td style="font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));"><span style="font-weight:var(--fw-strong);color:var(--admin-text-main, #f8fafc);">${progName}</span></td>` : ''}
            ${showLevelCol ? `<td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));">${levelHtml}</td>` : ''}
            <td style="text-align:left !important;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));">${codeHtml}</td>
            <td class="col-wrap" style="text-align:left !important;font-size:12px;border-right:2px solid var(--admin-border-divider, rgba(255,255,255,0.22)) !important;">
              <span style="font-weight:var(--fw-strong);color:var(--admin-text-main, #f8fafc);">${escapeHtml(cls.name)}</span>
            </td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));">${activeStuHtml}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));">${inactiveStuHtml}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:2px solid var(--admin-border-divider, rgba(255,255,255,0.22)) !important;">${totalStuHtml}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));">${scopeHtml}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));">${engineHtml}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));color:var(--admin-text-main,#f8fafc);font-weight:var(--fw-strong);">${escapeHtml(quotaInfo.schedule)}</td>
            <td class="col-wrap" style="text-align:left !important;font-size:12px;border-right:2px solid var(--admin-border-divider, rgba(255,255,255,0.22)) !important;color:var(--grade-d,#f47c2d);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;">${escapeHtml(quotaInfo.benchmark)}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));font-variant-numeric:tabular-nums;">
              ${taskLabel !== '—'
                ? `<span style="color:var(--grade-b, #6ce615);font-weight:var(--fw-strong);">${taskLabel}</span>`
                : `<span style="color:var(--admin-text-dim, #64748b);">—</span>`}
            </td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:2px solid var(--admin-border-divider, rgba(255,255,255,0.22)) !important;font-variant-numeric:tabular-nums;">
              <span style="color:var(--grade-c, #facc15);font-weight:var(--fw-strong);">${examLabel}</span>
            </td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;">
              <span style="font-weight:var(--fw-strong);font-size:12px;color:${cls.is_active ? 'var(--grade-a, #22c55e)' : 'var(--grade-e, #ef4444)'};">
                ${cls.is_active ? 'ACTIVE' : 'INACTIVE'}
              </span>
            </td>
          </tr>
        `;
      };

      const CEC_EXTRA_MILESTONES = [
        { step: 'ALL', level: 'Pre',     code: 'DIAG-SPEAK', name: 'Placement: Speaking Baseline (10 Prompts)', mode: 'Diagnostic', engine: 'Diagnostic Examiner', schedule: 'Camp Admission',     benchmark: '0–25 Score',          status: 'ACTIVE', color: 'var(--cyan-adaptive)' },
        { step: 'ALL', level: 'Pre',     code: 'DIAG-VOCAB', name: 'Placement: Vocabulary Baseline',            mode: 'Diagnostic', engine: 'Diagnostic Examiner', schedule: 'Camp Admission',     benchmark: 'Target: 30 Words',    status: 'ACTIVE', color: 'var(--cyan-adaptive)' },
        { step: 'ALL', level: 'Pre',     code: 'DIAG-GRMMR', name: 'Placement: Grammar Baseline',               mode: 'Diagnostic', engine: 'Diagnostic Examiner', schedule: 'Camp Admission',     benchmark: 'Target: 25 Pts',      status: 'ACTIVE', color: 'var(--cyan-adaptive)' },
        { step: 1,     level: '1st',     code: 'ATT-1ST',    name: 'Daily Attendance (1st Step)',               mode: 'Discipline', engine: 'Class Tutor',         schedule: '40 Sessions (10/wk)',benchmark: '100% Present / Quota', status: 'ACTIVE', color: 'var(--grade-b,#6ce615)' },
        { step: 2,     level: '2nd',     code: 'ATT-2ND',    name: 'Daily Attendance (2nd Step)',               mode: 'Discipline', engine: 'Class Tutor',         schedule: '40 Sessions (10/wk)',benchmark: '100% Present / Quota', status: 'ACTIVE', color: 'var(--grade-d,#f47c2d)' },
        { step: 3,     level: '3rd',     code: 'ATT-3RD',    name: 'Daily Attendance (3rd Step)',               mode: 'Discipline', engine: 'Class Tutor',         schedule: '40 Sessions (10/wk)',benchmark: '100% Present / Quota', status: 'ACTIVE', color: 'var(--quad-a,#ef4444)' },
        { step: 'ALL', level: 'Lvl X',   code: 'GRAD-EXAM',  name: 'Graduation: Final Exam (Main Panel)',       mode: 'Summative',  engine: 'Main Examiner Panel', schedule: 'Graduation Week',    benchmark: 'Max 100 Pts (4×25)',  status: 'ACTIVE', color: 'var(--alumni-tag-color,#a855f7)' },
        { step: 'ALL', level: 'Lvl X',   code: 'GRAD-PRAC',  name: 'Graduation: Final Practice (Speaking Panel)',mode: 'Summative', engine: 'Speaking Tutor Panel',schedule: 'Graduation Week',    benchmark: 'Max 100 Pts (4×25)',  status: 'ACTIVE', color: 'var(--alumni-tag-color,#a855f7)' }
      ];

      const visibleMilestones = activeTenant === 'CEC'
        ? CEC_EXTRA_MILESTONES.filter(m => activeStepFilter === 'ALL' || m.step === Number(activeStepFilter))
        : [];

      const renderMilestoneRow = (m, idx) => {
        const rowBg = idx % 2 === 1 ? 'var(--admin-row-zebra, rgba(255,255,255,0.015))' : 'transparent';
        return `
          <tr style="min-height:40px;height:auto;border-bottom:1px solid var(--admin-border-subtle, rgba(255,255,255,0.05));background:${rowBg};">
            ${showLevelCol ? `<td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));"><span style="color:${m.color};font-weight:var(--fw-strong);">${escapeHtml(m.level)}</span></td>` : ''}
            <td style="text-align:left !important;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));"><span style="font-weight:var(--fw-strong);color:${m.color};">${escapeHtml(m.code)}</span></td>
            <td class="col-wrap" style="text-align:left !important;font-size:12px;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22)) !important;"><span style="font-weight:var(--fw-strong);color:var(--admin-text-main,#f8fafc);">${escapeHtml(m.name)}</span></td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));color:var(--admin-text-dim,#64748b);">—</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));color:var(--admin-text-dim,#64748b);">—</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 6px;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22)) !important;color:var(--admin-text-dim,#64748b);">—</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));"><span style="color:${m.color};font-weight:var(--fw-strong);">${escapeHtml(m.mode)}</span></td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));color:var(--admin-text-muted,#94a3b8);font-weight:var(--fw-strong);">${escapeHtml(m.engine)}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));color:var(--admin-text-main,#f8fafc);font-weight:var(--fw-strong);">${escapeHtml(m.schedule)}</td>
            <td class="col-wrap" style="text-align:left !important;font-size:12px;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22)) !important;color:var(--grade-d,#f47c2d);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;">${escapeHtml(m.benchmark)}</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.04));color:var(--admin-text-dim,#64748b);">—</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22)) !important;color:var(--admin-text-dim,#64748b);">—</td>
            <td style="text-align:center;font-size:12px;white-space:nowrap;padding:0 8px;"><span style="font-weight:var(--fw-strong);color:var(--grade-a,#22c55e);">${m.status}</span></td>
          </tr>
        `;
      };

      const renderTableRowsHtml = (list) => {
        if ((!list || list.length === 0) && visibleMilestones.length === 0) {
          return `
            <tr>
              <td colspan="${totalCols}" style="text-align:center;padding:30px 20px;color:var(--admin-text-muted, #94a3b8);font-size:12px;">
                No classes match the active filter or search query.
              </td>
            </tr>
          `;
        }
        const classRows = (list || []).map((cls, idx) => buildClassRow(cls, idx)).join('');
        const milestoneRows = visibleMilestones.map((m, idx) => renderMilestoneRow(m, (list?.length || 0) + idx)).join('');
        return classRows + milestoneRows;
      };

      const matchesStep = (c, targetStepNum) => {
        const raw = ((c.name || '') + ' ' + (c.code || '')).toUpperCase();
        const lvl = c.level_id ? levelMap.get(c.level_id) : null;
        return lvl?.level_number === targetStepNum || raw.includes(`${targetStepNum}ST`) || raw.includes(`${targetStepNum}ND`) || raw.includes(`${targetStepNum}RD`) || raw.includes(`-${targetStepNum}`);
      };
      const stepCounts = {
        ALL: searchedClasses.length,
        1: searchedClasses.filter(c => matchesStep(c, 1)).length,
        2: searchedClasses.filter(c => matchesStep(c, 2)).length,
        3: searchedClasses.filter(c => matchesStep(c, 3)).length
      };

      // Filter classes for display
      let displayClasses = searchedClasses;
      if (activeTenant === 'CEC' && activeStepFilter !== 'ALL') {
        const targetStepNum = Number(activeStepFilter);
        displayClasses = searchedClasses.filter(c => matchesStep(c, targetStepNum));
      }

      // Compute clean grid layout (always 3 columns for CEC, dynamic for TOP, scrollable if > 2 rows)
      const gridColumnsCss = activeTenant === 'TOP'
        ? `repeat(${Math.max(1, displayClasses.length)}, 1fr)`
        : (activeStepFilter !== 'ALL' ? `repeat(${Math.min(3, Math.max(1, displayClasses.length))}, 1fr)` : 'repeat(3, 1fr)');

      // Render outer workspace with strict 100vh lock & Direct Ceiling Docking (Pure Table Matrix)
      const totalEnrolled = sortedClasses.reduce((sum, c) => sum + getEligibleStudentCountForClass(c), 0);
      area.innerHTML = `
        <div id="classes-hub-container" class="classes-hub-workspace" style="display:flex; flex-direction:column; flex:1 1 0 !important; min-height:0 !important; max-height:100% !important; height:100% !important; overflow:hidden !important; gap:10px; padding:0; box-sizing:border-box;">
          <!-- TABLE CONTAINER -->
          <div class="table-wrap sticky-first" style="flex:0 1 auto; min-height:0 !important; max-height:100% !important; overflow-y:auto !important; overflow-x:auto !important; background:var(--admin-bg-card, #111111); border:2px solid var(--admin-border-perimeter, rgba(255,255,255,0.28)) !important; border-radius:10px; margin:0;">
            <table class="datagrid-table has-super-headers" style="width:100%; table-layout:auto; border-collapse:separate; border-spacing:0; font-size:12px;">
              <thead class="datagrid-thead has-super-headers" style="position:sticky; top:0; z-index:20; background:var(--admin-header-bg, #111111);">
                <tr class="datagrid-super-header-row" style="height:30px;">
                  <th colspan="${identityColspan}" class="super-hdr super-hdr-identity super-hdr-divider" style="background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0 8px; height:30px; line-height:30px;">CURRICULUM IDENTITY</th>
                  <th colspan="3" class="super-hdr super-hdr-identity super-hdr-divider" style="background:var(--admin-header-bg, #111111) !important; color:#e2e8f0 !important; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0 6px; height:30px; line-height:30px;">STUDENTS</th>
                  <th colspan="4" class="super-hdr super-hdr-divider" style="color:var(--quad-c) !important; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0 8px; height:30px; line-height:30px;">EXECUTION &amp; QUOTA</th>
                  <th colspan="2" class="super-hdr super-hdr-divider" style="color:var(--quad-b) !important; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0 6px; height:30px; line-height:30px;">PASSING</th>
                  <th colspan="1" class="super-hdr" style="color:var(--quad-c) !important; font-size:12px; font-weight:var(--fw-strong); text-align:center; padding:0 6px; height:30px; line-height:30px;">STS</th>
                </tr>
                <tr class="datagrid-sub-header-row" style="height:30px;">
                  ${showProgramCol ? `<th class="col-fit${getSortClass('program')}" style="text-align:center; padding:0 8px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('program')" title="Sort by Program">PROGRAM</th>` : ''}
                  ${showLevelCol ? `<th class="col-fit${getSortClass('level')}" style="text-align:center; padding:0 6px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('level')" title="Sort by Level">LVL</th>` : ''}
                  <th class="col-fit${getSortClass('code')}" style="text-align:center !important; padding:0 8px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('code')" title="Sort by Code">CODE</th>
                  <th class="super-hdr-divider${getSortClass('name')}" style="text-align:center; padding:0 8px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('name')" title="Sort by Class Name">CLASS NAME</th>
                  <th class="col-fit${getSortClass('students')}" style="text-align:center; padding:0 6px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:#e2e8f0 !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('students')" title="Sort by Active Students">ACTIVE</th>
                  <th class="col-fit" style="text-align:center; padding:0 6px; background:var(--admin-header-bg, #111111) !important; color:#e2e8f0 !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" title="Inactive Students in Active Batches">INACT</th>
                  <th class="super-hdr-divider col-fit" style="text-align:center; padding:0 6px; background:var(--admin-header-bg, #111111) !important; color:#e2e8f0 !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" title="Total Students in Active Batches">TOT</th>
                  <th class="col-fit" style="text-align:center; padding:0 8px; background:var(--admin-header-bg, #111111) !important; color:var(--quad-c) !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;">MODE</th>
                  <th class="col-fit" style="text-align:center; padding:0 8px; background:var(--admin-header-bg, #111111) !important; color:var(--quad-c) !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;">ENGINE / SOURCE</th>
                  <th class="col-fit" style="text-align:center; padding:0 8px; background:var(--admin-header-bg, #111111) !important; color:var(--quad-c) !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;">SCHEDULE</th>
                  <th class="super-hdr-divider" style="text-align:center !important; padding:0 8px; background:var(--admin-header-bg, #111111) !important; color:var(--quad-c) !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;">TARGET BENCHMARK</th>
                  <th class="col-fit${getSortClass('task')}" style="text-align:center; padding:0 6px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:var(--quad-b) !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('task')" title="Sort by Task Passing Rate">TASK</th>
                  <th class="super-hdr-divider col-fit${getSortClass('exam')}" style="text-align:center; padding:0 6px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:var(--quad-b) !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('exam')" title="Sort by Exam Passing Rate">EXAM</th>
                  <th class="col-fit${getSortClass('status')}" style="text-align:center; padding:0 6px; cursor:pointer; background:var(--admin-header-bg, #111111) !important; color:var(--quad-c) !important; font-weight:var(--fw-strong); font-size:12px; height:30px; line-height:30px; white-space:nowrap;" onclick="window.sortClassesHub('status')" title="Sort by Status">STS</th>
                </tr>
              </thead>
              <tbody id="classes-hub-tbody">
                ${renderTableRowsHtml(sortedClasses)}
              </tbody>
              <tfoot style="position:sticky; bottom:0; z-index:10; background:var(--admin-surface-subtle, #0d1424); border-top:1px solid var(--admin-border-divider, rgba(255,255,255,0.15));">
                <tr style="height:40px; line-height:40px; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted, #94a3b8);">
                  ${showProgramCol ? `<td style="text-align:left;padding:0 8px;color:var(--admin-text-main,#f8fafc);border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">TOTAL</td>` : ''}
                  ${showLevelCol ? `<td style="text-align:center;padding:0 6px;color:var(--admin-text-main,#f8fafc);border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">TOTAL</td>` : ''}
                  <td style="text-align:left;padding:0 8px;color:var(--cyan-adaptive);border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">${sortedClasses.length} Classes${visibleMilestones.length > 0 ? ` + ${visibleMilestones.length} Rules` : ''}</td>
                  <td style="text-align:left;padding:0 8px;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 6px;color:var(--admin-text-dim,#64748b);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 6px;color:var(--admin-text-dim,#64748b);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 6px;color:var(--admin-text-dim,#64748b);font-variant-numeric:tabular-nums;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 8px;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 8px;border-right:2px solid var(--admin-border-divider,rgba(255,255,255,0.22));white-space:nowrap;">—</td>
                  <td style="text-align:center;padding:0 8px;white-space:nowrap;">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      `;

      if (typeof window.autoSizeTableColumns === 'function') {
        requestAnimationFrame(() => {
          window.autoSizeTableColumns(area.querySelector('#classes-hub-container table.datagrid-table'));
        });
      }

      // Sub Panel (40px Lower Panel)
      if (window.setBottomInfobar) {
        const currentGlobalTenant = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
        const tenantPillHtml = currentGlobalTenant === 'ALL' ? `
          <div style="display:inline-flex; align-items:center; gap:2px; background:var(--admin-input-bg, rgba(255,255,255,0.05)); border:1px solid var(--admin-border-subtle, rgba(255,255,255,0.12)); border-radius:10px; padding:2px; margin-right:6px;">
            <button type="button" onclick="window.switchClassesHubTenant('CEC')" style="height:30px; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); border:none; border-radius:3px; cursor:pointer; background:${activeTenant === 'CEC' ? 'rgba(239, 68, 68,0.2)' : 'transparent'}; color:${activeTenant === 'CEC' ? '#ef4444' : 'var(--admin-text-muted, #94a3b8)'};">CEC (${cecClasses.length})</button>
            <button type="button" onclick="window.switchClassesHubTenant('TOP')" style="height:30px; padding:0 8px; font-size:12px; font-weight:var(--fw-strong); border:none; border-radius:3px; cursor:pointer; background:${activeTenant === 'TOP' ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.2)' : 'transparent'}; color:${activeTenant === 'TOP' ? 'var(--quad-c)' : 'var(--admin-text-muted, #94a3b8)'};">TOP (${topClasses.length})</button>
          </div>
        ` : '';
        const stepButtonsHtml = activeTenant === 'CEC' ? `
          <div style="display:inline-flex; align-items:center; gap:4px; margin-left:6px;">
            <button type="button" onclick="window.setClassesHubStepFilter('ALL')" style="height:30px; line-height:1; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; border:1px solid ${activeStepFilter === 'ALL' ? '#ef4444' : 'var(--admin-border-subtle,rgba(255,255,255,0.12))'}; background:${activeStepFilter === 'ALL' ? 'rgba(239, 68, 68,0.15)' : 'transparent'}; color:${activeStepFilter === 'ALL' ? '#ef4444' : 'var(--admin-text-muted,#94a3b8)'};">ALL (${stepCounts.ALL})</button>
            <button type="button" onclick="window.setClassesHubStepFilter(1)" style="height:30px; line-height:1; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; border:1px solid ${activeStepFilter === 1 ? 'var(--quad-c)' : 'var(--admin-border-subtle,rgba(255,255,255,0.12))'}; background:${activeStepFilter === 1 ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.15)' : 'transparent'}; color:${activeStepFilter === 1 ? 'var(--cyan-adaptive)' : 'var(--admin-text-muted,#94a3b8)'};">1ST (${stepCounts[1]})</button>
            <button type="button" onclick="window.setClassesHubStepFilter(2)" style="height:30px; line-height:1; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; border:1px solid ${activeStepFilter === 2 ? 'var(--quad-c)' : 'var(--admin-border-subtle,rgba(255,255,255,0.12))'}; background:${activeStepFilter === 2 ? 'rgba(108, 230, 21,0.15)' : 'transparent'}; color:${activeStepFilter === 2 ? 'var(--grade-b,#6ce615)' : 'var(--admin-text-muted,#94a3b8)'};">2ND (${stepCounts[2]})</button>
            <button type="button" onclick="window.setClassesHubStepFilter(3)" style="height:30px; line-height:1; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; border:1px solid ${activeStepFilter === 3 ? 'var(--grade-star,#a855f7)' : 'var(--admin-border-subtle,rgba(255,255,255,0.12))'}; background:${activeStepFilter === 3 ? 'rgba(168,85,247,0.15)' : 'transparent'}; color:${activeStepFilter === 3 ? 'var(--alumni-tag-color,#a855f7)' : 'var(--admin-text-muted,#94a3b8)'};">3RD (${stepCounts[3]})</button>
          </div>
        ` : '';
        const leftHtml = `
          <div style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-main, #cbd5e1); white-space:nowrap;">
            ${tenantPillHtml}
            ${stepButtonsHtml}
          </div>
        `;
        const centerHtml = `
          <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; font-weight:var(--fw-strong); white-space:nowrap;">
            <span style="font-weight:var(--fw-strong); color:${activeTenant === 'CEC' ? '#ef4444' : 'var(--cyan-adaptive)'}; text-transform:uppercase;">${activeTenant}:</span>
            <span style="color:var(--admin-text-main,#f8fafc);">${displayClasses.length} / ${tenantClasses.length} Classes</span>
          </div>
        `;
        const rightHtml = `
          <div style="display:flex; align-items:center; gap:10px; white-space:nowrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-classes-hub-open-vault" onclick="window.openVocabVaultFromClassHub()" style="height:30px !important; line-height:1 !important; padding:0 10px !important; font-size:12px !important; font-weight:var(--fw-strong); display:inline-flex; align-items:center; gap:5px; border-radius:10px; cursor:pointer; background:var(--dark-chrome, #222222); border:none); color:var(--admin-text-main, #cbd5e1);" title="Open Topic Blueprint & Vocabulary Vault">
              ${getSvgIcon('book-open', 14)} Open Vault
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-classes-hub-add-class" onclick="window.openClassesHubAddClass(null)" style="height:30px !important; line-height:1 !important; padding:0 10px !important; font-size:12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; background:var(--dark-chrome, #222222); border:none); color:var(--admin-text-main, #cbd5e1);" title="Add New Class">
              ${getSvgIcon('plus', 14)} Add Class
            </button>
          </div>
        `;
        window.setBottomInfobar(leftHtml, rightHtml, centerHtml);
      }

      if (!window._classesHubEditModeListenerBound) {
        window._classesHubEditModeListenerBound = true;
        window.addEventListener('admin-edit-mode-changed', () => {
          const isCurriculumActive = (window.location.hash || '').includes('curriculum') || (window.location.hash || '').includes('classes-hub');
          const container = document.getElementById('classes-hub-container');
          if (isCurriculumActive && container && document.body.contains(container)) {
            renderView();
          }
        });
      }
    };

    await renderView();
  } catch (err) {
    console.error('[renderClassesHub] Error loading classes hub data:', err);
    area.innerHTML = `
      <div style="padding:20px; text-align:center; color:var(--grade-e);">
        <p style="font-weight:var(--fw-strong);">Failed to load Curriculum Hub</p>
        <p style="font-size:12px; color:var(--admin-text-muted, #94a3b8);">${err?.message || err}</p>
      </div>
    `;
  }
}
