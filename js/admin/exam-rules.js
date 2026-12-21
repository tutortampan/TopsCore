/**
 * TopsCore LMS — Exam & Exam Regulations Workstation (Domain A — Admin)
 * Authoritative Master Guide & Operational Execution Engine for Examination Points, Exam Basis & Evaluation Protocols
 * Standardized 100% Datagrid Layout conforming to Single Perimeter Ownership and Direct Ceiling Docking.
 * Route: admin.html#exam-rules or admin.html#exam-rules
 */

import { showToast, escHtml, downloadBlob } from '../app.js?v=20261106_v160';
import { getSvgIcon } from '../svg-icons.js?v=20261114_v487';
import { adminFetchAll, fetchAllStudentAttempts } from '../api.js?v=20261125_v688';
import { getSupabase } from '../supabase.js?v=20261106_v160';
import { resolveDynamicTier } from '../grading.js?v=20261202_v703';
import {
  EXAM_RULES_SCHEMA
} from './exam-rules-engine.js';

// Active UI State
let _activePhaseTab = 'MASTER_QUOTAS'; // 'MASTER_QUOTAS' | 'FORMULAS' | 'EVALUATIONS_RUBRICS' | 'SIMULATOR'
let _searchFilter = '';

// Top Panel Tabs
const PHASE_TABS = [
  { id: 'MASTER_QUOTAS', label: 'Master Quotas & Points', icon: 'grid', count: 18 },
  { id: 'FORMULAS', label: 'Scoring Formulas', icon: 'award', count: 8 },
  { id: 'EVALUATIONS_RUBRICS', label: 'Evaluations & Rubrics', icon: 'book', count: 17 },
  { id: 'SIMULATOR', label: 'CEC Grade Calculator', icon: 'play', count: 'CEC' }
];

// Flat Exam Items for Master Quota Datagrid
export const EXAM_RULES_MASTER_DATA = [
  // ── 0. DIAGNOSTIC PHASE: PLACEMENT TEST ──
  {
    phaseKey: 'DIAGNOSTIC',
    phaseName: 'Placement Test (Diagnostic)',
    levelLabel: 'Pre-Camp',
    badgeColor: 'var(--primary-tactical)', // Tactical Cyan
    component: 'Speaking Baseline (10 Prompts)',
    timing: 'Camp Admission (Day 1)',
    frequency: '1 Session (1-on-1)',
    targetMetric: '0 – 25 Score',
    evaluator: 'Diagnostic Examiner',
    protocol: '10 Interview Questions: 4 Introduction, 2 Hobbies, 1 Favorites, 2 Ambition, 1 Family Activity.',
    dataPoints: 1,
    weightCategory: 'Diagnostic Indicator'
  },
  {
    phaseKey: 'DIAGNOSTIC',
    phaseName: 'Placement Test (Diagnostic)',
    levelLabel: 'Pre-Camp',
    badgeColor: 'var(--primary-tactical)',
    component: 'Vocabulary Baseline',
    timing: 'Camp Admission (Day 1)',
    frequency: '1 Session',
    targetMetric: 'Target: 30 Words',
    evaluator: 'Diagnostic Examiner',
    protocol: 'Initial vocabulary inventory check verifying active foundational English words upon admission.',
    dataPoints: 1,
    weightCategory: 'Diagnostic Indicator'
  },
  {
    phaseKey: 'DIAGNOSTIC',
    phaseName: 'Placement Test (Diagnostic)',
    levelLabel: 'Pre-Camp',
    badgeColor: 'var(--primary-tactical)',
    component: 'Grammar Baseline',
    timing: 'Camp Admission (Day 1)',
    frequency: '1 Session',
    targetMetric: 'Target: 25 Points',
    evaluator: 'Diagnostic Examiner',
    protocol: 'Baseline sentence structure and core grammatical patterns diagnostic test.',
    dataPoints: 1,
    weightCategory: 'Diagnostic Indicator'
  },

  // ── 1. 1ST STEP (MONTH 1 / LEVEL 1) ──
  {
    phaseKey: 'STEP_1',
    phaseName: '1st Step (Month 1 / Level 1)',
    levelLabel: '1st Level',
    badgeColor: 'var(--grade-b)', // Electric Lime
    component: 'Daily Attendance',
    timing: 'Mon–Fri (2 Sessions/Day)',
    frequency: '40 Sessions (4 Wks × 10)',
    targetMetric: '100% Present / Quota',
    evaluator: 'Class Tutor',
    protocol: 'Daily morning and evening check-ins (10 sessions/week, 40 total monthly). Basis for attendance discipline.',
    dataPoints: 40,
    weightCategory: 'Discipline / Attendance'
  },
  {
    phaseKey: 'STEP_1',
    phaseName: '1st Step (Month 1 / Level 1)',
    levelLabel: '1st Level',
    badgeColor: 'var(--grade-b)',
    component: 'Vocabulary Mastery (EX-1–EX-4)',
    timing: 'Weekly (EX-1, EX-2, EX-3, EX-4)',
    frequency: '4 Exams',
    targetMetric: 'EX-1: 60/90 | EX-2: 120/210 | EX-3: 180/300 | EX-4: 240/450 Words',
    evaluator: 'Vocabulary Tutor',
    protocol: 'Cumulative word deposit. Words real-tested with tutor. Scores below minimum (<60 EX-1) trigger red highlight.',
    dataPoints: 4,
    weightCategory: 'Academic Mastery'
  },
  {
    phaseKey: 'STEP_1',
    phaseName: '1st Step (Month 1 / Level 1)',
    levelLabel: '1st Level',
    badgeColor: 'var(--grade-b)',
    component: 'Grammar Mastery (EX-1–EX-2)',
    timing: 'Exam 1 & Exam 2',
    frequency: '2 Exams',
    targetMetric: 'EX-1: 8/15 Pts | EX-2: 12/20 Pts',
    evaluator: 'Grammar Tutor',
    protocol: 'Foundational grammar tests evaluating basic sentence patterns and affirmative/negative structures.',
    dataPoints: 2,
    weightCategory: 'Academic Mastery'
  },
  {
    phaseKey: 'STEP_1',
    phaseName: '1st Step (Month 1 / Level 1)',
    levelLabel: '1st Level',
    badgeColor: 'var(--grade-b)',
    component: 'Basic English Test (EX-1–EX-2)',
    timing: 'Exam 1 & Exam 2',
    frequency: '2 Exams',
    targetMetric: 'Scale: 60 – 100 Pts (Non-Gating)',
    evaluator: 'Basic English Tutor',
    protocol: 'Written and oral comprehension examination evaluating elementary English proficiency. Recorded for diagnostic tracking; excluded from Step Average (AVG), Certificate Composite Grade, and CEC Step Promotion requirements.',
    dataPoints: 2,
    weightCategory: 'Non-Gating / Diagnostic'
  },
  {
    phaseKey: 'STEP_1',
    phaseName: '1st Step (Month 1 / Level 1)',
    levelLabel: '1st Level',
    badgeColor: 'var(--grade-b)',
    component: 'Speaking / Telling Story (EX-1–EX-4)',
    timing: 'Weekly (EX-1, EX-2, EX-3, EX-4)',
    frequency: '4 Exams (Inc. Practice)',
    targetMetric: 'Target 10/25 Pts | Rubric 1–5',
    evaluator: 'Storytelling Tutor',
    protocol: 'Student presents story in front of class. Evaluated against authoritative 1–5 criteria rubric.',
    dataPoints: 4,
    weightCategory: 'Practical Performance'
  },

  // ── 2. 2ND STEP (MONTH 2 / LEVEL 2) ──
  {
    phaseKey: 'STEP_2',
    phaseName: '2nd Step (Month 2 / Level 2)',
    levelLabel: '2nd Level',
    badgeColor: 'var(--grade-d)', // Dark Orange
    component: 'Daily Attendance',
    timing: 'Mon–Fri (2 Sessions/Day)',
    frequency: '40 Sessions (4 Wks × 10)',
    targetMetric: '100% Present / Quota',
    evaluator: 'Class Tutor',
    protocol: 'Daily morning and evening check-ins (10 sessions/week, 40 total monthly).',
    dataPoints: 40,
    weightCategory: 'Discipline / Attendance'
  },
  {
    phaseKey: 'STEP_2',
    phaseName: '2nd Step (Month 2 / Level 2)',
    levelLabel: '2nd Level',
    badgeColor: 'var(--grade-d)',
    component: 'Vocabulary Mastery (Intermediate)',
    timing: 'Weekly (EX-1, EX-2, EX-3, EX-4)',
    frequency: '4 Exams',
    targetMetric: 'EX-1: 75/120 | EX-2: 155/280 | EX-3: 235/440 | EX-4: 315/600 Words',
    evaluator: 'Vocabulary Tutor',
    protocol: 'Escalated intermediate cumulative targets. Repeater students tracked in isolated monitoring section.',
    dataPoints: 4,
    weightCategory: 'Academic Mastery'
  },
  {
    phaseKey: 'STEP_2',
    phaseName: '2nd Step (Month 2 / Level 2)',
    levelLabel: '2nd Level',
    badgeColor: 'var(--grade-d)',
    component: 'Advanced Grammar Mastery (EX-1–EX-2)',
    timing: 'Exam 1 & Exam 2',
    frequency: '2 Exams',
    targetMetric: 'EX-1: 10/30 Pts | EX-2: 17/30 Pts',
    evaluator: 'Grammar Tutor',
    protocol: 'Intermediate grammar tests covering complex tenses, modal verbs, and conjunctions.',
    dataPoints: 2,
    weightCategory: 'Academic Mastery'
  },
  {
    phaseKey: 'STEP_2',
    phaseName: '2nd Step (Month 2 / Level 2)',
    levelLabel: '2nd Level',
    badgeColor: 'var(--grade-d)',
    component: 'GFS (Grammar for Speaking)',
    timing: 'Exam 1 & Exam 2',
    frequency: '2 Exams',
    targetMetric: 'Target: 12/20 Pts (Non-Gating)',
    evaluator: 'GFS Tutor',
    protocol: 'Measures live real-time grammatical accuracy applied directly within conversational speech. Recorded for tracking; excluded from Step Average (AVG), Certificate Composite Grade, and CEC Step Promotion requirements.',
    dataPoints: 2,
    weightCategory: 'Non-Gating / Applied Practical'
  },
  {
    phaseKey: 'STEP_2',
    phaseName: '2nd Step (Month 2 / Level 2)',
    levelLabel: '2nd Level',
    badgeColor: 'var(--grade-d)',
    component: 'Speaking / Telling Story (EX-1–EX-3)',
    timing: 'EX-1, EX-2, EX-3',
    frequency: '3 Exams',
    targetMetric: 'Target 12/25 Pts | Rubric 1–5',
    evaluator: 'Storytelling Tutor',
    protocol: 'Narrative presentation focusing on structured sentence integration and conversational fluency.',
    dataPoints: 3,
    weightCategory: 'Practical Performance'
  },

  // ── 3. 3RD STEP (MONTH 3 / LEVEL 3) ──
  {
    phaseKey: 'STEP_3',
    phaseName: '3rd Step (Month 3 / Level 3)',
    levelLabel: '3rd Level',
    badgeColor: 'var(--grade-star)', // Violet / Star
    component: 'Daily Attendance',
    timing: 'Mon–Fri (2 Sessions/Day)',
    frequency: '40 Sessions (4 Wks × 10)',
    targetMetric: '100% Present / Quota',
    evaluator: 'Class Tutor',
    protocol: 'Daily morning and evening check-ins (10 sessions/week, 40 total monthly).',
    dataPoints: 40,
    weightCategory: 'Discipline / Attendance'
  },
  {
    phaseKey: 'STEP_3',
    phaseName: '3rd Step (Month 3 / Level 3)',
    levelLabel: '3rd Level',
    badgeColor: 'var(--grade-star)',
    component: 'Vocabulary Mastery (Advanced)',
    timing: 'Weekly (EX-1, EX-2, EX-3, EX-4)',
    frequency: '4 Exams',
    targetMetric: 'EX-1: 90/150 | EX-2: 215/400 | EX-3: 340/650 | EX-4: 415/800 Words',
    evaluator: 'Vocabulary Tutor',
    protocol: 'Highest cumulative target volume in the camp program. Rigorous verification before graduation.',
    dataPoints: 4,
    weightCategory: 'Academic Mastery'
  },
  {
    phaseKey: 'STEP_3',
    phaseName: '3rd Step (Month 3 / Level 3)',
    levelLabel: '3rd Level',
    badgeColor: 'var(--grade-star)',
    component: 'Complex Grammar Mastery (EX-1–EX-2)',
    timing: 'Exam 1 & Exam 2',
    frequency: '2 Exams',
    targetMetric: 'EX-1: 8/15 Pts | EX-2: 8/15 Pts',
    evaluator: 'Grammar Tutor',
    protocol: 'Advanced syntactic structures, passive clauses, conditionals, and academic discourse grammar.',
    dataPoints: 2,
    weightCategory: 'Academic Mastery'
  },
  {
    phaseKey: 'STEP_3',
    phaseName: '3rd Step (Month 3 / Level 3)',
    levelLabel: '3rd Level',
    badgeColor: 'var(--grade-star)',
    component: 'Pronunciation Mastery (EX-1–EX-2)',
    timing: 'Week 1 & Week 2',
    frequency: '2 Exams',
    targetMetric: 'Target: 10/25 Pts (Phonetic Accuracy)',
    evaluator: 'Pronunciation Tutor',
    protocol: 'Focuses specifically on phonetic clarity, vowel/consonant accuracy, intonation, and syllable stress.',
    dataPoints: 2,
    weightCategory: 'Phonetic Practical'
  },
  {
    phaseKey: 'STEP_3',
    phaseName: '3rd Step (Month 3 / Level 3)',
    levelLabel: '3rd Level',
    badgeColor: 'var(--grade-star)',
    component: 'Speaking Practice (EX-1–EX-3)',
    timing: 'Week 1, Week 2, Week 3',
    frequency: '3 Exams',
    targetMetric: 'Target: 15/25 Pts (Topic Mastery)',
    evaluator: 'Speaking Tutor',
    protocol: 'Evaluates fluency, spontaneity, and topical command as definitive qualification for Final Examination.',
    dataPoints: 3,
    weightCategory: 'Practical Performance'
  },

  // ── 4. FINAL EVALUATIONS: 2 DISTINCT EXAMINATIONS ──
  {
    phaseKey: 'FINAL_EXAM',
    phaseName: 'Final Evaluations (Graduation)',
    levelLabel: 'Level X / Graduation',
    badgeColor: 'var(--quad-a)', // Electric Pink (Domain A)
    component: '1. Final Exam — Main Examiner Panel',
    timing: 'End of Level 3 (Graduation Week)',
    frequency: '1 Board Session (4 Params)',
    targetMetric: 'Max 100 Pts (4 × 25 Pts)',
    evaluator: 'Main Examiner (Mr. Sigit / Ms. Yesy)',
    protocol: 'Theoretical & structural examination: 1. Fluency (25), 2. Pronunciation (25), 3. Idea/Content (25), 4. Grammar (25).',
    dataPoints: 4,
    weightCategory: 'Summative Final Exam'
  },
  {
    phaseKey: 'FINAL_EXAM',
    phaseName: 'Final Evaluations (Graduation)',
    levelLabel: 'Level X / Graduation',
    badgeColor: 'var(--quad-a)',
    component: '2. Final Practice — Speaking Tutor Panel',
    timing: 'End of Level 3 (Graduation Week)',
    frequency: '1 Board Session (4 Params)',
    targetMetric: 'Max 100 Pts (4 × 25 Pts)',
    evaluator: 'Speaking Tutor (Mr. Adam)',
    protocol: 'Applied speaking performance: 1. Fluency & Coherence (25), 2. Grammar (25), 3. Vocabulary (25), 4. Pronunciation (25).',
    dataPoints: 4,
    weightCategory: 'Summative Final Practice'
  }
];

/**
 * Main Entry Point: renderExamRules(area, initialTab)
 */
export async function renderExamRules(area, initialTab = null) {
  if (!area) return;

  if (initialTab) {
    _activePhaseTab = initialTab;
  }

  // Window bridge for tab switching
  window.switchExamRulesPhase = (tabId) => {
    _activePhaseTab = tabId;
    renderCurrentView(area);
  };

  window.handleExamRulesSearch = (val) => {
    _searchFilter = (val || '').toLowerCase().trim();
    renderCurrentView(area);
  };

  window.exportExamRulesMarkdown = () => {
    exportToMarkdown();
  };

  window.exportExamRulesCSV = () => {
    exportToCSV();
  };

  window.runLiveSimulatorCalculation = () => {
    executeSimulator();
  };

  renderCurrentView(area);
}

/**
 * Renders the view based on current tab state
 */
function renderCurrentView(area) {
  // 1. Sync Topbar Tabs via window.setTopbarTabs (skip if unified Curriculum Topbar owns the tabs)
  if (typeof window.setTopbarTabs === 'function' && typeof window.switchCurriculumTab !== 'function') {
    const tabsData = PHASE_TABS.map(t => ({
      id: t.id,
      label: t.label,
      icon: getSvgIcon(t.icon, 14),
      val: t.count,
      valColor: t.id === 'EVALUATIONS_RUBRICS' ? 'var(--quad-a)' : (t.id === 'SIMULATOR' ? 'var(--primary-tactical)' : (t.id === 'FORMULAS' ? 'var(--grade-b)' : 'var(--grade-star)'))
    }));
    window.setTopbarTabs(tabsData, _activePhaseTab, 'window.switchExamRulesPhase');
  }

  // 2. Render appropriate sub-view HTML
  let contentHtml = '';

  switch (_activePhaseTab) {
    case 'FORMULAS':
      contentHtml = renderFormulasViewHtml();
      break;
    case 'EVALUATIONS_RUBRICS':
      contentHtml = renderEvaluationsRubricsViewHtml();
      break;
    case 'SIMULATOR':
      contentHtml = renderSimulatorViewHtml();
      break;
    case 'MASTER_QUOTAS':
    default: {
      let filtered = EXAM_RULES_MASTER_DATA;
      if (_searchFilter) {
        filtered = filtered.filter(d =>
          d.phaseName.toLowerCase().includes(_searchFilter) ||
          d.component.toLowerCase().includes(_searchFilter) ||
          d.evaluator.toLowerCase().includes(_searchFilter) ||
          d.protocol.toLowerCase().includes(_searchFilter) ||
          d.targetMetric.toLowerCase().includes(_searchFilter)
        );
      }
      contentHtml = renderMasterQuotasViewHtml(filtered);
      break;
    }
  }

  area.innerHTML = `
    <div class="exam-rules-workstation-container" style="display:flex; flex-direction:column; height:100%; width:100%; overflow:hidden; box-sizing:border-box;">
      ${contentHtml}
    </div>
  `;

  if (_activePhaseTab === 'SIMULATOR') {
    executeSimulator(true);
    initGradeCalculatorStudentPicker();
  }

  // 3. Render Docked Sub Panel (Lower Panel 40px)
  renderSubPanel();
}

/**
 * Tab 1: Master Quotas & Points Table
 */
function renderMasterQuotasViewHtml(items) {
  return `
    <style>
      .exam-rules-table { table-layout: auto !important; width: max-content !important; min-width: 100% !important; border-collapse: collapse !important; font-size: 12px !important; }
      .exam-rules-table th:not(:last-child),
      .exam-rules-table td:not(:last-child) { border-right: 1px solid var(--admin-border-subtle, var(--fm-border-subtle, rgba(255, 255, 255, 0.12))) !important; }
      .exam-rules-table th,
      .exam-rules-table td { white-space: nowrap !important; width: auto !important; max-width: none !important; }
    </style>
    <div class="table-wrap" style="flex:1 1 0; min-height:0; overflow:auto; width:100%;">
      <table class="data-table exam-rules-table">
        <thead class="datagrid-thead has-super-headers">
          <tr class="datagrid-super-header-row">
            <th colspan="2" class="super-hdr super-hdr-divider" style="text-align:center; color:#38bdf8;">EXAM IDENTITY</th>
            <th colspan="2" class="super-hdr super-hdr-divider" style="text-align:center; color:var(--admin-text-main, #f8fafc);">SCHEDULE &amp; TARGET</th>
            <th colspan="2" class="super-hdr" style="text-align:center; color:#a5b4fc;">EVALUATION GOVERNANCE</th>
          </tr>
          <tr class="datagrid-sub-header-row">
            <th style="text-align:left; font-weight:var(--fw-strong);">PHASE / LEVEL</th>
            <th class="super-hdr-divider" style="text-align:left; font-weight:var(--fw-strong);">EXAM COMPONENT</th>
            <th style="text-align:center; font-weight:var(--fw-strong);">TIMING &amp; FREQUENCY</th>
            <th class="super-hdr-divider" style="text-align:left; font-weight:var(--fw-strong);">TARGET METRIC / BENCHMARK</th>
            <th style="text-align:left; font-weight:var(--fw-strong);">EVALUATOR / PANEL</th>
            <th style="text-align:left; font-weight:var(--fw-strong);">EVALUATION PROTOCOL &amp; RULES</th>
          </tr>
        </thead>
        <tbody>
          ${items.length === 0 ? `
            <tr>
              <td colspan="6" style="text-align:center; padding:30px; color:var(--admin-text-muted); font-weight:var(--fw-strong);">
                No exam rules found matching your filter.
              </td>
            </tr>
          ` : items.map((row) => `
            <tr>
              <td>
                <span style="color:${row.badgeColor}; font-size:12px; font-weight:var(--fw-strong);">${escHtml(row.levelLabel)}</span>
                <span style="font-size:12px; color:var(--admin-text-muted); font-weight:var(--fw-strong); margin-left:6px;">· ${escHtml(row.weightCategory)}</span>
              </td>
              <td class="super-hdr-divider">
                <span style="font-weight:var(--fw-strong); color:var(--admin-text-main); font-size:12px;">${escHtml(row.component)}</span>
                <span style="font-size:12px; color:var(--primary-tactical); font-weight:var(--fw-strong); margin-left:6px;">(${row.dataPoints} pt${row.dataPoints > 1 ? 's' : ''})</span>
              </td>
              <td style="text-align:center;">
                <span style="color:var(--admin-text-main); font-weight:var(--fw-strong); font-size:12px;">${escHtml(row.timing)}</span>
                <span style="color:var(--admin-text-muted); font-size:12px; margin-left:4px;">(${escHtml(row.frequency)})</span>
              </td>
              <td class="super-hdr-divider">
                <span style="color:var(--grade-d); font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;">
                  ${escHtml(row.targetMetric)}
                </span>
              </td>
              <td style="color:var(--admin-text-main); font-weight:var(--fw-strong); font-size:12px;">
                ${escHtml(row.evaluator)}
              </td>
              <td style="color:var(--admin-text-muted); font-size:12px;">
                ${escHtml(row.protocol)}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Interactive Subject Formula Simulator Schemas (SSOT aligned with academic-gradebook.js)
 * Row 1 (3 cols): Vocabulary Mastery, Grammar & Structure, Speaking
 * Row 2 (3 cols): Basic English, GFS, Pronunciation
 * Row 3 (2 cols): Telling Story, Final Evaluations
 */
const INTERACTIVE_SUBJECT_TABLES = [
  {
    id: 'vocabulary',
    title: '1. Vocabulary Mastery',
    badge: 'Steps 1–3 · PT + 4 Periodic Exams',
    accentColor: 'var(--quad-c)',
    formulaDesc: 'Exam % = min(100, (Words / Max) × 100) | Step AVG = Avg(EX-1..EX-4) | Class = Avg(Steps)',
    cols: [
      { key: 'pt', label: 'PT', isDiagnostic: true },
      { key: 'w1', label: 'EX-1' },
      { key: 'w2', label: 'EX-2' },
      { key: 'w3', label: 'EX-3' },
      { key: 'w4', label: 'EX-4' }
    ],
    rows: [
      { rowId: 's1', stepLabel: 'L1', stepColor: 'var(--grade-e)', cells: { pt: { min: null, max: 30 }, w1: { min: 60, max: 90 }, w2: { min: 120, max: 210 }, w3: { min: 180, max: 300 }, w4: { min: 240, max: 450 } } },
      { rowId: 's2', stepLabel: 'L2', stepColor: 'var(--grade-c)', cells: { pt: { min: null, max: 50 }, w1: { min: 75, max: 120 }, w2: { min: 155, max: 280 }, w3: { min: 235, max: 440 }, w4: { min: 315, max: 600 } } },
      { rowId: 's3', stepLabel: 'L3', stepColor: 'var(--grade-a)', cells: { pt: { min: null, max: 50 }, w1: { min: 90, max: 150 }, w2: { min: 215, max: 400 }, w3: { min: 340, max: 650 }, w4: { min: 415, max: 800 } } }
    ]
  },
  {
    id: 'grammar',
    title: '2. Grammar & Structure',
    badge: 'Steps 1–3 · PT + 2 Exams',
    accentColor: '#38bdf8',
    formulaDesc: 'Test% = Score/Max×100 | Step = Avg(E1,E2)',
    cols: [
      { key: 'pt', label: 'PT', isDiagnostic: true },
      { key: 'u1', label: 'EX-1' },
      { key: 'u2', label: 'EX-2' }
    ],
    rows: [
      { rowId: 's1', stepLabel: 'L1', stepColor: 'var(--grade-e)', cells: { pt: { min: null, max: 25 }, u1: { min: 8, max: 15 }, u2: { min: 12, max: 20 } } },
      { rowId: 's2', stepLabel: 'L2', stepColor: 'var(--grade-c)', cells: { pt: { min: 10, max: 30 }, u1: { min: 17, max: 30 }, u2: { min: 17, max: 30 } } },
      { rowId: 's3', stepLabel: 'L3', stepColor: 'var(--grade-a)', cells: { pt: { min: null, max: 15 }, u1: { min: 8, max: 15 }, u2: { min: 8, max: 15 } } }
    ]
  },
  {
    id: 'speaking',
    title: '3. Speaking',
    badge: 'Steps 1–3 · PT + Max 25',
    accentColor: 'var(--quad-b)',
    formulaDesc: 'Exam% = (Score/25)×100 | Step = Avg(Exams) | Avg(Steps)',
    cols: [
      { key: 'pt', label: 'PT', isDiagnostic: true },
      { key: 'u1', label: 'EX-1' },
      { key: 'u2', label: 'EX-2' },
      { key: 'u3', label: 'EX-3' }
    ],
    rows: [
      { rowId: 's1', stepLabel: 'L1', stepColor: 'var(--grade-e)', cells: { pt: { min: 5, max: 25 }, u1: { min: 10, max: 25 }, u2: { min: 10, max: 25 }, u3: { min: 5, max: 25 } } },
      { rowId: 's2', stepLabel: 'L2', stepColor: 'var(--grade-c)', cells: { pt: { min: 5, max: 25 }, u1: { min: 12, max: 25 }, u2: { min: 12, max: 25 }, u3: null } },
      { rowId: 's3', stepLabel: 'L3', stepColor: 'var(--grade-a)', cells: { pt: { min: 5, max: 25 }, u1: { min: 15, max: 25 }, u2: { min: 15, max: 25 }, u3: { min: 15, max: 25 } } }
    ]
  },
  {
    id: 'storytelling',
    title: '7. Telling Story (Rubric 1–5)',
    badge: 'Weekly · 4 Exams',
    accentColor: 'var(--quad-b)',
    formulaDesc: 'AVG % = (Avg(EX-1..EX-4) / 5) × 100 | Min 3 / Max 5 per session',
    cols: [
      { key: 'w1', label: 'EX-1' },
      { key: 'w2', label: 'EX-2' },
      { key: 'w3', label: 'EX-3' },
      { key: 'w4', label: 'EX-4' }
    ],
    rows: [
      { rowId: 's1', stepLabel: 'Weekly (1–5)', stepColor: 'var(--grade-d)', cells: { w1: { min: 3, max: 5 }, w2: { min: 3, max: 5 }, w3: { min: 3, max: 5 }, w4: { min: 3, max: 5 } } }
    ]
  },
  {
    id: 'final_eval',
    title: '8. Final Evaluations (Graduation)',
    badge: '2 Panels · Max 100 Pts',
    accentColor: 'var(--quad-a)',
    formulaDesc: 'Total % = Sum of 4 Parameters (1–25 each) = Max 100 Pts',
    cols: [
      { key: 'p1', label: 'Fluency' },
      { key: 'p2', label: 'Pronun.' },
      { key: 'p3', label: 'Idea/Gram' },
      { key: 'p4', label: 'Gram/Comp' }
    ],
    rows: [
      { rowId: 'main', stepLabel: 'Main Exam', stepColor: 'var(--quad-a)', cells: { p1: { min: 15, max: 25 }, p2: { min: 15, max: 25 }, p3: { min: 15, max: 25 }, p4: { min: 15, max: 25 } } },
      { rowId: 'tutor', stepLabel: 'Spk Tutor', stepColor: 'var(--primary-tactical)', cells: { p1: { min: 15, max: 25 }, p2: { min: 15, max: 25 }, p3: { min: 15, max: 25 }, p4: { min: 15, max: 25 } } }
    ]
  },
  {
    id: 'basic',
    title: '4. Basic English',
    badge: '1st Step · Non-Gating',
    accentColor: 'var(--grade-b)',
    formulaDesc: 'AVG % = (EX-1% + EX-2%) / 2 | Non-Gating (Excluded from Step AVG & Step Promotion)',
    cols: [
      { key: 'u1', label: 'EX-1: Tell Me' },
      { key: 'u2', label: 'EX-2: 100 Qs' }
    ],
    rows: [
      { rowId: 's1', stepLabel: '1st Step', stepColor: 'var(--grade-e)', cells: { u1: { min: 60, max: 100 }, u2: { min: 60, max: 100 } } }
    ]
  },
  {
    id: 'gfs',
    title: '5. GFS (Grammar for Speaking)',
    badge: '2nd Step · Non-Gating',
    accentColor: 'var(--grade-c)',
    formulaDesc: 'Exam % = (Score / 20) × 100 | Non-Gating (Excluded from Step AVG & Step Promotion)',
    cols: [
      { key: 'u1', label: 'EX-1' },
      { key: 'u2', label: 'EX-2' }
    ],
    rows: [
      { rowId: 's2', stepLabel: '2nd Step', stepColor: 'var(--grade-c)', cells: { u1: { min: 12, max: 20 }, u2: { min: 12, max: 20 } } }
    ]
  },
  {
    id: 'pronunciation',
    title: '6. Pronunciation',
    badge: '3rd Step · 2 Exams',
    accentColor: 'var(--grade-a)',
    formulaDesc: 'Exam % = (Score / 25) × 100 | AVG = (EX-1% + EX-2%) / 2',
    cols: [
      { key: 'u1', label: 'EX-1' },
      { key: 'u2', label: 'EX-2' }
    ],
    rows: [
      { rowId: 's3', stepLabel: '3rd Step', stepColor: 'var(--grade-a)', cells: { u1: { min: 10, max: 25 }, u2: { min: 10, max: 25 } } }
    ]
  }
];

function getPredicateStyle(pct, passThreshold = 60) {
  if (pct == null || isNaN(pct)) return { grade: '—', predicate: '—', color: 'var(--admin-text-muted)', status: '—' };
  const tier = resolveDynamicTier(Number(pct), passThreshold, 100);
  const grd = tier.grade === '★' ? 'A' : tier.grade;
  return {
    grade: grd,
    predicate: tier.predicate,
    color: tier.color,
    status: tier.isPassing ? 'PASS' : 'FAIL',
    statusColor: tier.isPassing ? 'var(--grade-a)' : 'var(--grade-e)'
  };
}

/**
 * Live recalculation handler for any interactive subject formula table
 */
window.recalcFormulaTable = (tableId) => {
  const schema = INTERACTIVE_SUBJECT_TABLES.find(t => t.id === tableId);
  if (!schema) return;

  const stepScores = [];
  const stepMinPcts = [];
  const traceParts = [];

  schema.rows.forEach(row => {
    const pcts = [];
    const minPcts = [];
    const exprParts = [];

    schema.cols.forEach(col => {
      const cfg = row.cells[col.key];
      if (!cfg) return;
      if (!col.isDiagnostic && cfg.min != null && cfg.max > 0) {
        minPcts.push((cfg.min / cfg.max) * 100);
      }
      const inp = document.getElementById(`fsim-${tableId}-${row.rowId}-${col.key}`);
      const rawVal = inp ? inp.value.trim() : '';
      if (rawVal !== '' && !isNaN(Number(rawVal))) {
        const num = Number(rawVal);
        if (col.isDiagnostic) {
          inp.style.color = (cfg.min != null && num < cfg.min) ? 'var(--grade-e)' : (num >= cfg.max ? 'var(--grade-a)' : 'var(--primary-tactical)');
          return;
        }
        const pct = Math.min(100, Math.max(0, (num / cfg.max) * 100));
        pcts.push(pct);
        exprParts.push(`${num}/${cfg.max} (${pct.toFixed(0)}%)`);
        inp.style.color = (cfg.min != null && num < cfg.min) ? 'var(--grade-e)' : (num >= cfg.max ? 'var(--grade-a)' : 'var(--primary-tactical)');
      } else if (inp) {
        inp.style.color = 'var(--admin-text-main)';
      }
    });

    const rowPassThreshold = minPcts.length > 0
      ? Math.round(minPcts.reduce((a, b) => a + b, 0) / minPcts.length)
      : 60;

    const avgEl = document.getElementById(`fsim-res-${tableId}-${row.rowId}-avg`);
    const grdEl = document.getElementById(`fsim-res-${tableId}-${row.rowId}-grd`);
    const stsEl = document.getElementById(`fsim-res-${tableId}-${row.rowId}-sts`);

    if (pcts.length > 0) {
      const avg = pcts.reduce((a, b) => a + b, 0) / pcts.length;
      const st = getPredicateStyle(avg, rowPassThreshold);
      stepScores.push(avg);
      stepMinPcts.push(rowPassThreshold);
      traceParts.push(`${row.stepLabel}: (${exprParts.join(' + ')}) / ${pcts.length} = ${avg.toFixed(2)}% [Min ${rowPassThreshold}%]`);

      if (avgEl) { avgEl.textContent = `${avg.toFixed(1)}%`; avgEl.style.color = st.color; }
      if (grdEl) { grdEl.textContent = st.grade; grdEl.style.color = st.color; }
      if (stsEl) { stsEl.textContent = st.status; stsEl.style.color = st.statusColor; }
    } else {
      if (avgEl) { avgEl.textContent = '—'; avgEl.style.color = 'var(--admin-text-muted)'; }
      if (grdEl) { grdEl.textContent = '—'; grdEl.style.color = 'var(--admin-text-muted)'; }
      if (stsEl) { stsEl.textContent = '—'; stsEl.style.color = 'var(--admin-text-muted)'; }
    }
  });

  const traceEl = document.getElementById(`fsim-trace-${tableId}`);
  if (traceEl) {
    if (stepScores.length === 0) {
      traceEl.innerHTML = `<span style="color:var(--admin-text-muted);">Formula:</span> <span style="color:var(--primary-tactical, #38bdf8);">${escHtml(schema.formulaDesc)}</span>`;
    } else {
      const compAvg = stepScores.reduce((a, b) => a + b, 0) / stepScores.length;
      const compPass = stepMinPcts.length > 0 ? Math.round(stepMinPcts.reduce((a, b) => a + b, 0) / stepMinPcts.length) : 60;
      const st = getPredicateStyle(compAvg, compPass);
      const compSuffix = schema.rows.length > 1 && stepScores.length > 1
        ? ` &nbsp;|&nbsp; <strong style="color:${st.color};">Composite (${stepScores.length} Steps): ${compAvg.toFixed(2)}% [Min ${compPass}%] (${st.grade} · ${st.predicate})</strong>`
        : ` &nbsp;→&nbsp; <strong style="color:${st.color};">${st.grade} · ${st.predicate} (${st.status})</strong>`;
      traceEl.innerHTML = `<span style="color:var(--admin-text-main);">${traceParts.join(' &nbsp;·&nbsp; ')}</span>${compSuffix}`;
    }
  }
};

/**
 * Renders an interactive spreadsheet-style table card for a single subject
 * Clean, understated tactical styling (color reserved for live calculated results)
 */
function renderInteractiveSubjectCard(schema) {
  const cellPad = 'padding:3px 2px !important;';
  return `
    <div class="card" style="background:var(--admin-surface-card); border:1px solid var(--admin-border-subtle); border-radius:6px; overflow:hidden; flex-shrink:0; display:flex; flex-direction:column; height:100%;">
      <div style="display:flex; align-items:center; justify-content:space-between; padding:10px; background:var(--admin-surface-bg); border-bottom:1px solid var(--admin-border-subtle); gap:10px;">
        <span style="font-weight:var(--fw-strong); color:var(--admin-text-main); font-size:14px; text-transform:uppercase; letter-spacing:0.3px; white-space:nowrap;">${escHtml(schema.title)}</span>
        <span style="color:var(--admin-text-muted); font-size:12px; font-weight:var(--fw-strong); white-space:nowrap; flex-shrink:0;">${escHtml(schema.badge)}</span>
      </div>
      <div style="overflow:hidden; width:100%; flex:1;">
        <table class="data-table" style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead>
            <tr>
              <th rowspan="2" style="text-align:center; font-weight:var(--fw-strong); vertical-align:middle; border-right:1px solid var(--admin-border-subtle); white-space:nowrap; color:var(--admin-text-muted); ${cellPad}">LVL</th>
              ${schema.cols.map(c => `<th colspan="${c.isDiagnostic ? 2 : 3}" title="${c.isDiagnostic ? 'Pretest (Diagnostic only, not in AVG)' : ''}" style="text-align:center; font-weight:var(--fw-strong); border-right:1px solid var(--admin-border-subtle); border-bottom:1px solid var(--admin-border-subtle); color:${c.isDiagnostic ? 'var(--admin-text-muted)' : 'var(--admin-text-main)'}; white-space:nowrap; ${cellPad}">${escHtml(c.label)}</th>`).join('')}
              <th colspan="3" style="text-align:center; font-weight:var(--fw-strong); border-bottom:1px solid var(--admin-border-subtle); color:var(--admin-text-main); white-space:nowrap; ${cellPad}">RESULT</th>
            </tr>
            <tr>
              ${schema.cols.map(c => c.isDiagnostic ? `
                <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); ${cellPad}">PTS</th>
                <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); border-right:1px solid var(--admin-border-subtle); ${cellPad}">MAX</th>
              ` : `
                <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-main); ${cellPad}">PTS</th>
                <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); ${cellPad}">MIN</th>
                <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); border-right:1px solid var(--admin-border-subtle); ${cellPad}">MAX</th>
              `).join('')}
              <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); ${cellPad}">AVG</th>
              <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); ${cellPad}">GRD</th>
              <th style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); ${cellPad}">STS</th>
            </tr>
          </thead>
          <tbody>
            ${schema.rows.map(row => `
              <tr>
                <td style="text-align:center; font-weight:var(--fw-strong); color:var(--admin-text-main); border-right:1px solid var(--admin-border-subtle); white-space:nowrap; ${cellPad}">${escHtml(row.stepLabel)}</td>
                ${schema.cols.map(col => {
                  const cfg = row.cells[col.key];
                  if (!cfg) {
                    return col.isDiagnostic ? `
                      <td style="text-align:center; color:var(--admin-text-muted); ${cellPad}">—</td>
                      <td style="text-align:center; color:var(--admin-text-muted); border-right:1px solid var(--admin-border-subtle); ${cellPad}">—</td>
                    ` : `
                      <td style="text-align:center; color:var(--admin-text-muted); ${cellPad}">—</td>
                      <td style="text-align:center; color:var(--admin-text-muted); ${cellPad}">—</td>
                      <td style="text-align:center; color:var(--admin-text-muted); border-right:1px solid var(--admin-border-subtle); ${cellPad}">—</td>
                    `;
                  }
                  const inputHtml = `
                    <td style="text-align:center; padding:0 !important;">
                      <input
                        type="number"
                        class="grade-manual-input"
                        id="fsim-${schema.id}-${row.rowId}-${col.key}"
                        min="0"
                        max="${cfg.max}"
                        placeholder="—"
                        oninput="window.recalcFormulaTable('${schema.id}')"
                        style="width:100%; height:100%; min-height:20px; text-align:center; background:transparent; border:none; border-radius:0; color:var(--admin-text-main); font-size:12px; font-weight:var(--fw-strong); font-family:'Inter',sans-serif; font-variant-numeric:tabular-nums; outline:none; padding:2px;"
                      />
                    </td>`;
                  if (col.isDiagnostic) {
                    return `${inputHtml}<td style="text-align:center; font-variant-numeric:tabular-nums; font-weight:var(--fw-strong); color:var(--admin-text-muted); border-right:1px solid var(--admin-border-subtle); ${cellPad}">${cfg.max}</td>`;
                  }
                  return `
                    ${inputHtml}
                    <td style="text-align:center; font-variant-numeric:tabular-nums; font-weight:var(--fw-strong); color:var(--admin-text-main); ${cellPad}">${cfg.min}</td>
                    <td style="text-align:center; font-variant-numeric:tabular-nums; font-weight:var(--fw-strong); color:var(--admin-text-muted); border-right:1px solid var(--admin-border-subtle); ${cellPad}">${cfg.max}</td>
                  `;
                }).join('')}
                <td id="fsim-res-${schema.id}-${row.rowId}-avg" style="text-align:center; font-variant-numeric:tabular-nums; font-weight:var(--fw-strong); color:var(--admin-text-muted); ${cellPad}">—</td>
                <td id="fsim-res-${schema.id}-${row.rowId}-grd" style="text-align:center; font-weight:var(--fw-strong); color:var(--admin-text-muted); ${cellPad}">—</td>
                <td id="fsim-res-${schema.id}-${row.rowId}-sts" style="text-align:center; font-weight:var(--fw-strong); font-size:12px; color:var(--admin-text-muted); ${cellPad}">—</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div id="fsim-trace-${schema.id}" title="${escHtml(schema.formulaDesc)}" style="padding:10px; background:var(--admin-surface-subtle); border-top:1px solid var(--admin-border-subtle); font-size:12px; font-variant-numeric:tabular-nums; margin-top:auto;">
        <span style="color:var(--admin-text-muted);">Formula: ${escHtml(schema.formulaDesc)}</span>
      </div>
    </div>
  `;
}

/**
 * Tab 2: Scoring Formulas (Interactive Per-Subject Calculation Tables — Zero Scroll 100vh Fit)
 * Row 1 (3 cols weighted): Vocabulary (1.55fr), Grammar (0.95fr), Speaking (1.25fr)
 * Row 2 (3 cols): Basic English, GFS, Pronunciation
 * Row 3 (2 cols): Telling Story, Final Evaluations
 */
function renderFormulasViewHtml() {
  const byId = (id) => INTERACTIVE_SUBJECT_TABLES.find(t => t.id === id);
  const row1 = ['vocabulary', 'grammar', 'speaking'].map(id => renderInteractiveSubjectCard(byId(id))).join('');
  const row2 = ['basic', 'gfs', 'pronunciation'].map(id => renderInteractiveSubjectCard(byId(id))).join('');
  const row3 = ['storytelling', 'final_eval'].map(id => renderInteractiveSubjectCard(byId(id))).join('');

  return `
    <div style="flex:1 1 0; min-height:0; overflow:hidden; box-sizing:border-box; display:flex; flex-direction:column; gap:10px;">
      <div style="display:grid; grid-template-columns:1.55fr 0.95fr 1.25fr; gap:10px; align-items:stretch;">
        ${row1}
      </div>
      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; align-items:stretch;">
        ${row2}
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; align-items:stretch;">
        ${row3}
      </div>
    </div>
  `;
}

/**
 * Tab 3: Evaluations & Rubrics (Unified Zero-Scroll View: Final Panels + Weekly Storytelling + 5-Axis Speaking Rubric)
 */
function renderEvaluationsRubricsViewHtml() {
  const p1 = EXAM_RULES_SCHEMA.FINAL_EVALUATION.panels.mainExaminer;
  const p2 = EXAM_RULES_SCHEMA.FINAL_EVALUATION.panels.speakingTutor;
  const weeks = EXAM_RULES_SCHEMA.RUBRICS.TELLING_STORY_WEEKLY;
  const axes = EXAM_RULES_SCHEMA.RUBRICS.SPEAKING_5_AXIS;

  const bandColorMap = [
    'var(--grade-e, #ff0000)',
    'var(--grade-d, #ff8c00)',
    'var(--grade-c, #ffff00)',
    'var(--grade-b, #95ff00)',
    'var(--grade-a, #00c000)'
  ];

  return `
    <div style="flex:1 1 0; min-height:0; height:100%; overflow:hidden; box-sizing:border-box; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">

      <!-- 1. Final Evaluations (2 Panels, 2x2 Compact Parameter Grid) -->
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; flex-shrink:0;">
        <!-- Panel 1 -->
        <div class="card" style="background:var(--admin-surface-card); border:1px solid rgba(255,45,135,0.4); border-radius:6px; padding:10px;">
          <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid var(--admin-border-subtle); padding-bottom:5px; margin-bottom:6px; gap:8px;">
            <div style="display:flex; align-items:baseline; gap:8px; flex-wrap:wrap;">
              <h3 style="margin:0; font-size:14px; font-weight:var(--fw-strong); color:var(--quad-a, #ff2d87); text-transform:uppercase;">${escHtml(p1.title)}</h3>
              <span style="font-size:12px; color:var(--admin-text-muted);">Lead: ${p1.leadExaminers.join(' / ')}</span>
            </div>
            <span class="badge" style="background:rgba(255,45,135,0.14); color:var(--quad-a, #ff2d87); border:1px solid var(--quad-a, #ff2d87); font-size:12px; font-weight:var(--fw-strong); padding:2px 8px; flex-shrink:0;">Max 100 Pts</span>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            ${p1.parameters.map((param, i) => `
              <div style="display:flex; align-items:center; justify-content:space-between; background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); padding:4px 8px; border-radius:4px; gap:6px;">
                <div style="display:flex; align-items:center; gap:5px;">
                  <span style="font-weight:var(--fw-strong); color:var(--quad-a, #ff2d87); font-size:12px; flex-shrink:0;">${i + 1}.</span>
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main);">${escHtml(param.label)}</span>
                </div>
                <span class="badge" style="background:var(--admin-surface-card); color:var(--admin-text-main); border:1px solid var(--admin-border-active); font-size:12px; font-weight:var(--fw-strong); padding:1px 6px; flex-shrink:0;">1–25</span>
              </div>
            `).join('')}
          </div>
          <p style="font-size:12px; color:var(--admin-text-muted); line-height:1.3; margin:6px 0 0 0;">
            <strong>Protocol:</strong> Double-blind evaluation. Main examiner tests spontaneous oral expression, structure, and lexical logic for graduation honors.
          </p>
        </div>

        <!-- Panel 2 -->
        <div class="card" style="background:var(--admin-surface-card); border:1px solid rgba(56,189,248,0.4); border-radius:6px; padding:10px;">
          <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid var(--admin-border-subtle); padding-bottom:5px; margin-bottom:6px; gap:8px;">
            <div style="display:flex; align-items:baseline; gap:8px; flex-wrap:wrap;">
              <h3 style="margin:0; font-size:14px; font-weight:var(--fw-strong); color:var(--primary-tactical, #38bdf8); text-transform:uppercase;">${escHtml(p2.title)}</h3>
              <span style="font-size:12px; color:var(--admin-text-muted);">Lead: ${p2.leadExaminers.join(' / ')}</span>
            </div>
            <span class="badge" style="background:rgba(56,189,248,0.14); color:var(--primary-tactical, #38bdf8); border:1px solid var(--primary-tactical, #38bdf8); font-size:12px; font-weight:var(--fw-strong); padding:2px 8px; flex-shrink:0;">Max 100 Pts</span>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            ${p2.parameters.map((param, i) => `
              <div style="display:flex; align-items:center; justify-content:space-between; background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); padding:4px 8px; border-radius:4px; gap:6px;">
                <div style="display:flex; align-items:center; gap:5px;">
                  <span style="font-weight:var(--fw-strong); color:var(--primary-tactical, #38bdf8); font-size:12px; flex-shrink:0;">${i + 1}.</span>
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main);">${escHtml(param.label)}</span>
                </div>
                <span class="badge" style="background:var(--admin-surface-card); color:var(--admin-text-main); border:1px solid var(--admin-border-active); font-size:12px; font-weight:var(--fw-strong); padding:1px 6px; flex-shrink:0;">1–25</span>
              </div>
            `).join('')}
          </div>
          <p style="font-size:12px; color:var(--admin-text-muted); line-height:1.3; margin:6px 0 0 0;">
            <strong>Protocol:</strong> Practical performance panel. Speaking tutor evaluates practical conversational fluidity and real-time prompt comprehension.
          </p>
        </div>
      </div>

      <!-- 2. Weekly Storytelling Rubrics (4 Columns Single Row) -->
      <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:10px; flex:1 1 0; min-height:0;">
        ${Object.keys(weeks).map(wKey => {
          const wObj = weeks[wKey];
          return `
            <div class="card" style="background:var(--admin-surface-card); border:1px solid var(--admin-border-active); border-radius:6px; padding:10px; display:flex; flex-direction:column; min-height:0;">
              <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; border-bottom:1px solid var(--admin-border-subtle); padding-bottom:4px; gap:6px; flex-shrink:0;">
                <span style="font-weight:var(--fw-strong); color:var(--grade-d, #ff8c00); font-size:12px; text-transform:uppercase; white-space:nowrap;">${wKey.replace(/^W(\d+)$/, 'EX-$1')} Storytelling</span>
                <span style="font-size:12px; color:var(--primary-tactical, #38bdf8); font-weight:var(--fw-strong); text-align:right;">${escHtml(wObj.focus)}</span>
              </div>
              <div style="display:flex; flex-direction:column; justify-content:space-between; gap:4px; flex:1 1 0; min-height:0;">
                ${wObj.indicators.map(ind => `
                  <div style="display:flex; align-items:center; gap:6px; padding:4px 6px; background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); border-radius:4px; font-size:12px; flex:1 1 0;">
                    <span class="badge" style="background:var(--admin-surface-card); color:var(--grade-d, #ff8c00); border:1px solid var(--admin-border-active); font-size:12px; font-weight:var(--fw-strong); min-width:20px; padding:1px 4px; text-align:center; flex-shrink:0;">${ind.score}</span>
                    <span style="color:var(--admin-text-main); line-height:1.25;">${escHtml(ind.text)}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- 3. Storytelling 4-Pillar International Rubric (Monologue & Dialogue — IELTS / Cambridge) -->
      <div class="card" style="background:var(--admin-surface-card); border:1px solid var(--admin-border-active); border-radius:6px; padding:10px; flex-shrink:0;">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; border-bottom:1px solid var(--admin-border-subtle); padding-bottom:4px; gap:10px;">
          <span style="font-weight:var(--fw-strong); color:var(--grade-d, #ff8c00); font-size:12px; text-transform:uppercase;">Storytelling 4-Pillar International Standard (Monologue &amp; Dialogue · IELTS / Cambridge)</span>
          <span style="font-size:12px; color:var(--primary-tactical, #38bdf8); font-weight:var(--fw-strong);">4 Pillars (25% Each = 100%) · Pass ≥ 40% · Min 30 Words/Prompt Gate · 45 Min</span>
        </div>
        <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:10px;">
          ${[
            { title: '1. Fluency & Coherence (25%)', desc: 'Smooth speaking flow, natural pauses, logical story progression, and direct prompt relevance.' },
            { title: '2. Grammar (25%)', desc: 'Accurate narrative tenses (simple past / continuous) and varied sentence structures.' },
            { title: '3. Vocabulary (25%)', desc: 'Lexical resource, descriptive precision, and Target Vocabulary integration.' },
            { title: '4. Pronunciation (25%)', desc: 'Intelligibility, word/sentence stress, and natural intonation evaluated directly from audio.' }
          ].map(item => `
            <div style="background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); border-radius:4px; padding:6px 8px; display:flex; flex-direction:column; gap:3px;">
              <div style="font-weight:var(--fw-strong); color:var(--grade-d, #ff8c00); font-size:12px; text-transform:uppercase;">${item.title}</div>
              <div style="font-size:12px; color:var(--admin-text-main); line-height:1.25;">${item.desc}</div>
            </div>
          `).join('')}
        </div>
        <div style="margin-top:6px; font-size:12px; color:var(--admin-text-muted); line-height:1.25;">
          <strong>Audio-First Evaluation:</strong> Monologue &amp; Dialogue capture compressed Opus audio (~20 kbps) sent directly to Gemini for objective acoustic <em>Pronunciation</em> &amp; <em>Fluency</em> scoring (0 Supabase Storage/Egress; archived to Google Drive). Completion of ≥ 30 words per prompt acts as the valid task gate.
        </div>
      </div>

      <!-- 4. 5-Axis Analytical Speaking Matrix (5 Columns Single Row) -->
      <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:10px; flex:1 1 0; min-height:0;">
        ${['fluency', 'pronunciation', 'vocabulary', 'grammar', 'comprehension'].map(axisKey => `
          <div class="card" style="background:var(--admin-surface-card); border:1px solid var(--admin-border-active); border-radius:6px; padding:10px; display:flex; flex-direction:column; min-height:0;">
            <div style="font-weight:var(--fw-strong); color:var(--primary-tactical, #38bdf8); font-size:12px; text-transform:uppercase; margin-bottom:6px; border-bottom:1px solid var(--admin-border-subtle); padding-bottom:4px; flex-shrink:0;">
              ${axisKey}
            </div>
            <div style="display:flex; flex-direction:column; justify-content:space-between; gap:4px; flex:1 1 0; min-height:0;">
              ${axes[axisKey].map(ind => `
                <div style="font-size:12px; padding:4px 6px; background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); border-radius:4px; color:var(--admin-text-main); line-height:1.25; flex:1 1 0; display:flex; align-items:center;">
                  <span><strong style="color:var(--grade-d, #ff8c00);">${ind.score}.</strong> ${escHtml(ind.text)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>

      <!-- 4. Composite Bands (Compact Single Row, Semantic Grade Colors) -->
      <div class="card" style="background:var(--admin-surface-card); border:1px solid var(--admin-border-active); border-radius:6px; padding:10px; flex-shrink:0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
          <div style="font-weight:var(--fw-strong); color:var(--grade-a); font-size:12px; text-transform:uppercase; white-space:nowrap;">
            Speaking Index Bands (5–25 Pts)
          </div>
          <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:8px; flex:1 1 0;">
            ${axes.totalBands.map((b, idx) => {
              const bandColor = bandColorMap[idx] || 'var(--primary-tactical, #38bdf8)';
              return `
                <div style="background:var(--admin-surface-subtle); border:1px solid var(--admin-border-subtle); border-radius:4px; padding:4px 8px; display:flex; align-items:center; justify-content:center; gap:8px;">
                  <span style="font-weight:var(--fw-strong); color:var(--admin-text-main); font-size:12px;">${b.min}–${b.max} Pts</span>
                  <span style="font-weight:var(--fw-strong); color:${bandColor}; font-size:12px;">${b.predicate}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

    </div>
  `;
}

/**
 * Tab 6: Live Grade Simulator (Detailed Raw-Score Input & Official Transcript Breakdown)
 */
function renderSimulatorViewHtml() {
  const inpStyle = "width:100%; max-width:60px; height:20px; box-sizing:border-box; text-align:center; background:#090d16; border:1px solid rgba(255,255,255,0.22); color:var(--admin-text-main); border-radius:4px; font-size:12px; font-weight:var(--fw-strong); font-family:'Inter',sans-serif; font-variant-numeric:tabular-nums; outline:none; padding:0 10px;";
  const selStyle = "height:30px; min-height:30px; max-height:30px; box-sizing:border-box; background:#090d16; border:1px solid rgba(255,255,255,0.22); color:var(--admin-text-main); border-radius:4px; font-size:12px; font-weight:var(--fw-strong); padding:0 10px; outline:none; width:100%;";
  const hdrBtnStyle = "height:30px !important; min-height:30px !important; max-height:30px !important; line-height:30px !important; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:transparent; border:1px solid rgba(255,255,255,0.2); color:#cbd5e1; border-radius:4px; cursor:pointer; display:inline-flex; align-items:center; gap:10px; white-space:nowrap;";
  const lblStyle = 'font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main); white-space:nowrap; text-transform:uppercase; letter-spacing:0.02em;';
  const subStyle = 'font-size:12px; color:var(--admin-text-muted); font-variant-numeric:tabular-nums;';
  const secCard = (accent) => `background:var(--admin-surface-bg); border:1px solid rgba(255,255,255,0.14); border-left:4px solid ${accent}; border-radius:6px; flex:1 1 auto; display:flex; flex-direction:column;`;
  const secHdr = `height:30px; min-height:30px; box-sizing:border-box; display:flex; justify-content:space-between; align-items:center; padding:0 10px; background:rgba(255,255,255,0.03); border-bottom:1px solid rgba(255,255,255,0.08); gap:10px; flex-shrink:0;`;
  const secBody = `padding:10px; display:flex; flex-direction:column; justify-content:center; gap:10px; flex:1 1 auto;`;

  const mkInp = (id, val, max, title = '') =>
    `<input type="number" id="${id}" value="${val}" min="0" max="${max}" title="${title}" oninput="window.runLiveSimulatorCalculation(true)" style="${inpStyle}" />`;

  return `
    <div class="room-exam-sim-split" style="flex:1 1 0; min-height:0; overflow:hidden; display:grid; grid-template-columns:1fr 1fr; gap:10px; box-sizing:border-box;">
      
      <!-- Left (60%): CEC Grade Calculator -->
      <div class="card" style="background:var(--admin-surface-card); border:1.5px solid rgba(255,255,255,0.16); border-radius:6px; display:flex; flex-direction:column; overflow:hidden; min-height:0;">
        <div style="height:40px; min-height:40px; max-height:40px; box-sizing:border-box; display:flex; align-items:center; justify-content:space-between; padding:0 10px; background:var(--admin-surface-bg); border-bottom:1.5px solid rgba(255,255,255,0.14); flex-shrink:0;">
          <span style="font-weight:var(--fw-strong); color:var(--admin-text-main); font-size:14px; text-transform:uppercase; letter-spacing:0.03em;">CEC Grade Calculator</span>
          <div style="display:flex; align-items:center; gap:10px;">
            <button type="button" class="btn btn-sm" onclick="window.applySimPreset('sample')" style="${hdrBtnStyle}">Sample</button>
            <button type="button" class="btn btn-sm" onclick="window.applySimPreset('pass')" style="${hdrBtnStyle}">Min Pass</button>
            <button type="button" class="btn btn-sm" onclick="window.applySimPreset('reset')" style="${hdrBtnStyle}">Clear</button>
          </div>
        </div>

        <div style="flex:1 1 0; min-height:0; overflow-y:auto; padding:10px; display:flex; flex-direction:column; gap:10px;">
          <!-- 1. Vocabulary Mastery (Words Exam 1-4) -->
          <div style="${secCard('var(--quad-c)')}">
            <div style="${secHdr}">
              <span style="${lblStyle}; color:var(--quad-c);">1. Vocabulary Mastery (Words) <span style="color:#94a3b8; font-weight:var(--fw-strong); text-transform:none;">· Exam % = min(100, Words ÷ Max × 100)</span></span>
              <span id="sim-sub-vocab" style="${subStyle}">—</span>
            </div>
            <div style="${secBody}">
              <div style="display:grid; grid-template-columns:60px repeat(4, minmax(0, 1fr)); gap:10px; align-items:center;">
                <span style="${subStyle}; font-weight:var(--fw-strong);">LEVEL</span>
                <span style="${subStyle}; font-weight:var(--fw-strong); text-align:center;">Exam 1</span>
                <span style="${subStyle}; font-weight:var(--fw-strong); text-align:center;">Exam 2</span>
                <span style="${subStyle}; font-weight:var(--fw-strong); text-align:center;">Exam 3</span>
                <span style="${subStyle}; font-weight:var(--fw-strong); text-align:center;">Exam 4</span>

                <span style="${subStyle}; font-weight:var(--fw-strong);">Level 1</span>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v1-w1', 75, 98, 'Level 1 Exam 1 (Max 98)')}<span style="${subStyle}">/98</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v1-w2', 180, 266, 'Level 1 Exam 2 (Max 266)')}<span style="${subStyle}">/266</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v1-w3', 280, 431, 'Level 1 Exam 3 (Max 431)')}<span style="${subStyle}">/431</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v1-w4', 390, 574, 'Level 1 Exam 4 (Max 574)')}<span style="${subStyle}">/574</span></div>

                <span style="${subStyle}; font-weight:var(--fw-strong);">Level 2</span>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v2-w1', 95, 120, 'Level 2 Exam 1 (Max 120)')}<span style="${subStyle}">/120</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v2-w2', 220, 280, 'Level 2 Exam 2 (Max 280)')}<span style="${subStyle}">/280</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v2-w3', 360, 440, 'Level 2 Exam 3 (Max 440)')}<span style="${subStyle}">/440</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v2-w4', 510, 600, 'Level 2 Exam 4 (Max 600)')}<span style="${subStyle}">/600</span></div>

                <span style="${subStyle}; font-weight:var(--fw-strong);">Level 3</span>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v3-w1', 120, 150, 'Level 3 Exam 1 (Max 150)')}<span style="${subStyle}">/150</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v3-w2', 320, 400, 'Level 3 Exam 2 (Max 400)')}<span style="${subStyle}">/400</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v3-w3', 520, 650, 'Level 3 Exam 3 (Max 650)')}<span style="${subStyle}">/650</span></div>
                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">${mkInp('sim-v3-w4', 660, 800, 'Level 3 Exam 4 (Max 800)')}<span style="${subStyle}">/800</span></div>
              </div>
            </div>
          </div>

          <!-- 2. Grammar & Structure (Exam 1 & Exam 2) -->
          <div style="${secCard('#38bdf8')}">
            <div style="${secHdr}">
              <span style="${lblStyle}; color:#38bdf8;">2. Grammar &amp; Structure <span style="color:#94a3b8; font-weight:var(--fw-strong); text-transform:none;">· Exam % = (Pts ÷ Max) × 100</span></span>
              <span id="sim-sub-grammar" style="${subStyle}">—</span>
            </div>
            <div style="${secBody}">
              <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px;">
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Level 1 (Ex1 /15 · Ex2 /20)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-g1-u1', 12, 15, 'Level 1 Exam 1 (/15)')} ${mkInp('sim-g1-u2', 17, 20, 'Level 1 Exam 2 (/20)')}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Level 2 (Ex1 /30 · Ex2 /30)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-g2-u1', 23, 30, 'Level 2 Exam 1 (/30)')} ${mkInp('sim-g2-u2', 22, 30, 'Level 2 Exam 2 (/30)')}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Level 3 (Ex1 /15 · Ex2 /15)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-g3-u1', 12, 15, 'Level 3 Exam 1 (/15)')} ${mkInp('sim-g3-u2', 13, 15, 'Level 3 Exam 2 (/15)')}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 3. Speaking Practice (Max 25 Pts / Exam) -->
          <div style="${secCard('var(--quad-b)')}">
            <div style="${secHdr}">
              <span style="${lblStyle}; color:var(--quad-b);">3. Speaking Practice <span style="color:#94a3b8; font-weight:var(--fw-strong); text-transform:none;">· Exam % = (Pts ÷ 25) × 100</span></span>
              <span id="sim-sub-speaking" style="${subStyle}">—</span>
            </div>
            <div style="${secBody}">
              <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px;">
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Level 1 (Exam 1–3 /25)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-s1-u1', 16, 25)} ${mkInp('sim-s1-u2', 17, 25)} ${mkInp('sim-s1-u3', 18, 25)}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Level 2 (Exam 1–2 /25)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-s2-u1', 19, 25)} ${mkInp('sim-s2-u2', 20, 25)}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Level 3 (Exam 1–3 /25)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-s3-u1', 17, 25)} ${mkInp('sim-s3-u2', 18, 25)} ${mkInp('sim-s3-u3', 19, 25)}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 4. Step-Specific Classes (4 Columns Single Row) -->
          <div style="${secCard('#a855f7')}">
            <div style="${secHdr}">
              <span style="${lblStyle}; color:#a855f7;">4. Step-Specific Classes <span style="color:#94a3b8; font-weight:var(--fw-strong); text-transform:none;">· (Pts ÷ Max) × 100</span></span>
              <span style="${subStyle}">Basic &amp; GFS = Non-Gating</span>
            </div>
            <div style="${secBody}">
              <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:10px;">
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Basic L1 (/100)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-bas-u1', 78, 100)} ${mkInp('sim-bas-u2', 84, 100)}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">GFS L2 (/20)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-gfs-u1', 16, 20)} ${mkInp('sim-gfs-u2', 17, 20)}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Pronun. L3 (/25)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-prn-u1', 16, 25)} ${mkInp('sim-prn-u2', 18, 25)}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Story (/5)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-sto-w1', 4, 5)} ${mkInp('sim-sto-w2', 4, 5)} ${mkInp('sim-sto-w3', 4, 5)} ${mkInp('sim-sto-w4', 5, 5)}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 5. Final Graduation Panels (2 Panels x 4 Params = 100) -->
          <div style="${secCard('#ff2d87')}">
            <div style="${secHdr}">
              <span style="${lblStyle}; color:#ff2d87;">5. Final Graduation Panels <span style="color:#94a3b8; font-weight:var(--fw-strong); text-transform:none;">· Sum of 4 Params (Max 100)</span></span>
              <span id="sim-sub-finals" style="${subStyle}">—</span>
            </div>
            <div style="${secBody}">
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Panel 1: Main Examiner (Fl · Pr · Id · Gr /25)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-p1-f', 21, 25)} ${mkInp('sim-p1-p', 20, 25)} ${mkInp('sim-p1-i', 22, 25)} ${mkInp('sim-p1-g', 21, 25)}</div>
                </div>
                <div style="background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:10px;">
                  <div style="${subStyle}; font-weight:var(--fw-strong); margin-bottom:10px;">Panel 2: Speaking Tutor (Fl · Pr · Gr · Co /25)</div>
                  <div style="display:flex; align-items:center; gap:10px;">${mkInp('sim-p2-f', 22, 25)} ${mkInp('sim-p2-p', 21, 25)} ${mkInp('sim-p2-g', 20, 25)} ${mkInp('sim-p2-c', 22, 25)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right (40%): Official Transcript & Audit Breakdown -->
      <div class="card" style="background:var(--admin-surface-card); border:1.5px solid rgba(255,255,255,0.16); border-radius:6px; display:flex; flex-direction:column; overflow:hidden; min-height:0;">
        <div style="height:40px; min-height:40px; max-height:40px; box-sizing:border-box; display:flex; align-items:center; justify-content:space-between; padding:0 10px; background:var(--admin-surface-bg); border-bottom:1.5px solid rgba(255,255,255,0.14); flex-shrink:0;">
          <span style="font-weight:var(--fw-strong); color:var(--admin-text-main); font-size:14px; text-transform:uppercase; letter-spacing:0.03em;">Official Transcript Breakdown</span>
          <span id="sim-overall-badge" style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted);">—</span>
        </div>

        <div style="flex:1 1 0; min-height:0; overflow-y:auto; padding:10px; display:flex; flex-direction:column; gap:10px;">
          <!-- CEC Student Auto-Load Picker (Right Panel, Above Table) -->
          <div style="${secCard('#38bdf8')} flex:0 0 auto;">
            <div style="${secHdr}">
              <span style="${lblStyle}; color:#38bdf8;">Load CEC Student Scores</span>
              <span id="sim-student-load-status" style="${subStyle}">Select or search a CEC student</span>
            </div>
            <div style="${secBody}">
              <div style="display:grid; grid-template-columns:0.7fr 1fr 1fr; gap:10px; align-items:center;">
                <select id="sim-filter-inst" style="${selStyle}" title="Institution (CEC)">
                  <option value="CEC">CEC</option>
                </select>
                <select id="sim-filter-prog" style="${selStyle}" title="Filter Program">
                  <option value="ALL">All Programs</option>
                </select>
                <select id="sim-filter-batch" style="${selStyle}" title="Filter Batch">
                  <option value="ALL">All Batches</option>
                </select>
              </div>
              <div style="display:grid; grid-template-columns:1fr 1.4fr auto; gap:10px; align-items:center;">
                <input type="search" id="sim-filter-student-search" placeholder="Search name..." autocomplete="off" style="${selStyle}" />
                <select id="sim-filter-student-select" style="${selStyle}" title="Select Student">
                  <option value="">— Select Student —</option>
                </select>
                <button type="button" id="btn-sim-calculate-now" onclick="window.runLiveSimulatorCalculation(false)" onmouseover="this.style.background='#38bdf8';this.style.color='#090d16';" onmouseout="this.style.background='transparent';this.style.color='#38bdf8';" style="height:30px; line-height:30px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:transparent; border:1px solid #38bdf8; color:#38bdf8; border-radius:4px; cursor:pointer; white-space:nowrap; transition:all 0.15s ease;" title="Calculate Official Transcript Breakdown">Calculate</button>
              </div>
            </div>
          </div>

          <div id="sim-results-output" style="display:flex; flex-direction:column; gap:10px;">
          </div>
        </div>
      </div>

    </div>
  `;
}

window.applySimPreset = (mode) => {
  const presets = {
    sample: {
      'sim-v1-w1': 75, 'sim-v1-w2': 180, 'sim-v1-w3': 280, 'sim-v1-w4': 390,
      'sim-v2-w1': 95, 'sim-v2-w2': 220, 'sim-v2-w3': 360, 'sim-v2-w4': 510,
      'sim-v3-w1': 120, 'sim-v3-w2': 320, 'sim-v3-w3': 520, 'sim-v3-w4': 660,
      'sim-g1-u1': 12, 'sim-g1-u2': 17, 'sim-g2-u1': 23, 'sim-g2-u2': 22, 'sim-g3-u1': 12, 'sim-g3-u2': 13,
      'sim-s1-u1': 16, 'sim-s1-u2': 17, 'sim-s1-u3': 18, 'sim-s2-u1': 19, 'sim-s2-u2': 20, 'sim-s3-u1': 17, 'sim-s3-u2': 18, 'sim-s3-u3': 19,
      'sim-bas-u1': 78, 'sim-bas-u2': 84, 'sim-gfs-u1': 16, 'sim-gfs-u2': 17, 'sim-prn-u1': 16, 'sim-prn-u2': 18,
      'sim-sto-w1': 4, 'sim-sto-w2': 4, 'sim-sto-w3': 4, 'sim-sto-w4': 5,
      'sim-p1-f': 21, 'sim-p1-p': 20, 'sim-p1-i': 22, 'sim-p1-g': 21,
      'sim-p2-f': 22, 'sim-p2-p': 21, 'sim-p2-g': 20, 'sim-p2-c': 22
    },
    pass: {
      'sim-v1-w1': 60, 'sim-v1-w2': 120, 'sim-v1-w3': 180, 'sim-v1-w4': 240,
      'sim-v2-w1': 75, 'sim-v2-w2': 155, 'sim-v2-w3': 235, 'sim-v2-w4': 315,
      'sim-v3-w1': 90, 'sim-v3-w2': 215, 'sim-v3-w3': 340, 'sim-v3-w4': 415,
      'sim-g1-u1': 8, 'sim-g1-u2': 12, 'sim-g2-u1': 17, 'sim-g2-u2': 17, 'sim-g3-u1': 8, 'sim-g3-u2': 8,
      'sim-s1-u1': 10, 'sim-s1-u2': 10, 'sim-s1-u3': 5, 'sim-s2-u1': 12, 'sim-s2-u2': 12, 'sim-s3-u1': 15, 'sim-s3-u2': 15, 'sim-s3-u3': 15,
      'sim-bas-u1': 60, 'sim-bas-u2': 60, 'sim-gfs-u1': 12, 'sim-gfs-u2': 12, 'sim-prn-u1': 10, 'sim-prn-u2': 10,
      'sim-sto-w1': 3, 'sim-sto-w2': 3, 'sim-sto-w3': 3, 'sim-sto-w4': 3,
      'sim-p1-f': 15, 'sim-p1-p': 15, 'sim-p1-i': 15, 'sim-p1-g': 15,
      'sim-p2-f': 15, 'sim-p2-p': 15, 'sim-p2-g': 15, 'sim-p2-c': 15
    }
  };

  const map = presets[mode];
  document.querySelectorAll('[id^="sim-"]:not([id^="sim-filter-"])').forEach(el => {
    if (el.tagName === 'INPUT') {
      el.value = map ? (map[el.id] ?? '') : '';
    }
  });
  const statusEl = document.getElementById('sim-student-load-status');
  if (statusEl) statusEl.textContent = mode === 'reset' ? 'Cleared' : `Preset: ${mode === 'pass' ? 'Min Pass' : 'Sample'}`;
  executeSimulator(true);
};

async function initGradeCalculatorStudentPicker() {
  const instSel = document.getElementById('sim-filter-inst');
  const progSel = document.getElementById('sim-filter-prog');
  const batchSel = document.getElementById('sim-filter-batch');
  const searchInp = document.getElementById('sim-filter-student-search');
  const stuSel = document.getElementById('sim-filter-student-select');
  const statusEl = document.getElementById('sim-student-load-status');
  if (!instSel || !progSel || !batchSel || !searchInp || !stuSel) return;

  try {
    const [institutions, programs, batches, students] = await Promise.all([
      adminFetchAll('institutions', 'id, name, code'),
      adminFetchAll('programs', 'id, name, institution_id'),
      adminFetchAll('batches', 'id, name, program_id, is_active'),
      adminFetchAll('students', 'id, name, batch_id, program_id, institution_id, is_active, program_status')
    ]);

    const activeStudents = (students || []).filter(s => s.is_active === true && String(s.program_status || '').toUpperCase() !== 'INACTIVE');
    const progMap = new Map((programs || []).map(p => [p.id, p]));
    const batchMap = new Map((batches || []).map(b => [b.id, b]));

    const cecInst = (institutions || []).find(i => /CEC/i.test(i.code || i.name || ''));
    instSel.innerHTML = cecInst
      ? `<option value="${escHtml(cecInst.id)}" selected>CEC</option>`
      : `<option value="ALL">CEC</option>`;

    const refreshProgs = () => {
      const instId = instSel.value;
      const list = (programs || []).filter(p => instId === 'ALL' || p.institution_id === instId);
      progSel.innerHTML = `<option value="ALL">All Programs</option>` + list.map(p => `<option value="${escHtml(p.id)}">${escHtml(p.name)}</option>`).join('');
    };

    const refreshBatches = () => {
      const instId = instSel.value;
      const progId = progSel.value;
      const list = (batches || []).filter(b => {
        const p = progMap.get(b.program_id);
        if (instId !== 'ALL' && p?.institution_id !== instId) return false;
        if (progId !== 'ALL' && b.program_id !== progId) return false;
        return true;
      });
      batchSel.innerHTML = `<option value="ALL">All Batches</option>` + list.map(b => `<option value="${escHtml(b.id)}">${escHtml(b.name)}</option>`).join('');
    };

    const refreshStudents = () => {
      const instId = instSel.value;
      const progId = progSel.value;
      const batchId = batchSel.value;
      const q = (searchInp.value || '').trim().toLowerCase();
      const filtered = activeStudents.filter(s => {
        const b = batchMap.get(s.batch_id);
        const effProg = s.program_id || b?.program_id;
        const p = progMap.get(effProg);
        const effInst = s.institution_id || p?.institution_id;
        if (instId !== 'ALL' && effInst !== instId) return false;
        if (progId !== 'ALL' && effProg !== progId) return false;
        if (batchId !== 'ALL' && s.batch_id !== batchId) return false;
        if (q && !(s.name || '').toLowerCase().includes(q)) return false;
        return true;
      }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));

      stuSel.innerHTML = `<option value="">— Select Student (${filtered.length}) —</option>` +
        filtered.slice(0, 250).map(s => {
          const bName = batchMap.get(s.batch_id)?.name || '';
          return `<option value="${escHtml(s.id)}">${escHtml(s.name)}${bName ? ` (${escHtml(bName)})` : ''}</option>`;
        }).join('');
    };

    instSel.onchange = () => { refreshProgs(); refreshBatches(); refreshStudents(); };
    progSel.onchange = () => { refreshBatches(); refreshStudents(); };
    batchSel.onchange = () => { refreshStudents(); };
    searchInp.oninput = () => { refreshStudents(); };

    stuSel.onchange = async () => {
      const stuId = stuSel.value;
      if (!stuId) return;
      const stuObj = activeStudents.find(s => s.id === stuId);
      if (statusEl) statusEl.textContent = `Loading ${stuObj?.name || 'student'}...`;

      try {
        const sb = await getSupabase();
        const fetchFinalSafe = async () => {
          try {
            return await sb.from('final_exam_scores').select('main_fluency, main_pronunciation, main_idea, main_grammar, tutor_fluency, tutor_pronunciation, tutor_grammar, tutor_comprehension').eq('student_id', stuId).maybeSingle();
          } catch (_) {
            return { data: null };
          }
        };
        const [attempts, tests, finalRes] = await Promise.all([
          fetchAllStudentAttempts(stuId),
          adminFetchAll('tests', 'id, title, shell_code, class_id, level_id, test_type, test_subtype, classes(code, name), levels(level_number)'),
          fetchFinalSafe()
        ]);

        // Clear all score inputs first
        document.querySelectorAll('[id^="sim-"]:not([id^="sim-filter-"])').forEach(el => {
          if (el.tagName === 'INPUT') el.value = '';
        });

        const testMap = new Map((tests || []).map(t => [t.id, t]));
        // Pick best score per test_id
        const bestByTest = new Map();
        (attempts || []).forEach(a => {
          if (!a || a.status === 'in_progress') return;
          const prev = bestByTest.get(a.test_id);
          const sc = Number(a.score ?? 0);
          const pct = Number(a.effective_score ?? a.percentage ?? 0);
          if (!prev || pct > prev.pct || sc > prev.sc) {
            bestByTest.set(a.test_id, { sc, pct, test: testMap.get(a.test_id) });
          }
        });

        const setVal = (id, v) => {
          const el = document.getElementById(id);
          if (el && v != null && !isNaN(Number(v))) el.value = Math.round(Number(v));
        };

        bestByTest.forEach(({ sc, pct, test }, tid) => {
          const attRow = (attempts || []).find(a => a.test_id === tid);
          const effTest = test || attRow?.tests;
          if (!effTest && !attRow) return;
          const tType = String(effTest?.test_type || attRow?.test_type || '').toLowerCase();
          const tSub = String(effTest?.test_subtype || attRow?.test_subtype || '').toUpperCase();
          const isExamTest = tType === 'exam' || tSub.includes('EXAM');
          if (!isExamTest) return;
          const clsStr = `${effTest?.classes?.code || ''} ${effTest?.classes?.name || ''} ${effTest?.title || attRow?.test_title || ''}`.toUpperCase();
          const shell = String(effTest?.shell_code || attRow?.test_shell_code || '').toUpperCase();
          const lvl = Number(effTest?.levels?.level_number || (shell.match(/(?:^|-)L?([123])/)?.[1] || 0));

          const exMatch = shell.match(/(?:EX|W|U)-?([1-4])/) || String(effTest?.title || attRow?.test_title || '').match(/(?:EX|EXAM|W)\s*-?\s*([1-4]|[A-D])\b/i);
          const themeMap = { A: 1, B: 2, C: 3, D: 4 };
          const exIdx = exMatch ? (themeMap[exMatch[1].toUpperCase()] || Number(exMatch[1])) : null;

          if (/VOCAB/.test(clsStr) && lvl >= 1 && lvl <= 3 && exIdx >= 1 && exIdx <= 4) {
            setVal(`sim-v${lvl}-w${exIdx}`, sc);
          } else if (/GRAMMAR|GFS/.test(clsStr) && /GFS/.test(clsStr) && exIdx >= 1 && exIdx <= 2) {
            setVal(`sim-gfs-u${exIdx}`, sc);
          } else if (/GRAMMAR/.test(clsStr) && lvl >= 1 && lvl <= 3 && exIdx >= 1 && exIdx <= 2) {
            setVal(`sim-g${lvl}-u${exIdx}`, sc);
          } else if (/SPEAKING/.test(clsStr) && lvl >= 1 && lvl <= 3 && exIdx >= 1 && exIdx <= 3) {
            setVal(`sim-s${lvl}-u${exIdx}`, sc);
          } else if (/BASIC/.test(clsStr) && exIdx >= 1 && exIdx <= 2) {
            setVal(`sim-bas-u${exIdx}`, pct);
          } else if (/PRONUN/.test(clsStr) && exIdx >= 1 && exIdx <= 2) {
            setVal(`sim-prn-u${exIdx}`, sc);
          } else if (/STORY/.test(clsStr) && exIdx >= 1 && exIdx <= 4) {
            setVal(`sim-sto-w${exIdx}`, sc);
          }
        });

        const fe = finalRes?.data;
        if (fe) {
          setVal('sim-p1-f', fe.main_fluency);
          setVal('sim-p1-p', fe.main_pronunciation);
          setVal('sim-p1-i', fe.main_idea);
          setVal('sim-p1-g', fe.main_grammar);
          setVal('sim-p2-f', fe.tutor_fluency);
          setVal('sim-p2-p', fe.tutor_pronunciation);
          setVal('sim-p2-g', fe.tutor_grammar);
          setVal('sim-p2-c', fe.tutor_comprehension);
        }

        executeSimulator(true);
        if (statusEl) statusEl.textContent = `Loaded: ${stuObj?.name || 'Student'}`;
      } catch (err) {
        console.warn('[GradeCalculator] Student score load error:', err);
        if (statusEl) statusEl.textContent = 'Failed to load scores';
      }
    };

    refreshProgs();
    refreshBatches();
    refreshStudents();
  } catch (err) {
    console.warn('[GradeCalculator] Student picker init failed:', err);
  }
}

/**
 * Executes the live simulator calculation from raw inputs
 */
function executeSimulator(silent = false) {
  const numVal = (id) => {
    const el = document.getElementById(id);
    if (!el || el.value.trim() === '') return null;
    const v = parseFloat(el.value);
    return isNaN(v) ? null : v;
  };
  const avgArr = (arr) => {
    const valid = arr.filter(v => v != null);
    return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  };
  const pctOf = (val, max) => (val == null || max <= 0) ? null : Math.min(100, Math.max(0, (val / max) * 100));

  // 1. Vocabulary (using official step denominators)
  const vL1 = avgArr([pctOf(numVal('sim-v1-w1'), 98), pctOf(numVal('sim-v1-w2'), 266), pctOf(numVal('sim-v1-w3'), 431), pctOf(numVal('sim-v1-w4'), 574)]);
  const vL2 = avgArr([pctOf(numVal('sim-v2-w1'), 120), pctOf(numVal('sim-v2-w2'), 280), pctOf(numVal('sim-v2-w3'), 440), pctOf(numVal('sim-v2-w4'), 600)]);
  const vL3 = avgArr([pctOf(numVal('sim-v3-w1'), 150), pctOf(numVal('sim-v3-w2'), 400), pctOf(numVal('sim-v3-w3'), 650), pctOf(numVal('sim-v3-w4'), 800)]);
  const vFinal = avgArr([vL1, vL2, vL3]);

  // 2. Grammar
  const gL1 = avgArr([pctOf(numVal('sim-g1-u1'), 15), pctOf(numVal('sim-g1-u2'), 20)]);
  const gL2 = avgArr([pctOf(numVal('sim-g2-u1'), 30), pctOf(numVal('sim-g2-u2'), 30)]);
  const gL3 = avgArr([pctOf(numVal('sim-g3-u1'), 15), pctOf(numVal('sim-g3-u2'), 15)]);
  const gFinal = avgArr([gL1, gL2, gL3]);

  // 3. Speaking
  const sL1 = avgArr([pctOf(numVal('sim-s1-u1'), 25), pctOf(numVal('sim-s1-u2'), 25), pctOf(numVal('sim-s1-u3'), 25)]);
  const sL2 = avgArr([pctOf(numVal('sim-s2-u1'), 25), pctOf(numVal('sim-s2-u2'), 25)]);
  const sL3 = avgArr([pctOf(numVal('sim-s3-u1'), 25), pctOf(numVal('sim-s3-u2'), 25), pctOf(numVal('sim-s3-u3'), 25)]);
  const sFinal = avgArr([sL1, sL2, sL3]);

  // 4. Single-step subjects
  const basFinal = avgArr([pctOf(numVal('sim-bas-u1'), 100), pctOf(numVal('sim-bas-u2'), 100)]);
  const gfsFinal = avgArr([pctOf(numVal('sim-gfs-u1'), 20), pctOf(numVal('sim-gfs-u2'), 20)]);
  const prnFinal = avgArr([pctOf(numVal('sim-prn-u1'), 25), pctOf(numVal('sim-prn-u2'), 25)]);
  const stoFinal = avgArr([pctOf(numVal('sim-sto-w1'), 5), pctOf(numVal('sim-sto-w2'), 5), pctOf(numVal('sim-sto-w3'), 5), pctOf(numVal('sim-sto-w4'), 5)]);

  // 5. Final Panels
  const p1Vals = [numVal('sim-p1-f'), numVal('sim-p1-p'), numVal('sim-p1-i'), numVal('sim-p1-g')];
  const p2Vals = [numVal('sim-p2-f'), numVal('sim-p2-p'), numVal('sim-p2-g'), numVal('sim-p2-c')];
  const p1Final = p1Vals.every(v => v != null) ? Math.min(100, p1Vals.reduce((a, b) => a + b, 0)) : null;
  const p2Final = p2Vals.every(v => v != null) ? Math.min(100, p2Vals.reduce((a, b) => a + b, 0)) : null;

  // Update inline step summaries on left panel
  const fmt = (v) => v != null ? `${v.toFixed(1)}%` : '—';
  const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  setTxt('sim-sub-vocab', `L1:${fmt(vL1)} · L2:${fmt(vL2)} · L3:${fmt(vL3)}`);
  setTxt('sim-sub-grammar', `L1:${fmt(gL1)} · L2:${fmt(gL2)} · L3:${fmt(gL3)}`);
  setTxt('sim-sub-speaking', `L1:${fmt(sL1)} · L2:${fmt(sL2)} · L3:${fmt(sL3)}`);
  setTxt('sim-sub-finals', `P1:${fmt(p1Final)} · P2:${fmt(p2Final)}`);

  const rows = [
    { name: 'Basic English (Non-Gating)', basis: '(EX-1% + EX-2%) ÷ 2', l1: basFinal, l2: null, l3: null, final: basFinal, excludedFromComposite: true },
    { name: 'GFS (Non-Gating)', basis: '(EX-1% + EX-2%) ÷ 2', l1: null, l2: gfsFinal, l3: null, final: gfsFinal, excludedFromComposite: true },
    { name: 'Pronunciation', basis: '(EX-1% + EX-2%) ÷ 2', l1: null, l2: null, l3: prnFinal, final: prnFinal },
    { name: 'Grammar & Structure', basis: 'Avg(L1, L2, L3)', l1: gL1, l2: gL2, l3: gL3, final: gFinal },
    { name: 'Vocabulary Mastery', basis: 'Avg(L1, L2, L3)', l1: vL1, l2: vL2, l3: vL3, final: vFinal },
    { name: 'Speaking', basis: 'Avg(L1, L2, L3)', l1: sL1, l2: sL2, l3: sL3, final: sFinal },
    { name: 'Telling Story', basis: 'Avg(EX-1..4) ÷ 5 × 100', l1: stoFinal, l2: null, l3: null, final: stoFinal },
    { name: 'Final Exam (Main Examiner)', basis: 'Sum(4 Params) / 100', l1: null, l2: null, l3: p1Final, final: p1Final },
    { name: 'Final Practice (Speaking Tutor)', basis: 'Sum(4 Params) / 100', l1: null, l2: null, l3: p2Final, final: p2Final }
  ];

  // Basic English (Step 1) and GFS (Step 2) are excluded from Composite Average & CEC Step Promotion
  const validFinals = rows.filter(r => !r.excludedFromComposite).map(r => r.final).filter(v => v != null);
  const overallAvg = validFinals.length ? validFinals.reduce((a, b) => a + b, 0) / validFinals.length : null;
  const overallSt = getPredicateStyle(overallAvg);

  const badgeEl = document.getElementById('sim-overall-badge');
  if (badgeEl) {
    badgeEl.textContent = overallAvg != null ? `${overallAvg.toFixed(2)}% · ${overallSt.grade} (${overallSt.predicate})` : '—';
    badgeEl.style.color = overallSt.color;
  }

  const container = document.getElementById('sim-results-output');
  if (!container) return;

  const cellPad = 'padding:0 10px !important; height:30px;';
  container.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px;">
      <div style="background:var(--admin-surface-bg); border:1px solid var(--admin-border-subtle); border-radius:4px; padding:10px;">
        <div style="font-size:12px; color:var(--admin-text-muted);">COMPOSITE AVERAGE</div>
        <div style="font-size:16px; font-weight:var(--fw-strong); font-variant-numeric:tabular-nums; color:${overallSt.color}; margin-top:4px;">${overallAvg != null ? overallAvg.toFixed(2) + '%' : '—'}</div>
      </div>
      <div style="background:var(--admin-surface-bg); border:1px solid var(--admin-border-subtle); border-radius:4px; padding:10px;">
        <div style="font-size:12px; color:var(--admin-text-muted);">CERTIFICATE PREDICATE</div>
        <div style="font-size:16px; font-weight:var(--fw-strong); color:${overallSt.color}; margin-top:4px;">${overallAvg != null ? `${overallSt.grade} · ${overallSt.predicate}` : '—'}</div>
      </div>
      <div style="background:var(--admin-surface-bg); border:1px solid var(--admin-border-subtle); border-radius:4px; padding:10px;">
        <div style="font-size:12px; color:var(--admin-text-muted);">GRADUATION STATUS</div>
        <div style="font-size:16px; font-weight:var(--fw-strong); color:${overallSt.statusColor || 'var(--admin-text-muted)'}; margin-top:4px;">${overallAvg != null ? overallSt.status : '—'}</div>
      </div>
    </div>

    <div style="overflow:auto; border:1px solid var(--admin-border-subtle); border-radius:4px;">
      <table class="data-table" style="width:100%; border-collapse:collapse; font-size:12px;">
        <thead>
          <tr>
            <th style="text-align:left; font-weight:var(--fw-strong); ${cellPad}">CLASS</th>
            <th style="text-align:center; font-weight:var(--fw-strong); ${cellPad}">L1</th>
            <th style="text-align:center; font-weight:var(--fw-strong); ${cellPad}">L2</th>
            <th style="text-align:center; font-weight:var(--fw-strong); ${cellPad}">L3</th>
            <th style="text-align:center; font-weight:var(--fw-strong); ${cellPad}">SCORE</th>
            <th style="text-align:center; font-weight:var(--fw-strong); ${cellPad}">GRD</th>
            <th style="text-align:left; font-weight:var(--fw-strong); ${cellPad}">PREDICATE</th>
            <th style="text-align:left; font-weight:var(--fw-strong); ${cellPad}">FORMULA / BASIS</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => {
            const st = getPredicateStyle(r.final);
            return `
              <tr>
                <td style="font-weight:var(--fw-strong); color:var(--admin-text-main); ${cellPad}">${escHtml(r.name)}</td>
                <td style="text-align:center; font-variant-numeric:tabular-nums; color:var(--admin-text-muted); ${cellPad}">${fmt(r.l1)}</td>
                <td style="text-align:center; font-variant-numeric:tabular-nums; color:var(--admin-text-muted); ${cellPad}">${fmt(r.l2)}</td>
                <td style="text-align:center; font-variant-numeric:tabular-nums; color:var(--admin-text-muted); ${cellPad}">${fmt(r.l3)}</td>
                <td style="text-align:center; font-variant-numeric:tabular-nums; font-weight:var(--fw-strong); color:${st.color}; ${cellPad}">${fmt(r.final)}</td>
                <td style="text-align:center; font-weight:var(--fw-strong); color:${st.color}; ${cellPad}">${st.grade}</td>
                <td style="font-weight:var(--fw-strong); color:${st.color}; ${cellPad}">${st.predicate}</td>
                <td style="font-size:12px; color:var(--admin-text-muted); ${cellPad}">${escHtml(r.basis || '—')}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;

  if (!silent) {
    showToast('✓ Calculated transcript dossier successfully', 'success');
  }
}

/**
 * Docked Sub Panel (Lower Panel 40px) Renderer via window.setBottomInfobar
 */
function renderSubPanel() {
  if (typeof window.setBottomInfobar !== 'function') return;

  // Left Sub Panel: Statistics metrics
  const neutralGhostBtn = 'height:30px !important; line-height:30px !important; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:transparent; border:1px solid rgba(255,255,255,0.2); color:#cbd5e1; border-radius:4px; cursor:pointer;';
  // Left Sub Panel: Search Bar
  const leftHtml = `
    <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
      <div style="position:relative; width:190px;">
        <span style="position:absolute; left:8px; top:50%; transform:translateY(-50%); color:var(--admin-text-muted); display:flex; align-items:center;">
          ${getSvgIcon('search', 12)}
        </span>
        <input type="text" id="exam-rules-search-input" value="${escHtml(_searchFilter)}" placeholder="Filter rules..." oninput="window.handleExamRulesSearch(this.value)" style="width:100%; height:30px; box-sizing:border-box; background:var(--admin-input-bg); border:1px solid var(--admin-input-border); border-radius:4px; color:var(--admin-text-main); font-size:12px; font-weight:var(--fw-body); padding:0 20px 0 30px; outline:none;" />
        ${_searchFilter ? `<button type="button" onclick="window.handleExamRulesSearch(''); document.getElementById('exam-rules-search-input').value='';" style="position:absolute; right:6px; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--admin-text-muted); cursor:pointer; font-size:12px; font-weight:var(--fw-strong);">×</button>` : ''}
      </div>
    </div>
  `;

  // Center Sub Panel: Summary
  const centerHtml = `
    <div style="display:flex; align-items:center; gap:8px; flex-wrap:nowrap; overflow-x:auto; scrollbar-width:none;">
      <div style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-main); white-space:nowrap; flex-shrink:0;">
        <span style="color:var(--quad-a, #ff2d87); display:inline-flex; align-items:center;">${getSvgIcon('award', 14)}</span>
        <span>EXAM RULES</span>
      </div>
      <div style="width:1px; height:20px; background:var(--admin-border-subtle); flex-shrink:0;"></div>
      <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
        <span class="badge" style="background:var(--admin-input-bg); color:var(--grade-b); border:1px solid var(--admin-border-active); font-size:12px; font-weight:var(--fw-strong); padding:2px 8px; border-radius:4px;">Step 1: 52 Pts</span>
        <span class="badge" style="background:var(--admin-input-bg); color:var(--grade-d); border:1px solid var(--admin-border-active); font-size:12px; font-weight:var(--fw-strong); padding:2px 8px; border-radius:4px;">Step 2: 51 Pts</span>
        <span class="badge" style="background:var(--admin-input-bg); color:var(--grade-star); border:1px solid var(--admin-border-active); font-size:12px; font-weight:var(--fw-strong); padding:2px 8px; border-radius:4px;">Step 3: 11 Pts</span>
        <span class="badge" style="background:var(--admin-input-bg); color:var(--quad-a); border:1px solid var(--admin-border-active); font-size:12px; font-weight:var(--fw-strong); padding:2px 8px; border-radius:4px;">Final: 2 Panels (8 Params)</span>
      </div>
    </div>
  `;

  // Right Sub Panel: Export actions
  const rightHtml = `
    <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
      <button type="button" class="btn btn-sm" onclick="window.exportExamRulesMarkdown()" title="Export Regulations to Markdown" style="${neutralGhostBtn}">
        .MD
      </button>
      <button type="button" class="btn btn-sm" onclick="window.exportExamRulesCSV()" title="Export Exam Matrix to CSV" style="${neutralGhostBtn}">
        .CSV
      </button>
    </div>
  `;

  window.setBottomInfobar(leftHtml, rightHtml, centerHtml);
}

/**
 * Export helpers
 */
function exportToMarkdown() {
  const content = `# TopsCore LMS — Exam & Exam Regulations Export\n\nGenerated on: ${new Date().toISOString()}\n\n` +
    `| Phase / Level | Exam Component | Timing & Frequency | Target Metric | Evaluator | Protocol |\n` +
    `| :--- | :--- | :--- | :--- | :--- | :--- |\n` +
    EXAM_RULES_MASTER_DATA.map(r => `| ${r.levelLabel} | ${r.component} | ${r.timing} (${r.frequency}) | ${r.targetMetric} | ${r.evaluator} | ${r.protocol} |`).join('\n');

  downloadBlob(content, 'topscore_exam_regulations.md', 'text/markdown;charset=utf-8');
  showToast('✓ Exam regulations exported to Markdown (.md)', 'success');
}

function exportToCSV() {
  const headers = ['Phase', 'Level', 'Component', 'Timing', 'Frequency', 'Target Metric', 'Evaluator', 'Data Points', 'Protocol'];
  const rows = EXAM_RULES_MASTER_DATA.map(r => [
    `"${r.phaseName.replace(/"/g, '""')}"`,
    `"${r.levelLabel.replace(/"/g, '""')}"`,
    `"${r.component.replace(/"/g, '""')}"`,
    `"${r.timing.replace(/"/g, '""')}"`,
    `"${r.frequency.replace(/"/g, '""')}"`,
    `"${r.targetMetric.replace(/"/g, '""')}"`,
    `"${r.evaluator.replace(/"/g, '""')}"`,
    r.dataPoints,
    `"${r.protocol.replace(/"/g, '""')}"`
  ]);

  const csv = [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
  downloadBlob(csv, 'topscore_exam_matrix.csv', 'text/csv;charset=utf-8');
  showToast('✓ Exam matrix exported to CSV (.csv)', 'success');
}
