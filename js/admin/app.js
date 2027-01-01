import { DataGrid } from './datagrid.js?v=20270101_v735';
import {
  escapeHtml,
  escHtml,
  showToast,
  showLoading,
  hideLoading,
  getGrade,
  calculateGrade,
  getGradeColorByScore,
  getGradeColor,
  TOPSCORE_COLORS,
  isExam,
  isWeeklyExam,
  computeMilestoneExamMastery,
  applyInstitutionTheme
} from '../app.js?v=20270101_v735';
import { detectClassDiscipline, isVocabularyClass, isManualEvaluationClass, resolveTestForm, isDrill, resolveEffectivePrerequisites, getClassSvgIcon, getCertificatePredicateColor, formatTestDisplay } from '../grading.js?v=20270101_v735';
import { getCertificatePredicate } from './exam-rules-engine.js?v=20270101_v735';
import {
  fetchClassTestSettings,
  updateTestPassingScore,
  renderSmartStudentName,
  updateStudentNickname,
  getNicknameCandidateWords,
  adminApplyForgiven,
  logAuditEvent,
  calculateAutoDurationMinutes,
  getLastAdminSyncTs,
  setLastAdminSyncTs
} from '../api.js?v=20270101_v735';
import { getSvgIcon } from '../svg-icons.js?v=20270101_v735';
import { renderEnglishArea } from './english-area.js?v=20270101_v735';
import { renderDriveSheets } from './drive-sheets.js?v=20270101_v735';

if (typeof window !== 'undefined') {
  window.showToast = showToast;
}

// =========================================================
// UNIVERSAL CENTERED LOADING STATE HELPER (Rule 22 / Rule 2.35)
// =========================================================
export function getLoadingStateHtml(message = 'Loading...') {
  const safeMsg = escapeHtml(message || 'Loading...');
  return `
    <div class="topscore-loading-center">
      <div class="spinner"></div>
      <p class="loading-text">${safeMsg}</p>
    </div>
  `;
}
if (typeof window !== 'undefined') {
  window.getLoadingStateHtml = getLoadingStateHtml;
}

// =========================================================
// EXCEL-STYLE TABLE COLUMN RESIZER
// =========================================================
export function makeTableResizable(table, storageKey) {
  const cols = table.querySelectorAll('th');
  let cachedWidths = {};
  try {
    cachedWidths = JSON.parse(localStorage.getItem(storageKey) || '{}');
  } catch (_) {
    cachedWidths = {};
  }

  [].forEach.call(cols, function (col, index) {
    if (cachedWidths[index]) {
      col.style.width = cachedWidths[index];
    }
    const resizer = document.createElement('div');
    resizer.classList.add('col-resizer');
    col.appendChild(resizer);

    let x = 0;
    let w = 0;

    const mouseDownHandler = function (e) {
      x = e.clientX;
      const styles = window.getComputedStyle(col);
      w = parseInt(styles.width, 10);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      resizer.classList.add('active');
      document.addEventListener('mousemove', mouseMoveHandler);
      document.addEventListener('mouseup', mouseUpHandler);
    };

    const mouseMoveHandler = function (e) {
      const dx = e.clientX - x;
      col.style.width = `${w + dx}px`;
    };

    const mouseUpHandler = function () {
      resizer.classList.remove('active');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', mouseMoveHandler);
      document.removeEventListener('mouseup', mouseUpHandler);
      const newWidths = {};
      [].forEach.call(cols, (th, idx) => {
        newWidths[idx] = window.getComputedStyle(th).width;
      });
      localStorage.setItem(storageKey, JSON.stringify(newWidths));
    };

    resizer.addEventListener('mousedown', mouseDownHandler);
  });
}

// =========================================================
// GENERIC GLOBAL TABLE SORTER
// =========================================================
document.addEventListener('click', (e) => {
  const th = e.target.closest('th');
  if (!th) return;
  const table = th.closest('table');
  if (!table) return;

  // Ignore datagrid, explicitly ignored tables, or custom sortable tables
  if (table.classList.contains('datagrid-table') || table.classList.contains('no-sort')) return;
  if (th.classList.contains('sortable') || th.classList.contains('no-sort')) return;

  const text = th.textContent.replace(/▲|▼/g, '').trim().toLowerCase();
  if (!text || text === 'actions' || text === 'action') return;

  const tbody = table.querySelector('tbody');
  if (!tbody) return;

  const tr = th.closest('tr');
  const index = Array.from(tr.children).indexOf(th);

  const isAsc = th.dataset.sortDir !== 'asc';

  // Reset other headers
  table.querySelectorAll('th').forEach(header => {
    if (header !== th) {
      header.dataset.sortDir = '';
      const icon = header.querySelector('.global-sort-icon');
      if (icon) icon.remove();
    }
  });

  th.dataset.sortDir = isAsc ? 'asc' : 'desc';
  let icon = th.querySelector('.global-sort-icon');
  if (!icon) {
    icon = document.createElement('span');
    icon.className = 'global-sort-icon';
    icon.style.fontSize = '12px';
    icon.style.opacity = '0.6';
    icon.style.marginLeft = '4px';
    th.appendChild(icon);
  }
  icon.innerHTML = isAsc ? '&#9650;' : '&#9660;';

  const rows = Array.from(tbody.querySelectorAll('tr'));
  // Filter out empty state rows
  const dataRows = rows.filter(r => !r.querySelector('.empty-state, [colspan]'));
  if (dataRows.length <= 1) return;

  dataRows.sort((a, b) => {
    const tdA = a.children[index];
    const tdB = b.children[index];
    if (!tdA || !tdB) return 0;

    // Dataset sort-val takes precedence over text content
    let valA = tdA.dataset.sortVal !== undefined ? tdA.dataset.sortVal : tdA.textContent.trim();
    let valB = tdB.dataset.sortVal !== undefined ? tdB.dataset.sortVal : tdB.textContent.trim();

    // Try numeric sort first
    const numA = parseFloat(valA.replace(/,/g, ''));
    const numB = parseFloat(valB.replace(/,/g, ''));
    if (!isNaN(numA) && !isNaN(numB) && valA !== '' && valB !== '') {
      valA = numA;
      valB = numB;
    } else {
      valA = String(valA).toLowerCase();
      valB = String(valB).toLowerCase();
    }

    if (valA < valB) return isAsc ? -1 : 1;
    if (valA > valB) return isAsc ? 1 : -1;
    return 0;
  });

  // Re-append sorted rows
  dataRows.forEach(row => tbody.appendChild(row));
});

// Inject global styling for sortable generic headers
const sortableStyle = document.createElement('style');
sortableStyle.textContent = `
  table:not(.datagrid-table) th:not(.no-sort):not(.sortable) {
    cursor: pointer;
    user-select: none;
    transition: background-color 0.2s;
  }
  table:not(.datagrid-table) th:not(.no-sort):not(.sortable):hover {
    background-color: rgba(255,255,255,0.05);
  }
`;
document.head.appendChild(sortableStyle);

// =========================================================
// GENERIC GLOBAL TABLE COLUMN REORDERING
// =========================================================
document.addEventListener('mousedown', (e) => {
  const th = e.target.closest('th');
  if (!th || th.closest('.datagrid-table')) return;
  if (e.target.classList.contains('col-resizer')) return;
  th.setAttribute('draggable', 'true');
});

document.addEventListener('dragstart', (e) => {
  const th = e.target.closest('th');
  if (!th || !th.closest('table:not(.datagrid-table)')) return;
  if (e.target.classList.contains('col-resizer')) {
    e.preventDefault();
    return;
  }
  e.dataTransfer.effectAllowed = 'move';
  const tr = th.closest('tr');
  th.dataset.dragSourceIdx = Array.from(tr.children).indexOf(th);
  th.style.opacity = '0.5';
});

document.addEventListener('dragover', (e) => {
  const th = e.target.closest('th');
  if (!th || !th.closest('table:not(.datagrid-table)')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  th.style.borderLeft = '2px solid var(--clr-primary)';
});

document.addEventListener('dragleave', (e) => {
  const th = e.target.closest('th');
  if (!th || !th.closest('table:not(.datagrid-table)')) return;
  th.style.borderLeft = '';
});

document.addEventListener('dragend', (e) => {
  const th = e.target.closest('th');
  if (!th) return;
  th.style.opacity = '1';
  document.querySelectorAll('th').forEach(t => t.style.borderLeft = '');
});

document.addEventListener('drop', (e) => {
  const th = e.target.closest('th');
  if (!th || !th.closest('table:not(.datagrid-table)')) return;
  e.preventDefault();
  th.style.borderLeft = '';

  const table = th.closest('table');
  const sourceTh = table.querySelector('th[data-drag-source-idx]');
  if (!sourceTh) return;

  const fromIdx = parseInt(sourceTh.dataset.dragSourceIdx, 10);
  sourceTh.removeAttribute('data-drag-source-idx');

  const tr = th.closest('tr');
  const toIdx = Array.from(tr.children).indexOf(th);

  if (fromIdx === toIdx) return;

  if (toIdx > fromIdx) {
    tr.insertBefore(sourceTh, th.nextSibling);
  } else {
    tr.insertBefore(sourceTh, th);
  }

  table.querySelectorAll('tbody tr').forEach(row => {
    const cells = Array.from(row.children);
    if (cells.length > Math.max(fromIdx, toIdx)) {
      const sourceTd = cells[fromIdx];
      const targetTd = cells[toIdx];
      if (toIdx > fromIdx) {
        row.insertBefore(sourceTd, targetTd.nextSibling);
      } else {
        row.insertBefore(sourceTd, targetTd);
      }
    }
  });
});

// =========================================================
// GLOBAL AUTO-RESIZER OBSERVER
// =========================================================
const tableObserver = new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (m.addedNodes) {
      m.addedNodes.forEach(node => {
        if (node.nodeType === 1) {
          const tables = node.tagName === 'TABLE' ? [node] : Array.from(node.querySelectorAll('table:not(.datagrid-table)'));
          tables.forEach(table => {
            if (!table.dataset.resizableInit && table.querySelector('th')) {
              table.dataset.resizableInit = '1';
              setTimeout(() => {
                const sid = table.id || Math.random().toString(36).substring(7);
                makeTableResizable(table, 'global-table-w-' + sid);
              }, 100);
            }
          });
        }
      });
    }
  }
});
tableObserver.observe(document.body, { childList: true, subtree: true });

window.makeTableResizable = makeTableResizable;
window.DataGrid = DataGrid;
window.adminFetchAll = adminFetchAll;
window.adminUpdate = adminUpdate;
window.adminInsert = adminInsert;

export function buildSectionTabBar({ tabs = [], activeId = null, onSelect = null, isStatOnly = false, className = '', extraStyle = '' } = {}) {
  const _esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const count = tabs.length;
  const itemsHtml = tabs.map(tab => {
    const isActive = !isStatOnly && activeId && String(tab.id) === String(activeId);
    const isClickable = !isStatOnly && tab.clickable !== false && !!onSelect;

    let clickAttr = '';
    if (isClickable) {
      if (typeof onSelect === 'string') {
        clickAttr = `onclick="${onSelect}('${tab.id}')"`;
      } else if (typeof onSelect === 'function') {
        const cbKey = '_tabCb_' + Math.random().toString(36).substring(7);
        window[cbKey] = () => onSelect(tab.id);
        clickAttr = `onclick="window['${cbKey}']()"`;
      }
    }

    const activeCls = isActive ? 'active' : '';
    const statCls = (!isClickable && isStatOnly) || tab.clickable === false ? 'is-stat' : '';
    const valHtml = tab.val !== undefined && tab.val !== null ? `<div class="section-tab-val">${tab.val}</div>` : '';
    const titleHtml = tab.title ? `<div class="section-tab-title">${_esc(tab.title)}</div>` : '';
    const lblHtml = tab.label ? `<div class="section-tab-lbl">${_esc(tab.label)}</div>` : '';
    const iconStyle = tab.iconColor ? `style="color:${tab.iconColor};"` : '';
    const iconHtml = tab.icon ? `<div class="section-tab-icon" ${iconStyle}>${tab.icon}</div>` : '';

    return `
      <div class="section-tab ${activeCls} ${statCls}" data-tab-id="${tab.id || ''}" ${clickAttr} ${tab.extraStyle ? `style="${tab.extraStyle}"` : ''}>
        ${iconHtml}
        <div>
          ${valHtml}
          ${titleHtml}
          ${lblHtml}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="section-tab-bar ${className}" data-tabs="${count}" style="--tab-count: ${count}; ${extraStyle}">
      ${itemsHtml}
    </div>
  `;
}
window.buildSectionTabBar = buildSectionTabBar;

export function setTopbarTabs(tabs = [], activeId = null, onSelect = null) {
  const container = document.getElementById('topbar-tabs-container');
  if (!container) return;
  if (!tabs || tabs.length === 0) {
    container.innerHTML = '';
    return;
  }
  const _esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  container.innerHTML = tabs.map(tab => {
    const isActive = activeId && String(tab.id) === String(activeId);
    const isClickable = tab.clickable !== false && !!onSelect;
    let clickAttr = '';
    if (isClickable) {
      if (typeof onSelect === 'string') {
        clickAttr = `onclick="${onSelect}('${tab.id}')"`;
      } else if (typeof onSelect === 'function') {
        const cbKey = '_topbarCb_' + Math.random().toString(36).substring(7);
        window[cbKey] = () => onSelect(tab.id);
        clickAttr = `onclick="window['${cbKey}']()"`;
      }
    }
    const activeCls = isActive ? 'active' : '';
    const statCls = !isClickable ? 'is-stat' : '';
    const extraCls = tab.extraClass ? String(tab.extraClass) : '';
    const label = tab.label || tab.title || '';
    const icon = tab.icon || '';
    const hasVal = tab.val !== undefined && tab.val !== null;
    const badgeHtml = hasVal ? `<span class="topbar-tab-val topbar-tab-badge">${tab.val}</span>` : '';
    return `
      <div class="topbar-tab-card topbar-tab-folder ${activeCls} ${statCls} ${extraCls}" data-tab-id="${tab.id || ''}" ${clickAttr} title="${_esc(label)}">
        <div class="topbar-tab-left">
          ${icon ? `<span class="topbar-tab-icon">${icon}</span>` : ''}
          <span class="topbar-tab-label">${_esc(label)}</span>
        </div>
        ${badgeHtml}
      </div>
    `;
  }).join('');
}
window.setTopbarTabs = setTopbarTabs;

export function setBottomInfobar(leftHtml = '', rightHtml = '', centerHtml = '') {
  const bar = document.getElementById('admin-bottom-infobar');
  if (!bar) return;
  bar.classList.remove('hidden');
  const defaultLeft = `<span style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-body);">TopsCore ABCD System</span>`;
  const defaultRight = `<span style="font-size: 12px; color:#64748b; font-weight:var(--fw-strong);">Status: Operational</span>`;
  const finalLeft = (leftHtml !== null && leftHtml !== undefined && leftHtml !== '') ? leftHtml : (!rightHtml && !centerHtml ? defaultLeft : '');
  const finalRight = (rightHtml !== null && rightHtml !== undefined && rightHtml !== '') ? rightHtml : (!leftHtml && !centerHtml ? defaultRight : '');
  bar.innerHTML = `
    <div class="bottom-infobar-left" id="bottom-infobar-left">${finalLeft}</div>
    ${centerHtml ? `<div class="bottom-infobar-center" id="bottom-infobar-center">${centerHtml}</div>` : ''}
    <div class="bottom-infobar-right" id="bottom-infobar-right">${finalRight}</div>
  `;
}
window.setBottomInfobar = setBottomInfobar;

// =========================================================
// UNIVERSAL ADMIN CONFIRM / PROMPT MODALS (ui-invariants §1.5.1–§1.5.4)
// Replaces all native browser confirm()/prompt() dialogs across Admin Workstation.
// =========================================================
export function showAdminConfirm({
  title = 'CONFIRM ACTION',
  message = 'Are you sure you want to continue?',
  confirmText = 'CONFIRM',
  cancelText = 'CANCEL',
  danger = false
} = {}) {
  return new Promise((resolve) => {
    document.getElementById('tc-admin-confirm-modal')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'tc-admin-confirm-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100500;background:rgba(15,23,42,0.62);display:flex;align-items:center;justify-content:center;padding:20px;';
    const headerBg = danger ? 'var(--grade-e)' : 'var(--hdr-dark)';
    const confirmBg = danger ? 'var(--grade-e)' : 'var(--grade-a)';
    const safeMsg = escapeHtml(String(message || '')).replace(/\\n/g, '\n').replace(/\n/g, '<br>');
    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}" style="width:100%;max-width:460px;border-radius:10px;overflow:hidden;background:var(--admin-surface-card);color:var(--admin-text-main);box-shadow:0 20px 50px rgba(15,23,42,0.35);display:flex;flex-direction:column;border:none;font-family:var(--font-sans,'Inter',sans-serif);">
        <div style="height:40px;min-height:40px;max-height:40px;padding:0 20px;background:${headerBg};color:#FFFFFF;display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;">
          <span style="font-size:16px;font-weight:var(--fw-title);letter-spacing:0.04em;text-transform:uppercase;text-align:left;white-space:nowrap;">${escapeHtml(title)}</span>
          ${getSvgIcon(danger ? 'alert-triangle' : 'info', 16)}
        </div>
        <div style="padding:20px;font-size:12px;font-weight:var(--fw-body);line-height:1.5;color:var(--admin-text-main);text-align:left;max-height:60vh;overflow-y:auto;">${safeMsg}</div>
        <div style="height:60px;min-height:60px;max-height:60px;padding:0 10px;background:var(--admin-surface-subtle);display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;">
          <button type="button" id="tc-ac-cancel" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-e);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;">${escapeHtml(cancelText)}</button>
          <button type="button" id="tc-ac-ok" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:${confirmBg};color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;">${escapeHtml(confirmText)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      else if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });
    overlay.querySelector('#tc-ac-cancel').onclick = () => finish(false);
    overlay.querySelector('#tc-ac-ok').onclick = () => finish(true);
    overlay.querySelector('#tc-ac-ok')?.focus();
  });
}

export function showAdminPrompt({
  title = 'ENTER VALUE',
  message = '',
  defaultValue = '',
  placeholder = '',
  confirmText = 'CONFIRM',
  cancelText = 'CANCEL'
} = {}) {
  return new Promise((resolve) => {
    document.getElementById('tc-admin-prompt-modal')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'tc-admin-prompt-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100500;background:rgba(15,23,42,0.62);display:flex;align-items:center;justify-content:center;padding:20px;';
    const safeMsg = message ? `<div style="font-size:12px;font-weight:var(--fw-body);line-height:1.5;color:var(--admin-text-muted);text-align:left;margin-bottom:10px;">${escapeHtml(String(message)).replace(/\\n/g, '\n').replace(/\n/g, '<br>')}</div>` : '';
    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}" style="width:100%;max-width:460px;border-radius:10px;overflow:hidden;background:var(--admin-surface-card);color:var(--admin-text-main);box-shadow:0 20px 50px rgba(15,23,42,0.35);display:flex;flex-direction:column;border:none;font-family:var(--font-sans,'Inter',sans-serif);">
        <div style="height:40px;min-height:40px;max-height:40px;padding:0 20px;background:var(--hdr-dark);color:#FFFFFF;display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;">
          <span style="font-size:16px;font-weight:var(--fw-title);letter-spacing:0.04em;text-transform:uppercase;text-align:left;white-space:nowrap;">${escapeHtml(title)}</span>
          ${getSvgIcon('edit', 16)}
        </div>
        <div style="padding:20px;display:flex;flex-direction:column;gap:0;max-height:60vh;overflow-y:auto;">
          ${safeMsg}
          <input id="tc-ap-input" type="text" value="${escapeHtml(String(defaultValue ?? ''))}" placeholder="${escapeHtml(placeholder)}" style="width:100%;height:40px;min-height:40px;padding:0 10px;border-radius:10px;border:none;background:var(--admin-surface-subtle);color:var(--admin-text-main);font-size:12px;font-weight:var(--fw-body);outline:none;box-sizing:border-box;box-shadow:inset 0 2px 4px rgba(15,23,42,0.08);" />
        </div>
        <div style="height:60px;min-height:60px;max-height:60px;padding:0 10px;background:var(--admin-surface-subtle);display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;">
          <button type="button" id="tc-ap-cancel" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-e);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;">${escapeHtml(cancelText)}</button>
          <button type="button" id="tc-ap-ok" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-a);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;">${escapeHtml(confirmText)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const inp = overlay.querySelector('#tc-ap-input');
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(null); }
      else if (e.key === 'Enter') { e.preventDefault(); finish(inp ? inp.value : ''); }
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    overlay.querySelector('#tc-ap-cancel').onclick = () => finish(null);
    overlay.querySelector('#tc-ap-ok').onclick = () => finish(inp ? inp.value : '');
    setTimeout(() => { inp?.focus(); inp?.select(); }, 0);
  });
}

if (typeof window !== 'undefined') {
  window.showAdminConfirm = showAdminConfirm;
  window.showAdminPrompt = showAdminPrompt;
}
import {
  adminFetchAll,
  adminInsert,
  adminUpdate,
  adminSoftDelete,
  clearAdminCache,
  cleanStudentName,
  getStudentInitial,
  toLevelLetter,
  autoSyncClassTestsForLevel,
  fetchBatchScheduleMap,
  getBatchScheduleConfig
} from '../api.js?v=20270101_v735';
import { setAdminSession, getAdminSession, clearAdminSession, isTutorRole } from '../session.js?v=20270101_v735';
import { getSupabase } from '../supabase.js?v=20270101_v735';
import { renderStudents as _renderStudentsModule } from './student-management.js?v=20270101_v735';
import { openTestBuilder } from './test-builder.js?v=20270101_v735';
import { renderResults } from './class.js?v=20270101_v735';
import { renderClassTestSessions } from './tests-access.js?v=20270101_v735';
import { renderClassVocabularyAnalytics } from './class-analytics.js?v=20270101_v735';
import { renderVocabularyVault, openTestBuilderModal as openVocabWizard } from './vocab-vault.js?v=20270101_v735';
import { renderBasicEnglishQuestionBank, BASIC_ENGLISH_BANK_QUESTIONS } from './basic-english-bank.js?v=20270101_v735';
import { renderModules } from './modules.js?v=20270101_v735';
import { renderAuditLog, renderSettings, renderDataHealth, renderRecycleBin } from './desk.js?v=20270101_v735';
import { renderExamRules } from './exam-rules.js?v=20270101_v735';
import { renderClassMeetingsAttendance } from './class-attendance.js?v=20270101_v735';
import { openCrudModal, openBulkEditTestsModal } from './crud-modals.js?v=20270101_v735';
import { renderCurriculum } from './curriculum-management.js?v=20270101_v735';
import { renderClassesHub } from './classes-hub.js?v=20270101_v735';
import { renderDashboard } from './admin-deck.js?v=20270101_v735';
import { openStudentFullEdit } from './student-management.js?v=20270101_v735';
import { renderStudentsRegistration } from './student-registration.js?v=20270101_v735';
import { renderAcademicGradebook } from './academic-gradebook.js?v=20270101_v735';

if (typeof window !== 'undefined') {
  window.renderAcademicGradebook = renderAcademicGradebook;
  window.renderStudentsRegistration = renderStudentsRegistration;
  window.openStudentFullEdit = openStudentFullEdit;
  window.renderExamRules = renderExamRules;
  window.handleOpenClassTestBuilder = (classId, className) => {
    const n = (className || '').toLowerCase();
    if (n.includes('vocab') || n.includes('phrase')) {
      openVocabWizard(null, { classId, className, testType: 'VOCAB_MASTERY' });
    } else {
      openTestBuilder(null, classId);
    }
  };
}

    // ——— ABCD Primary Architecture Section Titles ———
    const sectionTitles = {
      dashboard: 'Allocation',
      'english-area': 'English Area',
      organization: 'Board',
      board: 'Board',
      curriculum: 'Curriculum & Level Master',
      'classes-hub': 'Curriculum & Level Master',
      'exam-rules': 'Exam Regulations', 'exam_rules': 'Exam Regulations', 'exam-matrix': 'Exam Regulations',
      'class-hub': 'Class Hub',
      import_ai_tests: 'Import AI Tests',
      institutions: 'Batches', students: 'Students', alumni: 'Alumni', 'import-students': 'Students Registration', 'student-registration': 'Students Registration', 'students-registration': 'Students Registration', 'progress-view': 'Student Progress',
      Classes: 'Curriculum & Classes', classes: 'Classes', class_instances: 'Class Instances', levels: 'Levels', topics: 'Topics', questions: 'Question Bank', vocab_vault: 'Vocabulary Vault', modules: 'Modules (Core Engines)', 'import-questions': 'Import Questions', 'export-questions': 'Export Questions',
      tests: 'Test Analytics', 'test-access': 'Test Access', assignments: 'Assignments & Rosters', results: 'Test Results', recalibrator: 'Test Engine Recalibration', question_types: 'Validation Dictionary',
      audit: 'Activity & Audit Logs', settings: 'Site Settings & Cost Guard', recycle: 'Recycle Bin', health: 'Data Health & Connectivity',
      'drive-sheets': 'Drive & Sheets',
      'class-panel': 'Class Panel'
    };

    // ABCD 4-Domain Mapping
    const sectionDomainMap = {
      dashboard: 'ADMIN', 'english-area': 'ADMIN', organization: 'ADMIN', board: 'ADMIN',
      'classes-hub': 'ADMIN', curriculum: 'ADMIN',
      'exam-rules': 'ADMIN', 'exam_rules': 'ADMIN', 'exam-matrix': 'ADMIN',
      institutions: 'BOARD', students: 'BOARD', alumni: 'BOARD', 'import-students': 'BOARD', 'student-registration': 'BOARD', 'students-registration': 'BOARD', 'progress-view': 'BOARD',
      Classes: 'CLASS', classes: 'CLASS', class_instances: 'CLASS', levels: 'CLASS', topics: 'CLASS', questions: 'CLASS', question_types: 'CLASS', 'import-questions': 'CLASS', 'export-questions': 'CLASS',
      tests: 'CLASS', 'test-access': 'CLASS', assignments: 'CLASS', results: 'CLASS', import_ai_tests: 'CLASS',
      'class-panel': 'CLASS', 'class-hub': 'CLASS',
      audit: 'DATA', settings: 'DATA', recycle: 'DATA', health: 'DATA', recalibrator: 'DATA', modules: 'DATA', vocab_vault: 'DATA', 'drive-sheets': 'DATA'
    };

    // Section alias map to guarantee 100% backward compatibility & resilient routing
    const aliasSectionMap = {
      // Vocabulary Vault
      'vocabulary': 'vocab_vault',
      'vocab': 'vocab_vault',
      'vault': 'vocab_vault',
      'vocab-vault': 'vocab_vault',

      // Settings & System Data
      'system-settings': 'settings',
      'system_settings': 'settings',
      'site-settings': 'settings',
      'desk-settings': 'settings',
      'audit': 'settings',
      'desk-audit': 'settings',
      'health': 'settings',
      'desk-health': 'settings',
      'recycle': 'settings',
      'desk-recycle': 'settings',
      'recalibrator': 'settings',
      'class-recalibrator': 'settings',
      'tests-recalibrator': 'settings',

      // Curriculum & Classes
      'board': 'organization',
      'curriculum': 'classes-hub',
      'class-system': 'classes-hub',
      'discipline-governance': 'classes-hub',
      'exam-rules': 'classes-hub',
      'exam_rules': 'classes-hub',
      'exam-matrix': 'classes-hub',
      'curriculum-org': 'organization',
      'classes': 'class-hub',
      'class': 'class-hub',
      'Classes': 'class-hub',
      'board-Classes': 'class-hub',
      'test-access': 'class-hub',
      'class-panel': 'class-hub',
      'class-detail': 'class-hub',

      // Tests & Analytics
      'tests-hub': 'tests',
      'test-hub': 'tests',
      'test': 'tests',
      'analytics': 'tests',
      'test-analytics': 'tests',
      'import_ai_tests': 'tests',

      // Students
      'student': 'students',
      'progress-view': 'students',
      'academy-students': 'students',

      // Registration
      'academy-import': 'student-registration',
      'import-students': 'student-registration',
      'students-registration': 'student-registration',

      // Batches & Programs
      'batches': 'institutions',
      'batch': 'institutions',
      'programs': 'institutions',
      'program': 'institutions',
      'academy-institutions': 'institutions',
      'academy-programs': 'institutions',
      'academy-batches': 'institutions',

      // Questions & Topics
      'board-bank': 'vocab_vault',
      'board-wordtypes': 'question_types',
      'board-topics': 'topics',
      'board-import': 'vocab_vault',
      'board-export': 'vocab_vault',
      'class-assignments': 'class-hub',
      'tests-assignments': 'class-hub',
      'class-results': 'results',
      'tests-results': 'results',
      'levels': 'class-hub',
      'import-ai-tests': 'tests',
      'question-types': 'question_types',
      'word-types': 'question_types',
      'wordtypes': 'question_types'
    };

    function parseHashRoute(hashStr) {
      let raw = (hashStr || '').replace(/^#\/?/, '').trim();
      if (!raw) return { section: '', subTab: null, params: {} };

      if (raw.startsWith('profile-') || raw.startsWith('dossier-')) {
        return { section: 'profile-student', studentId: raw.replace(/^(profile|dossier)-/, ''), subTab: null, params: {} };
      }

      let sectionPart = raw;
      let queryPart = '';
      if (raw.includes('?')) {
        const parts = raw.split('?');
        sectionPart = parts[0];
        queryPart = parts[1] || '';
      }

      let subTab = null;
      if (sectionPart.includes('/')) {
        const slashParts = sectionPart.split('/');
        sectionPart = slashParts[0];
        subTab = slashParts[1] || null;
      } else if (sectionPart.includes(':')) {
        const colonParts = sectionPart.split(':');
        sectionPart = colonParts[0];
        subTab = colonParts[1] || null;
      }

      const params = {};
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        try {
          const spSearch = new URLSearchParams(window.location.search);
          for (const [k, v] of spSearch.entries()) {
            params[k] = v;
            if ((k === 'tab' || k === 'status') && !subTab) subTab = v;
          }
        } catch (_) {}
      }

      if (queryPart) {
        try {
          const sp = new URLSearchParams(queryPart);
          for (const [k, v] of sp.entries()) {
            params[k] = v;
            if ((k === 'tab' || k === 'status') && !subTab) subTab = v;
          }
        } catch (_) {}
      }

      return { section: sectionPart, subTab, params };
    }

    function applySubRouteState(targetSec, subTab, params = {}, rawSec = '') {
      if (targetSec === 'settings') {
        const tab = (rawSec === 'health' || rawSec === 'desk-health' || rawSec === 'recalibrator' || rawSec === 'class-recalibrator' || rawSec === 'tests-recalibrator') ? 'health'
          : (rawSec === 'audit' || rawSec === 'desk-audit') ? 'audit'
          : (rawSec === 'recycle' || rawSec === 'desk-recycle') ? 'recycle'
          : (subTab || localStorage.getItem('topscore_admin_settings_tab') || 'site');
        window._activeSettingTab = tab;
        try { localStorage.setItem('topscore_admin_settings_tab', tab); } catch(_) {}
      } else if (targetSec === 'class-hub') {
        let tab = (rawSec === 'test-access') ? 'test-sessions'
          : (rawSec === 'tests' || rawSec === 'test-hub') ? 'tests'
          : (rawSec === 'analytics' || subTab === 'analytics') ? 'analytics'
          : (subTab || localStorage.getItem('topscore_admin_class_hub_tab') || 'attendance');
        if (isTutorRole() && (tab === 'tests' || tab === 'analytics')) {
          tab = 'test-sessions';
        }
        window._classHubActiveTab = tab;
        try { localStorage.setItem('topscore_admin_class_hub_tab', tab); } catch(_) {}
        if (params && params.class_id) {
          window._selectedClassId = params.class_id;
          try { localStorage.setItem('topscore_selected_class_id', params.class_id); } catch(_) {}
        }
      } else if (targetSec === 'classes-hub') {
        const isExamRulesAlias = ['exam-rules', 'exam_rules', 'exam-matrix'].includes(rawSec);
        const validTabs = ['CLASSES', 'MASTER_QUOTAS', 'FORMULAS', 'EVALUATIONS_RUBRICS', 'SIMULATOR'];
        const normalizedSub = subTab ? subTab.toUpperCase() : '';
        const tab = isExamRulesAlias
          ? (validTabs.includes(normalizedSub) ? normalizedSub : 'MASTER_QUOTAS')
          : (validTabs.includes(normalizedSub) ? normalizedSub : (window._curriculumActiveTab || localStorage.getItem('topscore_admin_curriculum_tab') || 'CLASSES'));
        window._curriculumActiveTab = tab;
        try { localStorage.setItem('topscore_admin_curriculum_tab', tab); } catch (_) {}
      } else if (targetSec === 'vocab_vault') {
        const tab = subTab || localStorage.getItem('topscore_admin_vault_tab') || 'theme_manager';
        window._activeVaultTab = tab;
        try { localStorage.setItem('topscore_admin_vault_tab', tab); } catch(_) {}
      } else if (targetSec === 'student-registration') {
        const tab = subTab || localStorage.getItem('topscore_admin_student_reg_tab') || 'bulk';
        try { localStorage.setItem('topscore_admin_student_reg_tab', tab); } catch(_) {}
      } else if (targetSec === 'tests') {
        if (params && params.class_id) {
          window._activeTestClassId = params.class_id;
          try { localStorage.setItem('topscore_admin_tests_class_id', params.class_id); } catch(_) {}
        } else if (!window._activeTestClassId) {
          window._activeTestClassId = localStorage.getItem('topscore_admin_tests_class_id') || 'all';
        }
      } else if (targetSec === 'students') {
        if (params && params.program_id) {
          window._filterProgramId = params.program_id;
          try { localStorage.setItem('topscore_selected_program_id', params.program_id); } catch(_) {}
        }
        if (params && params.batch_id) {
          window._filterBatchId = params.batch_id;
          try { localStorage.setItem('topscore_selected_batch_id', params.batch_id); } catch(_) {}
        } else if (!window._filterBatchId) {
          window._filterBatchId = localStorage.getItem('topscore_selected_batch_id') || null;
        }
        const allowedStatuses = ['active', 'inactive', 'alumni', 'all'];
        const targetStatus = (params && params.status && allowedStatuses.includes(params.status)) ? params.status : (subTab && allowedStatuses.includes(subTab) ? subTab : null);
        if (targetStatus) {
          window._filterBatchStatus = targetStatus;
        } else {
          const stored = localStorage.getItem('topscore_student_status_tab');
          window._filterBatchStatus = allowedStatuses.includes(stored) ? stored : 'active';
        }
        try { localStorage.setItem('topscore_student_status_tab', window._filterBatchStatus); } catch(_) {}
      }
    }

    // --- Auth ---
    let session = getAdminSession();
    if (!session) {
      try {
        const params = new URLSearchParams(window.location.search || '');
        const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.|172\.)/i.test(window.location.hostname || '');
        if (isLocal && params.get('autologin') === '1') {
          setAdminSession({ admin_id: 'admin-master', username: 'admin', role: 'admin' });
          session = getAdminSession();
        }
      } catch (_) {}
    }
    try {
      const cleanUrl = new URL(window.location.href);
      if (cleanUrl.searchParams.has('autologin')) {
        cleanUrl.searchParams.delete('autologin');
        window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      }
    } catch (_) {}
    var _tenantRouteMemory = { CEC: null, TOP: null };
    var CEC_ONLY_SECTIONS = new Set(['alumni', 'english-area']);

    if (session) showConsole();

    document.getElementById('admin-login-btn')?.addEventListener('click', async () => {
      const user = document.getElementById('admin-username').value.trim();
      const pass = document.getElementById('admin-password').value;
      if (!user || !pass) { showToast('Please enter credentials.', 'warning'); return; }

      showLoading('Authenticating...');
      try {
        const savedCustomPass = localStorage.getItem('topscore_admin_custom_password');
        const savedTutorPass = localStorage.getItem('topscore_tutor_custom_password');
        const normUser = user.toLowerCase();

        // 1. Primary Check: Master admin credentials (admin / admin123 or custom saved password)
        const isAdminUser = ['admin', 'administrator', 'superadmin', 'mr. top', 'mrtop'].includes(normUser);
        const isMasterAdmin = isAdminUser && (pass === 'admin123' || (savedCustomPass && pass === savedCustomPass));

        if (isMasterAdmin) {
          setAdminSession({ admin_id: 'admin-master', username: user, role: 'admin' });
          hideLoading();
          showToast('Welcome, Administrator!', 'success');
          showConsole();
          return;
        }

        // 1b. Check Tutor Credentials (tutor / tutor123 or custom saved password)
        const isTutorUser = ['tutor', 'guru', 'proctor', 'pengawas'].includes(normUser);
        const isMasterTutor = isTutorUser && (savedTutorPass ? pass === savedTutorPass : pass === 'tutor123');

        if (isMasterTutor) {
          setAdminSession({ admin_id: 'tutor-proctor', username: user, role: 'tutor' });
          hideLoading();
          showToast('Welcome, Tutor! Proctoring Mode Active.', 'success');
          showConsole();
          return;
        }

        // 2. Secondary Check: Supabase Auth (if user provided an email address registered in Supabase)
        if (user.includes('@')) {
          try {
            const sb = await getSupabase();
            const { data, error } = await sb.auth.signInWithPassword({ email: user, password: pass });
            if (!error && data?.user) {
              const userRole = data.user.user_metadata?.role === 'tutor' ? 'tutor' : 'admin';
              setAdminSession({ admin_id: data.user.id, username: user, role: userRole });
              hideLoading();
              showToast(userRole === 'tutor' ? 'Welcome, Tutor! Proctoring Mode Active.' : 'Welcome, Administrator!', 'success');
              showConsole();
              return;
            }
          } catch(authErr) {
            console.warn('Supabase Auth attempt failed:', authErr);
          }
        }

        // Neither matched
        hideLoading();
        showToast('Invalid credentials. Please enter valid Admin or Tutor username and password.', 'error');
      } catch(e) {
        hideLoading();
        console.error('Login flow error:', e);
        showToast(e.message || 'Authentication failed due to an internal error.', 'error');
      }
    });

    document.getElementById('admin-username')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('admin-password')?.focus();
    });

    document.getElementById('admin-password')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('admin-login-btn')?.click();
    });

    document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
      if (window.isProfileDirty) {
        const ok = await showAdminConfirm({
          title: 'UNSAVED CHANGES',
          message: 'You have unsaved changes. Are you sure you want to logout?',
          confirmText: 'LOGOUT',
          danger: true
        });
        if (!ok) return;
      }
      clearAdminSession();
      document.body.classList.remove('role-tutor');
      document.getElementById('admin-console').classList.add('hidden');
      document.getElementById('admin-login-screen').classList.remove('hidden');
    });

    function getAdminEntryInstitution() {
      try {
        const params = new URLSearchParams(window.location.search);
        const p = (params.get('inst') || params.get('tenant') || '').trim().toUpperCase();
        if (p === 'CEC' || p === 'TOP') {
          sessionStorage.setItem('topscore_admin_entry_inst', p);
          return p;
        }
        const stored = (sessionStorage.getItem('topscore_admin_entry_inst') || '').trim().toUpperCase();
        if (stored === 'CEC' || stored === 'TOP') return stored;
      } catch (_) {}
      return null;
    }

    function getActiveTenant() {
      try {
        const params = new URLSearchParams(window.location.search || '');
        const q = (params.get('inst') || params.get('tenant') || '').toUpperCase();
        if (q === 'CEC' || q === 'TOP') return q;
      } catch (_) {}
      const saved = (sessionStorage.getItem('topscore_active_tenant') || '').toUpperCase();
      if (saved === 'CEC' || saved === 'TOP') return saved;
      const entryInst = getAdminEntryInstitution();
      return entryInst === 'TOP' ? 'TOP' : 'CEC';
    }
    window.getActiveTenant = getActiveTenant;

    function isProgramInTenant(progName, instId, tenant) {
      if (!tenant || tenant === 'ALL') return true;
      const p = (progName || '').toLowerCase();
      const isTop = instId === '637fea53-ca64-4e1c-8ff7-6fd4dbdd8260' || p.includes('evnikom') || p.includes('sheraton') || p.includes('tamata');
      return tenant === 'TOP' ? isTop : !isTop;
    }
    window.isProgramInTenant = isProgramInTenant;

    function isClassInTenant(className, tenant) {
      if (!tenant || tenant === 'ALL') return true;
      const c = (className || '').toLowerCase();
      const isTop = c.includes('evnikom') || c.includes('sheraton') || c.includes('tamata');
      return tenant === 'TOP' ? isTop : !isTop;
    }
    window.isClassInTenant = isClassInTenant;

    // (_tenantRouteMemory and CEC_ONLY_SECTIONS declared above before showConsole)

    function getNormalizedTheme() {
      return 'light';
    }

    function runInstantThemeFrame(fn) {
      const root = document.documentElement;
      root.classList.add('theme-switching');
      try {
        fn();
      } finally {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => root.classList.remove('theme-switching'));
        } else {
          root.classList.remove('theme-switching');
        }
      }
    }

    function getTenantStorageKey(tenant) {
      return `topscore_tenant_route_state_${tenant === 'TOP' ? 'TOP' : 'CEC'}`;
    }

    function captureTenantRouteState(tenant) {
      const t = String(tenant || '').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
      if (!_currentSection) return null;
      const area = document.getElementById('admin-content-area');
      const state = {
        section: _currentSection,
        rawSection: window._activeSectionAlias || _currentSection,
        hash: window.location.hash ? window.location.hash.substring(1) : (window._activeSectionAlias || _currentSection),
        programId: window._filterProgramId || null,
        programName: window._selectedProgramName || null,
        batchId: window._filterBatchId || null,
        batchName: window._filterBatchName || null,
        sidebarLabel: window._selectedSidebarLabel || null,
        studentStatus: window._filterBatchStatus || 'active',
        classId: window._selectedClassId || null,
        className: window._selectedClassName || null,
        classHubTab: window._classHubActiveTab || 'attendance',
        curriculumTab: window._curriculumActiveTab || 'CLASSES',
        settingTab: window._activeSettingTab || 'site',
        vaultTab: window._activeVaultTab || 'theme_manager',
        testClassId: window._activeTestClassId || 'all',
        scrollTop: area ? area.scrollTop : 0,
        savedAt: Date.now()
      };
      _tenantRouteMemory[t] = state;
      try {
        const serialized = JSON.stringify(state);
        sessionStorage.setItem(getTenantStorageKey(t), serialized);
        localStorage.setItem(getTenantStorageKey(t), serialized);
      } catch (_) {}
      return state;
    }
    window.captureTenantRouteState = captureTenantRouteState;

    function getTenantRouteState(tenant) {
      const t = String(tenant || '').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
      if (_tenantRouteMemory[t]) return _tenantRouteMemory[t];
      try {
        const raw = sessionStorage.getItem(getTenantStorageKey(t)) || localStorage.getItem(getTenantStorageKey(t));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && parsed.section) {
            _tenantRouteMemory[t] = parsed;
            return parsed;
          }
        }
      } catch (_) {}
      return null;
    }

    function isSectionAllowedForTenant(section, tenant) {
      const sec = String(section || '').toLowerCase();
      if (!sec) return false;
      if (tenant === 'TOP' && CEC_ONLY_SECTIONS.has(sec)) return false;
      return Boolean(
        sectionTitles[sec]
        || ['students', 'class-hub', 'settings', 'vocab_vault', 'drive-sheets', 'classes-hub', 'classes',
            'institutions', 'modules', 'organization', 'board', 'curriculum',
            'dashboard', 'alumni', 'english-area',
            'student-registration', 'tests'].includes(sec)
      );
    }

    function resolveTenantTargetRoute(targetTenant, fromState) {
      const t = targetTenant === 'TOP' ? 'TOP' : 'CEC';
      const saved = getTenantRouteState(t);
      if (saved && isSectionAllowedForTenant(saved.section, t)) {
        return { mode: 'restore', state: saved, section: saved.section, rawSection: saved.rawSection || saved.section };
      }
      const fromSec = fromState?.section || _currentSection || 'dashboard';
      if (t === 'TOP' && CEC_ONLY_SECTIONS.has(fromSec)) {
        return { mode: 'nearest', section: 'students', rawSection: 'students', state: null };
      }
      if (fromSec === 'students' || fromSec === 'class-hub') {
        return { mode: 'nearest', section: fromSec, rawSection: fromSec, state: null };
      }
      const fallbackSec = isSectionAllowedForTenant(fromSec, t) ? fromSec : 'dashboard';
      return { mode: 'nearest', section: fallbackSec, rawSection: fallbackSec, state: null };
    }

    function applyTenantRouteContext(targetTenant, resolved) {
      if (!resolved) return;
      if (resolved.mode === 'restore' && resolved.state) {
        const s = resolved.state;
        window._filterProgramId = s.programId || null;
        window._selectedProgramName = s.programName || null;
        window._filterBatchId = s.batchId || null;
        window._filterBatchName = s.batchName || null;
        window._selectedSidebarLabel = s.sidebarLabel || null;
        window._filterBatchStatus = s.studentStatus || 'active';
        window._selectedClassId = s.classId || null;
        window._selectedClassName = s.className || null;
        window._classHubActiveTab = s.classHubTab || 'attendance';
        window._curriculumActiveTab = s.curriculumTab || 'CLASSES';
        window._activeSettingTab = s.settingTab || 'site';
        window._activeVaultTab = s.vaultTab || 'theme_manager';
        window._activeTestClassId = s.testClassId || 'all';
        try {
          if (s.programId) localStorage.setItem('topscore_selected_program_id', s.programId);
          else localStorage.removeItem('topscore_selected_program_id');
          if (s.programName) localStorage.setItem('topscore_selected_program_name', s.programName);
          else localStorage.removeItem('topscore_selected_program_name');
          if (s.batchId) localStorage.setItem('topscore_selected_batch_id', s.batchId);
          else localStorage.removeItem('topscore_selected_batch_id');
          if (s.classId) localStorage.setItem('topscore_selected_class_id', s.classId);
          else localStorage.removeItem('topscore_selected_class_id');
          if (s.className) localStorage.setItem('topscore_selected_class_name', s.className);
          else localStorage.removeItem('topscore_selected_class_name');
          localStorage.setItem('topscore_admin_class_hub_tab', window._classHubActiveTab);
          localStorage.setItem('topscore_student_status_tab', window._filterBatchStatus);
        } catch (_) {}
      } else {
        // Nearest equivalent: clear tenant-specific entity IDs so sidebar auto-selects targetTenant's first item
        window._filterProgramId = null;
        window._selectedProgramName = null;
        window._filterBatchId = null;
        window._filterBatchName = null;
        window._selectedSidebarLabel = null;
        window._selectedClassId = null;
        window._selectedClassName = null;
        try {
          localStorage.removeItem('topscore_selected_program_id');
          localStorage.removeItem('topscore_selected_program_name');
          localStorage.removeItem('topscore_selected_batch_id');
          localStorage.removeItem('topscore_selected_class_id');
          localStorage.removeItem('topscore_selected_class_name');
        } catch (_) {}
      }
    }

    function applyTenantFilter(tenant, userInitiated = false) {
      const prevTenant = getActiveTenant();
      const normalized = String(tenant || '').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
      if (userInitiated && prevTenant === normalized) {
        return;
      }
      let fromState = null;

      if (userInitiated && prevTenant !== normalized) {
        fromState = captureTenantRouteState(prevTenant);
        if (typeof window.closeRecordDrawer === 'function') window.closeRecordDrawer();
      }

      sessionStorage.setItem('topscore_active_tenant', normalized);
      const activeTheme = getNormalizedTheme();

      // 1. Update body tenant class & unified institutional theme in a single instant frame
      runInstantThemeFrame(() => {
        document.body.classList.remove('tenant-all', 'tenant-cec', 'tenant-top');
        document.body.classList.add(normalized === 'TOP' ? 'tenant-top' : 'tenant-cec');
        document.documentElement.setAttribute('data-institution', normalized);
        document.body.setAttribute('data-institution', normalized);
        document.documentElement.setAttribute('data-theme', activeTheme);
        document.body.setAttribute('data-theme', activeTheme);
        if (typeof applyInstitutionTheme === 'function') {
          applyInstitutionTheme(normalized, activeTheme, 'admin');
        }
      });

      // 2. Update role chip in top header corner
      const topRoleLabel = document.getElementById('sidebar-user-role-label');
      if (topRoleLabel) {
        const span = topRoleLabel.querySelector('.corner-main-label') || topRoleLabel;
        span.textContent = normalized === 'TOP' ? 'TOP ADMIN' : 'CEC ADMIN';
      }

      // 3. Update buttons active state
      const buttons = document.querySelectorAll('.btn-tenant-toggle');
      buttons.forEach(btn => btn.classList.toggle('active', btn.dataset.tenant === normalized));

      // 4. Resolve target route for the destination tenant BEFORE re-rendering sidebar
      let resolved = null;
      if (userInitiated) {
        resolved = resolveTenantTargetRoute(normalized, fromState);
        applyTenantRouteContext(normalized, resolved);
      }

      // 5. Re-render/filter sidebar domains B & C synchronously from memory/cache
      if (window.loadSidebarPrograms) window.loadSidebarPrograms();
      if (window.loadSidebarClasses) window.loadSidebarClasses();

      // 6. Render destination section (last visited or nearest equivalent)
      if (userInitiated && typeof window.loadSection === 'function') {
        const targetSec = resolved?.section || window._currentSection || window._activeSectionAlias || 'dashboard';
        window._isTenantSwitchRender = true;
        Promise.resolve(window.loadSection(targetSec, false)).finally(() => {
          window._isTenantSwitchRender = false;
          if (resolved?.mode === 'restore' && resolved?.state?.scrollTop) {
            const area = document.getElementById('admin-content-area');
            if (area) area.scrollTop = resolved.state.scrollTop;
          }
        });
      }
    }

    function setupTenantSwitcher() {
      const buttons = document.querySelectorAll('.btn-tenant-toggle');
      if (!buttons.length) return;
      const currentTenant = getActiveTenant();
      applyTenantFilter(currentTenant, false);

      buttons.forEach(b => {
        b.onclick = () => {
          const isSingleToggle = Boolean(b.closest('.topbar-tenant-switcher'));
          const clickedTenant = String(b.dataset.tenant || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
          const tenant = isSingleToggle ? (clickedTenant === 'TOP' ? 'CEC' : 'TOP') : clickedTenant;
          applyTenantFilter(tenant, true);
          if (typeof showToast === 'function') {
            showToast(`Institution switched: ${tenant}`, 'info');
          }
        };
      });
    }

    // Global Admin Delegated Click Handler: Click Student Name -> Choose Nickname
    if (typeof document !== 'undefined' && !window._adminNickPickerBound) {
      window._adminNickPickerBound = true;
      document.addEventListener('click', (ev) => {
        const nameEl = ev.target?.closest?.('.smart-student-name.is-nick-editable[data-student-id]');
        if (!nameEl) return;
        const studentId = nameEl.getAttribute('data-student-id');
        const fullName = nameEl.getAttribute('data-full-name') || nameEl.textContent || '';
        const currentNick = (nameEl.getAttribute('data-nickname') || '').trim();
        if (!studentId || !fullName) return;
        ev.stopPropagation();

        const { candidates } = getNicknameCandidateWords(fullName);
        const existing = document.getElementById('admin-nick-picker-modal');
        if (existing) existing.remove();

        // Lightweight anchored popover (zero full-screen dark overlay, zero loading flicker)
        const rect = nameEl.getBoundingClientRect();
        const modal = document.createElement('div');
        modal.id = 'admin-nick-picker-modal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:transparent;';
        const popW = Math.min(340, Math.max(240, window.innerWidth - 20));
        const leftPx = Math.max(10, Math.min(rect.left, window.innerWidth - popW - 10));
        const preferBelow = (window.innerHeight - rect.bottom) >= 140;
        const topStyle = preferBelow
          ? `top:${Math.round(rect.bottom + 4)}px;`
          : `bottom:${Math.round(window.innerHeight - rect.top + 4)}px;`;

        modal.innerHTML = `
          <div id="anp-card" style="position:fixed;left:${Math.round(leftPx)}px;${topStyle}width:${popW}px;background:transparent;border:none;border-radius:10px;overflow:hidden;box-shadow:0 12px 28px rgba(0,0,0,0.28), inset 0 -2px 4px rgba(0,0,0,0.08);display:flex;flex-direction:column;">
            <div style="height:40px;padding:0 10px;background:var(--hdr-dark,#111111);border-radius:10px 10px 0 0;display:flex;align-items:center;justify-content:flex-start;gap:10px;">
              <span style="font-size:14px;font-weight:var(--fw-title,800);text-transform:uppercase;color:#ffffff;white-space:nowrap;overflow:hidden;">Nickname — ${escapeHtml(fullName)}</span>
            </div>
            <div style="padding:10px;background:#ffffff;display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-start;">
              ${candidates.map(c => {
                const isActive = c.word.toLowerCase() === currentNick.toLowerCase();
                return `<button type="button" class="anp-chip" data-word="${escapeHtml(c.word)}" style="height:30px;padding:0 10px;border-radius:10px;border:none;background:${isActive ? '#6b21a8' : 'var(--tier-surface,#f2f2f2)'};color:${isActive ? '#ffffff' : '#141414'};font-size:12px;font-weight:var(--fw-strong,700);cursor:pointer;">${escapeHtml(c.word)}</button>`;
              }).join('')}
            </div>
            <div style="height:60px;padding:0 10px;background:var(--tier-inset,#eef3f6);border-radius:0 0 10px 10px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <button type="button" id="anp-cancel" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-e,#b91c2e);color:#ffffff;font-size:12px;font-weight:var(--fw-strong,700);cursor:pointer;">CLOSE</button>
              <button type="button" id="anp-clear" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--tier-card,#ffffff);color:#141414;font-size:12px;font-weight:var(--fw-strong,700);cursor:pointer;box-shadow:0 3px 8px rgba(0,0,0,0.14);">CLEAR</button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        const close = () => modal.remove();
        modal.querySelector('#anp-cancel')?.addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

        const applyNick = async (word) => {
          const prevNick = currentNick;
          // Optimistic instant DOM update (zero waiting, zero dimming)
          const nodes = Array.from(document.querySelectorAll(`.smart-student-name[data-student-id="${studentId}"]`));
          nodes.forEach(el => el.setAttribute('data-nickname', word || ''));
          if (typeof window.autoFitStudentNames === 'function') window.autoFitStudentNames(document);
          close();
          try {
            await updateStudentNickname(studentId, word || '');
            if (typeof clearAdminCache === 'function') clearAdminCache('students');
            if (typeof showToast === 'function') showToast(word ? `Nickname set to "${word}"` : 'Nickname cleared', 'success');
          } catch (err) {
            // Rollback on failure
            nodes.forEach(el => el.setAttribute('data-nickname', prevNick));
            if (typeof window.autoFitStudentNames === 'function') window.autoFitStudentNames(document);
            if (typeof showToast === 'function') showToast('Failed to update nickname: ' + (err?.message || err), 'error');
          }
        };

        modal.querySelectorAll('.anp-chip').forEach(btn => {
          btn.addEventListener('click', () => applyNick(btn.getAttribute('data-word') || ''));
        });
        modal.querySelector('#anp-clear')?.addEventListener('click', () => applyNick(''));
      });
    }

    function setupThemeSwitcher() {
      const inst = typeof getActiveTenant === 'function' ? getActiveTenant() : 'CEC';
      document.documentElement.setAttribute('data-institution', inst);
      document.body.setAttribute('data-institution', inst);
      document.documentElement.setAttribute('data-theme', 'light');
      document.body.setAttribute('data-theme', 'light');
      document.body.classList.add('theme-light');
      document.body.classList.remove('theme-dark');
      try {
        localStorage.removeItem(`topscore_admin_theme_${inst}`);
        localStorage.removeItem('topscore_theme');
      } catch (_) {}
      if (typeof applyInstitutionTheme === 'function') {
        applyInstitutionTheme(inst, 'light', 'admin');
      }
    }

    async function showConsole() {
      document.getElementById('admin-login-screen').classList.add('hidden');
      document.getElementById('admin-console').classList.remove('hidden');

      const isTutor = isTutorRole();
      document.body.classList.toggle('role-tutor', isTutor);

      const avatarEl = document.querySelector('.admin-user-chip .user-avatar');
      const nameEl = document.querySelector('.admin-user-chip .user-name');
      const roleEl = document.querySelector('.admin-user-chip .user-role');
      const session = getAdminSession();
      if (avatarEl) avatarEl.textContent = isTutor ? 'T' : 'A';
      if (nameEl) nameEl.textContent = "Tutor's Room";
      if (roleEl) roleEl.textContent = isTutor ? 'tutor' : 'admin';

      const topRoleLabel = document.getElementById('sidebar-user-role-label');
      if (topRoleLabel) {
        const span = topRoleLabel.querySelector('.corner-main-label') || topRoleLabel;
        span.textContent = isTutor ? 'TUTOR' : 'ADMIN';
      }

      // Initialize Top Corner Tenant Switcher (ALL | CEC | TOP)
      setupTenantSwitcher();

      // Initialize Low Corner Theme Switcher (Light | Navy)
      setupThemeSwitcher();

      if (window.loadSidebarClasses) window.loadSidebarClasses();
      if (!isTutor && window.loadSidebarPrograms) window.loadSidebarPrograms();

      const rawHash = window.location.hash;
      const parsed = parseHashRoute(rawHash);

      if (isTutor) {
        // Tutors are strictly locked to class-hub (test-sessions or attendance)
        const subTab = (parsed.subTab === 'attendance') ? 'attendance' : 'test-sessions';
        window._classHubActiveTab = subTab;
        try { localStorage.setItem('topscore_admin_class_hub_tab', subTab); } catch (_) {}
        await loadSection('class-hub', true);
        return;
      }

      // 1. If hash is student profile (#profile-studentId)
      if (parsed.section === 'profile-student' && parsed.studentId) {
        const savedSec = localStorage.getItem('topscore_admin_last_section') || sessionStorage.getItem('topscore_admin_last_section') || 'students';
        const bgParsed = parseHashRoute(savedSec);
        const bgTarget = aliasSectionMap[bgParsed.section] || bgParsed.section || 'students';
        applySubRouteState(bgTarget, bgParsed.subTab, bgParsed.params, bgParsed.section);
        await loadSection(bgTarget, true);
        openStudentProfile(parsed.studentId, [], true);
        return;
      }

      // 2. Direct section from URL hash or fallback to last saved section
      const targetSec = aliasSectionMap[parsed.section] || parsed.section;
      const savedSec = localStorage.getItem('topscore_admin_last_section') || sessionStorage.getItem('topscore_admin_last_section');
      const savedParsed = parseHashRoute(savedSec);
      const savedTargetSec = aliasSectionMap[savedParsed.section] || savedParsed.section;

      const activeBootTenant = getActiveTenant();
      const isValidSection = (sec) => Boolean(sec && isSectionAllowedForTenant(sec, activeBootTenant));

      if (isValidSection(targetSec)) {
        applySubRouteState(targetSec, parsed.subTab, parsed.params, parsed.section);
        loadSection(targetSec, true);
      } else if (isValidSection(savedTargetSec)) {
        applySubRouteState(savedTargetSec, savedParsed.subTab, savedParsed.params, savedParsed.section);
        loadSection(savedTargetSec, false);
      } else if (activeBootTenant === 'TOP' && CEC_ONLY_SECTIONS.has(targetSec || savedTargetSec)) {
        loadSection('students', true);
      } else {
        loadSection('tests', true);
      }
    }

    window.addEventListener('hashchange', () => {
      const h = window.location.hash.substring(1);
      const parsed = parseHashRoute(h);
      if (parsed.section === 'profile-student' && parsed.studentId) {
        if (isTutorRole()) {
          showToast('Restricted: Student profile direct access is limited to Class Hub.', 'warning');
          return;
        }
        openStudentProfile(parsed.studentId, [], true);
        return;
      }
      let targetSec = aliasSectionMap[parsed.section] || parsed.section;
      if (getActiveTenant() === 'TOP' && CEC_ONLY_SECTIONS.has(targetSec)) {
        targetSec = 'students';
      }
      if (isTutorRole() && !['class-hub', 'test-access'].includes(targetSec)) {
        showToast('Restricted: Tutor access is limited to Class Hub (Test Sessions & Grades).', 'warning');
        targetSec = 'class-hub';
        if (window.location.hash !== '#class-hub') {
          window.location.hash = '#class-hub';
          return;
        }
      }
      if (targetSec && (targetSec !== _currentSection || window._activeSectionAlias !== parsed.section)) {
        applySubRouteState(targetSec, parsed.subTab, parsed.params, parsed.section);
        loadSection(targetSec, true);
      }
    });

    // Multi-Device Admin Edit Sync (Same-Device BroadcastChannel + Cross-Device Version Stamp)
    (function initAdminMultiDeviceSync() {
      let _lastCheckAt = 0;
      const syncFromRemoteStamp = async () => {
        const now = Date.now();
        if (now - _lastCheckAt < 10000) return;
        _lastCheckAt = now;
        try {
          const sb = await getSupabase();
          if (!sb) return;
          const { data } = await sb
            .from('site_settings')
            .select('key, value')
            .eq('key', 'admin_data_sync_version')
            .maybeSingle();
          if (!data?.value) return;
          const parsed = JSON.parse(data.value);
          if (parsed?.ts && Number(parsed.ts) > getLastAdminSyncTs()) {
            setLastAdminSyncTs(parsed.ts);
            if (typeof clearAdminCache === 'function') {
              clearAdminCache(parsed.table && parsed.table !== 'all' ? parsed.table : null, { skipBroadcast: true });
            }
            if (window._classHubCache) window._classHubCache = {};
            if (_currentSection) {
              window._forceClassHubRefresh = true;
              loadSection(_currentSection, true);
            }
          }
        } catch (_) {}
      };

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('topscore_admin_sync');
          ch.onmessage = (ev) => {
            const msg = ev?.data;
            if (!msg || !msg.ts) return;
            if (Number(msg.ts) > getLastAdminSyncTs()) {
              setLastAdminSyncTs(msg.ts);
              if (typeof clearAdminCache === 'function') {
                clearAdminCache(msg.table && msg.table !== 'all' ? msg.table : null, { skipBroadcast: true });
              }
              if (window._classHubCache) window._classHubCache = {};
              if (_currentSection) {
                window._forceClassHubRefresh = true;
                loadSection(_currentSection, true);
              }
            }
          };
        }
      } catch (_) {}

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          syncFromRemoteStamp();
        }
      });
    })();

    // --- SIDEBAR PROGRAMS & BATCHES LIST INJECTION (DOMAIN B) ---
    async function loadSidebarPrograms(autoSelectProgramId = null, autoSelectBatchId = null) {
      const container = document.getElementById('sidebar-programs-list');
      if (!container) return;

      const formatSidebarBatchLabel = (progName, batchName) => {
        const p = (progName || '').trim();
        const b = (batchName || '').trim();
        if (!b) return p;
        if (b.toLowerCase().startsWith(p.toLowerCase())) return b;
        return `${p} ${b}`;
      };

      const handleSidebarClick = (item, action) => {
        document.querySelectorAll('.admin-nav-item:not(.sidebar-class-item)').forEach(i => i.classList.remove('active'));
        item.classList.add('active');
        action();
      };

      const bindEvents = () => {
        container.querySelectorAll('.sidebar-program-item').forEach(item => {
          if (item._hasClickBound) return;
          item._hasClickBound = true;
          item.addEventListener('click', (e) => {
            handleSidebarClick(e.currentTarget, () => {
              const pid = item.getAttribute('data-program-id');
              const pname = item.getAttribute('data-program-name');
              const bid = item.getAttribute('data-batch-id') || null;
              const bname = item.getAttribute('data-batch-name') || null;
              const label = item.getAttribute('data-sidebar-label') || pname;

              window._filterProgramId = pid;
              window._selectedProgramName = pname;
              window._filterBatchId = bid;
              window._filterBatchName = bname;
              window._selectedSidebarLabel = label;
              window._isAlumniMainPanel = false;
              // User requirement: Always default to Active Students tab when entering student roster
              window._filterBatchStatus = 'active';

              try {
                localStorage.setItem('topscore_student_status_tab', 'active');
                localStorage.setItem('topscore_selected_program_id', pid);
                localStorage.setItem('topscore_selected_program_name', pname);
                if (bid) {
                  localStorage.setItem('topscore_selected_batch_id', bid);
                } else {
                  localStorage.removeItem('topscore_selected_batch_id');
                }

                if (window.history && window.history.replaceState) {
                  const bParam = bid ? `?batch_id=${bid}` : (pid ? `?program_id=${pid}` : '');
                  window.history.replaceState(null, '', `#students${bParam}`);
                }
              } catch(err) {}

              loadSection('students');
            });
          });
        });
      };

      const renderItems = (items) => {
        const currentTenant = getActiveTenant();
        let filteredByTenant = (items || []).filter(it => isProgramInTenant(it.program_name || it.name, it.institution_id, currentTenant));

        // Strictly filter to active batches only per user directive: "bagian ini hnaya tempilkan batch yang aktif saja, uyng tidak aktif sembunyikan"
        const activeItems = filteredByTenant.filter(it => it.is_active !== false);
        // Strictly sort batches/programs alphabetically ascending (A-Z) with numeric support
        activeItems.sort((a, b) => (a.label || a.name || '').localeCompare(b.label || b.name || '', undefined, { numeric: true, sensitivity: 'base' }));

        const alumniItem = document.getElementById('sidebar-alumni-item');
        if (alumniItem) {
          alumniItem.style.display = (currentTenant === 'TOP') ? 'none' : '';
        }
        const englishAreaItem = document.getElementById('sidebar-english-area-item');
        if (englishAreaItem) {
          englishAreaItem.style.display = (currentTenant === 'TOP') ? 'none' : '';
        }

        if (!activeItems || activeItems.length === 0) {
          container.innerHTML = `<div style="padding: 10px; color: var(--clr-text-muted); font-size: 12px;">No active batches.</div>`;
          return;
        }

        const activeBatchId = autoSelectBatchId || window._filterBatchId || localStorage.getItem('topscore_selected_batch_id');
        const activeProgId = autoSelectProgramId || window._filterProgramId || localStorage.getItem('topscore_selected_program_id');

        let matched = null;
        if (activeBatchId) {
          matched = activeItems.find(it => it.batch_id === activeBatchId);
        }
        if (!matched && activeProgId) {
          matched = activeItems.find(it => it.program_id === activeProgId);
        }
        if (!matched && activeItems.length > 0) {
          matched = activeItems[0];
        }

        const isStudentsActive = _currentSection === 'students' || window._activeSectionAlias === 'students';

        let html = `<div class="sidebar-program-group" style="display:flex; flex-direction:column; gap:6px;">`;
        activeItems.forEach(it => {
          const isItemActive = isStudentsActive && matched && (
            (matched.batch_id && it.batch_id === matched.batch_id) ||
            (!matched.batch_id && it.program_id === matched.program_id)
          );
          const activeCls = isItemActive ? 'active' : '';
          const itemTenant = isProgramInTenant(it.program_name, it.institution_id, 'TOP') ? 'TOP' : 'CEC';
          const usersSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="sidebar-svg-icon"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`;
          html += `
            <div class="admin-nav-item sidebar-program-item ${activeCls}"
                 data-program-id="${it.program_id || it.id}"
                 data-batch-id="${it.batch_id || ''}"
                 data-program-name="${escapeHtml(it.program_name || it.name || '')}"
                 data-batch-name="${escapeHtml(it.batch_name || '')}"
                 data-sidebar-label="${escapeHtml(it.label || it.name || '')}"
                 data-tenant="${itemTenant}"
                 data-sub="students">
              <span class="nav-icon">${usersSvg}</span>
              <span>${escapeHtml(it.label || it.name || '')}</span>
            </div>
          `;
        });
        html += `</div>`;
        container.innerHTML = html;
        bindEvents();
        if (typeof window !== 'undefined' && window.sortAllSidebarDomains) {
          window.sortAllSidebarDomains();
        }

        if (matched) {
          window._filterProgramId = matched.program_id;
          window._selectedProgramName = matched.program_name;
          window._filterBatchId = matched.batch_id || null;
          window._filterBatchName = matched.batch_name || null;
          window._selectedSidebarLabel = matched.label;
          try {
            localStorage.setItem('topscore_selected_program_id', matched.program_id);
            localStorage.setItem('topscore_selected_program_name', matched.program_name);
            if (matched.batch_id) {
              localStorage.setItem('topscore_selected_batch_id', matched.batch_id);
            }
          } catch(err) {}
        }
      };

      // 1. Always hydrate immediately & synchronously from memory or localStorage (critical for instant tenant switch)
      let hydratedFromCache = false;
      if (Array.isArray(window._cachedSidebarProgramsItems) && window._cachedSidebarProgramsItems.length > 0) {
        renderItems(window._cachedSidebarProgramsItems);
        hydratedFromCache = true;
      } else {
        try {
          const cached = JSON.parse(localStorage.getItem('topscore_cached_sidebar_programs') || '[]');
          if (Array.isArray(cached) && cached.length > 0) {
            window._cachedSidebarProgramsItems = cached;
            renderItems(cached);
            hydratedFromCache = true;
          }
        } catch(e) {}
      }
      if (!hydratedFromCache && container.firstElementChild) {
        bindEvents();
      }

      // Skip redundant background re-fetch if already fetched within last 60s
      if (hydratedFromCache && window._cachedSidebarProgramsFetchedAt && (Date.now() - window._cachedSidebarProgramsFetchedAt < 60000)) {
        return;
      }

      // 2. Fetch fresh programs and batches from server (stale-while-revalidate)
      try {
        const [programs, batches, students] = await Promise.all([
          adminFetchAll('programs', 'id, name, is_active, institution_id'),
          adminFetchAll('batches', 'id, name, is_active, program_id, current_level_id, deleted_at').catch(() => []),
          adminFetchAll('students', 'id, nis, name, nickname, gender, birth_date, is_active, program_status, deleted_at, level_id, batch_id, program_id, institution_id').catch(() => [])
        ]);

        const validBatches = (batches || []).filter(b => !b.deleted_at);
        const validStudents = (students || []).filter(s => !s.deleted_at && s.is_active !== false && (s.program_status || '').toUpperCase() !== 'INACTIVE' && s.program_status !== 'ALUMNI');
        // Only active batches with at least 1 active non-alumni student per user directive
        const activeBatches = validBatches.filter(b => b.is_active !== false && validStudents.some(s => s.batch_id === b.id));

        // Include active programs that have active batches (or active programs without batches)
        const activePrograms = (programs || []).filter(p => p.is_active !== false && (activeBatches.some(b => b.program_id === p.id) || !validBatches.some(b => b.program_id === p.id)));
        activePrograms.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

        const items = [];
        activePrograms.forEach(prog => {
          const pActiveBatches = activeBatches.filter(b => b.program_id === prog.id);
          if (pActiveBatches.length > 0) {
            // Strictly sort active batches alphabetically ascending (e.g. 132, 133, 134)
            pActiveBatches.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }));
            pActiveBatches.forEach(b => {
              const label = formatSidebarBatchLabel(prog.name, b.name);
              items.push({
                id: `${prog.id}::${b.id}`,
                program_id: prog.id,
                program_name: prog.name,
                institution_id: prog.institution_id || null,
                batch_id: b.id,
                batch_name: b.name,
                label: label,
                is_active: true
              });
            });
          } else if (!validBatches.some(b => b.program_id === prog.id)) {
            items.push({
              id: prog.id,
              program_id: prog.id,
              program_name: prog.name,
              institution_id: prog.institution_id || null,
              batch_id: null,
              batch_name: null,
              label: prog.name,
              is_active: true
            });
          }
        });

        // Strictly sort all items alphabetically ascending
        items.sort((a, b) => (a.label || a.name || '').localeCompare(b.label || b.name || '', undefined, { numeric: true, sensitivity: 'base' }));

        if (items.length > 0) {
          window._cachedSidebarProgramsItems = items;
          window._cachedSidebarProgramsFetchedAt = Date.now();
          try {
            localStorage.setItem('topscore_cached_sidebar_programs', JSON.stringify(items));
          } catch(err) {}
          renderItems(items);
        }
      } catch(err) {
        console.warn('[loadSidebarPrograms] server fetch failed, using cache:', err);
      }
    }
    window.loadSidebarPrograms = loadSidebarPrograms;
    // Call immediately to hydrate sidebar programs with zero delay
    loadSidebarPrograms();

    // --- SIDEBAR CLASSES LIST INJECTION ---
    async function loadSidebarClasses(autoSelectClassId = null) {
      const container = document.getElementById('sidebar-classes-list');
      if (!container) return;

      const handleSidebarClick = (item, action) => {
        document.querySelectorAll('.admin-nav-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');
        action();
      };

      const getSidebarClassMode = (cls) => {
        try {
          const name = String(cls.name || '').toLowerCase();
          const code = String(cls.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
          if (code === 'CAMP-2STORY' || (name.includes('storytelling') && /2nd|level\s*2/i.test(name))) return 'System';
          if (code === 'CAMP-3SPEAK' || (name.includes('speaking') && /3rd|level\s*3/i.test(name))) return 'System';
          const saved = JSON.parse(localStorage.getItem('topscore_class_mode_map') || '{}');
          if (code && saved[code]) return /^system|cbt$/i.test(saved[code]) ? 'System' : 'Manual';
          if (name.includes('basic english') && /1st|level\s*1/i.test(name)) return 'System';
          if (name.includes('vocabulary') && /3rd|level\s*3/i.test(name)) return 'System';
          if (!/camp/i.test(name)) return 'System'; // TOP corporate classes stay individual
        } catch (_) {}
        return 'Manual';
      };

      const bindEvents = () => {
        container.querySelectorAll('.sidebar-class-item').forEach(item => {
          if (item._hasClickBound) return;
          item._hasClickBound = true;
          item.addEventListener('click', (e) => {
            handleSidebarClick(e.currentTarget, () => {
              const cid = item.getAttribute('data-class-id');
              const cname = item.getAttribute('data-class-name');
              window._selectedClassId = cid;
              window._selectedClassName = cname;
              try {
                localStorage.setItem('topscore_selected_class_id', cid);
                localStorage.setItem('topscore_selected_class_name', cname);
              } catch(err) {}
              loadSection('class-hub');
            });
          });
        });
      };

      const renderClasses = (classes) => {
        const currentTenant = getActiveTenant();
        let tenantClasses = (classes || []).filter(cls => isClassInTenant(cls.name, currentTenant) && cls.is_active !== false);
        const sortedClasses = tenantClasses.slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));

        // Panel C (Class) strictly displays System / CBT classes only (Manual classes live in Panel B Batch)
        const systemClasses = sortedClasses.filter(cls => getSidebarClassMode(cls) === 'System');

        let activeId = window._selectedClassId || localStorage.getItem('topscore_selected_class_id');
        if (!systemClasses.some(c => c.id === activeId) && systemClasses.length > 0) {
          activeId = systemClasses[0].id;
          window._selectedClassId = activeId;
          window._selectedClassName = systemClasses[0].name;
          try {
            localStorage.setItem('topscore_selected_class_id', activeId);
            localStorage.setItem('topscore_selected_class_name', systemClasses[0].name);
          } catch(err) {}
        }

        let html = `<div class="sidebar-class-group" style="display:flex; flex-direction:column; gap:6px;">`;
        if (systemClasses.length === 0) {
          html += `<div style="padding: 10px; color: var(--clr-text-muted); font-size: 12px;">No CBT classes found.</div>`;
        } else {
          systemClasses.forEach(cls => {
            const isActive = (activeId === cls.id && (_currentSection === 'class-hub' || window._activeSectionAlias === 'class-hub')) ? 'active' : '';
            const classTenant = isClassInTenant(cls.name, 'TOP') ? 'TOP' : 'CEC';
            const classSvg = (typeof getClassSvgIcon === 'function')
              ? getClassSvgIcon(cls.name, 14, 'currentColor')
              : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="sidebar-svg-icon"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>`;
            html += `
              <div class="admin-nav-item sidebar-class-item ${isActive}" data-class-id="${cls.id}" data-class-name="${escapeHtml(cls.name)}" data-tenant="${classTenant}">
                <span class="nav-icon">${classSvg}</span>
                <span>${escapeHtml(cls.name)}</span>
              </div>
            `;
          });
        }
        html += `</div>`;
        container.innerHTML = html;
        bindEvents();
        if (typeof window !== 'undefined' && window.sortAllSidebarDomains) {
          window.sortAllSidebarDomains();
        }

        if (systemClasses.length > 0 && (!window._selectedClassId || !systemClasses.some(c => c.id === window._selectedClassId))) {
          const selCls = systemClasses.find(c => c.id === activeId) || systemClasses[0];
          window._selectedClassId = selCls.id;
          window._selectedClassName = selCls.name;
          try {
            localStorage.setItem('topscore_selected_class_id', selCls.id);
            localStorage.setItem('topscore_selected_class_name', selCls.name);
          } catch(err) {}
        }
      };

      // 1. Always hydrate immediately & synchronously from memory or localStorage (critical for instant tenant switch)
      let hydratedFromCache = false;
      if (Array.isArray(window._cachedSidebarClassesItems) && window._cachedSidebarClassesItems.length > 0) {
        renderClasses(window._cachedSidebarClassesItems);
        hydratedFromCache = true;
      } else {
        try {
          const cached = JSON.parse(localStorage.getItem('topscore_cached_sidebar_classes') || '[]');
          if (Array.isArray(cached) && cached.length > 0) {
            window._cachedSidebarClassesItems = cached.filter(c => c.is_active !== false);
            renderClasses(window._cachedSidebarClassesItems);
            hydratedFromCache = true;
          }
        } catch(e) {}
      }
      if (!hydratedFromCache && container.firstElementChild) {
        bindEvents();
      }

      // Skip redundant background re-fetch if already fetched within last 60s
      if (hydratedFromCache && window._cachedSidebarClassesFetchedAt && (Date.now() - window._cachedSidebarClassesFetchedAt < 60000)) {
        return;
      }

      // 2. Fetch fresh classes from server (cached via MASTER_TABLES_TTL; cleared via clearAdminCache)
      try {
        const classes = await adminFetchAll('classes', 'id, name, code, level_id, program_id, is_active', { is_active: true });
        if (classes && classes.length > 0) {
          const activeClasses = classes.filter(c => c.is_active !== false);
          activeClasses.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }));
          window._cachedSidebarClassesItems = activeClasses;
          window._cachedSidebarClassesFetchedAt = Date.now();
          try {
            localStorage.setItem('topscore_cached_sidebar_classes', JSON.stringify(activeClasses));
          } catch(err) {}
          renderClasses(activeClasses);
        }
      } catch(err) {
        console.warn('[loadSidebarClasses] server fetch failed, using cache:', err);
      }
    };
    window.loadSidebarClasses = loadSidebarClasses;
    // Call immediately to hydrate sidebar classes with zero delay
    loadSidebarClasses();

    // Automatic Deactivation Safeguard: Batches with 0 active students and Classes with 0 members
    async function syncActiveCohortsAndClasses() {
      try {
        const sb = await getSupabase();
        if (!sb) return;
        const [
          { data: classes },
          { data: students },
          { data: batches },
          { data: classLevels }
        ] = await Promise.all([
          sb.from('classes').select('id, name, code, is_active, program_id, level_id'),
          sb.from('students').select('id, batch_id, level_id, program_id, is_active, program_status, deleted_at'),
          sb.from('batches').select('id, name, is_active, current_level_id, program_id, deleted_at'),
          Promise.resolve(sb.from('class_levels').select('class_id, level_id')).catch(() => ({ data: [] }))
        ]);

        if (!classes || !students || !batches) return;

        const activeStudents = students.filter(s => s.is_active && !s.deleted_at && (s.program_status || '').toUpperCase() !== 'INACTIVE' && s.program_status !== 'ALUMNI');
        const activeBatchIds = new Set(activeStudents.map(s => s.batch_id).filter(Boolean));

        // 1. Check batches: If 0 active non-alumni students and currently is_active = true, deactivate in 1 batch query
        const batchIdsToDeactivate = [];
        for (const b of batches) {
          if (b.deleted_at) continue;
          if (!activeBatchIds.has(b.id) && b.is_active) {
            batchIdsToDeactivate.push(b.id);
            b.is_active = false;
          }
        }
        if (batchIdsToDeactivate.length > 0) {
          await sb.from('batches').update({ is_active: false }).in('id', batchIdsToDeactivate);
        }

        // 2. Classes SSOT: Curriculum classes are permanent academic entities and must remain active.
        // Auto-heal: Ensure all non-deleted curriculum classes remain is_active: true in 1 batch query.
        const classIdsToReactivate = [];
        for (const cls of classes) {
          if (!cls.is_active && !cls.deleted_at) {
            classIdsToReactivate.push(cls.id);
            cls.is_active = true;
          }
        }
        if (classIdsToReactivate.length > 0) {
          await sb.from('classes').update({ is_active: true }).in('id', classIdsToReactivate);
        }
      } catch (e) {
        console.warn('[syncActiveCohortsAndClasses] background check error:', e);
      }
    }
    window.syncActiveCohortsAndClasses = syncActiveCohortsAndClasses;
    // Run periodically / upon init without blocking UI
    setTimeout(syncActiveCohortsAndClasses, 2500);

    window._classHubCache = window._classHubCache || {};

    // ── CLASS HUB (MAIN CONTENT AREA) ──
    async function renderClassFinalExamPanel(container, students) {
      if (!container) return;
      container.innerHTML = typeof getLoadingStateHtml === 'function'
        ? getLoadingStateHtml('Loading Final Exam panel...')
        : '<div class="empty-state"><p style="color:#94a3b8;">Loading Final Exam panel...</p></div>';
      try {
        const sb = await getSupabase();
        const ids = (students || []).map(s => s.id);
        let feMap = {};
        let feActiveRec = null;
        if (sb && ids.length) {
          const [{ data: feRows }, { data: activeSetting }] = await Promise.all([
            sb.from('student_final_examinations')
              .select('student_id, batch_id, examiner_fluency, examiner_pronunciation, examiner_idea, examiner_grammar, examiner_total, tutor_fluency, tutor_grammar, tutor_comprehension, tutor_pronunciation, tutor_total, practice_score, practice_predicate, status')
              .in('student_id', ids),
            sb.from('site_settings')
              .select('key, value')
              .eq('key', 'final_exam_active_session')
              .maybeSingle()
          ]);
          (feRows || []).forEach(r => { feMap[r.student_id] = r; });
          try {
            if (activeSetting?.value) {
              const parsed = JSON.parse(activeSetting.value);
              const ageMs = parsed?.updated_at ? (Date.now() - new Date(parsed.updated_at).getTime()) : 0;
              if (parsed?.status === 'RECORDING' && parsed?.student_id && ageMs < 60 * 60 * 1000) {
                feActiveRec = parsed;
              }
            }
          } catch (_) {}
        }
        const sorted = (students || []).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
        const pClr = (v) => (typeof getGradeColorByScore === 'function'
          ? getGradeColorByScore(Math.round((Number(v || 0) / 25) * 100))
          : '#e2e8f0');
        const tClr = (v) => (typeof getGradeColorByScore === 'function' ? getGradeColorByScore(v) : 'var(--quad-c)');
        const predClr = (p) => (typeof getCertificatePredicateColor === 'function' ? getCertificatePredicateColor(p) : '#94a3b8');

        container.innerHTML = `
          <div class="table-wrap" style="flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;">
            <table class="data-table datagrid-table no-pic" id="class-hub-final-exam-table" style="table-layout:fixed;width:100%;max-width:100%;border-collapse:collapse;font-size:12px !important;">
              <colgroup>
                <col style="width:22%;">
                <col style="width:6%;"><col style="width:6%;"><col style="width:6%;"><col style="width:6%;"><col style="width:7%;">
                <col style="width:6%;"><col style="width:6%;"><col style="width:6%;"><col style="width:6%;"><col style="width:7%;">
                <col style="width:8%;"><col style="width:8%;">
              </colgroup>
              <thead>
                <tr>
                  <th rowspan="2" class="super-hdr super-hdr-identity super-hdr-divider" style="text-align:center;color:var(--admin-header-text, #ffffff);">STUDENT NAME</th>
                  <th colspan="5" class="super-hdr super-hdr-divider" style="text-align:center;color:var(--admin-header-text, #ffffff);">MAIN EXAMINER (MANUAL)</th>
                  <th colspan="5" class="super-hdr super-hdr-divider" style="text-align:center;color:var(--admin-header-text, #ffffff);">SPEAKING TUTOR (AI / DESK)</th>
                  <th colspan="2" class="super-hdr" style="text-align:center;color:var(--admin-header-text, #ffffff);">FINAL PRACTICE</th>
                </tr>
                <tr>
                  <th style="text-align:center;font-weight:400;" title="Fluency & Coherence (25%)">F&amp;C</th>
                  <th style="text-align:center;font-weight:400;" title="Grammar (25%)">GRM</th>
                  <th style="text-align:center;font-weight:400;" title="Vocabulary (25%)">VCB</th>
                  <th style="text-align:center;font-weight:400;" title="Pronunciation (25%)">PRN</th>
                  <th class="super-hdr-divider" style="text-align:center;font-weight:400;" title="Main Examiner Total (60–100)">TOT</th>
                  <th style="text-align:center;font-weight:400;" title="Fluency & Coherence (25%)">F&amp;C</th>
                  <th style="text-align:center;font-weight:400;" title="Grammar (25%)">GRM</th>
                  <th style="text-align:center;font-weight:400;" title="Vocabulary (25%)">VCB</th>
                  <th style="text-align:center;font-weight:400;" title="Pronunciation (25%)">PRN</th>
                  <th class="super-hdr-divider" style="text-align:center;font-weight:400;" title="Speaking Tutor Total (60–100)">TOT</th>
                  <th style="text-align:center;font-weight:400;" title="Final Practice Composite (60–100)">PRACTICE</th>
                  <th style="text-align:center;font-weight:400;" title="Final Practice Predicate">PREDICATE</th>
                </tr>
              </thead>
              <tbody>
                ${sorted.map(st => {
                  const fe = feMap[st.id] || {};
                  const exTot = fe.examiner_total != null && Number(fe.examiner_total) > 0 ? Math.round(fe.examiner_total) : null;
                  const tuTot = fe.tutor_total != null && Number(fe.tutor_total) > 0 ? Math.round(fe.tutor_total) : null;
                  const avg = fe.practice_score != null ? Math.round(Number(fe.practice_score) * 10) / 10 : null;
                  const prd = fe.practice_predicate || (avg != null && typeof getCertificatePredicate === 'function' ? getCertificatePredicate(avg) : null);
                  const inpStyle = 'width:100%;height:20px;line-height:20px;padding:0;text-align:center;background:transparent;border:none;border-radius:0;outline:none;font-weight:400;font-size:12px;';
                  const isRecNow = feActiveRec?.student_id === st.id;
                  const recBadge = isRecNow
                    ? '<span title="Currently recording on Tutor Desk" style="display:inline-block;padding:0 6px;border-radius:10px;background:rgba(239,68,68,0.2);color:var(--grade-e);font-size:12px;font-weight:var(--fw-strong);margin-left:6px;vertical-align:middle;">● REC</span>'
                    : '';
                  const exVal = (v) => (exTot != null && v != null) ? v : '';
                  const nameHtml = typeof renderSmartStudentName === 'function'
                    ? renderSmartStudentName(st.displayName || st.name || '', { nickname: st.nickname || '', studentId: st.id })
                    : escapeHtml(st.name);
                  return `
                    <tr data-student-id="${st.id}">
                      <td class="super-hdr-divider" style="text-align:left;padding:0 8px;">${nameHtml}${recBadge}</td>
                      <td style="text-align:center;"><input type="number" min="0" max="25" placeholder="—" class="ch-fe-inp" data-field="examiner_fluency" value="${exVal(fe.examiner_fluency)}" style="${inpStyle}color:${exTot != null && fe.examiner_fluency != null ? pClr(fe.examiner_fluency) : 'var(--clr-text-3)'};"></td>
                      <td style="text-align:center;"><input type="number" min="0" max="25" placeholder="—" class="ch-fe-inp" data-field="examiner_grammar" value="${exVal(fe.examiner_grammar)}" style="${inpStyle}color:${exTot != null && fe.examiner_grammar != null ? pClr(fe.examiner_grammar) : 'var(--clr-text-3)'};"></td>
                      <td style="text-align:center;"><input type="number" min="0" max="25" placeholder="—" class="ch-fe-inp" data-field="examiner_idea" value="${exVal(fe.examiner_idea)}" style="${inpStyle}color:${exTot != null && fe.examiner_idea != null ? pClr(fe.examiner_idea) : 'var(--clr-text-3)'};"></td>
                      <td style="text-align:center;"><input type="number" min="0" max="25" placeholder="—" class="ch-fe-inp" data-field="examiner_pronunciation" value="${exVal(fe.examiner_pronunciation)}" style="${inpStyle}color:${exTot != null && fe.examiner_pronunciation != null ? pClr(fe.examiner_pronunciation) : 'var(--clr-text-3)'};"></td>
                      <td class="ch-fe-ex-tot super-hdr-divider" style="text-align:center;font-weight:400;color:${exTot != null ? tClr(exTot) : 'var(--clr-text-3)'};">${exTot ?? '—'}</td>
                      <td style="text-align:center;font-weight:400;color:${fe.tutor_fluency != null ? pClr(fe.tutor_fluency) : 'var(--clr-text-3)'};">${fe.tutor_fluency ?? '—'}</td>
                      <td style="text-align:center;font-weight:400;color:${fe.tutor_grammar != null ? pClr(fe.tutor_grammar) : 'var(--clr-text-3)'};">${fe.tutor_grammar ?? '—'}</td>
                      <td style="text-align:center;font-weight:400;color:${fe.tutor_comprehension != null ? pClr(fe.tutor_comprehension) : 'var(--clr-text-3)'};">${fe.tutor_comprehension ?? '—'}</td>
                      <td style="text-align:center;font-weight:400;color:${fe.tutor_pronunciation != null ? pClr(fe.tutor_pronunciation) : 'var(--clr-text-3)'};">${fe.tutor_pronunciation ?? '—'}</td>
                      <td class="super-hdr-divider" style="text-align:center;font-weight:400;color:${tuTot != null ? tClr(tuTot) : 'var(--clr-text-3)'};">${tuTot ?? '—'}</td>
                      <td class="ch-fe-avg" style="text-align:center;font-weight:400;color:${avg != null ? tClr(avg) : 'var(--clr-text-3)'};">${avg ?? '—'}</td>
                      <td class="ch-fe-prd" style="text-align:center;font-weight:400;font-size:12px;color:${prd ? predClr(prd) : 'var(--clr-text-3)'};">${prd ?? '—'}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`;

        const feTbl = container.querySelector('#class-hub-final-exam-table');
        if (feTbl && typeof window.bindDynamicRowMatrix === 'function') {
          window.bindDynamicRowMatrix(container, feTbl, { minRowH: 40, maxRowH: 200 });
        }

        container.querySelectorAll('.ch-fe-inp').forEach(inp => {
          inp.addEventListener('change', async () => {
            const tr = inp.closest('tr');
            const studentId = tr?.dataset?.studentId;
            const st = sorted.find(s => s.id === studentId);
            if (!tr || !studentId || !sb) return;
            const cur = feMap[studentId] || { student_id: studentId, batch_id: st?.batch_id };
            const field = inp.dataset.field;
            const val = inp.value === '' ? 0 : Math.max(0, Math.min(25, Number(inp.value)));
            cur[field] = val;
            inp.style.color = pClr(val);

            const exTot = Number(cur.examiner_fluency || 0) + Number(cur.examiner_pronunciation || 0) + Number(cur.examiner_idea || 0) + Number(cur.examiner_grammar || 0);
            const tuTot = Number(cur.tutor_fluency || 0) + Number(cur.tutor_grammar || 0) + Number(cur.tutor_comprehension || 0) + Number(cur.tutor_pronunciation || 0);
            const hasTu = [cur.tutor_fluency, cur.tutor_grammar, cur.tutor_comprehension, cur.tutor_pronunciation].some(v => v != null);
            const avg = hasTu ? Math.round(((exTot + tuTot) / 2) * 10) / 10 : null;
            const prd = avg != null && typeof getCertificatePredicate === 'function' ? getCertificatePredicate(avg) : null;

            const payload = {
              student_id: studentId,
              batch_id: cur.batch_id || st?.batch_id,
              examiner_fluency: Number(cur.examiner_fluency || 0),
              examiner_pronunciation: Number(cur.examiner_pronunciation || 0),
              examiner_idea: Number(cur.examiner_idea || 0),
              examiner_grammar: Number(cur.examiner_grammar || 0),
              practice_score: avg,
              practice_predicate: prd,
              updated_at: new Date().toISOString()
            };
            const { error } = await sb.from('student_final_examinations').upsert(payload, { onConflict: 'student_id' });
            if (error) {
              showToast('Failed to save: ' + error.message, 'error');
              return;
            }
            feMap[studentId] = { ...cur, examiner_total: exTot, practice_score: avg, practice_predicate: prd };
            const exEl = tr.querySelector('.ch-fe-ex-tot');
            if (exEl) { exEl.textContent = String(exTot); exEl.style.color = tClr(exTot); }
            const avgEl = tr.querySelector('.ch-fe-avg');
            if (avgEl) { avgEl.textContent = avg != null ? String(avg) : '—'; avgEl.style.color = avg != null ? tClr(avg) : '#64748b'; }
            const prdEl = tr.querySelector('.ch-fe-prd');
            if (prdEl) { prdEl.textContent = prd || '—'; prdEl.style.color = prd ? predClr(prd) : '#64748b'; }
            showToast('Main Examiner score saved.', 'success', 1500);
            try {
              if (typeof BroadcastChannel !== 'undefined') {
                const ch = new BroadcastChannel('topscore_exam_session_sync');
                ch.postMessage({ type: 'FINAL_EXAM_UPDATED', studentId, source: 'room', ts: Date.now() });
                ch.close();
              }
            } catch (_) {}
          });
        });

        if (window.setBottomInfobar) {
          window.setBottomInfobar(
            `<span style="font-size:12px;color:#94a3b8;">Main Examiner (Manual) vs Speaking Tutor (AI/Desk) • Pass ≥ 15/25 per pillar</span>`,
            `<button type="button" class="btn btn-secondary btn-sm" onclick="window.renderClassHub(document.getElementById('admin-content-area'))">Refresh</button>`
          );
        }
      } catch (err) {
        container.innerHTML = `<div class="empty-state"><p style="color:var(--grade-e);">Error loading Final Exam panel: ${escapeHtml(err?.message || 'Unknown')}</p></div>`;
      }
    }

    async function renderClassHub(area) {
      window.renderClassHub = renderClassHub;
      window._classHubCache = window._classHubCache || {};

      const currentTenantPre = getActiveTenant();
      if (!window._selectedClassId) {
        try {
          window._selectedClassId = localStorage.getItem('topscore_selected_class_id');
          window._selectedClassName = localStorage.getItem('topscore_selected_class_name') || 'Vocabulary';
        } catch(e) {}
      }

      // Guard: ensure selected class belongs to currentTenant BEFORE checking _classHubCache
      if (window._selectedClassId && currentTenantPre !== 'ALL') {
        let cachedClsList = Array.isArray(window._cachedSidebarClassesItems) ? window._cachedSidebarClassesItems : null;
        if (!cachedClsList) {
          try { cachedClsList = JSON.parse(localStorage.getItem('topscore_cached_sidebar_classes') || '[]'); } catch (_) { cachedClsList = []; }
        }
        if (Array.isArray(cachedClsList) && cachedClsList.length > 0) {
          const curClsObj = cachedClsList.find(c => c.id === window._selectedClassId);
          if (curClsObj && !isClassInTenant(curClsObj.name, currentTenantPre)) {
            const tenantFirst = cachedClsList.find(c => c.is_active !== false && isClassInTenant(c.name, currentTenantPre));
            window._selectedClassId = tenantFirst ? tenantFirst.id : null;
            window._selectedClassName = tenantFirst ? tenantFirst.name : '';
            try {
              if (window._selectedClassId) {
                localStorage.setItem('topscore_selected_class_id', window._selectedClassId);
                localStorage.setItem('topscore_selected_class_name', window._selectedClassName);
              } else {
                localStorage.removeItem('topscore_selected_class_id');
                localStorage.removeItem('topscore_selected_class_name');
              }
            } catch (_) {}
          }
        }
      }

      let classId = window._selectedClassId;
      let className = window._selectedClassName || 'Vocabulary';

      try {
        const breadcrumb = document.getElementById('admin-breadcrumb');
        if (breadcrumb) {
          breadcrumb.innerHTML = `<span style="color:var(--clr-primary); font-weight:var(--fw-strong);">CLASS</span> <span style="color:var(--clr-border); margin:0 0.5rem;">/</span> <span style="color:#cccccc; font-weight:var(--fw-strong);">${escapeHtml(className)}</span>`;
        }

        // Fast in-memory snapshot: reuse already-loaded Class Hub data when switching tabs (0ms, zero re-fetch/clone)
        let cached = classId ? window._classHubCache[classId] : null;
        let isFresh = Boolean(cached && cached.snapshot && !window._forceClassHubRefresh && (Date.now() - cached.timestamp < 120000));
        if (!isFresh && (!area.querySelector('#class-attendance-grid') || area.dataset.currentClassId !== classId)) {
          area.innerHTML = getLoadingStateHtml(`Loading Class Hub for ${className}...`);
        }
        area.dataset.currentClassId = classId || '';

        let allClasses, allTests, allStudents, allPrograms, allBatches, allLevels, allVault = [], allInstitutions, allClassLevels;
        const initialClassId = classId || null;
        if (isFresh) {
          ({ allClasses, allTests, allStudents, allPrograms, allBatches, allLevels, allVault, allInstitutions, allClassLevels } = cached.snapshot);
          if (window._classHubActiveTab === 'test-sessions' && classId) {
            try {
              const sb = await getSupabase();
              if (sb) {
                const { data: freshTests } = await sb
                  .from('tests')
                  .select('id, status, working_duration_minutes, availability_start, availability_end, answer_type, payload')
                  .eq('class_id', classId);
                if (Array.isArray(freshTests) && freshTests.length > 0) {
                  const byId = new Map(freshTests.map(ft => [ft.id, ft]));
                  allTests = (allTests || []).map(t => byId.has(t.id) ? { ...t, ...byId.get(t.id) } : t);
                  cached.snapshot.allTests = allTests;
                }
              }
            } catch (_) {}
          }
        } else {
          window._forceClassHubRefresh = false;
          const testFilters = initialClassId ? { class_id: initialClassId } : {};
          // Fetch master tables + scoped class tests in parallel (deferring vocabulary_vault strictly to vocab classes)
          [allClasses, allTests, allStudents, allPrograms, allBatches, allLevels, allInstitutions, allClassLevels] = await Promise.all([
            adminFetchAll('classes', 'id, name, code, program_id, level_id, is_active').catch(() => []),
            adminFetchAll('tests', 'id, title, category, test_type, test_subtype, shell_code, class_id, level_id, display_order, status, minimum_required_score, prerequisite_test_id, question_order, answer_type, payload, deleted_at, created_at', testFilters).catch(() => []),
            adminFetchAll('students', 'id, nis, name, nickname, gender, birth_date, is_active, program_status, deleted_at, level_id, batch_id, program_id, institution_id').catch(() => []),
            adminFetchAll('programs', 'id, name, is_active, institution_id').catch(() => []),
            adminFetchAll('batches', 'id, name, is_active, program_id, current_level_id, deleted_at').catch(() => []),
            adminFetchAll('levels').catch(() => []),
            adminFetchAll('institutions', 'id, name').catch(() => []),
            adminFetchAll('class_levels', 'class_id, level_id').catch(() => []),
            fetchBatchScheduleMap().catch(() => ({})),
            ...(initialClassId ? [fetchClassTestSettings(initialClassId).catch(() => null)] : [])
          ]);
        }

        const currentTenant = getActiveTenant();
        // Always source classes from the shared cross-tenant cache so switching tenants never sees a single-tenant-filtered snapshot
        const rawAllClasses = await adminFetchAll('classes', 'id, name, code, program_id, level_id, is_active').catch(() => allClasses || []);
        if (currentTenant !== 'ALL') {
          allClasses = (rawAllClasses || []).filter(c => isClassInTenant(c.name, currentTenant));
        } else {
          allClasses = rawAllClasses || [];
        }

        // Filter Panel C Class Hub strictly to CBT / System classes
        const isHubSystemClass = (cls) => {
          if (!cls || cls.is_active === false) return false;
          try {
            const name = String(cls.name || '').toLowerCase();
            const code = String(cls.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
            if (code === 'CAMP-2STORY' || (name.includes('storytelling') && /2nd|level\s*2/i.test(name))) return true;
            if (code === 'CAMP-3SPEAK' || (name.includes('speaking') && /3rd|level\s*3/i.test(name))) return true;
            const saved = JSON.parse(localStorage.getItem('topscore_class_mode_map') || '{}');
            if (code && saved[code]) return /^system|cbt$/i.test(saved[code]);
          } catch (_) {}
          return !isManualEvaluationClass(cls);
        };
        const systemHubClasses = (allClasses || []).filter(isHubSystemClass).sort((a, b) => (a.name || '').localeCompare(b.name || ''));

        if (systemHubClasses.length > 0 && (!classId || !systemHubClasses.some(c => c.id === classId))) {
          window._selectedClassId = systemHubClasses[0].id;
          window._selectedClassName = systemHubClasses[0].name;
          classId = window._selectedClassId;
          className = window._selectedClassName;
          try {
            localStorage.setItem('topscore_selected_class_id', classId);
            localStorage.setItem('topscore_selected_class_name', className);
          } catch(e) {}
        } else if ((!classId || !allClasses.some(c => c.id === classId)) && allClasses && allClasses.length > 0) {
          const sorted = allClasses.slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
          window._selectedClassId = sorted[0].id;
          window._selectedClassName = sorted[0].name;
          classId = window._selectedClassId;
          className = window._selectedClassName;
          try {
            localStorage.setItem('topscore_selected_class_id', classId);
            localStorage.setItem('topscore_selected_class_name', className);
          } catch(e) {}
        }

        const currentClass = (allClasses || []).find(c => c.id === classId) || null;
        const boardClassMap = {};
        (allClasses || []).forEach(c => { boardClassMap[c.id] = c; });

        const classMap = {};
        (allPrograms || []).forEach(c => { classMap[c.id] = c; });
        const instMap = {};
        (allInstitutions || []).forEach(i => { instMap[i.id] = i.name; });
        const levelMap = {};
        (allLevels || []).forEach(l => { levelMap[l.id] = l; });

        const isManualClass = currentClass ? isManualEvaluationClass(currentClass) : false;
        const isCbtClass = !isManualClass;
        const isVocab = isCbtClass && (currentClass ? isVocabularyClass(currentClass) : false);
        const discipline = currentClass ? detectClassDiscipline(currentClass) : 'GENERAL';
        const classLevelId = currentClass?.level_id;
        const classLevelRec = classLevelId ? (allLevels || []).find(l => l.id === classLevelId) : null;
        const detectedLvlMatch = String(currentClass?.code || currentClass?.name || '').match(/(\d+)/);
        const fallbackLvlNum = detectedLvlMatch ? Number(detectedLvlMatch[1]) : null;
        const classLevelNum = (classLevelRec?.level_number != null) ? Number(classLevelRec.level_number) : fallbackLvlNum;
        const isWordsOnlyVocab = isVocab && (classLevelNum === 2 || classLevelNum === 0);
        const isLevel2Vocab = isWordsOnlyVocab;

        // If selected class changed from initialClassId, NEVER reuse initialClassId's cached tests/attempts!
        if (classId && classId !== initialClassId) {
          const newCached = window._classHubCache[classId];
          const newIsFresh = Boolean(newCached && newCached.snapshot && !window._forceClassHubRefresh && (Date.now() - newCached.timestamp < 120000));
          if (newIsFresh) {
            cached = newCached;
            isFresh = true;
            ({ allTests, allStudents, allPrograms, allBatches, allLevels, allVault, allInstitutions, allClassLevels } = cached.snapshot);
          } else {
            isFresh = false;
            const switchedTests = await adminFetchAll('tests', 'id, title, category, test_type, test_subtype, shell_code, class_id, level_id, display_order, status, minimum_required_score, prerequisite_test_id, question_order, answer_type, payload, deleted_at, created_at', { class_id: classId }).catch(() => []);
            allTests = [...(allTests || []).filter(a => a.class_id !== classId), ...(switchedTests || [])];
          }
        }

        // Scoped attempts + conditional vocabulary_vault (vocab classes only) + Storytelling weekly attendance (overview only) in parallel
        const relevantTestIds = (allTests || []).filter(t => t.class_id === classId && !t.deleted_at).map(t => t.id);
        let allAttempts = [];
        const storyWeeklyAttMap = (isFresh && cached.snapshot.storyWeeklyAttMap instanceof Map) ? cached.snapshot.storyWeeklyAttMap : new Map();
        let storyWeeklyAttMax = (isFresh && cached.snapshot.storyWeeklyAttMax) ? cached.snapshot.storyWeeklyAttMax : 26;

        const attemptsPromise = (async () => {
          if (isFresh && Array.isArray(cached.snapshot.allAttempts)) return cached.snapshot.allAttempts;
          if (relevantTestIds.length === 0) return [];
          const CHUNK_SIZE = 80;
          if (relevantTestIds.length <= CHUNK_SIZE) {
            return adminFetchAll('attempts', 'id, student_id, test_id, attempt_number, status, score, correct_count, total_questions, percentage, effective_score, grade, is_best_score, is_forgiven, forgiven_reason, is_manual_override, forgiven_by, forgiven_at, is_remedial_unlocked, created_at, submitted_at, pillars', { test_id: relevantTestIds }).catch(() => []);
          }
          const chunks = [];
          for (let i = 0; i < relevantTestIds.length; i += CHUNK_SIZE) {
            chunks.push(relevantTestIds.slice(i, i + CHUNK_SIZE));
          }
          const chunkResults = await Promise.all(chunks.map(chunk =>
            adminFetchAll('attempts', 'id, student_id, test_id, attempt_number, status, score, correct_count, total_questions, percentage, effective_score, grade, is_best_score, is_forgiven, forgiven_reason, is_manual_override, forgiven_by, forgiven_at, is_remedial_unlocked, created_at, submitted_at, pillars', { test_id: chunk }).catch(() => [])
          ));
          return chunkResults.flat();
        })();

        const vaultPromise = (async () => {
          if (isFresh && Array.isArray(cached.snapshot.allVault)) return cached.snapshot.allVault;
          if (!isVocab) return [];
          const vaultFilters = (classLevelNum != null && !Number.isNaN(classLevelNum)) ? { target_level: classLevelNum } : {};
          return adminFetchAll('vocabulary_vault', 'id, target_level, theme, theme_code, topic, topic_code, word_type, deleted_at', vaultFilters).catch(() => []);
        })();

        const storyAttPromise = (async () => {
          if (isFresh || discipline !== 'STORYTELLING' || !currentClass) return;
          try {
            const sb = await getSupabase();
            const stepClasses = (allClasses || []).filter(c =>
              !c.deleted_at &&
              c.program_id === currentClass.program_id &&
              (!currentClass.level_id || c.level_id === currentClass.level_id)
            );
            const targetClasses = stepClasses.length > 0 ? stepClasses : [currentClass];
            const clsWeekDaysById = new Map();
            let calcWeeklyMax = 0;
            targetClasses.forEach(c => {
              const isV = typeof isVocabularyClass === 'function' ? isVocabularyClass(c) : /vocab|vcb/i.test(c.name || c.code || '');
              const wkDays = isV ? 6 : 5;
              clsWeekDaysById.set(c.id, wkDays);
              calcWeeklyMax += wkDays;
            });
            if (calcWeeklyMax > 0) storyWeeklyAttMax = calcWeeklyMax;
            const targetClassIds = targetClasses.map(c => c.id).filter(Boolean);
            const { data: sessRows } = await sb
              .from('class_sessions')
              .select('id, class_id, session_number')
              .in('class_id', targetClassIds);
            const sessIds = (sessRows || []).map(s => s.id).filter(Boolean);
            if (sessIds.length > 0) {
              const sessWeekById = new Map();
              const perClassFallbackIdx = new Map();
              (sessRows || []).forEach(s => {
                const idx = (perClassFallbackIdx.get(s.class_id) || 0) + 1;
                perClassFallbackIdx.set(s.class_id, idx);
                const sNum = Number(s.session_number || 0) || idx;
                const wkDays = clsWeekDaysById.get(s.class_id) || 5;
                if (sNum > 0) sessWeekById.set(s.id, Math.ceil(sNum / wkDays));
              });
              const attRows = await adminFetchAll('session_attendance', 'session_id, student_id, status', { session_id: sessIds }).catch(() => []);
              (attRows || []).forEach(a => {
                const wk = sessWeekById.get(a.session_id);
                if (!wk || !a.student_id) return;
                if (!storyWeeklyAttMap.has(a.student_id)) storyWeeklyAttMap.set(a.student_id, {});
                const stuWeeks = storyWeeklyAttMap.get(a.student_id);
                if (!stuWeeks[wk]) stuWeeks[wk] = { present: 0, recorded: 0 };
                stuWeeks[wk].recorded++;
                const stUpper = String(a.status || '').toUpperCase();
                if (stUpper === 'PRESENT' || stUpper.startsWith('PRESENT') || stUpper === 'P' || stUpper === 'LATE') stuWeeks[wk].present++;
              });
            }
          } catch (_) {}
        })();

        [allAttempts, allVault] = await Promise.all([attemptsPromise, vaultPromise, storyAttPromise]);

        // Authoritative helpers to determine if a topic or theme contains Phrases (Level 2 is strictly Words-only SSOT)
        const checkTopicHasPhrases = (matchingTasks) => {
          if (isLevel2Vocab) return false;
          return (matchingTasks || []).some(a =>
            a.payload?.is_unified ||
            a.payload?.category === 'phrases' ||
            a.payload?.category === 'unified' ||
            /PHRASE/i.test(a.shell_code || a.title || '')
          );
        };

        const checkThemeHasPhrases = (taskAsmsInTheme) => {
          if (isLevel2Vocab) return false;
          const hasTaskPhrases = (taskAsmsInTheme || []).some(a =>
            a.payload?.is_unified ||
            a.payload?.category === 'phrases' ||
            a.payload?.category === 'unified' ||
            /PHRASE/i.test(a.shell_code || a.title || '')
          );
          if (hasTaskPhrases) return true;
          if (isVocab && classLevelNum === 3) return true;
          return false;
        };

        let classTests = (allTests || []).filter(a => {
          if (a.class_id !== classId) return false;
          if (a.deleted_at) return false;
          // Discipline Gating: Vocabulary tests must not appear in non-vocabulary classes
          if (!isVocab) {
            const shell = String(a.shell_code || '').toUpperCase();
            const title = String(a.title || '').toLowerCase();
            if (shell.includes('-VCB-') || title.includes('vocabulary task') || title.includes('vocabulary exam')) {
              return false;
            }
          }
          return true;
        });

        // Keep all non-deleted tests (both PUBLISHED and DRAFT) in classTests so Class Tests tab always shows Drafts.
        // Status ('published' vs 'draft') only determines whether a test counts toward student scores/progress.

        // Auto Cache-Bust: if cached test array has 0 items for this class, fetch tests scoped strictly to this classId
        if (classTests.length === 0 && classId) {
          const freshTests = await adminFetchAll('tests', 'id, title, category, test_type, test_subtype, shell_code, class_id, level_id, display_order, status, minimum_required_score, prerequisite_test_id, question_order, answer_type, payload, deleted_at, created_at', { class_id: classId }).catch(() => []);
          const freshClassTests = (freshTests || []).filter(a => a.class_id === classId && !a.deleted_at);
          if (freshClassTests.length > 0) {
            allTests = [...(allTests || []).filter(a => a.class_id !== classId), ...freshClassTests];
            classTests = freshClassTests;
          }
        }

        // Self-Healing / Auto-Provisioning: Strictly for Vocabulary classes only!
        if (typeof globalThis !== 'undefined' && currentClass) {
          const _hubCode = String(currentClass.code || '').toUpperCase();
          const _hubName = String(currentClass.name || '');
          const _hubInst = String(currentClass.institutions?.code || '').toUpperCase();
          globalThis.__TOPSCORE_ACTIVE_INSTITUTION__ = (_hubInst === 'TOP' || /^(SHRT|EVNK|TPTC)-/i.test(_hubCode) || /^(Sheraton|Evnikom|Tamata)\b/i.test(_hubName)) ? 'TOP' : 'CEC';
        }
        if (classTests.length === 0 && currentClass && isVocab) {
          if (classLevelNum !== null && classLevelNum !== undefined) {
            const hasVaultData = (allVault || []).some(v => Number(v.target_level) === Number(classLevelNum) && !v.deleted_at);
            if (hasVaultData) {
              try {
                const syncRes = await autoSyncClassTestsForLevel(classLevelNum, {
                  programId: currentClass.program_id,
                  explicitClassId: classId
                });
                if (syncRes && syncRes.synced) {
                  const freshTests = await adminFetchAll('tests', 'id, title, category, test_type, test_subtype, shell_code, class_id, level_id, display_order, status, minimum_required_score, prerequisite_test_id, question_order, answer_type, payload, deleted_at, created_at');
                  if (freshTests && freshTests.length > 0) {
                    allTests = freshTests;
                    classTests = allTests.filter(a => a.class_id === classId);
                  }
                }
              } catch (syncErr) {
                console.warn('[renderClassHub] Auto-provision failed:', syncErr);
              }
            }
          }
        }

        // Helper to accurately identify milestone exams vs tasks (Strict Exam Filter)
        const isWeeklyExam = (asm) => {
          if (!asm) return false;
          const t = String(asm.test_type || asm.type || '').toLowerCase();
          if (t === 'exam') return true;
          if (t === 'quiz') return false;
          const c = String(asm.category || asm.payload?.tier || asm.payload?.category || '').toUpperCase();
          if (c === 'EXAM') return true;
          if (c === 'QUIZ' || c === 'TASK') return false;
          const shell = String(asm.shell_code || asm.payload?.shell_code || '').toUpperCase();
          if (shell.endsWith('-EXAM') || shell.includes('-EXAM-')) return true;
          if (shell.endsWith('-QUIZ') || shell.includes('-QUIZ-')) return false;
          if (shell.endsWith('-TEST') || shell.includes('-TEST-')) return true;
          if (shell.endsWith('-TASK') || shell.includes('-TASK-')) return false;
          return false;
        };
        const isExam = isWeeklyExam;

        // Authoritative helper to distinguish Words vs Phrases attempts (Rule 2.10.2 "Berbeda tapi satu")
        const getAttemptSection = (att) => {
          if (att?.payload?.section === 'phrases' || att?.payload?.subtype === 'phrases' || att?.test_section === 'phrases') return 'phrases';
          if (att?.forgiven_reason && /PHRASES?/i.test(att.forgiven_reason)) return 'phrases';
          if (att?.forgiven_reason && /WORDS?/i.test(att.forgiven_reason)) return 'words';
          const totalQ = Number(att?.total_questions || 0);
          const correctCount = Number(att?.correct_count || att?.score || 0);
          if (totalQ > 0 && totalQ <= 20) return 'phrases';
          if (totalQ > 20) return 'words';
          if (correctCount > 15) return 'words';
          if (correctCount > 0 && correctCount <= 10) return 'phrases';
          return 'words';
        };
        const countedClassTests = classTests.filter(a => String(a.status || '').toLowerCase() === 'published');
        const allClassExams = countedClassTests.filter(isWeeklyExam);
        const totalClassExams = allClassExams.length || 8;
        // Find students that have access to this class's program AND level
        const classProgramId = currentClass?.program_id;
        const programBatches = (allBatches || []).filter(b => b.program_id === classProgramId);

        // Build the set of valid level IDs for this class (class_levels junction table, fallback to class.level_id)
        const classLevelIds = new Set(
          (allClassLevels || [])
            .filter(cl => cl.class_id === classId)
            .map(cl => cl.level_id)
        );
        if (classLevelIds.size === 0 && currentClass?.level_id) {
          classLevelIds.add(currentClass.level_id);
        }

        const classStudents = (allStudents || []).filter(s => {
          if (s.deleted_at) return false;
          const stuStatus = (s.program_status || '').toUpperCase();
          if (s.is_active === false || stuStatus === 'INACTIVE' || stuStatus === 'ALUMNI' || stuStatus === 'COMPLETED' || stuStatus === 'GRADUATED') return false;

          const batchObj = (allBatches || []).find(b => b.id === s.batch_id);
          const batchProgId = batchObj?.program_id;

          // Program must match
          const progMatch = classProgramId && (s.program_id === classProgramId || batchProgId === classProgramId);
          if (!progMatch) return false;

          // Level must match either the student's level_id OR their active batch's current_level_id
          // (prevents active batch students from disappearing if their individual level_id was promoted early).
          if (classLevelIds.size === 0) return true;
          const studentLvlId = s.level_id || null;
          const batchLvlId = batchObj?.current_level_id || null;
          if (!studentLvlId && !batchLvlId) return true; // No level data → include (safe fallback)
          return Boolean((studentLvlId && classLevelIds.has(studentLvlId)) || (batchLvlId && classLevelIds.has(batchLvlId)));
        });

        const activeStudents = classStudents.filter(s => s.is_active !== false);

        const _norm = (v) => String(v || '').toLowerCase();
        const _ALL_THEMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
        const _PHRASE_TYPES = ['expression', 'idiom', 'proverb', 'phrase'];
        const _vaultRows = (allVault || []).filter(v => !v.deleted_at);
        const vaultCountFor = (r, lvlNumber) => {
          const pl = r?.payload || {};
          const isUnified = pl.category === 'unified' || pl.is_unified === true || pl.is_unified_test === true || r?.test_type === 'UNIFIED_TEST';
          const wantPhrases = pl.category === 'phrases';
          // isTest = true when this test is a cumulative Exam/Test (not a topic-level Task)
          const isTest = (r?.category === 'EXAM' || r?.category === 'TEST' || String(r?.test_type).toLowerCase() === 'exam' || (r?.shell_code && (r.shell_code.includes('-TEST') || r.shell_code.includes('-EXAM'))) || r?.test_subtype?.includes('EXAM') || r?.test_subtype?.includes('TEST')) && !pl.topic_code;
          // For cumulative exams, build the full set of themes they cover
          let themes = (pl.themes && Array.isArray(pl.themes) && pl.themes.length > 0) ? pl.themes : null;
          if (!themes && isTest && pl.theme_code) {
            const idx = _ALL_THEMES.indexOf(String(pl.theme_code).toUpperCase());
            themes = idx >= 0 ? _ALL_THEMES.slice(0, idx + 1) : [pl.theme_code];
          }
          return _vaultRows.filter(v => {
            if (Number(v.target_level) !== Number(lvlNumber)) return false;
            const isPhrase = _PHRASE_TYPES.includes(_norm(v.word_type));
            if (!isUnified && wantPhrases !== isPhrase) return false;
            if (isTest) {
              // Cumulative exams: include all words in the themes array (A, A+B, A+B+C, etc.)
              if (themes && !themes.includes(v.theme_code)) return false;
            } else {
              // Tasks: single-theme filter — only words matching this exact theme/topic
              if (pl.theme_code && v.theme_code !== pl.theme_code) return false;
              if (pl.topic_code) {
                const normPlCode = (/^[A-Za-z]/.test(String(pl.topic_code))) ? String(pl.topic_code).toUpperCase() : `${String(pl.theme_code || '').toUpperCase()}${pl.topic_code}`;
                const normVCode = (/^[A-Za-z]/.test(String(v.topic_code))) ? String(v.topic_code).toUpperCase() : `${String(v.theme_code || '').toUpperCase()}${v.topic_code}`;
                if (normVCode !== normPlCode && String(v.topic_code).toUpperCase() !== String(pl.topic_code).toUpperCase()) return false;
              }
            }
            return true;
          }).length;
        };

        // Multiple Choice, Selection, and Recognition are distinct modes; Recognition is strictly for Vocabulary with Vocab Vault.
        const formatAnswerType = (type, isVocabVault = false) => {
          if (!type) return isVocabVault ? 'Recognition' : 'Selection';
          const t = String(type).toLowerCase().replace(/_/g, ' ').trim();
          if (t === 'recognition' || t === 'm2') return 'Recognition';
          if (t === 'multiple choice' || t === 'mc') return 'Multiple Choice';
          if (t === 'selection') return isVocabVault ? 'Recognition' : 'Selection';
          if (t === 'voice match' || t === 'spoken' || t === 'm3') return 'Spoken';
          if (t === 'text match' || t === 'written' || t === 'm4') return 'Written';
          if (t === 'description' || t === 'point & speak' || t === 'm1') return 'Description';
          if (t === 'speech' || t === 'speaking performance' || t === 'm5') return 'Speech';
          if (t === 'monologue' || t === 'storytelling' || t === 'm6') return 'Monologue';
          if (t === 'dialogue' || t === 'roleplay' || t === 'm7') return 'Dialogue';
          if (t === 'interview' || t === 'conversation' || t === 'm8') return 'Interview';
          return t.charAt(0).toUpperCase() + t.slice(1);
        };

        const statusColors = { published: 'badge-success', draft: 'badge-neutral' };
        const isStorytellingClass = Boolean(currentClass && (/storytelling|story/i.test(currentClass.name || '') || /STORY|STR|STT/i.test(currentClass.code || '')));

        // Calculate DataGrid format for Tests (Rich/Detailed)
        window._classHubRecords = {};
        const testsGridData = classTests.map(r => {
          window._classHubRecords[r.id] = r;
          const programName = (r?.program_id && classMap[r.program_id]?.name) ? classMap[r.program_id].name : 'All Programs';
          const boardName = (r?.class_id && boardClassMap[r.class_id]?.name) || r?.classes?.name || '—';
          const lvlObj = (r?.level_id && levelMap[r.level_id]) || r?.levels;
          const lvlNum = lvlObj?.level_number != null ? lvlObj.level_number : (currentClass?.level_id && levelMap[currentClass.level_id]?.level_number != null ? levelMap[currentClass.level_id].level_number : 1);
          const cleanLvlNum = lvlNum != null ? lvlNum : 1;
          const levelDisplay = window.toLevelLetter ? window.toLevelLetter(cleanLvlNum) : (cleanLvlNum === 0 ? 'LVL 0' : 'LVL ' + cleanLvlNum);
          const effectivePrereq = resolveEffectivePrerequisites(r, classTests);
          const prereqMode = effectivePrereq.mode;
          const prereqManualId = r?.prerequisite_test_id || r?.prerequisite_id || '';
          const prereqTitle = effectivePrereq.prerequisites
            .map(p => p.shell_code || p.title || p.name || '')
            .filter(Boolean)
            .join(' + ');

          const title = r?.title || r?.display_name || r?.name || 'Untitled';
          const status = r?.status || r?.test_type || 'draft';
          const TestCategory = (r?.category || r?.test_type || 'Task');

          const isTellMeExam = String(r?.title || '').toLowerCase().includes('tell me') || String(r?.shell_code || '').toUpperCase().includes('1BSC-A') || String(r?.shell_code || '').toUpperCase().includes('1BAS-A');
          const isBasicSelectionExam = String(r?.shell_code || '').toUpperCase().includes('1BSC-B') || String(r?.shell_code || '').toUpperCase().includes('1BAS-B') || String(r?.test_subtype || '').toUpperCase() === 'BASIC_ENGLISH_SELECTION_EXAM';
          const rawAns = isTellMeExam
            ? 'description'
            : (isBasicSelectionExam
              ? 'selection'
              : (r?.answer_type || r?.payload?.answer_type || r?.payload?.module_key || (isBasicEnglishClass ? 'selection' : 'spoken')));
          const isPhrase = r?.payload?.category === 'phrases'
            || r?.test_subtype?.includes('PHRASE')
            || (r?.shell_code && r.shell_code.includes('PHRASE'))
            || String(r?.title || '').toLowerCase().includes('phrase');
          const isUnified = r?.payload?.category === 'unified'
            || r?.test_subtype?.includes('UNIFIED')
            || (r?.shell_code && r.shell_code.includes('UNIFIED'))
            || String(r?.title || '').toLowerCase().includes('words & phrases');
          const category = isPhrase ? 'phrases' : (isUnified ? 'unified' : 'words');

          const minScore = r?.minimum_required_score || 60;
          const _isDyn = !!(r?.payload && r.payload.is_dynamic_shell) || r?.is_dynamic_shell === true;
          // For Basic English Description exams: treat as non-dynamic to avoid vault count bleed
          const _isDescriptionDyn = _isDyn && (isTellMeExam || String(r?.answer_type || r?.payload?.answer_type || '').toLowerCase() === 'description');
          const _vaultQ = (_isDyn && !_isDescriptionDyn) ? vaultCountFor(r, cleanLvlNum) : 0;
          const qCount = r?.total_questions || r?.payload?.total_questions || (r?.test_type === 'exam' ? 120 : 40);
          const effectiveQCount = (_isDyn && !_isDescriptionDyn) ? _vaultQ : qCount;

          // Repetitions & Per-Component Answer Mode Resolution (DECISION-084 / Rule 2.4.1)
          let parsedClassSettings = null;
          try {
            const cachedSettings = (typeof window !== 'undefined' && window.localStorage) ? window.localStorage.getItem(`topscore_test_settings_${classId}`) : null;
            if (cachedSettings) {
              parsedClassSettings = JSON.parse(cachedSettings);
            }
          } catch (_) {}
          const classTaskReps = parsedClassSettings?.taskRepetitions ? Number(parsedClassSettings.taskRepetitions) : null;
          const isExamTest = String(r?.category || r?.test_type || '').toLowerCase().includes('exam') || String(r?.title || '').toLowerCase().includes('exam');
          const repetitions = isExamTest ? 1 : Math.max(1, parseInt(r?.payload?.task_repetitions || r?.required_repetitions || classTaskReps, 10) || 3);

          const rawWordsAns = r?.payload?.words_answer_type || r?.payload?.wordsAnswerType
            || (isExamTest ? parsedClassSettings?.wordsExamAnswer : parsedClassSettings?.wordsTaskAnswer)
            || rawAns;
          const rawPhrasesAns = r?.payload?.phrases_answer_type || r?.payload?.phrasesAnswerType
            || (isExamTest ? parsedClassSettings?.phrasesExamAnswer : parsedClassSettings?.phrasesTaskAnswer)
            || rawAns;

          // Words vs Phrases Count Calculation
          const isVocab = typeof isVocabularyClass === 'function' ? isVocabularyClass(currentClass) : true;
          const isWordsOnlyClass = cleanLvlNum === 0 || cleanLvlNum === 2 || /^(SHRT|EVNK|TPTC)-VOCAB/i.test(currentClass?.code || '') || /^(SHRT|EVNK|TPTC)-VCB/i.test(r?.shell_code || '');
          let wordsCount = 0;
          let phrasesCount = 0;
          if (isWordsOnlyClass) {
            wordsCount = effectiveQCount;
            phrasesCount = 0;
          } else if (isPhrase) {
            wordsCount = 0;
            phrasesCount = effectiveQCount;
          } else if (isUnified) {
            wordsCount = Number(r?.payload?.words_count) || Math.round(effectiveQCount * 0.8);
            phrasesCount = Number(r?.payload?.phrases_count) || (effectiveQCount - wordsCount);
          } else {
            wordsCount = effectiveQCount;
            phrasesCount = 0;
          }

          // Real-time dynamic per-category & cumulative duration calculation (SSOT DECISION-062/063):
          const wordsPace = isExamTest ? parsedClassSettings?.wordsExamPace : parsedClassSettings?.wordsTaskPace;
          const phrasesPace = isExamTest ? parsedClassSettings?.phrasesExamPace : parsedClassSettings?.phrasesTaskPace;

          const savedWordsDur = Number(r?.payload?.words_duration_minutes || r?.payload?.wordsDurationMinutes || 0);
          const savedPhrasesDur = Number(r?.payload?.phrases_duration_minutes || r?.payload?.phrasesDurationMinutes || 0);
          const manualDur = Number(r?.working_duration_minutes || r?.payload?.working_duration_minutes || r?.time_limit_minutes || 0);

          let wordsTimeLimit = 0;
          let phrasesTimeLimit = 0;
          if (isVocab && wordsCount > 0) {
            wordsTimeLimit = savedWordsDur > 0
              ? savedWordsDur
              : calculateAutoDurationMinutes(wordsCount, rawWordsAns, 'words', wordsPace);
          }
          if (isVocab && phrasesCount > 0) {
            phrasesTimeLimit = savedPhrasesDur > 0
              ? savedPhrasesDur
              : calculateAutoDurationMinutes(phrasesCount, rawPhrasesAns, 'phrases', phrasesPace);
          }

          let timeLimit = 0;
          if (isVocab && isUnified && wordsCount > 0 && phrasesCount > 0) {
            timeLimit = wordsTimeLimit + phrasesTimeLimit;
          } else {
            timeLimit = manualDur > 0
              ? manualDur
              : (effectiveQCount > 0
                  ? calculateAutoDurationMinutes(effectiveQCount, rawAns, category)
                  : Math.floor((r?.time_limit_seconds || 3600) / 60));
            if (isVocab && wordsCount > 0 && phrasesCount === 0) wordsTimeLimit = timeLimit;
            if (isVocab && phrasesCount > 0 && wordsCount === 0) phrasesTimeLimit = timeLimit;
          }

          const wordsPerQSec = (isVocab && wordsCount > 0)
            ? (Number(r?.payload?.words_pace_seconds || r?.payload?.wordsPaceSeconds || wordsPace) > 0
                ? Number(r?.payload?.words_pace_seconds || r?.payload?.wordsPaceSeconds || wordsPace)
                : (wordsTimeLimit > 0 ? Math.round((wordsTimeLimit * 60) / wordsCount) : (String(rawWordsAns).toLowerCase() === 'written' ? 15 : 10)))
            : 0;
          const phrasesPerQSec = (isVocab && phrasesCount > 0)
            ? (Number(r?.payload?.phrases_pace_seconds || r?.payload?.phrasesPaceSeconds || phrasesPace) > 0
                ? Number(r?.payload?.phrases_pace_seconds || r?.payload?.phrasesPaceSeconds || phrasesPace)
                : (phrasesTimeLimit > 0 ? Math.round((phrasesTimeLimit * 60) / phrasesCount) : (String(rawPhrasesAns).toLowerCase() === 'selection' ? 10 : 20)))
            : 0;

          return {
            id: r?.id || '',
            title,
            programName,
            classBoard: boardName,
            level: levelDisplay,
            order: r?.display_order ?? r?.order_index ?? 1,
            prereq: prereqTitle,
            prereqMode,
            prereqManualId,
            answerType: formatAnswerType(rawAns, isVocab && _isDyn),
            wordsAnswerType: (isVocab && wordsCount > 0) ? formatAnswerType(rawWordsAns, isVocab && _isDyn) : '—',
            phrasesAnswerType: (isVocab && phrasesCount > 0) ? formatAnswerType(rawPhrasesAns, isVocab && _isDyn) : '—',
            questionOrder: (String(r?.question_order || r?.payload?.question_order || 'random').toLowerCase() === 'sequential') ? 'Seq' : 'Random',
            remMode: (isExamTest && !isStorytellingClass && (isVocab || parsedClassSettings?.wordsRemedialAnswer)) ? (() => {
              const wM = formatAnswerType(parsedClassSettings?.wordsRemedialAnswer || 'written', isVocab && _isDyn);
              const pM = formatAnswerType(parsedClassSettings?.phrasesRemedialAnswer || 'written', isVocab && _isDyn);
              return (phrasesCount > 0 && wM !== pM) ? `${wM} / ${pM}` : wM;
            })() : '—',
            remPace: (isExamTest && !isStorytellingClass && (isVocab || parsedClassSettings?.wordsRemedialPace)) ? (() => {
              const wP = Number(parsedClassSettings?.wordsRemedialPace || 20);
              const pP = Number(parsedClassSettings?.phrasesRemedialPace || 30);
              return phrasesCount > 0 ? `${wP}s / ${pP}s` : `${wP} s`;
            })() : '—',
            remPass: (isExamTest && !isStorytellingClass && (isVocab || parsedClassSettings?.remedialMinScore)) ? `${parsedClassSettings?.remedialMinScore || 60}%` : '—',
            TestCategory,
            repetitions,
            isVocab,
            wordsCount,
            phrasesCount,
            wordsTimeLimit,
            phrasesTimeLimit,
            wordsPerQSec,
            phrasesPerQSec,
            timeLimit,
            minScore,
            qCount: (_isDyn && !_isDescriptionDyn) ? _vaultQ : qCount,
            qIsVault: _isDyn && !_isDescriptionDyn,
            status,
            shellCode: r?.shell_code || '',
            _raw: r || {}
          };
        });

        // Sort classTests sequentially by display_order / order_index
        classTests.sort((a, b) => (a.display_order ?? a.order_index ?? 999) - (b.display_order ?? b.order_index ?? 999));

        const getAsmExpectedMax = (asm) => {
          if (!asm) return 40;
          const isDyn = !!(asm.is_dynamic_shell || asm.payload?.is_dynamic_shell);
          if (isDyn) {
            const asmLvl = asm.levels?.level_number ?? classLevelNum;
            if (asmLvl !== null && asmLvl !== undefined) {
              const liveQ = vaultCountFor(asm, asmLvl);
              if (liveQ > 0) return liveQ;
            }
          }
          if (asm.payload?.total_questions && Number(asm.payload.total_questions) > 0) {
            return Number(asm.payload.total_questions);
          }
          if (asm.total_questions && Number(asm.total_questions) > 0) {
            return Number(asm.total_questions);
          }
          const isTest = isWeeklyExam(asm);
          const code = String(asm.payload?.shell_code || asm.shell_code || asm.title || '');
          const isPhrase = asm.payload?.category === 'phrases' || /PHRASES/i.test(code) || /phrase/i.test(asm.title || '');
          if (!isTest) return isPhrase ? 10 : 40;
          if (/3A/i.test(code) || /Workplace/i.test(code)) return isPhrase ? 30 : 120;
          if (/3B/i.test(code) || /Tourism/i.test(code)) return isPhrase ? 70 : 280;
          if (/3C/i.test(code) || /CCU/i.test(code)) return isPhrase ? 120 : 480;
          if (/3D/i.test(code) || /High-Frequency/i.test(code)) return isPhrase ? 160 : 640;
          return isPhrase ? 30 : 120;
        };

        // Calculate total possible points in curriculum across published tests for cumulative mastery
        let curriculumTotalMaxPoints = 0;
        countedClassTests.forEach(asm => {
          const q = Number(asm.total_questions || getAsmExpectedMax(asm));
          curriculumTotalMaxPoints += q;
        });
        if (curriculumTotalMaxPoints === 0) curriculumTotalMaxPoints = (countedClassTests.length || 20) * 50;

        // Fetch dynamic test system settings for this class (target repetitions & pass threshold)
        const classTestSettings = (typeof fetchClassTestSettings === 'function')
          ? await fetchClassTestSettings(classId).catch(() => ({ taskRepetitions: 3, taskMinScore: 60, examMinScore: 60 }))
          : { taskRepetitions: 3, taskMinScore: 60, examMinScore: 60 };
        const targetReps = Math.max(1, Number(classTestSettings?.taskRepetitions) || 3);
        // Per-component repetition target (Words or Phrases individually — dynamic from class settings)
        const compTargetReps = (targetReps >= 14) ? Math.round(targetReps / 2) : targetReps;
        window._classHubCompTargetReps = compTargetReps;
        window._classHubIsSplitVocab = Boolean(isVocab);
        const taskMinScore = Number(classTestSettings?.taskMinScore) || 60;
        const examMinScore = Number(classTestSettings?.examMinScore) || 60;

        // Calculate DataGrid format for Students
        window._classStudentsMap = {};
        const batchMap = {};
        (allBatches || []).forEach(b => { batchMap[b.id] = b; });

        const studentsGridData = classStudents.map(s => {
          window._classStudentsMap[s.id] = s;

          const batchObj = batchMap[s.batch_id];
          const instName = s.institutions?.name || (s.institution_id ? instMap[s.institution_id] : '') || (s.program_id && classMap[s.program_id]?.institution_id ? instMap[classMap[s.program_id].institution_id] : '') || (s.programs?.institution_id ? instMap[s.programs.institution_id] : '') || '—';
          let instShort = instName;
          const normInst = instName.toLowerCase();
          if (normInst.includes('cake')) instShort = 'CEC';
          else if (normInst.includes('top')) instShort = 'TOP';
          else if (instName.length > 5) {
            const parts = instName.replace(/[^a-zA-Z0-9 ]/g, '').split(/\s+/).filter(Boolean);
            if (parts.length > 1) instShort = parts.map(p => p[0].toUpperCase()).join('');
            else instShort = instName.slice(0, 4).toUpperCase();
          }
          const progName = s.programs?.name || (s.program_id ? classMap[s.program_id]?.name : '') || '—';

          // Age calculation
          let ageDisplay = '—';
          if (s.birth_date) {
            const bd = new Date(s.birth_date);
            if (!isNaN(bd.getTime())) {
              const today = new Date();
              let age = today.getFullYear() - bd.getFullYear();
              const m = today.getMonth() - bd.getMonth();
              if (m < 0 || (m === 0 && today.getDate() < bd.getDate())) age--;
              if (age && age > 0) ageDisplay = `${age} yrs`;
            }
          }

          // Level calculation
          let levelName = '—';
          if (s.level_id && levelMap[s.level_id]) {
            levelName = levelMap[s.level_id].name;
          } else if (batchObj?.current_level_id && levelMap[batchObj.current_level_id]) {
            levelName = levelMap[batchObj.current_level_id].name;
          } else if (s.batches?.current_level_id && levelMap[s.batches.current_level_id]) {
            levelName = levelMap[s.batches.current_level_id].name;
          }

          // Attempts and Progress calculation for this class (only PUBLISHED tests count toward score/progress)
          const studentAttempts = (allAttempts || []).filter(a => a.student_id === s.id);
          const classTestIds = new Set(countedClassTests.map(a => a.id));
          const classAttempts = studentAttempts.filter(a => classTestIds.has(a.test_id || a.Test_id));

          // Map best attempt per test (Rule 2.7: report card stores HIGHEST score)
          const asmScores = {};
          const rowScoreSortVals = {};
          const asmPassCounts = {};
          const asmWordsPassCounts = {};
          const asmPhrasesPassCounts = {};

          let completedCount = 0;         // ALL activities (tasks + exams)
          const studentExamEntries = [];

          // Step 1: Map best attempt per activity
          countedClassTests.forEach(asm => {
            const atts = classAttempts.filter(a => (a.test_id || a.Test_id) === asm.id);
            const maxQ = getAsmExpectedMax(asm);
            let bestAtt = null;
            if (atts.length > 0) {
              const submittedAtts = atts.filter(a => {
                const st = String(a.status || '').toLowerCase();
                return ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st);
              });
              if (submittedAtts.length > 0) {
                // Rule 2.7: Report card stores HIGHEST valid score (protects students from zero-point auto-close sweeps)
                submittedAtts.sort((x, y) => {
                  const xTotal = Number(x.total_questions || maxQ);
                  const yTotal = Number(y.total_questions || maxQ);
                  const xSc = Math.min(Number(x.score ?? 0), xTotal);
                  const ySc = Math.min(Number(y.score ?? 0), yTotal);
                  const xPct = Number(x.percentage ?? (xTotal > 0 ? (xSc / xTotal) * 100 : 0));
                  const yPct = Number(y.percentage ?? (yTotal > 0 ? (ySc / yTotal) * 100 : 0));
                  if (xTotal !== yTotal) {
                    const pctDiffCross = yPct - xPct;
                    if (Math.abs(pctDiffCross) > 0.01) return pctDiffCross;
                  }
                  const scoreDiff = ySc - xSc;
                  if (scoreDiff !== 0) return scoreDiff;
                  const pctDiff = yPct - xPct;
                  if (Math.abs(pctDiff) > 0.01) return pctDiff;
                  return new Date(y.submitted_at || y.created_at || 0) - new Date(x.submitted_at || x.created_at || 0);
                });
                const topAtt = submittedAtts[0];
                const markedBestList = submittedAtts.filter(a => a.is_best_score === true);
                if (markedBestList.length > 1) {
                  markedBestList.sort((x, y) => {
                    const xMan = /MANUAL_OVERRIDE/i.test(String(x.forgiven_reason || '')) ? 1 : 0;
                    const yMan = /MANUAL_OVERRIDE/i.test(String(y.forgiven_reason || '')) ? 1 : 0;
                    if (yMan !== xMan) return yMan - xMan;
                    const tDiff = new Date(y.forgiven_at || y.updated_at || y.submitted_at || y.created_at || 0) - new Date(x.forgiven_at || x.updated_at || x.submitted_at || x.created_at || 0);
                    if (tDiff !== 0) return tDiff;
                    const pctX = Number(x.percentage ?? (x.total_questions ? (x.score / x.total_questions) * 100 : 0));
                    const pctY = Number(y.percentage ?? (y.total_questions ? (y.score / y.total_questions) * 100 : 0));
                    return pctY - pctX;
                  });
                }
                const markedBest = markedBestList[0] || null;
                const isManualOverrideBest = Boolean(markedBest && /MANUAL_OVERRIDE/i.test(String(markedBest.forgiven_reason || '')));
                const topPct = Number(topAtt.percentage ?? (Number(topAtt.total_questions || maxQ) > 0 ? (Math.min(Number(topAtt.score ?? 0), Number(topAtt.total_questions || maxQ)) / Number(topAtt.total_questions || maxQ)) * 100 : 0));
                const markedPct = markedBest ? Number(markedBest.percentage ?? (Number(markedBest.total_questions || maxQ) > 0 ? (Math.min(Number(markedBest.score ?? 0), Number(markedBest.total_questions || maxQ)) / Number(markedBest.total_questions || maxQ)) * 100 : 0)) : -1;
                if (isManualOverrideBest || (markedBest && markedPct >= topPct - 0.01)) {
                  bestAtt = markedBest;
                } else {
                  bestAtt = topAtt;
                }
              } else {
                bestAtt = atts[0];
              }
            }

            asmScores[asm.id] = bestAtt ? { ...bestAtt } : null;

            const submittedAttsForPass = (atts || []).filter(a => {
              const st = String(a.status || '').toLowerCase();
              return ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st);
            });
            const maxQForPass = getAsmExpectedMax(asm);
            let wordsPasses = 0;
            let phrasesPasses = 0;
            let manualRepsW = null;
            let manualRepsP = null;
            let hasForgiven = false;

            submittedAttsForPass.forEach(a => {
              if (a.is_forgiven) hasForgiven = true;
              const fr = String(a.forgiven_reason || '');
              const mMatch = fr.match(/MANUAL_REPS:?\s*(\d+)(?:\/(\d+))?(?:\s*(WORDS|PHRASES))?/i);
              if (mMatch) {
                const reps = Math.min(compTargetReps, parseInt(mMatch[1], 10));
                const comp = (mMatch[3] || '').toUpperCase();
                if (comp === 'PHRASES') {
                  manualRepsP = Math.max(manualRepsP || 0, reps);
                } else if (comp === 'WORDS') {
                  manualRepsW = Math.max(manualRepsW || 0, reps);
                } else {
                  manualRepsW = Math.max(manualRepsW || 0, reps);
                  manualRepsP = Math.max(manualRepsP || 0, reps);
                }
              }

              const tq = Number(a.total_questions || maxQForPass);
              const sc = a.score != null ? Math.min(Number(a.score), tq) : 0;
              const pct = tq > 0 ? (sc / tq) * 100 : 0;
              const passes = pct >= taskMinScore || a.is_forgiven;
              if (passes) {
                const sec = typeof getAttemptSection === 'function' ? getAttemptSection(a) : 'words';
                if (sec === 'phrases') phrasesPasses++;
                else wordsPasses++;
              }
            });

            if (manualRepsW != null) wordsPasses = Math.max(wordsPasses, manualRepsW);
            if (manualRepsP != null) phrasesPasses = Math.max(phrasesPasses, manualRepsP);
            if (hasForgiven) {
              wordsPasses = Math.max(wordsPasses, compTargetReps);
              phrasesPasses = Math.max(phrasesPasses, compTargetReps);
            }

            asmWordsPassCounts[asm.id] = Math.min(compTargetReps, wordsPasses);
            asmPhrasesPassCounts[asm.id] = Math.min(compTargetReps, phrasesPasses);
            const isAsmUnified = Boolean(asm.payload?.is_unified || asm.payload?.is_unified_test || asm.category === 'unified' || asm.payload?.category === 'unified');
            const isAsmPhrasesOnly = !isAsmUnified && (asm.payload?.category === 'phrases' || /PHRASE/i.test(asm.shell_code || asm.title || ''));
            if (isWordsOnlyVocab || (!isAsmUnified && !isAsmPhrasesOnly)) {
              asmPassCounts[asm.id] = Math.min(compTargetReps, wordsPasses);
            } else if (isAsmPhrasesOnly) {
              asmPassCounts[asm.id] = Math.min(compTargetReps, phrasesPasses);
            } else {
              asmPassCounts[asm.id] = Math.min(compTargetReps, Math.min(wordsPasses, phrasesPasses));
            }
          });

          // Step 2: Rule 2.10 Paired Theme Exam Remedial Synchronization ("Satu Paket")
          // In each theme (A, B, C, D), Words Exam and Phrases Exam are one package.
          // If either is remedial, BOTH are synchronized as remedial.
          const themeExamMap = {};
          countedClassTests.filter(isWeeklyExam).forEach(asm => {
            const rawTheme = asm.payload?.theme_code || (asm.shell_code ? asm.shell_code.replace(/^[0-9]+/, '').charAt(0) : 'A');
            const tc = (rawTheme || 'A').toUpperCase();
            if (!themeExamMap[tc]) themeExamMap[tc] = [];
            themeExamMap[tc].push(asm);
          });
          // Step 3: Compute effective scores, completion, and sort values
          countedClassTests.forEach(asm => {
            const bestAtt = asmScores[asm.id];
            const maxQ = getAsmExpectedMax(asm);
            const totalQ = Number(bestAtt?.total_questions || maxQ);
            const rawEarned = bestAtt?.score != null ? Math.min(Number(bestAtt.score), totalQ) : 0;
            const rawPct = bestAtt ? (bestAtt.percentage != null ? Number(bestAtt.percentage) : (totalQ > 0 ? (rawEarned / totalQ) * 100 : 0)) : -1;
            const hasRealAtt = bestAtt && ['submitted','auto_submitted','evaluated','graded'].includes(String(bestAtt?.status||'').toLowerCase());

            if (hasRealAtt) {
              completedCount++;
              const isRem = Boolean(bestAtt?.is_remedial_unlocked || bestAtt?.is_remedial);
              const effEarned = isRem ? Math.min(rawEarned, totalQ * 0.6) : rawEarned;
              const effPct = isRem ? Math.min(rawPct, 60.0) : rawPct;

              if (isWeeklyExam(asm)) {
                studentExamEntries.push({
                  test: asm,
                  effPoints: effEarned,
                  effPct,
                  totalQ,
                  isForgiven: Boolean(bestAtt?.is_forgiven)
                });
              }

              rowScoreSortVals[`test_${asm.id}`] = effEarned;
              rowScoreSortVals[`test_${asm.id}_pts`] = effEarned;
              rowScoreSortVals[`test_${asm.id}_pct`] = effPct;
            } else {
              rowScoreSortVals[`test_${asm.id}`] = -1;
              rowScoreSortVals[`test_${asm.id}_pts`] = -1;
              rowScoreSortVals[`test_${asm.id}_pct`] = -1;
            }
          });

          const totalClassTests = countedClassTests.length || 40;

          // 1. PROG % (Completion Rate): Maintain calculation across ALL activities (tasks + exams)
          const allActProgressPct = totalClassTests > 0 ? Math.round((completedCount / totalClassTests) * 100) : 0;
          const examProgressPct = totalClassExams > 0 ? Math.round((studentExamEntries.length / totalClassExams) * 100) : 0;
          const progressPct = allActProgressPct;
          const progressStr = `${progressPct}%`;

          // 2. Milestone Progression Engine (Next Exam 0% Penalty):
          // Evaluates EXCLUSIVELY from Exams via authoritative computeMilestoneExamMastery.
          // When a student passes Theme N (>= 60%), Theme N+1 is queued into the denominator with 0% score.
          const mastery = (typeof computeMilestoneExamMastery === 'function')
            ? computeMilestoneExamMastery(studentExamEntries, allClassExams)
            : {
                totalPoints: studentExamEntries.reduce((acc, c) => acc + (c.effPoints || 0), 0),
                overallScore: 0,
                grade: '—',
                denominator: 0,
                completedExamCount: studentExamEntries.length,
                completedWeeklyCount: studentExamEntries.length
              };

          const completedExamCount = mastery.completedExamCount ?? mastery.completedWeeklyCount ?? studentExamEntries.length;
          const completedWeeklyCount = completedExamCount;
          const calibratedExamProgPct = totalClassExams > 0 ? Math.round((completedExamCount / totalClassExams) * 100) : 0;

          // Rule 2.8 & Gradebook: Calculate student's average exam score and grade from completed exams
          const validExamEntries = studentExamEntries.filter(e => {
            const isPureForgivenZero = Boolean(e.isForgiven) && Number(e.effPoints ?? e.points ?? 0) === 0;
            return !isPureForgivenZero;
          });
          const averageScorePct = validExamEntries.length > 0
            ? Math.round(validExamEntries.reduce((sum, e) => sum + Number(e.effPct ?? 0), 0) / validExamEntries.length)
            : 0;
          const hubPassMin = isStorytellingClass ? 40 : 60;
          const grade = validExamEntries.length > 0
            ? (typeof calculateGrade === 'function' ? calculateGrade(averageScorePct, { passThreshold: hubPassMin }) : '—')
            : '—';
          const totalEarnedScore = validExamEntries.reduce((sum, e) => sum + Number(e.effPoints ?? 0), 0);
          const overallPct = averageScorePct;
          const curriculumGradePct = averageScorePct;
          const totalMaxPossible = validExamEntries.reduce((sum, e) => sum + Number(e.totalQ || 120), 0);

          let gradeColor = 'rgba(255,255,255,0.4)';
          if (grade && grade !== '—' && grade !== '-') {
            gradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(averageScorePct, { passThreshold: hubPassMin }) : (typeof getGradeColor === 'function' ? getGradeColor(grade) : (TOPSCORE_COLORS?.E || 'var(--grade-e)'));
          }

          // Find latest submitted test
          let latestAsm = null;
          let latestScore = -1;
          let lastSubmittedAt = null;
          const submittedAtts = classAttempts.filter(a => {
            const st = String(a.status || '').toLowerCase();
            return ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st);
          });
          if (submittedAtts.length > 0) {
            for (const att of submittedAtts) {
              const dt = att.submitted_at || att.created_at;
              if (dt && (!lastSubmittedAt || new Date(dt) > new Date(lastSubmittedAt))) {
                lastSubmittedAt = dt;
              }
            }
            submittedAtts.sort((x, y) => {
              const diff = Number(y.score ?? 0) - Number(x.score ?? 0);
              if (diff !== 0) return diff;
              return new Date(y.submitted_at || y.created_at || 0) - new Date(x.submitted_at || x.created_at || 0);
            });
            const la = submittedAtts[0];
            const asm = classTests.find(a => a.id === (la.test_id || la.Test_id));
            const code = asm?.shell_code || asm?.title || 'Task';
            const sc = la.score != null ? Number(la.score) : 0;
            const asmLevelNum = levelMap[asm?.level_id]?.level_number != null ? levelMap[asm?.level_id].level_number : 1;
            const totalQ = Number(la.total_questions || (asm?.is_dynamic_shell || asm?.payload?.is_dynamic_shell ? vaultCountFor(asm, asmLevelNum) : 50));
            const pct = Math.round(la.percentage != null ? Number(la.percentage) : (totalQ > 0 ? (sc / totalQ) * 100 : 0));
            const g = la.grade || (typeof getGrade === 'function' ? getGrade(pct) : (pct >= 90 ? 'S' : pct >= 70 ? 'B' : pct >= 50 ? 'C' : 'D'));
            latestScore = sc;
            latestAsm = {
              title: asm?.title || code,
              code,
              score: sc,
              total: totalQ,
              pct,
              grade: g,
              status: la.status
            };
          }

          const isBatchActive = s.batches ? s.batches.is_active !== false : false;

          // Check if student has any unlocked remedial test
          const hasRemedial = Object.values(asmScores).some(att => Boolean(att?.is_remedial_unlocked));

          return {
            id: s.id,
            nis: (s.nis || '').trim(),
            name: s.name || 'Unknown',
            nickname: s.nickname || '',
            displayName: (typeof cleanStudentName === 'function') ? (cleanStudentName(s.name) || s.name || 'Unknown') : (s.name || 'Unknown'),
            instName,
            instShort,
            progName,
            photoUrl: s.photo_url || '',
            initial: getStudentInitial(s.name),
            gender: s.gender || '',
            ageDisplay,
            batch: batchObj?.name || s.batches?.name || (s.batch_id ? batchMap[s.batch_id]?.name : '') || '—',
            isBatchActive,
            levelName,
            hasRemedial,
            completedCount,
            completedExamCount,
            completedWeeklyCount,
            totalClassTests,
            totalClassExams,
            allActProgressPct,
            examProgressPct: calibratedExamProgPct,
            progressPct,
            progressStr,
            averageScorePct,
            curriculumGradePct,
            overallPct,
            totalEarnedScore,
            totalMaxPossible,
            grade,
            gradeColor,
            latestAsm,
            latestScore,
            lastSubmittedAt,
            asmScores,
            asmPassCounts,
            asmWordsPassCounts,
            asmPhrasesPassCounts,
            allAttempts: studentAttempts,
            _validExamEntries: validExamEntries,
            activeThemeCode: mastery.activeThemeCode || null,
            includedThemeCodes: mastery.includedThemeCodes || [],
            includedExamIds: mastery.includedExamIds || new Set(),
            pin: s.pin || '****',
            phone: s.phone || s.phone_number || '—',
            email: s.email || '—',
            isActive: s.is_active !== false,
            ...rowScoreSortVals,
            _raw: s
          };
        });

        // Class-Peer Baseline (scoped strictly per Batch): When any classmate in the same batch completes an exam, unattempted classmates start at 0%
        const batchReachedExamMap = new Map();
        studentsGridData.forEach(r => {
          const bKey = String(r._raw?.batch_id || r.batchName || 'ALL');
          if (!batchReachedExamMap.has(bKey)) batchReachedExamMap.set(bKey, new Map());
          const bMap = batchReachedExamMap.get(bKey);
          (r._validExamEntries || []).forEach(e => {
            const eid = e.test?.id || e.testId || e.test_id;
            if (eid && !bMap.has(eid)) {
              bMap.set(eid, Number(e.totalQ || 120));
            }
          });
        });
        studentsGridData.forEach(r => {
          const bKey = String(r._raw?.batch_id || r.batchName || 'ALL');
          const bMap = batchReachedExamMap.get(bKey);
          if (!bMap || bMap.size === 0) return;
          const entryById = new Map();
          (r._validExamEntries || []).forEach(e => {
            const eid = e.test?.id || e.testId || e.test_id;
            if (eid) entryById.set(eid, e);
          });
          let sumPct = 0;
          bMap.forEach((_, eid) => {
            const e = entryById.get(eid);
            sumPct += e ? Number(e.effPct ?? 0) : 0;
          });
          r.averageScorePct = Math.round(sumPct / bMap.size);
          r.overallPct = r.averageScorePct;
          r.curriculumGradePct = r.averageScorePct;
          const hubPassMin = isStorytellingClass ? 40 : 60;
          r.grade = typeof calculateGrade === 'function' ? calculateGrade(r.averageScorePct, { passThreshold: hubPassMin }) : r.grade;
          r.gradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(r.averageScorePct, { passThreshold: hubPassMin }) : r.gradeColor;
          r._hasClassReachedBaseline = true;
        });

        // Leaderboard Sort Order (Milestone Exam Progress-First Primary, Total Points Secondary per User Specification):
        // 1. Primary: Exam Milestone Progress DESC (Progression through Milestone Exams)
        // 2. Secondary: Global PTS DESC (Total points from ALL completed exams)
        // 3. Tertiary: Global SCORE % DESC (Curriculum accuracy percentage)
        // 4. Quaternary: Earliest lastSubmittedAt ASC
        // 5. Clean student name ASC
        studentsGridData.sort((a, b) => {
          const aActive = a.isActive ? 1 : 0;
          const bActive = b.isActive ? 1 : 0;
          if (aActive !== bActive) return bActive - aActive;

          // 1. Primary: Exam Milestone Progress DESC (Progress first)
          const progA = Number(a.examProgressPct ?? a.progressPct ?? 0);
          const progB = Number(b.examProgressPct ?? b.progressPct ?? 0);
          if (progA !== progB) return progB - progA;

          // 2. Secondary: Global PTS DESC (Total points from ALL completed exams)
          const ptsA = Number(a.totalEarnedScore ?? 0);
          const ptsB = Number(b.totalEarnedScore ?? 0);
          if (ptsA !== ptsB) return ptsB - ptsA;

          // 3. Tertiary: Global SCORE % DESC
          const examCountA = a.completedExamCount ?? a.completedWeeklyCount ?? 0;
          const examCountB = b.completedExamCount ?? b.completedWeeklyCount ?? 0;
          const scoreA = (examCountA > 0) ? Number(a.averageScorePct ?? 0) : -1;
          const scoreB = (examCountB > 0) ? Number(b.averageScorePct ?? 0) : -1;
          if (scoreA !== scoreB) return scoreB - scoreA;

          // 4. Earliest last submission timestamp
          if (a.lastSubmittedAt && b.lastSubmittedAt) {
            const diff = new Date(a.lastSubmittedAt) - new Date(b.lastSubmittedAt);
            if (diff !== 0) return diff;
          }

          return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { sensitivity: 'base', numeric: true });
        });


        // State for active tab (Order: 1. Students Grade and Score, 2. Test Sessions, 3. Class Tests)
        if (!window._classHubActiveTab) {
          window._classHubActiveTab = localStorage.getItem('topscore_admin_class_hub_tab') || 'attendance';
        }

        window._switchClassHubTab = (tabId) => {
          window._classHubActiveTab = tabId;
          try {
            localStorage.setItem('topscore_admin_class_hub_tab', tabId);
            if (window.history && window.history.replaceState) {
              window.history.replaceState(null, '', `#class-hub?tab=${tabId}`);
            }
          } catch(_) {}
          window.renderClassHub(document.getElementById('admin-content-area'));
        };

        const activeBatchStudents = classStudents.filter(s => {
          const b = batchMap[s.batch_id];
          const stuStatus = (s.program_status || '').toUpperCase();
          return (b ? b.is_active !== false : true) && s.is_active !== false && stuStatus !== 'INACTIVE' && stuStatus !== 'ALUMNI' && stuStatus !== 'COMPLETED' && stuStatus !== 'GRADUATED';
        });

        const taskTests = classTests.filter(a => a.test_type === 'quiz' || a.category === 'QUIZ' || a.category === 'TASK' || a.test_type === 'VOCAB_TASK' || a.test_type === 'PHRASE_TASK' || (a.test_subtype && a.test_subtype.includes('QUIZ')) || (a.test_subtype && a.test_subtype.includes('TASK')) || /\b(QUIZ|TASK)\b/i.test(a.title || ''));
        const testTests = classTests.filter(a => a.test_type === 'exam' || a.category === 'EXAM' || a.category === 'TEST' || a.test_type === 'VOCAB_TEST' || a.test_type === 'PHRASE_TEST' || (a.test_subtype && a.test_subtype.includes('EXAM')) || (a.test_subtype && a.test_subtype.includes('TEST')) || /\b(EXAM|TEST)\b/i.test(a.title || ''));

        if (!isFresh) {
          await fetchBatchScheduleMap().catch(() => ({}));
        }
        const resolvedClassBatchId = window._selectedBatchId
          || (activeBatchStudents.find(s => s.batch_id)?.batch_id)
          || (allBatches.find(b => b.is_active && currentClass?.program_id && b.program_id === currentClass.program_id)?.id)
          || null;
        const resolvedClassBatchObj = resolvedClassBatchId
          ? (batchMap[resolvedClassBatchId] || allBatches.find(b => b.id === resolvedClassBatchId) || resolvedClassBatchId)
          : null;
        const classSchedCfg = getBatchScheduleConfig(resolvedClassBatchObj, currentClass);
        const totalMeetingsCount = classSchedCfg.totalMeetings;

        const isBasicEnglishClass = Boolean(currentClass && (/basic\s*english/i.test(currentClass.name || '') || /1BASIC/i.test(currentClass.code || '')));
        const is3rdSpeakingClass = Boolean(currentClass && (/3rd\s*speaking/i.test(currentClass.name || '') || /3SPEAK/i.test(currentClass.code || '')));
        const storytellingTotalQs = isStorytellingClass
          ? classTests.reduce((sum, t) => sum + (Array.isArray(t.payload?.questions) ? t.payload.questions.length : 0), 0)
          : 0;
        let classHubTabs = [];
        if (!isCbtClass) {
          classHubTabs = [
            { id: 'attendance', icon: getSvgIcon('graduation-cap', 14), val: activeBatchStudents.length, label: 'Student Grade' },
            { id: 'class-attendance', icon: getSvgIcon('calendar-check', 14), val: `${totalMeetingsCount} Meetings`, label: 'Student Attendance' },
            { id: 'test-sessions', icon: getSvgIcon('clock', 14), val: totalMeetingsCount, label: 'Class Sessions' },
            ...(is3rdSpeakingClass ? [{ id: 'final-exam', icon: getSvgIcon('award', 14), val: '2 Panels', label: 'Final Exam' }] : [])
          ];
          if (window._classHubActiveTab === 'tests' || window._classHubActiveTab === 'analytics' || (!is3rdSpeakingClass && window._classHubActiveTab === 'final-exam')) {
            window._classHubActiveTab = 'attendance';
          }
        } else {
          classHubTabs = [
            { id: 'attendance', icon: getSvgIcon('graduation-cap', 14), val: activeBatchStudents.length, label: 'Students Grade and Score' },
            { id: 'class-attendance', icon: getSvgIcon('calendar-check', 14), val: `${totalMeetingsCount} Meetings`, label: 'Class Attendance' },
            { id: 'test-sessions', icon: getSvgIcon('clock', 14), val: 2, label: 'Class Sessions' },
            { id: 'tests', icon: getSvgIcon('clipboard', 14), val: classTests.length, label: 'Class Tests' },
            ...(!isBasicEnglishClass ? [{ id: 'analytics', icon: getSvgIcon('trending-up', 14), val: 'Insights', label: 'Test Analytics' }] : []),
            ...(isBasicEnglishClass ? [{ id: 'question-bank', icon: getSvgIcon('book-open', 14), val: BASIC_ENGLISH_BANK_QUESTIONS.length, label: 'Questions Bank' }] : []),
            ...(isStorytellingClass ? [{ id: 'question-bank', icon: getSvgIcon('book-open', 14), val: storytellingTotalQs || 130, label: 'Questions Bank' }] : [])
          ];
          if (isBasicEnglishClass && window._classHubActiveTab === 'analytics') {
            window._classHubActiveTab = 'tests';
          }

          if (isTutorRole()) {
            classHubTabs = classHubTabs.filter(t => t.id === 'test-sessions' || t.id === 'attendance' || t.id === 'class-attendance');
            if (window._classHubActiveTab === 'tests' || window._classHubActiveTab === 'analytics' || window._classHubActiveTab === 'question-bank') {
              window._classHubActiveTab = 'test-sessions';
            }
          }
        }

        if (window.setTopbarTabs) {
          window.setTopbarTabs(classHubTabs, window._classHubActiveTab, 'window._switchClassHubTab');
        }

        let html = `
          <div style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; height:100%; overflow:hidden;">
            <div id="class-hub-tab-content" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; height:100%; overflow:hidden;">
              ${window._classHubActiveTab === 'class-attendance' ? `
                <div id="class-meetings-attendance-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; overflow:hidden;"></div>
              ` : (window._classHubActiveTab === 'final-exam' ? `
                <div id="class-final-exam-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; overflow:hidden;"></div>
              ` : (window._classHubActiveTab === 'test-sessions' ? `
                <div id="class-test-sessions-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; overflow:hidden;"></div>
              ` : (window._classHubActiveTab === 'question-bank' ? `
                <div id="class-question-bank-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; overflow:hidden;"></div>
              ` : (window._classHubActiveTab === 'analytics' ? `
                <div id="class-analytics-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; overflow:hidden;"></div>
              ` : (window._classHubActiveTab === 'tests' ? `
                <div id="class-tests-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; overflow:hidden;">
                  <div id="class-tests-grid" style="flex:1 1 0; min-height:0; display:flex; flex-direction:column; overflow:hidden;"></div>
                </div>
              ` : `
                <div id="class-attendance-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; overflow:hidden;">
                  <div id="class-attendance-grid" style="flex:1 1 0; min-height:0; display:flex; flex-direction:column; overflow:hidden;"></div>
                </div>
              `))))) }
            </div>
          </div>
        `;
        area.innerHTML = html;

        // Authoritative Lower Panel Sync for Class Hub (Phase 419 Universal 5-Panel Architecture)
        const themeNames = {};
        const topicNames = {};
        const themeGroups = {};
        const _gradeTabTests = countedClassTests.length > 0 ? countedClassTests : classTests;
        _gradeTabTests.forEach(asm => {
          const rawTheme = asm.payload?.theme_code || (asm.shell_code ? asm.shell_code.replace(/^[0-9]+/, '').charAt(0) : 'A');
          const tc = (rawTheme || 'A').toUpperCase();
          if (!themeGroups[tc]) themeGroups[tc] = [];
          themeGroups[tc].push(asm);

          const parts = (asm.title || '').split(' - ');
          const nameAfterDash = parts.length > 1 ? parts.slice(1).join(' - ').trim() : '';
          const isExam = asm.test_type === 'exam' || /EXAM/i.test(asm.shell_code || asm.title || '');

          if (asm.payload?.theme_name) {
            themeNames[tc] = asm.payload.theme_name.trim();
          } else if (isExam && nameAfterDash) {
            themeNames[tc] = nameAfterDash;
          }

          const rawTopCode = asm.payload?.topic_code || (asm.shell_code ? asm.shell_code.split('-')[2] : '');
          const topCode = String(rawTopCode || '').toUpperCase();
          if (topCode) {
            if (asm.payload?.topic_name) {
              topicNames[topCode] = asm.payload.topic_name.trim();
            } else if (!isExam && nameAfterDash) {
              topicNames[topCode] = nameAfterDash;
            }
          }
        });

        // Vault fallbacks if any theme or topic name is missing
        (allVault || []).forEach(v => {
          const tc = String(v.theme_code || '').toUpperCase();
          if (tc && v.theme && !themeNames[tc]) themeNames[tc] = v.theme.trim();
          const topCode = String(v.topic_code || '').toUpperCase();
          if (topCode && v.topic && !topicNames[topCode]) topicNames[topCode] = v.topic.trim();
        });

        const sortedThemes = Object.keys(themeGroups).sort();
        if (sortedThemes.length === 0) sortedThemes.push('A', 'B', 'C', 'D');

        const themeBtnColors = {
          'A': { color: 'var(--quad-a, #ef4444)', text: '#ffffff' },
          'B': { color: 'var(--quad-b, #facc15)', text: '#ffffff' },
          'C': { color: 'var(--quad-c, #22c55e)', text: '#ffffff' },
          'D': { color: 'var(--quad-d, #a855f7)', text: '#ffffff' }
        };

        // Render Top Panel for Theme Navigation (Deprecated: moved 100% to Sub Panel per strict 2-panel SSOT)
        const renderAttendanceTopPanel = () => {};

        const syncClassHubLowerPanel = (activeTab) => {
          if (activeTab === 'attendance') {
            const isManualOn = Boolean(window._classManualScoreEditMode);

            const currentTheme = window._classAttendanceThemeFilter || 'ALL';
            const currentTopic = window._classAttendanceTopicFilter || 'ALL';
            const isThemeOverview = currentTheme === 'ALL' || currentTheme === 'OVERVIEW';

            // Authoritative Sub Panel In-Panel Navigation Buttons (30px Height, Round-Ten 10px Padding, Zero Clipping)
            const navBtnBase = 'height: 30px !important; min-height: 30px !important; max-height: 30px !important; line-height: 30px !important; box-sizing: border-box !important; padding: 0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong) !important; font-family: var(--fm-font-sans, Inter, sans-serif) !important; border-radius: 10px !important; border: none !important; box-shadow: none !important; cursor: pointer !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; text-transform: uppercase !important; letter-spacing: 0.03em !important; white-space: nowrap !important; transition: background 0.15s ease, color 0.15s ease !important; width: auto !important; min-width: 80px !important;';

            let navButtonsHtml = '';
            const _isStackedSplitVocab = !isStorytellingClass && Boolean(window._classHubIsSplitVocab);
            if (isThemeOverview || isStorytellingClass || _isStackedSplitVocab || (Number(window._classHubCompTargetReps) || 3) <= 3) {
              // Master Overview (or Storytelling where all topics fit in each Theme Overview): 5 Equal-Width Buttons (OVERVIEW + THEME A..D)
              const _isCecInst = (document.documentElement?.getAttribute('data-institution') || document.body?.getAttribute('data-institution') || 'CEC').toUpperCase() === 'CEC';
              const _ovBg = 'var(--primary-tactical, #b58900)';
              const _ovText = '#ffffff';
              const ovBtnStyle = isThemeOverview
                ? `${navBtnBase} background: ${_ovBg} !important; color: ${_ovText} !important;`
                : `${navBtnBase} background: var(--dark-chrome, #222222) !important; color: #e5e7eb !important;`;
              const ovBtnHtml = `<button type="button" class="btn btn-sm btn-subpanel-nav btn-subpanel-theme ${isThemeOverview ? 'active' : ''}" onclick="window.switchClassAttendanceTheme('ALL')" style="${ovBtnStyle}" title="Master Overview (All Themes Matrix)">OVERVIEW</button>`;

              const themeBtnsHtml = sortedThemes.map(tc => {
                const isActiveTheme = !isThemeOverview && currentTheme === tc;
                const colCfg = themeBtnColors[tc] || { color: 'var(--quad-c)', text: '#ffffff' };
                const tName = themeNames[tc] ? `${tc} - ${themeNames[tc]}` : `THEME ${tc}`;
                const btnStyle = isActiveTheme
                  ? `${navBtnBase} background: ${colCfg.color} !important; color: ${colCfg.text} !important;`
                  : `${navBtnBase} background: var(--dark-chrome, #222222) !important; color: #e5e7eb !important;`;
                return `<button type="button" class="btn btn-sm btn-subpanel-nav btn-subpanel-theme ${isActiveTheme ? 'active' : ''}" onclick="window.switchClassAttendanceTheme('${tc}')" style="${btnStyle}" title="${tName} (Inspect Topics &amp; Detail)">THEME ${tc}</button>`;
              }).join('');

              navButtonsHtml = `
                <div class="attendance-topic-subpanel-group" style="display:inline-flex; align-items:center; gap:10px;">
                  ${ovBtnHtml}
                  ${themeBtnsHtml}
                </div>
              `;
            } else {
              // Dedicated Theme Selected: Render Equal-Width Buttons (← ALL + OVERVIEW + TOPIC A1..An) docked at the FAR LEFT
              const asmsInTheme = themeGroups[currentTheme] || [];
              const taskAsmsInTheme = asmsInTheme.filter(a => !isWeeklyExam(a));
              const rawTCodes = taskAsmsInTheme.map(a => String(a.payload?.topic_code || a.shell_code?.split('-')[2] || ''));
              let tCodes = Array.from(new Set(rawTCodes.filter(Boolean)));
              if (tCodes.length === 0) {
                tCodes = taskAsmsInTheme.map((a, idx) => `${currentTheme}${idx + 1}`);
              }
              tCodes.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

              const colCfg = themeBtnColors[currentTheme] || { color: 'var(--quad-c)', text: '#ffffff' };
              const isTopicAllActive = currentTopic === 'ALL' || currentTopic === 'OVERVIEW';

              // 1. Back to Master Overview (← ALL)
              const backBtnStyle = `${navBtnBase} background: var(--dark-chrome, #222222) !important; color: #e5e7eb !important;`;
              const backBtnHtml = `<button type="button" class="btn btn-sm btn-subpanel-nav" onclick="window.switchClassAttendanceTheme('ALL')" style="${backBtnStyle}" title="Return to Master Overview (All Themes)">← ALL</button>`;

              const isUnifiedThemeTable = (Number(window._classHubCompTargetReps) || 3) <= 3;

              if (isUnifiedThemeTable) {
                navButtonsHtml = `
                  <div class="attendance-topic-subpanel-group" style="display:inline-flex; align-items:center; gap:10px;">
                    ${backBtnHtml}
                  </div>
                `;
              } else {
                // 2. Theme Topics Overview (Legacy 7x7 mode)
                const themeOvStyle = isTopicAllActive
                  ? `${navBtnBase} background: ${colCfg.color} !important; color: ${colCfg.text} !important;`
                  : `${navBtnBase} background: var(--dark-chrome, #222222) !important; color: #e5e7eb !important;`;
                const themeOvBtnHtml = `<button type="button" class="btn btn-sm btn-subpanel-nav btn-subpanel-topic ${isTopicAllActive ? 'active' : ''}" onclick="window.switchClassAttendanceTopic('ALL')" style="${themeOvStyle}" title="Theme ${currentTheme} Topics Overview">OVERVIEW</button>`;

                // 3. Individual Topic Buttons (e.g. A1, A2, A3, A4)
                const topicBtnsHtml = tCodes.map(topCode => {
                  const isTopActive = !isTopicAllActive && currentTopic.toUpperCase() === topCode.toUpperCase();
                  const topName = topicNames[topCode.toUpperCase()] || topicNames[topCode] || '';
                  const displayCode = topCode.toUpperCase().startsWith(currentTheme) ? topCode.toUpperCase() : `${currentTheme}${topCode.toUpperCase()}`;
                  const label = `${displayCode}`;

                  const topBtnStyle = isTopActive
                    ? `${navBtnBase} background: ${colCfg.color} !important; color: ${colCfg.text} !important;`
                    : `${navBtnBase} background: var(--dark-chrome, #222222) !important; color: #e5e7eb !important;`;

                  return `<button type="button" class="btn btn-sm btn-subpanel-nav btn-subpanel-topic ${isTopActive ? 'active' : ''}" onclick="window.switchClassAttendanceTopic('${topCode}')" style="${topBtnStyle}" title="${label}: ${topName} (Inspect Words &amp; Phrases)">${label}</button>`;
                }).join('');

                navButtonsHtml = `
                  <div class="attendance-topic-subpanel-group" style="display:inline-flex; align-items:center; gap:10px;">
                    ${backBtnHtml}
                    ${themeOvBtnHtml}
                    ${topicBtnsHtml}
                  </div>
                `;
              }
            }

            const leftHtml = `
              <div class="attendance-nav-left-cluster" style="display:inline-flex; align-items:center; gap:10px;">
                ${navButtonsHtml}
              </div>
            `;
            const centerHtml = `
              <div class="attendance-summary-cluster" style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong); white-space:nowrap;">
                <span id="class-roster-count-badge">${activeBatchStudents.length} Enrolled</span>
              </div>
            `;

            // 1. Manual / Edit Mode Button (Uniform Neutral Ghost Standby -> Active Cyan)
            const manualBtnStyle = isManualOn
              ? 'height: 30px !important; min-height: 30px !important; max-height: 30px !important; line-height: 30px !important; padding: 0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; background: var(--quad-c); border: 1px solid var(--quad-c); color: #ffffff; transition: all 0.15s ease;'
              : 'height: 30px !important; min-height: 30px !important; max-height: 30px !important; line-height: 30px !important; padding: 0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; background: transparent; border: 1px solid rgba(255,255,255,0.2); color: #cbd5e1; transition: all 0.15s ease;';
            const manualBtnLabel = isManualOn
              ? `${getSvgIcon('check-circle', 14)} Done Editing`
              : `${getSvgIcon('edit', 14)} Edit Mode`;
            const manualBtnHtml = `<button type="button" class="btn btn-sm" id="btn-subpanel-manual" style="${manualBtnStyle}" title="Toggle Inline Edit Mode (Excel Gridlines)">${manualBtnLabel}</button>`;
            const speechReevalBtnHtml = isStorytellingClass
              ? `<button type="button" class="btn btn-sm" id="btn-subpanel-speech-reeval" onclick="window.openStorytellingReevalModal('${escapeHtml(classId || '')}', '${escapeHtml(className || currentClass?.name || 'Storytelling').replace(/'/g, "\\'")}')" style="height: 30px !important; min-height: 30px !important; max-height: 30px !important; line-height: 30px !important; padding: 0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; background: rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); border: 1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45); color: var(--quad-c); transition: all 0.15s ease;" title="Evaluate or re-evaluate Storytelling transcripts using speech-evaluation">${getSvgIcon('mic', 13)} Speech re-Evaluation</button>`
              : '';

            const rightHtml = `
              <div class="attendance-actions-cluster" style="display:inline-flex; align-items:center; gap:8px;">
                ${speechReevalBtnHtml}
                ${manualBtnHtml}
              </div>
            `;
            setBottomInfobar(leftHtml, rightHtml, centerHtml);
          } else if (activeTab === 'tests') {
            const isEditOn = document.body.classList.contains('global-edit-mode-on') || (typeof window.isGlobalEditModeActive === 'function' && window.isGlobalEditModeActive());
            const neutralGhostStyle = 'height:30px !important; min-height:30px !important; max-height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px; background:var(--dark-chrome, #222222); border:none; color:#e5e7eb; transition:all 0.15s ease;';
            const editBtnStyle = isEditOn
              ? 'height:30px !important; min-height:30px !important; max-height:30px !important; line-height:30px !important; padding:0 10px !important; font-size:12px !important; font-weight:var(--fw-strong); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px; background:var(--quad-c); border:1px solid var(--quad-c); color:#ffffff; box-shadow: none !important; transition:all 0.15s ease; white-space:nowrap;'
              : `${neutralGhostStyle} white-space:nowrap;`;
            const editBtnLabel = isEditOn
              ? `${getSvgIcon('check-circle', 14)} Done Editing`
              : `${getSvgIcon('edit', 14)} Edit Mode`;

            const leftHtml = `
              <div style="display:inline-flex; align-items:center; position:relative;">
                <input type="text" id="class-tests-search-input" placeholder="Search tests..." autocomplete="off" style="height:30px; width:240px; padding:0 10px; font-size:12px; font-weight:var(--fw-strong); background:var(--hdr-dark); border:1px solid rgba(255,255,255,0.18); border-radius:10px; color:#f8fafc; outline:none; box-sizing:border-box;" oninput="(function(q){const rows=document.querySelectorAll('#admin-content-area table tbody tr');const v=q.trim().toLowerCase();rows.forEach(r=>{r.style.display=(!v||r.textContent.toLowerCase().includes(v))?'':'none';});})(this.value)" />
              </div>
            `;
            const centerHtml = `
              <div class="class-tests-summary-cluster" style="display:inline-flex; align-items:center; gap:10px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
                <span>Total Tests: <strong style="color:var(--admin-text-main, #f8fafc);">${classTests.length}</strong></span>
                ${isEditOn ? '<span class="badge" style="background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.18); color:var(--quad-c); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); font-size: 12px; font-weight:var(--fw-strong);">EDIT MODE</span>' : ''}
              </div>
            `;
            const safeClsId = escapeHtml(classId || '');
            const safeClsName = escapeHtml(className || currentClass?.name || '').replace(/'/g, "\\'");
            const editToggleBtn = `<button type="button" class="btn btn-sm" id="btn-class-tests-toggle-edit" onclick="window.toggleClassTestsEditMode()" style="${editBtnStyle}" title="Toggle Master Edit Mode (Inline Table Editing &amp; Delete)">${editBtnLabel}</button>`;
            const testBuilderBtn = `<button type="button" class="btn btn-secondary btn-sm" id="btn-class-hub-test-builder" onclick="window.handleOpenClassTestBuilder('${safeClsId}', '${safeClsName}')" style="${neutralGhostStyle}" title="Open Test Builder (Task, Exam, Quiz, Pre-Test, Try-Out)">${getSvgIcon('plus', 14)} Test Builder</button>`;
            const isStoryClass = Boolean(currentClass && detectClassDiscipline(currentClass) === 'STORYTELLING');
            const rightHtml = isVocab ? `
              <div class="class-tests-actions-cluster" style="display:inline-flex; align-items:center; gap:10px;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-sync-class-tests" style="${neutralGhostStyle}" title="Sync tests for this class with Vocabulary Vault themes &amp; topics">
                  ${getSvgIcon('refresh', 14)} Sync Tests
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-open-generator-from-class" style="${neutralGhostStyle}" title="Open Vocabulary System Master Matrix Studio">
                  ${getSvgIcon('settings', 14)} Vocabulary System
                </button>
                ${testBuilderBtn}
                ${editToggleBtn}
              </div>
            ` : `
              <div class="class-tests-actions-cluster" style="display:inline-flex; align-items:center; gap:10px;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="window.renderClassHub(document.getElementById('admin-content-area'))" style="${neutralGhostStyle}" title="Refresh Class Tests">
                  ${getSvgIcon('refresh', 14)} Refresh Tests
                </button>
                ${isStoryClass ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-open-storytelling-system" style="${neutralGhostStyle}" title="Configure Storytelling System (Passing Score, Min Words, Minutes/Question &amp; Total Duration)">${getSvgIcon('settings', 14)} Storytelling System</button>` : ''}
                ${testBuilderBtn}
                ${editToggleBtn}
              </div>
            `;
            setBottomInfobar(leftHtml, rightHtml, centerHtml);
          } else if (activeTab === 'test-sessions') {
            const leftHtml = `
              <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
                <span>Class Sessions (Attendance &amp; Progressive Exam)</span>
              </div>
            `;
            const rightHtml = `
              <div style="display:inline-flex; align-items:center; gap:8px;">
                <span class="badge" style="background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); color:var(--quad-c); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25); font-size: 12px; font-weight:var(--fw-strong);">● SESSIONS READY</span>
              </div>
            `;
            setBottomInfobar(leftHtml, rightHtml);
          } else if (activeTab === 'analytics') {
            const leftHtml = `
              <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
                <span>Class Vocabulary &amp; Error Analytics</span>
              </div>
            `;
            const rightHtml = `
              <div style="display:inline-flex; align-items:center; gap:8px;">
                <span class="badge" style="background:rgba(var(--grade-a-rgb),0.15); color:var(--grade-a); border:1px solid rgba(var(--grade-a-rgb),0.3); font-size: 12px; font-weight:var(--fw-strong);">● ANALYTICS ACTIVE</span>
              </div>
            `;
            setBottomInfobar(leftHtml, rightHtml);
          }
        };

        window.syncClassHubLowerPanel = syncClassHubLowerPanel;
        window.renderAttendanceTopPanel = renderAttendanceTopPanel;

        window.toggleClassTestsEditMode = () => {
          if (typeof window.toggleGlobalEditMode === 'function') {
            const newState = window.toggleGlobalEditMode();
            showToast(newState ? 'Master Edit Mode ON (Inline Table Standards)' : 'Master Edit Mode OFF', newState ? 'info' : 'success');
            syncClassHubLowerPanel('tests');
            if (window._classAsmGridInstance) {
              window._classAsmGridInstance.render();
            }
          }
        };

        window.switchClassAttendanceTheme = (targetTheme) => {
          window._classAttendanceThemeFilter = targetTheme;
          window._classAttendanceTopicFilter = 'ALL';
          renderAttendanceTopPanel();
          syncClassHubLowerPanel('attendance');
          if (typeof window.renderAttendanceGridMatrix === 'function') {
            window.renderAttendanceGridMatrix(targetTheme);
          }
        };

        window.switchClassAttendanceTopic = (targetTopic) => {
          window._classAttendanceTopicFilter = targetTopic;
          syncClassHubLowerPanel('attendance');
          if (typeof window.renderAttendanceGridMatrix === 'function') {
            window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
          }
        };

        syncClassHubLowerPanel(window._classHubActiveTab);

        let renderAttendanceGridMatrix = null;

        // Render content depending on tab
        if ((!isCbtClass || isBasicEnglishClass) && window._classHubActiveTab === 'attendance') {
          const classAttContainer = document.getElementById('class-attendance-grid');
          if (classAttContainer) {
            window._currentClassStudents = activeBatchStudents;
            await renderAcademicGradebook({
              container: classAttContainer,
              currentClass,
              students: activeBatchStudents,
              batchMap,
              levelMap,
              skipInfobar: false,
              cbtTests: isBasicEnglishClass ? classTests : []
            });
          }
          return;
        }

        if (window._classHubActiveTab === 'class-attendance') {
          const classAttContainer = document.getElementById('class-meetings-attendance-container');
          if (classAttContainer) {
            await renderClassMeetingsAttendance(classAttContainer, {
              classId,
              className,
              currentClass,
              batchId: window._selectedBatchId || null,
              scheduleBatchObj: resolvedClassBatchObj,
              activeBatchStudents,
              allBatches,
              allLevels,
              batchMap,
              levelMap,
              showPic: false,
              skipInfobar: false
            });
          }
        } else if (window._classHubActiveTab === 'final-exam') {
          const feContainer = document.getElementById('class-final-exam-container');
          if (feContainer) {
            await renderClassFinalExamPanel(feContainer, activeBatchStudents);
          }
        } else if (window._classHubActiveTab === 'test-sessions') {
          const testSessionContainer = document.getElementById('class-test-sessions-container');
          if (testSessionContainer) {
            await renderClassTestSessions(testSessionContainer, {
              classId,
              className,
              currentClass,
              classTests,
              allStudents,
              classStudents,
              allBatches,
              allLevels,
              allAttempts,
              allVault: _vaultRows,
              batchMap,
              levelMap
            });
          }
        } else if (window._classHubActiveTab === 'question-bank') {
          const qbContainer = document.getElementById('class-question-bank-container');
          if (qbContainer) {
            if (isStorytellingClass) {
              const sortedTests = [...classTests].sort((a, b) => (Number(a.display_order) || 99) - (Number(b.display_order) || 99));
              const activeWeek = window._storyQbWeekFilter || 'ALL';
              const filtered = activeWeek === 'ALL'
                ? sortedTests
                : sortedTests.filter(t => String(t.payload?.theme_code || 'A').toUpperCase() === activeWeek);

              const weekButtons = [
                { code: 'ALL', label: 'All Weeks (4)' },
                { code: 'A', label: 'Week 1: General' },
                { code: 'B', label: 'Week 2: Relationship' },
                { code: 'C', label: 'Week 3: Shopping' },
                { code: 'D', label: 'Week 4: Social' }
              ];

              const themeColors = {
                A: 'var(--quad-a, #ef4444)',
                B: 'var(--grade-d, #f47c2d)',
                C: 'var(--grade-b, #6ce615)',
                D: 'var(--primary-tactical)'
              };

              const rowsHtml = filtered.map(t => {
                const pay = t.payload || {};
                const tc = String(pay.theme_code || 'A').toUpperCase();
                const accent = themeColors[tc] || 'var(--primary-tactical)';
                const isExam = String(t.category || '').toUpperCase() === 'EXAM' || String(t.answer_type || '').toLowerCase() === 'dialogue';
                const qs = Array.isArray(pay.questions) ? pay.questions : [];
                const topicOpts = Array.isArray(pay.topic_options) ? pay.topic_options : [];
                const vocab = Array.isArray(pay.target_vocab) ? pay.target_vocab : [];
                const cleanTopic = String(t.title || '').replace(/^.*?(?:Task|Exam)\s*-\s*/i, '').trim() || t.title || '—';

                const qCellsHtml = (!isExam && qs.length > 0)
                  ? Array.from({ length: 10 }, (_, idx) => {
                      const q = qs[idx];
                      if (!q) return `<td style="text-align:center; color:#64748b;">—</td>`;
                      const stage = q.stage_label || q.word_type_snapshot || `Step ${idx + 1}`;
                      const text = q.question_text || q.question_text_snapshot || '';
                      return `
                        <td class="col-wrap" style="width:200px; min-width:200px; max-width:200px; text-align:left; vertical-align:top; padding:10px; white-space:normal; word-break:normal; overflow-wrap:break-word; line-height:1.4; font-size:12px; color:var(--admin-text-main, #e2e8f0);">
                          <div style="font-weight:var(--fw-strong); color:${accent}; margin-bottom:4px;">[${escapeHtml(stage)}]</div>
                          <div>${escapeHtml(text)}</div>
                        </td>
                      `;
                    }).join('')
                  : `
                    <td colspan="10" class="col-wrap" style="text-align:left; vertical-align:middle; padding:10px; white-space:normal; word-break:normal; line-height:1.45; font-size:12px; color:var(--admin-text-main, #cbd5e1);">
                      <strong style="color:var(--quad-a, #ef4444);">Weekly Pair Dialogue (${topicOpts.length} Topics):</strong>
                      ${topicOpts.map(o => escapeHtml(o.topic)).join(' • ')}
                      <span style="color:var(--admin-text-muted, #94a3b8); margin-left:6px;">(Two paired devices pick 1 topic and discuss the same 10 structured questions over WebRTC P2P audio.)</span>
                    </td>
                  `;

                return `
                  <tr>
                    <td class="col-sticky col-sticky-1" style="position:sticky; left:0; z-index:4; width:70px; min-width:70px; max-width:70px; background:var(--admin-bg-card, #111111); text-align:center; vertical-align:top; padding:10px; font-weight:var(--fw-strong); color:${accent}; white-space:nowrap;">
                      ${escapeHtml(tc)}${isExam ? ' · EX' : ''}
                    </td>
                    <td class="col-wrap col-sticky col-sticky-2 super-hdr-divider" style="position:sticky; left:70px; z-index:4; width:220px; min-width:220px; max-width:220px; background:var(--admin-bg-card, #111111); text-align:left; vertical-align:top; padding:10px; white-space:normal; word-break:normal; overflow-wrap:break-word;">
                      <div style="font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc); line-height:1.35;">${escapeHtml(cleanTopic)}</div>
                      <div style="font-size:12px; color:var(--admin-text-muted, #94a3b8); margin-top:2px;">${escapeHtml(pay.theme || 'Storytelling')}</div>
                      ${vocab.length > 0 ? `<div style="font-size:12px; color:var(--cyan-adaptive); margin-top:6px; line-height:1.4; word-break:normal;">${vocab.map(v => escapeHtml(v)).join(' · ')}</div>` : ''}
                    </td>
                    ${qCellsHtml}
                  </tr>
                `;
              }).join('');

              qbContainer.innerHTML = `
                <div class="table-wrap" style="flex:1 1 0; min-height:0; height:100%; overflow:auto; border-radius:10px;">
                  <table id="storytelling-qb-table" class="datagrid-table" style="width:2290px; min-width:2290px; border-collapse:collapse; table-layout:fixed;">
                    <colgroup>
                      <col style="width:70px;">
                      <col style="width:220px;">
                      ${Array.from({ length: 10 }, () => `<col style="width:200px;">`).join('')}
                    </colgroup>
                    <thead class="datagrid-thead">
                      <tr>
                        <th class="col-sticky col-sticky-1" style="position:sticky; left:0; top:0; z-index:12; width:70px; min-width:70px; background:var(--admin-header-bg, #111111); text-align:center;">THEME</th>
                        <th class="col-sticky col-sticky-2 super-hdr-divider" style="position:sticky; left:70px; top:0; z-index:12; width:220px; min-width:220px; background:var(--admin-header-bg, #111111); text-align:center; padding:0 10px;">TOPIC</th>
                        ${Array.from({ length: 10 }, (_, i) => `<th style="position:sticky; top:0; z-index:8; width:200px; min-width:200px; background:var(--admin-header-bg, #111111); text-align:center;">Q${i + 1}</th>`).join('')}
                      </tr>
                    </thead>
                    <tbody>
                      ${rowsHtml || `<tr><td colspan="12" style="text-align:center; padding:20px; color:var(--admin-text-muted, #64748b);">No topics found.</td></tr>`}
                    </tbody>
                  </table>
                </div>
              `;

              if (typeof window.setBottomInfobar === 'function') {
                const leftHtml = `
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:nowrap;">
                    ${weekButtons.map(w => `
                      <button type="button" onclick="window._storyQbWeekFilter='${w.code}'; window.renderClassHub(document.getElementById('admin-content-area'));"
                        style="height:30px; padding:0 10px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; white-space:nowrap; border:1px solid ${activeWeek === w.code ? 'var(--grade-d, #f47c2d)' : 'rgba(255,255,255,0.14)'}; background:${activeWeek === w.code ? 'rgba(244, 124, 45,0.18)' : 'transparent'}; color:${activeWeek === w.code ? 'var(--grade-d, #f47c2d)' : 'var(--admin-text-muted, #cbd5e1)'};">
                        ${escapeHtml(w.label)}
                      </button>
                    `).join('')}
                  </div>
                `;
                window._refreshStoryQb = () => {
                  try { clearAdminCache(); } catch (_) {}
                  window._classHubCache = {};
                  window.renderClassHub(document.getElementById('admin-content-area'));
                };
                const totalQs = filtered.reduce((acc, t) => acc + (Array.isArray(t.payload?.questions) ? t.payload.questions.length : 0), 0);
                const rightHtml = `
                  <div style="display:flex; align-items:center; gap:10px;">
                    <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">${filtered.length} Topics &bull; ${totalQs} Questions</span>
                    <button type="button" onclick="window._refreshStoryQb && window._refreshStoryQb()"
                      style="height:30px; padding:0 10px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; white-space:nowrap; border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.14); color:var(--primary-tactical);">
                      Sync Questions
                    </button>
                  </div>
                `;
                window.setBottomInfobar(leftHtml, rightHtml);
              }
            } else {
              await renderBasicEnglishQuestionBank(qbContainer, {
                classId,
                institutionId: currentClass?.institution_id || null,
                programId: currentClass?.program_id || null,
                levelId: currentClass?.level_id || null,
                classTests,
                onSynced: () => {
                  if (window._classHubCache) delete window._classHubCache[classId];
                  if (typeof window._switchClassHubTab === 'function') {
                    window._switchClassHubTab('tests');
                  } else {
                    window._classHubActiveTab = 'tests';
                    window.renderClassHub(document.getElementById('admin-content-area'));
                  }
                }
              });
            }
          }
        } else if (window._classHubActiveTab === 'analytics') {
          const analyticsContainer = document.getElementById('class-analytics-container');
          if (analyticsContainer) {
            await renderClassVocabularyAnalytics(analyticsContainer, {
              classId,
              className,
              currentClass,
              classTests,
              allStudents: classStudents,
              allBatches,
              batchMap
            });
          }
        } else if (window._classHubActiveTab === 'tests') {
          const formatDur = (m) => {
            const mins = Number(m || 0);
            if (mins >= 60) {
              const h = Math.floor(mins / 60);
              const rem = mins % 60;
              return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
            }
            return `${mins} min`;
          };

          const isVocabClassTable = Boolean(currentClass && isVocabularyClass(currentClass));
          const hasPhrasesInClass = isVocabClassTable && (testsGridData || []).some(r => (r.phrasesCount || 0) > 0);

          if (isBasicEnglishClass) {
            const gridContainer = document.getElementById('class-tests-grid');
            const renderBasicPanels = () => {
              if (!gridContainer) return;
              const isEditOn = document.body.classList.contains('global-edit-mode-on') || (typeof window.isGlobalEditModeActive === 'function' && window.isGlobalEditModeActive());

              const renderStatusCell = (row) => {
                const st = String(row.status || 'draft').toLowerCase();
                const isPub = st === 'published';
                return isEditOn
                  ? `<select class="form-control form-control-sm input-test-status-select" data-test-id="${row.id}" data-test-title="${escapeHtml(row.title || 'Test')}" data-original-status="${st}" style="height:20px !important; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); border-radius:10px; color:${isPub ? 'var(--grade-a)' : '#94a3b8'}; padding:0 6px;">
                      <option value="published" ${isPub ? 'selected' : ''}>Published</option>
                      <option value="draft" ${!isPub ? 'selected' : ''}>Draft</option>
                    </select>`
                  : `<span style="font-size:12px; font-weight:var(--fw-strong); color:${isPub ? 'var(--grade-a)' : '#94a3b8'};">${isPub ? 'Published' : 'Draft'}</span>`;
              };

              const renderTitleCell = (row) => isEditOn
                ? `<input type="text" class="form-control form-control-sm input-test-title" data-test-id="${row.id}" data-original-val="${escapeHtml(row.title || '')}" value="${escapeHtml(row.title || '')}" style="height:20px !important; font-size:12px; font-weight:var(--fw-strong); width:100%; min-width:0; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); border-radius:10px; color:var(--admin-text-main, #f8fafc); padding:0 6px; box-sizing:border-box;" />`
                : `<span class="fw-600" style="color:var(--clr-text-1); font-size:12px; white-space:normal; word-break:break-word; line-height:1.3;" title="${escapeHtml(row.title)}">${escapeHtml(row.title)}</span>`;

              const descRows = testsGridData.filter(r => String(r.answerType || '').toLowerCase() === 'description');
              const selRows = testsGridData.filter(r => String(r.answerType || '').toLowerCase() !== 'description');

              const basicExamStyles = `
                <style>
                  .basic-exam-stack {
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                    width: 100%;
                    height: auto;
                    min-height: 0;
                    overflow-y: auto;
                    overflow-x: hidden;
                  }
                  .basic-exam-wrap {
                    flex: 0 0 auto !important;
                    width: 100% !important;
                    height: auto !important;
                    min-height: 0 !important;
                    max-height: none !important;
                    overflow-x: hidden !important;
                    overflow-y: visible !important;
                    border-radius: 10px !important;
                    background: #ffffff !important;
                    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08) !important;
                  }
                  .basic-exam-table {
                    width: 100% !important;
                    max-width: 100% !important;
                    table-layout: fixed !important;
                    border-collapse: collapse !important;
                  }
                  .basic-exam-table th,
                  .basic-exam-table td {
                    white-space: normal !important;
                    word-break: normal !important;
                    overflow-wrap: break-word !important;
                    overflow: visible !important;
                    text-overflow: clip !important;
                    padding: 6px 6px !important;
                    line-height: 1.3 !important;
                    vertical-align: middle !important;
                    box-sizing: border-box !important;
                  }
                  .basic-exam-table tbody tr {
                    height: auto !important;
                    min-height: 40px !important;
                  }
                </style>
              `;

              const descTableHtml = descRows.length > 0 ? `
                <div class="table-wrap basic-exam-wrap">
                  <table class="data-table basic-exam-table">
                    <colgroup>
                      <col style="width:4%;" />
                      <col style="width:5%;" />
                      <col style="width:12%;" />
                      <col style="width:11%;" />
                      <col style="width:12%;" />
                      <col style="width:12%;" />
                      <col style="width:6%;" />
                      <col style="width:7%;" />
                      <col style="width:7%;" />
                      <col style="width:6%;" />
                      <col style="width:11%;" />
                      <col style="width:7%;" />
                    </colgroup>
                    <thead>
                      <tr class="datagrid-super-header-row" style="height:30px;">
                        <th colspan="3" class="super-hdr super-hdr-divider" style="height:30px; text-align:center; color:var(--quad-a, #ef4444) !important;">TEST IDENTITY</th>
                        <th colspan="4" class="super-hdr super-hdr-divider" style="height:30px; text-align:center; color:var(--quad-c) !important;">DESCRIPTION EXAM (TELL ME WHAT YOU SEE)</th>
                        <th colspan="5" class="super-hdr" style="height:30px; text-align:center; color:#ffffff !important;">RULES &amp; STATUS</th>
                      </tr>
                      <tr class="datagrid-sub-header-row" style="height:30px;">
                        <th style="text-align:center; color:var(--quad-a, #ef4444) !important;">LEVEL</th>
                        <th style="text-align:center; color:var(--quad-a, #ef4444) !important;">TYPE</th>
                        <th class="super-hdr-divider" style="text-align:left; color:var(--quad-a, #ef4444) !important;">TITLE</th>
                        <th style="text-align:center; color:var(--quad-c) !important;">MODULE</th>
                        <th style="text-align:center; color:var(--quad-c) !important;">FORMAT</th>
                        <th style="text-align:center; color:var(--quad-c) !important;">WORKFLOW</th>
                        <th class="super-hdr-divider" style="text-align:center; color:var(--quad-c) !important;">DURATION</th>
                        <th style="text-align:center; color:#ffffff !important;">PASSING SCORE</th>
                        <th style="text-align:center; color:#ffffff !important;">MIN POINTS</th>
                        <th style="text-align:center; color:#ffffff !important;">ORDER</th>
                        <th style="text-align:center; color:#ffffff !important;">CODE</th>
                        <th style="text-align:center; color:#ffffff !important;">STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${descRows.map(row => {
                        const pay = row._raw?.payload || {};
                        const passRate = row.minScore || 60;
                        const qTotal = pay.total_questions || 20;
                        const durLabel = formatDur(row.timeLimit || 60);
                        return `
                          <tr>
                            <td style="text-align:center; font-size:12px;">${escapeHtml(row.level || '1st')}</td>
                            <td style="text-align:center; font-size:12px; color:var(--exam-color, #ef4444); font-weight:var(--fw-strong);">Exam</td>
                            <td class="super-hdr-divider" style="text-align:left; font-size:12px;">${renderTitleCell(row)}</td>
                            <td style="text-align:center; font-size:12px; color:var(--quad-c); font-weight:var(--fw-strong);">Description (Point &amp; Speak + Camera)</td>
                            <td style="text-align:center; font-size:12px;">${qTotal} Sentences (5× THIS, THAT, THESE, THOSE)</td>
                            <td style="text-align:center; font-size:12px;">Take Photo → Unlock Mic → Speech + OSASCOMP</td>
                            <td class="super-hdr-divider" style="text-align:center; font-size:12px;">${escapeHtml(durLabel)}</td>
                            <td style="text-align:center; font-size:12px; color:var(--grade-c, #facc15); font-weight:var(--fw-strong);">${passRate}%</td>
                            <td style="text-align:center; font-size:12px; color:var(--quad-c); font-weight:var(--fw-strong);">${Math.round((passRate / 100) * qTotal)} PTS</td>
                            <td style="text-align:center; font-size:12px;">${escapeHtml(row.questionOrder || 'Random')}</td>
                            <td style="text-align:center; font-size:12px;">${escapeHtml(row.shellCode || 'EXAM')}</td>
                            <td style="text-align:center; font-size:12px;">${renderStatusCell(row)}</td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              ` : '';

              const selTableHtml = selRows.length > 0 ? `
                <div class="table-wrap basic-exam-wrap">
                  <table class="data-table basic-exam-table">
                    <colgroup>
                      <col style="width:4%;" />
                      <col style="width:5%;" />
                      <col style="width:12%;" />
                      <col style="width:10%;" />
                      <col style="width:8%;" />
                      <col style="width:10%;" />
                      <col style="width:8%;" />
                      <col style="width:7%;" />
                      <col style="width:6%;" />
                      <col style="width:6%;" />
                      <col style="width:6%;" />
                      <col style="width:11%;" />
                      <col style="width:7%;" />
                    </colgroup>
                    <thead>
                      <tr class="datagrid-super-header-row" style="height:30px;">
                        <th colspan="3" class="super-hdr super-hdr-divider" style="height:30px; text-align:center; color:var(--quad-a, #ef4444) !important;">TEST IDENTITY</th>
                        <th colspan="4" class="super-hdr super-hdr-divider" style="height:30px; text-align:center; color:var(--quad-c) !important;">SELECTION EXAM (100 QUESTIONS EXAM)</th>
                        <th colspan="6" class="super-hdr" style="height:30px; text-align:center; color:#ffffff !important;">RULES &amp; STATUS</th>
                      </tr>
                      <tr class="datagrid-sub-header-row" style="height:30px;">
                        <th style="text-align:center; color:var(--quad-a, #ef4444) !important;">LEVEL</th>
                        <th style="text-align:center; color:var(--quad-a, #ef4444) !important;">TYPE</th>
                        <th class="super-hdr-divider" style="text-align:left; color:var(--quad-a, #ef4444) !important;">TITLE</th>
                        <th style="text-align:center; color:var(--quad-c) !important;">MODULE</th>
                        <th style="text-align:center; color:var(--quad-c) !important;">PHASE 1 (WARM UP)</th>
                        <th style="text-align:center; color:var(--quad-c) !important;">PHASE 2 (CORE)</th>
                        <th class="super-hdr-divider" style="text-align:center; color:var(--quad-c) !important;">PHASE 3 (BONUS)</th>
                        <th style="text-align:center; color:#ffffff !important;">DURATION</th>
                        <th style="text-align:center; color:#ffffff !important;">PASSING SCORE</th>
                        <th style="text-align:center; color:#ffffff !important;">MIN POINTS</th>
                        <th style="text-align:center; color:#ffffff !important;">ORDER</th>
                        <th style="text-align:center; color:#ffffff !important;">CODE</th>
                        <th style="text-align:center; color:#ffffff !important;">STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${selRows.map(row => {
                        const pay = row._raw?.payload || {};
                        const passRate = row.minScore || 60;
                        const warmSec = Number(pay.warmup_per_question_seconds || 60);
                        const coreSec = Number(pay.per_question_seconds || 30);
                        const bonusSec = Number(pay.bonus_per_question_seconds || 60);
                        const qTotal = pay.topic_questions_count || row.qCount || 100;
                        const durLabel = `${formatDur(row.timeLimit || 55)} (${coreSec}s/Q)`;
                        return `
                          <tr>
                            <td style="text-align:center; font-size:12px;">${escapeHtml(row.level || '1st')}</td>
                            <td style="text-align:center; font-size:12px; color:var(--exam-color, #ef4444); font-weight:var(--fw-strong);">Exam</td>
                            <td class="super-hdr-divider" style="text-align:left; font-size:12px;">${renderTitleCell(row)}</td>
                            <td style="text-align:center; font-size:12px; color:var(--quad-c); font-weight:var(--fw-strong);">Selection (4-Option MCQ)</td>
                            <td style="text-align:center; font-size:12px; color:var(--quad-c);">3 Live Qs • ${warmSec}s/Q</td>
                            <td style="text-align:center; font-size:12px; color:var(--quad-c);">${qTotal} Topic Qs • ${coreSec}s/Q (Auto-Next)</td>
                            <td class="super-hdr-divider" style="text-align:center; font-size:12px; color:#a855f7;">2 Bonus Qs • ${bonusSec}s/Q</td>
                            <td style="text-align:center; font-size:12px;">${escapeHtml(durLabel)}</td>
                            <td style="text-align:center; font-size:12px; color:var(--grade-c, #facc15); font-weight:var(--fw-strong);">${passRate}%</td>
                            <td style="text-align:center; font-size:12px; color:var(--quad-c); font-weight:var(--fw-strong);">${Math.round((passRate / 100) * qTotal)} PTS</td>
                            <td style="text-align:center; font-size:12px;">${escapeHtml(row.questionOrder || 'Random')}</td>
                            <td style="text-align:center; font-size:12px;">${escapeHtml(row.shellCode || 'EXAM')}</td>
                            <td style="text-align:center; font-size:12px;">${renderStatusCell(row)}</td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              ` : '';

              gridContainer.innerHTML = `${basicExamStyles}<div class="basic-exam-stack">${descTableHtml}${selTableHtml}</div>`;
            };
            renderBasicPanels();
            window._classAsmGridInstance = { render: renderBasicPanels };
            if (!window._classTestsEditModeBound) {
              window._classTestsEditModeBound = true;
              window.addEventListener('admin-edit-mode-changed', () => {
                if (document.getElementById('class-tests-grid') && window._classAsmGridInstance) {
                  window._classAsmGridInstance.render();
                }
                if (window._classHubActiveTab === 'tests' && typeof window.syncClassHubLowerPanel === 'function') {
                  window.syncClassHubLowerPanel('tests');
                }
              });
            }
          } else {
          const classAsmSuperHeaders = isVocabClassTable
            ? (hasPhrasesInClass
                ? [
                    { label: 'TEST IDENTITY', colSpan: 3, className: 'super-hdr super-hdr-divider' },
                    { label: 'WORDS', colSpan: 6, className: 'super-hdr super-hdr-divider', style: 'color:var(--quad-c) !important;' },
                    { label: 'PHRASES', colSpan: 6, className: 'super-hdr super-hdr-divider', style: 'color:#c084fc !important;' },
                    { label: 'REMEDIAL', colSpan: 4, className: 'super-hdr super-hdr-divider', style: 'color:var(--grade-c, #facc15) !important;' },
                    { label: 'RULES & QUESTIONS', colSpan: 4, className: 'super-hdr super-hdr-divider' },
                    { label: 'CHAIN & STATUS', colSpan: 3, className: 'super-hdr' }
                  ]
                : [
                    { label: 'TEST IDENTITY', colSpan: 3, className: 'super-hdr super-hdr-divider' },
                    { label: 'WORDS', colSpan: 5, className: 'super-hdr super-hdr-divider', style: 'color:var(--quad-c) !important;' },
                    { label: 'REMEDIAL', colSpan: 4, className: 'super-hdr super-hdr-divider', style: 'color:var(--grade-c, #facc15) !important;' },
                    { label: 'RULES & QUESTIONS', colSpan: 4, className: 'super-hdr super-hdr-divider' },
                    { label: 'CHAIN & STATUS', colSpan: 3, className: 'super-hdr' }
                  ])
            : [
                { label: 'TEST IDENTITY', colSpan: 3, className: 'super-hdr super-hdr-divider' },
                ...(!isStorytellingClass ? [{ label: 'REMEDIAL', colSpan: 4, className: 'super-hdr super-hdr-divider', style: 'color:var(--grade-c, #facc15) !important;' }] : []),
                { label: 'RULES & QUESTIONS', colSpan: 6, className: 'super-hdr super-hdr-divider' },
                { label: 'CHAIN & STATUS', colSpan: 3, className: 'super-hdr' }
              ];

          const classAsmGrid = new window.DataGrid({
            container: document.getElementById('class-tests-grid'),
            tableId: 'class-tests-table',
            tableLayout: 'fixed',
            data: testsGridData,
            pageSize: 50,
            hideToolbar: true,
            autoFitOnMount: false,
            searchKeys: ['title', 'shellCode', 'status', 'TestCategory'],
            bulkActions: false,  // Rule 13: Checkbox columns purged
            superHeaders: classAsmSuperHeaders,
            customBulkActions: [
              {
                label: `${getSvgIcon('zap', 14)} Bulk Edit`,
                className: 'btn-primary',
                onClick: (selectedIds) => {
                  window.openBulkEditTestsModal(selectedIds, () => {
                    window.renderClassHub(document.getElementById('admin-content-area'));
                  });
                }
              }
            ],
            sortComparator: (sortKey, direction, a, b) => {
              if (sortKey === 'shellCode' || sortKey === 'order') {
                const codeA = String(a.shellCode || a.order || '');
                const codeB = String(b.shellCode || b.order || '');
                const cmp = codeA.localeCompare(codeB, undefined, {
                  numeric: true,
                  ignorePunctuation: true,
                  sensitivity: 'base'
                });
                return direction === 'asc' ? cmp : -cmp;
              }
            },
            initialSortKey: 'shellCode',
            initialSortAsc: true,
            columns: [
              {
                key: 'level',
                label: 'LEVEL',
                sortable: true,
                width: '60px',
                align: 'center',
                render: (val, row) => {
                  const lvlStr = String(row.level ?? '—').trim();
                  const lvlColor = /^1/i.test(lvlStr) ? 'var(--grade-e)' : /^2/i.test(lvlStr) ? 'var(--grade-c)' : /^3/i.test(lvlStr) ? 'var(--grade-a)' : 'var(--bev-purple, #6b21a8)';
                  return `<span style="font-size:12px; color:${lvlStr === '—' ? 'var(--clr-text-3)' : lvlColor} !important; font-weight:400; white-space:nowrap;">${escapeHtml(lvlStr)}</span>`;
                }
              },
              {
                key: 'TestCategory',
                label: 'TYPE',
                sortable: true,
                width: '75px',
                align: 'center',
                render: (val, row) => {
                  const formInfo = resolveTestForm(row._raw || {
                    test_type: row.TestCategory,
                    category: row.TestCategory,
                    shell_code: row.shellCode,
                    title: row.title
                  });
                  const colorMap = {
                    EXAM: 'var(--exam-color, #ef4444)',
                    QUIZ: 'var(--quad-c)',
                    TASK: '#facc15',
                    DRILL: 'var(--task-color, #6ce615)',
                    PRETEST: '#a855f7'
                  };
                  const color = colorMap[formInfo.form] || 'var(--task-color, #6ce615)';
                  return `<span style="font-size:12px; color:${color}; font-weight:var(--fw-strong); white-space:nowrap;">${formInfo.label}</span>`;
                }
              },
              {
                // Flex Primary Column — absorbs all remaining viewport space (§TABLE-FLEX-PRIMARY)
                key: 'title',
                label: 'TITLE',
                sortable: true,
                minWidth: '240px',
                render: (val, row) => {
                  const dispTitle = isDrill(row._raw || row)
                    ? String(row.title || '').replace(/\bTask\b/gi, 'Drill')
                    : String(row.title || '');
                  const isEditOn = document.body.classList.contains('global-edit-mode-on') || (typeof window.isGlobalEditModeActive === 'function' && window.isGlobalEditModeActive());
                  if (isEditOn) {
                    return `<input type="text" class="form-control form-control-sm input-test-title" data-test-id="${row.id}" data-original-val="${escapeHtml(row.title || '')}" value="${escapeHtml(row.title || '')}" style="height:20px !important; font-size:12px; font-weight:var(--fw-strong); width:100%; min-width:240px; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); border-radius:10px; color:var(--admin-text-main, #f8fafc); padding:0 6px; box-sizing:border-box;" />`;
                  }
                  return `<div class="fw-600" style="color:var(--clr-text-1); font-size:12px; white-space:nowrap; overflow:hidden; min-width:240px;" title="${escapeHtml(dispTitle)}">${escapeHtml(dispTitle)}</div>`;
                }
              },
              ...(isVocabClassTable ? [
                {
                  key: 'wordsCount',
                  label: 'COUNT',
                  shortLabel: 'COUNT',
                  sortable: true,
                  width: '70px',
                  align: 'center',
                  render: (val, row) => {
                    if (row.isVocab === false) return `<span class="text-muted" style="font-size:12px;">—</span>`;
                    const count = row.wordsCount || 0;
                    if (count <= 0) return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    return `<span style="font-size:12px; color:var(--clr-text-1); font-variant-numeric:tabular-nums;" title="${count} Words in test">${count}</span>`;
                  }
                },
                {
                  key: 'wordsAnswerType',
                  label: 'MODE',
                  sortable: true,
                  width: '85px',
                  align: 'center',
                  render: (val, row) => {
                    const mode = String(row.wordsAnswerType || '—');
                    if (mode === '—') return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    return `<span style="font-size:12px; color:var(--clr-text-1); white-space:nowrap;">${escapeHtml(mode)}</span>`;
                  }
                },
                {
                  key: 'wordsPerQSec',
                  label: 'PACE',
                  sortable: true,
                  width: '70px',
                  align: 'center',
                  render: (val, row) => {
                    if (row.isVocab === false || !row.wordsPerQSec || row.wordsPerQSec <= 0) {
                      return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    }
                    const sec = Number(row.wordsPerQSec);
                    const mins = Number(row.wordsTimeLimit || 0);
                    return `<span style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-variant-numeric:tabular-nums;" title="Words Pace: ${sec}s / question (${formatDur(mins)})">${sec} s</span>`;
                  }
                },
                ...(hasPhrasesInClass ? [
                {
                  key: 'wordsTimeLimit',
                  label: 'DUR',
                  sortable: true,
                  width: '70px',
                  align: 'center',
                  render: (val, row) => {
                    if (row.isVocab === false || !row.wordsTimeLimit || row.wordsTimeLimit <= 0) {
                      return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    }
                    const mins = Number(row.wordsTimeLimit);
                    return `<span style="font-size:12px; color:var(--clr-text-1); white-space:nowrap; font-variant-numeric:tabular-nums;" title="Words Section Duration (${mins} min)">${formatDur(mins)}</span>`;
                  }
                }
                ] : []),
                {
                  key: 'wordsPassingScore',
                  label: 'PASS',
                  sortable: true,
                  width: '55px',
                  align: 'center',
                  render: (val, row) => {
                    const currentMin = row.minScore || 60;
                    return `<span style="font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:var(--admin-text-main, var(--clr-text-1));" title="Words Passing Score: ${currentMin}%">${currentMin}%</span>`;
                  }
                },
                {
                  key: 'wordsMinPoints',
                  label: 'MIN PTS',
                  sortable: true,
                  width: '65px',
                  align: 'center',
                  render: (val, row) => {
                    const passPct = Number(row.minScore || 60);
                    const wCount = Number(row.wordsCount || 0);
                    if (wCount <= 0) return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    const minPts = Math.round((passPct / 100) * wCount);
                    return `<span style="font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:var(--admin-text-main, var(--clr-text-1));" title="Words Min Points: ${minPts} / ${wCount} PTS (${passPct}%)">${minPts}</span>`;
                  }
                },
                ...(hasPhrasesInClass ? [
                {
                  key: 'phrasesCount',
                  label: 'COUNT',
                  shortLabel: 'COUNT',
                  sortable: true,
                  width: '70px',
                  align: 'center',
                  render: (val, row) => {
                    if (row.isVocab === false) return `<span class="text-muted" style="font-size:12px;">—</span>`;
                    const count = row.phrasesCount || 0;
                    if (count <= 0) return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    return `<span style="font-size:12px; color:var(--clr-text-1); font-variant-numeric:tabular-nums;" title="${count} Phrases in test">${count}</span>`;
                  }
                },
                {
                  key: 'phrasesAnswerType',
                  label: 'MODE',
                  sortable: true,
                  width: '85px',
                  align: 'center',
                  render: (val, row) => {
                    const mode = String(row.phrasesAnswerType || '—');
                    if (mode === '—') return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    return `<span style="font-size:12px; color:var(--clr-text-1); white-space:nowrap;">${escapeHtml(mode)}</span>`;
                  }
                },
                {
                  key: 'phrasesPerQSec',
                  label: 'PACE',
                  sortable: true,
                  width: '70px',
                  align: 'center',
                  render: (val, row) => {
                    if (row.isVocab === false || !row.phrasesPerQSec || row.phrasesPerQSec <= 0) {
                      return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    }
                    const sec = Number(row.phrasesPerQSec);
                    const mins = Number(row.phrasesTimeLimit || 0);
                    return `<span style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-variant-numeric:tabular-nums;" title="Phrases Pace: ${sec}s / question (${formatDur(mins)})">${sec} s</span>`;
                  }
                },
                {
                  key: 'phrasesTimeLimit',
                  label: 'DUR',
                  sortable: true,
                  width: '70px',
                  align: 'center',
                  render: (val, row) => {
                    if (row.isVocab === false || !row.phrasesTimeLimit || row.phrasesTimeLimit <= 0) {
                      return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    }
                    const mins = Number(row.phrasesTimeLimit);
                    return `<span style="font-size:12px; color:var(--clr-text-1); white-space:nowrap; font-variant-numeric:tabular-nums;" title="Phrases Section Duration (${mins} min)">${formatDur(mins)}</span>`;
                  }
                },
                {
                  key: 'phrasesPassingScore',
                  label: 'PASS',
                  sortable: true,
                  width: '55px',
                  align: 'center',
                  render: (val, row) => {
                    const currentMin = row.minScore || 60;
                    return `<span style="font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:var(--admin-text-main, var(--clr-text-1));" title="Phrases Passing Score: ${currentMin}%">${currentMin}%</span>`;
                  }
                },
                {
                  key: 'phrasesMinPoints',
                  label: 'MIN PTS',
                  sortable: true,
                  width: '65px',
                  align: 'center',
                  render: (val, row) => {
                    const passPct = Number(row.minScore || 60);
                    const pCount = Number(row.phrasesCount || 0);
                    if (pCount <= 0) return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                    const minPts = Math.round((passPct / 100) * pCount);
                    return `<span style="font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:var(--admin-text-main, var(--clr-text-1));" title="Phrases Min Points: ${minPts} / ${pCount} PTS (${passPct}%)">${minPts}</span>`;
                  }
                }
                ] : []),
              ] : []),
              ...(!isStorytellingClass ? [
              {
                key: 'remMode',
                label: 'MODE',
                sortable: true,
                width: '85px',
                align: 'center',
                render: (val, row) => {
                  const m = String(row.remMode || '—');
                  if (m === '—') return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                  return `<span style="font-size:12px; color:var(--clr-text-1); white-space:nowrap;">${escapeHtml(m)}</span>`;
                }
              },
              {
                key: 'remPace',
                label: 'PACE',
                sortable: true,
                width: '90px',
                align: 'center',
                render: (val, row) => {
                  const p = String(row.remPace || '—');
                  if (p === '—') return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                  return `<span style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-variant-numeric:tabular-nums;">${escapeHtml(p)}</span>`;
                }
              },
              {
                key: 'remPass',
                label: 'PASS',
                sortable: true,
                width: '55px',
                align: 'center',
                render: (val, row) => {
                  const p = String(row.remPass || '—');
                  if (p === '—') return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                  return `<span style="font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-main, var(--clr-text-1)); white-space:nowrap; font-variant-numeric:tabular-nums;" title="Remedial Passing Score (-20% penalty)">${escapeHtml(p)}</span>`;
                }
              },
              {
                key: 'remMinPoints',
                label: 'MIN PTS',
                sortable: true,
                width: '65px',
                align: 'center',
                render: (val, row) => {
                  const pStr = String(row.remPass || '—');
                  if (pStr === '—') return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                  const pct = parseFloat(pStr) || 60;
                  const topicCount = row._raw?.payload?.topic_questions_count;
                  const qTotal = topicCount !== undefined && topicCount !== null ? Number(topicCount) : (Number(row.qCount) || 0);
                  if (qTotal <= 0) return `<span style="font-size:12px; color:var(--clr-text-3);">—</span>`;
                  const minPts = Math.round((pct / 100) * qTotal);
                  return `<span style="font-size:12px; font-weight:var(--fw-body); color:var(--admin-text-main, var(--clr-text-1)); white-space:nowrap; font-variant-numeric:tabular-nums;" title="Remedial Min Points: ${minPts} / ${qTotal} PTS (${pct}%)">${minPts}</span>`;
                }
              }
              ] : []),
              ...(!isVocabClassTable ? [{
                key: 'answerType',
                label: 'MODULE',
                sortable: true,
                width: '120px',
                align: 'center',
                render: (val, row) => {
                  const mod = String(row.answerType || 'Selection');
                  return `<span style="font-size:12px; color:var(--admin-text-main, var(--clr-text-1)); font-weight:var(--fw-body); white-space:nowrap;">${escapeHtml(mod)}</span>`;
                }
              }] : []),
              ...(isVocabClassTable ? [{
                key: 'repetitions',
                label: 'REPS',
                shortLabel: 'REPS',
                microLabel: 'REP',
                sortable: true,
                width: '70px',
                align: 'center',
                render: (val, row) => {
                  const isExam = String(row.TestCategory || '').toLowerCase().includes('exam');
                  if (isExam) {
                    return `<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-3); font-variant-numeric:tabular-nums;" title="Milestone Exam (1x Final)">1x</span>`;
                  }
                  const rCount = row.repetitions || 3;
                  return `<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-1); font-variant-numeric:tabular-nums;" title="${rCount}x Repetitions Target">${rCount}x</span>`;
                }
              }] : []),
              ...(!isVocabClassTable ? [
              {
                key: 'minScore',
                label: 'PASS',
                sortable: true,
                width: '65px',
                align: 'center',
                render: (val, row) => {
                  const currentMin = row.minScore || 60;
                  const passColor = 'var(--admin-text-main, var(--clr-text-1))';
                  const isEditOn = document.body.classList.contains('global-edit-mode-on') || (typeof window.isGlobalEditModeActive === 'function' && window.isGlobalEditModeActive());
                  if (isEditOn) {
                    return `<div style="display:inline-flex; align-items:center; gap:3px;">
                      <input type="number" min="1" max="100" class="form-control form-control-sm input-test-pass-score" data-test-id="${row.id}" data-original-val="${currentMin}" value="${currentMin}" style="width:46px; height:20px !important; text-align:center; font-weight:var(--fw-strong); color:${passColor}; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); border-radius:10px; font-size:12px; padding:0 4px;" />
                      <span style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">%</span>
                    </div>`;
                  }
                  return `<span style="font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:${passColor};" title="Passing Score: ${currentMin}%">${currentMin}%</span>`;
                }
              },
              {
                key: 'minPoints',
                label: 'MIN PTS',
                sortable: true,
                width: '70px',
                align: 'center',
                render: (val, row) => {
                  const passPct = Number(row.minScore || 60);
                  const pay = row._raw?.payload || {};
                  const explicitPts = pay.min_points != null ? Number(pay.min_points) : null;
                  const minPts = explicitPts != null ? explicitPts : passPct;
                  return `<span style="font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; color:var(--admin-text-main, var(--clr-text-1));" title="Minimum Points: ${minPts} / 100 PTS (${passPct}%)">${minPts} PTS</span>`;
                }
              }
              ] : []),
              {
                key: 'questionOrder',
                label: 'ORDER',
                sortable: true,
                width: '85px',
                align: 'center',
                render: (val, row) => {
                  const isEditOn = document.body.classList.contains('global-edit-mode-on') || (typeof window.isGlobalEditModeActive === 'function' && window.isGlobalEditModeActive());
                  const isRand = String(row.questionOrder || '').toLowerCase().includes('rand');
                  if (isEditOn) {
                    return `<select class="form-control form-control-sm select-test-order" data-test-id="${row.id}" style="height:20px !important; font-size:12px; font-weight:var(--fw-strong); width:100%; background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); border-radius:10px; color:${isRand ? 'var(--quad-c)' : '#94a3b8'}; padding:0 4px; box-sizing:border-box;">
                      <option value="random" ${isRand ? 'selected' : ''}>Random</option>
                      <option value="sequential" ${!isRand ? 'selected' : ''}>Sequential</option>
                    </select>`;
                  }
                  const accessLabel = isRand ? 'Random' : 'Sequential';
                  return `<span style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-weight:var(--fw-body);">${accessLabel}</span>`;
                }
              },
              {
                key: 'qCount',
                label: 'QUESTIONS',
                sortable: true,
                width: '105px',
                align: 'center',
                render: (val, row) => {
                  const topicCount = row._raw?.payload?.topic_questions_count;
                  const count = topicCount !== undefined && topicCount !== null ? Number(topicCount) : (row.qCount || 0);
                  const isVault = !!row.qIsVault && row.isVocab !== false && !row._raw?.payload?.answer_type?.includes('description');
                  if (row.isVocab === false && count <= 0) {
                    return `<span class="text-muted" style="font-size:12px;">—</span>`;
                  }
                  const hasLive = Boolean(row._raw?.payload?.pin_live_questions);
                  const hasBonus = Boolean(row._raw?.payload?.include_bonus_round);
                  const extraNote = (hasLive || hasBonus) ? ` (${hasLive ? '+3 Live' : ''}${hasLive && hasBonus ? ', ' : ''}${hasBonus ? '+2 Bonus' : ''})` : '';
                  const label = isVault ? `${count} (Vault)` : `${count}`;
                  return `<span class="fw-500" style="color:var(--clr-text-2); font-size:12px; white-space:nowrap; font-variant-numeric:tabular-nums;" title="${isVault ? 'Live question count projected from Vocabulary Vault' : `Question bank total${extraNote}`}">${label}</span>`;
                }
              },
              {
                key: 'timeLimit',
                label: hasPhrasesInClass ? 'TOTAL' : 'DURATION',
                sortable: true,
                width: hasPhrasesInClass ? '85px' : (isVocabClassTable ? '95px' : '115px'),
                align: 'center',
                render: (val, row) => {
                  const mins = Number(row.timeLimit || 60);
                  const perQSec = Number(row._raw?.payload?.per_question_seconds || 0);
                  const durText = perQSec > 0 ? `${formatDur(mins)} (${perQSec}s/Q)` : formatDur(mins);
                  const wMins = Number(row.wordsTimeLimit || 0);
                  const pMins = Number(row.phrasesTimeLimit || 0);
                  const tip = perQSec > 0
                    ? `Warm-up: 1m/Q • Core: ${perQSec}s/Q • Bonus: 1m/Q (Total ${mins}m)`
                    : (hasPhrasesInClass && wMins > 0 && pMins > 0
                        ? `Cumulative Total Duration: ${formatDur(wMins)} Words + ${formatDur(pMins)} Phrases`
                        : `Cumulative Duration (${mins} min)`);
                  return `<span style="font-size:12px; color:var(--clr-text-1); white-space:nowrap; font-variant-numeric:tabular-nums;" title="${tip}">${durText}</span>`;
                }
              },
              {
                key: 'shellCode',
                label: 'CODE',
                sortable: true,
                width: '205px',
                align: 'center',
                render: (val, row) => {
                  if (row.shellCode) {
                    const dispCode = isDrill(row._raw || row)
                      ? String(row.shellCode).replace(/-TASK$/i, '-DRILL').replace(/-TASK-/gi, '-DRILL-')
                      : String(row.shellCode);
                    return `<span style="font-size:12px; color:var(--clr-text-2, #cbd5e1); font-family: var(--font-body, 'Inter', sans-serif); font-weight:var(--fw-body); white-space:nowrap;" title="${escapeHtml(dispCode)}">${escapeHtml(dispCode)}</span>`;
                  }
                  return `<span style="font-size:12px; color:var(--clr-text-3, #94a3b8); font-weight:var(--fw-body); white-space:nowrap;">${row.order || '—'}</span>`;
                }
              },
              {
                key: 'prereq',
                label: 'PREREQUISITE',
                sortable: true,
                width: '205px',
                align: 'center',
                render: (val, row) => {
                  const rawPrereq = row.prereq || '';
                  const prereqDisplay = rawPrereq
                    ? (isVocabClassTable
                        ? String(rawPrereq).replace(/-TASK$/i, '-DRILL').replace(/-TASK-/gi, '-DRILL-')
                        : String(rawPrereq))
                    : '';
                  const isEditOn = document.body.classList.contains('global-edit-mode-on') || (typeof window.isGlobalEditModeActive === 'function' && window.isGlobalEditModeActive());

                  if (isEditOn && row.prereqMode !== 'exempt') {
                    const currentSelectVal = row.prereqMode === 'none'
                      ? '__none__'
                      : (row.prereqMode === 'manual' && row.prereqManualId ? row.prereqManualId : '__auto__');

                    const autoPreview = resolveEffectivePrerequisites({
                      ...(row._raw || {}),
                      payload: { ...(row._raw?.payload || {}), prerequisite_mode: 'auto' }
                    }, classTests).prerequisites
                      .map(p => p.shell_code || p.title || '')
                      .filter(Boolean)
                      .join(' + ');
                    const autoPreviewDisplay = autoPreview
                      ? (isVocabClassTable ? autoPreview.replace(/-TASK$/i, '-DRILL').replace(/-TASK-/gi, '-DRILL-') : autoPreview)
                      : 'None';

                    const candidateOptions = (classTests || [])
                      .filter(t => t && !t.deleted_at && t.id !== row.id)
                      .sort((a, b) => Number(a.display_order ?? 999) - Number(b.display_order ?? 999))
                      .map(t => {
                        const rawLabel = t.shell_code || t.title || 'Test';
                        const dispLabel = isVocabClassTable ? String(rawLabel).replace(/-TASK$/i, '-DRILL').replace(/-TASK-/gi, '-DRILL-') : String(rawLabel);
                        const isDraft = String(t.status || '').toUpperCase() !== 'PUBLISHED';
                        return `<option value="${t.id}" ${currentSelectVal === t.id ? 'selected' : ''} style="color:${isDraft ? 'var(--grade-c)' : '#eeeeee'}; background:var(--hdr-dark);">${escapeHtml(dispLabel)}${isDraft ? ' [Draft]' : ''}</option>`;
                      }).join('');

                    return `<select class="form-control form-control-sm select-test-prereq" data-test-id="${row.id}" data-original-val="${escapeHtml(currentSelectVal)}" style="height:20px !important; font-size:12px; font-weight:var(--fw-body); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.28); border-radius:10px; color:var(--admin-text-main, var(--clr-text-1)); padding:0 4px; width:100%; box-sizing:border-box;">
                      <option value="__auto__" ${currentSelectVal === '__auto__' ? 'selected' : ''} style="color:var(--quad-c); background:var(--hdr-dark);">Auto (${escapeHtml(autoPreviewDisplay)})</option>
                      <option value="__none__" ${currentSelectVal === '__none__' ? 'selected' : ''} style="color:#94a3b8; background:var(--hdr-dark);">None</option>
                      ${candidateOptions}
                    </select>`;
                  }

                  if (!prereqDisplay) {
                    const emptyTitle = row.prereqMode === 'none' ? 'None (No Prerequisite)' : (row.prereqMode === 'auto' ? 'Auto (First test in sequence)' : '');
                    return `<span class="text-muted" style="font-size:12px; font-weight:var(--fw-body);" title="${escapeHtml(emptyTitle)}">—</span>`;
                  }
                  const modeHint = row.prereqMode === 'manual' ? 'Manual prerequisite' : 'Auto-linked by order (skips Draft tests)';
                  return `<span style="font-size:12px; color:var(--clr-text-2, #cbd5e1); font-family: var(--font-body, 'Inter', sans-serif); font-weight:var(--fw-body); white-space:nowrap;" title="${escapeHtml(modeHint + ': ' + prereqDisplay)}">${escapeHtml(prereqDisplay)}</span>`;
                }
              },
              {
                key: 'status',
                label: 'STATUS',
                shortLabel: 'STS',
                microLabel: 'STS',
                sortable: true,
                width: '100px',
                align: 'center',
                render: (val, row) => {
                  const st = String(row.status || 'draft').toLowerCase();
                  const isPub = st === 'published';
                  const isEditOn = document.body.classList.contains('global-edit-mode-on') || (typeof window.isGlobalEditModeActive === 'function' && window.isGlobalEditModeActive());
                  if (isEditOn) {
                    return `<select class="form-control form-control-sm input-test-status-select" data-test-id="${row.id}" data-test-title="${escapeHtml(row.title || 'Test')}" data-original-status="${st}" style="height:20px !important; font-size:12px; font-weight:var(--fw-strong); background:var(--admin-surface-subtle, #0d1424); border:1px solid rgba(255,255,255,0.28); border-radius:10px; color:${isPub ? 'var(--admin-text-main, var(--clr-text-1))' : 'var(--grade-c)'}; padding:0 4px; width:100%; box-sizing:border-box;">
                      <option value="published" ${isPub ? 'selected' : ''} style="color:#eeeeee; background:var(--hdr-dark);">Published</option>
                      <option value="draft" ${!isPub ? 'selected' : ''} style="color:var(--grade-c); background:var(--hdr-dark);">Draft</option>
                      <option value="delete" style="color:var(--grade-e, #ef4444); background:var(--hdr-dark); font-weight:var(--fw-strong);">Delete</option>
                    </select>`;
                  }
                  const displayStatus = st.charAt(0).toUpperCase() + st.slice(1);
                  return `<span style="font-size:12px; font-weight:${isPub ? 'var(--fw-body)' : 'var(--fw-strong)'}; color:${isPub ? 'var(--admin-text-main, var(--clr-text-1))' : 'var(--grade-c)'};">${escapeHtml(displayStatus)}</span>`;
                }
              }
            ]
          });

          window._classAsmGridInstance = classAsmGrid;

          // Wire Edit Mode change listener to update Class Tests DataGrid
          if (!window._classTestsEditModeBound) {
            window._classTestsEditModeBound = true;
            window.addEventListener('admin-edit-mode-changed', () => {
              if (document.getElementById('class-tests-grid') && window._classAsmGridInstance) {
                window._classAsmGridInstance.render();
              }
              if (window._classHubActiveTab === 'tests' && typeof window.syncClassHubLowerPanel === 'function') {
                window.syncClassHubLowerPanel('tests');
              }
            });
          }


          } // End non-Basic-English DataGrid else

          // Sync Class Tests directly from Vocabulary Vault (Scoped strictly to this Class only)
          document.getElementById('btn-sync-class-tests')?.addEventListener('click', async () => {
            const btn = document.getElementById('btn-sync-class-tests');
            if (!btn) return;
            const targetClassId = classId;
            if (!targetClassId) {
              if (window.showToast) window.showToast('Class ID not found.', 'error');
              return;
            }

            try {
              const oldHtml = btn.innerHTML;
              btn.innerHTML = `${getSvgIcon('clock', 14)} Syncing...`;
              btn.disabled = true;
              if (window.showLoading) window.showLoading(`Synchronizing tests for ${currentClass?.name || 'Class'}...`);

              const { syncAllCurriculumTests, clearAdminCache, clearApiCache } = await import('../api.js?v=20270101_v735');
              if (window._classHubCache) delete window._classHubCache[targetClassId];
              clearAdminCache();
              clearApiCache();
              const res = await syncAllCurriculumTests({ classId: targetClassId, force: true });
              clearAdminCache();
              clearApiCache();
              if (window._classHubCache) delete window._classHubCache[targetClassId];

              if (window.hideLoading) window.hideLoading();
              btn.innerHTML = oldHtml;
              btn.disabled = false;

              const msg = `Class Tests synced: ${res.createdCount} new test shells created, ${res.updatedCount} updated!`;
              if (window.showToast) window.showToast(msg, 'success');

              if (window.renderClassHub) {
                window.renderClassHub(document.getElementById('admin-content-area'));
              }
            } catch (err) {
              if (window.hideLoading) window.hideLoading();
              btn.innerHTML = `${getSvgIcon('refresh', 14)} Sync Tests`;
              btn.disabled = false;
              console.error(err);
              if (window.showToast) window.showToast('Sync failed: ' + err.message, 'error');
            }
          });


          // Open Storytelling System Wizard
          document.getElementById('btn-open-storytelling-system')?.addEventListener('click', async () => {
            try {
              const { openStorytellingSystemModal } = await import('./storytelling-system-modal.js?v=20270101_v735');
              await openStorytellingSystemModal({
                classId,
                className: currentClass?.name || 'Storytelling Class',
                onComplete: () => {
                  if (window._classHubCache) delete window._classHubCache[classId];
                  window.renderClassHub(document.getElementById('admin-content-area'));
                }
              });
            } catch (err) {
              console.error(err);
              showToast('Failed to open Storytelling System: ' + err.message, 'error');
            }
          });

          // Open Generator & Curriculum Settings Wizard
          document.getElementById('btn-open-generator-from-class')?.addEventListener('click', async () => {
            try {
              const { openAutoGenerateModal } = await import('./auto-gen-modal.js?v=20270101_v735');
              await openAutoGenerateModal({
                explicitClassId: classId,
                onComplete: () => {
                  if (window._classHubCache) delete window._classHubCache[classId];
                  window.renderClassHub(document.getElementById('admin-content-area'));
                }
              });
            } catch (err) {
              console.error(err);
              showToast('Failed to open wizard: ' + err.message, 'error');
            }
          });

          // Inline Test Passing Score, Status Dropdown, and Rename listener on #class-tests-grid
          const classTestsGridEl = document.getElementById('class-tests-grid');
          if (classTestsGridEl) {
            classTestsGridEl.addEventListener('change', async (e) => {
              // 1. Pass score change
              const passInput = e.target.closest('.input-test-pass-score');
              if (passInput) {
                const testId = passInput.dataset.testId;
                const origVal = parseFloat(passInput.dataset.originalVal) || 60;
                const rawVal = parseFloat(passInput.value);
                if (isNaN(rawVal) || rawVal < 1 || rawVal > 100) {
                  showToast('Passing rate percentage must be between 1% and 100%', 'error');
                  passInput.value = origVal;
                  return;
                }
                const newVal = Math.round(rawVal);
                passInput.value = newVal;
                try {
                  passInput.disabled = true;
                  await updateTestPassingScore(testId, newVal);
                  passInput.dataset.originalVal = newVal;
                  showToast(`Passing rate successfully updated to ${newVal}%`, 'success');
                } catch (err) {
                  console.error(err);
                  showToast('Failed to update passing rate: ' + err.message, 'error');
                  passInput.value = origVal;
                } finally {
                  passInput.disabled = false;
                }
                return;
              }

              // 2. Status select change (published / draft / delete)
              const statusSelect = e.target.closest('.input-test-status-select');
              if (statusSelect) {
                const testId = statusSelect.dataset.testId;
                const testTitle = statusSelect.dataset.testTitle || 'Test';
                const origStatus = statusSelect.dataset.originalStatus || 'draft';
                const newVal = statusSelect.value;

                if (newVal === 'delete') {
                  statusSelect.value = origStatus;
                  statusSelect.style.color = origStatus === 'published' ? 'var(--grade-a)' : '#94a3b8';
                  await window._deleteRecord('tests', testId, testTitle);
                  return;
                }

                if (newVal === 'published' || newVal === 'draft') {
                  try {
                    statusSelect.disabled = true;
                    await adminUpdate('tests', testId, { status: newVal.toUpperCase() });
                    statusSelect.dataset.originalStatus = newVal;
                    statusSelect.style.color = newVal === 'published' ? 'var(--grade-a)' : '#94a3b8';
                    const targetRow = testsGridData.find(t => t.id === testId);
                    if (targetRow) targetRow.status = newVal;
                    if (window._classHubRecords && window._classHubRecords[testId]) {
                      window._classHubRecords[testId].status = newVal.toUpperCase();
                    }
                    const classTestRec = (classTests || []).find(t => t.id === testId);
                    if (classTestRec) classTestRec.status = newVal.toUpperCase();
                    if (typeof clearAdminCache === 'function') clearAdminCache();
                    showToast(`Test status updated to ${newVal.toUpperCase()}`, 'success');
                    if (typeof window._switchClassHubTab === 'function') {
                      window._switchClassHubTab('tests');
                    }
                  } catch (err) {
                    console.error(err);
                    showToast('Failed to update test status: ' + err.message, 'error');
                    statusSelect.value = origStatus;
                  } finally {
                    statusSelect.disabled = false;
                  }
                }
                return;
              }

              // 2b. Prerequisite select change (Auto / None / Specific Test)
              const prereqSelect = e.target.closest('.select-test-prereq');
              if (prereqSelect) {
                const testId = prereqSelect.dataset.testId;
                const origVal = prereqSelect.dataset.originalVal || '__auto__';
                const newVal = prereqSelect.value;
                if (newVal === origVal) return;

                try {
                  prereqSelect.disabled = true;
                  const testRecord = (window._classHubRecords && window._classHubRecords[testId]) || (classTests || []).find(t => t.id === testId);
                  const newMode = newVal === '__none__' ? 'none' : (newVal === '__auto__' ? 'auto' : 'manual');
                  const newPrereqId = newMode === 'manual' ? newVal : null;
                  const updatedPayload = {
                    ...(testRecord?.payload || {}),
                    prerequisite_mode: newMode
                  };
                  await adminUpdate('tests', testId, { prerequisite_test_id: newPrereqId, payload: updatedPayload });
                  if (testRecord) {
                    testRecord.prerequisite_test_id = newPrereqId;
                    testRecord.payload = updatedPayload;
                  }
                  const classTestRec = (classTests || []).find(t => t.id === testId);
                  if (classTestRec) {
                    classTestRec.prerequisite_test_id = newPrereqId;
                    classTestRec.payload = updatedPayload;
                  }
                  if (typeof clearAdminCache === 'function') clearAdminCache();
                  showToast(
                    newMode === 'auto'
                      ? 'Prerequisite set to Auto (Previous Published)'
                      : (newMode === 'none' ? 'Prerequisite removed (None)' : 'Manual prerequisite updated'),
                    'success'
                  );
                  if (typeof window._switchClassHubTab === 'function') {
                    window._switchClassHubTab('tests');
                  }
                } catch (err) {
                  console.error(err);
                  showToast('Failed to update prerequisite: ' + err.message, 'error');
                  prereqSelect.value = origVal;
                } finally {
                  prereqSelect.disabled = false;
                }
                return;
              }

              // 3. Title rename change
              const titleInput = e.target.closest('.input-test-title');
              if (titleInput) {
                const testId = titleInput.dataset.testId;
                const origTitle = titleInput.dataset.originalVal || '';
                const newTitle = titleInput.value.trim();
                if (!newTitle) {
                  titleInput.value = origTitle;
                  return;
                }
                if (newTitle === origTitle) return;
                try {
                  titleInput.disabled = true;
                  await adminUpdate('tests', testId, { title: newTitle });
                  titleInput.dataset.originalVal = newTitle;
                  const targetRow = testsGridData.find(t => t.id === testId);
                  if (targetRow) targetRow.title = newTitle;
                  if (window._classHubRecords && window._classHubRecords[testId]) {
                    window._classHubRecords[testId].title = newTitle;
                  }
                  showToast(`Test renamed to "${newTitle}"`, 'success');
                } catch (err) {
                  console.error(err);
                  showToast('Failed to rename test: ' + err.message, 'error');
                  titleInput.value = origTitle;
                } finally {
                  titleInput.disabled = false;
                }
                return;
              }

              // 4. Order change (random / sequential)
              const orderSelect = e.target.closest('.select-test-order');
              if (orderSelect) {
                const testId = orderSelect.dataset.testId;
                const newVal = orderSelect.value;
                try {
                  orderSelect.disabled = true;
                  const testRecord = window._classHubRecords && window._classHubRecords[testId];
                  const updatedPayload = {
                    ...(testRecord?.payload || {}),
                    question_order: newVal
                  };
                  await adminUpdate('tests', testId, { question_order: newVal, payload: updatedPayload });
                  orderSelect.style.color = newVal === 'random' ? 'var(--quad-c)' : '#94a3b8';
                  const targetRow = testsGridData.find(t => t.id === testId);
                  if (targetRow) targetRow.questionOrder = newVal;
                  if (testRecord) {
                    testRecord.question_order = newVal;
                    testRecord.payload = updatedPayload;
                  }
                  showToast(`Test question order set to ${newVal.toUpperCase()}`, 'success');
                } catch (err) {
                  console.error(err);
                  showToast('Failed to update question order: ' + err.message, 'error');
                } finally {
                  orderSelect.disabled = false;
                }
                return;
              }

              // 5. Backtrack lock change (Allowed / Locked)
              const backtrackSelect = e.target.closest('.select-test-backtrack');
              if (backtrackSelect) {
                const testId = backtrackSelect.dataset.testId;
                const isLocked = backtrackSelect.value === 'true';
                try {
                  backtrackSelect.disabled = true;
                  const testRecord = window._classHubRecords && window._classHubRecords[testId];
                  const updatedPayload = {
                    ...(testRecord?.payload || {}),
                    no_backtrack: isLocked
                  };
                  await adminUpdate('tests', testId, { payload: updatedPayload });
                  backtrackSelect.style.color = isLocked ? '#facc15' : '#94a3b8';
                  const targetRow = testsGridData.find(t => t.id === testId);
                  if (targetRow) targetRow.backtrackLocked = isLocked;
                  if (testRecord) {
                    testRecord.payload = updatedPayload;
                  }
                  showToast(`Exam backtrack set to ${isLocked ? 'LOCKED' : 'ALLOWED'}`, 'success');
                } catch (err) {
                  console.error(err);
                  showToast('Failed to update backtrack setting: ' + err.message, 'error');
                } finally {
                  backtrackSelect.disabled = false;
                }
                return;
              }
            });

            classTestsGridEl.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                const passInput = e.target.closest('.input-test-pass-score');
                if (passInput) passInput.blur();
                const titleInput = e.target.closest('.input-test-title');
                if (titleInput) titleInput.blur();
              }
            });
          }
        } else {
          let attendanceGridInstance = null;
          const rosterBatchFilter = window._classRosterBatchFilter || 'active';
          const filterRosterData = (data, filterVal) => {
            if (filterVal === 'active') {
              return data.filter(s => {
                const b = batchMap[s._raw?.batch_id];
                return (b ? b.is_active !== false : true) && ((s._raw || s).is_active !== false);
              });
            } else if (filterVal === 'all') {
              return data.filter(s => ((s._raw || s).is_active !== false));
            } else {
              return data.filter(s => s._raw?.batch_id === filterVal && ((s._raw || s).is_active !== false));
            }
          };

          const initialRosterData = filterRosterData(studentsGridData, rosterBatchFilter);

          // Dynamically compute theme headers and colSpans from published classTests
          const themeCounts = {};
          const themeAsmCounts = { 'A': 0, 'B': 0, 'C': 0, 'D': 0 };
          const themeNames = {};

          countedClassTests.forEach(asm => {
            const isTest = isWeeklyExam(asm);
            const rawTheme = asm.payload?.theme_code || (asm.shell_code ? asm.shell_code.replace(/^[0-9]+/, '').charAt(0) : 'A');
            const themeCode = (rawTheme || 'A').toUpperCase();
            const colSpan = isTest ? 2 : 1;
            themeCounts[themeCode] = (themeCounts[themeCode] || 0) + colSpan;
            if (themeAsmCounts[themeCode] !== undefined) themeAsmCounts[themeCode]++;

            const parts = (asm.title || '').split(' - ');
            const nameAfterDash = parts.length > 1 ? parts.slice(1).join(' - ').trim() : '';
            if (asm.payload?.theme_name) {
              themeNames[themeCode] = asm.payload.theme_name.trim();
            } else if (isTest && nameAfterDash) {
              themeNames[themeCode] = nameAfterDash;
            }
          });

          (allVault || []).forEach(v => {
            const tc = String(v.theme_code || '').toUpperCase();
            if (tc && v.theme && !themeNames[tc]) themeNames[tc] = v.theme.trim();
          });

          // Update theme filter pills labels with accurate test counts
          const themeContainer = document.getElementById('attendance-theme-pills-container');
          if (themeContainer) {
            const btnAll = themeContainer.querySelector('[data-theme="ALL"]');
            if (btnAll) btnAll.innerHTML = `${getSvgIcon('globe', 12)} ALL (EXAMS ONLY)`;
            const btnA = themeContainer.querySelector('[data-theme="A"]');
            if (btnA) btnA.innerHTML = `<span class="status-dot" style="display:inline-block;width:7px;height:7px;border-radius:2px;background:var(--quad-a);margin-right:5px;"></span> THEME A (${themeAsmCounts['A'] || 8})`;
            const btnB = themeContainer.querySelector('[data-theme="B"]');
            if (btnB) btnB.innerHTML = `<span class="status-dot" style="display:inline-block;width:7px;height:7px;border-radius:2px;background:var(--quad-b);margin-right:5px;"></span> THEME B (${themeAsmCounts['B'] || 10})`;
            const btnC = themeContainer.querySelector('[data-theme="C"]');
            if (btnC) btnC.innerHTML = `<span class="status-dot" style="display:inline-block;width:7px;height:7px;border-radius:2px;background:var(--quad-c);margin-right:5px;"></span> THEME C (${themeAsmCounts['C'] || 12})`;
            const btnD = themeContainer.querySelector('[data-theme="D"]');
            if (btnD) btnD.innerHTML = `<span class="status-dot" style="display:inline-block;width:7px;height:7px;border-radius:2px;background:var(--quad-d);margin-right:5px;"></span> THEME D (${themeAsmCounts['D'] || 10})`;
          }

          // Manual Input Grade Controller State & Handlers
          if (!window._manualInputState) {
            window._manualInputState = {
              activeStudentIds: new Set(),
              drafts: {} // studentId -> { [testId]: { score, pts, totalQ, isDirty } }
            };
          }

          window.onMatrixExamScoreChange = (studentId, testId, totalQ, valStr) => {
            if (!window._manualInputState.drafts[studentId]) {
              window._manualInputState.drafts[studentId] = {};
            }
            const input = document.querySelector(`.input-matrix-exam-score-${studentId}-${testId}`);
            const origScoreStr = input?.dataset?.originalScore ?? '';

            if (!valStr || valStr.trim() === '') {
              const isDirty = origScoreStr !== '';
              window._manualInputState.drafts[studentId][testId] = { score: null, pts: null, totalQ, isDirty };
              const ptsInput = document.querySelector(`.input-matrix-exam-pts-${studentId}-${testId}`);
              if (ptsInput) ptsInput.value = '';
              return;
            }
            const valNum = Number(valStr);
            const clampedPct = Math.max(0, Math.min(100, isNaN(valNum) ? 0 : valNum));
            // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
            const calcPts = Math.round(totalQ * (clampedPct / 100));
            const isDirty = origScoreStr === '' || Number(origScoreStr) !== clampedPct;

            window._manualInputState.drafts[studentId][testId] = {
              score: clampedPct,
              pts: calcPts,
              totalQ,
              isDirty
            };

            const ptsInput = document.querySelector(`.input-matrix-exam-pts-${studentId}-${testId}`);
            if (ptsInput) {
              ptsInput.value = calcPts.toString();
            }
          };

          window.onMatrixSectionExamChange = (studentId, testId, section, totalQ, valStr, isPts, otherTotalQ, themeCode) => {
            if (!window._manualInputState) {
              window._manualInputState = { activeStudentIds: new Set(), drafts: {} };
            }
            if (!window._manualInputState.drafts[studentId]) {
              window._manualInputState.drafts[studentId] = {};
            }
            const tcLower = String(themeCode || '').toLowerCase();
            const draftKey = `exam_${testId}_${section}`;
            const rateInput = document.querySelector(`.input-matrix-${section}-rate-${studentId}-${tcLower}`);
            const ptsInput = document.querySelector(`.input-matrix-${section}-pts-${studentId}-${tcLower}`);
            const origRateStr = rateInput?.dataset?.originalScore ?? '';
            const origPtsStr = ptsInput?.dataset?.originalPts ?? '';

            const updateSectionLiveFeedback = (sId, tcLow, curSec, curTotQ, othTotQ) => {
              const wordsPtsInput = document.querySelector(`.input-matrix-words-pts-${sId}-${tcLow}`);
              const phrasesPtsInput = document.querySelector(`.input-matrix-phrases-pts-${sId}-${tcLow}`);
              const wPtsVal = wordsPtsInput ? (wordsPtsInput.value !== '' ? Number(wordsPtsInput.value) : null) : null;
              const pPtsVal = phrasesPtsInput ? (phrasesPtsInput.value !== '' ? Number(phrasesPtsInput.value) : null) : null;

              const totalPtsSpan = document.querySelector(`.test-score-theme-total-${sId}-${tcLow}`);
              const gradeSpan = document.querySelector(`.grid-grade-val-${sId}-${tcLow}`);

              if (wPtsVal !== null || pPtsVal !== null) {
                const wordsDenom = curSec === 'words' ? curTotQ : othTotQ;
                const phrasesDenom = curSec === 'phrases' ? curTotQ : othTotQ;
                const totalExamQ = (wordsDenom || 160) + (phrasesDenom || 40);
                const sumPts = (wPtsVal || 0) + (pPtsVal || 0);
                const calcThemePct = totalExamQ > 0 ? Math.round((sumPts / totalExamQ) * 100) : 0;
                const newGrade = typeof calculateGrade === 'function' ? calculateGrade(calcThemePct) : 'C';
                const newGradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(calcThemePct) : '#cccccc';

                const expPctEl = document.querySelector(`.exp-pct-cell-${sId}-${tcLow}`);
                const expPtsEl = document.querySelector(`.exp-pts-cell-${sId}-${tcLow}`);
                if (expPctEl && expPtsEl) {
                  expPctEl.textContent = `${calcThemePct}%`;
                  expPctEl.style.color = newGradeColor;
                  expPtsEl.textContent = sumPts.toString();
                  expPtsEl.style.color = newGradeColor;
                } else if (totalPtsSpan) {
                  totalPtsSpan.textContent = sumPts.toString();
                  totalPtsSpan.style.color = newGradeColor;
                }
                if (gradeSpan) {
                  const cleanGrade = String(newGrade || '').trim().toUpperCase();
                  if (cleanGrade === '★' || cleanGrade === 'S') {
                    gradeSpan.className = `grid-grade-val grid-grade-val-${sId}-${tcLow} grid-grade-star`;
                    gradeSpan.textContent = '★';
                    gradeSpan.style.color = 'var(--grade-star)';
                  } else {
                    gradeSpan.className = `grid-grade-val grid-grade-val-${sId}-${tcLow}`;
                    gradeSpan.textContent = cleanGrade;
                    gradeSpan.style.color = newGradeColor;
                  }
                }
              }
            };

            if (!valStr || valStr.trim() === '') {
              const isDirty = (origRateStr !== '' || origPtsStr !== '');
              window._manualInputState.drafts[studentId][draftKey] = {
                testId,
                section,
                score: null,
                pts: null,
                totalQ,
                isDirty
              };
              if (isPts && rateInput) rateInput.value = '';
              if (!isPts && ptsInput) ptsInput.value = '';
              updateSectionLiveFeedback(studentId, tcLower, section, totalQ, otherTotalQ);
              return;
            }

            const valNum = Number(valStr);
            let calcScore, calcPts;
            if (isPts) {
              calcPts = Math.round(Math.max(0, Math.min(totalQ, isNaN(valNum) ? 0 : valNum)));
              calcScore = totalQ > 0 ? Math.round((calcPts / totalQ) * 100) : 0;
              if (rateInput) rateInput.value = calcScore.toString();
            } else {
              calcScore = Math.max(0, Math.min(100, isNaN(valNum) ? 0 : valNum));
              calcPts = Math.round(totalQ * (calcScore / 100));
              if (ptsInput) ptsInput.value = calcPts.toString();
            }

            const isDirty = origRateStr === '' || Number(origRateStr) !== calcScore || Math.abs(Number(origPtsStr) - calcPts) >= 0.5;

            window._manualInputState.drafts[studentId][draftKey] = {
              testId,
              section,
              score: calcScore,
              pts: calcPts,
              totalQ,
              isDirty
            };

            updateSectionLiveFeedback(studentId, tcLower, section, totalQ, otherTotalQ);
          };

          window.onMatrixExamPtsChange = (studentId, testId, totalQ, valStr) => {
            if (!window._manualInputState.drafts[studentId]) {
              window._manualInputState.drafts[studentId] = {};
            }
            const input = document.querySelector(`.input-matrix-exam-pts-${studentId}-${testId}`);
            const origPtsStr = input?.dataset?.originalPts ?? '';

            if (!valStr || valStr.trim() === '') {
              const isDirty = origPtsStr !== '';
              window._manualInputState.drafts[studentId][testId] = { score: null, pts: null, totalQ, isDirty };
              const scoreInput = document.querySelector(`.input-matrix-exam-score-${studentId}-${testId}`);
              if (scoreInput) scoreInput.value = '';
              return;
            }
            const valNum = Number(valStr);
            // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
            const clampedPts = Math.round(Math.max(0, Math.min(totalQ, isNaN(valNum) ? 0 : valNum)));
            const calcScore = totalQ > 0 ? Math.round((clampedPts / totalQ) * 100) : 0;
            const isDirty = origPtsStr === '' || Math.abs(Number(origPtsStr) - clampedPts) >= 0.5;

            window._manualInputState.drafts[studentId][testId] = {
              score: calcScore,
              pts: clampedPts,
              totalQ,
              isDirty
            };

            const scoreInput = document.querySelector(`.input-matrix-exam-score-${studentId}-${testId}`);
            if (scoreInput) {
              scoreInput.value = calcScore.toString();
            }
          };

          window.onMatrixTopicTaskChange = (studentId, themeCode, topicCode, targetReps, valStr, component = 'words') => {
            if (!window._manualInputState.drafts[studentId]) {
              window._manualInputState.drafts[studentId] = {};
            }
            const taskKey = `task_${themeCode}_${topicCode}_${component}`;
            const input = document.querySelector(`.input-matrix-topic-reps-${studentId}-${themeCode.toLowerCase()}-${topicCode.toLowerCase()}-${component}`) ||
                          document.querySelector(`.input-matrix-topic-reps-${studentId}-${themeCode.toLowerCase()}-${topicCode.toLowerCase()}`);
            const origRepsStr = input?.dataset?.originalReps ?? '';

            if (!valStr || valStr.trim() === '') {
              const isDirty = origRepsStr !== '' && origRepsStr !== '0';
              window._manualInputState.drafts[studentId][taskKey] = { reps: null, targetReps, themeCode, topicCode, component, isDirty };
              return;
            }
            const valNum = parseInt(valStr, 10);
            const clampedReps = Math.max(0, Math.min(targetReps, isNaN(valNum) ? 0 : valNum));
            const isDirty = origRepsStr === '' || Number(origRepsStr) !== clampedReps;
            window._manualInputState.drafts[studentId][taskKey] = {
              reps: clampedReps,
              targetReps,
              themeCode,
              topicCode,
              component,
              isDirty
            };
          };

          window.onMatrixRepRateChange = (studentId, themeCode, topicCode, component, repIdx, taskId, attemptId, totalQ, valStr) => {
            if (!window._manualInputState) {
              window._manualInputState = { activeStudentIds: new Set(), drafts: {} };
            }
            if (!window._manualInputState.drafts[studentId]) {
              window._manualInputState.drafts[studentId] = {};
            }
            const draftKey = `rep_${taskId}_${component}_${repIdx}`;
            const input = document.querySelector(`.input-matrix-rep-rate-${studentId}-${themeCode.toLowerCase()}-${topicCode.toLowerCase()}-${component}-${repIdx}`);
            const origPctStr = input?.dataset?.originalPct ?? '';

            if (!valStr || valStr.trim() === '') {
              const isDirty = origPctStr !== '';
              window._manualInputState.drafts[studentId][draftKey] = {
                type: 'repetition',
                taskId,
                themeCode,
                topicCode,
                component,
                repIdx,
                attemptId: attemptId || null,
                pct: null,
                totalQ,
                isDirty
              };
              return;
            }

            const valNum = Number(valStr);
            const clampedPct = Math.max(0, Math.min(100, isNaN(valNum) ? 0 : valNum));
            const isDirty = origPctStr === '' || Number(origPctStr) !== clampedPct;

            window._manualInputState.drafts[studentId][draftKey] = {
              type: 'repetition',
              taskId,
              themeCode,
              topicCode,
              component,
              repIdx,
              attemptId: attemptId || null,
              pct: clampedPct,
              totalQ,
              rawScore: Math.round(totalQ * (clampedPct / 100)),
              isDirty
            };
          };

          window.hasDirtyManualDrafts = () => {
            const drafts = window._manualInputState?.drafts || {};
            for (const sId of Object.keys(drafts)) {
              const sDraft = drafts[sId] || {};
              for (const k of Object.keys(sDraft)) {
                if (sDraft[k]?.isDirty) return true;
              }
            }
            return false;
          };

          window.saveAllManualDrafts = async () => {
            if (isTutorRole()) {
              if (typeof showToast === 'function') showToast('Permission denied: Tutor accounts cannot manually modify exam grades.', 'warning');
              return;
            }

            const drafts = window._manualInputState?.drafts || {};
            const studentIds = Object.keys(drafts);
            const updatesByStudent = [];
            const repetitionActions = [];

            studentIds.forEach(sId => {
              const studentDraft = drafts[sId] || {};
              const dirtyKeys = Object.keys(studentDraft).filter(k => studentDraft[k]?.isDirty);
              const testActions = [];

              dirtyKeys.forEach(k => {
                if (k.startsWith('rep_')) {
                  const d = studentDraft[k];
                  repetitionActions.push({ studentId: sId, ...d });
                } else if (k.startsWith('task_')) {
                  const d = studentDraft[k];
                  const parts = k.replace('task_', '').split('_');
                  const tc = d?.themeCode || parts[0];
                  const topCode = d?.topicCode || (parts.length > 1 ? parts.slice(1).join('_') : null);
                  const reps = Number(d?.reps != null ? d.reps : (d?.earned != null ? d.earned : 0));
                  const maxReps = Number(d?.targetReps || d?.maxTasks || 3);

                  const taskAsmsInTheme = window._themeTaskAsmsMap?.[tc] || [];
                  let targetTasks = [];
                  if (topCode) {
                    targetTasks = taskAsmsInTheme.filter(a => {
                      const topic = String(a.payload?.topic_code || a.topic_code || '').toUpperCase();
                      const code = String(a.shell_code || a.test_code || a.code || '').toUpperCase();
                      const targetTop = String(topCode).toUpperCase();
                      return topic === targetTop || code.includes(`-${targetTop}-`) || code.endsWith(`-${targetTop}`) || topic.includes(targetTop);
                    });
                  }
                  if (targetTasks.length === 0) {
                    if (taskAsmsInTheme.length > 0) {
                      targetTasks = taskAsmsInTheme;
                    } else {
                      const allClassTests = (window._currentClassHubContext?.classTests || classTests || []);
                      const nonExams = allClassTests.filter(a => !isWeeklyExam(a));
                      if (topCode) {
                        targetTasks = nonExams.filter(a => {
                          const topic = String(a.payload?.topic_code || a.topic_code || '').toUpperCase();
                          const code = String(a.shell_code || a.test_code || a.code || '').toUpperCase();
                          const targetTop = String(topCode).toUpperCase();
                          return topic === targetTop || code.includes(`-${targetTop}-`) || code.endsWith(`-${targetTop}`) || topic.includes(targetTop);
                        });
                      }
                      if (targetTasks.length === 0) {
                        targetTasks = nonExams;
                      }
                    }
                  }

                  const compTag = d?.component ? ` ${String(d.component).toUpperCase()}` : '';
                  targetTasks.forEach(t => {
                    testActions.push({
                      testId: t.id,
                      action: 'manual_reps',
                      reps,
                      maxReps,
                      section: d?.component || undefined,
                      percentage: 70, // SSOT minimal passing 70% per process
                      reason: `MANUAL_REPS: ${reps}/${maxReps}${compTag}`
                    });
                  });
                } else if (k.startsWith('exam_')) {
                  const d = studentDraft[k];
                  const pct = Math.max(0, Math.min(100, Number(d?.score || 0)));
                  const defaultDenom = d?.section === 'words' ? 160 : (d?.section === 'phrases' ? 40 : 120);
                  const pts = d?.pts != null ? Math.round(Number(d.pts)) : Math.round((d?.totalQ || defaultDenom) * (pct / 100));
                  const g = typeof calculateGrade === 'function' ? calculateGrade(pct) : (typeof getGrade === 'function' ? getGrade(pct) : 'E');
                  testActions.push({
                    testId: d.testId,
                    section: d.section,
                    totalQ: d.totalQ || defaultDenom,
                    action: 'manual',
                    percentage: pct,
                    score: pts,
                    grade: g
                  });
                } else {
                  const d = studentDraft[k];
                  const pct = Math.max(0, Math.min(100, Number(d?.score || 0)));
                  // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
                  const pts = d?.pts != null ? Math.round(Number(d.pts)) : Math.round((d?.totalQ || 120) * (pct / 100));
                  const g = typeof calculateGrade === 'function' ? calculateGrade(pct) : (typeof getGrade === 'function' ? getGrade(pct) : 'E');
                  testActions.push({ testId: k, totalQ: d?.totalQ, action: 'manual', percentage: pct, score: pts, grade: g });
                }
              });

              if (testActions.length > 0) {
                updatesByStudent.push({ studentId: sId, testActions });
              }
            });

            if (updatesByStudent.length > 0) {
              if (typeof showLoading === 'function') showLoading(`Saving scores for ${updatesByStudent.length} student(s)...`);
              const targetClassId = window._selectedClassId || window._currentClassHubContext?.classId;
              try {
                // Execute students concurrently in parallel slices (max 5 concurrent) for ultra-fast throughput
                const BATCH_SIZE = 5;
                for (let i = 0; i < updatesByStudent.length; i += BATCH_SIZE) {
                  const slice = updatesByStudent.slice(i, i + BATCH_SIZE);
                  await Promise.all(slice.map(item => adminApplyForgiven({
                    classId: targetClassId,
                    studentIds: [item.studentId],
                    testActions: item.testActions,
                    forgivenBy: 'Mr. Top',
                    reason: 'Score Edit Batch',
                    skipAudit: true
                  })));
                }

                // Single consolidated audit log for the entire batch (non-blocking)
                if (typeof logAuditEvent === 'function') {
                  await logAuditEvent({
                    actor_role: 'ADMIN',
                    action: 'SCORE_EDIT_BATCH',
                    entity_type: 'class',
                    entity_id: targetClassId,
                    new_value: {
                      studentCount: updatesByStudent.length,
                      reason: 'Score Edit Batch'
                    }
                  });
                }

                if (typeof clearAdminCache === 'function') {
                  clearAdminCache('attempts');
                  clearAdminCache('tests');
                }
                const curClassId = (window._selectedClassId || window._currentClassHubContext?.classId);
                if (window._classHubCache && curClassId) {
                  delete window._classHubCache[curClassId];
                }
                if (typeof showToast === 'function') showToast(`✓ Scores saved successfully for ${updatesByStudent.length} student(s)!`, 'success');
              } catch (err) {
                console.error('Batch save score error:', err);
                if (typeof showToast === 'function') showToast('Failed to save scores: ' + (err.message || err), 'error');
                throw err;
              } finally {
                if (typeof hideLoading === 'function') hideLoading();
              }
            }

            if (repetitionActions.length > 0) {
              if (typeof showLoading === 'function') showLoading(`Saving ${repetitionActions.length} repetition score(s)...`);
              try {
                const sb = await getSupabase();
                for (const item of repetitionActions) {
                  if (item.pct !== null) {
                    const g = typeof calculateGrade === 'function' ? calculateGrade(item.pct) : (typeof getGrade === 'function' ? getGrade(item.pct) : 'C');
                    const now = new Date().toISOString();
                    if (item.attemptId) {
                      const { error: repUpdErr } = await sb.from('attempts').update({
                        percentage: item.pct,
                        effective_score: item.pct,
                        score: item.rawScore,
                        correct_count: Math.round(item.rawScore || 0),
                        grade: g,
                        status: 'evaluated',
                        updated_at: now
                      }).eq('id', item.attemptId);
                      if (repUpdErr) throw repUpdErr;
                    } else {
                      const { error: repInsErr } = await sb.from('attempts').insert({
                        student_id: item.studentId,
                        test_id: item.taskId,
                        attempt_number: Math.max(1, Number(item.repIdx || 1)),
                        total_questions: item.totalQ,
                        score: item.rawScore,
                        correct_count: Math.round(item.rawScore || 0),
                        percentage: item.pct,
                        effective_score: item.pct,
                        grade: g,
                        status: 'evaluated',
                        is_best_score: false,
                        is_forgiven: false,
                        started_at: now,
                        expires_at: now,
                        submitted_at: now,
                        created_at: now,
                        updated_at: now,
                        forgiven_reason: `MANUAL_SCORE_REP [SECTION: ${String(item.component || 'words').toUpperCase()}]`
                      });
                      if (repInsErr) throw repInsErr;
                    }
                  } else if (item.attemptId) {
                    const { error: repClrErr } = await sb.from('attempts').update({
                      percentage: 0,
                      effective_score: 0,
                      score: 0,
                      correct_count: 0,
                      grade: 'E',
                      status: 'evaluated',
                      updated_at: new Date().toISOString()
                    }).eq('id', item.attemptId);
                    if (repClrErr) throw repClrErr;
                  }
                }
                if (typeof clearAdminCache === 'function') {
                  clearAdminCache('attempts');
                  clearAdminCache('tests');
                }
                const curClassId = (window._selectedClassId || window._currentClassHubContext?.classId);
                if (window._classHubCache && curClassId) {
                  delete window._classHubCache[curClassId];
                }
                if (typeof showToast === 'function') showToast(`✓ ${repetitionActions.length} repetition score(s) saved!`, 'success');
              } catch (repErr) {
                console.error('Repetition save error:', repErr);
                if (typeof showToast === 'function') showToast('Failed to save repetition attempts: ' + (repErr.message || repErr), 'error');
                throw repErr;
              } finally {
                if (typeof hideLoading === 'function') hideLoading();
              }
            }

            window._manualInputState.drafts = {};
            window._manualInputState.activeStudentIds.clear();
          };

          window.openManualSavePrompt = (onConfirmSave, onConfirmCancel) => {
            document.getElementById('manual-score-save-prompt-overlay')?.remove();

            const overlay = document.createElement('div');
            overlay.id = 'manual-score-save-prompt-overlay';
            overlay.className = 'topscore-modal-overlay';
            overlay.style.cssText = `
              position: fixed; inset: 0; background: var(--admin-surface-subtle, #0d1424); backdrop-filter: none;
              z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;
            `;

            overlay.innerHTML = `
              <div class="modal-card" style="
                background: var(--admin-bg-card, #111111); border: 1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); border-radius: 10px;
                width: 100%; max-width: 440px; box-shadow: 0 20px 40px rgba(0,0,0,0.6), 0 0 24px rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25);
                overflow: hidden; display: flex; flex-direction: column;
              ">
                <!-- Title Area (60px Strict Invariant & Centered Title § 1.5.1) -->
                <div class="title-area accent-cyan" style="
                  height: 40px !important; min-height: 40px !important; max-height: 40px !important;
                  box-sizing: border-box !important; display: flex !important; align-items: center !important;
                  justify-content: center !important; text-align: center !important; margin-bottom: 0 !important;
                  padding: 0 20px !important; background: rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.18) !important;
                  border-bottom: 1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4) !important; flex-shrink: 0 !important;
                ">
                  <h3 style="
                    margin: 0 !important; font-size: 16px !important; font-weight:var(--fw-strong) !important;
                    font-family: var(--fm-font-display, 'Inter', sans-serif) !important;
                    color: #cccccc !important; text-transform: uppercase !important; letter-spacing: 0.05em !important;
                  ">SAVE EDIT CHANGES</h3>
                </div>

                <!-- Body (10px–20px standard padding & Level 2.5 typography) -->
                <div style="padding: 20px 20px; font-size: 14px; font-weight:var(--fw-body); font-family: 'Inter', sans-serif; color: var(--admin-text-main, #cbd5e1); line-height: 1.5; text-align: center;">
                  Do you want to save all modified scores and task repetitions to the database, or discard the changes?
                </div>

                <!-- CTA Area (60px Strict Invariant, 40px Buttons, Dual-Button Flush Ends § 1.5.2 & § 1.5.4) -->
                <div class="cta-area" style="
                  height: 40px !important; min-height: 40px !important; max-height: 40px !important;
                  box-sizing: border-box !important; display: flex !important; align-items: center !important;
                  justify-content: space-between !important; padding: 0 10px !important; margin-top: 0 !important;
                  border-top: 1.5px solid rgba(255, 255, 255, 0.16) !important; background: var(--admin-bg-card, #111111) !important;
                  flex-shrink: 0 !important;
                ">
                  <!-- Universal Left-Anchored CLOSE Button Standard (Zero 'Cancel' Invariant § 1.5.4) -->
                  <button type="button" id="btn-manual-prompt-cancel" class="btn btn-secondary" style="
                    height: 40px !important; min-height: 40px !important; max-height: 40px !important;
                    padding: 0 20px !important; font-size: 14px !important; font-weight:var(--fw-strong) !important;
                    font-family: var(--fm-font-display, 'Inter', sans-serif) !important;
                    border: 1px solid rgba(255, 255, 255, 0.2) !important; background: transparent !important;
                    color: var(--admin-text-muted, #94a3b8) !important; cursor: pointer !important; border-radius: 10px !important;
                    letter-spacing: 0.04em !important; text-transform: uppercase !important; transition: all 0.15s ease;
                  ">
                    CLOSE
                  </button>

                  <!-- Primary Action: SAVE CHANGES (Tactical Blue, 40px, Glow) -->
                  <button type="button" id="btn-manual-prompt-save" class="btn btn-tactical" style="
                    height: 40px !important; min-height: 40px !important; max-height: 40px !important;
                    padding: 0 20px !important; font-size: 14px !important; font-weight:var(--fw-strong) !important;
                    font-family: var(--fm-font-display, 'Inter', sans-serif) !important;
                    display: inline-flex !important; align-items: center !important; justify-content: center !important;
                    gap: 8px !important; border-radius: 10px !important; background: var(--quad-c) !important;
                    border: 1px solid var(--quad-c) !important; color: #090d16 !important; cursor: pointer !important;
                    box-shadow: none !important; letter-spacing: 0.04em !important;
                    text-transform: uppercase !important; transition: all 0.15s ease;
                  ">
                    ${getSvgIcon('check-circle', 16)} SAVE CHANGES
                  </button>
                </div>
              </div>
            `;

            document.body.appendChild(overlay);

            overlay.querySelector('#btn-manual-prompt-save').onclick = async () => {
              overlay.remove();
              if (typeof onConfirmSave === 'function') await onConfirmSave();
            };

            overlay.querySelector('#btn-manual-prompt-cancel').onclick = () => {
              overlay.remove();
              if (typeof onConfirmCancel === 'function') onConfirmCancel();
            };
          };

          // Function to build and mount the attendance grid based on selected theme
          renderAttendanceGridMatrix = (selectedTheme = 'ALL') => {
            window._classAttendanceThemeFilter = selectedTheme;

            // Update active pill button state
            if (themeContainer) {
              themeContainer.querySelectorAll('.attendance-theme-pill').forEach(b => {
                b.classList.toggle('active', (b.dataset.theme || 'ALL') === selectedTheme);
              });
            }

            const isTestAsm = isWeeklyExam;

            // Group published class tests by theme (Tasks & Exams)
            const themeGroups = {};
            countedClassTests.forEach(asm => {
              const rawTheme = asm.payload?.theme_code || (asm.shell_code ? asm.shell_code.replace(/^[0-9]+/, '').charAt(0) : 'A');
              const tc = (rawTheme || 'A').toUpperCase();
              if (!themeGroups[tc]) themeGroups[tc] = [];
              themeGroups[tc].push(asm);
            });

            const sortedActiveThemes = Object.keys(themeGroups).sort();

            // Pre-calculate accumulated task progress and exam points/score for each student in studentsGridData
            sortedActiveThemes.forEach(tc => {
              const asmsInTheme = themeGroups[tc] || [];
              const taskAsmsInTheme = asmsInTheme.filter(a => !isWeeklyExam(a));
              const examAsmsInTheme = asmsInTheme.filter(isWeeklyExam);
              const targetAsms = examAsmsInTheme.length > 0 ? examAsmsInTheme : asmsInTheme;

              // Determine number of topics in theme
              const hasPhrasesInTheme = checkThemeHasPhrases(taskAsmsInTheme);
              let topicCodes = [];
              if (hasPhrasesInTheme) {
                topicCodes = Array.from(new Set(taskAsmsInTheme.map(a => String(a.payload?.topic_code || a.shell_code?.split('-')[2] || '1'))));
              } else {
                topicCodes = taskAsmsInTheme.map((a, idx) => String(a.payload?.topic_code || (idx + 1)));
              }
              topicCodes.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
              const numTopics = topicCodes.length;
              const topicTargetReps = hasPhrasesInTheme ? (compTargetReps * 2) : compTargetReps;
              const maxThemeTasks = numTopics * topicTargetReps;

              studentsGridData.forEach(row => {
                // 1. Exam Points & Score Calculation
                const themeHasExamPhrases = isVocab && !isLevel2Vocab && (hasPhrasesInTheme || examAsmsInTheme.some(e => e.payload?.is_unified || e.payload?.category === 'phrases' || /PHRASE/i.test(e.shell_code || e.title || '')));
                if (themeHasExamPhrases) {
                  const examTestIds = new Set(examAsmsInTheme.map(e => e.id));
                  const studentExamAtts = (row.allAttempts || []).filter(a => {
                    const tid = a.test_id || a.Test_id;
                    return examTestIds.has(tid);
                  }).filter(a => ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase()));

                  const pickBestSectionAtt = (list) => {
                    if (!list || list.length === 0) return null;
                    const manualBests = list.filter(a => a.is_best_score === true && /MANUAL_OVERRIDE/i.test(String(a.forgiven_reason || '')));
                    if (manualBests.length > 0) {
                      manualBests.sort((x, y) => {
                        const tDiff = new Date(y.forgiven_at || y.updated_at || y.submitted_at || y.created_at || 0) - new Date(x.forgiven_at || x.updated_at || x.submitted_at || x.created_at || 0);
                        if (tDiff !== 0) return tDiff;
                        const pctX = Number(x.percentage != null ? x.percentage : (x.total_questions ? (x.score / x.total_questions) * 100 : 0));
                        const pctY = Number(y.percentage != null ? y.percentage : (y.total_questions ? (y.score / y.total_questions) * 100 : 0));
                        return pctY - pctX;
                      });
                      return manualBests[0];
                    }
                    const sorted = [...list].sort((x, y) => {
                      const pctX = Number(x.percentage != null ? x.percentage : (x.total_questions ? (x.score / x.total_questions) * 100 : 0));
                      const pctY = Number(y.percentage != null ? y.percentage : (y.total_questions ? (y.score / y.total_questions) * 100 : 0));
                      if (Math.abs(pctY - pctX) > 0.01) return pctY - pctX;
                      return new Date(y.updated_at || y.created_at || 0) - new Date(x.updated_at || x.created_at || 0);
                    });
                    return sorted[0] || null;
                  };

                  const expectedThemeWordsQ = tc === 'B' ? 320 : tc === 'C' ? 480 : tc === 'D' ? 640 : 160;
                  const expectedThemePhrasesQ = expectedThemeWordsQ / 4;

                  // A. Words attempts
                  const wordsAtts = studentExamAtts.filter(a => {
                    const fr = String(a.forgiven_reason || '');
                    const tQ = Number(a.total_questions || 0);
                    if (fr.includes('[SECTION: PHRASES]')) return false;
                    return fr.includes('[SECTION: WORDS]') || (tQ > expectedThemePhrasesQ && tQ <= expectedThemeWordsQ);
                  });
                  const bestWords = pickBestSectionAtt(wordsAtts);

                  // B. Phrases attempts
                  const phrasesAtts = studentExamAtts.filter(a => {
                    const fr = String(a.forgiven_reason || '');
                    const tQ = Number(a.total_questions || 0);
                    if (fr.includes('[SECTION: WORDS]')) return false;
                    return fr.includes('[SECTION: PHRASES]') || (tQ > 0 && tQ <= expectedThemePhrasesQ);
                  });
                  const bestPhrases = pickBestSectionAtt(phrasesAtts);

                  // C. Full Unified attempts fallback (strictly untagged full attempts > expectedThemeWordsQ)
                  const fullAtts = studentExamAtts.filter(a => {
                    const fr = String(a.forgiven_reason || '');
                    if (fr.includes('[SECTION: WORDS]') || fr.includes('[SECTION: PHRASES]')) return false;
                    return Number(a.total_questions || 0) > expectedThemeWordsQ;
                  });
                  const bestFull = pickBestSectionAtt(fullAtts);

                  let wordsRate = null, wordsPts = null, wordsQ = null;
                  let phrasesRate = null, phrasesPts = null, phrasesQ = null;
                  let accPts = null, accRate = null;

                  // Candidate words: pick highest between words-only attempt and full attempt
                  const candidateWords = [];
                  if (bestWords) {
                    const bQ = Number(bestWords.total_questions || expectedThemeWordsQ);
                    const bPct = Number(bestWords.percentage != null ? bestWords.percentage : (bQ ? (bestWords.score / bQ) * 100 : 0));
                    const bPts = bestWords.total_questions === 160 ? Math.round(Number(bestWords.score || 0)) : Math.round(160 * (bPct / 100));
                    const normWPts = bQ === expectedThemeWordsQ ? Math.round(Number(bestWords.score || 0)) : Math.round(expectedThemeWordsQ * (bPct / 100));
                    candidateWords.push({
                      pts: expectedThemeWordsQ === 160 ? bPts : normWPts,
                      pct: Math.round(bPct),
                      q: expectedThemeWordsQ
                    });
                  }
                  if (bestFull) {
                    const fullQ = Number(bestFull.total_questions || expectedThemeWordsQ);
                    const wQ = Math.min(fullQ, expectedThemeWordsQ);
                    const wSc = Math.min(wQ, Number(bestFull.score || 0));
                    candidateWords.push({
                      pts: Math.round(wSc),
                      pct: wQ > 0 ? Math.round((wSc / wQ) * 100) : 0,
                      q: expectedThemeWordsQ
                    });
                  }
                  if (candidateWords.length > 0) {
                    candidateWords.sort((a, b) => b.pts - a.pts);
                    wordsPts = candidateWords[0].pts;
                    wordsRate = candidateWords[0].pct;
                    wordsQ = candidateWords[0].q;
                  }

                  // Candidate phrases: pick highest between phrases-only attempt and full attempt
                  const candidatePhrases = [];
                  if (bestPhrases) {
                    const pQ = Number(bestPhrases.total_questions || expectedThemePhrasesQ);
                    const bPct = Number(bestPhrases.percentage != null ? bestPhrases.percentage : (pQ ? (bestPhrases.score / pQ) * 100 : 0));
                    const bPts = bestPhrases.total_questions === 40 ? Math.round(Number(bestPhrases.score || 0)) : Math.round(40 * (bPct / 100));
                    const normPPts = pQ === expectedThemePhrasesQ ? Math.round(Number(bestPhrases.score || 0)) : Math.round(expectedThemePhrasesQ * (bPct / 100));
                    candidatePhrases.push({
                      pts: expectedThemePhrasesQ === 40 ? bPts : normPPts,
                      pct: Math.round(bPct),
                      q: expectedThemePhrasesQ
                    });
                  }
                  if (bestFull && Number(bestFull.total_questions || 0) > expectedThemeWordsQ) {
                    const pQ = Math.max(0, Number(bestFull.total_questions || 0) - expectedThemeWordsQ);
                    const pSc = Math.max(0, Math.min(pQ, Number(bestFull.score || 0) - expectedThemeWordsQ));
                    const pPct = pQ > 0 ? Math.round((pSc / pQ) * 100) : 0;
                    const normFullPPts = pQ === expectedThemePhrasesQ ? Math.round(pSc) : Math.round(expectedThemePhrasesQ * (pPct / 100));
                    candidatePhrases.push({
                      pts: normFullPPts,
                      pct: pPct,
                      q: expectedThemePhrasesQ
                    });
                  }
                  if (candidatePhrases.length > 0) {
                    candidatePhrases.sort((a, b) => b.pts - a.pts);
                    phrasesPts = candidatePhrases[0].pts;
                    phrasesRate = candidatePhrases[0].pct;
                    phrasesQ = candidatePhrases[0].q;
                  }

                  const hasAnyExamAtt = (wordsPts != null || phrasesPts != null);
                  if (hasAnyExamAtt) {
                    accPts = (wordsPts || 0) + (phrasesPts || 0);
                    const accMaxQ = (wordsQ || expectedThemeWordsQ) + (phrasesQ || (expectedThemeWordsQ / 4));
                    accRate = accMaxQ > 0 ? Math.round((accPts / accMaxQ) * 100) : 0;
                  }

                  row[`theme_${tc}_words_pts`] = wordsPts;
                  row[`theme_${tc}_words_rate`] = wordsRate;
                  row[`theme_${tc}_words_q`] = wordsQ;
                  row[`theme_${tc}_phrases_pts`] = phrasesPts;
                  row[`theme_${tc}_phrases_rate`] = phrasesRate;
                  row[`theme_${tc}_phrases_q`] = phrasesQ;
                  row[`theme_${tc}_total_pts`] = hasAnyExamAtt ? accPts : -1;
                  row[`theme_${tc}_score`] = hasAnyExamAtt ? accRate : -1;
                  row[`theme_${tc}_grade`] = hasAnyExamAtt ? accRate : -1;
                  row[`theme_${tc}_max_q`] = expectedThemeWordsQ + expectedThemePhrasesQ;
                  row[`theme_${tc}_has_exam_att`] = hasAnyExamAtt;
                } else {
                  let themeEarned = 0;
                  let hasAtt = false;
                  let studentThemeMaxQ = 0;

                  targetAsms.forEach(asm => {
                    const att = row.asmScores?.[asm.id];
                    const fallbackMax = getAsmExpectedMax(asm);

                    if (att) {
                      const st = String(att.status || '').toLowerCase();
                      if (['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st)) {
                        hasAtt = true;
                        if (isStorytellingClass) {
                          const totalQ = Number(att.total_questions || fallbackMax || 100);
                          const pctVal = att.percentage != null
                            ? Math.round(Number(att.percentage))
                            : (totalQ > 0 ? Math.round((Math.min(Number(att.score || 0), totalQ) / totalQ) * 100) : 0);
                          studentThemeMaxQ += 100;
                          themeEarned += pctVal;
                        } else {
                          const totalQ = Number(att.total_questions || fallbackMax);
                          studentThemeMaxQ += totalQ;
                          const sc = att.score != null ? Math.min(Number(att.score), totalQ) : 0;
                          themeEarned += sc;
                        }
                      }
                    }
                  });

                  // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
                  const cleanThemeEarned = Math.round(themeEarned);
                  const themePct = (hasAtt && studentThemeMaxQ > 0) ? Math.round((cleanThemeEarned / studentThemeMaxQ) * 100) : -1;
                  row[`theme_${tc}_total_pts`] = hasAtt ? cleanThemeEarned : -1;
                  row[`theme_${tc}_score`] = hasAtt ? themePct : -1;
                  row[`theme_${tc}_grade`] = hasAtt ? themePct : -1;
                  row[`theme_${tc}_max_q`] = studentThemeMaxQ;
                  row[`theme_${tc}_has_exam_att`] = hasAtt;
                }

                // 2. Formative Task Progress Calculation per Topic (1 to targetReps in 7x7 system)
                let earnedTasks = 0;
                let topicsPassedCount = 0;

                topicCodes.forEach((topCode, idx) => {
                  let topicLevel = 0;
                  let wPass = 0;
                  let pPass = 0;

                  if (hasPhrasesInTheme) {
                    const matchingTasks = taskAsmsInTheme.filter(a => String(a.payload?.topic_code || '').toUpperCase() === topCode.toUpperCase() || (a.shell_code && a.shell_code.includes(topCode)));
                    const wTask = matchingTasks.find(a => !(a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || ''))) || matchingTasks[0];
                    const pTask = matchingTasks.find(a => (a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || ''))) || matchingTasks[0];

                    if (wTask && pTask && wTask.id !== pTask.id) {
                      wPass = row.asmWordsPassCounts?.[wTask.id] ?? row.asmPassCounts?.[wTask.id] ?? 0;
                      pPass = row.asmPhrasesPassCounts?.[pTask.id] ?? row.asmPassCounts?.[pTask.id] ?? 0;
                    } else if (wTask) {
                      wPass = row.asmWordsPassCounts?.[wTask.id] ?? 0;
                      pPass = row.asmPhrasesPassCounts?.[wTask.id] ?? 0;
                    }

                    wPass = Math.min(Math.max(0, wPass), compTargetReps);
                    pPass = Math.min(Math.max(0, pPass), compTargetReps);
                    topicLevel = Math.min(wPass, pPass);

                    row[`theme_${tc}_topic_${topCode}_words_reps`] = wPass;
                    row[`theme_${tc}_topic_${topCode}_phrases_reps`] = pPass;
                    row[`theme_${tc}_topic_${topCode}_reps`] = topicLevel;
                    earnedTasks += (wPass + pPass);
                    if (wPass >= compTargetReps && pPass >= compTargetReps) topicsPassedCount++;
                  } else {
                    const asm = taskAsmsInTheme.find(a => String(a.payload?.topic_code || (idx + 1)) === topCode) || taskAsmsInTheme[idx];
                    topicLevel = asm ? (row.asmPassCounts?.[asm.id] || 0) : 0;
                    const repsEarned = Math.min(Math.max(0, topicLevel), compTargetReps);
                    row[`theme_${tc}_topic_${topCode}_reps`] = repsEarned;
                    earnedTasks += repsEarned;
                    if (repsEarned >= compTargetReps) topicsPassedCount++;
                  }
                });

                const isTaskCompleted = maxThemeTasks > 0 ? (topicsPassedCount >= numTopics && earnedTasks >= maxThemeTasks) : true;
                row[`theme_${tc}_task`] = earnedTasks;
                row[`theme_${tc}_task_progress`] = earnedTasks;
                row[`theme_${tc}_task_max`] = maxThemeTasks;
                row[`theme_${tc}_task_completed`] = isTaskCompleted;
                row[`theme_${tc}_task_str`] = maxThemeTasks > 0 ? `${earnedTasks}/${maxThemeTasks}` : '—';
              });
            });

            // Class-Peer Baseline (scoped strictly per Batch): When any classmate in the same batch reaches/unlocks or completes a theme or CBT test, unattempted classmates in that batch start at 0
            const batchReachedThemesMap = new Map();
            const batchReachedTaskIdsMap = new Map();
            const themeMaxQMap = {};
            const isValidDoneStatus = (st) => ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(st || '').toLowerCase());
            sortedActiveThemes.forEach(tc => {
              studentsGridData.forEach(r => {
                const bKey = String(r._raw?.batch_id || r.batchName || 'ALL');
                r._batchKey = bKey;
                if (!batchReachedThemesMap.has(bKey)) batchReachedThemesMap.set(bKey, new Set());
                if (!batchReachedTaskIdsMap.has(bKey)) batchReachedTaskIdsMap.set(bKey, new Set());
                const isRowReached = Boolean(
                  r[`theme_${tc}_has_exam_att`] ||
                  (Number(r[`theme_${tc}_task_max`] || 0) > 0 && r[`theme_${tc}_task_completed`])
                );
                if (isRowReached) batchReachedThemesMap.get(bKey).add(tc);
                Object.entries(r.asmScores || {}).forEach(([asmId, att]) => {
                  if (att && isValidDoneStatus(att.status)) batchReachedTaskIdsMap.get(bKey).add(asmId);
                });
              });
              const sampleRow = studentsGridData.find(r => r[`theme_${tc}_max_q`] != null && Number(r[`theme_${tc}_max_q`]) > 0);
              if (sampleRow) {
                themeMaxQMap[tc] = Number(sampleRow[`theme_${tc}_max_q`]);
              } else if (!isVocab) {
                const themeExam = (allClassExams || []).find(ex => String(ex.payload?.theme_code || (ex.shell_code || '').replace(/^.*-([A-D])-EXAM$/i, '$1')).toUpperCase() === tc);
                themeMaxQMap[tc] = Number(themeExam?.payload?.total_questions || themeExam?.total_questions || 10);
              } else {
                const fallbackW = tc === 'B' ? 320 : tc === 'C' ? 480 : tc === 'D' ? 640 : 160;
                themeMaxQMap[tc] = isLevel2Vocab ? (tc === 'B' ? 280 : tc === 'C' ? 480 : tc === 'D' ? 640 : 120) : (fallbackW + (fallbackW / 4));
              }
            });

            // Calibrate master milestone progression progressPct and tooltip
            studentsGridData.forEach(row => {
              const totalExams = allClassExams.length || 8;
              row.progressPct = totalExams > 0 ? Math.round(((row.completedExamCount || 0) / totalExams) * 100) : 0;
              row.progressStr = `${row.progressPct}%`;
              row.progressTooltip = `${row.completedExamCount || 0}/${totalExams} Milestone Exams Done (${row.progressPct}%)`;

              // Recalculate totalEarnedScore from theme accumulative exam points across batch-reached themes
              const bKey = String(row._raw?.batch_id || row.batchName || 'ALL');
              const batchReachedThemes = batchReachedThemesMap.get(bKey) || new Set();
              let totalThemePts = 0;
              let totalThemePossible = 0;
              let hasAnyThemeExam = false;
              const evalThemes = batchReachedThemes.size > 0 ? sortedActiveThemes.filter(tc => batchReachedThemes.has(tc)) : sortedActiveThemes;
              evalThemes.forEach(tc => {
                const maxQ = Number(row[`theme_${tc}_max_q`] || themeMaxQMap[tc] || 200);
                if (row[`theme_${tc}_has_exam_att`] && row[`theme_${tc}_total_pts`] != null && row[`theme_${tc}_total_pts`] >= 0) {
                  hasAnyThemeExam = true;
                  totalThemePts += Number(row[`theme_${tc}_total_pts`]);
                  totalThemePossible += maxQ;
                } else if (batchReachedThemes.has(tc)) {
                  totalThemePossible += maxQ;
                  row[`theme_${tc}_words_rate`] = 0;
                  row[`theme_${tc}_words_pts`] = 0;
                  row[`theme_${tc}_phrases_rate`] = 0;
                  row[`theme_${tc}_phrases_pts`] = 0;
                  row[`theme_${tc}_total_pts`] = 0;
                  row[`theme_${tc}_score`] = 0;
                  row[`theme_${tc}_max_q`] = maxQ;
                  row[`theme_${tc}_baseline_zero`] = true;
                }
              });
              // Compute totalAllPoints & overallTestPct across ALL batch-reached tests in the row (Tasks/Drills + Exams; unattempted = 0%)
              let allTestsPtsSum = 0;
              let allTestsPctSum = 0;
              let allTestsCompletedCount = 0;
              let allTestsReachedCount = 0;
              const batchReachedTasks = batchReachedTaskIdsMap.get(bKey) || new Set();
              const scoredAsmIds = new Set();
              Object.entries(row.asmScores || {}).forEach(([asmId, att]) => {
                if (!att) return;
                const st = String(att.status || '').toLowerCase();
                if (!['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st)) return;
                const tq = Number(att.total_questions || 100) || 100;
                const pct = att.percentage != null
                  ? Math.round(Number(att.percentage))
                  : Math.round((Number(att.score || 0) / Math.max(1, tq)) * 100);
                const pts = isStorytellingClass ? pct : Math.round(Number(att.score != null ? att.score : pct));
                allTestsPtsSum += pts;
                allTestsPctSum += pct;
                allTestsCompletedCount++;
                scoredAsmIds.add(asmId);
              });
              batchReachedTasks.forEach(asmId => {
                if (!scoredAsmIds.has(asmId)) allTestsReachedCount++;
              });
              const denomTests = allTestsCompletedCount + allTestsReachedCount;
              row.totalAllPoints = allTestsPtsSum;
              row.overallTestPct = denomTests > 0 ? Math.round(allTestsPctSum / denomTests) : null;
              row.allTestsCompletedCount = allTestsCompletedCount;

              if (hasAnyThemeExam || batchReachedThemes.size > 0) {
                row.totalEarnedScore = isStorytellingClass
                  ? sortedActiveThemes.reduce((sum, tc) => {
                      const rawPct = row[`theme_${tc}_score`];
                      if (rawPct != null && Number(rawPct) >= 0) return sum + Math.round(Number(rawPct));
                      const rawPts = Number(row[`theme_${tc}_total_pts`] || 0);
                      if (rawPts < 0) return sum;
                      const maxQ = Number(row[`theme_${tc}_max_q`] || 100);
                      return sum + (maxQ > 0 && maxQ !== 100 ? Math.round((rawPts / maxQ) * 100) : Math.round(rawPts));
                    }, 0)
                  : Math.round(totalThemePts);
                if (totalThemePossible > 0) {
                  const themeAvgPct = Math.round((totalThemePts / totalThemePossible) * 100);
                  const hubPassMin = isStorytellingClass ? 40 : 60;
                  row.averageScorePct = themeAvgPct;
                  row.overallPct = themeAvgPct;
                  row.curriculumGradePct = themeAvgPct;
                  row.grade = typeof calculateGrade === 'function' ? calculateGrade(themeAvgPct, { passThreshold: hubPassMin }) : row.grade;
                  row.gradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(themeAvgPct, { passThreshold: hubPassMin }) : row.gradeColor;
                  row._hasClassReachedBaseline = true;
                }
              }
            });

            // Check active theme view mode
            const isOverviewMode = !selectedTheme || selectedTheme === 'ALL' || selectedTheme === 'OVERVIEW';

            // Dynamically extract themeNames and topicNames from classTests and allVault
            const themeNames = {};
            const topicNames = {};
            classTests.forEach(asm => {
              const rawTc = asm.payload?.theme_code || (asm.shell_code ? asm.shell_code.replace(/^[0-9]+/, '').charAt(0) : '');
              const tc = String(rawTc || '').toUpperCase();
              const parts = (asm.title || '').split(' - ');
              const nameAfterDash = parts.length > 1 ? parts.slice(1).join(' - ').trim() : '';
              const isExam = asm.test_type === 'exam' || /EXAM/i.test(asm.shell_code || asm.title || '');

              if (tc) {
                if (asm.payload?.theme_name) {
                  themeNames[tc] = asm.payload.theme_name.trim();
                } else if (isExam && nameAfterDash) {
                  themeNames[tc] = nameAfterDash;
                }
              }

              const rawTopCode = asm.payload?.topic_code || (asm.shell_code ? asm.shell_code.split('-')[2] : '');
              const topCode = String(rawTopCode || '').toUpperCase();
              if (topCode) {
                if (asm.payload?.topic_name) {
                  topicNames[topCode] = asm.payload.topic_name.trim();
                } else if (!isExam && nameAfterDash) {
                  topicNames[topCode] = nameAfterDash;
                }
              }
            });

            (allVault || []).forEach(v => {
              const tc = String(v.theme_code || '').toUpperCase();
              if (tc && v.theme && !themeNames[tc]) themeNames[tc] = v.theme.trim();
              const topCode = String(v.topic_code || '').toUpperCase();
              if (topCode && v.topic && !topicNames[topCode]) topicNames[topCode] = v.topic.trim();
            });

            // Dynamic super-headers: STUDENTS DATA (3 cols: BTC, NIS & STUDENT NAME), active themes, and OVERALL (4 cols) at the far right
            const themeStyles = {
              'A': 'color: var(--quad-a) !important;',
              'B': 'color: var(--quad-b) !important;',
              'C': 'color: var(--quad-c) !important;',
              'D': 'color: var(--quad-d) !important;'
            };

            const themeSubHeaderStyles = {
              'A': 'background: var(--admin-header-bg, #111111) !important; color: var(--quad-a) !important;',
              'B': 'background: var(--admin-header-bg, #111111) !important; color: var(--quad-b) !important;',
              'C': 'background: var(--admin-header-bg, #111111) !important; color: var(--quad-c) !important;',
              'D': 'background: var(--admin-header-bg, #111111) !important; color: var(--quad-d) !important;'
            };

            const dynamicSuperHeaders = [
              { label: 'STUDENTS DATA', colSpan: 3, className: 'super-hdr super-hdr-identity super-hdr-students-data', style: 'background: var(--admin-header-bg, #111111) !important; color: #cccccc !important;' }
            ];

            const themeColorClasses = {
              'A': 'super-hdr super-hdr-theme super-hdr-theme-a',
              'B': 'super-hdr super-hdr-theme super-hdr-theme-b',
              'C': 'super-hdr super-hdr-theme super-hdr-theme-c',
              'D': 'super-hdr super-hdr-theme super-hdr-theme-d'
            };

            const selectedTopic = window._classAttendanceTopicFilter || 'ALL';
            const isUnifiedThemeTable = (compTargetReps <= 3) || Boolean(isVocab);
            const isTopicOverview = !isUnifiedThemeTable && (selectedTopic === 'ALL' || selectedTopic === 'OVERVIEW');

            if (isOverviewMode) {
              // Master Overview Super-Headers (5 cols for non-split Vocab: DRILL, SCR, PTS, GRD, PASS; 4 cols for split Vocab with Phrases; or 3 cols otherwise)
              sortedActiveThemes.forEach(tc => {
                const storyShortTheme = { A: 'GENERAL', B: 'RELATIONSHIP', C: 'SHOPPING', D: 'SOCIAL & HEALTH' };
                const cleanThemeTitle = isStorytellingClass && storyShortTheme[tc]
                  ? storyShortTheme[tc]
                  : (themeNames[tc] ? themeNames[tc].toUpperCase() : '');
                const superLabel = isStorytellingClass
                  ? `THEME ${tc}${cleanThemeTitle ? ` (${cleanThemeTitle})` : ''}`
                  : (cleanThemeTitle || `THEME ${tc}`);
                const asmsInTheme = themeGroups[tc] || [];
                const taskAsms = asmsInTheme.filter(a => !isWeeklyExam(a));
                const examAsms = asmsInTheme.filter(isWeeklyExam);
                const themeHasExamPhrases = isVocab && !isLevel2Vocab && (checkThemeHasPhrases(taskAsms) || examAsms.some(e => e.payload?.is_unified || e.payload?.category === 'phrases' || /PHRASE/i.test(e.shell_code || e.title || '')));
                const rawSuperTCodes = taskAsms.map(a => String(a.payload?.topic_code || a.shell_code?.split('-')[2] || ''));
                let superTCodes = Array.from(new Set(rawSuperTCodes.filter(Boolean)));
                if (superTCodes.length === 0) {
                  superTCodes = taskAsms.map((a, idx) => `${tc}${idx + 1}`);
                }
                const superTCodesCount = superTCodes.length;
                const themeColSpan = isStorytellingClass
                  ? (superTCodesCount + 2)
                  : (themeHasExamPhrases ? 4 : (isVocab ? (superTCodesCount + 4) : 3));
                dynamicSuperHeaders.push({
                  label: superLabel,
                  colSpan: themeColSpan,
                  className: themeColorClasses[tc] || `super-hdr super-hdr-theme super-hdr-theme-${tc.toLowerCase()}`,
                  style: themeStyles[tc] || ''
                });
              });
              dynamicSuperHeaders.push({ label: 'OVERALL', colSpan: 2, className: 'super-hdr super-hdr-overall', style: 'color: #cccccc !important;' });
            } else {
              const activeThemeCode = sortedActiveThemes.includes(selectedTheme) ? selectedTheme : (sortedActiveThemes[0] || 'A');
              const asmsInTheme = themeGroups[activeThemeCode] || [];
              const taskAsmsInTheme = asmsInTheme.filter(a => !isWeeklyExam(a));
              const examAsmsInTheme = asmsInTheme.filter(isWeeklyExam);
              const cleanActiveThemeName = themeNames[activeThemeCode] ? themeNames[activeThemeCode].toUpperCase() : '';
              const themeDisplayTitle = cleanActiveThemeName || `THEME ${activeThemeCode}`;

              const rawTCodes = taskAsmsInTheme.map(a => String(a.payload?.topic_code || a.shell_code?.split('-')[2] || ''));
              let tCodes = Array.from(new Set(rawTCodes.filter(Boolean)));
              if (tCodes.length === 0) {
                tCodes = taskAsmsInTheme.map((a, idx) => `${activeThemeCode}${idx + 1}`);
              }
              tCodes.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

              if (isStorytellingClass) {
                tCodes.forEach(topCode => {
                  const topName = topicNames[topCode.toUpperCase()] || topicNames[topCode] || '';
                  const superHdrText = topName
                    ? `${topCode}: ${topName.toUpperCase()}`
                    : `TOPIC ${topCode}`;
                  dynamicSuperHeaders.push({
                    label: superHdrText,
                    colSpan: 6,
                    className: themeColorClasses[activeThemeCode] || `super-hdr super-hdr-theme super-hdr-theme-${activeThemeCode.toLowerCase()}`,
                    style: themeStyles[activeThemeCode] || ''
                  });
                });
              } else if (isTopicOverview) {
                // Mode 2: General Theme Overview
                if (isVocab && isLevel2Vocab) {
                  // Non-split Vocab (e.g., Evnikom / TOP): 1 super-header per topic spanning compTargetReps (7) grade columns
                  tCodes.forEach(topCode => {
                    const rawTopName = topicNames[topCode.toUpperCase()] || topicNames[topCode] || '';
                    const cleanTopName = rawTopName.replace(/^[A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)*\s*[:\-]\s*/i, '').trim();
                    const superHdrText = cleanTopName
                      ? cleanTopName.toUpperCase()
                      : (rawTopName ? rawTopName.toUpperCase() : `TOPIC ${topCode}`);
                    dynamicSuperHeaders.push({
                      label: superHdrText,
                      colSpan: compTargetReps,
                      className: themeColorClasses[activeThemeCode] || `super-hdr super-hdr-theme super-hdr-theme-${activeThemeCode.toLowerCase()}`,
                      style: themeStyles[activeThemeCode] || ''
                    });
                  });
                } else {
                  const topicOverviewColCount = tCodes.reduce((sum, topCode) => {
                    const matchingTasks = taskAsmsInTheme.filter(a =>
                      String(a.payload?.topic_code || '').toUpperCase() === topCode.toUpperCase() ||
                      (a.shell_code && a.shell_code.includes(topCode))
                    );
                    return sum + (checkTopicHasPhrases(matchingTasks) ? 2 : 1);
                  }, 0);
                  dynamicSuperHeaders.push({
                    label: `${themeDisplayTitle} - TOPICS OVERVIEW`,
                    colSpan: topicOverviewColCount,
                    className: themeColorClasses[activeThemeCode] || `super-hdr super-hdr-theme super-hdr-theme-${activeThemeCode.toLowerCase()}`,
                    style: themeStyles[activeThemeCode] || ''
                  });
                }
              } else {
                // Unified Theme Table (compTargetReps <= 3) OR Single Selected Topic
                const tCodesToShow = isUnifiedThemeTable
                  ? tCodes
                  : [selectedTopic.toUpperCase()];
                tCodesToShow.forEach((targetTopCode) => {
                  const matchingTasks = taskAsmsInTheme.filter(a =>
                    String(a.payload?.topic_code || '').toUpperCase() === targetTopCode ||
                    (a.shell_code && a.shell_code.includes(targetTopCode))
                  );
                  const hasPhrasesInTopic = checkTopicHasPhrases(matchingTasks);
                  const rawTopName = topicNames[targetTopCode] || topicNames[selectedTopic] || '';
                  const cleanTopName = rawTopName.replace(/^[A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)*\s*[:\-]\s*/i, '').trim();
                  const superHdrText = cleanTopName
                    ? cleanTopName.toUpperCase()
                    : (rawTopName ? rawTopName.toUpperCase() : `TOPIC ${targetTopCode}`);

                  const hasAnyStackedPhrases = isVocab && !isLevel2Vocab && hasPhrasesInTopic;
                  dynamicSuperHeaders.push({
                    label: superHdrText,
                    colSpan: hasAnyStackedPhrases ? compTargetReps : (hasPhrasesInTopic ? (compTargetReps * 2) : compTargetReps),
                    className: themeColorClasses[activeThemeCode] || `super-hdr super-hdr-theme super-hdr-theme-${activeThemeCode.toLowerCase()}`,
                    style: themeStyles[activeThemeCode] || ''
                  });
                });
                const anyStackedInView = isVocab && !isLevel2Vocab && tCodesToShow.some(targetTopCode => {
                  const matchingTasks = taskAsmsInTheme.filter(a =>
                    String(a.payload?.topic_code || '').toUpperCase() === targetTopCode ||
                    (a.shell_code && a.shell_code.includes(targetTopCode))
                  );
                  return checkTopicHasPhrases(matchingTasks);
                });
                if (anyStackedInView) {
                  dynamicSuperHeaders[0].colSpan = 4;
                }
              }

              const activeExamHasPhrases = isVocab && !isLevel2Vocab && (examAsmsInTheme.some(e => e.payload?.is_unified || e.payload?.category === 'phrases' || /PHRASE/i.test(e.shell_code || e.title || '')) || checkThemeHasPhrases(taskAsmsInTheme));
              dynamicSuperHeaders.push({
                label: isStorytellingClass ? `THEME ${activeThemeCode} EXAM` : `${themeDisplayTitle} EXAM`,
                colSpan: isStorytellingClass ? (examAsmsInTheme.length > 0 ? 6 : 2) : 4,
                className: `${themeColorClasses[activeThemeCode] || 'super-hdr super-hdr-theme'} super-hdr-exam super-hdr-exam-${activeThemeCode.toLowerCase()}`,
                style: themeStyles[activeThemeCode] || ''
              });
            }

            // Build dynamic test and exam columns across active theme(s) (Progress | Score | Points | Grade)
            const dynamicAsmCols = [];
            window._themeTaskAsmsMap = window._themeTaskAsmsMap || {};

            sortedActiveThemes.forEach(tc => {
              const asmsInTheme = themeGroups[tc] || [];
              const taskAsmsInTheme = asmsInTheme.filter(a => !isWeeklyExam(a));
              window._themeTaskAsmsMap[tc] = taskAsmsInTheme;
            });

            const fmtMinMaxSubSub = (minVal, maxVal) => {
              const minStr = minVal != null ? String(minVal) : '—';
              const maxStr = maxVal != null ? String(maxVal) : '—';
              return `<div class="datagrid-sub-sub-split" style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;height:100%;width:100%;font-variant-numeric:tabular-nums;"><span style="display:flex;align-items:center;justify-content:center;white-space:nowrap;${minVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}border-right:1px solid rgba(255,255,255,0.18);padding:0 4px;">${minStr}</span><span style="display:flex;align-items:center;justify-content:center;white-space:nowrap;${maxVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}padding:0 4px;">${maxStr}</span></div>`;
            };

            const targetThemesToRender = isOverviewMode
              ? sortedActiveThemes
              : [sortedActiveThemes.includes(selectedTheme) ? selectedTheme : (sortedActiveThemes[0] || 'A')];

            targetThemesToRender.forEach(tc => {
              const asmsInTheme = themeGroups[tc] || [];
              const taskAsmsInTheme = asmsInTheme.filter(a => !isWeeklyExam(a));
              const examAsms = asmsInTheme.filter(isWeeklyExam);
              const examAsm = examAsms[0];
              const totalQ = Number(examAsm?.total_questions || (examAsm ? getAsmExpectedMax(examAsm) : 120)) || 120;

              const rawTopicCodes = taskAsmsInTheme.map(a => String(a.payload?.topic_code || a.shell_code?.split('-')[2] || ''));
              let topicCodes = Array.from(new Set(rawTopicCodes.filter(Boolean)));
              if (topicCodes.length === 0) {
                topicCodes = taskAsmsInTheme.map((a, idx) => `${tc}${idx + 1}`);
              }
              topicCodes.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

              // 1. In Overview Mode: Storytelling shows all topic scores + exams in 1 unified table; Vocab omits task columns
              if (isStorytellingClass && isOverviewMode) {
                topicCodes.forEach((topCode, idx) => {
                  const task = taskAsmsInTheme.find(a =>
                    String(a.payload?.topic_code || '').toUpperCase() === topCode.toUpperCase() ||
                    (a.shell_code && a.shell_code.includes(topCode))
                  ) || taskAsmsInTheme[idx];
                  if (!task) return;
                  const topName = topicNames[topCode.toUpperCase()] || topicNames[topCode] || '';
                  const rawTaskQ = Number(task.total_questions || getAsmExpectedMax(task) || 100) || 100;
                  const taskMaxQ = 100;
                  const taskMinPts = '—';
                  dynamicAsmCols.push({
                    key: `story_topic_${task.id}_pts`,
                    className: `col-asm col-task col-story-topic col-theme-topic-${tc.toLowerCase()}`,
                    width: '48px',
                    minWidth: '42px',
                    headerTitle: `${topCode}: ${topName || task.title} (Completion Task / Max 100 PTS)`,
                    title: `${topCode}: ${topName || task.title}`,
                    label: topCode,
                    shortLabel: topCode,
                    microLabel: topCode,
                    subSubLabel: fmtMinMaxSubSub(taskMinPts, taskMaxQ),
                    sortable: true,
                    align: 'center',
                    render: (val, row) => {
                      const att = row.asmScores?.[task.id];
                      const isManualMode = Boolean(window._classManualScoreEditMode);
                      const attTq = Number(att?.total_questions || rawTaskQ || 100);
                      const scaledPct = (att && (att.percentage != null || att.score != null))
                        ? (att.percentage != null ? Math.round(Number(att.percentage)) : Math.round((Number(att.score) / Math.max(1, attTq)) * 100))
                        : '';
                      if (isManualMode) {
                        return `
                          <div style="display:flex; align-items:center; justify-content:center; width:100%; height:100%;">
                            <input type="number" min="0" max="100" step="1"
                                   value="${scaledPct}"
                                   placeholder="—"
                                   oninput="window.onMatrixExamPtsChange('${row.id}', '${task.id}', 100, this.value)"
                                   onkeydown="if(event.key==='Enter'){this.blur();}"
                                   onclick="event.stopPropagation();"
                                   style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--quad-c); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                          </div>
                        `;
                      }
                      if (att && (att.percentage != null || att.score != null)) {
                        const pct = Number(scaledPct || 0);
                        const pts = (att.score != null && Number(attTq) > 5) ? Math.round(Number(att.score)) : pct;
                        const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: 40 }) : '#cccccc';
                        return `<span style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums; cursor:pointer;" onclick="event.stopPropagation(); window.switchClassAttendanceTheme('${tc}');" ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);" title="${escapeHtml(topCode)} (${escapeHtml(topName)}): ${pts} PTS (${pct}%) · Click to open Theme ${tc}, double-click to edit">${pts}</span>`;
                      }
                      const isPeerTaskReached = batchReachedTaskIdsMap.get(row._batchKey)?.has(task.id);
                      if (isPeerTaskReached) {
                        return `<span style="color:var(--grade-e, #ef4444); font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums; cursor:pointer;" onclick="event.stopPropagation(); window.switchClassAttendanceTheme('${tc}');" ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);" title="${escapeHtml(topCode)} (${escapeHtml(topName)}): Not submitted yet (Class-Peer Baseline 0) · Click to open Theme ${tc}, double-click to edit">0</span>`;
                      }
                      return `<span style="color:#64748b; font-size:12px; cursor:pointer;" onclick="event.stopPropagation(); window.switchClassAttendanceTheme('${tc}');" ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);" title="Click to open Theme ${tc}, double-click to edit">—</span>`;
                    }
                  });
                });
              } else if (isStorytellingClass && !isOverviewMode) {
                const pushStoryTopicRubricCols = (task, topCode, topName, isCompact) => {
                  if (!task) return;
                  const rawTaskQ = Number(task.total_questions || getAsmExpectedMax(task) || 100) || 100;
                  const criteriaList = [
                    { key: 'fluency_coherence', short: 'F&C', full: 'Fluency & Coherence (25%)' },
                    { key: 'grammar', short: 'GRM', full: 'Grammar (25%)' },
                    { key: 'vocabulary', short: 'VCB', full: 'Vocabulary (25%)' },
                    { key: 'pronunciation', short: 'PRN', full: 'Pronunciation (25%)' }
                  ];
                  criteriaList.forEach(cr => {
                    dynamicAsmCols.push({
                      key: `story_topic_${task.id}_crit_${cr.key}`,
                      className: `col-asm col-task col-story-crit col-theme-topic-${tc.toLowerCase()}`,
                      width: isCompact ? '44px' : '56px',
                      minWidth: isCompact ? '42px' : '50px',
                      headerTitle: `${topCode} · ${cr.full} (10–25 pts)`,
                      title: `${cr.full} (0–25 pts)`,
                      label: cr.short,
                      shortLabel: cr.short,
                      microLabel: cr.short,
                      subSubLabel: fmtMinMaxSubSub(10, 25),
                      sortable: true,
                      align: 'center',
                      render: (val, row) => {
                        const att = row.asmScores?.[task.id];
                        if (!att || (att.score == null && att.percentage == null)) {
                          if (batchReachedTaskIdsMap.get(row._batchKey)?.has(task.id)) {
                            return `<span style="color:var(--grade-e, #ef4444); font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;" title="${topCode} ${cr.full}: Not submitted yet (Class-Peer Baseline 0)">0</span>`;
                          }
                          return `<span style="color:#64748b; font-size:12px;">—</span>`;
                        }
                        const pillarsObj = att.pillars || att.payload?.pillars || att.monologue_holistic?.pillars || {};
                        const rubricObj = att.payload?.rubric || {};
                        const pEntry = pillarsObj[cr.key]
                          || (cr.key === 'fluency_coherence' ? (pillarsObj.comprehension || pillarsObj.fluency) : null)
                          || (cr.key === 'pronunciation' ? (pillarsObj.fluency_pronunciation || pillarsObj.fluency) : null);
                        const rubricVal = pEntry?.score ?? rubricObj[cr.key]
                          ?? (cr.key === 'fluency_coherence' ? (rubricObj.comprehension ?? rubricObj.fluency) : null)
                          ?? (cr.key === 'pronunciation' ? (rubricObj.fluency_pronunciation ?? rubricObj.fluency) : null);
                        if (rubricVal == null) {
                          if (batchReachedTaskIdsMap.get(row._batchKey)?.has(task.id)) {
                            return `<span style="color:var(--grade-e, #ef4444); font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;" title="${topCode} ${cr.full}: Not evaluated yet (Class-Peer Baseline 0)">0</span>`;
                          }
                          return `<span style="color:#64748b; font-size:12px;">—</span>`;
                        }
                        const pct = Number(rubricVal) <= 5 ? Math.round((Number(rubricVal) / 5) * 100) : Math.round(Number(rubricVal));
                        const pts = Math.round(pct / 4);
                        const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: 40 }) : '#cccccc';
                        return `<span style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums; cursor:pointer;" onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'words', '${task.id}');" ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);" title="${topCode} ${cr.full}: ${pts}/25 (${pct}%) · Click to inspect, double-click to edit">${pts}</span>`;
                      }
                    });
                  });
                  dynamicAsmCols.push({
                    key: `story_topic_${task.id}_pts`,
                    className: `col-asm col-task col-story-topic-pts col-theme-topic-${tc.toLowerCase()}`,
                    width: isCompact ? '44px' : '56px',
                    minWidth: isCompact ? '40px' : '50px',
                    headerTitle: `${topCode} Points (${topName}) (Min 40 / Max 100)`,
                    title: `${topCode} Points`,
                    label: 'POINTS',
                    shortLabel: 'PTS',
                    microLabel: 'PTS',
                    subSubLabel: fmtMinMaxSubSub(40, 100),
                    sortable: true,
                    align: 'center',
                    render: (val, row) => {
                      const att = row.asmScores?.[task.id];
                      const attTq = Number(att?.total_questions || rawTaskQ || 100);
                      const cleanPct = (att && (att.percentage != null || att.score != null))
                        ? (att.percentage != null ? Math.round(Number(att.percentage)) : Math.round((Number(att.score) / Math.max(1, attTq)) * 100))
                        : '';
                      if (Boolean(window._classManualScoreEditMode)) {
                        return `
                          <div style="display:flex; align-items:center; justify-content:center; width:100%; height:100%;">
                            <input type="number" min="0" max="100" step="1" value="${cleanPct}" placeholder="—"
                                   oninput="window.onMatrixExamPtsChange('${row.id}', '${task.id}', 100, this.value)"
                                   onkeydown="if(event.key==='Enter'){this.blur();}" onclick="event.stopPropagation();"
                                   style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--quad-c); font-weight:var(--fw-strong); font-size:12px; text-align:center; padding:0 2px;">
                          </div>
                        `;
                      }
                      if (att && (att.percentage != null || att.score != null)) {
                        const scalePct = Number(cleanPct || 0);
                        const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(scalePct, { passThreshold: 40 }) : '#cccccc';
                        return `<span style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;">${scalePct}</span>`;
                      }
                      if (batchReachedTaskIdsMap.get(row._batchKey)?.has(task.id)) {
                        return `<span style="color:var(--grade-e, #ef4444); font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;" title="${topCode} Points: Not submitted yet (Class-Peer Baseline 0)">0</span>`;
                      }
                      return `<span style="color:#64748b; font-size:12px;">—</span>`;
                    }
                  });
                  dynamicAsmCols.push({
                    key: `story_topic_${task.id}_grd`,
                    className: `col-asm col-task col-story-topic-grd col-theme-topic-${tc.toLowerCase()} super-hdr-divider`,
                    width: isCompact ? '36px' : '42px',
                    minWidth: isCompact ? '32px' : '38px',
                    headerTitle: `${topCode} Grade (${topName})`,
                    title: `${topCode} Grade`,
                    label: 'GRD',
                    shortLabel: 'GRD',
                    microLabel: 'GRD',
                    sortable: true,
                    align: 'center',
                    render: (val, row) => {
                      const att = row.asmScores?.[task.id];
                      if (!att || (att.score == null && att.percentage == null)) {
                        if (batchReachedTaskIdsMap.get(row._batchKey)?.has(task.id)) {
                          return `<span style="color:var(--grade-e, #ef4444); font-weight:var(--fw-strong); font-size:12px;" title="${topCode} Grade: Not submitted yet (Class-Peer Baseline E)">E</span>`;
                        }
                        return `<span style="color:#64748b; font-size:12px;">—</span>`;
                      }
                      const attTq = Number(att.total_questions || rawTaskQ || 100);
                      const scalePct = att.percentage != null ? Math.round(Number(att.percentage)) : Math.round((Number(att.score) / Math.max(1, attTq)) * 100);
                      const grd = typeof calculateGrade === 'function' ? calculateGrade(scalePct, { passThreshold: 40 }) : 'C';
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(scalePct, { passThreshold: 40 }) : '#cccccc';
                      return `<span style="color:${color}; font-weight:var(--fw-strong); font-size:12px;">${grd}</span>`;
                    }
                  });
                };

                topicCodes.forEach((topCode, idx) => {
                  const task = taskAsmsInTheme.find(a =>
                    String(a.payload?.topic_code || '').toUpperCase() === topCode.toUpperCase() ||
                    (a.shell_code && a.shell_code.includes(topCode))
                  ) || taskAsmsInTheme[idx];
                  const topName = topicNames[topCode.toUpperCase()] || topicNames[topCode] || '';
                  pushStoryTopicRubricCols(task, topCode, topName, true);
                });
              } else if (isOverviewMode) {
                // Intentionally omitted in Overview Mode
              } else if (isTopicOverview) {
                // Mode 2: General Theme Overview (1 summary column per topic in active theme)
                topicCodes.forEach((topCode, topIdx) => {
                  const matchingTasks = taskAsmsInTheme.filter(a =>
                    String(a.payload?.topic_code || '').toUpperCase() === topCode.toUpperCase() ||
                    (a.shell_code && a.shell_code.includes(topCode))
                  );
                  const topName = topicNames[topCode.toUpperCase()] || topicNames[topCode] || '';
                  const hasPhrases = checkTopicHasPhrases(matchingTasks);
                  const maxTopicReps = hasPhrases ? (compTargetReps * 2) : compTargetReps;
                  const isLastTopic = topIdx === topicCodes.length - 1;

                  if (hasPhrases) {
                    const renderSplitTopicCell = (row, comp) => {
                      const isManualMode = Boolean(window._classManualScoreEditMode);
                      const earned = row[`theme_${tc}_topic_${topCode}_${comp}_reps`] || 0;
                      const compLabel = comp === 'words' ? 'Words' : 'Phrases';

                      if (isManualMode && compTargetReps > 0) {
                        const taskKey = `task_${tc}_${topCode}_${comp}`;
                        const currentDraft = window._manualInputState?.drafts?.[row.id]?.[taskKey];
                        const displayVal = currentDraft?.reps != null ? currentDraft.reps : earned;
                        return `
                          <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                            <input type="number" min="0" max="${compTargetReps}" step="1"
                                   class="input-matrix-topic-reps input-matrix-topic-reps-${row.id}-${tc.toLowerCase()}-${topCode.toLowerCase()}-${comp}"
                                   data-student-id="${row.id}"
                                   data-theme-code="${tc}"
                                   data-topic-code="${topCode}"
                                   data-comp="${comp}"
                                   data-target-reps="${compTargetReps}"
                                   data-original-reps="${earned}"
                                   value="${displayVal}"
                                   placeholder="${compTargetReps}"
                                   oninput="window.onMatrixTopicTaskChange('${row.id}', '${tc}', '${topCode}', ${compTargetReps}, this.value, '${comp}')"
                                   onkeydown="if(event.key==='Enter'){this.blur();}"
                                   onclick="event.stopPropagation();"
                                   style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--quad-c); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                          </div>
                        `;
                      }

                      const pct = compTargetReps > 0 ? Math.round((earned / compTargetReps) * 100) : 0;
                      const isComplete = earned >= compTargetReps && compTargetReps > 0;
                      const color = earned === 0
                        ? '#64748b'
                        : (typeof getGradeColorByScore === 'function'
                            ? getGradeColorByScore(pct)
                            : (isComplete ? 'var(--grade-a)' : (pct >= 60 ? 'var(--grade-c)' : 'var(--grade-e)')));
                      return `
                        <div class="asm-cell-task-wrap" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                             onclick="event.stopPropagation(); window.switchClassAttendanceTopic('${topCode}');"
                             ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                             title="Topic ${topCode} (${topName}) ${compLabel}: ${earned}/${compTargetReps} reps completed - Click to inspect detailed attempts">
                          <span class="asm-rep-badge ${isComplete ? 'rep-complete' : ''}" style="font-size:12px; font-weight:var(--fw-strong); color:${color}; font-variant-numeric:tabular-nums;">
                            ${earned}/${compTargetReps}
                          </span>
                        </div>
                      `;
                    };

                    dynamicAsmCols.push({
                      key: `theme_${tc}_topic_${topCode}_words_summary`,
                      className: `col-asm col-task col-theme-topic-summary col-theme-topic-words-summary col-theme-topic-${tc.toLowerCase()}`,
                      width: '54px',
                      minWidth: '46px',
                      headerTitle: `Topic ${topCode} Words: ${topName} (Click to inspect detailed attempts)`,
                      title: `${topCode}-W`,
                      label: `${topCode}-W`,
                      shortLabel: `${topCode}-W`,
                      microLabel: `${topCode}-W`,
                      sortable: true,
                      align: 'center',
                      render: (val, row) => renderSplitTopicCell(row, 'words')
                    });

                    dynamicAsmCols.push({
                      key: `theme_${tc}_topic_${topCode}_phrases_summary`,
                      className: `col-asm col-task col-theme-topic-summary col-theme-topic-phrases-summary col-theme-topic-${tc.toLowerCase()}${isLastTopic ? ' col-theme-topic-att-end' : ''}`,
                      width: '54px',
                      minWidth: '46px',
                      headerTitle: `Topic ${topCode} Phrases: ${topName} (Click to inspect detailed attempts)`,
                      title: `${topCode}-P`,
                      label: `${topCode}-P`,
                      shortLabel: `${topCode}-P`,
                      microLabel: `${topCode}-P`,
                      sortable: true,
                      align: 'center',
                      render: (val, row) => renderSplitTopicCell(row, 'phrases')
                    });
                  } else if (isVocab && isLevel2Vocab) {
                    // Non-split Vocab (e.g., Evnikom / TOP): N columns per topic showing attempt grades (★, A, B, C, D, E),
                    // sorted from HIGHEST grade at the leftmost column (col 1) descending toward the right.
                    const cleanTopLabel = (topName || '').replace(/^[A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)*\s*[:\-]\s*/i, '').trim() || topCode;
                    const primaryTask = matchingTasks.find(a => !(a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || ''))) || matchingTasks[0];
                    const taskId = primaryTask?.id || '';
                    const taskPass = Number(primaryTask?.minimum_required_score) || 70;
                    const fallbackQ = Number(getAsmExpectedMax(primaryTask) || 10);

                    for (let slot = 0; slot < compTargetReps; slot++) {
                      const colNum = slot + 1;
                      const isEndCol = slot === compTargetReps - 1;
                      dynamicAsmCols.push({
                        key: `theme_${tc}_topic_${topCode}_grd_slot_${slot}`,
                        className: `col-asm col-task col-theme-topic-grd-slot col-theme-topic-${tc.toLowerCase()}${isEndCol ? ' col-theme-topic-att-end super-hdr-divider' : ''}`,
                        width: '32px',
                        minWidth: '28px',
                        headerTitle: `${cleanTopLabel} (${topCode}) — Rep #${colNum} (Highest Grade at Leftmost Col 1)`,
                        title: `${cleanTopLabel} #${colNum}`,
                        label: String(colNum),
                        shortLabel: String(colNum),
                        microLabel: String(colNum),
                        sortable: false,
                        align: 'center',
                        render: (val, row) => {
                          const rawAtts = (row.allAttempts || []).filter(a => {
                            if ((a.test_id || a.Test_id) !== taskId) return false;
                            const st = String(a.status || '').toLowerCase();
                            return ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st);
                          });
                          const scored = rawAtts.map(a => {
                            const tQ = Number(a.total_questions || fallbackQ);
                            const sc = Number(a.score ?? 0);
                            const pct = Math.round(Number(a.percentage ?? (tQ > 0 ? (sc / tQ) * 100 : 0)));
                            return { att: a, pct };
                          });
                          // Sort DESC so rank 0 = highest grade (placed at leftmost column 1, lowest/empty to the right)
                          scored.sort((x, y) => y.pct - x.pct);
                          const waivedReps = Number(row[`theme_${tc}_topic_${topCode}_reps`] || 0);
                          while (scored.length < Math.min(waivedReps, compTargetReps)) {
                            scored.push({ att: null, pct: taskPass, isWaived: true });
                          }
                          const trimmed = scored.slice(0, compTargetReps);
                          const entry = trimmed[slot];

                          if (!entry) {
                            return `<span style="color:#64748b; font-size:12px; cursor:pointer;" onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'words', '${taskId}');" title="${escapeHtml(cleanTopLabel)} (${escapeHtml(topCode)}): No attempt">—</span>`;
                          }

                          const pct = entry.pct;
                          const gradeSym = String(entry.att?.grade || (typeof calculateGrade === 'function' ? calculateGrade(pct, { passThreshold: taskPass }) : 'C')).trim().toUpperCase();
                          const gradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: taskPass }) : '#cccccc';
                          const isStar = gradeSym === '★' || gradeSym === 'S';
                          return `<span style="color:${gradeColor}; font-size:${isStar ? '14px' : '12px'}; font-weight:var(--fw-strong); line-height:1; cursor:pointer;" onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'words', '${taskId}');" title="${escapeHtml(cleanTopLabel)} (${escapeHtml(topCode)}): ${pct}% (Grade ${gradeSym})${entry.isWaived ? ' · Approved/Waived' : ''} — Click to inspect">${isStar ? '★' : gradeSym}</span>`;
                        }
                      });
                    }
                  } else {
                    const isEndCol = isLastTopic;
                    const cleanTopLabel = (topName || '').replace(/^[A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)*\s*[:\-]\s*/i, '').trim() || topCode;
                    const shortTopLabel = isOverviewMode ? topCode : cleanTopLabel.toUpperCase();
                    dynamicAsmCols.push({
                      key: `theme_${tc}_topic_${topCode}_summary`,
                      className: `col-asm col-task col-theme-topic-summary${isOverviewMode ? '' : ' col-topic-hdr-wrap'} col-theme-topic-${tc.toLowerCase()}${isEndCol ? ' col-theme-topic-att-end' : ''}`,
                      width: isOverviewMode ? '32px' : '80px',
                      minWidth: isOverviewMode ? '24px' : '70px',
                      headerTitle: `${cleanTopLabel} (${topCode}) — Click to inspect 7 repetitions`,
                      title: `${cleanTopLabel} (${topCode})`,
                      label: shortTopLabel,
                      shortLabel: shortTopLabel,
                      microLabel: shortTopLabel,
                      subSubLabel: compTargetReps > 0 ? String(compTargetReps) : '—',
                      sortable: true,
                      align: 'center',
                      render: (val, row) => {
                        const isManualMode = Boolean(window._classManualScoreEditMode);
                        const earned = row[`theme_${tc}_topic_${topCode}_reps`] || 0;

                        if (isManualMode && maxTopicReps > 0) {
                          const taskKey = `task_${tc}_${topCode}`;
                          const currentDraft = window._manualInputState?.drafts?.[row.id]?.[taskKey];
                          const displayVal = currentDraft?.reps != null ? currentDraft.reps : earned;
                          return `
                            <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                              <input type="number" min="0" max="${maxTopicReps}" step="1"
                                     class="input-matrix-topic-reps input-matrix-topic-reps-${row.id}-${tc.toLowerCase()}-${topCode.toLowerCase()}"
                                     data-student-id="${row.id}"
                                     data-theme-code="${tc}"
                                     data-topic-code="${topCode}"
                                     data-target-reps="${maxTopicReps}"
                                     data-original-reps="${earned}"
                                     value="${displayVal}"
                                     placeholder="${maxTopicReps}"
                                     oninput="window.onMatrixTopicTaskChange('${row.id}', '${tc}', '${topCode}', ${maxTopicReps}, this.value)"
                                     onkeydown="if(event.key==='Enter'){this.blur();}"
                                     onclick="event.stopPropagation();"
                                     style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--quad-c); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                            </div>
                          `;
                        }

                        const pct = maxTopicReps > 0 ? Math.round((earned / maxTopicReps) * 100) : 0;
                        const isComplete = earned >= maxTopicReps && maxTopicReps > 0;
                        const color = earned === 0
                          ? '#64748b'
                          : (typeof getGradeColorByScore === 'function'
                              ? getGradeColorByScore(pct)
                              : (isComplete ? 'var(--grade-a)' : (pct >= 60 ? 'var(--grade-c)' : 'var(--grade-e)')));
                        return `
                          <div class="asm-cell-task-wrap" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                               onclick="event.stopPropagation(); window.switchClassAttendanceTopic('${topCode}');"
                               ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                               title="Topic ${topCode} (${topName}): ${earned}/${maxTopicReps} reps completed - Click to inspect detailed attempts">
                            <span class="asm-rep-badge ${isComplete ? 'rep-complete' : ''}" style="font-size:12px; font-weight:var(--fw-strong); color:${color}; font-variant-numeric:tabular-nums;">
                              ${earned}/${maxTopicReps}
                            </span>
                          </div>
                        `;
                      }
                    });
                  }
                });
              } else if (topicCodes.length > 0) {
                // Unified Theme Table (all topics when compTargetReps <= 3) OR Detailed Progress for Single Selected Topic
                const targetTopCode = selectedTopic.toUpperCase();
                const topicCodesToRender = isUnifiedThemeTable
                  ? topicCodes
                  : (topicCodes.includes(targetTopCode) ? [targetTopCode] : [topicCodes[0]]);

                // Topic Repetitions Helper to partition Words vs Phrases accurately (passed >= 70% first so 7/7 never shows 0% failed tries)
                const getTopicAttemptsForComp = (studentAttsList, mTasks, compType) => {
                  const comp = compType === 'phrases' ? 'phrases' : 'words';
                  const explicitPhrasesTask = mTasks.find(a => a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || ''));
                  const explicitWordsTask = mTasks.find(a => !(a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || '')));

                  const sortPassedFirst = (atts, targetTask) => {
                    const fallbackQ = Number(getAsmExpectedMax(targetTask) || 10);
                    const getPct = (a) => {
                      const tQ = Number(a.total_questions || fallbackQ);
                      const sc = Number(a.score ?? 0);
                      return Number(a.percentage ?? (tQ > 0 ? (sc / tQ) * 100 : 0));
                    };
                    const passed = atts.filter(a => getPct(a) >= 70 || Boolean(a.is_forgiven));
                    const failed = atts.filter(a => getPct(a) < 70 && !a.is_forgiven);
                    const byScoreDesc = (x, y) => getPct(y) - getPct(x);
                    passed.sort(byScoreDesc);
                    failed.sort(byScoreDesc);
                    return { passed, failed };
                  };

                  if (comp === 'phrases' && explicitPhrasesTask && explicitWordsTask && explicitPhrasesTask.id !== explicitWordsTask.id) {
                    const atts = (studentAttsList || []).filter(a =>
                      (a.test_id || a.Test_id) === explicitPhrasesTask.id &&
                      ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase())
                    );
                    const { passed, failed } = sortPassedFirst(atts, explicitPhrasesTask);
                    return { task: explicitPhrasesTask, taskId: explicitPhrasesTask.id, attempts: passed, failedAttempts: failed };
                  }

                  if (comp === 'words' && explicitPhrasesTask && explicitWordsTask && explicitPhrasesTask.id !== explicitWordsTask.id) {
                    const atts = (studentAttsList || []).filter(a =>
                      (a.test_id || a.Test_id) === explicitWordsTask.id &&
                      ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase())
                    );
                    const { passed, failed } = sortPassedFirst(atts, explicitWordsTask);
                    return { task: explicitWordsTask, taskId: explicitWordsTask.id, attempts: passed, failedAttempts: failed };
                  }

                  // Unified or single task fallback:
                  const task = explicitWordsTask || mTasks[0];
                  const taskId = task?.id || '';
                  const atts = (studentAttsList || []).filter(a => {
                    if ((a.test_id || a.Test_id) !== taskId) return false;
                    const st = String(a.status || '').toLowerCase();
                    if (!['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st)) return false;
                    const sec = typeof getAttemptSection === 'function' ? getAttemptSection(a) : 'words';
                    return comp === 'phrases' ? sec === 'phrases' : sec !== 'phrases';
                  });
                  const { passed, failed } = sortPassedFirst(atts, task);
                  return { task, taskId, attempts: passed, failedAttempts: failed };
                };

                const useStackedWP = isVocab && !isLevel2Vocab && topicCodesToRender.some(tCode => {
                  const mTasks = taskAsmsInTheme.filter(a =>
                    String(a.payload?.topic_code || '').toUpperCase() === tCode.toUpperCase() ||
                    (a.shell_code && a.shell_code.includes(tCode))
                  );
                  return checkTopicHasPhrases(mTasks);
                });

                if (useStackedWP) {
                  dynamicAsmCols.push({
                    key: `theme_${tc}_wp_type`,
                    className: `col-asm col-comp-type col-subhdr-students-data super-hdr-divider`,
                    width: '32px',
                    minWidth: '28px',
                    headerTitle: 'Component Row: W = Words (top), P = Phrases (bottom)',
                    title: 'Component (W / P)',
                    label: 'W/P',
                    shortLabel: 'W/P',
                    microLabel: 'W/P',
                    sortable: false,
                    align: 'center',
                    render: () => `
                      <div style="display:flex;flex-direction:column;width:100%;height:100%;min-height:40px;">
                        <div style="flex:1;display:flex;align-items:center;justify-content:center;border-bottom:1px solid rgba(82,82,82,0.28);font-size:12px;font-weight:var(--fw-strong);color:var(--quad-c);line-height:1;">W</div>
                        <div style="flex:1;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:var(--fw-strong);color:var(--grade-star,#a855f7);line-height:1;">P</div>
                      </div>
                    `
                  });
                }

                const buildCompCellHtml = (row, matchingTasks, topCode, comp, rep, repIdx) => {
                  const isManualMode = Boolean(window._classManualScoreEditMode);
                  const { task, taskId, attempts, failedAttempts = [] } = getTopicAttemptsForComp(row.allAttempts, matchingTasks, comp);
                  const repsPassed = row[`theme_${tc}_topic_${topCode}_${comp}_reps`] || 0;
                  const passedOrWaivedCount = Math.max(attempts.length, repsPassed);
                  const att = attempts[repIdx] || (repIdx >= passedOrWaivedCount ? failedAttempts[repIdx - passedOrWaivedCount] : null);
                  const totalQ = Number(att?.total_questions || getAsmExpectedMax(task) || 10);
                  const rawScore = att ? Number(att.score ?? 0) : null;
                  const origPct = att != null
                    ? Math.round(Number(att.percentage ?? (totalQ > 0 ? (rawScore / totalQ) * 100 : 0)))
                    : (repIdx < repsPassed ? 70 : null);
                  const compLabel = comp === 'phrases' ? 'Phrases' : 'Words';
                  const inputColor = comp === 'phrases' ? 'var(--quad-d)' : 'var(--quad-c)';

                  if (isManualMode) {
                    const draftKey = `rep_${taskId}_${comp}_${repIdx}`;
                    const currentDraft = window._manualInputState?.drafts?.[row.id]?.[draftKey];
                    const displayVal = currentDraft?.pct != null ? currentDraft.pct : (origPct != null ? origPct : '');
                    return `<input type="number" min="0" max="100"
                                   class="input-matrix-rep-rate input-matrix-rep-rate-${row.id}-${tc.toLowerCase()}-${topCode.toLowerCase()}-${comp}-${repIdx}"
                                   data-student-id="${row.id}"
                                   data-theme-code="${tc}"
                                   data-topic-code="${topCode}"
                                   data-component="${comp}"
                                   data-rep-idx="${repIdx}"
                                   data-task-id="${taskId}"
                                   data-attempt-id="${att?.id || ''}"
                                   data-total-q="${totalQ}"
                                   data-original-pct="${origPct != null ? origPct : ''}"
                                   value="${displayVal}"
                                   placeholder="%"
                                   oninput="window.onMatrixRepRateChange('${row.id}', '${tc}', '${topCode}', '${comp}', ${repIdx}, '${taskId}', '${att?.id || ''}', ${totalQ}, this.value)"
                                   onkeydown="if(event.key==='Enter'){this.blur();}"
                                   onclick="event.stopPropagation();"
                                   style="width:100%;height:100%;background:transparent;border:none;outline:none;color:${inputColor};font-weight:var(--fw-strong);font-size:12px;text-align:center;border-radius:0;padding:0;">`;
                  }

                  const clickAttrs = `onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', '${comp}', '${taskId}');" ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"`;

                  if (att) {
                    const tPass = Number(task?.minimum_required_score) || 70;
                    const rateColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(origPct, { passThreshold: tPass }) : '#cccccc';
                    const gradeSym = String(att.grade || (typeof calculateGrade === 'function' ? calculateGrade(origPct, { passThreshold: tPass }) : 'C')).trim().toUpperCase();
                    const isStar = gradeSym === '★' || gradeSym === 'S';
                    return `<div class="asm-cell-rep-rate" style="display:flex;align-items:center;justify-content:center;cursor:pointer;width:100%;height:100%;" ${clickAttrs} title="Topic ${topCode} ${compLabel} #${rep}: ${rawScore}/${totalQ} (${origPct}% Grade ${gradeSym}) — Click to inspect, double-click to edit"><span style="font-size:${isStar ? '14px' : '12px'};font-weight:var(--fw-strong);color:${rateColor};line-height:1;">${isStar ? '★' : gradeSym}</span></div>`;
                  }

                  if (repIdx < repsPassed) {
                    return `<div class="asm-cell-rep-rate" style="display:flex;align-items:center;justify-content:center;cursor:pointer;width:100%;height:100%;" ${clickAttrs} title="Topic ${topCode} ${compLabel} #${rep}: Passed (Waived/Approved - 70% Grade C) — Double-click to edit"><span style="font-size:12px;font-weight:var(--fw-strong);color:var(--grade-c);line-height:1;">C</span></div>`;
                  }

                  const isPeerReached = studentsGridData.some(r => {
                    if (r._batchKey !== row._batchKey) return false;
                    const info = getTopicAttemptsForComp(r.allAttempts, matchingTasks, comp);
                    return info.attempts.length > repIdx || (r[`theme_${tc}_topic_${topCode}_${comp}_reps`] || 0) > repIdx;
                  });
                  if (isPeerReached) {
                    return `<div class="asm-cell-rep-rate" style="display:flex;align-items:center;justify-content:center;cursor:pointer;width:100%;height:100%;" ${clickAttrs} title="Topic ${topCode} ${compLabel} #${rep}: Not attempted yet (Class-Peer Baseline 0% Grade E) — Double-click to edit"><span style="font-size:12px;font-weight:var(--fw-strong);color:var(--grade-e);line-height:1;">E</span></div>`;
                  }

                  return `<div class="asm-cell-rep-rate" style="display:flex;align-items:center;justify-content:center;cursor:pointer;width:100%;height:100%;" ${clickAttrs} title="Topic ${topCode} ${compLabel} #${rep}: Not attempted yet — Double-click to edit"><span style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-3);">—</span></div>`;
                };

                topicCodesToRender.forEach((topCode, topIdx) => {
                  const matchingTasks = taskAsmsInTheme.filter(a =>
                    String(a.payload?.topic_code || '').toUpperCase() === topCode.toUpperCase() ||
                    (a.shell_code && a.shell_code.includes(topCode))
                  );
                  const phrasesTask = matchingTasks.find(a => a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || ''));
                  const hasPhrasesInTopic = checkTopicHasPhrases(matchingTasks);

                  if (useStackedWP && hasPhrasesInTopic) {
                    for (let rep = 1; rep <= compTargetReps; rep++) {
                      const repIdx = rep - 1;
                      const isEndCol = rep === compTargetReps;
                      dynamicAsmCols.push({
                        key: `theme_${tc}_topic_${topCode}_wp_att_${repIdx}`,
                        className: `col-asm col-task col-theme-topic-att col-theme-topic-att-${tc.toLowerCase()} col-rep-${rep} col-comp-stacked${isEndCol ? ' col-theme-topic-att-end' : ''}`,
                        headerTitle: `Topic ${topCode} — Attempt #${rep} (Top: Words, Bottom: Phrases)`,
                        title: `Attempt #${rep}`,
                        label: String(rep),
                        shortLabel: String(rep),
                        microLabel: String(rep),
                        sortable: false,
                        align: 'center',
                        render: (val, row) => `
                          <div style="display:flex;flex-direction:column;width:100%;height:100%;min-height:40px;">
                            <div style="flex:1;display:flex;align-items:center;justify-content:center;border-bottom:1px solid rgba(82,82,82,0.28);min-height:20px;">${buildCompCellHtml(row, matchingTasks, topCode, 'words', rep, repIdx)}</div>
                            <div style="flex:1;display:flex;align-items:center;justify-content:center;min-height:20px;">${buildCompCellHtml(row, matchingTasks, topCode, 'phrases', rep, repIdx)}</div>
                          </div>
                        `
                      });
                    }
                    return;
                  }

                  // Dynamic columns for Words: 1..{compTargetReps} (or W1..W{n} when topic has phrases in side-by-side mode)
                  for (let rep = 1; rep <= compTargetReps; rep++) {
                    const repIdx = rep - 1;
                    const isEndCol = !hasPhrasesInTopic && rep === compTargetReps;
                    const wColLbl = hasPhrasesInTopic ? `W${rep}` : String(rep);
                    dynamicAsmCols.push({
                      key: `theme_${tc}_topic_${topCode}_words_att_${repIdx}`,
                      className: `col-asm col-task col-theme-topic-att col-theme-topic-att-${tc.toLowerCase()} col-rep-${rep} col-comp-words${isEndCol ? ' col-theme-topic-att-end' : ''}`,
                      headerTitle: `Topic ${topCode} Words - Attempt #${rep} (Grade)`,
                      title: wColLbl,
                      label: wColLbl,
                      shortLabel: wColLbl,
                      microLabel: wColLbl,
                      sortable: true,
                      align: 'center',
                      render: (val, row) => {
                        const isManualMode = Boolean(window._classManualScoreEditMode);
                        const { task, taskId, attempts, failedAttempts = [] } = getTopicAttemptsForComp(row.allAttempts, matchingTasks, 'words');
                        const wordsRepsPassed = row[`theme_${tc}_topic_${topCode}_words_reps`] || 0;
                        const passedOrWaivedCount = Math.max(attempts.length, wordsRepsPassed);
                        const att = attempts[repIdx] || (repIdx >= passedOrWaivedCount ? failedAttempts[repIdx - passedOrWaivedCount] : null);
                        const totalQ = Number(att?.total_questions || getAsmExpectedMax(task) || 10);
                        const rawScore = att ? Number(att.score ?? 0) : null;
                        const origPct = att != null
                          ? Math.round(Number(att.percentage ?? (totalQ > 0 ? (rawScore / totalQ) * 100 : 0)))
                          : (repIdx < (row[`theme_${tc}_topic_${topCode}_words_reps`] || 0) ? 70 : null);

                        const draftKey = `rep_${taskId}_words_${repIdx}`;
                        const currentDraft = window._manualInputState?.drafts?.[row.id]?.[draftKey];
                        const displayPct = currentDraft?.pct != null ? currentDraft.pct : origPct;

                        if (isManualMode) {
                          const displayVal = displayPct != null ? displayPct : '';
                          return `
                            <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                              <input type="number" min="0" max="100"
                                     class="input-matrix-rep-rate input-matrix-rep-rate-${row.id}-${tc.toLowerCase()}-${topCode.toLowerCase()}-words-${repIdx}"
                                     data-student-id="${row.id}"
                                     data-theme-code="${tc}"
                                     data-topic-code="${topCode}"
                                     data-component="words"
                                     data-rep-idx="${repIdx}"
                                     data-task-id="${taskId}"
                                     data-attempt-id="${att?.id || ''}"
                                     data-total-q="${totalQ}"
                                     data-original-pct="${origPct != null ? origPct : ''}"
                                     value="${displayVal}"
                                     placeholder="%"
                                     oninput="window.onMatrixRepRateChange('${row.id}', '${tc}', '${topCode}', 'words', ${repIdx}, '${taskId}', '${att?.id || ''}', ${totalQ}, this.value)"
                                     onkeydown="if(event.key==='Enter'){this.blur();}"
                                     onclick="event.stopPropagation();"
                                     style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--quad-c); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                            </div>
                          `;
                        }

                        if (att) {
                          const pct = origPct;
                          const tPass = Number(task?.minimum_required_score) || 70;
                          const rateColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: tPass }) : '#cccccc';
                          const gradeSym = String(att.grade || (typeof calculateGrade === 'function' ? calculateGrade(pct, { passThreshold: tPass }) : 'C')).trim().toUpperCase();
                          const isStar = gradeSym === '★' || gradeSym === 'S';

                          return `
                            <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                                 onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'words', '${taskId}');"
                                 ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                                 title="Topic ${topCode} Words Attempt #${rep}: ${rawScore}/${totalQ} (${pct}% Grade ${gradeSym}) - Click to inspect all attempts, double-click to edit">
                              <span style="font-size:${isStar ? '14px' : '12px'}; font-weight:var(--fw-strong); color:${rateColor}; line-height:1;">
                                ${isStar ? '★' : gradeSym}
                              </span>
                            </div>
                          `;
                        }

                        // Waived / Manual pass fallback: render passing grade (C)
                        if (repIdx < wordsRepsPassed) {
                          const rateColor = 'var(--grade-c)';
                          return `
                            <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                                 onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'words', '${taskId}');"
                                 ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                                 title="Topic ${topCode} Words Repetition #${rep}: Passed (Waived/Approved - 70% Grade C) - Double-click to edit">
                              <span style="font-size:12px; font-weight:var(--fw-strong); color:${rateColor}; line-height:1;">
                                C
                              </span>
                            </div>
                          `;
                        }

                        const isPeerWordsReached = studentsGridData.some(r => {
                          if (r._batchKey !== row._batchKey) return false;
                          const info = getTopicAttemptsForComp(r.allAttempts, matchingTasks, 'words');
                          return info.attempts.length > repIdx || (r[`theme_${tc}_topic_${topCode}_words_reps`] || 0) > repIdx;
                        });
                        if (isPeerWordsReached) {
                          return `
                            <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                                 onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'words', '${taskId}');"
                                 ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                                 title="Topic ${topCode} Words Attempt #${rep}: Not attempted yet (Class-Peer Baseline 0% Grade E) - Double-click to edit">
                              <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-e); line-height:1;">E</span>
                            </div>
                          `;
                        }

                        return `
                          <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                               onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'words', '${taskId}');"
                               ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                               title="Topic ${topCode} Words Attempt #${rep}: Not attempted yet - Double-click to edit">
                            <span style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>
                          </div>
                        `;
                      }
                    });
                  }

                  // Dynamic columns for Phrases: P1..P{compTargetReps} (Rendered whenever topic contains phrases)
                  if (hasPhrasesInTopic) {
                    for (let rep = 1; rep <= compTargetReps; rep++) {
                      const repIdx = rep - 1;
                      const isEndCol = rep === compTargetReps;
                      dynamicAsmCols.push({
                        key: `theme_${tc}_topic_${topCode}_phrases_att_${repIdx}`,
                        className: `col-asm col-task col-theme-topic-att col-theme-topic-att-${tc.toLowerCase()} col-rep-${rep} col-comp-phrases${isEndCol ? ' col-theme-topic-att-end' : ''}`,
                        headerTitle: `Topic ${topCode} Phrases - Attempt ${rep} (Rate %)`,
                        title: `P${rep}`,
                        label: `P${rep}`,
                        shortLabel: `P${rep}`,
                        microLabel: `P${rep}`,
                        sortable: true,
                        align: 'center',
                        render: (val, row) => {
                          const isManualMode = Boolean(window._classManualScoreEditMode);
                          const { task, taskId, attempts, failedAttempts = [] } = getTopicAttemptsForComp(row.allAttempts, matchingTasks, 'phrases');
                          const phrasesRepsPassed = row[`theme_${tc}_topic_${topCode}_phrases_reps`] || 0;
                          const passedOrWaivedCount = Math.max(attempts.length, phrasesRepsPassed);
                          const att = attempts[repIdx] || (repIdx >= passedOrWaivedCount ? failedAttempts[repIdx - passedOrWaivedCount] : null);
                          const totalQ = Number(att?.total_questions || getAsmExpectedMax(task) || 10);
                          const rawScore = att ? Number(att.score ?? 0) : null;
                          const origPct = att != null
                            ? Math.round(Number(att.percentage ?? (totalQ > 0 ? (rawScore / totalQ) * 100 : 0)))
                            : (repIdx < (row[`theme_${tc}_topic_${topCode}_phrases_reps`] || 0) ? 70 : null);

                          const draftKey = `rep_${taskId}_phrases_${repIdx}`;
                          const currentDraft = window._manualInputState?.drafts?.[row.id]?.[draftKey];
                          const displayPct = currentDraft?.pct != null ? currentDraft.pct : origPct;

                          if (isManualMode) {
                            const displayVal = displayPct != null ? displayPct : '';
                            return `
                              <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                                <input type="number" min="0" max="100"
                                       class="input-matrix-rep-rate input-matrix-rep-rate-${row.id}-${tc.toLowerCase()}-${topCode.toLowerCase()}-phrases-${repIdx}"
                                       data-student-id="${row.id}"
                                       data-theme-code="${tc}"
                                       data-topic-code="${topCode}"
                                       data-component="phrases"
                                       data-rep-idx="${repIdx}"
                                       data-task-id="${taskId}"
                                       data-attempt-id="${att?.id || ''}"
                                       data-total-q="${totalQ}"
                                       data-original-pct="${origPct != null ? origPct : ''}"
                                       value="${displayVal}"
                                       placeholder="%"
                                       oninput="window.onMatrixRepRateChange('${row.id}', '${tc}', '${topCode}', 'phrases', ${repIdx}, '${taskId}', '${att?.id || ''}', ${totalQ}, this.value)"
                                       onkeydown="if(event.key==='Enter'){this.blur();}"
                                       onclick="event.stopPropagation();"
                                       style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--quad-d); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                              </div>
                            `;
                          }

                          if (att) {
                            const pct = origPct;
                            const tPass = Number(task?.minimum_required_score) || 70;
                            const rateColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: tPass }) : '#cccccc';
                            const gradeSym = String(att.grade || (typeof calculateGrade === 'function' ? calculateGrade(pct, { passThreshold: tPass }) : 'C')).trim().toUpperCase();
                            const isStar = gradeSym === '★' || gradeSym === 'S';

                            return `
                              <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                                   onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'phrases', '${taskId}');"
                                   ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                                   title="Topic ${topCode} Phrases Attempt #${rep}: ${rawScore}/${totalQ} (${pct}% Grade ${gradeSym}) - Click to inspect all attempts, double-click to edit">
                                <span style="font-size:${isStar ? '14px' : '12px'}; font-weight:var(--fw-strong); color:${rateColor}; line-height:1;">
                                  ${isStar ? '★' : gradeSym}
                                </span>
                              </div>
                            `;
                          }

                          // Waived / Manual pass fallback: render passing grade (C)
                          if (repIdx < phrasesRepsPassed) {
                            const rateColor = 'var(--grade-c)';
                            return `
                              <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                                   onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'phrases', '${taskId}');"
                                   ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                                   title="Topic ${topCode} Phrases Repetition #${rep}: Passed (Waived/Approved - 70% Grade C) - Double-click to edit">
                                <span style="font-size:12px; font-weight:var(--fw-strong); color:${rateColor}; line-height:1;">
                                  C
                                </span>
                              </div>
                            `;
                          }

                          const isPeerPhrasesReached = studentsGridData.some(r => {
                            if (r._batchKey !== row._batchKey) return false;
                            const info = getTopicAttemptsForComp(r.allAttempts, matchingTasks, 'phrases');
                            return info.attempts.length > repIdx || (r[`theme_${tc}_topic_${topCode}_phrases_reps`] || 0) > repIdx;
                          });
                          if (isPeerPhrasesReached) {
                            return `
                              <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                                   onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'phrases', '${taskId}');"
                                   ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                                   title="Topic ${topCode} Phrases Attempt #${rep}: Not attempted yet (Class-Peer Baseline 0% Grade E) - Double-click to edit">
                                <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-e); line-height:1;">E</span>
                              </div>
                            `;
                          }

                          return `
                            <div class="asm-cell-rep-rate" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                                 onclick="event.stopPropagation(); if(typeof window.showStudentTopicAttemptsModal==='function') window.showStudentTopicAttemptsModal('${row.id}', '${escapeHtml(String(row.displayName || '').replace(/'/g, "\\'"))}', '${tc}', '${topCode}', 'phrases', '${taskId}');"
                                 ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                                 title="Topic ${topCode} Phrases Attempt #${rep}: Not attempted yet - Double-click to edit">
                              <span style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>
                            </div>
                          `;
                        }
                      });
                    }
                  }
                });
              }

              const hasExamPhrases = isVocab && !isLevel2Vocab && (examAsms.some(e => e.payload?.is_unified || e.payload?.category === 'phrases' || /PHRASE/i.test(e.shell_code || e.title || '')) || checkThemeHasPhrases(taskAsmsInTheme));
              const wordsExam = examAsms.find(e => e.payload?.category === 'words' || /WORDS/i.test(e.shell_code || e.title || '')) ||
                                examAsms.find(e => e.payload?.is_unified || /EXAM/i.test(e.shell_code || '')) ||
                                examAsm;
              const phrasesExam = examAsms.find(e => e.payload?.category === 'phrases' || /PHRASE/i.test(e.shell_code || e.title || '')) ||
                                  examAsms.find(e => e.payload?.is_unified || /EXAM/i.test(e.shell_code || '')) ||
                                  examAsm;
              const isUnifiedExam = Boolean(wordsExam && phrasesExam && wordsExam.id === phrasesExam.id);
              const wordsTotalQ = (isVocab && !isLevel2Vocab) ? 160 : (isUnifiedExam ? 160 : (Number(wordsExam?.payload?.total_questions || wordsExam?.total_questions || 160) || 160));
              const phrasesTotalQ = (isVocab && !isLevel2Vocab) ? 40 : (isUnifiedExam ? 40 : (Number(phrasesExam?.payload?.total_questions || phrasesExam?.total_questions || 40) || 40));
              const themeWordsTotalQ = (isVocab && !isLevel2Vocab && ['A', 'B', 'C', 'D'].includes(tc))
                ? (tc === 'B' ? 320 : tc === 'C' ? 480 : tc === 'D' ? 640 : 160)
                : wordsTotalQ;
              const themePhrasesTotalQ = (isVocab && !isLevel2Vocab && ['A', 'B', 'C', 'D'].includes(tc))
                ? (tc === 'B' ? 80 : tc === 'C' ? 120 : tc === 'D' ? 160 : 40)
                : phrasesTotalQ;

              const rawExamPass = Number(
                wordsExam?.minimum_required_score ??
                wordsExam?.payload?.minimum_required_score ??
                examAsm?.minimum_required_score ??
                examAsm?.payload?.minimum_required_score ??
                60
              );
              const passPct = (!isNaN(rawExamPass) && rawExamPass > 0) ? (rawExamPass / 100) : 0.60;
              const themeTotalMaxQ = themeWordsTotalQ + themePhrasesTotalQ;

              if (hasExamPhrases) {
                // 1. WRD RATE (Words Exam Rate % - omitted when W-PTS already splits % | pts in Vocab 3rd Step)
                if (!isOverviewMode && !(isVocab && !isLevel2Vocab)) dynamicAsmCols.push({
                  key: `theme_${tc}_words_rate`,
                  className: `col-asm col-exam col-exam-wrd-rate col-test-theme-score col-test-theme-score-${tc.toLowerCase()}`,
                  width: '48px',
                  minWidth: '40px',
                  headerTitle: `Theme ${tc} Words Rate %`,
                  title: `Words Rate`,
                  label: 'WRD RATE',
                  shortLabel: 'WRD %',
                  microLabel: 'WRD %',
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const isManualMode = Boolean(window._classManualScoreEditMode);
                    const wRate = row[`theme_${tc}_words_rate`];
                    const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                    const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                    const maxTasks = row[`theme_${tc}_task_max`] || 0;

                    if (isManualMode && wordsExam) {
                      const draftKey = `exam_${wordsExam.id}_words`;
                      const currentDraft = window._manualInputState?.drafts?.[row.id]?.[draftKey];
                      const displayScore = currentDraft?.score != null ? currentDraft.score : (wRate != null && wRate >= 0 ? wRate : '');
                      return `
                        <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                          <input type="number" min="0" max="100" class="input-matrix-words-rate input-matrix-words-rate-${row.id}-${tc.toLowerCase()}"
                                 data-student-id="${row.id}"
                                 data-test-id="${wordsExam.id}"
                                 data-section="words"
                                 data-total-q="${themeWordsTotalQ}"
                                 data-original-score="${wRate != null && wRate >= 0 ? wRate : ''}"
                                 value="${displayScore}"
                                 placeholder="%"
                                 oninput="window.onMatrixSectionExamChange('${row.id}', '${wordsExam.id}', 'words', ${themeWordsTotalQ}, this.value, false, ${themePhrasesTotalQ}, '${tc}')"
                                 onkeydown="if(event.key==='Enter'){this.blur();}"
                                 onclick="event.stopPropagation();"
                                 style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--grade-b, #6ce615); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                        </div>
                      `;
                    }

                    if (!isTaskCompleted && row[`theme_${tc}_baseline_zero`]) {
                      return `
                        <div style="display:flex; align-items:center; justify-content:center;" title="Tasks Incomplete (${earnedTasks}/${maxTasks}). Class-Peer Baseline 0% until completed.">
                          <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-e, #ef4444); font-variant-numeric:tabular-nums;">0%</span>
                        </div>
                      `;
                    }
                    if (wRate != null && wRate >= 0) {
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(wRate) : '#cccccc';
                      return `
                        <span class="asm-score asm-score-test test-score-theme-wrd-rate"
                              style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;"
                              title="Theme ${tc} Words Rate: ${wRate}%">
                          ${wRate}%
                        </span>
                      `;
                    }
                    if (!isTaskCompleted) {
                      return `
                        <div style="display:flex; align-items:center; justify-content:center;" title="Tasks Incomplete (${earnedTasks}/${maxTasks}). Complete all tasks to unlock exam.">
                          <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">—</span>
                        </div>
                      `;
                    }
                    return `<span style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>`;
                  }
                });

                // 2. WRD PTS (Words Points -> Percentage | Point in Vocab 3rd Step)
                const isVocab3rdStep = isVocab && !isLevel2Vocab;
                dynamicAsmCols.push({
                  key: `theme_${tc}_words_pts`,
                  className: `col-asm col-exam col-exam-wrd-pts col-test-theme-total col-test-theme-total-${tc.toLowerCase()}`,
                  width: isVocab3rdStep ? '56px' : '46px',
                  minWidth: isVocab3rdStep ? '52px' : '40px',
                  headerTitle: isVocab3rdStep ? `Theme ${tc} Words (% | Points)` : `Theme ${tc} Words Points`,
                  title: isVocab3rdStep ? `Words (% | Points)` : `Words Points`,
                  label: 'WRD PTS',
                  shortLabel: 'W-PTS',
                  microLabel: 'W-PTS',
                  subSubLabel: isVocab3rdStep
                    ? fmtMinMaxSubSub(`${Math.round(passPct * 100)}%`, themeWordsTotalQ)
                    : fmtMinMaxSubSub(Math.round(themeWordsTotalQ * passPct), themeWordsTotalQ),
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const isManualMode = Boolean(window._classManualScoreEditMode);
                    const wPts = row[`theme_${tc}_words_pts`];
                    const wRate = row[`theme_${tc}_words_rate`] || 0;

                    if (isManualMode && wordsExam) {
                      const draftKey = `exam_${wordsExam.id}_words`;
                      const currentDraft = window._manualInputState?.drafts?.[row.id]?.[draftKey];
                      const cleanPts = wPts != null && wPts >= 0 ? Math.round(Number(wPts)) : '';
                      const displayPts = currentDraft?.pts != null ? Math.round(Number(currentDraft.pts)) : cleanPts;
                      const livePct = displayPts !== '' && themeWordsTotalQ > 0 ? Math.min(100, Math.round((Number(displayPts) / themeWordsTotalQ) * 100)) : Math.round(Number(wRate) || 0);
                      const livePctColor = displayPts !== '' && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(livePct) : '#64748b';
                      if (isVocab && !isLevel2Vocab) {
                        return `
                          <div style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;width:100%;height:100%;font-variant-numeric:tabular-nums;">
                            <input type="number" min="0" max="100" step="1" class="edit-pct-words-${row.id}-${tc.toLowerCase()}"
                                   value="${displayPts !== '' ? livePct : ''}"
                                   placeholder="%"
                                   oninput="const ptsEl=this.nextElementSibling;if(ptsEl){const p=Math.max(0,Math.min(100,Number(this.value)||0));const calcPts=this.value!==''?Math.round((p/100)*${themeWordsTotalQ}):'';ptsEl.value=calcPts;window.onMatrixSectionExamChange('${row.id}', '${wordsExam.id}', 'words', ${themeWordsTotalQ}, String(calcPts), true, ${themePhrasesTotalQ}, '${tc}');}"
                                   onkeydown="if(event.key==='Enter'){this.blur();}"
                                   onclick="event.stopPropagation();"
                                   style="width:100%; height:100%; background:transparent; border:none; border-right:1px solid var(--split-divider-color, rgba(15,23,42,0.16)); outline:none; color:${livePctColor}; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                            <input type="number" min="0" max="${themeWordsTotalQ}" class="input-matrix-words-pts input-matrix-words-pts-${row.id}-${tc.toLowerCase()}"
                                   data-student-id="${row.id}"
                                   data-test-id="${wordsExam.id}"
                                   data-section="words"
                                   data-total-q="${themeWordsTotalQ}"
                                   data-original-pts="${cleanPts}"
                                   value="${displayPts}"
                                   placeholder="${themeWordsTotalQ}"
                                   oninput="const pEl=this.previousElementSibling;if(pEl){const v=Number(this.value);pEl.value=this.value!==''&&!isNaN(v)?Math.min(100,Math.round((v/${themeWordsTotalQ})*100)):'';}window.onMatrixSectionExamChange('${row.id}', '${wordsExam.id}', 'words', ${themeWordsTotalQ}, this.value, true, ${themePhrasesTotalQ}, '${tc}')"
                                   onkeydown="if(event.key==='Enter'){this.blur();}"
                                   onclick="event.stopPropagation();"
                                   style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                          </div>
                        `;
                      }
                      return `
                        <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                          <input type="number" min="0" max="${themeWordsTotalQ}" class="input-matrix-words-pts input-matrix-words-pts-${row.id}-${tc.toLowerCase()}"
                                 data-student-id="${row.id}"
                                 data-test-id="${wordsExam.id}"
                                 data-section="words"
                                 data-total-q="${themeWordsTotalQ}"
                                 data-original-pts="${cleanPts}"
                                 value="${displayPts}"
                                 placeholder="${themeWordsTotalQ}"
                                 oninput="window.onMatrixSectionExamChange('${row.id}', '${wordsExam.id}', 'words', ${themeWordsTotalQ}, this.value, true, ${themePhrasesTotalQ}, '${tc}')"
                                 onkeydown="if(event.key==='Enter'){this.blur();}"
                                 onclick="event.stopPropagation();"
                                 style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                        </div>
                      `;
                    }

                    if (wPts != null && wPts >= 0) {
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(wRate) : '#cccccc';
                      if (isVocab && !isLevel2Vocab) {
                        const cleanWRate = Math.round(Number(wRate) || 0);
                        return `
                          <div class="asm-score asm-score-test test-score-theme-wrd-pts"
                               style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;width:100%;height:100%;font-variant-numeric:tabular-nums;"
                               title="Theme ${tc} Words: ${cleanWRate}% (${wPts} / ${themeWordsTotalQ} pts)">
                            <span style="display:flex;align-items:center;justify-content:center;border-right:1px solid var(--split-divider-color, rgba(15,23,42,0.16));padding:0 2px;color:${color};font-weight:var(--fw-strong);font-size:12px;">${cleanWRate}%</span>
                            <span style="display:flex;align-items:center;justify-content:center;padding:0 2px;color:${color};font-weight:var(--fw-strong);font-size:12px;">${wPts}</span>
                          </div>
                        `;
                      }
                      return `
                        <span class="asm-score asm-score-test test-score-theme-wrd-pts"
                              style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;"
                              title="Theme ${tc} Words Points: ${wPts}">
                          ${wPts}
                        </span>
                      `;
                    }
                    return `<span style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>`;
                  }
                });

                // 3. PHR RATE (Phrase Exam Rate % - omitted when P-PTS already splits % | pts in Vocab 3rd Step)
                if (!isOverviewMode && !(isVocab && !isLevel2Vocab)) dynamicAsmCols.push({
                  key: `theme_${tc}_phrases_rate`,
                  className: `col-asm col-exam col-exam-phr-rate col-test-theme-score col-test-theme-score-${tc.toLowerCase()}`,
                  width: '48px',
                  minWidth: '40px',
                  headerTitle: `Theme ${tc} Phrase Rate %`,
                  title: `Phrase Rate`,
                  label: 'PHR RATE',
                  shortLabel: 'PHR %',
                  microLabel: 'PHR %',
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const isManualMode = Boolean(window._classManualScoreEditMode);
                    const pRate = row[`theme_${tc}_phrases_rate`];
                    const wRate = row[`theme_${tc}_words_rate`];

                    if (isManualMode && phrasesExam) {
                      const draftKey = `exam_${phrasesExam.id}_phrases`;
                      const currentDraft = window._manualInputState?.drafts?.[row.id]?.[draftKey];
                      const displayScore = currentDraft?.score != null ? currentDraft.score : (pRate != null && pRate >= 0 ? pRate : '');
                      return `
                        <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                          <input type="number" min="0" max="100" class="input-matrix-phrases-rate input-matrix-phrases-rate-${row.id}-${tc.toLowerCase()}"
                                 data-student-id="${row.id}"
                                 data-test-id="${phrasesExam.id}"
                                 data-section="phrases"
                                 data-total-q="${themePhrasesTotalQ}"
                                 data-original-score="${pRate != null && pRate >= 0 ? pRate : ''}"
                                 value="${displayScore}"
                                 placeholder="%"
                                 oninput="window.onMatrixSectionExamChange('${row.id}', '${phrasesExam.id}', 'phrases', ${themePhrasesTotalQ}, this.value, false, ${themeWordsTotalQ}, '${tc}')"
                                 onkeydown="if(event.key==='Enter'){this.blur();}"
                                 onclick="event.stopPropagation();"
                                 style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--grade-d, #f47c2d); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                        </div>
                      `;
                    }

                    if (pRate != null && pRate >= 0) {
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pRate) : '#cccccc';
                      return `
                        <span class="asm-score asm-score-test test-score-theme-phr-rate"
                              style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;"
                              title="Theme ${tc} Phrase Rate: ${pRate}%">
                          ${pRate}%
                        </span>
                      `;
                    }
                    const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                    const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                    const maxTasks = row[`theme_${tc}_task_max`] || 0;
                    if (!isTaskCompleted && row[`theme_${tc}_baseline_zero`]) {
                      return `
                        <div style="display:flex; align-items:center; justify-content:center;" title="Tasks Incomplete (${earnedTasks}/${maxTasks}). Class-Peer Baseline 0% until completed.">
                          <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-e, #ef4444); font-variant-numeric:tabular-nums;">0%</span>
                        </div>
                      `;
                    }
                    if (wRate != null && wRate >= 0) {
                      return `<span class="badge-rem-tag" style="display:inline-block; font-size:12px; font-weight:var(--fw-strong); color:var(--grade-e);" title="Phrases not completed or cut-off (Needs Remedial)">R</span>`;
                    }
                    return `<span style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>`;
                  }
                });

                // 4. PHR PTS (Phrase Points -> Percentage | Point in Vocab 3rd Step)
                dynamicAsmCols.push({
                  key: `theme_${tc}_phrases_pts`,
                  className: `col-asm col-exam col-exam-phr-pts col-test-theme-total col-test-theme-total-${tc.toLowerCase()}`,
                  width: (isVocab && !isLevel2Vocab) ? '54px' : '46px',
                  minWidth: (isVocab && !isLevel2Vocab) ? '50px' : '40px',
                  headerTitle: (isVocab && !isLevel2Vocab) ? `Theme ${tc} Phrases (% | Points)` : `Theme ${tc} Phrase Points`,
                  title: (isVocab && !isLevel2Vocab) ? `Phrases (% | Points)` : `Phrase Points`,
                  label: 'PHR PTS',
                  shortLabel: 'P-PTS',
                  microLabel: 'P-PTS',
                  subSubLabel: (isVocab && !isLevel2Vocab)
                    ? fmtMinMaxSubSub(`${Math.round(passPct * 100)}%`, themePhrasesTotalQ)
                    : fmtMinMaxSubSub(Math.round(themePhrasesTotalQ * passPct), themePhrasesTotalQ),
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const isManualMode = Boolean(window._classManualScoreEditMode);
                    const pPts = row[`theme_${tc}_phrases_pts`];
                    const pRate = row[`theme_${tc}_phrases_rate`] || 0;

                    if (isManualMode && phrasesExam) {
                      const draftKey = `exam_${phrasesExam.id}_phrases`;
                      const currentDraft = window._manualInputState?.drafts?.[row.id]?.[draftKey];
                      const cleanPts = pPts != null && pPts >= 0 ? Math.round(Number(pPts)) : '';
                      const displayPts = currentDraft?.pts != null ? Math.round(Number(currentDraft.pts)) : cleanPts;
                      const livePct = displayPts !== '' && themePhrasesTotalQ > 0 ? Math.min(100, Math.round((Number(displayPts) / themePhrasesTotalQ) * 100)) : Math.round(Number(pRate) || 0);
                      const livePctColor = displayPts !== '' && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(livePct) : '#64748b';
                      if (isVocab && !isLevel2Vocab) {
                        return `
                          <div style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;width:100%;height:100%;font-variant-numeric:tabular-nums;">
                            <input type="number" min="0" max="100" step="1" class="edit-pct-phrases-${row.id}-${tc.toLowerCase()}"
                                   value="${displayPts !== '' ? livePct : ''}"
                                   placeholder="%"
                                   oninput="const ptsEl=this.nextElementSibling;if(ptsEl){const p=Math.max(0,Math.min(100,Number(this.value)||0));const calcPts=this.value!==''?Math.round((p/100)*${themePhrasesTotalQ}):'';ptsEl.value=calcPts;window.onMatrixSectionExamChange('${row.id}', '${phrasesExam.id}', 'phrases', ${themePhrasesTotalQ}, String(calcPts), true, ${themeWordsTotalQ}, '${tc}');}"
                                   onkeydown="if(event.key==='Enter'){this.blur();}"
                                   onclick="event.stopPropagation();"
                                   style="width:100%; height:100%; background:transparent; border:none; border-right:1px solid var(--split-divider-color, rgba(15,23,42,0.16)); outline:none; color:${livePctColor}; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                            <input type="number" min="0" max="${themePhrasesTotalQ}" class="input-matrix-phrases-pts input-matrix-phrases-pts-${row.id}-${tc.toLowerCase()}"
                                   data-student-id="${row.id}"
                                   data-test-id="${phrasesExam.id}"
                                   data-section="phrases"
                                   data-total-q="${themePhrasesTotalQ}"
                                   data-original-pts="${cleanPts}"
                                   value="${displayPts}"
                                   placeholder="${themePhrasesTotalQ}"
                                   oninput="const pEl=this.previousElementSibling;if(pEl){const v=Number(this.value);pEl.value=this.value!==''&&!isNaN(v)?Math.min(100,Math.round((v/${themePhrasesTotalQ})*100)):'';}window.onMatrixSectionExamChange('${row.id}', '${phrasesExam.id}', 'phrases', ${themePhrasesTotalQ}, this.value, true, ${themeWordsTotalQ}, '${tc}')"
                                   onkeydown="if(event.key==='Enter'){this.blur();}"
                                   onclick="event.stopPropagation();"
                                   style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                          </div>
                        `;
                      }
                      return `
                        <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                          <input type="number" min="0" max="${themePhrasesTotalQ}" class="input-matrix-phrases-pts input-matrix-phrases-pts-${row.id}-${tc.toLowerCase()}"
                                 data-student-id="${row.id}"
                                 data-test-id="${phrasesExam.id}"
                                 data-section="phrases"
                                 data-total-q="${themePhrasesTotalQ}"
                                 data-original-pts="${cleanPts}"
                                 value="${displayPts}"
                                 placeholder="${themePhrasesTotalQ}"
                                 oninput="window.onMatrixSectionExamChange('${row.id}', '${phrasesExam.id}', 'phrases', ${themePhrasesTotalQ}, this.value, true, ${themeWordsTotalQ}, '${tc}')"
                                 onkeydown="if(event.key==='Enter'){this.blur();}"
                                 onclick="event.stopPropagation();"
                                 style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                        </div>
                      `;
                    }

                    if (pPts != null && pPts >= 0) {
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pRate) : '#cccccc';
                      if (isVocab && !isLevel2Vocab) {
                        const cleanPRate = Math.round(Number(pRate) || 0);
                        return `
                          <div class="asm-score asm-score-test test-score-theme-phr-pts"
                               style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;width:100%;height:100%;font-variant-numeric:tabular-nums;"
                               title="Theme ${tc} Phrases: ${cleanPRate}% (${pPts} / ${themePhrasesTotalQ} pts)">
                            <span style="display:flex;align-items:center;justify-content:center;border-right:1px solid var(--split-divider-color, rgba(15,23,42,0.16));padding:0 2px;color:${color};font-weight:var(--fw-strong);font-size:12px;">${cleanPRate}%</span>
                            <span style="display:flex;align-items:center;justify-content:center;padding:0 2px;color:${color};font-weight:var(--fw-strong);font-size:12px;">${pPts}</span>
                          </div>
                        `;
                      }
                      return `
                        <span class="asm-score asm-score-test test-score-theme-phr-pts"
                              style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;"
                              title="Theme ${tc} Phrase Points: ${pPts}">
                          ${pPts}
                        </span>
                      `;
                    }
                    return `<span style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>`;
                  }
                });

                // 5. EXP-1..EXP-4 (Exam Points -> Percentage | Point in Vocab 3rd Step)
                const expNum = tc === 'A' ? 1 : (tc === 'B' ? 2 : (tc === 'C' ? 3 : (tc === 'D' ? 4 : (sortedActiveThemes.indexOf(tc) + 1 || 1))));
                const classShortPrefix = String(currentClass?.code || '').toUpperCase().replace(/^(?:CAMP|CMP)-/, '') || 'EXAM';
                dynamicAsmCols.push({
                  key: `theme_${tc}_total_pts`,
                  className: `col-asm col-exam col-exam-pts col-test-theme-total col-test-theme-total-${tc.toLowerCase()}`,
                  width: (isVocab && !isLevel2Vocab) ? '58px' : '50px',
                  minWidth: (isVocab && !isLevel2Vocab) ? '54px' : '44px',
                  headerTitle: (isVocab && !isLevel2Vocab) ? `${classShortPrefix} EXP-${expNum} (% | Exam Points)` : `${classShortPrefix} EXP-${expNum} (Exam Points)`,
                  title: (isVocab && !isLevel2Vocab) ? `${classShortPrefix} EXP-${expNum} (% | Points)` : `${classShortPrefix} EXP-${expNum} (Exam Points)`,
                  label: `EX-${expNum}`,
                  shortLabel: `EX-${expNum}`,
                  microLabel: `EX-${expNum}`,
                  subSubLabel: (isVocab && !isLevel2Vocab)
                    ? fmtMinMaxSubSub(`${Math.round(passPct * 100)}%`, themeTotalMaxQ)
                    : fmtMinMaxSubSub(Math.round(themeTotalMaxQ * passPct), themeTotalMaxQ),
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const ptsVal = row[`theme_${tc}_total_pts`];
                    const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                    if (hasExamAttempt && ptsVal != null && ptsVal >= 0) {
                      const cleanTotal = Math.round(Number(ptsVal || 0));
                      const themePct = row[`theme_${tc}_score`] != null && row[`theme_${tc}_score`] >= 0 ? row[`theme_${tc}_score`] : 0;
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(themePct) : '#cccccc';
                      if (isVocab && !isLevel2Vocab) {
                        const cleanThemePct = Math.round(Number(themePct) || 0);
                        return `
                          <div class="asm-score asm-score-test test-score-theme-total test-score-theme-total-${row.id}-${tc.toLowerCase()}"
                               style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;width:100%;height:100%;font-variant-numeric:tabular-nums;"
                               title="${classShortPrefix} EXP-${expNum}: ${cleanThemePct}% (${cleanTotal} / ${themeTotalMaxQ} pts)">
                            <span class="exp-pct-cell-${row.id}-${tc.toLowerCase()}" style="display:flex;align-items:center;justify-content:center;border-right:1px solid var(--split-divider-color, rgba(15,23,42,0.16));padding:0 2px;color:${color};font-weight:var(--fw-strong);font-size:12px;">${cleanThemePct}%</span>
                            <span class="exp-pts-cell-${row.id}-${tc.toLowerCase()}" style="display:flex;align-items:center;justify-content:center;padding:0 2px;color:${color};font-weight:var(--fw-strong);font-size:12px;">${cleanTotal}</span>
                          </div>
                        `;
                      }
                      return `
                        <span class="asm-score asm-score-test test-score-theme-total test-score-theme-total-${row.id}-${tc.toLowerCase()}"
                              style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;"
                              title="${classShortPrefix} EXP-${expNum}: ${cleanTotal} / ${themeTotalMaxQ} pts">
                          ${cleanTotal}
                        </span>
                      `;
                    }
                    return `<span class="asm-score asm-score-test test-score-theme-total test-score-theme-total-${row.id}-${tc.toLowerCase()}" style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>`;
                  }
                });

                // 5b. RATE (Theme Combined Exam Percentage % - omitted in Vocab 3rd Step and Storytelling)
                if (!(isVocab && !isLevel2Vocab) && !isStorytellingClass) {
                dynamicAsmCols.push({
                  key: `theme_${tc}_score`,
                  className: `col-asm col-exam col-exam-score col-test-theme-score col-test-theme-score-${tc.toLowerCase()}`,
                  width: '48px',
                  minWidth: '42px',
                  headerTitle: `Theme ${tc} Exam Rate %`,
                  title: `Theme ${tc} Rate %`,
                  label: 'SCR',
                  shortLabel: 'SCR',
                  microLabel: 'SCR',
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const scoreVal = row[`theme_${tc}_score`];
                    const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                    if (hasExamAttempt && scoreVal != null && scoreVal >= 0) {
                      const pctVal = Math.round(Number(scoreVal));
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pctVal) : '#cccccc';
                      return `
                        <span class="asm-score asm-score-test test-score-theme-rate"
                              style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;"
                              title="Theme ${tc} Exam Rate: ${pctVal}%">
                          ${pctVal}%
                        </span>
                      `;
                    }
                    return `<span class="asm-score asm-score-test" style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>`;
                  }
                });
                }

                // 6. STATUS (Merged GRADE | PASS Column)
                dynamicAsmCols.push({
                  key: `theme_${tc}_grade`,
                  className: `col-asm col-exam col-exam-grade col-exam-status col-test-theme-grade col-test-theme-grade-${tc.toLowerCase()} col-test-theme-status col-test-theme-status-${tc.toLowerCase()} super-hdr-divider`,
                  width: '62px',
                  minWidth: '58px',
                  headerTitle: `Theme ${tc} Status (Grade | Pass)`,
                  title: `Theme ${tc} Status (Grade | Pass)`,
                  label: 'STATUS',
                  shortLabel: 'STATUS',
                  microLabel: 'STS',
                  subSubLabel: fmtMinMaxSubSub('GRD', 'PASS'),
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const scoreVal = row[`theme_${tc}_score`];
                    const pRate = row[`theme_${tc}_phrases_rate`];
                    const wRate = row[`theme_${tc}_words_rate`];
                    const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);

                    let gradeHtml = `<span class="grid-grade-val grid-grade-val-${row.id}-${tc.toLowerCase()}" style="font-size:12px; font-weight:var(--fw-strong); color:#64748b;">—</span>`;
                    if (hasExamAttempt && scoreVal != null && scoreVal >= 0) {
                      const themeGrade = typeof calculateGrade === 'function' ? calculateGrade(scoreVal) : 'C';
                      const cleanGrade = String(themeGrade || '').trim().toUpperCase();
                      const gradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(scoreVal) : '#94a3b8';
                      const isGradeS = cleanGrade === '★' || cleanGrade === 'S';
                      gradeHtml = isGradeS
                        ? `<span class="grid-grade-val grid-grade-star" style="color:var(--grade-a); font-size:14px; font-weight:var(--fw-title); line-height:1;" title="Theme ${tc} Grade ★ (100% Excellent)">★</span>`
                        : `<span class="grid-grade-val" style="color:${gradeColor}; font-weight:var(--fw-strong); font-size:12px; line-height:1;" title="Theme ${tc} Grade ${cleanGrade}">${cleanGrade}</span>`;
                    }

                    const examTestIds = new Set(examAsms.map(e => e.id));
                    const studentAtts = (row.allAttempts || []).filter(a => examTestIds.has(a.test_id || a.Test_id));
                    const bestAtts = examAsms.map(e => row.asmScores?.[e.id]).filter(Boolean);
                    const themeAtts = studentAtts.length > 0 ? studentAtts : bestAtts;
                    const isForgiven = themeAtts.length > 0 && themeAtts.some(att => Boolean(att?.is_forgiven || att?.grade === 'F'));
                    const isRem = hasExamAttempt && ((themeAtts.length > 0 && themeAtts.some(att => Boolean(att?.is_remedial_unlocked || att?.is_remedial || att?.grade === 'R'))) || (wRate != null && (wRate < 60 || pRate == null || pRate < 60)) || (pRate != null && (wRate == null || wRate < 60)));
                    const isPassed = ((scoreVal != null && scoreVal >= 60 && wRate != null && wRate >= 60 && pRate != null && pRate >= 60) || isForgiven);

                    let passHtml = `<span style="color:#64748b; font-size:12px;" title="Exam Not Attempted">—</span>`;
                    if (isRem && !isPassed) {
                      passHtml = `<span class="status-badge-rem" style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;" title="Needs Remedial (Words or Phrases incomplete / below 60%)">R</span>`;
                    } else if (isForgiven) {
                      passHtml = `<span class="status-badge-forgive" style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;" title="Forgiven Waiver Granted (Grade F - Passed)">F</span>`;
                    } else if (hasExamAttempt && isPassed) {
                      passHtml = `<span style="color:var(--grade-a); display:inline-flex; align-items:center;" title="Passed (${scoreVal}%)">${getSvgIcon('check-circle', 14)}</span>`;
                    } else if (hasExamAttempt && !isPassed) {
                      passHtml = `<span style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;" title="Failed (${scoreVal}%) — Remedial Required">R</span>`;
                    }

                    return `
                      <div style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;width:100%;height:100%;">
                        <span style="display:flex;align-items:center;justify-content:center;border-right:1px solid var(--split-divider-color, rgba(15,23,42,0.16));padding:0 2px;">${gradeHtml}</span>
                        <span style="display:flex;align-items:center;justify-content:center;padding:0 2px;">${passHtml}</span>
                      </div>
                    `;
                  }
                });
              } else {
              // 2. Theme Exam RATE Column (omitted in Vocab and Storytelling)
              if (!isVocab && !isStorytellingClass) {
              dynamicAsmCols.push({
                key: `theme_${tc}_score`,
                className: `col-asm col-exam col-exam-score col-test-theme-score col-test-theme-score-${tc.toLowerCase()}`,
                width: '45px',
                minWidth: '36px',
                headerTitle: `Theme ${tc} Exam Rate %`,
                title: `Theme ${tc} Exam Rate %`,
                label: 'SCR',
                shortLabel: 'SCR',
                microLabel: 'SCR',
                sortable: true,
                align: 'center',
                render: (val, row) => {
                  const isManualMode = Boolean(window._classManualScoreEditMode);
                  const scoreVal = row[`theme_${tc}_score`];
                  const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                  const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                  const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                  const maxTasks = row[`theme_${tc}_task_max`] || 0;

                  // Manual Mode ON: render inline Excel-style input
                  if (isManualMode && examAsm) {
                    const currentDraft = window._manualInputState?.drafts?.[row.id]?.[examAsm.id];
                    const displayScore = currentDraft?.score != null ? currentDraft.score : (scoreVal != null && scoreVal >= 0 ? scoreVal : '');
                    return `
                      <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                        <input type="number" min="0" max="100" class="input-matrix-exam-score input-matrix-exam-score-${row.id}-${examAsm.id}"
                               data-student-id="${row.id}"
                               data-test-id="${examAsm.id}"
                               data-total-q="${totalQ}"
                               data-original-score="${scoreVal != null && scoreVal >= 0 ? scoreVal : ''}"
                               value="${displayScore}"
                               placeholder="%"
                               oninput="window.onMatrixExamScoreChange('${row.id}', '${examAsm.id}', ${totalQ}, this.value)"
                               onkeydown="if(event.key==='Enter'){this.blur();}"
                               onclick="event.stopPropagation();"
                               style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                      </div>
                    `;
                  }

                  // 3-State Gated Display:
                  if (hasExamAttempt && scoreVal !== undefined && scoreVal !== null && scoreVal >= 0) {
                    const studentExamAtts = examAsm ? (row.allAttempts || []).filter(a => (a.test_id || a.Test_id) === examAsm.id) : [];
                    const examAtt = studentExamAtts.find(a => a.is_forgiven || a.is_remedial_unlocked || a.is_remedial) || (examAsm ? row.asmScores?.[examAsm.id] : null);
                    const isForgiven = Boolean(examAtt?.is_forgiven);
                    const isRem = Boolean(examAtt?.is_remedial_unlocked || examAtt?.is_remedial);

                    let cellColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(scoreVal) : '#94a3b8';
                    if (isForgiven && scoreVal === 0) {
                      cellColor = 'var(--grade-e)';
                    } else if (isRem) {
                      cellColor = 'var(--grade-c)';
                    }

                    return `
                      <span class="asm-score asm-score-test test-score-theme-pct"
                            style="color:${cellColor}; font-weight:var(--fw-body); font-size:12px; font-variant-numeric:tabular-nums;"
                            title="Theme ${tc} Exam Rate: ${scoreVal}%">
                        ${scoreVal}%
                      </span>
                    `;
                  }

                  if (!isTaskCompleted) {
                    return `
                      <div style="display:flex; align-items:center; justify-content:center;" title="Tasks Incomplete (${earnedTasks}/${maxTasks}). Complete all tasks to unlock exam.">
                        <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">—</span>
                      </div>
                    `;
                  }

                  return `
                    <div style="display:flex; align-items:center; justify-content:center;" title="Exam Ready & Unlocked (${earnedTasks}/${maxTasks} Tasks Done). Waiting for student attempt.">
                      <span style="color:var(--primary-tactical); display:inline-flex; align-items:center;">${getSvgIcon('lock', 12)}</span>
                    </div>
                  `;
                }
              });
              }

              // 2b. Storytelling Exam 4 Rubric Criteria Columns (FLU, GRM, VOC, PRN) in Theme Detail Mode
              if (isStorytellingClass && !isOverviewMode && examAsms.length > 0) {
                const examObj = examAsms[0];
                const examCritList = [
                  { key: 'fluency_coherence', short: 'F&C', full: 'Fluency & Coherence (25%)' },
                  { key: 'grammar', short: 'GRM', full: 'Grammar (25%)' },
                  { key: 'vocabulary', short: 'VCB', full: 'Vocabulary (25%)' },
                  { key: 'pronunciation', short: 'PRN', full: 'Pronunciation (25%)' }
                ];
                examCritList.forEach(cr => {
                  dynamicAsmCols.push({
                    key: `theme_${tc}_exam_crit_${cr.key}`,
                    className: `col-asm col-exam col-story-crit col-test-theme-total-${tc.toLowerCase()}`,
                    width: '44px',
                    minWidth: '42px',
                    headerTitle: `EXAM ${tc} · ${cr.full} (0–100%)`,
                    title: `${cr.full} (0–100%)`,
                    label: cr.short,
                    shortLabel: cr.short,
                    microLabel: cr.short,
                    subSubLabel: fmtMinMaxSubSub(40, 100),
                    sortable: true,
                    align: 'center',
                    render: (val, row) => {
                      const att = row.asmScores?.[examObj.id];
                      if (!att || (att.score == null && att.percentage == null)) {
                        if (row[`theme_${tc}_baseline_zero`] || batchReachedTaskIdsMap.get(row._batchKey)?.has(examObj.id)) {
                          return `<span style="color:var(--grade-e, #ef4444); font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;" title="EXAM ${tc} ${cr.full}: Not submitted yet (Class-Peer Baseline 0)">0</span>`;
                        }
                        return `<span style="color:#64748b; font-size:12px;">—</span>`;
                      }
                      const pillarsObj = att.pillars || att.payload?.pillars || att.monologue_holistic?.pillars || {};
                      const rubricObj = att.payload?.rubric || {};
                      const pEntry = pillarsObj[cr.key]
                        || (cr.key === 'fluency_coherence' ? (pillarsObj.comprehension || pillarsObj.fluency) : null)
                        || (cr.key === 'pronunciation' ? (pillarsObj.fluency_pronunciation || pillarsObj.fluency) : null);
                      const rubricVal = pEntry?.score ?? rubricObj[cr.key]
                        ?? (cr.key === 'fluency_coherence' ? (rubricObj.comprehension ?? rubricObj.fluency) : null)
                        ?? (cr.key === 'pronunciation' ? (rubricObj.fluency_pronunciation ?? rubricObj.fluency) : null);
                      const basePct = att.percentage != null ? Math.round(Number(att.percentage)) : Math.round(Number(att.score || 0));
                      const pct = rubricVal != null
                        ? (Number(rubricVal) <= 5 ? Math.round((Number(rubricVal) / 5) * 100) : Math.round(Number(rubricVal)))
                        : basePct;
                      const pts = Math.round(pct / 4);
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: 40 }) : '#cccccc';
                      return `<span style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;" title="EXAM ${tc} ${cr.full}: ${pts}/25 (${pct}%)">${pts}</span>`;
                    }
                  });
                });
              }

              // 3. Non-split Vocab: DRILL (Overview only) + SCR | PTS | GRD | PASS (4 distinct columns with crisp dividers)
              if (isVocab) {
                const expNumNonSplit = tc === 'A' ? 1 : (tc === 'B' ? 2 : (tc === 'C' ? 3 : (tc === 'D' ? 4 : (sortedActiveThemes.indexOf(tc) + 1 || 1))));
                const classShortPrefixNonSplit = String(currentClass?.code || '').toUpperCase().replace(/^(?:CAMP|CMP)-/, '') || 'EXAM';
                const themePassPctLabel = `${Math.round(passPct * 100)}%`;

                // 3a. Per-Topic Drill Progress (1 column per topic, e.g. 5/7, 1/7, 0/7, 0/7 — Overview Mode only)
                if (isOverviewMode) {
                  topicCodes.forEach((topCode) => {
                    const topName = topicNames[topCode.toUpperCase()] || topicNames[topCode] || '';
                    const cleanTopLabel = (topName || '').replace(/^[A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)*\s*[:\-]\s*/i, '').trim() || topCode;
                    const shortTopCode = String(topCode || '').replace(/^[A-Z]{2,}-/i, '').trim() || topCode;
                    dynamicAsmCols.push({
                      key: `theme_${tc}_topic_${topCode}_summary`,
                      className: `col-asm col-task col-theme-topic-summary col-theme-topic-${tc.toLowerCase()}`,
                      width: '30px',
                      minWidth: '24px',
                      headerTitle: `${cleanTopLabel} (${topCode}) — Click to inspect ${compTargetReps} repetitions`,
                      title: `${cleanTopLabel} (${topCode})`,
                      label: shortTopCode,
                      shortLabel: shortTopCode,
                      microLabel: shortTopCode,
                      subSubLabel: compTargetReps > 0 ? String(compTargetReps) : '—',
                      sortable: true,
                      align: 'center',
                      render: (val, row) => {
                        const isManualMode = Boolean(window._classManualScoreEditMode);
                        const earned = Number(row[`theme_${tc}_topic_${topCode}_reps`] || 0);
                        if (isManualMode && compTargetReps > 0) {
                          const taskKey = `task_${tc}_${topCode}`;
                          const currentDraft = window._manualInputState?.drafts?.[row.id]?.[taskKey];
                          const displayVal = currentDraft?.reps != null ? currentDraft.reps : earned;
                          return `
                            <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                              <input type="number" min="0" max="${compTargetReps}" step="1"
                                     class="input-matrix-topic-reps input-matrix-topic-reps-${row.id}-${tc.toLowerCase()}-${topCode.toLowerCase()}"
                                     data-student-id="${row.id}"
                                     data-theme-code="${tc}"
                                     data-topic-code="${topCode}"
                                     data-target-reps="${compTargetReps}"
                                     data-original-reps="${earned}"
                                     value="${displayVal}"
                                     placeholder="${compTargetReps}"
                                     oninput="window.onMatrixTopicTaskChange('${row.id}', '${tc}', '${topCode}', ${compTargetReps}, this.value)"
                                     onkeydown="if(event.key==='Enter'){this.blur();}"
                                     onclick="event.stopPropagation();"
                                     style="width:100%; height:100%; background:transparent; border:none; outline:none; color:var(--quad-c); font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                            </div>
                          `;
                        }
                        const pct = compTargetReps > 0 ? Math.round((earned / compTargetReps) * 100) : 0;
                        const isComplete = earned >= compTargetReps && compTargetReps > 0;
                        const color = earned === 0
                          ? '#64748b'
                          : (typeof getGradeColorByScore === 'function'
                              ? getGradeColorByScore(pct)
                              : (isComplete ? 'var(--grade-a)' : (pct >= 60 ? 'var(--grade-c)' : 'var(--grade-e)')));
                        return `
                          <div class="asm-cell-task-wrap" style="display:flex; align-items:center; justify-content:center; cursor:pointer;"
                               onclick="event.stopPropagation(); window._classAttendanceThemeFilter='${tc}'; window._classAttendanceTopicFilter='${topCode}'; if(typeof window.switchClassAttendanceTopic==='function') window.switchClassAttendanceTopic('${topCode}');"
                               ondblclick="event.stopPropagation(); if(typeof window.toggleAttendanceManualEditMode==='function') window.toggleAttendanceManualEditMode(true);"
                               title="${escapeHtml(cleanTopLabel)} (${escapeHtml(topCode)}): ${earned}/${compTargetReps} reps — Click to view ${compTargetReps} repetitions">
                            <span class="asm-rep-badge ${isComplete ? 'rep-complete' : ''}" style="font-size:12px; font-weight:var(--fw-strong); color:${color}; font-variant-numeric:tabular-nums;">
                              ${earned}/${compTargetReps}
                            </span>
                          </div>
                        `;
                      }
                    });
                  });
                }

                // 3b. SCR (Exam Percentage %)
                dynamicAsmCols.push({
                  key: `theme_${tc}_score`,
                  className: `col-asm col-exam col-exam-score col-test-theme-score col-test-theme-score-${tc.toLowerCase()}`,
                  width: '48px',
                  minWidth: '42px',
                  headerTitle: `${classShortPrefixNonSplit} EX-${expNumNonSplit} Score (%)`,
                  title: `EX-${expNumNonSplit} %`,
                  label: 'SCR',
                  shortLabel: 'SCR',
                  microLabel: 'SCR',
                  subSubLabel: themePassPctLabel,
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const isManualMode = Boolean(window._classManualScoreEditMode);
                    const scoreVal = row[`theme_${tc}_score`];
                    const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                    const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                    const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                    const maxTasks = row[`theme_${tc}_task_max`] || 0;

                    if (isManualMode && examAsm) {
                      const currentDraft = window._manualInputState?.drafts?.[row.id]?.[examAsm.id];
                      const cleanScore = scoreVal != null && scoreVal >= 0 ? Math.round(Number(scoreVal)) : '';
                      const displayScore = currentDraft?.score != null ? Math.round(Number(currentDraft.score)) : cleanScore;
                      return `
                        <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                          <input type="number" min="0" max="100" step="1" class="input-matrix-exam-score input-matrix-exam-score-${row.id}-${examAsm.id}"
                                 data-student-id="${row.id}"
                                 data-test-id="${examAsm.id}"
                                 data-total-q="${totalQ}"
                                 data-original-score="${cleanScore !== '' ? cleanScore : ''}"
                                 value="${displayScore}"
                                 placeholder="%"
                                 oninput="window.onMatrixExamScoreChange('${row.id}', '${examAsm.id}', ${totalQ}, this.value)"
                                 onkeydown="if(event.key==='Enter'){this.blur();}"
                                 onclick="event.stopPropagation();"
                                 style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                        </div>
                      `;
                    }

                    if (hasExamAttempt && scoreVal !== undefined && scoreVal !== null && scoreVal >= 0) {
                      const cleanThemePct = Math.round(Number(scoreVal) || 0);
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(cleanThemePct) : '#cccccc';
                      return `<span class="asm-score asm-score-test test-score-theme-pct" style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;" title="${classShortPrefixNonSplit} EX-${expNumNonSplit}: ${cleanThemePct}%">${cleanThemePct}%</span>`;
                    }
                    if (!isTaskCompleted) {
                      return `<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);" title="Tasks Incomplete (${earnedTasks}/${maxTasks}).">—</span>`;
                    }
                    return `<span style="color:var(--primary-tactical); display:inline-flex; align-items:center;" title="Exam Ready & Unlocked (${earnedTasks}/${maxTasks} Tasks Done).">${getSvgIcon('lock', 12)}</span>`;
                  }
                });

                // 3c. PTS (Exam Points)
                dynamicAsmCols.push({
                  key: `theme_${tc}_total_pts`,
                  className: `col-asm col-exam col-exam-pts col-test-theme-total col-test-theme-total-${tc.toLowerCase()}`,
                  width: '48px',
                  minWidth: '42px',
                  headerTitle: `${classShortPrefixNonSplit} EX-${expNumNonSplit} Points (Max ${totalQ})`,
                  title: `EX-${expNumNonSplit} PTS`,
                  label: 'PTS',
                  shortLabel: 'PTS',
                  microLabel: 'PTS',
                  subSubLabel: String(totalQ),
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const isManualMode = Boolean(window._classManualScoreEditMode);
                    const ptsVal = row[`theme_${tc}_total_pts`];
                    const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                    const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                    const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                    const maxTasks = row[`theme_${tc}_task_max`] || 0;

                    if (isManualMode && examAsm) {
                      const currentDraft = window._manualInputState?.drafts?.[row.id]?.[examAsm.id];
                      const cleanTotal = ptsVal != null && ptsVal >= 0 ? Math.round(Number(ptsVal)) : '';
                      const displayPts = currentDraft?.pts != null ? Math.round(Number(currentDraft.pts)) : cleanTotal;
                      return `
                        <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                          <input type="number" min="0" max="${totalQ}" step="1" class="input-matrix-exam-pts input-matrix-exam-pts-${row.id}-${examAsm.id}"
                                 data-student-id="${row.id}"
                                 data-test-id="${examAsm.id}"
                                 data-total-q="${totalQ}"
                                 data-original-pts="${cleanTotal !== '' ? cleanTotal : ''}"
                                 value="${displayPts}"
                                 placeholder="pts"
                                 oninput="window.onMatrixExamPtsChange('${row.id}', '${examAsm.id}', ${totalQ}, this.value)"
                                 onkeydown="if(event.key==='Enter'){this.blur();}"
                                 onclick="event.stopPropagation();"
                                 style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                        </div>
                      `;
                    }

                    if (hasExamAttempt && ptsVal !== undefined && ptsVal !== null && ptsVal >= 0) {
                      const cleanTotal = Math.round(Number(ptsVal || 0));
                      const themePct = row[`theme_${tc}_score`] != null && row[`theme_${tc}_score`] >= 0 ? row[`theme_${tc}_score`] : 0;
                      const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(themePct) : '#cccccc';
                      return `<span class="asm-score asm-score-test test-score-theme-total" style="color:${color}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums;" title="${classShortPrefixNonSplit} EX-${expNumNonSplit}: ${cleanTotal} / ${totalQ} pts">${cleanTotal}</span>`;
                    }
                    if (!isTaskCompleted) {
                      return `<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);" title="Tasks Incomplete (${earnedTasks}/${maxTasks}).">—</span>`;
                    }
                    return `<span style="color:#64748b; font-size:12px;">—</span>`;
                  }
                });

                // 3d. GRD (Exam Grade Letter)
                dynamicAsmCols.push({
                  key: `theme_${tc}_grade`,
                  className: `col-asm col-exam col-exam-grade col-test-theme-grade col-test-theme-grade-${tc.toLowerCase()}`,
                  width: '42px',
                  minWidth: '38px',
                  headerTitle: `${themeNames[tc] || tc} Grade`,
                  title: `Grade`,
                  label: 'GRD',
                  shortLabel: 'GRD',
                  microLabel: 'GRD',
                  subSubLabel: 'GRD',
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const scoreVal = row[`theme_${tc}_score`];
                    const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                    const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                    const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                    const maxTasks = row[`theme_${tc}_task_max`] || 0;
                    if (hasExamAttempt && scoreVal !== undefined && scoreVal !== null && scoreVal >= 0) {
                      const themeGrade = typeof calculateGrade === 'function' ? calculateGrade(scoreVal) : (typeof getGrade === 'function' ? getGrade(scoreVal) : '—');
                      const cleanGrade = String(themeGrade || '').trim().toUpperCase();
                      const gradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(scoreVal) : '#94a3b8';
                      const isGradeS = cleanGrade === '★' || cleanGrade === 'S';
                      return isGradeS
                        ? `<span class="grid-grade-val grid-grade-star" style="color:var(--grade-a); font-size:14px; font-weight:var(--fw-title); line-height:1;" title="Grade ★">★</span>`
                        : `<span class="grid-grade-val" style="color:${gradeColor}; font-weight:var(--fw-strong); font-size:12px; line-height:1;" title="Grade ${cleanGrade}">${cleanGrade}</span>`;
                    }
                    if (isTaskCompleted) {
                      return `<span style="display:inline-flex;color:var(--primary-tactical, #0369a1);" title="Exam Ready (${earnedTasks}/${maxTasks}).">${getSvgIcon('lock', 12)}</span>`;
                    }
                    return `<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">—</span>`;
                  }
                });

                // 3e. PASS (Exam Pass Status)
                dynamicAsmCols.push({
                  key: `theme_${tc}_pass`,
                  className: `col-asm col-exam col-exam-status col-test-theme-status col-test-theme-status-${tc.toLowerCase()} super-hdr-divider`,
                  width: '44px',
                  minWidth: '40px',
                  headerTitle: `${themeNames[tc] || tc} Pass Status`,
                  title: `Pass Status`,
                  label: 'PASS',
                  shortLabel: 'PASS',
                  microLabel: 'STS',
                  subSubLabel: 'PASS',
                  sortable: true,
                  align: 'center',
                  render: (val, row) => {
                    const scoreVal = row[`theme_${tc}_score`];
                    const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                    const examTestIds = new Set(examAsms.map(e => e.id));
                    const studentAtts = (row.allAttempts || []).filter(a => examTestIds.has(a.test_id || a.Test_id));
                    const bestAtts = examAsms.map(e => row.asmScores?.[e.id]).filter(Boolean);
                    const themeAtts = studentAtts.length > 0 ? studentAtts : bestAtts;
                    const isForgiven = themeAtts.length > 0 && themeAtts.some(att => Boolean(att?.is_forgiven || att?.grade === 'F'));
                    const isPassed = (scoreVal !== undefined && scoreVal !== null && scoreVal >= 60) || isForgiven;
                    if (isForgiven) {
                      return `<span class="status-badge-forgive" style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;" title="Forgiven Waiver Granted (Grade F - Passed)">F</span>`;
                    }
                    if (hasExamAttempt && isPassed) {
                      return `<span style="color:var(--grade-a); display:inline-flex; align-items:center;" title="Passed (${scoreVal}%)">${getSvgIcon('check-circle', 14)}</span>`;
                    }
                    if (hasExamAttempt && !isPassed) {
                      return `<span style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;" title="Failed (${scoreVal}%)">—</span>`;
                    }
                    return `<span style="color:#64748b; font-size:12px;" title="Exam Not Attempted">—</span>`;
                  }
                });
              } else {
              // 3. Theme Exam POINTS Column (Non-Vocab classes)
              const expNumNonSplit = tc === 'A' ? 1 : (tc === 'B' ? 2 : (tc === 'C' ? 3 : (tc === 'D' ? 4 : (sortedActiveThemes.indexOf(tc) + 1 || 1))));
              const classShortPrefixNonSplit = String(currentClass?.code || '').toUpperCase().replace(/^(?:CAMP|CMP)-/, '') || 'EXAM';
              dynamicAsmCols.push({
                key: `theme_${tc}_total_pts`,
                className: `col-asm col-exam col-exam-pts col-test-theme-total col-test-theme-total-${tc.toLowerCase()}`,
                width: '54px',
                minWidth: '48px',
                headerTitle: `${classShortPrefixNonSplit} EXP-${expNumNonSplit} (Exam Points)`,
                title: `${classShortPrefixNonSplit} EXP-${expNumNonSplit} (Exam Points)`,
                label: `EX-${expNumNonSplit}`,
                shortLabel: `EX-${expNumNonSplit}`,
                microLabel: `EX-${expNumNonSplit}`,
                subSubLabel: isStorytellingClass ? fmtMinMaxSubSub(40, 100) : fmtMinMaxSubSub(Math.round(totalQ * passPct), totalQ),
                sortable: true,
                align: 'center',
                render: (val, row) => {
                  const isManualMode = Boolean(window._classManualScoreEditMode);
                  const ptsVal = row[`theme_${tc}_total_pts`];
                  const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                  const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                  const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                  const maxTasks = row[`theme_${tc}_task_max`] || 0;

                  // Manual Mode ON: render inline Excel-style input
                  if (isManualMode && examAsm) {
                    const currentDraft = window._manualInputState?.drafts?.[row.id]?.[examAsm.id];
                    if (isStorytellingClass) {
                      const scoreRaw = row[`theme_${tc}_score`];
                      const cleanScore = scoreRaw != null && scoreRaw >= 0 ? Math.round(Number(scoreRaw)) : '';
                      const displayScore = currentDraft?.score != null ? Math.round(Number(currentDraft.score)) : cleanScore;
                      return `
                        <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                          <input type="number" min="0" max="100" step="1" class="input-matrix-exam-score input-matrix-exam-score-${row.id}-${examAsm.id}"
                                 data-student-id="${row.id}"
                                 data-test-id="${examAsm.id}"
                                 data-total-q="100"
                                 data-original-score="${cleanScore !== '' ? cleanScore : ''}"
                                 value="${displayScore}"
                                 placeholder="0-100"
                                 oninput="window.onMatrixExamScoreChange('${row.id}', '${examAsm.id}', 100, this.value)"
                                 onkeydown="if(event.key==='Enter'){this.blur();}"
                                 onclick="event.stopPropagation();"
                                 style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                        </div>
                      `;
                    }
                    // Rule 2.10: Points Half-Up Whole Integer Invariant
                    const cleanTotal = ptsVal != null && ptsVal >= 0 ? Math.round(Number(ptsVal)) : '';
                    const displayPts = currentDraft?.pts != null ? Math.round(Number(currentDraft.pts)) : cleanTotal;
                    return `
                      <div style="display:flex; align-items:center; justify-content:center; padding:1px 0; width:100%; height:100%;">
                        <input type="number" min="0" max="${totalQ}" step="1" class="input-matrix-exam-pts input-matrix-exam-pts-${row.id}-${examAsm.id}"
                               data-student-id="${row.id}"
                               data-test-id="${examAsm.id}"
                               data-total-q="${totalQ}"
                               data-original-pts="${cleanTotal !== '' ? cleanTotal : ''}"
                               value="${displayPts}"
                               placeholder="pts"
                               oninput="window.onMatrixExamPtsChange('${row.id}', '${examAsm.id}', ${totalQ}, this.value)"
                               onkeydown="if(event.key==='Enter'){this.blur();}"
                               onclick="event.stopPropagation();"
                               style="width:100%; height:100%; background:transparent; border:none; outline:none; color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-align:center; border-radius:0; padding:0 2px;">
                      </div>
                    `;
                  }

                  // 3-State Gated Display:
                  if (hasExamAttempt && ptsVal !== undefined && ptsVal !== null && ptsVal >= 0) {
                    // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
                    const examMaxQ = Number(row[`theme_${tc}_max_q`] || totalQ || 100);
                    const cleanTotal = isStorytellingClass
                      ? (row[`theme_${tc}_score`] != null ? Math.round(Number(row[`theme_${tc}_score`])) : (examMaxQ > 0 ? Math.round((Number(ptsVal || 0) / examMaxQ) * 100) : Math.round(Number(ptsVal || 0))))
                      : Math.round(Number(ptsVal || 0));
                    const displayVal = cleanTotal.toString();
                    const themePct = row[`theme_${tc}_score`] != null && row[`theme_${tc}_score`] >= 0
                      ? row[`theme_${tc}_score`]
                      : 0;

                    let color = typeof getGradeColorByScore === 'function'
                      ? getGradeColorByScore(themePct, isStorytellingClass ? { passThreshold: 40 } : undefined)
                      : (themePct >= (isStorytellingClass ? 40 : 60) ? 'var(--grade-c)' : 'var(--grade-e)');

                    return `
                      <span class="asm-score asm-score-test test-score-theme-total"
                            style="color:${color}; font-weight:var(--fw-body); font-size:12px; font-variant-numeric:tabular-nums;"
                            title="Theme ${tc} Total Exam Points: ${displayVal}">
                        ${displayVal}
                      </span>
                    `;
                  }

                  if (!isTaskCompleted) {
                    return `
                      <div style="display:flex; align-items:center; justify-content:center;" title="Tasks Incomplete (${earnedTasks}/${maxTasks}). Complete all tasks to unlock exam.">
                        <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);">—</span>
                      </div>
                    `;
                  }

                  return `
                    <div style="display:flex; align-items:center; justify-content:center;" title="Exam Ready & Unlocked (${earnedTasks}/${maxTasks} Tasks Done). Waiting for student attempt.">
                      <span style="color:var(--primary-tactical); display:inline-flex; align-items:center;">${getSvgIcon('lock', 12)}</span>
                    </div>
                  `;
                }});

              // 3b. Weekly Attendance Count (ATT) between EXP and STATUS in Storytelling OVERVIEW
              if (isStorytellingClass && isOverviewMode) {
                const weekNum = tc === 'A' ? 1 : (tc === 'B' ? 2 : (tc === 'C' ? 3 : (tc === 'D' ? 4 : expNumNonSplit)));
              }

              // 4. Theme Exam STATUS (Merged GRADE | PASS Column)
              dynamicAsmCols.push({
                key: `theme_${tc}_grade`,
                className: `col-asm col-exam col-exam-grade col-exam-status col-test-theme-grade col-test-theme-grade-${tc.toLowerCase()} col-test-theme-status col-test-theme-status-${tc.toLowerCase()} super-hdr-divider`,
                width: '92px',
                minWidth: '88px',
                headerTitle: `Theme ${tc} Status (Grade | Pass)`,
                title: `Theme ${tc} Status (Grade | Pass)`,
                label: 'STATUS',
                shortLabel: 'STATUS',
                microLabel: 'STS',
                subSubLabel: fmtMinMaxSubSub('GRD', 'PASS'),
                sortable: true,
                align: 'center',
                render: (val, row) => {
                  const scoreVal = row[`theme_${tc}_score`];
                  const hasExamAttempt = Boolean(row[`theme_${tc}_has_exam_att`] || row[`theme_${tc}_baseline_zero`]);
                  const isTaskCompleted = Boolean(row[`theme_${tc}_task_completed`]);
                  const earnedTasks = row[`theme_${tc}_task_progress`] || 0;
                  const maxTasks = row[`theme_${tc}_task_max`] || 0;

                  let gradeHtml = `<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8);" title="Tasks Incomplete (${earnedTasks}/${maxTasks}). Complete all tasks to unlock exam.">—</span>`;
                  if (hasExamAttempt && scoreVal !== undefined && scoreVal !== null && scoreVal >= 0) {
                    const storyPassOpts = isStorytellingClass ? { passThreshold: 40 } : undefined;
                    const themeGrade = typeof calculateGrade === 'function' ? calculateGrade(scoreVal, storyPassOpts) : (typeof getGrade === 'function' ? getGrade(scoreVal) : '—');
                    const cleanGrade = String(themeGrade || '').trim().toUpperCase();
                    const gradeColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(scoreVal, storyPassOpts) : '#94a3b8';
                    const isGradeS = cleanGrade === '★' || cleanGrade === 'S';
                    gradeHtml = isGradeS
                      ? `<span class="grid-grade-val grid-grade-star" style="color:var(--grade-a); font-size:14px; font-weight:var(--fw-title); line-height:1;" title="Theme ${tc} Grade ★ (100% Excellent)">★</span>`
                      : `<span class="grid-grade-val" style="color:${gradeColor}; font-weight:var(--fw-strong); font-size:12px; line-height:1;" title="Theme ${tc} Grade ${cleanGrade}">${cleanGrade}</span>`;
                  } else if (isTaskCompleted) {
                    gradeHtml = `<span style="display:inline-flex;color:var(--primary-tactical, #0369a1);" title="Exam Ready & Unlocked (${earnedTasks}/${maxTasks} Tasks Done). Waiting for student attempt.">${getSvgIcon('lock', 12)}</span>`;
                  }

                  const examTestIds = new Set(examAsms.map(e => e.id));
                  const studentAtts = (row.allAttempts || []).filter(a => examTestIds.has(a.test_id || a.Test_id));
                  const bestAtts = examAsms.map(e => row.asmScores?.[e.id]).filter(Boolean);
                  const themeAtts = studentAtts.length > 0 ? studentAtts : bestAtts;
                  const isForgiven = themeAtts.length > 0 && themeAtts.some(att => Boolean(att?.is_forgiven || att?.grade === 'F'));
                  const isRem = themeAtts.length > 0 && themeAtts.some(att => Boolean(att?.is_remedial_unlocked || att?.is_remedial || att?.grade === 'R'));
                  const storyPassMin = isStorytellingClass ? 40 : 60;
                  const isPassed = (scoreVal !== undefined && scoreVal !== null && scoreVal >= storyPassMin) || isForgiven;

                  let passHtml = `<span style="color:#64748b; font-size:12px;" title="Exam Not Attempted">—</span>`;
                  if (isForgiven) {
                    passHtml = `<span class="status-badge-forgive" style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;" title="Forgiven Waiver Granted (Grade F - Passed)">F</span>`;
                  } else if (hasExamAttempt && isPassed) {
                    passHtml = `<span style="color:var(--grade-a); display:inline-flex; align-items:center;" title="Passed (${scoreVal}%)">${getSvgIcon('check-circle', 14)}</span>`;
                  } else if (hasExamAttempt && !isPassed) {
                    passHtml = `<span style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;" title="Failed (${scoreVal}%)">—</span>`;
                  }

                  return `
                    <div style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;width:100%;height:100%;">
                      <span style="display:flex;align-items:center;justify-content:center;border-right:1px solid var(--split-divider-color, rgba(15,23,42,0.16));padding:0 3px;">${gradeHtml}</span>
                      <span style="display:flex;align-items:center;justify-content:center;padding:0 3px;">${passHtml}</span>
                    </div>
                  `;
                }});
              }
              }
            });

            // Synchronize Sub-Header background with Super-Header parent quadrant (100% Solid Card-Title)
            dynamicAsmCols.forEach(col => {
              const match = String(col.key || '').match(/^theme_([A-Za-z])_/i);
              const tc = match ? match[1].toUpperCase() : null;
              if (tc && themeSubHeaderStyles[tc]) {
                col.headerStyle = themeSubHeaderStyles[tc];
                col.className = (col.className || '') + ` col-subhdr-theme-${tc.toLowerCase()}`;
              }
            });

            // Clean destruction of previous instance if any
            const gridContainer = document.getElementById('class-attendance-grid');
            if (gridContainer && gridContainer._datagridInstance) {
              gridContainer._datagridInstance.destroy();
            }

            attendanceGridInstance = new window.DataGrid({
              container: gridContainer,
              data: initialRosterData,
              pageSize: Math.max(1000, initialRosterData.length),
              stickyActionCol: false,
              tableLayout: 'fixed',
              hideToolbar: true,
              rowClassName: (row) => row.hasRemedial ? 'row-remedial' : '',
              searchKeys: [],
              initialSortKey: isOverviewMode ? 'totalAllPoints' : `theme_${sortedActiveThemes.includes(selectedTheme) ? selectedTheme : (sortedActiveThemes[0] || 'A')}_total_pts`,
              initialSortAsc: false,
              sortComparator: (key, direction, a, b) => {
                const dir = direction === 'asc' ? 1 : -1;
                if (key === 'progressPct') {
                  const pA = Number(a.progressPct ?? 0);
                  const pB = Number(b.progressPct ?? 0);
                  if (pA !== pB) return (pA - pB) * dir;
                  // Tie-breaker 1: Total PTS DESC
                  const ptsA = Number(a.totalEarnedScore ?? 0);
                  const ptsB = Number(b.totalEarnedScore ?? 0);
                  if (ptsA !== ptsB) return ptsB - ptsA;
                  // Tie-breaker 2: Curriculum Score DESC
                  const scA = Number(a.curriculumGradePct ?? a.averageScorePct ?? 0);
                  const scB = Number(b.curriculumGradePct ?? b.averageScorePct ?? 0);
                  if (scA !== scB) return scB - scA;
                  // Tie-breaker 3: Earliest lastSubmittedAt ASC
                  if (a.lastSubmittedAt && b.lastSubmittedAt) {
                    const diff = new Date(a.lastSubmittedAt) - new Date(b.lastSubmittedAt);
                    if (diff !== 0) return diff;
                  }
                  return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { numeric: true });
                }
                if (key === 'totalEarnedScore' || key === 'totalAllPoints') {
                  const ptsA = Number(a[key] ?? 0);
                  const ptsB = Number(b[key] ?? 0);
                  if (ptsA !== ptsB) return (ptsA - ptsB) * dir;
                  // Tie-breaker: PROG DESC
                  const pA = Number(a.progressPct ?? 0);
                  const pB = Number(b.progressPct ?? 0);
                  if (pA !== pB) return pB - pA;
                  return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { numeric: true });
                }
                if (key && key.includes('_summary')) {
                  const parts = key.split('_');
                  const tc = parts[1];
                  const topCode = parts[3];
                  const isWordsOnly = key.includes('_words_summary');
                  const isPhrasesOnly = key.includes('_phrases_summary');
                  const getEarned = (s) => isWordsOnly
                    ? (s[`theme_${tc}_topic_${topCode}_words_reps`] || 0)
                    : (isPhrasesOnly
                        ? (s[`theme_${tc}_topic_${topCode}_phrases_reps`] || 0)
                        : ((s[`theme_${tc}_topic_${topCode}_words_reps`] || 0) + (s[`theme_${tc}_topic_${topCode}_phrases_reps`] || 0) + (s[`theme_${tc}_topic_${topCode}_reps`] || 0)));
                  const earnedA = getEarned(a);
                  const earnedB = getEarned(b);
                  if (earnedA !== earnedB) return (earnedA - earnedB) * dir;
                }
                if (key && key.includes('_att_')) {
                  const keyParts = key.split('_');
                  const tc = keyParts[1];
                  const topCode = keyParts[3];
                  const compType = keyParts[4];
                  const repIdx = parseInt(keyParts[6], 10);

                  const getAttPct = (student) => {
                    const asmsInTheme = themeGroups[tc] || [];
                    const taskAsmsInTheme = asmsInTheme.filter(a => !isWeeklyExam(a));
                    const matchingTasks = taskAsmsInTheme.filter(a =>
                      String(a.payload?.topic_code || '').toUpperCase() === topCode.toUpperCase() ||
                      (a.shell_code && a.shell_code.includes(topCode))
                    );
                    const comp = compType === 'phrases' ? 'phrases' : 'words';
                    const explicitPhrasesTask = matchingTasks.find(a => a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || ''));
                    const explicitWordsTask = matchingTasks.find(a => !(a.payload?.category === 'phrases' || /PHRASE/i.test(a.shell_code || a.title || '')));

                    let targetTaskId = '';
                    let studentAtts = [];

                    if (comp === 'phrases' && explicitPhrasesTask && explicitWordsTask && explicitPhrasesTask.id !== explicitWordsTask.id) {
                      targetTaskId = explicitPhrasesTask.id;
                      studentAtts = (student.allAttempts || []).filter(a =>
                        (a.test_id || a.Test_id) === targetTaskId &&
                        ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase())
                      );
                    } else if (comp === 'words' && explicitPhrasesTask && explicitWordsTask && explicitPhrasesTask.id !== explicitWordsTask.id) {
                      targetTaskId = explicitWordsTask.id;
                      studentAtts = (student.allAttempts || []).filter(a =>
                        (a.test_id || a.Test_id) === targetTaskId &&
                        ['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(String(a.status || '').toLowerCase())
                      );
                    } else {
                      targetTaskId = (explicitWordsTask || matchingTasks[0])?.id || '';
                      studentAtts = (student.allAttempts || []).filter(a => {
                        if ((a.test_id || a.Test_id) !== targetTaskId) return false;
                        const st = String(a.status || '').toLowerCase();
                        if (!['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st)) return false;
                        const sec = typeof getAttemptSection === 'function' ? getAttemptSection(a) : 'words';
                        return comp === 'phrases' ? sec === 'phrases' : sec !== 'phrases';
                      });
                    }

                    const getPctOf = (a) => {
                      const tQ = Number(a.total_questions || 10);
                      const sc = Number(a.score ?? 0);
                      return Number(a.percentage ?? (tQ > 0 ? (sc / tQ) * 100 : 0));
                    };
                    const byDate = (x, y) => new Date(x.created_at || x.submitted_at || 0) - new Date(y.created_at || y.submitted_at || 0);
                    const passedAtts = studentAtts.filter(a => getPctOf(a) >= 70 || Boolean(a.is_forgiven)).sort(byDate);
                    const failedAtts = studentAtts.filter(a => getPctOf(a) < 70 && !a.is_forgiven).sort(byDate);
                    const repsPassed = student[`theme_${tc}_topic_${topCode}_${comp}_reps`] || 0;
                    const passedOrWaivedCount = Math.max(passedAtts.length, repsPassed);
                    const att = passedAtts[repIdx] || (repIdx >= passedOrWaivedCount ? failedAtts[repIdx - passedOrWaivedCount] : null);
                    if (att) {
                      const totalQ = Number(att.total_questions || 10);
                      const rawScore = Number(att.score ?? 0);
                      return Number(att.percentage ?? (totalQ > 0 ? (rawScore / totalQ) * 100 : 0));
                    }
                    if (repIdx < repsPassed) return 70;
                    return -1;
                  };

                  const pctA = getAttPct(a);
                  const pctB = getAttPct(b);
                  if (pctA !== pctB) return (pctA - pctB) * dir;
                }
                return null;
              },
              superHeaders: dynamicSuperHeaders,
              sortComparator: (sortKey, direction, a, b) => {
                const aActive = a.isActive ? 1 : 0;
                const bActive = b.isActive ? 1 : 0;
                if (aActive !== bActive) return bActive - aActive;

                // 1. Leaderboard Primary default sort: Global PTS DESC -> Global SCORE % DESC -> PROG % DESC
                if (sortKey === 'totalEarnedScore' || sortKey === 'PTS') {
                  const sA = Number(a.totalEarnedScore ?? 0);
                  const sB = Number(b.totalEarnedScore ?? 0);
                  if (sA !== sB) return direction === 'asc' ? sA - sB : sB - sA;
                  const pA = Number(a.progressPct ?? 0);
                  const pB = Number(b.progressPct ?? 0);
                  if (pA !== pB) return pB - pA;
                  const countA = a.completedExamCount ?? a.completedWeeklyCount ?? 0;
                  const countB = b.completedExamCount ?? b.completedWeeklyCount ?? 0;
                  const scoreA = (countA > 0) ? Number(a.averageScorePct ?? 0) : -1;
                  const scoreB = (countB > 0) ? Number(b.averageScorePct ?? 0) : -1;
                  if (scoreA !== scoreB) return scoreB - scoreA;
                  if (a.lastSubmittedAt && b.lastSubmittedAt) {
                    const diff = new Date(a.lastSubmittedAt) - new Date(b.lastSubmittedAt);
                    if (diff !== 0) return diff;
                  }
                  return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { sensitivity: 'base', numeric: true });
                }

                if (sortKey === 'grade' || sortKey === 'GRD' || sortKey === 'SCORE' || sortKey === 'averageScorePct') {
                  const countA = a.completedExamCount ?? a.completedWeeklyCount ?? 0;
                  const countB = b.completedExamCount ?? b.completedWeeklyCount ?? 0;
                  const gA = (countA > 0) ? Number(a.averageScorePct ?? 0) : -1;
                  const gB = (countB > 0) ? Number(b.averageScorePct ?? 0) : -1;
                  if (gA !== gB) return direction === 'asc' ? gA - gB : gB - gA;
                  const pA = Number(a.progressPct ?? 0);
                  const pB = Number(b.progressPct ?? 0);
                  if (pA !== pB) return pB - pA;
                  const sA = Number(a.totalEarnedScore ?? 0);
                  const sB = Number(b.totalEarnedScore ?? 0);
                  if (sA !== sB) return sB - sA;
                  if (a.lastSubmittedAt && b.lastSubmittedAt) {
                    const diff = new Date(a.lastSubmittedAt) - new Date(b.lastSubmittedAt);
                    if (diff !== 0) return diff;
                  }
                  return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { sensitivity: 'base', numeric: true });
                }

                if (sortKey === 'progressPct' || sortKey === 'DONE' || sortKey === 'PROG' || sortKey === 'PRGRS' || sortKey === 'PGS') {
                  const pA = Number(a.progressPct ?? 0);
                  const pB = Number(b.progressPct ?? 0);
                  if (pA !== pB) return direction === 'asc' ? pA - pB : pB - pA;
                  const sA = Number(a.totalEarnedScore ?? 0);
                  const sB = Number(b.totalEarnedScore ?? 0);
                  if (sA !== sB) return sB - sA;
                  const countA = a.completedExamCount ?? a.completedWeeklyCount ?? 0;
                  const countB = b.completedExamCount ?? b.completedWeeklyCount ?? 0;
                  const scoreA = (countA > 0) ? Number(a.averageScorePct ?? 0) : -1;
                  const scoreB = (countB > 0) ? Number(b.averageScorePct ?? 0) : -1;
                  if (scoreA !== scoreB) return scoreB - scoreA;
                  if (a.lastSubmittedAt && b.lastSubmittedAt) {
                    const diff = new Date(a.lastSubmittedAt) - new Date(b.lastSubmittedAt);
                    if (diff !== 0) return diff;
                  }
                  return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { sensitivity: 'base', numeric: true });
                }


                if (sortKey && (sortKey.startsWith('test_') || sortKey.startsWith('asm_') || sortKey.startsWith('theme_'))) {
                  const scoreA = Number(a[sortKey] ?? -1);
                  const scoreB = Number(b[sortKey] ?? -1);
                  if (scoreA !== scoreB) {
                    return direction === 'asc' ? scoreA - scoreB : scoreB - scoreA;
                  }
                }

                if (sortKey === 'batch') {
                  const batchCmp = (a.batch || '').localeCompare(b.batch || '', undefined, { sensitivity: 'base', numeric: true });
                  if (batchCmp !== 0) return direction === 'desc' ? -batchCmp : batchCmp;
                }

                if (sortKey === 'displayName') {
                  const nameCmp = (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { sensitivity: 'base', numeric: true });
                  return direction === 'desc' ? -nameCmp : nameCmp;
                }

                let valA = a[sortKey];
                let valB = b[sortKey];
                if (typeof valA === 'string') valA = valA.toLowerCase();
                if (typeof valB === 'string') valB = valB.toLowerCase();
                if (valA < valB) return direction === 'asc' ? -1 : 1;
                if (valA > valB) return direction === 'asc' ? 1 : -1;
                return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { sensitivity: 'base', numeric: true });
              },
              columns: [
                {
                  key: 'batch',
                  label: 'BTC',
                  className: 'col-sticky col-sticky-1 col-subhdr-students-data',
                  headerStyle: 'color: #cccccc !important;',
                  sortable: true,
                  align: 'center',
                  width: '45px',
                  minWidth: '36px',
                  render: (val, row) => `<span style="color:var(--quad-c); font-weight:var(--fw-body); font-size:12px; font-variant-numeric:tabular-nums; line-height:1;" title="Batch ${escapeHtml(row.batch)}">${escapeHtml(row.batch)}</span>`
                },
                {
                  key: 'nis',
                  label: 'NIS',
                  className: 'col-sticky col-sticky-nis col-subhdr-students-data',
                  headerStyle: 'color: #cccccc !important;',
                  sortable: true,
                  align: 'center',
                  width: '72px',
                  minWidth: '70px',
                  render: (val, row) => {
                    const nisVal = (row.nis || '').trim();
                    return `<span style="color:${nisVal ? 'var(--clr-text-1)' : 'var(--clr-text-3)'}; font-weight:${nisVal ? 'var(--fw-strong)' : 'var(--fw-body)'}; font-size:12px; font-variant-numeric:tabular-nums; line-height:1; white-space:nowrap;" title="NIS: ${escapeHtml(nisVal || '—')}">${escapeHtml(nisVal || '—')}</span>`;
                  }
                },
                {
                  key: 'displayName',
                  label: 'STUDENT NAME',
                  className: 'col-sticky col-sticky-2 col-subhdr-students-data',
                  headerStyle: 'color: #cccccc !important;',
                  sortable: true,
                  width: '180px',
                  minWidth: '140px',
                  render: (val, row) => {
                    const origName = row.displayName || row.name || '';
                    const smartHtml = (typeof renderSmartStudentName === 'function')
                      ? renderSmartStudentName(origName, { nickname: row.nickname || '', studentId: row.id, style: 'color:var(--clr-text-1); font-size:12px; font-weight:var(--fw-body); flex:1; min-width:0;' })
                      : `<span style="color:var(--clr-text-1); font-size:12px; font-weight:var(--fw-body); overflow:hidden; white-space:nowrap; flex:1;">${escapeHtml(origName)}</span>`;
                    return `
                      <div style="overflow:hidden; white-space:nowrap; width:100%; display:flex; align-items:center; gap:2px;"
                           title="${escapeHtml(origName)}&#10;Click name to choose nickname">
                        ${smartHtml}
                      </div>
                    `;
                  }
                },
                ...dynamicAsmCols,
                ...(isOverviewMode ? [
                  {
                    key: 'progressPct',
                    label: 'SCR',
                    shortLabel: 'SCR',
                    microLabel: 'SCR',
                    subSubLabel: isStorytellingClass ? '40%' : '70%',
                    headerTitle: 'Overall Completion Rate % (Exams & Activities Completed)',
                    title: 'Overall Completion Rate %',
                    className: 'col-overall col-overall-prog col-subhdr-theme-overall',
                    headerStyle: 'color: #cccccc !important;',
                    sortable: true,
                    align: 'center',
                    width: '40px',
                    minWidth: '36px',
                    render: (val, row) => {
                      const progVal = Number(row.progressPct ?? 0);
                      const progColor = ((row.completedExamCount > 0 || row.completedCount > 0) && typeof getGradeColorByScore === 'function')
                        ? getGradeColorByScore(progVal, { passThreshold: isStorytellingClass ? 40 : 60 })
                        : 'var(--clr-text-3)';
                      const tip = row.progressTooltip || `${row.completedCount}/${row.totalClassTests} Activities Done (${row.progressPct}%)`;
                      return `
                        <div style="color:${progColor}; font-size:12px; font-weight:var(--fw-body); font-variant-numeric:tabular-nums; line-height:1;" title="${escapeHtml(tip)}">${row.progressPct}%</div>
                      `;
                    }
                  },
                  {
                    key: 'totalAllPoints',
                    label: 'PTS',
                    shortLabel: 'PTS',
                    microLabel: 'PTS',
                    subSubLabel: (() => {
                      const maxVal = (dynamicAsmCols || [])
                        .filter(c => String(c.className || '').includes('col-exam-pts') || String(c.className || '').includes('col-test-theme-total'))
                        .reduce((mx, c) => Math.max(mx, parseInt(c.subSubLabel, 10) || 0), 0);
                      return maxVal > 0 ? String(maxVal) : '';
                    })(),
                    headerTitle: 'Total Points Earned Across All Tests (Tasks/Drills + Exams)',
                    title: 'Total Points (All Tests)',
                    className: 'col-overall col-overall-pts col-subhdr-theme-overall',
                    headerStyle: 'color: #cccccc !important;',
                    sortable: true,
                    align: 'center',
                    width: '48px',
                    minWidth: '42px',
                    render: (val, row) => {
                      const hasAny = (row.allTestsCompletedCount || 0) > 0;
                      if (!hasAny && (!val || val === 0)) {
                        return '<span class="text-muted" style="font-size:12px;">—</span>';
                      }
                      const scoreColor = (typeof getGradeColorByScore === 'function' && row.overallTestPct != null)
                        ? getGradeColorByScore(row.overallTestPct, { passThreshold: isStorytellingClass ? 40 : 60 })
                        : '#cccccc';
                      const displayScore = Math.round(Number(val || 0)).toString();
                      return `
                        <div style="font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums; line-height:1; color:${scoreColor};" title="Total Points (Tasks/Drills + Exams): ${displayScore} pts">
                          ${displayScore}
                        </div>
                      `;
                    }
                  }
                ] : [])
              ]
            });

            requestAnimationFrame(() => {
              fitMatrixToScreen();
              setTimeout(fitMatrixToScreen, 60);
            });
          };

          // Dynamic responsive viewport sizing: fit all rows without vertical scroll & handle dynamic column width allocation
          const fitMatrixToScreen = () => {
            const grid = document.getElementById('class-attendance-grid');
            if (!grid) return;
            const rect = grid.getBoundingClientRect();
            const banner = document.getElementById('bottom-app-banner');
            const bannerHeight = banner ? banner.offsetHeight : 80;
            const lowerPanel = document.querySelector('.attendance-matrix-toolbar.workspace-lower-panel');
            const isEditOn = Boolean(window._classManualScoreEditMode);
            const lowerPanelHeight = (isEditOn && lowerPanel && lowerPanel.offsetHeight > 0) ? (lowerPanel.offsetHeight + 10) : 0;
            // When Edit Mode is OFF, table footer sits flush as the sole 50px lower panel perfectly aligned with .sidebar-footer
            const availHeight = Math.max(260, window.innerHeight - rect.top - bannerHeight - lowerPanelHeight);
            grid.style.height = `${availHeight}px`;

            const rows = grid.querySelectorAll('tbody tr');
            const count = rows.length || 25;
            const headerHeight = 48; // super-header (~24px) + column header (~24px)
            const footerHeight = 50; // summary row strictly 50px height
            const scrollbarHeight = 14;
            const minRowHeight = 24;
            const maxRowHeight = 32;
            const calculatedHeight = (availHeight - headerHeight - footerHeight - scrollbarHeight) / count;
            const rowHeight = Math.min(maxRowHeight, Math.max(minRowHeight, calculatedHeight));

            grid.style.setProperty('--matrix-row-height', `${rowHeight.toFixed(2)}px`);

            // Standard uniform 12px font size and clean cell padding
            grid.style.setProperty('--matrix-font-size', '12px');
            grid.style.setProperty('--matrix-badge-font', '12px');
            grid.style.setProperty('--matrix-cell-padding', '3px 4px');

            // Dynamic horizontal column width allocation across available table width
            const wrap = grid.querySelector('.table-wrap');
            const tbl = wrap?.querySelector('table.datagrid-table');
            const applyClassGridColumnLayout = () => {
              if (!wrap || !tbl) return;
              if (typeof window.autoSizeTableColumns === 'function') {
                window.autoSizeTableColumns(tbl);
              }
              const subRow = tbl.querySelector('thead tr:nth-child(2)');
              const superTh = tbl.querySelector('thead tr:first-child th.super-hdr-students-data, thead tr:first-child th.super-hdr-identity');
              const availWidth = wrap.clientWidth || 0;
              if (subRow && superTh && availWidth > 0) {
                const spanCount = Math.max(1, parseInt(superTh.getAttribute('colspan') || '1', 10));
                const allSubThs = Array.from(subRow.children);
                const subThs = allSubThs.slice(0, spanCount);
                const otherThs = allSubThs.slice(spanCount);
                const colEls = Array.from(tbl.querySelectorAll('colgroup col'));

                // Keep ultra-dense matrices (e.g. 4 topics × 7 grade cols + 4 exam cols = 32 cols) compact inside viewport
                const idTotalW = subThs.reduce((s, th) => s + (parseFloat(th.style.width) || th.offsetWidth || 0), 0);
                const remainingW = Math.max(0, availWidth - idTotalW);
                if (otherThs.length > 0 && remainingW > 0 && (otherThs.length > 16 || (remainingW / otherThs.length) < 54)) {
                  const dataWeights = otherThs.map(th => {
                    const cls = (th.className || '').toLowerCase();
                    if (cls.includes('col-theme-topic-grd-slot')) return 0.9;
                    if (cls.includes('col-comp-type')) return 0.8;
                    if (cls.includes('col-comp-stacked')) return 0.82;
                    if (cls.includes('col-theme-topic-summary')) return 0.95;
                    if (cls.includes('col-exam-grade') || cls.includes('col-overall-grade')) return 1.15;
                    if (cls.includes('col-exam-status')) return 1.35;
                    if (cls.includes('col-exam-score') || cls.includes('col-overall-prog')) return 1.3;
                    if (cls.includes('col-exam-wrd-pts')) return 1.85;
                    if (cls.includes('col-exam-phr-pts')) return 1.7;
                    if (cls.includes('col-exam-pts') || cls.includes('col-overall-pts')) return 1.8;
                    return 1.15;
                  });
                  const totalDW = dataWeights.reduce((s, w) => s + w, 0) || 1;
                  const scaleToFit = availWidth >= 1024;
                  if (scaleToFit) {
                    tbl.style.setProperty('table-layout', 'fixed', 'important');
                    tbl.style.setProperty('width', `${availWidth}px`, 'important');
                    tbl.style.setProperty('max-width', `${availWidth}px`, 'important');
                    let used = 0;
                    otherThs.forEach((th, idx) => {
                      const w = (idx === otherThs.length - 1)
                        ? Math.max(24, remainingW - used)
                        : Math.max(24, Math.floor((dataWeights[idx] / totalDW) * remainingW));
                      used += w;
                      const wPx = `${w}px`;
                      const colEl = colEls[spanCount + idx];
                      if (colEl) {
                        colEl.style.setProperty('width', wPx, 'important');
                        colEl.style.setProperty('min-width', '0px', 'important');
                        colEl.style.setProperty('max-width', wPx, 'important');
                      }
                      th.style.setProperty('width', wPx, 'important');
                      th.style.setProperty('min-width', '0px', 'important');
                      th.style.setProperty('max-width', wPx, 'important');
                    });
                  }
                }

                // Synchronize sticky left offsets pixel-for-pixel (BTC + NIS -> STUDENT NAME)
                const batchTh = subThs.find(th => th.classList.contains('col-sticky-1'));
                const nisTh = subThs.find(th => th.classList.contains('col-sticky-nis'));
                const batchW = batchTh ? (parseFloat(batchTh.style.width) || batchTh.offsetWidth || 60) : 0;
                const nisW = nisTh ? (parseFloat(nisTh.style.width) || nisTh.offsetWidth || 88) : 0;
                grid.style.setProperty('--batch-col-width', `${batchW}px`);
                grid.style.setProperty('--nis-col-width', `${nisW}px`);
                tbl.querySelectorAll('.col-sticky-nis').forEach(el => {
                  el.style.setProperty('left', `${batchW}px`, 'important');
                });
                tbl.querySelectorAll('.col-sticky-2').forEach(el => {
                  el.style.setProperty('left', `${batchW + nisW}px`, 'important');
                });
              }
            };
            applyClassGridColumnLayout();
            if (tbl && !tbl.dataset.sortLayoutBound) {
              tbl.dataset.sortLayoutBound = '1';
              tbl.addEventListener('datagrid:sorted', () => {
                applyClassGridColumnLayout();
                if (typeof window.autoFitStudentNames === 'function') window.autoFitStudentNames(tbl);
              });
            }
            if (wrap && tbl) {

              // Clean standard scrollable layout (no forced zoom shrinking)
              wrap.style.overflowX = (wrap.scrollWidth > wrap.clientWidth + 2) ? 'auto' : 'hidden';
              const totalTableHeight = headerHeight + (count * rowHeight) + footerHeight;
              wrap.style.overflowY = totalTableHeight <= (availHeight - 5) ? 'hidden' : 'auto';
              tbl.style.zoom = '1';
            }

            if (!grid._matrixResizeObserver && typeof ResizeObserver !== 'undefined') {
              grid._matrixResizeObserver = new ResizeObserver(() => {
                requestAnimationFrame(fitMatrixToScreen);
              });
              grid._matrixResizeObserver.observe(grid);
            }
          };

          window.renderAttendanceGridMatrix = renderAttendanceGridMatrix;

          if (!window._attendanceGridEditModeBound) {
            window._attendanceGridEditModeBound = true;
            window.addEventListener('admin-edit-mode-changed', () => {
              if (document.getElementById('class-attendance-grid') && typeof window.renderAttendanceGridMatrix === 'function') {
                window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
              }
            });
          }

          if (typeof renderAttendanceTopPanel === 'function') {
            renderAttendanceTopPanel();
          }
          renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');

          if (window._attendanceResizeHandler) {
            window.removeEventListener('resize', window._attendanceResizeHandler);
          }
          window._attendanceResizeHandler = fitMatrixToScreen;
          window.addEventListener('resize', window._attendanceResizeHandler);

          const countBadge = document.getElementById('class-roster-count-badge');
          if (countBadge) countBadge.textContent = `${initialRosterData.length} Enrolled`;

          const batchFilterSelect = document.getElementById('class-roster-batch-filter');
          if (batchFilterSelect) {
            batchFilterSelect.addEventListener('change', (e) => {
              window._classRosterBatchFilter = e.target.value;
              const filtered = filterRosterData(studentsGridData, window._classRosterBatchFilter);
              if (attendanceGridInstance) attendanceGridInstance.updateData(filtered);
              if (countBadge) countBadge.textContent = `${filtered.length} Enrolled`;
              requestAnimationFrame(fitMatrixToScreen);
            });
          }


        }

        window._currentClassHubContext = {
          classId,
          classTests,
          studentsGridData,
          allAttempts,
          classTestSettings
        };
        window.syncClassHubLowerPanel = syncClassHubLowerPanel;
        window.renderAttendanceGridMatrix = renderAttendanceGridMatrix;

        window.openStorytellingReevalModal = async function(classId, className = 'Storytelling') {
          const existing = document.getElementById('storytelling-reeval-modal-backdrop');
          if (existing) existing.remove();

          const backdrop = document.createElement('div');
          backdrop.id = 'storytelling-reeval-modal-backdrop';
          backdrop.className = 'modal-backdrop';
          backdrop.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
          backdrop.innerHTML = `
            <div class="modal-box" style="max-width:980px;width:94vw;height:80vh;max-height:80vh;padding:0 !important;display:flex;flex-direction:column;overflow:hidden;">
              <div class="modal-header accent-cyan">
                <h3 class="modal-title" style="display:flex;align-items:center;gap:10px;font-size:16px;font-weight:var(--fw-title,800);text-transform:uppercase;margin:0;">
                  ${typeof getSvgIcon === 'function' ? getSvgIcon('mic', 16) : ''}
                  SPEECH RE-EVALUATION — ${escapeHtml(className)}
                </h3>
              </div>
              <div id="storytelling-reeval-body" class="modal-body" style="padding:10px !important;overflow:hidden;flex:1;display:flex;flex-direction:column;min-height:0;">
                ${typeof getLoadingStateHtml === 'function'
                  ? getLoadingStateHtml('Loading CBT Storytelling attempts...')
                  : '<div style="padding:30px;text-align:center;color:var(--admin-text-muted,#94a3b8);font-size:14px;">Loading CBT Storytelling attempts...</div>'}
              </div>
              <div class="modal-footer" style="padding:0 10px !important;">
                <button type="button" id="btn-close-speech-reeval-modal" class="btn btn-modal-close-left">CLOSE</button>
                <button type="button" id="btn-reeval-all-speech" class="btn btn-primary" onclick="window.runAllSpeechReeval(this)" style="min-width:190px;">RE-EVALUATE ALL</button>
              </div>
            </div>
          `;
          document.body.appendChild(backdrop);
          document.getElementById('btn-close-speech-reeval-modal')?.addEventListener('click', () => backdrop.remove());
          backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

          const bodyEl = document.getElementById('storytelling-reeval-body');
          try {
            const sb = await getSupabase();
            let classTestIds = [];
            if (classId) {
              const { data: cTests } = await sb.from('tests').select('id').eq('class_id', classId).is('deleted_at', null);
              classTestIds = (cTests || []).map(t => t.id).filter(Boolean);
            }
            let q = sb.from('attempts')
              .select('id, student_id, test_id, test_title, test_type, percentage, grade, is_passed, submitted_at, is_manual_override')
              .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded'])
              .order('submitted_at', { ascending: false })
              .limit(500);
            if (classTestIds.length > 0) q = q.in('test_id', classTestIds);
            else if (classId) q = q.eq('class_id', classId);
            const { data: atts, error } = await q;
            if (error) throw error;

            const rows = (atts || []).sort((a, b) => {
              const aExam = String(a.test_type || '').toLowerCase() === 'exam' || /\bexam\b/i.test(a.test_title || '') ? 1 : 0;
              const bExam = String(b.test_type || '').toLowerCase() === 'exam' || /\bexam\b/i.test(b.test_title || '') ? 1 : 0;
              if (aExam !== bExam) return bExam - aExam;
              return new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0);
            });
            if (rows.length === 0) {
              bodyEl.innerHTML = `<div style="padding:30px;text-align:center;color:var(--admin-text-muted,#94a3b8);font-size:14px;">No CBT Storytelling attempts found for this class.</div>`;
              return;
            }

            const stIds = [...new Set(rows.map(r => r.student_id).filter(Boolean))];
            const { data: stList } = stIds.length > 0
              ? await sb.from('students').select('id, name').in('id', stIds)
              : { data: [] };
            const stMap = Object.fromEntries((stList || []).map(s => [s.id, s.name]));

            bodyEl.innerHTML = `
              <div class="table-wrap" style="flex:1;min-height:0;max-height:100% !important;overflow:auto;border:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));border-radius:10px;">
                <table class="data-table" style="width:100%;border-collapse:collapse;">
                  <thead>
                    <tr>
                      <th style="height:30px;padding:0 10px;text-align:left !important;">STUDENT NAME</th>
                      <th style="height:30px;padding:0 10px;text-align:left !important;">TEST</th>
                      <th style="height:30px;padding:0 10px;text-align:center !important;">SCR</th>
                      <th style="height:30px;padding:0 10px;text-align:center !important;">GRD</th>
                      <th style="height:30px;padding:0 10px;text-align:center !important;border-right:none !important;">ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map(r => {
                      const sName = stMap[r.student_id] || 'Student';
                      const pct = Number(r.percentage ?? 0);
                      const g = String(r.grade || 'E');
                      const gBg = typeof getGradeColor === 'function' ? getGradeColor(g) : '#94a3b8';
                      const nameHtml = typeof renderSmartStudentName === 'function'
                        ? renderSmartStudentName(sName)
                        : escapeHtml(sName);
                      return `
                        <tr data-reeval-row="${r.id}">
                          <td style="padding:6px 10px;height:40px;font-size:12px;font-weight:var(--fw-strong,600);color:var(--admin-text-main,#f8fafc);white-space:nowrap;border-bottom:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));">${nameHtml}</td>
                          <td style="padding:6px 10px;height:40px;font-size:12px;font-weight:var(--fw-body,400);color:var(--admin-text-muted,#94a3b8);border-bottom:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));">${escapeHtml(r.test_title || '')}</td>
                          <td style="padding:6px 10px;height:40px;text-align:center;font-size:12px;font-weight:var(--fw-strong,600);font-variant-numeric:tabular-nums;color:var(--admin-text-main,#f8fafc);border-bottom:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));" data-reeval-pct>${pct}%</td>
                          <td style="padding:6px 10px;height:40px;text-align:center;font-size:12px;font-weight:var(--fw-title,800);color:${gBg};border-bottom:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));border-right:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));" data-reeval-grd>${escapeHtml(g)}</td>
                          <td style="padding:6px 10px;height:40px;text-align:center;border-bottom:1px solid var(--admin-border-subtle,rgba(255,255,255,0.12));">
                            <button type="button" onclick="window.runSingleSpeechReeval('${r.id}', '${r.student_id}', this)" style="height:30px;min-width:150px;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong,600);background:var(--dark-chrome, #222222);border:none;color:var(--quad-c);cursor:pointer;white-space:nowrap;box-shadow:none;">
                              Speech re-Evaluation
                            </button>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `;
          } catch (err) {
            bodyEl.innerHTML = `<div style="padding:20px;color:var(--grade-e,#ef4444);font-size:14px;">Failed to load attempts: ${escapeHtml(err?.message || String(err))}</div>`;
          }
        };

        window.runSingleSpeechReeval = async function(attemptId, studentId, btnEl, silent = false) {
          if (!attemptId) return false;
          const orig = btnEl ? btnEl.textContent : '';
          if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Scoring...'; }
          try {
            const sb = await getSupabase();
            const [{ data: attRow }, { data: ansRows }] = await Promise.all([
              sb.from('attempts').select('id, test_id, test_title, test_type').eq('id', attemptId).maybeSingle(),
              sb.from('attempt_answers').select('id, student_answer, question_snapshot, accepted_answers_snapshot').eq('attempt_id', attemptId).order('id', { ascending: true })
            ]);
            const rows = ansRows || [];
            if (rows.length === 0) {
              if (!silent && window.showToast) window.showToast('No transcript rows found for this attempt.', 'warning');
              if (btnEl) { btnEl.disabled = false; btnEl.textContent = silent ? 'No Transcript' : orig; }
              return false;
            }
            const firstSnap = typeof rows[0]?.question_snapshot === 'string'
              ? (() => { try { return JSON.parse(rows[0].question_snapshot); } catch { return {}; } })()
              : (rows[0]?.question_snapshot || {});
            const entries = rows.map(r => {
              const s = typeof r.question_snapshot === 'string'
                ? (() => { try { return JSON.parse(r.question_snapshot); } catch { return {}; } })()
                : (r.question_snapshot || {});
              return { question: s.question_text || s.questionText || '', answer: r.student_answer || '' };
            });
            const firstAns = rows[0];
            let snapObj = {};
            try { snapObj = JSON.parse(firstAns.accepted_answers_snapshot || '{}'); } catch (_) {}
            const isDialogueAtt = Array.isArray(snapObj?.chat_log) && snapObj.chat_log.length > 0
              || String(firstSnap?.answer_type || firstSnap?.mode || '').toLowerCase() === 'dialogue';
            const invokeBody = isDialogueAtt && Array.isArray(snapObj?.chat_log)
              ? {
                  mode: 'dialogue',
                  studentId,
                  topic: firstSnap.topic || attRow?.test_title || 'Storytelling',
                  targetVocab: Array.isArray(firstSnap.target_vocab) ? firstSnap.target_vocab : [],
                  chatLog: snapObj.chat_log
                }
              : {
                  mode: 'monologue',
                  studentId,
                  topic: firstSnap.topic || attRow?.test_title || 'Storytelling',
                  targetVocab: Array.isArray(firstSnap.target_vocab) ? firstSnap.target_vocab : [],
                  entries
                };
            const { data: aiRes, error: aiErr } = await sb.functions.invoke('speech-evaluation', {
              body: invokeBody
            });
            if (aiErr || !aiRes?.success || !aiRes?.data) {
              throw new Error(aiErr?.message || aiRes?.error || 'speech-evaluation failed');
            }
            const holistic = aiRes.data;
            let pct = Math.max(0, Math.min(100, Math.round(Number(holistic.final_score ?? 0))));
            const isExamAtt = String(attRow?.test_type || '').toLowerCase() === 'exam';
            const compQ = Number(holistic.completed_questions ?? entries.filter(e => String(e.answer || '').trim().length > 0).length);
            const totQ = Math.max(1, Number(holistic.total_questions ?? entries.length ?? 1));
            if (!isDialogueAtt && compQ < totQ) {
              pct = Math.round(pct * (compQ / totQ));
            }
            const scorePt = pct;
            const passThreshold = 40;
            const isPassed = isExamAtt ? (pct >= passThreshold) : (pct >= passThreshold || Boolean(holistic.task_completed));
            const gradeSym = typeof calculateGrade === 'function' ? calculateGrade(pct, { passThreshold }) : (holistic.grade || 'C');
            const nowIso = new Date().toISOString();

            snapObj.monologue_holistic = holistic;

            await Promise.all([
              sb.from('attempt_answers').update({ accepted_answers_snapshot: JSON.stringify(snapObj), updated_at: nowIso }).eq('id', firstAns.id),
              sb.from('attempts').update({
                score: scorePt,
                total_questions: 100,
                percentage: pct,
                effective_score: pct,
                grade: gradeSym,
                is_passed: isPassed,
                pass_threshold_snapshot: passThreshold,
                updated_at: nowIso
              }).eq('id', attemptId)
            ]);

            if (typeof clearAdminCache === 'function') clearAdminCache();
            const tr = btnEl?.closest('tr');
            if (tr) {
              const pctEl = tr.querySelector('[data-reeval-pct]');
              const grdEl = tr.querySelector('[data-reeval-grd]');
              if (pctEl) pctEl.textContent = `${pct}%`;
              if (grdEl) {
                const gBg = typeof getGradeColor === 'function' ? getGradeColor(gradeSym) : '#94a3b8';
                grdEl.style.color = gBg;
                grdEl.textContent = gradeSym;
              }
            }
            if (btnEl) { btnEl.disabled = false; btnEl.textContent = '✓ Updated'; }
            return true;
          } catch (err) {
            if (!silent && window.showToast) window.showToast('Speech re-Evaluation failed: ' + (err?.message || err), 'error');
            if (btnEl) { btnEl.disabled = false; btnEl.textContent = silent ? 'Failed' : orig; }
            return false;
          }
        };

        window.runAllSpeechReeval = async function(allBtnEl) {
          const bodyEl = document.getElementById('storytelling-reeval-body');
          if (!bodyEl) return;
          const rows = Array.from(bodyEl.querySelectorAll('tr[data-reeval-row]'));
          const pending = rows.filter(tr => {
            const btn = tr.querySelector('button[onclick*="runSingleSpeechReeval"]');
            return btn && btn.textContent.trim() !== '✓ Updated';
          });
          if (pending.length === 0) {
            if (allBtnEl) allBtnEl.textContent = '✓ ALL UPDATED';
            return;
          }
          if (allBtnEl) allBtnEl.disabled = true;
          let okCount = 0;
          let skipCount = 0;
          for (let i = 0; i < pending.length; i++) {
            const tr = pending[i];
            const btn = tr.querySelector('button[onclick*="runSingleSpeechReeval"]');
            const oc = btn?.getAttribute('onclick') || '';
            const m = oc.match(/runSingleSpeechReeval\('([^']+)'\s*,\s*'([^']+)'/);
            if (!m) { skipCount++; continue; }
            if (allBtnEl) allBtnEl.textContent = `RUNNING ${i + 1}/${pending.length}...`;
            const ok = await window.runSingleSpeechReeval(m[1], m[2], btn, true);
            if (ok) okCount++; else skipCount++;
            if (i < pending.length - 1) await new Promise(r => setTimeout(r, 350));
          }
          if (allBtnEl) {
            allBtnEl.disabled = false;
            allBtnEl.textContent = `✓ DONE (${okCount} UPDATED, ${skipCount} SKIPPED)`;
          }
        };

        window.reEvaluateStorytellingAttempt = async function(attemptId, studentId, studentName, themeCode, topicCode, component, taskId, btnEl) {
          if (!attemptId) return;
          const origHtml = btnEl ? btnEl.innerHTML : '';
          if (btnEl) {
            btnEl.disabled = true;
            btnEl.textContent = 'Scoring...';
          }
          try {
            const sb = await getSupabase();
            const [{ data: attRow }, { data: ansRows }] = await Promise.all([
              sb.from('attempts').select('id, test_id, test_title, test_type').eq('id', attemptId).maybeSingle(),
              sb.from('attempt_answers').select('id, student_answer, question_snapshot, accepted_answers_snapshot').eq('attempt_id', attemptId).order('id', { ascending: true })
            ]);
            const rows = ansRows || [];
            if (rows.length === 0) {
              if (window.showToast) window.showToast('No transcript rows found for this attempt.', 'warning');
              return;
            }
            const firstSnap = typeof rows[0]?.question_snapshot === 'string'
              ? (() => { try { return JSON.parse(rows[0].question_snapshot); } catch { return {}; } })()
              : (rows[0]?.question_snapshot || {});
            const entries = rows.map(r => {
              const s = typeof r.question_snapshot === 'string'
                ? (() => { try { return JSON.parse(r.question_snapshot); } catch { return {}; } })()
                : (r.question_snapshot || {});
              return { question: s.question_text || s.questionText || '', answer: r.student_answer || '' };
            });
            const firstAns = rows[0];
            let snapObj = {};
            try { snapObj = JSON.parse(firstAns.accepted_answers_snapshot || '{}'); } catch (_) {}
            const isDialogueAtt = Array.isArray(snapObj?.chat_log) && snapObj.chat_log.length > 0
              || String(firstSnap?.answer_type || firstSnap?.mode || '').toLowerCase() === 'dialogue';
            const invokeBody = isDialogueAtt && Array.isArray(snapObj?.chat_log)
              ? {
                  mode: 'dialogue',
                  studentId,
                  topic: firstSnap.topic || attRow?.test_title || 'Storytelling',
                  targetVocab: Array.isArray(firstSnap.target_vocab) ? firstSnap.target_vocab : [],
                  chatLog: snapObj.chat_log
                }
              : {
                  mode: 'monologue',
                  studentId,
                  topic: firstSnap.topic || attRow?.test_title || 'Storytelling',
                  targetVocab: Array.isArray(firstSnap.target_vocab) ? firstSnap.target_vocab : [],
                  entries
                };
            const { data: aiRes, error: aiErr } = await sb.functions.invoke('speech-evaluation', {
              body: invokeBody
            });
            if (aiErr || !aiRes?.success || !aiRes?.data) {
              throw new Error(aiErr?.message || aiRes?.error || 'speech-evaluation failed');
            }
            const holistic = aiRes.data;
            let pct = Math.max(0, Math.min(100, Math.round(Number(holistic.final_score ?? 0))));
            const isExamAtt = String(attRow?.test_type || '').toLowerCase() === 'exam';
            const compQ = Number(holistic.completed_questions ?? entries.filter(e => String(e.answer || '').trim().length > 0).length);
            const totQ = Math.max(1, Number(holistic.total_questions ?? entries.length ?? 1));
            if (!isDialogueAtt && compQ < totQ) {
              pct = Math.round(pct * (compQ / totQ));
            }
            const scorePt = pct;
            const passThreshold = 40;
            const isPassed = isExamAtt ? (pct >= passThreshold) : (pct >= passThreshold || Boolean(holistic.task_completed));
            const gradeSym = typeof calculateGrade === 'function' ? calculateGrade(pct, { passThreshold }) : (holistic.grade || 'C');
            const nowIso = new Date().toISOString();

            snapObj.monologue_holistic = holistic;

            await Promise.all([
              sb.from('attempt_answers').update({ accepted_answers_snapshot: JSON.stringify(snapObj), updated_at: nowIso }).eq('id', firstAns.id),
              sb.from('attempts').update({
                score: scorePt,
                total_questions: 100,
                percentage: pct,
                effective_score: pct,
                grade: gradeSym,
                is_passed: isPassed,
                pass_threshold_snapshot: passThreshold,
                updated_at: nowIso
              }).eq('id', attemptId)
            ]);

            if (typeof clearAdminCache === 'function') clearAdminCache();
            await window.showStudentTopicAttemptsModal(studentId, studentName, themeCode, topicCode, component, taskId);
          } catch (err) {
            console.error('[Re-evaluate AI] Error:', err);
            if (window.showToast) window.showToast('Re-evaluation failed: ' + (err?.message || err), 'error');
            if (btnEl) {
              btnEl.disabled = false;
              btnEl.innerHTML = origHtml;
            }
          }
        };

        window.showStudentTopicAttemptsModal = async function(studentId, studentName, themeCode, topicCode, component, targetTaskId) {
          const tc = String(themeCode || '').trim().toUpperCase();
          const comp = String(component || 'words').toLowerCase();
          const compLabel = comp === 'phrases' ? 'Phrases' : 'Words';

          // Quadrant color mapping
          const quadColors = {
            'A': (window.TOPSCORE_QUAD_COLORS && window.TOPSCORE_QUAD_COLORS.A) || 'var(--quad-a, #ef4444)',
            'B': (window.TOPSCORE_QUAD_COLORS && window.TOPSCORE_QUAD_COLORS.B) || 'var(--quad-b, #facc15)',
            'C': (window.TOPSCORE_QUAD_COLORS && window.TOPSCORE_QUAD_COLORS.C) || 'var(--quad-c, #22c55e)',
            'D': (window.TOPSCORE_QUAD_COLORS && window.TOPSCORE_QUAD_COLORS.D) || 'var(--quad-d, #a855f7)'
          };
          const themeColor = quadColors[tc] || 'var(--quad-c)';

          // Find task info from current class hub context or fallback
          const contextTests = window._currentClassHubContext?.classTests || [];
          let currentTask = contextTests.find(t => t.id === targetTaskId);
          if (!currentTask) {
            const topicMatches = contextTests.filter(t => String(t.payload?.topic_code || '').toUpperCase() === String(topicCode).toUpperCase() || (t.shell_code && t.shell_code.includes(topicCode)));
            if (comp === 'phrases') {
              currentTask = topicMatches.find(t => t.payload?.category === 'phrases' || /PHRASE/i.test(t.shell_code || t.title || '')) || topicMatches[0];
            } else {
              currentTask = topicMatches.find(t => !(t.payload?.category === 'phrases' || /PHRASE/i.test(t.shell_code || t.title || ''))) || topicMatches[0];
            }
          }
          const taskId = currentTask?.id || targetTaskId || '';
          const taskTitle = currentTask?.title || `Theme ${tc} Topic ${topicCode} ${compLabel}`;
          const taskCode = currentTask?.shell_code || `TOPIC-${topicCode}-${compLabel.toUpperCase()}`;
          const expectedMaxQ = (typeof getAsmExpectedMax === 'function' ? getAsmExpectedMax(currentTask) : (Number(currentTask?.payload?.total_questions || currentTask?.total_questions || 10))) || 10;
          // Dynamic target: read from task payload, then class context settings, fallback 7
          const _modalTaskReps = Number(currentTask?.payload?.task_repetitions || 0);
          const _modalCtxReps = Number(window._currentClassHubContext?.classTestSettings?.taskRepetitions || 0);
          const targetReps = _modalTaskReps || _modalCtxReps || 3;

          // Collect attempts from memory context
          const memoryAttempts = (window._currentClassHubContext?.allAttempts || []).filter(a => {
            if (a.student_id !== studentId) return false;
            if (taskId && (a.test_id === taskId || a.Test_id === taskId)) return true;
            if (currentTask && (a.test_id === currentTask.id || a.Test_id === currentTask.id)) return true;
            return false;
          });

          // Fetch freshest attempts directly from Supabase DB to ensure 100% accuracy
          let studentAttempts = [...memoryAttempts];
          try {
            const sb = await getSupabase();
            if (sb && (taskId || studentId)) {
              let q = sb.from('attempts')
                .select('id, test_id, score, total_questions, percentage, grade, status, started_at, submitted_at, created_at, forgiven_reason, is_forgiven')
                .eq('student_id', studentId);
              if (taskId) {
                q = q.eq('test_id', taskId);
              }
              const { data: dbAtts } = await q.order('created_at', { ascending: true });
              if (dbAtts && dbAtts.length > 0) {
                studentAttempts = dbAtts;
              }
            }
          } catch (err) {
            console.warn('Error fetching fresh attempts for modal:', err);
          }

          // Filter only valid submitted / evaluated attempts matching requested component (words vs phrases)
          const validAttempts = studentAttempts.filter(a => {
            const st = String(a.status || '').toLowerCase();
            if (!['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st)) return false;
            const sec = typeof getAttemptSection === 'function' ? getAttemptSection(a) : 'words';
            return comp === 'phrases' ? sec === 'phrases' : sec !== 'phrases';
          });

          // Find best attempt
          let bestAttempt = null;
          validAttempts.forEach(a => {
            const aTotal = Number(a.total_questions || expectedMaxQ);
            const aScore = Number(a.score ?? 0);
            const aPct = Number(a.percentage ?? (aTotal > 0 ? (aScore / aTotal) * 100 : 0));
            if (!bestAttempt) {
              bestAttempt = { ...a, total: aTotal, score: aScore, pct: aPct };
            } else {
              const bScoreDiff = aScore - bestAttempt.score;
              if (bScoreDiff > 0 || (bScoreDiff === 0 && aPct > bestAttempt.pct)) {
                bestAttempt = { ...a, total: aTotal, score: aScore, pct: aPct };
              }
            }
          });

          const completedReps = validAttempts.length;
          const isTargetReached = completedReps >= targetReps;

          // Remove any existing modal
          const existing = document.getElementById('student-topic-attempts-modal-backdrop');
          if (existing) existing.remove();

          // Helper: format date
          function formatAttemptDate(dateStr) {
            if (!dateStr) return '—';
            try {
              const d = new Date(dateStr);
              if (isNaN(d.getTime())) return dateStr;
              const day = String(d.getDate()).padStart(2, '0');
              const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
              const month = months[d.getMonth()];
              const year = d.getFullYear();
              const hours = String(d.getHours()).padStart(2, '0');
              const mins = String(d.getMinutes()).padStart(2, '0');
              return `${day} ${month} ${year}, ${hours}:${mins}`;
            } catch (_) {
              return dateStr;
            }
          }

          // Create Backdrop
          const backdrop = document.createElement('div');
          backdrop.id = 'student-topic-attempts-modal-backdrop';
          backdrop.className = 'modal-backdrop-custom';
          backdrop.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(5,8,15,0.78);backdrop-filter: none;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;animation:fadeIn 0.15s ease-out;';

          backdrop.innerHTML = `
            <div class="topic-attempts-dialog" style="max-width:820px; width:94vw; max-height:80vh; background:transparent; border:none; border-radius:10px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 25px 60px -15px rgba(0,0,0,0.85);">
              <!-- Standardized 40px Title Area (§1.5.1 Centered Title & Perimeter Border) -->
              <div class="modal-header title-area" style="height:40px !important; min-height:40px !important; max-height:40px !important; padding:0 20px !important; border-bottom:none !important; border-radius:10px 10px 0 0 !important; display:flex !important; align-items:center !important; justify-content:center !important; text-align:center !important; background:var(--dark-chrome) !important; box-sizing:border-box !important; flex-shrink:0 !important; margin:0 !important;">
                <div style="display:inline-flex; align-items:center; gap:10px;">
                  <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${themeColor}; box-shadow: none !important; flex-shrink:0;"></span>
                  <h3 class="modal-title" style="margin:0 !important; font-family:var(--fm-font-display,'Inter',sans-serif) !important; font-size:16px !important; font-weight:var(--fw-strong) !important; color:#cccccc !important; line-height:1 !important; letter-spacing:0.04em !important; text-transform:uppercase !important;">
                    THEME ${escapeHtml(tc)} · TOPIC ${escapeHtml(topicCode)} ${escapeHtml(compLabel).toUpperCase()} — ATTEMPT DETAILS
                  </h3>
                </div>
              </div>

              <!-- Scrollable Body (§1.5.3 Single-Screen Max Height Limit) -->
              <div class="modal-body" style="flex:1; overflow-y:auto; padding:20px 20px; background:var(--admin-surface-subtle, #0d1424); display:flex; flex-direction:column; gap:20px;">
                <!-- Header Summary Card -->
                <div style="background:#131c2e; border:none; border-radius:10px; padding:20px 20px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:20px;">
                  <div style="display:flex; flex-direction:column; gap:4px; min-width:200px;">
                    <div style="font-size:12px; font-weight:var(--fw-strong); color:#64748b; text-transform:uppercase; letter-spacing:0.05em;">Student</div>
                    <div style="font-family:var(--fm-font-display,'Inter',sans-serif); font-size:16px; font-weight:var(--fw-strong); color:#cccccc;">
                      ${escapeHtml(studentName)}
                    </div>
                    <div style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-body);">
                      ${escapeHtml(taskTitle)} <span style="color:#64748b;">(${escapeHtml(taskCode)})</span>
                    </div>
                  </div>

                  <!-- Quick Stats Strip (Single-Layer Containment §1.2.3) -->
                  <div style="display:flex; align-items:center; flex-wrap:wrap;">
                    <!-- Repetitions Progress -->
                    <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:0 20px; border-right:1px solid rgba(255,255,255,0.08);">
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase;">Repetitions</span>
                      <span style="font-family:var(--fm-font-display,'Inter',sans-serif); font-size:16px; font-weight:var(--fw-strong); color:${isTargetReached ? 'var(--grade-a)' : (completedReps > 0 ? 'var(--quad-c)' : '#94a3b8')}; font-variant-numeric:tabular-nums;">
                        ${completedReps} / ${targetReps}
                      </span>
                    </div>

                    <!-- Best Rate -->
                    <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:0 20px; border-right:1px solid rgba(255,255,255,0.08);">
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase;">Best Rate</span>
                      <span style="font-family:var(--fm-font-display,'Inter',sans-serif); font-size:16px; font-weight:var(--fw-strong); color:${bestAttempt ? (typeof getGradeColorByScore === 'function' ? getGradeColorByScore(bestAttempt.pct) : '#cccccc') : '#94a3b8'}; font-variant-numeric:tabular-nums;">
                        ${bestAttempt ? `${Math.round(bestAttempt.pct)}%` : '—'}
                      </span>
                    </div>

                    <!-- Best Grade Badge -->
                    <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:0 0 0 20px;">
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); text-transform:uppercase; margin-bottom:2px;">Grade</span>
                      ${(() => {
                        if (!bestAttempt) return '<span style="color:#64748b; font-size:16px;">—</span>';
                        const gSym = String(bestAttempt.grade || (typeof calculateGrade === 'function' ? calculateGrade(bestAttempt.pct) : 'C')).trim();
                        const gColor = typeof getGradeColor === 'function' ? getGradeColor(gSym) : (TOPSCORE_COLORS[gSym] || '#94a3b8');
                        return `<span class="grade-circle" style="display:inline-flex; width:26px; height:30px; border-radius:50%; align-items:center; justify-content:center; font-family:var(--fm-font-display,'Inter',sans-serif); font-weight:var(--fw-strong); font-size:12px; color:#ffffff; background:${gColor}; box-shadow:0 1px 4px rgba(0,0,0,0.3);">${escapeHtml(gSym)}</span>`;
                      })()}
                    </div>
                  </div>
                </div>

                <!-- Attempts Table Section -->
                <div style="border:none; border-radius:10px; overflow:hidden; background:var(--admin-bg-card, #111111);">
                  <table class="topic-attempts-table" style="width:100%; border-collapse:collapse;">
                    <thead>
                      <tr>
                        <th style="width:60px; text-align:center;">ATTEMPT</th>
                        <th style="text-align:center; padding:0 10px;">SUBMISSION TIME</th>
                        <th style="width:90px; text-align:center;">ITEMS</th>
                        <th style="width:80px; text-align:center;">SCR</th>
                        <th style="width:80px; text-align:center;">PTS</th>
                        <th style="width:70px; text-align:center;">GRD</th>
                        <th style="width:120px; text-align:center;">STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${validAttempts.length > 0 ? validAttempts.map((att, idx) => {
                        const totalQ = Number(att.total_questions || expectedMaxQ);
                        const rawScore = Number(att.score ?? 0);
                        const pctVal = Number(att.percentage ?? (totalQ > 0 ? Math.round((rawScore / totalQ) * 100) : 0));
                        const roundedPts = Math.round(rawScore);
                        const gradeSym = String(att.grade || (typeof calculateGrade === 'function' ? calculateGrade(pctVal) : 'C')).trim();
                        const gradeBg = typeof getGradeColor === 'function' ? getGradeColor(gradeSym) : (TOPSCORE_COLORS[gradeSym] || '#94a3b8');
                        const rateColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pctVal) : '#cccccc';
                        const isBest = bestAttempt && att.id === bestAttempt.id;
                        const dateFormatted = formatAttemptDate(att.submitted_at || att.created_at);
                        const isStorytellingModal = /STR|STT/i.test(taskCode) || String(currentTask?.payload?.module || currentTask?.answer_type || '').toLowerCase() === 'monologue' || totalQ === 5;
                        const safeStuName = String(studentName || '').replace(/'/g, "\\'");

                        return `
                          <tr class="${isBest ? 'is-best-attempt' : ''}">
                            <td style="font-weight:var(--fw-strong); color:#cccccc;">
                              #${idx + 1}
                              ${isBest ? '<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-a); margin-left:4px;">★ BEST</span>' : ''}
                            </td>
                            <td style="text-align:left; padding-left:20px; color:var(--admin-text-main, #cbd5e1); font-size:12px;">
                              ${escapeHtml(dateFormatted)}
                            </td>
                            <td style="font-weight:var(--fw-strong); color:#cccccc;">
                              ${rawScore} / ${totalQ}
                            </td>
                            <td style="font-weight:var(--fw-strong); color:${rateColor};">
                              ${pctVal}%
                            </td>
                            <td style="font-weight:var(--fw-strong); color:${rateColor};">
                              ${roundedPts}
                            </td>
                            <td>
                              <span class="grade-circle" style="display:inline-flex; width:24px; height:20px; border-radius:50%; align-items:center; justify-content:center; font-family:var(--fm-font-display,'Inter',sans-serif); font-weight:var(--fw-strong); font-size:12px; color:#ffffff; background:${gradeBg};">
                                ${escapeHtml(gradeSym)}
                              </span>
                            </td>
                            <td>
                              <div style="display:inline-flex; align-items:center; gap:6px;">
                                <span style="display:inline-flex; align-items:center; gap:4px; font-weight:var(--fw-strong); font-size:12px; color:${pctVal === 0 ? 'var(--grade-c)' : 'var(--grade-a)'};">
                                  ${getSvgIcon('check-circle', 13)} ${pctVal === 0 ? 'PENDING AI' : 'COMPLETED'}
                                </span>
                                ${isStorytellingModal ? `
                                  <button type="button" onclick="window.reEvaluateStorytellingAttempt('${att.id}', '${studentId}', '${safeStuName}', '${tc}', '${topicCode}', '${comp}', '${taskId}', this)" style="height:30px; padding:0 10px; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45); color:var(--quad-c); cursor:pointer; white-space:nowrap;">
                                    Speech re-Evaluation
                                  </button>
                                ` : ''}
                              </div>
                            </td>
                          </tr>
                        `;
                      }).join('') : `
                        <tr>
                          <td colspan="7" style="padding:40px 20px; text-align:center; color:#64748b;">
                            No submitted attempts recorded yet for ${escapeHtml(studentName)} on this topic component.
                          </td>
                        </tr>
                      `}
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Standardized 60px CTA Area (Centered Single Button Clay SSOT) -->
              <div class="modal-footer cta-area" style="height:60px !important; min-height:60px !important; max-height:60px !important; border-top:none !important; display:flex !important; align-items:center !important; justify-content:center !important; background:var(--admin-bg-card, #111111) !important; flex-shrink:0 !important; margin:0 !important; padding:0 10px !important; gap:10px !important;">
                <button type="button" id="btn-close-topic-attempts-modal" style="height:40px; line-height:40px; padding:0 20px; border-radius:10px; font-family:var(--fm-font-sans,'Inter',sans-serif); font-size:12px; font-weight:var(--fw-strong); text-transform:uppercase; letter-spacing:0.05em; background:var(--grade-e); border:none; color:#ffffff; cursor:pointer; transition:transform 0.16s cubic-bezier(0.22,1,0.36,1), box-shadow 0.2s ease;">
                  CLOSE
                </button>
              </div>
            </div>
          `;

          // Close modal function
          function closeModal() {
            backdrop.remove();
            document.removeEventListener('keydown', handleKeyDown);
          }

          function handleKeyDown(e) {
            if (e.key === 'Escape') {
              closeModal();
            }
          }

          // Attach listeners
          backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) closeModal();
          });

          const closeBtn = backdrop.querySelector('#btn-close-topic-attempts-modal');
          if (closeBtn) {
            closeBtn.onclick = (e) => {
              e.stopPropagation();
              closeModal();
            };
          }

          document.addEventListener('keydown', handleKeyDown);
          document.body.appendChild(backdrop);
        };

        window.toggleAttendanceManualEditMode = (forceState = null) => {
          const btn = document.getElementById('btn-subpanel-manual');
          if (btn) {
            btn.click();
          } else if (forceState !== null) {
            window._classManualScoreEditMode = Boolean(forceState);
            if (window._classManualScoreEditMode) {
              document.body.classList.add('class-manual-edit-on');
            } else {
              document.body.classList.remove('class-manual-edit-on');
            }
            if (typeof window.syncClassHubLowerPanel === 'function') window.syncClassHubLowerPanel('attendance');
            if (typeof window.renderAttendanceGridMatrix === 'function') window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
          }
        };

        // Delegated listener for the 3 Sub Panel Action Buttons: Manual (Cyan), Remedi (Yellow), Forgive (Red)
        if (!window._classHubSubpanelDelegationBound) {
          window._classHubSubpanelDelegationBound = true;
          document.addEventListener('click', async (e) => {
            const manualBtn = e.target.closest('#btn-subpanel-manual');
            if (manualBtn) {
              e.preventDefault();
              e.stopPropagation();

              if (window._classManualScoreEditMode) {
                // User pressed Done Editing (Manual)
                if (window.hasDirtyManualDrafts && window.hasDirtyManualDrafts()) {
                  window.openManualSavePrompt(
                    // Save action
                    async () => {
                      try {
                        await window.saveAllManualDrafts();
                        window._classManualScoreEditMode = false;
                        document.body.classList.remove('class-manual-edit-on');
                        if (typeof window.syncClassHubLowerPanel === 'function') {
                          window.syncClassHubLowerPanel('attendance');
                        }
                        if (window.renderClassHub) {
                          await window.renderClassHub(document.getElementById('admin-content-area'));
                        }
                      } catch (err) {
                        console.error('Failed to save manual edits:', err);
                      }
                    },
                    // Cancel / Discard action
                    () => {
                      window._manualInputState.drafts = {};
                      window._classManualScoreEditMode = false;
                      document.body.classList.remove('class-manual-edit-on');
                      if (typeof showToast === 'function') showToast('Edit changes discarded.', 'info');
                      if (typeof window.syncClassHubLowerPanel === 'function') {
                        window.syncClassHubLowerPanel('attendance');
                      }
                      if (typeof window.renderAttendanceGridMatrix === 'function') {
                        window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
                      }
                    }
                  );
                } else {
                  window._classManualScoreEditMode = false;
                  document.body.classList.remove('class-manual-edit-on');
                  if (typeof showToast === 'function') showToast('Table Edit completed and locked.', 'info');
                  if (typeof window.renderAttendanceGridMatrix === 'function') {
                    window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
                  }
                  if (typeof window.syncClassHubLowerPanel === 'function') {
                    window.syncClassHubLowerPanel('attendance');
                  }
                }
              } else {
                window._classManualScoreEditMode = true;
                document.body.classList.add('class-manual-edit-on');
                if (typeof showToast === 'function') showToast('Table Edit Mode ACTIVE: Enter scores/points directly. Press "Done Editing" when finished to save.', 'info');
                if (typeof window.renderAttendanceGridMatrix === 'function') {
                  window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
                }
                if (typeof window.syncClassHubLowerPanel === 'function') {
                  window.syncClassHubLowerPanel('attendance');
                }
              }
              return;
            }
          });

          window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
              if (window._classManualScoreEditMode) {
                if (window.hasDirtyManualDrafts && window.hasDirtyManualDrafts()) {
                  window.openManualSavePrompt(
                    async () => {
                      try {
                        await window.saveAllManualDrafts();
                        window._classManualScoreEditMode = false;
                        document.body.classList.remove('class-manual-edit-on');
                        if (typeof window.syncClassHubLowerPanel === 'function') {
                          window.syncClassHubLowerPanel('attendance');
                        }
                        if (window.renderClassHub) {
                          await window.renderClassHub(document.getElementById('admin-content-area'));
                        }
                      } catch (err) {
                        console.error('Failed to save manual edits:', err);
                      }
                    },
                    () => {
                      window._manualInputState.drafts = {};
                      window._classManualScoreEditMode = false;
                      document.body.classList.remove('class-manual-edit-on');
                      if (typeof showToast === 'function') showToast('Edit changes discarded.', 'info');
                      if (typeof window.syncClassHubLowerPanel === 'function') {
                        window.syncClassHubLowerPanel('attendance');
                      }
                      if (typeof window.renderAttendanceGridMatrix === 'function') {
                        window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
                      }
                    }
                  );
                } else {
                  window._classManualScoreEditMode = false;
                  document.body.classList.remove('class-manual-edit-on');
                  if (typeof window.renderAttendanceGridMatrix === 'function') {
                    window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL');
                  }
                  if (typeof window.syncClassHubLowerPanel === 'function') {
                    window.syncClassHubLowerPanel('attendance');
                  }
                }
              }
            }
          });
        }

        document.getElementById('btn-sync-class-tests')?.addEventListener('click', async () => {
          const btn = document.getElementById('btn-sync-class-tests');
          if (!btn) return;
          const targetClassId = classId;
          if (!targetClassId) return;

          try {
            const oldHtml = btn.innerHTML;
            btn.innerHTML = `${getSvgIcon('clock', 14)} Syncing...`;
            btn.disabled = true;
            if (window.showLoading) window.showLoading(`Synchronizing tests for ${currentClass?.name || 'Class'}...`);

            const { syncAllCurriculumTests, clearAdminCache, clearApiCache } = await import('../api.js?v=20270101_v735');
            if (window._classHubCache) delete window._classHubCache[targetClassId];
            clearAdminCache();
            clearApiCache();
            const res = await syncAllCurriculumTests({ classId: targetClassId, force: true });
            clearAdminCache();
            clearApiCache();
            if (window._classHubCache) delete window._classHubCache[targetClassId];

            if (window.hideLoading) window.hideLoading();
            btn.innerHTML = oldHtml;
            btn.disabled = false;

            const msg = `Class Tests synced: ${res.createdCount} new test shells created, ${res.updatedCount} updated!`;
            if (window.showToast) window.showToast(msg, 'success');

            if (window.renderClassHub) {
              window.renderClassHub(document.getElementById('admin-content-area'));
            }
          } catch (err) {
            if (window.hideLoading) window.hideLoading();
            btn.innerHTML = `${getSvgIcon('refresh', 14)} Sync Tests`;
            btn.disabled = false;
            console.error(err);
            if (window.showToast) window.showToast('Sync failed: ' + err.message, 'error');
          }
        });


        document.getElementById('btn-open-generator-from-class')?.addEventListener('click', async () => {
          try {
            const { openAutoGenerateModal } = await import('./auto-gen-modal.js?v=20270101_v735');
            await openAutoGenerateModal({
              explicitClassId: classId,
              onComplete: () => {
                if (window._classHubCache) delete window._classHubCache[classId];
                window.renderClassHub(document.getElementById('admin-content-area'));
              }
            });
          } catch (err) {
            console.error(err);
            showToast('Failed to open wizard: ' + err.message, 'error');
          }
        });

        if (classId) {
          window._classHubCache[classId] = {
            timestamp: isFresh ? cached.timestamp : Date.now(),
            snapshot: {
              allClasses,
              allTests,
              allStudents,
              allPrograms,
              allBatches,
              allLevels,
              allVault,
              allInstitutions,
              allClassLevels,
              allAttempts,
              storyWeeklyAttMap,
              storyWeeklyAttMax
            }
          };
        }

      } catch (e) {
        console.error('[renderClassHub error]:', e);
        area.innerHTML = `<div class="empty-state"><p style="color:var(--grade-e);">Failed to load class data: ${escapeHtml(e?.message || 'Unknown error')}</p></div>`;
      }
    }
    window.renderClassHub = renderClassHub;

    window.addEventListener('popstate', (e) => {
      const hash = window.location.hash.substring(1);
      const parsed = parseHashRoute(hash);
      if (parsed.section === 'profile-student' && parsed.studentId) {
        const batchStudentIds = e.state?.batchStudentIds || [];
        openStudentProfile(parsed.studentId, batchStudentIds, true);
        return;
      }
      const targetSec = aliasSectionMap[parsed.section] || parsed.section;
      if (targetSec) {
        applySubRouteState(targetSec, parsed.subTab, parsed.params, parsed.section);
        loadSection(targetSec, true);
      }
    });

    // ──── Auto-Hide Sidebar Drawer Toggle ────
    const sidebarToggleBtn = document.getElementById('sidebar-toggle');
    const adminSidebar = document.getElementById('admin-sidebar');
    const sidebarOverlay = document.getElementById('sidebar-overlay');

    function openSidebar() {
      adminSidebar.classList.add('open');
      sidebarOverlay.classList.remove('hidden');
    }
    function closeSidebar() {
      adminSidebar.classList.remove('open');
      sidebarOverlay.classList.add('hidden');
    }

    sidebarToggleBtn?.addEventListener('click', () => {
      adminSidebar.classList.contains('open') ? closeSidebar() : openSidebar();
    });
    sidebarOverlay?.addEventListener('click', closeSidebar);
    adminSidebar?.addEventListener('click', (e) => {
      if (e.target.closest('.admin-nav-item')) {
        closeSidebar();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && adminSidebar?.classList.contains('open')) {
        closeSidebar();
      }
    });

    // ──── Sub-nav item click ────
    document.querySelectorAll('.admin-nav-item').forEach(item => {
      item.addEventListener('click', () => {
        document.querySelectorAll('.admin-nav-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');
        loadSection(item.dataset.sub);
        closeSidebar();
      });
    });

    // ──── Global String & HTML Utilities ────
    // escapeHtml / escHtml imported canonically

    function formatTestDisplayName(Test, classContext = '') {
      if (!Test) return '—';
      if (typeof formatTestDisplay === 'function') {
        const formatted = formatTestDisplay(Test);
        if (formatted?.fullTitle) return formatted.fullTitle;
      }
      return Test.title || Test.name || 'Test';
    }
    window.formatTestDisplayName = formatTestDisplayName;

    function formatAnswerType(atype) {
      if (!atype) return 'Written Test';
      if (atype === 'speech_to_text' || atype === 'spoken') return 'Speaking Test';
      if (atype === 'written') return 'Written Test';
      if (atype === 'multiple_choice' || atype === 'selection') return 'Selection';
      if (atype === 'dropdown') return 'Dropdown';
      return atype.replace('_', ' ');
    }

    var _currentSection = null;
    var _loadSectionSeq = 0;
    async function loadSection(section, skipHistory = false) {
      if (!section) return;
      if (isTutorRole()) {
        const allowedSections = ['class-hub', 'test-access'];
        if (!allowedSections.includes(section)) {
          showToast('Restricted: Tutor access is limited to Class Hub (Test Sessions & Grades).', 'warning');
          section = 'class-hub';
        }
      }
      const parsed = parseHashRoute(section);
      let rawSection = parsed.section || section;
      section = aliasSectionMap[rawSection] || rawSection;
      if (isTutorRole() && !['class-hub', 'test-access'].includes(section)) {
        section = 'class-hub';
        rawSection = 'class-hub';
      }
      applySubRouteState(section, parsed.subTab, parsed.params, rawSection);

      const thisSeq = ++_loadSectionSeq;
      try {
        localStorage.setItem('topscore_admin_last_section', rawSection);
        sessionStorage.setItem('topscore_admin_last_section', rawSection);
      } catch (err) {}
      if (!skipHistory && window.location.hash.substring(1) !== rawSection) {
        window.history.pushState(null, '', `#${rawSection}`);
      }
      _currentSection = section;
      window._activeSectionAlias = rawSection; // the hash alias

      if (typeof window._cleanupProfileView === 'function') {
        window._cleanupProfileView();
        window._cleanupProfileView = null;
      }
      if (section !== 'classes-hub') {
        window.switchCurriculumTab = null;
      }

      // Highlight active sub-nav item (support direct key and alias), excluding dynamic sidebar class and program items
      document.querySelectorAll('.admin-nav-item:not(.sidebar-class-item):not(.sidebar-program-item)').forEach(i => {
        const sub = i.dataset.sub;
        const mappedSub = aliasSectionMap[sub] || sub;
        i.classList.toggle('active', sub === rawSection || sub === section || mappedSub === section);
      });
      // If we navigate away from class-hub, clear the active state of all class items
      if (rawSection !== 'class-hub') {
        document.querySelectorAll('.sidebar-class-item').forEach(i => i.classList.remove('active'));
      } else {
        const selId = window._selectedClassId;
        document.querySelectorAll('.sidebar-class-item').forEach(i => {
          i.classList.toggle('active', !selId || i.getAttribute('data-class-id') === selId);
        });
      }

      // If we navigate away from students, clear the active state of all program items
      if (rawSection !== 'students') {
        document.querySelectorAll('.sidebar-program-item').forEach(i => i.classList.remove('active'));
      } else {
        const selProgId = window._filterProgramId || localStorage.getItem('topscore_selected_program_id');
        document.querySelectorAll('.sidebar-program-item').forEach(i => {
          i.classList.toggle('active', !selProgId || i.getAttribute('data-program-id') === selProgId);
        });
      }
      const alumniNav = document.querySelector('.admin-nav-item[data-sub="alumni"]');
      if (alumniNav) {
        alumniNav.classList.toggle('active', rawSection === 'alumni' || section === 'alumni');
      }

      // Reset topbar container with default section title (or views will elevate their KPI tabs)
      const topbarTabsEl = document.getElementById('topbar-tabs-container');
      if (topbarTabsEl) {
        let secTitle = sectionTitles[section] || section;
        if (rawSection === 'alumni' || section === 'alumni') {
          secTitle = 'Alumni';
        } else if (rawSection === 'students' && (window._selectedProgramName || localStorage.getItem('topscore_selected_program_name'))) {
          secTitle = (window._selectedProgramName || localStorage.getItem('topscore_selected_program_name'));
        }
        topbarTabsEl.innerHTML = `<div class="topbar-default-title" id="topbar-title">${secTitle}</div>`;
      }
      // Reset bottom infobar by default on section change
      if (window.setBottomInfobar) window.setBottomInfobar(null, null);
      const area = document.getElementById('admin-content-area');
      const isSwitchingToClassHub = section === 'class-hub';
      const isSameSection = area.dataset.currentSection === section;
      // Do not wipe area with blanket spinner if entering class-hub, re-rendering same section, or performing fast tenant switch
      if (!isSwitchingToClassHub && !window._isTenantSwitchRender && (!isSameSection || !area.children.length)) {
        area.innerHTML = getLoadingStateHtml('Loading...');
      }
      area.dataset.currentSection = section;

      try {
        switch(section.toLowerCase()) {
          case 'english-area':
            await renderEnglishArea(area);
            break;
          case 'organization':
            await renderCurriculum(area);
            break;
          case 'classes-hub': {
            const curriculumTabs = [
              { id: 'CLASSES',             icon: getSvgIcon('layers', 14), label: 'Classes & Standards' },
              { id: 'FORMULAS',            icon: getSvgIcon('award', 14),  label: 'Scoring Formulas',       val: 8,  valColor: 'var(--grade-b)' },
              { id: 'EVALUATIONS_RUBRICS', icon: getSvgIcon('book', 14),       label: 'Evaluations & Rubrics',  val: 17, valColor: 'var(--quad-a)' },
              { id: 'SIMULATOR',           icon: getSvgIcon('calculator', 14), label: 'CEC Grade Calculator',   val: 'CEC',  valColor: 'var(--primary-tactical)' }
            ];
            let activeCurrTab = window._curriculumActiveTab || localStorage.getItem('topscore_admin_curriculum_tab') || 'CLASSES';
            if (!curriculumTabs.some(t => t.id === activeCurrTab)) activeCurrTab = 'CLASSES';
            const renderUnifiedCurriculumTab = async (tabId) => {
              activeCurrTab = tabId;
              window._curriculumActiveTab = tabId;
              try { localStorage.setItem('topscore_admin_curriculum_tab', tabId); } catch (_) {}
              if (window.setTopbarTabs) {
                window.setTopbarTabs(curriculumTabs, tabId, 'window.switchCurriculumTab');
              }
              if (tabId === 'CLASSES') {
                await renderClassesHub(area);
              } else {
                await renderExamRules(area, tabId);
              }
            };
            window.switchCurriculumTab = async (tabId) => {
              await renderUnifiedCurriculumTab(tabId);
            };
            await renderUnifiedCurriculumTab(activeCurrTab);
            break;
          }
          case 'institutions':
            return window.loadSection ? window.loadSection('organization') : renderCurriculum(area);
          case 'class_instances':     return loadSection('class-hub');
          case 'topics':
          case 'question_types':
          case 'vocab_vault':             await renderVocabularyVault(area); break;
          case 'drive-sheets':            await renderDriveSheets(area); break;
          case 'modules':                 await renderModules(area); break;
          case 'alumni':
            window._isAlumniMainPanel = true;
            window._filterBatchStatus = 'alumni';
            await _renderStudentsModule(area, { isAlumniPanel: true });
            break;
          case 'students':
            window._isAlumniMainPanel = false;
            await _renderStudentsModule(area);
            break;

          case 'questions':
          case 'import-questions':
          case 'export-questions':    return loadSection('vocab_vault');

          case 'results':             await renderResults(area); break;
          case 'settings':
            const settingTabs = [
              { id: 'site',    icon: getSvgIcon('lock', 14),  title: 'Site Settings',  label: 'Cost Guard & Engine' },
              { id: 'audit',   icon: getSvgIcon('shield', 14),  title: 'Activity Logs',   label: 'Audit & Security Trail' },
              { id: 'health',  icon: getSvgIcon('activity', 14),  title: 'Data Health',     label: 'Integrity Diagnostics' },
              { id: 'recycle', icon: getSvgIcon('trash', 14), title: 'Recycle Bin',     label: 'Restoration Vault' }
            ];
            let activeSettingTab = window._activeSettingTab || localStorage.getItem('topscore_admin_settings_tab') || 'site';
            const renderSettingSection = async () => {
              // Elevate settings navigation to topbar
              if (window.setTopbarTabs) {
                window.setTopbarTabs(settingTabs, activeSettingTab, 'window._switchSettingTab');
              }
              if (window.setBottomInfobar) {
                window.setBottomInfobar(
                  `<div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);"><span>${getSvgIcon('lock', 14)} TopsCore System Settings &amp; Security Protocols</span></div>`,
                  `<div style="display:inline-flex; align-items:center; gap:8px;"><span style="font-size: 12px; color:#64748b; font-weight:var(--fw-strong);">Build 2026.11 • Operational</span></div>`
                );
              }
              area.innerHTML = `<div id="unified-settings-content" style="padding-top: 0.75rem;"></div>`;
              const sArea = area.querySelector('#unified-settings-content');
              if (activeSettingTab === 'site') await renderSettings(sArea);
              else if (activeSettingTab === 'audit') await renderAuditLog(sArea);
              else if (activeSettingTab === 'health') await renderDataHealth(sArea);
              else if (activeSettingTab === 'recycle') await renderRecycleBin(sArea);
            };
            window._switchSettingTab = async (tabId) => {
              activeSettingTab = tabId;
              window._activeSettingTab = tabId;
              try {
                localStorage.setItem('topscore_admin_settings_tab', tabId);
                if (window.history && window.history.replaceState) {
                  window.history.replaceState(null, '', `#settings?tab=${tabId}`);
                }
              } catch (_) {}
              await renderSettingSection();
            };
            await renderSettingSection();
            break;
          case 'student-registration':
            await renderStudentsRegistration(area);
            break;
          case 'tests':
            window._classHubActiveTab = 'tests';
            try { localStorage.setItem('topscore_admin_class_hub_tab', 'tests'); } catch (_) {}
            await renderClassHub(area);
            break;
          case 'class-hub':           await renderClassHub(area); break;
          case 'dashboard':           await renderDashboard(area); break;

          default: area.innerHTML = `<div class="empty-state"><div class="empty-state__icon" style="color:#64748b;">${getSvgIcon('settings', 32)}</div><h3>${sectionTitles[section] || section}</h3><p>This section is under development.</p></div>`;
        }
        if (thisSeq === _loadSectionSeq && typeof captureTenantRouteState === 'function') {
          captureTenantRouteState(getActiveTenant());
        }
      } catch(e) {
        console.error('[loadSection] CAUGHT ERROR:', e);
        if (thisSeq !== _loadSectionSeq) {
          console.warn('[loadSection] superseded during loading:', section);
          return;
        }
        console.error('[loadSection] error:', section, e);
        area.innerHTML = `
          <div class="empty-state card mt-4" style="padding:3.5rem 1.5rem; text-align:center; max-width:600px; margin:2rem auto; border:1px solid rgba(239,68,68,0.3); background:rgba(239,68,68,0.04);">
            <div style="font-size: 30px; margin-bottom:1rem; color:var(--grade-e);">${getSvgIcon('alert-triangle', 30)}</div>
            <h3 style="color:var(--clr-text-1); font-size: 16px; font-weight:var(--fw-strong); margin-bottom:0.5rem;">Section Loading Interrupted</h3>
            <p class="text-danger text-sm" style="margin-bottom:1.5rem; word-break:break-word;">${escapeHtml(e?.message || 'An unexpected error occurred.')}</p>
            <div class="d-flex gap-3 justify-center">
              <button class="btn btn-primary btn-sm" onclick="window.loadSection('${section}')">&#8635; Retry Section</button>
              <button class="btn btn-secondary btn-sm" onclick="window.location.reload()">Reload Application</button>
            </div>
          </div>
        `;
      }
    }

    // ──── INDIVIDUAL STUDENT PROFILE (Detailed Progress, Correct/Incorrect Counts, Batch Navigation) ────
    // ─── INDIVIDUAL STUDENT REPORT (A4 Printable Dossier Delegator) ───
    async function openStudentProfile(studentId, batchStudentIds = [], skipHistory = false) {
      if (typeof window.showStudentDossierModal === 'function') {
        return window.showStudentDossierModal(studentId);
      }
      const sm = await import('./student-management.js?v=20270101_v735');
      if (typeof sm.showStudentDossierModal === 'function') {
        return sm.showStudentDossierModal(studentId);
      }
    }

// Global edit/delete handlers
window._editRecord = async (section, id, jsonStr) => {
  if (isTutorRole()) {
    showToast('Permission denied: Tutor accounts cannot edit records.', 'warning');
    return;
  }
  let record;
  try {
    record = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
  } catch (err) {
    console.error('Failed to parse record JSON for edit:', err);
    return;
  }
  await openCrudModal(section, record);
};

let _deleteSection = null;
let _deleteId = null;
let _cascadeStudentIds = [];
let _cascadeBatchIds = [];
let _cascadeProgramIds = [];

window._deleteRecord = async (section, id, name) => {
  if (isTutorRole()) {
    showToast('Permission denied: Tutor accounts cannot delete records.', 'warning');
    return;
  }
  _deleteSection = section || window._currentSection || 'batches';
  _deleteId = id;
  _cascadeStudentIds = [];
  _cascadeBatchIds = [];
  _cascadeProgramIds = [];

  const modal = document.getElementById('delete-modal');
  const msgEl = document.getElementById('delete-modal-message');
  const titleEl = document.getElementById('delete-modal-title');
  const confirmBtn = document.getElementById('delete-confirm-btn');

  if (!modal || !msgEl) return;

  titleEl.textContent = 'PERMANENT DELETION';
  const targetValEl = document.getElementById('delete-target-val');
  if (targetValEl) {
    const secLabel = (_deleteSection || 'Record').replace(/s$/, '').toUpperCase();
    const displayName = name ? `${name}` : '';
    const idSnippet = id ? `(ID: ${id.substring(0, 8)}...)` : '';
    targetValEl.textContent = `${secLabel}: ${displayName} ${idSnippet}`.trim();
  }
  confirmBtn.innerHTML = `${getSvgIcon('trash', 14)} Delete Record`;
  confirmBtn.disabled = false;
  confirmBtn.className = 'btn btn-danger';

  // Check dependencies for batches, programs, and institutions
  if (_deleteSection === 'batches') {
    msgEl.innerHTML = `<span class="loader"></span> Checking enrolled students...`;
    modal.classList.remove('hidden');

    try {
      const sb = await getSupabase();
      const { data: students } = await sb.from('students')
        .select('id, name')
        .eq('batch_id', id)
        .is('deleted_at', null);

      if (students && students.length > 0) {
        _cascadeStudentIds = students.map(s => s.id);
        titleEl.textContent = `Delete Batch "${escapeHtml(name)}"?`;
        msgEl.innerHTML = `
          <div style="text-align:left; background:rgba(var(--grade-e-rgb),0.12); border:1px solid rgba(var(--grade-e-rgb),0.35); border-radius:10px; padding:10px; margin-bottom:10px;">
            <div style="font-weight:var(--fw-strong); color:var(--grade-e); font-size: 16px; margin-bottom:6px;">${getSvgIcon('alert-triangle', 16)} Connected Data Alert</div>
            <div style="font-size: 12px; color:var(--clr-text-1); margin-bottom:6px;">
              This Batch currently has <strong>${students.length} enrolled student(s)</strong>.
            </div>
            <div style="font-size: 12px; color:var(--clr-text-2); line-height:1.4;">
              To prevent loose/orphaned data, deleting this batch will cascade soft-delete all <strong>${students.length} student(s)</strong>. All historical attempt logs and grades are preserved in the database.
            </div>
          </div>
          <p class="text-xs text-muted" style="margin:0;">Are you sure you want to proceed with cascade deletion?</p>
        `;
        confirmBtn.textContent = `Delete Batch & ${students.length} Student(s)`;
        return;
      }
    } catch (e) {
      console.warn('Error checking batch students:', e);
    }
  } else if (_deleteSection === 'programs') {
    msgEl.innerHTML = `<span class="loader"></span> Checking program connections...`;
    modal.classList.remove('hidden');

    try {
      const sb = await getSupabase();
      const { data: batches } = await sb.from('batches')
        .select('id, name')
        .eq('program_id', id)
        .is('deleted_at', null);

      const bIds = (batches || []).map(b => b.id);
      _cascadeBatchIds = bIds;

      let filterStr = `program_id.eq.${id}`;
      if (bIds.length > 0) filterStr += `,batch_id.in.(${bIds.join(',')})`;

      const { data: students } = await sb.from('students')
        .select('id, name')
        .or(filterStr)
        .is('deleted_at', null);

      const studentCount = students ? students.length : 0;
      if (students) _cascadeStudentIds = students.map(s => s.id);

      if (bIds.length > 0 || studentCount > 0) {
        titleEl.textContent = `Delete Program "${escapeHtml(name)}"?`;
        msgEl.innerHTML = `
          <div style="text-align:left; background:rgba(var(--grade-e-rgb),0.12); border:1px solid rgba(var(--grade-e-rgb),0.35); border-radius:10px; padding:10px; margin-bottom:10px;">
            <div style="font-weight:var(--fw-strong); color:var(--grade-e); font-size: 16px; margin-bottom:6px;">${getSvgIcon('alert-triangle', 16)} Connected Data Alert</div>
            <div style="font-size: 12px; color:var(--clr-text-1); margin-bottom:6px;">
              This Program contains <strong>${bIds.length} batch(es)</strong> and <strong>${studentCount} student(s)</strong>.
            </div>
            <div style="font-size: 12px; color:var(--clr-text-2); line-height:1.4;">
              Deleting this program will cascade soft-delete all <strong>${bIds.length} batch(es)</strong> and <strong>${studentCount} student(s)</strong> so no loose or disconnected records remain.
            </div>
          </div>
          <p class="text-xs text-muted" style="margin:0;">Are you sure you want to proceed with cascade deletion?</p>
        `;
        confirmBtn.textContent = `Delete Program & Everything In It`;
        return;
      }
    } catch (e) {
      console.warn('Error checking program dependencies:', e);
    }
  } else if (_deleteSection === 'institutions') {
    msgEl.innerHTML = `<span class="loader"></span> Checking institution connections...`;
    modal.classList.remove('hidden');

    try {
      const sb = await getSupabase();
      const { data: progs } = await sb.from('programs')
        .select('id, name')
        .eq('institution_id', id)
        .is('deleted_at', null);

      const pIds = (progs || []).map(p => p.id);
      _cascadeProgramIds = pIds;

      let bIds = [];
      if (pIds.length > 0) {
        const { data: batches } = await sb.from('batches')
          .select('id, name')
          .in('program_id', pIds)
          .is('deleted_at', null);
        bIds = (batches || []).map(b => b.id);
      }
      _cascadeBatchIds = bIds;

      let filterStr = `institution_id.eq.${id}`;
      if (pIds.length > 0) filterStr += `,program_id.in.(${pIds.join(',')})`;
      if (bIds.length > 0) filterStr += `,batch_id.in.(${bIds.join(',')})`;

      const { data: students } = await sb.from('students')
        .select('id, name')
        .or(filterStr)
        .is('deleted_at', null);

      const studentCount = students ? students.length : 0;
      if (students) _cascadeStudentIds = students.map(s => s.id);

      if (pIds.length > 0 || bIds.length > 0 || studentCount > 0) {
        titleEl.textContent = `Delete Institution "${escapeHtml(name)}"?`;
        msgEl.innerHTML = `
          <div style="text-align:left; background:rgba(var(--grade-e-rgb),0.12); border:1px solid rgba(var(--grade-e-rgb),0.35); border-radius:10px; padding:10px; margin-bottom:10px;">
            <div style="font-weight:var(--fw-strong); color:var(--grade-e); font-size: 16px; margin-bottom:6px;">${getSvgIcon('alert-triangle', 16)} Connected Hierarchy Alert</div>
            <div style="font-size: 12px; color:var(--clr-text-1); margin-bottom:6px;">
              This Institution contains <strong>${pIds.length} program(s)</strong>, <strong>${bIds.length} batch(es)</strong>, and <strong>${studentCount} student(s)</strong>.
            </div>
            <div style="font-size: 12px; color:var(--clr-text-2); line-height:1.4;">
              Deleting this institution will cascade soft-delete all connected programs, batches, and students. No loose data will remain.
            </div>
          </div>
          <p class="text-xs text-muted" style="margin:0;">Are you sure you want to proceed?</p>
        `;
        confirmBtn.textContent = `Delete Institution & All Connected Data`;
        return;
      }
    } catch (e) {
      console.warn('Error checking institution dependencies:', e);
    }
  }

  // Default simple soft delete message
  msgEl.textContent = `Are you sure you want to delete this record? This action will remove the record from active view. Historical data is preserved.`;
  modal.classList.remove('hidden');
};