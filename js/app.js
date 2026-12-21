import {
  TOPSCORE_COLORS,
  getEvaluationColor,
  resolveDynamicTier,
  getDynamicScoreColor,
  calculateGrade,
  calculateGrade as getGrade,
  getGradeSymbol,
  GRADE_PALETTE,
  getGradeColor,
  getGradeColorByScore,
  getInvertedGradeColor,
  getScoreColor,
  getGradeTheme,
  formatGradeBadgeHtml,
  getAchievementStatus,
  isExam,
  isWeeklyExam,
  computeMilestoneExamMastery,
  TOPSCORE_QUAD_COLORS,
  DEFAULT_COLOR_SYSTEM,
  DEFAULT_INTERFACE_SYSTEM,
  applyGlobalColorSystem,
  loadAndApplyGlobalColorSystem,
  applyGlobalInterfaceSystem,
  loadAndApplyGlobalInterfaceSystem
} from './grading.js?v=20261202_v703';
import { getSvgIcon } from './svg-icons.js?v=20261114_01';

export {
  TOPSCORE_COLORS,
  TOPSCORE_QUAD_COLORS,
  DEFAULT_COLOR_SYSTEM,
  DEFAULT_INTERFACE_SYSTEM,
  applyGlobalColorSystem,
  loadAndApplyGlobalColorSystem,
  applyGlobalInterfaceSystem,
  loadAndApplyGlobalInterfaceSystem,
  getEvaluationColor,
  resolveDynamicTier,
  getDynamicScoreColor,
  calculateGrade,
  calculateGrade as getGrade,
  getGradeSymbol,
  GRADE_PALETTE,
  getGradeColor,
  getGradeColorByScore,
  getInvertedGradeColor,
  getScoreColor,
  getGradeTheme,
  formatGradeBadgeHtml,
  getAchievementStatus,
  isExam,
  isWeeklyExam,
  computeMilestoneExamMastery
};

if (typeof window !== 'undefined') {
  window.resolveDynamicTier = resolveDynamicTier;
  window.getDynamicScoreColor = getDynamicScoreColor;
  window.calculateGrade = calculateGrade;
  window.getGrade = calculateGrade;
  window.getGradeColorByScore = getGradeColorByScore;
  window.getInvertedGradeColor = getInvertedGradeColor;
  window.getGradeColor = getGradeColor;
  window.getGradeSymbol = getGradeSymbol;
  window.GRADE_PALETTE = GRADE_PALETTE;
  window.TOPSCORE_COLORS = TOPSCORE_COLORS;
  window.DEFAULT_COLOR_SYSTEM = DEFAULT_COLOR_SYSTEM;
  window.DEFAULT_INTERFACE_SYSTEM = DEFAULT_INTERFACE_SYSTEM;
  window.applyGlobalColorSystem = applyGlobalColorSystem;
  window.loadAndApplyGlobalColorSystem = loadAndApplyGlobalColorSystem;
  window.applyGlobalInterfaceSystem = applyGlobalInterfaceSystem;
  window.loadAndApplyGlobalInterfaceSystem = loadAndApplyGlobalInterfaceSystem;
  window.isExam = isExam;
  window.isWeeklyExam = isExam;
  window.computeMilestoneExamMastery = computeMilestoneExamMastery;
}


// TOPS CORE — Toast Notification System
let toastContainer = null;

function getContainer() {
  if (!toastContainer) {
    toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'toast-container';
      document.body.appendChild(toastContainer);
    }
  }
  return toastContainer;
}

/**
 * @param {string} message
 * @param {'success'|'error'|'info'|'warning'} type
 * @param {number} duration ms
 */
export function showToast(message, type = 'info', duration = 3000) {
  const icons = {
    success: getSvgIcon('check-circle', 14),
    error: getSvgIcon('alert-triangle', 14),
    info: getSvgIcon('activity', 14),
    warning: getSvgIcon('alert-triangle', 14)
  };
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span>${icons[type] || ''}</span><span>${message}</span>`;
  getContainer().appendChild(el);

  const remove = () => {
    el.classList.add('hiding');
    el.addEventListener('animationend', () => el.remove(), { once: true });
  };

  const timer = setTimeout(remove, duration);
  el.addEventListener('click', () => { clearTimeout(timer); remove(); });
}
if (typeof window !== 'undefined') {
  window.showToast = showToast;
}

export function getLoadingStateHtml(message = 'Loading...') {
  const safeMsg = typeof escapeHtml === 'function' ? escapeHtml(message || 'Loading...') : (message || 'Loading...');
  return `
    <div class="topscore-loading-center">
      <div class="spinner"></div>
      <p class="loading-text">${safeMsg}</p>
    </div>
  `;
}
if (typeof window !== 'undefined') {
  window.getLoadingStateHtml = getLoadingStateHtml;
}

// TOPS CORE — Loading overlay helpers
let _overlay = null;

export function showLoading(message = 'Loading…') {
  if (!_overlay) {
    _overlay = document.querySelector('.loading-overlay');
    if (!_overlay) {
      _overlay = document.createElement('div');
      _overlay.className = 'loading-overlay';
      document.body.appendChild(_overlay);
    }
  }
  _overlay.innerHTML = `
    <div class="spinner"></div>
    <p style="color:var(--clr-text-2);font-size:12px;">${message}</p>
  `;
  _overlay.style.display = 'flex';
}

export function hideLoading() {
  if (_overlay) {
    try { _overlay.style.display = 'none'; } catch(e) {}
    try { _overlay.remove(); } catch(e) {}
    _overlay = null;
  }
  try {
    document.querySelectorAll('.loading-overlay').forEach(el => {
      try { el.style.display = 'none'; } catch(e) {}
      try { el.remove(); } catch(e) {}
    });
  } catch(e) {}
}

export function updateLoadingProgress(percent, message = null) {
  if (!_overlay) return;
  
  let pbarContainer = _overlay.querySelector('.progress-container');
  if (!pbarContainer) {
    pbarContainer = document.createElement('div');
    pbarContainer.className = 'progress-container';
    pbarContainer.style = 'width:240px;height:8px;background:rgba(255,255,255,0.1);border-radius:4px;margin-top:10px;overflow:hidden;position:relative;';
    
    const pbarFill = document.createElement('div');
    pbarFill.className = 'progress-fill';
    pbarFill.style = 'height:100%;background:var(--clr-primary);width:0%;transition:width 0.2s ease;';
    
    pbarContainer.appendChild(pbarFill);
    _overlay.appendChild(pbarContainer);
  }
  
  const fill = pbarContainer.querySelector('.progress-fill');
  if (fill) fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  
  if (message) {
    const p = _overlay.querySelector('p');
    if (p) p.textContent = message;
  }
}

export function withTimeout(promise, ms, actionName = 'Operation') {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${actionName} timed out after ${ms/1000}s. Please check your network connection.`)), ms))
  ]);
}

// TOPS CORE — Scoring & Grade (client-display only, NOT authoritative)
// The authoritative calculation is in submit-Test Edge Function.

/** Escape HTML special characters */
export function fixMojibake(str) {
  if (!str) return str;
  // Use regex with unicode code points instead of literal bad characters
  const bad1 = new RegExp('\u00C3\u00A2\u20AC\u00A2', 'g');
  const bad2 = new RegExp('\u00E2\u20AC\u00A2', 'g');
  const bad3 = new RegExp('\u00C2\u00B7', 'g');
  const bad4 = new RegExp('\u00C3\u2014', 'g');
  const bad5 = new RegExp('\u00E2\u20AC\u201D', 'g');
  return String(str)
    .replace(bad1, '•')
    .replace(bad2, '•')
    .replace(bad3, '·')
    .replace(bad4, '×')
    .replace(bad5, '—');
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  str = fixMojibake(str);
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
export const escHtml = escapeHtml;
if (typeof window !== 'undefined') {
  window.escapeHtml = escapeHtml;
  window.escHtml = escapeHtml;
}


/** Format seconds to MM:SS */
export function formatTime(totalSeconds) {
  if (totalSeconds < 0) totalSeconds = 0;
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = (totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

/** Create DOM element with attributes */
export function el(tag, attrs = {}, children = []) {
  const elem = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') elem.className = v;
    else if (k.startsWith('data-')) elem.setAttribute(k, v);
    else elem[k] = v;
  }
  for (const child of children) {
    if (typeof child === 'string') elem.insertAdjacentHTML('beforeend', child);
    else if (child) elem.appendChild(child);
  }
  return elem;
}

/** Debounce utility */
export function debounce(fn, ms = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** Scroll a panel to top */
export function scrollTop(el) {
  if (el) el.scrollTop = 0;
}

/** Calculate whole-year age from an ISO/parseable birth date string */
export function calcAge(dobStr) {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

/** Trigger client-side file download from string content */
export function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Canonical tri-color CEC wordmark (C=Red #EF4444, E=Grade C Yellow #FACC15, C=Cyan #38BDF8) */
export function renderCecWordmarkHtml(extraClass = '') {
  const cls = extraClass ? ` ${extraClass}` : '';
  return `<span class="cec-wordmark${cls}" style="font-weight:var(--fw-strong);letter-spacing:0.04em;"><span class="cec-tri-c1" style="color:#ef4444;">C</span><span class="cec-tri-e" style="color:#facc15;">E</span><span class="cec-tri-c2" style="color:#38bdf8;">C</span></span>`;
}

/** Default polarity per institution (Both CEC & TOP default to Light Mode) */
export function getDefaultInstitutionTheme(institution) {
  return 'light';
}

/** Scoped localStorage key so CEC and TOP tabs never overwrite each other's theme */
export function getScopedThemeStorageKey(scope = 'student', institution = 'CEC') {
  const s = scope === 'tutor' ? 'tutor' : 'student';
  const inst = String(institution || '').trim().toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  return `topscore_${s}_theme_${inst}`;
}

/** Read optional ?theme=light|dark URL override (used by side-by-side phone-preview.html) */
export function getUrlThemeOverride() {
  if (typeof window === 'undefined') return null;
  try {
    const t = new URLSearchParams(window.location.search || '').get('theme');
    if (t === 'light' || t === 'dark') return t;
    if (t === 'navy') return 'dark';
  } catch (_) {}
  return null;
}

/** Read saved theme polarity ('dark' | 'light') for an institution & portal scope */
export function getSavedInstitutionTheme(scope = 'student', institution = 'CEC') {
  const urlTheme = getUrlThemeOverride();
  if (urlTheme) return urlTheme;
  const inst = String(institution || '').trim().toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  try {
    const raw = localStorage.getItem(getScopedThemeStorageKey(scope, inst));
    if (raw === 'light' || raw === 'dark') return raw;
    if (raw === 'navy') return 'dark';
  } catch (_) {}
  return getDefaultInstitutionTheme(inst);
}

/** Apply 2x2 institutional theme (CEC Black | TOP Navy) x (dark | light) */
export function applyInstitutionTheme(institution, modeOverride = null, scope = 'student') {
  if (typeof document === 'undefined') return 'dark';
  const inst = String(institution || '').trim().toUpperCase();
  if (inst !== 'CEC' && inst !== 'TOP') return 'dark';

  const normalizedOverride = modeOverride === 'navy' ? 'dark' : modeOverride;
  const mode = (normalizedOverride === 'light' || normalizedOverride === 'dark')
    ? normalizedOverride
    : getSavedInstitutionTheme(scope, inst);
  const isLight = mode === 'light';

  document.documentElement.setAttribute('data-institution', inst);
  document.documentElement.setAttribute('data-theme', mode);
  if (document.body) {
    document.body.setAttribute('data-institution', inst);
    document.body.setAttribute('data-theme', mode);
    document.body.classList.toggle('theme-light', isLight);
    document.body.classList.toggle('theme-dark', !isLight);
  }

  const topBannerEl = document.getElementById('top-institution-banner');
  if (topBannerEl) {
    topBannerEl.innerHTML = inst === 'CEC'
      ? `${renderCecWordmarkHtml()} <span style="color:#cccccc;font-weight:var(--fw-strong);margin-left:4px;">- English Courses</span>`
      : `<span style="color:#cccccc;font-weight:var(--fw-strong);letter-spacing:0.04em;">TOP</span> <span style="color:#cccccc;font-weight:var(--fw-strong);margin-left:4px;">- English Class with Mr. Top</span>`;
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', inst === 'TOP' ? '#131c31' : '#000000');
  }

  // Sync any Sun/Moon toggle icons on the page
  const pairs = [
    ['theme-icon-sun', 'theme-icon-moon'],
    ['tutor-theme-icon-sun', 'tutor-theme-icon-moon'],
  ];
  pairs.forEach(([sunId, moonId]) => {
    const sunEl = document.getElementById(sunId);
    const moonEl = document.getElementById(moonId);
    if (sunEl && moonEl) {
      sunEl.classList.toggle('hidden', isLight);
      moonEl.classList.toggle('hidden', !isLight);
    }
  });

  return mode;
}

/** Toggle dark/light polarity for a given portal scope & institution, persisting in localStorage */
export function toggleInstitutionTheme(scope = 'student', institution = null) {
  const inst = String(
    institution
    || (typeof document !== 'undefined' && document.documentElement.getAttribute('data-institution'))
    || 'CEC'
  ).trim().toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const current = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme'))
    || getSavedInstitutionTheme(scope, inst);
  const next = current === 'light' ? 'dark' : 'light';
  if (!getUrlThemeOverride()) {
    try {
      localStorage.setItem(getScopedThemeStorageKey(scope, inst), next);
    } catch (_) {}
  }
  applyInstitutionTheme(inst, next, scope);
  return next;
}


if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', function(event) {
    console.error('Unhandled Promise Rejection:', event.reason);
    if (typeof hideLoading === 'function') hideLoading();
    if (typeof showToast === 'function') {
      showToast('A background process failed. Your data is safe. Please refresh if the screen is stuck.', 'warning', 5000);
    }
  });
}

