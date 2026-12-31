# TOPSCORE LMS — MOBILE CLAYMORPHISM & POPUP SSOT (COMPACT)

> Ringkasan aktif yang diekstrak dari `.agents/rules/ui-invariants.md` (§1.5.2, §6.12 #5 & #8) agar selalu muat di bawah batas 24 KB per file.

## 1. Dark Institutional Canvas & Logo Area Lock
- **Dark Canvas (Locked)**: Semua halaman mobile (`cec-gate.html`, `top-gate.html`, `lobby.html`, `cec-desk.html`, `top-desk.html`) WAJIB menggunakan canvas gelap institusi `var(--tier-canvas)` (`CEC = #333333`, `TOP = #032F49`). Dilarang mengganti ke latar terang (`var(--tier-inset)`).
- **Flat-Bottom Logo Area & Sharp Logos**: `.tutor-gate-brand` dan SVG/IMG logo resmi (`icons/cec-logo.svg`, `icons/top-logo.svg`) WAJIB `border-radius: 0 !important;` agar tidak ada sisa putih di sudut bawah maupun pembulatan logo CEC/TOP.

## 2. Smooth Morph Transitions
- Gunakan `cubic-bezier(0.22, 1, 0.36, 1)` (bukan `0.35s–0.4s` splash):
  - Views/Panels: `0.28s` (`opacity: 0.35 → 1`, `translateY(4px) scale(0.996)`).
  - Popups/Modals/Wizards: `0.26s`.
  - Bottom Docks/Bars: `0.24s` (`opacity: 0.5 → 1`, `translateY(3px)`).
  - Tombol standalone `:active`: `scale(0.975)` (`0.16s`); tombol dock 3-segmen: **tanpa `scale`**.

## 3. Universal Card / Modal / Popup Geometry
- **Title Area (`40px`)**: Tanpa ikon → teks **center**; dengan ikon → teks **kiri** + ikon **kanan** (`.custom-confirm-header-icon:empty { display: none; }`).
- **CTA Footer (`60px`)**: `height: 60px; padding: 0 10px; gap: 10px;` dengan tombol **`40px`** (`10px + 40px + 10px`). Borderless Claymorphism (tanpa rim putih `rgba(255,255,255,0.16)`).
  - **1 tombol** → center.
  - **2+ tombol** → edge-to-edge (`space-between`).
- **Mandatory Student Exit / Back Confirmation (Zero Accidental Exit)**:
  - Setiap tombol keluar interaktif siswa — **Log Out**, **Exit Class** di Lobby (`#btn-back-to-classrooms` & `#logout-btn` saat `in-classroom-detail` melalui `window.confirmExitClassroom()`), dan **`← CLASS`** di `speaking_project.html` — WAJIB menampilkan modal konfirmasi custom SSOT (`40px` dark header + ikon kanan, body putih clay, `60px` dark footer, tombol `40px` merah **`CANCEL`** kiri & hijau aksi kanan; **dilarang** memakai `confirm()` bawaan browser).
  - Navigasi programatis (mis. redirect internal atau `window.showLobbyScheduleHome(false)`) tetap langsung tanpa popup.
  - Selama ujian aktif `test.html`, **tidak ada** tombol `← CLASS` maupun `#btn-giveup-flag` (sudah dihapus; tombol `Return to Dashboard` / `CLOSE` khusus layar error/prasyarat).

## 4. Bottom Dock 3-Segment E/C/A & Gate Polarity
- **3-Segment Straight-Cut Capsule**: Outer `border-radius: 10px; overflow: hidden;`, segmen dalam **`border-radius: 0`** dengan garis vertikal tipis `1px`.
- **Warna E/C/A Aktif**: HANYA pada **3 tombol utama bawah** (`CLASSROOMS | EVALUATION | CLASSMATES` di Lobby; `ATTEND | GRADES | EXAMS`, `1st | 2nd | 3rd`, `TAMATA | SHERATON | EVNIKOM` di Desk) dengan teks & ikon **putih `#FFFFFF`**. Sub-tab atas (`RANK | TESTS | ATTEND`, `REPORT CARD | ENGLISH AREA | FINAL PRACTICE`) tetap **putih clay netral**.
- **Gate Selection Polarity**: Tidak terpilih = terang (`var(--tier-inset)`, teks `#141414`); terpilih / collapsed pill = gelap (`var(--hdr-dark)`, teks `#FFFFFF`, sembunyikan `.opt-card-check`).
- **Student Identity Card Header**: Gunakan `.person-bento-head--2line` (`60px`, nama atas, `Program Batch` di bawah nama) + logo SVG kanan (`height: 50%`, tajam).
- **Single-Class Lobby**: Dilarang auto-enter saat siswa hanya memiliki 1 kelas aktif; tetap di layar jadwal/summary sampai diketuk manual.

## 5. Test & Result Exact Standards
- **Test Header Photo (`test.html`)**: Rasio **`3:4`** (`90×120px`, `object-position: top center`).
- **Session / Test Locked**: Dilarang tampilkan kartu locked — langsung `window.location.replace(window._scopedLobbyUrl || withInstQuery('lobby.html'))`.
- **Anti-Cheat `WARNING!` (Option B)**: Header `40px` flashing merah, teks **`STRIKE X / 10`** (tanpa `{` atau `}`), lingkaran putih clay `140×140px` dengan ring flashing merah `8px` dan countdown `64px`, label `SECONDS TO AUTO-SUBMIT` `#141414`, footer `60px` dengan tombol `40px`.
- **`PREREQUISITE INCOMPLETE`**: Header `40px` kuning Grade C (`var(--grade-c)`), footer `60px` dengan tombol `40px`.
- **`ANALYZING YOUR ANSWERS`**: Margin viewport `20px`, header gelap `40px`, spinner CSS putih pada baris aktif (khusus **Vocabulary**: diganti kartu putih **`SUBMITTING`** bergaya game dengan bar `1% → 100%` warna `E → A`, tanpa daftar soal).
- **Result Unified Score Bar (`result.html`)**: Ketiga elemen (`#result-percentage`, `#result-predicate-text`, `#result-grade-val`) WAJIB seragam **`20px`** (`#result-score-box` `100px` | `#result-motivation-msg` `flex: 1; opacity: 1 !important;` | `#result-grade-box` `70px`, `padding: 0 10px`).

## 6. Test Room, Component Modal, Result & Schedule Locks
- **White Test Cards & Black Ink (`test.html`)**: Kotak soal (`#question-box-prompt`, `.question-card`, `.speech-question-card`, `#monologue-questions-list`) dan jawaban (`#speech-answer-container`, `#answer-container-written`) WAJIB berlatar **putih (`#ffffff`)** dengan teks **hitam (`#000000`)**.
- **Progress Bar + Next Placement & `SUBMIT` Pill**: Bar putih (`40px`, tanpa bendera menyerah): **Written** = di atas keyboard; **Spoken** = di atas tombol `Start`/Record; **Selection/MC/Chips** = di atas kotak opsi. Pada soal terakhir, tombol `SUBMIT` berupa pil lebar (`min-width: 80px`, `height: 40px`, `var(--grade-a)`, teks putih).
- **Selection/MC Dynamic Cards**: Tray `#answer-container-mc` transparan (`padding: 0`, `gap: 10px`); setiap `.mc-option` berwarna putih (`#ffffff`), teks hitam (`#000000`), badge huruf hitam teks putih, tinggi dinamis `flex: 1 1 0; min-height: 40px; max-height: 200px;`.
- **Written `<textarea>` Centering**: Jangan gunakan `height: 100%` + `display: flex` pada `<textarea>`; gunakan `height: auto; max-height: 100%; display: block;` di dalam parent flex agar `Type here...` tepat di tengah.
- **iPhone Virtual Keyboard**: Tinggi `220px`, tombol `40px`, `gap: 10px` antar baris, `gap: 6px` antar tombol, `border-radius: 6px`, tombol huruf putih di atas `#d1d5db`, tombol spesial `#aeb5bf`, tombol Enter `var(--grade-a)`.
- **Component Selector Modal (`#component-selector-modal`)**: Header gelap **`60px`** rata tengah (judul 2 baris putih), footer gelap **`60px`** dengan tombol **`40px`**, kotak `1–7` persegi presisi **`30×30px`** (`gap: 10px`) berwarna sesuai **grade yang diperoleh** (tanpa spektrum pelangi pada pip aktif); aksen chrome seragam `var(--grade-a)`.
- **Result Dynamic Layout (`result.html`)**: Pertahankan kartu bersih asli (tanpa overlay `clip-path` split-color); `#result-metrics-composite-card` dan tiap `.metric-stacked-row` dinamis (`flex: 1 1 0%; min-height: 10px; max-height: 200px;`) dengan jarak ketat `10px` dari bawah (`BACK TO CLASS` → `NEXT TASK` → Score/Predicate).
- **Lobby Schedule Selection**: Tidak dipilih = putih; saat dipilih = seluruh kartu mengisi warna persis chip skornya (`--card-grade-bg`, termasuk abu-abu untuk pending `-`).
