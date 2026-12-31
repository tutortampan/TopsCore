// TopsCore LMS — Universal Zero-Egress Anti-Cheat Engine (SSOT)
// Shared by ALL test & project pages: test.html, storytelling_test.html, speaking_project.html, and future engines.
// Strict Zero-Egress: 100% Web Audio API tones (zero Base64 audio, zero Supabase polling).

export const STANDARD_ANTI_CHEAT_RULES = Object.freeze({
  maxStrikes: 10,
  countdownSeconds: 10,
  debounceMs: 2000,
  blurGraceMs: 600,
  splitScreenReductionRatio: 0.25,
});

let _sharedAudioCtx = null;

function getAudioContext() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!_sharedAudioCtx) _sharedAudioCtx = new AudioCtx();
    if (_sharedAudioCtx.state === 'suspended') _sharedAudioCtx.resume().catch(() => {});
    return _sharedAudioCtx;
  } catch (_) {
    return null;
  }
}

export function playAntiCheatTone(type = 'warning_tone') {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (type === 'calm') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }
    [0, 0.18].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(i === 0 ? 780 : 620, now + offset);
      gain.gain.setValueAtTime(0.08, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    });
  } catch (_) {}
}

function defaultIsFormControl(el) {
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT'));
}

/**
 * Mount and activate the canonical TopsCore anti-cheat suite on any test or project page.
 *
 * @param {Object} options
 * @param {string} [options.storageKey] - sessionStorage key for persisting strike count across reloads
 * @param {string} [options.returnLabel='RETURN TO TEST'] - button label in the WARNING modal
 * @param {string} [options.blurContainerId] - optional element ID to receive `.is-ac-blurred` while active
 * @param {string} [options.overlayId] - reuse an existing overlay element (e.g. 'cheat-overlay' or 'project-anticheat-overlay')
 * @param {boolean} [options.useProjectModalStyle=false] - render the compact `.project-ac-overlay` variant when auto-mounting
 * @param {number} [options.maxStrikes=10]
 * @param {number} [options.countdownSeconds=10]
 * @param {boolean} [options.blockGlobalShortcuts=true] - intercept F12 / Ctrl+Shift+I / DevTools shortcuts
 * @param {() => boolean} [options.isActive] - return false to temporarily suspend triggers (e.g. before start / after submit)
 * @param {() => boolean} [options.isMicActive] - return true during active audio/video recording to prevent false alarms
 * @param {(el: EventTarget | null) => boolean} [options.isProtectedWritingTarget] - fields where paste/copy/cut/drop are blocked
 * @param {(reason: string, strikes: number) => void} [options.onViolation]
 * @param {(strikes: number) => void} [options.onAutoSubmit]
 */
export function createAntiCheatController(options = {}) {
  const maxStrikes = Number(options.maxStrikes || STANDARD_ANTI_CHEAT_RULES.maxStrikes);
  const countdownSeconds = Number(options.countdownSeconds || STANDARD_ANTI_CHEAT_RULES.countdownSeconds);
  const debounceMs = Number(options.debounceMs || STANDARD_ANTI_CHEAT_RULES.debounceMs);
  const blurGraceMs = Number(options.blurGraceMs || STANDARD_ANTI_CHEAT_RULES.blurGraceMs);
  const splitRatio = Number(options.splitScreenReductionRatio || STANDARD_ANTI_CHEAT_RULES.splitScreenReductionRatio);
  const returnLabel = options.returnLabel || 'RETURN TO TEST';
  const blockGlobalShortcuts = options.blockGlobalShortcuts !== false;
  const lockBackButton = Boolean(options.lockBackButton);
  const isActive = typeof options.isActive === 'function' ? options.isActive : () => true;
  const isMicActive = typeof options.isMicActive === 'function' ? options.isMicActive : () => false;
  const isProtected = typeof options.isProtectedWritingTarget === 'function' ? options.isProtectedWritingTarget : () => false;
  const getStorageKey = typeof options.storageKey === 'function'
    ? options.storageKey
    : () => String(options.storageKey || 'topscore_ac_strikes');

  let strikes = 0;
  let lastTrigger = 0;
  let overlayOpen = false;
  let countdownTimer = null;
  let countdownRemaining = countdownSeconds;
  let blurTimer = null;
  let destroyed = false;
  const baselineW = window.visualViewport ? window.visualViewport.width : window.innerWidth;
  const baselineH = window.visualViewport ? window.visualViewport.height : window.innerHeight;

  function loadStrikes() {
    try {
      const saved = Number(sessionStorage.getItem(getStorageKey()) || 0);
      if (!Number.isNaN(saved) && saved > 0) strikes = saved;
    } catch (_) {}
  }

  function saveStrikes() {
    try {
      sessionStorage.setItem(getStorageKey(), String(strikes));
    } catch (_) {}
  }

  function clearCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function resolveOverlayEls() {
    const existingCheat = document.getElementById(options.overlayId || 'cheat-overlay');
    if (existingCheat) {
      const isProjectVariant = existingCheat.classList.contains('project-ac-overlay');
      return {
        overlay: existingCheat,
        isProjectVariant,
        strikesEl: existingCheat.querySelector(isProjectVariant ? '#project-ac-strikes' : '#cheat-strikes-badge'),
        timerEl: existingCheat.querySelector(isProjectVariant ? '#project-ac-timer' : '#cheat-timer-count'),
        reasonEl: existingCheat.querySelector(isProjectVariant ? '#project-ac-reason' : '#cheat-reason'),
        dismissBtn: existingCheat.querySelector(isProjectVariant ? '#project-ac-dismiss' : '#dismiss-cheat-btn'),
      };
    }

    const useProject = Boolean(options.useProjectModalStyle);
    const el = document.createElement('div');
    if (useProject) {
      el.id = options.overlayId || 'project-anticheat-overlay';
      el.className = 'project-ac-overlay';
      el.hidden = true;
      el.innerHTML = `
        <div class="project-ac-card" role="alertdialog" aria-modal="true" aria-labelledby="project-ac-title">
          <div class="project-ac-head">
            <h2 id="project-ac-title" class="project-ac-title">WARNING!</h2>
          </div>
          <div class="project-ac-body">
            <div id="project-ac-strikes" class="project-ac-strikes">STRIKE 1 / ${maxStrikes}</div>
            <div class="project-ac-dial">
              <span id="project-ac-timer" class="project-ac-timer">${countdownSeconds}</span>
            </div>
            <div class="project-ac-label">SECONDS TO AUTO-SUBMIT</div>
          </div>
          <div class="project-ac-footer">
            <button type="button" id="project-ac-dismiss" class="project-ac-btn-return"></button>
          </div>
          <div id="project-ac-reason" class="sr-only" aria-hidden="true" style="display:none;"></div>
        </div>
      `;
      const btn = el.querySelector('#project-ac-dismiss');
      if (btn) btn.textContent = returnLabel;
    } else {
      el.id = options.overlayId || 'cheat-overlay';
      el.setAttribute('role', 'alertdialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-labelledby', 'cheat-modal-title');
      el.innerHTML = `
        <div class="cheat-box" id="cheat-box-card">
          <div class="hazard-modal-header">
            <div class="title-area hazard-title-area hazard-title-area-danger">
              <h2 id="cheat-modal-title" class="hazard-title">WARNING!</h2>
            </div>
          </div>
          <div class="cheat-modal-body">
            <div id="cheat-strikes-badge" class="cheat-strikes-badge">STRIKE 1 / ${maxStrikes}</div>
            <div class="sign-area cheat-sign-area">
              <div class="sign-icon-box cheat-sign-box">
                <div class="cheat-countdown-inner">
                  <span id="cheat-timer-count" class="cheat-timer-count">${countdownSeconds}</span>
                </div>
              </div>
            </div>
            <div class="cheat-countdown-label">SECONDS TO AUTO-SUBMIT</div>
          </div>
          <div class="hazard-modal-footer modal-footer">
            <button type="button" class="btn cheat-btn-return" id="dismiss-cheat-btn"></button>
          </div>
          <div id="cheat-title" class="sr-only" aria-hidden="true" style="display:none;">Security Violation Detected</div>
          <div id="cheat-reason" class="sr-only" aria-hidden="true" style="display:none;"></div>
        </div>
      `;
      const btn = el.querySelector('#dismiss-cheat-btn');
      if (btn) btn.textContent = returnLabel;
    }
    document.body.appendChild(el);
    return resolveOverlayEls();
  }

  function showOverlay(overlay, isProjectVariant) {
    if (isProjectVariant) overlay.hidden = false;
    else overlay.classList.add('active');
    if (options.blurContainerId) {
      document.getElementById(options.blurContainerId)?.classList.add('is-ac-blurred');
    }
  }

  function hideOverlay(overlay, isProjectVariant) {
    if (isProjectVariant) overlay.hidden = true;
    else overlay.classList.remove('active');
    if (options.blurContainerId) {
      document.getElementById(options.blurContainerId)?.classList.remove('is-ac-blurred');
    }
  }

  function dismiss() {
    clearCountdown();
    overlayOpen = false;
    const refs = resolveOverlayEls();
    hideOverlay(refs.overlay, refs.isProjectVariant);
  }

  function autoSubmitNow() {
    clearCountdown();
    if (typeof options.onAutoSubmit === 'function') {
      options.onAutoSubmit(strikes);
    }
    setTimeout(() => dismiss(), 1200);
  }

  function trigger(reason = 'Security violation detected') {
    if (destroyed || !isActive()) return;
    const now = Date.now();
    if (overlayOpen || now - lastTrigger < debounceMs) return;
    lastTrigger = now;
    strikes += 1;
    overlayOpen = true;
    saveStrikes();
    playAntiCheatTone(strikes <= 3 ? 'calm' : 'warning_tone');
    if (typeof options.onViolation === 'function') {
      options.onViolation(reason, strikes);
    }

    const refs = resolveOverlayEls();
    if (refs.reasonEl) refs.reasonEl.textContent = reason;

    if (strikes > maxStrikes) {
      if (refs.strikesEl) refs.strikesEl.textContent = `LIMIT EXCEEDED (${maxStrikes} / ${maxStrikes})`;
      if (refs.timerEl) refs.timerEl.textContent = '0';
      if (refs.dismissBtn) refs.dismissBtn.style.display = 'none';
      showOverlay(refs.overlay, refs.isProjectVariant);
      autoSubmitNow();
      return;
    }

    const isFinal = strikes === maxStrikes;
    if (refs.strikesEl) {
      refs.strikesEl.textContent = isFinal
        ? `FINAL WARNING (${strikes} / ${maxStrikes})`
        : `STRIKE ${strikes} / ${maxStrikes}`;
    }
    if (refs.dismissBtn) refs.dismissBtn.style.display = '';
    countdownRemaining = countdownSeconds;
    if (refs.timerEl) refs.timerEl.textContent = String(countdownRemaining);
    showOverlay(refs.overlay, refs.isProjectVariant);

    clearCountdown();
    countdownTimer = setInterval(() => {
      countdownRemaining -= 1;
      if (refs.timerEl) refs.timerEl.textContent = String(Math.max(0, countdownRemaining));
      if (countdownRemaining <= 0) {
        autoSubmitNow();
      }
    }, 1000);
  }

  function checkScreenCovered() {
    if (destroyed || !isActive() || isMicActive() || overlayOpen) return;
    const ae = document.activeElement;
    if (defaultIsFormControl(ae)) return;
    const curW = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    const curH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (baselineW > 50 && baselineH > 50 && curW > 0 && curH > 0) {
      const baseArea = baselineW * baselineH;
      const curArea = curW * curH;
      const areaRed = (baseArea - curArea) / baseArea;
      const sameOrient = (baselineH >= baselineW) === (curH >= curW);
      const hRed = (baselineH - curH) / baselineH;
      const wRed = (baselineW - curW) / baselineW;
      if ((sameOrient && (hRed >= splitRatio || wRed >= splitRatio)) || areaRed >= splitRatio) {
        trigger('Split-screen or screen resize detected');
      }
    }
  }

  const onPaste = (e) => {
    if (isProtected(e.target)) {
      e.preventDefault();
      trigger('Clipboard paste blocked');
    }
  };
  const onCopy = (e) => {
    if (isProtected(e.target)) {
      e.preventDefault();
      if (typeof options.onClipboardBlocked === 'function') options.onClipboardBlocked('copy');
    }
  };
  const onCut = (e) => {
    if (isProtected(e.target)) {
      e.preventDefault();
      if (typeof options.onClipboardBlocked === 'function') options.onClipboardBlocked('cut');
    }
  };
  const onContextMenu = (e) => {
    if (isProtected(e.target)) e.preventDefault();
  };
  const onDrop = (e) => {
    if (isProtected(e.target)) {
      e.preventDefault();
      trigger('Drag-and-drop paste blocked');
    }
  };
  const onKeyDown = (e) => {
    if (!blockGlobalShortcuts || !isActive()) return;
    if (e.key === 'F12') {
      e.preventDefault();
      trigger('DevTools Key (F12)');
    } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase())) {
      e.preventDefault();
      trigger('DevTools Shortcut');
    }
  };
  const onVisibility = () => {
    if (document.hidden && isActive() && !isMicActive()) {
      trigger('Tab or app switch detected');
    }
  };
  const onBlur = () => {
    if (!isActive() || isMicActive()) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'SELECT' || (ae.tagName === 'INPUT' && ae.type === 'file'))) return;
    if (blurTimer) clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      blurTimer = null;
      if (!document.hasFocus() && isActive() && !isMicActive()) {
        trigger('Window focus lost');
      }
    }, blurGraceMs);
  };
  const onFocus = () => {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = null;
    }
  };
  const onPopState = () => {
    if (destroyed || !isActive()) return;
    try { window.history.pushState({ topscoreAcLock: true }, '', window.location.href); } catch (_) {}
    trigger('Back button pressed / Exit attempted');
  };

  let boundDismissBtn = null;
  function init() {
    loadStrikes();
    const refs = resolveOverlayEls();
    if (refs.dismissBtn) {
      boundDismissBtn = refs.dismissBtn;
      boundDismissBtn.addEventListener('click', dismiss);
    }
    document.addEventListener('paste', onPaste);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('drop', onDrop);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('resize', checkScreenCovered);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', checkScreenCovered);
    if (lockBackButton) {
      try { window.history.pushState({ topscoreAcLock: true }, '', window.location.href); } catch (_) {}
      window.addEventListener('popstate', onPopState);
    }
  }

  function destroy() {
    destroyed = true;
    clearCountdown();
    if (blurTimer) { clearTimeout(blurTimer); blurTimer = null; }
    if (boundDismissBtn) boundDismissBtn.removeEventListener('click', dismiss);
    document.removeEventListener('paste', onPaste);
    document.removeEventListener('copy', onCopy);
    document.removeEventListener('cut', onCut);
    document.removeEventListener('contextmenu', onContextMenu);
    document.removeEventListener('drop', onDrop);
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('resize', checkScreenCovered);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', checkScreenCovered);
    if (lockBackButton) window.removeEventListener('popstate', onPopState);
  }

  init();

  return {
    trigger,
    dismiss,
    destroy,
    getStrikes: () => strikes,
    isOpen: () => overlayOpen,
    reloadStrikes: loadStrikes,
  };
}
