# TOPSCORE LMS — UI, SPATIAL & TABLE INVARIANTS RULE (SSOT)

> **Quick Index:**
> - [Bab 1: Spasial, Viewport & Workspaces](#bab-1-spasial-viewport--workspaces)
> - [Bab 2: Tipografi & Skala Font Terpusat](#bab-2-tipografi--skala-font-terpusat-dual-scale-typography-architecture)
> - [Bab 3: Desain Sistem & Warna Terpusat](#bab-3-desain-sistem--warna-terpusat)
> - [Bab 4: Arsitektur Tabel, Grid & Master Edit Mode](#bab-4-arsitektur-tabel-grid--master-edit-mode)
> - [Bab 5: Student Dashboard & Mobile Realm Invariants](#bab-5-student-dashboard--mobile-realm-invariants)
> - [Bab 6: DataGrid & Roster Table Architecture](#bab-6-datagrid--roster-table-architecture)

---

## Bab 1: Spasial, Viewport & Workspaces

### 1.0 Dual-Viewport Ecosystem: Student Mobile-Locked (430px) vs Admin Desktop-Locked (100vh) (SSOT)
- **Student Realm (Strictly Mobile-Locked Everywhere)**:
  - Seluruh alur antarmuka siswa (`index.html`, `dashboard.html`, `test.html`, `result.html`, `conversation.html`) **WAJIB tampil dalam proporsi mobile terpusat** (`max-width: 430px; margin: 0 auto;`), baik diakses melalui layar smartphone maupun layar monitor laptop/desktop PC.
  - Kanvas desktop luar menggunakan latar *deep dark slate* (`#060911`).
  - Seluruh header, sticky navigation, modal pop-up, dan fixed bottom bar (`#fixed-bottom-area`, virtual keyboard) terkunci rapat dalam koridor 430px, tidak boleh bocor melebar ke sisi monitor desktop.
  - Seluruh verifikasi UI dan screenshot untuk area siswa cukup menggunakan **1 viewport baku: Mobile Viewport**.
- **Admin & Tutor Realm (Strictly Desktop-Locked Workstation)**:
  - Seluruh workstation admin dan tutor (`admin.html`) **WAJIB berformat desktop workstation** (`height: 100vh !important`, zero outer page scroll, datagrid density tinggi, 4-pillar quadrant, Sub Panel 40px).
- **Room-Exclusive Print Protocol (Zero Print in Student Result Page)**:
  - Fitur cetak (print report, diagnostic summary, evaluasi) DILARANG berada di halaman hasil siswa (`result.html`).
  - Seluruh fitur cetak resmi hanya boleh ada dan diakses melalui **Room** (Admin Console / Tutors Room / Live Room).

### 1.1 Zero Outer Page Scroll & Table-Only Viewport Lock (AGENTS.md §2.28)
The admin workspace (`admin.html`) strictly enforces a single-screen `100vh` viewport lock with ZERO outer scrolling:
- **Table-Only Vertical Scroll**: Vertical scrolling is strictly permitted inside `.table-wrap` only (`overflow-y: auto !important; overflow-x: hidden !important;`).
- **Root Containment**: `html` and `body` strictly enforce `height: 100vh !important; max-height: 100vh !important; width: 100vw !important; max-width: 100vw !important; overflow: hidden !important; margin: 0 !important; padding: 0 !important;`.
- **Locked Base Banner Compensation**: Fixed uniform height of **`40px`** (`#bottom-app-banner` / `.topscore-locked-banner`). `#admin-console` strictly uses `height: calc(100vh - 40px) !important; max-height: calc(100vh - 40px) !important;` for exact 100vh zero-overflow containment.
- **Flexbox Toolbar Non-Expansion**: Toolbars (`.student-roster-toolbar`, `.attendance-matrix-toolbar`, `.datagrid-toolbar`, `.admin-toolbar`) are `flex: 0 0 auto !important;`. Grid containers get `flex: 1 1 0 !important; min-height: 0 !important;`.
- **Empty Toolbar Collapse in Edit Mode OFF**: In Edit Mode OFF, action toolbars with only hidden `.edit-mode-only` buttons collapse completely (`display: none !important;`).

### 1.2 Universal 10px Container Gap & 4-Way Panel Perimeter Invariant (SSOT)
- **Bukan Hanya Antar-Elemen**: Aturan jarak 10 pixel **BUKAN HANYA** berlaku antar-elemen (kartu, form, tombol, toolbar, tabel), melainkan juga berlaku **MUTLAK sebagai jarak pembatas (clearance/gap) dengan seluruh panel di sekelilingnya (4-Way Panel Perimeter)**:
  1. **Panel Atas (Top Panel / Nav Tabs / Workspace Header)**: Jarak tepi atas elemen/kartu/tabel ke panel atas terkunci tepat **10px** (`padding-top: 10px;` atau `gap: 10px;`).
  2. **Panel Bawah (Sub Panel / Lower Panel 40px)**: Jarak tepi bawah elemen/kartu/tabel ke Sub Panel terkunci tepat **10px** (`padding-bottom: 10px;` atau `gap: 10px;`).
  3. **Panel Samping Kiri (Sidebar / Left Navigation)**: Jarak tepi kiri elemen/kartu/tabel ke sidebar terkunci tepat **10px** (`padding-left: 10px;`).
  4. **Panel Samping Kanan (Tepi Layar / Right Viewport Edge)**: Jarak tepi kanan elemen/kartu/tabel ke batas kanan monitor terkunci tepat **10px** (`padding-right: 10px;`).
- **Workspace Container Full-Perimeter Clearance**: Setiap container ruang kerja (`.admin-content`, `#mockup-table-canvas-wrap`, dialog container) konsisten menerapkan `padding: 10px 10px 10px 10px !important; box-sizing: border-box !important; gap: 10px !important;`.
- **Single Perimeter Ownership SSOT (Zero Nested / Double Padding)**: Kontainer induk workspace (`#admin-content-area` / `.admin-content`) adalah SATU-SATUNYA pemilik `padding: 10px` perimeter ruang kerja. Modul, view, grid-wrapper, atau split-panel apa pun yang di-render ke dalamnya **DILARANG KERAS** menambahkan `padding: 10px` lagi pada elemen wrapper terluarnya (`<div style="padding:10px; ...">`). Penambahan padding anak menciptakan akumulasi padding ganda (10px + 10px = 20px Phantom Gap) yang merusak estetika dan melanggar presisi 10px.
- **Zero Phantom Gaps**: Dilarang menggunakan margin ganda (20px–30px) atau jarak rapat 0px terhadap panel tepi. Seluruh perimeter dan celah internal seragam presisi 10px.

### 1.2.1 Mandatory Round-Ten Element Height & Spacing Invariant (10px Multiples SSOT)
- **Aturan Angka Bulat Kelipatan 10 (Strict Round-Ten Sizing Rule)**: Seluruh tinggi elemen antarmuka (`height`, `min-height`, `max-height`) — termasuk panel, header, footer, dock, banner, toolbar, baris tabel, input, dan tombol — serta jarak spasial (`padding`, `gap`, `margin`) **WAJIB menggunakan angka bulat puluhan kelipatan 10** mulai dari `10px` ke atas (`10px`, `20px`, `30px`, `40px`, `50px`, `60px`, `70px`, `80px`, dst.).
- **Larangan Angka Ganjil/Pecahan Non-Puluhan**: Dilarang menetapkan tinggi komponen baru dengan angka tanggung seperti `26px`, `32px`, `34px`, `36px`, `44px`, `46px`, `48px`, atau `54px`. Seluruh komposisi wadah dan isi wajib selaras secara matematis dalam kelipatan 10 (contoh: Dock `60px` dengan padding `10px` dan tombol `40px`; Sub Panel `40px` dengan tombol `30px`; Banner `40px`; Master CTA `60px` dengan tombol `40px`).

### 1.2.2 Admin-Only Internal Code Visibility Invariant (Zero Codes in Tutor & Student UI)
- Seluruh kode internal sistem (**kode soal/tes**, **kode kelas**, **kode tutor**, **kode ruang** seperti `R-01`, **NIS / Student ID**, dan kode internal lainnya) **HANYA boleh muncul di Admin Workstation (`room.html`)**.
- **Tutor Desk (`cec-desk.html` / `top-desk.html`)** dan **Student Portal** wajib selalu menampilkan **Nama Manusiawi** (nama kelas, nama ruangan seperti `CEC Hall`, nama tutor, nama topik/ujian, dan nama siswa) tanpa memunculkan kode internal.

### 1.2.3 Zero Double-Containment Invariant (No Box-Inside-Capsule / Jangan Ganda)
- **Aturan Tunggal Wadah (Single-Layer Containment SSOT)**: Dilarang keras membungkus kotak/pill berborder di dalam kapsul/panel luar berborder (`kotak dalam kapsul`).
- **Kalau Kapsul ya Kapsul, Kalau Kotak ya Kotak**:
  - Untuk bar tersegmen (tab filter kelas, bar KPI ringkas seperti `DEBT | UNPAID | PAID`), gunakan **satu wadah tunggal (`40px`)** tanpa padding dalam dan tanpa border kotak ganda pada item di dalamnya — item dipisahkan hanya dengan garis vertikal tipis `1px` (`border-right`) dan `:last-child { border-right: none; }`.
  - Jika elemen menggunakan kartu/kotak individual berborder, letakkan langsung di grid tanpa pembungkus kapsul luar.

- **Strict Top Element Invariant & Direct Ceiling Docking SSOT**:
  Elemen pertama (paling atas) di dalam workspace container MUTLAK HANYA BOLEH salah satu dari dua entitas:
  1. **Table Header (`thead` dari `.table-wrap`)** untuk tampilan tabel/datagrid. Header tabel wajib menempel langsung pada ceiling ruang kerja dengan jarak persis 10px dari Top Panel (diberikan oleh padding 10px container induk). DILARANG KERAS menyisipkan sub-header bar, banner judul tabel, bar info, badge strip, atau legend mengambang di atas tabel!
  2. **Active Interactive Card** untuk tampilan dashboard/kontrol (kartu yang memiliki tombol aksi, filter dinamis, atau form interaktif). Dilarang membuat kartu statis yang hanya berisi teks keterangan atau info pasif di atas workspace.
- **Sub Panel Monopoly for Legends, Triage & Summaries**: Seluruh indikator status (Legend titik Full/Partial/Missed, Grade A/C/E), triage pills, counter akumulasi mingguan, dan action buttons WAJIB 100% berlabuh di **Sub Panel bawah (40px Lower Panel / `#admin-bottom-infobar`)** via `window.setBottomInfobar(leftHtml, rightHtml, centerHtml)`. Dilarang menempatkan legend atau keterangan rekap di atas atau di sekitar datagrid.

### 1.3 Sub Panel (Lower Panel `.workspace-lower-panel`) Architecture & In-Panel 30px Button Invariant
- **Official Terminology**: The term **"Sub Panel"** is the official designation for the Lower Panel (`.workspace-lower-panel` docked at the bottom of the workspace).
- **Strict 40px Height Alignment**: Sub Panel height is strictly **`40px`** (`height: 40px !important; min-height: 40px !important; max-height: 40px !important; line-height: 40px !important; box-sizing: border-box;`), aligning with sidebar footer (`.sidebar-footer` / Sub Corner) and 40px table headers/footers.
- **In-Panel 30px Button Invariant**: Buttons and form controls inside any panel (Sub Panel, toolbars, filter strips) strictly enforce **`30px`** height (`height: 30px !important; line-height: 28px !important; padding: 0 12px !important; font-size: 12px !important; border-radius: 4px !important;`), leaving exact 5px vertical margin.
- **Workspace Containment**: Docked flush at bottom, reserved for action buttons, summary info, search, triage pills. Table footers (`tfoot`) live 100% inside `.table-wrap` and NEVER enter Sub Panel.
- **Mandatory Sub Panel Edit Mode Button on All Table Pages**: On **EVERY workspace page or view containing a datagrid or table** (e.g. `#organization`, `#classes-hub`, `#students`, `#vocab-vault`, `#settings?tab=audit`, `#registration`, etc.), the 40px Sub Panel (`setBottomInfobar`) **MUST feature an authoritative 30px "Edit Mode" button** (`[Edit Mode]` / `[Done Editing]`). Clicking this button toggles Master Edit Mode (`window.toggleGlobalEditMode()`), activating inline Excel gridlines across the table. In-row buttons dedicated solely to "Edit" are strictly forbidden.
- **Sub Panel Zone Placement Invariant (Left Search — Center Info — Right Actions / Edit Mode Always Rightmost)**:
  - **Left (`leftHtml`)**: Search bar / filter controls (when present).
  - **Center (`centerHtml`)**: General page info / summary counters (e.g., `Total Tests`, `Enrolled`, `Class Avg`, schedule status), when present.
  - **Right (`rightHtml`)**: Action buttons, with the **`Edit Mode` button ALWAYS positioned at the far right (paling kanan)**.
- **Uniform Borderless Solid D2→D3 Color for All Bottom Bar Buttons**: All action buttons inside `#admin-bottom-infobar` / `.workspace-lower-panel` MUST share a uniform borderless solid fill elevated from the `D1` bar (`background: var(--dark-chrome); border: none; color: #e5e7eb;`, hover `background: var(--dark-hover); color: #ffffff;`), zero white outline border, highlighting with a solid semantic/accent fill only when an edit toggle is actively ON.
- **Admin Workstation Sidebar Navigation (`room.html` SSOT)**: The `CEC | TOP` official logo switcher (`icons/cec-logo.svg` & `icons/top-logo.svg`) sits at the top of `#admin-sidebar` (`#sidebar-top-corner-container`, transparent, borderless, sharp `border-radius: 0` original shape). Duplicate top-right `#topbar-tenant-switcher` is prohibited. The `EXIT / LOGOUT` button (`#admin-logout-btn`) sits at the bottom of `#admin-sidebar` (`.sidebar-corner-bottom`, `40px`).

### 1.4 Centered Loading States & Canonical Component Invariant (Rule SSOT)
- **Zero Corner-Drifting Rule**: All loading spinners, skeletons, and async messages strictly render centered horizontally and vertically (`display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; width: 100% !important; height: 100% !important; flex: 1 1 0 !important; margin: auto !important;`). Spinners must NEVER drift into top-left or corners.
- **Canonical Helper**: All async views and tab switches MUST use `getLoadingStateHtml(message)` from `js/app.js` and `js/admin/app.js`.
- **Global & Admin CSS Redundancy**: `.topscore-loading-center` declared in both `css/style.css` and `css/admin/admin-tables.css`. Raw untracked spinners strictly prohibited.
- **Modal & Card Containment**: Inside `.modal-box`, `.modal-body`, `.modal-content`, or `.card`, automatically enforces `min-height: 180px !important;`.

### 1.5 Floating Window Architecture (Window, Wizard, Card & Popup SSOT)
- **1.5.0 Standardized "Badge Area" vs "SIGN Area" Architecture**:
  - **Badge Area** (`.badge-area` / `.modal-badge-area`): Dedicated visual status or focal container positioned specifically **ABOVE the Title Area** in floating dialogs, wizard cards, and focus windows (e.g. Pre-Exam Focus Modal, Confirm Logout Modal, Verification Dialogs). Geometry: **`50px × 50px`** (Round-Ten), rounded square (**`border-radius: 10px`**), **borderless Claymorphism**.
  - **SIGN Area** (`.sign-area` / `.hazard-sign-area`): Dedicated visual hero status glyph container positioned specifically **UNDER the Title Area** (e.g. Incomplete Test Warning, Alert Windows).
    - **No Divider Rule**: The SIGN Area connects seamlessly into the body without an internal divider line (`border-bottom: none !important;`).
    - **50% Window Width Square Rule**: The icon container is strictly a **Square** scaled to **50% of the modal box width** (`width: 50% !important; aspect-ratio: 1 / 1 !important; border-radius: 10px !important;`), with a centered SVG icon scaled to 50–55% of the box, soft clay elevation (zero neon/ambient glow), and high-contrast styling.
- **1.5.1 Standardized "Title Area" Height Invariant (`40px` 1-Line / `60px` 2-Line) & Striking Semantic Backgrounds (SSOT)**:
  - Official term **"Title Area"** (`.title-area` / `.modal-header`):
    - **1 Baris Teks (Default)**: Height strictly baku **`40px`** (`height: 40px !important; min-height: 40px !important; max-height: 40px !important; flex-shrink: 0 !important;`).
    - **2 Baris Teks (`.dual-line`)**: Height strictly baku **`60px`** (`height: 60px !important; min-height: 60px !important; max-height: 60px !important; flex-shrink: 0 !important;`).
  - Both variants enforce **borderless Claymorphism** (`border: none`; tanpa rim putih `rgba(255,255,255,0.16)` / Satin Hairline per `§1.5.4` & `§6.12`).
  - **Striking Semantic Area Background (Warna Aksen Terlihat Mencolok pada Kanvas Area)**:
    - Seluruh aksen warna tema/status **WAJIB diberikan ke bagian background AREANYA secara tegas dan mencolok** (bukan gradasi tipis transparan dan bukan pada font tulisannya) agar pengguna langsung mengenali tipe jendela secara instan:
      - 🔵 **Technical / Wizards / Config**: Tactical Cyan (`#0284c7` / `#0369a1`).
      - 🔴 **Danger / Permanent Delete / Kick**: Danger Red (`#b91c1c` / `#dc2626`).
      - 🟡 **Warning / Conflict Resolver**: Warning Amber/Gold (`#b45309` / `#d97706`).
      - 🔷 **Info / Student Records**: Info Navy (`#1d4ed8` / `#1e40af`).
      - 🟣 **Vault / Engine / Item Bank**: Vibrant Violet (`#6d28d9` / `#7c3aed`).
      - 🔴 **Pillar A (Admin / Master Curriculum)**: Grade E Red (`var(--quad-a)` / `var(--grade-e)`).
      - 🟡 **Pillar B (Batch / Board / Live Sessions)**: Grade C Yellow (`var(--quad-b)` / `var(--grade-c)`).
      - 🟢 **Pillar C (Class / Active Learning)**: Grade A Green (`var(--quad-c)` / `var(--grade-a)`).
      - 🟣 **Pillar D (Data / Vault / System)**: Purple (`var(--quad-d)` / `#a855f7` dark, `#7e22ce` light).
  - **Pure 16px Left-Aligned White Title Typography & Right-Anchored Icon (Judul Rata Kiri, Ikon di Ujung Kanan)**:
    - Teks judul **MUTLAK RATA KIRI** (`text-align: left; display: flex; align-items: center;`), sedangkan kotak ikon (`.title-icon-box` / ikon header) **MUTLAK berada di ujung KANAN** (`flex-direction: row-reverse; justify-content: space-between; width: 100%;` pada `.title-left-group`).
    - Ukuran font **WAJIB 16px Inter 800/900 ALL CAPS** (`font-size: 16px !important; font-family: var(--fm-font-display, 'Inter', sans-serif) !important; font-weight: 800 !important; text-transform: uppercase !important; letter-spacing: 0.04em; color: #FFFFFF !important;`).
  - **Strict Zero-Clutter Invariants (Zero Subtitle, Zero Pill, Zero Description)**:
    - **Zero Subtitle & Zero Pill in Header**: Title Area HANYA berisi Ikon dan Judul 16px. DILARANG ada teks deskripsi, subtitle, atau teks di dalam kotak/pil/tag di area header. Sisi kanan header bebas dari tombol silang `✕`. *(Pengecualian Resmi per `§5.2` & `DECISION-102`: **Person Identity Card** `.person-bento-card` — Student Card & Tutor Card — menampilkan metadata `16px` di ujung kanan header seperti `TOP Tutor`, `CEC Tutor`, atau `Program Batch`.)*
    - **Strict Zero-Description Invariant in Modal Body**: DILARANG menambahkan kartu/panel penjelasan atau kalimat deskriptif yang tidak diminta oleh pengguna. Konten modal murni hanya kontrol form/input aktual.
  - **100% English Language Invariant**: Seluruh judul, label formulir, tombol aksi, dan status dalam modal dan CTA wajib 100% dalam bahasa Inggris murni tanpa campuran bahasa Indonesia.
- **1.5.2 Standardized 40px "Toolbar Area" & 60px "CTA Area" Invariant**:
  - Toolbar Area: 40px height with 30px controls.
  - CTA Area (Modal Footer): **60px height** (`10px` top + `40px` button + `10px` bottom = `60px` exact) with **40px Round-Ten buttons** (`height: 40px !important; line-height: 40px !important;`), **borderless Claymorphism** (`border: none`; tanpa rim putih `rgba(255,255,255,0.16)` / Satin Hairline per `§1.5.4` & `§6.12`).
- **1.5.3 Max Height Limit & Full-Screen Mobile Modal Invariant**:
  - **Desktop Admin Modals**: Capped at **75vh–80vh** (`max-height: 80vh !important;`) with internal scroll in `.modal-body`.
  - **Mobile Full-Screen Modals/Wizards (Tutor Desk, Student Lobby, Dialogue Room)**: Seluruh pop-up, wizard, dan window besar di tampilan mobile WAJIB **full-screen** (`width: 100%; max-width: 100%; height: 100%; border-radius: 0; padding: 0;`) dengan **`bottom: 40px`** agar **banner bawah `40px` (`#bottom-app-banner`) TIDAK PERNAH tertutup**.
- **1.5.4 Universal Floating Window Close Policy & Button Alignment Invariant (SSOT)**:
  - **Eradication of Top-Right 'X'**: Floating windows, dialogs, and modals MUST NOT render a top-right 'X' close button (`✕` / `&times;` / `.btn-close`) anywhere in the application.
  - **Universal N-Button Spatial Distribution Invariant in CTA Area (Aturan Spasial Baku N-Tombol di CTA Area SSOT)**:
    - **1 Tombol (Single Button Invariant)**: Posisi **MUTLAK DI TENGAH (Centered)** (`margin: 0 auto !important; justify-content: center !important;`). Contoh: tombol tunggal `OK`, `CONTINUE`, atau dialog informasi tunggal.
    - **2 Tombol (Dual Buttons — "Ujung dan Ujung")**: Posisi **UJUNG DAN UJUNG (Flush Opposite Ends)**. Tombol penutup/sekunder (`CLOSE`) menempel rapat di ujung KIRI (`margin-right: auto !important;`), dan tombol aksi utama (Save/Submit/Confirm) menempel rapat di ujung KANAN (`justify-content: space-between !important;`).
    - **3 Tombol (Triple Buttons — "Kiri, Tengah, Kanan")**: Posisi **KIRI, TENGAH, DAN KANAN (Left, Center, Right)**. Tombol penutup/kembali (`CLOSE` / `BACK`) di ujung KIRI, tombol aksi alternatif/sekunder (misal Reset/Preview) di TENGAH, dan tombol aksi utama (Save/Submit/Next) di ujung KANAN (`justify-content: space-between !important;`).
    - **4 Tombol atau Lebih (N-Buttons Distribution)**: Terdistribusi merata dari ujung kiri ke ujung kanan (*evenly distributed edge-to-edge* via `justify-content: space-between !important;`).
    - **Universal Left-Anchored `CANCEL` / `CLOSE` Button Standard (SSOT)**: Seluruh tombol batal/penutup **MUTLAK berada di ujung KIRI CTA Area** dengan warna solid **merah Grade E clay** (`var(--grade-e, #B91C2E)`, teks putih). Gunakan label **`CANCEL`** untuk dialog aksi/konfirmasi yang memiliki pasangan tombol kanan (`CONFIRM`, `UPDATE PIN`, `CLOSE SESSION`, `RECORD PAYMENT`, `START EXAM`); gunakan label **`CLOSE`** untuk pop-up baca saja (`CLASSMATE PROFILE`, `TUTOR PROFILE`, `PROFILE`). DILARANG menggeser tombol batal/penutup ke tengah saat ada tombol aksi di kanan.
  - **Button Size Golden Rules**:
    - Modal CTA Area (inside **60px** CTA Footer — `10px` top + `40px` button + `10px` bottom = `60px` exact, CEC & TOP): Strictly **40px** Round-Ten height (`height: 40px !important; line-height: 40px !important; padding: 0 10px`–`20px !important; font-size: 12px !important; font-weight: var(--fw-strong) !important; border-radius: 10px !important;`). Must never exceed 40px.
    - In-Panel / Toolbar: Strictly **30px** Round-Ten height (`height: 30px !important; line-height: 28px !important; padding: 0 10px !important; font-size: 12px !important; border-radius: 10px !important;`). Must never exceed 30px.
  - **CTA Confirmation Modal Button Standard (`CANCEL` / `CLOSE` Red Left / `CONFIRM` Grade A Green Right — SSOT)**:
    - **Title Area (`40px`)**: Latar gelap institusi (`var(--hdr-dark)`), teks putih kapital (`#FFFFFF`), flush penuh tanpa padding luar.
    - **Body & CTA Area (`60px`, tombol `40px`, margin atas/bawah tepat `10px`)**: Latar **terang netral** (`var(--tier-inset)` / `#FFFFFF`), tanpa border luar, sudut **`10px`**. Distribusi tombol otomatis: 1 tombol **centered**, 2 tombol **kiri & kanan**, 3+ tombol **evenly spaced**.
    - **Tombol Kiri (`CANCEL` untuk dialog konfirmasi/aksi · `CLOSE` untuk pop-up baca saja)**: **Solid Merah Clay** (`var(--grade-e, #B91C2E)`, teks putih `#FFFFFF`, tinggi `40px`, radius `10px`).
    - **Tombol Kanan (`CONFIRM` / `UPDATE` / aksi konfirmasi utama)**: **Solid Grade A Hijau Clay** (`var(--grade-a, #0E8A4D)`, teks putih `#FFFFFF`, tinggi `40px`, radius `10px`). *(Untuk tombol utilitas/sekunder netral seperti `+ CUSTOM`, gunakan solid **putih clay** `var(--tier-card)` teks gelap.)*
    - **Strict Stationary Hover**: DILARANG bergerak fisik saat hover (`transform: none !important;`).
  - **CTA Ghost-to-Solid Button Invariant (Admin Dark-Footer Toolbar Legacy)**:
    - Tombol aksi sekunder pada toolbar/panel gelap Admin tetap boleh menggunakan pola Ghost-to-Solid (`background: transparent !important;`, border 1.5px, hover solid matte, `transform: none !important;`).
  - **Zero White-Line / Pure Claymorphism Guard**: Gunakan `border: none` + outer drop shadow + subtle dark bottom inset (`inset 0 -3px 6px rgba(0,0,0,...)`). Dilarang menggunakan `--satin-*`, `inset ... rgba(255,255,255,...)`, `0 1px 0` white hairline, outer white ring, maupun white `drop-shadow` glow. Untuk shell modal/kartu ber-header gelap, set outer shell `background: transparent` + `border-radius` terpisah pada header (`10px 10px 0 0`) dan body/footer (`0 0 10px 10px`).

### 1.5.5 Unified Duplicate Resolver & Large Datagrid Dialog Invariant (SSOT)
- **Unified Workspace Layout**: Dialog peninjauan duplikasi profil siswa dan soal menyatukan seluruh cakupan (Same Class dan Cross-Class) dalam satu kanvas utuh tanpa tab navigasi terpisah yang memperlambat alur kerja.
- **Strict 1380px Modal Box Dimension**: Dialog yang memuat tabel data 8 kolom atau lebih wajib menerapkan `max-width: 1380px !important; width: 96vw !important;` (menggantikan pembatas sempit `.modal-box-lg 960px`) guna menjamin seluruh kolom (`RECORD UUID`, `PROGRAM / LEVEL`, `BATCH`, `INSTITUTION`, `ATTEMPTS`, `CREATED AT`, `ACTION`, dan `RESULT PREVIEW`) tampil utuh tanpa terpotong (*Universal Zero-Truncation*) dan tanpa memicu scrollbar horizontal di dalam kartu.
- **Card Header Single-Line Nowrap**: Baris judul kartu grup duplikat menggunakan `flex-wrap: nowrap` sehingga baris nama siswa dan kotak pratinjau `RESULT:` tampil simetris dalam satu baris sejajar.

### 1.5.6 Strict Zero-Pill & Zero-Box Inline Status Tag Invariant
- **Eradication of Boxed Tags**: Tag status inline (seperti `(Cross-Class)`, `(Same Class)`, `(Repeat - 130)`, `(Alumni - 131)`) **MUTLAK DILARANG KERAS MENGGUNAKAN BORDER KOTAK, OUTLINE SQUIRCLE, ATAU LATAR BELAKANG PILL CAPSULE**.
- **Pure Typography Inline Standard**: Tag status murni berupa teks tebal berbobot `font-weight: 600–700` dengan ukuran baku `font-size: 12px !important;` yang menempel rapi di sebelah nama siswa atau label grup:
  - **Repeat (Table-Only Clean Tag)**: Format ringkas tanpa kata `Repeat` dan tanpa kurung: **`Nama Siswa - 123`** (bukan `(Repeat - 123)`), berwarna **Ube Latte Purple (`#6B21A8` light / `#C084FC` dark)** **hanya di dalam tabel (`td`)** — di luar tabel (card/title) tetap netral.
  - **Alumni**: Warna **Ube Latte Purple (`#6B21A8` / `#C084FC` — `var(--grade-star)`)**, contoh: `Siti Qori' Atun Hizbaeni (Alumni - 131)`.
  - **Cross-Class**: Warna Oranye Thai Tea (`var(--grade-d, #f47c2d)`), contoh: `Duplicate Group 1 — Name: "..." (Cross-Class)`.
  - **Same Class**: Warna kuadran aktif (`var(--quad-c)` / `var(--primary-tactical)`), contoh: `Duplicate Group 1 — Name: "..." (Same Class)`.
- **Mutual Exclusivity**: Status `(Repeat - ...)` dan `(Alumni - ...)` bersifat saling eksklusif; siswa yang mengulang tidak boleh menampilkan tag alumni.

### 1.5.7 Ordinal Superscript Invariant (`1ˢᵗ`, `2ⁿᵈ`, `3ʳᵈ`, `4ᵗʰ` SSOT)
- **Mandatory Superscript for Ordinal Suffixes**: Seluruh angka ordinal berbahasa Inggris di dalam UI (`1st`, `2nd`, `3rd`, `4th`, ..., `20th`, `21st`, dst. seperti pada pemilih pertemuan `1ˢᵗ Meeting`, tingkat kelas, maupun label urutan) **WAJIB menampilkan akhiran (`st`, `nd`, `rd`, `th`) dalam format superscript**:
  - Pada elemen HTML: gunakan `<sup>st</sup>`, `<sup>nd</sup>`, `<sup>rd</sup>`, `<sup>th</sup>` (`font-size: 0.65em; vertical-align: super; line-height: 0;`).
  - Pada elemen teks murni yang tidak mendukung markup HTML (seperti `<option>` pada `<select>`): gunakan karakter Unicode superscript (`ˢᵗ`, `ⁿᵈ`, `ʳᵈ`, `ᵗʰ`, mis. `1ˢᵗ`, `2ⁿᵈ`, `3ʳᵈ`, `20ᵗʰ`).

### 1.6 Architectural Anti-Freeze & Performance Invariants

#### 1.6.1 MutationObserver Loop Prevention & DOM Re-Entrancy Guard (Anti-Freeze Invariant)
Always disconnect observers or flag `isMutating` during programmatic DOM updates.

#### 1.6.2 In-Memory Reference Data Caching & Anti-Query-Waterfall Invariant
Cache structural reference data in memory; never re-query static tables on every tab switch.

### 1.7 Protokol Audit Tangkapan Layar & Visual Invariant Audit (7 Pillars SSOT)
Setiap kali pengguna mengunggah tangkapan layar (screenshot), agen WAJIB secara proaktif melakukan audit visual menyeluruh berdasarkan 7 pilar tanpa menunggu diminta:
1. **Spacing, Container Gaps & 4-Way Panel Perimeter (Strict 10px Lock)**: Jarak 10 pixel BUKAN HANYA antar-elemen (kartu, form, tombol, toolbar, tabel), melainkan juga berlaku MUTLAK sebagai jarak pembatas perimeter dengan panel atas (Top Panel), panel bawah (Sub Panel), dan panel samping (Sidebar & tepi kanan). Seluruh sisi terkunci tepat 10px (`padding: 10px; gap: 10px;`), bebas gap ganda 20px–30px atau phantom gaps.
2. **Card Internal Padding (Strict 10px Lock)**: Jarak konten dalam kartu ke garis border luar tepat 10px.
3. **Dual-Scale Typography Architecture**: Skala terpusat (12px, 14px, 16px, 20px, 30px, 40px); mutlak nol font sub-12px dan nol angka perantara liar (18px, 13px, 15px).
4. **Punctuation & Zero-Truncation**: Titik dua wajib menempel ke kata tanpa spasi (`Label:` bukan `Label :`), teks tidak terpotong (*zero truncation/ellipsis*).
5. **Color SSOT, Semantic Precision & Single Hybrid Light Verification Mandate**: Menggunakan token resmi (**9-Color Beverage Palette**, **D1–D4 / L1–L4 2.5% steps**, **Honey Grade C `#B58900`/`#FACC15` sebagai aksen bersama CEC & TOP dengan teks putih `#FFFFFF`**, **Ube Latte `#6B21A8`/`#C084FC`** untuk nickname & tag `- 123` khusus tabel, **Hibiscus Pink `#9D174D`/`#F9A8D4`**, dan `var(--quad-c)` / `var(--primary-tactical)`). Dilarang hardcode warna legacy (`#9F465C`/`#E08FA3` TOP Rose, Fruit Palette, `#131C31`/`#0E1626`, `#D5D5D5`/`#D3D6DE`, `#38bdf8` di chrome TOP). **Sistem hanya memakai 1 tema aktif — tidak perlu perintah cek ganda Dark/Light/Navy.** Dilarang menggunakan warna hijau Grade A pada status input belum terverifikasi.
6. **Language Purity (100% English)**: Seluruh label, judul, tombol, dan pesan instruksi wajib dalam bahasa Inggris murni (zero mixed languages).
7. **Clutter & Redundancy Eradication**: Mutlak nol deskripsi redundan (*Zero Subtitle Clutter* & *Zero Description Clutter*) dan mutlak nol pendaran neon liar pada posisi standby (*Flat Enterprise Precision & Zero Standby Aura*).

### 1.8 Standardized 40px Bottom Banner Invariant (`#bottom-app-banner` / `.topscore-locked-banner`) (SSOT)
Seluruh halaman sistem TopsCore LMS (Student Realm, Tutor Desk, & Admin Workstation) menerapkan banner bawah permanen terkunci (**Locked Base Banner**) seragam **`40px`**:
1. **Strict 40px Uniform Height Lock**: Tinggi banner bawah terkunci mati tepat **`40px`** (`height: 40px !important; min-height: 40px !important; max-height: 40px !important; box-sizing: border-box !important;`) di **seluruh platform (HP/Mobile maupun Admin Desktop)** — titik ideal untuk area sentuh tombol (`40×40px`) dan tetap mematuhi **Round-Ten (`10px` multiples)**.
2. **Centered Alignment SSOT**: Logo `topscore` berada tepat di tengah (*centered*) secara mutlak di seluruh realm (`justify-content: center !important; text-align: center !important;`).
3. **Dual-Viewport Invariant Execution**:
   - **Student & Tutor Realm (Mobile Corridor 430px)**: Banner terkunci terpusat pada koridor mobile (`max-width: 430px !important; margin: 0 auto !important; left: 0; right: 0; bottom: 0; position: fixed !important;`).
   - **Admin Desktop Realm (100vh Workstation)**: Banner menempel di dasar layar monitor (`width: 100vw; bottom: 0; left: 0; position: fixed !important;`). Konsol kerja `#admin-console` dan `.admin-sidebar` memotong tepat **`40px`** (`height: calc(100vh - 40px) !important; max-height: calc(100vh - 40px) !important; bottom: 40px;`).
4. **Internal Spacing & Clearance**:
   - Pada halaman scrollable, body mengalokasikan `padding-bottom: calc(40px + env(safe-area-inset-bottom, 0px)) !important;`.
   - Pada halaman zero-scroll (`result.html`, `test.html`, `storytelling_test.html`), kontainer memotong tepat `40px` (`calc(100dvh - 40px)`).
   - Tombol ikon di dalam banner bawah (Logout / Exit) berukuran tepat `40px × 40px` (`top: 0`) pada HP dan `30px` (margin `5px` atas/bawah) pada Admin Desktop.
5. **Uniform Brand Typography & Locked Bottom Banner Colors (SSOT)**:
   - **Background & Text/Logo**: Background **Super-Dark Solid `#000000`** dan teks/logo `topscore` menggunakan putih anti-silau **`#EEEEEE`** secara permanen di **kedua institusi (TOP & CEC)**, dengan border atas `1px solid rgba(255, 255, 255, 0.14)`.

### 1.9 Workspace Dual-Zone Rule (Card + Table Layout Invariant SSOT)
Dalam perancangan workspace/halaman workstation admin yang memadukan Kartu Kontrol / Governance / Indikator (*Cards/Panels*) dengan Tabel Data (*Data Table/Datagrid*), arsitektur tata letak **MUTLAK** memilih salah satu dari 2 format resmi:
1. **Split Horizontal (Cards Kiri & Tabel Kanan)**:
   - `Cards/Panels di sisi KIRI` (proporsional 35%–40%), `Table di sisi KANAN` (60%–65%).
   - Digunakan optimal HANYA jika tabel memiliki sedikit kolom ($\le 6$–7 kolom) atau cards membutuhkan ruang vertikal penuh dari atas ke bawah.
2. **Split Vertikal (Cards Atas & Tabel Bawah — SSOT Multi-Column Datagrids)**:
   - `Cards/Panels di sisi ATAS` (dalam satu baris horizontal / grid multi-kolom yang proporsional, `flex: 0 0 auto;`, tinggi baku terikat ~160px–180px).
   - `Table di sisi BAWAH` (memanfaatkan lebar layar penuh / *full-width container*, `flex: 1 1 0 !important; min-height: 0 !important;`).
   - **Wajib diterapkan saat tabel memiliki banyak kolom ($\ge 8$–12 kolom)** seperti Curriculum Hub (`#classes-hub`), Roster Table, dan Matriks Kelas, agar seluruh kolom data memiliki ruang horizontal yang lega, bebas kompresi/crowding, dan bebas pemotongan teks (*zero text wrapping/truncation*).
3. **Strict Zero Toolbars Invariant**:
   - Di dalam body workspace dilarang keras membuat toolbar mandiri (seperti search bar, filter bar, atau action button bar mengambang di antara card dan table). Seluruh filter dan aksi global wajib berlabuh di Top Panel atau Sub Panel (40px Lower Panel).
4. **Strict 100vh Lock**:
   - Workspace container tetap terkunci penuh (`height: 100% !important; overflow: hidden !important; gap: 10px; padding: 10px; box-sizing: border-box;`). Tabel di bagian bawah menggunakan `.table-wrap` dengan `overflow-y: auto !important; overflow-x: auto !important;` sehingga scrollbar hanya terjadi di dalam area tabel data.

### 1.10 Alphabetical Ordering First Priority Invariant (SSOT Aturan Baku Pengurutan Alfabetis)
Setiap kali sistem melakukan pengurutan (*sorting*), merender daftar modul, kartu komponen, dropdown list, option menu, atau elemen antarmuka yang setara, **urutan alfabetis (Alphabetical A–Z) MUTLAK menjadi aturan yang dipertimbangkan pertama kali (First Priority Consideration)**:
1. **Modul Pembelajaran & Evaluasi (Evaluation Engines)**:
   - Urutan nama modul dalam satu keluarga engine wajib selalu tersusun alfabetis:
     1. **Recognition Module** (R)
     2. **Spoken Module** (S)
     3. **Written Module** (W)
   - Berlaku seragam pada kartu kontrol tata kelola (*Governance Cards*), aturan pacing kata/frase (*Pacing Cards*), deskripsi engine di kolom tabel workstation, modal pengaturan, dan definisi metadata kurikulum.
2. **Dropdown, Option List & Komponen Seleksi**:
   - Seluruh daftar pilihan dalam `<select>`, dropdown menu kustom, checkbox list, dan filter yang tidak memiliki hierarki numerik bawaan (seperti Level 1, 2, 3) WAJIB diurutkan secara alfabetis (A–Z) guna memudahkan pemindaian visual (*visual scanning*) yang intuitif dan cepat.
3. **Pengecualian**:
   - Hanya dikecualikan jika ada hierarki ordinal/numerik yang tegas dan mengikat (misal: urutan jenjang Level 1 $\rightarrow$ Level 2 $\rightarrow$ Level 3, urutan ranking juara 1 $\rightarrow$ 2 $\rightarrow$ 3, atau urutan topik kurikulum A1 $\rightarrow$ A2 $\rightarrow$ B1).

### 1.11 Single Active Theme Architecture (No Dark/Light Toggle Check)
TopsCore LMS menggunakan **1 tema aktif tunggal** (Single Hybrid Light Theme: **CEC Charcoal `D1–D4 #000000..#333333` / `L1–L4 #FFFFFF..#ECECEC`**, **TOP Deep Petrol Navy/Ice `D1–D4 #000000..#032F49` / `L1–L4 #FFFFFF..#E6EDF1`**, **Shared Honey Grade C Accent `#B58900`/`#FACC15` dengan teks putih `#FFFFFF`**). Perintah pengecekan ganda tema Dark/Light/Navy telah **dihapus**. Skor `ABCDE` memakai **9-Color Beverage Palette** (`§3.5`).

---

## Bab 2: Tipografi & Skala Font Terpusat (Single-Font Architecture: Inter SSOT)

### 2.0 Single-Font System Architecture (100% Inter Typeface SSOT)
TopsCore LMS strictly governs typography through a pure Single-Font Architecture:
1. **`Inter`** (`--font-sans` / `--fm-font-sans` / `--font-display` / `--fm-font-display`):
   - **Exclusive Typeface**: The font **`Inter`** (`'Inter', sans-serif`) is the single authoritative typeface used throughout the entire application for all headers, titles, cards, hero metrics, datagrids, form controls, and CTAs.
   - **Eradication of Outfit**: The previous font `Outfit` is completely eradicated and forbidden from all parts of the system.
   - **Unified 3-Tier Weight Hierarchy (Single Theme SSOT — `500 · 600 · 800`)**: Visual contrast and hierarchy are strictly standardized into **3 role-based weight tiers** via CSS tokens (`--fw-body`, `--fw-strong`, `--fw-title`) across the entire Single Hybrid Light theme:
     - `--fw-body: 500` (Medium — body text, descriptions, metadata, timestamps, normal table cells)
     - `--fw-strong: 600` (SemiBold — student names, sticky identifier columns, scores, grades, table headers, labels, badges, CTA buttons)
     - `--fw-title: 800` (ExtraBold — page titles, workspace headers, super-headers, card/modal titles, hero KPIs, brand titles)
2. **`JetBrains Mono` / Monospace** (`--font-mono` / `--fm-font-mono`):
   - **Role**: Technical, Security & Audit Data only (PIN verification displays, raw UUIDs, JSON logs).

### 2.1 Dual-Scale Typography Architecture & Authoritative 3-Level Typographic System
TopsCore LMS operates on a strict Dual-Scale Typography Architecture:
1. **Primary Structural Scale (20px – 16px – 14px – 12px SSOT & Authoritative 3-Level Typographic System)**:
   - **Level 1 (20px)**: Major Page Header (`.page-title`, `.workspace-title`), Student Greeting.
   - **Level 2 (16px)**: Title Area (40px 1-line / 60px 2-line), Modal/Card Titles (`.modal-title`, `.card-title`).
   - **Level 2.5 (14px Specialized)**: Reading/Storytelling Passages, Standalone Dropdown/Select (Modal CTA Buttons inside **60px** CTA Footer use `12px` / `40px` height per `§1.5.4`), Lead Subtitles.
   - **Level 3 (12px Baseline)**: Table data cells (`td`), table headers (`th`), Toolbar/Sub Panel buttons (30px), badges, form inputs, toolbars, descriptions.
2. **Secondary Functional Scale (30px & 40px Hero Metrics & Brand Hero Titles)**:
   - **Level 0 (30px KPI / Modular Hero)**: Large metrics, KPI values, session indicators, timer counter, student profile average score & grade showcase (`.metric-number`, `.kpi-val`, `#bottom-stat-avg-score`, `#stat-overall-grade-value`). Skala 30px memberikan wibawa identitas produk yang kuat, proporsional terhadap koridor 430px, dan selaras dengan kisi kelipatan 10px ($10\text{px} \times 3$). Replaces any legacy 25px, 26px, or 35px for exact 10px grid harmony.
   - **Level 00 (40px Hero Score)**: Single Score Hero Display on final score cards and modal certificates.
     *(Pengecualian Resmi: pada **Result Unified Score Bar** `result.html`, ketiga teks `#result-percentage`, `#result-predicate-text`, dan `#result-grade-val` dikunci seragam **`20px`** per `§6.12.8`.)*

### 2.2 Strict Zero Sub-12px Invariant across the entire system
- **Strict Zero Sub-12px Standard**: No font-size under 12px exists in TopsCore LMS (`min-font-size: 12px !important;`).
- All legacy 10px, 11px, 11.5px, 13px, and 15px are strictly eradicated and bound to authoritative scale tokens. Badges, toolbars, pills, captions, and domain headers are all locked to 12px.

### 2.3 Strict System-Wide Zero Emojis Invariant (Canonical Vector SVG Icons)
- Unicode emojis (e.g. 📚, 📝, ✏️, ⚠️) are permanently forbidden in UI chrome, data tables, and cards.
- All icons strictly render as clean SVG vector icons via canonical helper `getClassSvgIcon()` in `js/grading.js` (or `getSvgIcon()`).
- **Royal Crown Exception (King / Queen Batch Champions)**: Vector SVG crown (`getSvgIcon('crown')`) **IS allowed**, but **exclusively inside student photos** (Student Card `.person-bento-avatar` and `CLASSMATES` `.classmate-photo-wrap`, positioned at `top: 2px; left: 50%; transform: translateX(-50%);` close to the head). It **MUST NOT** appear in leaderboard name lists or table rows.

### 2.4 Mobile 350px Standard Viewport & Responsiveness
- All dialogs, cards, and forms must render cleanly on 350px mobile viewports without clipped text.

### 2.8 Standard Student Name (`studentName`) & Dashboard/Result Title (`Mr.` / `Miss`) (AGENTS.md §2.23)
- Student names across database, sessions, admin tables, exam rooms, and exports are authentic standard names (`studentName`).
- Gender honorific titles (`Mr.` / `Miss`) and champion titles (`King` / `Queen`) are presented on both the **Student Dashboard** (`dashboard.html`) and **Result Page** (`result.html`).

### 2.8.1 Adaptive Student Name Abbreviation Invariant (`renderSmartStudentName` & `formatMatrixStudentName` SSOT)
- **Full Name First (Hanya Disingkat Saat Tidak Muat)**: Seluruh tabel, kartu, lobby, wizard, Tutor Desk, dan Student Area (`CEC` & `TOP`) wajib menampilkan **nama lengkap** via `renderSmartStudentName()` (`js/api.js`) selama lebar kolom/kontainer masih muat (`scrollWidth <= clientWidth`). Penyingkatan otomatis hanya aktif jika ruang benar-benar sempit, dan otomatis kembali utuh jika kontainer melebar, dengan nama lengkap tersimpan pada tooltip `title`.
- **Urutan Prioritas Penyingkatan**: (1) **Nama Tengah** terlebih dahulu (`X.`, kanan ke kiri), (2) **Nama Depan / Awalan** kedua, (3) **Nama Belakang** terakhir.
- **Guard Anti-Inisial Mutlak ("Jangan Sampai Jadi Inisial")**: Minimal **1 kata penuh** non-inisial wajib selalu tersisa (penanda gender `I` / `Ni` tidak dihitung sebagai kata penuh). Dilarang mengubah seluruh nama menjadi inisial semua (seperti `M. R. P.` atau `A. F.`).
- **Kamus Singkatan Baku (Islam, Sasak, Bali, Jawa)**:
  - **Islam**: `Ahmad`/`Achmad`/`Akhmad`/`Ahmat` $\to$ `A.`, **SEMUA variasi `Muhammad`** (`Muhammad`, `Muhamad`, `Mohammad`, `Mohamad`, `Mochammad`, `Mochamad`, `Muhammada`, `Moch.`, `Moh.`, `Muh.`, `Mhd.`, `M`, `M.`) **WAJIB SELALU tampil sebagai `M.`** di seluruh sistem (Admin, Desk, Lobby, Result — tidak pernah di-expand kembali ke `Muhammad`, tanpa mengubah data legal di database), `Abdul`/`Abdur`/`Abdu` $\to$ `Abd.`, `Siti` $\to$ `St.`, `Haji` $\to$ `H.`, `Hajjah`/`Hajah` $\to$ `Hj.`.
  - **Sasak**: `Lalu` $\to$ `L.`, `Baiq` $\to$ `Bq.`, `Dende` $\to$ `Dd.`, `Mamiq` $\to$ `Mq.`, `Datu` $\to$ `Dt.`, `Raden` $\to$ `R.`.
  - **Bali**: `Ida Bagus` $\to$ `I.B.`, `Ida Ayu` $\to$ `I.A.`, `Anak Agung` $\to$ `A.A.`, `I/Ni Gusti` $\to$ `I/Ni Gst.`, `Cokorda`/`Tjokorda` $\to$ `Cok.`/`Tjok.`, `Dewa` $\to$ `Dw.`, `Desak` $\to$ `Dsk.`, serta urutan kelahiran `Wayan` (`Wyn.`), `Putu` (`Pt.`), `Gede` (`Gd.`), `Made` (`Md.`), `Kadek` (`Kd.`), `Nengah` (`Ng.`), `Nyoman` (`Nym.`), `Komang` (`Km.`), `Ketut` (`Kt.`).
  - **Jawa**: `Raden Mas` $\to$ `R.M.`, `Raden Ajeng` $\to$ `R.A.`, `Raden Roro` $\to$ `R.R.`, `Raden Ngabehi` $\to$ `R.Ng.`, `Kanjeng Raden` $\to$ `K.R.`, `Raden` $\to$ `R.`.
- **Aturan Nickname, Gelar Adat & Tanda Baca (SSOT)**:
  - **Gelar Adat Hindu & Sasak Diizinkan**: `Nyoman`, `Komang`, `Desak`, `Raden`, `Denda`, `Lale`, `Lalu`, `Baiq`, dan sejenisnya **diizinkan** sebagai panggilan/nickname; **`Ida Ayu`** dan **`Ida Bagus`** boleh disambung sebagai 1 panggilan.
  - **Siswa Belum Login**: siswa yang belum pernah login dan belum memiliki nickname **dibiarkan kosong** (dilarang menebak otomatis).
  - **Tutor**: memiliki nickname khusus masing-masing (`Mr. Am`, `Miss Gelis`, `Miss Qori'`, dll.); tanda petik asli (seperti **`Qori'`**) dipertahankan, **`Full Name`** bebas gelar (`Mr.`/`Miss` hanya di `Nickname`).
  - **Nama Berstrip**: kata berstrip (seperti `Al-Hadid`) dianggap menyatu dengan kata berikutnya.

### 2.8.2 Locked `STUDENTS DATA` 2-Tier (`20%` / `25%`) Width & Clean Name Display Invariant (SSOT)
- **Kunci 2-Tier Total Grup `STUDENTS DATA`**: Pada seluruh tabel di Admin Workstation (`room.html`), total lebar grup kolom **`STUDENTS DATA`** (`super-hdr-students-data` / `super-hdr-identity`) **WAJIB dikunci 2-tier** via `window.autoSizeTableColumns(tableEl)` di `js/admin/datagrid.js`:
  - **`20%`** dari total lebar tabel untuk tabel dengan **`≤ 4` kolom identitas** (Class Hub, Gradebook, Attendance, English Area) → sisa **`80%`** untuk kolom data padat.
  - **`25%`** dari total lebar tabel untuk tabel dengan **`5` kolom identitas** yang memakai **`PIC`** (Students Roster, Sheraton Grade, Camp Report) → sisa **`75%`** untuk kolom data.
- **Alokasi Kolom Sub-Grup**: Kolom identitas ringkas memakai lebar minimum terukur via offscreen `<canvas>` agar tidak pernah terpotong (`LEVEL`: `60px`, `STEP`/`LVL`: `52px`, `BTC`/`BATCH`: `60px`, `NIS`: `88px`, `PIC`: `44px`, padding `0 4px`), dan **`NAME` / `STUDENT NAME`** menerima sisa tepat dari kuota `20%`/`25%` (safety floor `>= 100px`). Pada tabel yang muat dalam viewport (`<= 16` kolom data), `table-layout: fixed` diaktifkan sehingga sisa **`75%`/`80%`** dibagikan merata ke kolom data.
- **Zero Ellipsis & Format Nama Bersih**: Kolom nama dilarang memakai `text-overflow: ellipsis`. Nama siswa diutamakan tampil utuh tanpa singkatan selama muat; nickname dan tag repeat **`- 123`** (bukan `(Repeat - 123)`) hanya diberi warna Ube Latte (`#6B21A8`) di dalam tabel (`td`).

### 2.8.3 System-Wide Dynamic Table Row Height (`40px`–`200px`), Zero Bottom Gap & Proportional Portrait Scaling Invariant
- **Aturan Tinggi Baris Dinamis Seluruh Sistem (`40px` min, `200px` max)**: Pada seluruh tabel matriks full-height yang memiliki ruang vertikal kosong (dimulai dari **`Tutors`** di `board-tutors.js` dan **`Batches`** di `curriculum-management.js`), tinggi baris `tbody tr` bersifat dinamis mengikuti ruang vertikal kontainer induk:
  - **`min-height: 40px`** (saat baris banyak atau viewport pendek → `.table-wrap` memakai `flex: 0 1 auto` & scroll vertikal).
  - **`max-height: 200px`** (saat baris sedikit dan ruang vertikal sangat longgar → `.table-wrap` memeluk konten tanpa meregang lebih dari `200px` per baris).
  - **Zero Bottom Remainder (`0px` celah kosong di bawah baris/`tfoot`)**: Saat `40 <= exactRowH <= 200` (di mana `exactRowH = (matrixEl.clientHeight - thead.offsetHeight - tfoot.offsetHeight - borderV) / rowCount`), set **`wrapEl.style.flex = '1 1 auto'`** dan **`tableEl.style.height = '100%'`** agar browser mendistribusikan sisa piksel pembulatan secara merata ke semua baris sehingga tidak tersisa celah putih `1px–7px` di bawah baris terakhir atau `tfoot`.
  - Pengukuran wajib memakai 1x pembacaan batched (`clientHeight` / `offsetHeight`) yang dipicu oleh **`ResizeObserver`** pada kontainer induk (nol layout thrashing di dalam loop).
- **Penskalaan Foto Proporsional Universal **`3:4`** & Lebar Kolom `PIC`**: Seluruh foto siswa maupun tutor di mana pun di dalam sistem **WAJIB berasio potret `3:4` (`aspect-ratio: 3 / 4; border-radius: 10px; object-fit: cover;`)**. Pada tabel berbaris dinamis (`bindDynamicRowMatrix()` di `js/admin/datagrid.js`), ukuran foto otomatis mengikuti tinggi baris melalui `--dyn-pic-h = clamp(30, 190, rowH - 10)` dan `--dyn-pic-w = round(picH * 0.75)` dengan lebar kolom `--dyn-pic-col-w = max(44, picW + 12..16)` agar kolom sebelah (`NAME` / `FULL NAME`) selalu bergeser rapi tanpa tumpang tindih.
- **Pengecualian Lock `20%/25%` (`data-dynamic-row-matrix`)**: Tabel matriks non-`STUDENTS DATA` yang menggunakan tinggi/lebar dinamis wajib diberi atribut **`data-dynamic-row-matrix="true"`** agar `autoSizeTableColumns()` di `js/admin/datagrid.js` tidak menimpa lebar kolom `PIC` atau memotong kolom kanan (`KING`/`QUEEN`).
- **Urutan Baku Kolom `DEMOGRAPHIC`, Sortir Alfabetis & Aturan Gelar Tutor**: **`M/F` → `BIRTH PLACE` → `DOB` → `AGE` → `REL` → `EDUCATION` → `MAJOR`** (`colspan="7"`, tanpa kolom `OCCUPATION`, selaras dengan kolom `M/F` pada tabel siswa). Baris tutor wajib diurutkan secara **alfabetis** berdasarkan nama lengkap tanpa gelar. Di dalam Admin Room (`room.html`), **`FULL NAME` tutor wajib bebas gelar (`Mr.`/`Miss`/`Mrs.`/`Ms.`)**, sedangkan **`NICKNAME` wajib menyertakan gelar (`Mr.`/`Miss`)**.
- **Aturan 2-Kata-Per-Baris untuk Kolom Non-Nama (`_wrapTwoWordsPerLine`)**: Pada kolom teks selain kolom nama (`EDUCATION`, `MAJOR`, `BIRTHPLACE`, `VLG`, `DST`, `RGC`, `PRV`), apabila nilai mengandung **lebih dari 2 kata**, teks wajib otomatis **wrap tiap 2 kata per baris** (`<br>`) agar seimbang dan bebas horizontal overflow. Kolom nama (`FULL NAME`, `NICKNAME`) dikecualikan dari pemecahan 2-kata otomatis.
- **Autocomplete Pendidikan & Jurusan SSOT (`js/indonesia-education.js`)**: Input `EDUCATION` (institusi + jenjang) dan `MAJOR` (jurusan/prodi) wajib menggunakan sistem **autocomplete pencarian terkurasi** (`searchEducationInstitutions` & `searchMajors`, pola sama seperti `ADDRESS SEARCH` di `indonesia-regions.js`). **Nama institusi yang ditampilkan wajib nama lengkap bersih tanpa singkatan dalam tanda kurung** (misal `Universitas Mataram`, `Universitas Terbuka Mataram`, `Universitas Pendidikan Mandalika Mataram`, `Universitas Hasanuddin`); seluruh singkatan (`UNRAM`, `UNDIKMA`, `UT`, `UNHAS`, `UIN`, `SMA`, `SMK`) hanya disimpan sebagai `aliases` pencarian. Opsi `MAJOR` otomatis menyesuaikan institusi terpilih untuk mencegah typo dan free-text sembarangan.
- **Larangan Selector `td:nth-child(N)` Global di Tabel Bersama**: Warna kolom khusus (seperti `.col-board-std`) wajib memakai class eksplisit, bukan `nth-child(N)`, agar tidak mencemari kolom lain ketika urutan kolom berubah atau berbagi class kontainer (`.board-workspace-matrix`).
- **Warna Netral & Zero Legacy Neon di Board Matrix**: Kolom identitas administratif (`CODE`, `STATUS` pada tabel Tutor; `Active` & `Completed` **`#141414`** pada tabel Batch di Light Mode), tombol Edit Mode (`+ Add Tutor`, border input `Meetings Per Week`), dan chip filter di Sub Panel bawah wajib netral/memakai token SSOT murni (`var(--grade-a)`, `var(--grade-b)`, `var(--grade-c)`, `var(--grade-e)`). **Dilarang keras** memakai fallback hex atau RGBA neon lama (`#6ce615`, `#ffff00`, `#ff0000`, `rgba(108, 230, 21, ...)`, `rgba(255, 255, 0, ...)`, `rgba(255, 0, 0, ...)`) di template HTML/JS.
- **Kontrol Status Batch Manual & Urutan `STEP & STATUS` di Paling Kanan**: Status operasional **`Active` / `Completed`** pada tabel Batch wajib dikendalikan secara **manual oleh Admin** melalui kolom `is_active` (dropdown inline `STATUS` saat **Edit Mode** aktif) — dilarang menimpa status otomatis berdasarkan `end_date < today`. Kolom **`TIME`** (`START` | `END` | `[DURATION]`) ditempatkan di ujung kanan sebelum **`STEP & STATUS`** (`STEP` | `STATUS` paling kanan, sejajar dengan `CODE & STATUS` pada tabel Tutor).
- **Garis Pembatas Grup Vertikal Tebal & Menyambung Penuh (`.board-group-divider`)**: Setiap akhir grup super-header (`BATCH IDENTITY`, `1ST LEVEL`, `2ND LEVEL`, `3RD LEVEL`, `OVERALL PERFORMANCE`, `KING & QUEEN`, `TIME`, `TUTOR IDENTITY`, `DEMOGRAPHIC`, `RESIDENCE ADDRESS`, `1ST/2ND/3RD STEP`) wajib menggunakan class **`.board-group-divider`** dengan warna abu netral seragam **`2px solid #525252`** (`html body.admin-body .board-group-divider`, kontras seimbang di atas header/footer gelap `#111111`, body putih `#ffffff`, zebra `#f8fafc`, maupun Dark Mode) sehingga garis tebal menyambung utuh dengan satu warna dari atas ke bawah tanpa terputus.

---

## Bab 3: Desain Sistem & Warna Terpusat

### 3.1 Universal Single-Source Color Governance & One-Touch Propagation Invariant ("Rubah Satu Maka Rubah Semua")
Pemisahan Tegas Warna Akademik vs UI Chrome:
- **Warna Akademik / Grade / Rapor**:
  - **Semua Merah Ikut Grade E**: Error, delete, bahaya, tanda bintang wajib `*`, alert kritis WAJIB merujuk ke Grade E (`--grade-e`, `var(--grade-e)`, `TOPSCORE_COLORS.E`, `.text-fail`).
  - **Semua Kuning Ikut Grade C**: Warning, latency alert, pending, draft WAJIB merujuk ke Grade C (`--grade-c`, `var(--grade-c)`, `TOPSCORE_COLORS.C`, `.text-warning`).
  - **Semua Hijau Ikut Grade A**: Sukses, kelulusan, online, published WAJIB merujuk ke Grade A (`--grade-a`, `var(--grade-a)`, `TOPSCORE_COLORS.A`, `.text-success`).
  - **Star (★) Independence & Exclusivity**: System Grade `★` (100%) follows `var(--grade-a)` per the **Single Hybrid Theme SSOT** (§3.5: TOP `#15803D` Jade Tea / `#22C55E` dark, CEC `#0369A1` Butterfly Pea / `#38BDF8` dark), while Student Test Result Page celebration `PERFECT` (100%) & CSS `--grade-star` use Ube Latte Purple (`#6B21A8` light / `#C084FC` dark).
  - **Dynamic 5-Color Pass-Anchored SSOT**: All score colors, grades, and predicates resolve dynamically from `(score, passMin, maxScore)` via `resolveDynamicTier` (`AGENTS.md` §2.10): `[0, passMin)` split in 2 (`E LESS` / `D ENOUGH`), `[passMin, maxScore]` split in 3 (`C GOOD [Pass]` / `B VERY GOOD` / `A EXCELLENT`, `100% ★` student view = `PERFECT`).
  - **Universal Grade Text & Badge Contrast (Grade C White Text SSOT)**: Inside tables (`.grade-circle` / `.leaderboard-grade-chip`), grades render as plain colored letters/stars with **zero capsule fill, border, or glow** (Zero Table Capsule SSOT §4.9). Solid grade blocks outside tables — **including Grade C Honey (`#B58900` / `#FACC15`)** — MUST use **pure white `#FFFFFF` text** everywhere.
- **UI Chrome**: Menggunakan token 4-tier gelap (`D1–D4`) & 4-tier terang (`L1–L4`) per §3.5. Status normal (`Active`, `PIN`, `BTC`) memakai teks netral (`#141414` pada latar terang / `#FFFFFF` pada latar gelap).B8`, tactical blue `#38BDF8`, indigo `#6366F1`.
- **Standar Warna 4-Pillar (ABCD System & ABCD Tema — E · C · A · Purple)**:
  - Pillar A (Theme A / Exam 1): **Grade E Red** (`--quad-a: var(--grade-e)`, `TOPSCORE_QUAD_COLORS.A`: `#ef4444` dark / `#b91c2e` light).
  - Pillar B (Theme B / Exam 2): **Grade C Yellow** (`--quad-b: var(--grade-c)`, `TOPSCORE_QUAD_COLORS.B`: `#facc15` dark / `#b58900` light).
  - Pillar C (Theme C / Exam 3): **Grade A Green** (`--quad-c: var(--grade-a)`, `TOPSCORE_QUAD_COLORS.C`: `#22c55e` dark / `#2e6f24` TOP light / `#38bdf8`–`#0369a1` CEC).
  - Pillar D (Theme D / Exam 4): **Purple** (`--quad-d`, `TOPSCORE_QUAD_COLORS.D`: `#a855f7` dark / `#7e22ce` light).

### 3.2 Universal Inverted Percentage Scale for Negative Metrics
- Achievement metrics follow normal grade colors (`getGradeColorByScore()`).
- Negative error metrics (Error Rate, Mistake Rate, Fail Rate, Timeout Rate) MUST invert scale via `getInvertedGradeColor()`: $\le 10\%$ (Green Grade A), $11-20\%$ (Lime Grade B), $21-40\%$ (Yellow Grade C), $41-70\%$ (Orange Grade D), $> 70\%$ (Red Grade E).

### 3.3 Anti-Ambiguity Disambiguation Guard (12 System Truths)
1. **100% Score vs Star (★) & Result PERFECT Purple**: Nilai `100%` atau persentase penuh di seluruh sistem (tabel, gradebook, kehadiran, dashboard, result) wajib mengikuti `var(--grade-a)` (Single Hybrid Light Theme SSOT §3.5). Warna ungu (`#a855f7` / `var(--grade-star)`) digunakan untuk simbol bintang **`★`** dan status **`PERFECT`** pada Result Page, Alumni (`Level X`), serta **Pillar D (`--quad-d`)**.
2. **Student Name Scope**: Standard authentic name (`studentName`) in database, sessions, test room, conversation room, and admin tables; `Mr.` / `Miss` (and `King` / `Queen`) honorific titles presented exclusively on **Student Dashboard** (`dashboard.html`) and **Result Page** (`result.html`) (Rule 2.23).
3. **Sub-Header Typography**: Super-header baris 1 ExtraBold (800); Sub-header baris 2 **BOLD (`700`)** agar tegas; Spanning standalone header 60px (`rowspan="2"`). Sel data tabel normal menggunakan weight 500 (Medium), dan nama siswa/kolom sticky menggunakan weight 600 (SemiBold).
4. **Words vs Phrases & Task vs Exam Colors**: Words & TASK menggunakan `--words-color` / `--task-color` (`var(--grade-b)`); Phrases & EXAM menggunakan `--phrases-color` / `--exam-color`. Konteks semantik dibedakan secara visual melalui tipe elemen UI (chip/label teks vs badge rapor bulat). Pip 7 spektrum pelangi tetap menggunakan Ungu Spektrum (`#C084FC` / `--rainbow-step-7`).
5. **Inverted Scale on Negative Metrics**: Error/timeout/fail rate $\le 10\%$ is Green Grade A, $>70\%$ is Red Grade E via `getInvertedGradeColor()`.
6. **Regency vs City**: Regencies drop "Regency" (*East Lombok*); Cities retain "City" (*Mataram City*). Sequence: Village $\to$ District $\to$ Regency $\to$ Province.
7. **Zero Star in Table Footers**: Table summaries dilarang ada bintang `★` (`CLASS AVERAGE`, bukan `★ CLASS AVERAGE`).
8. **Continuous Neutral Dividers**: Super-header boundary vertical dividers from row 1 to footer are strictly thick **`2px solid #525252`**, never colored.
9. **Zero Emojis**: Dilarang unicode emojis di UI/tabel; strictly vector SVG icons via `getClassSvgIcon()`.
10. **Zero Table Capsule & Zero Table Glow**: Seluruh isi sel tabel bebas kapsul, pill, badge, border kotak kapsul, dan background-fill (status semantik hanya melalui warna font teks); mutlak nol glow, text-shadow, atau box-shadow di seluruh sel tabel (`AGENTS.md` §2.31 & §4.9). Sel data tabel (`td`) WAJIB memiliki garis pembatas kisi adaptif (Adaptive Dual-Layer Gridlines: `border-bottom` dan `border-right`, dengan `:last-child { border-right: none; }`).
11. **Level 0 (Non-Level `0`) vs Alumni (Level X)**: `Level 0` (`level_number = 0`) adalah program tanpa jenjang (single-tier, misal institusi TOP). Ditampilkan di seluruh tabel workstation admin (kolom `LVL`), filter dropdown, dan modal sebagai angka **`0`** (bukan tanda strip `—`), dan pada baris metadata identitas Student Dashboard/Result sebagai tahun enrollment (misal `2026`). Tanda strip `—` hanya digunakan sebagai representasi data kosong/belum ditentukan (`null`/`undefined`). `Level X` (`level_number = 99`) adalah Alumni kelulusan puncak setelah Level 3, ditampilkan sebagai simbol **`X`** ungu (`#c084fc` / `var(--grade-star, #a855f7)`). Alumni mutlak dilarang menggunakan angka 0.
12. **Zero-Level Omission Invariant**: Program tanpa jenjang (Level 0) wajib meniadakan seluruh segmen level pada nama kelas & kode kelas (`EVNK-VOCAB`, `SHRT-VOCAB`, `TPTC-VOCAB`), serta menggunakan prefix `0` konsisten pada kode tema/tes Level 0 (`Evnikom Vocabulary Task 0G1 - Time Name`, `EVNK-VOCAB-0G1-TASK`).
13. **Interface System (3-Pillar UI Governance SSOT)**: Seluruh kendali tema UI dipusatkan di panel **Interface System** (Domain D System Settings) dengan 3 sub-tab terpadu: *Colours & Palette*, *Typography & Texts*, serta *Surface & Chrome*. Seluruh perubahan dipropagasi secara realtime ke CSS variables (`:root`) dan dipersistensikan secara global ke `site_settings` serta `localStorage`.

### 3.4 Borderless Solid Button Invariant (Aturan Baku Tombol TopsCore SSOT)
Aturan baku antarmuka untuk seluruh tombol aksi, mode toggle, dan kontrol sistem (memanfaatkan hirarki gelap `D0–D4` tanpa outline putih):
1. **Standby / Inaktif = Borderless Solid Surface (`D2` di atas `D1`)**:
   - Tanpa garis tepi (`border: none`), tanpa efek glow (`box-shadow: none`).
   - Di atas bar gelap `D1` (`#admin-bottom-infobar`, CTA modal, footer): gunakan `background: var(--dark-chrome)` (CEC `#262626` / TOP `#1C2842`), teks `#E5E7EB`; hover naik ke `var(--dark-hover)` (CEC `#333333` / TOP `#273657`), teks `#FFFFFF`.
   - Di atas dock navigasi bawah Lobby (`CLASSROOMS | EVALUATION | CLASSMATES`): tab **aktif** berwarna putih **`#FFFFFF`** (teks gelap `var(--hdr-dark)` — selaras dengan permukaan tabel putih), tab **inaktif** berwarna gelap **`var(--hdr-dark)`** (teks `#E5E7EB`).
2. **Aktif / ON / Pressed = Solid Filled Mode**:
   - Latar terisi penuh warna padat sesuai alokasi token (`var(--primary-tactical, #38bdf8)` untuk Cyan, `var(--grade-c)` untuk Kuning, `var(--grade-e)` untuk Merah, `var(--grade-a)` untuk Hijau, `var(--grade-star, #a855f7)` untuk Ungu).
   - Efek iluminasi aktif terfokus hanya pada interaksi tombol CTA primer dengan tampilan matte bersih tanpa neon bleed (`text-shadow: none !important;`).
3. **Aturan Kontras Teks (Pure White Text on Colored / Dark Surfaces — SSOT)**:
   - Seluruh latar **berwarna atau gelap** (`var(--grade-e)`, `var(--grade-d)`, `var(--grade-c)` kuning Honey, `var(--grade-b)`, `var(--grade-a)`, `var(--grade-star)`, `var(--hdr-dark)`, `var(--tier-canvas)`, serta tombol dock aktif E/C/A): Teks dan ikon **WAJIB putih murni (`#FFFFFF`)**.
   - Latar **terang netral** (`var(--tier-card)` `#FFFFFF`, `var(--tier-inset)`): Teks gelap (`#141414`).
4. **Anti-Layout Shift (Zero CLS)**:
   - Tombol toggle mode yang labelnya berganti (misal: `Edit Mode` $\to$ `Done Editing`) WAJIB mengunci lebar tetap (`width`, `min-width`, `max-width`) untuk mencegah pergeseran layout tombol di sekitarnya.
5. **Strict Zero-Movement Hover Invariant (Anti-Clipping & Anti-Jitter SSOT)**:
   - **DILARANG KERAS** menggunakan animasi pergerakan fisik saat **hover** (`transform: translateY(...)`, `transform: scale(...)`, `translate`, atau pergeseran margin/top). *(Pengecualian taktil khusus `:active` pada tombol mandiri: `scale(0.975)` `0.16s` di dalam `prefers-reduced-motion: no-preference` per `§6.12.5`; segmen kapsul 3-panel tetap **tanpa `scale`**.)*
   - Pergerakan fisik sekecil 1px (`translateY(-1px)`) terbukti membuat garis batas atas tombol (*top border*) terpotong/hilang karena membentur batas *overflow* kontainer atau terdistorsi *sub-pixel rendering*.
   - Efek hover MURNI HANYA elevasi bayangan matte bersih (`box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);`, nol *neon glow*, nol *tint*, & `text-shadow: none !important;`), posisi fisik tombol WAJIB tetap diam 100% (*strictly stationary* `transform: none !important;`). **Zero Tint & Solid Colors SSOT**: dilarang memakai `color-mix()` tint latar, `opacity < 1` pada teks/grade/kartu aktif, atau filter `grayscale()` dekoratif — gunakan warna solid token.

### 3.5 TopsCore Theme Architecture (`CEC Theme` & `TOP Theme` SSOT)
Sistem TopsCore LMS secara resmi hanya memiliki **1 arsitektur tema tunggal (TopsCore Theme)** dengan **2 varian institusi**: **`CEC Theme`** (`data-institution="CEC"`) dan **`TOP Theme`** (`data-institution="TOP"`). Tidak ada lagi dual Light/Dark Mode maupun tombol toggle Sun/Moon — secara teknis atribut internal `data-theme="light"` dipertahankan hanya sebagai kunci kompatibilitas DOM.

| Institusi | D1 Void / Bar | D2 Dark Surface | D3 Chrome (`--dark-chrome`) | D4 Hover / Canvas | L1 Card | L2 Inset (2.5%) | L3 Sub-Inset | L4 Canvas Light | Shared Accent & Extra Beverage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CEC** (`data-institution="CEC"`) | `#000000` | `#111111` | `#222222` | `#333333` | `#FFFFFF` | `#F9F9F9` | `#F2F2F2` | `#ECECEC` | **Honey Grade C** `#B58900` (light) / `#FACC15` (dark) • Halo `#FBF3D5` |
| **TOP** (`data-institution="TOP"`) | `#000000` | `#011724` | `#022337` | `#032F49` | `#FFFFFF` | `#F6F9FB` | `#EEF3F6` | `#E6EDF1` | **Honey Grade C** `#B58900` (light) / `#FACC15` (dark) • Halo `#FBF3D5` |

**Invarian Wajib Tema Hybrid (`D1–D4` Dark Tiers + `L1–L4` Light Tiers, 2.5% Steps):**
1. **Zero Dark Mode Toggle**: Seluruh halaman (`<html>`/`<body>`), script pre-paint, dan helper JS (`js/app.js`) dikunci ke `data-theme="light"` sebagai kunci kompatibilitas DOM. Tombol **Theme Toggle (Sun/Moon)** tidak digunakan; banner bawah (`D1 #000000`, `40px`) memuat logo `topscore` di tengah.
2. **Dark Chrome + Light Cards (`D1–D4` + `L1–L4`)**: Banner/Header/Footer memakai `D1–D2` (`#000000`/`#111111` CEC, `#000000`/`#011724` TOP), chrome sekunder/dock memakai `D3` (`#222222` CEC, `#022337` TOP), hover/active gelap memakai `D4` (`#333333` CEC, `#032F49` TOP), sedangkan permukaan terang memakai 4 tingkat `2.5%`: `L1 #FFFFFF` (Card), `L2` (`#F9F9F9` CEC / `#F6F9FB` TOP Ice), `L3` (`#F2F2F2` CEC / `#EEF3F6` TOP Ice), `L4` (`#ECECEC` CEC / `#E6EDF1` TOP Ice).
3. **9-Color Beverage Palette & White Text on Grade C (LOCKED SSOT — Permanen)**:
   - **Shared Grades & Accents**: `E` **Red Wine** `#B91C2E` (`#EF4444` dark) · `D` **Thai Tea** `#EA580C` (`#F47C2D` dark) · `C` **Honey** `#B58900` (`#FACC15` dark — **Shared Accent untuk CEC & TOP**) · **Purple Ube Latte** `#6B21A8` (`#C084FC` dark — Pillar D, Alumni, **table-only nicknames & `- 123` repeat tags**) · **Pink Hibiscus** `#9D174D` (`#F9A8D4` dark).
   - **TOP Grades**: `★/A` **Jade Tea** `#15803D` (`#22C55E` dark) · `B` **Matcha** `#65A30D` (`#6CE615` dark).
   - **CEC Grades**: `★/A` **Butterfly Pea** `#0369A1` (`#38BDF8` dark — sole cyan) · `B` **Mint Tea** `#0D9488` (`#2DD4BF` dark).
   - **Grade C Pure White Text SSOT**: Teks di atas **Grade C / Honey (`#B58900` / `#FACC15`)** WAJIB **putih murni (`#FFFFFF`)** di seluruh sistem (satu varian tunggal, dilarang teks gelap di atas Grade C).
   - **Zero TOP Rose & Zero Cyan Leak on TOP Chrome**: Warna lama TOP Rose (`#9F465C` / `#E08FA3` / `#F7E8EC`) dan Fruit Palette (Kiwi/Pear/Durian/Papaya/Pomegranate/Blue Java/Juniper) dilarang total. Aksen kuadran selalu memakai `var(--quad-c)` / `var(--primary-tactical)`.
4. **Neutral Active Tabs, Normal Statuses & Soft Shadows**:
   - **Tab Aktif Netral (`RANK | TESTS | ATTEND | FINES | FINAL`)**: Latar `#FFFFFF` dengan garis bawah `2px` (`#111111` CEC, `#011724` TOP).
   - **Normal Table Status Text**: Status normal (`Active`, `PIN`, `BTC`) memakai teks netral gelap (`#141414`); hanya status yang perlu perhatian (`Inactive`, `Hold`, `E/D/C`) yang diberi warna semantik.
   - **Plain Leaderboard Rank Numbers (Zero Circles)**: `.leaderboard-rank-badge` hanya menampilkan angka polos (`tabular-nums`, tanpa lingkaran).
   - **Tipografi & Elevasi Halus**: Global `font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11'` + `font-variant-numeric: tabular-nums`, shadow lembut (dilarang keras noda hitam `rgba(0,0,0,0.7)` di kartu terang).
5. **100% ★ (System vs Result Page)**: System transcripts/gradebook follow `var(--grade-a)`; Result Page celebration gimmick uses `var(--grade-star)` (`#6B21A8` / `#C084FC`).

### 3.6 CEC Tri-Color Wordmark Invariant (SSOT)
1. **CEC Tri-Color Wordmark (Wajib di Seluruh Singkatan `CEC`):**
   - Setiap kali singkatan **`CEC`** ditampilkan sebagai merek/label institusi di seluruh UI teks, badge institusi, header, switcher Admin, maupun portal siswa/tutor, ketiga hurufnya **WAJIB** menggunakan penyusunan warna tri-warna resmi berikut:
     - Huruf **`C`** pertama: **Red Wine (`var(--grade-e)`)**
     - Huruf **`E`** tengah: **Honey (`var(--grade-c)`)**
     - Huruf **`C`** terakhir: **Butterfly Pea (`var(--grade-a)`)**
   - Gunakan helper terpusat (`renderCecWordmarkHtml()`) agar konsisten di seluruh modul.
2. **Kontras Mutlak Latar Grade C Honey (White Text Everywhere SSOT)**: Di seluruh tema dan komponen, setiap elemen yang menggunakan latar belakang **Grade C / Honey (`#B58900` light / `#FACC15` dark)** WAJIB memakai teks **putih murni (`#FFFFFF`)** (satu varian tunggal, zero dark ink on Grade C).

---

## Bab 4: Arsitektur Tabel, Grid & Master Edit Mode

### 4.1 Dimensi Tabel Baku & Native Display Lock (Universal Table Standardization Protocol & Construction Blueprint)
- **Native Table Lock**: HTML tables strictly preserve native context (`display: table`, `display: table-row-group`). Scrolling exclusively inside `.table-wrap { overflow-y: auto; }`.
- **Single Header (`thead th`)**: Height **40px** (`height: 40px !important;`), sticky at `top: 0; z-index: 10;`, font-size: 12px, font-weight: 700 (Bold).
- **Two-Tier Header Structure**:
  - Super-Header (`th.super-hdr`, `.datagrid-super-header-row th`): Height **30px**, font-weight: 700 (Bold), `top: 0; z-index: 20;`. Groups columns (`colspan >= 2`).
  - Sub-Header (`.datagrid-sub-header`, `tr:not(.datagrid-super-header-row) th`): Height **30px**, font-weight: **400 (Regular — STRICTLY NOT BOLD)**, `top: 30px; z-index: 19;`.
  - Spanning Standalone Header (`th[rowspan="2"]`, `.datagrid-rowspan-2-header`): Height **60px** (`height: 60px !important;`), sticky at `top: 0; z-index: 26;`, font-weight: 700 (Bold).
- **Table Footer (`tfoot td`)**: Height **40px**, sticky at `bottom: 0; z-index: 10;`. Empty footers collapse.
- **Data Rows (`tbody tr td`, `.standings-row`, `.completed-row`) — Universal Table Cell Regular Weight Invariant (SSOT)**:
  - **Harmonic Cadence**: 30px – 40px untuk tabel padat standar (`line-height: 1.3 !important;`), atau **dinamis `40px – 200px` zero-gap** untuk tabel matriks full-height bertanda `data-dynamic-row-matrix="true"` (per **`§2.8.3`**).
  - **Font Family Wajib Inter**: Seluruh tabel data dan list baris (sel data, header, nomor urut, poin, skor, nama siswa) **WAJIB menggunakan font `Inter`** (`var(--font-sans)`, `'Inter', sans-serif`). Font display geometris membulat (`Outfit`) dihapus total dari seluruh sistem TopsCore.
  - **Font Weight Wajib Regular 400**: Di seluruh sistem TopsCore (baik Admin Desktop Workstation maupun Student Mobile Corridor), seluruh konten di dalam baris tabel (teks, nama siswa, nomor peringkat, nilai poin PTS, persentase) **MUTLAK BERBOBOT REGULAR (`font-weight: 400 !important;`)**. Tidak boleh ada huruf atau angka tebal (`700`, `800`, `900`) di dalam sel tabel.
  - **Tabular Numerics**: Semua angka dalam tabel wajib menyertakan `font-variant-numeric: tabular-nums;` untuk perataan vertikal yang presisi.
  - **Pengecualian Terisolasi**: Header kolom tabel (`thead th` single header / super-header baris 1) diizinkan `font-weight: 600–700` (sub-header baris 2 tetap regular 400), dan glif simbol grade di dalam badge/chip kecil (22px–24px) diizinkan `font-weight: 500–600` untuk kejelasan glif.

### 4.2 Aturan Text-Wrap, Universal Zero-Truncation Invariant & Standar Singkatan Header 3-Tier (SSOT)

#### 4.2.1 Universal Zero-Truncation Invariant
- Table cells, headers, cards, and dialogs MUST NEVER truncate or clip text with ellipsis (`...`) when viewport space exists.
- Calibrated column widths: `PROVINCE` $\ge 160$px, `REGENCY` $\ge 160$px, `DISTRICT` $\ge 130$px, `VILLAGE` $\ge 130$px, `EDUCATION` $\ge 140$px, `NAME` $\ge 200$px flex-primary.
- **Universal Table Sizing & Alignment Standard (Auto-Size First, Equal Surplus, Dynamic Wrap, View=Edit Alignment SSOT)**:
  1. **Priority 1 — Content-First Auto-Size + Equal Surplus Distribution (`window.autoSizeTableColumns`)**: Every column first measures its exact single-line content width (`nowrap`). If total width $\le$ viewport width, all columns stay 1-line (`30px`) and remaining surplus space is **divided equally across all columns** (`Math.floor(surplus / colCount)`).
  2. **Priority 2 — Dynamic Row Height & 2-Word-Per-Line Auto-Wrap (`.col-wrap` / `_wrapTwoWordsPerLine`)**: When total content exceeds viewport width, compact columns lock to content width (`.col-fit`) and remaining space flows proportionally to wide columns; non-name text columns containing **more than 2 words wrap every 2 words per line** (`white-space: normal !important; line-height: 1.3 !important; padding: 6px 8px !important;`) with zero ellipsis (`...`). Standard dense tables use `min-height: 30px`–`60px`; full-height matrix tables (`data-dynamic-row-matrix="true"`) scale dynamically **`40px`–`200px`** with zero bottom gap (per **`§2.8.3`**).
  3. **Universal Semantic Column Alignment & View/Edit Mode Parity**:
     - **Long / Descriptive Text** (`NAME`, `CLASS NAME`, `BIRTHPLACE`, `VILLAGE`, `DISTRICT`, `REGENCY`, `PROVINCE`, `TARGET BENCHMARK`, `PROTOCOL`): **Left-Aligned (`text-align: left`)**.
     - **Short / Single-Word / Codes / Badges** (`LVL`, `BATCH`, `M/F`, `CODE`, `MODE`, `STATUS`/`STS`, `GRD`, `PIN`, `DOB`, `ACT`): **Center-Aligned (`text-align: center`)**.
     - **Numeric / Quantitative Values** (`PTS`, `SCORE`, `AVG`, `RATE`, `PASS %`, `ATT %`, `AGE`): **Right-Aligned (`text-align: right`)** with `tabular-nums` (or center-aligned when explicitly configured for compact single-column counters like `STD`).
     - **Edit Mode Parity Invariant**: Turning on `Edit Mode` MUST NEVER flip a left-aligned text column (such as `NAME` or `BIRTHPLACE`) or right-aligned numeric column to `text-align: center` — inline `<input>` and `<select>` controls MUST preserve their parent column's exact alignment (`left` stays `left`, `right` stays `right`, `center` stays `center`).

#### 4.2.2 Standar Singkatan Header 3-Tier (Full Form, 5-Letter Form, 3-Letter Form SSOT)
- **Aturan Singkatan 3 Huruf**: Konsonan murni tanpa vokal, kecuali vokal awalan kata (`EDU`, `ATT`, `AVG`, `ACT`, `ACC`, `INS`).
- **Core Classes**:
  - VOCABULARY: Full `VOCABULARY`, 5-Letter `VOCAB`, 3-Letter `VCB`.
  - SPEAKING: Full `SPEAKING`, 5-Letter `SPEAK`, 3-Letter `SPK`.
  - BASIC ENGLISH: Full `BASIC ENGLISH`, 5-Letter `BASIC`, 3-Letter `BSC`.
  - STORYTELLING: Full `STORYTELLING`, 5-Letter `STORY`, 3-Letter `STR`.
  - GRAMMAR: Full `GRAMMAR`, 5-Letter `GRAMR`, 3-Letter `GRM`.
- **REGENCY in 3-Tier Header Standards**:
  - Header Table: | 1 | **REGENCY** | `REGEN` | `RGC` | (konsonan murni).
  - Rule dropping the word 'Regency': For regencies, drop the word 'Regency' (e.g. `East Lombok`, `Central Lombok`, `Sumbawa`). For cities, retain `City` (e.g. `Mataram City`, `Surabaya City`).
  - PROVINCE: Full `PROVINCE`, 5-Letter `PROVN`, 3-Letter `PRV`.
  - DISTRICT: Full `DISTRICT`, 5-Letter `DISTR`, 3-Letter `DST`.
  - VILLAGE: Full `VILLAGE`, 5-Letter `VILLG`, 3-Letter `VLG`.
- **Common Terms**: INSTITUTION (`INS`), PROGRAM (`PRG`), BATCH (`BTC`), STUDENT (`STD`), ATTENDANCE (`ATT`), EDUCATION (`EDU`), AVERAGE (`AVG`), ACTION (`ACT`), ACCURACY (`ACC`), LEVEL (`LVL`), PERCENTAGE (`PCT`), POINTS (`PTS`), DOB, PHOTO (`PIC`), GENDER (**`M/F`**, menggantikan label lama `SEX`), PROGRESS (`PGS`), REMEDIAL (`RMD`), QUESTIONS (`QST`), DURATION (`DRT`), TOTAL (`TTL`).
- **Points (PTS) Half-Up Whole Integer Invariant (Strict SSOT)**: Seluruh metrik dan nilai poin (Theme Exam Points, Overall Points, Class Average Points) yang memiliki desimal **`.5` ke atas WAJIB dibulatkan ke atas** menjadi bilangan bulat penuh via `Math.round()`. Tidak boleh ada nilai berkoma (`.5`, `.9`, `.2`, dsb.) pada kolom poin. Header kolom poin di semua tabel WAJIB disingkat 3-huruf baku **`PTS`** (bukan `POINT` 5-huruf) agar tidak menumpuk (*anti-crowding*).
- **STATUS ('STS'), GRADE ('GRD'), TASK & DONE Compact Header Standards (Strict SSOT)**: Sesuai direktif pengguna ("GRADE = GRD, kolom Progress ganti namanya dengan TASK, STATUS pakai nama STS, pakai DONE untuk Progress Overall"):
  - Header `STATUS` resmi menggunakan singkatan 3-huruf **`STS`** pada resolusi kolom $< 85$px agar tidak menumpuk.
  - Header `GRADE` resmi menggunakan singkatan 3-huruf **`GRD`** pada resolusi kolom $< 85$px.
  - Kolom progres tugas formatif tema resmi menggunakan nama **`TASK`** (bukan `PROGRESS`/`PRGRS`).
  - Kolom progres penyelesaian kurikulum keseluruhan resmi menggunakan nama **`DONE`** (bukan `PRGRS`, untuk mencegah kerancuan dengan singkatan Program `PRG`).
  - Struktur 5 subheader per tema: **`TASK`** | **`RATE`** | **`PTS`** | **`GRD`** | **`STS`**.
  - Struktur 3 subheader performa keseluruhan (Overall Performance): **`DONE`** | **`PTS`** | **`GRD`**.
- **Dynamic Activation via `resolveHeaderLabel`**: $< 55$px uses 3-Letter form, $55-84$px uses 3/5-Letter form, $\ge 85$px uses Full form. Full name in `title="..."` tooltip.

#### 4.2.3 Geographical & Address Sequencing
- Sequence: `VILLAGE` $\to$ `DISTRICT` $\to$ `REGENCY` $\to$ `PROVINCE`. Regency is ALWAYS to the left of Province. Age numeric-only. Recognized abbreviations (NTB, NTT, DIY).

### 4.3 Universal Master Edit Mode White Excel Gridlines & Sub Panel Edit Mode Button Invariant (AGENTS.md §2.22)
- **Mandatory Sub Panel Trigger (SSOT)**: Di setiap halaman/view pada workspace yang memiliki tabel di dalamnya, bagian Sub Panel (Lower Panel 40px) **WAJIB memiliki tombol "Edit Mode"** (yang berganti status/label menjadi `Done Editing` saat aktif). Tidak boleh ada tabel di workspace yang berdiri tanpa tombol Edit Mode di Sub Panelnya.
- **Peniadaan Tombol Edit di Baris Tabel**: Dilarang keras membuat kolom `ACTIONS` atau tombol `Edit` di dalam baris tabel hanya untuk membuka modal edit, karena pengeditan dilakukan secara terpusat melalui tombol Edit Mode di Sub Panel untuk mode inline gridline Excel.
- When Master Edit Mode is active (`body.global-edit-mode-on` / `body.class-manual-edit-on`), all tables render crisp white Excel gridlines (`rgba(255, 255, 255, 0.45)`).
- Global Master Edit Mode Across All Admin Pages: inputs and selects are borderless, transparent, flush, with crisp matte focus borders (zero neon glow). Absolute Hiding when OFF: edit-mode-only controls completely collapse (`display: none !important;`).
- **Read-Mode Reference, Round-Ten Geometry & Edit-Mode Parity Invariant (Strict SSOT)**: **Mode Baca (Read Mode) adalah satu-satunya acuan tata letak tabel.** Seluruh tabel standar memakai ukuran kelipatan 10 (`th`/`td` padding `0 10px`, tinggi baris `40px`, `.col-wrap` padding `10px 10px` & `min-height: 40px`) dan ketebalan garis identik di Read Mode maupun Edit Mode (`1px` kisi internal, `2px` perimeter luar, bawah `thead`, atas `tfoot`/summary, serta `.super-hdr-divider`). Masuk ke **Edit Mode** hanya mengubah warna kisi menjadi putih tegas (`rgba(255,255,255,0.45)`/`0.55`) dan font kontrol input/select menjadi putih (`#ffffff` di Dark/Navy, `#0f172a` di Light); seluruh `<input>`/`<select>` inline wajib borderless, transparan, `padding: 0`, `height: 20px`, `line-height: 20px`, `min-width: 0 !important`, `font-weight: var(--fw-body)`, `text-align`/`text-align-last` seragam, serta `appearance: textfield` untuk input angka. **Zero Double Lines**: dilarang menumpuk `box-shadow: 0 1px 0` di bawah `th`, dilarang memberi `border-left` pada kolom tepat setelah `border-right`, dilarang memberi border tambahan pada `<input>` di dalam `td`, dan wajib `border-bottom: none !important` pada `tbody tr:last-child td` sebelum `tfoot:not(:empty)` di kedua mode.

### 4.4 Registered Flex-Primary Table Columns (§TABLE-FLEX-PRIMARY)
- **Student Roster**: Student Name column (`col-name`).
- **Audit Log formally registered under §TABLE-FLEX-PRIMARY**: Audit & Activity Log in `js/admin/desk.js`, Message/Details column (`col-details`).
- **Theme Manager formally ratified under §TABLE-FLEX-PRIMARY**: Theme Manager in `js/admin/vocab-vault.js`, Theme Name/Title column (`col-theme-title`).
- **Vocabulary Vault formally ratified under §TABLE-FLEX-PRIMARY**: Vocabulary Vault in `js/admin/vocab-vault.js`, Phrase/Sentence column (`col-phrase`).
- **Classes**: Class Name column (`col-class-name`).

### 4.5 Cyan Box Sort Highlight & Zero Sort-Resize Invariant (Overrules Legacy `▲`/`▼` Icons)
- **Larangan Ikon Segitiga Sortir (`▲` / `▼` / `⇅`)**: Kolom yang disortir **DILARANG** menyisipkan ikon/teks panah (`▲`, `▼`, `⇅`) ke dalam header karena penambahan karakter memicu *reflow* dan menggeser lebar kolom.
- **Cyan Box Sort Highlight (`.datagrid-sorted-active`)**: Indikator kolom aktif yang sedang disortir wajib menggunakan sorotan border kotak Cyan (`box-shadow: inset 0 0 0 1.5px var(--primary-tactical, #38bdf8)` di mode Dark/Navy dan `#0284c7` di mode Light) + latar tipis Cyan dengan **0px perubahan lebar/tata letak**.
- **Zero Sort-Trigger Column Resize**: Fungsi `autoSizeTableColumns` mengunci cache berdasarkan dimensi kontainer & jumlah kolom/baris (`${availWidth}:${colCount}:${bodyRows.length}`) tanpa menyertakan panjang teks baris ke-0, sehingga mengklik sortir tidak pernah mengubah ukuran kolom.

### 4.6 Universal Super-Header Continuous Neutral Divider Invariant ("Semua Garis yang Bersambung dari Header Sampai Footer Harus Tebal")
- **Solid Neutral Super-Header Background (Zero Tint SSOT)**: Seluruh sel **Super-Header (Row 1)** pada tabel sistem (`Class Hub`, `Student Grade`, `Blueprint`, `Vocab Vault`, `Attendance`, `Board Batches`, dll.) menggunakan latar gelap solid netral institusi (`var(--hdr-dark)` — **CEC `#111111` / TOP `#011724`**) tanpa latar tint `20%`. Identitas 4 pilar (`A`: Grade E, `B`: Grade C, `C`: Grade A, `D`: Ungu `#a855f7`) ditampilkan pada warna teks header.
- **Universal Centered Header & Sub-Header Invariant (SSOT)**: Seluruh teks pada baris **Super-Header** (Row 1), **Sub-Header** (Row 2), dan **Sub-Sub-Header** (Row 3) di seluruh tabel sistem (`thead th`) **WAJIB rata tengah (`text-align: center !important;`)**. Dilarang merata-kiri atau merata-kanan teks `th` di header tabel (alignment kiri/kanan hanya berlaku pada isi sel `tbody td`).
- Every vertical line originating from a super-header boundary in Row 1 down to the footer is strictly thick (**`2px solid`**, standar Board Matrix: **`.board-group-divider` `2px solid #525252 !important;`** agar terlihat tegas dan seragam di header/footer gelap `#111111`, body terang `#ffffff`, zebra `#f8fafc`, maupun Dark Mode; menggantikan warna lama `rgba(255, 255, 255, 0.22)`).
- Continuous across 4 tiers: Row 1 super-headers, Row 2 sub-headers (`.super-hdr-divider`), body data cells (`td.super-hdr-divider`), and summary footer cells (`tfoot td.super-hdr-divider`).
- Automated DataGrid SSOT: `DataGrid` calculates `this.dividerColKeys` from `superHeaders` colspans and injects `.super-hdr-divider` automatically. Thematic colors are strictly forbidden on vertical dividers.
- **Universal Neutral Horizontal Boundaries (Header-Body & Body-Footer)**:
  - **Header Bottom Boundary**: Garis horizontal pembatas tegas antara HEADER dan BODY wajib tebal 2px netral (`border-bottom: 2px solid rgba(255, 255, 255, 0.28) !important;`) pada baris sub-header Row 2 dan standalone spanning headers (`rowspan="2"`).
  - **Footer Top Boundary**: Garis horizontal pembatas tegas antara BODY dan FOOTER wajib tebal 2px netral (`border-top: 2px solid rgba(255, 255, 255, 0.28) !important;`) pada semua sel `tfoot td` dan `.datagrid-summary-row td`. DILARANG KERAS menggunakan warna tematik (seperti cyan `#38bdf8`, kuning, atau pink) pada garis pembatas footer.
  - **Sticky Header & Footer Stacking Protection (All Tiers)**: Row 1 super-headers terkunci di `top: 0; z-index: 20;`, Row 2 sub-headers (`tr:nth-child(2)`) terkunci di `top: 30px; z-index: 19;` (selektor dilarang menargetkan `tr:nth-child(3)`), Row 3 sub-sub-headers (`.datagrid-sub-sub-header-row` / `tr:nth-child(3)`) terkunci di `top: 60px; z-index: 18;`, `th[rowspan="2"]` di `top: 0; z-index: 26; height: 60px;`, dan seluruh `tfoot` terkunci sticky di `bottom: 0; z-index: 15;`. Seluruh `thead` super-header, sub-header, sub-sub-header, dan `tfoot` mengikuti token gelap institusi (`var(--hdr-dark)` — **CEC `#111111` / TOP `#011724`**; `D1–D3` per `§3.5`). Selektor Row 2 DILARANG mengecualikan `.super-hdr-divider` agar kolom pembatas tidak melompat ke `top: 0` saat scrolling vertikal.
- **Anti-Double Divider Line Invariant (Unified Single Border SSOT - "Garis yang Sejalur Wajib Disatukan, Dilarang Double")**:
  - Apabila terdapat dua garis atau border yang berada pada jalur/sumbu perbatasan yang sama (misalnya pertemuan sisi kanan kolom sebelumnya `border-right` dengan sisi kiri kolom berikutnya `border-left`, atau garis pembatas antar-komponen/sticky headers), garis tersebut **MUTLAK WAJIB DISATUKAN menjadi 1 garis tunggal (single 2px line)**.
  - **Dilarang Keras Double Border**: DILARANG KERAS membiarkan dua elemen yang bersentuhan sama-sama memiliki border di sisi pertemuan yang sama sehingga garis tampak mendua (*double border*) atau menebal menjadi double (`2px + 2px = 4px`). Penegakan dilakukan dengan mendeklarasikan border hanya pada satu sisi (`border-right: 2px solid ...; border-left: none !important;`) atau memanfaatkan `border-collapse: collapse` secara presisi.

### 4.7 Zero Star Invariant pada Footer Tabel (Zero Star in Table Footers & Summaries)
- Decorative stars (`★`) are strictly forbidden in table footers and summary rows.
- Number/batch cells are empty (`<td></td>`), labels are clean: `CLASS AVERAGE` and `BATCH AVERAGE (...)`. Star (`★`) is strictly exclusive to 100% Grade Star per Rule 2.10.

### 4.8 Proteksi Kolom Nilai & Sub Panel Action Modals (Score Column Lockdown Invariant)
- **Score Column Lockdown**: Kolom nilai (PROGRESS, RATE, POINT, GRADE) pada data matriks kelas terkunci dari input teks langsung saat Master Edit Mode aktif (`body.global-edit-mode-on`).
- **Tiga Tombol Resmi Sub Panel**: Mutasi nilai HANYA dapat dilakukan secara terkontrol melalui 3 tombol aksi berurutan di Sub Panel Student Test and Grade:
  1. **Edit Mode (`var(--primary-tactical)`)**: Mengaktifkan pengeditan nilai inline langsung pada tabel.
  2. **Remedi (`var(--grade-c)`)**: Menghasilkan Grade R (cap 60%).
  3. **Forgive (`var(--grade-e)`)**: Menghasilkan Grade F (dispensasi kelulusan).
- **Integrasi Kelulusan Alumni (Level X / Alumni)**: Kelulusan menjadi alumni merupakan puncak resmi promosi level (`1st` $\to$ `2nd` $\to$ `3rd` $\to$ `Alumni`), dieksekusi terpadu melalui tombol **`STEP UP`** di kolom tabel atau **`STEP UP ALL (X Eligible)`** di Sub Panel.

### 4.9 Zero Table Capsule & Zero Table Glow Invariant (SSOT)
- **Larangan Mutlak Kapsul/Pill/Badge Pada Seluruh Isi Sel Tabel & Grid Data (No Capsule / Pill / Badge in Table Cells)**:
  - Seluruh isi sel tabel (`table td`, `.datagrid-table td`, `.table-wrap td`, `.classes-hub-grid-row`, `.tree-grid-row`, `.matrix-table td`, floating window tables, modal student lists `#modal-theme-open-session`, `#modal-theme-live-monitor`, dll.) **MUTLAK TIDAK BOLEH** menggunakan kapsul, pill, badge, background fill/box (`background: transparent !important;`), border kotak kapsul (`.badge { border: none !important; }`), maupun padding badge (`padding: 0 !important;`).
  - **Yang Boleh Berwarna HANYA Font Teks Saja**: Teks di dalam tabel **diizinkan berwarna (tanpa kapsul/box/glow)** khusus untuk kategori semantik berikut:
    1. **Grade, Predikat, Skor & Kehadiran**: mengikuti token dinamis `var(--grade-star/a/b/c/d/e)` (`★`, `A–E`, `SCR`, `ATT %`, `PASS %`, `P/E/S/A`).
    2. **Nickname & Tag Repeat (`- 123`)**: memakai Ube Latte Purple (`var(--bev-purple)` — `#6B21A8` light / `#C084FC` dark).
    3. **Step / Level (WAJIB di Seluruh Sistem)**: **`1st Step / Level`** → Merah Nilai E (`var(--grade-e)`), **`2nd Step / Level`** → Kuning Nilai C (`var(--grade-c)`), **`3rd Step / Level`** → Nilai A (`var(--grade-a)`), **Non-Level (Level 0) / Alumni** → Ungu Ube Latte (`var(--bev-purple)` — `#6B21A8` light / `#C084FC` dark).
    4. **Status Operasional**: `Active` (`var(--grade-a)` atau netral `#141414` pada tabel Board), `Inactive` (`var(--grade-e)`), `Hold` (`var(--grade-c)`), `Completed` netral `#141414`.
    Font tampil flat menyatu dengan baris tabel tanpa kapsul pembungkus.
- **Ketegasan Garis Pembatas Kisi Sel (Adaptive Dual-Layer Gridlines)**:
  - Larangan border kotak di atas khusus melarang elemen badge/kapsul di dalam sel, TETAPI sel tabel (`td`) itu sendiri **WAJIB memiliki garis pembatas kisi adaptif (Adaptive Dual-Layer Gridlines)** berupa `border-bottom` dan `border-right` tipis per tema (`#e2e8f0` di Light, `#2d2d2d` di Charcoal Dark, `rgba(255, 255, 255, 0.05)` di Navy, dengan `:last-child { border-right: none; }`).
- **Mutlak Nol Glow (Zero Text-Shadow & Zero Box-Shadow) di Seluruh Sistem**:
  - Dilarang keras menggunakan efek GLOW, text-shadow, box-shadow, filter glow, atau pendaran neon apa pun pada teks maupun elemen di dalam isi sel tabel di SELURUH SISTEM (`text-shadow: none !important; box-shadow: none !important; filter: none !important;`).
  - Teks di dalam tabel wajib terbaca tegas, bersih (*crisp, matte*), kontras tinggi, dan bebas blur atau efek neon yang mengaburkan ketajaman angka dan huruf.

### 4.10 Standar Formula Kode Kelas: PROGRAM-LEVELCLASS (SSOT)
- **Formula Baku**: `PROGRAM-LEVELCLASS` (contoh bertingkat: `CAMP-3VOCAB`, `CAMP-1BASIC`, `CAMP-2SPEAK`).
- **Segmen 1 (PROGRAM)**: Singkatan program 4-huruf resmi (`CAMP` = Camp, `EVNK` = Evnikom, `SHRT` = Sheraton, `TPTC` = Tamata, `EXPL` = English Explorer).
- **Separator**: Tanda hubung (`-`).
- **Segmen 2 (LEVELCLASS)**: Angka level belajar murni langsung digabung dengan singkatan kelas tanpa spasi dan tanpa huruf 'L' (contoh: `3VOCAB`, `1BASIC`, `1STORY`, `2SPEAK`).
- **Pengecualian Program Tanpa Jenjang (Level 0 / Zero-Level Omission Invariant)**:
  - Pada program yang tidak memiliki jenjang bertahap (seperti seluruh program institusi TOP: Evnikom, Sheraton, Tamata), angka level **wajib ditiadakan (dianggap kosong)** sehingga formulanya murni `PROGRAM-CLASS` (contoh: `EVNK-VOCAB`, `SHRT-VOCAB`, `TPTC-VOCAB`). Dilarang keras mencantumkan angka 1 (`EVNK-1VOCAB`).
- **Penegakan Sistemik**:
  - Kolom `classes.code` di database Supabase wajib mematuhi formula ini.
  - Tampilan pada tabel admin (`admin.html#classes-hub`) dan auto-generator/placeholder di `crud-modals.js` wajib menghasilkan format ini.

### 4.11 Universal Two-Tier Themed Headers Architecture (Dark Surface with Category-Themed Colored Fonts Across All Tables SSOT)
- **Universal Two-Tier Themed Headers across ALL Tables in TopsCore (Font Saja Yang Berwarna)**:
  - Setiap tabel di seluruh sistem TopsCore (baik `#class-attendance-grid`, `student_roster_raport_grid_v2`, `student_roster_data_grid_v2`, `#blueprint-matrix-table`, `#vault-table`, maupun tabel modular/dinamis lainnya) yang memiliki dua tingkat header (Baris 1 Super-Header dan Baris 2 Sub-Header) **WAJIB menerapkan latar belakang gelap pekat solid (`#0b1120`, `#0f172a`, atau `#212121`) dengan HANYA FONT/TEKS YANG BERWARNA**, dan format pembingkaian gelap ini **BERLAKU SERAGAM DI SEMUA TEMA TERMASUK LIGHT MODE** (Solid Dark Header Framing with Category-Themed Fonts).
  - Dilarang menggunakan blok latar belakang neon/terang solid yang berat dan menyilaukan mata pada tema gelap (*no full bright solid background blocks*).
  - Sub-Header pada Baris 2 **MUTLAK MENGIKUTI 100% warna font/teks Super-Header induknya** di atas kanvas latar belakang gelap pekat yang sama dengan bobot font **Regular (`font-weight: 400 !important;`, selaras `§4.1`)**.
- **Larangan Efek Opasitas Murky (Anti-Muddy Background SSOT)**:
  - Latar belakang header wajib 100% solid opacity (`#0b1120`, `#0f172a`, atau `#212121`) agar baris tabel yang di-scroll di bawahnya tidak tembus pandang (*no opacity bleed-through*). Dilarang keras menggunakan opasitas parsial (`rgba 0.5–0.9`).
- **Pemisah Antar-Baris & Garis Grid Excel (Crisp Excel Gridlines Invariant)**:
  - Garis horizontal 1px halus (`border-bottom: 1px solid rgba(255, 255, 255, 0.18) !important;`) membatasi Super-Header dan Sub-Header secara presisi.
  - Garis batas vertikal antar-kelompok kolom menggunakan **`2px solid #525252 !important;`**.
- **Pemetaan Warna Font Header & Sub-Header Kuadran/Kategori SSOT** *(Row 1 Bold `700`, Row 2 Regular `400`)*:
  - `STUDENTS DATA` / `CURRICULUM IDENTITY` (`BTC`, `STUDENT NAME`, `NO`, `INST`, `PROGRAM`, `LVL`, `CLASS NAME`, `CODE`, `STUDENTS`): Latar solid gelap, font putih `#ffffff`.
  - `THEME A` / `PHRASES BREAKDOWN` & sub-kolomnya: Latar solid gelap, font Grade E Red `var(--quad-a)`.
  - `THEME B` / `PASSING STANDARDS` / `GENERATION BLUEPRINT` & sub-kolomnya: Latar solid gelap, font Grade C Yellow `var(--quad-b)`.
  - `THEME C` / `READINESS` / `METRICS SUMMARY` & sub-kolomnya: Latar solid gelap, font Grade A `var(--quad-c)`.
  - `THEME D` / `ASSESSMENT ENGINE` / `WORDS BREAKDOWN` / `CURRICULUM TOPIC` & sub-kolomnya: Latar solid gelap, font Purple `var(--quad-d)`.
  - `OVERALL` / `STEP SUMMARY` (`DONE`, `PTS`, `GRD`, `AVG`, `PRD`, `SCORE`, `GRADE`, `STATUS`): Latar solid gelap, font putih `#ffffff`.
  - `DEMOGRAPHIC`, `ADDRESS`, `SECURITY`, `CLASSES`: Latar solid gelap, font putih `#ffffff`.
  - `EXAM` (Theme Exams): Super-Header Ujian (`THEME A EXAM`, `THEME B EXAM`, dst.) wajib mengikuti warna kuadran tema induknya (`var(--quad-a)`–`var(--quad-d)`) dan selaras dengan seluruh sub-header ujiannya.
- **Aturan Keselarasan Warna Super Header dan Sub Header (100% Exact Group Color Match Invariant)**:
  - Setiap super-header dan seluruh sub-header di bawah kelompok kolom yang sama WAJIB memiliki warna font/teks yang 100% sama.
- **Anti-Double Divider Line Invariant**:
  - Garis pembatas vertikal antar-kelompok kolom wajib disatukan menjadi 1 garis tunggal **`2px solid #525252`** (`border-right: 2px solid #525252; border-left: none !important;`). Dilarang border ganda `4px`.
- **Sub Panel Theme/Topic Navigation Architecture (Zero Floating Bar SSOT)**:
  - Seluruh tombol navigasi tema (`OVERVIEW`, `THEME A`, `THEME B`, `THEME C`, `THEME D`) dan topik berlabuh di **Sub Panel (Lower Panel 40px) pada sisi paling kiri (`flex-start`)**, bukan di floating bar atas tabel (menjaga 100vh lock & zero layout shift).
  - **Dimensi Seragam (Uniform 95px Button SSOT)**: Seluruh tombol navigasi tema/topik memiliki lebar tetap yang sama persis yaitu **95px** (`width: 95px !important; height: 30px !important;`) untuk keteraturan visual maksimal.
- **Propagasi Otomatis di Tingkat Engine DataGrid (`js/admin/datagrid.js`)**:
  - Engine `DataGrid` secara otomatis menyalurkan gaya dan class tema (`col-subhdr-theme-*`, `col-subhdr-students-data`, `col-subhdr-demographic`, `col-subhdr-address`, `col-subhdr-security`, `col-subhdr-class`) dari `superHeaders` ke setiap anak kolom sub-header yang dinaunginya, menjamin konsistensi 100% di seluruh aplikasi.

### 4.13 Pilar ke-13 Datagrid SSOT — Adaptive Dual-Layer Table Gridlines, Boundary Dividers & Semantic Colors
- **Subtle Borders in Normal Mode (Single Hybrid Light Theme)**:
  Di seluruh tabel antarmuka workstation TopsCore LMS pada mode tampilan normal, setiap sel data (`table td`) wajib memiliki garis kisi tipis 1px horizontal (`border-bottom`) dan vertikal (`border-right`):
  - `border-bottom: 1px solid var(--admin-border-subtle); border-right: 1px solid var(--admin-border-subtle);` (`#cbd5e1` Slate 300 / hairline per institusi).
  - Kolom terakhir pada setiap baris wajib meniadakan border kanan: `table td:last-child { border-right: none !important; }`.
- **Super-Header Boundary Dividers & Sticky Column Dividers (2px Solid)**:
  Pembatas antar-grup kategori (misal: kolom batas `STUDENTS DATA`, `DEMOGRAPHIC`, `ADDRESS`, `SECURITY`, serta kolom sticky `col-sticky-2`) wajib menggunakan garis pembatas 2px solid bersambung dari header hingga footer:
  - `border-right: 2px solid var(--admin-border-divider);` (standar netral tegas **`#525252`**, selaras `§4.6` dan `css/admin/admin-theme.css`).
- **Universal Table Perimeter Framing (2px Solid)**:
  Garis tepi terluar tabel (first-child left, last-child right, top thead, bottom tfoot/tbody) wajib menggunakan `var(--admin-border-perimeter)` (`#64748b`).
- **Universal Semantic Column Colors Across All Tables (Statuses & Percentages)**:
  1. **Status**: Wajib berwarna semantik (`.status-active` hijau `var(--grade-a)`, `.status-inactive` merah `var(--grade-e)`, `.status-hold` amber `var(--grade-c)`, `.status-alumni` ungu `var(--grade-star, #a855f7)`, `.status-ongoing` cyan `var(--primary-tactical)`). Dilarang dipaksa hitam pada Light Mode.
  2. **Persentase**: Seluruh angka persentase skor (`SCR`), `DONE %`, `WRD %`, `PHR %`, `TASK %`, `ACC`, dan tingkat kehadiran (`RATE`) wajib berwarna grade-tier via `getGradeColorByScore()`.
  3. **Tombol Promosi Level (`.btn-level-up-cell`)**: Menampilkan badge tombol hijau taktis interaktif dengan styling adaptif per tema.
- **Intensified Excel Gridlines in Master Edit Mode**:
  Saat Master Edit Mode diaktifkan (`body.global-edit-mode-on`), seluruh garis kisi bertransformasi menjadi garis putih tegas khas spreadsheet Excel (`border: 1px solid rgba(255, 255, 255, 0.45) !important;` / `var(--admin-border-active)`) dengan input dan dropdown borderless transparan per [AGENTS.md §2.22](file:///AGENTS.md#222-universal-master-edit-mode-white-excel-gridlines-invariant--sub-panel-edit-mode-standard).

---

## Bab 5: Student Dashboard & Mobile Realm Invariants

### 5.1 Student Dashboard Layout, Borderless Panels & Bottom Bar Invariants (Lobby SSOT)
- **Urutan & Struktur Vertikal Lobby (`lobby.html`)**:
  - Tanpa `#top-institution-banner` di atas; seluruh panel berjarak **`10px`** dari tepi layar (`padding: 10px; gap: 10px;`), **borderless** (`border: none; border-radius: 10px;`).
  - Urutan atas $\to$ bawah: **Person Bento Card** (`#welcome-banner-section`) $\to$ **Table Card** (`#bottom-dock-section`) $\to$ **Class + Predicate + Grade Bar** (`#dashboard-classes-section`, `50px`) $\to$ **Next Test CTA Bar** (`#up-next-section`, `50px`).
- **Table Card & Two-Tier Navigation Switcher (SSOT Lobby Navigation)**:
  - **Top Dock Bar (`.dock-main-bar`)**: Placed directly under the Student Card with 3 primary tabs: **`CLASSROOM | EVALUATION | CLASSMATES`**.
  - **Dynamic Bottom Sub-Tab Bars (`.dock-tab-header--bottom`, `40px`)**: Placed at the bottom of the workspace panel and changes automatically based on the active top tab:
    - Under **`CLASSROOM`**: **`RANK | TESTS | ATTEND`** (no `LIVE` badge on `ATTEND`; only `EXAM` badge is shown when an exam session is active).
    - Under **`EVALUATION`**: **`REPORT CARD | ENGLISH AREA | FINAL PRACTICE`**.
    - Under **`CLASSMATES`**: Dynamic zero-scroll alphabetical photo grid (no bottom sub-tab bar). Minimum grid capacity is **`2×2` (4 slots)**: 1 student fills ¼ (top-left), 4 students fill 100%. For 5–40+ students, dynamically compute `(cols, rows, gap)` to maximize portrait fit without scrolling, with density tiers respecting `>= 12px` (`is-spacious`: photo+name+age, `is-dense`: photo+name, `is-ultra-dense`: photo-only, details on tap).
  - Baris header kolom tabel (`.standings-table-header` & `.completed-table-header`) disembunyikan (`display: none`) agar tabel tampil bersih.
- **2 Panel Bawah (`50px` Height Lock)**:
  - **Class Bar (`#dashboard-classes-section`)**: Mengikuti surface tema Hybrid Light (`#ffffff`), dengan teks predikat & grade mengikuti warna Grade (`var(--tier-color)`), atau solid `var(--tier-color)` per `§5.7`.
  - **Next Test CTA Bar (`#up-next-section`)**: Latar gelap institusi (`var(--hdr-dark)` — **CEC `#111111` / TOP `#011724`**) + teks `#ffffff` + tombol Play bulat (`border-radius: 50%`, `30px × 30px`), tinggi terkunci **`50px`** rata penuh tanpa celah bawah (`border-radius: 10px` full-panel CTA button per `§5.7`), clay solid tanpa radial glow.
- **Pane A: Standings / Leaderboard Invariant**:
  - **Compact Headers (SSOT)**: `NO`, `STUDENT NAME`, `PTS`, `GRD`.
  - **Dashboard Honors & Royal Titles**: Gelar kehormatan siswa (`King` / `Queen` untuk top male/female batch, serta `Mr.` / `Miss` untuk siswa lainnya) **wajib ditampilkan pada tabel peringkat (leaderboard) Student Dashboard** sebagai elemen kebanggaan dan motivasi siswa.
  - **Royal Crown Placement Invariant (Photo-Only, Zero Name-List Crown)**: Ikon mahkota vektor SVG (`getSvgIcon('crown')`, fill `#facc15`, stroke `#b58900`, matte tanpa neon glow & tanpa animasi melayang) **HANYA boleh muncul di dalam foto siswa** (`.person-bento-avatar` pada Student Card & `.classmate-photo-wrap` pada `CLASSMATES`), menempel di atas tengah dekat kepala (`top: 2px; left: 50%; transform: translateX(-50%);`). Mahkota **DILARANG** muncul di sebelah nama dalam baris/tabel leaderboard `RANK`.
  - **PTS vs Exam Grade Color Semantics (Intentional Difference)**: Kolom **`PTS`** (urutan ranking) merepresentasikan akumulasi **poin tugas harian (daily task points)**, sedangkan **warna teks & badge `GRD`** merepresentasikan **nilai/grade Exam**. Oleh karena itu, wajar dan sah bila siswa dengan `PTS` lebih rendah memiliki grade/warna lebih tinggi (misal `196 PTS` ber-grade `A` di bawah `201 PTS` ber-grade `B`).
- **Pane B: Completed Tests Invariant**:
  - **Strict 5-Column Grid Geometry (Nomor Baris Dipertahankan)**: Header dan baris data terkunci tepat 5 kolom (`grid-template-columns: 28px 1fr 48px 40px 40px !important;`) dengan header ringkas: `NO`, `TEST NAME`, `SCORE`, `GRD`, `ACT`. Kolom `NO` **sengaja dipertahankan** di tab `TESTS` Lobby sebagai pengecualian resmi atas `AGENTS.md §0.2.7`. Tombol aksi (`ACT` / `▶`) berukuran **`30px × 30px`** (kelipatan 10 sesuai `§1.2.1`) di dalam slot `40px`, berbentuk **lingkaran penuh (`border-radius: 50%`)**. Dilarang menggabungkan class yang menimpa kolom ke-5 (`GRADERETRY` terlarang permanen).
  - **Aturan Baku Sub-Row 7 Nilai Terbaik Task (Top-7 Highest Attempts)**: 7 kotak kecil (pips) di bawah nama Task pada Completed Tests adalah **daftar 7 nilai riwayat percobaan terbaik (Top 7 Highest Scores, sorted descending)**, di mana nilai akhir dan grade task adalah rata-rata dari ke-7 percobaan tersebut. **Aturan ini bersifat permanen dan DILARANG diubah menjadi rainbow pips**.

### 5.2 Person Identity Card (Apple Bento Inset SSOT — Student Card & Tutor Card)
- **Cakupan Khusus Kartu Tanda Pengenal (Gate, Desk, Lobby & Result)**:
  - Model tunggal **Apple Bento Inset** (`.person-bento-card`) berlaku seragam untuk seluruh **Student Card** (Gate, Lobby, Result) dan **Tutor Card** (Gate, Desk) dengan jarak **10px dari tepi layar/kontainer**, **`border-radius: 10px`**, dan **borderless (`border: none`)** dengan elevasi bayangan halus (tanpa `#top-institution-banner` di Lobby/Result).
  - **Title Card (Header) — 2-Line `60px` Dark Institution Header + `50%` Logo (FINAL SSOT)**:
    - Berlaku **seragam** untuk **Student Card** (Lobby & Result) dan **Tutor Card** (Gate & Desk):
      - **Tinggi**: **`60px`** (`.person-bento-head.person-bento-head--2line`).
      - **Latar**: **CEC = `var(--hdr-dark)` (`#111111`)**, **TOP = `var(--hdr-dark)` (`#011724`)** (dark header dalam Single Hybrid Light Theme `§3.5`).
      - **Kiri (2 Baris Terpisah)**: Baris 1 = Nama Lengkap + `Mr.`/`Miss`/`King`/`Queen` (**`16px`**, `#eeeeee`, zero truncation); Baris 2 = Metadata (**`12px`**, `#b8c2d4`, contoh: `Sheraton SH01`, `Camp 135`, `TOP Tutor`, `CEC Tutor`).
      - **Kanan**: Logo institusi (`icons/top-logo.svg` / `icons/cec-logo.svg`) terkunci **`height: 50%`** (`30px` pada header `60px`, `width: auto; object-fit: contain;`).
      - **Zero Grade Pill in Header**: Dilarang memunculkan pill badge Grade (`#meta-grade-pill`) di header kartu identitas.
    - **Tutor Gate Card & Keypad Invariants (`cec-desk.html` / `top-desk.html`)**: Dropdown `Tutor Name` (`#tutor-login-select`, tinggi `40px`, latar **dark anchor `var(--dark-anchor)`** — TOP `#011724`, CEC `#111111`, teks putih `#FFFFFF`) wajib berada **di atas** Tutor Card (`.person-bento-card`), logo area ber-tinggi dinamis `100px–160px` dengan gap tepat `10px` ke kartu, dan tombol aksi keypad PIN (`C` & `⌫`) wajib berwarna netral.
    - **Separate Student vs Tutor Portals (Zero Cross-Role Gateway)**: Siswa dan Tutor menggunakan gerbang terpisah (`cec-gate.html` / `top-gate.html` vs `cec-desk.html` / `top-desk.html`) tanpa halaman pemilihan peran `Students` vs `Tutor`. `top-desk.html` menggunakan bar atas `EVNIKOM | SHERATON | TAMATA` (urut abjad, tanpa bar Level `1st | 2nd | 3rd` dan tanpa `English Area`).
  - **Body (`10px` Padding & `10px` Gap — Crisp 4-Layer Hybrid Light Separation)**:
    - **Kiri (Foto `3:4`)**: `.person-bento-avatar` (`border-radius: 10px`) meregang otomatis (`align-self: stretch`) mengikuti tinggi kotak biodata dari tepi atas hingga tepi bawah dengan rasio `3:4` (`width = round(height * 0.75)`).
    - **Kanan (Bento Inset Grid)**: Grid 3 kolom (`1.35fr 0.85fr 0.9fr`, `gap: 10px`) berisi kotak inset (`border-radius: 10px; padding: 8px 10px;`) dengan kontras 4-lapis baku:
      - **Layer D1–D2 — Dark Anchor**: `var(--hdr-dark)` (**TOP `#011724` / CEC `#111111`**)
      - **Layer L1 — Kartu utama**: `#FFFFFF` (`border: none`, soft shadow)
      - **Layer L2 — Kotak inset (`Date of Birth`, `Age`, `Religion`, `Address`)**: `var(--tier-inset)` (**TOP Ice `#F6F9FB` / CEC `#F9F9F9`**). Label: **`Date of Birth`**, **`Age`** (`XX Yrs`), **`Religion`**, dan **`Address`** (baris penuh bawah, format `Village, District, Regency, West Nusa Tenggara` — tanpa singkatan `NTB` dan **zero truncation**, otomatis membungkus 2 baris bila panjang).
  - **Gate & Desk Structural Parity (Zero Double-Containment, 40px Pills & Borderless)**:
    - **Zero Double-Containment di Tutor Gate**: `#tutor-login-preview`, pemilih tutor (`#tutor-login-select`), dan `.tutor-gate-pin-box` tidak boleh dibungkus di dalam kapsul luar berborder (`.tutor-gate-card` wajib `background: transparent; border: none;`), sejajar 1 lapis dengan `gap: 10px` seperti Student Gate.
    - **Tinggi Pill Program & Batch (`40px`)**: Tombol pilihan terlipat Program & Batch pada Student Gate (`.gate-prog-batch-row .cascade-section.selected`) wajib terkunci tinggi **`40px`**.
    - **Borderless Gate Cards & Zero Forgot-PIN Text**: Seluruh kartu di Student Gate & Tutor Gate memakai **`border: none`** (hanya elevasi bayangan halus), dan teks `"Forgot your PIN? Contact your teacher."` dihapus permanen agar tampilan Student Gate dan Tutor Gate seragam.
- **Standar Metrik Hero Individual**: Metrik hero tunggal pada kartu nilai (`#bottom-stat-avg-score` dan `#stat-overall-grade-value`) menerapkan **Level 0 Hero Metric (30px, Inter 800 Extra Bold)** dengan tabular-nums dan elevasi matte bersih (tanpa glow). *(Catatan: Tata letak Hero Card 70px avatar lama di Lobby & Result telah resmi digantikan oleh **`.person-bento-card`** di atas.)*

#### 5.2.1 Official Institution Logo SSOT (CEC & TOP — per DECISION-104)
> **Single Source of Truth**: Setiap permintaan atau implementasi logo institusi **WAJIB** menggunakan dua file vektor kanonikal di bawah ini (terverifikasi bebas tint, bebas opacity redup, dan bebas sambungan/seam).

| Institusi | File Kanonikal (SSOT) | Spesifikasi Geometri & Warna | Aturan Render & Token |
| :--- | :--- | :--- | :--- |
| **CEC** | **`icons/cec-logo.svg`** *(PNG: `icons/cec-logo.png` `876×456`)* | `viewBox="0 0 292 152"`, crop rapat (`0px` margin), 3 blok tegak rapat (`96×152`, gap `2px`) bertuliskan **`C – E – C`** hitam (`#0A0A0A`) tanpa teks `I AM` atau tagline | Blok terikat dinamis ke token sistem **`--grade-e`** (Merah `#ef4444`), **`--grade-c`** (Kuning `#facc15`), **`--grade-a`** (Cyan `#38bdf8`). Di `cec-gate.html` & `cec-desk.html` wajib di-render sebagai **inline `<svg class="cec-logo-svg">`** di dalam header gelap (`var(--hdr-dark)` `#111111`, `border-radius: 0`) dengan override token cerah agar 100% identik dengan kartu bento. |
| **TOP** | **`icons/top-logo.svg`** | `viewBox="0 0 1200 702"`, huruf kecil **`top`** gaya *ribbon* putih solid murni (**`#FFFFFF`**), retrace vektor analitik **C¹-tangent**, **zero `<mask>`**, **zero stubs**, **zero hairline seam** (`p` bowl overlap ke batang `x=860` di dalam `x=749..871`) | Dipakai seragam via `<img src="icons/top-logo.svg">` di seluruh halaman (`top-gate.html`, `top-desk.html`, `desk.html`, `lobby.html`, `result.html`, `js/tutor.js`, `sw.js`). Wajib `opacity: 1; filter: none;`. |

- **Sumber Tunggal Ikon PWA**: `scripts/generate_4_pwa_icons.mjs` **WAJIB** membaca `icons/cec-logo.svg` dan `icons/top-logo.svg` secara langsung (data URI SVG) untuk menghasilkan 4 set ikon PWA (`cec-student`, `cec-tutor`, `top-student`, `top-tutor` — 20 PNG).
- **Larangan Aset Legacy (Do Not Use)**: DILARANG menggunakan `icons/top-logo-white.png`, `icons/top-logo.jpg`, `icons/top-logo-model3.png`, `icons/top-logo-lower-sm.png`, atau `icons/top-logo-lower-lg.png` untuk antarmuka aktif maupun generator ikon.
- **Larangan Modifikasi Tanpa Perintah**: Jangan mengubah warna, proporsi, margin/crop, menambahkan `opacity < 1`, `filter`, atau mengganti inline `<svg>` CEC dengan teks/gambar lama.

### 5.4 Universal 2-Line Test Title Architecture (SSOT Format 2 Baris Judul Tes)
- **Cakupan Universal**: Seluruh tampilan antarmuka yang menyajikan judul tes (Dashboard Next Assignment Card, Header Ruang Ujian `test.html`, Halaman Hasil `result.html`, dan Modal Konfirmasi/Pilihan Komponen Tes) WAJIB menggunakan format **2 Baris Terpisah**:
  - **Baris 1 (Jenis & Kode Tes)**: Pada Dashboard & Ruang Ujian (`test.html`) yang sudah menampilkan header kelas di bagian atas, digunakan `[TASK/EXAM] [CODE]` (misal `Task A1`, `Task B1`, `Exam A`, `Exam D`) tanpa mengulang nama kelas (*Zero Class Redundancy*). Pada **Halaman Hasil (`result.html` — §5.6)** yang tidak memiliki ambient class header, Baris 1 menampilkan judul tipe autentik sebelum tanda ` - ` (misal `3rd Vocabulary Task B1`) tanpa `text-transform: uppercase`. Ditampilkan tebal (Inter 800), kontras tinggi (Putih `#FFFFFF` / `#F8FAFC`).
  - **Baris 2 (Nama Tema dan/atau Topik)**: `[NAMA_TEMA/TOPIK]` (misal `Greetings & Basics`, `Travel Planning, Flights & Accommodation`, `World of Work`, `Cooking Class`). Ditampilkan di baris kedua secara mandiri dengan warna Tactical Blue (`#38bdf8`) atau Slate Cerah (`#cbd5e1`), `text-transform: none`, tanpa pemotongan teks atau elipsis (*zero truncation*).
- **Formula Resolusi**: Menggunakan helper resmi `formatTestDisplay(test)` (`line1` untuk Baris 1, `line2` untuk Baris 2) dan `formatTestTitleHtml(test)`.
- **Invarian Eliminasi Truncation**: Pembagian 2 baris ini menjamin judul tes dapat terbaca utuh 100% pada koridor mobile 350px–430px tanpa terpotong elipsis (`...`).

### 5.5 Faculty & Staff Identity Card Standards (Tutor & Staff ID Badge SSOT)
- **Konsep & Arsitektur Kartu Tanda Pengenal (Physical ID Badge Style)**:
  - Seluruh kartu pengenal pengajar (Tutor), instruktur, dan staf (`.tutor-id-card`) mengikuti padding/gap `10px` (§1.2) dengan tipografi Inter (Nama `14px Bold` kontras tinggi, Label `12px` `#94a3b8`, Value `12px` `#f8fafc`) dan **elemen ID fisik**:
    - **Lanyard Clip Notch**: Slot gantungan lanyard di atas tengah kartu (`width: 32px; height: 4px; border-radius: 2px;`).
    - **Photo / Avatar Frame**: `aspect-ratio: 3 / 4` dinamis sejajar atas-bawah teks biodata (`align-items: stretch`) atau `44px–48px` pada ID grid admin, dengan border radius `10px`.
    - **Bidang Data Wajib**: `NAME`, `GENDER`, `DOB / AGE` (e.g. `14 May 1995 (31 yrs)`), `ADDRESS`, `ASSIGNED CLASSES`, dan status tugas live.
    - **Security Stamp & Digital Barcode**: Serial monospace (`TC-CEC-TUTOR-###` / `TC-TOP-INST-###`) dan strip barcode visual di bawah kartu.
- **Pembeda Institusi & Aksen Gender**:
  - **CEC (`.tenant-cec`)**: Tag **Honey / Butterfly Pea (`var(--grade-c)` / `var(--grade-a)`)** dengan badge `CEC ACADEMIC FACULTY` + jenjang level (`Level 1–3`) & modalitas kelas.
  - **TOP (`.tenant-top`)**: Tag **Honey / Jade Tea (`var(--grade-c)` / `var(--grade-a)`)** dengan badge `TOP CORPORATE INSTRUCTOR` + program korporat (*Evnikom*, *Sheraton*, *Tamata*) & penanda Level 0.
  - **Aksen Gender Standar** *(dikecualikan pada banner Attendance Dashboard — lihat §6.6)*: Male (`.gender-male`) memakai `var(--grade-b)` / Blue-Green token; Female (`.gender-female`) memakai `var(--grade-e)` / Rose token (border kiri `4px solid`, avatar frame, lanyard notch, badge gender).

### 5.6 Result Page Unified Student Architecture & Vertical Card Invariants (`result.html` SSOT)
- **Unified Student-Only View (Zero Admin Override UI)**:
  - `result.html`, `js/result.js`, dan `css/result.css` wajib 100% seragam untuk siswa maupun admin (versi admin dibuang permanen: nol `isAdminSession` split, nol segmen `NORMAL | REMEDIAL | FORGIVE`, nol override grade `R`/`F`, nol tombol `BACK TO ROOM`).
  - Aksi navigasi bawah standar siswa: `#smart-next-action-container` (`NEXT TEST`) dan `#back-dashboard-btn` (`BACK TO CLASS`).
- **Strict Vertical Card Sequence (`#result-hero-section`)**:
  1. **`#result-identity-card` (`.person-bento-card` Student Identity Card — Topmost)**: Mutlak berada di atas kartu judul tes (tanpa `#top-institution-banner`), `10px` radius/gap, Title Card **`60px` 2 baris gelap institusi** (`var(--hdr-dark)` — **CEC `#111111` / TOP `#011724`**) sesuai `§5.2`, menampilkan nama berprefiks `Mr.` / `Miss` / `King` / `Queen` (`16px`, `#ffffff`) + metadata `Program Batch` (`12px`, `#b8c2d4`) di kiri dan logo institusi **`height: 50%`** (`30px`, `border-radius: 0`) di kanan (tanpa Grade Pill), foto `3:4` meregang penuh tinggi biodata, serta Bento Inset Grid clay (`var(--tier-inset)`, `border: none`, tanpa hairline).
  2. **`#result-Test-name-container` (Exam Title Card — Below Student Card)**: Format 2 Baris Autentik tanpa `text-transform: uppercase` dan tanpa elipsis (`#result-test-type-row` `#F8FAFC`, `#result-test-topic-row` `#38bdf8`).
  3. **`#result-metrics-composite-card`**: Baris metrik `CORRECT`, `PARTIAL`, `INCORRECT`, `POINTS`.
  4. **`#result-score-grade-card`**: Skor `%` & simbol Grade.
  5. **`#result-motivation-msg`**: Kartu deskripsi grade.
  6. **`#smart-next-action-container` & `#back-dashboard-btn`**, berjarak tepat 10px dari footer terpusat 40px `#bottom-app-banner` (`topscore`).
- **Spatial & Matte Compliance**: Single 10px mobile perimeter padding (zero double padding), matte surfaces tanpa neon `text-shadow` / `drop-shadow` glow, dan relasi Camp menggunakan relasi jamak PostgREST agar selalu tampil `3RD STEP` (`AGENTS.md §2.41`).

### 5.7 Soft Modern Mobile UI Controls & 3-Tier Surface Separation (Student & Tutor Realm SSOT)
Berlaku eksklusif untuk **Student & Tutor Mobile Realm** (`gate`, `cec-gate`, `top-gate`, `lobby`, `result`, `test`, `dialogue`, `desk`, `cec-desk`, `top-desk`). **Admin Desktop Workstation (`room.html` / `css/admin.css`) tetap mempertahankan aturan datagrid tajam (`100vh`, `40px`/`30px`, gridlines `1px`/`2px`).**
1. **Radius Standar Sistem (`10px` Rounded Square + `50%` Icon Circle)**:
   - **Kartu, Panel, Modal, Popup, Wizard, Bar Bawah & Tombol CTA Besar** (`ENTER CLASSROOM`, `SUBMIT ANSWER`, `NEXT TEST`, `BACK TO CLASS`, `Submit`, footer modal, input teks): terkunci seragam **`border-radius: 10px`**.
   - **Badge Huruf Grade (`★`, `A`, `B`, `C`, `D`, `E`, `R`, `F`, `NEW`)** di seluruh sistem (Student Lobby, Completed Tests, Tutor's Room): terkunci **`border-radius: 10px`** (*rounded square*).
   - **Dock Navigasi Bawah Tutor Desk (`CLASSROOM | ENGLISH AREA`)**: tetap **menempel flush (`0px`)** di atas banner `topscore`.
   - **Seluruh Tombol / Wadah Ikon** (Play `▶`, Lock, Flag, Prev/Next Arrow, Retry, Logout, dan ikon status lainnya): **WAJIB lingkaran penuh (`border-radius: 50%`)** dengan ikon tepat di tengah (*flex center*).
2. **Dark 2-Line `60px` Card Header + `50%` Institution Logo (All Person Cards)**:
   - Seluruh **Student Card** (Lobby, Result) dan **Tutor Card** (Gate, Desk) memakai header **`60px`** 2 baris gelap (`var(--hdr-dark)` — **CEC `#111111` / TOP `#011724`**), nama `16px` `#ffffff` + metadata `12px` `#b8c2d4` di kiri, dan logo institusi **`height: 50%`** (`30px`, `width: auto; object-fit: contain; border-radius: 0;`) di kanan. **Tanpa Grade Pill di header.**
3. **Crisp 4-Tier Light Surface Separation (Identical Across Lobby, Result & Desk — per §3.5)**:
   - **Dark Header / Bar (`D1–D2`)**: `#000000`/`#111111` (CEC), `#000000`/`#011724` (TOP).
   - **Layer L1 — Kartu Utama**: `#FFFFFF` (`border: none`, soft shadow).
   - **Layer L2–L4 — Kotak Inset & Surface Terang (2.5% Steps)**: CEC `#F9F9F9` / `#F2F2F2` / `#ECECEC`; TOP Ice `#F6F9FB` / `#EEF3F6` / `#E6EDF1`.
4. **Lobby Bottom Bars & Neutralized Accents**:
   - **Class + Predicate + Grade Bar (`#dashboard-classes-section`)**: solid mengikuti **`var(--tier-color)`** dengan teks **putih `#FFFFFF`** (**termasuk Grade C Honey `#B58900`** — single variant, zero dark ink on Grade C).
   - **Next Test CTA Bar (`#up-next-section`)**: seluruh panel adalah **1 tombol penuh** (`.is-full-panel-btn`), dengan garis pembatas vertikal tipis di kiri ikon Play bulat (`30px × 30px`) murni sebagai aksen visual.
   - **Neutralized Accents**: Scrollbar (`rgba(100, 116, 139, 0.35)`), badge `RANK #…` (netral mengikuti chip `TESTS`), dan `.classmate-age` (**Honey `#B58900`** untuk CEC & TOP).
   - Kolom **`NO`** pada tab `TESTS` (`Completed Tests`) di Lobby **tetap dipertahankan**.
5. **Batas Gaya Referensi & Larangan Mutlak**:
   - **Zero Neon Glow & Zero Button Gradient** (`box-shadow: none`, `text-shadow: none`, solid matte).
   - **No Low-Contrast Text** — tetap patuhi kontras **WCAG** dan arsitektur **Single Hybrid Light Theme** (`§3.5`).
   - **Tetap taati Round-Ten Heights & 10px Gap (`§1.2`, `§1.2.1`)**, **Single-Font `Inter` (min `12px`)**, **Zero Internal Codes (`§1.2.2`)**, dan **100% English UI**.

---

## Bab 6: DataGrid & Roster Table Architecture

### 6.1 Single-Responsibility Columns & Profile Click Invariant
- **Student Roster Column Sequence**: `LEVEL` (46px) $\to$ `PHOTO` (46px, 30px avatar) $\to$ `GENDER` (68px) $\to$ `NAME` (flex-primary, min 200px) $\to$ `DOB` (110px) $\to$ `AGE` (50px) $\to$ `EDUCATION` (140px) $\to$ `VILLAGE` (130px) $\to$ `DISTRICT` (130px) $\to$ `REGENCY` (160px) $\to$ `PROVINCE` (160px) $\to$ `CLASS EXAMS` (4 $\times$ 74px) $\to$ `SECURITY` [`PIN` (70px) $\to$ `STATUS` (90px)].
- **SECURITY Category Invariant (SSOT)**: Kolom `PIN` dan `STATUS` disatukan di bawah super-header bersama bertajuk **`SECURITY`** (`colSpan: 2`), dengan posisi `PIN` berada tepat di sebelah kiri dari `STATUS`. Kolom `PIN` menampilkan kode PIN otentik siswa dengan font monospace untuk memudahkan identifikasi dan verifikasi langsung oleh admin.
- Profile modal opens on student photo/name click in Active Students tab. Actions column purged.

### 6.2 Single-Line Compact Program Chips
- Standardized 4-letter uppercase codes: `CAMP` (Camp), `EVNK` (Evnikom), `SHRT` (Sheraton), `TPTC` (Tamata Persada), `EXPL` (Explorer). Native tooltip for full name.

### 6.3 DataGrid Default Configuration & Zero Neon Glow
- `DataGrid` defaults to `bulkActions: false`. Neon box-shadow glows purged; dividers render as crisp flat lines.

### 6.4 Level Promotion & Passing Threshold Invariant (NEXT Action Invariant SSOT)
- **Kepatuhan Ambang Batas Resmi ($\ge 60\%$)**: Penentuan kelayakan promosi level siswa (`isEligibleNext` / tombol `NEXT`) WAJIB mematuhi 100% ambang batas minimum kelulusan resmi TopsCore, yaitu **skor $\ge 60\%$** (**Grade C — Good** pada sistem pewarnaan 5-tingkat dinamis SSOT per `DECISION-094` & `AGENTS.md` §2.10) atau `min_score` pada metadata tes, dispensasi administratif resmi (**Grade F** / `is_forgiven = true`), atau Remedial yang diselesaikan (**Grade R**) per [`AGENTS.md` §2.4.1](file:///AGENTS.md#241-level-promotion--passing-threshold-invariant-ssot-aturan-baku-promosi-level).
- **Mutlak Nol Ambang Batas Arbitrer**: Dilarang keras menerapkan angka batas hardcoded di luar SSOT (seperti angka liar `70%`). Siswa yang telah mencapai ambang kelulusan resmi ($\ge 60\%$) telah berstatus Lulus (*Good*) dan mutlak berhak naik level bersamaan dalam satu rombongan belajar tanpa ada yang tertahan.
- **Aktivasi Tombol Aksi NEXT di Roster**: Tombol `NEXT` di Sub Panel atau toolbar roster otomatis aktif (*enabled*) hanya saat seluruh siswa aktif dalam batch telah memenuhi batas kelulusan (lulus, remedial tuntas, atau dispensasi Grade F). Jika masih ada siswa yang belum tuntas, tombol dinonaktifkan (*disabled*) dengan tooltip alasan.

### 6.5 Arsitektur Tampilan Level: Level 0 (Non-Level `0`), Level 1–3, dan Alumni (Level X) SSOT
- **Prinsip Identitas Level Resmi**:
  1. **Level 0 (Non-Level Programs)**: Khusus untuk program yang sejak awal tidak memiliki jenjang bertahap (single-tier, misal seluruh program pada institusi TOP: Evnikom, Sheraton, Tamata Persada). Pada seluruh tabel workstation admin (kolom `LVL`), filter dropdown, modal, dan dashboard siswa, Level 0 ditampilkan sebagai angka **`0`** (bukan tanda strip `—`). Tanda strip `—` hanya digunakan sebagai representasi data kosong/belum ditentukan (`null`/`undefined`). Dilarang keras menampilkan teks "L0" atau tanda strip pada entitas Level 0 yang valid.
  2. **Level 1–3 (Jenjang Reguler)**: Ditampilkan sebagai `1st`, `2nd`, `3rd` dengan tabular numbers tebal (`color: #f8fafc; font-weight: 700; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap;`).
  3. **Level X (Alumni Graduation)**: Siswa yang telah lulus dari Level 3 resmi berstatus **Level X** (`level_number = 99` di database, `program_status = 'ALUMNI'`). Ditampilkan sebagai huruf **`X`** tebal berwarna ungu (`var(--grade-star, #a855f7)` per `DECISION-086`). Alumni mutlak DILARANG menggunakan angka 0.
- **In-Memory & Inline Master Edit Mode Select Control**:
  - Kontainer dropdown select inline level (`.student-inline-select`) di tabel workstation menyajikan 5 opsi terstruktur:
    - `value="0"`: `—` (Non-Level)
    - `value="1"`: `1st` (1st Level)
    - `value="2"`: `2nd` (2nd Level)
    - `value="3"`: `3rd` (3rd Level)
    - `value="99"`: `X` (Alumni)
  - Memilih Level 0 (`value="0"`) mutlak tidak mengubah status siswa menjadi alumni. Status alumni eksklusif terikat pada `value="99"`.
- **Aturan Promosi Level (Promotion & Level Up Gating)**:
  - Siswa program Non-Level (Level 0) **tidak memiliki tombol promosi / `STEP UP` / `NEXT`** (`isEligibleNext = false`) karena kurikulum mereka adalah program tunggal selesai (*single-tier completion*).
  - Siswa Level 3 yang telah lulus seluruh ujian dipromosikan langsung ke status Alumni / Level X (`level_number = 99`, `program_status = 'ALUMNI'`).
- **Aturan Penamaan Kosong (Zero-Level Omission Invariant)**:
  - Seluruh program tanpa jenjang meniadakan (menganggap kosong) segmen angka level pada:
    - **Nama Kelas**: `Evnikom Vocabulary`, `Sheraton Vocabulary`, `Tamata Vocabulary` (dilarang menggunakan `1st`).
    - **Kode Kelas**: `EVNK-VOCAB`, `SHRT-VOCAB`, `TPTC-VOCAB` (dilarang menggunakan `EVNK-1VOCAB`).
    - **Judul Tes**: `Evnikom Vocabulary Task 0G1 - Time Name`, `Evnikom Vocabulary Exam 0G - General` (dilarang menggunakan `1st`).
    - **Kode Tes**: `EVNK-VOCAB-0G1-TASK`, `EVNK-VOCAB-0G-EXAM`, `EVNK-VOCAB-0G2-TASK` (dilarang menggunakan `EVNK-1VOCAB-...`).
- **Student Dashboard & Class Lobby Invariants**:
  - **Non-Level**: Badge Level pada header dashboard disembunyikan/ditiadakan (dianggap kosong), dan seluruh kelas program dapat diakses langsung.
  - **Alumni**: Mempertahankan *Lifetime Universal Access* ke seluruh kelas program di Class Lobby dan Dashboard, dengan badge bertuliskan **`ALUMNI`** / **`X`** berwarna ungu matte (`#c084fc`).

### 6.6 Attendance Dashboard Tutor Grid Specialization (2-Column Grid & White Badge SSOT)
*(Spesialisasi tampilan grid untuk §5.5 pada Attendance Dashboard Domain A, Right Panel 50%)*:
- **2-Column Vertical Grid Layout**: Kartu pengajar dirender dalam grid 2 kolom (`grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; align-content: start;`) — 3 baris × 2 kolom untuk CEC (6 tutor), 1 baris × 2 kolom untuk TOP (2 tutor).
- **Pure White Background & High Contrast**: Background card wajib **`#ffffff`** (`background: #ffffff !important; color: #0f172a !important;`) dengan teks gelap.
- **Unified Title Area Banners (Zero Gender Lime/Pink)**: Banner `.tutor-card-banner` **DILARANG** memakai warna gender Lime/Pink; wajib memakai warna Title Area resmi (`#0369a1` / `#0284c7` sesuai §1.5.1) dengan teks putih **16px Inter 800 ALL CAPS** yang menyertakan nama formal + nickname dalam tanda kutip (e.g. `"Mr. Top"`, `"Mr. Am"`, `"Miss Gelis"`, `"Miss Nizan"`, `"Miss Cita"`, `"Miss Amel"`, `"Miss Qori'"`).
- **Compact Grid Geometry**: Banner height ~28px (`padding: 6px 10px;`), avatar `38px × 38px` rounded square, biodata/serial/barcode mengikuti §5.5, dengan total tinggi card ~`156px–165px` agar 3 baris muat penuh dalam viewport.

### 6.7 Mobile Tutor Desk Workspace Invariants (Level Box, Class Schedule, Time Card & Time Colour SSOT)
- **1. Level Box SSOT**:
  - Dinamai resmi **`Level Box`** (analog dengan Gender Box pada modul registrasi).
  - Menggunakan kartu kotak presisi persegi (**Square aspect-ratio 1:1**, `aspect-ratio: 1 / 1 !important;`).
  - Strict 10px perimeter & 10px gap antar level cards (`gap: 10px !important;`).
  - **Angka Murni Tanpa Huruf 'L' (Strict Zero "L" on Level)**: Tampilan nomor level HANYA angka murni: `1`, `2`, `3` (dan `0` untuk program non-level TOP). DILARANG KERAS mencantumkan huruf "L" (`L1`, `L2`, `L3` dilarang).
  - Visual State: **Solid & Crisp (Zero Tint / Zero Opacity Fade)** — inaktif memakai outline solid 1px warna level dengan latar transparan polos, aktif tegas saat dipilih dengan border 2px Grade Color dan elevasi matte bersih `box-shadow: 0 2px 8px rgba(0, 0, 0, 0.22)`.
- **2. Class Schedule Matrix SSOT**:
  - Urutan 4 kolom baku: **`LVL`** (tengah, nomor murni) | **`CLASS`** (kiri, nama disiplin) | **`TUTOR`** (tengah, nama panggilan/nickname) | **`TIME`** (kanan, jam sesi).
  - Header: `LVL` | `CLASS` | `TUTOR` | `TIME`.
  - **Dynamic Responsive Sizing**: Kontainer 5 baris kelas (`.class-matrix-grid`) mengadopsi flex dinamis (`flex: 1 1 auto;`) sehingga kartu kelas menyesuaikan tinggi secara dinamis mengikuti sisa ruang vertikal layar tanpa scrollbar artifisial.
- **3. Time Card & Time Colour SSOT**:
  - Dinamai resmi **`Time Card`** (`.time-card` / `#time-card`).
  - Terbagi rata menjadi 3 porsi setara (`grid-template-columns: repeat(3, 1fr)`).
  - Tiga pilar waktu: **`TIME`** | **`DAY`** | **`DATE`**.
  - **Aturan Baku Time Colour**: Warna teks waktu mengadopsi 3 variasi warna level yang terang dan kontras tinggi:
    - **`TIME`**: Level 1 Merah Grade E (`#ff4d4d` / `var(--grade-e)`)
    - **`DAY`**: Level 2 Kuning Grade C (`#ffe600` / `var(--grade-c)`)
    - **`DATE`**: Level 3 Tactical Cyan Grade A (`#38bdf8` / `var(--primary-tactical)`)
- **4. Button Invariants (Dual Mode & Master CTA)**:
  - **Zero SVG Icons**: Seluruh tombol aksi peluncuran (`REGULAR`, `EXAM`, dan `START CLASS`) murni berupa teks tebal tanpa ikon SVG.
  - **Strict 10px Spacing**: Jarak antar tombol `REGULAR` dan `EXAM` adalah 10px (`gap: 10px;`), jarak vertikal ke `START CLASS` adalah 10px, dan jarak bebas dari tombol terbawah ke batas banner 40px adalah persis 10px.
  - **Master CTA Height**: Tombol utama `START CLASS` locked 50px (`height: 50px !important;`).

### 6.8 Universal Table Column Ordering & Zero Header-Repetition in Data Cells SSOT
- **1. Universal Code Column Positioning Invariant**:
  - **Tabel Berkolom Nomor / Ordinal (`#`, `NO`, `LVL`)**: Seluruh kolom yang memuat kode sistem (`CODE`, `CLASS CODE`, `TEST CODE`) **WAJIB diletakkan tepat setelah kolom nomor/ordinal tersebut** sebelum kolom nama (`[NO / LVL] | [CODE] | [NAME] | ...`).
  - **Tabel Tanpa Kolom Nomor**: Kolom **`CODE`** WAJIB diletakkan sebagai **kolom pertama (paling kiri)** di tabel tersebut (`[CODE] | [NAME] | ...`).
  - **Penerapan Resmi**:
    - *Academic Classes Matrix*: `LVL | CODE | CLASS NAME | DAY | START | END | ROOM | TUTOR | STD | RATE | STATUS`.
    - *Faculty & Tutors*: `CODE | PIC | NAME | DOB | AGE | ACT`.
    - *Camp Rooms & Venues*: `CODE | ROOM NAME | CAP | TYPE | ACT`.
- **2. Zero Header-Repetition in Data Cells (Header/Data Non-Redundancy SSOT)**:
  - Dilarang keras mengulang kata atau label yang sudah ada di header kolom ke dalam nilai sel data.
  - **Penerapan Resmi pada Kolom BATCH**: Jika header kolom tabel adalah **`BATCH`**, maka isi sel kolom mutlak hanya menampilkan angka/nama pengenal murni (`135`, `134`, `123`, `EV07`), DILARANG menambahkan awalan kata "Batch" (`Batch 135`, `Batch 134`) karena menciptakan redundansi visual (*visual clutter*). Seluruh awalan `Batch ` wajib di-strip secara konsisten.

### 6.9 Tutor Desk Mobile Navigation, Bottom Cluster & Spreadsheet Score Matrix SSOT
- **1. Unified 4-Tab Bottom Navigation Dock Invariant (Strict 60px Full-Bleed SSOT — Round-Ten)**:
  - Bilah navigasi utama bawah (`.tutor-master-dock` / `#tutor-master-dock`) dikunci mutlak dengan tinggi full-bleed **`60px`** (`padding: 0; gap: 0;`) terbagi 4 bagian rata (`ATTEND | SCORES | FINES | PAY`, tombol **`60px`** tanpa kotak-di-dalam-kotak, indikator aktif garis atas `3px` cyan `var(--primary-tactical, #38bdf8)`).
- **2. Universal Top Level Filter Bar (`1st | 2nd | 3rd` — 60px) & Bottom Time Info Strip (`30px`)**:
  - Bilah pemilih level (`#box-level-selector` dengan tombol `1st | 2nd | 3rd`) ditempatkan tunggal di bagian paling atas dengan tinggi full-bleed **`60px`** (3 bagian rata tanpa celah), berfungsi sebagai filter level terpadu di seluruh view (Attend, Scores, Fines, Pay).
  - Bilah informasi waktu (`#tutor-top-header`: `TIME | DAY | DATE`) ditempatkan di atas kartu identitas/area konten utama dengan tinggi **`40px`** (full-bleed 3 bagian rata); banner bawah `#bottom-app-banner` terkunci **`40px`**.
- **3. Spreadsheet Grid Score Input Invariant (Zero Floating Capsule Boxes)**:
  - Seluruh input nilai manual pada datagrid nilai (`.grade-manual-input` di kelas Vocabulary, Speaking, Storytelling, Grammar, Basic English, dsb.) WAJIB mengadopsi format **Spreadsheet Grid Cell murni**.
  - DILARANG KERAS menggunakan kotak input mengambang (floating capsule), border terpisah per-kotak, border-radius melengkung, atau latar belakang gelap terpisah di dalam sel data (`border: none !important; border-radius: 0 !important; background: transparent !important;`).
  - Input mengisi 100% tinggi dan lebar sel `<td>` (`width: 100% !important; height: 100% !important;`), dengan garis grid pembatas tabel standar (`border-bottom: 1px solid rgba(255, 255, 255, 0.08)`, `border-right: 1px solid rgba(255, 255, 255, 0.08)`).
  - State fokus (`:focus`) memberikan highlight outline Excel (`outline: none !important; background: rgba(56, 189, 248, 0.12) !important; box-shadow: inset 0 0 0 1.5px var(--primary-tactical, #38bdf8) !important;`).
  - Browser number spinners disembunyikan sepenuhnya (`-webkit-appearance: none; -moz-appearance: textfield;`).

### 6.10 Dynamic 3-Tier Header Label Standard, 60px Wrapping Headers & Sticky MIN/MAX Footer SSOT (per DECISION-101)
- **0. Long Sub-Header Auto-Wrap Rule (`30px + 30px = 60px` Round-Ten) & Universal Sticky `<tfoot>` Rule**:
  - Apabila sub-header tabel memiliki teks multi-kata panjang (mis. `FLUENCY & COHERENCE`, `GRAMMATICAL ACCURACY`, `LEXICAL RESOURCE`), header **WAJIB wrap ke 2 baris** (`white-space: normal; line-height: 1.25;`) dengan tinggi **`60px`** (`30px + 30px`, Round-Ten) agar kolom tetap ramping dan tabel tidak terpotong ke samping.
  - Seluruh baris **`MIN / MAX`** maupun **`TOTAL`** di **Tutor Desk maupun Admin Workstation** **WAJIB berada di dalam sticky `<tfoot>`** (`40px`, latar gelap `var(--hdr-dark)`) di bagian bawah tabel — **dilarang** diletakkan sebagai baris ke-3 di dalam `<thead>`.
- **1. Dynamic 3-Tier Header Label Resolution (`Full → 5-Letter → 3-Letter`)**:
  - Seluruh header kolom datagrid yang menggunakan `resolveHeaderLabel(label, width, shortLabel, microLabel)` di `DataGrid` **WAJIB menampilkan nama penuh** ketika ruang kolom mencukupi, menyingkat menjadi **5 huruf** saat agak sempit, dan menyingkat menjadi **3 huruf** hanya saat sempit. Singkatan kriptik 2 huruf (`FC`, `GR`, `VC`, `PR`) **DILARANG**.
  - **Kamus Singkatan Resmi (SSOT)**:
    - `FLUENCY & COHERENCE` → `FL&CO` → `F&C` (Fluency & Coherence, 25%)
    - `GRAMMAR` → `GRAMM` → `GRM` (Grammar, 25%)
    - `VOCABULARY` → `VOCAB` → `VCB` (Vocabulary, 25% — selaras kode kelas SSOT)
    - `PRONUNCIATION` → `PRONN` → `PRN` (Pronunciation, 25%)
    - `TOTAL` → `TOTAL` → `TOT`
    - `PRACTICE` → `PRACT` → `PRC`
    - `PREDICATE` → `PRDCT` → `PRD`
- **2. Universal 4-Pillar International Speaking Rubric**:
  - Seluruh penilaian speaking di sistem (**Storytelling** di `C — Class` dan **Final Exam** `MAIN EXAMINER` / `SPEAKING TUTOR` di `B — Batch`) WAJIB menggunakan urutan & bobot yang identik: **`FLUENCY` (25%) → `GRAMMAR` (25%) → `VOCABULARY` (25%) → `PRONUNCIATION` (25%)**.
- **3. Step 3 Alumni Graduation Gate**:
  - Siswa **3rd Step** hanya berhak `STEP UP` menjadi `ALUMNI` apabila seluruh kriteria **Final Exam (`MAIN EXAMINER` 4/4 & `SPEAKING TUTOR` 4/4)** sudah lengkap dan tidak memiliki tunggakan denda English Area (`finesDebt > 0`).

### 6.11 Mobile Datagrid Parity & Unified Geometry SSOT (`ATTEND`, `GRADES`, `FINES & PAYMENT`)
- **1. Full-Bleed End-to-End Layout**: Ketiga tabel operasional Tutor Desk (`#table-attendance-matrix`, `#table-grade-matrix`, `#table-fines-matrix`) WAJIB membentang penuh dari tepi kiri ke tepi kanan layar (`padding-left/right: 0`, `border: none`, `border-radius: 0`, `box-shadow: none` pada wrapper `.attendance-table-wrap`, `.grade-table-wrap`, `.fines-table-wrap`).
- **2. Identical `STUDENTS DATA` Split (`40%` Max)**: Seluruh tabel yang memuat `STUDENTS DATA` di dalam Tutor Desk (`#table-attendance-matrix`, `#table-grade-matrix`, `#table-fines-matrix`, dan tabel English Area) WAJIB membatasi gabungan kolom kiri (`BTC + STUDENT`) **maksimal `40%`** dari total lebar tabel: **`BTC 10%` + `STUDENT 30%`** (`padding: 0 6px`, `font-weight: var(--fw-strong, 700)`), agar garis pemisah vertikal tidak pernah bergeser saat berpindah tab dan sisa **`60%`** memberi ruang lega untuk kolom data/nilai/status (`ATTEND` = `15%` × 4, `GRADES` = `60% / jumlah exam`, `FINES` = `24% | 18% | 18%`).
- **3. Uniform Row, Header & Sticky Footer Heights**:
  - `border-collapse: separate !important; border-spacing: 0 !important; table-layout: fixed !important;`.
  - Super-header & Sub-header (`thead`): seragam **`30px`** (`line-height: 30px !important; padding-top/bottom: 0 !important;`). DILARANG memasang `line-height: 40px` pada `th`.
  - Baris data (`tbody tr`, `tbody td`): seragam **`40px`** (`box-sizing: border-box`).
  - Sticky Footer (`tfoot.attendance-tfoot-sticky`): seragam **`40px`**, latar solid gelap institusi (`var(--hdr-dark)` — **CEC `#111111` / TOP `#011724`**), teks label putih `#ffffff` (`TOTAL` pada `ATTEND` & `FINES & PAYMENT`, **`MIN | MAX`** pada `GRADES`). Angka ringkasan wajib memakai warna semantik kontras tinggi (`ABS`/`DEBT` `var(--grade-e)`, `SCK`/`WORDS` `var(--grade-c)`, `EXC`/`PAY` `var(--quad-c)`, `PRS` `#ffffff`).
- **4. Active Step & Cohort Sync**: Berpindah ke **English Area** (`switchEnglishSubView`) WAJIB menyinkronkan `_finesLevelNumber = _selectedLevelNumber` (CEC Steps `1–3`) dan seluruh tabel wajib mematuhi filter siswa aktif ganda (`is_active === true && program_status !== 'INACTIVE' && !== 'ALUMNI'`).
- **5. Unified Exam Card Structure (Admin & Desk — `js/components/exam-card.js`)**: Kartu ujian di Tutor Desk dan Admin berbagi helper SSOT [`js/components/exam-card.js`](file:///js/components/exam-card.js) (`stripExamTitlePrefix`, `formatExamDuration`, `formatExamPace`, `formatExamClockHm`, `renderExamCardMetaRows`) dengan struktur identik (`40px` header gelap `EXAM X - <THEME>`, subtitle bersih tanpa prefix ganda, kotak metadata 5–6 baris, tabel `STUDENT NAME | STATUS` dengan header `30px` di dalam kartu, dan footer CTA `60px` / tombol `40px` di bawah tabel) serta memanjang vertikal penuh (`flex: 1 1 0`) untuk layar mobile.

### 6.12 Tutor Desk & Student Lobby Claymorphism, Navigation & Modal Standards (SSOT)
- **1. Official Tokens, Zero Border & Zero Outer White Glow**: Claymorphism (**seluruh 17 halaman HTML** — Gate, Lobby, Test, Result, Dialogue, Tutor Desk, `room.html`, & Admin Login) MUTLAK hanya memakai token resmi (`--tier-canvas`, `--tier-card`, `--tier-inset`, `--hdr-dark`, `--grade-*`), **strictly `border: none`**, radius seragam **`10px` rounded square**, **nol `color-mix()`**, dan **nol outer white glow negatif**. Kedalaman 3D dibangun murni dari outer dark shadow + inner top highlight lembut (`inset 0 2px 4px`, bukan rim tajam `inset 0 1px 0`) + inner bottom shade.
- **2. Embossed Photos & Logos**: Frame foto `.person-bento-avatar` memakai `position: relative; overflow: hidden;` dengan pseudo-element **`::after`** (inner top highlight & bottom shade). Logo `CEC`, `TOP`, dan `topscore` memakai `drop-shadow` gelap bawah.
- **3. Schedule Panels, Uniform `50px` Bottom Dock & Flat Inner Capsule Edges**:
  - Jadwal kelas Tutor Desk: **1 blok `10px` menyatu tanpa gap antar baris** (header **`40px`** + baris dinamis `flex: 1 1 0; min-height: 40px`), grid **`2fr 4fr 2fr 2fr`** (`TIME` vertikal | `CLASS` | `ROOM` | `<TODAY>` `ON`/`OFF`).
  - **Baris Tombol Bawah Seragam `50px`** (di atas banner `40px` `topscore`): `ATTEND | GRADES | EXAMS`, `1st | 2nd | 3rd`, `TAMATA | SHERATON | EVNIKOM`, `#unified-class-action-bar` (`50px`, nama lengkap tes **1 baris tanpa singkatan & tanpa garis `|`**, tombol play bulat `30×30px`), dan `CLASSROOMS | EVALUATION | CLASSMATES` **semuanya tepat `50px`**.
  - **Kontras Tombol Play Bulat Clay**: di atas **bar berwarna** (`#unified-class-action-bar`) → **tombol putih clay + ikon berwarna**; di atas **baris tabel putih** (`TESTS`) → **tombol berwarna clay + ikon putih (`#FFFFFF`)**.
  - **Single-Class Lobby (No Auto-Enter)**: saat siswa hanya memiliki **1 kelas aktif** (mis. TOP Sheraton/Tamata), **dilarang auto-enter** — siswa tetap melihat layar jadwal/summary sampai mengetuk kelas secara manual (tab awal di dalam kelas tetap **`TESTS`**).
  - **Kapsul Segmented Rata Dalam**: sisi dalam segmen aktif **wajib `border-radius: 0`** dengan garis vertikal tipis `1px solid rgba(255,255,255,0.14)`; sudut `10px` hanya di ujung luar kapsul; semua tombol dibagi rata **`flex: 1 1 0%; width: auto;`**. Non-aktif = gelap institusi (`var(--hdr-dark)`). **3 tombol utama bawah** (`ATTEND | GRADES | EXAMS`, `1st | 2nd | 3rd`, `TAMATA | SHERATON | EVNIKOM`, `CLASSROOMS | EVALUATION | CLASSMATES`) memakai warna aktif semantik **E / C / A** (teks & ikon **`#FFFFFF`**); hanya **sub-tab atas** (`RANK | TESTS | ATTEND`, `REPORT CARD | ENGLISH AREA | FINAL PRACTICE`) yang memakai putih clay netral (`var(--tier-card)`).
  - **Student Lobby Home vs Inside Classroom**: `CLASSROOMS | EVALUATION | CLASSMATES` **HANYA tampil di halaman depan Lobby** (disembunyikan saat masuk kelas). Satu tombol kontekstual **kiri bawah `#logout-btn`** dengan ikon panah ke kiri (**`←]`**): keluar kelas saat di dalam kelas, konfirmasi logout saat di depan Lobby.
- **4. In-Classroom Bottom Stack (Standby WAJIB Sembunyikan Bar Info)**:
  - `#desk-classroom-header` hanya tampil saat `body.in-arena-session`: **`40px`**, dibagi **`50%/50%`** (`19th Meeting ▾` kiri / nama kelas lengkap kanan).
  - Pop-up `SELECT MEETING`: latar blur (`blur(8px)`), grid kotak `aspect-ratio: 1/1` radius `10px` (`gap: 10px`), **5 kolom** (20 pertemuan) / **6 kolom** (24 & tanpa batas TOP). Tiap kotak terbagi 50/50 oleh garis tipis horizontal (angka / `DD/MM`); sudah/aktif memakai warna solid institusi (`#1e3748`/`#333333` sudah, `var(--hdr-dark)` aktif), belum putih clay; tanggal otomatis bergeser dari anchor pertemuan aktif saat ada libur/skip.
- **5. Tables, Evaluation Sub-Panes, Modals & Smooth Motion**:
  - Tabel Tutor Desk (`ATTEND`, `GRADES`, `FINES`): `STUDENTS DATA = 40%` (`BTC 10%` + `STUDENT 30%`), **Header `30px` · Body `40px` · Sticky Footer `40px`**, `MIN | MAX` inline (`60/100`).
  - **Sticky Scroll White-Bleed Prevention Invariant (SSOT)**: hapus `border-radius` dari sel sudut `thead`/`tfoot` & wrapper scroll (`background: var(--hdr-dark)`), taruh `clip-path: inset(0 round 10px)` pada induk non-scroll, kunci `thead { top: -1px; }` & `tfoot { bottom: -1px; }`, dan pasang cap non-scroll `::before`/`::after` `2px` `var(--hdr-dark)`.
  - **`CLASSROOM DETAIL` & `EVALUATION` Lobby**: kotak konten atas (`#classes-lobby-detail-view` / `.final-subtab-content`) dan bar 3-tab bawah (`RANK | TESTS | ATTEND` / `REPORT CARD | ENGLISH AREA | FINAL PRACTICE`, **`40px`**) **terpisah `10px`** (pola sama seperti Lobby dock). **`REPORT CARD`**: padding `0` flush, tinggi tabel penuh `100%` rata tanpa ruang kosong bawah, `Grammar for Speaking` disingkat **`GFS`**, klik foto tutor membuka **`TUTOR PROFILE`**. **`FINAL PRACTICE`**: padding `0` flush, `clip-path: inset(0 round 10px)`, 1 kartu utuh dengan **header pilar `30px` full warna grade** + **footer `TOTAL SCORE` `30px` (`0–100 | grade | predikat`, radius bawah `10px`)**.
  - **Pop-up Profil (`CLASSMATE PROFILE` & `TUTOR PROFILE`)**: non-fullscreen (`height: auto`, `max-width: 390px`, margin **`20px`** dari tepi layar & banner bawah `40px`), backdrop blur (`blur(8px)`), foto potret rasio **`3:4`** (`max-width: 240px`), 1 kartu detail biodata putih clay berpemisah `1px` dengan label kiri `84px` + `:` sejajar + nilai rata kiri. **Urutan 9 baris baku (IDENTIK di Student & Tutor)**: `Full Name` *(tanpa gelar)* → `Nickname` *(dengan gelar `Mr.`/`Miss`)* → `Gender` *(`Male`/`Female`)* → `Birthplace` → `Date of Birth` → `Age` → `Religion` → `Education` *(dilarang JSON mentah; array `[{institution,year}]` diformat `SMK (2024)`)* → `Address`. **`TUTOR PROFILE`** TIDAK menampilkan `Specialty` atau `Class`.
  - **Standar Penulisan `Address` (2 Baris, Bahasa Inggris SSOT)**: wajib menghilangkan `Kab.`/`Kabupaten`/`Kota`; menerjemahkan `Lombok Barat` → `West Lombok`, `Lombok Tengah` → `Central Lombok`, `Lombok Timur` → `East Lombok`, `Lombok Utara` → `North Lombok`, `NTB`/`Nusa Tenggara Barat` → `West Nusa Tenggara`; menambahkan akhiran **`Village`** pada nama desa. Baris 1 = **`<Nama Desa> Village, <Kecamatan>`** · Baris 2 = **`<Kabupaten/Kota>, <Provinsi>`**.
  - **Modal `.modal-backdrop` & `.modal-box`**: WAJIB scope `display: flex !important` ke `:not(.hidden)` + `.modal-backdrop.hidden { display: none !important; }` dan `.modal-box { padding: 0 !important; }` agar header `40px` & footer CTA `60px` flush tanpa bingkai padding luar.
  - **Admin Windowed Modal / Wizard Invariant (`room.html`)**: Semua modal/wizard di `room.html` WAJIB berbentuk **window mengambang** dengan margin **`20px`** dari seluruh tepi viewport (`padding: 20px; max-height: calc(100vh - 40px); border-radius: 10px; backdrop-filter: blur(4px);`) — **dilarang fullscreen** (`100vw × 100vh`). Di `css/admin.css`, **`--tier-canvas` adalah kanvas gelap `D4` (`#333333`/`#032F49`)** — gunakan **`var(--clr-surface-2, #e6edf1)`** untuk body modal terang dan `#ffffff` borderless Claymorphism untuk kartu di dalamnya. Ikon judul wajib di ujung kanan (`margin-left: auto`), seluruh tombol footer (`60px`, `padding: 10px`) wajib seragam **`40px`** (`inline-flex`), dan tabel preview di dalam modal `height: auto` dilarang memakai `flex: 1 1 0` pada child (pakai `max-height` + `overflow: auto`).
  - **Kontras Teks Grade C Kuning & Status Selesai Action Bar**: seluruh teks/angka di atas badge atau blok berwarna kuning Grade C **WAJIB berwarna putih (`#ffffff`)** (dilarang teks hitam `#141414`). Pada `#unified-class-action-bar`, status tanpa tombol aksi (`All tests completed (100%)`, `No active tests scheduled`) **WAJIB rata tengah (`centeredOnly: true`)**.
  - **Kartu Tab `TESTS` (Unified Exam & `W`/`P` 1 Baris)**: unified exam (`- Words` & `- Phrase`) digabung menjadi **1 kartu** (skor/grade rata-rata dari `resolveUnifiedExamAttemptBreakdown`, tanpa embel-embel `W`/`P` di judul) dengan **blok nomor kiri solid penuh berwarna grade (`var(--row-clr)`)** + teks putih. Kartu `DRILL` memakai aksen garis tepi kiri dengan sub-baris chip **`W` & `P` rapat dalam 1 baris** (`flex-wrap: nowrap`, label ringkas tanpa lebar tetap `32px`).
  - **Motion & Tactile Feedback (Universal System Default — Smooth Morph SSOT)**:
    - **Default Seluruh Sistem**: Seluruh perpindahan halaman, panel, tab, pop-up/modal, window, wizard, dan bar navigasi di **seluruh ekosistem TopsCore** (Student Gate, Lobby, Test, Result, Dialogue, Tutor Desk, dan Admin Workstation) menggunakan transisi **morph halus** (`cubic-bezier(0.22, 1, 0.36, 1)` — cepat & ramah layar HP):
      - Halaman / Panel / View / Tab (`*MorphEnter`): **`0.28s cubic-bezier(0.22, 1, 0.36, 1)`** (`opacity: 0.35 → 1`, `translateY(4px) scale(0.996) → none`).
      - Pop-up / Modal / Window / Wizard (`topscoreMorphEnter`): **`0.26s cubic-bezier(0.22, 1, 0.36, 1)`**.
      - Dock / Bar Bawah (`*BarMorphIn`): **`0.24s cubic-bezier(0.22, 1, 0.36, 1)`** (`opacity: 0.5 → 1`, `translateY(3px) → 0`).
    - **Efek Tekan Tombol & Kartu (`:active`)**: tombol mandiri `scale(0.975)` (`0.16s cubic-bezier(0.22, 1, 0.36, 1)`); segmen kapsul 3-panel **tanpa `scale`** (bevel shadow + `brightness(0.98)`), seluruhnya di dalam `@media (prefers-reduced-motion: no-preference)`.
    - **Implementasi Global**: Dideklarasikan terpusat di [css/style.css](file:///css/style.css) (`topscoreMorphEnter` & `topscoreBarMorphIn`).
  - Seluruh dropdown nama orang (Tutor & Siswa) **WAJIB urut abjad A–Z** mengabaikan gelar (`Mr.`/`Miss`/`Mrs.`/`Ms.`/`Sir`/`Dr.`).
- **6. Mahkota King & Tiara Queen (Final SSOT)**:
  - **Aset SVG Final ([js/svg-icons.js](file:///js/svg-icons.js))**: **King = `Diamond Twin`** (lengkung terbuka maskulin dengan permata wajik), **Queen = `Pearl Gold`** (lengkung emas dengan 5 mutiara putih).
  - **Deteksi & Anti-429 ([js/utils/avatar-engine.js](file:///js/utils/avatar-engine.js))**: Prioritas 1 `hydrateAvatarCrown` sebelum antrean `hydrateAvatarFaceFocus` teman sekelas; `_crownResizeObserver` **wajib selalu dipasang** pada setiap `imgEl` (bukan hanya tab tersembunyi) agar mahkota otomatis *re-anchor* saat grid/viewport berubah; `_saveCrownCache` menggabungkan isi `localStorage` terbaru (aman dual iframe `TOP-Lobby` + `CEC-Lobby`); cache aktif **`topscore_head_crown_v17`** mengikuti **rotasi sumbu mata asli** (deadzone `< 3°`, batas `±20°`).
  - **Ukuran Berbasis Lebar Kepala & Clamp Anti-Clip (`_applyCrownAnchorToElement`)**: Lebar mahkota mengikuti estimasi **lebar kepala penuh** (`max(eyeDist × 2.25, face.width × 1.12)`, clamp `32%–68%` gambar asli) — bukan lebar kotak wajah sempit — dengan penyesuaian siluet halus **King** (`1.04×`, geser kanan `+3%`, turun `+8%`, cap `120px`) & **Queen** (`0.96×`, turun `+8%`, cap `108px`). Floor/ceiling diskalakan proporsional terhadap lebar foto yang dirender (`30%–85%`, min `16px`) dan dijepit **`minTopPx = Math.round(crownPx * 0.49) + 2`** serta **`halfW = crownPx * 0.50`** agar tepi atas/samping tidak terpotong di dalam `overflow: hidden`.
- **7. Single Source of Truth (SSOT) Jadwal, Tutor & Nilai Lintas Portal**:
  - **Jadwal, Ruang & Pengajar**: **Admin (`room.html#dashboard`)**, **Tutor Desk (`cec-desk.html`/`top-desk.html`)**, **Student Lobby (`lobby.html`)**, dan **Report Card** WAJIB membaca 3 key live Supabase `site_settings` yang sama persis: **`deck_faculty_registry`**, **`deck_class_tutor_map`**, dan **`deck_class_schedule_map`** (berbasis `class_id`/UUID & kode kelas resmi, dilarang memakai peta tutor hardcoded terpisah).
  - **Nilai & Predikat**: Jadwal depan Student Lobby dan tabel `REPORT CARD` (Evaluation) WAJIB memakai fungsi & skala konversi yang identik (**`computeClassExamMasteryStats(cls, allTests, allAttempts)`** + **`getUnifiedPredicate(score)`**), serta memuat kelas dari `window._loadedClasses` dengan pencocokan `step_level` agar 100% sinkron.
  - **Report Card CEC Lengkap**: `REPORT CARD` pada institusi CEC selalu menampilkan seluruh **3 tahap (`1st`–`3rd Step`, 15 kelas standar)** termasuk tahap mendatang; **tanpa `<thead>`**, **tanpa kolom `PREDICATE`**, font seragam **`12px`**, **zero scroll** (`overflow: hidden; height: 100%`), serta blok kolom `EXAM` terkunci lebar sama (**`130px`**) yang membagi rata **2/3/4 slot** sesuai jumlah ujian kelas dan menampilkan **poin asli (raw points)** per ujian (pewarnaan & tooltip berbasis persentase) diikuti `Total %` dan `Grade`.
  - **Mobile Onboarding (`WELCOME`) & Project Banner**: Gunakan custom Claymorphism popover (bukan native `<select>` — `Month` 3×4, `Day` 6×5, `Year` 4-col scrollable, `Religion` 2×3) dengan teks kapsul rata tengah, tanpa banner peringatan atas, `EDUCATION` kosong untuk kode tier lama (autocomplete NTB resmi Kemenag), dan tanpa warna `:autofill` biru. Pada `speaking_project.html`, banner bawah `40px` wajib memakai logo putih resmi (`icons/topscore-logo-white.png`), dan `CV Experience` menyembunyikan dropdown `End` saat `Currently working here (Present)` aktif. Promosi `STEP UP` / `STEP UP ALL` di Admin berjalan langsung tanpa `confirm()` browser dengan tombol solid `var(--grade-a)`.
  - **Tampilan Jadwal `2:4:2:2` & Countdown**: Header kapsul **`40px`** + panel clay `padding: 10px; gap: 10px`, rasio **`2fr 4fr 2fr 2fr`** (`TIME | CLASS | ROOM | <DAY>` di Tutor Desk; `TIME | CLASS | TUTOR | GRADE` di Student Lobby), singkatan **`GFS`**, nama ruang asli (tanpa kode `R-01`), dan **live countdown `MM:SS`** client-side (0 egress) untuk kelas yang sedang berlangsung (teks hitam tegas `#141414` aktif vs abu-abu `#64748b` non-aktif).
- **8. Locked Dark Institutional Canvas & Flat-Bottom Logo Area Invariant (SSOT — NEVER Revert to Light Canvas)**:
  - **Kanvas Gelap Wajib (`var(--tier-canvas)`)**: Seluruh halaman gerbang & operasional (**`TOP-DESK`**, **`CEC-DESK`**, **`TOP-LOBBY`**, **`CEC-LOBBY`**, `test.html`, `result.html`, `lobby.html`) **WAJIB** memakai kanvas gelap institusi (**CEC Charcoal `#333333`** · **TOP Deep Petrol Navy `#032F49`** via `var(--tier-canvas)`). **DILARANG KERAS** mengganti latar `.login-page` atau `body` menjadi terang (`var(--tier-inset)` / `#e6edf1` / `#ececec`), karena menghilangkan kontras & kedalaman bayangan kartu putih clay.
  - **Logo Area Sudut Bawah Lurus (`border-radius: 0`)**: `.tutor-gate-brand`, `.login-brand`, dan `.login-header-brand` **WAJIB** memakai **`border-radius: 0`** di bagian bawah (zero white corner bleed), dan logo resmi `CEC` / `TOP` di dalamnya wajib **`border-radius: 0`** (bentuk asli tajam, tanpa pembulatan sudut).
  - **Aturan Tombol Gate (Unselected Light / Selected Dark)**: Tombol opsi yang belum dipilih berwarna terang (`var(--tier-inset)`, teks `#141414`); tombol/pill yang sudah dipilih berwarna gelap (`var(--hdr-dark)`, teks putih `#FFFFFF`) tanpa ikon centang samping agar teks selalu tepat di tengah.
  - **Card Title & Footer CTA Global**: Header **`40px`** (tanpa ikon = **rata tengah**; dengan ikon = **judul kiri + ikon kanan**). Footer CTA **`60px`** (`10px` atas + **`40px`** tombol + `10px` bawah); **1 tombol = tengah**, **2 tombol = kiri & kanan**, **3+ tombol = merata kiri-kanan**.
  - **Bottom Dock Kapsul Lurus 3-Segmen E/C/A**: `border-radius: 0` di potongan tengah (outer `10px`). **Hanya 3 tombol utama bawah** memakai warna aktif **E / C / A** (merah / kuning / hijau-biru A, teks & ikon **putih `#FFFFFF`**). Sub-tab atas (`RANK | TESTS | ATTEND`, `REPORT CARD | ENGLISH AREA | FINAL PRACTICE`) tetap putih clay netral institusi.
  - **Test & Result Standards**: Foto header `test.html` rasio **`3:4`** (`90×120px`); **Session/Test Locked** langsung redirect ke `lobby.html` (tanpa kartu locked); **Anti-Cheat `WARNING!`** memakai **Option B** (header flashing merah `40px`, `STRIKE X / 10` tanpa `{ }`, lingkaran putih clay `140×140px` ring flashing merah `8px`, `SECONDS TO AUTO-SUBMIT` `#141414`); **`PREREQUISITE INCOMPLETE`** header kuning Grade C `40px`, footer `60px`; **Result Unified Score Bar** mengunci **ketiga teks (`#result-percentage`, `#result-predicate-text`, `#result-grade-val`) seragam tepat `20px`** (`#result-score-box` `100px`, `#result-grade-box` `70px`, `padding: 0 10px`, tanpa inline `30px` di `js/result.js`).
  - **Single-Class Lobby Rule**: Dilarang auto-enter saat kelas hanya 1 (mis. TOP Sheraton/Tamata); siswa tetap melihat layar jadwal/summary sampai diketuk manual.
  - **Person Card Name Anti-Truncation (`js/api.js`)**: Header kartu identitas (`.person-bento-head`, `.person-bento-name`, `#result-student-name-label`, `#welcome-student-name`) dikecualikan dari batas paksa `17` karakter di mobile — diukur berdasarkan lebar piksel nyata (`availPx`) via `<canvas>` agar nama tidak disingkat ekstrem menjadi inisial semua.
- **9. Global Spinning Loader & Loading Text SSOT**:
  - Seluruh spinner berputar (`.spinner`, `.topscore-loading-center .spinner`, `#result-loading .spinner`) **WAJIB** menggunakan aksen warna **`var(--grade-a)`** (`#0369a1` CEC / `#15803d` TOP), dilarang memakai Grade C Honey (`#b58900`).
  - Teks loading pada tab `TESTS` Lobby adalah **`"Loading Tests..."`** (bukan `"Loading Completed Tests..."`), diposisikan tepat di tengah vertikal & horizontal (`display: flex; align-items: center; justify-content: center; height: 100%; min-height: 0; overflow-y: hidden;`) tanpa scrollbar.




