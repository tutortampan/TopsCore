/**
 * TOPSCORE LMS — SYSTEM GLOSSARY (ISTILAH RESMI KURSUS & ELEMEN SISTEM)
 * Panduan lengkap istilah CEC/TOP, label tabel, predikat nilai, serta elemen halaman sistem.
 */

export const DEFAULT_SYSTEM_GLOSSARY = [
  // =========================================================================
  // 1. ISTILAH CEC, PROGRAM & AREA KURSUS
  // =========================================================================
  {
    id: 'cec_institusi',
    group: 'Istilah CEC & Kursus',
    term: 'CEC (Cake English Course)',
    function_desc: 'Nama institusi kursus bahasa Inggris berjenjang (Camp 1st Step, 2nd Step, 3rd Step). Pada transkrip suara siswa, variasi pengucapan seperti CC, GHE, atau TAJ otomatis dikenali sebagai CEC.',
    color_code: '#38bdf8',
    color_token: 'Institusi Utama',
    sample_val: 'CEC — Camp',
    ssot_ref: 'Identitas CEC'
  },
  {
    id: 'top_institusi',
    group: 'Istilah CEC & Kursus',
    term: 'TOP (Top Occupational Program)',
    function_desc: 'Nama institusi program pelatihan vokasi dan perhotelan tanpa jenjang (Evnikom, Sheraton, Tamata). Siswa langsung lulus berstatus Alumni setelah menuntaskan program.',
    color_code: '#38bdf8',
    color_token: 'Institusi Vokasi',
    sample_val: 'TOP — Evnikom / Sheraton',
    ssot_ref: 'Identitas TOP'
  },
  {
    id: 'cec_step',
    group: 'Istilah CEC & Kursus',
    term: 'STEP (1st, 2nd, 3rd Step & X)',
    function_desc: 'Tingkatan jenjang belajar resmi di CEC: 1st Step (dasar), 2nd Step (menengah), 3rd Step (lanjutan), serta X bagi Alumni lulusan 3rd Step. Program tanpa jenjang memakai angka 0.',
    color_code: 'var(--quad-c)',
    color_token: 'Jenjang Belajar',
    sample_val: '1st / 2nd / 3rd / X',
    ssot_ref: 'Kurikulum CEC'
  },
  {
    id: 'cec_classes',
    group: 'Istilah CEC & Kursus',
    term: 'CLASSES (Daftar Kelas Resmi)',
    function_desc: 'Nama kelas mata pelajaran di sistem: Vocabulary (VCB), Basic English (BSC), Storytelling (STT), Speaking (SPK), Grammar (GRM), Grammar for Speaking (GFS), dan Pronunciation (PRN).',
    color_code: 'var(--quad-b)',
    color_token: 'Mata Pelajaran',
    sample_val: 'Storytelling / Vocabulary',
    ssot_ref: 'Kurikulum CEC'
  },
  {
    id: 'cec_exam_codes',
    group: 'Istilah CEC & Kursus',
    term: 'PT & EX-1 s/d EX-4 (Ujian Periodik)',
    function_desc: 'Singkatan resmi urutan evaluasi di kelas: PT untuk Pre-Test awal, serta EX-1, EX-2, EX-3, dan EX-4 untuk ujian akhir Tema A hingga Tema D.',
    color_code: '#ff2d87',
    color_token: 'Kode Ujian',
    sample_val: 'PT | EX-1 | EX-2',
    ssot_ref: 'Aturan Evaluasi'
  },
  {
    id: 'cec_area_terms',
    group: 'Istilah CEC & Kursus',
    term: 'Istilah Area & Kehidupan Camp',
    function_desc: 'Kata-kata yang sering muncul dalam cerita siswa seperti Camp, Lombok, Mataram, Senggigi, CEC Hall, New Room, dan Grass Room. Diakui sebagai kosakata resmi dalam penilaian lisan.',
    color_code: 'var(--quad-c)',
    color_token: 'Konteks Lokal',
    sample_val: 'Camp CEC · Lombok',
    ssot_ref: 'Konteks Kursus'
  },

  // =========================================================================
  // 2. ELEMEN & FITUR SISTEM
  // =========================================================================
  {
    id: 'el_student_gate',
    group: 'Elemen & Fitur Sistem',
    term: 'Student Gate (Gerbang Login)',
    function_desc: 'Halaman masuk siswa dengan urutan langkah: pilih Institusi, Program, Batch, Nama Siswa, lalu masukkan PIN pribadi.',
    color_code: '#38bdf8',
    color_token: 'Halaman Login',
    sample_val: 'CEC → Camp → Batch 135',
    ssot_ref: 'Akses Siswa'
  },
  {
    id: 'el_class_lobby',
    group: 'Elemen & Fitur Sistem',
    term: 'Class Lobby (Ruang Pilih Kelas)',
    function_desc: 'Halaman daftar kelas yang dapat dibuka siswa sesuai jenjangnya. Alumni dapat membuka kembali kelas yang sudah selesai dalam mode baca saja.',
    color_code: 'var(--quad-c)',
    color_token: 'Menu Kelas',
    sample_val: '2nd Storytelling',
    ssot_ref: 'Akses Siswa'
  },
  {
    id: 'el_student_dashboard',
    group: 'Elemen & Fitur Sistem',
    term: 'Student Dashboard (Beranda Siswa)',
    function_desc: 'Layar utama siswa berisi Hero Card (rata-rata nilai & grade kelas aktif), Standings (peringkat angkatan), Next Assignment (tugas berikutnya), dan Completed Tests.',
    color_code: '#c084fc',
    color_token: 'Beranda Siswa',
    sample_val: 'Hero Card · Standings',
    ssot_ref: 'Tampilan Siswa'
  },
  {
    id: 'el_storytelling_mode',
    group: 'Elemen & Fitur Sistem',
    term: 'Storytelling (Monologue & Dialogue)',
    function_desc: 'Tugas harian Monologue (10 pertanyaan, minimal 30 kata per soal, tetap lanjut ke hari berikutnya jika semua soal tuntas) dan Ujian Dialogue (batas lulus minimal 40% / Grade C).',
    color_code: 'var(--quad-b)',
    color_token: 'Aturan 2nd Step',
    sample_val: '10 Soal × 30 Kata | Min 40%',
    ssot_ref: 'Aturan Storytelling'
  },
  {
    id: 'el_tutor_desk',
    group: 'Elemen & Fitur Sistem',
    term: 'Tutor Desk (Meja Tutor)',
    function_desc: 'Halaman kerja khusus tutor untuk mencatat kehadiran harian siswa, menginput nilai praktik/lisan, dan memantau progres kelas yang diampu.',
    color_code: '#38bdf8',
    color_token: 'Panel Tutor',
    sample_val: 'Attendance & Grading',
    ssot_ref: 'Operasional Tutor'
  },
  {
    id: 'el_admin_abcd',
    group: 'Elemen & Fitur Sistem',
    term: 'Admin Workstation (Sistem ABCD)',
    function_desc: 'Menu utama pengelola yang terbagi menjadi 4 pilar: A — Admin (pengaturan & meja kerja), B — Batch (angkatan & absensi), C — Class (kelas & ujian), dan D — Data (bank soal & glosarium).',
    color_code: '#ff2d87',
    color_token: 'Menu Admin',
    sample_val: 'A | B | C | D',
    ssot_ref: 'Navigasi Admin'
  },
  {
    id: 'el_reeval_ai',
    group: 'Elemen & Fitur Sistem',
    term: 'Speech re-Evaluation (Nilai Ulang Lisan)',
    function_desc: 'Tombol pada rincian nilai Storytelling di Admin untuk menilai ulang transkrip siswa secara konsisten menggunakan standar 5 pilar (kelancaran, pemahaman, tata bahasa, kosakata, kelengkapan).',
    color_code: '#38bdf8',
    color_token: 'Tombol Aksi Admin',
    sample_val: 'Speech re-Evaluation',
    ssot_ref: 'Evaluasi Lisan'
  },

  // =========================================================================
  // 3. SUPER-HEADER (Header Tabel Tingkat 1 - Kategori Induk)
  // =========================================================================
  {
    id: 'sh_roster_data',
    group: 'Super-Header (Tingkat 1)',
    term: 'ROSTER DATA',
    function_desc: 'Bagian kiri tabel kelas yang menaungi informasi identitas siswa: Nama Lengkap Siswa, Batch, dan Jenjang/Step.',
    color_code: '#0f172a',
    color_token: 'Header Identitas',
    sample_val: 'Ahmad Fauzi | Camp 135 | 2nd',
    ssot_ref: 'Tabel Kelas'
  },
  {
    id: 'sh_theme_a',
    group: 'Super-Header (Tingkat 1)',
    term: 'THEME A',
    function_desc: 'Blok tema pertama kurikulum yang menaungi seluruh tugas harian (TASK) dan ujian tema A (RATE, PTS, GRD, STS).',
    color_code: '#38bdf8',
    color_token: 'Tema Pertama',
    sample_val: '14/14 | 95% | 285 | A | PASS',
    ssot_ref: 'Tabel Kelas'
  },
  {
    id: 'sh_theme_b',
    group: 'Super-Header (Tingkat 1)',
    term: 'THEME B',
    function_desc: 'Blok tema kedua kurikulum yang menaungi seluruh tugas harian dan ujian tema B.',
    color_code: 'var(--quad-c)',
    color_token: 'Tema Kedua',
    sample_val: '14/14 | 88% | 264 | B | PASS',
    ssot_ref: 'Tabel Kelas'
  },
  {
    id: 'sh_theme_c',
    group: 'Super-Header (Tingkat 1)',
    term: 'THEME C',
    function_desc: 'Blok tema ketiga kurikulum yang menaungi seluruh tugas harian dan ujian tema C.',
    color_code: 'var(--quad-b)',
    color_token: 'Tema Ketiga',
    sample_val: '14/14 | 75% | 225 | C | PASS',
    ssot_ref: 'Tabel Kelas'
  },
  {
    id: 'sh_theme_d',
    group: 'Super-Header (Tingkat 1)',
    term: 'THEME D',
    function_desc: 'Blok tema keempat (terakhir) yang menaungi seluruh tugas harian dan ujian tema D.',
    color_code: '#ff2d87',
    color_token: 'Tema Keempat',
    sample_val: '14/14 | 100% | 300 | ★ | PASS',
    ssot_ref: 'Tabel Kelas'
  },
  {
    id: 'sh_overall',
    group: 'Super-Header (Tingkat 1)',
    term: 'OVERALL / PERFORMANCE',
    function_desc: 'Bagian kanan tabel yang merangkum hasil akhir kelas: rata-rata nilai (%), total poin, predikat akhir, dan status kelayakan naik jenjang.',
    color_code: '#1e3a5f',
    color_token: 'Ringkasan Akhir',
    sample_val: '89.5% | 1074 | B | ELIGIBLE',
    ssot_ref: 'Tabel Kelas'
  },

  // =========================================================================
  // 4. SUB-HEADER (Header Kolom Matriks Tema & Nilai)
  // =========================================================================
  {
    id: 'sub_task',
    group: 'Sub-Header (Matriks Tema)',
    term: 'TASK (Tugas Harian)',
    function_desc: 'Menampilkan jumlah tugas harian yang sudah diselesaikan siswa dibandingkan targetnya per topik atau per tema.',
    color_code: 'var(--quad-c)',
    color_token: 'Progres Tugas',
    sample_val: '14/14 atau 56/56',
    ssot_ref: 'Kolom Matriks'
  },
  {
    id: 'sub_rate',
    group: 'Sub-Header (Matriks Tema)',
    term: 'RATE (Persentase Nilai %)',
    function_desc: 'Persentase nilai ujian atau capaian topik siswa dari skala 0% hingga 100%.',
    color_code: '#38bdf8',
    color_token: 'Skor Persentase',
    sample_val: '95%',
    ssot_ref: 'Kolom Matriks'
  },
  {
    id: 'sub_pts',
    group: 'Sub-Header (Matriks Tema)',
    term: 'PTS (Poin Nilai)',
    function_desc: 'Poin bilangan bulat hasil ujian atau latihan (dibulatkan ke angka penuh tanpa koma).',
    color_code: '#cccccc',
    color_token: 'Poin Bulat',
    sample_val: '285',
    ssot_ref: 'Kolom Matriks'
  },
  {
    id: 'sub_grd',
    group: 'Sub-Header (Matriks Tema)',
    term: 'GRD (Grade / Predikat)',
    function_desc: 'Simbol huruf predikat hasil belajar siswa (★, A, B, C, D, E, R, X).',
    color_code: '#94a3b8',
    color_token: 'Simbol Predikat',
    sample_val: 'A atau ★',
    ssot_ref: 'Kolom Matriks'
  },
  {
    id: 'sub_sts',
    group: 'Sub-Header (Matriks Tema)',
    term: 'STS (Status Ujian)',
    function_desc: 'Status kelulusan atau keterbukaan ujian (PASS, FAIL, LOCKED, ACTIVE).',
    color_code: '#64748b',
    color_token: 'Status Ujian',
    sample_val: 'PASS',
    ssot_ref: 'Kolom Matriks'
  },
  {
    id: 'sub_w1_w7',
    group: 'Sub-Header (Matriks Tema)',
    term: 'W1 – W7 (Words Repetitions)',
    function_desc: 'Rincian pengulangan kosakata kata tunggal (Words 1 s/d 7) pada kelas Vocabulary. Masing-masing berisi 50 soal.',
    color_code: 'var(--quad-c)',
    color_token: 'Latihan Words',
    sample_val: 'W1: 96% | W2: 92%',
    ssot_ref: 'Kelas Vocabulary'
  },
  {
    id: 'sub_p1_p7',
    group: 'Sub-Header (Matriks Tema)',
    term: 'P1 – P7 (Phrases Repetitions)',
    function_desc: 'Rincian pengulangan frasa (Phrases 1 s/d 7) pada kelas Vocabulary yang mengaktifkan latihan frasa. Masing-masing berisi 10 soal.',
    color_code: '#ff2d87',
    color_token: 'Latihan Phrases',
    sample_val: 'P1: 100% | P2: 90%',
    ssot_ref: 'Kelas Vocabulary'
  },

  // =========================================================================
  // 5. HEADER KOLOM ROSTER & SISWA
  // =========================================================================
  {
    id: 'col_student',
    group: 'Header Kolom Roster',
    term: 'STUDENT NAME (Nama Siswa)',
    function_desc: 'Kolom nama lengkap siswa yang ditampilkan jelas sebagai identitas utama tanpa kode nomor induk.',
    color_code: '#cccccc',
    color_token: 'Identitas Siswa',
    sample_val: 'Deswita Mandalika',
    ssot_ref: 'Daftar Siswa'
  },
  {
    id: 'col_batch',
    group: 'Header Kolom Roster',
    term: 'BATCH (Angkatan Belajar)',
    function_desc: 'Kelompok angkatan belajar siswa (contoh: Camp 134, Camp 135, Evnikom EV-07).',
    color_code: 'var(--quad-b)',
    color_token: 'Angkatan',
    sample_val: 'Camp 135',
    ssot_ref: 'Daftar Siswa'
  },
  {
    id: 'col_status',
    group: 'Header Kolom Roster',
    term: 'STATUS (Status Siswa)',
    function_desc: 'Menunjukkan status keaktifan siswa: ACTIVE (sedang belajar), INACTIVE (nonaktif), atau ALUMNI (telah lulus program).',
    color_code: '#94a3b8',
    color_token: 'Keaktifan',
    sample_val: 'ACTIVE / ALUMNI',
    ssot_ref: 'Daftar Siswa'
  },
  {
    id: 'col_actions',
    group: 'Header Kolom Roster',
    term: 'ACTIONS (Aksi Pengelola)',
    function_desc: 'Kumpulan tombol cepat untuk mengedit profil siswa, mengatur ulang PIN, mencetak rapor PDF, atau memproses kenaikan jenjang.',
    color_code: '#64748b',
    color_token: 'Tombol Aksi',
    sample_val: 'Profile | PIN | PDF',
    ssot_ref: 'Daftar Siswa'
  },

  // =========================================================================
  // 6. HEADER GRADING & PREDIKAT RESMI
  // =========================================================================
  {
    id: 'grd_star',
    group: 'Header Grading & Predikat',
    term: '★ 100% PERFECT (Nilai Sempurna)',
    function_desc: 'Predikat tertinggi khusus untuk capaian sempurna 100%.',
    color_code: '#a855f7',
    color_token: 'Predikat Sempurna',
    sample_val: '★ 100% PERFECT',
    ssot_ref: 'Standar Nilai'
  },
  {
    id: 'grd_a',
    group: 'Header Grading & Predikat',
    term: 'A EXCELLENT (Sangat Baik)',
    function_desc: 'Sepertiga teratas di atas batas lulus (misal 87%–99% pada batas 60%, atau 80%–99% pada batas 40%).',
    color_code: 'var(--grade-a, #22c55e)',
    color_token: 'Lulus Terbaik',
    sample_val: 'A 92% EXCELLENT',
    ssot_ref: 'Standar Nilai'
  },
  {
    id: 'grd_b',
    group: 'Header Grading & Predikat',
    term: 'B VERY GOOD (Baik Sekali)',
    function_desc: 'Sepertiga tengah di atas batas lulus (misal 74%–86% pada batas 60%, atau 60%–79% pada batas 40%).',
    color_code: 'var(--grade-b, #6ce615)',
    color_token: 'Lulus Menengah',
    sample_val: 'B 80% VERY GOOD',
    ssot_ref: 'Standar Nilai'
  },
  {
    id: 'grd_c',
    group: 'Header Grading & Predikat',
    term: 'C GOOD (Batas Lulus)',
    function_desc: 'Sepertiga awal mulai dari garis batas lulus minimal (misal 60%–73% pada batas 60%, atau 40%–59% pada batas 40%).',
    color_code: 'var(--grade-c, #facc15)',
    color_token: 'Lulus Minimal',
    sample_val: 'C 65% GOOD',
    ssot_ref: 'Standar Nilai'
  },
  {
    id: 'grd_d',
    group: 'Header Grading & Predikat',
    term: 'D ENOUGH (Belum Lulus)',
    function_desc: 'Nilai di bawah batas lulus hingga setengah batas lulus (belum memenuhi syarat kelulusan ujian).',
    color_code: 'var(--grade-d, #f47c2d)',
    color_token: 'Di Bawah Batas',
    sample_val: 'D 45% ENOUGH',
    ssot_ref: 'Standar Nilai'
  },
  {
    id: 'grd_e',
    group: 'Header Grading & Predikat',
    term: 'E LESS (Perlu Bimbingan)',
    function_desc: 'Nilai terendah di bawah setengah batas lulus atau tugas belum dikerjakan.',
    color_code: 'var(--grade-e, #ef4444)',
    color_token: 'Nilai Terendah',
    sample_val: 'E 15% LESS',
    ssot_ref: 'Standar Nilai'
  },
  {
    id: 'grd_r',
    group: 'Header Grading & Predikat',
    term: 'R REMEDIAL (Perbaikan Nilai)',
    function_desc: 'Penanda riwayat ujian remedial atau perbaikan nilai bagi siswa yang sempat gagal pada percobaan awal.',
    color_code: 'var(--grade-d, #f47c2d)',
    color_token: 'Status Remedial',
    sample_val: 'R (60%)',
    ssot_ref: 'Standar Nilai'
  },
  {
    id: 'grd_x',
    group: 'Header Grading & Predikat',
    term: 'X ALUMNI (Lulusan Program)',
    function_desc: 'Penanda resmi bagi siswa yang telah menuntaskan seluruh program belajarnya dan berstatus Alumni.',
    color_code: '#a855f7',
    color_token: 'Status Alumni',
    sample_val: 'X ALUMNI',
    ssot_ref: 'Status Lulusan'
  },

  // =========================================================================
  // 7. HEADER DASHBOARD SISWA
  // =========================================================================
  {
    id: 'dash_grade',
    group: 'Header Dashboard Siswa',
    term: 'GRADE (Predikat Kelas)',
    function_desc: 'Menampilkan huruf predikat pencapaian siswa pada kelas yang sedang dipilih di Dashboard.',
    color_code: 'var(--grade-a, #22c55e)',
    color_token: 'Kartu Nilai',
    sample_val: 'A / B / C',
    ssot_ref: 'Dashboard Siswa'
  },
  {
    id: 'dash_standings',
    group: 'Header Dashboard Siswa',
    term: 'STANDINGS (Peringkat Angkatan)',
    function_desc: 'Daftar peringkat siswa dalam satu angkatan berdasarkan poin dan rata-rata ujian pada kelas yang dipilih.',
    color_code: '#38bdf8',
    color_token: 'Peringkat Kelas',
    sample_val: '#1 · 89% · A',
    ssot_ref: 'Dashboard Siswa'
  },
  {
    id: 'dash_next_task',
    group: 'Header Dashboard Siswa',
    term: 'NEXT ASSIGNMENT (Tugas Berikutnya)',
    function_desc: 'Kartu penunjuk tugas atau ujian berikutnya yang harus segera dikerjakan oleh siswa.',
    color_code: 'var(--grade-b, #6ce615)',
    color_token: 'Arah Belajar',
    sample_val: 'Start B1 Task',
    ssot_ref: 'Dashboard Siswa'
  },

  // =========================================================================
  // 8. HEADER LIVE MONITOR (PENGAWASAN UJIAN)
  // =========================================================================
  {
    id: 'mon_progress',
    group: 'Header Live Monitor',
    term: 'PROGRESS (Progres Soal)',
    function_desc: 'Memantau jumlah soal yang sudah dijawab siswa secara langsung selama sesi ujian berlangsung.',
    color_code: '#38bdf8',
    color_token: 'Pantauan Live',
    sample_val: '12 / 50 Soal',
    ssot_ref: 'Live Monitor'
  },
  {
    id: 'mon_integrity',
    group: 'Header Live Monitor',
    term: 'ALARM / INTEGRITY (Status Kejujuran)',
    function_desc: 'Menampilkan peringatan apabila siswa berpindah tab atau keluar dari layar ujian saat mengerjakan.',
    color_code: 'var(--grade-e, #ef4444)',
    color_token: 'Peringatan Ujian',
    sample_val: 'ALARM (2x)',
    ssot_ref: 'Live Monitor'
  },
  {
    id: 'mon_actions',
    group: 'Header Live Monitor',
    term: 'PROCTOR ACTIONS (Tindakan Pengawas)',
    function_desc: 'Tombol tindakan pengawas ujian: beri izin masuk terlambat (Late), izinkan ulang (Retake), atau hentikan sesi (Kick).',
    color_code: 'var(--grade-c, #facc15)',
    color_token: 'Kontrol Pengawas',
    sample_val: 'Late | Retake | Kick',
    ssot_ref: 'Live Monitor'
  }
];
