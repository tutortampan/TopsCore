// scripts/generate_pwa_icons.mjs
// Generates official Option A (Inter 900, identical font size, zero divider) PWA icons for TopsCore LMS

import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';

const ROOT_DIR = process.cwd();
const ICONS_DIR = path.join(ROOT_DIR, 'icons');

if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

const htmlTemplate = (size, badgeSize, fontSize, radius, letterSpacing = 3) => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@700;800;900&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: ${size}px;
    height: ${size}px;
    background: radial-gradient(circle at 50% 25%, #0d2242 0%, #060911 85%);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    font-family: 'Outfit', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .badge {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: ${Math.max(2, Math.round(fontSize * 0.12))}px;
  }
  .text-tops {
    font-size: ${Math.round(fontSize * 1.48)}px;
    font-weight: 900;
    color: #ffffff;
    letter-spacing: ${letterSpacing}px;
    line-height: 0.92;
    text-shadow: 0 0 ${Math.max(2, Math.round(fontSize * 0.3))}px rgba(255, 255, 255, 0.35);
  }
  .text-core {
    font-size: ${Math.round(fontSize * 1.48)}px; /* 100% IDENTICAL SIZE */
    font-weight: 900;
    color: #38bdf8;
    letter-spacing: ${letterSpacing}px; /* 100% IDENTICAL SPACING */
    line-height: 0.92;
    text-shadow: 0 0 ${Math.max(4, Math.round(fontSize * 0.45))}px rgba(56, 189, 248, 0.65);
  }
</style>
</head>
<body>
  <div class="badge">
    <div class="text-tops">TOPS</div>
    <div class="text-core">CORE</div>
  </div>
</body>
</html>`;

// Standalone Vector SVG with embedded modern geometric styling
const standaloneSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="25%" r="85%">
      <stop offset="0%" stop-color="#0d2242"/>
      <stop offset="100%" stop-color="#060911"/>
    </radialGradient>
    <filter id="glow-core" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="8" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>
  </defs>
  <rect width="512" height="512" rx="115" fill="url(#bg)"/>
  <g font-family="'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" text-anchor="middle">
    <text x="256" y="226" font-size="134" fill="#ffffff" letter-spacing="6">TOPS</text>
    <text x="256" y="362" font-size="134" fill="#38bdf8" letter-spacing="6" filter="url(#glow-core)">CORE</text>
  </g>
</svg>`;

const TUTOR_REF_IMAGE_PATH = process.env.TUTOR_REF_IMAGE_PATH || process.argv[2] || '';

const tutorHtmlTemplate = (size, badgeSize) => {
  if (!TUTOR_REF_IMAGE_PATH || !fs.existsSync(TUTOR_REF_IMAGE_PATH)) {
    throw new Error('Missing tutor reference image. Set TUTOR_REF_IMAGE_PATH env var or pass path as CLI arg.');
  }
  const isMaskable = badgeSize < size * 0.65;
  const imgDataUri = 'data:image/jpeg;base64,' + fs.readFileSync(TUTOR_REF_IMAGE_PATH).toString('base64');
  const scale = isMaskable ? 0.72 : 0.94;
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: ${size}px;
    height: ${size}px;
    background: #000000;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  canvas { display: block; width: ${size}px; height: ${size}px; }
</style>
</head>
<body>
<canvas id="c" width="${size}" height="${size}"></canvas>
<script>
  window.__renderDone = new Promise(resolve => {
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = async () => {
      await document.fonts.ready;
      const S = ${size};
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, S, S);

      // Process source artwork onto offscreen canvas:
      // 1. Convert dark navy bg to pure #000000
      // 2. Crop out old spaced TUTOR so we can draw bold, tight TUTOR matching CEC width
      const off = document.createElement('canvas');
      off.width = img.width;
      off.height = img.height;
      const octx = off.getContext('2d');
      octx.drawImage(img, 0, 0);
      const id = octx.getImageData(0, 0, off.width, off.height);
      const d = id.data;
      const cropY = Math.round(off.height * 0.61);

      for (let y = 0; y < off.height; y++) {
        for (let x = 0; x < off.width; x++) {
          const i = (y * off.width + x) * 4;
          if (y >= cropY) {
            d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 255;
            continue;
          }
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const maxC = Math.max(r, g, b);
          if (maxC < 42) {
            d[i] = 0; d[i + 1] = 0; d[i + 2] = 0;
          }
        }
      }
      octx.putImageData(id, 0, 0);

      // Draw CEC artwork centered in upper-middle of lockup
      const drawW = S * ${scale};
      const drawH = drawW * (off.height / off.width);
      const drawX = (S - drawW) / 2;
      const drawY = (S - drawH) / 2 + S * 0.03;
      ctx.drawImage(off, drawX, drawY, drawW, drawH);

      // Draw bold, large TUTOR matching exact CEC outer width (no stretched glyphs)
      const tutorSize = Math.round(S * ${scale} * 0.184);
      const tutorTrack = Math.round(S * ${scale} * 0.050);
      ctx.font = '900 ' + tutorSize + 'px "Montserrat", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'top';
      const letters = ['T', 'U', 'T', 'O', 'R'];
      const widths = letters.map(ch => ctx.measureText(ch).width);
      const totalW = widths.reduce((a, b) => a + b, 0) + tutorTrack * (letters.length - 1);
      let curX = (S - totalW) / 2;
      const textY = drawY + drawH * 0.652;
      for (let k = 0; k < letters.length; k++) {
        ctx.fillText(letters[k], curX, textY);
        curX += widths[k] + tutorTrack;
      }
      resolve();
    };
    img.src = '${imgDataUri}';
  });
</script>
</body>
</html>`;
};

const tutorStandaloneSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="115" fill="#000000"/>
  <image href="tutor-icon-512.png" x="0" y="0" width="512" height="512"/>
</svg>`;

async function main() {
  console.log('Generating Official Option A TOPS CORE PWA Icons...');
  fs.writeFileSync(path.join(ICONS_DIR, 'icon.svg'), standaloneSvg, 'utf-8');
  console.log('✔ Created icons/icon.svg');
  fs.writeFileSync(path.join(ICONS_DIR, 'tutor-icon.svg'), tutorStandaloneSvg, 'utf-8');
  console.log('✔ Created icons/tutor-icon.svg');

  const browser = await chromium.launch();
  const page = await browser.newPage();

  const targets = [
    { file: 'icon-512.png', size: 512, badgeSize: 360, fontSize: 90, radius: 88, letterSpacing: 6 },
    { file: 'icon-192.png', size: 192, badgeSize: 135, fontSize: 34, radius: 33, letterSpacing: 2 },
    { file: 'icon-maskable-512.png', size: 512, badgeSize: 300, fontSize: 75, radius: 72, letterSpacing: 5 },
    { file: 'icon-maskable-192.png', size: 192, badgeSize: 112, fontSize: 28, radius: 27, letterSpacing: 2 },
    { file: 'apple-touch-icon.png', size: 180, badgeSize: 126, fontSize: 31, radius: 30, letterSpacing: 2 }
  ];

  for (const t of targets) {
    await page.setViewportSize({ width: t.size, height: t.size });
    await page.setContent(htmlTemplate(t.size, t.badgeSize, t.fontSize, t.radius, t.letterSpacing), { waitUntil: 'networkidle' });
    const outPath = path.join(ICONS_DIR, t.file);
    await page.screenshot({ path: outPath, type: 'png' });
    const stat = fs.statSync(outPath);
    console.log(`✔ Created icons/${t.file} (${t.size}x${t.size} px, ${Math.round(stat.size / 1024 * 10) / 10} KB)`);

    // Generate Tutor Desk variant
    const tutorFile = t.file === 'apple-touch-icon.png' ? 'tutor-apple-touch-icon.png' : `tutor-${t.file}`;
    await page.setContent(tutorHtmlTemplate(t.size, t.badgeSize, t.fontSize, t.radius, t.letterSpacing), { waitUntil: 'networkidle' });
    await page.evaluate(() => window.__renderDone);
    const tutorOutPath = path.join(ICONS_DIR, tutorFile);
    await page.screenshot({ path: tutorOutPath, type: 'png' });
    const tutorStat = fs.statSync(tutorOutPath);
    console.log(`✔ Created icons/${tutorFile} (${t.size}x${t.size} px, ${Math.round(tutorStat.size / 1024 * 10) / 10} KB)`);
  }

  await browser.close();
  console.log('🎉 All official Option A PWA icons generated successfully!');
}

main().catch(err => {
  console.error('Failed generating icons:', err);
  process.exit(1);
});
