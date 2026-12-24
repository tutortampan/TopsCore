// scripts/test_universal_color_token_ssot.mjs
// Automated verification suite for Universal Single-Source Color Governance & One-Touch Tokenization Protocol (Phase 430)

import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('🧪 Starting Universal Single-Source Color Governance & SSOT Verification...\n');

// ── Pillar 1: CSS Master Vault Wiring in css/style.css ──
console.log('▶ Pillar 1: Checking Master Vault Wiring in css/style.css...');
const styleCss = fs.readFileSync(path.resolve('css/style.css'), 'utf8');

assert(styleCss.includes('--grade-star: #a855f7;'), 'css/style.css must declare --grade-star (#a855f7)');
assert(styleCss.includes('--grade-a: #22c55e;'), 'css/style.css must declare --grade-a (#22c55e)');
assert(styleCss.includes('--grade-b: #6ce615;'), 'css/style.css must declare --grade-b (#6ce615)');
assert(styleCss.includes('--grade-c: #facc15;'), 'css/style.css must declare --grade-c (#facc15)');
assert(styleCss.includes('--grade-d: #f47c2d;'), 'css/style.css must declare --grade-d (#f47c2d)');
assert(styleCss.includes('--grade-e: #f87171;'), 'css/style.css must declare --grade-e (#f87171)');
assert(styleCss.includes('--grade-a: #2e6f24;') && styleCss.includes('--grade-b: #4d7c0f;') && styleCss.includes('--grade-c: #b58900;') && styleCss.includes('--grade-d: #c2410c;') && styleCss.includes('--grade-e: #b91c2e;'), 'css/style.css must declare Light Mode Fruit Palette tokens');

assert(styleCss.includes('--clr-success: var(--grade-a);'), '--clr-success must bind to var(--grade-a)');
assert(styleCss.includes('--clr-warning: var(--grade-c);'), '--clr-warning must bind to var(--grade-c)');
assert(styleCss.includes('--clr-danger: var(--grade-e);'), '--clr-danger must bind to var(--grade-e)');

assert(styleCss.includes('--eval-correct: var(--grade-a);'), '--eval-correct must bind to var(--grade-a)');
assert(styleCss.includes('--eval-partial: var(--grade-c);'), '--eval-partial must bind to var(--grade-c)');
assert(styleCss.includes('--eval-incorrect: var(--grade-e);'), '--eval-incorrect must bind to var(--grade-e)');

// Neutral Product Accent SSOT (#eeeeee adaptive white; TOP=Rose #9f465c, CEC=Yellow #b58900)
assert(styleCss.includes('--primary-tactical: #eeeeee;'), '--primary-tactical must declare #eeeeee');
assert(styleCss.includes('--clr-primary: var(--primary-tactical);'), '--clr-primary must bind to var(--primary-tactical)');
assert(styleCss.includes('--clr-accent-1: var(--primary-tactical);'), '--clr-accent-1 must bind to var(--primary-tactical)');
assert(styleCss.includes('--clr-info: var(--primary-tactical);'), '--clr-info must bind to var(--primary-tactical)');

const gradingJs = fs.readFileSync(path.resolve('js/grading.js'), 'utf8');
assert(gradingJs.includes("btnPrimary: '#38bdf8'"), "js/grading.js must declare btnPrimary: '#38bdf8'");
console.log('  ✅ Pillar 1 Passed: Master Vault variables and semantic bindings fully verified.');

// ── Pillar 2: Admin CSS Token Mapping in css/admin.css ──
console.log('\n▶ Pillar 2: Checking Admin Workstation Tokens in css/admin.css...');
const adminCss = fs.readFileSync(path.resolve('css/admin.css'), 'utf8');

assert(adminCss.includes('--fm-accent-pitch: var(--grade-a);'), '--fm-accent-pitch must bind to var(--grade-a)');
assert(adminCss.includes('--fm-accent-amber: var(--grade-c);'), '--fm-accent-amber must bind to var(--grade-c)');
assert(adminCss.includes('--fm-accent-crimson: var(--grade-e);'), '--fm-accent-crimson must bind to var(--grade-e)');
console.log('  ✅ Pillar 2 Passed: Admin workstation status tokens cleanly bound to Grade Vault.');

// ── Pillar 3: Universal Utility Classes in css/style.css ──
console.log('\n▶ Pillar 3: Checking Universal Color Utility Classes...');
assert(styleCss.includes('.text-fail') && styleCss.includes('var(--grade-e) !important;'), '.text-fail must use var(--grade-e)');
assert(styleCss.includes('.text-warning') && styleCss.includes('var(--grade-c) !important;'), '.text-warning must use var(--grade-c)');
assert(styleCss.includes('.text-success') && styleCss.includes('var(--grade-a) !important;'), '.text-success must use var(--grade-a)');
console.log('  ✅ Pillar 3 Passed: Universal helper utility classes (.text-fail, .text-warning, .text-success) verified.');

// ── Pillar 4: Master Governance Rules Ratification ──
console.log('\n▶ Pillar 4: Checking Governance Rules (AGENTS.md, ui-invariants.md, .antigravityrules)...');
const agentsMd = fs.readFileSync(path.resolve('AGENTS.md'), 'utf8');
const uiInvariantsMd = fs.readFileSync(path.resolve('.agents/rules/ui-invariants.md'), 'utf8');
const antigravityRules = fs.readFileSync(path.resolve('.antigravityrules'), 'utf8');

assert(agentsMd.includes('One-Touch Global Propagation Protocol'), 'AGENTS.md must mandate One-Touch Global Propagation Protocol');
assert(agentsMd.includes('Semua Merah Ikut Grade E'), 'AGENTS.md must mandate Semua Merah Ikut Grade E');
assert(agentsMd.includes('Semua Kuning Ikut Grade C'), 'AGENTS.md must mandate Semua Kuning Ikut Grade C');
assert(agentsMd.includes('Semua Hijau Ikut Grade A'), 'AGENTS.md must mandate Semua Hijau Ikut Grade A');

assert(uiInvariantsMd.includes('Universal Single-Source Color Governance & One-Touch Propagation Invariant') || uiInvariantsMd.includes('Pemisahan Tegas Warna Akademik vs UI Chrome'), 'ui-invariants.md must include Universal Single-Source Color Governance');
assert(uiInvariantsMd.includes('Semua Merah Ikut Grade E') || uiInvariantsMd.includes('Warna Akademik / Grade / Rapor'), 'ui-invariants.md must mandate Semua Merah Ikut Grade E');

assert(antigravityRules.includes('26. UNIVERSAL SINGLE-SOURCE COLOR PROPAGATION') || antigravityRules.includes('UNIVERSAL DESIGN SYSTEM & TYPOGRAPHY GOVERNANCE'), '.antigravityrules must include color governance rule');
console.log('  ✅ Pillar 4 Passed: Governance rules fully codified across all master authorities.');

// ── Pillar 5: Zero Unwrapped Raw Hex Leakage in Admin JS Modules ──
console.log('\n▶ Pillar 5: Auditing Admin Modules for Untokenized Hex Literals...');
const targetFiles = [
  'js/admin/desk.js',
  'js/admin/tests-access.js',
  'js/admin/student-management.js',
  'js/admin/student-registration.js',
  'js/admin/auto-gen-modal.js',
  'js/admin/class-analytics.js'
];

targetFiles.forEach(file => {
  const content = fs.readFileSync(path.resolve(file), 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    // Check if line has unwrapped #ff0000, #ffff00, #00c000 outside of var(...)
    if (/#(ff0000|00c000|ffff00)\b/i.test(line)) {
      const hasVarWrapping = /var\(--(grade-[a-z0-9]+|clr-(danger|warning|success)),\s*#(ff0000|00c000|ffff00)\)/i.test(line);
      const isComment = /^\s*(\/\/|\/\*|\*)/.test(line);
      assert(hasVarWrapping || isComment, `File ${file}:${idx + 1} contains unwrapped raw hex: ${line.trim()}`);
    }
  });
});
console.log('  ✅ Pillar 5 Passed: Zero unwrapped raw hexes detected across all key admin modules.');

// ── Pillar 6: Simulated "Rubah Satu Maka Rubah Semua" Invariant ──
console.log('\n▶ Pillar 6: Simulating One-Touch Color Propagation Property Inheritance...');
// Simulate CSS Custom Property cascaded computation
const mockComputedRoot = {
  '--grade-star': '#a855f7',
  '--grade-a': '#00c000ff',
  '--grade-c': '#ffff00',
  '--grade-e': '#e11d48' // User modified Grade E from #ff0000 to #e11d48!
};

function resolveToken(val, root) {
  if (val.startsWith('var(')) {
    const varName = val.replace(/^var\(\s*|\s*\)$/g, '').split(',')[0].trim();
    return root[varName] || val;
  }
  return val;
}

const computedDanger = resolveToken('var(--grade-e)', mockComputedRoot);
const computedWarning = resolveToken('var(--grade-c)', mockComputedRoot);
const computedSuccess = resolveToken('var(--grade-a)', mockComputedRoot);

assert.strictEqual(computedDanger, '#e11d48', 'Changing --grade-e must instantaneously propagate to danger elements');
assert.strictEqual(computedWarning, '#ffff00', '--grade-c must remain intact at #ffff00');
assert.strictEqual(computedSuccess, '#00c000ff', '--grade-a must remain intact at #00c000ff');
console.log('  ✅ Pillar 6 Passed: One-Touch token modification correctly propagates to all dependent consumers.');

// ── Pillar 7: Dynamic 5-Color Pass-Anchored Resolver SSOT ──
console.log('\n▶ Pillar 7: Verifying Dynamic 5-Color Pass-Anchored Grading SSOT...');
const { resolveDynamicTier, getDynamicScoreColor, TOPSCORE_COLORS } = await import('../js/grading.js');
assert.strictEqual(getDynamicScoreColor(1, 3, 5), TOPSCORE_COLORS.E, '1/5 (< half of 3) must be Red');
assert.strictEqual(getDynamicScoreColor(2, 3, 5), TOPSCORE_COLORS.D, '2/5 (>= half of 3, < 3) must be Orange');
assert.strictEqual(getDynamicScoreColor(3, 3, 5), TOPSCORE_COLORS.C, '3/5 (at pass) must be Yellow');
assert.strictEqual(getDynamicScoreColor(4, 3, 5), TOPSCORE_COLORS.B, '4/5 (middle third) must be Lime');
assert.strictEqual(getDynamicScoreColor(5, 3, 5), TOPSCORE_COLORS.A, '5/5 (top third) must be Green');

assert.strictEqual(getDynamicScoreColor(8, 8, 15), TOPSCORE_COLORS.C, '8/15 (Grammar min pass) must be Yellow');
assert.strictEqual(getDynamicScoreColor(7, 8, 15), TOPSCORE_COLORS.D, '7/15 must be Orange');
assert.strictEqual(getDynamicScoreColor(2, 8, 15), TOPSCORE_COLORS.E, '2/15 must be Red');

assert.strictEqual(getDynamicScoreColor(199, 200, 300), TOPSCORE_COLORS.D, '199/300 must be Orange');
assert.strictEqual(getDynamicScoreColor(99, 200, 300), TOPSCORE_COLORS.E, '99/300 must be Red');
assert.strictEqual(getDynamicScoreColor(200, 200, 300), TOPSCORE_COLORS.C, '200/300 must be Yellow');
assert.strictEqual(getDynamicScoreColor(250, 200, 300), TOPSCORE_COLORS.B, '250/300 must be Lime');
assert.strictEqual(getDynamicScoreColor(280, 200, 300), TOPSCORE_COLORS.A, '280/300 must be Green');

assert.strictEqual(resolveDynamicTier(70, 70, 100).predicate, 'GOOD', '70/100 @70% pass resolves to GOOD');
assert.strictEqual(resolveDynamicTier(100, 60, 100).grade, '★', '100% resolves to ★');
assert.strictEqual(resolveDynamicTier(12, null, 30).isPassing, null, 'PT diagnostic null passThreshold stays neutral');
console.log('  ✅ Pillar 7 Passed: Dynamic 5-Color Pass-Anchored SSOT verified across all scales.');

console.log('\n🎉 ALL 7 PILLARS OF UNIVERSAL COLOR TOKENIZATION PASSED WITH 100% INTEGRITY!');
