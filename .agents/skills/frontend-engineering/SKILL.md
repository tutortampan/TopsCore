---
name: frontend-engineering
description: >-
  Unified Frontend Engineering skill covering client-side security (XSS prevention, output sanitization), modern ES6+ JavaScript patterns, and web performance optimization for TopsCore LMS.
---

# Frontend Engineering (Security, Modern JS & Performance)

This skill governs secure, clean, and high-performance frontend JavaScript/HTML/CSS engineering in TopsCore LMS.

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
- **Strict UTF-8 & Module Hygiene**: Keep ES module imports clean and verified (`npm.cmd run test:imports`).

---

## 3. Web Performance Optimization (TopsCore §0.1.1 & §0.1.2)
- **Zero Forced Synchronous Layout Reflows**: Never read layout metrics (`scrollWidth`, `clientWidth`, `getBoundingClientRect`, `getComputedStyle`) inside DOM-writing loops. Batch reads first, writes after, or measure text via offscreen `<canvas>`.
- **Supabase-First Non-Blocking Rendering**: Render immediately from Supabase/cached snapshots; run slow external syncs (e.g., Google Sheets) in the background without blocking first paint.
- **Tab-Switch Snapshot & Scoped Caching**: Cache tab snapshots in-memory (`window._classHubCache`) and invalidate only on mutations (`clearAdminCache()`). Never use `select('*')` on heavy tables or `forceRefresh = true` on large payloads in normal flows.
- **Lazy Heavy Vendors**: Load `.min.css` bundles, preload critical core scripts, and lazy-load heavy export libraries (>500 KB like `html2pdf.bundle.min.js`) only on user click.
- **Filtered Observers & Throttled Loops**: Filter `MutationObserver` callbacks to relevant target nodes only, and pause `<canvas>` animations when `document.hidden` or `prefers-reduced-motion` is active.
