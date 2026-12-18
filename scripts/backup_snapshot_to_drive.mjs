import fs from 'fs';

function loadEnv() {
  const env = {};
  if (!fs.existsSync('.env')) return env;
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '').trim();
  }
  return env;
}

async function fetchAllRows(url, key, table) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=${pageSize}&offset=${offset}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`Failed reading ${table}: HTTP ${res.status}`);
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function main() {
  const env = loadEnv();
  const url = env.SUPABASE_URL || 'https://oclajpyumehpojepcczg.supabase.co';
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = env.SUPABASE_ANON_KEY || serviceKey;
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY missing in .env');

  const tables = ['institutions', 'programs', 'batches', 'classes', 'students', 'tests', 'attempts', 'student_academic_assessments'];
  const snapshot = { exportedAt: new Date().toISOString(), tables: {} };
  for (const t of tables) {
    snapshot.tables[t] = await fetchAllRows(url, serviceKey, t);
    console.log(`[Snapshot] ${t}: ${snapshot.tables[t].length} rows`);
  }

  const syncRes = await fetch(`${url}/functions/v1/sync-sheets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    body: JSON.stringify({ action: 'saveSnapshot', snapshot }),
  });
  const result = await syncRes.json().catch(() => null);
  console.log('[Snapshot] Drive Sync Result:', JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('[Snapshot] Failed:', err);
  process.exit(1);
});
