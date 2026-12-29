// js/pwa.js
// Production PWA Registration & Install Handler for TopsCore LMS
import { detectBrowserCompatibility } from './speech.js?v=20261209_v308';

let deferredInstallPrompt = null;
let _pwaInitialized = false;

// Capture beforeinstallprompt immediately at module load so late initPWA() calls (e.g. desk.html) never miss it
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    console.log('[PWA] beforeinstallprompt captured.');
    if (_pwaInitialized) {
      const dismissKey = getPwaDismissKey();
      if (sessionStorage.getItem(dismissKey) !== '1') {
        renderInstallBanner();
      }
    }
  });
}

// ─── DEPLOY VERSION: Keep in sync with BUILD_DATE in sw.js ───────────────────
// Update this string every deploy so browsers re-fetch the latest sw.js.
const SW_VERSION = '20261229_v448';

function resolveCurrentPwaIdentity() {
  if (typeof window === 'undefined') return null;
  const p = (window.location.pathname || '').toLowerCase();
  if (p.includes('cec-desk')) return { manifest: 'manifest-cec-desk.json', icon: 'icons/cec-tutor-icon-192.png', touchIcon: 'icons/cec-tutor-apple-touch-icon.png', title: 'CEC-Desk', theme: '#000000', inst: 'CEC', role: 'tutor' };
  if (p.includes('top-desk')) return { manifest: 'manifest-top-desk.json', icon: 'icons/top-tutor-icon-192.png', touchIcon: 'icons/top-tutor-apple-touch-icon.png', title: 'TOP-Desk', theme: '#011724', inst: 'TOP', role: 'tutor' };
  if (p.includes('cec-gate')) return { manifest: 'manifest-cec-lobby.json', icon: 'icons/cec-student-icon-192.png', touchIcon: 'icons/cec-student-apple-touch-icon.png', title: 'CEC-Lobby', theme: '#000000', inst: 'CEC', role: 'student' };
  if (p.includes('top-gate')) return { manifest: 'manifest-top-lobby.json', icon: 'icons/top-student-icon-192.png', touchIcon: 'icons/top-student-apple-touch-icon.png', title: 'TOP-Lobby', theme: '#011724', inst: 'TOP', role: 'student' };

  let inst = '';
  try {
    const params = new URLSearchParams(window.location.search || '');
    const q = (params.get('inst') || params.get('tenant') || '').trim().toUpperCase();
    if (q === 'CEC' || q === 'TOP') inst = q;
    if (!inst) {
      const raw = sessionStorage.getItem('topscore_session') || localStorage.getItem('topscore_session');
      if (raw) {
        const s = JSON.parse(raw);
        const sInst = String(s && s.institution_name || '').trim().toUpperCase();
        if (sInst.includes('TOP')) inst = 'TOP';
        else if (sInst.includes('CEC')) inst = 'CEC';
      }
    }
    if (!inst) {
      const locked = (localStorage.getItem('topscore_locked_institution') || '').toUpperCase();
      if (locked === 'TOP' || locked === 'CEC') inst = locked;
    }
  } catch (_) {}

  if (inst === 'CEC') return { manifest: 'manifest-cec-lobby.json', icon: 'icons/cec-student-icon-192.png', touchIcon: 'icons/cec-student-apple-touch-icon.png', title: 'CEC-Lobby', theme: '#000000', inst: 'CEC', role: 'student' };
  if (inst === 'TOP') return { manifest: 'manifest-top-lobby.json', icon: 'icons/top-student-icon-192.png', touchIcon: 'icons/top-student-apple-touch-icon.png', title: 'TOP-Lobby', theme: '#011724', inst: 'TOP', role: 'student' };
  return null;
}

function applyInstitutionPwaIdentity() {
  if (typeof document === 'undefined') return;
  const id = resolveCurrentPwaIdentity();
  if (!id) return;
  const manifestLink = document.querySelector('link[rel="manifest"]');
  if (manifestLink && manifestLink.getAttribute('href') !== id.manifest) {
    manifestLink.setAttribute('href', id.manifest);
  }
  const touchIcon = document.querySelector('link[rel="apple-touch-icon"]');
  if (touchIcon && touchIcon.getAttribute('href') !== id.touchIcon) {
    touchIcon.setAttribute('href', id.touchIcon);
  }
  const pngIcon = document.querySelector('link[rel="icon"][type="image/png"]');
  if (pngIcon && pngIcon.getAttribute('href') !== id.icon) {
    pngIcon.setAttribute('href', id.icon);
  }
  const svgIcon = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  if (svgIcon) {
    if (id.inst === 'CEC' && id.role === 'student') {
      svgIcon.setAttribute('href', 'icons/cec-logo.svg');
    } else {
      svgIcon.remove();
    }
  }
  const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) appleTitle.setAttribute('content', id.title);
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', id.theme);
}

export function initPWA() {
  _pwaInitialized = true;
  applyInstitutionPwaIdentity();
  // 1. Register Service Worker with safe update detection
  if ('serviceWorker' in navigator) {
    const registerSw = () => {
      navigator.serviceWorker.register(`sw.js?v=${SW_VERSION}`)
        .then(reg => {
          reg.update();
          console.log('[PWA] ServiceWorker registered with scope:', reg.scope);

          if (reg.waiting && navigator.serviceWorker.controller) {
            handleUpdateReady();
          }

          // Listen for new service worker installation
          reg.addEventListener('updatefound', () => {
            const installingWorker = reg.installing;
            if (!installingWorker) return;
            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('[PWA] New version ready! Activating immediately...');
                handleUpdateReady();
                installingWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(err => {
          console.warn('[PWA] ServiceWorker registration failed:', err);
        });
    };
    if (document.readyState === 'complete') {
      registerSw();
    } else {
      window.addEventListener('load', registerSw);
    }

    // Seamless auto-reload on version controller change (with Exam Protection)
    let isRefreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (isRefreshing) return;
      // Active test invariant: NEVER auto-reload while student is actively in test.html or test harness
      const isTakingTest = window.__isTestHarnessMode || window.location.pathname.includes('test.html');
      if (isTakingTest) {
        console.warn('[PWA] Active test in progress. Deferring reload until exam completion.');
        return;
      }
      isRefreshing = true;
      console.log('[PWA] Controller updated. Seamlessly reloading to latest version...');
      window.location.reload();
    });
  }

  // 2. Network Resilience & Offline Detection
  initNetworkStatusListener();

  // 2b. In-App Browser (WhatsApp, IG, FB, WebView) & iOS Non-Safari Guard
  mountBrowserCompatibilityGuard();

  // 3. Self-healing UI Sync Control Binding
  bindSelfHealingSync();
  mountInlinePwaRefreshButton();

  // Check if running in standalone mode (already installed as PWA)
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
                       window.navigator.standalone === true;

  if (isStandalone) {
    console.log('[PWA] App is running in standalone mode.');
    return;
  }

  // 3. If beforeinstallprompt was already captured before initPWA(), show banner now
  if (deferredInstallPrompt) {
    const dismissKey = getPwaDismissKey();
    if (sessionStorage.getItem(dismissKey) !== '1') {
      renderInstallBanner();
    }
  }

  // 3. Handle appinstalled event
  window.addEventListener('appinstalled', () => {
    console.log('[PWA] TopsCore was successfully installed as an app!');
    deferredInstallPrompt = null;
    hideInstallBanner();
  });
}

function isTutorDeskPage() {
  return typeof window !== 'undefined' && (window.location.pathname.includes('desk.html') || window.location.pathname.includes('cec-desk') || window.location.pathname.includes('top-desk'));
}

function isTutorRoomPage() {
  return typeof window !== 'undefined' && window.location.pathname.includes('room.html');
}

function getPwaAppLabel() {
  if (typeof window !== 'undefined') {
    const p = window.location.pathname;
    if (p.includes('cec-desk')) return 'CEC-Desk';
    if (p.includes('top-desk')) return 'TOP-Desk';
    if (p.includes('cec-gate')) return 'CEC-Lobby';
    if (p.includes('top-gate')) return 'TOP-Lobby';
  }
  if (isTutorDeskPage()) return 'Tutor Desk';
  if (isTutorRoomPage()) return "Tutor's Room";
  return 'TopsCore App';
}

function getPwaDismissKey() {
  if (typeof window !== 'undefined') {
    const p = window.location.pathname;
    if (p.includes('cec-desk')) return 'topscore_cec_desk_pwa_dismissed';
    if (p.includes('top-desk')) return 'topscore_top_desk_pwa_dismissed';
    if (p.includes('cec-gate')) return 'topscore_cec_lobby_pwa_dismissed';
    if (p.includes('top-gate')) return 'topscore_top_lobby_pwa_dismissed';
  }
  if (isTutorDeskPage()) return 'topscore_tutor_pwa_dismissed';
  if (isTutorRoomPage()) return 'topscore_room_pwa_dismissed';
  return 'topscore_pwa_dismissed';
}

function mountTopGateBanner(banner) {
  // Support Tutor Desk container
  const tutorLevelBox = document.getElementById('box-level-selector');
  if (tutorLevelBox && tutorLevelBox.parentNode) {
    tutorLevelBox.parentNode.insertBefore(banner, tutorLevelBox);
    return true;
  }
  // Strictly for the Student Gate (index.html) below TOPS CORE header
  const secInstitution = document.getElementById('sec-institution');
  if (secInstitution && secInstitution.parentNode) {
    secInstitution.parentNode.insertBefore(banner, secInstitution);
    return true;
  }
  const loginWrapper = document.querySelector('.login-wrapper');
  if (loginWrapper) {
    loginWrapper.insertBefore(banner, loginWrapper.firstChild);
    return true;
  }
  return false;
}

function handleUpdateReady() {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
                       window.navigator.standalone === true;
  if (isStandalone) {
    renderUpdateBanner();
  }
}

function renderUpdateBanner() {
  if (document.getElementById('pwa-update-banner')) return;
  hideInstallBanner();

  const appLabel = getPwaAppLabel();
  const banner = document.createElement('div');
  banner.id = 'pwa-update-banner';
  banner.className = 'pwa-install-banner';
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-label', `Update ${appLabel}`);
  banner.innerHTML = `
    <div class="pwa-install-card">
      <div class="pwa-install-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
        </svg>
      </div>
      <div class="pwa-install-content">
        <div class="pwa-install-title">Update ${appLabel}</div>
      </div>
      <div class="pwa-install-actions">
        <button type="button" class="pwa-btn-install" id="pwa-btn-update">Update</button>
        <button type="button" class="pwa-btn-dismiss" id="pwa-btn-update-dismiss" aria-label="Dismiss">Later</button>
      </div>
    </div>
  `;

  if (!mountTopGateBanner(banner)) return;

  const updateBtn = document.getElementById('pwa-btn-update');
  if (updateBtn) {
    updateBtn.addEventListener('click', async () => {
      updateBtn.disabled = true;
      updateBtn.textContent = 'Updating...';
      await forceHardResetApp();
    });
  }

  const dismissBtn = document.getElementById('pwa-btn-update-dismiss');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      banner.remove();
    });
  }
}

function renderInstallBanner() {
  if (document.getElementById('pwa-install-banner') || document.getElementById('pwa-update-banner')) return;

  const appLabel = getPwaAppLabel();
  const banner = document.createElement('div');
  banner.id = 'pwa-install-banner';
  banner.className = 'pwa-install-banner';
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-label', `Install ${appLabel}`);
  banner.innerHTML = `
    <div class="pwa-install-card">
      <div class="pwa-install-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
        </svg>
      </div>
      <div class="pwa-install-content">
        <div class="pwa-install-title">Install ${appLabel}</div>
      </div>
      <div class="pwa-install-actions">
        <button type="button" class="pwa-btn-install" id="pwa-btn-install">Install</button>
        <button type="button" class="pwa-btn-dismiss" id="pwa-btn-dismiss" aria-label="Dismiss">Later</button>
      </div>
    </div>
  `;

  if (!mountTopGateBanner(banner)) {
    // Never render the install banner on internal student study pages (dashboard, test, result)
    return;
  }

  // Hook install button
  const installBtn = document.getElementById('pwa-btn-install');
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      installBtn.disabled = true;
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        console.log('[PWA] User choice:', choice.outcome);
        if (choice.outcome === 'accepted') {
          hideInstallBanner();
        }
      } catch (err) {
        console.warn('[PWA] Prompt error:', err);
      } finally {
        deferredInstallPrompt = null;
        installBtn.disabled = false;
      }
    });
  }

  // Hook dismiss button
  const dismissBtn = document.getElementById('pwa-btn-dismiss');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      sessionStorage.setItem(getPwaDismissKey(), '1');
      hideInstallBanner();
    });
  }
}

function hideInstallBanner() {
  const banner = document.getElementById('pwa-install-banner');
  if (banner) {
    banner.remove();
  }
}

function initNetworkStatusListener() {
  if (typeof window === 'undefined') return;

  function showStatus(isOnline) {
    let badge = document.getElementById('pwa-offline-badge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'pwa-offline-badge';
      badge.className = 'pwa-offline-badge';
      badge.setAttribute('role', 'status');
      badge.setAttribute('aria-live', 'polite');
      document.body.appendChild(badge);
    }

    if (!isOnline) {
      badge.className = 'pwa-offline-badge offline';
      badge.innerHTML = '<span class="pwa-network-dot" aria-hidden="true"></span><span>Offline Mode — Using Cached Data</span>';
      badge.style.display = 'flex';
      badge.style.opacity = '1';
    } else {
      // Only show "Back Online" if it was previously offline
      if (badge.classList.contains('offline')) {
        badge.className = 'pwa-offline-badge online';
        badge.innerHTML = '<span class="pwa-network-dot" aria-hidden="true"></span><span>Back Online</span>';
        badge.style.display = 'flex';
        badge.style.opacity = '1';
        setTimeout(() => {
          badge.style.opacity = '0';
          setTimeout(() => { badge.style.display = 'none'; }, 300);
        }, 2500);
      }
    }
  }

  window.addEventListener('offline', () => showStatus(false));
  window.addEventListener('online', () => showStatus(true));

  // Initial check on load
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showStatus(false);
  }
}

/**
 * Emergency Self-Healing Cache Reset Protocol
 * Purges all service workers, clears CacheStorage, and triggers a hard clean reload.
 */
export async function forceHardResetApp() {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        await reg.unregister();
      }
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      for (const key of keys) {
        await caches.delete(key);
      }
    }
    sessionStorage.removeItem('topscore_pwa_dismissed');
    sessionStorage.removeItem('topscore_tutor_pwa_dismissed');
    sessionStorage.removeItem('topscore_room_pwa_dismissed');
    sessionStorage.removeItem('topscore_cec_desk_pwa_dismissed');
    sessionStorage.removeItem('topscore_top_desk_pwa_dismissed');
    sessionStorage.removeItem('topscore_cec_lobby_pwa_dismissed');
    sessionStorage.removeItem('topscore_top_lobby_pwa_dismissed');
  } catch (err) {
    console.error('[PWA] Force reset error:', err);
  } finally {
    const cleanUrl = window.location.origin + window.location.pathname + '?refresh=' + Date.now();
    window.location.replace(cleanUrl);
  }
}

export function bindSelfHealingSync() {
  if (typeof document === 'undefined') return;
  const syncBtn = document.getElementById('app-sync-btn');
  if (!syncBtn) return;
  syncBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    syncBtn.disabled = true;
    syncBtn.classList.add('syncing');
    syncBtn.setAttribute('aria-label', 'Refreshing...');
    await forceHardResetApp();
  });
}

/**
 * Seamless Bottom-Banner Refresh Button for ALL Pages with #bottom-app-banner
 * Turns the centered "TopsCore by Mr. Top" label into an inline refresh trigger.
 */
function mountInlinePwaRefreshButton() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const path = (window.location.pathname || '').toLowerCase();
  const isGate = path.includes('gate.html') || path === '/' || path.endsWith('/index.html');

  const attach = () => {
    if (document.getElementById('pwa-inline-refresh-btn')) return;
    const bottomBanner = document.getElementById('bottom-app-banner');
    if (!bottomBanner) return;

    const centerTarget = bottomBanner.querySelector('.bottom-bar-center, .banner-brand-wrap, .banner-brand-content');
    const host = centerTarget || bottomBanner;
    const brandHtml = host.innerHTML.trim() || '<img src="icons/topscore-logo-white.png" alt="TopsCore" class="banner-logo-img" style="height:20px;width:auto;object-fit:contain;display:block;" />';

    const btn = document.createElement('button');
    btn.id = 'pwa-inline-refresh-btn';
    btn.type = 'button';
    btn.title = 'Refresh / Sync';
    btn.setAttribute('aria-label', 'Refresh / Sync');
    btn.innerHTML = brandHtml;
    btn.style.cssText = [
      'pointer-events:auto',
      'background:transparent',
      'border:none',
      'height:40px',
      'min-height:40px',
      'padding:0 10px',
      'margin:0',
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'gap:4px',
      'color:inherit',
      'font:inherit',
      'letter-spacing:inherit',
      'cursor:pointer',
      'transition:opacity 0.15s ease'
    ].join(';');

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      btn.disabled = true;
      btn.style.opacity = '0.5';
      window.__isIntentionalPwaRefresh = true;
      if (isGate) {
        await forceHardResetApp();
        return;
      }
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) reg.update().catch(() => {});
        }
      } catch (_) {}
      window.location.reload();
    });

    if (centerTarget) {
      bottomBanner.style.position = bottomBanner.style.position || 'relative';
      centerTarget.style.position = 'absolute';
      centerTarget.style.left = '50%';
      centerTarget.style.top = '50%';
      centerTarget.style.transform = 'translate(-50%, -50%)';
      centerTarget.style.width = 'auto';
      centerTarget.innerHTML = '';
      centerTarget.appendChild(btn);
    } else {
      bottomBanner.innerHTML = '';
      bottomBanner.appendChild(btn);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attach, { once: true });
  } else {
    attach();
  }
}

if (typeof window !== 'undefined') {
  window.forceHardResetApp = forceHardResetApp;
}

/**
 * Warn students who open TopsCore inside WhatsApp, Instagram, Telegram, Facebook,
 * or non-Safari iOS browsers where Web Speech API voice recording fails.
 */
function mountBrowserCompatibilityGuard() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const compat = detectBrowserCompatibility();
  if (compat.supported) return;

  const isTestPage = window.location.pathname.includes('test.html');
  const dismissKey = 'topscore_browser_compat_dismissed';
  if (!isTestPage && sessionStorage.getItem(dismissKey) === '1') return;

  const attach = () => {
    if (document.getElementById('topscore-browser-compat-modal')) return;

    const overlay = document.createElement('div');
    overlay.id = 'topscore-browser-compat-modal';
    overlay.style.cssText = 'position:fixed; inset:0; z-index:99999; background:rgba(9,13,22,0.88); backdrop-filter: none; display:flex; align-items:center; justify-content:center; padding:10px; box-sizing:border-box; font-family:var(--font-sans,"Inter",sans-serif);';

    const titleText = compat.isIOS ? 'OPEN IN SAFARI' : 'OPEN IN CHROME';
    const bodyDesc = compat.isIOS
      ? `Voice recording does not work in ${compat.appName || 'this browser'} on iPhone. Copy this link and open it in Apple Safari, then enable Dictation (Settings > General > Keyboard > Enable Dictation).`
      : `Voice recording does not work inside ${compat.appName || 'in-app browsers'}. Open this page in Google Chrome to continue.`;

    const androidIntentUrl = `intent://${window.location.host}${window.location.pathname}${window.location.search}#Intent;scheme=https;package=com.android.chrome;end`;

    const card = document.createElement('div');
    card.style.cssText = 'width:100%; max-width:400px; background:var(--dark-anchor); border:1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45); border-radius:10px; overflow:hidden; box-shadow:0 16px 40px rgba(0,0,0,0.6); display:flex; flex-direction:column;';

    card.innerHTML = `
      <div style="height:40px; min-height:40px; padding:0 10px; background:var(--dark-anchor); border-bottom:1px solid rgba(255,255,255,0.1); display:flex; align-items:center; gap:10px; box-sizing:border-box;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--grade-c, #facc15)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        <span style="font-size:16px; font-weight:var(--fw-strong); color:#eeeeee; letter-spacing:0.02em; text-transform:uppercase; line-height:1;">${titleText}</span>
      </div>
      <div style="padding:10px; display:flex; flex-direction:column; gap:10px; box-sizing:border-box;">
        <div style="font-size:14px; font-weight:var(--fw-body); color:#f8fafc; line-height:1.45;">${bodyDesc}</div>
        <div style="padding:10px; background:var(--dark-chrome); border:1px solid rgba(255,255,255,0.12); border-radius:10px; font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; line-height:1.45;">
          ${compat.isIOS
            ? '1. Tap COPY LINK below.<br>2. Open Safari and paste the link.<br>3. Tap "aA" in address bar > Website Settings > Microphone > Allow.'
            : 'Tip: You can also tap the menu (⋮) at the top right and choose "Open in Chrome".'}
        </div>
      </div>
      <div style="height:60px; min-height:60px; padding:10px; background:var(--dark-anchor); border-top:1px solid rgba(255,255,255,0.1); display:flex; align-items:center; justify-content:space-between; gap:10px; box-sizing:border-box;">
        <button type="button" id="topscore-compat-close" style="height:40px; min-height:40px; padding:0 20px; border-radius:10px; background:transparent; border:1px solid rgba(255,255,255,0.22); color:#cbd5e1; font-size:14px; font-weight:var(--fw-strong); cursor:pointer;">CLOSE</button>
        <div style="display:flex; align-items:center; gap:10px;">
          ${compat.isAndroid ? `<a href="${androidIntentUrl}" style="height:40px; min-height:40px; padding:0 20px; border-radius:10px; background:var(--quad-c); border:1px solid var(--quad-c); color:#ffffff; font-size:14px; font-weight:var(--fw-strong); text-decoration:none; display:inline-flex; align-items:center; justify-content:center; box-sizing:border-box;">OPEN IN CHROME</a>` : ''}
          <button type="button" id="topscore-compat-copy" style="height:40px; min-height:40px; padding:0 20px; border-radius:10px; background:${compat.isAndroid ? 'transparent' : 'var(--quad-c)'}; border:1px solid var(--quad-c); color:${compat.isAndroid ? 'var(--quad-c)' : '#0f172a'}; font-size:14px; font-weight:var(--fw-strong); cursor:pointer;">COPY LINK</button>
        </div>
      </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const closeBtn = document.getElementById('topscore-compat-close');
    const copyBtn = document.getElementById('topscore-compat-copy');
    closeBtn?.addEventListener('click', () => {
      sessionStorage.setItem(dismissKey, '1');
      overlay.remove();
    });
    copyBtn?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        copyBtn.textContent = 'COPIED!';
        setTimeout(() => { copyBtn.textContent = 'COPY LINK'; }, 2000);
      } catch (_) {
        window.prompt('Copy this link and open it in your browser:', window.location.href);
      }
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attach, { once: true });
  } else {
    attach();
  }
}

// Auto-run if imported directly
if (typeof window !== 'undefined') {
  initPWA();
}
