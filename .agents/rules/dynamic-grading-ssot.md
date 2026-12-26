# Dynamic 5-Color Pass-Anchored Grading SSOT (DECISION-094)

All grading, score coloring, and achievement predicates across **CEC** and **TOP** MUST use the dynamic pass-anchored engine (`resolveDynamicTier(score, passMin, maxScore)` / `getGradeColorByScore()` in `js/grading.js`). Static percentage brackets are **obsolete and prohibited**.

## 1. Dynamic 5-Color Tier Formula (Relative to `passMin` & `maxScore`)
TopsCore has **only 2 themes** (`CEC Theme` & `TOP Theme`, single hybrid architecture — zero Dark Mode). Each fruit grade has **2 surface-matched ink pairs** bound via `--grade-e` .. `--grade-star` (`ui-invariants.md` §3.5):
- **`E` — `LESS`** (`0` to `< passMin / 2`): `--grade-e` — **Pomegranate** (`#B91C2E` on White `L1` · `#EF4444` on Dark Bar `D1`)
- **`D` — `ENOUGH`** (`passMin / 2` to `< passMin`): `--grade-d` — **Papaya** (`#C2410C` on White `L1` · `#F47C2D` on Dark Bar `D1`) *(Below Pass)*
- **`C` — `GOOD`** (`[passMin, passMin + 1/3 span)`): `--grade-c` — **Durian** (`#B58900` on White `L1` · `#FACC15` on Dark Bar `D1`) — **Official Passing Standard**
- **`B` — `VERY GOOD`** (`[passMin + 1/3 span, passMin + 2/3 span)`): `--grade-b` — **TOP: Pear** (`#4D7C0F` on White `L1` · `#6CE615` on Dark Bar `D1`), **CEC: Juniper Berry** (`#0E7490` on White `L1` · `#2DD4BF` on Dark Bar `D1`)
- **`A` — `EXCELLENT`** (`[passMin + 2/3 span, maxScore)`): `--grade-a` — **TOP: Kiwi** (`#2E6F24` on White `L1` · `#22C55E` on Dark Bar `D1`), **CEC: Blue Java** (`#0369A1` on White `L1` · `#38BDF8` on Dark Bar `D1`)
- **`★`** (`score >= maxScore` / `100%`): `--grade-a` (Result Page celebration gimmick: `--grade-star` `#A855F7`). Predicate: **`EXCELLENT`** on transcripts/certificates, **`PERFECT`** on Student View / Result Page.

## 2. Mandatory Guardrails
1. **No Fixed Percentage Brackets**: Never hardcode static scales (`60/70/80/90` or `30/60/70/90`). Default `passMin = 60%` when `maxScore = 100` is only the default example, not a fixed scale.
2. **Diagnostic Pre-Tests (`passMin = null`)**: Render neutral text (`var(--admin-text-main)`), never red/failing.
3. **Zero Deprecated Terms (`AGENTS.md` §0.2.4)**: `FAIL` and `LEGEND` are permanently retired — never revive them as grade labels or predicates.
4. **Zero Raw Hexes**: Always bind to CSS variables (`--grade-*`) or `TOPSCORE_COLORS`.
