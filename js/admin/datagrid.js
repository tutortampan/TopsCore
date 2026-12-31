import { escapeHtml } from '../app.js?v=20261230_v726';

const _measureCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
const _measureCtx = _measureCanvas ? _measureCanvas.getContext('2d') : null;

/**
 * High-performance offscreen canvas text measurement to determine best-fit column width.
 * Replaces expensive DOM cloning to guarantee smooth, sub-millisecond double-click auto-resizing.
 */
export function calculateColumnAutoWidth(th, cells = [], footerCells = []) {
  if (!_measureCtx || !th) return Math.max(60, th?.scrollWidth || 100);
  const thStyle = window.getComputedStyle(th);
  _measureCtx.font = `${thStyle.fontWeight || '700'} ${thStyle.fontSize || '12px'} ${thStyle.fontFamily || 'Inter, sans-serif'}`;
  let maxWidth = _measureCtx.measureText(th.textContent.trim().replace(/\s+/g, ' ')).width + 28;
  const sampleLimit = Math.min(cells.length, 60);
  for (let i = 0; i < sampleLimit; i++) {
    const cell = cells[i];
    if (!cell || cell.classList.contains('table-spacer-cell') || cell.style.display === 'none') continue;
    let text = '';
    const cellView = cell.querySelector('.student-cell-view');
    const input = cell.querySelector('input, select');
    if (cellView && typeof window !== 'undefined' && window.getComputedStyle(cellView).display !== 'none') {
      text = cellView.textContent.trim().replace(/\s+/g, ' ');
    } else if (input) {
      text = input.value || input.placeholder || '';
    } else {
      text = cell.textContent.trim().replace(/\s+/g, ' ');
    }
    if (!text) continue;
    const cellStyle = window.getComputedStyle(cell);
    _measureCtx.font = `${cellStyle.fontWeight || '500'} ${cellStyle.fontSize || '12px'} ${cellStyle.fontFamily || 'Inter, sans-serif'}`;
    const cellW = _measureCtx.measureText(text).width + 26;
    if (cellW > maxWidth) maxWidth = cellW;
  }
  // Also measure footer summary cells to prevent under-sizing
  for (let i = 0; i < footerCells.length; i++) {
    const cell = footerCells[i];
    if (!cell || cell.style.display === 'none') continue;
    const text = cell.textContent.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    const cellStyle = window.getComputedStyle(cell);
    _measureCtx.font = `${cellStyle.fontWeight || '700'} ${cellStyle.fontSize || '12px'} ${cellStyle.fontFamily || 'Inter, sans-serif'}`;
    const cellW = _measureCtx.measureText(text).width + 26;
    if (cellW > maxWidth) maxWidth = cellW;
  }
  return Math.max(50, Math.min(550, Math.ceil(maxWidth)));
}

/**
 * SSOT 3-Tier Header Abbreviation Dictionary (ui-invariants.md §4.2.2)
 * Full Form -> 5-Letter Medium Form -> 3-Letter Micro Form
 */
export const HEADER_ABBREVIATIONS = {
  'LEVEL': { full: 'LEVEL', medium: 'LEVEL', short: 'LVL' },
  'PHOTO': { full: 'PHOTO', medium: 'PHOTO', short: 'PIC' },
  'PICTURE': { full: 'PICTURE', medium: 'PHOTO', short: 'PIC' },
  'PIC': { full: 'PHOTO', medium: 'PHOTO', short: 'PIC' },
  'GENDER': { full: 'M/F', medium: 'M/F', short: 'M/F' },
  'SEX': { full: 'M/F', medium: 'M/F', short: 'M/F' },
  'NAME': { full: 'NAME', medium: 'NAME', short: 'NM' },
  'STUDENT NAME': { full: 'STUDENT NAME', medium: 'STUDT', short: 'STD' },
  'DATE OF BIRTH': { full: 'DOB', medium: 'DOB', short: 'DOB' },
  'DOB': { full: 'DOB', medium: 'DOB', short: 'DOB' },
  'BIRTH DATE': { full: 'DOB', medium: 'DOB', short: 'DOB' },
  'BIRTH': { full: 'DOB', medium: 'DOB', short: 'DOB' },
  'AGE': { full: 'AGE', medium: 'AGE', short: 'AGE' },
  'EDUCATION': { full: 'EDUCATION', medium: 'EDUCT', short: 'EDU' },
  'ADDRESS': { full: 'ADDRESS', medium: 'ADDR', short: 'ADR' },
  'REGENCY': { full: 'REGENCY', medium: 'RGNCY', short: 'REG' },
  'CITY / REGENCY': { full: 'REGENCY', medium: 'RGNCY', short: 'REG' },
  'CITY/REGENCY': { full: 'REGENCY', medium: 'RGNCY', short: 'REG' },
  'CITY': { full: 'REGENCY', medium: 'RGNCY', short: 'REG' },
  'DISTRICT': { full: 'DISTRICT', medium: 'DISTR', short: 'DST' },
  'VILLAGE': { full: 'VILLAGE', medium: 'VILLG', short: 'VLG' },
  'CITY / DISTRICT': { full: 'REGENCY', medium: 'REGEN', short: 'RGC' },
  'PROVINCE': { full: 'PROVINCE', medium: 'PROVN', short: 'PRV' },
  'STATUS': { full: 'STATUS', medium: 'STS', short: 'STS' },
  'STS': { full: 'STATUS', medium: 'STS', short: 'STS' },
  'TASK': { full: 'TASK', medium: 'TASK', short: 'TSK' },
  'DONE': { full: 'DONE', medium: 'DONE', short: 'DONE' },
  'PASSED': { full: 'PASSED', medium: 'PASSD', short: 'PAS' },
  'PASS': { full: 'PASS', medium: 'PASS', short: 'PASS' },
  'ACTION': { full: 'ACTION', medium: 'ACTON', short: 'ACT' },
  'ACTIONS': { full: 'ACTIONS', medium: 'ACTON', short: 'ACT' },
  'PROGRESS': { full: 'PROGRESS', medium: 'PRGRS', short: 'PGS' },
  'DONE': { full: 'DONE', medium: 'DONE', short: 'DONE' },
  'RATE': { full: 'SCR', medium: 'SCR', short: 'SCR' },
  'SCORE': { full: 'SCR', medium: 'SCR', short: 'SCR' },
  'POINTS': { full: 'PTS', medium: 'PTS', short: 'PTS' },
  'POINT': { full: 'PTS', medium: 'PTS', short: 'PTS' },
  'PTS': { full: 'PTS', medium: 'PTS', short: 'PTS' },
  'GRADE': { full: 'GRADE', medium: 'GRD', short: 'GRD' },
  'GRD': { full: 'GRADE', medium: 'GRD', short: 'GRD' },
  'BATCH': { full: 'BATCH', medium: 'BATCH', short: 'BTC' },
  'PROGRAM': { full: 'PROGRAM', medium: 'PROGM', short: 'PRG' },
  'INSTITUTION': { full: 'INSTITUTION', medium: 'INSTN', short: 'INS' },
  'AVERAGE': { full: 'AVERAGE', medium: 'AVERG', short: 'AVG' },
  'EVALUATED': { full: 'EVALUATED', medium: 'EVAL', short: 'EVL' },
  'MISTAKES': { full: 'MISTAKES', medium: 'ERRS', short: 'ERR' },
  'ERROR RATE': { full: 'ERROR RATE', medium: 'ERR %', short: 'ERR' },
  'ERROR DIAGNOSIS': { full: 'ERROR DIAGNOSIS', medium: 'DIAG', short: 'DIAG' },
  'STUDENT MISTAKES (TOP MISTAKES)': { full: 'STUDENT MISTAKES (TOP MISTAKES)', medium: 'TOP MISTAKES', short: 'MISTAKES' },
  'TARGET VOCABULARY': { full: 'TARGET VOCABULARY', medium: 'VOCAB', short: 'VCB' },
  'ATTENDANCE': { full: 'ATTENDANCE', medium: 'ATTND', short: 'ATT' },
  'PERCENTAGE': { full: 'PERCENTAGE', medium: 'PERCT', short: 'PCT' },
  'REMEDIAL': { full: 'REMEDIAL', medium: 'REMED', short: 'RMD' },
  'QUESTIONS': { full: 'QUESTIONS', medium: 'QUEST', short: 'QST' },
  'DURATION': { full: 'DURATION', medium: 'DURAT', short: 'DRT' },
  'TOTAL': { full: 'TOTAL', medium: 'TOTAL', short: 'TTL' },
  'VOCABULARY': { full: 'VOCABULARY', medium: 'VOCAB', short: 'VCB' },
  'SPEAKING': { full: 'SPEAKING', medium: 'SPEAK', short: 'SPK' },
  'BASIC ENGLISH': { full: 'BASIC ENGLISH', medium: 'BASIC', short: 'BSC' },
  'STORYTELLING': { full: 'STORYTELLING', medium: 'STORY', short: 'STR' },
  'GRAMMAR': { full: 'GRAMMAR', medium: 'GRAMR', short: 'GRM' }
};

/**
 * Dynamically resolves header text based on column width (in pixels)
 * Width < 55px -> 3-letter micro abbreviation
 * Width < 85px -> 5-letter medium abbreviation
 * Width >= 85px -> full title
 */
export function resolveHeaderLabel(label, widthPx, shortOverride = null, microOverride = null) {
  let cleanLabel = String(label || '').trim();
  if (cleanLabel.includes('<')) {
    cleanLabel = cleanLabel.replace(/<[^>]*>/g, '').trim();
  }
  const key = cleanLabel.toUpperCase();
  const rule = HEADER_ABBREVIATIONS[key];

  if (widthPx != null && widthPx < 55) {
    if (microOverride) return microOverride;
    if (rule && rule.short) return rule.short;
  }
  if (widthPx != null && widthPx < 85) {
    if (shortOverride) return shortOverride;
    if (rule && rule.medium) return rule.medium;
  }

  if (rule) return rule.full;
  return cleanLabel;
}

if (typeof window !== 'undefined') {
  window.HEADER_ABBREVIATIONS = HEADER_ABBREVIATIONS;
  window.resolveHeaderLabel = resolveHeaderLabel;
}

export class DataGrid {
  constructor({ container, tableId = null, data = [], columns = [], pageSize = 50, searchKeys = [], emptyStateHtml = '<p>No records found.</p>', bulkActions = false, onBulkAction = null, onRowClick = null, stickyActionCol = false, sortComparator = null, initialSortKey = null, initialSortAsc = true, superHeaders = null, summaryRow = null, tableLayout = null, rowClassName = null, hideToolbar = false, autoFitOnMount = false }) {
    this.container = typeof container === 'string' ? document.getElementById(container) : container;
    this.tableId = tableId || arguments[0]?.tableId || null;
    this.autoFitOnMount = Boolean(autoFitOnMount || arguments[0]?.autoFitOnMount);
    this.rowClassName = rowClassName;
    if (!this.container) {
      console.warn('[DataGrid] Container element not found or not in DOM:', container);
      return;
    }
    if (this.container._datagridInstance && typeof this.container._datagridInstance.destroy === 'function') {
      this.container._datagridInstance.destroy();
    }
    this.container._datagridInstance = this;
    this.rawData = data;
    this.filteredData = [...data];
    // Add default hidden property if not present
    this.columns = columns.map(c => ({...c, hidden: !!c.hidden}));
    this.pageSize = pageSize;
    this.currentPage = 1;
    this.searchKeys = searchKeys;
    this.emptyStateHtml = emptyStateHtml;
    this.sortKey = initialSortKey;
    this.sortAsc = initialSortAsc;
    this.bulkActions = bulkActions;
    this.customBulkActions = arguments[0]?.customBulkActions || [];
    this.selectedIds = new Set();
    this.onBulkAction = onBulkAction;
    this.onRowClick = onRowClick;
    this.stickyActionCol = stickyActionCol;
    this.sortComparator = sortComparator;
    this.superHeaders = superHeaders;
    this.summaryRow = summaryRow;
    this.tableLayout = tableLayout;
    this.hideToolbar = Boolean(hideToolbar || arguments[0]?.hideToolbar);

    if (this.sortKey) this.sortData();
    this.init();
  }

  init() {
    if (!this.container) return;
    this.container.innerHTML = `
      ${this.hideToolbar ? '' : `
      <div class="datagrid-toolbar" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:10px; flex-wrap:wrap;">
        <div class="datagrid-search" style="flex:1; min-width:200px; display:flex; gap:10px; align-items:center;">
          <div class="datagrid-search-wrap" style="position:relative; max-width:320px; width:100%;">
            <input type="text" class="form-control datagrid-search-input" placeholder="Search... (Ctrl+K)" style="width:100%; padding-right:2rem;" />
            <button type="button" class="datagrid-search-clear hidden" style="position:absolute; right:8px; top:50%; transform:translateY(-50%); background:transparent; border:none; color:var(--clr-text-3); cursor:pointer; font-size: 12px; padding:2px 4px;" title="Clear search">✕</button>
          </div>
          <div class="datagrid-columns-dropdown" style="position:relative;">
            <button class="btn btn-secondary btn-sm datagrid-cols-btn" style="height:100%;">Columns</button>
            <div class="datagrid-cols-menu hidden" style="position:absolute; top:100%; left:0; background:var(--clr-bg-2); border:1px solid var(--clr-border); padding:0.5rem; border-radius:10px; z-index:100; min-width:180px; max-height:320px; overflow-y:auto; box-shadow:0 10px 20px rgba(0,0,0,0.3);">
            </div>
          </div>
        </div>
        <div class="datagrid-actions" style="display:flex; gap:10px; align-items:center;">
          <span class="datagrid-count text-muted text-sm" style="margin-right:10px;"></span>
          ${this.bulkActions ? (
             this.customBulkActions.length > 0
              ? this.customBulkActions.map((btn, i) => `<button class="btn ${btn.className || 'btn-secondary'} btn-sm datagrid-custom-bulk-btn hidden" data-idx="${i}">${btn.label} (<span class="datagrid-bulk-count">0</span>)</button>`).join(' ')
              : `<button class="btn btn-secondary btn-sm datagrid-bulk-btn hidden">Bulk Action (<span class="datagrid-bulk-count">0</span>)</button>`
          ) : ''}
        </div>
      </div>
      `}
      <div class="table-wrap">
        <table class="datagrid-table" id="${this.tableId || ''}" style="width:100%; position:relative; ${this.tableLayout ? `table-layout:${this.tableLayout};` : ''}">
          <colgroup class="datagrid-colgroup"></colgroup>
          <thead class="datagrid-thead">
          </thead>
          <tbody class="datagrid-tbody"></tbody>
          <tfoot class="datagrid-tfoot"></tfoot>
        </table>
      </div>
      <div class="datagrid-pagination" style="${this.hideToolbar ? 'display:none;' : 'display:flex; justify-content:center; align-items:center; gap:10px; margin-top:10px;'}">
      </div>
    `;

    this.colgroup = this.container.querySelector('.datagrid-colgroup');
    this.thead = this.container.querySelector('.datagrid-thead');
    this.tbody = this.container.querySelector('.datagrid-tbody');
    this.tfoot = this.container.querySelector('.datagrid-tfoot');
    this.searchInput = this.container.querySelector('.datagrid-search-input');
    this.searchClearBtn = this.container.querySelector('.datagrid-search-clear');
    this.paginationContainer = this.container.querySelector('.datagrid-pagination');
    this.countLabel = this.container.querySelector('.datagrid-count');
    this.colsMenu = this.container.querySelector('.datagrid-cols-menu');
    this.colsBtn = this.container.querySelector('.datagrid-cols-btn');

    if (this.searchKeys && this.searchKeys.length > 0 && this.searchInput) {
      let searchDebounceTimer = null;
      this.searchInput.addEventListener('input', (e) => {
        clearTimeout(searchDebounceTimer);
        const query = e.target.value;
        this.searchClearBtn?.classList.toggle('hidden', !query);
        searchDebounceTimer = setTimeout(() => {
          this.currentPage = 1;
          this.filterData(query);
          this.render();
        }, 150);
      });

      this.searchClearBtn?.addEventListener('click', () => {
        if (this.searchInput) {
          this.searchInput.value = '';
          this.searchClearBtn?.classList.add('hidden');
          this.currentPage = 1;
          this.filterData('');
          this.render();
          this.searchInput.focus();
        }
      });

      // Quick keyboard shortcut: Ctrl+K or Cmd+K focuses search
      this._keyHandler = (e) => {
        if (!document.body.contains(this.container)) {
          this.destroy();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          if (this.searchInput && document.body.contains(this.searchInput)) {
            e.preventDefault();
            this.searchInput.focus();
            this.searchInput.select();
          }
        }
      };
      document.addEventListener('keydown', this._keyHandler);
    } else {
      const searchWrap = this.container.querySelector('.datagrid-search-wrap');
      if (searchWrap) searchWrap.style.display = 'none';
      else if (this.searchInput) this.searchInput.style.display = 'none';
    }

    // Toggle columns menu
    if (this.colsBtn && this.colsMenu) {
      this.colsBtn.addEventListener('click', () => {
        this.colsMenu.classList.toggle('hidden');
      });
    }

    // Hide menu when clicking outside
    this._docClickHandler = (e) => {
      if (!document.body.contains(this.container)) {
        this.destroy();
        return;
      }
      if (!this.colsBtn || !this.colsMenu) return;
      if (!this.colsBtn.contains(e.target) && !this.colsMenu.contains(e.target)) {
        this.colsMenu.classList.add('hidden');
      }
    };
    document.addEventListener('click', this._docClickHandler);

    if (this.bulkActions) {
      if (this.customBulkActions && this.customBulkActions.length > 0) {
        const btns = this.container.querySelectorAll('.datagrid-custom-bulk-btn');
        btns.forEach(btn => {
          btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            if (this.customBulkActions[idx] && this.customBulkActions[idx].onClick) {
              this.customBulkActions[idx].onClick(this.getSelection());
            }
          });
        });
      } else {
        const bulkBtn = this.container.querySelector('.datagrid-bulk-btn');
        if (bulkBtn) {
          bulkBtn.addEventListener('click', () => {
            if (this.onBulkAction) {
              this.onBulkAction(this.getSelection());
            }
          });
        }
      }
    }

    this.renderHeaders();
    this.render();
    this.initColumnResize(this.tableId);
  }

  renderHeaders() {
    if (!this.thead) return;

    // Update columns menu if present
    if (this.colsMenu) {
      this.colsMenu.innerHTML = this.columns.map((col, idx) => `
        <label style="display:flex; align-items:center; gap:0.5rem; margin-bottom:0.25rem; font-size: 12px; cursor:pointer;">
          <input type="checkbox" class="datagrid-col-toggle" data-idx="${idx}" ${!col.hidden ? 'checked' : ''} />
          ${col.label}
        </label>
      `).join('');

      this.colsMenu.querySelectorAll('.datagrid-col-toggle').forEach(cb => {
        cb.addEventListener('change', (e) => {
          const idx = parseInt(e.target.dataset.idx);
          this.columns[idx].hidden = !e.target.checked;
          this.renderHeaders();
          this.render();
        });
      });
    }

    // Render <thead>
    const visibleCols = this.columns.filter(c => !c.hidden);
    if (this.colgroup) {
      let colgroupHtml = '';
      if (this.bulkActions) {
        colgroupHtml += '<col style="width:40px;">';
      }
      visibleCols.forEach(col => {
        const wStyle = col.width ? `width:${col.width};` : (col.minWidth ? `min-width:${col.minWidth};` : '');
        colgroupHtml += `<col style="${wStyle}">`;
      });
      this.colgroup.innerHTML = colgroupHtml;
    }

    let superHtml = '';
    const hasSuperHdr = (this.superHeaders && this.superHeaders.length > 0);
    const spannedKeys = new Set();
    this.dividerColKeys = new Set();

    if (hasSuperHdr) {
      // Calculate boundary column keys across super-headers & propagate style/theme to sub-headers
      let colIdxCounter = 0;
      this.superHeaders.forEach((sh) => {
        const span = sh.colSpan || 1;
        const startIdx = colIdxCounter;
        colIdxCounter += span;
        const endIdx = colIdxCounter - 1;

        // Propagate Super-Header style & theme class to all child sub-header columns
        for (let i = startIdx; i <= endIdx && i < visibleCols.length; i++) {
          const childCol = visibleCols[i];
          if (childCol) {
            childCol._parentSuperHeader = sh;
            if (!childCol.headerStyle && sh.style) {
              childCol.headerStyle = sh.style;
            }
            if (sh.className) {
              const themeMatches = sh.className.match(/super-hdr-(?:theme-[a-d]|overall|students-data|demographic|security|address|class)/g);
              if (themeMatches) {
                themeMatches.forEach(tm => {
                  const subCls = tm.replace('super-hdr-', 'col-subhdr-');
                  if (!childCol.className || !childCol.className.includes(subCls)) {
                    childCol.className = (childCol.className || '') + ' ' + subCls;
                  }
                });
              }
            }
          }
        }

        const boundaryIdx = endIdx;
        if (boundaryIdx >= 0 && boundaryIdx < visibleCols.length - 1) {
          const boundaryCol = visibleCols[boundaryIdx];
          if (boundaryCol && boundaryCol.key) {
            this.dividerColKeys.add(boundaryCol.key);
          }
        }
      });

      // Also register any columns explicitly configured with super-hdr-divider
      visibleCols.forEach(col => {
        if (col.className && col.className.includes('super-hdr-divider') && col.key) {
          this.dividerColKeys.add(col.key);
        }
      });

      const hasSubSubHdr = visibleCols.some(c => c.subSubLabel);
      this.thead.classList.add('has-super-headers');
      superHtml = '<tr class="datagrid-super-header-row">';
      if (this.bulkActions) {
        const bulkSpan = hasSubSubHdr ? 3 : 2;
        const bulkH = hasSubSubHdr ? 90 : 60;
        superHtml += `<th rowspan="${bulkSpan}" style="width:40px; text-align:center; position:sticky; top:0; left:0; z-index:26; background:var(--fm-bg-panel, #111111); border-bottom:1px solid rgba(255,255,255,0.12); height:${bulkH}px !important; line-height:${bulkH}px !important; vertical-align:middle !important;"><input type="checkbox" class="datagrid-select-all" /></th>`;
      }
      this.superHeaders.forEach((sh, shIdx) => {
        if (sh.rowSpan === 2 && sh.key) {
          const col = visibleCols.find(c => c.key === sh.key);
          if (col) {
            spannedKeys.add(col.key);
            const visibleIdx = visibleCols.indexOf(col);
            const isStickyRight = this.stickyActionCol && visibleIdx === visibleCols.length - 1;
            const borderLeftStyle = (isStickyRight || visibleIdx > 0) ? 'border-left:2px solid rgba(255,255,255,0.22) !important;' : '';
            const stickyStyle = isStickyRight ? 'position:sticky; top:0; right:0; z-index:26; background:var(--fm-bg-panel, #111111);' : 'position:sticky; top:0; z-index:25; background:var(--fm-bg-panel, #111111);';
            const widthVal = col.width || col.minWidth || '';
            const widthNum = parseInt(widthVal, 10) || null;
            const displayLabel = resolveHeaderLabel(col.label, widthNum, col.shortLabel, col.microLabel);
            const widthStyle = col.width ? `width:${col.width};` : (col.minWidth ? `min-width:${col.minWidth};` : '');
            const isDivider = this.dividerColKeys && this.dividerColKeys.has(col.key);
            const dividerClass = isDivider ? ' super-hdr-divider' : '';
            const customClass = (col.className ? ` ${col.className}` : '') + dividerClass;
            const rawTitle = col.headerTitle || col.title || col.label;
            const titleAttr = rawTitle ? ` title="${String(rawTitle).replace(/"/g, '&quot;')}"` : '';
            const rSpan = hasSubSubHdr ? 3 : 2;
            const rH = hasSubSubHdr ? 90 : 60;
            const isSortedCol = Boolean(col.sortable && this.sortKey === col.key);
            const sortCls = isSortedCol ? ' datagrid-sorted-active' : '';
            const sortDirAttr = isSortedCol ? ` data-sort-dir="${this.sortAsc ? 'asc' : 'desc'}"` : '';
            superHtml += `
              <th rowspan="${rSpan}"
                  class="text-center ${col.sortable ? 'datagrid-sortable' : ''}${customClass}${sortCls} datagrid-rowspan-2-header"
                  data-key="${col.key || ''}"
                  data-idx="${this.columns.indexOf(col)}"${sortDirAttr}
                  draggable="true"${titleAttr}
                  style="${col.sortable ? 'cursor:pointer; user-select:none;' : ''} ${widthStyle} ${stickyStyle} ${borderLeftStyle} height:${rH}px !important; line-height:${rH}px !important; vertical-align:middle !important; font-size:12px !important; font-weight:var(--fw-strong, 700) !important; text-align:center !important; border-bottom:2px solid rgba(255,255,255,0.28) !important; ${sh.style || ''}">
                <div class="datagrid-header-content" style="display:inline-flex; align-items:center; justify-content:center; gap:2px; width:100%; max-width:100%; white-space:nowrap; vertical-align:middle; overflow:hidden;">
                  <span class="datagrid-header-label" data-full="${String(col.label || '').replace(/"/g, '&quot;')}" style="display:inline-flex; align-items:center;">${displayLabel}</span>
                </div>
              </th>
            `;
            return;
          }
        }
        const colSpanAttr = sh.colSpan ? ` colspan="${sh.colSpan}"` : '';
        const baseCls = sh.className ? (sh.className.includes('super-hdr') ? sh.className : `super-hdr ${sh.className}`) : 'super-hdr';
        const cls = ` class="${baseCls}"`;
        const st = sh.style ? ` style="position:sticky; top:0; z-index:20; ${sh.style}"` : ' style="position:sticky; top:0; z-index:20;"';
        superHtml += `<th${colSpanAttr}${cls}${st}>${sh.label}</th>`;
      });
      superHtml += '</tr>';
    } else {
      this.thead.classList.remove('has-super-headers');
    }

    let html = hasSuperHdr ? '<tr class="datagrid-sub-header-row">' : '<tr>';
    if (this.bulkActions && !hasSuperHdr) {
      html += `<th style="width:40px; text-align:center; position:sticky; top:0; left:0; z-index:15; background:var(--fm-bg-panel, #111111);"><input type="checkbox" class="datagrid-select-all" /></th>`;
    }

    visibleCols.forEach((col, visibleIdx) => {
      if (spannedKeys.has(col.key)) return;

      const hasSubSubHdr = hasSuperHdr && visibleCols.some(c => !spannedKeys.has(c.key) && c.subSubLabel);
      const topOffset = hasSuperHdr ? 'top:30px;' : 'top:0;';
      const isStickyRight = this.stickyActionCol && visibleIdx === visibleCols.length - 1;
      const tier2Border = hasSubSubHdr ? 'border-bottom:1px solid rgba(255,255,255,0.12) !important;' : 'border-bottom:2px solid rgba(255,255,255,0.28) !important;';
      const stickyStyle = isStickyRight
        ? `position:sticky; ${topOffset} right:0; z-index:21; ${tier2Border}`
        : (hasSuperHdr
          ? `position:sticky; top:30px; z-index:19; ${tier2Border}`
          : `position:sticky; top:0; z-index:19; ${tier2Border}`);
      const widthVal = col.width || col.minWidth || '';
      const widthNum = parseInt(widthVal, 10) || null;
      const displayLabel = resolveHeaderLabel(col.label, widthNum, col.shortLabel, col.microLabel);
      const widthStyle = col.width ? `width:${col.width};` : (col.minWidth ? `min-width:${col.minWidth};` : '');
      const isDivider = this.dividerColKeys && this.dividerColKeys.has(col.key);
      const dividerClass = isDivider ? ' super-hdr-divider' : '';
      const customClass = (col.className ? ` ${col.className}` : '') + dividerClass;
      const rawTitle = col.headerTitle || col.title || col.label;
      const titleAttr = rawTitle ? ` title="${String(rawTitle).replace(/"/g, '&quot;')}"` : '';
      const subHdrWeight = hasSuperHdr ? 'font-weight:var(--fw-strong, 700) !important;' : '';
      const isSortedSub = Boolean(col.sortable && this.sortKey === col.key);
      const sortSubCls = isSortedSub ? ' datagrid-sorted-active' : '';
      const sortSubDirAttr = isSortedSub ? ` data-sort-dir="${this.sortAsc ? 'asc' : 'desc'}"` : '';
      html += `
        <th class="text-center ${col.sortable ? 'datagrid-sortable' : ''}${customClass}${sortSubCls}${hasSuperHdr ? ' datagrid-sub-header' : ''}"
            data-key="${col.key || ''}"
            data-idx="${this.columns.indexOf(col)}"${sortSubDirAttr}
            draggable="true"${titleAttr}
            style="${col.sortable ? 'cursor:pointer; user-select:none;' : ''} ${widthStyle} ${stickyStyle} ${subHdrWeight} ${col.headerStyle || ''} text-align:center !important;">
          <div class="datagrid-header-content" style="display:inline-flex; align-items:center; justify-content:center; gap:2px; width:100%; max-width:100%; white-space:nowrap; vertical-align:middle; overflow:hidden; color:inherit;">
            <span class="datagrid-header-label" data-full="${String(col.label || '').replace(/"/g, '&quot;')}" style="display:inline-flex; align-items:center; color:inherit;">${displayLabel}</span>
          </div>
        </th>
      `;
    });
    html += '</tr>';

    const hasSubSubHdr = hasSuperHdr && visibleCols.some(c => !spannedKeys.has(c.key) && c.subSubLabel);
    const hasLongSubHdr = visibleCols.some(c => !spannedKeys.has(c.key) && (String(c.label || '').length > 14 || String(c.className || '').includes('col-topic-hdr-wrap')));

    // Build sticky MIN / MAX footer row (Rule SSOT: MIN/MAX & TOTAL live in sticky tfoot, never inside thead!)
    let minMaxFooterHtml = '';
    if (hasSubSubHdr) {
      const nameIdx = visibleCols.findIndex(c => c.key === 'displayName' || c.key === 'sortName' || c.key === 'name');
      const identitySpanCount = nameIdx >= 0 ? (nameIdx + 1 + (this.bulkActions ? 1 : 0)) : 0;

      minMaxFooterHtml = '<tr class="datagrid-summary-row datagrid-minmax-row">';
      if (identitySpanCount > 0) {
        const lastIdCol = visibleCols[nameIdx];
        const isDiv = this.dividerColKeys && this.dividerColKeys.has(lastIdCol?.key);
        minMaxFooterHtml += `
          <td colspan="${identitySpanCount}" class="text-center datagrid-minmax-cell datagrid-minmax-label${isDiv ? ' super-hdr-divider' : ''}" style="height:40px !important; line-height:40px !important; padding:0 10px !important; font-size:12px !important; font-weight:var(--fw-title, 800) !important; color:#facc15 !important; text-transform:uppercase; letter-spacing:0.04em; background:var(--hdr-dark, #111111) !important; border-top:1px solid rgba(255,255,255,0.22) !important; white-space:nowrap;">
            MIN / MAX
          </td>
        `;
      } else if (this.bulkActions) {
        minMaxFooterHtml += '<td style="background:var(--hdr-dark, #111111) !important;"></td>';
      }

      visibleCols.forEach((col, visibleIdx) => {
        if (identitySpanCount > 0 && visibleIdx <= nameIdx) return;
        const isDivider = this.dividerColKeys && this.dividerColKeys.has(col.key);
        const dividerClass = isDivider ? ' super-hdr-divider' : '';
        const customClass = (col.className ? ` ${col.className}` : '') + dividerClass;
        const isStickyRight = this.stickyActionCol && visibleIdx === visibleCols.length - 1;
        const stickyStyle = isStickyRight
          ? 'position:sticky; right:0; z-index:20;'
          : '';
        const lbl = col.subSubLabel || '';
        const isSplit = typeof lbl === 'string' && lbl.includes('datagrid-sub-sub-split');
        const padStyle = isSplit ? 'padding:0 !important;' : 'padding:0 4px !important;';
        const borderR = isDivider
          ? ''
          : 'border-right:1px solid rgba(255,255,255,0.16) !important;';
        minMaxFooterHtml += `
          <td class="text-center datagrid-minmax-cell${customClass}" style="${stickyStyle} height:40px !important; line-height:40px !important; ${padStyle} font-size:12px !important; font-weight:var(--fw-strong, 700) !important; color:#ffffff !important; background:var(--hdr-dark, #111111) !important; border-top:1px solid rgba(255,255,255,0.22) !important; ${borderR} white-space:nowrap; vertical-align:middle !important;">
            ${lbl}
          </td>
        `;
      });
      minMaxFooterHtml += '</tr>';
    }
    this._minMaxFooterHtml = minMaxFooterHtml;

    if (hasLongSubHdr) {
      this.thead.classList.add('has-wrapped-subhdr');
    } else {
      this.thead.classList.remove('has-wrapped-subhdr');
    }

    this.thead.innerHTML = superHtml + html;

    // Attach Sorting
    this.thead.querySelectorAll('.datagrid-sortable').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.dataset.key;
        if (!key) return;
        if (this.sortKey === key) {
          this.sortAsc = !this.sortAsc;
        } else {
          this.sortKey = key;
          const descFirstKeys = ['totalEarnedScore', 'totalAllPoints', 'PTS', 'progressPct', 'PROG', 'grade', 'GRD', 'SCORE', 'averageScorePct'];
          this.sortAsc = (descFirstKeys.includes(key) || key.endsWith('_total_pts')) ? false : true;
        }
        this.sortData();
        this.renderHeaders();
        this.render();
        const tblEl = this.container?.querySelector('.datagrid-table');
        if (tblEl) {
          delete tblEl.dataset.autofitSig;
          if (typeof window.autoSizeTableColumns === 'function') {
            window.autoSizeTableColumns(tblEl);
          }
        }
        tblEl?.dispatchEvent(new CustomEvent('datagrid:sorted', { bubbles: true }));
      });
    });

    // Attach Drag and Drop for Reordering
    let draggedIdx = null;
    this.thead.querySelectorAll('th[draggable="true"]').forEach(th => {
      th.addEventListener('dragstart', (e) => {
        draggedIdx = parseInt(th.dataset.idx);
        e.dataTransfer.effectAllowed = 'move';
        th.style.opacity = '0.5';
      });
      th.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        th.style.borderLeft = '2px solid var(--clr-primary)';
      });
      th.addEventListener('dragleave', (e) => {
        th.style.borderLeft = '';
      });
      th.addEventListener('dragend', () => {
        th.style.opacity = '1';
        this.thead.querySelectorAll('th').forEach(t => t.style.borderLeft = '');
      });
      th.addEventListener('drop', (e) => {
        e.preventDefault();
        th.style.borderLeft = '';
        const targetIdx = parseInt(th.dataset.idx);
        if (draggedIdx !== null && draggedIdx !== targetIdx) {
          const colToMove = this.columns.splice(draggedIdx, 1)[0];
          const newIdx = this.columns.indexOf(this.columns.find((_, i) => i === targetIdx));
          this.columns.splice(newIdx !== -1 ? newIdx : targetIdx, 0, colToMove);
          this.renderHeaders();
          this.render();
        }
      });
    });

    if (this.bulkActions) {
      this.selectAllCb = this.container.querySelector('.datagrid-select-all');
      if (this.selectAllCb) {
        this.selectAllCb.addEventListener('change', (e) => {
          const checked = e.target.checked;
          const rowCbs = this.tbody.querySelectorAll('.datagrid-row-cb');
          rowCbs.forEach(cb => {
            cb.checked = checked;
            if (checked) this.selectedIds.add(cb.value);
            else this.selectedIds.delete(cb.value);
          });
          this.updateBulkUI();
        });
      }
    }
  }

  /**
   * Automatically calculates and applies content-proportional widths across all visible columns.
   */
  autoFitColumns(persist = false) {
    const tableEl = this.container?.querySelector('.datagrid-table');
    const colgroup = this.container?.querySelector('.datagrid-colgroup');
    if (!tableEl || !colgroup) return;

    const cols = colgroup.querySelectorAll('col');
    const visibleCols = this.columns.filter(c => !c.hidden);
    const ths = visibleCols.map(col => {
      if (col.key) {
        const found = this.thead?.querySelector(`th[data-key="${col.key}"]`);
        if (found) return found;
      }
      return this.thead?.querySelector(`th[data-idx="${this.columns.indexOf(col)}"]`);
    }).filter(Boolean);
    if (!ths.length) return;

    const colOffset = this.bulkActions ? 1 : 0;
    const currentWidths = {};

    ths.forEach((th, thIdx) => {
      const colIdx = thIdx + colOffset;
      const colEl = cols[colIdx];
      if (!colEl) return;

      const colDef = visibleCols[thIdx];
      const cells = Array.from(tableEl.querySelectorAll('tbody tr')).map(r => r.cells[colIdx]).filter(Boolean);
      const footerCells = Array.from(tableEl.querySelectorAll('tfoot tr, .datagrid-summary-row')).map(r => r.cells[colIdx]).filter(Boolean);
      let autoWidth = calculateColumnAutoWidth(th, cells, footerCells);
      const minW = parseInt(colDef?.minWidth || '0', 10) || 0;
      if (minW > 0 && autoWidth < minW) autoWidth = minW;
      if (typeof colDef?.subSubLabel === 'string' && colDef.subSubLabel.includes('datagrid-sub-sub-split')) {
        autoWidth = Math.max(autoWidth, 92);
      }
      colEl.style.width = autoWidth + 'px';
      th.style.width = autoWidth + 'px';
      currentWidths[colIdx] = autoWidth;
    });

    if (persist) {
      const effectiveTableId = this.tableId || this.container?.id || 'datagrid';
      const storageKey = `topscore_col_widths_${effectiveTableId}`;
      try {
        localStorage.setItem(storageKey, JSON.stringify(currentWidths));
      } catch (err) {}
    }
  }

  /**
   * Rule 15: Dynamic Column Resizing with Persistent Width Memory (Excel-Like)
   * Attaches drag-resize handles to each th, auto-size on double-click,
   * and persists widths to localStorage keyed by tableId.
   */
  initColumnResize(tableId) {
    const tableEl = this.container?.querySelector('.datagrid-table');
    const colgroup = this.container?.querySelector('.datagrid-colgroup');
    if (!tableEl || !colgroup) return;

    // Determine storage key
    const effectiveTableId = tableId || this.tableId || this.container?.id || 'datagrid';
    const storageKey = `topscore_col_widths_${effectiveTableId}`;

    // Load saved widths from localStorage
    let savedWidths = {};
    try {
      savedWidths = JSON.parse(localStorage.getItem(storageKey) || '{}');
    } catch (e) { savedWidths = {}; }

    // Apply saved widths to colgroup <col> elements and matching <th>
    const cols = colgroup.querySelectorAll('col');
    const visibleCols = this.columns.filter(c => !c.hidden);
    const ths = visibleCols.map(col => {
      if (col.key) {
        const found = this.thead?.querySelector(`th[data-key="${col.key}"]`);
        if (found) return found;
      }
      return this.thead?.querySelector(`th[data-idx="${this.columns.indexOf(col)}"]`);
    }).filter(Boolean);
    if (!ths.length) return;

    const colOffset = this.bulkActions ? 1 : 0;
    let hasCustomSavedWidths = Object.keys(savedWidths).length > 0;

    // Discard saved widths if column count doesn't match current visible columns (e.g. schema updated)
    if (hasCustomSavedWidths && Object.keys(savedWidths).length !== visibleCols.length) {
      savedWidths = {};
      hasCustomSavedWidths = false;
      try { localStorage.removeItem(storageKey); } catch (e) {}
    }

    if (hasCustomSavedWidths) {
      cols.forEach((col, i) => {
        const colDef = visibleCols[i - colOffset];
        // If it's a §TABLE-FLEX-PRIMARY column (has minWidth but no explicit width), let it flex
        if (colDef && colDef.minWidth && !colDef.width) {
          return;
        }
        if (savedWidths[i] != null) {
          col.style.width = savedWidths[i] + 'px';
          const thIdx = i - colOffset;
          if (thIdx >= 0 && ths[thIdx]) {
            ths[thIdx].style.width = savedWidths[i] + 'px';
            const labelSpan = ths[thIdx].querySelector('.datagrid-header-label');
            if (labelSpan && colDef) {
              labelSpan.textContent = resolveHeaderLabel(colDef.label, savedWidths[i], colDef.shortLabel, colDef.microLabel);
            }
          }
        }
      });
    } else if (this.autoFitOnMount) {
      this.autoFitColumns(false);
    }

    // Batch style reads before writes to avoid per-<th> forced synchronous reflow on large tables
    const staticGridThs = [];
    ths.forEach((th) => {
      if (th.closest('.datagrid-super-header-row') && !th.classList.contains('datagrid-rowspan-2-header')) return;
      if (th.querySelector('.col-resize-handle')) return;
      if (getComputedStyle(th).position === 'static') {
        staticGridThs.push(th);
      }
    });
    staticGridThs.forEach((th) => { th.style.position = 'relative'; });

    // Attach resize handles to each header th
    ths.forEach((th, thIdx) => {
      // Skip super-headers that span multiple columns (allow rowspan=2 standalone headers)
      if (th.closest('.datagrid-super-header-row') && !th.classList.contains('datagrid-rowspan-2-header')) return;

      // Skip existing handles
      if (th.querySelector('.col-resize-handle')) return;

      const handle = document.createElement('div');
      handle.className = 'col-resize-handle';
      handle.title = 'Drag to resize column. Double-click to auto-size.';
      th.appendChild(handle);

      let startX = 0;
      let startWidth = 0;
      let colEl = null;

      // Find the matching <col> (accounting for bulkActions col offset)
      const colIdx = thIdx + colOffset;

      // mousedown — start drag
      handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        startX = e.clientX;
        colEl = cols[colIdx];
        startWidth = colEl ? (parseInt(colEl.style.width) || th.getBoundingClientRect().width) : th.getBoundingClientRect().width;
        handle.classList.add('dragging');
        tableEl.style.tableLayout = 'fixed';

        const onMouseMove = (me) => {
          const delta = me.clientX - startX;
          const newWidth = Math.max(30, Math.min(600, startWidth + delta));
          if (colEl) colEl.style.width = newWidth + 'px';
          th.style.width = newWidth + 'px';
          const labelSpan = th.querySelector('.datagrid-header-label');
          const colDef = visibleCols[thIdx];
          if (labelSpan && colDef) {
            labelSpan.textContent = resolveHeaderLabel(colDef.label, newWidth, colDef.shortLabel, colDef.microLabel);
          }
        };

        const onMouseUp = (me) => {
          handle.classList.remove('dragging');
          document.removeEventListener('mousemove', onMouseMove);
          document.removeEventListener('mouseup', onMouseUp);
          // Save to localStorage
          const currentWidths = {};
          cols.forEach((c, i) => {
            const w = parseInt(c.style.width);
            if (w) currentWidths[i] = w;
          });
          try { localStorage.setItem(storageKey, JSON.stringify(currentWidths)); } catch (err) {}
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      });

      // double-click — auto-size best-fit smoothly with canvas measurement
      handle.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        colEl = cols[colIdx];
        if (!colEl) return;

        const cells = Array.from(tableEl.querySelectorAll('tbody tr')).map(r => r.cells[colIdx]).filter(Boolean);
        const footerCells = Array.from(tableEl.querySelectorAll('tfoot tr, .datagrid-summary-row')).map(r => r.cells[colIdx]).filter(Boolean);
        const autoWidth = calculateColumnAutoWidth(th, cells, footerCells);
        colEl.style.width = autoWidth + 'px';
        th.style.width = autoWidth + 'px';
        const labelSpan = th.querySelector('.datagrid-header-label');
        const colDef = visibleCols[thIdx];
        if (labelSpan && colDef) {
          labelSpan.textContent = resolveHeaderLabel(colDef.label, autoWidth, colDef.shortLabel, colDef.microLabel);
        }

        // Save
        const currentWidths = {};
        cols.forEach((c, i) => {
          const w = parseInt(c.style.width);
          if (w) currentWidths[i] = w;
        });
        try { localStorage.setItem(storageKey, JSON.stringify(currentWidths)); } catch (err) {}
      });
    });

    // Double-click on super-header row resets all column widths
    const superRow = this.thead?.querySelector('.datagrid-super-header-row');
    if (superRow) {
      superRow.addEventListener('dblclick', () => {
        try { localStorage.removeItem(storageKey); } catch (err) {}
        cols.forEach(col => col.style.width = '');
        ths.forEach(th => th.style.width = '');
        tableEl.style.tableLayout = 'fixed';
        if (this.autoFitOnMount) {
          this.autoFitColumns(false);
        }
      });
    }
  }

  filterData(query) {
    if (!query || !query.trim()) {
      this.filteredData = [...this.rawData];
    } else {
      const q = query.toLowerCase().trim();
      this.filteredData = this.rawData.filter(row => {
        return this.searchKeys.some(key => {
          const val = String(row[key] || '').toLowerCase();
          return val.includes(q);
        });
      });
    }
    this.sortData();
  }

  sortData() {
    if (!this.sortKey) return;
    this.filteredData.sort((a, b) => {
      if (typeof this.sortComparator === 'function') {
        const customResult = this.sortComparator(this.sortKey, this.sortAsc ? 'asc' : 'desc', a, b);
        if (customResult !== undefined && customResult !== null) return customResult;
      }
      const valA = a[this.sortKey];
      const valB = b[this.sortKey];

      if (valA == null && valB == null) return 0;
      if (valA == null) return this.sortAsc ? -1 : 1;
      if (valB == null) return this.sortAsc ? 1 : -1;

      if (typeof valA === 'number' && typeof valB === 'number') {
        if (valA < valB) return this.sortAsc ? -1 : 1;
        if (valA > valB) return this.sortAsc ? 1 : -1;
        return 0;
      }

      const cmp = String(valA).localeCompare(String(valB), undefined, {
        numeric: true,
        ignorePunctuation: true,
        sensitivity: 'base'
      });
      return this.sortAsc ? cmp : -cmp;
    });
  }

  getSelection() {
    return Array.from(this.selectedIds);
  }

  selectAllRows(filterFn = null) {
    if (!this.bulkActions) return;
    this.selectedIds.clear();
    const target = filterFn ? this.filteredData.filter(filterFn) : this.filteredData;
    target.forEach(r => {
      if (r && r.id) this.selectedIds.add(String(r.id));
    });
    if (this.tbody) {
      const rowCbs = this.tbody.querySelectorAll('.datagrid-row-cb');
      rowCbs.forEach(cb => {
        cb.checked = this.selectedIds.has(String(cb.value));
      });
    }
    if (this.selectAllCb) {
      this.selectAllCb.checked = this.selectedIds.size > 0 && this.selectedIds.size === this.filteredData.length;
    }
    this.updateBulkUI();
  }

  clearSelection() {
    if (!this.bulkActions) return;
    this.selectedIds.clear();
    if (this.tbody) {
      const rowCbs = this.tbody.querySelectorAll('.datagrid-row-cb');
      rowCbs.forEach(cb => { cb.checked = false; });
    }
    if (this.selectAllCb) this.selectAllCb.checked = false;
    this.updateBulkUI();
  }

  updateBulkUI() {
    if (!this.bulkActions) return;

    if (this.customBulkActions && this.customBulkActions.length > 0) {
      const btns = this.container.querySelectorAll('.datagrid-custom-bulk-btn');
      const counts = this.container.querySelectorAll('.datagrid-bulk-count');
      if (this.selectedIds.size > 0) {
        btns.forEach(btn => btn.classList.remove('hidden'));
        counts.forEach(count => count.textContent = this.selectedIds.size);
      } else {
        btns.forEach(btn => btn.classList.add('hidden'));
      }
    } else {
      const btn = this.container.querySelector('.datagrid-bulk-btn');
      const count = this.container.querySelector('.datagrid-bulk-count');
      if (btn && count) {
        if (this.selectedIds.size > 0) {
          btn.classList.remove('hidden');
          count.textContent = this.selectedIds.size;
        } else {
          btn.classList.add('hidden');
        }
      }
    }
  }

  render() {
    if (this.countLabel) {
      this.countLabel.textContent = `${this.filteredData.length} records`;
    }
    if (!this.tbody) return;
    this.tbody.innerHTML = '';
    const visibleCols = this.columns.filter(c => !c.hidden);

    if (this.filteredData.length === 0) {
      const colSpan = visibleCols.length + (this.bulkActions ? 1 : 0);
      this.tbody.innerHTML = `<tr><td colspan="${colSpan}">${this.emptyStateHtml}</td></tr>`;
      this.renderPagination(0);
      return;
    }

    const totalPages = Math.ceil(this.filteredData.length / this.pageSize);
    if (this.currentPage > totalPages) this.currentPage = totalPages;

    const start = (this.currentPage - 1) * this.pageSize;
    const end = start + this.pageSize;
    const pageData = this.filteredData.slice(start, end);

    // High-performance batched DOM insertion via DocumentFragment
    const fragment = typeof document !== 'undefined' ? document.createDocumentFragment() : null;

    pageData.forEach(row => {
      const tr = document.createElement('tr');
      if (this.rowClassName) {
        const cls = typeof this.rowClassName === 'function' ? this.rowClassName(row) : this.rowClassName;
        if (cls) tr.className = cls;
      }
      if (this.onRowClick) {
        tr.style.cursor = 'pointer';
        tr.addEventListener('click', (e) => {
          // Avoid triggering row click if they clicked a checkbox or a button inside the row
          if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
          this.onRowClick(row);
        });
      }

      if (this.bulkActions) {
        const tdCb = document.createElement('td');
        tdCb.style.textAlign = 'center';
        tdCb.style.position = 'sticky';
        tdCb.style.left = '0';
        tdCb.style.background = 'var(--clr-bg-1)';
        tdCb.style.zIndex = '5';
        tdCb.innerHTML = `<input type="checkbox" class="datagrid-row-cb" value="${row.id}" ${this.selectedIds.has(String(row.id)) ? 'checked' : ''} />`;
        tdCb.querySelector('input').addEventListener('change', (e) => {
          if (e.target.checked) this.selectedIds.add(String(row.id));
          else this.selectedIds.delete(String(row.id));
          this.updateBulkUI();
        });
        tr.appendChild(tdCb);
      }

      visibleCols.forEach((col, visibleIdx) => {
        const td = document.createElement('td');
        if (col.align) {
          td.classList.add(`text-${col.align}`);
        } else {
          // Rule 4.2.4: Text cells default to left; numeric/codes/status/duration default to center
          const keyLower = String(col.key || '').toLowerCase();
          const labelLower = String(col.label || '').toLowerCase();
          const isLeft = keyLower.includes('name') || keyLower.includes('title') ||
                         keyLower.includes('indonesian') || keyLower.includes('english') ||
                         keyLower.includes('meaning') || keyLower.includes('desc') ||
                         labelLower.includes('name') || labelLower.includes('title');
          td.classList.add(isLeft ? 'text-left' : 'text-center');
        }
        if (col.className) td.className += ' ' + col.className;
        if (this.dividerColKeys && this.dividerColKeys.has(col.key) && !td.classList.contains('super-hdr-divider')) {
          td.classList.add('super-hdr-divider');
        }
        if (col.width) {
          td.style.width = col.width;
        }

        const isStickyRight = this.stickyActionCol && visibleIdx === visibleCols.length - 1;
        if (isStickyRight) {
          td.style.position = 'sticky';
          td.style.right = '0';
          td.style.background = 'var(--clr-bg-1)';
          td.style.zIndex = '5';
          td.style.borderLeft = '2px solid rgba(255, 255, 255, 0.22)';
        }

        const getNestedVal = (obj, key) => {
          if (!obj || !key) return undefined;
          if (key in obj) return obj[key];
          return key.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
        };

        if (col.render) {
          const val = col.key ? getNestedVal(row, col.key) : undefined;
          let content = '';
          try {
            if (typeof col.render === 'function') {
              if (col.render.length > 1) {
                content = col.render(val !== undefined ? val : row, row);
              } else {
                content = col.render(row);
              }
            } else {
              content = String(val ?? '');
            }
          } catch (renderErr) {
            console.warn('[DataGrid] col.render error for key ' + (col.key || 'unknown') + ':', renderErr);
            content = `<span class="badge badge-warning text-xs" title="${escapeHtml(renderErr.message)}">Render Error</span>`;
          }
          if (content instanceof HTMLElement) {
            td.appendChild(content);
          } else if (typeof content === 'object' && content !== null) {
            td.innerHTML = escapeHtml(content.name || content.title || content.label || JSON.stringify(content));
          } else {
            td.innerHTML = content ?? '';
          }
        } else if (col.key) {
          const raw = getNestedVal(row, col.key);
          if (typeof raw === 'object' && raw !== null) {
            td.textContent = raw.name || raw.title || raw.label || JSON.stringify(raw);
          } else {
            td.textContent = raw ?? '';
          }
        }
        tr.appendChild(td);
      });
      if (fragment) {
        fragment.appendChild(tr);
      } else {
        this.tbody.appendChild(tr);
      }
    });

    if (fragment) {
      this.tbody.appendChild(fragment);
    }

    if (this.bulkActions && this.selectAllCb) {
      this.selectAllCb.checked = pageData.length > 0 && pageData.every(r => this.selectedIds.has(String(r.id)));
    }

    if ((this.summaryRow || this._minMaxFooterHtml) && this.tfoot) {
      this.tfoot.style.display = '';
      let footHtml = '';
      if (this._minMaxFooterHtml) {
        footHtml += this._minMaxFooterHtml;
      }
      if (typeof this.summaryRow === 'function') {
        footHtml += this.summaryRow(visibleCols, this.filteredData, pageData);
      } else if (typeof this.summaryRow === 'string') {
        footHtml += this.summaryRow;
      }
      this.tfoot.innerHTML = footHtml;
      if (this.dividerColKeys && this.dividerColKeys.size > 0) {
        const footRows = this.tfoot.querySelectorAll('tr');
        footRows.forEach(tr => {
          visibleCols.forEach((col, idx) => {
            if (this.dividerColKeys.has(col.key) && tr.cells[idx] && !tr.cells[idx].classList.contains('super-hdr-divider')) {
              tr.cells[idx].classList.add('super-hdr-divider');
            }
          });
        });
      }
      if (this.stickyActionCol) {
        const footRows = this.tfoot.querySelectorAll('tr');
        footRows.forEach(tr => {
          const lastCell = tr.cells[visibleCols.length - 1];
          if (lastCell) {
            lastCell.style.position = 'sticky';
            lastCell.style.right = '0';
            lastCell.style.background = 'var(--hdr-dark)';
            lastCell.style.zIndex = '5';
            lastCell.style.borderLeft = '2px solid rgba(255, 255, 255, 0.22)';
          }
        });
      }
    } else if (this.tfoot) {
      this.tfoot.innerHTML = '';
      this.tfoot.style.display = 'none';
    }

    this.renderPagination(totalPages);
  }

  updateData(newData) {
    this.rawData = newData;
    const query = this.searchInput ? this.searchInput.value : '';
    if (query && query.trim()) {
      this.filterData(query);
    } else {
      this.filteredData = [...newData];
      if (this.sortKey) this.sortData();
    }
    this.currentPage = 1;
    this.render();
  }

  renderPagination(totalPages) {
    if (!this.paginationContainer) return;
    this.paginationContainer.innerHTML = '';
    if (totalPages <= 1) return;

    const createBtn = (text, page, disabled = false, active = false) => {
      const btn = document.createElement('button');
      btn.className = `btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`;
      btn.textContent = text;
      btn.disabled = disabled;
      if (!disabled && !active) {
        btn.addEventListener('click', () => {
          this.currentPage = page;
          this.render();
        });
      }
      return btn;
    };

    this.paginationContainer.appendChild(createBtn('«', 1, this.currentPage === 1));
    this.paginationContainer.appendChild(createBtn('‹', this.currentPage - 1, this.currentPage === 1));

    let startPage = Math.max(1, this.currentPage - 2);
    let endPage = Math.min(totalPages, this.currentPage + 2);

    if (this.currentPage <= 2) endPage = Math.min(5, totalPages);
    if (this.currentPage >= totalPages - 1) startPage = Math.max(1, totalPages - 4);

    for (let i = startPage; i <= endPage; i++) {
      this.paginationContainer.appendChild(createBtn(String(i), i, false, this.currentPage === i));
    }

    this.paginationContainer.appendChild(createBtn('›', this.currentPage + 1, this.currentPage === totalPages));
    this.paginationContainer.appendChild(createBtn('»', totalPages, this.currentPage === totalPages));
  }

  destroy() {
    if (this._keyHandler) {
      document.removeEventListener('keydown', this._keyHandler);
      this._keyHandler = null;
    }
    if (this._docClickHandler) {
      document.removeEventListener('click', this._docClickHandler);
      this._docClickHandler = null;
    }
    if (this.container && this.container._datagridInstance === this) {
      delete this.container._datagridInstance;
    }
  }

}

// Authoritative Universal Column Resizer for Custom Tables (Rule 31 / Pillar 15)
export function initColumnResize(tableElement, storageKey) {
  if (!tableElement) return;
  const ths = tableElement.querySelectorAll('thead th:not(.super-hdr):not(.super-th):not([colspan]):not([rowspan])');
  if (!ths || !ths.length) return;
  const key = storageKey || `topscore_col_widths_${tableElement.id || 'custom_table'}`;
  let savedWidths = {};
  try { savedWidths = JSON.parse(localStorage.getItem(key) || '{}'); } catch(e) {}
  // Batch style reads before writes to avoid per-<th> forced synchronous reflow
  const staticThs = [];
  ths.forEach((th) => {
    if (!th.querySelector('.col-resize-handle') && getComputedStyle(th).position === 'static') {
      staticThs.push(th);
    }
  });
  staticThs.forEach((th) => { th.style.position = 'relative'; });

  ths.forEach((th, idx) => {
    if (savedWidths[idx]) {
      th.style.width = savedWidths[idx] + 'px';
      const labelSpan = th.querySelector('.datagrid-header-label');
      if (labelSpan) {
        const full = th.getAttribute('title') || labelSpan.getAttribute('data-full') || labelSpan.textContent;
        labelSpan.textContent = resolveHeaderLabel(full, savedWidths[idx]);
      }
    }
    if (th.querySelector('.col-resize-handle')) return;
    const handle = document.createElement('div');
    handle.className = 'col-resize-handle';
    handle.title = 'Drag to resize column. Double-click to auto-size.';
    th.appendChild(handle);
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const startX = e.clientX;
      const startWidth = th.getBoundingClientRect().width;
      handle.classList.add('dragging');
      const onMove = (me) => {
        const newW = Math.max(30, Math.min(600, startWidth + (me.clientX - startX)));
        th.style.width = newW + 'px';
        const labelSpan = th.querySelector('.datagrid-header-label');
        if (labelSpan) {
          const full = th.getAttribute('title') || labelSpan.getAttribute('data-full') || labelSpan.textContent;
          labelSpan.textContent = resolveHeaderLabel(full, newW);
        }
      };
      const onUp = () => {
        handle.classList.remove('dragging');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        const curWidths = {};
        ths.forEach((t, i) => { const w = parseInt(t.style.width); if (w) curWidths[i] = w; });
        try { localStorage.setItem(key, JSON.stringify(curWidths)); } catch (_) {}
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    handle.addEventListener('dblclick', (e) => {
      e.preventDefault(); e.stopPropagation();
      const cells = Array.from(tableElement.querySelectorAll('tbody tr')).map(r => r.cells[idx]).filter(Boolean);
      const footerCells = Array.from(tableElement.querySelectorAll('tfoot tr, .datagrid-summary-row')).map(r => r.cells[idx]).filter(Boolean);
      const autoW = calculateColumnAutoWidth(th, cells, footerCells);
      th.style.width = autoW + 'px';
      const labelSpan = th.querySelector('.datagrid-header-label');
      if (labelSpan) {
        const full = th.getAttribute('title') || labelSpan.getAttribute('data-full') || labelSpan.textContent;
        labelSpan.textContent = resolveHeaderLabel(full, autoW);
      }
      const curWidths = {};
      ths.forEach((t, i) => { const w = parseInt(t.style.width); if (w) curWidths[i] = w; });
      try { localStorage.setItem(key, JSON.stringify(curWidths)); } catch (_) {}
    });
  });
}

export function autoSizeTableColumns(tableEl) {
  if (!tableEl || typeof tableEl.querySelector !== 'function') return;
  if (tableEl.hasAttribute('data-dynamic-row-matrix') || tableEl.id === 'board-tutors-table' || tableEl.id === 'board-batches-table' || tableEl.id === 'academic-gradebook-grid' || tableEl.id === 'class-meetings-attendance-table' || tableEl.id === 'batch-weekly-attendance-table') return;
  const thead = tableEl.querySelector('thead');
  if (!thead) return;
  const superTh = thead.querySelector('tr:first-child th.super-hdr-students-data, tr:first-child th.super-hdr-identity');
  const subRow = thead.querySelector('tr:nth-child(2)');
  if (!superTh || !subRow) return;

  const spanCount = Math.max(1, parseInt(superTh.getAttribute('colspan') || '1', 10));
  const allSubThs = Array.from(subRow.children);
  const subThs = allSubThs.slice(0, spanCount);
  const otherThs = allSubThs.slice(spanCount);
  if (!subThs.length) return;

  // Batched READ phase (zero forced reflow loop)
  const container = tableEl.closest('.table-wrap, .datagrid-container, #admin-content-area') || tableEl.parentElement;
  const availableWidth = (container && container.clientWidth) ? container.clientWidth : (tableEl.clientWidth || 0);
  if (!availableWidth) return;

  // SSOT 2-Tier Lock: STUDENTS DATA is strictly 20% for <=4 identity cols, 25% for >=5 cols (with PIC)
  const targetPct = spanCount >= 5 ? 0.25 : 0.20;
  const groupTargetW = Math.floor(availableWidth * targetPct);

  // Assign compact fixed widths to non-name identity columns (canvas-measured floor = zero clipping);
  // NAME gets the exact remainder of 25%
  let nameIdx = subThs.findIndex(th => th.classList.contains('col-name') || th.classList.contains('col-sticky-2') || /\bname\b/i.test(th.textContent || ''));
  if (nameIdx < 0) nameIdx = subThs.length - 1;

  const tbodyRows = Array.from(tableEl.querySelectorAll('tbody tr')).slice(0, 40);
  const measureMinColW = (th, colIdx, floorW, padPx = 12) => {
    let minW = floorW;
    if (!_measureCtx) return minW;
    _measureCtx.font = '700 12px Inter, sans-serif';
    const hdrText = (th.textContent || '').trim().replace(/\s+/g, ' ');
    if (hdrText) minW = Math.max(minW, Math.ceil(_measureCtx.measureText(hdrText).width) + padPx);
    _measureCtx.font = '600 12px Inter, sans-serif';
    for (let r = 0; r < tbodyRows.length; r++) {
      const td = tbodyRows[r].children[colIdx];
      if (!td || td.colSpan !== 1) continue;
      const view = td.querySelector('.student-cell-view');
      const txt = (view ? view.textContent : td.textContent || '').trim().replace(/\s+/g, ' ');
      if (!txt || txt === '—') continue;
      const w = Math.ceil(_measureCtx.measureText(txt).width) + padPx;
      if (w > minW) minW = w;
    }
    return minW;
  };

  const newWidths = subThs.map((th, idx) => {
    if (idx === nameIdx) return 0;
    const label = (th.textContent || '').trim().toUpperCase();
    if (/^LEVEL$/.test(label)) return measureMinColW(th, idx, 60, 14);
    if (/^(STEP|LVL)$/.test(label)) return measureMinColW(th, idx, 52, 12);
    if (/^(BTC|BATCH)$/.test(label)) return measureMinColW(th, idx, 60, 12);
    if (/^NIS$/.test(label)) return measureMinColW(th, idx, 88, 16);
    if (/^(PIC|PHOTO|PICTURE)$/.test(label)) {
      const dynPicW = parseInt(tableEl.style.getPropertyValue('--dyn-pic-col-w') || '', 10);
      return Number.isFinite(dynPicW) && dynPicW > 44 ? dynPicW : 44;
    }
    return measureMinColW(th, idx, 60, 12);
  });

  // Only shrink compact columns if viewport is genuinely tiny (never clip LEVEL/NIS on desktop)
  let otherIdSum = newWidths.reduce((s, w) => s + w, 0);
  if (otherIdSum > groupTargetW - 100 && otherIdSum > 0) {
    const scale = Math.max(0.75, (groupTargetW - 100) / otherIdSum);
    for (let i = 0; i < newWidths.length; i++) {
      if (i !== nameIdx) newWidths[i] = Math.max(40, Math.floor(newWidths[i] * scale));
    }
    otherIdSum = newWidths.reduce((s, w) => s + w, 0);
  }
  newWidths[nameIdx] = Math.max(100, groupTargetW - otherIdSum);

  // If viewport is wide enough, keep effective STUDENTS DATA exact at 25% (or minimum needed to prevent clipping on small viewports)
  const effectiveGroupW = Math.max(groupTargetW, otherIdSum + 100);
  const remainingW = Math.max(0, availableWidth - effectiveGroupW);
  const fitsInViewport = otherThs.length > 0 && otherThs.length <= 16 && (remainingW / otherThs.length) >= 54;

  // Batched WRITE phase
  const colEls = tableEl.querySelectorAll('colgroup col');
  const setColW = (idx, wPx) => {
    const colEl = colEls[idx];
    if (colEl) {
      colEl.style.setProperty('width', wPx, 'important');
      colEl.style.setProperty('min-width', wPx, 'important');
      colEl.style.setProperty('max-width', wPx, 'important');
    }
  };

  superTh.style.setProperty('width', `${effectiveGroupW}px`, 'important');
  superTh.style.setProperty('min-width', `${effectiveGroupW}px`, 'important');
  superTh.style.setProperty('max-width', `${effectiveGroupW}px`, 'important');

  for (let i = 0; i < subThs.length; i++) {
    const wPx = `${newWidths[i]}px`;
    const isPic = /^(PIC|PHOTO|PICTURE)$/.test((subThs[i].textContent || '').trim().toUpperCase());
    setColW(i, wPx);
    subThs[i].style.setProperty('width', wPx, 'important');
    subThs[i].style.setProperty('min-width', wPx, 'important');
    subThs[i].style.setProperty('max-width', wPx, 'important');
    if (i !== nameIdx) {
      subThs[i].style.setProperty('padding-left', isPic ? '2px' : '4px', 'important');
      subThs[i].style.setProperty('padding-right', isPic ? '2px' : '4px', 'important');
      subThs[i].style.setProperty('text-overflow', 'clip', 'important');
    } else {
      subThs[i].style.setProperty('padding-left', '6px', 'important');
      subThs[i].style.setProperty('padding-right', '6px', 'important');
    }
  }

  // Synchronize matching body/footer cells for all STUDENTS DATA columns
  const rows = tableEl.querySelectorAll('tbody tr, tfoot tr');
  rows.forEach(tr => {
    for (let i = 0; i < subThs.length; i++) {
      const td = tr.children[i];
      if (!td || td.colSpan !== 1) continue;
      const wPx = `${newWidths[i]}px`;
      const isPic = /^(PIC|PHOTO|PICTURE)$/.test((subThs[i].textContent || '').trim().toUpperCase());
      td.style.setProperty('width', wPx, 'important');
      td.style.setProperty('min-width', wPx, 'important');
      td.style.setProperty('max-width', wPx, 'important');
      td.style.setProperty('text-overflow', 'clip', 'important');
      if (i !== nameIdx) {
        td.style.setProperty('padding-left', isPic ? '2px' : '4px', 'important');
        td.style.setProperty('padding-right', isPic ? '2px' : '4px', 'important');
      } else {
        td.style.setProperty('padding-left', '6px', 'important');
        td.style.setProperty('padding-right', '6px', 'important');
        td.style.setProperty('overflow', 'hidden', 'important');
      }
    }
  });

  if (fitsInViewport) {
    tableEl.style.setProperty('table-layout', 'fixed', 'important');
    tableEl.style.setProperty('width', `${availableWidth}px`, 'important');

    // Content-aware width allocation so wide text cols (e.g. PROVINCE) fit on 1 line
    // without wasting horizontal space on compact cols (e.g. M/F, AGE, PIN, STATUS)
    const colMetrics = otherThs.map((th, idx) => {
      const colIdx = spanCount + idx;
      const hdrText = (th.textContent || '').trim().replace(/\s+/g, ' ');
      const hdrUpper = hdrText.toUpperCase();
      const isCompact = /^(M\/F|SEX|GENDER|AGE|PIN|STATUS|GRD|PTS|SCR|AVG|W\/P|#)$/.test(hdrUpper);
      const isWrapCol = th.classList.contains('col-wrap') || /^(BIRTHPLACE|EDUCATION|VILLAGE|ADDRESS)$/.test(hdrUpper);
      const isNoWrapPriority = /^(PROVINCE|REGENCY|DISTRICT|DOB|PIN|STATUS|M\/F|AGE)$/.test(hdrUpper);
      let hdrW = 36;
      if (_measureCtx && hdrText) {
        _measureCtx.font = '700 12px Inter, sans-serif';
        hdrW = Math.ceil(_measureCtx.measureText(hdrText).width) + 18;
      }
      let maxContentW = hdrW;
      let maxTwoLineW = hdrW;
      if (_measureCtx) {
        const bodyFont = /^(PIN|STATUS)$/.test(hdrUpper) ? '700 12px Inter, sans-serif' : '600 12px Inter, sans-serif';
        const cellPad = hdrUpper === 'PIN' ? 28 : 24;
        _measureCtx.font = bodyFont;
        for (let r = 0; r < tbodyRows.length; r++) {
          const td = tbodyRows[r].children[colIdx];
          if (!td || td.colSpan !== 1) continue;
          const view = td.querySelector('.student-cell-view');
          const txt = (view ? view.textContent : td.textContent || '').trim().replace(/\s+/g, ' ');
          if (!txt || txt === '—') continue;
          const btnChrome = td.querySelector('.btn-level-up-cell') ? 42 : 0;
          const w = Math.ceil(_measureCtx.measureText(txt).width) + btnChrome + cellPad;
          if (w > maxContentW) maxContentW = w;
          if (!isWrapCol && /\d/.test(txt)) {
            if (w > maxTwoLineW) maxTwoLineW = w;
          } else {
            const words = txt.split(' ').filter(Boolean);
            if (words.length <= 1) {
              if (w > maxTwoLineW) maxTwoLineW = w;
            } else {
              // Max 2 lines / ideal 1–2 words per line (§0.2.9): allow balanced 2-line split for 2+ word wrap cells
              const splitAt = Math.min(2, Math.ceil(words.length / 2));
              const line1 = words.slice(0, splitAt).join(' ');
              const line2 = words.slice(splitAt).join(' ');
              const w2 = Math.max(
                Math.ceil(_measureCtx.measureText(line1).width),
                Math.ceil(_measureCtx.measureText(line2).width)
              ) + cellPad;
              if (w2 > maxTwoLineW) maxTwoLineW = w2;
            }
          }
        }
      }
      const floorW = hdrUpper === 'PIN'
        ? Math.max(58, hdrW, maxContentW)
        : hdrUpper === 'STATUS'
          ? Math.max(62, hdrW, maxContentW)
          : /^(DOB|PROVINCE|REGENCY)$/.test(hdrUpper)
            ? Math.max(40, hdrW, Math.min(maxContentW, 190))
            : isWrapCol
              ? Math.max(40, hdrW, Math.min(maxTwoLineW, 136))
              : Math.max(40, hdrW);
      const capW = isCompact
        ? Math.max(floorW, Math.min(maxContentW, 76))
        : isNoWrapPriority
          ? Math.min(maxContentW, 190)
          : isWrapCol
            ? Math.min(maxContentW, 136)
            : Math.min(maxContentW, 160);
      return { floorW, desiredW: Math.max(floorW, capW), isCompact, isWrapCol, isNoWrapPriority, isEducation: hdrUpper === 'EDUCATION' };
    });

    const sumDesired = colMetrics.reduce((s, m) => s + m.desiredW, 0);
    const allocated = colMetrics.map(m => m.desiredW);

    if (sumDesired <= remainingW) {
      const surplus = remainingW - sumDesired;
      const flexIdxs = colMetrics.map((m, i) => (!m.isCompact ? i : -1)).filter(i => i >= 0);
      const targets = flexIdxs.length > 0 ? flexIdxs : colMetrics.map((_, i) => i);
      const baseAdd = Math.floor(surplus / targets.length);
      const rem = surplus - baseAdd * targets.length;
      targets.forEach((ti, k) => {
        allocated[ti] += baseAdd + (k === targets.length - 1 ? rem : 0);
      });
    } else {
      let deficit = sumDesired - remainingW;
      // Shrink wrapping columns first so single-line priority columns (e.g. PROVINCE) never truncate
      const shrinkOrder = [
        colMetrics.map((m, i) => (m.isWrapCol ? i : -1)).filter(i => i >= 0),
        colMetrics.map((m, i) => (!m.isWrapCol && !m.isNoWrapPriority ? i : -1)).filter(i => i >= 0),
        colMetrics.map((m, i) => (m.isNoWrapPriority ? i : -1)).filter(i => i >= 0)
      ];
      for (const group of shrinkOrder) {
        if (deficit <= 0 || group.length === 0) break;
        const groupSlack = group.reduce((s, i) => s + Math.max(0, allocated[i] - colMetrics[i].floorW), 0);
        if (groupSlack <= 0) continue;
        const take = Math.min(deficit, groupSlack);
        let taken = 0;
        group.forEach(i => {
          const slack = Math.max(0, allocated[i] - colMetrics[i].floorW);
          if (slack <= 0) return;
          const cut = Math.min(slack, Math.floor((slack / groupSlack) * take));
          allocated[i] -= cut;
          taken += cut;
        });
        deficit -= taken;
        for (const i of group) {
          if (deficit <= 0) break;
          const slack = allocated[i] - colMetrics[i].floorW;
          if (slack > 0) {
            const cut = Math.min(slack, deficit);
            allocated[i] -= cut;
            deficit -= cut;
          }
        }
      }
      const finalSum = allocated.reduce((s, w) => s + w, 0);
      let diff = remainingW - finalSum;
      if (diff > 0 && allocated.length > 0) {
        allocated[allocated.length - 1] += diff;
      } else if (diff < 0) {
        // Never crush STATUS/PIN below their floor; absorb tiny overflow across wrap cols first, then widest cols
        const absorbOrder = [
          ...colMetrics.map((m, i) => (m.isWrapCol && !m.isEducation ? i : -1)).filter(i => i >= 0),
          ...colMetrics.map((m, i) => (!m.isWrapCol && !m.isCompact ? i : -1)).filter(i => i >= 0),
        ];
        for (const i of absorbOrder) {
          if (diff >= 0) break;
          const spare = Math.max(0, allocated[i] - Math.max(40, colMetrics[i].isWrapCol ? 78 : colMetrics[i].floorW));
          const cut = Math.min(spare, -diff);
          allocated[i] -= cut;
          diff += cut;
        }
      }
    }

    otherThs.forEach((th, idx) => {
      const wPx = `${allocated[idx]}px`;
      setColW(spanCount + idx, wPx);
      th.style.setProperty('width', wPx, 'important');
      th.style.setProperty('min-width', wPx, 'important');
      th.style.setProperty('max-width', wPx, 'important');
    });
  } else {
    // Wide scrollable matrices: keep STUDENTS DATA locked at 25% while allowing horizontal scroll on data cols
    tableEl.style.removeProperty('table-layout');
    tableEl.style.removeProperty('width');
  }
}

if (typeof window !== 'undefined') {
  window.initColumnResize = initColumnResize;
  window.autoSizeTableColumns = autoSizeTableColumns;
}

// Universal auto-attach observer so all tables across all screens get column resizing (Rule 2.38 / Pillar 15)
export function initAllTablesColumnResize() {
  if (typeof document === 'undefined') return;
  const tables = document.querySelectorAll('#admin-console table:not(.no-resize), .table-wrap table');
  tables.forEach(table => {
    if (!table.dataset.colResizeInit) {
      table.dataset.colResizeInit = 'true';
      if (typeof window !== 'undefined' && window.initColumnResize) {
        window.initColumnResize(table);
      }
      if (typeof window !== 'undefined' && window.autoSizeTableColumns) {
        requestAnimationFrame(() => window.autoSizeTableColumns(table));
      }
    }
    // Universal 40px–200px zero-gap dynamic row height for all non-modal admin datagrid tables
    if (
      !table.dataset.dynRowInit &&
      !table.hasAttribute('data-dynamic-row-matrix') &&
      !table.closest('.modal-box, .modal-backdrop, .no-dyn-row') &&
      table.closest('.table-wrap') &&
      table.querySelector('tbody tr')
    ) {
      const wrapEl = table.closest('.table-wrap');
      const hostEl = wrapEl.parentElement || wrapEl;
      bindDynamicRowMatrix(hostEl, table, { minRowH: 40, maxRowH: 200, picAspect: 0.75 });
    }
  });
}

if (typeof window !== 'undefined') {
  window.initAllTablesColumnResize = initAllTablesColumnResize;
}

/**
 * Shared Dynamic Row Matrix Helper (SSOT per ui-invariants.md §2.8.3)
 * Dynamically scales tbody row height between [minRowH, maxRowH] (default 40–200px)
 * with zero bottom gap remainder and optional proportional square/portrait photo scaling.
 */
export function bindDynamicRowMatrix(containerEl, tableEl, options = {}) {
  if (!containerEl || !tableEl) return;
  const minRowH = Number(options.minRowH) || 40;
  const maxRowH = Number(options.maxRowH) || 200;
  const picAspect = Number(options.picAspect) || 0.75; // Universal 3:4 portrait ratio (SSOT)
  const wrapEl = tableEl.closest('.table-wrap') || containerEl;
  const bodyRows = tableEl.querySelectorAll('tbody tr');
  const rowCount = Math.max(1, bodyRows.length);

  if (tableEl._dynRowObs) {
    try { tableEl._dynRowObs.disconnect(); } catch (_) {}
    tableEl._dynRowObs = null;
  }

  const apply = () => {
    const measureEl = (containerEl && containerEl !== wrapEl && containerEl.clientHeight > 0) ? containerEl : wrapEl;
    if (!measureEl || !measureEl.clientHeight) return;
    const theadH = tableEl.querySelector('thead')?.offsetHeight || 60;
    const tfootH = tableEl.querySelector('tfoot')?.offsetHeight || 0;
    const borderV = Math.max(0, wrapEl.offsetHeight - wrapEl.clientHeight);
    const availH = Math.max(0, measureEl.clientHeight - theadH - tfootH - borderV);
    const exactRowH = availH / rowCount;
    const rowH = Math.max(minRowH, Math.min(maxRowH, Math.floor(exactRowH)));
    const picH = Math.max(30, Math.min(maxRowH - 10, rowH - 10));
    const picW = Math.round(picH * picAspect);
    const picColW = Math.max(44, picW + 12);
    tableEl.style.setProperty('--dyn-row-h', `${rowH}px`);
    tableEl.style.setProperty('--dyn-pic-h', `${picH}px`);
    tableEl.style.setProperty('--dyn-pic-w', `${picW}px`);
    tableEl.style.setProperty('--dyn-pic-col-w', `${picColW}px`);
    if (exactRowH >= minRowH && exactRowH <= maxRowH) {
      wrapEl.style.flex = '1 1 auto';
      tableEl.style.height = '100%';
    } else {
      wrapEl.style.flex = '0 1 auto';
      tableEl.style.height = 'auto';
    }
  };

  apply();
  tableEl.dataset.dynRowInit = 'true';
  if (typeof ResizeObserver === 'function') {
    const target = (containerEl && containerEl !== wrapEl) ? containerEl : wrapEl.parentElement || wrapEl;
    tableEl._dynRowObs = new ResizeObserver(() => requestAnimationFrame(apply));
    tableEl._dynRowObs.observe(target);
  }
}

if (typeof window !== 'undefined') {
  window.bindDynamicRowMatrix = bindDynamicRowMatrix;
}

if (typeof document !== 'undefined') {
  // Observe DOM additions in #admin-console to automatically attach resize handles
  const observer = new MutationObserver(() => {
    window.initAllTablesColumnResize();
  });
  const consoleEl = document.getElementById('admin-console') || document.body;
  if (consoleEl) {
    observer.observe(consoleEl, { childList: true, subtree: true });
  }
  // Initial run on DOMContentLoaded or immediate
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.initAllTablesColumnResize);
  } else {
    window.initAllTablesColumnResize();
  }
  // Re-lock STUDENTS DATA 25% width on viewport resize (debounced)
  if (!window._studentsDataResizeBound) {
    window._studentsDataResizeBound = true;
    let _resizeRaf = null;
    window.addEventListener('resize', () => {
      if (_resizeRaf) cancelAnimationFrame(_resizeRaf);
      _resizeRaf = requestAnimationFrame(() => {
        document.querySelectorAll('#admin-console table, .table-wrap table').forEach(t => {
          if (typeof window.autoSizeTableColumns === 'function') window.autoSizeTableColumns(t);
        });
      });
    }, { passive: true });
  }
}
