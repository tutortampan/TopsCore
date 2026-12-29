---
trigger: model_decision
description: Architecture, naming, zero-egress anti-cheat, CV Maker, and true-A4 PDF export invariants for TopsCore project.html workspaces (Interview Project, Tour Guide Project, Culture Project) across CEC and TOP.
---

# Project Workspace SSOT (`project.html`)

1. **Single Reusable Shell (`project.html`) — Separate from `test.html`**:
   - Keep `project.html` isolated from `test.html` (CBT/Vocabulary/Storytelling) to prevent cross-engine regressions.
   - Do NOT duplicate `project.html` per project; route via `?project=<code>&inst=<CEC|TOP>` so CEC and TOP can reorder projects freely (e.g., CEC: `Interview → Tour Guide → Culture`; TOP: `Culture → Tour Guide → Interview`).

2. **Unnumbered Human-Readable Project Names**:
   - Display clean project names in UI: **`Interview Project`**, **`Tour Guide Project`**, **`Culture Project`**.
   - Never label them `"Project 1"`, `"Project 2"`, or `"Project 3"` in student/admin UI (internal `project_code` keys stay unchanged in DB).

3. **Zero-Egress Anti-Cheat Suite (`js/project.js`)**:
   - Block `paste`, `copy`, and `cut` on writing fields (`#passion-text`, `#cover-letter-text`, `[data-int-idx]`, `summary`, `achievements`).
   - Use **Web Audio API** only for warning beeps (`0` Supabase egress).
   - Guard `blur` against false alarms during active mic recording (`_recordingIndex !== null`) and native mobile `<select>` / file pickers, with `600ms` coalescing and `2000ms` cooldown.

4. **CV Maker & Result Standards**:
   - Auto-use `session.photo_url` with `referrerpolicy="no-referrer"` (never `crossorigin="anonymous"` on display `<img>`, no photo upload input).
   - Clean step title headers only (`PERSONAL INFORMATION`, `EDUCATION BACKGROUND`, etc.) — no `1/9` fraction counters, no header `SUBMITTED` badges, and no `Save` button clutter (`← Back | Next →` only).
   - Fit `Personal Information` inside one `400×800` screen without scrolling.
   - Strict curated/official dropdowns for Education (live school API + cached universities), Experience (company/position catalogs + month/year anti-overlap check), and Skills (`Soft Skills` / `Hard Skills` / `Digital & Languages`).
   - Bottom-anchored `"I am a Fresh Graduate"` / `"I don't have any..."` toggles above navigation.
   - `References` before `About Me / Objective`; `About Me` supports pulling/synthesizing summary from Task 1 (`Passion & Ambition`) + CV.
   - Never show inline AI review cards or `"with AI"` button labels; route full review to `result.html`.

5. **True-A4 PDF Export (`js/project-cv-pdf.js`)**:
   - Always render an isolated offscreen **`794×1120px` (96 DPI)** clone at origin `(0,0)` with `.is-a4-export` before invoking `html2pdf` so mobile viewports never shrink or offset the PDF, and verify `page_count === 1` visually.
