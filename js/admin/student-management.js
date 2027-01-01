import { getStudentEnglishAreaDebtMap } from '../english-area-store.js?v=20270101_v735';
import {
  adminFetchAll,
  cleanStudentName,
  renderSmartStudentName,
  normalizeStudentNameForMatch,
  adminSoftDelete,
  clearAdminCache,
  adminInsert,
  adminUpdate,
  sha256,
  toShortLevel,
  labelAttemptRemedial,
  labelAttemptForgiven,
  labelAttemptNormal,
  adminApplyForgiven,
  getBatchScheduleConfig,
  ensureXlsxLoaded
} from '../api.js?v=20270101_v735';
import { getSupabase } from '../supabase.js?v=20270101_v735';
import { getGrade, showToast, showLoading, hideLoading, escapeHtml, getGradeColor, getGradeColorByScore, getDynamicScoreColor, TOPSCORE_COLORS, isWeeklyExam, isExam, computeMilestoneExamMastery, calculateGrade } from '../app.js?v=20270101_v735';
import { resolveDynamicTier, getCertificateComponentPredicate, getCertificatePredicateColor, isVocabularyClass } from '../grading.js?v=20270101_v735';
import { uploadStudentAvatar, generateAvatarDataUri, getBustedAvatarUrl, stripHonorific, mountPhotoCropper, getAvatarObjectPosition, hydrateAvatarFaceFocus } from '../utils/avatar-engine.js?v=20270101_v735';
import { DataGrid } from './datagrid.js?v=20270101_v735';
import { exportStudentDossier } from './dossier_export.js?v=20270101_v735';
import { isTutorRole } from '../session.js?v=20270101_v735';
import { getSvgIcon } from '../svg-icons.js?v=20270101_v735';
import {
  INDONESIA_REGIONS,
  PROVINCE_DISPLAY_MAP,
  formatProvinceName,
  formatCityDistrict,
  formatDistrictName,
  formatVillageName,
  getDefaultDistrictAndVillage,
  getDistrictsForCity,
  getVillagesForDistrict
} from '../indonesia-regions.js?v=20270101_v735';
import { getCertificatePredicate } from './exam-rules-engine.js?v=20270101_v735';
import { renderBatchAttendance, renderClassMeetingsAttendance } from './class-attendance.js?v=20270101_v735';
import { syncToSheets, normalizeAcademicSlotKey, upsertAcademicAssessmentToSupabase, deleteAcademicAssessmentFromSupabase } from '../sheets-sync.js?v=20270101_v735';

if (typeof window !== 'undefined') {
  window.exportStudentDossier = exportStudentDossier;
}

let studentGrid = null;

// ── Admin IndexedDB Student Photo Cache (0-Egress Repeat Visits) ──
const _ADMIN_PHOTO_DB_NAME = 'topscore_admin_photo_cache';
const _ADMIN_PHOTO_STORE = 'photos';
const _ADMIN_PHOTO_CACHE_EPOCH = '20261215_v1';
const _photoMemCache = new Map(); // id -> photo_url (string; '' means confirmed no photo)
let _photoIdbLoaded = false;
let _photoIdbLoadPromise = null;
const _photoHydrationInFlight = new Set();

function _openPhotoIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(_ADMIN_PHOTO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(_ADMIN_PHOTO_STORE)) {
        db.createObjectStore(_ADMIN_PHOTO_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function ensurePhotoCacheLoaded() {
  if (_photoIdbLoaded) return;
  if (_photoIdbLoadPromise) return _photoIdbLoadPromise;
  _photoIdbLoadPromise = (async () => {
    try {
      const db = await _openPhotoIdb();
      const storedEpoch = typeof localStorage !== 'undefined' ? localStorage.getItem('topscore_admin_photo_epoch') : '';
      if (storedEpoch !== _ADMIN_PHOTO_CACHE_EPOCH) {
        await new Promise((resolve) => {
          const tx = db.transaction(_ADMIN_PHOTO_STORE, 'readwrite');
          tx.objectStore(_ADMIN_PHOTO_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
        try { localStorage.setItem('topscore_admin_photo_epoch', _ADMIN_PHOTO_CACHE_EPOCH); } catch (_) {}
      } else {
        await new Promise((resolve) => {
          const tx = db.transaction(_ADMIN_PHOTO_STORE, 'readonly');
          const store = tx.objectStore(_ADMIN_PHOTO_STORE);
          const req = store.getAll();
          req.onsuccess = () => {
            (req.result || []).forEach((item) => {
              if (item && item.id) _photoMemCache.set(item.id, item.photo_url || '');
            });
            resolve();
          };
          req.onerror = () => resolve();
        });
      }
      db.close();
    } catch (_) {
      // Fallback gracefully to in-memory only
    } finally {
      _photoIdbLoaded = true;
    }
  })();
  return _photoIdbLoadPromise;
}

function getCachedStudentPhoto(studentId) {
  if (!studentId) return '';
  return _photoMemCache.get(studentId) || '';
}

async function setCachedStudentPhoto(studentId, photoUrl) {
  if (!studentId) return;
  const val = photoUrl || '';
  _photoMemCache.set(studentId, val);
  try {
    const db = await _openPhotoIdb();
    await new Promise((resolve) => {
      const tx = db.transaction(_ADMIN_PHOTO_STORE, 'readwrite');
      tx.objectStore(_ADMIN_PHOTO_STORE).put({ id: studentId, photo_url: val, updated_at: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch (_) {}
}

if (typeof window !== 'undefined') {
  window._onStudentAvatarImgError = function(imgEl) {
    if (!imgEl) return;
    if (imgEl.dataset.retryState === 'waiting') return;
    const targetUrl = imgEl.dataset.photoSrc || '';
    const fallback = imgEl.dataset.fallbackUri || '';
    const retry = parseInt(imgEl.dataset.retryCount || '0', 10) || 0;
    if (!targetUrl || targetUrl.startsWith('data:') || retry >= 2) {
      imgEl.onerror = null;
      imgEl.dataset.retryState = 'failed';
      if (fallback && imgEl.getAttribute('src') !== fallback) {
        imgEl.src = fallback;
      }
      return;
    }
    const nextRetry = retry + 1;
    imgEl.dataset.retryCount = String(nextRetry);
    imgEl.dataset.retryState = 'waiting';
    if (fallback && imgEl.getAttribute('src') !== fallback) {
      imgEl.src = fallback;
    }
    const delayMs = nextRetry === 1 ? 650 : 1800;
    setTimeout(() => {
      if (!imgEl.isConnected) return;
      imgEl.dataset.retryState = 'loading';
      imgEl.referrerPolicy = 'no-referrer';
      imgEl.src = targetUrl;
    }, delayMs);
  };
}

/**
 * Renders a student avatar <img> with no-referrer policy (prevents Google Drive 429)
 * and a safe SVG fallback URI with resilient retry on transient Drive throttling.
 */
if (typeof window !== 'undefined') {
  window._hydrateAdminAvatarFocus = (imgEl) => {
    if (imgEl) hydrateAvatarFaceFocus(imgEl);
  };
}

function renderStudentAvatarImg(photoUrl, name, gender, style, extraAttrs = '') {
  const fallbackUri = generateAvatarDataUri(name, gender);
  const srcUri = photoUrl || fallbackUri;
  const attrs = extraAttrs ? ` ${extraAttrs}` : '';
  const photoAttr = photoUrl ? ` data-photo-src="${escapeHtml(photoUrl)}"` : '';
  const hasObjPos = /object-position\s*:/i.test(String(style || ''));
  const focusPos = photoUrl ? getAvatarObjectPosition(photoUrl) : '50% 0%';
  const finalStyle = (!hasObjPos && photoUrl)
    ? `${style ? style.replace(/;?\s*$/, ';') : ''}object-position:${focusPos};`
    : (style || '');
  const loadAttr = photoUrl ? ' onload="window._hydrateAdminAvatarFocus && window._hydrateAdminAvatarFocus(this)"' : '';
  return `<img${attrs}${photoAttr} data-fallback-uri="${escapeHtml(fallbackUri)}" data-retry-count="0" src="${escapeHtml(srcUri)}" referrerpolicy="no-referrer"${loadAttr} onerror="window._onStudentAvatarImgError && window._onStudentAvatarImgError(this)" style="${finalStyle}" />`;
}

async function prefetchStudentPhotos(studentRows = []) {
  await ensurePhotoCacheLoaded();
  if (!Array.isArray(studentRows) || studentRows.length === 0) return;
  const toFetch = [];
  studentRows.forEach((s) => {
    if (!s || !s.id || s.deleted_at) return;
    const pStatus = s.photo_status;
    if (pStatus === 'none' || pStatus === 'unset' || pStatus === 'not_set') return;
    if (_photoHydrationInFlight.has(s.id)) return;
    if (_photoMemCache.has(s.id)) {
      const cached = _photoMemCache.get(s.id);
      if (cached || pStatus !== 'set') return; // Valid cached URL, or confirmed empty and still not_set
    }
    toFetch.push(s.id);
  });
  const uniqueIds = [...new Set(toFetch)];
  if (!uniqueIds.length) return;

  uniqueIds.forEach(id => _photoHydrationInFlight.add(id));
  try {
    const sb = await getSupabase();
    const CHUNK = 40;
    const chunks = [];
    for (let i = 0; i < uniqueIds.length; i += CHUNK) {
      chunks.push(uniqueIds.slice(i, i + CHUNK));
    }
    const chunkResults = await Promise.all(
      chunks.map(batchIds =>
        Promise.resolve(sb.from('students').select('id, photo_url').in('id', batchIds)).catch(() => ({ data: [] }))
      )
    );
    chunks.forEach((batchIds, idx) => {
      const data = chunkResults[idx]?.data || [];
      const foundIds = new Set();
      data.forEach((st) => {
        foundIds.add(st.id);
        setCachedStudentPhoto(st.id, st.photo_url || '');
      });
      batchIds.forEach((id) => {
        if (!foundIds.has(id) && !_photoMemCache.has(id)) {
          _photoMemCache.set(id, '');
        }
      });
    });
  } catch (err) {
    console.warn('Prefetch student photos skipped:', err?.message || err);
  } finally {
    uniqueIds.forEach(id => _photoHydrationInFlight.delete(id));
  }
}

async function hydrateVisibleStudentPhotos(container, rows = []) {
  if (!container) return;
  await ensurePhotoCacheLoaded();

  const imgs = Array.from(container.querySelectorAll('img[data-stu-pic-id]'));
  if (!imgs.length) return;

  const rowMap = new Map((rows || []).map(r => [r.id, r]));
  const missingIds = [];
  let cachedAssignIdx = 0;

  const applyPhotoUrlToImg = (imgEl, url, delayIdx = 0) => {
    if (!imgEl || !url) return;
    if (imgEl.dataset.photoSrc === url && (imgEl.getAttribute('src') === url || imgEl.dataset.retryState === 'waiting' || imgEl.dataset.retryState === 'failed')) {
      return;
    }
    const assign = () => {
      if (!imgEl.isConnected) return;
      imgEl.dataset.photoSrc = url;
      imgEl.dataset.retryCount = '0';
      imgEl.dataset.retryState = 'loading';
      imgEl.referrerPolicy = 'no-referrer';
      imgEl.src = url;
    };
    if (delayIdx > 0) {
      setTimeout(assign, Math.min(delayIdx * 25, 450));
    } else {
      assign();
    }
  };

  imgs.forEach((img) => {
    const sid = img.dataset.stuPicId;
    if (!sid) return;

    const row = rowMap.get(sid);
    const pStatus = row?.photo_status ?? row?._raw?.photo_status;

    if (_photoMemCache.has(sid)) {
      const cached = _photoMemCache.get(sid);
      if (cached) {
        applyPhotoUrlToImg(img, cached, cachedAssignIdx++);
        return;
      }
      // If cached empty '' BUT DB now reports photo_status === 'set', invalidate negative cache and re-fetch
      if (pStatus !== 'set') {
        return;
      }
    }

    // Only fetch from DB if photo_status === 'set' (or unknown/not yet marked) and not already in flight
    if (pStatus !== 'none' && pStatus !== 'unset' && pStatus !== 'not_set' && !_photoHydrationInFlight.has(sid)) {
      missingIds.push(sid);
    }
  });

  const uniqueMissing = [...new Set(missingIds)];
  if (!uniqueMissing.length) return;

  uniqueMissing.forEach(id => _photoHydrationInFlight.add(id));
  try {
    const sb = await getSupabase();
    const CHUNK = 40;
    let hydrateIdx = 0;
    const chunks = [];
    for (let i = 0; i < uniqueMissing.length; i += CHUNK) {
      chunks.push(uniqueMissing.slice(i, i + CHUNK));
    }
    const chunkResults = await Promise.all(
      chunks.map(batchIds =>
        Promise.resolve(sb.from('students').select('id, photo_url').in('id', batchIds)).catch(() => ({ data: [] }))
      )
    );
    chunks.forEach((batchIds, idx) => {
      const data = chunkResults[idx]?.data || [];
      const foundIds = new Set();
      data.forEach((st) => {
        foundIds.add(st.id);
        const url = st.photo_url || '';
        setCachedStudentPhoto(st.id, url);
        if (url) {
          container.querySelectorAll(`img[data-stu-pic-id="${st.id}"]`).forEach((imgEl) => {
            applyPhotoUrlToImg(imgEl, url, hydrateIdx++);
          });
        }
      });
      batchIds.forEach((id) => {
        if (!foundIds.has(id) && !_photoMemCache.has(id)) {
          _photoMemCache.set(id, '');
        }
      });
    });
  } catch (err) {
    console.warn('Visible student photo hydration skipped:', err?.message || err);
  } finally {
    uniqueMissing.forEach(id => _photoHydrationInFlight.delete(id));
  }
}

// escapeHtml / escHtml imported canonically


function calculateAgeFromBirthDate(birthDateStr) {
  if (!birthDateStr) return '—';
  try {
    const dob = new Date(birthDateStr);
    if (isNaN(dob.getTime())) return '—';
    const now = new Date();
    let age = now.getFullYear() - dob.getFullYear();
    const m = now.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) {
      age--;
    }
    return (age && age > 0) ? String(age) : '—';
  } catch {
    return '—';
  }
}

export function formatBirthDate(dob) {
  if (!dob) return '—';
  try {
    const d = new Date(dob);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (_) {
    return String(dob);
  }
}

export function formatDobEnglish(dob) {
  if (!dob) return '—';
  if (typeof dob === 'string' && (dob.includes('ᵀᴴ') || dob.includes('ˢᵀ') || dob.includes('<sup>'))) return dob;
  try {
    const d = new Date(dob);
    if (isNaN(d.getTime())) return String(dob);
    const day = d.getDate();
    const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
    let ord = 'TH';
    if (day === 1 || day === 21 || day === 31) ord = 'ST';
    else if (day === 2 || day === 22) ord = 'ND';
    else if (day === 3 || day === 23) ord = 'RD';
    return `${day}<sup>${ord}</sup> ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch (_) {
    return String(dob);
  }
}

export const EDUCATION_OPTIONS = [
  { value: 'kindergarten', label: 'Kindergarten' },
  { value: 'elementary', label: 'Elementary School' },
  { value: 'junior_high', label: 'Junior High School' },
  { value: 'senior_high', label: 'Senior High School' },
  { value: 'diploma', label: 'Diploma Degree' },
  { value: 'bachelor', label: "Bachelor's Degree" },
  { value: 'master', label: "Master's Degree" },
  { value: 'doctorate', label: 'Doctorate Degree' }
];

export function formatLastEducation(edu) {
  if (!edu) return '—';
  let raw = '';
  try {
    const parsed = typeof edu === 'string' ? JSON.parse(edu) : edu;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const last = parsed[parsed.length - 1];
      raw = last.level || last.institution || last.degree || '';
    } else if (typeof parsed === 'object' && parsed !== null) {
      raw = parsed.level || parsed.institution || parsed.degree || '';
    } else {
      raw = String(parsed);
    }
  } catch (_) {
    raw = String(edu);
  }

  raw = (raw || '').trim();
  if (!raw || raw === '—') return '—';

  // Normalize lowercased key without year
  const lower = raw.toLowerCase().replace(/\s*\(\d{4}\)/g, '').trim();

  // Formal English educational terminology
  if (lower === 'kindergarten' || lower === 'tk' || lower === 'paud' || lower.includes('kindergarten')) return 'Kindergarten';
  if (lower === 'elementary' || lower === 'sd' || lower === 'mi' || lower.includes('elementary')) return 'Elementary School';
  if (lower === 'junior_high' || lower === 'smp' || lower === 'mts' || lower.includes('junior')) return 'Junior High School';
  if (lower === 'senior_high' || lower === 'sma' || lower === 'smk' || lower === 'ma' || lower.includes('senior') || lower === 'high school') return 'Senior High School';
  if (lower === 'diploma' || lower.startsWith('d1') || lower.startsWith('d2') || lower.startsWith('d3') || lower.includes('diploma')) return 'Diploma Degree';
  if (lower === 'bachelor' || lower === 's1' || lower === 'd4' || lower.includes('bachelor')) return "Bachelor's Degree";
  if (lower === 'master' || lower === 's2' || lower.includes('master')) return "Master's Degree";
  if (lower === 'doctorate' || lower === 's3' || lower === 'phd' || lower.includes('doctorate')) return 'Doctorate Degree';

  // Strip any lingering (YYYY) year suffix if present
  return raw.replace(/\s*\(\d{4}\)/g, '').trim();
}

/**
 * Hierarchical sort comparator for student records:
 * 1. Active students on top, Inactive students at the bottom.
 * 2. Alphabetical ordering: Institution -> Program -> Batch -> Level -> Name.
 */
export function compareStudentsHierarchical(a, b) {
  const aActive = ((a._raw || a).is_active !== false) ? 1 : 0;
  const bActive = ((b._raw || b).is_active !== false) ? 1 : 0;
  if (aActive !== bActive) return bActive - aActive;

  const instA = (a.instName || '').trim();
  const instB = (b.instName || '').trim();
  const instCmp = instA.localeCompare(instB, undefined, { sensitivity: 'base', numeric: true });
  if (instCmp !== 0) return instCmp;

  const progA = (a.progName || '').trim();
  const progB = (b.progName || '').trim();
  const progCmp = progA.localeCompare(progB, undefined, { sensitivity: 'base', numeric: true });
  if (progCmp !== 0) return progCmp;

  const lvlA = (a.levelName || '').trim();
  const lvlB = (b.levelName || '').trim();
  const lvlCmp = lvlA.localeCompare(lvlB, undefined, { sensitivity: 'base', numeric: true });
  if (lvlCmp !== 0) return lvlCmp;

  const batchA = (a.batchName || '').trim();
  const batchB = (b.batchName || '').trim();
  const batchCmp = batchA.localeCompare(batchB, undefined, { sensitivity: 'base', numeric: true });
  if (batchCmp !== 0) return batchCmp;

  const nameA = stripHonorific(a.displayName || a.name || a.sortName || '');
  const nameB = stripHonorific(b.displayName || b.name || b.sortName || '');
  return nameA.localeCompare(nameB, undefined, { sensitivity: 'base', numeric: true });
}

function normalizeSheetsGradeRow(row) {
  if (!row || row.percentage != null || row.raw_score == null) return row;
  const subj = row.subject_code;
  const tgt = row.target_score || (subj === 'STORYTELLING' ? 5 : (subj === 'GFS' ? 20 : ((subj === 'SPEAKING' || subj === 'PRONUNCIATION') ? 25 : 100)));
  return {
    ...row,
    target_score: tgt,
    percentage: tgt > 0 ? Math.min(100, Math.round((Number(row.raw_score) / tgt) * 10000) / 100) : Number(row.raw_score)
  };
}

export async function renderStudents(area, options = {}) {
  window._rerenderBatchAttendanceFast = null;
  if (area && !area.innerHTML.trim()) {
    const getLoading = typeof window.getLoadingStateHtml === 'function' ? window.getLoadingStateHtml : () => '<div class="topscore-loading-center"><div class="spinner"></div><p class="loading-text">Loading students...</p></div>';
    area.innerHTML = getLoading('Loading students...');
  }
  const isAlumniPanel = Boolean(options?.isAlumniPanel || window._isAlumniMainPanel || window._currentSection === 'alumni' || (typeof window !== 'undefined' && window.location.hash.startsWith('#alumni')));
  if (isAlumniPanel) {
    window._isAlumniMainPanel = true;
  }
  window.renderStudents = (targetArea, opts) => renderStudents(targetArea || area || document.getElementById('admin-content-area'), opts || { isAlumniPanel });
  // 1. Resolve Master / Catalog References (Ultra-lean in-memory cache hit)
  const [allLevels, allPrograms, allBatches, allTests, allClasses] = await Promise.all([
    adminFetchAll('levels', 'id, name, level_number'),
    adminFetchAll('programs', 'id, name, institution_id, is_active'),
    adminFetchAll('batches', 'id, name, program_id, is_active, current_level_id'),
    adminFetchAll('tests', 'id, title, test_type, test_subtype, shell_code, payload, display_order, category, status, level_id, class_id, program_id, institution_id, levels(name, level_number)').catch(() => []),
    adminFetchAll('classes', 'id, code, name, program_id, institution_id, is_active').catch(() => [])
  ]);

  const levelsMap = new Map();
  (allLevels || []).forEach(l => levelsMap.set(l.id, l));

  const testsMap = new Map((allTests || []).map(a => [a.id, a]));

  // Classes map: id → class object (only active classes)
  const classesMap = new Map((allClasses || []).filter(c => c.is_active !== false).map(c => [c.id, c]));
  const allClassesMap = new Map((allClasses || []).map(c => [c.id, c]));

  /**
   * Authoritative Exclusion Guard (CEC Step Promotion & Grade SSOT):
   * Basic English (1st Step) and GFS / Grammar for Speaking (2nd Step)
   * do NOT count toward Step Average (AVG), Final Grade, or CEC Step Promotion eligibility.
   */
  function isExcludedFromCecPromotion(test, clsMap = allClassesMap) {
    if (!test) return false;
    const cls = test.class_id ? clsMap.get(test.class_id) : null;
    const classCode = String(cls?.code || '').toUpperCase();
    const className = String(cls?.name || '').toLowerCase();
    const shell = String(test.shell_code || test.payload?.shell_code || '').toUpperCase();
    const subtype = String(test.test_subtype || '').toUpperCase();
    const title = String(test.title || '').toLowerCase();

    const isBasic = /(^|-)1?BASIC$|(^|-)BSC(-|$)/i.test(classCode)
      || /(^|-)1?BSC(-|$)|BASIC_ENGLISH/i.test(shell)
      || subtype.includes('BASIC_ENGLISH')
      || /basic\s*english/i.test(className)
      || /basic\s*english/i.test(title);

    const isGfs = /(^|-)2?G(F|FOR)S$/i.test(classCode)
      || /(^|-)2?GFS(-|$)/i.test(shell)
      || subtype.includes('GFS')
      || /grammar\s*for\s*speaking|\bgfs\b/i.test(className)
      || /grammar\s*for\s*speaking|\bgfs\b/i.test(title);

    return isBasic || isGfs;
  }

  function isPublishedActiveExam(test, clsMap = allClassesMap) {
    if (!test || !isWeeklyExam(test)) return false;
    const st = String(test.status || 'PUBLISHED').toUpperCase();
    if (st !== 'PUBLISHED') return false;
    if (test.class_id) {
      const cls = clsMap.get(test.class_id);
      if (cls && cls.is_active === false) return false;
    }
    return true;
  }

  // Pre-build: tests grouped by class_id
  const testsByClass = new Map();
  (allTests || []).forEach(t => {
    if (!t.class_id) return;
    if (!testsByClass.has(t.class_id)) testsByClass.set(t.class_id, []);
    testsByClass.get(t.class_id).push(t);
  });

  // 1 Program 1 Table: Dynamic Active Programs (Auto-show when active, auto-hide when inactive)
  const activeTenantPre = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
  const activePrograms = (allPrograms || []).filter(p => {
    if (p.is_active === false) return false;
    if ((activeTenantPre === 'CEC' || activeTenantPre === 'TOP') && typeof window.isProgramInTenant === 'function') {
      return window.isProgramInTenant(p.name, p.institution_id, activeTenantPre);
    }
    return true;
  });
  activePrograms.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  // Ensure active batch is selected (from memory or localStorage) and belongs to activeTenantPre
  if (!window._filterBatchId) {
    const savedBatchId = localStorage.getItem('topscore_selected_batch_id');
    const isValidSaved = savedBatchId && (allBatches || []).some(b => b.id === savedBatchId);
    if (isValidSaved) {
      window._filterBatchId = savedBatchId;
    }
  }

  // If filtered by batch, auto-detect program and reject cross-tenant batch
  if (window._filterBatchId && allBatches) {
    const matchedBatch = allBatches.find(b => b.id === window._filterBatchId);
    if (matchedBatch && matchedBatch.program_id) {
      if (activePrograms.some(p => p.id === matchedBatch.program_id)) {
        window._filterProgramId = matchedBatch.program_id;
      } else {
        window._filterBatchId = null;
        window._filterBatchName = null;
        window._filterProgramId = null;
      }
    }
  }

  // Ensure current active program is selected (defaults to selected or 1st active program in activeTenantPre)
  let currentProgram = activePrograms.find(p => p.id === window._filterProgramId);
  if (!currentProgram && activePrograms.length > 0) {
    const savedProgId = localStorage.getItem('topscore_selected_program_id');
    currentProgram = activePrograms.find(p => p.id === savedProgId) || activePrograms[0];
    window._filterProgramId = currentProgram.id;
  }
  const currentProgramId = currentProgram ? currentProgram.id : null;
  window._selectedProgramName = currentProgram ? currentProgram.name : '';
  if (currentProgramId) {
    try {
      localStorage.setItem('topscore_selected_program_id', currentProgramId);
      localStorage.setItem('topscore_selected_program_name', window._selectedProgramName);
    } catch(e) {}
  }

  const _selectedAlumniBatchObj = (isAlumniPanel && window._alumniFilterBatchId && window._alumniFilterBatchId !== 'all' && allBatches)
    ? allBatches.find(b => b.id === window._alumniFilterBatchId)
    : null;
  const _selectedAlumniProgObj = _selectedAlumniBatchObj && allPrograms
    ? allPrograms.find(p => p.id === _selectedAlumniBatchObj.program_id)
    : null;

  const isCampProgram = Boolean(
    (currentProgram && (/camp/i.test(currentProgram.name || '') || (currentProgram.code && /camp/i.test(currentProgram.code)))) ||
    (_selectedAlumniProgObj && (/camp/i.test(_selectedAlumniProgObj.name || '') || (_selectedAlumniProgObj.code && /camp/i.test(_selectedAlumniProgObj.code)))) ||
    (/camp/i.test(window._selectedProgramName || '')) ||
    (allBatches && allBatches.find(b => b.id === window._filterBatchId && /camp/i.test(b.name || '')))
  );

  // If still no batch selected, pick the first active batch of the active program
  if (!window._filterBatchId && currentProgramId && allBatches) {
    const firstActiveBatch = allBatches.find(b => b.program_id === currentProgramId && b.is_active !== false && !b.deleted_at);
    if (firstActiveBatch) {
      window._filterBatchId = firstActiveBatch.id;
      window._filterBatchName = firstActiveBatch.name;
      try {
        localStorage.setItem('topscore_selected_batch_id', firstActiveBatch.id);
      } catch(_) {}
    }
  }

  // 2. Scoped Student Fetch (Filtered strictly by current active program, or all programs if in Alumni main panel)
  // OPTIMIZATION: Exclude heavy base64 photo_url from bulk list queries (~85% egress reduction)
  // Photos are fetched on-demand strictly when opening student profile, dossier, or edit modal
  const studentFilters = isAlumniPanel ? {} : (currentProgramId ? { program_id: currentProgramId } : {});
  const rawData = await adminFetchAll(
    'students',
    'id, nis, name, nickname, pin, pin_hash, gender, birth_date, birthplace, religion, education, province, city, district, village, photo_status, is_active, program_status, created_at, deleted_at, level_id, batch_id, program_id, institution_id, is_repeat, original_batch_id, programs!program_id(name, is_active), institutions!institution_id(name, is_active), batches!batch_id(name, is_active, current_level_id), original_batches:batches!original_batch_id(name)',
    studentFilters
  );

  const activeBatchFilterId = isAlumniPanel
    ? (window._alumniFilterBatchId && window._alumniFilterBatchId !== 'all' ? window._alumniFilterBatchId : null)
    : (window._filterBatchId && window._filterBatchId !== 'ALL' ? window._filterBatchId : null);
  const activeCohortRows = (rawData || []).filter(s => {
    if (s.deleted_at) return false;
    if (activeBatchFilterId) return s.batch_id === activeBatchFilterId;
    if (isAlumniPanel) {
      return (s.batches ? s.batches.is_active === false : false)
        || ['ALUMNI', 'GRADUATED', 'COMPLETED', 'PROGRAM_COMPLETED'].includes((s.program_status || '').toUpperCase());
    }
    return true;
  });
  const studentIds = activeCohortRows.map(s => s.id);

  // Helper: Chunked cohort fetching to prevent massive unconstrained scans while respecting Supabase URL length
  async function fetchInStudentChunks(table, select) {
    if (!studentIds || studentIds.length === 0) return [];
    const CHUNK_SIZE = 80;
    if (studentIds.length <= CHUNK_SIZE) {
      return adminFetchAll(table, select, { student_id: studentIds }).catch(() => []);
    }
    const chunks = [];
    for (let i = 0; i < studentIds.length; i += CHUNK_SIZE) {
      chunks.push(studentIds.slice(i, i + CHUNK_SIZE));
    }
    const chunkPromises = chunks.map(chunk =>
      adminFetchAll(table, select, { student_id: chunk }).catch(() => [])
    );
    const chunkArrays = await Promise.all(chunkPromises);
    return chunkArrays.flat();
  }

  // 3. Scoped Attempts, Progress & Active-Cohort Photo Prefetch in parallel
  const prefetchPhotoRows = activeCohortRows;
  let allAttempts = [];
  let allProgress = [];
  let allAcademicGrades = [];
  let allSupabaseAcademic = [];
  let allFinalExams = [];
  let finesDebtMap = new Map();
  if (studentIds.length > 0) {
    const grpMap = new Map();
    activeCohortRows.forEach(st => {
      const inst = String(st.institutions?.code || st.institutions?.name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
      const prog = st.programs?.name || (inst === 'CEC' ? 'Camp' : 'General');
      const batch = st.batches?.name || '';
      if (!batch) return;
      const k = `${inst}::${prog}::${batch}`;
      if (!grpMap.has(k)) grpMap.set(k, { institution: inst, program: prog, batch, studentIds: [] });
      grpMap.get(k).studentIds.push(st.id);
    });
    const batchGroups = Array.from(grpMap.values());
    const shouldPrefetchSheetsGrades = batchGroups.length > 0 && batchGroups.length <= 3;

    // Supabase-First Non-Blocking Render: do not stall #students 3-4s waiting for Google Apps Script.
    const [attRes, progRes, sbSaaRes, sfeRes, sheetsDebtMap] = await Promise.all([
      fetchInStudentChunks(
        'attempts',
        'id, student_id, test_id, status, score, total_questions, percentage, effective_score, created_at, is_remedial_unlocked, is_forgiven, forgiven_reason, forgiven_by, forgiven_at, is_remedial, tests(test_type, title, class_id)'
      ),
      fetchInStudentChunks(
        'progress',
        'id, student_id, class_id, unlocked_level, highest_score'
      ),
      fetchInStudentChunks(
        'student_academic_assessments',
        'student_id, step_level, subject_code, assessment_key, raw_score, target_score, percentage'
      ),
      fetchInStudentChunks(
        'student_final_examinations',
        'id, student_id, batch_id, exam_date, examiner_name, examiner_fluency, examiner_pronunciation, examiner_idea, examiner_grammar, examiner_total, tutor_name, tutor_fluency, tutor_pronunciation, tutor_grammar, tutor_comprehension, tutor_total, practice_score, practice_predicate, speaking_score, speaking_predicate, vocab_score, vocab_predicate, pronunciation_score, pronunciation_predicate, grammar_score, grammar_predicate, final_score, certificate_predicate, certificate_nis, certificate_month, certificate_year, status, notes'
      ),
      getStudentEnglishAreaDebtMap(),
      prefetchStudentPhotos(prefetchPhotoRows).catch(() => {})
    ]);
    if (shouldPrefetchSheetsGrades || (batchGroups.length > 0 && (!sbSaaRes || sbSaaRes.length === 0))) {
      // Warm Google Sheets cache in background without blocking initial page render
      syncToSheets('getGrades', { batchGroups, studentIds, allSteps: true }).catch(() => null);
    }
    let saaRes = [];
    allAttempts = attRes || [];
    allProgress = progRes || [];
    allAcademicGrades = saaRes || [];
    allSupabaseAcademic = sbSaaRes || [];
    allFinalExams = sfeRes || [];
    finesDebtMap = sheetsDebtMap || new Map();
  }

  const normalizeSlotKey = (rawKey, subjectCode = '') => {
    const k = String(rawKey || '').trim().toUpperCase();
    const subj = String(subjectCode || '').trim().toUpperCase();
    const isPeriodicUSubj = ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(subj);
    if (k === 'U1') return 'EX1';
    if (k === 'U2') return 'EX2';
    if (k === 'U3') return 'EX3';
    // Prevent legacy weekly W1..W4 (1-5 rubric) from colliding with Periodic Exams U1..U3
    if (!isPeriodicUSubj) {
      if (k === 'W1') return 'EX1';
      if (k === 'W2') return 'EX2';
      if (k === 'W3') return 'EX3';
      if (k === 'W4') return 'EX4';
    }
    return k;
  };
  const isLegacyStep3VocabRubric = (item) => (
    Number(item?.step_level) === 3 &&
    String(item?.subject_code || '').trim().toUpperCase() === 'VOCABULARY' &&
    /^W[1-4]$/i.test(String(item?.exam_key || item?.assessment_key || '').trim()) &&
    item?.target_score != null &&
    Number(item.target_score) <= 6
  );
  const academicByStudent = new Map();
  (allAcademicGrades || []).forEach(item => {
    if (!item.student_id || isLegacyStep3VocabRubric(item)) return;
    if (!academicByStudent.has(item.student_id)) academicByStudent.set(item.student_id, new Map());
    const sMap = academicByStudent.get(item.student_id);
    const normKey = normalizeSlotKey(item.exam_key, item.subject_code);
    const itemKey = `${item.step_level}:${item.subject_code}:${normKey}`;
    sMap.set(itemKey, item);
  });
  (allSupabaseAcademic || []).forEach(item => {
    if (!item.student_id || isLegacyStep3VocabRubric(item)) return;
    if (!academicByStudent.has(item.student_id)) academicByStudent.set(item.student_id, new Map());
    const sMap = academicByStudent.get(item.student_id);
    const normKey = normalizeSlotKey(item.assessment_key, item.subject_code);
    const itemKey = `${item.step_level}:${item.subject_code}:${normKey}`;
    sMap.set(itemKey, normalizeSheetsGradeRow({
      ...item,
      exam_key: normKey || item.assessment_key
    }));
  });

  const finalExamsByStudent = new Map();
  (allFinalExams || []).forEach(fe => {
    if (fe.student_id) finalExamsByStudent.set(fe.student_id, fe);
  });

  const attemptsByStudent = new Map();
  (allAttempts || []).forEach(att => {
    if (!att.student_id) return;
    if (!attemptsByStudent.has(att.student_id)) attemptsByStudent.set(att.student_id, []);
    attemptsByStudent.get(att.student_id).push(att);
  });

  // Detect duplicate students within the same class (normalized by stripping honorifics & whitespace)
  const dupMap = new Map();
  (rawData || []).forEach(s => {
    if (s.deleted_at) return;
    const norm = normalizeStudentNameForMatch(s.name);
    const key = `${s.program_id}::${norm}`;
    if (!dupMap.has(key)) dupMap.set(key, []);
    dupMap.get(key).push(s);
  });
  const duplicateGroups = Array.from(dupMap.values()).filter(g => g.length > 1);
  const totalDuplicates = duplicateGroups.reduce((acc, g) => acc + (g.length - 1), 0);

  // Format data for DataGrid
  const gridData = (rawData || []).filter(s => {
    if (s.deleted_at) return false;
    return true;
  }).map(s => {
    const studentAttempts = attemptsByStudent.get(s.id) || [];
    const validStatuses = ['submitted', 'auto_submitted', 'evaluated', 'graded'];

    // Map curriculum assignments & level-centric tests (Rule 2.5 & 2.7)
    const studentBatch = (allBatches || []).find(b => b.id === s.batch_id);
    const studentLevelId = s.level_id || studentBatch?.current_level_id;
    const levelAssesIds = studentLevelId ? (allTests || []).filter(a => {
      if (a.level_id !== studentLevelId) return false;
      const tProg = a.program_id || classesMap.get(a.class_id)?.program_id;
      return !tProg || !s.program_id || tProg === s.program_id;
    }).map(a => a.id) : [];
    const assignedAssesIds = new Set(levelAssesIds);
    const totalAssigned = assignedAssesIds.size || 40;

    const sAttemptsByAsm = new Map();
    studentAttempts.forEach(att => {
      const asmId = att.test_id || att.Test_id;
      if (!asmId) return;
      if (!sAttemptsByAsm.has(asmId)) sAttemptsByAsm.set(asmId, []);
      sAttemptsByAsm.get(asmId).push(att);
    });

    let completedAssignedCount = 0;
    let inProgressCount = 0;
    const studentDetails = [];

    assignedAssesIds.forEach(testId => {
      const test = testsMap.get(testId);
      if (!test) return;

      const asmAtts = sAttemptsByAsm.get(testId) || [];
      const isCompleted = asmAtts.some(att => {
        const st = String(att.status || '').toLowerCase();
        return validStatuses.includes(st);
      });
      const isInProgress = !isCompleted && asmAtts.some(att => {
        const st = String(att.status || '').toLowerCase();
        return st === 'in_progress';
      });

      if (isCompleted) completedAssignedCount++;
      else if (isInProgress) inProgressCount++;

      let bestScore = null;
      let bestPct = null;
      let bestAttempt = null;
      if (isCompleted) {
        asmAtts.forEach(att => {
          const st = String(att.status || '').toLowerCase();
          if (validStatuses.includes(st)) {
            const sc = Number(att.score ?? 0);
            const tq = Number(att.total_questions || att.max_score || 10);
            const rawPct = att.percentage != null ? Number(att.percentage) : (tq > 0 ? (sc / tq) * 100 : 0);
            const isRem = Boolean(att.is_remedial_unlocked);
            const maxRemPts = tq * 0.6;
            const effScore = isRem ? Math.min(sc, maxRemPts) : sc;
            const effPct = isRem ? Math.min(rawPct, 60.0) : (att.effective_score != null ? Number(att.effective_score) : rawPct);
            if (bestPct === null || effScore > (bestScore ?? -1) || (effScore === bestScore && effPct > bestPct)) {
              bestScore = effScore;
              bestPct = Math.round(effPct);
              bestAttempt = att;
            }
          }
        });
      }

      const isExam = isWeeklyExam(test);
      studentDetails.push({
        testId,
        testTitle: test.title,
        shellCode: test.shell_code || test.payload?.shell_code || '',
        isExam,
        levelNumber: test.levels?.level_number || 1,
        levelName: test.levels?.name || 'Unknown',
        is_completed: isCompleted,
        is_in_progress: isInProgress,
        bestScore,
        bestPct,
        attemptId: bestAttempt?.id || null,
        is_remedial_unlocked: Boolean(bestAttempt?.is_remedial_unlocked || bestAttempt?.is_remedial),
        is_forgiven: Boolean(bestAttempt?.is_forgiven),
        forgiven_reason: bestAttempt?.forgiven_reason || null,
        forgiven_by: bestAttempt?.forgiven_by || null,
        forgiven_at: bestAttempt?.forgiven_at || null
      });
    });

    studentDetails.sort((a, b) => {
      if (a.levelNumber !== b.levelNumber) return a.levelNumber - b.levelNumber;
      return (a.testTitle || '').localeCompare(b.testTitle || '');
    });

    // Group valid attempts by test_id and find highest score (Rule 2.7 & 2.8)
    const bestByAsm = new Map();
    studentAttempts.forEach(a => {
      const st = String(a.status || '').toLowerCase();
      if (!validStatuses.includes(st)) return;
      const asmId = a.test_id || a.Test_id;
      if (!asmId) return;

      const sc = Number(a.score ?? 0);
      const tq = Number(a.total_questions || a.max_score || 10);
      const rawPct = a.percentage != null ? Number(a.percentage) : (tq > 0 ? (sc / tq) * 100 : 0);
      const isRem = Boolean(a.is_remedial_unlocked || a.is_remedial);
      const maxRemPts = tq * 0.6;
      const effPoints = isRem ? Math.min(sc, maxRemPts) : sc;
      const effPct = isRem ? Math.min(rawPct, 60.0) : (a.effective_score != null ? Number(a.effective_score) : rawPct);

      if (!bestByAsm.has(asmId)) {
        bestByAsm.set(asmId, { score: effPoints, totalQuestions: tq, percentage: effPct, attempt: a });
      } else {
        const existing = bestByAsm.get(asmId);
        const aDate = new Date(a.submitted_at || a.created_at || 0).getTime();
        const exDate = new Date(existing.attempt?.submitted_at || existing.attempt?.created_at || 0).getTime();
        if (effPoints > existing.score) {
          bestByAsm.set(asmId, { score: effPoints, totalQuestions: tq, percentage: effPct, attempt: a });
        } else if (effPoints === existing.score && effPct > existing.percentage) {
          bestByAsm.set(asmId, { score: effPoints, totalQuestions: tq, percentage: effPct, attempt: a });
        } else if (effPoints === existing.score && aDate > exDate) {
          bestByAsm.set(asmId, { score: effPoints, totalQuestions: tq, percentage: effPct, attempt: a });
        }
      }
    });

    const completedTestsCount = completedAssignedCount;
    const completionPct = totalAssigned > 0 ? Math.min(100, Math.round((completedTestsCount / totalAssigned) * 100)) : 0;
    const latestAttempt = studentAttempts.sort((a,b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0];

    // Determine Student Level Number and Alumni status
    const studentLvlObj = levelsMap.get(studentLevelId);
    const studentLevelNum = studentLvlObj?.level_number != null ? studentLvlObj.level_number : 1;
    const isLevelX = studentLevelNum === 99
      || (studentLvlObj?.name || '').toUpperCase() === 'X'
      || (studentLvlObj?.name || '').toLowerCase() === 'alumni'
      || (s.levelName && (s.levelName.toUpperCase() === 'X' || s.levelName.toLowerCase() === 'alumni'));

    const isNonLevel = studentLevelNum === 0
      || (studentLvlObj?.name || '').toLowerCase() === 'non-level'
      || (studentLvlObj?.name || '').toLowerCase() === 'general';

    const isAlumni = isLevelX
      || (s.program_status || '').toUpperCase() === 'ALUMNI'
      || (s.program_status || '').toUpperCase() === 'GRADUATED'
      || (s.program_status || '').toUpperCase() === 'COMPLETED'
      || (s.program_status || '').toUpperCase() === 'PROGRAM_COMPLETED';

    const isCecTenant = !isNonLevel && (
      String(s.institutions?.name || '').toUpperCase().includes('CEC')
      || String(s.institutions?.name || '').toUpperCase().includes('CAKE')
      || /camp/i.test(s.programs?.name || s.batches?.name || '')
    );

    // Authoritative Milestone Progression Engine (Rule 2.4.1, 2.7, 2.8 & 2.10)
    // Basic English (1st Step) and GFS (2nd Step) are excluded from CEC grade averages and step promotion.
    const studentLevelExams = (allTests || []).filter(a => {
      if (studentLevelId && a.level_id && a.level_id !== studentLevelId) return false;
      const tProg = a.program_id || classesMap.get(a.class_id)?.program_id;
      if (tProg && s.program_id && tProg !== s.program_id) return false;
      if (!isPublishedActiveExam(a)) return false;
      if (isCecTenant && isExcludedFromCecPromotion(a)) return false;
      return true;
    });

    const examMapById = new Map(studentLevelExams.map(t => [t.id, t]));
    const studentExamEntries = [];
    studentLevelExams.forEach(examTest => {
      const best = bestByAsm.get(examTest.id);
      if (best) {
        studentExamEntries.push({
          test: examTest,
          effPoints: best.score,
          effPct: best.percentage,
          totalQ: best.totalQuestions
        });
      }
    });

    // Also include any other eligible exam attempts from bestByAsm not in studentLevelExams
    bestByAsm.forEach((best, asmId) => {
      if (!examMapById.has(asmId)) {
        const tObj = testsMap.get(asmId);
        if (tObj && isPublishedActiveExam(tObj) && !(isCecTenant && isExcludedFromCecPromotion(tObj))) {
          studentExamEntries.push({
            test: tObj,
            effPoints: best.score,
            effPct: best.percentage,
            totalQ: best.totalQuestions
          });
          examMapById.set(asmId, tObj);
        }
      }
    });

    const hasRemedial = Array.from(bestByAsm.values()).some(b => Boolean(b.attempt?.is_remedial_unlocked || b.attempt?.is_remedial));
    const hasForgiven = Array.from(bestByAsm.values()).some(b => Boolean(b.attempt?.is_forgiven));

    // Find all published exams required for student's current active level (excluding Basic English & GFS in CEC)
    const currentLevelExams = (allTests || []).filter(t => {
      const matchLvl = (studentLevelId && t.level_id === studentLevelId) || (t.levels?.level_number === studentLevelNum);
      const tProg = t.program_id || classesMap.get(t.class_id)?.program_id;
      const matchProg = !tProg || !s.program_id || tProg === s.program_id;
      if (!matchLvl || !matchProg || !isPublishedActiveExam(t)) return false;
      if (isCecTenant && isExcludedFromCecPromotion(t)) return false;
      return true;
    });

    let allCurrentExamsPassed = currentLevelExams.length > 0;
    let passedCurrentExamsCount = 0;
    const missingOrFailedExams = [];
    currentLevelExams.forEach(ex => {
      const exLabel = ex.shell_code ? `${ex.shell_code} (${ex.title})` : (ex.title || 'Exam');
      const minPass = Number(ex.payload?.min_score || ex.payload?.minimum_required_score || 60);
      const exCls = classesMap.get(ex.class_id);
      const isVocabEx = typeof isVocabularyClass === 'function'
        ? isVocabularyClass(exCls || ex)
        : /vocab|vcb/i.test(`${exCls?.name || ''} ${exCls?.code || ''} ${ex.shell_code || ''} ${ex.title || ''}`);
      const exAtts = (sAttemptsByAsm.get(ex.id) || []).filter(a => validStatuses.includes(String(a.status || '').toLowerCase()));
      const hasSectionTags = exAtts.some(a => /\[SECTION:\s*(WORDS|PHRASES)\]/i.test(String(a.forgiven_reason || '')));
      const tcMatch = String(ex.payload?.theme_code || (String(ex.shell_code || '').match(/-([ABCD])-/i)?.[1] || '')).toUpperCase();
      const maxQ = Number(ex.payload?.total_questions || ex.total_questions || 0);
      const isUnifiedVocabEx = isVocabEx && (
        hasSectionTags ||
        (Number(ex.payload?.words_count || 0) > 0 && Number(ex.payload?.phrases_count || 0) > 0) ||
        (maxQ > 0 && exAtts.some(a => {
          const tQ = Number(a.total_questions || 0);
          return tQ > 0 && tQ < maxQ;
        }))
      );

      if (isUnifiedVocabEx && exAtts.length > 0) {
        const expW = Number(ex.payload?.words_count || 0) || (tcMatch === 'B' ? 320 : tcMatch === 'C' ? 480 : tcMatch === 'D' ? 640 : 160);
        const expP = Number(ex.payload?.phrases_count || 0) || (tcMatch === 'B' ? 80 : tcMatch === 'C' ? 120 : tcMatch === 'D' ? 160 : 40);
        const effScoreOf = (a, capQ) => {
          const tQ = Number(a.total_questions || capQ);
          const rawSc = Number(a.score ?? 0);
          const isRem = Boolean(a.is_remedial_unlocked || a.is_remedial);
          return isRem ? Math.min(rawSc, tQ * 0.6) : rawSc;
        };
        let bestW = null;
        let bestP = null;
        let anyForgiven = false;
        exAtts.forEach(a => {
          if (a.is_forgiven) anyForgiven = true;
          const fr = String(a.forgiven_reason || '').toUpperCase();
          const tQ = Number(a.total_questions || 0);
          if (fr.includes('[SECTION: WORDS]') || (!fr.includes('[SECTION: PHRASES]') && tQ > expP && tQ <= expW)) {
            const sc = Math.min(expW, effScoreOf(a, expW));
            if (bestW === null || sc > bestW) bestW = sc;
          } else if (fr.includes('[SECTION: PHRASES]') || (tQ > 0 && tQ <= expP)) {
            const sc = Math.min(expP, effScoreOf(a, expP));
            if (bestP === null || sc > bestP) bestP = sc;
          } else if (tQ > expW) {
            const rawSc = effScoreOf(a, expW + expP);
            const wPart = Math.min(expW, rawSc);
            const pPart = Math.min(expP, Math.max(0, rawSc - expW));
            if (bestW === null || wPart > bestW) bestW = wPart;
            if (bestP === null || pPart > bestP) bestP = pPart;
          }
        });
        if (bestW !== null || bestP !== null) {
          const combinedPct = ((bestW || 0) + (bestP || 0)) / (expW + expP) * 100;
          if (combinedPct >= minPass || anyForgiven) {
            passedCurrentExamsCount++;
          } else {
            allCurrentExamsPassed = false;
            missingOrFailedExams.push(`${exLabel}: ${Math.round(combinedPct)}% (< ${minPass}%)`);
          }
          return;
        }
      }

      const best = bestByAsm.get(ex.id);
      if (!best) {
        allCurrentExamsPassed = false;
        missingOrFailedExams.push(`${exLabel}: Not attempted`);
        return;
      }
      const att = best.attempt;
      const pct = best.percentage;
      const isPassed = pct >= minPass || att?.is_forgiven === true || (Boolean(att?.is_remedial_unlocked || att?.is_remedial) && pct >= 60);
      if (isPassed) {
        passedCurrentExamsCount++;
      } else {
        allCurrentExamsPassed = false;
        missingOrFailedExams.push(`${exLabel}: ${Math.round(pct)}% (< ${minPass}%)`);
      }
    });

    const finesDebt = finesDebtMap.get(s.id) || 0;
    const isBlockedByDebt = finesDebt > 0;
    const isEligibleNext = !isAlumni && !isNonLevel && currentLevelExams.length > 0 && allCurrentExamsPassed && !(studentLevelNum === 3 && isBlockedByDebt);

    const allExamsList = Array.from(examMapById.values());
    const mastery = (typeof computeMilestoneExamMastery === 'function')
      ? computeMilestoneExamMastery(studentExamEntries, allExamsList.length > 0 ? allExamsList : studentLevelExams)
      : {
          totalPoints: studentExamEntries.reduce((sum, e) => sum + (e.effPoints || 0), 0),
          overallScore: 0,
          grade: '—',
          completedExamCount: studentExamEntries.length
        };

    const completedExamCount = mastery.completedExamCount ?? studentExamEntries.length;
    let overallScoreStr = '—';
    let globalGrade = '—';
    let overallColor = '#94a3b8';
    let overallPct = -1;
    let totalEarnedScore = (mastery.cumulativePoints != null ? mastery.cumulativePoints : mastery.totalPoints) || 0;

    if (isAlumni) {
      if (completedExamCount > 0) {
        overallScoreStr = `${mastery.overallScore}%`;
        globalGrade = mastery.grade;
        overallColor = (typeof getGradeColorByScore === 'function') ? getGradeColorByScore(mastery.overallScore) : (TOPSCORE_COLORS?.A || 'var(--grade-a)');
      } else {
        globalGrade = 'X';
        overallColor = TOPSCORE_COLORS?.D || 'var(--grade-d)';
      }
    } else if (completedExamCount > 0) {
      overallPct = mastery.overallScore;
      globalGrade = mastery.grade;
      const isCappedRem = hasRemedial && overallPct === 60;
      if (hasForgiven && !isCappedRem) {
        overallScoreStr = `${overallPct}%`;
        globalGrade = 'F';
      } else if (isCappedRem) {
        overallScoreStr = '60%';
        globalGrade = 'R';
      } else {
        overallScoreStr = `${overallPct}%`;
      }
      overallColor = (globalGrade === 'F' || hasForgiven) ? (TOPSCORE_COLORS?.E || 'var(--grade-e)') : (globalGrade === 'R' ? (TOPSCORE_COLORS?.C || 'var(--grade-c)') : (typeof getGradeColorByScore === 'function'
        ? getGradeColorByScore(overallPct)
        : (typeof getGradeColor === 'function' ? getGradeColor(globalGrade) : TOPSCORE_COLORS.STAR)));
    }

    // ── Per-Class Stats (User Directive: 4 Exam columns matching each theme's total exam points) ──
    const perClassFinal = new Map();

    classesMap.forEach((cls, cId) => {
      // Strict Tenant Isolation: Only evaluate classes that belong to student's program and current program
      if (cls.program_id && s.program_id && cls.program_id !== s.program_id) return;
      if (currentProgramId && cls.program_id && cls.program_id !== currentProgramId) return;
      if (cls.institution_id && s.institution_id && cls.institution_id !== s.institution_id) return;

      const classAllTests = testsByClass.get(cId) || [];
      if (classAllTests.length === 0) return;

      const classExams = classAllTests.filter(t => isWeeklyExam(t));
      const targetExams = classExams.length > 0 ? classExams : classAllTests;

      // Group exams into 4 themes: A (Exam 1), B (Exam 2), C (Exam 3), D (Exam 4)
      const themeCodes = ['A', 'B', 'C', 'D'];
      const themePoints = {};
      const themeScores = {};
      let totalExamPts = 0;
      let hasAnyExamAtt = false;

      themeCodes.forEach(tc => {
        const examsInTheme = targetExams.filter(t =>
          t.payload?.theme_code === tc ||
          (t.shell_code && (t.shell_code.includes(`-${tc}-`) || t.shell_code.startsWith(`3${tc}-`)))
        );

        let earned = 0;
        let hasAttInTheme = false;
        let studentThemeMaxQ = 0;
        examsInTheme.forEach(ex => {
          let maxQ = Number(ex.payload?.total_questions || ex.total_questions || 0);
          if (!maxQ || maxQ <= 0) {
            const isPhrase = ex.payload?.category === 'phrases' || /PHRASES/i.test(ex.shell_code || '') || /phrase/i.test(ex.title || '');
            if (tc === 'A') maxQ = isPhrase ? 40 : 160;
            else if (tc === 'B') maxQ = isPhrase ? 80 : 320;
            else if (tc === 'C') maxQ = isPhrase ? 120 : 480;
            else if (tc === 'D') maxQ = isPhrase ? 160 : 640;
            else maxQ = isPhrase ? 40 : 160;
          }

          const exAtts = (sAttemptsByAsm.get(ex.id) || []).filter(a => validStatuses.includes(String(a.status || '').toLowerCase()));
          const hasSectionTags = exAtts.some(a => /\[SECTION:\s*(WORDS|PHRASES)\]/i.test(String(a.forgiven_reason || '')));
          const isUnifiedVocabEx = (typeof isVocabularyClass === 'function' ? isVocabularyClass(cls) : /vocab|vcb/i.test(`${cls?.name || ''} ${cls?.code || ''}`)) && (
            hasSectionTags ||
            Number(ex.payload?.words_count || 0) > 0 && Number(ex.payload?.phrases_count || 0) > 0 ||
            exAtts.some(a => {
              const tQ = Number(a.total_questions || 0);
              return tQ > 0 && tQ < maxQ;
            })
          );

          if (isUnifiedVocabEx && exAtts.length > 0) {
            const expW = Number(ex.payload?.words_count || 0) || (tc === 'B' ? 320 : tc === 'C' ? 480 : tc === 'D' ? 640 : 160);
            const expP = Number(ex.payload?.phrases_count || 0) || (tc === 'B' ? 80 : tc === 'C' ? 120 : tc === 'D' ? 160 : 40);
            const effScoreOf = (a, capQ) => {
              const tQ = Number(a.total_questions || capQ);
              const rawSc = Number(a.score ?? 0);
              const isRem = Boolean(a.is_remedial_unlocked || a.is_remedial);
              return isRem ? Math.min(rawSc, tQ * 0.6) : rawSc;
            };
            let bestW = null;
            let bestP = null;
            exAtts.forEach(a => {
              const fr = String(a.forgiven_reason || '').toUpperCase();
              const tQ = Number(a.total_questions || 0);
              if (fr.includes('[SECTION: WORDS]') || (!fr.includes('[SECTION: PHRASES]') && tQ > expP && tQ <= expW)) {
                const sc = Math.min(expW, effScoreOf(a, expW));
                if (bestW === null || sc > bestW) bestW = sc;
              } else if (fr.includes('[SECTION: PHRASES]') || (tQ > 0 && tQ <= expP)) {
                const sc = Math.min(expP, effScoreOf(a, expP));
                if (bestP === null || sc > bestP) bestP = sc;
              } else if (tQ > expW) {
                const rawSc = effScoreOf(a, expW + expP);
                const wPart = Math.min(expW, rawSc);
                const pPart = Math.min(expP, Math.max(0, rawSc - expW));
                if (bestW === null || wPart > bestW) bestW = wPart;
                if (bestP === null || pPart > bestP) bestP = pPart;
              }
            });
            if (bestW !== null || bestP !== null) {
              hasAttInTheme = true;
              earned += (bestW || 0) + (bestP || 0);
              studentThemeMaxQ += (expW + expP);
              return;
            }
          }

          const best = bestByAsm.get(ex.id);
          if (best && (best.score != null || best.percentage != null)) {
            hasAttInTheme = true;
            const isStoryClsEx = /story/i.test(`${cls?.name || ''} ${cls?.code || ''}`);
            if (isStoryClsEx) {
              const bMaxQ = best.totalQuestions ? Number(best.totalQuestions) : (maxQ || 100);
              const pctVal = best.percentage != null
                ? Math.round(Number(best.percentage))
                : (bMaxQ > 0 ? Math.round((Math.min(Number(best.score || 0), bMaxQ) / bMaxQ) * 100) : 0);
              earned += pctVal;
              studentThemeMaxQ += 100;
            } else {
              earned += Number(best.score);
              studentThemeMaxQ += (best.totalQuestions ? Number(best.totalQuestions) : maxQ);
            }
          }
        });

        if (hasAttInTheme) {
          hasAnyExamAtt = true;
          const cleanEarned = Math.round(earned * 10) / 10;
          themePoints[tc] = cleanEarned;
          const themePct = studentThemeMaxQ > 0 ? Math.round((cleanEarned / studentThemeMaxQ) * 100) : 0;
          themeScores[tc] = themePct;
          totalExamPts += cleanEarned;
        } else {
          themePoints[tc] = null;
          themeScores[tc] = null;
        }
      });

      // Also map discrete tests for this class (supports classes with custom/small test suites)
      const testScoresMap = new Map();
      let hasAnyTestAtt = false;
      classAllTests.forEach(t => {
        const best = bestByAsm.get(t.id);
        if (best && best.score != null) {
          hasAnyTestAtt = true;
          const maxQ = Number(best.totalQuestions || t.payload?.total_questions || t.total_questions || 40);
          testScoresMap.set(t.id, {
            // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
            pts: Math.round(Number(best.score)),
            pct: Number(best.percentage != null ? best.percentage : (maxQ > 0 ? (best.score / maxQ) * 100 : 0)),
            maxQ
          });
        }
      });

      // Does the student have any activity or enrollment in this class?
      const hasAttemptsInClass = studentAttempts.some(a => {
        const tObj = testsMap.get(a.test_id);
        return (tObj?.class_id || a.tests?.class_id) === cId;
      });
      const hasProgressInClass = (allProgress || []).some(p => p.student_id === s.id && p.class_id === cId);
      const isEnrolledInClass = hasAttemptsInClass || hasProgressInClass;

      if (!isEnrolledInClass && !hasAnyExamAtt && !hasAnyTestAtt) {
        return; // Student doesn't belong to this class, leave undefined so table shows '—'
      }

      perClassFinal.set(cId, {
        themes: themePoints,
        themeScores: themeScores,
        // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
        totalPts: (hasAnyExamAtt || hasAnyTestAtt) ? Math.round(totalExamPts) : null,
        testScores: testScoresMap
      });
    });


    // Compute age from birth_date
    let ageDisplay = '—';
    if (s.birth_date) {
      const bd = new Date(s.birth_date);
      if (!isNaN(bd.getTime())) {
        const today = new Date();
        let age = today.getFullYear() - bd.getFullYear();
        const m = today.getMonth() - bd.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < bd.getDate())) age--;
        if (age && age > 0) ageDisplay = String(age);
      }
    }

    // Determine remediation pending
    const remediationPending = studentAttempts
      .filter(a => {
        const st = String(a.status || '').toLowerCase();
        return validStatuses.includes(st) && a.tests?.test_type === 'EXAM';
      })
      .some(a => {
        const maxVal = a.total_questions || a.max_score || 0;
        if (!maxVal) return false;
        const pct = a.percentage != null ? parseFloat(a.percentage) : Math.round(((a.score || 0) / maxVal) * 100);
        return pct < 60 && !a.is_remedial_unlocked;
      });

    const studentProgs = (allProgress || []).filter(p => p.student_id === s.id);
    let levelName = '—';
    if (isAlumni) {
      levelName = 'X';
    } else if (s.level_id) {
      const lvlObj = levelsMap.get(s.level_id);
      levelName = lvlObj ? lvlObj.name : '—';
    } else {
      const batchLevelId = s.batches?.current_level_id;
      const batchLevel = batchLevelId ? levelsMap.get(batchLevelId) : null;
      levelName = batchLevel ? batchLevel.name : '—';
    }

    // Detect orphaned students (batch/program/institution inactive or missing)
    // Note: Alumni students are graduated, not orphaned/disconnected
    const isOrphaned = !isAlumni && (
      !s.program_id
      || (s.institutions && s.institutions.is_active === false)
      || (s.programs && s.programs.is_active === false)
      || (s.batches && s.batches.is_active === false)
      || (s.batch_id && !s.batches)
    );

    // Join date
    let joinDate = '—';
    if (s.created_at) {
      try {
        const d = new Date(s.created_at);
        joinDate = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      } catch { joinDate = '—'; }
    }

    const studentProvince = (s.province || '').trim();
    const studentCity = (s.city || '').trim();
    const studentDistrict = (s.district || '').trim();
    const studentVillage = (s.village || '').trim();

    const sAcademicMap = academicByStudent.get(s.id) || new Map();
    const sFinalExam = finalExamsByStudent.get(s.id) || null;

    // Fallback CBT Basic English scores (Basic English has no themes — strictly match exam tests only)
    let basicClass = null;
    for (const c of classesMap.values()) {
      const codeNorm = (c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
      if (codeNorm === 'CAMP-1BASIC' || (/basic\s*english/i.test(c.name || '') && /1st|level\s*1/i.test(c.name || ''))) {
        basicClass = c;
        break;
      }
    }
    if (basicClass && perClassFinal.has(basicClass.id)) {
      const bcs = perClassFinal.get(basicClass.id);
      const basicExamTests = (testsByClass.get(basicClass.id) || [])
        .filter(bt => String(bt.test_type || '').toLowerCase() === 'exam' || /-EXAM$/i.test(String(bt.shell_code || '')))
        .sort((a, b) => String(a.shell_code || a.title || '').localeCompare(String(b.shell_code || b.title || '')));
      let ex1Val = null;
      let ex2Val = null;
      basicExamTests.forEach((bt, idx) => {
        const ts = bcs.testScores?.get(bt.id);
        if (!ts || typeof ts.pct !== 'number') return;
        const bCode = String(bt.shell_code || '').toUpperCase();
        const bTitle = String(bt.title || '').toLowerCase();
        const pct = Math.round(ts.pct * 100) / 100;
        if (ex1Val == null && (bTitle.includes('tell me') || /EX-?1\b/i.test(bCode) || /EX-?1\b/i.test(bTitle) || idx === 0)) {
          ex1Val = pct;
        } else if (ex2Val == null && (bTitle.includes('100 question') || bTitle.includes('selection') || /EX-?2\b/i.test(bCode) || /EX-?2\b/i.test(bTitle) || idx === 1)) {
          ex2Val = pct;
        }
      });
      if (typeof ex1Val === 'number' && !sAcademicMap.has('1:BASIC:EX1')) {
        sAcademicMap.set('1:BASIC:EX1', { raw_score: Math.round(ex1Val), percentage: ex1Val, is_cbt_fallback: true });
      }
      if (typeof ex2Val === 'number' && !sAcademicMap.has('1:BASIC:EX2')) {
        sAcademicMap.set('1:BASIC:EX2', { raw_score: Math.round(ex2Val), percentage: ex2Val, is_cbt_fallback: true });
      }
    }

    // Build authoritative 3-Step academic summaries
    const stepSummaries = {};
    [1, 2, 3].forEach(stepNum => {
      // 1. Vocab NA (Strictly preserve existing system test attempts, with per-exam fallback to academicMap)
      let naVocab = null;
      const vocabCode = `CAMP-${stepNum}VOCAB`;
      let vocabClass = null;
      for (const c of classesMap.values()) {
        if ((c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-') === vocabCode) {
          vocabClass = c;
          break;
        }
      }
      const csVocab = (vocabClass && perClassFinal.has(vocabClass.id)) ? perClassFinal.get(vocabClass.id) : null;
      const isCbtVocabStep = stepNum === 3;
      const vocabWeekScores = ['A', 'B', 'C', 'D'].map((tc, idx) => {
        if (csVocab?.themeScores && typeof csVocab.themeScores[tc] === 'number') {
          return Math.min(100, csVocab.themeScores[tc]);
        }
        if (!isCbtVocabStep) {
          const itm = sAcademicMap.get(`${stepNum}:VOCABULARY:EX${idx + 1}`);
          return itm?.percentage != null ? Math.min(100, Number(itm.percentage)) : null;
        }
        return null;
      }).filter(v => typeof v === 'number');

      if (vocabWeekScores.length > 0) {
        naVocab = Math.min(100, Math.round((vocabWeekScores.reduce((a, b) => a + b, 0) / vocabWeekScores.length) * 100) / 100);
      }
      if (naVocab == null) {
        const vKey = `${stepNum}:VOCABULARY:NA`;
        const vObj = sAcademicMap.get(vKey);
        if (vObj?.percentage != null) naVocab = Math.min(100, Number(vObj.percentage));
        else if (sFinalExam?.vocab_score != null && stepNum === 1) naVocab = Math.min(100, Number(sFinalExam.vocab_score));
      }

      // 2. Storytelling NA (System attempts for Camp 2nd Storytelling, manual rubric fallback otherwise)
      let naStory = null;
      const storyCode = `CAMP-${stepNum}STORY`;
      let storyClass = null;
      for (const c of classesMap.values()) {
        if ((c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-') === storyCode) {
          storyClass = c;
          break;
        }
      }
      const csStory = (storyClass && perClassFinal.has(storyClass.id)) ? perClassFinal.get(storyClass.id) : null;
      const isSystemStoryStep = stepNum === 2;
      const storyWeekScores = ['A', 'B', 'C', 'D'].map((tc, idx) => {
        if (csStory?.themeScores && typeof csStory.themeScores[tc] === 'number') {
          return csStory.themeScores[tc];
        }
        if (!isSystemStoryStep) {
          const itm = sAcademicMap.get(`${stepNum}:STORYTELLING:EX${idx + 1}`);
          return itm?.percentage != null ? Number(itm.percentage) : null;
        }
        return null;
      }).filter(v => typeof v === 'number');
      if (storyWeekScores.length > 0) {
        naStory = Math.min(100, Math.round((storyWeekScores.reduce((a, b) => a + b, 0) / storyWeekScores.length) * 100) / 100);
      }
      if (naStory == null && !isSystemStoryStep) {
        const storyKeys = ['EX1', 'EX2', 'EX3', 'EX4'].map(k => sAcademicMap.get(`${stepNum}:STORYTELLING:${k}`)).filter(x => x?.percentage != null);
        naStory = storyKeys.length > 0 ? Math.min(100, Math.round((storyKeys.reduce((acc, x) => acc + Math.min(100, Number(x.percentage)), 0) / storyKeys.length) * 100) / 100) : null;
      }

      // 3. Grammar NA
      const gramKeys = ['EX1', 'EX2'].map(k => sAcademicMap.get(`${stepNum}:GRAMMAR:${k}`)).filter(x => x?.percentage != null);
      const naGram = gramKeys.length > 0 ? Math.min(100, Math.round((gramKeys.reduce((acc, x) => acc + Math.min(100, Number(x.percentage)), 0) / gramKeys.length) * 100) / 100) : null;

      // 4. 4th Class NA (Basic English graduation is determined by final exam EX2 only)
      const fourthSubjCode = stepNum === 1 ? 'BASIC' : (stepNum === 2 ? 'GFS' : 'PRONUNCIATION');
      let naFourth = null;
      if (fourthSubjCode === 'BASIC') {
        const ex2Obj = sAcademicMap.get(`${stepNum}:BASIC:EX2`);
        if (ex2Obj?.percentage != null) naFourth = Math.min(100, Math.round(Number(ex2Obj.percentage) * 100) / 100);
      } else {
        const fourthKeys = ['EX1', 'EX2'].map(k => sAcademicMap.get(`${stepNum}:${fourthSubjCode}:${k}`)).filter(x => x?.percentage != null);
        naFourth = fourthKeys.length > 0 ? Math.min(100, Math.round((fourthKeys.reduce((acc, x) => acc + Math.min(100, Number(x.percentage)), 0) / fourthKeys.length) * 100) / 100) : null;
      }

      // 5. Speaking NA
      const spkSubKeys = stepNum === 1 ? ['EX1', 'EX2', 'PRACTICE'] : (stepNum === 2 ? ['EX1', 'EX2'] : ['EX1', 'EX2', 'EX3']);
      const speakKeys = spkSubKeys.map(k => sAcademicMap.get(`${stepNum}:SPEAKING:${k}`)).filter(x => x?.percentage != null);
      const naSpeak = speakKeys.length > 0 ? Math.min(100, Math.round((speakKeys.reduce((acc, x) => acc + Math.min(100, Number(x.percentage)), 0) / speakKeys.length) * 100) / 100) : null;

      // Step Average & Predicate (Basic English [Step 1] & GFS [Step 2] excluded from final grading formula)
      const validNAs = (stepNum === 3 ? [naVocab, naStory, naGram, naFourth, naSpeak] : [naVocab, naStory, naGram, naSpeak]).filter(v => typeof v === 'number');
      const stepAvg = validNAs.length > 0 ? Math.round((validNAs.reduce((a, b) => a + b, 0) / validNAs.length) * 100) / 100 : null;
      const predicate = stepAvg != null ? getCertificatePredicate(stepAvg) : '—';

      stepSummaries[stepNum] = {
        naVocab,
        naStory,
        naGram,
        naFourth,
        naSpeak,
        stepAvg,
        predicate
      };
    });

    // Build Cross-Step Cumulative Certificate Summary (per CEC KALKULASI NILAI AKHIR & LEMBAR NILAI EXAM)
    const avgNums = (arr) => {
      const valid = arr.filter(v => v != null && !isNaN(Number(v))).map(Number);
      return valid.length > 0 ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : null;
    };
    const spkStepPts = [1, 2, 3].map(st => {
      const keys = st === 3 ? ['EX1', 'EX2', 'EX3'] : ['EX1', 'EX2'];
      const vals = keys.map(k => {
        const x = sAcademicMap.get(`${st}:SPEAKING:${k}`);
        if (x?.raw_score != null && !isNaN(Number(x.raw_score))) return Number(x.raw_score);
        if (x?.percentage != null && !isNaN(Number(x.percentage))) return Math.round((Number(x.percentage) / 100) * 25 * 10) / 10;
        return null;
      });
      return avgNums(vals);
    });
    const certPracticePct = sFinalExam?.practice_score != null
      ? Math.min(100, Math.round(Number(sFinalExam.practice_score) * 10) / 10)
      : ((sFinalExam?.examiner_total != null && sFinalExam?.tutor_total != null)
          ? Math.min(100, Math.round(((Number(sFinalExam.examiner_total) + Number(sFinalExam.tutor_total)) / 2) * 10) / 10)
          : null);
    const certSpeakingPts = sFinalExam?.speaking_score != null
      ? Math.min(25, Number(sFinalExam.speaking_score) > 25 ? Math.round((Number(sFinalExam.speaking_score) / 4) * 10) / 10 : Math.round(Number(sFinalExam.speaking_score) * 10) / 10)
      : avgNums(spkStepPts);
    const certVocabPct = sFinalExam?.vocab_score != null
      ? Math.min(100, Math.round(Number(sFinalExam.vocab_score) * 10) / 10)
      : avgNums([stepSummaries[1]?.naVocab, stepSummaries[2]?.naVocab, stepSummaries[3]?.naVocab]);
    const rawPronunc = sFinalExam?.pronunciation_score != null ? Number(sFinalExam.pronunciation_score) : null;
    const step3Pro = stepSummaries[3]?.naFourth != null ? Number(stepSummaries[3].naFourth) : null;
    const certPronuncPct = rawPronunc != null
      ? Math.min(100, rawPronunc > 0 && rawPronunc <= 25 && step3Pro != null && Math.abs(rawPronunc * 4 - step3Pro) <= 2
          ? Math.round(rawPronunc * 4 * 10) / 10
          : Math.round(rawPronunc * 10) / 10)
      : (step3Pro != null ? Math.min(100, Math.round(step3Pro * 10) / 10) : null);
    const certGrammarPct = sFinalExam?.grammar_score != null
      ? Math.min(100, Math.round(Number(sFinalExam.grammar_score) * 10) / 10)
      : avgNums([stepSummaries[1]?.naGram, stepSummaries[2]?.naGram, stepSummaries[3]?.naGram]);
    const certFinalScore = sFinalExam?.final_score != null
      ? Math.round(Number(sFinalExam.final_score) * 10) / 10
      : avgNums([
          certPracticePct,
          certSpeakingPts != null ? (certSpeakingPts / 25) * 100 : null,
          certVocabPct,
          certPronuncPct,
          certGrammarPct
        ]);
    const certSummary = {
      practicePct: certPracticePct,
      practicePred: certPracticePct != null ? getCertificateComponentPredicate(certPracticePct, 'PRACTICE') : '—',
      speakingPts: certSpeakingPts,
      speakingPred: certSpeakingPts != null ? getCertificateComponentPredicate(certSpeakingPts, 'SPEAKING') : '—',
      vocabPct: certVocabPct,
      vocabPred: certVocabPct != null ? getCertificateComponentPredicate(certVocabPct, 'VOCABULARY') : '—',
      pronuncPct: certPronuncPct,
      pronuncPred: certPronuncPct != null ? getCertificateComponentPredicate(certPronuncPct, 'PRONUNCIATION') : '—',
      grammarPct: certGrammarPct,
      grammarPred: certGrammarPct != null ? getCertificateComponentPredicate(certGrammarPct, 'GRAMMAR') : '—',
      finalScore: certFinalScore,
      finalPred: (sFinalExam?.certificate_predicate && sFinalExam.certificate_predicate !== '—')
        ? sFinalExam.certificate_predicate
        : (certFinalScore != null ? getCertificateComponentPredicate(certFinalScore, 'FINAL') : '—')
    };

    // When a CEC Step has no CBT required exams (e.g., 1st Step where CBT is exclusively Basic English),
    // evaluate step promotion from the 4 core manual subjects in stepSummaries (Basic English & GFS excluded).
    const usesManualStepCriteria = isCecTenant && !isAlumni && !isNonLevel && currentLevelExams.length === 0;
    let finalIsEligibleNext = isEligibleNext;
    let finalActiveReqCount = currentLevelExams.length;
    let finalPassedReqCount = passedCurrentExamsCount;
    let finalMissingOrFailed = missingOrFailedExams;
    let finalReqTitles = currentLevelExams.map(ex => ex.shell_code ? `${ex.shell_code} (${ex.title})` : (ex.title || 'Exam'));
    let promoScoreStr = overallScoreStr;
    let promoScoreColor = overallColor;

    if (usesManualStepCriteria) {
      const curStepKey = [1, 2, 3].includes(studentLevelNum) ? studentLevelNum : 1;
      const curSum = stepSummaries[curStepKey] || {};
      const manualSubjects = [
        { label: 'Vocabulary', score: curSum.naVocab },
        { label: 'Storytelling', score: curSum.naStory },
        { label: 'Grammar', score: curSum.naGram },
        { label: 'Speaking', score: curSum.naSpeak },
        ...(curStepKey === 3 ? [{ label: 'Pronunciation', score: curSum.naFourth }] : [])
      ];
      finalActiveReqCount = manualSubjects.length;
      finalPassedReqCount = 0;
      finalMissingOrFailed = [];
      let allManualPassed = true;
      manualSubjects.forEach(subj => {
        if (subj.score == null || isNaN(subj.score)) {
          allManualPassed = false;
          finalMissingOrFailed.push(`${subj.label}: Not graded`);
        } else if (Number(subj.score) < 60) {
          allManualPassed = false;
          finalMissingOrFailed.push(`${subj.label}: ${Math.round(subj.score)}% (< 60%)`);
        } else {
          finalPassedReqCount++;
        }
      });
      finalIsEligibleNext = allManualPassed && !(studentLevelNum === 3 && isBlockedByDebt);
      finalReqTitles = manualSubjects.map(subj => `${subj.label} (Manual Raport ≥ 60%)`);
      if (promoScoreStr === '—' && curSum.stepAvg != null) {
        promoScoreStr = `${Math.round(curSum.stepAvg)}%`;
        promoScoreColor = (typeof getGradeColorByScore === 'function')
          ? getGradeColorByScore(curSum.stepAvg)
          : (curSum.stepAvg >= 60 ? (TOPSCORE_COLORS?.D || 'var(--grade-d)') : (TOPSCORE_COLORS?.E || 'var(--grade-e)'));
      }
    }

    // Step 3 Alumni Graduation Gate: require Final Exam (Main Examiner + Speaking Tutor) completed before STEP UP
    if (studentLevelNum === 3 && !isAlumni && !isNonLevel) {
      const hasExFe = sFinalExam && [sFinalExam.examiner_fluency, sFinalExam.examiner_pronunciation, sFinalExam.examiner_idea, sFinalExam.examiner_grammar].every(v => v != null && v !== '');
      const hasTuFe = sFinalExam && [sFinalExam.tutor_fluency, sFinalExam.tutor_pronunciation, sFinalExam.tutor_grammar, sFinalExam.tutor_comprehension].every(v => v != null && v !== '');
      if (!hasExFe) {
        finalIsEligibleNext = false;
        finalMissingOrFailed = [...finalMissingOrFailed, 'Final Exam (Main Examiner): Incomplete'];
      }
      if (!hasTuFe) {
        finalIsEligibleNext = false;
        finalMissingOrFailed = [...finalMissingOrFailed, 'Final Exam (Speaking Tutor): Incomplete'];
      }
      if (isBlockedByDebt) {
        finalIsEligibleNext = false;
      }
    }

    const rowObj = {
      ...s,
      academicMap: sAcademicMap,
      finalExam: sFinalExam,
      stepSummaries: stepSummaries,
      certSummary: certSummary,
      step1Avg: stepSummaries[1]?.stepAvg ?? null,
      step2Avg: stepSummaries[2]?.stepAvg ?? null,
      step3Avg: stepSummaries[3]?.stepAvg ?? null,
      s1_voc: stepSummaries[1]?.naVocab ?? null,
      s1_str: stepSummaries[1]?.naStory ?? null,
      s1_grm: stepSummaries[1]?.naGram ?? null,
      s1_4th: stepSummaries[1]?.naFourth ?? null,
      s1_spk: stepSummaries[1]?.naSpeak != null ? Math.round(stepSummaries[1].naSpeak * 10) / 10 : (spkStepPts[0] != null ? Math.round(spkStepPts[0] * 4 * 10) / 10 : null),
      s2_voc: stepSummaries[2]?.naVocab ?? null,
      s2_str: stepSummaries[2]?.naStory ?? null,
      s2_grm: stepSummaries[2]?.naGram ?? null,
      s2_4th: stepSummaries[2]?.naFourth ?? null,
      s2_spk: stepSummaries[2]?.naSpeak != null ? Math.round(stepSummaries[2].naSpeak * 10) / 10 : (spkStepPts[1] != null ? Math.round(spkStepPts[1] * 4 * 10) / 10 : null),
      s3_voc: stepSummaries[3]?.naVocab ?? null,
      s3_str: stepSummaries[3]?.naStory ?? null,
      s3_grm: stepSummaries[3]?.naGram ?? null,
      s3_4th: stepSummaries[3]?.naFourth ?? null,
      s3_spk: stepSummaries[3]?.naSpeak != null ? Math.round(stepSummaries[3].naSpeak * 10) / 10 : (spkStepPts[2] != null ? Math.round(spkStepPts[2] * 4 * 10) / 10 : null),
      fe_examiner: sFinalExam?.examiner_total ?? null,
      fe_tutor: sFinalExam?.tutor_total ?? null,
      cert_voc: certSummary?.vocabPct ?? null,
      cert_voc_prd: certSummary?.vocabPred || '—',
      cert_spk: sFinalExam?.speaking_score != null
        ? (Number(sFinalExam.speaking_score) > 25 ? Math.round(Number(sFinalExam.speaking_score) * 10) / 10 : Math.round(Number(sFinalExam.speaking_score) * 4 * 10) / 10)
        : (certSummary?.speakingPts != null ? Math.round(certSummary.speakingPts * 4 * 10) / 10 : null),
      cert_spk_prd: certSummary?.speakingPred || '—',
      cert_pro: certSummary?.pronuncPct ?? null,
      cert_pro_prd: certSummary?.pronuncPred || '—',
      cert_grm: certSummary?.grammarPct ?? null,
      cert_grm_prd: certSummary?.grammarPred || '—',
      cert_prc: certSummary?.practicePct ?? null,
      cert_prc_prd: certSummary?.practicePred || '—',
      cert_nis: sFinalExam?.certificate_nis || '—',
      finalExamNotes: sFinalExam?.notes || '',
      final_suggestion: (() => {
        const n = String(sFinalExam?.notes || '').trim();
        if (n) {
          if (/tidak\s*(meng)?ulang/i.test(n)) return 'No Repeat';
          if (/(meng)?ulang|garansi/i.test(n)) return 'Repeat';
        }
        const spkPct = sFinalExam?.speaking_score != null
          ? (Number(sFinalExam.speaking_score) > 25 ? Number(sFinalExam.speaking_score) : Number(sFinalExam.speaking_score) * 4)
          : (certSummary?.speakingPts != null ? certSummary.speakingPts * 4 : null);
        const checks = [
          certSummary?.vocabPct != null ? certSummary.vocabPct >= 57 : true,
          certSummary?.pronuncPct != null ? certSummary.pronuncPct >= 40 : true,
          certSummary?.grammarPct != null ? certSummary.grammarPct >= 56 : true,
          spkPct != null ? spkPct >= 49 : true,
          certSummary?.practicePct != null ? certSummary.practicePct >= 60 : true,
        ];
        return checks.every(Boolean) ? 'No Repeat' : 'Repeat';
      })(),
      finalExamScore: certSummary?.finalScore ?? null,
      _alumniFinalGrd: certSummary?.finalScore ?? null,
      finalPredicate: certSummary?.finalPred || '—',
      program_status: (isLevelX || isAlumni) ? 'ALUMNI' : (s.program_status || 'ACTIVE'),
      birthplace: s.birthplace || '',
      religion: s.religion || '',
      province: studentProvince,
      city: studentCity,
      district: studentDistrict,
      village: studentVillage,
      nickname: s.nickname || '',
      displayName: cleanStudentName(s.name),
      sortName: cleanStudentName(s.name).toLowerCase(),
      ageDisplay,
      instName: s.institutions?.name || (s.institution_id ? 'Unknown Institution' : '—'),
      progName: s.programs?.name || (s.program_id ? 'Unknown Program' : '—'),
      batchName: s.batches?.name || (s.batch_id ? 'Unknown Batch' : '— No Batch —'),
      levelName,
      pin: s.pin || (s.pin_hash === '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4' ? '1234' : '——'),
      pinDisplay: s.pin || (s.pin_hash === '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4' ? '1234' : '——'),
      totalAssigned,
      completedTests: completedTestsCount,
      completedExamCount,
      totalEarnedScore,
      inProgressCount,
      completionPct,
      details: studentDetails,
      latestActivity: latestAttempt ? new Date(latestAttempt.created_at).toLocaleDateString() : 'Never',
      overallScoreStr,
      overallPct,
      globalGrade,
      overallColor,
      hasRemedial,
      hasForgiven,
      isAlumni,
      isRepeat: Boolean(s.is_repeat),
      originalBatchName: s.original_batches?.name || (s.original_batch_id ? ((allBatches || []).find(b => b.id === s.original_batch_id)?.name || null) : null),
      original_batch_id: s.original_batch_id || null,
      studentLevelNum,
      finesDebt,
      isBlockedByDebt,
      isEligibleNext: finalIsEligibleNext,
      isCecTenant,
      usesManualStepCriteria,
      promoScoreStr,
      promoScoreColor,
      activeLevelExamsCount: finalActiveReqCount,
      passedCurrentExamsCount: finalPassedReqCount,
      missingOrFailedExams: finalMissingOrFailed,
      requiredExamTitles: finalReqTitles,
      remediationPending,
      isOrphaned,
      joinDate,
      phone: s.phone || s.phone_number || '—',
      email: s.email || '—',
      perClassFinal   // Map<classId, {themes, totalPts}>
    };

    // Flatten per-class metrics so DataGrid can search & sort seamlessly
    perClassFinal.forEach((cs, cId) => {
      rowObj[`_cls_exam1_${cId}`] = cs.themes?.['A'] ?? -1;
      rowObj[`_cls_exam2_${cId}`] = cs.themes?.['B'] ?? -1;
      rowObj[`_cls_exam3_${cId}`] = cs.themes?.['C'] ?? -1;
      rowObj[`_cls_exam4_${cId}`] = cs.themes?.['D'] ?? -1;
      rowObj[`_cls_pts_${cId}`] = cs.totalPts ?? -1;
      if (cs.testScores) {
        cs.testScores.forEach((tVal, tId) => {
          rowObj[`_cls_test_${cId}_${tId}`] = tVal.pts ?? -1;
          rowObj[`_cls_test_${cId}_${tId}_pct`] = tVal.pct ?? 0;
        });
      }
    });

    // Flatten Camp Raport & Final Exam metrics onto rowObj for sorting & searching
    [1, 2, 3].forEach(stepNum => {
      const sum = stepSummaries[stepNum];
      if (sum) {
        rowObj[`_camp_sum_${stepNum}_avg`] = sum.stepAvg ?? -1;
        rowObj[`_camp_sum_${stepNum}_grd`] = sum.stepAvg != null && typeof calculateGrade === 'function' ? calculateGrade(sum.stepAvg) : '';
        rowObj[`_camp_sum_${stepNum}_prd`] = sum.predicate ?? '';
        rowObj[`_camp_vcb_${stepNum}_na`] = sum.naVocab ?? -1;
        rowObj[`_camp_stt_${stepNum}_na`] = sum.naStory ?? -1;
        rowObj[`_camp_grm_${stepNum}_na`] = sum.naGram ?? -1;
        rowObj[`_camp_fourth_${stepNum}_na`] = sum.naFourth ?? -1;
        rowObj[`_camp_spk_${stepNum}_na`] = sum.naSpeak ?? -1;
      }
      const fourthCode = stepNum === 1 ? 'BASIC' : (stepNum === 2 ? 'GFS' : 'PRONUNCIATION');
      ['u1', 'u2'].forEach((u, idx) => {
        const itm = sAcademicMap.get(`${stepNum}:${fourthCode}:EX${idx + 1}`);
        rowObj[`_camp_fourth_${stepNum}_${u}`] = itm?.raw_score != null ? Number(itm.raw_score) : -1;
      });
      const vPt = sAcademicMap.get(`${stepNum}:VOCABULARY:PT`);
      rowObj[`_camp_vcb_${stepNum}_pt`] = vPt?.raw_score != null ? Number(vPt.raw_score) : -1;
      const vocabCode = `CAMP-${stepNum}VOCAB`;
      let vocabClass = null;
      for (const c of classesMap.values()) {
        if ((c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-') === vocabCode) {
          vocabClass = c;
          break;
        }
      }
      const csVocab = (vocabClass && perClassFinal.has(vocabClass.id)) ? perClassFinal.get(vocabClass.id) : null;
      ['A', 'B', 'C', 'D'].forEach((tc, idx) => {
        const wKey = `w${idx + 1}`;
        const exKey = `EX${idx + 1}`;
        let sc = (csVocab?.themeScores && csVocab.themeScores[tc] != null) ? Number(csVocab.themeScores[tc]) : null;
        if (sc == null) {
          const itm = sAcademicMap.get(`${stepNum}:VOCABULARY:${exKey}`);
          if (itm?.percentage != null) sc = Number(itm.percentage);
        }
        rowObj[`_camp_vcb_${stepNum}_${wKey}`] = sc ?? -1;
      });
      ['w1', 'w2', 'w3', 'w4'].forEach((w, idx) => {
        const itm = sAcademicMap.get(`${stepNum}:STORYTELLING:EX${idx + 1}`);
        rowObj[`_camp_stt_${stepNum}_${w}`] = itm?.raw_score != null ? Number(itm.raw_score) : -1;
      });
      [['pt', 'PT'], ['u1', 'EX1'], ['u2', 'EX2']].forEach(([k, exKey]) => {
        const itm = sAcademicMap.get(`${stepNum}:GRAMMAR:${exKey}`);
        rowObj[`_camp_grm_${stepNum}_${k}`] = itm?.raw_score != null ? Number(itm.raw_score) : -1;
      });
      const spkKeys = stepNum === 1
        ? [['pt', 'PT'], ['u1', 'EX1'], ['u2', 'EX2'], ['practice', 'PRACTICE']]
        : (stepNum === 2 ? [['pt', 'PT'], ['u1', 'EX1'], ['u2', 'EX2']] : [['pt', 'PT'], ['u1', 'EX1'], ['u2', 'EX2'], ['u3', 'EX3']]);
      spkKeys.forEach(([k, exKey]) => {
        const itm = sAcademicMap.get(`${stepNum}:SPEAKING:${exKey}`) || (
          stepNum === 3 && exKey === 'PT'
            ? (sAcademicMap.get('2:SPEAKING:EX2') || sAcademicMap.get('2:SPEAKING:EX1') || sAcademicMap.get('2:SPEAKING:PT'))
            : null
        );
        rowObj[`_camp_spk_${stepNum}_${k}`] = itm?.raw_score != null ? Number(itm.raw_score) : -1;
      });
    });
    if (sFinalExam) {
      rowObj['_fe_ex_tot'] = sFinalExam.examiner_total ?? -1;
      rowObj['_fe_tu_tot'] = sFinalExam.tutor_total ?? -1;
      rowObj['_fe_prc'] = sFinalExam.practice_score ?? -1;
      rowObj['_fe_prc_prd'] = sFinalExam.practice_predicate ?? '';
      rowObj['_fe_cum_spk'] = sFinalExam.speaking_score ?? -1;
      rowObj['_fe_cum_vcb'] = sFinalExam.vocab_score ?? -1;
      rowObj['_fe_cum_prn'] = sFinalExam.pronunciation_score ?? -1;
      rowObj['_fe_cum_grm'] = sFinalExam.grammar_score ?? -1;
      rowObj['_fe_cert_final'] = sFinalExam.final_score ?? -1;
      rowObj['_fe_cert_prd'] = sFinalExam.certificate_predicate ?? '';
      rowObj['_fe_cert_nis'] = sFinalExam.certificate_nis ?? '';
      rowObj['_fe_cert_mo'] = sFinalExam.certificate_month ?? '';
      rowObj['_fe_cert_yr'] = sFinalExam.certificate_year ?? -1;
      rowObj['_fe_cert_stat'] = sFinalExam.status ?? '';
    }

    return rowObj;
  });

  // Hierarchical sort comparator: Active first, then Institution -> Program -> Batch -> Level -> Name (A-Z)
  gridData.sort(compareStudentsHierarchical);

  // Synchronize sidebar active state for program/batch items
  if (!isAlumniPanel) {
    document.querySelectorAll('.sidebar-program-item').forEach(i => {
      const matchesBatch = window._filterBatchId && i.getAttribute('data-batch-id') === window._filterBatchId;
      const matchesProg = !window._filterBatchId && i.getAttribute('data-program-id') === currentProgramId;
      i.classList.toggle('active', !!(matchesBatch || matchesProg));
    });
  }
  const topbarTitle = document.getElementById('topbar-title');
  if (topbarTitle) {
  if (isAlumniPanel) {
      topbarTitle.textContent = 'Alumni';
    } else {
      const curBatch = (allBatches || []).find(b => b.id === window._filterBatchId);
      const batchLabel = curBatch ? (curBatch.name.toLowerCase().startsWith((window._selectedProgramName || '').toLowerCase()) ? curBatch.name : `${window._selectedProgramName} ${curBatch.name}`) : window._selectedProgramName;
      topbarTitle.textContent = window._selectedSidebarLabel || batchLabel || window._selectedProgramName || 'Students';
    }
  }

  // Interactive Status Filter Classifications
  const isStudentAlumni = s => Boolean(
    s.isAlumni
    || s.studentLevelNum === 99
    || s.levelName === 'X'
    || (s.levelName && s.levelName.toLowerCase() === 'alumni')
    || (s.program_status || '').toUpperCase() === 'ALUMNI'
    || (s.program_status || '').toUpperCase() === 'GRADUATED'
    || (s.program_status || '').toUpperCase() === 'COMPLETED'
    || (s.program_status || '').toUpperCase() === 'PROGRAM_COMPLETED'
  );
  const isStudentInactive = s => !isStudentAlumni(s) && (((s.batches ? s.batches.is_active === false : false) || ((s._raw || s).is_active === false) || (s.program_status || '').toUpperCase() === 'INACTIVE' || (s.program_status || '').toUpperCase() === 'HOLD'));
  const isStudentActive = s => !isStudentAlumni(s) && !isStudentInactive(s);
  const isStudentHoldOrInactive = isStudentInactive; // SSOT: hold is redundant, hold == inactive

  // Determine current status tab (SSOT: Active vs Inactive vs All)
  let currentBatchStatus = 'active';
  if (isAlumniPanel) {
    currentBatchStatus = 'alumni';
  } else {
    const rawStatus = window._filterBatchStatus;
    if (rawStatus === 'inactive' || rawStatus === 'hold_inactive' || rawStatus === 'hold') {
      currentBatchStatus = 'inactive';
    } else if (rawStatus === 'missing_demo') {
      currentBatchStatus = 'missing_demo';
    } else if (rawStatus === 'all') {
      currentBatchStatus = 'all';
    } else {
      currentBatchStatus = 'active';
    }
  }

  // Filter students strictly by active program (or strictly by active tenant in Alumni panel so CEC/TOP never bleed across tenants)
  const progLookupForTenant = new Map((allPrograms || []).map(p => [p.id, p]));
  const programStudents = isAlumniPanel
    ? gridData.filter(s => {
        if (activeTenantPre !== 'CEC' && activeTenantPre !== 'TOP') return true;
        if (typeof window.isProgramInTenant !== 'function') return true;
        const p = progLookupForTenant.get(s.program_id);
        return window.isProgramInTenant(p?.name || p?.program_name, p?.institution_id, activeTenantPre);
      })
    : (currentProgramId ? gridData.filter(s => s.program_id === currentProgramId) : gridData);

  // Scope students strictly by the active batch if selected, or all alumni in alumni panel
  const rosterScopeStudents = isAlumniPanel
    ? programStudents
    : (window._filterBatchId
      ? programStudents.filter(s => s.batch_id === window._filterBatchId)
      : programStudents.filter(s => (s.batches ? s.batches.is_active !== false : true)));

  const isStudentWithdrawn = (s) => {
    const fe = s?.finalExam;
    if (!fe) return true;
    const hasScores = fe.examiner_total != null && Number(fe.examiner_total) > 0
      && fe.tutor_total != null && Number(fe.tutor_total) > 0;
    const hasCert = Boolean(fe.certificate_nis && String(fe.certificate_nis).trim()) || fe.status === 'ISSUED';
    return !(hasScores || hasCert);
  };
  const alumniBatchScopedAll = (isAlumniPanel && window._alumniFilterBatchId && window._alumniFilterBatchId !== 'all')
    ? rosterScopeStudents.filter(s => isStudentAlumni(s) && s.batch_id === window._alumniFilterBatchId)
    : [];

  const filteredGridData = rosterScopeStudents.filter(s => {
    if (isAlumniPanel) {
      if (!isStudentAlumni(s)) return false;
      if (window._alumniFilterBatchId && window._alumniFilterBatchId !== 'all') {
        if (s.batch_id !== window._alumniFilterBatchId) return false;
        if (window._studentRosterTab === 'withdrawn') return isStudentWithdrawn(s);
        return !isStudentWithdrawn(s);
      }
      if (window._alumniFilterProgramId === 'withdrawn' || window._studentRosterTab === 'withdrawn') {
        return isStudentWithdrawn(s);
      }
      if (window._alumniFilterProgramId && window._alumniFilterProgramId !== 'all' && window._alumniFilterProgramId !== 'final-grades') {
        if (s.program_id !== window._alumniFilterProgramId) return false;
      }
      return !isStudentWithdrawn(s);
    }
    if (currentBatchStatus === 'active') {
      return isStudentActive(s);
    }
    if (currentBatchStatus === 'missing_demo') {
      if (!isStudentActive(s)) return false;
      const noBp = !(s.birthplace && String(s.birthplace).trim());
      const noAddr = !(s.village && String(s.village).trim()) && !(s.district && String(s.district).trim()) && !(s.city && String(s.city).trim());
      return noBp || noAddr;
    }
    if (currentBatchStatus === 'inactive' || currentBatchStatus === 'hold_inactive') {
      return isStudentInactive(s);
    }
    return !isStudentAlumni(s); // 'all' active and inactive students in this batch
  });
  window._currentStudentsGridData = filteredGridData;

  // Batches belonging to current active program
  const programBatches = (allBatches || []).filter(b => b.program_id === currentProgramId);

  const remediationPendingCount = filteredGridData.filter(s => s.remediationPending).length;

  // Update sidebar badge
  const rosterNavBtn = document.querySelector(`.sidebar-program-item[data-program-id="${currentProgramId}"]`) || document.querySelector('.admin-nav-item[data-sub="students"]');
  if (rosterNavBtn && !isAlumniPanel) {
    const existingBadge = rosterNavBtn.querySelector('.remediation-sidebar-badge');
    if (existingBadge) existingBadge.remove();
    if (remediationPendingCount > 0) {
      rosterNavBtn.insertAdjacentHTML('beforeend', `<span class="remediation-sidebar-badge badge badge-warning" style="margin-left:auto;font-size: 12px;padding:0.1rem 0.3rem;">${remediationPendingCount}</span>`);
    }
  }

  // Keyboard Quick-Switch (Hotkeys: 1 for Data, 2 for Raport, 3 for Hold & Inactive, 4 for All)
  if (!window._rosterHotkeysBound) {
    window._rosterHotkeysBound = true;
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (window._currentSection !== 'students' && window._activeSectionAlias !== 'students' && window._currentSection !== 'alumni') return;

      if (e.key === '1') {
        window._switchStudentRosterTab('data');
        showToast('Tab: Students Data', 'info');
      } else if (e.key === '2') {
        window._switchStudentRosterTab('raport');
        showToast("Tab: Student's Raport", 'info');
      } else if (e.key === '3') {
        window._switchStudentRosterTab('inactive');
        showToast('Tab: Inactive', 'info');
      } else if (e.key === '4') {
        window._switchStudentRosterTab('all');
        showToast('Tab: All Students', 'info');
      }
    });
  }

  if (!window._studentRosterTab) {
    try {
      window._studentRosterTab = localStorage.getItem('topscore_student_roster_tab') || 'data';
    } catch (_) {
      window._studentRosterTab = 'data';
    }
  }
  if (isCampProgram) {
    if (!window._raportPage) {
      try { window._raportPage = parseInt(localStorage.getItem('topscore_student_raport_page') || '1', 10); } catch (_) { window._raportPage = 1; }
      if (![1, 2, 3].includes(window._raportPage)) window._raportPage = 1;
    }
    if (!window._attendancePage) {
      try { window._attendancePage = parseInt(localStorage.getItem('topscore_student_attendance_page') || '1', 10); } catch (_) { window._attendancePage = 1; }
      if (![1, 2, 3].includes(window._attendancePage)) window._attendancePage = 1;
    }
  }
  if (!window._batchAttendanceViewMode) {
    try { window._batchAttendanceViewMode = localStorage.getItem('topscore_batch_att_view_mode') || 'weekly'; } catch (_) { window._batchAttendanceViewMode = 'weekly'; }
    if (!['weekly', 'daily'].includes(window._batchAttendanceViewMode)) window._batchAttendanceViewMode = 'weekly';
  }
  if (!window._batchAttendanceDailyClassId) {
    try { window._batchAttendanceDailyClassId = localStorage.getItem('topscore_batch_att_daily_class_id') || null; } catch (_) { window._batchAttendanceDailyClassId = null; }
  }

  window._switchRaportPage = (pageNum) => {
    window._raportPage = Number(pageNum) || 1;
    try { localStorage.setItem('topscore_student_raport_page', String(window._raportPage)); } catch (_) {}
    if (window._studentRosterTab !== 'raport') {
      window._studentRosterTab = 'raport';
      try { localStorage.setItem('topscore_student_roster_tab', 'raport'); } catch (_) {}
    }
    renderStudents(area, { isAlumniPanel });
  };

  window._switchAttendancePage = (pageNum) => {
    window._attendancePage = Number(pageNum) || 1;
    window._batchAttendanceDailyClassId = null;
    try {
      localStorage.setItem('topscore_student_attendance_page', String(window._attendancePage));
      localStorage.removeItem('topscore_batch_att_daily_class_id');
    } catch (_) {}
    if (window._studentRosterTab !== 'attendance') {
      window._studentRosterTab = 'attendance';
      try { localStorage.setItem('topscore_student_roster_tab', 'attendance'); } catch (_) {}
    }
    renderStudents(area, { isAlumniPanel });
  };

  window._switchBatchAttendanceMode = (mode) => {
    window._batchAttendanceViewMode = mode === 'daily' ? 'daily' : 'weekly';
    try { localStorage.setItem('topscore_batch_att_view_mode', window._batchAttendanceViewMode); } catch (_) {}
    if (typeof window._rerenderBatchAttendanceFast === 'function') {
      window._rerenderBatchAttendanceFast(window._batchAttendanceViewMode, window._batchAttendanceDailyClassId);
      return;
    }
    renderStudents(area, { isAlumniPanel });
  };

  window._switchBatchAttendanceDailyClass = (clsId) => {
    window._batchAttendanceDailyClassId = clsId || null;
    try {
      if (clsId) localStorage.setItem('topscore_batch_att_daily_class_id', clsId);
      else localStorage.removeItem('topscore_batch_att_daily_class_id');
    } catch (_) {}
    if (typeof window._rerenderBatchAttendanceFast === 'function') {
      window._rerenderBatchAttendanceFast(window._batchAttendanceViewMode, window._batchAttendanceDailyClassId);
      return;
    }
    renderStudents(area, { isAlumniPanel });
  };

  window._switchStudentRosterTab = async (tabId) => {
    if (window._studentRosterPendingEdits && window._studentRosterPendingEdits.size > 0 && typeof window._flushPendingStudentEdits === 'function') {
      const { savedCount, failedCount } = await window._flushPendingStudentEdits();
      if (failedCount > 0) showToast(`Saved ${savedCount} student(s), ${failedCount} failed.`, 'warning');
      else if (savedCount > 0) showToast(`Applied changes for ${savedCount} student${savedCount > 1 ? 's' : ''}`, 'success');
    }

    if (tabId === 'data' || tabId === 'active') {
      window._studentRosterTab = 'data';
      if (!isAlumniPanel) window._filterBatchStatus = 'active';
    } else if (tabId === 'raport' || tabId === 'raport-1' || tabId === 'raport-2' || tabId === 'raport-3') {
      window._studentRosterTab = 'raport';
      if (!isAlumniPanel) window._filterBatchStatus = 'active';
      if (tabId === 'raport-1') window._raportPage = 1;
      else if (tabId === 'raport-2') window._raportPage = 2;
      else if (tabId === 'raport-3') window._raportPage = 3;
      try { localStorage.setItem('topscore_student_raport_page', String(window._raportPage || 1)); } catch (_) {}
    } else if (tabId === 'final-exam') {
      window._studentRosterTab = 'final-exam';
      if (!isAlumniPanel) window._filterBatchStatus = 'active';
    } else if (tabId === 'certificate') {
      window._studentRosterTab = 'certificate';
      if (!isAlumniPanel) window._filterBatchStatus = 'active';
    } else if (tabId === 'withdrawn') {
      window._studentRosterTab = 'withdrawn';
    } else if (tabId === 'attendance' || tabId === 'attendance-1' || tabId === 'attendance-2' || tabId === 'attendance-3') {
      window._studentRosterTab = 'attendance';
      if (!isAlumniPanel) window._filterBatchStatus = 'active';
      if (tabId === 'attendance-1') window._attendancePage = 1;
      else if (tabId === 'attendance-2') window._attendancePage = 2;
      else if (tabId === 'attendance-3') window._attendancePage = 3;
      try { localStorage.setItem('topscore_student_attendance_page', String(window._attendancePage || 1)); } catch (_) {}
    } else if (tabId === 'inactive' || tabId === 'hold_inactive') {
      window._studentRosterTab = 'data';
      if (!isAlumniPanel) window._filterBatchStatus = 'inactive';
    } else if (tabId === 'missing_demo') {
      window._studentRosterTab = 'data';
      if (!isAlumniPanel) window._filterBatchStatus = 'missing_demo';
    } else if (tabId === 'all') {
      window._studentRosterTab = 'data';
      if (!isAlumniPanel) window._filterBatchStatus = 'all';
    }
    try { localStorage.setItem('topscore_student_roster_tab', window._studentRosterTab || 'data'); } catch (_) {}
    renderStudents(area, { isAlumniPanel });
  };

  if (isAlumniPanel) {
    const activeTenant = typeof window.getActiveTenant === 'function' ? window.getActiveTenant() : 'ALL';
    const isProgAllowedInTenant = (p) => {
      if (activeTenant === 'ALL') return true;
      if (typeof window.isProgramInTenant === 'function') {
        return window.isProgramInTenant(p?.name || p?.program_name, p?.institution_id, activeTenant);
      }
      return true;
    };
    const progById = new Map((allPrograms || []).map(p => [p.id, p]));
    const allAlumniScoped = gridData.filter(s => {
      if (!isStudentAlumni(s)) return false;
      if (activeTenant === 'ALL') return true;
      const p = progById.get(s.program_id);
      return isProgAllowedInTenant(p);
    });
    const allAlumni = allAlumniScoped.filter(s => !isStudentWithdrawn(s));
    const totalAlumni = allAlumni.length;
    const totalWithdrawn = allAlumniScoped.filter(isStudentWithdrawn).length;

    // Detect alumni distribution per program (Graduates only)
    const alumniProgramCounts = new Map();
    allAlumni.forEach(s => {
      const pId = s.program_id || 'unknown';
      alumniProgramCounts.set(pId, (alumniProgramCounts.get(pId) || 0) + 1);
    });

    // Sort programs alphabetically by name (User directive: "urutkan panel dengan cra nama program dengan alpabet")
    const relevantPrograms = (allPrograms || []).filter(p => {
      return isProgAllowedInTenant(p) && (alumniProgramCounts.has(p.id) || p.is_active !== false);
    }).sort((a, b) => {
      return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
    });

    let activeAlumniProgId = window._alumniFilterProgramId || 'all';
    if (activeAlumniProgId !== 'all' && activeAlumniProgId !== 'final-grades' && activeAlumniProgId !== 'withdrawn' && !relevantPrograms.some(p => p.id === activeAlumniProgId)) {
      activeAlumniProgId = 'all';
      window._alumniFilterProgramId = 'all';
    }
    if (window._alumniFilterBatchId && window._alumniFilterBatchId !== 'all') {
      const bObj = (allBatches || []).find(b => b.id === window._alumniFilterBatchId);
      const bProg = bObj ? progById.get(bObj.program_id) : null;
      if (!bObj || !isProgAllowedInTenant(bProg)) {
        window._alumniFilterBatchId = 'all';
      }
    }

    window._switchAlumniProgram = async (progId) => {
      if (window._studentRosterPendingEdits && window._studentRosterPendingEdits.size > 0 && typeof window._flushPendingStudentEdits === 'function') {
        const { savedCount, failedCount } = await window._flushPendingStudentEdits();
        if (failedCount > 0) showToast(`Saved ${savedCount} student(s), ${failedCount} failed.`, 'warning');
        else if (savedCount > 0) showToast(`Applied changes for ${savedCount} student${savedCount > 1 ? 's' : ''}`, 'success');
      }
      window._alumniFilterProgramId = progId;
      window._alumniFilterBatchId = 'all';
      renderStudents(area, { isAlumniPanel });
    };

    // User directive: "urutkan panel dengan cra nama program dengan alpabet, tapi all alumni taruh paling akhir"
    const alumniTopTabs = [
      ...relevantPrograms.map(p => {
        const count = alumniProgramCounts.get(p.id) || 0;
        return {
          id: p.id,
          icon: getSvgIcon('book-open', 14),
          label: p.name,
          val: count,
          valColor: count > 0 ? 'var(--clr-accent-1)' : '#94a3b8'
        };
      }),
      {
        id: 'all',
        icon: getSvgIcon('graduation-cap', 14),
        label: 'All Alumni',
        val: totalAlumni,
        valColor: 'var(--quad-d)'
      },
      {
        id: 'final-grades',
        icon: getSvgIcon('award', 14),
        label: 'Final Grades',
        val: totalAlumni,
        valColor: 'var(--grade-b)'
      },
      {
        id: 'withdrawn',
        icon: getSvgIcon('user-x', 14) || getSvgIcon('slash', 14),
        label: 'Withdrawn',
        val: totalWithdrawn,
        valColor: 'var(--grade-e, #ef4444)'
      }
    ];

    const hasSelectedAlumniBatch = Boolean(window._alumniFilterBatchId && window._alumniFilterBatchId !== 'all');
    const useUnifiedAlumniBatchTabs = hasSelectedAlumniBatch || relevantPrograms.length <= 1;
    if (window.setTopbarTabs) {
      if (useUnifiedAlumniBatchTabs) {
        const scopedAlumniSource = hasSelectedAlumniBatch ? alumniBatchScopedAll : allAlumniScoped;
        const gradCount = scopedAlumniSource.filter(s => !isStudentWithdrawn(s)).length;
        const withdrawnCount = scopedAlumniSource.filter(isStudentWithdrawn).length;
        const batchTopTabs = [
          { id: 'data', icon: getSvgIcon('user', 14), label: 'Students', val: gradCount, valColor: 'var(--clr-accent-1)' },
          { id: 'raport', icon: getSvgIcon('award', 14), label: 'Grade', val: gradCount, valColor: 'var(--grade-b)' },
          { id: 'attendance', icon: getSvgIcon('clock', 14), label: 'Attendance', val: gradCount, valColor: 'var(--primary-tactical)' },
          ...(isCampProgram ? [
            { id: 'final-exam', icon: getSvgIcon('check-circle', 14), label: 'Final Exam', val: gradCount, valColor: 'var(--grade-star, #a855f7)' },
            { id: 'certificate', icon: getSvgIcon('award', 14), label: 'Certificate', val: gradCount, valColor: 'var(--grade-a, #22c55e)' }
          ] : []),
          { id: 'withdrawn', icon: getSvgIcon('user-x', 14) || getSvgIcon('slash', 14), label: 'Withdrawn', val: withdrawnCount, valColor: 'var(--grade-e, #ef4444)' }
        ];
        window.setTopbarTabs(batchTopTabs, window._studentRosterTab || 'data', 'window._switchStudentRosterTab');
      } else {
        window._studentRosterTab = 'data';
        window.setTopbarTabs(alumniTopTabs, activeAlumniProgId, 'window._switchAlumniProgram');
      }
    }
  } else {
    const activeCount = rosterScopeStudents.filter(isStudentActive).length;
    const inactiveCount = rosterScopeStudents.filter(isStudentInactive).length;
    const missingDemoCount = rosterScopeStudents.filter(s => {
      if (!isStudentActive(s)) return false;
      const noBp = !(s.birthplace && String(s.birthplace).trim());
      const noAddr = !(s.village && String(s.village).trim()) && !(s.district && String(s.district).trim()) && !(s.city && String(s.city).trim());
      return noBp || noAddr;
    }).length;
    const totalCount = rosterScopeStudents.filter(s => !isStudentAlumni(s)).length;
    window._rosterCounts = { active: activeCount, inactive: inactiveCount, missingDemo: missingDemoCount, total: totalCount };

    if (window.setTopbarTabs) {
      const activeTopTab = (window._filterBatchStatus === 'inactive' || window._filterBatchStatus === 'all' || window._filterBatchStatus === 'missing_demo')
        ? 'data'
        : (window._studentRosterTab || 'data');
      const topTabs = [
        { id: 'data', icon: getSvgIcon('user', 14), label: 'Students', val: activeCount, valColor: 'var(--clr-accent-1)' },
        { id: 'raport', icon: getSvgIcon('award', 14), label: 'Grade', val: activeCount, valColor: 'var(--grade-b)' },
        { id: 'attendance', icon: getSvgIcon('clock', 14), label: 'Attendance', val: activeCount, valColor: 'var(--primary-tactical)' },
        ...(isCampProgram ? [
          { id: 'final-exam', icon: getSvgIcon('check-circle', 14), label: 'Final Exam', val: activeCount, valColor: 'var(--grade-star, #a855f7)' },
          { id: 'certificate', icon: getSvgIcon('award', 14), label: 'Certificate', val: activeCount, valColor: 'var(--grade-a, #22c55e)' }
        ] : [])
      ];
      window.setTopbarTabs(topTabs, activeTopTab, 'window._switchStudentRosterTab');
    }
  }

  const alumniBatches = (allBatches || []).filter(b => {
    if (window._alumniFilterProgramId && window._alumniFilterProgramId !== 'all' && window._alumniFilterProgramId !== 'final-grades' && window._alumniFilterProgramId !== 'withdrawn') {
      return b.program_id === window._alumniFilterProgramId;
    }
    return !currentProgramId || b.program_id === currentProgramId;
  }).slice().sort((a, b) => String(b.name || '').localeCompare(String(a.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
  const alumniBatchOptions = alumniBatches.map(b => `<option value="${b.id}" ${window._alumniFilterBatchId === b.id ? 'selected' : ''}>${b.name}</option>`).join('');

  // Raised Table Layout (User Directive: Strip bulky header & middle filter bar; table header sits directly beneath top panel)
  area.innerHTML = `
    ${totalDuplicates > 0 ? `
      <div class="p-3 rounded d-flex align-center justify-between" style="background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);color:var(--grade-c, #facc15);margin-bottom:10px !important;">
        <div class="d-flex align-center gap-3">
          <span style="color:var(--grade-c, #facc15);display:flex;align-items:center;">${getSvgIcon('alert-triangle', 20)}</span>
          <div>
            <div class="fw-700 text-sm" style="font-size: 12px;color:#cccccc;">Detected ${totalDuplicates} Duplicate Student Profiles</div>
            <div class="text-xs text-muted" style="font-size:12px;color:rgba(255,255,255,0.75) !important;">
              Found ${duplicateGroups.length} groups of duplicate student profiles. Merge them to unify their Test progress.
            </div>
          </div>
        </div>
        <button class="btn btn-warning btn-sm" id="btn-banner-merge-duplicates" style="background:var(--dark-chrome, #222222);color:var(--grade-c, #facc15);font-size: 12px;font-weight:var(--fw-strong);border:none;border-radius:10px;padding:6px 10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;box-shadow:none;transition:all 0.15s ease;"
          onmouseover="this.style.background='var(--grade-c, #facc15)';this.style.color='#ffffff';"
          onmouseout="this.style.background='transparent';this.style.color='var(--grade-c, #facc15)';">
          ${getSvgIcon('alert-triangle', 14)} Resolve All Duplicates
        </button>
      </div>
    ` : ''}

    <div id="student-grid-container" style="flex:1 1 0; min-height:0; display:flex; flex-direction:column;"></div>

  `;

  // Track remote database column support to prevent console spam
  let _dbHasAddressColumns = true;

  // Pending inline edits queue (deferred until Done Editing is clicked)
  const pendingStudentEdits = new Map();
  window._studentRosterPendingEdits = pendingStudentEdits;
  window._isHandlingRosterDoneEditing = false;
  window._rerenderCurrentStudentRoster = () => renderStudents(area, { isAlumniPanel });

  const ADDRESS_FIELDS = ['province', 'city', 'district', 'village'];
  const hasAddressField = (obj) => ADDRESS_FIELDS.some(f => Object.prototype.hasOwnProperty.call(obj, f));
  const clearDemographicFallbackKeys = (studentId, fields) => {
    try {
      const fallbackKey = 'topscore_student_demographics_fallback';
      const cache = JSON.parse(localStorage.getItem(fallbackKey) || '{}');
      if (cache[studentId]) {
        fields.forEach(f => { delete cache[studentId][f]; });
        if (Object.keys(cache[studentId]).length === 0) delete cache[studentId];
        localStorage.setItem(fallbackKey, JSON.stringify(cache));
      }
    } catch (_) {}
  };

  async function flushPendingStudentEdits() {
    if (window._isFlushingRosterEdits) return { savedCount: 0, needsRefresh: false, failedCount: 0 };
    window._isFlushingRosterEdits = true;
    try {
      const gridEl = document.getElementById('student-grid-container');
      if (document.activeElement && gridEl && gridEl.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      if (pendingStudentEdits.size === 0) {
        return { savedCount: 0, needsRefresh: false, failedCount: 0 };
      }

      const entries = Array.from(pendingStudentEdits.entries());
      let savedCount = 0;
      let failedCount = 0;
      let needsRefresh = false;
      let anyDbSuccess = false;

      if (typeof showLoading === 'function') showLoading('Saving changes...');

      // 1. Persist any local-only address fallbacks
      entries.forEach(([studentId, entry]) => {
        if (entry.localFallback && Object.keys(entry.localFallback).length > 0) {
          try {
            const fallbackKey = 'topscore_student_demographics_fallback';
            const cache = JSON.parse(localStorage.getItem(fallbackKey) || '{}');
            cache[studentId] = Object.assign(cache[studentId] || {}, entry.localFallback);
            localStorage.setItem(fallbackKey, JSON.stringify(cache));
            entry.localFallback = {};
          } catch (_) {}
        }
      });

      // 2. Persist database updates (batching identical status/field payloads to minimize Supabase requests)
      const dbEntries = entries.filter(([, entry]) => entry.updates && Object.keys(entry.updates).length > 0);
      if (dbEntries.length > 0) {
        const sb = await getSupabase();
        if (!sb) {
          if (typeof hideLoading === 'function') hideLoading();
          showToast('Database connection failed while saving changes.', 'error');
          return { savedCount: 0, needsRefresh: false, failedCount: dbEntries.length };
        }

        const batchGroups = new Map();
        const individualEntries = [];

        for (const [studentId, entry] of dbEntries) {
          const upd = { ...entry.updates };
          if (upd.pin) {
            individualEntries.push([studentId, entry, upd]);
          } else {
            const sig = JSON.stringify(Object.keys(upd).sort().map(k => [k, upd[k]]));
            if (!batchGroups.has(sig)) batchGroups.set(sig, { upd, items: [] });
            batchGroups.get(sig).items.push([studentId, entry]);
          }
        }

        for (const { upd, items } of batchGroups.values()) {
          const ids = items.map(([id]) => id);
          const { error } = await sb.from('students').update(upd).in('id', ids);
          if (!error) {
            anyDbSuccess = true;
            savedCount += items.length;
            for (const [id, entry] of items) {
              if (entry.needsRefresh) needsRefresh = true;
              clearDemographicFallbackKeys(id, Object.keys(upd));
              if (hasAddressField(upd)) _dbHasAddressColumns = true;
              pendingStudentEdits.delete(id);
            }
          } else {
            for (const [id, entry] of items) {
              individualEntries.push([id, entry, { ...upd }]);
            }
          }
        }

        for (const [studentId, entry, upd] of individualEntries) {
          if (upd.pin) {
            upd.pin_hash = await sha256(upd.pin);
          }
          let { error } = await sb.from('students').update(upd).eq('id', studentId);
          if (error && error.message && error.message.includes('pin') && upd.pin) {
            const hashOnly = { ...upd };
            delete hashOnly.pin;
            const retry = await sb.from('students').update(hashOnly).eq('id', studentId);
            if (!retry.error) error = null;
          }
          if (!error) {
            anyDbSuccess = true;
            savedCount += 1;
            if (entry.needsRefresh) needsRefresh = true;
            clearDemographicFallbackKeys(studentId, Object.keys(upd));
            if (hasAddressField(upd)) _dbHasAddressColumns = true;
            pendingStudentEdits.delete(studentId);
          } else if (error.message && (error.message.includes('column') || error.code === 'PGRST204') && hasAddressField(upd)) {
            _dbHasAddressColumns = false;
            const nonAddrUpd = {};
            const addrCache = {};
            for (const [k, v] of Object.entries(upd)) {
              if (ADDRESS_FIELDS.includes(k)) addrCache[k] = v;
              else nonAddrUpd[k] = v;
            }
            try {
              const fallbackKey = 'topscore_student_demographics_fallback';
              const cache = JSON.parse(localStorage.getItem(fallbackKey) || '{}');
              cache[studentId] = Object.assign(cache[studentId] || {}, addrCache);
              localStorage.setItem(fallbackKey, JSON.stringify(cache));
            } catch (_) {}
            if (Object.keys(nonAddrUpd).length > 0) {
              const retryNonAddr = await sb.from('students').update(nonAddrUpd).eq('id', studentId);
              if (!retryNonAddr.error) {
                anyDbSuccess = true;
                savedCount += 1;
                if (entry.needsRefresh) needsRefresh = true;
                pendingStudentEdits.delete(studentId);
              } else {
                failedCount += 1;
                console.error('Failed to save student edit:', studentId, retryNonAddr.error);
              }
            } else {
              savedCount += 1;
              pendingStudentEdits.delete(studentId);
            }
          } else {
            failedCount += 1;
            console.error('Failed to save student edit:', studentId, error);
          }
        }
      } else {
        for (const [studentId] of entries) {
          savedCount += 1;
          pendingStudentEdits.delete(studentId);
        }
      }

      if (anyDbSuccess) {
        clearAdminCache('students');
      }

      if (gridEl) {
        gridEl.querySelectorAll('td[data-pending-edit="true"]').forEach(td => {
          const ctrl = td.querySelector('[data-id]');
          const sid = ctrl?.dataset?.id;
          if (!sid || !pendingStudentEdits.has(sid)) {
            delete td.dataset.pendingEdit;
            td.style.background = '';
            td.style.boxShadow = '';
          }
        });
      }

      if (typeof hideLoading === 'function') hideLoading();
      return { savedCount, needsRefresh, failedCount };
    } finally {
      window._isFlushingRosterEdits = false;
    }
  }
  window._flushPendingStudentEdits = flushPendingStudentEdits;

  function buildRosterViewSwitcherHtml() {
    if (isAlumniPanel) return '';
    const statusVal = window._filterBatchStatus === 'inactive'
      ? 'inactive'
      : (window._filterBatchStatus === 'missing_demo'
        ? 'missing_demo'
        : (window._filterBatchStatus === 'all' ? 'all' : 'data'));
    const activeView = (statusVal === 'inactive' || statusVal === 'all' || statusVal === 'missing_demo')
      ? 'data'
      : (window._studentRosterTab || 'data');

    if (activeView === 'data') {
      const rc = window._rosterCounts || { active: 0, inactive: 0, missingDemo: 0, total: 0 };
      return `
        <select id="select-roster-status-filter" onchange="if(typeof window._switchStudentRosterTab==='function')window._switchStudentRosterTab(this.value);" style="height:30px;min-height:30px;max-height:30px;background:#0b1324;color:#f8fafc;border:1px solid #334155;border-radius:10px;padding:0 10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;margin-right:8px;" title="Filter student status">
          <option value="data" style="background:var(--hdr-dark);color:#f8fafc;" ${statusVal === 'data' ? 'selected' : ''}>Active (${rc.active})</option>
          <option value="missing_demo" style="background:var(--hdr-dark);color:#facc15;" ${statusVal === 'missing_demo' ? 'selected' : ''}>Missing Demographic (${rc.missingDemo || 0})</option>
          <option value="inactive" style="background:var(--hdr-dark);color:#f8fafc;" ${statusVal === 'inactive' ? 'selected' : ''}>Inactive (${rc.inactive})</option>
          <option value="all" style="background:var(--hdr-dark);color:#f8fafc;" ${statusVal === 'all' ? 'selected' : ''}>All Students (${rc.total})</option>
        </select>
      `;
    }

    if (activeView === 'raport' && isCampProgram) {
      return `
        <div class="raport-page-switcher desk-level-switcher" style="margin-right:8px;">
          <span class="desk-level-label">STEP:</span>
          <button type="button" class="desk-lvl-btn lvl-1 ${window._raportPage === 1 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchRaportPage==='function')window._switchRaportPage(1);" title="1st Step Grade (5 Classes)">1st</button>
          <button type="button" class="desk-lvl-btn lvl-2 ${window._raportPage === 2 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchRaportPage==='function')window._switchRaportPage(2);" title="2nd Step Grade (5 Classes)">2nd</button>
          <button type="button" class="desk-lvl-btn lvl-3 ${window._raportPage === 3 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchRaportPage==='function')window._switchRaportPage(3);" title="3rd Step Grade (5 Classes)">3rd</button>
        </div>
      `;
    }

    if (activeView === 'attendance' && isCampProgram) {
      return `
        <div class="attendance-page-switcher desk-level-switcher" style="margin-right:8px;">
          <span class="desk-level-label">STEP:</span>
          <button type="button" class="desk-lvl-btn lvl-1 ${window._attendancePage === 1 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchAttendancePage==='function')window._switchAttendancePage(1);" title="1st Step Attendance">1st</button>
          <button type="button" class="desk-lvl-btn lvl-2 ${window._attendancePage === 2 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchAttendancePage==='function')window._switchAttendancePage(2);" title="2nd Step Attendance">2nd</button>
          <button type="button" class="desk-lvl-btn lvl-3 ${window._attendancePage === 3 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchAttendancePage==='function')window._switchAttendancePage(3);" title="3rd Step Attendance">3rd</button>
        </div>
      `;
    }

    return '';
  }

  // ── Canonical Bottom Infobar (single sub-panel, always visible) ──────────────
  function syncStudentRosterBottomInfobar() {
    if (typeof window.setBottomInfobar !== 'function') return;
    const count = filteredGridData.length;
    const eligibleStudents = filteredGridData.filter(s => s.isEligibleNext && !s.isAlumni && s.studentLevelNum !== 0 && s.studentLevelNum !== 99);
    const eligibleCount = eligibleStudents.length;

    const isRaportTabActive = (window._studentRosterTab === 'raport');
    const isFinalExamActive = (window._studentRosterTab === 'final-exam');
    const isCertificateActive = (window._studentRosterTab === 'certificate');

    const levelSwitcherHtml = buildRosterViewSwitcherHtml();

    const leftHtml = `<div style="display:inline-flex;align-items:center;gap:8px;font-size: 12px;color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);">
      ${levelSwitcherHtml}
      ${currentBatchStatus === 'alumni' ? `<select id="select-alumni-batch-infobar" style="background:#222222;color:#ffffff;border:1px solid #444444;border-radius:10px;padding:0 10px;font-size:12px;height:30px;min-width:170px;">
        <option value="all" ${(!window._alumniFilterBatchId || window._alumniFilterBatchId === 'all') ? 'selected' : ''}>All Graduating Batches</option>
        ${alumniBatchOptions}
      </select>` : ''}
    </div>`;

    const neutralGhostBtn = 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;background:var(--dark-chrome, #222222);border:none;color:#e5e7eb;transition:background 0.15s ease, color 0.15s ease;';
    const nextBtnTitle = eligibleCount > 0
      ? `Promote ${eligibleCount} eligible student(s) to next level or Alumni`
      : 'Click to view promotion requirements and pending exam progress';

    const isEditOn = typeof window.getGlobalEditMode === 'function' ? window.getGlobalEditMode() : false;
    const pendingCount = pendingStudentEdits.size;
    const editBtnStyle = isEditOn
      ? 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--quad-c);border:none;color:#ffffff;transition:background 0.15s ease, color 0.15s ease;'
      : neutralGhostBtn;
    const editBtnLabel = isEditOn
      ? `${getSvgIcon('check-circle', 14)} Done Editing${pendingCount > 0 ? ` (${pendingCount})` : ''}`
      : `${getSvgIcon('edit', 14)} Edit Mode`;

    const rightHtml = `<div style="display:inline-flex;align-items:center;gap:8px;overflow-y:hidden;">
      ${currentBatchStatus !== 'alumni' ? `
        <button type="button" class="btn btn-sm" id="btn-promote-all-eligible" style="${neutralGhostBtn}" title="${nextBtnTitle}">${getSvgIcon('chevrons-up', 14)} ${isCampProgram ? 'STEP UP ALL' : 'LEVEL UP ALL'} (${eligibleCount} Eligible)</button>
      ` : ''}
      <button type="button" class="btn btn-sm" id="btn-add-student-direct" style="${neutralGhostBtn}" title="Register New Student">${getSvgIcon('plus', 14)} Add Student</button>
      <button type="button" class="btn btn-sm" id="btn-import-students-direct" style="${neutralGhostBtn}" title="Import Students from Excel / CSV">${getSvgIcon('upload', 14)} Import Excel / CSV</button>
      <button type="button" class="btn btn-sm" id="btn-toggle-roster-edit-mode" style="${editBtnStyle}" title="Toggle Inline Edit Mode (Excel Gridlines)">${editBtnLabel}</button>
    </div>`;

    let centerHtml = `<div style="display:inline-flex;align-items:center;gap:10px;font-size:12px;color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);">
      <span>${currentBatchStatus === 'alumni' ? `${getSvgIcon('graduation-cap', 12)} Alumni:` : 'Enrolled:'} <strong style="color:var(--admin-text-main, #f8fafc);">${count} Student${count !== 1 ? 's' : ''}</strong></span>
    </div>`;
    if (isFinalExamActive) {
      centerHtml = `
      <div style="display:inline-flex;align-items:center;gap:10px;font-size:12px;">
        <span style="color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);">Enrolled: <strong style="color:var(--admin-text-main, #f8fafc);">${count} Student${count !== 1 ? 's' : ''}</strong></span>
        <div style="display:inline-flex;align-items:center;gap:6px;background:#0b1324;border:1.5px solid #334155;border-radius:10px;padding:2px 10px;height:30px;box-sizing:border-box;">
          <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--primary-tactical);letter-spacing:0.04em;">FINAL EXAM</span>
        </div>
      </div>`;
    } else if (isCertificateActive) {
      centerHtml = `
      <div style="display:inline-flex;align-items:center;gap:10px;font-size:12px;">
        <span style="color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);">Enrolled: <strong style="color:var(--admin-text-main, #f8fafc);">${count} Student${count !== 1 ? 's' : ''}</strong></span>
        <div style="display:inline-flex;align-items:center;gap:6px;background:#0b1324;border:1.5px solid #334155;border-radius:10px;padding:2px 10px;height:30px;box-sizing:border-box;">
          <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--grade-a, #22c55e);letter-spacing:0.04em;">CERTIFICATE & PREDICATES</span>
        </div>
      </div>`;
    }
    window.setBottomInfobar(leftHtml, rightHtml, centerHtml);

    // Direct synchronous button bindings (No requestAnimationFrame async gap)
    const toggleEditBtn = document.getElementById('btn-toggle-roster-edit-mode');
    if (toggleEditBtn) {
      toggleEditBtn.onclick = async () => {
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
        const isCurrentlyEditOn = typeof window.getGlobalEditMode === 'function' ? window.getGlobalEditMode() : false;
        if (isCurrentlyEditOn) {
          window._isHandlingRosterDoneEditing = true;
          try {
            const { savedCount, needsRefresh, failedCount } = await flushPendingStudentEdits();
            if (failedCount === 0 && typeof window.toggleGlobalEditMode === 'function') {
              window.toggleGlobalEditMode();
            }
            syncStudentRosterBottomInfobar();
            if (failedCount > 0) {
              showToast(`Saved ${savedCount} student(s), ${failedCount} failed. Fix or retry Done Editing.`, 'warning');
            } else if (savedCount > 0) {
              showToast(`Applied changes for ${savedCount} student${savedCount > 1 ? 's' : ''}`, 'success');
            } else {
              showToast('Master Edit Mode OFF', 'success');
            }
            if (failedCount === 0 && (needsRefresh || window._studentRosterTab === 'raport')) {
              renderStudents(area, { isAlumniPanel });
            }
          } finally {
            window._isHandlingRosterDoneEditing = false;
          }
        } else if (typeof window.toggleGlobalEditMode === 'function') {
          const newState = window.toggleGlobalEditMode();
          syncStudentRosterBottomInfobar();
          showToast(newState ? 'Master Edit Mode ON (Inline Excel Grid)' : 'Master Edit Mode OFF', newState ? 'info' : 'success');
        }
      };
    }

    if (!window._rosterEditModeListenerBound) {
      window._rosterEditModeListenerBound = true;
      window.addEventListener('admin-edit-mode-changed', async (ev) => {
        if (typeof window._syncStudentRosterBottomInfobar === 'function') {
          window._syncStudentRosterBottomInfobar();
        }
        if (ev?.detail?.active === false && !window._isHandlingRosterDoneEditing) {
          const hasPending = window._studentRosterPendingEdits && window._studentRosterPendingEdits.size > 0;
          if (hasPending && typeof window._flushPendingStudentEdits === 'function') {
            const { savedCount, needsRefresh, failedCount } = await window._flushPendingStudentEdits();
            if (typeof window._syncStudentRosterBottomInfobar === 'function') {
              window._syncStudentRosterBottomInfobar();
            }
            if (failedCount > 0) {
              showToast(`Saved ${savedCount} student(s), ${failedCount} failed.`, 'warning');
            } else if (savedCount > 0) {
              showToast(`Applied changes for ${savedCount} student${savedCount > 1 ? 's' : ''}`, 'success');
            }
            if ((needsRefresh || window._studentRosterTab === 'raport') && typeof window._rerenderCurrentStudentRoster === 'function') {
              window._rerenderCurrentStudentRoster();
            }
          }
        }
      });
    }

    const activeBatchId = window._filterBatchId || null;
    const addStudentBtn = document.getElementById('btn-add-student-direct');
    if (addStudentBtn) {
      addStudentBtn.onclick = () => {
        if (typeof window.openStudentFullEdit === 'function') {
          window.openStudentFullEdit({ program_id: currentProgramId, batch_id: activeBatchId }, () => renderStudents(area, { isAlumniPanel }));
        }
      };
    }
    const importStudentsBtn = document.getElementById('btn-import-students-direct');
    if (importStudentsBtn) {
      importStudentsBtn.onclick = () => {
        if (typeof window.loadSection === 'function') {
          window.loadSection('student-registration');
        } else if (typeof window.renderStudentsRegistration === 'function') {
          window.renderStudentsRegistration(area);
        }
      };
    }
    const promoteAllBtn = document.getElementById('btn-promote-all-eligible');
    if (promoteAllBtn) {
      promoteAllBtn.onclick = () => {
        if (typeof window.promoteAllEligibleStudents === 'function') {
          window.promoteAllEligibleStudents();
        }
      };
    }

    const alumniBatchSelectInfobar = document.getElementById('select-alumni-batch-infobar');
    if (alumniBatchSelectInfobar) {
      alumniBatchSelectInfobar.onchange = (e) => {
        window._alumniFilterBatchId = e.target.value;
        renderStudents(area, { isAlumniPanel });
      };
    }
  }
  window._syncStudentRosterBottomInfobar = syncStudentRosterBottomInfobar;
  syncStudentRosterBottomInfobar();

  // Bind Buttons
  const addBtn = document.getElementById('students-add-shortcut');
  if (addBtn) addBtn.onclick = () => window.openStudentFullEdit({ program_id: currentProgramId }, () => window.loadSection('students'));

  const mergeBtn = document.getElementById('students-merge-shortcut');
  if (mergeBtn) mergeBtn.onclick = () => { if (window.openDuplicateStudentsModal) window.openDuplicateStudentsModal(); };

  const mergeBannerBtn = document.getElementById('btn-banner-merge-duplicates');
  if (mergeBannerBtn) mergeBannerBtn.onclick = () => { if (window.openDuplicateStudentsModal) window.openDuplicateStudentsModal(); };

  // Global Export Function (callable from dedicated Import Students tab & DataGrid toolbar)
  window.exportStudentsGradebook = async () => {
    if (!filteredGridData || !filteredGridData.length) {
      showToast('No students to export.', 'info');
      return;
    }

    const headers = [
      'Institution', 'Program', 'Batch', 'Current Level', 'Student Name', 'Gender', 'Birthplace', 'DOB', 'Age', 'Religion', 'Education',
      'Exam 1 (Theme A) Pts', 'Exam 2 (Theme B) Pts', 'Exam 3 (Theme C) Pts', 'Exam 4 (Theme D) Pts',
      'Total Exam Pts', 'Rate (%)', 'Grade', 'Status'
    ];
    const rows = filteredGridData.map(s => {
      let e1 = '—', e2 = '—', e3 = '—', e4 = '—';
      if (activeClassColumns && activeClassColumns.length > 0) {
        const cId = activeClassColumns[0].id;
        if (s[`_cls_exam1_${cId}`] >= 0) e1 = s[`_cls_exam1_${cId}`];
        if (s[`_cls_exam2_${cId}`] >= 0) e2 = s[`_cls_exam2_${cId}`];
        if (s[`_cls_exam3_${cId}`] >= 0) e3 = s[`_cls_exam3_${cId}`];
        if (s[`_cls_exam4_${cId}`] >= 0) e4 = s[`_cls_exam4_${cId}`];
      }
      return {
        'Institution': s.instName || '—',
        'Program': s.progName || '—',
        'Batch': s.batchName || '—',
        'Current Level': s.levelName || '—',
        'Student Name': s.displayName || s.name || '—',
        'Gender': (s.gender || '').toUpperCase() || '—',
        'Birthplace': s.birthplace || '—',
        'DOB': formatBirthDate(s.birth_date),
        'Age': s.ageDisplay || '—',
        'Religion': s.religion || '—',
        'Education': formatLastEducation(s.education),
        'Exam 1 (Theme A) Pts': e1,
        'Exam 2 (Theme B) Pts': e2,
        'Exam 3 (Theme C) Pts': e3,
        'Exam 4 (Theme D) Pts': e4,
        'Total Exam Pts': s.totalEarnedScore ?? 0,
        'Rate (%)': s.overallScoreStr || '—',
        'Grade': s.globalGrade || '—',
        'Status': s.is_active !== false ? 'Active' : 'Inactive'
      };
    });

    try {
      const XLSX = await ensureXlsxLoaded();
      const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
      ws['!cols'] = [
        { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 14 }, { wch: 25 }, { wch: 8 }, { wch: 8 },
        { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 20 },
        { wch: 15 }, { wch: 10 }, { wch: 8 }, { wch: 10 }
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Gradebook");
      XLSX.writeFile(wb, `Gradebook_${(window._selectedProgramName || 'Program')}_${(window._filterBatchName || 'Batch')}.xlsx`);
      showToast('Exported student gradebook successfully!', 'success');
    } catch (err) {
      console.error("Export error:", err);
      showToast('Export failed. Make sure the XLSX library is loaded.', 'error');
    }
  };

  // Detailed Modal for Curriculum Breakdown (40 Tests Pacing)
  window.showStudentProgressDetails = async function(studentId) {
    const rec = (filteredGridData || gridData || []).find(d => d.id === studentId);
    if (!rec) return;
    // On-demand photo fetch for detail modal (IndexedDB cache first)
    if (!rec.photo_url && rec.id) {
      await ensurePhotoCacheLoaded();
      const cached = getCachedStudentPhoto(rec.id);
      if (cached) {
        rec.photo_url = cached;
      } else {
        try {
          const sb = await getSupabase();
          const { data: pData } = await sb.from('students').select('photo_url').eq('id', rec.id).maybeSingle();
          if (pData?.photo_url) {
            rec.photo_url = pData.photo_url;
            setCachedStudentPhoto(rec.id, pData.photo_url);
          }
        } catch (_) {}
      }
    }
    const existing = document.getElementById('prog-details-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'prog-details-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:var(--admin-bg-card, #111111);backdrop-filter: none;z-index:9999;display:flex;align-items:center;justify-content:center;overflow-y:auto;padding:20px;';

    const renderDetailRow = (r) => {
      const attId = r.attemptId;
      const isRem = Boolean(r.is_remedial_unlocked || r.is_remedial);
      const isForgiven = Boolean(r.is_forgiven);
      const scoreClickAttr = attId ? `onclick="window.open('result.html?attempt_id=${encodeURIComponent(attId)}&admin=1', '_blank'); event.stopPropagation();" style="cursor:pointer; text-decoration:underline;" title="View Exam Result Sheet"` : '';

      let actionHtml = '<span class="text-muted text-xs">—</span>';
      if (r.is_completed && attId) {
        if (isForgiven) {
          actionHtml = `
            <div style="display:inline-flex; align-items:center; gap:4px;">
              <span style="font-size:12px; color:var(--grade-e); font-weight:var(--fw-strong); text-shadow:none;" title="Legacy Record: ${escapeHtml(r.forgiven_reason || 'Legacy')}">LEGACY</span>
            </div>
          `;
        } else if (isRem) {
          actionHtml = `
            <div style="display:inline-flex; align-items:center; gap:4px;">
              <span style="font-size:12px; color:var(--grade-c); font-weight:var(--fw-strong); text-shadow:none;">REMEDIAL</span>
              <button class="btn btn-ghost btn-xs btn-prog-toggle-rem edit-mode-only" data-att-id="${attId}" data-set-remedial="false" style="padding:2px 6px; font-size: 12px;" title="Revert remedial status (return to normal)">${getSvgIcon('refresh', 12)}</button>
            </div>
          `;
        } else {
          actionHtml = `
            <div style="display:inline-flex; align-items:center; gap:4px;">
              <button class="btn btn-warning btn-xs btn-prog-toggle-rem edit-mode-only" data-att-id="${attId}" data-set-remedial="true" style="padding:3px 8px; font-size: 12px; font-weight:var(--fw-strong); background:var(--grade-c); color:#ffffff; border-radius:10px; display:inline-flex; align-items:center; gap:4px;" title="Mark this exam result as Remedial">
                ${getSvgIcon('target', 12)} Remedial
              </button>
            </div>
          `;
        }
      }

      let scoreDisplay = '—';
      if (r.bestPct != null) {
        scoreDisplay = `${r.bestPct}%`;
      }
      const scoreColor = isForgiven ? (TOPSCORE_COLORS?.E || 'var(--grade-e)') : (r.bestPct != null ? (typeof getGradeColorByScore === 'function' ? getGradeColorByScore(r.bestPct) : TOPSCORE_COLORS.STAR) : 'var(--clr-text-3)');
      const ptsDisplay = (r.bestScore != null && r.totalQuestions) ? `${r.bestScore}/${r.totalQuestions} pts` : '—';

      const statusColor = r.is_completed ? 'var(--grade-a)' : r.is_in_progress ? 'var(--grade-c)' : 'var(--clr-text-3)';
      const statusLabel = r.is_completed ? 'Completed' : r.is_in_progress ? 'In Progress' : 'Not Started';

      return `
        <tr>
          <td class="fw-600 text-sm" style="color:var(--clr-text-1);">
            <div style="display:flex;align-items:center;gap:6px;">
              <span>${escapeHtml(r.testTitle || '—')}</span>
              ${r.shellCode ? `<span style="font-size:12px;color:var(--admin-text-muted, #94a3b8);font-family: var(--font-body, 'Inter', sans-serif);text-shadow:none;">${escapeHtml(r.shellCode)}</span>` : ''}
            </div>
          </td>
          <td class="text-center">
            <span style="color:var(--admin-text-main, #cbd5e1);font-weight:var(--fw-strong);font-size:12px;white-space:nowrap;text-shadow:none;">
              ${escapeHtml(typeof toShortLevel === 'function' ? toShortLevel(r.levelNumber || r.levelName) : (r.levelName || `Level ${r.levelNumber}`))}
            </span>
          </td>
          <td class="text-center">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:${statusColor};text-shadow:none;">
              ${statusLabel}
            </span>
          </td>
          <td class="text-center">
            <div class="fw-700 text-sm" ${scoreClickAttr} style="color:${scoreColor};">
              ${scoreDisplay}
            </div>
            <div style="font-size: 12px;color:${scoreColor};font-weight:var(--fw-strong);">${ptsDisplay}</div>
          </td>
          <td class="text-center">
            ${actionHtml}
          </td>
        </tr>
      `;
    };

    const examRows = (rec.details || []).filter(r => r.isExam).map(renderDetailRow).join('');
    const taskRows = (rec.details || []).filter(r => !r.isExam).map(renderDetailRow).join('');

    modal.innerHTML = `
      <div style="background:var(--fm-bg-panel, #111111);border:1px solid var(--clr-border);border-radius:10px;width:100%;max-width:820px;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 20px 40px rgba(0,0,0,0.6);overflow:hidden;">
        <div style="padding:1.25rem 1.5rem;border-bottom:1px solid var(--clr-border);display:flex;justify-content:space-between;align-items:center;background:rgba(255,255,255,0.02);">
          <div class="d-flex align-center gap-3">
            ${renderStudentAvatarImg(rec.photo_url, rec.displayName || rec.name, rec.gender, 'width:30px;height:40px;aspect-ratio:3/4;border-radius:10px;object-fit:cover;border:1px solid var(--clr-border);')}
            <div>
              <h3 style="margin:0;font-size: 16px;color:var(--clr-text-1);">${escapeHtml(rec.displayName || rec.name)}</h3>
              <div class="text-xs text-muted" style="margin-top:2px;font-size:12px;">
                ${escapeHtml(rec.instName)} &bull; ${escapeHtml(rec.progName)} &bull; Batch ${escapeHtml(rec.batchName)}${rec.isRepeat && rec.originalBatchName ? ` <span style="font-size:12px;color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);">(Orig: Batch ${escapeHtml(rec.originalBatchName)})</span>` : ''} &bull; ${escapeHtml(rec.levelName)}
              </div>
            </div>
          </div>
        </div>
        <div style="padding:1.25rem 1.5rem;overflow-y:auto;flex:1;">
          <div class="d-flex gap-3 mb-4 flex-wrap" style="background:rgba(255,255,255,0.03);border:1px solid var(--clr-border);padding:0.9rem 1.2rem;border-radius:10px;">
            <div style="flex:1;min-width:90px;">
              <div class="text-xs text-muted">Assigned</div>
              <div class="fw-700" style="font-size: 16px;color:var(--clr-text-1);">${rec.totalAssigned}</div>
            </div>
            <div style="flex:1;min-width:90px;">
              <div class="text-xs text-muted">Completed</div>
              <div class="fw-700" style="font-size: 16px;color:var(--clr-success);">${rec.completedTests}</div>
            </div>
            <div style="flex:1;min-width:90px;">
              <div class="text-xs text-muted">In Progress</div>
              <div class="fw-700" style="font-size: 16px;color:var(--clr-warning);">${rec.inProgressCount || 0}</div>
            </div>
            <div style="flex:1;min-width:100px;">
              <div class="text-xs text-muted">Mastery Rate</div>
              <div class="fw-700" style="font-size: 16px;color:${rec.overallColor || 'var(--clr-text-1)'};">${rec.overallScoreStr}</div>
            </div>
            <div style="flex:1;min-width:90px;">
              <div class="text-xs text-muted">Global Grade</div>
              <div style="margin-top:2px;">
                <span class="badge" style="${rec.globalGrade === 'S' || rec.globalGrade === '★' ? `background:rgba(${TOPSCORE_COLORS.STAR_RGB},0.18);color:${TOPSCORE_COLORS.STAR};font-weight:var(--fw-strong);box-shadow: none !important;border:1px solid ${TOPSCORE_COLORS.STAR};` : `background:${rec.overallColor};color:${TOPSCORE_COLORS?.TEXT_DARK || '#0F172A'};font-weight:var(--fw-strong);`}font-size: 12px;padding:3px 10px;">${(rec.globalGrade === 'S' || rec.globalGrade === '★') ? '★' : rec.globalGrade}</span>
              </div>
            </div>
            <div style="flex:1;min-width:100px;">
              <div class="text-xs text-muted">Exam Points</div>
              <div class="fw-700" style="font-size: 16px;color:${rec.overallColor || 'var(--clr-text-1)'};">${rec.totalEarnedScore ?? 0} <span style="font-size: 12px;color:${rec.overallColor || '#94a3b8'};font-weight:var(--fw-body);">pts</span></div>
            </div>
            <div style="flex:1.2;min-width:120px;">
              <div class="text-xs text-muted mb-1">Completion</div>
              <div class="d-flex align-center gap-2">
                <div style="flex:1;background:rgba(255,255,255,0.1);height:8px;border-radius:10px;overflow:hidden;">
                  <div style="width:${rec.completionPct}%;background:var(--primary-tactical);height:100%;border-radius:10px;"></div>
                </div>
                <span class="text-xs fw-700" style="color:var(--clr-text-1);">${rec.completionPct}%</span>
              </div>
            </div>
          </div>

          <!-- 1. Weekly Exams Section (Milestone Academic Tests) -->
          <div class="mb-4">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,0.08);">
              <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-1);display:flex;align-items:center;gap:6px;">
                <span>${getSvgIcon('award', 13)} Weekly Exams</span>
                <span class="badge" style="background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12);color:var(--quad-c);font-size: 12px;border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25);">Academic Grading &amp; Milestone Determinant</span>
              </div>
              <span class="text-xs text-muted">${(rec.details || []).filter(r => r.isExam && r.is_completed).length} / ${(rec.details || []).filter(r => r.isExam).length} Completed</span>
            </div>
            <div class="table-wrap" style="max-height:240px;overflow-y:auto;">
              <table class="data-table" style="width:100%;">
                <thead>
                  <tr>
                    <th class="text-left" style="padding:0 10px;">EXAM TITLE</th>
                    <th class="text-center" style="padding:0 10px;width:120px;">LEVEL</th>
                    <th class="text-center" style="padding:0 10px;width:120px;">STATUS</th>
                    <th class="text-center" style="padding:0 10px;width:110px;">EXAM RESULT</th>
                    <th class="text-center" style="padding:0 10px;width:160px;">ACTION / REMEDIAL</th>
                  </tr>
                </thead>
                <tbody>
                  ${examRows || '<tr><td colspan="5" class="text-center text-muted p-4">No weekly exams assigned.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 2. Daily Tasks Section (Practice & Curriculum Pacing) -->
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,0.08);">
              <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-1);display:flex;align-items:center;gap:6px;">
                <span>Daily Tasks (Pacing &amp; Completion)</span>
                <span class="badge" style="background:rgba(var(--grade-c-rgb),0.15);color:var(--grade-c);font-size: 12px;border:1px solid rgba(var(--grade-c-rgb),0.3);">Pacing &amp; Completion Only</span>
              </div>
              <span class="text-xs text-muted">${(rec.details || []).filter(r => !r.isExam && r.is_completed).length} / ${(rec.details || []).filter(r => !r.isExam).length} Completed</span>
            </div>
            <div class="table-wrap" style="max-height:240px;overflow-y:auto;">
              <table class="data-table" style="width:100%;">
                <thead>
                  <tr>
                    <th class="text-left" style="padding:0 10px;">TASK TITLE</th>
                    <th class="text-center" style="padding:0 10px;width:120px;">LEVEL</th>
                    <th class="text-center" style="padding:0 10px;width:120px;">STATUS</th>
                    <th class="text-center" style="padding:0 10px;width:110px;">TASK RATE</th>
                    <th class="text-center" style="padding:0 10px;width:160px;">ACTION / REMEDIAL</th>
                  </tr>
                </thead>
                <tbody>
                  ${taskRows || '<tr><td colspan="5" class="text-center text-muted p-4">No daily tasks assigned.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="modal-footer" style="height:60px;min-height:60px;max-height:60px;padding:0 10px;gap:10px;display:flex;align-items:center;justify-content:center;border-top:none;background:var(--admin-bg-card, #111111);flex-shrink:0;">
          <button type="button" class="btn btn-secondary btn-sm btn-modal-close-left" id="btn-close-prog-details">CLOSE</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#btn-close-prog-details').onclick = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.querySelectorAll('.btn-prog-toggle-rem').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        if (typeof isTutorRole === 'function' && isTutorRole()) {
          showToast('Permission denied: Tutor accounts cannot alter remedial status.', 'warning');
          return;
        }
        const attId = btn.dataset.attId;
        const targetRemedial = btn.dataset.setRemedial === 'true';
        const msg = targetRemedial
          ? 'Mark this exam result as REMEDIAL (Grade R)?'
          : 'Revert this exam result to NORMAL?';
        const ok = await window.showAdminConfirm({
          title: targetRemedial ? 'MARK REMEDIAL' : 'REVERT REMEDIAL',
          message: msg,
          confirmText: 'CONFIRM',
          danger: targetRemedial
        });
        if (!ok) return;
        try {
          showLoading('Updating remedial status...');
          await labelAttemptRemedial(attId, targetRemedial, 60);
          showToast(targetRemedial ? 'Successfully labeled as Remedial (Grade R).' : 'Remedial status reverted to Normal.', 'success');
          modal.remove();
          if (typeof window.loadSection === 'function') {
            await window.loadSection(window._activeSectionAlias || window._currentSection || 'students');
          }
          setTimeout(() => {
            window.showStudentProgressDetails(studentId);
          }, 300);
        } catch(err) {
          console.error(err);
          showToast('Failed to update status: ' + err.message, 'error');
        } finally {
          hideLoading();
        }
      };
    });

  };

  // ─────────────────────────────────────────────────────────────
  // MODAL 2: OFFICIAL ACADEMIC DOSSIER & CERTIFIED TRANSCRIPT
  // ─────────────────────────────────────────────────────────────
  window.showStudentDossierModal = async function(studentId) {
    const list = filteredGridData || gridData || [];
    let rec = list.find(d => d.id === studentId);
    if (!rec) {
      try {
        const sb = await getSupabase();
        let st = null;
        try {
          const res = await sb.from('students')
            .select('id, nis, name, gender, birth_date, birthplace, education, province, city, district, village, is_active, photo_url, level_id, batch_id, program_id, institution_id, programs!program_id(name), institutions!institution_id(name), batches!batch_id(name), levels!level_id(name)')
            .eq('id', studentId)
            .single();
          st = res.data;
        } catch (_) {}
        if (st) {
          rec = {
            id: st.id,
            nis: st.nis || '',
            name: st.name,
            displayName: cleanStudentName(st.name),
            gender: st.gender,
            birthplace: st.birthplace || '',
            birth_date: st.birth_date,
            education: st.education,
            province: st.province || (st.is_active !== false ? 'Nusa Tenggara Barat' : ''),
            city: st.city || (st.is_active !== false ? 'Kota Mataram' : ''),
            district: st.district || '',
            village: st.village || '',
            ageDisplay: calculateAgeFromBirthDate(st.birth_date),
            is_active: st.is_active,
            photo_url: st.photo_url,
            instName: st.institutions?.name || '—',
            progName: st.programs?.name || '—',
            batchName: st.batches?.name || '—',
            levelName: st.levels?.name || '—',
            overallScoreStr: '—',
            globalGrade: '—',
            completedTests: 0,
            totalAssigned: 40,
            completionPct: 0,
            details: []
          };
        }
      } catch (err) {
        console.warn('Fallback student fetch for dossier failed:', err);
      }
    }
    if (!rec) return;

    // Hydrate photo_url from IndexedDB cache or on-demand Supabase fetch for Dossier
    if (!rec.photo_url && rec.id) {
      await ensurePhotoCacheLoaded();
      const cached = getCachedStudentPhoto(rec.id);
      if (cached) {
        rec.photo_url = cached;
      } else {
        try {
          const sb = await getSupabase();
          const { data: pData } = await sb.from('students').select('photo_url').eq('id', rec.id).maybeSingle();
          if (pData?.photo_url) {
            rec.photo_url = pData.photo_url;
            setCachedStudentPhoto(rec.id, pData.photo_url);
          }
        } catch (_) {}
      }
    }

    // Carousel navigation indices across cohort list
    const currentIdx = list.findIndex(d => d.id === studentId);
    const hasPrev = currentIdx > 0;
    const hasNext = currentIdx >= 0 && currentIdx < list.length - 1;
    const prevId = hasPrev ? list[currentIdx - 1].id : null;
    const nextId = hasNext ? list[currentIdx + 1].id : null;
    const positionText = list.length > 0 ? `${currentIdx + 1} of ${list.length}` : '';

    // Purge all existing modals to avoid stacked backdrops
    document.querySelectorAll('#student-dossier-modal, .student-modal-backdrop, #student-profile-modal').forEach(el => el.remove());

    if (window.location.hash && !window.location.hash.startsWith('#profile-') && !window.location.hash.startsWith('#dossier-')) {
      window._lastSectionBeforeProfile = window.location.hash.substring(1);
    }
    if (window.history && window.history.replaceState) {
      try {
        const url = new URL(window.location.href);
        url.hash = '#profile-' + studentId;
        window.history.replaceState(null, '', url.toString());
      } catch (_) {}
    } else {
      try {
        if (window.location.hash !== '#profile-' + studentId) {
          window.location.hash = '#profile-' + studentId;
        }
      } catch (_) {}
    }

    const backdrop = document.createElement('div');
    backdrop.id = 'student-dossier-modal';
    backdrop.className = 'student-modal-backdrop animate-fade-in';
    backdrop.style.cssText = 'position:fixed !important;top:0;left:0;right:0;bottom:0;width:100vw;height:100vh;background:var(--admin-surface-subtle, #0d1424);backdrop-filter: none;-webkit-backdrop-filter: none;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;box-sizing:border-box;margin:0;';
    document.body.style.overflow = 'hidden';

    const cleanBatch = (rec.batchName || '').replace(/^batch\s*/i, '').trim();
    let rawBatch = (rec.batchName || '').trim();
    rawBatch = rawBatch.replace(/^(camp|cec|top|batch)\s*/gi, '').replace(/^batch\s*/gi, '').trim();
    const cleanBatchNum = rawBatch || cleanBatch || '134';
    const courseDataText = `${(rec.instName || 'CEC').trim()} ${(rec.progName || 'Camp').trim()} ${cleanBatchNum}`.replace(/\s+/g, ' ').trim();

    // Helper: Address Formatter
    function formatFullStudentAddress(r) {
      if (!r) return '—';
      const parts = [];
      const v = (r.village || '').trim();
      const d = (r.district || '').trim();
      const c = (r.city || '').trim();
      const p = (r.province || '').trim();

      if (v && v !== '—') parts.push(typeof formatVillageName === 'function' ? formatVillageName(v) : v);
      if (d && d !== '—') parts.push(typeof formatDistrictName === 'function' ? formatDistrictName(d) : d);
      if (c && c !== '—') parts.push(typeof formatCityDistrict === 'function' ? formatCityDistrict(c) : c);
      if (p && p !== '—') parts.push(typeof formatProvinceName === 'function' ? formatProvinceName(p) : p);

      return parts.length > 0 ? parts.join(', ') : '—';
    }

    // Fetch attempts, academic exams, and final exams for transcript table (stateless & low-egress)
    let studentAttempts = [];
    let studentAcademicGrades = [];
    let studentFinalExam = null;
    try {
      const sb = await getSupabase();
      const [attsRes, saaRes, sbSaaRes, sfeRes] = await Promise.all([
        sb.from('attempts')
          .select('id, test_id, score, total_questions, percentage, grade, submitted_at, status, is_remedial, is_remedial_unlocked, tests(id, title, test_type, shell_code, class_id, level_id, classes(id, name, code), levels(id, name, level_number))')
          .eq('student_id', studentId)
          .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded'])
          .order('submitted_at', { ascending: true }),
        syncToSheets('getGrades', {
          institution: String(rec?.instName || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC',
          program: rec?.progName || 'Camp',
          batch: rec?.batchName || '',
          studentIds: [studentId]
        }).then(r => ({
          data: Array.isArray(r?.rows) ? r.rows.map(normalizeSheetsGradeRow) : []
        })).catch(() => ({ data: [] })),
        sb.from('student_academic_assessments')
          .select('student_id, step_level, subject_code, assessment_key, raw_score, target_score, percentage, grade')
          .eq('student_id', studentId),
        sb.from('student_final_examinations')
          .select('practice_score, practice_predicate, speaking_score, speaking_predicate, vocab_score, vocab_predicate, pronunciation_predicate, grammar_score, grammar_predicate, certificate_nis, certificate_month, certificate_year')
          .eq('student_id', studentId)
          .maybeSingle()
      ]);
      studentAttempts = attsRes?.data || [];
      const mergedGradeMap = new Map();
      const PERIODIC_U_SUBJS = new Set(['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION']);
      (saaRes?.data || []).forEach(g => {
        const rawK = String(g.exam_key || '').trim().toUpperCase();
        const subj = String(g.subject_code || '').trim().toUpperCase();
        if (PERIODIC_U_SUBJS.has(subj) && /^W[1-4]$/.test(rawK)) return;
        const normKey = normalizeAcademicSlotKey(rawK) || rawK;
        const gk = `${g.step_level}:${subj}:${normKey}`;
        mergedGradeMap.set(gk, { ...g, exam_key: normKey });
      });
      (sbSaaRes?.data || []).forEach(r => {
        const norm = normalizeSheetsGradeRow({ ...r, exam_key: r.assessment_key });
        const rawK = String(norm.exam_key || '').trim().toUpperCase();
        const subj = String(norm.subject_code || '').trim().toUpperCase();
        if (PERIODIC_U_SUBJS.has(subj) && /^W[1-4]$/.test(rawK)) return;
        if (subj === 'VOCABULARY' && /^EX[1-4]$/.test(rawK) && Number(norm.target_score || 0) >= 200 && Number(norm.raw_score || 0) <= 100) return;
        const normKey = normalizeAcademicSlotKey(rawK) || rawK;
        const gk = `${norm.step_level}:${subj}:${normKey}`;
        if (!mergedGradeMap.has(gk)) {
          mergedGradeMap.set(gk, { ...norm, exam_key: normKey });
        }
      });
      studentAcademicGrades = Array.from(mergedGradeMap.values());
      studentFinalExam = sfeRes?.data || null;
    } catch(err) {
      console.warn('Error fetching data for dossier:', err);
    }

    // Helper: isExam check (strictly exams only, no tasks/quizzes)
    function isExamAttempt(att) {
      const t = att?.tests;
      if (!t) return false;
      const type = (t.test_type || '').toLowerCase();
      if (type === 'exam') return true;
      if (type === 'quiz' || type === 'task') return false;
      const shell = (t.shell_code || '').toUpperCase();
      if (shell.endsWith('-EXAM') || shell.includes('-EXAM-')) return true;
      if (shell.endsWith('-TASK') || shell.includes('-TASK-') || shell.endsWith('-QUIZ')) return false;
      const title = (t.title || '').toLowerCase();
      if (title.includes(' exam ') || title.includes(' exam -') || title.endsWith(' exam')) return true;
      return false;
    }

    const examAttempts = studentAttempts.filter(isExamAttempt);
    const targetAttempts = examAttempts; // Strictly exams only for official academic report (zero formative tasks)

    // Best attempt per test
    const bestByTest = new Map();
    targetAttempts.forEach(att => {
      const pct = parseFloat(att.percentage || att.score || 0);
      const prev = bestByTest.get(att.test_id);
      if (!prev || pct > parseFloat(prev.percentage || prev.score || 0)) {
        bestByTest.set(att.test_id, att);
      }
    });
    const uniqueEvaluations = Array.from(bestByTest.values());

    // Official TopsCore Grade Colors (SSOT Rule 2.10)
    function getExamGradeColor(grade) {
      const g = String(grade || '').trim().toUpperCase();
      if (typeof getGradeColor === 'function') return getGradeColor(g);
      if (g === '★' || g === 'S') return TOPSCORE_COLORS.STAR;
      if (g === 'A') return TOPSCORE_COLORS.A;
      if (g === 'B') return TOPSCORE_COLORS.B;
      if (g === 'C') return TOPSCORE_COLORS.C;
      if (g === 'D') return TOPSCORE_COLORS.D;
      return TOPSCORE_COLORS.E;
    }

    // Official TopsCore Predicate Descriptions (Dynamic 5-Color Pass-Anchored SSOT)
    function getExamGradeDescription(grade, pct) {
      const p = Math.round(Number(pct) || 0);
      const g = String(grade || '').trim().toUpperCase();
      if (g === 'R' || g === 'REMEDIAL') return `Remedial (${p}%)`;
      if (g === 'F' || g === 'FORGIVEN') return `Forgiven (${p}%)`;
      if (g === '★' || g === 'S' || p >= 100) return `Excellent (${p}%)`;
      if (g === 'A') return `Excellent (${p}%)`;
      if (g === 'B') return `Very Good (${p}%)`;
      if (g === 'C') return `Good (${p}%)`;
      if (g === 'D') return `Enough (${p}%)`;
      if (g === 'E') return `Less (${p}%)`;
      const tier = resolveDynamicTier(p);
      const label = tier.predicate ? (tier.predicate.charAt(0) + tier.predicate.slice(1).toLowerCase()) : 'Less';
      return `${label} (${p}%)`;
    }

    // Group evaluations by CLASS (Overall score per class)
    const byClass = new Map();
    uniqueEvaluations.forEach(att => {
      const clsId = att.tests?.class_id || att.tests?.classes?.id || 'default_class';
      const clsName = att.tests?.classes?.name || (att.tests?.title?.split(' ')[0] ? att.tests.title.split(' ')[0] + ' Class' : 'Class');
      const lvlName = att.tests?.levels?.name || rec.levelName || '—';
      const lvlNum = att.tests?.levels?.level_number || 1;

      if (!byClass.has(clsId)) {
        byClass.set(clsId, {
          id: clsId,
          name: clsName,
          levelName: lvlName,
          levelNumber: lvlNum,
          exams: []
        });
      }

      const isRem = Boolean(att.is_remedial_unlocked || att.is_remedial);
      const maxQ = Math.round(Number(att.total_questions || att.max_score || 40));
      const pts = Math.round(Number(isRem ? Math.min(att.score || 0, maxQ * 0.6) : (att.score || 0)));
      const rawPct = att.percentage != null ? Number(att.percentage) : (maxQ > 0 ? (pts / maxQ) * 100 : 0);
      const effPct = isRem ? Math.min(rawPct, 60.0) : rawPct;

      byClass.get(clsId).exams.push({
        pts,
        maxQ,
        effPct,
        testId: att.test_id,
        attemptId: att.id,
        hasAttempt: true,
        title: att.tests?.title || 'Exam'
      });
    });

    // Augment with curriculum classes for student's program to enable full calibration in report
    try {
      const sb = await getSupabase();
      let q = sb.from('classes')
        .select('id, name, code, program_id, level_id, levels(id, name, level_number)')
        .eq('is_active', true);
      if (rec.program_id) q = q.eq('program_id', rec.program_id);
      const { data: progCls } = await q;
      if (progCls && progCls.length > 0) {
        const cIds = progCls.map(c => c.id);
        const { data: progTsts } = await sb.from('tests')
          .select('id, title, test_type, shell_code, class_id, level_id, payload, total_questions')
          .in('class_id', cIds);

        (progCls || []).forEach(cls => {
          const clsExams = (progTsts || []).filter(t => t.class_id === cls.id && isExamAttempt({ tests: t }));
          if (clsExams.length === 0) return;

          if (!byClass.has(cls.id)) {
            const exList = clsExams.map(ex => {
              const maxQ = Number(ex.payload?.total_questions || ex.total_questions || 120);
              return {
                pts: 0,
                maxQ,
                effPct: 0,
                testId: ex.id,
                attemptId: null,
                hasAttempt: false,
                title: ex.title || 'Exam'
              };
            });
            byClass.set(cls.id, {
              id: cls.id,
              name: cls.name,
              levelName: cls.levels?.name || rec.levelName || '—',
              levelNumber: cls.levels?.level_number || 1,
              exams: exList
            });
          } else {
            const classObj = byClass.get(cls.id);
            clsExams.forEach(ex => {
              const alreadyHas = classObj.exams.some(e => e.testId === ex.id);
              if (!alreadyHas) {
                const maxQ = Number(ex.payload?.total_questions || ex.total_questions || 120);
                classObj.exams.push({
                  pts: 0,
                  maxQ,
                  effPct: 0,
                  testId: ex.id,
                  attemptId: null,
                  hasAttempt: false,
                  title: ex.title || 'Exam'
                });
              }
            });
          }
        });
      }
    } catch (err) {
      console.warn('Error augmenting dossier curriculum classes:', err);
    }

    // Augment with non-vocab academic exams (Storytelling, Grammar, 4th Subject, Speaking)
    if (studentAcademicGrades && studentAcademicGrades.length > 0) {
      const acadGroups = new Map();
      studentAcademicGrades.forEach(item => {
        const key = `${item.step_level}:${item.subject_code}`;
        if (!acadGroups.has(key)) acadGroups.set(key, []);
        acadGroups.get(key).push(item);
      });

      acadGroups.forEach((items, key) => {
        const [lvlNumStr, subjCode] = key.split(':');
        const lvlNum = parseInt(lvlNumStr, 10) || 1;
        const ord = lvlNum === 1 ? '1st' : lvlNum === 2 ? '2nd' : '3rd';
        let className = `Camp ${ord} ${subjCode}`;
        if (subjCode === 'STORYTELLING') className = `Camp ${ord} Storytelling`;
        else if (subjCode === 'GRAMMAR') className = `Camp ${ord} Grammar`;
        else if (subjCode === 'BASIC') className = `Camp 1st Basic English`;
        else if (subjCode === 'GFS') className = `Camp 2nd Grammar for Speaking`;
        else if (subjCode === 'PRONUNCIATION') className = `Camp 3rd Pronunciation`;
        else if (subjCode === 'SPEAKING') className = `Camp ${ord} Speaking`;

        const pseudoClassId = items[0]?.class_id || `acad_${key.toLowerCase()}`;
        const exList = items.map(a => ({
          pts: Math.round(Number(a.raw_score || 0)),
          maxQ: Math.round(Number(a.target_score || 10)),
          effPct: Number(a.percentage || 0),
          testId: a.id,
          attemptId: a.id,
          hasAttempt: true,
          title: a.exam_key
        }));

        byClass.set(pseudoClassId, {
          id: pseudoClassId,
          name: className,
          levelName: `${ord} Step`,
          levelNumber: lvlNum,
          exams: exList
        });
      });
    }

    // Detect Camp Student (CEC / Camp Program or has academic exams)
    const isCampStudent = Boolean(
      (rec.progName && /camp/i.test(rec.progName)) ||
      (rec.instName && /cec/i.test(rec.instName)) ||
      (studentAcademicGrades && studentAcademicGrades.length > 0)
    );

    // Build academicMap (key: "step_level:subject_code:EX1..EX4|PT|PRACTICE")
    const normSlot = (k, subjectCode = '') => {
      const u = String(k || '').trim().toUpperCase();
      const subj = String(subjectCode || '').trim().toUpperCase();
      const isPeriodicUSubj = ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(subj);
      if (u === 'U1') return 'EX1';
      if (u === 'U2') return 'EX2';
      if (u === 'U3') return 'EX3';
      if (!isPeriodicUSubj) {
        if (u === 'W1') return 'EX1';
        if (u === 'W2') return 'EX2';
        if (u === 'W3') return 'EX3';
        if (u === 'W4') return 'EX4';
      }
      return u;
    };
    const academicMap = rec.academicMap || new Map();
    if (studentAcademicGrades && studentAcademicGrades.length > 0) {
      studentAcademicGrades.forEach(item => {
        if (
          Number(item.step_level) === 3 &&
          String(item.subject_code || '').trim().toUpperCase() === 'VOCABULARY' &&
          /^W[1-4]$/i.test(String(item.exam_key || '').trim()) &&
          item.target_score != null && Number(item.target_score) <= 6
        ) return;
        academicMap.set(`${item.step_level}:${item.subject_code}:${normSlot(item.exam_key, item.subject_code)}`, item);
      });
      rec.academicMap = academicMap;
    }

    // Helper: Vocab Exam Score (Strictly preserve existing system test attempts)
    function getVocabWeekScore(stepNum, weekCode) {
      const wNorm = String(weekCode || '').toUpperCase().trim();
      const tc = wNorm.replace('EX1', 'A').replace('EX2', 'B').replace('EX3', 'C').replace('EX4', 'D').replace('W1', 'A').replace('W2', 'B').replace('W3', 'C').replace('W4', 'D');
      const exKey = tc === 'A' ? 'EX1' : tc === 'B' ? 'EX2' : tc === 'C' ? 'EX3' : tc === 'D' ? 'EX4' : wNorm;

      if (rec.perClassFinal) {
        for (const [cId, clsData] of rec.perClassFinal.entries()) {
          const cls = (typeof classesMap !== 'undefined' ? classesMap.get(cId) : null);
          const cCode = (cls?.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
          if (cCode === `CAMP-${stepNum}VOCAB`) {
            if (clsData.themeScores && typeof clsData.themeScores[tc] === 'number') {
              return clsData.themeScores[tc];
            }
          }
        }
      }

      const directAcad = academicMap.get(`${stepNum}:VOCABULARY:${exKey}`) || academicMap.get(`${stepNum}:VOCABULARY:${tc}`);
      if (directAcad?.percentage != null) return Number(directAcad.percentage);

      const matchingAtts = studentAttempts.filter(att => {
        const t = att.tests;
        if (!t) return false;
        const cCode = (t.classes?.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
        const lvl = t.levels?.level_number || 1;
        const isVocab = cCode === `CAMP-${stepNum}VOCAB` || (lvl === stepNum && /vocab/i.test(t.classes?.name || ''));
        if (!isVocab) return false;
        const shell = (t.shell_code || '').toUpperCase();
        const theme = t.payload?.theme_code || (shell.includes(`-${tc}-`) || shell.startsWith(`${stepNum}${tc}-`) ? tc : null);
        return theme === tc;
      });
      if (matchingAtts.length > 0) {
        let bestPct = 0;
        matchingAtts.forEach(a => {
          const p = Number(a.percentage || a.score || 0);
          if (p > bestPct) bestPct = p;
        });
        return bestPct;
      }
      return null;
    }

    // Ensure stepSummaries exists
    if (!rec.stepSummaries || Object.keys(rec.stepSummaries).length === 0) {
      rec.stepSummaries = {};
      [1, 2, 3].forEach(stepNum => {
        let naVocab = null;
        const vocabPcts = ['A', 'B', 'C', 'D'].map(tc => getVocabWeekScore(stepNum, tc)).filter(p => typeof p === 'number');
        if (vocabPcts.length > 0) {
          naVocab = Math.round((vocabPcts.reduce((a, b) => a + b, 0) / vocabPcts.length) * 100) / 100;
        }

        const storyKeys = ['EX1', 'EX2', 'EX3', 'EX4'].map(k => academicMap.get(`${stepNum}:STORYTELLING:${k}`)).filter(x => x?.percentage != null);
        const naStory = storyKeys.length > 0 ? Math.round((storyKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / storyKeys.length) * 100) / 100 : null;

        const gramKeys = ['EX1', 'EX2'].map(k => academicMap.get(`${stepNum}:GRAMMAR:${k}`)).filter(x => x?.percentage != null);
        const naGram = gramKeys.length > 0 ? Math.round((gramKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / gramKeys.length) * 100) / 100 : null;

        const fourthSubjCode = stepNum === 1 ? 'BASIC' : (stepNum === 2 ? 'GFS' : 'PRONUNCIATION');
        const fourthKeys = ['EX1', 'EX2'].map(k => academicMap.get(`${stepNum}:${fourthSubjCode}:${k}`)).filter(x => x?.percentage != null);
        const naFourth = fourthKeys.length > 0 ? Math.round((fourthKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / fourthKeys.length) * 100) / 100 : null;

        const spkSubKeys = stepNum === 1 ? ['EX1', 'EX2', 'PRACTICE'] : (stepNum === 2 ? ['EX1', 'EX2'] : ['EX1', 'EX2', 'EX3']);
        const speakKeys = spkSubKeys.map(k => academicMap.get(`${stepNum}:SPEAKING:${k}`)).filter(x => x?.percentage != null);
        const naSpeak = speakKeys.length > 0 ? Math.round((speakKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / speakKeys.length) * 100) / 100 : null;

        // Step Average & Predicate (Basic English [Step 1] & GFS [Step 2] excluded from final grading formula)
        const validNAs = (stepNum === 3 ? [naVocab, naStory, naGram, naFourth, naSpeak] : [naVocab, naStory, naGram, naSpeak]).filter(v => typeof v === 'number');
        const stepAvg = validNAs.length > 0 ? Math.round((validNAs.reduce((a, b) => a + b, 0) / validNAs.length) * 100) / 100 : null;
        const predicate = stepAvg != null ? getCertificatePredicate(stepAvg) : '—';

        rec.stepSummaries[stepNum] = {
          naVocab,
          naStory,
          naGram,
          naFourth,
          naSpeak,
          stepAvg,
          predicate
        };
      });
    }

    // Determine active steps for Camp student
    const activeCampSteps = [1, 2, 3].filter(st => {
      const sObj = rec.stepSummaries?.[st];
      if (sObj && sObj.stepAvg != null) return true;
      if (studentAcademicGrades && studentAcademicGrades.some(a => Number(a.step_level) === st)) return true;
      const sLvl = Number(rec.studentLevelNum || rec.level_number || 1);
      return sLvl >= st;
    });
    if (activeCampSteps.length === 0) activeCampSteps.push(1);

    // Build Camp Raport Tables (5 Core Classes per step)
    const campRaportHtml = isCampStudent ? activeCampSteps.map(stepNum => {
      const ord = stepNum === 1 ? '1st' : (stepNum === 2 ? '2nd' : '3rd');
      const sObj = rec.stepSummaries?.[stepNum] || {};
      const stepAvg = sObj.stepAvg;
      const predicate = sObj.predicate || '—';
      const predColor = predicate === 'EXCELLENT' ? 'var(--grade-a, #22c55e)' : (predicate === 'VERY GOOD' ? 'var(--grade-b, #6ce615)' : (predicate === 'GOOD' ? 'var(--grade-c, #facc15)' : (predicate === 'ENOUGH' ? 'var(--grade-d, #f47c2d)' : 'var(--grade-e, #ef4444)')));

      const fourthSubjCode = stepNum === 1 ? 'BASIC' : (stepNum === 2 ? 'GFS' : 'PRONUNCIATION');
      const fourthSubjName = stepNum === 1 ? 'Basic English' : (stepNum === 2 ? 'Grammar for Speaking' : 'Pronunciation');
      const fourthTarget = stepNum === 1 ? 15 : (stepNum === 2 ? 20 : 25);
      const spkSubKeys = stepNum === 1 ? ['U1', 'U2', 'PRACTICE'] : (stepNum === 2 ? ['U1', 'U2'] : ['U1', 'U2', 'U3']);

      const subjects = [
        {
          name: 'Vocabulary',
          code: 'VOCABULARY',
          classCode: `CAMP-${stepNum}VOCAB`,
          isSystemVocab: true,
          na: sObj.naVocab,
          items: [
            {
              key: 'PT',
              label: 'PT',
              raw: academicMap.get(`${stepNum}:VOCABULARY:PT`)?.raw_score != null ? Number(academicMap.get(`${stepNum}:VOCABULARY:PT`).raw_score) : null,
              max: 30,
              pct: academicMap.get(`${stepNum}:VOCABULARY:PT`)?.percentage != null ? Number(academicMap.get(`${stepNum}:VOCABULARY:PT`).percentage) : null,
              isDiagnostic: true
            },
            ...['EX1', 'EX2', 'EX3', 'EX4'].map((k, idx) => {
              const p = getVocabWeekScore(stepNum, k);
              return { key: k, label: `EX-${idx + 1}`, raw: p != null ? Math.round(p) : null, max: 100, pct: p, isPct: true };
            })
          ]
        },
        {
          name: 'Storytelling',
          code: 'STORYTELLING',
          classCode: `CAMP-${stepNum}STORY`,
          isSystemVocab: false,
          na: sObj.naStory,
          items: ['EX1', 'EX2', 'EX3', 'EX4'].map((k, idx) => {
            const item = academicMap.get(`${stepNum}:STORYTELLING:${k}`);
            return { key: k, label: `EX-${idx + 1}`, raw: item?.raw_score != null ? Number(item.raw_score) : null, max: 5, pct: item?.percentage != null ? Number(item.percentage) : null };
          })
        },
        {
          name: 'Grammar',
          code: 'GRAMMAR',
          classCode: `CAMP-${stepNum}GRMMR`,
          isSystemVocab: false,
          na: sObj.naGram,
          items: [
            {
              key: 'PT',
              label: 'PT',
              raw: academicMap.get(`${stepNum}:GRAMMAR:PT`)?.raw_score != null ? Number(academicMap.get(`${stepNum}:GRAMMAR:PT`).raw_score) : null,
              max: 25,
              pct: academicMap.get(`${stepNum}:GRAMMAR:PT`)?.percentage != null ? Number(academicMap.get(`${stepNum}:GRAMMAR:PT`).percentage) : null,
              isDiagnostic: true
            },
            ...['EX1', 'EX2'].map((k, idx) => {
              const item = academicMap.get(`${stepNum}:GRAMMAR:${k}`);
              return { key: k, label: `EX-${idx + 1}`, raw: item?.raw_score != null ? Number(item.raw_score) : null, max: 15, pct: item?.percentage != null ? Number(item.percentage) : null };
            })
          ]
        },
        {
          name: fourthSubjName,
          code: fourthSubjCode,
          classCode: `CAMP-${stepNum}${fourthSubjCode}`,
          isSystemVocab: false,
          na: sObj.naFourth,
          items: ['EX1', 'EX2'].map((k, idx) => {
            const item = academicMap.get(`${stepNum}:${fourthSubjCode}:${k}`);
            return { key: k, label: `EX-${idx + 1}`, raw: item?.raw_score != null ? Number(item.raw_score) : null, max: fourthTarget, pct: item?.percentage != null ? Number(item.percentage) : null };
          })
        },
        {
          name: 'Speaking',
          code: 'SPEAKING',
          classCode: `CAMP-${stepNum}SPEAK`,
          isSystemVocab: false,
          na: sObj.naSpeak,
          items: [
            {
              key: 'PT',
              label: 'PT',
              raw: academicMap.get(`${stepNum}:SPEAKING:PT`)?.raw_score != null ? Number(academicMap.get(`${stepNum}:SPEAKING:PT`).raw_score) : null,
              max: 25,
              pct: academicMap.get(`${stepNum}:SPEAKING:PT`)?.percentage != null ? Number(academicMap.get(`${stepNum}:SPEAKING:PT`).percentage) : null,
              isDiagnostic: true
            },
            ...spkSubKeys.map(k => {
              const item = academicMap.get(`${stepNum}:SPEAKING:${k}`);
              const label = k === 'PRACTICE' ? 'Practice' : k;
              return { key: k, label, raw: item?.raw_score != null ? Number(item.raw_score) : null, max: 25, pct: item?.percentage != null ? Number(item.percentage) : null };
            })
          ]
        }
      ];

      const stepRowsHtml = subjects.map(sub => {
        const hasScores = sub.items.some(it => it.pct != null);
        let subNa = sub.na;
        if (subNa == null && hasScores) {
          const validPcts = sub.items.filter(it => !it.isDiagnostic).map(it => it.pct).filter(p => typeof p === 'number');
          if (validPcts.length > 0) subNa = Math.round((validPcts.reduce((a, b) => a + b, 0) / validPcts.length) * 100) / 100;
        }

        const isStorySub = sub.code === 'STORYTELLING';
        const subPassMin = isStorySub ? 40 : 60;
        const grade = subNa != null ? calculateGrade(subNa, { passThreshold: subPassMin }) : '—';
        const displayGrade = (grade === 'S' || grade === '★') ? '★' : grade;
        const storyScaleMap = { '★': 5, A: 5, B: 4, C: 3, D: 2, E: 1 };
        const storyScaleVal = isStorySub && displayGrade !== '—' ? (storyScaleMap[displayGrade] || null) : null;
        const gradeColor = subNa != null ? getExamGradeColor(displayGrade) : '#64748b';
        const rateColor = subNa != null ? (typeof getGradeColorByScore === 'function' ? getGradeColorByScore(subNa, { passThreshold: subPassMin }) : gradeColor) : '#64748b';
        const predicateDesc = subNa != null ? getExamGradeDescription(displayGrade, subNa) : 'Not Attempted';

        const normalPillsHtml = sub.items.map(it => {
          const pillColor = it.pct != null ? getGradeColorByScore(it.pct, { passThreshold: subPassMin }) : '#64748b';
          if (it.isPct) {
            return `<span style="display:inline-flex;align-items:center;padding:2px 6px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);color:#0f172a;margin:2px;">${it.label}: <strong style="margin-left:3px;color:${pillColor};">${it.pct != null ? `${Math.round(it.pct)}%` : '—'}</strong></span>`;
          }
          if (isStorySub && it.raw != null) {
            const itGrd = calculateGrade(it.pct ?? ((it.raw / (it.max || 5)) * 100), { passThreshold: 40 });
            const itScale = storyScaleMap[itGrd === '★' ? '★' : itGrd] ?? it.raw;
            return `<span style="display:inline-flex;align-items:center;padding:2px 6px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);color:#0f172a;margin:2px;">${it.label}: <strong style="margin-left:3px;color:${pillColor};">${itScale}/5 (${Math.round(it.pct ?? 0)}%)</strong></span>`;
          }
          return `<span style="display:inline-flex;align-items:center;padding:2px 6px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);color:#0f172a;margin:2px;">${it.label}: <strong style="margin-left:3px;color:${pillColor};">${it.raw != null ? `${it.raw}/${it.max}` : '—'}</strong></span>`;
        }).join('');

        const editInputsHtml = sub.isSystemVocab
          ? `<div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;align-items:center;">
              ${sub.items.map(it => it.isDiagnostic ? `
                <div style="display:inline-flex;align-items:center;gap:2px;" title="${escapeHtml(sub.name + ' ' + it.label)}">
                  <span style="font-size: 12px;font-weight:var(--fw-strong);color:#64748b;">${it.label}:</span>
                  <input type="number" min="0" max="${it.max}" step="1"
                         class="dossier-academic-input"
                         data-student-id="${studentId}"
                         data-step="${stepNum}"
                         data-subject="${sub.code}"
                         data-key="${it.key}"
                         data-target="${it.max}"
                         value="${it.raw != null ? it.raw : ''}"
                         placeholder="${it.max}"
                         style="width:44px;height:30px;font-size:12px;font-weight:var(--fw-strong);text-align:center;color:#0f172a;background:#f8fafc;border:1.5px solid var(--quad-c);border-radius:10px;padding:1px 2px;font-variant-numeric:tabular-nums;"
                         onclick="event.stopPropagation();">
                  <span style="font-size: 12px;color:#64748b;font-weight:var(--fw-strong);">/${it.max}</span>
                </div>
              ` : `<span style="font-size: 12px;font-weight:var(--fw-strong);color:#64748b;padding:0 4px;">${it.label}: ${it.raw != null ? `${it.raw}%` : '—'}</span>`).join('')}
            </div>`
          : `<div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;align-items:center;">
              ${sub.items.map(it => `
                <div style="display:inline-flex;align-items:center;gap:2px;" title="${escapeHtml(sub.name + ' ' + it.label)}">
                  <span style="font-size: 12px;font-weight:var(--fw-strong);color:#64748b;">${it.label}:</span>
                  <input type="number" min="${sub.code === 'STORYTELLING' ? 1 : 0}" max="${it.max}" step="${sub.code === 'STORYTELLING' ? 0.1 : 1}"
                         class="dossier-academic-input"
                         data-student-id="${studentId}"
                         data-step="${stepNum}"
                         data-subject="${sub.code}"
                         data-key="${it.key}"
                         data-target="${it.max}"
                         value="${it.raw != null ? it.raw : ''}"
                         placeholder="${it.max}"
                         style="width:${it.max > 99 ? '52px' : '44px'};height:30px;font-size:12px;font-weight:var(--fw-strong);text-align:center;color:#0f172a;background:#f8fafc;border:1.5px solid var(--quad-c);border-radius:10px;padding:1px 2px;font-variant-numeric:tabular-nums;"
                         onclick="event.stopPropagation();">
                  <span style="font-size: 12px;color:#64748b;font-weight:var(--fw-strong);">/${it.max}</span>
                </div>
              `).join('')}
            </div>`;

        return `
          <tr style="border-bottom: 1px solid #e2e8f0;" data-step="${stepNum}" data-subject="${sub.code}">
            <td style="padding: 10px 10px; font-weight:var(--fw-strong); color: #0f172a; font-size: 14px; line-height: 1.35;">
              ${escapeHtml(sub.name)}
              <span style="display:block;font-size: 12px;color:#64748b;font-weight:var(--fw-strong);font-family: 'Inter', sans-serif;">${escapeHtml(sub.classCode)}</span>
            </td>
            <td style="padding: 10px 10px; text-align: center;">
              <div class="dossier-normal-view">
                ${normalPillsHtml}
              </div>
              <div class="dossier-edit-view" style="display:none; align-items:center; justify-content:center;">
                ${editInputsHtml}
              </div>
            </td>
            <td class="cell-dossier-na" style="padding: 10px 10px; text-align: center; font-size: 16px; font-weight:var(--fw-strong); color: ${rateColor}; font-variant-numeric: tabular-nums;">
              <span class="dossier-na-val">${subNa != null ? (storyScaleVal != null ? `${Math.round(subNa)}% <span style="font-size:12px;color:#64748b;font-weight:var(--fw-strong);">(${storyScaleVal}/5)</span>` : `${Math.round(subNa)}%`) : '—'}</span>
            </td>
            <td class="cell-dossier-grade" style="padding: 10px 8px; text-align: center;">
              <span class="grade-circle dossier-grade-badge" style="display: inline-flex; width: 30px; height: 30px; border-radius: 50%; align-items: center; justify-content: center; font-family: var(--fm-font-display, 'Inter', sans-serif); font-weight:var(--fw-strong); font-size: 16px; color: #ffffff; background: ${gradeColor}; box-shadow: 0 1px 4px rgba(0,0,0,0.14);">
                ${displayGrade}
              </span>
            </td>
            <td class="cell-dossier-pred" style="padding: 10px 10px; font-weight:var(--fw-strong); color: #1e293b; font-size: 12px; line-height: 1.35;">
              <span class="dossier-pred-val">${escapeHtml(predicateDesc)}</span>
            </td>
          </tr>
        `;
      }).join('');

      return `
        <div class="step-transcript-block" style="margin-top: 20px; margin-bottom: 20px;" data-step-container="${stepNum}">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 2px solid #0f172a;">
            <h3 style="margin: 0; font-family: var(--fm-font-display, 'Inter', sans-serif); font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em;">
              ${ord.toUpperCase()} STEP ACADEMIC REPORT
            </h3>
            <span style="font-size: 12px; font-weight:var(--fw-strong); color: #64748b;">
              Step Average: <strong class="step-header-avg" style="color: #0f172a; font-size: 16px;">${stepAvg != null ? `${Math.round(stepAvg)}%` : '—'}</strong>
              <span class="step-header-pred" style="margin-left: 6px; padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight:var(--fw-strong); color: #cccccc; background: ${predColor};">${predicate}</span>
            </span>
          </div>
          <table class="dossier-table" style="width: 100%; border-collapse: collapse; font-family: var(--fm-font-sans, 'Inter', sans-serif); font-variant-numeric: tabular-nums;">
            <thead>
              <tr style="background: #f1f5f9; border-top: 1.5px solid #cbd5e1; border-bottom: 2px solid #cbd5e1;">
                <th style="width: 26%; text-align: left; padding: 10px 10px; font-size: 12px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase;">CLASS</th>
                <th style="width: 40%; text-align: center; padding: 10px 10px; font-size: 12px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase;">EXAM BREAKDOWN</th>
                <th style="width: 11%; text-align: center; padding: 10px 10px; font-size: 12px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase;">SCORE</th>
                <th style="width: 9%; text-align: center; padding: 10px 8px; font-size: 12px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase;">GRADE</th>
                <th style="width: 14%; text-align: left; padding: 10px 10px; font-size: 12px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase;">PREDICATE</th>
              </tr>
            </thead>
            <tbody>
              ${stepRowsHtml}
            </tbody>
            <tfoot>
              <tr style="background: #f8fafc; border-top: 2px solid #cbd5e1; font-weight:var(--fw-strong);">
                <td colspan="2" style="padding: 10px 10px; text-align: right; font-size: 12px; color: #334155; text-transform: uppercase; font-weight:var(--fw-strong);">${ord.toUpperCase()} STEP AVERAGE:</td>
                <td class="step-footer-avg" style="padding: 10px 10px; text-align: center; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a;">${stepAvg != null ? `${Math.round(stepAvg)}%` : '—'}</td>
                <td colspan="2" class="step-footer-pred" style="padding: 10px 10px; text-align: left;">
                  <span style="display:inline-block;padding:3px 10px;border-radius:10px;font-size: 12px;font-weight:var(--fw-strong);color:#cccccc;background:${predColor};">${predicate}</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    }).join('') : '';

    const classList = Array.from(byClass.values());
    function getDossierModalityOrder(name = '') {
      const n = name.toLowerCase();
      if (n.includes('vocab')) return 1;
      if (n.includes('story')) return 2;
      if (n.includes('grammar for') || n.includes('gfors')) return 4;
      if (n.includes('grammar')) return 3;
      if (n.includes('basic')) return 4;
      if (n.includes('pronun')) return 4;
      if (n.includes('speak')) return 5;
      return 6;
    }
    classList.sort((a, b) => {
      if (a.levelNumber !== b.levelNumber) return a.levelNumber - b.levelNumber;
      const ordA = getDossierModalityOrder(a.name);
      const ordB = getDossierModalityOrder(b.name);
      if (ordA !== ordB) return ordA - ordB;
      return a.name.localeCompare(b.name);
    });

    // Render 6-Column Table: LEVEL | CLASS NAME | POINT | RATE | GRADE | GRADE DESCRIPTION
    const rowsHtml = classList.length > 0 ? classList.map(c => {
      let totalPts = 0;
      let totalMaxQ = 0;
      let totalPctSum = 0;
      let attemptedCount = 0;

      c.exams.forEach(ex => {
        if (ex.hasAttempt) {
          totalPts += ex.pts;
          totalMaxQ += ex.maxQ;
          totalPctSum += ex.effPct;
          attemptedCount++;
        }
      });

      const isStoryClass = /story/i.test(c.name || '');
      const classPassMin = isStoryClass ? 40 : 60;
      const hasAnyAttempt = attemptedCount > 0;
      const avgPct = hasAnyAttempt ? Math.round(totalPctSum / attemptedCount) : 0;
      const grade = hasAnyAttempt ? calculateGrade(avgPct, { passThreshold: classPassMin }) : '—';
      const displayGrade = (grade === 'S' || grade === '★') ? '★' : grade;
      const storyScaleMap = { '★': 5, A: 5, B: 4, C: 3, D: 2, E: 1 };
      const storyScale = isStoryClass && hasAnyAttempt ? (storyScaleMap[displayGrade] || null) : null;
      const color = hasAnyAttempt ? getExamGradeColor(displayGrade) : '#64748b';
      const desc = hasAnyAttempt ? getExamGradeDescription(displayGrade, avgPct) : 'Not Attempted';
      const rateColor = hasAnyAttempt ? (typeof getGradeColorByScore === 'function' ? getGradeColorByScore(avgPct, { passThreshold: classPassMin }) : color) : '#64748b';
      const ptsDisplay = hasAnyAttempt
        ? (storyScale != null
            ? `${storyScale}/5 <span style="font-size: 12px; color: #64748b; font-weight:var(--fw-body);">(${totalPts} PTS)</span>`
            : (totalMaxQ > 0 ? `${totalPts} <span style="font-size: 14px; color: #64748b; font-weight:var(--fw-body);">/ ${totalMaxQ}</span>` : `${totalPts}`))
        : `<span style="color:var(--admin-text-muted, #94a3b8);">—</span>`;

      return `
        <tr style="border-bottom: 1px solid #e2e8f0;" data-class-id="${c.id}">
          <td style="padding: 10px 20px; font-weight:var(--fw-strong); color: #0f172a; font-size: 16px; font-family: var(--fm-font-sans, 'Inter', sans-serif); line-height: 1.35;">${escapeHtml(c.levelName)}</td>
          <td style="padding: 10px 20px; font-weight:var(--fw-body); color: #0f172a; font-size: 16px; font-family: var(--fm-font-sans, 'Inter', sans-serif); line-height: 1.35;">${escapeHtml(c.name)}</td>
          <td class="cell-dossier-pts" style="padding: 10px 10px; text-align: center; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; font-family: var(--fm-font-sans, 'Inter', sans-serif); font-variant-numeric: tabular-nums;">
            <div class="dossier-normal-view">
              ${ptsDisplay}
            </div>
            <div class="dossier-edit-view" style="display:none; align-items:center; justify-content:center; gap:6px;">
              ${c.exams.length === 1 ? `
                <input type="number" min="0" max="${c.exams[0].maxQ}" step="1"
                       class="dossier-score-input"
                       data-student-id="${studentId}"
                       data-class-id="${c.id}"
                       data-test-id="${c.exams[0].testId}"
                       data-max-q="${c.exams[0].maxQ}"
                       value="${c.exams[0].hasAttempt ? c.exams[0].pts : ''}"
                       placeholder="${c.exams[0].maxQ}"
                       style="width:58px;height:30px;font-size:14px;font-weight:var(--fw-strong);text-align:center;color:#0f172a;background:#f8fafc;border:1.5px solid var(--quad-c);border-radius:10px;padding:2px 4px;font-variant-numeric:tabular-nums;"
                       onclick="event.stopPropagation();">
                <span style="font-size:14px;color:#64748b;font-weight:var(--fw-strong);">/ ${c.exams[0].maxQ}</span>
              ` : `
                <div style="display:flex;flex-direction:column;gap:4px;align-items:center;">
                  <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">
                    ${c.exams.map((ex, exIdx) => `
                      <div style="display:inline-flex;align-items:center;gap:2px;" title="${escapeHtml(ex.title)}">
                        <span style="font-size:12px;font-weight:var(--fw-strong);color:#64748b;">E${exIdx + 1}:</span>
                        <input type="number" min="0" max="${ex.maxQ}" step="1"
                               class="dossier-score-input"
                               data-student-id="${studentId}"
                               data-class-id="${c.id}"
                               data-test-id="${ex.testId}"
                               data-max-q="${ex.maxQ}"
                               value="${ex.hasAttempt ? ex.pts : ''}"
                               placeholder="${ex.maxQ}"
                               style="width:46px;height:30px;font-size:12px;font-weight:var(--fw-strong);text-align:center;color:#0f172a;background:#f8fafc;border:1.5px solid var(--quad-c);border-radius:10px;padding:1px 2px;font-variant-numeric:tabular-nums;"
                               onclick="event.stopPropagation();">
                      </div>
                    `).join('')}
                  </div>
                  <span style="font-size:12px;color:#64748b;font-weight:var(--fw-strong);">Total: <strong class="dossier-sum-pts">${totalPts}</strong> / ${totalMaxQ || (c.exams.reduce((s, e) => s + e.maxQ, 0))}</span>
                </div>
              `}
            </div>
          </td>
          <td class="cell-dossier-rate" style="padding: 10px 10px; text-align: center; font-size: 16px; font-family: var(--fm-font-sans, 'Inter', sans-serif); font-variant-numeric: tabular-nums;">
            <span class="dossier-rate-val" style="font-weight:var(--fw-strong); color: ${rateColor};">${hasAnyAttempt ? `${avgPct}%` : '—'}</span>
          </td>
          <td class="cell-dossier-grade" style="padding: 10px 10px; text-align: center;">
            <span class="grade-circle dossier-grade-badge" style="display: inline-flex; width: 34px; height: 30px; border-radius: 50%; align-items: center; justify-content: center; font-family: var(--fm-font-display, 'Inter', sans-serif); font-weight:var(--fw-strong); font-size: 16px; color: #ffffff; background: ${color}; box-shadow: 0 1px 4px rgba(0,0,0,0.14);">
              ${displayGrade}
            </span>
          </td>
          <td class="cell-dossier-desc" style="padding: 10px 20px; font-weight:var(--fw-body); color: #1e293b; font-size: 16px; font-family: var(--fm-font-sans, 'Inter', sans-serif); line-height: 1.35; font-variant-numeric: tabular-nums;">
            <span class="dossier-desc-val">${escapeHtml(desc)}</span>
          </td>
        </tr>
      `;
    }).join('') : `
      <tr>
        <td colspan="6" style="text-align: center; padding: 30px; color: var(--admin-text-muted, #94a3b8); font-size: 16px; font-family: var(--fm-font-sans, 'Inter', sans-serif);">
          No official class evaluations recorded for this student yet.
        </td>
      </tr>
    `;

    // Academic Step Summaries Block
    let stepSummariesHtml = '';
    const recSummaries = rec.stepSummaries || {};
    const validSummarySteps = [1, 2, 3].filter(st => recSummaries[st]?.stepAvg != null);
    if (validSummarySteps.length > 0) {
      stepSummariesHtml = `
        <div style="margin-top:20px;">
          <h4 style="margin:0 0 10px;font-size: 16px;font-weight:var(--fw-strong);color:#0f172a;text-transform:uppercase;letter-spacing:0.04em;">Academic Step Summaries</h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;">
            ${validSummarySteps.map(st => {
              const sObj = recSummaries[st];
              const ord = st === 1 ? '1st' : st === 2 ? '2nd' : '3rd';
              const pColor = sObj.predicate === 'EXCELLENT' ? 'var(--grade-a, #22c55e)' : (sObj.predicate === 'VERY GOOD' ? 'var(--grade-b, #6ce615)' : (sObj.predicate === 'GOOD' ? 'var(--grade-c, #facc15)' : (sObj.predicate === 'ENOUGH' ? 'var(--grade-d, #f47c2d)' : 'var(--grade-e, #ef4444)')));
              return `
                <div style="background:#cccccc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
                  <span style="font-size:12px;font-weight:var(--fw-strong);color:#64748b;text-transform:uppercase;">${ord} Step Average</span>
                  <div style="display:flex;align-items:baseline;justify-content:space-between;">
                    <span style="font-size:22px;font-weight:var(--fw-strong);color:#0f172a;font-variant-numeric:tabular-nums;">${Math.round(sObj.stepAvg)}%</span>
                    <span style="font-size: 12px;font-weight:var(--fw-strong);color:${pColor};background:var(--admin-bg-card, #111111);padding:3px 8px;border-radius:10px;">${sObj.predicate}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    // Final Exam Transcript Card (if exists)
    let finalExamHtml = '';
    const fe = studentFinalExam || rec.finalExam;
    if (fe && (fe.practice_score != null || fe.speaking_score != null || fe.certificate_nis)) {
      finalExamHtml = `
        <div style="margin-top:20px;padding:20px 20px;background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <h4 style="margin:0;font-size: 16px;font-weight:var(--fw-strong);color:#0f172a;text-transform:uppercase;letter-spacing:0.04em;">Final Examination & Certificate Transcript</h4>
            <span style="font-family: 'Inter', sans-serif;font-size:12px;font-weight:var(--fw-strong);color:var(--quad-c);background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.08);padding:4px 10px;border-radius:10px;border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25);">${fe.certificate_nis || 'CEC/M/...'}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:10px;">
            <div style="background:#cccccc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 10px;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
              <span style="font-size: 12px;font-weight:var(--fw-strong);color:#64748b;display:block;margin-bottom:4px;">Final Practice</span>
              <strong style="font-size:16px;color:#0f172a;font-variant-numeric:tabular-nums;">${fe.practice_score ?? '—'} <span style="font-size:12px;font-weight:var(--fw-strong);color:#64748b;">(${fe.practice_predicate || '—'})</span></strong>
            </div>
            <div style="background:#cccccc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 10px;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
              <span style="font-size: 12px;font-weight:var(--fw-strong);color:#64748b;display:block;margin-bottom:4px;">Speaking (Cumulative)</span>
              <strong style="font-size:16px;color:#0f172a;font-variant-numeric:tabular-nums;">${fe.speaking_score ?? '—'}</strong>
            </div>
            <div style="background:#cccccc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 10px;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
              <span style="font-size: 12px;font-weight:var(--fw-strong);color:#64748b;display:block;margin-bottom:4px;">Vocabulary (Cumulative)</span>
              <strong style="font-size:16px;color:#0f172a;font-variant-numeric:tabular-nums;">${fe.vocab_score ?? '—'}</strong>
            </div>
            <div style="background:#cccccc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 10px;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
              <span style="font-size: 12px;font-weight:var(--fw-strong);color:#64748b;display:block;margin-bottom:4px;">Grammar (Cumulative)</span>
              <strong style="font-size:16px;color:#0f172a;font-variant-numeric:tabular-nums;">${fe.grammar_score ?? '—'}</strong>
            </div>
          </div>
        </div>
      `;
    }

    // Certificate & Academic Transcript Evaluation
    const certNis = (fe && fe.certificate_nis) || (rec.nis ? `CEC/M/C.${rec.nis}/${(fe && fe.certificate_month) || 'XI'}/${(fe && fe.certificate_year) || 2026}` : 'CEC/M/C.000000/XI/2026');
    const certPredicates = [fe?.practice_predicate, fe?.speaking_predicate, fe?.vocab_predicate, fe?.pronunciation_predicate, fe?.grammar_predicate].filter(Boolean);
    const hasLessPredicate = certPredicates.some(p => String(p).trim().toUpperCase() === 'LESS');
    const isCertEligible = !hasLessPredicate && (fe?.practice_score != null || certPredicates.length >= 3);

    const certificateViewHtml = `
      <div id="dossier-certificate-view" style="display:none; width:100%; box-sizing:border-box;">
        <!-- Status Notification Banner -->
        ${hasLessPredicate ? `
          <div style="background:#450a0a; border:1.5px solid var(--grade-e, #ef4444); border-radius:10px; padding:10px 20px; margin-bottom:20px; display:flex; align-items:center; justify-content:space-between; box-shadow:0 4px 12px rgba(239,68,68,0.2);">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="display:inline-flex; align-items:center; color:var(--grade-e, #ef4444);">${getSvgIcon('alert-triangle', 20)}</span>
              <div>
                <strong style="color:var(--grade-e, #ef4444); font-size:14px; text-transform:uppercase; letter-spacing:0.04em; display:block;">CERTIFICATE STATUS: LOCKED / RETAKE REQUIRED</strong>
                <span style="color:var(--grade-e, #ef4444); font-size:12px;">Student received a 'LESS' predicate. In accordance with TopsCore academic SSOT, certificate is withheld until the remedial examination achieves at least 'GOOD' (Grade C ≥ 60%).</span>
              </div>
            </div>
            <span style="background:var(--grade-e, #ef4444); color:#ffffff; font-size: 12px; font-weight:var(--fw-strong); padding:5px 10px; border-radius:10px; text-transform:uppercase; letter-spacing:0.05em; flex-shrink:0;">RETAKE REQUIRED</span>
          </div>
        ` : `
          <div style="background:#052e16; border:1.5px solid var(--grade-a, #22c55e); border-radius:10px; padding:10px 20px; margin-bottom:20px; display:flex; align-items:center; justify-content:space-between; box-shadow:0 4px 12px rgba(34,197,94,0.15);">
            <div style="display:flex; align-items:center; gap:10px;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--grade-a, #22c55e)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11 14 15 10"/></svg>
              <div>
                <strong style="color:#bbf7d0; font-size:14px; text-transform:uppercase; letter-spacing:0.04em; display:block;">CERTIFICATE STATUS: VERIFIED & READY FOR ISSUANCE</strong>
                <span style="color:var(--grade-a, #22c55e); font-size:12px;">All evaluated competencies have achieved passing threshold. Official certificate authorized for printing and credentialing.</span>
              </div>
            </div>
            <span style="background:var(--grade-a, #22c55e); color:#ffffff; font-size: 12px; font-weight:var(--fw-strong); padding:5px 10px; border-radius:10px; text-transform:uppercase; letter-spacing:0.05em; flex-shrink:0;">AUTHORIZED</span>
          </div>
        `}

        <div id="student-certificate-sheet-wrap" style="display:flex; flex-direction:column; gap:30px;">
          <!-- PAGE 1: OFFICIAL CERTIFICATE OF ACHIEVEMENT (A4 Landscape Ratio) -->
          <div class="certificate-page-front" style="background:#fdfbf7; color:#0f172a; border-radius:10px; padding:40px 50px; box-shadow:0 8px 32px rgba(0,0,0,0.5); width:100%; max-width:820px; margin:0 auto; box-sizing:border-box; border:2.5px solid #b45309; outline:8px solid var(--grade-c, #facc15); outline-offset:-14px; position:relative; font-family:'Inter', sans-serif; text-align:center;">

            <!-- Legal Authority Header -->
            <div style="margin-bottom:10px;">
              <div style="font-family:'Inter', sans-serif; font-size: 12px; font-weight:var(--fw-strong); color:#78350f; letter-spacing:0.12em; text-transform:uppercase;">LEMBAGA KURSUS DAN PELATIHAN</div>
              <h2 style="font-family:'Inter', sans-serif; font-size:24px; font-weight:var(--fw-strong); color:#0f172a; letter-spacing:0.06em; margin:4px 0 2px; text-transform:uppercase;">CAKE ENGLISH COURSE (CEC)</h2>
              <div style="font-family:'Inter', sans-serif; font-size: 12px; font-weight:var(--fw-strong); color:#64748b; letter-spacing:0.03em;">Kampoeng Pare Mataram &bull; NPSN K5669268 &bull; No. P PAUD PNF 421.9/3768/Disdik.B2/XI/2022</div>
              <div style="font-family:'Inter', sans-serif; font-size: 12px; color:#64748b; margin-top:2px;">Jl. Abdul Kadir Munsyi No.16, Punia, Kec. Mataram, Kota Mataram, Nusa Tenggara Barat</div>
              <hr style="border:none; border-top:1.5px solid #b45309; width:65%; margin:10px auto 10px;">
            </div>

            <!-- Certificate Title & Serial -->
            <h1 style="font-family:'Inter', sans-serif; font-size:28px; font-weight:var(--fw-strong); color:#b45309; text-transform:uppercase; letter-spacing:0.08em; margin:8px 0 4px;">CERTIFICATE OF ACHIEVEMENT</h1>
            <div style="font-family: 'Inter', sans-serif; font-size:12px; font-weight:var(--fw-strong); color:#64748b; letter-spacing:0.05em; margin-bottom:20px;">Certificate No: ${escapeHtml(certNis)}</div>

            <!-- Certification Body -->
            <div style="font-family:'Inter', sans-serif; font-size:14px; color:#475569; margin-bottom:6px;">This is to certify that</div>
            <h2 style="font-family:'Inter', sans-serif; font-size:26px; font-weight:var(--fw-strong); color:#0f172a; text-transform:uppercase; letter-spacing:0.04em; margin:6px 0 4px;">${escapeHtml(rec.displayName || rec.name)}</h2>

            <div style="font-family:'Inter', sans-serif; font-size:12px; font-weight:var(--fw-strong); color:#334155; margin-bottom:10px;">
              Place, Date of Birth: <strong>${escapeHtml(rec.birthplace || 'Mataram')}, ${formatDobEnglish(rec.birth_date)}</strong> &nbsp;|&nbsp; Religion: <strong>${escapeHtml(rec.religion || 'Islam')}</strong>
            </div>

            <p style="font-family:'Inter', sans-serif; font-size: 12px; color:#334155; max-width:620px; margin:0 auto 20px; line-height:1.55;">
              has successfully satisfied all educational requirements, practical immersion standards, and comprehensive competency examinations of the <strong>Cake English Course Immersion Program</strong>.
            </p>

            <!-- Standing Pill -->
            <div style="display:inline-flex; align-items:center; gap:8px; background:#fffbeb; border:1.5px solid #fde68a; border-radius:10px; padding:6px 20px; margin:8px auto 20px;">
              <span style="font-family:'Inter', sans-serif; font-size:12px; font-weight:var(--fw-strong); color:#78350f; text-transform:uppercase;">Overall Standing:</span>
              <strong style="font-family:'Inter', sans-serif; font-size:16px; font-weight:var(--fw-strong); color:#b45309; text-transform:uppercase;">${escapeHtml(fe?.practice_predicate || 'EXCELLENT')}</strong>
            </div>

            <div style="text-align:right; font-family:'Inter', sans-serif; font-size:12px; font-weight:var(--fw-strong); color:#475569; margin-bottom:20px; padding-right:20px;">
              Mataram, ${escapeHtml(fe?.certificate_month || 'XI')} ${escapeHtml(String(fe?.certificate_year || 2026))}
            </div>

            <!-- 3-Column Signatories Block -->
            <div style="display:flex; justify-content:space-between; align-items:flex-end; padding:0 20px;">
              <div style="text-align:center; width:190px;">
                <div style="height:40px;"></div>
                <strong style="font-family:'Inter', sans-serif; font-size: 12px; font-weight:var(--fw-strong); color:#0f172a; text-decoration:underline; display:block;">${escapeHtml(fe?.examiner_name || 'MR. SIGIT')}</strong>
                <span style="font-family:'Inter', sans-serif; font-size: 12px; font-weight:var(--fw-strong); color:#64748b;">Lead Examiner</span>
              </div>

              <div style="text-align:center; width:100px;">
                <div style="width:72px; height:70px; border-radius:50%; border:2px dashed #b45309; margin:0 auto; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#b45309; font-family:'Inter', sans-serif; font-size: 12px; font-weight:var(--fw-strong); line-height:1.2;">
                  <span>OFFICIAL</span>
                  <span>SEAL</span>
                  <span>CEC</span>
                </div>
              </div>

              <div style="text-align:center; width:190px;">
                <div style="height:40px;"></div>
                <strong style="font-family:'Inter', sans-serif; font-size: 12px; font-weight:var(--fw-strong); color:#0f172a; text-decoration:underline; display:block;">DIREKTUR CEC</strong>
                <span style="font-family:'Inter', sans-serif; font-size: 12px; font-weight:var(--fw-strong); color:#64748b;">Course Director</span>
              </div>
            </div>

          </div>

          <!-- PAGE 2: OFFICIAL ACADEMIC TRANSCRIPT (Back Side) -->
          <div class="certificate-page-back" style="background:#cccccc; color:#0f172a; border-radius:10px; padding:40px 40px; box-shadow:0 8px 32px rgba(0,0,0,0.5); width:100%; max-width:820px; margin:0 auto; box-sizing:border-box; border:1.5px solid #cbd5e1; font-family:var(--fm-font-sans, 'Inter', sans-serif);">

            <div style="text-align:center; border-bottom:2px solid #0f172a; padding-bottom:10px; margin-bottom:20px;">
              <h2 style="font-family:var(--fm-font-display, 'Inter', sans-serif); font-size:22px; font-weight:var(--fw-strong); color:#0f172a; margin:0 0 4px; text-transform:uppercase; letter-spacing:0.04em;">
                OFFICIAL ACADEMIC TRANSCRIPT
              </h2>
              <div style="font-size:12px; font-weight:var(--fw-strong); color:#64748b; text-transform:uppercase; letter-spacing:0.05em;">
                CAKE ENGLISH COURSE &bull; MATARAM ACADEMIC EVALUATION BOARD
              </div>
            </div>

            <!-- Student Metadata Strip -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 20px; margin-bottom:20px; font-size: 12px;">
              <div><span style="color:#64748b; font-weight:var(--fw-strong);">Full Name:</span> <strong style="color:#0f172a; text-transform:uppercase;">${escapeHtml(rec.displayName || rec.name)}</strong></div>
              <div><span style="color:#64748b; font-weight:var(--fw-strong);">Certificate NIS:</span> <strong style="color:var(--quad-c); font-family: 'Inter', sans-serif;">${escapeHtml(certNis)}</strong></div>
              <div><span style="color:#64748b; font-weight:var(--fw-strong);">Place, DOB:</span> <strong style="color:#0f172a;">${escapeHtml(rec.birthplace || 'Mataram')}, ${formatDobEnglish(rec.birth_date)}</strong></div>
              <div><span style="color:#64748b; font-weight:var(--fw-strong);">Program:</span> <strong style="color:#0f172a;">CEC Camp Intensive Program</strong></div>
            </div>

            <!-- 5 Modalities Evaluation Matrix -->
            <table class="dossier-table" style="width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; margin-bottom:20px;">
              <thead>
                <tr style="background:#f1f5f9; border-top:1.5px solid #cbd5e1; border-bottom:2px solid #cbd5e1;">
                  <th style="width:32%; text-align:left; padding:10px 10px; font-size:12px; font-weight:var(--fw-strong); color:#0f172a; text-transform:uppercase;">COMPETENCY / MODALITY</th>
                  <th style="width:40%; text-align:left; padding:10px 10px; font-size:12px; font-weight:var(--fw-strong); color:#0f172a; text-transform:uppercase;">EVALUATION SCOPE</th>
                  <th style="width:14%; text-align:center; padding:10px 10px; font-size:12px; font-weight:var(--fw-strong); color:#0f172a; text-transform:uppercase;">SCORE</th>
                  <th style="width:14%; text-align:center; padding:10px 10px; font-size:12px; font-weight:var(--fw-strong); color:#0f172a; text-transform:uppercase;">PREDICATE</th>
                </tr>
              </thead>
              <tbody>
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">VOCABULARY</td>
                  <td style="padding:10px 10px; font-size:12px; color:#475569;">Active Lexical Acquisition & Cumulative Retention</td>
                  <td style="text-align:center; padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">${fe?.vocab_score != null ? `${Math.round(fe.vocab_score)}%` : '—'}</td>
                  <td style="text-align:center; padding:10px 10px;"><span style="font-size:12px; font-weight:var(--fw-strong); color:#0f172a;">${escapeHtml(fe?.vocab_predicate || '—')}</span></td>
                </tr>
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">SPEAKING</td>
                  <td style="padding:10px 10px; font-size:12px; color:#475569;">Oral Discourse, Spontaneous Fluency & Interaction</td>
                  <td style="text-align:center; padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">${fe?.speaking_score != null ? `${Math.round(fe.speaking_score)}%` : '—'}</td>
                  <td style="text-align:center; padding:10px 10px;"><span style="font-size:12px; font-weight:var(--fw-strong); color:#0f172a;">${escapeHtml(fe?.speaking_predicate || '—')}</span></td>
                </tr>
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">PRONUNCIATION</td>
                  <td style="padding:10px 10px; font-size:12px; color:#475569;">Phonetic Articulation, Rhythm, Stress & Intonation</td>
                  <td style="text-align:center; padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">${fe?.pronunciation_score != null ? `${Math.round(fe.pronunciation_score)}%` : '—'}</td>
                  <td style="text-align:center; padding:10px 10px;"><span style="font-size:12px; font-weight:var(--fw-strong); color:#0f172a;">${escapeHtml(fe?.pronunciation_predicate || '—')}</span></td>
                </tr>
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">GRAMMAR</td>
                  <td style="padding:10px 10px; font-size:12px; color:#475569;">Structural Mechanics, Syntax & Sentence Architecture</td>
                  <td style="text-align:center; padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">${fe?.grammar_score != null ? `${Math.round(fe.grammar_score)}%` : '—'}</td>
                  <td style="text-align:center; padding:10px 10px;"><span style="font-size:12px; font-weight:var(--fw-strong); color:#0f172a;">${escapeHtml(fe?.grammar_predicate || '—')}</span></td>
                </tr>
                <tr style="border-bottom:2px solid #cbd5e1; background:#f8fafc;">
                  <td style="padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">FINAL PRACTICE EXAM</td>
                  <td style="padding:10px 10px; font-size:12px; color:#475569;">2-Panel Comprehensive Practical Interview</td>
                  <td style="text-align:center; padding:10px 10px; font-weight:var(--fw-strong); color:#0f172a;">${fe?.practice_score != null ? `${fe.practice_score}` : '—'}</td>
                  <td style="text-align:center; padding:10px 10px;"><span style="font-size:12px; font-weight:var(--fw-strong); color:#b45309;">${escapeHtml(fe?.practice_predicate || '—')}</span></td>
                </tr>
              </tbody>
            </table>

            <!-- Grading Legend Scale -->
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 10px; font-size: 12px; color:#475569;">
              <strong style="color:#0f172a; margin-right:8px;">Grading Scale:</strong>
              <span>87 – 100: <strong>EXCELLENT</strong> &bull; 74 – 86: <strong>VERY GOOD</strong> &bull; 60 – 73: <strong>GOOD</strong> (Passing Standard C) &bull; 30 – 59: <strong>ENOUGH</strong> &bull; &lt; 30: <strong>LESS</strong></span>
            </div>

          </div>
        </div>
      </div>
    `;

    backdrop.innerHTML = `
      <div class="student-dossier-dialog" style="max-width: 860px; width: 94vw; max-height: 94vh;">
        <!-- Standardized 40px Title Area (§1.5.1 Centered Title & Zero Subtitle Clutter Invariant) -->
        <div class="modal-header title-area dossier-modal-toolbar" style="height: 40px !important; min-height: 40px !important; max-height: 40px !important; padding: 0 20px !important; border-bottom: none !important; display: flex !important; align-items: center !important; justify-content: space-between !important; background: var(--dark-chrome) !important; box-sizing: border-box !important; flex-shrink: 0 !important; margin: 0 !important;">
          <h3 class="modal-title" style="margin: 0 !important; font-family: var(--fm-font-display, 'Inter', sans-serif) !important; font-size: 16px !important; font-weight:var(--fw-strong) !important; color: #cccccc !important; line-height: 1 !important; letter-spacing: 0.05em !important; text-transform: uppercase !important;">
            STUDENT DOSSIER
          </h3>
          <!-- Segmented Control Tab Switcher -->
          <div class="dossier-tab-control" style="display:inline-flex; background:var(--admin-bg-card, #111111); border:1px solid #334155; border-radius:10px; padding:3px; gap:4px;">
            <button type="button" id="tab-btn-raport" class="btn btn-sm" style="border:none; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); padding:5px 10px; cursor:pointer; background:var(--primary-tactical); color:#ffffff; transition:all 0.15s ease;">
              REPORT CARD
            </button>
            <button type="button" id="tab-btn-certificate" class="btn btn-sm" style="border:none; border-radius:10px; font-size:12px; font-weight:var(--fw-strong); padding:5px 10px; cursor:pointer; background:transparent; color:var(--admin-text-muted, #94a3b8); transition:all 0.15s ease;">
              OFFICIAL CERTIFICATE
            </button>
          </div>
        </div>

        <!-- Scrollable Document Area -->
        <div class="dossier-modal-scroll" style="padding: 20px; background: #060911;">
          <div id="dossier-raport-view">
            <div id="student-dossier-sheet" class="student-dossier-sheet student-raport-portrait" style="background: #cccccc; color: #0f172a; border-radius: 10px; padding: 40px 40px; box-shadow: 0 8px 32px rgba(0,0,0,0.5); width: 100%; max-width: 800px; margin: 0 auto; box-sizing: border-box; font-family: var(--fm-font-sans, 'Inter', sans-serif);">

              <!-- 1. JUDUL HALAMAN: STUDENT REPORT CARD (32px Inter 900) -->
              <div class="raport-header-title" style="text-align: center; border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 20px;">
                <h1 style="font-family: var(--fm-font-display, 'Inter', sans-serif); font-size: 30px; font-weight:var(--fw-strong); color: #0f172a; margin: 0; line-height: 1.1; letter-spacing: -0.01em; text-transform: uppercase;">
                  STUDENT REPORT CARD
                </h1>
              </div>

              <!-- 2. PANEL BIODATA BERBARIS ATAS KE BAWAH DENGAN FOTO PASFOTO (UKURAN FOTO MENGIKUTI TEKS) -->
              <div class="student-profile-panel profile-cv-card profile-cv-hero" style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 20px 20px; margin-bottom: 20px; box-shadow: 0 2px 6px rgba(0,0,0,0.03); display: flex; gap: 20px; align-items: flex-start;">
                <!-- Foto Siswa: Ukuran Tinggi Mengikuti Kolom Teks Secara Dinamis (Rasio 3:4) -->
                <div id="raport-student-photo-box" style="height: 220px; width: 165px; border-radius: 10px; overflow: hidden; border: 2.5px solid #cbd5e1; flex-shrink: 0; background: #cccccc; box-shadow: 0 4px 12px rgba(0,0,0,0.08); display: flex; align-items: center; justify-content: center; position: relative;">
                  ${renderStudentAvatarImg(rec.photo_url, rec.displayName || rec.name, rec.gender, 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; display: block;')}
                </div>

                <!-- Stacked Biodata Rows: Rapat, Rapi & Berbaris Atas ke Bawah (Zero Gap Buatan) -->
                <div class="profile-hero-meta-table" style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px;">

                  <!-- Row 1: Full Name -->
                  <div class="profile-hero-meta-row" style="display: flex; align-items: center; font-size: 16px; line-height: 1.4;">
                    <span class="profile-meta-lbl" style="width: 135px; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; white-space: nowrap;">Full Name</span>
                    <span class="profile-meta-colon" style="width: 12px; text-align: center; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; margin-right: 8px;">:</span>
                    <strong style="font-family: var(--fm-font-display, 'Inter', sans-serif); font-size: 16px; font-weight:var(--fw-strong); color: #0f172a;">${escapeHtml(rec.displayName || rec.name)}</strong>
                  </div>

                  <!-- Row 2: Sex / Gender -->
                  <div class="profile-hero-meta-row" style="display: flex; align-items: center; font-size: 16px; line-height: 1.4;">
                    <span class="profile-meta-lbl" style="width: 135px; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; white-space: nowrap;">Gender</span>
                    <span class="profile-meta-colon" style="width: 12px; text-align: center; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; margin-right: 8px;">:</span>
                    <strong style="color: #0f172a; text-transform: capitalize; font-weight:var(--fw-strong);">${escapeHtml(rec.gender || '—')}</strong>
                  </div>

                  <!-- Row 3: Place & Date of Birth -->
                  <div class="profile-hero-meta-row" style="display: flex; align-items: center; font-size: 16px; line-height: 1.4;">
                    <span class="profile-meta-lbl" style="width: 135px; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; white-space: nowrap;">Place, DOB</span>
                    <span class="profile-meta-colon" style="width: 12px; text-align: center; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; margin-right: 8px;">:</span>
                    <strong style="color: #0f172a; font-weight:var(--fw-strong); font-variant-numeric: tabular-nums;">${escapeHtml(rec.birthplace ? `${rec.birthplace}, ${rec.birth_date || '—'}` : (rec.birth_date || '—'))}</strong>
                  </div>

                  <!-- Row 4: Age -->
                  <div class="profile-hero-meta-row" style="display: flex; align-items: center; font-size: 16px; line-height: 1.4;">
                    <span class="profile-meta-lbl" style="width: 135px; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; white-space: nowrap;">Age</span>
                    <span class="profile-meta-colon" style="width: 12px; text-align: center; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; margin-right: 8px;">:</span>
                    <strong style="color: #0f172a; font-weight:var(--fw-strong); font-variant-numeric: tabular-nums;">${escapeHtml(rec.ageDisplay || '—')} yo</strong>
                  </div>

                  <!-- Row 5: Education -->
                  <div class="profile-hero-meta-row" style="display: flex; align-items: center; font-size: 16px; line-height: 1.4;">
                    <span class="profile-meta-lbl" style="width: 135px; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; white-space: nowrap;">Education</span>
                    <span class="profile-meta-colon" style="width: 12px; text-align: center; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; margin-right: 8px;">:</span>
                    <strong style="color: #0f172a; font-weight:var(--fw-strong);">${escapeHtml(formatLastEducation(rec.education))}</strong>
                  </div>

                  <!-- Row 6: Address -->
                  <div class="profile-hero-meta-row" style="display: flex; align-items: baseline; font-size: 16px; line-height: 1.4;">
                    <span class="profile-meta-lbl" style="width: 135px; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; white-space: nowrap;">Address</span>
                    <span class="profile-meta-colon" style="width: 12px; text-align: center; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; margin-right: 8px;">:</span>
                    <strong style="color: #0f172a; font-weight:var(--fw-strong); line-height: 1.35;">${escapeHtml(formatFullStudentAddress(rec))}</strong>
                  </div>

                  <!-- Row 7: Course Data (Institusi Program Batch tanpa tanda pemisah strip/titik, font hitam) -->
                  <div class="profile-hero-meta-row" style="display: flex; align-items: center; font-size: 16px; line-height: 1.4;">
                    <span class="profile-meta-lbl" style="width: 135px; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; white-space: nowrap;">Course Data</span>
                    <span class="profile-meta-colon" style="width: 12px; text-align: center; font-weight:var(--fw-strong); color: #64748b; flex-shrink: 0; margin-right: 8px;">:</span>
                    <strong style="color: #0f172a; font-weight:var(--fw-strong); letter-spacing: 0.01em;">${escapeHtml(courseDataText)}</strong>
                    <button type="button" class="btn-transfer-batch-meta" id="btn-meta-transfer-batch" data-html2canvas-ignore="true" style="margin-left: 10px; height: 30px; padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; background: rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); border: 1px solid var(--quad-c); color: var(--quad-c); transition: all 0.15s ease;" title="Transfer this student to another active batch">
                      ${getSvgIcon('refresh', 12)} Transfer Batch
                    </button>
                  </div>

                </div>
              </div>

              ${isCampStudent ? campRaportHtml : `
                <!-- 4. TABEL NILAI KELAS: LEVEL | CLASS NAME | POINT | RATE | GRADE | GRADE DESCRIPTION -->
                <div class="level-transcript-block" style="margin-top: 10px;">
                  <table class="dossier-table" style="width: 100%; border-collapse: collapse; font-family: var(--fm-font-sans, 'Inter', sans-serif); font-variant-numeric: tabular-nums;">
                    <thead>
                      <tr style="background: #f1f5f9; border-top: 1.5px solid #cbd5e1; border-bottom: 2px solid #cbd5e1;">
                        <th style="width: 16%; text-align: left; padding: 10px 20px; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--fm-font-sans, 'Inter', sans-serif);">LEVEL</th>
                        <th style="width: 32%; text-align: left; padding: 10px 20px; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--fm-font-sans, 'Inter', sans-serif);">CLASS NAME</th>
                        <th style="width: 14%; text-align: center; padding: 10px 10px; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--fm-font-sans, 'Inter', sans-serif);">PTS</th>
                        <th style="width: 10%; text-align: center; padding: 10px 10px; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--fm-font-sans, 'Inter', sans-serif);">SCR</th>
                        <th style="width: 10%; text-align: center; padding: 10px 10px; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--fm-font-sans, 'Inter', sans-serif);">GRADE</th>
                        <th style="width: 18%; text-align: left; padding: 10px 20px; font-size: 16px; font-weight:var(--fw-strong); color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; font-family: var(--fm-font-sans, 'Inter', sans-serif);">GRADE DESCRIPTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${rowsHtml}
                    </tbody>
                  </table>
                </div>

                ${stepSummariesHtml}
              `}
              ${finalExamHtml}

            </div>
          </div>
          ${certificateViewHtml}
        </div>

        <!-- Modal Footer CTA Area: CLOSE & EDIT MODE (Left) | Student Pager (Center) | Export to PDF (Right) -->
        <div class="modal-footer" style="height:60px; min-height:60px; max-height:60px; padding:0 10px; gap:10px; display:flex; align-items:center; justify-content:space-between; border-top:none; background:var(--admin-bg-card, #111111); flex-shrink:0; box-sizing:border-box;">

          <!-- Pojok Kiri Bawah: CLOSE, TRANSFER BATCH & EDIT MODE Buttons -->
          <div style="flex: 1; display: flex; justify-content: flex-start; align-items: center; gap: 8px;">
            <button type="button" class="btn btn-secondary btn-sm btn-modal-close-left" id="btn-close-dossier-modal" style="display: inline-flex !important; align-items: center; justify-content: center; height: 40px; min-height: 40px; line-height: 40px; font-family: var(--fm-font-sans, 'Inter', sans-serif); font-weight:var(--fw-strong); font-size: 12px; background: rgba(255, 255, 255, 0.08); color: var(--admin-text-main, #f8fafc); border: 1px solid rgba(255, 255, 255, 0.2); padding: 0 20px; border-radius: 10px; cursor: pointer;">
              CLOSE
            </button>
            <button type="button" class="btn btn-sm" id="btn-dossier-transfer-batch" style="height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12);border:1px solid var(--quad-c);color:var(--quad-c);transition:all 0.15s ease;" title="Transfer this student to another active batch">
              ${getSvgIcon('refresh', 14)} Transfer Batch
            </button>
            <button type="button" class="btn btn-sm" id="btn-dossier-toggle-edit" style="height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--dark-chrome, #222222);border:none;color:var(--quad-c);transition:all 0.15s ease;" title="Toggle Edit Mode to calibrate student scores">
              ${getSvgIcon('edit', 14)} Edit Mode
            </button>
          </div>

          <!-- Tengah Area CTA: Tombol Panah Pindah Siswa (Carousel Pager) -->
          <div style="flex: 1; display: flex; justify-content: center; align-items: center;">
            ${list.length > 1 ? `
              <div class="d-flex align-center gap-1" style="background: rgba(255, 255, 255, 0.05); padding: 3px 8px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.12);">
                <button class="btn btn-secondary btn-sm" id="btn-modal-prev-dossier" ${!hasPrev ? 'disabled style="opacity:0.3;cursor:not-allowed;"' : 'style="cursor:pointer;"'} title="Previous Student (ArrowLeft)">←</button>
                <span style="padding: 0 10px; font-weight:var(--fw-strong); color: var(--admin-text-main, #f8fafc); font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size: 14px; font-variant-numeric: tabular-nums;">${positionText}</span>
                <button class="btn btn-secondary btn-sm" id="btn-modal-next-dossier" ${!hasNext ? 'disabled style="opacity:0.3;cursor:not-allowed;"' : 'style="cursor:pointer;"'} title="Next Student (ArrowRight)">→</button>
              </div>
            ` : ''}
          </div>

          <!-- Pojok Kanan Bawah: Export to PDF -->
          <div style="flex: 1; display: flex; justify-content: flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-export-pdf-dossier" style="display: inline-flex; align-items: center; gap: 8px; font-weight:var(--fw-strong); background: var(--quad-c); border: 1px solid var(--quad-c); font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size: 14px; padding: 8px 20px; border-radius: 10px; cursor: pointer; color: #ffffff;">
              ${getSvgIcon('download', 16)} Export to PDF
            </button>
          </div>

        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    // Dynamically synchronize photo box height and 3:4 width with exact text table height
    const syncRaportPhotoHeight = () => {
      const metaTable = backdrop.querySelector('.profile-hero-meta-table');
      const photoBox = backdrop.querySelector('#raport-student-photo-box');
      if (metaTable && photoBox) {
        const h = metaTable.offsetHeight;
        if (h > 60) {
          photoBox.style.height = `${h}px`;
          photoBox.style.width = `${Math.round(h * 3 / 4)}px`;
        }
      }
    };
    requestAnimationFrame(syncRaportPhotoHeight);
    setTimeout(syncRaportPhotoHeight, 50);
    setTimeout(syncRaportPhotoHeight, 250);
    window.addEventListener('resize', syncRaportPhotoHeight);

    const raportPhotoImg = backdrop.querySelector('#raport-student-photo-box img');
    if (raportPhotoImg) {
      if (raportPhotoImg.complete) {
        syncRaportPhotoHeight();
      } else {
        raportPhotoImg.addEventListener('load', syncRaportPhotoHeight, { once: true });
      }
    }

    // Event wiring & Instant Single-Click Modal Dismissal
    let hasDossierEdits = false;
    let isDossierEditOn = false;

    const cleanupDossier = (isReverting = true) => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', syncRaportPhotoHeight);
      document.body.style.overflow = '';
      if (hasDossierEdits && typeof window.renderStudents === 'function') {
        window.renderStudents();
      }
      if (isReverting) {
        const fallback = window._lastSectionBeforeProfile || localStorage.getItem('topscore_admin_last_section') || 'students';
        if (window.history && window.history.replaceState) {
          try {
            const url = new URL(window.location.href);
            url.hash = '#' + fallback;
            window.history.replaceState(null, '', url.toString());
          } catch (_) {}
        } else {
          try { window.location.hash = '#' + fallback; } catch (_) {}
        }
      }
    };

    const closeAllDossierModals = () => {
      document.querySelectorAll('#student-dossier-modal, .student-modal-backdrop, #student-profile-modal').forEach(el => el.remove());
      cleanupDossier(true);
    };

    // Close action (Pojok Kiri Bawah button - Instant 1-Click Close)
    const closeBtn = backdrop.querySelector('#btn-close-dossier-modal');
    if (closeBtn) closeBtn.onclick = (e) => {
      e.stopPropagation();
      closeAllDossierModals();
    };

    // Transfer Batch action
    const transferBatchBtn = backdrop.querySelector('#btn-dossier-transfer-batch');
    const metaTransferBtn = backdrop.querySelector('#btn-meta-transfer-batch');
    const handleTransferClick = (e) => {
      e.stopPropagation();
      if (typeof window.openTransferBatchModal === 'function') {
        window.openTransferBatchModal(rec.id);
      }
    };
    if (transferBatchBtn) transferBatchBtn.onclick = handleTransferClick;
    if (metaTransferBtn) metaTransferBtn.onclick = handleTransferClick;

    // Edit Mode Toggle Button inside Student Academic Report
    const toggleDossierEditBtn = backdrop.querySelector('#btn-dossier-toggle-edit');
    if (toggleDossierEditBtn) {
      toggleDossierEditBtn.onclick = (e) => {
        e.stopPropagation();
        isDossierEditOn = !isDossierEditOn;
        const sheet = backdrop.querySelector('#student-dossier-sheet');
        if (sheet) {
          sheet.querySelectorAll('.dossier-normal-view').forEach(el => {
            el.style.display = isDossierEditOn ? 'none' : 'block';
          });
          sheet.querySelectorAll('.dossier-edit-view').forEach(el => {
            el.style.display = isDossierEditOn ? 'flex' : 'none';
          });
        }
        toggleDossierEditBtn.innerHTML = isDossierEditOn
          ? `${getSvgIcon('check-circle', 14)} Done Editing`
          : `${getSvgIcon('edit', 14)} Edit Mode`;
        toggleDossierEditBtn.style.cssText = isDossierEditOn
          ? 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--quad-c);border:1px solid var(--quad-c);color:#ffffff;box-shadow: none !important;transition:all 0.15s ease;'
          : 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:transparent;border:1px solid var(--quad-c);color:var(--quad-c);transition:all 0.15s ease;';
      };
    }

    // Direct Inline Score Edit inside Student Academic Report
    backdrop.addEventListener('change', async (e) => {
      const target = e.target;

      // 1. Handle Academic Exam Input (Storytelling, Grammar, 4th Subject, Speaking)
      if (target.matches('.dossier-academic-input')) {
        const sId = target.dataset.studentId;
        const stepLevel = parseInt(target.dataset.step, 10);
        const subjectCode = target.dataset.subject;
        const examKey = target.dataset.key;
        const targetScore = Number(target.dataset.target) || 10;
        const valStr = (target.value || '').trim();

        if (!sId || !stepLevel || !subjectCode || !examKey) return;
        if (valStr === '') return;

        const valNum = Number(valStr);
        if (isNaN(valNum)) {
          if (typeof showToast === 'function') showToast('Please enter a valid numeric score.', 'warning');
          return;
        }

        const minVal = subjectCode === 'STORYTELLING' ? 1 : 0;
        const clampedRaw = Math.max(minVal, valNum);
        const percentage = targetScore > 0 ? Math.round((clampedRaw / targetScore) * 10000) / 100 : 0;
        const grade = typeof calculateGrade === 'function' ? calculateGrade(percentage) : (percentage >= 90 ? 'A' : percentage >= 80 ? 'B' : percentage >= 60 ? 'C' : percentage >= 30 ? 'D' : 'E');

        target.value = clampedRaw;

        try {
          if (typeof showLoading === 'function') showLoading('Saving grade...');
          const instCode = String(rec?.instName || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
          const subjPrefix = subjectCode.includes('STORY') ? 'Story' : (subjectCode.includes('GRAMMAR') ? 'Grammar' : (subjectCode.includes('SPEAK') ? 'Speaking' : (subjectCode.includes('GFS') ? 'GFS' : (subjectCode.includes('PRON') ? 'Pronunciation' : (subjectCode.includes('VOCAB') ? 'Vocab' : (subjectCode.includes('BASIC') ? 'Basic' : subjectCode))))));
          const colLabel = `${subjPrefix} ${examKey}`;
          const sb = await getSupabase();
          const [sbSaveRes, saveRes] = await Promise.all([
            upsertAcademicAssessmentToSupabase(sb, {
              studentId: sId,
              batchId: rec?.batch_id,
              stepLevel,
              subjectCode,
              assessmentKey: examKey,
              rawScore: clampedRaw,
              targetScore,
              percentage,
              grade
            }),
            syncToSheets('upsertGrades', {
              institution: instCode,
              stepLevel: Number(stepLevel || 1),
              subjectCode,
              rows: [{
                student_id: sId,
                batch: rec.batchName || '',
                level: stepLevel,
                name: rec.name || '',
                program: rec.progName || '',
                fields: { [colLabel]: clampedRaw }
              }]
            })
          ]);
          if ((!saveRes || saveRes.ok === false) && !sbSaveRes?.ok) {
            throw new Error(saveRes?.error || sbSaveRes?.error || 'Grade sync failed');
          }

          hasDossierEdits = true;

          // Update in-memory academicMap
          academicMap.set(`${stepLevel}:${subjectCode}:${examKey}`, {
            raw_score: clampedRaw,
            target_score: targetScore,
            percentage: percentage,
            grade: grade
          });

          // Live update the row pills, NA, Grade, and Predicate
          const tr = target.closest('tr');
          if (tr) {
            const inputsInRow = Array.from(tr.querySelectorAll('.dossier-academic-input'));
            let pctSum = 0;
            let count = 0;
            inputsInRow.forEach(inp => {
              const v = (inp.value || '').trim();
              if (v !== '') {
                const raw = Number(v) || 0;
                const tgt = Number(inp.dataset.target) || 10;
                pctSum += tgt > 0 ? (raw / tgt) * 100 : 0;
                count++;
              }
            });
            const subNa = count > 0 ? Math.round((pctSum / count) * 100) / 100 : null;
            const subGrade = subNa != null ? ((typeof getGrade === 'function') ? getGrade(subNa) : 'C') : '—';
            const subDisplayGrade = (subGrade === 'S' || subGrade === '★') ? '★' : subGrade;
            const subColor = subNa != null ? getExamGradeColor(subDisplayGrade) : '#64748b';
            const subRateColor = subNa != null ? (typeof getGradeColorByScore === 'function' ? getGradeColorByScore(subNa) : subColor) : '#64748b';
            const subDesc = subNa != null ? getExamGradeDescription(subDisplayGrade, subNa) : 'Not Attempted';

            const naEl = tr.querySelector('.dossier-na-val');
            if (naEl) {
              naEl.textContent = subNa != null ? `${Math.round(subNa)}%` : '—';
              naEl.style.color = subRateColor;
            }
            const gradeEl = tr.querySelector('.dossier-grade-badge');
            if (gradeEl) {
              gradeEl.textContent = subDisplayGrade;
              gradeEl.style.background = subColor;
            }
            const predEl = tr.querySelector('.dossier-pred-val');
            if (predEl) predEl.textContent = subDesc;

            // Update normal view pills
            const normalView = tr.querySelector('.dossier-normal-view');
            if (normalView) {
              normalView.innerHTML = inputsInRow.map(inp => {
                const k = inp.dataset.key;
                const v = (inp.value || '').trim();
                const tgt = Number(inp.dataset.target) || 10;
                const raw = v !== '' ? Number(v) : null;
                const p = raw != null && tgt > 0 ? Math.round((raw / tgt) * 100) : null;
                const label = k === 'PRACTICE' ? 'Practice' : k;
                const pColor = p != null ? getGradeColorByScore(p) : '#64748b';
                return `<span style="display:inline-flex;align-items:center;padding:2px 6px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);color:#0f172a;margin:2px;">${label}: <strong style="margin-left:3px;color:${pColor};">${raw != null ? `${raw}/${tgt}` : '—'}</strong></span>`;
              }).join('');
            }
          }

          // Live update Step Average & Predicate in table header and tfoot
          const stepContainer = target.closest('[data-step-container]');
          if (stepContainer) {
            const naVals = [];
            stepContainer.querySelectorAll('tbody tr').forEach(row => {
              const text = row.querySelector('.dossier-na-val')?.textContent?.trim() || '';
              if (text && text !== '—') {
                const num = parseFloat(text.replace('%', ''));
                if (!isNaN(num)) naVals.push(num);
              }
            });
            const newStepAvg = naVals.length > 0 ? Math.round((naVals.reduce((a, b) => a + b, 0) / naVals.length) * 100) / 100 : null;
            const newPred = newStepAvg != null ? getCertificatePredicate(newStepAvg) : '—';
            const newPredColor = newPred === 'EXCELLENT' ? 'var(--grade-a, #22c55e)' : (newPred === 'VERY GOOD' ? 'var(--grade-b, #6ce615)' : (newPred === 'GOOD' ? 'var(--grade-c, #facc15)' : (newPred === 'ENOUGH' ? 'var(--grade-d, #f47c2d)' : 'var(--grade-e, #ef4444)')));

            const headerAvg = stepContainer.querySelector('.step-header-avg');
            if (headerAvg) headerAvg.textContent = newStepAvg != null ? `${Math.round(newStepAvg)}%` : '—';
            const headerPred = stepContainer.querySelector('.step-header-pred');
            if (headerPred) {
              headerPred.textContent = newPred;
              headerPred.style.background = newPredColor;
            }

            const footerAvg = stepContainer.querySelector('.step-footer-avg');
            if (footerAvg) footerAvg.textContent = newStepAvg != null ? `${Math.round(newStepAvg)}%` : '—';
            const footerPred = stepContainer.querySelector('.step-footer-pred span');
            if (footerPred) {
              footerPred.textContent = newPred;
              footerPred.style.background = newPredColor;
            }

            if (rec.stepSummaries && rec.stepSummaries[stepLevel]) {
              rec.stepSummaries[stepLevel].stepAvg = newStepAvg;
              rec.stepSummaries[stepLevel].predicate = newPred;
            }
          }

          if (typeof showToast === 'function') showToast(`✓ ${subjectCode} ${examKey} saved: ${clampedRaw}/${targetScore} (${percentage}%)`, 'success', 2000);
        } catch (err) {
          console.error('Error saving academic score:', err);
          if (typeof showToast === 'function') showToast('Failed to save score: ' + (err.message || err), 'error');
        } finally {
          if (typeof hideLoading === 'function') hideLoading();
        }
        return;
      }

      // 2. Handle Final Examination Field Input
      if (target.matches('.dossier-final-input')) {
        const sId = target.dataset.studentId;
        const field = target.dataset.field;
        const val = (target.value || '').trim();
        if (!sId || !field) return;

        try {
          if (typeof showLoading === 'function') showLoading('Saving final exam detail...');
          const sb = await getSupabase();
          const { error } = await sb.from('student_final_examinations')
            .update({ [field]: val })
            .eq('student_id', sId);
          if (error) throw error;
          hasDossierEdits = true;
          if (typeof showToast === 'function') showToast('✓ Final exam detail saved', 'success', 2000);
        } catch (err) {
          console.error('Error updating final exam field:', err);
          if (typeof showToast === 'function') showToast('Failed to update final exam: ' + (err.message || err), 'error');
        } finally {
          if (typeof hideLoading === 'function') hideLoading();
        }
        return;
      }

      // 3. Handle Standard / Non-Camp Exam Score Input
      if (target.matches('.dossier-score-input')) {
        const sId = target.dataset.studentId;
        const cId = target.dataset.classId;
        const tId = target.dataset.testId;
        const maxQ = Number(target.dataset.maxQ) || 120;
        const valStr = (target.value || '').trim();

        if (!sId || !cId || !tId) return;

        if (valStr === '') return;

        const valNum = Number(valStr);
        if (isNaN(valNum)) {
          if (typeof showToast === 'function') showToast('Please enter a valid numeric score.', 'warning');
          return;
        }

        const clampedPts = Math.round(Math.max(0, Math.min(maxQ, valNum)));
        const pct = maxQ > 0 ? Math.round((clampedPts / maxQ) * 100) : 0;
        const grade = typeof calculateGrade === 'function' ? calculateGrade(pct) : 'C';

        target.value = clampedPts;

        try {
          if (typeof showLoading === 'function') showLoading('Saving score...');
          await adminApplyForgiven({
            classId: cId,
            studentIds: [sId],
            testActions: [{
              testId: tId,
              action: 'manual',
              percentage: pct,
              score: clampedPts,
              grade
            }],
            forgivenBy: 'Mr. Top',
            reason: 'Student Dossier Direct Edit'
          });

          hasDossierEdits = true;
          if (typeof clearAdminCache === 'function') clearAdminCache('attempts');

          // Update the row display live
          const tr = target.closest('tr');
          if (tr) {
            const inputsInRow = Array.from(tr.querySelectorAll('.dossier-score-input'));
            let rowTotalPts = 0;
            let rowTotalMaxQ = 0;
            let rowPctSum = 0;
            let count = 0;
            inputsInRow.forEach(inp => {
              const v = (inp.value || '').trim();
              if (v !== '') {
                const p = Number(v) || 0;
                const m = Number(inp.dataset.maxQ) || 120;
                rowTotalPts += p;
                rowTotalMaxQ += m;
                rowPctSum += (m > 0 ? (p / m) * 100 : 0);
                count++;
              }
            });
            const rowAvgPct = count > 0 ? Math.round(rowPctSum / count) : 0;
            const rowGrade = count > 0 ? ((typeof getGrade === 'function') ? getGrade(rowAvgPct) : '—') : '—';
            const rowDisplayGrade = (rowGrade === 'S' || rowGrade === '★') ? '★' : rowGrade;
            const rowColor = count > 0 ? getExamGradeColor(rowDisplayGrade) : '#64748b';
            const rowRateColor = count > 0 ? (typeof getGradeColorByScore === 'function' ? getGradeColorByScore(rowAvgPct) : rowColor) : '#64748b';
            const rowDesc = count > 0 ? getExamGradeDescription(rowDisplayGrade, rowAvgPct) : 'Not Attempted';

            const normalView = tr.querySelector('.dossier-normal-view');
            if (normalView) {
              normalView.innerHTML = count > 0
                ? (rowTotalMaxQ > 0 ? `${rowTotalPts} <span style="font-size: 14px; color: #64748b; font-weight:var(--fw-body);">/ ${rowTotalMaxQ}</span>` : `${rowTotalPts}`)
                : `<span style="color:var(--admin-text-muted, #94a3b8);">—</span>`;
            }
            const sumPtsEl = tr.querySelector('.dossier-sum-pts');
            if (sumPtsEl) sumPtsEl.textContent = rowTotalPts;

            const rateVal = tr.querySelector('.dossier-rate-val');
            if (rateVal) {
              rateVal.textContent = count > 0 ? `${rowAvgPct}%` : '—';
              rateVal.style.color = rowRateColor;
            }

            const gradeBadge = tr.querySelector('.dossier-grade-badge');
            if (gradeBadge) {
              gradeBadge.textContent = rowDisplayGrade;
              gradeBadge.style.background = rowColor;
            }

            const descVal = tr.querySelector('.dossier-desc-val');
            if (descVal) descVal.textContent = rowDesc;
          }

          if (typeof showToast === 'function') showToast(`✓ Score saved: ${clampedPts} pts (${pct}%)`, 'success', 2000);
        } catch (err) {
          console.error('Error saving dossier score:', err);
          if (typeof showToast === 'function') showToast('Failed to save score: ' + (err.message || err), 'error');
        } finally {
          if (typeof hideLoading === 'function') hideLoading();
        }
      }
    });

    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target.matches('.dossier-score-input') || e.target.matches('.dossier-academic-input') || e.target.matches('.dossier-final-input'))) {
        e.target.blur();
      }
    });

    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        closeAllDossierModals();
      }
    };

    // Carousel actions in Center of CTA
    const prevBtn = backdrop.querySelector('#btn-modal-prev-dossier');
    const nextBtn = backdrop.querySelector('#btn-modal-next-dossier');
    if (prevBtn && hasPrev) {
      prevBtn.onclick = (e) => {
        e.stopPropagation();
        closeAllDossierModals();
        window.showStudentDossierModal(prevId);
      };
    }
    if (nextBtn && hasNext) {
      nextBtn.onclick = (e) => {
        e.stopPropagation();
        closeAllDossierModals();
        window.showStudentDossierModal(nextId);
      };
    }

    // Export PDF Button & Segmented Tab Switcher Wiring
    const exportPdfBtn = backdrop.querySelector('#btn-export-pdf-dossier');
    const tabBtnRaport = backdrop.querySelector('#tab-btn-raport');
    const tabBtnCert = backdrop.querySelector('#tab-btn-certificate');
    const raportView = backdrop.querySelector('#dossier-raport-view');
    const certView = backdrop.querySelector('#dossier-certificate-view');
    const toggleEditBtn = backdrop.querySelector('#btn-dossier-toggle-edit');

    if (tabBtnRaport && tabBtnCert) {
      tabBtnRaport.onclick = (e) => {
        e.stopPropagation();
        tabBtnRaport.style.background = 'var(--primary-tactical)';
        tabBtnRaport.style.color = '#090d16';
        tabBtnCert.style.background = 'transparent';
        tabBtnCert.style.color = '#94a3b8';
        if (raportView) raportView.style.display = 'block';
        if (certView) certView.style.display = 'none';
        if (toggleEditBtn) toggleEditBtn.style.display = 'inline-flex';
        if (exportPdfBtn) {
          exportPdfBtn.innerHTML = `${getSvgIcon('download', 16)} Export to PDF`;
          exportPdfBtn.disabled = false;
          exportPdfBtn.style.opacity = '1';
          exportPdfBtn.style.cursor = 'pointer';
        }
      };

      tabBtnCert.onclick = (e) => {
        e.stopPropagation();
        tabBtnCert.style.background = 'var(--primary-tactical)';
        tabBtnCert.style.color = '#090d16';
        tabBtnRaport.style.background = 'transparent';
        tabBtnRaport.style.color = '#94a3b8';
        if (raportView) raportView.style.display = 'none';
        if (certView) certView.style.display = 'block';
        if (toggleEditBtn) toggleEditBtn.style.display = 'none';
        if (exportPdfBtn) {
          if (hasLessPredicate) {
            exportPdfBtn.innerHTML = `${getSvgIcon('alert-triangle', 14)} Locked (Retake Required)`;
            exportPdfBtn.disabled = true;
            exportPdfBtn.style.opacity = '0.5';
            exportPdfBtn.style.cursor = 'not-allowed';
          } else {
            exportPdfBtn.innerHTML = `${getSvgIcon('download', 16)} Print Certificate (PDF)`;
            exportPdfBtn.disabled = false;
            exportPdfBtn.style.opacity = '1';
            exportPdfBtn.style.cursor = 'pointer';
          }
        }
      };
    }

    // Export PDF (Portrait Raport vs Landscape Certificate)
    if (exportPdfBtn) {
      exportPdfBtn.onclick = async () => {
        // A. If Certificate View is active
        if (certView && certView.style.display !== 'none') {
          if (hasLessPredicate) {
            showToast('Certificate locked: Student has unfulfilled LESS predicate. Remedial required before issuance.', 'warning');
            return;
          }
          const certWrap = backdrop.querySelector('#student-certificate-sheet-wrap');
          if (!certWrap) return;

          if (typeof window.html2pdf !== 'function') {
            showToast('Loading PDF engine...', 'info');
            try {
              await new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = './js/vendor/html2pdf.bundle.min.js?v=20261119_v1';
                script.onload = resolve;
                script.onerror = () => {
                  const cdnScript = document.createElement('script');
                  cdnScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
                  cdnScript.onload = resolve;
                  cdnScript.onerror = reject;
                  document.head.appendChild(cdnScript);
                };
                document.head.appendChild(script);
              });
            } catch (e) {
              showToast('Failed to load PDF engine. Check connection or vendor files.', 'error');
              return;
            }
          }

          const safeStudentName = (rec.displayName || rec.name || 'Student').replace(/[^a-zA-Z0-9_-]/g, '_');
          const filename = `CEC_Certificate_${safeStudentName}_${cleanBatch || 'General'}.pdf`;

          showToast('Exporting Landscape Certificate & Transcript PDF...', 'info');
          exportPdfBtn.disabled = true;
          exportPdfBtn.style.opacity = '0.6';

          try {
            const opt = {
              margin: [8, 10, 8, 10],
              filename: filename,
              image: { type: 'jpeg', quality: 0.98 },
              html2canvas: { scale: 2, useCORS: true, letterRendering: true, logging: false },
              jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
            };

            await window.html2pdf().set(opt).from(certWrap).save();
            showToast('Certificate & Transcript PDF downloaded!', 'success');
          } catch (err) {
            console.error('Certificate Export Error:', err);
            showToast('Failed to export certificate PDF: ' + (err.message || err), 'error');
          } finally {
            exportPdfBtn.disabled = false;
            exportPdfBtn.style.opacity = '1';
          }
          return;
        }

        // B. Otherwise export Portrait Report Card
        syncRaportPhotoHeight();

        if (typeof window.html2pdf !== 'function') {
          showToast('Loading PDF engine...', 'info');
          try {
            await new Promise((resolve, reject) => {
              const script = document.createElement('script');
              script.src = './js/vendor/html2pdf.bundle.min.js?v=20261119_v1';
              script.onload = resolve;
              script.onerror = () => {
                const cdnScript = document.createElement('script');
                cdnScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
                cdnScript.onload = resolve;
                cdnScript.onerror = reject;
                document.head.appendChild(cdnScript);
              };
              document.head.appendChild(script);
            });
          } catch (e) {
            showToast('Failed to load PDF engine. Check connection or vendor files.', 'error');
            return;
          }
        }

        const sheetEl = backdrop.querySelector('#student-dossier-sheet');
        if (!sheetEl) return;

        const safeStudentName = (rec.displayName || rec.name || 'Student').replace(/[^a-zA-Z0-9_-]/g, '_');
        const filename = `TopsCore_Raport_${safeStudentName}_${cleanBatch || 'General'}.pdf`;

        showToast('Exporting Portrait PDF Raport...', 'info');
        exportPdfBtn.disabled = true;
        exportPdfBtn.style.opacity = '0.6';

        try {
          const opt = {
            margin: [8, 10, 8, 10],
            filename: filename,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, letterRendering: true, logging: false },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
          };

          await window.html2pdf().set(opt).from(sheetEl).save();
          showToast('Portrait PDF Raport downloaded!', 'success');
        } catch (err) {
          console.error('PDF Export Error:', err);
          showToast('Failed to export PDF: ' + (err.message || err), 'error');
        } finally {
          exportPdfBtn.disabled = false;
          exportPdfBtn.style.opacity = '1';
        }
      };
    }

    const onKey = (e) => {
      if (e.key === 'Escape') {
        backdrop.remove();
        cleanupDossier(true);
      } else if (e.key === 'ArrowLeft' && hasPrev && !isDossierEditOn) {
        backdrop.remove();
        cleanupDossier(false);
        window.showStudentDossierModal(prevId);
      } else if (e.key === 'ArrowRight' && hasNext && !isDossierEditOn) {
        backdrop.remove();
        cleanupDossier(false);
        window.showStudentDossierModal(nextId);
      }
    };
    window.addEventListener('keydown', onKey);
  };

  // Initialize DataGrid
  const gridContainer = area.querySelector('#student-grid-container') || document.getElementById('student-grid-container');
  if (!gridContainer) return;

  const CAMP_ATTENDANCE_CLASSES_BY_LEVEL = {
    1: [
      { suffix: '1BASIC', fallbackModality: 'BASIC', name: 'Camp 1st Basic English' },
      { suffix: '1VOCAB', fallbackModality: 'VOCAB', name: 'Camp 1st Vocabulary' },
      { suffix: '1STORY', fallbackModality: 'STORY', name: 'Camp 1st Storytelling' },
      { suffix: '1GRAM', fallbackModality: 'GRMMR', name: 'Camp 1st Grammar' },
      { suffix: '1SPEAK', fallbackModality: 'SPEAK', name: 'Camp 1st Speaking' }
    ],
    2: [
      { suffix: '2GFS', fallbackModality: 'GFORS', name: 'Camp 2nd Grammar for Speaking' },
      { suffix: '2VOCAB', fallbackModality: 'VOCAB', name: 'Camp 2nd Vocabulary' },
      { suffix: '2STORY', fallbackModality: 'STORY', name: 'Camp 2nd Storytelling' },
      { suffix: '2GRAM', fallbackModality: 'GRMMR', name: 'Camp 2nd Grammar' },
      { suffix: '2SPEAK', fallbackModality: 'SPEAK', name: 'Camp 2nd Speaking' }
    ],
    3: [
      { suffix: '3PRON', fallbackModality: 'PRONC', name: 'Camp 3rd Pronunciation' },
      { suffix: '3VOCAB', fallbackModality: 'VOCAB', name: 'Camp 3rd Vocabulary' },
      { suffix: '3STORY', fallbackModality: 'STORY', name: 'Camp 3rd Storytelling' },
      { suffix: '3GRAM', fallbackModality: 'GRMMR', name: 'Camp 3rd Grammar' },
      { suffix: '3SPEAK', fallbackModality: 'SPEAK', name: 'Camp 3rd Speaking' }
    ]
  };

  function findCampAttendanceClass(levelNum, spec) {
    const normSuffix = spec.suffix.toUpperCase();
    for (const c of classesMap.values()) {
      const code = (c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
      if (code === `CAMP-${normSuffix}`) return c;
    }
    for (const c of classesMap.values()) {
      const code = (c.code || '').toUpperCase();
      if (code.endsWith(normSuffix) || code.includes(`-${normSuffix}`)) return c;
    }
    const levelOrdinal = levelNum === 1 ? '1st' : (levelNum === 2 ? '2nd' : '3rd');
    for (const c of classesMap.values()) {
      const name = (c.name || '').toLowerCase();
      if (name.includes('camp') && name.includes(levelOrdinal)) {
        if (spec.fallbackModality === 'VOCAB' && name.includes('vocab')) return c;
        if (spec.fallbackModality === 'STORY' && name.includes('story')) return c;
        if (spec.fallbackModality === 'GRMMR' && name.includes('grammar') && !name.includes('speaking')) return c;
        if (spec.fallbackModality === 'BASIC' && name.includes('basic')) return c;
        if (spec.fallbackModality === 'GFORS' && (name.includes('speaking') && name.includes('grammar') || name.includes('gfs'))) return c;
        if (spec.fallbackModality === 'PRONC' && name.includes('pronun')) return c;
        if (spec.fallbackModality === 'SPEAK' && name.includes('speaking') && !name.includes('grammar')) return c;
      }
    }
    if (Array.isArray(allClasses)) {
      for (const c of allClasses) {
        const code = (c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
        if (code === `CAMP-${normSuffix}`) return c;
      }
      for (const c of allClasses) {
        const name = (c.name || '').toLowerCase();
        if (name.includes('camp') && name.includes(levelOrdinal)) {
          if (spec.fallbackModality === 'VOCAB' && name.includes('vocab')) return c;
          if (spec.fallbackModality === 'STORY' && name.includes('story')) return c;
          if (spec.fallbackModality === 'GRMMR' && name.includes('grammar') && !name.includes('speaking')) return c;
          if (spec.fallbackModality === 'BASIC' && name.includes('basic')) return c;
          if (spec.fallbackModality === 'GFORS' && (name.includes('speaking') && name.includes('grammar') || name.includes('gfs'))) return c;
          if (spec.fallbackModality === 'PRONC' && name.includes('pronun')) return c;
          if (spec.fallbackModality === 'SPEAK' && name.includes('speaking') && !name.includes('grammar')) return c;
        }
      }
    }
    return {
      id: `camp_${spec.suffix.toLowerCase()}`,
      name: spec.name,
      code: `CAMP-${spec.suffix}`,
      program_id: currentProgramId
    };
  }

  if (!isAlumniPanel && currentBatchStatus === 'active' && window._studentRosterTab === 'attendance') {
    const attLvl = isCampProgram ? (window._attendancePage || 1) : 0;
    let attendanceClasses = [];
    if (isCampProgram) {
      const targetSpecs = CAMP_ATTENDANCE_CLASSES_BY_LEVEL[attLvl] || CAMP_ATTENDANCE_CLASSES_BY_LEVEL[1];
      attendanceClasses = targetSpecs.map(spec => findCampAttendanceClass(attLvl, spec));
    } else {
      attendanceClasses = (allClasses || []).filter(c =>
        c.is_active !== false && (!currentProgramId || !c.program_id || c.program_id === currentProgramId)
      );
    }

    const viewMode = window._batchAttendanceViewMode === 'daily' ? 'daily' : 'weekly';
    const selectableDailyClasses = attendanceClasses.filter(c => c && c.id && !String(c.id).startsWith('camp_'));
    const dailyOptionsList = selectableDailyClasses.length > 0 ? selectableDailyClasses : attendanceClasses;
    let selectedDailyClass = dailyOptionsList.find(c => c.id === window._batchAttendanceDailyClassId) || dailyOptionsList[0] || null;
    if (selectedDailyClass && window._batchAttendanceDailyClassId !== selectedDailyClass.id) {
      window._batchAttendanceDailyClassId = selectedDailyClass.id;
    }

    const batchMapObj = Object.fromEntries((allBatches || []).map(b => [b.id, b]));
    const levelMapObj = Object.fromEntries(levelsMap.entries());
    const batchLabel = window._filterBatchName || currentProgram?.name || 'Batch';

    const renderAttendanceModeContent = async (modeArg, dailyClsArg) => {
      const mode = modeArg === 'daily' ? 'daily' : 'weekly';
      const dailyCls = dailyOptionsList.find(c => c.id === dailyClsArg) || dailyOptionsList[0] || null;
      if (dailyCls && window._batchAttendanceDailyClassId !== dailyCls.id) {
        window._batchAttendanceDailyClassId = dailyCls.id;
      }

      if (mode === 'daily' && dailyCls) {
        await renderClassMeetingsAttendance(gridContainer, {
          classId: dailyCls.id,
          className: dailyCls.name,
          currentClass: dailyCls,
          batchId: window._filterBatchId || null,
          activeBatchStudents: filteredGridData,
          allBatches,
          allLevels,
          batchMap: batchMapObj,
          levelMap: levelMapObj,
          showPic: false,
          skipInfobar: true
        });
      } else {
        await renderBatchAttendance(gridContainer, {
          batchId: window._filterBatchId,
          batchName: batchLabel,
          programId: currentProgramId,
          levelNumber: attLvl,
          students: filteredGridData,
          batchClasses: attendanceClasses,
          allClasses,
          allBatches,
          allLevels,
          batchMap: batchMapObj,
          levelMap: levelMapObj,
          skipInfobar: true
        });
      }

      if (typeof window.setBottomInfobar === 'function') {
        const viewSwitcherHtml = buildRosterViewSwitcherHtml();
        const activeBatchObj = (allBatches || []).find(b => b.id === window._filterBatchId) || window._filterBatchId;
        const bSched = getBatchScheduleConfig(activeBatchObj, dailyCls || attendanceClasses?.[0]);
        const schedBadgeHtml = `
          <span style="display:inline-flex;align-items:center;gap:6px;padding:0 8px;height:30px;border-radius:10px;background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.1);border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.28);color:var(--quad-c);font-size:12px;font-weight:var(--fw-strong);">
            ${bSched.durationWeeks}W · ${bSched.totalMeetings}M (${bSched.meetingsPerWeek}/wk)${bSched.currentMeeting ? ` · <span style="color:var(--grade-b);">W${bSched.currentWeek} D${bSched.currentMeeting}</span>` : ''}
          </span>
        `;
        const viewToggleHtml = `
          <div class="attendance-mode-switcher desk-level-switcher">
            <button type="button" class="desk-lvl-btn lvl-3 ${mode === 'weekly' ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchBatchAttendanceMode==='function')window._switchBatchAttendanceMode('weekly');" title="Weekly Attendance Recap (Week 1–${bSched.durationWeeks})">Weekly</button>
            <button type="button" class="desk-lvl-btn lvl-3 ${mode === 'daily' ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchBatchAttendanceMode==='function')window._switchBatchAttendanceMode('daily');" title="Daily Meeting Matrix (Edit M1–M${bSched.totalMeetings})">Daily</button>
          </div>
        `;

        const dailyClassSelectHtml = (mode === 'daily' && dailyOptionsList.length > 0) ? `
          <select id="select-batch-att-daily-class" onchange="if(typeof window._switchBatchAttendanceDailyClass==='function')window._switchBatchAttendanceDailyClass(this.value);" style="height:30px;min-height:30px;max-height:30px;background:#0b1324;color:#f8fafc;border:1px solid var(--quad-c);border-radius:10px;padding:0 10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">
            ${dailyOptionsList.map(c => `<option value="${escapeHtml(c.id)}" style="background:var(--hdr-dark);color:#f8fafc;" ${dailyCls && c.id === dailyCls.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        ` : '';

        const leftHtml = `
          <div style="display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);white-space:nowrap;">
            ${viewSwitcherHtml}
            ${viewToggleHtml}
            ${schedBadgeHtml}
            ${dailyClassSelectHtml}
          </div>
        `;

        const rightHtml = mode === 'daily' ? `
          <div style="display:inline-flex;align-items:center;gap:10px;font-size:12px;color:var(--admin-text-muted, #94a3b8);">
            <span style="display:inline-flex;align-items:center;gap:4px;"><span class="att-cell-badge badge-p" style="width:18px;height:20px;font-size:12px;">P</span> Present</span>
            <span style="display:inline-flex;align-items:center;gap:4px;"><span class="att-cell-badge badge-e" style="width:18px;height:20px;font-size:12px;">E</span> Excused</span>
            <span style="display:inline-flex;align-items:center;gap:4px;"><span class="att-cell-badge badge-s" style="width:18px;height:20px;font-size:12px;">S</span> Sick</span>
            <span style="display:inline-flex;align-items:center;gap:4px;"><span class="att-cell-badge badge-a" style="width:18px;height:20px;font-size:12px;">A</span> Absent</span>
          </div>
        ` : `
          <div style="display:inline-flex;align-items:center;gap:10px;font-size:12px;color:var(--admin-text-muted, #94a3b8);">
            <span style="display:inline-flex;align-items:center;gap:4px;"><span style="color:var(--grade-a, #22c55e);font-weight:var(--fw-strong);">●</span> Full</span>
            <span style="display:inline-flex;align-items:center;gap:4px;"><span style="color:var(--grade-c, #facc15);font-weight:var(--fw-strong);">●</span> Partial</span>
            <span style="display:inline-flex;align-items:center;gap:4px;"><span style="color:var(--grade-e, #ef4444);font-weight:var(--fw-strong);">●</span> Missed</span>
          </div>
        `;
        window.setBottomInfobar(leftHtml, rightHtml, '');
      }
    };

    window._rerenderBatchAttendanceFast = renderAttendanceModeContent;
    await renderAttendanceModeContent(viewMode, window._batchAttendanceDailyClassId);
    return;
  }

  // ── Per-Class Column Discovery (Phase 214 & Phase 237) ──────────────────────
  // Collect active class IDs belonging strictly to the active program / filtered student set,
  // then build dynamic columns for each.
  const activeClassIdsInGrid = new Set();
  filteredGridData.forEach(row => {
    if (row.perClassFinal) row.perClassFinal.forEach((_, cId) => {
      const cls = classesMap.get(cId);
      const matchInst = !cls?.institution_id || !row.institution_id || cls.institution_id === row.institution_id;
      if (cls && (!currentProgramId || !cls.program_id || cls.program_id === currentProgramId) && matchInst) {
        activeClassIdsInGrid.add(cId);
      }
    });
  });
  // Also include classes where any student in the batch has progress (enrolled but no attempts yet)
  (allProgress || []).forEach(p => {
    const cls = classesMap.get(p.class_id);
    if (cls && (!currentProgramId || !cls.program_id || cls.program_id === currentProgramId)) {
      const studentRow = filteredGridData.find(r => r.id === p.student_id);
      const matchInst = !cls.institution_id || !studentRow?.institution_id || cls.institution_id === studentRow.institution_id;
      if (studentRow && matchInst) activeClassIdsInGrid.add(p.class_id);
    }
  });

  // Sort classes by name for consistent column order
  const activeClassColumns = [...activeClassIdsInGrid]
    .map(cId => classesMap.get(cId))
    .filter(Boolean)
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  // ── Camp 5-Class Fixed Raport Columns (1st, 2nd, 3rd Step) ───────────────────
  // Sub-headers:
  // Vocab: W1, W2, W3, W4, NA (existing system test attempts strictly preserved)
  // Storytelling: W1, W2, W3, W4, NA (rubric 1-5, NA average percentage)
  // Grammar: U1, U2, NA (points, NA average percentage)
  // 4th Subject: U1, U2, NA (Step 1 Basic, Step 2 GFS, Step 3 Pronunciation)
  // Speaking: U1, U2, PR/U3, NA (Step 1 has PR, Steps 2 & 3 have U3)
  // Step Summary: AVG, PRD
  function getCampRaportColDefs(stepNum = 1) {
    const sNum = parseInt(stepNum, 10) || 1;
    const fourthCode = sNum === 1 ? 'BASIC' : (sNum === 2 ? 'GFS' : 'PRONUNCIATION');
    const gramPtMax = sNum === 2 ? 30 : (sNum === 3 ? 15 : 25);
    const gramPtMin = sNum === 2 ? 10 : null;
    const gramU1Max = sNum === 2 ? 30 : 15;
    const gramU2Max = sNum === 1 ? 20 : (sNum === 2 ? 30 : 15);
    const gramU1Min = sNum === 2 ? 17 : 8;
    const gramU2Min = sNum === 1 ? 12 : (sNum === 2 ? 17 : 8);
    const fourthTarget = sNum === 1 ? 100 : (sNum === 2 ? 20 : 25);
    const fourthMin = sNum === 1 ? 60 : (sNum === 2 ? 12 : 10);
    const vocabPtMax = sNum === 1 ? 30 : 50;
    const vocabMinMap = sNum === 1
      ? { W1: 60, W2: 120, W3: 180, W4: 240 }
      : (sNum === 2 ? { W1: 75, W2: 155, W3: 235, W4: 315 } : { W1: 120, W2: 240, W3: 360, W4: 480 });
    const vocabMaxMap = sNum === 1
      ? { W1: 90, W2: 210, W3: 300, W4: 450 }
      : (sNum === 2 ? { W1: 120, W2: 280, W3: 440, W4: 600 } : { W1: 200, W2: 400, W3: 600, W4: 800 });
    const spkExamMin = sNum === 1 ? 10 : (sNum === 2 ? 12 : 15);
    const spkKeys = sNum === 1 ? ['U1', 'U2', 'PRACTICE'] : (sNum === 2 ? ['U1', 'U2'] : ['U1', 'U2', 'U3']);
    const fmtPassLabel = (minVal, maxVal) => {
      const minStr = minVal != null ? String(minVal) : '—';
      const maxStr = maxVal != null ? String(maxVal) : '—';
      return `<div class="datagrid-sub-sub-split" style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;height:100%;width:100%;font-variant-numeric:tabular-nums;"><span style="display:flex;align-items:center;justify-content:center;${minVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}border-right:1px solid rgba(255,255,255,0.18);padding:0 2px;">${minStr}</span><span style="display:flex;align-items:center;justify-content:center;${maxVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}padding:0 2px;">${maxStr}</span></div>`;
    };
    const getPassAwareScoreColor = (rawScore, minVal, maxVal) => getDynamicScoreColor(rawScore, minVal, maxVal);

    const cols = [];

    // 1. Vocabulary (Step 1 & 2: PT + EX-1..4; Step 3: EX-1..4 only)
    if (sNum !== 3) {
      cols.push({
        key: `_camp_vcb_${sNum}_pt`,
        label: 'PT',
        shortLabel: 'PT',
        microLabel: 'PT',
        subSubLabel: fmtPassLabel(null, vocabPtMax),
        headerTitle: `Vocabulary Placement Test (Max ${vocabPtMax} wds)`,
        sortable: true,
        align: 'center',
        width: '44px',
        minWidth: '42px',
        render: (row) => {
          const itm = row.academicMap?.get(`${sNum}:VOCABULARY:PT`);
          const raw = itm?.raw_score != null ? itm.raw_score : '';
          const displayVal = raw !== '' ? raw : '—';
          const color = getPassAwareScoreColor(raw, null, vocabPtMax);
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Vocabulary PT: ${displayVal} / ${vocabPtMax} wds">${displayVal}</span>
            </div>
            <input type="number"
              class="student-inline-input student-inline-academic-input text-center"
              data-student-id="${row.id}"
              data-batch-id="${row.batch_id || ''}"
              data-step="${sNum}"
              data-subject="VOCABULARY"
              data-type="DIAGNOSTIC"
              data-key="PT"
              data-target="${vocabPtMax}"
              min="0"
              max="100"
              step="1"
              value="${raw}"
              placeholder="—"
              onclick="event.stopPropagation();">
          `;
        }
      });
    }

    const vocabClassCode = `CAMP-${sNum}VOCAB`;
    let vocabClass = null;
    for (const c of classesMap.values()) {
      if ((c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-') === vocabClassCode) {
        vocabClass = c;
        break;
      }
    }
    const isVocabManual = (() => {
      try {
        const saved = JSON.parse(localStorage.getItem('topscore_class_mode_map') || '{}');
        if (saved[vocabClassCode]) return !/^system|cbt$/i.test(saved[vocabClassCode]);
      } catch (_) {}
      return sNum !== 3; // Step 1 & 2 default Manual; Step 3 default CBT/System
    })();
    const themeMap = { W1: 'A', W2: 'B', W3: 'C', W4: 'D' };
    ['EX-1', 'EX-2', 'EX-3', 'EX-4'].forEach((exLabel, idx) => {
      const wKey = `W${idx + 1}`;
      const exKey = `EX${idx + 1}`;
      const tc = themeMap[wKey];
      cols.push({
        key: `_camp_vcb_${sNum}_${wKey.toLowerCase()}`,
        label: exLabel,
        shortLabel: exLabel,
        microLabel: exLabel,
        subSubLabel: fmtPassLabel(vocabMinMap[wKey], vocabMaxMap[wKey]),
        headerTitle: `Vocabulary ${exLabel} (Theme ${tc} · Min ${vocabMinMap[wKey]} / Max ${vocabMaxMap[wKey]} · ${Math.round((vocabMinMap[wKey] / vocabMaxMap[wKey]) * 100)}%)`,
        ...(idx === 3 ? { className: 'super-hdr-divider' } : {}),
        sortable: true,
        align: 'center',
        width: idx === 0 && sNum !== 3 ? '50px' : '58px',
        minWidth: idx === 0 && sNum !== 3 ? '48px' : '56px',
        render: (row) => {
          const itm = row.academicMap?.get(`${sNum}:VOCABULARY:${exKey}`) || row.academicMap?.get(`${sNum}:VOCABULARY:${wKey}`);
          let pct = null;
          let exactPts = null;
          if (vocabClass && row.perClassFinal?.has(vocabClass.id)) {
            const cs = row.perClassFinal.get(vocabClass.id);
            if (cs?.themeScores && cs.themeScores[tc] != null) pct = cs.themeScores[tc];
            if (cs?.themes && cs.themes[tc] != null) exactPts = Math.round(Number(cs.themes[tc]));
          }
          const isCbtPointMode = !isVocabManual || sNum === 3;
          if (!isCbtPointMode && pct == null && itm?.percentage != null) pct = itm.percentage;

          let pts = isCbtPointMode
            ? (exactPts != null ? exactPts : (pct != null && vocabMaxMap[wKey] ? Math.round((Number(pct) / 100) * vocabMaxMap[wKey]) : null))
            : (itm?.raw_score != null ? Math.round(Number(itm.raw_score)) : null);
          if (!isCbtPointMode && pts == null && pct != null && vocabMaxMap[wKey]) {
            pts = Math.round((Number(pct) / 100) * vocabMaxMap[wKey]);
          }
          if (pct == null && pts != null && vocabMaxMap[wKey]) {
            pct = (pts / vocabMaxMap[wKey]) * 100;
          }

          const displayVal = pts != null ? pts : '—';
          const color = getPassAwareScoreColor(pts, vocabMinMap[wKey], vocabMaxMap[wKey]);
          const cellTitle = `Vocabulary ${exLabel}${isCbtPointMode ? ' (CBT)' : ''}: ${displayVal} / ${vocabMaxMap[wKey]} pts (${pct != null ? Math.round(pct) + '%' : '—'})`;
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="${cellTitle}">${displayVal}</span>
            </div>
            ${isVocabManual ? `
              <input type="number"
                class="student-inline-input student-inline-academic-input text-center"
                data-student-id="${row.id}"
                data-batch-id="${row.batch_id || ''}"
                data-step="${sNum}"
                data-subject="VOCABULARY"
                data-type="WEEKLY_DEPOSIT"
                data-key="${wKey}"
                data-target="${vocabMaxMap[wKey]}"
                min="0"
                max="${vocabMaxMap[wKey]}"
                step="1"
                value="${pts != null ? pts : ''}"
                placeholder="—"
                onclick="event.stopPropagation();">
            ` : `
              <div class="student-inline-input text-center text-muted" style="display:none;font-size: 12px;line-height:30px;">${displayVal}</div>
            `}
          `;
        }
      });
    });

    // 3. Storytelling (4 cols: EX-1..EX-4) - Unified Curriculum Rubric 1-5 (Min 3 / Max 5) across all Steps
    const storyClassCode = `CAMP-${sNum}STORY`;
    let storyClass = null;
    for (const c of classesMap.values()) {
      if ((c.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-') === storyClassCode) {
        storyClass = c;
        break;
      }
    }
    const isStorySystem = sNum === 2;
    const storyMaxPts = 5;
    const storyMinPts = 3;
    const storyScaleMap = { '★': 5, A: 5, B: 4, C: 3, D: 2, E: 1 };
    ['EX-1', 'EX-2', 'EX-3', 'EX-4'].forEach((exLabel, idx) => {
      const wKey = `W${idx + 1}`;
      const exKey = `EX${idx + 1}`;
      const tc = themeMap[wKey];
      cols.push({
        key: `_camp_stt_${sNum}_${wKey.toLowerCase()}`,
        label: exLabel,
        shortLabel: exLabel,
        microLabel: exLabel,
        subSubLabel: fmtPassLabel(storyMinPts, storyMaxPts),
        headerTitle: `Storytelling ${exLabel} (${isStorySystem ? 'System · ' : ''}Min ${storyMinPts} / Max ${storyMaxPts} · 40% Pass)`,
        ...(idx === 3 ? { className: 'super-hdr-divider' } : {}),
        sortable: true,
        align: 'center',
        width: '68px',
        minWidth: '64px',
        minWidth: '52px',
        render: (row) => {
          const itm = row.academicMap?.get(`${sNum}:STORYTELLING:${exKey}`) || row.academicMap?.get(`${sNum}:STORYTELLING:${wKey}`);
          let pct = null;
          if (storyClass && row.perClassFinal?.has(storyClass.id)) {
            const cs = row.perClassFinal.get(storyClass.id);
            if (cs?.themeScores && cs.themeScores[tc] != null) pct = cs.themeScores[tc];
          }
          if (!isStorySystem && pct == null && itm?.percentage != null) pct = itm.percentage;

          let raw = '';
          if (isStorySystem) {
            if (pct != null) {
              const clampedPct = Math.max(0, Math.min(100, Number(pct)));
              const grd = calculateGrade(clampedPct, { passThreshold: 40 });
              raw = storyScaleMap[grd === '★' ? '★' : grd] ?? 1;
              pct = clampedPct;
            }
          } else if (itm?.raw_score != null) {
            raw = itm.raw_score;
          }
          if (pct == null && raw !== '') pct = (Number(raw) / storyMaxPts) * 100;
          const displayVal = raw !== '' ? raw : '—';
          const color = getPassAwareScoreColor(raw, storyMinPts, storyMaxPts);
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Storytelling ${exLabel}${isStorySystem ? ' (System)' : ''}: ${displayVal} / ${storyMaxPts} (${pct != null ? Math.round(pct) + '%' : '—'})">${displayVal}</span>
            </div>
            ${!isStorySystem ? `
              <input type="number"
                class="student-inline-input student-inline-academic-input text-center"
                data-student-id="${row.id}"
                data-batch-id="${row.batch_id || ''}"
                data-step="${sNum}"
                data-subject="STORYTELLING"
                data-type="WEEKLY_DEPOSIT"
                data-key="${wKey}"
                data-target="5"
                min="0"
                max="5"
                step="0.5"
                value="${raw}"
                placeholder="—"
                onclick="event.stopPropagation();">
            ` : `
              <div class="student-inline-input text-center text-muted" style="display:none;font-size: 12px;line-height:30px;">${displayVal}</div>
            `}
          `;
        }
      });
    });

    // 4. Grammar (Step 1 & 2: PT, EX-1, EX-2; Step 3: EX-1, EX-2 only)
    if (sNum !== 3) {
      cols.push({
        key: `_camp_grm_${sNum}_pt`,
        label: 'PT',
        shortLabel: 'PT',
        microLabel: 'PT',
        subSubLabel: fmtPassLabel(gramPtMin, gramPtMax),
        headerTitle: `Grammar Placement Test (${gramPtMin != null ? `Min ${gramPtMin} / ` : ''}Max ${gramPtMax} pts)`,
        sortable: true,
        align: 'center',
        width: '44px',
        minWidth: '42px',
        render: (row) => {
          const itm = row.academicMap?.get(`${sNum}:GRAMMAR:PT`);
          const raw = itm?.raw_score != null ? itm.raw_score : '';
          const pct = itm?.percentage != null ? itm.percentage : (raw !== '' ? (raw / gramPtMax) * 100 : null);
          const displayVal = raw !== '' ? raw : '—';
          const color = getPassAwareScoreColor(raw, gramPtMin, gramPtMax);
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Grammar PT: ${displayVal} / ${gramPtMax} pts">${displayVal}</span>
            </div>
            <input type="number"
              class="student-inline-input student-inline-academic-input text-center"
              data-student-id="${row.id}"
              data-batch-id="${row.batch_id || ''}"
              data-step="${sNum}"
              data-subject="GRAMMAR"
              data-type="DIAGNOSTIC"
              data-key="PT"
              data-target="${gramPtMax}"
              min="0"
              max="${gramPtMax}"
              step="1"
              value="${raw}"
              placeholder="—"
              onclick="event.stopPropagation();">
          `;
        }
      });
    }

    ['EX-1', 'EX-2'].forEach((exLabel, idx) => {
      const uKey = `U${idx + 1}`;
      const exKey = `EX${idx + 1}`;
      const gMax = idx === 0 ? gramU1Max : gramU2Max;
      const gMin = idx === 0 ? gramU1Min : gramU2Min;
      cols.push({
        key: `_camp_grm_${sNum}_${uKey.toLowerCase()}`,
        label: exLabel,
        shortLabel: exLabel,
        microLabel: exLabel,
        subSubLabel: fmtPassLabel(gMin, gMax),
        headerTitle: `Grammar ${exLabel} (Min ${gMin} / Max ${gMax} · ${Math.round((gMin / gMax) * 100)}%)`,
        ...(idx === 1 ? { className: 'super-hdr-divider' } : {}),
        sortable: true,
        align: 'center',
        width: '68px',
        minWidth: '64px',
        minWidth: '52px',
        render: (row) => {
          const itm = row.academicMap?.get(`${sNum}:GRAMMAR:${exKey}`) || row.academicMap?.get(`${sNum}:GRAMMAR:${uKey}`);
          const raw = itm?.raw_score != null ? itm.raw_score : '';
          const pct = itm?.percentage != null ? itm.percentage : (raw !== '' ? (raw / gMax) * 100 : null);
          const displayVal = raw !== '' ? raw : '—';
          const color = getPassAwareScoreColor(raw, gMin, gMax);
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Grammar ${exLabel}: ${displayVal} / ${gMax} (Min ${gMin})">${displayVal}</span>
            </div>
            <input type="number"
              class="student-inline-input student-inline-academic-input text-center"
              data-student-id="${row.id}"
              data-batch-id="${row.batch_id || ''}"
              data-step="${sNum}"
              data-subject="GRAMMAR"
              data-type="PERIODIC_EXAM"
              data-key="${uKey}"
              data-target="${gMax}"
              min="0"
              max="${gMax}"
              step="1"
              value="${raw}"
              placeholder="—"
              onclick="event.stopPropagation();">
          `;
        }
      });
    });

    // 5. Speaking (Step 1: 4 cols [PT, EX-1, EX-2, PR], Step 2: 3 cols [PT, EX-1, EX-2], Step 3: 3 cols [EX-1, EX-2, EX-3])
    if (sNum !== 3) {
      cols.push({
        key: `_camp_spk_${sNum}_pt`,
        label: 'PT',
        shortLabel: 'PT',
        microLabel: 'PT',
        subSubLabel: fmtPassLabel(5, 25),
        headerTitle: 'Speaking Placement Test (Min 5 / Max 25 pts · 20%)',
        sortable: true,
        align: 'center',
        width: '44px',
        minWidth: '42px',
        render: (row) => {
          const directItm = row.academicMap?.get(`${sNum}:SPEAKING:PT`);
          const itm = directItm;
          const raw = itm?.raw_score != null ? itm.raw_score : '';
          const pct = itm?.percentage != null ? itm.percentage : (raw !== '' ? (raw / 25) * 100 : null);
          const displayVal = raw !== '' ? raw : '—';
          const color = getPassAwareScoreColor(raw, 5, 25);
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Speaking PT: ${displayVal} / 25 pts">${displayVal}</span>
            </div>
            <input type="number"
              class="student-inline-input student-inline-academic-input text-center"
              data-student-id="${row.id}"
              data-batch-id="${row.batch_id || ''}"
              data-step="${sNum}"
              data-subject="SPEAKING"
              data-type="DIAGNOSTIC"
              data-key="PT"
              data-target="25"
              min="0"
              max="25"
              step="1"
              value="${raw}"
              placeholder="—"
              onclick="event.stopPropagation();">
          `;
        }
      });
    }

    spkKeys.forEach((key, idx) => {
      const exLabel = `EXP-${idx + 1}`;
      const exLookupKey = key === 'U1' ? 'EX1' : key === 'U2' ? 'EX2' : key === 'U3' ? 'EX3' : key;
      const spkMin = key === 'PRACTICE' ? 5 : spkExamMin;
      cols.push({
        key: `_camp_spk_${sNum}_${key.toLowerCase()}`,
        label: exLabel,
        shortLabel: exLabel,
        microLabel: exLabel,
        subSubLabel: fmtPassLabel(spkMin, 25),
        headerTitle: `Speaking ${exLabel} (${key}) (Min ${spkMin} / Max 25 · ${Math.round((spkMin / 25) * 100)}%)`,
        ...(idx === spkKeys.length - 1 ? { className: 'super-hdr-divider' } : {}),
        sortable: true,
        align: 'center',
        width: '68px',
        minWidth: '64px',
        minWidth: '52px',
        render: (row) => {
          const itm = row.academicMap?.get(`${sNum}:SPEAKING:${exLookupKey}`) || row.academicMap?.get(`${sNum}:SPEAKING:${key}`);
          const raw = itm?.raw_score != null ? itm.raw_score : '';
          const pct = itm?.percentage != null ? itm.percentage : (raw !== '' ? (raw / 25) * 100 : null);
          const displayVal = raw !== '' ? raw : '—';
          const color = getPassAwareScoreColor(raw, spkMin, 25);
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Speaking ${exLabel}: ${displayVal} / 25 (${pct != null ? Math.round(pct) + '%' : '—'})">${displayVal}</span>
            </div>
            <input type="number"
              class="student-inline-input student-inline-academic-input text-center"
              data-student-id="${row.id}"
              data-batch-id="${row.batch_id || ''}"
              data-step="${sNum}"
              data-subject="SPEAKING"
              data-type="${key === 'PRACTICE' ? 'PRACTICE' : 'PERIODIC_EXAM'}"
              data-key="${key}"
              data-target="25"
              min="0"
              max="25"
              step="1"
              value="${raw}"
              placeholder="—"
              onclick="event.stopPropagation();">
          `;
        }
      });
    });

    // 5. 5th Class (Basic English [Step 1] / GFS [Step 2] / Pronunciation [Step 3]) - Di Kanan Kolom Speaking
    ['EX-1', 'EX-2'].forEach((exLabel, idx) => {
      const uKey = `U${idx + 1}`;
      const exKey = `EX${idx + 1}`;
      cols.push({
        key: `_camp_fourth_${sNum}_${uKey.toLowerCase()}`,
        label: exLabel,
        shortLabel: exLabel,
        microLabel: exLabel,
        subSubLabel: fmtPassLabel(fourthMin, fourthTarget),
        headerTitle: `${fourthCode} ${exLabel} (Min ${fourthMin} / Max ${fourthTarget} · ${Math.round((fourthMin / fourthTarget) * 100)}%)`,
        ...(idx === 1 ? { className: 'super-hdr-divider' } : {}),
        sortable: true,
        align: 'center',
        width: fourthCode === 'PRONUNCIATION' ? '64px' : (fourthTarget >= 100 ? '56px' : '54px'),
        minWidth: fourthCode === 'PRONUNCIATION' ? '62px' : (fourthTarget >= 100 ? '54px' : '52px'),
        render: (row) => {
          const itm = row.academicMap?.get(`${sNum}:${fourthCode}:${exKey}`) || row.academicMap?.get(`${sNum}:${fourthCode}:${uKey}`);
          const raw = itm?.raw_score != null ? itm.raw_score : '';
          const pct = itm?.percentage != null ? itm.percentage : (raw !== '' ? (raw / fourthTarget) * 100 : null);
          const displayVal = raw !== '' ? raw : '—';
          const color = getPassAwareScoreColor(raw, fourthMin, fourthTarget);
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="${fourthCode} ${exLabel}: ${displayVal} / ${fourthTarget} (${pct != null ? Math.round(pct) + '%' : '—'})">${displayVal}</span>
            </div>
            <input type="number"
              class="student-inline-input student-inline-academic-input text-center"
              data-student-id="${row.id}"
              data-batch-id="${row.batch_id || ''}"
              data-step="${sNum}"
              data-subject="${fourthCode}"
              data-type="PERIODIC_EXAM"
              data-key="${uKey}"
              data-target="${fourthTarget}"
              min="0"
              max="${fourthTarget}"
              step="1"
              value="${raw}"
              placeholder="—"
              onclick="event.stopPropagation();">
          `;
        }
      });
    });

    return cols;
  }

  // ── Final Exam Roster Columns (Examiner & Speaking Tutor Scoring Only) ───────
  function getFinalExamColDefs() {
    const cols = [];
    const fmtFeMinMax = (minVal, maxVal) => {
      const minStr = minVal != null ? String(minVal) : '—';
      const maxStr = maxVal != null ? String(maxVal) : '—';
      return `<div class="datagrid-sub-sub-split" style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;height:100%;width:100%;font-variant-numeric:tabular-nums;"><span style="display:flex;align-items:center;justify-content:center;${minVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}border-right:1px solid rgba(255,255,255,0.18);padding:0 2px;">${minStr}</span><span style="display:flex;align-items:center;justify-content:center;${maxVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}padding:0 2px;">${maxStr}</span></div>`;
    };

    // Helper for Examiner / Tutor numeric sub-column (Dynamic 3-tier label: Full -> 5-letter -> 3-letter)
    const makeScoreCol = (key, label, title, field, maxVal = 25, isDivider = false, minVal = 15, width = '76px', shortLabel = null, microLabel = null) => ({
      key,
      label,
      shortLabel: shortLabel || label,
      microLabel: microLabel || shortLabel || label,
      subSubLabel: fmtFeMinMax(minVal, maxVal),
      headerTitle: title,
      className: isDivider ? 'super-hdr-divider' : '',
      sortable: true,
      align: 'center',
      width,
      minWidth: '48px',
      render: (row) => {
        const fe = row.finalExam;
        const val = fe?.[field] != null ? fe[field] : '';
        const numVal = val !== '' ? Number(val) : null;
        const displayVal = numVal != null ? numVal : '—';
        const color = numVal != null ? 'var(--clr-text-1)' : 'var(--clr-text-3)';
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="${title}: ${displayVal}">${displayVal}</span>
          </div>
          <input type="number"
            class="student-inline-input student-inline-final-input text-center"
            data-student-id="${row.id}"
            data-field="${field}"
            min="0"
            max="${maxVal}"
            step="1"
            value="${val}"
            placeholder="—"
            onclick="event.stopPropagation();">
        `;
      }
    });

    // Helper for read-only total / computed sub-column (Dynamic 3-tier label: Full -> 5-letter -> 3-letter)
    const makeReadOnlyCol = (key, label, title, getter, isDivider = false, width = '58px', subSubLabel = null, shortLabel = null, microLabel = null) => ({
      key,
      label,
      shortLabel: shortLabel || label,
      microLabel: microLabel || shortLabel || label,
      ...(subSubLabel ? { subSubLabel } : {}),
      headerTitle: title,
      className: isDivider ? 'super-hdr-divider' : '',
      sortable: true,
      align: 'center',
      width,
      minWidth: '52px',
      render: (row) => {
        const { val, color, fullText } = getter(row);
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:${color || 'var(--clr-text-1)'} !important;font-variant-numeric:tabular-nums;" title="${fullText || title}">${val}</span>
          </div>
          <div class="student-inline-input text-center text-muted" style="display:none;font-size: 12px;line-height:30px;">${val}</div>
        `;
      }
    });

    // 1. Main Examiner (5 cols: IELTS 4-Pillar Speaking Rubric per DECISION-101; compact widths with 2-line 50px wrapping headers)
    cols.push(makeScoreCol('_fe_ex_fl', 'FLUENCY & COHERENCE', 'Main Examiner: Fluency & Coherence (F&C) — 25% (0-25)', 'examiner_fluency', 25, false, 15, '104px', 'FL&CO', 'F&C'));
    cols.push(makeScoreCol('_fe_ex_gr', 'GRAMMATICAL ACCURACY', 'Main Examiner: Grammatical Range & Accuracy (GRM) — 25% (0-25)', 'examiner_grammar', 25, false, 15, '114px', 'GRAMM', 'GRM'));
    cols.push(makeScoreCol('_fe_ex_id', 'LEXICAL RESOURCE', 'Main Examiner: Lexical Resource / Vocabulary (VCB) — 25% (0-25)', 'examiner_idea', 25, false, 15, '96px', 'VOCAB', 'VCB'));
    cols.push(makeScoreCol('_fe_ex_pr', 'PRONUNCIATION', 'Main Examiner: Pronunciation (PRN) — 25% (0-25)', 'examiner_pronunciation', 25, false, 15, '118px', 'PRONN', 'PRN'));
    cols.push(makeReadOnlyCol('_fe_ex_tot', 'TOTAL', 'Main Examiner Total (0-100)', (r) => {
      const fe = r.finalExam;
      const hasEx = fe && [fe.examiner_fluency, fe.examiner_pronunciation, fe.examiner_idea, fe.examiner_grammar].some(v => v != null && v !== '');
      const tot = hasEx ? fe.examiner_total : null;
      const display = tot != null ? Math.round(tot) : '—';
      const c = tot != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(tot) : 'var(--clr-text-3)';
      return { val: display, color: c, fullText: `Examiner Total: ${display}` };
    }, true, '64px', fmtFeMinMax(60, 100), 'TOTAL', 'TOT'));

    // 2. Speaking Tutor (5 cols: IELTS 4-Pillar Speaking Rubric per DECISION-101; compact widths with 2-line 50px wrapping headers)
    cols.push(makeScoreCol('_fe_tu_fl', 'FLUENCY & COHERENCE', 'Speaking Tutor: Fluency & Coherence (F&C) — 25% (0-25)', 'tutor_fluency', 25, false, 15, '104px', 'FL&CO', 'F&C'));
    cols.push(makeScoreCol('_fe_tu_gr', 'GRAMMATICAL ACCURACY', 'Speaking Tutor: Grammatical Range & Accuracy (GRM) — 25% (0-25)', 'tutor_grammar', 25, false, 15, '114px', 'GRAMM', 'GRM'));
    cols.push(makeScoreCol('_fe_tu_cp', 'LEXICAL RESOURCE', 'Speaking Tutor: Lexical Resource / Vocabulary (VCB) — 25% (0-25)', 'tutor_comprehension', 25, false, 15, '96px', 'VOCAB', 'VCB'));
    cols.push(makeScoreCol('_fe_tu_pr', 'PRONUNCIATION', 'Speaking Tutor: Pronunciation (PRN) — 25% (0-25)', 'tutor_pronunciation', 25, false, 15, '118px', 'PRONN', 'PRN'));
    cols.push(makeReadOnlyCol('_fe_tu_tot', 'TOTAL', 'Speaking Tutor Total (0-100)', (r) => {
      const fe = r.finalExam;
      const hasTu = fe && [fe.tutor_fluency, fe.tutor_pronunciation, fe.tutor_grammar, fe.tutor_comprehension].some(v => v != null && v !== '');
      const tot = hasTu ? fe.tutor_total : null;
      const display = tot != null ? Math.round(tot) : '—';
      const c = tot != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(tot) : 'var(--clr-text-3)';
      return { val: display, color: c, fullText: `Tutor Total: ${display}` };
    }, true, '64px', fmtFeMinMax(60, 100), 'TOTAL', 'TOT'));

    // 3. Final Practice (2 cols: PRACTICE, PREDICATE)
    cols.push(makeReadOnlyCol('_fe_prc', 'PRACTICE', 'Final Practice Composite Score (Average of Main Examiner & Speaking Tutor)', (r) => {
      const fe = r.finalExam;
      const hasEx = fe && [fe.examiner_fluency, fe.examiner_pronunciation, fe.examiner_idea, fe.examiner_grammar].some(v => v != null && v !== '');
      const hasTu = fe && [fe.tutor_fluency, fe.tutor_pronunciation, fe.tutor_grammar, fe.tutor_comprehension].some(v => v != null && v !== '');
      const p = (hasEx && hasTu) ? (r.certSummary?.practicePct ?? fe?.practice_score) : null;
      const display = p != null ? Math.round(Number(p) * 10) / 10 : '—';
      const c = p != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(p) : 'var(--clr-text-3)';
      return { val: display, color: c, fullText: `Practice Score: ${display}` };
    }, false, '90px', fmtFeMinMax(60, 100), 'PRACTICE', 'PRC'));
    cols.push(makeReadOnlyCol('_fe_prc_prd', 'PREDICATE', 'Final Practice Predicate', (r) => {
      const fe = r.finalExam;
      const hasEx = fe && [fe.examiner_fluency, fe.examiner_pronunciation, fe.examiner_idea, fe.examiner_grammar].some(v => v != null && v !== '');
      const hasTu = fe && [fe.tutor_fluency, fe.tutor_pronunciation, fe.tutor_grammar, fe.tutor_comprehension].some(v => v != null && v !== '');
      const prd = (hasEx && hasTu) ? (r.certSummary?.practicePred || fe?.practice_predicate || '—') : '—';
      const c = prd !== '—' ? getCertificatePredicateColor(prd) : '#94a3b8';
      return { val: prd, color: c, fullText: `Practice Predicate: ${prd}` };
    }, true, '98px', null, 'PREDICATE', 'PRD'));

    return cols;
  }

  // ── Certificate & 5-Component Predicates Roster Columns ──────────────────────
  function getCertificateColDefs() {
    const cols = [];
    const fmtCertMinMax = (minVal, maxVal) => {
      const minStr = minVal != null ? String(minVal) : '—';
      const maxStr = maxVal != null ? String(maxVal) : '—';
      return `<div class="datagrid-sub-sub-split" style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;height:100%;width:100%;font-variant-numeric:tabular-nums;"><span style="display:flex;align-items:center;justify-content:center;${minVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}border-right:1px solid rgba(255,255,255,0.18);padding:0 2px;">${minStr}</span><span style="display:flex;align-items:center;justify-content:center;${maxVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}padding:0 2px;">${maxStr}</span></div>`;
    };

    const certComponents = [
      { key: 'practice', label: 'SCORE', scoreField: 'practice_score', sumScore: 'practicePct', sumPred: 'practicePred', min: 61, max: 100, title: 'Final Practice (Average Main Examiner & Speaking Tutor)', editable: false },
      { key: 'speaking', label: 'PTS', scoreField: 'speaking_score', sumScore: 'speakingPts', sumPred: 'speakingPred', min: 11, max: 25, title: 'Speaking Cross-Step Average (0-25 Point Scale)', editable: true },
      { key: 'vocab', label: 'SCORE', scoreField: 'vocab_score', sumScore: 'vocabPct', sumPred: 'vocabPred', min: 61, max: 100, title: 'Vocabulary Cross-Step Average (0-100%)', editable: true },
      { key: 'pronunc', label: 'SCORE', scoreField: 'pronunciation_score', sumScore: 'pronuncPct', sumPred: 'pronuncPred', min: 61, max: 100, title: 'Pronunciation 3rd Step Average (<=95 VERY GOOD, 96-100 EXCELLENT)', editable: true },
      { key: 'grammar', label: 'SCORE', scoreField: 'grammar_score', sumScore: 'grammarPct', sumPred: 'grammarPred', min: 61, max: 100, title: 'Grammar Cross-Step Average (0-100%)', editable: true }
    ];

    certComponents.forEach(comp => {
      cols.push({
        key: `_cert_${comp.key}_val`,
        label: comp.label,
        shortLabel: comp.label,
        microLabel: comp.label,
        subSubLabel: fmtCertMinMax(comp.min, comp.max),
        headerTitle: comp.title,
        sortable: true,
        align: 'center',
        width: '64px',
        minWidth: '58px',
        render: (row) => {
          const val = row.certSummary?.[comp.sumScore];
          const display = val != null ? (Math.round(Number(val) * 10) / 10) : '—';
          const prd = row.certSummary?.[comp.sumPred] || '—';
          const c = prd !== '—' ? getCertificatePredicateColor(prd) : 'var(--clr-text-3)';
          if (!comp.editable) {
            return `
              <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
                <span style="font-size:12px;font-weight:var(--fw-strong);color:${c} !important;font-variant-numeric:tabular-nums;" title="${comp.title}: ${display}">${display}</span>
              </div>
              <div class="student-inline-input text-center text-muted" style="display:none;font-size:12px;line-height:30px;">${display}</div>
            `;
          }
          const rawOverride = row.finalExam?.[comp.scoreField];
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${c} !important;font-variant-numeric:tabular-nums;" title="${comp.title}: ${display}">${display}</span>
            </div>
            <input type="number"
              class="student-inline-input student-inline-final-input text-center"
              data-student-id="${row.id}"
              data-field="${comp.scoreField}"
              min="0"
              max="${comp.max}"
              step="0.1"
              value="${rawOverride != null ? rawOverride : (val != null ? val : '')}"
              placeholder="—"
              onclick="event.stopPropagation();">
          `;
        }
      });

      cols.push({
        key: `_cert_${comp.key}_prd`,
        label: 'PREDICATE',
        shortLabel: 'PRD',
        microLabel: 'PRD',
        headerTitle: `${comp.key.toUpperCase()} Certificate Predicate`,
        className: 'super-hdr-divider',
        sortable: true,
        align: 'center',
        width: '92px',
        minWidth: '86px',
        render: (row) => {
          const prd = row.certSummary?.[comp.sumPred] || '—';
          const c = prd !== '—' ? getCertificatePredicateColor(prd) : '#94a3b8';
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:${c};text-transform:uppercase;letter-spacing:0.03em;white-space:nowrap;" title="${comp.key.toUpperCase()} Predicate: ${prd}">${prd}</span>
            </div>
            <div class="student-inline-input text-center" style="display:none;font-size:12px;line-height:30px;color:${c};">${prd}</div>
          `;
        }
      });
    });

    // Certificate & Diploma (6 cols: FIN, PRD, CERT NO, MO, YR, STAT)
    cols.push({
      key: '_fe_cert_final',
      label: 'FIN',
      shortLabel: 'FIN',
      microLabel: 'FIN',
      subSubLabel: fmtCertMinMax(60, 100),
      headerTitle: 'Final Certificate Composite Score (0-100)',
      sortable: true,
      align: 'center',
      width: '64px',
      minWidth: '58px',
      render: (row) => {
        const val = row.certSummary?.finalScore ?? row.finalExam?.final_score;
        const display = val != null ? (Math.round(Number(val) * 10) / 10) : '—';
        const prd = row.certSummary?.finalPred || '—';
        const c = prd !== '—' ? getCertificatePredicateColor(prd) : 'var(--clr-text-3)';
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:${c} !important;font-variant-numeric:tabular-nums;" title="Final Score: ${display}">${display}</span>
          </div>
          <input type="number"
            class="student-inline-input student-inline-final-input text-center"
            data-student-id="${row.id}"
            data-field="final_score"
            min="0"
            max="100"
            step="0.1"
            value="${row.finalExam?.final_score != null ? row.finalExam.final_score : (val != null ? val : '')}"
            placeholder="—"
            onclick="event.stopPropagation();">
        `;
      }
    });

    cols.push({
      key: '_fe_cert_prd',
      label: 'PRD',
      shortLabel: 'PRD',
      microLabel: 'PRD',
      headerTitle: 'Certificate Predicate',
      sortable: true,
      align: 'center',
      width: '96px',
      minWidth: '90px',
      render: (row) => {
        const prd = row.certSummary?.finalPred || row.finalExam?.certificate_predicate || '—';
        const c = prd !== '—' ? getCertificatePredicateColor(prd) : '#94a3b8';
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-size: 12px;font-weight:var(--fw-strong);color:${c};text-transform:uppercase;letter-spacing:0.03em;" title="Certificate Predicate: ${prd}">${prd}</span>
          </div>
          <input type="text"
            class="student-inline-input student-inline-final-input text-center"
            data-student-id="${row.id}"
            data-field="certificate_predicate"
            value="${escapeHtml(prd === '—' ? '' : prd)}"
            placeholder="—"
            onclick="event.stopPropagation();">
        `;
      }
    });

    cols.push({
      key: '_fe_cert_nis',
      label: 'CERT NO',
      shortLabel: 'CERT NO',
      microLabel: 'CERT NO',
      headerTitle: 'Official Certificate Serial Number',
      sortable: true,
      align: 'center',
      width: '155px',
      minWidth: '145px',
      render: (row) => {
        const certNo = row.finalExam?.certificate_nis || '';
        const display = certNo || '—';
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-family: var(--fm-font-sans, 'Inter', sans-serif);font-size: 12px;font-weight:var(--fw-strong);color:var(--clr-text-2);white-space:nowrap;" title="Certificate No: ${display}">${display}</span>
          </div>
          <input type="text"
            class="student-inline-input student-inline-final-input text-center"
            data-student-id="${row.id}"
            data-field="certificate_nis"
            value="${escapeHtml(certNo)}"
            placeholder="CEC/M/C.134001/XI/2026"
            onclick="event.stopPropagation();">
        `;
      }
    });

    cols.push({
      key: '_fe_cert_mo',
      label: 'MO',
      shortLabel: 'MO',
      microLabel: 'MO',
      headerTitle: 'Certificate Month (Roman)',
      sortable: true,
      align: 'center',
      width: '55px',
      minWidth: '50px',
      render: (row) => {
        const mo = row.finalExam?.certificate_month || '';
        const display = mo || '—';
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-size: 12px;font-weight:var(--fw-strong);color:var(--clr-text-2);" title="Certificate Month: ${display}">${display}</span>
          </div>
          <input type="text"
            class="student-inline-input student-inline-final-input text-center"
            data-student-id="${row.id}"
            data-field="certificate_month"
            value="${escapeHtml(mo)}"
            placeholder="XI"
            onclick="event.stopPropagation();">
        `;
      }
    });

    cols.push({
      key: '_fe_cert_yr',
      label: 'YR',
      shortLabel: 'YR',
      microLabel: 'YR',
      headerTitle: 'Certificate Year',
      sortable: true,
      align: 'center',
      width: '58px',
      minWidth: '52px',
      render: (row) => {
        const yr = row.finalExam?.certificate_year || '';
        const display = yr || '—';
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-size: 12px;font-weight:var(--fw-strong);color:var(--clr-text-2);" title="Certificate Year: ${display}">${display}</span>
          </div>
          <input type="number"
            class="student-inline-input student-inline-final-input text-center"
            data-student-id="${row.id}"
            data-field="certificate_year"
            value="${yr}"
            placeholder="2026"
            onclick="event.stopPropagation();">
        `;
      }
    });

    cols.push({
      key: '_fe_cert_stat',
      label: 'STAT',
      shortLabel: 'STAT',
      microLabel: 'STAT',
      headerTitle: 'Certificate Status',
      className: 'super-hdr-divider',
      sortable: true,
      align: 'center',
      width: '80px',
      minWidth: '75px',
      render: (row) => {
        const stat = (row.finalExam?.status || 'DRAFT').toUpperCase();
        const colorMap = {
          ISSUED: 'var(--grade-a)',
          VERIFIED: 'var(--primary-tactical)',
          SUBMITTED: 'var(--grade-c)',
          DRAFT: 'var(--clr-text-3)'
        };
        const c = colorMap[stat] || 'var(--clr-text-3)';
        return `
          <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
            <span style="font-size: 12px;font-weight:var(--fw-strong);color:${c};" title="Certificate Status: ${stat}">${stat}</span>
          </div>
          <select class="student-inline-select student-inline-final-select text-center"
            data-student-id="${row.id}"
            data-field="status"
            onclick="event.stopPropagation();">
            <option value="DRAFT" ${stat === 'DRAFT' ? 'selected' : ''}>DRAFT</option>
            <option value="SUBMITTED" ${stat === 'SUBMITTED' ? 'selected' : ''}>SUBMITTED</option>
            <option value="VERIFIED" ${stat === 'VERIFIED' ? 'selected' : ''}>VERIFIED</option>
            <option value="ISSUED" ${stat === 'ISSUED' ? 'selected' : ''}>ISSUED</option>
          </select>
        `;
      }
    });

    return cols;
  }

  // Build dynamic per-class DataGrid column definitions
  const classColCountMap = new Map();
  const perClassColDefs = activeClassColumns.flatMap(cls => {
    const classAllTests = (testsByClass.get(cls.id) || []).slice().sort((a, b) => (a.display_order ?? a.order_index ?? 999) - (b.display_order ?? b.order_index ?? 999));

    // Multi-theme milestone curriculum (4 Themes: Exam 1/A, Exam 2/B, Exam 3/C, Exam 4/D):
    // Covers Camp classes (1st, 2nd, 3rd), classes with > 6 tests, or classes spanning multiple themes (A, B, C, D)
    const isCampClass = Boolean(cls?.name && /camp/i.test(cls.name)) || Boolean(cls?.code && /^CMP-/i.test(cls.code));
    const hasMultipleThemes = ['A', 'B', 'C', 'D'].filter(tc =>
      classAllTests.some(t => t.payload?.theme_code === tc || (t.shell_code && (t.shell_code.includes(`-${tc}-`) || t.shell_code.startsWith(`3${tc}-`))))
    ).length >= 2;
    const isMultiTheme = isCampClass || hasMultipleThemes || (classAllTests.length > 6);

    if (isMultiTheme) {
      classColCountMap.set(cls.id, 4);

      const classExams = classAllTests.filter(t => isWeeklyExam(t));
      const targetExams = classExams.length > 0 ? classExams : classAllTests;

      const findExamForTheme = (tc) => {
        return targetExams.find(t =>
          t.payload?.theme_code === tc ||
          (t.shell_code && (t.shell_code.includes(`-${tc}-`) || t.shell_code.startsWith(`3${tc}-`)))
        );
      };

      const getExamTotalQ = (ex, tc) => {
        let q = Number(ex?.payload?.total_questions || ex?.total_questions || 0);
        if (q > 0) return q;
        if (tc === 'A') return 120;
        if (tc === 'B') return 280;
        if (tc === 'C') return 480;
        if (tc === 'D') return 640;
        return 120;
      };

      const buildThemeExamCol = (themeCode, colKeySuffix, examLabel, isDivider = false) => {
        const exObj = findExamForTheme(themeCode);
        const totalQ = getExamTotalQ(exObj, themeCode);
        return {
          key: `_cls_exam${colKeySuffix}_${cls.id}`,
          label: examLabel,
          className: isDivider ? 'super-hdr-divider' : '',
          sortable: true,
          align: 'center',
          width: '74px',
          minWidth: '68px',
          _classId: cls.id,
          render: (row) => {
            const cs = row.perClassFinal?.get(cls.id);
            const pts = cs?.themes?.[themeCode];
            const pct = cs?.themeScores?.[themeCode] ?? 0;
            const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct) : '#cccccc';
            const formatted = (pts != null && !isNaN(pts)) ? Math.round(Number(pts)) : '';
            const viewHtml = pts == null
              ? `<span class="text-muted" style="font-size: 12px;">—</span>`
              : `<span style="font-size: 12px;font-weight:var(--fw-body);color:${color} !important;font-variant-numeric:tabular-nums;white-space:nowrap !important;" title="Theme ${themeCode} Total Exam Points: ${formatted} pts (${pct}%)">${formatted}</span>`;

            if (exObj) {
              return `
                <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
                  ${viewHtml}
                </div>
                <input type="number"
                  class="student-inline-input student-inline-score-input text-center"
                  style="text-align:center !important;"
                  min="0"
                  max="${totalQ}"
                  step="1"
                  data-student-id="${row.id}"
                  data-class-id="${cls.id}"
                  data-test-id="${exObj.id}"
                  data-total-q="${totalQ}"
                  data-theme-code="${themeCode}"
                  value="${formatted}"
                  placeholder="—"
                  onclick="event.stopPropagation();">
              `;
            }
            return `
              <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
                ${viewHtml}
              </div>
              <input type="text"
                class="student-inline-input text-center text-muted"
                style="text-align:center !important;opacity:0.35;"
                disabled
                value="—"
                onclick="event.stopPropagation();">
            `;
          }
        };
      };

      return [
        buildThemeExamCol('A', '1', 'EX-1', false),
        buildThemeExamCol('B', '2', 'EX-2', false),
        buildThemeExamCol('C', '3', 'EX-3', false),
        buildThemeExamCol('D', '4', 'EX-4', true)
      ];
    } else {
      // Dynamic columns for discrete tests (e.g. Evnikom Vocabulary, Sheraton Vocabulary)
      // SSOT: Student's Raport strictly shows EXAMS ONLY (zero formative tasks)
      const targetExams = classAllTests.filter(t => isWeeklyExam(t));
      classColCountMap.set(cls.id, Math.max(1, targetExams.length));

      if (targetExams.length === 0) {
        return [{
          key: `_cls_empty_${cls.id}`,
          label: 'No Exams',
          className: 'super-hdr-divider',
          align: 'center',
          width: '90px',
          _classId: cls.id,
          render: () => `<span class="text-muted" style="font-size: 12px;">—</span>`
        }];
      }

      return targetExams.map((t, tIdx) => {
        const shell = t.shell_code || '';
        let shortLabel = shell ? shell.replace('-WORDS-', ' ').replace('-PHRASES-', ' ') : (t.title || 'Exam');
        if (shortLabel.length > 12) {
          shortLabel = `Exam (${t.payload?.theme_code || 'G'})`;
        }
        const totalQ = Number(t.payload?.total_questions || t.total_questions || 100);
        const colKey = `_cls_test_${cls.id}_${t.id}`;
        const isLastColInClass = (tIdx === targetExams.length - 1);
        return {
          key: colKey,
          label: shortLabel,
          className: isLastColInClass ? 'super-hdr-divider' : '',
          sortable: true,
          align: 'center',
          width: '95px',
          minWidth: '80px',
          _classId: cls.id,
          render: (row) => {
            const cs = row.perClassFinal?.get(cls.id);
            const tScore = cs?.testScores?.get(t.id);
            const pts = tScore?.pts;
            const pct = tScore?.pct ?? 0;
            const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct) : '#cccccc';
            const formatted = (pts != null && !isNaN(pts)) ? Math.round(Number(pts)) : '';
            const viewHtml = pts == null
              ? `<span class="text-muted" style="font-size: 12px;">—</span>`
              : `<span style="font-size: 12px;font-weight:var(--fw-body);color:${color} !important;font-variant-numeric:tabular-nums;white-space:nowrap !important;" title="${escapeHtml(t.title)}: ${formatted} pts (${pct}%)">${formatted}</span>`;

            return `
              <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
                ${viewHtml}
              </div>
              <input type="number"
                class="student-inline-input student-inline-score-input text-center"
                style="text-align:center !important;"
                min="0"
                max="${totalQ}"
                step="1"
                data-student-id="${row.id}"
                data-class-id="${cls.id}"
                data-test-id="${t.id}"
                data-total-q="${totalQ}"
                value="${formatted}"
                placeholder="—"
                onclick="event.stopPropagation();">
            `;
          }
        };
      });
    }
  });

  // Build superHeaders:
  // - STUDENTS DATA (colspan 4: Level, Photo, Gender, Name for Data view; colspan 3: Level, Photo, Name for Raport / Final Exam view)
  // - DEMOGRAPHIC (colspan 3: DOB, Age, Education - Data view only)
  // - ADDRESS (colspan 4: Village, District, City/Regency, Province - Data view only)
  // - Active class super-headers (colspan across test/exam sub-columns - Raport view only)
  // - OVERALL PERFORMANCE (colspan 3: DONE, PTS, GRD - Raport view only)
  // - SECURITY (colspan 2: PIN & STATUS)
  // - Standalone Spanning headers: Status & Actions (rowspan="2", height 60px)
  const isRaportView = (window._studentRosterTab === 'raport');
  const isFinalExamView = (window._studentRosterTab === 'final-exam');
  const isCertificateView = (window._studentRosterTab === 'certificate');
  const isAlumniGradesView = Boolean(isAlumniPanel && window._alumniFilterProgramId === 'final-grades' && (!window._alumniFilterBatchId || window._alumniFilterBatchId === 'all'));
  const showBatchCol = true;
  const showNisCol = true;
  const showLevelCol = !isAlumniGradesView;
  const studentsDataColSpan = (showLevelCol ? 1 : 0) + (showBatchCol ? 1 : 0) + (showNisCol ? 1 : 0) + 2;

  const buildSuperHeaders = () => {
    const sh = [];
    const shStyle = 'background:var(--admin-header-bg, #222222); color:#cccccc; font-weight:var(--fw-strong); font-size:12px; text-transform:uppercase; letter-spacing:0.04em; text-align:center; height:30px;';

    if (isFinalExamView) {
      const shTintStyle = 'font-weight:var(--fw-strong); font-size:12px; text-transform:uppercase; letter-spacing:0.04em; text-align:center; height:30px;';
      // Group 1: STUDENTS DATA (Colspan 3: Level, Photo, Name)
      sh.push({
        label: 'STUDENTS DATA',
        colSpan: studentsDataColSpan,
        className: 'super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider',
        style: shStyle
      });

      // Group 2: MAIN EXAMINER (Colspan 5: FL, PR, ID, GR, TOT)
      sh.push({
        label: 'MAIN EXAMINER',
        colSpan: 5,
        className: 'super-hdr super-hdr-theme-a super-hdr-divider',
        style: shTintStyle
      });

      // Group 3: SPEAKING TUTOR (Colspan 5: FL, PR, CP, GR, TOT)
      sh.push({
        label: 'SPEAKING TUTOR',
        colSpan: 5,
        className: 'super-hdr super-hdr-theme-b super-hdr-divider',
        style: shTintStyle
      });

      // Group 4: FINAL PRACTICE (Colspan 2: PRC, PRD)
      sh.push({
        label: 'FINAL PRACTICE',
        colSpan: 2,
        className: 'super-hdr super-hdr-theme-c super-hdr-divider',
        style: shTintStyle
      });

      // Group 5: SECURITY (Colspan 1: STATUS — PIN omitted in Final Exam)
      sh.push({
        label: 'SECURITY',
        colSpan: 1,
        className: 'super-hdr super-hdr-security',
        style: shStyle
      });
    } else if (isCertificateView) {
      // Group 1: STUDENTS DATA (Colspan 3: Level, Photo, Name)
      sh.push({
        label: 'STUDENTS DATA',
        colSpan: studentsDataColSpan,
        className: 'super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider',
        style: shStyle
      });

      // 5 Certificate Skill Groups (2 cols each: Score/Pts + Predicate)
      sh.push({ label: 'PRACTICE', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({ label: 'SPEAKING (0-25)', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({ label: 'VOCABULARY', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({ label: 'PRONUNCIATION', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({ label: 'GRAMMAR', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });

      // Certificate & Diploma (Colspan 6: FIN, PRD, CERT NO, MO, YR, STAT)
      sh.push({
        label: 'CERTIFICATE & DIPLOMA',
        colSpan: 6,
        className: 'super-hdr super-hdr-divider',
        style: shStyle
      });

      // SECURITY (Colspan 1: STATUS)
      sh.push({
        label: 'SECURITY',
        colSpan: 1,
        className: 'super-hdr super-hdr-security',
        style: shStyle
      });
    } else if (isCampProgram && isRaportView) {
      const pageNum = window._raportPage || 1;
      const fourthName = pageNum === 1 ? 'BASIC ENGLISH' : (pageNum === 2 ? 'GRAMMAR FOR SPEAKING' : 'PRONUNCIATION');
      // Group 1: STUDENTS DATA (Colspan 3: Level, Photo, Name)
      sh.push({
        label: 'STUDENTS DATA',
        colSpan: studentsDataColSpan,
        className: 'super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider',
        style: shStyle
      });

      // Group 2: VOCABULARY (Step 1 & 2: 5 cols; Step 3: 4 cols without PT)
      sh.push({
        label: 'VOCABULARY',
        colSpan: pageNum === 3 ? 4 : 5,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });

      // Group 3: STORYTELLING (Colspan 4: EX-1, EX-2, EX-3, EX-4)
      sh.push({
        label: 'STORYTELLING',
        colSpan: 4,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });

      // Group 4: GRAMMAR (Step 1 & 2: 3 cols; Step 3: 2 cols without PT)
      sh.push({
        label: 'GRAMMAR',
        colSpan: pageNum === 3 ? 2 : 3,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });

      // Group 5: SPEAKING (Colspan: Step 1 = 4, Step 2 = 3, Step 3 = 3)
      const spkColSpan = (pageNum === 1 ? 4 : 3);
      sh.push({
        label: 'SPEAKING',
        colSpan: spkColSpan,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });

      // Group 6: 5th Class (Basic English / GFS / Pronunciation - Di Kanan Kolom Speaking)
      sh.push({
        label: fourthName,
        colSpan: 2,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });

      // Group 7: SECURITY (Colspan 1: STATUS — PIN omitted in Raport)
      sh.push({
        label: 'SECURITY',
        colSpan: 1,
        className: 'super-hdr super-hdr-security',
        style: shStyle
      });
    } else if (isRaportView) {
      // Group 1: STUDENTS DATA (Colspan 3: Level, Photo, Name)
      sh.push({
        label: 'STUDENTS DATA',
        colSpan: studentsDataColSpan,
        className: 'super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider',
        style: shStyle
      });

      // Group 2: Active Class Super Headers (Colspan across test/exam sub-columns)
      if (activeClassColumns.length > 0) {
        activeClassColumns.forEach(cls => {
          const colCount = classColCountMap.get(cls.id) || 4;
          sh.push({
            label: escapeHtml(cls.name),
            colSpan: colCount,
            className: 'super-hdr super-hdr-class super-hdr-divider',
            style: `${shStyle}${colCount <= 2 ? ' min-width:170px;' : ''}`
          });
        });
      } else {
        sh.push({
          label: 'CLASSES',
          colSpan: 2,
          className: 'super-hdr super-hdr-class super-hdr-divider',
          style: shStyle
        });
      }

      // Group 3: OVERALL (Colspan 3: DONE, PTS, GRD)
      sh.push({
        label: 'OVERALL',
        colSpan: 3,
        className: 'super-hdr super-hdr-overall super-hdr-divider',
        style: shStyle
      });

      // Group 4: SECURITY (Colspan 1: STATUS — PIN omitted in Raport)
      sh.push({
        label: 'SECURITY',
        colSpan: 1,
        className: 'super-hdr super-hdr-security',
        style: shStyle
      });
    } else if (isAlumniGradesView) {
      sh.push({
        label: 'STUDENTS DATA',
        colSpan: studentsDataColSpan,
        className: 'super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider',
        style: shStyle
      });
      sh.push({
        label: '1ST STEP',
        colSpan: 5,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });
      sh.push({
        label: '2ND STEP',
        colSpan: 5,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });
      sh.push({
        label: '3RD STEP',
        colSpan: 5,
        className: 'super-hdr super-hdr-class super-hdr-divider',
        style: shStyle
      });
      sh.push({ label: 'VOCABULARY', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({ label: 'PRONUNCIATION', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({ label: 'GRAMMAR', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({ label: 'SPEAKING', colSpan: 2, className: 'super-hdr super-hdr-divider', style: shStyle });
      sh.push({
        label: 'FINAL EXAM & PRACTICE',
        colSpan: 4,
        className: 'super-hdr super-hdr-overall super-hdr-divider',
        style: shStyle
      });
      sh.push({
        label: 'SECURITY',
        colSpan: 1,
        className: 'super-hdr super-hdr-security super-hdr-divider',
        style: shStyle
      });
      sh.push({
        label: 'SUGGESTION',
        colSpan: 1,
        className: 'super-hdr super-hdr-security',
        style: shStyle
      });
    } else {
      // Group 1: STUDENTS DATA (Colspan 5: Level, Batch, NIS, Photo, Name)
      sh.push({
        label: 'STUDENTS DATA',
        colSpan: studentsDataColSpan,
        className: 'super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider',
        style: shStyle
      });

      // Group 2: DEMOGRAPHIC (Colspan 6: Gender, Birthplace, DOB, Age, Religion, Education)
      sh.push({
        label: 'DEMOGRAPHIC',
        colSpan: 6,
        className: 'super-hdr super-hdr-demographic super-hdr-divider',
        style: shStyle
      });

      // Group 3: ADDRESS (Colspan 4: Village, District, City/Regency, Province)
      sh.push({
        label: 'ADDRESS',
        colSpan: 4,
        className: 'super-hdr super-hdr-address super-hdr-divider',
        style: shStyle
      });

      // Group 4: SECURITY (Colspan 3: PHONE, PIN & STATUS)
      sh.push({
        label: 'SECURITY',
        colSpan: 3,
        className: 'super-hdr super-hdr-security',
        style: shStyle
      });
    }

    return sh;
  };

  const getAlumniFinalGradesColDefs = () => {
    const fmtMinMax = (minVal, maxVal) => {
      const minStr = minVal != null ? String(minVal) : '—';
      const maxStr = maxVal != null ? String(maxVal) : '—';
      return `<div class="datagrid-sub-sub-split" style="display:grid;grid-template-columns:1fr 1fr;align-items:stretch;height:100%;width:100%;font-variant-numeric:tabular-nums;"><span style="display:flex;align-items:center;justify-content:center;${minVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}border-right:1px solid rgba(255,255,255,0.18);padding:0 2px;">${minStr}</span><span style="display:flex;align-items:center;justify-content:center;${maxVal == null ? 'color:var(--admin-text-muted, #94a3b8) !important;' : ''}padding:0 2px;">${maxStr}</span></div>`;
    };
    const fmtScoreCell = (val, minVal, maxVal, titlePrefix) => {
      if (val == null || isNaN(Number(val))) {
        return `<span style="font-size:12px;font-weight:var(--fw-strong);color:#64748b;white-space:nowrap;">—</span>`;
      }
      const num = Math.min(maxVal, Math.max(0, Math.round(Number(val) * 10) / 10));
      const tier = resolveDynamicTier(num, minVal, maxVal);
      const c = tier.color || '#64748b';
      const display = Number.isInteger(num) ? `${num}` : num.toFixed(1);
      return `<span style="font-size:12px;font-weight:var(--fw-strong);color:${c} !important;font-variant-numeric:tabular-nums;white-space:nowrap;" title="${titlePrefix}: ${display} (${tier.predicate}, Min ${minVal} / Max ${maxVal})">${display}</span>`;
    };
    const fmtGradeCell = (val, minVal, maxVal, titlePrefix) => {
      if (val == null || val === '' || isNaN(Number(val))) {
        return `<div style="display:flex;align-items:center;justify-content:center;"><span style="font-size:12px;font-weight:var(--fw-strong);color:#64748b;">—</span></div>`;
      }
      const num = Math.round(Number(val) * 10) / 10;
      const tier = resolveDynamicTier(num, minVal, maxVal);
      const grd = tier.grade === '★' ? 'A' : (tier.grade || '—');
      if (grd === '—') {
        return `<div style="display:flex;align-items:center;justify-content:center;"><span style="font-size:12px;font-weight:var(--fw-strong);color:#64748b;">—</span></div>`;
      }
      const c = tier.color || '#64748b';
      return `<div style="display:flex;align-items:center;justify-content:center;"><span class="grade-circle" style="background:${c};color:#ffffff;font-weight:var(--fw-strong);font-size:12px;width:22px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;" title="${titlePrefix}: ${grd} (${tier.predicate}, Min ${minVal} / Max ${maxVal})">${grd}</span></div>`;
    };
    const stepConfigs = [
      { step: 1, prefix: 's1', fourthLabel: 'BSC', fourthTitle: '1st Step Basic English', vocMin: 59, grmMin: 57, fourthMin: 60, spkMin: 40 },
      { step: 2, prefix: 's2', fourthLabel: 'GFS', fourthTitle: '2nd Step Grammar for Speaking', vocMin: 56, grmMin: 57, fourthMin: 60, spkMin: 48 },
      { step: 3, prefix: 's3', fourthLabel: 'PRO', fourthTitle: '3rd Step Pronunciation', vocMin: 55, grmMin: 53, fourthMin: 40, spkMin: 60 },
    ];
    const stepCols = stepConfigs.flatMap(cfg => {
      const ord = cfg.step === 1 ? '1st' : (cfg.step === 2 ? '2nd' : '3rd');
      const items = [
        { key: `${cfg.prefix}_voc`, label: 'VOC', title: `${ord} Step Vocabulary`, min: cfg.vocMin, max: 100 },
        { key: `${cfg.prefix}_str`, label: 'STR', title: `${ord} Step Storytelling`, min: 60, max: 100 },
        { key: `${cfg.prefix}_grm`, label: 'GRM', title: `${ord} Step Grammar`, min: cfg.grmMin, max: 100 },
        { key: `${cfg.prefix}_4th`, label: cfg.fourthLabel, title: cfg.fourthTitle, min: cfg.fourthMin, max: 100 },
        { key: `${cfg.prefix}_spk`, label: 'SPK', title: `${ord} Step Speaking (0-100%)`, min: cfg.spkMin, max: 100, className: 'super-hdr-divider' },
      ];
      return items.map(it => ({
        key: it.key,
        label: it.label,
        shortLabel: it.label,
        microLabel: it.label,
        subSubLabel: fmtMinMax(it.min, it.max),
        headerTitle: `${it.title} (Min: ${it.min}% / Max: ${it.max}%)`,
        ...(it.className ? { className: it.className } : {}),
        sortable: true,
        align: 'center',
        width: '68px',
        minWidth: '46px',
        render: (row) => `<div style="display:flex;align-items:center;justify-content:center;">${fmtScoreCell(row[it.key], it.min, it.max, it.title)}</div>`
      }));
    });
    const certSkillCols = [
      { sKey: 'cert_voc', pKey: 'cert_voc_prd', scoreLabel: 'SCR', min: 57, max: 100, title: 'Certificate Vocabulary (0-100%)' },
      { sKey: 'cert_pro', pKey: 'cert_pro_prd', scoreLabel: 'SCR', min: 40, max: 100, title: 'Certificate Pronunciation (0-100%)' },
      { sKey: 'cert_grm', pKey: 'cert_grm_prd', scoreLabel: 'SCR', min: 56, max: 100, title: 'Certificate Grammar (0-100%)' },
      { sKey: 'cert_spk', pKey: 'cert_spk_prd', scoreLabel: 'SCR', min: 49, max: 100, title: 'Certificate Speaking (0-100%)' },
    ].flatMap(sk => [
      {
        key: sk.sKey,
        label: sk.scoreLabel,
        shortLabel: sk.scoreLabel,
        microLabel: sk.scoreLabel,
        subSubLabel: fmtMinMax(sk.min, sk.max),
        headerTitle: sk.title,
        sortable: true,
        align: 'center',
        width: '48px',
        minWidth: '44px',
        render: (row) => `<div style="display:flex;align-items:center;justify-content:center;white-space:nowrap;">${fmtScoreCell(row[sk.sKey], sk.min, sk.max, sk.title)}</div>`
      },
      {
        key: sk.pKey,
        label: 'GRD',
        shortLabel: 'GRD',
        microLabel: 'GRD',
        subSubLabel: ' ',
        headerTitle: `${sk.title} Grade`,
        className: 'super-hdr-divider',
        sortable: true,
        align: 'center',
        width: '42px',
        minWidth: '38px',
        render: (row) => fmtGradeCell(row[sk.sKey], sk.min, sk.max, `${sk.title} Grade`)
      }
    ]);
    const finalExamAndPracticeCols = [
      { key: 'fe_examiner', label: 'EXM', shortLabel: 'EXM', microLabel: 'EXM', subSubLabel: fmtMinMax(60, 100), headerTitle: 'Final Exam — Main Examiner Score (0-100%)', sortable: true, align: 'center', width: '48px', minWidth: '44px', render: (row) => `<div style="display:flex;align-items:center;justify-content:center;white-space:nowrap;">${fmtScoreCell(row.fe_examiner, 60, 100, 'Main Examiner')}</div>` },
      { key: 'fe_tutor', label: 'TUT', shortLabel: 'TUT', microLabel: 'TUT', subSubLabel: fmtMinMax(60, 100), headerTitle: 'Final Exam — Speaking Tutor Score (0-100%)', sortable: true, align: 'center', width: '48px', minWidth: '44px', render: (row) => `<div style="display:flex;align-items:center;justify-content:center;white-space:nowrap;">${fmtScoreCell(row.fe_tutor, 60, 100, 'Speaking Tutor')}</div>` },
      { key: 'cert_prc', label: 'PRC', shortLabel: 'PRC', microLabel: 'PRC', subSubLabel: fmtMinMax(60, 100), headerTitle: 'Final Practice Score (Avg of Main Examiner & Speaking Tutor, 60-100%)', sortable: true, align: 'center', width: '48px', minWidth: '44px', render: (row) => `<div style="display:flex;align-items:center;justify-content:center;white-space:nowrap;">${fmtScoreCell(row.cert_prc, 60, 100, 'Final Practice')}</div>` },
      { key: 'cert_prc_prd', label: 'GRD', shortLabel: 'GRD', microLabel: 'GRD', subSubLabel: ' ', headerTitle: 'Final Practice Grade', className: 'super-hdr-divider', sortable: true, align: 'center', width: '42px', minWidth: '38px', render: (row) => fmtGradeCell(row.cert_prc, 60, 100, 'Final Practice Grade') },
    ];
    return [
      ...stepCols,
      ...certSkillCols,
      ...finalExamAndPracticeCols,
    ];
  };

  try { localStorage.removeItem('topscore_col_widths_student_roster_grid'); } catch (_) {}

  window._lastRosterStudents = filteredGridData;
  studentGrid = new DataGrid({
    container: gridContainer,
    tableId: isAlumniGradesView ? 'alumni_roster_final_grades_grid_v1' : (isCertificateView ? 'student_roster_certificate_grid_v1' : (isFinalExamView ? 'student_roster_final_exam_grid_v2' : (isRaportView ? 'student_roster_raport_grid_v2' : (isAlumniPanel ? 'alumni_roster_data_grid_v1' : 'student_roster_data_grid_v4')))),
    autoFitOnMount: false,
    data: filteredGridData,
    pageSize: 50,
    hideToolbar: true,
    tableLayout: 'auto',
    searchKeys: (isRaportView || isFinalExamView || isCertificateView || isAlumniGradesView) ? ['levelName', 'displayName', 'name', 'batchName', 'nis', 'finalPredicate'] : ['levelName', 'displayName', 'name', 'batchName', 'nis', 'pinDisplay', 'province', 'city', 'district', 'village'],
    initialSortKey: 'displayName',
    initialSortAsc: true,
    stickyActionCol: (!isRaportView && !isFinalExamView && !isCertificateView && !isAlumniGradesView),
    superHeaders: buildSuperHeaders(),
    sortComparator: (sortKey, direction, a, b) => {
      // Active students ALWAYS on top, inactive at bottom
      const aActive = ((a._raw || a).is_active !== false) ? 1 : 0;
      const bActive = ((b._raw || b).is_active !== false) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;

      // Default Step-First Grouping: any table with a STEP column groups rows by Step ascending (1st → 2nd → 3rd → X/Alumni)
      if (a.studentLevelNum != null && b.studentLevelNum != null
          && (sortKey === 'displayName' || sortKey === 'sortName' || sortKey === 'name')) {
        const stepA = Number(a.studentLevelNum);
        const stepB = Number(b.studentLevelNum);
        if ((stepA > 0 || stepB > 0) && stepA !== stepB) return stepA - stepB;
      }

      if (sortKey === 'displayName' || sortKey === 'sortName' || sortKey === 'name' || sortKey === 'instName') {
        const nameA = (a.displayName || a.name || '').toLowerCase();
        const nameB = (b.displayName || b.name || '').toLowerCase();
        return direction === 'desc' ? nameB.localeCompare(nameA) : nameA.localeCompare(nameB);
      }

      if (sortKey.startsWith('_camp_') || sortKey.startsWith('_fe_')) {
        const scA = a[sortKey] ?? -1;
        const scB = b[sortKey] ?? -1;
        if (typeof scA === 'number' && typeof scB === 'number') {
          if (scA !== scB) return direction === 'asc' ? scA - scB : scB - scA;
        } else {
          const strA = String(scA).toLowerCase();
          const strB = String(scB).toLowerCase();
          if (strA !== strB) return direction === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
        }
      }

      if (sortKey === 'birthplace') {
        const ba = (a.birthplace || '').toLowerCase();
        const bb = (b.birthplace || '').toLowerCase();
        if (ba !== bb) return direction === 'asc' ? ba.localeCompare(bb) : bb.localeCompare(ba);
      } else if (sortKey === 'birth_date') {
        const da = a.birth_date ? new Date(a.birth_date).getTime() : 0;
        const db = b.birth_date ? new Date(b.birth_date).getTime() : 0;
        if (da !== db) return direction === 'asc' ? da - db : db - da;
      } else if (sortKey === 'province') {
        const pa = (a.province || '').toLowerCase();
        const pb = (b.province || '').toLowerCase();
        if (pa !== pb) return direction === 'asc' ? pa.localeCompare(pb) : pb.localeCompare(pa);
      } else if (sortKey === 'city') {
        const ca = (a.city || '').toLowerCase();
        const cb = (b.city || '').toLowerCase();
        if (ca !== cb) return direction === 'asc' ? ca.localeCompare(cb) : cb.localeCompare(ca);
      } else if (sortKey === 'district') {
        const da = (a.district || '').toLowerCase();
        const db = (b.district || '').toLowerCase();
        if (da !== db) return direction === 'asc' ? da.localeCompare(db) : db.localeCompare(da);
      } else if (sortKey === 'village') {
        const va = (a.village || '').toLowerCase();
        const vb = (b.village || '').toLowerCase();
        if (va !== vb) return direction === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      } else if (sortKey === 'religion') {
        const ra = (a.religion || '').toLowerCase();
        const rb = (b.religion || '').toLowerCase();
        if (ra !== rb) return direction === 'asc' ? ra.localeCompare(rb) : rb.localeCompare(ra);
      } else if (sortKey === 'education') {
        const ea = formatLastEducation(a.education).toLowerCase();
        const eb = formatLastEducation(b.education).toLowerCase();
        if (ea !== eb) return direction === 'asc' ? ea.localeCompare(eb) : eb.localeCompare(ea);
      } else if (sortKey === 'program_status') {
        const sa = (a.program_status || 'active').toLowerCase();
        const sb = (b.program_status || 'active').toLowerCase();
        if (sa !== sb) return direction === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
      } else if (sortKey === 'pin') {
        const pa = String(a.pin || a.pinDisplay || '');
        const pb = String(b.pin || b.pinDisplay || '');
        if (pa !== pb) return direction === 'asc' ? pa.localeCompare(pb) : pb.localeCompare(pa);
      } else if (sortKey === 'batchName') {
        const ba = (a.batchName || '').replace(/^batch\s*/i, '').trim();
        const bb = (b.batchName || '').replace(/^batch\s*/i, '').trim();
        const cmp = ba.localeCompare(bb, undefined, { numeric: true, sensitivity: 'base' });
        if (cmp !== 0) return direction === 'asc' ? cmp : -cmp;
      } else if (sortKey === 'nis') {
        const na = (a.nis || '').trim();
        const nb = (b.nis || '').trim();
        if (na !== nb) {
          if (!na) return 1;
          if (!nb) return -1;
          const cmp = na.localeCompare(nb, undefined, { numeric: true, sensitivity: 'base' });
          if (cmp !== 0) return direction === 'asc' ? cmp : -cmp;
        }
      }

      // Column-specific comparison for class exams & tests
      if (sortKey.includes('_cls_exam') || sortKey.includes('_cls_pts_') || sortKey.includes('_cls_test_')) {
        const scA = a[sortKey] ?? -1;
        const scB = b[sortKey] ?? -1;
        if (scA !== scB) return direction === 'asc' ? scA - scB : scB - scA;
      } else if (sortKey === 'ageDisplay') {
        const ageA = parseFloat(a.ageDisplay) || (a.birth_date ? (new Date().getFullYear() - new Date(a.birth_date).getFullYear()) : -1);
        const ageB = parseFloat(b.ageDisplay) || (b.birth_date ? (new Date().getFullYear() - new Date(b.birth_date).getFullYear()) : -1);
        if (ageA !== ageB) return direction === 'asc' ? ageA - ageB : ageB - ageA;
      } else if (sortKey === 'completedTests') {
        const scA = a.completedTests ?? 0;
        const scB = b.completedTests ?? 0;
        if (scA !== scB) return direction === 'asc' ? scA - scB : scB - scA;
      } else if (sortKey === 'completionPct') {
        const scA = a.completionPct ?? 0;
        const scB = b.completionPct ?? 0;
        if (scA !== scB) return direction === 'asc' ? scA - scB : scB - scA;
      } else if (sortKey === 'overallScoreStr') {
        const scA = a.overallPct ?? -1;
        const scB = b.overallPct ?? -1;
        if (scA !== scB) return direction === 'asc' ? scA - scB : scB - scA;
      } else if (sortKey === 'globalGrade') {
        const rank = { '★': 7, 'S': 7, 'A': 6, 'B': 5, 'C': 4, 'D': 3, 'E': 2, 'F': 1 };
        const rA = rank[a.globalGrade] || 0;
        const rB = rank[b.globalGrade] || 0;
        if (rA !== rB) return direction === 'asc' ? rA - rB : rB - rA;
      } else if (sortKey === 'totalEarnedScore') {
        const scA = a.totalEarnedScore ?? 0;
        const scB = b.totalEarnedScore ?? 0;
        if (scA !== scB) return direction === 'asc' ? scA - scB : scB - scA;
      }

      let valA = a[sortKey];
      let valB = b[sortKey];
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA < valB) return direction === 'asc' ? -1 : 1;
      if (valA > valB) return direction === 'asc' ? 1 : -1;

      // Secondary tie-breaker: Institution -> Program -> Batch -> Level -> Name
      return compareStudentsHierarchical(a, b);
    },
    bulkActions: false,  // Rule 13: Checkbox columns purged
    onBulkAction: async (selectedIds) => {
      // Fetch data for dropdowns
      const [institutions, programs, batches, levels] = await Promise.all([
        adminFetchAll('institutions', 'id, name'),
        adminFetchAll('programs', 'id, name, institution_id'),
        adminFetchAll('batches', 'id, name, program_id, is_active, deleted_at'),
        adminFetchAll('levels', 'id, name, level_number')
      ]);

      const sortFn = (a, b) => (a.name || '').localeCompare(b.name || '');
      institutions.sort(sortFn);
      programs.sort(sortFn);
      const activeBatches = (batches || []).filter(b => !b.deleted_at && b.is_active !== false).sort(sortFn);
      levels.sort(sortFn);

      const existing = document.getElementById('bulk-action-modal');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'bulk-action-modal';
      overlay.style.cssText = 'position:fixed;inset:0;background:var(--admin-bg-card, #111111);backdrop-filter: none;z-index:9999;display:flex;align-items:center;justify-content:center;overflow-y:auto;padding:20px;';
      overlay.innerHTML = `
        <div style="background:var(--fm-bg-panel, #111111);border:1px solid var(--clr-border);border-radius:10px;padding:2rem;width:100%;max-width:500px;">
          <h3 style="margin:0 0 0.5rem;font-size: 16px;">Bulk Edit ${selectedIds.length} Student(s)</h3>
          <p style="color:var(--clr-text-3);font-size: 12px;margin:0 0 1.5rem;">Leave fields blank to keep their current values.</p>

          <div style="display:flex;flex-direction:column;gap:1rem;margin-bottom:2rem;">
            <div>
              <label class="form-label" style="display:block;margin-bottom:0.25rem;">Institution</label>
              <select id="bulk-inst" class="form-input">
                <option value="">-- No Change --</option>
                ${institutions.map(i => `<option value="${i.id}">${i.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label" style="display:block;margin-bottom:0.25rem;">Program / Class</label>
              <select id="bulk-prog" class="form-input">
                <option value="">-- No Change --</option>
                ${programs.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label" style="display:block;margin-bottom:0.25rem;">Batch</label>
              <select id="bulk-batch" class="form-input">
                <option value="">-- No Change --</option>
                ${activeBatches.map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label" style="display:block;margin-bottom:0.25rem;">Gender</label>
              <select id="bulk-gender" class="form-input">
                <option value="">-- No Change --</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <button id="bulk-save-fields" class="btn btn-primary" style="width:100%;margin-top:0.5rem;">Save Fields</button>
          </div>

          <hr style="border:0;border-top:1px solid var(--clr-border);margin:0 0 1.5rem 0;">

          <h4 style="margin:0 0 0.5rem;font-size: 16px;color:var(--clr-text-2);">Quick Actions</h4>
          <div style="display:flex;gap:0.5rem;margin-bottom:1.5rem;">
            <button id="bulk-activate" class="btn btn-success" style="flex:1;">Activate</button>
            <button id="bulk-deactivate" class="btn btn-secondary" style="flex:1;">Deactivate</button>
            <button id="bulk-delete" class="btn btn-danger" style="flex:1;">Delete</button>
          </div>

          <button id="bulk-cancel" class="btn btn-secondary btn-modal-close-left" style="width:100%;">CLOSE</button>
        </div>
      `;
      document.body.appendChild(overlay);

      const close = () => overlay.remove();
      overlay.querySelector('#bulk-cancel').onclick = close;
      overlay.onclick = (e) => { if (e.target === overlay) close(); };

      overlay.querySelector('#bulk-save-fields').onclick = async () => {
        const instId = overlay.querySelector('#bulk-inst').value;
        const progId = overlay.querySelector('#bulk-prog').value;
        const batchId = overlay.querySelector('#bulk-batch').value;
        const gender = overlay.querySelector('#bulk-gender').value;

        const updates = {};
        if (instId) updates.institution_id = instId;
        if (progId) updates.program_id = progId;
        if (batchId) updates.batch_id = batchId;
        if (gender) updates.gender = gender;

        if (Object.keys(updates).length === 0) {
          showToast('No fields changed.', 'info');
          close();
          return;
        }

        const btn = overlay.querySelector('#bulk-save-fields');
        btn.textContent = 'Saving...';
        btn.disabled = true;

        const sb = await getSupabase();
        if (!sb) { showToast('Cannot connect.', 'error'); close(); return; }

        const { error } = await sb.from('students').update(updates).in('id', selectedIds);
        if (error) {
          console.error('Bulk update error:', error);
          showToast('Failed to update student: ' + error.message, 'error');
          return;
        }

        clearAdminCache('students');
        close();
        showToast(`Updated ${selectedIds.length} students.`, 'success');
        if (typeof window.loadSection === 'function') window.loadSection(window._activeSectionAlias || window._currentSection || 'students'); else renderStudents(area);
      };

      overlay.querySelector('#bulk-activate').onclick = async () => {
        close();
        const sb = await getSupabase();
        if (!sb) { showToast('Cannot connect.', 'error'); return; }
        await sb.from('students').update({ is_active: true, program_status: 'ACTIVE', updated_at: new Date().toISOString() }).in('id', selectedIds);
        clearAdminCache('students');
        showToast(`Activated ${selectedIds.length} students.`, 'success');
        renderStudents(area);
      };

      overlay.querySelector('#bulk-deactivate').onclick = async () => {
        close();
        const sb = await getSupabase();
        if (!sb) { showToast('Cannot connect.', 'error'); return; }
        const nowIso = new Date().toISOString();
        const alumniLvl = (allLevels || []).find(l => Number(l.level_number) === 99 || /^(alumni|x)$/i.test(String(l.name || '').trim()));
        const repeatRows = selectedIds
          .map(id => (gridData || []).find(st => st.id === id))
          .filter(st => st && st.is_repeat && st.original_batch_id);
        const repeatIdSet = new Set(repeatRows.map(st => st.id));
        const normalIds = selectedIds.filter(id => !repeatIdSet.has(id));
        if (normalIds.length > 0) {
          await sb.from('students').update({ is_active: false, program_status: 'INACTIVE', updated_at: nowIso }).in('id', normalIds);
        }
        for (const st of repeatRows) {
          const revertPayload = {
            is_active: true,
            program_status: 'ALUMNI',
            batch_id: st.original_batch_id,
            is_repeat: false,
            updated_at: nowIso
          };
          if (alumniLvl?.id) revertPayload.level_id = alumniLvl.id;
          await sb.from('students').update(revertPayload).eq('id', st.id);
        }
        clearAdminCache('students');
        if (repeatRows.length > 0 && normalIds.length > 0) {
          showToast(`Deactivated ${normalIds.length} students; reverted ${repeatRows.length} repeat student(s) to ALUMNI.`, 'success');
        } else if (repeatRows.length > 0) {
          showToast(`Reverted ${repeatRows.length} repeat student(s) to ALUMNI in their original batch.`, 'success');
        } else {
          showToast(`Deactivated ${normalIds.length} students.`, 'success');
        }
        renderStudents(area);
      };

      overlay.querySelector('#bulk-delete').onclick = async () => {
        close();
        const confirmed = await new Promise(resolve => {
          const c = document.createElement('div');
          c.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;';
          c.innerHTML = `<div style="background:var(--fm-bg-panel, #111111);border:1px solid rgba(255,0,0,0.5);border-radius:10px;padding:2rem;max-width:380px;text-align:center;">
            <div style="color:var(--grade-e);margin-bottom:0.5rem;">${getSvgIcon('alert-triangle', 36)}</div>
            <h3 style="color:var(--grade-e);margin:0 0 0.5rem;">Delete ${selectedIds.length} Students?</h3>
            <p style="color:var(--clr-text-3);font-size: 12px;margin-bottom:1.5rem;">This will soft-delete all selected students. Their history will be preserved.</p>
            <div style="display:flex;gap:0.75rem;justify-content:center;">
              <button id="c-no" class="btn btn-secondary btn-modal-close-left">CLOSE</button>
              <button id="c-yes" class="btn btn-danger">Yes, Delete</button>
            </div>
          </div>`;
          document.body.appendChild(c);
          c.querySelector('#c-yes').onclick = () => { c.remove(); resolve(true); };
          c.querySelector('#c-no').onclick = () => { c.remove(); resolve(false); };
        });
        if (!confirmed) return;
        await Promise.all(selectedIds.map(id => adminSoftDelete('students', id)));
        showToast(`Deleted ${selectedIds.length} students.`, 'success');
        renderStudents(area);
      };
    },
    // User directive: Do not open modals on general row clicks. Only clicking photo or name opens the report.
    onRowClick: null,
    columns: [
      // 1. Level / Step (Shown only when scope has levels — hidden on Non-Level single-batch views)
      ...(showLevelCol ? [{
        key: 'levelName',
        label: isCampProgram ? 'STEP' : 'LEVEL',
        shortLabel: isCampProgram ? 'STEP' : 'LEVEL',
        microLabel: isCampProgram ? 'STEP' : 'LVL',
        headerTitle: isCampProgram ? 'STEP' : 'LEVEL',
        className: 'col-narrow-header',
        sortable: true,
        align: 'center',
        width: '68px',
        minWidth: '64px',
        minWidth: '52px',
        render: (row) => {
          const isLvlX = row.isAlumni || isAlumniPanel || row.studentLevelNum === 99 || (row.levelName && (row.levelName.toLowerCase() === 'alumni' || row.levelName.toUpperCase() === 'X'));
          const isNonLvl = !isLvlX && (row.studentLevelNum === 0 || (row.levelName && (row.levelName.toLowerCase() === 'non-level' || row.levelName === '0' || row.levelName === '—' || row.levelName === '-')));
          const shortLvl = isLvlX ? 'X' : (isNonLvl ? '0' : (typeof toShortLevel === 'function' ? toShortLevel(row.studentLevelNum || row.levelName || '1') : (row.levelName || '0')));
          const alumniExitPct = (row.overallScore != null && row.overallScore !== '—') ? parseFloat(row.overallScore) : NaN;
          const alumniScoreColor = !isNaN(alumniExitPct)
            ? ((typeof getGradeColorByScore === 'function') ? getGradeColorByScore(alumniExitPct) : (TOPSCORE_COLORS?.A || 'var(--grade-a)'))
            : (row.overallColor || (TOPSCORE_COLORS?.D || 'var(--grade-d)'));
          const lvlColor = (isLvlX || isNonLvl)
            ? 'var(--bev-purple, #6b21a8)'
            : (/^1/i.test(String(shortLvl)) ? 'var(--grade-e)' : /^2/i.test(String(shortLvl)) ? 'var(--grade-c)' : /^3/i.test(String(shortLvl)) ? 'var(--grade-a)' : 'var(--bev-purple, #6b21a8)');

          const sortedLevels = (allLevels || []).slice().sort((a, b) => {
            const numA = (a.level_number === 99 || (a.name || '').toLowerCase() === 'alumni') ? 99 : (a.level_number ?? 1);
            const numB = (b.level_number === 99 || (b.name || '').toLowerCase() === 'alumni') ? 99 : (b.level_number ?? 1);
            return numA - numB;
          });

          const levelOptionsHtml = sortedLevels.map(lvl => {
            const isAlum = lvl.level_number === 99 || (lvl.name || '').toLowerCase() === 'alumni';
            const isNon = lvl.level_number === 0 || (lvl.name || '').toLowerCase() === 'non-level';
            const optLabel = isAlum ? 'X' : (isNon ? '0' : (typeof toShortLevel === 'function' ? toShortLevel(lvl.level_number || lvl.name) : (lvl.name || lvl.level_number)));
            const isSel = (row.level_id === lvl.id) || (isAlum && isLvlX) || (isNon && isNonLvl) || (!isLvlX && !isNonLvl && row.studentLevelNum === lvl.level_number);
            return `<option value="${lvl.id}" ${isSel ? 'selected' : ''}>${escapeHtml(optLabel)}</option>`;
          }).join('');

          if (isLvlX) {
            return `
              <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
                <span style="color:${lvlColor} !important;font-weight:400;font-size: 12px;white-space:nowrap;font-variant-numeric:tabular-nums;" title="Alumni (Level X)">${escapeHtml(shortLvl)}</span>
              </div>
              <select class="student-inline-select student-level-select text-center" data-id="${row.id}" data-field="level_id" onclick="event.stopPropagation();">
                ${levelOptionsHtml}
              </select>
            `;
          }
          if (shortLvl === '—') {
            return `
              <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
                <span style="color:var(--admin-text-muted, #94a3b8);font-weight:var(--fw-strong);font-size: 12px;white-space:nowrap;font-variant-numeric:tabular-nums;">—</span>
              </div>
              <select class="student-inline-select student-level-select text-center" data-id="${row.id}" data-field="level_id" onclick="event.stopPropagation();">
                ${levelOptionsHtml}
              </select>
            `;
          }
          return `
            <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
              <span style="color:${lvlColor} !important;font-weight:400;font-size: 12px;white-space:nowrap;font-variant-numeric:tabular-nums;">${escapeHtml(shortLvl)}</span>
            </div>
            <select class="student-inline-select student-level-select text-center" data-id="${row.id}" data-field="level_id" onclick="event.stopPropagation();">
              ${levelOptionsHtml}
            </select>
          `;
        }
      }] : []),
      // Batch & NIS (always shown in STUDENTS DATA view)
      ...(showBatchCol ? [
        {
          key: 'batchName',
          label: 'BATCH',
          className: 'col-fit',
          sortable: true,
          align: 'center',
          width: '74px',
          minWidth: '72px',
          render: (row) => {
            const cleanBatch = (row.batchName || '').replace(/^batch\s*/i, '').trim();
            const displayBatch = (cleanBatch && cleanBatch !== '—' && cleanBatch !== '— No Batch —') ? cleanBatch : '—';
            const progBatches = (allBatches || [])
              .filter(b => !b.deleted_at && (!row.program_id || b.program_id === row.program_id))
              .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true }));
            const batchOptionsHtml = progBatches.map(b => {
              const bLabel = (b.name || '').replace(/^batch\s*/i, '').trim();
              return `<option value="${b.id}" ${b.id === row.batch_id ? 'selected' : ''}>${escapeHtml(bLabel || b.name)}</option>`;
            }).join('');
            return `
              <div class="student-cell-view" style="white-space:nowrap;" title="Batch: ${escapeHtml(displayBatch)}">
                <span style="font-size:12px;font-weight:var(--fw-strong);color:${displayBatch === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)'};font-variant-numeric:tabular-nums;white-space:nowrap;">${escapeHtml(displayBatch)}</span>
              </div>
              <select class="student-inline-select text-center" data-id="${row.id}" data-field="batch_id" onclick="event.stopPropagation();">
                <option value="" ${!row.batch_id ? 'selected' : ''} disabled>Select Batch</option>
                ${batchOptionsHtml}
              </select>
            `;
          }
        }
      ] : []),
      ...(showNisCol ? [
        {
          key: 'nis',
          label: 'NIS',
          className: 'col-nis-cell',
          sortable: true,
          align: 'center',
          width: '88px',
          minWidth: '84px',
          render: (row) => {
            const rawNis = (row.nis || '').trim();
            const displayNis = rawNis || '—';
            return `
              <div class="student-cell-view" style="white-space:nowrap;cursor:pointer;"
                   onclick="event.stopPropagation();if(typeof window.showStudentDossierModal==='function')window.showStudentDossierModal('${row.id}');"
                   title="Click to view official academic report (A4 Dossier) · NIS: ${escapeHtml(displayNis)}">
                <span style="font-size:12px;font-weight:${rawNis ? 'var(--fw-strong)' : 'var(--fw-body)'};color:${rawNis ? 'var(--clr-text-1)' : 'var(--clr-text-3)'};font-variant-numeric:tabular-nums;white-space:nowrap;text-decoration:${rawNis ? 'underline dotted rgba(148,163,184,0.45)' : 'none'};text-underline-offset:3px;">${escapeHtml(displayNis)}</span>
              </div>
              <input type="text" class="student-inline-input text-center" data-id="${row.id}" data-field="nis" value="${escapeHtml(rawNis)}" placeholder="NIS" onclick="event.stopPropagation();" style="text-align:center !important;font-size:12px;font-variant-numeric:tabular-nums;">
            `;
          }
        }
      ] : []),
      // 2. Photo (Round Avatar, Single-Responsibility Column 1, Click to Open Profile)
      {
        key: 'photo_url',
        label: 'PHOTO',
        shortLabel: 'PHOTO',
        microLabel: 'PIC',
        headerTitle: 'PHOTO',
        className: 'col-narrow-header',
        sortable: false,
        align: 'center',
        width: '40px',
        minWidth: '38px',
        render: (row) => {
          const cachedPhoto = getCachedStudentPhoto(row.id);
          return `
            <div style="display:flex;align-items:center;justify-content:center;cursor:pointer;"
                 onclick="event.stopPropagation();if(typeof window.openStudentPhotoZoomModal==='function')window.openStudentPhotoZoomModal('${row.id}');"
                 title="Click to zoom & replace student photo">
              ${renderStudentAvatarImg(cachedPhoto || row.photo_url, row.displayName || row.name, row.gender, 'width:23px;height:30px;aspect-ratio:3/4;border-radius:10px;object-fit:cover;border:1px solid var(--clr-border);', `data-stu-pic-id="${escapeHtml(row.id)}"`)}
            </div>
          `;
        }
      },
      // 3. Name (Flex Primary Column — absorbs all remaining container width, min 255px for Repeat/Alumni tags)
      // Canonical key: 'name' aliased to sortName for Datagrid sorting
      {
        key: 'sortName',
        label: 'NAME',
        className: 'super-hdr-divider',
        sortable: true,
        align: 'left',
        width: '240px',
        minWidth: '220px',
        render: (row) => {
          const cleanBatch = (row.batchName || '').replace(/^batch\s*/i, '').trim();
          const cleanOrigBatch = (row.originalBatchName || '').replace(/^batch\s*/i, '').trim();
          const alumniText = cleanBatch && cleanBatch !== '—' && cleanBatch !== '— No Batch —' ? `(Alumni - ${cleanBatch})` : `(Alumni)`;
          const repeatText = cleanOrigBatch && cleanOrigBatch !== '—' ? `- ${cleanOrigBatch}` : `- Repeat`;

          return `
            <div class="student-cell-view" style="white-space:nowrap;"
                 title="${escapeHtml(row.displayName)}&#10;Click name to set nickname">
              ${renderSmartStudentName(row.displayName, { nickname: row.nickname || '', studentId: row.id, style: 'color:var(--clr-text-1);font-weight:var(--fw-body);font-size:12px;flex:0 1 auto;min-width:0;' })}
              ${!isAlumniPanel && row.isRepeat ? `<span style="white-space:nowrap;margin-left:6px;font-size:12px;font-weight:var(--fw-strong, 600);color:var(--repeat-tag-color, var(--bev-purple, #6b21a8));text-shadow:none;">${escapeHtml(repeatText)}</span>` : (!isAlumniPanel && row.isAlumni ? `<span style="white-space:nowrap;margin-left:6px;font-size:12px;font-weight:var(--fw-strong, 600);color:var(--alumni-tag-color, var(--bev-purple, #6b21a8));text-shadow:none;">${escapeHtml(alumniText)}</span>` : '')}
              ${!isAlumniPanel && row.isOrphaned ? `<span style="margin-left:6px;font-size:12px;font-weight:var(--fw-strong);color:var(--grade-e);text-shadow:none;">(Disconnected)</span>` : ''}
              ${row.remediationPending ? `<span style="white-space:nowrap;margin-left:6px;font-size:12px;font-weight:var(--fw-strong);color:var(--grade-c);text-shadow:none;">(Remediation)</span>` : ''}
            </div>
            <input type="text" class="student-inline-input" data-id="${row.id}" data-field="name" value="${escapeHtml(row.name || row.displayName)}" placeholder="Student Name" onclick="event.stopPropagation();">
          `;
        }
      },
      // Demographic & Address Columns (Data View Only)
      ...((!isRaportView && !isFinalExamView && !isCertificateView && !isAlumniGradesView) ? [
        // 4. M/F (Under DEMOGRAPHIC category, Inline Editable in Edit Mode)
        {
          key: 'gender',
          label: 'M/F',
          shortLabel: 'M/F',
          microLabel: 'M/F',
          headerTitle: 'M/F',
          sortable: true,
          align: 'center',
          width: '60px',
          minWidth: '56px',
          render: (row) => {
            const g = (row.gender || '').trim().toLowerCase();
            const isM = g === 'male' || g === 'm';
            const isF = g === 'female' || g === 'f';
            const titleText = isM ? 'M' : (isF ? 'F' : '—');
            const titleColor = (isM || isF) ? 'var(--admin-text-main, #f8fafc)' : 'var(--clr-text-3)';
            return `
              <div class="student-cell-view" style="white-space:nowrap !important;">
                <span style="color:${titleColor};font-size: 12px;font-weight:var(--fw-body, 400);">${titleText}</span>
              </div>
              <select class="student-inline-select student-gender-select" data-id="${row.id}" data-field="gender" onclick="event.stopPropagation();">
                <option value="male" ${isM ? 'selected' : ''}>M</option>
                <option value="female" ${isF ? 'selected' : ''}>F</option>
              </select>
            `;
          }
        },
        // 5. Birthplace (Place of Birth — Auto-Wrap, Zero Truncation)
        {
          key: 'birthplace',
          label: 'BIRTHPLACE',
          title: 'Place of Birth',
          className: 'col-wrap',
          sortable: true,
          align: 'left',
          minWidth: '125px',
          render: (row) => {
            const rawBp = row.birthplace || '';
            const normBp = (typeof window.normalizeBirthplace === 'function')
              ? window.normalizeBirthplace(rawBp, row.displayName || row.name)
              : rawBp;
            const fallbackVillage = (!normBp && row.village)
              ? ((typeof window.normalizeBirthplace === 'function') ? window.normalizeBirthplace(row.village, row.displayName || row.name) : row.village)
              : '';
            const bp = normBp || fallbackVillage;
            const display = bp || '—';
            return `
              <div class="student-cell-view">
                <span style="font-size: 12px;color:${bp ? 'var(--clr-text-2)' : 'var(--clr-text-3)'};font-weight:var(--fw-body);" title="Place of Birth: ${escapeHtml(display)}">${escapeHtml(display)}</span>
              </div>
              <input type="text" class="student-inline-input" data-id="${row.id}" data-field="birthplace" value="${escapeHtml(bp)}" placeholder="Birthplace" onclick="event.stopPropagation();">
            `;
          }
        },
        // 6. DOB (Date of Birth placed BEFORE Age per user directive)
        {
        key: 'birth_date',
        label: 'DOB',
        title: 'Date of Birth',
        sortable: true,
        align: 'center',
        width: '112px',
        minWidth: '108px',
        render: (row) => {
          const dobFormatted = formatBirthDate(row.birth_date);
          const isEmptyDob = dobFormatted === '—';
          return `
            <div class="student-cell-view" style="white-space:nowrap !important; overflow:hidden; ">
              <span style="font-size: 12px;color:${isEmptyDob ? 'var(--clr-text-3)' : 'var(--clr-text-2)'};font-weight:var(--fw-body);${isEmptyDob ? '' : 'font-variant-numeric:tabular-nums;'}white-space:nowrap !important;">${escapeHtml(dobFormatted)}</span>
            </div>
            <input type="date" class="student-inline-input" data-id="${row.id}" data-field="birth_date" value="${row.birth_date || ''}" onclick="event.stopPropagation();">
          `;
        }
      },
      // 6. Age (Calculated from DOB — Numbers only per user directive)
      {
        key: 'ageDisplay',
        label: 'AGE',
        sortable: true,
        align: 'center',
        width: '42px',
        minWidth: '38px',
        render: (row) => {
          if (!row.birth_date) {
            return `<span style="color:var(--clr-text-3);font-size: 12px;font-weight:var(--fw-body);">—</span>`;
          }
          return `<span class="col-ageDisplay" style="color:var(--clr-text-2);font-size: 12px;font-weight:var(--fw-body);font-variant-numeric:tabular-nums;">${row.ageDisplay}</span>`;
        }
      },
      // 7. Religion (Agama — Placed between Age and Education in DEMOGRAPHIC group)
      {
        key: 'religion',
        label: 'RELIGION',
        title: 'Religion',
        sortable: true,
        align: 'center',
        width: '96px',
        minWidth: '88px',
        render: (row) => {
          const relVal = (row.religion || '').trim();
          const relOpts = ['Islam', 'Christian', 'Catholic', 'Hindu', 'Buddhist', 'Confucian'];
          const optionsHtml = relOpts.map(opt => `<option value="${opt}" ${relVal.toLowerCase() === opt.toLowerCase() ? 'selected' : ''}>${opt}</option>`).join('');
          return `
            <div class="student-cell-view" title="${escapeHtml(relVal || '—')}">
              <span style="font-size: 12px;font-weight:var(--fw-body);color:${relVal ? 'var(--clr-text-2)' : 'var(--clr-text-3)'};">${escapeHtml(relVal || '—')}</span>
            </div>
            <select class="student-inline-select text-center" data-id="${row.id}" data-field="religion" onclick="event.stopPropagation();">
              <option value="" ${!relVal ? 'selected' : ''}>—</option>
              ${optionsHtml}
            </select>
          `;
        }
      },
      // 8. Education (Last Degree / School — Placed directly after Religion per user directive)
      {
        key: 'education',
        label: 'EDUCATION',
        className: 'col-wrap super-hdr-divider',
        sortable: true,
        align: 'center',
        width: '165px',
        minWidth: '160px',
        render: (row) => {
          const eduStr = formatLastEducation(row.education);
          const eduOptionsHtml = EDUCATION_OPTIONS.map(opt => {
            const isSel = (eduStr.toLowerCase() === opt.label.toLowerCase()) ||
                          ((typeof row.education === 'string') && row.education.toLowerCase() === opt.value);
            return `<option value="${opt.label}" ${isSel ? 'selected' : ''}>${opt.label}</option>`;
          }).join('');

          return `
            <div class="student-cell-view" title="${escapeHtml(eduStr)}">
              <span style="font-size: 12px;font-weight:var(--fw-body);color:${eduStr === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)'};">${escapeHtml(eduStr)}</span>
            </div>
            <select class="student-inline-select text-center student-education-select" data-id="${row.id}" data-field="education" onclick="event.stopPropagation();">
              <option value="" ${eduStr === '—' ? 'selected' : ''} disabled>Select Education</option>
              ${eduOptionsHtml}
            </select>
          `;
        }
      },
      // 8. Village (Alamat: Desa / Kelurahan — Under ADDRESS category, Auto-Wrap)
      {
        key: 'village',
        label: 'VILLAGE',
        title: 'Village',
        className: 'col-wrap',
        sortable: true,
        align: 'left',
        minWidth: '110px',
        render: (row) => {
          const rawCity = (row.city || '').trim();
          const rawDist = (row.district || '').trim();
          const rawVillage = (row.village || '').trim();
          const displayVillage = (rawVillage && rawVillage !== '—') ? formatVillageName(rawVillage) : '—';

          const villagesList = (rawCity && rawCity !== '—' && rawDist && rawDist !== '—') ? getVillagesForDistrict(rawCity, rawDist) : [];
          const villageOptionsHtml = (villagesList && villagesList.length > 0)
            ? `<option value="" ${!rawVillage ? 'selected' : ''}>—</option>` + villagesList.map(v => {
                const isSel = formatVillageName(v).toLowerCase() === displayVillage.toLowerCase();
                return `<option value="${v}" ${isSel ? 'selected' : ''}>${escapeHtml(formatVillageName(v))}</option>`;
              }).join('')
            : `<option value="${rawVillage || ''}" selected>${escapeHtml(displayVillage)}</option>`;

          return `
            <div class="student-cell-view" title="${escapeHtml(displayVillage)}">
              <span style="font-size: 12px;font-weight:var(--fw-body);color:${displayVillage === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)'};white-space:nowrap;">${escapeHtml(displayVillage)}</span>
            </div>
            <select class="student-inline-select text-center student-village-select" data-id="${row.id}" data-field="village" onclick="event.stopPropagation();">
              ${villageOptionsHtml}
            </select>
          `;
        }
      },
      // 9. District (Alamat: Kecamatan — Under ADDRESS category, Auto-Wrap)
      {
        key: 'district',
        label: 'DISTRICT',
        title: 'District',
        className: 'col-wrap',
        sortable: true,
        align: 'left',
        minWidth: '110px',
        render: (row) => {
          const rawCity = (row.city || '').trim();
          const rawDistrict = (row.district || '').trim();
          const displayDistrict = (rawDistrict && rawDistrict !== '—') ? formatDistrictName(rawDistrict) : '—';

          const districtsList = (rawCity && rawCity !== '—') ? getDistrictsForCity(rawCity) : [];
          const districtOptionsHtml = (districtsList && districtsList.length > 0)
            ? `<option value="" ${!rawDistrict ? 'selected' : ''}>—</option>` + districtsList.map(d => {
                const isSel = formatDistrictName(d).toLowerCase() === displayDistrict.toLowerCase();
                return `<option value="${d}" ${isSel ? 'selected' : ''}>${escapeHtml(formatDistrictName(d))}</option>`;
              }).join('')
            : `<option value="${rawDistrict || ''}" selected>${escapeHtml(displayDistrict)}</option>`;

          return `
            <div class="student-cell-view" title="${escapeHtml(displayDistrict)}">
              <span style="font-size: 12px;font-weight:var(--fw-body);color:${displayDistrict === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)'};white-space:nowrap;">${escapeHtml(displayDistrict)}</span>
            </div>
            <select class="student-inline-select text-center student-district-select" data-id="${row.id}" data-field="district" onclick="event.stopPropagation();">
              ${districtOptionsHtml}
            </select>
          `;
        }
      },
      // 10. Regency (Alamat: Kota / Kabupaten — Under ADDRESS category)
      {
        key: 'city',
        label: 'REGENCY',
        title: 'Regency',
        sortable: true,
        align: 'left',
        width: '150px',
        minWidth: '150px',
        render: (row) => {
          const rawCity = (row.city || '').trim();
          const displayCity = (rawCity && rawCity !== '—') ? formatCityDistrict(rawCity) : '—';

          const rawProv = (row.province || '').trim();
          let canonicalProv = rawProv || 'Nusa Tenggara Barat';
          if (typeof PROVINCE_DISPLAY_MAP !== 'undefined') {
            for (const [fullName, shortName] of Object.entries(PROVINCE_DISPLAY_MAP)) {
              if (rawProv.toLowerCase() === shortName.toLowerCase() || rawProv.toLowerCase() === fullName.toLowerCase()) {
                canonicalProv = fullName;
                break;
              }
            }
          }
          const citiesList = (typeof INDONESIA_REGIONS !== 'undefined' && INDONESIA_REGIONS[canonicalProv])
            ? INDONESIA_REGIONS[canonicalProv]
            : (typeof INDONESIA_REGIONS !== 'undefined' && INDONESIA_REGIONS['Nusa Tenggara Barat'] ? INDONESIA_REGIONS['Nusa Tenggara Barat'] : []);

          const cityOptionsHtml = citiesList.map(c => {
            const isSel = (rawCity.toLowerCase() === c.toLowerCase()) ||
                          (displayCity.toLowerCase() === formatCityDistrict(c).toLowerCase());
            return `<option value="${c}" ${isSel ? 'selected' : ''}>${escapeHtml(formatCityDistrict(c))}</option>`;
          }).join('');

          return `
            <div class="student-cell-view" title="${escapeHtml(displayCity)}">
              <span style="font-size: 12px;font-weight:var(--fw-body);color:${displayCity === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)'};white-space:nowrap;">${escapeHtml(displayCity)}</span>
            </div>
            <select class="student-inline-select text-center student-city-select" data-id="${row.id}" data-field="city" onclick="event.stopPropagation();">
              <option value="" ${!rawCity ? 'selected' : ''} disabled>Select Regency</option>
              ${cityOptionsHtml}
            </select>
          `;
        }
      },
      // 9. Province (Alamat: Provinsi — single-line clean display)
      {
        key: 'province',
        label: 'PROVINCE',
        className: 'super-hdr-divider',
        sortable: true,
        align: 'left',
        width: '180px',
        minWidth: '160px',
        render: (row) => {
          const rawProv = (row.province || '').trim();
          const displayVal = (rawProv && rawProv !== '—') ? formatProvinceName(rawProv) : '—';
          const provKeys = (typeof INDONESIA_REGIONS !== 'undefined')
            ? Object.keys(INDONESIA_REGIONS).sort((a, b) => a.localeCompare(b, 'en'))
            : [];

          const provOptionsHtml = provKeys.map(p => {
            const shortName = (typeof PROVINCE_DISPLAY_MAP !== 'undefined' && PROVINCE_DISPLAY_MAP[p]) ? PROVINCE_DISPLAY_MAP[p] : p;
            const isSel = (rawProv.toLowerCase() === p.toLowerCase()) ||
                          (rawProv.toLowerCase() === shortName.toLowerCase());
            const labelText = shortName !== p ? `${shortName} (${p})` : p;
            return `<option value="${p}" ${isSel ? 'selected' : ''}>${escapeHtml(labelText)}</option>`;
          }).join('');

          return `
            <div class="student-cell-view" title="${escapeHtml(displayVal)}">
              <span style="font-size: 12px;font-weight:var(--fw-body);color:${displayVal === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)'};white-space:nowrap;">${escapeHtml(displayVal)}</span>
            </div>
            <select class="student-inline-select text-center student-province-select" data-id="${row.id}" data-field="province" onclick="event.stopPropagation();">
              <option value="" ${!rawProv ? 'selected' : ''} disabled>Select Province</option>
              ${provOptionsHtml}
            </select>
          `;
        }
      }
    ] : []),
    // Alumni Final Grades (1st, 2nd, 3rd Step + Final Score)
    ...(isAlumniGradesView ? getAlumniFinalGradesColDefs() : []),
    // Final Exam Columns
    ...(isFinalExamView ? getFinalExamColDefs() : []),
    // Certificate & 5-Component Predicates Columns
    ...(isCertificateView ? getCertificateColDefs() : []),
    // Camp Raport Columns (1st, 2nd, 3rd Step)
    ...((!isFinalExamView && !isCertificateView && isCampProgram && isRaportView) ? getCampRaportColDefs(window._raportPage || 1) : []),
    // Non-Camp Dynamic Per-Class Columns (Raport View Only: 4 Theme Exams per active class)
    ...((!isFinalExamView && !isCertificateView && !isCampProgram && isRaportView) ? (perClassColDefs.length > 0 ? perClassColDefs : [
      {
        key: 'completedTests',
        label: 'COMPLETED',
        shortLabel: 'PASSED',
        microLabel: 'PASS',
        sortable: true,
        align: 'center',
        width: '80px',
        render: (row) => `
          <div class="fw-700" style="font-size:12px;color:var(--clr-text-1);">
            ${row.completedTests}
          </div>
        `
      },
      {
        key: 'totalAssigned',
        label: 'ASSIGNED',
        className: 'super-hdr-divider',
        sortable: true,
        align: 'center',
        width: '80px',
        render: (row) => `
          <div class="fw-600 text-muted" style="font-size: 12px;">
            ${row.totalAssigned}
          </div>
        `
      }
    ]) : []),
    // Non-Camp Overall Performance Columns (Raport View Only)
    ...((!isFinalExamView && !isCertificateView && !isCampProgram && isRaportView) ? [
      {
        key: 'completionPct',
        label: 'DONE',
        shortLabel: 'DONE',
        microLabel: 'DONE',
        sortable: true,
        align: 'center',
        width: '74px',
        minWidth: '65px',
        render: (row) => {
          const pct = Math.round(Number(row.completionPct || 0));
          const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct) : 'var(--quad-c)';
          return `<div style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Completion Rate: ${pct}%">${pct}%</div>`;
        }
      },
      {
        key: 'totalEarnedScore',
        label: 'PTS',
        shortLabel: 'PTS',
        microLabel: 'PTS',
        sortable: true,
        align: 'center',
        width: '74px',
        minWidth: '65px',
        render: (row) => {
          const rawPts = Number(row.totalEarnedScore || 0);
          const pts = Math.round(rawPts);
          const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(row.overallPct >= 0 ? row.overallPct : 0) : 'var(--quad-c)';
          return `<div style="font-size:12px;font-weight:var(--fw-strong);color:${color} !important;font-variant-numeric:tabular-nums;" title="Total Points: ${pts} pts">${pts}</div>`;
        }
      },
      {
        key: 'globalGrade',
        label: 'GRD',
        shortLabel: 'GRD',
        microLabel: 'GRD',
        className: 'super-hdr-divider',
        sortable: true,
        align: 'center',
        width: '65px',
        minWidth: '55px',
        render: (row) => {
          const grd = row.globalGrade || '—';
          const isPending = grd === '—' || !row.overallColor;
          const color = isPending ? '#64748b' : row.overallColor;
          return `
            <div style="display:flex;align-items:center;justify-content:center;">
              <span class="grade-circle" style="background:transparent;color:${color};font-weight:var(--fw-title);font-size:12px;display:inline-flex;align-items:center;justify-content:center;" title="Overall Grade: ${grd}">${grd}</span>
            </div>
          `;
        }
      }
    ] : []),
      // 12. Security Group: PHONE (WhatsApp), PIN (Students Data Only) & STATUS
      ...((!isRaportView && !isFinalExamView && !isCertificateView && !isAlumniGradesView) ? [{
        key: 'phone',
        label: 'PHONE',
        shortLabel: 'PHN',
        microLabel: 'PHN',
        sortable: true,
        align: 'center',
        width: '124px',
        minWidth: '116px',
        render: (row) => {
          const rawVal = String(row.phone || '').trim();
          const digits = rawVal.replace(/\D/g, '');
          const waDigits = digits ? (digits.startsWith('0') ? `62${digits.slice(1)}` : digits) : '';
          const hasPhone = Boolean(waDigits && rawVal !== '—');
          const displayVal = hasPhone ? waDigits : '—';
          const viewHtml = hasPhone
            ? `<a href="https://wa.me/${waDigits}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" class="student-wa-link" style="font-family:var(--fm-font-sans, 'Inter', sans-serif);font-size:12px;font-weight:var(--fw-strong);color:var(--grade-a);text-decoration:none;white-space:nowrap;font-variant-numeric:tabular-nums;" title="Open WhatsApp chat: ${escapeHtml(waDigits)}">${escapeHtml(displayVal)}</a>`
            : `<span style="font-size:12px;font-weight:var(--fw-body);color:var(--clr-text-3);" title="No phone number">—</span>`;
          return `
            <div class="student-cell-view" style="display:flex; align-items:center; justify-content:center; width:100%; height:100%;">
              ${viewHtml}
            </div>
            <input type="tel"
              class="student-inline-input student-inline-phone-input text-center"
              data-id="${row.id}"
              data-field="phone"
              value="${escapeHtml(hasPhone ? waDigits : '')}"
              placeholder="628..."
              maxlength="20"
              inputmode="tel"
              onclick="event.stopPropagation();"
              style="text-align:center !important; font-family:var(--fm-font-sans, 'Inter', sans-serif) !important; font-size:12px; font-weight:var(--fw-body); width:100%; box-sizing:border-box;">
          `;
        }
      }, {
        key: 'pin',
        label: 'PIN',
        shortLabel: 'PIN',
        microLabel: 'PIN',
        sortable: true,
        align: 'center',
        width: '68px',
        minWidth: '64px',
        minWidth: '50px',
        render: (row) => {
          const rawPin = row.pin || row.pinDisplay || '';
          const hasPin = rawPin && rawPin !== '——';
          const displayPin = hasPin ? rawPin : '——';
          const pinColor = hasPin ? 'var(--clr-text-1, #141414)' : 'var(--clr-text-3)';
          const valPin = hasPin ? rawPin : '';
          return `
            <div class="student-cell-view" style="display:flex; align-items:center; justify-content:center; width:100%; height:100%;">
              <span style="font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size:12px; font-weight:var(--fw-strong); color:${pinColor}; letter-spacing:0.08em; font-variant-numeric:tabular-nums;" title="Student Personal PIN: ${escapeHtml(displayPin)}">
                ${escapeHtml(displayPin)}
              </span>
            </div>
            <input type="text"
              class="student-inline-input student-inline-pin-input text-center"
              data-id="${row.id}"
              data-field="pin"
              value="${escapeHtml(valPin)}"
              placeholder="1234"
              maxlength="10"
              inputmode="numeric"
              onclick="event.stopPropagation();"
              style="text-align:center !important; font-family: var(--fm-font-sans, 'Inter', sans-serif) !important; font-size:12px; font-weight:var(--fw-body); letter-spacing:0.08em; width:100%; box-sizing:border-box;">
          `;
        }
      }] : []),
      // Status
      {
        key: 'program_status',
        label: 'STATUS',
        shortLabel: 'STS',
        microLabel: 'STS',
        className: 'super-hdr-divider',
        sortable: true,
        align: 'center',
        width: '96px',
        minWidth: '92px',
        render: (row) => {
          const isInactive = ((row._raw || row).is_active === false) || ((row.program_status || '').toUpperCase() === 'INACTIVE') || ((row.program_status || '').toUpperCase() === 'HOLD');
          const rawStatus = (row.program_status || 'ACTIVE').toUpperCase();
          const isLvlX = row.isAlumni || row.studentLevelNum === 99 || row.levelName === 'X' || (row.levelName && row.levelName.toLowerCase() === 'alumni') || isAlumniPanel;
          let currentStatus = 'active';
          let label = 'Active';
          let color = 'var(--clr-text-1, #141414)';

          if (isLvlX || rawStatus === 'ALUMNI' || rawStatus === 'COMPLETED' || rawStatus === 'GRADUATED') {
            currentStatus = 'alumni';
            label = 'Alumni';
            color = 'var(--alumni-tag-color, var(--bev-purple, #6b21a8))';
          } else if (isInactive) {
            currentStatus = 'inactive';
            label = 'Inactive';
            color = 'var(--grade-e)'; // Strictly RED (Grade E SSOT), never white or slate!
          } else {
            currentStatus = 'active';
            label = 'Active';
            color = 'var(--clr-text-1, #141414)';
          }

          const curNum = parseInt(row.studentLevelNum != null ? row.studentLevelNum : 1, 10);
          const canAlumni = curNum >= 3 || currentStatus === 'alumni' || isLvlX;
          const canDelete = currentStatus === 'inactive';

          let statusOptionsHtml = `
            <option value="active" style="color:var(--clr-text-1, #141414);" ${currentStatus === 'active' ? 'selected' : ''}>Active</option>
            <option value="inactive" style="color:var(--grade-e);" ${currentStatus === 'inactive' ? 'selected' : ''}>Inactive</option>
            <option value="transfer" style="color:var(--primary-tactical);font-weight:var(--fw-strong);">⇄ Transfer Batch...</option>
          `;
          if (canAlumni) {
            statusOptionsHtml += `<option value="alumni" style="color:var(--alumni-tag-color, #a855f7);" ${currentStatus === 'alumni' ? 'selected' : ''}>Alumni</option>`;
          }
          if (canDelete) {
            statusOptionsHtml += `<option value="delete" style="color:var(--grade-e);font-weight:var(--fw-strong);">Delete</option>`;
          }

          // Active and fully eligible for promotion: Render interactive STEP UP / LEVEL UP button
          if (currentStatus === 'active' && row.isEligibleNext && !isLvlX && row.studentLevelNum !== 0) {
            const isGrad = curNum >= 3;
            const targetTitle = isGrad ? 'Graduate to ALUMNI (Level X)' : (isCampProgram ? `Promote to Step ${curNum + 1}` : `Promote to Level ${curNum + 1}`);
            return `
              <div class="student-cell-view" style="display:flex;align-items:center;justify-content:center;">
                <button type="button" class="btn-level-up-cell" onclick="event.stopPropagation(); window.promoteStudentNextLevel('${row.id}');"
                  title="${escapeHtml(targetTitle)}">
                  ${getSvgIcon('chevrons-up', 12)} ${isCampProgram ? 'STEP UP' : 'LEVEL UP'}
                </button>
              </div>
              <select class="student-inline-select student-status-select" data-id="${row.id}" data-name="${escapeHtml(row.displayName || row.name || 'Student')}" data-prev-status="${currentStatus}" data-level-num="${curNum}" data-field="program_status" onclick="event.stopPropagation();">
                ${statusOptionsHtml}
              </select>
            `;
          }

          let statusTitle = `Status: ${label}`;
          if (currentStatus === 'active' && !row.isEligibleNext && !isLvlX) {
            const missingList = Array.isArray(row.missingOrFailedExams) ? row.missingOrFailedExams : [];
            const isDebtOnlyBlock = curNum === 3 && row.isBlockedByDebt && (row.finesDebt || 0) > 0 && missingList.length === 0;
            if (isDebtOnlyBlock) {
              color = 'var(--grade-d, #f47c2d)';
              statusTitle = `STEP UP Blocked: Unpaid English Area Fine (Rp ${Number(row.finesDebt).toLocaleString('id-ID')})`;
            } else if (missingList.length > 0) {
              const debtNote = (curNum === 3 && row.isBlockedByDebt && (row.finesDebt || 0) > 0)
                ? ` | Unpaid Fine: Rp ${Number(row.finesDebt).toLocaleString('id-ID')}`
                : '';
              statusTitle = `Pending: ${missingList.join(' | ')}${debtNote}`;
            } else if (curNum === 3 && row.isBlockedByDebt && (row.finesDebt || 0) > 0) {
              color = 'var(--grade-d, #f47c2d)';
              statusTitle = `STEP UP Blocked: Unpaid English Area Fine (Rp ${Number(row.finesDebt).toLocaleString('id-ID')})`;
            }
          }

          return `
            <div class="student-cell-view" title="${escapeHtml(statusTitle)}">
              <span style="color:${color};font-size: 12px;font-weight:var(--fw-strong);">${label}</span>
            </div>
            <select class="student-inline-select student-status-select" data-id="${row.id}" data-name="${escapeHtml(row.displayName || row.name || 'Student')}" data-prev-status="${currentStatus}" data-level-num="${curNum}" data-field="program_status" onclick="event.stopPropagation();">
              ${statusOptionsHtml}
            </select>
          `;
        }
      },
      ...(isAlumniGradesView ? [{
        key: 'final_suggestion',
        label: 'SUG',
        shortLabel: 'SUG',
        microLabel: 'SUG',
        subSubLabel: ' ',
        headerTitle: 'Graduation Recommendation (Repeat / No Repeat)',
        className: 'super-hdr-divider',
        sortable: true,
        align: 'center',
        width: '96px',
        minWidth: '90px',
        render: (row) => {
          const sug = row.final_suggestion || 'No Repeat';
          const isRepeat = sug === 'Repeat';
          const clr = isRepeat ? 'var(--grade-d, #f47c2d)' : 'var(--grade-a, #22c55e)';
          const noteTip = row.finalExamNotes ? ` (${escapeHtml(row.finalExamNotes)})` : '';
          return `<div style="display:flex;align-items:center;justify-content:center;white-space:nowrap;"><span style="font-size:12px;font-weight:var(--fw-strong);color:${clr} !important;" title="Suggestion: ${sug}${noteTip}">${sug}</span></div>`;
        }
      }] : [])
    ]
  });

  // Mount Dynamic Row Height (40–200px zero-gap) & Square Proportional PIC, then Column Sizing
  const stuTable = gridContainer.querySelector('table');
  if (stuTable && typeof window.bindDynamicRowMatrix === 'function') {
    window.bindDynamicRowMatrix(gridContainer, stuTable, { minRowH: 40, maxRowH: 200, picAspect: 0.75 });
  }
  if (stuTable && typeof window.autoSizeTableColumns === 'function') {
    requestAnimationFrame(() => window.autoSizeTableColumns(stuTable));
  } else if (stuTable && typeof window.initColumnResize === 'function') {
    window.initColumnResize(stuTable, 'topscore_col_widths_student_roster_grid');
  }

  // Hydrate visible student photos from IndexedDB cache (0-egress on repeat visits)
  let _photoHydrateTimer = null;
  const schedulePhotoHydration = () => {
    clearTimeout(_photoHydrateTimer);
    _photoHydrateTimer = setTimeout(() => {
      hydrateVisibleStudentPhotos(gridContainer, filteredGridData);
    }, 40);
  };
  schedulePhotoHydration();
  const _photoObserver = new MutationObserver(() => schedulePhotoHydration());
  _photoObserver.observe(gridContainer, { childList: true, subtree: true });

  // Attach Inline Editing Auto-Save Listeners
  gridContainer.addEventListener('change', async (e) => {
    const target = e.target;

    // Raport View Direct Inline Score Edit
    if (target.matches('.student-inline-score-input')) {
      const studentId = target.dataset.studentId;
      const classId = target.dataset.classId;
      const testId = target.dataset.testId;
      const totalQ = Number(target.dataset.totalQ) || 120;
      const themeCode = target.dataset.themeCode;
      const valStr = (target.value || '').trim();

      if (!studentId || !testId || !classId) return;

      const cell = target.closest('td');

      if (valStr === '') {
        return;
      }

      const valNum = Number(valStr);
      if (isNaN(valNum)) {
        showToast('Please enter a valid numeric score.', 'warning');
        return;
      }

      const clampedPts = Math.round(Math.max(0, Math.min(totalQ, valNum)));
      const pct = totalQ > 0 ? Math.round((clampedPts / totalQ) * 100) : 0;
      const grade = typeof calculateGrade === 'function' ? calculateGrade(pct) : (typeof getGrade === 'function' ? getGrade(pct) : 'C');

      target.value = clampedPts;

      try {
        if (typeof showLoading === 'function') showLoading('Saving score...');
        await adminApplyForgiven({
          classId,
          studentIds: [studentId],
          testActions: [{
            testId,
            action: 'manual',
            percentage: pct,
            score: clampedPts,
            grade
          }],
          forgivenBy: 'Mr. Top',
          reason: 'Student Raport Direct Inline Edit'
        });

        if (typeof clearAdminCache === 'function') clearAdminCache('attempts');

        // Visual feedback: green cell highlight
        if (cell) {
          const origBg = cell.style.background;
          cell.style.background = 'rgba(34, 197, 94, 0.25)';
          setTimeout(() => { cell.style.background = origBg; }, 600);

          const color = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct) : '#cccccc';
          const viewSpan = cell.querySelector('.student-cell-view span');
          if (viewSpan) {
            viewSpan.textContent = clampedPts;
            viewSpan.style.color = color;
            viewSpan.className = '';
          }
        }

        // Update in-memory row data
        const s = filteredGridData.find(x => x.id === studentId);
        if (s && s.perClassFinal) {
          const cs = s.perClassFinal.get(classId);
          if (cs) {
            if (themeCode) {
              cs.themes[themeCode] = clampedPts;
              cs.themeScores[themeCode] = pct;
            } else if (cs.testScores) {
              cs.testScores.set(testId, { pts: clampedPts, pct, maxQ: totalQ });
            }
          }
        }

        showToast(`Score saved: ${clampedPts} pts (${pct}%)`, 'success', 2500);
      } catch (err) {
        console.error('Save inline score error:', err);
        showToast('Failed to save score: ' + (err.message || err), 'error');
      } finally {
        if (typeof hideLoading === 'function') hideLoading();
      }
      return;
    }

    // Camp Academic Direct Inline Score Edit (Storytelling, Grammar, 4th Subject, Speaking)
    if (target.matches('.student-inline-academic-input')) {
      const studentId = target.dataset.studentId;
      const batchId = target.dataset.batchId;
      const stepLevel = parseInt(target.dataset.step, 10);
      const subjectCode = target.dataset.subject;
      const examType = target.dataset.type || 'PERIODIC_EXAM';
      const examKey = target.dataset.key;
      const targetScore = parseFloat(target.dataset.target) || 100;
      const valStr = (target.value || '').trim();

      if (!studentId || !stepLevel || !subjectCode || !examKey) return;
      const cell = target.closest('td');

      let rawScore = null;
      let percentage = null;
      let grade = null;

      if (valStr !== '') {
        const num = parseFloat(valStr);
        if (isNaN(num)) {
          showToast('Please enter a valid numeric score.', 'warning');
          return;
        }
        rawScore = Math.max(0, Math.min(targetScore, num));
        percentage = targetScore > 0 ? Math.round((rawScore / targetScore) * 100 * 100) / 100 : 0;
        grade = typeof calculateGrade === 'function' ? calculateGrade(percentage) : (percentage >= 80 ? 'A' : (percentage >= 60 ? 'C' : 'E'));
        target.value = rawScore;
      }

      try {
        const stuObj = filteredGridData.find(x => x.id === studentId);
        const instCode = String(stuObj?.instName || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
        const subjPrefix = subjectCode.includes('STORY') ? 'Story' : (subjectCode.includes('GRAMMAR') ? 'Grammar' : (subjectCode.includes('SPEAK') ? 'Speaking' : (subjectCode.includes('GFS') ? 'GFS' : (subjectCode.includes('PRON') ? 'Pronunciation' : (subjectCode.includes('VOCAB') ? 'Vocab' : (subjectCode.includes('BASIC') ? 'Basic' : subjectCode))))));
        const sheetSlot = examKey === 'W1' || examKey === 'U1' ? 'EX1'
          : examKey === 'W2' || examKey === 'U2' ? 'EX2'
          : examKey === 'W3' || examKey === 'U3' ? 'EX3'
          : examKey === 'W4' ? 'EX4'
          : examKey;
        const colLabel = `${subjPrefix} ${sheetSlot}`;

        const payload = {
          student_id: studentId,
          batch_id: batchId || window._filterBatchId,
          step_level: stepLevel,
          subject_code: subjectCode,
          exam_type: examType,
          exam_key: examKey,
          raw_score: rawScore,
          target_score: targetScore,
          percentage: percentage,
          grade: grade,
          updated_at: new Date().toISOString()
        };

        const sb = await getSupabase();
        const [sbSaveRes, saveRes] = await Promise.all([
          rawScore == null
            ? deleteAcademicAssessmentFromSupabase(sb, {
                studentId,
                stepLevel,
                subjectCode,
                assessmentKey: examKey
              })
            : upsertAcademicAssessmentToSupabase(sb, {
                studentId,
                batchId: batchId || window._filterBatchId || stuObj?.batch_id,
                stepLevel,
                subjectCode,
                assessmentKey: examKey,
                rawScore,
                targetScore,
                percentage,
                grade
              }),
          rawScore == null
            ? syncToSheets('deleteGrade', {
                institution: instCode,
                program: stuObj?.progName || (instCode === 'CEC' ? 'Camp' : 'General'),
                batch: stuObj?.batchName || '',
                stepLevel: Number(stepLevel || 1),
                student_id: studentId,
                subject_code: subjectCode,
                exam_key: examKey,
                field: colLabel
              })
            : syncToSheets('upsertGrades', {
                institution: instCode,
                stepLevel: Number(stepLevel || 1),
                subjectCode,
                rows: [{
                  student_id: studentId,
                  batch: stuObj?.batchName || '',
                  level: stepLevel,
                  name: stuObj?.name || '',
                  program: stuObj?.progName || '',
                  fields: { [colLabel]: rawScore }
                }]
              })
        ]);

        if ((!saveRes || saveRes.ok === false) && !sbSaveRes?.ok) {
          showToast('Failed to save score: ' + (saveRes?.error || sbSaveRes?.error || 'Unknown error'), 'error');
          return;
        }

        // Visual feedback: green cell highlight
        if (cell) {
          const origBg = cell.style.background;
          cell.style.background = 'rgba(34, 197, 94, 0.25)';
          setTimeout(() => { cell.style.background = origBg; }, 600);
          const viewSpan = cell.querySelector('.student-cell-view span');
          if (viewSpan) {
            viewSpan.textContent = rawScore != null ? rawScore : '—';
            viewSpan.style.color = percentage != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(percentage) : 'var(--clr-text-3)';
          }
        }

        // Update in-memory row data
        const s = filteredGridData.find(x => x.id === studentId);
        if (s) {
          if (!s.academicMap) s.academicMap = new Map();
          const normKey = examKey === 'W1' || examKey === 'U1' ? 'EX1'
            : examKey === 'W2' || examKey === 'U2' ? 'EX2'
            : examKey === 'W3' || examKey === 'U3' ? 'EX3'
            : examKey === 'W4' ? 'EX4' : examKey;
          const mapKey = `${stepLevel}:${subjectCode}:${normKey}`;
          s.academicMap.set(mapKey, payload);

          // Re-calculate step summary for this student
          const sum = s.stepSummaries?.[stepLevel];
          if (sum) {
            if (subjectCode === 'VOCABULARY') {
              const vocabKeys = ['EX1', 'EX2', 'EX3', 'EX4'].map(k => s.academicMap.get(`${stepLevel}:VOCABULARY:${k}`)).filter(x => x?.percentage != null);
              sum.naVocab = vocabKeys.length > 0 ? Math.round((vocabKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / vocabKeys.length) * 100) / 100 : null;
            } else if (subjectCode === 'STORYTELLING') {
              const storyKeys = ['EX1', 'EX2', 'EX3', 'EX4'].map(k => s.academicMap.get(`${stepLevel}:STORYTELLING:${k}`)).filter(x => x?.percentage != null);
              sum.naStory = storyKeys.length > 0 ? Math.round((storyKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / storyKeys.length) * 100) / 100 : null;
            } else if (subjectCode === 'GRAMMAR') {
              const gramKeys = ['EX1', 'EX2'].map(k => s.academicMap.get(`${stepLevel}:GRAMMAR:${k}`)).filter(x => x?.percentage != null);
              sum.naGram = gramKeys.length > 0 ? Math.round((gramKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / gramKeys.length) * 100) / 100 : null;
            } else if (subjectCode === 'BASIC') {
              const ex2Obj = s.academicMap.get(`${stepLevel}:BASIC:EX2`);
              sum.naFourth = ex2Obj?.percentage != null ? Math.round(Number(ex2Obj.percentage) * 100) / 100 : null;
            } else if (['GFS', 'PRONUNCIATION'].includes(subjectCode)) {
              const fourthKeys = ['EX1', 'EX2'].map(k => s.academicMap.get(`${stepLevel}:${subjectCode}:${k}`)).filter(x => x?.percentage != null);
              sum.naFourth = fourthKeys.length > 0 ? Math.round((fourthKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / fourthKeys.length) * 100) / 100 : null;
            } else if (subjectCode === 'SPEAKING') {
              const spkSubKeys = stepLevel === 1 ? ['EX1', 'EX2', 'PRACTICE'] : (stepLevel === 2 ? ['EX1', 'EX2'] : ['EX1', 'EX2', 'EX3']);
              const speakKeys = spkSubKeys.map(k => s.academicMap.get(`${stepLevel}:SPEAKING:${k}`)).filter(x => x?.percentage != null);
              sum.naSpeak = speakKeys.length > 0 ? Math.round((speakKeys.reduce((acc, x) => acc + Number(x.percentage), 0) / speakKeys.length) * 100) / 100 : null;
            }
            const validNAs = (stepLevel === 3 ? [sum.naVocab, sum.naStory, sum.naGram, sum.naFourth, sum.naSpeak] : [sum.naVocab, sum.naStory, sum.naGram, sum.naSpeak]).filter(v => typeof v === 'number');
            sum.stepAvg = validNAs.length > 0 ? Math.round((validNAs.reduce((a, b) => a + b, 0) / validNAs.length) * 100) / 100 : null;
            sum.predicate = sum.stepAvg != null ? getCertificatePredicate(sum.stepAvg) : '—';

            // Also update the row in grid if rendered
            const tr = cell?.closest('tr');
            if (tr) {
              const subjKeyShort = subjectCode === 'VOCABULARY' ? 'vcb'
                : subjectCode === 'STORYTELLING' ? 'stt'
                : subjectCode === 'GRAMMAR' ? 'grm'
                : subjectCode === 'SPEAKING' ? 'spk'
                : 'fourth';
              const naSubjCell = tr.querySelector(`td[data-col-key="_camp_${subjKeyShort}_${stepLevel}_na"] .student-cell-view span`);
              const naVal = subjectCode === 'VOCABULARY' ? sum.naVocab
                : subjectCode === 'STORYTELLING' ? sum.naStory
                : subjectCode === 'GRAMMAR' ? sum.naGram
                : subjectCode === 'SPEAKING' ? sum.naSpeak
                : sum.naFourth;
              if (naSubjCell) {
                naSubjCell.textContent = naVal != null ? Math.round(naVal) : '—';
                naSubjCell.style.color = naVal != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(naVal) : 'var(--clr-text-3)';
              }
              const avgCell = tr.querySelector(`td[data-col-key="_camp_sum_${stepLevel}_avg"] .student-cell-view span`);
              if (avgCell) {
                avgCell.textContent = sum.stepAvg != null ? Math.round(sum.stepAvg) : '—';
                avgCell.style.color = sum.stepAvg != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(sum.stepAvg) : 'var(--clr-text-3)';
              }
              const grdCell = tr.querySelector(`td[data-col-key="_camp_sum_${stepLevel}_grd"] .student-cell-view span`);
              if (grdCell) {
                grdCell.textContent = sum.stepAvg != null && typeof calculateGrade === 'function' ? calculateGrade(sum.stepAvg) : '—';
                grdCell.style.color = sum.stepAvg != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(sum.stepAvg) : 'var(--clr-text-3)';
              }
              const prdCell = tr.querySelector(`td[data-col-key="_camp_sum_${stepLevel}_prd"] .student-cell-view span`);
              if (prdCell) {
                prdCell.textContent = sum.predicate || '—';
                prdCell.style.color = sum.stepAvg != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(sum.stepAvg) : '#94a3b8';
              }
            }
          }
        }

        showToast(`Saved: ${rawScore != null ? rawScore : '—'} (${percentage != null ? Math.round(percentage) + '%' : '—'})`, 'success', 2000);
      } catch (err) {
        console.error('Inline academic edit error:', err);
        showToast('Error saving: ' + err.message, 'error');
      }
      return;
    }

    // Final Exam Direct Inline Edit
    if (target.matches('.student-inline-final-input, .student-inline-final-select')) {
      const studentId = target.dataset.studentId;
      const field = target.dataset.field;
      const valStr = (target.value || '').trim();

      if (!studentId || !field) return;
      const cell = target.closest('td');

      try {
        const sb = await getSupabase();
        if (!sb) { showToast('Database connection failed', 'error'); return; }

        const s = filteredGridData.find(x => x.id === studentId);
        const fe = s?.finalExam || { student_id: studentId, batch_id: s?.batch_id || window._filterBatchId };

        let updateVal = valStr;
        if (target.type === 'number') {
          updateVal = valStr === '' ? null : parseFloat(valStr);
        }
        fe[field] = updateVal;

        // Auto-recalculate composite fields
        const exHasScores = [fe.examiner_fluency, fe.examiner_pronunciation, fe.examiner_idea, fe.examiner_grammar].some(v => v != null && v !== '');
        const exFlu = Number(fe.examiner_fluency || 0);
        const exPrn = Number(fe.examiner_pronunciation || 0);
        const exIda = Number(fe.examiner_idea || 0);
        const exGrm = Number(fe.examiner_grammar || 0);
        const exTot = exHasScores ? Math.round((exFlu + exPrn + exIda + exGrm) * 100) / 100 : null;
        fe.examiner_total = exTot;

        const tuHasScores = [fe.tutor_fluency, fe.tutor_pronunciation, fe.tutor_grammar, fe.tutor_comprehension].some(v => v != null && v !== '');
        const tuFlu = Number(fe.tutor_fluency || 0);
        const tuPrn = Number(fe.tutor_pronunciation || 0);
        const tuGrm = Number(fe.tutor_grammar || 0);
        const tuCmp = Number(fe.tutor_comprehension || 0);
        const tuTot = tuHasScores ? Math.round((tuFlu + tuPrn + tuGrm + tuCmp) * 100) / 100 : null;
        fe.tutor_total = tuTot;

        const prcScore = (exHasScores && tuHasScores) ? Math.round(((exTot + tuTot) / 2) * 100) / 100 : null;
        const prcPrd = prcScore != null ? getCertificatePredicate(prcScore) : null;

        fe.practice_score = prcScore;
        fe.practice_predicate = prcPrd;

        // Note: Do NOT include examiner_total or tutor_total in the upsert payload (GENERATED ALWAYS AS columns in PG)
        const payload = {
          student_id: studentId,
          batch_id: fe.batch_id || window._filterBatchId,
          examiner_name: fe.examiner_name || null,
          examiner_fluency: fe.examiner_fluency != null ? Number(fe.examiner_fluency) : 0,
          examiner_pronunciation: fe.examiner_pronunciation != null ? Number(fe.examiner_pronunciation) : 0,
          examiner_idea: fe.examiner_idea != null ? Number(fe.examiner_idea) : 0,
          examiner_grammar: fe.examiner_grammar != null ? Number(fe.examiner_grammar) : 0,
          tutor_name: fe.tutor_name || null,
          tutor_fluency: fe.tutor_fluency != null ? Number(fe.tutor_fluency) : 0,
          tutor_pronunciation: fe.tutor_pronunciation != null ? Number(fe.tutor_pronunciation) : 0,
          tutor_grammar: fe.tutor_grammar != null ? Number(fe.tutor_grammar) : 0,
          tutor_comprehension: fe.tutor_comprehension != null ? Number(fe.tutor_comprehension) : 0,
          practice_score: fe.practice_score,
          practice_predicate: fe.practice_predicate,
          speaking_score: fe.speaking_score != null ? Number(fe.speaking_score) : null,
          speaking_predicate: fe.speaking_predicate || null,
          vocab_score: fe.vocab_score != null ? Number(fe.vocab_score) : null,
          vocab_predicate: fe.vocab_predicate || null,
          pronunciation_score: fe.pronunciation_score != null ? Number(fe.pronunciation_score) : null,
          pronunciation_predicate: fe.pronunciation_predicate || null,
          grammar_score: fe.grammar_score != null ? Number(fe.grammar_score) : null,
          grammar_predicate: fe.grammar_predicate || null,
          final_score: fe.final_score != null ? Number(fe.final_score) : null,
          certificate_predicate: fe.certificate_predicate || null,
          certificate_nis: fe.certificate_nis || null,
          certificate_month: fe.certificate_month || null,
          certificate_year: fe.certificate_year ? parseInt(fe.certificate_year, 10) : 2026,
          status: fe.status || 'DRAFT',
          updated_at: new Date().toISOString()
        };

        const { error } = await sb.from('student_final_examinations').upsert(payload, {
          onConflict: 'student_id'
        });

        if (error) {
          console.error('Save final exam error:', error);
          showToast('Failed to save final exam: ' + error.message, 'error');
          return;
        }

        // Visual feedback
        if (cell) {
          const origBg = cell.style.background;
          cell.style.background = 'rgba(34, 197, 94, 0.25)';
          setTimeout(() => { cell.style.background = origBg; }, 600);
          const viewSpan = cell.querySelector('.student-cell-view span');
          if (viewSpan) {
            viewSpan.textContent = updateVal != null ? updateVal : '—';
          }
        }

        // Update in-memory row data & computed cells in DOM
        if (s) {
          s.finalExam = fe;
          const tr = cell?.closest('tr');
          if (tr) {
            const exTotCell = tr.querySelector('td[data-col-key="_fe_ex_tot"] .student-cell-view span');
            if (exTotCell) {
              exTotCell.textContent = exTot != null ? Math.round(exTot) : '—';
              exTotCell.style.setProperty('color', exTot != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(exTot) : 'var(--clr-text-3)', 'important');
            }
            const tuTotCell = tr.querySelector('td[data-col-key="_fe_tu_tot"] .student-cell-view span');
            if (tuTotCell) {
              tuTotCell.textContent = tuTot != null ? Math.round(tuTot) : '—';
              tuTotCell.style.setProperty('color', tuTot != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(tuTot) : 'var(--clr-text-3)', 'important');
            }
            const prcCell = tr.querySelector('td[data-col-key="_fe_prc"] .student-cell-view span');
            if (prcCell) {
              prcCell.textContent = prcScore != null ? Math.round(prcScore * 10) / 10 : '—';
              prcCell.style.setProperty('color', prcScore != null && typeof getGradeColorByScore === 'function' ? getGradeColorByScore(prcScore) : 'var(--clr-text-3)', 'important');
            }
            const prcPrdCell = tr.querySelector('td[data-col-key="_fe_prc_prd"] .student-cell-view span');
            if (prcPrdCell) {
              prcPrdCell.textContent = prcPrd || '—';
              prcPrdCell.style.setProperty('color', prcPrd ? getCertificatePredicateColor(prcPrd) : '#94a3b8', 'important');
            }
          }
        }

        showToast('Final Exam record updated.', 'success', 2000);
      } catch (err) {
        console.error('Inline final exam edit error:', err);
        showToast('Error saving: ' + err.message, 'error');
      }
      return;
    }

    if (target.matches('.student-inline-input, .student-inline-select')) {
      const studentId = target.dataset.id;
      const field = target.dataset.field;
      let value = target.value;
      if (!studentId || !field) return;

      if (field === 'birthplace' && String(value || '').trim() && typeof window.isValidIndonesianBirthplace === 'function') {
        const bpCheck = window.isValidIndonesianBirthplace(value);
        if (!bpCheck.valid) {
          showToast(`Birthplace "${String(value).trim()}" is not in the official Indonesian city/regency/NTB registry — please verify.`, 'warning', 3500);
        }
        if (bpCheck.normalized && bpCheck.normalized !== String(value).trim()) {
          value = bpCheck.normalized;
          target.value = value;
        }
      }
      if (field === 'village' && String(value || '').trim() && typeof window.sanitizeOfficialAddress === 'function') {
        const sanitized = window.sanitizeOfficialAddress({ village: value });
        if (sanitized.village !== String(value).trim()) {
          value = sanitized.village;
          target.value = value;
          showToast('Street/gang/BTN prefixes removed — only official Village/Kelurahan name is stored.', 'info', 2500);
        }
      }
      if ((field === 'district' || field === 'city' || field === 'province') && String(value || '').trim() && typeof window.toProperPlaceCase === 'function') {
        const formatted = window.toProperPlaceCase(value);
        if (formatted !== String(value).trim()) {
          value = formatted;
          target.value = value;
        }
      }

      const cell = target.closest('td');
      const s = filteredGridData.find(x => x.id === studentId);

      // Capture original values once before any staged mutation so reverting clears pending state
      if (s && !s._origSnapshot) {
        const raw = s._raw || s;
        s._origSnapshot = {
          name: s.name || '',
          nis: s.nis || '',
          batch_id: s.batch_id || '',
          gender: s.gender || '',
          pin: (s.pin && s.pin !== '——') ? s.pin : '',
          birthplace: s.birthplace || '',
          birth_date: s.birth_date || '',
          education: s.education || '',
          province: s.province || '',
          city: s.city || '',
          district: s.district || '',
          village: s.village || '',
          level_id: s.level_id || '',
          is_active: raw.is_active !== false,
          program_status: (raw.program_status || s.program_status || 'ACTIVE').toUpperCase()
        };
      }

      const markCellPending = (td, isPending) => {
        if (!td) return;
        if (isPending) {
          td.dataset.pendingEdit = 'true';
          td.style.background = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.14)';
          td.style.boxShadow = 'inset 0 0 0 1px rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.55)';
        } else {
          delete td.dataset.pendingEdit;
          td.style.background = '';
          td.style.boxShadow = '';
        }
      };

      const stageLocalFallback = (fieldsMap) => {
        let entry = pendingStudentEdits.get(studentId);
        if (!entry) {
          entry = { updates: {}, localFallback: {}, needsRefresh: false };
          pendingStudentEdits.set(studentId, entry);
        }
        Object.entries(fieldsMap).forEach(([k, v]) => {
          const origVal = s?._origSnapshot ? (s._origSnapshot[k] ?? '') : null;
          if (origVal !== null && String(v ?? '') === String(origVal)) {
            delete entry.localFallback[k];
          } else {
            entry.localFallback[k] = v;
          }
        });
        if (Object.keys(entry.updates).length === 0 && Object.keys(entry.localFallback).length === 0) {
          pendingStudentEdits.delete(studentId);
          markCellPending(cell, false);
        } else {
          markCellPending(cell, true);
        }
        syncStudentRosterBottomInfobar();
      };

      // If address columns are known to be pending in DB, stage to local fallback (persisted on Done Editing)
      if (_dbHasAddressColumns === false && ADDRESS_FIELDS.includes(field)) {
        const trimmedVal = value.trim();
        stageLocalFallback({ [field]: trimmedVal });
        if (s) {
          s[field] = trimmedVal;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const displayVal = field === 'province' ? formatProvinceName(trimmedVal) : field === 'city' ? formatCityDistrict(trimmedVal) : field === 'district' ? formatDistrictName(trimmedVal) : field === 'village' ? formatVillageName(trimmedVal) : trimmedVal;
            viewEl.textContent = displayVal || '—';
            cell.querySelector('.student-cell-view')?.setAttribute('title', displayVal || '—');
          }
        }
        return;
      }

      const updates = {};
      if (field === 'gender') {
        updates.gender = value;
      } else if (field === 'name') {
        updates.name = value.trim();
      } else if (field === 'nis') {
        updates.nis = value ? value.trim() : null;
      } else if (field === 'batch_id') {
        updates.batch_id = value || null;
      } else if (field === 'phone') {
        const digits = String(value || '').replace(/\D/g, '');
        const waDigits = digits ? (digits.startsWith('0') ? `62${digits.slice(1)}` : digits) : '';
        updates.phone = waDigits || null;
      } else if (field === 'pin') {
        const trimmedPin = value.trim();
        if (!trimmedPin) {
          showToast('PIN cannot be empty', 'warning');
          target.value = (s?.pin && s.pin !== '——') ? s.pin : '1234';
          return;
        }
        updates.pin = trimmedPin;
      } else if (field === 'birthplace') {
        const cleanedBp = (typeof window.normalizeBirthplace === 'function')
          ? window.normalizeBirthplace(value, s?.name || '')
          : (value ? value.trim() : '');
        updates.birthplace = cleanedBp || null;
        if (target && target.value !== cleanedBp) target.value = cleanedBp;
      } else if (field === 'birth_date') {
        updates.birth_date = value || null;
      } else if (field === 'province') {
        updates.province = value.trim();

        // Dynamic city dropdown linking: populate city select with cities belonging to the newly selected province
        const tr = target.closest('tr');
        const citySel = tr ? tr.querySelector('.student-city-select') : null;
        if (citySel) {
          let canonicalProv = updates.province;
          if (typeof PROVINCE_DISPLAY_MAP !== 'undefined') {
            for (const [fullName, shortName] of Object.entries(PROVINCE_DISPLAY_MAP)) {
              if (updates.province.toLowerCase() === shortName.toLowerCase() || updates.province.toLowerCase() === fullName.toLowerCase()) {
                canonicalProv = fullName;
                break;
              }
            }
          }
          const newCities = (typeof INDONESIA_REGIONS !== 'undefined' && INDONESIA_REGIONS[canonicalProv])
            ? INDONESIA_REGIONS[canonicalProv]
            : [];

          if (newCities.length > 0) {
            citySel.innerHTML = `<option value="" disabled>Select Regency</option>` +
              newCities.map(c => `<option value="${c}">${escapeHtml(formatCityDistrict(c))}</option>`).join('');
            citySel.value = newCities[0];
            updates.city = newCities[0];

            const def = getDefaultDistrictAndVillage(updates.city, updates.province);
            updates.district = def.district;
            updates.village = def.village;

            const cityCell = citySel.closest('td');
            const cityViewEl = cityCell?.querySelector('.student-cell-view span');
            if (cityViewEl) {
              const formattedCity = formatCityDistrict(newCities[0]);
              cityViewEl.textContent = formattedCity;
              cityCell.querySelector('.student-cell-view')?.setAttribute('title', formattedCity);
            }

            // Also update district & village in the row
            const distSel = tr?.querySelector('.student-district-select');
            if (distSel) {
              const newDistricts = getDistrictsForCity(updates.city);
              distSel.innerHTML = newDistricts.map(d => `<option value="${d}" ${d === def.district ? 'selected' : ''}>${escapeHtml(formatDistrictName(d))}</option>`).join('');
              distSel.value = def.district;
              const distViewEl = distSel.closest('td')?.querySelector('.student-cell-view span');
              if (distViewEl) {
                distViewEl.textContent = formatDistrictName(def.district);
                distSel.closest('td')?.querySelector('.student-cell-view')?.setAttribute('title', formatDistrictName(def.district));
              }
            }
            const villSel = tr?.querySelector('.student-village-select');
            if (villSel) {
              const newVillages = getVillagesForDistrict(updates.city, def.district);
              villSel.innerHTML = newVillages.map(v => `<option value="${v}" ${v === def.village ? 'selected' : ''}>${escapeHtml(formatVillageName(v))}</option>`).join('');
              villSel.value = def.village;
              const villViewEl = villSel.closest('td')?.querySelector('.student-cell-view span');
              if (villViewEl) {
                villViewEl.textContent = formatVillageName(def.village);
                villSel.closest('td')?.querySelector('.student-cell-view')?.setAttribute('title', formatVillageName(def.village));
              }
            }
          }
        }
      } else if (field === 'city') {
        updates.city = value.trim();
        // Auto-populate district & village to center of regency per user directive
        const def = getDefaultDistrictAndVillage(updates.city);
        updates.district = def.district;
        updates.village = def.village;

        const tr = target.closest('tr');
        if (tr) {
          const distSel = tr.querySelector('.student-district-select');
          if (distSel) {
            const newDistricts = getDistrictsForCity(updates.city);
            distSel.innerHTML = newDistricts.map(d => `<option value="${d}" ${d === def.district ? 'selected' : ''}>${escapeHtml(formatDistrictName(d))}</option>`).join('');
            distSel.value = def.district;
            const distViewEl = distSel.closest('td')?.querySelector('.student-cell-view span');
            if (distViewEl) {
              distViewEl.textContent = formatDistrictName(def.district);
              distSel.closest('td')?.querySelector('.student-cell-view')?.setAttribute('title', formatDistrictName(def.district));
            }
          }
          const villSel = tr.querySelector('.student-village-select');
          if (villSel) {
            const newVillages = getVillagesForDistrict(updates.city, def.district);
            villSel.innerHTML = newVillages.map(v => `<option value="${v}" ${v === def.village ? 'selected' : ''}>${escapeHtml(formatVillageName(v))}</option>`).join('');
            villSel.value = def.village;
            const villViewEl = villSel.closest('td')?.querySelector('.student-cell-view span');
            if (villViewEl) {
              villViewEl.textContent = formatVillageName(def.village);
              villSel.closest('td')?.querySelector('.student-cell-view')?.setAttribute('title', formatVillageName(def.village));
            }
          }
        }
      } else if (field === 'district') {
        updates.district = value.trim();
        const tr = target.closest('tr');
        const city = s?.city || tr?.querySelector('.student-city-select')?.value || 'Kota Mataram';
        const newVillages = getVillagesForDistrict(city, updates.district);
        const newVillage = newVillages[0] || 'Pejanggik';
        updates.village = newVillage;

        if (tr) {
          const villSel = tr.querySelector('.student-village-select');
          if (villSel) {
            villSel.innerHTML = newVillages.map(v => `<option value="${v}" ${v === newVillage ? 'selected' : ''}>${escapeHtml(formatVillageName(v))}</option>`).join('');
            villSel.value = newVillage;
            const villViewEl = villSel.closest('td')?.querySelector('.student-cell-view span');
            if (villViewEl) {
              villViewEl.textContent = formatVillageName(newVillage);
              villSel.closest('td')?.querySelector('.student-cell-view')?.setAttribute('title', formatVillageName(newVillage));
            }
          }
        }
      } else if (field === 'village') {
        updates.village = value.trim();
      } else if (field === 'religion') {
        updates.religion = value ? value.trim() : null;
      } else if (field === 'education') {
        updates.education = value.trim();
      } else if (field === 'level_id') {
        const lvlObj = levelsMap.get(value);
        updates.level_id = value;
        const isLvlAlumni = lvlObj && (lvlObj.level_number === 99 || (lvlObj.name || '').toLowerCase() === 'alumni' || (lvlObj.name || '').toLowerCase() === 'x');
        if (isLvlAlumni) {
          updates.program_status = 'ALUMNI';
          updates.is_active = true;
        } else {
          const curStatus = (s?.program_status || '').toUpperCase();
          if (curStatus === 'ALUMNI') {
            updates.program_status = 'ACTIVE';
            updates.is_active = true;
          }
        }
      } else if (field === 'program_status') {
        const prevStatus = target.dataset.prevStatus || 'active';
        const levelNum = parseInt(target.dataset.levelNum || 1, 10);

        if (value === 'transfer') {
          target.value = prevStatus;
          if (typeof window.openTransferBatchModal === 'function') {
            window.openTransferBatchModal(studentId);
          }
          return;
        } else if (value === 'delete') {
          target.value = prevStatus;
          if (prevStatus !== 'inactive') {
            showToast('Delete is only permitted for Inactive students.', 'warning');
            return;
          }
          const studentName = target.dataset.name || 'this student';
          const ok = await window.showAdminConfirm({
            title: 'DELETE STUDENT',
            message: `Are you sure you want to delete ${studentName}? This will soft-delete the record.`,
            confirmText: 'DELETE',
            danger: true
          });
          if (!ok) return;
          pendingStudentEdits.delete(studentId);
          if (pendingStudentEdits.size > 0) {
            await flushPendingStudentEdits();
          }
          await adminSoftDelete('students', studentId);
          showToast('Student deleted successfully', 'success');
          renderStudents(area, { isAlumniPanel });
          return;
        } else if (value === 'alumni') {
          if (levelNum < 3 && prevStatus !== 'alumni') {
            target.value = prevStatus;
            showToast('Alumni status is only available for students who have graduated from Level 3.', 'warning');
            return;
          }
          updates.is_active = true;
          updates.program_status = 'ALUMNI';
        } else if (value === 'inactive') {
          const rawRec = s?._raw || s;
          if (rawRec?.is_repeat && rawRec?.original_batch_id) {
            const alumniLvl = (allLevels || []).find(l => Number(l.level_number) === 99 || /^(alumni|x)$/i.test(String(l.name || '').trim()));
            updates.is_active = true;
            updates.program_status = 'ALUMNI';
            updates.batch_id = rawRec.original_batch_id;
            updates.is_repeat = false;
            if (alumniLvl?.id) updates.level_id = alumniLvl.id;
            const origBatch = (allBatches || []).find(b => b.id === rawRec.original_batch_id);
            showToast(`Repeat student will revert to ALUMNI in Batch ${origBatch?.name || 'original'}.`, 'info');
          } else {
            updates.is_active = false;
            updates.program_status = 'INACTIVE';
          }
        } else {
          updates.is_active = true;
          updates.program_status = 'ACTIVE';
          // Restore level_id away from Alumni (level_number 99 / X) so student exits #alumni/Withdrawn cleanly
          const curLvlObj = s?.level_id ? levelsMap.get(s.level_id) : null;
          const isCurrentlyAlumniLvl = Boolean(
            (curLvlObj && (curLvlObj.level_number === 99 || /^(alumni|x)$/i.test(String(curLvlObj.name || '').trim()))) ||
            s?.levels?.level_number === 99 ||
            prevStatus === 'alumni'
          );
          if (isCurrentlyAlumniLvl) {
            const batchLevelId = s?.batches?.current_level_id || allBatches.find(b => b.id === s?.batch_id)?.current_level_id || null;
            if (batchLevelId) {
              updates.level_id = batchLevelId;
            } else {
              const step3Lvl = (allLevels || []).find(l => Number(l.level_number) === 3 && (!s?.program_id || !l.program_id || l.program_id === s.program_id))
                || (allLevels || []).find(l => Number(l.level_number) === 3);
              if (step3Lvl?.id) updates.level_id = step3Lvl.id;
            }
          }
        }
      }

      // Stage changes in pendingStudentEdits (committed & refreshed only when Done Editing is clicked)
      let entry = pendingStudentEdits.get(studentId);
      if (!entry) {
        entry = { updates: {}, localFallback: {}, needsRefresh: false };
        pendingStudentEdits.set(studentId, entry);
      }
      Object.assign(entry.updates, updates);

      // Reconcile against original snapshot so reverting a cell clears its pending change
      if (s?._origSnapshot) {
        const snap = s._origSnapshot;
        for (const k of Object.keys(updates)) {
          if (k === 'is_active' || k === 'program_status') continue;
          if ((entry.updates[k] ?? '') === (snap[k] ?? '')) {
            delete entry.updates[k];
          }
        }
        if (Object.prototype.hasOwnProperty.call(entry.updates, 'is_active') || Object.prototype.hasOwnProperty.call(entry.updates, 'program_status')) {
          const nextIsActive = Object.prototype.hasOwnProperty.call(entry.updates, 'is_active') ? entry.updates.is_active : snap.is_active;
          const nextProgStatus = (entry.updates.program_status || snap.program_status || 'ACTIVE').toUpperCase();
          if (nextIsActive === snap.is_active && nextProgStatus === snap.program_status) {
            delete entry.updates.is_active;
            delete entry.updates.program_status;
          }
        }
      }

      entry.needsRefresh = Boolean(
        entry.updates.level_id ||
        entry.updates.program_status ||
        Object.prototype.hasOwnProperty.call(entry.updates, 'is_active')
      );

      const fieldKeysForCell = field === 'program_status'
        ? ['program_status', 'is_active']
        : (field === 'level_id' ? ['level_id'] : [field]);
      const cellStillPending = fieldKeysForCell.some(k => Object.prototype.hasOwnProperty.call(entry.updates, k));
      markCellPending(cell, cellStillPending);

      if (Object.keys(entry.updates).length === 0 && Object.keys(entry.localFallback).length === 0) {
        pendingStudentEdits.delete(studentId);
      }

      // Immediately update in-memory row data & view DOM (zero table refresh while editing)
      if (s) {
        if (field === 'name') {
          s.name = updates.name;
          s.displayName = cleanStudentName(updates.name);
          s.sortName = s.displayName.toLowerCase();
          const viewEl = cell?.querySelector('.student-cell-view .smart-student-name') || cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            viewEl.setAttribute('data-full-name', s.displayName);
            viewEl.textContent = s.displayName;
          }
        } else if (field === 'nis') {
          s.nis = updates.nis || '';
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            viewEl.textContent = s.nis || '—';
            viewEl.style.color = s.nis ? 'var(--clr-text-1)' : 'var(--clr-text-3)';
            viewEl.style.fontWeight = s.nis ? 'var(--fw-strong)' : 'var(--fw-body)';
          }
          cell?.querySelector('.student-cell-view')?.setAttribute('title', `NIS: ${s.nis || '—'}`);
        } else if (field === 'batch_id') {
          s.batch_id = updates.batch_id;
          const bObj = (allBatches || []).find(b => b.id === updates.batch_id);
          s.batchName = bObj?.name || '—';
          const cleanBatch = (s.batchName || '').replace(/^batch\s*/i, '').trim() || '—';
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            viewEl.textContent = cleanBatch;
            viewEl.style.color = cleanBatch === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
          }
          cell?.querySelector('.student-cell-view')?.setAttribute('title', `Batch: ${cleanBatch}`);
        } else if (field === 'phone') {
          const waDigits = updates.phone || '';
          s.phone = waDigits || '—';
          const viewWrap = cell?.querySelector('.student-cell-view');
          if (viewWrap) {
            viewWrap.innerHTML = waDigits
              ? `<a href="https://wa.me/${waDigits}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" class="student-wa-link" style="font-family:var(--fm-font-sans, 'Inter', sans-serif);font-size:12px;font-weight:var(--fw-strong);color:var(--grade-a);text-decoration:none;white-space:nowrap;font-variant-numeric:tabular-nums;" title="Open WhatsApp chat: ${escapeHtml(waDigits)}">${escapeHtml(waDigits)}</a>`
              : `<span style="font-size:12px;font-weight:var(--fw-body);color:var(--clr-text-3);" title="No phone number">—</span>`;
          }
        } else if (field === 'pin') {
          s.pin = updates.pin;
          s.pinDisplay = updates.pin;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            viewEl.textContent = updates.pin;
            viewEl.style.color = 'var(--quad-c)';
            viewEl.setAttribute('title', `Student Personal PIN: ${updates.pin}`);
          }
        } else if (field === 'birthplace') {
          s.birthplace = updates.birthplace;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            viewEl.textContent = updates.birthplace || '—';
            viewEl.style.color = updates.birthplace ? 'var(--clr-text-2)' : 'var(--clr-text-3)';
          }
        } else if (field === 'birth_date') {
          s.birth_date = updates.birth_date;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const dobFormatted = formatBirthDate(updates.birth_date);
            viewEl.textContent = dobFormatted;
            viewEl.style.color = dobFormatted === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
          }
          if (s.birth_date) {
            const bd = new Date(s.birth_date);
            const today = new Date();
            let age = today.getFullYear() - bd.getFullYear();
            const m = today.getMonth() - bd.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < bd.getDate())) age--;
            s.ageDisplay = age > 0 ? String(age) : '—';
          } else {
            s.ageDisplay = '—';
          }
          const ageCell = target.closest('tr')?.querySelector('td[data-col-key="ageDisplay"] span, .col-ageDisplay');
          if (ageCell) {
            ageCell.textContent = s.ageDisplay;
            ageCell.style.color = s.ageDisplay === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
          }
        } else if (field === 'province') {
          s.province = updates.province;
          if (updates.city) s.city = updates.city;
          if (updates.district) s.district = updates.district;
          if (updates.village) s.village = updates.village;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const formattedProv = formatProvinceName(updates.province) || '—';
            viewEl.textContent = formattedProv;
            viewEl.style.color = formattedProv === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
            cell.querySelector('.student-cell-view')?.setAttribute('title', formattedProv);
          }
        } else if (field === 'city') {
          s.city = updates.city;
          if (updates.district) s.district = updates.district;
          if (updates.village) s.village = updates.village;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const formattedCity = formatCityDistrict(updates.city) || '—';
            viewEl.textContent = formattedCity;
            viewEl.style.color = formattedCity === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
            cell.querySelector('.student-cell-view')?.setAttribute('title', formattedCity);
          }
        } else if (field === 'district') {
          s.district = updates.district;
          if (updates.village) s.village = updates.village;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const formattedDistrict = formatDistrictName(updates.district) || '—';
            viewEl.textContent = formattedDistrict;
            viewEl.style.color = formattedDistrict === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
            cell.querySelector('.student-cell-view')?.setAttribute('title', formattedDistrict);
          }
        } else if (field === 'village') {
          s.village = updates.village;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const formattedVillage = formatVillageName(updates.village) || '—';
            viewEl.textContent = formattedVillage;
            viewEl.style.color = formattedVillage === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
            cell.querySelector('.student-cell-view')?.setAttribute('title', formattedVillage);
          }
        } else if (field === 'gender') {
          s.gender = updates.gender;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const newG = updates.gender;
            viewEl.textContent = newG === 'male' ? 'M' : newG === 'female' ? 'F' : '—';
            viewEl.style.color = newG === 'male' ? 'var(--quad-c)' : newG === 'female' ? 'var(--grade-star, #a855f7)' : 'var(--clr-text-3)';
          }
        } else if (field === 'religion') {
          s.religion = updates.religion;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const relDisp = updates.religion || '—';
            viewEl.textContent = relDisp;
            viewEl.style.color = updates.religion ? 'var(--clr-text-2)' : 'var(--clr-text-3)';
          }
        } else if (field === 'education') {
          s.education = updates.education;
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            const formattedEdu = formatLastEducation(updates.education) || '—';
            viewEl.textContent = formattedEdu;
            viewEl.style.color = formattedEdu === '—' ? 'var(--clr-text-3)' : 'var(--clr-text-2)';
          }
        } else if (field === 'level_id') {
          const lvlObj = levelsMap.get(updates.level_id);
          const shortLvl = lvlObj ? (typeof toShortLevel === 'function' ? toShortLevel(lvlObj.level_number || lvlObj.name) : (lvlObj.name || lvlObj.level_number)) : '—';
          s.level_id = updates.level_id;
          s.levelName = lvlObj?.name;
          s.studentLevelNum = lvlObj?.level_number;
          if (updates.program_status) {
            s.program_status = updates.program_status;
            s.is_active = updates.is_active;
            if (s._raw) {
              s._raw.program_status = updates.program_status;
              s._raw.is_active = updates.is_active;
            }
          }
          const viewEl = cell?.querySelector('.student-cell-view span');
          if (viewEl) {
            if (updates.program_status === 'ALUMNI' || lvlObj?.level_number === 99) {
              viewEl.textContent = 'X';
              viewEl.style.color = 'var(--grade-star, #a855f7)';
              viewEl.setAttribute('title', 'Alumni (Level X)');
            } else {
              viewEl.textContent = shortLvl;
              viewEl.style.color = '#f8fafc';
              viewEl.removeAttribute('title');
            }
          }
        } else if (field === 'program_status') {
          target.dataset.prevStatus = value;
          s.program_status = updates.program_status;
          s.is_active = updates.is_active;
          if (s._raw) {
            s._raw.is_active = updates.is_active;
            s._raw.program_status = updates.program_status;
          }
          target.style.color = value === 'inactive'
            ? 'var(--grade-e)'
            : value === 'alumni'
              ? 'var(--alumni-tag-color, #a855f7)'
              : 'var(--grade-a)';
          const viewDiv = cell?.querySelector('.student-cell-view');
          if (viewDiv) {
            const label = value === 'inactive' ? 'Inactive' : value === 'alumni' ? 'Alumni' : 'Active';
            const color = value === 'inactive' ? 'var(--grade-e)' : value === 'alumni' ? 'var(--alumni-tag-color, #a855f7)' : 'var(--grade-a)';
            viewDiv.innerHTML = `<span style="color:${color};font-size: 12px;font-weight:var(--fw-strong);">${label}</span>`;
          }
        }
      }

      syncStudentRosterBottomInfobar();
    }
  });

  gridContainer.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.student-inline-input')) {
      e.target.blur();
    }
  });

  // Toolbar hidden per user directive (hideToolbar: true) - students added via Student Registration and batch sizes are compact.
}

// ─────────────────────────────────────────────────────────────
// LIFECYCLE ACTIONS: NEXT PROMOTION, HOLD, RETRY, REPEAT, BATCH TRANSFER
// ─────────────────────────────────────────────────────────────

window.promoteStudentNextLevel = async function(rowOrId) {
  if (!rowOrId) return;
  let row = typeof rowOrId === 'string'
    ? (window._currentStudentsGridData || []).find(d => d.id === rowOrId)
    : rowOrId;

  const sb = await getSupabase();

  if (!row && typeof rowOrId === 'string') {
    const { data: st } = await sb.from('students')
      .select('id, name, nickname, level_id, batch_id, program_id, program_status, levels(name, level_number)')
      .eq('id', rowOrId)
      .single();
    if (st) {
      row = {
        id: st.id,
        nickname: st.nickname || '',
        displayName: cleanStudentName(st.name),
        studentLevelNum: st.levels?.level_number,
        levelName: st.levels?.name,
        level_id: st.level_id,
        program_id: st.program_id,
        batch_id: st.batch_id,
        isAlumni: (st.program_status || '').toUpperCase() === 'ALUMNI' || st.levels?.level_number === 99
      };
    }
  }
  if (!row) return;

  const studentId = row.id;
  const currentLevelNum = parseInt(row.studentLevelNum != null ? row.studentLevelNum : 1, 10);

  if (row.isAlumni || currentLevelNum === 99 || row.levelName === 'Alumni' || row.levelName === 'X') {
    showToast(`${row.displayName} is already an Alumni graduate.`, 'info');
    return;
  }
  if (currentLevelNum === 0) {
    showToast(`${row.displayName} is in a non-leveled program and cannot be promoted.`, 'info');
    return;
  }

  // Next level sequence: 1 -> 2, 2 -> 3, 3 -> 99 (Alumni / Level X)
  let nextLevelNum = currentLevelNum + 1;
  if (currentLevelNum >= 3) {
    nextLevelNum = 99; // Alumni (Level X)
  }

  const { data: levels } = await sb.from('levels').select('id, name, level_number').order('level_number');
  const targetLevel = (levels || []).find(l => parseInt(l.level_number, 10) === nextLevelNum || (nextLevelNum === 99 && (l.name || '').toLowerCase() === 'alumni'));
  if (!targetLevel) {
    showToast(`Target Level ${nextLevelNum === 99 ? 'ALUMNI' : nextLevelNum} not found in database.`, 'error');
    return;
  }

  // Direct STEP UP execution without browser confirm() prompt

  try {
    const promoUpdates = { level_id: targetLevel.id };
    if (nextLevelNum === 99) {
      promoUpdates.program_status = 'ALUMNI';
    }
    const { error: updErr } = await sb.from('students')
      .update(promoUpdates)
      .eq('id', studentId);
    if (updErr) throw updErr;

    // Auto-activate class for target level in student's program if needed
    const progId = row.program_id || window._filterProgramId;
    if (nextLevelNum !== 0 && nextLevelNum !== 99 && progId && targetLevel?.id) {
      await sb.from('classes').update({ is_active: true }).eq('program_id', progId).eq('level_id', targetLevel.id);
    }
    // Safeguard: Check if batch or previous classes have 0 active students
    if (typeof window.syncActiveCohortsAndClasses === 'function') {
      window.syncActiveCohortsAndClasses();
    }

    await sb.from('audit_logs').insert({
      actor_role: 'admin',
      action: nextLevelNum === 99 ? 'STUDENT_GRADUATED_ALUMNI' : 'LEVEL_PROMOTION',
      entity_type: 'students',
      entity_id: studentId,
      old_value: { level_id: row.level_id, level_number: currentLevelNum },
      new_value: { level_id: targetLevel.id, level_number: nextLevelNum, level_name: targetLevel.name, program_status: promoUpdates.program_status || 'ACTIVE' },
      created_at: new Date().toISOString()
    });

    clearAdminCache('students');
    const instCode = String(row.institution_code || row.institutionName || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
    if (nextLevelNum === 99) {
      syncToSheets('archiveAlumni', { institution: instCode, studentIds: [studentId] });
      showToast(`${row.displayName} has graduated to ALUMNI (Level X)!`, 'success');
    } else {
      syncToSheets('upsertStudents', {
        institution: instCode,
        rows: [{
          id: studentId,
          institution: instCode,
          program: row.programName || '',
          batch: row.batchName || '',
          level: nextLevelNum,
          name: row.name || row.displayName || '',
          program_status: promoUpdates.program_status || 'ACTIVE',
          is_active: true
        }]
      });
      showToast(`${row.displayName} successfully promoted to ${targetLevel.name}!`, 'success');
    }

    if (typeof window.loadSection === 'function') {
      window.loadSection(window._activeSectionAlias || window._currentSection || 'students');
    }
  } catch (err) {
    console.error('Promotion error:', err);
    showToast('Promotion failed: ' + err.message, 'error');
  }
};

export function showPromotionRequirementsModal(students = []) {
  const existing = document.getElementById('promotion-requirements-modal');
  if (existing) existing.remove();

  const activeStudents = (students || []).filter(s => !s.isAlumni && s.studentLevelNum !== 0);
  const eligibleStudents = activeStudents.filter(s => s.isEligibleNext);
  const isCecView = activeStudents.some(s => s.isCecTenant || /camp/i.test(s.progName || s.batchName || ''));
  const tierLabel = isCecView ? 'Step' : 'Level';
  const formatStepDisplay = (s) => {
    if (!isCecView) return s.levelName || '—';
    const n = Number(s.studentLevelNum || 0);
    if (n === 1) return '1st Step';
    if (n === 2) return '2nd Step';
    if (n === 3) return '3rd Step';
    return String(s.levelName || '—').replace(/\bLevel\b/gi, 'Step');
  };

  const sampleWithReqs = activeStudents.find(s => Array.isArray(s.requiredExamTitles) && s.requiredExamTitles.length > 0);
  const reqTitles = sampleWithReqs?.requiredExamTitles || [];
  const isManualCriteria = Boolean(sampleWithReqs?.usesManualStepCriteria);
  const reqSectionTitle = isManualCriteria
    ? `Required ${tierLabel} Classes — Manual Raport (${reqTitles.length})`
    : `Required ${tierLabel} Exams (${reqTitles.length})`;
  const reqSummaryHtml = reqTitles.length > 0
    ? `<div style="margin-top:6px; padding-top:6px; border-top:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.2); font-size:12px;">
        <strong style="color:var(--quad-c);">${escapeHtml(reqSectionTitle)}:</strong>
        <ul style="margin:4px 0 0 20px; padding:0; color:var(--admin-text-muted, #94a3b8);">
          ${reqTitles.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
        </ul>
      </div>`
    : `<div style="margin-top:6px; padding-top:6px; border-top:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.2); font-size:12px; color:var(--grade-c, #facc15);">
        No published required exams found for this ${tierLabel.toLowerCase()}.
      </div>`;

  const modal = document.createElement('div');
  modal.id = 'promotion-requirements-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(9,13,22,0.85);backdrop-filter: none;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;';

  const rowsHtml = activeStudents.slice(0, 15).map(s => {
    const missingList = Array.isArray(s.missingOrFailedExams) ? s.missingOrFailedExams : [];
    const totalReq = Number(s.activeLevelExamsCount || 0);
    const passedReq = Number(s.passedCurrentExamsCount || 0);
    const pendingLabel = totalReq > 0
      ? (s.studentLevelNum === 3 && s.isBlockedByDebt && passedReq >= totalReq
        ? 'Unpaid Debt'
        : `Pending (${passedReq}/${totalReq})`)
      : 'No Required Exams';
    const pendingTitle = missingList.length > 0
      ? missingList.join('\n')
      : (s.studentLevelNum === 3 && s.isBlockedByDebt ? 'Unpaid English Area debt' : 'No published required exams');
    const displayRate = s.promoScoreStr || s.overallScoreStr || '—';
    const displayColor = s.promoScoreColor || s.overallColor || '#cccccc';

    return `
      <tr style="border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 12px;">
        <td style="padding: 8px 10px; font-weight:var(--fw-strong); color: var(--admin-text-main, #f8fafc);">${renderSmartStudentName(s.displayName || s.name, { nickname: s.nickname || '', studentId: s.id })}</td>
        <td style="padding: 8px 10px; text-align: center; color: var(--clr-accent-1);">${escapeHtml(formatStepDisplay(s))}</td>
        <td style="padding: 8px 10px; text-align: center; font-weight:var(--fw-strong); color: ${displayColor};">${escapeHtml(displayRate)}</td>
        <td style="padding: 8px 10px; text-align: center;" title="${escapeHtml(pendingTitle)}">
          ${s.isEligibleNext
            ? `<span style="color:var(--grade-a);font-weight:var(--fw-strong);display:inline-flex;align-items:center;gap:4px;text-shadow:none;">${getSvgIcon('check-circle', 12)} Eligible</span>`
            : `<span style="color:var(--grade-e);font-weight:var(--fw-strong);display:inline-flex;align-items:center;gap:4px;text-shadow:none;">${getSvgIcon('clock', 12)} ${escapeHtml(pendingLabel)}</span>`}
        </td>
      </tr>
    `;
  }).join('');

  modal.innerHTML = `
    <div style="background:var(--admin-bg-card, #111111); border:none; border-radius:10px; max-width:580px; width:100%; box-shadow:0 20px 40px rgba(0,0,0,0.6); overflow:hidden; display:flex; flex-direction:column; max-height:85vh;">
      <div style="padding:10px 20px; border-bottom:1px solid rgba(255,255,255,0.08); display:flex; align-items:center; justify-content:space-between; background:var(--dark-chrome);">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size: 16px;">${getSvgIcon('award', 16)}</span>
          <div>
            <h3 style="margin:0; font-size: 16px; font-weight:var(--fw-strong); color:var(--admin-text-main, #f8fafc);">${tierLabel} Promotion Status</h3>
            <p style="margin:2px 0 0; font-size: 12px; color:var(--admin-text-muted, #94a3b8);">${eligibleStudents.length} of ${activeStudents.length} Students Currently Eligible</p>
          </div>
        </div>
      </div>

      <div style="padding:10px 20px; overflow-y:auto; flex:1;">
        <div style="background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.08); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25); border-radius:10px; padding:10px; margin-bottom:10px; font-size: 12px; line-height:1.45; color:var(--admin-text-main, #cbd5e1);">
          <strong style="color:var(--quad-c);">Promotion Criteria:</strong>
          <ul style="margin:6px 0 0 20px; padding:0;">
            <li>Student must have completed <strong>all required exams</strong> for their current ${tierLabel.toLowerCase()}.</li>
            <li>Each exam rate must meet the passing threshold: <strong>&ge; 60%</strong> (Grade C — Good or above, or Admin Forgiven / Remedial exemption).</li>
            ${isCecView ? '<li><strong>Basic English (1st Step)</strong> and <strong>GFS (2nd Step)</strong> are excluded from grade averages and step promotion requirements.</li>' : ''}
            <li>Alumni graduates cannot be promoted further.</li>
          </ul>
          ${reqSummaryHtml}
        </div>

        <div style="border:1px solid rgba(255,255,255,0.08); border-radius:10px; overflow:hidden;">
          <table class="admin-standard-table" style="width:100%; border-collapse:collapse; text-align:left;">
            <thead>
              <tr style="height:30px; background:var(--admin-bg-card, #111111); font-size:12px; color:#cccccc; border-bottom:1px solid rgba(255,255,255,0.1);">
                <th style="padding:0 10px; text-align:center;">STUDENT</th>
                <th style="padding:0 10px; text-align:center;">${tierLabel.toUpperCase()}</th>
                <th style="padding:0 10px; text-align:center;">SCR</th>
                <th style="padding:0 10px; text-align:center;">STATUS</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="4" style="padding:20px; text-align:center; color:var(--admin-text-muted, #94a3b8);">No active students in current view.</td></tr>'}
            </tbody>
          </table>
        </div>
        ${activeStudents.length > 15 ? `<p style="font-size: 12px; color:#64748b; text-align:center; margin-top:10px;">Showing first 15 of ${activeStudents.length} students.</p>` : ''}
      </div>

      <div style="padding:10px 20px; border-top:1px solid rgba(255,255,255,0.08); background:rgba(30,41,59,0.3); display:flex; justify-content:flex-start;">
        <button id="btn-done-promo-req" class="btn btn-secondary btn-sm btn-modal-close-left" style="font-weight:var(--fw-strong); height:30px; min-height:30px; padding:0 20px;">Understood</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('#btn-done-promo-req').onclick = close;
  modal.onclick = (e) => { if (e.target === modal) close(); };
}

window.promoteAllEligibleStudents = async function() {
  const source = window._currentStudentsGridData || [];
  const eligible = source.filter(s => s.isEligibleNext && !s.isAlumni && s.studentLevelNum !== 0 && s.studentLevelNum !== 99);
  if (eligible.length === 0) {
    showPromotionRequirementsModal(source);
    return;
  }

  // Direct STEP UP ALL execution without browser confirm() prompt

  const sb = await getSupabase();
  const { data: levels } = await sb.from('levels').select('id, name, level_number').order('level_number');
  const levelsByNum = new Map((levels || []).map(l => [parseInt(l.level_number, 10), l]));

  let promotedCount = 0;
  for (const s of eligible) {
    const curNum = parseInt(s.studentLevelNum != null ? s.studentLevelNum : 1, 10);
    const nextNum = curNum >= 3 ? 99 : curNum + 1;
    const targetLvl = (levels || []).find(l => parseInt(l.level_number, 10) === nextNum || (nextNum === 99 && (l.name || '').toLowerCase() === 'alumni'));
    if (!targetLvl) continue;

    const promoUpdates = { level_id: targetLvl.id };
    if (nextNum === 99) {
      promoUpdates.program_status = 'ALUMNI';
    }
    const { error } = await sb.from('students').update(promoUpdates).eq('id', s.id);
    if (!error) {
      promotedCount++;
      await sb.from('audit_logs').insert({
        actor_role: 'admin',
        action: 'LEVEL_PROMOTION',
        entity_type: 'students',
        entity_id: s.id,
        old_value: { level_id: s.level_id, level_number: curNum },
        new_value: { level_id: targetLvl.id, level_number: nextNum, level_name: targetLvl.name },
        created_at: new Date().toISOString()
      });
    }
  }

  // Sync batch level and activate target level classes if promoting batch students
  if (window._filterBatchId && promotedCount > 0 && eligible[0]) {
    const curNum = parseInt(eligible[0].studentLevelNum != null ? eligible[0].studentLevelNum : 1, 10);
    const nextNum = curNum >= 3 ? 99 : curNum + 1;
    const targetLvl = (levels || []).find(l => parseInt(l.level_number, 10) === nextNum || (nextNum === 99 && (l.name || '').toLowerCase() === 'alumni'));
    if (targetLvl && nextNum !== 99) {
      await sb.from('batches').update({ current_level_id: targetLvl.id }).eq('id', window._filterBatchId);
      const progId = eligible[0].program_id || window._filterProgramId;
      if (progId) {
        await sb.from('classes').update({ is_active: true }).eq('program_id', progId).eq('level_id', targetLvl.id);
      }
    } else if (targetLvl && nextNum === 99) {
      // Cohort completed and all students graduated to Alumni: mark batch completed/inactive
      await sb.from('batches').update({ current_level_id: targetLvl.id, is_active: false }).eq('id', window._filterBatchId);
    }
    if (typeof window.syncActiveCohortsAndClasses === 'function') {
      window.syncActiveCohortsAndClasses();
    }
  }

  clearAdminCache('students');
  showToast(`Successfully promoted ${promotedCount} student(s)!`, 'success');
  if (typeof window.loadSection === 'function') {
    window.loadSection(window._activeSectionAlias || window._currentSection || 'students');
  }
};

window.openTransferBatchModal = async function(studentId) {
  try {
    const source = window._currentStudentsGridData || [];
    let s = source.find(d => d.id === studentId);
    const sb = await getSupabase();
    if (!s) {
      const { data: st, error: stErr } = await sb.from('students')
        .select('id, name, nickname, batch_id, original_batch_id, is_repeat, program_status, level_id, program_id, batches!batch_id(name, current_level_id), levels(name, level_number)')
        .eq('id', studentId)
        .single();
      if (stErr || !st) { showToast('Student not found.', 'error'); return; }
      s = {
        id: st.id,
        nickname: st.nickname || '',
        displayName: cleanStudentName(st.name),
        batch_id: st.batch_id,
        original_batch_id: st.original_batch_id || null,
        isRepeat: Boolean(st.is_repeat),
        program_status: st.program_status || 'ACTIVE',
        level_id: st.level_id,
        program_id: st.program_id,
        batchName: st.batches?.name || '—',
        levelName: st.levels?.name || '—',
        studentLevelNum: st.levels?.level_number,
        isAlumni: (st.program_status || '').toUpperCase() === 'ALUMNI' || st.levels?.level_number === 99
      };
    }

    let batches = [];
    let levels = [];
    let programs = [];
    try {
      const [bRes, lRes, pRes] = await Promise.all([
        sb.from('batches').select('id, name, program_id, current_level_id, is_active').is('deleted_at', null).eq('is_active', true).order('name'),
        sb.from('levels').select('id, name, level_number').order('level_number'),
        sb.from('programs').select('id, name')
      ]);
      batches = bRes?.data || [];
      levels = lRes?.data || [];
      programs = pRes?.data || [];
    } catch (fetchErr) {
      console.warn('Batch transfer reference fetch error:', fetchErr);
    }

  const levelsMap = new Map((levels || []).map(l => [l.id, l]));
  const isCampStudent = (!s.program_id) || ((programs || []).some(p => p.id === s.program_id && /camp/i.test(p.name || ''))) || (/camp/i.test(s.batchName || '')) || true;
  const formatStepName = (lvl) => {
    if (!lvl) return '—';
    if (lvl.level_number === 99 || (lvl.name || '').toLowerCase() === 'alumni') return 'Alumni (X)';
    if (lvl.level_number === 0 || (lvl.name || '').toLowerCase() === 'non-level') return '0';
    const short = typeof toShortLevel === 'function' ? toShortLevel(lvl.level_number || lvl.name) : (lvl.level_number || '1');
    return isCampStudent ? `${short} Step` : `${short} Level`;
  };

  const curLvlObj = s.level_id ? levelsMap.get(s.level_id) : null;
  const curStepText = curLvlObj ? formatStepName(curLvlObj) : (typeof toShortLevel === 'function' ? `${toShortLevel(s.levelName)} Step` : (s.levelName || '—'));
  const isAlumniStudent = Boolean(
    s.isAlumni
    || (s.program_status || '').toUpperCase() === 'ALUMNI'
    || (s.studentLevelNum != null && parseInt(s.studentLevelNum, 10) === 99)
    || (curLvlObj && (curLvlObj.level_number === 99 || (curLvlObj.name || '').toLowerCase() === 'alumni'))
    || (s.levelName && (s.levelName.toUpperCase() === 'X' || s.levelName.toLowerCase() === 'alumni'))
  );

  // User directive: Only ACTIVE batches are shown as transfer target (excluding current batch)
  let availableBatches = (batches || []).filter(b => b.is_active === true && !b.deleted_at && b.id !== s.batch_id && (!s.program_id || b.program_id === s.program_id));
  if (availableBatches.length === 0) {
    availableBatches = (batches || []).filter(b => b.is_active === true && !b.deleted_at && b.id !== s.batch_id);
  }

  const existing = document.getElementById('transfer-batch-modal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'transfer-batch-modal';
  overlay.style.cssText = 'position:fixed;inset:0;background:var(--admin-bg-card, #111111);backdrop-filter: none;z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;';
  overlay.innerHTML = `
    <div class="modal-box" style="background:var(--admin-bg-card, #111111);border:none;border-radius:10px;width:100%;max-width:480px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.9);padding:0 !important;box-sizing:border-box;">

      <!-- 1. Header (Standardized Title Area 40px Solid Navy Banner per Invariant 1.5.1, Title Left + Icon Right) -->
      <div class="modal-header title-area" style="height:40px;min-height:40px;max-height:40px;padding:0 20px;border-bottom:none;display:flex;justify-content:space-between;align-items:center;gap:10px;background:var(--dark-chrome);box-sizing:border-box;flex-shrink:0;">
        <h2 style="margin:0;font-family:var(--fm-font-display, 'Inter', sans-serif);font-size:16px;font-weight:var(--fw-strong);color:#cccccc;line-height:1.2;letter-spacing:0.04em;text-transform:uppercase;">
          TRANSFER BATCH
        </h2>
        <div style="width:30px;height:30px;border-radius:10px;background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.14);border:1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.3);display:flex;align-items:center;justify-content:center;color:var(--quad-c);flex-shrink:0;">
          ${getSvgIcon('refresh', 18)}
        </div>
      </div>

      <!-- 2. Modal Body (Strict 10px Container Padding & 10px Gap) -->
      <div class="modal-body" style="padding:20px 20px;display:flex;flex-direction:column;gap:10px;background:var(--admin-bg-card, #111111);box-sizing:border-box;">

        <!-- Student Identity & Current Enrollment Card (Strict 10px Card Padding) -->
        <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted, #94a3b8);text-transform:uppercase;letter-spacing:0.04em;">STUDENT</span>
            <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--quad-c);letter-spacing:0.02em;">${escapeHtml(s.displayName)}</span>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;border-top:1px solid rgba(255,255,255,0.06);padding-top:4px;margin-top:2px;">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted, #94a3b8);text-transform:uppercase;letter-spacing:0.04em;">CURRENT ENROLLMENT</span>
            <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-main, #f8fafc);font-variant-numeric:tabular-nums;">
              Batch <strong style="color:#cccccc;">${escapeHtml(s.batchName.replace(/^batch\s*/i, ''))}</strong> &bull; <span style="color:var(--grade-star, #a855f7);">${escapeHtml(curStepText)}</span>
            </span>
          </div>
        </div>

        <!-- Destination Batch Group -->
        <div style="display:flex;flex-direction:column;gap:6px;">
          <label class="form-label" style="display:block;margin:0;font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted, #94a3b8);text-transform:uppercase;letter-spacing:0.04em;">
            DESTINATION BATCH
          </label>
          <select id="tb-target-batch" style="width:100%;height:40px;background:var(--admin-bg-card, #111111);border:1px solid #334155;color:var(--admin-text-main, #f8fafc);padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);box-sizing:border-box;outline:none;transition:border-color 0.15s ease;">
            ${availableBatches.length === 0
              ? `<option value="" disabled selected>No other active batches available</option>`
              : availableBatches.map((b, idx) => {
                  const bLvl = levelsMap.get(b.current_level_id);
                  const lvlText = bLvl ? ` (${formatStepName(bLvl)})` : '';
                  return `<option value="${b.id}" data-level-id="${b.current_level_id || ''}" ${idx === 0 ? 'selected' : ''}>Batch ${escapeHtml(b.name.replace(/^batch\s*/i, ''))}${lvlText}</option>`;
                }).join('')
            }
          </select>
          ${availableBatches.length === 0 ? `<div style="font-size:12px;color:var(--grade-e);font-weight:var(--fw-strong);margin-top:2px;display:flex;align-items:center;gap:4px;">${getSvgIcon('alert-triangle', 12)} No other active batches are currently open for transfer.</div>` : ''}
        </div>

        <!-- Inherit Level Card (Strict 10px Card Padding, Zero Description Clutter) -->
        <div style="background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.06);border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.22);border-radius:10px;padding:10px;box-sizing:border-box;">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--primary-tactical);font-weight:var(--fw-strong);user-select:none;margin:0;">
            <input type="checkbox" id="tb-inherit-level" checked style="width:16px;height:20px;margin:0;accent-color:var(--primary-tactical);cursor:pointer;">
            <span>Inherit Destination Batch Level</span>
          </label>
        </div>

        <!-- Mark as Repeat Student Card (Auto-checked for Alumni) -->
        <div style="background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.06);border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.22);border-radius:10px;padding:10px;box-sizing:border-box;">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--primary-tactical);font-weight:var(--fw-strong);user-select:none;margin:0;">
            <input type="checkbox" id="tb-mark-repeat" ${isAlumniStudent || s.isRepeat || s.is_repeat ? 'checked' : ''} style="width:16px;height:20px;margin:0;accent-color:var(--primary-tactical);cursor:pointer;">
            <span>Mark as Repeat Student${s.batchName && s.batchName !== '—' ? ` (From Batch ${escapeHtml(s.batchName.replace(/^batch\s*/i, ''))})` : ''}</span>
          </label>
        </div>

        <!-- Academic Status Group -->
        <div style="display:flex;flex-direction:column;gap:6px;">
          <label class="form-label" style="display:block;margin:0;font-size:12px;font-weight:var(--fw-strong);color:var(--admin-text-muted, #94a3b8);text-transform:uppercase;letter-spacing:0.04em;">
            ACADEMIC STATUS
          </label>
          <select id="tb-status" style="width:100%;height:40px;background:var(--admin-bg-card, #111111);border:1px solid #334155;color:var(--admin-text-main, #f8fafc);padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);box-sizing:border-box;outline:none;transition:border-color 0.15s ease;">
            <option value="active" selected>Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

      </div>

      <!-- 3. Modal Footer CTA (Strict 60px Height, Borderless Clay SSOT) -->
      <div class="modal-footer cta-area" style="height:60px;min-height:60px;max-height:60px;padding:0 10px;gap:10px;border-top:none;display:flex;justify-content:space-between;align-items:center;background:#0b1324;box-sizing:border-box;flex-shrink:0;">
        <button id="tb-cancel-btn" class="btn btn-secondary btn-modal-close-left" style="height:40px !important;min-height:40px !important;max-height:40px !important;line-height:40px !important;padding:0 20px !important;font-size:12px !important;font-weight:var(--fw-strong) !important;border-radius:10px !important;border:none !important;color:#cccccc !important;background:var(--dark-chrome, #222222) !important;cursor:pointer;text-transform:uppercase;letter-spacing:0.04em;transition:all 0.15s ease;"
          onmouseover="this.style.background='rgba(255,255,255,0.12)';"
          onmouseout="this.style.background='transparent';">
          CLOSE
        </button>
        <button id="tb-save-btn" class="btn btn-tactical" ${availableBatches.length === 0 ? 'disabled style="opacity:0.5;cursor:not-allowed;' : 'style="'}height:40px !important;min-height:40px !important;max-height:40px !important;line-height:40px !important;padding:0 20px !important;font-size:14px !important;font-weight:var(--fw-strong) !important;border-radius:10px !important;border:none !important;color:var(--primary-tactical) !important;background:var(--dark-chrome, #222222) !important;cursor:pointer;text-transform:uppercase;letter-spacing:0.04em;transition:all 0.15s ease;"
          onmouseover="if(!this.disabled){this.style.background='var(--primary-tactical)';this.style.color='#ffffff';this.style.boxShadow='0 4px 12px rgba(0,0,0,0.4)';}"
          onmouseout="if(!this.disabled){this.style.background='transparent';this.style.color='var(--primary-tactical)';this.style.boxShadow='none';}">
          CONFIRM TRANSFER
        </button>
      </div>

    </div>
  `;
  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#tb-cancel-btn').onclick = close;
  overlay.onclick = (e) => { if (e.target === overlay) close(); };

  overlay.querySelector('#tb-save-btn').onclick = async () => {
    const batchSelect = overlay.querySelector('#tb-target-batch');
    const targetBatchId = batchSelect.value;
    const selectedOpt = batchSelect.options[batchSelect.selectedIndex];
    const targetLevelId = selectedOpt?.dataset?.levelId || null;
    const inheritLevel = overlay.querySelector('#tb-inherit-level').checked;
    const markRepeat = overlay.querySelector('#tb-mark-repeat')?.checked ?? false;
    const rawStatus = overlay.querySelector('#tb-status').value;
    const isActive = rawStatus !== 'inactive';
    const programStatus = rawStatus === 'inactive' ? 'INACTIVE' : 'ACTIVE';

    if (!targetBatchId) {
      showToast('Please select a destination batch.', 'warning');
      return;
    }

    const saveBtn = overlay.querySelector('#tb-save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'TRANSFERRING...';

    try {
      const updates = {
        batch_id: targetBatchId,
        is_active: isActive,
        program_status: programStatus
      };
      if (!s.original_batch_id && s.batch_id && s.batch_id !== targetBatchId) {
        updates.original_batch_id = s.batch_id;
      }
      if (markRepeat) {
        updates.is_repeat = true;
        if (!s.original_batch_id && !updates.original_batch_id && s.batch_id) {
          updates.original_batch_id = s.batch_id;
        }
      }
      if (inheritLevel && targetLevelId) {
        updates.level_id = targetLevelId;
      }

      const { error: updErr } = await sb.from('students').update(updates).eq('id', studentId);
      if (updErr) throw updErr;

      await sb.from('audit_logs').insert({
        actor_role: 'admin',
        action: 'STUDENT_BATCH_TRANSFER',
        entity_type: 'students',
        entity_id: studentId,
        old_value: { batch_id: s.batch_id, level_id: s.level_id },
        new_value: { ...updates, inherited_level: inheritLevel },
        created_at: new Date().toISOString()
      });

      clearAdminCache('students');
      close();
      document.querySelectorAll('#student-dossier-modal, .student-modal-backdrop, #student-profile-modal').forEach(el => el.remove());
      document.body.style.overflow = '';
      showToast('Student transferred successfully.', 'success');
      if (typeof window.loadSection === 'function') {
        window.loadSection(window._activeSectionAlias || window._currentSection || 'students');
      } else if (typeof window.renderStudents === 'function') {
        window.renderStudents();
      }
    } catch (err) {
      console.error(err);
      showToast('Transfer failed: ' + err.message, 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = 'CONFIRM TRANSFER';
    }
  };
  } catch (outerErr) {
    console.error('Failed to open transfer batch modal:', outerErr);
    showToast('Failed to open transfer dialog: ' + outerErr.message, 'error');
  }
};


export function openStudentProfile(studentId, batchStudentIds = [], skipHistory = false) {
  if (typeof window.openStudentProfile === 'function') {
    return window.openStudentProfile(studentId, batchStudentIds, skipHistory);
  }
}

// ---- HELPERS ----
// escHtml is already declared at the top of this module
  // return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
// }

// ---- FULL EDIT MODAL (#modal-student-full-edit) ----
function buildFullEditModal() {
  if (document.getElementById('modal-student-full-edit')) return;
  const modal = document.createElement('div');
  modal.id = 'modal-student-full-edit';
  modal.className = 'modal-backdrop hidden';
  modal.style.zIndex = '9999';
  modal.innerHTML = `
    <div class="modal-box" style="max-width:1120px;width:95vw;max-height:90vh;overflow-y:auto;background:var(--admin-bg-card, #111111);border:1px solid var(--clr-border);border-radius:10px;box-shadow:0 20px 40px rgba(0,0,0,0.6);">
      <div class="modal-header title-area" style="height:40px !important;min-height:40px !important;max-height:40px !important;display:flex;justify-content:center;align-items:center;padding:0 20px;border-bottom:none;text-align:center;">
        <h3 id="bfe-title" style="margin:0 auto;font-size: 16px;font-weight:var(--fw-strong);color:#cccccc;text-align:center;text-transform:uppercase;">Edit Student</h3>
      </div>
      <div id="bfe-body" style="padding:1.25rem;"></div>
      <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;padding:0.85rem 1.25rem;border-top:1px solid var(--clr-border);">
        <button class="btn btn-secondary btn-modal-close-left" id="bfe-cancel">CLOSE</button>
        <button class="btn btn-primary" id="bfe-save">Save Changes</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}

async function handleGuardClose(modal, onDiscard) {
  if (window.isProfileDirty) {
    const saveIt = await window.showAdminConfirm({
      title: 'UNSAVED PROFILE CHANGES',
      message: 'You have unsaved profile changes.\n\nClick SAVE to keep changes and leave, or CANCEL to discard changes and leave.',
      confirmText: 'SAVE',
      cancelText: 'DISCARD'
    });
    if (saveIt) {
      document.getElementById('bfe-save')?.click();
      return;
    } else {
      window.isProfileDirty = false;
      if (typeof onDiscard === 'function') onDiscard();
      modal.classList.add('hidden');
      return;
    }
  }
  modal.classList.add('hidden');
}

export async function openStudentFullEdit(student, onSaved) {
  if (isTutorRole()) {
    showToast('Permission denied: Tutor accounts cannot edit student data.', 'warning');
    return;
  }
  buildFullEditModal();
  const modal   = document.getElementById('modal-student-full-edit');
  const title   = document.getElementById('bfe-title');
  const body    = document.getElementById('bfe-body');
  let   saveBtn = document.getElementById('bfe-save');

  // Reset dirty flag and check for local draft buffer
  window.isProfileDirty = false;
  const draftKey = 'topscore_student_draft_' + (student?.id || 'new');
  let draftData = null;
  try {
    const rawDraft = localStorage.getItem(draftKey);
    if (rawDraft) draftData = JSON.parse(rawDraft);
  } catch (e) { /* ignore */ }

  title.textContent = student ? ('Edit — ' + (student.name || 'Student')) : 'Add New Student';

  // Fetch data for dropdowns and level editing
  let batches = [];
  let classes = [];
  let levels = [];
  let studentProgress = [];
  let programs = [];
  try {
    const [bRes, cRes, lRes, pRes, prgRes] = await Promise.all([
      adminFetchAll('batches', 'id, name, program_id, is_active, deleted_at, programs(institution_id)'),
      adminFetchAll('classes', 'id, name'),
      adminFetchAll('levels', 'id, name, level_number'),
      adminFetchAll('progress', 'id, student_id, class_id, unlocked_level, highest_score').catch(() => []),
      adminFetchAll('programs', 'id, name, institution_id')
    ]);
    batches = (bRes || []).filter(b => !b.deleted_at && b.is_active !== false).sort((a,b) => (a.name||'').localeCompare(b.name||''));
    classes = (cRes || []).sort((a,b) => (a.name||'').localeCompare(b.name||''));
    levels = lRes || [];
    programs = prgRes || [];
    if (student?.id) {
      studentProgress = (pRes || []).filter(p => p.student_id === student.id);
    }
  } catch (err) {
    console.warn('Could not load lookup data for edit modal:', err);
  }

  const initialName = draftData?.name ?? (student?.name || '');
  const initialNickname = draftData?.nickname ?? (student?.nickname || '');
  const initialGender = draftData?.gender ?? (student?.gender || '');
  const initialBirthplace = draftData?.birthplace ?? (student?.birthplace || '');
  const initialBirth = draftData?.birth_date ?? (student?.birth_date || '');
  const initialReligion = draftData?.religion ?? (student?.religion || '');
  const initialProvince = draftData?.province ?? (student?.province || '');
  let canonicalProv = initialProvince;
  if (canonicalProv && typeof PROVINCE_DISPLAY_MAP !== 'undefined') {
    for (const [fullName, shortName] of Object.entries(PROVINCE_DISPLAY_MAP)) {
      if (initialProvince.toLowerCase() === shortName.toLowerCase() || initialProvince.toLowerCase() === fullName.toLowerCase()) {
        canonicalProv = fullName;
        break;
      }
    }
  }

  const initialCity = draftData?.city ?? (student?.city || '');
  const initialDistrict = draftData?.district ?? (student?.district || '');
  const initialVillage = draftData?.village ?? (student?.village || '');
  const initialPin = draftData?.pin ?? (student?.pin || '');
  const initialBatchId = draftData?.batch_id ?? (student?.batch_id || '');
  const initialLevelId = draftData?.level_id ?? (student?.level_id || '');
  const initialActive = draftData?.is_active ?? (student?.is_active !== false);
  let currentPhotoUrl = draftData?.photo_url ?? (student?.photo_url || '');
  if (!currentPhotoUrl && student?.id) {
    try {
      const sb = await getSupabase();
      const { data: pData } = await sb.from('students').select('photo_url').eq('id', student.id).single();
      if (pData?.photo_url) {
        currentPhotoUrl = pData.photo_url;
        student.photo_url = pData.photo_url;
      }
    } catch (_) {}
  }

  // Build options for address dropdowns (empty placeholder first when unassigned)
  const provKeys = (typeof INDONESIA_REGIONS !== 'undefined') ? Object.keys(INDONESIA_REGIONS).sort((a, b) => a.localeCompare(b, 'en')) : [];
  const bfeProvOptions = `<option value="" ${!canonicalProv ? 'selected' : ''}>-- Select Province --</option>` + provKeys.map(p => {
    const isSel = canonicalProv && ((p.toLowerCase() === canonicalProv.toLowerCase()) || (p.toLowerCase() === initialProvince.toLowerCase()));
    return `<option value="${p}" ${isSel ? 'selected' : ''}>${escapeHtml(formatProvinceName(p))}</option>`;
  }).join('');

  const cityList = (canonicalProv && typeof INDONESIA_REGIONS !== 'undefined' && INDONESIA_REGIONS[canonicalProv]) ? INDONESIA_REGIONS[canonicalProv] : [];
  const bfeCityOptions = `<option value="" ${!initialCity ? 'selected' : ''}>-- Select Regency --</option>` + cityList.map(c => {
    const isSel = initialCity && ((c.toLowerCase() === initialCity.toLowerCase()) || (formatCityDistrict(c).toLowerCase() === formatCityDistrict(initialCity).toLowerCase()));
    return `<option value="${c}" ${isSel ? 'selected' : ''}>${escapeHtml(formatCityDistrict(c))}</option>`;
  }).join('');

  const distList = initialCity ? getDistrictsForCity(initialCity) : [];
  const bfeDistOptions = `<option value="" ${!initialDistrict ? 'selected' : ''}>-- Select District --</option>` + distList.map(d => {
    const isSel = initialDistrict && formatDistrictName(d).toLowerCase() === formatDistrictName(initialDistrict).toLowerCase();
    return `<option value="${d}" ${isSel ? 'selected' : ''}>${escapeHtml(formatDistrictName(d))}</option>`;
  }).join('');

  const villList = (initialCity && initialDistrict) ? getVillagesForDistrict(initialCity, initialDistrict) : [];
  const bfeVillOptions = `<option value="" ${!initialVillage ? 'selected' : ''}>-- Select Village --</option>` + villList.map(v => {
    const isSel = initialVillage && formatVillageName(v).toLowerCase() === formatVillageName(initialVillage).toLowerCase();
    return `<option value="${v}" ${isSel ? 'selected' : ''}>${escapeHtml(formatVillageName(v))}</option>`;
  }).join('');

  body.innerHTML = `
    <div style="display:flex;gap:1.25rem;align-items:flex-start;flex-wrap:wrap;">
      <!-- 3:4 Avatar Center-Crop Upload (Left) -->
      <div style="flex:0 0 150px;text-align:center;">
        <label class="form-label" style="display:block;margin-bottom:0.5rem;font-size: 12px;text-transform:uppercase;color:var(--clr-text-3);">3:4 Avatar</label>
        <div style="width:120px;height:160px;margin:0 auto;border-radius:10px;overflow:hidden;border:2px solid var(--clr-border);background:rgba(0,0,0,0.25);position:relative;">
          <img id="bfe-avatar-preview" src="${getBustedAvatarUrl(currentPhotoUrl, student?.name || '', student?.gender || '')}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${generateAvatarDataUri(student?.name || '', student?.gender || '')}';" alt="Avatar" style="width:100%;height:100%;object-fit:cover;" />
          <div id="bfe-avatar-loading" class="hidden" style="position:absolute;inset:0;background:var(--admin-bg-card, #111111);backdrop-filter: none;display:flex;align-items:center;justify-content:center;">
            <div class="spinner" style="width:20px;height:20px;"></div>
          </div>
        </div>
        <div style="margin-top:0.65rem;">
          <label for="bfe-avatar-file" class="btn btn-secondary btn-sm" style="cursor:pointer;font-size:12px;height:30px !important;line-height:30px !important;padding:0 10px;display:inline-flex;align-items:center;gap:4px;">
            ${getSvgIcon('camera', 14)} Upload (3:4)
          </label>
          <input type="file" id="bfe-avatar-file" accept="image/*" style="display:none;" />
          <div class="text-xs text-muted mt-1" style="font-size: 12px;line-height:1.3;">3:4 WebP &bull; Max 100 KB (Drive)</div>
        </div>
      </div>

      <!-- Main Fields (Right) -->
      <div class="room-student-form-grid" style="flex:1;min-width:300px;display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:0.75rem 1rem;">
        <div class="form-group mb-0" style="grid-column:span 2;">
          <label class="form-label">Full Name *</label>
          <input class="form-control" id="bfe-name" value="${escapeHtml(initialName)}" placeholder="e.g. Johnathan Doe">
        </div>

        <div class="form-group mb-0">
          <label class="form-label">Honorific &amp; Gender</label>
          <select class="form-control" id="bfe-gender">
            <option value="">-- Unassigned --</option>
            <option value="male" ${initialGender === 'male' ? 'selected' : ''}>Mister (Male)</option>
            <option value="female" ${initialGender === 'female' ? 'selected' : ''}>Miss (Female)</option>
          </select>
        </div>

        <div class="form-group mb-0" style="grid-column:span 3;">
          <label class="form-label" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span>Nickname (Protected Call Name)</span>
            <span style="font-size:12px;font-weight:var(--fw-body,400);color:var(--clr-text-3);">Select a word from full name</span>
          </label>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input class="form-control" id="bfe-nickname" value="${escapeHtml(initialNickname)}" placeholder="Select word below (optional)" readonly style="flex:1;min-width:160px;max-width:240px;cursor:default;">
            <div id="bfe-nickname-chips" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"></div>
          </div>
        </div>

        <div class="form-group mb-0">
          <label class="form-label">Birthplace (Tempat Lahir)</label>
          <input class="form-control" id="bfe-birthplace" value="${escapeHtml(initialBirthplace)}" placeholder="e.g. Praya, Mataram">
        </div>

        <div class="form-group mb-0">
          <label class="form-label">Date of Birth <span style="color:var(--grade-e);font-weight:var(--fw-strong);" title="Required">*</span></label>
          <input type="date" class="form-control" id="bfe-birth" value="${escapeHtml(initialBirth)}" required>
          <div style="font-size: 12px;color:var(--admin-text-muted, #94a3b8);margin-top:2px;line-height:1.25;">Required — used to calculate student age in the roster.</div>
        </div>

        <div class="form-group mb-0">
          <label class="form-label">Personal PIN (Reset)</label>
          <input type="text" class="form-control" id="bfe-pin" value="${escapeHtml(initialPin)}" placeholder="Leave blank to keep unchanged" autocomplete="new-password">
        </div>

        <div class="form-group mb-0">
          <label class="form-label">Religion</label>
          <select class="form-control" id="bfe-religion">
            <option value="">-- Select Religion --</option>
            ${['Islam', 'Christian', 'Catholic', 'Hindu', 'Buddhist', 'Confucian'].map(r => `<option value="${r}" ${String(initialReligion).toLowerCase() === r.toLowerCase() ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>

        <div class="room-student-geo-grid" style="grid-column:1/-1;display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:0.75rem;">
          <div class="form-group mb-0">
            <label class="form-label">Province</label>
            <select class="form-control" id="bfe-province">
              ${bfeProvOptions}
            </select>
          </div>

          <div class="form-group mb-0">
            <label class="form-label">Regency</label>
            <select class="form-control" id="bfe-city">
              ${bfeCityOptions}
            </select>
          </div>

          <div class="form-group mb-0">
            <label class="form-label">District (Kecamatan)</label>
            <select class="form-control" id="bfe-district">
              ${bfeDistOptions}
            </select>
          </div>

          <div class="form-group mb-0">
            <label class="form-label">Village (Desa / Kelurahan)</label>
            <select class="form-control" id="bfe-village">
              ${bfeVillOptions}
            </select>
          </div>
        </div>

        <div class="room-student-pair-grid" style="grid-column:1/-1;display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:1rem;">
          <div class="form-group mb-0">
            <label class="form-label">Assigned Batch</label>
            <select class="form-control" id="bfe-batch">
              <option value="">-- No Batch Assigned --</option>
              ${batches.map(b => `<option value="${b.id}" ${b.id === initialBatchId ? 'selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}
            </select>
          </div>

          <div class="form-group mb-0">
            <label class="form-label">Account Status</label>
            <select class="form-control" id="bfe-active">
              <option value="true"  ${initialActive ? 'selected' : ''}>Active</option>
              <option value="false" ${!initialActive  ? 'selected' : ''}>Inactive / Suspended</option>
            </select>
          </div>
        </div>

        ${(() => {
          if (!levels || levels.length === 0) return '';
          let options = '<option value="">-- Inherit from Batch --</option>';
          levels.forEach(lvl => {
            options += '<option value="' + lvl.id + '" ' + (lvl.id === initialLevelId ? 'selected' : '') + '>' + escapeHtml(lvl.name) + '</option>';
          });
          return `
            <div style="grid-column:1/-1; margin-top:0.25rem; border-top:1px solid var(--clr-border); padding-top:0.75rem;">
              <div style="background:rgba(0,0,0,0.1); padding:0.75rem 1rem; border-radius:10px; border:1px solid var(--clr-border); display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;">
                  <h4 style="margin:0; font-size: 14px; display:inline-flex; align-items:center; gap:6px;">
                    <span>${getSvgIcon('trending-up', 14)} Manual Level Assignment</span>
                  </h4>
                  <span class="badge badge-neutral" style="font-weight:var(--fw-body);">Applies instantly upon save</span>
                </div>
                <div class="form-group mb-0" style="min-width:240px;flex:1;max-width:340px;">
                  <select class="form-control" id="bfe-level" aria-label="Student's Current Level">
                    ${options}
                  </select>
                </div>
              </div>
            </div>
          `;
        })()}
      </div>
    </div>
  `;

  // Write-Ahead Buffer & Dirty Tracking
  const updateDraft = () => {
    window.isProfileDirty = true;
    const currentDraft = {
      name: document.getElementById('bfe-name').value,
      nickname: document.getElementById('bfe-nickname')?.value || '',
      gender: document.getElementById('bfe-gender').value,
      birth_date: document.getElementById('bfe-birth').value,
      religion: document.getElementById('bfe-religion')?.value || '',
      province: document.getElementById('bfe-province')?.value || '',
      city: document.getElementById('bfe-city')?.value || '',
      district: document.getElementById('bfe-district')?.value || '',
      village: document.getElementById('bfe-village')?.value || '',
      batch_id: document.getElementById('bfe-batch').value,
      pin: document.getElementById('bfe-pin').value,
      is_active: document.getElementById('bfe-active').value === 'true',
      level_id: document.getElementById('bfe-level')?.value || null
    };
    try {
      localStorage.setItem(draftKey, JSON.stringify(currentDraft));
    } catch (e) { /* ignore */ }
  };

  ['bfe-name', 'bfe-nickname', 'bfe-gender', 'bfe-birth', 'bfe-religion', 'bfe-province', 'bfe-city', 'bfe-district', 'bfe-village', 'bfe-batch', 'bfe-level', 'bfe-pin', 'bfe-active'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateDraft);
    document.getElementById(id)?.addEventListener('change', updateDraft);
  });

  // Dynamic Nickname Word Chips (Click any non-title word to fill #bfe-nickname)
  const renderBfeNicknameChips = () => {
    const chipsWrap = document.getElementById('bfe-nickname-chips');
    const nameInput = document.getElementById('bfe-name');
    const nickInput = document.getElementById('bfe-nickname');
    if (!chipsWrap || !nameInput || !nickInput || typeof window.getNicknameCandidateWords !== 'function') return;
    const { candidates } = window.getNicknameCandidateWords(nameInput.value || '');
    const curNick = (nickInput.value || '').trim().toLowerCase();
    chipsWrap.innerHTML = candidates.map(c => {
      const isAct = curNick === c.word.toLowerCase();
      return `<button type="button" class="btn btn-sm bfe-nick-chip" data-word="${escapeHtml(c.word)}" style="height:30px !important;padding:0 10px;border-radius:10px;border:1px solid ${isAct ? 'var(--primary-tactical)' : 'var(--clr-border)'};background:${isAct ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16)' : 'transparent'};color:${isAct ? 'var(--primary-tactical)' : 'inherit'};font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">${escapeHtml(c.word)}</button>`;
    }).join('');
    chipsWrap.querySelectorAll('.bfe-nick-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = btn.getAttribute('data-word') || '';
        nickInput.value = (nickInput.value.trim().toLowerCase() === w.toLowerCase()) ? '' : w;
        updateDraft();
        renderBfeNicknameChips();
      });
    });
  };
  renderBfeNicknameChips();
  document.getElementById('bfe-name')?.addEventListener('input', renderBfeNicknameChips);
  document.getElementById('bfe-nickname')?.addEventListener('input', renderBfeNicknameChips);

  // Cascading Address Dropdowns Linking (Province -> Regency -> District -> Village)
  const bfeProv = document.getElementById('bfe-province');
  const bfeCity = document.getElementById('bfe-city');
  const bfeDist = document.getElementById('bfe-district');
  const bfeVill = document.getElementById('bfe-village');

  const syncBfeVillages = () => {
    if (!bfeCity || !bfeDist || !bfeVill) return;
    if (!bfeCity.value || !bfeDist.value) {
      bfeVill.innerHTML = '<option value="" selected>-- Select Village --</option>';
      updateDraft();
      return;
    }
    const villages = getVillagesForDistrict(bfeCity.value, bfeDist.value);
    bfeVill.innerHTML = '<option value="">-- Select Village --</option>' + villages.map(v => `<option value="${v}">${escapeHtml(formatVillageName(v))}</option>`).join('');
    updateDraft();
  };

  const syncBfeDistricts = () => {
    if (!bfeCity || !bfeDist) return;
    if (!bfeCity.value) {
      bfeDist.innerHTML = '<option value="" selected>-- Select District --</option>';
      if (bfeVill) bfeVill.innerHTML = '<option value="" selected>-- Select Village --</option>';
      updateDraft();
      return;
    }
    const districts = getDistrictsForCity(bfeCity.value);
    bfeDist.innerHTML = '<option value="" selected>-- Select District --</option>' + districts.map(d => `<option value="${d}">${escapeHtml(formatDistrictName(d))}</option>`).join('');
    if (bfeVill) bfeVill.innerHTML = '<option value="" selected>-- Select Village --</option>';
    updateDraft();
  };

  bfeProv?.addEventListener('change', () => {
    if (!bfeProv.value) {
      if (bfeCity) bfeCity.innerHTML = '<option value="" selected>-- Select Regency --</option>';
      if (bfeDist) bfeDist.innerHTML = '<option value="" selected>-- Select District --</option>';
      if (bfeVill) bfeVill.innerHTML = '<option value="" selected>-- Select Village --</option>';
      updateDraft();
      return;
    }
    let cp = bfeProv.value;
    if (typeof PROVINCE_DISPLAY_MAP !== 'undefined') {
      for (const [fullName, shortName] of Object.entries(PROVINCE_DISPLAY_MAP)) {
        if (bfeProv.value.toLowerCase() === shortName.toLowerCase() || bfeProv.value.toLowerCase() === fullName.toLowerCase()) {
          cp = fullName;
          break;
        }
      }
    }
    const cities = (typeof INDONESIA_REGIONS !== 'undefined' && INDONESIA_REGIONS[cp]) ? INDONESIA_REGIONS[cp] : [];
    if (bfeCity) {
      bfeCity.innerHTML = '<option value="" selected>-- Select Regency --</option>' + cities.map(c => `<option value="${c}">${escapeHtml(formatCityDistrict(c))}</option>`).join('');
      if (bfeDist) bfeDist.innerHTML = '<option value="" selected>-- Select District --</option>';
      if (bfeVill) bfeVill.innerHTML = '<option value="" selected>-- Select Village --</option>';
    }
    updateDraft();
  });

  bfeCity?.addEventListener('change', syncBfeDistricts);
  bfeDist?.addEventListener('change', syncBfeVillages);

  // Avatar Upload Listener (3:4 Center-Crop Engine)
  const avatarFileInput = document.getElementById('bfe-avatar-file');
  avatarFileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const loading = document.getElementById('bfe-avatar-loading');
    loading?.classList.remove('hidden');

    try {
      const selBatchId = document.getElementById('bfe-batch')?.value || student?.batch_id || '';
      const bObj = (batches || []).find(b => b.id === selBatchId);
      const pId = bObj?.program_id || student?.program_id || '';
      const pObj = (programs || []).find(p => p.id === pId);
      const instNameRaw = bObj?.programs?.institutions?.name || pObj?.institutions?.name || student?.institutions?.name || 'CEC';
      const instCode = String(instNameRaw).toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
      const progName = bObj?.programs?.name || pObj?.name || student?.programs?.name || '';
      const batchName = bObj?.name || student?.batches?.name || '';
      const stuName = document.getElementById('bfe-name')?.value.trim() || initialName || student?.name || '';
      if (!stuName) throw new Error('Please enter Student Full Name before uploading photo.');

      const avatarUrl = await uploadStudentAvatar(file, student?.id, {
        institution: instCode,
        program: progName,
        batch: batchName,
        nis: student?.nis || '',
        studentName: stuName
      });
      currentPhotoUrl = avatarUrl;
      document.getElementById('bfe-avatar-preview').src = getBustedAvatarUrl(avatarUrl, stuName, initialGender);
      updateDraft();
      showToast('Student avatar uploaded to Google Drive (<=100 KB 3:4).', 'success');
    } catch (err) {
      showToast('Avatar processing error: ' + err.message, 'error');
    } finally {
      loading?.classList.add('hidden');
      avatarFileInput.value = '';
    }
  });

  // Close & Cancel buttons with Unsaved Changes Guard
  const bfeCloseBtn = document.getElementById('bfe-close');
  if (bfeCloseBtn) bfeCloseBtn.onclick = () => handleGuardClose(modal, () => localStorage.removeItem(draftKey));
  const bfeCancelBtn = document.getElementById('bfe-cancel');
  if (bfeCancelBtn) bfeCancelBtn.onclick = () => handleGuardClose(modal, () => localStorage.removeItem(draftKey));

  // Save Changes
  const newSaveBtn = saveBtn.cloneNode(true);
  saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);

  newSaveBtn.onclick = async () => {
    const name = document.getElementById('bfe-name').value.trim();
    if (!name) { showToast('Student name is required.', 'error'); return; }

    const birthVal = document.getElementById('bfe-birth').value.trim();
    if (!birthVal) {
      showToast('Date of Birth is required. Please enter the student\'s birthdate.', 'error');
      document.getElementById('bfe-birth').focus();
      return;
    }

    const selectedBatchId = document.getElementById('bfe-batch').value || null;
    let selectedProgramId = student?.program_id || null;
    let selectedInstitutionId = student?.institution_id || null;
    if (selectedBatchId && batches) {
      const bObj = batches.find(b => b.id === selectedBatchId);
      if (bObj && bObj.program_id) {
        selectedProgramId = bObj.program_id;
        selectedInstitutionId = bObj.programs?.institution_id || (programs || []).find(p => p.id === bObj.program_id)?.institution_id || null;
      }
    }

    const rawNick = document.getElementById('bfe-nickname')?.value.trim().replace(/\s+/g, ' ') || '';
    let validNick = rawNick || null;
    if (rawNick && typeof window.getNicknameCandidateWords === 'function') {
      const { candidates } = window.getNicknameCandidateWords(name);
      const matched = candidates.find(c => c.word.toLowerCase() === rawNick.toLowerCase());
      if (matched) validNick = matched.word;
    }

    const payload = {
      name,
      gender:         document.getElementById('bfe-gender').value || null,
      birthplace:     ((typeof window.normalizeBirthplace === 'function') ? window.normalizeBirthplace(document.getElementById('bfe-birthplace')?.value, name) : document.getElementById('bfe-birthplace')?.value.trim()) || null,
      birth_date:     document.getElementById('bfe-birth').value  || null,
      religion:       document.getElementById('bfe-religion')?.value.trim() || null,
      province:       document.getElementById('bfe-province')?.value.trim() || null,
      nickname:       validNick,
      city:           document.getElementById('bfe-city')?.value.trim() || null,
      district:       document.getElementById('bfe-district')?.value.trim() || null,
      village:        document.getElementById('bfe-village')?.value.trim() || null,
      batch_id:       selectedBatchId,
      program_id:     selectedProgramId,
      institution_id: selectedInstitutionId,
      level_id:       document.getElementById('bfe-level')?.value   || null,
      is_active:      document.getElementById('bfe-active').value === 'true',
      program_status: document.getElementById('bfe-active').value === 'true'
        ? ((student?.program_status === 'ALUMNI') ? 'ALUMNI' : 'ACTIVE')
        : 'INACTIVE',
      photo_url:      (currentPhotoUrl && !/^data:image\//i.test(currentPhotoUrl)) ? currentPhotoUrl : null,
    };
    const pinVal = document.getElementById('bfe-pin').value.trim();
    if (pinVal) {
      payload.pin_hash = await sha256(pinVal);
      payload.pin = pinVal;
    } else if (!student?.id) {
      payload.pin = '1234';
      payload.pin_hash = await sha256('1234');
    }

    newSaveBtn.disabled = true;
    newSaveBtn.textContent = 'Saving...';
    try {
      const sb = await getSupabase();
      let finalStudentId = student?.id;

      if (finalStudentId) {
        await adminUpdate('students', finalStudentId, payload);
        await setCachedStudentPhoto(finalStudentId, currentPhotoUrl || '');
        showToast('Student updated successfully.', 'success');
      } else {
        // Pre-check for duplicate student in the same institution and program
        const normNew = normalizeStudentNameForMatch(name);
        let dupQ = sb.from('students').select('id, name').is('deleted_at', null);
        if (selectedInstitutionId) dupQ = dupQ.eq('institution_id', selectedInstitutionId);
        if (selectedProgramId) dupQ = dupQ.eq('program_id', selectedProgramId);
        const { data: existingRows } = await dupQ;
        const dupMatch = (existingRows || []).find(r => normalizeStudentNameForMatch(r.name) === normNew);
        if (dupMatch) {
          showToast(`Student "${dupMatch.name}" already exists in this institution & program. Cannot add duplicate.`, 'warning');
          newSaveBtn.disabled = false;
          newSaveBtn.textContent = 'Save Changes';
          return;
        }

        const created = await adminInsert('students', payload);
        finalStudentId = created.id;
        showToast('Student created successfully.', 'success');

        // Initialize progress for eligible classes
        if (selectedProgramId && created?.id) {
          let classQ = sb.from('classes').select('id').eq('is_active', true).eq('program_id', selectedProgramId);
          if (selectedInstitutionId) classQ = classQ.or(`institution_id.eq.${selectedInstitutionId},institution_id.is.null`);
          const { data: pClasses } = await classQ;
          if (pClasses && pClasses.length > 0) {
            const pPayload = pClasses.map(c => ({
              student_id: created.id,
              class_id: c.id,
              unlocked_level: 1
            }));
            await sb.from('progress').upsert(pPayload, { onConflict: 'student_id,class_id', ignoreDuplicates: true });
          }
        }
      }



      window.isProfileDirty = false;
      localStorage.removeItem(draftKey);
      modal.classList.add('hidden');
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      showToast(err.message || 'Save failed.', 'error');
    } finally {
      newSaveBtn.disabled = false;
      newSaveBtn.textContent = 'Save Changes';
    }
  };

  modal.classList.remove('hidden');
}

export async function showStudentDossierModal(studentId) {
  if (typeof window.showStudentDossierModal === 'function') {
    return window.showStudentDossierModal(studentId);
  }
}

/**
 * Open zoomed student photo viewer with Prev/Next navigation, Camera/Upload, and interactive 3:4 Crop & Zoom.
 */
export function openStudentPhotoZoomModal(studentId) {
  const roster = (typeof studentGrid !== 'undefined' && Array.isArray(studentGrid?.filteredData) && studentGrid.filteredData.length > 0)
    ? studentGrid.filteredData
    : ((typeof studentGrid !== 'undefined' && Array.isArray(studentGrid?.rawData) && studentGrid.rawData.length > 0)
      ? studentGrid.rawData
      : (Array.isArray(window._lastRosterStudents) ? window._lastRosterStudents : []));
  let currentIndex = roster.findIndex(s => s.id === studentId);
  if (currentIndex === -1 && roster.length > 0) currentIndex = 0;

  let modal = document.getElementById('student-photo-zoom-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'student-photo-zoom-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.84);backdrop-filter: none;padding:10px;opacity:1;pointer-events:auto;';
    document.body.appendChild(modal);
  }

  let pendingSource = null;
  let isReplaceMode = false;
  let activeCropper = null;
  let isSaving = false;
  let isAiProcessing = false;

  const destroyCropper = () => {
    if (activeCropper) {
      try { activeCropper.destroy(); } catch {}
      activeCropper = null;
    }
  };

  const revokePreview = () => {
    destroyCropper();
    pendingSource = null;
  };

  const closeModal = () => {
    revokePreview();
    isReplaceMode = false;
    modal.style.display = 'none';
    document.removeEventListener('keydown', onKeyDown);
  };

  const onKeyDown = (e) => {
    if (modal.style.display === 'none') return;
    if (e.key === 'Escape') closeModal();
    else if (!isReplaceMode && !isSaving && e.key === 'ArrowLeft' && roster.length > 1) {
      currentIndex = (currentIndex - 1 + roster.length) % roster.length;
      renderModal();
    } else if (!isReplaceMode && !isSaving && e.key === 'ArrowRight' && roster.length > 1) {
      currentIndex = (currentIndex + 1) % roster.length;
      renderModal();
    }
  };

  const renderModal = async () => {
    const stu = roster[currentIndex];
    if (!stu) {
      closeModal();
      return;
    }
    destroyCropper();
    const stuName = stu.displayName || stu.name || 'Student';
    const domImgSrc = document.querySelector(`img[data-stu-pic-id="${stu.id}"]`)?.getAttribute('src') || '';
    const rawPhoto = getCachedStudentPhoto(stu.id) || stu.photo_url || domImgSrc || '';
    const nisText = stu.nis ? `NIS ${stu.nis}` : 'No NIS';
    const batchText = stu.batches?.name || stu.batch_name || '';
    const metaText = [batchText, nisText].filter(Boolean).join(' · ');

    const hasRealPhoto = Boolean(rawPhoto && !rawPhoto.startsWith('data:image/svg+xml'));
    const canAiReframe = Boolean((pendingSource || hasRealPhoto) && !isSaving && !isAiProcessing);

    const afterContentHtml = isAiProcessing
      ? `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--primary-tactical);font-size:12px;text-align:center;padding:10px;width:100%;">
          <span style="font-size:20px;font-weight:var(--fw-strong);">AI</span>
          <span style="font-weight:var(--fw-strong);">Reframing 3:4 &amp; applying f/1.8 bokeh...</span>
          <span style="color:var(--clr-text-3, #94a3b8);">Preserving identity &amp; expression</span>
        </div>`
      : pendingSource
      ? `<div style="display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;">
          <div id="spzm-crop-stage" style="width:100%;max-width:240px;aspect-ratio:3/4;border-radius:10px;background:#020617;cursor:grab;" title="Drag to pan · Scroll or slide to zoom"></div>
          <div style="display:flex;align-items:center;gap:10px;width:100%;max-width:260px;height:30px;">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-3, #94a3b8);white-space:nowrap;">ZOOM</span>
            <input type="range" id="spzm-zoom-slider" min="1" max="3" step="0.02" value="1" style="flex:1;accent-color:var(--quad-c);cursor:pointer;">
            <span id="spzm-zoom-val" style="font-size:12px;font-weight:var(--fw-strong);color:var(--primary-tactical);min-width:34px;text-align:right;font-variant-numeric:tabular-nums;">1.0×</span>
            <button type="button" id="spzm-crop-reset" class="btn btn-secondary" style="height:30px;padding:0 10px;font-size:12px;">Reset</button>
          </div>
        </div>`
      : `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--clr-text-3, #94a3b8);font-size:12px;text-align:center;padding:10px;width:100%;">
          <span style="font-size:24px;color:var(--primary-tactical);">+</span>
          <span>Click here to upload new photo</span>
          <span style="font-size:12px;color:var(--clr-text-3, #94a3b8);">Supports crop &amp; zoom (3:4 portrait)</span>
        </div>`;

    modal.innerHTML = `
      <div class="modal-card" style="width:min(780px, 96vw);max-height:85vh;display:flex;flex-direction:column;background:var(--admin-card-bg, #111111);border:1px solid var(--clr-border, rgba(148,163,184,0.22));border-radius:10px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.6);" onclick="event.stopPropagation();">
        <div style="height:60px;min-height:60px;padding:0 10px;display:flex;align-items:center;justify-content:space-between;background:var(--hdr-dark, #111111);gap:10px;">
          <div style="min-width:0;">
            <div style="font-size:16px;font-weight:var(--fw-strong);color:#ffffff;white-space:nowrap;overflow:hidden;text-transform:uppercase;">${escapeHtml(stuName)}</div>
            <div style="font-size:12px;color:#b8c2d4;font-variant-numeric:tabular-nums;">${escapeHtml(metaText)} (${currentIndex + 1} / ${Math.max(1, roster.length)})</div>
          </div>
        </div>

        <div style="padding:10px;flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;">
          <div style="display:flex;align-items:center;justify-content:center;gap:10px;width:100%;">
            <button type="button" id="spzm-prev" style="height:40px;min-width:40px;padding:0 10px;border:none;border-radius:10px;background:var(--dark-chrome, #222222);color:#ffffff;font-size:20px;font-weight:var(--fw-strong);cursor:pointer;${(roster.length <= 1 || isReplaceMode) ? 'opacity:0.35;pointer-events:none;' : ''}" title="Previous Student (←)">‹</button>
            <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div style="display:flex;flex-direction:column;gap:10px;background:rgba(2,6,23,0.45);border:1px solid var(--clr-border, rgba(148,163,184,0.18));border-radius:10px;padding:10px;align-items:center;justify-content:center;min-height:300px;">
                <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-2, #cbd5e1);text-transform:uppercase;">BEFORE</span>
                ${renderStudentAvatarImg(rawPhoto, stuName, stu.gender, 'width:100%;max-width:240px;aspect-ratio:3/4;border-radius:10px;object-fit:cover;')}
              </div>
              <div id="spzm-after-drop" style="display:flex;flex-direction:column;gap:10px;background:rgba(2,6,23,0.45);border:1px dashed var(--primary-tactical);border-radius:10px;padding:10px;align-items:center;justify-content:center;min-height:300px;${!pendingSource ? 'cursor:pointer;' : ''}">
                <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--primary-tactical);text-transform:uppercase;">AFTER</span>
                ${afterContentHtml}
              </div>
            </div>
            <button type="button" id="spzm-next" style="height:40px;min-width:40px;padding:0 10px;border:none;border-radius:10px;background:var(--dark-chrome, #222222);color:#ffffff;font-size:20px;font-weight:var(--fw-strong);cursor:pointer;${(roster.length <= 1 || isReplaceMode) ? 'opacity:0.35;pointer-events:none;' : ''}" title="Next Student (→)">›</button>
          </div>
          <input type="file" id="spzm-file-input" accept="image/*" class="hidden">
        </div>

        <div style="height:60px;min-height:60px;padding:0 10px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--tier-inset, #eef3f6);">
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" id="spzm-close" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-e, #b91c2e);color:#ffffff;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;" title="Close (Esc)">CLOSE</button>
            <button type="button" id="spzm-ai-reframe" class="btn btn-secondary" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;font-weight:var(--fw-strong);border-color:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45);color:var(--primary-tactical);" ${!canAiReframe ? 'disabled' : ''}>${isAiProcessing ? 'Processing...' : (pendingSource ? 'Regenerate AI' : 'AI Reframe (f/1.8)')}</button>
            ${pendingSource ? `<button type="button" id="spzm-switch-upload" class="btn btn-secondary" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;" ${(isSaving || isAiProcessing) ? 'disabled' : ''}>Upload Other</button>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            ${pendingSource ? `<button type="button" id="spzm-cancel-replace" class="btn btn-secondary" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;font-weight:var(--fw-strong);" ${(isSaving || isAiProcessing) ? 'disabled' : ''}>Clear</button>` : ''}
            <button type="button" id="spzm-confirm-replace" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-a, #15803d);color:#ffffff;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${(!pendingSource || isSaving || isAiProcessing) ? 'opacity:0.45;cursor:not-allowed;' : ''}" ${(!pendingSource || isSaving || isAiProcessing) ? 'disabled' : ''}>${isSaving ? 'Uploading...' : 'Confirm Replace'}</button>
          </div>
        </div>
      </div>
    `;

    modal.onclick = (e) => { if (e.target === modal && !isSaving) closeModal(); };
    document.getElementById('spzm-close')?.addEventListener('click', () => { if (!isSaving) closeModal(); });
    document.getElementById('spzm-prev')?.addEventListener('click', () => {
      if (roster.length <= 1 || isReplaceMode) return;
      currentIndex = (currentIndex - 1 + roster.length) % roster.length;
      renderModal();
    });
    document.getElementById('spzm-next')?.addEventListener('click', () => {
      if (roster.length <= 1 || isReplaceMode) return;
      currentIndex = (currentIndex + 1) % roster.length;
      renderModal();
    });

    const fileInput = document.getElementById('spzm-file-input');
    const openPicker = () => { if (!isSaving) fileInput?.click(); };

    if (!pendingSource) {
      document.getElementById('spzm-after-drop')?.addEventListener('click', openPicker);
    }
    document.getElementById('spzm-switch-upload')?.addEventListener('click', openPicker);

    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      revokePreview();
      pendingSource = file;
      isReplaceMode = true;
      renderModal();
    });

    document.getElementById('spzm-cancel-replace')?.addEventListener('click', () => {
      if (isSaving || isAiProcessing) return;
      revokePreview();
      isReplaceMode = false;
      renderModal();
    });

    document.getElementById('spzm-ai-reframe')?.addEventListener('click', async () => {
      if (isSaving || isAiProcessing) return;
      const sourceToProcess = pendingSource || (hasRealPhoto ? rawPhoto : null);
      if (!sourceToProcess) return;

      isAiProcessing = true;
      isReplaceMode = true;
      renderModal();
      try {
        const reqBody = {};
        if (typeof sourceToProcess === 'string') {
          if (sourceToProcess.startsWith('data:')) {
            reqBody.imageBase64 = sourceToProcess;
          } else {
            reqBody.imageUrl = sourceToProcess;
          }
        } else if (sourceToProcess instanceof Blob) {
          reqBody.imageBase64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Failed to read image file.'));
            reader.readAsDataURL(sourceToProcess);
          });
        }

        const sb = await getSupabase();
        const { data, error } = await sb.functions.invoke('enhance-student-photo', { body: reqBody });
        if (error) throw error;
        if (!data?.ok || !data?.dataUrl) {
          throw new Error(data?.error || 'AI photo reframe failed.');
        }

        revokePreview();
        pendingSource = data.dataUrl;
        showToast(`AI Reframe ready (key ${data.keyIndexUsed || 1}/${data.totalKeys || 1}). Review & Confirm Replace.`, 'success');
      } catch (aiErr) {
        showToast('AI Reframe failed: ' + (aiErr?.message || aiErr), 'error');
      } finally {
        isAiProcessing = false;
        renderModal();
      }
    });

    if (pendingSource) {
      const stageEl = document.getElementById('spzm-crop-stage');
      if (stageEl) {
        try {
          activeCropper = await mountPhotoCropper(stageEl, pendingSource, {
            sliderEl: document.getElementById('spzm-zoom-slider'),
            zoomLabelEl: document.getElementById('spzm-zoom-val'),
            resetBtnEl: document.getElementById('spzm-crop-reset')
          });
        } catch (cropErr) {
          showToast('Failed to load image for cropping: ' + (cropErr?.message || ''), 'error');
        }
      }
    }

    document.getElementById('spzm-confirm-replace')?.addEventListener('click', async () => {
      if (!pendingSource || isSaving) return;
      isSaving = true;
      const uploadTarget = activeCropper ? activeCropper.exportCroppedDataUrl(900, 1200) : pendingSource;
      renderModal();
      try {
        const instCode = String(stu.institutions?.name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
        const newUrl = await uploadStudentAvatar(uploadTarget, stu.id, {
          institution: instCode,
          program: stu.programs?.name || '',
          batch: stu.batches?.name || stu.batch_name || '',
          nis: stu.nis || '',
          studentName: stuName
        });
        const sb = await getSupabase();
        const { error } = await sb.from('students').update({ photo_url: newUrl }).eq('id', stu.id);
        if (error) throw error;

        stu.photo_url = newUrl;
        await setCachedStudentPhoto(stu.id, newUrl);
        if (typeof clearAdminCache === 'function') clearAdminCache('students');

        const busted = getBustedAvatarUrl(newUrl, stuName, stu.gender);
        document.querySelectorAll(`img[data-stu-pic-id="${stu.id}"]`).forEach(img => { img.src = busted; });

        showToast('Student photo replaced successfully.', 'success');
        revokePreview();
        isReplaceMode = false;
      } catch (err) {
        showToast('Failed to replace photo: ' + (err.message || err), 'error');
      } finally {
        isSaving = false;
        renderModal();
      }
    });
  };

  document.removeEventListener('keydown', onKeyDown);
  document.addEventListener('keydown', onKeyDown);
  modal.style.display = 'flex';
  renderModal();
}

window.openStudentPhotoZoomModal = openStudentPhotoZoomModal;

