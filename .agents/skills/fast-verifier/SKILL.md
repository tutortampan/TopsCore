---
name: fast-verifier
description: >-
  All-in-one Verification, Systematic Debugging, and Workspace Hygiene skill for TopsCore LMS. Triggered by /verify, /test-fast, /clean, /hygiene, or when encountering any bug, test failure, or unexpected behavior.
---

# Verifier, Systematic Debugger & Workspace Hygiene

This skill combines **fast codebase verification**, **root-cause systematic debugging**, and **workspace hygiene enforcement** for TopsCore LMS.

> **Execution Standard — "Leave no stone unturned":** Jalankan setiap verifikasi, debugging, pengecekan varian, dan pembersihan secara **teliti, presisi, hati-hati, cepat, cermat, tepat, dan akurat** — telusuri akar masalah, seluruh file/importer terkait, serta sisa script atau artefak sementara sampai nol temuan tersisa.

## Trigger Shortcuts
- **`/verify`** *(or `/test-fast`)* — Fast AST syntax, CSS build & safeguards check (`npm.cmd run test:fast`)
- **`/clean`** *(or `/hygiene`)* — Workspace hygiene & scratch cleanup (`npm.cmd run check:hygiene`)

## Execution Commands
```powershell
npm.cmd run test:fast
npm.cmd run check:hygiene
```

---

## 1. Fast Verification (`/verify`)
Runs in `< 1.5s` without spawning headless browsers:
1. **In-Process AST Syntax Engine**: Scans all 50+ JavaScript files for zero syntax errors.
2. **CSS Build Pipeline**: Validates and minifies `style.css`, `dashboard.css`, `result.css`, `test.css`, `auth.css`, `tutor.css`, `dialogue.css`, `project.css`, `components/avatars.css`, and `admin.css`.
3. **Repetitive Mastery & Dashboard Safeguards**: Validates forgiven/manual override metadata, Words vs Phrases classification, and 14-attempt payload balancing.
4. **Targeted vs Full Testing**: Use `npm.cmd test` (`scripts/test_smart.mjs`) for git-aware targeted suites, and reserve `npm.cmd run test:full` for end-of-phase or core architecture changes (`js/grading.js`, `js/api.js`, `package.json`).
5. **Bulk CSS/JS Edit Guardrails (Windows PowerShell 5.1)**:
   - Always edit `css/admin/*.css` source files (never only `css/admin.css`), then run `npm.cmd run build:css`.
   - For multi-file regex edits/audits, write a `.mjs` scratch script in `<appDataDir>/brain/<conversation-id>/scratch/` instead of inline `node -e` (avoids PowerShell quoting corruption).
   - After any CSS or inline-style regex rewrite, verify whitespace before `!important` (e.g., `10px !important`, never `10px!important`) and balanced CSS braces before running `build:css`.
   - **CSS `calc()` Minifier Guard**: Keep whitespace around `+`/`-` inside `calc(...)` (never strip `+` in `minifyCss()`); invalid `calc(40px+env(...))` silently collapses `#bottom-app-banner` to `1px`.
6. **Windows Node, ESM Syntax & Scratch Playwright Traps**:
   - **Node `PATH`**: If `node` is unrecognized in PowerShell, prepend `$env:Path = "C:\Users\USER\AppData\Local\Programs\nodejs;" + $env:Path` (or call `node.exe` directly).
   - **Direct Syntax Runner**: Run `npm.cmd run test:syntax` (or pass `--no-warnings --experimental-vm-modules` when invoking `scripts/check_all_js_syntax.mjs` directly — bare `node` fails with `Cannot use import statement outside a module`).
   - **Scratch Playwright Visual Diff**: Scripts inside `<appDataDir>/brain/<conversation-id>/scratch/` cannot bare-import `'playwright'`. Load via `createRequire(path.join(process.cwd(), 'package.json'))('playwright')`, navigate redirecting pages (e.g., `lobby.html`) with `waitUntil: 'load'`, and guard `addStyleTag(...)` with `.catch(() => {})`.
   - **Duplicate-Block `edit_file` Safety**: When deleting duplicate declarations/blocks, include unique surrounding context and run `git diff <file>` afterward to verify the surviving copy was not also removed.

---

## 2. Systematic Debugging Protocol (Before Any Fix)
Whenever encountering a bug, test failure, or unexpected behavior, **NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST**:

1. **Investigate Root Cause (Static First)**:
   - Read the full error message, stack trace, and line numbers carefully.
   - Check recent changes (`git diff` / `git status`) and trace data flow backward to the source of the bad value.
   - For click/DOM/UI bugs, diagnose statically in `< 0.2s` before touching a browser:
     1. Check Event Delegation (`e.target.closest('[data-action]')` on a stable parent).
     2. Check CSS (`pointer-events: none`, invisible overlays, z-index).
     3. Check `MutationObserver` re-entrancy loops.
2. **Analyze Patterns**:
   - Compare against working sibling code in the codebase (`AGENTS.md`, `docs/DECISIONS.md`).
   - Identify every assumption that was violated.
3. **Test Minimal Hypothesis**:
   - Form a single clear hypothesis ("X fails because Y").
   - Make the smallest surgical change to test it — never bundle unrelated speculative edits.
4. **Implement & Verify**:
   - Apply the clean root-cause fix (never suppress errors or apply band-aid workarounds).
   - Run `npm.cmd run test:fast` and the relevant targeted test suite to confirm 100% pass.
   - If 3+ fix attempts fail, stop and question the underlying architecture instead of piling on patches.

---

## 3. Workspace Hygiene (`/clean`)
Enforces `AGENTS.md` and `.agents/rules/agent-workflow.md` §6 to prevent residual file bloat:
1. **One-Off Script Eradication**: Delete temporary diagnostic/test scripts in `scripts/` immediately after verification finishes. Only permanent regression suites linked in `package.json` may persist.
2. **Plan Lifecycle Auto-Purge**: Archive completed plans in `docs/plans/` to `docs/archive/plans_completed/` and delete rejected/rolled-back plans immediately.
3. **Scratch Isolation**: Keep temporary inspection files or dumps strictly inside the brain scratch directory (`<appDataDir>/brain/<conversation-id>/scratch/`), never in the workspace root or `docs/`.

---

## 4. Version Sync, Extra Static Gates & Windows Playwright Gotchas

1. **Unified Version Sync & Singleton Guard**:
   ```powershell
   npm.cmd run check:versions:strict          # Audit SW, PWA, HTML CSS/JS, & ES module singletons
   npm.cmd run bump -- --dry-run --unify-all  # Preview next version (> highest vNNN repo-wide)
   npm.cmd run bump -- --unify-all            # Sync sw.js, js/pwa.js, *.html, & all js/ imports + rebuild CSS
   ```
   - Never bump a single `import ... from './foo.js?v=...'` or `modulepreload` tag manually; split `?v=` URLs cause double fetches and separate module instances/caches.
2. **HTML & Supabase Edge Function Checks** *(when touching `*.html` or `supabase/functions/`)*:
   ```powershell
   npm.cmd run lint:html
   deno check --config supabase/functions/deno.json supabase/functions/<fn>/index.ts
   ```
3. **Dual Playwright Browser Runtime**:
   - `@playwright/test` (`1.63.0`) and `playwright` (`1.64.0`, used by `preview:*`) currently expect different Chromium revisions. When setting up a fresh machine, install **both**:
     ```powershell
     npx.cmd playwright install chromium
     node node_modules/playwright/cli.js install chromium
     ```
4. **ESLint `no-undef` & `no-unreachable` Gate** *(wired in `.github/workflows/ci.yml`)*:
   ```powershell
   npx.cmd eslint js/ sw.js --rule "no-undef:error" --rule "no-unreachable:error" --quiet
   ```
   - Browser/Web API globals live in `eslint.config.js` with a dedicated `sw.js` block and `process` scoped strictly to `js/api.js` and `js/supabase.js`.
   - Always import helpers explicitly (`escapeHtml`, `getSvgIcon`, `toShortLevel`, `clearAdminCache`, etc.) instead of relying on implicit `window.*` globals.
5. **Playwright & Network Test Isolation Rules**:
   - **Never mix Browser/Server/Network suites into an un-timed bulk loop** — run `[BROWSER, SERVER]` (`test:admin-spatial`, `test:modes`, `test:registration:hierarchy`, `test:roster:flex`) and `[NET]` (`test:duration`, `test:lean-storage`) separately with explicit per-suite timeouts (e.g., `25–55s`) and `NotificationTimeoutSeconds`.
   - **Always set `serviceWorkers: 'block'`** in Playwright `browser.newContext(...)` to prevent PWA controller auto-reload from destroying the execution context mid-test.
   - **Use portable paths & canonical URLs**: Hit `room.html` (never legacy `/admin.html`) and use `os.tmpdir()` / env vars (never hardcoded user profile paths like `C:/Users/Top/...`).
