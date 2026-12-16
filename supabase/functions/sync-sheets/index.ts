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
]);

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

    const payload = JSON.stringify({ ...body, secret: gasSecret });
    let res = await fetch(gasUrl, {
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
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "GAS returned non-JSON" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(json), {
      status: res.ok ? 200 : 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
