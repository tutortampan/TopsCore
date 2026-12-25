---
name: portal-routing-guard
description: Enforce separated CEC & TOP portal routing (cec-gate.html, top-gate.html, cec-desk.html, top-desk.html) and prevent legacy institution-dropdown gate UI (gate.html / #sec-institution) from ever resurfacing.
---

# Portal Routing Guard (CEC & TOP Separated Gates)

Use this skill whenever modifying login gates, routing, PWA manifests, Service Worker caches, or session redirects in TopsCore LMS.

## Mandatory Routing Invariants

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

## Quick Verification Checklist

Run via PowerShell:
```powershell
Select-String -Path "cec-gate.html","top-gate.html","gate.html" -Pattern "sec-institution"
Select-String -Path "index.html","lobby.html","js\session.js","js\result.js","js\dashboard.js","sw.js","manifest.json" -Pattern "gate\.html"
```
Both searches MUST return **0 matches**.
