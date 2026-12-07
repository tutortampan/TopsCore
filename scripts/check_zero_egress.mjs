/**
 * check_zero_egress.mjs
 *
 * Automated Zero-Egress & Supabase Quota Protection Guard (AGENTS.md §0.1.1).
 * Verifies in <50ms that no forbidden polling, Realtime WebSocket, audio blob,
 * uncached tests.payload forceRefresh, or site_settings select('*') patterns exist.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function read(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required file: ${relPath}`);
  }
  return fs.readFileSync(full, 'utf8');
}

const checks = [
  {
    name: 'Tutor Desk: Zero focus/visibilitychange auto-refetch & Zero Realtime WebSocket',
    file: 'js/tutor.js',
    forbid: [
      { pattern: /\.channel\s*\(/, reason: 'Realtime WebSocket channel() is forbidden in Tutor Desk' },
      { pattern: /window\.addEventListener\s*\(\s*['"]focus['"]/, reason: 'window.focus auto-refetch is forbidden in Tutor Desk' },
      { pattern: /document\.addEventListener\s*\(\s*['"]visibilitychange['"]/, reason: 'visibilitychange auto-refetch is forbidden in Tutor Desk' },
      { pattern: /from\(['"]tutor_profiles['"]\)\.select\([^)]*photo_url/, reason: 'tutor_profiles.photo_url must not be fetched in Tutor Desk loadMasterData()' }
    ]
  },
  {
    name: 'Test Engine: Zero 15s mid-exam heartbeat polling & Zero customSoundB64 playback',
    file: 'js/test.js',
    forbid: [
      { pattern: /_sessionHeartbeatTimer\s*=\s*setInterval/, reason: 'Periodic mid-exam attempts polling is forbidden' },
      { pattern: /securityConfig\.customSoundB64/, reason: 'Supabase customSoundB64 playback is forbidden; use Web Audio API only' }
    ]
  },
  {
    name: 'API & Admin Desk: Zero anti_cheat_custom_sound_b64 & Zero site_settings.select("*")',
    file: 'js/api.js',
    forbid: [
      { pattern: /anti_cheat_custom_sound_b64/, reason: 'getSecuritySettings() must not query anti_cheat_custom_sound_b64' }
    ]
  },
  {
    name: 'Admin Desk: Zero site_settings.select("*") & Zero custom audio Base64 upload',
    file: 'js/admin/desk.js',
    forbid: [
      { pattern: /from\(['"]site_settings['"]\)\.select\(\s*['"]\*['"]\s*\)/, reason: 'site_settings.select("*") is forbidden' },
      { pattern: /anti_cheat_custom_sound_b64['"]\s*,\s*value:/, reason: 'Upserting anti_cheat_custom_sound_b64 is forbidden' }
    ]
  },
  {
    name: 'System Architecture: Zero site_settings.select("*")',
    file: 'js/admin/system-architecture.js',
    forbid: [
      { pattern: /from\(['"]site_settings['"]\)\.select\(\s*['"]\*['"]\s*\)/, reason: 'site_settings.select("*") is forbidden' }
    ]
  },
  {
    name: 'Admin App: Zero forceRefresh=true or select("*") on tests.payload',
    file: 'js/admin/app.js',
    forbid: [
      { pattern: /adminFetchAll\(\s*['"]tests['"][^;]*,\s*\{\s*\}\s*,\s*true\s*\)/, reason: 'Uncached forceRefresh=true on tests.payload is forbidden' },
      { pattern: /adminFetchAll\(\s*['"]tests['"]\s*\)/, reason: 'Unscoped adminFetchAll("tests") select("*") is forbidden' }
    ]
  },
  {
    name: 'Avatar Engine: Zero Supabase Storage (student-avatars) uploads',
    file: 'js/utils/avatar-engine.js',
    forbid: [
      { pattern: /student-avatars/, reason: 'Supabase Storage bucket student-avatars is forbidden; use Google Drive Bridge' },
      { pattern: /\.storage\.from\s*\(/, reason: 'Supabase Storage uploads are forbidden in avatar-engine.js' }
    ]
  },
  {
    name: 'Performance SSOT (DECISION-098): Zero forced-reflow scrollWidth loop in autoFitStudentNames',
    file: 'js/api.js',
    forbid: [
      { pattern: /el\.scrollWidth\s*>\s*el\.clientWidth/, reason: 'autoFitStudentNames must use Canvas measureSmartNameTextPx, never DOM scrollWidth reflow loops' }
    ]
  },
  {
    name: 'Performance SSOT (DECISION-098): No eager html2pdf or unminified style.css in room.html',
    file: 'room.html',
    forbid: [
      { pattern: /html2pdf\.bundle\.min\.js/, reason: 'html2pdf (885 KB) must be lazy-loaded on export, never eagerly in room.html' },
      { pattern: /href=["']css\/style\.css/, reason: 'room.html must load css/style.min.css' }
    ]
  },
  {
    name: 'Performance SSOT (DECISION-098): No unminified core CSS in desk.html',
    file: 'desk.html',
    forbid: [
      { pattern: /href=["']css\/(?:style|tutor)\.css/, reason: 'desk.html must load css/style.min.css and css/tutor.min.css' }
    ]
  },
  {
    name: 'Performance SSOT (DECISION-098): No unminified core CSS in lobby.html',
    file: 'lobby.html',
    forbid: [
      { pattern: /href=["']css\/(?:style|dashboard)\.css/, reason: 'lobby.html must load css/style.min.css and css/dashboard.min.css' }
    ]
  },
  {
    name: 'Performance SSOT (DECISION-098): Scoped Class Hub queries (tests, vocab_vault, sidebar classes)',
    file: 'js/admin/app.js',
    forbid: [
      { pattern: /adminFetchAll\('classes'[^)]*\{\s*is_active:\s*true\s*\},\s*true\)/, reason: 'loadSidebarClasses must not bypass cache with forceRefresh=true on every boot' }
    ],
    require: [
      { pattern: /const testFilters = initialClassId \? \{ class_id: initialClassId \} : \{\};/, reason: 'renderClassHub must scope tests query to initialClassId when known' },
      { pattern: /if \(!isVocab\) return \[\];/, reason: 'renderClassHub must skip vocabulary_vault for non-vocabulary classes' },
      { pattern: /vaultFilters = \(classLevelNum != null/, reason: 'renderClassHub must scope vocabulary_vault by target_level when known' }
    ]
  },
  {
    name: 'Performance SSOT (DECISION-098): Cached fetchClassTestSettings in api.js',
    file: 'js/api.js',
    forbid: [],
    require: [
      { pattern: /const _classTestSettingsCache = new Map\(\);/, reason: 'fetchClassTestSettings must use in-memory TTL + in-flight cache' }
    ]
  }
];

let failed = 0;
console.log('🛡️  Running Zero-Egress & Supabase Quota Protection Guard...');

for (const check of checks) {
  const src = read(check.file);
  const violations = [];
  for (const rule of (check.forbid || [])) {
    if (rule.pattern.test(src)) {
      violations.push(rule.reason);
    }
  }
  for (const rule of (check.require || [])) {
    if (!rule.pattern.test(src)) {
      violations.push(rule.reason);
    }
  }
  if (violations.length > 0) {
    failed++;
    console.error(`  ✘ ${check.name} (${check.file}):`);
    for (const v of violations) {
      console.error(`      - ${v}`);
    }
  } else {
    console.log(`  ✔ ${check.name}`);
  }
}

if (failed > 0) {
  console.error(`\n❌ Zero-Egress Guard failed with ${failed} violation(s). See AGENTS.md §0.1.1.`);
  process.exit(1);
}

console.log('✅ Zero-Egress Guard passed (0 violations).');
