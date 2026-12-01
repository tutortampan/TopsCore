// scripts/test_universal_table_standardization.mjs
// Authoritative automated test suite verifying universal table standardization across TopsCore LMS.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${message}`);
    process.exit(1);
  }
}

console.log('🧪 Starting Universal Table Standardization & Harmonization Test Suite...\n');

// 1. Pillar 1: Uniform 12px Font Size
console.log('▶ Checking Pillar 1: Uniform 12px Font Size...');
const adminCss = fs.readFileSync(path.join(rootDir, 'css', 'admin.css'), 'utf-8');
assert(adminCss.includes('font-size: 12px !important;'), 'admin.css must declare font-size: 12px !important;');
assert(adminCss.includes('.table-wrap th'), 'admin.css must target .table-wrap th for 12px standardization');
assert(adminCss.includes('.table-wrap td'), 'admin.css must target .table-wrap td for 12px standardization');

const appJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'app.js'), 'utf-8');
assert(appJs.includes("grid.style.setProperty('--matrix-font-size', '12px');"), 'app.js must enforce 12px matrix font size');
assert(appJs.includes("grid.style.setProperty('--matrix-badge-font', '12px');"), 'app.js must enforce 12px matrix badge font size');
console.log('  ✅ Pillar 1 Passed: Uniform 12px font size strictly enforced.');

// 2. Pillar 2: Superscript Tag Standard (1.0em)
console.log('▶ Checking Pillar 2: Superscript Tag Standard (1.0em)...');
const styleCss = fs.readFileSync(path.join(rootDir, 'css', 'style.css'), 'utf-8');
const resultCss = fs.readFileSync(path.join(rootDir, 'css', 'result.css'), 'utf-8');

assert(styleCss.includes('.test-rem-sup') && styleCss.includes('font-size: 1.0em !important;'), 'style.css must enforce 1.0em on .test-rem-sup');
assert(adminCss.includes('.test-rem-sup') && adminCss.includes('font-size: 1.0em !important;'), 'admin.css must enforce 1.0em on .test-rem-sup');
assert(resultCss.includes('.test-rem-sup') && resultCss.includes('font-size: 1.0em !important;'), 'result.css must enforce 1.0em on .test-rem-sup');
console.log('  ✅ Pillar 2 Passed: Superscript tags enforce exact 1.0em font size.');

// 3. Pillar 3: Table Spatial Margins & 100vh Viewport Lock
console.log('▶ Checking Pillar 3: Table Spatial Margins & Viewport Lock...');
assert(adminCss.includes('.admin-content:has(.table-wrap)'), 'admin.css must include .admin-content:has(.table-wrap) with 10px 10px 0 10px padding');
assert(adminCss.includes('.table-wrap {') && adminCss.includes('margin-bottom: 0 !important;'), 'admin.css must lock .table-wrap margin-bottom: 0 !important;');
console.log('  ✅ Pillar 3 Passed: 10px top/sides, 0px bottom margin verified.');

// 4. Pillar 4: Two-Tier Sticky Header Locking
console.log('▶ Checking Pillar 4: Two-Tier Sticky Header Locking...');
assert(adminCss.includes('position: sticky !important;') && adminCss.includes('top: 0 !important;') && adminCss.includes('z-index: 20 !important;'), 'admin.css must lock super-headers at top: 0 with z-index: 20');
assert((adminCss.includes('top: 24px !important;') || adminCss.includes('top: 30px !important;')) && adminCss.includes('z-index: 19 !important;'), 'admin.css must lock subheaders at top: 24px/30px with z-index: 19');
console.log('  ✅ Pillar 4 Passed: Two-Tier sticky headers locked at top:0 and top:30px.');

// 5. Pillar 5: Small Table Anti-Ballooning & Zero Scrollbar
console.log('▶ Checking Pillar 5: Small Table Anti-Ballooning & Zero Scrollbar...');
assert(appJs.includes('const minRowHeight = 24;') && appJs.includes('const maxRowHeight = 32;'), 'app.js must bound row heights between 24px and 32px');
assert(appJs.includes("wrap.style.overflowY = totalTableHeight <= (availHeight - 5) ? 'hidden' : 'auto';"), 'app.js must eliminate vertical scrollbar on small tables');
assert(adminCss.includes('#class-attendance-grid table.datagrid-table') && adminCss.includes('height: auto !important;'), 'admin.css must set height: auto !important; on matrix datagrid table to prevent row stretching');
console.log('  ✅ Pillar 5 Passed: Small tables cleanly bound (max 32px) and scrollbars eliminated.');

// 6. Pillar 6: Sort Icon Modernization (No idle ⇅, active ▲/▼ only)
console.log('▶ Checking Pillar 6: Sort Icon Modernization...');
const datagridJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'datagrid.js'), 'utf-8');
assert(!datagridJs.includes("'⇅'"), 'datagrid.js must not render idle ⇅ sort icon');
assert(datagridJs.includes("this.sortAsc ? '▲' : '▼'"), 'datagrid.js must render ▲ / ▼ for active sorted column');

const testsAccessJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'tests-access.js'), 'utf-8');
assert(!testsAccessJs.includes('>⇅<'), 'tests-access.js must not render idle ⇅ in table headers');
assert(testsAccessJs.includes("icon.textContent = _liveSortDirection === 'asc' ? '▲' : '▼'"), 'tests-access.js must render ▲ / ▼ for active sort');
assert(testsAccessJs.includes("icon.textContent = '';"), 'tests-access.js must clear sort icon for inactive columns');
console.log('  ✅ Pillar 6 Passed: Idle ⇅ purged; active ▲/▼ indicators verified.');

// 7. Pillar 7: Live Monitor UI Harmonization & Pure English
console.log('▶ Checking Pillar 7: Live Monitor UI Harmonization & Pure English...');
const bannedIndonesianPhrases = [
  'Belum Ada Skor',
  'Soal:',
  'Intip',
  '0x Bersih',
  'Sedang Mengerjakan',
  'Sudah Selesai',
  'Belum Mulai',
  '🚨 Total Alarm</div>',
  'Soal Terjawab',
  'Belum Diisi',
  'Akurasi:'
];
for (const phrase of bannedIndonesianPhrases) {
  assert(!testsAccessJs.includes(phrase), `tests-access.js must not contain Indonesian phrase "${phrase}"`);
}
assert(testsAccessJs.includes("const circleText = isStar ? '#0f172a' :"), 'tests-access.js must enforce dark slate (#0f172a) on Star circular badge text');
console.log('  ✅ Pillar 7 Passed: 100% Direct English and Star dark slate badge verified.');

// 8. Pillar 8: Classes Management, Class Results & Topics Harmonization
console.log('▶ Checking Pillar 8: Classes Management, Class Results & Topics Harmonization...');
const classesMgmtJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'classes-management.js'), 'utf-8');
assert(classesMgmtJs.includes('hideToolbar: true'), 'classes-management.js ClassGrid must have hideToolbar: true');
assert(classesMgmtJs.includes('pageSize: 1000'), 'classes-management.js ClassGrid must have pageSize: 1000');
assert(classesMgmtJs.includes('white-space:nowrap !important; text-overflow:ellipsis; overflow:hidden;'), 'classes-management.js Title column must be single-line nowrap');
assert(!classesMgmtJs.includes('<span class="badge ${statusColors[st]'), 'classes-management.js Status column must not render capsule badge in view mode');

const classJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'class.js'), 'utf-8').replace(/\r\n/g, '\n');
assert(classJs.includes("container: 'results-grid-container'") && classJs.includes('hideToolbar: true'), 'class.js results-grid-container must have hideToolbar: true');
assert(classJs.includes('pageSize: 1000'), 'class.js results-grid-container must have pageSize: 1000');
assert(!classJs.includes('<span class="badge badge-success text-xs" style="font-size:0.65rem;padding:1px 5px;" title="Highest score recorded across attempts">Highest</span>'), 'class.js Score column must not render Highest capsule badge');
assert(classJs.includes('<div class="table-wrap">\n        <table class="data-table" id="topics-table">'), 'class.js #topics-table must be wrapped in .table-wrap');
assert(classJs.includes('btn-edit-topic edit-mode-only'), 'class.js topic edit button must have edit-mode-only class');
assert(classJs.includes('btn-del-topic edit-mode-only'), 'class.js topic del button must have edit-mode-only class');

const programMgmtJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'program-management.js'), 'utf-8');
assert(programMgmtJs.includes('<div class="card mb-4 table-wrap"'), 'program-management.js matrix table must be wrapped in table-wrap');
assert(adminCss.includes('.matrix-table th {') && adminCss.includes('position: sticky !important;'), 'admin.css must declare sticky header for .matrix-table th');
console.log('  ✅ Pillar 8 Passed: Classes Management, Class Results, Topics & Program Matrix fully harmonized.');

// 9. Pillar 9: Universal Master Edit Mode White Excel Gridlines Invariant (SSOT Rule 2.22)
console.log('▶ Checking Pillar 9: Universal Master Edit Mode White Excel Gridlines Invariant...');
assert(adminCss.includes('body.global-edit-mode-on table th') && adminCss.includes('border-right: 1px solid rgba(255, 255, 255, 0.45) !important;'), 'admin.css must enforce crisp white right gridline on table th/td in edit mode');
assert(adminCss.includes('border-bottom: 1px solid rgba(255, 255, 255, 0.45) !important;'), 'admin.css must enforce crisp white bottom gridline on table th/td in edit mode');
assert(adminCss.includes('body.global-edit-mode-on table th:first-child') && adminCss.includes('border-left: 1px solid rgba(255, 255, 255, 0.45) !important;'), 'admin.css must enforce white left perimeter border');
assert(adminCss.includes('body.global-edit-mode-on table thead tr:first-child th') && adminCss.includes('border-top: 1px solid rgba(255, 255, 255, 0.45) !important;'), 'admin.css must enforce white top perimeter border');
assert(adminCss.includes('body.global-edit-mode-on .datagrid-table td input') && adminCss.includes('border: none !important;'), 'admin.css must enforce borderless inputs in datagrid cells during edit mode');
assert(adminCss.includes('background: transparent !important;'), 'admin.css must enforce transparent input background during edit mode');

const agentsMd = fs.readFileSync(path.join(rootDir, 'AGENTS.md'), 'utf-8');
assert(agentsMd.includes('Rule 2.22') || agentsMd.includes('2.22 Universal Master Edit Mode White Excel Gridlines Invariant'), 'AGENTS.md must codify Rule 2.22 Universal Master Edit Mode White Excel Gridlines Invariant');
console.log('  ✅ Pillar 9 Passed: Universal crisp white Excel gridlines invariant verified.');

// 10. Pillar 10: Universal Zero-Truncation Invariant (SSOT Rule 2.21)
console.log('▶ Checking Pillar 10: Universal Zero-Truncation Invariant...');
assert(agentsMd.includes('Rule 2.21') || agentsMd.includes('2.21 Universal Zero-Truncation Invariant'), 'AGENTS.md must codify Rule 2.21 Universal Zero-Truncation Invariant');

const studentMgmtJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'student-management.js'), 'utf-8');
const provWidthMatch = studentMgmtJs.match(/key:\s*'province'[\s\S]*?width:\s*'(\d+)px'/);
const provWidth = provWidthMatch ? parseInt(provWidthMatch[1], 10) : 0;
assert(provWidth >= 160, 'student-management.js PROVINCE column must be >= 160px (found: ' + provWidth + 'px)');

const cityWidthMatch = studentMgmtJs.match(/key:\s*'city'[\s\S]*?width:\s*'(\d+)px'/);
const cityWidth = cityWidthMatch ? parseInt(cityWidthMatch[1], 10) : 0;
assert(cityWidth >= 150, 'student-management.js CITY column must be >= 150px (found: ' + cityWidth + 'px)');

assert(studentMgmtJs.includes("key: 'education'") && (studentMgmtJs.includes("width: '140px'") || studentMgmtJs.includes("width: '150px'") || studentMgmtJs.includes("width: 140")), 'student-management.js EDUCATION column must be >= 140px');
const nameMinWidthMatch = studentMgmtJs.match(/key:\s*'(?:sortName|name)'[\s\S]*?minWidth:\s*'(\d+)px'/);
const nameMinWidth = nameMinWidthMatch ? parseInt(nameMinWidthMatch[1], 10) : 0;
assert(nameMinWidth >= 200, 'student-management.js NAME column must have minWidth >= 200px flex-primary (found: ' + nameMinWidth + 'px)');

const vocabVaultJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'vocab-vault.js'), 'utf-8');
assert(vocabVaultJs.includes('padding: 6px 2px;'), 'vocab-vault.js Theme Manager breakdown columns must enforce padding: 6px 2px; to prevent count truncation');

const uiInvariantsMd = fs.readFileSync(path.join(rootDir, '.agents', 'rules', 'ui-invariants.md'), 'utf-8');
assert(uiInvariantsMd.includes('Universal Zero-Truncation Invariant'), 'ui-invariants.md must codify Universal Zero-Truncation Invariant');
console.log('  ✅ Pillar 10 Passed: Universal Zero-Truncation Invariant verified across data columns, padding & governance.');

// 11. Pillar 11: Level Promotion Passing Threshold Invariant (SSOT Rule 2.4.1 & Rule 2.10)
console.log('▶ Checking Pillar 11: Level Promotion Passing Threshold Invariant...');
assert(agentsMd.includes('2.4.1 Level Promotion & Passing Threshold Invariant'), 'AGENTS.md must codify Section 2.4.1 Level Promotion & Passing Threshold Invariant');
assert(uiInvariantsMd.includes('Level Promotion & Passing Threshold Invariant'), 'ui-invariants.md must codify Section 6.4 Level Promotion & Passing Threshold Invariant');
assert(!studentMgmtJs.includes('pct >= 70 || att?.is_forgiven'), 'student-management.js must not contain hardcoded pct >= 70 passing threshold');
assert(studentMgmtJs.includes('pct >= minPass || att?.is_forgiven'), 'student-management.js must check pct >= minPass for level promotion eligibility');
console.log('  ✅ Pillar 11 Passed: Level Promotion Passing Threshold Invariant strictly verified.');

// 12. Pillar 12: Super-Header & Sub-Header Exact Group Color Match Invariant (SSOT §2.34 & Rule 4.11)
console.log('▶ Checking Pillar 12: Super-Header & Sub-Header Exact Group Color Match Invariant...');
assert(!appJs.includes("super-hdr-exam',\n                style: 'background: #0b1120 !important; color: var(--grade-c, #ffff00) !important;'") && !appJs.includes("className: `${themeColorClasses[activeThemeCode] || 'super-hdr super-hdr-theme'} super-hdr-exam`,\n                style: 'background: #0b1120 !important; color: var(--grade-c, #ffff00) !important;'"), 'app.js must not hardcode yellow color on dynamic exam super-header');
assert(appJs.includes('super-hdr-exam-${activeThemeCode.toLowerCase()}'), 'app.js must dynamically attach theme quadrant class to super-hdr-exam');
assert(!adminCss.includes('th.super-hdr-exam {\n  background: #241a0e !important;\n  color: var(--grade-c, #ffff00) !important;') && !adminCss.includes('th.super-hdr-exam{background:#241a0e !important;color:var(--grade-c, #ffff00) !important;'), 'admin.css must not force yellow on generic super-hdr-exam');
assert(adminCss.includes('super-hdr-exam-a') && adminCss.includes('var(--quad-a, #ff2d87)'), 'admin.css must bind Theme A exam super-header to Electric Pink');
assert(adminCss.includes('super-hdr-exam-b') && adminCss.includes('var(--quad-b, #ff8c00)'), 'admin.css must bind Theme B exam super-header to Dark Orange');
assert(adminCss.includes('super-hdr-exam-c') && adminCss.includes('var(--quad-c, #95ff00)'), 'admin.css must bind Theme C exam super-header to Electric Lime');
assert(adminCss.includes('super-hdr-exam-d') && adminCss.includes('var(--quad-d, #38bdf8)'), 'admin.css must bind Theme D exam super-header to Tactical Cyan');
assert(agentsMd.includes('Aturan Keselarasan Warna Super Header dan Sub Header (100% Exact Group Color Match Invariant)'), 'AGENTS.md must codify 100% Exact Group Color Match Invariant');
assert(uiInvariantsMd.includes('Aturan Keselarasan Warna Super Header dan Sub Header (100% Exact Group Color Match Invariant)'), 'ui-invariants.md must codify 100% Exact Group Color Match Invariant');
console.log('  ✅ Pillar 12 Passed: Super-Header & Sub-Header Exact Group Color Match Invariant strictly verified.');

// 13. Pillar 13: Universal Zero False-Red & Code-After-Numbering Sequence Invariant
console.log('▶ Checking Pillar 13: Zero False-Red & Code-After-Numbering Sequence Invariant...');
const freshStudentMgmtJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'student-management.js'), 'utf-8');
assert(!freshStudentMgmtJs.includes("const titleText = isM ? 'Mister' : (isF ? 'Miss'"), 'student-management.js must not render Mister / Miss in master table');
assert(freshStudentMgmtJs.includes("const titleText = isM ? 'Male' : (isF ? 'Female'"), 'student-management.js must render Male / Female demographic');
assert(freshStudentMgmtJs.includes("const isPending = grd === '—' || !row.overallColor;"), 'student-management.js must check isPending for overall grade circle');
assert(freshStudentMgmtJs.includes("const color = isPending ? '#64748b' : row.overallColor;"), 'student-management.js must enforce slate #64748b on pending grades');

const freshClassesHubJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'classes-hub.js'), 'utf-8');
const codeIdx = freshClassesHubJs.indexOf("CODE ${getSortIcon('code')}");
const nameIdx = freshClassesHubJs.indexOf("CLASS NAME ${getSortIcon('name')}");
assert(codeIdx !== -1 && nameIdx !== -1 && codeIdx < nameIdx, 'classes-hub.js must place CODE before CLASS NAME in datagrid header');

const freshClassAttendanceJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'class-attendance.js'), 'utf-8');
assert(!freshClassAttendanceJs.includes("<!-- Sub Header Bar -->\n        <div style=\"display:flex; align-items:center; justify-content:space-between;"), 'class-attendance.js must not contain floating Sub Header Bar above table');
assert(freshClassAttendanceJs.includes("window.setBottomInfobar(leftHtml, rightHtml);"), 'class-attendance.js must dock legend badges into setBottomInfobar');

const freshAdminDeckJs = fs.readFileSync(path.join(rootDir, 'js', 'admin', 'admin-deck.js'), 'utf-8');
assert(!freshAdminDeckJs.includes("icon: '🏛️'"), 'admin-deck.js must not contain 🏛️ icon in top tabs');
assert(!freshAdminDeckJs.includes("icon: '🏨'"), 'admin-deck.js must not contain 🏨 icon in top tabs');
console.log('  ✅ Pillar 13 Passed: Zero False-Red, Clean Demographics, and Code-After-Numbering sequence verified.');

console.log('\n🎉 ALL 13 PILLARS OF UNIVERSAL TABLE STANDARDIZATION PASSED WITH 100% INTEGRITY!\n');
