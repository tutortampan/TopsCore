import { generateAvatarDataUri } from './utils/avatar-engine.js?v=20261106_v160';
/**
 * TopsCore — Test Engine Module
 * Extracted from test.html
 */

import { startTest, submitTest, getServerTimeWita, checkAndTriggerLevelUp, getSecuritySettings, renderSmartStudentName, fetchClassTestSettings, isVocabularyTest, isSelectionExam, isRecognitionVocabTest, resolveActiveTestSession, hydrateMissingMcOptions } from './api.js?v=20261127_v689';
    import { requireStudentSession, setStudentSession, handleRevokedStudentSession } from './session.js?v=20261106_v160';
    import { showToast, showLoading, hideLoading, formatTime, escapeHtml, escHtml, applyInstitutionTheme } from './app.js?v=20261106_v160';
    import { startCountdown, isExpired } from './timer.js?v=20261106_v160';
    import { createSpeechSession, isSpeechSupported, createCompressedAudioRecorder } from './speech.js?v=20261216_v359';
    import { syncToSheets } from './sheets-sync.js?v=20261106_v160';
    import { SUPABASE_URL, SUPABASE_ANON_KEY, getSupabase, isEdgeFunctionOffline } from './supabase.js?v=20261106_v160';
    import { requestScreenWakeLock, releaseScreenWakeLock, bindWakeLockGestures, getWakeLockStatus } from './wake-lock.js?v=20261106_v160';
import { getSvgIcon } from './svg-icons.js?v=20261114_v487';
import { formatTestDisplay, isExam, validateDescriptionSentence, getVocabDefaultPaceSeconds } from './grading.js?v=20261106_v160';

    // Arm wake lock gestures on first interaction
    bindWakeLockGestures();
    window.getWakeLockStatus = getWakeLockStatus;
    window.requestScreenWakeLock = requestScreenWakeLock;
    window.releaseScreenWakeLock = releaseScreenWakeLock;

    // escapeHtml / escHtml imported canonically
    window.escapeHtml = escapeHtml;

    window.openSubmitModal = openSubmitModal;

    const session = requireStudentSession();
    if (!session) throw new Error('Not authenticated');
    applyInstitutionTheme(session.institution_name);

    // Single-Session Lock Check (auto-logout if student logged in on another device)
    import('./api.js?v=20261203_v713').then(async ({ verifyStudentSessionLock }) => {
      if (session.session_token && typeof verifyStudentSessionLock === 'function') {
        const ok = await verifyStudentSessionLock(session.student_id, session.session_token);
        if (!ok) {
          handleRevokedStudentSession('This account is now active on another device. You have been logged out.');
        }
      }
    }).catch(() => {});

    function withInstQuery(url) {
      const inst = String((typeof session !== 'undefined' ? session?.institution_name : '') || new URLSearchParams(window.location.search).get('inst') || '').trim().toUpperCase();
      if ((inst === 'CEC' || inst === 'TOP') && !/[?&]inst=/.test(url)) {
        return url + (url.includes('?') ? '&' : '?') + `inst=${inst}`;
      }
      return url;
    }
    if (typeof window !== 'undefined') {
      window._scopedLobbyUrl = withInstQuery('lobby.html');
    }

    // Back-Forward Cache (bfcache) & Post-Submit Re-Entry Guard:
    // Prevents mobile Back button from restoring a submitted test from browser cache.
    window.addEventListener('pageshow', (event) => {
      if (event.persisted || window._testSubmittedLock) {
        const targetAttemptId = attemptData?.id || sessionStorage.getItem('topscore_attempt_id');
        if (targetAttemptId) {
          window.location.replace(withInstQuery(`result.html?attempt_id=${encodeURIComponent(targetAttemptId)}`));
        } else {
          window.location.replace(withInstQuery('lobby.html'));
        }
      }
    });

    const urlParams = new URLSearchParams(window.location.search);
    // Case-insensitive test ID extraction — resilient across all URL param casings
    let testId = urlParams.get('id') ||
                       urlParams.get('test_id') ||
                       urlParams.get('Test_id') ||
                       urlParams.get('TEST_id') ||
                       sessionStorage.getItem('topscore_test_id');

    if (testId === 'test-test-id') {
      sessionStorage.removeItem('topscore_test_id');
      testId = urlParams.get('id') || urlParams.get('test_id');
    }

    if (testId) {
      // Normalize to lowercase key for consistency going forward
      sessionStorage.setItem('topscore_test_id', testId);
    }
    if (urlParams.get('attempt_id')) {
      sessionStorage.setItem('topscore_attempt_id', urlParams.get('attempt_id'));
    }
    if (!testId) {
      console.warn('No valid test ID found. Redirecting to dashboard.');
      window.location.href = withInstQuery('lobby.html');
    }

    let currentIndex = 0;
    let allAnswerRows = [];
    let answerRows = [];
    let testsections = [];
    let currentSectionIndex = 0;
    let attemptData = null;
    let testData = null;
    let testDisplayName = '';
    let timerController = null;
    let answeredMap = {}; // attempt_answer_id -> student_answer
    window.answeredMap = answeredMap;
    let requestedSection = (urlParams.get('section') || urlParams.get('part') || '').toLowerCase();

    // —— Global Speech Session & Auto-Advance Controllers ——
    let currentActiveSpeechSession = null;
    let _mcAutoAdvanceTimer = null;

    // In-Browser Camera & Media State (Zero Supabase Storage Egress per DECISION-054)
    window._activeCameraStream = null;
    window._capturedPhotos = window._capturedPhotos || {};

    function stopActiveCameraStream() {
      if (window._activeCameraStream) {
        try {
          window._activeCameraStream.getTracks().forEach(t => t.stop());
        } catch (_) {}
        window._activeCameraStream = null;
      }
    }

    function abortActiveSpeechSession() {
      stopActiveCameraStream();
      if (currentActiveSpeechSession) {
        try { currentActiveSpeechSession.abort(); } catch (_) {}
        currentActiveSpeechSession = null;
      }
      window._isSpeechRecognitionEngaged = false;
      // Release iOS AVAudioSession from any active AudioContext output lock
      if (audioCtx && audioCtx.state === 'running') {
        try { audioCtx.suspend().catch(() => {}); } catch (_) {}
      }
    }

    /**
     * Prepare iOS AVAudioSession and anti-cheat focus guard synchronously BEFORE calling recognition.start().
     * Must remain synchronous so iOS Safari preserves the user-gesture token for recognition.start().
     */
    function prepareAudioRouteForSpeech() {
      window._isSpeechRecognitionEngaged = true;
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      if (audioCtx && audioCtx.state === 'running') {
        try { audioCtx.suspend().catch(() => {}); } catch (_) {}
      }
      const fbv = document.querySelector('video[webkit-playsinline]');
      if (fbv && !fbv.paused) {
        try { fbv.pause(); } catch (_) {}
      }
    }

    function cancelMcAutoAdvance() {
      if (_mcAutoAdvanceTimer) {
        clearTimeout(_mcAutoAdvanceTimer);
        _mcAutoAdvanceTimer = null;
      }
    }

    function scheduleMcAutoAdvance(delay = 400) {
      cancelMcAutoAdvance();
      _mcAutoAdvanceTimer = setTimeout(() => {
        _mcAutoAdvanceTimer = null;
        const nextBtn = document.getElementById('bottom-next-btn');
        if (nextBtn && (nextBtn.textContent.includes('Next') || nextBtn.textContent.includes('Bonus') || nextBtn.textContent.includes('Submit')) && !nextBtn.disabled) {
          nextBtn.click();
        }
      }, delay);
    }

    // —— Anti-Cheat State & Multi-Sound Alert Engine ——
    let isTestActive = false;
    let cheatInterval = null;
    let audioCtx = null;
    let _activeOscNodes = []; // track all active oscillator/source nodes for clean stop
    let _activeGainNodes = [];
    let _activeAudioSource = null; // for custom audio buffer source
    let securityConfig = { enabled: true, soundEnabled: true, countdownSeconds: 10, soundType: 'police_siren', customSoundB64: '' };

    // Mobile Audio Unlock on first interaction (iOS / Android Safe)
    // Strictly lazy: do NOT instantiate AudioContext until an anti-cheat siren or tone is explicitly needed!
    const unlockAudio = () => {
      // AudioContext pre-allocation eliminated to keep iOS AVAudioSession free for microphone
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('click', unlockAudio, { once: true, passive: true });
    document.addEventListener('touchstart', unlockAudio, { once: true, passive: true });

    // ─── Sound Engine Helpers ──────────────────────────────────────
    function _getCtx() {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    }

    function _makeOsc(type, freq, gainVal, ctx) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.value = gainVal;
      osc.connect(g);
      g.connect(ctx.destination);
      _activeOscNodes.push(osc);
      _activeGainNodes.push(g);
      return { osc, g };
    }

    // ─── Individual Sound Implementations ────────────────────────
    const CHEAT_SOUNDS = {

      // 1. Police Siren (original, improved)
      police_siren(ctx) {
        const { osc, g } = _makeOsc('sawtooth', 650, 0.35, ctx);
        const now = ctx.currentTime;
        const cycle = 0.5;
        for (let i = 0; i < 40; i++) {
          const t = now + i * cycle * 2;
          osc.frequency.linearRampToValueAtTime(1250, t + cycle);
          osc.frequency.linearRampToValueAtTime(650, t + cycle * 2);
        }
        osc.start();
      },

      // 2. Alarm Beeps — sharp repeating beeps like a door alarm
      alarm_beep(ctx) {
        const now = ctx.currentTime;
        for (let i = 0; i < 20; i++) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'square';
          osc.frequency.value = 880;
          g.gain.setValueAtTime(0, now + i * 0.35);
          g.gain.linearRampToValueAtTime(0.4, now + i * 0.35 + 0.02);
          g.gain.setValueAtTime(0.4, now + i * 0.35 + 0.18);
          g.gain.linearRampToValueAtTime(0, now + i * 0.35 + 0.22);
          osc.connect(g); g.connect(ctx.destination);
          osc.start(now + i * 0.35);
          osc.stop(now + i * 0.35 + 0.25);
          _activeOscNodes.push(osc); _activeGainNodes.push(g);
        }
      },

      // 3. Red Alert — Star-Trek-style descending wail
      red_alert(ctx) {
        const { osc, g } = _makeOsc('sawtooth', 1100, 0.3, ctx);
        const now = ctx.currentTime;
        const cycle = 0.8;
        for (let i = 0; i < 24; i++) {
          const t = now + i * cycle;
          osc.frequency.setValueAtTime(1100, t);
          osc.frequency.exponentialRampToValueAtTime(400, t + cycle * 0.8);
        }
        osc.start();
      },

      // 4. Buzzer — harsh exam-room buzzer
      buzzer(ctx) {
        const { osc, g } = _makeOsc('square', 110, 0.45, ctx);
        const now = ctx.currentTime;
        g.gain.setValueAtTime(0.45, now);
        for (let i = 0; i < 10; i++) {
          g.gain.setValueAtTime(0.45, now + i * 0.3);
          g.gain.setValueAtTime(0, now + i * 0.3 + 0.15);
        }
        osc.start();
        osc.stop(now + 3.5);
      },

      // 5. Warning Tone — calm but insistent dual-tone
      warning_tone(ctx) {
        const now = ctx.currentTime;
        [660, 880].forEach((freq, idx) => {
          const { osc, g } = _makeOsc('sine', freq, 0.28, ctx);
          const offset = idx * 0.5;
          for (let i = 0; i < 16; i++) {
            g.gain.setValueAtTime(0, now + offset + i * 1.0);
            g.gain.linearRampToValueAtTime(0.28, now + offset + i * 1.0 + 0.05);
            g.gain.setValueAtTime(0.28, now + offset + i * 1.0 + 0.38);
            g.gain.linearRampToValueAtTime(0, now + offset + i * 1.0 + 0.45);
          }
          osc.start();
        });
      },

      // 6. Laser Blast — sci-fi descending laser
      laser_blast(ctx) {
        const now = ctx.currentTime;
        for (let i = 0; i < 12; i++) {
          const { osc, g } = _makeOsc('sawtooth', 1200, 0.3, ctx);
          const t = now + i * 0.4;
          osc.frequency.setValueAtTime(1200, t);
          osc.frequency.exponentialRampToValueAtTime(200, t + 0.3);
          g.gain.setValueAtTime(0.3, t);
          g.gain.linearRampToValueAtTime(0, t + 0.32);
          osc.start(t); osc.stop(t + 0.35);
        }
      },

      // 7. Dramatic Klaxon — low pulsing klaxon like a ship alarm
      klaxon(ctx) {
        const now = ctx.currentTime;
        for (let i = 0; i < 12; i++) {
          const { osc, g } = _makeOsc('square', i % 2 === 0 ? 220 : 180, 0.4, ctx);
          const t = now + i * 0.35;
          g.gain.setValueAtTime(0.4, t);
          g.gain.setValueAtTime(0, t + 0.28);
          osc.start(t); osc.stop(t + 0.32);
        }
      }
    };

    // ─── Public play / stop ───────────────────────────────────────
    function startPoliceSiren() {
      if (!securityConfig.soundEnabled) return;
      try {
        const ctx = _getCtx();
        stopPoliceSiren();
        const type = securityConfig.soundType || 'police_siren';
        const fn = (type !== 'custom' && CHEAT_SOUNDS[type]) ? CHEAT_SOUNDS[type] : CHEAT_SOUNDS.police_siren;
        fn(ctx);
        // Phone haptic vibration
        if (navigator.vibrate) {
          try { navigator.vibrate([300, 150, 300, 150, 300, 150, 600]); } catch (_) {}
        }
      } catch (e) {
        console.warn('Cheat sound error:', e);
      }
    }

    function startCalmTone() {
      if (!securityConfig.soundEnabled) return;
      try {
        const ctx = _getCtx();
        stopPoliceSiren();
        CHEAT_SOUNDS.warning_tone(ctx);
        if (navigator.vibrate) {
          try { navigator.vibrate([200, 100, 200]); } catch (_) {}
        }
      } catch (e) {
        console.warn('Calm tone error:', e);
      }
    }

    function stopPoliceSiren() {
      try {
        _activeOscNodes.forEach(n => { try { n.stop(); n.disconnect(); } catch (_) {} });
        _activeGainNodes.forEach(g => { try { g.disconnect(); } catch (_) {} });
        _activeOscNodes = [];
        _activeGainNodes = [];
        if (_activeAudioSource) {
          try { _activeAudioSource.stop(); _activeAudioSource.disconnect(); } catch (_) {}
          _activeAudioSource = null;
        }
        if (navigator.vibrate) {
          try { navigator.vibrate(0); } catch (_) {}
        }
        if (audioCtx && audioCtx.state === 'running') {
          try { audioCtx.suspend().catch(() => {}); } catch (_) {}
        }
      } catch (_) {}
    }

    function playSuccessChime() {
      try {
        const ctx = _getCtx();
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(659.25, now); // E5
        osc1.frequency.exponentialRampToValueAtTime(830.61, now + 0.12); // G#5

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(1318.5, now + 0.08); // E6 sparkle overtone

        g.gain.setValueAtTime(0.01, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        osc1.connect(g);
        osc2.connect(g);
        g.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now + 0.08);
        osc1.stop(now + 0.45);
        osc2.stop(now + 0.45);
      } catch (_) {}
    }

    function playCameraShutterSound() {
      try {
        const ctx = _getCtx();
        const now = ctx.currentTime;
        const click = (time, freq) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, time);
          osc.frequency.exponentialRampToValueAtTime(120, time + 0.03);
          g.gain.setValueAtTime(0.2, time);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(time);
          osc.stop(time + 0.04);
        };
        click(now, 1400);
        click(now + 0.06, 800);
      } catch (_) {}
    }

    function triggerHapticFeedback(pattern = [35]) {
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(pattern);
        }
      } catch (_) {}
    }

    // Intercept Back / Return Button
    function lockHistory() {
      for (let i = 0; i < 5; i++) {
        history.pushState({ TESTLocked: true, step: i }, '', location.href);
      }
      window.addEventListener('popstate', () => {
        if (isTestActive) {
          for (let i = 0; i < 3; i++) {
            history.pushState({ TESTLocked: true, step: i }, '', location.href);
          }
          triggerCheatAlert('Back button pressed / Fullscreen exit attempted');
        }
      });
    }

    let cheatStrikes = 0;
    const MAX_STRIKES = 10;
    let isCheatAlertActive = false;
    let cheatDeadline = 0;
    let lastCheatTriggerTime = 0;

    // Restore persistent strike count across page refreshes for this attempt
    try {
      const currentAttId = attemptData?.id || sessionStorage.getItem('topscore_attempt_id');
      if (currentAttId) {
        const savedStrikes = parseInt(sessionStorage.getItem(`topscore_strikes_${currentAttId}`), 10);
        if (!isNaN(savedStrikes) && savedStrikes > 0) {
          cheatStrikes = savedStrikes;
        }
      }
    } catch (_) {}

    function triggerCheatAlert(reason) {
      if (!isTestActive || !securityConfig.enabled) return;

      // Guard 1: Ignore blur events if speech recognition or mic is active (prevents false alarms on Android/Chrome OS intent)
      if (window._isSpeechRecognitionEngaged && (reason.includes('focus') || reason.includes('blur'))) {
        return;
      }

      const now = Date.now();
      // Cooldown & Active Guard: Prevent multi-event cascade (e.g. popstate + blur + visibilitychange firing in 1s on side panel or return button)
      if (isCheatAlertActive || (now - lastCheatTriggerTime < 2500)) {
        return;
      }
      lastCheatTriggerTime = now;
      isCheatAlertActive = true;

      cheatStrikes++;
      try {
        const currentAttId = attemptData?.id || sessionStorage.getItem('topscore_attempt_id');
        if (currentAttId) {
          sessionStorage.setItem(`topscore_strikes_${currentAttId}`, String(cheatStrikes));
        }
      } catch (_) {}

      // Local warning counter in student browser (Zero Supabase audit log spam per user directive)

      // Safely buffer and persist answers immediately
      saveCurrentAnswer();

      const overlay = document.getElementById('cheat-overlay');
      const countEl = document.getElementById('cheat-timer-count');
      const reasonEl = document.getElementById('cheat-reason');
      const strikeBadge = document.getElementById('cheat-strikes-badge');
      const dismissBtn = document.getElementById('dismiss-cheat-btn');

      // Check if 10 warnings limit is exceeded (auto-submit on violation after 10 warnings)
      if (cheatStrikes > MAX_STRIKES) {
        if (strikeBadge) {
          strikeBadge.textContent = `{ LIMIT EXCEEDED (${MAX_STRIKES}/${MAX_STRIKES}) }`;
        }
        if (reasonEl) {
          reasonEl.textContent = `TEST TERMINATED: Maximum warning limit (${MAX_STRIKES} warnings) exceeded!`;
        }
        if (countEl) countEl.textContent = '0';
        if (dismissBtn) dismissBtn.style.display = 'none';
        if (overlay) overlay.style.display = 'flex';
        startPoliceSiren();
        showToast(`Exam terminated: Warning limit (${MAX_STRIKES} strikes) exceeded.`, 'error', 6000);
        setTimeout(() => {
          stopPoliceSiren();
          dismissCheatAlert();
          doSubmit(true);
        }, 1500);
        return;
      }

      // Display warning for Strike 1 to 10 (Option B: Ultra Clean Equal-Spacing Card - Phase 426)
      const isFinalWarning = (cheatStrikes === MAX_STRIKES);
      if (strikeBadge) {
        strikeBadge.textContent = isFinalWarning ? `{ FINAL WARNING (${cheatStrikes}/${MAX_STRIKES}) }` : `{ STRIKE ${cheatStrikes} / ${MAX_STRIKES} }`;
      }

      if (reasonEl) {
        reasonEl.textContent = isFinalWarning
          ? `FINAL WARNING: ${reason}! You have reached the maximum limit of ${MAX_STRIKES} warnings.`
          : `WARNING: ${reason}!`;
      }

      if (dismissBtn) {
        dismissBtn.style.display = 'flex';
        dismissBtn.innerHTML = isFinalWarning
          ? '<span>RETURN TO TEST (FINAL)</span>'
          : '<span>RETURN TO TEST</span>';
      }

      if (overlay) overlay.style.display = 'flex';

      // Always play warning sound on security alert
      startPoliceSiren();

      const durationSeconds = 10; // Phase 426: Authoritative 10s auto-submit countdown
      cheatDeadline = Date.now() + (durationSeconds * 1000);
      if (countEl) countEl.textContent = durationSeconds;

      if (cheatInterval) clearInterval(cheatInterval);
      cheatInterval = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((cheatDeadline - Date.now()) / 1000));
        if (countEl) countEl.textContent = remaining;
        if (remaining <= 0) {
          clearInterval(cheatInterval);
          cheatInterval = null;
          isCheatAlertActive = false;
          stopPoliceSiren();
          dismissCheatAlert();
          showToast('Exam terminated: Warning countdown reached 0.', 'error', 6000);
          doSubmit(true);
        }
      }, 500);
    }

    async function dismissCheatAlert() {
      // Re-verify translator state — do NOT permit dismiss if translation is still actively altering the page!
      const activeTrans = checkTranslationArtifacts();
      if (activeTrans) {
        showToast(`Translation active (${activeTrans})! Please turn off Translate in your browser.`, 'error', 6000);
        const reasonEl = document.getElementById('cheat-reason');
        if (reasonEl) {
          reasonEl.textContent = `CANNOT RESUME: ${activeTrans}! Please disable Translation (select "Show original English") to continue your exam.`;
        }
        return false;
      }

      setTimeout(initScreenSizeBaseline, 500);

      // Restore question readability
      const main = document.getElementById('test-main');
      if (main) {
        main.style.filter = '';
        main.style.pointerEvents = '';
      }

      if (cheatInterval) { clearInterval(cheatInterval); cheatInterval = null; }
      stopPoliceSiren();
      isCheatAlertActive = false;
      cheatDeadline = 0;
      const overlay = document.getElementById('cheat-overlay');
      if (overlay) overlay.style.display = 'none';
      const dismissBtn = document.getElementById('dismiss-cheat-btn');
      if (dismissBtn) dismissBtn.style.display = 'flex';
      if (window.activeKeyboardInput) {
        try { window.activeKeyboardInput.focus(); } catch (_) {}
      }
      return true;
    }

    document.getElementById('dismiss-cheat-btn')?.addEventListener('click', async (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      await dismissCheatAlert();
    });

    // Global Anti-Cheat Clipboard & Context Interception
    document.addEventListener('copy', (e) => {
      if (isTestActive) {
        e.preventDefault();
        triggerCheatAlert('Clipboard Copy Attempt');
      }
    });

    document.addEventListener('cut', (e) => {
      if (isTestActive) {
        e.preventDefault();
        triggerCheatAlert('Clipboard Cut Attempt');
      }
    });

    document.addEventListener('paste', (e) => {
      if (isTestActive) {
        e.preventDefault();
        triggerCheatAlert('Clipboard Paste Attempt');
      }
    });

    document.addEventListener('selectstart', (e) => {
      if (isTestActive && !e.target.matches('input, textarea')) {
        e.preventDefault();
      }
    });

    document.addEventListener('dragstart', (e) => {
      if (isTestActive) e.preventDefault();
    });

    // Context Menu Interception (Touch-Guard: Suppress menu without false alarm strikes on mobile long-press)
    document.addEventListener('contextmenu', (e) => {
      if (isTestActive) {
        e.preventDefault();
      }
    });

    // DevTools & Print/Save Keyboard Interception
    window.addEventListener('keydown', (e) => {
      if (!isTestActive) return;

      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      const isShift = e.shiftKey;
      const key = (e.key || '').toUpperCase();

      // F12 Developer Tools
      if (e.key === 'F12') {
        e.preventDefault();
        e.stopPropagation();
        triggerCheatAlert('DevTools Key (F12)');
        return;
      }

      // Ctrl+Shift+I / Ctrl+Shift+J / Ctrl+Shift+C (Inspect Element, Console)
      if (isCtrlOrMeta && isShift && (key === 'I' || key === 'J' || key === 'C')) {
        e.preventDefault();
        e.stopPropagation();
        triggerCheatAlert('DevTools Shortcut');
        return;
      }

      // Ctrl+U (View Source), Ctrl+S (Save Page), Ctrl+P (Print Page)
      if (isCtrlOrMeta && (key === 'U' || key === 'S' || key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        triggerCheatAlert(`Shortcut Intercepted (${key})`);
        return;
      }
    }, true);

    // Screen Capture & Media Sharing Interception (Anti-Discord / Anti-ScreenShare)
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
        const origGetDisplayMedia = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getDisplayMedia = async function(...args) {
          if (isTestActive) {
            triggerCheatAlert('Screen Recording or Screen Share Detected');
            throw new Error('Screen capture is prohibited during examinations.');
          }
          return origGetDisplayMedia(...args);
        };
      }
    } catch (_) {}

    // Screen Wake Lock & Keep-Awake Engine is managed via ./js/wake-lock.js

    // ─── Dual-Defense Anti-Cheat Focus & Screen Coverage Engine ─────────────
    let _blurGraceTimer = null;
    let _focusLostTimestamp = null;
    let _tabSwitchCount = 0; // Tab-switch / focus-loss counter per attempt

    // Screen Area Covered / Split-Screen Detection (25%–100% reduction)
    let baselineViewportHeight = 0;
    let baselineViewportWidth = 0;

    function initScreenSizeBaseline() {
      const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const w = window.visualViewport ? window.visualViewport.width : window.innerWidth;
      if (h > 50 && w > 50) {
        baselineViewportHeight = h;
        baselineViewportWidth = w;
      }
    }

    function checkScreenSizeCovered() {
      if (!isTestActive || !securityConfig.enabled || isCheatAlertActive) return;
      const curH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const curW = window.visualViewport ? window.visualViewport.width : window.innerWidth;

      if (baselineViewportHeight > 50 && baselineViewportWidth > 50 && curH > 0 && curW > 0) {
        const baselineArea = baselineViewportHeight * baselineViewportWidth;
        const curArea = curH * curW;
        const areaReduction = (baselineArea - curArea) / baselineArea;

        const sameOrientation = (baselineViewportHeight >= baselineViewportWidth) === (curH >= curW);
        const hReduction = (baselineViewportHeight - curH) / baselineViewportHeight;
        const wReduction = (baselineViewportWidth - curW) / baselineViewportWidth;

        // Triggers if display area is reduced by >= 25% (Split Screen, floating app, multi-window)
        const isCovered = (sameOrientation && (hReduction >= 0.25 || wReduction >= 0.25)) || (areaReduction >= 0.25);

        if (isCovered) {
          const percent = Math.round(Math.max(areaReduction, sameOrientation ? Math.max(hReduction, wReduction) : 0) * 100);
          triggerCheatAlert(`Screen Area Covered / Split-Screen Detected (${percent}% reduction)`);
        }
      }
    }

    window.addEventListener('resize', checkScreenSizeCovered);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', checkScreenSizeCovered);
    }

    function incrementTabSwitchCount(reason) {
      _tabSwitchCount++;
      try {
        const attId = attemptData?.id || sessionStorage.getItem('topscore_attempt_id');
        if (attId) sessionStorage.setItem(`topscore_tab_switches_${attId}`, String(_tabSwitchCount));
      } catch (_) {}
      // Local tab switch counter in browser (Zero Supabase audit log spam per user directive)
    }

    function handleFocusLost(reason) {
      if (!isTestActive || !securityConfig.enabled) return;
      if (isCheatAlertActive) return;

      saveCurrentAnswer();
      incrementTabSwitchCount(reason);

      const activeTabLimit = isStrictRemedialMode()
        ? (testData?.remedial_config?.remedialTabSwitchLimit != null ? Number(testData.remedial_config.remedialTabSwitchLimit) : 3)
        : Number(testData?.tab_switch_limit || 0);
      if (activeTabLimit > 0 && _tabSwitchCount >= activeTabLimit) {
        window._strictRemedialForceFailZero = true;
        isTestActive = false;
        clearPerQuestionTimer();
        if (window._strictRemedialIdleArmTimer) {
          clearTimeout(window._strictRemedialIdleArmTimer);
          window._strictRemedialIdleArmTimer = null;
        }
        abortActiveSpeechSession();
        showToast(`${activeTabLimit} tab-switch violations detected. Auto-submitting with Score 0.`, 'error', 4000);
        handleTimeUp(false);
        return;
      }

      if (!_focusLostTimestamp) {
        _focusLostTimestamp = Date.now();
      }

      if (_blurGraceTimer) {
        clearTimeout(_blurGraceTimer);
        _blurGraceTimer = null;
      }

      // Zero-Tolerance (Direct Enforcement): Immediately sound alarm and trigger 10s countdown without delay
      triggerCheatAlert(reason);
    }

    function handleFocusRestored() {
      if (_blurGraceTimer) {
        clearTimeout(_blurGraceTimer);
        _blurGraceTimer = null;
      }
      if (_focusLostTimestamp) {
        const awayDurationMs = Date.now() - _focusLostTimestamp;
        _focusLostTimestamp = null;
        if (!isCheatAlertActive) {
          triggerCheatAlert(`Left exam screen for ${(awayDurationMs / 1000).toFixed(1)}s`);
        }
      }
    }

    // Detect switching tab or minimizing browser
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isTestActive) {
        handleFocusRestored();
        checkScreenSizeCovered();
        requestScreenWakeLock();
        saveCurrentAnswer();

        if (isCheatAlertActive && cheatDeadline > 0) {
          if (Date.now() >= cheatDeadline) {
            stopPoliceSiren();
            dismissCheatAlert();
            showToast('Exam terminated: Warning countdown expired while away.', 'error', 6000);
            doSubmit(true);
            return;
          } else {
            if (audioCtx && audioCtx.state === 'suspended') {
              audioCtx.resume();
            }
            if (!sirenOsc) {
              if (cheatStrikes <= 3) startCalmTone();
              else startPoliceSiren();
            }
            const remaining = Math.max(0, Math.ceil((cheatDeadline - Date.now()) / 1000));
            const countEl = document.getElementById('cheat-timer-count');
            if (countEl) countEl.textContent = remaining;
          }
        }
        resyncExamTimerAfterInterruption();
      }
      if (!securityConfig.enabled) return;
      if (isTestActive && document.hidden) {
        handleFocusLost('Leaving the tab / Minimizing browser');
      }
    });

    window.addEventListener('focus', () => {
      handleFocusRestored();
      if (isTestActive) {
        checkScreenSizeCovered();
        saveCurrentAnswer();
        if (isCheatAlertActive && cheatDeadline > 0) {
          if (Date.now() >= cheatDeadline) {
            stopPoliceSiren();
            dismissCheatAlert();
            showToast('Exam terminated: Warning countdown expired while away.', 'error', 6000);
            doSubmit(true);
            return;
          } else {
            if (audioCtx && audioCtx.state === 'suspended') {
              audioCtx.resume();
            }
            if (!sirenOsc) {
              if (cheatStrikes <= 3) startCalmTone();
              else startPoliceSiren();
            }
          }
        }
      }
    });

    // Detect opening another app, side panel, or losing window focus
    window.addEventListener('blur', () => {
      if (!securityConfig.enabled) return;
      if (!isTestActive) return;

      // Always safe to skip if speech mic is active (mic permission dialog or recognition intent fires blur on Android/ChromeOS)
      if (window._isSpeechRecognitionEngaged) return;

      handleFocusLost('Screen lost focus / External app or dialog opened');
    });

    // On pagehide / minimize: safely buffer current answers to storage only.
    // Do NOT prematurely force-submit here because mobile browsers fire pagehide on normal Home press.
    window.addEventListener('pagehide', () => {
      if (isTestActive && attemptData?.id) {
        saveCurrentAnswer();
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (isTestActive && !window.__isIntentionalPwaRefresh) {
        // BUG FIX: Do NOT call submitOnPageExit() here!
        // If the user clicks 'Cancel' on the browser's reload warning, they should be able to continue.
        // Actual forceful submission is handled reliably by the 'pagehide' event if they do leave.
        e.preventDefault();
        e.returnValue = 'TEST is in progress! Closing or reloading this page will automatically submit the TEST.';
        return e.returnValue;
      }
    });

    // Block context menu on questions to prevent translation menu
    document.addEventListener('contextmenu', (e) => {
      if (!['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault();
        return false;
      }
    });

    // ─── Authoritative Multi-Engine Translation Lockdown ─────────────
    function checkTranslationArtifacts() {
      const html = document.documentElement;
      const body = document.body;
      if (!html || !body) return null;

      // 1. Google Chrome & Chromium translation state (classes on html/body)
      if (
        html.classList.contains('translated-ltr') ||
        html.classList.contains('translated-rtl') ||
        body.classList.contains('translated-ltr') ||
        body.classList.contains('translated-rtl')
      ) {
        return 'Google Chrome page translation active';
      }

      // 2. Language attribute manipulation (TopsCore is strictly English: en)
      const currentLang = (html.getAttribute('lang') || '').toLowerCase();
      if (currentLang && !currentLang.startsWith('en')) {
        return `Language tag altered to "${currentLang}"`;
      }

      // 3. Google Translate DOM wrappers (<font> elements, banners, frames)
      // TopsCore never emits legacy <font> tags; any <font> in DOM is an automated translation wrapper
      if (document.querySelector('font, .goog-te-banner-frame, #goog-gt-, .goog-te-combo, .skiptranslate, [class*="goog-te"], .VIpgJd-yAWneB-L7tpub')) {
        return 'Google Translate DOM elements detected';
      }

      // 4. Microsoft Edge Translator attributes
      if (document.querySelector('[_msthash], [_msttexthash], [_mstmutation]')) {
        return 'Microsoft Edge Translator detected';
      }

      // 5. Apple Safari Translate
      if (
        html.classList.contains('apple-webpage-translation-mode-translated') ||
        body.classList.contains('apple-webpage-translation-mode-translated') ||
        document.querySelector('[class*="apple-webpage-translation"]')
      ) {
        return 'Safari Webpage Translation detected';
      }

      // 6. Third-party extensions (DeepL, Immersive Translate, etc.)
      if (document.querySelector('deepl-inline-translate, [class*="deepl-"], [class*="immersive-translate"], [data-immersive-translate]')) {
        return 'Third-party Translator Extension detected';
      }

      return null;
    }

    function handleTranslationDetected(reason) {
      if (!isTestActive || !securityConfig.enabled) return;

      // Blur the question area immediately to prevent reading translated questions
      const main = document.getElementById('test-main');
      if (main) {
        main.style.filter = 'blur(28px)';
        main.style.pointerEvents = 'none';
      }

      triggerCheatAlert(`Browser Translator Detected (${reason})! Please restore original English.`);
    }

    // ─── Universal Netlify Badge & External Floating Injections Purge ───
    function purgeExternalBadges() {
      try {
        const netlifyEls = document.querySelectorAll('a[href*="netlify.com"], netlify-drawer, [data-netlify-badge], .netlify-badge, #netlify-badge');
        netlifyEls.forEach(el => {
          const container = el.closest('div') || el;
          container.remove();
        });
      } catch (_) {}
    }
    purgeExternalBadges();
    setTimeout(purgeExternalBadges, 2000);

    // Seeded shuffle for question_order = 'random'
    function shuffleWithSeed(array, seedStr) {
      if (!Array.isArray(array) || array.length <= 1) return array || [];
      const s = String(seedStr || 'default_seed');
      let seed = 0;
      for (let i = 0; i < s.length; i++) {
        seed = (seed << 5) - seed + s.charCodeAt(i);
        seed |= 0;
      }
      const random = () => {
        const x = Math.sin(seed++) * 10000;
        return x - Math.floor(x);
      };
      const result = [...array];
      for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    }

    // —— Boot ——
    async function bootTest() {
      window.bootTest = bootTest;
      window.doSubmit = doSubmit;
      if (window.__isTestHarnessMode) return;
      showLoading('Starting TEST…');
      try {
        const [fetchedConfig, result] = await Promise.all([
          getSecuritySettings().catch(() => null),
          startTest(session.student_id, testId, requestedSection)
        ]);
        if (fetchedConfig) securityConfig = fetchedConfig;
        attemptData = result.attempt;
        // Restore tab-switch counter from previous session (attempt resume)
        try {
          const attId = attemptData?.id;
          if (attId) {
            const saved = parseInt(sessionStorage.getItem(`topscore_tab_switches_${attId}`), 10);
            if (!isNaN(saved) && saved > 0) _tabSwitchCount = saved;
          }
        } catch (_) {}
        testData = result.test || result.TEST || {};
        testsections = result.sections || [];
        allAnswerRows = result.answers || [];
        window.attemptData = attemptData;
        window.allAnswerRows = allAnswerRows;

        // Module Mode Check: If this is a Dialogue test, host Dialogue directly inside test.html
        // unless active test_session or URL (?monologue=1) explicitly selects MONOLOGUE mode
        const activeAnsMode = String(
          testData?.payload?.test_session?.answering_mode ||
          (new URLSearchParams(window.location.search).get('monologue') === '1' ? 'monologue' : '') ||
          (new URLSearchParams(window.location.search).get('dialogue') === '1' ? 'dialogue' : '')
        ).toLowerCase();
        const isMonologueOverride = activeAnsMode === 'monologue';
        const isDialogueTestType = !isMonologueOverride && (
          activeAnsMode === 'dialogue' ||
          testData?.answer_type === 'dialogue' ||
          testData?.module === 'dialogue' ||
          testData?.module_type === 'CONVERSATIONAL' ||
          testData?.test_type === 'conversation' ||
          testData?.payload?.is_conversation
        );

        // Status check: do not start if test has been soft-deleted or unpublished/drafted
        const asmStatus = String(testData?.status || 'PUBLISHED').toUpperCase();
        if (testData?.deleted_at || (asmStatus !== 'PUBLISHED' && asmStatus !== 'ACTIVE')) {
          const main = document.getElementById('test-main');
          if (main) {
            main.innerHTML = `
              <div class="glass-panel text-center p-5 mx-auto" style="max-width:500px;margin-top:10vh;">
                <h2 class="fw-800 text-xl mb-3" style="color:var(--grade-e);">${getSvgIcon('lock', 20)} Test Unavailable</h2>
                <p class="text-sm" style="color:var(--clr-text-2);">This test is unavailable or is in draft mode. Retakes are not available.</p>
                <button class="btn btn-primary mt-4" onclick="window.location.href=window._scopedLobbyUrl||'lobby.html'">Return to Dashboard</button>
              </div>
            `;
          }
          hideLoading();
          return;
        }

        // Server time gate: Enforce WITA window check for schedule_mode === 'fixed'
        const isAlumni = session.level_number === 99 || (session.program_status || '').toUpperCase() === 'ALUMNI';

        // Session Lock Gate: Enforce closed session lock for formal exams
        const isExamSubtype = (testData?.test_subtype || '').toUpperCase().includes('TEST') || (testData?.test_subtype || '').toUpperCase().includes('EXAM');
        const isExamShell = (testData?.shell_code || '').toUpperCase().endsWith('-TEST') || (testData?.shell_code || '').toUpperCase().endsWith('-EXAM');
        const isExamTitle = ((testData?.title || '').toLowerCase().includes('test') || (testData?.title || '').toLowerCase().includes('exam')) && !(testData?.title || '').toLowerCase().includes('task');
        const isFormalExam = ((testData?.test_type || '').toLowerCase() === 'exam' || isExamSubtype || isExamShell || isExamTitle) &&
                             !(testData?.shell_code || '').toUpperCase().includes('-TASK') &&
                             !(testData?.test_subtype || '').toUpperCase().includes('TASK') &&
                             !(testData?.title || '').toLowerCase().includes('task') &&
                             !(testData?.test_type || '').toLowerCase().includes('task') &&
          !(testData?.test_type || '').toLowerCase().includes('quiz');

        const isStandaloneTestExempt = testData?.payload?.is_standalone_tryout === true ||
          (testData?.shell_code || '').toUpperCase().startsWith('PRETEST-') ||
          (testData?.shell_code || '').toUpperCase().startsWith('QUIZ-') ||
          (testData?.test_subtype || '').toUpperCase() === 'VOCAB_PRETEST' ||
          (testData?.test_subtype || '').toUpperCase() === 'VOCAB_QUIZ_TEST';
        const liveSession = resolveActiveTestSession(testData, session?.student_id || session?.id);
        if (isFormalExam && !isStandaloneTestExempt) {
          const isSessOpen = (liveSession?.status === 'UNLOCKED' || liveSession?.status === 'REMEDIAL') && (!liveSession.auto_close_at || new Date(liveSession.auto_close_at) > new Date());
          const allowedIds = Array.isArray(liveSession?.allowed_student_ids) ? liveSession.allowed_student_ids : [];
          const remIds = liveSession?.status === 'REMEDIAL' && Array.isArray(liveSession?.remedial_student_ids) ? liveSession.remedial_student_ids : [];
          const combinedAllowed = [...new Set([...allowedIds, ...remIds])];
          const curStudId = session?.student_id || session?.id;
          const isStudentAllowed = isSessOpen && (combinedAllowed.length === 0 || combinedAllowed.includes(curStudId));
          if (!isStudentAllowed) {
            const main = document.getElementById('test-main');
            if (main) {
              main.innerHTML = `
                <div class="glass-panel text-center p-5 mx-auto" style="max-width:500px;margin-top:10vh;">
                  <h2 class="fw-800 text-xl mb-3" style="color:var(--grade-e);">${getSvgIcon('lock', 20)} Session Locked</h2>
                  <p class="text-sm" style="color:var(--clr-text-2);">This exam session has not been opened by the Tutor or has already closed. Access is locked.</p>
                  <button class="btn btn-primary mt-4" onclick="window.location.href=window._scopedLobbyUrl||'lobby.html'">Return to Dashboard</button>
                </div>
              `;
            }
            hideLoading();
            return;
          }
        }
        if (!isAlumni && testData?.schedule_mode === 'manual' && testData?.is_unlocked === false) {
          const main = document.getElementById('test-main');
          if (main) {
            main.innerHTML = `
              <div class="glass-panel text-center p-5 mx-auto" style="max-width:500px;margin-top:10vh;">
                <h2 class="fw-800 text-xl mb-3" style="color:var(--clr-text-1);">${getSvgIcon('lock', 20)} Test Locked</h2>
                <p class="text-sm" style="color:var(--clr-text-2);">Waiting for your tutor to unlock this session in class.</p>
                <button class="btn btn-primary mt-4" onclick="window.location.href=window._scopedLobbyUrl||'lobby.html'">Return to Dashboard</button>
              </div>
            `;
          }
          hideLoading();
          return;
        }

        if (isDialogueTestType) {
          await bootDialogueInTestRoom();
          return;
        }

        if (testData?.schedule_mode === 'fixed') {
          const witaNow = await getServerTimeWita();
          const witaStart = testData.window_start ? new Date(testData.window_start) : null;
          const witaEnd = testData.window_end ? new Date(testData.window_end) : null;

          if (witaStart && witaNow < witaStart) {
            hideLoading();
            showToast('This test has not started yet. Please wait until ' + witaStart.toLocaleString(), 'warning');
            window.location.href = withInstQuery('lobby.html');
            return;
          }
          if (witaEnd && witaNow > witaEnd) {
            hideLoading();
            showToast('This test has already expired.', 'warning');
            window.location.href = withInstQuery('lobby.html');
            return;
          }
        }


        // Helper function for robust phrase row detection
        const isPhraseRowUnified = (r) => {
          const snap = (typeof r?.question_snapshot === 'string')
            ? (() => { try { return JSON.parse(r.question_snapshot); } catch(_) { return {}; } })()
            : (r?.question_snapshot || {});
          const cat = (r?.category || snap?.category || '').toLowerCase();
          const sec = (snap?.test_section || snap?.section_id || '').toLowerCase();
          const lbl = (snap?.section_label || '').toLowerCase();
          const top = (snap?.topic || '').toLowerCase();
          const wt = (snap?.word_type || r?.question_type_snapshot || '').toLowerCase();
          return sec === 'phrases' || cat === 'phrases' || lbl.includes('phrase') || top.includes('phrase') || ['expression', 'idiom', 'proverb', 'phrase'].includes(wt);
        };

        // ── Basic English Live Dynamic Questions (Pinned 1–3) & Bonus Round Gating ──
        const getRowSnap = (r) => {
          if (typeof r?.question_snapshot === 'string') {
            try { return JSON.parse(r.question_snapshot); } catch (_) { return {}; }
          }
          return r?.question_snapshot || {};
        };
        const getDynamicType = (r) => String(getRowSnap(r)?.dynamic_type || r?.dynamic_type || '').toLowerCase();

        // Separate Bonus Round rows (held back until all core questions are answered)
        const detectedBonusRows = allAnswerRows.filter(r => {
          const s = getRowSnap(r);
          return Boolean(s?.is_bonus_round || r?.is_bonus_round || getDynamicType(r) === 'bonus_round');
        });
        if (detectedBonusRows.length > 0) {
          window._bonusRoundRows = detectedBonusRows;
          window._bonusRoundUnlocked = false;
          allAnswerRows = allAnswerRows.filter(r => !detectedBonusRows.includes(r));
          window.allAnswerRows = allAnswerRows;
        }

        // Hydrate live_time / live_day / live_date rows using WITA server time & attempt seed
        const liveDynamicRows = allAnswerRows.filter(r => ['live_time', 'live_day', 'live_date'].includes(getDynamicType(r)));
        if (liveDynamicRows.length > 0) {
          const witaBase = await getServerTimeWita().catch(() => new Date());
          const seedBase = String(attemptData?.id || testId || 'live');
          const seededPick = (arr, salt) => {
            const shuffled = shuffleWithSeed(arr, seedBase + '_' + salt);
            return shuffled[0];
          };
          const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          const shortWeekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
          const monthsEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
          const ordinals = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty-first', 'twenty-second', 'twenty-third', 'twenty-fourth', 'twenty-fifth', 'twenty-sixth', 'twenty-seventh', 'twenty-eighth', 'twenty-ninth', 'thirtieth', 'thirty-first'];
          const hourWords = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

          const witaFormatter = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Makassar',
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
          });
          const getWitaParts = (baseDate, dayOffset = 0) => {
            const shifted = new Date(baseDate.getTime() + dayOffset * 86400000);
            const parts = witaFormatter.formatToParts(shifted);
            const map = {};
            parts.forEach(p => { map[p.type] = p.value; });
            return {
              hour: Number(map.hour) % 24,
              minute: Number(map.minute),
              dayOfWeek: Math.max(0, shortWeekdays.indexOf(map.weekday)),
              monthIdx: Math.max(0, Number(map.month) - 1),
              dayNum: Number(map.day)
            };
          };

          const formatTimeExpr = (h24, m) => {
            const h12 = h24 % 12;
            const nextH12 = (h24 + 1) % 12;
            if (m === 0) return `${hourWords[h12 === 0 ? 12 : h12]} o'clock`;
            if (m === 15) return `quarter past ${hourWords[h12 === 0 ? 12 : h12]}`;
            if (m === 30) return `half past ${hourWords[h12 === 0 ? 12 : h12]}`;
            if (m === 45) return `quarter to ${hourWords[nextH12 === 0 ? 12 : nextH12]}`;
            if (m < 30) return `${m} minutes past ${hourWords[h12 === 0 ? 12 : h12]}`;
            return `${60 - m} minutes to ${hourWords[nextH12 === 0 ? 12 : nextH12]}`;
          };

          const witaNowParts = getWitaParts(witaBase, 0);
          const livePersistPromises = [];
          liveDynamicRows.forEach(r => {
            const s = getRowSnap(r);
            const dtype = getDynamicType(r);
            const hasStudentAnswer = Boolean(String(r.student_answer || '').trim());
            const alreadyHydrated = hasStudentAnswer &&
              Array.isArray(s.accepted_answers_snapshot) &&
              s.accepted_answers_snapshot.length > 0 &&
              !String(s.accepted_answers_snapshot[0] || '').includes('Dynamic');
            if (alreadyHydrated) {
              r.question_text_snapshot = s.question_text || r.question_text_snapshot;
              r.options_snapshot = s.options_snapshot || r.options_snapshot;
              r.accepted_answers_snapshot = s.accepted_answers_snapshot;
              return;
            }
            if (dtype === 'live_time') {
              const hh = witaNowParts.hour;
              const mm = witaNowParts.minute;
              const snappedMin = Math.round(mm / 5) * 5;
              const adjHour = snappedMin === 60 ? (hh + 1) % 24 : hh;
              const finalMin = snappedMin === 60 ? 0 : snappedMin;
              const displayClock = `${String(adjHour).padStart(2, '0')}:${String(finalMin).padStart(2, '0')} WITA`;
              const correctExpr = formatTimeExpr(adjHour, finalMin);
              const d1 = formatTimeExpr((adjHour + 1) % 24, finalMin);
              const d2 = formatTimeExpr(adjHour, (finalMin + 15) % 60);
              const d3 = formatTimeExpr((adjHour + 23) % 24, (finalMin + 30) % 60);
              const opts = [...new Set([correctExpr, d1, d2, d3])].slice(0, 4);
              s.question_text = `Look at the current time (${displayClock}). How do you express this time in English?`;
              s.options_snapshot = opts;
              s.correct_answer = correctExpr;
              s.accepted_answers_snapshot = [correctExpr];
            } else if (dtype === 'live_day') {
              const targets = [
                { prompt: 'What day is today?', offset: 0 },
                { prompt: 'What day was yesterday?', offset: -1 },
                { prompt: 'What day is tomorrow?', offset: 1 },
                { prompt: 'What day was the day before yesterday?', offset: -2 },
                { prompt: 'What day is the day after tomorrow?', offset: 2 }
              ];
              const chosen = seededPick(targets, 'live_day');
              const targetIdx = (witaNowParts.dayOfWeek + chosen.offset + 7) % 7;
              const correctDay = daysEn[targetIdx];
              const opts = [
                correctDay,
                daysEn[(targetIdx + 1) % 7],
                daysEn[(targetIdx + 6) % 7],
                daysEn[(targetIdx + 2) % 7]
              ];
              s.question_text = chosen.prompt;
              s.options_snapshot = opts;
              s.correct_answer = correctDay;
              s.accepted_answers_snapshot = [correctDay];
            } else if (dtype === 'live_date') {
              const targets = [
                { prompt: "How do you read today's date in English?", offset: 0 },
                { prompt: "How do you read yesterday's date in English?", offset: -1 },
                { prompt: "How do you read tomorrow's date in English?", offset: 1 }
              ];
              const chosen = seededPick(targets, 'live_date');
              const dtParts = getWitaParts(witaBase, chosen.offset);
              const mName = monthsEn[dtParts.monthIdx];
              const dNum = dtParts.dayNum;
              const ordWord = ordinals[dNum] || `${dNum}th`;
              const correctDate = `${mName} the ${ordWord}`;
              const nextParts = getWitaParts(witaBase, chosen.offset + 1);
              const prevParts = getWitaParts(witaBase, chosen.offset - 1);
              const opts = [
                correctDate,
                `${mName} ${dNum}`,
                `${monthsEn[nextParts.monthIdx]} the ${ordinals[nextParts.dayNum] || nextParts.dayNum}`,
                `${monthsEn[prevParts.monthIdx]} the ${ordinals[prevParts.dayNum] || prevParts.dayNum}`
              ];
              s.question_text = chosen.prompt;
              s.options_snapshot = opts;
              s.correct_answer = correctDate;
              s.accepted_answers_snapshot = [correctDate];
            }
            r.question_snapshot = s;
            r.question_text_snapshot = s.question_text;
            r.options_snapshot = s.options_snapshot;
            r.accepted_answers_snapshot = s.accepted_answers_snapshot;
            if (r.id) {
              livePersistPromises.push(
                getSupabase().then(sb => sb.from('attempt_answers').update({
                  question_snapshot: s,
                  accepted_answers_snapshot: s.accepted_answers_snapshot,
                  correct_answer_snapshot: s.correct_answer || (s.accepted_answers_snapshot?.[0] || '')
                }).eq('id', r.id)).catch(() => {})
              );
            }
          });
          if (livePersistPromises.length > 0) {
            Promise.all(livePersistPromises).catch(() => {});
          }
        }

        // Question order shuffle (if random, default in TopsCore) — keep live_time/live_day/live_date pinned at 1–3
        const orderSetting = String(testData?.question_order || testData?.payload?.question_order || 'random').toLowerCase();
        if (orderSetting === 'random' && allAnswerRows.length > 1) {
          const pinnedLive = allAnswerRows.filter(r => ['live_time', 'live_day', 'live_date'].includes(getDynamicType(r)));
          const regularRows = allAnswerRows.filter(r => !['live_time', 'live_day', 'live_date'].includes(getDynamicType(r)));
          const hasTwoSections = regularRows.some(r => !isPhraseRowUnified(r)) &&
                                regularRows.some(r => isPhraseRowUnified(r));
          if (hasTwoSections) {
            const wordRows = regularRows.filter(r => !isPhraseRowUnified(r));
            const phraseRows = regularRows.filter(r => isPhraseRowUnified(r));
            const shuffledWords = shuffleWithSeed(wordRows, (attemptData?.id || testId) + '_words');
            const shuffledPhrases = shuffleWithSeed(phraseRows, (attemptData?.id || testId) + '_phrases');
            allAnswerRows = [...pinnedLive, ...shuffledWords, ...shuffledPhrases];
          } else {
            allAnswerRows = [...pinnedLive, ...shuffleWithSeed(regularRows, attemptData?.id || testId)];
          }
          window.allAnswerRows = allAnswerRows;
        } else if (orderSetting === 'sequential' && isVocabularyTest(testData) && allAnswerRows.length > 1 && allAnswerRows.every(r => !hasAnswer(answeredMap[r.id]))) {
          const pinnedLive = allAnswerRows.filter(r => ['live_time', 'live_day', 'live_date'].includes(getDynamicType(r)));
          const regularRows = allAnswerRows.filter(r => !['live_time', 'live_day', 'live_date'].includes(getDynamicType(r)));
          const getSeqEng = (r) => {
            const acc = r.accepted_answers_snapshot || r.question_snapshot?.accepted_answers;
            const raw = Array.isArray(acc) ? acc[0] : (r.correct_answer_snapshot || r.question_snapshot?.correct_answer || r.question_snapshot?.question_text || '');
            return String(raw).trim();
          };
          const sortSeq = (arr) => [...arr].sort((a, b) => getSeqEng(a).localeCompare(getSeqEng(b)));
          const hasTwoSections = regularRows.some(r => !isPhraseRowUnified(r)) &&
                                regularRows.some(r => isPhraseRowUnified(r));
          if (hasTwoSections) {
            const wordRows = sortSeq(regularRows.filter(r => !isPhraseRowUnified(r)));
            const phraseRows = sortSeq(regularRows.filter(r => isPhraseRowUnified(r)));
            allAnswerRows = [...pinnedLive, ...wordRows, ...phraseRows];
          } else {
            allAnswerRows = [...pinnedLive, ...sortSeq(regularRows)];
          }
          window.allAnswerRows = allAnswerRows;
        }

        // Section / Component Filter for Unified Tests (Option B: Words or Phrases selection)
        requestedSection = (urlParams.get('section') || urlParams.get('part') || requestedSection || '').toLowerCase();
        const hasTwoSections = allAnswerRows.some(r => !isPhraseRowUnified(r)) &&
                              allAnswerRows.some(r => isPhraseRowUnified(r));

        const applySectionFilter = async (sectionKey) => {
          if (sectionKey === 'words') {
            allAnswerRows = allAnswerRows.filter(r => !isPhraseRowUnified(r));
          } else if (sectionKey === 'phrases') {
            allAnswerRows = allAnswerRows.filter(r => isPhraseRowUnified(r));
          }
          window.allAnswerRows = allAnswerRows;
          answerRows = allAnswerRows;

          if (attemptData) {
            const isExamMode = String(testData?.category || testData?.test_type || '').toUpperCase() === 'EXAM'
              || /EXAM/i.test(testData?.shell_code || '');
            const manualDur = Number(testData?.working_duration_minutes || testData?.payload?.working_duration_minutes || 0);

            if (isExamMode) {
              // Exam Mode (Unified Words + Phrases): students share one unified exam window/duration
              const activeSess1269 = resolveActiveTestSession(testData, session?.student_id || session?.id);
              const sessionEndIso = activeSess1269?.auto_close_at || testData?.availability_end;
              if (sessionEndIso && !isNaN(new Date(sessionEndIso).getTime())) {
                attemptData.expires_at = new Date(sessionEndIso).toISOString();
              } else if (manualDur > 0) {
                const startedAt = attemptData?.started_at ? new Date(attemptData.started_at) : new Date();
                attemptData.expires_at = new Date(startedAt.getTime() + manualDur * 60000).toISOString();
              }
            } else {
              // Task Mode: use unified duration for both Words and Phrases
              const activeSess1278 = resolveActiveTestSession(testData, session?.student_id || session?.id);
              const sessModes = activeSess1278?.answering_modes;
              const sessMode = activeSess1278?.answering_mode;
              const curMode = (sectionKey === 'phrases' ? sessModes?.phrases : sessModes?.words) || sessMode || testData?.answer_type || 'spoken';
              const pace = (curMode === 'written') ? 15 : 10;
              const autoCalcDur = Math.max(1, Math.ceil((allAnswerRows.length * pace) / 60));
              const unifiedDur = manualDur > 0 ? manualDur : autoCalcDur;
              const startedAt = attemptData?.started_at ? new Date(attemptData.started_at) : new Date();
              attemptData.expires_at = new Date(startedAt.getTime() + unifiedDur * 60000).toISOString();
            }

            // Sync authoritative expiration and count to database attempt record
            if (attemptData.id) {
              try {
                const sb = await getSupabase();
                const secTag = sectionKey === 'phrases' ? '[SECTION: PHRASES]' : '[SECTION: WORDS]';
                const curFr = String(attemptData.forgiven_reason || '');
                const updatedFr = curFr.includes('[SECTION:')
                  ? curFr.replace(/\[SECTION:\s*[A-Z]+\]/gi, secTag)
                  : (curFr ? `${curFr} ${secTag}` : secTag);
                attemptData.forgiven_reason = updatedFr;
                const attUpd = {
                  total_questions: allAnswerRows.length,
                  forgiven_reason: updatedFr
                };
                if (attemptData.expires_at) attUpd.expires_at = attemptData.expires_at;
                await sb.from('attempts').update(attUpd).eq('id', attemptData.id);
              } catch (_) {}
            }
          }

          const formatted = formatTestDisplay(testData);
          const l1 = formatted.line1 || 'Test';
          testDisplayName = l1;
          // Authoritative synchronization: lock testsections to single unified section to prevent ghost empty sections in matrix modal
          testsections = [{ id: 'default', title: testDisplayName, section_order: 1 }];
          allAnswerRows.forEach(row => {
            let snap = row.question_snapshot;
            if (typeof snap === 'string') {
              try { snap = JSON.parse(snap); } catch(_) { snap = {}; }
            }
            if (snap && typeof snap === 'object') {
              snap.section_id = 'default';
              row.question_snapshot = snap;
            }
          });
          const mainTitleEl = document.getElementById('test-main-title');
          if (mainTitleEl) {
            mainTitleEl.textContent = l1;
            mainTitleEl.setAttribute('title', formatted.fullTitle || l1);
          }
        };

        const hasPhraseRows = allAnswerRows.some(r => isPhraseRowUnified(r));
        if (requestedSection === 'words' || (requestedSection === 'phrases' && hasPhraseRows)) {
          await applySectionFilter(requestedSection);
        } else if (attemptData) {
          const isExamModeRoot = String(testData?.category || testData?.test_type || '').toUpperCase() === 'EXAM'
            || /EXAM/i.test(testData?.shell_code || '');
          const activeSess1337 = resolveActiveTestSession(testData, session?.student_id || session?.id);
          const rootSessionEndIso = activeSess1337?.auto_close_at || testData?.availability_end;
          if (isExamModeRoot && rootSessionEndIso && !isNaN(new Date(rootSessionEndIso).getTime())) {
            attemptData.expires_at = new Date(rootSessionEndIso).toISOString();
          }
        }

        // Prefill any existing answers (resume from server)
        if (result.resumed) {
          allAnswerRows.forEach(row => {
            if (row.student_answer) answeredMap[row.id] = row.student_answer;
          });
          showToast('Resuming your previous attempt.', 'info');
        }

        // Reconcile with client Write-Ahead Buffer (prevents data loss across reloads/disconnects)
        try {
          const localBufferRaw = localStorage.getItem(`topscore_local_answers_${attemptData.id}`);
          if (localBufferRaw) {
            const localBuffer = JSON.parse(localBufferRaw);
            let restoredCount = 0;
            for (const [ansId, ansVal] of Object.entries(localBuffer)) {
              if (ansVal) {
                const cleanAns = typeof ansVal === 'string'
                  ? ansVal
                  : (ansVal?.text || ansVal?.student_answer || ansVal?.answer || (typeof ansVal === 'object' ? JSON.stringify(ansVal) : String(ansVal)));
                if (cleanAns && (!answeredMap[ansId] || answeredMap[ansId] !== cleanAns)) {
                  answeredMap[ansId] = cleanAns;
                  restoredCount++;
                }
              }
            }
            if (restoredCount > 0) {
              showToast(`Restored ${restoredCount} unsaved answer(s) from safety buffer.`, 'info');
            }
          }
        } catch (_) {}

        // Populate TEST display name via authoritative formatTestDisplay (SSOT AGENTS.md § 2.6.2 / ui-invariants.md § 5.4)
        const formattedTest = formatTestDisplay(testData);
        const line1Title = formattedTest.line1 || 'Test';
        testDisplayName = line1Title;

        try {
          const classEl = document.getElementById('test-class-name');
          if (classEl && testData?.classes?.name) classEl.textContent = testData.classes.name;
          const titleEl = document.getElementById('test-main-title');
          if (titleEl) {
            titleEl.textContent = line1Title;
            titleEl.setAttribute('title', formattedTest.fullTitle || line1Title);
          }
          // Populate 2nd-line subtitle: Theme and/or Topic (SSOT AGENTS.md § 2.6.2)
          const subEl = document.getElementById('test-title-sub');
          if (subEl) {
            if (formattedTest.line2) {
              subEl.textContent = formattedTest.line2;
              subEl.setAttribute('title', formattedTest.line2);
              subEl.style.display = 'block';
            } else {
              subEl.style.display = 'none';
            }
          }
        } catch(e) {}

        // Fetch student info for header
        try {
          const nameEl = document.getElementById('test-student-name');
          const avatarEl = document.getElementById('test-student-avatar');
          const detailsEl = document.getElementById('test-student-details');

          if (nameEl) nameEl.innerHTML = renderSmartStudentName(session.student_name || 'Student', { nickname: session.nickname || '' });
          if (detailsEl) {
            const fallbackParts = [session.batch_name ? `Batch ${session.batch_name}` : '', session.program_name].filter(Boolean);
            detailsEl.textContent = fallbackParts.length ? fallbackParts.join(' • ') : (session.institution_code === 'TOP' ? 'Top English Class' : 'Cake English Course');
          }

          fetch(`${SUPABASE_URL}/rest/v1/students?id=eq.${session.student_id}&select=*,institutions(name),programs(name),batches!batch_id(name),levels(name)`, {
            headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` }
          }).then(r => r.json()).then(stuRes => {
            if (stuRes && stuRes[0]) {
              const s = stuRes[0];
              if (nameEl) nameEl.innerHTML = renderSmartStudentName(s.name || session.student_name || 'Student', { nickname: s.nickname || session.nickname || '' });
              if (s.photo_url && avatarEl) {
                avatarEl.src = s.photo_url;
                avatarEl.onerror = () => {
                  avatarEl.src = generateAvatarDataUri(session.student_name || 'S', s.gender);
                };
              } else if (avatarEl) {
                avatarEl.src = generateAvatarDataUri(session.student_name || 'S', s.gender);
              }

              let age = '';
              if (s.date_of_birth) {
                const ageNum = Math.floor((new Date() - new Date(s.date_of_birth)) / 31557600000);
                if (ageNum > 0) age = ageNum + 'thn';
              }

              const inst = s.institutions?.name || '';
              const prog = s.programs?.name || '';
              const batch = s.batches?.name || '';
              const lvl = s.levels?.name ? 'Lvl ' + s.levels.name : '';

              const details = [age, inst, prog, batch, lvl].filter(Boolean).join(' • ');
              if (detailsEl) detailsEl.textContent = details;
            } else if (avatarEl) {
              avatarEl.src = generateAvatarDataUri(session.student_name || 'S');
            }
          }).catch(e => {
            console.warn("Failed to fetch student details", e);
            if (avatarEl) avatarEl.src = generateAvatarDataUri(session.student_name || 'S');
          });

        } catch (e) {
          console.warn("Failed to load student profile:", e);
        }

        // V1: If no answer rows at all, show recovery state
        if (!allAnswerRows || allAnswerRows.length === 0) {
          hideLoading();
          sessionStorage.removeItem('topscore_attempt_id');
          if (attemptData?.id) {
            sessionStorage.removeItem(`topscore_sec_${attemptData.id}`);
            sessionStorage.removeItem(`topscore_qidx_${attemptData.id}`);
          }
          const mainEl = document.getElementById('test-main');
          if (mainEl) {
            mainEl.style.justifyContent = 'center';
            mainEl.style.minHeight = '100%';
            mainEl.innerHTML = `
              <div class="question-card text-center" style="padding:2.5rem 1.5rem;text-align:center;width:100%;max-width:380px;margin:auto;">
                <div style="margin-bottom:1rem; color:var(--grade-c);">${getSvgIcon('alert-triangle', 40)}</div>
                <h3 style="font-size:20px;font-weight:var(--fw-strong);margin-bottom:0.75rem;">No Questions Found</h3>
                <p class="text-muted" style="max-width:440px;margin:0 auto 1.5rem;line-height:1.6;">
                  This test does not have any questions yet or the session needs to be refreshed.
                </p>
                <div style="display:flex;gap:10px;justify-content:center;">
                  <button class="btn btn-secondary" onclick="window.location.reload()">Retry Loading</button>
                  <button class="btn btn-primary" onclick="window.location.href=window._scopedLobbyUrl||'lobby.html'">Return to Dashboard</button>
                </div>
              </div>
            `;
          }
          return;
        }

        // Auto-chunk multi-theme exams (e.g. Theme D cumulative 640 questions) into manageable milestone sections
        if (!testsections || testsections.length === 0) {
          const themesMap = new Map();
          allAnswerRows.forEach(row => {
            let snap = row.question_snapshot;
            if (typeof snap === 'string') {
              try { snap = JSON.parse(snap); } catch { snap = {}; }
            }
            const tc = (snap?.theme_code || snap?.theme || '').toUpperCase();
            if (tc) {
              if (!themesMap.has(tc)) themesMap.set(tc, 0);
              themesMap.set(tc, themesMap.get(tc) + 1);
            }
          });

          const uniqueThemes = Array.from(themesMap.keys()).sort();
          if (uniqueThemes.length > 1 && allAnswerRows.length >= 80) {
            const themeLabels = {
              'A': 'Milestone 1 — Theme A (Workplace)',
              'B': 'Milestone 2 — Theme B (Tourism)',
              'C': 'Milestone 3 — Theme C (CCU & Culture)',
              'D': 'Milestone 4 — Theme D (High-Frequency)',
              'E': 'Milestone 5 — Theme E (General)',
              'F': 'Milestone 6 — Theme F (Idioms & Advanced)'
            };
            testsections = uniqueThemes.map((tc, idx) => ({
              id: `theme_${tc}`,
              theme_code: tc,
              title: themeLabels[tc] || `Theme ${tc}`,
              section_order: idx + 1
            }));

            // Assign matching section_id to row snapshots
            allAnswerRows.forEach(row => {
              let snap = row.question_snapshot;
              if (typeof snap === 'string') {
                try { snap = JSON.parse(snap); } catch { snap = {}; }
              } else if (!snap || typeof snap !== 'object') {
                snap = {};
              }
              const tc = (snap.theme_code || snap.theme || '').toUpperCase();
              snap.section_id = tc ? `theme_${tc}` : (testsections[0]?.id || 'default');
              row.question_snapshot = snap;
            });
          } else {
            testsections = [{ id: 'default', title: testData?.title || testData?.test_title || 'Test', section_order: 1 }];
          }
        }
        allAnswerRows.forEach(row => {
          if (row.question_snapshot) {
            if (typeof row.question_snapshot === 'string') {
              try {
                const parsed = JSON.parse(row.question_snapshot);
                if (!parsed.section_id) parsed.section_id = 'default';
                row.question_snapshot = parsed;
              } catch (e) {
                row.question_snapshot = { section_id: 'default' };
              }
            } else if (typeof row.question_snapshot === 'object') {
              if (!row.question_snapshot.section_id) row.question_snapshot.section_id = 'default';
            }
          } else {
            row.question_snapshot = { section_id: 'default' };
          }
        });

        // Figure out current section
        const savedSecIndex = parseInt(sessionStorage.getItem(`topscore_sec_${attemptData.id}`), 10);
        if (!isNaN(savedSecIndex) && savedSecIndex >= 0 && savedSecIndex < testsections.length) {
          currentSectionIndex = savedSecIndex;
        } else {
          currentSectionIndex = 0;
        }

        hideLoading();

        const proceedStartExam = async () => {
          isTestActive = true;
          const savedQIdx = parseInt(sessionStorage.getItem(`topscore_qidx_${attemptData.id}`), 10);
          const initialQIdx = (!isNaN(savedQIdx) && savedQIdx >= 0) ? savedQIdx : 0;
          startSection(currentSectionIndex, initialQIdx);
          requestScreenWakeLock();
          lockHistory();
          setTimeout(initScreenSizeBaseline, 500);
          // Immediate translation check on exam start
          const initialTrans = checkTranslationArtifacts();
          if (initialTrans) {
            handleTranslationDetected(initialTrans);
          }
        };

        // Option B: Words vs Phrases Selection for Unified Tests
        if (hasTwoSections && !requestedSection) {
          const compModal = document.getElementById('component-selector-modal');
          if (compModal) {
            let chosenPart = 'words';
            const modalTitleEl = document.getElementById('component-modal-title');
            const wordsCard = document.getElementById('component-opt-words');
            const phrasesCard = document.getElementById('component-opt-phrases');
            const confirmBtn = document.getElementById('btn-confirm-component-selection');
            const closeBtn = document.getElementById('close-component-modal');

            if (modalTitleEl) {
              const rawTTitle = String(testData.title || testData.name || 'Topic Test').replace(/\s+(?:Words|Phrases)\s+/i, ' ').trim();
              const tParts = rawTTitle.split(/\s+[-–:]\s+/);
              if (tParts.length > 1) {
                const tLine1 = tParts[0].trim();
                const tLine2 = tParts.slice(1).join(' - ').trim();
                modalTitleEl.innerHTML = `<span style="display:block;font-size:16px;font-weight:var(--fw-strong);color:#cccccc;line-height:1.2;">${escHtml(tLine1)}</span><span style="display:block;font-size:12px;font-weight:var(--fw-strong);color:#38bdf8;line-height:1.2;margin-top:2px;">${escHtml(tLine2)}</span>`;
              } else {
                modalTitleEl.textContent = rawTTitle;
              }
            }

            const updateModalSelection = () => {
              if (wordsCard) {
                wordsCard.classList.toggle('selected', chosenPart === 'words');
                wordsCard.setAttribute('aria-pressed', chosenPart === 'words' ? 'true' : 'false');
              }
              if (phrasesCard) {
                phrasesCard.classList.toggle('selected', chosenPart === 'phrases');
                phrasesCard.setAttribute('aria-pressed', chosenPart === 'phrases' ? 'true' : 'false');
              }
              if (confirmBtn) {
                const isEx = isExam(testData);
                confirmBtn.innerHTML = `START ${chosenPart === 'words' ? (isEx ? 'WRD EXAM' : 'WRD') : (isEx ? 'PHR EXAM' : 'PHR')} &rarr;`;
              }
            };

            const startWithChoice = async () => {
              compModal.classList.add('hidden');
              requestedSection = chosenPart;
              await applySectionFilter(chosenPart);
              try {
                const url = new URL(window.location.href);
                url.searchParams.set('section', chosenPart);
                window.history.replaceState(null, '', url.toString());
              } catch (_) {}
              await proceedStartExam();
            };

            if (wordsCard) {
              wordsCard.onclick = () => {
                if (chosenPart === 'words') {
                  startWithChoice();
                } else {
                  chosenPart = 'words';
                  updateModalSelection();
                }
              };
            }
            if (phrasesCard) {
              phrasesCard.onclick = () => {
                if (chosenPart === 'phrases') {
                  startWithChoice();
                } else {
                  chosenPart = 'phrases';
                  updateModalSelection();
                }
              };
            }

            if (confirmBtn) {
              confirmBtn.onclick = () => startWithChoice();
            }

            if (closeBtn) {
              closeBtn.onclick = () => {
                window.location.href = withInstQuery('lobby.html');
              };
            }

            try {
              const sb = await getSupabase();
              const { data: pastAtts } = await sb.from('attempts')
                .select('id, score, correct_count, total_questions, percentage, effective_score, status, is_forgiven')
                .eq('student_id', session.student_id)
                .eq('test_id', testData.id)
                .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded']);
              let wPasses = 0;
              let pPasses = 0;
              let wBestPct = null;
              let pBestPct = null;
              const minReq = Number(testData.minimum_required_score || testData.payload?.min_score || 60);
              (pastAtts || []).forEach(pa => {
                const pct = parseFloat(pa.effective_score ?? pa.percentage ?? 0);
                const isPass = pa.is_forgiven || pct >= minReq;
                const tQ = Number(pa.total_questions || 0);
                const cC = Number(pa.correct_count || pa.score || 0);
                const fr = String(pa.forgiven_reason || '');
                const isPhr = (tQ > 0 && tQ <= 20) || (cC > 0 && cC <= 10 && tQ <= 20) || /\b(phrases?|phr)\b/i.test(fr);
                if (isPhr) {
                  if (isPass) pPasses++;
                  if (pBestPct == null || pct > pBestPct) pBestPct = pct;
                } else {
                  if (isPass) wPasses++;
                  if (wBestPct == null || pct > wBestPct) wBestPct = pct;
                }
              });

              const isEx = isExam(testData);
              const wordsPips = document.getElementById('component-words-pips');
              const phrasesPips = document.getElementById('component-phrases-pips');
              const wordsExamView = document.getElementById('component-words-exam-view');
              const phrasesExamView = document.getElementById('component-phrases-exam-view');
              const wStat = document.getElementById('component-words-status');
              const pStat = document.getElementById('component-phrases-status');

              if (isEx) {
                if (wordsPips) wordsPips.classList.add('hidden');
                if (phrasesPips) phrasesPips.classList.add('hidden');
                if (wordsExamView) {
                  wordsExamView.classList.remove('hidden');
                  wordsExamView.style.display = 'flex';
                  if (wBestPct != null) {
                    const clr = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(wBestPct) : (wBestPct >= minReq ? 'var(--grade-a)' : 'var(--grade-d)');
                    wordsExamView.innerHTML = `<span style="color:${clr};font-size:14px;font-weight:var(--fw-strong);">Best: ${Math.round(wBestPct)}% ${wBestPct >= minReq ? '✓' : ''}</span>`;
                  } else {
                    wordsExamView.innerHTML = `<span style="color:var(--clr-text-3);font-size:12px;font-weight:var(--fw-strong);">Not Taken Yet</span>`;
                  }
                }
                if (phrasesExamView) {
                  phrasesExamView.classList.remove('hidden');
                  phrasesExamView.style.display = 'flex';
                  if (pBestPct != null) {
                    const clr = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(pBestPct) : (pBestPct >= minReq ? 'var(--grade-a)' : 'var(--grade-d)');
                    phrasesExamView.innerHTML = `<span style="color:${clr};font-size:14px;font-weight:var(--fw-strong);">Best: ${Math.round(pBestPct)}% ${pBestPct >= minReq ? '✓' : ''}</span>`;
                  } else {
                    phrasesExamView.innerHTML = `<span style="color:var(--clr-text-3);font-size:12px;font-weight:var(--fw-strong);">Not Taken Yet</span>`;
                  }
                }
                if (wStat) wStat.textContent = '';
                if (pStat) pStat.textContent = '';
              } else {
                if (wordsPips) wordsPips.classList.remove('hidden');
                if (phrasesPips) phrasesPips.classList.remove('hidden');
                if (wordsExamView) wordsExamView.classList.add('hidden');
                if (phrasesExamView) phrasesExamView.classList.add('hidden');
                const targetReps = Number(testData?.payload?.task_repetitions) || 7;
                const renderPips = (elId, cnt) => {
                  const el = document.getElementById(elId);
                  if (!el) return;
                  const safeTarget = Math.max(1, parseInt(targetReps, 10) || 7);
                  let html = '';
                  for (let i = 1; i <= safeTarget; i++) {
                    const isPassed = i <= cnt;
                    html += `<div class="pip-box ${isPassed ? 'active' : ''}" data-pip="${i}">${isPassed ? '✓' : i}</div>`;
                  }
                  el.innerHTML = html;
                };
                renderPips('component-words-pips', wPasses);
                renderPips('component-phrases-pips', pPasses);
                if (wStat) wStat.textContent = `${wPasses}/${targetReps}`;
                if (pStat) pStat.textContent = `${pPasses}/${targetReps}`;
              }
            } catch (_) {}

            updateModalSelection();
            compModal.classList.remove('hidden');
            return;
          }
        }

        // Direct exam start without fullscreen prompt
        await proceedStartExam();
      } catch(e) {
        hideLoading();
        // Clear cached IDs in sessionStorage so invalid or blocked tests don't poison subsequent sessions
        sessionStorage.removeItem('topscore_test_id');
        sessionStorage.removeItem('topscore_attempt_id');

        const errMsg = e?.message || String(e) || 'Unable to start test.';
        const isPrereqIssue = errMsg.includes('Prerequisite') ||
                              errMsg.includes('Repetitive Mastery') ||
                              errMsg.includes('PREREQUISITE') ||
                              errMsg.includes('TOPIC_MASTERY') ||
                              errMsg.includes('PRIOR_THEME_EXAMS_REQUIRED');

        if (isPrereqIssue) {
          const topHdr = document.getElementById('test-top-header');
          const bottomArea = document.getElementById('fixed-bottom-area');
          if (topHdr) topHdr.style.setProperty('display', 'none', 'important');
          if (bottomArea) bottomArea.style.setProperty('display', 'none', 'important');
          const main = document.getElementById('test-main');
          if (main) {
            main.style.display = 'flex';
            main.style.justifyContent = 'center';
            main.style.alignItems = 'center';
            main.style.minHeight = '70vh';
            main.innerHTML = `
              <div class="glass-panel text-center mx-auto" style="width:100%;max-width:420px;background-color:#eeeeee;background-image:linear-gradient(180deg,#f8f9fb 0%,#eaecef 100%);border:none;border-radius:10px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.95),inset 0 -1px 0 rgba(15,23,42,0.08),0 4px 12px -2px rgba(0,0,0,0.22),0 1px 3px rgba(0,0,0,0.14);padding:20px;text-align:center;box-sizing:border-box;">
                <div style="margin-bottom:10px; color:#b58900;">${getSvgIcon('alert-triangle', 40)}</div>
                <h2 class="text-xl" style="color:#141414;font-size:20px;font-weight:var(--fw-title);margin:0 0 10px 0;">Prerequisite Incomplete</h2>
                <p style="color:#334155;line-height:1.5;margin:0 0 20px 0;font-size:14px;">
                  ${escapeHtml(errMsg.replace(/^Error:\s*/, ''))}
                </p>
                <div style="display:flex;flex-direction:column;gap:10px;align-items:stretch;">
                  ${e?.prereqTestId ? `
                    <button type="button" onclick="window.location.href='test.html?id=${e.prereqTestId}'" style="height:40px;min-height:40px;max-height:40px;background:var(--hdr-dark, #111111);color:#ffffff;font-size:14px;font-weight:var(--fw-strong);padding:0 20px;border:none;border-radius:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;">
                      Go to Prerequisite Task &rarr;
                    </button>
                  ` : ''}
                  <button type="button" onclick="window.location.href=window._scopedLobbyUrl||'lobby.html'" style="height:40px;min-height:40px;max-height:40px;background:#e4e4e4;color:#141414;font-size:14px;font-weight:var(--fw-strong);padding:0 20px;border:none;border-radius:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;">
                    Return to Dashboard
                  </button>
                </div>
              </div>
            `;
            return;
          }
        }

        showToast(errMsg, 'error');
        setTimeout(() => { if (!window.__isTestHarnessMode) window.location.href = withInstQuery('lobby.html'); }, 3000);
      }
    }

    function startSection(index, initialIdx = 0) {
       currentSectionIndex = index;
       sessionStorage.setItem(`topscore_sec_${attemptData.id}`, index);
       const currentSection = testsections[index];

       if (!testsections || testsections.length <= 1 || currentSection?.id === 'default') {
         answerRows = allAnswerRows;
       } else {
         answerRows = allAnswerRows.filter(row => {
           let snap = row.question_snapshot;
           if (typeof snap === 'string') {
              try { snap = JSON.parse(snap); } catch { snap = {}; }
           }
           const secId = snap?.section_id || 'default';
           return secId === currentSection.id;
         });
         // Safety: If filtering by section produced 0 questions while allAnswerRows has questions, never strand student on empty state
         if (answerRows.length === 0 && allAnswerRows.length > 0) {
           answerRows = allAnswerRows;
         }
       }
       window.answerRows = answerRows;

       const nameEl = document.getElementById('test-main-title') || document.getElementById('test-name');
       if (nameEl) {
         nameEl.textContent = testDisplayName;
         nameEl.setAttribute('title', (formatTestDisplay(testData)?.fullTitle) || testDisplayName);
       }
       const subEl = document.getElementById('test-title-sub');
       if (subEl) {
         const formatted = formatTestDisplay(testData);
         if (formatted.line2) {
           subEl.textContent = formatted.line2;
           subEl.setAttribute('title', formatted.line2);
           subEl.style.display = 'block';
         } else {
           subEl.style.display = 'none';
         }
       }
       const metaEl = document.getElementById('test-meta');
       if (metaEl) metaEl.textContent = `${allAnswerRows.length} Questions · ${session.student_name || 'Student'}`;

       buildNavGrid();
       startTimer(currentSection);

       let targetIdx = initialIdx;
       if (targetIdx < 0) {
         targetIdx = answerRows.length + targetIdx; // -1 becomes answerRows.length - 1
       }
       if (targetIdx < 0 || targetIdx >= answerRows.length) {
         targetIdx = 0;
       }
       renderQuestion(targetIdx);
    }

    // —— Grace Period & Live Session Lock Banner (SSOT) ——
    let _isGracePeriodActive = false;
    function updateGracePeriodBanner(remainingSeconds, opts = {}) {
      const banner = document.getElementById('grace-period-banner');
      if (!banner) return;

      const titleEl = document.getElementById('grace-banner-title');
      const subEl = document.getElementById('grace-banner-sub');
      const timerEl = document.getElementById('grace-banner-countdown');
      const pulseIcon = document.getElementById('grace-pulse-icon');

      if (opts.mode === 'submitting') {
        banner.classList.remove('hidden', 'grace-emergency');
        banner.classList.add('grace-submitting');
        if (titleEl) titleEl.textContent = 'FINALIZING & SUBMITTING TEST...';
        if (subEl) subEl.textContent = 'All answers are auto-saved. Loading your results...';
        if (timerEl) timerEl.innerHTML = '<span class="tc-spinner-sm" style="display:inline-block;width:10px;height:10px;flex-shrink:0;box-sizing:border-box;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;animation:spin 0.8s linear infinite;"></span>';
        if (pulseIcon) pulseIcon.innerHTML = getSvgIcon('zap', 16);
        _isGracePeriodActive = true;
        return;
      }

      if (opts.mode === 'tutor_closed') {
        banner.classList.remove('hidden', 'grace-submitting');
        banner.classList.add('grace-emergency');
        if (titleEl) titleEl.textContent = 'SESSION CLOSED BY TUTOR • AUTO-SAVING';
        if (subEl) subEl.textContent = 'Tutor has concluded this exam session. Submitting your work...';
        if (timerEl) timerEl.textContent = '00:00';
        if (pulseIcon) pulseIcon.innerHTML = getSvgIcon('lock', 16);
        _isGracePeriodActive = true;
        return;
      }

      if (remainingSeconds <= 60 && remainingSeconds > 0) {
        banner.classList.remove('hidden', 'grace-emergency', 'grace-submitting');
        if (titleEl) titleEl.textContent = 'FINAL 60 SECONDS';
        if (subEl) { subEl.textContent = ''; subEl.style.display = 'none'; }
        if (timerEl) {
          const mins = Math.floor(remainingSeconds / 60);
          const secs = remainingSeconds % 60;
          timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        if (pulseIcon) pulseIcon.textContent = '⏳';
        _isGracePeriodActive = true;
      } else if (remainingSeconds > 60) {
        if (_isGracePeriodActive) {
          banner.classList.add('hidden');
          _isGracePeriodActive = false;
        }
      }
    }

    // —— Live Exam Session Timer Broadcast Listener (Zero Polling / Zero DB Egress) ——
    let _liveExamTimerChannel = null;
    const activeLiveChanSess = resolveActiveTestSession(testData, session?.student_id || session?.id);
    if (testData?.id && (activeLiveChanSess?.status === 'UNLOCKED' || activeLiveChanSess?.status === 'REMEDIAL')) {
      getSupabase().then(sb => {
        try {
          _liveExamTimerChannel = sb.channel(`exam_live_${testData.id}`);
          _liveExamTimerChannel
            .on('broadcast', { event: 'time_update' }, ({ payload }) => {
              if (!payload?.auto_close_at) return;
              if (payload.target_attempt_id && payload.target_attempt_id !== attemptData?.id) return;
              if (!payload.target_attempt_id) {
                if (testData?.payload?.test_session) {
                  testData.payload.test_session.auto_close_at = payload.auto_close_at;
                }
                if (testData?.payload?.remedial_session) {
                  testData.payload.remedial_session.auto_close_at = payload.auto_close_at;
                }
              }
              if (attemptData) {
                attemptData.expires_at = payload.auto_close_at;
              }
              const minsDelta = Number(payload.added_minutes || 0);
              if (minsDelta !== 0 && window._activePhaseKey && typeof window._phaseRemainingMs?.[window._activePhaseKey] === 'number') {
                const updatedPhaseMs = Math.max(1000, window._phaseRemainingMs[window._activePhaseKey] + (minsDelta * 60000));
                window._phaseRemainingMs[window._activePhaseKey] = updatedPhaseMs;
                if (window._perQuestionInterval) {
                  startCumulativePhaseTimer(window._activePhaseKey, updatedPhaseMs / 1000, window._activePhaseOnExpire, { forceRestart: true });
                }
              }
              const curSec = testsections[currentSectionIndex] || null;
              startTimer(curSec);
              if (minsDelta !== 0 && typeof showToast === 'function') {
                showToast(`Exam time ${minsDelta > 0 ? `+${minsDelta}` : minsDelta}m updated by tutor.`, 'info');
              }
            })
            .on('broadcast', { event: 'session_closed' }, ({ payload }) => {
              const closedMode = String(payload?.mode || 'all').toLowerCase();
              const amRemedial = isStrictRemedialMode();
              if (closedMode === 'remedial' && !amRemedial) return;
              if (closedMode === 'normal' && amRemedial) return;
              if (timerController) timerController.stop();
              updateGracePeriodBanner(0, { mode: 'tutor_closed' });
              if (typeof showToast === 'function') {
                showToast('Exam session has been closed. Submitting your answers...', 'warning', 4000);
              }
              if (isTestActive && typeof doSubmit === 'function') {
                doSubmit(true);
              } else {
                setTimeout(() => { window.location.href = withInstQuery('lobby.html'); }, 1200);
              }
            })
            .subscribe();
          window.addEventListener('beforeunload', () => {
            if (_liveExamTimerChannel) {
              try { sb.removeChannel(_liveExamTimerChannel); } catch (_) {}
            }
          }, { once: true });
        } catch (_) {}
      }).catch(() => {});
    }

    // —— Timer ——
    function startTimer(currentSection) {
      if (timerController) timerController.stop();

      const liveSess = resolveActiveTestSession(testData, session?.student_id || session?.id);
      const isLiveExamSess = Boolean(
        (liveSess?.status === 'UNLOCKED' || liveSess?.status === 'REMEDIAL') &&
        liveSess?.auto_close_at &&
        !isNaN(new Date(liveSess.auto_close_at).getTime())
      );

      // V1 uses expires_at; legacy used expected_end_at — for active Exam Sessions,
      // sync with liveSess.auto_close_at (taking the later timestamp if individual time was extended).
      const attemptEndMs = attemptData?.expires_at
        ? new Date(attemptData.expires_at).getTime()
        : (attemptData?.expected_end_at ? new Date(attemptData.expected_end_at).getTime() : 0);
      const sessEndMs = isLiveExamSess ? new Date(liveSess.auto_close_at).getTime() : 0;
      const resolvedEndMs = isLiveExamSess ? Math.max(attemptEndMs || 0, sessEndMs) : attemptEndMs;
      const globalEndAt = resolvedEndMs > 0 ? new Date(resolvedEndMs) : null;

      let sectionEndAt = null;
      if (!isLiveExamSess && currentSection && currentSection.time_limit_minutes) {
         let secStartedStr = localStorage.getItem(`topscore_sec_started_${attemptData.id}_${currentSectionIndex}`);
         let secStarted;
         if (!secStartedStr) {
            secStarted = new Date();
            localStorage.setItem(`topscore_sec_started_${attemptData.id}_${currentSectionIndex}`, secStarted.toISOString());
         } else {
            secStarted = new Date(secStartedStr);
         }
         sectionEndAt = new Date(secStarted.getTime() + currentSection.time_limit_minutes * 60000);
      }

      let activeEndAt = globalEndAt;
      let isSectionTimer = false;

      if (sectionEndAt && (!globalEndAt || sectionEndAt < globalEndAt)) {
          activeEndAt = sectionEndAt;
          isSectionTimer = true;
      }

      if (!activeEndAt) return;

      if (isExpired(activeEndAt.toISOString())) {
        handleTimeUp(isSectionTimer);
        return;
      }

      const timerEl = document.getElementById('test-timer');
      const display = document.getElementById('timer-display');
      timerEl.classList.remove('warning', 'critical');

      let totalDurationSeconds = 0;
      if (isSectionTimer && currentSection?.time_limit_minutes) {
        totalDurationSeconds = Number(currentSection.time_limit_minutes) * 60;
      } else if (attemptData?.started_at && attemptData?.expected_end_at) {
        totalDurationSeconds = Math.max(1, Math.round((new Date(attemptData.expected_end_at) - new Date(attemptData.started_at)) / 1000));
      } else if (testData?.working_duration_minutes) {
        totalDurationSeconds = Number(testData.working_duration_minutes) * 60;
      } else {
        totalDurationSeconds = Math.max(1, Math.floor((activeEndAt.getTime() - Date.now()) / 1000));
      }

      const graceThreshold = Math.min(60, Math.max(15, Math.round(totalDurationSeconds * 0.10)));

      timerController = startCountdown(activeEndAt.toISOString(), {
        totalSeconds: totalDurationSeconds,
        onTick(remaining) {
          if (!isStrictRemedialMode() && !window._strictRemedialQTimer && !window._perQuestionInterval && !document.getElementById('tc-phase-splash-overlay')) {
            display.textContent = formatHhMmSsMs(remaining * 1000);
            const pct = totalDurationSeconds > 0 ? (remaining / totalDurationSeconds) : 1;
            timerEl.classList.remove('timer-green', 'timer-yellow', 'timer-red', 'warning', 'critical');
            if (pct <= 0.20) {
              timerEl.classList.add('timer-red');
            } else if (pct <= 0.50) {
              timerEl.classList.add('timer-yellow');
            } else {
              timerEl.classList.add('timer-green');
            }
          }
          if (remaining <= graceThreshold) {
            updateGracePeriodBanner(remaining);
          } else if (_isGracePeriodActive) {
            updateGracePeriodBanner(remaining);
          }
        },
        onWarning(remaining, tier) {
          if (tier === 'critical') {
            timerEl.classList.add('critical');
            showToast(`Only ${formatTime(remaining)} remaining!`, 'warning', 5000);
          } else {
            timerEl.classList.add('warning');
            showToast(`${formatTime(remaining)} remaining.`, 'warning', 4000);
          }
        },
        async onExpire() {
          if (!isSectionTimer) {
            const extended = await verifyExtensionBeforeAutoSubmit(activeEndAt.getTime());
            if (extended) return;
          }
          updateGracePeriodBanner(0, { mode: 'submitting' });
          handleTimeUp(isSectionTimer);
        }
      });
    }

    async function verifyExtensionBeforeAutoSubmit(localEndMs = 0) {
      if (!navigator.onLine || !attemptData?.id || !testData?.id) return false;
      try {
        const sb = await getSupabase();
        const [{ data: attRow }, { data: testRow }] = await Promise.all([
          sb.from('attempts').select('expires_at, status').eq('id', attemptData.id).maybeSingle(),
          sb.from('tests').select('payload').eq('id', testData.id).maybeSingle()
        ]);
        const dbAttMs = attRow?.expires_at ? new Date(attRow.expires_at).getTime() : 0;
        const dbSess = resolveActiveTestSession({ payload: testRow?.payload }, session?.student_id || session?.id);
        const dbSessMs = dbSess?.auto_close_at ? new Date(dbSess.auto_close_at).getTime() : 0;
        const dbEndMs = Math.max(dbAttMs || 0, dbSessMs || 0);
        const now = Date.now();
        if (dbEndMs > now + 2000 && dbEndMs > (localEndMs || 0) + 1000) {
          const newIso = new Date(dbEndMs).toISOString();
          attemptData.expires_at = newIso;
          if (testData?.payload?.test_session && dbSessMs > 0) {
            testData.payload.test_session.auto_close_at = new Date(dbSessMs).toISOString();
          }
          if (testData?.payload?.remedial_session && dbSessMs > 0) {
            testData.payload.remedial_session.auto_close_at = new Date(dbSessMs).toISOString();
          }
          if (window._activePhaseKey && typeof window._phaseRemainingMs?.[window._activePhaseKey] === 'number') {
            const remMs = Math.max(1000, dbEndMs - now);
            window._phaseRemainingMs[window._activePhaseKey] = remMs;
            startCumulativePhaseTimer(window._activePhaseKey, remMs / 1000, window._activePhaseOnExpire, { forceRestart: true });
          }
          const curSec = (typeof testsections !== 'undefined' && testsections[currentSectionIndex]) || null;
          startTimer(curSec);
          if (typeof showToast === 'function') {
            showToast('Exam time has been extended! Timer synced.', 'info', 4000);
          }
          return true;
        }
      } catch (_) {}
      return false;
    }

    let _pendingAutoSubmit = false;
    function resyncExamTimerAfterInterruption() {
      if (!isTestActive || !attemptData) return;
      if (_pendingAutoSubmit) {
        _pendingAutoSubmit = false;
        doSubmit(true);
        return;
      }
      const curSec = (typeof testsections !== 'undefined' && testsections[currentSectionIndex]) || null;
      startTimer(curSec);
    }

    async function nextSection() {
      saveCurrentAnswer();
      await syncLiveSessionModality(true);
      if (currentSectionIndex < testsections.length - 1) {
         startSection(currentSectionIndex + 1);
      } else {
         openSubmitModal();
      }
    }

    function proceedTimeUp(isSection) {
       if (isSection) {
          showToast('Section time is up! Moving to next section.', 'warning', 5000);
          if (currentSectionIndex < testsections.length - 1) {
              startSection(currentSectionIndex + 1);
          } else {
              autoSubmit();
          }
       } else {
          showToast('Time is up! Submitting your TEST…', 'warning', 5000);
          autoSubmit();
       }
    }

    function handleTimeUp(isSection) {
       saveCurrentAnswer();
       updateGracePeriodBanner(0, { mode: 'submitting' });
       // Speech Grace Buffer (+1.5s): Stop active speech session and allow in-flight transcription to flush cleanly
       if (window.currentActiveSpeechSession) {
          try { window.currentActiveSpeechSession.stop(); } catch(_) {}
       }
       showToast('⏱️ Finalizing and auto-saving test answers...', 'info', 2000);
       setTimeout(() => {
          saveCurrentAnswer();
          proceedTimeUp(isSection);
       }, 1500);
    }

    // —— Build Nav Grid (Display All Questions & Group by Section) ——
    function buildNavGrid() {
      const grid = document.getElementById('q-nav-grid');
      if (!grid) return;
      grid.innerHTML = '';

      const matrixPill = document.getElementById('matrix-progress-pill');
      if (matrixPill) {
        matrixPill.textContent = `0 / ${allAnswerRows.length}`;
      }
      const titleAnsweredEl = document.getElementById('matrix-title-answered');
      if (titleAnsweredEl) titleAnsweredEl.textContent = '0';
      const titleUnansweredEl = document.getElementById('matrix-title-unanswered');
      if (titleUnansweredEl) titleUnansweredEl.textContent = String(allAnswerRows.length);
      const barAnswered = document.getElementById('matrix-bar-answered');
      const barUnanswered = document.getElementById('matrix-bar-unanswered');
      if (barAnswered && barUnanswered) {
        barAnswered.style.width = '0%';
        barUnanswered.style.width = '100%';
      }

      // Filter testsections to only those that actually have matching questions in allAnswerRows
      const activeSections = (testsections || []).filter(sec => {
        return allAnswerRows.some(row => {
          let snap = row.question_snapshot;
          if (typeof snap === 'string') {
            try { snap = JSON.parse(snap); } catch { snap = {}; }
          }
          const secId = snap?.section_id || 'default';
          return secId === sec.id || (sec.id === 'default' && (!secId || secId === 'default'));
        });
      });

      if (activeSections.length > 0) {
        testsections = activeSections;
      } else {
        testsections = [{ id: 'default', title: testDisplayName, section_order: 1 }];
      }

      const isMultiSection = testsections.length > 1;

      if (!isMultiSection) {
        // Single continuous 8-column sleek grid
        grid.classList.remove('multi-section');
        grid.style.display = 'grid';
        grid.style.gridTemplateColumns = 'repeat(8, 1fr)';
        grid.style.gap = '6px';

        allAnswerRows.forEach((row, globalIdx) => {
          const btn = document.createElement('button');
          btn.className = 'q-nav-btn';
          btn.id = `qnav-row-${row.id}`;
          btn.dataset.rowId = row.id;
          btn.dataset.globalIdx = globalIdx;
          btn.textContent = globalIdx + 1;
          btn.setAttribute('aria-label', `Question ${globalIdx + 1}`);
          btn.addEventListener('click', () => {
            const isPhased = Number(testData?.payload?.per_question_seconds || 0) > 0;
            if (isPhased && answerRows[currentIndex] && getRowPhaseKey(row) !== getRowPhaseKey(answerRows[currentIndex])) {
              return;
            }
            saveCurrentAnswer();
            renderQuestion(globalIdx);
            if (typeof window.toggleMatrixPopup === 'function') {
              window.toggleMatrixPopup(false);
            }
          });
          grid.appendChild(btn);
        });
      } else {
        // Multi-section layout: Group by Section
        grid.classList.add('multi-section');
        grid.style.display = 'flex';
        grid.style.flexDirection = 'column';
        grid.style.gap = '12px';

        let globalCounter = 0;

        activeSections.forEach((sec, secIdx) => {
          const secRows = allAnswerRows.filter(row => {
            let snap = row.question_snapshot;
            if (typeof snap === 'string') {
              try { snap = JSON.parse(snap); } catch { snap = {}; }
            }
            const secId = snap?.section_id || 'default';
            return secId === sec.id || (sec.id === 'default' && (!secId || secId === 'default'));
          });
          if (secRows.length === 0) return; // Strict safety: never render empty section card

          const secBlock = document.createElement('div');
          secBlock.className = 'matrix-sec-block';
          secBlock.style.cssText = (secIdx === currentSectionIndex)
            ? 'background:rgba(var(--grade-a-rgb), 0.08); border:1px solid var(--clr-accent, rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45)); border-radius:10px; padding:8px 10px 10px 10px; width:100%; box-sizing:border-box;'
            : 'background:var(--clr-surface-2); border:1px solid var(--clr-border-subtle); border-radius:10px; padding:8px 10px 10px 10px; width:100%; box-sizing:border-box;';

          const secHeader = document.createElement('div');
          secHeader.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; padding-bottom:4px; border-bottom:1px solid var(--clr-border-subtle);';

          const titleSpan = document.createElement('span');
          titleSpan.style.cssText = `font-size:12px; font-weight:var(--fw-strong); color:${(secIdx === currentSectionIndex) ? 'var(--clr-accent, #38bdf8)' : 'var(--clr-text-1)'}; letter-spacing:0.3px; display:inline-flex; align-items:center; gap:6px;`;
          const activeTag = (secIdx === currentSectionIndex) ? '<span style="font-size:12px;background:#38bdf8;color:#090d16;padding:2px 6px;border-radius:4px;font-weight:var(--fw-strong);">ACTIVE</span>' : '';
          titleSpan.innerHTML = `${sec.title || `Section ${secIdx + 1}`} (${secRows.length} Questions) ${activeTag}`;

          const progressSpan = document.createElement('span');
          progressSpan.id = `matrix-sec-count-${secIdx}`;
          progressSpan.style.cssText = 'font-size:12px; color:#94a3b8; font-weight:var(--fw-strong);';

          secHeader.appendChild(titleSpan);
          secHeader.appendChild(progressSpan);
          secBlock.appendChild(secHeader);

          const subGrid = document.createElement('div');
          subGrid.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fill, minmax(32px, 1fr)); gap:5px;';

          secRows.forEach((row, localIdx) => {
            const thisGlobalIdx = globalCounter++;
            const btn = document.createElement('button');
            btn.className = 'q-nav-btn';
            btn.id = `qnav-row-${row.id}`;
            btn.dataset.rowId = row.id;
            btn.dataset.secIdx = secIdx;
            btn.dataset.localIdx = localIdx;
            btn.dataset.globalIdx = thisGlobalIdx;
            btn.textContent = thisGlobalIdx + 1; // Continuous 1..50
            btn.setAttribute('aria-label', `Question ${thisGlobalIdx + 1}`);

            btn.addEventListener('click', () => {
              saveCurrentAnswer();
              if (currentSectionIndex !== secIdx) {
                startSection(secIdx, localIdx);
              } else {
                renderQuestion(localIdx);
              }
              if (typeof window.toggleMatrixPopup === 'function') {
                window.toggleMatrixPopup(false);
              }
            });

            subGrid.appendChild(btn);
          });

          secBlock.appendChild(subGrid);
          grid.appendChild(secBlock);
        });
      }

      updateNavGrid();
    }

    function hasAnswer(val) {
      if (val == null) return false;
      if (typeof val === 'string') return val.trim().length > 0;
      if (typeof val === 'number') return true;
      if (typeof val === 'object') {
        const str = (val.text || val.student_answer || val.answer || '');
        return typeof str === 'string' && str.trim().length > 0;
      }
      return false;
    }

    let _navProgressTimer = null;
    function updateProgressMetrics() {
      const activeMap = window.answeredMap || answeredMap;
      const isPhased = Number(testData?.payload?.per_question_seconds || 0) > 0;
      const activePhase = isPhased && answerRows[currentIndex] ? getRowPhaseKey(answerRows[currentIndex]) : null;
      const scopedRows = activePhase ? answerRows.filter(r => getRowPhaseKey(r) === activePhase) : allAnswerRows;
      const answered = activePhase
        ? scopedRows.filter(r => hasAnswer(activeMap[r.id])).length
        : Object.values(activeMap).filter(hasAnswer).length;
      const total = scopedRows.length;
      const pct = total > 0 ? (answered / total) * 100 : 0;
      const fillEl = document.getElementById('test-progress-fill');
      if (fillEl) fillEl.style.width = pct + '%';
      const progressTextEl = document.getElementById('progress-text-percent');
      if (progressTextEl) progressTextEl.textContent = Math.round(pct) + '%';
      const counterEl = document.getElementById('question-counter');
      const counterTextEl = document.getElementById('question-counter-text');
      const leftCount = Math.max(0, total - answered);
      const qSecRem = (typeof window._vocabQSecRemaining === 'number' && window._vocabQSecRemaining >= 0)
        ? ` • ${window._vocabQSecRemaining}s`
        : '';
      if (counterTextEl) {
        counterTextEl.textContent = `${answered}/${total} • ${leftCount} Left${qSecRem}`;
      } else if (counterEl) {
        counterEl.textContent = `${answered}/${total} • ${leftCount} Left${qSecRem}`;
      }
      if (counterEl) {
        counterEl.classList.toggle('is-complete', total > 0 && answered >= total);
      }
    }

    function isStrictRemedialMode() {
      const activeSess = resolveActiveTestSession(testData, session?.student_id || session?.id);
      return Boolean(
        testData?.is_strict_remedial ||
        activeSess?.strict_remedial === true ||
        activeSess?.status === 'REMEDIAL'
      );
    }

    function clearStrictRemedialTimers() {
      if (window._strictRemedialQTimer) {
        clearInterval(window._strictRemedialQTimer);
        window._strictRemedialQTimer = null;
      }
      if (window._strictRemedialIdleArmTimer) {
        clearTimeout(window._strictRemedialIdleArmTimer);
        window._strictRemedialIdleArmTimer = null;
      }
    }

    function armStrictRemedialQuestionTimer(secondsLimit) {
      if (window._strictRemedialQTimer) return; // Already running for this question
      if (window._strictRemedialIdleArmTimer) {
        clearTimeout(window._strictRemedialIdleArmTimer);
        window._strictRemedialIdleArmTimer = null;
      }
      let remMs = Math.max(1000, secondsLimit * 1000);
      const endAt = Date.now() + remMs;
      const timerEl = document.getElementById('timer-display');
      const timerBox = document.getElementById('test-timer');
      const paint = () => {
        if (timerEl) {
          timerEl.textContent = formatHhMmSsMs(remMs);
          timerEl.style.color = remMs <= 2000 ? '#ef4444' : '#facc15';
        }
        if (timerBox) {
          timerBox.classList.remove('timer-green', 'timer-yellow', 'timer-red');
          timerBox.classList.add(remMs <= 2000 ? 'timer-red' : 'timer-yellow');
        }
      };
      paint();
      window._strictRemedialQTimer = setInterval(() => {
        if (!isTestActive) { clearStrictRemedialTimers(); return; }
        remMs = Math.max(0, endAt - Date.now());
        paint();
        if (remMs <= 0) {
          clearStrictRemedialTimers();
          abortActiveSpeechSession();
          saveCurrentAnswer();
          if (currentIndex < answerRows.length - 1) {
            renderQuestion(currentIndex + 1);
          } else {
            handleTimeUp(false);
          }
        }
      }, 100);
    }

    function clearQuestionAutoNextTimer() {
      if (window._vocabAutoNextInterval) {
        clearInterval(window._vocabAutoNextInterval);
        window._vocabAutoNextInterval = null;
      }
      window._vocabQSecRemaining = null;
    }

    function startQuestionAutoNextTimer(secondsLimit, idx) {
      clearQuestionAutoNextTimer();
      const sec = Math.max(1, Number(secondsLimit) || 15);
      window._vocabQSecRemaining = sec;
      const endAt = Date.now() + sec * 1000;
      updateProgressMetrics();
      window._vocabAutoNextInterval = setInterval(() => {
        if (!isTestActive || currentIndex !== idx) {
          clearQuestionAutoNextTimer();
          return;
        }
        const rem = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
        if (rem !== window._vocabQSecRemaining) {
          window._vocabQSecRemaining = rem;
          updateProgressMetrics();
        }
        if (Date.now() >= endAt) {
          clearQuestionAutoNextTimer();
          cancelMcAutoAdvance();
          abortActiveSpeechSession();
          saveCurrentAnswer();
          if (idx < answerRows.length - 1) {
            renderQuestion(idx + 1);
          } else {
            handleTimeUp(false);
          }
        }
      }, 250);
    }

    function syncPhasedNavButtons() {
      const perQSec = Number(testData?.payload?.per_question_seconds || 0);
      const activeMap = window.answeredMap || answeredMap;
      const row = answerRows[currentIndex];
      const isCurrentAnswered = row ? hasAnswer(activeMap[row.id]) : false;

      const isMonologueQ = row && (
        String(row?.question_snapshot?.module || '').toLowerCase() === 'monologue' ||
        String(row?.question_snapshot?.answer_type || '').toLowerCase() === 'monologue' ||
        String(testData?.answer_type || '').toLowerCase() === 'monologue'
      );
      const monoMinWords = isMonologueQ ? Math.max(30, Number(row?.question_snapshot?.min_words || 30)) : 0;
      const monoWordCount = isMonologueQ ? String(activeMap[row.id] || '').trim().split(/\s+/).filter(Boolean).length : 0;
      const meetsMonoFloor = !isMonologueQ || monoWordCount >= monoMinWords;

      const bottomNext = document.getElementById('bottom-next-btn');
      if (bottomNext && row) {
        bottomNext.disabled = !isCurrentAnswered || !meetsMonoFloor;
      }

      const counterEl = document.getElementById('question-counter');
      if (counterEl) {
        counterEl.style.pointerEvents = 'none';
        counterEl.setAttribute('aria-disabled', 'true');
      }
    }

    function updateActiveChipOnly(rowId, val) {
      const activeMap = window.answeredMap || answeredMap;
      activeMap[rowId] = val;
      syncPhasedNavButtons();
      const btn = document.getElementById(`qnav-row-${rowId}`) || document.getElementById(`qnav-${currentIndex}`);
      if (btn) {
        btn.classList.toggle('answered', hasAnswer(val));
      }
      if (_navProgressTimer) clearTimeout(_navProgressTimer);
      _navProgressTimer = setTimeout(() => {
        _navProgressTimer = null;
        updateProgressMetrics();
      }, 300);
    }

    function getRowPhaseKey(r) {
      const s = typeof r?.question_snapshot === 'string' ? (() => { try { return JSON.parse(r.question_snapshot); } catch(_) { return {}; } })() : (r?.question_snapshot || {});
      const dyn = String(s?.dynamic_type || r?.dynamic_type || '').toLowerCase();
      if (['live_time', 'live_day', 'live_date'].includes(dyn)) return 'warmup';
      if (s?.is_bonus_round || r?.is_bonus_round || dyn === 'bonus_round') return 'bonus';
      return 'core';
    }

    function updateNavGrid() {
      const activeMap = window.answeredMap || answeredMap;
      const isPhased = Number(testData?.payload?.per_question_seconds || 0) > 0;
      const activePhase = isPhased && answerRows[currentIndex] ? getRowPhaseKey(answerRows[currentIndex]) : null;
      const visibleRows = activePhase ? answerRows.filter(r => getRowPhaseKey(r) === activePhase) : allAnswerRows;
      const visibleRowIds = new Set(visibleRows.map(r => r.id));

      // Option 1A: Group answered buttons at the top, unanswered below, and number sequentially 1, 2, 3...
      const allButtons = document.querySelectorAll('.q-nav-btn[data-row-id]');
      if (allButtons.length > 0) {
        const parentGroups = new Map();
        allButtons.forEach(btn => {
          const rowId = btn.dataset.rowId;
          if (!rowId) return;
          const inPhase = !activePhase || visibleRowIds.has(rowId);
          btn.style.display = inPhase ? '' : 'none';
          const isAnswered = hasAnswer(activeMap[rowId]);
          btn.classList.toggle('answered', isAnswered);
          btn.classList.toggle('current', rowId === answerRows[currentIndex]?.id);
          if (!inPhase) return;
          const p = btn.parentElement;
          if (!parentGroups.has(p)) parentGroups.set(p, { ans: [], unans: [] });
          parentGroups.get(p)[isAnswered ? 'ans' : 'unans'].push(btn);
        });
        let seqNum = 0;
        const byOrigIdx = (a, b) => Number(a.dataset.globalIdx || 0) - Number(b.dataset.globalIdx || 0);
        parentGroups.forEach((grp, parent) => {
          const ordered = [...grp.ans.sort(byOrigIdx), ...grp.unans.sort(byOrigIdx)];
          ordered.forEach(btn => {
            seqNum++;
            btn.textContent = String(seqNum);
            btn.setAttribute('aria-label', `Question ${seqNum}`);
            parent.appendChild(btn);
          });
        });
      } else {
        answerRows.forEach((row, idx) => {
          const btn = document.getElementById(`qnav-${idx}`);
          if (!btn) return;
          btn.classList.toggle('answered', hasAnswer(activeMap[row.id]));
          btn.classList.toggle('current', idx === currentIndex);
        });
      }

      // Update per-section answered counters
      if (testsections && testsections.length > 1) {
        testsections.forEach((sec, secIdx) => {
          const secRows = allAnswerRows.filter(row => {
            let snap = row.question_snapshot;
            if (typeof snap === 'string') {
              try { snap = JSON.parse(snap); } catch { snap = {}; }
            }
            const secId = snap?.section_id || 'default';
            return secId === sec.id || (sec.id === 'default' && (!secId || secId === 'default'));
          });
          const secAnswered = secRows.filter(r => hasAnswer(activeMap[r.id])).length;
          const countEl = document.getElementById(`matrix-sec-count-${secIdx}`);
          if (countEl) {
            countEl.textContent = `${secAnswered}/${secRows.length} answered`;
          }
        });
      }

      // Update Question Matrix header counts and progress bar (scoped to active phase when phased)
      const totalAnswered = activePhase
        ? visibleRows.filter(r => hasAnswer(activeMap[r.id])).length
        : Object.values(activeMap).filter(hasAnswer).length;
      const totalQuestions = activePhase ? visibleRows.length : allAnswerRows.length;
      const totalUnanswered = Math.max(0, totalQuestions - totalAnswered);

      const titleAnsweredEl = document.getElementById('matrix-title-answered');
      if (titleAnsweredEl) titleAnsweredEl.textContent = totalAnswered;
      const titleUnansweredEl = document.getElementById('matrix-title-unanswered');
      if (titleUnansweredEl) titleUnansweredEl.textContent = totalUnanswered;

      const barAnswered = document.getElementById('matrix-bar-answered');
      const barUnanswered = document.getElementById('matrix-bar-unanswered');
      if (barAnswered && barUnanswered) {
        const answeredPct = totalQuestions > 0 ? (totalAnswered / totalQuestions) * 100 : 0;
        const unansweredPct = totalQuestions > 0 ? (totalUnanswered / totalQuestions) * 100 : 100;
        barAnswered.style.width = `${answeredPct}%`;
        barUnanswered.style.width = `${unansweredPct}%`;
      }

      const matrixPill = document.getElementById('matrix-progress-pill');
      if (matrixPill) {
        matrixPill.textContent = `${totalAnswered} / ${totalQuestions}`;
      }
      const legendAnswered = document.getElementById('matrix-legend-answered');
      if (legendAnswered) legendAnswered.textContent = totalAnswered;
      const legendBlank = document.getElementById('matrix-legend-blank');
      if (legendBlank) legendBlank.textContent = totalUnanswered;

      const jumpBtn = document.getElementById('btn-sidebar-jump-unanswered');
      const giveupSubmitBtn = document.getElementById('btn-matrix-giveup-submit');
      if (giveupSubmitBtn) {
        const isAllAnswered = totalQuestions > 0 && totalUnanswered === 0;
        if (isAllAnswered) {
          giveupSubmitBtn.textContent = 'SUBMIT';
          giveupSubmitBtn.classList.add('is-ready-submit');
          giveupSubmitBtn.style.removeProperty('background');
          giveupSubmitBtn.style.removeProperty('color');
          giveupSubmitBtn.style.removeProperty('border-color');
          if (jumpBtn) jumpBtn.style.display = 'none';
        } else {
          const pct = totalQuestions > 0 ? Math.round((totalAnswered / totalQuestions) * 100) : 0;
          giveupSubmitBtn.textContent = 'GIVE UP';
          giveupSubmitBtn.classList.remove('is-ready-submit');
          giveupSubmitBtn.style.setProperty('background', pct >= 80 ? 'var(--grade-a)' : (pct >= 60 ? 'var(--grade-c)' : 'var(--grade-e)'), 'important');
          giveupSubmitBtn.style.setProperty('color', pct >= 60 ? '#141414' : '#eeeeee', 'important');
          giveupSubmitBtn.style.setProperty('border-color', 'transparent', 'important');
          if (jumpBtn) jumpBtn.style.display = 'flex';
        }
      }

      updateProgressMetrics();
    }
    window.updateNavGrid = updateNavGrid;

    // —— Safe Virtual Keyboard Anchor / Provider (Gboard 1:1 Layout) ——
    let isShifted = false;
    let isSymbolMode = false;

    function renderKeyboardKeys() {
      const vk = document.getElementById('virtual-keyboard-container');
      if (!vk) return;
      if (isSymbolMode) {
        vk.innerHTML = `
          <div class="vk-row vk-row-1">
            <button class="vk-key" data-key="1">1</button><button class="vk-key" data-key="2">2</button><button class="vk-key" data-key="3">3</button><button class="vk-key" data-key="4">4</button><button class="vk-key" data-key="5">5</button><button class="vk-key" data-key="6">6</button><button class="vk-key" data-key="7">7</button><button class="vk-key" data-key="8">8</button><button class="vk-key" data-key="9">9</button><button class="vk-key" data-key="0">0</button>
          </div>
          <div class="vk-row vk-row-2">
            <button class="vk-key" data-key="@">@</button><button class="vk-key" data-key="#">#</button><button class="vk-key" data-key="$">$</button><button class="vk-key" data-key="%">%</button><button class="vk-key" data-key="&">&</button><button class="vk-key" data-key="-">-</button><button class="vk-key" data-key="+">+</button><button class="vk-key" data-key="(">(</button><button class="vk-key" data-key=")">)</button>
          </div>
          <div class="vk-row vk-row-3">
            <button class="vk-key special vk-shift" data-key="Shift" title="Shift">⇧</button>
            <button class="vk-key" data-key="*">*</button><button class="vk-key" data-key="&quot;">"</button><button class="vk-key" data-key="'">'</button><button class="vk-key" data-key=":">:</button><button class="vk-key" data-key=";">;</button><button class="vk-key" data-key="!">!</button><button class="vk-key" data-key="?">?</button>
            <button class="vk-key special vk-backspace" data-key="Backspace" title="Backspace">⌫</button>
          </div>
          <div class="vk-row vk-row-4">
            <button class="vk-key special vk-mode" data-key="ABC">ABC</button>
            <button class="vk-key vk-comma" data-key=",">,</button>
            <button class="vk-key space" data-key=" ">Space</button>
            <button class="vk-key vk-dot" data-key=".">.</button>
            <button class="vk-key special vk-enter" data-key="Enter">↵</button>
          </div>
        `;
      } else {
        const letters = isShifted
          ? ['Q','W','E','R','T','Y','U','I','O','P','A','S','D','F','G','H','J','K','L','Z','X','C','V','B','N','M']
          : ['q','w','e','r','t','y','u','i','o','p','a','s','d','f','g','h','j','k','l','z','x','c','v','b','n','m'];

        // Fast path: In-place update if keyboard layout already has letter keys (zero DOM recreation)
        const existingLetterKeys = vk.querySelectorAll('.vk-key:not(.special):not(.vk-comma):not(.vk-dot):not(.space)');
        if (existingLetterKeys.length === 26) {
          existingLetterKeys.forEach((btn, idx) => {
            btn.setAttribute('data-key', letters[idx]);
            btn.textContent = letters[idx];
          });
          const shiftBtn = vk.querySelector('.vk-shift');
          if (shiftBtn) shiftBtn.classList.toggle('active', isShifted);
          return;
        }

        vk.innerHTML = `
          <div class="vk-row vk-row-1">
            <button class="vk-key" data-key="${letters[0]}">${letters[0]}</button><button class="vk-key" data-key="${letters[1]}">${letters[1]}</button><button class="vk-key" data-key="${letters[2]}">${letters[2]}</button><button class="vk-key" data-key="${letters[3]}">${letters[3]}</button><button class="vk-key" data-key="${letters[4]}">${letters[4]}</button><button class="vk-key" data-key="${letters[5]}">${letters[5]}</button><button class="vk-key" data-key="${letters[6]}">${letters[6]}</button><button class="vk-key" data-key="${letters[7]}">${letters[7]}</button><button class="vk-key" data-key="${letters[8]}">${letters[8]}</button><button class="vk-key" data-key="${letters[9]}">${letters[9]}</button>
          </div>
          <div class="vk-row vk-row-2">
            <button class="vk-key" data-key="${letters[10]}">${letters[10]}</button><button class="vk-key" data-key="${letters[11]}">${letters[11]}</button><button class="vk-key" data-key="${letters[12]}">${letters[12]}</button><button class="vk-key" data-key="${letters[13]}">${letters[13]}</button><button class="vk-key" data-key="${letters[14]}">${letters[14]}</button><button class="vk-key" data-key="${letters[15]}">${letters[15]}</button><button class="vk-key" data-key="${letters[16]}">${letters[16]}</button><button class="vk-key" data-key="${letters[17]}">${letters[17]}</button><button class="vk-key" data-key="${letters[18]}">${letters[18]}</button>
          </div>
          <div class="vk-row vk-row-3">
            <button class="vk-key special vk-shift ${isShifted ? 'active' : ''}" data-key="Shift" title="Shift">⇧</button>
            <button class="vk-key" data-key="${letters[19]}">${letters[19]}</button><button class="vk-key" data-key="${letters[20]}">${letters[20]}</button><button class="vk-key" data-key="${letters[21]}">${letters[21]}</button><button class="vk-key" data-key="${letters[22]}">${letters[22]}</button><button class="vk-key" data-key="${letters[23]}">${letters[23]}</button><button class="vk-key" data-key="${letters[24]}">${letters[24]}</button><button class="vk-key" data-key="${letters[25]}">${letters[25]}</button>
            <button class="vk-key special vk-backspace" data-key="Backspace" title="Backspace">⌫</button>
          </div>
          <div class="vk-row vk-row-4">
            <button class="vk-key special vk-mode" data-key="?123">?123</button>
            <button class="vk-key vk-comma" data-key=",">,</button>
            <button class="vk-key space" data-key=" ">Space</button>
            <button class="vk-key vk-dot" data-key=".">.</button>
            <button class="vk-key special vk-enter" data-key="Enter">↵</button>
          </div>
        `;
      }
    }

    function getVirtualKeyboard() {
      let vk = document.getElementById('virtual-keyboard-container');
      if (!vk) {
        vk = document.createElement('div');
        vk.id = 'virtual-keyboard-container';
        vk.style.display = 'none';
        document.body.appendChild(vk);
      }
      renderKeyboardKeys();
      return vk;
    }
    window.getVirtualKeyboard = getVirtualKeyboard;

    let _lastSessionCheckTime = 0;
    async function syncLiveSessionModality(force = false) {
      const now = Date.now();
      // Throttle live check to at most once every 2 seconds for high responsiveness & low egress
      if (!force && (now - _lastSessionCheckTime < 2000)) return;
      _lastSessionCheckTime = now;
      try {
        const sb = await getSupabase();
        if (!sb || !testId) return;
        const { data } = await sb.from('tests')
          .select('payload, answer_type')
          .eq('id', testId)
          .single();
        if (data && data.payload) {
          if (!testData) testData = {};
          if (!testData.payload) testData.payload = {};
          if (data.payload.test_session) testData.payload.test_session = data.payload.test_session;
          if (data.payload.remedial_session) testData.payload.remedial_session = data.payload.remedial_session;
          if (data.answer_type) testData.answer_type = data.answer_type;
        }
      } catch (_) {}
    }
    window.syncLiveSessionModality = syncLiveSessionModality;

    // —— 3-Phase Cumulative Session Timer & Splash Helpers (Warm-up 3m -> Core 50m -> Bonus 2m) ——
    window._seenPhaseSplashes = window._seenPhaseSplashes || new Set();
    window._phaseRemainingMs = window._phaseRemainingMs || {};
    function formatHhMmSsMs(totalMs) {
      const safeMs = Math.max(0, Math.floor(totalMs));
      const totalSec = Math.floor(safeMs / 1000);
      const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
      const ss = String(totalSec % 60).padStart(2, '0');
      const cs = String(Math.floor((safeMs % 1000) / 10)).padStart(2, '0');
      return `${hh}:${mm}:${ss}:${cs}`;
    }
    function clearPerQuestionTimer() {
      if (window._perQuestionInterval) {
        clearInterval(window._perQuestionInterval);
        window._perQuestionInterval = null;
      }
    }
    function startCumulativePhaseTimer(phaseKey, totalSeconds, onExpire, opts = {}) {
      if (!opts?.forceRestart && window._activePhaseKey === phaseKey && window._perQuestionInterval) {
        return;
      }
      clearPerQuestionTimer();
      window._activePhaseKey = phaseKey;
      window._activePhaseOnExpire = onExpire;
      const totalMs = Math.max(1000, Number(totalSeconds || 60) * 1000);
      if (opts?.forceRestart || typeof window._phaseRemainingMs[phaseKey] !== 'number') {
        window._phaseRemainingMs[phaseKey] = totalMs;
      }
      const endAt = Date.now() + window._phaseRemainingMs[phaseKey];
      const timerEl = document.getElementById('timer-display');
      const timerBox = document.getElementById('test-timer');
      const paint = () => {
        if (!timerEl) return;
        const remMs = Math.max(0, window._phaseRemainingMs[phaseKey]);
        timerEl.textContent = formatHhMmSsMs(remMs);
        timerEl.style.color = '';
        if (timerBox) {
          const pct = totalMs > 0 ? (remMs / totalMs) : 1;
          timerBox.classList.remove('timer-green', 'timer-yellow', 'timer-red', 'warning', 'critical');
          if (pct <= 0.20) {
            timerBox.classList.add('timer-red');
          } else if (pct <= 0.50) {
            timerBox.classList.add('timer-yellow');
          } else {
            timerBox.classList.add('timer-green');
          }
        }
      };
      paint();
      window._perQuestionInterval = setInterval(() => {
        if (!isTestActive) { clearPerQuestionTimer(); return; }
        window._phaseRemainingMs[phaseKey] = Math.max(0, endAt - Date.now());
        paint();
        if (window._phaseRemainingMs[phaseKey] <= 0) {
          clearPerQuestionTimer();
          if (typeof onExpire === 'function') onExpire();
        }
      }, 50);
    }
    function showPhaseSplash(phaseKey, headline, subtitle, btnLabel, accentColor, onStart) {
      if (window._seenPhaseSplashes.has(phaseKey)) {
        if (typeof onStart === 'function') onStart();
        return;
      }
      window._seenPhaseSplashes.add(phaseKey);
      clearPerQuestionTimer();
      const existing = document.getElementById('tc-phase-splash-overlay');
      if (existing) existing.remove();
      const ov = document.createElement('div');
      ov.id = 'tc-phase-splash-overlay';
      ov.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(6,10,20,0.94); backdrop-filter: none; display:flex; align-items:center; justify-content:center; padding:20px;';
      ov.innerHTML = `
        <div style="width:100%; max-width:360px; background:linear-gradient(180deg, rgba(20,32,58,0.95) 0%, rgba(10,16,30,0.98) 100%); border:1.5px solid ${accentColor}; border-radius:16px; padding:20px 20px; text-align:center; display:flex; flex-direction:column; gap:10px; box-shadow:0 20px 60px rgba(0,0,0,0.6);">
          <div style="font-size:28px; font-weight:var(--fw-strong); letter-spacing:0.04em; color:${accentColor}; line-height:1.15;">${headline}</div>
          <div style="font-size:14px; font-weight:var(--fw-strong); color:#cbd5e1; line-height:1.4;">${subtitle}</div>
          <button type="button" id="tc-phase-splash-btn" style="margin-top:6px; height:40px; border-radius:10px; border:none; background:${accentColor}; color:#090d16; font-size: 16px; font-weight:var(--fw-strong); cursor:pointer;">${btnLabel}</button>
        </div>
      `;
      document.body.appendChild(ov);
      ov.querySelector('#tc-phase-splash-btn').onclick = () => {
        ov.remove();
        if (typeof onStart === 'function') onStart();
      };
    }

    // —— Phase Gating Helper (3 Live Warm-Up -> 100 Shuffled Topic -> 2 Bonus Round) ——
    function isWarmupAnswerCorrect(row, rawAns) {
      const ans = String(rawAns || '').trim().toLowerCase();
      if (!ans) return false;
      const snap = typeof row?.question_snapshot === 'string'
        ? (() => { try { return JSON.parse(row.question_snapshot); } catch(_) { return {}; } })()
        : (row?.question_snapshot || {});
      const acc = snap?.accepted_answers || snap?.accepted_answers_snapshot || row?.accepted_answers_snapshot || row?.accepted_answers;
      const list = Array.isArray(acc)
        ? acc
        : String(acc || snap?.correct_answer || row?.correct_answer_snapshot || row?.correct_answer || '').split(/[;|]/);
      return list.map(x => String(x || '').trim().toLowerCase()).filter(Boolean).includes(ans);
    }

    function getLiveGateBlockIdx(targetIdx) {
      if (window._warmupTimerExpired) return -1;
      if (!Array.isArray(answerRows) || answerRows.length === 0) return -1;
      const getDyn = (r) => {
        const s = typeof r?.question_snapshot === 'string' ? (() => { try { return JSON.parse(r.question_snapshot); } catch(_) { return {}; } })() : (r?.question_snapshot || {});
        return String(s?.dynamic_type || r?.dynamic_type || '').toLowerCase();
      };
      const liveIndices = [];
      answerRows.forEach((r, i) => {
        if (['live_time', 'live_day', 'live_date'].includes(getDyn(r))) liveIndices.push(i);
      });
      if (liveIndices.length === 0) return -1;
      const maxLiveIdx = Math.max(...liveIndices);
      if (targetIdx <= maxLiveIdx) return -1;
      const firstUnansweredLive = liveIndices.find(i => !String(answeredMap[answerRows[i].id] || '').trim());
      if (firstUnansweredLive !== undefined) return { idx: firstUnansweredLive, reason: 'unanswered' };
      const firstWrongLive = liveIndices.find(i => !isWarmupAnswerCorrect(answerRows[i], answeredMap[answerRows[i].id]));
      if (firstWrongLive !== undefined) return { idx: firstWrongLive, reason: 'wrong' };
      return -1;
    }

    function fitQuestionPromptText(questionBox) {
      if (!questionBox) return;
      const textEl = questionBox.querySelector('.speech-question-text');
      if (!textEl) return;
      const scale = [20, 16, 14, 12];
      const len = (textEl.textContent || '').trim().length;
      let idx = len > 140 ? 2 : (len > 70 ? 1 : 0);
      textEl.style.fontSize = `${scale[idx]}px`;
      requestAnimationFrame(() => {
        if (!questionBox.isConnected) return;
        while (idx < scale.length - 1 && questionBox.clientHeight > 0 && questionBox.scrollHeight > questionBox.clientHeight + 2) {
          idx += 1;
          textEl.style.fontSize = `${scale[idx]}px`;
        }
      });
    }

    function fitAnswerBoxText(textEl, containerEl, scale = [20, 16, 14, 12]) {
      if (!textEl || !containerEl) return;
      const len = (textEl.value !== undefined ? textEl.value : textEl.textContent || '').trim().length;
      let idx = len > 160 ? Math.min(2, scale.length - 1) : (len > 80 ? Math.min(1, scale.length - 1) : 0);
      textEl.style.fontSize = `${scale[idx]}px`;
      requestAnimationFrame(() => {
        if (!textEl.isConnected || !containerEl.isConnected) return;
        while (idx < scale.length - 1 && containerEl.clientHeight > 0 && (containerEl.scrollHeight > containerEl.clientHeight + 2 || (textEl.scrollHeight > textEl.clientHeight + 2 && textEl.clientHeight > 0))) {
          idx += 1;
          textEl.style.fontSize = `${scale[idx]}px`;
        }
      });
    }

    // —— Render Question ——
    function renderQuestion(idx) {
      const blockedLive = getLiveGateBlockIdx(idx);
      if (blockedLive !== -1) {
        showToast(
          blockedLive.reason === 'wrong'
            ? 'Warm-Up answer is still incorrect! Fix all 3 Warm-Up answers before starting the 100 Core Questions.'
            : 'Answer all 3 Warm-Up questions first before starting the 100 Core Questions.',
          'warning'
        );
        idx = blockedLive.idx;
      }
      abortActiveSpeechSession();
      cancelMcAutoAdvance();
      currentIndex = idx;
      if (attemptData?.id) {
        try { sessionStorage.setItem(`topscore_qidx_${attemptData.id}`, String(idx)); } catch (_) {}
      }
      let row = answerRows[idx];
      if (!row && allAnswerRows && allAnswerRows.length > 0) {
        answerRows = allAnswerRows;
        row = answerRows[idx] || answerRows[0];
        currentIndex = 0;
      }
      if (!row) {
        const main = document.getElementById('test-main');
        if (main) {
          main.innerHTML = `
            <div class="question-card text-center" style="padding:2.5rem 1.5rem;text-align:center;width:100%;max-width:380px;margin:auto;">
              <div style="margin-bottom:1rem; color:var(--grade-c);">${getSvgIcon('alert-triangle', 40)}</div>
              <h3 style="font-size:16px;font-weight:var(--fw-strong);margin-bottom:0.75rem;">Question Unavailable</h3>
              <p class="text-muted" style="font-size:12px;margin-bottom:1.5rem;">Could not load question item. Please return to dashboard or retry.</p>
              <button class="btn btn-primary" onclick="window.location.href=window._scopedLobbyUrl||'lobby.html'">Return to Dashboard</button>
            </div>
          `;
        }
        return;
      }

      // Pacing Assistance (Anti-Timeout Guard):
      // If student remains stuck on an unanswered question for > 45s, gently advise skipping.
      if (window._questionPacingTimer) clearTimeout(window._questionPacingTimer);
      const isCurrentlyUnanswered = !hasAnswer(answeredMap[row.id]);
      if (isCurrentlyUnanswered && isTestActive) {
        window._questionPacingTimer = setTimeout(() => {
          if (currentIndex === idx && !hasAnswer(answeredMap[row.id]) && isTestActive) {
            showToast('Stuck? Tap Next to skip and return later before time runs out!', 'info', 6000);
          }
        }, 45000);
      }

      let snap = row.question_snapshot;
      if (typeof snap === 'string') {
        try { snap = JSON.parse(snap); } catch { snap = { question_text: snap, answer_type: 'spoken' }; }
      }
      const activeSess2778 = resolveActiveTestSession(testData, session?.student_id || session?.id);
      const sessAnsweringMode = activeSess2778?.answering_mode;
      const sessModes = activeSess2778?.answering_modes;
      const isPhraseRow = (row?.category || snap?.category || '').toLowerCase() === 'phrases' ||
                          /phrase/i.test(row?.topics?.name || snap?.topic || '') ||
                          /phrase/i.test(snap?.section_label || '') ||
                          snap?.test_section === 'phrases' ||
                          snap?.section_id === 'phrases' ||
                          (typeof requestedSection !== 'undefined' && requestedSection === 'phrases') ||
                          (testsections && testsections[currentSectionIndex]?.id === 'phrases') ||
                          ['expression', 'idiom', 'proverb', 'phrase'].includes((snap?.word_type || row?.question_type_snapshot || '').toLowerCase()) ||
                          ((testData?.test_subtype || testData?.shell_code || '').toUpperCase().includes('PHRASE'));
      const sessTargetMode = isPhraseRow ? (sessModes?.phrases || sessAnsweringMode) : (sessModes?.words || sessAnsweringMode);
      const remCfgMode = isStrictRemedialMode()
        ? (isPhraseRow ? testData?.remedial_config?.phrasesRemedialAnswer : testData?.remedial_config?.wordsRemedialAnswer)
        : null;
      const effectiveSessMode = (sessTargetMode && sessTargetMode !== 'mixed')
        ? sessTargetMode
        : ((remCfgMode && remCfgMode !== 'mixed') ? remCfgMode : null);

      let answerType = effectiveSessMode || snap?.answer_type || row?.answer_type || testData?.answer_type || testData?.payload?.answer_type || 'spoken';

      if (testData?.answer_type === 'written' || (testData?.shell_code && testData.shell_code.endsWith('-WORDS-EXAM')) || (testData?.title && testData.title.toUpperCase().includes('WORDS EXAM'))) {
        answerType = effectiveSessMode || ((sessTargetMode === 'mixed' || remCfgMode === 'mixed') ? (snap?.answer_type || row?.answer_type || 'written') : 'written');
      }
      const isMonologueOverride = String(
        testData?.payload?.test_session?.answering_mode ||
        (new URLSearchParams(window.location.search).get('monologue') === '1' ? 'monologue' : '')
      ).toLowerCase() === 'monologue';
      if (testData?.answer_type === 'description' || testData?.module === 'description' || testData?.module_type === 'POINT_AND_SPEAK' || snap?.module === 'description' || snap?.answer_type === 'description' || (testData?.title && testData.title.includes('Tell Me What You See'))) {
        answerType = 'description';
      } else if (isMonologueOverride || testData?.answer_type === 'monologue' || testData?.module === 'monologue' || testData?.module_type === 'STORYTELLING' || snap?.module === 'monologue' || snap?.answer_type === 'monologue') {
        answerType = 'monologue';
      } else if (isSelectionExam(testData)) {
        answerType = 'selection';
      } else if (isStrictRemedialMode() && isRecognitionVocabTest(testData) && effectiveSessMode) {
        // Vocabulary remedial respects configured answering mode (spoken, recognition/selection/multiple_choice, or written).
        answerType = effectiveSessMode;
      }
      const questionText = snap?.question_text || snap?.questionText || snap?.question || snap?.text || snap?.soal || snap?.indonesia || row.question_text_snapshot || (typeof row.question_snapshot === 'string' ? row.question_snapshot : '') || 'Question text unavailable';
      // Extract Theme (Name + Code), Topic, Category, and Type for 4 corners
      const THEME_NAMES = {
        'A': 'Workplace',
        'B': 'Tourism',
        'C': 'CCU',
        'D': 'High-Frequency',
        'TH1': 'Theme 1',
        'TH2': 'Theme 2',
        'TH3': 'Theme 3'
      };

      let themeCode = snap?.theme_code || snap?.metadata?.theme_code || row?.theme_code_snapshot || testData?.payload?.theme_code || '';
      let themeName = snap?.theme || snap?.metadata?.theme || row?.theme_snapshot || '';

      if (themeName && themeName.length === 1 && /[A-Za-z]/.test(themeName)) {
        if (!themeCode) themeCode = themeName.toUpperCase();
        themeName = '';
      } else if (/^theme\s+([A-Za-z0-9]+)$/i.test(themeName)) {
        const m = themeName.match(/^theme\s+([A-Za-z0-9]+)$/i);
        if (!themeCode) themeCode = m[1].toUpperCase();
        themeName = '';
      }

      if (!themeCode && testData?.title) {
        const matchTheme = testData.title.match(/Theme\s+([A-D0-9]+)/i) || testData.title.match(/Vocabulary\s+([A-D0-9]+)/i);
        if (matchTheme) themeCode = (matchTheme[1] || matchTheme[2]).toUpperCase();
      }

      if (!themeName && themeCode && THEME_NAMES[themeCode.toUpperCase()]) {
        themeName = THEME_NAMES[themeCode.toUpperCase()];
      }

      if (!themeName && testData?.title) {
        if (/Workplace/i.test(testData.title)) { themeName = 'Workplace'; if (!themeCode) themeCode = 'A'; }
        else if (/Tourism/i.test(testData.title)) { themeName = 'Tourism'; if (!themeCode) themeCode = 'B'; }
        else if (/CCU/i.test(testData.title)) { themeName = 'CCU'; if (!themeCode) themeCode = 'C'; }
        else if (/High-Frequency/i.test(testData.title)) { themeName = 'High-Frequency'; if (!themeCode) themeCode = 'D'; }
      }

      let displayTheme = themeName || (themeCode ? ('Theme ' + themeCode) : 'General');
      if (themeName) {
        displayTheme = `${themeName}`;
      }
      displayTheme = displayTheme.replace(/\bEESSENTIALS\b/gi, "ESSENTIALS");

      let displayTopic = snap?.topic || snap?.metadata?.topic || row?.topic_snapshot || '';
      if (!displayTopic && testData?.title) {
        const parts = testData.title.split('-');
        if (parts.length > 1) displayTopic = parts.slice(1).join('-').trim();
      }
      if (!displayTopic) displayTopic = 'Vocabulary Mastery';

      let displayType = snap?.word_type || snap?.metadata?.word_type || snap?.metadata?.type || snap?.type || row?.word_type_snapshot || snap?.question_type || row?.question_type_snapshot || '';
      if (!displayType) {
        const cat = testData?.payload?.category || '';
        if (cat === 'phrases' || testData?.title?.toLowerCase().includes('phrase')) displayType = 'Phrase';
        else displayType = 'Word';
      }

      let displayCategory = snap?.category || snap?.metadata?.category || row?.category_snapshot || testData?.payload?.category || '';
      if (!displayCategory) {
        const sub = (testData?.test_subtype || testData?.shell_code || testData?.test_type || '').toUpperCase();
        if (sub.includes('PHRASE')) displayCategory = 'phrases';
        else if (sub.includes('VOCAB') || sub.includes('WORD')) displayCategory = 'words';
      }
      if (!displayCategory && testData?.title) {
        if (/phrase/i.test(testData.title)) displayCategory = 'phrases';
        else if (/word|vocab/i.test(testData.title)) displayCategory = 'words';
      }
      if (!displayCategory && displayType) {
        const isPhrase = ['expression', 'idiom', 'proverb', 'phrase'].includes(displayType.toLowerCase());
        displayCategory = isPhrase ? 'phrases' : 'words';
      }
      if (snap?.section_label) {
        displayCategory = snap.section_label;
      } else if (snap?.test_section === 'phrases') {
        displayCategory = 'Part 2: Phrases';
      } else if (snap?.test_section === 'words') {
        displayCategory = 'Part 1: Words';
      } else if (displayCategory.toLowerCase() === 'phrases') displayCategory = 'Phrases';
      else if (displayCategory.toLowerCase() === 'words' || displayCategory.toLowerCase() === 'vocab') displayCategory = 'Words';
      else if (displayCategory) displayCategory = displayCategory.charAt(0).toUpperCase() + displayCategory.slice(1);
      else displayCategory = 'Vocabulary';

      // Basic English Metadata Override (4-corner labels: Basic English | Selection/Description | Topic | Sub-topic)
      const isBasicEnglishTest =
        String(testData?.shell_code || '').toUpperCase().includes('1BSC') ||
        String(testData?.test_subtype || '').toUpperCase().includes('BASIC_ENGLISH') ||
        /basic\s*english/i.test(testData?.title || '');
      if (isBasicEnglishTest) {
        const isBonus = Boolean(snap?.is_bonus_round || row?.is_bonus_round || snap?.dynamic_type === 'bonus_round');
        displayTheme = isBonus ? 'Bonus Round' : 'Basic English';
        displayCategory = answerType === 'description' ? 'Description' : 'Selection';
        displayTopic = snap?.topic || row?.topic_snapshot || 'General';
        displayType = snap?.word_type || row?.word_type_snapshot || (answerType === 'description' ? 'Point & Speak' : 'MCQ');
      } else if (answerType === 'monologue') {
        displayTheme = snap?.theme || testData?.payload?.theme || 'Storytelling';
        displayCategory = 'Monologue';
        displayTopic = snap?.topic || row?.topic_snapshot || testData?.payload?.topic || 'Guided Practice';
        displayType = snap?.stage_label || snap?.word_type || row?.word_type_snapshot || `Step ${idx + 1} of ${allAnswerRows.length}`;
      }

      const savedAnswer = answeredMap[row.id] || '';

      // CRITICAL FIX: Safely park virtual keyboard in document.body BEFORE clearing main,
      // preventing it from being destroyed when main.innerHTML = '' runs.
      const vk = getVirtualKeyboard();
      if (vk) {
        vk.style.display = 'none';
        if (vk.parentElement && vk.parentElement !== document.body) {
          document.body.appendChild(vk);
        }
      }

      // Safely park .bottom-nav-bar back into .test-bottom-container BEFORE clearing main
      const fixedBottomArea = document.getElementById('fixed-bottom-area');
      const bottomContainer = fixedBottomArea?.querySelector('.test-bottom-container');
      const parkedBottomBar = document.querySelector('.bottom-nav-bar');
      if (parkedBottomBar && bottomContainer && parkedBottomBar.parentElement !== bottomContainer) {
        parkedBottomBar.style.removeProperty('margin');
        bottomContainer.appendChild(parkedBottomBar);
      }
      if (fixedBottomArea) {
        fixedBottomArea.style.removeProperty('display');
      }

      const main = document.getElementById('test-main');
      if (fixedBottomArea && main && main.contains(fixedBottomArea)) {
        const footerAnchor = document.getElementById('bottom-app-banner');
        if (footerAnchor && footerAnchor.parentElement === document.body) {
          document.body.insertBefore(fixedBottomArea, footerAnchor);
        } else {
          document.body.appendChild(fixedBottomArea);
        }
      }
      main.innerHTML = '';
      main.className = 'test-main-content notranslate flex-1 flex flex-col items-center min-h-0 w-full mx-auto';
      main.setAttribute('translate', 'no');
      main.style.cssText = 'flex:1; display:flex; flex-direction:column; justify-content:flex-start; align-items:center; min-height:100%; height:100%; max-height:100%; overflow:hidden; width:100% !important; max-width:440px !important; margin:0 auto !important; padding:0 0 10px 0; box-sizing:border-box; gap:10px;';

      // Preemptive translation check on question change
      const activeTrans = checkTranslationArtifacts();
      if (activeTrans) {
        handleTranslationDetected(activeTrans);
      }

      let answerArea, controlArea;
      const isWritten = (answerType === 'written');

      if (answerType === 'description') {
        // Description Mode: Strict 3 Equal-Sized Cards (Camera -> Answer Display -> Speech/Mic)
        main.style.cssText = 'flex:1; display:flex; flex-direction:column; justify-content:space-between; align-items:center; min-height:100%; height:100%; max-height:100%; overflow:hidden; width:100% !important; max-width:440px !important; margin:0 auto !important; padding:0; box-sizing:border-box; gap:10px;';
        renderDescription(main, row, savedAnswer, snap, idx);
      } else if (isWritten) {
        // 1. Metadata Grid (Unified height: Flex 1) — rendered ABOVE question box for context-first reading

        const metadataTable = document.createElement('div');
        metadataTable.className = 'w-full metadata-grid metadata-table notranslate';
        metadataTable.setAttribute('translate', 'no');
        metadataTable.style.cssText = 'width:100% !important; max-width:440px !important; flex:1 1 0 !important; min-height:30px !important; max-height:40px !important; display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:3px; align-items:center; box-sizing:border-box; margin:0 auto !important;';
        metadataTable.innerHTML = `
          <!-- Row 1 Left: Theme name only -->
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--primary-tactical); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayTheme)}">${escapeHtml(displayTheme)}</span>
          </div>
          <!-- Row 1 Right: Category name only -->
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--grade-a); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayCategory)}">${escapeHtml(displayCategory)}</span>
          </div>
          <!-- Row 2 Left: Topic name only -->
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--clr-text-1); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayTopic)}">${escapeHtml(displayTopic)}</span>
          </div>
          <!-- Row 2 Right: Type name only -->
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--clr-text-2); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayType)}">${escapeHtml(displayType)}</span>
          </div>
        `;
        main.appendChild(metadataTable);

        // 2. Question Box (Unified Adaptive Specification: Flex 3)
        const questionBox = document.createElement('div');
        questionBox.id = 'question-box-prompt';
        questionBox.className = 'w-full flex flex-col question-box-prompt notranslate';
        questionBox.setAttribute('translate', 'no');
        questionBox.style.cssText = 'width:100% !important; max-width:440px !important; flex:3 1 0 !important; min-height:60px !important; display:flex; flex-direction:column; align-items:center; justify-content:flex-start; text-align:center; overflow-y:auto; overflow-x:hidden; -webkit-overflow-scrolling:touch; box-sizing:border-box; padding:6px 10px; background:#cccccc !important; border:1.5px solid #e2e8f0 !important; border-radius:14px; box-shadow:0 4px 20px rgba(0, 0, 0, 0.12) !important; margin:0 auto !important;';
        questionBox.innerHTML = `
          <div class="speech-question-text notranslate" translate="no" style="font-size:20px; font-weight:var(--fw-strong); color:#000000 !important; text-align:center; line-height:1.25; font-family:'Inter',sans-serif; width:100%; word-break:break-word; margin:auto 0; display:flex; align-items:center; justify-content:center; text-shadow:none !important;">
            ${escapeHtml(questionText)}
          </div>
        `;
        main.appendChild(questionBox);
        fitQuestionPromptText(questionBox);

        // Place Flag / Progress / Arrow bar directly below the question box
        if (parkedBottomBar) {
          parkedBottomBar.style.display = 'flex';
          parkedBottomBar.style.setProperty('margin', '0 auto', 'important');
          main.appendChild(parkedBottomBar);
        }
        if (fixedBottomArea) {
          fixedBottomArea.style.setProperty('display', 'none', 'important');
        }

        // 3. Answer Box (Flex 3: Matches questionBox 1:1)
        answerArea = document.createElement('div');
        answerArea.id = 'answer-container-written';
        answerArea.className = 'w-full flex flex-col justify-center items-center notranslate';
        answerArea.setAttribute('translate', 'no');
        answerArea.style.cssText = 'width:100% !important; max-width:440px !important; flex:3 1 0 !important; min-height:60px !important; display:flex; flex-direction:column; justify-content:center; align-items:center; overflow-y:auto; box-sizing:border-box; padding:6px 10px; background:#cccccc !important; border:1.5px solid #e2e8f0 !important; border-radius:12px; box-shadow:0 4px 20px rgba(0, 0, 0, 0.12) !important; position:relative; margin:0 auto !important;';
        main.appendChild(answerArea);

        // 4. Virtual Keyboard Container (Intrinsic height driven by key height + 10px row gap in test.css)
        if (vk) {
          vk.style.cssText = '';
          vk.style.display = 'flex';
          main.appendChild(vk);
          controlArea = vk;
        }

        renderWritten(answerArea, controlArea, row, savedAnswer, snap, vk);
      } else {
        // 1. Metadata Grid (Unified height: Flex 1) — rendered ABOVE question box for context-first reading
        const metadataTable = document.createElement('div');
        metadataTable.className = 'w-full metadata-grid metadata-table notranslate';
        metadataTable.setAttribute('translate', 'no');
        metadataTable.style.cssText = 'width:100% !important; max-width:440px !important; flex:1 1 0 !important; min-height:30px !important; max-height:40px !important; display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; gap:3px; align-items:center; box-sizing:border-box; margin:0 auto !important;';
        metadataTable.innerHTML = `
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--primary-tactical); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayTheme)}">${escapeHtml(displayTheme)}</span>
          </div>
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--grade-a); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayCategory)}">${escapeHtml(displayCategory)}</span>
          </div>
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--clr-text-1); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayTopic)}">${escapeHtml(displayTopic)}</span>
          </div>
          <div style="height:100%; min-height:100%; max-height:100%; display:flex; align-items:center; justify-content:center; padding:0 8px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:6px; box-sizing:border-box;">
            <span style="color:var(--clr-text-2); font-size:12px; font-weight:var(--fw-strong); overflow:hidden; white-space:nowrap; width:100%; text-align:center;" title="${escapeHtml(displayType)}">${escapeHtml(displayType)}</span>
          </div>
        `;
        if (answerType === 'monologue') {
          main.classList.add('monologue-mode');
          if (parkedBottomBar) parkedBottomBar.style.setProperty('display', 'none', 'important');
          if (fixedBottomArea) fixedBottomArea.style.setProperty('display', 'none', 'important');

          const monoTableWrap = document.createElement('div');
          monoTableWrap.id = 'monologue-questions-list';
          monoTableWrap.className = 'w-full notranslate';
          monoTableWrap.setAttribute('translate', 'no');
          monoTableWrap.style.cssText = 'width:100% !important; max-width:440px !important; flex:1 1 0 !important; min-height:0 !important; overflow-y:auto; overflow-x:hidden; -webkit-overflow-scrolling:touch; margin:0 auto !important; border:none; border-radius:10px; background:#eeeeee; box-sizing:border-box; display:flex; flex-direction:column;';

          // Find highest unlocked index: first unanswered question index (or last if all answered)
          const firstUnansweredIdx = answerRows.findIndex(q => !((answeredMap[q.id] || '').trim()));
          const maxUnlockedIdx = firstUnansweredIdx === -1 ? answerRows.length - 1 : firstUnansweredIdx;
          const activeMonoIdx = (!window._monoReRecordMode && (answeredMap[answerRows[idx]?.id] || '').trim() && firstUnansweredIdx !== -1) ? firstUnansweredIdx : idx;

          const tbl = document.createElement('table');
          tbl.style.cssText = 'width:100%; height:100%; border-collapse:collapse; table-layout:fixed; background:#cccccc;';
          tbl.innerHTML = `
            <style>
              @keyframes monoRecPulse {
                0%, 100% { transform: scale(0.9); opacity: 0.75; box-shadow: 0 0 0 0 rgba(239,68,68,0.55); }
                50% { transform: scale(1.18); opacity: 1; box-shadow: 0 0 0 5px rgba(239,68,68,0); }
              }
              .mono-rec-dot {
                display: inline-block;
                width: 10px;
                height: 10px;
                border-radius: 50%;
                background: #ef4444;
                animation: monoRecPulse 1.1s ease-in-out infinite;
              }
            </style>
            <thead>
              <tr style="background:var(--hdr-dark, #111111) !important; border-bottom:1px solid var(--clr-border-subtle); height:40px; min-height:40px; max-height:40px;">
                <th style="width:40px; text-align:center; font-size:12px; font-weight:var(--fw-strong); color:#ffffff !important; letter-spacing:0.3px; padding:0; border-right:1px solid rgba(255,255,255,0.16); vertical-align:middle;">NO</th>
                <th style="text-align:left; font-size:12px; font-weight:var(--fw-strong); color:#ffffff !important; letter-spacing:0.3px; padding:0 10px; border-right:1px solid rgba(255,255,255,0.16); vertical-align:middle;">QUESTIONS</th>
                <th style="width:60px; text-align:center; font-size:12px; font-weight:var(--fw-strong); color:#ffffff !important; letter-spacing:0.3px; padding:0 4px; vertical-align:middle;">STATUS</th>
              </tr>
            </thead>
          `;
          const tbody = document.createElement('tbody');

          answerRows.forEach((qItem, qIdx) => {
            const qSnap = qItem.question_snapshot || {};
            const qPrompt = qSnap.question_text || qSnap.questionText || qSnap.question || qSnap.text || qSnap.prompt || qSnap.title || `Question ${qIdx + 1}`;
            const hasAns = Boolean((answeredMap[qItem.id] || '').trim());
            const isAllDoneReady = firstUnansweredIdx === -1 && !window._monoReRecordMode;
            const isSelected = !isAllDoneReady && qIdx === activeMonoIdx;
            const isLocked = !hasAns && qIdx > maxUnlockedIdx;

            const tr = document.createElement('tr');
            tr.dataset.monoIdx = String(qIdx);
            tr.dataset.monoId = qItem.id;

            let rowBg = 'var(--clr-surface-2)';
            let rowText = 'var(--clr-text-3)';
            let noColor = 'var(--clr-text-3)';
            let statusHtml = `<span style="display:inline-flex; align-items:center; justify-content:center;" title="Locked"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--grade-c)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg></span>`;

            if (hasAns && !isSelected) {
              rowBg = 'rgba(var(--grade-a-rgb), 0.14)';
              rowText = 'var(--clr-text-1)';
              noColor = 'var(--clr-text-1)';
              const rawAnsStr = (answeredMap[qItem.id] || '').trim();
              const isPendingTx = Boolean(window._monologuePendingTranscriptions?.has(qItem.id));
              const isRawPlaceholder = /^\[Audio Recorded[^\]]*\]$/i.test(rawAnsStr);
              if (isPendingTx) {
                statusHtml = `<span style="color:var(--clr-accent, #0369a1); font-size:14px; font-weight:var(--fw-strong);" title="Transcribing audio...">⏳</span>`;
              } else if (isRawPlaceholder) {
                statusHtml = `<span style="color:var(--grade-c); font-size:16px; font-weight:var(--fw-strong);" title="Audio pending transcription — tap to re-record">⚠</span>`;
              } else {
                statusHtml = `<span style="color:var(--grade-a); font-size:16px; font-weight:var(--fw-strong);" title="Answered">✔</span>`;
              }
            } else if (isSelected) {
              rowBg = 'var(--clr-surface-1)';
              rowText = 'var(--clr-text-1)';
              noColor = 'var(--clr-accent, #0369a1)';
              statusHtml = `<span class="mono-rec-dot" title="Active / Recording"></span>`;
            }

            tr.style.cssText = `background:${rowBg}; border-bottom:${isSelected ? '2px solid var(--clr-accent, #38bdf8)' : '1px solid var(--clr-border-subtle)'}; ${isSelected ? 'outline:2px solid var(--clr-accent, #38bdf8); outline-offset:-2px;' : ''} cursor:${isLocked ? 'not-allowed' : 'pointer'}; transition:background 0.15s ease;`;
            tr.innerHTML = `
              <td style="text-align:center; font-size:12px; font-weight:var(--fw-strong); color:${noColor}; padding:5px 2px; vertical-align:middle; border-right:1px solid var(--clr-border-subtle);">${qIdx + 1}</td>
              <td style="text-align:left; font-size:12px; font-weight:${isSelected ? 'var(--fw-strong)' : 'var(--fw-body)'}; color:${rowText}; line-height:1.25; padding:5px 8px; vertical-align:middle; white-space:normal; word-break:break-word; border-right:1px solid var(--clr-border-subtle);">${escapeHtml(qPrompt)}</td>
              <td id="mono-row-status-${qItem.id}" style="text-align:center; padding:4px; vertical-align:middle;">${statusHtml}</td>
            `;
            tr.addEventListener('click', () => {
              if (window._isSpeechRecognitionEngaged || isLocked) return;
              window._monoReRecordMode = true;
              renderQuestion(qIdx);
            });
            tbody.appendChild(tr);
          });
          tbl.appendChild(tbody);
          monoTableWrap.appendChild(tbl);
          main.appendChild(monoTableWrap);

          // Keep answerArea detached in memory so renderMonologue's internal DOM updates don't render the big white box
          answerArea = document.createElement('div');
          answerArea.id = 'speech-answer-container';

          controlArea = document.createElement('div');
          controlArea.id = 'speech-control-container';
          controlArea.className = 'w-full flex flex-row items-center justify-center speech-mic-panel';
          controlArea.style.cssText = 'width:100% !important; max-width:440px !important; flex:0 0 auto !important; height:60px !important; min-height:60px !important; max-height:60px !important; margin:0 auto !important; padding:0; display:flex; flex-direction:row; align-items:center; justify-content:center; gap:10px; background:transparent; border:none; box-shadow:none; box-sizing:border-box; position:relative;';
          main.appendChild(controlArea);

          const activeMonoRow = answerRows[activeMonoIdx] || row;
          const activeMonoSaved = answeredMap[activeMonoRow.id] || '';
          const activeMonoSnap = activeMonoRow.question_snapshot || snap;

          if (firstUnansweredIdx === -1 && !window._monoReRecordMode) {
            const monoSubmitBtn = document.createElement('button');
            monoSubmitBtn.type = 'button';
            monoSubmitBtn.id = 'mono-submit-btn';
            monoSubmitBtn.textContent = '✔ Submit Test';
            monoSubmitBtn.style.cssText = 'width:100%; height:50px; min-height:50px; max-height:50px; border:none; border-radius:12px; background:linear-gradient(135deg, #0369a1, #38bdf8); color:#cccccc; font-size:16px; font-weight:var(--fw-strong); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 14px rgba(3, 105, 161,0.35);';
            monoSubmitBtn.addEventListener('click', () => {
              if (window._isSpeechRecognitionEngaged) return;
              monoSubmitBtn.disabled = true;
              monoSubmitBtn.textContent = 'Submitting...';
              saveCurrentAnswer();
              const confirmBtn = document.getElementById('confirm-submit-btn');
              if (confirmBtn) confirmBtn.click();
              else openSubmitModal();
            });
            controlArea.appendChild(monoSubmitBtn);
          } else {
            renderMonologue(answerArea, controlArea, activeMonoRow, activeMonoSaved, activeMonoSnap, activeMonoIdx);
          }
        } else {
        main.appendChild(metadataTable);

        // 2. Question Box (Unified Adaptive Specification: Flex 3)
        const questionBox = document.createElement('div');
        questionBox.id = 'question-box-prompt';
        questionBox.className = 'w-full flex flex-col question-box-prompt notranslate';
        questionBox.setAttribute('translate', 'no');
        questionBox.style.cssText = 'width:100% !important; max-width:440px !important; flex:3 1 0 !important; min-height:60px !important; display:flex; flex-direction:column; align-items:center; justify-content:flex-start; text-align:center; overflow-y:auto; overflow-x:hidden; -webkit-overflow-scrolling:touch; box-sizing:border-box; padding:10px; background:var(--clr-surface-2) !important; border:1.5px solid var(--clr-border-subtle) !important; border-radius:14px; box-shadow:0 4px 20px rgba(0, 0, 0, 0.12) !important; margin:0 auto !important;';
        questionBox.innerHTML = `
          <div class="speech-question-text notranslate" translate="no" style="font-size:20px; font-weight:var(--fw-strong); color:var(--clr-text-1) !important; text-align:center; line-height:1.25; font-family:'Inter',sans-serif; width:100%; word-break:break-word; margin:auto 0; display:flex; align-items:center; justify-content:center; text-shadow:none !important;">
            ${escapeHtml(questionText)}
          </div>
        `;
        main.appendChild(questionBox);
        fitQuestionPromptText(questionBox);

        if (answerType === 'speech_to_text' || answerType === 'spoken') {
          // Place Flag / Progress / Arrow bar directly below the question box
          if (parkedBottomBar) {
            parkedBottomBar.style.display = 'flex';
            parkedBottomBar.style.setProperty('margin', '0 auto', 'important');
            main.appendChild(parkedBottomBar);
          }
          if (fixedBottomArea) {
            fixedBottomArea.style.setProperty('display', 'none', 'important');
          }

          // 3. Speaking Answer Transcript Box
          answerArea = document.createElement('div');
          answerArea.id = 'speech-answer-container';
          answerArea.className = 'w-full flex flex-col justify-between';
          answerArea.style.cssText = 'width:100% !important; max-width:440px !important; flex:3 1 0 !important; min-height:60px !important; padding:10px; overflow-y:auto; margin:0 auto !important; display:flex; flex-direction:column; align-items:center; justify-content:center; background:var(--clr-surface-2) !important; border:1.5px solid var(--clr-border-subtle) !important; border-radius:14px; box-shadow:0 4px 20px rgba(0, 0, 0, 0.12) !important; box-sizing:border-box; position:relative;';
          main.appendChild(answerArea);

          // 4. Speaking Mic Control Panel (Pure 60px Start/Stop bar, zero wasted wrapper padding)
          controlArea = document.createElement('div');
          controlArea.id = 'speech-control-container';
          controlArea.className = 'w-full flex flex-col items-center justify-center speech-mic-panel';
          controlArea.style.cssText = 'width:100% !important; max-width:440px !important; flex:0 0 auto !important; height:60px !important; min-height:60px !important; max-height:60px !important; margin:0 auto !important; padding:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:0; background:transparent; border:none; box-shadow:none; box-sizing:border-box; position:relative;';
          main.appendChild(controlArea);

          renderSpeech(answerArea, controlArea, row, savedAnswer, snap);
        } else {
          // Place Prev / Answered / Next bar below the question box and above the options/chips
          if (parkedBottomBar) {
            parkedBottomBar.style.display = 'flex';
            parkedBottomBar.style.setProperty('margin', '0 auto', 'important');
            main.appendChild(parkedBottomBar);
          }
          if (fixedBottomArea) {
            fixedBottomArea.style.setProperty('display', 'none', 'important');
          }

          if (answerType === 'multiple_choice' || answerType === 'selection' || answerType === 'recognition') {
            // 3. Multiple Choice Options Container (Dynamic shrink-to-fit height + strict 10px gap)
            answerArea = document.createElement('div');
            answerArea.id = 'answer-container-mc';
            answerArea.className = 'w-full flex flex-col';
            answerArea.style.cssText = 'width:100% !important; max-width:440px !important; flex:6 1 0 !important; min-height:30px !important; overflow-y:auto; margin:0 auto !important; display:flex; flex-direction:column; justify-content:flex-start; gap:10px; padding:10px; background:linear-gradient(180deg, rgba(20, 32, 58, 0.75) 0%, rgba(13, 20, 36, 0.9) 100%); border:1px solid rgba(255, 255, 255, 0.12); border-radius:14px; -webkit-overflow-scrolling:touch; box-sizing:border-box; box-shadow:0 8px 32px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.08); backdrop-filter: none;';
            main.appendChild(answerArea);

            renderMC(answerArea, row, savedAnswer, snap);
          } else {
            // 3. Phrase Chips Container (Flex 6: Full chips area)
            answerArea = document.createElement('div');
            answerArea.id = 'answer-container-chips';
            answerArea.className = 'w-full flex flex-col';
            answerArea.style.cssText = 'width:100% !important; max-width:440px !important; flex:6 1 0 !important; min-height:30px !important; overflow-y:auto; margin:0 auto !important; display:flex; flex-direction:column; justify-content:space-between; gap:clamp(4px, 0.8vh, 8px); padding:10px 8px; background:linear-gradient(180deg, rgba(20, 32, 58, 0.75) 0%, rgba(13, 20, 36, 0.9) 100%); border:1px solid rgba(255, 255, 255, 0.12); border-radius:14px; -webkit-overflow-scrolling:touch; box-sizing:border-box; box-shadow:0 8px 32px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.08); backdrop-filter: none;';
            main.appendChild(answerArea);

            renderPhraseChips(answerArea, row, savedAnswer, snap);
          }
        }
        }
      }

      // Place Prev / Counter / Next bar directly ABOVE the answer choices
      if (fixedBottomArea && answerArea && answerArea.parentElement === main && answerType !== 'monologue') {
        main.insertBefore(fixedBottomArea, answerArea);
      }

      const bottomBar = document.querySelector('.bottom-nav-bar');
      if (bottomBar) bottomBar.style.display = answerType === 'monologue' ? 'none' : 'flex';

      const bottomNext = document.getElementById('bottom-next-btn');
      if (bottomNext) {
        const isLast = (idx === answerRows.length - 1);
        const isLastSection = (currentSectionIndex === testsections.length - 1);
        const hasPendingBonus = isLast && isLastSection && Array.isArray(window._bonusRoundRows) && window._bonusRoundRows.length > 0 && !window._bonusRoundUnlocked;
        if (hasPendingBonus) {
          bottomNext.innerHTML = `Bonus ${getSvgIcon('arrow-right', 14)}`;
          bottomNext.className = 'btn-nav-next';
          bottomNext.style.background = '';
          bottomNext.style.color = '';
          bottomNext.style.borderColor = '';
          bottomNext.onclick = () => {
            cancelMcAutoAdvance();
            abortActiveSpeechSession();
            saveCurrentAnswer();
            clearPerQuestionTimer();
            window._bonusRoundUnlocked = true;
            const firstBonusIdx = allAnswerRows.length;
            allAnswerRows = [...allAnswerRows, ...window._bonusRoundRows];
            window.allAnswerRows = allAnswerRows;
            answerRows = [...answerRows, ...window._bonusRoundRows];
            if (typeof renderQuestionMap === 'function') renderQuestionMap();
            renderQuestion(firstBonusIdx);
          };
        } else if (isLast) {
          if (isLastSection) {
            bottomNext.textContent = 'Submit';
            bottomNext.className = 'btn-nav-next is-submit';
            bottomNext.style.background = '';
            bottomNext.style.color = '';
            bottomNext.style.borderColor = '';
            bottomNext.onclick = () => {
              cancelMcAutoAdvance();
              abortActiveSpeechSession();
              saveCurrentAnswer();
              openSubmitModal();
            };
          } else {
            bottomNext.innerHTML = `Next Sec ${getSvgIcon('arrow-right', 14)}`;
            bottomNext.className = 'btn-nav-next is-next-sec';
            bottomNext.style.background = '';
            bottomNext.style.color = '';
            bottomNext.style.borderColor = '';
            bottomNext.onclick = async () => {
              cancelMcAutoAdvance();
              abortActiveSpeechSession();
              await nextSection();
            };
          }
        } else {
          bottomNext.innerHTML = getSvgIcon('arrow-right', 18);
          bottomNext.setAttribute('aria-label', 'Next Question');
          bottomNext.title = 'Next';
          bottomNext.className = 'btn-nav-next';
          bottomNext.style.background = '';
          bottomNext.style.color = '';
          bottomNext.style.borderColor = '';
          bottomNext.onclick = async () => {
            cancelMcAutoAdvance();
            abortActiveSpeechSession();
            saveCurrentAnswer();
            const curDyn = String(snap?.dynamic_type || row?.dynamic_type || '').toLowerCase();
            if (['live_time', 'live_day', 'live_date'].includes(curDyn) && !String(answeredMap[row.id] || '').trim()) {
              showToast('Please answer this Live Question first.', 'warning');
              return;
            }
            if (answerType === 'monologue') {
              const reqWords = Math.max(30, Number(snap?.min_words || 30));
              const curWords = String(answeredMap[row.id] || '').trim().split(/\s+/).filter(Boolean).length;
              if (curWords < reqWords) {
                showToast(`Speak at least ${reqWords} words (${curWords}/${reqWords}) before moving to Next.`, 'warning');
                return;
              }
            }
            await syncLiveSessionModality();
            if (idx < answerRows.length - 1) {
              renderQuestion(idx + 1);
            }
          };
        }
      }
      updateNavGrid();
      syncPhasedNavButtons();
      bindQuestionSwipeNavigation(main);

      // Strict Take-Home Remedial Mode or Vocabulary Auto-Next Per-Question Timer
      clearStrictRemedialTimers();
      clearQuestionAutoNextTimer();
      if (isStrictRemedialMode() && isTestActive) {
        const defaultRemPace = getVocabDefaultPaceSeconds(answerType, isPhraseRow ? 'phrases' : 'words');
        const dynWordsPace = Math.max(1, Number(testData?.remedial_config?.wordsRemedialPace) || defaultRemPace);
        const dynPhrasesPace = Math.max(1, Number(testData?.remedial_config?.phrasesRemedialPace) || defaultRemPace);
        const strictSec = isPhraseRow ? dynPhrasesPace : dynWordsPace;
        window._strictRemedialQuestionSeconds = strictSec;
        const timerEl = document.getElementById('timer-display');
        const timerBox = document.getElementById('test-timer');
        if (timerEl) {
          timerEl.textContent = formatHhMmSsMs(strictSec * 1000);
          timerEl.style.color = '#facc15';
        }
        if (timerBox) {
          timerBox.classList.remove('timer-green', 'timer-yellow', 'timer-red', 'warning', 'critical');
          timerBox.classList.add('timer-yellow');
        }
        // Fallback: if student stalls >3s without tapping mic, arm countdown automatically
        window._strictRemedialIdleArmTimer = setTimeout(() => {
          if (isTestActive && currentIndex === idx) {
            armStrictRemedialQuestionTimer(strictSec);
          }
        }, 3000);
      } else if (isVocabularyTest(testData) && isTestActive && Number(testData?.payload?.per_question_seconds || 0) <= 0) {
        const customVocabPace = isPhraseRow
          ? Number(testData?.payload?.phrases_pace_seconds || 0)
          : Number(testData?.payload?.words_pace_seconds || 0);
        const autoPaceSec = customVocabPace > 0
          ? customVocabPace
          : getVocabDefaultPaceSeconds(answerType, isPhraseRow ? 'phrases' : 'words');
        startQuestionAutoNextTimer(autoPaceSec, idx);
      }

      // 3-Phase Cumulative Session Timer & Splash Screens (Warm-Up 3m -> Core 50m -> Bonus 2m)
      // Disabled in Strict Remedial Mode (uses hard 5s Words / 10s Phrases per-question timer instead)
      const perQSec = Number(testData?.payload?.per_question_seconds || 0);
      if (perQSec > 0 && !isStrictRemedialMode()) {
        const activePhase = getRowPhaseKey(row);
        const phaseRows = answerRows.filter(r => getRowPhaseKey(r) === activePhase);
        const warmupSec = Number(testData?.payload?.warmup_per_question_seconds || 60);
        const bonusSec = Number(testData?.payload?.bonus_per_question_seconds || 60);
        const phaseTotalSec = activePhase === 'warmup'
          ? (warmupSec * phaseRows.length)
          : (activePhase === 'bonus' ? (bonusSec * phaseRows.length) : (perQSec * phaseRows.length));

        if (window._activePhaseKey && window._activePhaseKey !== activePhase) {
          clearPerQuestionTimer();
        }

        const formatPhaseDuration = (sec) => {
          const mins = Math.floor(sec / 60);
          const remSec = sec % 60;
          if (mins > 0 && remSec === 0) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} total`;
          if (mins > 0) return `${mins}m ${remSec}s total`;
          return `${sec} seconds total`;
        };

        const armPhaseTimer = () => {
          startCumulativePhaseTimer(activePhase, phaseTotalSec, async () => {
            if (activePhase === 'warmup') {
              cancelMcAutoAdvance();
              abortActiveSpeechSession();
              saveCurrentAnswer();
              window._warmupTimerExpired = true;
              const nextCoreIdx = answerRows.findIndex(r => getRowPhaseKey(r) === 'core');
              if (nextCoreIdx !== -1) { renderQuestion(nextCoreIdx); return; }
            }
            if (activePhase === 'warmup' || activePhase === 'core') {
              const nextBonusIdx = answerRows.findIndex(r => getRowPhaseKey(r) === 'bonus');
              if (nextBonusIdx !== -1) {
                cancelMcAutoAdvance();
                abortActiveSpeechSession();
                saveCurrentAnswer();
                renderQuestion(nextBonusIdx);
                return;
              }
            }
            const extended = await verifyExtensionBeforeAutoSubmit(0);
            if (extended) return;
            cancelMcAutoAdvance();
            abortActiveSpeechSession();
            saveCurrentAnswer();
            handleTimeUp(false);
          });
        };

        if (activePhase === 'warmup' && !window._seenPhaseSplashes.has('warmup')) {
          showPhaseSplash(
            'warmup',
            "LET'S WARM UP!",
            `<div style="display:flex; flex-direction:column; gap:4px;"><div>${phaseRows.length} Opening Questions</div><div>${formatPhaseDuration(phaseTotalSec)}</div></div>`,
            'Start Warm Up →',
            '#ef4444',
            armPhaseTimer
          );
        } else if (activePhase === 'core' && !window._seenPhaseSplashes.has('core')) {
          showPhaseSplash(
            'core',
            'HERE WE GO!',
            `<div style="display:flex; flex-direction:column; gap:4px;"><div>${phaseRows.length} Questions</div><div>${formatPhaseDuration(phaseTotalSec)}</div></div>`,
            'Start 100 Questions →',
            'var(--grade-d, #f47c2d)',
            armPhaseTimer
          );
        } else if (activePhase === 'bonus' && !window._seenPhaseSplashes.has('bonus')) {
          showPhaseSplash(
            'bonus',
            'BONUS ROUNDS!',
            `<div style="display:flex; flex-direction:column; gap:4px;"><div>${phaseRows.length} Bonus Questions (Excluded from Score)</div><div>${formatPhaseDuration(phaseTotalSec)}</div></div>`,
            'Start Bonus Round →',
            'var(--grade-b, #6ce615)',
            armPhaseTimer
          );
        } else {
          armPhaseTimer();
        }
      }

      if (window._pendingSwipeDir && main) {
        const dirClass = window._pendingSwipeDir === 'next' ? 'tc-swipe-in-next' : 'tc-swipe-in-prev';
        window._pendingSwipeDir = null;
        main.querySelectorAll('.question-box-prompt, #answer-container-written, #speech-answer-container, #answer-container-mc, #answer-container-chips').forEach((el) => {
          el.classList.remove('tc-swipe-in-next', 'tc-swipe-in-prev');
          void el.offsetWidth;
          el.classList.add(dirClass);
        });
      }
    }
    window.renderQuestion = renderQuestion;

    function triggerSwipeEdgeBump(el, dir) {
      if (!el) return;
      const cls = dir === 'left' ? 'tc-swipe-edge-left' : 'tc-swipe-edge-right';
      el.classList.remove('tc-swipe-edge-left', 'tc-swipe-edge-right');
      void el.offsetWidth;
      el.classList.add(cls);
    }

    /**
     * Bind horizontal left/right touch swipe navigation on the question workspace.
     * Swipe left -> Next question (strictly disabled on the last question).
     * Swipe right -> Previous question.
     */
    function bindQuestionSwipeNavigation(mainEl) {
      if (!mainEl || mainEl.dataset.swipeBound === 'true') return;
      mainEl.dataset.swipeBound = 'true';

      let swipeStart = null;
      const IGNORE_SELECTOR = '#virtual-keyboard-container, textarea, input, select';

      mainEl.addEventListener('touchstart', (e) => {
        if (!isTestActive || e.touches.length !== 1) {
          swipeStart = null;
          return;
        }
        if (e.target && e.target.closest(IGNORE_SELECTOR)) {
          swipeStart = null;
          return;
        }
        const t = e.touches[0];
        swipeStart = { x: t.clientX, y: t.clientY, time: Date.now() };
      }, { passive: true });

      mainEl.addEventListener('touchend', (e) => {
        if (!swipeStart || e.changedTouches.length !== 1) {
          swipeStart = null;
          return;
        }
        const t = e.changedTouches[0];
        const dx = t.clientX - swipeStart.x;
        const dy = t.clientY - swipeStart.y;
        const dt = Date.now() - swipeStart.time;
        swipeStart = null;

        if (!isTestActive || !Array.isArray(answerRows) || answerRows.length === 0) return;
        if (dt > 600 || Math.abs(dx) < 55 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;

        if (dx < 0) {
          // Swipe left -> Next question; strictly blocked on the last question
          if (currentIndex >= answerRows.length - 1) {
            triggerSwipeEdgeBump(mainEl, 'left');
            return;
          }
          const nextBtn = document.getElementById('bottom-next-btn');
          if (nextBtn && !nextBtn.disabled) {
            window._pendingSwipeDir = 'next';
            nextBtn.click();
          }
        } else {
          // One-way flow: Swipe right (Previous) is strictly blocked across all tests
          triggerSwipeEdgeBump(mainEl, 'right');
          return;
        }
      }, { passive: true });
    }

    // Visual Testing & Catalog Harness Hook (Zero-mutation instant scenario rendering)
    window.__renderTestScenario = function(scenario) {
      window.__isTestHarnessMode = true;
      document.getElementById('loading-overlay')?.classList.add('hidden');

      testData = scenario.testData || { title: 'Test', status: 'PUBLISHED' };
      const formattedScenario = formatTestDisplay(testData);
      testDisplayName = formattedScenario.line1 || testData.title || 'Test';
      allAnswerRows = scenario.rows || [scenario.row];
      answerRows = scenario.rows || [scenario.row];
      testsections = scenario.sections || [{ id: 'default', title: 'Part 1: Test' }];
      currentSectionIndex = 0;
      isTestActive = true;

      const titleEl = document.getElementById('test-title') || document.getElementById('test-main-title') || document.getElementById('test-name');
      if (titleEl) titleEl.textContent = testDisplayName;
      const subEl = document.getElementById('test-title-sub');
      if (subEl) {
        if (formattedScenario.line2) {
          subEl.textContent = formattedScenario.line2;
          subEl.setAttribute('title', formattedScenario.line2);
          subEl.style.display = 'block';
        } else {
          subEl.style.display = 'none';
        }
      }
      const progressEl = document.getElementById('question-progress');
      if (progressEl) progressEl.textContent = `Q 1/${answerRows.length}`;
      const timerEl = document.getElementById('timer-display');
      if (timerEl) timerEl.textContent = '14:59';
      const metaEl = document.getElementById('test-meta');
      if (metaEl) metaEl.textContent = `${answerRows.length} Questions · Student`;

      renderQuestion(0);
    };

    function parseSnapshotOptions(rawOptions) {
      if (Array.isArray(rawOptions)) return rawOptions;
      if (!rawOptions) return [];
      if (typeof rawOptions === 'string') {
        const trimmed = rawOptions.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) return parsed;
          } catch (_) {}
        }
        if (/[;/|]/.test(trimmed)) return trimmed.split(/[;/|]/).map(s => s.trim()).filter(Boolean);
        return trimmed.split(',').map(s => s.trim()).filter(Boolean);
      }
      return [];
    }

    function renderMC(area, row, savedAnswer, snap = {}) {
      const rawOptions = parseSnapshotOptions(snap.options_snapshot || row.options_snapshot);
      let options = [...rawOptions];

      // Dynamic Distractor Self-Healing (Recognition / Vocabulary ONLY — strictly gated away from Selection):
      // Selection exams use predetermined A/B/C/D options per question; Recognition pulls random distractors from Vocabulary Vault.
      if (options.length < 2 && !isSelectionExam(testData)) {
        const accepted = snap?.accepted_answers || snap?.accepted_answers_snapshot || row?.accepted_answers_snapshot || row?.accepted_answers;
        const correctOpt = Array.isArray(accepted) ? accepted[0] : (snap?.correct_answer || row?.correct_answer_snapshot || row?.correct_answer || '');
        if (correctOpt) {
          const pool = [];
          (allAnswerRows || []).forEach(r => {
            const s = typeof r.question_snapshot === 'string' ? (() => { try { return JSON.parse(r.question_snapshot); } catch(_) { return {}; } })() : (r.question_snapshot || {});
            const acc = s.accepted_answers || s.accepted_answers_snapshot || r.accepted_answers_snapshot || r.accepted_answers;
            const cand = Array.isArray(acc) ? acc[0] : (s.correct_answer || r.correct_answer_snapshot || '');
            if (cand && cand !== correctOpt && !pool.includes(cand)) {
              pool.push(cand);
            }
          });
          pool.sort(() => 0.5 - Math.random());
          const distractors = pool.slice(0, 4);
          options = [correctOpt, ...distractors].sort(() => 0.5 - Math.random());
        } else if (attemptData?.id && window._hydratedMcOptionsAttemptId !== attemptData.id) {
          window._hydratedMcOptionsAttemptId = attemptData.id;
          area.innerHTML = `<div class="opts-spinner" style="margin:auto;"><div class="spinner"></div></div>`;
          hydrateMissingMcOptions(attemptData.id).then((optMap) => {
            if (optMap && Object.keys(optMap).length > 0) {
              (allAnswerRows || []).forEach(r => {
                if (optMap[r.id]) {
                  r.options_snapshot = optMap[r.id];
                  if (r.question_snapshot && typeof r.question_snapshot === 'object') {
                    r.question_snapshot.options_snapshot = optMap[r.id];
                  }
                }
              });
              area.innerHTML = '';
              renderMC(area, row, savedAnswer, snap);
            } else {
              area.innerHTML = `<div style="padding:10px;text-align:center;color:#94a3b8;font-size:12px;">Options unavailable for this question. Please tap Next or refresh.</div>`;
            }
          });
          return;
        }
      }

      if (options.length > 5) {
        const correctOpt = snap?.correct_answer || row.correct_answer_snapshot || row.correct_answer;
        let correctItem = options.find(o => (typeof o === 'string' ? o : o.text || o.value) === correctOpt);
        if (!correctItem && options.length > 0) correctItem = options[0];
        let distractors = options.filter(o => o !== correctItem).sort(() => 0.5 - Math.random()).slice(0, 4);
        options = correctItem ? [...distractors, correctItem] : distractors;
      }
      const isFixedOrder = Boolean(snap?.fixed_option_order || row?.fixed_option_order || snap?.dynamic_type === 'bonus_round' || row?.is_bonus_round);
      if (!isFixedOrder && options.length > 1) {
        for (let idxOpt = options.length - 1; idxOpt > 0; idxOpt--) {
          const j = Math.floor(Math.random() * (idxOpt + 1));
          [options[idxOpt], options[j]] = [options[j], options[idxOpt]];
        }
      }

      const letters = ['A','B','C','D','E','F','G','H','I','J'];
      options.forEach((opt, i) => {
        const optText = typeof opt === 'string' ? opt : opt.text || opt.value || JSON.stringify(opt);
        const isSelected = (savedAnswer === optText);
        const btn = document.createElement('div');
        btn.className = `mc-option ${isSelected ? 'selected' : ''}`;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
        btn.setAttribute('tabindex', '0');
        btn.style.cssText = `min-height:40px; height:auto; display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:10px; border:${isSelected ? '2px solid var(--primary-tactical, #38bdf8)' : '1px solid var(--clr-border)'}; background:${isSelected ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16)' : 'var(--clr-surface-2)'}; color:var(--clr-text-1); cursor:pointer; font-size:14px; font-weight:var(--fw-strong); box-sizing:border-box; transition:all 0.15s ease; -webkit-tap-highlight-color:transparent; flex-shrink:0;`;

        btn.innerHTML = `<div class="mc-letter" style="background:${isSelected ? 'var(--primary-tactical, #38bdf8)' : 'var(--clr-surface)'}; color:${isSelected ? '#141414' : 'var(--clr-text-2)'}; border-radius:8px; width:20px; height:20px; display:flex; align-items:center; justify-content:center; flex-shrink:0; font-size:12px; font-weight:var(--fw-strong);">${letters[i] || i+1}</div><div style="flex:1; white-space:normal; word-break:break-word; line-height:1.25; text-align:left;">${optText}</div>`;

        btn.addEventListener('click', () => {
          area.querySelectorAll('.mc-option').forEach(o => {
            o.classList.remove('selected');
            o.setAttribute('aria-checked', 'false');
            o.style.border = '1px solid var(--clr-border)';
            o.style.background = 'var(--clr-surface-2)';
            o.style.boxShadow = 'none';
            o.style.color = 'var(--clr-text-1)';
            const letterEl = o.querySelector('.mc-letter');
            if (letterEl) { letterEl.style.background = 'var(--clr-surface)'; letterEl.style.color = 'var(--clr-text-2)'; }
          });
          btn.classList.add('selected');
          btn.setAttribute('aria-checked', 'true');
          btn.style.border = '2px solid var(--primary-tactical, #38bdf8)';
          btn.style.background = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16)';
          btn.style.boxShadow = 'none';
          btn.style.color = 'var(--clr-text-1)';
          const activeLetter = btn.querySelector('.mc-letter');
          if (activeLetter) { activeLetter.style.background = 'var(--primary-tactical, #38bdf8)'; activeLetter.style.color = '#000000'; }

          answeredMap[row.id] = optText;
          updateActiveChipOnly(row.id, optText);
          scheduleDebouncedAutoSave(row.id, optText, 400);
          scheduleMcAutoAdvance(400);
        });
        area.appendChild(btn);
      });
    }

    function renderPhraseChips(area, row, savedAnswer, snap = {}) {
      const rawOptions = parseSnapshotOptions(snap.options_snapshot || row.options_snapshot);
      let options = [...rawOptions];

      // Dynamic Distractor Self-Healing (Recognition / Vocabulary ONLY — strictly gated away from Selection):
      // Selection exams use predetermined A/B/C/D options per question; Recognition pulls random distractors from Vocabulary Vault.
      if (options.length < 2 && !isSelectionExam(testData)) {
        const accepted = snap?.accepted_answers || snap?.accepted_answers_snapshot || row?.accepted_answers_snapshot || row?.accepted_answers;
        const correctOpt = Array.isArray(accepted) ? accepted[0] : (snap?.correct_answer || row?.correct_answer_snapshot || row?.correct_answer || '');
        if (correctOpt) {
          const pool = [];
          (allAnswerRows || []).forEach(r => {
            const s = typeof r.question_snapshot === 'string' ? (() => { try { return JSON.parse(r.question_snapshot); } catch(_) { return {}; } })() : (r.question_snapshot || {});
            const acc = s.accepted_answers || s.accepted_answers_snapshot || r.accepted_answers_snapshot || r.accepted_answers;
            const cand = Array.isArray(acc) ? acc[0] : (s.correct_answer || r.correct_answer_snapshot || '');
            if (cand && cand !== correctOpt && !pool.includes(cand)) {
              pool.push(cand);
            }
          });
          pool.sort(() => 0.5 - Math.random());
          const distractors = pool.slice(0, 4);
          options = [correctOpt, ...distractors].sort(() => 0.5 - Math.random());
        } else if (attemptData?.id && window._hydratedMcOptionsAttemptId !== attemptData.id) {
          window._hydratedMcOptionsAttemptId = attemptData.id;
          area.innerHTML = `<div class="opts-spinner" style="margin:auto;"><div class="spinner"></div></div>`;
          hydrateMissingMcOptions(attemptData.id).then((optMap) => {
            if (optMap && Object.keys(optMap).length > 0) {
              (allAnswerRows || []).forEach(r => {
                if (optMap[r.id]) {
                  r.options_snapshot = optMap[r.id];
                  if (r.question_snapshot && typeof r.question_snapshot === 'object') {
                    r.question_snapshot.options_snapshot = optMap[r.id];
                  }
                }
              });
              area.innerHTML = '';
              renderMC(area, row, savedAnswer, snap);
            } else {
              area.innerHTML = `<div style="padding:10px;text-align:center;color:#94a3b8;font-size:12px;">Options unavailable for this question. Please tap Next or refresh.</div>`;
            }
          });
          return;
        }
      }

      if (options.length > 5) {
        const correctOpt = snap?.correct_answer || row.correct_answer_snapshot || row.correct_answer;
        let correctItem = options.find(o => (typeof o === 'string' ? o : o.text || o.value) === correctOpt);
        if (!correctItem && options.length > 0) correctItem = options[0];
        let distractors = options.filter(o => o !== correctItem).sort(() => 0.5 - Math.random()).slice(0, 4);
        options = correctItem ? [...distractors, correctItem] : distractors;
      }
      const isFixedOrder = Boolean(snap?.fixed_option_order || row?.fixed_option_order || snap?.dynamic_type === 'bonus_round' || row?.is_bonus_round);
      if (!isFixedOrder && options.length > 1) {
        for (let idxOpt = options.length - 1; idxOpt > 0; idxOpt--) {
          const j = Math.floor(Math.random() * (idxOpt + 1));
          [options[idxOpt], options[j]] = [options[j], options[idxOpt]];
        }
      }
      options.forEach((opt, i) => {
        const optText = typeof opt === 'string' ? opt : opt.text || opt.value || JSON.stringify(opt);
        const isSelected = (savedAnswer === optText);
        const btn = document.createElement('div');
        btn.className = `mc-option ${isSelected ? 'selected' : ''}`;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
        btn.style.cssText = `min-height:40px; height:clamp(40px, 5.5vh, 50px); display:flex; align-items:center; justify-content:center; padding:4px 10px; border-radius:10px; border:${isSelected ? '2px solid var(--primary-tactical, #38bdf8)' : '1px solid var(--clr-border)'}; background:${isSelected ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16)' : 'var(--clr-surface-2)'}; color:var(--clr-text-1); font-weight:var(--fw-strong); font-size:14px; cursor:pointer; text-align:center; box-sizing:border-box; transition:all 0.15s ease; flex-shrink:0;`;
        btn.innerHTML = `<div style="flex:1; white-space:normal; word-break:break-word; line-height:1.25;">${optText}</div>`;
        btn.addEventListener('click', () => {
          area.querySelectorAll('.mc-option').forEach(o => {
            o.classList.remove('selected');
            o.setAttribute('aria-checked', 'false');
            o.style.border = '1px solid var(--clr-border)';
            o.style.background = 'var(--clr-surface-2)';
            o.style.boxShadow = 'none';
            o.style.color = 'var(--clr-text-1)';
          });
          btn.classList.add('selected');
          btn.setAttribute('aria-checked', 'true');
          btn.style.border = '2px solid var(--primary-tactical, #38bdf8)';
          btn.style.background = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16)';
          btn.style.boxShadow = 'none';
          btn.style.color = 'var(--clr-text-1)';
          answeredMap[row.id] = optText;
          updateActiveChipOnly(row.id, optText);
          scheduleDebouncedAutoSave(row.id, optText, 400);
          scheduleMcAutoAdvance(400);
        });
        area.appendChild(btn);
      });
    }


    function getTargetPhraseWordCount(snap = {}, row = {}) {
      const ans = (snap?.correct_answer || snap?.answer || row?.correct_answer_snapshot || '').trim();
      if (!ans) return 0;
      const primary = ans.split(/[;/,|]/)[0].trim();
      const words = primary.split(/\s+/).filter(Boolean).length;
      return words >= 2 ? words : 0;
    }

    function renderWritten(area, controlArea, row, savedAnswer, snap = {}, vk) {
      area.innerHTML = '';
      area.style.display = 'flex';
      area.style.flexDirection = 'column';
      area.style.alignItems = 'center';
      area.style.justifyContent = 'center';
      area.style.cursor = 'text';

      const ta = document.createElement('textarea');
      ta.className = 'written-input';
      ta.style.cssText = 'width:100%; height:100%; min-height:0; background:transparent; border:none; color:#000000 !important; font-size:20px; font-weight:var(--fw-strong); text-align:center; resize:none; outline:none; font-family:\'Inter\',sans-serif; padding:4px 0; margin:auto; line-height:1.25; display:flex; align-items:center; justify-content:center; box-sizing:border-box; text-shadow:none !important;';
      ta.id = `written-${row.id}`;
      ta.placeholder = 'Type here...';
      ta.value = savedAnswer || '';
      ta.rows = 1;
      ta.setAttribute('readonly', 'true');
      ta.setAttribute('inputmode', 'none');
      ta.setAttribute('autocomplete', 'off');
      ta.setAttribute('autocorrect', 'off');
      ta.setAttribute('autocapitalize', 'off');
      ta.setAttribute('spellcheck', 'false');
      ta.addEventListener('paste', e => e.preventDefault());
      ta.addEventListener('copy', e => e.preventDefault());
      ta.addEventListener('cut', e => e.preventDefault());
      ta.addEventListener('contextmenu', e => e.preventDefault());

      area.appendChild(ta);

      // Phrase Progress Word-Counter (Pilar 2 Enhancement)
      const targetPhraseWords = getTargetPhraseWordCount(snap, row);
      let wordCounter = null;
      let updateWordCount = null;
      if (targetPhraseWords >= 2) {
        wordCounter = document.createElement('div');
        wordCounter.className = 'phrase-word-counter';
        wordCounter.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-2); margin-top:2px; display:inline-flex; align-items:center; gap:5px; padding:2px 8px; border-radius:6px; background:var(--clr-surface-2); border:1px solid var(--clr-border-subtle);';
        updateWordCount = (val) => {
          const words = (val || '').trim().split(/\s+/).filter(Boolean).length;
          const isDone = words >= targetPhraseWords;
          wordCounter.innerHTML = `<span style="color:${isDone ? 'var(--clr-success)' : 'var(--primary-tactical, #38bdf8)'}; font-weight:var(--fw-strong);">${words}</span> / ${targetPhraseWords} words`;
        };
        updateWordCount(ta.value);
        area.appendChild(wordCounter);
      }

      // Task Practice Scaffolding: First-Letter Hint (Tasks only, strictly disabled for Exams)
      const isTaskPractice = !(String(testData?.test_type).toLowerCase() === 'exam' || ['EXAM', 'TEST'].includes(testData?.category));
      const targetAns = (snap?.correct_answer || snap?.answer || row?.correct_answer_snapshot || '').trim();
      const primaryTarget = targetAns.split(/[;/,|]/)[0].trim();
      if (isTaskPractice && primaryTarget.length >= 3) {
        const hintBtn = document.createElement('button');
        hintBtn.type = 'button';
        hintBtn.className = 'task-hint-btn';
        hintBtn.innerHTML = 'Hint';
        hintBtn.title = 'Get first-letter clue (Task practice only)';
        hintBtn.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:var(--grade-c); background:rgba(var(--grade-c-rgb), 0.14); border:1px solid rgba(var(--grade-c-rgb), 0.45); border-radius:6px; padding:2px 10px; cursor:pointer; margin-top:4px; transition:all 0.2s;';

        const hintDisplay = document.createElement('div');
        hintDisplay.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); letter-spacing:0.18em; color:var(--grade-c); margin-top:3px; display:none;';
        const mask = primaryTarget.split(' ').map(w => {
          if (w.length <= 2) return w;
          return w[0].toUpperCase() + ' ' + '_ '.repeat(w.length - 1).trim();
        }).join('   ');
        hintDisplay.textContent = mask;

        hintBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          hintDisplay.style.display = 'block';
          hintBtn.style.display = 'none';
        });

        area.appendChild(hintBtn);
        area.appendChild(hintDisplay);
      }

      area.addEventListener('click', () => {
        ta.focus();
        window.activeKeyboardInput = ta;
      });

      window.activeKeyboardInput = ta;
      fitAnswerBoxText(ta, area, [20, 16, 14, 12]);

      ta.addEventListener('input', () => {
        answeredMap[row.id] = ta.value;
        fitAnswerBoxText(ta, area, [20, 16, 14, 12]);
        if (wordCounter && typeof updateWordCount === 'function') {
          updateWordCount(ta.value);
        }
        updateActiveChipOnly(row.id, ta.value);
        scheduleDebouncedAutoSave(row.id, ta.value, 800);
      });
      ta.addEventListener('focus', () => {
        window.activeKeyboardInput = ta;
      });
      ta.addEventListener('blur', () => {
        persistLocalBuffer();
        autoSave(row.id, ta.value);
      });
    }

    // —— Unified Accent Flag Toggle SSOT (US / UK) ——
    const FLAG_SVG_US = '<svg class="flag-icon" viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#cccccc"/><g fill="#B22234"><rect y="0" width="60" height="3.1"/><rect y="6.2" width="60" height="3.1"/><rect y="12.3" width="60" height="3.1"/><rect y="18.5" width="60" height="3.1"/><rect y="24.6" width="60" height="3.1"/><rect y="30.8" width="60" height="3.1"/><rect y="36.9" width="60" height="3.1"/></g><rect width="26" height="21.5" fill="#3C3B6E"/><g fill="#cccccc"><circle cx="5" cy="4" r="1.1"/><circle cx="13" cy="4" r="1.1"/><circle cx="21" cy="4" r="1.1"/><circle cx="9" cy="8" r="1.1"/><circle cx="17" cy="8" r="1.1"/><circle cx="5" cy="12" r="1.1"/><circle cx="13" cy="12" r="1.1"/><circle cx="21" cy="12" r="1.1"/><circle cx="9" cy="16" r="1.1"/><circle cx="17" cy="16" r="1.1"/></g></svg>';
    const FLAG_SVG_UK = '<svg class="flag-icon" viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#012169"/><path d="M0,0 L60,40 M60,0 L0,40" stroke="#cccccc" stroke-width="8"/><path d="M0,0 L60,40 M60,0 L0,40" stroke="#C8102E" stroke-width="4"/><path d="M30,0 V40 M0,20 H60" stroke="#cccccc" stroke-width="12"/><path d="M30,0 V40 M0,20 H60" stroke="#C8102E" stroke-width="7"/></svg>';

    function createSpeechFlagToggle() {
      let currentLang = window._preferredSpeechLang || 'en-US';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'speech-lang-flag-btn';
      const renderFlag = () => {
        const isUK = currentLang === 'en-GB';
        btn.dataset.lang = currentLang;
        btn.title = isUK ? 'UK English (Tap to switch to US)' : 'US English (Tap to switch to UK)';
        btn.setAttribute('aria-label', btn.title);
        btn.innerHTML = isUK ? FLAG_SVG_UK : FLAG_SVG_US;
      };
      Object.defineProperty(btn, 'value', {
        get: () => currentLang,
        set: (val) => {
          currentLang = val === 'en-GB' ? 'en-GB' : 'en-US';
          window._preferredSpeechLang = currentLang;
          renderFlag();
        }
      });
      btn.addEventListener('click', () => {
        currentLang = currentLang === 'en-US' ? 'en-GB' : 'en-US';
        window._preferredSpeechLang = currentLang;
        renderFlag();
      });
      renderFlag();
      return btn;
    }

    // —— Unified Microphone Button SSOT (Shared across ALL Speech & Description Tests) ——
    const UNIFIED_MIC_IDLE_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
    const UNIFIED_MIC_ACTIVE_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"></rect></svg>';

    function createUnifiedMicControl(title = 'Start') {
      const micBtn = document.createElement('button');
      micBtn.type = 'button';
      micBtn.className = 'speech-mic-btn-lg';
      micBtn.title = title;
      const setListening = (isListening) => {
        if (isListening) {
          micBtn.classList.add('listening');
          micBtn.innerHTML = `${UNIFIED_MIC_ACTIVE_SVG}<span>Stop</span>`;
        } else {
          micBtn.classList.remove('listening');
          micBtn.innerHTML = `${UNIFIED_MIC_IDLE_SVG}<span>Start</span>`;
        }
      };
      setListening(false);
      return { micBtn, setListening };
    }

    function renderDescription(main, row, savedAnswer, snap = {}, questionIdx = 0) {
      stopActiveCameraStream();

      // Determine Target Demonstrative:
      // 1-5 (idx 0-4): this
      // 6-10 (idx 5-9): that
      // 11-15 (idx 10-14): these
      // 16-20 (idx 15-19): those
      let targetDemo = 'this';
      if (snap?.target_demonstrative) {
        targetDemo = String(snap.target_demonstrative).toLowerCase().trim();
      } else if (snap?.correct_answer && ['this', 'that', 'these', 'those'].includes(String(snap.correct_answer).toLowerCase().trim())) {
        targetDemo = String(snap.correct_answer).toLowerCase().trim();
      } else if (questionIdx >= 15) {
        targetDemo = 'those';
      } else if (questionIdx >= 10) {
        targetDemo = 'these';
      } else if (questionIdx >= 5) {
        targetDemo = 'that';
      } else {
        targetDemo = 'this';
      }

      const isSingular = (targetDemo === 'this' || targetDemo === 'that');
      const targetLabel = targetDemo.toUpperCase();
      const formulaPattern = isSingular ? `${targetLabel} IS A/AN [3 ADJECTIVES] [NOUN]` : `${targetLabel} ARE [3 ADJECTIVES] [NOUNS]`;
      const placeholderExample = isSingular ? `${targetDemo} is a small shiny red car` : `${targetDemo} are small shiny red cars`;
      const existingPhoto = window._capturedPhotos[row.id] || null;

      // =========================================================================
      // CARD 1: CAMERA & PHOTO CARD (Icon Camera -> Snap/Upload -> Photo Appears Here)
      // =========================================================================
      const card1 = document.createElement('div');
      card1.id = `desc-camera-card-${row.id}`;
      card1.className = 'desc-card desc-card-camera notranslate';
      card1.setAttribute('translate', 'no');
      card1.style.cssText = 'width:100% !important; max-width:440px !important; flex:1 1 0 !important; min-height:0 !important; margin:0 auto !important; box-sizing:border-box !important; background:linear-gradient(180deg, rgba(15, 23, 42, 0.85) 0%, rgba(10, 16, 30, 0.98) 100%) !important; border:1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.3) !important; border-radius:12px; display:flex; flex-direction:column; align-items:center; justify-content:center; position:relative; overflow:hidden; padding:6px; box-shadow:0 4px 16px rgba(0,0,0,0.3);';

      // Header Tag: Object number & target demonstrative
      const objBadge = document.createElement('div');
      objBadge.style.cssText = 'position:absolute; top:6px; left:8px; z-index:10; font-size:12px; font-weight:var(--fw-strong); color:#38bdf8; background:var(--hdr-dark); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4); border-radius:6px; padding:2px 8px; pointer-events:none;';
      objBadge.textContent = `Object #${snap?.display_order || questionIdx + 1} (${targetLabel})`;
      card1.appendChild(objBadge);

      // Hidden file input for camera/file fallback
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.capture = 'environment';
      fileInput.style.display = 'none';
      card1.appendChild(fileInput);

      // Live Video element
      const videoEl = document.createElement('video');
      videoEl.autoplay = true;
      videoEl.playsInline = true;
      videoEl.muted = true;
      videoEl.style.cssText = 'width:100%; height:100%; object-fit:cover; border-radius:8px; display:none; background:#000;';
      card1.appendChild(videoEl);

      // Captured Image Preview element
      const previewImg = document.createElement('img');
      previewImg.style.cssText = 'width:100%; height:100%; object-fit:cover; border-radius:8px; display:none; border:2px solid var(--grade-a);';
      previewImg.alt = 'Captured Object';
      card1.appendChild(previewImg);

      // Idle State Container (Clean Photo Preview Placeholder — capture button lives in Card 3)
      const idleState = document.createElement('div');
      idleState.style.cssText = 'display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; width:100%; height:100%; cursor:pointer;';
      idleState.innerHTML = `
        <div style="width:42px; height:40px; border-radius:50%; background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.12); border:1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45); display:flex; align-items:center; justify-content:center; color:#38bdf8;">
          ${getSvgIcon('camera', 22)}
        </div>
        <div style="font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; text-align:center;">
          Take a photo first to unlock Mic
        </div>
      `;
      card1.appendChild(idleState);

      // Live Viewfinder Controls Bar (shown when camera is streaming)
      const liveControls = document.createElement('div');
      liveControls.style.cssText = 'position:absolute; bottom:8px; left:0; width:100%; display:none; align-items:center; justify-content:center; gap:8px; z-index:10;';
      const snapBtn = document.createElement('button');
      snapBtn.type = 'button';
      snapBtn.style.cssText = 'padding:6px 10px; border-radius:6px; border:1px solid var(--grade-a); background:linear-gradient(135deg, var(--grade-a) 0%, #009900 100%); color:#0f172a; font-size:12px; font-weight:var(--fw-strong); cursor:pointer; display:flex; align-items:center; gap:6px; box-shadow:0 4px 12px rgba(0,0,0,0.4);';
      snapBtn.innerHTML = `${getSvgIcon('check-circle', 14)} Snap Frame`;
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.style.cssText = 'padding:6px 10px; border-radius:6px; border:1px solid rgba(255,255,255,0.25); background:var(--hdr-dark); color:#cbd5e1; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;';
      cancelBtn.textContent = 'Cancel';
      liveControls.appendChild(snapBtn);
      liveControls.appendChild(cancelBtn);
      card1.appendChild(liveControls);

      // Captured State Overlay (Badge & Retake button)
      const capturedBadge = document.createElement('div');
      capturedBadge.style.cssText = 'position:absolute; top:6px; right:8px; z-index:10; font-size:12px; font-weight:var(--fw-strong); color:var(--grade-a); background:var(--hdr-dark); border:1px solid var(--grade-a); border-radius:6px; padding:2px 8px; display:none; pointer-events:none;';
      capturedBadge.innerHTML = `<span style="display:inline-flex; align-items:center; gap:4px;">${getSvgIcon('check-circle', 12)} Captured</span>`;
      card1.appendChild(capturedBadge);

      const retakeBtn = document.createElement('button');
      retakeBtn.type = 'button';
      retakeBtn.style.cssText = 'position:absolute; bottom:6px; right:8px; z-index:10; font-size:12px; font-weight:var(--fw-strong); color:#cccccc; background:var(--hdr-dark); border:1px solid rgba(255,255,255,0.25); border-radius:6px; padding:3px 8px; cursor:pointer; display:none; align-items:center; gap:4px;';
      retakeBtn.innerHTML = `${getSvgIcon('camera', 12)} Retake`;
      card1.appendChild(retakeBtn);

      main.appendChild(card1);

      // Helper to toggle photo states in Card 1
      const updatePhotoView = (dataUrl, isInitial = false) => {
        if (dataUrl) {
          window._capturedPhotos[row.id] = dataUrl;
          if (typeof attemptData !== 'undefined' && attemptData?.id) {
            try {
              localStorage.setItem(`topscore_photo_${attemptData.id}_${row.id}`, dataUrl);
              sessionStorage.setItem(`topscore_photo_${row.id}`, dataUrl);
            } catch (_) {}
          }
          stopActiveCameraStream();
          videoEl.style.display = 'none';
          liveControls.style.display = 'none';
          idleState.style.display = 'none';
          previewImg.src = dataUrl;
          previewImg.style.display = 'block';
          capturedBadge.style.display = 'block';
          retakeBtn.style.display = 'flex';
          card1.style.borderColor = 'var(--grade-a)';
          card1.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.35)';
          if (!isInitial) {
            playCameraShutterSound();
            triggerHapticFeedback([40]);
          }
        } else {
          stopActiveCameraStream();
          videoEl.style.display = 'none';
          liveControls.style.display = 'none';
          previewImg.style.display = 'none';
          capturedBadge.style.display = 'none';
          retakeBtn.style.display = 'none';
          idleState.style.display = 'flex';
          card1.style.borderColor = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.3)';
          card1.style.boxShadow = '0 4px 16px rgba(0,0,0,0.3)';
        }
      };

      const startCamera = async () => {
        try {
          if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            const stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: 'environment' } },
              audio: false
            });
            window._activeCameraStream = stream;
            videoEl.srcObject = stream;
            idleState.style.display = 'none';
            previewImg.style.display = 'none';
            capturedBadge.style.display = 'none';
            retakeBtn.style.display = 'none';
            videoEl.style.display = 'block';
            liveControls.style.display = 'flex';
          } else {
            fileInput.click();
          }
        } catch (err) {
          console.warn('getUserMedia unavailable, falling back to camera input:', err);
          fileInput.click();
        }
      };

      idleState.addEventListener('click', (e) => {
        if (e.target.closest('.btn-cam-upload-trigger')) {
          fileInput.click();
        } else {
          startCamera();
        }
      });
      retakeBtn.addEventListener('click', () => startCamera());
      cancelBtn.addEventListener('click', () => {
        updatePhotoView(window._capturedPhotos[row.id] || null);
      });
      snapBtn.addEventListener('click', () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = videoEl.videoWidth || 640;
          canvas.height = videoEl.videoHeight || 480;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          updatePhotoView(dataUrl);
        } catch (err) {
          console.error('Snapshot failed:', err);
          fileInput.click();
        }
      });
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (ev) => updatePhotoView(ev.target.result);
          reader.readAsDataURL(file);
        }
      });

      // =========================================================================
      // CARD 2: ANSWER DISPLAY CARD (Formula Pattern + Answer Box + Validator)
      // =========================================================================
      const card2 = document.createElement('div');
      card2.id = `desc-answer-card-${row.id}`;
      card2.className = 'desc-card desc-card-answer notranslate';
      card2.setAttribute('translate', 'no');
      card2.style.cssText = 'width:100% !important; max-width:440px !important; flex:1 1 0 !important; min-height:0 !important; margin:0 auto !important; box-sizing:border-box !important; background:linear-gradient(180deg, rgba(15, 23, 42, 0.85) 0%, rgba(10, 16, 30, 0.98) 100%) !important; border:1.5px solid rgba(255, 255, 255, 0.12) !important; border-radius:12px; display:flex; flex-direction:column; justify-content:space-between; align-items:center; position:relative; overflow:hidden; padding:8px 10px; box-shadow:0 4px 16px rgba(0,0,0,0.3);';

      // Header: Formula Pattern Pill
      const formulaPill = document.createElement('div');
      formulaPill.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:var(--grade-star, #a855f7); letter-spacing:0.04em; background:rgba(192, 132, 252, 0.14); border:1px solid var(--grade-star, #a855f7); border-radius:6px; padding:2px 8px; white-space:nowrap; overflow:hidden; max-width:95%; text-align:center;';
      formulaPill.textContent = `Formula: ${formulaPattern}`;
      card2.appendChild(formulaPill);

      // Main Answer Input / Display (Clickable & Editable directly or via speech)
      const transcriptInput = document.createElement('textarea');
      transcriptInput.id = `desc-transcript-${row.id}`;
      transcriptInput.placeholder = `Your answer will appear here... (e.g. ${placeholderExample})`;
      transcriptInput.value = savedAnswer || '';
      transcriptInput.style.cssText = 'width:100%; flex:1; min-height:40px; border:none; outline:none; background:transparent; color:var(--clr-text-1) !important; font-size:14px; font-weight:var(--fw-strong); text-align:center; font-family:"Inter",sans-serif; resize:none; padding:4px 6px; box-sizing:border-box; line-height:1.35; margin:2px 0;';
      card2.appendChild(transcriptInput);

      // Bottom Live Validator Strip
      const validatorCard = document.createElement('div');
      validatorCard.id = `desc-validator-${row.id}`;
      validatorCard.style.cssText = 'width:100%; border-radius:6px; padding:4px 8px; font-size:12px; line-height:1.25; box-sizing:border-box; text-align:center; overflow:hidden; white-space:nowrap;';
      card2.appendChild(validatorCard);

      main.appendChild(card2);

      let hasTriggeredSuccess = false;
      const runLiveValidation = (text, isInitial = false) => {
        answeredMap[row.id] = text;
        const valRes = typeof validateDescriptionSentence === 'function' ? validateDescriptionSentence(text, targetDemo) : { valid: false, error: 'Loading validator...' };
        if (valRes.valid) {
          card2.style.borderColor = 'var(--grade-a)';
          card2.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.35)';
          validatorCard.style.background = 'rgba(var(--grade-a-rgb), 0.15)';
          validatorCard.style.border = '1px solid var(--grade-a)';
          validatorCard.style.color = 'var(--clr-text-1)';
          validatorCard.innerHTML = `<span style="font-weight:var(--fw-strong); color:var(--grade-a);">${getSvgIcon('check-circle', 13)} Perfect:</span> ${valRes.adjectives.map(a => `<span style="color:var(--grade-b);font-weight:var(--fw-strong);">${a.word}</span> <span style="color:var(--clr-text-3);">(${a.category})</span>`).join(' → ')}`;
          if (!hasTriggeredSuccess && !isInitial) {
            hasTriggeredSuccess = true;
            playSuccessChime();
            triggerHapticFeedback([40, 30, 60]);
          }
        } else if (text && text.trim().length > 0) {
          hasTriggeredSuccess = false;
          card2.style.borderColor = 'var(--grade-d, #f47c2d)';
          card2.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.35)';
          validatorCard.style.background = 'rgba(244, 124, 45, 0.12)';
          validatorCard.style.border = '1px solid var(--grade-d, #f47c2d)';
          validatorCard.style.color = '#fed7aa';
          validatorCard.innerHTML = `<span style="font-weight:var(--fw-strong); color:var(--grade-d, #f47c2d);">Notice:</span> ${escapeHtml(valRes.error)}`;
        } else {
          hasTriggeredSuccess = false;
          card2.style.borderColor = 'rgba(255, 255, 255, 0.12)';
          card2.style.boxShadow = '0 4px 16px rgba(0,0,0,0.3)';
          validatorCard.style.background = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.08)';
          validatorCard.style.border = '1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25)';
          validatorCard.style.color = '#bae6fd';
          validatorCard.innerHTML = `<span>Pattern: <strong>${formulaPattern}</strong></span>`;
        }
      };

      transcriptInput.addEventListener('input', () => {
        runLiveValidation(transcriptInput.value);
        updateActiveChipOnly(row.id, transcriptInput.value);
        scheduleDebouncedAutoSave(row.id, transcriptInput.value, 800);
      });
      transcriptInput.addEventListener('blur', () => {
        answeredMap[row.id] = transcriptInput.value.trim();
        persistLocalBuffer();
        autoSave(row.id, transcriptInput.value.trim());
      });

      // =========================================================================
      // CARD 3: BOTTOM CONTROL CARD (Photo Capture First -> Swaps to Unified Mic)
      // =========================================================================
      const card3 = document.createElement('div');
      card3.id = `desc-mic-card-${row.id}`;
      card3.className = 'desc-card desc-card-mic notranslate';
      card3.setAttribute('translate', 'no');
      card3.style.cssText = 'width:100% !important; max-width:440px !important; flex:1 1 0 !important; min-height:0 !important; margin:0 auto !important; box-sizing:border-box !important; background:linear-gradient(180deg, rgba(15, 23, 42, 0.85) 0%, rgba(10, 16, 30, 0.98) 100%) !important; border:1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.3) !important; border-radius:12px; display:flex; flex-direction:column; align-items:center; justify-content:center; position:relative; gap:6px; padding:8px 10px; box-shadow:0 4px 16px rgba(0,0,0,0.3);';

      // Upload fallback button (top-left, shown during Camera mode)
      const uploadFallbackBtn = document.createElement('button');
      uploadFallbackBtn.type = 'button';
      uploadFallbackBtn.style.cssText = 'position:absolute; top:8px; left:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); border-radius:6px; color:#cbd5e1; padding:2px 8px; font-size:12px; font-weight:var(--fw-strong); height:20px; cursor:pointer;';
      uploadFallbackBtn.textContent = 'Upload';
      uploadFallbackBtn.addEventListener('click', () => fileInput.click());
      card3.appendChild(uploadFallbackBtn);

      // Accent Flag Toggle in top-right of Card 3 (shown during Mic mode)
      const langSelect = createSpeechFlagToggle();
      langSelect.style.cssText = 'position:absolute; top:8px; right:8px; display:none;';
      card3.appendChild(langSelect);

      // Camera Circular Button (occupies Mic position before photo is taken)
      const camActionBtn = document.createElement('button');
      camActionBtn.type = 'button';
      camActionBtn.className = 'desc-cam-btn-lg';
      camActionBtn.title = 'Take Photo';
      camActionBtn.style.cssText = 'width:clamp(56px, 14vw, 72px); height:clamp(60px, 14vw, 70px); border-radius:50%; border:3px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45); background:linear-gradient(135deg, #0369a1 0%, #0369a1 100%); color:#cccccc; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:all 0.2s cubic-bezier(0.4, 0, 0.2, 1); outline:none; box-shadow:0 4px 12px rgba(0,0,0,0.35); flex-shrink:0; touch-action:manipulation;';
      camActionBtn.innerHTML = getSvgIcon('camera', 26);
      card3.appendChild(camActionBtn);

      const camStatus = document.createElement('div');
      camStatus.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; text-align:center;';
      camStatus.textContent = 'Tap to Take Photo';
      card3.appendChild(camStatus);

      // Unified Mic Control (shown automatically after photo is captured)
      const { micBtn, setListening: setDescMicListening } = createUnifiedMicControl('Speak your description sentence');
      micBtn.style.display = 'none';
      card3.appendChild(micBtn);

      const micStatus = document.createElement('div');
      micStatus.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; text-align:center; display:none;';
      micStatus.textContent = 'Tap to Speak';
      card3.appendChild(micStatus);

      main.appendChild(card3);

      const syncCard3Mode = (hasPhoto) => {
        if (hasPhoto) {
          camActionBtn.style.display = 'none';
          camStatus.style.display = 'none';
          uploadFallbackBtn.style.display = 'none';
          micBtn.style.display = 'flex';
          micStatus.style.display = 'block';
          langSelect.style.display = 'block';
          card3.style.borderColor = 'rgba(148, 163, 184, 0.25)';
        } else {
          abortActiveSpeechSession();
          setDescMicListening(false);
          micBtn.style.display = 'none';
          micStatus.style.display = 'none';
          langSelect.style.display = 'none';
          camActionBtn.style.display = 'flex';
          camStatus.style.display = 'block';
          uploadFallbackBtn.style.display = 'block';
          card3.style.borderColor = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.3)';
        }
      };

      camActionBtn.addEventListener('click', () => {
        if (window._activeCameraStream) {
          snapBtn.click();
        } else {
          startCamera();
        }
      });

      // Hook Card 3 swap into photo capture & retake
      const origUpdatePhotoView = updatePhotoView;
      const syncPhotoAndCard3 = (dataUrl, isInitial = false) => {
        origUpdatePhotoView(dataUrl, isInitial);
        syncCard3Mode(Boolean(dataUrl));
      };
      // Re-bind retake/cancel/snap/fileInput to use syncPhotoAndCard3
      retakeBtn.onclick = () => {
        syncCard3Mode(false);
        startCamera();
      };
      cancelBtn.onclick = () => syncPhotoAndCard3(window._capturedPhotos[row.id] || null, true);
      snapBtn.onclick = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = videoEl.videoWidth || 640;
          canvas.height = videoEl.videoHeight || 480;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          syncPhotoAndCard3(canvas.toDataURL('image/jpeg', 0.85));
        } catch (err) {
          fileInput.click();
        }
      };
      fileInput.onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = (ev) => syncPhotoAndCard3(ev.target.result);
        reader.readAsDataURL(f);
      };

      // Mic Speech Recognition Handler
      micBtn.addEventListener('click', () => {
        if (currentActiveSpeechSession?.isListening()) {
          currentActiveSpeechSession.stop();
          setDescMicListening(false);
          micStatus.innerHTML = '<span style="color:#94a3b8;">Tap to Speak</span>';
          return;
        }

        abortActiveSpeechSession();
        prepareAudioRouteForSpeech();
        setDescMicListening(true);
        micStatus.innerHTML = '<span style="color:var(--primary-tactical, #38bdf8);font-weight:var(--fw-strong);">● Listening... Speak your description</span>';

        currentActiveSpeechSession = createSpeechSession({
          lang: langSelect.value,
          onStart: () => {
            window._isSpeechRecognitionEngaged = true;
          },
          onResult: (transcript, isFinal) => {
            transcriptInput.value = transcript;
            answeredMap[row.id] = transcript;
            updateActiveChipOnly(row.id, transcript);
            runLiveValidation(transcript);
            if (isFinal) {
              autoSave(row.id, transcript);
            }
          },
          onEnd: () => {
            window._isSpeechRecognitionEngaged = false;
            currentActiveSpeechSession = null;
            setDescMicListening(false);
            if (transcriptInput.value && transcriptInput.value.trim().length > 0) {
              micStatus.innerHTML = '<span style="color:var(--grade-a);font-weight:var(--fw-strong);">● Speech Captured</span>';
            } else {
              micStatus.innerHTML = '<span style="color:#94a3b8;">Tap to Speak</span>';
            }
          },
          onError: (err) => {
            console.warn('Speech recognition error:', err);
            window._isSpeechRecognitionEngaged = false;
            currentActiveSpeechSession = null;
            setDescMicListening(false);
            micStatus.innerHTML = `<span style="color:var(--grade-e, #ff0000);">${escapeHtml(typeof err === 'string' ? err : 'Mic Error — Tap to Retry')}</span>`;
            if (typeof err === 'string' && err) showToast(err, 'warning');
          }
        });

        currentActiveSpeechSession.start();
      });

      // Initialize Card 3 state based on whether photo already exists
      syncCard3Mode(Boolean(existingPhoto));

      // Initial State
      updatePhotoView(existingPhoto, true);
      runLiveValidation(savedAnswer || '', true);
    }

    function renderSpeech(area, controlArea, row, savedAnswer, snap = {}) {
      if (!isSpeechSupported()) {
        area.innerHTML = '<div style="color:var(--grade-c); text-align:center; font-size:12px; font-weight:var(--fw-strong);">Speech Unavailable</div>';
        renderWritten(area, controlArea, row, savedAnswer, snap, getVirtualKeyboard());
        return;
      }

      // Spoken Phrase Word-Counter (Unified inside white answer area, matching Written mode)
      const speechTargetPhraseWords = getTargetPhraseWordCount(snap, row);
      let speechWordCounter = null;
      let updateSpeechWordCount = null;
      if (speechTargetPhraseWords >= 2) {
        speechWordCounter = document.createElement('div');
        speechWordCounter.className = 'phrase-word-counter';
        speechWordCounter.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-2); display:inline-flex; align-items:center; gap:5px; padding:2px 8px; border-radius:6px; background:var(--clr-surface-2); border:1px solid var(--clr-border-subtle);';
        updateSpeechWordCount = (val) => {
          const words = (val || '').trim().split(/\s+/).filter(Boolean).length;
          const isDone = words >= speechTargetPhraseWords;
          speechWordCounter.innerHTML = `<span style="color:${isDone ? 'var(--clr-success)' : 'var(--primary-tactical, #38bdf8)'}; font-weight:var(--fw-strong);">${words}</span> / ${speechTargetPhraseWords} words`;
        };
        updateSpeechWordCount(savedAnswer || '');
      }

      const transcriptBox = document.createElement('div');
      transcriptBox.id = `speech-transcript-${row.id}`;
      transcriptBox.style.cssText = 'flex:1; display:flex; align-items:center; justify-content:center; font-size:20px; font-weight:var(--fw-strong); color:#000000 !important; text-align:center; width:100%; word-break:break-word; min-height:50px; text-shadow:none !important; font-family:\'Inter\',sans-serif; margin:auto;';
      if (savedAnswer) transcriptBox.textContent = savedAnswer;
      else transcriptBox.innerHTML = '<span style="color:#94a3b8; font-style:italic;">Listening...</span>';
      area.appendChild(transcriptBox);
      if (savedAnswer) fitAnswerBoxText(transcriptBox, area, [20, 16, 14, 12]);

      // Task Practice Scaffolding: First-Letter Clue (Tasks only, strictly disabled for Exams)
      const isTaskPractice = !(String(testData?.test_type).toLowerCase() === 'exam' || ['EXAM', 'TEST'].includes(testData?.category));
      const isQuizPractice = isTaskPractice; // Backward compatibility
      const targetAns = (snap?.correct_answer || snap?.answer || row?.correct_answer_snapshot || '').trim();
      const primaryTarget = targetAns.split(/[;/,|]/)[0].trim();
      const hasHint = isTaskPractice && primaryTarget.length >= 3;

      if (speechWordCounter || hasHint) {
        const areaFooter = document.createElement('div');
        areaFooter.style.cssText = 'display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:8px; margin-top:4px;';
        if (speechWordCounter) areaFooter.appendChild(speechWordCounter);

        if (hasHint) {
          const hintBtn = document.createElement('button');
          hintBtn.type = 'button';
          hintBtn.className = 'task-hint-btn';
          hintBtn.innerHTML = 'Hint';
          hintBtn.title = 'Get first-letter clue (Task practice only)';
          hintBtn.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:var(--grade-c); background:rgba(var(--grade-c-rgb), 0.14); border:1px solid rgba(var(--grade-c-rgb), 0.45); border-radius:6px; padding:2px 10px; cursor:pointer; transition:all 0.2s;';

          const hintDisplay = document.createElement('div');
          hintDisplay.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); letter-spacing:0.18em; color:var(--grade-c);';
          hintDisplay.style.display = 'none';
          const mask = primaryTarget.split(' ').map(w => {
            if (w.length <= 2) return w;
            return w[0].toUpperCase() + ' ' + '_ '.repeat(w.length - 1).trim();
          }).join('   ');
          hintDisplay.textContent = mask;

          hintBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            hintDisplay.style.display = 'block';
            hintBtn.style.display = 'none';
          });

          areaFooter.appendChild(hintBtn);
          areaFooter.appendChild(hintDisplay);
        }

        area.appendChild(areaFooter);
      }

      const { micBtn, setListening: setSpeechMicListening } = createUnifiedMicControl('Start');
      controlArea.style.width = '100%';
      controlArea.appendChild(micBtn);

      micBtn.addEventListener('click', () => {
        if (currentActiveSpeechSession?.isListening()) {
          currentActiveSpeechSession.stop();
          return;
        }

        // Clean any stale session synchronously before starting
        abortActiveSpeechSession();

        // iOS Audio Route & Focus Guard: Engage mic flag & suspend audioCtx synchronously BEFORE recognition.start()
        prepareAudioRouteForSpeech();

        currentActiveSpeechSession = createSpeechSession({
          lang: 'en-US',
          onStart() {
            window._isSpeechRecognitionEngaged = true;
            if (isStrictRemedialMode() && window._strictRemedialQuestionSeconds) {
              armStrictRemedialQuestionTimer(window._strictRemedialQuestionSeconds);
            }
            setSpeechMicListening(true);
            transcriptBox.innerHTML = '<span style="color:#94a3b8; font-style:italic;">Listening...</span>';
          },
          onResult(interim) {
            transcriptBox.textContent = interim;
            fitAnswerBoxText(transcriptBox, area, [20, 16, 14, 12]);
            if (speechWordCounter && typeof updateSpeechWordCount === 'function') {
              updateSpeechWordCount(interim);
            }
            // Ultra-lightweight interim update: update ONLY active chip (no DOM tree thrashing)
            if (interim && interim.trim()) {
              answeredMap[row.id] = interim.trim();
              updateActiveChipOnly(row.id, interim.trim());
            }
          },
          onFinal(transcript) {
            transcriptBox.textContent = transcript;
            fitAnswerBoxText(transcriptBox, area, [20, 16, 14, 12]);
            if (speechWordCounter && typeof updateSpeechWordCount === 'function') {
              updateSpeechWordCount(transcript);
            }
            answeredMap[row.id] = transcript;
            updateActiveChipOnly(row.id, transcript);
            persistLocalBuffer();
            scheduleDebouncedAutoSave(row.id, transcript, 600);
          },
          onEnd() {
            window._isSpeechRecognitionEngaged = false;
            currentActiveSpeechSession = null;
            setSpeechMicListening(false);

            // Fail-safe commit: If interim transcript exists in box but onFinal never fired, commit it!
            const boxText = (transcriptBox.textContent || '').trim();
            if (boxText && !boxText.includes('Listening...') && !boxText.includes('Tap to Speak')) {
              if (!answeredMap[row.id] || answeredMap[row.id] !== boxText) {
                answeredMap[row.id] = boxText;
                updateActiveChipOnly(row.id, boxText);
                persistLocalBuffer();
                scheduleDebouncedAutoSave(row.id, boxText, 600);
              }
            }
          },
          onError(msg) {
            window._isSpeechRecognitionEngaged = false;
            currentActiveSpeechSession = null;
            setSpeechMicListening(false);

            // Suppress disruptive toasts for normal stops or intentional aborts
            const isNormalStop = !msg || msg.includes('stopped') || msg.includes('aborted');
            if (isNormalStop) {
              return;
            }
            showToast(msg, 'warning');
          }
        });
        currentActiveSpeechSession.start();
      });
    }

    const _monologueQuickCheckCache = {};
    window._monologueAudioScoresByQ = window._monologueAudioScoresByQ || {};
    window._monologuePendingTranscriptions = window._monologuePendingTranscriptions || new Map();
    window._monologueAudioPayloadsByQ = window._monologueAudioPayloadsByQ || new Map();

    async function transcribeMonologueAudioBlob(targetRow, targetSnap, audioPayload, existingHint = '') {
      if (!targetRow?.id || !audioPayload?.base64) return null;
      window._monologueAudioPayloadsByQ.set(targetRow.id, audioPayload);
      const qPrompt = targetSnap?.question_text || targetSnap?.questionText || targetSnap?.question || targetSnap?.text || '';
      const topicName = targetSnap?.topic || testData?.title || 'Storytelling';
      const cleanHint = String(existingHint || '').trim();
      const isHintPlaceholder = !cleanHint || /^\[Audio Recorded[^\]]*\]$/i.test(cleanHint);
      const task = (async () => {
        try {
          const sb = await getSupabase();
          const { data: qcRes, error: qcErr } = await sb.functions.invoke('speech-evaluation', {
            body: {
              mode: 'quick_check',
              topic: topicName,
              question: qPrompt,
              answer: isHintPlaceholder ? '' : cleanHint,
              audio_base64: audioPayload.base64,
              audio_mime_type: audioPayload.mimeType || 'audio/webm'
            }
          });
          if (!qcErr && qcRes?.success && qcRes?.data) {
            const aiTranscript = String(qcRes.data.transcript || '').trim();
            if (qcRes.data.scores) {
              window._monologueAudioScoresByQ[targetRow.id] = qcRes.data.scores;
            }
            const curSaved = String(answeredMap[targetRow.id] || '').trim();
            const curIsPlaceholder = !curSaved || /^\[Audio Recorded[^\]]*\]$/i.test(curSaved);
            if (curIsPlaceholder && aiTranscript && !/^\[Audio Recorded[^\]]*\]$/i.test(aiTranscript)) {
              answeredMap[targetRow.id] = aiTranscript;
              if (window.answeredMap) window.answeredMap[targetRow.id] = aiTranscript;
              updateActiveChipOnly(targetRow.id, aiTranscript);
              persistLocalBuffer();
              await autoSave(targetRow.id, aiTranscript);
              try {
                await sb.from('attempt_answers').update({
                  student_answer: aiTranscript,
                  updated_at: new Date().toISOString()
                }).eq('id', targetRow.id);
              } catch (_) {}
              const rb = document.getElementById(`mono-row-status-${targetRow.id}`);
              if (rb && !rb.querySelector('.mono-rec-dot')) {
                rb.innerHTML = `<span style="color:var(--grade-a); font-size:16px; font-weight:var(--fw-strong);" title="Answered">✔</span>`;
              }
              return aiTranscript;
            }
            return aiTranscript || cleanHint;
          }
        } catch (err) {
          console.warn('[Monologue] Background audio transcription failed:', err);
        } finally {
          window._monologuePendingTranscriptions.delete(targetRow.id);
        }
        const rb = document.getElementById(`mono-row-status-${targetRow.id}`);
        if (rb && !rb.querySelector('.mono-rec-dot') && /^\[Audio Recorded[^\]]*\]$/i.test((answeredMap[targetRow.id] || '').trim())) {
          rb.innerHTML = `<span style="color:var(--grade-c); font-size:16px; font-weight:var(--fw-strong);" title="Transcription retry queued">⚠</span>`;
        }
        return null;
      })();
      window._monologuePendingTranscriptions.set(targetRow.id, task);
      return task;
    }

    function renderMonologue(area, controlArea, row, savedAnswer, snap = {}, questionIdx = 0) {
      const minWords = Math.max(30, Number(snap?.min_words || 30));
      const isDailyTask = !(String(testData?.test_type).toLowerCase() === 'exam' || ['EXAM', 'TEST'].includes(testData?.category));

      const transcriptBox = document.createElement('div');
      transcriptBox.id = `speech-transcript-${row.id}`;
      transcriptBox.style.cssText = 'flex:1; display:flex; align-items:flex-start; justify-content:flex-start; font-size:16px; font-weight:var(--fw-strong); color:#000000 !important; text-align:left; width:100%; word-break:break-word; overflow-y:auto; line-height:1.45; text-shadow:none !important; font-family:\'Inter\',sans-serif; margin:0; padding:4px;';

      const tipBox = document.createElement('div');
      tipBox.className = 'monologue-grammar-tip';
      tipBox.style.display = 'none';

      const renderTranscriptWithHighlights = (rawText, qcResult) => {
        const clean = String(rawText || '').trim();
        if (!clean) {
          transcriptBox.style.alignItems = 'center';
          transcriptBox.style.justifyContent = 'center';
          transcriptBox.style.textAlign = 'center';
          transcriptBox.innerHTML = '<span style="color:#94a3b8; font-style:italic; font-size:14px;">Tap Start below and tell this part of your story...</span>';
          tipBox.style.display = 'none';
          tipBox.innerHTML = '';
          return;
        }
        transcriptBox.style.alignItems = 'flex-start';
        transcriptBox.style.justifyContent = 'flex-start';
        transcriptBox.style.textAlign = 'left';

        const errors = Array.isArray(qcResult?.errors) ? qcResult.errors : [];
        let html = escapeHtml(clean);
        if (errors.length > 0) {
          for (const err of errors) {
            const phrase = String(err?.phrase || '').trim();
            if (!phrase) continue;
            const escPhrase = escapeHtml(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            try {
              const re = new RegExp(escPhrase, 'i');
              html = html.replace(re, (m) => `<mark class="monologue-err-mark">${m}</mark>`);
            } catch (_) {}
          }
        }
        transcriptBox.innerHTML = `<div>${html}</div>`;
        fitAnswerBoxText(transcriptBox, area, [16, 14, 12]);

        if (qcResult?.tip) {
          tipBox.innerHTML = `<span style="flex-shrink:0;">⚠️</span><span><strong>Grammar tip:</strong> ${escapeHtml(qcResult.tip)}</span>`;
          tipBox.style.display = 'flex';
        } else {
          tipBox.style.display = 'none';
          tipBox.innerHTML = '';
        }
      };

      const renderRecordingWave = (wordCountVal) => {
        transcriptBox.style.alignItems = 'center';
        transcriptBox.style.justifyContent = 'center';
        transcriptBox.style.textAlign = 'center';
        tipBox.style.display = 'none';
        transcriptBox.innerHTML = `
          <div class="monologue-recording-wave">
            <div class="monologue-wave-pill">
              <span></span><span></span><span></span><span></span><span></span>
              <span></span><span></span><span></span><span></span><span></span>
              <span></span><span></span><span></span>
            </div>
            <div style="font-size:14px; font-weight:var(--fw-strong); color:var(--clr-text-1);">● Recording your story...</div>
            <div id="mono-live-words-${row.id}" style="font-size:14px; font-weight:var(--fw-strong); color:#0369a1; background:#e0f2fe; border:1px solid #bae6fd; height:30px; display:inline-flex; align-items:center; padding:0 10px; border-radius:999px;">${wordCountVal} / ${minWords}+ words</div>
          </div>
        `;
      };

      const cachedInitQc = _monologueQuickCheckCache[row.id];
      const initialQc = (cachedInitQc && cachedInitQc.text === (savedAnswer || '').trim()) ? cachedInitQc.result : null;
      renderTranscriptWithHighlights(savedAnswer, initialQc);
      area.appendChild(transcriptBox);
      area.appendChild(tipBox);

      const areaFooter = document.createElement('div');
      areaFooter.style.cssText = 'display:flex; align-items:center; justify-content:space-between; width:100%; gap:8px; margin-top:2px; flex-shrink:0;';

      const wordCounter = document.createElement('div');
      wordCounter.className = 'phrase-word-counter';
      wordCounter.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-2); display:inline-flex; align-items:center; gap:5px; padding:2px 8px; border-radius:6px; background:var(--clr-surface-2); border:1px solid var(--clr-border-subtle);';
      const updateWordCounter = (val) => {
        const words = (val || '').trim().split(/\s+/).filter(Boolean).length;
        const isDone = words >= minWords;
        wordCounter.innerHTML = `<span style="color:${isDone ? 'var(--clr-success)' : 'var(--primary-tactical, #38bdf8)'}; font-weight:var(--fw-strong);">${words}</span> / ${minWords}+ words`;
        const livePill = document.getElementById(`mono-live-words-${row.id}`);
        if (livePill) {
          livePill.textContent = `${words} / ${minWords}+ words`;
        }
        return words;
      };
      updateWordCounter(savedAnswer || '');

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.textContent = 'Clear';
      clearBtn.style.cssText = 'font-size:12px; font-weight:var(--fw-strong); color:#ef4444; background:#fee2e2; border:1px solid #fca5a5; border-radius:6px; padding:2px 10px; cursor:pointer;';
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        abortActiveSpeechSession();
        answeredMap[row.id] = '';
        delete _monologueQuickCheckCache[row.id];
        renderTranscriptWithHighlights('', null);
        updateWordCounter('');
        updateActiveChipOnly(row.id, '');
        persistLocalBuffer();
        scheduleDebouncedAutoSave(row.id, '', 400);
      });

      areaFooter.appendChild(wordCounter);
      areaFooter.appendChild(clearBtn);
      area.appendChild(areaFooter);

      if (!isSpeechSupported()) {
        const fallbackInput = document.createElement('textarea');
        fallbackInput.placeholder = 'Speech unavailable. Type your story answer here...';
        fallbackInput.value = savedAnswer || '';
        fallbackInput.style.cssText = 'width:100%; height:100%; border:none; outline:none; resize:none; font-size:16px; font-weight:var(--fw-strong); color:#000; background:transparent;';
        fallbackInput.addEventListener('input', () => {
          const val = fallbackInput.value.trim();
          answeredMap[row.id] = val;
          updateWordCounter(val);
          updateActiveChipOnly(row.id, val);
          scheduleDebouncedAutoSave(row.id, val, 600);
        });
        transcriptBox.innerHTML = '';
        transcriptBox.appendChild(fallbackInput);
        return;
      }

      const { micBtn: speakBtn, setListening: setSpeakButtonState } = createUnifiedMicControl('Start');
      speakBtn.classList.add('has-mono-progress');
      controlArea.style.width = '100%';
      controlArea.appendChild(speakBtn);

      let basePrefix = '';
      let activeAudioRec = null;
      let desktopMonoTimer = null;
      let desktopMonoStartMs = 0;

      const archiveAudioToDrive = async (audioPayload) => {
        if (!audioPayload?.base64) return;
        try {
          if (!window.__studentNis && session?.student_id) {
            if (session.nis) {
              window.__studentNis = String(session.nis).trim();
            } else {
              try {
                const sb = await getSupabase();
                const { data: stRow } = await sb.from('students').select('nis, name').eq('id', session.student_id).maybeSingle();
                if (stRow?.nis) window.__studentNis = String(stRow.nis).trim();
                if (stRow?.name) window.__studentName = String(stRow.name).trim();
              } catch (_) {}
            }
          }
          const stName = session?.student_name || session?.name || window.__studentName || 'Student';
          const stNis = session?.nis || window.__studentNis || '';
          const rawTitle = String(testData?.title || testData?.shell_code || 'Storytelling').trim();
          const instCode = String(session?.institution_name || session?.institution_code || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
          const progLabel = String(session?.program_name || 'Camp').replace(new RegExp(`^${instCode}\\s+`, 'i'), '').trim() || 'Camp';
          const batchLabel = String(session?.batch_name || '').replace(new RegExp(`^(?:${instCode}\\s+)?(?:${progLabel}\\s+)?`, 'i'), '').trim();
          let derivedClassName = String(testData?.class_name || testData?.classes?.name || '').trim();
          if (!derivedClassName) {
            const mCls = rawTitle.match(/(?:^|\s)((?:1st|2nd|3rd|First|Second|Third)\s+(?:Storytelling|Speaking|Grammar|Vocabulary|Pronunciation))/i);
            derivedClassName = mCls ? mCls[1].trim() : 'Storytelling';
          }
          derivedClassName = derivedClassName.replace(new RegExp(`^${progLabel}\\s+`, 'i'), '').trim();
          const ord = Number(testData?.display_order || 0);
          const topicFolder = ord > 0
            ? `Test ${String(ord).padStart(2, '0')}`
            : (String(testData?.shell_code || rawTitle).trim() || 'Test');
          syncToSheets('uploadAudio', {
            institution: instCode,
            program: progLabel,
            batch: batchLabel,
            className: derivedClassName,
            topicFolder,
            studentNis: stNis,
            studentName: stName,
            testCode: testData?.shell_code || rawTitle,
            questionNumber: questionIdx + 1,
            base64: audioPayload.base64,
            mimeType: audioPayload.mimeType || 'audio/webm'
          }).catch(() => {});
        } catch (_) {}
      };

      const runQuickCheckAfterStop = async (finalText, audioPayload = null) => {
        const clean = String(finalText || '').trim();
        if (audioPayload?.base64) {
          archiveAudioToDrive(audioPayload);
        }
        const isPlaceholder = !clean || /^\[Audio Recorded[^\]]*\]$/i.test(clean);
        if (audioPayload?.base64) {
          if (isPlaceholder) {
            const rb = document.getElementById(`mono-row-status-${row.id}`);
            if (rb) {
              rb.innerHTML = `<span style="color:#0369a1; font-size:14px; font-weight:var(--fw-strong);" title="Transcribing audio...">⏳</span>`;
            }
          }
          transcribeMonologueAudioBlob(row, snap, audioPayload, clean);
        }
        renderTranscriptWithHighlights(clean, null);
        tipBox.style.display = 'none';
      };

      let androidAudioTimer = null;
      let androidAudioStartMs = 0;
      const MONO_MIN_SEC = isDailyTask ? 30 : 180;
      const MONO_MAX_SEC = isDailyTask ? 180 : 0;

      const getMonoGradeStage = (pct) => {
        if (pct >= 80) return '#0369a1'; // Grade A (Blue)
        if (pct >= 60) return '#0d9488'; // Grade B (Teal)
        if (pct >= 40) return '#b58900'; // Grade C (Yellow)
        if (pct >= 20) return '#f47c2d'; // Grade D (Orange)
        return '#ef4444';                // Grade E (Red)
      };

      const formatClock = (sec) => {
        const s = Math.max(0, Math.floor(sec));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      };

      const renderMonoStandbyButton = () => {
        speakBtn.classList.remove('listening', 'is-ready-blue');
        speakBtn.innerHTML = `<span class="mono-rec-left">${UNIFIED_MIC_IDLE_SVG}<span>Start</span></span><span class="mono-rec-time">00:00 / ${formatClock(MONO_MIN_SEC)}</span>`;
      };

      const updateMonoSpeakProgressBar = (sec) => {
        const pct = Math.min(100, Math.round((sec / Math.max(1, MONO_MIN_SEC)) * 100));
        const stageColor = getMonoGradeStage(pct);
        const isReady = sec >= MONO_MIN_SEC;
        speakBtn.classList.add('listening');
        speakBtn.classList.toggle('is-ready-blue', isReady);
        let fillEl = speakBtn.querySelector('.mono-rec-fill');
        let leftEl = speakBtn.querySelector('.mono-rec-left');
        let timeEl = speakBtn.querySelector('.mono-rec-time');
        if (!fillEl || !leftEl || !timeEl) {
          speakBtn.innerHTML = `<span class="mono-rec-fill"></span><span class="mono-rec-left">${UNIFIED_MIC_ACTIVE_SVG}<span class="mono-rec-lbl"></span></span><span class="mono-rec-time"></span>`;
          fillEl = speakBtn.querySelector('.mono-rec-fill');
          leftEl = speakBtn.querySelector('.mono-rec-left');
          timeEl = speakBtn.querySelector('.mono-rec-time');
        }
        fillEl.style.width = `${pct}%`;
        fillEl.style.backgroundColor = stageColor;
        const lblEl = leftEl.querySelector('.mono-rec-lbl');
        if (lblEl) lblEl.textContent = isReady ? `STOP · ${pct}% ✓` : `STOP · ${pct}%`;
        timeEl.textContent = `${formatClock(sec)} / ${formatClock(MONO_MIN_SEC)}`;
      };

      renderMonoStandbyButton();

      const resetRowToActiveDot = (rowBadge) => {
        if (rowBadge) rowBadge.innerHTML = `<span class="mono-rec-dot" title="Active / Ready"></span>`;
      };

      speakBtn.addEventListener('click', async () => {
        if (androidAudioTimer) {
          clearInterval(androidAudioTimer);
          androidAudioTimer = null;
          setSpeakButtonState(false);
          const rec = activeAudioRec;
          activeAudioRec = null;
          const durSec = Math.max(1, Math.round((Date.now() - androidAudioStartMs) / 1000));
          const rowBadge = document.getElementById(`mono-row-status-${row.id}`);
          if (durSec < MONO_MIN_SEC) {
            if (rec) rec.abort();
            window._isSpeechRecognitionEngaged = false;
            renderMonoStandbyButton();
            resetRowToActiveDot(rowBadge);
            renderTranscriptWithHighlights((answeredMap[row.id] || '').trim(), null);
            showToast(`Minimum recording is ${MONO_MIN_SEC} seconds (${durSec}s recorded). Please record again.`, 'warning');
            return;
          }
          const audioPayload = rec ? await rec.stop() : null;
          window._isSpeechRecognitionEngaged = false;
          if (audioPayload) {
            const existingText = (answeredMap[row.id] || '').trim();
            const isExistingReal = existingText && !/^\[Audio Recorded[^\]]*\]$/i.test(existingText);
            const ansText = (window._monoReRecordMode || !isExistingReal)
              ? `[Audio Recorded • ${durSec}s]`
              : existingText;
            answeredMap[row.id] = ansText;
            updateActiveChipOnly(row.id, ansText);
            if (rowBadge) {
              rowBadge.innerHTML = `<span style="color:#0369a1; font-size:14px; font-weight:var(--fw-strong);" title="Transcribing audio...">⏳</span>`;
            }
            persistLocalBuffer();
            scheduleDebouncedAutoSave(row.id, ansText, 400);
            runQuickCheckAfterStop(ansText, audioPayload);
            window._monoReRecordMode = false;
            if (questionIdx + 1 < answerRows.length) {
              setTimeout(() => renderQuestion(questionIdx + 1), 350);
            } else {
              setTimeout(() => renderQuestion(questionIdx), 350);
            }
          } else {
            resetRowToActiveDot(rowBadge);
            renderTranscriptWithHighlights((answeredMap[row.id] || '').trim(), null);
            showToast('Recording too short or empty. Please try again.', 'warning');
          }
          return;
        }
        if (currentActiveSpeechSession?.isListening()) {
          currentActiveSpeechSession.stop();
          return;
        }

        abortActiveSpeechSession();
        if (activeAudioRec) { activeAudioRec.abort(); activeAudioRec = null; }
        basePrefix = (answeredMap[row.id] || '').trim();
        prepareAudioRouteForSpeech();

        const isAndroid = /Android/i.test(navigator.userAgent || '');
        if (isAndroid) {
          activeAudioRec = createCompressedAudioRecorder({
            audioBitsPerSecond: 16000,
            maxSilenceMs: 6000,
            onSilence() {
              if (androidAudioTimer) { clearInterval(androidAudioTimer); androidAudioTimer = null; }
              if (activeAudioRec) { activeAudioRec.abort(); activeAudioRec = null; }
              window._isSpeechRecognitionEngaged = false;
              setSpeakButtonState(false);
              resetRowToActiveDot(document.getElementById(`mono-row-status-${row.id}`));
              renderTranscriptWithHighlights((answeredMap[row.id] || '').trim(), null);
              showToast('No voice detected for 6 seconds! Please speak clearly and record again.', 'warning');
            }
          });
          const started = await activeAudioRec.start();
          if (!started) {
            activeAudioRec = null;
            window._isSpeechRecognitionEngaged = false;
            showToast('Microphone permission denied or unavailable.', 'warning');
            return;
          }
          window._isSpeechRecognitionEngaged = true;
          setSpeakButtonState(true);
          androidAudioStartMs = Date.now();
          renderRecordingWave(0);
          updateMonoSpeakProgressBar(0);
          const rowBadge = document.getElementById(`mono-row-status-${row.id}`);
          if (rowBadge) {
            rowBadge.innerHTML = `<span style="display:inline-block; font-size:12px; font-weight:var(--fw-strong); padding:2px 5px; border-radius:999px; background:rgba(239,68,68,0.12); color:var(--grade-e); border:1px solid var(--grade-e);">00:00</span>`;
          }
          const livePill = document.getElementById(`mono-live-words-${row.id}`);
          if (livePill) livePill.textContent = `00:00 / ${formatClock(MONO_MIN_SEC)}`;
          androidAudioTimer = setInterval(() => {
            const sec = Math.floor((Date.now() - androidAudioStartMs) / 1000);
            const mm = String(Math.floor(sec / 60)).padStart(2, '0');
            const ss = String(sec % 60).padStart(2, '0');
            updateMonoSpeakProgressBar(sec);
            const rb = document.getElementById(`mono-row-status-${row.id}`);
            if (rb) rb.innerHTML = `<span style="display:inline-block; font-size:12px; font-weight:var(--fw-strong); padding:2px 5px; border-radius:999px; background:rgba(239,68,68,0.12); color:var(--grade-e); border:1px solid var(--grade-e);">${mm}:${ss}</span>`;
            const p = document.getElementById(`mono-live-words-${row.id}`);
            if (p) p.textContent = `${mm}:${ss} / ${isDailyTask ? '03:00' : formatClock(MONO_MIN_SEC)}`;
            if (MONO_MAX_SEC > 0 && sec >= MONO_MAX_SEC) {
              speakBtn.click();
            }
          }, 500);
          return;
        }

        activeAudioRec = createCompressedAudioRecorder({ audioBitsPerSecond: 16000 });
        activeAudioRec.start().catch(() => {});

        currentActiveSpeechSession = createSpeechSession({
          lang: 'en-US',
          continuous: true,
          onStart() {
            window._isSpeechRecognitionEngaged = true;
            setSpeakButtonState(true);
            const initWords = (basePrefix || '').split(/\s+/).filter(Boolean).length;
            renderRecordingWave(initWords);
            desktopMonoStartMs = Date.now();
            updateMonoSpeakProgressBar(0);
            if (desktopMonoTimer) clearInterval(desktopMonoTimer);
            desktopMonoTimer = setInterval(() => {
              const sec = Math.floor((Date.now() - desktopMonoStartMs) / 1000);
              updateMonoSpeakProgressBar(sec);
            }, 500);
          },
          onResult(interim) {
            const combined = [basePrefix, interim].filter(Boolean).join(' ').trim();
            updateWordCounter(combined);
            if (combined) {
              answeredMap[row.id] = combined;
              updateActiveChipOnly(row.id, combined);
            }
          },
          onFinal(transcript) {
            const combined = [basePrefix, transcript].filter(Boolean).join(' ').trim();
            updateWordCounter(combined);
            answeredMap[row.id] = combined;
            updateActiveChipOnly(row.id, combined);
            persistLocalBuffer();
            scheduleDebouncedAutoSave(row.id, combined, 600);
          },
          async onEnd() {
            if (desktopMonoTimer) { clearInterval(desktopMonoTimer); desktopMonoTimer = null; }
            window._isSpeechRecognitionEngaged = false;
            currentActiveSpeechSession = null;
            renderMonoStandbyButton();
            const rec = activeAudioRec;
            activeAudioRec = null;
            const audioPayload = rec ? await rec.stop() : null;
            const finalAns = (answeredMap[row.id] || '').trim() || (audioPayload ? '[Audio Recorded]' : '');
            if (finalAns) {
              answeredMap[row.id] = finalAns;
              updateActiveChipOnly(row.id, finalAns);
              persistLocalBuffer();
              scheduleDebouncedAutoSave(row.id, finalAns, 400);
            }
            runQuickCheckAfterStop(finalAns, audioPayload);
            if (finalAns) {
              window._monoReRecordMode = false;
              const nextIdx = questionIdx + 1 < answerRows.length ? questionIdx + 1 : questionIdx;
              setTimeout(() => renderQuestion(nextIdx), 350);
            }
          },
          async onError(msg) {
            if (desktopMonoTimer) { clearInterval(desktopMonoTimer); desktopMonoTimer = null; }
            window._isSpeechRecognitionEngaged = false;
            currentActiveSpeechSession = null;
            renderMonoStandbyButton();
            const rec = activeAudioRec;
            activeAudioRec = null;
            const audioPayload = rec ? await rec.stop() : null;
            const finalAns = (answeredMap[row.id] || '').trim();
            const isNormalStop = !msg || msg.includes('stopped') || msg.includes('aborted');
            if (isNormalStop) {
              runQuickCheckAfterStop(finalAns, audioPayload);
              return;
            }
            if (!finalAns && audioPayload?.base64) {
              answeredMap[row.id] = '[Audio Recorded]';
              persistLocalBuffer();
              runQuickCheckAfterStop('[Audio Recorded]', audioPayload);
              return;
            }
            renderTranscriptWithHighlights(finalAns, null);
            showToast(msg, 'warning');
          }
        });
        currentActiveSpeechSession.start();
      });
    }

    let _persistBufferTimer = null;
    let _autoSaveTimer = null;

    function persistLocalBuffer() {
      if (_persistBufferTimer) {
        clearTimeout(_persistBufferTimer);
        _persistBufferTimer = null;
      }
      if (typeof attemptData !== 'undefined' && attemptData?.id) {
        try {
          localStorage.setItem(`topscore_local_answers_${attemptData.id}`, JSON.stringify(answeredMap));
        } catch (e) {
          console.warn('[WriteAheadBuffer] Failed to persist answers to localStorage:', e);
        }
      }
    }

    function scheduleDebouncedPersist(delay = 400) {
      if (_persistBufferTimer) clearTimeout(_persistBufferTimer);
      _persistBufferTimer = setTimeout(() => {
        _persistBufferTimer = null;
        if (typeof attemptData !== 'undefined' && attemptData?.id) {
          try {
            localStorage.setItem(`topscore_local_answers_${attemptData.id}`, JSON.stringify(answeredMap));
          } catch (e) {
            console.warn('[WriteAheadBuffer] Debounced persist failed:', e);
          }
        }
      }, delay);
    }

    function scheduleDebouncedAutoSave(attemptAnswerId, studentAnswer, delay = 800) {
      scheduleDebouncedPersist(400);
      if (_autoSaveTimer) clearTimeout(_autoSaveTimer);
      const statusText = document.getElementById('sync-status-text');
      const syncDot = document.getElementById('sync-dot');
      if (statusText) statusText.textContent = 'Typing…';
      if (syncDot) syncDot.style.background = '#38bdf8';
      _autoSaveTimer = setTimeout(() => {
        _autoSaveTimer = null;
        autoSave(attemptAnswerId, studentAnswer);
      }, delay);
    }

    async function autoSave(attemptAnswerId, studentAnswer) {
      persistLocalBuffer();
      const statusText = document.getElementById('sync-status-text');
      const syncDot = document.getElementById('sync-dot');
      if (statusText) statusText.textContent = 'Saved';
      if (syncDot) syncDot.style.background = 'var(--clr-success)';
    }

    // Flush local buffer before unload
    window.addEventListener('beforeunload', () => {
      saveCurrentAnswer();
      persistLocalBuffer();
    });

    // Network resilience: Answers are always buffered locally in localStorage
    window.addEventListener('offline', () => {
      const statusText = document.getElementById('sync-status-text');
      const syncDot = document.getElementById('sync-dot');
      if (statusText) statusText.textContent = 'Offline (Buffered)';
      if (syncDot) syncDot.style.background = 'var(--clr-warning)';
      if (typeof showToast === 'function') {
        showToast('Connection lost. Answers are buffered locally and safe.', 'warning');
      }
    });

    window.addEventListener('online', () => {
      persistLocalBuffer();
      const statusText = document.getElementById('sync-status-text');
      const syncDot = document.getElementById('sync-dot');
      if (statusText) statusText.textContent = 'Saved';
      if (syncDot) syncDot.style.background = 'var(--clr-success)';
      resyncExamTimerAfterInterruption();
    });

    window.toggleMatrixPopup = function() {};

    function saveCurrentAnswer() {
      if (window._questionPacingTimer) clearTimeout(window._questionPacingTimer);
      const row = answerRows[currentIndex];
      if (!row) return;

      // 1. Written Input
      const writtenEl = document.getElementById(`written-${row.id}`);
      if (writtenEl && writtenEl.value != null && writtenEl.value.trim()) {
        answeredMap[row.id] = writtenEl.value.trim();
      }

      // 2. Spoken / Speech Recognition Transcript Box
      const transcriptEl = document.getElementById(`speech-transcript-${row.id}`) || document.getElementById(`speech-text-${row.id}`);
      if (transcriptEl) {
        const text = (transcriptEl.textContent || transcriptEl.value || '').trim();
        const isPlaceholder = !text ||
          text.includes('Listening...') ||
          text.includes('Tap to Speak') ||
          text.includes('Tap Record below') ||
          text.includes('Listening to your story');
        if (!isPlaceholder) {
          answeredMap[row.id] = text;
        }
      }

      // 3. Selection / Dropdown
      const dd = document.getElementById(`dropdown-${row.id}`);
      if (dd && dd.value != null && dd.value.trim()) {
        answeredMap[row.id] = dd.value.trim();
      }

      // 4. Description / Point & Speak Transcript Input
      const descEl = document.getElementById(`desc-transcript-${row.id}`);
      if (descEl && descEl.value != null && descEl.value.trim()) {
        answeredMap[row.id] = descEl.value.trim();
      }

      persistLocalBuffer();
    }

    // —— Direct Submit (Zero Confirmation Modal) ——
    function openSubmitModal() {
      cancelMcAutoAdvance();
      abortActiveSpeechSession();
      saveCurrentAnswer();
      const activeMap = window.answeredMap || answeredMap;
      const answered = allAnswerRows.filter(r => hasAnswer(activeMap[r.id])).length;
      const total = allAnswerRows.length;
      const unanswered = total - answered;

      if (unanswered > 0) {
        showToast(`Please answer all ${total} questions before submitting (${unanswered} remaining).`, 'warning');
        jumpToNextUnanswered();
        return;
      }

      // Unlock Bonus Round only after all 100 core questions are answered
      if (unanswered === 0 && Array.isArray(window._bonusRoundRows) && window._bonusRoundRows.length > 0 && !window._bonusRoundUnlocked) {
        window._bonusRoundUnlocked = true;
        const firstBonusIdx = allAnswerRows.length;
        allAnswerRows = [...allAnswerRows, ...window._bonusRoundRows];
        window.allAnswerRows = allAnswerRows;
        answerRows = [...answerRows, ...window._bonusRoundRows];
        if (typeof renderQuestionMap === 'function') renderQuestionMap();
        renderQuestion(firstBonusIdx);
        return;
      }

      document.getElementById('submit-modal')?.classList.add('hidden');
      doSubmit(false);
    }

    function jumpToNextUnanswered() {
      saveCurrentAnswer();
      const activeMap = window.answeredMap || answeredMap;

      const isPhased = Number(testData?.payload?.per_question_seconds || 0) > 0;
      const activePhase = isPhased && answerRows[currentIndex] ? getRowPhaseKey(answerRows[currentIndex]) : null;

      // 1. Check if there is an unanswered question in the current section/phase starting after currentIndex
      let targetLocalIdx = -1;
      for (let i = currentIndex + 1; i < answerRows.length; i++) {
        const r = answerRows[i];
        if (activePhase && getRowPhaseKey(r) !== activePhase) continue;
        if (!hasAnswer(activeMap[r.id])) {
          targetLocalIdx = i;
          break;
        }
      }

      // 2. If not found after currentIndex, wrap around in the current section/phase (from 0 to currentIndex)
      if (targetLocalIdx === -1) {
        for (let i = 0; i <= currentIndex; i++) {
          const r = answerRows[i];
          if (activePhase && getRowPhaseKey(r) !== activePhase) continue;
          if (!hasAnswer(activeMap[r.id])) {
            targetLocalIdx = i;
            break;
          }
        }
      }

      if (targetLocalIdx !== -1) {
        renderQuestion(targetLocalIdx);
        // Calculate global question number
        let globalNum = targetLocalIdx + 1;
        if (testsections && testsections.length > 1) {
          let countBefore = 0;
          for (let s = 0; s < currentSectionIndex; s++) {
            const sec = testsections[s];
            countBefore += allAnswerRows.filter(r => {
              let snap = r.question_snapshot;
              if (typeof snap === 'string') { try { snap = JSON.parse(snap); } catch { snap = {}; } }
              return (snap?.section_id || 'default') === sec.id;
            }).length;
          }
          globalNum = countBefore + targetLocalIdx + 1;
        }
        showToast(`Jumped to Question ${globalNum}`, 'info');
      } else if (testsections && testsections.length > 1) {
        // 3. Current section is completely answered! Look across allAnswerRows for other sections
        const nextUnansweredRow = allAnswerRows.find(r => !hasAnswer(activeMap[r.id]));
        if (nextUnansweredRow) {
          let snap = nextUnansweredRow.question_snapshot;
          if (typeof snap === 'string') { try { snap = JSON.parse(snap); } catch { snap = {}; } }
          const targetSecId = snap?.section_id || 'default';
          const targetSecIdx = testsections.findIndex(s => s.id === targetSecId);

          if (targetSecIdx >= 0) {
            const secRows = allAnswerRows.filter(r => {
              let s = r.question_snapshot;
              if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = {}; } }
              return (s?.section_id || 'default') === targetSecId;
            });
            const localIdx = secRows.findIndex(r => r.id === nextUnansweredRow.id);
            const globalIdx = allAnswerRows.findIndex(r => r.id === nextUnansweredRow.id);

            startSection(targetSecIdx, Math.max(0, localIdx));
            showToast(`Jumped to Question ${globalIdx + 1} (${testsections[targetSecIdx].title || `Section ${targetSecIdx + 1}`})`, 'info');
          }
        } else {
          showToast(`All ${allAnswerRows.length} questions answered! Great job!`, 'success');
        }
      } else {
        showToast('All questions answered! Great job!', 'success');
      }

      if (window.toggleMatrixPopup) window.toggleMatrixPopup(false);
    }

    document.getElementById('btn-sidebar-jump-unanswered')?.addEventListener('click', () => {
      jumpToNextUnanswered();
    });

    document.getElementById('btn-giveup-flag')?.addEventListener('click', () => {
      saveCurrentAnswer();
      openSubmitModal();
    });

    document.getElementById('btn-matrix-giveup-submit')?.addEventListener('click', () => {
      if (window.toggleMatrixPopup) window.toggleMatrixPopup(false);
      saveCurrentAnswer();
      openSubmitModal();
    });

    document.getElementById('cancel-submit-btn')?.addEventListener('click', (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      document.getElementById('submit-modal')?.classList.add('hidden');
    });

    document.getElementById('cancel-ready-btn')?.addEventListener('click', (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      document.getElementById('submit-modal')?.classList.add('hidden');
    });

    document.getElementById('close-submit-modal-btn')?.addEventListener('click', (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      document.getElementById('submit-modal')?.classList.add('hidden');
    });

    document.getElementById('confirm-submit-btn')?.addEventListener('click', async (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      document.getElementById('submit-modal')?.classList.add('hidden');
      await doSubmit(false);
    });

    document.getElementById('btn-jump-incomplete-action')?.addEventListener('click', (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      document.getElementById('submit-modal')?.classList.add('hidden');
      jumpToNextUnanswered();
    });

    document.getElementById('danger-submit-btn')?.addEventListener('click', async (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      document.getElementById('submit-modal')?.classList.add('hidden');
      await doSubmit(false);
    });

    document.getElementById('global-submit-btn')?.addEventListener('click', () => {
      saveCurrentAnswer();
      openSubmitModal();
    });

    async function flushPendingMonologueTranscriptions() {
      const pending = Array.from(window._monologuePendingTranscriptions?.values() || []);
      if (pending.length > 0) {
        await Promise.allSettled(pending);
      }
      const retries = [];
      const activeAnswers = window.answeredMap || answeredMap;
      for (const row of allAnswerRows || []) {
        const val = String((activeAnswers && activeAnswers[row.id]) || answeredMap[row.id] || '').trim();
        if (/^\[Audio Recorded[^\]]*\]$/i.test(val)) {
          const audioPayload = window._monologueAudioPayloadsByQ?.get(row.id);
          if (audioPayload?.base64) {
            const snap = typeof row?.question_snapshot === 'string'
              ? (() => { try { return JSON.parse(row.question_snapshot); } catch (_) { return {}; } })()
              : (row?.question_snapshot || {});
            retries.push(transcribeMonologueAudioBlob(row, snap, audioPayload));
          }
        }
      }
      if (retries.length > 0) {
        await Promise.allSettled(retries);
      }
    }

    function startSubmitAnalysisOverlay(rows, isAuto = false) {
      document.getElementById('submit-analysis-overlay')?.remove();
      const items = (rows || []).map((r, i) => {
        const s = typeof r?.question_snapshot === 'string'
          ? (() => { try { return JSON.parse(r.question_snapshot); } catch (_) { return {}; } })()
          : (r?.question_snapshot || {});
        const label = String(s?.topic_snapshot || r?.topic_snapshot || s?.stage_label || s?.question_text || r?.question_snapshot || `Question ${i + 1}`).trim();
        return `${i + 1}. ${label}`;
      });
      if (items.length === 0) {
        showLoading(isAuto ? 'Time is up. Auto-submitting the TEST.' : 'Submitting your TEST.');
        return { setPhase: () => {}, finish: async () => {}, close: () => hideLoading() };
      }

      const overlay = document.createElement('div');
      overlay.id = 'submit-analysis-overlay';
      overlay.className = 'submit-analysis-overlay';
      const rowsHtml = items.map((lbl, i) => `
        <li class="submit-analysis-row" data-step-idx="${i}">
          <span class="submit-analysis-row-label">${escapeHtml(lbl)}</span>
          <span class="submit-analysis-row-badge">•</span>
        </li>
      `).join('');
      overlay.innerHTML = `
        <div class="submit-analysis-card">
          <div class="submit-analysis-hdr">
            <span>ANALYZING YOUR ANSWERS</span>
            <span class="submit-analysis-pct" id="submit-analysis-pct">1%</span>
          </div>
          <div class="submit-analysis-track">
            <div class="submit-analysis-fill" id="submit-analysis-fill"></div>
          </div>
          <div class="submit-analysis-status" id="submit-analysis-status">${isAuto ? 'Time is up — finalizing answers...' : 'Finalizing your spoken answers...'}</div>
          <ul class="submit-analysis-list${items.length > 12 ? ' is-two-col' : ''}">${rowsHtml}</ul>
        </div>
      `;
      document.body.appendChild(overlay);

      let curPct = 1;
      let curIdx = 0;
      const pctEl = document.getElementById('submit-analysis-pct');
      const fillEl = document.getElementById('submit-analysis-fill');
      const statusEl = document.getElementById('submit-analysis-status');
      const rowEls = Array.from(overlay.querySelectorAll('.submit-analysis-row'));

      const stageColorFor = (p) => {
        if (p >= 80) return 'var(--grade-a, #22c55e)';
        if (p >= 60) return 'var(--grade-b, #0d9488)';
        if (p >= 40) return 'var(--grade-c, #b58900)';
        if (p >= 20) return 'var(--grade-d, #f47c2d)';
        return 'var(--grade-e, #ef4444)';
      };

      const paint = (pct, activeIdx) => {
        const clamped = Math.max(1, Math.min(100, Math.round(pct)));
        if (pctEl) pctEl.textContent = `${clamped}%`;
        if (fillEl) {
          fillEl.style.width = `${clamped}%`;
          fillEl.style.backgroundColor = stageColorFor(clamped);
        }
        rowEls.forEach((el, idx) => {
          const badge = el.querySelector('.submit-analysis-row-badge');
          if (idx < activeIdx) {
            el.classList.remove('is-active');
            el.classList.add('is-done');
            if (badge) badge.textContent = '✓';
          } else if (idx === activeIdx && clamped < 100) {
            el.classList.add('is-active');
            el.classList.remove('is-done');
            if (badge) badge.textContent = '⏳';
          } else if (clamped >= 100) {
            el.classList.remove('is-active');
            el.classList.add('is-done');
            if (badge) badge.textContent = '✓';
          } else {
            el.classList.remove('is-active', 'is-done');
            if (badge) badge.textContent = '•';
          }
        });
      };

      paint(1, 0);
      const timer = setInterval(() => {
        if (curPct < 94) {
          const step = curPct < 60 ? 3 : (curPct < 85 ? 2 : 1);
          curPct = Math.min(94, curPct + step);
          curIdx = Math.min(items.length - 1, Math.floor((curPct / 95) * items.length));
          paint(curPct, curIdx);
        }
      }, 450);

      return {
        setPhase(msg, minPct = null) {
          if (statusEl && msg) statusEl.textContent = msg;
          if (typeof minPct === 'number' && minPct > curPct) {
            curPct = Math.min(94, minPct);
            curIdx = Math.min(items.length - 1, Math.floor((curPct / 95) * items.length));
            paint(curPct, curIdx);
          }
        },
        async finish() {
          clearInterval(timer);
          if (statusEl) statusEl.textContent = 'Score ready! Opening your result...';
          paint(100, items.length);
          await new Promise(r => setTimeout(r, 260));
          overlay.remove();
        },
        close() {
          clearInterval(timer);
          overlay.remove();
        }
      };
    }

    async function bootDialogueInTestRoom() {
      window.__testRoomHostsDialogue = true;
      const loadCssOnce = (href) => {
        if (document.querySelector(`link[href^="${href.split('?')[0]}"]`)) return;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        document.head.appendChild(link);
      };
      loadCssOnce('css/components/avatars.min.css');
      loadCssOnce('css/dialogue.min.css?v=20261226_v384');

      document.body.classList.add('conv-embedded-mode');

      const fmtDlgTitle = formatTestDisplay(testData);
      const titleEl = document.getElementById('test-main-title');
      if (titleEl) {
        titleEl.textContent = fmtDlgTitle.line1 || String(testData?.title || 'DIALOGUE').toUpperCase();
        titleEl.setAttribute('title', fmtDlgTitle.fullTitle || testData?.title || 'DIALOGUE');
      }
      const subEl = document.getElementById('test-title-sub');
      if (subEl) {
        const subTxt = fmtDlgTitle.line2 || String(testData?.payload?.theme || testData?.payload?.category || 'DIALOGUE').toUpperCase();
        subEl.textContent = subTxt;
        subEl.setAttribute('title', subTxt);
      }
      const syncEl = document.getElementById('sync-status-text');
      if (syncEl) syncEl.textContent = 'Live';

      const mainEl = document.getElementById('test-main');
      if (mainEl) {
        mainEl.innerHTML = `
          <section class="conv-prompts-col" id="conv-card-prompts">
            <div id="conv-waiting-banner" class="conv-waiting-banner" style="display:none;"></div>
            <div id="conv-locked-prompts-area" style="display:none; flex-direction:column; gap:10px; flex-shrink:0;">
              <h2 class="conv-topic-title" id="conv-topic-title" style="display:none;">Topic</h2>
              <p class="conv-topic-desc" id="conv-topic-desc" style="display:none;"></p>
              <div class="conv-stage-instructions">
                <span class="conv-stage-badge" id="current-stage-badge" style="display:none;"></span>
                <h3 class="conv-stage-headline" id="current-stage-title" style="display:none;"></h3>
                <ul class="conv-stage-guidelines" id="current-stage-guidelines"></ul>
              </div>
              <div class="conv-vocab-cloud">
                <div class="conv-vocab-title" id="conv-vocab-title">Target Vocab:</div>
                <div class="conv-vocab-chips" id="conv-vocab-chips"></div>
              </div>
            </div>
            <div class="conv-transcript-wrap" id="transcript-feed" style="padding:0; overflow-y:auto; border-radius:10px;"></div>
          </section>
        `;
      }

      const bottomContainer = document.querySelector('#fixed-bottom-area .test-bottom-container');
      if (bottomContainer) {
        bottomContainer.innerHTML = `
          <div id="conv-speaker-buttons" class="conv-speaker-buttons"></div>
          <div class="conv-panel-right" id="conv-panel-right" style="display:none; width:100%;">
            <button id="btn-end-session" class="conv-btn conv-btn-submit-modern" style="display:none; width:100%;">
              <span>Submit</span>
            </button>
          </div>
        `;
      }

      if (!document.getElementById('lobby-modal')) {
        const lobbyModal = document.createElement('div');
        lobbyModal.id = 'lobby-modal';
        lobbyModal.className = 'conv-modal-overlay';
        lobbyModal.style.display = 'none';
        lobbyModal.innerHTML = `
          <div class="conv-modal-box">
            <div class="conv-modal-header title-area">
              <h2 class="conv-modal-title" id="lobby-modal-title">DIALOGUE</h2>
            </div>
            <div class="conv-modal-body" style="gap: 10px;">
              <div id="conv-pool-panel" class="conv-pool-panel">
                <div class="conv-pool-header-row">
                  <span id="pool-status-text" class="conv-pool-status">Waiting Room</span>
                  <span id="pool-countdown" class="conv-pool-timer">02:00</span>
                </div>
                <div id="pool-members-list" class="conv-pool-grid"></div>
                <div id="pool-pairing-stage" class="conv-pairing-stage" style="display: none;"></div>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(lobbyModal);
      }

      const { DialogueRoomApp } = await import('./dialogue-room.js?v=20261226_v381');
      const dlgApp = new DialogueRoomApp();
      window.dialogueRoomApp = dlgApp;
      window.conversationRoomApp = dlgApp;
      window.convRoomApp = dlgApp;

      isTestActive = true;
      requestScreenWakeLock();
      lockHistory();

      await dlgApp.init({
        embeddedInTestRoom: true,
        testId,
        attemptId: attemptData?.id || null,
        testMeta: testData,
        studentSession: session,
        onCreateOverlay: (rows, isAuto) => startSubmitAnalysisOverlay(rows, isAuto),
        onBeforeRedirect: () => {
          isTestActive = false;
          releaseScreenWakeLock();
          window._testSubmittedLock = true;
        },
        formatResultUrl: (resolvedId) => withInstQuery(`result.html?attempt_id=${encodeURIComponent(resolvedId)}&analyzing=1`),
        onSubmit: async () => {
          const qs = Array.isArray(dlgApp.topicData?.guidedQuestions) && dlgApp.topicData.guidedQuestions.length > 0
            ? dlgApp.topicData.guidedQuestions
            : ['Topic 1'];
          const total = qs.length;
          const completed = dlgApp.isSessionCompleted ? total : Math.min(total, dlgApp.currentQuestionIndex || 0);
          const remaining = Math.max(0, total - completed);
          if (remaining > 0) {
            showToast(`Please complete all ${total} ${dlgApp.isTopicMode ? 'topics' : 'questions'} before submitting (${remaining} remaining).`, 'warning');
            return;
          }
          const rows = qs.map((qText, i) => ({
            id: `dlg_${i + 1}`,
            question_snapshot: { topic_snapshot: String(qText || `Question ${i + 1}`) }
          }));
          const submitProgress = startSubmitAnalysisOverlay(rows, false);
          await dlgApp.finishAndEvaluate({ embeddedOverlay: submitProgress }, true);
        }
      });

      hideLoading();
    }

    async function doSubmit(isAuto = false) {
      window.doSubmit = doSubmit;
      isTestActive = false; // Disable anti-cheat alerts on submission
      releaseScreenWakeLock();
      timerController?.stop();
      clearPerQuestionTimer();
      if (window.__testRoomHostsDialogue && window.dialogueRoomApp) {
        const dlgApp = window.dialogueRoomApp;
        dlgApp._skipZeroAudioGuard = Boolean(isAuto);
        const qs = Array.isArray(dlgApp.topicData?.guidedQuestions) && dlgApp.topicData.guidedQuestions.length > 0
          ? dlgApp.topicData.guidedQuestions
          : ['Topic 1'];
        const rows = qs.map((qText, i) => ({
          id: `dlg_${i + 1}`,
          question_snapshot: { topic_snapshot: String(qText || `Question ${i + 1}`) }
        }));
        const submitProgress = startSubmitAnalysisOverlay(rows, isAuto);
        await dlgApp.finishAndEvaluate({ embeddedOverlay: submitProgress }, true);
        return;
      }
      saveCurrentAnswer();
      if (attemptData?.id) {
        sessionStorage.setItem('topscore_attempt_id', attemptData.id);
      }
      const filteredRowsForSubmit = (allAnswerRows || []).filter(row => {
        const s = typeof row?.question_snapshot === 'string' ? (() => { try { return JSON.parse(row.question_snapshot); } catch(_) { return {}; } })() : (row?.question_snapshot || {});
        const dyn = String(s?.dynamic_type || row?.dynamic_type || '').toLowerCase();
        return !(s?.is_bonus_round || row?.is_bonus_round || ['bonus_round', 'live_time', 'live_day', 'live_date'].includes(dyn));
      });
      const submitProgress = startSubmitAnalysisOverlay(filteredRowsForSubmit, isAuto);
      await flushPendingMonologueTranscriptions();
      submitProgress.setPhase('Evaluating answers & calculating final score...', 45);

      const activeAnswers = window.answeredMap || answeredMap;
      const payload = allAnswerRows
        .filter(row => {
          const s = typeof row?.question_snapshot === 'string' ? (() => { try { return JSON.parse(row.question_snapshot); } catch(_) { return {}; } })() : (row?.question_snapshot || {});
          const dyn = String(s?.dynamic_type || row?.dynamic_type || '').toLowerCase();
          return !(s?.is_bonus_round || row?.is_bonus_round || ['bonus_round', 'live_time', 'live_day', 'live_date'].includes(dyn));
        })
        .map(row => ({
          attempt_answer_id: row.id,
          student_answer: (activeAnswers && activeAnswers[row.id]) || answeredMap[row.id] || '',
        }));

      // Safety buffer for fallback if Edge function fails
      try {
        sessionStorage.setItem('topscore_fallback_payload_' + attemptData.id, JSON.stringify(payload));
      } catch (_) {}

      const targetStatus = isAuto ? 'auto_submitted' : 'submitted';
      const activeSec = (typeof requestedSection !== 'undefined' ? requestedSection : '') || (urlParams.get('section') || urlParams.get('part') || '').toLowerCase();
      const secParam = activeSec ? `&section=${encodeURIComponent(activeSec)}` : '';

      try {
        const isDescriptionTest = allAnswerRows.some(r => {
          const s = typeof r?.question_snapshot === 'string'
            ? (() => { try { return JSON.parse(r.question_snapshot); } catch(_) { return {}; } })()
            : (r?.question_snapshot || {});
          return s?.answer_type === 'description' || r?.question_type_snapshot === 'Description' || s?.module === 'description';
        });
        const isMonologueTest =
          String(testData?.answer_type || '').toLowerCase() === 'monologue' ||
          String(testData?.module || '').toLowerCase() === 'monologue' ||
          String(testData?.module_type || '').toUpperCase() === 'STORYTELLING' ||
          allAnswerRows.some(r => {
            const s = typeof r?.question_snapshot === 'string'
              ? (() => { try { return JSON.parse(r.question_snapshot); } catch(_) { return {}; } })()
              : (r?.question_snapshot || {});
            return s?.answer_type === 'monologue' || String(r?.question_type_snapshot || '').toLowerCase() === 'monologue' || s?.module === 'monologue';
          });
        const result = await submitTest(attemptData.id, payload, {
          status: targetStatus,
          section: activeSec,
          isDescription: isDescriptionTest,
          isMonologue: isMonologueTest,
          answerRows: allAnswerRows,
          strictRemedial: isStrictRemedialMode(),
          forceFailZero: Boolean(window._strictRemedialForceFailZero)
        });

        // Non-blocking Hybrid mirror to Google Sheets (Pre-Test & Exam only; 7x7 Tasks stay in Supabase)
        try {
          const tType = String(testData?.test_type || '').toUpperCase();
          const tSub = String(testData?.test_subtype || '').toUpperCase();
          const tCat = String(testData?.category || '').toUpperCase();
          const shell = String(testData?.shell_code || '').toUpperCase();
          const title = String(testData?.title || '').toUpperCase();
          const themeCode = String(testData?.payload?.theme_code || '').toUpperCase();
          const isPreTest = shell.includes('PT') || title.includes('PLACEMENT') || title.includes('PRE-TEST') || title.includes('PRETEST') || tType === 'DIAGNOSTIC' || tCat === 'DIAGNOSTIC';
          const isExamTest = isPreTest || tType === 'EXAM' || tSub.includes('EXAM') || tCat === 'EXAM' || /\b(EXAM|MID|FINAL|EVALUATION)\b/.test(title) || /-EX\d|-EXAM\b/.test(shell);

          if (isExamTest) {
            const scorePct = Math.round(parseFloat(result?.percentage ?? attemptData?.percentage ?? 0) * 10) / 10;
            const instCode = String(session?.institution_code || session?.institution_name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
            const lvlNum = Number(testData?.level_number ?? session?.level_number ?? 1);
            const cleanBatch = String(session?.batch_name || '').replace(/^Batch\s+/i, '').trim();
            const clsTxt = `${testData?.class_name || ''} ${shell} ${title}`.toUpperCase();
            const subjPrefix = clsTxt.includes('BASIC') || clsTxt.includes('BSC') ? 'Basic'
              : (clsTxt.includes('VOCAB') || clsTxt.includes('VCB') ? 'Vocab'
              : (clsTxt.includes('STORY') ? 'Story'
              : (clsTxt.includes('GFS') ? 'GFS'
              : (clsTxt.includes('GRAMMAR') || clsTxt.includes('GRM') ? 'Grammar'
              : (clsTxt.includes('SPEAK') || clsTxt.includes('SPK') ? 'Speaking'
              : (clsTxt.includes('PRONUN') || clsTxt.includes('PRN') ? 'Pronunciation' : 'Exam'))))));

            let slotKey = 'EX1';
            if (isPreTest) {
              slotKey = 'PT';
            } else {
              const combined = `${themeCode} ${shell} ${title}`;
              if (subjPrefix === 'Vocab' && /\b(FINAL|COMPREHENSIVE|100\s*WORDS?)\b/.test(combined) && !/\b(W[1-4]|WEEK\s*[1-4]|T[1-4]|TH[1-4]|EX[1-4])\b/.test(combined)) {
                slotKey = 'EXAM';
              } else if (/\b(EX4|EXAM\s*4|T4|TH4|THEME\s*4|W4|WEEK\s*4)\b/.test(combined) || /EX4|T4|W4/.test(shell)) slotKey = 'EX4';
              else if (/\b(EX3|EXAM\s*3|T3|TH3|THEME\s*3|W3|WEEK\s*3)\b/.test(combined) || /EX3|T3|W3/.test(shell)) slotKey = 'EX3';
              else if (/\b(EX2|EXAM\s*2|FINAL|100\s*QUESTIONS?|T2|TH2|THEME\s*2|U2|W2|WEEK\s*2)\b/.test(combined) || /EX2|T2|U2|W2|FINAL|BSC-B-EXAM|-B-EXAM/.test(shell)) slotKey = 'EX2';
              else if (/\b(EX1|EXAM\s*1|MID|TELL\s*ME\s*WHAT\s*YOU\s*SEE|T1|TH1|THEME\s*1|U1|W1|WEEK\s*1)\b/.test(combined) || /EX1|T1|U1|W1|MID|BSC-A-EXAM|-A-EXAM/.test(shell)) slotKey = 'EX1';
              else if (Number(testData?.display_order) >= 1 && Number(testData?.display_order) <= 4) {
                slotKey = `EX${Number(testData.display_order)}`;
              }
            }

            // Scale score to match the Google Sheet column target max so readGradesFromSheet_ recovers accurate %
            let sheetTarget = 100;
            if (instCode !== 'TOP') {
              if (subjPrefix === 'Grammar') {
                sheetTarget = lvlNum === 2 ? 30 : (lvlNum === 3 ? 15 : (slotKey === 'PT' ? 25 : (slotKey === 'EX1' ? 15 : 20)));
              } else if (subjPrefix === 'Vocab') {
                if (slotKey === 'PT') sheetTarget = lvlNum === 1 ? 30 : 50;
                else if (slotKey === 'EXAM') sheetTarget = 100;
                else if (lvlNum === 2) sheetTarget = ({ EX1: 120, EX2: 280, EX3: 440, EX4: 600 })[slotKey] || 100;
                else if (lvlNum === 3) sheetTarget = ({ EX1: 150, EX2: 400, EX3: 650, EX4: 800 })[slotKey] || 100;
                else sheetTarget = ({ EX1: 90, EX2: 210, EX3: 300, EX4: 450 })[slotKey] || 100;
              } else if (subjPrefix === 'GFS') {
                sheetTarget = 20;
              } else if (subjPrefix === 'Speaking' || subjPrefix === 'Pronunciation') {
                sheetTarget = 25;
              } else if (subjPrefix === 'Story') {
                sheetTarget = 5;
              }
            }
            const sheetScoreVal = sheetTarget === 100
              ? scorePct
              : Math.round((scorePct / 100) * sheetTarget * 10) / 10;

            const colLabel = `${subjPrefix} ${slotKey}`;
            const isBestScore = result?.is_best_score !== false && attemptData?.is_best_score !== false;
            if (cleanBatch && isBestScore) {
              import('./sheets-sync.js').then(({ syncToSheets }) => {
                syncToSheets('upsertGrades', {
                  institution: instCode,
                  stepLevel: lvlNum,
                  rows: [{
                    student_id: session.student_id,
                    batch: cleanBatch,
                    level: lvlNum,
                    name: session.student_name || '',
                    program: session.program_name || (instCode === 'CEC' ? 'Camp' : 'General'),
                    fields: { [colLabel]: sheetScoreVal }
                  }]
                });
              }).catch(() => {});
            }
          }
        } catch (_) {}

        if (String(testData?.test_type).toLowerCase() === 'exam' || ['EXAM', 'TEST'].includes(testData?.category)) {
          // Auto level-up & auto-alumni disabled by Admin policy:
          // Promotions and Alumni graduation are strictly manual via Admin Workstation (STEP UP / LEVEL UP).

          // Photo retake gating: Must pass according to this CBT Exam's dynamic passing threshold
          let examPassMin = Number(
            testData?.minimum_required_score ??
            testData?.payload?.minimum_required_score ??
            testData?.payload?.min_score
          );
          if (!examPassMin || isNaN(examPassMin)) {
            try {
              const cSettings = testData?.class_id ? await fetchClassTestSettings(testData.class_id) : null;
              examPassMin = Number(cSettings?.examMinScore) || 60;
            } catch (_) {
              examPassMin = 60;
            }
          }
          const resolvedFinalPct = Number(result?.effective_score ?? result?.percentage ?? attemptData?.effective_score ?? attemptData?.percentage ?? 0);
          const isCbtExamPassed = (result?.passed === true) || (resolvedFinalPct >= examPassMin);
          if (isCbtExamPassed) {
            try {
              localStorage.setItem(`stu_photo_retake_eligible_${session.student_id}`, 'true');
              if (session) {
                session.photo_retake_eligible = true;
                setStudentSession(session);
              }
            } catch (retakeErr) {
              console.warn('Failed to update photo retake eligibility:', retakeErr);
            }
          }
        }

        // Clean up safety buffers on successful submission
        try {
          localStorage.removeItem(`topscore_local_answers_${attemptData.id}`);
          sessionStorage.removeItem(`topscore_fallback_payload_${attemptData.id}`);
        } catch (_) {}

        await submitProgress.finish();
        hideLoading();
        window._testSubmittedLock = true;
        sessionStorage.setItem('topscore_attempt_id', attemptData.id);
        window.location.replace(withInstQuery(`result.html?attempt_id=${encodeURIComponent(attemptData.id)}${secParam}&analyzing=1`));
      } catch(e) {
        console.error('Submit error:', e);
        submitProgress.close();
        hideLoading();
        if (e?.code === 'SESSION_CLOSED_BY_TUTOR') {
          try {
            localStorage.removeItem(`topscore_local_answers_${attemptData.id}`);
            sessionStorage.removeItem(`topscore_fallback_payload_${attemptData.id}`);
          } catch (_) {}
          showToast(e.message || 'Exam session has been closed by the Tutor.', 'error');
          setTimeout(() => { window.location.href = withInstQuery('lobby.html'); }, 1800);
          return;
        }
        if (isAuto) {
          // 1. First fallback: Call server-authoritative emergency_submit_attempt RPC to score answers in PostgreSQL
          try {
            const sbKey = SUPABASE_ANON_KEY;
            const rpcRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/emergency_submit_attempt`, {
              method: 'POST',
              headers: {
                'apikey': sbKey,
                'Authorization': `Bearer ${sbKey}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                p_attempt_id: attemptData.id,
                p_answers: payload,
                p_status: 'auto_submitted'
              }),
              keepalive: true
            });
            if (rpcRes.ok) {
              window._testSubmittedLock = true;
              sessionStorage.setItem('topscore_attempt_id', attemptData.id);
              window.location.replace(withInstQuery(`result.html?attempt_id=${encodeURIComponent(attemptData.id)}${secParam}&analyzing=1`));
              return;
            }
          } catch (rpcErr) {
            console.error('emergency_submit fallback failed:', rpcErr);
          }

          // 2. Second fallback: auto_close RPC if emergency_submit failed
          try {
            const sbKey = SUPABASE_ANON_KEY;
            const rpcRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/auto_close_expired_attempts`, {
              method: 'POST',
              headers: {
                'apikey': sbKey,
                'Authorization': `Bearer ${sbKey}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ p_attempt_id: attemptData.id }),
              keepalive: true
            });
            if (rpcRes.ok) {
              window._testSubmittedLock = true;
              sessionStorage.setItem('topscore_attempt_id', attemptData.id);
              window.location.replace(withInstQuery(`result.html?attempt_id=${encodeURIComponent(attemptData.id)}`));
              return;
            }
          } catch (rpcErr) {
            console.error('auto_close fallback failed:', rpcErr);
          }
          // If both submit and auto_close fail, keep answers safe in local buffer and alert user
          showToast('Connection interrupted during submission. Your answers are safely saved. Please click Submit to retry.', 'error', 10000);
          isTestActive = true;
        } else {
          showToast('Submission failed: ' + e.message, 'error', 8000);
          isTestActive = true;
        }
        if (isAuto) {
          _pendingAutoSubmit = true;
          const display = document.getElementById('timer-display');
          if (display) display.textContent = formatHhMmSsMs(0);
          if (navigator.onLine) {
            setTimeout(() => {
              if (_pendingAutoSubmit && navigator.onLine) {
                _pendingAutoSubmit = false;
                doSubmit(true);
              }
            }, 5000);
          }
        } else {
          resyncExamTimerAfterInterruption();
        }
      }
    }

    async function autoSubmit() {
      await doSubmit(true);
    }

    // Trigger voice loading early for Chrome
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

    // Virtual Keyboard Logic (Delegated event listener ensures keys always work even when re-parented)
    document.addEventListener('click', (e) => {
      const k = e.target.closest('.vk-key');
      if (!k) return;
      e.preventDefault();
      if (!window.activeKeyboardInput) return;
      const key = k.getAttribute('data-key');
      if (key === 'Shift') {
        isShifted = !isShifted;
        renderKeyboardKeys();
        return;
      }
      if (key === '?123') {
        isSymbolMode = true;
        renderKeyboardKeys();
        return;
      }
      if (key === 'ABC') {
        isSymbolMode = false;
        renderKeyboardKeys();
        return;
      }
      if (key === 'Backspace') {
        window.activeKeyboardInput.value = window.activeKeyboardInput.value.slice(0, -1);
      } else if (key === 'Enter') {
        window.activeKeyboardInput.value += '\n';
      } else {
        window.activeKeyboardInput.value += key;
        if (isShifted) {
          isShifted = false;
          renderKeyboardKeys();
        }
      }
      window.activeKeyboardInput.dispatchEvent(new Event('input'));
    });

    document.addEventListener('mousedown', (e) => {
      if (e.target.closest('.vk-key')) {
        e.preventDefault(); // Prevents input from losing focus on key click
      }
    });

    // Instant touch feedback & optional subtle haptic for virtual keyboard keys
    document.addEventListener('pointerdown', (e) => {
      const k = e.target.closest('.vk-key');
      if (!k) return;
      k.classList.add('vk-pressed');
      if (e.pointerType === 'touch' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(8); } catch (_) {}
      }
      setTimeout(() => k.classList.remove('vk-pressed'), 150);
    }, { passive: true });
    document.addEventListener('pointerup', () => {
      document.querySelectorAll('.vk-key.vk-pressed').forEach(el => el.classList.remove('vk-pressed'));
    }, { passive: true });
    document.addEventListener('pointercancel', () => {
      document.querySelectorAll('.vk-key.vk-pressed').forEach(el => el.classList.remove('vk-pressed'));
    }, { passive: true });

    // Physical Keyboard Listener (allows laptop typing while keeping textarea readonly)
    document.addEventListener('keydown', (e) => {
      if(!window.activeKeyboardInput) return;
      // Do not intercept if the user is using modifier keys (like Ctrl+R, F5, etc.)
      if(e.ctrlKey || e.altKey || e.metaKey) return;

      const vkContainer = getVirtualKeyboard();
      if (!vkContainer || vkContainer.style.display === 'none') return; // Only if written question is active

      if (e.key === 'Backspace') {
        e.preventDefault();
        window.activeKeyboardInput.value = window.activeKeyboardInput.value.slice(0, -1);
        window.activeKeyboardInput.dispatchEvent(new Event('input'));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        window.activeKeyboardInput.value += '\n';
        window.activeKeyboardInput.dispatchEvent(new Event('input'));
      } else if (e.key.length === 1) {
        // Single character key
        e.preventDefault();
        window.activeKeyboardInput.value += e.key;
        window.activeKeyboardInput.dispatchEvent(new Event('input'));
      }
    });

    bootTest();
