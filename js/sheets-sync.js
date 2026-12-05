// TopsCore LMS — Phase 2 Non-Blocking Google Sheets Sync Bridge
// Event-driven only (Zero-Egress compliant: no polling, no Realtime, no auto-refetch).

import { SUPABASE_CLOUD_URL, SUPABASE_CLOUD_ANON_KEY, getSupabase } from './supabase.js?v=20261106_v160';

const GRADES_CACHE_TTL_MS = 120 * 1000; // 2 minutes in-memory cache for getGrades
const _gradesMemCache = new Map();
const _gradesInFlight = new Map();

function _buildGradesCacheKey(payload = {}) {
  const norm = {
    institution: payload?.institution || '',
    program: payload?.program || '',
    batch: payload?.batch || '',
    stepLevel: payload?.stepLevel ?? '',
    subjectCode: payload?.subjectCode || '',
    allSteps: Boolean(payload?.allSteps),
    studentIds: Array.isArray(payload?.studentIds) ? [...payload.studentIds].sort() : [],
    batchGroups: Array.isArray(payload?.batchGroups)
      ? payload.batchGroups.map(g => ({
          institution: g?.institution || '',
          program: g?.program || '',
          batch: g?.batch || '',
          stepLevel: g?.stepLevel ?? '',
          studentIds: Array.isArray(g?.studentIds) ? [...g.studentIds].sort() : []
        }))
      : []
  };
  return JSON.stringify(norm);
}

/**
 * Clears the in-memory `getGrades` cache (called automatically on grade writes/deletes).
 */
export function clearSheetsGradesCache() {
  _gradesMemCache.clear();
}

/**
 * Fires a non-blocking sync action to the `sync-sheets` Supabase Edge Function.
 * Never throws so offline / unconfigured environments cannot break Tutor Desk or Web Admin.
 * @param {string} action - GAS action name (upsertAttendance, upsertStudents, upsertSchedule, archiveAlumni, syncThemeColors)
 * @param {object} payload - Action payload without secret
 * @returns {Promise<object|null>}
 */
export async function syncToSheets(action, payload = {}, options = {}) {
  if (!action) return null;
  const isReadAction = action === 'getGrades';
  if (action === 'upsertGrades' || action === 'deleteGrade' || action === 'archiveAlumni') {
    _gradesMemCache.clear();
  }

  let cacheKey = null;
  if (isReadAction) {
    cacheKey = _buildGradesCacheKey(payload);
    if (!options?.force) {
      const cached = _gradesMemCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < GRADES_CACHE_TTL_MS) {
        return cached.data;
      }
      if (_gradesInFlight.has(cacheKey)) {
        return _gradesInFlight.get(cacheKey);
      }
    } else {
      _gradesMemCache.delete(cacheKey);
    }
  }

  const runFetch = async () => {
    const timeoutMs = Number(options?.timeoutMs) || (isReadAction ? 10000 : 15000);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      let token = SUPABASE_CLOUD_ANON_KEY;
      try {
        const sb = await getSupabase();
        const { data } = await sb.auth.getSession();
        if (data?.session?.access_token) token = data.session.access_token;
      } catch (_) {
        // Fallback to anon key (e.g. Tutor Desk PIN session)
      }

      const res = await fetch(`${SUPABASE_CLOUD_URL}/functions/v1/sync-sheets`, {
        method: 'POST',
        signal: controller ? controller.signal : undefined,
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_CLOUD_ANON_KEY,
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ action, ...payload })
      });

      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (isReadAction && cacheKey && data && Array.isArray(data.rows)) {
        _gradesMemCache.set(cacheKey, { ts: Date.now(), data });
      }
      return data;
    } catch (err) {
      const msg = err?.name === 'AbortError' ? `Timeout (${timeoutMs}ms)` : (err?.message || err);
      console.warn(`[SheetsSync] ${action} skipped:`, msg);
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  if (isReadAction && cacheKey) {
    const promise = runFetch().finally(() => {
      _gradesInFlight.delete(cacheKey);
    });
    _gradesInFlight.set(cacheKey, promise);
    return promise;
  }

  return runFetch();
}
