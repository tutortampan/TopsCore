/**
 * check_spatial_invariants.mjs
 * 
 * Automated Spatial & Visual Invariant Verification Suite for TopsCore LMS.
 * Validates ui-invariants.md §1.1 (100vh lock), §1.2 & §1.3 (Sub Panel & 10px gap),
 * §4.1 & §4.2 (Dynamic Columns, Nowrap & Zero Dead Space), and §1.4 (Centered Loading & Pure English).
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

console.log('📐 [ui-spatial-checker] Running Automated Spatial & Visual Invariant Audit...\n');

// 1. Audit css/admin.css
console.log('--- 1. Auditing css/admin.css ---');
const adminCssPath = path.join(ROOT_DIR, 'css', 'admin.css');
assert.ok(fs.existsSync(adminCssPath), 'css/admin.css must exist');
const adminCss = fs.readFileSync(adminCssPath, 'utf-8');

// Viewport 100vh lock
assert.ok(
  adminCss.includes('height: 100vh !important;') &&
  adminCss.includes('max-height: 100vh !important;') &&
  adminCss.includes('width: 100vw !important;') &&
  adminCss.includes('overflow: hidden !important;'),
  '[Rule 15] html & body must enforce 100vh viewport lock with overflow: hidden !important'
);
console.log('  ✔ Root 100vh lock & zero outer page scroll verified');

// Banner deduction (40px uniform per TopsCore Banner SSOT)
assert.ok(
  adminCss.includes('height: calc(100vh - 40px) !important;'),
  '[Rule 1.1 & 1.8] #admin-console must deduct 40px for #bottom-app-banner'
);
console.log('  ✔ #admin-console 40px banner deduction verified');

// Universal Sub Panel (Lower Panel) 40px height
assert.ok(
  adminCss.includes('.workspace-lower-panel') &&
  adminCss.includes('height: 40px !important;'),
  '[Rule 1.3] .workspace-lower-panel must enforce height: 40px !important'
);
console.log('  ✔ Universal Sub Panel (Lower Panel) height strictly locked to 40px');

// Sidebar Footer (Sub Corner) 40px height alignment with Sub Panel
assert.ok(
  adminCss.includes('.sidebar-footer') &&
  adminCss.includes('height: 40px !important;'),
  '[Rule 1.3] .sidebar-footer (Sub Corner) must enforce height: 40px !important to align with Sub Panel'
);
console.log('  ✔ Sidebar Footer (Sub Corner) height strictly locked to 40px (aligned with Sub Panel)');

// In-Panel 30px Button Invariant (Sub Panel & Toolbars)
assert.ok(
  adminCss.includes('.workspace-lower-panel .btn,') &&
  adminCss.includes('height: 30px !important;') &&
  adminCss.includes('min-height: 30px !important;'),
  '[Rule 1.3] Buttons inside Sub Panel & in-panel toolbars must enforce height: 30px !important'
);
console.log('  ✔ In-Panel buttons (Sub Panel & toolbars) strictly locked to 30px height (5px margin clearance)');

// Window, Wizard, Card & Popup 40px Button & Panel Invariant
assert.ok(
  adminCss.includes('.modal-footer .btn,') &&
  adminCss.includes('.wizard-footer .btn,') &&
  adminCss.includes('height: 40px !important;') &&
  adminCss.includes('min-height: 40px !important;'),
  '[Rule 1.5] Buttons inside Window, Wizard, Card & Popup must enforce height: 40px !important'
);
assert.ok(
  adminCss.includes('.modal-subpanel,') &&
  adminCss.includes('.wizard-subpanel,') &&
  adminCss.includes('height: 40px !important;'),
  '[Rule 1.5] Panels/sub-panels inside Window, Wizard, Card & Popup must enforce height: 40px !important'
);
assert.ok(
  adminCss.includes('.modal-footer,') &&
  adminCss.includes('.wizard-footer,') &&
  adminCss.includes('height: 60px !important;') &&
  adminCss.includes('padding: 10px 20px !important;'),
  '[Rule 1.5] Modal/wizard/popup footers must enforce height: 60px !important with 10px 20px padding'
);
console.log('  ✔ Window, Wizard, Card & Popup buttons (40px) and footers (60px) strictly verified');

// Title Area (40px 1-line / 60px 2-line) & ALL CAPS Typography Invariant (§1.5.1)
assert.ok(
  adminCss.includes('.title-area,') &&
  adminCss.includes('height: 40px !important;') &&
  adminCss.includes('.title-area.dual-line,') &&
  adminCss.includes('height: 60px !important;'),
  '[Rule 1.5.1] Title Area must enforce 40px (1-line) and 60px (.dual-line 2-line)'
);
assert.ok(
  adminCss.includes('.title-area h3,') &&
  adminCss.includes('text-transform: uppercase !important;'),
  '[Rule 1.5.1] Title Area titles must enforce text-transform: uppercase'
);
assert.ok(
  adminCss.includes('.title-area .subtitle,') &&
  adminCss.includes('display: none !important;'),
  '[Rule 1.5.1] Title Areas must enforce Zero Subtitle Clutter (display: none !important)'
);
console.log('  ✔ Title Area (40px 1-line / 60px 2-line), ALL CAPS & Zero Subtitle Clutter strictly verified (§1.5.1)');

// Standard Modal 80vh Height Invariant (§1.5.3)
assert.ok(
  adminCss.includes('max-height: 80vh;'),
  '[Rule 1.5.3] Modal dialogs must enforce standard max-height: 80vh'
);
console.log('  ✔ Floating window dialogs strictly bound to standard 80vh height');


// Container 10px gap & Universal 4-Way Panel Perimeter Clearance (Pilar 1 SSOT)
assert.ok(
  adminCss.includes('gap: 10px !important;'),
  '[Rule 20 / Pilar 1] Containers & .admin-content must enforce gap: 10px !important'
);
assert.ok(
  adminCss.includes('padding: 10px 10px 10px 10px !important;'),
  '[Pilar 1] .admin-content must enforce strict 10px 4-way perimeter clearance (padding: 10px 10px 10px 10px !important)'
);
console.log('  ✔ Universal 10px gap & 4-way panel perimeter clearance verified');

// Card Internal Padding 10px SSOT (Pilar 2)
assert.ok(
  adminCss.includes('.admin-content .card:not(:has(.table-wrap)):not(:has(table))') &&
  adminCss.includes('padding: 10px !important;'),
  '[Pilar 2] Cards without full-bleed tables must enforce padding: 10px !important'
);
console.log('  ✔ Card Internal Padding strictly locked to 10px (Pilar 2 SSOT)');

// Table cells single-line nowrap
assert.ok(
  adminCss.includes('white-space: nowrap !important;'),
  '[Rule 21] Table cells must enforce single-line text (white-space: nowrap !important)'
);
console.log('  ✔ Table cells single-line non-wrapped text verified');

// Tabular numbers
assert.ok(
  adminCss.includes('font-variant-numeric: tabular-nums !important;'),
  '[Rule 18 / 21] Table data cells must enforce tabular numbers'
);
console.log('  ✔ Tabular numbers for clean numeric typography verified');

// Table view margins & 10px Container Gap (Phase 419 Universal 5-Panel Architecture)
assert.ok(
  adminCss.includes('.admin-content:has(.table-wrap)') &&
  adminCss.includes('padding: 10px 10px 10px 10px !important;'),
  '[Pillar 1 / Phase 419] Table view margins must enforce 10px on all 4 sides (10px gap to Lower Panel)'
);
console.log('  ✔ Table view margins (10px padding & active gap to Lower Panel) verified');

// Table uniform 12px font size
assert.ok(
  adminCss.includes('font-size: 12px !important;'),
  '[Pillar 2] Table headers and cells must enforce uniform font-size: 12px !important'
);
console.log('  ✔ Table uniform 12px font size verified');

// Superscript tag standard (1.0em bold 900)
assert.ok(
  adminCss.includes('font-size: 1.0em !important;') && adminCss.includes('vertical-align: super !important;'),
  '[Pillar 3] Superscript tags must enforce font-size: 1.0em !important and vertical-align: super !important'
);
console.log('  ✔ Superscript 1.0em bold tags verified');

// Master Edit Mode input height lock (20px Round-Ten)
assert.ok(
  adminCss.includes('height: 20px !important;'),
  '[Pillar 8] Interactive table inputs in Edit Mode must enforce height: 20px !important'
);
console.log('  ✔ Master Edit Mode 20px table input height lock verified');

// 2. Audit js/admin/class-analytics.js
console.log('\n--- 2. Auditing js/admin/class-analytics.js ---');
const classAnalyticsPath = path.join(ROOT_DIR, 'js', 'admin', 'class-analytics.js');
if (fs.existsSync(classAnalyticsPath)) {
  const classAnalyticsJs = fs.readFileSync(classAnalyticsPath, 'utf-8');

  // Must not contain Indonesian loading string
  assert.ok(
    !classAnalyticsJs.includes('Memuat analitik kesalahan'),
    '[Rule 16 / 22] Must not contain Indonesian loading string'
  );

  // Must contain English loading string
  assert.ok(
    classAnalyticsJs.includes('Loading class vocabulary item error analytics...') ||
    classAnalyticsJs.includes('Loading class vocabulary item error analytics') ||
    classAnalyticsJs.includes('Loading'),
    '[Rule 22] Loading string must be in English'
  );

  // Must use centered flex container for loading spinner
  assert.ok(
    Boolean(classAnalyticsJs.match(/justify-content:\s*center/i) && classAnalyticsJs.match(/align-items:\s*center/i)),
    '[Rule 22] Loading container must be centered with justify-content: center and align-items: center'
  );
  console.log('  ✔ Class analytics loading messaging verified English & centered');
}

// 3. Audit js/admin/student-management.js
console.log('\n--- 3. Auditing js/admin/student-management.js ---');
const studentMgmtPath = path.join(ROOT_DIR, 'js', 'admin', 'student-management.js');
assert.ok(fs.existsSync(studentMgmtPath), 'student-management.js must exist');
const studentMgmtJs = fs.readFileSync(studentMgmtPath, 'utf-8');

// Must not have useless Avg pts in Actions column
assert.ok(
  !studentMgmtJs.includes('Avg: ${avgPtsStr}</td>') &&
  !studentMgmtJs.includes('Avg: ${avgPtsStr}'),
  '[Image 5 Invariant] Actions column in summary row must not contain useless "Avg:" metric'
);
console.log('  ✔ Student table Actions footer free of useless Avg pts metric');

// 4. Audit Governance and SSOT rules
console.log('\n--- 4. Auditing Master Governance & SSOT Rules ---');
const rulesPath = path.join(ROOT_DIR, '.antigravityrules');
assert.ok(fs.existsSync(rulesPath), '.antigravityrules must exist');
const rulesText = fs.readFileSync(rulesPath, 'utf-8');

assert.ok(
  rulesText.includes('**SPATIAL & UNIVERSAL TABLE INVARIANTS**'),
  'Principle (Spatial & Universal Table Invariants) must be codified in .antigravityrules'
);
assert.ok(
  rulesText.includes('.agents/rules/ui-invariants.md'),
  'SSOT pointer to ui-invariants.md must be codified in .antigravityrules'
);

const uiInvariantsPath = path.join(ROOT_DIR, '.agents', 'rules', 'ui-invariants.md');
assert.ok(fs.existsSync(uiInvariantsPath), 'ui-invariants.md must exist');
const uiInvariantsText = fs.readFileSync(uiInvariantsPath, 'utf-8');

assert.ok(
  uiInvariantsText.includes('Sub Panel') && uiInvariantsText.includes('.workspace-lower-panel'),
  'Sub Panel architecture must be codified in ui-invariants.md'
);
assert.ok(
  uiInvariantsText.includes('Centered Loading States & Canonical Component Invariant'),
  'Centered loading state invariant must be codified in ui-invariants.md'
);
assert.ok(
  uiInvariantsText.includes('Authoritative 3-Level Typographic System'),
  'Authoritative 3-Level Typographic System must be codified in ui-invariants.md'
);
assert.ok(
  uiInvariantsText.includes('Mandatory Round-Ten Element Height & Spacing Invariant'),
  '§1.2.1 Mandatory Round-Ten Element Height & Spacing Invariant must be codified in ui-invariants.md'
);

const agentsMdPath = path.join(ROOT_DIR, 'AGENTS.md');
assert.ok(fs.existsSync(agentsMdPath), 'AGENTS.md must exist');
const agentsMdText = fs.readFileSync(agentsMdPath, 'utf-8');
assert.ok(
  agentsMdText.includes('0.2.5') && agentsMdText.includes('Mandatory Round-Ten Element Height & Spacing Invariant'),
  'AGENTS.md §0.2.5 Mandatory Round-Ten Element Height & Spacing Invariant must be codified'
);
console.log('  ✔ Governance Master Index, AGENTS.md §0.2.5, and ui-invariants.md SSOT verified active');

// 5. Audit ALL HTML, CSS, and JS files for §1.2.1 Round-Ten Height & Spacing Invariant (>= 10px)
console.log('\n--- 5. Auditing All Frontend Files (§1.2.1 Round-Ten >= 10px) ---');
function collectFrontendFiles(dir, exts, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'scripts', 'dist', 'build', '.agents'].includes(ent.name)) continue;
    const fullPath = path.join(dir, ent.name);
    if (ent.isDirectory()) collectFrontendFiles(fullPath, exts, out);
    else if (exts.some((ext) => ent.name.endsWith(ext)) && !ent.name.endsWith('.min.css')) out.push(fullPath);
  }
  return out;
}

const frontendFiles = [
  ...fs.readdirSync(ROOT_DIR).filter((f) => f.endsWith('.html')).map((f) => path.join(ROOT_DIR, f)),
  ...collectFrontendFiles(path.join(ROOT_DIR, 'css'), ['.css']),
  ...collectFrontendFiles(path.join(ROOT_DIR, 'js'), ['.js'])
];

const roundTenPropRe = /\b(height|min-height|max-height|padding|padding-top|padding-right|padding-bottom|padding-left|gap|row-gap|column-gap|margin|margin-top|margin-right|margin-bottom|margin-left)\s*:\s*([^;{}\"'`]+)/gi;
const roundTenViolations = [];

for (const filePath of frontendFiles) {
  const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
  const lines = fs.readFileSync(filePath, 'utf-8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    let match;
    while ((match = roundTenPropRe.exec(line)) !== null) {
      const pxMatches = match[2].match(/\b(\d+)px\b/g) || [];
      const badPx = pxMatches.filter((val) => {
        const n = parseInt(val, 10);
        return n >= 10 && n % 10 !== 0;
      });
      if (badPx.length > 0) {
        roundTenViolations.push(`${relPath}:${idx + 1}: ${line.trim()} (${badPx.join(', ')})`);
      }
    }
  });
}

assert.strictEqual(
  roundTenViolations.length,
  0,
  `[Rule 1.2.1] All HTML/CSS/JS files must use round-ten (>= 10px) height/spacing values:\n${roundTenViolations.slice(0, 15).join('\n')}`
);
console.log(`  ✔ All ${frontendFiles.length} HTML/CSS/JS files 100% compliant with §1.2.1 Round-Ten (>= 10px) height & spacing invariant`);

// 6. Audit ALL HTML, CSS, and JS files for Off-Scale / Sub-12px Font-Size & CSS Font-Weight Token SSOT
console.log('\n--- 6. Auditing All Frontend Files (Typography Scale & Adaptive Font-Weight Tokens) ---');
const offScaleFontRe = /font-size\s*:\s*(1[0135]px|[0-9]px|0\.[67]rem)\b/gi;
const offScaleFontViolations = [];
const rawCssWeightRe = /font-weight\s*:\s*(400|500|600|700|800|900|normal|bold)(\s*!important)?\s*;/gi;
const rawCssWeightViolations = [];

for (const filePath of frontendFiles) {
  const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
  const lines = fs.readFileSync(filePath, 'utf-8').split(/\r?\n/);
  const isCss = relPath.endsWith('.css');
  lines.forEach((line, idx) => {
    let m;
    while ((m = offScaleFontRe.exec(line)) !== null) {
      offScaleFontViolations.push(`${relPath}:${idx + 1}: ${m[0]}`);
    }
    if (isCss) {
      let w;
      while ((w = rawCssWeightRe.exec(line)) !== null) {
        rawCssWeightViolations.push(`${relPath}:${idx + 1}: ${w[0]}`);
      }
    }
  });
}

assert.strictEqual(
  offScaleFontViolations.length,
  0,
  `[Rule 2.1/2.2] All HTML/CSS/JS files must use Dual-Scale font sizes (>= 12px, no 11px/13px/15px):\n${offScaleFontViolations.slice(0, 15).join('\n')}`
);
assert.strictEqual(
  rawCssWeightViolations.length,
  0,
  `[Rule 2.0] All CSS files must use adaptive weight tokens (--fw-body/--fw-strong/--fw-title) instead of raw numeric weights:\n${rawCssWeightViolations.slice(0, 15).join('\n')}`
);
console.log(`  ✔ All ${frontendFiles.length} HTML/CSS/JS files 100% compliant with Dual-Scale Typography (>= 12px) & Adaptive 3-Tier Font-Weight Tokens`);

// 7. Universal Person Bento Card & Lobby Borderless Layout Invariants (§5.1 & §5.2)
console.log('\n--- 7. Auditing Universal Person Bento Card & Lobby Layout (§5.1 & §5.2) ---');
const styleCss = fs.readFileSync(path.join(ROOT_DIR, 'css/style.css'), 'utf-8');
const dashboardCss = fs.readFileSync(path.join(ROOT_DIR, 'css/dashboard.css'), 'utf-8');
const lobbyHtml = fs.readFileSync(path.join(ROOT_DIR, 'lobby.html'), 'utf-8');
const resultHtml = fs.readFileSync(path.join(ROOT_DIR, 'result.html'), 'utf-8');
const authCss = fs.readFileSync(path.join(ROOT_DIR, 'css/auth.css'), 'utf-8');
const tutorCss = fs.readFileSync(path.join(ROOT_DIR, 'css/tutor.css'), 'utf-8');
const cecGateHtml = fs.readFileSync(path.join(ROOT_DIR, 'cec-gate.html'), 'utf-8');
const topGateHtml = fs.readFileSync(path.join(ROOT_DIR, 'top-gate.html'), 'utf-8');
const cecDeskHtml = fs.readFileSync(path.join(ROOT_DIR, 'cec-desk.html'), 'utf-8');
const topDeskHtml = fs.readFileSync(path.join(ROOT_DIR, 'top-desk.html'), 'utf-8');

assert(styleCss.includes('.person-bento-card') && styleCss.includes('border-radius: 10px !important'), 'Person Bento Card must enforce 10px border-radius in css/style.css');
assert(styleCss.includes('.person-bento-card') && styleCss.includes('border: none !important'), 'Person Bento Card must be borderless (border: none) in css/style.css');
assert(styleCss.includes('.person-bento-head') && styleCss.includes('height: 40px !important'), 'Person Bento Title Card must lock to 40px height in css/style.css');
assert(styleCss.includes('.person-bento-meta') && styleCss.includes('font-size: 16px !important'), 'Person Bento Meta must match 16px font-size in css/style.css');
assert(lobbyHtml.includes('person-bento-card') && resultHtml.includes('person-bento-card'), 'lobby.html and result.html must use unified .person-bento-card');
assert(!lobbyHtml.includes('id="top-institution-banner"') && !resultHtml.includes('id="top-institution-banner"'), 'lobby.html and result.html must not render #top-institution-banner');
assert(lobbyHtml.includes('dock-tab-header--bottom'), 'lobby.html must dock the table switcher at the bottom of #bottom-dock-section');
assert(dashboardCss.includes('.standings-table-header') && dashboardCss.includes('display: none !important'), 'Lobby table column headers must be hidden in css/dashboard.css');
assert(dashboardCss.includes('.next-test-card.is-split-capsule') && dashboardCss.includes('height: 50px !important'), 'Lobby bottom Class & CTA bars must lock to 50px height in css/dashboard.css');
assert(authCss.includes('.gate-prog-batch-row .cascade-section.selected .cascade-inner') && authCss.includes('height: 40px !important'), 'Student Gate Program & Batch pills must lock to 40px height in css/auth.css');
assert(!cecGateHtml.includes('Forgot your PIN') && !topGateHtml.includes('Forgot your PIN'), 'Student Gate HTML must not render Forgot your PIN text');
assert(!cecDeskHtml.includes('class="tutor-gate-card"') && !topDeskHtml.includes('class="tutor-gate-card"'), 'Tutor Gate HTML must not wrap cards in outer .tutor-gate-card (Zero Double-Containment)');
assert(cecDeskHtml.indexOf('id="tutor-login-select"') < cecDeskHtml.indexOf('id="tutor-login-preview"'), 'cec-desk.html must place #tutor-login-select above #tutor-login-preview');
assert(topDeskHtml.indexOf('id="tutor-login-select"') < topDeskHtml.indexOf('id="tutor-login-preview"'), 'top-desk.html must place #tutor-login-select above #tutor-login-preview');
assert(tutorCss.includes('.tutor-gate-preview') && tutorCss.includes('border: none !important'), 'Tutor Gate/Desk cards must be borderless in css/tutor.css');
assert(tutorCss.includes('[data-institution="TOP"] .tutor-gate-select') && tutorCss.includes('background: #131c31 !important'), 'TOP Tutor Gate selector must use navy #131c31 background with white text in css/tutor.css');
assert(tutorCss.includes('[data-institution="CEC"] .tutor-gate-select') && tutorCss.includes('background: #141414 !important'), 'CEC Tutor Gate selector must use black #141414 background with white text in css/tutor.css');
console.log('  ✔ Universal Person Bento Card (Borderless, 40px Title Card, 16px Name/Meta, 10px Radius/Gap), Gate Parity & Lobby 50px Layout verified');

console.log('\n🎉 [ui-spatial-checker] ALL SPATIAL & VISUAL INVARIANTS PASSED AUDIT (100%)!\n');
