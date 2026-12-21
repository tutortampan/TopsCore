---
name: color-auditor
description: >-
  Universal single-source color token and contrast auditor for TopsCore LMS. Triggered by /check-color, /audit-color, or whenever semantic colors, grades, themes, or text contrasts are verified or modified.
---

# Color Token & Contrast Auditor (`/check-color`)

This skill verifies strict adherence to the TopsCore Single-Source of Truth (SSOT) Color Governance and the "Rubah Satu Maka Rubah Semua" global propagation protocol.

## Trigger Shortcuts
- `/check-color`
- `/audit-color`

## Execution
Run the color governance audit test:
```powershell
npm.cmd run test:color-ssot
```

## Governed Color Rules
1. **Locked 2×2 Dynamic 5-Color Pass-Anchored Grade Vault** (`AGENTS.md` §2.10, `DECISION-094` & `resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js` — **no fixed percentage brackets**):
   - **TOP Dark (`#0F172A`)**: `★/A` `#22C55E`, `B` `#6CE615`, `C` `#FACC15`, `D` `#F47C2D`, `E` `#EF4444` (Result ★ Gimmick: `#A855F7`).
   - **CEC Dark (`#141414`)**: `★/A` `#38BDF8`, `B` `#2DD4BF`, `C` `#FACC15`, `D` `#F47C2D`, `E` `#EF4444` (Result ★ Gimmick: `#A855F7`).
   - **TOP Light Fruit Palette (`#EEEEEE`)**: `★/A` `#2E6F24` (Kiwi), `B` `#65A30D` (Pear), `C` `#B58900` (Durian), `D` `#EA580C` (Papaya), `E` `#B91C2E` (Pomegranate).
   - **CEC Light Fruit Palette (`#EEEEEE`)**: `★/A` `#0369A1` (Blue Java), `B` `#0E7490` (Juniper Berry), `C` `#B58900` (Durian), `D` `#EA580C` (Papaya), `E` `#B91C2E` (Pomegranate).
2. **Surface-Brightness Contrast Rule**:
   - Accents rendered on dark surfaces inside Light Mode (`TIME | DAY | DATE`, `#top-program-bar`, `.universal-level-bar`, `#141414`/`#131C31` headers, Admin topbar) MUST use Dark Mode accent tokens.
3. **One-Touch Semantic Propagation & Contrast**:
   - Red elements link to `var(--grade-e)` / `.text-fail`; Yellow elements link to `var(--grade-c)` / `.text-warning`; Green/Pass elements link to `var(--grade-a)` / `.text-success`.
   - Dark surfaces use `#EEEEEE` text; Light `#EEEEEE` surfaces use `#141414` text; Permanent bottom banner is always `#000000` with `#EEEEEE` text.
