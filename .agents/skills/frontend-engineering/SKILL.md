---
name: frontend-engineering
description: >-
  Unified Frontend Engineering skill covering client-side security (XSS prevention, output sanitization), modern ES6+ JavaScript patterns, web performance optimization, and separated CEC/TOP portal routing guards (cec-gate.html, top-gate.html, cec-desk.html, top-desk.html; preventing legacy gate.html / desk.html / #sec-institution) for TopsCore LMS.
---

# Frontend Engineering (Security, Modern JS, Performance & Portal Routing)

This skill governs secure, clean, high-performance frontend JavaScript/HTML/CSS engineering and separated `CEC`/`TOP` portal routing invariants in TopsCore LMS.

> **Execution Standard — "Leave no stone unturned":** Periksa setiap kode frontend (HTML/CSS/JS), varian state/role/institusi (`CEC`/`TOP`, Gate/Desk/Lobby), rute, redirect, manifest, cache Service Worker, keamanan, performa, dan pembersihan secara **teliti, presisi, hati-hati, cepat, cermat, tepat, dan akurat** — cek seluruh cabang logika, helper escape, binding DOM, observer, query, import, dan pastikan nol residu legacy `gate.html`/`desk.html`/`#sec-institution` sampai tuntas.

---

## 1. Frontend Security (XSS & Output Sanitization)
- **Prefer `textContent` over `innerHTML`**: Never insert untrusted or user-supplied data (student names, notes, test titles, URLs, query params) into `innerHTML`, `outerHTML`, or `document.write()` without escaping.
- **Strict HTML Escaping**: Always pass dynamic strings through the project's HTML escape helper (`escapeHtml` / `escHtml`) before template-literal HTML rendering.
- **Safe URL & Attribute Binding**: Validate `href`/`src` URLs to reject `javascript:` or `data:text/html` payloads; never construct inline `onclick="..."` strings with unescaped user input (prefer `data-action` event delegation).
- **Zero Sensitive Data in Client Logs/Storage**: Never log tokens, PINs, or service keys to `console.*` or persist secrets in `localStorage`.

---

## 2. Modern JavaScript Patterns (ES6+ Clean Code)
- **Zero Duplication**: Extract shared helpers or parameterize data tables instead of copying logic blocks across modules.
- **Small, Single-Purpose Functions**: Use early returns and shallow nesting (`<= 3` levels) to keep functions readable and maintainable.
- **Uniform Variant Handling**: Use lookup maps/tables rather than long `if/else if` chains for grades, roles, statuses, or test types.
- **Safe Async/Await**: Always handle rejected promises with `try/catch`, provide user-safe fallback UI states, and avoid dangling background timers.
- **`await getSupabase()` (Async Client Factory)**: `getSupabase()` in `js/supabase.js` is `async` — always `const sb = await getSupabase();` (omitting `await` throws `sb.from is not a function`).
- **Strict UTF-8 & Module Hygiene**: Keep ES module imports clean and verified (`npm.cmd run test:imports`).

---

## 3. Web Performance Optimization (TopsCore §0.1.1 & §0.1.2)
- **Zero Forced Synchronous Layout Reflows**: Never read layout metrics (`scrollWidth`, `clientWidth`, `getBoundingClientRect`, `getComputedStyle`) inside DOM-writing loops. Batch reads first, writes after, or measure text via offscreen `<canvas>`.
- **Supabase-First Non-Blocking Rendering**: Render immediately from Supabase/cached snapshots; run slow external syncs (e.g., Google Sheets) in the background without blocking first paint.
- **Tab-Switch Snapshot & Scoped Caching**: Cache tab snapshots in-memory (`window._classHubCache`) and invalidate only on mutations (`clearAdminCache()`). Never use `select('*')` on heavy tables or `forceRefresh = true` on large payloads in normal flows.
- **Lazy Heavy Vendors**: Load `.min.css` bundles, preload critical core scripts, and lazy-load heavy export libraries (>500 KB like `html2pdf.bundle.min.js`) only on user click.
- **Filtered Observers & Throttled Loops**: Filter `MutationObserver` callbacks to relevant target nodes only, and pause `<canvas>` animations when `document.hidden` or `prefers-reduced-motion` is active.

---

## 4. Portal Routing Guard (`CEC` & `TOP` Separated Gates)
Enforce whenever modifying login gates, routing, PWA manifests, Service Worker caches, or session redirects:

1. **Zero Legacy Gate UI (`gate.html` & `desk.html`)**:
   - `gate.html` and `desk.html` MUST NEVER render a login form, `#sec-institution`, or vertical cascade UI.
   - Both files MUST be pure-redirect `<head>` routers that immediately forward to `top-gate.html` / `cec-gate.html` (or `top-desk.html` / `cec-desk.html`), defaulting to `cec-gate.html` / `cec-desk.html` when no institution context is present.
2. **Zero Fallback to Legacy `gate.html`**:
   - Root `index.html`, `lobby.html`, `test.html`, `result.html`, `room.html`, `js/session.js`, `js/result.js`, and `js/dashboard.js` MUST NEVER fall back to `gate.html` / `/gate.html`.
   - Always resolve to `/top-gate.html` or `/cec-gate.html` (defaulting to `cec-gate.html`).
3. **Zero `#sec-institution` in Active Gates**:
   - `cec-gate.html` and `top-gate.html` MUST NOT contain `#sec-institution` markup; each gate is institution-locked via `window.__FORCED_INSTITUTION` (`'CEC'` or `'TOP'`).
4. **SW & Manifest Parity**:
   - `sw.js` `ASSETS_TO_CACHE` MUST NOT precache `./gate.html` or `./desk.html`.
   - `manifest.json` MUST NOT point `id` or `start_url` to `./gate.html` (use `./cec-gate.html` or institution-specific manifests `manifest-cec-lobby.json`, `manifest-top-lobby.json`, `manifest-cec-desk.json`, `manifest-top-desk.json`).

**Quick Verification Checklist (Both MUST return 0 matches):**
```powershell
Select-String -Path "cec-gate.html","top-gate.html","gate.html" -Pattern "sec-institution"
Select-String -Path "index.html","lobby.html","js\session.js","js\result.js","js\dashboard.js","sw.js","manifest.json" -Pattern "gate\.html"
```
