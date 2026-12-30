---
trigger: model_decision
description: Detailed TopsCore LMS business rules extracted verbatim from AGENTS.md (§2.3–§2.19) covering login hierarchy, promotion, class/test code formulas, grading scale, modules, pacing, and lifecycle.
---

# TopsCore LMS — Business Rules Reference (§2.3–§2.19 SSOT)

> Extracted verbatim from AGENTS.md so the core AGENTS.md fits untruncated under the 24 KB context cap. Zero rules were removed or altered.

## 2.3 Student login & Student Gate Hierarchy
```text
INSTITUTION -> PROGRAM -> BATCH -> STUDENT NAME -> PERSONAL PIN -> LOGIN
```
Server verifies that Program belongs to Institution, Batch belongs to Program, Student belongs to Batch, Student is active, and PIN is valid. Never store plaintext PINs.
- **Cascade Section Visibility**: Every completed step remains visible in a collapsed `.selected` card with its chosen label and a functional `Change` button.
- **Student Gate UI Invariants**: Strictly governed by `.agents/rules/ui-invariants.md` §5.2 & §5.7, `DECISION-102`, and `DECISION-103` (institution-separated gates `cec-gate.html` / `top-gate.html`, borderless `10px`-radius cards, `60px` dark 2-line Person Identity Card headers with `50%` institution logo, `40px` collapsed Program/Batch pills, neutral `.pin-digit` / keypad inputs, `10px` universal gap/perimeter, and Single Hybrid Light Theme).

### 2.3.1 Strict Inactive Student Exclusion Invariant (Zero Inactive Visibility SSOT)
- **Aturan Baku Visibilitas Siswa Inaktif**: Siswa yang berstatus tidak aktif (`is_active = false` ATAU `program_status = 'INACTIVE'`) **MUTLAK DILARANG KERAS TAMPIL DI DALAM SISTEM DIMANAPUN** (Student Dashboard Standings / Leaderboard, Completed Tests, Student Login Gate, Class Lobby, Tutor Attendance, Class Hub Gradebook, dan KPI aktif), sampai siswa tersebut diaktifkan kembali oleh Admin (`is_active = true` dan `program_status = 'ACTIVE'`).
- **Sinkronisasi Dwiarah Otomatis (Database Bidirectional Sync Trigger)**: Kolom `is_active` (boolean) dan `program_status` (teks) wajib selalu sinkron secara otomatis. Apabila `is_active = false`, maka `program_status = 'INACTIVE'`. Apabila `program_status = 'INACTIVE'`, maka `is_active = false`. Jika diaktifkan kembali oleh Admin, status keduanya pulih menjadi aktif bersamaan (`is_active = true` dan `program_status = 'ACTIVE'`).
- **Multi-Layer Defensive Invariant**: Seluruh kueri dan filter data siswa di frontend (`dashboard.js`, `api.js`, `tutor.js`, `app.js`, `classes-hub.js`, `admin-deck.js`, `curriculum-management.js`, `student-management.js`) wajib menerapkan filter ganda `is_active === true && (program_status || '').toUpperCase() !== 'INACTIVE'` guna menjamin zero-leakage data siswa inaktif.
- **Active Program Gate Filter Invariant (`js/api.js` + `js/auth.js`)**: Student Gate (`cec-gate.html`, `top-gate.html`) MUST call `fetchPrograms(institutionId, false, true)` (`activeOnly = true`), returning only programs with `programs.is_active = true` **AND** at least 1 active non-deleted batch (`batches.is_active = true`, `deleted_at IS NULL`) using an isolated cache key (`_active`). Keep `activeOnly = false` default so Admin (`room.html`) and Tutor Desk retain full archive visibility.

### 2.3.2 Cross-Batch Repeat & Unified Student Duplicate Resolver Architecture (SSOT per DECISION-088)
- **Pembedaan Ranah Baku Siswa Mengulang (Repeat) vs Alumni**:
  - Siswa yang mendaftar ulang di angkatan/batch yang lebih baru (misal terdaftar di Batch 133 setelah sebelumnya pernah belajar di Batch 130) secara resmi berstatus **Siswa Mengulang (Repeat)**.
  - Entitas aktif yang dipertahankan adalah entitas di **Batch Terbaru / Berjalan (Primary Target)**.
  - Entitas lama di angkatan sebelumnya di-*soft-delete* (`is_active = false`, `deleted_at = NOW()`), dan batch asalnya dicatat secara permanen di kolom database `original_batch_id` dengan flag `is_repeat = true`.
  - **Pemindahan Riwayat Belajar Utuh (Zero Loss of Progress)**: Seluruh progres dan riwayat attempt ujian/tugas (misal: 137 attempts) dari entitas lama dipindahkan secara atomik ke entitas profil aktif di batch baru sehingga siswa tidak kehilangan progres historisnya.
  - **Aturan Nilai Siswa Mengulang (Repeat Score Retention & Step-Skip Preservation SSOT)**:
    1. **Nilai Tertinggi Lintas Periode (`MAX(Nilai Lama, Nilai Baru)`)**: Apabila siswa repeat memiliki nilai lama (dari batch sebelumnya/arsip) dan juga mengerjakan ulang hingga memperoleh nilai baru pada tes yang sama, nilai lama tetap dipertahankan di sistem dan **nilai tertinggi (`is_best_score = true`)** yang menjadi nilai resminya (nilai baru hanya menggantikan nilai lama jika nilainya lebih tinggi).
    2. **Masuk Langsung ke Step Lanjutan (Direct 2nd/3rd-Step Entry)**: Apabila siswa repeat langsung memulai dari **2nd Step** (atau step lebih tinggi) dan tidak mengulang dari **1st Step**, maka nilai **1st Step** lamanya tetap dibiarkan utuh dan sah menjadi nilai Step 1-nya selama program repeat berjalan.
- **Aturan Format Visual Teks Suffix (Strict Zero-Box & Dual-Category Invariant)**:
  - **Siswa Repeat (Table-Only Clean Tag)**: Ditampilkan sebagai teks inline polos tanpa kotak border/pill dan tanpa kata `Repeat`/kurung: **`Nama Siswa - <Batch Awal>`** (contoh: `Mubarok - 123`), dengan warna **Ube Latte Purple (`#6B21A8` light / `#C084FC` dark)** **HANYA di dalam tabel (`td`)** — di kartu/judul/teks luar tabel tetap netral.
  - **Siswa Alumni**: Ditampilkan sebagai teks inline polos tanpa kotak border/pill: **`Nama Siswa (Alumni - <Batch>)`** dengan warna **Ube Latte Purple (`#6B21A8` / `var(--grade-star)`)**, tebal (font-weight 600), font-size 12px baku.
  - **Mutually Exclusive**: Siswa yang berstatus Repeat mutlak menampilkan tag `- <Batch Awal>`; dilarang menampilkan teks `(Alumni - ...)` secara bersamaan.
- **Unified Duplicate Resolver Modal Invariant**:
  - **Single Unified Workspace**: Menyatukan duplikat satu kelas (*Same Class*) dan lintas angkatan (*Cross-Class*) dalam satu halaman ringkas tanpa tab terpisah untuk menghemat waktu peninjauan admin.
  - **Dimensi Lebar Modal**: Wajib berdimensi `max-width: 1380px !important; width: 96vw !important;` agar 8 kolom datagrid (`RECORD UUID`, `PROGRAM / LEVEL`, `BATCH`, `INSTITUTION`, `ATTEMPTS`, `CREATED AT`, `ACTION`, dan `RESULT PREVIEW`) muat 100% tanpa ada yang terpotong (*Universal Zero-Truncation*) dan bebas dari scrollbar horizontal di dalam kartu.
  - **Zero-Box Type Tag**: Tag pembeda kelompok (`(Same Class)` dan `(Cross-Class)`) murni berupa teks inline tanpa kotak border atau latar pill.
  - **CTA Ghost-to-Solid**: Tombol aksi `QUICK MERGE ALL GROUPS` dan `Resolve All Duplicates` mengikuti aturan baku Standby Ghost Outline -> Hover Solid Matte Yellow, font-size 14px / 12px.
- **Disambiguasi Relasi Foreign Key Database (PostgREST Disambiguation SSOT)**:
  - Karena tabel `students` memiliki 2 foreign key ke `batches` (`batch_id` dan `original_batch_id`), seluruh kueri join PostgREST wajib mendisambiguasi relasi secara eksplisit: `batches!batch_id(...)` dan `original_batches:batches!original_batch_id(...)`.

## 2.4 Class and Level Assignment
Classes are assigned to a **Level**. Students/Batches progress through Levels.

### 2.4.1 Level Promotion & Passing Threshold Invariant (SSOT Aturan Baku Promosi Level)
- **Syarat Kelulusan Promosi (Passing Threshold)**: Kelayakan kenaikan level (`isEligibleNext` / tombol `NEXT` / `STEP UP`) WAJIB merujuk 100% pada batas kelulusan resmi TopsCore, yaitu **skor $\ge 60\%$** (**Grade C — Good** pada sistem pewarnaan 5-tingkat dinamis SSOT per §2.10) atau `min_score` pada metadata tes, dispensasi administratif resmi (**Grade F** / `is_forgiven = true`), atau Remedial yang diselesaikan (**Grade R**).
- **Pengecualian Mutlak Basic English & GFS pada Nilai Akhir & Kenaikan Step CEC (Non-Gating Subjects SSOT per DECISION-092)**:
  - Mata pelajaran **Basic English** (`CAMP-1BASIC` / `BSC` di **1st Step**) dan **GFS / Grammar for Speaking** (`CAMP-2GFORS` / `GFS` di **2nd Step**) bersifat **pendukung / diagnostik** dan **MUTLAK TIDAK MENJADI SYARAT** dalam:
    1. Kalkulasi Rata-rata Nilai Akhir Step (`AVG` / `stepSummaries[step].stepAvg`),
    2. Kalkulasi Nilai Komposit Transkrip / Sertifikat Akhir (*Official Certificate Composite Average*), maupun
    3. Syarat Kenaikan Step / Level di CEC (`isEligibleNext` / tombol `STEP UP` / `STEP UP ALL`).
  - Nilai ujian Basic English maupun GFS tetap dicatat pada rapor dan log akademik sebagai referensi tutor/admin, namun ketidaklulusan atau ketidakhadiran pada dua kelas ini dilarang menghalangi kenaikan step siswa CEC.
- **Eksklusivitas CBT 1st Step (Basic English Only CBT Invariant)**:
  - Pada **1st Step (`CAMP-1*`)**, **satu-satunya kelas berbasis CBT (`System`) adalah Basic English (`CAMP-1BASIC`)**. Kelas **1st Step Vocabulary (`CAMP-1VOCAB`)**, Storytelling, Grammar, dan Speaking dijalankan secara **Manual** (tidak menggunakan tes CBT di tabel `tests`).
  - Oleh karena itu, kelayakan kenaikan **1st Step $\to$ 2nd Step** (`isEligibleNext`) dievaluasi dari 4 mata pelajaran inti manual pada `stepSummaries[1]` (**Vocabulary, Storytelling, Grammar, Speaking** masing-masing $\ge 60\%$), dengan tetap mengecualikan Basic English.
- **Mutlak Nol Angka Ambang Batas Arbitrer pada Promosi**: DILARANG KERAS menggunakan angka ambang batas arbitrer atau hardcoded di luar SSOT (seperti angka liar `70%` untuk menahan kenaikan level). Siswa yang telah mencapai ambang kelulusan resmi **$\ge 60\%$** (**Grade C — Good** pada sistem dinamis SSOT per §2.10) telah resmi lulus dan mutlak berhak dipromosikan bersamaan tanpa ada yang tertahan.
- **Pembedaan Ranah Baku (Vocabulary Tasks vs Theme Exams/Promotion SSOT)**:
  - **Aturan Baku Kelas VOCABULARY**: Per `DECISION-100`, batas kelulusan default seluruh kelas/tes (termasuk Vocabulary Tasks & Exams) adalah **`60%` (Grade C)** dan default repetisi tugas di **CEC (serta Evnikom)** adalah **`3x`** (dinamis `1–7` per kelas/tes melalui `site_settings` `class_test_settings_<classId>`). Konfigurasi historis `7x7` / `70%` (`DECISION-084`) hanya berlaku bila dioverride secara eksplisit pada metadata kelas/tes terkait.
  - **Isolasi Domain Multi-Kelas (Multi-Class Scope Invariant)**: Aturan 7x7 minimal 70% ini **HANYA BERLAKU UNTUK KELAS VOCABULARY**. Setiap jenis kelas di TopsCore (Speaking, Storytelling, Grammar, Basic, dll.) memiliki passing grade, modalitas evaluasi, dan struktur tugasnya masing-masing. Sistem secara tegas membedakan aturan per-kelas melalui kode kelas, kode tes, dan metadata kurikulum agar tidak terjadi kerancuan antar-kelas.
- **Keselarasan Roster & Batch**: Seluruh siswa dalam batch yang telah menyelesaikan ujian levelnya dengan status lulus/forgiven berhak dipromosikan bersamaan ke level berikutnya agar tidak terjadi ketimpangan level antar-siswa dalam satu rombongan belajar.

### 2.4.2 Non-Level Programs (Level 0 / Tampilan Angka 0) & Alumni (Level X) Architecture (SSOT)
- **Program Tanpa Jenjang (Non-Level Programs / Level 0)**: Program yang sejak awal tidak memiliki jenjang bertahap (seperti seluruh program pada institusi TOP: Evnikom, Sheraton, Tamata) menggunakan entitas Level 0 di database (`level_number = 0`, nama `'Non-Level'`).
- **Tampilan Visual Kolom Level (`0`) vs Baris Metadata Siswa (Metadata Year SSOT)**:
  - Pada seluruh tabel workstation admin (kolom `LVL`), filter dropdown, dan modal, Level 0 ditampilkan sebagai angka **`0`** (bukan tanda strip `—`). Tanda strip `—` hanya digunakan sebagai representasi data kosong/belum ditentukan (`null`/`undefined`).
  - **Baris Metadata Profil Siswa**: Khusus pada baris metadata identitas di kartu profil siswa dashboard dan hasil ujian (`#welcome-meta-wrapper`, `#meta-lvl`), entitas Level 0 pada program Non-Level (institusi TOP) **DITAMPILKAN SEBAGAI TAHUN ENROLLMENT / TAHUN ANGKATAN (misal: `2026`)** menggantikan teks "LEVEL 0" atau "NO LEVEL" (`TOP • SHERATON • SH-26 • 2026`).
- **Aturan Penamaan Kelas & Kode Kelas (Zero-Level Omission Invariant)**: Pada program tanpa jenjang, segmen level ordinal pada nama kelas dan kode kelas ditiadakan karena kurikulumnya tidak bertingkat:
  - **Nama Kelas**: `Evnikom Vocabulary`, `Sheraton Vocabulary`, `Tamata Vocabulary` (dilarang menggunakan `1st`).
  - **Kode Kelas**: `EVNK-VOCAB`, `SHRT-VOCAB`, `TPTC-VOCAB` (dilarang menggunakan `EVN-1VOCAB`).
- **Aturan Penamaan & Kode Tes Level 0 (Uniform Level-Prefixed SSOT per DECISION-061 & DECISION-077)**: Selaras dengan kurikulum berjenjang (`1...`, `2...`, `3...`), kode tema dan topik pada Level 0 wajib ber-prefix angka **`0`** (`0G1`, `0G2`, `0A1`, `0G`, `0A`) untuk menjaga keseragaman format kode di seluruh modul:
  - **Judul Tes**: `Evnikom Vocabulary Task 0G1 - Time Name`, `Evnikom Vocabulary Exam 0G - General`, `Sheraton Vocabulary Task 0A1 - Pre-Test`.
  - **Kode Tes**: `EVNK-VCB-0G1-TASK`, `EVNK-VCB-0G-EXAM`, `SHRT-VCB-0A1-TASK`, `TPTC-VCB-0A1-TASK`.
- **Peniadaan Tombol Promosi**: Siswa pada program Non-Level tidak memiliki tombol `LEVEL UP` karena kurikulum mereka adalah program tunggal selesai (*single-tier completion*).
- **Status Alumni Institusi TOP**: Siswa pada program institusi TOP (Evnikom, Sheraton, Tamata) yang telah menyelesaikan seluruh kurikulum programnya **resmi berstatus ALUMNI (`program_status = 'ALUMNI'`)**, karena tata kelola institusi TOP berbeda dengan CEC (Camp yang bertingkat Level 1–3). Alumni institusi TOP dapat mengakses kembali untuk meninjau (*review*) kelas-kelas yang telah mereka selesaikan sesuai programnya.
- **Alumni Resmi Menjadi Level X (Grade X / Simbol `X`)**: Siswa yang telah lulus dari Level 3 resmi berstatus **Level X** (`level_number = 99` di database, badge bertuliskan **`X`**, `program_status = 'ALUMNI'`). Warna badge Level X di tabel workstation dan dashboard secara dinamis mengikuti nilai kelulusan akhir siswa (Grade Color SSOT). Alumni mutlak TIDAK menggunakan angka level 0.

### 2.4.3 Dual-Tenant Step vs Level Terminology SSOT (CEC Step vs TOP Level)
- **Institusi CEC (Cake English Course) — Kurikulum Berjenjang STEP**:
  - Seluruh antarmuka, judul rapor, filter, dan tombol promosi untuk institusi CEC **MUTLAK MENGGUNAKAN ISTILAH `STEP`**:
    - Jenjang 1: **`1st Step`**
    - Jenjang 2: **`2nd Step`**
    - Jenjang 3: **`3rd Step`**
  - **Header Kolom Tabel Rapor & Siswa**: Menggunakan **`STEP`** (isinya: `1st`, `2nd`, `3rd`).
  - **Tombol Promosi Kenaikan Jenjang**: Menggunakan **`STEP UP`** (atau `NEXT STEP`).
  - **Kelulusan Akhir 3rd Step**: Resmi menjadi **`Alumni` (Level X / Grade X)**.
- **Institusi TOP (Top English Class) — Program Vokasi LEVEL**:
  - Untuk institusi TOP (Evnikom, Sheraton, Tamata), istilah jenjang **TETAP MENGGUNAKAN `LEVEL`**:
    - Entitas database: **`Level 0`** (`level_number = 0`).
    - Header kolom tabel: **`LVL`** (menampilkan angka **`0`** sesuai DECISION-066).
    - Bersifat program tunggal selesai (*single-tier completion*) tanpa tombol Step Up/Level Up, langsung lulus berstatus **`Alumni`**.

## 2.5 Test Auto-Assignment (Level-Centric)
Tests (Tasks & Exams) are created within a Class. Because that Class belongs to a Level, the system automatically assigns the test to any Batch/Student that has unlocked that Level. Batches inherit tests automatically based on their current Level.

### 2.5.1 Class Code Standard Formula (PROGRAM-LEVELCLASS SSOT)
- **Formula Baku**: `PROGRAM-LEVELCLASS` (contoh bertingkat: `CAMP-3VOCAB`, `CAMP-1BASIC`, `CAMP-2SPEAK`, `CAMP-1STORY`, `CAMP-2GRAM`).
- **Daftar Singkatan Resmi Kelas (Universal 5-Letter Class Modality Standard)**:
  - Vocabulary: **`VOCAB`** (Kode Tes: **`VCB`**)
  - Speaking: **`SPEAK`** (Kode Tes: **`SPK`**)
  - Storytelling: **`STORY`** (Kode Tes: **`STR`** — strictly `STR`, menggantikan kode lama `STT`/`STY`)
  - Grammar: **`GRMMR`** (Kode Tes: **`GRM`**)
  - Basic English: **`BASIC`** (Kode Tes: **`BSC`** — strictly 1st Step only)
  - Grammar for Speaking: **`GFORS`** (Kode Tes: **`GFS`** — 2nd Step)
  - Pronunciation: **`PRONC`** (Kode Tes: **`PRN`** — 3rd Step)
- **Segmen 1 (PROGRAM)**: Singkatan 4-huruf resmi program belajar (`CAMP` untuk Camp, `EVNK` untuk Evnikom, `SHRT` untuk Sheraton, `TPTC` untuk Tamata).
- **Separator**: Tanda hubung (`-`).
- **Segmen 2 (LEVELCLASS)**: Angka level belajar murni langsung digabung dengan singkatan kelas tanpa spasi dan tanpa huruf 'L' (misal `3VOCAB`, `1BASIC`, `1STORY`, `2SPEAK`).
- **Pengecualian Program Tanpa Jenjang (Level 0 / Zero-Level Omission Invariant)**: Pada program yang tidak memiliki jenjang (seperti seluruh program institusi TOP: Evnikom, Sheraton, Tamata), angka level **wajib ditiadakan (dianggap kosong)** sehingga formulanya murni `PROGRAM-CLASS` (contoh: `EVNK-VOCAB`, `SHRT-VOCAB`, `TPTC-VOCAB`). Dilarang mencantumkan angka 1 (`EVNK-1VOCAB`).
- **Item Bank Namespace Isolation**: Setiap butir soal di bank soal (*Item Bank*) wajib terikat pada metadata `class_type` / `modality` dan `level` yang bersangkutan. Soal Vocabulary murni berada di bank VCB, soal Storytelling di bank STR, dan soal Speaking di bank SPK; mutlak dilarang mencampur bank soal antar modalitas kelas yang berbeda.
- **Invarian Format**: Disimpan di database `classes.code` dan ditampilkan seragam pada tabel workstation, modal, dan export.

### 2.5.2 Class Lobby Cumulative Access & Dashboard Class-Scoped Architecture (SSOT)
- **Class Lobby Cumulative Access**: Siswa memiliki akses kumulatif ke seluruh kelas dari level yang telah dibuka (`cLvlNum <= studentLevelNum`). Kelas level sebelumnya ditampilkan di Class Lobby dengan status Completed (100% ★). Landing default saat login memprioritaskan kelas level aktif saat ini (`cLvlNum === studentLevelNum`).
- **Alumni Read-Only / Review Mode Invariant**: Akun siswa berstatus ALUMNI (`program_status = 'ALUMNI'` / Level X) yang mengakses Class Lobby dan membuka kelas atau tes yang telah diselesaikan **MURNI BERSTATUS READ-ONLY (REVIEW MODE)**. Tombol submit/retake dikunci; Alumni dapat meninjau materi dan riwayat jawaban tanpa risiko mengubah atau menimpa skor kelulusan historis yang telah diraih secara permanen.
- **Dashboard Class-Scoped Architecture**: Seluruh metrik di Dashboard Siswa (Grade Card [GRADE, GRADE DESCRIPTION, RATE], Hero Card tier aura/score, My Rank / Standings, Completed Tests table, dan Next Assignment) merepresentasikan **hanya kelas yang sedang dipilih (`window._selectedClassId`)**.
- **Completed Tests Table Invariant**: Tabel Completed Tests menampilkan seluruh tes yang telah diselesaikan pada kelas terpilih, baik formative Task maupun milestone Exam. Total count badge mencerminkan jumlah seluruh tes selesai di kelas tersebut.

### 2.5.3 Class Modality Inheritance & Strict Cross-Class Gating Invariant (Triple-Lock SSOT)
- **Modality Inheritance Principle**: Setiap jenis kelas (Class Modality) mendefinisikan kontrak aturan evaluasi, engine modul, passing grade, dan struktur tes yang berlaku mengikat **DI SELURUH LEVEL** kelas tersebut. Level hanya membedakan materi dan tingkat kesulitan, bukan mengubah aturan dasar modalitas.
- **Cross-Level Consistency Invariant**: Vocabulary Level 1, Level 2, dan Level 3 menggunakan aturan evaluasi yang identik (7×7 repetisi, modul M2/M3/M4, passing exam 60%). Perbedaan level HANYA pada konten kurikulum (topik, tema, kosakata), bukan pada engine evaluasi atau ambang kelulusan.
- **Triple-Lock Gating Invariant**:
  - **Lapis 1 — SSOT Contract** (Rules): Modul evaluasi terikat eksklusif ke disiplin kelasnya sesuai `DEFAULT_MODULE_CLASS_MAP` dan `CLASS_DISCIPLINES` di `js/admin/modules.js`. Tidak ada modul yang boleh beroperasi di luar domain kelasnya.
    - Vocabulary (semua level): M2 Recognition, M3 Spoken, M4 Written — eksklusif
    - Speaking: M5 Speech, M7 Dialogue — eksklusif
    - Storytelling: M6 Monologue — eksklusif (**Aturan Khusus 2nd Step per DECISION-099**: `minimum_required_score = 40%` dengan skala `0–19%=1/E, 20–39%=2/D, 40–59%=3/C [Lulus], 60–79%=4/B, 80–100%=5/A`; **Daily Task** wajib dinilai jujur A–E tetapi tetap `is_passed = true` jika **Task Completion** tuntas `10/10 soal × >= 30 kata bersih**; **Weekly Exam** wajib minimal **40% / Grade C**; fokus rubrik utama pada **koherensi narasi** dan **penggunaan target kosakata**, serta fallback heuristik `js/storytelling-eval.js` dilarang menggelembungkan nilai).
    - Basic English: M1 Description — eksklusif
    - Grammar: M1 Description (shared with Basic, with Grammar-specific rubric)
  - **Lapis 2 — UI Gating** (Frontend): `auto-gen-modal.js` membaca modality kelas aktif via `inferClassModality()` dan menampilkan **modality badge** di header wizard serta **Non-Vocabulary Notice** untuk kelas non-Vocabulary yang mengarahkan admin ke pembuatan tes manual. Modul dari disiplin lain tidak ditampilkan.
  - **Lapis 3 — Backend Guard** (Edge Function): `evaluate-test/index.ts` memanggil `validateModuleClassBinding()` yang menolak request jika `CanonicalModuleType` tidak sesuai `classDiscipline` yang diinfer dari `classCode`. Cross-class module injection dihentikan di server.
- **Inferensi Class Modality dari Kode Kelas (Code-Based Inference SSOT)**: Karena tabel `classes` tidak memiliki kolom `class_type`, sistem WAJIB menginfer modality dari segmen kode kelas menggunakan pola resmi:
  - Kode mengandung `VCB` atau `VOCAB` → `VOCABULARY`
  - Kode mengandung `SPK` atau `SPEAK` → `SPEAKING`
  - Kode mengandung `STR`, `STT` (legacy), atau `STORY` → `STORYTELLING`
  - Kode mengandung `GRM` atau `GRAM` → `GRAMMAR`
  - Kode mengandung `BSC` atau `BASIC` → `BASIC`
  - Kode mengandung `PRN` atau `PRON` → `PRONUNCIATION`
  - Kode mengandung `GFS` → `GFS`
  - Tidak dikenali → fallback `VOCABULARY` (safe default, logged as warning)
  - Fungsi canonical: `detectClassDiscipline()` di `js/grading.js` adalah satu-satunya referensi inference; `inferClassModality()` di `auto-gen-modal.js` adalah mirror lokal tanpa import circular.
- **Modality Color Identity SSOT** (di seluruh permukaan UI):
  - Vocabulary: `var(--grade-b)`
  - Speaking: `var(--primary-tactical)`
  - Storytelling: `var(--grade-d)`
  - Basic English / Grammar / GFS / Pronunciation: Violet (`var(--grade-star)` — Unified Structure & Mechanics color)

### 2.5.4 Room Code Standard Formula (Strict Hyphenated Uppercase SSOT per DECISION-077)
- **Formula Baku Ruangan**: `[TIPE]-[NOMOR/ID]` (Uppercase, zero-space, single hyphen).
- **Ruang Kelas (Classrooms)**: `R-101`, `R-102`, `R-103`.
- **Laboratorium Bahasa (Language Labs)**: `LAB-01`.
- **Aula & Hall (Assembly/Training Halls)**: `HAL-0A`, `HAL-0B`, `HAL-0C`.
- **Invarian Format**: Dilarang keras menggunakan format spasi (`R 101`, `Hall A`, `Executive Hall A`), format tanpa pemisah (`LAB1`, `HALLA`), atau huruf kecil (`r-101`). Pada kolom tabel admin workstation (`ROOM`), dropdown edit mode, modal, dan export, seluruh ruangan wajib dirender dengan kode kanonikal ini secara seragam dan konsisten.

### 2.5.5 Tutor Code Standard Formula (Strict 3-Letter Uppercase SSOT per DECISION-078)
- **Formula Baku Tutor**: `T-[3-HURUF]` (Prefix `T-` diikuti tepat 3 huruf kapital singkatan nama/panggilan tutor, zero-space, single hyphen).
- **Invarian Format**: Dilarang menggunakan angka (seperti `T-01`), spasi (`T TOP`), atau huruf kecil (`t-top`).
- **Daftar Kode Resmi Tutor**:
  - Mr. Top (Taufan Hadi): **`T-TOP`**
  - Mr. Am (Muhammad Amrullah): **`T-AMR`**
  - Miss Gelis (Elysa Supiani): **`T-ELY`**
  - Miss Nizan: **`T-NIZ`**
  - Miss Amel (Amelia): **`T-AME`**
  - Miss Cita (Cita): **`T-CIT`**
  - Miss Qori' (Siti Qori' Atun Hizbaeni - TOP): **`T-QOR`**
- **Tampilan Antarmuka & Pemilihan Tutor**: Kode tutor secara khusus diperuntukkan bagi sistem dan tabel `FACULTY & TUTORS` (kolom `CODE`, 55px monospace bold `#f8fafc`). Untuk dropdown pemilihan tutor pada jadwal/Academic Classes Matrix, tampilan tetap menggunakan nama/nickname tutor (`Mr. Top`, `Miss Gelis`, `Mr. Am`, `Miss Qori'`) agar ramah pengguna (*clean & friendly callouts*), serta didukung input field uppercase pada modal Add & Edit Tutor.

### 2.5.6 Two-Tier Evaluation Architecture: Class-Daily Formative vs Batch-Weekly Report SSOT (DECISION-082)
- **Lapis 1 — Harian (Daily Formative / Tasks / Repetitions / Practice — Domain C Exclusivity)**:
  - Seluruh tugas formatif harian, repetisi kosakata (7×7 Words & Phrases), latihan dialog, dan latihan harian per pertemuan **EKSKLUSIF BERADA DI DALAM KELAS (DOMAIN C)**.
  - Berfungsi sebagai tempat latihan, pembentukan skill, dan *gating* (prasyarat) untuk membuka akses Ujian Mingguan.
  - **Mutlak Dilarang Masuk ke Rapor Siswa di Domain B**: Nilai latihan harian tidak pernah dicatat atau ditarik ke dalam tabel Rapor Siswa (`Student's Report`), agar kesalahan dalam proses latihan tidak merugikan capaian resmi siswa.
- **Lapis 2 — Mingguan & Periodik (Weekly Milestone & Periodic Exams — Domain B Aggregation)**:
  - Ujian resmi berkala (*Milestones*: `EX-1, EX-2, EX-3, EX-4`) dikerjakan di dalam kelas, dan hasil nilai ujian resmi inilah yang **DITARIK KE DOMAIN B (RAPOR SISWA / STUDENT'S REPORT)**.
  - Di Domain B, nilai ujian-ujian tersebut diagregasi menjadi Nilai Akhir mata pelajaran (**`SCORE`**, menggantikan singkatan lokal NA/TOTAL), dan seluruh SCORE mata pelajaran dirangkum menjadi **`AVG` (Average)** untuk menentukan kelulusan level / promosi rombongan belajar.
- **Peran Kolom OVERALL di Domain C**: Kolom `OVERALL` (`PTS` dan `GRD`) pada pojok kanan tabel Domain C adalah rekapitulasi poin mentah kumulatif dan grade akhir khusus untuk satu mata pelajaran tersebut, yang menjadi cerminan Nilai Akhir kelas (`SCORE`) yang dialirkan ke Domain B.

### 2.5.7 Universal Table Column Ordering & Zero Header-Repetition Invariant (SSOT per DECISION-079)
1. **Aturan Baku Penempatan Kolom KODE (Code Column Positioning Invariant)**:
   - **Tabel Berkolom Nomor/Urutan (`#`, `NO`, `LVL`)**: Kolom yang memuat **KODE (`CODE`, `CLASS CODE`, `TEST CODE`)** WAJIB diletakkan **TEPAT SETELAH kolom penomoran tersebut** sebelum kolom nama (`[NO / LVL] | [CODE] | [NAME] | ...`).
   - **Tabel Tanpa Kolom Nomor**: Kolom **`CODE`** WAJIB diletakkan sebagai **kolom pertama (paling kiri)** di tabel tersebut (`[CODE] | [NAME] | ...`).
   - **Penerapan Resmi**:
     - *Academic Classes Matrix*: `LVL | CODE | CLASS NAME | DAY | START | END | ROOM | TUTOR | STD | RATE | STATUS`.
     - *Faculty & Tutors*: `CODE | PIC | NAME | DoB | AGE | ACT`.
     - *Camp Rooms & Venues*: `CODE | ROOM NAME | CAP | TYPE | ACT`.
2. **Zero Header-Repetition in Data Cells (Header/Data Non-Redundancy SSOT)**:
   - Dilarang keras mengulang teks atau kata yang sudah tercantum di judul header kolom ke dalam isi sel data tabel.
   - **Penerapan Resmi pada Kolom BATCH**: Jika header kolom tabel adalah **`BATCH`**, maka isi sel kolom mutlak hanya menampilkan angka/nama pengenal murni (`135`, `134`, `123`, `EV07`), DILARANG menambahkan awalan kata "Batch" (`Batch 135`, `Batch 134`) karena menciptakan redundansi visual (*visual clutter*). Seluruh awalan `Batch ` wajib di-strip secara konsisten.

### 2.5.8 Authoritative Multi-Level Assessment & Exam Regulations (SSOT per DECISION-078)
Sistem evaluasi akademik TopsCore LMS mengikat pada struktur titik pengujian dan 2 penilaian akhir resmi (dokumentasi lengkap di `docs/EXAM_ASSESSMENT_REGULATIONS.md` dan modul workstation `room.html#exam-rules`):
1. **Diagnostic Phase (Placement Test)**:
   - 3 Indikator Baseline: Speaking (0–25), Vocabulary Baseline (Target awal: 30 kata), Grammar Baseline (Target awal: 25 poin).
   - Diujikan 1 kali di awal masuk camp melalui wawancara langsung 1-on-1 dengan penguji.
2. **1st Step (Bulan ke-1 / Level 1) — Total 52 Titik Data**:
   - Presensi Harian: 40 sesi (Senin–Jumat, 2 sesi/hari = 10 sesi/minggu).
   - Vocabulary Mastery (Target Kumulatif): 4 kali (W1: 60–90 kata, W2: 120–210 kata, W3: 180–300 kata, W4: 240–450 kata). Evaluasi mingguan; capaian di bawah target minimum ditandai merah.
   - Grammar Mastery: 2 kali (W1: 8–15 poin, W2: 12–20 poin).
   - Basic English Test: 2 kali (W1 & W2: skala 60–100). *(Catatan: Dicatat untuk pemantauan, tidak masuk rata-rata `AVG` Step maupun syarat kenaikan Step 1 $\to$ Step 2).*
   - Speaking Practice (Telling Story): 4 kali (W1, W2, W3, W4; 10–25 poin, rubrik skala 1–5).
3. **2nd Step (Bulan ke-2 / Level 2) — Total 51 Titik Data**:
   - Presensi Harian: 40 sesi (2 sesi/hari).
   - Vocabulary Mastery (Intermediate): 4 kali (W1: 75–120 kata, W2: 155–280 kata, W3: 235–440 kata, W4: 315–600 kata). Pemantauan repeater terisolasi.
   - Advanced Grammar Mastery: 2 kali (W1: 10–30 poin, W2: 17–30 poin).
   - GFS (Grammar for Speaking): 2 kali (W1 & W2: 12–20 poin). Mengukur penerapan tata bahasa langsung dalam percakapan. *(Catatan: Dicatat untuk pemantauan, tidak masuk rata-rata `AVG` Step maupun syarat kenaikan Step 2 $\to$ Step 3).*
   - Speaking Practice (Telling Story): 3 sesi utama (W1, W2, W3; 12–25 poin / rubrik 1–5).
4. **3rd Step (Bulan ke-3 / Level 3) — Total 11 Titik Nilai Akademik (+ 40 Sesi Presensi)**:
   - Vocabulary Mastery (Advanced / Tertinggi): 4 kali (W1: 90–150 kata, W2: 215–400 kata, W3: 340–650 kata, W4: 415–800 kata).
   - Complex Grammar Mastery: 2 kali (W1 & W2: 8–15 poin).
   - Pronunciation Mastery: 2 kali (W1 & W2: ketepatan bunyi fonetik dan intonasi kata).
   - Speaking Practice: 3 sesi (W1, W2, W3: evaluasi kelancaran dan tolak ukur kesiapan Ujian Akhir).
5. **Dual Final Evaluations (2 Penilaian Akhir Independen — Total 8 Parameter)**:
   - **1. Final Exam (Panel 1: Main Examiner / Penguji Utama)**:
     - 4 Parameter: Fluency (25), Pronunciation (25), Idea/Content (25), Grammar (25). Maksimal: **100 Poin**.
   - **2. Final Practice (Panel 2: Speaking Tutor / Tutor Pendamping)**:
     - 4 Parameter: Fluency (25), Pronunciation (25), Grammar (25), Comprehension (25). Maksimal: **100 Poin**.
   - Evaluasi tatap muka individual dengan topik/pertanyaan spontan; penilaian kedua panel bersifat independen tanpa saling mempengaruhi, dihitung rata-rata untuk sertifikat kelulusan.
6. **Rubrik Baku Speaking & Telling Story (4-Pillar SSOT per `DECISION-101`)**:
   - Seluruh evaluasi speaking (Storytelling & Final Exam `MAIN EXAMINER` / `SPEAKING TUTOR`) menggunakan **4 pilar setara (25% masing-masing)**: **`F&C`** (Fluency & Coherence), **`GRM`** (Grammar), **`VCB`** (Vocabulary / Lexical Resource), dan **`PRN`** (Pronunciation). *(Skala deskriptif historis 1–5 Telling Story tetap menjadi referensi rubrik progresif mingguan.)*

## 2.6 Test Naming & Code Standard Formula (SSOT)
Sistem identitas tes di TopsCore secara resmi HANYA menggunakan 2 identitas baku: **Test Code (`shell_code`)** dan **Test Name (`title`)**. Istilah `display_name` ditiadakan secara permanen agar tidak menimbulkan ambiguitas dan tumpang tindih.

### 2.6.1 Test Code Formula (`shell_code` — Machine & Admin SKU)
- **Formula Baku 4-Blok Simetris**: `PROGRAM-LEVEL_CLASS-CODE-TYPE` (SSOT per DECISION-077)
- **Segmen 1 (PROGRAM)**: Singkatan resmi 4-huruf program belajar (`CAMP` untuk Camp, `EVNK` untuk Evnikom, `SHRT` untuk Sheraton, `TPTC` untuk Tamata).
- **Segmen 2 (LEVEL_CLASS)**: Angka level belajar langsung digabung dengan 3-huruf singkatan kelas **tanpa huruf 'L'** (misal `3VCB` untuk Level 3 Vocabulary, `2VCB` untuk Level 2 Vocabulary, `2SPK` untuk Speaking, `1STR` untuk Storytelling [strictly `STR`]). Meniadakan huruf 'L' mencegah kerancuan tipografi font (seperti `L1` vs `11` vs `I1`). Pada program Non-Level (Level 0), segmen level pada singkatan kelas ditiadakan sehingga murni 3-huruf (`VCB`, `SPK`), sedangkan nomor level `0` disematkan pada segmen kode (Segmen 3: `0G1`, `0G`, `0A1`).
- **Segmen 3 (CODE)**:
  - Untuk Task: Kode tema dan nomor topik (misal `A1`, `A2`, `B1`, ..., `D4`, atau `0G1`, `0G2`, `0A1` untuk Level 0).
  - Untuk Exam: Huruf tema tunggal (misal `A`, `B`, `C`, `D`, atau `0G`, `0A` untuk Level 0).
- **Segmen 4 (TYPE)**: Strictly `TASK` atau `EXAM`.
- **Contoh Resmi**:
  - `CAMP-3VCB-A1-TASK` (Camp Level 3 Vocabulary Topic A1 Task)
  - `CAMP-3VCB-A-EXAM` (Camp Level 3 Vocabulary Theme A Exam)
  - `CAMP-3VCB-D-EXAM` (Camp Level 3 Vocabulary Theme D Exam)
  - `CAMP-2VCB-B2-TASK` (Camp Level 2 Vocabulary Topic B2 Task)
  - `CAMP-2SPK-A1-TASK` (Camp Level 2 Speaking Topic A1 Task)
  - `CAMP-1BSC-A-EXAM` (Camp Level 1 Basic English Theme A Exam)
  - `CAMP-1STR-A1-TASK` (Camp Level 1 Storytelling Topic A1 Task)
  - `EVNK-VCB-0G1-TASK` (Evnikom Level 0 Vocabulary Topic 0G1 Task)
  - `EVNK-VCB-0G-EXAM` (Evnikom Level 0 Vocabulary General 0G Exam)
  - `SHRT-VCB-0A1-TASK` (Sheraton Level 0 Vocabulary Topic 0A1 Task)
  - `TPTC-VCB-0A1-TASK` (Tamata Level 0 Vocabulary Topic 0A1 Task)

### 2.6.2 Test Name Formula (`title` SSOT)
- **Formula Baku Terpadu (Natural English Flow)**:
  ```text
  [LEVEL_ORDINAL] [CLASS_NAME] [TASK/EXAM] [CODE] - [TOPIC/THEME_NAME]
  ```
  - **Bebas Simbol Asing**: Tidak menggunakan kurung siku `[ ]` ataupun titik tengah `·`. Mengalir alami sesuai standar bahasa Inggris akademik.
  - **Task Standar**: `2nd Vocabulary Task A1 - Greetings & Basics`, `2nd Vocabulary Task B1 - Podcast Hosting & Introduction`, `3rd Vocabulary Task A1 - Job Hunting & Application`, `2nd Public Speaking Task A1 - Introduction & Delivery`.
  - **Exam Standar**: `2nd Vocabulary Exam D - Cooking Class`, `3rd Vocabulary Exam A - World of Work`, `1st Vocabulary Exam A - Foundational Communication`.
  - **Program Tanpa Jenjang (Level 0 per DECISION-061)**: Segmen `[LEVEL_ORDINAL]` ditiadakan (karena kurikulum tidak bertingkat), namun kode tetap menyertakan prefix `0` (`0G1`, `0G`, `0A1`): `[CLASS_NAME] [TASK/EXAM] [0_CODE] - [TOPIC/THEME_NAME]` (contoh: `Evnikom Vocabulary Task 0G1 - Time Name`, `Evnikom Vocabulary Exam 0G - General`, `Sheraton Vocabulary Task 0A1 - Pre-Test`). Dilarang mencantumkan kata `1st` pada judul tes program tanpa jenjang.
- **Universal 2-Line Test Title Architecture (SSOT Tampilan Card Dashboard & Header)**:
  Tampilan kartu ujian (Dashboard Next Assignment Hero Card) dan header ruang ujian dirender menjadi **2 Baris Terpisah** via pemisah ` - `:
  - **Baris 1 (Jenis & Kode Tes)**: Pada Dashboard & Ruang Ujian (`test.html`) yang sudah memiliki header kelas di atasnya, digunakan `[TASK/EXAM] [CODE]` (misal `Task A1`, `Exam A`, `Exam D`) tanpa mengulang nama kelas (*Zero Class Redundancy*). Khusus pada **Result Page (`result.html` — §2.41)** yang tidak memiliki ambient class header, Baris 1 menampilkan judul tipe autentik sebelum tanda ` - ` (`3rd Vocabulary Task B1`) tanpa `text-transform: uppercase`. Keduanya tebal (Inter 800) dengan warna putih bersih (`#FFFFFF` / `#F8FAFC`).
  - **Baris 2 (Nama Tema dan/atau Topik)**: `[NAMA_TEMA/TOPIK]` (misal `Greetings & Basics`, `Travel Planning, Flights & Accommodation`, `World of Work`, `Cooking Class`). Ditampilkan di baris kedua secara mandiri dengan aksen Tactical Blue (`#38bdf8`) atau Slate Cerah (`#cbd5e1`), casing alami tanpa pemaksaan huruf kapital (*no forced uppercase*), dan tanpa pemotongan teks atau elipsis (*zero truncation*).
- **Unifikasi Mutlak**: Tidak boleh mencantumkan kata `Words` atau `Phrases` di judul karena materi sudah disatukan (*Unified Topic Package* per DECISION-034).
- **Peniadaan `display_name`**: Seluruh referensi display name dihilangkan. Database dan sistem hanya mengenal `title` sebagai nama tes dan `shell_code` sebagai kode tes.

## 2.7 Module Progression & Prerequisites
Dynamic prerequisites supporting 0 to N parent modules with minimum score thresholds. Report cards store HIGHEST score. Global average counts unattempted available modules as 0.

### 2.7.1 Vocabulary Class Repetitive Mastery & Synchronization Safeguards (SSOT)
> **Ruang Lingkup Khusus (Vocabulary Domain Contract)**: Sub-aturan 7x7 repetisi dan ambang batas kelulusan tugas per-attempt 70% di bawah ini adalah **aturan baku khusus kurikulum kelas VOCABULARY**. Kelas-kelas modalitas lain (Speaking, Storytelling, Grammar, dll.) beroperasi dengan rubrik, durasi, dan sistem penilaian tersendiri sesuai modalitas pembelajarannya.

- **Struktur Repetisi Dinamis (Default `DECISION-100`: `CEC` / `Evnikom` = `3x`, Range `1–7`)**: Setiap tugas topik terpadu (*Unified Topic Task*, seperti pada Level 3 Vocabulary) dapat dikonfigurasi dinamis `1–7` repetisi per komponen (`Words` & `Phrases`) melalui `site_settings` (`class_test_settings_<classId>.taskRepetitions`); pada mode penuh 7×7, totalnya `14` (`7 Words + 7 Phrases`).
- **Penyebut Matriks Tugas Workstation (Zero Double-Multiplication SSOT)**: Penyebut target repetisi pada tabel workstation wajib selaras dengan `compTargetReps` aktif tanpa penggandaan ganda:
  - **Topik Terpadu (Unified Words + Phrases)**: Target per topik = `2 × compTargetReps` (mis. `6` pada `3x`, `14` pada `7x`).
  - **Topik Words-Only (Level 2 / Zero-Phrases)**: Target per topik = `compTargetReps` (mis. `3` pada `3x`, `7` pada `7x`).
  - **Self-Normalizing Invariant**: Jika pengaturan `taskRepetitions` di database mewakili total gabungan topik terpadu (mis. `14`), sistem otomatis menetapkan target per komponen setengahnya (`compTargetReps = 7`), mutlak mencegah penyebut membengkak menjadi `28` atau `112`.
- **Level 2 Words-Only Invariant (Zero-Phrases SSOT)**: Kurikulum Level 2 Vocabulary (`CAMP-2VOCAB`) murni memuat **100% Words (nol frase)**. Detail per-topik merender kolom numerik **`1..N`** (bukan `W1..W7`) berisi simbol grade (`★, A–E`) diurutkan **tertinggi → terendah dari kiri ke kanan** (sesuai `js/admin/app.js`). Ujian Level 2 menggunakan 4 kolom standar (`SCR | PTS | GRD | STS`).
- **Invarian Kolom Attempt Query**: Seluruh query yang membaca data `attempts` (pada `api.js` dan `dashboard.js`) **WAJIB MENYERTAKAN** kolom `forgiven_reason`, `is_manual_override`, `forgiven_by`, dan `forgiven_at` agar metadata dispensasi dan repetisi manual selalu terbaca 100% konsisten antara admin dan dashboard siswa.
- **Symmetric Backend Partitioning (`adminApplyForgiven`)**: Penginputan nilai atau repetisi manual gabungan (> 7, misal 14) pada Unified Tasks **WAJIB SECARA OTOMATIS DIPECAH SECARA SIMETRIS** menjadi:
  - 7 repetisi `WORDS` (50 butir soal, passing penguasaan repetisi tugas 70% / Grade C, tag `[Admin] MANUAL_REPS: 7/7 WORDS`).
  - 7 repetisi `PHRASES` (10 butir soal, passing penguasaan repetisi tugas 70% / Grade C, tag `[Admin] MANUAL_REPS: 7/7 PHRASES`).
- **Self-Healing Balancer Invariant (Anti-Blockage Guard)**: Jika terdapat kegagalan pelabelan manual atau attempt tak bertag pada Unified Task di mana kelulusan Words $\ge 14$ sementara Phrases bernilai 0, sistem evaluasi kelulusan di `dashboard.js` (pada Next Assignment Hero Card, Leaderboard Standings, dan Completed Tests Table) **SECARA OTOMATIS MENYEIMBANGKAN** separuh repetisi tersebut ke Phrases (7 Words + 7 Phrases). Menjamin mutlak nol kasus frase hilang, nol chip kosong melompong, dan ruang ujian terbuka seketika (*Zero Exam Blockage*).
- **Automated Verification**: Seluruh proteksi ini dikunci dan diverifikasi oleh suite pengujian otomatis `scripts/test_repetitive_mastery_safeguards.mjs` yang terintegrasi langsung ke dalam `npm run test:fast`.

## 2.8 Overall score
Average of all Tests that are available/takeable under current rules and completed by the Student.

## 2.9 Question scoring & Points (PTS) Half-Up Whole Integer Invariant
- Every question is worth **1 point** (partial credit 0.5 for minor spelling/word form error).
- **Points Half-Up Whole Integer Invariant (Aturan Pembulatan Poin Penuh)**: Seluruh akumulasi poin dan nilai poin siswa/kelas (Theme Exam Points, Overall Points, Class Average Points) yang memiliki desimal **`.5` ke atas WAJIB dibulatkan ke atas** menjadi bilangan bulat penuh via `Math.round()` (misal `274.5` $\rightarrow$ `275`, `257.5` $\rightarrow$ `258`, `225.9` $\rightarrow$ `226`, `473.2` $\rightarrow$ `473`, `814.6` $\rightarrow$ `815`). Tidak boleh ada angka berkoma/pecahan desimal pada kolom dan metrik poin.
- **Ceiling Cap Exception (Pengecualian Batas Maksimal / Star Protection Invariant)**: Sebagai pengecualian tunggal atas pembulatan ke atas, jika nilai poin mendekati poin maksimal sempurna (`points >= maxPoints - 0.5` dan `points < maxPoints`), pembulatan **WAJIB DIBULATKAN KE BAWAH (`Math.floor()`)** (contoh: 49.5 dari 50 poin dibulatkan menjadi **49**, bukan 50). Hal ini secara mutlak melindungi integritas predikat **100% Star (★ / Perfect Mastery)** agar predikat bintang sempurna hanya berhak diraih oleh siswa yang benar-benar 100% tanpa kesalahan ejaan.
- **3-Letter 'PTS' Header Abbreviation Invariant**: Header kolom poin wajib menggunakan singkatan 3-huruf resmi **`PTS`** di seluruh resolusi tabel untuk mencegah tumpang tindih (*anti-crowding / zero text wrapping*).
- **5-Pillar Theme Matrix Compact Header Standards (SSOT)**: Seluruh subheader matriks tema kelas resmi menggunakan format ringkas 3–4 huruf: **`TASK`** (Formative Tasks), **`SCR`** (Exam Score % — menggantikan istilah lama `RATE` per `§0.2.4`), **`PTS`** (Exam Points whole integer), **`GRD`** (Exam Grade), dan **`STS`** (Exam/Administrative Status). Mencegah tumpang tindih teks (*anti-crowding*) pada tabel workstation desktop.
- **Overall Performance 3-Pillar Compact Header Standards (SSOT)**: Subheader performa keseluruhan di sisi kanan tabel resmi menggunakan format ringkas: **`DONE`** (Completion Rate %), **`PTS`** (Total Points whole integer), dan **`GRD`** (Overall Grade). Istilah `DONE` menggantikan `PROGRESS` / `PRGRS` untuk melenyapkan kerancuan dengan istilah Program (`PRG`).

## 2.10 Grade & Dynamic 5-Color Pass-Anchored SSOT
Centralized authoritative grading across both **CEC** and **TOP** (`resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js`; static legacy CEC/TOP percentage tables are superseded and obsolete):

| Symbol | Predicate (Label) | Dynamic Range Formula (Relative to `passMin` & `maxScore`) | Default `%` Range (`passMin = 60`) | TOP Dark / Light (Beverage Palette) | CEC Dark / Light (Beverage Palette) |
|:---:|:---:|:---:|:---:|:---:|:---:|
| ★ | Excellent (Student View / Result: Perfect) | `score >= maxScore` (`100%`) | `100%` | `#22C55E` / `#15803D` (Jade Tea) *(Result: `#C084FC` / `#6B21A8`)* | `#38BDF8` / `#0369A1` (Butterfly Pea) *(Result: `#C084FC` / `#6B21A8`)* |
| A | Excellent | Top 1/3 above pass (`[passMin + 2/3 span, maxScore)`) | `87% – 99%` | `#22C55E` / `#15803D` (Jade Tea) | `#38BDF8` / `#0369A1` (Butterfly Pea) |
| B | Very Good | Middle 1/3 above pass (`[passMin + 1/3 span, +2/3 span)`) | `74% – 86%` | `#6CE615` / `#65A30D` (Matcha) | `#2DD4BF` / `#0D9488` (Mint Tea) |
| C | **Good (Passing Standard)** | First 1/3 from pass line (`[passMin, passMin + 1/3 span)`) | **`60% – 73%`** | `#FACC15` / `#B58900` (Honey) | `#FACC15` / `#B58900` (Honey) |
| D | Enough *(Below Pass)* | Upper 1/2 below pass (`[passMin / 2, passMin)`) | `30% – 59%` | `#F47C2D` / `#EA580C` (Thai Tea) | `#F47C2D` / `#EA580C` (Thai Tea) |
| E | Less *(Below Pass)* | Lower 1/2 below pass (`[0, passMin / 2)`) | `0% – 29%` | `#EF4444` / `#B91C2E` (Red Wine) | `#EF4444` / `#B91C2E` (Red Wine) |

- **Diagnostic Pre-Test (`passMin = null`)**: Displays neutral text (`var(--admin-text-main)`) so diagnostic baselines are never flagged as failing.
- **Test-Specific `passMin`**: Raw-point tests (`3/5`, `8/15`, `10/25`, `60/90`, `200/300`) and CBT tests with custom `minimum_required_score` (e.g., `70%` on Vocabulary Tasks) pass their own `(passMin, maxScore)` to `resolveDynamicTier` / `getGradeColorByScore`, guaranteeing that `passMin` always lands on **Yellow (`C` — `GOOD`)**.

### Unified Color Rules:
- **SSOT One-Touch Global Propagation Protocol ("Rubah Satu Maka Rubah Semua")**:
  - **Semua Merah Ikut Grade E**: Seluruh elemen merah (error, delete, aksi bahaya, `*` wajib, alert kritis) WAJIB merujuk ke Grade E (`--grade-e`, `var(--grade-e)`, `TOPSCORE_COLORS.E`, `.text-fail`).
  - **Semua Kuning Ikut Grade C**: Seluruh elemen kuning (warning, latency alert, draft/pending) WAJIB merujuk ke Grade C (`--grade-c`, `var(--grade-c)`, `TOPSCORE_COLORS.C`, `.text-warning`).
  - **Semua Hijau Ikut Grade A / Star**: Seluruh elemen hijau (sukses, kelulusan, online, published) WAJIB merujuk ke Grade A / Star (`--grade-a`, `--grade-star`, `TOPSCORE_COLORS.A`, `TOPSCORE_COLORS.STAR`, `.text-success`).
  - **Strict No-Hardcoding**: DILARANG mengetik hex mentah lepas. Semua styling wajib memanggil variabel CSS (`--grade-*`, `--clr-*`) atau `TOPSCORE_COLORS` yang otomatis mengikuti **Single Hybrid Light Theme SSOT** (`.agents/rules/ui-invariants.md` §3.5 — Dark Mode & tombol toggle Sun/Moon telah resmi dihapus).
  - **System Chrome & Institutional Accents (Single Hybrid Light — 4 Dark `D1–D4` + 4 Light `L1–L4` Tiers, 2.5% steps)**:
    - **CEC Charcoal**: `D1 #000000 · D2 #111111 · D3 #222222 · D4 #333333` | `L1 #FFFFFF · L2 #F9F9F9 · L3 #F2F2F2 · L4 #ECECEC`.
    - **TOP Deep Petrol Navy / Ice**: `D1 #000000 · D2 #011724 · D3 #022337 · D4 #032F49` | `L1 #FFFFFF · L2 #F6F9FB · L3 #EEF3F6 · L4 #E6EDF1`.
    - **Shared Accent for BOTH CEC & TOP**: **Honey / Grade C** (`#B58900` light / `#FACC15` dark / halo `#FBF3D5`). Zero TOP Rose (`#9F465C`) and zero cyan leaks on TOP chrome (`var(--quad-c)` / `var(--primary-tactical)`).
    - **Extra Beverage Colors**: **Purple Ube Latte** (`#6B21A8` light / `#C084FC` dark — Pillar D, Alumni, **table-only nicknames & `- 123` repeat tags**); **Pink Hibiscus** (`#9D174D` light / `#F9A8D4` dark).
    - **Normal Table Status Text**: Status normal (`Active`, `PIN`, `BTC`) memakai teks netral gelap (`#141414` / `#FFFFFF` di header gelap); hanya status yang butuh perhatian (`Inactive`, `Hold`, `E/D/C`) yang diberi warna semantik.
- **Star (★) System vs Student Result Gimmick**: Nilai 100% di seluruh sistem (Admin, Tutor Desk, Database, Dashboard, Rapor, Sertifikat) mengikuti `var(--grade-a)` (**TOP** `#15803D` Jade Tea; **CEC** `#0369A1` Butterfly Pea) dengan predikat **EXCELLENT**. Warna **Ube Latte Purple (`#6B21A8` / `#C084FC` — `--grade-star`)** (`DECISION-086`) dan predikat **PERFECT** digunakan secara eksklusif untuk selebrasi `100% ★` pada Student Test Result Page (`result.html`), Alumni (`Level X`), serta **table-only nicknames & `- 123` repeat tags**.
- **Universal Cutout Badge Text (Grade C White Text SSOT)**: Teks di atas **Grade C / Honey (`#B58900` / `#FACC15`)** WAJIB **putih murni (`#FFFFFF`)** di seluruh sistem (satu varian tunggal, dilarang teks gelap di atas Grade C). Badge grade padat (`.grade-circle` / `.leaderboard-grade-chip`) memakai teks putih (`#FFFFFF` / `#EEEEEE`).
- **Dynamic Points**: Points (PTS) dynamically follow `getGradeColorByScore()`.
- **Universal Percentage Metrics**:
  - **Positive Metrics (Score, Progress, Pass, Readiness, Accuracy, Attendance, Pacing %)**: Dinamis mengikuti `getGradeColorByScore(percentage)`.
  - **Negative Metrics (Error, Mistake, Fail, Timeout, Retake Rate %)**: Warnanya WAJIB DIBALIK (*Inverted Scale*) via `getInvertedGradeColor(percentage)`.
- **Special Grades & Action Tokens**:
  - **Grade R (Remedial)**: Kuning Sistem (`var(--grade-c)` — **Dark**: `#FACC15`, **Light**: `#B58900` Honey), skor hasil perbaikan capped maksimal 60%.
  - **Grade F (Forgiven / Waiver)**: Merah Sistem (`var(--grade-e)` — **Dark**: `#EF4444`, **Light**: `#B91C2E` Red Wine), dispensasi kelulusan untuk membuka progression.
  - **Grade X / Level X (Alumni Graduation)**: Penanda resmi kelulusan siswa/batch ke status alumni (`level_number = 99`, `program_status = 'ALUMNI'`, simbol `X`). Warna badge `X` di tabel workstation dan dashboard secara dinamis mengikuti nilai kelulusan akhir siswa (Grade Color SSOT). Alumni mutlak dilarang menggunakan angka 0.
- **Proteksi Kolom Nilai (Score Column Lockdown Invariant)**:
  - Kolom nilai (PROGRESS, SCR, PTS, GRADE) terkunci dari Master Edit Mode inline text inputs default.
  - Kolom nilai HANYA dapat diakses dan dimutasi melalui 3 tombol aksi resmi di Sub Panel Student Test and Grade: **Edit Mode (`var(--quad-c)` / `var(--primary-tactical)`)**, **Remedi (Kuning `var(--grade-c)`)**, dan **Forgive (Merah `var(--grade-e)`)**. Hasil pengeditan nilai mendapatkan grade dan warna standar sistem (★, A, B, C, D, E) tanpa token Grade M.
- **Remedial Rules**: Capped at 60%. Letter "R" appears beside Score percentage on result and grade pages.

### 2.10.1 Standar Warna 4-Pillar (ABCD System & ABCD Tema)
Struktur 4 tahap, 4 tema kelas, atau 4 domain navigasi menetapkan palet resmi **Grade E (Red) – Grade C (Yellow) – Grade A (Green) – Purple**:
- **A (Tahap 1 / Domain A / Theme A / Exam 1)**: **Red (`var(--grade-e)` — `#ef4444`/`#f87171` dark, `#b91c2e` light)** ➔ Token: `--quad-a`, `TOPSCORE_QUAD_COLORS.A`.
- **B (Tahap 2 / Domain B / Theme B / Exam 2)**: **Yellow (`var(--grade-c)` — `#facc15` dark, `#b58900` light)** ➔ Token: `--quad-b`, `TOPSCORE_QUAD_COLORS.B`.
- **C (Tahap 3 / Domain C / Theme C / Exam 3)**: **Green (`var(--grade-a)` — `#22c55e` dark, `#2e6f24` TOP light; `#38bdf8`/`#0369a1` CEC)** ➔ Token: `--quad-c`, `TOPSCORE_QUAD_COLORS.C`.
- **D (Tahap 4 / Domain D / Theme D / Exam 4)**: **Purple (`#a855f7` dark, `#7e22ce` light)** ➔ Token: `--quad-d`, `TOPSCORE_QUAD_COLORS.D`.
- **Zero Raw Hex & Aksen Lembut**: Wajib token `var(--quad-*)` / `TOPSCORE_QUAD_COLORS`. Aksen teks, border, pill latar lembut (`rgba(..., 0.15)`), bukan blok solid pekat.

### 2.10.2 Standar Warna Komponen & Tipe Pengujian (Dual Pairs SSOT)
- **WORDS & TASK**: Menggunakan token **`var(--words-color)` / `var(--task-color)` (`var(--grade-b)`)** untuk komponen kata dan tugas formatif harian. Konteks dengan Grade B dibedakan melalui bentuk elemen UI (chip/label teks vs badge rapor bulat).
- **PHRASES & EXAM**: Menggunakan token **`var(--phrases-color)` / `var(--exam-color)`** untuk komponen frasa dan ujian milestone tema resmi.
- **Universal 7-Step Rainbow Progress Pips (Merah s/d Ungu SSOT)**: Ketujuh kotak indikator progres (pips 1–7) pada WORDS dan PHRASES mengadopsi spektrum pelangi resmi dari token sistem TopsCore yang menyala secara sekuensial:
  1. **Pip 1 (Merah)**: `var(--grade-e)` (Grade E Less)
  2. **Pip 2 (Jingga)**: `var(--grade-d)` (Grade D Enough / Quad B)
  3. **Pip 3 (Kuning)**: `var(--grade-c)` (Grade C Good)
  4. **Pip 4 (Hijau / Aksen Utama)**: `var(--grade-a)` (Grade A Excellent)
  5. **Pip 5 (Biru)**: `var(--primary-tactical)` (`#38bdf8` / Tactical Blue)
  6. **Pip 6 (Nila)**: `var(--rainbow-step-6)` (`#4f46e5` / Indigo — independen dari `--primary-tactical` per `DECISION-087`)
  7. **Pip 7 (Ungu Spektrum)**: `var(--rainbow-step-7)` (`#a855f7` / Violet Mastery — independen dari token Pilar D per `DECISION-086`)

### 2.10.3 Interface System (Pillar D Master UI & Design System Governance)
TopsCore menyediakan panel **Interface System** terpadu di dalam **Domain D (System Settings)** dengan arsitektur 3 sub-tab modular:
1. **Colours & Palette**: Kendali spektrum warna sistem (Sistem 4 Warna, Sistem 2 Warna, Sistem 3 Warna, Sistem 7 Warna Pelangi, dan Skala Nilai Akademik).
2. **Typography & Texts**: Pilihan kurasi font aman (Inter SSOT untuk UI dan JetBrains Mono untuk angka/timer) serta 3 tingkat kontras warna teks (`--clr-text-1` Pure White, `--clr-text-2` Light Slate, `--clr-text-3` Soft Slate). Batas minimal 12px dan tabular-nums terkunci otomatis.
3. **Surface & Chrome**: Single Hybrid Light Theme (`CEC Charcoal` `D1–D4 #000000..#333333` / `L1–L4 #FFFFFF..#ECECEC`; `TOP Deep Petrol Navy / Ice` `D1–D4 #000000..#032F49` / `L1–L4 #FFFFFF..#E6EDF1`), aksen bersama **Honey Grade C**, kepekatan garis batas border, dan elevasi matte bersih tanpa pendaran neon.
- Seluruh input mendukung live picker & text hex dengan sinkronisasi realtime ke CSS variables (`:root`) serta persistensi global ke `site_settings` dan `localStorage`.

## 2.11 The 8 Test Evaluation Modules (Unification of Module & Answer Type SSOT)
TopsCore consolidates all legacy 'Module' and 'Answer Type' terminology into authoritative domain modules.
- **Class-Bound Module Isolation Invariant (Prinsip Keterikatan Modul Khusus Kelas)**:
  Modul evaluasi terikat secara eksklusif ke kelasnya masing-masing dan **MUTLAK TIDAK BISA DIPAKAI SILANG** di kelas lain. Sekalipun dua modul memiliki kemiripan interaksi (misalnya sama-sama menggunakan input suara/audio antara *Spoken Module* di Vocabulary, *Speech Module* di Speaking, dan *Monologue Module* di Storytelling), modul tersebut **hanya mirip secara teknis, bukan sama secara domain**. Setiap modul memiliki engine penilaian, rubrik, batas toleransi, dan bobot kelulusan tersendiri yang terkunci pada kelasnya.
- **Vocabulary Mastery Modules (Disiplin Vocabulary Eksklusif)**:
  Kelas Vocabulary secara khusus dan eksklusif HANYA menggunakan keluarga **Vocabulary Mastery Modules** yang terdiri dari 3 modul terpisah (kode legasi `M2, M3, M4` mutlak ditiadakan), diurutkan secara alfabetis (A–Z):
  1. **Recognition Module**: Evaluates 4-choice distractor recognition and contextual filtering.
  2. **Spoken Module**: Evaluates phonetic speech analysis and pronunciation verification.
  3. **Written Module**: Evaluates text typing, spelling recall, and semantic precision.
- **Modul Disiplin Khusus Lainnya (Non-Vocabulary Class Modalities)**:
  4. **Description Module** (Visual Context & Pronouns eksklusif untuk Basic English / `BSC`)
  5. **Speech Module** (Formal 5-Pillar Speaking Assessment eksklusif untuk Public Speaking / `SPK`)
  6. **Monologue Module** (Independent 3–5 min Narrative Speech eksklusif untuk Storytelling / `STR`)
  7. **Dialogue Module** (Turn-based Roleplay & Pair Live Conversation Room)
  8. **Interview Module** (Guided Sequential Q&A)

## 2.12 AI Scoring Pipeline (Stateless)
Stateless & Low-Egress. Audio/media processed transiently in browser/Edge Functions and discarded; Supabase stores only structured text/JSON scores, transcripts, and metadata.

## 2.13 Answer Tolerance & Partial Credit Engine
Authoritative evaluation matrix implemented in `js/grading.js`:
- Exact match: 1.0 pt (`correct`).
- 1–2 char edit distance (Damerau-Levenshtein $\le 2$): Spoken 1.0 pt (`correct`), Written 0.5 pt (`minor_spelling_error`).
- Function word dropped/added in 4+ word idiom: 1.0 pt (`correct`).
- Plural-s / -es mismatch across multi-word idiom: 1.0 pt (`correct`).
- Word form / POS root match (stem $\ge 5$): 0.5 pt (`minor_word_form_error`).
- Pronoun substitution or semantic mismatch: 0.0 pt (`incorrect`).

## 2.14 Test lifecycle
Statuses: Strictly `PUBLISHED` and `DRAFT`. Legacy statuses `UNPUBLISHED` and `ARCHIVED` normalize to `DRAFT`. Only `PUBLISHED` tests can be taken by students.
Test types: Strictly `TASK` (modular learning check) and `EXAM` (formal examination). Legacy `QUIZ` is eradicated.

## 2.15 Attempts
Statuses: `NOT_STARTED`, `IN_PROGRESS`, `SUBMITTED`, `AUTO_SUBMITTED`, `EXPIRED`, `CANCELLED`.
Page refresh resumes existing attempt; network drops do not create duplicates. Double-submit is idempotent.

## 2.16 Timer
Server-authoritative timer: client visual countdown is UI only. Server validates deadline on save/submit.

### 2.16.1 Standar Durasi & Pacing Ujian SSOT (Modality-Specific Pacing Invariant per DECISION-063)
- **Standar Pacing Otomatis Baku Khusus Vocabulary Class**:
  - **Per Kata (Words)**:
    - **Spoken**: **10 detik** per kata / soal.
    - **Written**: **15 detik** per kata / soal (memperhitungkan pengetikan dan pengejaan).
    - **Selection (Multiple Choice)**: **10 detik** per kata / soal.
  - **Per Frasa (Phrases)**:
    - **Spoken**: **20 detik** per frasa / idiom / kalimat (artikulasi kalimat lengkap).
    - **Selection (Multiple Choice)**: **10 detik** per frasa / soal (membaca & memilih 1 dari 5 opsi).
    - **Written**: **25 detik** per frasa / kalimat (multi-word idiom keyboarding & spelling).
- **Formula Durasi Ujian Terpadu (Unified Exam Benchmark)**:
  $$\text{Durasi (menit)} = \left\lceil \frac{(\text{Jumlah Kata} \times \text{Pace Kata}) + (\text{Jumlah Frasa} \times \text{Pace Frasa})}{60} \right\rceil$$
  - Contoh Ujian 200 Soal (160 Words Written @ 15s + 40 Phrases Selection @ 10s):
    $$(160 \times 15\text{s}) + (40 \times 10\text{s}) = 2.400\text{s} + 400\text{s} = 2.800\text{s} \longrightarrow \mathbf{47\text{ menit}}.$$
  - Contoh Ujian 200 Soal (160 Words Spoken @ 10s + 40 Phrases Spoken @ 20s):
    $$(160 \times 10\text{s}) + (40 \times 20\text{s}) = 1.600\text{s} + 800\text{s} = 2.400\text{s} \longrightarrow \mathbf{40\text{ menit}}.$$
  - Words Task (40 soal): Spoken = **7 menit**, Written = **10 menit**.
  - Phrases Task (10 soal): Spoken = **4 menit**, Selection = **2 menit**.
- **Mutlak Nol Pengali Arbitrer**: Dilarang keras menggunakan rumus lama arbitrer seperti `totalQ * 1.5` yang menghasilkan waktu 300 menit (5 jam) atau membatasi input durasi di `max="180"`.
- **Hak Override Manual Tutor (Tutor Manual Duration Override Authority)**:
  - Durasi terhitung otomatis tampil secara reaktif di modal buka sesi saat tutor mengganti pilihan modul Words/Phrases (`Auto: 47 min (...)`).
  - Tutor/Admin memiliki wewenang penuh untuk menentukan durasi secara manual (`working_duration_minutes`) jika kelas/sesi membutuhkan waktu khusus. Jika diset manual, nilai manual tutor selalu diutamakan (*precedence*).

## 2.17 Historical snapshot without Test Versions
No `TestVersion` entities. At attempt start, capture immutable snapshots of questions and accepted answers. Historical results are never recalculated by rereading today's records.

## 2.18 Soft delete
Business entities use soft delete (`deleted_at IS NULL`). Never hard-delete historical results or attempts.

## 2.19 Audit log
Material admin and security actions write structured audit records. Never log plaintext passwords or PINs.

---
