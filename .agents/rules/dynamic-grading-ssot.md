# Dynamic 5-Color Pass-Anchored Grading SSOT (Beverage Palette — DECISION-094)

All grading, score coloring, and achievement predicates across **CEC** and **TOP** MUST use the dynamic pass-anchored engine (`resolveDynamicTier(score, passMin, maxScore)` / `getGradeColorByScore()` in `js/grading.js`). Static percentage brackets are **obsolete and prohibited**.

## 1. Dynamic 9-Color Beverage Palette (Relative to `passMin` & `maxScore`)
TopsCore has **only 2 themes** (`CEC Theme` & `TOP Theme`, Single Hybrid Light architecture — zero Dark Mode). Each beverage color has a **Light** (on `L1–L4` surfaces) and **Dark** (on `D1–D4` surfaces) ink pair bound via `--grade-*` (`ui-invariants.md` §3.5):
- **`E` — `LESS`** (`0` to `< passMin / 2`): `--grade-e` — **Red Wine** (`#B91C2E` light · `#EF4444` dark)
- **`D` — `ENOUGH`** (`passMin / 2` to `< passMin`): `--grade-d` — **Thai Tea** (`#EA580C` light · `#F47C2D` dark) *(Below Pass)*
- **`C` — `GOOD`** (`[passMin, passMin + 1/3 span)`): `--grade-c` — **Honey** (`#B58900` light · `#FACC15` dark) — **Official Passing Standard & Shared Brand Accent for BOTH CEC & TOP (Text on Grade C MUST be pure white `#FFFFFF` everywhere)**
- **`B` — `VERY GOOD`** (`[passMin + 1/3 span, passMin + 2/3 span)`): `--grade-b` — **TOP: Matcha** (`#65A30D` light · `#6CE615` dark), **CEC: Mint Tea** (`#0D9488` light · `#2DD4BF` dark)
- **`A` — `EXCELLENT`** (`[passMin + 2/3 span, maxScore)`): `--grade-a` — **TOP: Jade Tea** (`#15803D` light · `#22C55E` dark), **CEC: Butterfly Pea** (`#0369A1` light · `#38BDF8` dark — sole cyan)
- **`★`** (`score >= maxScore` / `100%`): `--grade-a` (Result Page celebration gimmick: `--grade-star`). Predicate: **`EXCELLENT`** on transcripts/certificates, **`PERFECT`** on Student View / Result Page.
- **Extra Semantic Beverage Colors**:
  - **Purple — Ube Latte** (`#6B21A8` light · `#C084FC` dark): Pillar D (`--quad-d`), Alumni (`Level X`), and **table-only nicknames & `- 123` repeat tags** (never in cards/titles).
  - **Pink — Hibiscus** (`#9D174D` light · `#F9A8D4` dark): Accent/secondary semantic highlights.

## 2. Mandatory Guardrails
1. **No Fixed Percentage Brackets**: Never hardcode static scales (`60/70/80/90` or `30/60/70/90`). Default `passMin = 60%` when `maxScore = 100` is only the default example, not a fixed scale.
2. **Diagnostic Pre-Tests (`passMin = null`)**: Render neutral text (`var(--admin-text-main)`), never red/failing.
3. **Zero Deprecated Terms (`AGENTS.md` §0.2.4)**: `FAIL` and `LEGEND` are permanently retired — never revive them as grade labels or predicates.
4. **Zero Legacy Fruit/Rose Tokens**: Never use Pomegranate/Papaya/Durian/Pear/Juniper Berry/Kiwi/Blue Java labels or old TOP Dusty Rose (`#9F465C` / `#E08FA3` / `#F7E8EC`).
5. **Zero Raw Hexes**: Always bind to CSS variables (`--grade-*`, `--quad-*`, `--primary-tactical`) or `TOPSCORE_COLORS`.

## 3. Storytelling Speaking & Re-Evaluation Guardrails
1. **Mandatory All-Questions Gate (`js/test.js`)**: Siswa WAJIB menjawab seluruh soal sebelum submit manual (`unanswered > 0` ditolak dan diarahkan ke soal kosong berikutnya).
2. **Proportional Completeness Scaling (`js/api.js`, `js/admin/app.js`)**: Pada seluruh tes Monologue (Task & Exam), jika `completed_questions < total_questions` (mis. auto-submit), skor akhir WAJIB dikalikan `completed_questions / total_questions`.
3. **Batch Re-Evaluation Safety (Zero Silent Wipeout)**:
   - **Protect `MANUAL_OVERRIDE`**: Dilarang keras menimpa attempt yang memiliki `forgiven_reason IS NOT NULL` (`MANUAL_OVERRIDE`).
   - **Zero Silent `> 0 → 0` Drops**: Jika hasil re-evaluasi menjatuhkan nilai lama `> 0` menjadi `0` (akibat placeholder `[Audio Recorded]`, JSON kosong `"[]"`, atau jawaban `< 30` kata pada data historis), **wajib** menahan/mengembalikan nilai tersebut dan melaporkannya ke pengguna.
   - **Legacy Prerequisite Protection**: Pada Task historis yang sudah lulus (`>= 40`) sebelum gate wajib-jawab aktif, evaluasi hanya dari soal yang terisi agar prasyarat ke tes berikutnya tidak terputus.
4. **CEC System Color & `storytelling_test.html` Routing**: Storytelling Monologue dan Dialogue wajib melalui `storytelling_test.html` (`js/storytelling-test.js` + `js/dialogue-room.js`, tanpa halaman standalone `dialogue.html`). Pada `data-institution="CEC"`, elemen sistem (overlay analisa `1%–100%`, tombol siap, dan status peer) dilarang menggunakan warna biru/navy/teal.
