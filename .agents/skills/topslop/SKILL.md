---
name: topslop
description: >-
  TopSlop — TopsCore LMS's native anti-slop UI polishing and redline skill. Combines a structured 9-pass cleanup workflow with all TopsCore rules (AGENTS.md, ui-invariants.md, ui-spatial-checker, frontend-engineering, portal-routing-guard, and fast-verifier). Use when asked to polish, clean up, audit, redesign, or remove AI-looking slop from any TopsCore screen, CSS, HTML, or screenshot.
---

# TopSlop — TopsCore Anti-Slop UI Craft Skill

**TopSlop** is TopsCore LMS's own anti-slop design & redline skill. Unlike generic UI polishers, every pass in **TopSlop** is governed **100% by TopsCore's existing rules and skills** — never generic `4px` grids, random neutral ramps, or external frameworks.

## Authoritative Foundation (Always Enforced)
1. **`AGENTS.md`** & **`.agents/rules/ui-invariants.md`** — Supreme project contract.
2. **`ui-spatial-checker`** — `10px` lock, Round-Ten heights, `Inter >= 12px`, 13-pillar datagrid, Single Hybrid Light Theme (`D1–D4` / `L1–L4`), 9-color Beverage Grade Vault, Honey accent, button/CTA golden rules, `100vh` lock, and mobile safety.
3. **`frontend-engineering`** — XSS safety/escaping, zero forced synchronous reflows, `.min.css` build discipline, lazy-loaded heavy vendors.
4. **`portal-routing-guard`** — Separated CEC & TOP portal routing (`cec-gate.html`, `top-gate.html`, `cec-desk.html`, `top-desk.html`).
5. **`fast-verifier`** — Verification via `npm.cmd run check:ui`, `test:color-ssot`, `test:table`, `test:admin-spatial`, and `test:fast`.

> If anything ever conflicts, **TopsCore's existing rules and skills win unconditionally.**

---

## Workflow

1. **Inspect & Load Context**
   - Identify the target screen(s): Admin (`admin.html`, `room.html`), Tutor Desk (`cec-desk.html`, `top-desk.html`, `desk.html`, `tutor.html`), or Student (`index.html`, `cec-gate.html`, `top-gate.html`, `lobby.html`, `dashboard.html`, `test.html`, `result.html`, `conversation.html`, `offline.html`).
   - Check the actual CSS (non-minified `css/*.css`), HTML, and inline styles in `js/*.js`. If a screenshot is provided, audit it visually too.

2. **Audit for Slop & Invariant Violations**
   List every issue on one line with its file/location, checking both **generic AI slop** and **TopsCore violations**:
   - **AI Slop tells**: purple/neon gradients, colored glows, gradient text, glossy blobs, emoji used as UI icons, hype badges (`New`, `PRO`, `AI-powered`), exclamation marks, greeting banners (`Welcome back!`), pulsing decorative elements, uneven ad-hoc spacing, fake placeholder data.
   - **TopsCore violations**: non-Round-Ten heights/spacing (`32px`, `36px`, `44px`, `13px`), double/phantom `20px–30px` gaps, font `< 12px` or non-`Inter`, Indonesian text in UI, subtitle/pill clutter inside Modal Title Areas, internal codes leaking into Tutor/Student UI, `opacity < 1` decorative tints, `color-mix()` hacks, dark text on Grade C, `text-overflow: ellipsis` in `STUDENTS DATA`, or legacy cyan/TOP Rose leaks.

3. **Decide Scope**
   - **Heavy slop / broken invariants**: Run all 9 passes below.
   - **Light slop / targeted fix**: Fix only what the audit flagged; keep untouched layout/brand intact.
   - **Clean**: Report plainly and suggest at most 2–3 small refinements (apply only if asked).

4. **Confirm Before Big Overhauls**
   - For small targeted fixes or `/check-ui` auto-fixes, fix immediately and verify.
   - For major redesigns, present a short summary (**Target screen**, **CEC/TOP identity**, **Key violations**, **Planned passes**) before rewriting large sections.

5. **Fix in 9 TopsCore-Native Passes (In Order)**
   1. **Spacing & Perimeter (`10px` Lock + Round-Ten)** — Enforce strict `10px` gaps, `10px` card/panel padding, single perimeter ownership (no nested double `10px`), and Round-Ten heights/margins (`10px`, `20px`, `30px`, `40px`, `50px`, `60px`...).
   2. **Color & Surface Tokens** — Use **Single Hybrid Light Theme** tokens (`D1–D4` / `L1–D4`), **Honey** accent (`#B58900` light / `#FACC15` dark) for both CEC & TOP chrome, and the **9-color Beverage Grade Vault** strictly where meaning applies (scores, grades, status). Pure white `#FFFFFF` ink on Grade C. Strip glows, hue gradients, neon borders, and `color-mix()`.
   3. **Icons & Brand Assets** — Replace emoji labels with clean uniform line icons matching text color. Keep official logos only (`icons/cec-logo.svg`, `icons/top-logo.svg`). Never use deprecated logo files.
   4. **Copy & 100% English SSOT** — Pure, plain English everywhere. Zero Indonesian UI text, zero hype words, zero exclamation marks, zero greeting headlines, zero deprecated terms (`Subjects` -> `Classes`, `Assessments` -> `Tests`/`Grades`, `W1–W4` -> `PT`/`EX-1`–`EX-4`). Keep internal codes strictly Admin-only.
   5. **Typography (`Inter` SSOT)** — 100% `Inter` font. Scale: `20px` Workspace Title, `16px` Title Area / Modal Titles (ALL CAPS where mandated), `14px` passages/dropdowns, `12px` tables/badges/inputs/Sub Panel buttons. Zero sub-`12px` text. Tabular numbers for aligned scores.
   6. **Layout, Viewport & Mobile Safety** — Enforce `100vh` lock on root, `40px` Sub Panel (`setBottomInfobar` for legends/triage/actions), Direct Ceiling Docking (table `thead` or interactive card directly at top — zero floating banners/legends above tables). Ensure zero horizontal overflow at `320px–430px+` and safe touch targets (`>= 30px` toolbar, `>= 40px` primary/modal/mobile CTAs).
   7. **Tables & Component Details** — Enforce the 13-pillar datagrid (`30px + 30px = 60px` sticky headers, `40px` summary row, `20%/25%` locked `STUDENTS DATA`, pure `▲`/`▼` sort icons, crisp white Excel gridlines, zero ellipsis). Enforce button rules (`30px` height, `10px` radius, stationary hover `transform: none`, `CANCEL` vs `CLOSE` policy). Enforce separated CEC/TOP portals (`portal-routing-guard`).
   8. **Visual Calm & Quiet Chrome** — Let grades, scores, charts, and student/tutor identity cards (`.person-bento-card`) carry the visual weight. Keep navigation, headers, toolbars, and modal Title Areas quiet and clutter-free (Icon + `16px` ALL CAPS title only; zero subtitles, zero top-right `✕`).
   9. **Motion & Performance** — Zero forced synchronous reflows, zero idle polling/realtime listeners, compile CSS via `npm.cmd run build:css` (`.min.css`), respect `prefers-reduced-motion`, and keep transitions subtle with zero bounce/pulse spam.

6. **Verify (Mandatory)**
   Run the relevant checks before finishing:
   ```powershell
   npm.cmd run build:css
   npm.cmd run check:ui
   npm.cmd run test:color-ssot
   npm.cmd run test:table
   npm.cmd run test:admin-spatial
   ```
   (Plus `npm.cmd run test:fast` when JS files were edited.)

7. **Report**
   Keep it concise: list the files changed, a short summary per pass applied, and the verification result. Never run `git commit` or `git push` unless explicitly instructed.
