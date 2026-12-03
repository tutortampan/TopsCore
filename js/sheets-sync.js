// TopsCore LMS — Phase 2 Non-Blocking Google Sheets Sync Bridge
// Event-driven only (Zero-Egress compliant: no polling, no Realtime, no auto-refetch).

import { SUPABASE_CLOUD_URL, SUPABASE_CLOUD_ANON_KEY, getSupabase } from './supabase.js';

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
    return await res.json().catch(() => null);
  } catch (err) {
    const msg = err?.name === 'AbortError' ? `Timeout (${timeoutMs}ms)` : (err?.message || err);
    console.warn(`[SheetsSync] ${action} skipped:`, msg);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
