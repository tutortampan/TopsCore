// TopsCore LMS — Phase 1 Non-Destructive Exporter (Supabase -> Google Drive & Sheets)
// Read-only against Supabase: does NOT modify or delete any Supabase data.
// Usage:
//   node scripts/export_supabase_to_sheets.mjs           (exports local JSON/CSV snapshot)
//   node scripts/export_supabase_to_sheets.mjs --push    (also uploads Base64 photos & upserts to Apps Script Web App)

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { SUPABASE_CLOUD_URL, SUPABASE_CLOUD_ANON_KEY } from '../js/supabase.js';

if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const SUPABASE_URL = process.env.SUPABASE_URL || SUPABASE_CLOUD_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || SUPABASE_CLOUD_ANON_KEY;
const GAS_URL = process.env.TOPSCORE_GAS_URL || '';
const GAS_SECRET = process.env.TOPSCORE_GAS_SECRET || '';
const SHOULD_PUSH = process.argv.includes('--push');

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const SNAPSHOT_DIR = path.resolve('supabase/sheets_export_snapshot');
if (!fs.existsSync(SNAPSHOT_DIR)) {
  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
}

async function fetchPaged(table, columns) {
  const rows = [];
  let from = 0;
  const step = 1000;
  while (true) {
    const { data, error } = await sb.from(table).select(columns).range(from, from + step - 1);
    if (error) throw new Error(`[${table}] ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < step) break;
    from += step;
  }
  return rows;
}

async function postToGas(payload, retries = 3) {
  const body = JSON.stringify({ ...payload, secret: GAS_SECRET });
  const headers = { 'Content-Type': 'application/json' };

  for (let attempt = 0; attempt <= retries; attempt++) {
    // GAS Web Apps: POST is processed server-side, then a 302 redirect is returned
    // pointing to script.googleusercontent.com/macros/echo?... which serves the JSON
    // response body. That echo URL only accepts GET — the POST was already handled.
    let res = await fetch(GAS_URL, { method: 'POST', headers, body, redirect: 'manual' });

    if (res.status === 302 || res.status === 301) {
      const location = res.headers.get('location');
      if (!location) throw new Error('GAS redirect with no Location header');
      res = await fetch(location, { method: 'GET' });
    }

    const text = await res.text();
    if (!res.ok) {
      if (attempt < retries && (res.status >= 500 || res.status === 429)) {
        await new Promise(r => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      throw new Error(`GAS HTTP ${res.status} (${payload.action}): ${text.slice(0, 200)}`);
    }

    let json;
    try {
      json = JSON.parse(text);
    } catch {
      const titleMatch = text.match(/<title>([^<]+)<\/title>/i);
      const hint = titleMatch ? titleMatch[1] : text.slice(0, 200);
      if (attempt < retries) {
        console.warn(`  [Retry ${attempt + 1}/${retries}] ${payload.action} (${payload.studentName || ''}) returned non-JSON (${hint})`);
        await new Promise(r => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      throw new Error(`GAS returned non-JSON (${payload.action} - ${payload.studentName || ''}): ${hint}`);
    }

    if (!json.ok) throw new Error(`GAS Error (${payload.action}): ${json.error || 'Unknown'}`);
    return json;
  }
}

async function getFromGas(params) {
  const qs = new URLSearchParams({ ...params, secret: GAS_SECRET }).toString();
  const res = await fetch(`${GAS_URL}?${qs}`, { method: 'GET' });
  const text = await res.text();
  if (!res.ok) throw new Error(`GAS GET HTTP ${res.status}: ${text.slice(0, 200)}`);
  let json;
  try { json = JSON.parse(text); }
  catch { throw new Error(`GAS GET returned non-JSON: ${text.slice(0, 200)}`); }
  if (!json.ok) throw new Error(`GAS GET Error: ${json.error || 'Unknown'}`);
  return json;
}

function cleanFilePart(val) {
  return String(val || '').replace(/[\\/:*?"<>|]/g, '').trim();
}

async function main() {
  console.log('TopsCore Phase 1 Exporter (Read-Only)...');

  const [institutions, programs, batches, levels, tutors, classes, students] = await Promise.all([
    fetchPaged('institutions', 'id, name, code'),
    fetchPaged('programs', 'id, name, code, institution_id'),
    fetchPaged('batches', 'id, name, program_id, current_level_id, is_active'),
    fetchPaged('levels', 'id, name, level_number'),
    fetchPaged('tutor_profiles', 'id, full_name, gender, specialty, is_active, photo_url'),
    fetchPaged('classes', 'id, code, name, level_id, program_id, is_active'),
    fetchPaged(
      'students',
      'id, institution_id, program_id, batch_id, batch_joined_at, level_id, name, gender, birth_date, education, province, city, district, village, photo_url, photo_status, is_active, program_status, is_repeat, original_batch_id, pin_hash, created_at, updated_at, deleted_at'
    )
  ]);

  const instMap = new Map(institutions.map(i => [i.id, i]));
  const progMap = new Map(programs.map(p => [p.id, p]));
  const batchMap = new Map(batches.map(b => [b.id, b]));
  const levelMap = new Map(levels.map(l => [l.id, l]));

  const cecActive = [];
  const cecAlumni = [];
  const topActive = [];
  const topAlumni = [];

  // Pre-fetch existing Drive photo URLs from local cache & Sheets so we never re-upload already-stored photos
  const cachePath = path.join(SNAPSHOT_DIR, 'drive_photo_cache.json');
  const localPhotoCache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {};
  const existingPhotoMap = new Map(Object.entries(localPhotoCache));
  if (SHOULD_PUSH) {
    if (!GAS_URL || !GAS_SECRET) {
      throw new Error('Set TOPSCORE_GAS_URL and TOPSCORE_GAS_SECRET in .env before running with --push');
    }
    const targets = ['CEC_ACTIVE', 'CEC_ALUMNI', 'TOP_ACTIVE', 'TOP_ALUMNI'];
    const existingTabs = await Promise.all(
      targets.map(target => getFromGas({ action: 'readTab', target, tab: 'Students' }).catch(() => ({ rows: [] })))
    );
    for (const tabRes of existingTabs) {
      for (const r of (tabRes.rows || [])) {
        const url = String(r.photo_url || '');
        if (r.id && url.startsWith('http')) {
          existingPhotoMap.set(String(r.id), { photoUrl: url, fileName: r.photo_filename || '' });
        }
      }
    }
    console.log(`Loaded ${existingPhotoMap.size} existing Drive photo URLs (will skip re-upload).`);
  }

  let uploadedCount = 0;
  let skippedPhotoCount = 0;

  for (const s of students) {
    const inst = instMap.get(s.institution_id);
    const instCode = String(inst?.code || inst?.name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
    const progName = progMap.get(s.program_id)?.name || '';
    const batchName = batchMap.get(s.batch_id)?.name || '';
    const origBatchName = s.original_batch_id ? (batchMap.get(s.original_batch_id)?.name || '') : '';
    const levelNum = levelMap.get(s.level_id)?.level_number ?? '';

    let photoUrl = s.photo_url || '';
    let photoFilename = `${cleanFilePart(instCode)} ${cleanFilePart(progName)} ${cleanFilePart(batchName)} - ${cleanFilePart(s.name)}.jpg`;

    if (photoUrl.startsWith('data:image/svg+xml')) {
      // Skip inline SVG placeholder avatars (not real photos, not base64)
      photoUrl = '';
    } else if (SHOULD_PUSH && /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(photoUrl)) {
      const cached = existingPhotoMap.get(String(s.id));
      if (cached && cached.photoUrl) {
        photoUrl = cached.photoUrl;
        if (cached.fileName) photoFilename = cached.fileName;
        skippedPhotoCount++;
      } else {
        const uploaded = await postToGas({
          action: 'uploadPhoto',
          institution: instCode,
          program: progName,
          batch: batchName,
          studentName: s.name,
          base64: photoUrl
        });
        photoUrl = uploaded.photoUrl;
        photoFilename = uploaded.fileName;
        localPhotoCache[String(s.id)] = { photoUrl, fileName: photoFilename };
        fs.writeFileSync(cachePath, JSON.stringify(localPhotoCache, null, 2), 'utf8');
        uploadedCount++;
        if (uploadedCount % 10 === 0) {
          console.log(`Uploaded ${uploadedCount} photos (skipped ${skippedPhotoCount})...`);
        }
        // Throttle requests to avoid Google Apps Script burst rate limits
        await new Promise(r => setTimeout(r, 500));
        await new Promise(r => setTimeout(r, 400));
      }
    }

    // Skip soft-deleted records (merged duplicates/deleted)
    if (s.deleted_at) continue;

    const statusUpper = String(s.program_status || 'IN_PROGRESS').toUpperCase();
    const isAlumni = statusUpper === 'ALUMNI';
    const isActiveStudent = s.is_active !== false && statusUpper !== 'INACTIVE' && !isAlumni;
    if (!isAlumni && !isActiveStudent) continue;

    const row = {
      id: s.id,
      nis: '',
      institution: instCode,
      program: progName,
      batch: batchName,
      batch_joined_at: s.batch_joined_at || '',
      level: levelNum,
      name: s.name || '',
      nickname: '',
      photo_url: photoUrl,
      photo_filename: photoFilename,
      photo_status: s.photo_status || 'not_set',
      gender: s.gender || '',
      birth_place: '',
      birth_date: s.birth_date ? String(s.birth_date).slice(0, 10) : '',
      education: s.education || '',
      province: s.province || '',
      city: s.city || '',
      district: s.district || '',
      village: s.village || '',
      phone: '',
      parent_name: '',
      parent_phone: '',
      is_active: s.is_active !== false,
      program_status: s.program_status || 'IN_PROGRESS',
      is_repeat: Boolean(s.is_repeat),
      original_batch: origBatchName,
      pin_hash: s.pin_hash || '',
      created_at: s.created_at || '',
      updated_at: s.updated_at || '',
      deleted_at: s.deleted_at || ''
    };

    if (instCode === 'TOP') {
      if (isAlumni) topAlumni.push(row);
      else topActive.push(row);
    } else {
      if (isAlumni) cecAlumni.push(row);
      else cecActive.push(row);
    }
  }

  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'cec_students.json'), JSON.stringify(cecActive, null, 2), 'utf8');
  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'cec_alumni.json'), JSON.stringify(cecAlumni, null, 2), 'utf8');
  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'top_students.json'), JSON.stringify(topActive, null, 2), 'utf8');
  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'top_alumni.json'), JSON.stringify(topAlumni, null, 2), 'utf8');
  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'tutors.json'), JSON.stringify(tutors, null, 2), 'utf8');

  console.log(`Snapshot saved to ${SNAPSHOT_DIR}: CEC_ACTIVE=${cecActive.length}, CEC_ALUMNI=${cecAlumni.length}, TOP_ACTIVE=${topActive.length}, TOP_ALUMNI=${topAlumni.length}, Tutors=${tutors.length}`);

  if (SHOULD_PUSH) {
    if (!GAS_URL || !GAS_SECRET) {
      throw new Error('Set TOPSCORE_GAS_URL and TOPSCORE_GAS_SECRET in .env before running with --push');
    }
    const cecRes = await postToGas({ action: 'upsertStudents', institution: 'CEC', targetKey: 'CEC_ACTIVE', replace: true, rows: cecActive });
    const cecAluRes = await postToGas({ action: 'upsertStudents', institution: 'CEC', targetKey: 'CEC_ALUMNI', replace: true, rows: cecAlumni });
    const topRes = await postToGas({ action: 'upsertStudents', institution: 'TOP', targetKey: 'TOP_ACTIVE', replace: true, rows: topActive });
    const topAluRes = await postToGas({ action: 'upsertStudents', institution: 'TOP', targetKey: 'TOP_ALUMNI', replace: true, rows: topAlumni });
    const tutRes = await postToGas({ action: 'upsertTutors', rows: tutors });

    // Phase 2: Also sync Schedule & Venue from active classes
    const activeCountByProgLevel = new Map();
    for (const s of students) {
      if (s.is_active !== false && String(s.program_status || '').toUpperCase() !== 'INACTIVE') {
        const k = `${s.program_id}::${s.level_id}`;
        activeCountByProgLevel.set(k, (activeCountByProgLevel.get(k) || 0) + 1);
      }
    }
    const cecSchedule = [];
    const topSchedule = [];
    for (const c of classes) {
      const prog = progMap.get(c.program_id);
      const inst = prog ? instMap.get(prog.institution_id) : null;
      const instCode = String(inst?.code || inst?.name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
      const lvlNum = levelMap.get(c.level_id)?.level_number ?? '';
      const stuCount = activeCountByProgLevel.get(`${c.program_id}::${c.level_id}`) || 0;
      const isVocab3 = Number(lvlNum) === 3 && String(c.name || '').toUpperCase().includes('VOCAB');
      const sRow = {
        id: c.id,
        level: lvlNum,
        code: c.code || '',
        class_name: c.name || '',
        students: stuCount,
        status: c.is_active === false ? 'INACTIVE' : 'ACTIVE',
        passing_score: isVocab3 ? 70 : 60
      };
      if (instCode === 'TOP') topSchedule.push(sRow);
      else cecSchedule.push(sRow);
    }
    const cecSchedRes = await postToGas({ action: 'upsertSchedule', institution: 'CEC', rows: cecSchedule });
    const topSchedRes = await postToGas({ action: 'upsertSchedule', institution: 'TOP', rows: topSchedule });
    console.log('Push complete:', { cecRes, cecAluRes, topRes, topAluRes, tutRes, cecSchedRes, topSchedRes });
  }
}

main().catch(err => {
  console.error('Export failed:', err.message);
  process.exit(1);
});
