// TopsCore LMS — Supabase Edge Function: evaluate-conversation
// Evaluates P2P Dialogue & Storytelling Monologue transcripts using Google Gemini API
// against the 5-Category Curriculum Rubric (1-5 each, Total / 25, Avg 1-5).

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PLACEHOLDER_RE = /(?:tap record below and tell this part of your story\.{0,3}|listening to your story\.{0,3}|tap to speak\.{0,3}|listening\.{0,3})/gi;

function cleanSttTranscript(raw: string): string {
  let s = String(raw || "").replace(PLACEHOLDER_RE, " ").replace(/\s+/g, " ").trim();
  if (!s) return "";
  // Collapse Android SpeechRecognition cumulative repeat loops (keeps the final clean pass if a phrase repeats 3+ times)
  const words = s.split(/\s+/);
  if (words.length > 60) {
    // Check if tail of transcript already contains the core sentences (cumulative Android bug)
    // Deduplicate repeated 4-word+ phrases greedily by keeping unique progressive chunks
    const deduped: string[] = [];
    let i = 0;
    while (i < words.length) {
      let matchedLen = 0;
      for (let len = Math.min(25, words.length - i); len >= 4; len--) {
        const phrase = words.slice(i, i + len).join(" ").toLowerCase();
        const prevWindow = deduped.slice(-80).join(" ").toLowerCase();
        if (prevWindow.includes(phrase)) {
          matchedLen = len;
          break;
        }
      }
      if (matchedLen > 0) {
        i += matchedLen;
      } else {
        deduped.push(words[i]);
        i++;
      }
    }
    s = deduped.join(" ").trim();
  }
  return s;
}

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
    const { mode = "dialogue", studentId, topic, targetVocab = [], chatLog = [], entries = [] } = body;

    const zeroResponse = (msg: string) =>
      new Response(JSON.stringify({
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
          feedback: msg,
        },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

    let prompt = "";
    let answeredRatio = 1;

    if (mode === "monologue") {
      const cleanedEntries = (entries || []).map((e: any, idx: number) => ({
        no: idx + 1,
        question: String(e?.question || e?.question_text || "").trim(),
        answer: cleanSttTranscript(String(e?.answer || e?.student_answer || "")),
      }));
      const answered = cleanedEntries.filter((e: any) => e.answer.length > 0);
      if (answered.length === 0) {
        return zeroResponse("No spoken monologue responses were recorded.");
      }
      answeredRatio = cleanedEntries.length > 0 ? answered.length / cleanedEntries.length : 1;

      const qaBlock = cleanedEntries
        .map((e: any) => `Q${e.no}: ${e.question}\nA${e.no}: ${e.answer || "(NO ANSWER)"}`)
        .join("\n\n");

      prompt = `You are a strict English Storytelling examiner using H. Douglas Brown's (2004) 5-Criterion Storytelling Rubric on topic "${topic || "Storytelling"}".
Target Vocabulary: ${(targetVocab || []).join(", ") || "N/A"}.
Completion: ${answered.length} of ${cleanedEntries.length} questions answered. (Target: ~3 coherent sentences / 30+ words per question.)

Score STRICTLY from 1 to 5 (integer) on each of the 5 Storytelling Rubric categories:
1. fluency_pronunciation (Fluency & Narrative Flow: smooth storytelling flow, connected transitions like first/then/because/finally, & STT clarity; choppy/garbled -> 1-2; minor slips -> 3-4; smooth & natural -> 5)
2. comprehension (Comprehension & Relevance: STRICT coherence & relevance check—do answers logically make sense and directly answer each prompt? Off-topic/incoherent/nonsensical responses MUST get 1-2; partial -> 3; coherent & relevant -> 4-5)
3. grammar (Grammar & Structure: narrative tenses, sentence structure, complex connectors; frequent broken clauses -> 1-2; minor slips -> 3-4; accurate & complex -> 5)
4. vocabulary (Vocabulary & Expression: lexical range, descriptive variety, and topic-appropriate expression; repetitive/basic -> 2-3; rich & accurate -> 4-5)
5. task (Detail & Completeness: completing all 10 prompts with >= 3 sentences / ~30+ words of clear, developed story detail -> 4-5; short/incomplete -> 1-3)

Transcript:
${qaBlock}

Respond ONLY in valid JSON:
{
  "fluency_pronunciation": { "level": 1..5, "feedback": "short specific English feedback" },
  "comprehension": { "level": 1..5, "feedback": "short specific English feedback" },
  "grammar": { "level": 1..5, "feedback": "short specific English feedback" },
  "vocabulary": { "level": 1..5, "feedback": "short specific English feedback" },
  "task": { "level": 1..5, "feedback": "short specific English feedback" },
  "overall_feedback": "2 concise sentences summarizing coherence, strengths, and key corrections."
}`;
    } else {
      const studentTurns = (chatLog || []).filter((t: any) => t.speakerId === studentId && cleanSttTranscript(t.text || "").length > 0);
      if (studentTurns.length === 0) {
        return zeroResponse("No spoken dialogue was recorded.");
      }

      const transcriptText = (chatLog || [])
        .map((t: any) => `[${t.speakerId === studentId ? "TARGET_STUDENT" : "PARTNER"} | wpm:${t.wpm || "?"} | conf:${t.confidence || "?"}]: ${cleanSttTranscript(t.text || "")}`)
        .join("\n");

      prompt = `Evaluate TARGET_STUDENT in this English Storytelling Dialogue on topic "${topic}".
Target Vocabulary: ${(targetVocab || []).join(", ")}.
Score STRICTLY from 1 to 5 (integer) on each of the 5 Storytelling Rubric categories:
1. fluency_pronunciation (Fluency & Narrative Flow: smooth conversational pacing, natural transitions, & STT clarity; choppy/garbled -> 1-2; minor slips -> 3-4; smooth & natural -> 5)
2. comprehension (Comprehension & Relevance: STRICT coherence & relevance—understands partner and responds logically on-topic; incoherent/off-topic -> 1-2; general meaning -> 3; detailed & coherent -> 4-5)
3. grammar (Grammar & Structure: sentence structure, tenses, connectors; frequent errors -> 1-2; minor errors -> 3-4; accurate complex sentences -> 5)
4. vocabulary (Vocabulary & Expression: lexical range, descriptive variety, and target vocab usage; repetitive/limited -> 1-2; adequate -> 3; wide & accurate -> 4-5)
5. task (Detail & Completeness: substantive, well-developed dialogue turns across stages -> 4-5; minimal/incomplete -> 1-3)

Transcript:
${transcriptText}

Respond ONLY in valid JSON:
{
  "fluency_pronunciation": { "level": 1..5, "feedback": "short English feedback" },
  "comprehension": { "level": 1..5, "feedback": "short English feedback" },
  "grammar": { "level": 1..5, "feedback": "short English feedback" },
  "vocabulary": { "level": 1..5, "feedback": "short English feedback" },
  "task": { "level": 1..5, "feedback": "short English feedback" },
  "overall_feedback": "2 concise sentences of constructive feedback"
}`;
    }

    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.15 },
      }),
    });

    const aiJson = await resp.json();
    if (!resp.ok || aiJson?.error) {
      return new Response(JSON.stringify({
        success: false,
        error: aiJson?.error?.message || `Gemini API error (${resp.status})`,
      }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!rawText) {
      return new Response(JSON.stringify({ success: false, error: "Empty response from Gemini API" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const parsed = JSON.parse(rawText);

    const clamp = (n: any) => Math.max(1, Math.min(5, Math.round(Number(n) || 2)));
    if (mode === "monologue") {
      let fp = clamp(parsed?.fluency_pronunciation?.level ?? parsed?.fluency?.level);
      let c = clamp(parsed?.comprehension?.level);
      const g = clamp(parsed?.grammar?.level);
      const v = clamp(parsed?.vocabulary?.level);
      let t = clamp(parsed?.task?.level);

      if (answeredRatio < 0.5) {
        fp = Math.min(fp, 2);
        c = Math.min(c, 2);
        t = Math.min(t, 2);
      }

      const rubricTotal = fp + c + g + v + t;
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
            fluency_pronunciation: { level: fp, score: fp * 20, feedback: parsed?.fluency_pronunciation?.feedback || "" },
            comprehension: { level: c, score: c * 20, feedback: parsed?.comprehension?.feedback || "" },
            grammar: { level: g, score: g * 20, feedback: parsed?.grammar?.feedback || "" },
            vocabulary: { level: v, score: v * 20, feedback: parsed?.vocabulary?.feedback || "" },
            task: { level: t, score: t * 20, feedback: parsed?.task?.feedback || "" },
          },
          feedback: parsed?.overall_feedback || `Score ${rubricTotal}/25 (Avg ${rubricAverage}/5).`,
        },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const fp = clamp(parsed?.fluency_pronunciation?.level ?? parsed?.fluency?.level);
    const c = clamp(parsed?.comprehension?.level);
    const g = clamp(parsed?.grammar?.level);
    const v = clamp(parsed?.vocabulary?.level);
    const t = clamp(parsed?.task?.level ?? parsed?.pronunciation?.level);

    const rubricTotal = fp + c + g + v + t;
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
          fluency_pronunciation: { level: fp, score: fp * 20, feedback: parsed?.fluency_pronunciation?.feedback || "" },
          comprehension: { level: c, score: c * 20, feedback: parsed?.comprehension?.feedback || "" },
          grammar: { level: g, score: g * 20, feedback: parsed?.grammar?.feedback || "" },
          vocabulary: { level: v, score: v * 20, feedback: parsed?.vocabulary?.feedback || "" },
          task: { level: t, score: t * 20, feedback: parsed?.task?.feedback || "" },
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
