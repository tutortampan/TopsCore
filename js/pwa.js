// js/pwa.js
// Production PWA Registration & Install Handler for TopsCore LMS

let deferredInstallPrompt = null;

// ─── DEPLOY VERSION: Keep in sync with BUILD_DATE in sw.js ───────────────────
// Update this string every deploy so browsers re-fetch the latest sw.js.
const SW_VERSION = '20261208_v303';

export function initPWA() {
  // 1. Register Service Worker with safe update detection
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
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
    });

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

  // 3. Handle beforeinstallprompt event (Chromium / Android)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    console.log('[PWA] beforeinstallprompt captured.');

    // Only show if user hasn't dismissed it in current session
    const dismissKey = getPwaDismissKey();
    if (sessionStorage.getItem(dismissKey) === '1') {
      return;
    }

    renderInstallBanner();
  });

  // 3. Handle appinstalled event
  window.addEventListener('appinstalled', () => {
    console.log('[PWA] TopsCore was successfully installed as an app!');
    deferredInstallPrompt = null;
    hideInstallBanner();
  });
}

function isTutorDeskPage() {
  return typeof window !== 'undefined' && window.location.pathname.includes('desk.html');
}

function getPwaAppLabel() {
  return isTutorDeskPage() ? 'Tutor Desk' : 'TopsCore App';
}

function getPwaDismissKey() {
  return isTutorDeskPage() ? 'topscore_tutor_pwa_dismissed' : 'topscore_pwa_dismissed';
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
 * Seamless Bottom-Banner Refresh Button for ALL Pages with #bottom-ad-banner
 * Turns the centered "TopsCore by Mr. Top" label into an inline refresh trigger.
 */
function mountInlinePwaRefreshButton() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const path = (window.location.pathname || '').toLowerCase();
  const isGate = path.includes('gate.html') || path === '/' || path.endsWith('/index.html');

  const attach = () => {
    if (document.getElementById('pwa-inline-refresh-btn')) return;
    const bottomBanner = document.getElementById('bottom-ad-banner');
    if (!bottomBanner) return;

    const centerTarget = bottomBanner.querySelector('.bottom-bar-center, .banner-brand-wrap, .banner-brand-content');
    const host = centerTarget || bottomBanner;
    const brandHtml = host.innerHTML.trim() || '<span class="banner-brand">TopsCore</span>&nbsp;<span class="banner-author">by Mr. Top</span>';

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

// Auto-run if imported directly
if (typeof window !== 'undefined') {
  initPWA();
}
