---
name: vocab-pdf-export
description: >-
  Generate print-ready A4 portrait Vocabulary Vault PDF handouts from live
  Supabase data using Puppeteer and Chrome, matching the approved TopsCore
  design (separated 8px header/theme bar, left-aligned text, official inline
  top/cec SVG logo, locked Segoe UI scale). Use ONLY for Vocabulary Vault PDF
  exports (EVNK, SHRT, TPTC, CAMP) — never for CVs or Cover Letters.
---

# Vocabulary PDF Export Workflow

> **Scope Guard:** Use **only** for printable Vocabulary Vault PDF handouts.
> Do **not** apply to CVs (`js/project-cv-pdf.js` / `project-workspace-ssot.md`)
> or Cover Letters.

> **Execution Standard — "Leave no stone unturned":** Lakukan setiap ekspor PDF, pengecekan varian program (`EVNK`/`SHRT`/`TPTC`/`CAMP`), validasi metadata, inspeksi visual halaman, dan pembersihan secara **teliti, presisi, hati-hati, cepat, cermat, tepat, dan akurat** — pastikan seluruh halaman, logo, alignment, font, dan jumlah baris DB akurat tanpa clipping atau sisa file tak diinginkan.

Follow `.agents/rules/vocab-vault-ssot.md` §4 for all layout, color, spacing,
logo, and font invariants.

## Prerequisites (Windows)
- Put Node.js on `PATH`:
  `$env:PATH = "C:\Users\USER\AppData\Local\Programs\nodejs;" + $env:PATH`
- Browser executable: `C:/Program Files/Google/Chrome/Application/chrome.exe`

## Steps
1. **Run the reusable exporter script**:
   ```powershell
   $env:PATH = "C:\Users\USER\AppData\Local\Programs\nodejs;" + $env:PATH
   node .agents/skills/vocab-pdf-export/scripts/export_vocab_pdf.mjs --program EVNK
   ```
   Supported `--program` values: `EVNK`, `SHRT`, `TPTC`, `CAMP` (optional `--out "D:/path/to/file.pdf"`).
   - For **all TOP programs (`EVNK`, `SHRT`, `TPTC`)**, it renders `TOP ENGLISH CLASS` / `with Mr. Top` left-aligned + official `icons/top-logo.svg` right-aligned.
   - For **CEC (`CAMP`)**, it renders `CEC` / `Cake English Course` left-aligned + official `icons/cec-logo.svg` right-aligned.
   - Queries live Supabase `vocabulary_vault` with explicit columns (`theme_code, theme, topic_code, topic, word_type, english, indonesian`, `.is('deleted_at', null)`), paginated in 1,000-row chunks. Never mutates DB rows or tracked `docs/*.pdf` files unless explicitly asked.
2. **Verify output metadata**:
   - Confirm exact page count (`/Type /Page`), `MediaBox [0 0 594.95996 841.91998]` (A4 portrait `210 × 297 mm`), and embedded `SegoeUI` fonts.
3. **Verify visually**:
   - Inspect page 1, one standard middle page, and the final page using `read_file` to confirm:
     - `8px` separation between `#0d2b45` brand header and `#173f5f` theme bar
     - Left-aligned theme bar aligned straight beneath brand title
     - Crisp official SVG logo on the right
     - Zero text clipping, overflow, or unintended blank pages
4. **Confirm workspace hygiene**:
   - Run `git status --short` to ensure no unintended repo or `docs/*.pdf` changes.
5. **In-editor review (on request)**:
   - If the user cannot view binary `.pdf` contents in the editor, generate a matching Markdown table preview artifact in the conversation artifact directory (never inside the repo unless asked).
