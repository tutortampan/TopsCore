// TOPS CORE — Web Speech Recognition Module
// Supports: English US, English UK. Audio is NOT stored.
// Provides: retry, permission, unsupported-browser states.

function getSpeechRecognitionClass() {
  if (typeof window !== 'undefined') {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }
  return null;
}

// Track last native iOS WebKit speech teardown to avoid AVAudioSession / Dictation race on Q2+
let _lastIOSTeardownAt = 0;
// iOS WebKit singleton: reusing one SpeechRecognition instance prevents Q2+ silent-listening bug
let _iosSharedRecognition = null;

/**
 * Check if current client is iOS / iPadOS (Safari or WKWebView).
 */
export function isIOS() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * Detect In-App Browsers (WhatsApp, Instagram, Facebook, TikTok, Telegram, Line, Android WebView)
 * and iOS non-Safari browsers (CriOS, FxiOS, EdgiOS, etc.) where Web Speech API is blocked/broken.
 */
export function detectBrowserCompatibility() {
  if (typeof navigator === 'undefined') return { supported: true, kind: null, appName: null, isIOS: false, isAndroid: false };
  const ua = navigator.userAgent || '';
  const isStandalone = (typeof window !== 'undefined') && (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
  const iosDevice = isIOS();
  const isAndroid = /Android/i.test(ua);
  if (isStandalone) {
    return { supported: true, kind: null, appName: null, isIOS: iosDevice, isAndroid, isStandalone: true };
  }

  const inAppMatch = ua.match(/(WhatsApp|Instagram|FBAN|FBAV|FBIOS|Line\/|Telegram|BytedanceWebview|TikTok|Musical_ly|MicroMessenger|Snapchat)/i);
  const isAndroidWebView = isAndroid && (/\bwv\b/i.test(ua) || (/Version\/\d+/i.test(ua) && /Chrome\/\d+/i.test(ua) && !/EdgA|OPR|SamsungBrowser/i.test(ua)));
  const iosNonSafari = iosDevice && (/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo|Brave/i.test(ua) || !/Safari/i.test(ua));

  if (inAppMatch || isAndroidWebView) {
    const rawName = inAppMatch ? inAppMatch[1].replace(/\/$/, '') : 'In-App Browser';
    const appName = /^FB/i.test(rawName) ? 'Facebook' : (rawName === 'BytedanceWebview' || rawName === 'Musical_ly' ? 'TikTok' : rawName);
    return { supported: false, kind: 'in_app', appName, isIOS: iosDevice, isAndroid };
  }

  if (iosNonSafari) {
    const appName = /CriOS/i.test(ua) ? 'Chrome on iPhone' : (/FxiOS/i.test(ua) ? 'Firefox on iPhone' : (/EdgiOS/i.test(ua) ? 'Edge on iPhone' : 'this browser'));
    return { supported: false, kind: 'ios_non_safari', appName, isIOS: true, isAndroid: false };
  }

  return { supported: true, kind: null, appName: null, isIOS: iosDevice, isAndroid };
}

/**
 * Check browser speech recognition support.
 */
export function isSpeechSupported() {
  return !!getSpeechRecognitionClass();
}

/**
 * Detect supported audio MIME types across Chrome, Safari, iOS, Android, Firefox.
 * Avoids hardcoding one format.
 */
export function getSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
    'audio/wav'
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return ''; // Browser default
}

/**
 * Comprehensive Microphone Capability & Permission Detection (Phase 12)
 * Tests HTTPS, device presence, getUserMedia, and cleans up tracks immediately.
 */
export async function testMicrophoneCapability() {
  // 1. Security Context / HTTPS Check
  if (window.isSecureContext === false && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    return {
      ok: false,
      state: 'insecure_context',
      message: 'Microphone requires a secure HTTPS connection. Please access via HTTPS.'
    };
  }

  // 2. API Support Check
  if (!navigator?.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      state: 'unsupported_browser',
      message: 'Your browser or device does not support audio recording (getUserMedia is unavailable).'
    };
  }

  // 3. Permission Query (if supported by Permissions API)
  if (navigator.permissions && navigator.permissions.query) {
    try {
      const perm = await navigator.permissions.query({ name: 'microphone' });
      if (perm.state === 'denied') {
        return {
          ok: false,
          state: 'permission_denied',
          message: 'Microphone access is blocked in your browser settings. Please click the lock/settings icon in the address bar to allow microphone access.'
        };
      }
    } catch (_) {
      // Permissions API for microphone is not supported in all browsers (e.g. Safari), continue
    }
  }

  // 4. Active Device Stream Test & Immediate Cleanup
  let stream = null;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
    } catch (constraintErr) {
      // iOS Safari / WKWebView fallback: retry with minimal constraint { audio: true }
      if (constraintErr.name === 'OverconstrainedError' || constraintErr.name === 'NotReadableError' || isIOS()) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } else {
        throw constraintErr;
      }
    }

    // Check if audio tracks are active
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length || !audioTracks[0].enabled) {
      throw new Error('No active audio tracks received from microphone.');
    }

    const mimeType = getSupportedAudioMimeType();

    return {
      ok: true,
      state: 'granted',
      mimeType,
      message: 'Microphone is active and working properly.'
    };
  } catch (err) {
    let state = 'hardware_error';
    let message = err.message || 'Microphone error.';

    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      state = 'permission_denied';
      message = isIOS()
        ? 'Microphone blocked on iPhone. Open Safari (not Chrome/in-app browser), tap "aA" or site settings > Website Settings > Microphone > Allow, and check iOS Settings > Safari > Microphone.'
        : 'Microphone permission was denied. Please allow access in browser settings.';
    } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      state = 'no_device';
      message = 'No microphone device was detected on your phone or computer. Please connect a microphone or headset.';
    } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      state = 'in_use';
      message = 'Microphone is already in use by another application. Please close other voice/call apps and try again.';
    } else if (err.name === 'OverconstrainedError') {
      state = 'unsupported_constraints';
      message = 'Requested microphone audio settings are not supported by your hardware.';
    }

    return { ok: false, state, message, error: err };
  } finally {
    // ALWAYS clean up tracks immediately so hardware indicator turns off
    if (stream) {
      try {
        stream.getTracks().forEach(track => {
          track.stop();
          stream.removeTrack(track);
        });
      } catch (_) {}
    }
  }
}

/**
 * Create a speech recognition session.
 * @param {Object} options
 * @param {string} options.lang - 'en-US' or 'en-GB'
 * @param {Function} options.onResult(transcript) - called with interim/final transcript
 * @param {Function} options.onFinal(transcript) - called on final result
 * @param {Function} options.onError(errorMessage) - called on error
 * @param {Function} options.onStart() - mic started
 * @param {Function} options.onEnd() - mic stopped
 * @returns {{ start, stop, isListening }}
 */
export function createSpeechSession({
  lang = 'en-US',
  continuous = false,
  onResult,
  onFinal,
  onError,
  onStart,
  onEnd,
} = {}) {
  if (!isSpeechSupported()) {
    const unsupportedMsg = isIOS()
      ? 'Speech recognition on iPhone requires Safari with Dictation enabled (Settings > General > Keyboard > Enable Dictation).'
      : 'Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.';
    onError?.(unsupportedMsg);
    return { start: () => {}, stop: () => {}, abort: () => {}, isListening: () => false, getState: () => 'idle' };
  }

  const SpeechRecClass = getSpeechRecognitionClass();
  let recognition = null;

  const maxDurationSecs = parseInt(
    (typeof localStorage !== 'undefined' ? localStorage.getItem('ai_max_audio_duration_seconds') : null) ||
    (typeof window !== 'undefined' ? window.TOPSCORE_CONFIG?.maxAudioDuration : null) ||
    '180',
    10
  );
  let _maxDurationTimer = null;
  let _watchdogTimer = null;
  let _cooldownTimer = null;
  // Robust state machine: 'idle' | 'starting' | 'listening' | 'stopping'
  let _state = 'idle';
  let _isAborted = false;
  let _isStopping = false;
  let _hasStarted = false;
  let _didStartupRetry = false;
  let _isRetrying = false;
  let _latestInterim = '';
  let _finalEmitted = false;

  function _clearWatchdog() {
    if (_watchdogTimer) {
      clearTimeout(_watchdogTimer);
      _watchdogTimer = null;
    }
  }

  function _clearCooldown() {
    if (_cooldownTimer) {
      clearTimeout(_cooldownTimer);
      _cooldownTimer = null;
    }
  }

  function _markIOSTeardown() {
    if (isIOS()) {
      _lastIOSTeardownAt = Date.now();
    }
  }

  function _detachRecognition(rec) {
    if (!rec) return;
    rec.onstart = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
  }

  function _createRecognition(forceFresh = false) {
    let rec;
    if (isIOS() && !forceFresh) {
      if (!_iosSharedRecognition) {
        _iosSharedRecognition = new SpeechRecClass();
      }
      rec = _iosSharedRecognition;
    } else {
      rec = new SpeechRecClass();
      if (isIOS()) {
        _iosSharedRecognition = rec;
      }
    }
    rec.lang = lang;
    rec.continuous = Boolean(continuous);
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      if (rec !== recognition) return;
      _clearWatchdog();
      _clearCooldown();
      _hasStarted = true;
      _isRetrying = false;
      _state = 'listening';
      onStart?.();

      // Cost Guard: Hard cap audio recording duration
      if (maxDurationSecs > 0) {
        if (_maxDurationTimer) clearTimeout(_maxDurationTimer);
        _maxDurationTimer = setTimeout(() => {
          if (_state === 'listening') {
            console.warn(`[Cost Guard] Maximum recording ceiling reached (${maxDurationSecs}s). Stopping recording.`);
            try { recognition?.stop(); } catch(_) {}
            onError?.(`Cost Guard: Maximum recording limit of ${maxDurationSecs}s reached.`);
          }
        }, maxDurationSecs * 1000);
      }
    };

    const dedupeSpeechLoops = (rawText) => {
      const words = String(rawText || '').trim().split(/\s+/).filter(Boolean);
      if (words.length <= 6) return words.join(' ');
      const out = [];
      let i = 0;
      while (i < words.length) {
        let skip = 0;
        for (let len = Math.min(20, words.length - i); len >= 3; len--) {
          const phrase = words.slice(i, i + len).join(' ').toLowerCase();
          const prevWin = out.slice(-40).join(' ').toLowerCase();
          if (prevWin.endsWith(phrase) || (len >= 4 && prevWin.includes(phrase))) {
            skip = len;
            break;
          }
        }
        if (skip > 0) i += skip;
        else { out.push(words[i]); i++; }
      }
      return out.join(' ').trim();
    };

    rec.onresult = (event) => {
      if (rec !== recognition) return;
      let interim = '';
      const finalChunks = [];
      const startIdx = continuous ? 0 : event.resultIndex;
      for (let i = startIdx; i < event.results.length; i++) {
        const t = (event.results[i][0]?.transcript || '').trim();
        if (!t) continue;
        if (event.results[i].isFinal) {
          const prev = finalChunks[finalChunks.length - 1] || '';
          const tLow = t.toLowerCase();
          const pLow = prev.toLowerCase();
          if (pLow && tLow.startsWith(pLow)) {
            finalChunks[finalChunks.length - 1] = t;
          } else if (pLow && (pLow === tLow || pLow.endsWith(tLow))) {
            continue;
          } else {
            finalChunks.push(t);
          }
        } else {
          interim = t; // Use latest interim instead of concatenating overlapping Android interim frames
        }
      }
      const final = dedupeSpeechLoops(finalChunks.join(' '));
      if (continuous) {
        const cleanInterim = dedupeSpeechLoops(interim);
        const combined = dedupeSpeechLoops([final, cleanInterim].filter(Boolean).join(' ').trim());
        if (cleanInterim) {
          _latestInterim = combined;
          onResult?.(combined);
        }
        if (final) {
          _latestInterim = final;
          _finalEmitted = true;
          onFinal?.(normalizeTranscript(final));
        }
      } else {
        if (interim) {
          _latestInterim = interim;
          onResult?.(interim);
        }
        if (final) {
          _latestInterim = final;
          _finalEmitted = true;
          onFinal?.(normalizeTranscript(final));
        }
      }
    };

    rec.onerror = (event) => {
      if (rec !== recognition) return;
      _clearWatchdog();
      _clearCooldown();
      _markIOSTeardown();
      if (_maxDurationTimer) {
        clearTimeout(_maxDurationTimer);
        _maxDurationTimer = null;
      }

      // Suppress errors if session was intentionally aborted or stopped
      if (_isAborted || _isStopping) {
        _state = 'idle';
        return;
      }

      // iOS WebKit Safari / Chrome Silence or Transient Abort Handling
      if (event.error === 'aborted') {
        // On non-iOS, retry once with a fresh instance; on iOS, avoid setTimeout retry which loses user-gesture token
        if (!isIOS() && !_hasStarted && !_didStartupRetry) {
          _didStartupRetry = true;
          _isRetrying = true;
          _state = 'starting';
          _detachRecognition(rec);
          const watchdogMs = 4000;
          _watchdogTimer = setTimeout(() => {
            if (_state === 'starting') {
              _state = 'idle';
              _isRetrying = false;
              try { recognition?.abort(); } catch(_) {}
              onError?.('Microphone initialization timed out. Please tap to retry.');
            }
          }, watchdogMs);
          _cooldownTimer = setTimeout(() => {
            _cooldownTimer = null;
            recognition = _createRecognition(true);
            _invokeStart();
          }, 120);
          return;
        }
        _state = 'idle';
        _isRetrying = false;
        // Auto-Commit Salvage: If student spoke words and WebKit aborted on pause, commit the text!
        if (!_finalEmitted && _latestInterim && _latestInterim.trim()) {
          _finalEmitted = true;
          try {
            onFinal?.(normalizeTranscript(_latestInterim.trim()));
          } catch (_) {}
          return;
        }
        if (!_hasStarted) {
          onError?.('Microphone was interrupted on start. Please tap mic once more.');
        }
        return;
      }

      _state = 'idle';
      _isRetrying = false;
      // Salvage any interim transcript before surfacing no-speech
      if (event.error === 'no-speech' && !_finalEmitted && _latestInterim && _latestInterim.trim()) {
        _finalEmitted = true;
        try {
          onFinal?.(normalizeTranscript(_latestInterim.trim()));
        } catch (_) {}
        return;
      }
      const isApple = isIOS();
      let notAllowedMsg = 'Microphone permission was denied. Please allow access in browser settings.';
      let serviceNotAllowedMsg = 'Speech service not allowed. Please check browser settings.';
      let audioCaptureMsg = 'Microphone not found or busy. Please check your device settings.';

      if (isApple) {
        notAllowedMsg = 'Microphone blocked on iPhone. Tap "aA" in Safari address bar > Website Settings > Microphone > Allow.';
        serviceNotAllowedMsg = 'Dictation disabled on iPhone. Enable Settings > General > Keyboard > Enable Dictation, and use Safari.';
        audioCaptureMsg = 'Microphone busy on iPhone. Close other voice/call apps and tap mic to retry.';
      }

      const messages = {
        'no-speech':           isApple ? 'No speech detected. On iPhone, speak immediately after tapping mic.' : 'No speech was detected. Please tap mic and speak clearly.',
        'audio-capture':       audioCaptureMsg,
        'not-allowed':         notAllowedMsg,
        'network':             'Network error during recognition. Please check your internet connection.',
        'service-not-allowed': serviceNotAllowedMsg,
      };
      onError?.(messages[event.error] || `Recognition error (${event.error})`);
    };

    rec.onend = () => {
      if (rec !== recognition) return;
      _markIOSTeardown();
      if (_isRetrying) {
        return;
      }
      _clearWatchdog();
      _state = 'idle';
      if (_maxDurationTimer) {
        clearTimeout(_maxDurationTimer);
        _maxDurationTimer = null;
      }
      if (_isAborted) {
        return;
      }
      // iOS Safari often fires onend with interim-only text and never sets isFinal=true
      if (!_finalEmitted && _latestInterim && _latestInterim.trim()) {
        _finalEmitted = true;
        try {
          onFinal?.(normalizeTranscript(_latestInterim.trim()));
        } catch (_) {}
      }
      onEnd?.();
    };

    return rec;
  }

  function _invokeStart() {
    if (_state !== 'starting' || _isAborted || _isStopping) return;
    if (!recognition) recognition = _createRecognition();
    try {
      recognition.start();
    } catch (e) {
      if (e.name === 'InvalidStateError' || e.message?.includes('invalid state')) {
        // Synchronous fresh-instance retry preserves iOS Safari user-gesture token
        _clearCooldown();
        _detachRecognition(recognition);
        try {
          recognition = _createRecognition(true);
          recognition.start();
          return;
        } catch (syncRetryErr) {
          _clearWatchdog();
          _state = 'idle';
          _isRetrying = false;
          onError?.(`Could not start recognition: ${syncRetryErr.message}`);
          return;
        }
      }
      _clearWatchdog();
      _state = 'idle';
      _isRetrying = false;
      onError?.(`Could not start recognition: ${e.message}`);
    }
  }

  recognition = _createRecognition();

  return {
    start() {
      // Prevent concurrent/double starts
      if (_state !== 'idle') return false;
      _state = 'starting';
      _isAborted = false;
      _isStopping = false;
      _hasStarted = false;
      _didStartupRetry = false;
      _isRetrying = false;
      _latestInterim = '';
      _finalEmitted = false;

      // Watchdog in case browser speech service hangs on start (longer on iOS for permission prompt / Siri init)
      _clearWatchdog();
      _clearCooldown();
      const watchdogMs = isIOS() ? 8000 : 4000;
      _watchdogTimer = setTimeout(() => {
        if (_state === 'starting') {
          console.warn(`[SpeechSession] Watchdog timeout: microphone initialization took >${watchdogMs / 1000}s. Forcing abort.`);
          _state = 'idle';
          _isRetrying = false;
          try { recognition?.abort(); } catch(_) {}
          onError?.('Microphone initialization timed out. Please tap to retry.');
        }
      }, watchdogMs);

      // Call start synchronously within user gesture so iOS Safari preserves user-activation token
      _invokeStart();
      return true;
    },
    stop() {
      _isStopping = true;
      _isRetrying = false;
      _clearWatchdog();
      _clearCooldown();
      _markIOSTeardown();
      if (_maxDurationTimer) {
        clearTimeout(_maxDurationTimer);
        _maxDurationTimer = null;
      }
      if (_state === 'listening' || _state === 'starting') {
        _state = 'stopping';
        try { recognition?.stop(); } catch (_) {}
      }
    },
    abort() {
      _isAborted = true;
      _isRetrying = false;
      _clearWatchdog();
      _clearCooldown();
      _markIOSTeardown();
      if (_maxDurationTimer) {
        clearTimeout(_maxDurationTimer);
        _maxDurationTimer = null;
      }
      const wasActive = _state !== 'idle';
      _state = 'idle';
      // CRITICAL: Strip all event listeners immediately to prevent asynchronous ghost events from destroying subsequent sessions
      _detachRecognition(recognition);
      // Only call native abort() if actually active; calling abort() on an idle iOS instance wedges Q2+ audio tap
      if (wasActive) {
        try { recognition?.abort(); } catch (_) {}
      }
    },
    getState() { return _state; },
    isListening() { return _state === 'listening' || _state === 'starting'; },
  };
}

/**
 * Normalize transcript:
 * - lowercase, trim
 * - "I'm" -> "I am"
 * - "I've" -> "I have" etc. for common contractions
 */
function normalizeTranscript(text) {
  return text
    .trim()
    .replace(/\bi'm\b/gi, 'I am')
    .replace(/\bi've\b/gi, 'I have')
    .replace(/\bi'll\b/gi, 'I will')
    .replace(/\bi'd\b/gi, 'I would')
    .replace(/\bdon't\b/gi, 'do not')
    .replace(/\bdoesn't\b/gi, 'does not')
    .replace(/\bcan't\b/gi, 'cannot')
    .replace(/\bwon't\b/gi, 'will not')
    .replace(/\baren't\b/gi, 'are not')
    .replace(/\bwasn't\b/gi, 'was not')
    .replace(/\bweren't\b/gi, 'were not')
    .replace(/\bhasn't\b/gi, 'has not')
    .replace(/\bhaven't\b/gi, 'have not')
    .replace(/\bhadn't\b/gi, 'had not');
}

/**
 * Lightweight compressed audio recorder for Gemini Multimodal speech evaluation & Drive archival.
 * Records at ~20 kbps (Opus/WebM or MP4 fallback) so 30s of speech is ~75 KB (0 Supabase Storage).
 */
export function createCompressedAudioRecorder({ audioBitsPerSecond = 20000, maxSilenceMs = 0, onSilence = null } = {}) {
  let stream = null;
  let recorder = null;
  let chunks = [];
  let startedAt = 0;
  let mimeType = '';
  let aborted = false;
  let silenceTimer = null;
  let audioCtx = null;

  const cleanup = () => {
    if (silenceTimer) { clearInterval(silenceTimer); silenceTimer = null; }
    if (audioCtx) { try { audioCtx.close(); } catch (_) {} audioCtx = null; }
    try {
      if (stream) {
        stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
      }
    } catch (_) {}
    stream = null;
    recorder = null;
  };

  return {
    async start() {
      if (typeof MediaRecorder === 'undefined' || !navigator?.mediaDevices?.getUserMedia) {
        return false;
      }
      aborted = false;
      chunks = [];
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
          });
        } catch (_) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        mimeType = getSupportedAudioMimeType() || '';
        const opts = { audioBitsPerSecond };
        if (mimeType) opts.mimeType = mimeType;
        try {
          recorder = new MediaRecorder(stream, opts);
        } catch (_) {
          recorder = new MediaRecorder(stream);
        }
        mimeType = recorder.mimeType || mimeType || 'audio/webm';
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        startedAt = Date.now();
        recorder.start(500);
        if (maxSilenceMs > 0 && typeof onSilence === 'function') {
          try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
              audioCtx = new AudioCtx();
              const src = audioCtx.createMediaStreamSource(stream);
              const analyser = audioCtx.createAnalyser();
              analyser.fftSize = 512;
              src.connect(analyser);
              const data = new Uint8Array(analyser.fftSize);
              let lastVoiceAt = Date.now();
              silenceTimer = setInterval(() => {
                if (aborted || !recorder || recorder.state !== 'recording') return;
                analyser.getByteTimeDomainData(data);
                let peak = 0;
                for (let i = 0; i < data.length; i++) {
                  const dev = Math.abs(data[i] - 128);
                  if (dev > peak) peak = dev;
                }
                if (peak >= 4) lastVoiceAt = Date.now();
                if (Date.now() - lastVoiceAt >= maxSilenceMs) {
                  if (silenceTimer) { clearInterval(silenceTimer); silenceTimer = null; }
                  onSilence();
                }
              }, 250);
            }
          } catch (_) {}
        }
        return true;
      } catch (_) {
        cleanup();
        return false;
      }
    },
    stop() {
      return new Promise((resolve) => {
        if (!recorder || recorder.state === 'inactive') {
          cleanup();
          resolve(null);
          return;
        }
        recorder.onstop = () => {
          const durationMs = Math.max(0, Date.now() - startedAt);
          if (aborted || chunks.length === 0) {
            cleanup();
            resolve(null);
            return;
          }
          const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
          cleanup();
          if (blob.size < 500 || blob.size > 4 * 1024 * 1024) {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = String(reader.result || '');
            const commaIdx = dataUrl.indexOf(',');
            const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
            resolve(base64 ? { base64, mimeType: blob.type || mimeType || 'audio/webm', sizeBytes: blob.size, durationMs } : null);
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        };
        try {
          recorder.stop();
        } catch (_) {
          cleanup();
          resolve(null);
        }
      });
    },
    abort() {
      aborted = true;
      try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch (_) {}
      cleanup();
    }
  };
}
