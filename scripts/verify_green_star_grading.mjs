import fs from 'fs';
import { calculateGrade, GRADE_PALETTE, TOPSCORE_COLORS, getGradeColor, getGradeColorByScore, getScoreColor, getGradeTheme, getAchievementStatus, getEvaluationColor, resolveDynamicTier, getDynamicScoreColor } from '../js/grading.js';

console.log('=== TEST SUITE: GREEN STAR & DYNAMIC 5-COLOR SSOT VERIFICATION ===\n');

let failed = false;

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    failed = true;
  } else {
    console.log(`✅ PASS: ${message}`);
  }
}

// 1. Check grading.js logic and tokens (Dynamic 5-Color SSOT @ default 60% pass)
console.log('[1] Checking js/grading.js and TOPSCORE_COLORS Master Vault:');
assert(calculateGrade(100) === '★', "calculateGrade(100) returns '★'");
assert(calculateGrade(105) === '★', "calculateGrade(105) returns '★'");
assert(calculateGrade(95) === 'A', "calculateGrade(95) returns 'A' (top 1/3 above 60%)");
assert(calculateGrade(85) === 'B', "calculateGrade(85) returns 'B' (middle 1/3 above 60%)");
assert(calculateGrade(75, { passThreshold: 70 }) === 'C', "calculateGrade(75, {passThreshold:70}) returns 'C'");
assert(calculateGrade(65) === 'C', "calculateGrade(65) returns 'C' (first 1/3 above 60% pass)");
assert(calculateGrade(45) === 'D', "calculateGrade(45) returns 'D' (upper half below 60% pass)");
assert(calculateGrade(20) === 'E', "calculateGrade(20) returns 'E' (lower half below 60% pass)");

// Dynamic raw score thresholds
assert(resolveDynamicTier(3, 3, 5).grade === 'C' && resolveDynamicTier(3, 3, 5).predicate === 'GOOD', "3/5 passes as Yellow C (GOOD)");
assert(resolveDynamicTier(2, 3, 5).grade === 'D' && resolveDynamicTier(2, 3, 5).predicate === 'ENOUGH', "2/5 is Orange D (ENOUGH)");
assert(resolveDynamicTier(1, 3, 5).grade === 'E' && resolveDynamicTier(1, 3, 5).predicate === 'LESS', "1/5 is Red E (LESS)");
assert(resolveDynamicTier(200, 200, 300).color === TOPSCORE_COLORS.C, "200/300 returns Yellow");
assert(resolveDynamicTier(250, 200, 300).color === TOPSCORE_COLORS.B, "250/300 returns Lime");
assert(resolveDynamicTier(280, 200, 300).color === TOPSCORE_COLORS.A, "280/300 returns Green");

// TOPSCORE_COLORS Master Vault verification
const validStarHex = TOPSCORE_COLORS.STAR.toLowerCase().startsWith('#22c55e') || TOPSCORE_COLORS.STAR.toLowerCase().startsWith('#c084fc') || TOPSCORE_COLORS.STAR.toLowerCase().startsWith('#ff2d87');
assert(validStarHex, `TOPSCORE_COLORS.STAR has valid color token: ${TOPSCORE_COLORS.STAR}`);
assert(TOPSCORE_COLORS.A.toLowerCase() === '#22c55e', "TOPSCORE_COLORS.A is #22c55e (Modern Editorial Green)");
assert(TOPSCORE_COLORS.B.toLowerCase() === '#6ce615', "TOPSCORE_COLORS.B is #6ce615 (Exact Midpoint A<->C)");
assert(TOPSCORE_COLORS.C.toLowerCase() === '#facc15', "TOPSCORE_COLORS.C is #facc15 (Modern Editorial Yellow)");
assert(TOPSCORE_COLORS.D.toLowerCase() === '#f47c2d', "TOPSCORE_COLORS.D is #f47c2d (Exact Midpoint C<->E)");
assert(TOPSCORE_COLORS.E.toLowerCase() === '#ef4444', "TOPSCORE_COLORS.E is #ef4444 (Modern Editorial Red)");

assert(TOPSCORE_COLORS.CORRECT.toLowerCase() === '#22c55e', "TOPSCORE_COLORS.CORRECT is #22c55e");
assert(TOPSCORE_COLORS.PARTIAL.toLowerCase() === '#facc15', "TOPSCORE_COLORS.PARTIAL is #facc15");
assert(TOPSCORE_COLORS.INCORRECT.toLowerCase() === '#ef4444', "TOPSCORE_COLORS.INCORRECT is #ef4444");

assert(TOPSCORE_COLORS.TEXT_STAR === '#0F172A', "TOPSCORE_COLORS.TEXT_STAR is #0F172A (Universal Dark Text)");
assert(TOPSCORE_COLORS.TEXT_DARK === '#0F172A', "TOPSCORE_COLORS.TEXT_DARK is #0F172A");

assert(GRADE_PALETTE['★']?.color === TOPSCORE_COLORS.STAR, "GRADE_PALETTE['★'].color matches TOPSCORE_COLORS.STAR");
assert(GRADE_PALETTE.A?.color?.toLowerCase() === '#22c55e', "GRADE_PALETTE.A.color is #22c55e");
assert(GRADE_PALETTE.B?.color?.toLowerCase() === '#6ce615', "GRADE_PALETTE.B.color is #6ce615");
assert(GRADE_PALETTE.C?.color?.toLowerCase() === '#facc15', "GRADE_PALETTE.C.color is #facc15");
assert(GRADE_PALETTE.D?.color?.toLowerCase() === '#f47c2d', "GRADE_PALETTE.D.color is #f47c2d");
assert(GRADE_PALETTE.E?.color?.toLowerCase() === '#ef4444', "GRADE_PALETTE.E.color is #ef4444");

assert(getGradeColor('★') === TOPSCORE_COLORS.STAR, "getGradeColor('★') returns TOPSCORE_COLORS.STAR");
assert(getGradeColor('A').toLowerCase() === '#22c55e', "getGradeColor('A') returns #22c55e");
assert(getGradeColor('B').toLowerCase() === '#6ce615', "getGradeColor('B') returns #6ce615");
assert(getGradeColor('C').toLowerCase() === '#facc15', "getGradeColor('C') returns #facc15");
assert(getGradeColor('D').toLowerCase() === '#f47c2d', "getGradeColor('D') returns #f47c2d");
assert(getGradeColor('E').toLowerCase() === '#ef4444', "getGradeColor('E') returns #ef4444");

assert(getEvaluationColor('correct').toLowerCase() === '#22c55e', "getEvaluationColor('correct') returns #22c55e");
assert(getEvaluationColor('minor_spelling_error').toLowerCase() === '#facc15', "getEvaluationColor('minor_spelling_error') returns #facc15");
assert(getEvaluationColor('partial').toLowerCase() === '#facc15', "getEvaluationColor('partial') returns #facc15");
assert(getEvaluationColor('incorrect').toLowerCase() === '#ef4444', "getEvaluationColor('incorrect') returns #ef4444");

assert(getAchievementStatus('★', 100, true) === 'PERFECT', "getAchievementStatus('★') returns PERFECT for student");
assert(getAchievementStatus('★', 100, false) === 'EXCELLENT', "getAchievementStatus('★') returns EXCELLENT for certificate");
assert(getAchievementStatus('A') === 'EXCELLENT', "getAchievementStatus('A') returns EXCELLENT");
assert(getAchievementStatus('B') === 'VERY GOOD', "getAchievementStatus('B') returns VERY GOOD");
assert(getAchievementStatus('C') === 'GOOD', "getAchievementStatus('C') returns GOOD");
assert(getAchievementStatus('D') === 'ENOUGH', "getAchievementStatus('D') returns ENOUGH");
assert(getAchievementStatus('E') === 'LESS', "getAchievementStatus('E') returns LESS");

// 2. Check Core Specifications and Guides
console.log('\n[2] Checking Core Documentation & Execution Contracts:');

const agentsMd = fs.readFileSync('AGENTS.md', 'utf-8');
assert(agentsMd.includes('Dynamic 5-Color Pass-Anchored SSOT') && agentsMd.includes('#22C55E') && agentsMd.includes('#0369A1'), "AGENTS.md defines Beverage Palette Grade A / Star tokens (DECISION-094)");
assert(agentsMd.includes('**Good (Passing Standard)**') && (agentsMd.includes('`#FACC15`') || agentsMd.includes('`#B58900`')), "AGENTS.md codifies Honey Grade C for Good (Passing Standard)");

const antigravityRules = fs.readFileSync('.antigravityrules', 'utf-8');
assert(antigravityRules.includes('UNIVERSAL DESIGN SYSTEM & TYPOGRAPHY GOVERNANCE') || antigravityRules.includes('SINGLE SOURCE OF TRUTH COLORING'), ".antigravityrules enforces centralized color governance");

// 3. Check CSS & JS Client files for Star tier color tokens
console.log('\n[3] Checking CSS & JS Client Files for Grading Consistency:');

const styleCss = fs.readFileSync('css/style.css', 'utf-8');
assert(styleCss.includes('--grade-star: #a855f7;') || styleCss.includes('--grade-star: #c084fc;') || styleCss.includes('--grade-star: #ff2d87;') || styleCss.includes('--grade-star: #00c000ff;'), "css/style.css defines --grade-star");
assert(styleCss.includes('--grade-a: #22c55e;'), "css/style.css defines --grade-a: #22c55e");
assert(styleCss.includes('--eval-correct: var(--grade-a);') || styleCss.includes('--eval-correct: #00c000ff;'), "css/style.css defines --eval-correct");
assert(styleCss.includes('--eval-partial: var(--grade-c);') || styleCss.includes('--eval-partial: #ffff00;'), "css/style.css defines --eval-partial");

const adminCss = fs.readFileSync('css/admin.css', 'utf-8');
assert(adminCss.includes('var(--grade-star)'), "css/admin.css references var(--grade-star)");
assert(adminCss.includes('var(--grade-a)'), "css/admin.css references var(--grade-a)");

const resultJs = fs.readFileSync('js/result.js', 'utf-8');
assert(resultJs.includes('TOPSCORE_COLORS.CORRECT') || resultJs.includes("cssVar('--grade-a', TOPSCORE_COLORS.A)"), "js/result.js binds correct grade color via --grade-a / TOPSCORE_COLORS");
assert(resultJs.includes('TOPSCORE_COLORS.PARTIAL') || resultJs.includes("cssVar('--grade-c', TOPSCORE_COLORS.C)"), "js/result.js binds partial grade color via --grade-c / TOPSCORE_COLORS");
assert(resultJs.includes('getGradeColorByScore(pct,'), "js/result.js sets dynamic points color via getGradeColorByScore");

console.log('\n======================================================');
if (failed) {
  console.error('❌ ONE OR MORE VERIFICATIONS FAILED');
  process.exit(1);
} else {
  console.log('✅ ALL VERIFICATIONS PASSED SUCCESSFULLY!');
  process.exit(0);
}
