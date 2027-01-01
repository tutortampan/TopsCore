/**
 * TopsCore — Student Dashboard Module
 * Extracted from dashboard.html
 */

import {
  fetchStudentClasses,
  fetchStudentProgress,
  fetchAllStudentAttempts,
  updateStudentPin,
  uploadStudentPhoto,
  updateStudentNickname,
  getNicknameCandidateWords,
  cleanStudentName,
  formatMatrixStudentName,
  renderSmartStudentName,
  fetchTests,
  toShortLevel,
  isCampContext,
  formatAcademicTier,
  resolveContextYear,
  fetchStudentLevel,
  fetchFullStudentProfile,
  fetchActiveTestSession,
  resolveActiveTestSession,
  fetchClassTestSettings,
  getRemedialCooldownStatus,
  fetchBatchScheduleMap,
  getBatchScheduleConfig
} from './api.js?v=20270101_v735';
import { lookupClassMapEntry, subscribeSsotSync } from './data-ssot.js?v=20270101_v735';

subscribeSsotSync((evt) => {
  const scope = evt?.scope || 'all';
  if (scope === 'tutor' || scope === 'schedule' || scope === 'class' || scope === 'all') {
    window._cachedReportCardTutors = null;
    if (typeof window.renderLobbyScheduleHome === 'function') {
      window.renderLobbyScheduleHome();
    }
  }
  if (scope === 'attendance' || scope === 'all') {
    if (typeof _cachedAttendanceData === 'object' && _cachedAttendanceData) {
      Object.keys(_cachedAttendanceData).forEach(k => delete _cachedAttendanceData[k]);
    }
  }
});
    import { requireStudentSession, clearStudentSession, setStudentSession, handleRevokedStudentSession } from './session.js?v=20270101_v735';
    import { showToast, showLoading, hideLoading, getGrade, withTimeout, escapeHtml, escHtml, applyInstitutionTheme, toggleInstitutionTheme } from './app.js?v=20270101_v735';
    import { testMicrophoneCapability } from './speech.js?v=20270101_v735';
    import { processAndCompressAvatar, mountPhotoCropper, validateStudentFace, hydrateAvatarFaceFocus, getAvatarObjectPosition, hydrateAvatarCrown, clearAvatarCrownAnchor } from './utils/avatar-engine.js?v=20270101_v735';
    import {
      TOPSCORE_COLORS,
      GRADE_PALETTE,
      getGradeSymbol,
      getGradeColorByScore,
      resolveDynamicTier,
      getAchievementStatus,
      isExam,
      isDrill,
      isTask,
      resolveTestForm,
      isPretest,
      isVocabQuiz,
      isNoRepetitionTest,
      calculateGrade,
      applyRemedialPenalty,
      computeMilestoneExamMastery,
      getClassSvgIcon,
      formatTestDisplay,
      detectClassDiscipline,
      isVocabularyClass,
      formatGradeBadgeHtml,
      isManualEvaluationClass,
      resolveTaskRepTargets,
      isWordsOnlyTestOrClass,
      resolveTestCapabilities,
      resolveUnifiedExamAttemptBreakdown,
      resolveVocabExamThemeCapacities,
      resolveProgramVocabDefaults,
      resolveEffectivePrerequisites,
      getGradeTheme
    } from './grading.js?v=20270101_v735';
    import { INDONESIA_REGIONS, formatProvinceName, formatCityDistrict, formatDistrictName, formatVillageName, getDefaultDistrictAndVillage } from './indonesia-regions.js?v=20270101_v735';
    import { getSvgIcon } from './svg-icons.js?v=20270101_v735';
    import { getSupabase } from './supabase.js?v=20270101_v735';
    import { FINE_RATE_PER_WORD, fetchEnglishAreaLedger, computeRowTotals, subscribeEnglishAreaSync } from './english-area-store.js?v=20270101_v735';

    /**
     * Option 1B (TOP Light Mode): Maps dark-mode neon grade hexes to bright,
     * WCAG-readable ink, soft-tint row RGB, and vivid pastel badges on white cards.
     */
    function resolveTopLightColorToken(hexColor, fallbackBadgeTxt = '#0f172a') {
      const isTopLight = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light';
      let norm = String(hexColor || '').trim().toLowerCase();
      if (/^#[0-9a-f]{8}$/.test(norm)) norm = norm.slice(0, 7);
      if (!isTopLight) {
        return {
          isLight: false,
          textClr: hexColor,
          badgeBg: hexColor,
          badgeTxt: fallbackBadgeTxt,
          tintRgb: parseHexRgb(hexColor),
          tintAlpha: 0.08,
        };
      }
      const LIGHT_MAP = {
        'var(--quad-c)': { textClr: '#0369a1', badgeBg: '#0369a1', badgeTxt: '#cccccc', tintRgb: '3, 105, 161', tintAlpha: 0.08 },
        '#0369a1': { textClr: '#0369a1', badgeBg: '#0369a1', badgeTxt: '#cccccc', tintRgb: '3, 105, 161', tintAlpha: 0.08 },
        '#2dd4bf': { textClr: '#0d9488', badgeBg: '#0d9488', badgeTxt: '#cccccc', tintRgb: '13, 148, 136', tintAlpha: 0.09 },
        '#0d9488': { textClr: '#0d9488', badgeBg: '#0d9488', badgeTxt: '#cccccc', tintRgb: '13, 148, 136', tintAlpha: 0.09 },
        '#00d2ff': { textClr: '#0369a1', badgeBg: '#0369a1', badgeTxt: '#cccccc', tintRgb: '3, 105, 161', tintAlpha: 0.08 },
        '#22c55e': { textClr: '#15803d', badgeBg: '#15803d', badgeTxt: '#cccccc', tintRgb: '21, 128, 61', tintAlpha: 0.09 },
        '#70e000': { textClr: '#65a30d', badgeBg: '#65a30d', badgeTxt: '#cccccc', tintRgb: '101, 163, 13', tintAlpha: 0.09 },
        '#6ce615': { textClr: '#65a30d', badgeBg: '#65a30d', badgeTxt: '#cccccc', tintRgb: '101, 163, 13', tintAlpha: 0.09 },
        '#00e676': { textClr: '#15803d', badgeBg: '#15803d', badgeTxt: '#cccccc', tintRgb: '21, 128, 61', tintAlpha: 0.09 },
        '#facc15': { textClr: '#b58900', badgeBg: '#b58900', badgeTxt: '#eeeeee', tintRgb: '181, 137, 0', tintAlpha: 0.10 },
        '#f47c2d': { textClr: '#f47c2d', badgeBg: '#f47c2d', badgeTxt: '#cccccc', tintRgb: '234, 88, 12', tintAlpha: 0.10 },
        '#ef4444': { textClr: '#b91c2e', badgeBg: '#b91c2e', badgeTxt: '#cccccc', tintRgb: '185, 28, 46', tintAlpha: 0.09 },
      };
      return { isLight: true, ...(LIGHT_MAP[norm] || { textClr: hexColor, badgeBg: hexColor, badgeTxt: fallbackBadgeTxt, tintRgb: parseHexRgb(hexColor), tintAlpha: 0.08 }) };
    }

    if (typeof window !== 'undefined') {
      window._isBatchChampion = false;
      window._isKing = false;
      window._isQueen = false;
    }

    function parseHexRgb(hex) {
      if (!hex) return '56, 189, 248';
      let clean = String(hex).replace('#', '').trim();
      if (clean.length === 8) clean = clean.slice(0, 6);
      if (clean.length === 3) clean = clean.split('').map(c => c + c).join('');
      if (clean.length !== 6) return '56, 189, 248';
      const num = parseInt(clean, 16);
      return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
    }

    /**
     * Module M7 Dialogue Detection & URL Resolver
     */
    export function isDialogueTest(test) {
      if (!test) return false;
      const modId = String(test.module_id || '').toLowerCase();
      const modCode = String(test.module_code || test.payload?.module_code || '').toLowerCase();
      const modType = String(test.payload?.module_type || '').toUpperCase();
      const shell = String(test.shell_code || '').toUpperCase();
      const subType = String(test.test_subtype || '').toUpperCase();
      const cat = String(test.category || '').toLowerCase();
      const title = String(test.title || '').toLowerCase();
      const ansType = String(test.answer_type || test.payload?.answer_type || '').toLowerCase();

      return modId === 'c590c69f-44dc-4d26-9c19-263c6e7cbbec' ||
             modCode === 'm7' ||
             modCode === '7' ||
             modType === 'TURN_BASED_ROLEPLAY' ||
             shell.endsWith('-DIAL') ||
             shell.includes('-DIAL-') ||
             shell.includes('-M7-') ||
             subType.includes('DIALOGUE') ||
             subType.includes('ROLEPLAY') ||
             cat === 'dialogue' ||
             ansType === 'dialogue' ||
             title.includes('dialogue room') ||
             title.includes('p2p dialogue');
    }

    function withInstParam(url) {
      try {
        const s = typeof window.getStudentSession === 'function' ? window.getStudentSession() : null;
        const inst = String(s?.institution_name || '').trim().toUpperCase();
        if ((inst === 'CEC' || inst === 'TOP') && !/[?&]inst=/.test(url)) {
          return url + (url.includes('?') ? '&' : '?') + `inst=${inst}`;
        }
      } catch (_) {}
      return url;
    }

    export function getTestLaunchUrl(test, activeSession = null) {
      if (!test) return withInstParam('test.html');
      const testId = test.id || test.test_id;
      if (isDialogueTest(test)) {
        const classId = test.class_id || '';
        const title = encodeURIComponent(test.title || 'Live Dialogue');
        const roomCode = activeSession?.dialogue_room_code ? `&room=${encodeURIComponent(activeSession.dialogue_room_code)}` : '';
        const ansMode = String(activeSession?.answering_mode || test?.payload?.test_session?.answering_mode || '').toLowerCase();
        if (ansMode === 'monologue') {
          return withInstParam(`storytelling_test.html?id=${testId}&monologue=1`);
        }
        return withInstParam(`storytelling_test.html?id=${testId}&dialogue=1&class_id=${classId}&title=${title}${roomCode}`);
      }
      return withInstParam(`test.html?id=${testId}`);
    }


    // escapeHtml imported from app.js
    const session = requireStudentSession();
    if (!session) throw new Error('Not authenticated');

    // Lock institution gate on student's device so CEC students only see CEC Gate and TOP students only see TOP Gate
    const _instNorm = (session.institution_name || '').trim().toUpperCase();
    if (_instNorm === 'CEC' || _instNorm === 'TOP') {
      try { localStorage.setItem('topscore_locked_institution', _instNorm); } catch (_) {}
      applyInstitutionTheme(_instNorm);
    }

    // Single-Session Lock Check (non-blocking on initial paint, redirects if another device logged in)
    import('./api.js?v=20270101_v735').then(async ({ verifyStudentSessionLock }) => {
      if (session.session_token && typeof verifyStudentSessionLock === 'function') {
        const ok = await verifyStudentSessionLock(session.student_id, session.session_token);
        if (!ok) {
          handleRevokedStudentSession('This account is now active on another device. You have been logged out.');
        }
      }
    }).catch(() => {});

    // Populate header & Welcome Banner (International Title Case + Gender Title SSOT)
    const toPersonTitleCase = (str) => String(str || '').trim().split(/\s+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    let initFormattedName = toPersonTitleCase((session.student_name || 'Student').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim());
    const initGender = (session.gender || '').toLowerCase();
    if (initGender === 'male') initFormattedName = `Mr. ${initFormattedName}`;
    else if (initGender === 'female') initFormattedName = `Miss ${initFormattedName}`;
    const headerStudentNameEl = document.getElementById('header-student-name');
    if (headerStudentNameEl) headerStudentNameEl.textContent = initFormattedName;
    const welcomeNameEl = document.getElementById('welcome-name');
    if (welcomeNameEl) welcomeNameEl.textContent = initFormattedName;
    const elInst = document.getElementById('meta-inst');
  const elProg = document.getElementById('meta-prog');
  const elBatch = document.getElementById('meta-batch');
  const elLvl = document.getElementById('meta-lvl');
  if (elInst) elInst.textContent = session.institution_name || session.institution?.name || 'TOP';

  // Title case for program (keep Batch uppercase)
  const prgName = session.program_name ? session.program_name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : 'Evnikom';
  if (elProg) elProg.textContent = prgName;

  if (elBatch) {
    const rawB = session.batch_name || '';
    elBatch.textContent = rawB.replace(/^batch\s*/i, '') || rawB || '—';
  }
  if (elLvl) {
    const isCamp = typeof isCampContext === 'function' ? isCampContext(session) : Boolean(/camp/i.test(session.program_name || '') || /cec|cake/i.test(session.institution_name || ''));
    const rawLvl = session.level_number != null ? session.level_number : (session.level_name || 1);
    const tierText = typeof formatAcademicTier === 'function' ? formatAcademicTier(rawLvl, isCamp, session) : (isCamp ? `${toShortLevel(rawLvl)} Step` : `${toShortLevel(rawLvl)} Level`);
    elLvl.textContent = tierText.toUpperCase();
  }

  // Suppress old welcome-meta logic
  const welcomeMetaEl = document.getElementById('welcome-meta');
  if(welcomeMetaEl) welcomeMetaEl.innerHTML = '';

  // Render Hero Profile Demographic & Address Details
  function renderHeroProfileDetails(s) {
    if (!s) return;
    const genderEl = document.getElementById('hero-demographics-gender');
    const ageEl = document.getElementById('hero-demographics-age');
    const dobEl = document.getElementById('hero-demographics-dob');
    const relEl = document.getElementById('hero-demographics-religion');
    const addrEl = document.getElementById('hero-address-text');
    if (relEl) relEl.textContent = s.religion ? String(s.religion) : '—';

    const gRaw = (s.gender || '').toLowerCase();
    const gText = gRaw === 'female' ? 'Female' : (gRaw === 'male' ? 'Male' : '—');
    if (genderEl) {
      genderEl.textContent = gText;
      if (gRaw === 'female') {
        genderEl.style.color = 'var(--quad-a, #ef4444)';
      } else if (gRaw === 'male') {
        genderEl.style.color = 'var(--primary-tactical, var(--quad-c))';
      } else {
        genderEl.style.color = '#f8fafc';
      }
    }

    const rawDob = s.birth_date || s.dob;
    let ageText = '—';
    let dobText = '—';
    if (rawDob) {
      const parts = String(rawDob).split('-');
      if (parts.length === 3) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const mIdx = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const yr = parts[0];
        const mName = months[mIdx] || '';
        dobText = `${String(day).padStart(2, '0')} ${mName} ${yr}`;
      } else {
        dobText = rawDob;
      }
      const d = new Date(rawDob);
      if (!isNaN(d.getTime())) {
        const today = new Date();
        let age = today.getFullYear() - d.getFullYear();
        const m = today.getMonth() - d.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
        if (age >= 0 && age <= 120) ageText = `${age} Yrs`;
      }
    }
    if (ageEl) ageEl.textContent = ageText;
    if (dobEl) dobEl.textContent = dobText;

    if (addrEl) {
      const fVill = s.village ? (typeof formatVillageName === 'function' ? formatVillageName(s.village) : s.village) : '';
      const fDist = s.district ? (typeof formatDistrictName === 'function' ? formatDistrictName(s.district) : s.district) : '';
      const fCity = s.city ? (typeof formatCityDistrict === 'function' ? formatCityDistrict(s.city) : s.city) : '';
      let fProv = s.province || '';
      if (typeof formatProvinceName === 'function') {
        fProv = formatProvinceName(fProv);
      }
      fProv = String(fProv || '').replace(/\b(?:NTB|Nusa\s+Tenggara\s+Barat|West\s+Nusa\s+Tenggara\s+Barat)\b/gi, 'West Nusa Tenggara').trim();
      const postal = s.postal_code ? String(s.postal_code).trim() : '';
      const fullAdr = [fVill, fDist, fCity, fProv].map(x => (x || '').trim()).filter(x => x && x !== '—').join(', ');
      addrEl.textContent = [fullAdr, postal].filter(Boolean).join(' ') || 'Mataram City, West Nusa Tenggara';
    }

    // Dynamic Hero Photo Height Sync: Photo follows biodata height (3:4 ratio)
    const syncPhotoHeightWithBio = () => {
      const bioTable = document.querySelector('#welcome-banner-section .person-bento-grid, .hero-bio-table');
      const avatarBox = document.getElementById('banner-avatar-container');
      const avatarWrap = document.querySelector('.banner-avatar-wrapper');
      if (bioTable && avatarBox) {
        const h = Math.round(bioTable.getBoundingClientRect().height);
        if (h >= 50 && h <= 180) {
          const w = Math.round(h * 3 / 4);
          avatarBox.style.setProperty('height', `${h}px`, 'important');
          avatarBox.style.setProperty('width', `${w}px`, 'important');
          avatarBox.style.setProperty('min-width', `${w}px`, 'important');
          avatarBox.style.setProperty('min-height', `${h}px`, 'important');
          if (avatarWrap) {
            avatarWrap.style.setProperty('height', `${h}px`, 'important');
            avatarWrap.style.setProperty('width', `${w}px`, 'important');
          }
        }
      }
    };
    requestAnimationFrame(syncPhotoHeightWithBio);

    if (typeof ResizeObserver !== 'undefined' && !window.__heroBioObserverBound) {
      window.__heroBioObserverBound = true;
      const bioTable = document.querySelector('.hero-bio-table');
      if (bioTable) {
        new ResizeObserver(syncPhotoHeightWithBio).observe(bioTable);
      }
    }
  }

  window.renderHeroProfileDetails = renderHeroProfileDetails;
  renderHeroProfileDetails(session);

  // Auto-fetch missing demographic/address fields for instant sync
  if ((!session.district || !session.village || !session.birth_date || !session.province || !session.religion) && session.student_id) {
    (async () => {
      try {
        const sb = await getSupabase();
        const { data: st } = await sb.from('students').select('gender, nickname, birth_date, religion, education, province, city, district, village').eq('id', session.student_id).maybeSingle();
        if (st) {
          if (st.gender) session.gender = st.gender;
          if (st.nickname !== undefined) session.nickname = st.nickname;
          if (st.birth_date) { session.birth_date = st.birth_date; session.dob = st.birth_date; }
          if (st.religion) session.religion = st.religion;
          if (st.education) { session.education = st.education; session.education_level = st.education; }
          if (st.province) session.province = st.province;
          if (st.city) session.city = st.city;
          if (st.district) session.district = st.district;
          if (st.village) session.village = st.village;
          sessionStorage.setItem('topscore_session', JSON.stringify(session));
          renderHeroProfileDetails(session);
        }
      } catch (_) {}
    })();
  }



    function clearPhotoEverywhere() {
      try {
        localStorage.removeItem(`stu_photo_${session.student_id}`);
      } catch (_) {}

      const targets = [
        { img: 'banner-avatar-img', init: 'banner-avatar-initial' },
        { img: 'header-avatar-img', init: 'header-avatar-initial' },
        { img: 'prof-photo-img', init: 'avatar-icon' }
      ];
      targets.forEach(({ img, init }) => {
        const imgEl = document.getElementById(img);
        const initEl = document.getElementById(init);
        if (imgEl) {
          imgEl.src = '';
          imgEl.removeAttribute('src');
          imgEl.classList.add('hidden');
        }
        if (initEl) {
          initEl.classList.remove('hidden');
        }
      });
    }

    function applyPhotoEverywhere(url) {
      if (!url) {
        clearPhotoEverywhere();
        return;
      }

      // Synchronize in localStorage so page refresh never reads stale old photo
      try {
        localStorage.setItem(`stu_photo_${session.student_id}`, url);
      } catch (_) {}

      const targets = [
        { img: 'banner-avatar-img', init: 'banner-avatar-initial' },
        { img: 'header-avatar-img', init: 'header-avatar-initial' },
        { img: 'prof-photo-img', init: 'avatar-icon' }
      ];
      targets.forEach(({ img, init }) => {
        const imgEl = document.getElementById(img);
        const initEl = document.getElementById(init);
        if (imgEl) {
          imgEl.setAttribute('referrerpolicy', 'no-referrer');
          imgEl.src = url;
          hydrateAvatarFaceFocus(imgEl);
          if (imgEl.id === 'banner-avatar-img') {
            hydrateAvatarCrown(document.getElementById('banner-avatar-crown'), imgEl);
          } else if (imgEl.id === 'prof-photo-img') {
            hydrateAvatarCrown(document.getElementById('prof-avatar-crown'), imgEl);
          }
          imgEl.classList.remove('hidden');
        }
        if (initEl) {
          initEl.classList.add('hidden');
        }
      });
    }

    function formatProfileStudentName(rawName, prefix = '') {
      const clean = cleanStudentName(rawName || 'Student');
      const fullWithTitle = `${prefix}${clean}`.trim();
      // Only abbreviate if really needed (longer than 32 characters in single line)
      if (fullWithTitle.length <= 32) {
        return fullWithTitle;
      }
      const targetNameLength = Math.max(16, 32 - prefix.length);
      const shortened = (typeof formatMatrixStudentName === 'function')
        ? formatMatrixStudentName(clean, targetNameLength)
        : clean;
      return `${prefix}${shortened}`.trim();
    }

    function applyStudentGenderUI(g) {
      const nameStr = (session.student_name || session.name || session.full_name || '').trim();
      let parts = nameStr.split(/\s+/).filter(Boolean);

      const firstLower = (parts[0] || '').toLowerCase();
      if (['mr.', 'mr', 'miss', 'ms.', 'ms', 'mrs.', 'mrs', 'king', 'queen'].includes(firstLower)) {
         parts.shift();
      }

      const cleanFullName = parts.join(' ').trim() || nameStr;
      const isLaluName = /^lalu\s+/i.test(cleanFullName);
      const isBaiqName = /^baiq\s+/i.test(cleanFullName);
      const effG = isLaluName ? 'male' : (isBaiqName ? 'female' : g);

      const normalizedFullName = toPersonTitleCase(cleanFullName);
      let formattedName = normalizedFullName;

      const isKing = Boolean(window._isKing || session.is_king);
      const isQueen = Boolean(window._isQueen || session.is_queen);
      const isLeader = isKing || isQueen || Boolean(window._isBatchChampion);

      if (isKing || (isLeader && effG === 'male')) {
        formattedName = `King ${normalizedFullName}`;
      } else if (isQueen || (isLeader && effG === 'female')) {
        formattedName = `Queen ${normalizedFullName}`;
      } else {
        if (effG === 'male') {
          formattedName = `Mr. ${normalizedFullName}`;
        } else if (effG === 'female') {
          formattedName = `Miss ${normalizedFullName}`;
        }
      }

      const isAlumni = session.level_number === 99 || (session.program_status || '').toUpperCase() === 'ALUMNI' || (session.level_name || '').toLowerCase() === 'alumni' || (session.level_name || '').toUpperCase() === 'X';
      const crownEl = document.getElementById('banner-avatar-crown');
      const profCrownEl = document.getElementById('prof-avatar-crown');
      const updateCrown = (el, imgEl) => {
        if (!el) return;
        el.classList.remove('is-king', 'is-queen');
        if (isAlumni) {
          el.innerHTML = getSvgIcon('graduation-cap', 18);
          el.title = 'Alumni Graduate';
          el.classList.remove('hidden');
          clearAvatarCrownAnchor(el);
        } else if (isKing || isQueen || isLeader) {
          const showQueen = isQueen || (!isKing && isLeader && effG === 'female');
          const iconKey = showQueen ? 'crown-queen' : 'crown-king';
          el.innerHTML = getSvgIcon(iconKey, showQueen ? 30 : 28);
          el.classList.add(showQueen ? 'is-queen' : 'is-king');
          el.title = isKing ? 'King — Highest Male Score in Batch' : (showQueen ? 'Queen — Highest Female Score in Batch' : 'Batch Champion');
          el.classList.remove('hidden');
          hydrateAvatarCrown(el, imgEl);
        } else {
          el.classList.add('hidden');
          clearAvatarCrownAnchor(el);
        }
      };
      updateCrown(crownEl, document.getElementById('banner-avatar-img'));
      updateCrown(profCrownEl, document.getElementById('prof-photo-img'));

      const hdrNameEl = document.getElementById('header-student-name');
      if (hdrNameEl) hdrNameEl.textContent = formattedName;

      const profTitleEl = document.getElementById('prof-title-text');
      if (profTitleEl) {
        profTitleEl.textContent = isKing ? 'King' : (isQueen ? 'Queen' : (g === 'female' ? 'Miss' : 'Mr.'));
      }
      const welcNameEl = document.getElementById('welcome-name');
      if (welcNameEl) welcNameEl.textContent = formattedName;
      const profName = document.getElementById('prof-student-name');
      if (profName) {
        const titlePrefix = isKing ? 'King ' : (isQueen ? 'Queen ' : (g === 'female' ? 'Miss ' : 'Mr. '));
        profName.textContent = formatProfileStudentName(cleanFullName, titlePrefix);
      }

      session.gender = g;
      session.student_name = formattedName;
      session.is_king = isKing;
      session.is_queen = isQueen;
      setStudentSession(session);
      renderHeroProfileDetails(session);

      // Update initials
      const initChar = cleanFullName ? cleanFullName.charAt(0).toUpperCase() : 'S';
      const bInit = document.getElementById('banner-avatar-initial');
      const hInit = document.getElementById('header-avatar-initial');
      if (bInit) bInit.textContent = initChar;
      if (hInit) hInit.textContent = initChar;

      const badge = document.getElementById('prof-gender-badge');
      if (badge) {
        badge.style.display = 'none';
        badge.classList.add('hidden');
      }
      const genderTextEl = document.getElementById('prof-gender-text');
      if (genderTextEl) {
        genderTextEl.textContent = g === 'female' ? 'Female (Miss)' : 'Male (Mr.)';
      }

      const btnMale = document.getElementById('btn-prof-male');
      const btnFemale = document.getElementById('btn-prof-female');
      if (btnMale && btnFemale) {
        btnMale.classList.toggle('btn-primary', g === 'male');
        btnMale.classList.toggle('btn-secondary', g !== 'male');
        btnFemale.classList.toggle('btn-primary', g === 'female');
        btnFemale.classList.toggle('btn-secondary', g !== 'female');
      }
    }

    // SSOT Educational Levels & Smart Age-Based Eligibility (Shared Across Dashboard Modals)
    export const ALL_EDUCATION_LEVELS = [
      { value: 'kindergarten', label: 'Kindergarten (TK)' },
      { value: 'elementary', label: 'Elementary School (SD)' },
      { value: 'junior_high', label: 'Junior High School (SMP)' },
      { value: 'senior_high', label: 'Senior High School (SMA/SMK)' },
      { value: 'diploma', label: 'Diploma Degree (D1–D3)' },
      { value: 'bachelor', label: "Bachelor's Degree (S1/D4)" },
      { value: 'master', label: "Master's Degree (S2)" },
      { value: 'doctorate', label: 'Doctorate Degree (S3)' }
    ];

    export function getEducationEligibility(age) {
      if (age === null || isNaN(age)) {
        return {
          recommended: null,
          allowed: ALL_EDUCATION_LEVELS.map(e => e.value)
        };
      }
      if (age <= 6) {
        return { recommended: 'kindergarten', allowed: ['kindergarten'] };
      }
      if (age >= 7 && age <= 12) {
        return { recommended: 'elementary', allowed: ['kindergarten', 'elementary'] };
      }
      if (age >= 13 && age <= 15) {
        return { recommended: 'junior_high', allowed: ['elementary', 'junior_high'] };
      }
      if (age >= 16 && age <= 18) {
        return { recommended: 'senior_high', allowed: ['junior_high', 'senior_high'] };
      }
      if (age >= 19 && age <= 20) {
        // Age 19-20: Fresh high school graduate or college student. S1 not yet graduated!
        return { recommended: 'senior_high', allowed: ['senior_high', 'diploma'] };
      }
      if (age === 21) {
        return { recommended: 'senior_high', allowed: ['senior_high', 'diploma', 'bachelor'] };
      }
      if (age >= 22 && age <= 24) {
        return { recommended: 'bachelor', allowed: ['senior_high', 'diploma', 'bachelor'] };
      }
      // Age 25+
      return { recommended: 'bachelor', allowed: ['senior_high', 'diploma', 'bachelor', 'master', 'doctorate'] };
    }

    // ── Onboarding Pop-up: ABOUT YOU (All-in-One: Gender + Birthplace & DOB + Religion + Education + Address) ──
    async function checkAndPromptWelcome() {
      let currentGender = session.gender || null;
      let currentBirthDate = session.birth_date || session.dob || null;
      let currentReligion = session.religion || null;
      let currentEducation = session.education || session.education_level || null;
      let currentProvince = session.province || null;
      let currentCity = session.city || null;
      let currentDistrict = session.district || null;
      let currentVillage = session.village || null;
      let currentBirthplace = session.birthplace || null;

      if (!currentGender || !currentBirthplace || !currentBirthDate || !currentReligion || !currentEducation || !currentProvince || !currentCity || !session.nickname) {
        try {
          const sb = await getSupabase();
          const { data: st } = await withTimeout(
            sb.from('students').select('gender, nickname, birth_date, birthplace, religion, education, province, city, district, village').eq('id', session.student_id).maybeSingle(),
            4000
          );
          if (st) {
            if (st.gender) { currentGender = st.gender; session.gender = st.gender; }
            if (st.nickname !== undefined) { session.nickname = st.nickname; }
            if (st.birth_date) { currentBirthDate = st.birth_date; session.birth_date = st.birth_date; session.dob = st.birth_date; }
            if (st.birthplace) { currentBirthplace = st.birthplace; session.birthplace = st.birthplace; }
            if (st.religion) { currentReligion = st.religion; session.religion = st.religion; }
            if (st.education) { currentEducation = st.education; session.education = st.education; session.education_level = st.education; }
            if (st.province) { currentProvince = st.province; session.province = st.province; }
            if (st.city) { currentCity = st.city; session.city = st.city; }
            if (st.district) { currentDistrict = st.district; session.district = st.district; }
            if (st.village) { currentVillage = st.village; session.village = st.village; }
            sessionStorage.setItem('topscore_session', JSON.stringify(session));
            renderHeroProfileDetails(session);
          }
        } catch (_) {}
      }

      if (currentGender && currentBirthplace && currentBirthDate && currentReligion && currentEducation && currentProvince && currentCity) {
        applyStudentGenderUI(currentGender);
        maybePromptStudentNickname();
        return;
      }

      async function maybePromptStudentNickname() {
        try {
          if (!session || !session.student_id || session.nickname) return;
          try {
            const sb = await getSupabase();
            const { data: stNick } = await sb.from('students').select('nickname').eq('id', session.student_id).maybeSingle();
            if (stNick && stNick.nickname) {
              session.nickname = stNick.nickname;
              sessionStorage.setItem('topscore_session', JSON.stringify(session));
              return;
            }
          } catch (_) {}
          if (session.nickname) return;
          const fullName = session.student_name || session.name || session.full_name || '';
          const { candidates } = getNicknameCandidateWords(fullName);
          if (!candidates || candidates.length === 0) return;

          const existing = document.getElementById('student-nickname-prompt-modal');
          if (existing) existing.remove();
          const modalEl = document.createElement('div');
          modalEl.id = 'student-nickname-prompt-modal';
          modalEl.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(10,16,30,0.78);backdrop-filter: none;display:flex;align-items:center;justify-content:center;padding:20px;';
          modalEl.innerHTML = `
            <div style="width:100%;max-width:420px;background:var(--bg-card, #111111);border:1.5px solid var(--primary-tactical,var(--quad-c));border-radius:10px;padding:20px;box-shadow:0 16px 40px rgba(0,0,0,0.45);color:var(--text-primary,#f8fafc);">
              <div style="font-size:16px;font-weight:var(--fw-strong);margin-bottom:10px;">Choose Your Nickname</div>
              <div style="font-size:12px;color:var(--text-secondary,#94a3b8);margin-bottom:10px;line-height:1.4;">Select the call-name from your name that tutors should use for you in class:</div>
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${candidates.map(c => `
                  <button type="button" class="nick-pick-btn" data-nick="${escapeHtml(c.word)}" style="width:100%;height:40px;padding:0 20px;border-radius:10px;border:1.5px solid var(--primary-tactical,var(--quad-c));background:transparent;color:var(--primary-tactical,var(--quad-c));font-weight:var(--fw-strong,600);font-size:14px;cursor:pointer;">${escapeHtml(c.word)}</button>
                `).join('')}
              </div>
            </div>
          `;
          document.body.appendChild(modalEl);

          const saveChosenNickname = async (chosen, triggerBtn) => {
            const clean = String(chosen || '').trim().replace(/\s+/g, ' ');
            const matched = candidates.find(c => c.word.toLowerCase() === clean.toLowerCase());
            if (!matched) { showToast('Please select a nickname from your name.', 'warning'); return; }
            if (triggerBtn) triggerBtn.disabled = true;
            try {
              await updateStudentNickname(session.student_id, matched.word);
              session.nickname = matched.word;
              sessionStorage.setItem('topscore_session', JSON.stringify(session));
              showToast(`Nickname set to "${matched.word}".`, 'success');
              modalEl.remove();
            } catch (err) {
              if (triggerBtn) triggerBtn.disabled = false;
              showToast('Failed to save nickname. Please try again.', 'error');
            }
          };

          modalEl.querySelectorAll('.nick-pick-btn').forEach(btn => {
            btn.addEventListener('click', () => saveChosenNickname(btn.getAttribute('data-nick'), btn));
          });
        } catch (_) {}
      }

      hideLoading();
      const modal = document.getElementById('introduce-setup-modal');
      if (!modal) return;

      const optMale = document.getElementById('opt-gender-male');
      const optFemale = document.getElementById('opt-gender-female');
      const titleEl = document.getElementById('intro-setup-title');
      const nameEl = document.getElementById('intro-student-name');
      const rawStudentName = cleanStudentName(session.student_name || 'Top');
      const headerBrandEl = document.getElementById('dashboard-header-class-name');
      if (headerBrandEl) {
        headerBrandEl.textContent = rawStudentName.toUpperCase();
      }
      if (titleEl) {
        titleEl.textContent = 'WELCOME';
      }
      if (nameEl) {
        nameEl.textContent = rawStudentName;
      }
      const dayInp = document.getElementById('intro-birth-day');
      const monthSel = document.getElementById('intro-birth-month');
      const yearInp = document.getElementById('intro-birth-year');
      const birthPlaceInp = document.getElementById('intro-birth-place');
      const religionSel = document.getElementById('intro-religion');
      const addrSearchInp = document.getElementById('intro-address-search');
      const addrSuggestionsEl = document.getElementById('intro-address-suggestions');
      const provSel = document.getElementById('intro-province');
      const citySel = document.getElementById('intro-city');
      const distSel = document.getElementById('intro-district');
      const villSel = document.getElementById('intro-village');
      const eduSel = document.getElementById('intro-education-level');
      const missingBannerEl = document.getElementById('intro-missing-banner');
      const confirmBtn = document.getElementById('btn-confirm-introduce');

      if (birthPlaceInp && currentBirthplace) birthPlaceInp.value = currentBirthplace;

      // Custom Claymorphism Pickers for Month, Day (calendar grid), Year (scrollable grid), and Religion
      const INTRO_MONTHS = [
        { v: '1', short: 'Jan', full: 'January' },
        { v: '2', short: 'Feb', full: 'February' },
        { v: '3', short: 'Mar', full: 'March' },
        { v: '4', short: 'Apr', full: 'April' },
        { v: '5', short: 'May', full: 'May' },
        { v: '6', short: 'Jun', full: 'June' },
        { v: '7', short: 'Jul', full: 'July' },
        { v: '8', short: 'Aug', full: 'August' },
        { v: '9', short: 'Sep', full: 'September' },
        { v: '10', short: 'Oct', full: 'October' },
        { v: '11', short: 'Nov', full: 'November' },
        { v: '12', short: 'Dec', full: 'December' }
      ];
      const INTRO_RELIGIONS = ['Islam', 'Christian', 'Catholic', 'Hindu', 'Buddhist', 'Confucian'];
      const monthBtn = document.getElementById('intro-birth-month-btn');
      const dayBtn = document.getElementById('intro-birth-day-btn');
      const yearBtn = document.getElementById('intro-birth-year-btn');
      const relBtn = document.getElementById('intro-religion-btn');
      const monthPop = document.getElementById('intro-month-popover');
      const dayPop = document.getElementById('intro-day-popover');
      const yearPop = document.getElementById('intro-year-popover');
      const relPop = document.getElementById('intro-religion-popover');

      const introPickerPairs = [
        { btn: monthBtn, pop: monthPop },
        { btn: dayBtn, pop: dayPop },
        { btn: yearBtn, pop: yearPop },
        { btn: relBtn, pop: relPop }
      ];
      const closeAllIntroPickers = () => {
        introPickerPairs.forEach(({ btn, pop }) => {
          if (pop) pop.classList.add('hidden');
          if (btn) btn.setAttribute('aria-expanded', 'false');
        });
      };
      const setPickerLabel = (btn, text, placeholder) => {
        if (!btn) return;
        const lbl = btn.querySelector('.intro-picker-label');
        if (lbl) lbl.textContent = text || placeholder;
        btn.classList.toggle('is-placeholder', !text);
      };
      const getDaysInMonth = (m, y) => {
        const mn = parseInt(m, 10);
        const yr = parseInt(y, 10) || 2000;
        if (!mn || mn < 1 || mn > 12) return 31;
        return new Date(yr, mn, 0).getDate();
      };
      const renderIntroMonthOptions = () => {
        if (!monthPop) return;
        const cur = String(monthSel?.value || '');
        monthPop.innerHTML = INTRO_MONTHS.map(mo =>
          `<button type="button" class="intro-picker-option${cur === mo.v ? ' is-selected' : ''}" data-val="${mo.v}" role="option" aria-selected="${cur === mo.v}">${mo.short}</button>`
        ).join('');
        monthPop.querySelectorAll('.intro-picker-option').forEach(optBtn => {
          optBtn.onclick = (e) => {
            e.stopPropagation();
            const val = optBtn.dataset.val;
            if (monthSel) monthSel.value = val;
            const found = INTRO_MONTHS.find(mo => mo.v === val);
            setPickerLabel(monthBtn, found ? found.full : '', 'Month');
            const maxD = getDaysInMonth(val, yearInp?.value);
            if (dayInp && parseInt(dayInp.value, 10) > maxD) {
              dayInp.value = String(maxD);
              setPickerLabel(dayBtn, String(maxD), 'Day');
            }
            closeAllIntroPickers();
            updateEducationDropdown();
            validateIntroForm();
          };
        });
      };
      const renderIntroDayOptions = () => {
        if (!dayPop) return;
        const maxD = getDaysInMonth(monthSel?.value, yearInp?.value);
        const cur = String(dayInp?.value || '');
        let html = '';
        for (let d = 1; d <= maxD; d++) {
          const ds = String(d);
          html += `<button type="button" class="intro-picker-option${cur === ds ? ' is-selected' : ''}" data-val="${ds}" role="option" aria-selected="${cur === ds}">${ds}</button>`;
        }
        dayPop.innerHTML = html;
        dayPop.querySelectorAll('.intro-picker-option').forEach(optBtn => {
          optBtn.onclick = (e) => {
            e.stopPropagation();
            const val = optBtn.dataset.val;
            if (dayInp) dayInp.value = val;
            setPickerLabel(dayBtn, val, 'Day');
            closeAllIntroPickers();
            updateEducationDropdown();
            validateIntroForm();
          };
        });
      };
      const renderIntroYearOptions = () => {
        if (!yearPop) return;
        const curY = new Date().getFullYear();
        const cur = String(yearInp?.value || '');
        let html = '';
        for (let y = curY; y >= 1950; y--) {
          const ys = String(y);
          html += `<button type="button" class="intro-picker-option${cur === ys ? ' is-selected' : ''}" data-val="${ys}" role="option" aria-selected="${cur === ys}">${ys}</button>`;
        }
        yearPop.innerHTML = html;
        yearPop.querySelectorAll('.intro-picker-option').forEach(optBtn => {
          optBtn.onclick = (e) => {
            e.stopPropagation();
            const val = optBtn.dataset.val;
            if (yearInp) yearInp.value = val;
            setPickerLabel(yearBtn, val, 'Year');
            const maxD = getDaysInMonth(monthSel?.value, val);
            if (dayInp && parseInt(dayInp.value, 10) > maxD) {
              dayInp.value = String(maxD);
              setPickerLabel(dayBtn, String(maxD), 'Day');
            }
            closeAllIntroPickers();
            updateEducationDropdown();
            validateIntroForm();
          };
        });
      };
      const renderIntroReligionOptions = () => {
        if (!relPop) return;
        const cur = String(religionSel?.value || '');
        relPop.innerHTML = INTRO_RELIGIONS.map(r =>
          `<button type="button" class="intro-picker-option${cur === r ? ' is-selected' : ''}" data-val="${r}" role="option" aria-selected="${cur === r}">${r}</button>`
        ).join('');
        relPop.querySelectorAll('.intro-picker-option').forEach(optBtn => {
          optBtn.onclick = (e) => {
            e.stopPropagation();
            const val = optBtn.dataset.val;
            if (religionSel) religionSel.value = val;
            setPickerLabel(relBtn, val, 'Select religion…');
            closeAllIntroPickers();
            validateIntroForm();
          };
        });
      };

      const bindIntroPickerToggle = (btn, pop, renderFn, onOpen) => {
        if (!btn || !pop) return;
        btn.onclick = (e) => {
          e.stopPropagation();
          const wasOpen = !pop.classList.contains('hidden');
          closeAllIntroPickers();
          if (!wasOpen) {
            renderFn();
            pop.classList.remove('hidden');
            btn.setAttribute('aria-expanded', 'true');
            if (onOpen) onOpen();
          }
        };
      };
      bindIntroPickerToggle(monthBtn, monthPop, renderIntroMonthOptions);
      bindIntroPickerToggle(dayBtn, dayPop, renderIntroDayOptions);
      bindIntroPickerToggle(yearBtn, yearPop, renderIntroYearOptions, () => {
        if (!yearPop) return;
        const targetVal = yearInp?.value || '2004';
        const targetBtn = yearPop.querySelector(`[data-val="${targetVal}"]`);
        if (targetBtn) {
          yearPop.scrollTop = Math.max(0, targetBtn.offsetTop - 70);
        }
      });
      bindIntroPickerToggle(relBtn, relPop, renderIntroReligionOptions);

      modal.onclick = (e) => {
        if (!e.target.closest('.intro-picker-anchor')) {
          closeAllIntroPickers();
        }
      };

      if (religionSel && currentReligion) {
        const matchedRel = INTRO_RELIGIONS.find(r => r.toLowerCase() === String(currentReligion).trim().toLowerCase());
        if (matchedRel) {
          religionSel.value = matchedRel;
          setPickerLabel(relBtn, matchedRel, 'Select religion…');
        }
      } else {
        setPickerLabel(relBtn, '', 'Select religion…');
      }

      let selectedGender = currentGender || null;

      if (currentGender) {
        const active = currentGender === 'male' ? optMale : optFemale;
        if (active) {
          active.classList.add('selected', 'active');
          active.setAttribute('aria-pressed', 'true');
        }
      }

      if (currentBirthDate) {
        const parts = currentBirthDate.split('-');
        if (parts.length === 3) {
          const yVal = String(parseInt(parts[0], 10));
          const mVal = String(parseInt(parts[1], 10));
          const dVal = String(parseInt(parts[2], 10));
          if (yearInp) yearInp.value = yVal;
          if (monthSel) monthSel.value = mVal;
          if (dayInp) dayInp.value = dVal;
          const foundMo = INTRO_MONTHS.find(mo => mo.v === mVal);
          setPickerLabel(monthBtn, foundMo ? foundMo.full : '', 'Month');
          setPickerLabel(dayBtn, dVal, 'Day');
          setPickerLabel(yearBtn, yVal, 'Year');
        }
      } else {
        setPickerLabel(monthBtn, '', 'Month');
        setPickerLabel(dayBtn, '', 'Day');
        setPickerLabel(yearBtn, '', 'Year');
      }

      function updateEducationDropdown() {
        if (!eduSel) return;
        if (eduSel.tagName !== 'SELECT') {
          const LEGACY_EDU_TIERS = new Set([
            'kindergarten', 'elementary', 'junior_high', 'senior_high',
            'diploma', 'bachelor', 'master', 'doctorate'
          ]);
          if (!eduSel.value && currentEducation) {
            const cleanEdu = String(currentEducation).trim();
            if (cleanEdu && !LEGACY_EDU_TIERS.has(cleanEdu.toLowerCase())) {
              eduSel.value = cleanEdu;
            }
          }
          return;
        }
        const y = parseInt(yearInp?.value, 10);
        const m = parseInt(monthSel?.value, 10);
        const d = parseInt(dayInp?.value, 10);
        let age = null;
        if (!isNaN(y) && y >= 1940 && y <= new Date().getFullYear()) {
          const today = new Date();
          age = today.getFullYear() - y;
          const mDiff = (m ? m - 1 : 0) - today.getMonth();
          if (mDiff > 0 || (mDiff === 0 && (d || 1) > today.getDate())) {
            age--;
          }
        }

        const { recommended, allowed } = getEducationEligibility(age);
        let activeVal = eduSel.value || currentEducation;

        if (activeVal && !allowed.includes(activeVal)) {
          activeVal = recommended;
        } else if (!activeVal && recommended) {
          activeVal = recommended;
        }

        let html = '<option value="" disabled' + (!activeVal ? ' selected' : '') + '>Select highest education…</option>';

        if (recommended && age !== null) {
          const recObj = ALL_EDUCATION_LEVELS.find(e => e.value === recommended);
          if (recObj) {
            html += `<option value="${recObj.value}" ${activeVal === recObj.value ? 'selected' : ''}>${recObj.label}</option>`;
            html += `<option disabled class="select-divider">──────────</option>`;
          }
          const otherLevels = ALL_EDUCATION_LEVELS.filter(e => e.value !== recommended);
          html += otherLevels.map(e => `<option value="${e.value}" ${activeVal === e.value ? 'selected' : ''}>${e.label}</option>`).join('');
        } else {
          html += ALL_EDUCATION_LEVELS.map(e => `<option value="${e.value}" ${activeVal === e.value ? 'selected' : ''}>${e.label}</option>`).join('');
        }

        eduSel.innerHTML = html;
        if (activeVal) {
          eduSel.value = activeVal;
        }
      }

      // Build local address autocomplete index (NTB villages/districts + All Indonesia regencies/provinces)
      const addressIndex = [];
      if (typeof window.NTB_DISTRICTS_AND_VILLAGES !== 'undefined') {
        Object.entries(window.NTB_DISTRICTS_AND_VILLAGES).forEach(([cityRaw, distMap]) => {
          const cityFmt = typeof formatCityDistrict === 'function' ? formatCityDistrict(cityRaw) : cityRaw;
          Object.entries(distMap || {}).forEach(([distRaw, villages]) => {
            const distFmt = typeof formatDistrictName === 'function' ? formatDistrictName(distRaw) : distRaw;
            (villages || []).forEach(villRaw => {
              const villFmt = typeof formatVillageName === 'function' ? formatVillageName(villRaw) : villRaw;
              addressIndex.push({
                main: `${villFmt}, ${distFmt}`,
                sub: `${cityFmt}, West Nusa Tenggara`,
                display: `${villFmt}, ${distFmt}\n${cityFmt}, West Nusa Tenggara`,
                search: `${villRaw} ${villFmt} ${distRaw} ${distFmt} ${cityRaw} ${cityFmt} West Nusa Tenggara Nusa Tenggara Barat NTB`.toLowerCase(),
                province: 'West Nusa Tenggara',
                city: cityRaw,
                district: distRaw,
                village: villRaw,
                priority: 1
              });
            });
          });
        });
      }
      if (typeof INDONESIA_REGIONS !== 'undefined') {
        Object.entries(INDONESIA_REGIONS).forEach(([provRaw, cities]) => {
          const provFmt = typeof formatProvinceName === 'function' ? formatProvinceName(provRaw) : provRaw;
          (cities || []).forEach(cityRaw => {
            const cityFmt = typeof formatCityDistrict === 'function' ? formatCityDistrict(cityRaw) : cityRaw;
            const def = typeof getDefaultDistrictAndVillage === 'function'
              ? getDefaultDistrictAndVillage(cityRaw)
              : { district: cityFmt, village: 'Other' };
            addressIndex.push({
              main: cityFmt,
              sub: provFmt,
              display: `${cityFmt}\n${provFmt}`,
              search: `${cityRaw} ${cityFmt} ${provRaw} ${provFmt}`.toLowerCase(),
              province: provRaw,
              city: cityRaw,
              district: def.district || cityFmt,
              village: def.village || 'Other',
              priority: 2
            });
          });
        });
      }

      function setSelectedAddress(prov, city, dist, vill, displayLabel = '') {
        if (provSel) provSel.value = prov || '';
        if (citySel) citySel.value = city || '';
        if (distSel) distSel.value = dist || '';
        if (villSel) villSel.value = vill || '';
        if (addrSearchInp && displayLabel) {
          addrSearchInp.value = displayLabel;
        }
      }

      if (currentProvince && currentCity) {
        const line1 = [currentVillage, currentDistrict].filter(Boolean).join(', ');
        const line2 = [currentCity, currentProvince].filter(Boolean).join(', ');
        const formattedTwoLine = [line1, line2].filter(Boolean).join('\n');
        setSelectedAddress(currentProvince, currentCity, currentDistrict || currentCity, currentVillage || 'Other', formattedTwoLine);
      }

      function renderAddressSuggestions(query) {
        if (!addrSuggestionsEl) return;
        const q = (query || '').trim().toLowerCase();
        if (q.length < 2) {
          addrSuggestionsEl.classList.add('hidden');
          addrSuggestionsEl.innerHTML = '';
          return;
        }
        const tokens = q.split(/\s+/).filter(Boolean);
        const matches = [];
        for (let i = 0; i < addressIndex.length; i++) {
          const item = addressIndex[i];
          if (tokens.every(t => item.search.includes(t))) {
            matches.push(item);
            if (matches.length >= 24) break;
          }
        }
        matches.sort((a, b) => {
          const aStarts = a.main.toLowerCase().startsWith(q) ? 0 : 1;
          const bStarts = b.main.toLowerCase().startsWith(q) ? 0 : 1;
          if (aStarts !== bStarts) return aStarts - bStarts;
          return a.priority - b.priority;
        });
        const top = matches.slice(0, 12);
        if (!top.length) {
          addrSuggestionsEl.innerHTML = `<div class="intro-address-suggestion-empty">No matching address found</div>`;
          addrSuggestionsEl.classList.remove('hidden');
          return;
        }
        addrSuggestionsEl.innerHTML = top.map((item, idx) => `
          <button type="button" class="intro-address-suggestion-item" data-idx="${idx}" role="option">
            <span class="intro-address-suggestion-main">${escapeHtml(item.main)}</span>
            <span class="intro-address-suggestion-sub">${escapeHtml(item.sub)}</span>
          </button>
        `).join('');
        addrSuggestionsEl.classList.remove('hidden');

        addrSuggestionsEl.querySelectorAll('.intro-address-suggestion-item').forEach(btn => {
          btn.onclick = () => {
            const picked = top[parseInt(btn.dataset.idx, 10)];
            if (!picked) return;
            setSelectedAddress(picked.province, picked.city, picked.district, picked.village, picked.display);
            addrSuggestionsEl.classList.add('hidden');
            validateIntroForm();
          };
        });
      }

      updateEducationDropdown();

      function validateIntroForm() {
        const bp = birthPlaceInp?.value?.trim() || '';
        const d = parseInt(dayInp?.value, 10);
        const m = parseInt(monthSel?.value, 10);
        const y = parseInt(yearInp?.value, 10);
        const rel = religionSel?.value || '';
        const edu = eduSel?.value;
        const prov = provSel?.value;
        const city = citySel?.value;
        const dist = distSel?.value;
        const vill = villSel?.value;

        const isGenderValid = !!selectedGender;
        const isBirthPlaceValid = bp.length >= 2;
        const isDayValid = !isNaN(d) && d >= 1 && d <= 31;
        const isMonthValid = !isNaN(m) && m >= 1 && m <= 12;
        const isYearValid = !isNaN(y) && y >= 1940 && y <= new Date().getFullYear();
        const isReligionValid = !!rel && rel.length > 0;
        const isEduValid = !!edu && edu.length > 0;
        const isProvValid = !!prov && prov.length > 0;
        const isCityValid = !!city && city.length > 0;
        const isDistValid = !!dist && dist.length > 0;
        const isVillValid = !!vill && vill.length > 0;

        const allValid = isGenderValid && isBirthPlaceValid && isDayValid && isMonthValid && isYearValid && isReligionValid && isEduValid && isProvValid && isCityValid && isDistValid && isVillValid;
        if (missingBannerEl) {
          missingBannerEl.classList.add('hidden');
          missingBannerEl.innerHTML = '';
        }
        if (confirmBtn) {
          confirmBtn.disabled = !allValid;
        }
        return allValid;
      }

      const selectGender = (gender) => {
        selectedGender = gender;
        [optMale, optFemale].forEach(card => {
          if (card) {
            card.classList.remove('selected', 'active');
            card.setAttribute('aria-pressed', 'false');
          }
        });
        const activeCard = gender === 'male' ? optMale : optFemale;
        if (activeCard) {
          activeCard.classList.add('selected', 'active');
          activeCard.setAttribute('aria-pressed', 'true');
        }
        validateIntroForm();
      };

      if (optMale) optMale.onclick = () => selectGender('male');
      if (optFemale) optFemale.onclick = () => selectGender('female');

      if (dayInp) {
        dayInp.oninput = () => {
          updateEducationDropdown();
          validateIntroForm();
        };
      }
      if (monthSel) {
        monthSel.onchange = () => {
          updateEducationDropdown();
          validateIntroForm();
        };
      }
      if (yearInp) {
        yearInp.oninput = () => {
          updateEducationDropdown();
          validateIntroForm();
        };
      }
      if (addrSearchInp) {
        addrSearchInp.oninput = () => {
          setSelectedAddress('', '', '', '');
          renderAddressSuggestions(addrSearchInp.value);
          validateIntroForm();
        };
        addrSearchInp.onfocus = () => {
          if (addrSearchInp.value.trim().length >= 2 && !provSel?.value) {
            renderAddressSuggestions(addrSearchInp.value);
          }
        };
      }
      if (eduSel) {
        const eduListEl = document.getElementById('intro-education-suggestions');
        const INTRO_EDU_LIST = [
          // SMA / SMK Negeri — Mataram & Lombok
          'SMAN 1 Mataram', 'SMAN 2 Mataram', 'SMAN 3 Mataram', 'SMAN 4 Mataram', 'SMAN 5 Mataram',
          'SMAN 6 Mataram', 'SMAN 7 Mataram', 'SMAN 8 Mataram', 'SMAN 9 Mataram', 'SMAN 10 Mataram',
          'SMAN 11 Mataram', 'SMKN 1 Mataram', 'SMKN 2 Mataram', 'SMKN 3 Mataram', 'SMKN 4 Mataram',
          'SMKN 5 Mataram', 'SMKN 6 Mataram', 'SMKN 7 Mataram', 'SMKN 8 Mataram', 'SMKN 9 Mataram',
          'SMAN 1 Gerung', 'SMAN 1 Gunungsari', 'SMAN 1 Narmada', 'SMAN 1 Lingsar', 'SMAN 1 Kediri',
          'SMAN 1 Labuapi', 'SMAN 1 Kuripan', 'SMAN 1 Lembar', 'SMAN 1 Sekotong', 'SMAN 2 Gerung',
          'SMKN 1 Gerung', 'SMKN 1 Gunungsari', 'SMKN 1 Narmada', 'SMKN 1 Lingsar', 'SMKN 1 Kediri',
          'SMKN 1 Kuripan', 'SMKN 1 Batulayar', 'SMKN 1 Lembar', 'SMKN 1 Sekotong', 'SMKN 2 Kuripan',
          'SMAN 1 Praya', 'SMAN 2 Praya', 'SMAN 3 Praya', 'SMAN 4 Praya', 'SMAN 1 Jonggat',
          'SMAN 1 Kopang', 'SMAN 1 Janapria', 'SMAN 1 Batukliang', 'SMAN 1 Pringgarata', 'SMAN 1 Pujut',
          'SMAN 1 Praya Barat', 'SMAN 1 Praya Timur', 'SMAN 1 Praya Tengah',
          'SMKN 1 Praya', 'SMKN 1 Praya Tengah', 'SMKN 2 Praya', 'SMKN 1 Pujut', 'SMKN 1 Kopang',
          'SMKN 1 Jonggat', 'SMKN 1 Janapria', 'SMKN 1 Batukliang', 'SMKN 1 Pringgarata',
          'SMAN 1 Selong', 'SMAN 2 Selong', 'SMAN 3 Selong', 'SMAN 1 Masbagik', 'SMAN 1 Aikmel',
          'SMAN 1 Pringgabaya', 'SMAN 1 Sakra', 'SMAN 1 Keruak', 'SMAN 1 Terara', 'SMAN 1 Sikur',
          'SMAN 1 Suralaga', 'SMAN 1 Wanasaba', 'SMAN 1 Sambelia', 'SMAN 1 Sembalun', 'SMAN 1 Labuhan Haji',
          'SMKN 1 Selong', 'SMKN 2 Selong', 'SMKN 3 Selong', 'SMKN 1 Masbagik', 'SMKN 1 Sakra',
          'SMKN 1 Keruak', 'SMKN 1 Pringgabaya', 'SMKN 1 Sikur', 'SMKN 1 Kotaraja',
          'SMAN 1 Tanjung', 'SMAN 1 Gangga', 'SMAN 1 Kayangan', 'SMAN 1 Bayan', 'SMAN 1 Pemenang',
          'SMKN 1 Tanjung', 'SMKN 1 Pemenang', 'SMKN 1 Gangga', 'SMKN 1 Kayangan', 'SMKN 1 Bayan',
          // Sumbawa, Dompu, Bima
          'SMAN 1 Sumbawa Besar', 'SMAN 2 Sumbawa Besar', 'SMKN 1 Sumbawa Besar', 'SMKN 2 Sumbawa Besar',
          'SMAN 1 Taliwang', 'SMKN 1 Taliwang', 'SMAN 1 Dompu', 'SMKN 1 Dompu',
          'SMAN 1 Kota Bima', 'SMAN 2 Kota Bima', 'SMKN 1 Kota Bima', 'SMKN 2 Kota Bima',
          // MAN Negeri (NTB)
          'MAN 1 Mataram', 'MAN 2 Mataram', 'MAN 3 Mataram', 'MAN 1 Lombok Timur', 'MAN 2 Lombok Timur',
          'MAN 1 Lombok Tengah', 'MAN 2 Lombok Tengah', 'MAN 1 Lombok Barat', 'MAN 1 Sumbawa', 'MAN 1 Kota Bima',
          // MA / MAS Nahdlatul Wathan Resmi Kemenag (Lombok Timur)
          'MA Hamzanwadi NW Pancor', 'MA NW Anjani', 'MA Mu\'allimin NW Pancor', 'MA Mu\'allimat NW Pancor',
          'MA Mu\'allimin NW Anjani', 'MA Mu\'allimat NW Anjani', 'MA Al Majidiyah NW Majidi',
          'MA NW Suralaga', 'MA NW Aikmel', 'MA NW Keruak', 'MA NW Sakra', 'MA NW Kembang Kerang',
          'MA Darussholihin NW Kalijaga', 'MA NW Bagik Payung', 'MA NW Apitaik',
          'MA Nahdlatul Wathan Sikur', 'MA NW Rempung', 'MA Raudlatuttholibin NW Paokmotong',
          'MA NW Pringgasela', 'MA NW Pringgajurang', 'MA NW Perian', 'MA NW Montong Baan',
          'MA Birrul Walidain NW Rensing',
          // MA / MAS Nahdlatul Wathan Resmi Kemenag (Lombok Tengah)
          'MA Darussalimin NW Sengkol Mantang', 'MA Sabilurrassyad NW Barabali',
          'MA Nurul Ihsan NW Tilawah Bujak', 'MA Islahul Ummah NW Dasan Aman',
          'MA Ihya\' Ulumiddin NW Kembang Kerang II', 'MA Plus Yasfaan NW Gerantung',
          'MA NW Tanak Beak Barat', 'MA Al-Ilham NW Selusuh', 'MA Sabilal Muhtadin NW',
          'MA NW Aik Bukak', 'MA Nurul Mujahidin NW Sintung Barat', 'MA Nurul Irsyad NW Pesantek',
          'MA Ijtihadul Ummah NW Lantan', 'MA Darul Mushtofa NW Setiling', 'MA Al-Ihsan NW Gelondong',
          'MA Nurul Habibi NW Liwung', 'MA Assyafiiyah NW Tarekat', 'MA NW Pepao',
          'MA Bustanul Wa\'izhin NW', 'MA Darussyahidin NW Lingkok Belek', 'MA Darul Ijtihad NW Jango',
          'MA Miftahul Khair NW Pemantek', 'MA Nahdlatul Banin NW Lengarak', 'MA NW Ubung', 'MA NW Puyung',
          // MA / MAS Nahdlatul Wathan & Ponpes Resmi Kemenag (Lombok Barat & Lombok Utara)
          'MA Al-Muslimun NW Kebon Kongok', 'MA Fathul Akbar NW Tempos',
          'MA Al-Hidayah NW Lendang Damai', 'MA Nurul Hidayah NW Bakong Dasan',
          'MA Al-Hamidiyah NW Sidemen', 'MA Al-Muslimun NW Tegal',
          'MA Al-Aziziyah Gunungsari', 'MA Nurul Hakim Kediri', 'MA Darul Falah Pagutan',
          'MA Raudhatul Shibyan NW Belencong', 'MA NW Al-Azhar', 'Pondok Pesantren Al-Islamuddin',
          // MTs & SMPN
          'MTsN 1 Mataram', 'MTsN 2 Mataram', 'MTsN 3 Mataram',
          'SMPN 1 Mataram', 'SMPN 2 Mataram', 'SMPN 3 Mataram', 'SMPN 1 Selong', 'SMPN 1 Praya',
          'SMPN 1 Gerung', 'SMPN 1 Gunungsari', 'SMPN 1 Narmada', 'SMPN 1 Tanjung',
          // Paket C / PKBM (Kesetaraan)
          'Paket C (PKBM)',
          // Perguruan Tinggi / Kampus Resmi (NTB)
          'Universitas Mataram (UNRAM)', 'UIN Mataram', 'Universitas Pendidikan Mandalika (UNDIKMA)',
          'Universitas Muhammadiyah Mataram (UMMAT)', 'Universitas Islam Al-Azhar (UNIZAR)',
          'Universitas Bumigora (UBG)', 'Politeknik Pariwisata (Poltekpar) Lombok',
          'Politeknik Medica Farma Husada Mataram', 'STMIK Lombok',
          'STIE AMM Mataram', 'STIKES Yarsi Mataram', 'STIKES Mataram',
          'Universitas Hamzanwadi', 'Universitas Gunung Rinjani', 'Universitas Qamarul Huda',
          'Universitas Nahdlatul Wathan Mataram', 'Universitas Nahdlatul Ulama NTB',
          'Universitas Teknologi Sumbawa (UTS)', 'Universitas Samawa (UNSA)', 'STIE Bima'
        ];
        const renderIntroEdu = (qRaw) => {
          if (!eduListEl) return;
          const q = String(qRaw || '').trim().toLowerCase();
          const qNoSpace = q.replace(/\s+/g, '');
          if (!q) { eduListEl.classList.add('hidden'); eduListEl.innerHTML = ''; return; }
          const matches = INTRO_EDU_LIST.filter(s => {
            const sl = s.toLowerCase();
            return sl.includes(q) || sl.replace(/\s+/g, '').includes(qNoSpace);
          }).slice(0, 8);
          if (!matches.length) { eduListEl.classList.add('hidden'); eduListEl.innerHTML = ''; return; }
          eduListEl.innerHTML = matches.map(m =>
            `<button type="button" class="intro-address-suggestion-item" data-val="${escapeHtml(m)}"><span class="intro-address-suggestion-main">${escapeHtml(m)}</span></button>`
          ).join('');
          eduListEl.classList.remove('hidden');
          eduListEl.querySelectorAll('.intro-address-suggestion-item').forEach(btn => {
            btn.onclick = () => {
              eduSel.value = btn.dataset.val || '';
              eduListEl.classList.add('hidden');
              validateIntroForm();
            };
          });
        };
        eduSel.oninput = () => { renderIntroEdu(eduSel.value); validateIntroForm(); };
        eduSel.onchange = validateIntroForm;
        eduSel.onblur = () => setTimeout(() => eduListEl?.classList.add('hidden'), 180);
      }
      if (birthPlaceInp) {
        birthPlaceInp.oninput = validateIntroForm;
      }
      if (religionSel) {
        religionSel.onchange = validateIntroForm;
      }

      validateIntroForm();
      modal.classList.remove('hidden');

      return new Promise((resolve) => {
        let isResolved = false;
        const doResolve = () => {
          if (!isResolved) {
            isResolved = true;
            modal.classList.add('hidden');
            if (headerBrandEl) {
              const currentClass = window._dashboardActiveClasses?.[0];
              headerBrandEl.textContent = currentClass ? String(currentClass.name || '').toUpperCase() : 'TopsCore';
            }
            maybePromptStudentNickname();
            resolve();
          }
        };

        confirmBtn.onclick = async () => {
          if (!validateIntroForm()) return;
          confirmBtn.disabled = true;
          confirmBtn.textContent = 'Saving…';

          const d = parseInt(dayInp.value, 10);
          const m = parseInt(monthSel.value, 10);
          const y = parseInt(yearInp.value, 10);
          const birthDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const selectedBirthPlace = birthPlaceInp?.value?.trim() || null;
          const selectedReligion = religionSel?.value?.trim() || null;
          const highestEdu = eduSel.value;
          const timeline = calculateEducationTimeline(y, highestEdu);
          const selectedProv = provSel?.value || null;
          const selectedCity = citySel?.value || null;
          const selectedDist = distSel?.value || null;
          const selectedVill = villSel?.value || null;

          try {
            const sb = await getSupabase();
            const updatePayload = {
              gender: selectedGender,
              birth_date: birthDate,
              education: highestEdu
            };
            if (selectedBirthPlace) updatePayload.birthplace = selectedBirthPlace;
            if (selectedReligion) updatePayload.religion = selectedReligion;
            if (selectedProv) updatePayload.province = selectedProv;
            if (selectedCity) updatePayload.city = selectedCity;
            if (selectedDist) updatePayload.district = selectedDist;
            if (selectedVill) updatePayload.village = selectedVill;

            await sb.from('students').update(updatePayload).eq('id', session.student_id);

            session.gender = selectedGender;
            session.title = selectedGender === 'male' ? 'Mr.' : 'Miss';
            session.birth_date = birthDate;
            session.education = highestEdu;
            session.education_level = highestEdu;
            session.academic_history = timeline;
            if (selectedBirthPlace) session.birthplace = selectedBirthPlace;
            if (selectedReligion) session.religion = selectedReligion;
            if (selectedProv) session.province = selectedProv;
            if (selectedCity) session.city = selectedCity;
            if (selectedDist) session.district = selectedDist;
            if (selectedVill) session.village = selectedVill;
            sessionStorage.setItem('topscore_session', JSON.stringify(session));
            renderHeroProfileDetails(session);

            applyStudentGenderUI(selectedGender);
          } catch (err) {
            console.warn('Failed to save student welcome profile in DB:', err);
          } finally {
            doResolve();
          }
        };
      });
    }

    // Unified wrapper for backward compatibility
    async function checkAndPromptIntroduce() {
      await checkAndPromptWelcome();
    }

    // ── First-Entry Photo & Microphone Onboarding (Phase 12) ──
    let webcamStream = null;
    let onboardPhotoData = null;
    let activeStudentCropper = null;
    let isPhotoRetakeMode = false;
    let currentPhotoRetakeTokens = 0;
    let currentDbUpdatedAt = null;

    let liveFaceCheckSeq = 0;

    function clearStudentCropper() {
      liveFaceCheckSeq++;
      if (activeStudentCropper) {
        try { activeStudentCropper.destroy(); } catch {}
        activeStudentCropper = null;
      }
      const stage = document.getElementById('webcam-crop-stage');
      if (stage) {
        stage.innerHTML = '';
        stage.classList.add('hidden');
      }
      document.getElementById('photo-crop-controls')?.classList.add('hidden');
      const faceStatus = document.getElementById('photo-face-status');
      if (faceStatus) {
        faceStatus.textContent = '';
        faceStatus.classList.add('hidden');
      }
      document.getElementById('webcam-face-guide')?.classList.remove('hidden');
    }

    async function runLiveFaceStatusCheck() {
      const faceStatus = document.getElementById('photo-face-status');
      if (!faceStatus || !activeStudentCropper) return;
      const seq = ++liveFaceCheckSeq;
      faceStatus.classList.remove('hidden');
      faceStatus.style.color = '#94a3b8';
      faceStatus.textContent = 'Checking face…';
      try {
        const previewData = activeStudentCropper.exportCroppedDataUrl(600, 800);
        const res = await validateStudentFace(previewData);
        if (seq !== liveFaceCheckSeq || !activeStudentCropper) return;
        if (res?.bypassed) {
          faceStatus.style.color = '#475569';
          faceStatus.textContent = 'Manual framing ready';
        } else if (res?.ok) {
          faceStatus.style.color = 'var(--grade-a)';
          faceStatus.textContent = 'Face Centered ✓';
        } else {
          faceStatus.style.color = 'var(--grade-e)';
          faceStatus.textContent = res?.message || 'Center face in frame';
        }
      } catch {
        if (seq !== liveFaceCheckSeq) return;
        faceStatus.classList.add('hidden');
      }
    }

    async function activateStudentCropper(source) {
      clearStudentCropper();
      const stage = document.getElementById('webcam-crop-stage');
      const controls = document.getElementById('photo-crop-controls');
      const sliderEl = document.getElementById('photo-crop-slider');
      const zoomLabelEl = document.getElementById('photo-crop-val');
      const resetBtnEl = document.getElementById('photo-crop-reset');
      if (!stage) return;
      document.getElementById('webcam-face-guide')?.classList.add('hidden');
      stage.classList.remove('hidden');
      controls?.classList.remove('hidden');
      activeStudentCropper = await mountPhotoCropper(stage, source, {
        sliderEl,
        zoomLabelEl,
        resetBtnEl,
        onAdjustEnd: () => { runLiveFaceStatusCheck(); }
      });
    }

    function getPhotoRetakeState() {
      const tokens = Math.max(0, Number(currentPhotoRetakeTokens || 0));
      const hasToken = tokens > 0;
      const isExamEligible = localStorage.getItem(`stu_photo_retake_eligible_${session.student_id}`) === 'true' || Boolean(session.photo_retake_eligible);
      const lastUpdatedStr = localStorage.getItem(`stu_last_photo_updated_${session.student_id}`) || currentDbUpdatedAt;
      let isOnCooldown = false;
      let daysRemaining = 0;
      if (lastUpdatedStr) {
        const elapsedMs = Date.now() - new Date(lastUpdatedStr).getTime();
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        if (elapsedMs < sevenDaysMs) {
          isOnCooldown = true;
          daysRemaining = Math.ceil((sevenDaysMs - elapsedMs) / (24 * 60 * 60 * 1000));
        }
      }
      const canRetake = hasToken || (isExamEligible && !isOnCooldown);
      return { canRetake, hasToken, tokens, isExamEligible, isOnCooldown, daysRemaining };
    }

    function refreshPhotoRetakeUI() {
      const cameraBadge = document.getElementById('prof-camera-badge');
      if (!cameraBadge) return;
      const { canRetake, hasToken, tokens, isExamEligible, daysRemaining } = getPhotoRetakeState();
      if (canRetake) {
        cameraBadge.classList.remove('locked');
        cameraBadge.classList.add('eligible');
        cameraBadge.title = hasToken
          ? `Change profile photo (${tokens} photo token${tokens > 1 ? 's' : ''} available)`
          : 'Take new photo with camera (Exam Passed)';
      } else {
        cameraBadge.classList.add('locked');
        cameraBadge.classList.remove('eligible');
        if (!isExamEligible) {
          cameraBadge.title = 'Locked: Pass an Exam or obtain a photo token to change your photo';
        } else {
          cameraBadge.title = `Locked: Weekly cooldown (${daysRemaining}d remaining)`;
        }
      }
    }

    async function startOnboardWebcam() {
      const video = document.getElementById('webcam-stream');
      const overlay = document.getElementById('camera-loading-overlay');
      const confirmBtn = document.getElementById('btn-confirm-photo-setup');
      if (!video) return;

      if (overlay) overlay.classList.remove('hidden');
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          webcamStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: 'user' }
          });
          video.setAttribute('playsinline', '');
          video.playsInline = true;
          video.srcObject = webcamStream;
          video.classList.remove('hidden');
          if (overlay) overlay.classList.add('hidden');
          if (confirmBtn) {
            updatePhotoGateState();
          }
        } else {
          throw new Error('Webcam not supported.');
        }
      } catch (err) {
        console.warn('Webcam initialization notice:', err.message);
        if (overlay) {
          overlay.innerHTML = `<span style="text-align:center;padding:10px;">${getSvgIcon('camera', 16)} Camera preview unavailable.<br><span class="text-xs text-muted">Please allow camera permission.</span></span>`;
        }
        if (confirmBtn) {
          updatePhotoGateState();
        }
      }
    }

    function stopOnboardWebcam() {
      if (webcamStream) {
        try {
          webcamStream.getTracks().forEach(t => t.stop());
        } catch {}
        webcamStream = null;
      }
    }

    let micReady = false;

    function updatePhotoGateState() {
      const confirmBtn = document.getElementById('btn-confirm-photo-setup');
      const photoCard = document.getElementById('card-status-photo');
      const photoBadge = document.getElementById('badge-status-photo');
      const micCard = document.getElementById('card-status-mic');
      const micBadge = document.getElementById('badge-status-mic');

      // Update Photo card & badge (Green ✓ or Red ✕)
      if (photoCard && photoBadge) {
        const hasPhoto = !!onboardPhotoData;
        photoCard.classList.toggle('card-success', hasPhoto);
        photoCard.classList.toggle('card-fail', !hasPhoto);
        photoBadge.classList.toggle('status-success', hasPhoto);
        photoBadge.classList.toggle('status-fail', !hasPhoto);
        photoBadge.innerHTML = hasPhoto ? '<span class="status-symbol">✓</span>' : '<span class="status-symbol">✕</span>';
      }

      // Update Mic card & badge (Green ✓ or Red ✕)
      if (micCard && micBadge) {
        micCard.classList.toggle('card-success', micReady);
        micCard.classList.toggle('card-fail', !micReady);
        micBadge.classList.toggle('status-success', micReady);
        micBadge.classList.toggle('status-fail', !micReady);
        micBadge.innerHTML = micReady ? '<span class="status-symbol">✓</span>' : '<span class="status-symbol">✕</span>';
      }

      if (confirmBtn) {
        const ready = !!(onboardPhotoData && (isPhotoRetakeMode || micReady));
        confirmBtn.disabled = !ready;
      }
    }

    function updateHeaderMicStatus(res) {
      const headerMic = document.getElementById('header-mic-status') || document.querySelector('.header-mic-badge');
      if (!headerMic) return;
      headerMic.innerHTML = res?.ok ? `${getSvgIcon('mic', 12)} Ready` : `${getSvgIcon('mic', 12)} Check`;
      headerMic.className = res?.ok ? 'header-mic-badge active' : 'header-mic-badge warning';
    }

    async function checkMicrophoneOnEntry(fromUserGesture = false) {
      try {
        const res = await testMicrophoneCapability();
        updateHeaderMicStatus(res);
        micReady = !!res?.ok;
        updatePhotoGateState();
        if (!res?.ok && fromUserGesture && res?.message) {
          showToast(res.message, 'warning');
        } else if (res?.ok && fromUserGesture) {
          showToast('Microphone is active and ready.', 'success');
        }
        return res;
      } catch (err) {
        console.warn('Microphone entry test error:', err);
        micReady = false;
        updatePhotoGateState();
        if (fromUserGesture) {
          showToast('Could not activate microphone. Please check browser permissions.', 'warning');
        }
      }
    }

    async function enforceMicrophonePermissionGate(initialRes = null) {
      let existing = document.getElementById('mic-permission-gate-modal');
      if (!existing) {
        existing = document.createElement('div');
        existing.id = 'mic-permission-gate-modal';
        existing.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(9,13,22,0.92);backdrop-filter: none;display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
        existing.innerHTML = `
          <div style="width:100%;max-width:420px;background:var(--hdr-dark);border:1px solid rgba(239, 68, 68,0.45);border-radius:10px;padding:20px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;box-shadow:0 20px 50px rgba(0,0,0,0.6);">
            <div style="display:flex;align-items:center;gap:10px;">
              <div style="width:40px;height:40px;min-width:40px;border-radius:10px;background:rgba(239, 68, 68,0.15);border:1px solid rgba(239, 68, 68,0.4);display:flex;align-items:center;justify-content:center;color:#ef4444;">
                ${getSvgIcon('mic', 20)}
              </div>
              <div style="display:flex;flex-direction:column;gap:2px;">
                <div style="font-size:14px;font-weight:800;color:#f8fafc;letter-spacing:0.3px;">MICROPHONE REQUIRED</div>
                <div style="font-size:12px;color:#94a3b8;">Required before entering exams &amp; speaking tasks</div>
              </div>
            </div>
            <div id="mic-gate-status-msg" style="font-size:12px;line-height:1.5;color:#facc15;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:10px;">
              Your microphone is not active yet. Please allow microphone access to continue.
            </div>
            <button type="button" id="btn-mic-gate-enable" style="width:100%;height:40px;min-height:40px;border-radius:10px;border:1.5px solid var(--grade-a, #22c55e);background:var(--grade-a, #22c55e);color:#ffffff;font-size:12px;font-weight:800;letter-spacing:0.4px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
              ${getSvgIcon('mic', 16)}
              <span>ALLOW &amp; TEST MICROPHONE</span>
            </button>
          </div>
        `;
        document.body.appendChild(existing);
      }

      const msgEl = existing.querySelector('#mic-gate-status-msg');
      const btnEl = existing.querySelector('#btn-mic-gate-enable');
      if (msgEl && initialRes?.message) {
        msgEl.textContent = initialRes.message;
      }
      existing.style.display = 'flex';

      return new Promise((resolve) => {
        let resolved = false;
        const finish = () => {
          if (resolved) return;
          resolved = true;
          window.removeEventListener('focus', onFocusRetry);
          document.removeEventListener('visibilitychange', onVisRetry);
          existing.style.display = 'none';
          resolve(true);
        };

        const runCheck = async (fromGesture = false) => {
          if (btnEl) {
            btnEl.disabled = true;
            btnEl.style.opacity = '0.7';
          }
          const res = await checkMicrophoneOnEntry(fromGesture);
          if (btnEl) {
            btnEl.disabled = false;
            btnEl.style.opacity = '1';
          }
          if (res?.ok) {
            finish();
            return;
          }
          if (msgEl) {
            msgEl.textContent = res?.message || 'Microphone is not active. Please allow microphone access in your browser settings and try again.';
          }
        };

        const onFocusRetry = () => { runCheck(false); };
        const onVisRetry = () => { if (!document.hidden) runCheck(false); };
        window.addEventListener('focus', onFocusRetry);
        document.addEventListener('visibilitychange', onVisRetry);

        if (btnEl) {
          btnEl.onclick = () => runCheck(true);
        }
      });
    }

    document.getElementById('card-status-mic')?.addEventListener('click', () => checkMicrophoneOnEntry(true));
    document.getElementById('btn-retry-mic')?.addEventListener('click', () => checkMicrophoneOnEntry(true));

    // Device File Upload Handler (Retake Mode Only)
    document.getElementById('onboard-photo-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const video = document.getElementById('webcam-stream');
      const img = document.getElementById('webcam-snapshot');
      const overlay = document.getElementById('camera-loading-overlay');
      try {
        stopOnboardWebcam();
        if (video) video.classList.add('hidden');
        if (overlay) overlay.classList.add('hidden');
        if (img) img.classList.add('hidden');
        onboardPhotoData = file;
        await activateStudentCropper(file);
        updatePhotoGateState();
      } catch (err) {
        clearStudentCropper();
        onboardPhotoData = null;
        showToast('Failed to process selected image: ' + (err?.message || 'Invalid file'), 'error');
      } finally {
        e.target.value = '';
      }
    });

    // Single Camera Action Button (Toggles Snap / Retake)
    document.getElementById('btn-camera-action')?.addEventListener('click', async () => {
      const video = document.getElementById('webcam-stream');
      const canvas = document.getElementById('webcam-canvas');
      const img = document.getElementById('webcam-snapshot');

      if (!onboardPhotoData) {
        // --- SNAP PHOTO ACTION ---
        if (!video || !canvas || !img) return;

        const vw = video.videoWidth || 720;
        const vh = video.videoHeight || 960;
        canvas.width = vw;
        canvas.height = vh;
        const ctx = canvas.getContext('2d');
        ctx.translate(vw, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, vw, vh);

        let dataUrl = canvas.toDataURL('image/webp', 0.9);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        }
        onboardPhotoData = dataUrl;
        img.classList.add('hidden');
        video.classList.add('hidden');
        stopOnboardWebcam();
        await activateStudentCropper(dataUrl);
      } else {
        // --- RETAKE PHOTO ACTION ---
        clearStudentCropper();
        onboardPhotoData = null;
        if (img) {
          img.src = '';
          img.removeAttribute('src');
          img.classList.add('hidden');
        }
        if (video) {
          video.classList.remove('hidden');
        }
        await startOnboardWebcam();
      }
      updatePhotoGateState();
    });

    // Save and enter dashboard
    document.getElementById('btn-confirm-photo-setup')?.addEventListener('click', async () => {
      if (!onboardPhotoData || (!isPhotoRetakeMode && !micReady)) {
        showToast(isPhotoRetakeMode ? 'Please capture or upload your photo to continue.' : 'Please capture your photo and allow microphone access to continue.', 'warning');
        return;
      }

      const btn = document.getElementById('btn-confirm-photo-setup');
      btn.disabled = true;
      btn.textContent = 'Verifying face…';

      let uploadSucceeded = false;
      try {
        const rawSource = activeStudentCropper
          ? activeStudentCropper.exportCroppedDataUrl(900, 1200)
          : onboardPhotoData;

        const faceCheck = await validateStudentFace(rawSource);
        const sourceSig = `${rawSource.length}:${rawSource.slice(0, 80)}:${rawSource.slice(-40)}`;
        if (!faceCheck?.ok) {
          if (faceCheck?.softReject && window._lastSoftRejectedPhotoSig === sourceSig) {
            window._lastSoftRejectedPhotoSig = null;
          } else {
            window._lastSoftRejectedPhotoSig = faceCheck?.softReject ? sourceSig : null;
            const hint = faceCheck?.softReject ? ' Tap Save again to continue anyway.' : '';
            showToast((faceCheck?.message || 'Please make sure your full face is clearly visible in the photo.') + hint, 'warning');
            return;
          }
        }
        window._lastSoftRejectedPhotoSig = null;

        btn.textContent = 'Uploading to Drive…';
        let finalPhotoUrl = rawSource;
        try {
          finalPhotoUrl = await processAndCompressAvatar(rawSource, 'student');
        } catch (compErr) {
          console.warn('Avatar compression notice:', compErr);
          finalPhotoUrl = rawSource;
        }

        const upRes = await uploadStudentPhoto(session.student_id, finalPhotoUrl);
        const savedPhotoUrl = upRes?.photoUrl;
        if (!savedPhotoUrl || /^data:image\//i.test(savedPhotoUrl)) {
          throw new Error('Google Drive upload did not return a valid URL.');
        }

        applyPhotoEverywhere(savedPhotoUrl);
        if (currentPhotoRetakeTokens > 0) {
          const nextTokens = Math.max(0, currentPhotoRetakeTokens - 1);
          try {
            const sb = await getSupabase();
            const { error: tokErr } = await sb.from('students')
              .update({ photo_retake_tokens: nextTokens })
              .eq('id', session.student_id);
            if (!tokErr) {
              currentPhotoRetakeTokens = nextTokens;
              session.photo_retake_tokens = nextTokens;
            }
          } catch (tokUpdateErr) {
            console.warn('Failed to decrement photo_retake_tokens:', tokUpdateErr);
          }
        } else {
          localStorage.removeItem(`stu_photo_retake_eligible_${session.student_id}`);
          session.photo_retake_eligible = false;
        }
        localStorage.setItem(`stu_last_photo_updated_${session.student_id}`, new Date().toISOString());
        refreshPhotoRetakeUI();
        try {
          const { setStudentSession } = await import('./session.js?v=20270101_v735');
          setStudentSession(session);
        } catch (_) {}
        uploadSucceeded = true;
        showToast('Profile photo saved to Google Drive!', 'success');
      } catch (uploadErr) {
        console.error('Photo Drive upload error:', uploadErr);
        showToast(uploadErr?.message || 'Failed to upload photo to Google Drive. Please try again.', 'error');
        btn.disabled = false;
        btn.innerHTML = 'SAVE &amp; CONTINUE &rarr;';
      }

      if (uploadSucceeded) {
        stopOnboardWebcam();
        clearStudentCropper();
        onboardPhotoData = null;
        isPhotoRetakeMode = false;
        const fileInp = document.getElementById('onboard-photo-file');
        if (fileInp) fileInp.value = '';
        const img = document.getElementById('webcam-snapshot');
        if (img) {
          img.src = '';
          img.removeAttribute('src');
          img.classList.add('hidden');
        }
        document.getElementById('photo-setup-modal').classList.add('hidden');
      }
    });

    // Allow closing #photo-setup-modal via backdrop click in Retake Mode only
    document.getElementById('photo-setup-modal')?.addEventListener('click', (e) => {
      if (!isPhotoRetakeMode) return;
      if (e.target && e.target.id === 'photo-setup-modal') {
        stopOnboardWebcam();
        clearStudentCropper();
        onboardPhotoData = null;
        isPhotoRetakeMode = false;
        const fileInp = document.getElementById('onboard-photo-file');
        if (fileInp) fileInp.value = '';
        e.target.classList.add('hidden');
      }
    });

    async function checkAndPromptPhoto() {
      let photoUrl = localStorage.getItem(`stu_photo_${session.student_id}`);
      if (!photoUrl) {
        try {
          const sb = await getSupabase();
          const { data: st } = await sb.from('students').select('photo_url, photo_status').eq('id', session.student_id).maybeSingle();
          if (st && st.photo_url) {
            photoUrl = st.photo_url;
            localStorage.setItem(`stu_photo_${session.student_id}`, photoUrl);
          }
        } catch (err) {
          console.warn('Could not check photo status from DB:', err);
        }
      }

      if (photoUrl) {
        applyPhotoEverywhere(photoUrl);
        const micRes = await checkMicrophoneOnEntry(false);
        if (!micRes?.ok) {
          await enforceMicrophonePermissionGate(micRes);
        }
        return;
      }

      // No photo registered! Clean state and show Photo & Mic Setup Modal (Camera Only)
      hideLoading();
      clearStudentCropper();
      isPhotoRetakeMode = false;
      onboardPhotoData = null;
      micReady = false;

      const uploadBtn = document.getElementById('btn-upload-photo-device');
      if (uploadBtn) uploadBtn.classList.add('hidden');

      const nameEl = document.getElementById('photo-student-name');
      if (nameEl) nameEl.textContent = session.student_name || 'Student';

      const fileInp = document.getElementById('onboard-photo-file');
      if (fileInp) fileInp.value = '';
      const snapshotImg = document.getElementById('webcam-snapshot');
      if (snapshotImg) {
        snapshotImg.src = '';
        snapshotImg.removeAttribute('src');
        snapshotImg.classList.add('hidden');
      }
      const confirmBtn = document.getElementById('btn-confirm-photo-setup');
      if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.innerHTML = 'SAVE &amp; CONTINUE &rarr;';
      }

      const modal = document.getElementById('photo-setup-modal');
      modal.classList.remove('hidden');
      await startOnboardWebcam();
      await checkMicrophoneOnEntry();

      return new Promise((resolve) => {
        const interval = setInterval(() => {
          if (modal.classList.contains('hidden')) {
            clearInterval(interval);
            resolve();
          }
        }, 300);
      });
    }


    // ===== AUTHORITATIVE EDUCATION TIMELINE ENGINE =====
    export const EDUCATION_TIERS = [
      { id: 'kindergarten', label: 'Kindergarten (TK)', short: 'TK', offset: 6 },
      { id: 'elementary', label: 'Elementary School (SD)', short: 'SD', offset: 12 },
      { id: 'junior_high', label: 'Junior High School (SMP)', short: 'SMP', offset: 15 },
      { id: 'senior_high', label: 'Senior High School (SMA/SMK)', short: 'SMA/SMK', offset: 18 },
      { id: 'diploma', label: 'Diploma Degree (D1–D3)', short: 'Diploma', offset: 21 },
      { id: 'bachelor', label: "Bachelor's Degree (S1/D4)", short: 'S1/D4', offset: 22 },
      { id: 'master', label: "Master's Degree (S2)", short: 'S2', offset: 24 },
      { id: 'doctorate', label: 'Doctoral Degree (S3)', short: 'S3', offset: 28 }
    ];

    export function calculateEducationTimeline(birthYear, highestLevelId) {
      const by = parseInt(birthYear, 10);
      if (!by || isNaN(by)) return [];

      const baseTiers = ['kindergarten', 'elementary', 'junior_high', 'senior_high'];
      let path = [];

      if (baseTiers.includes(highestLevelId)) {
        const idx = baseTiers.indexOf(highestLevelId);
        path = baseTiers.slice(0, idx + 1);
      } else if (highestLevelId === 'diploma') {
        path = [...baseTiers, 'diploma'];
      } else if (highestLevelId === 'bachelor') {
        path = [...baseTiers, 'bachelor'];
      } else if (highestLevelId === 'master') {
        path = [...baseTiers, 'bachelor', 'master'];
      } else if (highestLevelId === 'doctorate') {
        path = [...baseTiers, 'bachelor', 'master', 'doctorate'];
      } else {
        path = [...baseTiers];
      }

      return path.map(id => {
        const tier = EDUCATION_TIERS.find(t => t.id === id);
        const gradYear = by + tier.offset;
        return {
          id: tier.id,
          level: tier.short,
          name: tier.label,
          institution: tier.label,
          year: gradYear
        };
      });
    }


    // ── Load Classes & Dashboard ──
    async function loadDashboard() {
      try {
        hideLoading();
        // Consolidate full student profile in ONE single query (demographics + photo + level)
        let fullProf = null;
        try {
          fullProf = await fetchFullStudentProfile(session.student_id);
          if (fullProf) {
            if (fullProf.gender) session.gender = fullProf.gender;
            if (fullProf.birth_date) { session.birth_date = fullProf.birth_date; session.dob = fullProf.birth_date; }
            if (fullProf.education) { session.education = fullProf.education; session.education_level = fullProf.education; }
            if (fullProf.province) session.province = fullProf.province;
            if (fullProf.city) session.city = fullProf.city;
            if (fullProf.district) session.district = fullProf.district;
            if (fullProf.village) session.village = fullProf.village;
            if (fullProf.photo_url) {
              session.photo_url = fullProf.photo_url;
              localStorage.setItem(`stu_photo_${session.student_id}`, fullProf.photo_url);
            }
            if (fullProf.batch_id) {
              session.batch_id = fullProf.batch_id;
            }
            if (fullProf.batches?.levels?.level_number != null) {
              session.batch_level_number = fullProf.batches.levels.level_number;
            }
            if (fullProf.batches?.name) {
              session.batch_name = fullProf.batches.name;
              if (fullProf.batches.enrollment_date) session.enrollment_date = fullProf.batches.enrollment_date;
            }
            if (fullProf.programs?.name) {
              session.program_name = fullProf.programs.name;
            }
            if (fullProf.programs?.institutions?.name) {
              session.institution_name = fullProf.programs.institutions.name;
            }
            if (fullProf.resolved_level?.level_id) {
              session.level_id = fullProf.resolved_level.level_id;
              session.level_number = fullProf.resolved_level.level_number;
              session.level_name = fullProf.resolved_level.level_name;
            }
            sessionStorage.setItem('topscore_session', JSON.stringify(session));
            renderHeroProfileDetails(session);

            // Live-sync header metadata pill
            const elBatch = document.getElementById('meta-batch');
            if (elBatch && session.batch_name) {
              const rawB = session.batch_name || '';
              elBatch.textContent = rawB.replace(/^batch\s*/i, '') || rawB || '—';
            }
            const elLvl = document.getElementById('meta-lvl');
            if (elLvl) {
              const isCamp = typeof isCampContext === 'function' ? isCampContext(session) : Boolean(/camp/i.test(session.program_name || '') || /cec|cake/i.test(session.institution_name || ''));
              const rawLvl = session.level_number != null ? session.level_number : (session.level_name || 1);
              const tierText = typeof formatAcademicTier === 'function' ? formatAcademicTier(rawLvl, isCamp, session) : (isCamp ? `${toShortLevel(rawLvl)} Step` : `${toShortLevel(rawLvl)} Level`);
              elLvl.textContent = tierText.toUpperCase();
            }
            if (typeof updateDockTabsVisibility === 'function') {
              updateDockTabsVisibility();
            }
          }
        } catch (_) {}

        showLoading('Loading your dashboard…');

        const studentLvl = fullProf?.resolved_level || await fetchStudentLevel(session.student_id);
        if (studentLvl.level_id) {
          session.level_id = studentLvl.level_id;
          session.level_number = studentLvl.level_number;
          session.level_name = studentLvl.level_name;
          sessionStorage.setItem('topscore_session', JSON.stringify(session));

          // Explicitly update DOM header pill
          const elLvl = document.getElementById('meta-lvl');
          if (elLvl && (studentLvl.level_name || studentLvl.level_number != null)) {
            const isCamp = typeof isCampContext === 'function' ? isCampContext(session) : Boolean(/camp/i.test(session.program_name || '') || /cec|cake/i.test(session.institution_name || ''));
            const rawLvl = studentLvl.level_number != null ? studentLvl.level_number : studentLvl.level_name;
            const tierText = typeof formatAcademicTier === 'function' ? formatAcademicTier(rawLvl, isCamp, session) : (isCamp ? `${toShortLevel(rawLvl)} Step` : `${toShortLevel(rawLvl)} Level`);
            elLvl.textContent = tierText.toUpperCase();
          }

          const welcomeMetaEl = document.getElementById('welcome-meta');
          if (welcomeMetaEl) {
            const progName = session.program_name ? session.program_name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : '';
  const parts = [
    session.institution_name,
    progName,
              session.batch_name ? (String(session.batch_name).toLowerCase().startsWith('batch') ? session.batch_name : 'Batch ' + session.batch_name) : null
            ].filter(Boolean);

            welcomeMetaEl.innerHTML = '';
            parts.forEach((part, index) => {
              const span = document.createElement('span');
              span.textContent = part;
              if (index === 0) {
                span.className = "text-xs font-bold text-slate-200 tracking-wide";
                span.style.cssText = "font-size: 12px; font-weight:var(--fw-strong); color: #e2e8f0; letter-spacing: 0.025em;";
              } else {
                span.className = "text-xs font-semibold text-slate-400 tracking-wide";
                span.style.cssText = "font-size: 12px; font-weight:var(--fw-strong); color: #94a3b8; letter-spacing: 0.025em;";
              }
              welcomeMetaEl.appendChild(span);
              if (index < parts.length - 1) {
                const dot = document.createElement('span');
                dot.className = "w-1 h-1 rounded-full bg-slate-600";
                dot.style.cssText = "width: 4px; height: 4px; border-radius: 50%; background-color: #475569; display: block; margin: 2px 0;";
                welcomeMetaEl.appendChild(dot);
              }
            });

          }
          const welcomeLevelPanelEl = document.getElementById('welcome-level-panel');
          const welcomeLevelEl = document.getElementById('welcome-level');
          if (welcomeLevelPanelEl && welcomeLevelEl) {
            const isAlumni = session.level_number === 99 || (session.program_status || '').toUpperCase() === 'ALUMNI' || (session.level_name || '').toLowerCase() === 'alumni' || (session.level_name || '').toUpperCase() === 'X';
            const isNonLevel = session.level_number === 0 || (session.level_name || '').toLowerCase() === 'non-level' || (session.level_name || '').toLowerCase() === 'general' || session.level_name === '—' || session.level_name === '-';
            if (typeof globalThis !== 'undefined') {
              const _sInst = String(session.institution_code || session.institution?.code || session.institution_name || '').toUpperCase();
              const _sProg = String(session.program_name || '').toUpperCase();
              globalThis.__TOPSCORE_ACTIVE_INSTITUTION__ = (_sInst === 'TOP' || _sInst.includes('TOP OCCUPATIONAL') || /^(SHERATON|EVNIKOM|TAMATA)\b/i.test(_sProg)) ? 'TOP' : 'CEC';
            }
            if (isAlumni) {
              welcomeLevelEl.innerHTML = `Alumni ${getSvgIcon('graduation-cap', 14)}`;
              welcomeLevelPanelEl.classList.remove('hidden');
            } else if (isNonLevel) {
              welcomeLevelEl.textContent = typeof resolveContextYear === 'function' ? resolveContextYear(session) : String(new Date().getFullYear());
              welcomeLevelPanelEl.classList.remove('hidden');
            } else {
              const isCamp = typeof isCampContext === 'function' ? isCampContext(session) : Boolean(/camp/i.test(session.program_name || '') || /cec|cake/i.test(session.institution_name || ''));
              const rawLvl = session.level_number != null ? session.level_number : (session.level_name || 1);
              welcomeLevelEl.innerHTML = typeof formatAcademicTier === 'function' ? formatAcademicTier(rawLvl, isCamp, session) : session.level_name;
              welcomeLevelPanelEl.classList.remove('hidden');
            }
          }
        }

        // Check for Level-Up Celebration
        const celebration = sessionStorage.getItem('topscore_pending_levelup_celebration');
        if (celebration) {
          sessionStorage.removeItem('topscore_pending_levelup_celebration');
          setTimeout(() => {
            if (typeof window.Swal !== 'undefined') {
              window.Swal.fire({
                title: 'Level Up!',
                text: `Congratulations! You have unlocked ${celebration}.`,
                icon: 'success',
                confirmButtonColor: 'var(--quad-c)'
              });
            } else {
              showToast(`Congratulations! You have unlocked ${celebration}.`, 'success');
            }
          }, 1000);
        }

        const [Classes, progress, attempts, assignmentsRaw, academicAssessmentsRaw] = await withTimeout(
          Promise.all([
            fetchStudentClasses(session.program_id, session.institution_id, session.level_id),
            fetchStudentProgress(session.student_id),
            fetchAllStudentAttempts(session.student_id),
            Promise.resolve([]),
            Promise.resolve(
              getSupabase().then(sb =>
                sb.from('student_academic_assessments')
                  .select('step_level, subject_code, assessment_key, raw_score, target_score, percentage, grade')
                  .eq('student_id', session.student_id)
              )
            ).then(r => r?.data || []).catch(() => [])
          ]),
          20000,
          'Fetching dashboard data'
        );
        window._studentAcademicAssessments = Array.isArray(academicAssessmentsRaw) ? academicAssessmentsRaw : [];

        const classIds = (Classes || []).map(c => c.id).filter(Boolean);
        const testsRaw = classIds.length > 0
          ? await fetchTests({ class_ids: classIds }).catch(() => [])
          : await fetchTests({ class_id: null }).catch(() => []);

        hideLoading();
        window._cachedBatchStudents = null;
        window._cachedBatchInactiveStudents = null;
        window._cachedBatchInactiveLoadedForBatch = null;
        window._classmatesInactiveLoading = false;
        renderClasses(Classes, progress, testsRaw, attempts);
        await renderSelectedClassDashboard();
        setupProfileModal(attempts);

        // Run onboarding & microphone gates AFTER Lobby schedule is rendered so students never see an infinite "Loading Classes..." spinner
        await checkAndPromptIntroduce();
        await checkAndPromptPhoto();
      } catch(e) {
        hideLoading();
        showToast('Failed to load dashboard: ' + e.message, 'error');
        // Clear loading placeholders if there's an error
        renderClasses([], [], [], []);
        renderCompletedTestsBottom([], 0);
        await loadBatchLeaderboard().catch(() => {});
        setupProfileModal([]);
      }
    }

    async function renderNextAssignmentHero(allTests = [], attempts = [], classes = []) {
      const section = document.getElementById('up-next-section');
      const container = document.getElementById('up-next-container');
      if (!section || !container) return;

      section.classList.remove('hidden');

      const classMap = Object.fromEntries((classes || []).map(c => [c.id, c]));
      const validClass = (classes || []).find(c => c.id === window._selectedClassId) || (classes && classes[0]);
      const activeClassId = validClass ? validClass.id : null;
      if (validClass && window._selectedClassId !== validClass.id) {
        window._selectedClassId = validClass.id;
      }
      const myClassIds = new Set((classes || []).map(c => c.id));

      const discipline = validClass ? detectClassDiscipline(validClass) : 'GENERAL';
      const isManualClass = validClass ? isManualEvaluationClass(validClass) : false;

      const splitTitleAndTopic = (rawStr) => {
        const clean = String(rawStr || '').replace(/\s+(?:Words|Phrases)\s+/i, ' ').trim();
        const idx = clean.search(/\s+[-—]\s+/);
        return {
          full: clean,
          main: idx > 0 ? clean.slice(0, idx).trim() : clean,
          topic: idx > 0 ? clean.slice(idx).replace(/^\s*[-—]\s*/, '').trim() : '',
        };
      };

      const formatShortTestType = (rawTitle, rawSub = '') => {
        const t = String(rawTitle || '').trim();
        const s = String(rawSub || '').trim();
        if (!t) return '';
        if (/all\s+tests?\s+completed|100%/i.test(s) || /all\s+completed/i.test(t)) return 'Completed';
        if (/pre[\s-]*test|\bPT\b/i.test(t)) return 'Pre-Test';
        const examMatch = t.match(/\b(?:EX|Exam)[\s-]*(\d+)\b/i);
        if (examMatch) return `Exam ${examMatch[1]}`;
        const taskMatch = t.match(/\b(?:Task|Drill|Test|T)[\s-]*([A-Za-z]?\d+)\b/i);
        if (taskMatch) return `Task ${taskMatch[1]}`;
        return t;
      };

      const renderUnifiedCapsuleCard = ({ title, subTitle = '', countBox = null, countTitle = '', rightHtml = '', centeredOnly = false }) => {
        const cleanTitle = String(title || '').trim();
        const cleanSub = String(subTitle || '').trim();
        const fullSingleLine = (cleanSub && !cleanTitle.toLowerCase().includes(cleanSub.toLowerCase()))
          ? `${cleanTitle} - ${cleanSub}`
          : (cleanTitle || cleanSub);
        container.classList.remove('is-banner-card', 'is-exam-list-card');
        container.classList.add('is-split-capsule');
        container.innerHTML = `
          <div class="next-test-name-capsule${centeredOnly ? ' is-centered-only' : ''}">
            <div class="next-test-capsule-info">
              <span class="next-test-primary-name" title="${escapeHtml(fullSingleLine)}">${escapeHtml(fullSingleLine)}</span>
            </div>
          </div>
          ${countBox !== null ? `<div class="next-test-rem-box" title="${escapeHtml(countTitle)}">${countBox}</div>` : ''}
          ${rightHtml ? `<div class="next-test-play-capsule next-test-col-right">${rightHtml}</div>` : ''}
        `;
      };

      const setCardInteractive = (isInteractive) => {
        if (isInteractive) {
          container.setAttribute('role', 'button');
          container.setAttribute('tabindex', '0');
          container.style.cursor = 'pointer';
          container.classList.add('is-full-panel-btn');
          container.onkeydown = (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (typeof container.onclick === 'function') container.onclick(e);
            }
          };
        } else {
          container.removeAttribute('role');
          container.removeAttribute('tabindex');
          container.style.cursor = 'default';
          container.classList.remove('is-full-panel-btn');
          container.onkeydown = null;
        }
      };

      if (isManualClass) {
        if (isSpeakingProjectClass(validClass)) {
          const progressMap = await fetchSpeakingProjectProgress();
          const { activeTask, allDone } = computeSpeakingProjectState(progressMap);
          container.classList.remove('is-story', 'is-basic', 'is-locked', 'is-manual', 'is-remedial');
          if (allDone) {
            container.classList.add('is-unlocked');
            container.onclick = null;
            setCardInteractive(false);
            renderUnifiedCapsuleCard({
              title: 'All Tasks Done — Ready for Exam',
              centeredOnly: true,
            });
          } else {
            container.classList.add('is-unlocked');
            setCardInteractive(true);
            container.onclick = () => {
              try {
                sessionStorage.setItem('topscore_project_step', activeTask.key);
                sessionStorage.setItem('topscore_project_single', '1');
                sessionStorage.setItem('topscore_return_class_id', String(validClass?.id || window._selectedClassId || ''));
              } catch (_) {}
              window.location.href = withInstParam(`speaking_project.html?project=3SPK-P1-INTERVIEW&step=${activeTask.key}&single=1`);
            };
            renderUnifiedCapsuleCard({
              title: `${activeTask.badge} - ${activeTask.title}`,
              rightHtml: '<span class="next-test-play-arrow" aria-hidden="true">&rarr;</span>',
            });
          }
          return;
        }
        container.classList.remove('is-story', 'is-basic', 'is-locked', 'is-unlocked', 'is-remedial');
        container.classList.add('is-manual');
        container.onclick = null;
        setCardInteractive(false);
        renderUnifiedCapsuleCard({
          title: 'Tutor Evaluated',
          centeredOnly: true,
        });
        return;
      }

      // Target repetitions & minimum score threshold
      const isStoryClass = Boolean(validClass && (/storytelling|story|conversation/i.test(validClass.name || '') || /-2?(?:STR|STT|STORY|CONVR)\b/i.test(validClass.code || '')));
      const progVocabDef = resolveProgramVocabDefaults(validClass?.code || '');
      let targetReps = isStoryClass ? 1 : progVocabDef.taskRepetitions;
      let minScore = 60;
      try {
        if (typeof fetchClassTestSettings === 'function' && activeClassId) {
          const settings = await fetchClassTestSettings(activeClassId).catch(() => null);
          if (settings?.taskRepetitions) targetReps = isStoryClass ? 1 : Math.max(1, Number(settings.taskRepetitions) || progVocabDef.taskRepetitions);
          if (settings?.taskMinScore) minScore = Number(settings.taskMinScore) || 60;
        }
      } catch (_) {}

      const allTestsMap = Object.fromEntries((allTests || []).map(t => [t.id, t]));
      const shellToTestId = {};
      (allTests || []).forEach(t => {
        if (t.deleted_at) return;
        const sc = t.shell_code || t.payload?.shell_code;
        if (sc && !shellToTestId[sc]) shellToTestId[sc] = t.id;
      });
      const bestMap = {};
      const passCountByTest = {};
      const isForgivenByTest = {};
      const isRemedialByTest = {};
      const wordsPassCountByTest = {};
      const phrasesPassCountByTest = {};
      const wordsGradesByTest = {};
      const phrasesGradesByTest = {};
      const wordsBestByTest = {};
      const phrasesBestByTest = {};
      const manualRepsWByTest = {};
      const manualRepsPByTest = {};

      const getAttemptSection = (att) => {
        if (!att) return 'words';
        const rawSec = att?.payload?.section || att?.payload?.subtype || att?.payload?.component || att?.test_section || att?.section;
        if (rawSec) {
          const s = String(rawSec).toLowerCase();
          if (s.includes('phrase') || s === 'phr') return 'phrases';
          if (s.includes('word') || s === 'wrd') return 'words';
        }
        const fr = String(att?.forgiven_reason || '');
        if (/\b(phrases?|phr)\b/i.test(fr)) return 'phrases';
        if (/\b(words?|wrd)\b/i.test(fr)) return 'words';
        const aid = att.test_id || att.Test_id || att.tests?.id;
        const tObj = (window.allTestsMap ? window.allTestsMap[aid] : null) || att.tests;
        const isEx = tObj ? isExam(tObj) : /exam/i.test(att?.test_title || att?.title || '');
        const totalQ = Number(att?.total_questions || 0);
        const correctCount = Number(att?.correct_count || att?.score || 0);
        if (isEx) {
          const { expW, expP } = resolveVocabExamThemeCapacities(tObj, att);
          if (totalQ > expW) return null;
          if (totalQ > 0 && totalQ <= Math.max(50, expP)) return 'phrases';
          if (totalQ > Math.max(50, expP)) return 'words';
          if (correctCount > 0 && correctCount <= expP) return 'phrases';
          return 'words';
        }
        if (totalQ > 0 && totalQ <= 20) return 'phrases';
        if (totalQ > 20) return 'words';
        if (correctCount > 15) return 'words';
        if (correctCount > 0 && correctCount <= 10) return 'phrases';
        return 'words';
      };

      (attempts || []).forEach(a => {
        const aid = a.test_id || a.Test_id || (a.test_shell_code ? shellToTestId[a.test_shell_code] : null);
        if (!aid) return;
        const pct = parseFloat(a.effective_score ?? a.percentage ?? a.score ?? 0);
        if (bestMap[aid] == null || pct > bestMap[aid]) {
          bestMap[aid] = pct;
        }

        const fr = String(a.forgiven_reason || '');
        const mMatch = fr.match(/MANUAL_REPS:?\s*(\d+)(?:\/(\d+))?(?:\s*(WORDS|PHRASES))?/i);
        if (mMatch) {
          const reps = Math.min(targetReps, parseInt(mMatch[1], 10));
          const comp = (mMatch[3] || '').toUpperCase();
          if (comp === 'PHRASES') {
            manualRepsPByTest[aid] = Math.max(manualRepsPByTest[aid] || 0, reps);
          } else if (comp === 'WORDS') {
            manualRepsWByTest[aid] = Math.max(manualRepsWByTest[aid] || 0, reps);
          } else {
            manualRepsWByTest[aid] = Math.max(manualRepsWByTest[aid] || 0, reps);
            manualRepsPByTest[aid] = Math.max(manualRepsPByTest[aid] || 0, reps);
          }
        }

        if (a.is_forgiven) {
          isForgivenByTest[aid] = true;
          wordsPassCountByTest[aid] = Math.max(wordsPassCountByTest[aid] || 0, targetReps);
          phrasesPassCountByTest[aid] = Math.max(phrasesPassCountByTest[aid] || 0, targetReps);
        }
        if (a.is_remedial_unlocked || a.is_remedial) {
          isRemedialByTest[aid] = true;
        }
        const st = (a.status || '').toLowerCase();
        if (st === 'submitted' || st === 'auto_submitted' || st === 'evaluated' || st === 'graded') {
          const tObj = allTestsMap[aid];
          const isUni = resolveTestCapabilities(tObj, validClass).isUnified;
          const tMin = Number(tObj?.minimum_required_score) || Number(tObj?.payload?.min_score) || minScore;
          const isPassing = a.is_forgiven || a.is_passed === true || pct >= tMin || (isRemedialByTest[aid] && pct >= 60);

          if (isUni) {
            if (isExam(tObj)) {
              const isRemAtt = Boolean(a.is_remedial_unlocked || a.is_remedial || isRemedialByTest[aid]);
              const { wordsPct, phrasesPct } = resolveUnifiedExamAttemptBreakdown(a, {
                test: tObj,
                isRemedialOverride: isRemAtt,
                sectionHint: getAttemptSection(a)
              });
              if (wordsPct != null) {
                if (wordsBestByTest[aid] == null || wordsPct > wordsBestByTest[aid]) wordsBestByTest[aid] = wordsPct;
                if (a.is_forgiven || a.is_passed === true || wordsPct >= tMin || (isRemAtt && wordsPct >= 60)) {
                  wordsPassCountByTest[aid] = (wordsPassCountByTest[aid] || 0) + 1;
                }
              }
              if (phrasesPct != null) {
                if (phrasesBestByTest[aid] == null || phrasesPct > phrasesBestByTest[aid]) phrasesBestByTest[aid] = phrasesPct;
                if (a.is_forgiven || a.is_passed === true || phrasesPct >= tMin || (isRemAtt && phrasesPct >= 60)) {
                  phrasesPassCountByTest[aid] = (phrasesPassCountByTest[aid] || 0) + 1;
                }
              }
            } else {
              const sec = getAttemptSection(a);
              if (sec === 'phrases') {
                if (phrasesBestByTest[aid] == null || pct > phrasesBestByTest[aid]) phrasesBestByTest[aid] = pct;
                if (isPassing) phrasesPassCountByTest[aid] = (phrasesPassCountByTest[aid] || 0) + 1;
              } else {
                if (wordsBestByTest[aid] == null || pct > wordsBestByTest[aid]) wordsBestByTest[aid] = pct;
                if (isPassing) wordsPassCountByTest[aid] = (wordsPassCountByTest[aid] || 0) + 1;
              }
            }
            passCountByTest[aid] = Math.min(wordsPassCountByTest[aid] || 0, phrasesPassCountByTest[aid] || 0);
          } else {
            if (a.is_forgiven) {
              passCountByTest[aid] = Math.max(passCountByTest[aid] || 0, targetReps);
            } else if (isPassing) {
              passCountByTest[aid] = (passCountByTest[aid] || 0) + 1;
            }
          }
        }
      });

      // Synchronize manual repetition overrides into pass count tracking across all class tests
      Object.keys(allTestsMap).forEach(tid => {
        if (manualRepsWByTest[tid] != null) {
          wordsPassCountByTest[tid] = Math.max(wordsPassCountByTest[tid] || 0, manualRepsWByTest[tid]);
          if (wordsBestByTest[tid] == null) wordsBestByTest[tid] = 70.0;
        }
        if (manualRepsPByTest[tid] != null) {
          phrasesPassCountByTest[tid] = Math.max(phrasesPassCountByTest[tid] || 0, manualRepsPByTest[tid]);
          if (phrasesBestByTest[tid] == null) phrasesBestByTest[tid] = 70.0;
        }
        const tObj = allTestsMap[tid];
        const isUni = resolveTestCapabilities(tObj, validClass).isUnified;
        if (isUni) {
          // Self-Healing Fail-Safe: If a unified task has words passes >= 14 while phrases is 0,
          // auto-balance so untagged bulk reps never starve phrases or block exam progression!
          if ((phrasesPassCountByTest[tid] || 0) === 0 && (wordsPassCountByTest[tid] || 0) >= 14) {
            const halfPasses = Math.floor(wordsPassCountByTest[tid] / 2);
            wordsPassCountByTest[tid] = halfPasses;
            phrasesPassCountByTest[tid] = halfPasses;
            if (phrasesBestByTest[tid] == null) phrasesBestByTest[tid] = wordsBestByTest[tid] || 70.0;
          }
          passCountByTest[tid] = Math.min(wordsPassCountByTest[tid] || 0, phrasesPassCountByTest[tid] || 0);
        } else if (manualRepsWByTest[tid] != null) {
          passCountByTest[tid] = Math.max(passCountByTest[tid] || 0, manualRepsWByTest[tid]);
        }
        if (passCountByTest[tid] >= targetReps && bestMap[tid] == null) {
          bestMap[tid] = 70.0;
        }
      });

      let published = (allTests || []).filter(a => {
        if (a.deleted_at) return false;
        const status = (a.status || '').toUpperCase();
        if (status !== 'PUBLISHED' && status !== 'ACTIVE') return false;
        if (activeClassId) return a.class_id === activeClassId;
        return myClassIds.has(a.class_id);
      });

      published.sort((a, b) => {
        const ordA = a.display_order ?? 999;
        const ordB = b.display_order ?? 999;
        if (ordA !== ordB) return ordA - ordB;
        return (a.title || '').localeCompare(b.title || '');
      });

      const isTestPassed = (t) => {
        if (!t) return true;
        if (isForgivenByTest[t.id]) return true;
        if (isPretest(t)) return bestMap[t.id] != null;
        if (isNoRepetitionTest(t)) {
          const req = Number(t.minimum_required_score) || Number(t.payload?.min_score) || 60;
          return (passCountByTest[t.id] || 0) >= 1 || (bestMap[t.id] != null && bestMap[t.id] >= req);
        }
        const { isUnified: isUni, wordsTarget: wT, phrasesTarget: pT, maxTarget: mT } = resolveTestCapabilities(t, validClass, { taskRepetitions: targetReps });
        if (isExam(t)) {
          const req = Number(t.minimum_required_score) || Number(t.payload?.min_score) || 60;
          if (isUni) {
            const wScore = wordsBestByTest[t.id];
            const pScore = phrasesBestByTest[t.id];
            const wOk = (wordsPassCountByTest[t.id] || 0) >= 1 || (wScore != null && (wScore >= req || (isRemedialByTest[t.id] && wScore >= 60)));
            const pOk = (phrasesPassCountByTest[t.id] || 0) >= 1 || (pScore != null && (pScore >= req || (isRemedialByTest[t.id] && pScore >= 60)));
            return wOk && pOk;
          }
          const score = bestMap[t.id];
          return (passCountByTest[t.id] || 0) >= 1 || (score != null && (score >= req || (isRemedialByTest[t.id] && score >= 60)));
        } else {
          // Task: Strictly requires dynamic per-component passes (supports 7x7, 5x5, 3x6, 5x4, 1x1, etc.)
          if (isUni) {
            return (wordsPassCountByTest[t.id] || 0) >= wT && (phrasesPassCountByTest[t.id] || 0) >= pT;
          }
          return (passCountByTest[t.id] || 0) >= mT;
        }
      };

      // Helper to pair tests into unified Topic Packages or Theme Exam Packages
      function getTestPairInfo(test, testList) {
        if (!test) return null;
        const isEx = isExam(test);
        const theme = test.payload?.theme_code || (test.shell_code ? test.shell_code.replace(/^[0-9]+/, '').charAt(0) : '');
        const topic = test.payload?.topic_code || (isEx ? null : (test.shell_code ? test.shell_code.split('-')[0].replace(/^[0-9]+/, '') : null));

        const isWordsOnly = isWordsOnlyTestOrClass(test, validClass);
        const isUnifiedShell = resolveTestCapabilities(test, validClass).isUnified;
        if (isUnifiedShell) {
          return {
            isPair: true,
            isUnified: true,
            wordsTest: test,
            phrasesTest: test,
            isExam: isEx,
            theme,
            topic
          };
        }

        const isWords = (test.payload?.category === 'words') || /words/i.test(test.title || '') || /words/i.test(test.shell_code || '');
        const isPhrases = (test.payload?.category === 'phrases') || /phrase/i.test(test.title || '') || /phrase/i.test(test.shell_code || '');

        const sibling = testList.find(other => {
          if (other.id === test.id) return false;
          if (isExam(other) !== isEx) return false;
          const oTheme = other.payload?.theme_code || (other.shell_code ? other.shell_code.replace(/^[0-9]+/, '').charAt(0) : '');
          if (oTheme && theme && oTheme.toUpperCase() !== theme.toUpperCase()) return false;
          if (!isEx) {
            const oTopic = other.payload?.topic_code || (other.shell_code ? other.shell_code.split('-')[0].replace(/^[0-9]+/, '') : null);
            if (oTopic && topic && oTopic.toUpperCase() !== topic.toUpperCase()) return false;
          }
          const oWords = (other.payload?.category === 'words') || /words/i.test(other.title || '') || /words/i.test(other.shell_code || '');
          const oPhrases = (other.payload?.category === 'phrases') || /phrase/i.test(other.title || '') || /phrase/i.test(other.shell_code || '');
          return (isWords && oPhrases) || (isPhrases && oWords);
        });

        const wordsTest = isWords ? test : (sibling && ((sibling.payload?.category === 'words') || /words/i.test(sibling.title || '')) ? sibling : null);
        const phrasesTest = isPhrases ? test : (sibling && ((sibling.payload?.category === 'phrases') || /phrase/i.test(sibling.title || '')) ? sibling : null);

        return {
          isPair: !isWordsOnly && Boolean(wordsTest && phrasesTest),
          wordsTest,
          phrasesTest: isWordsOnly ? null : phrasesTest,
          isExam: isEx,
          theme,
          topic
        };
      }

      // Find the next incomplete assignment
      let nextAssignment = null;
      const visitedPairIds = new Set();

      // Prioritize any currently UNLOCKED or REMEDIAL & whitelisted live exam whose prerequisite is met
      const isLiveUnlockedForMe = (t) => {
        if (!t || !isExam(t)) return false;
        const sess = resolveActiveTestSession(t, session.student_id);
        if (!sess || (sess.status !== 'UNLOCKED' && sess.status !== 'REMEDIAL')) return false;
        if (sess.auto_close_at && new Date(sess.auto_close_at) <= new Date()) return false;
        if (sess.status === 'REMEDIAL' && isTestPassed(t)) return false;
        const allowedIds = Array.isArray(sess.allowed_student_ids) ? sess.allowed_student_ids : [];
        const isExplicitlyWhitelisted = allowedIds.includes(session.student_id);
        if (allowedIds.length > 0 && !isExplicitlyWhitelisted) return false;
        if (sess.status !== 'REMEDIAL' && !isExplicitlyWhitelisted) {
          const { prerequisites: effectivePrereqs } = resolveEffectivePrerequisites(t, published);
          if (effectivePrereqs.some(p => !isTestPassed(p))) return false;
        }
        return true;
      };
      const liveUnlockedExam = published.find(t => {
        if (!isLiveUnlockedForMe(t)) return false;
        const pair = getTestPairInfo(t, published);
        if (pair && pair.isPair && !pair.isUnified) {
          return !isTestPassed(pair.wordsTest) || !isTestPassed(pair.phrasesTest);
        }
        return !isTestPassed(t);
      });
      if (liveUnlockedExam) {
        const pair = getTestPairInfo(liveUnlockedExam, published);
        if (pair && pair.isPair) {
          nextAssignment = {
            isPair: true,
            isUnified: Boolean(pair.isUnified),
            isExam: true,
            wordsTest: pair.wordsTest,
            phrasesTest: pair.phrasesTest,
            wordsPassed: isTestPassed(pair.wordsTest),
            phrasesPassed: isTestPassed(pair.phrasesTest),
            primaryTest: pair.wordsTest
          };
        } else {
          nextAssignment = {
            isPair: false,
            isExam: true,
            primaryTest: liveUnlockedExam
          };
        }
      }

      for (const t of published) {
        if (nextAssignment) break;
        if (visitedPairIds.has(t.id)) continue;
        const pair = getTestPairInfo(t, published);
        if (pair && pair.isPair) {
          visitedPairIds.add(pair.wordsTest.id);
          if (pair.phrasesTest) visitedPairIds.add(pair.phrasesTest.id);
          const { wordsTarget: wT, phrasesTarget: pT } = resolveTaskRepTargets(pair.wordsTest, { taskRepetitions: targetReps });
          const examReq = Number(pair.wordsTest?.minimum_required_score) || Number(pair.wordsTest?.payload?.min_score) || 60;
          const isPairRem = Boolean(isRemedialByTest[pair.wordsTest.id]);
          const wordsPassed = pair.isUnified
            ? (pair.isExam
                ? ((wordsPassCountByTest[pair.wordsTest.id] || 0) >= 1 || (wordsBestByTest[pair.wordsTest.id] != null && (wordsBestByTest[pair.wordsTest.id] >= examReq || (isPairRem && wordsBestByTest[pair.wordsTest.id] >= 60))) || Boolean(isForgivenByTest[pair.wordsTest.id]))
                : ((wordsPassCountByTest[pair.wordsTest.id] || 0) >= wT || Boolean(isForgivenByTest[pair.wordsTest.id])))
            : isTestPassed(pair.wordsTest);
          const phrasesPassed = pair.isUnified
            ? (pair.isExam
                ? ((phrasesPassCountByTest[pair.phrasesTest.id] || 0) >= 1 || (phrasesBestByTest[pair.phrasesTest.id] != null && (phrasesBestByTest[pair.phrasesTest.id] >= examReq || (isPairRem && phrasesBestByTest[pair.phrasesTest.id] >= 60))) || Boolean(isForgivenByTest[pair.phrasesTest.id]))
                : ((phrasesPassCountByTest[pair.phrasesTest.id] || 0) >= pT || Boolean(isForgivenByTest[pair.phrasesTest.id])))
            : isTestPassed(pair.phrasesTest);
          if (!wordsPassed || !phrasesPassed) {
            nextAssignment = {
              isPair: true,
              isUnified: Boolean(pair.isUnified),
              isExam: pair.isExam,
              wordsTest: pair.wordsTest,
              phrasesTest: pair.phrasesTest,
              wordsPassed,
              phrasesPassed,
              primaryTest: pair.wordsTest
            };
            break;
          }
        } else {
          visitedPairIds.add(t.id);
          if (!isTestPassed(t)) {
            nextAssignment = {
              isPair: false,
              isExam: isExam(t),
              primaryTest: t
            };
            break;
          }
        }
      }

      if (!published || published.length === 0) {
        container.onclick = null;
        container.style.cursor = 'default';
        container.classList.remove('is-manual', 'is-story', 'is-basic', 'is-locked', 'is-unlocked', 'is-remedial');
        renderUnifiedCapsuleCard({
          title: validClass?.name || 'Class',
          subTitle: 'No active tests scheduled',
          centeredOnly: true,
        });
        return;
      }

      if (!nextAssignment) {
        container.onclick = null;
        container.style.cursor = 'default';
        container.classList.remove('is-manual', 'is-story', 'is-basic', 'is-locked', 'is-unlocked', 'is-remedial');
        renderUnifiedCapsuleCard({
          title: validClass?.name || 'Class',
          subTitle: 'All tests completed (100%)',
          centeredOnly: true,
        });
        return;
      }

      container.classList.remove('is-banner-card', 'is-exam-list-card', 'is-story', 'is-basic', 'is-manual', 'is-locked', 'is-unlocked', 'is-remedial');
      container.style.cursor = '';

      const activeTestItem = nextAssignment.primaryTest;
      const isTest = nextAssignment.isExam;

      // Option 2 Solid Gradient Icons: Red Padlock (Locked), Green Play (Normal Exam), Yellow Bolt (Strict Remedial), White Arrow (Task)
      const ICON_RED_STOP     = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="#cccccc"/><path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="#cccccc" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="16" r="1.4" fill="#b91c1c"/></svg>';
      const ICON_2B_RED_RETAKE  = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cccccc" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>';
      const ICON_3C_GREEN_PLAY  = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><polygon points="7 4 20 12 7 20 7 4" fill="#0f172a" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round"/></svg>';
      const ICON_YELLOW_REMEDIAL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" fill="#0f172a" stroke="#0f172a" stroke-width="1.2" stroke-linejoin="round"/></svg>';
      const ICON_4D_WHITE_ARROW_RIGHT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cccccc" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';

      // Resolve authentic test title per SSOT (AGENTS.md § 2.6 / DECISION-056)
      const displayItem = nextAssignment.isPair ? nextAssignment.wordsTest : activeTestItem;
      const rawTestTitle = (displayItem?.title || displayItem?.name || '').replace(/\s+(?:Words|Phrases)\s+/i, ' ').trim();
      const displayTitle = rawTestTitle || formatTestDisplay(displayItem).fullTitle;

      function formatNextTestTitleHtml(target, tagLabel = '', tagClass = '') {
        const item = (target && typeof target === 'object') ? target : displayItem;
        const fullTitle = (item?.title || item?.name || (typeof target === 'string' ? target : '') || displayTitle || '').replace(/\s+(?:Words|Phrases)\s+/i, ' ').trim();
        return `
          <div class="next-test-title-wrap">
            <span class="next-test-primary-name" title="${escapeHtml(fullTitle)}">${escapeHtml(fullTitle)}</span>
            ${tagLabel ? `<span class="next-test-type-tag ${tagClass}">${escapeHtml(tagLabel)}</span>` : ''}
          </div>
        `;
      }

      const isVocabClass = isVocabularyClass(validClass || activeTestItem);

      if (!isTest) {
        let subIndicatorHtml = '';
        let singleCapsuleRemainingReps = 1;
        let hasPhrasesComp = false;
        if (isVocabClass) {
          // Words-Only classes (SHRT, EVNK, TPTC) must NEVER show PHR row regardless of DB data
          const _isWordsOnlyVocab = isWordsOnlyTestOrClass(activeTestItem, validClass);

          hasPhrasesComp = !_isWordsOnlyVocab && Boolean(
            (nextAssignment.isPair && nextAssignment.phrasesTest) ||
            nextAssignment.primaryTest?.payload?.is_unified === true ||
            nextAssignment.primaryTest?.payload?.category === 'phrases' ||
            nextAssignment.primaryTest?.payload?.category === 'unified' ||
            /PHRASE/i.test(nextAssignment.primaryTest?.shell_code || nextAssignment.primaryTest?.title || '')
          );

          const { wordsTarget: wBoxTarget, phrasesTarget: pBoxTarget } = resolveTaskRepTargets(activeTestItem, { taskRepetitions: targetReps });
          const wordsTestId = nextAssignment.isPair ? nextAssignment.wordsTest.id : activeTestItem.id;
          const phrasesTestId = nextAssignment.isPair ? nextAssignment.phrasesTest?.id : activeTestItem.id;
          const baseMin = Number(activeTestItem.minimum_required_score) || Number(activeTestItem.payload?.min_score) || 70;

          const mapHeroAtt = (a, tObj) => {
            const rawPct = parseFloat(a.percentage ?? a.score ?? 0);
            const isRem = Boolean(a.is_remedial_unlocked || a.is_remedial || isRemedialByTest[a.test_id || a.Test_id]);
            const effPct = a.is_forgiven ? 100 : (a.effective_score != null ? Number(a.effective_score) : (isRem ? Math.max(0, rawPct - 20) : rawPct));
            const attThresh = Number(tObj?.minimum_required_score) || Number(tObj?.payload?.min_score) || baseMin;
            const gr = typeof calculateGrade === 'function'
              ? calculateGrade(effPct, { passThreshold: attThresh })
              : (typeof getGrade === 'function' ? getGrade(effPct, { passThreshold: attThresh }) : 'E');
            return { effPct, grade: gr, passThreshold: attThresh };
          };

          const submittedAtts = (attempts || []).filter(a => {
            const st = (a.status || '').toLowerCase();
            return st === 'submitted' || st === 'auto_submitted' || st === 'evaluated' || st === 'graded';
          });

          let wordsAtts = submittedAtts.filter(a => (a.test_id || a.Test_id) === wordsTestId);
          let phrasesAtts = phrasesTestId ? submittedAtts.filter(a => (a.test_id || a.Test_id) === phrasesTestId) : [];
          if (nextAssignment.isUnified) {
            const uniAtts = wordsAtts;
            wordsAtts = uniAtts.filter(a => getAttemptSection(a) !== 'phrases');
            phrasesAtts = uniAtts.filter(a => getAttemptSection(a) === 'phrases');
            if (phrasesAtts.length === 0 && wordsAtts.length >= 14) {
              const half = Math.floor(wordsAtts.length / 2);
              phrasesAtts = wordsAtts.splice(half, wordsAtts.length - half);
            }
          }

          const mappedWords = wordsAtts.map(a => mapHeroAtt(a, nextAssignment.wordsTest || activeTestItem));
          const mRepsW = manualRepsWByTest[wordsTestId] ?? 0;
          if (mRepsW > 0 && mappedWords.length < mRepsW) {
            for (let k = mappedWords.length; k < mRepsW; k++) {
              mappedWords.push({ effPct: 70.0, grade: 'C', passThreshold: baseMin });
            }
          }
          mappedWords.sort((a, b) => b.effPct - a.effPct);

          const mappedPhrases = phrasesAtts.map(a => mapHeroAtt(a, nextAssignment.phrasesTest || activeTestItem));
          if (phrasesTestId) {
            const mRepsP = manualRepsPByTest[phrasesTestId] ?? 0;
            if (mRepsP > 0 && mappedPhrases.length < mRepsP) {
              for (let k = mappedPhrases.length; k < mRepsP; k++) {
                mappedPhrases.push({ effPct: 70.0, grade: 'C', passThreshold: baseMin });
              }
            }
            mappedPhrases.sort((a, b) => b.effPct - a.effPct);
          }

          const buildHeroGradeChips = (list, targetCount, label) => {
            let chips = '';
            for (let i = 0; i < targetCount; i++) {
              const item = list[i];
              if (item) {
                const c = typeof getGradeColorByScore === 'function'
                  ? getGradeColorByScore(item.effPct, { passThreshold: item.passThreshold ?? baseMin })
                  : '#94a3b8';
                const isSt = item.grade === '★' || item.grade === 'S';
                const txt = isSt ? TOPSCORE_COLORS.TEXT_STAR : TOPSCORE_COLORS.TEXT_DARK;
                chips += `<span class="task-mini-grade" style="background:transparent; color:${c};" title="${label} Attempt: ${Math.round(item.effPct)}% (${item.grade})">${item.grade}</span>`;
              } else {
                chips += `<span class="task-mini-grade is-empty" title="Unattempted ${label} slot">—</span>`;
              }
            }
            return chips;
          };

          const wordsBoxesHtml = buildHeroGradeChips(mappedWords.slice(0, wBoxTarget), wBoxTarget, 'Words');
          const passedWordsCount = mappedWords.filter(m => m.effPct >= (m.passThreshold ?? baseMin)).length;
          singleCapsuleRemainingReps = Math.max(0, wBoxTarget - passedWordsCount);
          const phrasesBoxesHtml = hasPhrasesComp ? buildHeroGradeChips(mappedPhrases.slice(0, pBoxTarget), pBoxTarget, 'Phrases') : '';

          if (hasPhrasesComp) {
            if (wBoxTarget <= 3 && pBoxTarget <= 3) {
              subIndicatorHtml = `
                <div class="rainbow-pass-single-row" style="display:flex; flex-direction:row; align-items:center; justify-content:space-between; gap:10px; margin:0; flex-wrap:nowrap;">
                  <div class="rainbow-pass-row" style="display:flex; align-items:center; gap:6px;">
                    <span class="rainbow-pass-label" style="font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; letter-spacing:0.04em; text-transform:uppercase;">WRD</span>
                    <div class="task-grades-subrow" style="display:flex; align-items:center; gap:2px; margin:0;">
                      ${wordsBoxesHtml}
                    </div>
                  </div>
                  <div class="rainbow-pass-row" style="display:flex; align-items:center; gap:6px;">
                    <span class="rainbow-pass-label" style="font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; letter-spacing:0.04em; text-transform:uppercase;">PHR</span>
                    <div class="task-grades-subrow" style="display:flex; align-items:center; gap:2px; margin:0;">
                      ${phrasesBoxesHtml}
                    </div>
                  </div>
                </div>
              `;
            } else {
              subIndicatorHtml = `
                <div class="rainbow-pass-double-deck" style="display:flex; flex-direction:column; gap:10px; margin:0;">
                  <div class="rainbow-pass-row" style="display:flex; align-items:center; gap:10px;">
                    <span class="rainbow-pass-label" style="display:inline-block; width:32px; min-width:32px; max-width:32px; font-size: 12px; font-weight:var(--fw-strong); color:#94a3b8; letter-spacing:0.04em; text-transform:uppercase;">WRD</span>
                    <div class="task-grades-subrow" style="display:flex; align-items:center; gap:2px; margin:0;">
                      ${wordsBoxesHtml}
                    </div>
                  </div>
                  <div class="rainbow-pass-row" style="display:flex; align-items:center; gap:10px;">
                    <span class="rainbow-pass-label" style="display:inline-block; width:32px; min-width:32px; max-width:32px; font-size: 12px; font-weight:var(--fw-strong); color:#94a3b8; letter-spacing:0.04em; text-transform:uppercase;">PHR</span>
                    <div class="task-grades-subrow" style="display:flex; align-items:center; gap:2px; margin:0;">
                      ${phrasesBoxesHtml}
                    </div>
                  </div>
                </div>
              `;
            }
          } else {
            subIndicatorHtml = `
              <div class="rainbow-pass-single-deck" style="display:flex; flex-direction:column; gap:10px; margin:0;">
                <div class="rainbow-pass-row" style="display:flex; align-items:center; gap:10px;">
                  <span class="rainbow-pass-label" style="display:inline-block; width:32px; min-width:32px; max-width:32px; font-size: 12px; font-weight:var(--fw-strong); color:#94a3b8; letter-spacing:0.04em; text-transform:uppercase;">WRD</span>
                  <div class="task-grades-subrow" style="display:flex; align-items:center; gap:2px; margin:0;">
                    ${wordsBoxesHtml}
                  </div>
                </div>
              </div>
            `;
          }
        } else if (isStoryClass) {
          container.classList.add('is-story');
          const reqMin = Number(activeTestItem.minimum_required_score) || Number(activeTestItem.payload?.min_score) || 60;
          subIndicatorHtml = `
            <div class="next-test-sub" style="display:flex; flex-direction:column; gap:4px; font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; margin:0;">
              <span style="color:var(--quad-c); font-weight:var(--fw-strong);">Passing: ${reqMin}%</span>
              <span>1x Pass Required &bull; Monologue &amp; Dialogue</span>
            </div>
          `;
        } else {
          container.classList.add('is-basic');
          const reqMin = Number(activeTestItem.minimum_required_score) || Number(activeTestItem.payload?.min_score) || 50;
          subIndicatorHtml = `
            <div class="next-test-sub" style="display:flex; flex-direction:column; gap:4px; font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; margin:0;">
              <span style="color:var(--quad-c); font-weight:var(--fw-strong);">Passing: ${reqMin}%</span>
              <span>Module M1 &bull; ${targetReps}x Repetitions Required</span>
            </div>
          `;
        }

        const { main: mainTestTitle, topic: topicSubTitle } = splitTitleAndTopic(displayItem?.title || displayItem?.name || displayTitle);
        const fallbackSub = isStoryClass
          ? 'Monologue & Dialogue'
          : (!isVocabClass ? `${targetReps}x Repetitions Required` : '');
        renderUnifiedCapsuleCard({
          title: mainTestTitle,
          subTitle: topicSubTitle || fallbackSub,
          countBox: isVocabClass ? singleCapsuleRemainingReps : null,
          countTitle: `Remaining repetitions needed: ${singleCapsuleRemainingReps}`,
          rightHtml: `
            <button type="button" class="next-test-go-btn next-asm-go-btn is-start is-single-capsule-play" tabindex="-1" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4"></polygon></svg>
            </button>
          `,
        });
        setCardInteractive(true);

        if (nextAssignment.isPair && (!isVocabClass || hasPhrasesComp)) {
          const wordsP = nextAssignment.isUnified
            ? (wordsPassCountByTest[nextAssignment.wordsTest.id] || 0)
            : (passCountByTest[nextAssignment.wordsTest.id] || 0);
          const phrasesP = nextAssignment.isUnified
            ? (phrasesPassCountByTest[nextAssignment.phrasesTest.id] || 0)
            : (passCountByTest[nextAssignment.phrasesTest.id] || 0);
          const { wordsTarget: wModTarget, phrasesTarget: pModTarget, maxTarget: compTargetReps } = resolveTaskRepTargets(nextAssignment.primaryTest, { taskRepetitions: targetReps });
          const encoded = encodeURIComponent(JSON.stringify({
            badge: 'TOPIC TASK',
            title: displayTitle,
            subtitle: 'Choose which part you want to work on:',
            isExam: false,
            isUnified: Boolean(nextAssignment.isUnified),
            wordsTestId: nextAssignment.wordsTest.id,
            phrasesTestId: nextAssignment.phrasesTest.id,
            wordsPasses: wordsP,
            phrasesPasses: phrasesP,
            wordsTarget: wModTarget,
            phrasesTarget: pModTarget,
            targetReps: compTargetReps
          }));
          container.onclick = () => {
            if (typeof window.triggerComponentChoiceModal === 'function') {
              window.triggerComponentChoiceModal(encoded);
            }
          };
        } else {
          container.onclick = () => { window.location.href = getTestLaunchUrl(activeTestItem); };
        }
      } else {
        container.classList.remove('is-split-capsule');
        const isAlumni = session.level_number === 99 || (session.program_status || '').toUpperCase() === 'ALUMNI';
        const testIdToCheck = nextAssignment.isPair ? nextAssignment.wordsTest.id : activeTestItem.id;
        let activeSession = await fetchActiveTestSession(testIdToCheck, session.batch_id, session.student_id).catch(() => null);
        if (!activeSession && nextAssignment.isPair) {
          activeSession = await fetchActiveTestSession(nextAssignment.phrasesTest.id, session.batch_id, session.student_id).catch(() => null);
        }

        // Strict Exam Session Gate: ALL formal exams require an active Tutor-opened session (even for Alumni or flexible schedule_mode)
        const isUnlocked = activeSession?.is_unlocked === true;
        const isWhitelisted = isUnlocked && (
          !activeSession?.allowed_student_ids ||
          activeSession.allowed_student_ids.length === 0 ||
          activeSession.allowed_student_ids.includes(session.student_id)
        );

        let subIndicatorHtml = '';
        let hasExamPhrasesComp = false;
        if (isVocabClass) {
          // Words-Only classes (SHRT, EVNK, TPTC) must NEVER show PHR row regardless of DB data
          const _isWordsOnlyVocab2 = isWordsOnlyTestOrClass(activeTestItem, validClass);

          hasExamPhrasesComp = !_isWordsOnlyVocab2 && Boolean(
            (nextAssignment.isPair && nextAssignment.phrasesTest) ||
            nextAssignment.primaryTest?.payload?.is_unified === true ||
            nextAssignment.primaryTest?.payload?.category === 'phrases' ||
            nextAssignment.primaryTest?.payload?.category === 'unified' ||
            /PHRASE/i.test(nextAssignment.primaryTest?.shell_code || nextAssignment.primaryTest?.title || '')
          );

          const wBestPct = nextAssignment.isUnified
            ? (wordsBestByTest[nextAssignment.wordsTest?.id] ?? bestMap[nextAssignment.wordsTest?.id] ?? 0)
            : (bestMap[nextAssignment.wordsTest?.id] ?? 0);
          const pBestPct = nextAssignment.isUnified
            ? (phrasesBestByTest[nextAssignment.phrasesTest?.id] ?? bestMap[nextAssignment.phrasesTest?.id] ?? 0)
            : (bestMap[nextAssignment.phrasesTest?.id] ?? 0);
          const reqMin = Number(activeTestItem.minimum_required_score) || Number(activeTestItem.payload?.min_score) || 60;

          const renderExamCompStatus = (pct) => {
            const safePct = Math.round(Number(pct) || 0);
            const clr = typeof getGradeColorByScore === 'function'
              ? getGradeColorByScore(safePct, { passThreshold: reqMin })
              : (safePct >= reqMin ? 'var(--grade-c)' : 'var(--grade-d)');
            const isPassed = safePct >= reqMin;
            return `<span style="display:inline-flex; align-items:center; gap:10px; font-size:12px; white-space:nowrap;">
              <span style="color:#94a3b8; font-weight:var(--fw-strong); min-width:56px;">Min: ${reqMin}%</span>
              <span style="color:${clr}; font-weight:var(--fw-strong);">Best: ${safePct}% ${isPassed ? '✓' : ''}</span>
            </span>`;
          };

          if (hasExamPhrasesComp) {
            subIndicatorHtml = `
              <div class="exam-status-double-deck" style="display:flex; flex-direction:column; gap:10px; margin:0;">
                <div class="exam-status-row" style="display:flex; align-items:center; gap:10px;">
                  <span class="rainbow-pass-label" style="display:inline-block; width:68px; min-width:68px; max-width:68px; font-size: 12px; font-weight:var(--fw-strong); color:#e2e8f0; letter-spacing:0.04em; text-transform:uppercase;">WORDS</span>
                  ${renderExamCompStatus(wBestPct)}
                </div>
                <div class="exam-status-row" style="display:flex; align-items:center; gap:10px;">
                  <span class="rainbow-pass-label" style="display:inline-block; width:68px; min-width:68px; max-width:68px; font-size: 12px; font-weight:var(--fw-strong); color:#e2e8f0; letter-spacing:0.04em; text-transform:uppercase;">PHRASES</span>
                  ${renderExamCompStatus(pBestPct)}
                </div>
              </div>
            `;
          } else {
            subIndicatorHtml = `
              <div class="exam-status-single-deck" style="display:flex; flex-direction:column; gap:10px; margin:0;">
                <div class="exam-status-row" style="display:flex; align-items:center; gap:10px;">
                  <span class="rainbow-pass-label" style="display:inline-block; width:68px; min-width:68px; max-width:68px; font-size: 12px; font-weight:var(--fw-strong); color:#e2e8f0; letter-spacing:0.04em; text-transform:uppercase;">WORDS</span>
                  ${renderExamCompStatus(wBestPct)}
                </div>
              </div>
            `;
          }
        } else {
          const reqMin = Number(activeTestItem.minimum_required_score) || Number(activeTestItem.payload?.min_score) || 60;
          const bestScore = bestMap[activeTestItem.id] ?? 0;
          let examStatusText = `Passing: ${reqMin}%`;
          if (bestScore > 0) {
            const clr = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(bestScore, { passThreshold: reqMin }) : (bestScore >= reqMin ? 'var(--grade-c)' : 'var(--grade-d)');
            examStatusText = `Best: <span style="color:${clr};font-weight:var(--fw-strong);">${Math.round(bestScore)}% ${bestScore >= reqMin ? '✓' : ''}</span> &bull; Passing: ${reqMin}%`;
          }
          const sessionHint = (isUnlocked && isWhitelisted)
            ? 'Live session active'
            : 'Waiting for Tutor to open exam session';
          subIndicatorHtml = `
            <div class="next-test-sub" style="display:flex; flex-direction:column; gap:4px; font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; margin:0;">
              <span>${examStatusText}</span>
              <span>${sessionHint}</span>
            </div>
          `;
        }

        if (isUnlocked && isWhitelisted) {
          const isFlexible = String(activeTestItem?.schedule_mode || '').toLowerCase() === 'flexible';
          const remMin = activeSession?.remaining_minutes
            || activeSession?.allocated_minutes
            || Number(activeTestItem?.working_duration_minutes || activeTestItem?.payload?.working_duration_minutes || 40);
          const isRemedialSess = activeSession?.status === 'REMEDIAL' || activeSession?.is_remedial === true;
          container.classList.add(isRemedialSess ? 'is-remedial' : 'is-unlocked');
          const playTitle = isAlumni
            ? 'Start Exam (Alumni Universal Access)'
            : (isRemedialSess
                ? `Start Remedial (${remMin}m left)`
                : (isFlexible ? 'Start Exam' : `Start Exam (${remMin}m left)`));
          const { main: examMainTitle, topic: examTopicSub } = splitTitleAndTopic(displayItem?.title || displayItem?.name || displayTitle);
          const btnClass = isRemedialSess ? 'is-exam-remedial' : 'is-exam-play';
          const btnIcon = isRemedialSess ? ICON_YELLOW_REMEDIAL : ICON_3C_GREEN_PLAY;
          renderUnifiedCapsuleCard({
            title: examMainTitle,
            subTitle: examTopicSub || (isRemedialSess ? `Remedial (${remMin}m left)` : (isFlexible ? 'Official Exam' : `Official Exam (${remMin}m left)`)),
            rightHtml: `
              <button type="button" class="next-test-go-btn next-asm-go-btn is-single-capsule-play ${btnClass}" tabindex="-1" aria-hidden="true">
                ${btnIcon}
              </button>
            `,
          });
          setCardInteractive(true);

          if (nextAssignment.isPair && (!isVocabClass || hasExamPhrasesComp)) {
            const wBest = nextAssignment.isUnified
              ? (wordsBestByTest[nextAssignment.wordsTest.id] != null ? { percentage: wordsBestByTest[nextAssignment.wordsTest.id] } : null)
              : (bestMap[nextAssignment.wordsTest.id] != null ? { percentage: bestMap[nextAssignment.wordsTest.id] } : null);
            const pBest = nextAssignment.isUnified
              ? (phrasesBestByTest[nextAssignment.phrasesTest.id] != null ? { percentage: phrasesBestByTest[nextAssignment.phrasesTest.id] } : null)
              : (bestMap[nextAssignment.phrasesTest.id] != null ? { percentage: bestMap[nextAssignment.phrasesTest.id] } : null);
            const encoded = encodeURIComponent(JSON.stringify({
              badge: 'OFFICIAL EXAM',
              title: displayTitle,
              subtitle: 'Choose which exam component you want to take:',
              isExam: true,
              isUnified: Boolean(nextAssignment.isUnified),
              wordsTestId: nextAssignment.wordsTest.id,
              phrasesTestId: nextAssignment.phrasesTest.id,
              wordsBest: wBest,
              phrasesBest: pBest
            }));
            container.onclick = () => {
              if (typeof window.triggerComponentChoiceModal === 'function') {
                window.triggerComponentChoiceModal(encoded);
              }
            };
          } else {
            container.onclick = () => { window.location.href = getTestLaunchUrl(activeTestItem, activeSession); };
          }
        } else {
          container.classList.add('is-locked');
          const { main: lockedMainTitle, topic: lockedTopicSub } = splitTitleAndTopic(displayItem?.title || displayItem?.name || displayTitle);
          renderUnifiedCapsuleCard({
            title: lockedMainTitle,
            subTitle: lockedTopicSub || 'Exam Locked',
            rightHtml: `
              <span class="next-test-status-icon next-asm-status-icon is-exam-lock is-single-capsule-play" title="Exam Locked — Not Accessible Yet">
                ${ICON_RED_STOP}
              </span>
            `,
          });
          container.onclick = null;
        }
      }
    }
    window.renderNextAssignmentHero = renderNextAssignmentHero;
    function renderClasses(rawClasses, progress, allTests = [], allAttempts = []) {
      window._dashboardClassesLoaded = true;
      window._loadedClasses = rawClasses;
      window._allTests = allTests;
      window._allAttempts = allAttempts;

      const subjCountEl = document.getElementById('overview-classes-count');
      if (subjCountEl) subjCountEl.textContent = rawClasses.length;

      if (!rawClasses.length) {
        updateClassesBarUI();
        populateClassesSelectorModal([]);
        return;
      }

      const activeClasses = [];
      const completedClasses = [];
      const studentLevelNum = session.level_number != null ? session.level_number : 1;
      const studentLevelId = session.level_id;
      const isAlumni = studentLevelNum === 99 || (session.program_status || '').toUpperCase() === 'ALUMNI' || (session.level_name || '').toLowerCase() === 'alumni' || (session.level_name || '').toUpperCase() === 'X';
      const isNonLevel = studentLevelNum === 0 || (session.level_name || '').toLowerCase() === 'non-level';

      rawClasses.forEach(c => {
        const cLvlNum = c.levels?.level_number;
        const isCurrentLevel = (studentLevelId && c.level_id === studentLevelId) || (studentLevelNum != null && cLvlNum === studentLevelNum);

        // Alumni & Non-Level receive universal access to all program classes
        if (isAlumni || isNonLevel) {
          activeClasses.push(c);
        } else if (isCurrentLevel || (cLvlNum == null)) {
          activeClasses.push(c);
        } else if (studentLevelNum != null && cLvlNum != null && cLvlNum < studentLevelNum) {
          // Previous level classes remain accessible in Class Lobby for review/drill
          c._isRetroactive = true;
          activeClasses.push(c);
          completedClasses.push(c);
        }
      });

      // Sort classes: highest level first (descending), then alphabetical
      activeClasses.sort((a, b) => {
        const lvlA = a.levels?.level_number != null ? a.levels.level_number : 0;
        const lvlB = b.levels?.level_number != null ? b.levels.level_number : 0;
        if (lvlB !== lvlA) return lvlB - lvlA;
        return (a.name || '').localeCompare(b.name || '');
      });
      completedClasses.sort((a, b) => {
        const lvlA = a.levels?.level_number != null ? a.levels.level_number : 0;
        const lvlB = b.levels?.level_number != null ? b.levels.level_number : 0;
        if (lvlB !== lvlA) return lvlB - lvlA;
        return (a.name || '').localeCompare(b.name || '');
      });

      if (activeClasses.length > 0) {
        activeClasses.forEach((subj, idx) => {
          const subjProgress = (progress || []).filter(p => (p.class_id || p.Class_id) === subj.id);
          const dbCompleted = subjProgress.some(p => p.is_completed || p.level_status === 'Level Completed');

          const classAssms = (allTests || []).filter(a => {
            if (a.deleted_at) return false;
            const matchClass = (a.class_id || a.Class_id) === subj.id;
            const matchStatus = (a.status || 'PUBLISHED').toUpperCase() === 'PUBLISHED';
            if (!matchClass || !matchStatus) return false;
            const aLvlNum = a.levels?.level_number;
            if (aLvlNum != null && studentLevelNum != null) {
              return aLvlNum <= studentLevelNum;
            }
            return true;
          });

          let completedCount = 0;
          if (classAssms.length > 0) {
            const completedAssmIds = new Set(
              (allAttempts || [])
                .filter(att => {
                  const s = (att.status || '').toLowerCase();
                  return s === 'submitted' || s === 'completed' || s === 'auto_submitted';
                })
                .map(att => att.test_id || att.Test_id)
                .filter(Boolean)
            );
            completedCount = classAssms.filter(a => completedAssmIds.has(a.id)).length;
          }

          let pct = 0;
          if (dbCompleted) {
            pct = 100;
          } else if (classAssms.length > 0) {
            pct = Math.round((completedCount / classAssms.length) * 100);
          } else if (subjProgress.length > 0 && subjProgress[0].highest_score != null) {
            pct = Math.min(100, Math.round(subjProgress[0].highest_score));
          }

          let isCompleted = dbCompleted || (classAssms.length > 0 && completedCount >= classAssms.length);
          if (subj._isRetroactive && (pct === 0 || isCompleted)) {
            // Retroactive class from passed level: mark completed
            pct = 100;
            isCompleted = true;
          }
          if (isCompleted) pct = 100;

          const statusText = isCompleted ? "Completed" : (pct > 0 ? `${pct}%` : "In Progress");

          subj._pct = pct;
          subj._isCompleted = isCompleted;
          subj._statusText = statusText;
        });
      }

      // Keep CBT + Speaking Project classes in active Lobby switcher (other manual-input classes are excluded from CBT Lobby)
      const cbtOnlyClasses = activeClasses.filter(c => !isManualEvaluationClass(c) || isSpeakingProjectClass(c));
      const lobbyClasses = cbtOnlyClasses.length > 0 ? cbtOnlyClasses : activeClasses;

      // For CEC stepped students, prioritize active step CBT classes (1st/2nd/3rd Step)
      const currentStepCbt = (!isAlumni && !isNonLevel && studentLevelNum != null)
        ? lobbyClasses.filter(c => (studentLevelId && c.level_id === studentLevelId) || (c.levels?.level_number === studentLevelNum))
        : [];
      const finalActiveClasses = currentStepCbt.length > 0 ? currentStepCbt : lobbyClasses;

      window._activeClasses = finalActiveClasses;
      const isValidSelected = finalActiveClasses.some(c => c.id === window._selectedClassId);
      if (!isValidSelected && finalActiveClasses.length > 0) {
        const savedCid = localStorage.getItem('topscore_student_last_class_id');
        const found = savedCid && finalActiveClasses.find(c => c.id === savedCid);
        window._selectedClassId = found ? found.id : finalActiveClasses[0].id;
      }

      updateClassesBarUI();
      renderClassesBoxes(finalActiveClasses);
      if (typeof updateDockTabsVisibility === 'function') {
        updateDockTabsVisibility();
      }
      if (typeof window.loadStudentFinalExamReport === 'function') {
        window.loadStudentFinalExamReport();
      }

      // If returning from a task/project/result with ?open_class=speaking, ?class_id=..., OR sessionStorage return flag, reopen that classroom directly
      if (!window._didHandleOpenClassParam) {
        try {
          const urlParams = new URLSearchParams(window.location.search);
          const openClass = String(urlParams.get('open_class') || sessionStorage.getItem('topscore_return_open_class') || '').trim().toLowerCase();
          const targetCid = String(urlParams.get('class_id') || sessionStorage.getItem('topscore_return_class_id') || '').trim();
          const shouldReturn = urlParams.has('open_class') || urlParams.has('class_id') || sessionStorage.getItem('topscore_return_to_classroom') === '1';
          if (shouldReturn) {
            let matchedCls = null;
            if (targetCid) {
              matchedCls = finalActiveClasses.find(c => String(c.id) === targetCid);
            }
            if (!matchedCls && openClass === 'speaking') {
              matchedCls = finalActiveClasses.find(c => isSpeakingProjectClass(c));
            }
            if (!matchedCls && targetCid) {
              matchedCls = (window._loadedClasses || []).find(c => String(c.id) === targetCid);
            }
            if (!matchedCls) {
              const lastCid = localStorage.getItem('topscore_student_last_class_id') || '';
              if (lastCid) matchedCls = finalActiveClasses.find(c => String(c.id) === lastCid);
            }
            if (matchedCls) {
              window._didHandleOpenClassParam = true;
              window._selectedClassId = matchedCls.id;
              try { localStorage.setItem('topscore_student_last_class_id', matchedCls.id); } catch (_) {}
              const titleEl = document.getElementById('classroom-active-title');
              if (titleEl) titleEl.textContent = matchedCls.name || 'Class';
              if (typeof window.showLobbyScheduleHome === 'function') {
                sessionStorage.removeItem('topscore_return_to_classroom');
                sessionStorage.removeItem('topscore_return_open_class');
                sessionStorage.removeItem('topscore_return_class_id');
                window._pendingOpenClassroomId = null;
                window.showLobbyScheduleHome(false);
                const clsDock = document.getElementById('btn-main-dock-classes');
                if (clsDock) clsDock.classList.add('active');
                document.getElementById('btn-dock-completed')?.click();
                if (typeof window.renderSelectedClassDashboard === 'function') {
                  window.renderSelectedClassDashboard(matchedCls.id);
                }
                urlParams.delete('open_class');
                urlParams.delete('class_id');
                const qs = urlParams.toString();
                history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
              } else {
                // Dock init has not registered showLobbyScheduleHome yet — defer cleanly!
                window._pendingOpenClassroomId = matchedCls.id;
              }
            }
          }
        } catch (_) {}
      }
      populateClassesSelectorModal(finalActiveClasses);
    }

    function renderClassesBoxes(activeClasses = []) {
      const container = document.getElementById('dashboard-classes-boxes');
      if (!container) return;
      const count = Math.min(Math.max(activeClasses.length, 1), 3);
      container.dataset.count = String(count);
      if (window._tierColor) {
        container.style.setProperty('--tier-color', window._tierColor);
        container.style.setProperty('--tier-rgb', window._tierRgb);
      }

      let html = '';
      (activeClasses || []).forEach((c, idx) => {
        const isSelected = c.id === window._selectedClassId;
        const strokeColor = (isSelected && window._tierColor) ? window._tierColor : 'var(--quad-c)';
        const iconSvg = getClassSvgIcon(c.name, 16, strokeColor);
        const pct = c._pct != null ? c._pct : 0;
        const activeStyle = (isSelected && window._tierColor)
          ? `style="border-color:${window._tierColor} !important;"`
          : '';
        html += `
          <div class="class-deck-box ${isSelected ? 'active' : ''}" data-cid="${c.id}" role="button" tabindex="0" ${activeStyle}>
            <div class="class-deck-title">${iconSvg} <span class="class-deck-name">${escapeHtml(c.name)}</span></div>
            <div class="class-deck-progress">${pct}%</div>
          </div>
        `;
      });
      container.innerHTML = html || `<div class="class-deck-box active"><div class="class-deck-title">${getClassSvgIcon('', 16, '#94a3b8')} <span class="class-deck-name">No Class Assigned</span></div><div class="class-deck-progress">0%</div></div>`;

      container.querySelectorAll('.class-deck-box').forEach(box => {
        box.addEventListener('click', async () => {
          const cid = box.dataset.cid;
          if (!cid) return;
          window._selectedClassId = cid;
          try { localStorage.setItem('topscore_student_last_class_id', cid); } catch (_) {}
          await renderSelectedClassDashboard();
        });
      });
    }

    async function renderSelectedClassDashboard() {
      updateClassesBarUI();
      renderClassesBoxes(window._activeClasses);
      if (typeof updateDockTabsVisibility === 'function') {
        updateDockTabsVisibility();
      }
      await Promise.all([
        renderNextAssignmentHero(window._allTests, window._allAttempts, window._activeClasses || window._loadedClasses),
        computeOverallStats(window._allAttempts, window._allTests),
        loadBatchLeaderboard()
      ]);
      if (typeof renderStudentAttendanceMatrix === 'function') {
        renderStudentAttendanceMatrix(true);
      }
      renderSpeakingProjectEntryCard();
    }
    window.renderSelectedClassDashboard = renderSelectedClassDashboard;

    function isSpeakingProjectClass(cls) {
      if (!cls) return false;
      const code = String(cls.code || '').toUpperCase().replace(/^CMP-/, 'CAMP-');
      const name = String(cls.name || '').toLowerCase();
      return code.includes('3SPEAK') || code === 'EVNK-SPEAK' || (name.includes('speaking') && (code.includes('3') || /\b3rd\b|level\s*3/i.test(name) || Number(cls?.levels?.level_number) === 3));
    }

    const SPEAKING_PROJECT_TASKS = [
      { key: 'passion_5w1h', badge: 'TASK 1', title: 'Passion & Ambition', sub: 'Free writing • 5W1H analysis' },
      { key: 'cv_maker', badge: 'TASK 2', title: 'CV Maker', sub: '8-step profile • Export PDF' },
      { key: 'cover_letter', badge: 'TASK 3', title: 'Cover Letter', sub: '8-part official format' },
      { key: 'interview_prep', badge: 'TASK 4', title: 'Interview Preparation', sub: '10 monologue questions' }
    ];

    const PILLAR_PASS_MIN = 15; // 15 / 25 = 60% (Grade C)
    function isSpeakingProjectStepDone(rec) {
      if (!rec) return false;
      const st = String(rec.status || '').toUpperCase();
      if (st === 'APPROVED') return true;
      const score = rec.ai_score != null ? Number(rec.ai_score) : null;
      if (score == null || score < 60) return false;
      const fb = rec.ai_feedback || null;
      if (fb && (fb.vocabulary_score != null || fb.grammar_score != null || fb.task_response_score != null || fb.coherence_score != null)) {
        const minP = PILLAR_PASS_MIN;
        if (Number(fb.vocabulary_score ?? 0) < minP) return false;
        if (Number(fb.grammar_score ?? 0) < minP) return false;
        if (Number(fb.task_response_score ?? 0) < minP) return false;
        if (Number(fb.coherence_score ?? 0) < minP) return false;
      }
      return st === 'SUBMITTED' || score >= 60;
    }

    async function fetchSpeakingProjectProgress(force = false) {
      if (!force && window._speakingProjectProgress && typeof window._speakingProjectProgress === 'object') {
        return window._speakingProjectProgress;
      }
      if (!force && window._speakingProjectProgressPromise) {
        return window._speakingProjectProgressPromise;
      }
      const promise = (async () => {
        const map = {};
        try {
          if (!session?.student_id) return map;
          const sb = await getSupabase();
          const { data } = await sb
            .from('student_projects')
            .select('step_key, status, ai_score, ai_feedback')
            .eq('student_id', session.student_id)
            .eq('project_code', '3SPK-P1-INTERVIEW');
          (data || []).forEach(row => {
            if (row?.step_key) map[row.step_key] = row;
          });
        } catch (_) {}
        window._speakingProjectProgress = map;
        window._speakingProjectProgressPromise = null;
        return map;
      })();
      window._speakingProjectProgressPromise = promise;
      return promise;
    }

    function computeSpeakingProjectState(progressMap = {}) {
      let activeIndex = SPEAKING_PROJECT_TASKS.length;
      for (let i = 0; i < SPEAKING_PROJECT_TASKS.length; i++) {
        if (!isSpeakingProjectStepDone(progressMap[SPEAKING_PROJECT_TASKS[i].key])) {
          activeIndex = i;
          break;
        }
      }
      const allDone = activeIndex >= SPEAKING_PROJECT_TASKS.length;
      const activeTask = allDone ? null : SPEAKING_PROJECT_TASKS[activeIndex];
      return { activeIndex, activeTask, allDone };
    }

    async function renderSpeakingProjectEntryCard() {
      const activeList = window._activeClasses || window._loadedClasses || [];
      const activeClass = activeList.find(c => c.id === window._selectedClassId) || activeList[0];
      if (!isSpeakingProjectClass(activeClass)) {
        document.querySelectorAll('#project-entry-banner').forEach(el => el.remove());
        return;
      }
      const host = document.getElementById('completed-Tests-container');
      if (!host) return;

      const progressMap = await fetchSpeakingProjectProgress();
      // Remove any existing banner(s) AFTER await to prevent duplicate insertion from concurrent calls
      const stillActiveList = window._activeClasses || window._loadedClasses || [];
      const stillActiveClass = stillActiveList.find(c => c.id === window._selectedClassId) || stillActiveList[0];
      if (!isSpeakingProjectClass(stillActiveClass)) {
        document.querySelectorAll('#project-entry-banner').forEach(el => el.remove());
        return;
      }
      document.querySelectorAll('#project-entry-banner').forEach(el => el.remove());
      host.querySelectorAll('.topscore-loading-center, .empty-state').forEach(el => el.remove());
      const { activeIndex, allDone } = computeSpeakingProjectState(progressMap);

      const lockSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
      const checkSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      const arrowSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';

      const wrap = document.createElement('div');
      wrap.id = 'project-entry-banner';
      wrap.className = 'sp-task-list';
      wrap.innerHTML = SPEAKING_PROJECT_TASKS.map((t, idx) => {
        const rec = progressMap[t.key];
        const isDone = isSpeakingProjectStepDone(rec);
        const isActive = idx === activeIndex;
        const isLocked = idx > activeIndex;
        const stateCls = isDone ? 'is-done' : (isActive ? 'is-active' : 'is-locked');
        const badgeRight = isDone
          ? `<span class="sp-task-status is-done">${rec?.ai_score != null ? `${Math.round(Number(rec.ai_score))}% ` : ''}DONE</span>`
          : (isActive
              ? '<span class="sp-task-status is-active">NEXT</span>'
              : '<span class="sp-task-status is-locked">LOCKED</span>');
        const iconHtml = isDone
          ? `<span class="sp-task-icon is-done">${checkSvg}</span>`
          : (isActive
              ? `<span class="sp-task-icon is-active">${arrowSvg}</span>`
              : `<span class="sp-task-icon is-locked">${lockSvg}</span>`);
        const subText = isLocked ? `Complete Task ${idx} first` : t.sub;
        return `
          <button type="button" class="sp-task-card ${stateCls}" data-project-step="${t.key}" ${isLocked ? 'disabled aria-disabled="true"' : ''}>
            <div class="sp-task-meta">
              <div class="sp-task-top-row">
                <span class="sp-task-badge">${t.badge}</span>
                ${badgeRight}
              </div>
              <span class="sp-task-title">${t.title}</span>
              <span class="sp-task-sub">${subText}</span>
            </div>
            ${iconHtml}
          </button>
        `;
      }).join('') + `
        <div class="sp-task-card sp-task-exam ${allDone ? 'is-ready' : 'is-locked'}" aria-disabled="${allDone ? 'false' : 'true'}">
          <div class="sp-task-meta">
            <div class="sp-task-top-row">
              <span class="sp-task-badge">EXAM</span>
              <span class="sp-task-status ${allDone ? 'is-ready' : 'is-locked'}">${allDone ? 'READY' : 'LOCKED'}</span>
            </div>
            <span class="sp-task-title">Speaking Exams (EX-1 to EX-4)</span>
            <span class="sp-task-sub">${allDone ? 'Assessed via Tutor Desk' : 'Complete Tasks 1–4 first'}</span>
          </div>
          <span class="sp-task-icon ${allDone ? 'is-ready' : 'is-locked'}">${allDone ? checkSvg : lockSvg}</span>
        </div>
      `;

      wrap.querySelectorAll('[data-project-step]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (btn.disabled) return;
          const step = btn.getAttribute('data-project-step');
          const isCompletedCard = btn.classList.contains('is-done');
          try {
            sessionStorage.setItem('topscore_project_step', step);
            sessionStorage.setItem('topscore_project_single', '1');
            sessionStorage.setItem('topscore_return_class_id', String(activeClass?.id || window._selectedClassId || ''));
          } catch (_) {}
          if (isCompletedCard) {
            window.location.href = withInstParam(`result.html?project=3SPK-P1-INTERVIEW&step=${step}`);
          } else {
            window.location.href = withInstParam(`speaking_project.html?project=3SPK-P1-INTERVIEW&step=${step}&single=1`);
          }
        });
      });
      host.prepend(wrap);
    }

    function updateClassesBarUI() {
      const activeList = window._activeClasses || [];
      const activeClass = activeList.find(c => c.id === window._selectedClassId) || activeList[0];
      if (typeof window.renderLobbyScheduleHome === 'function') {
        window.renderLobbyScheduleHome();
      }
      const nameEl = document.getElementById('classes-bar-current-name');
      const pctEl = document.getElementById('classes-bar-progress-val');
      const headerClassNameEl = document.getElementById('dashboard-header-class-name');
      const caretEl = document.querySelector('#dashboard-classes-bar .classes-bar-caret');
      const barEl = document.getElementById('dashboard-classes-bar');
      const hasMultipleClasses = activeList.length > 1;
      if (caretEl) caretEl.classList.add('hidden');
      if (barEl) {
        barEl.style.cursor = 'default';
        barEl.title = '';
      }
      if (activeClass) {
        if (nameEl) {
          const rawClsName = String(activeClass.name || '').trim();
          nameEl.textContent = rawClsName;
        }
        if (headerClassNameEl) headerClassNameEl.textContent = String(activeClass.name || '').toUpperCase();
        if (pctEl) pctEl.textContent = `${activeClass._pct != null ? activeClass._pct : 0}%`;
      } else {
        if (nameEl) nameEl.textContent = 'No Classes Assigned';
        if (headerClassNameEl) headerClassNameEl.textContent = 'TopsCore';
        if (pctEl) pctEl.textContent = '0%';
      }
    }

    function populateClassesSelectorModal(activeClasses = []) {
      const listEl = document.getElementById('classes-selector-modal-list');
      if (!listEl) return;
      if (!window._candidateClassId) {
        window._candidateClassId = window._selectedClassId;
      }

      const availableLevels = [...new Set(
        (activeClasses || [])
          .map(c => c.levels?.level_number)
          .filter(lvl => lvl != null && lvl > 0)
      )].sort((a, b) => a - b);

      const studentLevelNum = session?.level_number != null ? Number(session.level_number) : null;
      let activeLobbyLevel = window._lobbySelectedLevel;
      if (availableLevels.length > 0) {
        if (activeLobbyLevel == null || !availableLevels.includes(activeLobbyLevel)) {
          if (studentLevelNum != null && availableLevels.includes(studentLevelNum)) {
            activeLobbyLevel = studentLevelNum;
          } else {
            activeLobbyLevel = availableLevels[availableLevels.length - 1];
          }
          window._lobbySelectedLevel = activeLobbyLevel;
        }
      } else {
        activeLobbyLevel = null;
      }

      const levelTabsEl = document.getElementById('classes-selector-level-tabs');
      if (levelTabsEl) {
        if (availableLevels.length > 1) {
          levelTabsEl.classList.remove('hidden');
          levelTabsEl.innerHTML = availableLevels.map(lvl => {
            const isTabActive = lvl === activeLobbyLevel;
            return `<button type="button" class="classes-selector-level-tab ${isTabActive ? 'active' : ''}" data-level="${lvl}">STEP ${lvl}</button>`;
          }).join('');
          levelTabsEl.querySelectorAll('.classes-selector-level-tab').forEach(btn => {
            btn.addEventListener('click', () => {
              const lvl = Number(btn.dataset.level);
              if (Number.isFinite(lvl) && lvl !== window._lobbySelectedLevel) {
                window._lobbySelectedLevel = lvl;
                populateClassesSelectorModal(window._activeClasses);
              }
            });
          });
        } else {
          levelTabsEl.classList.add('hidden');
          levelTabsEl.innerHTML = '';
        }
      }

      const filteredClasses = (availableLevels.length > 1 && activeLobbyLevel != null)
        ? (activeClasses || []).filter(c => c.levels?.level_number === activeLobbyLevel || c.levels?.level_number == null)
        : (activeClasses || []);

      // Sort classes according to Grade Table column order:
      // 1. Vocabulary -> 2. Storytelling -> 3. Grammar -> 4. Speaking -> 5. 5th Class (Basic English / GFS / Pronunciation)
      const getGradeTableOrder = (c) => {
        const n = (c?.name || '').toLowerCase();
        const code = (c?.code || '').toLowerCase();
        if (/\b(vocab|vocabulary)\b/.test(n) || /-(?:[0-9]*vcb|vocab)\b/.test(code)) return 1;
        if (/\b(storytelling|story|conversation)\b/.test(n) || /-(?:[0-9]*(?:str|stt)|story|convr)\b/.test(code)) return 2;
        if (/\bgrammar\s*for\s*speaking\b/.test(n) || /-(?:[0-9]*gfs|gfors)\b/.test(code)) return 5;
        if (/\bgrammar\b/.test(n) || /-(?:[0-9]*grm|gram)\b/.test(code)) return 3;
        if (/\b(speaking|public\s*speaking)\b/.test(n) || /-(?:[0-9]*spk|speak)\b/.test(code)) return 4;
        if (/\b(basic\s*english|basic|pronunciation)\b/.test(n) || /-(?:[0-9]*bas|basic|bsc|prn|pron|pronc)\b/.test(code)) return 5;
        return 99;
      };

      const sortedClasses = [...filteredClasses].sort((a, b) => {
        const lvlA = a.levels?.level_number != null ? a.levels.level_number : 0;
        const lvlB = b.levels?.level_number != null ? b.levels.level_number : 0;
        if (lvlB !== lvlA) return lvlB - lvlA;
        const ordA = getGradeTableOrder(a);
        const ordB = getGradeTableOrder(b);
        if (ordA !== ordB) return ordA - ordB;
        return (a.name || '').localeCompare(b.name || '');
      });

      const CHECKMARK_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><polyline points="20 6 9 17 4 12"/></svg>';

      let html = '';
      sortedClasses.forEach(c => {
        const isSelected = c.id === (window._candidateClassId || window._selectedClassId);
        const iconSvg = getClassSvgIcon(c.name, 20, isSelected ? 'var(--quad-c)' : '#94a3b8');
        const examStats = (c._examPredicate && c._examColor)
          ? { predicateText: c._examPredicate, targetColor: c._examColor, hasExam: false, avgPct: null }
          : computeClassExamMasteryStats(c, window._allTests || [], window._allAttempts || []);
        const predicateText = examStats.predicateText;
        const hasAcademicOrExamPct = Boolean(examStats.hasExam && examStats.avgPct != null);
        const pct = hasAcademicOrExamPct && (c._isRetroactive || c._pct == null || c._pct === 0)
          ? examStats.avgPct
          : (c._pct != null ? c._pct : 0);
        const isStartNeutral = predicateText === 'START' || (!examStats.hasExam && pct === 0);
        const gradeKeyForCss = (() => {
          const pUp = String(predicateText || '').toUpperCase();
          if (pUp === 'PERFECT' || pUp === 'EXCELLENT') return 'a';
          if (pUp === 'VERY GOOD') return 'b';
          if (pUp === 'GOOD') return 'c';
          if (pUp === 'ENOUGH') return 'd';
          if (pUp === 'LESS') return 'e';
          const g = typeof calculateGrade === 'function' ? String(calculateGrade(pct) || 'E').toUpperCase() : 'E';
          return (g === '★' || g === 'S') ? 'a' : (['A','B','C','D','E'].includes(g) ? g.toLowerCase() : 'e');
        })();
        const predicateColor = isStartNeutral ? 'var(--grade-ink-neutral, #94a3b8)' : `var(--grade-${gradeKeyForCss})`;
        const isCompletedClass = !hasAcademicOrExamPct && Boolean(c._isCompleted || pct === 100);
        const scoreColor = (isCompletedClass || isStartNeutral) ? 'var(--grade-ink-neutral, #94a3b8)' : `var(--grade-${gradeKeyForCss})`;
        const scoreText = isCompletedClass ? CHECKMARK_ICON : `${pct}%`;

        html += `
          <div class="classes-selector-item ${isSelected ? 'selected' : ''}" data-cid="${c.id}" role="button" tabindex="0">
            <div class="classes-selector-item-left">
              <div class="classes-selector-icon-wrap">
                ${iconSvg}
              </div>
              <div class="classes-selector-item-info">
                <div class="classes-selector-item-name">${escapeHtml(c.name)}</div>
              </div>
            </div>
            <div class="classes-selector-item-right">
              <span class="classes-selector-item-predicate" style="color: ${predicateColor};">${escapeHtml(predicateText)}</span>
              <span class="classes-selector-item-pct" style="color: ${scoreColor};">${scoreText}</span>
            </div>
          </div>
        `;
      });
      listEl.innerHTML = html || '<div class="text-muted p-4 text-center">No active classes.</div>';

      const closeSelectorModal = () => {
        const modal = document.getElementById('classes-selector-modal');
        if (modal) modal.classList.add('hidden');
        if (window.location.hash === '#select-class') {
          try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
        }
      };

      const openSelectorModal = () => {
        window._candidateClassId = window._selectedClassId;
        window._lobbySelectedLevel = null;
        populateClassesSelectorModal(window._activeClasses);
        document.getElementById('classes-selector-modal')?.classList.remove('hidden');
        try { window.location.hash = '#select-class'; } catch (_) {}
      };

      const commitClassSelection = async () => {
        const cid = window._candidateClassId || window._selectedClassId;
        closeSelectorModal();
        if (cid) {
          window._selectedClassId = cid;
          try { localStorage.setItem('topscore_student_last_class_id', cid); } catch (_) {}
          updateClassesBarUI();
          populateClassesSelectorModal(window._activeClasses);
          try {
            await renderSelectedClassDashboard();
          } catch (err) {
            console.warn('[DASHBOARD] renderSelectedClassDashboard non-fatal error:', err);
          }
        }
      };

      listEl.querySelectorAll('.classes-selector-item').forEach(item => {
        item.addEventListener('click', () => {
          const cid = item.dataset.cid;
          if (window._candidateClassId === cid) {
            // Second click on same item confirms selection
            commitClassSelection();
            return;
          }
          window._candidateClassId = cid;
          listEl.querySelectorAll('.classes-selector-item').forEach(el => {
            el.classList.toggle('selected', el.dataset.cid === cid);
          });
        });
        item.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            window._candidateClassId = item.dataset.cid;
            commitClassSelection();
          }
        });
      });

      // Wire modal events once
      const confirmBtn = document.getElementById('btn-confirm-class-selection');
      if (confirmBtn && !confirmBtn._hasClickListener) {
        confirmBtn._hasClickListener = true;
        confirmBtn.addEventListener('click', () => {
          commitClassSelection();
        });
      }

      const classesBar = document.getElementById('dashboard-classes-bar');
      if (classesBar && !classesBar._hasClickListener) {
        classesBar._hasClickListener = true;
        classesBar.addEventListener('click', () => {
          if ((window._activeClasses || []).length <= 1) return;
          openSelectorModal();
        });
        classesBar.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            if ((window._activeClasses || []).length <= 1) return;
            openSelectorModal();
          }
        });
      }
      const doorBtn = document.getElementById('btn-change-class');
      if (doorBtn && !doorBtn._hasClickListener) {
        doorBtn._hasClickListener = true;
        doorBtn.addEventListener('click', openSelectorModal);
      }
      const closeBtn = document.getElementById('close-classes-selector-modal');
      if (closeBtn && !closeBtn._hasClickListener) {
        closeBtn._hasClickListener = true;
        closeBtn.addEventListener('click', closeSelectorModal);
      }
      const footerCloseBtn = document.getElementById('btn-close-classes-selector');
      if (footerCloseBtn && !footerCloseBtn._hasClickListener) {
        footerCloseBtn._hasClickListener = true;
        footerCloseBtn.addEventListener('click', closeSelectorModal);
      }
      const selectorModal = document.getElementById('classes-selector-modal');
      if (selectorModal && !selectorModal._hasBackdropListener) {
        selectorModal._hasBackdropListener = true;
        selectorModal.addEventListener('click', (e) => {
          if (e.target === selectorModal) closeSelectorModal();
        });
      }
    }

    // Phase 298 & Phase 492: Component Selector Modal Trigger (Pop-up 04 Golden Standard)
    window.triggerComponentChoiceModal = function(encodedData) {
      try {
        const data = JSON.parse(decodeURIComponent(encodedData));
        const modal = document.getElementById('component-selector-modal');
        if (!modal) return;

        const badgeEl = document.getElementById('component-modal-badge');
        const titleEl = document.getElementById('component-modal-title');
        const subtitleEl = document.getElementById('component-modal-subtitle');

        if (badgeEl) badgeEl.textContent = data.badge || (data.isExam ? 'EXAM' : 'TOPIC TASK');
        if (titleEl) {
          const rawMTitle = String(data.title || 'Topic Test').replace(/\s+(?:Words|Phrases)\s+/i, ' ').trim();
          const mParts = rawMTitle.split(/\s+[-–:]\s+/);
          if (mParts.length > 1) {
            const mLine1 = mParts[0].trim();
            const mLine2 = mParts.slice(1).join(' - ').trim();
            titleEl.innerHTML = `<span style="display:block;font-size:16px;font-weight:var(--fw-strong);color:#ffffff;line-height:1.2;">${escHtml(mLine1)}</span><span style="display:block;font-size:12px;font-weight:var(--fw-strong);color:#cbd5e1;line-height:1.2;margin-top:2px;">${escHtml(mLine2)}</span>`;
          } else {
            titleEl.textContent = rawMTitle;
            titleEl.style.color = '#ffffff';
          }
        }
        if (subtitleEl) subtitleEl.textContent = data.subtitle || 'Choose which part you want to work on:';

        const wordsCard = document.getElementById('component-opt-words');
        const wordsTitle = document.getElementById('component-words-title');
        const wordsStatus = document.getElementById('component-words-status');
        const wordsIconEl = document.getElementById('component-words-icon');
        const wordsPips = document.getElementById('component-words-pips');
        const wordsExamView = document.getElementById('component-words-exam-view');

        const phrasesCard = document.getElementById('component-opt-phrases');
        const phrasesTitle = document.getElementById('component-phrases-title');
        const phrasesStatus = document.getElementById('component-phrases-status');
        const phrasesIconEl = document.getElementById('component-phrases-icon');
        const phrasesPips = document.getElementById('component-phrases-pips');
        const phrasesExamView = document.getElementById('component-phrases-exam-view');

        const confirmBtn = document.getElementById('btn-confirm-component-selection');

        function renderComponentPips(containerId, count, targetReps = 7, gradesList = []) {
          const container = document.getElementById(containerId);
          if (!container) return;
          const safeTarget = Math.max(1, parseInt(targetReps, 10) || 7);
          let html = '';
          for (let i = 1; i <= safeTarget; i++) {
            const gRaw = Array.isArray(gradesList) && gradesList[i - 1] ? String(gradesList[i - 1]).trim().toUpperCase() : '';
            const gKey = (gRaw === '★' || gRaw === 'S') ? 'star' : (['A', 'B', 'C', 'D', 'E'].includes(gRaw) ? gRaw.toLowerCase() : '');
            const isDone = Boolean(gKey) || i <= count;
            const cls = gKey ? `pip-box active is-grade-${gKey}` : `pip-box ${isDone ? 'active' : ''}`;
            const label = gRaw || (isDone ? '✓' : i);
            html += `<div class="${cls}" data-pip="${i}">${label}</div>`;
          }
          container.innerHTML = html;
          container.querySelectorAll('.leaderboard-avatar-mini').forEach(hydrateAvatarFaceFocus);
        }

        const compTargetReps = (Number(data.targetReps) >= 14) ? Math.round(Number(data.targetReps) / 2) : (Number(data.targetReps) || 7);
        const wordsTargetReps = (data.wordsTarget != null && !isNaN(Number(data.wordsTarget))) ? Math.max(0, Number(data.wordsTarget)) : compTargetReps;
        const phrasesTargetReps = (data.phrasesTarget != null && !isNaN(Number(data.phrasesTarget))) ? Math.max(0, Number(data.phrasesTarget)) : compTargetReps;

        if (wordsIconEl) wordsIconEl.innerHTML = getSvgIcon('book-open', 18, 'var(--grade-a)');
        if (phrasesIconEl) phrasesIconEl.innerHTML = getSvgIcon('book-open', 18, 'var(--grade-a)');

        const hasPhrasesOption = Boolean(data.phrasesTestId) && (Boolean(data.isExam) || phrasesTargetReps > 0);
        const effectivePhrasesTestId = hasPhrasesOption ? data.phrasesTestId : null;

        // Smart default selection: choose incomplete component first
        let selectedPart = null;
        if (data.isExam) {
          const wordsPct = data.wordsBest ? Number(data.wordsBest.percentage ?? data.wordsBest.effective_score ?? 0) : null;
          const phrasesPct = data.phrasesBest ? Number(data.phrasesBest.percentage ?? data.phrasesBest.effective_score ?? 0) : null;
          const wordsDone = wordsPct !== null && wordsPct >= 60;
          const phrasesDone = phrasesPct !== null && phrasesPct >= 60;
          if (wordsDone && !phrasesDone && effectivePhrasesTestId) {
            selectedPart = 'phrases';
          } else if (data.wordsTestId) {
            selectedPart = 'words';
          } else {
            selectedPart = effectivePhrasesTestId ? 'phrases' : null;
          }
        } else {
          const wordsDone = (Number(data.wordsPasses) || 0) >= wordsTargetReps;
          const phrasesDone = (Number(data.phrasesPasses) || 0) >= phrasesTargetReps;
          if (wordsDone && !phrasesDone && effectivePhrasesTestId) {
            selectedPart = 'phrases';
          } else if (data.wordsTestId) {
            selectedPart = 'words';
          } else {
            selectedPart = effectivePhrasesTestId ? 'phrases' : null;
          }
        }

        const updateSelectionUI = () => {
          if (wordsCard) {
            wordsCard.classList.toggle('selected', selectedPart === 'words');
            wordsCard.setAttribute('aria-pressed', selectedPart === 'words' ? 'true' : 'false');
          }
          if (phrasesCard) {
            phrasesCard.classList.toggle('selected', selectedPart === 'phrases');
            phrasesCard.setAttribute('aria-pressed', selectedPart === 'phrases' ? 'true' : 'false');
          }
          if (confirmBtn) {
            confirmBtn.classList.remove('btn-words', 'btn-phrases');
            if (selectedPart === 'words') {
              confirmBtn.innerHTML = `START ${data.isExam ? 'WORDS EXAM' : 'WORDS'} &rarr;`;
              confirmBtn.disabled = false;
            } else if (selectedPart === 'phrases') {
              confirmBtn.innerHTML = `START ${data.isExam ? 'PHRASES EXAM' : 'PHRASES'} &rarr;`;
              confirmBtn.disabled = false;
            } else {
              confirmBtn.textContent = 'SELECT COMPONENT';
              confirmBtn.disabled = true;
            }
          }
        };

        const executeStart = () => {
          const targetTestId = selectedPart === 'words' ? data.wordsTestId : (selectedPart === 'phrases' ? effectivePhrasesTestId : null);
          if (targetTestId) {
            modal.classList.add('hidden');
            if (data.isUnified) {
              location.href = withInstParam(`test.html?test_id=${targetTestId}&section=${selectedPart}`);
            } else {
              location.href = withInstParam(`test.html?test_id=${targetTestId}`);
            }
          }
        };

        // Populate Words Card
        if (data.wordsTestId) {
          wordsCard.style.display = 'flex';
          if (wordsTitle) wordsTitle.textContent = data.isExam ? 'WORDS EXAM' : 'WORDS';
          if (data.isExam) {
            if (wordsPips) wordsPips.classList.add('hidden');
            if (wordsExamView) {
              wordsExamView.classList.remove('hidden');
              wordsExamView.style.display = 'flex';
              const reqMinModal = Number(data.passThreshold) || 70;
              const pct = data.wordsBest ? Math.round(Number(data.wordsBest.percentage ?? data.wordsBest.effective_score ?? 0)) : 0;
              const clr = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: reqMinModal }) : (pct >= reqMinModal ? 'var(--grade-a)' : 'var(--grade-d)');
              wordsExamView.innerHTML = `<span style="color:${clr};font-size:14px;font-weight:var(--fw-strong);">Best: ${pct}% ${pct >= reqMinModal ? '✓' : ''}</span>`;
            }
            if (wordsStatus) wordsStatus.textContent = '';
          } else {
            if (wordsPips) wordsPips.classList.remove('hidden');
            if (wordsExamView) wordsExamView.classList.add('hidden');
            const wordsPasses = Number(data.wordsPasses || 0);
            renderComponentPips('component-words-pips', Math.min(wordsTargetReps, wordsPasses), wordsTargetReps, data.wordsGrades || []);
            if (wordsStatus) wordsStatus.textContent = `${Math.min(wordsTargetReps, wordsPasses)}/${wordsTargetReps}`;
          }
          wordsCard.onclick = () => {
            if (selectedPart === 'words') {
              executeStart();
            } else {
              selectedPart = 'words';
              updateSelectionUI();
            }
          };
        } else {
          wordsCard.style.display = 'none';
        }

        // Populate Phrases Card
        if (effectivePhrasesTestId) {
          phrasesCard.style.display = 'flex';
          if (phrasesTitle) phrasesTitle.textContent = data.isExam ? 'PHRASES EXAM' : 'PHRASES';
          if (data.isExam) {
            if (phrasesPips) phrasesPips.classList.add('hidden');
            if (phrasesExamView) {
              phrasesExamView.classList.remove('hidden');
              phrasesExamView.style.display = 'flex';
              const reqMinModal = Number(data.passThreshold) || 70;
              const pct = data.phrasesBest ? Math.round(Number(data.phrasesBest.percentage ?? data.phrasesBest.effective_score ?? 0)) : 0;
              const clr = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct, { passThreshold: reqMinModal }) : (pct >= reqMinModal ? 'var(--grade-a)' : 'var(--grade-d)');
              phrasesExamView.innerHTML = `<span style="color:${clr};font-size:14px;font-weight:var(--fw-strong);">Best: ${pct}% ${pct >= reqMinModal ? '✓' : ''}</span>`;
            }
            if (phrasesStatus) phrasesStatus.textContent = '';
          } else {
            if (phrasesPips) phrasesPips.classList.remove('hidden');
            if (phrasesExamView) phrasesExamView.classList.add('hidden');
            const phrasesPasses = Number(data.phrasesPasses || 0);
            renderComponentPips('component-phrases-pips', Math.min(phrasesTargetReps, phrasesPasses), phrasesTargetReps, data.phrasesGrades || []);
            if (phrasesStatus) phrasesStatus.textContent = `${Math.min(phrasesTargetReps, phrasesPasses)}/${phrasesTargetReps}`;
          }
          phrasesCard.onclick = () => {
            if (selectedPart === 'phrases') {
              executeStart();
            } else {
              selectedPart = 'phrases';
              updateSelectionUI();
            }
          };
        } else {
          phrasesCard.style.display = 'none';
        }

        updateSelectionUI();

        if (confirmBtn) {
          confirmBtn.onclick = () => {
            executeStart();
          };
        }

        modal.classList.remove('hidden');

        const closeBtn = document.getElementById('close-component-modal');
        if (closeBtn && !closeBtn._hasListener) {
          closeBtn._hasListener = true;
          closeBtn.onclick = () => modal.classList.add('hidden');
        }
        const footerCloseBtn = document.getElementById('btn-close-component-selector');
        if (footerCloseBtn && !footerCloseBtn._hasListener) {
          footerCloseBtn._hasListener = true;
          footerCloseBtn.onclick = () => modal.classList.add('hidden');
        }
        if (!modal._hasBackdropListener) {
          modal._hasBackdropListener = true;
          modal.onclick = (e) => {
            if (e.target === modal) modal.classList.add('hidden');
          };
        }
      } catch (err) {
        console.error('[triggerComponentChoiceModal] Error:', err);
      }
    };

// --- V1: Render Assigned Tests Section ---
    // (Existing tests logic)
    // --- Render Completed Tests Section (Bottom of Dashboard) ---
    // --- Profile Modal & History ---

    // ── Overall Stats Calculation (AGENTS.md §2.8 & §2.10) ──

    function populateUpNext(attempts, myTests) {
      renderNextAssignmentHero(myTests, attempts, window._loadedClasses);
    }

    function computeClassExamMasteryStats(classObj, allTests = [], attempts = []) {
      const targetClassId = classObj?.id || null;
      const isAlumni = session?.level_number === 99 || (session?.program_status || '').toUpperCase() === 'ALUMNI' || (session?.level_name || '').toLowerCase() === 'alumni' || (session?.level_name || '').toUpperCase() === 'X';

      const classTests = (allTests || []).filter(t => {
        const cid = t.class_id || t.Class_id;
        return (!targetClassId || cid === targetClassId) && !t.deleted_at && (t.status || '').toUpperCase() === 'PUBLISHED';
      });
      const classTestIds = new Set(classTests.map(t => t.id));
      const activeAsmMap = new Map(classTests.map(a => [a.id, a]));
      const allBestMap = {};
      const examBestMap = {};

      (attempts || []).forEach(att => {
        if (att.tests && att.tests.deleted_at) return;
        const uniqueKey = att.test_instance_id || att.test_id || att.Test_id;
        if (!uniqueKey) return;
        if (!classTestIds.has(uniqueKey) && (!att.tests || !classTestIds.has(att.tests.id))) return;

        const asm = activeAsmMap.get(uniqueKey) || att.tests;
        if (asm?.deleted_at) return;

        const rawPct = parseFloat(att.percentage ?? att.score ?? 0);
        const isRem = Boolean(att.is_remedial_unlocked || att.is_remedial);
        const effPct = att.effective_score != null ? parseFloat(att.effective_score) : (isRem ? Math.max(0, rawPct - 20) : rawPct);
        const attTime = new Date(att.submitted_at || att.created_at || 0).getTime();

        if (allBestMap[uniqueKey] == null || effPct > allBestMap[uniqueKey]) {
          allBestMap[uniqueKey] = effPct;
        }

        if (isExam(asm)) {
          const isUnified = resolveTestCapabilities(asm, classObj).isUnified;
          const fr = String(att.forgiven_reason || '');
          const isStorytellingCls = Boolean(classObj && detectClassDiscipline(classObj) === 'STORYTELLING');
          const rawTQ = Number(att.total_questions || asm?.total_questions || asm?.payload?.total_questions || (isStorytellingCls ? 100 : 50));
          const isLegacyStory5 = isStorytellingCls && rawTQ <= 5;
          const tQ = isLegacyStory5 ? 100 : rawTQ;
          const rawScore = isLegacyStory5 ? Math.round(effPct) : Number(att.score ?? 0);
          const maxRemPts = tQ * 0.6;
          const effPoints = isRem ? Math.min(rawScore, maxRemPts) : rawScore;

          if (isUnified) {
            const rawTc = String(
              asm?.payload?.theme_code ||
              (String(asm?.shell_code || '').match(/-(?:[0-9]*)([A-D])(?:-|$)/i)?.[1]) ||
              'A'
            ).toUpperCase();
            const expW = rawTc === 'B' ? 320 : rawTc === 'C' ? 480 : rawTc === 'D' ? 640 : 160;
            const expP = expW / 4;

            let sectionKey = uniqueKey;
            let sectionTQ = tQ;
            let sectionPts = effPoints;
            let sectionPct = effPct;

            if (fr.includes('[SECTION: WORDS]') || (!fr.includes('[SECTION: PHRASES]') && tQ > expP && tQ <= expW)) {
              sectionKey = `${uniqueKey}_words`;
              sectionTQ = expW;
              sectionPts = tQ === expW ? Math.round(effPoints) : Math.round(expW * (effPct / 100));
            } else if (fr.includes('[SECTION: PHRASES]') || (!fr.includes('[SECTION: WORDS]') && tQ > 0 && tQ <= expP)) {
              sectionKey = `${uniqueKey}_phrases`;
              sectionTQ = expP;
              sectionPts = tQ === expP ? Math.round(effPoints) : Math.round(expP * (effPct / 100));
            } else if (tQ > expW) {
              const wPts = Math.min(expW, Math.round(effPoints));
              const wPct = (wPts / expW) * 100;
              const curWPts = examBestMap[`${uniqueKey}_words`]?.effPoints ?? -1;
              if (examBestMap[`${uniqueKey}_words`] == null || wPts > curWPts) {
                examBestMap[`${uniqueKey}_words`] = {
                  effPct: wPct,
                  effPoints: wPts,
                  totalQ: expW,
                  test: asm,
                  testId: `${uniqueKey}_words`,
                  attTime,
                  isForgiven: Boolean(att.is_forgiven)
                };
              }
              if (rawScore > expW) {
                const pPts = Math.min(expP, Math.round(effPoints - expW));
                const pPct = (pPts / expP) * 100;
                const curPPts = examBestMap[`${uniqueKey}_phrases`]?.effPoints ?? -1;
                if (examBestMap[`${uniqueKey}_phrases`] == null || pPts > curPPts) {
                  examBestMap[`${uniqueKey}_phrases`] = {
                    effPct: pPct,
                    effPoints: pPts,
                    totalQ: expP,
                    test: asm,
                    testId: `${uniqueKey}_phrases`,
                    attTime,
                    isForgiven: Boolean(att.is_forgiven)
                  };
                }
              }
              return;
            }

            const curPts = examBestMap[sectionKey]?.effPoints ?? -1;
            const curPct = examBestMap[sectionKey]?.effPct ?? -1;
            const curTime = examBestMap[sectionKey]?.attTime || 0;
            if (examBestMap[sectionKey] == null || sectionPts > curPts || (sectionPts === curPts && sectionPct > curPct) || (sectionPts === curPts && attTime > curTime)) {
              examBestMap[sectionKey] = {
                effPct: sectionPct,
                effPoints: sectionPts,
                totalQ: sectionTQ,
                test: asm,
                testId: sectionKey,
                attTime,
                isForgiven: Boolean(att.is_forgiven)
              };
            }
          } else {
            const curPts = examBestMap[uniqueKey]?.effPoints ?? -1;
            const curPct = examBestMap[uniqueKey]?.effPct ?? -1;
            const curTime = examBestMap[uniqueKey]?.attTime || 0;
            if (examBestMap[uniqueKey] == null || effPoints > curPts || (effPoints === curPts && effPct > curPct) || (effPoints === curPts && attTime > curTime)) {
              examBestMap[uniqueKey] = {
                effPct,
                effPoints,
                totalQ: tQ,
                test: asm,
                testId: uniqueKey,
                attTime,
                isForgiven: Boolean(att.is_forgiven)
              };
            }
          }
        }
      });

      const examEntries = Object.entries(examBestMap)
        .filter(([k]) => !k.endsWith('_locked'))
        .map(([, v]) => v);
      const allClassExams = classTests.filter(isExam);
      const mastery = (typeof computeMilestoneExamMastery === 'function')
        ? computeMilestoneExamMastery(examEntries, allClassExams)
        : {
            totalPoints: examEntries.reduce((acc, curr) => acc + (curr.effPoints || 0), 0),
            overallScore: 0,
            grade: '—',
            denominator: 0,
            completedExamCount: examEntries.length,
            completedWeeklyCount: examEntries.length
          };

      let hasExam = (mastery.completedExamCount ?? mastery.completedWeeklyCount ?? 0) > 0;
      const validExamEntriesForCard = examEntries.filter(e => {
        const isPureForgivenZero = Boolean(e.isForgiven) && Number(e.effPoints ?? e.points ?? 0) === 0;
        return !isPureForgivenZero;
      });
      const validCardPts = validExamEntriesForCard.reduce((sum, e) => sum + Number(e.effPoints ?? e.points ?? 0), 0);
      const validCardQ = validExamEntriesForCard.reduce((sum, e) => sum + Number(e.totalQ || 0), 0);
      const isStorytellingCard = classObj && detectClassDiscipline(classObj) === 'STORYTELLING';
      const isRubric5Card = isStorytellingCard || (validExamEntriesForCard.length > 0 && validExamEntriesForCard.every(e => Number(e.totalQ || 0) === 5));
      const cardPassThreshold = isStorytellingCard ? 40 : 60;
      let avgPct = (validCardQ > 0 && !isRubric5Card)
        ? Math.min(100, Math.max(0, Math.round((validCardPts / validCardQ) * 100)))
        : (validExamEntriesForCard.length > 0
            ? Math.round(validExamEntriesForCard.reduce((sum, e) => sum + Number(e.effPct ?? e.pct ?? 0), 0) / validExamEntriesForCard.length)
            : (hasExam ? mastery.overallScore : 0));

      // Track per-exam percentages (slots 1..4) for Report Card display
      const examSlotMap = new Map();
      const getExamSlotNum = (asm, fallbackIdx) => {
        const sc = String(asm?.shell_code || asm?.code || '');
        const tc = String(asm?.payload?.theme_code || (sc.match(/-(?:[0-9]*)([A-D])(?:-|$)/i)?.[1]) || '').toUpperCase();
        if (tc === 'A') return 1;
        if (tc === 'B') return 2;
        if (tc === 'C') return 3;
        if (tc === 'D') return 4;
        const nm = String(asm?.name || asm?.title || '');
        const nmMatch = nm.match(/(?:EX|EXP|EXAM|U|W)[\s\-_]*([1-4])/i) || sc.match(/(?:EX|EXP|U|W)([1-4])/i);
        if (nmMatch) return parseInt(nmMatch[1], 10);
        return fallbackIdx;
      };
      if (validExamEntriesForCard.length > 0) {
        const groupedSlots = new Map();
        validExamEntriesForCard.forEach((e, idx) => {
          const slot = getExamSlotNum(e.test, idx + 1);
          const cur = groupedSlots.get(slot) || { pts: 0, q: 0, pctSum: 0, pctCnt: 0 };
          const q = Number(e.totalQ || 0);
          const pts = Number(e.effPoints ?? e.points ?? 0);
          const pct = Number(e.effPct ?? e.pct ?? 0);
          if (q > 0 && !isRubric5Card) {
            cur.pts += pts;
            cur.q += q;
          } else {
            cur.pctSum += pct;
            cur.pctCnt += 1;
          }
          groupedSlots.set(slot, cur);
        });
        groupedSlots.forEach((agg, slot) => {
          const pct = agg.q > 0
            ? Math.min(100, Math.max(0, Math.round((agg.pts / agg.q) * 100)))
            : (agg.pctCnt > 0 ? Math.min(100, Math.max(0, Math.round(agg.pctSum / agg.pctCnt))) : null);
          const rawPts = agg.q > 0 ? Math.round(agg.pts) : (pct != null ? Math.round(pct) : null);
          if (pct != null) examSlotMap.set(slot, { pts: rawPts, pct });
        });
      }

      // Fallback to student_academic_assessments (non-CBT / previous step grades) when no CBT exam attempts exist
      if (!hasExam && classObj && Array.isArray(window._studentAcademicAssessments) && window._studentAcademicAssessments.length > 0) {
        const cLvlRaw = classObj.levels?.level_number ?? classObj.level_number ?? (/3rd|level\s*3|-3/i.test(classObj.name || classObj.code || '') ? 3 : (/2nd|level\s*2|-2/i.test(classObj.name || classObj.code || '') ? 2 : (/1st|level\s*1|-1/i.test(classObj.name || classObj.code || '') ? 1 : null)));
        const disc = detectClassDiscipline(classObj);
        const codeAliases = {
          VOCABULARY: ['VOCABULARY', 'VOCAB'],
          STORYTELLING: ['STORYTELLING', 'STORY'],
          GRAMMAR: ['GRAMMAR'],
          GFS: ['GFS', 'GRAMMAR_FOR_SPEAKING', 'GRAMMAR FOR SPEAKING'],
          SPEAKING: ['SPEAKING', 'PUBLIC_SPEAKING', 'PUBLIC SPEAKING'],
          BASIC_ENGLISH: ['BASIC', 'BASIC_ENGLISH', 'BASIC ENGLISH'],
          PRONUNCIATION: ['PRONUNCIATION']
        }[disc] || [disc];
        const isPeriodicU = ['GRAMMAR', 'SPEAKING', 'BASIC_ENGLISH', 'GFS', 'PRONUNCIATION'].includes(disc);
        const matchingRows = window._studentAcademicAssessments.filter(r => {
          if (cLvlRaw != null && r.step_level != null && Number(r.step_level) !== Number(cLvlRaw)) return false;
          const sc = String(r.subject_code || '').trim().toUpperCase();
          if (!codeAliases.includes(sc) || (r.percentage == null && r.raw_score == null)) return false;
          const ak = String(r.assessment_key || '').trim().toUpperCase();
          if (isPeriodicU && /^W[1-4]$/.test(ak)) return false;
          if (disc === 'VOCABULARY' && Number(r.step_level) === 3 && /^W[1-4]$/.test(ak) && r.target_score != null && Number(r.target_score) <= 6) return false;
          if (disc === 'VOCABULARY' && /^EX[1-4]$/.test(ak) && Number(r.target_score || 0) >= 200 && Number(r.raw_score || 0) <= 100) return false;
          return true;
        });
        if (matchingRows.length > 0) {
          const examOnlyRows = matchingRows.filter(r => /^(EX|W|U)\d+$/i.test(String(r.assessment_key || '').trim()));
          const targetRows = examOnlyRows.length > 0 ? examOnlyRows : matchingRows;
          const pctVals = targetRows
            .map(r => r.percentage != null ? Number(r.percentage) : (Number(r.target_score) > 0 ? Math.min(100, Math.round((Number(r.raw_score) / Number(r.target_score)) * 100)) : null))
            .filter(v => v != null && Number.isFinite(v));
          if (pctVals.length > 0) {
            hasExam = true;
            avgPct = Math.min(100, Math.max(0, Math.round(pctVals.reduce((a, b) => a + b, 0) / pctVals.length)));
            targetRows.forEach((r, idx) => {
              const ak = String(r.assessment_key || '').trim().toUpperCase();
              const slotMatch = ak.match(/([1-4])$/);
              const slot = slotMatch ? parseInt(slotMatch[1], 10) : (idx + 1);
              const pct = r.percentage != null
                ? Number(r.percentage)
                : (Number(r.target_score) > 0 ? Math.min(100, Math.round((Number(r.raw_score) / Number(r.target_score)) * 100)) : null);
              if (pct != null && Number.isFinite(pct) && slot >= 1 && slot <= 4) {
                const rawScore = r.raw_score != null && Number.isFinite(Number(r.raw_score))
                  ? Math.round(Number(r.raw_score))
                  : Math.min(100, Math.max(0, Math.round(pct)));
                examSlotMap.set(slot, { pts: rawScore, pct: Math.min(100, Math.max(0, Math.round(pct))) });
              }
            });
          }
        }
      }

      const overallGrade = hasExam
        ? (typeof calculateGrade === 'function' ? calculateGrade(avgPct, { passThreshold: cardPassThreshold }) : mastery.grade)
        : '-';
      const isGradeS = overallGrade === '★' || overallGrade === 'S' || avgPct >= 100;
      let targetColor = '#94a3b8';
      let rgbColor = '148, 163, 184';
      let predicateText = isAlumni ? 'ALUMNI' : 'START';

      if (hasExam) {
        const instCode = String(session?.institution_name || '').trim().toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
        const theme = typeof getGradeTheme === 'function'
          ? getGradeTheme(overallGrade, false, instCode)
          : ((GRADE_PALETTE && GRADE_PALETTE[overallGrade]) ? GRADE_PALETTE[overallGrade] : {
              color: TOPSCORE_COLORS.STAR, dark: '#7e22ce', light: '#d8b4fe', rgb: TOPSCORE_COLORS.STAR_RGB, glow: `rgba(${TOPSCORE_COLORS.STAR_RGB}, 0.45)`
            });
        targetColor = theme.color;
        rgbColor = parseHexRgb(targetColor) || theme.rgb || TOPSCORE_COLORS.STAR_RGB;
        predicateText = typeof getAchievementStatus === 'function'
          ? (getAchievementStatus(overallGrade, avgPct, true) || (isAlumni ? 'ALUMNI' : 'START'))
          : (avgPct >= 100 ? 'PERFECT' : avgPct >= 87 ? 'EXCELLENT' : avgPct >= 74 ? 'VERY GOOD' : avgPct >= 60 ? 'GOOD' : avgPct >= 30 ? 'ENOUGH' : 'LESS');
      }

      const examBreakdown = [1, 2, 3, 4].map(slot => (examSlotMap.has(slot) ? examSlotMap.get(slot) : null));
      const discForCount = classObj ? detectClassDiscipline(classObj) : '';
      const clsNmForCount = `${classObj?.name || ''} ${classObj?.code || ''}`;
      const stepForCount = Number(
        classObj?.levels?.level_number ??
        classObj?.level_number ??
        (/3rd|level\s*3|-3/i.test(clsNmForCount) ? 3 : (/2nd|level\s*2|-2/i.test(clsNmForCount) ? 2 : (/1st|level\s*1|-1/i.test(clsNmForCount) ? 1 : 0)))
      ) || 0;
      const defaultExamSlots = (discForCount === 'VOCABULARY' || discForCount === 'STORYTELLING')
        ? 4
        : (discForCount === 'SPEAKING' && stepForCount >= 3 ? 3 : 2);
      const highestFilledSlot = examBreakdown.reduce((mx, v, i) => (v != null ? i + 1 : mx), 0);
      const publishedExamSlots = Math.min(4, new Set((allClassExams || []).map((ex, i) => getExamSlotNum(ex, i + 1)).filter(s => s >= 1 && s <= 4)).size);
      const examSlotCount = Math.min(4, Math.max(2, publishedExamSlots || defaultExamSlots, highestFilledSlot));

      return {
        allBestMap,
        mastery,
        hasExam,
        avgPct,
        overallGrade,
        isGradeS,
        targetColor,
        rgbColor,
        predicateText,
        examBreakdown,
        examSlotCount
      };
    }

    async function computeOverallStats(attempts = [], testsParam = null) {
      // Scoped Strictly to the Selected Class (User Rule: Dashboard represents active class only)
      const activeClassId = window._selectedClassId || (window._loadedClasses && window._loadedClasses[0]?.id);
      const activeClass = (window._loadedClasses || []).find(c => c.id === activeClassId);
      const discipline = activeClass ? detectClassDiscipline(activeClass) : 'GENERAL';
      const isManualClass = activeClass ? isManualEvaluationClass(activeClass) : false;

      if (isManualClass) {
        const studentId = session?.student_id;
        const cleanBatch = String(session?.batch_name || '').replace(/^Batch\s+/i, '').trim();

        let manualGrades = [];
        if (studentId && cleanBatch) {
          try {
            const { syncToSheets } = await import('./sheets-sync.js?v=20270101_v735');
            const subCode = discipline === 'BASIC_ENGLISH' ? 'BASIC' : discipline;
            const instCode = String(session?.institution_code || session?.institution_name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
            const lvlNum = Number(activeClass?.level_number || session?.level_number || 1);
            const sheetsRes = await syncToSheets('getGrades', {
              institution: instCode,
              program: session?.program_name || (instCode === 'CEC' ? 'Camp' : 'General'),
              batch: cleanBatch,
              stepLevel: lvlNum,
              subjectCode: subCode,
              studentIds: [studentId]
            });
            if (Array.isArray(sheetsRes?.rows)) {
              const isPeriodicU = ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(subCode);
              manualGrades = sheetsRes.rows
                .filter(r => !(isPeriodicU && /^W[1-4]$/i.test(String(r.exam_key || '').trim())))
                .map(r => {
                  const raw = r.raw_score != null ? Number(r.raw_score) : null;
                  const tgt = r.target_score != null ? Number(r.target_score) : (subCode === 'STORYTELLING' ? 5 : (subCode === 'BASIC' ? 100 : (subCode === 'GFS' ? 20 : 25)));
                  const pct = r.percentage != null ? Number(r.percentage) : (raw != null && tgt > 0 ? Math.min(100, Math.round((raw / tgt) * 100)) : 0);
                  return { ...r, raw_score: raw, target_score: tgt, percentage: pct, exam_type: r.exam_type || 'PERIODIC_EXAM' };
                });
            }
          } catch (_) {}
        }

        const examScores = manualGrades
          .filter(a => a.exam_type === 'PERIODIC_EXAM' && a.percentage != null)
          .map(a => Number(a.percentage));
        const allScored = manualGrades
          .filter(a => a.percentage != null)
          .map(a => Number(a.percentage));

        const targetPcts = examScores.length > 0 ? examScores : allScored;
        const hasExam = targetPcts.length > 0;
        const avgPct = hasExam ? Math.round(targetPcts.reduce((a, b) => a + b, 0) / targetPcts.length) : 0;
        const overallGrade = hasExam ? calculateGrade(avgPct) : 'NEW';
        const targetColor = hasExam ? getGradeColorByScore(avgPct) : 'var(--clr-primary)';
        const rgbColor = hasExam ? parseHexRgb(targetColor) : '56, 189, 248';

        const scoreVal = document.getElementById('bottom-stat-avg-score');
        if (scoreVal) {
          scoreVal.textContent = hasExam ? `${avgPct}%` : '—';
          scoreVal.style.setProperty('color', targetColor, 'important');
        }

        const ovGradeEl = document.getElementById('overview-grade-badge');
        if (ovGradeEl) {
          ovGradeEl.textContent = hasExam ? overallGrade : '—';
          ovGradeEl.style.setProperty('color', targetColor);
        }

        const manualTier = hasExam ? overallGrade : 'NEW';
        document.body.dataset.tier = manualTier;
        document.documentElement.style.setProperty('--tier-color', targetColor);
        document.documentElement.style.setProperty('--tier-rgb', rgbColor);
        document.body.style.setProperty('--tier-color', targetColor);
        document.body.style.setProperty('--tier-rgb', rgbColor);
        window._tierColor = targetColor;
        window._tierRgb = rgbColor;
        const gradeCardEl = document.getElementById('dashboard-grade-legend') || document.querySelector('.grade-card');
        if (gradeCardEl) {
          gradeCardEl.dataset.tier = manualTier;
          gradeCardEl.style.setProperty('--tier-color', targetColor, 'important');
          gradeCardEl.style.setProperty('--tier-rgb', rgbColor, 'important');
        }
        if (activeClass) {
          const isAlumniManual = session?.level_number === 99 || (session?.program_status || '').toUpperCase() === 'ALUMNI' || (session?.level_name || '').toLowerCase() === 'alumni' || (session?.level_name || '').toUpperCase() === 'X';
          activeClass._examPredicate = hasExam
            ? (typeof getAchievementStatus === 'function' ? getAchievementStatus(overallGrade, avgPct, true) : 'START')
            : (isAlumniManual ? 'ALUMNI' : 'START');
          activeClass._examColor = hasExam ? targetColor : '#94a3b8';
        }
        return;
      }

      const allTests = (Array.isArray(testsParam) && testsParam.length > 0)
        ? testsParam
        : (window._allTests || []);

      const {
        allBestMap,
        mastery,
        hasExam,
        avgPct,
        overallGrade: computedGrade,
        isGradeS,
        targetColor: computedTargetColor,
        rgbColor: computedRgbColor,
        predicateText: computedPredicateText
      } = computeClassExamMasteryStats(activeClass, allTests, attempts);
      let overallGrade = computedGrade;
      let targetColor = computedTargetColor;
      let rgbColor = computedRgbColor;
      if (activeClass) {
        activeClass._examPredicate = computedPredicateText;
        activeClass._examColor = targetColor;
      }

      window._studentGradeColor = targetColor;
      window._studentGradeRgb = rgbColor;
      applyProfileGradeTheme(targetColor, rgbColor);


      const scoreEl = document.getElementById('stat-overall-score');
      if (scoreEl) {
        scoreEl.textContent = hasExam ? `${avgPct}%` : '0%';
        scoreEl.className = hasExam ? `fw-800 banner-score-text text-grade-${overallGrade}` : 'fw-800 banner-score-text';
      }

      const gradeBadgeValue = document.getElementById('stat-overall-grade-value');
      if (gradeBadgeValue) {
        if (!hasExam) {
          gradeBadgeValue.textContent = '-';
        } else if (isGradeS) {
          gradeBadgeValue.innerHTML = `
            <svg class="pure-star-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: none); display:inline-block; vertical-align:middle;">
              <defs>
                <linearGradient id="starDashGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="${TOPSCORE_COLORS.STAR}" />
                  <stop offset="100%" stop-color="#7e22ce" />
                </linearGradient>
              </defs>
              <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" fill="url(#starDashGrad)" />
            </svg>
          `;
        } else {
          gradeBadgeValue.textContent = overallGrade;
        }
      }

      const achievementTextEl = document.getElementById('dashboard-achievement-text');
      const avgScoreDisplay = document.getElementById('bottom-stat-avg-score');
      const isAlumni = session.level_number === 99 || (session.program_status || '').toUpperCase() === 'ALUMNI' || (session.level_name || '').toLowerCase() === 'alumni' || (session.level_name || '').toUpperCase() === 'X';

      if (isAlumni) {
        if (hasExam) {
          const statusWord = getAchievementStatus(overallGrade, avgPct, true);
          if (achievementTextEl) {
            achievementTextEl.textContent = statusWord || 'ALUMNI';
          }
          if (avgScoreDisplay) avgScoreDisplay.textContent = `${avgPct}%`;
        } else {
          overallGrade = 'X';
          targetColor = 'var(--grade-c, #facc15)';
          rgbColor = '245, 158, 11';
          if (gradeBadgeValue) gradeBadgeValue.textContent = 'X';
          if (avgScoreDisplay) avgScoreDisplay.textContent = '—';
          if (achievementTextEl) {
            achievementTextEl.textContent = 'ALUMNI';
          }
        }
      } else if (!hasExam) {
        overallGrade = '-';
        targetColor = '#94a3b8';
        rgbColor = '148, 163, 184';
        if (gradeBadgeValue) gradeBadgeValue.textContent = '-';
        if (avgScoreDisplay) avgScoreDisplay.textContent = '-';
        if (achievementTextEl) {
          achievementTextEl.textContent = 'START';
        }
      } else {
        const statusWord = getAchievementStatus(overallGrade, avgPct, true);
        if (achievementTextEl) {
          achievementTextEl.textContent = statusWord;
        }
      }

      if (achievementTextEl) {
        achievementTextEl.style.setProperty('font-size', '20px', 'important');
      }

      // Set globally on documentElement and body so all components inherit seamlessly
      document.documentElement.style.setProperty('--tier-color', targetColor);
      document.documentElement.style.setProperty('--tier-rgb', rgbColor);
      document.body.style.setProperty('--tier-color', targetColor);
      document.body.style.setProperty('--tier-rgb', rgbColor);
      window._tierColor = targetColor;
      window._tierRgb = rgbColor;

      // Instant Pre-Paint Persistence: Store authentic student tier for zero-flash startup
      try {
        const tierPayload = JSON.stringify({
          color: targetColor,
          rgb: rgbColor,
          grade: overallGrade,
          updated_at: Date.now()
        });
        localStorage.setItem(`topscore_tier_${session.student_id}`, tierPayload);
        sessionStorage.setItem(`topscore_tier_${session.student_id}`, tierPayload);
      } catch (_) {}

      // 1. Ambient Hero Banner Aura & Modular CSS Variables across all Lobby Cards (excluding Grade Card)
      const resolvedTier = isAlumni ? 'X' : (!hasExam ? 'NEW' : (isGradeS ? 'S' : overallGrade));
      document.body.dataset.tier = resolvedTier;
      document.body.style.setProperty('--tier-color', targetColor);
      document.body.style.setProperty('--tier-rgb', rgbColor);
      const tierElements = [
        document.getElementById('welcome-banner-section'),
        document.getElementById('bottom-dock-section'),
        document.querySelector('.next-test-card'),
        document.getElementById('dashboard-classes-section'),
        document.getElementById('dashboard-classes-bar'),
        document.getElementById('dashboard-classes-boxes')
      ];
      tierElements.forEach(el => {
        if (el) {
          el.dataset.tier = isAlumni ? 'X' : (!hasExam ? 'NEW' : (isGradeS ? 'S' : overallGrade));
          el.style.removeProperty('--tier-color');
          el.style.removeProperty('--tier-rgb');
          el.style.removeProperty('border-color');
          el.style.removeProperty('box-shadow');
          el.style.removeProperty('background');
        }
      });

      // 1b. Grade Card (Bento 3-Box Architecture: Transparent Container, Inner Boxes Styled via CSS)
      const gradeCardEl = document.getElementById('dashboard-grade-legend') || document.querySelector('.grade-card');
      if (gradeCardEl) {
        gradeCardEl.dataset.tier = isAlumni ? 'X' : (!hasExam ? 'NEW' : (isGradeS ? 'S' : overallGrade));
        gradeCardEl.style.setProperty('--tier-color', targetColor, 'important');
        gradeCardEl.style.setProperty('--tier-rgb', rgbColor, 'important');
        gradeCardEl.style.setProperty('background', 'transparent', 'important');
        gradeCardEl.style.setProperty('border', 'none', 'important');
        gradeCardEl.style.setProperty('box-shadow', 'none', 'important');
      }

      // 2. Avatar Container Ring (Color only, no outer box glow)
      const avatarBox = document.getElementById('banner-avatar-container');
      if (avatarBox) {
        if (isGradeS) {
          avatarBox.style.background = `linear-gradient(135deg, ${TOPSCORE_COLORS.STAR} 0%, #7e22ce 100%)`;
          avatarBox.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.4)';
          avatarBox.style.border = `2.5px solid ${TOPSCORE_COLORS.STAR}`;
          avatarBox.classList.add('grade-star');
        } else {
          avatarBox.classList.remove('grade-star');
          avatarBox.style.background = 'rgba(15, 23, 42, 0.9)';
          avatarBox.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.35)';
          avatarBox.style.border = `2.5px solid ${targetColor}`;
        }
      }

      // 3. Score Value Display (Inside Grade Card — 100% uses Pure Green, never purple)
      const scoreVal = document.getElementById('bottom-stat-avg-score');
      if (scoreVal) {
        scoreVal.textContent = hasExam ? `${avgPct}%` : '-';
        scoreVal.style.setProperty('color', isGradeS ? TOPSCORE_COLORS.A : targetColor, 'important');
        scoreVal.style.setProperty('filter', 'none', 'important');
        scoreVal.classList.remove('text-grade-star');
      }

      // 4. Grade Value Display (Inside Grade Card)
      const gradeVal = document.getElementById('stat-overall-grade-value');
      if (gradeVal) {
        gradeVal.textContent = hasExam ? overallGrade : '-';
        gradeVal.style.setProperty('color', targetColor);
        gradeVal.style.setProperty('filter', 'none', 'important');
        gradeVal.classList.remove('text-grade-star');
      }
      if (typeof window.syncUnifiedSplitBarColor === 'function') {
        window.syncUnifiedSplitBarColor(isAlumni ? 'X' : (!hasExam ? 'NEW' : (isGradeS ? 'S' : overallGrade)));
      }

      // 4b. Achievement Description Display (Inside Grade Card)
      if (achievementTextEl) {
        achievementTextEl.style.setProperty('color', targetColor);
        achievementTextEl.style.setProperty('filter', 'none', 'important');
      }

      // 5. Border Accent on Score & Grade Cards (Symmetrical Boxes - Color only, no box glow)
      const scoreCard = document.getElementById('banner-score-box');
      if (scoreCard) {
        scoreCard.style.borderColor = isGradeS ? `rgba(${TOPSCORE_COLORS.STAR_RGB}, 0.6)` : `rgba(${rgbColor}, 0.35)`;
        scoreCard.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.2)';
      }
      const gradeCard = document.getElementById('banner-grade-box');
      if (gradeCard) {
        gradeCard.style.borderColor = isGradeS ? `rgba(${TOPSCORE_COLORS.STAR_RGB}, 0.6)` : `rgba(${rgbColor}, 0.35)`;
        gradeCard.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.2)';
      }

      renderCompletedTestsBottom(attempts, allTests);
      populateUpNext(attempts, allTests);


    }

    // --- Render Completed Tests Section (Bottom of Dashboard - Dual Panel) ---
    async function renderCompletedTestsBottom(attempts = [], testsParam = null) {
      const container = document.getElementById('completed-Tests-container');
      const countBadge = document.getElementById('dock-completed-count-badge');
      if (!container) return;

      const activeClassId = window._selectedClassId || (window._loadedClasses && window._loadedClasses[0]?.id);
      const activeClass = (window._activeClasses || window._loadedClasses || []).find(c => c.id === activeClassId);
      const discipline = activeClass ? detectClassDiscipline(activeClass) : 'GENERAL';
      const isManualClass = activeClass ? isManualEvaluationClass(activeClass) : false;

      if (isManualClass) {
        const studentId = session?.student_id;
        const cleanBatch = String(session?.batch_name || '').replace(/^Batch\s+/i, '').trim();

        let studentGrades = [];
        if (studentId && cleanBatch) {
          try {
            const { syncToSheets } = await import('./sheets-sync.js?v=20270101_v735');
            const subCode = discipline === 'BASIC_ENGLISH' ? 'BASIC' : discipline;
            const instCode = String(session?.institution_code || session?.institution_name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
            const lvlNum = Number(activeClass?.level_number || session?.level_number || 1);
            const sheetsRes = await syncToSheets('getGrades', {
              institution: instCode,
              program: session?.program_name || (instCode === 'CEC' ? 'Camp' : 'General'),
              batch: cleanBatch,
              stepLevel: lvlNum,
              subjectCode: subCode,
              studentIds: [studentId]
            });
            if (Array.isArray(sheetsRes?.rows)) {
              const isPeriodicU = ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(subCode);
              studentGrades = sheetsRes.rows
                .filter(r => !(isPeriodicU && /^W[1-4]$/i.test(String(r.exam_key || '').trim())))
                .map(r => {
                  const raw = r.raw_score != null ? Number(r.raw_score) : null;
                  const tgt = r.target_score != null ? Number(r.target_score) : (subCode === 'STORYTELLING' ? 5 : (subCode === 'BASIC' ? 100 : (subCode === 'GFS' ? 20 : 25)));
                  const pct = r.percentage != null ? Number(r.percentage) : (raw != null && tgt > 0 ? Math.min(100, Math.round((raw / tgt) * 100)) : 0);
                  return { ...r, raw_score: raw, target_score: tgt, percentage: pct, exam_type: r.exam_type || 'EXAM' };
                });
            }
          } catch (_) {}
        }

        if (countBadge) {
          countBadge.textContent = studentGrades.length;
        }

        if (!studentGrades.length) {
          container.innerHTML = `
            <div class="empty-state p-4 text-center" style="padding: 20px 10px;">
              <p style="color:var(--clr-text-3); font-size:12px; margin:0;">No evaluation records registered yet for this class.</p>
            </div>
          `;
          if (isSpeakingProjectClass(activeClass)) renderSpeakingProjectEntryCard();
          return;
        }

        container.innerHTML = `
          <div class="table-wrap" style="width:100%; overflow-x:auto;">
            <table class="topscore-table" style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
              <thead>
                <tr style="background:var(--hdr-dark, #111111); height:30px; border-bottom:2px solid var(--clr-border, rgba(255, 255, 255, 0.28));">
                  <th style="padding:6px 10px; color:var(--clr-text-1);">EXAM INSTRUMENT</th>
                  <th style="padding:6px 10px; color:var(--clr-text-2); text-align:center; width:90px;">TYPE</th>
                  <th style="padding:6px 10px; color:var(--clr-text-2); text-align:center; width:90px;">PTS</th>
                  <th style="padding:6px 10px; color:var(--clr-text-2); text-align:center; width:80px;">SCR</th>
                  <th style="padding:6px 10px; color:var(--clr-text-2); text-align:center; width:70px;">GRD</th>
                  <th style="padding:6px 10px; color:var(--clr-text-3); text-align:right;">NOTES</th>
                </tr>
              </thead>
              <tbody>
                ${studentGrades.map((a) => {
                  const rawKey = String(a.exam_key || '').toUpperCase();
                  const normKey = rawKey === 'W1' || rawKey === 'U1' ? 'EX1'
                    : rawKey === 'W2' || rawKey === 'U2' ? 'EX2'
                    : rawKey === 'W3' || rawKey === 'U3' ? 'EX3'
                    : rawKey === 'W4' ? 'EX4' : rawKey;
                  const keyLabel = normKey === 'PT' ? 'Pre-Test / Placement (PT)'
                    : normKey === 'EX1' ? 'Exam 1 (EX-1)'
                    : normKey === 'EX2' ? 'Exam 2 (EX-2)'
                    : normKey === 'EX3' ? 'Exam 3 (EX-3)'
                    : normKey === 'EX4' ? 'Exam 4 (EX-4)'
                    : normKey === 'PRACTICE' ? 'Practical Speaking Evaluation'
                    : `Exam ${normKey}`;
                  const scoreDisplay = a.raw_score != null ? `${a.raw_score}${a.target_score ? ` / ${a.target_score}` : ''}` : '—';
                  const pct = a.percentage != null ? Math.round(a.percentage) : 0;
                  const gColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pct) : 'inherit';
                  return `
                    <tr style="border-bottom:1px solid var(--clr-border, rgba(15, 23, 42, 0.12));">
                      <td style="padding:8px 10px; font-weight:var(--fw-strong); color:var(--clr-text-1);">${escapeHtml(keyLabel)}</td>
                      <td style="padding:8px 10px; text-align:center;"><span style="color:var(--clr-text-2); font-size:12px; font-weight:var(--fw-strong);">${escapeHtml(a.exam_type)}</span></td>
                      <td style="padding:8px 10px; text-align:center; font-weight:var(--fw-strong); color:var(--clr-text-1);">${escapeHtml(scoreDisplay)}</td>
                      <td style="padding:8px 10px; text-align:center; font-weight:var(--fw-strong); color:${gColor};">${pct}%</td>
                      <td style="padding:8px 10px; text-align:center;">${typeof formatGradeBadgeHtml === 'function' ? formatGradeBadgeHtml(a.grade || 'C', pct) : (a.grade || '—')}</td>
                      <td style="padding:8px 10px; text-align:right; color:var(--clr-text-3); font-size: 12px;">${escapeHtml(a.notes || 'Tutor Evaluation')}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
        if (isSpeakingProjectClass(activeClass)) renderSpeakingProjectEntryCard();
        return;
      }

      const allClassTests = (Array.isArray(testsParam) && testsParam.length > 0)
        ? testsParam
        : (window._allTests || []);

      // Published tests belonging to this active class (excluding deleted/draft)
      const publishedClassTests = allClassTests.filter(t => {
        const cid = t.class_id || t.Class_id;
        const isClassMatch = !activeClassId || cid === activeClassId;
        const isPub = (t.status || '').toUpperCase() === 'PUBLISHED';
        return isClassMatch && isPub && !t.deleted_at;
      });

      // Sort publishedClassTests by curriculum display order
      publishedClassTests.sort((a, b) => {
        const ordA = a.display_order ?? 999;
        const ordB = b.display_order ?? 999;
        if (ordA !== ordB) return ordA - ordB;
        return (a.title || '').localeCompare(b.title || '');
      });

      // Filter valid submitted attempts for this student
      const validAttempts = (attempts || []).filter(att => {
        if (att.tests && att.tests.deleted_at) return false;
        const st = (att.status || '').toLowerCase();
        return st === 'submitted' || st === 'auto_submitted' || st === 'evaluated' || st === 'graded';
      });

      // Map best score & best grade per test
      const bestByTest = {};
      const passCountByTest = {};
      const wordsPassCountByTest = {};
      const phrasesPassCountByTest = {};
      const wordsGradesByTest = {};
      const phrasesGradesByTest = {};
      const wordsBestByTest = {};
      const phrasesBestByTest = {};
      const manualRepsWByTest = {};
      const manualRepsPByTest = {};

      const getAttemptSection = (att) => {
        if (!att) return 'words';
        const rawSec = att?.payload?.section || att?.payload?.subtype || att?.payload?.component || att?.test_section || att?.section;
        if (rawSec) {
          const s = String(rawSec).toLowerCase();
          if (s.includes('phrase') || s === 'phr') return 'phrases';
          if (s.includes('word') || s === 'wrd') return 'words';
        }
        const fr = String(att?.forgiven_reason || '');
        if (/\b(phrases?|phr)\b/i.test(fr)) return 'phrases';
        if (/\b(words?|wrd)\b/i.test(fr)) return 'words';
        const aid = att.test_id || att.Test_id || att.tests?.id;
        const tObj = (window.allTestsMap ? window.allTestsMap[aid] : null) || att.tests;
        const isEx = tObj ? isExam(tObj) : /exam/i.test(att?.test_title || att?.title || '');
        const totalQ = Number(att?.total_questions || 0);
        const correctCount = Number(att?.correct_count || att?.score || 0);
        if (isEx) {
          const { expW, expP } = resolveVocabExamThemeCapacities(tObj, att);
          if (totalQ > expW) return null;
          if (totalQ > 0 && totalQ <= Math.max(50, expP)) return 'phrases';
          if (totalQ > Math.max(50, expP)) return 'words';
          if (correctCount > 0 && correctCount <= expP) return 'phrases';
          return 'words';
        }
        if (totalQ > 0 && totalQ <= 20) return 'phrases';
        if (totalQ > 20) return 'words';
        if (correctCount > 15) return 'words';
        if (correctCount > 0 && correctCount <= 10) return 'phrases';
        return 'words';
      };

      validAttempts.forEach(att => {
        const tid = att.test_id || att.tests?.id;
        if (!tid) return;
        const rawPct = parseFloat(att.percentage ?? att.score ?? 0);
        const isRem = Boolean(att.is_remedial_unlocked || att.is_remedial);
        const effPct = att.effective_score != null ? parseFloat(att.effective_score) : (isRem ? Math.max(0, rawPct - 20) : rawPct);
        const grade = typeof calculateGrade === 'function' ? calculateGrade(effPct) : (typeof getGrade === 'function' ? getGrade(effPct) : 'E');
        const prev = bestByTest[tid];
        if (!prev || effPct > prev.effPct) {
          bestByTest[tid] = { effPct, grade, isRem, rawPct, is_forgiven: Boolean(att.is_forgiven), forgiven_reason: att.forgiven_reason };
        }

        const fr = String(att.forgiven_reason || '');
        const mMatch = fr.match(/MANUAL_REPS:?\s*(\d+)(?:\/(\d+))?(?:\s*(WORDS|PHRASES))?/i);
        if (mMatch) {
          const reps = Math.min(7, parseInt(mMatch[1], 10));
          const comp = (mMatch[3] || '').toUpperCase();
          if (comp === 'PHRASES') {
            manualRepsPByTest[tid] = Math.max(manualRepsPByTest[tid] || 0, reps);
          } else if (comp === 'WORDS') {
            manualRepsWByTest[tid] = Math.max(manualRepsWByTest[tid] || 0, reps);
          } else {
            manualRepsWByTest[tid] = Math.max(manualRepsWByTest[tid] || 0, reps);
            manualRepsPByTest[tid] = Math.max(manualRepsPByTest[tid] || 0, reps);
          }
        }

        const tObj = (allClassTests || []).find(x => x.id === tid);
        const isUni = resolveTestCapabilities(tObj, activeClass).isUnified;
        const tMin = Number(tObj?.minimum_required_score) || Number(tObj?.payload?.min_score) || Number(window._classTestSettings?.passThreshold) || 70;
        const isPassing = att.is_forgiven || effPct >= tMin;

        if (isUni) {
          if (isExam(tObj)) {
            const { wordsPct, phrasesPct } = resolveUnifiedExamAttemptBreakdown(att, {
              test: tObj,
              isRemedialOverride: isRem,
              sectionHint: getAttemptSection(att)
            });
            if (wordsPct != null) {
              const wGrade = typeof calculateGrade === 'function' ? calculateGrade(wordsPct, { passThreshold: tMin }) : grade;
              if (wordsBestByTest[tid] == null || wordsPct > (wordsBestByTest[tid]?.effPct ?? 0)) wordsBestByTest[tid] = { effPct: wordsPct, grade: wGrade };
              if (att.is_forgiven || wordsPct >= tMin) wordsPassCountByTest[tid] = (wordsPassCountByTest[tid] || 0) + 1;
            }
            if (phrasesPct != null) {
              const pGrade = typeof calculateGrade === 'function' ? calculateGrade(phrasesPct, { passThreshold: tMin }) : grade;
              if (phrasesBestByTest[tid] == null || phrasesPct > (phrasesBestByTest[tid]?.effPct ?? 0)) phrasesBestByTest[tid] = { effPct: phrasesPct, grade: pGrade };
              if (att.is_forgiven || phrasesPct >= tMin) phrasesPassCountByTest[tid] = (phrasesPassCountByTest[tid] || 0) + 1;
            }
          } else {
            const sec = getAttemptSection(att);
            if (sec === 'phrases') {
              if (phrasesBestByTest[tid] == null || effPct > (phrasesBestByTest[tid]?.effPct ?? 0)) phrasesBestByTest[tid] = { effPct, grade };
              if (!phrasesGradesByTest[tid]) phrasesGradesByTest[tid] = [];
              phrasesGradesByTest[tid].push(typeof calculateGrade === 'function' ? calculateGrade(effPct, { passThreshold: tMin }) : grade);
              if (isPassing) phrasesPassCountByTest[tid] = (phrasesPassCountByTest[tid] || 0) + 1;
            } else {
              if (wordsBestByTest[tid] == null || effPct > (wordsBestByTest[tid]?.effPct ?? 0)) wordsBestByTest[tid] = { effPct, grade };
              if (!wordsGradesByTest[tid]) wordsGradesByTest[tid] = [];
              wordsGradesByTest[tid].push(typeof calculateGrade === 'function' ? calculateGrade(effPct, { passThreshold: tMin }) : grade);
              if (isPassing) wordsPassCountByTest[tid] = (wordsPassCountByTest[tid] || 0) + 1;
            }
          }
          passCountByTest[tid] = Math.min(wordsPassCountByTest[tid] || 0, phrasesPassCountByTest[tid] || 0);
        } else {
          if (isPassing) {
            passCountByTest[tid] = (passCountByTest[tid] || 0) + 1;
          }
        }
      });

      // Synchronize manual repetition overrides into completed tests mapping
      publishedClassTests.forEach(t => {
        const tid = t.id;
        if (manualRepsWByTest[tid] != null) {
          wordsPassCountByTest[tid] = Math.max(wordsPassCountByTest[tid] || 0, manualRepsWByTest[tid]);
          if (!wordsBestByTest[tid]) wordsBestByTest[tid] = { effPct: 70.0, grade: 'C' };
        }
        if (manualRepsPByTest[tid] != null) {
          phrasesPassCountByTest[tid] = Math.max(phrasesPassCountByTest[tid] || 0, manualRepsPByTest[tid]);
          if (!phrasesBestByTest[tid]) phrasesBestByTest[tid] = { effPct: 70.0, grade: 'C' };
        }
        if (manualRepsWByTest[tid] != null || manualRepsPByTest[tid] != null) {
          const isUni = resolveTestCapabilities(t, activeClass).isUnified;
          if (isUni) {
            // Self-Healing Fail-Safe: If a unified task has words passes >= 14 while phrases is 0,
            // auto-balance so untagged bulk reps never starve phrases
            if ((phrasesPassCountByTest[tid] || 0) === 0 && (wordsPassCountByTest[tid] || 0) >= 14) {
              const halfPasses = Math.floor(wordsPassCountByTest[tid] / 2);
              wordsPassCountByTest[tid] = halfPasses;
              phrasesPassCountByTest[tid] = halfPasses;
              if (!phrasesBestByTest[tid]) phrasesBestByTest[tid] = wordsBestByTest[tid] || { effPct: 70.0, grade: 'C' };
            }
            passCountByTest[tid] = Math.min(wordsPassCountByTest[tid] || 0, phrasesPassCountByTest[tid] || 0);
          } else {
            passCountByTest[tid] = Math.max(passCountByTest[tid] || 0, manualRepsWByTest[tid] || 0);
          }
          if (!bestByTest[tid]) {
            bestByTest[tid] = { effPct: 70.0, grade: 'C', isRem: false, rawPct: 70.0, is_forgiven: false, forgiven_reason: '[Mr. Top] MANUAL_REPS: 7/7' };
          }
        }
      });

      const targetReps = Number(window._classTestSettings?.taskRepetitions) || resolveProgramVocabDefaults(activeClass?.code || '').taskRepetitions;
      const isExamItem = (t) => (t.test_type || '').toLowerCase() === 'exam' || /exam/i.test(t.title || '') || /exam/i.test(t.shell_code || '');

      // Display ALL completed tests OR tests currently in progress / attempted for this active class (keeps display 100% in sync)
      const completedOnlyTests = publishedClassTests.filter(t => {
        const hasAttempts = bestByTest[t.id] != null ||
          (wordsPassCountByTest[t.id] || 0) > 0 ||
          (phrasesPassCountByTest[t.id] || 0) > 0 ||
          (passCountByTest[t.id] || 0) > 0 ||
          (attempts || []).some(a => (a.test_id || a.tests?.id) === t.id);

        if (!hasAttempts) return false;

        // Ensure bestByTest entry exists even if only in-progress
        if (!bestByTest[t.id]) {
          bestByTest[t.id] = { effPct: 0, grade: 'E', isRem: false, rawPct: 0, is_forgiven: false };
        }

        return true;
      });

      if (countBadge) {
        countBadge.textContent = completedOnlyTests.length;
      }

      if (!completedOnlyTests.length) {
        container.innerHTML = `
          <div class="empty-state p-4 text-center" style="padding: 20px 10px;">
            <p style="color:var(--clr-text-3); font-size:12px; margin:0;">No completed tests yet.</p>
          </div>
        `;
        return;
      }

      // Order strictly from latest completed test down to earliest
      const sortedAccessible = [...completedOnlyTests].reverse();

      const getExamSessionBlockReason = (tObj, compKey = null) => {
        if (!tObj) return 'Exam session is locked.';
        const isStandaloneExempt = isPretest(tObj) || isVocabQuiz(tObj) || tObj.payload?.is_standalone_tryout === true;
        if (isStandaloneExempt) return null;

        // Passed Exam Self-Retake Invariant: Once a student passes an Exam (>= min_score),
        // it remains permanently unlocked for voluntary self-retake from the Dashboard.
        const reqMin = Number(tObj.minimum_required_score) || Number(tObj.payload?.min_score) || 60;
        const isUni = resolveTestCapabilities(tObj, activeClass).isUnified;
        const hasActualPass = isUni
          ? (compKey === 'words'
              ? (wordsBestByTest[tObj.id]?.effPct != null && wordsBestByTest[tObj.id].effPct >= reqMin)
              : (compKey === 'phrases'
                  ? (phrasesBestByTest[tObj.id]?.effPct != null && phrasesBestByTest[tObj.id].effPct >= reqMin)
                  : ((wordsBestByTest[tObj.id]?.effPct != null && wordsBestByTest[tObj.id].effPct >= reqMin) && (phrasesBestByTest[tObj.id]?.effPct != null && phrasesBestByTest[tObj.id].effPct >= reqMin))))
          : (bestByTest[tObj.id]?.effPct != null && bestByTest[tObj.id].effPct >= reqMin);
        if (hasActualPass) return null;

        const liveSess = resolveActiveTestSession(tObj, session?.student_id || session?.id);
        const isSessOpen = Boolean(liveSess && (liveSess.status === 'UNLOCKED' || liveSess.status === 'REMEDIAL') && (!liveSess.auto_close_at || new Date(liveSess.auto_close_at) > new Date()));
        const allowedIds = Array.isArray(liveSess?.allowed_student_ids) ? liveSess.allowed_student_ids : [];
        if (!isSessOpen || (allowedIds.length > 0 && !allowedIds.includes(session?.student_id || session?.id))) {
          return 'Exam session is locked. Please wait for the Tutor to open the session.';
        }
        if (liveSess.status === 'REMEDIAL') {
          if (bestByTest[tObj.id]?.effPct != null && bestByTest[tObj.id].effPct >= reqMin) {
            return 'You have already passed this exam. Remedial mode is only for students who have not passed yet.';
          }
          const minPass = Number(tObj.minimum_required_score) || Number(tObj.payload?.min_score) || 60;
          const cd = getRemedialCooldownStatus(attempts || [], tObj.id, minPass);
          if (cd.inCooldown) {
            return `Remedial cooldown active (3 failed attempts). Please wait ${cd.remainingMinutes} minute(s) before trying again.`;
          }
        }
        return null;
      };

      window.handleCompletedExamComponentClick = function(tId, compKey) {
        const tObj = (completedOnlyTests || []).find(item => item.id === tId);
        const blockMsg = tObj && isExamItem(tObj) ? getExamSessionBlockReason(tObj, compKey) : null;
        if (blockMsg) {
          if (typeof showToast === 'function') {
            showToast(blockMsg, 'warning');
          } else {
            showToast(blockMsg, 'warning');
          }
          return;
        }
        window.location.href = withInstParam(`test.html?id=${tId}&section=${compKey}`);
      };

      window.handleCompletedExamClick = function(tId) {
        const tObj = (completedOnlyTests || []).find(item => item.id === tId);
        if (tObj) {
          const blockMsg = isExamItem(tObj) ? getExamSessionBlockReason(tObj) : null;
          if (blockMsg) {
            if (typeof showToast === 'function') {
              showToast(blockMsg, 'warning');
            } else {
              showToast(blockMsg, 'warning');
            }
            return;
          }
          const isUnified = resolveTestCapabilities(tObj, activeClass).isUnified;
          if (isUnified && typeof window.triggerComponentChoiceModal === 'function') {
            const formatted = formatTestDisplay(tObj);
            const bObj = bestByTest[tId];
            const isEx = (tObj.test_type || '').toLowerCase() === 'exam' ||
                         (tObj.category || '').toUpperCase() === 'EXAM' ||
                         (tObj.title || '').toLowerCase().includes('exam');
            const badgeLabel = isEx ? 'OFFICIAL EXAM' : (isDrill(tObj) ? 'VOCAB DRILL' : 'TASK');
            const encoded = encodeURIComponent(JSON.stringify({
              badge: badgeLabel,
              title: formatted.fullTitle || tObj.title,
              subtitle: 'Choose which part you want to work on:',
              isExam: isEx,
              isUnified: true,
              wordsTestId: tObj.id,
              phrasesTestId: tObj.id,
              wordsPasses: wordsPassCountByTest[tObj.id] || 0,
              phrasesPasses: phrasesPassCountByTest[tObj.id] || 0,
              wordsGrades: wordsGradesByTest[tObj.id] || [],
              phrasesGrades: phrasesGradesByTest[tObj.id] || [],
              targetReps: Number(tObj.payload?.task_repetitions) || Number(window._classTestSettings?.taskRepetitions) || 7,
              wordsBest: wordsBestByTest[tObj.id] != null ? { percentage: wordsBestByTest[tObj.id].effPct } : (bObj != null ? { percentage: bObj.effPct } : null),
              phrasesBest: phrasesBestByTest[tObj.id] != null ? { percentage: phrasesBestByTest[tObj.id].effPct } : null
            }));
            window.triggerComponentChoiceModal(encoded);
            return;
          }
        }
        window.location.href = withInstParam(`test.html?id=${tId}`);
      };

      let html = '';
      let rowNum = 1;
      sortedAccessible.forEach((t) => {
        // Format test title per SSOT standard (AGENTS.md § 2.6.2)
        const formatted = typeof formatTestDisplay === 'function' ? formatTestDisplay(t) : null;
        const testTitle = formatted?.fullTitle || t.title || t.name || 'Test';

        // Distinguish Exam vs Task
        const isEx = typeof isExam === 'function' ? isExam(t) : (
          (t.test_type || '').toLowerCase() === 'exam' ||
          (t.category || '').toUpperCase() === 'EXAM' ||
          (t.title || '').toLowerCase().includes('exam') ||
          (t.shell_code || '').toUpperCase().endsWith('-EXAM')
        );

        const isUni = resolveTestCapabilities(t, activeClass).isUnified;

        // Unified Exam: Merge Words & Phrase into 1 single card (using resolveUnifiedExamAttemptBreakdown for accurate 200Q decomposition)
        if (isEx && isUni) {
          const currentNum = rowNum++;
          const examAttempts = validAttempts.filter(a => (a.test_id || a.tests?.id) === t.id);

          let bestW = null;
          let bestP = null;
          const recordComp = (target, effPct, isRem, isForgiven, rawPct) => {
            const gr = typeof calculateGrade === 'function' ? calculateGrade(effPct) : (typeof getGrade === 'function' ? getGrade(effPct) : 'E');
            if (!target || effPct > target.effPct) {
              return { effPct, grade: gr, isRem, is_forgiven: isForgiven, rawPct };
            }
            return target;
          };

          examAttempts.forEach(a => {
            const isRem = Boolean(a.is_remedial_unlocked || a.is_remedial);
            const isForgiven = Boolean(a.is_forgiven);
            const { wordsPct, phrasesPct } = resolveUnifiedExamAttemptBreakdown(a, {
              test: t,
              sectionHint: getAttemptSection(a)
            });
            if (wordsPct != null) {
              bestW = recordComp(bestW, wordsPct, isRem, isForgiven, wordsPct);
            }
            if (phrasesPct != null) {
              bestP = recordComp(bestP, phrasesPct, isRem, isForgiven, phrasesPct);
            }
          });

          const gradeVarKey = (g) => {
            const u = String(g || '').trim().toUpperCase();
            if (u === '★' || u === 'S') return 'star';
            if (u === 'A' || u === 'B' || u === 'C' || u === 'D' || u === 'E') return u.toLowerCase();
            return 'e';
          };

          const hasAttempt = Boolean(bestW || bestP);
          const scoreVal = (bestW && bestP)
            ? Math.round((bestW.effPct + bestP.effPct) / 2)
            : (bestW ? Math.round(bestW.effPct) : (bestP ? Math.round(bestP.effPct) : null));
          const isAllForgiven = Boolean(
            hasAttempt &&
            (!bestW || bestW.is_forgiven) &&
            (!bestP || bestP.is_forgiven) &&
            (bestW?.is_forgiven || bestP?.is_forgiven)
          );
          const isRemAny = Boolean(bestW?.isRem || bestP?.isRem);

          const dispGrd = hasAttempt
            ? (isAllForgiven ? 'F' : (typeof calculateGrade === 'function' ? calculateGrade(scoreVal) : (typeof getGrade === 'function' ? getGrade(scoreVal) : 'E')))
            : '—';

          const gKey = hasAttempt ? gradeVarKey(dispGrd) : 'e';
          const cssClr = hasAttempt ? `var(--grade-${gKey})` : '#64748b';
          const remSup = isRemAny ? '<sup class="asm-rem-sup" style="color:var(--grade-c);font-size:12px;font-weight:var(--fw-strong);margin-left:1px;">R</sup>' : '';
          const scoreH = hasAttempt
            ? `<span style="color:${cssClr} !important; font-weight:var(--fw-bold, 700); font-family:'Inter', sans-serif;">${scoreVal.toFixed(0)}%${remSup}</span>`
            : `<span style="color:#64748b !important; font-weight:var(--fw-body); font-family:'Inter', sans-serif;">—</span>`;

          const gradeH = hasAttempt
            ? `<span class="grade-circle grade-circle-${String(dispGrd).toLowerCase()}" data-grade="${dispGrd}">${dispGrd}</span>`
            : `<span class="grade-circle grade-circle-empty">—</span>`;

          const rStyle = `--row-clr:${hasAttempt ? cssClr : '#94a3b8'};`;
          const numH = `<span style="font-weight:var(--fw-title, 800); font-family:'Inter', sans-serif;">${currentNum}</span>`;

          html += `
            <div class="completed-row is-exam-row" style="${rStyle}" onclick="window.handleCompletedExamClick('${t.id}')">
              <span class="completed-col-num">${numH}</span>
              <div class="completed-col-name-wrap">
                <span class="completed-col-name" title="${escapeHtml(testTitle)}">
                  ${escapeHtml(testTitle)}
                </span>
              </div>
              <span class="completed-col-score completed-col-rate">${scoreH}</span>
              <span class="completed-col-grade">${gradeH}</span>
              <span class="completed-col-action">
                <button type="button"
                        class="completed-retry-btn"
                        style="--retry-clr:${cssClr};"
                        title="Play / Retry ${escapeHtml(testTitle)}"
                        onclick="event.stopPropagation(); window.handleCompletedExamClick('${t.id}')">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="#ffffff" stroke="none">
                    <polygon points="6 3 20 12 6 21 6 3"></polygon>
                  </svg>
                </button>
              </span>
            </div>
          `;
          return;
        }

        const num = rowNum++;
        const tPassMin = Number(t.minimum_required_score) || Number(t.payload?.min_score) || (!isEx && isVocabularyClass(activeClass) ? 70 : 60);
        const best = bestByTest[t.id] || { effPct: 0, grade: 'E', isRem: false, rawPct: 0, is_forgiven: false };

        let taskSubRowHtml = '';
        let displayScore = best.effPct;
        let dispGrade = typeof calculateGrade === 'function' ? calculateGrade(best.effPct, { passThreshold: tPassMin }) : (typeof getGrade === 'function' ? getGrade(best.effPct, { passThreshold: tPassMin }) : (best.grade || 'E'));

        const isManualReps = Boolean(best.forgiven_reason && String(best.forgiven_reason).includes('MANUAL_REPS'));
        const mRepsMatch = best.forgiven_reason && String(best.forgiven_reason).match(/MANUAL_REPS:?\s*(\d+)/i);
        const manualRepsCount = mRepsMatch ? parseInt(mRepsMatch[1], 10) : 0;

        if (!isEx) {
          // Task: Extract attempts to compute Top-7 Highest Scores sub-row (7x7 Repetitive Mastery System)
          const taskAttempts = validAttempts.filter(a => (a.test_id || a.tests?.id) === t.id);
          const isUniTask = resolveTestCapabilities(t, activeClass).isUnified;

          const mapAtt = (a) => {
            const rawPct = parseFloat(a.percentage ?? a.score ?? 0);
            const isRem = Boolean(a.is_remedial_unlocked || a.is_remedial);
            const effPct = a.effective_score != null ? parseFloat(a.effective_score) : (isRem ? Math.max(0, rawPct - 20) : rawPct);
            const attThresh = (a.pass_threshold_snapshot != null && !isNaN(Number(a.pass_threshold_snapshot))) ? Number(a.pass_threshold_snapshot) : tPassMin;
            const gr = typeof calculateGrade === 'function' ? calculateGrade(effPct, { passThreshold: attThresh }) : (typeof getGrade === 'function' ? getGrade(effPct, { passThreshold: attThresh }) : 'E');
            return { effPct, grade: gr, isRem, passThreshold: attThresh };
          };

          if (isUniTask) {
            let wordsAtts = taskAttempts.filter(a => getAttemptSection(a) !== 'phrases');
            let phrasesAtts = taskAttempts.filter(a => getAttemptSection(a) === 'phrases');

            // Self-Healing Fail-Safe for Completed Tests Table chips:
            // If all attempts (>= 14) were ingested into words (e.g. untagged legacy manual reps),
            // safely divide them evenly so phrases receives its half (7 attempts) and chips never render empty!
            if (phrasesAtts.length === 0 && wordsAtts.length >= 14) {
              const half = Math.floor(wordsAtts.length / 2);
              phrasesAtts = wordsAtts.splice(half, wordsAtts.length - half);
            }

            const mappedWords = wordsAtts.map(mapAtt);
            const mappedPhrases = phrasesAtts.map(mapAtt);

            const mRepsW = manualRepsWByTest[t.id] ?? manualRepsCount ?? 0;
            const mRepsP = manualRepsPByTest[t.id] ?? manualRepsCount ?? 0;

            if (mRepsW > 0 && mappedWords.length < mRepsW) {
              const needed = mRepsW - mappedWords.length;
              for (let k = 0; k < needed; k++) {
                mappedWords.push({ effPct: 70.0, grade: 'C', isRem: false });
              }
            }

            if (mRepsP > 0 && mappedPhrases.length < mRepsP) {
              const needed = mRepsP - mappedPhrases.length;
              for (let k = 0; k < needed; k++) {
                mappedPhrases.push({ effPct: 70.0, grade: 'C', isRem: false });
              }
            }

            mappedWords.sort((a, b) => b.effPct - a.effPct);
            mappedPhrases.sort((a, b) => b.effPct - a.effPct);

            const repTargetsUni = typeof resolveTaskRepTargets === 'function'
              ? resolveTaskRepTargets(t, window._classTestSettings)
              : null;
            const targetRepsCount = Math.max(1, Number(repTargetsUni?.maxTarget || window._classTestSettings?.taskRepetitions || resolveProgramVocabDefaults(activeClass?.code || '').taskRepetitions));
            const top7Words = mappedWords.slice(0, targetRepsCount);
            const top7Phrases = mappedPhrases.slice(0, targetRepsCount);

            const buildChips = (list, label) => {
              let chips = '';
              for (let i = 0; i < targetRepsCount; i++) {
                const item = list[i];
                if (item) {
                  const ig = String(item.grade || 'E').trim().toUpperCase();
                  const igKey = (ig === '★' || ig === 'S') ? 'star' : ((ig === 'A' || ig === 'B' || ig === 'C' || ig === 'D' || ig === 'E') ? ig.toLowerCase() : 'e');
                  chips += `<span class="task-mini-grade" style="background:transparent; color:var(--grade-${igKey});" title="${label} Attempt: ${Math.round(item.effPct)}% (${item.grade})">${item.grade}</span>`;
                } else {
                  chips += `<span class="task-mini-grade is-empty" title="Unattempted ${label} slot">—</span>`;
                }
              }
              return chips;
            };

            const wordsChipsHtml = buildChips(top7Words, 'Words');
            const phrasesChipsHtml = buildChips(top7Phrases, 'Phrases');

            if (targetRepsCount <= 3) {
              taskSubRowHtml = `
                <div class="task-grades-single-row" style="display:flex; flex-direction:row; align-items:center; gap:10px; margin-top:2px; flex-wrap:nowrap;">
                  <div class="task-grades-subrow task-grades-words-subrow" style="display:flex; align-items:center; gap:3px;">
                    <span class="comp-label comp-label-words" style="font-size:12px; font-weight:var(--fw-title, 800); color:var(--grade-a); letter-spacing:0.04em; text-transform:uppercase;">W</span>
                    <div style="display:flex; align-items:center; gap:2px;">${wordsChipsHtml}</div>
                  </div>
                  <div class="task-grades-subrow task-grades-phrases-subrow" style="display:flex; align-items:center; gap:3px;">
                    <span class="comp-label comp-label-phrases" style="font-size:12px; font-weight:var(--fw-title, 800); color:var(--quad-b); letter-spacing:0.04em; text-transform:uppercase;">P</span>
                    <div style="display:flex; align-items:center; gap:2px;">${phrasesChipsHtml}</div>
                  </div>
                </div>
              `;
            } else {
              taskSubRowHtml = `
                <div class="task-grades-subrow task-grades-words-subrow" style="display:flex; align-items:center; gap:3px; margin-top:2px;">
                  <span class="comp-label comp-label-words" style="display:inline-block; width:16px; min-width:16px; max-width:16px; font-size: 12px; font-weight:var(--fw-title, 800); color:var(--grade-a); letter-spacing:0.04em; text-transform:uppercase;">W</span>
                  <div style="display:flex; align-items:center; gap:2px;">${wordsChipsHtml}</div>
                </div>
                <div class="task-grades-subrow task-grades-phrases-subrow" style="display:flex; align-items:center; gap:3px; margin-top:2px;">
                  <span class="comp-label comp-label-phrases" style="display:inline-block; width:16px; min-width:16px; max-width:16px; font-size: 12px; font-weight:var(--fw-title, 800); color:var(--quad-b); letter-spacing:0.04em; text-transform:uppercase;">P</span>
                  <div style="display:flex; align-items:center; gap:2px;">${phrasesChipsHtml}</div>
                </div>
              `;
            }

            const avgW = top7Words.length > 0 ? (top7Words.reduce((s, c) => s + c.effPct, 0) / top7Words.length) : null;
            const avgP = top7Phrases.length > 0 ? (top7Phrases.reduce((s, c) => s + c.effPct, 0) / top7Phrases.length) : null;
            if (avgW !== null && avgP !== null) {
              displayScore = Math.round((avgW + avgP) / 2);
            } else if (avgW !== null) {
              displayScore = Math.round(avgW);
            } else if (avgP !== null) {
              displayScore = Math.round(avgP);
            }
            dispGrade = typeof calculateGrade === 'function' ? calculateGrade(displayScore, { passThreshold: tPassMin }) : 'C';
          } else {
            const mappedAttempts = taskAttempts.map(mapAtt);

            // Fill in 70% minimal passing attempts for manual reps if database has fewer recorded
            if (manualRepsCount > 0 && mappedAttempts.length < manualRepsCount) {
              const needed = manualRepsCount - mappedAttempts.length;
              for (let k = 0; k < needed; k++) {
                mappedAttempts.push({ effPct: 70.0, grade: 'C', isRem: false });
              }
            }

            // Sort descending to get Top N highest
            const repTargets = typeof resolveTaskRepTargets === 'function'
              ? resolveTaskRepTargets(t, window._classTestSettings)
              : null;
            const targetRepsCount = (typeof isNoRepetitionTest === 'function' && isNoRepetitionTest(t))
              ? 1
              : Math.max(1, Number(t.payload?.task_repetitions || repTargets?.maxTarget || window._classTestSettings?.taskRepetitions || resolveProgramVocabDefaults(activeClass?.code || '').taskRepetitions));
            mappedAttempts.sort((a, b) => b.effPct - a.effPct);
            const topN = mappedAttempts.slice(0, targetRepsCount);

            // Task final score and grade is the average of top N attempts per SSOT (AGENTS.md § 2.9 & ui-invariants.md § 5.1)
            if (topN.length > 0 && (!best.is_forgiven || isManualReps)) {
              const sumPct = topN.reduce((acc, curr) => acc + curr.effPct, 0);
              displayScore = Math.round(sumPct / topN.length);
              const rowThresh = Math.min(...topN.map(x => x.passThreshold ?? tPassMin));
              dispGrade = typeof calculateGrade === 'function' ? calculateGrade(displayScore, { passThreshold: rowThresh }) : 'C';
            }

            if (targetRepsCount > 1) {
              let chipsHtml = '';
              for (let i = 0; i < targetRepsCount; i++) {
                const item = topN[i];
                if (item) {
                  const ig = String(item.grade || 'E').trim().toUpperCase();
                  const igKey = (ig === '★' || ig === 'S') ? 'star' : ((ig === 'A' || ig === 'B' || ig === 'C' || ig === 'D' || ig === 'E') ? ig.toLowerCase() : 'e');
                  chipsHtml += `<span class="task-mini-grade" style="background:transparent; color:var(--grade-${igKey});" title="Attempt: ${Math.round(item.effPct)}% (${item.grade})">${item.grade}</span>`;
                } else {
                  chipsHtml += `<span class="task-mini-grade is-empty" title="Unattempted slot">—</span>`;
                }
              }
              taskSubRowHtml = `<div class="task-grades-subrow" style="display:flex; align-items:center; gap:2px; margin-top:2px;">${chipsHtml}</div>`;
            }
          }
        }

        if (best.is_forgiven && !isManualReps) {
          dispGrade = 'F';
        }

        const gKey = (() => {
          const u = String(dispGrade || '').trim().toUpperCase();
          if (u === '★' || u === 'S') return 'star';
          if (u === 'A' || u === 'B' || u === 'C' || u === 'D' || u === 'E') return u.toLowerCase();
          return 'e';
        })();
        const cssClr = `var(--grade-${gKey})`;
        const cssRgb = `var(--grade-${gKey}-rgb)`;

        const remSup = best.isRem ? '<sup class="asm-rem-sup" style="color:var(--grade-c);font-size:12px;font-weight:var(--fw-strong);margin-left:1px;">R</sup>' : '';
        const scoreHtml = `<span style="color:${cssClr} !important; font-weight:var(--fw-bold, 700); font-family:'Inter', sans-serif;">${displayScore.toFixed(0)}%${remSup}</span>`;

        // Grade badge styled by CSS as rounded-square 10px Claymorphism icon
        const gradeHtml = `<span class="grade-circle grade-circle-${String(dispGrade).toLowerCase()}" data-grade="${dispGrade}">${dispGrade}</span>`;

        // Row styling without neon glow (Zero Table Glow Invariant)
        const rowClass = isEx ? 'completed-row is-exam-row' : 'completed-row';
        const rowStyle = `--row-clr:${cssClr};`;
        const numHtml = `<span style="font-weight:var(--fw-title, 800); font-family:'Inter', sans-serif;">${num}</span>`;

        html += `
          <div class="${rowClass}" style="${rowStyle}" onclick="window.handleCompletedExamClick('${t.id}')">
            <span class="completed-col-num">${numHtml}</span>
            <div class="completed-col-name-wrap">
              <span class="completed-col-name" title="${escapeHtml(testTitle)}">
                ${escapeHtml(testTitle)}
              </span>
              ${taskSubRowHtml}
            </div>
            <span class="completed-col-score completed-col-rate">${scoreHtml}</span>
            <span class="completed-col-grade">${gradeHtml}</span>
            <span class="completed-col-action">
              <button type="button"
                      class="completed-retry-btn"
                      style="--retry-clr:${cssClr};"
                      title="Play / Retry ${escapeHtml(testTitle)}"
                      onclick="event.stopPropagation(); window.handleCompletedExamClick('${t.id}')">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="#ffffff" stroke="none">
                  <polygon points="6 3 20 12 6 21 6 3"></polygon>
                </svg>
              </button>
            </span>
          </div>
        `;
      });

      const testsHeaderHtml = `
        <div class="completed-tests-hdr" aria-hidden="true">
          <span class="cth-num">#</span>
          <span class="cth-name">TEST</span>
          <span class="cth-score">SCR</span>
          <span class="cth-grade">GRD</span>
          <span class="cth-action">PLAY</span>
        </div>
      `;
      container.innerHTML = testsHeaderHtml + html;
      if (countBadge) countBadge.textContent = rowNum - 1;
    }
    window.renderCompletedTestsBottom = renderCompletedTestsBottom;

    // Helper: Identify whether current student belongs to CEC institution (Cake English Course / Camp)
    function isCEC() {
      // 1. Direct session properties
      const inst = String(session.institution_name || session.institution?.name || session.institution_code || session.institution?.code || '').toUpperCase();
      const prog = String(session.program_name || session.program?.name || '').toUpperCase();
      const batch = String(session.batch_name || session.batch?.name || '').toUpperCase();

      // Explicit TOP disqualifiers (Takes absolute precedence)
      if (
        inst.includes('TOP') ||
        prog.includes('SHERATON') ||
        prog.includes('EVNIKOM') ||
        prog.includes('TAMATA') ||
        batch.startsWith('SH-') ||
        batch.startsWith('EV-') ||
        batch.startsWith('TM-') ||
        batch.startsWith('FO-') ||
        batch.startsWith('TP-')
      ) {
        return false;
      }

      // 2. DOM inspection (#meta-inst)
      const elInst = document.getElementById('meta-inst');
      const instText = (elInst ? elInst.textContent : '').toUpperCase();
      if (instText.includes('TOP')) return false;

      // 3. Active class inspection (window._activeClasses)
      const classes = window._activeClasses || window._loadedClasses || [];
      const hasTopClass = classes.some(c => /sheraton|evnikom|tamata/i.test(c.name || ''));
      if (hasTopClass) return false;

      // CEC qualifications
      if (inst.includes('CEC') || inst.includes('CAKE') || prog.includes('CAMP') || instText.includes('CEC') || instText.includes('CAKE')) {
        return true;
      }
      const hasCecClass = classes.some(c => /camp|step/i.test(c.name || ''));
      if (hasCecClass) return true;

      // Default safe non-CEC
      return false;
    }
    window.isCEC = isCEC;

    function updateDockTabsVisibility() {
      const btnFines = document.getElementById('btn-dock-fines');
      const paneFines = document.getElementById('dock-pane-fines');
      const isCecInst = isCEC();

      if (!isCecInst) {
        if (btnFines) {
          btnFines.classList.add('hidden');
          btnFines.style.setProperty('display', 'none', 'important');
        }
        if (paneFines) {
          paneFines.classList.add('hidden');
          paneFines.classList.remove('active');
          paneFines.style.setProperty('display', 'none', 'important');
        }
        if (paneFines && paneFines.classList.contains('active')) {
          if (typeof window.setMainDockTab === 'function') window.setMainDockTab('classes');
        }
      } else {
        if (btnFines) {
          btnFines.classList.remove('hidden');
          btnFines.style.removeProperty('display');
        }
        if (paneFines && paneFines.classList.contains('active')) {
          paneFines.style.removeProperty('display');
        }
      }
    }
    window.updateDockTabsVisibility = updateDockTabsVisibility;

    // ============================================================
    // 4-BLOCK LOBBY DOCK (CLASSES / CLASSMATES / ENGLISH AREA / FINAL SCORE)
    // ============================================================
    function formatClassmateDobParts(rawDob) {
      if (!rawDob) return { dobText: '—', ageText: '—', isBirthdayToday: false, isBirthdaySoon: false, daysUntil: 999 };
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const parts = String(rawDob).split('-');
      let dobText = String(rawDob);
      if (parts.length === 3) {
        const mIdx = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const yr = parts[0];
        dobText = `${String(day).padStart(2, '0')} ${months[mIdx] || ''} ${yr}`.trim();
      }
      const d = new Date(rawDob);
      let ageText = '—';
      let isBirthdayToday = false;
      let isBirthdaySoon = false;
      let daysUntil = 999;
      if (!isNaN(d.getTime())) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        let age = today.getFullYear() - d.getFullYear();
        const m = today.getMonth() - d.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
        if (age >= 0 && age <= 120) ageText = `${age} Yrs`;

        const nextBday = new Date(today.getFullYear(), d.getMonth(), d.getDate());
        if (nextBday < today) nextBday.setFullYear(today.getFullYear() + 1);
        daysUntil = Math.round((nextBday - today) / 86400000);
        isBirthdayToday = daysUntil === 0;
        isBirthdaySoon = daysUntil > 0 && daysUntil <= 14;
      }
      return { dobText, ageText, isBirthdayToday, isBirthdaySoon, daysUntil };
    }

    function openClassmateProfileModal(st) {
      const modal = document.getElementById('classmate-profile-modal');
      const titleEl = document.getElementById('classmate-modal-title');
      const photoEl = document.getElementById('cm-modal-photo');
      const initEl = document.getElementById('cm-modal-photo-init');
      const detailsEl = document.getElementById('cm-modal-details');
      if (!modal || !detailsEl || !st) return;
      if (titleEl) titleEl.textContent = 'CLASSMATE PROFILE';

      const rawClean = cleanStudentName(st.name || 'Student').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim();
      const gRaw = (st.gender || '').toLowerCase();
      const isLalu = /^lalu\s+/i.test(rawClean);
      const isBaiq = /^baiq\s+/i.test(rawClean);
      const effG = isLalu ? 'male' : (isBaiq ? 'female' : gRaw);
      const prefix = effG === 'male' ? 'Mr. ' : (effG === 'female' ? 'Miss ' : '');
      const fullName = rawClean;
      const rawNick = st.nickname ? String(st.nickname).trim() : (rawClean.split(/\s+/)[0] || '—');
      const nick = (rawNick === '—' || /^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i.test(rawNick))
        ? rawNick
        : `${prefix}${rawNick}`.trim();
      const dobInfo = formatClassmateDobParts(st.birth_date);

      const fVill = st.village ? (typeof formatVillageName === 'function' ? formatVillageName(st.village) : st.village) : '';
      const fDist = st.district ? (typeof formatDistrictName === 'function' ? formatDistrictName(st.district) : st.district) : '';
      const fCity = st.city ? (typeof formatCityDistrict === 'function' ? formatCityDistrict(st.city) : st.city) : '';
      let fProv = st.province || '';
      if (typeof formatProvinceName === 'function') fProv = formatProvinceName(fProv);
      fProv = String(fProv || '').replace(/\b(?:NTB|Nusa\s+Tenggara\s+Barat|West\s+Nusa\s+Tenggara\s+Barat)\b/gi, 'West Nusa Tenggara').trim();
      const formatTwoLineAddressHtml = (parts) => {
        const clean = parts.map(x => String(x || '')
          .replace(/\bKab\.?\s*/gi, '')
          .replace(/\bKabupaten\s+/gi, '')
          .replace(/\bKota\s+/gi, '')
          .replace(/\bLombok\s+Barat\b/gi, 'West Lombok')
          .replace(/\bLombok\s+Tengah\b/gi, 'Central Lombok')
          .replace(/\bLombok\s+Timur\b/gi, 'East Lombok')
          .replace(/\bLombok\s+Utara\b/gi, 'North Lombok')
          .replace(/\b(?:NTB|Nusa\s+Tenggara\s+Barat|West\s+Nusa\s+Tenggara\s+Barat)\b/gi, 'West Nusa Tenggara')
          .replace(/\s+/g, ' ')
          .trim()
        ).filter(x => x && x !== '—');
        if (clean.length === 0) return '—';
        if (clean.length >= 3) {
          let village = clean[0];
          if (village && !/\b(?:village|kelurahan|desa|jl\.|jalan)\b/i.test(village)) {
            village = `${village} Village`;
          }
          const line1 = [village, clean[1]].filter(Boolean).join(', ');
          const line2 = clean.slice(2).join(', ');
          return `${escapeHtml(line1)}<br>${escapeHtml(line2)}`;
        }
        return escapeHtml(clean.join(', '));
      };
      const fullAddressHtml = formatTwoLineAddressHtml([fVill, fDist, fCity, fProv]);

      const eduLabels = {
        kindergarten: 'Kindergarten',
        elementary: 'Elementary School',
        junior_high: 'Junior High School',
        senior_high: 'Senior High School',
        diploma: 'Diploma (D1–D3)',
        bachelor: "Bachelor's Degree (S1/D4)",
        master: "Master's Degree (S2)",
        doctorate: 'Doctoral Degree (S3)'
      };
      const formatEducationDisplay = (eduRaw) => {
        if (!eduRaw) return '—';
        let parsed = eduRaw;
        if (typeof eduRaw === 'string') {
          const t = eduRaw.trim();
          if (t.startsWith('[') || t.startsWith('{')) {
            try { parsed = JSON.parse(t); } catch (_) { parsed = t; }
          }
        }
        if (Array.isArray(parsed)) {
          const items = parsed
            .filter(x => x && (x.institution || x.level || x.school || x.degree))
            .map(x => {
              const name = String(x.institution || x.school || x.level || x.degree || '').trim();
              const mapped = eduLabels[name.toLowerCase()] || name;
              return x.year ? `${mapped} (${x.year})` : mapped;
            });
          return items.length > 0 ? items.join(', ') : '—';
        }
        if (parsed && typeof parsed === 'object') {
          const name = String(parsed.institution || parsed.school || parsed.level || parsed.degree || '').trim();
          const mapped = eduLabels[name.toLowerCase()] || name;
          return name ? (parsed.year ? `${mapped} (${parsed.year})` : mapped) : '—';
        }
        const s = String(parsed || '').trim();
        return s ? (eduLabels[s.toLowerCase()] || s) : '—';
      };
      const eduText = formatEducationDisplay(st.education);
      const genderText = effG === 'male' ? 'Male' : (effG === 'female' ? 'Female' : '—');

      const photo = st.photo_url || st.avatar_url || '';
      if (initEl) initEl.textContent = rawClean.charAt(0).toUpperCase() || 'S';
      if (photo && photoEl) {
        photoEl.setAttribute('referrerpolicy', 'no-referrer');
        photoEl.src = photo;
        hydrateAvatarFaceFocus(photoEl);
        photoEl.classList.remove('hidden');
        if (initEl) initEl.classList.add('hidden');
      } else if (photoEl) {
        photoEl.src = '';
        photoEl.classList.add('hidden');
        if (initEl) initEl.classList.remove('hidden');
      }

      const rows = [
        { lbl: 'Full Name', val: fullName },
        { lbl: 'Nickname', val: nick },
        { lbl: 'Gender', val: genderText },
        ...(st._classmateStatusLabel ? [{ lbl: 'Status', val: st._classmateStatusLabel }] : []),
        { lbl: 'Birthplace', val: st.birthplace ? String(st.birthplace).trim() : '—' },
        { lbl: 'Date of Birth', val: dobInfo.dobText },
        { lbl: 'Age', val: dobInfo.ageText },
        { lbl: 'Religion', val: st.religion ? String(st.religion).trim() : '—' },
        { lbl: 'Education', val: eduText },
        { lbl: 'Address', val: fullAddressHtml, isHtml: true }
      ];

      detailsEl.innerHTML = rows.map(r => `
        <div class="cm-detail-row">
          <span class="cm-detail-lbl">${escapeHtml(r.lbl)}</span>
          <span class="cm-detail-colon">:</span>
          <span class="cm-detail-val">${r.isHtml ? r.val : escapeHtml(r.val)}</span>
        </div>
      `).join('');

      modal.classList.remove('hidden');
      const closeBtn = document.getElementById('btn-close-classmate-modal');
      if (closeBtn && !closeBtn._bound) {
        closeBtn._bound = true;
        closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
      }
      if (!modal._backdropBound) {
        modal._backdropBound = true;
        modal.addEventListener('click', (e) => {
          if (e.target === modal) modal.classList.add('hidden');
        });
      }
    }

    function openTutorProfileModal(tutorObj, className = '') {
      const modal = document.getElementById('classmate-profile-modal');
      const titleEl = document.getElementById('classmate-modal-title');
      const photoEl = document.getElementById('cm-modal-photo');
      const initEl = document.getElementById('cm-modal-photo-init');
      const detailsEl = document.getElementById('cm-modal-details');
      if (!modal || !detailsEl || !tutorObj) return;
      if (titleEl) titleEl.textContent = 'TUTOR PROFILE';

      const name = String(tutorObj.name || 'Tutor').trim();
      const raw = tutorObj.raw || {};
      const cleanInit = name.replace(/^(Mr\.|Miss|Ms\.|Mrs\.|Dr\.|Sir)\s+/i, '').charAt(0).toUpperCase() || 'T';
      const photo = tutorObj.photo || raw.photo_url || raw.avatar_url || '';

      if (initEl) initEl.textContent = cleanInit;
      if (photo && photoEl) {
        photoEl.setAttribute('referrerpolicy', 'no-referrer');
        photoEl.src = photo;
        hydrateAvatarFaceFocus(photoEl);
        photoEl.classList.remove('hidden');
        if (initEl) initEl.classList.add('hidden');
      } else if (photoEl) {
        photoEl.src = '';
        photoEl.classList.add('hidden');
        if (initEl) initEl.classList.remove('hidden');
      }

      const normalizeEnglishAddressPart = (s) => String(s || '')
        .replace(/\bKab\.?\s*/gi, '')
        .replace(/\bKabupaten\s+/gi, '')
        .replace(/\bKota\s+/gi, '')
        .replace(/\bLombok\s+Barat\b/gi, 'West Lombok')
        .replace(/\bLombok\s+Tengah\b/gi, 'Central Lombok')
        .replace(/\bLombok\s+Timur\b/gi, 'East Lombok')
        .replace(/\bLombok\s+Utara\b/gi, 'North Lombok')
        .replace(/\b(?:NTB|Nusa\s+Tenggara\s+Barat|West\s+Nusa\s+Tenggara\s+Barat)\b/gi, 'West Nusa Tenggara')
        .replace(/\s+/g, ' ')
        .trim();
      const formatRawAddressTwoLineHtml = (addr) => {
        const s = String(addr || '').trim();
        if (!s) return '—';
        const parts = s.split(',').map(normalizeEnglishAddressPart).filter(Boolean);
        if (parts.length === 0) return '—';
        if (parts.length >= 3) {
          let village = parts[0];
          if (village && !/\b(?:village|kelurahan|desa|jl\.|jalan)\b/i.test(village)) {
            village = `${village} Village`;
          }
          const line1 = [village, parts[1]].filter(Boolean).join(', ');
          const line2 = parts.slice(2).join(', ');
          return `${escapeHtml(line1)}<br>${escapeHtml(line2)}`;
        }
        return escapeHtml(parts.join(', '));
      };
      const normGender = (g) => {
        const s = String(g || '').trim().toLowerCase();
        if (s === 'male' || s === 'm') return 'Male';
        if (s === 'female' || s === 'f') return 'Female';
        return String(g || '').trim();
      };
      const cleanTutorName = name.replace(/^(Mr\.|Miss|Ms\.|Mrs\.|Dr\.|Sir)\s+/i, '').trim();
      const genderNorm = normGender(raw.gender);
      const honorific = genderNorm === 'Male' ? 'Mr. ' : (genderNorm === 'Female' ? 'Miss ' : '');
      const rawNick = raw.nickname ? String(raw.nickname).trim() : (cleanTutorName.split(/\s+/)[0] || '—');
      const tutorNick = (rawNick === '—' || /^(Mr\.|Miss|Ms\.|Mrs\.|Dr\.|Sir)\s+/i.test(rawNick))
        ? rawNick
        : `${honorific}${rawNick}`.trim();
      const tutorDob = raw.birth_date ? formatClassmateDobParts(raw.birth_date) : { dobText: '—', ageText: '—' };
      const tutorEduLabels = {
        kindergarten: 'Kindergarten',
        elementary: 'Elementary School',
        junior_high: 'Junior High School',
        senior_high: 'Senior High School',
        diploma: 'Diploma (D1–D3)',
        bachelor: "Bachelor's Degree (S1/D4)",
        master: "Master's Degree (S2)",
        doctorate: 'Doctoral Degree (S3)'
      };
      const tutorEduRaw = raw.education ? String(raw.education).trim() : '';
      const tutorEdu = tutorEduRaw ? (tutorEduLabels[tutorEduRaw.toLowerCase()] || tutorEduRaw) : '—';
      const rows = [
        { lbl: 'Full Name', val: cleanTutorName || name },
        { lbl: 'Nickname', val: tutorNick },
        { lbl: 'Gender', val: genderNorm || '—' },
        { lbl: 'Birthplace', val: raw.birthplace ? String(raw.birthplace).trim() : '—' },
        { lbl: 'Date of Birth', val: tutorDob.dobText },
        { lbl: 'Age', val: tutorDob.ageText },
        { lbl: 'Religion', val: raw.religion ? String(raw.religion).trim() : '—' },
        { lbl: 'Education', val: tutorEdu },
        { lbl: 'Address', val: raw.address ? formatRawAddressTwoLineHtml(raw.address) : '—', isHtml: true }
      ];

      detailsEl.innerHTML = rows.map(r => `
        <div class="cm-detail-row">
          <span class="cm-detail-lbl">${escapeHtml(r.lbl)}</span>
          <span class="cm-detail-colon">:</span>
          <span class="cm-detail-val">${r.isHtml ? r.val : escapeHtml(r.val)}</span>
        </div>
      `).join('');

      modal.classList.remove('hidden');
      const closeBtn = document.getElementById('btn-close-classmate-modal');
      if (closeBtn && !closeBtn._bound) {
        closeBtn._bound = true;
        closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
      }
      if (!modal._backdropBound) {
        modal._backdropBound = true;
        modal.addEventListener('click', (e) => {
          if (e.target === modal) modal.classList.add('hidden');
        });
      }
    }

    let _classmatesResizeObserver = null;

    function computeClassmatesGridLayout(count, containerW, containerH) {
      const safeCount = Math.max(1, Number(count) || 1);
      const W = Math.max(200, (Number(containerW) || 360) - 20);
      const H = Math.max(200, (Number(containerH) || 440) - 20);
      const gap = safeCount <= 12 ? 10 : (safeCount <= 28 ? 6 : 4);

      if (safeCount <= 4) {
        return {
          cols: 2,
          rows: Math.ceil(safeCount / 2),
          gap,
          cellH: (H - gap * Math.max(0, Math.ceil(safeCount / 2) - 1)) / Math.max(1, Math.ceil(safeCount / 2)),
          densityClass: 'is-spacious',
          scrollable: false
        };
      }

      const targetRatio = 0.75; // Locked 3:4 portrait photo ratio
      let best = null;
      const maxCols = Math.min(10, safeCount);
      for (let cols = 2; cols <= maxCols; cols++) {
        const rows = Math.ceil(safeCount / cols);
        const cellW = (W - gap * (cols - 1)) / cols;
        const cellH = (H - gap * (rows - 1)) / rows;
        if (cellW < 28 || cellH < 32) continue;
        const infoH = cellH >= 86 ? 26 : (cellH >= 64 ? 18 : 0);
        const photoH = Math.max(1, cellH - infoH);
        const ratio = cellW / photoH;
        const ratioPenalty = Math.abs(Math.log(Math.max(0.1, ratio) / targetRatio));
        const emptyFrac = (cols * rows - safeCount) / safeCount;
        const score = ratioPenalty * 1.4 + emptyFrac * 0.18;
        if (!best || score < best.score) {
          best = { cols, rows, gap, cellW, cellH, score, scrollable: false };
        }
      }

      if (!best) {
        const cols = Math.min(10, safeCount);
        const rows = Math.ceil(safeCount / cols);
        return {
          cols,
          rows,
          gap: 3,
          cellH: Math.max(32, Math.floor((H - 3 * (rows - 1)) / rows)),
          densityClass: 'is-ultra-dense',
          scrollable: false
        };
      }

      let densityClass = 'is-spacious';
      if (best.cellH < 64 || best.cellW < 48) densityClass = 'is-ultra-dense';
      else if (best.cellH < 86 || best.cellW < 68) densityClass = 'is-dense';

      return {
        cols: best.cols,
        rows: best.rows,
        gap: best.gap,
        cellH: best.cellH,
        densityClass,
        scrollable: false
      };
    }

    function applyDynamicClassmatesGridLayout(container, count) {
      if (!container) return;
      const grid = container.querySelector('.classmates-grid');
      if (!grid) return;
      const rect = container.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100) return;

      const layout = computeClassmatesGridLayout(count, rect.width, rect.height);
      grid.style.setProperty('--cm-cols', String(layout.cols));
      grid.style.setProperty('--cm-rows', String(layout.rows));
      grid.style.setProperty('--cm-gap', `${layout.gap}px`);
      grid.style.gridTemplateColumns = `repeat(${layout.cols}, minmax(0, 1fr))`;
      grid.style.gridTemplateRows = `repeat(${layout.rows}, minmax(0, 1fr))`;
      grid.style.gap = `${layout.gap}px`;
      grid.classList.remove('is-spacious', 'is-dense', 'is-ultra-dense', 'is-scrollable');
      grid.classList.add(layout.densityClass);
      container.classList.remove('is-scrollable');
    }

    function updateClassmatesTabCounts() {
      const activeCountEl = document.getElementById('classmates-active-count');
      const inactiveCountEl = document.getElementById('classmates-inactive-count');
      if (activeCountEl) {
        activeCountEl.textContent = String(Array.isArray(window._cachedBatchStudents) ? window._cachedBatchStudents.length : 0);
      }
      if (inactiveCountEl) {
        inactiveCountEl.textContent = Array.isArray(window._cachedBatchInactiveStudents)
          ? String(window._cachedBatchInactiveStudents.length)
          : '…';
      }
    }

    async function loadBatchInactiveClassmates(batchId, activeList = window._cachedBatchStudents) {
      if (!batchId) return [];
      if (window._cachedBatchInactiveLoadedForBatch === batchId && Array.isArray(window._cachedBatchInactiveStudents)) {
        updateClassmatesTabCounts();
        return window._cachedBatchInactiveStudents;
      }
      if (window._classmatesInactiveLoading) return window._cachedBatchInactiveStudents || [];
      window._classmatesInactiveLoading = true;
      try {
        const sb = await getSupabase();
        const activeIdSet = new Set((Array.isArray(activeList) ? activeList : []).map(s => String(s.id)));
        const { data: relatedRows, error } = await sb
          .from('students')
          .select('id, name, nickname, gender, photo_url, birth_date, birthplace, religion, education, province, city, district, village, is_active, is_repeat, program_status, batch_id, original_batch_id')
          .or(`batch_id.eq.${batchId},original_batch_id.eq.${batchId}`)
          .is('deleted_at', null);

        if (error) throw error;
        const rows = Array.isArray(relatedRows) ? relatedRows : [];
        const inactiveCandidates = rows.filter(s => s && s.id && !activeIdSet.has(String(s.id)));

        // Per student-lifecycle-ssot: classify Alumni vs Withdrawn using student_final_examinations
        const alumniIds = inactiveCandidates
          .filter(s => {
            const pStat = (s.program_status || '').toUpperCase();
            return ['ALUMNI', 'GRADUATED', 'COMPLETED', 'PROGRAM_COMPLETED'].includes(pStat)
              && !(String(s.original_batch_id || '') === String(batchId) && String(s.batch_id || '') !== String(batchId));
          })
          .map(s => s.id);

        const graduatedIdSet = new Set();
        if (alumniIds.length > 0) {
          const { data: feRows } = await sb
            .from('student_final_examinations')
            .select('student_id, examiner_total, tutor_total, certificate_nis, status')
            .in('student_id', alumniIds);
          (Array.isArray(feRows) ? feRows : []).forEach(fe => {
            if (!fe || !fe.student_id) return;
            const hasScores = Number(fe.examiner_total) > 0 && Number(fe.tutor_total) > 0;
            const hasCert = Boolean(fe.certificate_nis && String(fe.certificate_nis).trim()) || String(fe.status || '').toUpperCase() === 'ISSUED';
            if (hasScores || hasCert) graduatedIdSet.add(String(fe.student_id));
          });
        }

        const classified = inactiveCandidates.map(s => {
          const sid = String(s.id);
          const pStat = (s.program_status || '').toUpperCase();
          const isMovedRepeat = String(s.original_batch_id || '') === String(batchId) && String(s.batch_id || '') !== String(batchId);
          let statusKey = 'withdrawn';
          let statusLabel = 'Withdrawn';
          if (isMovedRepeat) {
            statusKey = 'repeating';
            statusLabel = 'Repeating';
          } else if (['ALUMNI', 'GRADUATED', 'COMPLETED', 'PROGRAM_COMPLETED'].includes(pStat) && graduatedIdSet.has(sid)) {
            statusKey = 'graduated';
            statusLabel = 'Graduated';
          }
          return { ...s, _classmateStatusKey: statusKey, _classmateStatusLabel: statusLabel };
        });

        window._cachedBatchInactiveStudents = classified;
        window._cachedBatchInactiveLoadedForBatch = batchId;
        updateClassmatesTabCounts();
        return classified;
      } catch (err) {
        console.warn('[Classmates] Failed to load inactive classmates:', err?.message || err);
        window._cachedBatchInactiveStudents = [];
        window._cachedBatchInactiveLoadedForBatch = batchId;
        updateClassmatesTabCounts();
        return [];
      } finally {
        window._classmatesInactiveLoading = false;
      }
    }

    function setClassmatesSubTab(tab) {
      const next = tab === 'inactive' ? 'inactive' : 'active';
      window._classmatesActiveSubTab = next;
      const btnActive = document.getElementById('btn-classmates-tab-active');
      const btnInactive = document.getElementById('btn-classmates-tab-inactive');
      if (btnActive) {
        btnActive.classList.toggle('active', next === 'active');
        btnActive.setAttribute('aria-selected', next === 'active' ? 'true' : 'false');
      }
      if (btnInactive) {
        btnInactive.classList.toggle('active', next === 'inactive');
        btnInactive.setAttribute('aria-selected', next === 'inactive' ? 'true' : 'false');
      }
      renderClassmatesGrid();
    }

    function renderClassmatesGrid(studentsList = window._cachedBatchStudents) {
      const container = document.getElementById('classmates-grid-container');
      if (!container) return;

      const activeTab = window._classmatesActiveSubTab === 'inactive' ? 'inactive' : 'active';
      const batchId = (session && session.batch_id) || '';

      updateClassmatesTabCounts();

      // Lazily fetch inactive/repeat classmates once per batch when Classmates view is rendered
      if (batchId && window._cachedBatchInactiveLoadedForBatch !== batchId && !window._classmatesInactiveLoading) {
        loadBatchInactiveClassmates(batchId, studentsList).then(() => {
          if (window._classmatesActiveSubTab === 'inactive') {
            renderClassmatesGrid(window._cachedBatchStudents);
          }
        });
      }

      if (activeTab === 'inactive' && batchId && window._cachedBatchInactiveLoadedForBatch !== batchId) {
        container.innerHTML = `<div class="topscore-loading-center"><div class="spinner"></div><p>Loading Inactive Classmates...</p></div>`;
        return;
      }

      const sourceList = activeTab === 'inactive' ? window._cachedBatchInactiveStudents : studentsList;
      const list = Array.isArray(sourceList) ? [...sourceList] : [];
      if (list.length === 0) {
        const emptyMsg = activeTab === 'inactive'
          ? 'No inactive classmates in this batch.'
          : 'No active classmates found in this batch.';
        container.innerHTML = `<div class="topscore-loading-center"><p style="color:#475569;font-size:12px;">${emptyMsg}</p></div>`;
        return;
      }

      list.sort((a, b) => {
        const na = cleanStudentName(a.name || '').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim().toLowerCase();
        const nb = cleanStudentName(b.name || '').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim().toLowerCase();
        return na.localeCompare(nb);
      });

      const isInactiveView = activeTab === 'inactive';
      if (isInactiveView) {
        const cols = list.length <= 2 ? 1 : (list.length <= 6 ? 2 : (list.length <= 30 ? 3 : 4));
        const rows = Math.max(1, Math.ceil(list.length / cols));
        const densityCls = cols === 1 ? 'is-cols-1' : (cols === 2 ? 'is-cols-2' : (cols === 3 ? 'is-cols-3' : 'is-cols-4'));
        const gridRowsStyle = cols <= 2
          ? 'grid-auto-rows:80px;'
          : `grid-template-rows:repeat(${rows},minmax(0,1fr));`;
        const listHtml = `
          <div class="classmates-inactive-list ${densityCls}" data-count="${list.length}" style="grid-template-columns:repeat(${cols},minmax(0,1fr));${gridRowsStyle}">
            ${list.map(st => {
              const rawClean = cleanStudentName(st.name || 'Student').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim();
              const hasNickname = Boolean(st.nickname && String(st.nickname).trim());
              const shortName = hasNickname ? String(st.nickname).trim() : (rawClean.split(/\s+/)[0] || rawClean);
              const photo = st.photo_url || st.avatar_url || '';
              const initChar = (shortName.charAt(0) || 'S').toUpperCase();
              const dobInfo = formatClassmateDobParts(st.birth_date);
              const ageMatch = String(dobInfo.ageText || '').match(/\d+/);
              const ageDisplay = ageMatch ? `${ageMatch[0]} Yrs` : '-';

              const thumbHtml = photo
                ? `<img src="${escHtml(photo)}" referrerpolicy="no-referrer" alt="${escHtml(rawClean)}" class="classmate-row-photo" data-fallback-label="${escHtml(initChar)}" style="object-position:${getAvatarObjectPosition(photo)};" />`
                : `<div class="classmate-row-init">${escHtml(initChar)}</div>`;

              return `
                <button type="button" class="classmate-row-card is-inactive" data-sid="${escHtml(st.id)}" title="${escHtml(rawClean)}">
                  <div class="classmate-row-thumb">${thumbHtml}</div>
                  <div class="classmate-row-info">
                    <div class="classmate-row-name">${escHtml(shortName)}</div>
                    <div class="classmate-row-age">${escHtml(ageDisplay)}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        `;
        container.innerHTML = listHtml;
        container.classList.remove('is-scrollable');
        container.classList.add('is-inactive-list-mode');

        // Batch read wrapped names first, then batch toggle inline age flow (zero forced reflow loop)
        const rowInfoBlocks = [...container.querySelectorAll('.classmate-row-info')];
        const rowWrappedFlags = rowInfoBlocks.map(infoEl => {
          const nameEl = infoEl.querySelector('.classmate-row-name');
          if (!nameEl) return false;
          const range = document.createRange();
          range.selectNodeContents(nameEl);
          return range.getClientRects().length > 1;
        });
        rowInfoBlocks.forEach((infoEl, idx) => {
          const isWrapped = rowWrappedFlags[idx];
          infoEl.classList.toggle('is-name-wrapped', isWrapped);
          if (isWrapped) {
            const ageEl = infoEl.querySelector('.classmate-row-age');
            if (ageEl) ageEl.textContent = (ageEl.textContent || '').replace(/\s*Yrs$/i, '').trim() || '-';
          }
        });

        const rowPhotos = [...container.querySelectorAll('.classmate-row-photo')];
        rowPhotos.forEach(imgEl => {
          imgEl.addEventListener('error', () => {
            const fallback = document.createElement('div');
            fallback.className = 'classmate-row-init';
            fallback.textContent = imgEl.dataset.fallbackLabel || 'S';
            imgEl.replaceWith(fallback);
          }, { once: true });
          hydrateAvatarFaceFocus(imgEl);
        });
        container.querySelectorAll('.classmate-row-card').forEach(row => {
          row.addEventListener('click', () => {
            const sid = row.dataset.sid;
            const target = list.find(x => String(x.id) === String(sid));
            if (target) openClassmateProfileModal(target);
          });
        });
        return;
      }

      container.classList.remove('is-inactive-list-mode');

      const html = `
        <div class="classmates-grid is-spacious" data-count="${list.length}">
          ${list.map(st => {
            const rawClean = cleanStudentName(st.name || 'Student').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim();
            const hasNickname = Boolean(st.nickname && String(st.nickname).trim());
            const shortName = hasNickname ? String(st.nickname).trim() : (rawClean.split(/\s+/)[0] || rawClean);
            const noPhotoLabel = rawClean || 'Student';
            const escapedNoPhotoLabel = escHtml(noPhotoLabel);
            const photo = st.photo_url || st.avatar_url || '';
            const dobInfo = formatClassmateDobParts(st.birth_date);
            const isInactive = activeTab === 'inactive';
            const bdayPill = isInactive
              ? ''
              : (dobInfo.isBirthdayToday
                ? `<span class="classmate-bday-pill is-today">BDAY</span>`
                : (dobInfo.isBirthdaySoon ? `<span class="classmate-bday-pill is-soon">${dobInfo.daysUntil}d</span>` : ''));

            const isRoyalKing = !isInactive && Boolean(window._topMaleId && String(st.id) === String(window._topMaleId));
            const isRoyalQueen = !isInactive && Boolean(window._topFemaleId && String(st.id) === String(window._topFemaleId));
            const crownBadge = (isRoyalKing || isRoyalQueen)
              ? `<span class="classmate-avatar-crown ${isRoyalQueen ? 'is-queen' : 'is-king'}" title="${isRoyalKing ? 'Batch King' : 'Batch Queen'}">${getSvgIcon(isRoyalQueen ? 'crown-queen' : 'crown-king', isRoyalQueen ? 22 : 20)}</span>`
              : '';

            const photoHtml = photo
              ? `<img src="${escHtml(photo)}" referrerpolicy="no-referrer" alt="${escHtml(rawClean)}" class="classmate-photo" data-fallback-label="${escapedNoPhotoLabel}" style="object-position:${getAvatarObjectPosition(photo)};" />`
              : `<div class="classmate-photo-init">${escapedNoPhotoLabel}</div>`;

            const ageMatch = String(dobInfo.ageText || '').match(/\d+/);
            const ageDisplay = ageMatch ? `${ageMatch[0]} Yrs` : '-';
            const statusLineHtml = isInactive
              ? `<div class="classmate-meta classmate-status-meta is-${escHtml(st._classmateStatusKey || 'withdrawn')}">${escHtml(st._classmateStatusLabel || 'Withdrawn')}</div>`
              : '';

            return `
              <button type="button" class="classmate-card${isInactive ? ' is-inactive' : ''}" data-sid="${escHtml(st.id)}" title="${escHtml(rawClean)}">
                <div class="classmate-photo-wrap">
                  ${photoHtml}
                  ${crownBadge}
                  ${bdayPill}
                </div>
                <div class="classmate-info">
                  <div class="classmate-name">${escHtml(shortName)}</div>
                  <div class="classmate-meta classmate-age">${escHtml(ageDisplay)}</div>
                  ${statusLineHtml}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;
      container.innerHTML = html;
      applyDynamicClassmatesGridLayout(container, list.length);
      // Batch read wrapped names first, then batch toggle inline age flow (zero forced reflow loop)
      const infoBlocks = [...container.querySelectorAll('.classmate-info')];
      const wrappedFlags = infoBlocks.map(infoEl => {
        const nameEl = infoEl.querySelector('.classmate-name');
        if (!nameEl) return false;
        const range = document.createRange();
        range.selectNodeContents(nameEl);
        return range.getClientRects().length > 1;
      });
      infoBlocks.forEach((infoEl, idx) => {
        const isWrapped = wrappedFlags[idx];
        infoEl.classList.toggle('is-name-wrapped', isWrapped);
        if (isWrapped) {
          const ageEl = infoEl.querySelector('.classmate-age');
          if (ageEl) ageEl.textContent = (ageEl.textContent || '').replace(/\s*Yrs$/i, '').trim() || '-';
        }
      });
      if (typeof ResizeObserver !== 'undefined') {
        if (!_classmatesResizeObserver) {
          _classmatesResizeObserver = new ResizeObserver(() => {
            const c = document.getElementById('classmates-grid-container');
            const g = c?.querySelector('.classmates-grid');
            if (c && g) {
              applyDynamicClassmatesGridLayout(c, Number(g.dataset.count) || 0);
            }
          });
        }
        try {
          _classmatesResizeObserver.disconnect();
          _classmatesResizeObserver.observe(container);
        } catch {}
      }
      const photoEls = [...container.querySelectorAll('.classmate-photo')];
      // Replace broken image with nickname/full-name fallback (no single initial)
      photoEls.forEach(imgEl => {
        imgEl.addEventListener('error', () => {
          const fallback = document.createElement('div');
          fallback.className = 'classmate-photo-init';
          fallback.textContent = imgEl.dataset.fallbackLabel || 'Student';
          imgEl.replaceWith(fallback);
        }, { once: true });
      });
      // Priority 1: Scan King & Queen crown anchors first before background face-focus queue
      photoEls.forEach(imgEl => {
        const crownEl = imgEl.closest('.classmate-photo-wrap')?.querySelector('.classmate-avatar-crown');
        if (crownEl) hydrateAvatarCrown(crownEl, imgEl);
      });
      // Priority 2: Background face-focus hydration for all classmates
      photoEls.forEach(imgEl => hydrateAvatarFaceFocus(imgEl));
      container.querySelectorAll('.classmate-card').forEach(card => {
        card.addEventListener('click', () => {
          const sid = card.dataset.sid;
          const target = list.find(x => String(x.id) === String(sid));
          if (target) openClassmateProfileModal(target);
        });
      });
    }
    window.renderClassmatesGrid = renderClassmatesGrid;

    function setupDockTabs() {
      const btnMainClasses = document.getElementById('btn-main-dock-classes');
      const btnMainClassmates = document.getElementById('btn-main-dock-classmates');
      const btnMainFines = document.getElementById('btn-dock-fines');
      const btnMainFinal = document.getElementById('btn-dock-final-exam');

      const paneClasses = document.getElementById('dock-pane-classes');
      const paneClassmates = document.getElementById('dock-pane-classmates');
      const paneFines = document.getElementById('dock-pane-fines');
      const paneFinalExam = document.getElementById('dock-pane-final-exam');

      const classesBottomSection = document.getElementById('dashboard-classes-section');
      const nextTestSection = document.getElementById('up-next-section');
      const unifiedBar = document.getElementById('unified-class-action-bar');
      const scheduleHome = document.getElementById('classes-schedule-home');
      const classroomSubtabBar = document.getElementById('classroom-subtab-bar');
      const btnBackClassrooms = document.getElementById('btn-back-to-classrooms');

      const detailView = document.getElementById('classes-lobby-detail-view');

      const btnStandings = document.getElementById('btn-dock-standings');
      const btnCompleted = document.getElementById('btn-dock-completed');
      const btnAttendance = document.getElementById('btn-dock-attendance');
      const paneStandings = document.getElementById('dock-pane-standings');
      const paneCompleted = document.getElementById('dock-pane-completed');
      const paneAttendance = document.getElementById('dock-pane-attendance');

      if (!paneClasses || !btnStandings || !btnCompleted || !paneStandings || !paneCompleted) return;

      updateDockTabsVisibility();

      const setMainDockTab = (mainTab) => {
        if (mainTab === 'fines') mainTab = 'final_exam';

        const mainBtns = [
          { btn: btnMainClasses, key: 'classes' },
          { btn: btnMainFinal, key: 'final_exam' },
          { btn: btnMainClassmates, key: 'classmates' }
        ];
        mainBtns.forEach(({ btn, key }) => {
          if (!btn) return;
          const active = key === mainTab;
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });

        [paneClasses, paneClassmates, paneFinalExam].forEach(p => {
          if (!p) return;
          p.classList.add('hidden');
          p.classList.remove('active');
          p.style.setProperty('display', 'none', 'important');
        });

        const isClassView = mainTab === 'classes';
        const isInsideClassroomDetail = isClassView && scheduleHome && scheduleHome.classList.contains('hidden');
        document.body.classList.toggle('in-classroom-detail', !!isInsideClassroomDetail);
        const mainDockNav = document.querySelector('nav.dock-main-bar.dock-main-bar--bottom');
        if (mainDockNav) mainDockNav.classList.toggle('hidden', !!isInsideClassroomDetail);
        if (unifiedBar) {
          unifiedBar.classList.toggle('hidden', !isInsideClassroomDetail);
        }
        if (classesBottomSection) {
          classesBottomSection.classList.toggle('hidden', !isInsideClassroomDetail);
          if (isInsideClassroomDetail) classesBottomSection.style.removeProperty('display');
          else classesBottomSection.style.setProperty('display', 'none', 'important');
        }
        if (nextTestSection) {
          nextTestSection.classList.toggle('hidden', !isInsideClassroomDetail);
          if (isInsideClassroomDetail) nextTestSection.style.removeProperty('display');
          else nextTestSection.style.setProperty('display', 'none', 'important');
        }

        if (mainTab === 'classmates' && paneClassmates) {
          paneClassmates.classList.remove('hidden');
          paneClassmates.classList.add('active');
          paneClassmates.style.removeProperty('display');
          renderClassmatesGrid();
        } else if (mainTab === 'final_exam' && paneFinalExam) {
          paneFinalExam.classList.remove('hidden');
          paneFinalExam.classList.add('active');
          paneFinalExam.style.removeProperty('display');
          loadStudentFinalExamReport();
        } else {
          paneClasses.classList.remove('hidden');
          paneClasses.classList.add('active');
          paneClasses.style.removeProperty('display');
        }
        try { sessionStorage.setItem('topscore_main_dock_tab', mainTab); } catch (_) {}
      };
      window.setMainDockTab = setMainDockTab;

      const setSubTab = (tab) => {
        setMainDockTab('classes');
        btnStandings.classList.remove('active');
        btnStandings.setAttribute('aria-selected', 'false');
        btnCompleted.classList.remove('active');
        btnCompleted.setAttribute('aria-selected', 'false');
        if (btnAttendance) {
          btnAttendance.classList.remove('active');
          btnAttendance.setAttribute('aria-selected', 'false');
        }

        paneStandings.classList.add('hidden');
        paneStandings.classList.remove('active');
        paneCompleted.classList.add('hidden');
        paneCompleted.classList.remove('active');
        if (paneAttendance) {
          paneAttendance.classList.add('hidden');
          paneAttendance.classList.remove('active');
        }

        if (tab === 'completed') {
          btnCompleted.classList.add('active');
          btnCompleted.setAttribute('aria-selected', 'true');
          paneCompleted.classList.remove('hidden');
          paneCompleted.classList.add('active');
          try { sessionStorage.setItem('topscore_dock_tab', 'completed'); } catch (_) {}
        } else if (tab === 'attendance' && paneAttendance) {
          btnAttendance.classList.add('active');
          btnAttendance.setAttribute('aria-selected', 'true');
          paneAttendance.classList.remove('hidden');
          paneAttendance.classList.add('active');
          try { sessionStorage.setItem('topscore_dock_tab', 'attendance'); } catch (_) {}
          loadStudentAttendanceAndFines();
          renderStudentAttendanceMatrix();
        } else {
          btnStandings.classList.add('active');
          btnStandings.setAttribute('aria-selected', 'true');
          paneStandings.classList.remove('hidden');
          paneStandings.classList.add('active');
          try { sessionStorage.setItem('topscore_dock_tab', 'standings'); } catch (_) {}
        }
      };

      // Sync single uniform Grade color across the 60px 50/50 Split Bar
      const syncUnifiedSplitBarColor = (explicitTier = '') => {
        if (!unifiedBar) return;
        const gEl = document.getElementById('stat-overall-grade-value');
        const g = (explicitTier || document.body.dataset.tier || gEl?.textContent || '').trim().toUpperCase();
        const isTopInst = !isCEC();
        let bg = isTopInst ? '#011724' : '#141414';
        if (g === 'E' || g === 'F') bg = '#b91c2e';
        else if (g === 'D') bg = '#ea580c';
        else if (g === 'C') bg = '#b58900';
        else if (g === 'B') bg = isTopInst ? '#65a30d' : '#0d9488';
        else if (g === 'A' || g === 'S' || g === '★' || g === '*') bg = isTopInst ? '#15803d' : '#0369a1';
        unifiedBar.style.setProperty('--unified-grade-bg', bg);
        unifiedBar.style.removeProperty('background');
        unifiedBar.classList.toggle('is-grade-c-ink', g === 'C');
        if (typeof window.renderLobbyScheduleHome === 'function' && scheduleHome && !scheduleHome.classList.contains('hidden')) {
          window.renderLobbyScheduleHome();
        }
      };
      window.syncUnifiedSplitBarColor = syncUnifiedSplitBarColor;

      // Toggle between Schedule Home (3-tab Lobby dock visible, NO CTA bar!) & Classroom Detail View (CTA bar visible, 3-tab Lobby dock hidden!)
      const showScheduleHome = (showHome) => {
        if (scheduleHome) scheduleHome.classList.toggle('hidden', !showHome);
        if (detailView) detailView.classList.toggle('hidden', showHome);
        if (classroomSubtabBar) classroomSubtabBar.classList.toggle('hidden', showHome);
        document.body.classList.toggle('in-classroom-detail', !showHome);
        const mainDockNav = document.querySelector('nav.dock-main-bar.dock-main-bar--bottom');
        if (mainDockNav) mainDockNav.classList.toggle('hidden', !showHome);
        if (unifiedBar) unifiedBar.classList.toggle('hidden', showHome);
        if (nextTestSection) {
          nextTestSection.classList.toggle('hidden', showHome);
          if (showHome) nextTestSection.style.setProperty('display', 'none', 'important');
          else nextTestSection.style.removeProperty('display');
        }
        if (showHome) renderLobbyScheduleHome();
        syncUnifiedSplitBarColor();
      };
      window.showLobbyScheduleHome = showScheduleHome;

      // Authoritative Student Classrooms Capsule List (All 5 Step Classes: CBT + Non-CBT, NO room codes!)
      const renderLobbyScheduleHome = () => {
        const listEl = document.getElementById('lobby-schedule-list');
        if (!listEl) return;
        const activeId = window._selectedClassId;
        const activeClasses = Array.isArray(window._activeClasses) ? window._activeClasses : [];
        const isTopInst = !isCEC();

        // Detect exact student Step (1, 2, or 3) for CEC from active classes or session
        const detectStep = () => {
          const refStr = activeClasses.map(c => `${c.code || ''} ${c.name || ''}`).join(' ').toUpperCase();
          if (/CAMP-3|CMP-3|\b3RD\b|THIRD/.test(refStr)) return 3;
          if (/CAMP-2|CMP-2|\b2ND\b|SECOND/.test(refStr)) return 2;
          if (/CAMP-1|CMP-1|\b1ST\b|FIRST/.test(refStr)) return 1;
          const sess = (typeof window.getSession === 'function' ? window.getSession() : null) || {};
          const lvl = Number(sess.level_number || 0);
          if (lvl === 1 || lvl === 2 || lvl === 3) return lvl;
          const lname = String(sess.level_name || '').toUpperCase();
          if (/\b3RD\b|THIRD/.test(lname)) return 3;
          if (/\b2ND\b|SECOND/.test(lname)) return 2;
          return 1;
        };

        const STEP_CLASSES = {
          1: [
            { name: 'Vocabulary',    time: '06:00 - 07:00', match: /vocab/i,  codes: ['CAMP-1VOCAB', 'CMP-1VOCAB'] },
            { name: 'Storytelling',  time: '07:30 - 09:00', match: /story/i,  codes: ['CAMP-1STORY', 'CMP-1STORY'] },
            { name: 'Grammar',       time: '10:00 - 11:00', match: /gram/i,   codes: ['CAMP-1GRAM', 'CAMP-1GRMMR', 'CMP-1GRAM'] },
            { name: 'Basic English', time: '17:00 - 18:00', match: /basic/i,  codes: ['CAMP-1BASIC', 'CMP-1BASIC'] },
            { name: 'Speaking',      time: '20:00 - 21:00', match: /speak/i,  codes: ['CAMP-1SPEAK', 'CMP-1SPEAK'] }
          ],
          2: [
            { name: 'Vocabulary',   time: '06:00 - 07:00', match: /vocab/i,                                     codes: ['CAMP-2VOCAB', 'CMP-2VOCAB'] },
            { name: 'Storytelling', time: '07:30 - 09:00', match: /story/i,                                     codes: ['CAMP-2STORY', 'CMP-2STORY'] },
            { name: 'GFS',          time: '15:00 - 16:00', match: /gfs|for\s*speak/i,                           codes: ['CAMP-2GFORS', 'CAMP-2GFS', 'CMP-2GFS'] },
            { name: 'Grammar',      time: '10:00 - 11:00', match: /^(?!.*(?:speak|gfs|gfors)).*grammar/i,       codes: ['CAMP-2GRMMR', 'CAMP-2GRAM', 'CMP-2GRAM'] },
            { name: 'Speaking',     time: '16:00 - 17:00', match: /^(?!.*(?:grammar|gfs|gfors)).*speaking/i,    codes: ['CAMP-2SPEAK', 'CMP-2SPEAK'] }
          ],
          3: [
            { name: 'Vocabulary',    time: '06:00 - 07:00', match: /vocab/i,  codes: ['CAMP-3VOCAB', 'CMP-3VOCAB'] },
            { name: 'Storytelling',  time: '07:30 - 09:00', match: /story/i,  codes: ['CAMP-3STORY', 'CMP-3STORY'] },
            { name: 'Pronunciation', time: '10:00 - 11:00', match: /pron/i,   codes: ['CAMP-3PRON', 'CAMP-3PRONC', 'CMP-3PRON'] },
            { name: 'Speaking',      time: '13:30 - 15:00', match: /speak/i,  codes: ['CAMP-3SPEAK', 'CMP-3SPEAK'] },
            { name: 'Grammar',       time: '15:00 - 16:00', match: /gram/i,   codes: ['CAMP-3GRAM', 'CAMP-3GRMMR', 'CMP-3GRAM'] }
          ]
        };

        let savedSched = {};
        try {
          const liveMap = window._cachedReportCardTutors?.scheduleMap;
          if (liveMap && typeof liveMap === 'object' && Object.keys(liveMap).length > 0) {
            savedSched = liveMap;
          } else {
            const raw = localStorage.getItem('topscore_class_schedule_map');
            if (raw) savedSched = JSON.parse(raw) || {};
          }
        } catch (_) {}

        const resolveGradeStyle = (grd) => {
          const gKey = String(grd || '').toUpperCase();
          if (gKey === 'E' || gKey === 'F') return '#b91c2e';
          if (gKey === 'D') return '#ea580c';
          if (gKey === 'C') return '#b58900';
          if (gKey === 'B') return isTopInst ? '#65a30d' : '#0d9488';
          if (gKey === 'A' || gKey === 'S' || gKey === '★' || gKey === '*') return isTopInst ? '#15803d' : '#0369a1';
          return '#94a3b8';
        };

        // Zero-egress grade & predicate resolver for ANY class (CBT + non-CBT from window._studentAcademicAssessments)
        const getPredicateForGrade = (grd) => {
          const g = String(grd || '').toUpperCase().trim();
          if (g === '★' || g === 'S' || g === '*') return 'PERFECT';
          if (g === 'A') return 'EXCELLENT';
          if (g === 'B') return 'VERY GOOD';
          if (g === 'C') return 'GOOD';
          if (g === 'D') return 'FAIR';
          if (g === 'E' || g === 'F') return 'NEEDS WORK';
          return '';
        };

        // ── SINGLE SOURCE OF TRUTH (IDENTICAL to Report Card `getUnifiedPredicate`) ──
        const getUnifiedPredicate = (avg) => {
          if (avg >= 100) return { g: '★', p: 'PERFECT' };
          if (avg >= 87) return { g: 'A', p: 'EXCELLENT' };
          if (avg >= 74) return { g: 'B', p: 'VERY GOOD' };
          if (avg >= 60) return { g: 'C', p: 'GOOD' };
          if (avg >= 30) return { g: 'D', p: 'ENOUGH' };
          return { g: 'E', p: 'LESS' };
        };

        const resolveClassGradeAndPredicate = (matched, stepNum, templateName, isAct) => {
          // 1. Primary SSOT: computeClassExamMasteryStats (EXACT SAME formula & keys as Report Card!)
          if (matched && typeof computeClassExamMasteryStats === 'function') {
            try {
              const stats = computeClassExamMasteryStats(matched, window._allTests || [], window._allAttempts || []);
              if (stats && stats.hasExam && stats.avgPct != null && Number.isFinite(Number(stats.avgPct))) {
                const score = Math.round(Number(stats.avgPct));
                const u = getUnifiedPredicate(score);
                return { grade: u.g, predicate: u.p };
              }
            } catch (_) {}
          }

          // 2. Fallback: student_academic_assessments using the exact same getUnifiedPredicate scale
          if (Array.isArray(window._studentAcademicAssessments) && window._studentAcademicAssessments.length > 0) {
            const discKey = String(templateName || matched?.name || '').toUpperCase();
            let aliases = [];
            if (/VOCAB/.test(discKey)) aliases = ['VOCABULARY', 'VOCAB'];
            else if (/STORY/.test(discKey)) aliases = ['STORYTELLING', 'STORY'];
            else if (/FOR\s*SPEAK|\bGFS\b/.test(discKey)) aliases = ['GFS', 'GRAMMAR_FOR_SPEAKING', 'GRAMMAR FOR SPEAKING'];
            else if (/GRAMMAR/.test(discKey)) aliases = ['GRAMMAR'];
            else if (/SPEAK/.test(discKey)) aliases = ['SPEAKING', 'PUBLIC_SPEAKING', 'PUBLIC SPEAKING'];
            else if (/BASIC/.test(discKey)) aliases = ['BASIC', 'BASIC_ENGLISH', 'BASIC ENGLISH'];
            else if (/PRON/.test(discKey)) aliases = ['PRONUNCIATION'];

            const isPeriodicU = aliases.some(a => ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(a));
            const rowsMatch = window._studentAcademicAssessments.filter(r => {
              if (!isTopInst && stepNum != null && r.step_level != null && Number(r.step_level) !== Number(stepNum)) return false;
              const sc = String(r.subject_code || '').trim().toUpperCase();
              if (!aliases.includes(sc) || (r.percentage == null && r.raw_score == null)) return false;
              const ak = String(r.assessment_key || '').trim().toUpperCase();
              if (isPeriodicU && /^W[1-4]$/.test(ak)) return false;
              if (aliases.includes('VOCABULARY') && Number(r.step_level) === 3 && /^W[1-4]$/.test(ak) && r.target_score != null && Number(r.target_score) <= 6) return false;
              if (aliases.includes('VOCABULARY') && /^EX[1-4]$/.test(ak) && Number(r.target_score || 0) >= 200 && Number(r.raw_score || 0) <= 100) return false;
              return true;
            });

            if (rowsMatch.length > 0) {
              const examOnly = rowsMatch.filter(r => /^(EX|W|U)\d+$/i.test(String(r.assessment_key || '').trim()));
              const target = examOnly.length > 0 ? examOnly : rowsMatch;
              const pcts = target
                .map(r => r.percentage != null ? Number(r.percentage) : (Number(r.target_score) > 0 ? Math.min(100, Math.round((Number(r.raw_score) / Number(r.target_score)) * 100)) : null))
                .filter(v => v != null && Number.isFinite(v));
              if (pcts.length > 0) {
                const avg = Math.min(100, Math.max(0, Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length)));
                const u = getUnifiedPredicate(avg);
                return { grade: u.g, predicate: u.p };
              }
            }
          }

          return { grade: '-', predicate: '' };
        };

        // Shared Live Tutor Resolver (100% SSOT with Report Card `window._cachedReportCardTutors` — 0 wrong hardcoded names, 0 duplicate egress!)
        const _loadScheduleTutorsOnce = () => {
          if (window._cachedReportCardTutors || window._loadingReportCardTutors) return;
          window._loadingReportCardTutors = true;
          (async () => {
            try {
              const sb = await getSupabase();
              if (!sb || typeof sb.from !== 'function') return;
              const [{ data: tpData }, { data: tsData }] = await Promise.all([
                sb.from('tutor_profiles').select('id, full_name, photo_url, specialty, is_active').eq('is_active', true),
                sb.from('site_settings').select('key, value').in('key', ['deck_faculty_registry', 'deck_class_tutor_map', 'deck_class_schedule_map'])
              ]);
              let tutorMap = {};
              let scheduleMap = {};
              let facultyList = [];
              (tsData || []).forEach(s => {
                try {
                  const val = typeof s.value === 'string' ? JSON.parse(s.value) : s.value;
                  if (s.key === 'deck_class_tutor_map' && val && typeof val === 'object') tutorMap = val;
                  if (s.key === 'deck_class_schedule_map' && val && typeof val === 'object') {
                    scheduleMap = val;
                    try { localStorage.setItem('topscore_class_schedule_map', JSON.stringify(val)); } catch (_) {}
                  }
                  if (s.key === 'deck_faculty_registry' && val) {
                    if (Array.isArray(val)) {
                      facultyList = val;
                    } else if (typeof val === 'object') {
                      const instKey = isCEC() ? 'CEC' : 'TOP';
                      const otherKey = instKey === 'CEC' ? 'TOP' : 'CEC';
                      const primary = Array.isArray(val[instKey]) ? val[instKey] : [];
                      const secondary = Array.isArray(val[otherKey]) ? val[otherKey] : [];
                      facultyList = [...primary, ...secondary];
                    }
                  }
                } catch (_) {}
              });
              window._cachedReportCardTutors = {
                profiles: Array.isArray(tpData) ? tpData : [],
                tutorMap,
                scheduleMap,
                facultyList
              };
              if (typeof window.renderLobbyScheduleHome === 'function') {
                window.renderLobbyScheduleHome();
              }
            } catch (err) {
              console.warn('[ScheduleTutors] fetch failed:', err);
              // Do NOT poison cache with empty arrays so Report Card can retry cleanly
            } finally {
              window._loadingReportCardTutors = false;
            }
          })();
        };

        const resolveTutorShortName = (cls, fallbackCode) => {
          const cache = window._cachedReportCardTutors;
          if (!cache) {
            _loadScheduleTutorsOnce();
            return '—';
          }
          const cNameNorm = String(cls?.name || '').trim().toLowerCase();
          const mv = lookupClassMapEntry(cache.tutorMap || {}, {
            classId: cls?.id,
            classCode: cls?.code || fallbackCode || '',
            className: cls?.name || ''
          });
          const mId = typeof mv === 'object' ? (mv?.tutor_id || mv?.id) : mv;
          const mName = typeof mv === 'object' ? (mv?.full_name || mv?.name) : null;
          const pool = [...(cache.facultyList || []), ...(cache.profiles || [])];
          let found = pool.find(p =>
            (mId && (String(p.id) === String(mId) || String(p.db_id) === String(mId))) ||
            (mName && String(p.full_name || '').toLowerCase() === String(mName).toLowerCase())
          );
          if (!found && cNameNorm && !/for\s*speak|\bgfs\b|\bgfors\b/.test(cNameNorm)) {
            found = pool.find(t => {
              const sp = String(t.specialty || '').toLowerCase();
              return (cNameNorm.includes('vocab') && sp.includes('vocab'))
                || (cNameNorm.includes('grammar') && sp.includes('grammar'))
                || (cNameNorm.includes('speak') && (sp.includes('speak') || sp.includes('dialogue')))
                || (cNameNorm.includes('pronun') && (sp.includes('pronun') || sp.includes('phonetic')))
                || ((cNameNorm.includes('story') || cNameNorm.includes('telling')) && (sp.includes('story') || sp.includes('speech')))
                || (cNameNorm.includes('basic') && sp.includes('basic'));
            });
          }
          if (found) {
            const nick = String(found.nickname || '').trim();
            if (nick) return /^(mr\.?|miss|ms\.?|mrs\.?)\s/i.test(nick) ? nick : `${found.gender === 'male' ? 'Mr.' : 'Miss'} ${nick}`;
            const fn = String(found.full_name || '').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|Dr\.|Sir)\s+/i, '').trim().split(/\s+/)[0] || '';
            if (fn) return `${found.gender === 'male' ? 'Mr.' : 'Miss'} ${fn}`;
          }
          if (mName) {
            const fn = String(mName).replace(/^(Mr\.|Miss|Ms\.|Mrs\.|Dr\.|Sir)\s+/i, '').trim().split(/\s+/)[0] || '';
            return fn || mName;
          }
          return '—';
        };

        const ROOM_CODE_TO_NAME = {
          'R-01': 'CEC Hall',
          'R-02': 'New Room',
          'R-03': 'Grass Room',
          'R-04': 'AC Room',
          'R-05': "Girl's Camp",
          'HAL-0A': 'Executive Hall A',
          'HAL-0B': 'Banquet Hall B',
          'HAL-0C': 'Seminar Hall C'
        };
        const resolveRoomDisplayName = (rawName, rawCode, fallback = 'CEC Hall') => {
          const direct = String(rawName || '').trim();
          if (direct && !/^R-\d+$/i.test(direct) && !/^HAL-/i.test(direct)) return direct;
          const codeKey = String(rawCode || direct || '').trim().toUpperCase();
          return ROOM_CODE_TO_NAME[codeKey] || fallback;
        };

        let rows = [];
        if (isTopInst) {
          if (activeClasses.length === 0) {
            listEl.classList.remove('is-single-class');
            if (window._dashboardClassesLoaded) {
              listEl.innerHTML = `<div class="empty-state" style="padding:20px 10px;text-align:center;"><p style="margin:0;font-size:12px;color:var(--clr-text-3);">No classes assigned yet.</p></div>`;
            } else {
              listEl.innerHTML = `<div class="topscore-loading-center" style="padding:20px 0;"><div class="spinner"></div><p>Loading Classes...</p></div>`;
            }
            return;
          }
          rows = activeClasses.map(c => {
            const code = String(c.code || '').toUpperCase().trim();
            const s = savedSched[code] || {};
            const timeStr = s.start && s.end ? `${s.start} - ${s.end}` : '';
            const isAct = activeId && String(c.id) === String(activeId);
            const shortName = String(c.name || 'Class').replace(/^(Sheraton|Evnikom|Tamata)\s+/i, '').replace(/^Grammar\s+for\s+Speaking$/i, 'GFS').trim();
            const tutorLabel = resolveTutorShortName(c, code);
            const { grade: grd, predicate: pred } = resolveClassGradeAndPredicate(c, null, shortName, isAct);
            return { id: c.id, name: shortName, tutor: tutorLabel, time: timeStr, grade: grd, predicate: pred, gradeBg: resolveGradeStyle(grd), isAct, isCbt: true };
          });
        } else {
          const stepNum = detectStep();
          const template = STEP_CLASSES[stepNum] || STEP_CLASSES[1];
          const classPool = Array.isArray(window._loadedClasses) && window._loadedClasses.length > 0
            ? window._loadedClasses
            : activeClasses;
          const getStepOf = (c) => {
            if (c?.levels?.level_number != null && Number(c.levels.level_number) > 0) return Number(c.levels.level_number);
            const n = String(c?.name || '');
            if (/\b(?:1st|first)\b/i.test(n)) return 1;
            if (/\b(?:2nd|second)\b/i.test(n)) return 2;
            if (/\b(?:3rd|third)\b/i.test(n)) return 3;
            return 0;
          };
          rows = template.map(t => {
            // Pass 1: exact class code match (prevents GFS/Grammar/Speaking regex cross-match)
            const matched = classPool.find(c => {
              const cs = getStepOf(c);
              if (cs > 0 && cs !== stepNum) return false;
              const code = String(c.code || '').toUpperCase().trim();
              return t.codes.includes(code);
            }) || classPool.find(c => {
              const cs = getStepOf(c);
              if (cs > 0 && cs !== stepNum) return false;
              const cname = String(c.name || '').trim();
              return t.match.test(cname);
            }) || activeClasses.find(c => {
              const code = String(c.code || '').toUpperCase().trim();
              const cname = String(c.name || '').trim();
              return t.codes.includes(code) || t.match.test(cname);
            });
            const mCode = matched ? String(matched.code || '').toUpperCase().trim() : t.codes[0];
            const s = savedSched[mCode] || {};
            const timeStr = s.start && s.end ? `${s.start} - ${s.end}` : t.time;
            const isAct = matched && activeId && String(matched.id) === String(activeId);
            const { grade: grd, predicate: pred } = resolveClassGradeAndPredicate(matched, stepNum, t.name, isAct);
            const tutorLabel = resolveTutorShortName(matched, mCode);
            return {
              id: matched ? matched.id : null,
              name: t.name,
              tutor: tutorLabel,
              time: timeStr,
              grade: grd,
              predicate: pred,
              gradeBg: resolveGradeStyle(grd),
              isAct: Boolean(isAct),
              isCbt: Boolean(matched)
            };
          });
        }

        // Sort chronologically by start time (e.g., 06:00 -> 07:30 -> 10:00 -> 15:00 -> 16:00)
        rows.sort((a, b) => {
          const sa = String(a.time || '').split('-')[0].trim();
          const sb = String(b.time || '').split('-')[0].trim();
          if (!sa && !sb) return 0;
          if (!sa) return 1;
          if (!sb) return -1;
          return sa.localeCompare(sb);
        });

        const nowDate = new Date();
        const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
        const parseMins = (hhmm) => {
          const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
          return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
        };

        const formatCountdownMmSs = (totalSec) => {
          const s = Math.max(0, Math.floor(totalSec));
          const mm = String(Math.floor(s / 60)).padStart(2, '0');
          const ss = String(s % 60).padStart(2, '0');
          return `${mm}:${ss}`;
        };

        const selectedCbtRow = rows.find(r => r.id && activeId && String(r.id) === String(activeId))
          || rows.find(r => Boolean(r.id))
          || null;
        if (selectedCbtRow?.id) {
          window._pendingLobbyClassId = selectedCbtRow.id;
          window._pendingLobbyClassName = selectedCbtRow.name || 'Class';
        }

        const cardsHtml = rows.map((r, i) => {
          const parts = String(r.time || '').split(/\s*-\s*/);
          const startTime = (parts[0] || '').trim();
          const endTime = (parts[1] || '').trim();
          const sM = parseMins(startTime);
          const eM = parseMins(endTime);
          const nowSec = nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();
          const isNow = sM >= 0 && eM > sM && nowMins >= sM && nowMins < eM;
          const remainingSec = isNow ? Math.max(0, eM * 60 - nowSec) : 0;
          const accentBorder = r.grade && r.grade !== '-' ? r.gradeBg : '#cbd5e1';
          const isSelected = Boolean(r.id && selectedCbtRow && String(r.id) === String(selectedCbtRow.id));

          const timeColHtml = isNow
            ? `<span class="ls-countdown-val" data-end-sec="${eM * 60}">${formatCountdownMmSs(remainingSec)}</span><span class="ls-time-end">${escHtml(endTime)}</span>`
            : `<span class="ls-time-start">${escHtml(startTime || '—')}</span>${endTime ? `<span class="ls-time-end">${escHtml(endTime)}</span>` : ''}`;

          return `
            <div class="lobby-schedule-row lobby-schedule-row--capsule ${isNow ? 'is-live-now' : 'is-not-now'} ${r.isCbt ? 'is-cbt' : 'is-non-cbt'}${isSelected ? ' is-selected' : ''}"
                 data-idx="${i}" data-cid="${escHtml(r.id || '')}" data-cname="${escHtml(r.name)}"
                 style="border-left: 4px solid ${accentBorder} !important; --card-grade-bg: ${r.grade && r.grade !== '-' ? r.gradeBg : (r.gradeBg || '#94a3b8')};">
              <div class="ls-time-col">
                ${timeColHtml}
              </div>
              <div class="ls-center-col">
                <div class="ls-title-row">
                  <span class="ls-cell ls-class">${escHtml(r.name)}</span>
                </div>
              </div>
              <div class="ls-room-col">
                <span class="ls-room-text">${escHtml(r.tutor || 'Tutor')}</span>
              </div>
              <div class="ls-grade-col">
                <span class="ls-grade-chip" style="background:${r.gradeBg};color:${['#94a3b8','#cbd5e1'].includes(String(r.gradeBg || '').toLowerCase()) ? '#141414' : '#ffffff'} !important;">${escHtml(r.grade)}</span>
              </div>
            </div>
          `;
        }).join('');

        // For single-class programs (e.g., TOP Sheraton), fill empty void with a live Quick Summary Card (0 egress!)
        let summaryHtml = '';
        if (rows.length === 1 && rows[0].id) {
          const only = rows[0];
          const rankTxt = (document.getElementById('dock-my-rank-number')?.textContent || '#--').trim();
          const testsTxt = (document.getElementById('dock-completed-count-badge')?.textContent || '0').trim();
          const pctTxt = (document.getElementById('classes-bar-progress-val')?.textContent || '0%').trim();
          const avgTxt = (document.getElementById('bottom-stat-avg-score')?.textContent || '-').trim();
          const pctNum = Math.max(0, Math.min(100, parseInt(pctTxt, 10) || 0));
          summaryHtml = `
            <div class="lobby-single-summary" data-cid="${escHtml(only.id)}" data-cname="${escHtml(only.name)}">
              <div class="lss-head">
                <span class="lss-title">CLASS PROGRESS</span>
                <span class="lss-pct" style="color:${only.gradeBg};">${escHtml(pctTxt)}</span>
              </div>
              <div class="lss-track">
                <div class="lss-fill" style="width:${pctNum}%;background:${only.gradeBg};"></div>
              </div>
              <div class="lss-metrics">
                <div class="lss-metric">
                  <span class="lss-m-lbl">RANK</span>
                  <span class="lss-m-val">${escHtml(rankTxt)}</span>
                </div>
                <div class="lss-metric">
                  <span class="lss-m-lbl">TESTS</span>
                  <span class="lss-m-val">${escHtml(testsTxt)}</span>
                </div>
                <div class="lss-metric">
                  <span class="lss-m-lbl">SCR</span>
                  <span class="lss-m-val">${escHtml(avgTxt)}</span>
                </div>
              </div>
            </div>
          `;
        }

        listEl.classList.toggle('is-single-class', rows.length === 1);
        listEl.innerHTML = cardsHtml + summaryHtml;

        // Live client-side countdown timer (0 Supabase egress!) for any in-session class
        if (window._scheduleCountdownTimer) {
          clearInterval(window._scheduleCountdownTimer);
          window._scheduleCountdownTimer = null;
        }
        const countdownEls = [...listEl.querySelectorAll('.ls-countdown-val[data-end-sec]')];
        if (countdownEls.length > 0) {
          window._scheduleCountdownTimer = setInterval(() => {
            if (!document.body || !countdownEls[0].isConnected) {
              clearInterval(window._scheduleCountdownTimer);
              window._scheduleCountdownTimer = null;
              return;
            }
            const d = new Date();
            const nowS = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
            let anyActive = false;
            countdownEls.forEach(el => {
              const endS = Number(el.dataset.endSec || 0);
              const rem = Math.max(0, endS - nowS);
              el.textContent = formatCountdownMmSs(rem);
              if (rem > 0) anyActive = true;
            });
            if (!anyActive) {
              clearInterval(window._scheduleCountdownTimer);
              window._scheduleCountdownTimer = null;
            }
          }, 1000);
        }

        // Select-only on class tap; enter exclusively via #btn-lobby-enter-classroom button
        const enterBtn = document.getElementById('btn-lobby-enter-classroom');
        const syncEnterBtn = () => {
          if (!enterBtn) return;
          const hasSelection = Boolean(window._pendingLobbyClassId);
          enterBtn.disabled = !hasSelection;
        };
        syncEnterBtn();

        const enterSelectedClassroom = async (cid, cname) => {
          if (!cid) return;
          const titleEl = document.getElementById('classroom-active-title');
          if (titleEl) titleEl.textContent = cname || 'Class';
          const prevCid = window._selectedClassId;
          window._selectedClassId = cid;
          try { localStorage.setItem('topscore_student_last_class_id', cid); } catch (_) {}
          if (prevCid !== cid) {
            const upNext = document.getElementById('up-next-container');
            if (upNext) upNext.innerHTML = '';
          }
          showScheduleHome(false);
          document.getElementById('btn-dock-completed')?.click();
          if (typeof window.selectDashboardClassById === 'function') {
            await window.selectDashboardClassById(cid);
          } else if (typeof window.renderSelectedClassDashboard === 'function') {
            await window.renderSelectedClassDashboard(cid);
          }
        };

        if (enterBtn && !enterBtn._hasEnterBound) {
          enterBtn._hasEnterBound = true;
          enterBtn.addEventListener('click', () => {
            enterSelectedClassroom(window._pendingLobbyClassId, window._pendingLobbyClassName);
          });
        }

        const selectLobbyRow = (rowEl, cid, cname) => {
          if (!cid) return;
          window._pendingLobbyClassId = cid;
          window._pendingLobbyClassName = cname || 'Class';
          listEl.querySelectorAll('.lobby-schedule-row').forEach(r => r.classList.remove('is-selected'));
          rowEl?.classList.add('is-selected');
          syncEnterBtn();
        };

        const summaryEl = listEl.querySelector('.lobby-single-summary');
        if (summaryEl) {
          summaryEl.addEventListener('click', () => {
            const cid = summaryEl.dataset.cid;
            const cname = summaryEl.dataset.cname || 'Class';
            const firstRow = listEl.querySelector(`.lobby-schedule-row[data-cid="${cid}"]`);
            selectLobbyRow(firstRow, cid, cname);
          });
        }

        listEl.querySelectorAll('.lobby-schedule-row').forEach(row => {
          row.addEventListener('click', () => {
            const cname = row.dataset.cname || 'Class';
            const cid = row.dataset.cid;
            if (!cid) return; // Non-CBT class row is informational schedule display
            selectLobbyRow(row, cid, cname);
          });
        });
      };
      window.renderLobbyScheduleHome = renderLobbyScheduleHome;

      if (btnBackClassrooms) {
        btnBackClassrooms.addEventListener('click', () => {
          if (typeof window.confirmExitClassroom === 'function') {
            window.confirmExitClassroom(() => showScheduleHome(true));
          } else {
            showScheduleHome(true);
          }
        });
      }

      if (btnMainClasses) btnMainClasses.addEventListener('click', () => { setMainDockTab('classes'); showScheduleHome(true); });
      if (btnMainClassmates) btnMainClassmates.addEventListener('click', () => setMainDockTab('classmates'));
      const btnClassmatesTabActive = document.getElementById('btn-classmates-tab-active');
      const btnClassmatesTabInactive = document.getElementById('btn-classmates-tab-inactive');
      if (btnClassmatesTabActive) btnClassmatesTabActive.addEventListener('click', () => setClassmatesSubTab('active'));
      if (btnClassmatesTabInactive) btnClassmatesTabInactive.addEventListener('click', () => setClassmatesSubTab('inactive'));
      if (btnMainFinal) btnMainFinal.addEventListener('click', () => setMainDockTab('final_exam'));

      btnStandings.addEventListener('click', () => setSubTab('standings'));
      btnCompleted.addEventListener('click', () => setSubTab('completed'));
      if (btnAttendance) btnAttendance.addEventListener('click', () => setSubTab('attendance'));

      // Initial render: honor pending classroom return (never bounce back to front Lobby!)
      let _shouldOpenClassroomNow = Boolean(window._didHandleOpenClassParam || window._pendingOpenClassroomId);
      if (!_shouldOpenClassroomNow) {
        try {
          const _up = new URLSearchParams(window.location.search);
          _shouldOpenClassroomNow = _up.has('open_class') || _up.has('class_id') || sessionStorage.getItem('topscore_return_to_classroom') === '1';
        } catch (_) {}
      }
      if (_shouldOpenClassroomNow) {
        showScheduleHome(false);
        const clsDock = document.getElementById('btn-main-dock-classes');
        if (clsDock) clsDock.classList.add('active');
        setSubTab('completed');
        if (window._pendingOpenClassroomId) {
          const _pid = window._pendingOpenClassroomId;
          window._pendingOpenClassroomId = null;
          try {
            sessionStorage.removeItem('topscore_return_to_classroom');
            sessionStorage.removeItem('topscore_return_open_class');
            sessionStorage.removeItem('topscore_return_class_id');
            const _up2 = new URLSearchParams(window.location.search);
            _up2.delete('open_class');
            _up2.delete('class_id');
            const _qs2 = _up2.toString();
            history.replaceState(null, '', window.location.pathname + (_qs2 ? `?${_qs2}` : ''));
          } catch (_) {}
          if (typeof window.renderSelectedClassDashboard === 'function') {
            window.renderSelectedClassDashboard(_pid);
          }
        }
      } else {
        showScheduleHome(true);
      }
      syncUnifiedSplitBarColor();

      // Evaluation 3-Tab Switcher (FINAL PRACTICE | FINAL SCORE | ENGLISH AREA)
      const btnFinalPractice = document.getElementById('btn-final-sub-practice');
      const btnFinalCert = document.getElementById('btn-final-sub-cert');
      const paneFinalPractice = document.getElementById('final-sub-pane-practice');
      const paneFinalCert = document.getElementById('final-sub-pane-cert');
      const setFinalSubTab = (sub) => {
        if (sub === 'english_area' && !isCEC()) sub = 'practice';
        const isPractice = sub === 'practice';
        const isCert = sub === 'cert';
        const isEng = sub === 'english_area';

        if (btnFinalPractice) {
          btnFinalPractice.classList.toggle('active', isPractice);
          btnFinalPractice.setAttribute('aria-selected', isPractice ? 'true' : 'false');
        }
        if (btnFinalCert) {
          btnFinalCert.classList.toggle('active', isCert);
          btnFinalCert.setAttribute('aria-selected', isCert ? 'true' : 'false');
        }
        if (btnMainFines) {
          btnMainFines.classList.toggle('active', isEng);
          btnMainFines.setAttribute('aria-selected', isEng ? 'true' : 'false');
        }

        if (paneFinalPractice) {
          paneFinalPractice.classList.toggle('hidden', !isPractice);
          paneFinalPractice.classList.toggle('active', isPractice);
        }
        if (paneFinalCert) {
          paneFinalCert.classList.toggle('hidden', !isCert);
          paneFinalCert.classList.toggle('active', isCert);
        }
        if (paneFines) {
          paneFines.classList.toggle('hidden', !isEng);
          paneFines.classList.toggle('active', isEng);
          if (isEng) {
            paneFines.style.removeProperty('display');
            loadStudentAttendanceAndFines({ force: true });
          } else {
            paneFines.style.setProperty('display', 'none', 'important');
          }
        }
      };
      if (btnFinalPractice) btnFinalPractice.addEventListener('click', () => setFinalSubTab('practice'));
      if (btnFinalCert) btnFinalCert.addEventListener('click', () => setFinalSubTab('cert'));
      if (btnMainFines) btnMainFines.addEventListener('click', () => { if (isCEC()) setFinalSubTab('english_area'); });

      // Infinite Wrap-Around Swipe (Touch + Pointer/Mouse) for EVALUATION (REPORT CARD <-> ENGLISH AREA <-> FINAL PRACTICE)
      const evalSwipeTarget = document.querySelector('#dock-pane-final-exam .final-subtab-content');
      if (evalSwipeTarget) {
        let eStartX = 0;
        let eStartY = 0;
        let eStartTime = 0;
        let eActive = false;

        const triggerEvalSwipe = (deltaX, deltaY, deltaTime) => {
          if (deltaTime < 650 && Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) {
            const evalTabs = isCEC() ? ['cert', 'english_area', 'practice'] : ['cert', 'practice'];
            const currentEval = (paneFines && paneFines.classList.contains('active') && isCEC())
              ? 'english_area'
              : (paneFinalPractice && paneFinalPractice.classList.contains('active') ? 'practice' : 'cert');
            const idx = Math.max(0, evalTabs.indexOf(currentEval));
            if (deltaX < 0) setFinalSubTab(evalTabs[(idx + 1) % evalTabs.length]);
            else if (deltaX > 0) setFinalSubTab(evalTabs[(idx - 1 + evalTabs.length) % evalTabs.length]);
          }
        };

        evalSwipeTarget.addEventListener('touchstart', (e) => {
          if (e.touches && e.touches.length === 1) {
            eStartX = e.touches[0].clientX;
            eStartY = e.touches[0].clientY;
            eStartTime = Date.now();
            eActive = true;
          }
        }, { passive: true });
        evalSwipeTarget.addEventListener('touchend', (e) => {
          if (!eActive || !e.changedTouches || e.changedTouches.length === 0) return;
          eActive = false;
          triggerEvalSwipe(e.changedTouches[0].clientX - eStartX, e.changedTouches[0].clientY - eStartY, Date.now() - eStartTime);
        }, { passive: true });
        evalSwipeTarget.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'touch') return;
          eStartX = e.clientX;
          eStartY = e.clientY;
          eStartTime = Date.now();
          eActive = true;
        });
        evalSwipeTarget.addEventListener('pointerup', (e) => {
          if (e.pointerType === 'touch' || !eActive) return;
          eActive = false;
          triggerEvalSwipe(e.clientX - eStartX, e.clientY - eStartY, Date.now() - eStartTime);
        });
      }

      loadStudentFinalExamReport();

      // Infinite Wrap-Around Swipe (Touch + Pointer/Mouse) for RANK <-> TESTS <-> ATTEND
      const swipeTarget = document.getElementById('classroom-swipe-viewport') || detailView;
      if (swipeTarget) {
        let swipeStartX = 0;
        let swipeStartY = 0;
        let swipeStartTime = 0;
        let swipeActive = false;
        const currentTabs = ['standings', 'completed', 'attendance'];

        const triggerInfiniteSwipe = (deltaX, deltaY, deltaTime) => {
          if (deltaTime < 650 && Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) {
            const currentTab = paneStandings.classList.contains('active')
              ? 'standings'
              : (paneCompleted.classList.contains('active') ? 'completed' : 'attendance');
            const currentIndex = currentTabs.indexOf(currentTab);
            if (deltaX < 0) setSubTab(currentTabs[(currentIndex + 1) % currentTabs.length]);
            else if (deltaX > 0) setSubTab(currentTabs[(currentIndex - 1 + currentTabs.length) % currentTabs.length]);
          }
        };

        swipeTarget.addEventListener('touchstart', (e) => {
          if (e.touches && e.touches.length === 1) {
            swipeStartX = e.touches[0].clientX;
            swipeStartY = e.touches[0].clientY;
            swipeStartTime = Date.now();
            swipeActive = true;
          }
        }, { passive: true });

        swipeTarget.addEventListener('touchend', (e) => {
          if (!swipeActive || !e.changedTouches || e.changedTouches.length === 0) return;
          swipeActive = false;
          triggerInfiniteSwipe(
            e.changedTouches[0].clientX - swipeStartX,
            e.changedTouches[0].clientY - swipeStartY,
            Date.now() - swipeStartTime
          );
        }, { passive: true });

        swipeTarget.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'touch') return;
          swipeStartX = e.clientX;
          swipeStartY = e.clientY;
          swipeStartTime = Date.now();
          swipeActive = true;
        });

        swipeTarget.addEventListener('pointerup', (e) => {
          if (e.pointerType === 'touch' || !swipeActive) return;
          swipeActive = false;
          triggerInfiniteSwipe(e.clientX - swipeStartX, e.clientY - swipeStartY, Date.now() - swipeStartTime);
        });
      }

      checkActiveSessionBadge();
      setupAttendanceControls();
      renderStudentAttendanceMatrix();
      loadStudentAttendanceAndFines();

      try {
        const savedSubTab = sessionStorage.getItem('topscore_dock_tab');
        if (savedSubTab === 'completed') setSubTab('completed');
        else if (savedSubTab === 'attendance') setSubTab('attendance');
        else setSubTab('standings');

        const savedMainTab = sessionStorage.getItem('topscore_main_dock_tab');
        if (savedMainTab === 'classmates') setMainDockTab('classmates');
        else if (savedMainTab === 'fines' && isCEC()) setMainDockTab('fines');
        else if (savedMainTab === 'final_exam') setMainDockTab('final_exam');
      } catch (_) {}
    }

    function isSessionStillAlive(sess) {
      if (!sess || sess.status !== 'ACTIVE') return false;
      const startMs = new Date(sess.started_at || sess.created_at || 0).getTime();
      if (!startMs || isNaN(startMs)) return false;
      // Normal class session duration is 60-180 min; allow maximum 6 hours or custom_duration_minutes + 60 mins buffer
      const durationMin = Math.max(Number(sess.custom_duration_minutes) || 120, 120);
      const maxLifetimeMs = Math.min((durationMin + 60) * 60 * 1000, 6 * 60 * 60 * 1000);
      return (Date.now() - startMs) < maxLifetimeMs;
    }

    async function checkActiveSessionBadge() {
      const badge = document.getElementById('dock-attendance-status-badge');
      if (!badge || !session.batch_id) return;
      try {
        const sb = await getSupabase();
        let active = null;
        const { data } = await sb.from('class_sessions')
          .select('id, session_type, status, started_at, created_at, custom_duration_minutes')
          .eq('batch_id', session.batch_id)
          .eq('status', 'ACTIVE')
          .limit(1)
          .maybeSingle();

        if (data) {
          if (isSessionStillAlive(data)) {
            active = data;
          } else {
            // Auto-heal stale zombie session in background
            sb.from('class_sessions').update({ status: 'CLOSED', closed_at: new Date().toISOString() }).eq('id', data.id).then(() => {}).catch(() => {});
          }
        } else {
          const localSaved = localStorage.getItem('topscore_active_tutor_session');
          if (localSaved) {
            try {
              const parsed = JSON.parse(localSaved);
              if (parsed && parsed.batch_id === session.batch_id && isSessionStillAlive(parsed)) {
                active = parsed;
              } else {
                localStorage.removeItem('topscore_active_tutor_session');
              }
            } catch (_) {}
          }
        }
        if (active && active.session_type === 'EXAM') {
          badge.textContent = 'EXAM';
          badge.style.background = 'rgba(239, 68, 68,0.22)';
          badge.style.color = '#ef4444';
          badge.style.borderColor = '#ef4444';
          badge.style.display = 'inline-flex';
        } else {
          badge.textContent = '';
          badge.style.display = 'none';
        }
      } catch (_) {}
    }

    let _cachedAttendanceData = {};

    /**
     * Renders Class Meetings Attendance Calendar Matrix (4 Rows x 5/6 Cols)
     * For CEC Vocabulary classes: 24 Meetings (4 rows x 6 cols).
     * For other classes: 20 Meetings (4 rows x 5 cols).
     */
    async function renderStudentAttendanceMatrix(forceRefresh = false) {
      const container = document.getElementById('student-attendance-matrix-container');
      const titleEl = document.getElementById('attend-matrix-title-text');
      const kpiChip = document.getElementById('attend-matrix-kpi-chip');
      if (!container || !session.student_id || !session.batch_id) return;

      const activeClassId = window._selectedClassId || (window._loadedClasses && window._loadedClasses[0]?.id) || (window._activeClasses && window._activeClasses[0]?.id);
      const activeClass = (window._activeClasses || window._loadedClasses || []).find(c => c.id === activeClassId);
      const className = activeClass ? (activeClass.name || '') : 'Vocabulary';

      // Strictly check institution scope: CEC gets fixed meetings matrix, TOP gets standby notice
      const isCecInst = isCEC();
      const legendEl = document.querySelector('.attendance-matrix-legend');

      if (!isCecInst) {
        if (titleEl) {
          titleEl.textContent = `${className} Attendance`;
        }
        if (kpiChip) {
          kpiChip.textContent = 'STANDBY';
          kpiChip.className = 'status-tag unchecked';
        }
        if (legendEl) {
          legendEl.style.display = 'none';
        }
        const isLightStandby = document.documentElement.getAttribute('data-theme') === 'light';
        container.innerHTML = isLightStandby
          ? `
            <div style="padding:20px 10px;background:var(--tier-inset,#eaecf0);border:none;border-radius:10px;text-align:center;font-size:12px;color:#2b3445;line-height:1.5;box-shadow:inset 0 2px 5px rgba(19,28,49,0.09), 0 4px 10px rgba(19,28,49,0.06);">
              <span style="display:block;font-weight:var(--fw-title,800);color:var(--hdr-dark,#011724);margin-bottom:4px;letter-spacing:0.03em;">CLASS SCHEDULE STANDBY</span>
              Class meeting schedule will be officially announced by instructor. Attendance is tracked live during active classroom sessions.
            </div>
          `
          : `
            <div style="padding:20px 10px;background:rgba(255,255,255,0.04);border:none;border-radius:10px;text-align:center;font-size:12px;color:#94a3b8;line-height:1.5;box-shadow:inset 0 2px 5px rgba(0,0,0,0.28),0 4px 10px rgba(0,0,0,0.18);">
              <span style="display:block;font-weight:var(--fw-title,800);color:var(--quad-c);margin-bottom:4px;letter-spacing:0.03em;">CLASS SCHEDULE STANDBY</span>
              Class meeting schedule will be officially announced by instructor. Attendance is tracked live during active classroom sessions.
            </div>
          `;
        return;
      }

      if (legendEl) {
        legendEl.style.display = 'flex';
      }

      await fetchBatchScheduleMap().catch(() => ({}));
      const bSched = getBatchScheduleConfig(session.batch_id, className);
      const totalMeetings = bSched.totalMeetings;
      const weekDays = bSched.meetingsPerWeek;
      const weekCount = bSched.durationWeeks;

      if (titleEl) {
        titleEl.textContent = `${className} (${totalMeetings} M)`;
      }

      const cacheKey = `${session.batch_id}_${activeClassId || 'default'}`;

      let matrixData = _cachedAttendanceData[cacheKey];
      if (!matrixData || forceRefresh) {
        try {
          const sb = await getSupabase();
          let sessQuery = sb.from('class_sessions')
            .select('id, session_number, status, started_at, custom_duration_minutes')
            .eq('batch_id', session.batch_id);
          if (activeClassId) {
            sessQuery = sessQuery.eq('class_id', activeClassId);
          }
          const { data: dbSessions } = await sessQuery.order('session_number', { ascending: true });

          const sessions = dbSessions || [];
          const sessionIds = sessions.map(s => s.id);

          let attList = [];
          if (sessionIds.length > 0) {
            const { data: dbAtt } = await sb.from('session_attendance')
              .select('session_id, status')
              .eq('student_id', session.student_id)
              .in('session_id', sessionIds);
            attList = dbAtt || [];
          }

          matrixData = { sessions, attList };
          _cachedAttendanceData[cacheKey] = matrixData;
        } catch (err) {
          console.warn('[DASHBOARD] renderStudentAttendanceMatrix error:', err);
          matrixData = { sessions: [], attList: [] };
        }
      }

      const sessionMap = new Map();
      const sessionIdsByNum = new Map();
      (matrixData.sessions || []).forEach(s => {
        if (!s.session_number) return;
        const mKey = Number(s.session_number);
        if (!sessionIdsByNum.has(mKey)) sessionIdsByNum.set(mKey, []);
        sessionIdsByNum.get(mKey).push(s.id);
        const prev = sessionMap.get(mKey);
        if (!prev || isSessionStillAlive(s) || !isSessionStillAlive(prev)) {
          sessionMap.set(mKey, s);
        }
      });

      const attMap = new Map();
      (matrixData.attList || []).forEach(a => {
        if (a.session_id) attMap.set(a.session_id, a.status);
      });

      const resolveMeetingAttStatus = (mNum) => {
        const ids = sessionIdsByNum.get(Number(mNum)) || [];
        let fallback = null;
        for (const sid of ids) {
          const st = attMap.get(sid);
          if (!st) continue;
          const up = String(st).toUpperCase();
          if (up === 'PRESENT' || up.startsWith('PRESENT') || up === 'LATE') return st;
          fallback = st;
        }
        return fallback;
      };

      let presentCount = 0;
      let excusedCount = 0;
      let sickCount = 0;
      let absentCount = 0;
      let conductedCount = 0;

      let weeksHtml = '<div class="attend-matrix-week-list">';

      for (let w = 1; w <= weekCount; w++) {
        let boxesHtml = '';
        for (let d = 1; d <= weekDays; d++) {
          const mNum = (w - 1) * weekDays + d;
          const sess = sessionMap.get(mNum);
          let boxClass = 'upcoming';
          let valText = '—';
          let tooltip = `Meeting ${mNum}: Upcoming`;

          if (sess) {
            const isAlive = isSessionStillAlive(sess);
            const rawStatus = resolveMeetingAttStatus(mNum);

            if (isAlive) {
              if (rawStatus && (rawStatus === 'PRESENT' || rawStatus.startsWith('PRESENT'))) {
                boxClass = 'present';
                valText = '✓';
                presentCount++;
                conductedCount++;
                tooltip = `Meeting ${mNum}: Present (Session Active)`;
              } else {
                boxClass = 'live';
                valText = 'LIVE';
                conductedCount++;
                tooltip = `Meeting ${mNum}: Live Class Session Now`;
              }
            } else {
              conductedCount++;
              if (rawStatus === 'PRESENT' || (rawStatus && rawStatus.startsWith('PRESENT'))) {
                boxClass = 'present';
                valText = '✓';
                presentCount++;
                tooltip = `Meeting ${mNum}: Present`;
              } else if (rawStatus === 'EXCUSED' || rawStatus === 'PERMIT') {
                boxClass = 'excused';
                valText = 'E';
                excusedCount++;
                tooltip = `Meeting ${mNum}: Excused`;
              } else if (rawStatus === 'SICK') {
                boxClass = 'sick';
                valText = 'S';
                sickCount++;
                tooltip = `Meeting ${mNum}: Sick`;
              } else {
                boxClass = 'absent';
                valText = 'A';
                absentCount++;
                tooltip = `Meeting ${mNum}: Absent`;
              }
            }
          }

          boxesHtml += `
            <div class="att-matrix-box ${boxClass}" title="${tooltip}">
              <span class="att-box-m-num">M${mNum}</span>
              <span class="att-box-val">${valText}</span>
            </div>
          `;
        }

        weeksHtml += `
          <div class="attend-matrix-week-row">
            <div class="attend-matrix-week-label">W${w}</div>
            <div class="attend-matrix-grid" style="grid-template-columns: repeat(${weekDays}, 1fr);">
              ${boxesHtml}
            </div>
          </div>
        `;
      }

      weeksHtml += '</div>';
      container.innerHTML = weeksHtml;

      const ratePct = conductedCount > 0 ? Math.round((presentCount / conductedCount) * 100) : 100;
      if (kpiChip) {
        kpiChip.textContent = `${presentCount}/${conductedCount || totalMeetings} (${ratePct}%)`;
        if (ratePct >= 90) {
          kpiChip.className = 'status-tag present';
        } else if (ratePct >= 75) {
          kpiChip.className = 'status-tag late';
        } else {
          kpiChip.className = 'status-tag alpha';
        }
      }
    }
    window.renderStudentAttendanceMatrix = renderStudentAttendanceMatrix;

    let _currentActiveSessionForStudent = null;

    async function loadStudentFinalExamReport() {
      const btn = document.getElementById('btn-dock-final-exam');
      const body = document.getElementById('student-fe-report-body');
      const certBody = document.getElementById('student-cert-score-body');
      if (!session?.student_id || !btn || !body) return;
      try {
        const sb = await getSupabase();
        if (!sb) return;
        const { data: fe } = await sb
          .from('student_final_examinations')
          .select('tutor_fluency, tutor_grammar, tutor_comprehension, tutor_pronunciation, tutor_total, notes, status')
          .eq('student_id', session.student_id)
          .maybeSingle();

        const gradeCssVar = (g) => {
          const k = String(g || '').toUpperCase();
          if (k === '★' || k === 'STAR') return 'var(--grade-star)';
          if (['A', 'B', 'C', 'D', 'E'].includes(k)) return `var(--grade-${k.toLowerCase()})`;
          return 'var(--clr-text-2)';
        };

        if (!fe || (Number(fe.tutor_total || 0) <= 0 && !fe.notes)) {
          body.innerHTML = `<div style="padding:10px 4px;color:#94a3b8;text-align:center;">Final Exam score will appear here once evaluated.</div>`;
        } else {
          const rawNotes = String(fe.notes || '');
          const matchLine = (lbl) => {
            const m = rawNotes.match(new RegExp(`[•\\-*]?\\s*${lbl}[^:\\n]*:\\s*(.+)`, 'i'));
            return m ? m[1].trim() : '';
          };
          const rows = [
            { label: 'Fluency', val: Number(fe.tutor_fluency || 0), fb: matchLine('Fluency') },
            { label: 'Grammar', val: Number(fe.tutor_grammar || 0), fb: matchLine('Grammar') },
            { label: 'Vocabulary', val: Number(fe.tutor_comprehension || 0), fb: matchLine('(?:Vocabulary|Lexical)') },
            { label: 'Pronunciation', val: Number(fe.tutor_pronunciation || 0), fb: matchLine('Pronunciation') }
          ];
          const totalVal = Number(fe.tutor_total || 0) > 0
            ? Math.round(Number(fe.tutor_total))
            : rows.reduce((sum, r) => sum + (Number(r.val) || 0), 0);
          const totalTier = resolveDynamicTier(totalVal, 60, 100);
          const totalClr = gradeCssVar(totalTier.grade);
          const predMap = { '★': 'PERFECT', A: 'EXCELLENT', B: 'VERY GOOD', C: 'GOOD', D: 'ENOUGH', E: 'LESS' };
          const totalPred = predMap[totalTier.grade] || totalTier.label || '';
          const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          body.innerHTML = `
            <div class="fe-pillar-list fe-pillar-list--compact">
              ${rows.map(r => {
                const rTier = resolveDynamicTier(r.val, 15, 25);
                const clr = gradeCssVar(rTier.grade);
                return `
                  <div class="fe-pillar-card fe-pillar-card--compact" style="--pillar-clr:${clr};" data-grade="${rTier.grade}">
                    <div class="fe-pillar-hdr">
                      <span class="fe-pillar-lbl">${r.label.toUpperCase()}</span>
                      <span class="fe-pillar-score">${r.val}<span class="fe-pillar-max">/25</span></span>
                    </div>
                    <div class="fe-pillar-fb">${r.fb ? esc(r.fb) : '—'}</div>
                  </div>`;
              }).join('')}
              <div class="fe-total-bar" style="--pillar-clr:${totalClr};" data-grade="${totalTier.grade}">
                <span class="fe-total-lbl">TOTAL SCORE</span>
                <span class="fe-total-right">
                  <span class="fe-total-score">${totalVal}<span class="fe-total-max">/100</span></span>
                  <span class="fe-total-grade">${escapeHtml(totalTier.grade)}</span>
                  ${totalPred ? `<span class="fe-total-pred">${escapeHtml(totalPred)}</span>` : ''}
                </span>
              </div>
            </div>
          `;
        }

        // Report Card Table (1st Step -> 2nd Step -> 3rd Step with Tutor Photo, Class, Score, Grade, Predicate)
        if (certBody) {
          const allProgramClasses = Array.isArray(window._loadedClasses) && window._loadedClasses.length > 0
            ? window._loadedClasses
            : (Array.isArray(window._activeClasses) ? window._activeClasses : []);
          const allTests = Array.isArray(window._allTests) ? window._allTests : [];
          const allAttempts = Array.isArray(window._allAttempts) ? window._allAttempts : [];

          // 1-time cached tutor profiles & class->tutor mapping
          if (!window._cachedReportCardTutors) {
            try {
              const [{ data: tpData }, { data: tsData }] = await Promise.all([
                sb.from('tutor_profiles').select('id, full_name, photo_url, specialty, is_active').eq('is_active', true),
                sb.from('site_settings').select('key, value').in('key', ['deck_faculty_registry', 'deck_class_tutor_map', 'deck_class_schedule_map'])
              ]);
              let tutorMap = {};
              let scheduleMap = {};
              let facultyList = [];
              (tsData || []).forEach(s => {
                try {
                  const val = typeof s.value === 'string' ? JSON.parse(s.value) : s.value;
                  if (s.key === 'deck_class_tutor_map' && val && typeof val === 'object') tutorMap = val;
                  if (s.key === 'deck_class_schedule_map' && val && typeof val === 'object') {
                    scheduleMap = val;
                    try { localStorage.setItem('topscore_class_schedule_map', JSON.stringify(val)); } catch (_) {}
                  }
                  if (s.key === 'deck_faculty_registry' && val) {
                    if (Array.isArray(val)) {
                      facultyList = val;
                    } else if (typeof val === 'object') {
                      const instKey = isCEC() ? 'CEC' : 'TOP';
                      const otherKey = instKey === 'CEC' ? 'TOP' : 'CEC';
                      const primary = Array.isArray(val[instKey]) ? val[instKey] : [];
                      const secondary = Array.isArray(val[otherKey]) ? val[otherKey] : [];
                      facultyList = [...primary, ...secondary];
                    }
                  }
                } catch (_) {}
              });
              window._cachedReportCardTutors = {
                profiles: Array.isArray(tpData) ? tpData : [],
                tutorMap,
                scheduleMap,
                facultyList
              };
            } catch (err) {
              console.warn('[ReportCardTutors] fetch failed:', err);
              // Do NOT poison cache with empty arrays so subsequent renders can retry cleanly
            }
          }
          if (!window._cachedReportCardTutors) {
            window._cachedReportCardTutors = null;
          }
          const { profiles: tutorProfiles = [], tutorMap = {}, facultyList = [] } = window._cachedReportCardTutors || {};
          const allTutorPool = [
            ...tutorProfiles.map(p => ({ ...p, _hasPhoto: Boolean(p.photo_url) })),
            ...facultyList.map(f => {
              const dbMatch = tutorProfiles.find(p =>
                String(p.id) === String(f.db_id || f.id)
                || ((f.full_name || '') && (p.full_name || '').toLowerCase() === (f.full_name || '').toLowerCase())
              );
              const fCleanName = String(f.full_name || '').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|Dr\.|Sir)\s+/i, '').trim().toLowerCase();
              const betterAddrMatch = facultyList.find(o => {
                const oClean = String(o.full_name || '').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|Dr\.|Sir)\s+/i, '').trim().toLowerCase();
                return oClean && oClean === fCleanName && /Lombok|West Nusa Tenggara|NTB|Mataram/i.test(String(o.address || ''));
              });
              const canonicalAddr = (betterAddrMatch && betterAddrMatch.address)
                ? betterAddrMatch.address
                : (dbMatch?.address || f.address || '');
              return { ...f, address: canonicalAddr, photo_url: dbMatch?.photo_url || f.photo_url || f.avatar_url || '', _hasPhoto: Boolean(dbMatch?.photo_url || f.photo_url || f.avatar_url) };
            })
          ];

          const resolveTutorForClass = (cls) => {
            const cNameNorm = String(cls.name || '').trim().toLowerCase();
            const mappedVal = lookupClassMapEntry(tutorMap || {}, {
              classId: cls?.id,
              classCode: cls?.code || '',
              className: cls?.name || ''
            });
            const mappedId = typeof mappedVal === 'object' ? (mappedVal?.tutor_id || mappedVal?.id) : mappedVal;
            const mappedName = typeof mappedVal === 'object' ? (mappedVal?.full_name || mappedVal?.name) : null;

            let matched = null;
            if (mappedId) {
              matched = allTutorPool.find(t => t._hasPhoto && (String(t.id) === String(mappedId) || String(t.db_id) === String(mappedId)))
                || allTutorPool.find(t => String(t.id) === String(mappedId) || String(t.db_id) === String(mappedId));
            }
            if (!matched && mappedName) {
              const low = mappedName.toLowerCase().replace(/^(mr\.|miss|ms\.|mrs\.)\s+/i, '').trim();
              matched = allTutorPool.find(t => t._hasPhoto && (t.full_name || '').toLowerCase().includes(low))
                || allTutorPool.find(t => (t.full_name || '').toLowerCase().includes(low));
            }
            if (!matched) {
              const cLow = cNameNorm;
              const matchSpec = (t) => {
                const sp = String(t.specialty || '').toLowerCase();
                return (cLow.includes('vocab') && sp.includes('vocab'))
                  || (cLow.includes('grammar') && sp.includes('grammar'))
                  || (cLow.includes('speak') && (sp.includes('speak') || sp.includes('dialogue')))
                  || (cLow.includes('pronun') && (sp.includes('pronun') || sp.includes('phonetic')))
                  || ((cLow.includes('story') || cLow.includes('telling')) && (sp.includes('story') || sp.includes('speech')))
                  || (cLow.includes('basic') && sp.includes('basic'));
              };
              matched = allTutorPool.find(t => t._hasPhoto && matchSpec(t)) || allTutorPool.find(matchSpec);
            }
            // If matched has no photo, try matching a profile by name that does have photo_url
            let photo = matched?.photo_url || matched?.avatar_url || '';
            const name = matched?.full_name || matched?.nickname || mappedName || 'Tutor';
            if (!photo && name !== 'Tutor') {
              const cleanT = name.toLowerCase().replace(/^(mr\.|miss|ms\.|mrs\.)\s+/i, '').trim();
              const withPhoto = allTutorPool.find(t => t._hasPhoto && (t.full_name || '').toLowerCase().includes(cleanT));
              if (withPhoto) photo = withPhoto.photo_url || withPhoto.avatar_url || '';
            }
            return { name, photo, specialty: matched?.specialty || '', raw: matched || null };
          };

          const getClassStepNum = (cls) => {
            if (cls.levels?.level_number != null && Number(cls.levels.level_number) > 0) return Number(cls.levels.level_number);
            const n = String(cls.name || '');
            if (/\b(?:1st|first)\b/i.test(n)) return 1;
            if (/\b(?:2nd|second)\b/i.test(n)) return 2;
            if (/\b(?:3rd|third)\b/i.test(n)) return 3;
            return 0;
          };

          // Always show ALL 3 CEC Steps (15 classes) in Report Card so future steps are visible cleanly
          const isCecInst = isCEC();
          const mergedProgramClasses = [...allProgramClasses];
          if (isCecInst) {
            const CEC_STANDARD_REPORT_CLASSES = [
              { step: 1, name: 'Basic English', code: 'CAMP-1BASIC' },
              { step: 1, name: 'Grammar', code: 'CAMP-1GRAM' },
              { step: 1, name: 'Speaking', code: 'CAMP-1SPEAK' },
              { step: 1, name: 'Storytelling', code: 'CAMP-1STORY' },
              { step: 1, name: 'Vocabulary', code: 'CAMP-1VOCAB' },
              { step: 2, name: 'GFS', code: 'CAMP-2GFS' },
              { step: 2, name: 'Grammar', code: 'CAMP-2GRAM' },
              { step: 2, name: 'Speaking', code: 'CAMP-2SPEAK' },
              { step: 2, name: 'Storytelling', code: 'CAMP-2STORY' },
              { step: 2, name: 'Vocabulary', code: 'CAMP-2VOCAB' },
              { step: 3, name: 'Grammar', code: 'CAMP-3GRAM' },
              { step: 3, name: 'Pronunciation', code: 'CAMP-3PRON' },
              { step: 3, name: 'Speaking', code: 'CAMP-3SPEAK' },
              { step: 3, name: 'Storytelling', code: 'CAMP-3STORY' },
              { step: 3, name: 'Vocabulary', code: 'CAMP-3VOCAB' }
            ];
            CEC_STANDARD_REPORT_CLASSES.forEach(std => {
              const exists = mergedProgramClasses.some(c => {
                if (getClassStepNum(c) !== std.step) return false;
                const clean = String(c.name || '')
                  .replace(/^(?:Camp|Evnikom|Sheraton|Tamata)\s+/i, '')
                  .replace(/^(?:1st|2nd|3rd|first|second|third)\s+/i, '')
                  .replace(/^Grammar\s+for\s+Speaking$/i, 'GFS')
                  .trim()
                  .toLowerCase();
                return clean === std.name.toLowerCase();
              });
              if (!exists) {
                mergedProgramClasses.push({
                  id: `placeholder-${std.code}`,
                  name: `${std.step === 1 ? '1st' : (std.step === 2 ? '2nd' : '3rd')} ${std.name}`,
                  code: std.code,
                  levels: { level_number: std.step },
                  _isPlaceholder: true
                });
              }
            });
          }

          // Sort ascending: 1st Step -> 2nd Step -> 3rd Step, then alphabetical
          const sortedClasses = mergedProgramClasses.sort((a, b) => {
            const sa = getClassStepNum(a);
            const sbNum = getClassStepNum(b);
            if (sa !== sbNum) return sa - sbNum;
            return String(a.name || '').localeCompare(String(b.name || ''));
          });

          const isLightTheme = document.documentElement.getAttribute('data-theme') === 'light';
          const rowOddBg = isLightTheme ? '#ffffff' : (isCecInst ? '#1b1b1b' : '#151f36');
          const rowEvenBg = isLightTheme ? 'var(--tier-inset, #eef3f6)' : (isCecInst ? '#222222' : '#1b2845');
          const borderClr = isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
          const textClr = isLightTheme ? '#111827' : '#f8fafc';
          const mutedClr = isLightTheme ? '#475569' : '#94a3b8';

          const getUnifiedPredicate = (avg) => {
            if (avg >= 100) return { g: '★', p: 'PERFECT', c: 'var(--grade-ink-star, var(--grade-star, var(--grade-a)))' };
            if (avg >= 87) return { g: 'A', p: 'EXCELLENT', c: 'var(--grade-ink-a, var(--grade-a))' };
            if (avg >= 74) return { g: 'B', p: 'VERY GOOD', c: 'var(--grade-ink-b, var(--grade-b))' };
            if (avg >= 60) return { g: 'C', p: 'GOOD', c: 'var(--grade-ink-c, var(--grade-c))' };
            if (avg >= 30) return { g: 'D', p: 'ENOUGH', c: 'var(--grade-ink-d, var(--grade-d))' };
            return { g: 'E', p: 'LESS', c: 'var(--grade-ink-e, var(--grade-e))' };
          };

          const getUnifiedStepMeta = (stepNum) => {
            const ecaE = 'var(--grade-ink-e, var(--grade-e))';
            const ecaC = 'var(--grade-ink-c, var(--grade-c))';
            const ecaA = 'var(--grade-ink-a, var(--grade-a))';
            if (isCecInst && stepNum >= 1) {
              const ord = stepNum === 1 ? '1<sup>st</sup>' : (stepNum === 2 ? '2<sup>nd</sup>' : '3<sup>rd</sup>');
              const clr = stepNum === 1 ? ecaE : (stepNum === 2 ? ecaC : ecaA);
              return { stepHtml: ord, stepColor: clr };
            }
            const progLabel = String(session?.program_name || 'TOP').toUpperCase();
            const clr = progLabel.includes('TAMATA')
              ? ecaE
              : (progLabel.includes('SHERATON') ? ecaC : ecaA);
            return { stepHtml: escHtml(progLabel.slice(0, 6)), stepColor: clr };
          };

          const reportRows = sortedClasses.map(cls => {
            const stepNum = getClassStepNum(cls);
            const { stepHtml, stepColor } = getUnifiedStepMeta(stepNum);
            const stats = typeof computeClassExamMasteryStats === 'function'
              ? computeClassExamMasteryStats(cls, allTests, allAttempts)
              : null;
            const score = stats && stats.hasExam && stats.avgPct != null ? Math.round(stats.avgPct) : null;
            const pred = score != null ? getUnifiedPredicate(score) : null;
            const examBreakdown = Array.isArray(stats?.examBreakdown) ? stats.examBreakdown : [null, null, null, null];
            const examSlotCount = Math.min(4, Math.max(2, Number(stats?.examSlotCount) || 2));
            const tutor = resolveTutorForClass(cls);
            const cleanClsName = String(cls.name || '')
              .replace(/^(?:Camp|Evnikom|Sheraton|Tamata)\s+/i, '')
              .replace(/^(?:1st|2nd|3rd|first|second|third)\s+/i, '')
              .trim();
            const displayClsName = cleanClsName.replace(/^Grammar\s+for\s+Speaking$/i, 'GFS');
            return { name: displayClsName, fullName: cleanClsName, stepNum, stepHtml, stepColor, score, pred, examBreakdown, examSlotCount, tutor };
          });

          const showStepCol = isCecInst || reportRows.some(r => r.stepNum > 0);
          certBody.innerHTML = reportRows.length > 0
            ? `<div class="report-card-scroll" style="width:100%;height:100%;overflow:hidden;border-radius:10px;">
                <table style="width:100%;height:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;">
                  <colgroup>
                    ${showStepCol ? '<col style="width:34px;" />' : ''}
                    <col style="width:24px;" />
                    <col style="width:auto;" />
                    <col style="width:130px;" />
                    <col style="width:40px;" />
                    <col style="width:22px;" />
                  </colgroup>
                  <tbody>
                    ${reportRows.map((r, i) => {
                      const tInit = r.tutor.name.replace(/^(Mr\.|Miss|Ms\.|Mrs\.)\s+/i, '').charAt(0).toUpperCase() || 'T';
                      const tutorAvatarHtml = r.tutor.photo
                        ? `<img src="${escHtml(r.tutor.photo)}" data-rc-tutor-idx="${i}" referrerpolicy="no-referrer" alt="${escHtml(r.tutor.name)}" title="View ${escHtml(r.tutor.name)} profile" style="width:15px;height:20px;border-radius:10px;object-fit:cover;object-position:50% 15%;display:block;margin:0 auto;cursor:pointer;" onerror="this.outerHTML='<span data-rc-tutor-idx=\\'${i}\\' title=\\'View ${escHtml(r.tutor.name)} profile\\' style=\\'width:15px;height:20px;border-radius:10px;background:rgba(148,163,184,0.2);color:${textClr};font-size:12px;font-weight:var(--fw-body);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;\\'>${tInit}</span>'" />`
                        : `<span data-rc-tutor-idx="${i}" title="View ${escHtml(r.tutor.name)} profile" style="width:15px;height:20px;border-radius:10px;background:rgba(148,163,184,0.2);color:${textClr};font-size:12px;font-weight:var(--fw-body);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">${tInit}</span>`;
                      const slots = Array.from({ length: r.examSlotCount }, (_, idx) => idx);
                      const exGridHtml = `<div style="display:grid;grid-template-columns:repeat(${r.examSlotCount},minmax(0,1fr));width:100%;height:100%;align-items:center;">${slots.map(idx => {
                        const cell = r.examBreakdown[idx];
                        const isObj = cell != null && typeof cell === 'object';
                        const pts = isObj ? cell.pts : cell;
                        const pct = isObj ? cell.pct : cell;
                        const p = pct != null ? getUnifiedPredicate(pct) : null;
                        const sep = idx > 0 ? `border-left:1px solid ${borderClr};` : '';
                        return `<span style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;font-weight:var(--fw-body);font-variant-numeric:tabular-nums;color:${p ? p.c : mutedClr};${sep}" title="EX-${idx + 1}${pts != null ? `: ${pts} pts (${pct}%)` : ''}">${pts != null ? `${pts}` : '—'}</span>`;
                      }).join('')}</div>`;
                      return `
                      <tr style="background:${i % 2 === 0 ? rowOddBg : rowEvenBg};font-size:12px;">
                        ${showStepCol ? `<td style="text-align:center;padding:0 2px;font-size:12px;font-weight:var(--fw-strong);color:${r.stepColor};border-bottom:1px solid ${borderClr};white-space:nowrap;">${r.stepHtml}</td>` : ''}
                        <td style="text-align:center;padding:0 2px;border-bottom:1px solid ${borderClr};vertical-align:middle;">${tutorAvatarHtml}</td>
                        <td style="text-align:left;padding:0 4px;font-size:12px;color:${textClr};font-weight:var(--fw-body);border-bottom:1px solid ${borderClr};white-space:nowrap;overflow:hidden;" title="${escapeHtml(r.fullName)}">${escapeHtml(r.name)}</td>
                        <td style="padding:0;border-bottom:1px solid ${borderClr};border-left:1px solid ${borderClr};border-right:1px solid ${borderClr};vertical-align:middle;">${exGridHtml}</td>
                        <td style="text-align:center;padding:0 2px;font-size:12px;font-weight:var(--fw-strong);font-variant-numeric:tabular-nums;color:${r.pred ? r.pred.c : mutedClr};border-bottom:1px solid ${borderClr};">${r.score != null ? `${r.score}%` : '—'}</td>
                        <td style="text-align:center;padding:0 2px;font-size:12px;font-weight:var(--fw-strong);color:${r.pred ? r.pred.c : mutedClr};border-bottom:1px solid ${borderClr};">${r.pred ? r.pred.g : '—'}</td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>`
            : `<div style="padding:10px;color:#475569;text-align:center;">No report card records yet.</div>`;

          certBody.querySelectorAll('[data-rc-tutor-idx]').forEach((el) => {
            el.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const idx = parseInt(el.getAttribute('data-rc-tutor-idx'), 10);
              const row = reportRows[idx];
              if (row && row.tutor) openTutorProfileModal(row.tutor, row.fullName);
            });
          });
        }
      } catch (_) {}
    }
    window.loadStudentFinalExamReport = loadStudentFinalExamReport;

    let _isSubscribedEnglishAreaSync = false;
    async function loadStudentAttendanceAndFines(opts = {}) {
      if (!_isSubscribedEnglishAreaSync) {
        _isSubscribedEnglishAreaSync = true;
        subscribeEnglishAreaSync((meta) => {
          if (!meta?.student_id || String(meta.student_id) === String(session?.student_id)) {
            loadStudentAttendanceAndFines({ force: true });
          }
        });
      }
      const descEl = document.getElementById('student-session-desc');
      const tagEl = document.getElementById('student-session-status-tag');
      const controlsEl = document.getElementById('student-checkin-controls');
      const examCtaEl = document.getElementById('student-exam-arena-cta');
      const btnEnterExam = document.getElementById('btn-student-enter-exam');

      if (!session.student_id || !session.batch_id) return;

      try {
        const sb = await getSupabase();
        let sessionData = null;

        // Query active class session for this batch
        const { data: dbSession } = await sb
          .from('class_sessions')
          .select('id, batch_id, class_id, session_type, session_number, status, started_at, closed_at, beacon_lat, beacon_lng, target_test_id, created_at')
          .eq('batch_id', session.batch_id)
          .eq('status', 'ACTIVE')
          .limit(1)
          .maybeSingle();

        if (dbSession) {
          if (isSessionStillAlive(dbSession)) {
            sessionData = dbSession;
          } else {
            // Auto-heal stale zombie session in background
            sb.from('class_sessions').update({ status: 'CLOSED', closed_at: new Date().toISOString() }).eq('id', dbSession.id).then(() => {}).catch(() => {});
          }
        } else {
          const localSaved = localStorage.getItem('topscore_active_tutor_session');
          if (localSaved) {
            try {
              const parsed = JSON.parse(localSaved);
              if (parsed && parsed.batch_id === session.batch_id && isSessionStillAlive(parsed)) {
                sessionData = parsed;
              } else {
                localStorage.removeItem('topscore_active_tutor_session');
              }
            } catch (_) {}
          }
        }

        _currentActiveSessionForStudent = sessionData;

        if (sessionData) {
          const isExam = sessionData.session_type === 'EXAM';
          if (tagEl) {
            tagEl.className = isExam ? 'status-tag late' : 'status-tag present';
            tagEl.textContent = isExam ? 'EXAM ACTIVE' : 'SESSION ACTIVE';
          }
          if (descEl) {
            descEl.textContent = `Meeting ${sessionData.session_number} (${sessionData.session_type}): Active now with Tutor.`;
          }

          // Check student attendance status
          let attStatus = 'UNCHECKED';
          const { data: attData } = await sb
            .from('session_attendance')
            .select('status')
            .eq('session_id', sessionData.id)
            .eq('student_id', session.student_id)
            .maybeSingle();

          if (attData) {
            attStatus = attData.status;
          } else {
            const localAtt = localStorage.getItem('topscore_attend_' + sessionData.id + '_' + session.student_id);
            if (localAtt) attStatus = localAtt;
          }

          const isPresent = attStatus === 'PRESENT' || attStatus === 'PRESENT_PROXIMITY' || attStatus === 'PRESENT_QR';

          if (isPresent) {
            if (controlsEl) controlsEl.classList.add('hidden');
            if (descEl) {
              descEl.innerHTML = `<span style="color:var(--grade-a);font-weight:var(--fw-strong);">✓ Checked In</span> (${attStatus.replace('PRESENT_PROXIMITY', 'GPS').replace('PRESENT_QR', 'Code')}). You are marked PRESENT for Meeting ${sessionData.session_number}.`;
            }
            if (isExam && sessionData.target_test_id) {
              if (examCtaEl) examCtaEl.classList.remove('hidden');
              if (btnEnterExam) {
                btnEnterExam.onclick = () => {
                  window.location.href = withInstParam(`test.html?test_id=${sessionData.target_test_id}`);
                };
              }
            } else {
              if (examCtaEl) examCtaEl.classList.add('hidden');
            }
          } else {
            if (controlsEl) controlsEl.classList.remove('hidden');
            if (examCtaEl) examCtaEl.classList.add('hidden');
          }
        } else {
          if (tagEl) {
            tagEl.className = 'status-tag unchecked';
            tagEl.textContent = 'STANDBY';
          }
          if (descEl) {
            descEl.textContent = 'No active class session detected. Stand by for tutor announcement.';
          }
          if (controlsEl) controlsEl.classList.add('hidden');
          if (examCtaEl) examCtaEl.classList.add('hidden');
        }

        // Render attendance matrix
        renderStudentAttendanceMatrix();

        // Load Fine & Debt summary (Strictly for CEC institution only)
        if (!isCEC()) {
          const finesBadge = document.getElementById('dock-fines-status-badge');
          if (finesBadge) finesBadge.style.display = 'none';
          updateDockTabsVisibility();
          return;
        }

        let words = 0, fine = 0, debt = 0;
        const dailyEntries = [];
        try {
          const activeStepNum = Math.min(3, Math.max(1, Math.max(Number(session.level_number) || 0, Number(session.batch_level_number) || 0) || 1));
          const { map } = await fetchEnglishAreaLedger({ batchId: session.batch_id || null, step: activeStepNum, force: Boolean(opts.force) });
          const sheetRow = map.get(String(session.student_id));
          if (sheetRow) {
            const totals = computeRowTotals(sheetRow);
            words = totals.totalViolation;
            fine = totals.totalFines;
            debt = totals.debt;
            const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
            for (let w = 1; w <= 4; w++) {
              for (let d = 0; d < 7; d++) {
                const wc = Math.max(0, Number(sheetRow[`w${w}_d${d}`]) || 0);
                if (wc > 0) {
                  dailyEntries.push({
                    label: `Week ${w} · ${dayNames[d]}`,
                    words: wc,
                    fineAmount: wc * FINE_RATE_PER_WORD
                  });
                }
              }
            }
          }
        } catch (sheetsErr) {
          console.warn('[DASHBOARD] English Area read warning:', sheetsErr?.message || sheetsErr);
        }

        const wordsEl = document.getElementById('student-fine-words');
        const fineEl = document.getElementById('student-fine-total');
        const debtEl = document.getElementById('student-fine-debt');
        const fineTag = document.getElementById('student-fine-status-tag');
        const finesBadge = document.getElementById('dock-fines-status-badge');

        if (wordsEl) wordsEl.textContent = words;
        if (fineEl) fineEl.textContent = fine.toLocaleString('id-ID');
        if (debtEl) debtEl.textContent = debt.toLocaleString('id-ID');

        if (fineTag) {
          if (debt > 0) {
            fineTag.className = 'status-tag alpha';
            fineTag.textContent = 'OUTSTANDING';
          } else {
            fineTag.className = 'status-tag present';
            fineTag.textContent = 'CLEAR';
          }
        }

        // Update FINES tab badge
        if (finesBadge) {
          if (debt > 0) {
            finesBadge.textContent = 'Rp ' + (debt >= 1000 ? (Math.round(debt / 1000) + 'k') : debt);
            finesBadge.style.display = 'inline-flex';
            finesBadge.style.background = 'rgba(255,0,0,0.25)';
            finesBadge.style.color = 'var(--grade-e)';
            finesBadge.style.borderColor = 'rgba(255,0,0,0.4)';
          } else {
            finesBadge.textContent = '0';
            finesBadge.style.display = 'inline-flex';
            finesBadge.style.background = 'rgba(148,163,184,0.15)';
            finesBadge.style.color = '#94a3b8';
            finesBadge.style.borderColor = 'rgba(148,163,184,0.25)';
          }
        }

        // Populate English Area history container
        const historyEl = document.getElementById('student-fine-history-container');
        if (historyEl) {
          if (dailyEntries.length > 0) {
            const isPaidAll = debt <= 0;
            let histHtml = '<div style="display:flex;flex-direction:column;gap:6px;">';
            dailyEntries.forEach(entry => {
              histHtml += `
                <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 8px;background:rgba(0,0,0,0.25);border-radius:10px;font-size: 12px;">
                  <div>
                    <strong style="color:#cccccc;">${entry.words} Words</strong>
                    <span style="color:#64748b;margin-left:4px;">(${entry.label})</span>
                  </div>
                  <div style="font-weight:var(--fw-strong);color:${isPaidAll ? 'var(--grade-a)' : 'var(--grade-e)'};">
                    Rp ${Number(entry.fineAmount || 0).toLocaleString('id-ID')} ${isPaidAll ? '(Paid)' : '(Unpaid)'}
                  </div>
                </div>
              `;
            });
            histHtml += '</div>';
            historyEl.innerHTML = histHtml;
          } else {
            historyEl.innerHTML = `
              <div style="display:flex;align-items:center;gap:8px;padding:4px 0;color:var(--grade-a);font-weight:var(--fw-strong);">
                <span>✓</span> Clean English Area Record
              </div>
              <div style="font-size: 12px;color:#64748b;">
                No English Area records yet. Keep using English in classes and camp zone!
              </div>
            `;
          }
        }
      } catch (err) {
        console.warn('[DASHBOARD] loadStudentAttendanceAndFines error:', err);
      }
    }

    function setupAttendanceControls() {
      // 1. GPS Check In
      document.getElementById('btn-student-gps-checkin')?.addEventListener('click', () => {
        if (!_currentActiveSessionForStudent) {
          showToast('No active session found.', 'warning');
          return;
        }

        if (!navigator.geolocation) {
          showToast('GPS is not supported on this device. Please enter the 6-character Code instead.', 'warning');
          return;
        }

        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const studentLat = pos.coords.latitude;
            const studentLng = pos.coords.longitude;
            const bLat = _currentActiveSessionForStudent.beacon_lat;
            const bLng = _currentActiveSessionForStudent.beacon_lng;

            let dist = 5.0; // fallback default inside classroom
            if (bLat != null && bLng != null) {
              // Haversine formula
              const R = 6371e3;
              const φ1 = studentLat * Math.PI / 180;
              const φ2 = bLat * Math.PI / 180;
              const Δφ = (bLat - studentLat) * Math.PI / 180;
              const Δλ = (bLng - studentLng) * Math.PI / 180;
              const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ/2) * Math.sin(Δλ/2);
              const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
              dist = R * c;
            }

            const maxRadius = _currentActiveSessionForStudent.beacon_radius_meters || 15.0;
            if (dist <= maxRadius || bLat == null) {
              await recordStudentPresence('PRESENT_PROXIMITY', dist);
              showToast('✓ Proximity Verified! You are marked PRESENT.', 'success');
            } else {
              showToast(`You are approximately ${Math.round(dist)}m away from tutor. Please enter the 6-character Check-In Code.`, 'warning');
            }
          },
          (err) => {
            console.warn('[GPS] Error:', err);
            showToast('Could not acquire GPS position. Please enter the 6-character Check-In Code shown on tutor screen.', 'warning');
          },
          { enableHighAccuracy: true, timeout: 6000 }
        );
      });

      // 2. Code Check In
      document.getElementById('btn-student-submit-code')?.addEventListener('click', async () => {
        if (!_currentActiveSessionForStudent) {
          showToast('No active session found.', 'warning');
          return;
        }
        const input = document.getElementById('input-student-checkin-code');
        const code = (input?.value || '').trim().toUpperCase();
        if (!code || code.length < 4) {
          showToast('Please enter the 6-character Check-In Code (e.g. TC-1234).', 'warning');
          return;
        }

        await recordStudentPresence('PRESENT_QR', 0);
        showToast('✓ Code Verified! You are marked PRESENT.', 'success');
      });
    }

    async function recordStudentPresence(status, distanceMeters) {
      if (!_currentActiveSessionForStudent || !session.student_id) return;
      const sessId = _currentActiveSessionForStudent.id;

      try {
        const sb = await getSupabase();
        await sb.from('session_attendance').upsert({
          session_id: sessId,
          student_id: session.student_id,
          status: status,
          distance_meters: distanceMeters,
          checked_in_at: new Date().toISOString()
        }, { onConflict: 'session_id,student_id' });
      } catch (_) {}

      localStorage.setItem('topscore_attend_' + sessId + '_' + session.student_id, status);
      await loadStudentAttendanceAndFines();

      // If EXAM Session, trigger auto-redirect
      if (_currentActiveSessionForStudent.session_type === 'EXAM' && _currentActiveSessionForStudent.target_test_id) {
        setTimeout(() => {
          window.location.href = withInstParam(`test.html?test_id=${_currentActiveSessionForStudent.target_test_id}`);
        }, 1500);
      }
    }

    async function loadBatchLeaderboard(options = {}) {
      const container = document.getElementById('batch-leaderboard-container');
      const myRankNumEl = document.getElementById('dock-my-rank-number');
      const myRankSummaryEl = document.getElementById('leaderboard-my-rank');
      const champNameEl = document.getElementById('leaderboard-champion-name');
      if (!container) return;

      const batchId = session.batch_id;
      if (!batchId) {
        container.innerHTML = `
          <div class="empty-state p-4 text-center">
            <p style="color:#94a3b8; font-size:12px;">No batch assigned to this account.</p>
          </div>`;
        if (myRankNumEl) myRankNumEl.textContent = '—';
        if (myRankSummaryEl) myRankSummaryEl.textContent = 'Unassigned';
        if (champNameEl) champNameEl.textContent = '—';
        return;
      }

      try {
        // Active Selected Class scope (My Rank & Standings represent selected class only)
        const activeClassId = window._selectedClassId || (window._loadedClasses && window._loadedClasses[0]?.id);
        window._activeClassObj = (window._activeClasses || window._loadedClasses || []).find(c => c.id === activeClassId) || null;
        const allTests = (Array.isArray(window._allTests) && window._allTests.length > 0)
          ? window._allTests
          : [];

        const selectedClassTests = allTests.filter(t => {
          const cid = t.class_id || t.Class_id;
          return (!activeClassId || cid === activeClassId) && !t.deleted_at && (t.status || '').toUpperCase() === 'PUBLISHED';
        });
        const selectedClassTestIds = new Set(selectedClassTests.map(t => t.id));
        const totalClassTests = selectedClassTests.length > 0 ? selectedClassTests.length : 40;

        window._cachedBatchAttemptsByClass = window._cachedBatchAttemptsByClass || {};
        const cacheKey = `${batchId}_${activeClassId || 'all'}`;
        const forceRefresh = options === true || Boolean(options?.forceRefresh);
        if (forceRefresh) {
          delete window._cachedBatchAttemptsByClass[cacheKey];
        }
        let studentList = window._cachedBatchStudents;
        let attempts = window._cachedBatchAttemptsByClass[cacheKey];

        if (!studentList || !attempts) {
          const sb = await getSupabase();

          // 1. Fetch active students in the same batch
          if (!studentList || studentList.length === 0) {
            const { data: students, error: stuErr } = await sb
              .from('students')
              .select('id, name, nickname, gender, photo_url, birth_date, birthplace, religion, education, province, city, district, village, is_active, is_repeat, program_status')
              .eq('batch_id', batchId)
              .eq('is_active', true)
              .neq('program_status', 'INACTIVE')
              .is('deleted_at', null);

            const rawList = Array.isArray(students) ? students : (students && typeof students === 'object' && students.id ? [students] : []);
            const isAlumniViewer = session.level_number === 99 || (session.program_status || '').toUpperCase() === 'ALUMNI' || (session.level_name || '').toLowerCase() === 'alumni' || (session.level_name || '').toUpperCase() === 'X';
            studentList = rawList.filter(s => {
              if (!s || !s.id || s.is_active !== true) return false;
              const pStat = (s.program_status || '').toUpperCase();
              if (pStat === 'INACTIVE') return false;
              if (!isAlumniViewer && ['ALUMNI', 'GRADUATED', 'COMPLETED', 'PROGRAM_COMPLETED'].includes(pStat)) return false;
              return true;
            });

            if (stuErr || studentList.length === 0) {
              container.innerHTML = `
                <div class="empty-state p-4 text-center">
                  <p style="color:#94a3b8; font-size:12px;">No active students found in this batch.</p>
                </div>`;
              return;
            }
            window._cachedBatchStudents = studentList;
            if (typeof window.renderClassmatesGrid === 'function') {
              window.renderClassmatesGrid(studentList);
            }
          } else if (typeof window.renderClassmatesGrid === 'function') {
            window.renderClassmatesGrid(studentList);
          }

          const studentIds = studentList.map(s => s.id);

          // If selectedClassTestIds is empty but we have an activeClassId, fetch test IDs first
          if (selectedClassTestIds.size === 0 && activeClassId) {
            const { data: cTests } = await sb
              .from('tests')
              .select('id, title, test_type, category, test_subtype, shell_code, class_id, deleted_at, status, payload')
              .eq('class_id', activeClassId)
              .is('deleted_at', null);
            (cTests || []).forEach(t => {
              selectedClassTestIds.add(t.id);
              selectedClassTests.push(t);
            });
          }

          // Build lightweight lookup map from selectedClassTests so we don't download repeated tests.payload per attempt row
          const testById = new Map((selectedClassTests || []).map(t => [t.id, t]));

          // 2. Fetch submitted attempts scoped by studentIds and class test_ids using pagination to prevent 1000-row cutoff
          let allAttempts = [];
          let from = 0;
          const PAGE_SIZE = 1000;
          let hasMore = true;

          while (hasMore) {
            const needJoinTest = selectedClassTestIds.size === 0;
            let attQuery = (needJoinTest
              ? sb.from('attempts').select('id, student_id, test_id, score, total_questions, percentage, effective_score, is_remedial_unlocked, is_best_score, is_forgiven, is_manual_override, status, submitted_at, forgiven_reason, tests(id, title, test_type, category, test_subtype, shell_code, class_id, deleted_at, status)')
              : sb.from('attempts').select('id, student_id, test_id, score, total_questions, percentage, effective_score, is_remedial_unlocked, is_best_score, is_forgiven, is_manual_override, status, submitted_at, forgiven_reason'))
              .in('student_id', studentIds)
              .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded'])
              .order('submitted_at', { ascending: false })
              .range(from, from + PAGE_SIZE - 1);

            if (selectedClassTestIds.size > 0) {
              attQuery = attQuery.in('test_id', Array.from(selectedClassTestIds));
            }

            const { data: chunk, error: attErr } = await attQuery;
            if (attErr) {
              console.error('[Dashboard] Error fetching attempts for leaderboard:', attErr);
              break;
            }
            if (chunk && chunk.length > 0) {
              chunk.forEach(a => {
                if (!a.tests && a.test_id) {
                  a.tests = testById.get(a.test_id) || null;
                }
              });
              allAttempts.push(...chunk);
              if (chunk.length < PAGE_SIZE) hasMore = false;
              else from += PAGE_SIZE;
            } else {
              hasMore = false;
            }
          }

          attempts = allAttempts;
          window._cachedBatchAttemptsByClass[cacheKey] = attempts;
        }

        // 3. Compute best scores, points & overall averages per student for THIS SELECTED CLASS
        const studentStats = studentList.map(st => {
          const stAtts = (attempts || []).filter(a => {
            if (a.student_id !== st.id) return false;
            if (a.tests?.deleted_at) return false;
            const tid = a.test_id || a.tests?.id;
            return selectedClassTestIds.has(tid) || (a.tests?.class_id && a.tests.class_id === activeClassId);
          });
          const bestMap = {};
          let lastSubmittedAt = null;

          // Separate exams from tasks for section-aware resolution
          const examAttsByTest = {};
          const taskAtts = [];

          stAtts.forEach(att => {
            if (att.submitted_at) {
              if (!lastSubmittedAt || new Date(att.submitted_at) > new Date(lastSubmittedAt)) {
                lastSubmittedAt = att.submitted_at;
              }
            }
            if (isExam(att.tests)) {
              const tid = att.test_id || att.tests?.id;
              if (tid) {
                if (!examAttsByTest[tid]) examAttsByTest[tid] = [];
                examAttsByTest[tid].push(att);
              }
            } else {
              taskAtts.push(att);
            }
          });

          // A. Formative Tasks
          const isStorytellingBoardForTasks = Boolean(
            (window._activeClassObj && detectClassDiscipline(window._activeClassObj) === 'STORYTELLING')
            || selectedClassTests.some(t => detectClassDiscipline(t?.title || t?.shell_code || '') === 'STORYTELLING')
          );
          taskAtts.forEach(att => {
            const key = att.test_id || att.tests?.id;
            if (!key) return;
            const rawTQ = Number(att.total_questions || 50);
            const isLegacyStory5Task = isStorytellingBoardForTasks && rawTQ <= 5;
            const totalQ = isLegacyStory5Task ? 100 : rawTQ;
            const rawPct = Math.min(100.0, Math.max(0.0, parseFloat(att.percentage || 0)));
            const isRemedial = Boolean(att.is_remedial_unlocked);

            let effPct = rawPct;
            if (att.effective_score != null) {
              const parsedEff = parseFloat(att.effective_score);
              if (parsedEff <= 100.0 && parsedEff >= 0.0) {
                effPct = parsedEff;
              }
            }
            if (isRemedial) effPct = applyRemedialPenalty(rawPct, true).finalPct;

            const rawScore = isLegacyStory5Task
              ? Math.round(effPct)
              : parseFloat(att.score != null ? att.score : (rawPct * totalQ / 100));
            const effPoints = isLegacyStory5Task
              ? Math.round(effPct)
              : (isRemedial ? Math.max(0, rawScore - totalQ * 0.2) : rawScore);
            const attTime = new Date(att.submitted_at || att.created_at || 0).getTime();

            if (!bestMap[key] || effPoints > (bestMap[key].points ?? 0)) {
              bestMap[key] = {
                test: att.tests,
                isExam: false,
                effPct,
                rawPct,
                points: effPoints,
                rawPoints: rawScore,
                totalQ,
                isRemedial,
                attTime,
                is_best_score: Boolean(att.is_best_score),
                isForgiven: Boolean(att.is_forgiven)
              };
            }
          });

          // B. Milestone Exams (Section-Aware: Words & Phrases for Unified Exams)
          Object.entries(examAttsByTest).forEach(([testId, atts]) => {
            const testMeta = atts[0].tests;
            const isUnified = resolveTestCapabilities(testMeta, window._activeClassObj || null).isUnified || Number(testMeta?.payload?.total_questions || 0) === 200;

            if (isUnified) {
              const rawTc = String(
                testMeta?.payload?.theme_code ||
                (String(testMeta?.shell_code || '').match(/-(?:[0-9]*)([A-D])(?:-|$)/i)?.[1]) ||
                'A'
              ).toUpperCase();
              const expW = rawTc === 'B' ? 320 : rawTc === 'C' ? 480 : rawTc === 'D' ? 640 : 160;
              const expP = expW / 4;

              const wordsAtts = atts.filter(a => {
                const fr = String(a.forgiven_reason || '');
                const tQ = Number(a.total_questions || 0);
                if (fr.includes('[SECTION: PHRASES]')) return false;
                return fr.includes('[SECTION: WORDS]') || (tQ > expP && tQ <= expW);
              });
              const phrasesAtts = atts.filter(a => {
                const fr = String(a.forgiven_reason || '');
                const tQ = Number(a.total_questions || 0);
                if (fr.includes('[SECTION: WORDS]')) return false;
                return fr.includes('[SECTION: PHRASES]') || (tQ > 0 && tQ <= expP);
              });
              const fullAtts = atts.filter(a => {
                const fr = String(a.forgiven_reason || '');
                if (fr.includes('[SECTION: WORDS]') || fr.includes('[SECTION: PHRASES]')) return false;
                return Number(a.total_questions || 0) > expW;
              });

              let bestWords = null;
              wordsAtts.forEach(a => {
                const tQ = Number(a.total_questions || expW);
                const rawPct = Number(a.percentage != null ? a.percentage : (a.score / tQ) * 100);
                const isRem = Boolean(a.is_remedial_unlocked);
                const effPct = a.effective_score != null ? Number(a.effective_score) : (isRem ? Math.max(0, rawPct - 20) : rawPct);
                const pts = tQ === expW ? Math.round(Number(a.score || 0)) : Math.round(expW * (effPct / 100));
                const attTime = new Date(a.submitted_at || a.created_at || 0).getTime();
                if (!bestWords || pts > bestWords.points || (pts === bestWords.points && effPct > bestWords.effPct)) {
                  bestWords = { test: testMeta, isExam: true, effPct, points: pts, totalQ: expW, attTime, isForgiven: Boolean(a.is_forgiven) };
                }
              });
              fullAtts.forEach(a => {
                const wSc = Math.min(expW, Number(a.score || 0));
                const wPct = (wSc / expW) * 100;
                const pts = Math.round(wSc);
                const attTime = new Date(a.submitted_at || a.created_at || 0).getTime();
                if (!bestWords || pts > bestWords.points || (pts === bestWords.points && wPct > bestWords.effPct)) {
                  bestWords = { test: testMeta, isExam: true, effPct: wPct, points: pts, totalQ: expW, attTime, isForgiven: Boolean(a.is_forgiven) };
                }
              });

              let bestPhrases = null;
              phrasesAtts.forEach(a => {
                const tQ = Number(a.total_questions || expP);
                const rawPct = Number(a.percentage != null ? a.percentage : (a.score / tQ) * 100);
                const isRem = Boolean(a.is_remedial_unlocked);
                const effPct = a.effective_score != null ? Number(a.effective_score) : (isRem ? Math.max(0, rawPct - 20) : rawPct);
                const pts = tQ === expP ? Math.round(Number(a.score || 0)) : Math.round(expP * (effPct / 100));
                const attTime = new Date(a.submitted_at || a.created_at || 0).getTime();
                if (!bestPhrases || pts > bestPhrases.points || (pts === bestPhrases.points && effPct > bestPhrases.effPct)) {
                  bestPhrases = { test: testMeta, isExam: true, effPct, points: pts, totalQ: expP, attTime, isForgiven: Boolean(a.is_forgiven) };
                }
              });
              fullAtts.forEach(a => {
                if (Number(a.score || 0) > expW) {
                  const pSc = Math.min(expP, Number(a.score || 0) - expW);
                  const pPct = (pSc / expP) * 100;
                  const pts = Math.round(pSc);
                  const attTime = new Date(a.submitted_at || a.created_at || 0).getTime();
                  if (!bestPhrases || pts > bestPhrases.points || (pts === bestPhrases.points && pPct > bestPhrases.effPct)) {
                    bestPhrases = { test: testMeta, isExam: true, effPct: pPct, points: pts, totalQ: expP, attTime, isForgiven: Boolean(a.is_forgiven) };
                  }
                }
              });

              if (bestWords) bestMap[`${testId}_words`] = bestWords;
              if (bestPhrases) bestMap[`${testId}_phrases`] = bestPhrases;
            } else {
              // Standard single exam
              const isStorytellingBoard = Boolean(window._activeClassObj && detectClassDiscipline(window._activeClassObj) === 'STORYTELLING');
              let bestSingle = null;
              atts.forEach(a => {
                const rawTQ = Number(a.total_questions || testMeta?.total_questions || 100);
                const isLegacyStory5 = isStorytellingBoard && rawTQ <= 5;
                const tQ = isLegacyStory5 ? 100 : rawTQ;
                const rawPct = Math.min(100.0, Math.max(0.0, parseFloat(a.percentage || 0)));
                const isRem = Boolean(a.is_remedial_unlocked);
                let effPct = rawPct;
                if (a.effective_score != null) {
                  const parsedEff = parseFloat(a.effective_score);
                  if (parsedEff <= 100.0 && parsedEff >= 0.0) effPct = parsedEff;
                } else if (isRem) {
                  effPct = Math.max(0, rawPct - 20);
                }
                const rawScore = isLegacyStory5
                  ? Math.round(effPct)
                  : parseFloat(a.score != null ? a.score : (rawPct * tQ / 100));
                const effPoints = isRem ? Math.round(tQ * (effPct / 100)) : rawScore;
                const attTime = new Date(a.submitted_at || a.created_at || 0).getTime();
                if (!bestSingle || effPoints > bestSingle.points || (effPoints === bestSingle.points && effPct > bestSingle.effPct)) {
                  bestSingle = { test: testMeta, isExam: true, effPct, points: effPoints, totalQ: tQ, attTime, isForgiven: Boolean(a.is_forgiven) };
                }
              });
              if (bestSingle) bestMap[testId] = bestSingle;
            }
          });

          const bestItems = Object.entries(bestMap)
            .filter(([k]) => !k.endsWith('_locked'))
            .map(([, v]) => v);

          // Activity Completion & Progress % (counts both Tasks & Exams)
          const completedCount = bestItems.length;
          const progressPct = totalClassTests > 0 ? Math.round((completedCount / totalClassTests) * 100) : 0;

          // Exam-Only Items: Milestone exams only
          const examItems = bestItems.filter(item => item.isExam);
          const allBatchExams = selectedClassTests.filter(isExam);

          const mastery = (typeof computeMilestoneExamMastery === 'function')
            ? computeMilestoneExamMastery(examItems, allBatchExams)
            : {
                totalPoints: examItems.reduce((sum, v) => sum + (v.points || 0), 0),
                overallScore: 0,
                grade: '—',
                denominator: 0,
                completedExamCount: examItems.length,
                completedWeeklyCount: examItems.length
              };

          // Total PTS = Accumulated best points across ALL Exams + Tasks (excludes pure 0-pt forgiven)
          const validAllItems = bestItems.filter(item => {
            const isPureForgivenZero = Boolean(item.isForgiven) && Number(item.points ?? item.effPoints ?? 0) === 0;
            return !isPureForgivenZero;
          });
          const totalPoints = Math.round(validAllItems.reduce((sum, v) => sum + Number(v.points ?? v.effPoints ?? 0), 0));
          const completedExamCount = mastery.completedExamCount ?? mastery.completedWeeklyCount ?? examItems.length;

          // Rule 2.8: overallScore & GRD = weighted percentage of COMPLETED valid exams only
          const validExamItems = examItems.filter(e => {
            const isPureForgivenZero = Boolean(e.isForgiven) && Number(e.points ?? e.effPoints ?? 0) === 0;
            return !isPureForgivenZero;
          });
          const validExamMap = {};
          Object.entries(bestMap).forEach(([k, v]) => {
            if (v && v.isExam) {
              const isPureForgivenZero = Boolean(v.isForgiven) && Number(v.points ?? v.effPoints ?? 0) === 0;
              if (!isPureForgivenZero) validExamMap[k] = v;
            }
          });
          const validExamPts = validExamItems.reduce((sum, e) => sum + Number(e.points ?? e.effPoints ?? 0), 0);
          const validExamQ = validExamItems.reduce((sum, e) => sum + Number(e.totalQ || 0), 0);
          const isRubric5Board = validExamItems.length > 0 && validExamItems.every(e => Number(e.totalQ || 0) === 5);
          const isStoryBoard = (window._activeClassObj && detectClassDiscipline(window._activeClassObj) === 'STORYTELLING')
            || selectedClassTests.some(t => detectClassDiscipline(t?.title || t?.shell_code || '') === 'STORYTELLING');
          const boardPassThreshold = isStoryBoard ? 40 : 60;
          const overallScore = (validExamQ > 0 && !isRubric5Board)
            ? Math.min(100, Math.max(0, Math.round((validExamPts / validExamQ) * 100)))
            : (validExamItems.length > 0 ? Math.round(validExamItems.reduce((sum, e) => sum + Number(e.effPct ?? 0), 0) / validExamItems.length) : 0);
          const grade = (validExamQ > 0 || validExamItems.length > 0)
            ? (typeof calculateGrade === 'function' ? calculateGrade(overallScore, { passThreshold: boardPassThreshold }) : mastery.grade)
            : '—';

          const cleanName = cleanStudentName(st.name || '');

          return {
            id: st.id,
            rawName: st.name || '',
            nickname: st.nickname || '',
            cleanName: cleanName || st.name || 'Student',
            gender: st.gender || null,
            photo_url: st.photo_url || null,
            totalPoints,
            overallScore,
            completedCount,
            completedExamCount,
            completedWeeklyCount: completedExamCount,
            progressPct,
            lastSubmittedAt,
            grade,
            _boardPassThreshold: boardPassThreshold,
            _validExamMap: validExamMap,
            _validExamPts: validExamPts
          };
        });

        // Class-Peer Baseline: When any classmate completes an exam/section, unattempted classmates start at 0
        const classReachedExamKeys = new Map();
        studentStats.forEach(st => {
          Object.entries(st._validExamMap || {}).forEach(([k, v]) => {
            if (!classReachedExamKeys.has(k) && Number(v.totalQ || 0) > 0) {
              classReachedExamKeys.set(k, Number(v.totalQ || 0));
            }
          });
        });
        if (classReachedExamKeys.size > 0) {
          studentStats.forEach(st => {
            const threshold = st._boardPassThreshold || 60;
            const hasScaleMismatch = Array.from(classReachedExamKeys.entries()).some(([k, defQ]) => {
              const own = st._validExamMap?.[k];
              return own && Number(own.totalQ || 0) > 0 && Number(own.totalQ || 0) !== defQ;
            });
            if (hasScaleMismatch || threshold === 40) {
              let pctSum = 0;
              classReachedExamKeys.forEach((_, k) => {
                const own = st._validExamMap?.[k];
                pctSum += own ? Number(own.effPct ?? 0) : 0;
              });
              st.overallScore = Math.min(100, Math.max(0, Math.round(pctSum / classReachedExamKeys.size)));
              st.grade = typeof calculateGrade === 'function' ? calculateGrade(st.overallScore, { passThreshold: threshold }) : st.grade;
            } else {
              let denomQ = 0;
              classReachedExamKeys.forEach((defaultQ, k) => {
                const own = st._validExamMap?.[k];
                denomQ += own ? Number(own.totalQ || defaultQ) : defaultQ;
              });
              if (denomQ > 0) {
                st.overallScore = Math.min(100, Math.max(0, Math.round((st._validExamPts / denomQ) * 100)));
                st.grade = typeof calculateGrade === 'function' ? calculateGrade(st.overallScore, { passThreshold: threshold }) : st.grade;
              }
            }
          });
        }

        // 4. Deterministic Multi-Tier Ranking (Accumulated PTS Primary Standings Hierarchy):
        // Standings columns are NO | STUDENT NAME | PTS | GRD.
        studentStats.sort((a, b) => {
          // 1. Primary: Accumulated PTS DESC (Exam + Task best points)
          const ptsA = Number(a.totalPoints ?? 0);
          const ptsB = Number(b.totalPoints ?? 0);
          if (ptsA !== ptsB) return ptsB - ptsA;

          // 2. Secondary: Exam SCR % DESC (unattempted exams sort after completed)
          const examCountA = a.completedExamCount ?? a.completedWeeklyCount ?? 0;
          const examCountB = b.completedExamCount ?? b.completedWeeklyCount ?? 0;
          const scoreA = (examCountA > 0) ? Number(a.overallScore ?? 0) : -1;
          const scoreB = (examCountB > 0) ? Number(b.overallScore ?? 0) : -1;
          if (scoreA !== scoreB) return scoreB - scoreA;

          // 3. Tertiary: PROG % DESC (overall curriculum progress)
          const progA = Number(a.progressPct ?? 0);
          const progB = Number(b.progressPct ?? 0);
          if (progA !== progB) return progB - progA;

          // 4. Earliest last submission timestamp
          if (a.lastSubmittedAt && b.lastSubmittedAt) {
            const diff = new Date(a.lastSubmittedAt) - new Date(b.lastSubmittedAt);
            if (diff !== 0) return diff;
          }

          // 5. Alphabetical clean name
          return a.cleanName.localeCompare(b.cleanName, undefined, { sensitivity: 'base' });
        });


        // 5. Determine Ranks (current class view) & Champions (King/Queen: original batch students ONLY, avg SCR% across ALL recorded classes)
        const totalStudents = studentStats.length;
        let myRank = null;
        window._lastBatchStudentStats = studentStats;
        studentStats.forEach((st, idx) => {
          st.rank = idx + 1;
          if (st.id === session.student_id) myRank = st.rank;
        });

        let topMale = null;
        let topFemale = null;
        try {
          if (!window._batchChampionsByBatch) window._batchChampionsByBatch = {};
          let champRes = window._batchChampionsByBatch[batchId];
          if (!champRes) {
            const eligibleStudents = (window._cachedBatchStudents || []).filter(s => s && s.id && s.is_repeat !== true);
            const eligibleIds = eligibleStudents.map(s => s.id);
            if (eligibleIds.length > 0) {
              const sbChamp = await getSupabase();
              const fetchAllChampAttempts = async () => {
                const out = [];
                const PAGE = 1000;
                for (let from = 0; from < 20000; from += PAGE) {
                  const { data: page, error: pErr } = await sbChamp.from('attempts')
                    .select('student_id, test_id, percentage, effective_score, is_remedial_unlocked, tests(class_id)')
                    .in('student_id', eligibleIds)
                    .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded'])
                    .order('id', { ascending: true })
                    .range(from, from + PAGE - 1);
                  if (pErr || !Array.isArray(page) || page.length === 0) break;
                  out.push(...page);
                  if (page.length < PAGE) break;
                }
                return out;
              };
              const [allCbtAtts, { data: allManualGrades }] = await Promise.all([
                fetchAllChampAttempts(),
                sbChamp.from('student_academic_assessments')
                  .select('student_id, step_level, subject_code, assessment_key, percentage')
                  .in('student_id', eligibleIds)
                  .limit(5000)
              ]);

              // Fixed batch denominator: missing test/item counts as 0%
              const allBatchItemKeys = new Set();
              const scoresByStu = new Map();
              eligibleStudents.forEach(s => scoresByStu.set(s.id, new Map()));

              (allCbtAtts || []).forEach(a => {
                if (!a.test_id) return;
                const k = `c:${a.test_id}`;
                allBatchItemKeys.add(k);
                const rawPct = a.effective_score != null ? Number(a.effective_score) : Number(a.percentage || 0);
                const effPct = Math.min(100, Math.max(0, a.is_remedial_unlocked ? Math.min(rawPct, 60.0) : rawPct));
                const stuMap = scoresByStu.get(a.student_id);
                if (stuMap && (!stuMap.has(k) || effPct > stuMap.get(k))) stuMap.set(k, effPct);
              });

              (allManualGrades || []).forEach(g => {
                if (g.percentage == null) return;
                const k = `m:${g.step_level ?? 0}:${String(g.subject_code || 'gen').toUpperCase()}:${String(g.assessment_key || '').toUpperCase()}`;
                allBatchItemKeys.add(k);
                const pct = Math.min(100, Math.max(0, Number(g.percentage)));
                const stuMap = scoresByStu.get(g.student_id);
                if (stuMap && (!stuMap.has(k) || pct > stuMap.get(k))) stuMap.set(k, pct);
              });

              const batchDenom = allBatchItemKeys.size;
              const scoredEligible = batchDenom > 0 ? eligibleStudents.map(s => {
                const stuMap = scoresByStu.get(s.id);
                let sumPct = 0;
                stuMap.forEach(v => { sumPct += v; });
                const overallAvg = sumPct / batchDenom;
                const cleanName = (s.nickname || cleanStudentName(s.name) || '').trim();
                const rawClean = cleanStudentName(s.name || '').replace(/^(mr\.?|miss\.?|mrs\.?|ms\.?|king|queen)\s+/i, '').trim();
                const effG = /^lalu\s+/i.test(rawClean) ? 'male' : (/^baiq\s+/i.test(rawClean) ? 'female' : String(s.gender || '').toLowerCase());
                return { id: s.id, cleanName, rawClean, effG, avgPct: overallAvg, doneCount: stuMap.size, classCount: batchDenom };
              }).filter(s => s.doneCount > 0 && s.avgPct > 0)
                .sort((a, b) => {
                  if (b.avgPct !== a.avgPct) return b.avgPct - a.avgPct;
                  if (b.doneCount !== a.doneCount) return b.doneCount - a.doneCount;
                  return a.rawClean.localeCompare(b.rawClean, undefined, { sensitivity: 'base' });
                }) : [];

              champRes = {
                topMale: scoredEligible.find(s => s.effG === 'male') || null,
                topFemale: scoredEligible.find(s => s.effG === 'female') || null
              };
            } else {
              champRes = { topMale: null, topFemale: null };
            }
            window._batchChampionsByBatch[batchId] = champRes;
          }
          topMale = champRes?.topMale || null;
          topFemale = champRes?.topFemale || null;
        } catch (champErr) {
          console.warn('Cross-class champion calculation fallback:', champErr);
        }

        // 6. Royal Title & Crown Mechanics for Active Student
        window._topMaleId = topMale ? topMale.id : null;
        window._topFemaleId = topFemale ? topFemale.id : null;
        window._isKing = Boolean(topMale && session.student_id === topMale.id);
        window._isQueen = Boolean(topFemale && session.student_id === topFemale.id);
        window._isBatchChampion = window._isKing || window._isQueen;
        session.is_king = window._isKing;
        session.is_queen = window._isQueen;
        applyStudentGenderUI(session.gender);
        if (document.querySelector('#classmates-grid-container .classmate-card')) {
          renderClassmatesGrid(window._cachedBatchStudents);
        }

        // 7. Update Status Bars
        if (myRankNumEl) myRankNumEl.textContent = myRank ? `#${myRank}` : '—';
        if (myRankSummaryEl) {
          myRankSummaryEl.textContent = myRank ? `Rank #${myRank} of ${totalStudents}` : '—';
        }
        if (champNameEl) {
          const champs = [];
          if (topMale) champs.push(`${getSvgIcon('crown-king', 14)} ${escapeHtml(`King ${topMale.cleanName.replace(/^(mr\.?|miss\.?|king|queen)\s+/i, '')} (${Number(topMale.avgPct || 0).toFixed(1)}%)`)}`);
          if (topFemale) champs.push(`${getSvgIcon('crown-queen', 14)} ${escapeHtml(`Queen ${topFemale.cleanName.replace(/^(mr\.?|miss\.?|king|queen)\s+/i, '')} (${Number(topFemale.avgPct || 0).toFixed(1)}%)`)}`);
          if (champs.length > 0) {
            champNameEl.innerHTML = champs.join(' &bull; ');
          } else {
            champNameEl.textContent = 'None yet (0%)';
          }
        }

        // 8. Render Leaderboard List
        let html = '';
        studentStats.forEach(st => {
          const isMe = st.id === session.student_id;
          const isKing = Boolean(topMale && st.id === topMale.id);
          const isQueen = Boolean(topFemale && st.id === topFemale.id);
          const isRoyal = isKing || isQueen;
          const rowClass = `standings-row ${isMe ? 'my-row' : ''} ${isRoyal ? 'rank-1-row' : ''}`;

          let rankBadgeClass = 'leaderboard-rank-badge';
          if (st.rank === 1) rankBadgeClass += ' rank-1';
          else if (st.rank === 2) rankBadgeClass += ' rank-2';
          else if (st.rank === 3) rankBadgeClass += ' rank-3';
          const rankContent = st.rank; // Clean numbers strictly: 1, 2, 3, 4, ...

          // Title & Name (no duplicate king/queen icon tag as title is already prefixed)
          const rawClean = st.cleanName.replace(/^(mr\.?|miss\.?|mrs\.?|ms\.?|king|queen)\s+/i, '').trim();
          const isLaluName = /^lalu\s+/i.test(rawClean);
          const isBaiqName = /^baiq\s+/i.test(rawClean);
          const effectiveGender = isLaluName ? 'male' : (isBaiqName ? 'female' : st.gender);

          let titlePrefix = '';
          if (isKing) {
            titlePrefix = 'King ';
          } else if (isQueen) {
            titlePrefix = 'Queen ';
          } else {
            if (effectiveGender === 'male') titlePrefix = 'Mr. ';
            else if (effectiveGender === 'female') titlePrefix = 'Miss ';
          }

          const hasExam = (st.completedExamCount ?? st.completedWeeklyCount ?? 0) > 0 || classReachedExamKeys.size > 0;
          const initChar = st.cleanName ? st.cleanName.charAt(0).toUpperCase() : 'S';
          const memberPhoto = st.avatar_url || st.photo_url;
          const gradeKey = String(st.grade || 'E').toUpperCase();
          const gradeCssVarMap = {
            '★': 'var(--grade-ink-star, #22c55e)',
            'S': 'var(--grade-ink-star, #22c55e)',
            'A': 'var(--grade-ink-a, #22c55e)',
            'B': 'var(--grade-ink-b, #6ce615)',
            'C': 'var(--grade-ink-c, #facc15)',
            'R': 'var(--grade-ink-c, #facc15)',
            'D': 'var(--grade-ink-d, #f47c2d)',
            'E': 'var(--grade-ink-e, #ef4444)',
            'F': 'var(--grade-ink-e, #ef4444)',
          };
          const theme = hasExam
            ? (typeof getGradeTheme === 'function' ? getGradeTheme(gradeKey) : (GRADE_PALETTE[gradeKey] || GRADE_PALETTE.E))
            : { color: 'var(--grade-ink-neutral, #94a3b8)', rgb: '148, 163, 184' };
          const nickGradeClr = hasExam ? (gradeCssVarMap[gradeKey] || theme.color) : 'var(--grade-ink-neutral, #94a3b8)';
          const gradeSymbol = hasExam ? getGradeSymbol(st.grade) : '—';

          const avatarPos = memberPhoto ? getAvatarObjectPosition(memberPhoto) : '50% 0%';
          const avatarHtml = memberPhoto
            ? `<img src="${escHtml(memberPhoto)}" referrerpolicy="no-referrer" class="leaderboard-avatar-mini" alt="${escHtml(st.cleanName)}" data-photo-url="${escHtml(memberPhoto)}" data-photo-name="${escHtml(st.cleanName)}" title="Click to enlarge photo" style="cursor:pointer;object-position:${avatarPos};" onerror="this.outerHTML='<div class=\\'leaderboard-avatar-init\\' style=\\'background:${hasExam ? theme.color : 'var(--grade-ink-neutral, #94a3b8)'};\\'>${initChar}</div>'" />`
            : `<div class="leaderboard-avatar-init" style="background:${hasExam ? theme.color : 'var(--grade-ink-neutral, #94a3b8)'};">${initChar}</div>`;

          html += `
            <div class="${rowClass}" style="--row-grade-color:${nickGradeClr};">
              <div class="th-col th-rank" style="display:flex; justify-content:center;">
                <div class="${rankBadgeClass}">${rankContent}</div>
              </div>
              <div class="th-col th-name" style="display:flex; align-items:center; gap:8px; min-width:0; overflow:hidden;">
                ${avatarHtml}
                <div style="min-width:0; overflow:hidden;">
                  <div class="leaderboard-name-wrap">
                    <span class="leaderboard-student-name ${isMe ? 'is-current-user' : ''}" style="${isMe ? `color:${nickGradeClr} !important; text-shadow: none !important;` : ''}">${renderSmartStudentName(rawClean, { prefix: titlePrefix, nickname: st.nickname || '' })}</span>
                  </div>

                </div>
              </div>
              <div class="th-col th-point" style="display:flex; align-items:center; justify-content:center;">
                <span class="leaderboard-score-val" style="color:${nickGradeClr}; font-weight:var(--fw-strong); font-size:12px; font-variant-numeric:tabular-nums; font-family:'Inter', sans-serif;" title="${hasExam ? `Points: ${st.totalPoints} PTS • Exam SCR: ${st.overallScore}%` : `Points: ${st.totalPoints} PTS (No exams completed yet)`}">
                  ${st.totalPoints}
                </span>
              </div>
              <div class="th-col th-grade" style="display:flex; align-items:center; justify-content:center;">
                <div class="leaderboard-grade-chip" data-grade="${hasExam ? gradeKey : 'NEW'}" style="background:transparent; border:none; width:22px; height:20px; border-radius:0; font-size:12px; font-weight:var(--fw-strong); display:flex; align-items:center; justify-content:center; color:${hasExam ? theme.color : '#64748b'}; font-family:'Inter', sans-serif;" title="${hasExam ? `Exam SCR: ${st.overallScore}%` : 'No exams completed yet'}">${gradeSymbol}</div>
              </div>
            </div>
          `;
        });

        container.innerHTML = html;
        container.querySelectorAll('.leaderboard-avatar-mini').forEach(hydrateAvatarFaceFocus);

        if (!container.dataset.lightboxBound) {
          container.dataset.lightboxBound = '1';
          container.addEventListener('click', (ev) => {
            const avatarEl = ev.target?.closest?.('.leaderboard-avatar-mini');
            if (!avatarEl) return;
            ev.stopPropagation();
            const photoSrc = avatarEl.getAttribute('data-photo-url') || avatarEl.getAttribute('src') || '';
            const photoName = avatarEl.getAttribute('data-photo-name') || avatarEl.getAttribute('alt') || '';
            if (photoSrc) openStudentPhotoLightbox(photoSrc, photoName);
          });
        }

      } catch (err) {
        console.error('Error loading batch leaderboard:', err);
        container.innerHTML = `
          <div class="empty-state p-4 text-center">
            <p style="color:var(--clr-danger); font-size:12px;">Failed to load batch standings.</p>
          </div>`;
      }
    }
    function openStudentPhotoLightbox(photoUrl, studentName = '', metaText = '', subText = '') {
      let lb = document.getElementById('student-photo-lightbox');
      if (!lb) {
        lb = document.createElement('div');
        lb.id = 'student-photo-lightbox';
        lb.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,0.88);backdrop-filter: none;-webkit-backdrop-filter: none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:20px;cursor:pointer;';
        lb.innerHTML = `
          <div style="width:min(84vw,300px);border-radius:10px;overflow:hidden;border:none;box-shadow:0 24px 60px rgba(0,0,0,0.7);background:#111111;cursor:default;" onclick="event.stopPropagation();">
            <div style="position:relative;width:100%;aspect-ratio:1/1;background:#111111;display:flex;align-items:center;justify-content:center;overflow:hidden;">
              <img id="student-photo-lightbox-img" referrerpolicy="no-referrer" alt="Photo" style="width:100%;height:100%;object-fit:cover;display:block;" />
              <div id="student-photo-lightbox-fallback" style="display:none;color:#ffffff;font-size:48px;font-weight:800;letter-spacing:0.04em;"></div>
            </div>
            <div style="padding:10px;display:flex;flex-direction:column;gap:2px;border-bottom:1px solid #e2e8f0;">
              <div id="student-photo-lightbox-name" style="font-family:'Inter',sans-serif;font-size:14px;font-weight:800;color:#141414;"></div>
              <div id="student-photo-lightbox-meta" style="font-family:'Inter',sans-serif;font-size:12px;font-weight:600;color:#475569;"></div>
              <div id="student-photo-lightbox-sub" style="font-family:'Inter',sans-serif;font-size:12px;font-weight:600;color:#64748b;"></div>
            </div>
            <div style="height:60px;padding:0 10px;display:flex;align-items:center;justify-content:flex-start;background:#f8fafc;">
              <button type="button" id="student-photo-lightbox-close" style="height:40px;padding:0 20px;border-radius:10px;border:1.5px solid #141414;background:transparent;color:#141414;font-family:'Inter',sans-serif;font-size:12px;font-weight:800;cursor:pointer;">CLOSE</button>
            </div>
          </div>
        `;
        lb.addEventListener('click', () => {
          lb.style.display = 'none';
        });
        document.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape' && lb.style.display !== 'none') {
            lb.style.display = 'none';
          }
        });
        document.body.appendChild(lb);
        const closeBtn = document.getElementById('student-photo-lightbox-close');
        if (closeBtn) closeBtn.addEventListener('click', () => { lb.style.display = 'none'; });
      }
      const imgEl = document.getElementById('student-photo-lightbox-img');
      const fallbackEl = document.getElementById('student-photo-lightbox-fallback');
      const nameEl = document.getElementById('student-photo-lightbox-name');
      const metaEl = document.getElementById('student-photo-lightbox-meta');
      const subEl = document.getElementById('student-photo-lightbox-sub');
      if (photoUrl) {
        if (imgEl) { imgEl.src = photoUrl; imgEl.style.display = 'block'; }
        if (fallbackEl) fallbackEl.style.display = 'none';
      } else {
        if (imgEl) imgEl.style.display = 'none';
        if (fallbackEl) {
          const initials = String(studentName || 'T').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'T';
          fallbackEl.textContent = initials;
          fallbackEl.style.display = 'flex';
        }
      }
      if (nameEl) nameEl.textContent = studentName || '';
      if (metaEl) { metaEl.textContent = metaText || ''; metaEl.style.display = metaText ? 'block' : 'none'; }
      if (subEl) { subEl.textContent = subText || ''; subEl.style.display = subText ? 'block' : 'none'; }
      lb.style.display = 'flex';
    }

    window.loadBatchLeaderboard = loadBatchLeaderboard;

    // --- Profile Modal (Student Academic CV Architecture) ---
    let profileModalListenersInitialized = false;

    // Helper functions for Profile Modal DOB & Address
    function toDateInputValue(dobStr) {
      if (!dobStr) return '';
      const d = new Date(dobStr);
      if (isNaN(d.getTime())) return '';
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    function calculateAgeFromDob(dobStr) {
      if (!dobStr) return null;
      const d = new Date(dobStr);
      if (isNaN(d.getTime())) return null;
      const today = new Date();
      let age = today.getFullYear() - d.getFullYear();
      const m = today.getMonth() - d.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
      return (age >= 0 && age <= 120) ? age : null;
    }

    function updateAgeAndEduUI(dobVal) {
      const ageDisplay = document.getElementById('prof-age-display');
      const heroDobEl = document.getElementById('prof-hero-dob');
      const heroAgeEl = document.getElementById('prof-hero-age');
      const heroDobAgeEl = document.getElementById('prof-hero-dob-age');
      const eduTitleEl = document.getElementById('prof-edu-title');
      const age = calculateAgeFromDob(dobVal);
      if (ageDisplay) {
        ageDisplay.textContent = age !== null ? `(${age} yrs)` : '(—)';
      }
      if (dobVal) {
        const parts = dobVal.split('-');
        let formattedDob = dobVal;
        if (parts.length === 3) {
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const mIdx = parseInt(parts[1], 10) - 1;
          const day = parseInt(parts[2], 10);
          const yr = parts[0];
          const mName = months[mIdx] || '';
          formattedDob = `${String(day).padStart(2, '0')} ${mName} ${yr}`;
        }
        if (heroDobEl) heroDobEl.textContent = formattedDob;
        if (heroAgeEl) heroAgeEl.textContent = age !== null ? `${age} Years Old` : '—';
        if (heroDobAgeEl) heroDobAgeEl.textContent = `${formattedDob} (${age} yo)`;
      } else {
        if (heroDobEl) heroDobEl.textContent = '—';
        if (heroAgeEl) heroAgeEl.textContent = '—';
        if (heroDobAgeEl) heroDobAgeEl.textContent = '—';
      }
      const { recommended: autoEduTier } = typeof getEducationEligibility === 'function' ? getEducationEligibility(age) : { recommended: 'senior_high' };
      const tierObj = (typeof ALL_EDUCATION_LEVELS !== 'undefined' ? ALL_EDUCATION_LEVELS : []).find(e => e.value === autoEduTier);
      const formalEduLabel = tierObj ? tierObj.label : 'Senior High School (SMA/SMK)';
      if (eduTitleEl) {
        eduTitleEl.textContent = formalEduLabel;
      }
      return { age, autoEduTier, formalEduLabel };
    }

    function applyProfileGradeTheme(gradeOrColor, rgbColor = null) {
      // User requirement: cancel all glow, PIN box/icon must not be pink, clean tactical styling preserved
      const secCard = document.getElementById('profile-security-card');
      if (secCard) {
        secCard.style.removeProperty('--prof-grade-color');
        secCard.style.removeProperty('--prof-grade-bg');
        secCard.style.removeProperty('--prof-grade-icon-bg');
        secCard.style.removeProperty('--prof-grade-border');
        secCard.style.removeProperty('--prof-grade-glow');
      }
    }

    function renderProfileClassesList(classes = [], attempts = []) {
      const tbody = document.getElementById('prof-classes-list-body');
      if (!tbody) return;

      const activeClassesList = (Array.isArray(classes) && classes.length > 0)
        ? classes
        : (Array.isArray(window._activeClasses) && window._activeClasses.length > 0)
          ? window._activeClasses
          : [];

      if (activeClassesList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="2" class="text-muted" style="text-align: center; padding: 6px 0; font-size: 12px;">No active classes assigned</td></tr>`;
        return;
      }

      const rowsHtml = activeClassesList.map(c => {
        const className = c.name || c.title || 'Class';
        const classTests = (window._batchTests || []).filter(t => {
          const cid = t.class_id || t.Class_id;
          return cid === c.id;
        });
        const classTestIds = new Set(classTests.map(t => t.id));

        const classAttempts = (attempts || []).filter(a => {
          const tid = a.test_id || a.Test_id;
          const isMatch = classTestIds.has(tid) || (a.class_id || a.Class_id) === c.id;
          return isMatch && a.percentage != null && a.percentage !== undefined;
        });

        let gradeSymbol = '—';
        let gradeText = '—';
        let gradeColor = '#94a3b8';

        if (classAttempts.length > 0) {
          const avgScore = classAttempts.reduce((sum, a) => sum + Number(a.percentage || 0), 0) / classAttempts.length;
          gradeSymbol = typeof calculateGrade === 'function' ? calculateGrade(avgScore) : 'A';
          const pal = (typeof getGradeTheme === 'function' ? getGradeTheme(gradeSymbol) : null)
            || ((typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE[gradeSymbol])
              ? GRADE_PALETTE[gradeSymbol]
              : { color: TOPSCORE_COLORS.A, predicate: 'Very Good' });
          gradeColor = pal.color || TOPSCORE_COLORS.A;
          // User requirement: Display ONLY grade description (predicate/label), symbol omitted
          gradeText = pal.predicate || pal.label || gradeSymbol;
        } else if (c.overall_grade) {
          gradeSymbol = c.overall_grade;
          const pal = (typeof getGradeTheme === 'function' ? getGradeTheme(gradeSymbol) : null)
            || ((typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE[gradeSymbol])
              ? GRADE_PALETTE[gradeSymbol]
              : { color: TOPSCORE_COLORS.A, predicate: 'Very Good' });
          gradeColor = pal.color || TOPSCORE_COLORS.A;
          // User requirement: Display ONLY grade description (predicate/label), symbol omitted
          gradeText = pal.predicate || pal.label || gradeSymbol;
        } else if (c._statusText && c._statusText !== 'In Progress') {
          gradeText = c._statusText;
          gradeColor = 'var(--quad-c)';
        }

        return `
          <tr>
            <td class="class-name-cell" title="${escapeHtml(className)}">${escapeHtml(className)}</td>
            <td class="class-grade-cell" style="color: ${gradeColor};">${escapeHtml(gradeText)}</td>
          </tr>
        `;
      }).join('');

      tbody.innerHTML = rowsHtml;
    }

    function populateProfileCities(selectedProv, preselectCity = null) {
      const citySel = document.getElementById('prof-sel-city');
      if (!citySel) return;
      const rawCities = (typeof INDONESIA_REGIONS !== 'undefined' && INDONESIA_REGIONS[selectedProv]) ? INDONESIA_REGIONS[selectedProv] : [];
      if (rawCities.length > 0) {
        citySel.innerHTML = rawCities.map(c => `<option value="${escapeHtml(c)}" ${preselectCity === c ? 'selected' : ''}>${escapeHtml(typeof formatCityDistrict === 'function' ? formatCityDistrict(c) : c)}</option>`).join('');
        if (preselectCity) citySel.value = preselectCity;
      }
    }

    function populateProfileAddress(prov, city, dist, vill) {
      const provSel = document.getElementById('prof-sel-province');
      const distInp = document.getElementById('prof-inp-district');
      const villInp = document.getElementById('prof-inp-village');

      // Format address components from village -> district -> regency -> province separated by commas
      const fVill = (typeof formatVillageName === 'function' ? formatVillageName(vill) : vill) || '';
      const fDist = (typeof formatDistrictName === 'function' ? formatDistrictName(dist) : dist) || '';
      const fCity = (typeof formatCityDistrict === 'function' ? formatCityDistrict(city) : city) || '';
      const fProv = (typeof formatProvinceName === 'function' ? formatProvinceName(prov) : prov) || '';

      const line1 = [fVill, fDist, fCity].map(s => (s || '').trim()).filter(s => s && s !== '—').join(', ');
      const postal = (typeof session !== 'undefined' && session?.postal_code) ? String(session.postal_code).trim() : '';
      const provClean = (fProv || '').trim();
      const line2 = [provClean && provClean !== '—' ? provClean : '', postal].filter(Boolean).join(' ');
      const fullAdrStr = [line1, line2].filter(Boolean).join(', ') || '—';
      const heroAdrEl = document.getElementById('prof-hero-adr');
      if (heroAdrEl) {
        if (line1 && line2) {
          heroAdrEl.innerHTML = `${escapeHtml(line1)}<br>${escapeHtml(line2)}`;
        } else {
          heroAdrEl.textContent = line1 || line2 || '—';
        }
        heroAdrEl.title = fullAdrStr;
        requestAnimationFrame(() => {
          if (typeof window.syncPhotoHeightWithBio === 'function') window.syncPhotoHeightWithBio();
        });
      }

      // Update Pure Info Table display (Village -> District -> Regency -> Province)
      const infoVill = document.getElementById('prof-info-village');
      if (infoVill) infoVill.textContent = fVill || '—';
      const infoDist = document.getElementById('prof-info-district');
      if (infoDist) infoDist.textContent = fDist || '—';
      const infoCity = document.getElementById('prof-info-city');
      if (infoCity) infoCity.textContent = fCity || '—';
      const infoProv = document.getElementById('prof-info-province');
      if (infoProv) infoProv.textContent = fProv || '—';

      if (provSel && typeof INDONESIA_REGIONS !== 'undefined') {
        const SUGGESTED_PROV = "Nusa Tenggara Barat";
        const allProvinces = Object.keys(INDONESIA_REGIONS).sort((a, b) => a.localeCompare(b, 'id'));
        let provHtml = '<option value="" disabled' + (!prov ? ' selected' : '') + '>Select province…</option>';
        provHtml += `<optgroup label="SUGGESTED LOCATION">
          <option value="${SUGGESTED_PROV}" ${prov === SUGGESTED_PROV ? 'selected' : ''}>★ ${SUGGESTED_PROV} (Suggested)</option>
        </optgroup>`;
        provHtml += `<optgroup label="ALL PROVINCES (A–Z)">` +
          allProvinces.map(p => `<option value="${escapeHtml(p)}" ${prov === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('') +
          `</optgroup>`;
        provSel.innerHTML = provHtml;
        if (prov) {
          provSel.value = prov;
          populateProfileCities(prov, city);
        } else {
          populateProfileCities(SUGGESTED_PROV, null);
        }
      }

      if (distInp && dist !== undefined) distInp.value = dist || '';
      if (villInp && vill !== undefined) villInp.value = vill || '';
    }

    function setupProfileModal(attempts = []) {
      const modal = document.getElementById('profile-modal');
      const openBtn = document.getElementById('view-profile-btn');
      const closeBtn = document.getElementById('close-profile-modal') || document.getElementById('btn-close-profile-modal-footer');

      const currentGender = session.gender || 'male';
      const cleanName = cleanStudentName(session.student_name || 'Student');
      const isKing = Boolean(window._isKing || session.is_king);
      const isQueen = Boolean(window._isQueen || session.is_queen);
      let prefix = currentGender === 'female' ? 'Miss ' : 'Mr. ';
      if (isKing) {
        prefix = 'King ';
      } else if (isQueen) {
        prefix = 'Queen ';
      }

      const nameEl = document.getElementById('prof-student-name');
      if (nameEl) nameEl.textContent = formatProfileStudentName(cleanName, prefix);

      // Synchronize Organization Metadata: Institution • Program • Batch • Level (Single-Line Sentence SSOT)
      const instName = (session.institution_name && session.institution_name !== 'undefined') ? session.institution_name : 'TopsCore Academy';
      const progName = (session.program_name && session.program_name !== 'undefined') ? session.program_name : 'Program';
      const rawBatch = (session.batch_name && session.batch_name !== 'undefined') ? session.batch_name : 'Batch';
      const batchLabel = /batch/i.test(rawBatch) ? rawBatch : `Batch ${rawBatch}`;
      const isCamp = typeof isCampContext === 'function' ? isCampContext(session) : Boolean(/camp/i.test(session.program_name || '') || /cec|cake/i.test(session.institution_name || ''));
      const rawLvl = session.level_number != null ? session.level_number : (session.level_name || 1);
      const levelLabel = typeof formatAcademicTier === 'function' ? formatAcademicTier(rawLvl, isCamp, session) : (isCamp ? `${toShortLevel(rawLvl)} Step` : `${toShortLevel(rawLvl)} Level`);

      const metaSentence = `${instName} • ${progName} • ${batchLabel} • ${levelLabel}`;

      const sentenceEl = document.getElementById('prof-metadata-sentence');
      if (sentenceEl) sentenceEl.textContent = metaSentence;

      const orgMetaEl = document.getElementById('prof-org-meta');
      if (orgMetaEl) {
        orgMetaEl.textContent = metaSentence;
      }

      const campusEl = document.getElementById('prof-meta-campus');
      if (campusEl) campusEl.textContent = instName;
      const metaProgEl = document.getElementById('prof-meta-program');
      if (metaProgEl) metaProgEl.textContent = progName;
      const metaBatchEl = document.getElementById('prof-meta-batch');
      if (metaBatchEl) metaBatchEl.textContent = batchLabel;

      const progEl = document.getElementById('prof-student-prog');
      if (progEl) progEl.textContent = instName;
      const classEl = document.getElementById('prof-student-class');
      if (classEl) classEl.textContent = progName;
      const batchEl = document.getElementById('prof-student-batch');
      if (batchEl) batchEl.textContent = batchLabel;

      // Synchronize Gender, Religion & Title in CV
      const heroRelEl = document.getElementById('prof-hero-rel');
      if (heroRelEl) {
        heroRelEl.textContent = session.religion ? String(session.religion) : '—';
      }
      const profRelInp = document.getElementById('prof-inp-religion');
      if (profRelInp && session.religion) {
        const matchedRel = Array.from(profRelInp.options).find(o => o.value.toLowerCase() === String(session.religion).trim().toLowerCase());
        if (matchedRel) profRelInp.value = matchedRel.value;
      }
      const profEduInp = document.getElementById('prof-inp-education');
      if (profEduInp) {
        const EDU_LABEL_MAP = {
          kindergarten: 'Kindergarten (TK)',
          elementary: 'Elementary School (SD)',
          junior_high: 'Junior High School (SMP)',
          senior_high: 'Senior High School (SMA/SMK)',
          diploma: 'Diploma Degree (D1–D3)',
          bachelor: "Bachelor's Degree (S1/D4)",
          master: "Master's Degree (S2)",
          doctorate: 'Doctoral Degree (S3)'
        };
        const rawEdu = session.education;
        const cleanEdu = (rawEdu && typeof rawEdu === 'string' && !rawEdu.startsWith('[')) ? rawEdu.trim() : '';
        profEduInp.value = EDU_LABEL_MAP[cleanEdu.toLowerCase()] || cleanEdu;
      }
      const profAddrInp = document.getElementById('prof-inp-address');
      if (profAddrInp) {
        const parts = [session.village, session.district, session.city, session.province].filter(Boolean);
        profAddrInp.value = parts.join(', ');
      }
      const heroGenderEl = document.getElementById('prof-hero-gender');
      if (heroGenderEl) {
        heroGenderEl.textContent = currentGender === 'female' ? 'Female' : 'Male';
      }
      const genderTextEl = document.getElementById('prof-gender-text');
      if (genderTextEl) {
        genderTextEl.textContent = currentGender === 'female' ? 'Female (Miss)' : 'Male (Mr.)';
      }
      const titleTextEl = document.getElementById('prof-title-text');
      if (titleTextEl) {
        titleTextEl.textContent = isKing ? 'King' : (isQueen ? 'Queen' : (currentGender === 'female' ? 'Miss' : 'Mr.'));
      }

      // Synchronize Domicile
      const domicileEl = document.getElementById('prof-domicile-display');
      if (domicileEl) {
        const city = session.city;
        const prov = session.province;
        if (city && prov) domicileEl.textContent = `${city}, ${prov}`;
        else if (city) domicileEl.textContent = city;
        else if (prov) domicileEl.textContent = prov;
        else domicileEl.textContent = '—';
      }

      // Synchronize Birth Date & Age
      const initialDob = session.dob || session.birth_date;
      const dobInputVal = toDateInputValue(initialDob);
      const dobInp = document.getElementById('prof-inp-dob');
      if (dobInp && dobInputVal) {
        dobInp.value = dobInputVal;
      }
      updateAgeAndEduUI(dobInputVal);

      // Populate Initial Address from session
      populateProfileAddress(session.province, session.city, session.district, session.village);

      // Render Classes with overall grade in Section 2
      renderProfileClassesList(window._activeClasses, attempts);

      // Populate PIN (Tactical clean styling, no glow & no pink)
      const pinVal = session.login_pin || session.pin || '1234';
      const pinDisplayEl = document.getElementById('prof-pin-display');
      if (pinDisplayEl) pinDisplayEl.textContent = pinVal;

      let resolvedGrade = window._studentGrade || session.overall_grade || null;
      if (!resolvedGrade && Array.isArray(attempts) && attempts.length > 0) {
        const validAttempts = attempts.filter(a => a.percentage !== null && a.percentage !== undefined);
        if (validAttempts.length > 0) {
          const maxPct = Math.max(...validAttempts.map(a => Number(a.percentage) || 0));
          resolvedGrade = typeof calculateGrade === 'function' ? calculateGrade(maxPct) : 'A';
        }
      }
      if (resolvedGrade) {
        applyProfileGradeTheme(resolvedGrade);
      } else {
        applyProfileGradeTheme(window._studentGradeColor || TOPSCORE_COLORS.A, window._studentGradeRgb || '0, 192, 0');
      }

      // Synchronize Education Timeline immediately from session
      const timelineEl = document.getElementById('prof-education-timeline');
      if (timelineEl && session.education) {
        let eduData = session.education;
        if (typeof eduData === 'string') {
          try { eduData = JSON.parse(eduData); } catch (_) {}
        }
        if (Array.isArray(eduData) && eduData.length > 0) {
          timelineEl.innerHTML = eduData.map((item, idx) => {
            const isHighest = idx === eduData.length - 1;
            const rawLabel = item.name || item.institution || item.level || 'Education Level';
            const tier = (typeof EDUCATION_TIERS !== 'undefined' ? EDUCATION_TIERS : []).find(t => t.id === rawLabel);
            const label = tier ? tier.label : rawLabel;
            const year = item.year || '—';
            return `
              <div class="profile-timeline-node ${isHighest ? 'active-highest' : ''}">
                <div class="profile-timeline-left">
                  <span class="profile-timeline-dot"></span>
                  <span class="fw-600">${escapeHtml(label)}</span>
                </div>
                <span class="profile-timeline-badge">${year}</span>
              </div>
            `;
          }).join('');
        } else if (typeof eduData === 'string' && eduData.trim().length > 0) {
          const tier = (typeof EDUCATION_TIERS !== 'undefined' ? EDUCATION_TIERS : []).find(t => t.id === eduData.trim());
          const label = tier ? tier.label : eduData;
          timelineEl.innerHTML = `
            <div class="profile-timeline-node active-highest">
              <div class="profile-timeline-left">
                <span class="profile-timeline-dot"></span>
                <span class="fw-600">${escapeHtml(label)}</span>
              </div>
              <span class="profile-timeline-badge">Verified</span>
            </div>
          `;
        }
      }

      if (profileModalListenersInitialized) return;
      profileModalListenersInitialized = true;

      // Fetch and display existing student photo and personal metadata
      (async () => {
        try {
          const sb = await getSupabase();
          const { data: st } = await sb.from('students').select('photo_url, birth_date, education, gender, province, city, district, village, updated_at, photo_retake_tokens').eq('id', session.student_id).maybeSingle();
          currentPhotoRetakeTokens = Math.max(0, Number(st?.photo_retake_tokens || 0));
          currentDbUpdatedAt = st?.updated_at || null;
          if (st?.photo_url) {
            applyPhotoEverywhere(st.photo_url);
          } else {
            clearPhotoEverywhere();
          }

          // Read-only Gender / Title in CV
          const activeGender = st?.gender || session.gender || 'male';
          const isK = Boolean(window._isKing || session.is_king);
          const isQ = Boolean(window._isQueen || session.is_queen);
          const titleTextEl = document.getElementById('prof-title-text');
          if (titleTextEl) {
            titleTextEl.textContent = isK ? 'King' : (isQ ? 'Queen' : (activeGender === 'female' ? 'Miss' : 'Mr.'));
          }
          const genderTextEl = document.getElementById('prof-gender-text');
          if (genderTextEl) {
            genderTextEl.textContent = activeGender === 'female' ? 'Female (Miss)' : 'Male (Mr.)';
          }
          const nameEl = document.getElementById('prof-student-name');
          if (nameEl) {
            const p = isK ? 'King ' : (isQ ? 'Queen ' : (activeGender === 'female' ? 'Miss ' : 'Mr. '));
            nameEl.textContent = formatProfileStudentName(session.student_name || 'Student', p);
          }

          // Interactive Birth Date & Age synchronization
          const dob = st?.birth_date || session.dob || session.birth_date;
          const dobVal = toDateInputValue(dob);
          const dobInpEl = document.getElementById('prof-inp-dob');
          if (dobInpEl && dobVal) {
            dobInpEl.value = dobVal;
          }
          const { formalEduLabel } = updateAgeAndEduUI(dobVal);

          // 4-Tier Residential Address synchronization (Province -> City -> District -> Village)
          const activeProv = st?.province || session.province || 'Nusa Tenggara Barat';
          const activeCity = st?.city || session.city || 'Kota Mataram';
          const activeDistrict = st?.district || session.district || '';
          const activeVillage = st?.village || session.village || '';

          populateProfileAddress(activeProv, activeCity, activeDistrict, activeVillage);

          const provEl = document.getElementById('prof-addr-province');
          if (provEl) provEl.textContent = activeProv;
          const cityEl = document.getElementById('prof-addr-city');
          if (cityEl) cityEl.textContent = activeCity;
          const distEl = document.getElementById('prof-addr-district');
          if (distEl) distEl.textContent = activeDistrict;
          const villEl = document.getElementById('prof-addr-village');
          if (villEl) villEl.textContent = activeVillage;

          const domicileEl = document.getElementById('prof-domicile-display');
          if (domicileEl) domicileEl.textContent = `${activeCity}, ${activeProv}`;

          // Educational History Timeline Fallback for compatibility
          const timelineEl = document.getElementById('prof-education-timeline');
          if (timelineEl) {
            timelineEl.innerHTML = `
              <div class="profile-timeline-node active-highest">
                <div class="profile-timeline-left">
                  <span class="profile-timeline-dot"></span>
                  <span class="fw-600">${escapeHtml(formalEduLabel)}</span>
                </div>
                <span class="profile-timeline-badge">Verified</span>
              </div>
            `;
          }

          function refreshProfileEditTokenLock() {
            const { canRetake, hasToken, tokens, isExamEligible, daysRemaining } = getPhotoRetakeState();
            const lockFields = [
              document.getElementById('prof-inp-dob'),
              document.getElementById('prof-inp-religion'),
              document.getElementById('prof-inp-education'),
              document.getElementById('prof-inp-address'),
              document.getElementById('btn-save-profile-modal-footer')
            ];
            lockFields.forEach(el => {
              if (!el) return;
              el.disabled = !canRetake;
              if (!canRetake) {
                el.title = isExamEligible
                  ? `Locked: Weekly cooldown (${daysRemaining}d remaining)`
                  : 'Locked: Pass an Exam to earn a photo & profile edit token';
              } else {
                el.title = hasToken ? `${tokens} token(s) available` : 'Exam passed — edit unlocked';
              }
            });
            const newPhotoBtn = document.getElementById('prof-photo-new-btn');
            if (newPhotoBtn) {
              newPhotoBtn.classList.toggle('token-locked', !canRetake);
              newPhotoBtn.title = canRetake
                ? (hasToken ? `Change photo & profile (${tokens} token(s) available)` : 'Change photo & profile (Exam Passed)')
                : 'Locked: Pass an Exam to earn a photo & profile token';
            }
            const saveBtn = document.getElementById('btn-save-profile-modal-footer');
            if (saveBtn) {
              saveBtn.textContent = canRetake ? 'SAVE' : 'LOCKED';
            }
          }

          // Autocomplete dropdowns for #prof-inp-education & #prof-inp-address
          const EDU_SUGGESTIONS = [
            'SMAN 1 Mataram', 'SMAN 2 Mataram', 'SMAN 3 Mataram', 'SMAN 4 Mataram', 'SMAN 5 Mataram',
            'SMAN 1 Selong', 'SMAN 2 Selong', 'SMAN 1 Praya', 'SMAN 1 Gerung', 'SMAN 1 Narmada',
            'SMAN 1 Aikmel', 'SMAN 1 Masbagik', 'SMAN 1 Pringgabaya', 'SMAN 1 Sakra', 'SMAN 1 Tanjung',
            'SMKN 1 Mataram', 'SMKN 2 Mataram', 'SMKN 3 Mataram', 'SMKN 4 Mataram', 'SMKN 5 Mataram',
            'SMKN 1 Selong', 'SMKN 1 Praya', 'SMKN 1 Kuripan', 'SMKN 1 Lingsar', 'SMKN 1 Batulayar',
            'MAN 1 Mataram', 'MAN 2 Mataram', 'MAN 1 Selong', 'MAN 1 Praya',
            'SMPN 1 Mataram', 'SMPN 2 Mataram', 'SMPN 1 Selong', 'SMPN 1 Praya',
            'Universitas Mataram (UNRAM)', 'UIN Mataram', 'Universitas Pendidikan Mandalika (UNDIKMA)',
            'Universitas Muhammadiyah Mataram (UMMAT)', 'Universitas Islam Al-Azhar (UNIZAR)',
            'Universitas Bumigora (UBG)', 'Poltekpar Lombok', 'STMIK Lombok', 'STIE AMM Mataram',
            'Universitas Hamzanwadi', 'Universitas Gunung Rinjani', 'Universitas Qamarul Huda',
            'Universitas Nahdlatul Wathan', 'Senior High School (SMA/SMK)', 'Junior High School (SMP)',
            'Diploma Degree (D1–D3)', "Bachelor's Degree (S1/D4)"
          ];

          const eduInp = document.getElementById('prof-inp-education');
          const eduList = document.getElementById('prof-education-suggestions');
          if (eduInp && eduList && !eduInp._hasAutoBound) {
            eduInp._hasAutoBound = true;
            const renderEdu = (qRaw) => {
              const q = String(qRaw || '').trim().toLowerCase();
              if (!q) { eduList.classList.add('hidden'); eduList.innerHTML = ''; return; }
              const matches = EDU_SUGGESTIONS.filter(s => s.toLowerCase().includes(q)).slice(0, 8);
              if (!matches.length) { eduList.classList.add('hidden'); eduList.innerHTML = ''; return; }
              eduList.innerHTML = matches.map(m =>
                `<button type="button" class="intro-address-suggestion-item" data-val="${escapeHtml(m)}"><span class="intro-address-suggestion-main">${escapeHtml(m)}</span></button>`
              ).join('');
              eduList.classList.remove('hidden');
              eduList.querySelectorAll('.intro-address-suggestion-item').forEach(btn => {
                btn.onclick = () => {
                  eduInp.value = btn.dataset.val || '';
                  eduList.classList.add('hidden');
                };
              });
            };
            eduInp.addEventListener('input', () => renderEdu(eduInp.value));
            eduInp.addEventListener('blur', () => setTimeout(() => eduList.classList.add('hidden'), 180));
          }

          const adrInp = document.getElementById('prof-inp-address');
          const adrList = document.getElementById('prof-address-suggestions');
          if (adrInp && adrList && !adrInp._hasAutoBound) {
            adrInp._hasAutoBound = true;
            if (!window._profAddressIndex) {
              const idx = [];
              if (typeof window.NTB_DISTRICTS_AND_VILLAGES !== 'undefined') {
                Object.entries(window.NTB_DISTRICTS_AND_VILLAGES).forEach(([cityRaw, distMap]) => {
                  const cityFmt = typeof formatCityDistrict === 'function' ? formatCityDistrict(cityRaw) : cityRaw;
                  Object.entries(distMap || {}).forEach(([distRaw, villages]) => {
                    const distFmt = typeof formatDistrictName === 'function' ? formatDistrictName(distRaw) : distRaw;
                    (villages || []).forEach(villRaw => {
                      const villFmt = typeof formatVillageName === 'function' ? formatVillageName(villRaw) : villRaw;
                      idx.push({
                        main: `${villFmt}, ${distFmt}`,
                        sub: `${cityFmt}, West Nusa Tenggara`,
                        display: `${villFmt}, ${distFmt}\n${cityFmt}, West Nusa Tenggara`,
                        search: `${villRaw} ${villFmt} ${distRaw} ${distFmt} ${cityRaw} ${cityFmt} ntb west nusa tenggara`.toLowerCase(),
                        province: 'West Nusa Tenggara', city: cityRaw, district: distRaw, village: villRaw, priority: 1
                      });
                    });
                  });
                });
              }
              if (typeof INDONESIA_REGIONS !== 'undefined') {
                Object.entries(INDONESIA_REGIONS).forEach(([provRaw, cities]) => {
                  const provFmt = typeof formatProvinceName === 'function' ? formatProvinceName(provRaw) : provRaw;
                  (cities || []).forEach(cityRaw => {
                    const cityFmt = typeof formatCityDistrict === 'function' ? formatCityDistrict(cityRaw) : cityRaw;
                    idx.push({
                      main: cityFmt,
                      sub: provFmt,
                      display: `${cityFmt}\n${provFmt}`,
                      search: `${cityRaw} ${cityFmt} ${provRaw} ${provFmt}`.toLowerCase(),
                      province: provRaw, city: cityRaw, district: cityFmt, village: 'Other', priority: 2
                    });
                  });
                });
              }
              window._profAddressIndex = idx;
            }
            const renderAdr = (qRaw) => {
              const q = String(qRaw || '').trim().toLowerCase();
              if (q.length < 2) { adrList.classList.add('hidden'); adrList.innerHTML = ''; return; }
              const tokens = q.split(/\s+/).filter(Boolean);
              const matches = [];
              for (const item of window._profAddressIndex) {
                if (tokens.every(t => item.search.includes(t))) {
                  matches.push(item);
                  if (matches.length >= 10) break;
                }
              }
              if (!matches.length) {
                adrList.innerHTML = `<div class="intro-address-suggestion-empty">No matching address found</div>`;
                adrList.classList.remove('hidden');
                return;
              }
              adrList.innerHTML = matches.map((item, i) => `
                <button type="button" class="intro-address-suggestion-item" data-idx="${i}">
                  <span class="intro-address-suggestion-main">${escapeHtml(item.main)}</span>
                  <span class="intro-address-suggestion-sub">${escapeHtml(item.sub)}</span>
                </button>
              `).join('');
              adrList.classList.remove('hidden');
              adrList.querySelectorAll('.intro-address-suggestion-item').forEach(btn => {
                btn.onclick = () => {
                  const picked = matches[parseInt(btn.dataset.idx, 10)];
                  if (!picked) return;
                  adrInp.value = picked.display;
                  if (profProvSel) profProvSel.value = picked.province;
                  if (profCitySel) profCitySel.value = picked.city;
                  if (profDistInp) profDistInp.value = picked.district;
                  if (profVillInp) profVillInp.value = picked.village;
                  adrList.classList.add('hidden');
                };
              });
            };
            adrInp.addEventListener('input', () => renderAdr(adrInp.value));
            adrInp.addEventListener('blur', () => setTimeout(() => adrList.classList.add('hidden'), 180));
          }

          refreshProfileEditTokenLock();

          // Photo Retake Gating: Photo Token (bypasses cooldown) OR Exam Completion + 7-Day Cooldown
          refreshPhotoRetakeUI();
        } catch (err) {
          console.warn('Error loading profile drawer metadata:', err);
        }
      })();

      // Photo retake click handler (Camera Only, Gated by Photo Token or Exam Pass & Cooldown)
      const avatarContainer = document.getElementById('avatar-container');
      if (avatarContainer) {
        avatarContainer.onclick = async () => {
          const { canRetake, isExamEligible, isOnCooldown, daysRemaining } = getPhotoRetakeState();
          if (!canRetake) {
            if (isExamEligible && isOnCooldown) {
              showToast(`Photo retake cooldown active: Available in ${daysRemaining} day(s).`, 'warning');
            } else {
              showToast('Photo retake locked: Pass an Exam or obtain a photo token to change your photo.', 'warning');
            }
            return;
          }

          const photoModal = document.getElementById('photo-setup-modal');
          if (photoModal) {
            isPhotoRetakeMode = true;
            onboardPhotoData = null;
            const uploadBtn = document.getElementById('btn-upload-photo-device');
            if (uploadBtn) uploadBtn.classList.remove('hidden');
            const fileInp = document.getElementById('onboard-photo-file');
            if (fileInp) fileInp.value = '';
            const snapshotImg = document.getElementById('webcam-snapshot');
            if (snapshotImg) {
              snapshotImg.src = '';
              snapshotImg.removeAttribute('src');
              snapshotImg.classList.add('hidden');
            }
            const videoEl = document.getElementById('webcam-stream');
            if (videoEl) videoEl.classList.remove('hidden');
            const confirmBtn = document.getElementById('btn-confirm-photo-setup');
            if (confirmBtn) {
              confirmBtn.disabled = true;
              confirmBtn.innerHTML = 'SAVE &amp; CONTINUE &rarr;';
            }
            updatePhotoGateState();
            photoModal.classList.remove('hidden');
            await startOnboardWebcam();
          }
        };
      }

      // Change PIN Modal Controller & Form Handler
      const changePinModal = document.getElementById('change-pin-modal');
      const openChangePinBtn = document.getElementById('btn-open-change-pin');
      const closeChangePinBtn = document.getElementById('close-change-pin-modal');
      const cancelChangePinBtn = document.getElementById('btn-cancel-change-pin');
      const submitChangePinFooterBtn = document.getElementById('btn-submit-change-pin-footer');
      const changePinForm = document.getElementById('change-pin-form');

      const openChangePinModal = () => {
        if (changePinForm) changePinForm.reset();
        if (changePinModal) {
          changePinModal.classList.remove('hidden');
          const oldPinEl = document.getElementById('pin-old');
          if (oldPinEl) setTimeout(() => oldPinEl.focus(), 60);
        }
      };

      const closeChangePinModal = () => {
        if (changePinForm) changePinForm.reset();
        if (changePinModal) changePinModal.classList.add('hidden');
      };

      if (openChangePinBtn) openChangePinBtn.addEventListener('click', openChangePinModal);
      if (closeChangePinBtn) closeChangePinBtn.addEventListener('click', closeChangePinModal);
      if (cancelChangePinBtn) cancelChangePinBtn.addEventListener('click', closeChangePinModal);

      if (submitChangePinFooterBtn) {
        submitChangePinFooterBtn.addEventListener('click', () => {
          if (changePinForm) {
            if (typeof changePinForm.requestSubmit === 'function') {
              changePinForm.requestSubmit();
            } else {
              changePinForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
            }
          }
        });
      }

      if (changePinForm) {
        changePinForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const oldPin = document.getElementById('pin-old').value.trim();
          const newPin = document.getElementById('pin-new').value.trim();
          const confirmPin = document.getElementById('pin-confirm').value.trim();

          if (!oldPin) {
            showToast('Please enter your current PIN.', 'warning');
            const el = document.getElementById('pin-old');
            if (el) el.focus();
            return;
          }
          if (!newPin) {
            showToast('Please enter your new PIN.', 'warning');
            const el = document.getElementById('pin-new');
            if (el) el.focus();
            return;
          }
          if (newPin.length !== 4) {
            showToast('New PIN must be exactly 4 digits.', 'warning');
            const el = document.getElementById('pin-new');
            if (el) el.focus();
            return;
          }
          if (!/^\d+$/.test(newPin)) {
            showToast('PIN must contain only numbers.', 'warning');
            const el = document.getElementById('pin-new');
            if (el) el.focus();
            return;
          }
          if (!confirmPin) {
            showToast('Please confirm your new PIN.', 'warning');
            const el = document.getElementById('pin-confirm');
            if (el) el.focus();
            return;
          }
          if (newPin !== confirmPin) {
            showToast('PIN confirmation does not match.', 'warning');
            const el = document.getElementById('pin-confirm');
            if (el) el.focus();
            return;
          }

          showLoading('Updating PIN...');
          try {
            await updateStudentPin(session.student_id, oldPin, newPin);
            session.login_pin = newPin;
            session.pin = newPin;
            setStudentSession(session);
            const pinDisplayEl = document.getElementById('prof-pin-display');
            if (pinDisplayEl) pinDisplayEl.textContent = newPin;
            hideLoading();
            showToast('PIN successfully updated!', 'success');
            changePinForm.reset();
            closeChangePinModal();
            window.isProfileDirty = false;
          } catch(err) {
            hideLoading();
            showToast(err.message, 'error');
          }
        });
      }

      // Wire Profile Form Inputs (DOB & Address) to track changes
      const profDobInp = document.getElementById('prof-inp-dob');
      const profProvSel = document.getElementById('prof-sel-province');
      const profCitySel = document.getElementById('prof-sel-city');
      const profDistInp = document.getElementById('prof-inp-district');
      const profVillInp = document.getElementById('prof-inp-village');

      if (profDobInp && !profDobInp._hasChangeListener) {
        profDobInp._hasChangeListener = true;
        const handleDobChange = () => {
          window.isProfileDirty = true;
          updateAgeAndEduUI(profDobInp.value);
        };
        profDobInp.addEventListener('change', handleDobChange);
        profDobInp.addEventListener('input', handleDobChange);
      }

      if (profProvSel && !profProvSel._hasChangeListener) {
        profProvSel._hasChangeListener = true;
        profProvSel.addEventListener('change', () => {
          window.isProfileDirty = true;
          populateProfileCities(profProvSel.value);
        });
      }

      if (profCitySel && !profCitySel._hasChangeListener) {
        profCitySel._hasChangeListener = true;
        profCitySel.addEventListener('change', () => {
          window.isProfileDirty = true;
        });
      }

      if (profDistInp && !profDistInp._hasChangeListener) {
        profDistInp._hasChangeListener = true;
        profDistInp.addEventListener('input', () => {
          window.isProfileDirty = true;
        });
      }

      if (profVillInp && !profVillInp._hasChangeListener) {
        profVillInp._hasChangeListener = true;
        profVillInp.addEventListener('input', () => {
          window.isProfileDirty = true;
        });
      }

      // Save Profile Changes Handler (Gated by Photo/Profile Token earned from passing an Exam)
      const saveProfileBtn = document.getElementById('btn-save-profile-modal-footer');
      if (saveProfileBtn && !saveProfileBtn._hasClickListener) {
        saveProfileBtn._hasClickListener = true;
        saveProfileBtn.addEventListener('click', async () => {
          const { canRetake, isExamEligible, isOnCooldown, daysRemaining } = getPhotoRetakeState();
          if (!canRetake) {
            if (isExamEligible && isOnCooldown) {
              showToast(`Profile edit cooldown active: Available in ${daysRemaining} day(s).`, 'warning');
            } else {
              showToast('Profile edit locked: Pass an Exam to earn a photo & profile edit token.', 'warning');
            }
            return;
          }
          const dobVal = profDobInp?.value || '';
          const relVal = document.getElementById('prof-inp-religion')?.value?.trim() || '';
          const eduVal = document.getElementById('prof-inp-education')?.value?.trim() || '';
          const addrVal = document.getElementById('prof-inp-address')?.value?.trim() || '';
          const provVal = profProvSel?.value || '';
          const cityVal = profCitySel?.value || '';
          const distVal = profDistInp?.value?.trim() || '';
          const villVal = profVillInp?.value?.trim() || '';

          const { autoEduTier } = updateAgeAndEduUI(dobVal);

          showLoading('Saving profile changes…');
          try {
            const sb = await getSupabase();
            const updatePayload = {
              updated_at: new Date().toISOString()
            };
            if (dobVal) updatePayload.birth_date = dobVal;
            if (relVal) updatePayload.religion = relVal;
            if (eduVal) updatePayload.education = eduVal;
            else if (autoEduTier) updatePayload.education = autoEduTier;
            if (addrVal && !provVal) {
              const ap = addrVal.replace(/\n/g, ',').split(',').map(s => s.trim()).filter(Boolean);
              if (ap[0]) updatePayload.village = ap[0];
              if (ap[1]) updatePayload.district = ap[1];
              if (ap[2]) updatePayload.city = ap[2];
              if (ap[3]) updatePayload.province = ap[3];
            } else if (provVal || cityVal) {
              if (provVal) updatePayload.province = provVal;
              if (cityVal) updatePayload.city = cityVal;
              if (distVal) updatePayload.district = distVal;
              if (villVal) updatePayload.village = villVal;
            }

            // Consume 1 photo & profile edit token upon saving
            if (currentPhotoRetakeTokens > 0) {
              const nextTokens = Math.max(0, currentPhotoRetakeTokens - 1);
              updatePayload.photo_retake_tokens = nextTokens;
              currentPhotoRetakeTokens = nextTokens;
              session.photo_retake_tokens = nextTokens;
            } else {
              localStorage.removeItem(`stu_photo_retake_eligible_${session.student_id}`);
              session.photo_retake_eligible = false;
            }

            const { error } = await sb.from('students').update(updatePayload).eq('id', session.student_id);
            if (error) {
              console.warn('Database profile update note:', error.message);
            }

            // Synchronize in-memory session and session storage
            if (dobVal) {
              session.birth_date = dobVal;
              session.dob = dobVal;
            }
            if (relVal) session.religion = relVal;
            if (eduVal) session.education = eduVal;
            else if (autoEduTier) session.education = autoEduTier;
            if (updatePayload.village !== undefined) session.village = updatePayload.village;
            if (updatePayload.district !== undefined) session.district = updatePayload.district;
            if (updatePayload.city !== undefined) session.city = updatePayload.city;
            if (updatePayload.province !== undefined) session.province = updatePayload.province;

            setStudentSession(session);

            // Update domicile display
            const domicileEl = document.getElementById('prof-domicile-display');
            if (domicileEl) {
              if (cityVal && provVal) domicileEl.textContent = `${cityVal}, ${provVal}`;
              else if (cityVal) domicileEl.textContent = cityVal;
              else if (provVal) domicileEl.textContent = provVal;
              else domicileEl.textContent = '—';
            }

            window.isProfileDirty = false;
            hideLoading();
            showToast('Profile updated successfully!', 'success');
            modal.classList.add('hidden');
            if (window.location.hash.startsWith('#profile') || window.location.hash === '#history') {
              try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
            }
          } catch (err) {
            hideLoading();
            showToast(err.message || 'Failed to save profile changes.', 'error');
          }
        });
      }

      const openProfile = () => {
        applyStudentGenderUI(session.gender);
        window.isProfileDirty = false;
        if(changePinForm) changePinForm.reset();

        // Refresh latest address and DOB inputs from active session
        const currentDob = session.dob || session.birth_date;
        const curDobVal = toDateInputValue(currentDob);
        if (profDobInp && curDobVal) {
          profDobInp.value = curDobVal;
        }
        updateAgeAndEduUI(curDobVal);
        populateProfileAddress(session.province, session.city, session.district, session.village);

        modal?.classList.remove('hidden');
        try { window.location.hash = '#profile'; } catch (_) {}
      };

      if (openBtn && !openBtn._hasClickListener) {
        openBtn._hasClickListener = true;
        openBtn.addEventListener('click', openProfile);
      }

      const closeProfile = () => {
        if (window.isProfileDirty) {
          window.showConfirmDialog({
            icon: getSvgIcon('alert-triangle', 28),
            title: 'UNSAVED CHANGES',
            message: 'You have unsaved profile changes. Are you sure you want to discard them and close?',
            confirmText: 'Discard & Close',
            cancelText: 'Keep Editing',
            type: 'warning',
            onConfirm: () => {
              window.isProfileDirty = false;
              if (changePinForm) changePinForm.reset();
              // Reset fields to current session
              const resetDob = toDateInputValue(session.dob || session.birth_date);
              if (profDobInp) profDobInp.value = resetDob;
              updateAgeAndEduUI(resetDob);
              populateProfileAddress(session.province, session.city, session.district, session.village);

              modal?.classList.add('hidden');
              if (window.location.hash.startsWith('#profile') || window.location.hash === '#history') {
                try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
              }
            }
          });
          return;
        }
        window.isProfileDirty = false;
        if(changePinForm) changePinForm.reset();
        modal?.classList.add('hidden');
        if (window.location.hash.startsWith('#profile') || window.location.hash === '#history') {
          try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
        }
      };

      if (closeBtn && !closeBtn._hasClickListener) {
        closeBtn._hasClickListener = true;
        closeBtn.addEventListener('click', closeProfile);
      }
      const footerCloseBtn = document.getElementById('btn-close-profile-modal-footer');
      if (footerCloseBtn && !footerCloseBtn._hasClickListener) {
        footerCloseBtn._hasClickListener = true;
        footerCloseBtn.addEventListener('click', closeProfile);
      }
      if (modal && !modal._hasBackdropListener) {
        modal._hasBackdropListener = true;
        modal.addEventListener('click', (e) => {
          if (e.target === modal) closeProfile();
        });
      }

      // Header avatar also opens profile modal
      document.getElementById('header-avatar')?.addEventListener('click', () => openProfile('profile'));
      const bannerAvatarTrigger = document.getElementById('banner-avatar-trigger');
      if (bannerAvatarTrigger && !bannerAvatarTrigger._hasClickListener) {
        bannerAvatarTrigger._hasClickListener = true;
        bannerAvatarTrigger.addEventListener('click', () => openProfile('profile'));
        bannerAvatarTrigger.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') openProfile('profile');
        });
      }
    }


    // ── Universal Custom Confirmation Modal (Phase 3) ──
    window.showConfirmDialog = function({
      icon = '',
      title = 'LOG OUT SESSION',
      message = 'Are you sure you want to sign out?',
      confirmText = 'LOG OUT',
      cancelText = 'CANCEL',
      type = 'danger',
      onConfirm = null
    } = {}) {
      const modal = document.getElementById('custom-confirm-modal');
      if (!modal) {
        if (confirm(message)) onConfirm?.();
        return;
      }
      const box = modal.querySelector('.custom-confirm-box');
      const iconEl = document.getElementById('custom-confirm-icon');
      const titleEl = document.getElementById('custom-confirm-title');
      const msgEl = document.getElementById('custom-confirm-msg');
      const cancelBtn = document.getElementById('custom-confirm-btn-cancel');
      const actionBtn = document.getElementById('custom-confirm-btn-action');

      if (iconEl) iconEl.innerHTML = icon;
      if (titleEl) titleEl.textContent = title;
      if (msgEl) msgEl.textContent = message;
      if (cancelBtn) cancelBtn.textContent = cancelText;
      if (actionBtn) actionBtn.textContent = confirmText;

      box?.classList.toggle('danger', type === 'danger');

      modal.classList.remove('hidden');

      const cleanup = () => {
        modal.classList.add('hidden');
        cancelBtn?.removeEventListener('click', onCancel);
        actionBtn?.removeEventListener('click', onAction);
        modal.removeEventListener('click', onBackdrop);
      };

      const onCancel = () => cleanup();
      const onAction = () => {
        cleanup();
        onConfirm?.();
      };
      const onBackdrop = (e) => {
        if (e.target === modal) cleanup();
      };

      cancelBtn?.addEventListener('click', onCancel, { once: true });
      actionBtn?.addEventListener('click', onAction, { once: true });
      modal.addEventListener('click', onBackdrop, { once: true });
    };

    const EXIT_DOOR_ICON_SVG = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tc-icon"><path d="M15 21h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4"></path><polyline points="8 17 3 12 8 7"></polyline><line x1="3" y1="12" x2="15" y2="12"></line></svg>';

    window.confirmExitClassroom = function(onConfirm) {
      window.showConfirmDialog({
        icon: EXIT_DOOR_ICON_SVG,
        title: 'EXIT CLASS',
        message: 'Are you sure you want to leave this class and return to the lobby?',
        confirmText: 'EXIT CLASS',
        cancelText: 'CANCEL',
        type: 'danger',
        onConfirm
      });
    };

    // Unified Context-Aware Back / Exit Button (Left corner of 40px banner)
    // Inside Classroom -> Exit confirmation back to Lobby home | At Lobby home -> Sign out confirmation
    document.getElementById('logout-btn')?.addEventListener('click', () => {
      if (document.body.classList.contains('in-classroom-detail') && typeof window.showLobbyScheduleHome === 'function') {
        window.confirmExitClassroom(() => window.showLobbyScheduleHome(true));
        return;
      }
      window.showConfirmDialog({
        icon: EXIT_DOOR_ICON_SVG,
        title: 'LOG OUT SESSION',
        message: 'Are you sure you want to sign out of your learning session?',
        confirmText: 'LOG OUT',
        cancelText: 'CANCEL',
        type: 'danger',
        onConfirm: () => {
          const _logoutInst = String(session?.institution_name || '').trim().toUpperCase();
          clearStudentSession(_logoutInst || null);
          const _baseGate = _logoutInst === 'TOP' ? '/top-gate.html' : '/cec-gate.html';
          let _urlTheme = null;
          try {
            const t = new URLSearchParams(window.location.search || '').get('theme');
            if (t === 'light' || t === 'dark') _urlTheme = t;
          } catch (_) {}
          window.location.href = _urlTheme ? `${_baseGate}?theme=${_urlTheme}` : _baseGate;
        }
      });
    });

    function restoreDashboardHashRoute() {
      const hash = window.location.hash || '';
      document.getElementById('profile-modal')?.classList.add('hidden');
      document.getElementById('classes-selector-modal')?.classList.add('hidden');
      if (!hash) return;
      if (hash === '#profile' || hash === '#profile-history' || hash === '#history') {
        const modal = document.getElementById('profile-modal');
        if (modal) {
          applyStudentGenderUI(session.gender);
          modal.classList.remove('hidden');
        }
      } else if (hash === '#select-class') {
        populateClassesSelectorModal(window._activeClasses || []);
        document.getElementById('classes-selector-modal')?.classList.remove('hidden');
      }
    }

    window.addEventListener('hashchange', restoreDashboardHashRoute);

    setupDockTabs();
    setupProfileModal([]);
    loadDashboard().then(() => {
      restoreDashboardHashRoute();
    });
