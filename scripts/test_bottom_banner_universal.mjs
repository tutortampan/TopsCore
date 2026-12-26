import fs from 'fs';
import path from 'path';

console.log('=== TEST: UNIVERSAL BOTTOM BANNER "TopsCore by Mr. Top" ===\n');

const htmlPages = [
  'cec-gate.html',
  'top-gate.html',
  'room.html',
  'lobby.html',
  'test.html',
  'result.html'
];

let allPassed = true;

// 1. Audit HTML pages
htmlPages.forEach(page => {
  const content = fs.readFileSync(page, 'utf8');
  
  // Check that old string is completely eradicated
  const hasOldText = /Created by Mr\. Top|&copy;\s*2026|©\s*2026/i.test(content);
  if (hasOldText) {
    console.error(`❌ FAIL: ${page} still contains old banner text!`);
    allPassed = false;
  } else {
    console.log(`✅ PASS: ${page} does not contain old banner text.`);
  }

  // Check that new brand banner is present (either text span or white logo image)
  const hasBrand = /<span\s+class="banner-brand">TopsCore<\/span>/i.test(content);
  const hasAuthor = /<span\s+class="banner-author">by Mr\. Top<\/span>/i.test(content);
  const hasLogoImg = /<img[^>]+class="banner-logo-img"[^>]+alt="TopsCore"/i.test(content) || /<img[^>]+alt="TopsCore"[^>]+class="banner-logo-img"/i.test(content);
  const hasContainer = /(id="bottom-app-banner"|class="[^"]*topscore-locked-banner[^"]*")/i.test(content);

  if (((hasBrand && hasAuthor) || hasLogoImg) && hasContainer) {
    console.log(`✅ PASS: ${page} contains new banner ("TopsCore" logo/brand)`);
  } else {
    console.error(`❌ FAIL: ${page} missing new banner elements (brand: ${hasBrand}, author: ${hasAuthor}, logoImg: ${hasLogoImg}, container: ${hasContainer})`);
    allPassed = false;
  }
});

// 2. Audit CSS files for larger font size and bold weights
const cssFiles = [
  'css/style.css',
  'css/admin.css',
  'css/dashboard.css',
  'css/test.css',
  'css/result.css'
];

cssFiles.forEach(cssFile => {
  const content = fs.readFileSync(cssFile, 'utf8');
  const hasBannerBrandFont = /\.banner-brand[\s\S]*?font-weight:\s*(700|800|900|var\(--fw-(strong|title)\))/i.test(content);
  const hasBannerAuthorFont = /\.banner-author[\s\S]*?font-weight:\s*(700|800|900|var\(--fw-(strong|title)\))/i.test(content);
  const hasBannerSize = /clamp\s*\(\s*1(\.05)?rem|font-size:\s*(12|16)px/i.test(content);

  if (hasBannerBrandFont && hasBannerAuthorFont && hasBannerSize) {
    console.log(`✅ PASS: ${cssFile} contains prominent bold & enlarged banner styling.`);
  } else {
    console.error(`❌ FAIL: ${cssFile} missing bold/enlarged styling (brandFont: ${hasBannerBrandFont}, authorFont: ${hasBannerAuthorFont}, size: ${hasBannerSize})`);
    allPassed = false;
  }
});

if (allPassed) {
  console.log('\n🎉 ALL UNIVERSAL BOTTOM BANNER TESTS PASSED 100%!');
  process.exit(0);
} else {
  console.error('\n❌ SOME BANNER TESTS FAILED!');
  process.exit(1);
}
