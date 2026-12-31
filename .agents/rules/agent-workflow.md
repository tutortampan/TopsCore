# TOPSCORE LMS — AGENT WORKFLOW & EXECUTION PROTOCOLS (LEAN & AGILE)

## 0. Visual Audit & Fast Command Shortcuts
- **Audit Tangkapan Layar Proaktif**: Setiap kali pengguna mengunggah tangkapan layar (screenshot), lakukan audit visual menyeluruh berdasarkan 7 pilar SSOT di [`.agents/rules/ui-invariants.md` §1.7](file:///.agents/rules/ui-invariants.md#17-protokol-audit-tangkapan-layar--visual-invariant-audit-7-pillars-ssot).
- **Fast Command Shortcuts Recognition**: Agen mengenali dan langsung mengeksekusi shortcut perintah cepat:
  1. `/check-ui` (atau `/audit-ui`, `/check-all`): **Master Audit UI Menyeluruh** (memeriksa SEMUA aturan UI: Warna, Tabel, Card, Font, Padding, Ukuran, Spacing, 100vh lock, Tombol CTA, dan Bahasa 100% English) via skill `ui-spatial-checker` (`npm run check:ui`).
  2. `/verify` (atau `/test-fast`): Menjalankan verifikasi kilat sintaks AST JS, CSS build, dan proteksi sinkronisasi via `fast-verifier` (`npm run test:fast`).
  3. `/check-table` (atau `/fix-table`): Mengaudit dan menyelaraskan 13 pilar tabel datagrid via `ui-spatial-checker` (`npm run test:table`).
  4. `/check-color` (atau `/audit-color`): Memverifikasi kepatuhan token warna & kontras teks via `ui-spatial-checker` (`npm run test:color-ssot`).
  5. `/clean` (atau `/hygiene`): Mengaudit kebersihan repositori dan membuang file sisa/scratch via `fast-verifier` (`npm run check:hygiene`).

## 1. Task Management & Git Execution Gate

### 1.1 Strict Git Commit & Push Gate ("No commit until I say so!")
- **Autonomous Commit & Push Prohibited (STRICT)**: The AI coding agent MUST NEVER autonomously execute `git commit` or `git push` commands under any circumstance. All modifications remain strictly uncommitted in the working tree for explicit user review ("no commit until I say so!") per [`AGENTS.md` §0.1](file:///AGENTS.md#01-command--execution-constraints).
- **Unified Version Bump & ES Module Singleton Invariant**: Never manually edit `?v=` on an isolated `import`, `<link rel="modulepreload">`, `<script>`, or `sw.js` entry (divergent `?v=` strings split ES module singletons such as `api.js`, `supabase.js`, and `grading.js`). Always bump and sync via `npm.cmd run bump -- --unify-all` (preview with `--dry-run`) and verify with `npm.cmd run check:versions:strict`.

### 1.2 Pragmatic Task Management (`tasks.md`)
- **Complex Multi-Step Tasks**: For complex features involving multiple files or phases, track progress in `tasks.md` in the workspace root.
- **Zero CLI Pinning Overhead**: DO NOT execute shell/PowerShell commands to force-pin `tasks.md` in IDE tabs. Keep file operations clean and silent.
- **Quick Tasks & Fixes**: For single-turn fixes, minor tweaks, or immediate requests, execute directly without creating or updating task boards.

## 2. Direct Intent Processing (No Typo Echoing)
- Process user requests directly. DO NOT analyze typos, grammar, or echo user prompts with `### 🎯 Perbaikan Perintah`.
- Focus 100% of reasoning and generation tokens on understanding intent and executing code/answers immediately.

### 2.1 Surgical Targeting & Anti-Grep Spree Protocol
- **Zero-Grep Spree Standard**: When the user requests a cosmetic tweak, acronym, label change (e.g. `Date of Birth` $\to$ `DOB`), or minor component adjustment, the agent MUST NOT run repeated global `git grep` sprees or read 8+ files across unrelated directories.
- **Direct Authoritative Component**: Directly open and edit the specific component that renders the element (e.g., `student-management.js` and `datagrid.js` for student tables). Limit initial lookups to $\le 1$ targeted grep if the exact file is uncertain.
- **Zero-Documentation Overhead on Micro-Tweaks**: Cosmetic label and wording adjustments do not require altering governance documentation (`ui-invariants.md`, `AGENTS.md`) or performing changelog rotations. Edit the code, run targeted tests, and report results immediately.

## 3. Plan Lifecycle & Auto-Purge Protocol
- **Naming Standard**: Major architectural or complex feature plans use `docs/plans/YYYYMMDD - <Plan Name>.md`.
- **Single-Write Persistence**: Save plans directly in the workspace repository (`docs/plans/`). Do not duplicate or dual-write unless explicitly generating an interactive artifact widget.
- **Active Directory Bounds**: `docs/plans/` must strictly hold ONLY active, pending, or in-review plans (bounded to $\le 3$ active plans).
- **Auto-Purge on Completion**: The moment a plan's implementation is verified and logged in `docs/CHANGELOG.md`, the agent MUST immediately delete or move the plan to `docs/archive/plans_completed/`. Never leave finished plans lingering in `docs/plans/`.
- **Auto-Purge on Rollback / Rejection**: If the user cancels, rejects, or requests a rollback of an experimental plan, the corresponding plan file MUST be purged immediately to prevent future hallucinations.

## 4. Scoped Visual Planning & Fast-Track UI Execution Protocol
- **Fast-Track UI Execution (Zero-Ceremony Rule)**: For all standard UI changes (styling tweaks, CSS colors, spacing, padding, alignment, typography, dropdowns, table columns, and modal layouts), the agent MUST execute changes directly in code without creating ceremonial planning documents, `/plan` artifacts, or Mermaid design diagrams.
- **Direct-to-Code**: Identify target CSS/JS files immediately, apply edits cleanly in-place, and run instant verification.
- **Major UI Overhaul / Redesign Only**: For foundational screen redesigns or large-scale layout overhauls, provide a concise Before & After summary before making destructive changes.

### 4.1 Single-Pass Table Editing Protocol
- **Single-Pass Cohesion**: When modifying, adding, or standardizing table columns, NEVER fragment edits across multiple turns. Always perform a single unified edit covering all table synchronization points:
  1. Header definitions and width allocations in JS (`columns: [...]`, `superHeaders: [...]`).
  2. Normal cell rendering (`<td>` text, badges, or values).
  3. Master Edit Mode controls (centered dark `<select class="student-inline-select text-center">` or borderless `<input>`).
  4. Footer summary calculations (`tfoot tr`, `tfoot td`, `.datagrid-summary-row` 40px height lock).
  5. Utility classes and calibrated column widths in CSS (`admin.css`).
- **Targeted Table Verification**: Verify table integrity immediately with:
  ```powershell
  npm run test:table
  ```
  *(Audits all 10 table pillars: 12px font, white Excel gridlines, 40px footer, zero truncation, and 60px spanning headers in **~0.5 seconds**).*

## 5. Pragmatic & Accelerated Quality Verification
- **Iterative UI & Feature Development**: During active UI or styling work, ALWAYS run the ultra-fast preflight:
  ```powershell
  npm run test:fast
  ```
  *(Executes in-process AST syntax check on active JS files + CSS compilation in **< 1.5 seconds**, avoiding slow process spawning and headless browsers).*
- **Smart Git-Aware Verification**: Use `npm test` (`node scripts/test_smart.mjs`) to automatically run targeted domain test suites based on modified files.
- **Full Regression Pool**: Run `npm run test:full` (`scripts/run_all_tests_parallel.mjs`) only once at the conclusion of a major phase or when touching core architecture files (`js/grading.js`, `js/api.js`, `package.json`).
- **Zero Backgrounding Guarantee**: Never run heavyweight monolithic sequential tests during interactive micro-turns.

### 5.1 Strict Ban on Headless Browser Spawning for Routine Click/DOM Debugging
- **Anti-Latency Invariant**: Spawning headless Chrome/Puppeteer/Playwright on Windows requires 5–10s per cycle and frequently triggers 10s background task timeouts. Agents MUST NEVER spawn a headless browser simply to trace why a button, dropdown, or tab did not respond to clicks.
- **Static Diagnostic First**: Diagnose click and interaction issues statically in < 0.2s:
  1. Inspect Event Delegation: Check if click handler uses `e.target.closest('[data-action]')` on a stable container.
  2. Inspect Pointer Events & Z-Index: Check CSS for `pointer-events: none`, invisible overlays, or negative z-indices.
  3. Inspect MutationObserver Re-entrancy: Check if an active observer is firing infinite loops on DOM mutations (per [ui-invariants.md §1.6.1](file:///.agents/rules/ui-invariants.md#161-mutationobserver-loop-prevention--dom-re-entrancy-guard-anti-freeze-invariant)).
- Headless browser suites are strictly reserved for permanent end-of-phase regression testing in `test:full`, never for exploratory iterative debugging.

### 5.2 Windows CLI Syntax & Anti-Backgrounding Execution Protocol
- **Use `npm.cmd` or direct `node`**: In Windows PowerShell, running bare `npm run ...` throws `npm.ps1 cannot be loaded because running scripts is disabled`. Always invoke `npm.cmd run ...` or directly run `node scripts/...`.
- **Synchronous Timeout Lock (`WaitMsBeforeAsync: 8000–10000`)**: Windows process instantiation takes 5–7 seconds. Setting `WaitMsBeforeAsync: 5000` causes unnecessary task backgrounding and polling delays. Always set `WaitMsBeforeAsync` to **8000–10000 ms** to ensure synchronous turn completion.

## 6. Workspace Hygiene & One-Off Eradication Protocol (Strict Invariant)
- **One-Off Scripts**: Any single-use test script, temporary diagnostic patch, single-shot screenshot capture, or scratch runner in `scripts/` MUST be deleted as soon as its verification or diagnostic step finishes. Only permanent regression test suites linked in `package.json` are permitted to persist.
- **One-Off Rules & Commands**: Ad-hoc session instructions or temporary experiment commands MUST NEVER be codified into permanent governance files (`AGENTS.md`, `.antigravityrules`, `.agents/rules/`). Permanent rule files are reserved strictly for enduring system architecture and non-negotiable business rules.
- **Scratch & Debug Files**: Temporary inspection files and dumps must reside exclusively in the brain scratch directory (`<appDataDir>/brain/<conversation-id>/scratch/`) and never be committed or left loose in the workspace root or `docs/`.
- **Editor Tab Discipline**: Keep the editor tidy and close temporary files when no longer needed. Do not run CLI commands to manipulate IDE window focus.

## 7. Natural Compaction & Context Management
- Recommend `/compact` naturally when a conversation becomes noticeably long or sluggish, or when major milestones finish.
- DO NOT append boilerplate warning banners or rigid milestone alerts to every response.

## 8. Anti-Yapping Discipline & Direct Communication
- Keep responses concise, direct, and actionable.
- When an artifact or plan exists, provide the direct clickable file link (such as `[filename.md](file:///...)`) and highlight only key decisions or blockers.
- Avoid repeating large blocks of code or re-summarizing entire documents in chat.

## 9. Lean Documentation Maintenance
- **`docs/CHANGELOG.md`**: Update with concise bullet points upon completing a feature or milestone (rolling window of latest 25 phases).
- **`docs/CURRENT_STATE.md`**: Update authoritative state after completing major features (capped at $\le 120$ lines). Do not log micro-steps or individual commits.
- **`docs/SESSION_LOG.md`**: Deprecated / optional.
- **`tasks.md`**: Dedicated active task board for the ongoing task.
- **`AGENTS.md` Byte Cap (`< 24,000` bytes)**: Antigravity truncates standalone rule files over `24,000` bytes. After editing `AGENTS.md`, verify its byte size (`(Get-Item AGENTS.md).Length`). Extract lengthy domain specs into `trigger: model_decision` spokes under `.agents/rules/` instead of appending.

## 10. Hub & Spoke SSOT Architecture & Zero Duplication
- **Single Source of Truth (SSOT)**: Every architectural concept has exactly ONE designated home:
  - Official Colors & Grade Scale: [`AGENTS.md` Section 2.10](file:///AGENTS.md#210-grade).
  - Detailed Business Rules (§2.3–§2.19): [`.agents/rules/business-rules-ssot.md`](file:///.agents/rules/business-rules-ssot.md) (do NOT re-inline into `AGENTS.md`).
  - UI Layouts, 100vh lock, 10px Gap, 40px Sub Panel, Dynamic Tables & 3-Level Typography: [`.agents/rules/ui-invariants.md`](file:///.agents/rules/ui-invariants.md).
  - Agent Workflow & Execution Protocols: [`.agents/rules/agent-workflow.md`](file:///.agents/rules/agent-workflow.md).
  - Master Navigation & Rule Quick Index: [`.antigravityrules`](file:///.antigravityrules) at root.
  - Database Schema, Migrations & RLS: [`docs/DATABASE_SCHEMA.md`](file:///docs/DATABASE_SCHEMA.md).
- Reference by pointer links (`file:///...`) rather than copy-pasting redundant rule text.

## 11. Code Quality & File Guardrails
- **No Backup Suffixes**: DILARANG membuat file dengan suffix `_2.*`, `_3.*`, `_new.*`, atau file cadangan lainnya. Semua perubahan wajib dilakukan dengan *in-place editing*.
- **Module Variable Hoisting**: Selalu hoist variabel modul penting (seperti `_currentSection`, modal references) di baris teratas modul.
- **JavaScript Syntax Validation**: Setiap selesai mengedit file JavaScript, jalankan `npm.cmd run test:syntax` (in-process AST engine untuk seluruh file JS aktif) atau `node --check <file>` untuk memastikan tidak ada syntax error.
- **Safe Duplicate Removal**: Since `edit_file` replaces every matching occurrence, include unique surrounding context when removing a duplicate declaration/block and verify `git diff <file>` immediately afterward.

## 12. Supabase Quota & Extreme Egress Minimization Protocol (SSOT)
- **Extreme Minimization Priority**: Setiap perancangan fitur dan perubahan alur kerja WAJIB mengutamakan peminimalisiran penggunaan kuota Supabase (Egress, Database Requests/Operations, Storage) semaksimal dan seekstrem mungkin pada ambang batas teknis yang memungkinkan.
- **Strict Zero-Polling Default (`AGENTS.md` §0.1.1)**: DILARANG memasang `setInterval` mid-exam heartbeat polling (`test.js`), idle Realtime WebSocket, maupun `focus`/`visibilitychange` auto-refetch massal (`tutor.js`). Apabila sebuah admin monitor manual benar-benar membutuhkan refresh eksplisit, WAJIB hanya men-select kolom skalar minimal (`id`, `status`, `expires_at`, `score`) tanpa kolom `payload`/`snapshots`.
- **Client-Side Buffer First**: Gunakan `localStorage`/`sessionStorage` sebagai buffer utama jawaban dan interaksi siswa; sinkronisasi ke Supabase dilakukan secara batch atau final submit, bukan request per-ketikan.
- **Lean Live Monitor**: Hilangkan fitur live monitoring yang membebani database (seperti polling berkala tabel jawaban/snapshots detail). Jika fitur live view terlalu berat, fiturnya disederhanakan murni menjadi status attempt skalar (Online / In Progress / Finished).

## 13. Official Administrative Address & Birthplace Validation Invariant (SSOT)
- **4-Tier Administrative Address Only**: Seluruh penyimpanan, impor, edit inline, dan ekspor data alamat siswa **WAJIB** hanya menggunakan 4 tingkat wilayah administratif resmi Indonesia: **`village` (Desa/Kelurahan)**, **`district` (Kecamatan)**, **`city` (Kabupaten/Kota)**, dan **`province` (Provinsi)**.
- **Strict Street/Sub-Locality Stripping**: Nama jalan (`Jl.`, `Jalan`), gang (`Gg.`), perumahan (`BTN`, `Perum`), blok, `RT`/`RW`, nomor rumah, maupun dusun non-administratif **DILARANG** masuk ke field `village` atau diekspor sebagai bagian dari alamat resmi. Gunakan `sanitizeOfficialAddress({ village, district, city, province, rawAddress })` di [`js/indonesia-regions.js`](file:///js/indonesia-regions.js) pada setiap alur impor, form input, edit inline, dan ekspor data.
- **Official Birthplace Validation**: Field `birthplace` (Tempat Lahir) **WAJIB** divalidasi secara aktif menggunakan `isValidIndonesianBirthplace(place)` di [`js/indonesia-regions.js`](file:///js/indonesia-regions.js) terhadap daftar resmi 514 Kabupaten/Kota Indonesia, ibu kota kabupaten, serta Kecamatan/Desa terverifikasi, guna mencegah typo, tanggal yang nyasar ke tempat lahir, atau nama tempat asal-asalan.
- **Proper Title Case Invariant**: Seluruh penulisan nama tempat (baik `birthplace`, `village`, `district`, `city`, maupun `province`) **WAJIB** menggunakan ejaan huruf kapital yang baku (*Proper Title Case* melalui `toProperPlaceCase(str)` — contoh: `PRAYA` → `Praya`, `mataram` → `Mataram`, `Lombok tengah` → `Lombok Tengah`), kecuali akronim resmi (`DKI`, `DI`, `NTB`, `NTT`) dan kata penghubung (`dan`, `di`, `ke`, `dari`). Dilarang keras menyimpan ALL-CAPS atau lowercase penuh.

## 14. CSS Override, Inline-Style & Shared-Component Verification Protocol
Saat memperbaiki tampilan atau ukuran elemen UI, agen WAJIB memeriksa 4 sumber bug berulang sebelum menyatakan selesai:
1. **Audit Inline JS Styles**: Sebelum mengubah `font-size`, `background`, atau `box-shadow` di CSS, cari apakah JS terkait menyuntikkan `style.cssText` / `style.*` dengan nilai inline atau `!important` (mis. `js/result.js` pernah menimpa `20px` menjadi `30px`/`40px`; `js/test.js` pernah menimpa clay surface).
2. **Audit Base vs Page CSS untuk Shared Components**: Saat komponen seperti `.person-bento-cell` dipakai ulang di halaman baru (mis. `auth.css`), pastikan gaya clay/shadow tidak hanya hidup di stylesheet halaman lain (`dashboard.css`/`tutor.css`).
3. **Collapsible Container Guard**: Dilarang memasang `display: flex !important` secara tanpa syarat pada `.cascade-body` atau kontainer yang bisa collapse; selalu lindungi state `.selected`/collapsed.
4. **Rebuild & Cache-Bust Parity**: Setelah mengedit file `css/*.css`, wajib jalankan `npm.cmd run build:css` dan pastikan tag `?v=` di file HTML terkait ikut diperbarui agar perubahan tidak tertahan cache.

## 15. Mandatory `/learn` Zero-Conflict Cross-Check & Supersede Protocol
Setiap kali perintah `/learn` dijalankan, sebelum menambahkan atau memperbarui aturan/skill apa pun:
1. **Cross-Check Lintas File**: Pindai aturan dan skill aktif yang relevan (`AGENTS.md`, `.agents/rules/*.md`, `.agents/skills/*/SKILL.md`) untuk mencari potensi tumpang tindih atau kontradiksi.
2. **Tandai Aturan Lama yang Digantikan**: Jika aturan baru mengubah atau menggantikan klausul lama, sertakan tabel perbandingan konflik di `learning_proposal.md` dan cantumkan penanda eksplisit *`Supersedes <file> §<section>`* pada aturan baru (atau perbarui pointer bila pasal lama sudah dipindahkan ke spoke SSOT).
3. **Satu Rumah SSOT (Zero Duplication)**: Tempatkan guardrail spesifik di rule `trigger: model_decision` yang sesuai; hindari menggandakan isi aturan yang sama di banyak file.
4. **Cek Batas Ukuran**: Pastikan target file tidak mendekati batas truncation (`AGENTS.md` `< 24.000` bytes).



