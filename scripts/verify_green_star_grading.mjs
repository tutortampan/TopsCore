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
const validStarHex = TOPSCORE_COLORS.STAR.toLowerCase().startsWith('#c084fc') || TOPSCORE_COLORS.STAR.toLowerCase().startsWith('#ff2d87') || TOPSCORE_COLORS.STAR.toLowerCase().startsWith('#00c000');
assert(validStarHex, `TOPSCORE_COLORS.STAR has valid color token: ${TOPSCORE_COLORS.STAR}`);
assert(TOPSCORE_COLORS.A.toLowerCase().startsWith('#00c000'), "TOPSCORE_COLORS.A is #00c000ff");
assert(TOPSCORE_COLORS.B.toLowerCase().startsWith('#70e000'), "TOPSCORE_COLORS.B is #70e000ff (Exact Midpoint Lime)");
assert(TOPSCORE_COLORS.C === '#FFFF00', "TOPSCORE_COLORS.C is #FFFF00 (Pure Yellow)");
assert(TOPSCORE_COLORS.D === '#FF8000', "TOPSCORE_COLORS.D is #FF8000 (Exact Midpoint Orange)");
assert(TOPSCORE_COLORS.E === '#FF0000', "TOPSCORE_COLORS.E is #FF0000 (Pure Red)");

assert(TOPSCORE_COLORS.CORRECT.toLowerCase().startsWith('#00c000'), "TOPSCORE_COLORS.CORRECT is #00c000ff");
assert(TOPSCORE_COLORS.PARTIAL === '#FFFF00', "TOPSCORE_COLORS.PARTIAL is #FFFF00");
assert(TOPSCORE_COLORS.INCORRECT === '#FF0000', "TOPSCORE_COLORS.INCORRECT is #FF0000");

assert(TOPSCORE_COLORS.TEXT_STAR === '#0F172A', "TOPSCORE_COLORS.TEXT_STAR is #0F172A (Universal Dark Text)");
assert(TOPSCORE_COLORS.TEXT_DARK === '#0F172A', "TOPSCORE_COLORS.TEXT_DARK is #0F172A");

assert(GRADE_PALETTE['★']?.color === TOPSCORE_COLORS.STAR, "GRADE_PALETTE['★'].color matches TOPSCORE_COLORS.STAR");
assert(GRADE_PALETTE.A?.color?.toLowerCase().startsWith('#00c000'), "GRADE_PALETTE.A.color is #00c000ff");
assert(GRADE_PALETTE.B?.color?.toLowerCase().startsWith('#70e000'), "GRADE_PALETTE.B.color is #70e000ff");
assert(GRADE_PALETTE.C?.color === '#FFFF00', "GRADE_PALETTE.C.color is #FFFF00");
assert(GRADE_PALETTE.D?.color === '#FF8000', "GRADE_PALETTE.D.color is #FF8000");
assert(GRADE_PALETTE.E?.color === '#FF0000', "GRADE_PALETTE.E.color is #FF0000");

assert(getGradeColor('★') === TOPSCORE_COLORS.STAR, "getGradeColor('★') returns TOPSCORE_COLORS.STAR");
assert(getGradeColor('A').toLowerCase().startsWith('#00c000'), "getGradeColor('A') returns #00c000ff");
assert(getGradeColor('B').toLowerCase().startsWith('#70e000'), "getGradeColor('B') returns #70e000ff");
assert(getGradeColor('C') === '#FFFF00', "getGradeColor('C') returns #FFFF00");
assert(getGradeColor('D') === '#FF8000', "getGradeColor('D') returns #FF8000");
assert(getGradeColor('E') === '#FF0000', "getGradeColor('E') returns #FF0000");

assert(getEvaluationColor('correct').toLowerCase().startsWith('#00c000'), "getEvaluationColor('correct') returns #00c000ff");
assert(getEvaluationColor('minor_spelling_error') === '#FFFF00', "getEvaluationColor('minor_spelling_error') returns #FFFF00");
assert(getEvaluationColor('partial') === '#FFFF00', "getEvaluationColor('partial') returns #FFFF00");
assert(getEvaluationColor('incorrect') === '#FF0000', "getEvaluationColor('incorrect') returns #FF0000");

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
assert(agentsMd.includes('#00c000ff'), "AGENTS.md has Pure Green #00c000ff for Star");
assert(agentsMd.includes('**Good (Passing Standard)**') && agentsMd.includes('`#FFFF00`'), "AGENTS.md codifies Yellow #FFFF00 for C Good (Passing Standard)");

const antigravityRules = fs.readFileSync('.antigravityrules', 'utf-8');
assert(antigravityRules.includes('SINGLE SOURCE OF TRUTH COLORING'), ".antigravityrules enforces Rule 11 (Single Source of Truth Coloring)");

// 3. Check CSS & JS Client files for Star tier color tokens
console.log('\n[3] Checking CSS & JS Client Files for Grading Consistency:');

const styleCss = fs.readFileSync('css/style.css', 'utf-8');
assert(styleCss.includes('--grade-star: #a855f7;') || styleCss.includes('--grade-star: #c084fc;') || styleCss.includes('--grade-star: #ff2d87;') || styleCss.includes('--grade-star: #00c000ff;'), "css/style.css defines --grade-star");
assert(styleCss.includes('--grade-a: #00c000ff;'), "css/style.css defines --grade-a: #00c000ff");
assert(styleCss.includes('--eval-correct: var(--grade-a);') || styleCss.includes('--eval-correct: #00c000ff;'), "css/style.css defines --eval-correct");
assert(styleCss.includes('--eval-partial: var(--grade-c);') || styleCss.includes('--eval-partial: #ffff00;'), "css/style.css defines --eval-partial");

const adminCss = fs.readFileSync('css/admin.css', 'utf-8');
assert(adminCss.includes('var(--grade-star)'), "css/admin.css references var(--grade-star)");
assert(adminCss.includes('var(--grade-a)'), "css/admin.css references var(--grade-a)");

const resultJs = fs.readFileSync('js/result.js', 'utf-8');
assert(resultJs.includes('TOPSCORE_COLORS.CORRECT'), "js/result.js uses TOPSCORE_COLORS.CORRECT");
assert(resultJs.includes('TOPSCORE_COLORS.PARTIAL'), "js/result.js uses TOPSCORE_COLORS.PARTIAL");
assert(resultJs.includes('getGradeColorByScore(pct,'), "js/result.js sets dynamic points color via getGradeColorByScore");

console.log('\n======================================================');
if (failed) {
  console.error('❌ ONE OR MORE VERIFICATIONS FAILED');
  process.exit(1);
} else {
  console.log('✅ ALL VERIFICATIONS PASSED SUCCESSFULLY!');
  process.exit(0);
}
