/**
 * TopsCore LMS — Drive & Sheets Registry (Sync & Backup Hub)
 * Domain: D — DATA (Multi-Tenant: CEC & TOP)
 *
 * Storage (Zero-Egress, Zero-DDL):
 *   - Batch Sheets SSOT: `site_settings.camp_batch_sheet_links` (backward-compatible with camp-sheet-translator.js)
 *   - Operational & Docs Registry: `site_settings.drive_operational_registry`
 *   - Bridge Metadata (never exposes secret values): `site_settings` keys `sheets_webapp_url`, `sheets_webapp_secret` (boolean presence only)
 *
 * Strict Guardrails:
 *   - Supabase-first non-blocking render (never awaits GAS/Sheets on load).
 *   - Zero auto-polling, zero Realtime WebSocket, zero focus/visibilitychange refetch.
 *   - Single perimeter ownership (no nested 10px wrapper padding inside #admin-content-area).
 *   - Direct ceiling docking: `.table-wrap` (`thead`) sits 10px from Top Panel.
 *   - Two-tier 30px+30px=60px themed headers with exact group color match & 2px solid #525252 dividers.
 *   - Pure typography status/category cells (zero pills/capsules/glow) & zero ellipsis truncation.
 *   - Master Edit Mode (`window.toggleGlobalEditMode()`) with inline Excel grid editing & no row-level Edit buttons.
 *   - Dynamic row fill (`window.bindDynamicRowMatrix`, 40px–200px) for zero blank bottom gap.
 *   - All controls, filters, summaries, and actions anchor in the 40px Bottom Infobar.
 *   - 100% English UI & Round-Ten element heights/spacing.
 */

import { getSupabase } from '../supabase.js?v=20261230_v726';
import { escapeHtml, showToast } from '../app.js?v=20261230_v726';
import { getSvgIcon } from '../svg-icons.js?v=20261230_v726';
import { syncToSheets } from '../sheets-sync.js?v=20261230_v726';
import {
  extractGoogleSheetId,
  loadCampBatchSheetLinks,
  saveCampBatchSheetLink,
  openCampSheetTranslatorModal
} from './camp-sheet-translator.js?v=20261230_v726';
import { openAttendanceSheetsSyncModal } from './class-attendance.js?v=20261230_v726';

const OPERATIONAL_REGISTRY_KEY = 'drive_operational_registry';
const DRIVE_ROOT_FOLDER_NAME = 'TopsCore Database';
const CACHE_TTL_MS = 120 * 1000;
const SUP_STYLE = 'font-size:0.75em;vertical-align:super;line-height:0;text-transform:none;';

const _cache = {
  loadedAt: 0,
  tenant: null,
  batches: [],
  batchLinks: {},
  operational: [],
  bridgeMeta: {
    hasWebappUrl: false,
    maskedWebappUrl: '',
    webappUpdatedAt: '',
    hasLegacySecret: false,
    legacySecretUpdatedAt: ''
  }
};

let _saveChain = Promise.resolve();
function enqueueSave(fn) {
  const next = _saveChain.then(fn, fn);
  _saveChain = next.catch(() => {});
  return next;
}

const GOOGLE_URL_RE = /https?:\/\/(?:docs|drive)\.google\.com\/[^\s<>"')\]}]+/gi;
const NON_LEARNING_RE = /kebersihan|religi|notulen|asrama|study\s*outside|rujak\s*party|funday|kader|outings?/i;

function normalizeGoogleLinkTitle(rawLine, fallbackType, fileId) {
  const cleaned = String(rawLine || '')
    .replace(GOOGLE_URL_RE, '')
    .replace(/\[?\d{1,2}\/\d{1,2}\/\d{2,4},?\s*\d{1,2}[:.]\d{2}(?:\s*[AP]M)?\]?\s*-?\s*/gi, '')
    .replace(/^[^:]{0,40}:\s*(?=.*[A-Za-z])/, (m) => (/^(https?|link|url|sheet|absen|lembar)/i.test(m.trim()) ? m : ''))
    .replace(/^\s*[-–—*•]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length >= 3 && cleaned.length <= 140) return cleaned;
  return `${fallbackType === 'DOC' ? 'Google Doc' : fallbackType === 'FOLDER' ? 'Drive Folder' : 'Google Sheet'} (${String(fileId || '').slice(0, 6)})`;
}

function detectGoogleDocType(url) {
  if (/\/spreadsheets\/d\//i.test(url)) return 'SHEET';
  if (/\/document\/d\//i.test(url)) return 'DOC';
  if (/\/folders\//i.test(url)) return 'FOLDER';
  return 'LINK';
}

function detectSuggestedCategory(contextText, docType) {
  const t = String(contextText || '').toLowerCase();
  if (t.includes('english area')) return 'ENGLISH AREA';
  if (t.includes('absen') || t.includes('attendance')) return 'ATTENDANCE';
  if (t.includes('backup') || t.includes('arsip') || t.includes('archive')) return 'BACKUP';
  if (docType === 'DOC') return 'DOCS';
  return 'OPERATIONS';
}

function detectBatchMentions(contextText) {
  const found = new Set();
  const s = String(contextText || '').toUpperCase();
  const campMatches = s.matchAll(/\b(?:C\.?\s*|CAMP\s*)?(1[2-9]\d)\b/g);
  for (const m of campMatches) found.add(m[1]);
  const topMatches = s.matchAll(/\b(EV-?\d{2}|SH-?\d{2}|TP-?\d{2})\b/g);
  for (const m of topMatches) found.add(m[1].replace('-', ''));
  return [...found];
}

function buildExistingFileIdMap(batchLinks, operational, batches) {
  const map = new Map();
  const pushLoc = (fid, label) => {
    if (!fid) return;
    if (!map.has(fid)) map.set(fid, []);
    const arr = map.get(fid);
    if (!arr.includes(label)) arr.push(label);
  };
  const batchNameById = new Map((batches || []).map(b => [String(b.id), String(b.name || '')]));
  for (const [bId, entry] of Object.entries(batchLinks || {})) {
    const bName = entry?.batchName || batchNameById.get(String(bId)) || bId.slice(0, 6);
    if (entry?.url) pushLoc(extractGoogleFileId(entry.url), `Batch ${bName} Grades`);
    const att = entry?.links?.attendance || {};
    for (const step of ['1', '2', '3']) {
      if (att[step]) pushLoc(extractGoogleFileId(att[step]), `Batch ${bName} Att. ${step}`);
    }
  }
  for (const item of (operational || [])) {
    const fid = item?.fileId || extractGoogleFileId(item?.url);
    const st = String(item?.status || 'ACTIVE').toUpperCase();
    const inst = String(item?.institution || 'CEC').toUpperCase();
    pushLoc(fid, `${inst}: ${item?.title || 'Untitled'} (${st})`);
  }
  return map;
}

function analyzePastedGoogleLinks(rawText, batchLinks, operational, batches) {
  const lines = String(rawText || '').split(/\r?\n/);
  const existingMap = buildExistingFileIdMap(batchLinks, operational, batches);
  const seen = new Map();
  let totalUrlsFound = 0;
  let duplicateInPaste = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const matches = line.match(GOOGLE_URL_RE);
    if (!matches) continue;

    // Look at the current line (minus URL) and up to 2 previous non-empty lines for context/title
    let contextLine = line.replace(GOOGLE_URL_RE, '').trim();
    if (contextLine.length < 3) {
      for (let p = i - 1; p >= Math.max(0, i - 2); p--) {
        const prev = lines[p].trim();
        if (prev && !GOOGLE_URL_RE.test(prev)) {
          contextLine = prev;
          break;
        }
        GOOGLE_URL_RE.lastIndex = 0;
      }
    }
    GOOGLE_URL_RE.lastIndex = 0;

    for (const rawUrl of matches) {
      const cleanUrl = rawUrl.replace(/[.,;]+$/, '');
      if (!isSafeHttpUrl(cleanUrl)) continue;
      totalUrlsFound++;
      const fileId = extractGoogleFileId(cleanUrl);
      const dedupKey = fileId || cleanUrl;
      if (seen.has(dedupKey)) {
        duplicateInPaste++;
        const prevItem = seen.get(dedupKey);
        prevItem.pasteCount++;
        continue;
      }
      const docType = detectGoogleDocType(cleanUrl);
      const title = normalizeGoogleLinkTitle(contextLine, docType, fileId);
      const combinedCtx = `${title} ${contextLine}`;
      const existingLocations = fileId ? (existingMap.get(fileId) || []) : [];
      const isNonLearning = NON_LEARNING_RE.test(combinedCtx);
      const batchesFound = detectBatchMentions(combinedCtx);
      const category = detectSuggestedCategory(combinedCtx, docType);

      let stateTag = 'NEW';
      if (existingLocations.length > 0) stateTag = 'EXISTING';
      else if (isNonLearning) stateTag = 'NON-LEARNING';

      seen.set(dedupKey, {
        fileId,
        url: cleanUrl,
        title,
        docType,
        category,
        batchesFound,
        existingLocations,
        isNonLearning,
        stateTag,
        pasteCount: 1,
        selected: stateTag === 'NEW'
      });
    }
  }

  const items = [...seen.values()].sort((a, b) => {
    const rank = { 'NEW': 0, 'NON-LEARNING': 1, 'EXISTING': 2 };
    return (rank[a.stateTag] ?? 9) - (rank[b.stateTag] ?? 9);
  });

  return {
    items,
    totalUrlsFound,
    duplicateInPaste,
    newCount: items.filter(x => x.stateTag === 'NEW').length,
    existingCount: items.filter(x => x.stateTag === 'EXISTING').length,
    nonLearningCount: items.filter(x => x.stateTag === 'NON-LEARNING').length
  };
}

function safeFileIdShort(id) {
  const s = String(id || '').trim();
  if (!s) return '—';
  return s.length > 14 ? `${s.slice(0, 6)}...${s.slice(-4)}` : s;
}

function openBulkLinkAnalyzerModal({ tenant, sb, onSaved }) {
  ensureDriveSheetsStyles();
  const prev = document.getElementById('ds-bulk-link-modal');
  if (prev) prev.remove();

  const overlay = document.createElement('div');
  overlay.id = 'ds-bulk-link-modal';
  overlay.className = 'ds-modal-overlay';

  let lastAnalyzed = [];

  overlay.innerHTML = `
    <div class="ds-modal-box" role="dialog" aria-modal="true" aria-label="Add &amp; Analyze Google Links" style="max-width:900px;width:95vw;">
      <div class="ds-modal-header">
        ${getSvgIcon('file-text', 16)}
        <span>ADD &amp; ANALYZE GOOGLE LINKS &mdash; ${escapeHtml(tenant)}</span>
      </div>
      <div class="ds-modal-body" style="max-height:70vh;">
        <div class="ds-field">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <label for="ds-bulk-textarea">Paste any Google Drive / Sheets / Docs links (WhatsApp chat copy-paste supported)</label>
            <button type="button" id="ds-bulk-analyze-btn" style="${getModalCtaStyle('confirm')}">ANALYZE LINKS</button>
          </div>
          <textarea id="ds-bulk-textarea" style="min-height:110px;font-family:inherit;" placeholder="Example:&#10;ABSEN C. 136 1ST DAN 135 3RD&#10;https://docs.google.com/spreadsheets/d/.../edit?usp=sharing&#10;&#10;ENGLISH AREA CAMP&#10;https://docs.google.com/spreadsheets/d/..."></textarea>
        </div>
        <div id="ds-bulk-summary" style="display:none;font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted);padding:6px 10px;background:var(--admin-row-alt,rgba(15,23,42,0.04));border-radius:10px;"></div>
        <div id="ds-bulk-results" style="display:none;border:1px solid var(--admin-border,#cbd5e1);border-radius:10px;overflow:auto;max-height:300px;"></div>
      </div>
      <div class="ds-modal-footer">
        <button type="button" id="ds-bulk-cancel" style="${getModalCtaStyle('cancel')}">CANCEL</button>
        <button type="button" id="ds-bulk-save" style="${getModalCtaStyle('confirm')}" disabled>SAVE SELECTED (0)</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#ds-bulk-cancel').onclick = close;

  const ta = overlay.querySelector('#ds-bulk-textarea');
  const summaryEl = overlay.querySelector('#ds-bulk-summary');
  const resultsEl = overlay.querySelector('#ds-bulk-results');
  const saveBtn = overlay.querySelector('#ds-bulk-save');
  ta?.focus();

  const updateSaveCount = () => {
    const count = lastAnalyzed.filter(x => x.selected).length;
    saveBtn.disabled = count === 0;
    saveBtn.textContent = `SAVE SELECTED (${count})`;
  };

  const renderAnalysis = () => {
    const res = analyzePastedGoogleLinks(ta.value, _cache.batchLinks, _cache.operational, _cache.batches);
    lastAnalyzed = res.items;

    if (!res.items.length) {
      summaryEl.style.display = 'block';
      summaryEl.textContent = 'No Google Drive, Sheets, or Docs URLs detected. Paste full https://docs.google.com/... or https://drive.google.com/... links.';
      resultsEl.style.display = 'none';
      resultsEl.innerHTML = '';
      updateSaveCount();
      return;
    }

    summaryEl.style.display = 'block';
    summaryEl.innerHTML = `
      Found <strong>${res.totalUrlsFound}</strong> URL(s) &rarr;
      <strong>${res.items.length}</strong> unique file(s) |
      <span style="color:var(--grade-a);">NEW: ${res.newCount}</span> |
      <span>EXISTING / OVERLAP: ${res.existingCount}</span> |
      <span style="color:var(--grade-c);">NON-LEARNING: ${res.nonLearningCount}</span> |
      <span>DUPLICATES MERGED: ${res.duplicateInPaste}</span>
    `;

    const rowsHtml = res.items.map((item, idx) => {
      const statusColor = item.stateTag === 'NEW'
        ? 'var(--grade-a)'
        : item.stateTag === 'NON-LEARNING'
          ? 'var(--grade-c)'
          : 'var(--admin-text-muted)';
      const originInfo = item.existingLocations.length
        ? item.existingLocations.map(l => escapeHtml(l)).join('<br>')
        : (item.batchesFound.length ? `Detected batch: ${escapeHtml(item.batchesFound.join(', '))}` : 'Not in registry yet');
      const dupNote = item.pasteCount > 1 ? ` (x${item.pasteCount} in paste)` : '';
      return `
        <tr>
          <td style="text-align:center;">
            <input type="checkbox" class="ds-bulk-chk" data-idx="${idx}" ${item.selected ? 'checked' : ''} style="width:20px;height:20px;cursor:pointer;accent-color:var(--quad-d);" />
          </td>
          <td style="text-align:center;font-weight:var(--fw-strong);color:${statusColor};">${escapeHtml(item.stateTag)}</td>
          <td style="text-align:center;font-weight:var(--fw-body);">${escapeHtml(item.category)}</td>
          <td class="ds-cell-wrap" style="text-align:left;font-weight:var(--fw-strong);">
            ${escapeHtml(item.title)}${escapeHtml(dupNote)}
            <div style="font-size:12px;font-weight:var(--fw-body);color:var(--admin-text-muted);">${escapeHtml(item.docType)} &middot; ${escapeHtml(safeFileIdShort(item.fileId))}</div>
          </td>
          <td class="ds-cell-wrap" style="text-align:left;font-size:12px;color:var(--admin-text-muted);">${originInfo}</td>
        </tr>
      `;
    }).join('');

    resultsEl.style.display = 'block';
    resultsEl.innerHTML = `
      <table class="datagrid-table ds-table-link-table" style="width:100%;table-layout:fixed;border-collapse:collapse;">
        <colgroup>
          <col style="width:6%;" />
          <col style="width:15%;" />
          <col style="width:14%;" />
          <col style="width:33%;" />
          <col style="width:32%;" />
        </colgroup>
        <thead>
          <tr>
            <th style="text-align:center;">SEL</th>
            <th style="text-align:center;">STATUS</th>
            <th style="text-align:center;">CATEGORY</th>
            <th style="text-align:left;">TITLE &amp; FILE ID</th>
            <th style="text-align:left;">SOURCE / OVERLAP</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    resultsEl.querySelectorAll('.ds-bulk-chk').forEach(chk => {
      chk.addEventListener('change', () => {
        const idx = Number(chk.getAttribute('data-idx'));
        if (lastAnalyzed[idx]) lastAnalyzed[idx].selected = chk.checked;
        updateSaveCount();
      });
    });
    updateSaveCount();
  };

  overlay.querySelector('#ds-bulk-analyze-btn').onclick = renderAnalysis;
  saveBtn.onclick = async () => {
    const picked = lastAnalyzed.filter(x => x.selected);
    if (!picked.length) return;
    saveBtn.disabled = true;
    saveBtn.textContent = 'SAVING...';
    try {
      let toAddCount = 0;
      await enqueueSave(async () => {
        const nowIso = new Date().toISOString();
        const existingIds = new Set(_cache.operational.map(x => x.fileId).filter(Boolean));
        const toAdd = [];
        for (const item of picked) {
          if (item.fileId && existingIds.has(item.fileId)) continue;
          const batchNote = item.batchesFound.length ? `Detected batches: ${item.batchesFound.join(', ')}. ` : '';
          const overlapNote = item.existingLocations.length ? `Also linked in: ${item.existingLocations.join(' | ')}. ` : '';
          toAdd.push({
            id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            institution: tenant,
            category: item.category,
            title: item.title,
            docType: item.docType,
            url: item.url,
            fileId: item.fileId,
            status: 'ACTIVE',
            source: 'Bulk Paste Analyzer',
            postedDate: nowIso.slice(0, 10),
            notes: `${batchNote}${overlapNote}Added via Bulk Paste Analyzer; ready for /auto-sync-all check.`.trim(),
            updatedAt: nowIso
          });
          if (item.fileId) existingIds.add(item.fileId);
        }
        toAddCount = toAdd.length;
        if (toAdd.length) {
          await saveOperationalRegistry(sb, [...toAdd, ..._cache.operational]);
        }
      });
      const overlapCheck = picked.filter(x => x.stateTag === 'EXISTING').length;
      showToast(
        toAddCount > 0
          ? `Added ${toAddCount} link(s) to Drive & Sheets registry${overlapCheck ? ` (${overlapCheck} already existed, skipped)` : ''}.`
          : `All ${picked.length} selected link(s) already exist in the registry.`,
        toAddCount > 0 ? 'success' : 'info'
      );
      close();
      onSaved?.();
    } catch (err) {
      saveBtn.disabled = false;
      updateSaveCount();
      showToast(`Failed to save links: ${err?.message || err}`, 'error');
    }
  };
}

function clearDriveSheetsCache() {
  _cache.loadedAt = 0;
  _cache.tenant = null;
}

function getCurrentTenant() {
  try {
    const t = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'CEC';
    return String(t || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  } catch (_) {
    return 'CEC';
  }
}

function isGlobalEditModeOn() {
  return Boolean(document.body && document.body.classList.contains('global-edit-mode-on'));
}

function isSafeHttpUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

function extractGoogleFileId(urlOrId) {
  const s = String(urlOrId || '').trim();
  if (!s) return '';
  const mSheet = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (mSheet) return mSheet[1];
  const mDoc = s.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
  if (mDoc) return mDoc[1];
  const mFolder = s.match(/\/folders\/([a-zA-Z0-9-_]+)/);
  if (mFolder) return mFolder[1];
  const mFile = s.match(/\/file\/d\/([a-zA-Z0-9-_]+)/);
  if (mFile) return mFile[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(s)) return s;
  return '';
}

function maskUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'Not configured';
  try {
    const u = new URL(s);
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length >= 3) {
      const token = parts[parts.length - 2];
      const masked = token.length > 10 ? `${token.slice(0, 6)}****${token.slice(-4)}` : '****';
      return `${u.origin}/${parts.slice(0, -2).join('/')}/${masked}/${parts[parts.length - 1]}`;
    }
    return `${u.origin}${u.pathname}`;
  } catch (_) {
    return 'Configured (custom URL)';
  }
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return escapeHtml(String(iso).slice(0, 10));
  return d
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace(/\bSept\b/, 'Sep');
}

function formatOrdinalSupHtml(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return escapeHtml(String(num || ''));
  const mod100 = n % 100;
  let suf = 'th';
  if (mod100 < 11 || mod100 > 13) {
    if (n % 10 === 1) suf = 'st';
    else if (n % 10 === 2) suf = 'nd';
    else if (n % 10 === 3) suf = 'rd';
  }
  return `${n}<sup style="${SUP_STYLE}">${suf}</sup>`;
}

function formatStepLabelHtml(raw, tenant) {
  const s = String(raw || '').trim();
  if (!s) return '—';
  if (/alumni/i.test(s)) return `<span style="color:var(--alumni-tag-color,var(--quad-d));font-weight:var(--fw-strong);">Alumni</span>`;
  if (tenant === 'TOP' && /^(?:level\s*)?0$/i.test(s)) return '0';
  if (tenant === 'CEC') {
    const m = s.match(/(\d+)\s*(?:st|nd|rd|th)?\s*(?:level|step)?/i);
    if (m) return formatOrdinalSupHtml(Number(m[1]));
  }
  return escapeHtml(s).replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_, d, suf) => `${d}<sup style="${SUP_STYLE}">${suf.toLowerCase()}</sup>`);
}

function getState() {
  if (!window._driveSheetsState) {
    let savedTab = 'batches';
    try {
      savedTab = localStorage.getItem('topscore_drive_sheets_tab') || 'batches';
    } catch (_) {}
    if (!['batches', 'operational', 'backup'].includes(savedTab)) savedTab = 'batches';
    window._driveSheetsState = {
      tab: savedTab,
      search: '',
      category: 'ALL',
      statusFilter: 'ALL'
    };
  }
  return window._driveSheetsState;
}

function setState(patch) {
  const st = getState();
  Object.assign(st, patch);
  if (patch.tab) {
    try { localStorage.setItem('topscore_drive_sheets_tab', patch.tab); } catch (_) {}
  }
}

function isContainerActive(container) {
  return Boolean(container && container.isConnected && container.dataset.currentSection === 'drive-sheets');
}

function getFooterBtnStyle(variant = 'solid') {
  if (variant === 'edit-active') {
    return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--quad-c);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;';
  }
  if (variant === 'accent') {
    return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--quad-d);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;';
  }
  return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--dark-chrome);color:#e5e7eb;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;';
}

function getRowActionBtnStyle(variant = 'primary') {
  if (variant === 'danger') {
    return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--grade-e);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;';
  }
  if (variant === 'success') {
    return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--grade-a);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;';
  }
  if (variant === 'sync') {
    return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--quad-c);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;';
  }
  if (variant === 'muted') {
    return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--dark-chrome);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;';
  }
  return 'height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--quad-d);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;';
}

function getModalCtaStyle(variant = 'cancel') {
  if (variant === 'confirm') {
    return 'height:30px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-a);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;';
  }
  return 'height:30px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-e);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;';
}

function renderStatusText(label, tone = 'neutral') {
  const colorMap = {
    active: 'var(--grade-a)',
    archived: 'var(--admin-text-muted)',
    warning: 'var(--grade-c)',
    danger: 'var(--grade-e)',
    violet: 'var(--quad-d)',
    neutral: 'var(--admin-text-muted)'
  };
  return `<span style="color:${colorMap[tone] || colorMap.neutral};font-size:12px;font-weight:var(--fw-strong);letter-spacing:0.02em;white-space:nowrap;">${escapeHtml(label)}</span>`;
}

function renderLinkCell(url, label = 'Open', missingLabel = '—') {
  const cleanUrl = String(url || '').trim();
  if (!isSafeHttpUrl(cleanUrl)) {
    return `<span style="font-size:12px;color:var(--admin-text-muted);font-weight:var(--fw-body);white-space:nowrap;">${escapeHtml(missingLabel)}</span>`;
  }
  return `
    <a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer"
       title="${escapeHtml(cleanUrl)}"
       class="ds-inline-link">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
      <span>${escapeHtml(label)}</span>
    </a>
  `;
}

function getInlineInputStyle(align = 'left') {
  return `width:100%;height:20px;line-height:20px;padding:0 4px;margin:0;border:none;border-radius:0;background:transparent;color:var(--admin-text-main);font-size:12px;font-weight:var(--fw-body);text-align:${align};outline:none;box-sizing:border-box;min-width:0;`;
}

async function fetchDriveSheetsData(sb, tenant, force = false) {
  const now = Date.now();
  if (!force && _cache.tenant === tenant && (now - _cache.loadedAt) < CACHE_TTL_MS) {
    return _cache;
  }

  const [batchesRes, batchLinks, settingsRes, secretMetaRes] = await Promise.all([
    sb
      .from('batches')
      .select('id, name, is_active, enrollment_date, program_id, current_level_id, programs!inner(id, name, institution_id, institutions!inner(id, code)), levels(id, name)')
      .eq('programs.institutions.code', tenant)
      .is('deleted_at', null),
    loadCampBatchSheetLinks(sb, force),
    sb
      .from('site_settings')
      .select('key, value, updated_at')
      .in('key', [OPERATIONAL_REGISTRY_KEY, 'sheets_webapp_url']),
    sb
      .from('site_settings')
      .select('key, updated_at')
      .eq('key', 'sheets_webapp_secret')
  ]);

  if (batchesRes.error) throw batchesRes.error;
  if (settingsRes.error) throw settingsRes.error;

  const settingsMap = new Map();
  for (const row of (settingsRes.data || [])) {
    settingsMap.set(row.key, row);
  }

  let operational = [];
  const rawOp = settingsMap.get(OPERATIONAL_REGISTRY_KEY)?.value;
  if (rawOp) {
    try {
      const parsed = typeof rawOp === 'string' ? JSON.parse(rawOp) : rawOp;
      operational = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      operational = [];
    }
  }

  const urlRow = settingsMap.get('sheets_webapp_url');
  const secretCheckFailed = Boolean(secretMetaRes?.error);
  const secretRow = secretCheckFailed ? null : ((secretMetaRes?.data || [])[0] || null);
  const sortedBatches = [...(batchesRes.data || [])].sort((a, b) => {
    const aAct = a.is_active ? 0 : 1;
    const bAct = b.is_active ? 0 : 1;
    if (aAct !== bAct) return aAct - bAct;
    const aNum = parseInt(String(a.name || '').match(/\d+/)?.[0] || '0', 10);
    const bNum = parseInt(String(b.name || '').match(/\d+/)?.[0] || '0', 10);
    if (aNum !== bNum) return bNum - aNum;
    return String(b.name || '').localeCompare(String(a.name || ''));
  });

  _cache.loadedAt = Date.now();
  _cache.tenant = tenant;
  _cache.batches = sortedBatches;
  _cache.batchLinks = batchLinks || {};
  _cache.operational = operational;
  _cache.bridgeMeta = {
    hasWebappUrl: Boolean(urlRow?.value && String(urlRow.value).trim()),
    maskedWebappUrl: maskUrl(urlRow?.value),
    webappUpdatedAt: urlRow?.updated_at || '',
    hasLegacySecret: Boolean(secretRow?.key),
    secretCheckFailed,
    legacySecretUpdatedAt: secretRow?.updated_at || ''
  };
  return _cache;
}

async function saveOperationalRegistry(sb, items) {
  const { error } = await sb
    .from('site_settings')
    .upsert(
      { key: OPERATIONAL_REGISTRY_KEY, value: JSON.stringify(items) },
      { onConflict: 'key' }
    );
  if (error) throw error;
  _cache.operational = items;
  return items;
}

async function fetchBatchStudentsForModal(sb, batchId) {
  const { data, error } = await sb
    .from('students')
    .select('id, name, nickname, nis, phone, is_active, program_status, current_level_id, batch_id, program_id, institution_id')
    .eq('batch_id', batchId)
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('name', { ascending: true });
  if (error) throw error;
  return data || [];
}

async function fetchClassesForBatchProgram(sb, programId) {
  if (!programId) return [];
  const { data, error } = await sb
    .from('classes')
    .select('id, name, code, program_id')
    .eq('program_id', programId)
    .is('deleted_at', null)
    .order('name', { ascending: true });
  if (error) throw error;
  return data || [];
}

function getFilteredBatches(batches, batchLinks, state) {
  const q = String(state.search || '').trim().toLowerCase();
  const statusF = String(state.statusFilter || 'ALL').toUpperCase();
  return batches.filter(b => {
    const entry = batchLinks[b.id] || {};
    const isAct = Boolean(b.is_active);
    if (statusF === 'ACTIVE' && !isAct) return false;
    if (statusF === 'ARCHIVED' && isAct) return false;
    if (!q) return true;
    const hay = [
      b.name,
      b.programs?.name,
      b.levels?.name,
      entry.url,
      entry.links?.attendance?.[1],
      entry.links?.attendance?.[2],
      entry.links?.attendance?.[3]
    ].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function getFilteredOperational(items, tenant, state) {
  const q = String(state.search || '').trim().toLowerCase();
  const cat = String(state.category || 'ALL').toUpperCase();
  const statusF = String(state.statusFilter || 'ALL').toUpperCase();
  return items
    .filter(item => {
      const inst = String(item.institution || 'CEC').toUpperCase();
      if (inst !== tenant && inst !== 'ALL') return false;
      const itemCat = String(item.category || 'OPERATIONS').toUpperCase();
      if (cat !== 'ALL' && itemCat !== cat) return false;
      const st = String(item.status || 'ACTIVE').toUpperCase();
      if (statusF !== 'ALL' && st !== statusF) return false;
      if (!q) return true;
      const hay = [item.title, item.category, item.docType, item.notes, item.url, item.fileId].join(' ').toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => {
      const aAct = String(a.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 0 : 1;
      const bAct = String(b.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 0 : 1;
      if (aAct !== bAct) return aAct - bAct;
      const da = String(a.postedDate || a.updatedAt || '');
      const db = String(b.postedDate || b.updatedAt || '');
      return db.localeCompare(da);
    });
}

function ensureDriveSheetsStyles() {
  if (document.getElementById('drive-sheets-modal-styles')) return;
  const style = document.createElement('style');
  style.id = 'drive-sheets-modal-styles';
  style.textContent = `
    .ds-matrix-host {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      min-height: 0;
      overflow: hidden;
    }
    .ds-matrix-host .table-wrap {
      max-height: 100% !important;
      min-height: 0 !important;
      width: 100%;
      overflow: auto;
      margin: 0 !important;
      border-radius: 10px;
    }
    .ds-table-link-table {
      table-layout: fixed;
    }
    .ds-table-link-table thead.datagrid-thead tr.datagrid-super-header-row th,
    .ds-table-link-table thead.datagrid-thead tr.datagrid-sub-header-row th {
      height: 30px !important;
      min-height: 30px !important;
      max-height: 30px !important;
      line-height: 30px !important;
      padding: 0 10px !important;
      font-size: 12px !important;
      background: var(--admin-header-bg) !important;
    }
    .ds-table-link-table thead.datagrid-thead tr.datagrid-super-header-row th {
      font-weight: var(--fw-title) !important;
      letter-spacing: 0.04em !important;
      border-bottom: 1px solid rgba(255, 255, 255, 0.16) !important;
    }
    .ds-table-link-table thead.datagrid-thead tr.datagrid-sub-header-row th {
      font-weight: var(--fw-body) !important;
      border-bottom: 2px solid rgba(255, 255, 255, 0.28) !important;
    }
    #admin-console .ds-table-link-table thead.datagrid-thead tr th.ds-hdr-identity { color: #cccccc !important; }
    #admin-console .ds-table-link-table thead.datagrid-thead tr th.ds-hdr-domain-d { color: var(--quad-d) !important; }
    #admin-console .ds-table-link-table thead.datagrid-thead tr th.ds-hdr-domain-c { color: var(--quad-c) !important; }
    #admin-console .ds-table-link-table thead th sup {
      text-transform: none !important;
      font-size: 0.75em !important;
      vertical-align: super !important;
      line-height: 0 !important;
    }
    #admin-console .ds-table-link-table tbody td button.ds-row-btn {
      color: #FFFFFF !important;
    }
    .ds-table-link-table tbody tr {
      height: var(--dyn-row-h, 40px);
      min-height: 40px;
      max-height: 200px;
    }
    .ds-table-link-table tbody td {
      padding: 0 10px;
      vertical-align: middle;
      font-size: 12px;
      font-weight: var(--fw-body);
      border-bottom: 1px solid var(--admin-border-subtle);
      border-right: 1px solid var(--split-divider-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: clip;
    }
    .ds-table-link-table .super-hdr-divider,
    body.admin-body.global-edit-mode-on .ds-table-link-table th.super-hdr-divider,
    body.admin-body.global-edit-mode-on .ds-table-link-table td.super-hdr-divider,
    body.admin-body[data-theme="light"].global-edit-mode-on .ds-table-link-table th.super-hdr-divider,
    body.admin-body[data-theme="light"].global-edit-mode-on .ds-table-link-table td.super-hdr-divider {
      border-right: 2px solid #525252 !important;
    }
    body.admin-body[data-theme="light"].global-edit-mode-on .ds-table-link-table th:last-child,
    body.admin-body[data-theme="light"].global-edit-mode-on .ds-table-link-table td:last-child {
      border-right-color: rgba(15, 23, 42, 0.55) !important;
    }
    body.admin-body[data-theme="light"].global-edit-mode-on .ds-table-link-table tbody tr:last-child td {
      border-bottom-color: rgba(15, 23, 42, 0.55) !important;
    }
    body.admin-body #drive-sheets-op-table tbody td.ds-cell-wrap,
    body.admin-body #drive-sheets-batch-table tbody td.ds-cell-wrap,
    body.admin-body #drive-sheets-backup-table tbody td.ds-cell-wrap,
    body.admin-body .ds-table-link-table tbody td.ds-cell-wrap {
      white-space: normal !important;
      overflow: hidden !important;
      text-overflow: clip !important;
      overflow-wrap: anywhere !important;
      word-break: break-word !important;
      line-height: 1.35 !important;
      padding: 6px 10px !important;
    }
    .ds-inline-link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      text-decoration: none;
      color: var(--quad-d);
      font-size: 12px;
      font-weight: var(--fw-strong);
      white-space: nowrap;
    }
    .ds-inline-link:hover {
      text-decoration: underline;
    }
    .ds-actions-row {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      flex-wrap: nowrap;
    }
    .ds-footer-control {
      height: 30px;
      padding: 0 10px;
      border-radius: 10px;
      border: none;
      background: var(--dark-chrome);
      color: #f8fafc;
      font-size: 12px;
      font-weight: var(--fw-strong);
      box-sizing: border-box;
      outline: none;
    }
    .ds-footer-input {
      height: 30px;
      padding: 0 10px;
      border-radius: 10px;
      border: none;
      background: var(--dark-chrome);
      color: #f8fafc;
      font-size: 12px;
      font-weight: var(--fw-body);
      box-sizing: border-box;
      outline: none;
    }
    .ds-footer-input::placeholder {
      color: #94a3b8;
    }
    .ds-modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 12000;
      background: rgba(15, 23, 42, 0.62);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .ds-modal-box {
      width: 100%;
      max-width: 600px;
      border-radius: 10px;
      overflow: hidden;
      background: var(--admin-surface-card);
      color: var(--admin-text-main);
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.35);
      display: flex;
      flex-direction: column;
      border: none;
    }
    .ds-modal-header {
      height: 40px;
      min-height: 40px;
      max-height: 40px;
      padding: 0 20px;
      background: var(--hdr-dark);
      color: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      font-size: 16px;
      font-weight: var(--fw-title);
      letter-spacing: 0.04em;
      text-transform: uppercase;
      box-sizing: border-box;
    }
    .ds-modal-header-title {
      text-align: left;
      flex: 1;
      min-width: 0;
      white-space: nowrap;
    }
    .ds-modal-body {
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 70vh;
      overflow-y: auto;
      background: var(--admin-surface-card);
    }
    .ds-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .ds-field label {
      font-size: 12px;
      font-weight: var(--fw-strong);
      color: var(--admin-text-muted);
    }
    .ds-field input,
    .ds-field select,
    .ds-field textarea {
      width: 100%;
      box-sizing: border-box;
      border-radius: 10px;
      border: none;
      background: var(--admin-surface-subtle);
      color: var(--admin-text-main);
      font-size: 12px;
      font-weight: var(--fw-body);
      padding: 0 10px;
      outline: none;
      box-shadow: inset 0 2px 4px rgba(15, 23, 42, 0.08);
    }
    .ds-field input,
    .ds-field select {
      height: 40px;
      min-height: 40px;
    }
    .ds-field textarea {
      min-height: 70px;
      padding: 10px;
      resize: vertical;
      font-family: inherit;
    }
    .ds-row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .ds-modal-footer {
      height: 50px;
      min-height: 50px;
      max-height: 50px;
      padding: 10px 20px;
      background: var(--admin-surface-subtle);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      box-sizing: border-box;
    }
  `;
  document.head.appendChild(style);
}

function openConfirmRemoveModal({ title, message, onConfirm }) {
  ensureDriveSheetsStyles();
  const prev = document.getElementById('ds-confirm-modal');
  if (prev) prev.remove();

  const overlay = document.createElement('div');
  overlay.id = 'ds-confirm-modal';
  overlay.className = 'ds-modal-overlay';
  overlay.innerHTML = `
    <div class="ds-modal-box" style="max-width:460px;" role="dialog" aria-modal="true" aria-label="Confirm Remove">
      <div class="ds-modal-header" style="background:var(--grade-e);">
        <span class="ds-modal-header-title">${escapeHtml(title)}</span>
        ${getSvgIcon('alert-triangle', 16)}
      </div>
      <div class="ds-modal-body" style="padding:20px;text-align:left;font-size:12px;font-weight:var(--fw-body);line-height:1.5;">
        ${escapeHtml(message)}
      </div>
      <div class="ds-modal-footer">
        <button type="button" id="ds-cm-cancel" style="${getModalCtaStyle('cancel')}">CANCEL</button>
        <button type="button" id="ds-cm-confirm" style="${getRowActionBtnStyle('danger')}padding:0 20px;">REMOVE</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#ds-cm-cancel').onclick = close;
  overlay.querySelector('#ds-cm-confirm').onclick = async () => {
    const btn = overlay.querySelector('#ds-cm-confirm');
    btn.disabled = true;
    btn.textContent = 'REMOVING...';
    try {
      await onConfirm();
      close();
    } catch (_) {
      btn.disabled = false;
      btn.textContent = 'REMOVE';
    }
  };
}

function openAddOperationalLinkModal({ tenant, sb, onSaved }) {
  ensureDriveSheetsStyles();
  const prev = document.getElementById('ds-op-modal');
  if (prev) prev.remove();

  const overlay = document.createElement('div');
  overlay.id = 'ds-op-modal';
  overlay.className = 'ds-modal-overlay';

  overlay.innerHTML = `
    <div class="ds-modal-box" role="dialog" aria-modal="true" aria-label="Add Drive Link">
      <div class="ds-modal-header">
        <span class="ds-modal-header-title">ADD ${escapeHtml(tenant)} DRIVE LINK</span>
        ${getSvgIcon('file-text', 16)}
      </div>
      <div class="ds-modal-body">
        <div class="ds-field">
          <label for="ds-op-title">Document Title</label>
          <input id="ds-op-title" type="text" placeholder="e.g. English Area Camp" />
        </div>
        <div class="ds-row-2">
          <div class="ds-field">
            <label for="ds-op-category">Category</label>
            <select id="ds-op-category">
              <option value="ATTENDANCE">ATTENDANCE</option>
              <option value="BACKUP">BACKUP</option>
              <option value="DOCS">DOCS</option>
              <option value="ENGLISH AREA">ENGLISH AREA</option>
              <option value="OPERATIONS" selected>OPERATIONS</option>
            </select>
          </div>
          <div class="ds-field">
            <label for="ds-op-type">Type</label>
            <select id="ds-op-type">
              <option value="DOC">DOC</option>
              <option value="FOLDER">FOLDER</option>
              <option value="LINK">LINK</option>
              <option value="SHEET" selected>SHEET</option>
            </select>
          </div>
        </div>
        <div class="ds-field">
          <label for="ds-op-url">Google Drive / Sheets / Docs URL</label>
          <input id="ds-op-url" type="url" placeholder="https://docs.google.com/..." />
        </div>
        <div class="ds-row-2">
          <div class="ds-field">
            <label for="ds-op-status">Status</label>
            <select id="ds-op-status">
              <option value="ACTIVE" selected>ACTIVE</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </div>
          <div class="ds-field">
            <label for="ds-op-date">Source Date</label>
            <input id="ds-op-date" type="date" />
          </div>
        </div>
        <div class="ds-field">
          <label for="ds-op-notes">Notes</label>
          <textarea id="ds-op-notes" placeholder="Context, owner, or batch notes..."></textarea>
        </div>
      </div>
      <div class="ds-modal-footer">
        <button type="button" id="ds-op-cancel" style="${getModalCtaStyle('cancel')}">CANCEL</button>
        <button type="button" id="ds-op-save" style="${getModalCtaStyle('confirm')}">ADD LINK</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#ds-op-cancel').onclick = close;
  overlay.querySelector('#ds-op-title')?.focus();

  overlay.querySelector('#ds-op-save').onclick = async (e) => {
    const btn = e.currentTarget;
    const title = overlay.querySelector('#ds-op-title').value.trim();
    const url = overlay.querySelector('#ds-op-url').value.trim();
    const category = overlay.querySelector('#ds-op-category').value;
    const docType = overlay.querySelector('#ds-op-type').value;
    const status = overlay.querySelector('#ds-op-status').value;
    const postedDate = overlay.querySelector('#ds-op-date').value.trim();
    const notes = overlay.querySelector('#ds-op-notes').value.trim();

    if (!title) {
      showToast('Document title is required.', 'warning');
      return;
    }
    if (!isSafeHttpUrl(url)) {
      showToast('Enter a valid https:// or http:// URL.', 'warning');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'SAVING...';
    try {
      await enqueueSave(async () => {
        const nowIso = new Date().toISOString();
        const record = {
          id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          institution: tenant,
          category,
          title,
          docType,
          url,
          fileId: extractGoogleFileId(url),
          status,
          source: 'Manual',
          postedDate: postedDate || nowIso.slice(0, 10),
          notes,
          updatedAt: nowIso
        };
        const next = [record, ..._cache.operational];
        await saveOperationalRegistry(sb, next);
      });
      showToast('Added link to registry.', 'success');
      close();
      onSaved?.();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'ADD LINK';
      showToast(`Failed to save link: ${err?.message || err}`, 'error');
    }
  };
}

function buildBatchTableHtml(rows, batchLinks, tenant, isEditMode) {
  if (!rows.length) {
    return `<div style="padding:40px 20px;text-align:center;color:var(--admin-text-muted);font-size:12px;font-weight:var(--fw-strong);">No batches match the current filter.</div>`;
  }
  const bodyRows = rows.map(b => {
    const entry = batchLinks[b.id] || {};
    const att = entry.links?.attendance || {};
    const statusHtml = b.is_active
      ? renderStatusText('ACTIVE', 'active')
      : renderStatusText('ARCHIVED', 'archived');
    const progName = b.programs?.name || '—';
    const stepHtml = formatStepLabelHtml(b.levels?.name, tenant);
    const safeUpdated = formatShortDate(entry.updatedAt);

    const gradesCell = isEditMode
      ? `<input type="url" class="ds-batch-url-input" data-batch-id="${escapeHtml(b.id)}" data-slot="grades" data-prev="${escapeHtml(entry.url || '')}" title="${escapeHtml(entry.url || '')}" value="${escapeHtml(entry.url || '')}" placeholder="Grades URL..." style="${getInlineInputStyle('left')}" />`
      : renderLinkCell(entry.url, 'Grades', 'Not linked');

    const attCell = (stepNum) => isEditMode
      ? `<input type="url" class="ds-batch-url-input" data-batch-id="${escapeHtml(b.id)}" data-slot="att${stepNum}" data-prev="${escapeHtml(att[stepNum] || '')}" title="${escapeHtml(att[stepNum] || '')}" value="${escapeHtml(att[stepNum] || '')}" placeholder="Step ${stepNum} URL..." style="${getInlineInputStyle('left')}" />`
      : renderLinkCell(att[stepNum], `Step ${stepNum}`, '—');

    return `
      <tr>
        <td style="text-align:center;font-weight:var(--fw-strong);">${escapeHtml(b.name)}</td>
        <td class="ds-cell-wrap" style="text-align:left;font-weight:var(--fw-strong);">${escapeHtml(progName)}</td>
        <td style="text-align:center;font-weight:var(--fw-body);">${stepHtml}</td>
        <td class="super-hdr-divider" style="text-align:center;">${statusHtml}</td>
        <td style="text-align:center;">${gradesCell}</td>
        <td style="text-align:center;">${attCell(1)}</td>
        <td style="text-align:center;">${attCell(2)}</td>
        <td class="super-hdr-divider" style="text-align:center;">${attCell(3)}</td>
        <td style="text-align:center;color:var(--admin-text-muted);">${safeUpdated}</td>
        <td style="text-align:center;">
          <div class="ds-actions-row">
            <button type="button" class="btn ds-row-btn ds-btn-sync-batch" data-batch-id="${escapeHtml(b.id)}" style="${getRowActionBtnStyle('sync')}" title="Open Grades Pull / Push Bridge">Grades</button>
            <button type="button" class="btn ds-row-btn ds-btn-sync-att" data-batch-id="${escapeHtml(b.id)}" style="${getRowActionBtnStyle('primary')}" title="Pull &amp; Sync Attendance from Google Sheets">Att.</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="ds-matrix-host">
      <div class="table-wrap">
        <table class="datagrid-table ds-table-link-table" id="drive-sheets-batch-table" data-dynamic-row-matrix="1">
          <colgroup>
            <col style="width:7%;" />
            <col style="width:9%;" />
            <col style="width:6%;" />
            <col style="width:8%;" />
            <col style="width:12%;" />
            <col style="width:10%;" />
            <col style="width:10%;" />
            <col style="width:10%;" />
            <col style="width:12%;" />
            <col style="width:16%;" />
          </colgroup>
          <thead class="datagrid-thead has-super-headers">
            <tr class="datagrid-super-header-row">
              <th colspan="4" class="super-hdr ds-hdr-identity super-hdr-divider">BATCH IDENTITY</th>
              <th colspan="4" class="super-hdr ds-hdr-domain-d super-hdr-divider">GOOGLE SHEETS REGISTRY</th>
              <th colspan="2" class="super-hdr ds-hdr-domain-c">MANAGEMENT</th>
            </tr>
            <tr class="datagrid-sub-header-row">
              <th class="ds-hdr-identity">BATCH</th>
              <th class="ds-hdr-identity">PROGRAM</th>
              <th class="ds-hdr-identity">${tenant === 'CEC' ? 'STEP' : 'LEVEL'}</th>
              <th class="ds-hdr-identity super-hdr-divider">STATUS</th>
              <th class="ds-hdr-domain-d">GRADES</th>
              <th class="ds-hdr-domain-d">ATT. ${formatOrdinalSupHtml(1)}</th>
              <th class="ds-hdr-domain-d">ATT. ${formatOrdinalSupHtml(2)}</th>
              <th class="ds-hdr-domain-d super-hdr-divider">ATT. ${formatOrdinalSupHtml(3)}</th>
              <th class="ds-hdr-domain-c">UPDATED</th>
              <th class="ds-hdr-domain-c">SYNC</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function buildOperationalTableHtml(rows, isEditMode) {
  if (!rows.length) {
    return `<div style="padding:40px 20px;text-align:center;color:var(--admin-text-muted);font-size:12px;font-weight:var(--fw-strong);">No operational sheets or documents registered for this institution yet. Click <strong>+ ADD LINK</strong> below to register one.</div>`;
  }
  const catOptions = ['ATTENDANCE', 'BACKUP', 'DOCS', 'ENGLISH AREA', 'OPERATIONS'];
  const typeOptions = ['DOC', 'FOLDER', 'LINK', 'SHEET'];

  const bodyRows = rows.map(item => {
    const isAct = String(item.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
    const docType = String(item.docType || 'SHEET').toUpperCase();
    const category = String(item.category || 'OPERATIONS').toUpperCase();
    const catTone = category === 'ENGLISH AREA' ? 'violet' : (category === 'ATTENDANCE' ? 'warning' : 'neutral');
    const linkLabel = docType === 'DOC' ? 'Open Doc' : docType === 'FOLDER' ? 'Open Folder' : docType === 'LINK' ? 'Open Link' : 'Open Sheet';
    const dateVal = String(item.postedDate || item.updatedAt || '').slice(0, 10);

    if (isEditMode) {
      return `
        <tr>
          <td style="text-align:center;">
            <select class="ds-op-field-input" data-op-id="${escapeHtml(item.id)}" data-field="category" data-prev="${escapeHtml(category)}" style="${getInlineInputStyle('center')}">
              ${catOptions.map(c => `<option value="${c}" ${category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </td>
          <td style="text-align:center;">
            <select class="ds-op-field-input" data-op-id="${escapeHtml(item.id)}" data-field="docType" data-prev="${escapeHtml(docType)}" style="${getInlineInputStyle('center')}">
              ${typeOptions.map(t => `<option value="${t}" ${docType === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </td>
          <td class="super-hdr-divider" style="text-align:left;">
            <input type="text" class="ds-op-field-input" data-op-id="${escapeHtml(item.id)}" data-field="title" data-prev="${escapeHtml(item.title || '')}" title="${escapeHtml(item.title || '')}" value="${escapeHtml(item.title || '')}" style="${getInlineInputStyle('left')}" />
          </td>
          <td style="text-align:center;">
            <input type="url" class="ds-op-field-input" data-op-id="${escapeHtml(item.id)}" data-field="url" data-prev="${escapeHtml(item.url || '')}" title="${escapeHtml(item.url || '')}" value="${escapeHtml(item.url || '')}" style="${getInlineInputStyle('left')}" />
          </td>
          <td style="text-align:left;">
            <input type="text" class="ds-op-field-input" data-op-id="${escapeHtml(item.id)}" data-field="notes" data-prev="${escapeHtml(item.notes || '')}" title="${escapeHtml(item.notes || '')}" value="${escapeHtml(item.notes || '')}" style="${getInlineInputStyle('left')}" />
          </td>
          <td style="text-align:center;">
            <input type="date" class="ds-op-field-input" data-op-id="${escapeHtml(item.id)}" data-field="postedDate" data-prev="${escapeHtml(dateVal)}" value="${escapeHtml(dateVal)}" style="${getInlineInputStyle('center')}" />
          </td>
          <td class="super-hdr-divider" style="text-align:center;">
            <select class="ds-op-field-input" data-op-id="${escapeHtml(item.id)}" data-field="status" data-prev="${isAct ? 'ACTIVE' : 'ARCHIVED'}" style="${getInlineInputStyle('center')}">
              <option value="ACTIVE" ${isAct ? 'selected' : ''}>ACTIVE</option>
              <option value="ARCHIVED" ${!isAct ? 'selected' : ''}>ARCHIVED</option>
            </select>
          </td>
          <td style="text-align:center;">
            <div class="ds-actions-row">
              <button type="button" class="btn ds-row-btn ds-btn-toggle-op" data-op-id="${escapeHtml(item.id)}" style="${getRowActionBtnStyle(isAct ? 'muted' : 'success')}">${isAct ? 'Archive' : 'Restore'}</button>
              <button type="button" class="btn ds-row-btn ds-btn-del-op" data-op-id="${escapeHtml(item.id)}" style="${getRowActionBtnStyle('danger')}" title="Remove from registry">Delete</button>
            </div>
          </td>
        </tr>
      `;
    }

    return `
      <tr>
        <td style="text-align:center;">${renderStatusText(category, catTone)}</td>
        <td style="text-align:center;font-weight:var(--fw-strong);">${escapeHtml(docType)}</td>
        <td class="ds-cell-wrap super-hdr-divider" style="text-align:left;font-weight:var(--fw-strong);">${escapeHtml(item.title || 'Untitled')}</td>
        <td style="text-align:center;">${renderLinkCell(item.url, linkLabel, 'No URL')}</td>
        <td class="ds-cell-wrap" title="${escapeHtml(item.notes || '')}" style="text-align:left;color:var(--admin-text-muted);">${escapeHtml(item.notes || '—')}</td>
        <td style="text-align:center;">${formatShortDate(item.postedDate || item.updatedAt)}</td>
        <td style="text-align:center;">${isAct ? renderStatusText('ACTIVE', 'active') : renderStatusText('ARCHIVED', 'archived')}</td>
      </tr>
    `;
  }).join('');

  const colgroupHtml = isEditMode
    ? `
      <colgroup>
        <col style="width:11%;" />
        <col style="width:7%;" />
        <col style="width:17%;" />
        <col style="width:14%;" />
        <col style="width:19%;" />
        <col style="width:10%;" />
        <col style="width:8%;" />
        <col style="width:14%;" />
      </colgroup>
    `
    : `
      <colgroup>
        <col style="width:12%;" />
        <col style="width:7%;" />
        <col style="width:24%;" />
        <col style="width:11%;" />
        <col style="width:28%;" />
        <col style="width:10%;" />
        <col style="width:8%;" />
      </colgroup>
    `;

  const superHeadHtml = isEditMode
    ? `
      <th colspan="3" class="super-hdr ds-hdr-identity super-hdr-divider">DOCUMENT IDENTITY</th>
      <th colspan="4" class="super-hdr ds-hdr-domain-d super-hdr-divider">DRIVE ACCESS &amp; CONTEXT</th>
      <th class="super-hdr ds-hdr-domain-c">ACTIONS</th>
    `
    : `
      <th colspan="3" class="super-hdr ds-hdr-identity super-hdr-divider">DOCUMENT IDENTITY</th>
      <th colspan="4" class="super-hdr ds-hdr-domain-d">DRIVE ACCESS &amp; CONTEXT</th>
    `;

  const subHeadHtml = isEditMode
    ? `
      <th class="ds-hdr-identity">CATEGORY</th>
      <th class="ds-hdr-identity">TYPE</th>
      <th class="ds-hdr-identity super-hdr-divider">TITLE</th>
      <th class="ds-hdr-domain-d">LINK</th>
      <th class="ds-hdr-domain-d">NOTES</th>
      <th class="ds-hdr-domain-d">DATE</th>
      <th class="ds-hdr-domain-d super-hdr-divider">STATUS</th>
      <th class="ds-hdr-domain-c">MANAGE</th>
    `
    : `
      <th class="ds-hdr-identity">CATEGORY</th>
      <th class="ds-hdr-identity">TYPE</th>
      <th class="ds-hdr-identity super-hdr-divider">TITLE</th>
      <th class="ds-hdr-domain-d">LINK</th>
      <th class="ds-hdr-domain-d">NOTES</th>
      <th class="ds-hdr-domain-d">DATE</th>
      <th class="ds-hdr-domain-d">STATUS</th>
    `;

  return `
    <div class="ds-matrix-host">
      <div class="table-wrap">
        <table class="datagrid-table ds-table-link-table" id="drive-sheets-op-table" data-dynamic-row-matrix="1">
          ${colgroupHtml}
          <thead class="datagrid-thead has-super-headers">
            <tr class="datagrid-super-header-row">${superHeadHtml}</tr>
            <tr class="datagrid-sub-header-row">${subHeadHtml}</tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function buildBackupTableHtml(bridgeMeta, tenant, batchCount, opCount) {
  const rows = [
    {
      group: 'SYNC BRIDGE',
      component: 'Supabase Edge Function (sync-sheets)',
      status: renderStatusText('READY', 'active'),
      detail: 'Server-side proxy with multi-backup Drive support (Zero client secret exposure).',
      updated: '—'
    },
    {
      group: 'SYNC BRIDGE',
      component: 'Legacy site_settings.sheets_webapp_url',
      status: bridgeMeta.hasWebappUrl ? renderStatusText('PRESENT', 'warning') : renderStatusText('CLEAN', 'active'),
      detail: bridgeMeta.hasWebappUrl ? bridgeMeta.maskedWebappUrl : 'Not stored in site_settings.',
      updated: formatShortDate(bridgeMeta.webappUpdatedAt)
    },
    {
      group: 'SECURITY',
      component: 'Legacy site_settings.sheets_webapp_secret',
      status: bridgeMeta.secretCheckFailed
        ? renderStatusText('UNKNOWN', 'warning')
        : bridgeMeta.hasLegacySecret
          ? renderStatusText('REVIEW', 'danger')
          : renderStatusText('CLEAN', 'active'),
      detail: bridgeMeta.secretCheckFailed
        ? 'Could not verify secret metadata in site_settings. Check RLS or network.'
        : bridgeMeta.hasLegacySecret
          ? 'Secret key exists in site_settings (value hidden). Verify Edge Function env only.'
          : 'Not stored in site_settings. Secrets managed strictly via Deno.env.',
      updated: formatShortDate(bridgeMeta.legacySecretUpdatedAt)
    },
    {
      group: 'DRIVE LAYOUT',
      component: `${DRIVE_ROOT_FOLDER_NAME} / ${tenant}`,
      status: renderStatusText('ACTIVE', 'violet'),
      detail: `${batchCount} ${tenant} batch(es) tracked, ${opCount} operational/doc link(s) registered.`,
      updated: 'Live'
    },
    {
      group: 'LOCAL SNAPSHOT',
      component: 'Clean Migration Bundle (repo)',
      status: renderStatusText('MANUAL CLI', 'neutral'),
      detail: 'Path: supabase/clean_migration_bundle/ (18 tables incl. SAA, sessions, attendance, SFE, tutors & best attempts).',
      updated: '30 Dec 2026'
    },
    {
      group: 'LOCAL SNAPSHOT',
      component: 'Sheets Export Snapshot (repo)',
      status: renderStatusText('STALE CHECK', 'warning'),
      detail: 'Folder: supabase/sheets_export_snapshot/ (alumni & Drive photo cache last exported 30 Nov 2026).',
      updated: '27 Dec 2026'
    }
  ];

  const bodyRows = rows.map(r => `
    <tr>
      <td style="text-align:center;font-weight:var(--fw-strong);">${escapeHtml(r.group)}</td>
      <td class="ds-cell-wrap super-hdr-divider" style="text-align:left;font-weight:var(--fw-strong);">${escapeHtml(r.component)}</td>
      <td style="text-align:center;">${r.status}</td>
      <td class="ds-cell-wrap super-hdr-divider" style="text-align:left;color:var(--admin-text-muted);">${escapeHtml(r.detail)}</td>
      <td style="text-align:center;">${escapeHtml(r.updated)}</td>
    </tr>
  `).join('');

  return `
    <div class="ds-matrix-host">
      <div class="table-wrap">
        <table class="datagrid-table ds-table-link-table" id="drive-sheets-backup-table" data-dynamic-row-matrix="1">
          <colgroup>
            <col style="width:14%;" />
            <col style="width:26%;" />
            <col style="width:12%;" />
            <col style="width:36%;" />
            <col style="width:12%;" />
          </colgroup>
          <thead class="datagrid-thead has-super-headers">
            <tr class="datagrid-super-header-row">
              <th colspan="2" class="super-hdr ds-hdr-identity super-hdr-divider">BACKUP &amp; BRIDGE COMPONENT</th>
              <th colspan="2" class="super-hdr ds-hdr-domain-d super-hdr-divider">HEALTH &amp; SECURITY STATUS</th>
              <th class="super-hdr ds-hdr-identity">UPDATED</th>
            </tr>
            <tr class="datagrid-sub-header-row">
              <th class="ds-hdr-identity">GROUP</th>
              <th class="ds-hdr-identity super-hdr-divider">COMPONENT</th>
              <th class="ds-hdr-domain-d">STATUS</th>
              <th class="ds-hdr-domain-d super-hdr-divider">DETAILS</th>
              <th class="ds-hdr-identity">LAST CHECK</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function disconnectDynamicObservers(container) {
  if (!container) return;
  container.querySelectorAll('table[data-dynamic-row-matrix]').forEach(tbl => {
    if (tbl._dynRowObs) {
      try { tbl._dynRowObs.disconnect(); } catch (_) {}
      tbl._dynRowObs = null;
    }
  });
}

function attachDynamicRows(container, tableId) {
  const host = container.querySelector('.ds-matrix-host') || container;
  const tableEl = container.querySelector(`#${tableId}`);
  if (tableEl && typeof window.bindDynamicRowMatrix === 'function') {
    window.bindDynamicRowMatrix(host, tableEl, { minRowH: 40, maxRowH: 200 });
  }
}

export async function renderDriveSheets(container, opts = {}) {
  if (!container) return;
  ensureDriveSheetsStyles();

  const sb = await getSupabase();
  if (!sb) {
    container.innerHTML = `<div style="padding:40px 20px;text-align:center;color:var(--grade-e);font-weight:var(--fw-strong);">Supabase client is not initialized.</div>`;
    return;
  }

  const tenant = getCurrentTenant();
  const state = getState();

  const paint = async (forceReload = false) => {
    if (!isContainerActive(container)) return;
    let data;
    try {
      data = await fetchDriveSheetsData(sb, tenant, forceReload);
    } catch (err) {
      if (!isContainerActive(container)) return;
      container.innerHTML = `<div style="padding:40px 20px;text-align:center;color:var(--grade-e);font-weight:var(--fw-strong);">Failed to load Drive &amp; Sheets registry: ${escapeHtml(err?.message || err)}</div>`;
      return;
    }
    if (!isContainerActive(container)) return;

    const editMode = isGlobalEditModeOn();
    const tenantOpAll = data.operational.filter(x => {
      const inst = String(x.institution || 'CEC').toUpperCase();
      return inst === tenant || inst === 'ALL';
    });
    const missingAttCount = data.batches.filter(b => b.is_active).reduce((acc, b) => {
      const entry = data.batchLinks[b.id] || {};
      const att = entry.links?.attendance || {};
      const lvlNum = parseInt(String(b.levels?.name || '').match(/\d+/)?.[0] || '0', 10);
      if (lvlNum >= 1 && !att[lvlNum]) return acc + 1;
      if (!entry.url) return acc + 1;
      return acc;
    }, 0);

    if (window.setTopbarTabs) {
      window.setTopbarTabs([
        { id: 'batches', icon: getSvgIcon('layers', 14), label: 'Batch Sheets', val: data.batches.length },
        { id: 'operational', icon: getSvgIcon('file-text', 14), label: 'Operational & Docs', val: tenantOpAll.length },
        { id: 'backup', icon: getSvgIcon('shield', 14), label: 'Backup & GAS', val: data.bridgeMeta.secretCheckFailed ? '?' : (data.bridgeMeta.hasLegacySecret ? '!' : 'OK') }
      ], state.tab, 'window._switchDriveSheetsTab');
    }

    const editBtnHtml = `<button type="button" id="ds-toggle-edit-btn" style="${getFooterBtnStyle(editMode ? 'edit-active' : 'solid')}">${editMode ? `${getSvgIcon('check', 14)} Done Editing` : `${getSvgIcon('edit', 14)} Edit Mode`}</button>`;

    if (state.tab === 'batches') {
      const filtered = getFilteredBatches(data.batches, data.batchLinks, state);
      disconnectDynamicObservers(container);
      container.innerHTML = buildBatchTableHtml(filtered, data.batchLinks, tenant, editMode);
      attachDynamicRows(container, 'drive-sheets-batch-table');

      container.querySelectorAll('.ds-batch-url-input').forEach(inp => {
        inp.addEventListener('change', async () => {
          const bId = inp.getAttribute('data-batch-id');
          const slot = inp.getAttribute('data-slot');
          const prevVal = inp.dataset.prev || '';
          const batch = _cache.batches.find(x => x.id === bId);
          if (!batch) return;
          const nextVal = inp.value.trim();
          if (nextVal && !isSafeHttpUrl(nextVal)) {
            inp.value = prevVal;
            showToast('URL must start with https:// or http://', 'warning');
            return;
          }
          try {
            await enqueueSave(async () => {
              const existing = _cache.batchLinks[bId] || {};
              const nextGrades = slot === 'grades' ? nextVal : (existing.url || '');
              const nextAtt = {
                1: slot === 'att1' ? nextVal : (existing.links?.attendance?.[1] || ''),
                2: slot === 'att2' ? nextVal : (existing.links?.attendance?.[2] || ''),
                3: slot === 'att3' ? nextVal : (existing.links?.attendance?.[3] || '')
              };
              const saved = await saveCampBatchSheetLink(sb, batch.id, batch.name, nextGrades, { attendance: nextAtt });
              _cache.batchLinks = { ..._cache.batchLinks, [batch.id]: saved };
            });
            inp.dataset.prev = nextVal;
            inp.title = nextVal;
            showToast(`Saved sheet link for Batch ${batch.name}.`, 'success');
            if (isContainerActive(container)) paint(false);
          } catch (err) {
            inp.value = prevVal;
            showToast(`Failed to save link: ${err?.message || err}`, 'error');
          }
        });
      });

      container.querySelectorAll('.ds-btn-sync-batch').forEach(btn => {
        btn.onclick = async () => {
          const bId = btn.getAttribute('data-batch-id');
          const batch = data.batches.find(x => x.id === bId);
          if (!batch) return;
          btn.disabled = true;
          const prevLabel = btn.textContent;
          btn.textContent = '...';
          try {
            const students = await fetchBatchStudentsForModal(sb, bId);
            await openCampSheetTranslatorModal({
              students,
              batchId: batch.id,
              batchName: batch.name,
              institutionId: batch.programs?.institutions?.id || batch.programs?.institution_id,
              programId: batch.program_id,
              programName: batch.programs?.name || '',
              levelId: batch.current_level_id,
              sb,
              syncToSheets,
              clearAdminCache: () => {
                clearDriveSheetsCache();
                if (typeof window.clearAdminCache === 'function') window.clearAdminCache();
              },
              showToast,
              onSaved: () => paint(true)
            });
          } catch (err) {
            showToast(`Could not open sync bridge: ${err?.message || err}`, 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = prevLabel;
          }
        };
      });

      container.querySelectorAll('.ds-btn-sync-att').forEach(btn => {
        btn.onclick = async () => {
          const bId = btn.getAttribute('data-batch-id');
          const batch = data.batches.find(x => x.id === bId);
          if (!batch) return;
          btn.disabled = true;
          const prevLabel = btn.textContent;
          btn.textContent = '...';
          try {
            const lvlNum = parseInt(String(batch.levels?.name || '').match(/\d+/)?.[0] || '0', 10);
            const entry = _cache.batchLinks[bId] || {};
            const defaultSheetUrl = entry.links?.attendance?.[lvlNum] || entry.links?.attendance?.[1] || entry.links?.attendance?.[2] || entry.links?.attendance?.[3] || '';
            const [students, classesForBatch] = await Promise.all([
              fetchBatchStudentsForModal(sb, bId),
              fetchClassesForBatchProgram(sb, batch.program_id)
            ]);
            await openAttendanceSheetsSyncModal(
              container,
              {
                batchId: batch.id,
                batchName: batch.name,
                programId: batch.program_id,
                levelNumber: lvlNum
              },
              classesForBatch,
              students,
              {
                defaultSheetUrl,
                onSynced: () => { if (isContainerActive(container)) paint(false); }
              }
            );
          } catch (err) {
            showToast(`Could not open attendance sync: ${err?.message || err}`, 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = prevLabel;
          }
        };
      });

      if (window.setBottomInfobar && isContainerActive(container)) {
        const leftHtml = `
          <div style="display:flex;align-items:center;gap:10px;">
            <select id="ds-status-filter" class="ds-footer-control">
              <option value="ALL" ${state.statusFilter === 'ALL' ? 'selected' : ''}>ALL STATUS</option>
              <option value="ACTIVE" ${state.statusFilter === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
              <option value="ARCHIVED" ${state.statusFilter === 'ARCHIVED' ? 'selected' : ''}>ARCHIVED</option>
            </select>
            <input type="text" id="ds-search-input" class="ds-footer-input" value="${escapeHtml(state.search)}" placeholder="Search batch / sheet..." style="width:180px;" />
          </div>
        `;
        const centerHtml = `
          <div style="display:flex;align-items:center;gap:10px;font-size:12px;font-weight:var(--fw-strong);color:#f8fafc;">
            <span>TENANT: <strong>${escapeHtml(tenant)}</strong></span>
            <span>BATCHES: <strong>${filtered.length}</strong></span>
            <span>MISSING LINKS: <strong style="color:${missingAttCount > 0 ? 'var(--grade-c)' : 'var(--grade-a)'};">${missingAttCount}</strong></span>
          </div>
        `;
        const rightHtml = `
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" id="ds-bulk-add-btn" style="${getFooterBtnStyle('accent')}">+ ADD LINKS</button>
            <button type="button" id="ds-refresh-btn" style="${getFooterBtnStyle('solid')}">REFRESH</button>
            ${editBtnHtml}
          </div>
        `;
        bindFooter(leftHtml, rightHtml, centerHtml, () => paint(true), () => paint(false), () => paint(false));
        document.getElementById('ds-bulk-add-btn')?.addEventListener('click', () => {
          openBulkLinkAnalyzerModal({ tenant, sb, onSaved: () => paint(false) });
        });
      }
      return;
    }

    if (state.tab === 'operational') {
      const filtered = getFilteredOperational(data.operational, tenant, state);
      disconnectDynamicObservers(container);
      container.innerHTML = buildOperationalTableHtml(filtered, editMode);
      attachDynamicRows(container, 'drive-sheets-op-table');

      container.querySelectorAll('.ds-op-field-input').forEach(el => {
        el.addEventListener('change', async () => {
          const id = el.getAttribute('data-op-id');
          const field = el.getAttribute('data-field');
          const prevVal = el.dataset.prev ?? '';
          if (!field) return;
          const val = String(el.value || '').trim();
          if (field === 'url' && !isSafeHttpUrl(val)) {
            el.value = prevVal;
            showToast('Enter a valid https:// or http:// URL.', 'warning');
            return;
          }
          if (field === 'title' && !val) {
            el.value = prevVal;
            showToast('Document title is required.', 'warning');
            return;
          }
          try {
            let updatedTitle = '';
            await enqueueSave(async () => {
              const item = _cache.operational.find(x => x.id === id);
              if (!item) return;
              const updatedItem = {
                ...item,
                [field]: val,
                ...(field === 'url' ? { fileId: extractGoogleFileId(val) } : {}),
                updatedAt: new Date().toISOString()
              };
              updatedTitle = updatedItem.title;
              const next = _cache.operational.map(x => x.id === id ? updatedItem : x);
              await saveOperationalRegistry(sb, next);
            });
            el.dataset.prev = val;
            if (el.tagName === 'INPUT') el.title = val;
            if (updatedTitle) showToast(`Updated "${updatedTitle}".`, 'success');
            if (isContainerActive(container)) paint(false);
          } catch (err) {
            el.value = prevVal;
            showToast(`Update failed: ${err?.message || err}`, 'error');
          }
        });
      });

      container.querySelectorAll('.ds-btn-toggle-op').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute('data-op-id');
          try {
            let toastMsg = '';
            await enqueueSave(async () => {
              const item = _cache.operational.find(x => x.id === id);
              if (!item) return;
              const nextStatus = String(item.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
              const next = _cache.operational.map(x => x.id === id ? { ...x, status: nextStatus, updatedAt: new Date().toISOString() } : x);
              await saveOperationalRegistry(sb, next);
              toastMsg = `Marked "${item.title}" as ${nextStatus}.`;
            });
            if (toastMsg) showToast(toastMsg, 'success');
            if (isContainerActive(container)) paint(false);
          } catch (err) {
            showToast(`Update failed: ${err?.message || err}`, 'error');
          }
        };
      });

      container.querySelectorAll('.ds-btn-del-op').forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-op-id');
          const item = _cache.operational.find(x => x.id === id);
          if (!item) return;
          openConfirmRemoveModal({
            title: 'REMOVE DRIVE LINK',
            message: `Remove "${item.title}" from the Drive & Sheets registry? The Google Drive file itself will NOT be deleted.`,
            onConfirm: async () => {
              await enqueueSave(async () => {
                const next = _cache.operational.filter(x => x.id !== id);
                await saveOperationalRegistry(sb, next);
              });
              showToast('Removed link from registry.', 'success');
              if (isContainerActive(container)) paint(false);
            }
          });
        };
      });

      if (window.setBottomInfobar && isContainerActive(container)) {
        const activeCount = tenantOpAll.filter(x => String(x.status || 'ACTIVE').toUpperCase() === 'ACTIVE').length;
        const leftHtml = `
          <div style="display:flex;align-items:center;gap:10px;">
            <select id="ds-category-filter" class="ds-footer-control">
              <option value="ALL" ${state.category === 'ALL' ? 'selected' : ''}>ALL CATEGORIES</option>
              <option value="ATTENDANCE" ${state.category === 'ATTENDANCE' ? 'selected' : ''}>ATTENDANCE</option>
              <option value="BACKUP" ${state.category === 'BACKUP' ? 'selected' : ''}>BACKUP</option>
              <option value="DOCS" ${state.category === 'DOCS' ? 'selected' : ''}>DOCS</option>
              <option value="ENGLISH AREA" ${state.category === 'ENGLISH AREA' ? 'selected' : ''}>ENGLISH AREA</option>
              <option value="OPERATIONS" ${state.category === 'OPERATIONS' ? 'selected' : ''}>OPERATIONS</option>
            </select>
            <select id="ds-status-filter" class="ds-footer-control">
              <option value="ALL" ${state.statusFilter === 'ALL' ? 'selected' : ''}>ALL STATUS</option>
              <option value="ACTIVE" ${state.statusFilter === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
              <option value="ARCHIVED" ${state.statusFilter === 'ARCHIVED' ? 'selected' : ''}>ARCHIVED</option>
            </select>
            <input type="text" id="ds-search-input" class="ds-footer-input" value="${escapeHtml(state.search)}" placeholder="Search title / notes..." style="width:160px;" />
          </div>
        `;
        const centerHtml = `
          <div style="display:flex;align-items:center;gap:10px;font-size:12px;font-weight:var(--fw-strong);color:#f8fafc;">
            <span>TENANT: <strong>${escapeHtml(tenant)}</strong></span>
            <span>TOTAL: <strong>${filtered.length}</strong></span>
            <span>ACTIVE: <strong style="color:var(--grade-a);">${activeCount}</strong></span>
          </div>
        `;
        const rightHtml = `
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" id="ds-bulk-add-btn" style="${getFooterBtnStyle('accent')}">+ ADD LINKS</button>
            <button type="button" id="ds-add-op-btn" style="${getFooterBtnStyle('solid')}">+ SINGLE</button>
            <button type="button" id="ds-refresh-btn" style="${getFooterBtnStyle('solid')}">REFRESH</button>
            ${editBtnHtml}
          </div>
        `;
        bindFooter(leftHtml, rightHtml, centerHtml, () => paint(true), () => paint(false), () => paint(false));
        document.getElementById('ds-bulk-add-btn')?.addEventListener('click', () => {
          openBulkLinkAnalyzerModal({ tenant, sb, onSaved: () => paint(false) });
        });
        document.getElementById('ds-add-op-btn')?.addEventListener('click', () => {
          openAddOperationalLinkModal({ tenant, sb, onSaved: () => paint(false) });
        });
      }
      return;
    }

    // Tab 3: Backup & GAS (Read-only diagnostics)
    disconnectDynamicObservers(container);
    container.innerHTML = buildBackupTableHtml(data.bridgeMeta, tenant, data.batches.length, tenantOpAll.length);
    attachDynamicRows(container, 'drive-sheets-backup-table');
    if (window.setBottomInfobar && isContainerActive(container)) {
      const leftHtml = `
        <div style="display:flex;align-items:center;gap:10px;font-size:12px;font-weight:var(--fw-strong);color:#f8fafc;">
          <span>Zero-Egress Mode: Manual Sync Only</span>
        </div>
      `;
      const centerHtml = `
        <div style="display:flex;align-items:center;gap:10px;font-size:12px;font-weight:var(--fw-strong);color:#f8fafc;">
          <span>DRIVE ROOT: <strong>${escapeHtml(DRIVE_ROOT_FOLDER_NAME)}</strong></span>
          <span>TENANT: <strong>${escapeHtml(tenant)}</strong></span>
          <span>LEGACY SECRET: <strong style="color:${data.bridgeMeta.secretCheckFailed ? 'var(--grade-c)' : (data.bridgeMeta.hasLegacySecret ? 'var(--grade-e)' : 'var(--grade-a)')};">${data.bridgeMeta.secretCheckFailed ? 'UNKNOWN' : (data.bridgeMeta.hasLegacySecret ? 'REVIEW' : 'CLEAN')}</strong></span>
        </div>
      `;
      const rightHtml = `
        <div style="display:flex;align-items:center;gap:10px;">
          <button type="button" id="ds-refresh-btn" style="${getFooterBtnStyle('solid')}">REFRESH</button>
        </div>
      `;
      bindFooter(leftHtml, rightHtml, centerHtml, () => paint(true), () => paint(false), null);
    }
  };

  window._switchDriveSheetsTab = (tabId) => {
    if (!['batches', 'operational', 'backup'].includes(tabId)) return;
    setState({ tab: tabId, search: '', statusFilter: 'ALL', category: 'ALL' });
    paint(false);
  };

  await paint(Boolean(opts.force));
}

function bindFooter(leftHtml, rightHtml, centerHtml, onRefresh, onFilterChange, onEditToggle) {
  const wasSearchFocused = document.activeElement?.id === 'ds-search-input';
  const prevStart = wasSearchFocused ? document.activeElement.selectionStart : null;
  const prevEnd = wasSearchFocused ? document.activeElement.selectionEnd : null;

  window.setBottomInfobar(leftHtml, rightHtml, centerHtml);

  const searchEl = document.getElementById('ds-search-input');
  if (wasSearchFocused && searchEl) {
    searchEl.focus();
    if (prevStart != null && prevEnd != null) {
      try { searchEl.setSelectionRange(prevStart, prevEnd); } catch (_) {}
    }
  }
  searchEl?.addEventListener('input', (e) => {
    setState({ search: e.target.value });
    onFilterChange();
  });
  searchEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && searchEl.value) {
      e.preventDefault();
      searchEl.value = '';
      setState({ search: '' });
      onFilterChange();
    }
  });
  document.getElementById('ds-status-filter')?.addEventListener('change', (e) => {
    setState({ statusFilter: e.target.value });
    onFilterChange();
  });
  document.getElementById('ds-category-filter')?.addEventListener('change', (e) => {
    setState({ category: e.target.value });
    onFilterChange();
  });
  document.getElementById('ds-refresh-btn')?.addEventListener('click', () => {
    clearDriveSheetsCache();
    onRefresh();
  });
  if (typeof onEditToggle === 'function') {
    document.getElementById('ds-toggle-edit-btn')?.addEventListener('click', () => {
      if (typeof window.toggleGlobalEditMode === 'function') {
        window.toggleGlobalEditMode();
      } else {
        document.body.classList.toggle('global-edit-mode-on');
      }
      onEditToggle();
    });
  }
}

export { extractGoogleSheetId, extractGoogleFileId, OPERATIONAL_REGISTRY_KEY };
