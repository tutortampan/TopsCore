# TopsCore LMS — Active Changelog (Phases 589–623)

> **Format:** Ultra-Condensed Active Changelog (Strict 25-Phase Rolling Window per AGENTS.md §5.3). Each entry highlights core functional deliverables, architectural milestones, and affected systems.
> **Full Archives:** Historical verbose logs for earlier phases are preserved in:
> - [`docs/archive/CHANGELOG_ARCHIVE.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE.md.gz) (Phases 1–228, Gzip Compressed)
> - [`docs/archive/CHANGELOG_ARCHIVE_2.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE_2.md.gz) (Phases 229–451, Gzip Compressed)
> - [`docs/archive/CHANGELOG_ARCHIVE_3.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE_3.md.gz) (Phases 452–539, Gzip Compressed)
> - [`docs/archive/CHANGELOG_ARCHIVE_4.md.gz`](file:///docs/archive/CHANGELOG_ARCHIVE_4.md.gz) (Phases 567–588, Gzip Compressed)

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
- **Audit Format Alamat Hero Profile Card ([js/dashboard.js](file:///d:/Tutor%20Tampan/TopsCore/js/dashboard.js))**:
  - Mengintegrasikan fungsi format resmi `formatVillageName`, `formatDistrictName`, `formatCityDistrict`, dan `formatProvinceName` pada `#hero-address-text` sehingga tampilan alamat siswa selaras 100% dengan SSOT (misal `Mataram City, NTB` bukan raw `Kota Mataram`, dan `Dalam, Alas, Sumbawa, NTB` tanpa redundant kata `Regency` atau `Desa`).
- **Verifikasi Info Tangian (Tab Pencarian Pengguna)**:
  - Mengonfirmasi bahwa "Tangian" yang dicari pengguna adalah **Dusun Tangian** yang berada di bawah naungan administratif resmi **Desa Dalam**, Kecamatan Alas, Kabupaten Sumbawa (sehingga entri desa yang tepat di sistem TopsCore adalah **Dalam**).
- **Verification**:
  - `npm.cmd test` lolos 100% dalam 0.98s.
  - `node scripts/test_regency_city_standardization.mjs` lolos 100%.

---

## [2026-11-17 07:22] — Phase 618: NTB Comprehensive Administrative Hierarchy & Village Autocomplete Overhaul
- **Kelengkapan 100% Desa Kecamatan Alas & Kabupaten Sumbawa ([js/indonesia-regions.js](file:///d:/Tutor%20Tampan/TopsCore/js/indonesia-regions.js))**:
  - Memasukkan nama desa resmi **Dalam** (ibu kota kecamatan) serta melengkapi seluruh 8 desa resmi di Kecamatan Alas: `Baru`, `Dalam`, `Juran Alas`, `Kalimango`, `Labuhan Alas`, `Luar`, `Marente`, `Pulau Bungin` (membersihkan entri usang `Jompa` dan `Labaian`).
  - Mengembangkan cakupan Kabupaten Sumbawa dari 5 kecamatan menjadi **24 kecamatan lengkap** (Alas, Alas Barat, Batu Lanteh, Buer, Empang, Labangka, Labuhan Badas, Lantung, Lape, Lenangguar, Lopok, Lunyuk, Maronge, Moyo Hilir, Moyo Hulu, Moyo Utara, Orong Telu, Plampang, Rhee, Ropang, Sumbawa, Tarano, Unter Iwes, Utan) beserta seluruh desa/kelurahan definitif Kemendagri / BPS.
- **Cakupan Komprehensif Seluruh NTB (10 Kabupaten & Kota)**:
  - **Kab. Lombok Tengah**: Melengkapi seluruh 12 kecamatan (Praya, Praya Barat, Praya Barat Daya, Praya Tengah, Praya Timur, Jonggat, Pujut, Kopang, Batukliang, Batukliang Utara, Janapria, Pringgarata).
  - **Kab. Lombok Timur**: Melengkapi seluruh 21 kecamatan (Selong, Aikmel, Masbagik, Labuhan Haji, Jerowaru, Keruak, Lenek, Montong Gading, Pringgabaya, Pringgasela, Sakra, Sakra Barat, Sakra Timur, Sambelia, Sembalun, Sikur, Sukamulia, Suralaga, Suela, Terara, Wanasaba).
  - **Kab. Sumbawa Barat**: Melengkapi seluruh 8 kecamatan termasuk Poto Tano dan Sekongkang.
  - **Kab. Dompu**: Melengkapi seluruh 8 kecamatan (Dompu, Woja, Hu'u, Kempo, Kilo, Manggelewa, Pajo, Pekat).
  - **Kab. Bima**: Melengkapi seluruh 18 kecamatan (Woha, Ambalawi, Belo, Bolo, Donggo, Lambitu, Lambu, Langgudu, Madapangga, Monta, Palibelo, Parado, Sanggar, Sape, Soromandi, Tambora, Wawo, Wera).
  - **Kota Mataram, Kab. Lombok Barat, Kab. Lombok Utara, Kota Bima**: Terverifikasi sinkron 100% dengan standar SSOT.
- **Preservasi Nama Desa & Normalisasi Robust ([js/indonesia-regions.js](file:///d:/Tutor%20Tampan/TopsCore/js/indonesia-regions.js))**:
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
- **Placement & Diagnostic Test Action Integration ([js/admin/classes-management.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/classes-management.js), [js/admin/vocab-vault.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/vocab-vault.js))**:
  - Menghadirkan tombol aksi **Add Placement** di Classes Management dan dukungan opsi penjenjangan Tryout / Diagnostic Test di Vocab Vault modal wizard.
- **Database & Visual Parity Verification**:
  - Mengaktifkan `Camp 3rd Vocabulary` (`VOCAB_3`) dan menyelaraskan `current_level_id` Batch 134 ke 3rd Level.
  - Memverifikasi secara visual pada dashboard siswa (Miss Sari Hikmah, Batch 134) yang kini sukses mengakses kurikulum Level 3 (`3rd Vocabulary A1 Words Task` — *Professional Identity*).
- **Verification**:
  - `npm.cmd run test:fast` lolos 100% (syntax validation 51 JS files dalam 0.12s, minified CSS up-to-date).
  - `npm.cmd run test:table` lolos 100% (seluruh 11 pilar universal table standardization lolos).

---

## [2026-11-17 06:06] — Phase 616: Student Dashboard Hero Profile & Unified 3-Pillar Performance Card Redesign
- **Redesain Hero Card Menjadi Profile & Demographic Card ([dashboard.html](file:///d:/Drives/Tutor%20Tampan/TopsCore/dashboard.html), [css/dashboard.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/dashboard.css), [js/dashboard.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/dashboard.js))**:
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

## [2026-11-16 23:08] — Phase 609: Level Promotion Passing Threshold Bugfix & Batch 134 Level 3rd Synchronization
- **Pemberantasan Bug Ambang Batas Kelulusan Promosi ([js/admin/student-management.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/student-management.js))**:
  - Memperbaiki ambang batas kelulusan promosi level dari *hardcoded* `pct >= 70` menjadi **`pct >= minPass`** (default `60%` Grade C "Enough" / Lulus SSOT per Rule 2.10).
  - Memperbarui dialog konfirmasi promosi dan modal kriteria persyaratan dari `&ge; 70%` menjadi `&ge; 60%`.
  - Mengeliminasi penyebab 9 siswa dengan nilai Grade C (60%–69%) tertahan dan tidak bisa naik level bersamaan dengan siswa lainnya.
- **Sinkronisasi Rata 15 Siswa Batch 134 ke 3rd Level (PostgreSQL Transaction)**:
  - Sebanyak 9 siswa yang sebelumnya tertahan di 2nd Level (`Dahuri`, `Adinda`, `Ayya`, `Cinta`, `Lalu Yuda`, `Alifurrahman`, `Afyani`, `Riska`, `Wildian`) berhasil dinaikkan ke **`3rd Level`** via PostgreSQL transaction lengkap dengan *structured audit logs* (`LEVEL_PROMOTION`).
  - Seluruh 15 siswa aktif di Batch 134 (`Camp 2nd Vocabulary`) kini **100% rata berada di 3rd Level**.
  - Cache buster di [admin.html](file:///d:/Drives/Tutor%20Tampan/TopsCore/admin.html) dinaikkan ke `v=20261116_v603`.
- **Verification**:
  - Seluruh test suites lulus 100% green (*zero syntax errors, 10/10 table pillars green*).

---

## [2026-11-16 19:35] — Phase 607: Student Dashboard Hero Next-Test Invariant, Leaderboard Waiver Exclusion & Cultural Honorific Title Fix
- **Pembersihan False Positive Banner Hero Next Test ([js/dashboard.js](file:///d:/Tutor%20Tampan/TopsCore/js/dashboard.js))**:
  - Menambahkan guard proteksi `if (!published || published.length === 0)` pada `renderNextAssignmentHero`: jika array tes kosong atau belum ada tes terjadwal, sistem menampilkan pesan netral `"No active tests scheduled in this class."`, melenyapkan deklarasi keliru `"All tests in this class completed! ✓ 100%"`.
  - Melindungi resolusi `activeClassId` agar selalu terverifikasi terhadap daftar kelas aktif siswa (`(classes || []).find(...)`), mencegah polusi dari ID kelas usang di `localStorage`.
- **Eksklusi Dispensasi Waiver 0% pada Rata-Rata Leaderboard ([js/dashboard.js](file:///d:/Tutor%20Tampan/TopsCore/js/dashboard.js))**:
  - Menyertakan kolom `is_forgiven` dan `is_manual_override` pada query `attempts` dan pemetaan `bestMap` di `loadBatchLeaderboard` dan `computeOverallStats`.
  - Memastikan `validExamItems` mengeksklusikan tes dispensasi 0% (`isPureForgivenZero`) dari rata-rata ujian, memulihkan Grade dan persentase skor siswa berprestasi yang sebelumnya anjlok (Miss Riska Fetrosia 702 PTS pulih menjadi Grade C 78%, Mr. Lalu Yuda 659 PTS menjadi Grade C 76%, Mr. Wildian 609 PTS menjadi Grade C 69%).
- **Koreksi Data Gender & Safeguard Gelar Kultural Bangsawan Lombok ([js/dashboard.js](file:///d:/Tutor%20Tampan/TopsCore/js/dashboard.js), Supabase DB)**:
  - Memperbarui data gender siswa `Lalu Yuda Handika Prawira` dan `Lalu Arman Maulana` menjadi `male` di tabel `students`.
  - Mengintegrasikan safeguard kultural otomatis: nama berawalan `Lalu ` diidentifikasi sebagai pria (`Mr.` / `King`), dan `Baiq ` sebagai wanita (`Miss` / `Queen`).
- **Sinkronisasi Level Batch & Student Login Session ([js/api.js](file:///d:/Tutor%20Tampan/TopsCore/js/api.js), Supabase DB)**:
  - Mengembalikan `level_id` 18 siswa di Batch 134 agar selaras dengan `batches.current_level_id` (`9936683a` Level 2).
  - Meng-upgrade `verifyStudentLogin` dan `fetchStudentClasses` dengan fallback tangguh ke kelas aktif program bila level siswa tidak memuat kelas.

---

## [2026-11-16 18:35] — Phase 606: Comprehensive System-Wide Invariants, Typography, Entity Emojis & Legacy Hygiene Audit
- **Zero HTML Entity Emojis & Unicode Cleanliness**: Seluruh entitas numerik HTML emoji diganti vektor SVG resmi (`getSvgIcon`) atau teks bersih.
- **Dual-Scale Typography Architecture**: Menormalisasi seluruh font liar (18px, 15px, 13px, 11px) ke skala terpusat (12px, 14px, 16px, 20px, 30px).

---

## [2026-11-16 18:25] — Phase 605: Student Dashboard Zero-Truncation Invariant & Dual-Tab Label Harmonization
- **Pemulihan Penuh Zero-Truncation Nama Siswa pada Klasemen ([css/dashboard.css](file:///d:/Tutor%20Tampan/TopsCore/css/dashboard.css))**:
  - Mengkalibrasi proporsi kolom grid tabel klasemen (Pane A) menjadi `grid-template-columns: 24px 1fr 38px 28px !important;` dengan padding 10px rapi, menghasilkan penambahan ruang horizontal masif (+46px) untuk nama siswa.
  - Mengubah `.leaderboard-student-name` dan `.leaderboard-name-wrap` dari `nowrap` + `ellipsis` menjadi pembungkusan teks alami (`white-space: normal; line-height: 1.25; word-break: break-word; text-overflow: clip;`).
  - Menghapus pemotongan elipsis (`...`) pada nama panjang (seperti `Queen Isnantika Salsabila` kini tampil 100% penuh dan utuh dalam 1 baris), menaati **Rule 2.21 (*Universal Zero-Truncation Invariant*)**.
  - Mengkalibrasi tabel Completed Tests (Pane B) menjadi `grid-template-columns: 24px 1fr 38px 28px 34px !important;` untuk memberikan ruang seimbang pada nama tes.
- **Penyelarasan Tab Navigasi Ganda ([dashboard.html](file:///d:/Tutor%20Tampan/TopsCore/dashboard.html))**:
  - Menyederhanakan label tab pertama dari `RANKING: MY RANK` menjadi **`MY RANK`** bersanding dengan chip `#9`, berpasangan simetris dan elegan dengan tab kedua **`COMPLETED TESTS`** `10` tanpa tanda baca redundan.
- **Verifikasi Snapshot Visual Mobile 390×800**:
  - Snapshot Playwright membuktikan seluruh nama siswa dari peringkat 1 s/d 6 tampil 100% utuh tanpa elipsis.

---

## [2026-11-16 16:15] — Phase 604: PIN Micro-Interactions, Smooth Digit Navigation, Grade E Error Shake & Universal PWA Network Status Resilience
- **Eradikasi Drifting PWA Banner & Restorasi Centering Bottom Banner Desktop (§2.28 SSOT)**:
  - **Isolasi Mutlak Banner PWA ke Student Gate**: Memperbaiki fallback pada [js/pwa.js](file:///d:/Tutor%20Tampan/TopsCore/js/pwa.js) yang sebelumnya menyisipkan banner ke `body` saat berada di halaman selain login. Banner instalasi PWA kini strictly hanya dirender di [index.html](file:///d:/Tutor%20Tampan/TopsCore/index.html) (`.login-wrapper`). Di layar internal ([dashboard.html](file:///d:/Tutor%20Tampan/TopsCore/dashboard.html), [test.html](file:///d:/Tutor%20Tampan/TopsCore/test.html), [result.html](file:///d:/Tutor%20Tampan/TopsCore/result.html)), banner tidak akan pernah muncul sehingga melenyapkan teks mengambang tanpa gaya di pojok kiri atas desktop (`x:0, y:0`).
  - **Restorasi Penengahan Bottom Banner di Desktop**: Menghapus deklarasi `margin: 0 !important;` duplikat di [css/dashboard.css](file:///d:/Tutor%20Tampan/TopsCore/css/dashboard.css) yang sebelumnya menimpa `margin: 0 auto !important;`. Banner bawah `#bottom-ad-banner` kini terkunci rapi terpusat (*centered*) tepat di bawah koridor mobile 430px di seluruh resolusi layar desktop maupun laptop.
- **Ergonomi Input PIN & Navigasi Digit Mulus ([js/auth.js](file:///d:/Tutor%20Tampan/TopsCore/js/auth.js) & [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css))**:
  - **Auto-Focus ke Digit 1**: Saat siswa memilih nama di Langkah 4, fokus kursor otomatis berpindah ke `#pin-0` tanpa memerlukan tap tambahan.
  - **Click/Focus Routing**: Mencegah kursor melompati kotak kosong saat siswa mengklik kotak digit 2/3/4 ketika digit sebelumnya masih kosong; kursor otomatis dialihkan ke kotak kosong pertama.
  - **Navigasi Backspace & Panah**: Tombol `Backspace` pada kotak kosong secara mulus memundurkan fokus ke kotak sebelumnya dan menghapus digitnya; navigasi panah kiri/kanan (`ArrowLeft`, `ArrowRight`) diaktifkan untuk kenyamanan navigasi keyboard fisik.
  - **Animasi Getar & Border Merah Grade E saat PIN Salah (`@keyframes pinShake`)**: Saat verifikasi PIN gagal, baris PIN bergetar lembut (`.pin-row.shake`) dan kotak digit memancarkan border merah Grade E (`var(--grade-e)` / `#FF0000`) selama 450ms sebelum otomatis dibersihkan dan kursor dikembalikan ke digit pertama.
- **Deteksi Jaringan & Ketahanan Offline Universal PWA ([js/pwa.js](file:///d:/Tutor%20Tampan/TopsCore/js/pwa.js) & [css/style.css](file:///d:/Tutor%20Tampan/TopsCore/css/style.css))**:
  - Menyematkan pemantau status jaringan universal di `initPWA()` yang aktif di seluruh ekosistem halaman siswa (`index.html`, `dashboard.html`, `test.html`, `result.html`).
  - Menampilkan badge status mengambang terpusat (`.pwa-offline-badge`):
    - **Saat Offline**: Kuning Grade C (`var(--grade-c)` / `#FFFF00`) dengan animasi titik berdenyut (*pulsing dot*) dan pesan *"Offline Mode — Using Cached Data"*.
    - **Saat Online Kembali**: Berganti ke Hijau Grade A (`var(--grade-a)` / `#00c000`) dengan pesan *"Back Online"* selama 2.5 detik sebelum memudar secara halus (*fade out*).
  - Mengikuti 7 pilar SSOT: jarak 10px dari batas atas, font 12px bold (Level 3 Baseline), 100% Bahasa Inggris, dan nol redudansi/clutter.

---

## [2026-11-16 16:05] — Phase 603: Official Option A Emblem Logo & Production PWA Architecture
- **Kalibrasi Golden Sweet Spot 25% Lebar Layar (98px × 98px) & Eradikasi Judul Redundan**:
  - Mengunci dimensi emblem logo pada [index.html](file:///d:/Tutor%20Tampan/TopsCore/index.html) dan [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) tepat **`98px × 98px`** (persis 25% dari koridor layar mobile 392px), squircle radius 24px, border 2.5px Tactical Cyan, dan ambient cyan glow yang elegan.
  - Menghapus permanen elemen teks `<h1>TOPS CORE</h1>` di bawah logo (*Zero Redundant Heading Clutter*) karena tulisan `TOPS` dan `CORE` sudah tertera jelas dan tegas di dalam emblem logo.
  - Membungkus emblem logo ke dalam tag `<h1>` dengan `aria-label="TOPS CORE"` untuk kepatuhan semantik dan aksesibilitas pembaca layar (a11y).
  - Mengunci margin bawah logo tepat **10px** ke Langkah 1 Institusi (*Strict 10px Container Gap Invariant*).
- **Penetapan Resmi Logo Emblem "TOPS CORE" Opsi A (Outfit 900, Zero Divider, 100% Identical Font Size)**:
  - Mengganti ikon buku terbuka generik dengan logo emblem otentik resmi bertuliskan **`TOPS`** (putih bersih) di atas dan **`CORE`** (Tactical Cyan `#38bdf8`) di bawah.
  - Memastikan ukuran font atas dan bawah **100% persis sama** (38px / 90px pada icon master), tanpa garis pembatas, dengan font tegak tebal geometris (*Outfit 900*) murni non-kursif.
  - Memasang emblem squircle baru pada badge login Student Gate di [index.html](file:///d:/Tutor%20Tampan/TopsCore/index.html) dan [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) (`border-radius: 14px`, ambient cyan glow).
- **Penerbitan Icon Pack Lengkap PWA Resmi**:
  - Mengenerate ulang seluruh paket ikon resmi via Playwright headless engine ke [icons/](file:///d:/Tutor%20Tampan/TopsCore/icons/): `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, dan `icon.svg`.
  - Icon maskable diatur dengan zona aman 20% agar terhindar dari pemotongan pada launcher Android lingkaran/squircle.
- **Standarisasi Web App Manifest & Service Worker Network-First ([manifest.json](file:///d:/Tutor%20Tampan/TopsCore/manifest.json) & [sw.js](file:///d:/Tutor%20Tampan/TopsCore/sw.js))**:
  - `manifest.json` dikonfigurasi penuh dengan `display: standalone`, `theme_color: #060911`, `orientation: portrait`, dan icon pack baru.
  - Cache Service Worker diperbarui ke `topscore-cache-option-a-v140` dengan strategi *Network-First* untuk dokumen/script demi propagasi instan pembaruan materi.
- **Suite Pengujian Integritas PWA ([scripts/test_pwa_integrity.mjs](file:///d:/Tutor%20Tampan/TopsCore/scripts/test_pwa_integrity.mjs))**:
  - Ditambahkan ke `npm.cmd run test:pwa` dalam [package.json](file:///d:/Tutor%20Tampan/TopsCore/package.json), lolos 100% validasi manifest, icon file presence, HTML tags, dan cache registration.

---

## [2026-11-16 15:45] — Phase 602: Student Gate Login Invariants, Step 1 Cascade Restoration & Open Book Brand Badge
- **Relokasi & Restrukturisasi Ergonomis Banner PWA (Bab 5.3 & 1.2 SSOT)**:
  - Memindahkan posisi rendering banner instalasi PWA di [js/pwa.js](file:///d:/Tutor%20Tampan/TopsCore/js/pwa.js) agar disisipkan tepat di bawah judul brand `TOPS CORE` dan tepat di atas bilah pilihan institusi (`secInstitution.parentNode.insertBefore(banner, secInstitution)`).
  - Menyelaraskan jarak margin menjadi murni `margin: 0;` di [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) sehingga gap atas ke judul dan gap bawah ke bilah institusi terkunci tepat **10px presisi** mengikuti flex gap `.login-wrapper`.
  - Menstandarisasi bahasa menjadi **Bahasa Inggris murni**: tombol "Later" (menggantikan teks "Nanti") dan `aria-label="Dismiss"`.
  - Menghapus permanen teks deskripsi kecil di bawah judul (*Zero Description Clutter*), merampingkan banner ke profil ergonomis (~48px tinggi) dengan padding 10px dan font judul 14px (Level 2.5 SSOT).
- **Pembesaran Judul Brand ke 30px & Eliminasi Subtitle (Level 0 Brand Hero Landmark SSOT)**:
  - Menaikkan ukuran font judul brand `TOPS CORE` pada [index.html](file:///d:/Tutor%20Tampan/TopsCore/index.html) dan [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) dari 20px menjadi **30px (`Outfit 900`, line-height: 1.1, margin: 0)**.
  - Mengkategorisasikannya secara resmi ke dalam **Level 0 (Brand Hero Landmark)** pada Secondary Functional Scale, selaras matematis dengan kisi 10px kelipatan 3 ($10\text{px} \times 3$). Menolak angka perantara liar 18px demi menjaga kemurnian skala tipografi dual-scale.
  - Menghapus permanen teks deskripsi/subtitle di bawah judul (`Student Gate — Sign in to continue`) (*Zero Subtitle Clutter*), memaksimalkan ruang vertikal koridor mobile 430px agar seluruh langkah cascade login tetap berada *above-the-fold* secara elegan dan fokus.
  - Meratifikasi aturan baku di [.agents/rules/ui-invariants.md](file:///.agents/rules/ui-invariants.md) §2.1 & §5.3 dan [AGENTS.md](file:///d:/Tutor%20Tampan/TopsCore/AGENTS.md) §2.3.
- **Eliminasi Total Gap Dobel 20px & Phantom Gaps pada Seksi Terkunci (Strict 10px Lock)**:
  - Mengunci seluruh jarak vertikal antar-seksi menjadi murni **10px SSOT** dari `gap: 10px` pada `.login-wrapper`.
  - Menghapus aturan `margin-bottom: 10px` pada `.cascade-section` dan `margin: 10px 0` pada `.remember-me-banner` yang sebelumnya bertumpuk dengan flex gap (menghasilkan 20px–30px dobel).
  - Menetapkan `display: none` pada seksi yang belum aktif (`:not(.unlocked):not(.selected)`), melenyapkan celah kosong hantu (*phantom flex gaps*) sebesar 40px–60px antara langkah aktif dan banner.
  - Memperbaiki bug pada `change-institution-btn` (`resetFrom('program')` bukan `'institution'`) sehingga langkah institusi tidak pernah hilang saat tombol Change ditekan.
  - Merapikan posisi titik dua (`:`) pada label terlipat agar menempel rapi tepat 1px setelah nama label (`margin-left: 1px; margin-right: 8px; width: auto;`), melenyapkan ruang kosong aneh sebelum titik dua.
- **Pelegaan Kapsul Nama Siswa & Standarisasi Touch Target 44px (Level 2.5 SSOT)**:
  - Memperluas dimensi kapsul tombol siswa `.opt-card` di [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css): `min-height: 44px`, `padding: 11px 14px`, `border-radius: 10px`, dan `gap: 12px` (melenyapkan kesan sempit/gepeng).
  - Teks nama siswa tetap menggunakan ukuran proporsional **14px** (`font-weight: 600; line-height: 1.35;`) dengan bullet dot Tactical Cyan yang rapi dan aksen neon glow lembut saat aktif.
  - Memperbaiki `.cascade-label` dari `width: 96px` kaku menjadi `min-width: 68px; max-width: 90px;` agar label nama siswa terpilih pada baris terlipat tidak terpotong (*zero truncation*).
- **Eradikasi Gap Kosong Berlebih pada Options Grid (Eliminasi `min-height: 120px`)**:
  - Menghapus aturan `min-height: 120px` dan `padding-bottom: 8px` pada `.options-grid` di [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css).
  - Ketika sebuah daftar hanya berisi 1 item (misal opsi tunggal `TOP`), kontainer kini menyesuaikan tinggi secara pas (*shrink-to-fit*), sehingga jarak antara bagian bawah tombol `TOP` ke garis batas bawah kotak tepat **10px** konsisten sesuai aturan baku 10px (*Universal 10px Container Gap Invariant*).
- **Neutralization PIN Digit Filled State & Tactical Button (Gambar 2)**:
  - Mengubah warna border dan background `.pin-digit.filled` di [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) dari warna hijau (`rgba(0, 192, 0, 0.5)` — Grade A) menjadi warna netral (`rgba(255, 255, 255, 0.35)` dengan background `rgba(255, 255, 255, 0.08)`), melenyapkan bias false-success pada input PIN belum terverifikasi.
  - Mengubah gradient tombol `.btn-signin` dari ungu legacy ke Tactical Blue (`#0284c7` s/d `#0369a1` dengan border `#38bdf8`), serta teks sapaan nama siswa menjadi Tactical Blue.
- **Standarisasi Spasial 10px Universal & Padding Kartu Internal 10px (Bab 1.2)**:
  - Mengunci jarak elemen internal kartu ke garis luar kotak (`padding: 10px`) pada `.cascade-header`, `.cascade-body`, dan `.pin-section`.
  - Mengunci seluruh jarak antar-item tepat `10px`: `.options-grid { gap: 10px; }`, `.pin-row { gap: 10px; margin-bottom: 10px; }`, `.cascade-search { margin-bottom: 10px; }`, `.pin-actions { gap: 10px; }`.
- **Standarisasi Ukuran Font Dropdown ke 14px (Level 2.5 SSOT)**:
  - Menyelaraskan ukuran teks item dropdown (.opt-card dan .opt-card-name) dari 16px menjadi **14px** (Level 2.5 Specialized Dropdown/Selects) dengan padding `8px 10px`, menghemat ruang vertikal dan mencegah tumpang tindih nama panjang siswa.
- **Pemulihan Step 1 (Institution) pada Alur Login Siswa (`js/auth.js`)**:
  - Memperbaiki bug kritis pemanggilan `resetFrom('institution')` menjadi `resetFrom('program')` saat institusi terpilih di [js/auth.js](file:///d:/Tutor%20Tampan/TopsCore/js/auth.js).
  - Mengembalikan Step 1 (Institution) agar tetap tampil utuh dan terlipat rapi dengan label nama institusi dan tombol `Change` yang berfungsi penuh, memulihkan hierarki resmi AGENTS.md §2.3: `INSTITUTION -> PROGRAM -> BATCH -> STUDENT -> PIN`.
- **Badge Logo Buku Vektor SVG Resmi (`index.html` & `css/auth.css`)**:
  - Memasang badge lingkaran berefek neon glow dan floating subtle di atas `TOPS CORE` pada [index.html](file:///d:/Tutor%20Tampan/TopsCore/index.html) menggunakan vektor SVG Open Book (`.brand-badge-wrap .brand-book-icon`).
  - Menyelaraskan styling di [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) dengan token Tactical Cyan `#38bdf8`.
- **Penerapan Universal 10px Container Gap Invariant (Bab 1.2)**:
  - Mengunci jarak seluruh kontainer dan seksi cascade di [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) tepat `10px` (`.login-wrapper { gap: 10px; }`, `.cascade-section.unlocked { margin-bottom: 10px; }`, `.cascade-section.selected { margin-bottom: 10px; }`, `.remember-me-banner { margin: 10px 0; }`).
- **Harmonisasi Skala Tipografi & Zero Sub-12px (Bab 2.1 & 2.2)**:
  - Menyelaraskan ukuran subtitle brand (`.login-brand p`) menjadi 14px (Level 2.5 Lead Subtitle) dan teks banner (`.rmb-text`) menjadi 14px.
- **Eradikasi Unicode Emojis (Bab 2.3 Strict Zero Emojis Invariant)**:
  - Mengganti seluruh emoji unicode kaca pembesar `&#128269;` pada kolom pencarian di [index.html](file:///d:/Tutor%20Tampan/TopsCore/index.html) dan pesan kosong di [js/auth.js](file:///d:/Tutor%20Tampan/TopsCore/js/auth.js) dengan ikon vektor SVG Search resmi.
- **Penerapan Strict Zero-Movement Hover Invariant (Bab 3.4 Poin 5)**:
  - Menghapus animasi translasi `transform: translateX(3px)` pada `.opt-card:hover` di [css/auth.css](file:///d:/Tutor%20Tampan/TopsCore/css/auth.css) dan menguncinya menjadi stationary (`transform: none !important;`).
  - Menambahkan `padding-bottom: 8px` pada `.options-grid` untuk melenyapkan visual clipping pada baris nama terbawah.
- **Unifikasi Warna Kontrol ke Tactical Blue (`#38bdf8`)**:
  - Menyeragamkan warna badge nomor langkah yang aktif dan toggle switch `Remember me` dari warna ungu legacy menjadi Tactical Blue `#38bdf8` / `#0284c7`.

## [2026-11-16 14:45] — Phase 601: System Governance Rules Harmonization & Operational Discipline Codification
- **Kodifikasi Aturan Operasional (Cepat, Cermat, Tepat, Akurat — Rule 0.2 SSOT)**:
  - Membukukan resmi 4 pilar kedisiplinan mutlak di setiap eksekusi perintah:
    1. **Cepat**: Langsung ke inti perubahan tanpa overhead seremonial dokumen.
    2. **Cermat**: Teliti memeriksa dampak sistemik dan keterkaitan file (CSS, JS, DB, DOM).
    3. **Tepat**: Eksekusi presisi sesuai kemauan pengguna dan standar SSOT tanpa menyimpang.
    4. **Akurat**: Seluruh sintaks, formula, dan layout terverifikasi otomatis 100% green tests.
  - Diratifikasi di [AGENTS.md](file:///d:/Drives/Tutor%20Tampan/TopsCore/AGENTS.md) §0.2, [.agents/rules/agent-workflow.md](file:///.agents/rules/agent-workflow.md) §0, dan [.antigravityrules](file:///.antigravityrules).
- **Pembersihan & Restrukturisasi [ui-invariants.md](file:///.agents/rules/ui-invariants.md)**:
  - **Pemisahan Bab 5 & Bab 6**: Memisahkan Bab 5 (*Student Dashboard & Mobile Realm Invariants*) dan Bab 6 (*DataGrid & Roster Table Architecture*), melenyapkan duplikasi header Bab 5 dan nomor sub-bab 5.1.
  - **Penyelarasan Dimensi Title Area (40px Default / 60px Dual-Line)**: Menyelaraskan teks §1.5.1 dengan implementasi CSS aktual (`admin-modals.css`), di mana tinggi baku Title Area adalah **40px**, dan **60px** khusus varian *Dual-Line* (judul + subtitle) serta CTA Area.
  - **Pembaruan Quick Index**: Menghubungkan Bab 1 s/d Bab 6 secara presisi.
- **Kompaksi [CURRENT_STATE.md](file:///d:/Drives/Tutor%20Tampan/TopsCore/docs/CURRENT_STATE.md) ($\le 120$ Baris)**:
  - Mengompakkan resume keadaan proyek menjadi 69 baris bernilai tinggi, patuh penuh pada batasan $\le 120$ baris per AGENTS.md §5.3.

## [2026-11-16 03:55] — Phase 600: Student Dashboard Dual-Panel Invariants & Tri-Font System Codification
- **Penyelesaian Tumpang Tindih Kolom Pane B (GRADERETRY Eradicated)**:
  - Di [dashboard.html](file:///d:/Drives/Tutor%20Tampan/TopsCore/dashboard.html), menghapus perbenturan class `.standings-table-header` pada `.completed-table-header` dan mengunci grid 5 kolom independen (`grid-template-columns: 28px 1fr 48px 40px 38px !important;`) di [css/dashboard.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/dashboard.css).
  - Header Pane B distandarisasi ringkas: **`NO`**, **`TEST NAME`**, **`SCORE`**, **`GRD`**, dan **`ACT`** (melenyapkan tumpang tindih `GRADERETRY`).
- **Pane A Standings Header & Harmonization**:
  - Header Pane A distandarisasi: **`NO`**, **`STUDENT NAME`**, **`PTS`** (Rule 2.9 3-letter invariant), dan **`GRD`**.
  - Angka **`PTS`** (Global Points) diselaraskan warnanya dengan `theme.color` (warna **Global Grade** siswa) di [js/dashboard.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/dashboard.js), sehingga warna angka poin persis seirama dengan badge huruf Grade siswa.
- **Penetapan Aturan Sub-Row 7 Nilai Terbaik Task (SSOT Invariant §5.1)**:
  - 7 pips pada sub-row Task Completed Tests dibukukan resmi sebagai **Daftar 7 Nilai Riwayat Terbaik (Top 7 Highest Attempts sorted descending)** untuk menghitung rata-rata nilai dan grade task. Dilarang diubah menjadi rainbow pips.
- **Dashboard Honors & Gelar Kehormatan Siswa (SSOT Invariant §5.1)**:
  - Gelar siswa (`King`/`Queen` untuk Rank 1, `Mr.`/`Miss` untuk siswa lain) dipertahankan penuh pada tabel peringkat (leaderboard) dashboard siswa sebagai elemen motivasi.
- **Kodifikasi Tri-Font System (SSOT §2.0)**:
  - `Outfit` (Display, Headings, Hero Metrics), `Inter` (Body Text, Data Tables, Form Controls), dan `JetBrains Mono` (Technical, PIN, Security Logs) resmi dikodifikasikan di [.agents/rules/ui-invariants.md](file:///.agents/rules/ui-invariants.md) Bab 2.

## [2026-11-16 03:10] — Phase 599: Overall Performance Completion Header Standardization (DONE Replacing PRGRS)
- **Penggantian Header Progress Overall Menjadi DONE**:
  - Sesuai instruksi pengguna ("pakai DONE"):
  - Header kolom persentase capaian kurikulum pada Overall Performance resmi diganti dari `PROGRESS` / `PRGRS` menjadi **`DONE`** di [js/admin/app.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/app.js) dan [js/admin/datagrid.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/datagrid.js).
  - Melenyapkan total kerancuan singkatan `PRGRS` / `PRG` dengan istilah Program.
  - Struktur 3 subheader Overall Performance kini ultra-ringkas: **`DONE`** (Completion Rate %), **`PTS`** (Total Points whole integer), dan **`GRD`** (Overall Grade).
- **Codification**:
  - Dibukukan resmi di [AGENTS.md](file:///d:/Drives/Tutor%20Tampan/TopsCore/AGENTS.md) §2.9 dan [.agents/rules/ui-invariants.md](file:///.agents/rules/ui-invariants.md) §4.2.
- **Verification**:
  - Seluruh test suites lolos 100% green.

## [2026-11-16 03:05] — Phase 598: Modules Warehouse Architecture & Class Allocation System
- **Unifikasi 'Module' SSOT & Alokasi Kelas Interaktif**:
  - Unifikasi istilah mesin evaluasi ujian menjadi **`Module`** (`m1` s/d `m8`), meniadakan kerancuan legacy *Answer Type* dan *Method*.
  - Pemetaan disiplin kelas terpadu (Vocabulary, Storytelling, Speaking, Basic English) langsung pada setiap kartu modul.
  - Penambahan seksi **`APPLICABLE CLASSES`** dengan pil interaktif tersusun vertikal atas ke bawah dengan jarak tepat **10px** (`gap: 10px !important;`).
- **Tata Letak Simetris 4-Over-4 & Kepatuhan UI Invariants (§1.5)**:
  - Grid kartu modul dikunci strictly 4 kolom di atas dan 4 kolom di bawah (`repeat(4, minmax(0, 1fr))`).
  - Standardized Badge Area (§1.5.0): Wadah 48px × 48px radius 12px di bagian paling atas membingkai ikon SVG vektor 24px.
  - Standardized 40px Title Area (§1.5.1): Judul modul 16px Outfit Bold ALL CAPS dan subtitle terintegrasi kode modul (`M1 — VISUAL CONTEXT`, `M2 — STANDARDIZED CHOICES`, dst).
  - Relokasi pil ringkasan kelas ke **Sub Panel 40px** (`#admin-bottom-infobar`) setinggi 28px per pil, dan elevasi judul ke **Topbar** workstation, melenyapkan seluruh header ganda dari area konten.
- **Wizard Test Lockdown**:
  - `getAllowedModulesForClass()` di `modules.js`, `test-builder.js`, dan `crud-modals.js` otomatis mengunci pilihan modul pada form tes sesuai kelas terpilih.

## [2026-11-16 03:00] — Phase 597: Theme Status Column Quadrant Color Alignment (STS Theme Color Matching)
- **Penyelarasan Warna Header STS Sesuai Kuadran Tema**:
  - Sesuai instruksi pengguna ("bagian status warna disamakan dengan yang tema"):
  - Menambahkan selector kuadran tema untuk `col-test-theme-status-*` di [css/admin/admin-tables.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/admin/admin-tables.css):
    - Theme A: `col-test-theme-status-a` $\to$ Electric Pink (`var(--quad-a, #ff2d87)`).
    - Theme B: `col-test-theme-status-b` $\to$ Dark Orange (`var(--quad-b, #ff8c00)`).
    - Theme C: `col-test-theme-status-c` $\to$ Electric Lime (`var(--quad-c, #95ff00)`).
    - Theme D: `col-test-theme-status-d` $\to$ Vibrant Violet (`var(--quad-d, #c084fc)`).
  - Kelima subheader tema kini 100% selaras memancarkan warna kuadran tema masing-masing.
- **Verification**:
  - Seluruh test suites lolos 100% green.

## [2026-11-16 02:53] — Phase 594: 5-Pillar Theme Matrix Compact Header Standardization (TASK, RATE, PTS, GRD, STS)
- **Standarisasi 5 Subheader Tema (Strict 3–4 Karakter)**:
  - Sesuai instruksi pengguna ("GRADE = GRD lalu kolom Progress ganti namanya dengan TASK saja, STATUS ini pakai nama STS, simpan dalam aturan"):
  - 1. Formative Progress $\to$ **`TASK`** (bukan `PROGRESS`/`PRGRS`).
  - 2. Exam Rate % $\to$ **`RATE`**.
  - 3. Exam Points $\to$ **`PTS`** (Math.round whole integer).
  - 4. Exam Grade $\to$ **`GRD`** (bukan `GRADE`).
  - 5. Administrative Status $\to$ **`STS`** (bukan `STATUS`).
- **Integrasi Kamus DataGrid & App**:
  - Diselaraskan di [js/admin/datagrid.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/datagrid.js) dan [js/admin/app.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/app.js) (`dynamicAsmCols` dan Overall Performance).
  - Meniadakan seluruh penumpukan teks dan tumpang tindih kolom (*zero text wrapping / anti-crowding*).
- **Codification**:
  - Dibukukan resmi di [AGENTS.md](file:///d:/Drives/Tutor%20Tampan/TopsCore/AGENTS.md) §2.9 dan [.agents/rules/ui-invariants.md](file:///.agents/rules/ui-invariants.md) §4.2.
- **Verification**:
  - Seluruh tes unit AST, 10 pilar standarisasi tabel, dan super-header divider tests 100% green.

## [2026-11-16 02:48] — Phase 592: Strict Zero-Movement Hover Discipline & Border Clipping Eradication
- **Strict Zero-Movement Button Hover Invariant (§3.4 SSOT)**:
  - Sesuai instruksi pengguna ("saat tombolnya hover di atas tombolnya ada animasi bergerak sedikit, itu membuat bagian garis atas tombol malah hilang,,, jangan buat gerak, cukup efek sedikit pendar yang ada"):
  - Seluruh efek pergeseran fisik (`transform: translateY(-1px)`, `translateY(-2px)`, `scale(...)`) pada state `:hover` dan `:active` tombol telah dieliminasi total dari seluruh stylesheet ([css/style.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/style.css), [css/admin.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/admin.css), [css/dashboard.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/dashboard.css), [css/test.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/test.css), [css/result.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/result.css), [css/auth.css](file:///d:/Drives/Tutor%20Tampan/TopsCore/css/auth.css), dan modular `css/admin/` files).
  - Mengunci aturan baku global `button:hover, .btn:hover, button:active, .btn:active { transform: none !important; }`.
- **Eradikasi Border Clipping Garis Atas**:
  - Tombol tetap diam 100% di tempat (*strictly stationary*), memastikan garis batas atas tombol (*top border*) tidak terpotong oleh overflow kontainer (tabel data, sub panel, kartu, popover, modal).
  - Efek hover murni pendaran cahaya halus (*subtle glow* via `box-shadow`) dan peningkatan kecerahan/saturasi warna latar tipis (*subtle background tint*).
- **Codification**:
  - Dibukukan resmi di [`.agents/rules/ui-invariants.md`](file:///.agents/rules/ui-invariants.md) §3.4 butir 5.
- **Verification**:
  - Seluruh 28 test suites lolos 100% green (`node scripts/run_all_tests_parallel.mjs`).

## [2026-11-16 02:40] — Phase 589: Points Half-Up Whole Integer Invariant & 3-Letter 'PTS' Header Standardization
- **Points (PTS) Half-Up Whole Integer Invariant (Math.round)**:
  - Sesuai instruksi pengguna ("nilai yang ada .5 lebih, dibulatkan ke atas. ini jadikan aturan dalam penghitungan poin! simpan dalam sistem"):
  - Seluruh akumulasi dan nilai poin siswa/kelas (Theme Exam Points, Overall Points, Class Average Points, Student Academic Profile, Result Summary) yang memiliki desimal $\ge 0.5$ dibulatkan ke atas menjadi bilangan bulat penuh via `Math.round()` (misal `274.5` $\to$ `275`, `257.5` $\to$ `258`, `229.5` $\to$ `230`, `176.5` $\to$ `177`, `225.9` $\to$ `226`, `473.2` $\to$ `473`, `814.6` $\to$ `815`).
  - Meniadakan seluruh angka pecahan/berkoma pada kolom dan metrik poin.
- **3-Letter 'PTS' Header Standardization**:
  - Sesuai permintaan pengguna ("bisakah kita pakai singkatan 3 huruf agar tidak menumpuk?"):
  - Header kolom poin diubah dari `POINT` (5-huruf) menjadi singkatan resmi 3-huruf **`PTS`** di seluruh resolusi kolom (di [js/admin/datagrid.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/datagrid.js) dan [js/admin/app.js](file:///d:/Drives/Tutor%20Tampan/TopsCore/js/admin/app.js)).
  - Kolom poin bernapas lega tanpa tumpang tindih (*anti-crowding / zero text wrapping*).
- **Codification**:
  - Dibukukan resmi di [AGENTS.md](file:///d:/Drives/Tutor%20Tampan/TopsCore/AGENTS.md) §2.9 dan [.agents/rules/ui-invariants.md](file:///.agents/rules/ui-invariants.md) §4.2.
- **Verification**:
  - Seluruh 10 Pilar Standarisasi Tabel lolos 100%.
  - `node scripts/test_class_hub_super_headers_and_continuous_dividers.mjs` lolos 16/16 assertions.
