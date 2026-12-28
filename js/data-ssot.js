/**
 * TopsCore LMS — Single Source of Truth (SSOT) Helpers & Same-Device Sync Bus
 * Centralizes:
 *   1. Active enrolled student filtering (zero inactive / alumni / deleted leakage)
 *   2. Canonical CEC Step resolution (1 | 2 | 3) from live Supabase `students.level_id`
 *      (falls back to `batches.current_level_id` ONLY when `student.level_id` is null)
 *   3. Class code alias normalization (`CAMP-1GRAM` <-> `CAMP-1GRMMR`, `GFS` <-> `GFORS`, `PRON` <-> `PRONC`)
 *   4. Zero-egress same-device cross-view sync via `BroadcastChannel('topscore_ssot_sync')`
 */

const SSOT_SYNC_CHANNEL_NAME = 'topscore_ssot_sync';
const SSOT_SYNC_STORAGE_KEY = 'topscore_ssot_sync_pulse';

const EXCLUDED_STUDENT_STATUSES = new Set([
  'INACTIVE',
  'ALUMNI',
  'GRADUATED',
  'DROPPED',
  'WITHDRAWN'
]);

let _ssotChannel = null;
function getSsotChannel() {
  if (_ssotChannel) return _ssotChannel;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      _ssotChannel = new BroadcastChannel(SSOT_SYNC_CHANNEL_NAME);
    } catch (_) {
      _ssotChannel = null;
    }
  }
  return _ssotChannel;
}

/**
 * Broadcast a lightweight SSOT invalidation pulse across all open tabs/iframes
 * on the same device (0 Supabase egress).
 * @param {'student'|'batch'|'class'|'tutor'|'schedule'|'grade'|'english_area'|'all'} scope
 * @param {object} meta
 */
export function notifySsotSync(scope = 'all', meta = {}) {
  const payload = {
    type: 'SSOT_UPDATED',
    scope: String(scope || 'all'),
    at: Date.now(),
    ...meta
  };
  try {
    getSsotChannel()?.postMessage(payload);
  } catch (_) {}
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SSOT_SYNC_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch (_) {}
}

/**
 * Subscribe to same-device SSOT updates (BroadcastChannel + cross-tab storage event).
 * Returns an unsubscribe function.
 */
export function subscribeSsotSync(handler) {
  if (typeof handler !== 'function') return () => {};
  const ch = getSsotChannel();
  const onMsg = (ev) => {
    const data = ev?.data;
    if (data && data.type === 'SSOT_UPDATED') handler(data);
  };
  const onStorage = (ev) => {
    if (ev?.key !== SSOT_SYNC_STORAGE_KEY || !ev.newValue) return;
    try {
      const data = JSON.parse(ev.newValue);
      if (data && data.type === 'SSOT_UPDATED') handler(data);
    } catch (_) {}
  };
  ch?.addEventListener('message', onMsg);
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    ch?.removeEventListener('message', onMsg);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/**
 * Strict SSOT active-student predicate (Zero Inactive / Alumni / Deleted Leakage).
 */
export function isActiveEnrolledStudent(student, batchMapOrList = null) {
  if (!student) return false;
  if (student.is_active !== true) return false;
  if (student.deleted_at) return false;
  const st = String(student.program_status || '').trim().toUpperCase();
  if (EXCLUDED_STUDENT_STATUSES.has(st)) return false;

  if (batchMapOrList && student.batch_id) {
    const batch = (batchMapOrList instanceof Map)
      ? batchMapOrList.get(student.batch_id)
      : (Array.isArray(batchMapOrList)
          ? batchMapOrList.find(b => b && String(b.id) === String(student.batch_id))
          : null);
    if (batch && batch.is_active === false) return false;
  }
  return true;
}

/**
 * Parse a level object or string into numeric step (0 for TOP/non-level, 1-3 for CEC).
 */
export function parseLevelNumber(lvlObj) {
  if (!lvlObj) return 0;
  if (typeof lvlObj === 'number') return Number.isFinite(lvlObj) ? Math.trunc(lvlObj) : 0;
  if (lvlObj.level_number != null && Number(lvlObj.level_number) > 0) {
    return Math.trunc(Number(lvlObj.level_number));
  }
  const nm = String(lvlObj.name || '').toLowerCase();
  if (/3|3rd|three/.test(nm)) return 3;
  if (/2|2nd|two/.test(nm)) return 2;
  if (/1|1st|one/.test(nm)) return 1;
  return 0;
}

/**
 * Canonical CEC effective step resolution (`1 | 2 | 3 | 0`).
 * Primary SSOT: `student.level_id` (reflects actual promoted/current student step).
 * Fallback: `batch.current_level_id` ONLY when `student.level_id` is missing/null.
 * Zero hardcoded batch-name fallbacks!
 */
export function resolveStudentStepNumber(student, batchMapOrList = null, levelMapOrList = null) {
  if (!student) return 0;
  const getLevel = (id) => {
    if (!id || !levelMapOrList) return null;
    return (levelMapOrList instanceof Map)
      ? levelMapOrList.get(id)
      : (Array.isArray(levelMapOrList) ? levelMapOrList.find(l => l && String(l.id) === String(id)) : null);
  };
  const getBatch = (id) => {
    if (!id || !batchMapOrList) return null;
    return (batchMapOrList instanceof Map)
      ? batchMapOrList.get(id)
      : (Array.isArray(batchMapOrList) ? batchMapOrList.find(b => b && String(b.id) === String(id)) : null);
  };

  if (student.level_id) {
    const stuLvl = getLevel(student.level_id);
    const n = parseLevelNumber(stuLvl);
    if (n >= 1 && n <= 3) return n;
  }
  if (student.batch_id) {
    const batch = getBatch(student.batch_id);
    if (batch?.current_level_id) {
      const batchLvl = getLevel(batch.current_level_id);
      const n = parseLevelNumber(batchLvl);
      if (n >= 1 && n <= 3) return n;
    }
  }
  const directNum = Number(student.level_number);
  return (directNum >= 1 && directNum <= 3) ? Math.trunc(directNum) : 0;
}

/**
 * Normalize a class code to canonical form across legacy aliases.
 */
export function normalizeClassCode(classCode) {
  return String(classCode || '')
    .toUpperCase()
    .trim()
    .replace('CAMP-1GRAM', 'CAMP-1GRMMR')
    .replace('CAMP-2GRAM', 'CAMP-2GRMMR')
    .replace('CAMP-3GRAM', 'CAMP-3GRMMR')
    .replace('CAMP-2GFS', 'CAMP-2GFORS')
    .replace('CAMP-3PRON', 'CAMP-3PRONC');
}

/**
 * Return candidate alias variants for matching a class code in `deck_class_tutor_map` / `deck_class_schedule_map`.
 */
export function getClassCodeVariants(classCode) {
  const norm = normalizeClassCode(classCode);
  const raw = String(classCode || '').toUpperCase().trim();
  const variants = new Set([norm, raw].filter(Boolean));
  if (norm.includes('GFORS')) variants.add(norm.replace('GFORS', 'GFS'));
  if (norm.includes('GFS')) variants.add(norm.replace('GFS', 'GFORS'));
  if (norm.includes('GRMMR')) variants.add(norm.replace('GRMMR', 'GRAM'));
  if (norm.includes('GRAM')) variants.add(norm.replace('GRAM', 'GRMMR'));
  if (norm.includes('PRONC')) variants.add(norm.replace('PRONC', 'PRON'));
  if (norm.includes('PRON')) variants.add(norm.replace('PRON', 'PRONC'));
  return variants;
}

/**
 * Resolve mapped value (tutor id / schedule object) from a `deck_*` map using canonical variants.
 */
export function lookupClassMapEntry(map, { classId = null, classCode = '', className = '' } = {}) {
  if (!map || typeof map !== 'object') return null;
  if (classId && map[String(classId)] !== undefined) return map[String(classId)];
  const variants = getClassCodeVariants(classCode);
  const keys = Object.keys(map);
  for (const k of keys) {
    if (variants.has(k.toUpperCase().trim())) return map[k];
  }
  const cNameLow = String(className || '').trim().toLowerCase();
  if (cNameLow) {
    const matchKey = keys.find(k => k.trim().toLowerCase() === cNameLow);
    if (matchKey) return map[matchKey];
  }
  return null;
}

/**
 * Format numeric CEC step to ordinal label (`1st`, `2nd`, `3rd`).
 */
export function formatStepLabel(stepNum) {
  const n = Math.trunc(Number(stepNum) || 0);
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return '—';
}
