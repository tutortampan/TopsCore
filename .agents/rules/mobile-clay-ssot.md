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
- **Zero White-Line & Dark-Header Corner Bleed Guard**: Never use `inset ... rgba(255,255,255,...)`, `0 1px 0` white hairlines, or outer white rings on cards, headers, footers, docks, or buttons (use outer drop shadow + subtle dark bottom inset only). Rounded shells containing a dark header MUST use `background: transparent` on the outer shell with `border-radius: 10px 10px 0 0` on the header and `0 0 10px 10px` on the body/footer to eliminate white anti-alias corner bleed.
- **Mandatory Student Exit / Back Confirmation (Zero Accidental Exit)**:
  - Setiap tombol keluar interaktif siswa — **Log Out**, **Exit Class** di Lobby (`#btn-back-to-classrooms` & `#logout-btn` saat `in-classroom-detail` melalui `window.confirmExitClassroom()`), dan **`← CLASS`** di `speaking_project.html` — WAJIB menampilkan modal konfirmasi custom SSOT (`40px` dark header + ikon kanan, body putih clay, `60px` dark footer, tombol `40px` merah **`CANCEL`** kiri & hijau aksi kanan; **dilarang** memakai `confirm()` bawaan browser).
  - Navigasi programatis (mis. redirect internal atau `window.showLobbyScheduleHome(false)`) tetap langsung tanpa popup.
  - Selama ujian aktif `test.html`, **tidak ada** tombol `← CLASS` maupun `#btn-giveup-flag` (sudah dihapus; tombol `Return to Dashboard` / `CLOSE` khusus layar error/prasyarat).

## 4. Bottom Dock 3-Segment E/C/A & Gate Polarity
- **3-Segment Straight-Cut Capsule**: Outer `border-radius: 10px; overflow: hidden;`, segmen dalam **`border-radius: 0`**.
- **Detached Bottom Bars & Zero White Lines (Desk & Lobby)**: Seluruh bar aksi/sub-tab bawah (`ENTER CLASSROOM`, `ACTIVE | INACTIVE`, `REPORT CARD | FINAL PRACTICE`, `RANK | TESTS | ATTEND`) WAJIB duduk **di luar** kartu putih langsung di atas kanvas gelap dengan jarak `10px` atas–bawah (`#bottom-dock-section:has(...)` dan `#classes-schedule-home` diset `background: transparent; border: none; box-shadow: none;`). Gunakan **borderless Claymorphism tanpa garis putih**: `border-right: none`, dan hindari highlight `inset` putih terang (maks `rgba(255,255,255,0.04)`).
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

## 7. Classmates Dual-Tab (`ACTIVE` | `INACTIVE`) View
- **2-Tab Bar & Flex Height**: Bar **`ACTIVE` | `INACTIVE`** (`40px`) duduk tepat di bawah `#classmates-grid-container`. Container grid WAJIB `flex: 1 1 0%; min-height: 0; height: auto;` (dilarang `height: 100%` yang mendorong bar tab keluar layar).
- **Cache Isolation & Zero-Egress**: `window._cachedBatchStudents` tetap **khusus siswa aktif** (untuk Leaderboard & Batch King/Queen). Siswa tidak aktif/mengulang disimpan terpisah di `window._cachedBatchInactiveStudents` dan di-fetch **sekali per batch** dengan `.or('batch_id.eq.${batchId},original_batch_id.eq.${batchId}')`. Di `js/dashboard.js`, baca `batch_id` dari variabel modul `session` (bukan `getSession()`).
- **Zero-Scroll & Sharp `3:4` Photos**: Kedua tab wajib muat **1 layar tanpa scroll**. Foto siswa `INACTIVE` **dilarang diredupkan** (tanpa `grayscale`/`opacity`). Semua foto dikunci rasio **`3:4`** (`aspect-ratio: 3 / 4`).
- **Format Kartu Berbeda**:
  - **`ACTIVE`** (grid vertikal): foto `3:4` di atas, nama panggilan + umur (`XX Yrs` atau `-`) di bawah. Tanpa foto → tampilkan **nama lengkap wrapping**.
  - **`INACTIVE`** (grid horizontal flush): `1 col` (`1–2` alumni, tinggi kartu **`80px`**, foto **`60×80px`** kiri, nama `14px` + umur `12px` kanan), `2 cols` (`3–6` alumni, tinggi **`80px`**), `3 cols` (`7–30`), `4 cols` (`>30`); selalu beri `max-width: 45%` pada `.classmate-row-thumb` agar foto `3:4` tidak pernah menekan teks nama/umur ke `0px`. **Tanpa teks status** (`Withdrawn`/`Graduated`/`Repeating`) di kartu — status hanya tampil di **Classmate Profile Modal**.
- **Smart 2-Line Name/Age Flow (Zero Forced Reflow)**: Jika nama cukup 1 baris, nama dan umur tampil 2 baris terpisah. Jika nama wrap (>1 baris), beri class `.is-name-wrapped` (`display: block; align-self: center; margin: auto 0;`), gabung umur inline dengan pemisah **` - `** tanpa kata `Yrs` (mis. `Aminatuzzo / hriah - 19`). Batch semua pembacaan `getClientRects()` sebelum menulis class DOM.
