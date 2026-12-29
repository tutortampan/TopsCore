---
name: fast-verifier
description: >-
  All-in-one Verification, Systematic Debugging, and Workspace Hygiene skill for TopsCore LMS. Triggered by /verify, /test-fast, /clean, /hygiene, or when encountering any bug, test failure, or unexpected behavior.
---

# Verifier, Systematic Debugger & Workspace Hygiene

This skill combines **fast codebase verification**, **root-cause systematic debugging**, and **workspace hygiene enforcement** for TopsCore LMS.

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
2. **CSS Build Pipeline**: Validates and minifies `style.css`, `dashboard.css`, `result.css`, `test.css`, `auth.css`, and `admin.css`.
3. **Repetitive Mastery & Dashboard Safeguards**: Validates forgiven/manual override metadata, Words vs Phrases classification, and 14-attempt payload balancing.
4. **Targeted vs Full Testing**: Use `npm.cmd test` (`scripts/test_smart.mjs`) for git-aware targeted suites, and reserve `npm.cmd run test:full` for end-of-phase or core architecture changes (`js/grading.js`, `js/api.js`, `package.json`).
5. **Bulk CSS/JS Edit Guardrails (Windows PowerShell 5.1)**:
   - Always edit `css/admin/*.css` source files (never only `css/admin.css`), then run `npm.cmd run build:css`.
   - For multi-file regex edits/audits, write a `.mjs` scratch script in `<appDataDir>/brain/<conversation-id>/scratch/` instead of inline `node -e` (avoids PowerShell quoting corruption).
   - After any CSS or inline-style regex rewrite, verify whitespace before `!important` (e.g., `10px !important`, never `10px!important`) and balanced CSS braces before running `build:css`.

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
