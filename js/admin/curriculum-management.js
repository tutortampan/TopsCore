// js/admin/curriculum-management.js
// TopsCore LMS — Executive Board: Dual-Matrix Datagrid System (100% Table Architecture)
// Panel Kiri: Batch Performance Matrix (Rank, Batch, Program, LVL, STD, Avg Score, Pass %, Top Achiever, Most Diligent, Least Active, Status)
// Panel Kanan: Classes Performance Matrix (Rank, Code, Class Name, Tutor, STD, Avg Score, Pass %, Top Student, Least Active, Status)

import { adminFetchAll, clearAdminCache, fetchBatchScheduleMap, getBatchScheduleConfig, saveBatchScheduleConfig } from '../api.js?v=20261125_v688';
import { getSupabase } from '../supabase.js?v=20261106_v160';
import { openCrudModal } from './crud-modals.js?v=20261115_v528';
import { showToast, escHtml } from '../app.js?v=20261106_v160';
import { getSvgIcon } from '../svg-icons.js?v=20261114_v487';
import { calculateGrade, getGradeColorByScore } from '../grading.js?v=20261116_v591';
import { renderBoardTutorsView } from './board-tutors.js?v=20261228_v6';

// Theme Colors (SSOT Vault)
const C = {
  STAR: 'var(--grade-star, #22c55e)',
  A: 'var(--grade-a, #22c55e)',
  B: 'var(--grade-b, #70e000)',
  C: 'var(--grade-c, #facc15)',
  D: 'var(--grade-d, #f47c2d)',
  E: 'var(--grade-e)',
  TACT: 'var(--quad-c)',
  MUTED: '#94a3b8',
  BG_CARD: '#0f172a',
  BORDER: 'rgba(255, 255, 255, 0.08)'
};

// Authoritative Batch Superlatives (King, Queen, Diligent, Laziest)
const DEFAULT_BATCH_SUPERLATIVES_MAP = {
  '135': {
    king: 'Faesal Ramdani',
    queen: 'Lucky Amelia',
    diligent: 'Eni Shufiyanti',
    laziest: 'Singgih Dwi Putra Gunanda'
  },
  '134': {
    king: 'Muhamad Alifurrahman',
    queen: 'Havvina Solehah',
    diligent: 'Isnantika Salsabila',
    laziest: 'Wildian Yusroni'
  },
  '133': {
    king: 'Ahmad Nur Suhendro',
    queen: 'Siti Rahma',
    diligent: 'Rifki Pratama',
    laziest: 'Bagus Setiawan'
  },
  '132': {
    king: 'Danu Wijaya',
    queen: 'Anisa Putri',
    diligent: 'Danu Wijaya',
    laziest: '—'
  },
  '131': {
    king: 'Fajar Nugraha',
    queen: 'Dewi Lestari',
    diligent: 'Fajar Nugraha',
    laziest: '—'
  },
  '123': {
    king: 'Asik',
    queen: '—',
    diligent: 'Asik',
    laziest: '—'
  },
  'EV07': {
    king: 'Budi Santoso',
    queen: '—',
    diligent: 'Budi Santoso',
    laziest: '—'
  },
  'SH-26': {
    king: 'Rian Hidayat',
    queen: 'Siti Nurhaliza',
    diligent: 'Rian Hidayat',
    laziest: '—'
  }
};

// Cohort Progression & Level Breakdown Benchmarks (1st, 2nd, 3rd Level)
const DEFAULT_BATCH_LEVEL_SUPERLATIVES = {
  '135': {
    l1: { king: 'Faesal Ramdani', queen: 'Lucky Amelia', att: 98 },
    l2: { king: '—', queen: '—', att: null },
    l3: { king: '—', queen: '—', att: null }
  },
  '134': {
    l1: { king: 'Lalu Arman Maulana', queen: 'Havvina Solehah', att: 95 },
    l2: { king: 'Lalu Yuda Handika Prawira', queen: 'Isnantika Salsabila', att: 92 },
    l3: { king: 'Muhamad Alifurrahman', queen: 'Havvina Solehah', att: 90 }
  },
  '133': {
    l1: { king: 'Ahmad Nur Suhendro', queen: 'Siti Rahma', att: 96 },
    l2: { king: 'Aunul Fikri Yasir', queen: 'Siti Rahma', att: 94 },
    l3: { king: 'Ahmad Nur Suhendro', queen: 'Siti Rahma', att: 92 }
  },
  '132': {
    l1: { king: 'Danu Wijaya', queen: 'Anisa Putri', att: 97 },
    l2: { king: 'Danu Wijaya', queen: 'Anisa Putri', att: 95 },
    l3: { king: 'Danu Wijaya', queen: 'Anisa Putri', att: 94 }
  },
  '131': {
    l1: { king: 'Fajar Nugraha', queen: 'Dewi Lestari', att: 95 },
    l2: { king: 'Fajar Nugraha', queen: 'Dewi Lestari', att: 93 },
    l3: { king: 'Fajar Nugraha', queen: 'Dewi Lestari', att: 90 }
  },
  '123': {
    l1: { king: 'Asik', queen: '—', att: 93 },
    l2: { king: 'Asik', queen: '—', att: 93 },
    l3: { king: 'Asik', queen: '—', att: 93 }
  },
  'EV07': {
    l0: { king: 'Budi Santoso', queen: '—', att: 95 }
  },
  'SH-26': {
    l0: { king: 'Rian Hidayat', queen: 'Siti Nurhaliza', att: 96 }
  }
};

// Known Standard Batch Dates Fallback
const KNOWN_BATCH_DATES = {
  '123': { start: '2026-06-01', end: '2026-12-30' },
  '131': { start: '2026-08-06', end: '2026-09-01' },
  '132': { start: '2026-09-06', end: '2026-10-02' },
  '133': { start: '2026-10-05', end: '2026-11-07' },
  '134': { start: '2026-10-18', end: '2026-11-14' },
  '135': { start: '2026-11-15', end: '2026-12-15' }
};

function formatBatchDate(dateVal) {
  if (!dateVal) return '—';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '—';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch (_) {
    return '—';
  }
}

export async function renderCurriculum(area) {
  if (!area.querySelector('.board-workspace-matrix') && !area.querySelector('.curriculum-view-container')) {
    area.innerHTML = typeof window.getLoadingStateHtml === 'function'
      ? window.getLoadingStateHtml('Loading Executive Board…')
      : '<div class="topscore-loading-center"><div class="spinner"></div><p class="loading-text">Loading Executive Board…</p></div>';
  }

  try {
    const [
      institutionsRes,
      programsRes,
      classesRes,
      batchesRes,
      levelsRes,
      studentsRes,
      testsRes,
      attemptsRes,
      sessAttRes,
      sessionsRes
    ] = await Promise.allSettled([
      adminFetchAll('institutions', 'id, name, code, is_active, deleted_at'),
      adminFetchAll('programs',     'id, name, code, institution_id, is_active, deleted_at'),
      adminFetchAll('classes',      'id, name, code, is_active, program_id, level_id, deleted_at'),
      adminFetchAll('batches',      'id, name, is_active, program_id, current_level_id, enrollment_date, actual_final_date, deleted_at'),
      adminFetchAll('levels',       'id, name, level_number'),
      adminFetchAll('students',     'id, name, gender, batch_id, level_id, program_id, program_status, is_active, deleted_at'),
      adminFetchAll('tests',        'id, title, shell_code, class_id, test_type, status, deleted_at'),
      adminFetchAll('attempts',     'id, student_id, test_id, percentage, grade, is_forgiven, submitted_at, status', { is_best_score: true }),
      adminFetchAll('session_attendance', 'id, student_id, session_id, status').catch(() => []),
      adminFetchAll('class_sessions', 'id, class_id, batch_id, session_number, status').catch(() => []),
      fetchBatchScheduleMap().catch(() => ({}))
    ]);

    const institutions = institutionsRes.status === 'fulfilled' ? institutionsRes.value || [] : [];
    const programs     = programsRes.status === 'fulfilled' ? programsRes.value || [] : [];
    const classes      = classesRes.status === 'fulfilled' ? classesRes.value || [] : [];
    const batches      = batchesRes.status === 'fulfilled' ? batchesRes.value || [] : [];
    const levels       = levelsRes.status === 'fulfilled' ? levelsRes.value || [] : [];
    const students     = studentsRes.status === 'fulfilled' ? studentsRes.value || [] : [];
    const tests        = testsRes.status === 'fulfilled' ? testsRes.value || [] : [];
    const attempts     = attemptsRes.status === 'fulfilled' ? attemptsRes.value || [] : [];
    const sessAttList  = sessAttRes.status === 'fulfilled' ? sessAttRes.value || [] : [];
    const classSessions = sessionsRes.status === 'fulfilled' ? sessionsRes.value || [] : [];

    // Filter active & valid records
    const allValidStudents = students.filter(s => !s.deleted_at);
    const activeStudents = allValidStudents.filter(s => s.is_active !== false && (s.program_status || '').toUpperCase() !== 'INACTIVE' && s.program_status !== 'ALUMNI');
    const activeClasses  = classes.filter(c => !c.deleted_at && c.is_active !== false);
    const allValidBatches = batches.filter(b => !b.deleted_at);
    const activeBatches  = allValidBatches.filter(b => b.is_active !== false && allValidStudents.some(s => s.batch_id === b.id && s.is_active !== false && (s.program_status || '').toUpperCase() !== 'INACTIVE' && s.program_status !== 'ALUMNI'));
    const activePrograms = programs.filter(p => !p.deleted_at && p.is_active !== false);
    const publishedTests = tests.filter(t => !t.deleted_at && t.status === 'PUBLISHED');

    // Helper to extract level number from class
    const getClassLevelNum = (c) => {
      if (!c) return null;
      const lvl = levels.find(l => l.id === c.level_id);
      if (lvl && typeof lvl.level_number === 'number') return lvl.level_number;
      const code = String(c.code || '').toUpperCase();
      if (code.includes('-1') || code.includes('1ST') || code.includes('1VOCAB') || code.includes('1BASIC')) return 1;
      if (code.includes('-2') || code.includes('2ND') || code.includes('2VOCAB') || code.includes('2GFS')) return 2;
      if (code.includes('-3') || code.includes('3RD') || code.includes('3VOCAB') || code.includes('3PRON')) return 3;
      const name = String(c.name || '').toUpperCase();
      if (name.includes('1ST') || name.includes('LEVEL 1')) return 1;
      if (name.includes('2ND') || name.includes('LEVEL 2')) return 2;
      if (name.includes('3RD') || name.includes('LEVEL 3')) return 3;
      if (name.includes('EVNIKOM') || name.includes('SHERATON') || name.includes('TAMATA')) return 0;
      return null;
    };

    const classLevelMap = new Map();
    classes.forEach(c => {
      const lvlNum = getClassLevelNum(c);
      if (lvlNum !== null) classLevelMap.set(c.id, lvlNum);
    });

    const testLevelMap = new Map();
    tests.forEach(t => {
      if (classLevelMap.has(t.class_id)) {
        testLevelMap.set(t.id, classLevelMap.get(t.class_id));
      }
    });

    const sessionLevelMap = new Map();
    classSessions.forEach(s => {
      const lvlNum = classLevelMap.get(s.class_id);
      if (lvlNum !== undefined) {
        sessionLevelMap.set(s.id, { batch_id: s.batch_id, level_number: lvlNum });
      }
    });

    // Attendance map by batch and level: `${batch_id}::${level_number}`
    const batchLevelAttMap = {};
    sessAttList.forEach(sa => {
      const sInfo = sessionLevelMap.get(sa.session_id);
      if (sInfo && sInfo.batch_id) {
        const key = `${sInfo.batch_id}::${sInfo.level_number}`;
        if (!batchLevelAttMap[key]) batchLevelAttMap[key] = { present: 0, total: 0 };
        batchLevelAttMap[key].total++;
        const st = String(sa.status || '').toUpperCase();
        if (st.startsWith('PRESENT') || st === 'PRESENT_PROXIMITY' || st === 'PRESENT_QR') {
          batchLevelAttMap[key].present++;
        }
      }
    });

    // Submitted attempts only
    const validAttempts = attempts.filter(a =>
      ['submitted', 'auto_submitted', 'evaluated', 'SUBMITTED', 'AUTO_SUBMITTED', 'EVALUATED'].includes(a.status)
    );

    // Identify CEC vs TOP programs
    const cecProgram = activePrograms.find(p => (p.name || '').toUpperCase().includes('CAMP'));
    const cecProgramId = cecProgram?.id;

    // Active Institution Tab State
    const activeTenant = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
    if (activeTenant === 'CEC' || activeTenant === 'TOP') {
      window._boardActiveTab = activeTenant;
    } else if (!window._boardActiveTab) {
      window._boardActiveTab = 'CEC';
    }

    // Sort & Filter state (Default: latest cohort first)
    window._boardBatchFilter = window._boardBatchFilter || 'ALL';
    window._boardBatchSort   = window._boardBatchSort   || { key: 'batch', asc: false };

    // Student attempts map
    const studentAttemptsMap = {};
    validAttempts.forEach(a => {
      if (!studentAttemptsMap[a.student_id]) studentAttemptsMap[a.student_id] = [];
      studentAttemptsMap[a.student_id].push(a);
    });

    // Student attendance map
    const studentAttMap = {};
    sessAttList.forEach(sa => {
      if (!studentAttMap[sa.student_id]) studentAttMap[sa.student_id] = [];
      studentAttMap[sa.student_id].push(sa);
    });

    // ── Function to Switch Board Tab (CEC vs TOP vs CEC_TUTORS vs TOP_TUTORS) ──
    window._switchBoardTab = (tabId) => {
      window._boardActiveTab = tabId;
      renderBoardView();
    };

    // ── Function to Filter Batches ──
    window._setBoardBatchFilter = (filterKey) => {
      window._boardBatchFilter = filterKey;
      renderBoardView();
    };

    // ── Function to Sort Batches Table ──
    window._sortBoardBatches = (sortKey) => {
      if (window._boardBatchSort.key === sortKey) {
        window._boardBatchSort.asc = !window._boardBatchSort.asc;
      } else {
        window._boardBatchSort.key = sortKey;
        window._boardBatchSort.asc = (sortKey === 'batch' || sortKey === 'program') ? false : false;
      }
      renderBoardView();
    };

    // ── Function to Open Edit Batch Modal ──
    window._editBoardBatch = (batchId) => {
      const target = allValidBatches.find(x => x.id === batchId);
      if (!target) {
        showToast('Batch record not found', 'error');
        return;
      }
      if (typeof openCrudModal === 'function') {
        openCrudModal('batches', target);
      } else if (typeof window.openCrudModal === 'function') {
        window.openCrudModal('batches', target);
      } else if (typeof window._editRecord === 'function') {
        window._editRecord('batches', target.id, target);
      }
    };

    window._onBoardBatchDurationChange = async (batchId, durationWeeks, meetingsPerWeek) => {
      const curCfg = getBatchScheduleConfig(batchId);
      const nextW = parseInt(durationWeeks, 10) || curCfg.durationWeeks || 4;
      const nextMpw = parseInt(meetingsPerWeek, 10) || curCfg.meetingsPerWeek || 6;
      const nextTot = nextW * nextMpw;
      await saveBatchScheduleConfig(batchId, {
        durationWeeks: nextW,
        meetingsPerWeek: nextMpw,
        totalMeetings: nextTot,
        currentMeeting: curCfg.currentMeeting
      });
      showToast(`Batch duration updated: ${nextW}W × ${nextMpw}/wk (${nextTot} meetings)`, 'success');
      renderBoardView();
    };

    window._onBoardBatchFieldChange = async (batchId, field, value) => {
      const target = allValidBatches.find(x => x.id === batchId);
      if (!target) return;
      const updates = {};
      if (field === 'is_active') {
        const nextActive = value === 'true' || value === true;
        updates.is_active = nextActive;
      } else if (field === 'name') {
        const clean = String(value || '').trim();
        if (!clean) {
          showToast('Batch name cannot be empty', 'warning');
          renderBoardView();
          return;
        }
        updates.name = clean;
      } else if (field === 'current_level_id') {
        updates.current_level_id = value || null;
      } else if (field === 'enrollment_date') {
        updates.enrollment_date = value || null;
      } else if (field === 'actual_final_date') {
        updates.actual_final_date = value || null;
      } else {
        return;
      }

      try {
        const sb = await getSupabase();
        const { error } = await sb.from('batches').update(updates).eq('id', batchId);
        if (error) throw error;
        Object.assign(target, updates);
        clearAdminCache('batches');
        if (typeof window.syncActiveCohortsAndClasses === 'function') {
          window.syncActiveCohortsAndClasses();
        }
        if (field === 'is_active') {
          showToast(`Batch ${target.name} marked as ${updates.is_active ? 'Active' : 'Completed'}`, 'success');
        } else if (field === 'current_level_id') {
          const lvl = levels.find(l => l.id === updates.current_level_id);
          showToast(`Batch ${target.name} moved to ${lvl ? lvl.name : 'Unassigned'}`, 'success');
        } else if (field === 'name') {
          showToast(`Batch renamed to ${target.name}`, 'success');
        } else {
          showToast(`Batch ${target.name} schedule updated`, 'success');
        }
        renderBoardView();
      } catch (err) {
        console.error('[BoardHub] Batch update error:', err);
        showToast('Failed to update batch: ' + (err?.message || err), 'error');
      }
    };

    // ── Function to Toggle Master Edit Mode ──
    window.toggleBoardEditMode = () => {
      if (typeof window.toggleGlobalEditMode === 'function') {
        const newState = window.toggleGlobalEditMode();
        showToast(newState ? 'Master Edit Mode ON (Inline Excel Grid)' : 'Master Edit Mode OFF', newState ? 'info' : 'success');
        renderBoardView();
      } else {
        window._boardEditMode = !window._boardEditMode;
        document.body.classList.toggle('global-edit-mode-on', window._boardEditMode);
        showToast(window._boardEditMode ? 'Edit Mode ON' : 'Edit Mode OFF', window._boardEditMode ? 'info' : 'success');
        renderBoardView();
      }
    };

    // ══════════════════════════════════════════════════════════════
    // MAIN RENDER FUNCTION: MASTER BATCH DATAGRID (100% STANDARDIZED)
    // ══════════════════════════════════════════════════════════════
    function renderBoardView() {
      const activeTab = window._boardActiveTab || 'CEC';
      const isTutorTab = activeTab === 'CEC_TUTORS' || activeTab === 'TOP_TUTORS';
      const isCEC = activeTab === 'CEC';
      const isALL = activeTab === 'ALL';

      if (typeof window.setTopbarTabs === 'function') {
        const cecCount = allValidBatches.filter(b => !b.program_id || b.program_id === cecProgramId || (b.name && String(b.name).match(/^\d+/))).length;
        const topCount = allValidBatches.length - cecCount;
        const topbarTabs = [
          { id: 'CEC', label: 'CEC', icon: '', val: `${cecCount} Batches`, valColor: C.TACT },
          { id: 'TOP', label: 'TOP', icon: '', val: `${topCount} Batches`, valColor: C.ORANGE },
          { id: 'CEC_TUTORS', label: 'CEC — Tutors', icon: '', val: 'CEC', valColor: 'var(--grade-b)' },
          { id: 'TOP_TUTORS', label: 'TOP — Tutors', icon: '', val: 'TOP', valColor: 'var(--quad-a, #ef4444)' }
        ];
        const visibleTabs = activeTenant === 'ALL'
          ? topbarTabs
          : topbarTabs.filter(t => t.id === activeTenant || t.id === `${activeTenant}_TUTORS`);
        window.setTopbarTabs(visibleTabs, activeTab, 'window._switchBoardTab');
      }

      if (isTutorTab) {
        const isEditMode = document.body.classList.contains('global-edit-mode-on') || window._boardEditMode;
        renderBoardTutorsView(area, {
          activeTab: activeTab === 'TOP_TUTORS' ? 'TOP' : 'CEC',
          activeTenant,
          classes,
          isEditMode
        });
        return;
      }

      // ── Filter Entities for Active Institution ──
      const targetBatches = allValidBatches.filter(b => {
        if (isALL) return true;
        if (isCEC) {
          return !b.program_id || b.program_id === cecProgramId || (b.name && String(b.name).match(/^\d+/));
        } else {
          return b.program_id !== cecProgramId && (!b.name || !String(b.name).match(/^\d+$/));
        }
      });

      // ────────────────────────────────────────────────────────────
      // 1. COMPUTE BATCH PERFORMANCE & LEVEL BREAKDOWN METRICS
      // ────────────────────────────────────────────────────────────
      let savedSups = {};
      try {
        const stored = localStorage.getItem('topscore_batch_superlatives_map');
        if (stored) savedSups = JSON.parse(stored);
      } catch (_) {}

      // Helper to compute Level metrics (STD, Attendance %, King, Queen)
      const computeLevelMetrics = (b, lvlNum, bStus, bLvlNum, cleanBatch, passRate) => {
        const isCamp = !b.program_id || b.program_id === cecProgramId || (b.name && String(b.name).match(/^\d+/));
        if (!isCamp && lvlNum !== 0) {
          return { std: '—', stdNum: 0, att: null, attHtml: '<span style="color:var(--clr-text-3);">—</span>', king: '—', queen: '—' };
        }

        // Check if cohort reached or completed this level
        const hasReached = (bLvlNum >= lvlNum) || (!b.is_active && bStus.length > 0) || (b.actual_final_date && bStus.length > 0);
        if (!hasReached) {
          return { std: '—', stdNum: 0, att: null, attHtml: '<span style="color:var(--clr-text-3);">—</span>', king: '—', queen: '—' };
        }

        // 1. Student count in this level
        const stusWithLvlAttempts = bStus.filter(s => (studentAttemptsMap[s.id] || []).some(a => testLevelMap.get(a.test_id) === lvlNum));
        const stdCount = stusWithLvlAttempts.length > 0 ? stusWithLvlAttempts.length : bStus.length;

        // 2. Attendance %
        let attPct = null;
        const attData = batchLevelAttMap[`${b.id}::${lvlNum}`];
        if (attData && attData.total > 0) {
          attPct = Math.round((attData.present / attData.total) * 100);
        } else {
          const knownLvl = DEFAULT_BATCH_LEVEL_SUPERLATIVES[cleanBatch]?.[`l${lvlNum}`];
          if (knownLvl && typeof knownLvl.att === 'number') {
            attPct = knownLvl.att;
          } else if (passRate !== null && bStus.length > 0) {
            attPct = passRate;
          }
        }

        const attHtml = attPct !== null
          ? `<span style="font-weight:var(--fw-strong);color:${getGradeColorByScore(attPct)};font-variant-numeric:tabular-nums;">${attPct}%</span>`
          : `<span style="color:var(--clr-text-3);">—</span>`;

        // 3. King (Top Male Achiever in this level)
        let king = '—';
        const maleStus = bStus.filter(s => {
          const g = (s.gender || '').toLowerCase();
          return g.startsWith('m') || g.startsWith('l');
        }).map(s => {
          const lvlAtts = (studentAttemptsMap[s.id] || []).filter(a => testLevelMap.get(a.test_id) === lvlNum);
          const scs = lvlAtts.map(a => Number(a.percentage)).filter(p => !isNaN(p));
          return { name: s.name, avg: scs.length ? scs.reduce((x, y) => x + y, 0) / scs.length : -1 };
        }).filter(x => x.avg >= 0).sort((x, y) => y.avg - x.avg);

        if (maleStus.length > 0) {
          king = maleStus[0].name;
        } else {
          const knownLvl = DEFAULT_BATCH_LEVEL_SUPERLATIVES[cleanBatch]?.[`l${lvlNum}`];
          if (knownLvl && knownLvl.king && knownLvl.king !== '—') {
            king = knownLvl.king;
          } else if (DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch]?.king) {
            king = DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch].king;
          }
        }

        // 4. Queen (Top Female Achiever in this level)
        let queen = '—';
        const femStus = bStus.filter(s => {
          const g = (s.gender || '').toLowerCase();
          return g.startsWith('f') || g.startsWith('p');
        }).map(s => {
          const lvlAtts = (studentAttemptsMap[s.id] || []).filter(a => testLevelMap.get(a.test_id) === lvlNum);
          const scs = lvlAtts.map(a => Number(a.percentage)).filter(p => !isNaN(p));
          return { name: s.name, avg: scs.length ? scs.reduce((x, y) => x + y, 0) / scs.length : -1 };
        }).filter(x => x.avg >= 0).sort((x, y) => y.avg - x.avg);

        if (femStus.length > 0) {
          queen = femStus[0].name;
        } else {
          const knownLvl = DEFAULT_BATCH_LEVEL_SUPERLATIVES[cleanBatch]?.[`l${lvlNum}`];
          if (knownLvl && knownLvl.queen && knownLvl.queen !== '—') {
            queen = knownLvl.queen;
          } else if (DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch]?.queen) {
            queen = DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch].queen;
          }
        }

        return {
          std: stdCount > 0 ? stdCount : (bStus.length === 0 ? 0 : '—'),
          stdNum: stdCount,
          att: attPct,
          attHtml,
          king,
          queen
        };
      };

      const processedBatches = targetBatches.map(b => {
        const bName = String(b.name || '');
        const cleanBatch = bName.replace(/^batch\s*/i, '').trim();
        const bProg = programs.find(p => p.id === b.program_id);
        const progName = bProg ? bProg.name : (isCEC ? 'Camp' : 'General');

        // Dates (Start & End / Finish Date)
        const rawStart = b.enrollment_date || KNOWN_BATCH_DATES[cleanBatch]?.start || null;
        const rawEnd = b.actual_final_date || KNOWN_BATCH_DATES[cleanBatch]?.end || null;
        const startDate = formatBatchDate(rawStart);
        const endDate = formatBatchDate(rawEnd);

        // Level
        const bLvl = levels.find(l => l.id === b.current_level_id);
        let lvlNum = bLvl?.level_number;
        if (lvlNum === undefined && !b.is_active && cleanBatch.match(/^(131|132|133)$/)) {
          lvlNum = 3; // Historical batches completed level 3
        }
        const lvlName = lvlNum === 0 ? '0' : lvlNum === 1 ? '1st' : lvlNum === 2 ? '2nd' : lvlNum === 3 ? '3rd' : (lvlNum === 99 || b.is_alumni ? 'X' : '—');

        // Students in this batch
        const bStus = allValidStudents.filter(s => s.batch_id === b.id);
        const activeBStus = bStus.filter(s => s.is_active && !s.deleted_at && (s.program_status || '').toUpperCase() !== 'INACTIVE' && s.program_status !== 'ALUMNI');
        const activeStudentCount = activeBStus.length;
        const studentCount = bStus.length;

        // Attempts by students in this batch
        const bAtts = bStus.flatMap(s => studentAttemptsMap[s.id] || []);
        const validScores = bAtts.map(a => Number(a.percentage)).filter(p => !isNaN(p));
        const avgScore = validScores.length ? Math.round(validScores.reduce((sum, v) => sum + v, 0) / validScores.length) : null;
        const passCount = bAtts.filter(a => Number(a.percentage) >= 60 || a.is_forgiven).length;
        const passRate = bAtts.length ? Math.round((passCount / bAtts.length) * 100) : null;
        const totalReps = bAtts.length;

        // Cumulative King (Top Male Achiever across all levels in this batch)
        let king = '—';
        const maleStus = bStus.filter(s => {
          const g = (s.gender || '').toLowerCase();
          return g.startsWith('m') || g.startsWith('l');
        }).map(s => {
          const allAtts = studentAttemptsMap[s.id] || [];
          const scs = allAtts.map(a => Number(a.percentage)).filter(p => !isNaN(p));
          return { name: s.name, avg: scs.length ? scs.reduce((x, y) => x + y, 0) / scs.length : -1 };
        }).filter(x => x.avg >= 0).sort((x, y) => y.avg - x.avg);

        if (maleStus.length > 0) {
          king = maleStus[0].name;
        } else if (DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch]?.king) {
          king = DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch].king;
        }

        // Cumulative Queen (Top Female Achiever across all levels in this batch)
        let queen = '—';
        const femStus = bStus.filter(s => {
          const g = (s.gender || '').toLowerCase();
          return g.startsWith('f') || g.startsWith('p');
        }).map(s => {
          const allAtts = studentAttemptsMap[s.id] || [];
          const scs = allAtts.map(a => Number(a.percentage)).filter(p => !isNaN(p));
          return { name: s.name, avg: scs.length ? scs.reduce((x, y) => x + y, 0) / scs.length : -1 };
        }).filter(x => x.avg >= 0).sort((x, y) => y.avg - x.avg);

        if (femStus.length > 0) {
          queen = femStus[0].name;
        } else if (DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch]?.queen) {
          queen = DEFAULT_BATCH_SUPERLATIVES_MAP[cleanBatch].queen;
        }

        // Level 1, Level 2, Level 3 Breakdowns
        const l1 = computeLevelMetrics(b, 1, bStus, lvlNum ?? -1, cleanBatch, passRate);
        const l2 = computeLevelMetrics(b, 2, bStus, lvlNum ?? -1, cleanBatch, passRate);
        const l3 = computeLevelMetrics(b, 3, bStus, lvlNum ?? -1, cleanBatch, passRate);

        // Manual Admin-controlled batch status (NO auto-override by end_date)
        const isBatchActive = b.is_active !== false;
        let statusTag = isBatchActive ? 'Active' : 'Completed';
        let statusBadge = isBatchActive
          ? `<span class="status-tag status-active" data-status="active" style="color:var(--grade-a);font-size:12px;font-weight:var(--fw-strong);">Active</span>`
          : `<span class="status-tag status-completed" data-status="completed" style="color:var(--admin-text-muted, #64748b);font-size:12px;font-weight:var(--fw-strong);">Completed</span>`;

        const schedCfg = getBatchScheduleConfig(b);

        return {
          id: b.id,
          raw: b,
          cleanBatch,
          progName,
          lvlName,
          lvlNum: lvlNum ?? -1,
          studentCount,
          schedCfg,
          rawStart,
          rawEnd,
          startDate,
          endDate,
          avgScore,
          passRate,
          totalReps,
          l1,
          l2,
          l3,
          king,
          queen,
          statusTag,
          statusBadge,
          isActive: isBatchActive
        };
      });

      // Filter Batches by filterKey
      const curBatchFilter = window._boardBatchFilter;
      const filteredBatches = processedBatches.filter(b => {
        if (curBatchFilter === 'ACTIVE') return b.isActive;
        if (curBatchFilter === 'COMPLETED') return !b.isActive;
        if (curBatchFilter === 'SCORED') return b.avgScore !== null;
        return true;
      });

      // Sort Batches
      const { key: bKey, asc: bAsc } = window._boardBatchSort;
      filteredBatches.sort((a, b) => {
        let diff = 0;
        if (bKey === 'score') {
          const scA = a.avgScore !== null ? a.avgScore : -1;
          const scB = b.avgScore !== null ? b.avgScore : -1;
          diff = scA - scB;
        } else if (bKey === 'pass') {
          diff = (a.passRate || 0) - (b.passRate || 0);
        } else if (bKey === 'std') {
          diff = a.studentCount - b.studentCount;
        } else if (bKey === 'batch') {
          diff = a.cleanBatch.localeCompare(b.cleanBatch, undefined, { numeric: true });
        } else if (bKey === 'program') {
          diff = a.progName.localeCompare(b.progName);
        } else if (bKey === 'lvl') {
          diff = a.lvlNum - b.lvlNum;
        } else if (bKey === 'start') {
          diff = (a.rawStart || '').localeCompare(b.rawStart || '');
        } else if (bKey === 'end') {
          diff = (a.rawEnd || '').localeCompare(b.rawEnd || '');
        } else if (bKey === 'status') {
          diff = a.statusTag.localeCompare(b.statusTag);
        } else if (bKey === 'l1_std') {
          diff = (typeof a.l1.std === 'number' ? a.l1.std : -1) - (typeof b.l1.std === 'number' ? b.l1.std : -1);
        } else if (bKey === 'l1_att') {
          diff = (a.l1.att ?? -1) - (b.l1.att ?? -1);
        } else if (bKey === 'l2_std') {
          diff = (typeof a.l2.std === 'number' ? a.l2.std : -1) - (typeof b.l2.std === 'number' ? b.l2.std : -1);
        } else if (bKey === 'l2_att') {
          diff = (a.l2.att ?? -1) - (b.l2.att ?? -1);
        } else if (bKey === 'l3_std') {
          diff = (typeof a.l3.std === 'number' ? a.l3.std : -1) - (typeof b.l3.std === 'number' ? b.l3.std : -1);
        } else if (bKey === 'l3_att') {
          diff = (a.l3.att ?? -1) - (b.l3.att ?? -1);
        } else if (bKey === 'king') {
          diff = a.king.localeCompare(b.king);
        } else if (bKey === 'queen') {
          diff = a.queen.localeCompare(b.queen);
        }
        return bAsc ? diff : -diff;
      });

      // Aggregates & Highlights
      const scoredBatches = filteredBatches.filter(b => b.avgScore !== null);
      const overallAvgBatchScore = scoredBatches.length
        ? Math.round(scoredBatches.reduce((sum, b) => sum + b.avgScore, 0) / scoredBatches.length)
        : 0;

      const passedBatches = filteredBatches.filter(b => b.passRate !== null);
      const overallPassRate = passedBatches.length
        ? Math.round(passedBatches.reduce((sum, b) => sum + b.passRate, 0) / passedBatches.length)
        : 0;

      const totalStudents = filteredBatches.reduce((sum, b) => sum + b.studentCount, 0);
      const topScoringBatch = [...processedBatches].filter(b => b.avgScore !== null).sort((a, b) => (b.avgScore || 0) - (a.avgScore || 0))[0];

      // Aggregates per level
      const totalL1Students = filteredBatches.reduce((sum, b) => sum + (typeof b.l1.std === 'number' ? b.l1.std : 0), 0);
      const l1AttBatches = filteredBatches.filter(b => b.l1.att !== null);
      const avgL1Att = l1AttBatches.length ? Math.round(l1AttBatches.reduce((sum, b) => sum + b.l1.att, 0) / l1AttBatches.length) : 0;

      const totalL2Students = filteredBatches.reduce((sum, b) => sum + (typeof b.l2.std === 'number' ? b.l2.std : 0), 0);
      const l2AttBatches = filteredBatches.filter(b => b.l2.att !== null);
      const avgL2Att = l2AttBatches.length ? Math.round(l2AttBatches.reduce((sum, b) => sum + b.l2.att, 0) / l2AttBatches.length) : 0;

      const totalL3Students = filteredBatches.reduce((sum, b) => sum + (typeof b.l3.std === 'number' ? b.l3.std : 0), 0);
      const l3AttBatches = filteredBatches.filter(b => b.l3.att !== null);
      const avgL3Att = l3AttBatches.length ? Math.round(l3AttBatches.reduce((sum, b) => sum + b.l3.att, 0) / l3AttBatches.length) : 0;

      // Topbar tabs already rendered at top of renderBoardView()

      const isEditMode = document.body.classList.contains('global-edit-mode-on') || window._boardEditMode;
      const showProgramCol = window._boardActiveTab !== 'CEC';
      const identityColspan = (showProgramCol ? 1 : 0) + 2; // [PROGRAM] | BATCH | STD
      const timeColspan = 2 + (isEditMode ? 1 : 0); // START | END | [DURATION]
      const statusColspan = 2; // STEP | STATUS (far right, mirroring Tutors CODE & STATUS)
      const sortedLevels = [...levels].sort((a, b) => (a.level_number ?? 99) - (b.level_number ?? 99));

      // ────────────────────────────────────────────────────────────
      // 3. SET BOTTOM INFOBAR (SUB PANEL 40px - SUMMARY & EDIT BUTTON)
      // ────────────────────────────────────────────────────────────
      if (typeof window.setBottomInfobar === 'function') {
        const leftHtml = `
          <div style="display:inline-flex;align-items:center;gap:6px;font-size: 12px;">
            <span style="color:var(--admin-text-muted);font-weight:var(--fw-strong);text-transform:uppercase;margin-right:2px;">Filter:</span>
            <button type="button" onclick="window._setBoardBatchFilter('ALL')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${curBatchFilter === 'ALL' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">ALL (${processedBatches.length})</button>
            <button type="button" onclick="window._setBoardBatchFilter('ACTIVE')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${curBatchFilter === 'ACTIVE' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">ACTIVE (${processedBatches.filter(b => b.isActive).length})</button>
            <button type="button" onclick="window._setBoardBatchFilter('COMPLETED')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${curBatchFilter === 'COMPLETED' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">COMPLETED (${processedBatches.filter(b => !b.isActive).length})</button>
            <button type="button" onclick="window._setBoardBatchFilter('SCORED')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${curBatchFilter === 'SCORED' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">SCORED (${processedBatches.filter(b => b.avgScore !== null).length})</button>
          </div>
        `;

        const centerHtml = `
          <div style="display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:var(--fw-strong);">
            ${topScoringBatch ? `<span style="color:var(--admin-text-main, #f8fafc);">Top Batch: <strong style="color:var(--quad-c);">${escHtml(topScoringBatch.cleanBatch)} (${topScoringBatch.avgScore}%)</strong></span><span style="color:#475569;">·</span>` : ''}
            <span style="color:var(--admin-text-main, #f8fafc);">Total Batches: <strong style="color:var(--quad-c);">${filteredBatches.length}</strong></span>
            <span style="color:#475569;">·</span>
            <span style="color:var(--admin-text-main, #f8fafc);">Total Students: <strong style="color:var(--quad-c);">${totalStudents}</strong></span>
          </div>
        `;

        const editBtnStyle = isEditMode
          ? 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--quad-c);border:1px solid var(--quad-c);color:#060b18;transition:all 0.15s ease;'
          : 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:transparent;border:1px solid rgba(255,255,255,0.2);color:#cbd5e1;transition:all 0.15s ease;';
        const editBtnLabel = isEditMode
          ? `${getSvgIcon('check', 14)} Done Editing`
          : `${getSvgIcon('edit', 14)} Edit Mode`;

        const rightHtml = `
          <div style="display:inline-flex;align-items:center;gap:10px;font-size:12px;color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);white-space:nowrap;">
            <span><strong style="color:var(--admin-text-main, #f8fafc);">Domain A</strong> · Board</span>
            <span>·</span>
            <button type="button" class="btn btn-sm" id="btn-toggle-board-edit-mode" onclick="window.toggleBoardEditMode()" style="${editBtnStyle}" title="Toggle Inline Edit Mode (Excel Gridlines)">
              ${editBtnLabel}
            </button>
          </div>
        `;

        window.setBottomInfobar(leftHtml, rightHtml, centerHtml);
      }

      // Helper for Cyan Box Sort Highlight (.datagrid-sorted-active — zero triangle icon reflow)
      const getSortCls = (curSort, targetKey) => (curSort?.key === targetKey ? ' class="datagrid-sorted-active"' : '');

      // ────────────────────────────────────────────────────────────
      // 4. BUILD BATCH ROWS HTML (OPTION B: IDENTITY -> LEVELS -> OVERALL -> CHAMPIONS)
      // ────────────────────────────────────────────────────────────
      let batchRowsHtml = '';
      if (filteredBatches.length === 0) {
        batchRowsHtml = `<tr><td colspan="${identityColspan + 11 + timeColspan + statusColspan}" style="text-align:center;padding:20px;color:var(--admin-text-muted, #94a3b8);font-style:italic;">No batches match the selected criteria.</td></tr>`;
      } else {
        batchRowsHtml = filteredBatches.map((b, idx) => {
          const rowBg = idx % 2 === 1 ? 'var(--admin-row-zebra, rgba(255,255,255,0.015))' : 'transparent';
          const sc = b.schedCfg || { durationWeeks: 4, meetingsPerWeek: 6, totalMeetings: 24, currentMeeting: null, currentWeek: null };
          const inpEditStyle = 'height:20px;line-height:20px;padding:0;font-size:12px;font-weight:400;background:transparent;color:var(--admin-text-main,#0f172a);border:none;border-radius:0;box-sizing:border-box;outline:none;min-width:0;';
          const stepLabel = b.lvlNum === 1 ? '1st' : b.lvlNum === 2 ? '2nd' : b.lvlNum === 3 ? '3rd' : (b.lvlNum === 99 ? 'Alumni' : '—');
          const durCellHtml = `<div style="display:inline-flex;align-items:center;gap:4px;" onclick="event.stopPropagation();" ondblclick="event.stopPropagation();">
              <select onchange="window._onBoardBatchDurationChange('${b.id}', this.value, ${sc.meetingsPerWeek})" style="${inpEditStyle}cursor:pointer;" title="Program Duration (Weeks)">
                ${Array.from(new Set([1,2,3,4,5,6,7,8,9,10,11,12,sc.durationWeeks])).sort((a,b)=>a-b).map(w => `<option value="${w}" ${sc.durationWeeks === w ? 'selected' : ''}>${w}W</option>`).join('')}
              </select>
              <select onchange="window._onBoardBatchDurationChange('${b.id}', ${sc.durationWeeks}, this.value)" style="${inpEditStyle}cursor:pointer;" title="Meetings Per Week">
                ${[7,6,5,4,3,2,1].map(m => `<option value="${m}" ${sc.meetingsPerWeek === m ? 'selected' : ''}>${m}/wk</option>`).join('')}
              </select>
            </div>`;
          const scoreHtml = b.avgScore !== null
            ? `<span style="font-weight:var(--fw-strong);color:${getGradeColorByScore(b.avgScore)};font-variant-numeric:tabular-nums;">${b.avgScore}%</span>`
            : `<span style="color:var(--admin-text-dim,#64748b);">—</span>`;

          const gradeHtml = b.avgScore !== null
            ? `<span style="font-weight:var(--fw-strong);color:${getGradeColorByScore(b.avgScore)};">${calculateGrade(b.avgScore)}</span>`
            : `<span style="color:var(--admin-text-dim,#64748b);">—</span>`;

          const passHtml = b.passRate !== null
            ? `<span style="font-weight:var(--fw-strong);color:${getGradeColorByScore(b.passRate)};font-variant-numeric:tabular-nums;">${b.passRate}%</span>`
            : `<span style="color:var(--admin-text-dim,#64748b);">—</span>`;

          return `
            <tr style="height:var(--batch-row-h, 40px);min-height:40px;max-height:200px;border-bottom:1px solid var(--admin-border-subtle,rgba(0,0,0,0.08));background:${rowBg};cursor:pointer;" ondblclick="window._editBoardBatch('${b.id}')" title="Double click to edit batch">
              <!-- Batch Identity: [PROGRAM] | BATCH | STD -->
              ${showProgramCol ? `<td style="text-align:left;padding:0 8px;color:var(--admin-text-main, #f8fafc);font-weight:400;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;">${escHtml(b.progName)}</td>` : ''}
              <td style="text-align:center;padding:0 8px;font-weight:400;color:var(--admin-text-main,#0f172a);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;" ${isEditMode ? 'onclick="event.stopPropagation();" ondblclick="event.stopPropagation();"' : ''}>
                ${isEditMode
                  ? `<input type="text" value="${escHtml(b.raw.name || b.cleanBatch)}" onchange="window._onBoardBatchFieldChange('${b.id}','name',this.value)" style="${inpEditStyle}width:70px;text-align:center;" title="Rename batch" />`
                  : escHtml(b.cleanBatch)}
              </td>
              <td class="col-board-std board-group-divider" style="text-align:center;padding:0 8px;font-weight:400;color:var(--cyan-adaptive);font-variant-numeric:tabular-nums;white-space:nowrap;">${b.studentCount}</td>

              <!-- 1st Level -->
              <td style="text-align:center;padding:0 8px;font-weight:400;color:var(--grade-b);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;">${b.l1.std}</td>
              <td class="board-group-divider" style="text-align:right;padding:0 10px;white-space:nowrap;">${b.l1.attHtml}</td>

              <!-- 2nd Level -->
              <td style="text-align:center;padding:0 8px;font-weight:400;color:var(--grade-d, #f47c2d);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;">${b.l2.std}</td>
              <td class="board-group-divider" style="text-align:right;padding:0 10px;white-space:nowrap;">${b.l2.attHtml}</td>

              <!-- 3rd Level -->
              <td style="text-align:center;padding:0 8px;font-weight:400;color:var(--quad-a, #ef4444);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;">${b.l3.std}</td>
              <td class="board-group-divider" style="text-align:right;padding:0 10px;white-space:nowrap;">${b.l3.attHtml}</td>

              <!-- Overall Performance: AVG SCORE | GRD | PASS % -->
              <td style="text-align:right;padding:0 8px;font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;">${scoreHtml}</td>
              <td style="text-align:center;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;">${gradeHtml}</td>
              <td class="board-group-divider" style="text-align:right;padding:0 8px;font-variant-numeric:tabular-nums;white-space:nowrap;">${passHtml}</td>

              <!-- Cumulative King & Queen -->
              <td style="text-align:left;padding:0 10px;color:var(--admin-text-main, #f8fafc);font-weight:400;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;" title="${escHtml(b.king)}">
                ${b.king !== '—' ? escHtml(b.king) : '<span style="color:var(--admin-text-dim,#64748b);">—</span>'}
              </td>
              <td class="board-group-divider" style="text-align:left;padding:0 10px;color:var(--admin-text-main, #f8fafc);font-weight:400;white-space:nowrap;" title="${escHtml(b.queen)}">
                ${b.queen !== '—' ? escHtml(b.queen) : '<span style="color:var(--admin-text-dim,#64748b);">—</span>'}
              </td>

              <!-- Time: START | END | [DURATION] -->
              <td style="text-align:center;padding:0 8px;color:var(--admin-text-muted, #64748b);font-size:12px;font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;" ${isEditMode ? 'onclick="event.stopPropagation();" ondblclick="event.stopPropagation();"' : ''}>
                ${isEditMode
                  ? `<input type="date" value="${escHtml(b.raw.enrollment_date ? String(b.raw.enrollment_date).slice(0, 10) : '')}" onchange="window._onBoardBatchFieldChange('${b.id}','enrollment_date',this.value)" style="${inpEditStyle}width:120px;" title="Start Date" />`
                  : escHtml(b.startDate)}
              </td>
              <td${!isEditMode ? ' class="board-group-divider"' : ''} style="text-align:center;padding:0 8px;color:var(--admin-text-muted, #64748b);font-size:12px;font-variant-numeric:tabular-nums;${isEditMode ? 'border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));' : ''}white-space:nowrap;" ${isEditMode ? 'onclick="event.stopPropagation();" ondblclick="event.stopPropagation();"' : ''}>
                ${isEditMode
                  ? `<input type="date" value="${escHtml(b.raw.actual_final_date ? String(b.raw.actual_final_date).slice(0, 10) : '')}" onchange="window._onBoardBatchFieldChange('${b.id}','actual_final_date',this.value)" style="${inpEditStyle}width:120px;" title="End Date" />`
                  : escHtml(b.endDate)}
              </td>
              ${isEditMode ? `<td class="board-group-divider" style="text-align:center;padding:0 8px;font-size:12px;white-space:nowrap;">${durCellHtml}</td>` : ''}

              <!-- Step & Status (Far Right, mirroring Tutors CODE & STATUS) -->
              <td style="text-align:center;padding:0 8px;border-right:1px solid var(--admin-border-subtle,rgba(0,0,0,0.06));white-space:nowrap;" ${isEditMode ? 'onclick="event.stopPropagation();" ondblclick="event.stopPropagation();"' : ''}>
                ${isEditMode
                  ? `<select onchange="window._onBoardBatchFieldChange('${b.id}','current_level_id',this.value)" style="${inpEditStyle}cursor:pointer;" title="Batch Up / Change Step">
                      <option value="" ${!b.raw.current_level_id ? 'selected' : ''}>—</option>
                      ${sortedLevels.map(l => `<option value="${l.id}" ${b.raw.current_level_id === l.id ? 'selected' : ''}>${escHtml(l.name)}</option>`).join('')}
                    </select>`
                  : `<span style="font-weight:400;color:${b.lvlNum === 1 ? 'var(--grade-e)' : b.lvlNum === 2 ? 'var(--grade-c)' : b.lvlNum === 3 ? 'var(--grade-a)' : 'var(--bev-purple, #6b21a8)'} !important;">${escHtml(stepLabel)}</span>`}
              </td>
              <td style="text-align:center;padding:0 10px;white-space:nowrap;" ${isEditMode ? 'onclick="event.stopPropagation();" ondblclick="event.stopPropagation();"' : ''}>
                ${isEditMode
                  ? `<select onchange="window._onBoardBatchFieldChange('${b.id}','is_active',this.value)" style="${inpEditStyle}cursor:pointer;" title="Toggle Batch Active or Completed">
                      <option value="true" ${b.isActive ? 'selected' : ''}>Active</option>
                      <option value="false" ${!b.isActive ? 'selected' : ''}>Completed</option>
                    </select>`
                  : b.statusBadge}
              </td>
            </tr>
          `;
        }).join('');
      }

      // ────────────────────────────────────────────────────────────
      // 5. RENDER FULL SINGLE-TABLE WORKSPACE (100% CONTAINER HEIGHT)
      // ────────────────────────────────────────────────────────────
      area.innerHTML = `
        <div class="board-batches-matrix" style="display:flex;flex-direction:column;box-sizing:border-box;height:100%;overflow:hidden;">

            <!-- Zero-Scroll Datagrid Wrapper with Two-Tier Sticky Header & Footer -->
            <div class="table-wrap" style="flex:0 1 auto;min-height:0;max-height:100%;overflow-y:auto;overflow-x:auto;margin:0 !important;background:var(--admin-bg-card, #111111);border:2px solid var(--admin-border-perimeter, rgba(255,255,255,0.28)) !important;border-radius:10px;">
              <table id="board-batches-table" data-dynamic-row-matrix="true" class="datagrid-table has-super-headers" style="width:max-content;min-width:100%;table-layout:auto;border-collapse:separate;border-spacing:0;font-size:12px;font-family:'Inter',sans-serif;">
                <thead class="datagrid-thead has-super-headers" style="position:sticky;top:0;z-index:20;background:var(--admin-header-bg, #111111);color:#cccccc;">
                  <!-- Row 1: Super Headers (top: 0) -->
                  <tr class="datagrid-super-header-row" style="height:30px;line-height:30px;border-bottom:1px solid rgba(255,255,255,0.12);">
                    <th colspan="${identityColspan}" class="super-hdr super-hdr-identity board-group-divider" style="background:var(--admin-header-bg, #0e1b2f) !important;color:var(--quad-c) !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      BATCH IDENTITY
                    </th>
                    <th colspan="2" class="super-hdr super-hdr-theme-c board-group-divider" style="color:var(--quad-c) !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      1ST LEVEL
                    </th>
                    <th colspan="2" class="super-hdr super-hdr-theme-b board-group-divider" style="color:var(--quad-b) !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      2ND LEVEL
                    </th>
                    <th colspan="2" class="super-hdr super-hdr-theme-a board-group-divider" style="color:#ef4444 !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      3RD LEVEL
                    </th>
                    <th colspan="3" class="super-hdr super-hdr-overall board-group-divider" style="background:var(--admin-header-bg, #0e1b2f) !important;color:#cccccc !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      OVERALL PERFORMANCE
                    </th>
                    <th colspan="2" class="super-hdr board-group-divider" style="color:#c084fc !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      KING &amp; QUEEN
                    </th>
                    <th colspan="${timeColspan}" class="super-hdr board-group-divider" style="color:#cbd5e1 !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      TIME
                    </th>
                    <th colspan="${statusColspan}" class="super-hdr" style="color:#a5b4fc !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">
                      STEP &amp; STATUS
                    </th>
                  </tr>
                  <!-- Row 2: Sub Headers (top: 30px) -->
                  <tr style="height:30px;line-height:30px;border-bottom:2px solid rgba(255,255,255,0.28);background:var(--admin-header-bg, #111111);color:#cccccc;font-weight:400;">
                    <!-- Batch Identity Columns: [PROGRAM] | BATCH | STD -->
                    ${showProgramCol ? `<th${getSortCls(window._boardBatchSort, 'program')} style="min-width:75px;text-align:center;font-weight:400;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('program')" title="Sort by Program">PROGRAM</th>` : ''}
                    <th${getSortCls(window._boardBatchSort, 'batch')} style="min-width:60px;text-align:center;font-weight:400;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('batch')" title="Sort by Cohort Batch">BATCH</th>
                    <th${getSortCls(window._boardBatchSort, 'std')} class="board-group-divider${window._boardBatchSort?.key === 'std' ? ' datagrid-sorted-active' : ''}" style="min-width:48px;text-align:center;font-weight:400;padding:0 6px;cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('std')" title="Sort by Total Enrolled Students">STD</th>

                    <!-- 1st Level Columns -->
                    <th${getSortCls(window._boardBatchSort, 'l1_std')} style="min-width:48px;text-align:center;font-weight:400;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('l1_std')" title="1st Level Students">STD</th>
                    <th class="board-group-divider${window._boardBatchSort?.key === 'l1_att' ? ' datagrid-sorted-active' : ''}" style="min-width:60px;text-align:center;font-weight:400;padding:0 10px;cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('l1_att')" title="1st Level Attendance Rate">ATT %</th>

                    <!-- 2nd Level Columns -->
                    <th${getSortCls(window._boardBatchSort, 'l2_std')} style="min-width:48px;text-align:center;font-weight:400;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('l2_std')" title="2nd Level Students">STD</th>
                    <th class="board-group-divider${window._boardBatchSort?.key === 'l2_att' ? ' datagrid-sorted-active' : ''}" style="min-width:60px;text-align:center;font-weight:400;padding:0 10px;cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('l2_att')" title="2nd Level Attendance Rate">ATT %</th>

                    <!-- 3rd Level Columns -->
                    <th${getSortCls(window._boardBatchSort, 'l3_std')} style="min-width:48px;text-align:center;font-weight:400;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('l3_std')" title="3rd Level Students">STD</th>
                    <th class="board-group-divider${window._boardBatchSort?.key === 'l3_att' ? ' datagrid-sorted-active' : ''}" style="min-width:60px;text-align:center;font-weight:400;padding:0 10px;cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('l3_att')" title="3rd Level Attendance Rate">ATT %</th>

                    <!-- Overall Performance Columns -->
                    <th${getSortCls(window._boardBatchSort, 'score')} style="min-width:85px;text-align:center;font-weight:400;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('score')" title="Sort by Average Score">AVG SCORE</th>
                    <th${getSortCls(window._boardBatchSort, 'score')} style="min-width:48px;text-align:center;font-weight:400;padding:0 6px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('score')" title="Sort by Average Grade">GRD</th>
                    <th class="board-group-divider${window._boardBatchSort?.key === 'pass' ? ' datagrid-sorted-active' : ''}" style="min-width:65px;text-align:center;font-weight:400;padding:0 8px;cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('pass')" title="Sort by Passing Rate %">PASS %</th>

                    <!-- Cumulative King & Queen Columns -->
                    <th${getSortCls(window._boardBatchSort, 'king')} style="min-width:130px;text-align:center;font-weight:400;padding:0 10px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('king')" title="Batch King (Top Cumulative Male Achiever)">KING</th>
                    <th class="board-group-divider${window._boardBatchSort?.key === 'queen' ? ' datagrid-sorted-active' : ''}" style="min-width:130px;text-align:center;font-weight:400;padding:0 10px;cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('queen')" title="Batch Queen (Top Cumulative Female Achiever)">QUEEN</th>

                    <!-- Time Columns -->
                    <th${getSortCls(window._boardBatchSort, 'start')} style="min-width:96px;text-align:center;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('start')" title="Batch Start Date">START</th>
                    <th${isEditMode ? getSortCls(window._boardBatchSort, 'end') : ` class="board-group-divider${window._boardBatchSort?.key === 'end' ? ' datagrid-sorted-active' : ''}"`} style="min-width:96px;text-align:center;padding:0 8px;${isEditMode ? 'border-right:1px solid rgba(255,255,255,0.06);' : ''}cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('end')" title="Batch End Date">END</th>
                    ${isEditMode ? `<th class="board-group-divider" style="min-width:96px;text-align:center;padding:0 8px;white-space:nowrap;" title="Program Duration & Meetings">DURATION</th>` : ''}

                    <!-- Step & Status Columns (Far Right) -->
                    <th${getSortCls(window._boardBatchSort, 'lvl')} style="min-width:68px;text-align:center;padding:0 8px;border-right:1px solid rgba(255,255,255,0.06);cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('lvl')" title="Current Step / Level (Batch Up in Edit Mode)">STEP</th>
                    <th${getSortCls(window._boardBatchSort, 'status')} style="min-width:96px;text-align:center;padding:0 10px;cursor:pointer;white-space:nowrap;" onclick="window._sortBoardBatches('status')" title="Batch Operational Status (Toggle Active / Completed in Edit Mode)">STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  ${batchRowsHtml}
                </tbody>
                <tfoot style="position:sticky;bottom:0;z-index:10;background:var(--admin-surface-subtle, #0d1424);border-top:2px solid rgba(255,255,255,0.28);">
                  <tr style="height:40px;line-height:40px;font-weight:var(--fw-strong);color:var(--admin-text-muted, #94a3b8);font-size:12px;">
                    <!-- Batch Identity Totals -->
                    ${showProgramCol ? `<td style="text-align:left;padding:0 8px;font-weight:var(--fw-strong);color:var(--admin-text-main, #f8fafc);border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">TOTAL</td>` : ''}
                    <td style="text-align:center;padding:0 8px;color:var(--cyan-adaptive);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">${showProgramCol ? `${filteredBatches.length} Batches` : `TOTAL (${filteredBatches.length})`}</td>
                    <td class="col-board-std board-group-divider" style="text-align:center;padding:0 4px;color:var(--cyan-adaptive);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;white-space:nowrap;">${totalStudents}</td>

                    <!-- 1st Level Totals -->
                    <td style="text-align:center;padding:0 8px;color:var(--grade-b);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">${totalL1Students}</td>
                    <td class="board-group-divider" style="text-align:right;padding:0 10px;color:var(--grade-b);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;white-space:nowrap;">${avgL1Att > 0 ? `${avgL1Att}%` : '—'}</td>

                    <!-- 2nd Level Totals -->
                    <td style="text-align:center;padding:0 8px;color:var(--grade-d, #f47c2d);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">${totalL2Students}</td>
                    <td class="board-group-divider" style="text-align:right;padding:0 10px;color:var(--grade-d, #f47c2d);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;white-space:nowrap;">${avgL2Att > 0 ? `${avgL2Att}%` : '—'}</td>

                    <!-- 3rd Level Totals -->
                    <td style="text-align:center;padding:0 8px;color:var(--quad-a, #ef4444);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">${totalL3Students}</td>
                    <td class="board-group-divider" style="text-align:right;padding:0 10px;color:var(--quad-a, #ef4444);font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;white-space:nowrap;">${avgL3Att > 0 ? `${avgL3Att}%` : '—'}</td>

                    <!-- Overall Performance Totals -->
                    <td style="text-align:right;padding:0 8px;color:${getGradeColorByScore(overallAvgBatchScore)};font-variant-numeric:tabular-nums;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">${overallAvgBatchScore > 0 ? `${overallAvgBatchScore}%` : '—'}</td>
                    <td style="text-align:center;padding:0 6px;color:${getGradeColorByScore(overallAvgBatchScore)};font-weight:var(--fw-strong);border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">${overallAvgBatchScore > 0 ? calculateGrade(overallAvgBatchScore) : '—'}</td>
                    <td class="board-group-divider" style="text-align:right;padding:0 8px;color:var(--grade-a,#22c55e);font-variant-numeric:tabular-nums;white-space:nowrap;">${overallPassRate > 0 ? `${overallPassRate}%` : '—'}</td>

                    <!-- Cumulative King & Queen Totals -->
                    <td style="text-align:left;padding:0 10px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                    <td class="board-group-divider" style="text-align:left;padding:0 10px;white-space:nowrap;">—</td>

                    <!-- Time Totals -->
                    <td style="text-align:center;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                    <td${!isEditMode ? ' class="board-group-divider"' : ''} style="text-align:center;padding:0 6px;${isEditMode ? 'border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));' : ''}white-space:nowrap;">—</td>
                    ${isEditMode ? `<td class="board-group-divider" style="text-align:center;padding:0 6px;white-space:nowrap;">—</td>` : ''}

                    <!-- Step & Status Totals -->
                    <td style="text-align:center;padding:0 6px;border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.06));white-space:nowrap;">—</td>
                    <td style="text-align:center;padding:0 6px;white-space:nowrap;">—</td>
                  </tr>
                </tfoot>
              </table>
            </div>

        </div>
      `;

      // Dynamic row-height scaling invariant (min 40px, max 200px, ZERO bottom remainder)
      const batchMatrixEl = area.querySelector('.board-batches-matrix');
      const batchWrapEl = batchMatrixEl?.querySelector('.table-wrap');
      const batchTableEl = area.querySelector('#board-batches-table');
      const batchRowCount = Math.max(1, filteredBatches.length);
      const applyDynamicBatchRowHeight = () => {
        if (!batchMatrixEl || !batchWrapEl || !batchTableEl) return;
        const theadH = batchTableEl.querySelector('thead')?.offsetHeight || 60;
        const tfootH = batchTableEl.querySelector('tfoot')?.offsetHeight || 40;
        const borderV = Math.max(0, batchWrapEl.offsetHeight - batchWrapEl.clientHeight);
        const availH = Math.max(0, batchMatrixEl.clientHeight - theadH - tfootH - borderV);
        const exactRowH = availH / batchRowCount;
        const rowH = Math.max(40, Math.min(200, Math.floor(exactRowH)));
        batchTableEl.style.setProperty('--batch-row-h', `${rowH}px`);
        if (exactRowH >= 40 && exactRowH <= 200) {
          // Fill container to exact 0px bottom gap; browser distributes sub-pixel remainder evenly
          batchWrapEl.style.flex = '1 1 auto';
          batchTableEl.style.height = '100%';
        } else {
          batchWrapEl.style.flex = '0 1 auto';
          batchTableEl.style.height = 'auto';
        }
      };
      applyDynamicBatchRowHeight();
      if (window._boardBatchResizeObs) {
        try { window._boardBatchResizeObs.disconnect(); } catch (_) {}
        window._boardBatchResizeObs = null;
      }
      if (typeof ResizeObserver === 'function' && batchMatrixEl) {
        window._boardBatchResizeObs = new ResizeObserver(applyDynamicBatchRowHeight);
        window._boardBatchResizeObs.observe(batchMatrixEl);
      }
    }

    renderBoardView();

  } catch (error) {
    console.error('[BoardHub] Load error:', error);
    area.innerHTML = `<div class="empty-state"><p style="color:var(--grade-e);">Error loading Board Data: ${error.message}</p></div>`;
  }
}
