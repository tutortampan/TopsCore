import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const require = createRequire(path.join(REPO_ROOT, 'package.json'));
require('dotenv').config({ path: path.join(REPO_ROOT, '.env') });

const { createClient } = require('@supabase/supabase-js');
const puppeteer = require('puppeteer');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

function capFirst(str) {
  const s = String(str || '').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shortPartCode(topicCode) {
  const m = String(topicCode || '').match(/([A-Z]\d+)$/i);
  return m ? m[1].toUpperCase() : String(topicCode || '');
}

function themeLetter(themeCode) {
  const m = String(themeCode || '').match(/([A-Z])$/i);
  return m ? m[1].toUpperCase() : String(themeCode || '');
}

function sortByEnglish(items) {
  return [...items].sort((a, b) =>
    String(a.english || '').localeCompare(String(b.english || ''), 'en', { sensitivity: 'base' })
  );
}

function loadInlineSvg(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8')
    .replace(/<svg /, '<svg class="brand-logo" ')
    .replace(/\s+width="\d+"\s+height="\d+"/, '');
}

function renderSingleTable(rows, startNo = 1, enLabel = 'English', idLabel = 'Indonesia') {
  const bodyRows = rows.map((r, i) => `
    <tr>
      <td class="col-no">${startNo + i}</td>
      <td class="col-en">${escapeHtml(capFirst(r.english))}</td>
      <td class="col-id">${escapeHtml(capFirst(r.indonesian))}</td>
    </tr>
  `).join('');
  return `
    <table class="vocab-table">
      <thead>
        <tr>
          <th class="col-no">No</th>
          <th class="col-en">${escapeHtml(enLabel)}</th>
          <th class="col-id">${escapeHtml(idLabel)}</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
}

function renderSplitTable(rows, enLabel = 'English', idLabel = 'Indonesia') {
  const half = Math.ceil(rows.length / 2);
  const left = rows.slice(0, half);
  const right = rows.slice(half);
  const maxLen = Math.max(left.length, right.length);
  let bodyRows = '';
  for (let i = 0; i < maxLen; i++) {
    const l = left[i];
    const r = right[i];
    bodyRows += `
      <tr>
        <td class="col-no">${l ? i + 1 : ''}</td>
        <td class="col-en">${l ? escapeHtml(capFirst(l.english)) : ''}</td>
        <td class="col-id">${l ? escapeHtml(capFirst(l.indonesian)) : ''}</td>
        <td class="col-no col-mid-no">${r ? half + i + 1 : ''}</td>
        <td class="col-en col-mid-en">${r ? escapeHtml(capFirst(r.english)) : ''}</td>
        <td class="col-id col-mid-id">${r ? escapeHtml(capFirst(r.indonesian)) : ''}</td>
      </tr>
    `;
  }
  return `
    <table class="vocab-table split-table">
      <thead>
        <tr>
          <th class="col-no">No</th>
          <th class="col-en">${escapeHtml(enLabel)}</th>
          <th class="col-id">${escapeHtml(idLabel)}</th>
          <th class="col-no col-mid-no">No</th>
          <th class="col-en col-mid-en">${escapeHtml(enLabel)}</th>
          <th class="col-id col-mid-id">${escapeHtml(idLabel)}</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
}

const BRAND_CONFIG = {
  TOP: {
    title: 'TOP ENGLISH CLASS',
    subtitle: 'with Mr. Top',
    logo: 'icons/top-logo.svg',
    footerPrefix: (progName) => `TOP ${progName} Vocabulary`
  },
  CEC: {
    title: 'CEC',
    subtitle: 'Cake English Course',
    logo: 'icons/cec-logo.svg',
    footerPrefix: (progName) => `CEC ${progName} Vocabulary`
  }
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const programCode = String(args.program || 'EVNK').toUpperCase();
  const isCec = programCode === 'CAMP' || programCode === 'CEC';
  const brand = isCec ? BRAND_CONFIG.CEC : BRAND_CONFIG.TOP;
  const logoSvg = loadInlineSvg(brand.logo);

  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const { data: prog, error: progErr } = await sb
    .from('programs')
    .select('id, name, code')
    .eq('code', programCode)
    .single();
  if (progErr || !prog) throw progErr || new Error(`Program not found: ${programCode}`);

  let all = [];
  let from = 0;
  while (true) {
    let q = sb
      .from('vocabulary_vault')
      .select('theme_code, theme, topic_code, topic, word_type, english, indonesian, target_level')
      .eq('program_id', prog.id)
      .is('deleted_at', null)
      .range(from, from + 999);
    if (args.level !== undefined) {
      q = q.eq('target_level', Number(args.level));
    }
    const { data, error } = await q;
    if (error) throw error;
    all.push(...data);
    if (data.length < 1000) break;
    from += 1000;
  }

  if (!all.length) throw new Error(`No active vocabulary rows found for ${programCode}`);

  const topicMap = new Map();
  for (const row of all) {
    const key = row.topic_code || row.topic;
    if (!topicMap.has(key)) {
      topicMap.set(key, {
        themeCode: row.theme_code || '',
        theme: row.theme || '',
        topicCode: row.topic_code || '',
        topic: row.topic || '',
        items: []
      });
    }
    topicMap.get(key).items.push(row);
  }

  const topics = [...topicMap.values()].sort((a, b) =>
    a.topicCode.localeCompare(b.topicCode, 'en', { numeric: true })
  );

  const totalPages = topics.length;
  const pagesHtml = topics.map((t, idx) => {
    const partCode = shortPartCode(t.topicCode);
    const tLetter = themeLetter(t.themeCode);
    const nouns = sortByEnglish(t.items.filter(x => (x.word_type || '').toLowerCase() === 'noun'));
    const verbs = sortByEnglish(t.items.filter(x => (x.word_type || '').toLowerCase() === 'verb'));
    const adjs = sortByEnglish(t.items.filter(x => (x.word_type || '').toLowerCase() === 'adjective'));
    const idioms = sortByEnglish(t.items.filter(x => (x.word_type || '').toLowerCase() === 'idiom'));
    const proverbs = sortByEnglish(t.items.filter(x => (x.word_type || '').toLowerCase() === 'proverb'));
    const exprs = sortByEnglish(t.items.filter(x => ['expression', 'phrase'].includes((x.word_type || '').toLowerCase())));
    const hasExpr = idioms.length > 0 || proverbs.length > 0 || exprs.length > 0;

    let bodyHtml = '';
    let contentClass = 'content-standard';

    if (nouns.length > 0 && verbs.length === 0 && adjs.length === 0 && !hasExpr) {
      contentClass = 'content-a1';
      bodyHtml = `
        <section class="section">
          <div class="section-heading">1. NOUNS (${nouns.length} Kata Benda)</div>
          ${renderSplitTable(nouns)}
        </section>
      `;
    } else if (hasExpr) {
      contentClass = 'content-cec';
      const sec1 = `
        <section class="section">
          <div class="section-heading">1. VERBS (${verbs.length} Kata Kerja)</div>
          ${renderSingleTable(verbs, 1)}
        </section>`;
      const sec2 = `
        <section class="section">
          <div class="section-heading">2. NOUNS (${nouns.length} Kata Benda)</div>
          ${renderSingleTable(nouns, 1)}
        </section>`;
      const sec3 = adjs.length ? `
        <section class="section">
          <div class="section-heading">3. ADJECTIVES (${adjs.length} Kata Sifat)</div>
          ${renderSplitTable(adjs)}
        </section>` : '';
      let sec45 = '';
      if (idioms.length || proverbs.length) {
        sec45 = `
          <div class="two-col">
            <section class="section">
              <div class="section-heading">4. IDIOMS (${idioms.length} Ungkapan)</div>
              ${renderSingleTable(idioms, 1, 'Idiom', 'Arti')}
            </section>
            <section class="section">
              <div class="section-heading">5. PROVERBS (${proverbs.length} Peribahasa)</div>
              ${renderSingleTable(proverbs, 1, 'Proverb', 'Arti')}
            </section>
          </div>`;
      } else if (exprs.length) {
        sec45 = `
          <section class="section">
            <div class="section-heading">4. TOEFL PHRASES &amp; CONNECTORS (${exprs.length} Ungkapan)</div>
            ${renderSplitTable(exprs, 'Phrase / Connector', 'Arti')}
          </section>`;
      }
      bodyHtml = `<div class="two-col">${sec1}${sec2}</div>${sec3}${sec45}`;
    } else {
      bodyHtml = `
        <div class="two-col">
          <section class="section">
            <div class="section-heading">1. NOUNS (${nouns.length} Kata Benda)</div>
            ${renderSingleTable(nouns, 1)}
          </section>
          <section class="section">
            <div class="section-heading">2. VERBS (${verbs.length} Kata Kerja)</div>
            ${renderSingleTable(verbs, 1)}
          </section>
        </div>
        ${adjs.length ? `
        <section class="section">
          <div class="section-heading">3. ADJECTIVES (${adjs.length} Kata Sifat)</div>
          ${renderSplitTable(adjs)}
        </section>` : ''}
      `;
    }

    return `
      <div class="page">
        <div class="header-banner">
          <div class="banner-top">
            <div class="brand-text">
              <div class="brand-title">${escapeHtml(brand.title)}</div>
              <div class="brand-subtitle">${escapeHtml(brand.subtitle)}</div>
            </div>
            ${logoSvg}
          </div>
          <div class="banner-sub">THEME ${escapeHtml(tLetter)}: ${escapeHtml(t.theme.toUpperCase())} &mdash; PART ${escapeHtml(partCode)}: ${escapeHtml(t.topic.toUpperCase())}</div>
        </div>
        <div class="page-content ${contentClass}">
          ${bodyHtml}
        </div>
        <div class="footer">
          <span>TopsCore LMS &middot; ${escapeHtml(brand.footerPrefix(prog.name))} (${escapeHtml(partCode)})</span>
          <span>Page ${idx + 1} of ${totalPages}</span>
        </div>
      </div>
    `;
  }).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(brand.footerPrefix(prog.name))} Vault (${all.length} Items)</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Segoe UI", Arial, sans-serif;
    color: #0f172a;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 10mm 11mm;
    display: flex;
    flex-direction: column;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
  }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .header-banner { width: 100%; flex-shrink: 0; }
  .banner-top {
    background: #0d2b45;
    border-bottom: 2px solid #0a2033;
    color: #ffffff;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 9px 14px;
  }
  .brand-text { text-align: left; }
  .brand-title { font-size: 13pt; font-weight: 700; letter-spacing: 0.45px; line-height: 1.1; color: #ffffff; }
  .brand-subtitle { font-size: 9.2pt; font-weight: 400; letter-spacing: 0.25px; line-height: 1.18; margin-top: 2px; color: #e2e8f0; }
  .brand-logo { height: 32px; width: auto; display: block; flex-shrink: 0; }
  .banner-sub {
    background: #173f5f;
    color: #ffffff;
    font-size: 9.4pt;
    font-weight: 700;
    letter-spacing: 0.25px;
    text-align: left;
    margin-top: 8px;
    padding: 6px 14px;
    line-height: 1.2;
  }
  .page-content { flex: 1; display: flex; flex-direction: column; padding-top: 12px; }
  .content-standard { justify-content: flex-start; gap: 15px; }
  .content-cec { justify-content: flex-start; gap: 12px; }
  .content-a1 { justify-content: flex-start; }
  .two-col { display: flex; gap: 9px; width: 100%; }
  .two-col .section { flex: 1; min-width: 0; }
  .section-heading {
    font-size: 9.2pt;
    font-weight: 700;
    color: #0f172a;
    text-decoration: underline;
    text-underline-offset: 2px;
    text-decoration-thickness: 1px;
    margin-bottom: 5px;
    line-height: 1.2;
  }
  .vocab-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.6pt; line-height: 1.22; }
  .vocab-table th, .vocab-table td {
    border: 1px solid #94a3b8;
    padding: 4.6px 5.5px;
    vertical-align: middle;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }
  .vocab-table thead th { background: #173f5f; border-color: #173f5f; color: #ffffff; font-weight: 700; font-size: 8.6pt; text-align: left; padding: 5.5px 5.5px; }
  .vocab-table thead th.col-no { text-align: center; }
  .vocab-table tbody tr:nth-child(even) td { background: #f8fafc; }
  .vocab-table tbody td.col-no { text-align: center; color: #1e293b; padding-left: 2px; padding-right: 2px; }
  .vocab-table tbody td.col-en { font-weight: 700; color: #0f172a; }
  .vocab-table tbody td.col-id { color: #1e293b; }
  .two-col .vocab-table .col-no { width: 9%; }
  .two-col .vocab-table .col-en { width: 38%; }
  .two-col .vocab-table .col-id { width: 53%; }
  .split-table .col-no, .split-table .col-mid-no { width: 4.5%; }
  .split-table .col-en, .split-table .col-mid-en { width: 19%; }
  .split-table .col-id, .split-table .col-mid-id { width: 26.5%; }
  .content-standard .vocab-table tbody td { padding-top: 5.7px; padding-bottom: 5.7px; }
  .content-standard .vocab-table thead th { padding-top: 5.9px; padding-bottom: 5.9px; }
  .content-cec .vocab-table tbody td { padding-top: 4.6px; padding-bottom: 4.6px; }
  .content-cec .vocab-table thead th { padding-top: 5px; padding-bottom: 5px; }
  .content-a1 .vocab-table tbody td { padding-top: 6.7px; padding-bottom: 6.7px; }
  .content-a1 .vocab-table thead th { padding-top: 6.2px; padding-bottom: 6.2px; }
  .footer {
    flex-shrink: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 7.6pt;
    color: #64748b;
    padding-top: 8px;
    margin-top: auto;
  }
</style>
</head>
<body>
${pagesHtml}
</body>
</html>`;

  const prefix = isCec ? 'CEC' : 'TOP';
  const defaultOut = `D:/Drives/Tutor Tampan/${prefix}_${prog.name}_Vocabulary_Vault_${all.length}_Words.pdf`;
  const outputPdf = args.out || defaultOut;
  const tmpHtml = path.join(os.tmpdir(), `topscore_vocab_${programCode}_${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf8');

  const browser = await puppeteer.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  try {
    const page = await browser.newPage();
    await page.goto('file:///' + tmpHtml.replace(/\\/g, '/'), { waitUntil: 'networkidle0' });
    await page.pdf({
      path: outputPdf,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' }
    });
    const stat = fs.statSync(outputPdf);
    console.log(`Generated PDF: ${outputPdf} (${stat.size} bytes, ${totalPages} pages, ${all.length} items)`);
  } finally {
    await browser.close();
    try { fs.unlinkSync(tmpHtml); } catch {}
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
