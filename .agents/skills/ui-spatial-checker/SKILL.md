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
- **Realms:** Admin (`admin.html`, `css/admin*.css`, `js/admin/*.js`), Tutor Desk (`tutor.html`, `css/tutor.css`, `js/tutor.js`, `js/admin/desk.js`), and Student (`index.html`, `dashboard.html`, `test.html`, `result.html`, `conversation.html`, `offline.html`, `css/{style,auth,dashboard,test,result,conversation}.css`, `js/*.js`).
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
- **Dynamic 5-Color Pass-Anchored Grade Vault** (`AGENTS.md` §2.10, `DECISION-094` & `resolveDynamicTier(score, passMin, maxScore)` — **no fixed percentage brackets**):
  - `★` (`100%` / `maxScore`): Pure Green (`#00c000` / `--grade-a` / Student View: `PERFECT`); Result Page Celebration Gimmick: Vibrant Purple (`--grade-star`: `#a855f7` / `#c084fc`)
  - `A` **Excellent** (upper `1/3` of `[passMin .. maxScore]`): Pure Green (`#00c000`)
  - `B` **Very Good** (middle `1/3` of `[passMin .. maxScore]`): Electric Lime (`#95ff00`)
  - `C` **Good** (lower `1/3` of `[passMin .. maxScore]` — **Passing Standard**): Pure Yellow (`#ffff00`)
  - `D` **Enough** (upper `1/2` below `passMin`, i.e. `passMin / 2 .. < passMin`): Dark Orange (`#ff8c00`)
  - `E` **Less** (lower `1/2` below `passMin`, i.e. `< passMin / 2`): Pure Red (`#ff0000`)
- **Semantic Precision**: Red actions (delete, alert) link to Grade E (`#ff0000`). Yellow warnings link to Grade C (`#ffff00`). Green active states link to Grade A (`#00c000`).
- **Optimal Text Contrast & 2-Theme Dual-System SSOT (`Light` & `Dark`):** Every UI audit MUST explicitly verify styling, contrast, and token compliance across the **2 official themes (`light`, `dark`/native navy)**:
  - **Light Theme:** Canvas `#F1F5F9`, Card Body `#FFFFFF`, Inset `#F8FAFC`, Read-Only `#F1F5F9 / #64748B`, Text `#0F172A / #475569`, **Chrome (Sidebar, Topbar, Sub Panel, Dock, Card Header Strip) = Navy (`#131C31`)**, **50px Base Banner = Black (`#000000`)**.
  - **Dark Theme (Native Navy Palette, Default):** Canvas `#090D16`, Card Body `#131C31` (3px top accent border), Chrome/Inset `#0F172A`, Read-Only `#0B1120 / #64748B`, Text `#F8FAFC / #94A3B8`, **50px Base Banner = Black (`#000000`)**.
  - Never hardcode incompatible surface/text hexes — always use theme-aware CSS variables (`var(--admin-bg-card)`, `var(--admin-bg-input)`, `var(--admin-text-main)`, `var(--admin-text-muted)`, `var(--admin-border-subtle)`). Dark/Navy surfaces enforce crisp white text (`#ffffff` / `#f8fafc`); light surfaces enforce dark slate text (`#0f172a`).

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
- `#admin-console` set to `calc(100vh - 50px)` for the 50px locked base banner.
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
