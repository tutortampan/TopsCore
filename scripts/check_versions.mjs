/**
 * scripts/check_versions.mjs
 *
 * Single-source cache-busting & ES module singleton integrity auditor for TopsCore LMS.
 *
 * Errors (always exit 1):
 *   1. Missing or invalid BUILD_DATE (sw.js) / SW_VERSION (js/pwa.js)
 *   2. sw.js BUILD_DATE !== js/pwa.js SW_VERSION
 *   3. Any sw.js .min.css?v= entry !== BUILD_DATE
 *   4. Intra-HTML duplicate asset ?v= mismatch (stylesheet / modulepreload / script)
 *   5. Same-file JS import mismatch (static from / dynamic import())
 *   6. Split ES module singleton across js/ (same target module imported with 2+ URLs)
 *
 * Warnings (exit 1 only with --strict):
 *   1. sw.js .js?v= entries differing from BUILD_DATE
 *   2. Root *.html .min.css?v= entries differing from BUILD_DATE
 *   3. Root *.html .js?v= entries differing from BUILD_DATE
 *   4. Cross-HTML version drift for shared .css / .js assets
 *   5. JS relative import ?v= differing from BUILD_DATE
 *   6. HTML vs JS import version drift for the same module
 *
 * Usage:
 *   node scripts/check_versions.mjs           # Standard audit (used by verify:all)
 *   node scripts/check_versions.mjs --strict  # Fail on all warnings too
 *   node scripts/check_versions.mjs --html    # Include per-file HTML ?v= summary
 *   node scripts/check_versions.mjs --json    # Machine-readable JSON output
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION_RE = /^\d{8}_v\d+$/;
export const UNVERSIONED = '(unversioned)';

export function parseVersionTag(ver) {
  const m = String(ver || '').match(/^(\d{8})_v(\d+)$/);
  if (!m) return null;
  return { raw: ver, date: m[1], num: Number.parseInt(m[2], 10) };
}

export function compareVersionTag(a, b) {
  if (a === UNVERSIONED && b === UNVERSIONED) return 0;
  if (a === UNVERSIONED) return -1;
  if (b === UNVERSIONED) return 1;
  const pa = parseVersionTag(a);
  const pb = parseVersionTag(b);
  if (pa && pb) {
    if (pa.date !== pb.date) return pa.date.localeCompare(pb.date);
    return pa.num - pb.num;
  }
  if (pa) return 1;
  if (pb) return -1;
  return String(a).localeCompare(String(b));
}

export function pickNewestVersion(versions) {
  const list = [...versions].filter(Boolean);
  if (list.length === 0) return '';
  return list.sort(compareVersionTag)[list.length - 1];
}

function normalizeAssetPath(raw) {
  return raw.split('?')[0].replace(/^\.\//, '');
}

/**
 * Replaces JS line/block comments with spaces while keeping string literals intact
 * so regex scanners never match example import lines inside comments.
 */
export function stripJsCommentsPreserveLength(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];
    // Line comment
    if (ch === '/' && next === '/') {
      while (i < n && src[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    // Block comment
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    // String literal ('...' or "...")
    if (ch === "'" || ch === '"') {
      const q = ch;
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) {
          out += src[i];
          i++;
          continue;
        }
        if (c === q) break;
      }
      continue;
    }
    // Template literal (`...`) — preserve literal text safely
    if (ch === '`') {
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) {
          out += src[i];
          i++;
          continue;
        }
        if (c === '`') break;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

export function walkJsFiles(dir, { skipVendor = true } = {}) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipVendor && entry.name === 'vendor') continue;
      results.push(...walkJsFiles(full, { skipVendor }));
    } else if (entry.name.endsWith('.js')) {
      results.push(full);
    }
  }
  return results.sort();
}

export const STATIC_IMPORT_RE = /((?:from|import)\s+['"])(\.\.?\/[^'"]+?\.js(?:\?v=[^'"]*)?)(['"])/g;
export const DYNAMIC_IMPORT_RE = /(import\s*\(\s*['"])(\.\.?\/[^'"]+?\.js(?:\?v=[^'"]*)?)(['"]\s*\))/g;

function extractRelativeJsImports(src, filePath, rootDir) {
  const clean = stripJsCommentsPreserveLength(src);
  const fromDir = path.dirname(filePath);
  const hits = [];
  for (const re of [STATIC_IMPORT_RE, DYNAMIC_IMPORT_RE]) {
    re.lastIndex = 0;
    for (const m of clean.matchAll(re)) {
      const spec = m[2];
      const [relPath, query] = spec.split('?v=');
      const ver = query ? query : UNVERSIONED;
      const resolved = path.relative(rootDir, path.resolve(fromDir, relPath)).replace(/\\/g, '/');
      hits.push({ spec, relPath, ver, resolved });
    }
  }
  return hits;
}

function extractHtmlTags(content) {
  const tags = [];
  // Match <link ...> and <script ...> tags individually so we can skip rel="prefetch"
  const tagRe = /<(link|script)\b[^>]*>/gi;
  for (const tm of content.matchAll(tagRe)) {
    const rawTag = tm[0];
    const tagName = tm[1].toLowerCase();
    if (tagName === 'link') {
      const rel = (rawTag.match(/\brel=["']([^"']+)["']/i) || [])[1] || '';
      const relLower = rel.toLowerCase();
      if (relLower === 'prefetch' || relLower === 'preconnect' || relLower === 'dns-prefetch') {
        continue;
      }
      if (!/(stylesheet|modulepreload|preload)/i.test(relLower)) {
        continue;
      }
    }
    const urlMatch = rawTag.match(/\b(?:href|src)=["']([^"']+\.(css|js)(?:\?v=([^"']+))?)["']/i);
    if (!urlMatch) continue;
    const rawUrl = urlMatch[1];
    if (/^(?:https?:)?\/\//i.test(rawUrl)) continue;
    const asset = normalizeAssetPath(rawUrl);
    const kind = urlMatch[2].toLowerCase();
    const ver = urlMatch[3] || null;
    if (!ver) continue;
    tags.push({ tagName, asset, kind, ver });
  }
  return tags;
}

export function auditVersions(rootDir = process.cwd()) {
  const swPath = path.join(rootDir, 'sw.js');
  const pwaPath = path.join(rootDir, 'js', 'pwa.js');

  const errors = [];
  const warnings = [];

  if (!fs.existsSync(swPath)) {
    errors.push({ code: 'MISSING_SW', message: 'sw.js not found.' });
  }
  if (!fs.existsSync(pwaPath)) {
    errors.push({ code: 'MISSING_PWA', message: 'js/pwa.js not found.' });
  }
  if (errors.length > 0) {
    return { ok: false, strictOk: false, errors, warnings, summary: null };
  }

  const swSrc = fs.readFileSync(swPath, 'utf8');
  const pwaSrc = fs.readFileSync(pwaPath, 'utf8');

  const swBuildDate = (swSrc.match(/const BUILD_DATE = '([^']+)';/) || [])[1] || null;
  const pwaVersion = (pwaSrc.match(/const SW_VERSION = '([^']+)';/) || [])[1] || null;

  if (!swBuildDate || !VERSION_RE.test(swBuildDate)) {
    errors.push({
      code: 'INVALID_SW_BUILD_DATE',
      message: `Invalid or missing BUILD_DATE in sw.js (${swBuildDate ?? 'missing'}, expected YYYYMMDD_vNNN).`,
    });
  }
  if (!pwaVersion || !VERSION_RE.test(pwaVersion)) {
    errors.push({
      code: 'INVALID_PWA_VERSION',
      message: `Invalid or missing SW_VERSION in js/pwa.js (${pwaVersion ?? 'missing'}, expected YYYYMMDD_vNNN).`,
    });
  }
  if (swBuildDate && pwaVersion && swBuildDate !== pwaVersion) {
    errors.push({
      code: 'SW_PWA_MISMATCH',
      message: `sw.js BUILD_DATE (${swBuildDate}) !== js/pwa.js SW_VERSION (${pwaVersion}).`,
    });
  }

  const allVersionNums = [];
  for (const v of [swBuildDate, pwaVersion]) {
    const p = parseVersionTag(v);
    if (p) allVersionNums.push(p.num);
  }

  // Extract sw.js ASSETS_TO_CACHE ?v= entries
  const swCss = [];
  const swJs = [];
  const swArrMatch = swSrc.match(/const ASSETS_TO_CACHE = (\[[\s\S]*?\]);/);
  if (!swArrMatch) {
    errors.push({ code: 'MISSING_SW_CACHE_LIST', message: 'Could not find ASSETS_TO_CACHE array in sw.js.' });
  } else {
    for (const m of swArrMatch[1].matchAll(/['"]([^'"]+\.(css|js)\?v=([^'"]+))['"]/g)) {
      const asset = normalizeAssetPath(m[1]);
      const kind = m[2];
      const ver = m[3];
      const p = parseVersionTag(ver);
      if (p) allVersionNums.push(p.num);
      if (kind === 'css' && asset.endsWith('.min.css')) {
        swCss.push({ asset, ver });
      } else if (kind === 'js') {
        swJs.push({ asset, ver });
      }
    }
  }

  const staleSwCss = swBuildDate ? swCss.filter((x) => x.ver !== swBuildDate) : [];
  if (staleSwCss.length > 0) {
    errors.push({
      code: 'STALE_SW_CSS',
      message: `sw.js has ${staleSwCss.length} .min.css?v= mismatch(es) vs ${swBuildDate}: ${staleSwCss.map((x) => `${x.asset}?v=${x.ver}`).join(', ')}`,
      items: staleSwCss,
    });
  }

  const staleSwJs = swBuildDate ? swJs.filter((x) => x.ver !== swBuildDate) : [];
  if (staleSwJs.length > 0) {
    warnings.push({
      code: 'STALE_SW_JS',
      message: `sw.js has ${staleSwJs.length} .js?v= entry(ies) differing from ${swBuildDate}: ${staleSwJs.map((x) => `${x.asset}?v=${x.ver}`).join(', ')}`,
      items: staleSwJs,
    });
  }

  // Scan root *.html files
  const htmlFiles = fs.readdirSync(rootDir).filter((f) => f.endsWith('.html')).sort();
  const htmlSummary = [];
  const intraHtmlDuplicates = [];
  const htmlCssDrift = [];
  const htmlJsDrift = [];
  const sharedAssetMap = new Map();
  const htmlJsVersions = new Map();

  for (const file of htmlFiles) {
    const content = fs.readFileSync(path.join(rootDir, file), 'utf8');
    const tags = extractHtmlTags(content);
    const byAsset = new Map();

    for (const { asset, kind, ver } of tags) {
      const p = parseVersionTag(ver);
      if (p) allVersionNums.push(p.num);

      if (!byAsset.has(asset)) byAsset.set(asset, new Set());
      byAsset.get(asset).add(ver);

      if (!sharedAssetMap.has(asset)) sharedAssetMap.set(asset, new Map());
      const verMap = sharedAssetMap.get(asset);
      if (!verMap.has(ver)) verMap.set(ver, []);
      if (!verMap.get(ver).includes(file)) verMap.get(ver).push(file);

      if (kind === 'css' && asset.endsWith('.min.css') && swBuildDate && ver !== swBuildDate) {
        htmlCssDrift.push({ file, asset, ver, expected: swBuildDate });
      }
      if (kind === 'js') {
        if (!htmlJsVersions.has(asset)) htmlJsVersions.set(asset, new Set());
        htmlJsVersions.get(asset).add(ver);
        if (swBuildDate && ver !== swBuildDate) {
          htmlJsDrift.push({ file, asset, ver, expected: swBuildDate });
        }
      }
    }

    for (const [asset, verSet] of byAsset.entries()) {
      if (verSet.size > 1) {
        const vers = [...verSet].sort(compareVersionTag);
        intraHtmlDuplicates.push({ file, asset, vers, suggested: pickNewestVersion(vers) });
      }
    }

    if (tags.length > 0) {
      htmlSummary.push({
        file,
        tagCount: tags.length,
        versions: [...new Set(tags.map((t) => t.ver))].sort(compareVersionTag),
      });
    }
  }

  for (const dup of intraHtmlDuplicates) {
    errors.push({
      code: 'INTRA_HTML_DUPLICATE_VERSION',
      message: `${dup.file} loads ${dup.asset} with multiple ?v= tags (${dup.vers.join(', ')}) -> unify to ${dup.suggested}`,
      item: dup,
    });
  }

  if (htmlCssDrift.length > 0) {
    const byFile = {};
    for (const d of htmlCssDrift) {
      byFile[d.file] = byFile[d.file] || [];
      byFile[d.file].push(d.asset);
    }
    const details = Object.entries(byFile).map(([file, list]) => `${file} (${list.length})`).join(', ');
    warnings.push({
      code: 'HTML_CSS_DRIFT',
      message: `${htmlCssDrift.length} HTML .min.css?v= tag(s) differ from sw.js ${swBuildDate}: ${details}`,
      items: htmlCssDrift,
    });
  }

  if (htmlJsDrift.length > 0) {
    const byFile = {};
    for (const d of htmlJsDrift) {
      byFile[d.file] = byFile[d.file] || [];
      byFile[d.file].push(d.asset);
    }
    const details = Object.entries(byFile).map(([file, list]) => `${file} (${list.length})`).join(', ');
    warnings.push({
      code: 'HTML_JS_DRIFT',
      message: `${htmlJsDrift.length} HTML .js?v= tag(s) differ from sw.js ${swBuildDate}: ${details}`,
      items: htmlJsDrift,
    });
  }

  const crossHtmlDrift = [];
  for (const [asset, verMap] of [...sharedAssetMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (verMap.size > 1) {
      crossHtmlDrift.push({
        asset,
        versions: [...verMap.entries()]
          .sort((a, b) => compareVersionTag(a[0], b[0]))
          .map(([ver, files]) => ({ ver, files })),
      });
    }
  }

  if (crossHtmlDrift.length > 0) {
    warnings.push({
      code: 'CROSS_HTML_DRIFT',
      message: `${crossHtmlDrift.length} shared asset(s) have different ?v= tags across HTML files: ${crossHtmlDrift.map((d) => d.asset).join(', ')}`,
      items: crossHtmlDrift,
    });
  }

  // Scan js/**/*.js internal relative imports for split ES module singletons
  const jsFiles = walkJsFiles(path.join(rootDir, 'js'), { skipVendor: true });
  const jsImportMap = new Map();
  const sameFileJsMismatches = [];
  let totalJsImports = 0;
  let staleJsImports = 0;

  for (const file of jsFiles) {
    const relFrom = path.relative(rootDir, file).replace(/\\/g, '/');
    const src = fs.readFileSync(file, 'utf8');
    const hits = extractRelativeJsImports(src, file, rootDir);
    const perTarget = new Map();

    for (const h of hits) {
      totalJsImports++;
      const p = parseVersionTag(h.ver);
      if (p) allVersionNums.push(p.num);
      if (swBuildDate && h.ver !== swBuildDate) staleJsImports++;

      if (!perTarget.has(h.resolved)) perTarget.set(h.resolved, new Set());
      perTarget.get(h.resolved).add(h.ver);

      if (!jsImportMap.has(h.resolved)) jsImportMap.set(h.resolved, new Map());
      const vMap = jsImportMap.get(h.resolved);
      if (!vMap.has(h.ver)) vMap.set(h.ver, []);
      if (!vMap.get(h.ver).includes(relFrom)) vMap.get(h.ver).push(relFrom);
    }

    for (const [target, verSet] of perTarget.entries()) {
      if (verSet.size > 1) {
        const vers = [...verSet].sort(compareVersionTag);
        sameFileJsMismatches.push({ file: relFrom, target, vers });
      }
    }
  }

  for (const m of sameFileJsMismatches) {
    errors.push({
      code: 'SAME_FILE_JS_IMPORT_MISMATCH',
      message: `${m.file} imports ${m.target} with multiple URLs (${m.vers.join(', ')})`,
      item: m,
    });
  }

  const splitJsModules = [];
  for (const [target, vMap] of [...jsImportMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (vMap.size > 1) {
      splitJsModules.push({
        target,
        versions: [...vMap.entries()]
          .sort((a, b) => compareVersionTag(a[0], b[0]))
          .map(([ver, files]) => ({ ver, files })),
      });
    }
  }

  for (const s of splitJsModules) {
    const desc = s.versions.map((v) => `${v.ver} (${v.files.length})`).join(' | ');
    errors.push({
      code: 'SPLIT_JS_MODULE',
      message: `Split ES module singleton: ${s.target} imported with ${s.versions.length} URLs -> ${desc}`,
      item: s,
    });
  }

  if (staleJsImports > 0) {
    warnings.push({
      code: 'STALE_JS_IMPORT',
      message: `${staleJsImports}/${totalJsImports} relative JS import(s) differ from sw.js ${swBuildDate}.`,
    });
  }

  // Check HTML vs JS import version drift for same target module
  const htmlVsJsDrift = [];
  for (const [asset, htmlSet] of htmlJsVersions.entries()) {
    if (!jsImportMap.has(asset)) continue;
    const jsVers = [...jsImportMap.get(asset).keys()];
    const combined = new Set([...htmlSet, ...jsVers]);
    if (combined.size > 1) {
      htmlVsJsDrift.push({
        asset,
        html: [...htmlSet].sort(compareVersionTag),
        js: jsVers.sort(compareVersionTag),
      });
    }
  }
  if (htmlVsJsDrift.length > 0) {
    warnings.push({
      code: 'HTML_VS_JS_DRIFT',
      message: `${htmlVsJsDrift.length} module(s) have different ?v= in HTML vs js/ imports: ${htmlVsJsDrift.map((d) => d.asset).join(', ')}`,
      items: htmlVsJsDrift,
    });
  }

  // Preserve room.html key module snapshot
  const roomPath = path.join(rootDir, 'room.html');
  let roomKeyVersions = null;
  if (fs.existsSync(roomPath)) {
    const roomHtml = fs.readFileSync(roomPath, 'utf8');
    roomKeyVersions = {
      datagridJs: roomHtml.match(/datagrid\.js\?v=[^\s"']*/g) || [],
      studentManagementJs: roomHtml.match(/student-management\.js\?v=[^\s"']*/g) || [],
      adminCss: roomHtml.match(/admin(?:\.min)?\.css\?v=[^\s"']*/g) || [],
      appJs: roomHtml.match(/app\.js\?v=[^\s"']*/g) || [],
    };
  }

  const maxVersionNum = allVersionNums.length ? Math.max(...allVersionNums) : 0;

  return {
    ok: errors.length === 0,
    strictOk: errors.length === 0 && warnings.length === 0,
    swBuildDate,
    pwaVersion,
    maxVersionNum,
    counts: {
      swCssTotal: swCss.length,
      swCssStale: staleSwCss.length,
      swJsTotal: swJs.length,
      swJsStale: staleSwJs.length,
      htmlFilesWithVersions: htmlSummary.length,
      intraHtmlDuplicates: intraHtmlDuplicates.length,
      htmlCssDrift: htmlCssDrift.length,
      htmlJsDrift: htmlJsDrift.length,
      crossHtmlDrift: crossHtmlDrift.length,
      jsImportsTotal: totalJsImports,
      jsImportsStale: staleJsImports,
      sameFileJsMismatches: sameFileJsMismatches.length,
      splitJsModules: splitJsModules.length,
      htmlVsJsDrift: htmlVsJsDrift.length,
    },
    errors,
    warnings,
    roomKeyVersions,
    htmlSummary,
    intraHtmlDuplicates,
    crossHtmlDrift,
    splitJsModules,
    htmlVsJsDrift,
  };
}

export function printVersionAudit(result, { showHtml = false } = {}) {
  if (result.roomKeyVersions) {
    console.log('datagrid.js version:', result.roomKeyVersions.datagridJs);
    console.log('student-management.js version:', result.roomKeyVersions.studentManagementJs);
    console.log('admin.css version:', result.roomKeyVersions.adminCss);
    console.log('app.js version:', result.roomKeyVersions.appJs);
    console.log('');
  }

  console.log(`sw.js BUILD_DATE : ${result.swBuildDate}`);
  console.log(`js/pwa.js SW_VER : ${result.pwaVersion}`);
  if (result.counts) {
    console.log(`sw.js CSS ?v=    : ${result.counts.swCssTotal} total, ${result.counts.swCssStale} out of sync`);
    console.log(`sw.js JS ?v=     : ${result.counts.swJsTotal} total, ${result.counts.swJsStale} differing from BUILD_DATE`);
    console.log(`HTML ?v= files   : ${result.counts.htmlFilesWithVersions} file(s), ${result.counts.intraHtmlDuplicates} intra-file mismatch(es), ${result.counts.htmlCssDrift} CSS drift, ${result.counts.htmlJsDrift} JS drift`);
    console.log(`JS ES imports    : ${result.counts.jsImportsTotal} total, ${result.counts.splitJsModules} split singleton(s), ${result.counts.sameFileJsMismatches} same-file mismatch(es), ${result.counts.jsImportsStale} differing from BUILD_DATE`);
  }

  if (showHtml && result.htmlSummary?.length) {
    console.log('\nPer-file HTML ?v= summary:');
    for (const h of result.htmlSummary) {
      console.log(`  - ${h.file} (${h.tagCount} tags): ${h.versions.join(', ')}`);
    }
  }

  if (result.warnings.length > 0) {
    console.log('');
    for (const w of result.warnings) {
      console.warn(`⚠️  [${w.code}] ${w.message}`);
    }
    if (result.crossHtmlDrift?.length) {
      console.log('   Cross-HTML details:');
      for (const d of result.crossHtmlDrift) {
        const parts = d.versions.map((v) => `${v.ver} (${v.files.join(', ')})`).join(' | ');
        console.log(`     - ${d.asset}: ${parts}`);
      }
    }
  }

  if (result.errors.length > 0) {
    console.log('');
    for (const e of result.errors) {
      console.error(`❌ [${e.code}] ${e.message}`);
    }
  }
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
}

if (isDirectRun()) {
  const args = process.argv.slice(2);
  const isStrict = args.includes('--strict');
  const isJson = args.includes('--json');
  const showHtml = args.includes('--html');

  const result = auditVersions(process.cwd());
  if (isJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printVersionAudit(result, { showHtml });
    const passed = isStrict ? result.strictOk : result.ok;
    if (passed) {
      console.log(`\n✅ Version check PASSED${isStrict ? ' (strict)' : ''} (${result.swBuildDate}).`);
    } else if (!result.ok) {
      console.error(`\n❌ Version check FAILED with ${result.errors.length} error(s).`);
    } else {
      console.error(`\n❌ Version check FAILED (--strict) with ${result.warnings.length} warning(s).`);
    }
  }

  const passed = isStrict ? result.strictOk : result.ok;
  process.exit(passed ? 0 : 1);
}
