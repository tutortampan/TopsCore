---
name: ui-spatial-checker
description: >-
  Master visual, table, typography, color, card, padding, and layout auditor for TopsCore LMS. Triggered by /check-ui, /audit-ui, or whenever any UI element, screen, or screenshot is inspected or modified to verify 100% compliance across all UI rules (Colors, Tables, Cards, Fonts, Padding, Sizes, Buttons, 100vh lock, and 10px gaps).
---

# Master UI & Visual Invariant Auditor (`/check-ui`)

This skill serves as the **single authoritative master auditor** for all user interface, layout, typography, table, card, color, and spatial rules across TopsCore LMS.

## Trigger Shortcuts
- **`/check-ui`** *(or `/audit-ui`, `/check-all`)*

## Execution
Run the full comprehensive UI audit runner and live DOM verification:
```powershell
npm.cmd run check:ui
npm.cmd run test:admin-spatial
```
*(Executes fast AST preflight, CSS minification, repetitive safeguards, 81-file Round-Ten spatial invariants, 13 table pillars, color token SSOT, typography scale, and live Edge Chromium DOM verification on `admin.html`).*

**Full-Scope Coverage Mandate (Zero Blind Spots):**
Every `/check-ui` audit MUST cover **all** frontend surfaces without exception:
- **Files:** all `*.html`, all non-minified `css/**/*.css`, and all inline `style="..."` declarations inside `js/**/*.js`.
- **Realms:** Admin (`admin.html`, `css/admin*.css`, `js/admin/*.js`), Tutor Desk (`tutor.html`, `cec-desk.html`, `top-desk.html`, `desk.html`, `css/tutor.css`, `js/tutor.js`, `js/admin/desk.js`), and Student (`index.html`, `cec-gate.html`, `top-gate.html`, `gate.html`, `lobby.html`, `dashboard.html`, `test.html`, `result.html`, `conversation.html`, `offline.html`, `css/{style,auth,dashboard,test,result,conversation}.css`, `js/*.js`).
- **Components:** pages, topbar, sidebar, Sub Panel, toolbars, cards, wizards, pop-ups/modals, dialogs, tables/datagrids, and buttons (including icon buttons and badges).

---

## The Complete UI Invariants Checklist (All-in-One SSOT)

Whenever `/check-ui` is invoked on a live screen, component, or screenshot, inspect **all 9 core dimensions**:

### 1. Spacing, Container Gaps & 4-Way Panel Perimeter (Strict 10px Lock)
- Exactly **10px gap** NOT ONLY between individual elements (cards, containers, buttons, tables), but ALSO as the strict **4-way perimeter clearance to surrounding panels**:
  - **Top Panel**: 10px gap from top toolbar / nav tabs / header.
  - **Bottom Panel (Sub Panel 40px)**: 10px gap from the bottom Sub Panel.
  - **Side Panels**: 10px gap from the left Sidebar and right viewport edge.
- Zero double gaps (20px–30px) and zero phantom dead spaces or 0px flush edges.

### 2. Card & Panel Internal Padding (Strict 10px Lock)
- Exactly **10px padding** inside cards, containers, and table wrapper areas.
- No bulky 20px–30px padding on compact workstation cards.

### 3. Dual-Scale Typography & Font Sizes (Inter SSOT)
- **Single-Font Architecture**: 100% **`Inter`** (`--font-sans`, `--fm-font-display`). Zero Outfit font.
- **Hierarchy Scale**:
  - `20px`: Major Page Header / Workspace Title.
  - `16px`: Title Area (40px 1-line / 60px 2-line header), Modal Titles (ALL CAPS `text-transform: uppercase`).
  - `14px`: Modal CTA Buttons (40px), Passages, Dropdowns.
  - `12px`: Table body data cells (`td`), table headers (`th`), Sub Panel buttons (30px), badges, form inputs.
- **Strict Zero Sub-12px Font**: No microscopic text below 12px anywhere.
- **Tabular Numbers**: Numeric columns enforce monospace/tabular alignment.

### 4. Table & Datagrid Standardization (13 Pillars)
- **Two-Tier Sticky Headers**: Super-Header (30px) + Sub-Header (30px) = exactly 60px height. Solid background, no muddy opacity.
- **Gridlines**: Crisp white Excel gridlines (`rgba(255, 255, 255, 0.12)`).
- **Zero Truncation**: Auto-size columns first (`window.autoSizeTableColumns` + even surplus distribution), then dynamic wrap (`30px`–`60px`, `.col-wrap`) for overflowing text; zero ellipsis (`...`).
- **Summary Footer**: Exactly 40px height (`.datagrid-summary-row`).
- **Master Edit Mode**: Centered 20px input/select height.

### 5. Color Tokens & Semantic SSOT ("Rubah Satu Maka Rubah Semua")
- **Single Hybrid Light Theme (3-Tier Light Surface + Dark Card Header)**: Dark Header/Dock/CTA (**TOP** `#131C31` Navy, **CEC** `#141414` Charcoal, locked banner **`#000000`** `40px`), Light Canvas (`#D3D6DE` TOP, `#D5D5D5` CEC), Pure White Cards (`#FFFFFF`), Soft Inset (`#E1E5EE` TOP, `#E4E4E4` CEC), **Zero Tint & Solid Colors SSOT** (no `color-mix()` super-header tints, no decorative `opacity < 1` fading on grades/text/active elements, no heavy `rgba(0,0,0,>=0.5)` shadows).
- **Dynamic 5-Color Pass-Anchored Fruit Grade Vault** (`AGENTS.md` §2.10, `resolveDynamicTier(score, passMin, maxScore)`):
  - **TOP Fruit Palette**: `★/A` `#2E6F24` (Kiwi), `B` `#4D7C0F` (Pear), `C` `#B58900` (Durian), `D` `#C2410C` (Papaya), `E` `#B91C2E` (Pomegranate) *(Result ★ Gimmick: `#A855F7`)*.
  - **CEC Fruit Palette**: `★/A` `#0369A1` (Blue Java), `B` `#0E7490` (Juniper Berry), `C` `#B58900` (Durian), `D` `#C2410C` (Papaya), `E` `#B91C2E` (Pomegranate) *(Result ★ Gimmick: `#A855F7`)*.
  - **Grade C Durian Header Contrast**: Text on `#B58900` header MUST be `#141414` (`6.10:1`).
- **Brand Micro-Accents & Surface-Brightness Contrast Rule**:
  - **TOP Brand Accent = Dusty Rose** (`#9F465C` light / `#E08FA3` dark bg / `#F7E8EC` halo) — zero cyan leaks on TOP chrome.
  - **CEC Brand Accent = Durian** (`#B58900` light / `#FACC15` dark bg / `#FBF3D5` halo).
  - Elements on dark surfaces (`TIME | DAY | DATE`, `#141414`/`#131C31` headers, Admin topbar) MUST use bright dark-surface accent tokens.

### 6. Button Sizes & CTA Spatial Golden Rules
- **In-Panel / Toolbar Buttons**: Strictly **30px** height (`height: 30px !important; line-height: 28px !important;`).
- **Modal CTA Buttons**: Strictly **40px** Round-Ten height (`height: 40px !important;`).
- **Ghost-to-Solid Invariant**: Standby transparent ghost outline $\to$ hover/active solid filled matte mode (`box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4); text-shadow: none;`). Stationary hover (`transform: none`).
- **CTA Distribution Invariant**:
  - 1 button: Centered.
  - 2 buttons: Flush opposite ends (`CLOSE` at far LEFT, primary action at far RIGHT).
  - 3 buttons: Left (`CLOSE`), Center, Right.
  - Tombol penutup/pembatalan di kiri **WAJIB bernama `CLOSE`** (DILARANG menggunakan `Cancel`).

### 7. Viewport & 100vh Screen Lock
- Root `html` and `body` strictly locked to `100vh` without outer page scroll.
- `#admin-console` set to `calc(100vh - 40px)` for the uniform **40px** locked base banner (matching mobile).
- Sub Panel (Lower Panel) strictly locked to **40px** height.
- Modals bound to **75vh–80vh** max-height with internal scroll in `.modal-body`.

### 8. Language Purity & Zero Clutter
- **100% English**: All labels, headings, buttons, and notifications must be pure English.
- **Zero Subtitle Clutter**: Title Area of modals contains ONLY Icon and 16px ALL CAPS title. Zero subtitles, zero pills, and no top-right `✕` close button.

### 9. Mandatory Round-Ten (§1.2.1) & Button Width Variants
- **Round-Ten Height & Spacing (`>= 10px`):** All `height`, `min-height`, `max-height`, `padding*`, `*gap`, and `margin*` values `>= 10px` MUST be multiples of `10` (`10px`, `20px`, `30px`, `40px`, `50px`, `60px`, ...). Odd/non-round-ten values (`24px`, `26px`, `32px`, `34px`, `36px`, `44px`, `48px`, `54px`, `56px`) are strictly forbidden. Micro-spacing `< 10px` (`1px`–`8px` dividers, tracks, compact cell padding) is exempt.
- **Button Width Standardization:**
  - Text-labeled buttons remain fluid (`width: auto`, `flex: 1`, or `width: 100%`) to adapt cleanly across viewports.
  - Fixed-width icon/control buttons enforce Round-Ten symmetry: **Micro Square (`20×20px`)**, **In-Panel / Toolbar Square (`30×30px`)**, and **Header / Bottom-Bar / Modal Square (`40×40px`)** (plus `50px`/`60px`/`70px`/`100px` for hero mic/topic controls).

### 10. Person Identity Card (`.person-bento-card`), Gate/Desk Parity & Lobby Layout (`§5.1–§5.2`)
- **Unified Borderless Bento Card**: All Student Cards (Gate, Lobby, Result) and Tutor Cards (Gate, Desk) use `.person-bento-card` (`border: none`, `border-radius: 10px`, `10px` padding/gap, `10px` perimeter clearance, no `#top-institution-banner` on Lobby/Result).
- **40px Title Card**: `16px` Title Case name + honorific (`Mr.`/`Miss`/`King`/`Queen`) left-aligned; `16px` metadata right-aligned (`CEC Tutor` `#facc15` / `TOP Tutor` `#e08fa3` / `Program Batch` space-separated). Gate/Desk header uses CEC Black (`#141414`) / TOP Navy (`#131c31`); Lobby/Result header uses Grade color (`var(--tier-color)`) with `#EEEEEE` text (except Durian Grade C `#B58900`, which uses `#141414`).
- **Gate & Desk Parity**: Zero `.tutor-gate-card` double-containment; `#tutor-login-select` (`40px`, TOP Navy `#131c31` / CEC Black `#141414`, white text) sits **above** Tutor Card; Student Gate Program & Batch pills lock to `40px`; zero `"Forgot your PIN?"` text; neutral PIN action keys (`C` & `⌫`).
- **Lobby Layout**: Hidden table column headers, two-tier navigation (`CLASSROOM | EVALUATION | CLASSMATES` top dock bar + dynamic bottom `.dock-tab-header--bottom`: `RANK | TESTS | ATTEND` without `LIVE` badge, or `REPORT CARD | ENGLISH AREA | FINAL PRACTICE`), photo-only SVG crowns (`top: 2px` inside photo, never in name lists), `PTS` = daily tasks vs color/`GRD` = Exam grade, and `50px` bottom Class & Next Test CTA bars with inverted theme contrast.
