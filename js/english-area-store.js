/**
 * TopsCore LMS — English Area Supabase Storage Store
 * Stores per-batch, per-step weekly/daily (Week 1–12, SUN–SAT) English Area word counts & payments
 * in Supabase `site_settings` (`english_area_batch_<batch_id>_step_<step>`), using compact sparse JSON
 * and explicit `select('key, value')` queries for minimal egress & sub-200ms latency.
 */

import { getSupabase } from './supabase.js?v=20270101_v735';

export const FINE_RATE_PER_WORD = 2000;
export const MAX_ENGLISH_AREA_WEEKS = 12;

const SETTING_KEY_PREFIX = 'english_area_batch_';
const CACHE_TTL_MS = 15000;
const EA_SYNC_CHANNEL_NAME = 'topscore_english_area_sync';

const _allCache = { at: 0, map: new Map(), stepMaps: new Map() };
const _scopedCache = new Map(); // cacheKey -> { at, map, stepMaps }

const _eaSyncChannel = (typeof BroadcastChannel !== 'undefined')
  ? new BroadcastChannel(EA_SYNC_CHANNEL_NAME)
  : null;

export function notifyEnglishAreaSync(meta = {}) {
  try {
    _eaSyncChannel?.postMessage({ type: 'EA_UPDATED', at: Date.now(), ...meta });
  } catch (_) {}
}

export function subscribeEnglishAreaSync(handler) {
  if (!_eaSyncChannel || typeof handler !== 'function') return () => {};
  const onMsg = (ev) => {
    invalidateEnglishAreaCache();
    handler(ev?.data || {});
  };
  _eaSyncChannel.addEventListener('message', onMsg);
  return () => _eaSyncChannel.removeEventListener('message', onMsg);
}

export function normalizeStepNumber(raw) {
  if (typeof raw === 'number' && raw >= 1 && raw <= 3) return Math.trunc(raw);
  const s = String(raw ?? '').trim().toLowerCase();
  if (/^(3|3rd|three)/.test(s) || /\b3rd\b/.test(s)) return 3;
  if (/^(2|2nd|two)/.test(s) || /\b2nd\b/.test(s)) return 2;
  if (/^(1|1st|one)/.test(s) || /\b1st\b/.test(s)) return 1;
  const n = parseInt(s, 10);
  return (n >= 1 && n <= 3) ? n : 1;
}

function buildSettingKey(batchId, step) {
  return `${SETTING_KEY_PREFIX}${batchId}_step_${normalizeStepNumber(step)}`;
}

function parseSettingKey(key) {
  if (!key || !key.startsWith(SETTING_KEY_PREFIX)) return null;
  const rest = key.slice(SETTING_KEY_PREFIX.length);
  const m = rest.match(/^(.+?)_step_(\d+)$/);
  if (m) return { batchId: m[1], step: normalizeStepNumber(Number(m[2])) };
  if (!rest) return null;
  return { batchId: rest, step: 1, legacy: true };
}

export function invalidateEnglishAreaCache() {
  _allCache.at = 0;
  _scopedCache.clear();
}

export function computeRowTotals(row = {}) {
  let totalViolation = 0;
  for (let w = 1; w <= MAX_ENGLISH_AREA_WEEKS; w++) {
    for (let d = 0; d < 7; d++) {
      totalViolation += Math.max(0, Number(row[`w${w}_d${d}`]) || 0);
    }
  }
  const totalFines = totalViolation * FINE_RATE_PER_WORD;
  const paid = Math.max(0, Number(row.paid ?? row.paid_amount) || 0);
  const debt = Math.max(0, totalFines - paid);
  return { totalViolation, totalFines, paid, debt };
}

function normalizeEntry(studentId, batchId, step, raw = {}) {
  const stepNum = normalizeStepNumber(step ?? raw.step ?? raw.level_number ?? raw.level);
  const row = {
    student_id: String(studentId),
    batch_id: batchId ? String(batchId) : (raw.batch_id ? String(raw.batch_id) : ''),
    step: stepNum,
    batch: raw.batch || '',
    level: raw.level || (stepNum === 1 ? '1st' : stepNum === 2 ? '2nd' : '3rd'),
    student_name: raw.student_name || '',
    recorded_by: raw.recorded_by || '',
    updated_at: raw.updated_at || ''
  };
  const daysSrc = (raw.days && typeof raw.days === 'object') ? raw.days : raw;
  for (let w = 1; w <= MAX_ENGLISH_AREA_WEEKS; w++) {
    for (let d = 0; d < 7; d++) {
      const k = `w${w}_d${d}`;
      row[k] = Math.max(0, Number(daysSrc[k]) || 0);
    }
  }
  row.paid = Math.max(0, Number(raw.paid ?? raw.paid_amount) || 0);
  const totals = computeRowTotals(row);
  return {
    ...row,
    total_violation: totals.totalViolation,
    total_fines: totals.totalFines,
    debt: totals.debt,
    ...totals
  };
}

function compactEntry(normalized) {
  const days = {};
  let totalViolation = 0;
  for (let w = 1; w <= MAX_ENGLISH_AREA_WEEKS; w++) {
    for (let d = 0; d < 7; d++) {
      const k = `w${w}_d${d}`;
      const val = Math.max(0, Number(normalized[k]) || 0);
      if (val > 0) {
        days[k] = val;
        totalViolation += val;
      }
    }
  }
  const paid = Math.max(0, Number(normalized.paid) || 0);
  if (totalViolation === 0 && paid === 0) return null;
  return {
    days,
    paid,
    step: normalizeStepNumber(normalized.step),
    batch: normalized.batch || '',
    level: normalized.level || '',
    student_name: normalized.student_name || '',
    recorded_by: normalized.recorded_by || '',
    updated_at: normalized.updated_at || new Date().toISOString()
  };
}

function parseBatchSettingValue(rawVal) {
  if (!rawVal) return {};
  if (typeof rawVal === 'object') return rawVal;
  try {
    const parsed = JSON.parse(rawVal);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function mergeIntoAggregateRow(existingAgg, nextRow) {
  if (!existingAgg) return { ...nextRow };
  const merged = { ...existingAgg };
  for (let w = 1; w <= MAX_ENGLISH_AREA_WEEKS; w++) {
    for (let d = 0; d < 7; d++) {
      const k = `w${w}_d${d}`;
      merged[k] = (Number(merged[k]) || 0) + (Number(nextRow[k]) || 0);
    }
  }
  merged.paid = (Number(merged.paid) || 0) + (Number(nextRow.paid) || 0);
  if (nextRow.updated_at && (!merged.updated_at || nextRow.updated_at > merged.updated_at)) {
    merged.updated_at = nextRow.updated_at;
    if (nextRow.recorded_by) merged.recorded_by = nextRow.recorded_by;
  }
  const totals = computeRowTotals(merged);
  return {
    ...merged,
    total_violation: totals.totalViolation,
    total_fines: totals.totalFines,
    debt: totals.debt,
    ...totals
  };
}

const _ledgerInFlight = new Map();

export async function fetchEnglishAreaLedger({ batchId = null, step = null, force = false } = {}) {
  const now = Date.now();
  const cleanBatchId = batchId ? String(batchId).trim() : '';
  const cleanStep = step != null ? normalizeStepNumber(step) : null;

  if (!cleanBatchId && !cleanStep && !force && _allCache.at > 0 && (now - _allCache.at) < CACHE_TTL_MS) {
    return { configured: true, map: _allCache.map, stepMaps: _allCache.stepMaps };
  }

  const scopeKey = `${cleanBatchId || '*'}::${cleanStep || '*'}`;
  if ((cleanBatchId || cleanStep) && !force) {
    const cached = _scopedCache.get(scopeKey);
    if (cached && (now - cached.at) < CACHE_TTL_MS) {
      return { configured: true, map: cached.map, stepMaps: cached.stepMaps };
    }
  }

  if (!force && _ledgerInFlight.has(scopeKey)) {
    return _ledgerInFlight.get(scopeKey);
  }

  const runFetch = (async () => {
    const sb = await getSupabase();
  let rows = [];
  if (cleanBatchId && cleanStep) {
    const { data, error } = await sb
      .from('site_settings')
      .select('key, value')
      .eq('key', buildSettingKey(cleanBatchId, cleanStep))
      .maybeSingle();
    if (error) throw error;
    if (data) rows = [data];
  } else if (cleanBatchId) {
    const { data, error } = await sb
      .from('site_settings')
      .select('key, value')
      .like('key', `${SETTING_KEY_PREFIX}${cleanBatchId}%`);
    if (error) throw error;
    rows = data || [];
  } else if (cleanStep) {
    const { data, error } = await sb
      .from('site_settings')
      .select('key, value')
      .like('key', `${SETTING_KEY_PREFIX}%_step_${cleanStep}`);
    if (error) throw error;
    rows = data || [];
  } else {
    const { data, error } = await sb
      .from('site_settings')
      .select('key, value')
      .like('key', `${SETTING_KEY_PREFIX}%`);
    if (error) throw error;
    rows = data || [];
  }

  const stepMaps = new Map([
    [1, new Map()],
    [2, new Map()],
    [3, new Map()]
  ]);
  const aggregateMap = new Map();

  rows.forEach(row => {
    const parsedKey = parseSettingKey(String(row.key || ''));
    if (!parsedKey) return;
    const parsedVal = parseBatchSettingValue(row.value);
    const targetStepMap = stepMaps.get(parsedKey.step) || new Map();
    if (!stepMaps.has(parsedKey.step)) stepMaps.set(parsedKey.step, targetStepMap);

    Object.entries(parsedVal).forEach(([sid, entry]) => {
      if (!sid) return;
      const norm = normalizeEntry(sid, parsedKey.batchId, parsedKey.step, entry);
      const existingStepRow = targetStepMap.get(String(sid));
      targetStepMap.set(
        String(sid),
        existingStepRow ? mergeIntoAggregateRow(existingStepRow, norm) : norm
      );
      aggregateMap.set(
        String(sid),
        mergeIntoAggregateRow(aggregateMap.get(String(sid)), norm)
      );
    });
  });

  const resultMap = cleanStep ? (stepMaps.get(cleanStep) || new Map()) : aggregateMap;
  if (!cleanBatchId && !cleanStep) {
    _allCache.at = Date.now();
    _allCache.map = resultMap;
    _allCache.stepMaps = stepMaps;
  } else {
    _scopedCache.set(scopeKey, { at: Date.now(), map: resultMap, stepMaps });
  }
  return { configured: true, map: resultMap, stepMaps };
  })();

  if (!force) {
    _ledgerInFlight.set(scopeKey, runFetch);
  }
  try {
    return await runFetch;
  } finally {
    _ledgerInFlight.delete(scopeKey);
  }
}

async function resolveStudentBatchAndStep(sb, rowObj) {
  let batchId = rowObj?.batch_id ? String(rowObj.batch_id).trim() : '';
  let stepNum = rowObj?.step != null || rowObj?.level_number != null || rowObj?.level
    ? normalizeStepNumber(rowObj.step ?? rowObj.level_number ?? rowObj.level)
    : null;

  const studentId = String(rowObj?.student_id || '').trim();
  if ((!batchId || !stepNum) && studentId) {
    const { data } = await sb
      .from('students')
      .select('batch_id, level_id')
      .eq('id', studentId)
      .maybeSingle();
    if (!batchId && data?.batch_id) batchId = String(data.batch_id);
  }
  if (!batchId) {
    const fallbackBatch = String(rowObj?.batch || 'default').replace(/^batch\s*/i, '').trim() || 'default';
    batchId = `name_${fallbackBatch.toLowerCase()}`;
  }
  return { batchId, step: normalizeStepNumber(stepNum || 1) };
}

export async function upsertEnglishAreaRow(rowObj) {
  if (!rowObj || !rowObj.student_id) {
    throw new Error('Missing student_id for English Area update.');
  }
  const studentId = String(rowObj.student_id).trim();
  const sb = await getSupabase();
  const { batchId, step } = await resolveStudentBatchAndStep(sb, rowObj);
  const settingKey = buildSettingKey(batchId, step);

  // Read fresh batch+step snapshot right before mutating to prevent overwriting other students
  const { data: existingSetting, error: readErr } = await sb
    .from('site_settings')
    .select('key, value')
    .eq('key', settingKey)
    .maybeSingle();
  if (readErr) throw readErr;

  const batchObj = parseBatchSettingValue(existingSetting?.value);
  const current = normalizeEntry(studentId, batchId, step, batchObj[studentId] || {});
  const next = { ...current };

  next.step = step;
  if (rowObj.batch !== undefined) next.batch = rowObj.batch;
  if (rowObj.level !== undefined) next.level = rowObj.level;
  if (rowObj.student_name !== undefined) next.student_name = rowObj.student_name;
  if (rowObj.recorded_by !== undefined) next.recorded_by = rowObj.recorded_by;
  next.updated_at = new Date().toISOString();

  const isDeltaMode = Boolean(rowObj.deltaKey || rowObj.wordDelta != null || rowObj.paidDelta != null);
  if (isDeltaMode) {
    if (rowObj.deltaKey && rowObj.wordDelta != null) {
      const k = String(rowObj.deltaKey);
      next[k] = Math.max(0, (Number(current[k]) || 0) + (Number(rowObj.wordDelta) || 0));
    }
    if (rowObj.paidDelta != null) {
      next.paid = Math.max(0, (Number(current.paid) || 0) + (Number(rowObj.paidDelta) || 0));
    }
  } else {
    for (let w = 1; w <= MAX_ENGLISH_AREA_WEEKS; w++) {
      for (let d = 0; d < 7; d++) {
        const k = `w${w}_d${d}`;
        if (rowObj[k] !== undefined) {
          next[k] = Math.max(0, Number(rowObj[k]) || 0);
        }
      }
    }
    if (rowObj.paid !== undefined || rowObj.paid_amount !== undefined) {
      next.paid = Math.max(0, Number(rowObj.paid ?? rowObj.paid_amount) || 0);
    }
  }

  const normalizedNext = normalizeEntry(studentId, batchId, step, next);
  const compact = compactEntry(normalizedNext);
  if (compact) {
    batchObj[studentId] = compact;
  } else {
    delete batchObj[studentId];
  }

  const { error: writeErr } = await sb
    .from('site_settings')
    .upsert(
      { key: settingKey, value: JSON.stringify(batchObj), updated_at: next.updated_at },
      { onConflict: 'key' }
    );
  if (writeErr) throw writeErr;

  invalidateEnglishAreaCache();
  notifyEnglishAreaSync({ student_id: studentId, batch_id: batchId, step });
  return normalizedNext;
}

export async function getStudentEnglishAreaDebtMap({ force = false, step = null } = {}) {
  const debtMap = new Map();
  try {
    const { map } = await fetchEnglishAreaLedger({ force, step });
    map.forEach((row, sid) => {
      debtMap.set(String(sid), Math.max(0, Number(row.debt) || 0));
    });
  } catch (err) {
    console.warn('[EnglishArea] Debt map read warning:', err?.message || err);
  }
  return debtMap;
}
