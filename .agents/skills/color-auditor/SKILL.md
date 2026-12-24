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
1. **Single Hybrid Light Theme & 3-Tier Light Surface + Dark Card Header** (`AGENTS.md` §2.10, `.agents/rules/ui-invariants.md` §3.5 — **Dark Mode & Sun/Moon toggles removed**):
   - **Dark Header / Dock / CTA**: **CEC** `#141414` • **TOP** `#131C31` (Navy) • Permanent bottom banner `#000000` (`40px`, `#EEEEEE` text).
   - **Light Surfaces (Canvas → Card → Inset)**: **CEC** `#D5D5D5` → `#FFFFFF` → `#E4E4E4` • **TOP** `#D3D6DE` → `#FFFFFF` → `#E1E5EE` (`#141414` text).
   - **Brand Micro-Accents & Halos**: **TOP Dusty Rose** (`#9F465C` light / `#E08FA3` dark bg / `#F7E8EC` halo) • **CEC Durian** (`#B58900` light / `#FACC15` dark bg / `#FBF3D5` halo).
2. **Dynamic 5-Color Pass-Anchored Fruit Grade Vault** (`resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js`):
   - **TOP Fruit Palette**: `★/A` `#2E6F24` (Kiwi), `B` `#4D7C0F` (Pear), `C` `#B58900` (Durian), `D` `#C2410C` (Papaya), `E` `#B91C2E` (Pomegranate) *(Result ★ Gimmick: `#A855F7`)*.
   - **CEC Fruit Palette**: `★/A` `#0369A1` (Blue Java), `B` `#0E7490` (Juniper Berry), `C` `#B58900` (Durian), `D` `#C2410C` (Papaya), `E` `#B91C2E` (Pomegranate) *(Result ★ Gimmick: `#A855F7`)*.
   - **Grade C Durian Header Contrast**: Text on `#B58900` header MUST be `#141414` (`6.10:1`).
3. **Surface-Brightness Contrast Rule**:
   - Accents rendered on dark surfaces (`TIME | DAY | DATE`, `#top-program-bar`, `.universal-level-bar`, `#141414`/`#131C31` headers, `#desk-classroom-header`, Admin topbar) MUST use bright dark-surface tokens (`#EF4444`, `#FACC15`, `#22C55E`, `#E08FA3` for TOP; `#EF4444`, `#FACC15`, `#38BDF8` for CEC).
4. **One-Touch Semantic Propagation & Contrast**:
   - Red elements link to `var(--grade-e)` / `.text-fail`; Yellow elements link to `var(--grade-c)` / `.text-warning`; Green/Pass elements link to `var(--grade-a)` / `.text-success`.
   - Zero cyan UI accents (`--primary-tactical` defaults to adaptive white `#EEEEEE`; TOP uses Dusty Rose `#9F465C`, CEC uses Durian `#B58900`; zero cyan leaks on TOP institutional chrome); zero low-contrast (`< 4.5:1`) explicit hex pairs.
