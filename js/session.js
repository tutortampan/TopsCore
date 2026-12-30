// TOPS CORE — Session Management
// Stores authenticated student/admin session in sessionStorage only.
// Never stores plaintext PINs.

const SESSION_KEY = 'topscore_session';
const ADMIN_SESSION_KEY = 'topscore_admin_session';

function resolveActiveInstitutionContext() {
  try {
    if (typeof window !== 'undefined') {
      if (window.__FORCED_INSTITUTION === 'CEC' || window.__FORCED_INSTITUTION === 'TOP') {
        return window.__FORCED_INSTITUTION;
      }
      const params = new URLSearchParams(window.location.search || '');
      const q = (params.get('inst') || params.get('tenant') || '').trim().toUpperCase();
      if (q === 'CEC' || q === 'TOP') return q;
    }
  } catch (_) {}
  return null;
}

// Legacy Purge: Clear any old "Top English" branding from storage
(function purgeLegacyStorage() {
  try {
    ['localStorage', 'sessionStorage'].forEach(storeType => {
      const store = typeof window !== 'undefined' ? window[storeType] : (typeof globalThis !== 'undefined' ? globalThis[storeType] : null);
      if (!store) return;
      const keysToRemove = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && (key.toLowerCase().includes('topenglish') || key.toLowerCase().includes('top_english'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(k => store.removeItem(k));
    });
  } catch (e) {
    console.warn("Legacy purge failed:", e);
  }
})();

// Dynamic Test Settings Sanitization: Ensure any cached test settings enforce at least 1 repetition
(function sanitizeRepetitionSettings() {
  try {
    if (typeof localStorage === 'undefined') return;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('topscore_test_settings_')) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && parsed.taskRepetitions && Number(parsed.taskRepetitions) < 1) {
            parsed.taskRepetitions = 1;
            localStorage.setItem(key, JSON.stringify(parsed));
          }
        }
      }
    }
  } catch (_) {}
})();

export function setStudentSession(data) {
  const session = {
    ...data,
    student_id: data.student_id,
    student_name: data.student_name,
    gender: data.gender || null,
    birth_date: data.birth_date || null,
    education_level: data.education_level || data.education || null,
    education: data.education || data.education_level || null,
    academic_history: data.academic_history || null,
    province: data.province || null,
    city: data.city || null,
    institution_id: data.institution_id || null,
    institution_name: data.institution_name || null,
    program_id: data.program_id,
    program_name: data.program_name,
    class_id: data.class_id || null,
    class_name: data.class_name || null,
    batch_id: data.batch_id || null,
    batch_name: data.batch_name || null,
    level_id: data.level_id || null,
    level_number: data.level_number || null,
    level_name: data.level_name || null,
    session_token: data.session_token || null,
    authenticated_at: data.authenticated_at || new Date().toISOString(),
  };
  const jsonStr = JSON.stringify(session);
  sessionStorage.setItem(SESSION_KEY, jsonStr);
  try {
    localStorage.setItem(SESSION_KEY, jsonStr);
    const inst = String(session.institution_name || '').trim().toUpperCase();
    if (inst === 'CEC' || inst === 'TOP') {
      const scopedKey = `${SESSION_KEY}_${inst}`;
      localStorage.setItem(scopedKey, jsonStr);
      sessionStorage.setItem(scopedKey, jsonStr);
    }
  } catch (_) {}
}

export function getStudentSession(forcedInst = null) {
  try {
    const inst = (forcedInst === 'CEC' || forcedInst === 'TOP')
      ? forcedInst
      : resolveActiveInstitutionContext();

    if (inst === 'CEC' || inst === 'TOP') {
      const scopedKey = `${SESSION_KEY}_${inst}`;
      let scopedRaw = sessionStorage.getItem(scopedKey) || localStorage.getItem(scopedKey);
      if (!scopedRaw) {
        const genericRaw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
        if (genericRaw) {
          const genericParsed = JSON.parse(genericRaw);
          if (genericParsed && String(genericParsed.institution_name || '').trim().toUpperCase() === inst) {
            scopedRaw = genericRaw;
            try { localStorage.setItem(scopedKey, genericRaw); } catch (_) {}
          }
        }
      }
      if (scopedRaw && !sessionStorage.getItem(scopedKey)) {
        try { sessionStorage.setItem(scopedKey, scopedRaw); } catch (_) {}
      }
      const parsed = scopedRaw ? JSON.parse(scopedRaw) : null;
      if (!parsed || !parsed.student_id) return null;
      if (String(parsed.institution_name || '').trim().toUpperCase() !== inst) return null;
      return parsed;
    }

    let raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) {
      const refStr = typeof document !== 'undefined' ? String(document.referrer || '').toLowerCase() : '';
      const refInst = refStr.includes('top-gate') ? 'TOP' : (refStr.includes('cec-gate') ? 'CEC' : '');
      const lockedInst = String(localStorage.getItem('topscore_locked_institution') || '').trim().toUpperCase();
      const candidates = [];
      if (refInst === 'CEC' || refInst === 'TOP') {
        candidates.push(`${SESSION_KEY}_${refInst}`);
      }
      if ((lockedInst === 'CEC' || lockedInst === 'TOP') && lockedInst !== refInst) {
        candidates.push(`${SESSION_KEY}_${lockedInst}`);
      }
      candidates.push(`${SESSION_KEY}_CEC`, `${SESSION_KEY}_TOP`);
      for (const ck of candidates) {
        const cRaw = sessionStorage.getItem(ck) || localStorage.getItem(ck);
        if (cRaw) {
          raw = cRaw;
          break;
        }
      }
    }
    if (raw && !sessionStorage.getItem(SESSION_KEY)) {
      try { sessionStorage.setItem(SESSION_KEY, raw); } catch (_) {}
    }
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && !parsed.student_id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearStudentSession(forcedInst = null) {
  const inst = (forcedInst === 'CEC' || forcedInst === 'TOP')
    ? forcedInst
    : resolveActiveInstitutionContext();

  if (inst === 'CEC' || inst === 'TOP') {
    const scopedKey = `${SESSION_KEY}_${inst}`;
    try { sessionStorage.removeItem(scopedKey); } catch (_) {}
    try { localStorage.removeItem(scopedKey); } catch (_) {}
    try {
      const genericRaw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      if (genericRaw) {
        const parsed = JSON.parse(genericRaw);
        if (parsed && String(parsed.institution_name || '').trim().toUpperCase() === inst) {
          sessionStorage.removeItem(SESSION_KEY);
          localStorage.removeItem(SESSION_KEY);
        }
      }
    } catch (_) {}
    return;
  }

  sessionStorage.removeItem(SESSION_KEY);
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(`${SESSION_KEY}_CEC`);
    localStorage.removeItem(`${SESSION_KEY}_TOP`);
    sessionStorage.removeItem(`${SESSION_KEY}_CEC`);
    sessionStorage.removeItem(`${SESSION_KEY}_TOP`);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('stu_photo_')) {
        localStorage.removeItem(k);
      }
    }
  } catch (_) {}
}

export function requireStudentSession(redirectTo = '/cec-gate.html') {
  const session = getStudentSession();
  if (!session) {
    const inst = resolveActiveInstitutionContext();
    let target = redirectTo;
    if (redirectTo === '/cec-gate.html') {
      if (inst === 'TOP') target = '/top-gate.html';
      else target = '/cec-gate.html';
    }
    window.location.href = target;
    return null;
  }
  return session;
}

export function generateSessionToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function handleRevokedStudentSession(message = 'Your account was logged in on another device. You have been logged out.', redirectTo = '/cec-gate.html') {
  const inst = resolveActiveInstitutionContext();
  const target = (redirectTo === '/cec-gate.html' && inst === 'TOP') ? '/top-gate.html' : redirectTo;
  clearStudentSession();
  try {
    sessionStorage.setItem('topscore_session_revoked_msg', message);
  } catch (_) {}
  if (typeof window !== 'undefined') {
    try {
      if (typeof window.showToast === 'function') window.showToast(message, 'warning');
    } catch (_) {}
    window.location.replace(target);
  }
}

// Admin & Tutor session
export function setAdminSession(data) {
  const payload = JSON.stringify({
    admin_id: data.admin_id || (data.role === 'tutor' ? 'tutor' : 'admin'),
    username: data.username || (data.role === 'tutor' ? 'tutor' : 'admin'),
    role: data.role || 'admin',
    authenticated_at: new Date().toISOString(),
  });
  try { sessionStorage.setItem(ADMIN_SESSION_KEY, payload); } catch (_) {}
  try { localStorage.setItem(ADMIN_SESSION_KEY, payload); } catch (_) {}
}

export function getAdminSession() {
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY) || localStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getAdminRole() {
  const session = getAdminSession();
  return session?.role || 'admin';
}

export function isTutorRole() {
  return getAdminRole() === 'tutor';
}

export function isAdminRole() {
  return getAdminRole() === 'admin';
}

export function clearAdminSession() {
  try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (_) {}
  try { localStorage.removeItem(ADMIN_SESSION_KEY); } catch (_) {}
}

// Tutor Desk session (scoped per institution: CEC or TOP)
const TUTOR_SESSION_KEY = 'topscore_tutor_session';

export function setTutorSession(data) {
  const inst = String(data.institution || 'CEC').toUpperCase();
  const payload = JSON.stringify({
    tutor_id: data.tutor_id,
    full_name: data.full_name,
    nickname: data.nickname || data.full_name,
    photo_url: data.photo_url || null,
    specialty: data.specialty || '',
    institution: inst,
    authenticated_at: data.authenticated_at || new Date().toISOString()
  });
  const scopedKey = `${TUTOR_SESSION_KEY}_${inst}`;
  try { sessionStorage.setItem(scopedKey, payload); } catch (_) {}
  try { localStorage.setItem(scopedKey, payload); } catch (_) {}
  try { sessionStorage.setItem(TUTOR_SESSION_KEY, payload); } catch (_) {}
  try { localStorage.setItem(TUTOR_SESSION_KEY, payload); } catch (_) {}
}

export function getTutorSession(requiredInstitution = null) {
  try {
    if (requiredInstitution) {
      const inst = String(requiredInstitution).toUpperCase();
      const scopedKey = `${TUTOR_SESSION_KEY}_${inst}`;
      const scopedRaw = sessionStorage.getItem(scopedKey) || localStorage.getItem(scopedKey);
      if (scopedRaw) {
        const parsedScoped = JSON.parse(scopedRaw);
        if (parsedScoped?.tutor_id) return parsedScoped;
      }
    }
    const raw = sessionStorage.getItem(TUTOR_SESSION_KEY) || localStorage.getItem(TUTOR_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.tutor_id) return null;
    if (requiredInstitution && String(parsed.institution || '').toUpperCase() !== String(requiredInstitution).toUpperCase()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearTutorSession(requiredInstitution = null) {
  if (requiredInstitution) {
    const inst = String(requiredInstitution).toUpperCase();
    const scopedKey = `${TUTOR_SESSION_KEY}_${inst}`;
    try { sessionStorage.removeItem(scopedKey); } catch (_) {}
    try { localStorage.removeItem(scopedKey); } catch (_) {}
    try {
      const raw = sessionStorage.getItem(TUTOR_SESSION_KEY) || localStorage.getItem(TUTOR_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (String(parsed?.institution || '').toUpperCase() === inst) {
          sessionStorage.removeItem(TUTOR_SESSION_KEY);
          localStorage.removeItem(TUTOR_SESSION_KEY);
        }
      }
    } catch (_) {}
    return;
  }
  try { sessionStorage.removeItem(TUTOR_SESSION_KEY); } catch (_) {}
  try { localStorage.removeItem(TUTOR_SESSION_KEY); } catch (_) {}
  try { sessionStorage.removeItem(`${TUTOR_SESSION_KEY}_CEC`); } catch (_) {}
  try { localStorage.removeItem(`${TUTOR_SESSION_KEY}_CEC`); } catch (_) {}
  try { sessionStorage.removeItem(`${TUTOR_SESSION_KEY}_TOP`); } catch (_) {}
  try { localStorage.removeItem(`${TUTOR_SESSION_KEY}_TOP`); } catch (_) {}
}

// ─── Global Master Edit Mode (AGENTS.md Rule 2.24) ───────────
const GLOBAL_EDIT_MODE_KEY = 'topscore_global_edit_mode';

export function getGlobalEditMode() {
  try {
    return localStorage.getItem(GLOBAL_EDIT_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setGlobalEditMode(active) {
  const bool = Boolean(active);
  try {
    localStorage.setItem(GLOBAL_EDIT_MODE_KEY, String(bool));
  } catch (_) {}

  if (typeof document !== 'undefined' && document.body) {
    if (bool) {
      document.body.classList.add('global-edit-mode-on');
      document.body.classList.remove('global-edit-mode-off');
    } else {
      document.body.classList.remove('global-edit-mode-on');
      document.body.classList.add('global-edit-mode-off');
    }
  }

  if (typeof window !== 'undefined') {
    window._globalEditMode = bool;
    if (!bool && window._manualInputState?.activeStudentIds?.size > 0) {
      window._manualInputState.activeStudentIds.clear();
      window._manualInputState.drafts = {};
      if (typeof window.renderAttendanceGridMatrix === 'function') {
        try { window.renderAttendanceGridMatrix(window._classAttendanceThemeFilter || 'ALL'); } catch (_) {}
      }
    }
    window.dispatchEvent(new CustomEvent('admin-edit-mode-changed', { detail: { active: bool } }));
  }
  return bool;
}

export function toggleGlobalEditMode() {
  return setGlobalEditMode(!getGlobalEditMode());
}

export function initGlobalEditMode() {
  const active = getGlobalEditMode();
  return setGlobalEditMode(active);
}

if (typeof window !== 'undefined') {
  window.getGlobalEditMode = getGlobalEditMode;
  window.setGlobalEditMode = setGlobalEditMode;
  window.toggleGlobalEditMode = toggleGlobalEditMode;
  window.initGlobalEditMode = initGlobalEditMode;

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('global-edit-mode-on')) {
      setGlobalEditMode(false);
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('#btn-safety-hud-exit')) {
      e.preventDefault();
      setGlobalEditMode(false);
    }
  });
}
