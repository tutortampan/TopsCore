// TopsCore LMS — Phase 2 Non-Blocking Google Sheets Sync Bridge
// Event-driven only (Zero-Egress compliant: no polling, no Realtime, no auto-refetch).

import { SUPABASE_CLOUD_URL, SUPABASE_CLOUD_ANON_KEY, getSupabase } from './supabase.js?v=20261230_v726';

const GRADES_CACHE_TTL_MS = 120 * 1000; // 2-minute in-memory cache for getGrades (auto-cleared on any write via clearGradesCache)
const _gradesMemCache = new Map();
const _gradesInFlight = new Map();
let _gradesCacheEpoch = 0;
const _gradesSyncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('topscore_grades_sync') : null;
if (_gradesSyncChannel) {
  _gradesSyncChannel.onmessage = () => {
    _gradesCacheEpoch++;
    _gradesMemCache.clear();
  };
}

export function clearGradesCache(broadcast = false) {
  _gradesCacheEpoch++;
  _gradesMemCache.clear();
  if (broadcast && _gradesSyncChannel) {
    try { _gradesSyncChannel.postMessage({ type: 'INVALIDATE', ts: Date.now() }); } catch (_) {}
  }
}

export function normalizeAcademicSubjectCode(rawSubject = '') {
  const s = String(rawSubject || '').trim().toUpperCase();
  if (!s) return '';
  if (s.includes('STORY')) return 'STORYTELLING';
  if (s.includes('VOCAB') || s.includes('VCB')) return 'VOCABULARY';
  if (s.includes('GRAMMAR') || s.includes('GRM')) return 'GRAMMAR';
  if (s.includes('SPEAK') || s.includes('SPK')) return 'SPEAKING';
  if (s.includes('GFS')) return 'GFS';
  if (s.includes('PRON')) return 'PRONUNCIATION';
  if (s.includes('BASIC') || s.includes('BSC')) return 'BASIC';
  if (s.includes('PLACE')) return 'PLACEMENT';
  return s;
}

export function normalizeAcademicSlotKey(rawKey = '') {
  const k = String(rawKey || '').trim().toUpperCase();
  if (!k) return '';
  if (k === 'W1' || k === 'U1') return 'EX1';
  if (k === 'W2' || k === 'U2') return 'EX2';
  if (k === 'W3' || k === 'U3') return 'EX3';
  if (k === 'W4') return 'EX4';
  if (k === 'PRE-TEST' || k === 'PRETEST') return 'PT';
  if (k === 'PRACTICE') return 'PRAC';
  return k;
}

export function resolveAcademicAssessmentType(assessmentKey = '', subjectCode = '') {
  const k = normalizeAcademicSlotKey(assessmentKey);
  const subj = normalizeAcademicSubjectCode(subjectCode);
  if (k === 'PT') return 'DIAGNOSTIC';
  if (k === 'PRAC') return 'PRACTICE';
  if (/^W[1-4]$/.test(String(assessmentKey || '').trim().toUpperCase())) return 'WEEKLY_DEPOSIT';
  if ((subj === 'VOCABULARY' || subj === 'STORYTELLING') && /^EX[1-4]$/.test(k)) return 'WEEKLY_DEPOSIT';
  return 'PERIODIC_EXAM';
}

const ALLOWED_SAA_SUBJECTS = new Set(['VOCABULARY', 'STORYTELLING', 'GRAMMAR', 'BASIC', 'SPEAKING', 'GFS', 'PRONUNCIATION', 'PLACEMENT']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function upsertAcademicAssessmentToSupabase(sb, params = {}) {
  try {
    if (!sb) return { ok: false, skipped: true, reason: 'No Supabase client' };
    const studentId = String(params.studentId || '').trim();
    const batchId = String(params.batchId || '').trim();
    const stepLevel = Number(params.stepLevel || 0);
    const subjectCode = normalizeAcademicSubjectCode(params.subjectCode);
    const assessmentKey = normalizeAcademicSlotKey(params.assessmentKey);
    if (!UUID_RE.test(studentId) || !UUID_RE.test(batchId)) {
      return { ok: false, skipped: true, reason: 'Invalid studentId or batchId' };
    }
    if (![1, 2, 3].includes(stepLevel) || !ALLOWED_SAA_SUBJECTS.has(subjectCode) || !assessmentKey) {
      return { ok: false, skipped: true, reason: 'Unsupported stepLevel/subjectCode/assessmentKey' };
    }
    const rawScore = params.rawScore != null ? Number(params.rawScore) : null;
    const targetScore = params.targetScore != null ? Number(params.targetScore) : 100;
    const percentage = params.percentage != null
      ? Number(params.percentage)
      : (rawScore != null && targetScore > 0 ? Math.min(100, Math.round((rawScore / targetScore) * 10000) / 100) : null);

    const row = {
      student_id: studentId,
      batch_id: batchId,
      class_id: UUID_RE.test(String(params.classId || '')) ? params.classId : null,
      step_level: stepLevel,
      subject_code: subjectCode,
      assessment_type: resolveAcademicAssessmentType(params.assessmentKey || assessmentKey, subjectCode),
      assessment_key: assessmentKey,
      raw_score: rawScore,
      target_score: targetScore,
      percentage,
      grade: params.grade || null,
      assessed_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    const { error } = await sb
      .from('student_academic_assessments')
      .upsert(row, { onConflict: 'student_id,step_level,subject_code,assessment_key' });
    if (error) return { ok: false, error: error.message || String(error) };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function deleteAcademicAssessmentFromSupabase(sb, params = {}) {
  try {
    if (!sb) return { ok: false, skipped: true };
    const studentId = String(params.studentId || '').trim();
    const stepLevel = Number(params.stepLevel || 0);
    const subjectCode = normalizeAcademicSubjectCode(params.subjectCode);
    const rawKey = String(params.assessmentKey || '').trim().toUpperCase();
    const normKey = normalizeAcademicSlotKey(rawKey);
    if (!UUID_RE.test(studentId) || ![1, 2, 3].includes(stepLevel) || !ALLOWED_SAA_SUBJECTS.has(subjectCode) || !normKey) {
      return { ok: false, skipped: true };
    }
    const keysToDelete = new Set([normKey, rawKey]);
    if (normKey === 'EX1') { keysToDelete.add('W1'); keysToDelete.add('U1'); }
    else if (normKey === 'EX2') { keysToDelete.add('W2'); keysToDelete.add('U2'); }
    else if (normKey === 'EX3') { keysToDelete.add('W3'); keysToDelete.add('U3'); }
    else if (normKey === 'EX4') { keysToDelete.add('W4'); }

    const { error } = await sb
      .from('student_academic_assessments')
      .delete()
      .eq('student_id', studentId)
      .eq('step_level', stepLevel)
      .eq('subject_code', subjectCode)
      .in('assessment_key', Array.from(keysToDelete));
    if (error) return { ok: false, error: error.message || String(error) };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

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
    clearGradesCache(true);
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
    const startEpoch = _gradesCacheEpoch;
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

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return { ok: false, error: errText || `HTTP ${res.status}`, status: res.status, networkError: true };
      }
      const data = await res.json().catch(() => null);
      if (!data) {
        return { ok: false, error: 'Invalid JSON response from sync-sheets', networkError: true };
      }
      if (isReadAction && cacheKey && data && Array.isArray(data.rows) && startEpoch === _gradesCacheEpoch) {
        _gradesMemCache.set(cacheKey, { ts: Date.now(), data });
      }
      return data;
    } catch (err) {
      const msg = err?.name === 'AbortError' ? `Timeout (${timeoutMs}ms)` : (err?.message || String(err));
      console.warn(`[SheetsSync] ${action} skipped:`, msg);
      return { ok: false, error: msg, networkError: true };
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
