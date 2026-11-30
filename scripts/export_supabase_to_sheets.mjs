// TopsCore LMS — Master Exporter v2 (Supabase -> Google Drive Batch Folders & Master Data)
// Read-only against Supabase: does NOT modify or delete any Supabase data.
// Usage:
//   node scripts/export_supabase_to_sheets.mjs           (saves local JSON snapshot)
//   node scripts/export_supabase_to_sheets.mjs --push    (reorganizes Drive, populates Batch + Master Sheets, cleans legacy)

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
const SKIP_CLEANUP = process.argv.includes('--no-cleanup');
const SKIP_PHOTOS = process.argv.includes('--skip-photos');

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const SNAPSHOT_DIR = path.resolve('supabase/sheets_export_snapshot');
if (!fs.existsSync(SNAPSHOT_DIR)) fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });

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
    try { json = JSON.parse(text); }
    catch {
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      throw new Error(`GAS returned non-JSON (${payload.action}): ${text.slice(0, 200)}`);
    }
    if (!json.ok) throw new Error(`GAS Error (${payload.action}): ${json.error || 'Unknown'}`);
    return json;
  }
}

function cleanFilePart(val) {
  return String(val || '').replace(/[\\/:*?"<>|]/g, '').trim();
}

function extractDriveFileId(url) {
  const m = String(url || '').match(/\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : '';
}

async function main() {
  console.log('TopsCore Exporter v2 (Batch Folders + 2-Tier Headers)...');

  const [institutions, programs, batches, levels, tutors, classes, students, assessments] = await Promise.all([
    fetchPaged('institutions', 'id, name, code'),
    fetchPaged('programs', 'id, name, code, institution_id'),
    fetchPaged('batches', 'id, name, program_id, current_level_id, is_active'),
    fetchPaged('levels', 'id, name, level_number'),
    fetchPaged('tutor_profiles', 'id, full_name, gender, specialty, is_active, photo_url'),
    fetchPaged('classes', 'id, code, name, level_id, program_id, is_active, deleted_at'),
    fetchPaged(
      'students',
      'id, nis, institution_id, program_id, batch_id, batch_joined_at, level_id, name, nickname, gender, birth_date, education, province, city, district, village, photo_url, photo_status, is_active, program_status, is_repeat, original_batch_id, pin_hash, created_at, updated_at, deleted_at'
    ),
    fetchPaged('student_academic_assessments', 'student_id, step_level, subject_code, assessment_key, percentage, raw_score')
  ]);

  const instMap = new Map(institutions.map(i => [i.id, i]));
  const progMap = new Map(programs.map(p => [p.id, p]));
  const batchMap = new Map(batches.map(b => [b.id, b]));
  const levelMap = new Map(levels.map(l => [l.id, l]));

  const cecStudents = [];
  const topStudents = [];
  const photoMoves = [];
  const stuLookup = new Map();

  for (const s of students) {
    const inst = instMap.get(s.institution_id);
    const instCode = String(inst?.code || inst?.name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
    const progName = progMap.get(s.program_id)?.name || '';
    const batchName = batchMap.get(s.batch_id)?.name || '';
    if (batchName === '999' || progName === 'English Explorer') continue; // Excluded dummy/test batches

    const origBatchName = s.original_batch_id ? (batchMap.get(s.original_batch_id)?.name || '') : '';
    const levelNum = levelMap.get(s.level_id)?.level_number ?? '';

    let photoUrl = s.photo_url || '';
    if (photoUrl.startsWith('data:image/svg+xml')) photoUrl = '';
    const photoFilename = `${cleanFilePart(instCode)} ${cleanFilePart(progName)} ${cleanFilePart(batchName)} - ${cleanFilePart(s.name)}.jpg`;

    const driveFileId = extractDriveFileId(photoUrl);
    if (driveFileId) {
      photoMoves.push({
        fileId: driveFileId,
        institution: instCode,
        program: progName,
        batch: batchName,
        newName: photoFilename
      });
    }

    const row = {
      id: s.id,
      nis: s.nis || '',
      institution: instCode,
      program: progName,
      batch: batchName,
      batch_joined_at: s.batch_joined_at || '',
      level: levelNum,
      name: s.name || '',
      nickname: s.nickname || '',
      photo_url: photoUrl,
      photo_filename: photoFilename,
      photo_status: s.photo_status || 'not_set',
      gender: s.gender || '',
      birth_place: s.birth_place || '',
      birth_date: s.birth_date || '',
      education: s.education || '',
      province: s.province || '',
      city: s.city || '',
      district: s.district || '',
      village: s.village || '',
      phone: s.phone || '',
      parent_name: s.parent_name || '',
      parent_phone: s.parent_phone || '',
      is_active: s.is_active !== false,
      program_status: s.program_status || 'IN_PROGRESS',
      is_repeat: Boolean(s.is_repeat),
      original_batch: origBatchName,
      pin_hash: s.pin_hash || '',
      created_at: s.created_at || '',
      updated_at: s.updated_at || '',
      deleted_at: s.deleted_at || ''
    };

    stuLookup.set(s.id, row);
    if (instCode === 'TOP') topStudents.push(row);
    else cecStudents.push(row);
  }

  // Sort deterministically: Program -> Batch -> Level -> Name A-Z
  const sortStu = (a, b) =>
    a.program.localeCompare(b.program) ||
    a.batch.localeCompare(b.batch, undefined, { numeric: true }) ||
    (Number(a.level || 999) - Number(b.level || 999)) ||
    a.name.localeCompare(b.name);
  cecStudents.sort(sortStu);
  topStudents.sort(sortStu);

  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'cec_students.json'), JSON.stringify(cecStudents, null, 2), 'utf8');
  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'top_students.json'), JSON.stringify(topStudents, null, 2), 'utf8');
  fs.writeFileSync(path.join(SNAPSHOT_DIR, 'tutors.json'), JSON.stringify(tutors, null, 2), 'utf8');
  console.log(`Snapshot saved: CEC=${cecStudents.length}, TOP=${topStudents.length}, Photos=${photoMoves.length}, Tutors=${tutors.length}`);

  if (!SHOULD_PUSH) return;
  if (!GAS_URL || !GAS_SECRET) throw new Error('Set TOPSCORE_GAS_URL and TOPSCORE_GAS_SECRET in .env');

  // 1. Move & rename existing Drive photos into <Inst>/<Program>/<Batch>/Photos/
  if (!SKIP_PHOTOS) {
    for (let i = 0; i < photoMoves.length; i += 40) {
      const res = await postToGas({ action: 'reorganizePhotos', moves: photoMoves.slice(i, i + 40) });
      console.log(`Reorganized photos ${i}-${i + 40}:`, res);
    }
  }

  // 2. Push Students into per-Batch Spreadsheets (group by batch so each GAS call stays fast)
  const batchLinksAll = { CEC: [], TOP: [] };
  for (const [instCode, list] of [['CEC', cecStudents], ['TOP', topStudents]]) {
    const byBatch = new Map();
    for (const r of list) {
      const k = `${r.program}::${r.batch}`;
      if (!byBatch.has(k)) byBatch.set(k, []);
      byBatch.get(k).push(r);
    }
    for (const [k, rows] of byBatch.entries()) {
      const res = await postToGas({ action: 'upsertStudents', institution: instCode, rows });
      console.log(`Batch ${instCode} ${k}:`, { inserted: res.inserted, updated: res.updated });
      if (res.batches) batchLinksAll[instCode].push(...res.batches);
    }
  }

  // 3. Push Master Data (Batches index, Tutors, Schedule & Venue)
  for (const instCode of ['CEC', 'TOP']) {
    const masterBatches = batchLinksAll[instCode].map(b => {
      const list = (instCode === 'CEC' ? cecStudents : topStudents).filter(s => s.program === b.program && s.batch === b.batch);
      const anyActive = list.some(s => s.is_active && s.program_status !== 'GRADUATED');
      const maxLvl = Math.max(...list.map(s => Number(s.level || 0)));
      return {
        id: `${instCode}_${b.program}_${b.batch}`,
        institution: instCode,
        program: b.program,
        batch: b.batch,
        current_level: maxLvl === 99 ? 'Alumni (X)' : `Level ${maxLvl}`,
        students: b.count,
        status: anyActive ? 'ACTIVE' : 'ALUMNI',
        folder_url: b.folder_url,
        sheet_url: b.sheet_url
      };
    });
    await postToGas({ action: 'upsertMasterBatches', institution: instCode, rows: masterBatches });
  }
  await postToGas({ action: 'upsertTutors', rows: tutors });

  // Schedule & Venue (exclude soft-deleted classes)
  const activeCountByProgLevel = new Map();
  for (const s of students) {
    if (s.is_active !== false && String(s.program_status || '').toUpperCase() !== 'INACTIVE') {
      const k = `${s.program_id}::${s.level_id}`;
      activeCountByProgLevel.set(k, (activeCountByProgLevel.get(k) || 0) + 1);
    }
  }
  const cecSched = [];
  const topSched = [];
  for (const c of classes) {
    if (c.deleted_at || !c.program_id) continue;
    const prog = progMap.get(c.program_id);
    const inst = prog ? instMap.get(prog.institution_id) : null;
    const instCode = String(inst?.code || inst?.name || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
    const lvlNum = levelMap.get(c.level_id)?.level_number ?? '';
    const isVocab3 = Number(lvlNum) === 3 && String(c.name || '').toUpperCase().includes('VOCAB');
    const row = {
      id: c.id,
      level: lvlNum,
      code: c.code || '',
      class_name: c.name || '',
      students: activeCountByProgLevel.get(`${c.program_id}::${c.level_id}`) || 0,
      status: c.is_active === false ? 'INACTIVE' : 'ACTIVE',
      passing_score: isVocab3 ? 70 : 60
    };
    if (instCode === 'TOP') topSched.push(row);
    else cecSched.push(row);
  }
  await postToGas({ action: 'upsertSchedule', institution: 'CEC', rows: cecSched });
  await postToGas({ action: 'upsertSchedule', institution: 'TOP', rows: topSched });

  // 4. Push Historical Grades per Batch
  const gradeGroups = new Map();
  for (const a of assessments) {
    const st = stuLookup.get(a.student_id);
    if (!st) continue;
    const step = Number(a.step_level || 1);
    const gKey = `${st.institution}::${step}::${st.program}::${st.batch}`;
    if (!gradeGroups.has(gKey)) gradeGroups.set(gKey, new Map());
    const byStu = gradeGroups.get(gKey);
    if (!byStu.has(st.id)) {
      byStu.set(st.id, {
        student_id: st.id,
        batch: st.batch,
        level: st.level,
        name: st.name,
        program: st.program,
        fields: {}
      });
    }
    const subj = String(a.subject_code || '').toUpperCase();
    const key = String(a.assessment_key || '');
    const prefix = subj.includes('STORY') ? 'Story'
      : subj.includes('GRAMMAR') ? 'Grammar'
      : subj.includes('SPEAK') ? 'Speaking'
      : subj.includes('GFS') ? 'GFS'
      : subj.includes('PRON') ? 'Pronunciation'
      : subj.includes('VOCAB') ? 'Vocab'
      : subj;
    const normKey = key.replace(/^W([1-4])$/i, 'Week $1');
    const colKey = `${prefix} ${normKey}`.trim();
    const val = a.percentage !== null && a.percentage !== undefined ? Math.round(Number(a.percentage) * 10) / 10 : a.raw_score;
    byStu.get(st.id).fields[colKey] = val;
  }

  for (const [gKey, byStu] of gradeGroups.entries()) {
    const [instCode, stepStr, prog, batch] = gKey.split('::');
    const step = Number(stepStr);
    const rows = Array.from(byStu.values());
    const action = (instCode === 'CEC' && step === 99) ? 'upsertFinalEvaluation' : 'upsertGrades';
    for (let i = 0; i < rows.length; i += 60) {
      const res = await postToGas({ action, institution: instCode, stepLevel: step, rows: rows.slice(i, i + 60) });
      console.log(`Grades ${instCode} ${prog} ${batch} Step${step}:`, res);
    }
  }

  // 5. Trash 4 legacy flat Spreadsheets & old TopsCore_Photos folder
  if (!SKIP_CLEANUP) {
    const cleanRes = await postToGas({ action: 'cleanupLegacy' });
    console.log('Legacy cleanup:', cleanRes);
  }
}

main().catch(err => {
  console.error('Export failed:', err.message);
  process.exit(1);
});
