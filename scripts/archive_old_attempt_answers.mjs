// TopsCore LMS — Archive Old/Alumni `attempt_answers` to Google Drive JSON
// Usage:
//   node scripts/archive_old_attempt_answers.mjs           (uploads JSON to Drive only; safe dry-archive)
//   node scripts/archive_old_attempt_answers.mjs --prune   (uploads JSON to Drive AND deletes archived rows from Supabase)
//   node scripts/archive_old_attempt_answers.mjs --days=30 --prune

import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const GAS_URL = process.env.TOPSCORE_GAS_URL;
const GAS_SECRET = process.env.TOPSCORE_GAS_SECRET;
const SHOULD_PRUNE = process.argv.includes('--prune');
const daysArg = process.argv.find(a => a.startsWith('--days='));
const DAYS = daysArg ? Number(daysArg.split('=')[1]) : 30;

async function postToGas(payload) {
  const body = JSON.stringify({ ...payload, secret: GAS_SECRET });
  let res = await fetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, redirect: 'manual' });
  if (res.status === 302 || res.status === 301) {
    res = await fetch(res.headers.get('location'), { method: 'GET' });
  }
  const text = await res.text();
  const json = JSON.parse(text);
  if (!json.ok) throw new Error(json.error || 'GAS error');
  return json;
}

async function fetchPaged(table, cols) {
  const rows = [];
  let from = 0;
  while (true) {
    const { data, error } = await sb.from(table).select(cols).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < 1000) break;
    from += 1000;
  }
  return rows;
}

async function main() {
  if (!GAS_URL || !GAS_SECRET) throw new Error('Missing TOPSCORE_GAS_URL or TOPSCORE_GAS_SECRET in .env');

  const cutoffMs = Date.now() - DAYS * 86400000;
  const [students, attempts] = await Promise.all([
    fetchPaged('students', 'id, name, is_active, program_status'),
    fetchPaged('attempts', 'id, student_id, test_id, created_at')
  ]);

  const alumniIds = new Set(
    students.filter(s => s.is_active === false || String(s.program_status || '').toUpperCase() === 'GRADUATED').map(s => s.id)
  );
  const stuNameMap = new Map(students.map(s => [s.id, s.name]));

  const targetAttempts = attempts.filter(a => alumniIds.has(a.student_id) || new Date(a.created_at).getTime() < cutoffMs);
  const targetAttemptIds = targetAttempts.map(a => a.id);
  console.log(`Found ${targetAttemptIds.length} archivable attempts (Alumni/Inactive or >${DAYS}d).`);

  if (targetAttemptIds.length === 0) {
    console.log('Nothing to archive.');
    return;
  }

  const allAnswers = [];
  for (let i = 0; i < targetAttemptIds.length; i += 100) {
    const chunkIds = targetAttemptIds.slice(i, i + 100);
    const { data, error } = await sb.from('attempt_answers').select('*').in('attempt_id', chunkIds);
    if (error) throw new Error(error.message);
    if (data) allAnswers.push(...data);
  }
  console.log(`Loaded ${allAnswers.length} attempt_answers rows to archive.`);

  if (allAnswers.length === 0) {
    console.log('No attempt_answers rows found for those attempts.');
    return;
  }

  const dateTag = new Date().toISOString().slice(0, 10);
  const chunkSize = 500;
  const archivedIds = [];

  for (let i = 0; i < allAnswers.length; i += chunkSize) {
    const chunk = allAnswers.slice(i, i + chunkSize).map(r => ({
      ...r,
      student_name: stuNameMap.get(targetAttempts.find(a => a.id === r.attempt_id)?.student_id) || ''
    }));
    const part = Math.floor(i / chunkSize) + 1;
    const fileName = `Attempt_Archive_${dateTag}_part${part}.json`;
    const res = await postToGas({ action: 'archiveAttemptAnswers', fileName, records: chunk });
    console.log(`Uploaded ${res.fileName} (${res.count} rows, fileId=${res.fileId})`);
    for (const r of chunk) archivedIds.push(r.id);
  }

  if (SHOULD_PRUNE && archivedIds.length > 0) {
    let deleted = 0;
    for (let i = 0; i < archivedIds.length; i += 200) {
      const delChunk = archivedIds.slice(i, i + 200);
      const { error } = await sb.from('attempt_answers').delete().in('id', delChunk);
      if (error) throw new Error(`Delete error: ${error.message}`);
      deleted += delChunk.length;
    }
    console.log(`Pruned ${deleted} archived attempt_answers rows from Supabase (attempts table untouched).`);
  } else {
    console.log('Dry-archive complete (run with --prune to delete archived rows from Supabase).');
  }
}

main().catch(err => {
  console.error('Archive failed:', err.message);
  process.exit(1);
});
