// TopsCore LMS — Supabase Edge Function: speech-evaluation
// Evaluates P2P Dialogue & Storytelling Monologue transcripts using Google Gemini API
// against the 5-Category Curriculum Rubric (1-5 each, Total / 25, Avg 1-5).

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PLACEHOLDER_RE = /(?:tap record below and tell this part of your story\.{0,3}|listening to your story\.{0,3}|tap to speak\.{0,3}|listening\.{0,3})/gi;

const COURSE_STT_GLOSSARY_RULES: Array<[RegExp, string]> = [
  [/\b(?:g\s*h\s*e\s*i?|t\s*h\s*e\s*i?|t\s*a\s*j|c\s*s\s*c|c\s*a\s*c|t\s*h\s*g)\b/gi, "CEC"],
  [/@g\b/gi, "CEC"],
  [/\b(at|in|to|from|into)\s+(?:cc|ec|tc|kat)\b/gi, "$1 CEC"],
  [/\b(?:c\s+e\s+c)\b/gi, "CEC"],
  [/\b(?:g\s+f\s+s)\b/gi, "GFS"],
  [/\b(?:s\s+t\s+t)\b/gi, "STT"],
];

function normalizeCourseGlossaryTerms(text: string): string {
  let out = text;
  for (const [re, rep] of COURSE_STT_GLOSSARY_RULES) {
    out = out.replace(re, rep);
  }
  return out;
}

function cleanSttTranscript(raw: string): string {
  let s = normalizeCourseGlossaryTerms(String(raw || "").replace(PLACEHOLDER_RE, " ").replace(/\s+/g, " ").trim());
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
    const { mode = "dialogue", studentId, topic, targetVocab = [], chatLog = [], entries = [], question = "", answer = "" } = body;

    if (mode === "quick_check") {
      const cleanedAnswer = cleanSttTranscript(String(answer || ""));
      if (!cleanedAnswer || cleanedAnswer.split(/\s+/).filter(Boolean).length < 5) {
        return new Response(JSON.stringify({
          success: true,
          data: { errors: [], tip: "" },
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const qcPrompt = `You are an encouraging English Storytelling coach for Second Step learners.
Topic: "${topic || "Storytelling"}"
Question: ${String(question || "").trim()}
Student Answer (STT transcript): ${cleanedAnswer}

Find up to 3 most noticeable grammar mistakes or awkward/off-topic phrases in the Student Answer. Ignore missing punctuation or capitalization caused by speech-to-text.
For each mistake, provide the EXACT substring as it appears in Student Answer so it can be highlighted in red, plus a short correction.
If the answer is already clear and grammatically fine, return an empty errors array and a short encouraging tip.

Respond ONLY in valid JSON:
{
  "errors": [{ "phrase": "exact substring from Student Answer", "correction": "short fix" }],
  "tip": "1 concise sentence (max 18 words) explaining the main grammar/word fix."
}`;
      const qcResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: qcPrompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
        }),
      });
      const qcJson = await qcResp.json();
      if (!qcResp.ok || qcJson?.error) {
        return new Response(JSON.stringify({ success: false, error: qcJson?.error?.message || "Quick check failed" }), {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const qcRaw = qcJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const qcParsed = JSON.parse(qcRaw);
      const errors = Array.isArray(qcParsed?.errors)
        ? qcParsed.errors
            .filter((e: any) => e && typeof e.phrase === "string" && e.phrase.trim().length >= 2)
            .slice(0, 3)
            .map((e: any) => ({ phrase: e.phrase.trim(), correction: String(e.correction || "").trim() }))
        : [];
      return new Response(JSON.stringify({
        success: true,
        data: {
          cleaned_answer: cleanedAnswer,
          errors,
          tip: String(qcParsed?.tip || "").trim(),
        },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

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
    let taskCompleted = false;

    const resolveGrade40 = (score: number) => {
      if (score >= 100) return { grade: "★", predicate: "EXCELLENT" };
      if (score >= 80) return { grade: "A", predicate: "EXCELLENT" };
      if (score >= 60) return { grade: "B", predicate: "VERY GOOD" };
      if (score >= 40) return { grade: "C", predicate: "GOOD" };
      if (score >= 20) return { grade: "D", predicate: "ENOUGH" };
      return { grade: "E", predicate: "LESS" };
    };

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
      taskCompleted = cleanedEntries.length > 0 && cleanedEntries.every((e: any) => e.answer.split(/\s+/).filter(Boolean).length >= 30);

      const qaBlock = cleanedEntries
        .map((e: any) => `Q${e.no}: ${e.question}\nA${e.no}: ${e.answer || "(NO ANSWER)"}`)
        .join("\n\n");

      prompt = `You are a strict English Storytelling examiner for Second Step learners using H. Douglas Brown's (2004) 5-Criterion Storytelling Rubric (20% per criterion, 100% total) on topic "${topic || "Storytelling"}".
Target Vocabulary: ${(targetVocab || []).join(", ") || "N/A"}.
Completion: ${answered.length} of ${cleanedEntries.length} questions answered. (Target: ~30+ clean words per question.)

STRICT GRADING POLICY:
- Task completion only determines daily task progression—NEVER inflate Fluency, Comprehension, Grammar, or Vocabulary just because all 10 prompts were answered.
- Focus strongly on whether the narrative makes logical sense (Comprehension) and uses the given Target Vocabulary, while grading Grammar and Fluency/Clarity strictly on actual sentence quality.
- COURSE & AREA GLOSSARY CONTEXT: "CEC" (Cake English Course), "TOP" (Top Occupational Program), "Camp", "1st/2nd/3rd Step", "GFS" (Grammar for Speaking), "STT" (Storytelling/Speech-to-Text), and local Lombok/Mataram/Senggigi place names are valid domain terms—never penalize them as non-words.

Score from 1 to 5 (integer) on each of the 5 Storytelling Rubric categories:
1. fluency_pronunciation (Fluency & Narrative Flow: storytelling flow, connected transitions like first/then/because/finally, & STT clarity; choppy/garbled -> 1-2; understandable with minor slips -> 3-4; smooth & natural -> 5)
2. comprehension (Comprehension & Relevance [KEY]: do answers logically make sense and directly answer each prompt? Off-topic/incoherent/nonsensical/recycled responses -> 1-2; partial -> 3; coherent & relevant -> 4-5)
3. grammar (Grammar & Structure: basic narrative sentence structure and connectors; frequent broken clauses -> 1-2; minor learner slips with clear meaning -> 3-4; accurate & complex -> 5)
4. vocabulary (Vocabulary & Expression [KEY]: usage of Target Vocabulary and topic-appropriate words; repetitive/basic -> 2-3; good target vocab usage -> 4-5)
5. task (Detail & Completeness: completing all 10 prompts with >= 30 clean words of story detail -> 4-5; short/incomplete -> 1-3)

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
      const { grade, predicate } = resolveGrade40(finalScore);

      return new Response(JSON.stringify({
        success: true,
        data: {
          final_score: finalScore,
          rubric_total: rubricTotal,
          rubric_average: rubricAverage,
          grade,
          predicate,
          task_completed: taskCompleted,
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
    const { grade, predicate } = resolveGrade40(finalScore);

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
