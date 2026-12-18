// @ts-nocheck
// TopsCore LMS — Edge Function: sync-sheets
// Secure server-side bridge between Web Admin / Tutor Desk and Google Apps Script Web App.
// Keeps TOPSCORE_GAS_URL & TOPSCORE_GAS_SECRET strictly server-side (Deno.env).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ALLOWED_ACTIONS = new Set([
  "upsertStudents",
  "upsertTutors",
  "uploadPhoto",
  "uploadAudio",
  "reorganizeAudio",
  "syncThemeColors",
  "upsertAttendance",
  "getAttendance",
  "upsertSchedule",
  "archiveAlumni",
  "upsertGrades",
  "getGrades",
  "deleteGrade",
  "upsertFinalEvaluation",
  "upsertVocab",
  "saveSnapshot",
]);

const READ_ONLY_ACTIONS = new Set([
  "getAttendance",
  "getGrades",
]);

async function postToGasEndpoint(
  url: string,
  secret: string,
  body: Record<string, unknown>,
) {
  const payload = JSON.stringify({ ...body, secret });
  let res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    redirect: "manual",
  });

  if (res.status === 302 || res.status === 301) {
    const location = res.headers.get("location");
    if (location) {
      res = await fetch(location, { method: "GET" });
    }
  }

  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, status: 502, json: { ok: false, error: "GAS returned non-JSON" } };
  }

  return { ok: res.ok, status: res.ok ? 200 : 502, json };
}

function collectBackupEndpoints(primaryUrl: string, primarySecret: string) {
  const backups: Array<{ url: string; secret: string }> = [];
  const seen = new Set<string>([primaryUrl]);

  const addIfValid = (rawUrl?: string | null, rawSecret?: string | null) => {
    const url = String(rawUrl || "").trim();
    if (!url || seen.has(url)) return;
    seen.add(url);
    backups.push({
      url,
      secret: String(rawSecret || primarySecret).trim(),
    });
  };

  addIfValid(Deno.env.get("TOPSCORE_GAS_URL_2"), Deno.env.get("TOPSCORE_GAS_SECRET_2"));
  addIfValid(Deno.env.get("TOPSCORE_GAS_URL_3"), Deno.env.get("TOPSCORE_GAS_SECRET_3"));

  const extraList = (Deno.env.get("TOPSCORE_GAS_BACKUP_URLS") || "")
    .split(/[\r\n,;]+/)
    .map((u) => u.trim())
    .filter(Boolean);
  for (const extraUrl of extraList) {
    addIfValid(extraUrl, primarySecret);
  }

  return backups;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const gasUrl = Deno.env.get("TOPSCORE_GAS_URL");
    const gasSecret = Deno.env.get("TOPSCORE_GAS_SECRET");
    if (!gasUrl || !gasSecret) {
      return new Response(JSON.stringify({ ok: false, error: "GAS env not configured" }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    if (!body || !ALLOWED_ACTIONS.has(body.action)) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid or disallowed action" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const isReadOnly = READ_ONLY_ACTIONS.has(body.action);
    const backupEndpoints = isReadOnly ? [] : collectBackupEndpoints(gasUrl, gasSecret);

    const primaryPromise = postToGasEndpoint(gasUrl, gasSecret, body);
    const backupPromises = backupEndpoints.map((ep) =>
      postToGasEndpoint(ep.url, ep.secret, body).catch((err) => ({
        ok: false,
        status: 500,
        json: { ok: false, error: err?.message || "Backup sync failed" },
      }))
    );

    const [primaryResult, backupSettled] = await Promise.all([
      primaryPromise,
      Promise.allSettled(backupPromises),
    ]);

    const responseBody = { ...primaryResult.json };
    if (backupEndpoints.length > 0) {
      let succeeded = 0;
      let failed = 0;
      for (const r of backupSettled) {
        if (r.status === "fulfilled" && r.value.ok && r.value.json?.ok !== false) {
          succeeded++;
        } else {
          failed++;
        }
      }
      responseBody.backupResults = {
        totalBackups: backupEndpoints.length,
        succeeded,
        failed,
      };
    }

    return new Response(JSON.stringify(responseBody), {
      status: primaryResult.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
