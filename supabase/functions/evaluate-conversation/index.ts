// TopsCore LMS — Supabase Edge Function: evaluate-conversation
// Evaluates P2P Dialogue transcripts using Google Gemini API against the 5-Category Curriculum Rubric (1-5 each, Total / 25).

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiKey) {
      return new Response(JSON.stringify({ success: false, error: "GEMINI_API_KEY not configured" }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { studentId, topic, targetVocab = [], chatLog = [] } = body;
    const studentTurns = (chatLog || []).filter((t: any) => t.speakerId === studentId && String(t.text || "").trim());

    if (studentTurns.length === 0) {
      return new Response(JSON.stringify({
        success: true,
        data: {
          final_score: 0,
          rubric_total: 0,
          rubric_average: 0,
          grade: "E",
          predicate: "FAIL",
          pillars: {
            fluency: { level: 0, score: 0, feedback: "No spoken responses recorded." },
            pronunciation: { level: 0, score: 0, feedback: "No spoken audio recorded." },
            vocabulary: { level: 0, score: 0, feedback: "No vocabulary recorded." },
            grammar: { level: 0, score: 0, feedback: "No sentences recorded." },
            comprehension: { level: 0, score: 0, feedback: "No prompt responses recorded." },
          },
          feedback: "No spoken dialogue was recorded.",
        },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const transcriptText = (chatLog || [])
      .map((t: any) => `[${t.speakerId === studentId ? "TARGET_STUDENT" : "PARTNER"} | wpm:${t.wpm || "?"} | conf:${t.confidence || "?"}]: ${t.text}`)
      .join("\n");

    const prompt = `Evaluate TARGET_STUDENT in this English Storytelling Dialogue on topic "${topic}".
Target Vocabulary: ${targetVocab.join(", ")}.
Score each of the 5 TopsCore Curriculum Rubric categories strictly from 1 to 5 (integer):
1. fluency (1=cannot convey, 2=very slow/long pauses, 3=fairly fluent, 4=nearly fluent/natural speed, 5=very fluent/natural)
2. pronunciation (based on STT confidence scores if provided, 1=unclear, 3=understandable, 5=clear & natural)
3. vocabulary (1=very limited, 3=sufficient for daily use, 5=wide & accurate, using target vocab)
4. grammar (1=frequent errors, 3=minor errors/clear ideas, 5=error-free complex sentences)
5. comprehension (1=struggles to respond, 3=general meaning understood, 5=full understanding & detailed response)

Transcript:
${transcriptText}

Respond ONLY in valid JSON:
{
  "fluency": { "level": 1..5, "feedback": "short English feedback" },
  "pronunciation": { "level": 1..5, "feedback": "short English feedback" },
  "vocabulary": { "level": 1..5, "feedback": "short English feedback" },
  "grammar": { "level": 1..5, "feedback": "short English feedback" },
  "comprehension": { "level": 1..5, "feedback": "short English feedback" },
  "overall_feedback": "2 concise sentences of constructive feedback"
}`;

    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    });

    const aiJson = await resp.json();
    const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawText);

    const clamp = (n: any) => Math.max(1, Math.min(5, Math.round(Number(n) || 3)));
    const f = clamp(parsed?.fluency?.level);
    const p = clamp(parsed?.pronunciation?.level);
    const v = clamp(parsed?.vocabulary?.level);
    const g = clamp(parsed?.grammar?.level);
    const c = clamp(parsed?.comprehension?.level);

    const rubricTotal = f + p + v + g + c;
    const rubricAverage = Number((rubricTotal / 5).toFixed(1));
    const finalScore = Math.round((rubricTotal / 25) * 100);
    const grade = finalScore >= 90 ? "A" : finalScore >= 75 ? "B" : finalScore >= 60 ? "C" : finalScore >= 40 ? "D" : "E";
    const predicate = grade === "A" ? "EXCELLENT" : grade === "B" ? "VERY GOOD" : grade === "C" ? "GOOD" : grade === "D" ? "NEEDS IMPROVEMENT" : "FAIL";

    return new Response(JSON.stringify({
      success: true,
      data: {
        final_score: finalScore,
        rubric_total: rubricTotal,
        rubric_average: rubricAverage,
        grade,
        predicate,
        pillars: {
          fluency: { level: f, score: f * 20, feedback: parsed?.fluency?.feedback || "" },
          pronunciation: { level: p, score: p * 20, feedback: parsed?.pronunciation?.feedback || "" },
          vocabulary: { level: v, score: v * 20, feedback: parsed?.vocabulary?.feedback || "" },
          grammar: { level: g, score: g * 20, feedback: parsed?.grammar?.feedback || "" },
          comprehension: { level: c, score: c * 20, feedback: parsed?.comprehension?.feedback || "" },
        },
        feedback: parsed?.overall_feedback || `Score ${rubricTotal}/25 (Avg ${rubricAverage}/5).`,
      },
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err?.message || "Evaluation failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
