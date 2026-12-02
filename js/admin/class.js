// TOPS CORE Centralized Test System Admin Results UI
import {
  adminFetchAll,
  renderSmartStudentName,
  labelAttemptRemedial
} from '../api.js?v=20261125_v688';
import { showToast, showLoading, hideLoading, getGrade } from '../app.js?v=20261106_v160';
import { openStudentProfile } from './student-management.js?v=20261106_v160';
import { DataGrid } from './datagrid.js?v=20261106_v160';
import { getSvgIcon } from '../svg-icons.js?v=20261114_v487';

export async function renderResults(area) {
  const filterOpts = window._filterTestResults ? { test_id: window._filterTestResults } : { is_best_score: true };
  const [rawData, allInstitutions, allPrograms, allBatches] = await Promise.all([
    adminFetchAll('attempts', 'id, student_id, test_id, attempt_number, status, score, percentage, effective_score, is_remedial_unlocked, created_at, submitted_at, students(name, gender, batch_id, batches!batch_id(name), program_id, programs(name, institution_id, institutions(name))), tests(id, title, test_type, prerequisite_test_id, minimum_required_score, shell_code)', filterOpts),
    adminFetchAll('institutions', 'id, name, is_active'),
    adminFetchAll('programs', 'id, name, is_active, institution_id'),
    adminFetchAll('batches', 'id, name, is_active, program_id')
  ]);

  // Precalculate student best scores per test for prerequisite checking and highest score logic
  const studentBestScoreMap = new Map();
  rawData.forEach(r => {
    if (!['submitted', 'auto_submitted'].includes(r.status)) return;
    const defId = r.tests?.id;
    if (!r.student_id || !defId) return;
    const key = `${r.student_id}_${defId}`;
    const pct = parseFloat(r.percentage || 0);
    const cur = studentBestScoreMap.get(key) ?? -1;
    if (pct > cur) {
      studentBestScoreMap.set(key, pct);
    }
  });

  const submittedOnly = rawData.filter(r => ['submitted', 'auto_submitted'].includes(r.status));
  // Default: sort alphabetically by Student Name (A-Z)
  let allData = [...submittedOnly].sort((a, b) => (a.students?.name || '').localeCompare(b.students?.name || ''));
  if (window._filterTestResults) {
    allData = allData.filter(r => r.tests?.id === window._filterTestResults);
  }

  let selectedProg = '';
  let selectedClass = '';
  let selectedBatch = '';
  let searchQuery = '';
  let currentDeduplicatedResults = [];

  area.innerHTML = `
        <div class="section-header d-flex justify-between align-center flex-wrap gap-2">
          <div>
            <h2 class="section-title">Test Results <span class="count-chip" id="res-count-chip">${allData.length} Total</span></h2>
            <p class="section-subtitle">Student test attempt submissions displaying highest rate records and prerequisite status</p>
          </div>
          <div>
            <button class="btn btn-secondary btn-sm" id="export-gradebook-btn" style="display:inline-flex;align-items:center;gap:6px;font-weight:600;">
              ${getSvgIcon('download', 14)} Export Gradebook (.xlsx)
            </button>
          </div>
        </div>

        ${window._filterTestResults ? `
          <div class="mb-3 p-2 rounded d-flex align-center justify-between" style="background:rgba(59,130,246,0.1);border:1px solid rgba(59,130,246,0.3);color:#93c5fd;font-size: 12px;">
            <span style="display:inline-flex;align-items:center;gap:6px;">${getSvgIcon('filter', 14)} Filtered Results for Selected Test (${allData.length} attempts)</span>
            <button class="btn btn-ghost btn-xs" id="clear-Test-results-btn" style="text-decoration:underline;color:#93c5fd;">Show All Test Results</button>
          </div>
        ` : ''}

        <!-- Filter Bar -->
        <div class="filter-bar mb-4 p-3 rounded d-flex gap-3 align-center flex-wrap" style="background:var(--clr-surface-2);border:1px solid var(--clr-border);">
          <div style="min-width:180px;">
            <label class="text-xs text-muted d-block mb-1">Filter Program</label>
            <select id="res-filter-prog" class="form-control" style="padding:6px 10px;font-size: 12px;">
              <option value="">&mdash; All Institutions &mdash;</option>
              ${(allInstitutions || []).filter(p => !p.deleted_at).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>

          <div style="min-width:180px;">
            <label class="text-xs text-muted d-block mb-1">Filter Class</label>
            <select id="res-filter-class" class="form-control" style="padding:6px 10px;font-size: 12px;">
              <option value="">&mdash; All Programs &mdash;</option>
              ${(allPrograms || []).filter(c => !c.deleted_at).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(c => `<option value="${c.id}" data-inst="${c.institution_id}">${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>

          <div style="min-width:180px;">
            <label class="text-xs text-muted d-block mb-1">Filter Batch (Group)</label>
            <select id="res-filter-batch" class="form-control" style="padding:6px 10px;font-size: 12px;">
              <option value="">&mdash; All Batches &mdash;</option>
              ${(allBatches || []).filter(b => !b.deleted_at).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(b => `<option value="${b.id}" data-prog="${b.program_id}">${escapeHtml(b.name)}</option>`).join('')}
            </select>
          </div>

          <div style="flex:1;min-width:220px;">
            <label class="text-xs text-muted d-block mb-1">Search Student / Test</label>
            <input type="text" id="res-filter-search" class="form-control" placeholder="Type student name or test title&hellip;" style="padding:6px 10px;font-size: 12px;">
          </div>

          <div class="d-flex align-end" style="padding-top:20px;">
            <button class="btn btn-ghost btn-sm" id="res-btn-reset" title="Reset all filters" style="display:inline-flex;align-items:center;gap:4px;">${getSvgIcon('refresh', 14)} Reset</button>
          </div>
        </div>

        <div id="results-grid-container" class="mt-4"></div>
      `;

  const progSelect = document.getElementById('res-filter-prog');
  const classSelect = document.getElementById('res-filter-class');
  const batchSelect = document.getElementById('res-filter-batch');
  const searchInput = document.getElementById('res-filter-search');
  const countChip = document.getElementById('res-count-chip');

  const updateClassOptions = () => {
    const pId = progSelect.value;
    Array.from(classSelect.options).forEach((opt, idx) => {
      if (idx === 0) return;
      const match = !pId || opt.getAttribute('data-prog') === pId;
      opt.style.display = match ? '' : 'none';
    });
    if (pId && classSelect.selectedOptions[0]?.style.display === 'none') {
      classSelect.value = '';
    }
    updateBatchOptions();
  };

  const updateBatchOptions = () => {
    const cId = classSelect.value;
    Array.from(batchSelect.options).forEach((opt, idx) => {
      if (idx === 0) return;
      const match = !cId || opt.getAttribute('data-class') === cId;
      opt.style.display = match ? '' : 'none';
    });
    if (cId && batchSelect.selectedOptions[0]?.style.display === 'none') {
      batchSelect.value = '';
    }
  };

  const renderTable = () => {
    const pId = progSelect.value;
    const cId = classSelect.value;
    const bId = batchSelect.value;
    const q = searchInput.value.toLowerCase().trim();

    const filtered = allData.filter(r => {
      const studentProgId = r.student?.programs?.institutions?.id || r.student?.programs?.institution_id;
      if (pId && studentProgId !== pId) return false;
      if (cId && r.students?.program_id !== cId) return false;
      if (bId && r.students?.batch_id !== bId) return false;
      if (q) {
        const sName = (r.students?.name || '').toLowerCase();
        const eTitle = (r.tests?.title || '').toLowerCase();
        const eType = (r.tests?.test_type || '').toLowerCase();
        if (!sName.includes(q) && !eTitle.includes(q) && !eType.includes(q)) return false;
      }
      return true;
    });

    // Deduplicate by Student + Test, keeping highest EFFECTIVE score only.
    const getEffectivePct = (r) => {
      const rawPct = parseFloat(r.percentage || 0);
      if (r.is_remedial_unlocked && rawPct > 60) return 60;
      return r.effective_score != null ? parseFloat(r.effective_score) : rawPct;
    };
    const mergedResults = new Map();
    filtered.forEach(r => {
      const key = `${r.student_id}_${r.tests?.id}`;
      const existing = mergedResults.get(key);
      if (!existing) {
        mergedResults.set(key, r);
      } else {
        const existingScore = getEffectivePct(existing);
        const currentScore = getEffectivePct(r);
        // If current effective score is higher, or same score but newer submission, take the new one
        if (currentScore > existingScore || (currentScore === existingScore && new Date(r.submitted_at) > new Date(existing.submitted_at))) {
          mergedResults.set(key, r);
        }
      }
    });
    const deduplicated = Array.from(mergedResults.values());
    currentDeduplicatedResults = deduplicated;

    countChip.textContent = `${deduplicated.length} Records (Highest Rate)`;

    document.getElementById('results-grid-container').innerHTML = '';
    if (!deduplicated.length) {
      document.getElementById('results-grid-container').innerHTML = '<div class="text-center text-muted p-5">No submitted results match the selected filters.</div>';
      return;
    }

    new window.DataGrid({
      container: 'results-grid-container',
      data: deduplicated,
      pageSize: 1000,
      hideToolbar: true,
      searchKeys: ['students.name', 'tests.title', 'tests.shell_code', 'tests.test_type', 'students.programs.name', 'students.programs.institutions.name'],
      columns: [
        { key: 'students.programs.institutions.name', label: 'INSTITUTION', sortable: true, render: (v, r) => {
            const raw = r.students?.programs?.institutions?.code || r.students?.programs?.institutions?.name || '—';
            let shortInst = raw;
            if (typeof raw === 'string') {
              const u = raw.toUpperCase();
              if (u.includes('CAKE') || u === 'CEC') shortInst = 'CEC';
              else if (u.includes('TOP') || u.includes('OCCUPATIONAL') || u.includes('OPTIMAL')) shortInst = 'TOP';
            }
            return `<span class="text-muted text-sm" style="font-size:12px;">${escapeHtml(shortInst)}</span>`;
          }
        },
        { key: 'students.programs.name', label: 'PROGRAM', sortable: true, render: (v, r) => `<span class="text-muted text-sm" style="font-size:12px;">${escapeHtml(r.students?.programs?.name || '&mdash;')}</span>` },
        { key: 'students.batches.name', label: 'BATCH', sortable: true, render: (v, r) => `<span class="text-sm fw-600" style="color:var(--clr-text-2); font-size:12px;">${escapeHtml(r.students?.batches?.name || 'Unassigned')}</span>` },
        { key: 'students.name', label: 'STUDENT NAME', sortable: true, render: (v, r) => r.students?.name ? renderSmartStudentName(r.students.name, { style: 'color:var(--clr-text-1); font-size:12px; font-weight:600;' }) : `<span class="fw-600" style="color:var(--clr-text-1); font-size:12px;">&mdash;</span>` },
        {
          key: 'tests.title', label: 'TEST', sortable: true, render: (v, r) => {
            const def = r.tests || {};
            const codeBadge = def.shell_code ? `<span class="badge" style="font-family: 'Inter', sans-serif;font-size: 12px;background:rgba(56,189,248,0.12);color:#38bdf8;border:1px solid rgba(56,189,248,0.3);margin-right:6px;padding:2px 5px;">${escapeHtml(def.shell_code)}</span>` : '';
            return `<div class="d-flex align-items-center flex-wrap gap-1" style="font-size:12px;">${codeBadge}<span class="text-sm fw-600">${def.test_type ? escapeHtml(def.test_type) + ' &mdash; ' : ''}${escapeHtml(def.title || '&mdash;')}</span></div>`;
          }
        },
        {
          key: 'percentage', label: 'RATE', shortLabel: 'RATE', microLabel: 'RATE', sortable: true, render: (v, r) => {
            const rawPct = parseFloat(r.percentage || 0);
            const isRemedial = Boolean(r.is_remedial_unlocked || r.is_remedial);
            const isForgiven = Boolean(r.is_forgiven);
            const effectivePct = isRemedial ? Math.min(rawPct, 60.0) : (r.effective_score != null ? parseFloat(r.effective_score) : rawPct);
            const effectiveGrade = isForgiven ? 'F' : (isRemedial ? 'R' : (r.grade || (typeof getGrade === 'function' ? getGrade(effectivePct) : (effectivePct >= 90 ? 'A' : (effectivePct >= 80 ? 'B' : (effectivePct >= 60 ? 'C' : (effectivePct >= 30 ? 'D' : 'E')))))));
            return `
              <div class="text-center fw-700" style="display:flex;align-items:center;justify-content:center;gap:4px;font-size:12px;">
                <div style="display:flex;align-items:center;gap:4px;" class="text-grade-${effectiveGrade}">
                  <span>${effectivePct.toFixed(1)}%</span>
                </div>
              </div>
            `;
          }
        },
        { key: 'grade', label: 'GRADE', sortable: true, render: (v, r) => {
            const rawPct = parseFloat(r.percentage || 0);
            const isRemedial = Boolean(r.is_remedial_unlocked || r.is_remedial);
            const isForgiven = Boolean(r.is_forgiven);
            const effectivePct = isRemedial ? Math.min(rawPct, 60.0) : (r.effective_score != null ? parseFloat(r.effective_score) : rawPct);
            let displayGrade = r.grade;
            if (isForgiven) {
              displayGrade = 'F';
            } else if (isRemedial) {
              displayGrade = 'R';
            } else if (!displayGrade) {
              displayGrade = typeof getGrade === 'function' ? getGrade(effectivePct) : 'E';
            }
            const gradeSymbol = (displayGrade === 'S' || displayGrade === '★' || effectivePct >= 100) ? '★' : displayGrade;
            return `<div class="text-center"><span class="grade-badge grade-${displayGrade}" style="width:30px;height:30px;font-size: 12px;display:inline-flex;align-items:center;justify-content:center;line-height:1;">${gradeSymbol}</span></div>`;
          }
        },
        {
          key: 'prereq', label: 'PREREQUISITE', sortable: false, render: (v, r) => {
            const def = r.tests || {};
            const prereqId = def.prerequisite_test_id;
            const minScore = Number(def.minimum_required_score) || 60;
            if (!prereqId) return '<div class="text-center"><span class="text-muted text-xs">&mdash;</span></div>';
            const studentPrereqBest = studentBestScoreMap.get(`${r.student_id}_${prereqId}`);
            if (studentPrereqBest != null && studentPrereqBest >= minScore) {
              return `<div class="text-center"><span class="badge badge-success text-xs" style="font-size: 12px;padding:2px 6px;" title="Prerequisite completed (${studentPrereqBest.toFixed(1)}% &ge; ${minScore}%)">Unlocked</span></div>`;
            }
            return `<div class="text-center"><span class="badge badge-danger" style="font-size: 12px;padding:2px 7px;font-weight:600;display:inline-flex;align-items:center;gap:3px;" title="Prerequisite requirement not completed (Required &ge; ${minScore}%)">Locked</span></div>`;
          }
        },
        {
          key: 'score', label: 'PTS', sortable: true, render: (v, r) => {
            const sc = r.score != null ? Math.round(Number(r.score)) : '-';
            const total = r.total_questions != null ? Math.round(Number(r.total_questions)) : '-';
            return `<div class="text-center fw-600"><span class="badge" style="background:rgba(56,189,248,0.12);color:#38bdf8;border:1px solid rgba(56,189,248,0.3);font-size: 12px;padding:2px 8px;">${sc} / ${total}</span></div>`;
          }
        },
        { key: 'submitted_at', label: 'SUBMITTED', sortable: true, render: (v, r) => `<div class="text-center text-muted text-xs">${r.submitted_at ? new Date(r.submitted_at).toLocaleString() : '&mdash;'}</div>` },
        { key: 'actions', label: 'ACTIONS', sortable: false, render: (v, r) => {
           let btns = `<a href="result.html?attempt_id=${r.id}&from=admin" target="_blank" class="btn btn-secondary btn-sm" style="font-size: 12px; padding:3px 8px; display:inline-flex; align-items:center; gap:4px; text-decoration:none;" title="Inspect Result & Answers Breakdown">Result</a>`;
           btns += `<button class="btn btn-ghost btn-sm results-view-profile-btn" data-sid="${r.student_id}" style="font-size: 12px; padding:3px 10px; display:inline-flex; align-items:center; gap:4px;" title="View full student profile">Profile</button>`;
           if (r.is_remedial_unlocked || r.is_remedial) {
             btns += `<button class="btn btn-secondary btn-sm toggle-remedial-btn" data-aid="${r.id}" data-set-remedial="false" style="font-size: 12px; padding:3px 8px; background:rgba(var(--grade-c-rgb),0.15); border:1px solid var(--grade-c); color:var(--grade-c);" title="Revert remedial status (return to normal)">Normal</button>`;
           } else {
             btns += `<button class="btn btn-warning btn-sm toggle-remedial-btn" data-aid="${r.id}" data-set-remedial="true" style="font-size: 12px; padding:3px 8px;" title="Mark this score as Remedial">Remedial</button>`;
           }
           return `<div class="text-center d-flex gap-2 justify-center flex-wrap" style="min-width:180px;">${btns}</div>`;
        } }
      ]
    });
  };

  progSelect.addEventListener('change', () => { updateClassOptions(); renderTable(); });
  classSelect.addEventListener('change', () => { updateBatchOptions(); renderTable(); });
  batchSelect.addEventListener('change', renderTable);
  searchInput.addEventListener('input', renderTable);

  document.getElementById('res-btn-reset')?.addEventListener('click', () => {
    window._filterTestResults = null;
    progSelect.value = '';
    classSelect.value = '';
    batchSelect.value = '';
    searchInput.value = '';
    updateClassOptions();
    loadSection('results');
  });

  document.getElementById('clear-Test-results-btn')?.addEventListener('click', () => {
    window._filterTestResults = null;
    loadSection('results');
  });

  renderTable();

  // Export Gradebook (.xlsx) handler
  document.getElementById('export-gradebook-btn')?.addEventListener('click', () => {
    if (typeof XLSX === 'undefined') {
      showToast('SheetJS library (XLSX) is not loaded.', 'error');
      return;
    }
    const rowsToExport = currentDeduplicatedResults && currentDeduplicatedResults.length > 0 ? currentDeduplicatedResults : allData;
    if (!rowsToExport.length) {
      showToast('No results to export.', 'warning');
      return;
    }
    const exportData = rowsToExport.map(r => {
      const def = r.tests || {};
      const rawPct = Number(r.percentage || r.effective_score || 0);
      const isRemedial = Boolean(r.is_remedial_unlocked || r.is_remedial);
      const isForgiven = Boolean(r.is_forgiven);
      const exportPct = isRemedial ? Math.min(rawPct, 60.0) : (r.effective_score != null ? Number(r.effective_score) : rawPct);
      const exportGrade = isForgiven ? 'F' : (isRemedial ? 'R' : (r.grade || getGrade(exportPct)));
      return {
        'Student Name': r.students?.name || '—',
        'Gender': r.students?.gender ? (r.students.gender === 'female' ? 'Female' : 'Male') : '—',
        'Institution': r.students?.programs?.institutions?.name || '—',
        'Program': r.students?.programs?.name || '—',
        'Batch': r.students?.batches?.name || '—',
        'Test Title': def.title || '—',
        'Test Type': def.test_type || '—',
        'Score': r.score != null ? r.score : '—',
        'Raw Percentage (%)': rawPct != null ? `${rawPct}%` : '—',
        'Effective Percentage (%)': `${exportPct}%`,
        'Grade': exportGrade,
        'Is Remedial': isRemedial ? 'Yes' : 'No',
        'Submitted At': r.submitted_at ? new Date(r.submitted_at).toLocaleString() : '—',
        'Status': r.status || '—'
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Gradebook');
    const filename = `Gradebook_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast(`Exported ${exportData.length} records to ${filename}`, 'success');
  });

  document.getElementById('results-grid-container')?.addEventListener('click', async e => {
    const toggleRemBtn = e.target.closest('.toggle-remedial-btn');
    if (toggleRemBtn) {
      const attemptId = toggleRemBtn.getAttribute('data-aid');
      const targetRemedial = toggleRemBtn.getAttribute('data-set-remedial') === 'true';
      const promptMsg = targetRemedial
        ? 'Mark this score as REMEDIAL (Grade will display with small "R", max score capped at 60%)?'
        : 'Revert this score to NORMAL?';

      if (confirm(promptMsg)) {
        showLoading();
        try {
          await labelAttemptRemedial(attemptId, targetRemedial, 60);
          const record = allData.find(x => x.id === attemptId);
          if (record) {
            record.is_remedial_unlocked = targetRemedial;
            const raw = parseFloat(record.percentage || 0);
            record.effective_score = targetRemedial ? Math.min(raw, 60.0) : raw;
            record.grade = getGrade(record.effective_score);
          }
          renderTable();
          showToast(targetRemedial ? 'Successfully labeled as Remedial.' : 'Remedial status reverted to Normal.', 'success');
        } catch (err) {
          console.error('Failed to toggle remedial:', err);
          showToast('Failed to update remedial status: ' + err.message, 'error');
        } finally {
          hideLoading();
        }
      }
      return;
    }

    const btn = e.target.closest('.results-view-profile-btn');
    if (!btn) return;
    const sid = btn.getAttribute('data-sid');
    if (!sid) return;

    // Collect all currently visible student IDs for batch nav
    const allSids = currentDeduplicatedResults.map(r => r.student_id);
    openStudentProfile(sid, allSids);
  });
}
