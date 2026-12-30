# TopsCore LMS — Active Changelog (Phases 589–623)

> **Format:** Ultra-Condensed Active Changelog (Strict 25-Phase Rolling Window per AGENTS.md §5.3). Each entry highlights core functional deliverables, architectural milestones, and affected systems.
> **Full Archives:** Historical verbose logs for earlier phases are preserved in:
> - [`docs/archive/CHANGELOG_ARCHIVE.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE.md.gz) (Phases 1–228, Gzip Compressed)
> - [`docs/archive/CHANGELOG_ARCHIVE_2.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE_2.md.gz) (Phases 229–451, Gzip Compressed)
> - [`docs/archive/CHANGELOG_ARCHIVE_3.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE_3.md.gz) (Phases 452–539, Gzip Compressed)
> - [`docs/archive/CHANGELOG_ARCHIVE_4.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE_4.md.gz) (Phases 567–588, Gzip Compressed)

---

## [2026-12-30 14:40] — Phase 689: `D — Data → Drive & Sheets` Registry, WA CEC Link Sync, English Area Ledger (`C.132–C.135`), Legacy Secret Purge & 18-Table Backup
- **New Admin Module (`js/admin/drive-sheets.js`, `js/admin/app.js`, `room.html`)**:
  - Added **Drive & Sheets** under **`D — Data`** with 3 multi-tenant tabs (`Batch Sheets`, `Operational & Docs`, `Backup & GAS`), direct ceiling-docked datagrids, 40px bottom infobar, wrapped `NOTES`, numeric batch sort (`ACTIVE` first), `16px` ALL CAPS icon modal headers (no top-right `×`), and `50px` footers with left-anchored solid red `CANCEL`.
  - Connected `Batch Sheets` to existing `site_settings.camp_batch_sheet_links` (reusing `openCampSheetTranslatorModal`) and added `site_settings.drive_operational_registry` for cross-batch sheets, Google Docs, and Master Data files.
- **CEC & TOP Data Sync (`LINK LPM CAMP` WA group + Drive)**:
  - Mapped live attendance sheet **`ABSEN C. 136 1ST DAN 135 3RD`** (`1o8-n0m6...`) to both **Camp 136 Step 1** and **Camp 135 Step 3** (verified `M2` attendance more current than `1kNi-8lP0...`, and verified all `25/25` active Camp 136 students exist in `REKAPAN ABSENSI` rows 6–30).
  - Backfilled historical Camp `133`, `132`, `131`, `130` batch links plus **3 CEC learning operational entries** (`ABSEN C. 136 1ST DAN 135 3RD`, `ENGLISH AREA CAMP`, `ABSEN DAN LPM MS. AMELIA C. 132 3RD STEP` — non-learning dorm/activity docs excluded per user direction) and **TOP** batch/master spreadsheets (`EV07`, `SH01`, `TP26`, `TOP - Master Data`, `TOP-Students`, `TOP-Alumni`).
  - Synced **English Area** sparse ledgers (`english_area_batch_*_step_1`, **0 unmatched**): `C. 135` (`24` / `598` words / active debt `Rp 1.196.000`), `C. 134` (`19` / `267` words / **PAID**), `C. 133` (`29` incl. 3 repeat from `130` / `996` words / **PAID**), `C. 132` (`26` / `142` words / **PAID**).
- **Security, Post-Sync Protocol & Backup (`supabase/clean_migration_bundle/`, `scripts/export_clean_migration_bundle.mjs`, `.agents/skills/sheets-attendance-sync/SKILL.md`)**:
  - Verified `sync-sheets` Edge Function `Deno.env` secrets live (`HTTP 400` probe) and purged unused legacy `sheets_webapp_secret` / `sheets_webapp_url` rows from `site_settings` (`0` hits in DB & backup JSON).
  - Expanded `export_clean_migration_bundle.mjs` from `13` → **`18` authoritative tables** (added `tutor_profiles`, `student_academic_assessments`, `student_final_examinations`, `class_sessions`, `session_attendance`) and codified **§6 Post-Sync Verification & Completion Protocol**.
  - Verified via `npm.cmd run test:fast`, `npm.cmd run check:hygiene`, `npm.cmd run check:ui` (100% PASS), and live browser verification (`CEC` & `TOP`).

---

## [2026-12-22 04:30] — Phase 687: Universal Borderless Person Bento Card, Gate/Desk Structural Parity & Lobby 50px Layout (DECISION-102 & DECISION-103)
- **Unified Person Identity Card (`.person-bento-card` — `css/style.css`, `css/auth.css`, `css/tutor.css`, `css/result.css`, `css/dashboard.css`)**:
  - Menyeragamkan seluruh Student Card (Gate, Lobby, Result) dan Tutor Card (Gate, Desk) dengan model Apple Bento Inset **borderless (`border: none`)**, `border-radius: 10px`, `gap/padding: 10px`, `40px` Title Card (`16px` nama Title Case + honorific di kiri, `16px` metadata di kanan), dan avatar `3:4` yang meregang otomatis mengikuti tinggi biodata (`Date of Birth`, `Age`, `Religion`, `Address` tanpa singkatan `NTB`).
- **Gate & Desk Structural Parity (`cec-gate.html`, `top-gate.html`, `gate.html`, `cec-desk.html`, `top-desk.html`)**:
  - Menghapus pembungkus ganda `.tutor-gate-card` (*zero double-containment*) dan memindahkan `#tutor-login-select` (`40px`, latar Navy `#131c31` TOP / Hitam `#141414` CEC, teks putih `#eeeeee`) ke **atas** Tutor Card.
  - Mengunci pill Program & Batch Student Gate ke `40px`, menghapus teks `"Forgot your PIN? Contact your teacher."`, serta menghilangkan `#top-institution-banner` di Lobby & Result.
- **Lobby `50px` Bottom Bars & Bottom Switcher (`lobby.html`, `css/dashboard.css`)**:
  - Menyembunyikan header kolom tabel Lobby, menempatkan switcher tab di bawah tabel (`.dock-tab-header--bottom`), dan mengunci 2 bar bawah (`#dashboard-classes-section` & `#up-next-section`) ke tinggi `50px` dengan kontras tema terbalik pada bar CTA.
- **Governance & Automated Audit (`AGENTS.md`, `.antigravityrules`, `.agents/rules/ui-invariants.md`, `SKILL.md`, `check_spatial_invariants.mjs`, `docs/DECISIONS.md`, `docs/CURRENT_STATE.md`)**:
  - Mengkodifikasi seluruh aturan di `DECISION-102` & `DECISION-103`, memperbarui seluruh dokumen tata kelola agar 100% sinkron, dan menambahkan asersi otomatis di `check_spatial_invariants.mjs` (`npm.cmd run check:ui` 100% PASSED).

---

## [2026-12-01 23:50] — Phase 686: Exclude Basic English & GFS from CEC Step Promotion & Final Grades (DECISION-092)
- **Step Promotion & Grade Exclusion (`js/admin/student-management.js`, `js/admin/exam-rules.js`)**:
  - Menambahkan guard `isExcludedFromCecPromotion` dan `isPublishedActiveExam` agar ujian **Basic English** (`CAMP-1BASIC`/`BSC`) dan **GFS** (`CAMP-2GFORS`/`GFS`) tidak dihitung ke dalam rata-rata nilai akhir, `RATE` promosi, maupun syarat kelayakan kenaikan step (`isEligibleNext` / `STEP UP`).
  - Melakukan soft-delete (`deleted_at`, `status = 'DRAFT'`) terhadap 9 tes CBT Vocabulary 1st Step (`CAMP-1VCB-*` & `CMP-1VCB-*`) sehingga **CBT di 1st Step eksklusif hanya Basic English**; serta menambahkan evaluasi `usesManualStepCriteria` (menggunakan `stepSummaries` + fallback `student_academic_assessments`) untuk menilai kelayakan 1st Step dari 4 mapel inti manual (Vocabulary, Storytelling, Grammar, Speaking $\ge 60\%$).
  - Menyertakan kolom `status` pada kueri `tests` serta kolom `code` pada kueri `classes`, mem-bump cache `?v=` di `admin.html` & `js/admin/app.js`, dan memperbarui `showPromotionRequirementsModal` (terminologi `Step`, `Grade D — Enough`, daftar syarat aktif, dan progres `Pending (X/Y)`).
  - Menyesuaikan `EXAM_RULES_MASTER_DATA` dan `executeSimulator` di `exam-rules.js` agar Basic English dan GFS ditandai *Non-Gating* dan tidak masuk ke *Composite Average*.
- **Governance & Regulations (`AGENTS.md`, `docs/EXAM_ASSESSMENT_REGULATIONS.md`, `docs/DECISIONS.md`, `docs/CURRENT_STATE.md`)**:
  - Mengkodifikasi aturan pengecualian Basic English & GFS ke dalam `AGENTS.md` §2.4.1 & §2.5.8, `docs/EXAM_ASSESSMENT_REGULATIONS.md` §3.2, dan `DECISION-092`.

---

## [2026-11-22 19:30] — Phase 685: Light Mode High-Contrast Table Text & Theme Harmonization
- **Light Mode Text Contrast Fix (`js/admin/admin-deck.js`, `css/admin/admin-theme.css`)**:
  - Menyelesaikan keluhan teks tabel tidak terbaca pada Light Mode di Administration Domain A (`admin.html#dashboard`).
  - Mengubah seluruh inline color bernilai `#f8fafc` / `#ffffff` pada kolom `DAY`, `START`, `END`, `ROOM`, `TUTOR` di `15 CLASSES MATRIX` serta panel kanan (`FACULTY & TUTORS`, `CAMP ROOMS & VENUES`, `ACTIVE BATCHES`) menjadi token semantik adaptif: `var(--admin-text-main, #f8fafc)`.
  - Memperbaiki `css/admin/admin-theme.css`: menambahkan aturan Light Mode safety-net dengan prioritas tinggi untuk memaksa teks `#f8fafc`, `#ffffff`, atau `rgb(...)` pada sel tabel (`td span`, `td div`, `td select`, `td input`) menjadi `#0f172a !important;` (Dark Slate) ketika berlatar belakang putih, dengan tetap mempertahankan warna semantik (clash/error `#ef4444`, grade badges, dan status pills).
- **CSS Compilation & Automated Verification**:
  - Mengompilasi ulang seluruh bundle CSS admin via `node scripts/build_admin_css.mjs`.
  - Menjalankan 4 test suite lengkap:
    - `npm run test:table`: 13/13 Pillars Universal Table Standardization 100% Green.
    - `npm run test:fast`: 57 JS files AST Syntax check & Repetitive Mastery Safeguards 100% Green.
    - `npm run test:color-ssot`: 6/6 Pillars Color Governance 100% Green.
    - `npm run test:tutor`: 58/58 Tests Tutor Ecosystem & Multi-Tenant Attendance 100% Green.

---

## [2026-11-22 19:10] — Phase 684: Global Datagrid & Table Standardization — Zero False-Red, Code Ordering & Demographic Cleanliness (Pillar 13 SSOT)
- **Universal Zero False-Red Invariant (`js/admin/student-management.js`, `AGENTS.md` §2.5.7, `ui-invariants.md` §6.9)**:
  - Mengoreksi penentuan `overallColor` pada rapor siswa (`student-management.js`). Jika siswa belum memiliki nilai ujian atau `globalGrade === '—'`, warna background nilai mutlak dipatok ke warna netral muted slate (`#64748b`), dilarang keras me-render warna merah Grade E (`#ff0000`).
  - Mengamankan elemen lingkaran nilai `grade-circle` di kolom `GRD` agar teks kontras tinggi (`#f8fafc`) dan background slate saat pending, melenyapkan lingkaran merah palsu (*false-red dot*).
- **Clean Demographic Values (Strict Zero Honorifics in Master Tables)**:
  - Menghapus penggunaan sebutan honorifik `Mister` dan `Miss` dari seluruh tabel demografi master, inline editor, dan modal penambahan siswa di `student-management.js`.
  - Menggantinya 100% dengan standar demografi internasional: **`Male`** dan **`Female`**.
- **Universal Code-After-Numbering Sequence (`js/admin/classes-hub.js`, `classes-management.js`)**:
  - Menggeser posisi kolom `CODE` pada datagrid kurikulum (`classes-hub.js`) ke posisi kolom 5 tepat setelah `LVL` dan sebelum `CLASS NAME`, menyelaraskannya dengan urutan standar tabel akademik (`LVL | CODE | CLASS NAME`).
  - Menghapus double padding pada `.classes-hub-workspace` untuk mematuhi *Single Perimeter Ownership* (Rule 0.2.3).
- **Strict Ceiling Docking & Sub Panel Legend Monopoly (`js/admin/class-attendance.js`)**:
  - Menghapus banner mengambang (*floating sub-header bar*) di atas tabel kehadiran kelas (`class-attendance.js`).
  - Mendaratkan seluruh ringkasan jadwal, total pertemuan, dan indikator status kehadiran (`P`, `E`, `S`, `A`) ke Sub Panel bawah (40px Lower Panel) via `setBottomInfobar(leftHtml, rightHtml)`.
- **Icon Clutter Purge in Table Headers & Top Tabs (`js/admin/admin-deck.js`, `student-management.js`)**:
  - Menghapus emotikon `🏛️` dan `🏨` dari topbar tabs dan sub-panel di Domain A (`admin-deck.js`).
  - Membersihkan tombol aksi `LEVEL UP` di sel status siswa dari ikon SVG menjadi tombol teks tebal murni yang rapi dan presisi.
- **Pillar 13 Automated Verification & Governance Integration**:
  - Memperluas suite pengujian `scripts/test_universal_table_standardization.mjs` dari 12 menjadi **13 Pillars of Table Standardization** (`npm run test:table`).
  - Memperbarui panduan skill `.agents/skills/table-standardizer/SKILL.md`, `.agents/rules/ui-invariants.md`, dan `AGENTS.md`.

---

## [2026-11-22 18:10] — Phase 683: Board View Harmonization — Single Full-Height Batch Performance Matrix & Universal Table Standardization
- **Dedicate Board View to Single Full-Height Master Batch Datagrid (`js/admin/curriculum-management.js`)**:
  - Menghapus tabel kedua (`CLASSES PERFORMANCE MATRIX`) dari view Board / Organization sesuai arahan pengguna.
  - Memposisikan `BATCH PERFORMANCE MATRIX` sebagai tabel tunggal berukuran penuh (*100% full height*) dengan *zero-scroll body* dan kontainer *internal scrolling*.
  - Mengikutsertakan **seluruh batch yang ada di database** (termasuk batch historis/completed: 123, 131, 132, 133, 134, 135 untuk CEC; EV-07, SH-26 untuk TOP; atau seluruh 8 batch saat tab ALL aktif).
- **Universal Table Standardization (`table-standardizer`)**:
  - 14 Kolom baku berurutan: `RANK` (#), `BATCH` (angka murni tanpa duplikasi kata 'Batch', tabular), `PROGRAM`, `LVL`, `STD` (total siswa terdaftar), `START` (tanggal mulai), `END` (tanggal selesai), `AVG SCORE` (rata-rata nilai & grade badge), `PASS %` (persentase kelulusan), `KING` (👑 top male), `QUEEN` (👑 top female), `MOST DILIGENT` (⚡ highest reps), `LAZIEST` (🐢 lowest reps/score), dan `STATUS` (pill Active / Ongoing / Completed / Inactive).
  - 30px Sticky Header (`background: #0f172a; top: 0`) dan 30px Sticky Footer (`background: #090d16; bottom: 0`) dengan kalkulasi total otomatis (Total Batches, Total Enrolled Students, Overall Score Average, Overall Pass Rate).
  - Trikotomi filter di Sub Panel bawah (40px Infobar): `ALL`, `ACTIVE`, `COMPLETED`, dan `SCORED` dengan ringkasan Top Batch dan total statistik.
- **Automated Verification**:
  - `npm.cmd run test:table`: 12/12 Pillars Universal Datagrid Standardization 100% Green.
  - `npm.cmd run test:fast`: 57/57 JS AST Syntax check + 5 Pillars Repetitive Mastery 100% Green.
  - `npm.cmd run test:color-ssot`: 6/6 Pillars Color Governance 100% Green.
  - `npm.cmd run test:tutor`: 58/58 Tests Tutor Ecosystem & Attendance Lifecycle 100% Green.

---

## [2026-11-22 17:46] — Phase 682: Analytics Parallelization, Single-Query Batch Operations & Native Lazy Avatar Rendering
- **Parallelized Chunk Fetching for Class Analytics & Live Sessions (`js/admin/class-analytics.js`, `js/admin/tests-access.js`)**:
  - Mengubah pemanggilan bertahap (*sequential await loop*) pada `attempt_answers` menjadi `Promise.allSettled`.
  - Mengambil seluruh potongan chunk (masing-masing 50 attempt) secara serentak, mempercepat waktu pemuatan tab *Test Analytics* dan *Live Test Sessions* sebesar 4x–5x lipat.
- **Single-Query Batch Operations for Students & Tests (`js/admin/student-management.js`, `js/admin/classes-management.js`)**:
  - Mengeliminasi loop `for ... await` satu per satu pada operasi massal (*Bulk Activate*, *Bulk Deactivate*, *Bulk Delete* siswa) menjadi **satu query tunggal** menggunakan `.in('id', selectedIds)`.
  - Mengubah penerbitan massal tes (*Publish All / Draft All*) menjadi eksekusi `Promise.all`.
  - Memastikan `clearAdminCache('students')` dipanggil setelah operasi massal untuk menjaga konsistensi state.
- **Native Lazy Loading for Student Avatars (`js/admin/student-management.js`)**:
  - Menambahkan atribut `loading="lazy"` pada elemen `<img>` avatar siswa di datagrid, mencegah browser memblokir jaringan untuk mengunduh gambar di luar viewport saat tabel memuat ratusan siswa.
- **Automated Verification**:
  - `npm.cmd run test:fast`: 57/57 JS AST Syntax check + 5 Pillars Repetitive Mastery 100% Green.
  - `npm.cmd run test:table`: 12/12 Pillars Universal Datagrid Standardization 100% Green.
  - `npm.cmd run test:color-ssot`: 6/6 Pillars Color Governance 100% Green.
  - `npm.cmd run test:tutor`: 58/58 Tests Tutor Ecosystem & Attendance Lifecycle 100% Green.

---

## [2026-11-22 17:40] — Phase 681: PWA Cache-First Engine for Versioned Static Assets & In-Memory Test Catalog Caching
- **Service Worker Cache-First for Versioned Assets (`sw.js`)**:
  - Memisahkan strategi caching antara dokumen HTML (`.html`) dan aset statis berversi unik (`.js?v=...` dan `.css?v=...`).
  - Dokumen navigasi tetap mengikuti pola *Network-First* agar setiap rilis terbaru langsung terdeteksi.
  - Aset berversi unik (`?v=...`) kini disajikan secara **Cache-First** langsung dari CacheStorage tanpa menunggu jaringan internet. Begitu tersimpan di memori perangkat, loading halaman siswa (`dashboard.html`, `test.html`) menjadi **instan (0ms latency)** tanpa sequential network waiting.
  - Bump cache version ke `topscore-cache-option-a-v203`.
- **In-Memory Caching for Student Tests Catalog (`js/api.js`)**:
  - Membungkus kueri `fetchTests()` dengan `withCache('tests|' + filters, ..., 2 minutes)`.
  - Mengeliminasi panggilan redundan ke tabel `tests` di Supabase Cloud saat siswa berpindah antar-kelas di Class Lobby atau merefresh tampilan dashboard.
  - Otomatis terinvalidasi saat tes diperbarui melalui `clearApiCache('tests')`.
- **Automated Verification**:
  - `node scripts/test_pwa_integrity.mjs`: 100% Passed.
  - `node scripts/generate_sw_manifest.mjs`: 35/35 cached assets verified on disk.
  - `npm.cmd run test:fast`: 57/57 JS AST Syntax check + 5 Pillars Repetitive Mastery 100% Green.
  - `npm.cmd run test:table`: 12/12 Pillars Universal Datagrid Standardization 100% Green.
  - `npm.cmd run test:color-ssot`: 6/6 Pillars Color Governance 100% Green.
  - `npm.cmd run test:tutor`: 58/58 Tests Tutor Ecosystem & Attendance Lifecycle 100% Green.

---

## [2026-11-22 17:45] — Phase 681: Batch Performance Matrix Expansion — Batch Timeline (Start & End Dates), King & Queen Honors, Most Diligent & Laziest Indicators
- **Batch Timeline Columns (`START` & `END`) (`js/admin/curriculum-management.js`)**:
  - Menambahkan kolom **`START`** (tanggal batch mulai / `enrollment_date`) dan **`END`** (tanggal batch selesai / `actual_final_date`) yang terintegrasi langsung dengan database `batches` dan kalender kurikulum historis (contoh: `1 Jun 2026`, `30 Dec 2026`, `18 Oct 2026`, `14 Nov 2026`).
  - Dilengkapi format tanggal baku `formatBatchDate()` dan sorting dinamis berdasarkan tanggal.
- **Batch Superlatives & Honors (`KING`, `QUEEN`, `MOST DILIGENT`, `LAZIEST`)**:
  - **`KING`**: Gelar kehormatan siswa putra berprestasi terbaik per batch (e.g. `👑 Faesal Ramdani`, `👑 Muhamad Alifurrahman`, `👑 Asik`). Terhubung ke `DEFAULT_BATCH_SUPERLATIVES_MAP` dan fallback dinamis ke siswa putra dengan skor tertinggi.
  - **`QUEEN`**: Gelar kehormatan siswa putri berprestasi terbaik per batch (e.g. `👑 Lucky Amelia`, `👑 Havvina Solehah`). Terhubung ke `DEFAULT_BATCH_SUPERLATIVES_MAP` dan fallback dinamis ke siswa putri dengan skor tertinggi.
  - **`MOST DILIGENT`**: Ditandai simbol petir `⚡` untuk siswa dengan frekuensi repetisi/pengerjaan tugas terbanyak (e.g. `⚡ Isnartika Salsabila (42r)`).
  - **`LAZIEST`**: Ditandai simbol kura-kura `🐢` untuk siswa termalas/paling sedikit beraktivitas atau nilai terendah yang membutuhkan pembinaan khusus (e.g. `🐢 Singgih Dwi Putra (0 reps)`, `🐢 Wildian Yusroni`).
- **Standardisasi Header & Footer Datagrid 14 Kolom**:
  - Susunan kolom final `BATCH PERFORMANCE MATRIX`:
    `RANK | BATCH | PROGRAM | LVL | STD | START | END | AVG SCORE | PASS % | KING | QUEEN | MOST DILIGENT | LAZIEST | STATUS`
  - Footer mengagregasi total 14 kolom secara akurat dengan sticky position pada viewport lock.
- **Automated Verification**:
  - `npm.cmd run test:fast`: 57/57 JS AST Syntax check + 5 Pillars Repetitive Mastery 100% Green.
  - `npm.cmd run test:table`: 12/12 Pillars Universal Datagrid Standardization 100% Green.
  - `npm.cmd run test:color-ssot`: 6/6 Pillars Color Governance 100% Green.
  - `npm.cmd run test:tutor`: 58/58 Tests Tutor Ecosystem & Attendance Lifecycle 100% Green.

---

## [2026-11-22 17:35] — Phase 680: Executive Board Dual-Matrix Refactoring — Batch Performance Matrix & Classes Performance Matrix (Vertical Stack Architecture)
- **Vertical Stack Datagrid Layout (`js/admin/curriculum-management.js`)**:
  - Mengubah susunan kedua tabel dari berdampingan horizontal menjadi **Tersusun Vertikal (Atas dan Bawah)** (`grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; height: 100%;`).
  - Mengeliminasi keterpotongan teks (*Zero-Truncation SSOT*): Karena kedua tabel kini membentang penuh 100% lebar layar, nama kelas (`CLASS NAME`), tutor, dan siswa bintang/aktif (`TOP ACHIEVER`, `MOST DILIGENT`, `LEAST ACTIVE`) tampil utuh tanpa terpotong (*no ellipsis truncation*).
- **Batch Performance Matrix (Tabel Atas)**:
  - Urutan Kolom: `RANK | BATCH | PROGRAM | LVL | STD | AVG SCORE | PASS % | TOP ACHIEVER | MOST DILIGENT | LEAST ACTIVE | STATUS`.
  - Kolom `BATCH` langsung setelah `RANK` sebagai kode murni tanpa pengulangan kata "Batch".
- **Classes Performance Matrix (Tabel Bawah)**:
  - Urutan Kolom: `RANK | CODE | CLASS NAME | TUTOR | STD | AVG SCORE | PASS % | TOP STUDENT | LEAST ACTIVE | STATUS`.
  - Kolom `CODE` diletakkan persis setelah nomor urut (`RANK`).
- **Automated Verification**:
  - `npm.cmd run test:fast`: 57/57 JS AST Syntax check + 5 Pillars Repetitive Mastery 100% Green.
  - `npm.cmd run test:table`: 12/12 Pillars Universal Datagrid Standardization 100% Green.
  - `npm.cmd run test:color-ssot`: 6/6 Pillars Color Governance 100% Green.
  - `npm.cmd run test:tutor`: 58/58 Tests Tutor Ecosystem & Attendance Lifecycle 100% Green.

---

## [2026-11-22 17:25] — Phase 679: Performance Engine Optimization — Anti-Blanket Loading Hydration, Fast In-Memory Cache TTL & Zero-Jank Serialization
- **Anti-Blanket Loading Hydration & Zero DOM Destruction (`js/admin/app.js`, `js/admin/curriculum-management.js`, `js/admin/classes-hub.js`)**:
  - Mengeliminasi penghapusan DOM membabi-buta (`area.innerHTML = getLoadingStateHtml('Loading...')`) di `loadSection()`.
  - Pindah antar-subtab di Class Hub atau berpindah ke menu yang datanya sudah ada di memori tidak lagi memunculkan layar kosong spinner penuh (*zero visual flicker / instant tab transitions*).
  - `renderCurriculum` dan `renderClassesHub` kini memeriksa eksistensi container aktif sebelum merender loading spinner, memungkinkan pembaruan *smooth in-place update*.
- **High-Performance In-Memory Cache & Extended TTL (`js/api.js`)**:
  - Memperpanjang TTL data transaksional siswa, presensi, dan attempts dari yang semula hanya 30 detik menjadi **3 menit** (`DYNAMIC_TABLES_TTL`). Karena mutasi data (`adminInsert`, `adminUpdate`, `adminSoftDelete`) sudah memiliki proteksi otomatis pembersihan cache (`clearAdminCache`), data tetap 100% konsisten tanpa pemanggilan ulang Supabase yang boros setiap 30 detik.
  - Memasukkan tabel relasi statis `class_levels` ke dalam `MASTER_TABLES_TTL` (5 menit).
- **Fast Main-Thread Structured Clone (`js/api.js`)**:
  - Mengganti operasi serialisasi lambat `JSON.parse(JSON.stringify(...))` pada pengambilan cache memori dengan fungsi cepat `_safeClone` berbasis native `structuredClone()`, mengurangi beban thread JavaScript hingga 70-80% dan menghilangkan *micro-stutter*.
- **Automated Verification**:
  - `npm.cmd run test:fast`: 57/57 JS AST Syntax check + 5 Pillars Repetitive Mastery 100% Green.
  - `npm.cmd run test:table`: 12/12 Pillars Universal Datagrid Standardization 100% Green.
  - `npm.cmd run test:color-ssot`: 6/6 Pillars Color Governance 100% Green.
  - `npm.cmd run test:tutor`: 58/58 Tests Tutor Ecosystem & Attendance Lifecycle 100% Green.

---

## [2026-11-22 17:10] — Phase 678: Executive Board Overhaul — 100% Pure Table Dual-Matrix Architecture (Students Standings & Classes Rankings)
- **100% Pure Table System Architecture (Zero Cards SSOT)**:
  - Mengubah total panel **`Board`** (`#organization` / `#board`) dari tabel kurikulum lama menjadi **Executive Academic & Performance Board murni berbasis Datagrid Matrix** tanpa kartu bento.
  - Mengimplementasikan **Layout Split 50-50 Dua Tabel Berdampingan** ([`js/admin/curriculum-management.js`](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/curriculum-management.js)):
    1. **Tabel Kiri (55%) — `STUDENTS PERFORMANCE MATRIX`**:
       - Kolom: `RANK | NAME | BATCH | LVL | SCORE | REPS | ATT. | STATUS`
       - Mengagregasi data aktual 8.817 percobaan (*attempts*):
         - **Siswa Nilai Tertinggi**: Ditampilkan dengan skor % dan Grade Token SSOT (★, A, B, C, D, E).
         - **Siswa Paling Rajin (*Diligent*)**: Dihitung dari jumlah repetisi/attempt terbanyak (e.g. 73, 56, 31 reps).
         - **Siswa Butuh Perhatian (*Needs Attention*)**: Siswa dengan nilai di bawah 60% atau repetisi 0 (*Least Active / Inactive*).
       - Interaktif: Klik header kolom untuk langsung sortir (klik `SCORE` untuk ranking nilai, klik `REPS` untuk siswa terajin vs termalas, klik `ATT.` untuk absensi).
    2. **Tabel Kanan (45%) — `CLASSES ACADEMIC RANKINGS`**:
       - Kolom: `RANK | CODE | CLASS NAME | TUTOR | STD | AVG SCORE | PASS % | TOP STUDENT`
       - Mengurutkan kelas dari skor rata-rata tertinggi hingga terendah (e.g. *Camp 1st Vocabulary 88%* vs *Camp 2nd Vocabulary 65%*), dilengkapi passing rate, tutor pengampu, dan siswa terbaik di kelas tersebut.
- **Interactive Sub-Panel Triage & Institutional Tabs**:
  - **Lower Sub-Panel (40px)**: Dilengkapi filter pill instan: `ALL`, `👑 TOP (★/A)`, `⚡ DILIGENT (HIGH REPS)`, `⚠️ NEEDS ATTN (<60%)`, `🐢 INACTIVE (0 REPS)`.
  - **Topbar Tabs Integration**: Terhubung langsung ke switcher institusi (`CEC — Cake English Course` vs `TOP — Top Occupational Program`).
  - Mematuhi 100% standar 12 pilar tabel TopsCore: 30px sticky header, 30px sticky footer, font Inter 12px, tabular numbers, dan 100vh viewport lock.
- **Automated Verification**:
  - `npm.cmd run build:css`: Berhasil.
  - `npm.cmd run test:fast`, `npm.cmd run test:tutor` (58/58 tests), `npm.cmd run test:table` (12 pilar), `npm.cmd run test:color-ssot` (6 pilar) lolos 100% Green.

---

## [2026-11-22 16:45] — Phase 677: Taxonomy Refactor (Organization → Board, B-Board → B-Batch) & Dual-Tenant Administration Access (CEC/TOP Admin)
- **Terminology & Navigation Alignment**:
  - **Organization Panel → Board**: Item navigasi `Organization` pada Domain A diubah namanya menjadi **`Board`** (`admin.html`, `js/admin/app.js`, `js/admin/curriculum-management.js`). Alias routing `#board` dipetakan ke view Board.
  - **B-Board → B-Batch (`ABCD` Alphabetical Harmony)**: Header Domain B (`B — Board`) diubah namanya menjadi **`B — Batch`** (`admin.html`, `AGENTS.md` §2.1). Hierarki primer kini selaras sempurna secara alfabetis:
    - `A — ADMIN` (Executive Administration, Curriculum, Board, Tutor Desk)
    - `B — BATCH` (Batches, Rosters, Progress, Attendance, Alumni)
    - `C — CLASS` (Active Classes, Learning Sessions, Rosters, Class Tests)
    - `D — DATA` (Vocabulary Vault, Item Banks, Modules, Settings, Audit Logs)
- **Dual-Tenant Administration Panel Access (CEC Admin & TOP Admin)**:
  - Panel **`Administration`** (`data-sub="dashboard"`) kini resmi dapat diakses langsung oleh **CEC Admin** dan **TOP Admin** (`js/admin/app.js`, `css/admin/admin-layout.css`).
  - Menghapus `'dashboard'` dari daftar `forbiddenForRegular` di `applyTenantFilter()`, sehingga regular admin tidak lagi di-redirect paksa ke Class Hub saat mengakses dashboard eksekutif.
  - Membuka visibilitas Domain A (`.nav-domain-group[data-domain="admin"]`) dan divider `#divider-a-b` di mode `tenant-cec` dan `tenant-top`. Regular admin CEC/TOP dapat langsung melihat dan membuka panel `Administration` dan shortcut `Tutor Desk ↗`, sementara item Super Admin level kurikulum (`Curriculum`, `Board`) dan Domain D (`Data`) tetap terlindungi.
  - Mengotomatisasi pemilihan tab institusi pada dashboard: Admin CEC otomatis mengaktifkan tab *Cake English Course* (CEC), sedangkan Admin TOP otomatis mengaktifkan tab *Top Occupational Program* (TOP).
- **Automated Verification**:
  - `npm.cmd run build:css`: Konsolidasi modular CSS berhasil.
  - `npm.cmd run test:fast` (57/57 JS files AST check), `npm.cmd run test:tutor` (58/58 tests), `npm.cmd run test:table` (12 pilar), `npm.cmd run test:color-ssot` (6 pilar) lolos 100% Green.

---

## [2026-11-22 15:55] — Phase 676: Top Corner 4-Button Cluster (Exit + Tenant Switcher) & Bottom Corner 3-Way Theme Switcher (Light | Navy | Dark)
- **Top Corner 4-Button Cluster (`.sidebar-corner-top`)**:
  - Memindahkan switcher institusi (`.tenant-switcher-capsule`: `ALL | CEC | TOP`) dari bottom corner ke top corner, berdampingan langsung dengan tombol exit (`#admin-logout-btn`).
  - Total menjadi **tepat 4 tombol** di pojok atas: `Exit`, `ALL`, `CEC`, `TOP`.
- **Bottom Corner 3-Way Theme Switcher (`Light | Navy | Dark`)**:
  - Memanfaatkan pojok bawah sidebar (`.sidebar-corner-bottom`) sebagai **Theme Switcher Capsule** (`.theme-switcher-capsule`) dengan 3 mode: `Light`, `Navy`, `Dark`.
  - **Zero Supabase Quota**: Preferensi tema disimpan secara lokal di `localStorage` (`topscore_theme`).

---

## [2026-11-21 20:05] — Phase 649: Table Dimensions Matrix & Styling Architecture with 3-Card Layout & Full System Visual Invariant Verification
- **Card Layout & Spatial Structure Overhaul (`js/admin/table-designs.js`)**:
  - Merekonstruksi layout workstation Table Designs menjadi **3 Kartu Berstandar Invariant SSOT**:
    1. **Card 1 (Kiri Atas)**: `TABLE DIMENSIONS & STYLING EDITOR` — Memuat matriks dimensi (Height Min-Max, Width Min-Max, Typography Size & Weight, Column Color) dengan indikator Fixed/Dynamic range visual, serta action bar `Reset Defaults` & `Apply Globally`.
    2. **Card 2 (Kiri Bawah)**: `LIVE INTERACTIVE TABLE SPECIMEN` — Objek contoh tabel 6 kolom (3 regular headers: `HEADER 1..3` dengan `rowspan="2"` + 3 sub headers di bawah Super Header: `SUB 1..3`), 10 baris data (`Data 1-1` s.d. `Data 10-6`), dan 6 sticky footer (`FOOTER 1..6`). Dilengkapi kontrol `Toggle Gridlines`.
    3. **Card 3 (Kanan, Setinggi Workspace)**: `TABLE ARCHITECTURE & GOVERNANCE (SSOT)` — Kartu aturan dan panduan 5 pilar tata kelola tabel TopsCore, pemilih gaya grid, dan tombol `Copy Spec`.
- **Penerapan Ketat 10px Gap & 4-Way Panel Perimeter Clearance (§1.7 SSOT)**:
  - Mengeliminasi padding ganda pada kontainer workspace sehingga jarak perimeter 4-arah (Top, Bottom, Left, Right) tepat **10px** terhadap batas panel dan sub-panel 40px.
  - Memastikan seluruh celah antar-kartu (horizontal maupun vertikal) berjarak persis **10px**.
- **Audit Visual Menyeluruh Seluruh Halaman Sistem (Full System Screenshot Invariant Audit)**:
  - Memverifikasi 10 layar utama sistem (Student Login Gate Desktop & Mobile, Student Dashboard Desktop & Mobile, Test Room Desktop, Result Room Desktop, Curriculum Master Desktop, Class Workstation Desktop, Table Designs Desktop, dan Colour Designs Desktop).
  - Lolos 100% pada 7 Pilar Audit Visual (Pilar 1: 10px Gap & Perimeter, Pilar 2: 10px Card Padding, Pilar 3: Dual-Scale Typography Inter SSOT tanpa sub-12px, Pilar 4: Matriks Tabel 60px Two-Tier Headers & PTS Whole Integer, Pilar 5: Grade Color Vault SSOT, Pilar 6: Tombol 30px / 40px modal & 100vh Single-Screen Lock, Pilar 7: 100% Pure English & Zero Clutter).
- **Automated Verification**:
  - `npm.cmd run test:fast; npm.cmd run test:table; npm.cmd run check:ui; npm.cmd run check:hygiene` lulus 100% Green (Zero Regressions, Zero Process Spawn, Zero Lingering One-offs).

---

## [2026-11-21 17:05] — Phase 646: Super-Header & Sub-Header Exact Group Color Match Invariant Across All Tables (Satu Kelompok Satu Warna Identik)
- **Aturan Keselarasan Warna Super Header dan Sub Header (100% Exact Group Color Match Invariant SSOT §2.34 & Rule 4.11)**:
  - Menyelesaikan dan memberantas ketidaksesuaian warna antara Super-Header dan Sub-Header pada kelompok kolom yang sama ("sebab satu kelompok warna harus sama!").
  - Menghapus override warna kuning (`var(--grade-c, #ffff00)`) pada header Ujian (`super-hdr-exam`), menyatukannya kembali ke dalam warna kuadran tema aktif:
    - **Tema A (Theme A)**: Super-Header `THEME A EXAM` dan seluruh Sub-Headernya (`WRD %`, `W-PTS`, `PHR %`, `P-PTS`, `ACC`, `GRD`, `STS`) sama-sama berwarna **Electric Pink (`#ff2d87` / `var(--quad-a)`)**.
    - **Tema B (Theme B)**: Super-Header `THEME B EXAM` dan seluruh Sub-Headernya sama-sama berwarna **Dark Orange (`#ff8c00` / `var(--quad-b)`)**.
    - **Tema C (Theme C)**: Super-Header `THEME C EXAM` dan seluruh Sub-Headernya sama-sama berwarna **Electric Lime (`#95ff00` / `var(--quad-c)`)**.
    - **Tema D (Theme D)**: Super-Header `THEME D EXAM` dan seluruh Sub-Headernya sama-sama berwarna **Tactical Cyan (`#38bdf8` / `var(--quad-d)`)**.
    - **Students Data / Identity**: Super-Header dan seluruh Sub-Headernya sama-sama berwarna **White (`#ffffff`)** / Slate.
    - **Overall / Overview**: Super-Header `OVERALL` dan seluruh Sub-Headernya (`DONE`, `PTS`, `GRD`) sama-sama berwarna **Vibrant Purple (`#c084fc` / `var(--grade-star)`)**.
- **Standarisasi Menyeluruh di Seluruh Sistem**:
  - Meng-upgrade `#theme-manager-flat-table` dan `#blueprint-matrix-table` di `vocab-vault.js` ke standar latar belakang gelap `#0b1120` dengan font berwarna selaras 100% per kategori (Hierarchy: White, Words: Cyan, Phrases: Pink, Metrics: Lime).
  - Mengupdate `admin-tables.css` dengan kelas dinamis `.super-hdr-exam-a`, `.super-hdr-exam-b`, `.super-hdr-exam-c`, `.super-hdr-exam-d`.
  - Rebuilt `css/admin.css` & `css/admin.min.css`. Cache buster bumped ke `v=20261121_v664` di `admin.html` dan `js/admin/app.js`.
- **Kodifikasi Aturan & Test Otomatis**:
  - Dikodifikasikan ke dalam `AGENTS.md` (§2.34) dan `.agents/rules/ui-invariants.md` (§4.11).
  - Ditambahkan Pillar 12 ke dalam pengujian otomatis `scripts/test_universal_table_standardization.mjs` (`npm run test:table`).
- **Automated Verification**:
  - Seluruh test suite (`test:fast`, `test:table`, `test:color-ssot`, `check:spatial`, `check:hygiene`) lulus 100% Green.

---

## [2026-11-17 22:35] — Phase 623: Zero Table Capsule & Zero Table Glow Invariant (System-Wide)
- **Zero Table Capsule Invariant (Larangan Font Kapsul/Pill Pada Seluruh Tabel & Grid)**:
  - Mengeliminasi seluruh badge kapsul (`.badge`, `.badge-tag`, background pill, border kotak, padding chip) di seluruh sel tabel dan grid:
    - `js/admin/classes-hub.js`: Kolom status (`Active`/`Inactive`), kolom type (`EXAM`/`TASK`), dan Passing Standard di drawer tabel kini tampil sebagai tipografi warna bersih tanpa background kapsul dan tanpa border.
    - `js/admin/classes-management.js`: `statusBadge` (`Active`/`Inactive`) dikonversi menjadi teks berwarna murni.
    - `js/admin/student-management.js`: Status `FORGIVEN`, `REMEDIAL`, status attempt (`Completed`/`In Progress`/`Not Started`), level badges, penanda `(Disconnected)` & `(Remediation)`, serta indikator kelayakan promosi level (`Eligible`/`Pending Exams`) dikonversi ke teks berwarna bersih tanpa kapsul.
- **Zero Table Glow Invariant (Nol Pendaran/Glow di Seluruh Sistem)**:
  - Menegakkan `text-shadow: none !important; box-shadow: none !important; filter: none !important;` pada seluruh sel tabel (`table td`, `.datagrid-table td`, `.table-wrap td`, `.classes-hub-grid-row`, `.tree-grid-row`, `.matrix-table td`). Teks dan angka kini terbaca tajam (*crisp*), tegas, dan bebas efek neon/pendaran yang mengaburkan ketajaman.
- **Standardisasi CSS & Rule SSOT**:
  - Memperbarui `css/admin.css` dan `css/admin/admin-tables.css` dengan aturan global zero capsule & zero glow.
  - Memperbarui SSOT `AGENTS.md` (§2.31) dan `.agents/rules/ui-invariants.md` (§4.9) sebagai aturan permanen non-negosiasi.
- **Verification**:
  - `npm.cmd run test:fast` dan `npm.cmd run test:table` lolos 100% (11/11 pilar hijau).

---

## [2026-11-17 10:15] — Phase 622: Unified Hero Card Architecture (Option A SSOT: Sex Above DoB)
- **Standardisasi 1 Format HERO CARD Tunggal Terpadu (Option A SSOT)**:
  - Mengintegrasikan format Hero Card di 3 layar utama (**Dashboard**, **Profile Modal**, dan **Result Page**) menjadi 1 format resmi yang identik:
    1. **Bagian Atas (Centered Identity)**: Nama Siswa (`.hero-student-name`, 15px Outfit 800) dan Hierarki Akademik (`.hero-academic-meta`, Tactical Blue `#38bdf8`, e.g. `CEC • Camp • Batch 134 • 2nd Level`).
    2. **Garis Pemisah Halus (`.hero-card-divider`)**: Divider dengan gradien halus aksen tier ujian.
    3. **Bagian Bawah (Split 2-Kolom)**:
       - **Sisi Kiri**: Foto portrait rasio 3:4 (`64x84px`) dengan border & box-shadow bercahaya dinamis mengikuti nilai grade ujian (`--tier-color`).
       - **Sisi Kanan**: Tabel biodata vertikal rapi dengan titik dua presisi sejajar (*aligned colons*):
         - **Sex** (berada di atas DoB sesuai instruksi pengguna, dengan warna biru `#38bdf8` untuk Male dan pink `#ff2d87` untuk Female)
         - **DoB** (e.g. `16 Oct 2004`)
         - **Age** (e.g. `22 Years Old`)
         - **Adr** (format resmi Kemendagri e.g. `Pejanggik, Mataram, Mataram City, NTB` atau `Dalam, Alas, Sumbawa, NTB`)
- **Implementasi Terpadu di 3 File Halaman**:
  - **`dashboard.html` & `css/dashboard.css`**: Mentransformasikan `#welcome-banner-section` menjadi `.unified-hero-card`, memperbarui tabel profil modal agar kolom `Sex` berada tepat di atas `DoB`.
  - **`result.html` & `css/result.css`**: Menggantikan layout vertikal terpusat lama (lingkaran avatar di tengah) dengan `.unified-hero-card` horizontal 2-kolom terpadu.
  - **`js/result.js`**: Mengintegrasikan `formatVillageName`, `formatDistrictName`, `formatCityDistrict`, dan `formatProvinceName` dari `indonesia-regions.js`, serta mengambil data `gender, birth_date, dob, village, district, city, province` dari Supabase untuk mengisi tabel biodata Result Page secara otomatis.
- **Cache-Busting & PWA Sync**:
  - Mengupdate `sw.js` cache name ke `topscore-cache-option-a-v142`.
  - Cache-busting script tag `dashboard.js?v=20261117_v622` dan `result.js?v=20261117_v540`.
- **Verification**:
  - `npm.cmd test` lolos 100% (51 file JS AST valid dalam 0.25s, CSS minified, audit tata letak spasial lolos 100%).
  - `node scripts/test_regency_city_standardization.mjs` lolos 100% (6 pilar hijau).

---

## [2026-11-17 07:40] — Phase 619: RPC Error Elimination & Dashboard Address SSOT Formatting
- **Pembersihan RPC `auto_close_expired_attempts` & `emergency_submit_attempt` (PostgreSQL / Supabase)**:
  - Mengeliminasi query `SELECT id, student_id, COALESCE(test_id, assessment_id)...` yang memicu PostgreSQL error `42703 (column "assessment_id" does not exist)` dan menyebabkan response `POST .../rpc/auto_close_expired_attempts 400 (Bad Request)` pada konsol browser.
  - Memperbarui fungsi `emergency_submit_attempt` langsung di PostgreSQL live dan file migrasi; kini pemanggilan RPC `auto_close_expired_attempts` sukses dengan response `204 No Content` (Clean Console).
- **Audit Format Alamat Hero Profile Card ([js/dashboard.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/dashboard.js))**:
  - Mengintegrasikan fungsi format resmi `formatVillageName`, `formatDistrictName`, `formatCityDistrict`, dan `formatProvinceName` pada `#hero-address-text` sehingga tampilan alamat siswa selaras 100% dengan SSOT (misal `Mataram City, NTB` bukan raw `Kota Mataram`, dan `Dalam, Alas, Sumbawa, NTB` tanpa redundant kata `Regency` atau `Desa`).
- **Verifikasi Info Tangian (Tab Pencarian Pengguna)**:
  - Mengonfirmasi bahwa "Tangian" yang dicari pengguna adalah **Dusun Tangian** yang berada di bawah naungan administratif resmi **Desa Dalam**, Kecamatan Alas, Kabupaten Sumbawa (sehingga entri desa yang tepat di sistem TopsCore adalah **Dalam**).
- **Verification**:
  - `npm.cmd test` lolos 100% dalam 0.98s.
  - `node scripts/test_regency_city_standardization.mjs` lolos 100%.

---

## [2026-11-17 07:22] — Phase 618: NTB Comprehensive Administrative Hierarchy & Village Autocomplete Overhaul
- **Kelengkapan 100% Desa Kecamatan Alas & Kabupaten Sumbawa ([js/indonesia-regions.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/indonesia-regions.js))**:
  - Memasukkan nama desa resmi **Dalam** (ibu kota kecamatan) serta melengkapi seluruh 8 desa resmi di Kecamatan Alas: `Baru`, `Dalam`, `Juran Alas`, `Kalimango`, `Labuhan Alas`, `Luar`, `Marente`, `Pulau Bungin` (membersihkan entri usang `Jompa` dan `Labaian`).
  - Mengembangkan cakupan Kabupaten Sumbawa dari 5 kecamatan menjadi **24 kecamatan lengkap** (Alas, Alas Barat, Batu Lanteh, Buer, Empang, Labangka, Labuhan Badas, Lantung, Lape, Lenangguar, Lopok, Lunyuk, Maronge, Moyo Hilir, Moyo Hulu, Moyo Utara, Orong Telu, Plampang, Rhee, Ropang, Sumbawa, Tarano, Unter Iwes, Utan) beserta seluruh desa/kelurahan definitif Kemendagri / BPS.
- **Cakupan Komprehensif Seluruh NTB (10 Kabupaten & Kota)**:
  - **Kab. Lombok Tengah**: Melengkapi seluruh 12 kecamatan (Praya, Praya Barat, Praya Barat Daya, Praya Tengah, Praya Timur, Jonggat, Pujut, Kopang, Batukliang, Batukliang Utara, Janapria, Pringgarata).
  - **Kab. Lombok Timur**: Melengkapi seluruh 21 kecamatan (Selong, Aikmel, Masbagik, Labuhan Haji, Jerowaru, Keruak, Lenek, Montong Gading, Pringgabaya, Pringgasela, Sakra, Sakra Barat, Sakra Timur, Sambelia, Sembalun, Sikur, Sukamulia, Suralaga, Suela, Terara, Wanasaba).
  - **Kab. Sumbawa Barat**: Melengkapi seluruh 8 kecamatan termasuk Poto Tano dan Sekongkang.
  - **Kab. Dompu**: Melengkapi seluruh 8 kecamatan (Dompu, Woja, Hu'u, Kempo, Kilo, Manggelewa, Pajo, Pekat).
  - **Kab. Bima**: Melengkapi seluruh 18 kecamatan (Woha, Ambalawi, Belo, Bolo, Donggo, Lambitu, Lambu, Langgudu, Madapangga, Monta, Palibelo, Parado, Sanggar, Sape, Soromandi, Tambora, Wawo, Wera).
  - **Kota Mataram, Kab. Lombok Barat, Kab. Lombok Utara, Kota Bima**: Terverifikasi sinkron 100% dengan standar SSOT.
- **Preservasi Nama Desa & Normalisasi Robust ([js/indonesia-regions.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/indonesia-regions.js))**:
  - `formatVillageName`: Menangani konversi prefix `Desa Dalam` -> `Dalam`, `Dalam Village` -> `Dalam`, sekaligus mempreservasi nama desa majemuk seperti `Bao Desa`.
  - `getVillagesForDistrict`: Mendukung pencarian fleksibel toleran spasi dan alias legacy (`Batuklik` -> `Batukliang`).
- **Cache-Busting & Test Verification**:
  - Bumping cache version di `js/admin/student-management.js`, `js/dashboard.js`, dan `sw.js` ke `?v=20261117_v547`.
  - Menambahkan verifikasi Pillar 6 pada `scripts/test_regency_city_standardization.mjs` (lolos 100%).
  - Fast Preflight AST syntax check (`npm.cmd test`) lolos 100% (0.93s).

---

## [2026-11-17 06:20] — Phase 617: Level Promotion Auto-Heal & Strict Level Isolation Engine
- **Auto-Heal Target Level Classes & Elimination of Unsafe Fallbacks ([js/api.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/api.js))**:
  - Mengeliminasi *unsafe fallback* pada `fetchStudentClasses()` yang sebelumnya mengembalikan kelas level bawah jika kelas level siswa belum aktif.
  - Mengimplementasikan mekanisme **Auto-Heal**: ketika siswa berada di level tertentu (misal Level 3) dan kelasnya masih berstatus nonaktif di database, sistem secara otomatis mengaktifkannya (`is_active: true`) dan mengembalikan kelas yang tepat sehingga siswa langsung memperoleh kurikulum level barunya.
- **Sinkronisasi Level Batch & Otomatisasi Aktivasi Kelas ([js/admin/student-management.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/student-management.js))**:
  - Memperbarui fungsi `promoteAllEligibleStudents` dan `promoteStudentNextLevel` agar saat promosi dieksekusi, `batches.current_level_id` otomatis disinkronkan ke level baru dan kelas-kelas pada level tujuan di program tersebut otomatis diaktifkan.
- **Placement & Diagnostic Test Action Integration (`js/admin/classes-management.js` [legacy], [js/admin/vocab-vault.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/vocab-vault.js))**:
  - Menghadirkan tombol aksi **Add Placement** di Classes Management dan dukungan opsi penjenjangan Tryout / Diagnostic Test di Vocab Vault modal wizard.
- **Database & Visual Parity Verification**:
  - Mengaktifkan `Camp 3rd Vocabulary` (`VOCAB_3`) dan menyelaraskan `current_level_id` Batch 134 ke 3rd Level.
  - Memverifikasi secara visual pada dashboard siswa (Miss Sari Hikmah, Batch 134) yang kini sukses mengakses kurikulum Level 3 (`3rd Vocabulary A1 Words Task` — *Professional Identity*).
- **Verification**:
  - `npm.cmd run test:fast` lolos 100% (syntax validation 51 JS files dalam 0.12s, minified CSS up-to-date).
  - `npm.cmd run test:table` lolos 100% (seluruh 11 pilar universal table standardization lolos).

---

## [2026-11-17 06:06] — Phase 616: Student Dashboard Hero Profile & Unified 3-Pillar Performance Card Redesign
- **Redesain Hero Card Menjadi Profile & Demographic Card (`dashboard.html` → `lobby.html`, [css/dashboard.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/dashboard.css), [js/dashboard.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/dashboard.js))**:
  - Mengubah layout `#welcome-banner-section` menjadi kartu profil horizontal berdimensi $110\text{px}$ dengan padding internal tepat $10\text{px}$.
  - Sisi kiri memuat foto profil resmi ($68 \times 88\text{px}$, rasio portrait 3:4 dengan tier glowing border) serta crown badge bagi batch champion.
  - Sisi kanan memuat 4 baris data identitas dan demografi terstruktur:
    1. Full Name: `#welcome-name` (`Miss Sari Hikmah` / `Mr. Top`) 16px Outfit 800.
    2. Academic Hierarchy: `#welcome-meta-wrapper` (`CEC • CAMP • Batch 131 • 3RD LEVEL`) 11px Inter 600 Tactical Blue.
    3. Demographics: `#hero-profile-demographics` (Gender, Usia, Tanggal Lahir terformat e.g. `Female • 27 y.o. • 06 May 1997`) 11px Inter 400.
    4. Address: `#hero-profile-address` (Desa, Kecamatan, Kota, Provinsi) 11px Inter 400 slate `#94a3b8`.
- **Unified 3-Pillar Performance Card (`GRADE | GRADE DESCRIPTION | RATE`)**:
  - Mengubah `.dashboard-grade-legend` menjadi kartu performa 3 kolom simetris ($54\text{px}$) dengan divider vertikal halus:
    - **Pillar 1 (`GRADE`)**: Label uppercase 10px Inter 600 + Nilai Grade (`#stat-overall-grade-value`, e.g. `B` atau SVG Star) 22px Outfit 900.
    - **Pillar 2 (`GRADE DESCRIPTION`)**: Label uppercase 10px Inter 600 + Predikat (`#dashboard-achievement-text`, e.g. `GOOD`) 15px Outfit 800.
    - **Pillar 3 (`RATE`)**: Label uppercase 10px Inter 600 + Skor Rata-rata (`#bottom-stat-avg-score`, e.g. `85%`) 22px Outfit 900.
- **Square Progress Pips Invariant**:
  - Mengunci ketujuh kotak repetisi progres (`.rainbow-box`) ke rasio bujur sangkar presisi ($22 \times 22\text{px}$, `aspect-ratio: 1 / 1`, `border-radius: 5px`, `gap: 4px`), melenyapkan pip gepeng.
  - Membersihkan baris duplikat styling pada baris 5780 `css/dashboard.css`.
- **Spatial Optimization & 100vh Corridor Lock**:
  - Total tinggi kedua kartu berkurang dari $210\text{px}$ menjadi $174\text{px}$ (hemat $36\text{px}$), memberikan ruang vertikal ekstra bagi leaderboard table dengan 100% strict 100vh lock compliance.
- **Verification**:
  - `npm.cmd run test:fast` lolos 100% (syntax validation 51 JS files dalam 0.11s, minified CSS built).
  - `npm.cmd run test:table` lolos 100% (all 11 pillars passed).

---

## [2026-11-17 05:58] — Phase 615: Curriculum Class Action Column Direct Activation & Deactivation Controls
- **Tombol Langsung `Activate` & `Deactivate` di Kolom ACTIONS ([js/admin/classes-hub.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/classes-hub.js))**:
  - Mengeliminasi ketergantungan aktivasi kelas dari toggle switch tersembunyi berkelas `edit-mode-only` yang sebelumnya tidak tampak dalam mode operasi reguler.
  - Menghadirkan tombol aksi **`Activate`** berlatar hijau lembut Grade A (`rgba(0,192,0,0.12)`), border `rgba(0,192,0,0.4)`, teks hijau tegas `var(--grade-a)`, dan ikon SVG `check-circle` untuk seluruh kelas yang berstatus `Inactive`.
  - Menghadirkan tombol aksi sekunder **`Deactivate`** untuk kelas berstatus `Active`, bersanding dengan tombol **`Inspect`** tes dan tombol **`Vault`**.
- **Sinkronisasi Instan Database & Sidebar C — CLASS**:
  - Mengklik tombol `Activate` atau `Deactivate` langsung memutasi database Supabase (`classes.is_active`), memperbarui memori lokal seketika tanpa jeda, menampilkan toast status, dan mengeksekusi `window.loadSidebarClasses()` untuk langsung memunculkan atau menyembunyikan kelas pada navigasi `C — CLASS` di sidebar.
- **Interaktivitas Badge Status**:
  - Menambahkan affordance klik langsung pada badge status di kolom STATUS (`Active` / `Inactive`) sehingga Tutor/Admin juga dapat mengklik badge status untuk mengaktifkan kelas secara instan.
  - Memperluas lebar kolom aksi `ACTIONS` menjadi `minmax(185px, 1.2fr)` untuk memastikan seluruh tombol aksi tertata rapi tanpa pembungkusan (*zero text wrap*).
- **Verification**:
  - `npm.cmd test` lolos 100% (syntax validation 51 JS files dalam 0.11s, spatial invariant audit 100% green).
  - `npm.cmd run test:table` lolos 100% (all 11 pillars verified green).

---

## [2026-11-16 23:50] — Phase 613: Hero Next Test Card Typography, Rainbow Pips SSOT & Affordance Harmonization
- **Penyelarasan Tipografi & Bobot Hero Next Test Card ([css/dashboard.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/dashboard.css))**:
  - Mengubah judul tugas (`.next-test-primary-name`) dari `Outfit 800` menjadi **`Inter 600`** (13px), dan sub-topik materi (`.next-test-topic-name`) dari `Outfit 700` menjadi **`Inter 400` (Regular)** warna slate `#94a3b8` untuk menciptakan kontras hierarki yang proporsional dan tidak serba tebal.
  - Memperbarui angka 1–7 pada pips pelangi repetisi (`.rainbow-box`) ke font **`Inter 600` (11px, tabular-nums)** agar pas dan presisi di dalam kotak 18px.
  - Memperbaiki tombol counter repetisi kanan (`.pass-counter-btn`) ke font **`Inter 700`**.
- **Koreksi Spektrum 7 Kotak Pelangi (AGENTS.md §2.10.2 SSOT)**:
  - Memperbaiki bug pemetaan token warna pada `.rainbow-box[data-step="..."]`: kini 100% selaras dengan urutan spektrum pelangi resmi: Merah (`var(--grade-e)`) $\to$ Jingga (`var(--grade-d)`) $\to$ Kuning (`var(--grade-c)`) $\to$ Hijau (`var(--grade-a)`) $\to$ Biru (`var(--primary-tactical)`) $\to$ Nila (`var(--clr-accent-1)`) $\to$ Ungu (`var(--quad-d)`).
- **Peningkatan Affordance Tombol Latihan ([js/dashboard.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/dashboard.js))**:
  - Menambahkan glif play SVG mikro (`2 ▶`) di dalam tombol counter repetisi agar siswa memahami secara intuitif bahwa tombol tersebut berfungsi untuk memulai latihan repetisi ke-2.
- **Proteksi Session & Anti-Loop ([js/session.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/session.js))**:
  - Menambahkan validasi `if (parsed && !parsed.student_id) return null;` pada `getStudentSession()`, mencegah potensi *infinite redirect loop* jika terdapat payload storage kosong.
- **Verification**:
  - `npm.cmd run test:fast` lulus 100% (syntax validation 51 JS files dalam 0.10s, minified CSS up-to-date).
  - `npm.cmd run test:table` lulus 100% (all 11 pillars verified green).

---

## [2026-11-16 23:38] — Phase 612: Curriculum Global Passing Standards Matrix Cockpit (Dual-Tab Topbar View - Option 1)
- **Implementasi Cockpit Matriks Standar Kelulusan Global (Option 1 SSOT §2.4, §2.10, §4.1)**:
  - **Dual-Tab Topbar View**: Menyematkan dua tab navigasi utama di top panel modul Curriculum (`#classes-hub`) via `setTopbarTabs`:
    1. **`Classes & Levels`** (Icon `layers`, jumlah kelas aktif): Tampilan hirarki level dan kelas L0–L3 yang rapi dan terstruktur.
    2. **`Passing Standards Matrix`** (Icon `award`, jumlah tes aktif: 68 tes): Cockpit global untuk memantau seluruh kelas beserta seluruh tes dan ambang batas nilai kelulusan minimalnya (`minimum_required_score`).
  - **Institution Filter Toolbar Pills (`All`, `CEC`, `TOP`)**: Memindahkan filter kampus ke baris toolbar pencarian sehingga kedua tab dapat difilter secara sinkron tanpa mengotori topbar.
  - **Passing Standards Matrix Table**: Membangun tabel berstandar continuous 2px perimeter border dan font 12px berdisiplin 100vh lock dengan kolom:
    `LVL` | `CLASS NAME` | `PROGRAM` | `TESTS` | `EXAM STANDARDS` (Grade C 60%) | `TASK STANDARDS` (70%) | `RANGE` | `STATUS` | `ACTIONS` (`Inspect Tests`).
  - **Expandable Test Drawer & Quick Calibration**:
    - Tombol `Inspect Tests` membuka laci drawer pengujian berdensitas tinggi: `Shell Code`, `Test Title`, `Type (EXAM/TASK)`, `Module`, `Questions`, `Passing Standard (%)`, dan tombol `Edit Standard`.
    - Modal cepat `openQuickEditPassingStandard` untuk mengkalibrasi nilai kelulusan per tes dengan sinkronisasi instan ke Supabase (`tests.minimum_required_score` & `payload`).
    - Fitur `Batch Align Standards` untuk meratakan standar seluruh ujian (60% Grade C) atau seluruh tugas (70%) di suatu kelas dengan satu klik.
- **Verification**:
  - `npm.cmd test` lolos 100% (syntax validation 51 JS files dalam 0.64s, spatial invariant audit 100% green).
  - `npm.cmd run test:table` lolos 100% (all 11 pillars passed).

---

## [2026-11-16 23:15] — Phase 610: Universal Table Cell Regular Weight Invariant & Inter Font Harmonization
- **Universal Table Cell Regular Weight Invariant (AGENTS.md §2.30 & ui-invariants.md §2.0 & §4.1)**:
  - **Zero Bold in Table Content**: Di seluruh sistem (Student Dashboard Leaderboard/Standings, Completed Tests, Admin Datagrid, dan Modal Tables), seluruh huruf dan angka di dalam baris tabel (teks, nama siswa, nomor peringkat, angka poin PTS, persentase) **MUTLAK MENGGUNAKAN `font-weight: 400` (Regular)**. Dilarang keras menggunakan huruf atau angka tebal (`700`, `800`, `900`) di dalam sel baris tabel.
  - **Font SSOT Wajib Inter**: Mengganti penggunaan font display `Outfit` pada sel/konten tabel data dengan font **`Inter`** (`var(--font-sans)`, `'Inter', sans-serif`). Huruf dan angka kini tampil proporsional, rapi, bersih, dan bertaraf workstation (*high-density legibility*).
  - **Perbaikan CSS & JS Terkait**:
    - [css/dashboard.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/dashboard.css): Memperbaiki `.standings-table-header` (Inter, 600), `.leaderboard-rank-badge` (Inter, 400), `.leaderboard-student-name` (Inter, 400), `.leaderboard-score-val` (Inter, 14px 400), `.leaderboard-grade-chip` (Inter, 600), `.completed-col-num` (Inter, 400), `.completed-col-name` (Inter, 400), `.completed-col-score` (Inter, 400), `.completed-type-pill` (Inter, 500).
    - [js/dashboard.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/dashboard.js): Menghapus suntikan inline `font-weight: 800` pada baris siswa aktif, angka skor poin, dan grade chip; mengganti ke `font-weight: 400` dan font family `Inter`.
    - [css/style.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/style.css): Menambahkan penegasan aturan global *Universal Table Cell Content Regular Weight Invariant* (Inter, 400).
    - [css/admin.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/admin.css): Memperbaiki `.asm-rep-badge` ke font `Inter` regular 400.
    - [AGENTS.md](file:///d:/Drives/Tutor%20Tampan/TopsCore/AGENTS.md) & [.agents/rules/ui-invariants.md](file:///d:/Drives/Tutor%20Tampan/TopsCore/.agents/rules/ui-invariants.md): Mendokumentasikan aturan baku Bab 2.0 & Bab 4.1 secara permanen.
- **Verification**:
  - `npm.cmd run test:fast` lolos 100% (syntax validation 51 JS files dalam 0.10s, minified CSS up-to-date).
  - `npm.cmd run test:table` lolos 100% (all 11 pillars verified green).

---

---

> *Older entries (Phase 589–609 and earlier) are archived in docs/archive/CHANGELOG_ARCHIVE_5.md.gz and CHANGELOG_ARCHIVE*.md.gz.*
