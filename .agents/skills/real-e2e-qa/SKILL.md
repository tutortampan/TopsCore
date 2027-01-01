---
name: real-e2e-qa
description: >-
  Universal, deep, slow, methodical Real-Account End-to-End QA workflow for any TopsCore LMS class, task, project, or exam. Enforces genuine interactive login through cec-gate.html / top-gate.html (zero session/API mocking), paced step-by-step execution, full DOM/UI invariant audits + 400x800 (fullPage: false) screenshots at every transition, stop-fix-restart on any error or violation, and Admin room.html cross-verification.
---

# Real-Account End-to-End QA (`real-e2e-qa`) — Deep & Methodical Protocol

Use this skill whenever testing **any** TopsCore class, task, project, or exam (`Vocabulary`, `Storytelling`, `Basic English`, `Speaking`, `Grammar`, etc.). **Never rush** — verify every screen slowly, accurately, and completely.

> **Execution Standard — "Leave no stone unturned":** Jalankan setiap pengujian end-to-end, pengecekan varian layar/akun, audit DOM/visual, dan verifikasi lintas-layer secara **teliti, presisi, hati-hati, cepat, cermat, tepat, dan akurat** — periksa setiap transisi, state interaktif, overflow, gambar, teks, serta baris database sampai nol error dan nol pelanggaran tersisa.

## 1. Non-Negotiable Rules
1. **Zero Session Mocking:** Always open `cec-gate.html` or `top-gate.html` and log in interactively using real credentials (Program → Batch search/select → Student select → real `#pin-keypad` taps). **Never** inject `topscore_session` into `localStorage`/`sessionStorage`.
2. **Zero API/Edge Mocking:** Exercise the **live** Supabase database and Edge Functions. Only mock failure states if explicitly requested to protect live data.
3. **Paced Execution:** Pause briefly after each click/navigation (`networkidle` + short settle wait) so animations, avatars, fonts, and async Supabase reads finish before auditing or capturing.
4. **Viewport Standard (`400×800`, `fullPage: false`):** Every student-facing screenshot MUST show strictly what fits inside a real `400×800` phone screen above the fold.
5. **Dual Verification (Automated DOM Audit + Human Visual Inspection):**
   - **Automated checks on EVERY screen:**
     - `console.error === 0`
     - `pageerror === 0`
     - HTTP `4xx/5xx === 0`
     - Horizontal overflow: `document.documentElement.scrollWidth <= window.innerWidth`
     - No internal system codes leaked in student UI (`AGENTS.md §0.2.6`, e.g., `CAMP-3SPEAK`, `3SPK-P1-INTERVIEW`)
     - No broken images (`naturalWidth === 0`)
     - Round-ten control heights (`20/30/40/50/60px`) on fixed action buttons (note: responsive `grid-template-rows: repeat(4, 1fr)` keypad keys like `.pin-key-btn` may adapt to viewport height)
     - Google Drive avatar `429` rate-limits (`lh3.googleusercontent.com`) are tracked separately from app/Supabase HTTP errors during rapid headless re-runs
     - For any PDF export feature, trigger a real download from the `400×800` viewport and inspect the generated PDF visually with `read_file` to confirm `page_count === 1` and zero mobile-CSS shrinkage
   - **Visual checks via `read_file`:** Actually open key PNGs to catch clipping, double padding, misaligned buttons, awkward whitespace, low contrast, or truncated labels.
6. **Stop → Fix → Restart Loop:** On ANY real bug or UI violation, fix root cause cleanly, rebuild CSS (`npm.cmd run build:css`) and verify (`npm.cmd run test:fast`), then **restart from the beginning** until **0 errors & 0 violations**.
7. **Data Safety & Clean Hygiene:**
   - Report clearly whether test rows were **kept** or **cleaned up**.
   - Keep temporary scripts strictly inside `<appDataDir>/brain/<conversation-id>/scratch/`.
   - Always kill any temporary static server daemon once QA finishes.
   - **Gate & Lobby Selector Notes:** On `cec-gate.html`, single-program `CEC` auto-selects `Camp` (wait for `#search-batch, #list-program button` with `state: 'attached'`). In `lobby.html`, class names omit level prefixes (e.g. `Storytelling`, not `Camp 2nd Storytelling`) — click `.lobby-schedule-row:visible` to avoid hidden `<tr>` matches.
   - **Fast Attempt Cleanup:** When cleaning up a QA `in_progress` attempt in Supabase, delete its `attempt_answers` rows first (guarded by `EXISTS` checking `student_id` and `status = 'in_progress'`) before deleting the `attempts` row to prevent slow cascades or MCP timeouts.
   - **Static Server & Media Permissions:** Serve locally with a plain Node HTTP server (`Cache-Control: no-store`, no `serve -s` SPA rewrite — `-s` loops `/cec-gate.html` → `/cec-gate`). Launch Chromium with `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, `--autoplay-policy=no-user-gesture-required`, and `permissions: ['microphone', 'camera']` so `lobby.html`'s mic gate passes cleanly. Use `waitUntil: 'domcontentloaded'` and wait for `#list-batch button` (`visible`) before filling `#search-batch`.
   - **Formal Exam Session & SQL Safety:** Formal exams (e.g., `CAMP-1BSC-A-EXAM`, `CAMP-1BSC-B-EXAM`) require an active `payload.test_session` (`status: 'UNLOCKED'`) or `test.js` redirects back to `lobby.html` — snapshot before temporarily opening and restore exactly on cleanup. Always guard bulk `attempt_answers` updates with `jsonb_typeof(question_snapshot) = 'object'` to avoid the `fn_ensure_attempt_answers_section_id()` scalar error.
   - **MCQ Strict `0/1` Cross-Check:** During Supabase verification for `selection` (MCQ) exams, confirm `0` rows with `evaluation_result IN ('minor_spelling_error', 'minor_word_form_error')`. For Basic English (`CAMP-1BASIC`), official tutor name is **`Mr. Top`**.

## 2. Full Stage Coverage Checklist
Capture and audit **each** stage (never skip intermediate steps):
1. **Login Gate:** Program selected → Batch search/selection → Student list → PIN screen (real photo visible) → Digits tapped → Post-login redirect
2. **Student Lobby:** Loaded profile + class selector / task list
3. **Every Task / Test Screen:**
   - Initial/empty or loaded state
   - Every wizard/sub-step (e.g., CV Maker `1/8` through `8/8` + `Preview`)
   - Mid-interaction state (typing, word count update, toggling checkboxes/buttons, expanding reference drawers)
   - Action bar separation (body card vs standalone bottom `SUBMIT`, zero double padding)
4. **Result Page (`result.html`):** Real student photo, Score Ring, Grade badge, predicate, KPI pills, detailed feedback, bottom `← LOBBY` & `EDIT & RETRY`
5. **Cross-Layer Check (Supabase + Admin `room.html`):** Confirm live database rows exist with expected `status` & `ai_score`, and verify Admin visibility contract.

## 3. Required Final Report
Deliver a single markdown artifact in `<appDataDir>/brain/<conversation-id>/` containing:
- **Pass/Fail Matrix Table** (Screen | Overflow | Broken Imgs | Codes Leaked | Console/HTTP | Visual Notes)
- **Full Carousel** of `400×800` screenshots in exact chronological order
- **Exact DB Verification Rows** (`step_key`, `status`, `ai_score`)
- **Bugs Found & Fixed** (or explicit confirmation of `0` bugs)
- **Data Retention Status** (kept vs cleaned up)
