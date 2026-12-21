// scripts/generate_4_pwa_icons.mjs
// Generates 4 distinct PWA icon sets (CEC Student, CEC Tutor, TOP Student, TOP Tutor)
// Uses official logos: icons/cec-logo.png, icons/top-logo-white.png, icons/top-logo.jpg

import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';

const ROOT_DIR = process.cwd();
const ICONS_DIR = path.join(ROOT_DIR, 'icons');

const cecLogoDataUri = 'data:image/png;base64,' + fs.readFileSync(path.join(ICONS_DIR, 'cec-logo.png')).toString('base64');
const topWhiteDataUri = 'data:image/png;base64,' + fs.readFileSync(path.join(ICONS_DIR, 'top-logo-white.png')).toString('base64');
const topDarkDataUri = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(ICONS_DIR, 'top-logo.jpg')).toString('base64');

const VARIANTS = [
  {
    prefix: 'cec-student',
    bg: '#000000',
    logoUri: cecLogoDataUri,
    label: 'STUDENT',
    labelColor: '#ffffff',
    accentBar: '#38bdf8',
    removeWhiteBg: false
  },
  {
    prefix: 'cec-tutor',
    bg: '#000000',
    logoUri: cecLogoDataUri,
    label: 'TUTOR',
    labelColor: '#facc15',
    accentBar: '#facc15',
    removeWhiteBg: false
  },
  {
    prefix: 'top-student',
    bg: '#131c31',
    logoUri: topWhiteDataUri,
    label: 'STUDENT',
    labelColor: '#38bdf8',
    accentBar: '#38bdf8',
    removeWhiteBg: false
  },
  {
    prefix: 'top-tutor',
    bg: '#f8fafc',
    logoUri: topWhiteDataUri,
    label: 'TUTOR',
    labelColor: '#131c31',
    accentBar: '#131c31',
    tintNavy: true
  }
];

function buildHtml(size, variant, isMaskable) {
  const safeScale = isMaskable ? 0.68 : 0.84;
  const logoMaxW = Math.round(size * safeScale);
  const logoMaxH = Math.round(size * safeScale * 0.48);
  const fontSize = Math.round(size * (variant.label === 'TUTOR' ? 0.145 : 0.118) * (isMaskable ? 0.82 : 1));
  const letterSpacing = Math.round(fontSize * (variant.label === 'TUTOR' ? 0.16 : 0.08));
  const gap = Math.round(size * (isMaskable ? 0.032 : 0.042));
  const barW = Math.round(size * (isMaskable ? 0.34 : 0.44));
  const barH = Math.max(2, Math.round(size * 0.018));
  const ringBorder = variant.prefix.endsWith('-tutor')
    ? `box-shadow: inset 0 0 0 ${Math.max(2, Math.round(size * 0.022))}px ${variant.accentBar};`
    : '';
  const logoFilter = variant.tintNavy ? 'filter: brightness(0) saturate(100%) invert(10%) sepia(28%) saturate(2100%) hue-rotate(194deg) brightness(90%) contrast(96%);' : '';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@900&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: ${size}px;
    height: ${size}px;
    background: ${variant.bg};
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    ${ringBorder}
  }
  .wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: ${gap}px;
    width: 100%;
    height: 100%;
  }
  img.logo {
    max-width: ${logoMaxW}px;
    max-height: ${logoMaxH}px;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
    ${logoFilter}
  }
  .bar {
    width: ${barW}px;
    height: ${barH}px;
    border-radius: 99px;
    background: ${variant.accentBar};
  }
  .label {
    font-size: ${fontSize}px;
    font-weight: 900;
    color: ${variant.labelColor};
    letter-spacing: ${letterSpacing}px;
    padding-left: ${letterSpacing}px;
    line-height: 1;
    text-transform: uppercase;
    white-space: nowrap;
  }
</style>
</head>
<body>
  <div class="wrap">
    <img class="logo" src="${variant.logoUri}" alt="" />
    <div class="bar"></div>
    <div class="label">${variant.label}</div>
  </div>
</body>
</html>`;
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  const sizes = [
    { suffix: 'icon-192.png', size: 192, maskable: false },
    { suffix: 'icon-512.png', size: 512, maskable: false },
    { suffix: 'icon-maskable-192.png', size: 192, maskable: true },
    { suffix: 'icon-maskable-512.png', size: 512, maskable: true },
    { suffix: 'apple-touch-icon.png', size: 180, maskable: false }
  ];

  for (const variant of VARIANTS) {
    for (const s of sizes) {
      await page.setViewportSize({ width: s.size, height: s.size });
      await page.setContent(buildHtml(s.size, variant, s.maskable), { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const outName = `${variant.prefix}-${s.suffix}`;
      const outPath = path.join(ICONS_DIR, outName);
      await page.screenshot({ path: outPath, type: 'png' });
      const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
      console.log(`✔ ${outName} (${s.size}x${s.size}, ${kb} KB)`);
    }
  }

  await browser.close();
  console.log('🎉 All 4 PWA icon sets generated!');
}

main().catch(err => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
