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
1. **Dynamic 5-Color Pass-Anchored Grade Vault** (`AGENTS.md` §2.10, `DECISION-094` & `resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js` — **no fixed percentage brackets**; e.g. `60%` is only the default `passMin` when `maxScore = 100`):
   - `★` (`100%` / `maxScore`): Pure Green (`--grade-a: #00c000` / Student View: `PERFECT`, Certificate: `EXCELLENT`); Result Page Celebration Gimmick: Vibrant Purple (`--grade-star: #a855f7` / `#c084fc`)
   - `A` **Excellent** (upper `1/3` of `[passMin .. maxScore]`): Pure Green (`--grade-a: #00c000`)
   - `B` **Very Good** (middle `1/3` of `[passMin .. maxScore]`): Electric Lime (`--grade-b: #95ff00`)
   - `C` **Good** (lower `1/3` of `[passMin .. maxScore]` — **Passing Standard**): Pure Yellow (`--grade-c: #ffff00`)
   - `D` **Enough** (upper `1/2` below `passMin`, i.e. `passMin / 2 .. < passMin`): Dark Orange (`--grade-d: #ff8c00`)
   - `E` **Less** (lower `1/2` below `passMin`, i.e. `< passMin / 2`): Pure Red (`--grade-e: #ff0000`)
2. **One-Touch Semantic Propagation**:
   - All red elements (delete, alert, error) MUST link to Grade E (`var(--grade-e)` / `.text-fail`).
   - All yellow elements (warning, pending) MUST link to Grade C (`var(--grade-c)` / `.text-warning`).
   - All green elements (success, online, active) MUST link to Grade A (`var(--grade-a)` / `.text-success`).
3. **Contrast Invariant**:
   - Dark backgrounds (Electric Pink, Navy, Slate) MUST use crisp white text (`#ffffff`).
   - Light backgrounds (Tactical Blue, Dark Orange, Electric Lime) MUST use dark slate text (`#0f172a`).
