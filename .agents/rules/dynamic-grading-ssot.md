# Dynamic 5-Color Pass-Anchored Grading SSOT (DECISION-094)

All grading, score coloring, and achievement predicates across **CEC** and **TOP** MUST use the dynamic pass-anchored engine (`resolveDynamicTier(score, passMin, maxScore)` / `getGradeColorByScore()` in `js/grading.js`). Static percentage brackets are **obsolete and prohibited**.

## 1. Dynamic 5-Color Tier Formula (Relative to `passMin` & `maxScore`)
Color values resolve through CSS variables (`--grade-e` .. `--grade-star`) according to the locked **2×2 Institutional Theme SSOT** (`ui-invariants.md` §3.5):
- **`E` — `LESS`** (`0` to `< passMin / 2`): `--grade-e` (**TOP/CEC Dark**: `#EF4444` · **Light Fruit**: `#B91C2E` Pomegranate)
- **`D` — `ENOUGH`** (`passMin / 2` to `< passMin`): `--grade-d` (**TOP/CEC Dark**: `#F47C2D` · **Light Fruit**: `#EA580C` Papaya) *(Below Pass)*
- **`C` — `GOOD`** (`[passMin, passMin + 1/3 span)`): `--grade-c` (**TOP/CEC Dark**: `#FACC15` · **Light Fruit**: `#B58900` Durian) — **Official Passing Standard**
- **`B` — `VERY GOOD`** (`[passMin + 1/3 span, passMin + 2/3 span)`): `--grade-b` (**TOP Dark**: `#6CE615`, **CEC Dark**: `#2DD4BF` · **TOP Light**: `#65A30D` Pear, **CEC Light**: `#0E7490` Juniper Berry)
- **`A` — `EXCELLENT`** (`[passMin + 2/3 span, maxScore)`): `--grade-a` (**TOP Dark**: `#22C55E`, **CEC Dark**: `#38BDF8` · **TOP Light**: `#2E6F24` Kiwi, **CEC Light**: `#0369A1` Blue Java)
- **`★`** (`score >= maxScore` / `100%`): `--grade-a` (Result Page celebration gimmick: `--grade-star` `#A855F7`). Predicate: **`EXCELLENT`** on transcripts/certificates, **`PERFECT`** on Student View / Result Page.

## 2. Mandatory Guardrails
1. **No Fixed Percentage Brackets**: Never hardcode static scales (`60/70/80/90` or `30/60/70/90`). Default `passMin = 60%` when `maxScore = 100` is only the default example, not a fixed scale.
2. **Diagnostic Pre-Tests (`passMin = null`)**: Render neutral text (`var(--admin-text-main)`), never red/failing.
3. **Zero Deprecated Terms (`AGENTS.md` §0.2.4)**: `FAIL` and `LEGEND` are permanently retired — never revive them as grade labels or predicates.
4. **Zero Raw Hexes**: Always bind to CSS variables (`--grade-*`) or `TOPSCORE_COLORS`.
