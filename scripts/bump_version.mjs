/**
 * scripts/bump_version.mjs
 *
 * Automated SW / PWA / CSS / HTML / ES-module version bump & sync utility for TopsCore LMS.
 * Reuses auditVersions() from scripts/check_versions.mjs as the single source of truth.
 *
 * Usage:
 *   npm.cmd run bump:check                  # Audit version sync (supports --strict, --html, --json)
 *   npm.cmd run bump -- --dry-run           # Preview next version & exact edits without writing
 *   npm.cmd run bump                        # Bump BUILD_DATE/SW_VERSION (+sw.js CSS & matching JS) & rebuild CSS
 *   npm.cmd run bump -- --unify-all         # Sync SW, PWA, HTML CSS/JS, and all relative JS imports together
 *   npm.cmd run bump -- --set 20261231_v480 # Set an explicit target version (guarded against downgrade)
 *   npm.cmd run bump -- --all-html          # Also sync .min.css?v= and .js?v= across root *.html files
 *   npm.cmd run bump -- --sync-dups         # Unify intra-HTML duplicate ?v= tags (newest wins)
 *   npm.cmd run bump -- --sync-sw-js        # Also sync all ./js/*.js?v= entries in sw.js
 *   npm.cmd run bump -- --sync-js-imports   # Also sync all relative static/dynamic JS imports in js/
 *   npm.cmd run bump -- --no-css            # Skip running scripts/build_admin_css.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  DYNAMIC_IMPORT_RE,
  STATIC_IMPORT_RE,
  VERSION_RE,
  auditVersions,
  compareVersionTag,
  parseVersionTag,
  printVersionAudit,
  stripJsCommentsPreserveLength,
  walkJsFiles,
} from './check_versions.mjs';

const ROOT = process.cwd();
const SW_PATH = path.join(ROOT, 'sw.js');
const PWA_PATH = path.join(ROOT, 'js', 'pwa.js');

const args = process.argv.slice(2);
const isCheck = args.includes('--check');
const isStrict = args.includes('--strict');
const isJson = args.includes('--json');
const showHtml = args.includes('--html');
const isDryRun = args.includes('--dry-run');
const unifyAll = args.includes('--unify-all');
const syncAllHtml = unifyAll || args.includes('--all-html');
const syncDups = unifyAll || args.includes('--sync-dups');
const syncSwJs = unifyAll || args.includes('--sync-sw-js');
const syncJsImports = unifyAll || args.includes('--sync-js-imports');
const skipCss = args.includes('--no-css');
const allowDowngrade = args.includes('--force');

function getFlagValue(flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return null;
  const val = args[idx + 1];
  if (!val || val.startsWith('--')) {
    console.error(`❌ Missing value after ${flag}`);
    process.exit(1);
  }
  return val;
}

if (isCheck) {
  const result = auditVersions(ROOT);
  if (isJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printVersionAudit(result, { showHtml });
    const passed = isStrict ? result.strictOk : result.ok;
    if (passed) {
      console.log(`\n✅ Version sync OK${isStrict ? ' (strict)' : ''} (${result.swBuildDate}).`);
    } else if (!result.ok) {
      console.error(`\n❌ Version sync FAILED with ${result.errors.length} error(s).`);
    } else {
      console.error(`\n❌ Version sync FAILED (--strict) with ${result.warnings.length} warning(s).`);
    }
  }
  const passed = isStrict ? result.strictOk : result.ok;
  process.exit(passed ? 0 : 1);
}

const swSrc = fs.readFileSync(SW_PATH, 'utf8');
const pwaSrc = fs.readFileSync(PWA_PATH, 'utf8');

const swMatch = swSrc.match(/const BUILD_DATE = '([^']+)';/);
const pwaMatch = pwaSrc.match(/const SW_VERSION = '([^']+)';/);

if (!swMatch || !pwaMatch) {
  console.error('❌ Could not parse BUILD_DATE in sw.js or SW_VERSION in js/pwa.js.');
  process.exit(1);
}

const currentSw = swMatch[1];
const currentPwa = pwaMatch[1];
const parsedSw = parseVersionTag(currentSw);
const parsedPwa = parseVersionTag(currentPwa);

if (!parsedSw || !parsedPwa) {
  console.error(`❌ Invalid version format: sw.js=${currentSw}, js/pwa.js=${currentPwa} (expected YYYYMMDD_vNNN).`);
  process.exit(1);
}

const preAudit = auditVersions(ROOT);
const explicitVersion = getFlagValue('--set');
let nextVersion;

if (explicitVersion) {
  if (!VERSION_RE.test(explicitVersion)) {
    console.error(`❌ Invalid --set version "${explicitVersion}" (expected YYYYMMDD_vNNN).`);
    process.exit(1);
  }
  const highestCurrent = compareVersionTag(currentSw, currentPwa) >= 0 ? currentSw : currentPwa;
  if (!allowDowngrade && compareVersionTag(explicitVersion, highestCurrent) <= 0) {
    console.error(`❌ Target version "${explicitVersion}" is not newer than current "${highestCurrent}" (pass --force to override).`);
    process.exit(1);
  }
  nextVersion = explicitVersion;
} else {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const highestNum = Math.max(parsedSw.num, parsedPwa.num, preAudit.maxVersionNum || 0);
  nextVersion = `${yyyy}${mm}${dd}_v${highestNum + 1}`;
}

const oldVersions = new Set([currentSw, currentPwa]);

// 1. Prepare sw.js update
let swCssCount = 0;
let swJsCount = 0;
let nextSw = swSrc
  .replace(/const BUILD_DATE = '\d{8}_v\d+';/, `const BUILD_DATE = '${nextVersion}';`)
  .replace(/(\.min\.css\?v=)\d{8}_v\d+/g, (_, prefix) => {
    swCssCount++;
    return `${prefix}${nextVersion}`;
  });

if (syncSwJs) {
  nextSw = nextSw.replace(/(\.js\?v=)[^'"]+/g, (_, prefix) => {
    swJsCount++;
    return `${prefix}${nextVersion}`;
  });
} else {
  for (const oldVer of oldVersions) {
    const escaped = oldVer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    nextSw = nextSw.replace(new RegExp(`(\\.js\\?v=)${escaped}`, 'g'), (_, prefix) => {
      swJsCount++;
      return `${prefix}${nextVersion}`;
    });
  }
}

// 2. Prepare js/pwa.js update (updated in-memory before optional import rewriting so we never overwrite SW_VERSION)
let nextPwa = pwaSrc.replace(
  /const SW_VERSION = '\d{8}_v\d+';/,
  `const SW_VERSION = '${nextVersion}';`
);

// 3. Optional HTML updates (--all-html and/or --sync-dups)
const htmlUpdates = [];
const dupsByFile = new Map();
if (syncDups) {
  for (const dup of preAudit.intraHtmlDuplicates || []) {
    if (!dupsByFile.has(dup.file)) dupsByFile.set(dup.file, []);
    dupsByFile.get(dup.file).push(dup);
  }
}

if (syncAllHtml || syncDups) {
  const htmlFiles = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')).sort();
  for (const file of htmlFiles) {
    const full = path.join(ROOT, file);
    const original = fs.readFileSync(full, 'utf8');
    let updated = original;
    let cssCount = 0;
    let jsCount = 0;
    const dupFixes = [];

    if (syncAllHtml) {
      updated = updated.replace(/(\.min\.css\?v=)\d{8}_v\d+/g, (_, prefix) => {
        cssCount++;
        return `${prefix}${nextVersion}`;
      });
      updated = updated.replace(/(\.js\?v=)[^'"]+/g, (_, prefix) => {
        jsCount++;
        return `${prefix}${nextVersion}`;
      });
    }

    if (syncDups && !syncAllHtml && dupsByFile.has(file)) {
      for (const dup of dupsByFile.get(file)) {
        const escapedAsset = dup.asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`((?:href|src)=["'](?:\\./)?${escapedAsset}\\?v=)([^"']+)(["'])`, 'g');
        updated = updated.replace(re, (_, prefix, ver, quote) => {
          if (ver !== dup.suggested) {
            dupFixes.push(`${dup.asset}: ${ver} -> ${dup.suggested}`);
          }
          return `${prefix}${dup.suggested}${quote}`;
        });
      }
    }

    if (updated !== original) {
      htmlUpdates.push({ file, full, updated, cssCount, jsCount, dupFixes });
    }
  }
}

// 4. Optional JS ES module import updates (--sync-js-imports)
// Safely rewrites only non-comment static `from`/`import` and dynamic `import()` relative .js specs.
function rewriteRelativeJsImports(src, targetVer) {
  const masked = stripJsCommentsPreserveLength(src);
  const replacements = [];
  for (const re of [STATIC_IMPORT_RE, DYNAMIC_IMPORT_RE]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(masked)) !== null) {
      const fullSpec = m[2];
      const specStart = m.index + m[1].length;
      const specEnd = specStart + fullSpec.length;
      const cleanPath = fullSpec.split('?')[0];
      const newSpec = `${cleanPath}?v=${targetVer}`;
      if (newSpec !== fullSpec) {
        replacements.push({ start: specStart, end: specEnd, newSpec });
      }
    }
  }
  if (replacements.length === 0) return { updated: src, count: 0 };
  replacements.sort((a, b) => b.start - a.start);
  let out = src;
  for (const r of replacements) {
    out = out.slice(0, r.start) + r.newSpec + out.slice(r.end);
  }
  return { updated: out, count: replacements.length };
}

const jsImportUpdates = [];
let pwaJsImportCount = 0;
if (syncJsImports) {
  const pwaResolved = path.resolve(PWA_PATH);
  for (const full of walkJsFiles(path.join(ROOT, 'js'), { skipVendor: true })) {
    if (path.resolve(full) === pwaResolved) {
      const { updated, count } = rewriteRelativeJsImports(nextPwa, nextVersion);
      if (count > 0) {
        nextPwa = updated;
        pwaJsImportCount = count;
      }
      continue;
    }
    const original = fs.readFileSync(full, 'utf8');
    const { updated, count } = rewriteRelativeJsImports(original, nextVersion);
    if (count > 0) {
      jsImportUpdates.push({
        file: path.relative(ROOT, full).replace(/\\/g, '/'),
        full,
        updated,
        count,
      });
    }
  }
}

const totalJsImportTags = jsImportUpdates.reduce((acc, u) => acc + u.count, 0) + pwaJsImportCount;
const totalJsImportFiles = jsImportUpdates.length + (pwaJsImportCount > 0 ? 1 : 0);
const plan = {
  current: { sw: currentSw, pwa: currentPwa },
  target: nextVersion,
  dryRun: isDryRun,
  swCssUpdated: swCssCount,
  swJsUpdated: swJsCount,
  htmlFiles: htmlUpdates.map((h) => ({
    file: h.file,
    cssTags: h.cssCount,
    jsTags: h.jsCount,
    dupFixes: h.dupFixes,
  })),
  jsImportFiles: totalJsImportFiles,
  jsImportTags: totalJsImportTags,
  runBuildCss: !skipCss,
};

if (isDryRun) {
  if (isJson) {
    console.log(JSON.stringify(plan, null, 2));
  } else {
    console.log(`Current: sw.js=${currentSw}, js/pwa.js=${currentPwa} (max=${preAudit.maxVersionNum})`);
    console.log(`Target : ${nextVersion} (dry-run)`);
    console.log(`Would update: sw.js (${swCssCount} CSS, ${swJsCount} JS tags), js/pwa.js (SW_VERSION)`);
    if (htmlUpdates.length > 0) {
      console.log(`Would update ${htmlUpdates.length} HTML file(s):`);
      for (const h of htmlUpdates) {
        const extras = [];
        if (h.cssCount) extras.push(`${h.cssCount} CSS`);
        if (h.jsCount) extras.push(`${h.jsCount} JS`);
        if (h.dupFixes.length) extras.push(`dup-fix: ${h.dupFixes.join('; ')}`);
        console.log(`  - ${h.file} (${extras.join(', ')})`);
      }
    }
    if (totalJsImportFiles > 0) {
      console.log(`Would update ${totalJsImportTags} relative JS import(s) across ${totalJsImportFiles} file(s).`);
    }
    console.log(skipCss ? 'Would skip build:css (--no-css).' : 'Would run scripts/build_admin_css.mjs.');
  }
  process.exit(0);
}

fs.writeFileSync(SW_PATH, nextSw, 'utf8');
fs.writeFileSync(PWA_PATH, nextPwa, 'utf8');
for (const h of htmlUpdates) {
  fs.writeFileSync(h.full, h.updated, 'utf8');
}
for (const j of jsImportUpdates) {
  fs.writeFileSync(j.full, j.updated, 'utf8');
}

if (!isJson) {
  console.log(`✅ Updated sw.js (${swCssCount} CSS, ${swJsCount} JS tags) & js/pwa.js -> ${nextVersion}`);
  if (htmlUpdates.length > 0) {
    console.log(`✅ Updated ${htmlUpdates.length} HTML file(s): ${htmlUpdates.map((h) => h.file).join(', ')}`);
  }
  if (totalJsImportFiles > 0) {
    console.log(`✅ Updated ${totalJsImportTags} relative JS import(s) across ${totalJsImportFiles} file(s).`);
  }
}

if (!skipCss) {
  const res = spawnSync(process.execPath, ['scripts/build_admin_css.mjs'], {
    stdio: isJson ? 'pipe' : 'inherit',
  });
  if (res.status !== 0) {
    console.error('❌ build_admin_css.mjs failed after bump.');
    process.exit(res.status ?? 1);
  }
}

const postAudit = auditVersions(ROOT);
if (isJson) {
  console.log(JSON.stringify({ ...plan, dryRun: false, postAudit }, null, 2));
} else if (!postAudit.ok) {
  console.error('\n❌ Post-bump audit detected error(s):');
  printVersionAudit(postAudit);
  process.exit(1);
} else {
  console.log(`✅ Post-bump audit OK (${postAudit.swBuildDate}, ${postAudit.warnings.length} warning(s)).`);
}

process.exit(postAudit.ok ? 0 : 1);
