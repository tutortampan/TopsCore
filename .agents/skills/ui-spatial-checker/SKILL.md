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
- **Scale**: `20px` Workspace Title • `16px` Title Area / Modal Titles (ALL CAPS) • `14px` Passages / Standalone Dropdowns • `12px` Modal CTAs (`30px` inside `50px` Footer), Table cells (`td`/`th`), Sub Panel buttons (`30px`), badges, form inputs.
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
10. Locked `STUDENTS DATA` 2-Tier (`20%` / `25%`) & zero ellipsis: `window.autoSizeTableColumns` locks the entire `STUDENTS DATA` group strictly to `20%` (`<= 4` identity cols) or `25%` (`5` identity cols with `PIC`) of total table width (`LEVEL` `60px`, `STEP/LVL` `52px`, `BTC/BATCH` `60px`, `NIS` `88px`, `PIC` `44px`, canvas-measured floors so zero clipping, `NAME` = exact remainder `>= 100px`), enforces `table-layout: fixed` with the remaining `80%`/`75%` distributed evenly on viewport-fitting tables, and bans `text-overflow: ellipsis`. Old `1/3`/`30%`/`24vw` rules are revoked.
11. Level promotion threshold: minimum **>= 60%** (Grade C *Good*), Grade F (forgiven), or Grade R (remedial).
12. Super-Header & Sub-Header exact group color match with parent quadrants.
13. Pending grades render neutral slate (`#64748b`), never false red; entity codes immediately follow numbering before long titles; demographics render `M`/`F` (enforced by `scripts/test_universal_table_standardization.mjs`); legends dock in Sub Panel (`setBottomInfobar`). Summary footer locked to `40px` (`.datagrid-summary-row`).
14. **Dynamic Row Fill**: When a table sits in a card/panel with leftover vertical space, stretch rows (`height: 100%; min-height: 100%;` on the table, `tbody tr { min-height: 40px; height: auto; }`) so there is zero blank bottom gap.

### 5. Color Tokens & Semantic SSOT ("Rubah Satu Maka Rubah Semua")
- **Single Hybrid Light Theme — 4 Dark (`D1–D4`) & 4 Light (`L1–L4`) Tiers**:
  - **CEC Charcoal**: `D1` `#000000` · `D2` `#111111` · `D3` `#222222` · `D4` `#333333` | `L1` `#FFFFFF` · `L2` `#F9F9F9` · `L3` `#F2F2F2` · `L4` `#ECECEC`.
  - **TOP Deep Petrol Navy / Ice**: `D1` `#000000` · `D2` `#011724` · `D3` `#022337` · `D4` `#032F49` | `L1` `#FFFFFF` · `L2` `#F6F9FB` · `L3` `#EEF3F6` · `L4` `#E6EDF1`.
  - **Accent for BOTH CEC & TOP**: **Honey / Grade C** (`#B58900` light / `#FACC15` dark / `#FBF3D5` halo). Zero TOP Rose (`#9F465C`), zero cyan leaks on TOP chrome (`var(--quad-c)` / `var(--primary-tactical)`).
- **Dynamic 9-Color Beverage Grade Vault** (`resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js`):
  - **Shared**: `E` Red Wine `#B91C2E` (`#EF4444` dark) · `D` Thai Tea `#EA580C` (`#F47C2D` dark) · `C` Honey `#B58900` (`#FACC15` dark) · Purple Ube Latte `#6B21A8` (`#C084FC` dark — **table-only nicknames & `- 123` repeat tags**) · Pink Hibiscus `#9D174D` (`#F9A8D4` dark).
  - **TOP**: `★/A` Jade Tea `#15803D` (`#22C55E` dark) · `B` Matcha `#65A30D` (`#6CE615` dark).
  - **CEC**: `★/A` Butterfly Pea `#0369A1` (`#38BDF8` dark, sole cyan) · `B` Mint Tea `#0D9488` (`#2DD4BF` dark).
  - **Grade C Text Contrast**: Text on **Grade C (`#B58900` / `#FACC15`)** MUST be **pure white `#FFFFFF`** everywhere (single variant, zero dark ink on Grade C).
- **One-Touch Propagation**: Use CSS custom properties (`var(--grade-a)`, `var(--grade-c)`, `var(--grade-e)`, `var(--quad-c)`, `.text-success`, `.text-warning`, `.text-fail`), zero `color-mix()` tints, zero decorative `opacity < 1`, zero `< 4.5:1` contrast pairs.
- **Claymorphism & Zero Satin Hairline**: Cards, modals, buttons, inputs, and bars use borderless Claymorphism (`border: none`, `border-radius: 10px`, soft outer + blurred inner clay highlights such as `inset 0 2px 4px rgba(255,255,255,...)`), while keeping crisp `td`/`th` gridlines inside tables. Zero legacy Satin Hairline remnants (`--satin-*`, `inset 0 1px 0 rgba(255,255,255,...)`, `inset 0 0 0 1px`, or `180deg` white sheen gradients).
- **Pure White Text & SVG on Colored Surfaces**: Active dock/tab buttons and colored badges (including Grade C Honey) must keep `#FFFFFF` text and SVG strokes — check for CSS `!important` overrides (`var(--hdr-dark) !important`) sneaking onto active icons/labels.

### 6. Button Sizes & CTA Golden Rules (`ui-invariants.md` §1.5.4)
- **In-Panel / Toolbar Buttons**: `30px` height (`height: 30px !important; line-height: 28px !important; border-radius: 10px !important;`).
- **Modal CTA Buttons (inside `50px` Footer — `10px` top + `30px` button + `10px` bottom)**: `30px` Round-Ten height (`height: 30px !important; font-size: 12px !important; border-radius: 10px !important;`).
- **Stationary Hover**: `transform: none !important;`, zero neon glow. Legacy Admin dark-footer toolbars may use Ghost-to-Solid outline buttons.
- **CTA Distribution & `CANCEL` vs `CLOSE` Policy**:
  - **1 Button**: Centered. **2 Buttons**: Flush opposite ends (`CANCEL`/`CLOSE` left, primary action right). **3 Buttons**: Left, center, right.
  - **Left-Anchored Red Button (`var(--grade-e)`, white text)**: Use **`CANCEL`** for action/confirmation dialogs that have a right-hand action button (`CONFIRM`, `UPDATE PIN`, `CLOSE SESSION`, `RECORD PAYMENT`, `START EXAM`). Use **`CLOSE`** for read-only popups (`CLASSMATE PROFILE`, `TUTOR PROFILE`, `PROFILE`).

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
- **Canvas-Based Name Auto-Fit**: Size `.person-bento-name`, `#result-student-name-label`, and `#welcome-student-name` against measured `<canvas>` pixel width (`availPx`), never arbitrary character-count caps (e.g., 17-char mobile truncation caps).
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
