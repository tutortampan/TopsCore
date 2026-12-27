/**
 * TopsCore LMS — English Area (CEC Discipline & Fine Ledger)
 * Domain: A — ADMIN (CEC-Only Institutional Workspace)
 * Storage: Supabase (`english_area_batch_<batch_id>` sparse ledger)
 *
 * Matrix Columns (79 Columns):
 *   STUDENTS DATA: BTC, STUDENT NAME
 *   WEEK 1–12 (Super-Header, 72 Day Cols) -> MON, TUE, WED, THU, FRI, SAT (Sub-Header)
 *   SUMMARY & LEDGER: WORDS, FINES, PAID, DEBT
 *   AUDIT: RECORDED BY
 */

import { getSupabase } from '../supabase.js';
import { escapeHtml, showToast } from '../app.js?v=20261106_v160';
import { renderSmartStudentName, cleanStudentName, getMinStudentNameColWidth, autoFitStudentNames } from '../api.js?v=20261125_v688';
import {
  FINE_RATE_PER_WORD,
  MAX_ENGLISH_AREA_WEEKS,
  fetchEnglishAreaLedger,
  upsertEnglishAreaRow,
  computeRowTotals,
  subscribeEnglishAreaSync
} from '../english-area-store.js?v=20261205_v8';

const TOTAL_WEEKS = MAX_ENGLISH_AREA_WEEKS || 12;
const DAY_DEFS = [
  { d: 1, short: 'M', label: 'MON' },
  { d: 2, short: 'T', label: 'TUE' },
  { d: 3, short: 'W', label: 'WED' },
  { d: 4, short: 'T', label: 'THU' },
  { d: 5, short: 'F', label: 'FRI' },
  { d: 6, short: 'S', label: 'SAT' }
];
const DAY_LABEL_MAP = Object.fromEntries(DAY_DEFS.map(x => [x.d, x.label]));

function formatRpCompact(val) {
  const num = Number(val) || 0;
  if (num === 0) return '0';
  return 'Rp ' + Math.round(num).toLocaleString('id-ID');
}

function formatRpShort(val) {
  const num = Number(val) || 0;
  if (num === 0) return '0';
  if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1000) return Math.round(num / 1000) + 'k';
  return String(num);
}

function getCurrentAdminLabel() {
  try {
    const raw = localStorage.getItem('topscore_admin_session') || sessionStorage.getItem('topscore_admin_session');
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed.name || parsed.username || parsed.email || 'Admin';
    }
  } catch (_) {}
  return 'Admin';
}

export async function renderEnglishArea(container, opts = {}) {
  if (!container) return;

  if (!window._englishAreaState) {
    window._englishAreaState = {
      batchTab: '',
      debtOnly: false,
      search: ''
    };
  }

  container.innerHTML = `
    <div class="topscore-loading-center">
      <div class="spinner"></div>
      <p class="loading-text">Loading CEC English Area...</p>
    </div>
  `;

  try {
    const sb = await getSupabase();

    // 1. Fetch CEC institution, programs, levels, batches (explicit columns, zero select('*'))
    // Note: `levels` table has columns (id, name, level_number) — NO program_id column
    const [instRes, progRes, lvlRes, batchRes] = await Promise.all([
      sb.from('institutions').select('id, code, name'),
      sb.from('programs').select('id, institution_id, name, code'),
      sb.from('levels').select('id, name, level_number'),
      sb.from('batches').select('id, program_id, name, is_active, current_level_id')
    ]);
    if (lvlRes.error) console.warn('[EnglishArea] levels query error:', lvlRes.error.message);

    const cecInst = (instRes.data || []).find(i =>
      (i.code || '').toUpperCase() === 'CEC' || /cec|cake/i.test(i.name || '')
    );
    const cecInstIds = new Set(cecInst ? [cecInst.id] : []);
    const cecPrograms = (progRes.data || []).filter(p => cecInstIds.has(p.institution_id));
    const cecProgramIds = new Set(cecPrograms.map(p => p.id));

    const levelMap = new Map((lvlRes.data || []).map(l => [l.id, l]));
    const batchMap = new Map((batchRes.data || []).map(b => [b.id, b]));
    const activeCecBatches = (batchRes.data || [])
      .filter(b => cecProgramIds.has(b.program_id) && b.is_active === true)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
    const cecBatchIds = activeCecBatches.map(b => b.id);

    // 2. Fetch active non-alumni CEC students (strict zero-inactive & zero-alumni)
    let cecStudents = [];
    if (cecBatchIds.length > 0) {
      const { data: stuData, error: stuErr } = await sb
        .from('students')
        .select('id, name, nickname, batch_id, level_id, program_id, is_active, program_status, deleted_at')
        .in('batch_id', cecBatchIds)
        .eq('is_active', true)
        .is('deleted_at', null);

      if (stuErr) throw stuErr;

      cecStudents = (stuData || []).filter(s => {
        const st = (s.program_status || '').toUpperCase();
        return s.is_active === true && !s.deleted_at && st !== 'INACTIVE' && st !== 'ALUMNI' && st !== 'GRADUATED';
      });
    }

    // 3. Fetch English Area ledger from Supabase (12-week aggregate per student; fresh on view open)
    const res = await fetchEnglishAreaLedger({ force: opts.force !== false });
    const aggMap = res.map || new Map();
    const stepMaps = res.stepMaps || new Map();

    // Enrich student rows with Google Sheets ledger data
    const resolveStepNum = (lvlObj) => {
      if (lvlObj?.level_number != null && Number(lvlObj.level_number) > 0) {
        return Number(lvlObj.level_number);
      }
      const nm = String(lvlObj?.name || '').toLowerCase();
      if (/3|3rd|three/.test(nm)) return 3;
      if (/2|2nd|two/.test(nm)) return 2;
      return 1;
    };

    // Fallback batch-name map ONLY if database level metadata is missing
    const BATCH_STEP_FALLBACK = { '134': 3, '135': 1 };

    const enriched = cecStudents.map(s => {
      const batch = batchMap.get(s.batch_id);
      const bName = String(batch?.name || '').trim();
      const stuLvl = s.level_id ? levelMap.get(s.level_id) : null;
      const batchLvl = batch?.current_level_id ? levelMap.get(batch.current_level_id) : null;
      const lvl = stuLvl || batchLvl;

      let lvlNum = lvl ? resolveStepNum(lvl) : (BATCH_STEP_FALLBACK[bName] ?? 1);
      if (batchLvl) {
        const batchStep = resolveStepNum(batchLvl);
        if (batchStep > lvlNum) lvlNum = batchStep;
      }
      const lvlLabel = lvlNum === 1 ? '1st' : lvlNum === 2 ? '2nd' : lvlNum === 3 ? '3rd' : (lvl?.name || '1st');
      const stepNumNormalized = (lvlNum >= 1 && lvlNum <= 3) ? lvlNum : 1;
      const sheetRow = aggMap.get(String(s.id)) || stepMaps.get(stepNumNormalized)?.get(String(s.id)) || {};
      const totals = computeRowTotals(sheetRow);

      return {
        ...s,
        batchName: bName || '—',
        lvlNum,
        lvlLabel,
        sheetRow,
        totalWords: totals.totalViolation,
        totalFines: totals.totalFines,
        totalPaid: totals.paid,
        totalDebt: totals.debt,
        recordedByText: sheetRow.recorded_by || '—'
      };
    });

    enriched.sort((a, b) => {
      if ((a.lvlNum || 0) !== (b.lvlNum || 0)) return (a.lvlNum || 0) - (b.lvlNum || 0);
      const bc = (a.batchName || '').localeCompare(b.batchName || '', undefined, { sensitivity: 'base', numeric: true });
      if (bc !== 0) return bc;
      return cleanStudentName(a.name || '').localeCompare(cleanStudentName(b.name || ''), undefined, { sensitivity: 'base', numeric: true });
    });

    const paintTable = () => {
      const st = window._englishAreaState;
      const batchTabs = activeCecBatches.map(b => {
        const rawName = String(b.name || '').trim();
        const label = /^batch\b/i.test(rawName) ? rawName : `Batch ${rawName}`;
        const count = enriched.filter(r => String(r.batch_id) === String(b.id)).length;
        return { id: String(b.id), label, val: count };
      });
      if (!batchTabs.some(t => t.id === String(st.batchTab))) {
        st.batchTab = batchTabs[0]?.id || '';
      }

      // Register Active Batch tabs in Top Panel (#topbar-tabs-container)
      window._switchEnglishAreaBatch = (tabId) => {
        window._englishAreaState.batchTab = String(tabId || '');
        paintTable();
      };
      if (typeof window.setTopbarTabs === 'function') {
        window.setTopbarTabs(batchTabs, st.batchTab, 'window._switchEnglishAreaBatch');
      }

      const q = (st.search || '').trim().toLowerCase();
      const filtered = enriched.filter(row => {
        if (st.batchTab && String(row.batch_id) !== String(st.batchTab)) return false;
        if (st.debtOnly && row.totalDebt <= 0) return false;
        if (q) {
          const hay = `${row.name} ${row.nickname || ''} ${row.batchName} ${row.recordedByText}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      let grandViol = 0, grandFines = 0, grandPaid = 0, grandDebt = 0;
      filtered.forEach(r => {
        grandViol += r.totalWords;
        grandFines += r.totalFines;
        grandPaid += r.totalPaid;
        grandDebt += r.totalDebt;
      });

      const getStepColor = (w) => (w <= 4 ? 'var(--grade-e)' : w <= 8 ? 'var(--grade-c)' : 'var(--grade-a)');
      const colsPerStep = 4 * DAY_DEFS.length; // 24 cols per 4-week Step

      let superHdr = `
        <tr class="datagrid-super-header-row" style="height:30px;">
          <th colspan="2" class="super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider sticky-left-corner" style="height:30px; left:0; background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; border-right:2px solid rgba(255,255,255,0.22) !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">STUDENTS DATA</th>
          <th colspan="${colsPerStep}" class="super-hdr super-hdr-divider" style="height:30px; color:var(--grade-e) !important; text-align:center; border-right:2px solid rgba(255,255,255,0.32) !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">1ST STEP (WEEK 1–4)</th>
          <th colspan="${colsPerStep}" class="super-hdr super-hdr-divider" style="height:30px; color:var(--grade-c) !important; text-align:center; border-right:2px solid rgba(255,255,255,0.32) !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">2ND STEP (WEEK 5–8)</th>
          <th colspan="${colsPerStep}" class="super-hdr super-hdr-divider" style="height:30px; color:var(--grade-a) !important; text-align:center; border-right:2px solid rgba(255,255,255,0.32) !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">3RD STEP (WEEK 9–12)</th>
          <th colspan="4" class="super-hdr super-hdr-overall super-hdr-divider" style="height:30px; background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; text-align:center; border-right:2px solid rgba(255,255,255,0.22) !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">SUMMARY &amp; LEDGER</th>
          <th colspan="1" class="super-hdr super-hdr-overall" style="height:30px; background:var(--admin-header-bg, #111111) !important; color:#94a3b8 !important; text-align:center; border-bottom:1px solid rgba(255,255,255,0.14) !important;">AUDIT</th>
        </tr>
      `;

      // Priority Student Name Column Sizing: guarantee >= longest legally-abbreviated name,
      // show full names when space permits, and render 12 weeks (84 day columns) cleanly
      const availW = Math.max(920, (container.clientWidth || 1200) - 4);
      const minNameFloor = getMinStudentNameColWidth(filtered, { paddingPx: 24, headerMinPx: 140 });
      const longestFullChars = filtered.reduce((mx, r) => {
        const len = cleanStudentName(r.name || '').length + (r.nickname ? r.nickname.length + 3 : 0);
        return len > mx ? len : mx;
      }, 16);
      const nameW = Math.max(minNameFloor, Math.min(300, Math.ceil(longestFullChars * 7.5) + 28));

      const btcW = 60;
      const dayW = 24;
      const wordsW = 60;
      const finesW = 70;
      const paidW = 70;
      const debtW = 70;
      const auditW = 120;
      const totalDayCols = TOTAL_WEEKS * DAY_DEFS.length;
      const otherColsW = btcW + (totalDayCols * dayW) + wordsW + finesW + paidW + debtW + auditW;
      const totalTableW = Math.max(availW, otherColsW + nameW);
      const needsXScroll = totalTableW > availW;

      const colgroupHtml = `
        <colgroup>
          <col style="width:${btcW}px;">
          <col style="width:${nameW}px;">
          ${Array.from({ length: totalDayCols }, () => `<col style="width:${dayW}px;">`).join('')}
          <col style="width:${wordsW}px;">
          <col style="width:${finesW}px;">
          <col style="width:${paidW}px;">
          <col style="width:${debtW}px;">
          <col style="width:${auditW}px;">
        </colgroup>
      `;

      // Tier 2: Week Headers (WEEK 1–12 grouped under 1st/2nd/3rd Step) + rowspan="2" identity & summary cols
      let weekHdr = `
        <tr class="datagrid-sub-header-row" style="height:30px;">
          <th rowspan="2" class="sticky-left-col ea-btc-col" style="left:0; background:var(--admin-header-bg, #111111) !important; text-align:center; color:#ffffff !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;">BTC</th>
          <th rowspan="2" class="sticky-left-col super-hdr-divider ea-name-col col-name" style="left:${btcW}px; background:var(--admin-header-bg, #111111) !important; text-align:center; color:#ffffff !important; border-right:2px solid rgba(255,255,255,0.22) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;">STUDENT NAME</th>
      `;
      for (let w = 1; w <= TOTAL_WEEKS; w++) {
        const isStepEnd = (w % 4 === 0);
        const stepClr = getStepColor(w);
        weekHdr += `<th colspan="${DAY_DEFS.length}" class="super-hdr-divider col-week-end" style="height:30px; background:var(--admin-header-bg, #111111) !important; color:${stepClr} !important; text-align:center; border-right:2px solid ${isStepEnd ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)'} !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">WEEK ${w}</th>`;
      }
      weekHdr += `
          <th rowspan="2" class="ea-num-col" style="background:var(--admin-header-bg, #111111) !important; text-align:center; color:#cccccc !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Total English Area Words">WORDS</th>
          <th rowspan="2" class="ea-num-col" style="background:var(--admin-header-bg, #111111) !important; text-align:center; color:#cccccc !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Total Fines">FINES</th>
          <th rowspan="2" class="ea-num-col" style="background:var(--admin-header-bg, #111111) !important; text-align:center; color:#cccccc !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Total Paid">PAID</th>
          <th rowspan="2" class="ea-num-col super-hdr-divider" style="background:var(--admin-header-bg, #111111) !important; text-align:center; color:#cccccc !important; border-right:2px solid rgba(255,255,255,0.22) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Remaining Debt">DEBT</th>
          <th rowspan="2" class="ea-audit-col" style="background:var(--admin-header-bg, #111111) !important; text-align:center; color:#94a3b8 !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;">RECORDED BY</th>
        </tr>
      `;

      // Tier 3: Day Sub-Sub-Header (M T W T F S)
      let dayHdr = `<tr class="datagrid-sub-sub-header-row" style="height:30px;">`;
      for (let w = 1; w <= TOTAL_WEEKS; w++) {
        const isStepEnd = (w % 4 === 0);
        const stepClr = getStepColor(w);
        DAY_DEFS.forEach((dayDef, idx) => {
          const isSat = idx === DAY_DEFS.length - 1;
          const borderCol = isStepEnd ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)';
          dayHdr += `<th class="ea-day-hdr ${isSat ? 'super-hdr-divider col-week-end' : ''}" title="Week ${w} · ${dayDef.label}" style="background:var(--admin-header-bg, #111111) !important; text-align:center; color:${stepClr} !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important; ${isSat ? `border-right:2px solid ${borderCol} !important;` : ''}">${dayDef.short}</th>`;
        });
      }
      dayHdr += `</tr>`;
      const subHdr = weekHdr + dayHdr;

      let tbodyHtml = '';
      if (filtered.length === 0) {
        const activeBatchName = batchTabs.find(t => t.id === String(st.batchTab))?.label || 'selected batch';
        tbodyHtml = `
          <tr>
            <td colspan="${2 + totalDayCols + 5}" style="text-align:center; padding:40px 10px !important; color:var(--admin-text-muted, #94a3b8); font-size:12px;">
              No active CEC students enrolled in ${escapeHtml(activeBatchName)}.
            </td>
          </tr>
        `;
      } else {
        filtered.forEach((r) => {
          let weekCells = '';
          for (let w = 1; w <= TOTAL_WEEKS; w++) {
            const isStepEnd = (w % 4 === 0);
            DAY_DEFS.forEach((dayDef, idx) => {
              const d = dayDef.d;
              const wc = Math.max(0, Number(r.sheetRow[`w${w}_d${d}`]) || 0);
              const isSat = idx === DAY_DEFS.length - 1;
              const cellColor = wc > 0 ? 'var(--grade-e, #ff0000); font-weight:var(--fw-strong);' : 'var(--admin-text-muted, #64748b);';
              const satBorder = isStepEnd ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.16)';
              weekCells += `
                <td class="ea-day-cell ${isSat ? 'super-hdr-divider col-week-end' : ''}"
                    data-student-id="${r.id}" data-week="${w}" data-day="${d}"
                    style="text-align:center; cursor:pointer; color:${cellColor}; padding:0; ${isSat ? `border-right:2px solid ${satBorder} !important;` : ''}"
                    title="Week ${w} ${dayDef.label} — Click to update English Area">
                  ${wc > 0 ? wc : '·'}
                </td>
              `;
            });
          }

          const debtColor = r.totalDebt > 0 ? 'var(--grade-e, #ff0000); font-weight:var(--fw-strong);' : 'var(--admin-text-muted, #64748b);';
          const paidColor = r.totalPaid > 0 ? 'var(--grade-c, #00e5ff); font-weight:var(--fw-strong);' : 'var(--admin-text-muted, #64748b);';

          tbodyHtml += `
            <tr data-student-id="${r.id}" style="height:40px;">
              <td class="sticky-left-col ea-btc-col" style="left:0; text-align:center; font-weight:var(--fw-strong); color:var(--quad-c);">${escapeHtml(r.batchName)}</td>
              <td class="sticky-left-col super-hdr-divider ea-name-col col-name" style="left:${btcW}px; text-align:left; border-right:2px solid rgba(255,255,255,0.18) !important;">${renderSmartStudentName(r.name, { nickname: r.nickname || '', studentId: r.id })}</td>
              ${weekCells}
              <td class="ea-num-col" style="text-align:center; font-weight:var(--fw-strong); color:${r.totalWords > 0 ? 'var(--grade-d, #f47c2d)' : 'var(--admin-text-muted, #64748b)'};">${r.totalWords}</td>
              <td class="ea-num-col" style="text-align:center; font-variant-numeric:tabular-nums; color:${r.totalFines > 0 ? 'var(--admin-text-main, #f8fafc)' : 'var(--admin-text-muted, #64748b)'};">${formatRpCompact(r.totalFines)}</td>
              <td class="ea-pay-cell ea-num-col" data-student-id="${r.id}" style="text-align:center; cursor:pointer; font-variant-numeric:tabular-nums; color:${paidColor}" title="Click to record payment">${formatRpCompact(r.totalPaid)}</td>
              <td class="ea-pay-cell ea-num-col super-hdr-divider" data-student-id="${r.id}" style="text-align:center; cursor:pointer; font-variant-numeric:tabular-nums; border-right:2px solid rgba(255,255,255,0.18) !important; color:${debtColor}" title="${r.totalDebt > 0 ? 'Unpaid debt — click to settle' : 'Cleared'}">${formatRpCompact(r.totalDebt)}</td>
              <td class="ea-audit-col" style="text-align:left; color:var(--admin-text-muted, #94a3b8);">${escapeHtml(r.recordedByText)}</td>
            </tr>
          `;
        });
      }

      const tfootHtml = `
        <tfoot>
          <tr class="datagrid-summary-row" style="height:30px;">
            <td colspan="2" class="sticky-left-col super-hdr-divider" style="left:0; text-align:left; padding:0 10px; font-weight:var(--fw-strong); color:#cccccc; border-right:2px solid rgba(255,255,255,0.22) !important;">TOTAL (${filtered.length} Students)</td>
            <td colspan="${totalDayCols}" class="super-hdr-divider" style="text-align:center; color:var(--admin-text-muted, #94a3b8); font-size:12px; border-right:2px solid rgba(255,255,255,0.22) !important;">${TOTAL_WEEKS}-Week Ledger</td>
            <td style="text-align:center; font-weight:var(--fw-strong); color:var(--grade-d, #f47c2d); padding:0 10px;">${grandViol}</td>
            <td style="text-align:center; font-weight:var(--fw-strong); color:#cccccc; padding:0 10px;">${formatRpCompact(grandFines)}</td>
            <td style="text-align:center; font-weight:var(--fw-strong); color:var(--grade-c, #00e5ff); padding:0 10px;">${formatRpCompact(grandPaid)}</td>
            <td class="super-hdr-divider" style="text-align:center; font-weight:var(--fw-strong); color:${grandDebt > 0 ? 'var(--grade-e, #ff0000)' : 'var(--grade-c, #00e5ff)'}; padding:0 10px; border-right:2px solid rgba(255,255,255,0.22) !important;">${formatRpCompact(grandDebt)}</td>
            <td style="text-align:left; padding:0 10px; color:var(--admin-text-muted, #94a3b8);">—</td>
          </tr>
        </tfoot>
      `;

      // Single Perimeter Ownership: .table-wrap directly inside #admin-content-area
      container.innerHTML = `
        <div class="table-wrap" style="flex:1 1 0; min-height:0; height:100%; overflow-y:auto; overflow-x:${needsXScroll ? 'auto' : 'hidden'};">
          <table class="data-table admin-standard-table" id="table-english-area-matrix" data-autofit-skip="1" style="width:${totalTableW}px !important; max-width:none !important;">
            ${colgroupHtml}
            <thead class="datagrid-thead has-super-headers">
              ${superHdr}
              ${subHdr}
            </thead>
            <tbody>
              ${tbodyHtml}
            </tbody>
            ${tfootHtml}
          </table>
        </div>
      `;
      autoFitStudentNames(container);

      container.querySelectorAll('.ea-day-cell').forEach(td => {
        td.addEventListener('click', () => {
          const stu = enriched.find(x => x.id === td.dataset.studentId);
          if (stu) openViolationEditorModal(stu, Number(td.dataset.week), Number(td.dataset.day), () => renderEnglishArea(container));
        });
      });

      container.querySelectorAll('.ea-pay-cell').forEach(td => {
        td.addEventListener('click', () => {
          const stu = enriched.find(x => x.id === td.dataset.studentId);
          if (stu) openPaymentSettlementModal(stu, () => renderEnglishArea(container));
        });
      });

      if (typeof window.setBottomInfobar === 'function') {
        const neutralGhostBtn = 'height:30px;padding:0 10px;font-size:12px;font-weight:var(--fw-strong);border-radius:6px;border:none;background:var(--dark-chrome, #222222);color:#e5e7eb;cursor:pointer;';
        const leftHtml = `
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:nowrap;">
            <button type="button" id="ea-debt-only-btn" style="height:30px;padding:0 10px;font-size:12px;font-weight:var(--fw-strong);border-radius:4px;border:1px solid ${st.debtOnly ? 'var(--grade-e, #ff0000)' : 'rgba(255,255,255,0.2)'};background:${st.debtOnly ? 'rgba(255,0,0,0.16)' : 'transparent'};color:${st.debtOnly ? '#ff4d4d' : '#cbd5e1'};cursor:pointer;">DEBT ONLY</button>
            <input type="text" id="ea-search-input" value="${escapeHtml(st.search)}" placeholder="Search student / batch..." style="height:30px;width:160px;padding:0 10px;font-size:12px;border-radius:4px;border:1px solid rgba(255,255,255,0.16);background:var(--hdr-dark);color:var(--admin-text-main, #f8fafc);" />
          </div>
        `;
        const centerHtml = `
          <div style="display:flex; align-items:center; gap:10px; font-size:12px; font-weight:var(--fw-strong);">
            <span>STUDENTS: <strong>${filtered.length}</strong></span>
            <span>WORDS: <strong style="color:var(--grade-d, #f47c2d);">${grandViol}</strong></span>
            <span>FINES: <strong>${formatRpShort(grandFines)}</strong></span>
            <span>PAID: <strong style="color:var(--grade-c, #00e5ff);">${formatRpShort(grandPaid)}</strong></span>
            <span>DEBT: <strong style="color:${grandDebt > 0 ? 'var(--grade-e, #ff0000)' : 'var(--grade-c, #00e5ff)'};">${formatRpCompact(grandDebt)}</strong></span>
          </div>
        `;
        const rightHtml = `
          <div style="display:flex; align-items:center; gap:8px;">
            <button type="button" id="ea-refresh-btn" style="${neutralGhostBtn}" title="Reload English Area ledger from Supabase">REFRESH</button>
          </div>
        `;
        const wasSearchFocused = document.activeElement?.id === 'ea-search-input';
        const prevCaretStart = wasSearchFocused ? document.activeElement.selectionStart : null;
        const prevCaretEnd = wasSearchFocused ? document.activeElement.selectionEnd : null;

        window.setBottomInfobar(leftHtml, rightHtml, centerHtml);

        const searchInp = document.getElementById('ea-search-input');
        if (wasSearchFocused && searchInp) {
          searchInp.focus();
          if (prevCaretStart != null && prevCaretEnd != null) {
            try { searchInp.setSelectionRange(prevCaretStart, prevCaretEnd); } catch (_) {}
          }
        }

        document.getElementById('ea-debt-only-btn')?.addEventListener('click', () => {
          window._englishAreaState.debtOnly = !window._englishAreaState.debtOnly;
          paintTable();
        });
        searchInp?.addEventListener('input', (e) => {
          window._englishAreaState.search = e.target.value;
          paintTable();
        });
        document.getElementById('ea-refresh-btn')?.addEventListener('click', () => {
          renderEnglishArea(container, { force: true });
        });
      }
    };

    paintTable();

    if (window._englishAreaSyncUnsub) {
      try { window._englishAreaSyncUnsub(); } catch (_) {}
    }
    window._englishAreaSyncUnsub = subscribeEnglishAreaSync(() => {
      if (document.body.contains(container) && container.querySelector('#table-english-area-matrix')) {
        renderEnglishArea(container, { force: true });
      }
    });
  } catch (err) {
    console.error('[EnglishArea] Render error:', err);
    container.innerHTML = `
      <div style="padding:30px; text-align:center; color:var(--grade-e, #ff0000); font-size:12px;">
        Failed to load English Area ledger: ${escapeHtml(err?.message || String(err))}
      </div>
    `;
  }
}

function openViolationEditorModal(stu, week, day, onSaved) {
  const fieldKey = `w${week}_d${day}`;
  const count = Math.max(0, Number(stu.sheetRow?.[fieldKey]) || 0);

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.75);display:flex;align-items:center;justify-content:center;z-index:9999;';
  overlay.innerHTML = `
    <div style="width:360px;background:var(--admin-surface, #111111);border:1px solid rgba(239, 68, 68,0.4);border-radius:10px;padding:20px;color:var(--admin-text-main, #f8fafc);box-shadow:0 20px 50px rgba(0,0,0,0.6);">
      <div style="font-size:14px;font-weight:var(--fw-strong);color:#ef4444;margin-bottom:4px;">ENGLISH AREA</div>
      <div style="font-size:12px;color:var(--admin-text-muted, #94a3b8);margin-bottom:20px;">
        ${escapeHtml(stu.name)} · ${escapeHtml(stu.batchName)} · <strong>Week ${week} (${DAY_LABEL_MAP[day] || 'MON'})</strong>
      </div>
      <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:10px;">
        <button type="button" id="ea-dec-btn" style="width:40px;height:40px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.06);color:#cccccc;font-size:18px;font-weight:var(--fw-strong);cursor:pointer;">−</button>
        <input type="number" id="ea-word-input" min="0" value="${count}" style="width:90px;height:40px;text-align:center;font-size:18px;font-weight:var(--fw-strong);border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:#020617;color:#cccccc;" />
        <button type="button" id="ea-inc-btn" style="width:40px;height:40px;border-radius:6px;border:1px solid rgba(239, 68, 68,0.5);background:rgba(239, 68, 68,0.18);color:#ef4444;font-size:18px;font-weight:var(--fw-strong);cursor:pointer;">+</button>
      </div>
      <div id="ea-fine-preview" style="text-align:center;font-size:12px;color:var(--admin-text-muted, #94a3b8);margin-bottom:20px;">
        Fine: <strong style="color:#cccccc;">${formatRpCompact(count * FINE_RATE_PER_WORD)}</strong> (Rp 2,000 / word)
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" id="ea-cancel-btn" style="height:30px;padding:0 20px;border-radius:6px;border:none;background:var(--dark-chrome, #222222);color:#94a3b8;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">CLOSE</button>
        <button type="button" id="ea-save-btn" style="height:30px;padding:0 20px;border-radius:6px;border:1px solid #ef4444;background:#ef4444;color:#ffffff;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const input = overlay.querySelector('#ea-word-input');
  const preview = overlay.querySelector('#ea-fine-preview');
  const syncPreview = () => {
    const v = Math.max(0, parseInt(input.value, 10) || 0);
    input.value = v;
    preview.innerHTML = `Fine: <strong style="color:#cccccc;">${formatRpCompact(v * FINE_RATE_PER_WORD)}</strong> (Rp 2,000 / word)`;
  };

  overlay.querySelector('#ea-dec-btn').onclick = () => { input.value = Math.max(0, (parseInt(input.value, 10) || 0) - 1); syncPreview(); };
  overlay.querySelector('#ea-inc-btn').onclick = () => { input.value = (parseInt(input.value, 10) || 0) + 1; syncPreview(); };
  input.oninput = syncPreview;
  overlay.querySelector('#ea-cancel-btn').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  overlay.querySelector('#ea-save-btn').onclick = async () => {
    const wordCount = Math.max(0, parseInt(input.value, 10) || 0);
    const saveBtn = overlay.querySelector('#ea-save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      const updatedRow = {
        student_id: stu.id,
        batch_id: stu.batch_id,
        step: stu.lvlNum,
        batch: stu.batchName,
        level: stu.lvlLabel,
        student_name: stu.name,
        [fieldKey]: wordCount,
        recorded_by: getCurrentAdminLabel()
      };
      await upsertEnglishAreaRow(updatedRow);
      overlay.remove();
      showToast('English Area record saved.', 'success');
      if (onSaved) onSaved();
    } catch (err) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save';
      showToast(`Failed to save: ${err?.message || err}`, 'error');
    }
  };
}

function openPaymentSettlementModal(stu, onSaved) {
  if (stu.totalDebt <= 0 && stu.totalFines <= 0) {
    showToast('No English Area records for this student.', 'info');
    return;
  }

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.75);display:flex;align-items:center;justify-content:center;z-index:9999;';
  overlay.innerHTML = `
    <div class="english-area-payment-card" style="width:380px;background:var(--admin-surface, #111111);border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45);border-radius:10px;padding:20px;color:var(--admin-text-main, #f8fafc);box-shadow:0 20px 50px rgba(0,0,0,0.6);">
      <div style="font-size:14px;font-weight:var(--fw-strong);color:var(--quad-c);margin-bottom:4px;">ENGLISH AREA PAYMENT</div>
      <div style="font-size:12px;color:var(--admin-text-muted, #94a3b8);margin-bottom:10px;">
        ${escapeHtml(stu.name)} · ${escapeHtml(stu.batchName)}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px;font-size:12px;text-align:center;">
        <div style="padding:8px;border-radius:6px;background:rgba(255,255,255,0.04);">
          <div style="color:#94a3b8;">FINES</div>
          <div style="font-weight:var(--fw-strong);">${formatRpCompact(stu.totalFines)}</div>
        </div>
        <div style="padding:8px;border-radius:6px;background:rgba(0,229,255,0.08);">
          <div style="color:#00e5ff;">PAID</div>
          <div style="font-weight:var(--fw-strong);color:#00e5ff;">${formatRpCompact(stu.totalPaid)}</div>
        </div>
        <div style="padding:8px;border-radius:6px;background:rgba(255,0,0,0.1);">
          <div style="color:#ff4d4d;">DEBT</div>
          <div style="font-weight:var(--fw-strong);color:#ff4d4d;">${formatRpCompact(stu.totalDebt)}</div>
        </div>
      </div>
      <div style="margin-bottom:20px;">
        <label style="display:block;font-size:12px;font-weight:var(--fw-strong);color:#94a3b8;margin-bottom:4px;">Payment Amount (Rp)</label>
        <div style="display:flex;gap:6px;">
          <input type="number" id="ea-pay-amount" min="0" max="${stu.totalDebt}" value="${stu.totalDebt}" style="flex:1;height:40px;padding:0 10px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:#020617;color:#cccccc;font-size:14px;font-weight:var(--fw-strong);" />
          <button type="button" id="ea-pay-full-btn" style="height:40px;padding:0 10px;border-radius:6px;border:1px solid rgba(0,229,255,0.4);background:rgba(0,229,255,0.12);color:#00e5ff;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">FULL</button>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" id="ea-pay-cancel" style="height:30px;padding:0 20px;border-radius:6px;border:none;background:var(--dark-chrome, #222222);color:#94a3b8;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">CLOSE</button>
        <button type="button" id="ea-pay-confirm" style="height:30px;padding:0 20px;border-radius:6px;border:1px solid var(--quad-c);background:var(--quad-c);color:#020617;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const amtInput = overlay.querySelector('#ea-pay-amount');
  overlay.querySelector('#ea-pay-full-btn').onclick = () => { amtInput.value = stu.totalDebt; };
  overlay.querySelector('#ea-pay-cancel').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  overlay.querySelector('#ea-pay-confirm').onclick = async () => {
    const payAmt = Math.min(stu.totalDebt, Math.max(0, Number(amtInput.value) || 0));
    if (payAmt <= 0) {
      showToast('Enter a valid payment amount.', 'warning');
      return;
    }
    const confirmBtn = overlay.querySelector('#ea-pay-confirm');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Saving...';

    try {
      const updatedRow = {
        student_id: stu.id,
        batch_id: stu.batch_id,
        step: stu.lvlNum,
        batch: stu.batchName,
        level: stu.lvlLabel,
        student_name: stu.name,
        paidDelta: payAmt,
        recorded_by: stu.sheetRow?.recorded_by || getCurrentAdminLabel()
      };
      await upsertEnglishAreaRow(updatedRow);
      overlay.remove();
      showToast('Payment saved.', 'success');
      if (onSaved) onSaved();
    } catch (err) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Save';
      showToast(`Payment failed: ${err?.message || err}`, 'error');
    }
  };
}
