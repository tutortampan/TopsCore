# Dynamic 5-Color Pass-Anchored Grading SSOT (DECISION-094)

All grading, score coloring, and achievement predicates across **CEC** and **TOP** MUST use the dynamic pass-anchored engine (`resolveDynamicTier(score, passMin, maxScore)` / `getGradeColorByScore()` in `js/grading.js`). Static percentage brackets are **obsolete and prohibited**.

## 1. Dynamic 5-Color Tier Formula (Relative to `passMin` & `maxScore`)
- **`E` — `LESS`** (`0` to `< passMin / 2`): Pure Red (`--grade-e` / `#FF0000`)
- **`D` — `ENOUGH`** (`passMin / 2` to `< passMin`): Dark Orange (`--grade-d` / `#FF8C00`) *(Below Pass)*
- **`C` — `GOOD`** (`[passMin, passMin + 1/3 span)`): Pure Yellow (`--grade-c` / `#FFFF00`) — **Official Passing Standard**
- **`B` — `VERY GOOD`** (`[passMin + 1/3 span, passMin + 2/3 span)`): Electric Lime (`--grade-b` / `#95ff00`)
- **`A` — `EXCELLENT`** (`[passMin + 2/3 span, maxScore)`): Pure Green (`--grade-a` / `#00c000`)
- **`★`** (`score >= maxScore` / `100%`): Pure Green (`#00c000`; Result Page celebration gimmick: Vibrant Purple `--grade-star` `#a855f7`). Predicate: **`EXCELLENT`** on transcripts/certificates, **`PERFECT`** on Student View / Result Page.

## 2. Mandatory Guardrails
1. **No Fixed Percentage Brackets**: Never hardcode static scales (`60/70/80/90` or `30/60/70/90`). Default `passMin = 60%` when `maxScore = 100` is only the default example, not a fixed scale.
2. **Diagnostic Pre-Tests (`passMin = null`)**: Render neutral text (`var(--admin-text-main)`), never red/failing.
3. **Zero Deprecated Terms (`AGENTS.md` §0.2.4)**: `FAIL` and `LEGEND` are permanently retired — never revive them as grade labels or predicates.
4. **Zero Raw Hexes**: Always bind to CSS variables (`--grade-*`) or `TOPSCORE_COLORS`.
