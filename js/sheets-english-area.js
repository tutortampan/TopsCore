/**
 * TopsCore LMS — Google Sheets English Area Client (Zero Supabase Quota)
 * Reads and writes CEC English Area discipline & fine ledger directly to
 * Google Apps Script Web App (`English Area` tab on CEC Master Spreadsheet).
 */

export const FINE_RATE_PER_WORD = 2000;

const LS_URL_KEY = 'topscore_sheets_webapp_url';
const LS_SECRET_KEY = 'topscore_sheets_webapp_secret';
const CACHE_TTL_MS = 60 * 1000;

let _cachedAt = 0;
let _cachedMap = new Map(); // student_id -> row object

export function getSheetsWebAppConfig() {
  try {
    return {
      url: (localStorage.getItem(LS_URL_KEY) || '').trim(),
      secret: (localStorage.getItem(LS_SECRET_KEY) || '').trim()
    };
  } catch (_) {
    return { url: '', secret: '' };
  }
}

export function saveSheetsWebAppConfig(url, secret) {
  try {
    localStorage.setItem(LS_URL_KEY, (url || '').trim());
    localStorage.setItem(LS_SECRET_KEY, (secret || '').trim());
  } catch (_) {}
  _cachedAt = 0;
  _cachedMap = new Map();
}

export function isSheetsConfigured() {
  const { url, secret } = getSheetsWebAppConfig();
  return Boolean(url && secret);
}

export function invalidateEnglishAreaCache() {
  _cachedAt = 0;
}

export function computeRowTotals(row) {
  let totalViolation = 0;
  for (let w = 1; w <= 4; w++) {
    for (let d = 0; d < 7; d++) {
      totalViolation += Math.max(0, Number(row[`w${w}_d${d}`]) || 0);
    }
  }
  const totalFines = totalViolation * FINE_RATE_PER_WORD;
  const paid = Math.max(0, Number(row.paid) || 0);
  const debt = Math.max(0, totalFines - paid);
  return { totalViolation, totalFines, paid, debt };
}

export async function fetchEnglishAreaLedger({ force = false } = {}) {
  const { url, secret } = getSheetsWebAppConfig();
  if (!url || !secret) {
    return { configured: false, map: new Map() };
  }

  if (!force && _cachedAt > 0 && (Date.now() - _cachedAt) < CACHE_TTL_MS) {
    return { configured: true, map: _cachedMap };
  }

  const endpoint = `${url}${url.includes('?') ? '&' : '?'}action=readEnglishArea&secret=${encodeURIComponent(secret)}`;
  const res = await fetch(endpoint, { method: 'GET' });
  const data = await res.json();
  if (!data || data.ok === false) {
    throw new Error(data?.error || 'Failed to read English Area from Google Sheets');
  }

  const nextMap = new Map();
  (data.rows || []).forEach(r => {
    if (!r.student_id) return;
    const totals = computeRowTotals(r);
    nextMap.set(String(r.student_id), {
      ...r,
      ...totals
    });
  });

  _cachedMap = nextMap;
  _cachedAt = Date.now();
  return { configured: true, map: _cachedMap };
}

export async function upsertEnglishAreaRow(rowObj) {
  const { url, secret } = getSheetsWebAppConfig();
  if (!url || !secret) {
    throw new Error('Google Sheets Web App URL / Secret is not configured.');
  }
  if (!rowObj || !rowObj.student_id) {
    throw new Error('Missing student_id for English Area upsert.');
  }

  const totals = computeRowTotals(rowObj);
  const payloadRow = {
    ...rowObj,
    total_violation: totals.totalViolation,
    total_fines: totals.totalFines,
    paid: totals.paid,
    debt: totals.debt
  };

  // Use text/plain to avoid CORS preflight with Google Apps Script Web App
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      secret,
      action: 'upsertEnglishArea',
      rows: [payloadRow]
    })
  });
  const data = await res.json();
  if (!data || data.ok === false) {
    throw new Error(data?.error || 'Failed to save English Area to Google Sheets');
  }

  _cachedMap.set(String(payloadRow.student_id), payloadRow);
  _cachedAt = Date.now();
  return payloadRow;
}

export async function getStudentEnglishAreaDebtMap({ force = false } = {}) {
  const debtMap = new Map();
  if (!isSheetsConfigured()) return debtMap;
  try {
    const { map } = await fetchEnglishAreaLedger({ force });
    map.forEach((row, sid) => {
      const d = Math.max(0, Number(row.debt) || 0);
      if (d > 0) debtMap.set(sid, d);
    });
  } catch (err) {
    console.warn('[SheetsEnglishArea] Debt fetch warning:', err?.message || err);
  }
  return debtMap;
}
