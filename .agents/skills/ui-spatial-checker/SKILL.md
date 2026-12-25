---
name: ui-spatial-checker
description: >-
  All-in-one UI, Design, Layout, Color, Table, Responsive, and Visual Pre-Flight skill for TopsCore LMS. Triggered by /check-ui, /audit-ui, /check-color, /check-table, /fix-table, or whenever designing, planning, building, reviewing, or fixing any UI element, screen, or screenshot.
---

# Master UI, Design & Visual Invariant Auditor

This skill is the **single unified authority** for all UI design, layout, typography, table, color, responsive behavior, and visual pre-flight checks across TopsCore LMS.

## Trigger Shortcuts
- **`/check-ui`** *(or `/audit-ui`, `/check-all`)* — Full UI & spatial audit (`npm.cmd run check:ui` + `npm.cmd run test:admin-spatial`)
- **`/check-color`** *(or `/audit-color`)* — Color token & contrast audit (`npm.cmd run test:color-ssot`)
- **`/check-table`** *(or `/fix-table`, `/audit-table`)* — 13-pillar datagrid audit (`npm.cmd run test:table`)

## Execution Commands
```powershell
npm.cmd run check:ui
npm.cmd run test:color-ssot
npm.cmd run test:table
npm.cmd run test:admin-spatial
```

**Full-Scope Coverage Mandate (Zero Blind Spots):**
Every UI audit MUST cover all frontend surfaces (`*.html`, non-minified `css/**/*.css`, inline `style="..."` in `js/**/*.js`) across Admin (`admin.html`), Tutor Desk (`tutor.html`, `cec-desk.html`, `top-desk.html`, `desk.html`), and Student (`index.html`, `cec-gate.html`, `top-gate.html`, `gate.html`, `lobby.html`, `dashboard.html`, `test.html`, `result.html`, `conversation.html`, `offline.html`).

---

## A. The Complete UI Invariants Checklist (10 Core Dimensions)

### 1. Spacing, Container Gaps & 4-Way Panel Perimeter (Strict 10px Lock)
- Exactly **10px gap** between elements AND as the **4-way perimeter clearance** to Top Panel, Bottom Sub Panel (40px), Left Sidebar, and right viewport edge.
- Zero double gaps (20px–30px) and zero phantom dead spaces.

### 2. Card & Panel Internal Padding (Strict 10px Lock)
- Exactly **10px padding** inside cards, containers, and table wrapper areas.

### 3. Dual-Scale Typography & Font Sizes (Inter SSOT)
- **Single-Font Architecture**: 100% **`Inter`** (`--font-sans`, `--fm-font-display`). Zero Outfit font.
- **Scale**: `20px` Workspace Title • `16px` Title Area / Modal Titles (ALL CAPS) • `14px` Modal CTAs (40px) / Passages / Dropdowns • `12px` Table cells (`td`/`th`), Sub Panel buttons (30px), badges, form inputs.
- **Zero Sub-12px Font** anywhere. Numeric columns use tabular alignment.

### 4. Table & Datagrid Standardization (13 Pillars)
1. Uniform `12px` Inter font in `td` and `th`.
2. Superscript tags (`1st`, `2nd`, `3rd`) scaled cleanly at `1.0em`.
3. Strict `10px` spatial margins, zero outer page scroll.
4. Two-tier sticky headers: Super-Header (`30px`, `top: 0`) + Sub-Header (`30px`, `top: 30px`) = `60px` total, solid background.
5. Micro-tables bound tightly without empty ballooning.
6. Sort icons: pure `▲` / `▼`, no idle `⇅`.
7. 100% English messaging and semantic badges.
8. Harmonized column widths across curriculum & topic matrices.
9. Crisp white Excel gridlines (`rgba(255, 255, 255, 0.12)` read-only; `rgba(255, 255, 255, 0.45)` in Master Edit Mode with centered `20px` inputs/selects).
10. Zero truncation: auto-size columns first (`window.autoSizeTableColumns` + even surplus distribution), then dynamic wrap (`30px`–`60px`, `.col-wrap`); zero ellipsis (`...`).
11. Level promotion threshold: minimum **>= 60%** (Grade C *Good*), Grade F (forgiven), or Grade R (remedial).
12. Super-Header & Sub-Header exact group color match with parent quadrants.
13. Pending grades render neutral slate (`#64748b`), never false red; entity codes immediately follow numbering before long titles; demographics use `Male`/`Female`; legends dock in Sub Panel (`setBottomInfobar`). Summary footer locked to `40px` (`.datagrid-summary-row`).

### 5. Color Tokens & Semantic SSOT ("Rubah Satu Maka Rubah Semua")
- **Single Hybrid Light Theme**:
  - **Dark Header / Dock / CTA**: **CEC** `#141414` • **TOP** `#131C31` (Navy) • Permanent bottom banner `#000000` (`40px`, `#EEEEEE` text).
  - **Light Surfaces (Canvas -> Card -> Inset)**: **CEC** `#D5D5D5` -> `#FFFFFF` -> `#E4E4E4` • **TOP** `#D3D6DE` -> `#FFFFFF` -> `#E1E5EE` (`#141414` text).
  - **Brand Micro-Accents & Halos**: **TOP Dusty Rose** (`#9F465C` light / `#E08FA3` dark bg / `#F7E8EC` halo) • **CEC Durian** (`#B58900` light / `#FACC15` dark bg / `#FBF3D5` halo). Zero cyan leaks on TOP chrome.
- **Dynamic 5-Color Pass-Anchored Fruit Grade Vault** (`resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js`):
  - **TOP**: `★/A` `#2E6F24`, `B` `#4D7C0F`, `C` `#B58900`, `D` `#C2410C`, `E` `#B91C2E` *(Result ★: `#A855F7`)*.
  - **CEC**: `★/A` `#0369A1`, `B` `#0E7490`, `C` `#B58900`, `D` `#C2410C`, `E` `#B91C2E` *(Result ★: `#A855F7`)*.
  - **Grade C Durian Header Contrast**: Text on `#B58900` header MUST be `#141414` (`6.10:1`).
- **One-Touch Propagation**: Use CSS custom properties (`var(--grade-a)`, `var(--grade-c)`, `var(--grade-e)`, `.text-success`, `.text-warning`, `.text-fail`), zero `color-mix()` tints, zero decorative `opacity < 1`, zero `< 4.5:1` contrast pairs.

### 6. Button Sizes & CTA Golden Rules
- **In-Panel / Toolbar Buttons**: `30px` height (`height: 30px !important; line-height: 28px !important;`).
- **Modal CTA Buttons**: `40px` Round-Ten height (`height: 40px !important;`).
- **Ghost-to-Solid**: Standby transparent ghost outline -> hover/active solid filled matte (`box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4); text-shadow: none; transform: none;`).
- **CTA Distribution**: 1 centered; 2 flush opposite ends (`CLOSE` left, primary action right); 3 left (`CLOSE`), center, right. Closing button MUST be named `CLOSE` (never `Cancel`).

### 7. Viewport & 100vh Screen Lock
- Root `html` and `body` locked to `100vh` without outer page scroll.
- `#admin-console` set to `calc(100vh - 40px)` for the `40px` locked base banner.
- Sub Panel locked to `40px` height; Modals capped at `75vh–80vh` with internal `.modal-body` scroll.

### 8. Language Purity & Zero Clutter
- **100% English**: All labels, headings, buttons, and notifications in pure English.
- **Zero Subtitle Clutter**: Modal Title Area contains ONLY Icon + 16px ALL CAPS title. No subtitles, no pills, no top-right `✕` button.

### 9. Mandatory Round-Ten & Button Width Variants
- All `height`, `min-height`, `max-height`, `padding*`, `*gap`, `margin*` values `>= 10px` MUST be multiples of `10` (`10px`, `20px`, `30px`, `40px`, `50px`, `60px`, ...). Micro-spacing `< 10px` (`1px–8px`) is exempt.
- Fixed-width icon/control buttons: `20×20px` (micro), `30×30px` (toolbar), `40×40px` (header/modal).

### 10. Person Identity Card, Gate/Desk Parity & Lobby Layout
- Student & Tutor Cards use `.person-bento-card` (`border: none`, `border-radius: 10px`, `10px` padding/gap/perimeter).
- `40px` Title Card (`16px` Title Case name + honorific left; `16px` metadata right).
- Gate/Desk parity: zero `.tutor-gate-card` double-containment; `#tutor-login-select` (`40px`) above Tutor Card; Student Gate Program & Batch pills locked to `40px`; zero `"Forgot your PIN?"` text; neutral PIN keys (`C` & `⌫`).

---

## B. UI Design, Responsive & Mobile-Use Optimization (Vanilla HTML/CSS/JS)
When designing, reviewing, or optimizing screens for desktop and mobile in TopsCore:
1. **Design Hierarchy First**: Start with clear visual hierarchy, high-contrast scannable surfaces, and single-purpose card containers matching the 3-tier light surface palette.
2. **Mobile-First & Zero Horizontal Overflow (`320px–430px+`)**: Ensure layouts adapt cleanly from `320px` phones to wide desktops (`1440px+`) using fluid CSS Grid/Flexbox (`minmax(0, 1fr)`, `flex-wrap: wrap`, `overflow-x: hidden` where safe) with zero horizontal page scroll or clipped text.
3. **Mobile Touch Targets & Virtual Keyboard Safety**:
   - Interactive controls must have clear hover/focus-visible states and comfortable touch targets (`>= 30px` toolbar, `>= 40px` primary/modal/mobile CTAs, `>= 10px` gap between adjacent tap targets).
   - Use `dvh` / safe viewport sizing where appropriate so mobile browser address bars and virtual keyboards do not trap or hide submit/PIN buttons.
   - Respect `env(safe-area-inset-bottom)` / bottom dock clearance on notched phones while keeping the `40px` locked bottom banner clean.
4. **Mobile Readability & Data Tables**: Enforce `>= 12px` minimum font size everywhere, wrap dense datagrids in horizontally scrollable `.table-wrap` containers (never overflow the viewport), and keep student-facing cards single-column on narrow screens.
5. **Mobile Payload & Network Efficiency**: Keep mobile first-load fast by loading `.min.css` bundles, lazy-loading heavy export libraries, and respecting `prefers-reduced-motion`.
6. **Stay Native to TopsCore**: Use vanilla HTML, modular CSS (`css/*.css` compiled via `npm.cmd run build:css`), and vanilla ES6+ JS — never introduce Tailwind, React, or external CSS frameworks.

---

## C. Visual Pre-Flight Checklist (For `/plan` Mode & Major UI Overhauls)
When planning a major UI overhaul or `/plan` artifact:
1. **Current State Baseline**: Capture/attach a compact screenshot of the existing layout (max height ~600–800px, `< 30 KB`).
2. **Rolling Single Screenshot**: Delete old temporary screenshots immediately when capturing a new one (zero residual bloat).
3. **Proposed Visual Mockup**: Provide a clear visual mockup or layout diagram in the plan artifact.
4. **Spatial Invariants Check**: Explicitly validate `10px` gap/perimeter, `40px` Sub Panel, `100vh` lock, and Round-Ten heights before writing production code.
