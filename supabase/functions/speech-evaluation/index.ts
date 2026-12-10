// TopsCore LMS — Supabase Edge Function: speech-evaluation
// Evaluates P2P Dialogue & Storytelling Monologue transcripts using Google Gemini API
// against the Weighted 5-Category Storytelling Rubric (Comprehension 40%, Grammar 20%, Vocabulary 20%, Fluency 10%, Completeness 10%).

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PLACEHOLDER_RE = /(?:tap (?:record|start) below and tell this part of your story\.{0,3}|listening to your story\.{0,3}|tap to speak\.{0,3}|listening\.{0,3})/gi;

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
  // Collapse consecutive 1-3 word Android SpeechRecognition stutters (e.g. "I I I do not I do not")
  s = s.replace(/\b(\w+(?:\s+\w+){0,2})(?:\s+\1\b){1,}/gi, "$1");
  // Collapse Android SpeechRecognition cumulative repeat loops (keeps the final clean pass if a phrase repeats 3+ times)
  const words = s.split(/\s+/);
  if (words.length > 40) {
    // Deduplicate repeated 3-word+ phrases greedily by keeping unique progressive chunks
    const deduped: string[] = [];
    let i = 0;
    while (i < words.length) {
      let matchedLen = 0;
      for (let len = Math.min(25, words.length - i); len >= 3; len--) {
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
            comprehension: { score: 0, points: 0, max_points: 40, weight: 40, feedback: "No prompt responses recorded." },
            grammar: { score: 0, points: 0, max_points: 20, weight: 20, feedback: "No sentences recorded." },
            vocabulary: { score: 0, points: 0, max_points: 20, weight: 20, feedback: "No vocabulary recorded." },
            fluency_pronunciation: { score: 0, points: 0, max_points: 10, weight: 10, feedback: "No spoken responses recorded." },
            task: { score: 0, points: 0, max_points: 10, weight: 10, feedback: "No task responses recorded." },
          },
          feedback: msg,
        },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

    let prompt = "";
    let answeredRatio = 1;
    let taskCompleted = false;
    let qualifiedWordCount = 0;
    let totalPromptCount = 0;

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
      totalPromptCount = cleanedEntries.length;
      qualifiedWordCount = cleanedEntries.filter((e: any) => e.answer.split(/\s+/).filter(Boolean).length >= 30).length;
      answeredRatio = totalPromptCount > 0 ? answered.length / totalPromptCount : 1;
      taskCompleted = totalPromptCount > 0 && qualifiedWordCount === totalPromptCount;

      const qaBlock = cleanedEntries
        .map((e: any) => `Q${e.no}: ${e.question}\nA${e.no}: ${e.answer || "(NO ANSWER)"}`)
        .join("\n\n");

      prompt = `You are a strict English Storytelling examiner for Second Step learners using the Weighted 5-Criterion Storytelling Rubric (Total = 100%) on topic "${topic || "Storytelling"}".
Target Vocabulary: ${(targetVocab || []).join(", ") || "N/A"}.
Completion: ${answered.length} of ${cleanedEntries.length} questions answered (${qualifiedWordCount}/${cleanedEntries.length} meet >=30 clean words).

STRICT GRADING POLICY:
- Comprehension & Coherence is the PRIMARY criterion (40% of total score): focus strongly on whether the story makes logical sense, stays on-topic, and directly answers each prompt. Off-topic, nonsensical, or recycled answers must be scored very low in comprehension.
- Grammar (20%) and Vocabulary (20%) carry strong weight: grade sentence accuracy, tense consistency, and Target Vocabulary usage strictly from the transcript.
- NEVER inflate Comprehension, Grammar, Vocabulary, or Fluency just because all 10 prompts were answered.
- STT HOMOPHONE & MIC-ERROR TOLERANCE: Transcripts come from browser Speech-to-Text (STT). Do NOT penalize Grammar or Vocabulary for obvious STT mishearings/homophones when the intended word is clear from context (e.g., "misers" = "misunderstanding", "pet" = "patient", "reason" = "lesson", "Evan" = "event", "SEC" = "CEC"), or for minor missing punctuation/capitalization.
- COURSE & AREA GLOSSARY CONTEXT: "CEC" (Cake English Course), "TOP" (Top Occupational Program), "Camp", "1st/2nd/3rd Step", "GFS" (Grammar for Speaking), "STT" (Storytelling/Speech-to-Text), and local Lombok/Mataram/Senggigi place names are valid domain terms—never penalize them as non-words.

Score each criterion as an integer within its exact point range:
1. comprehension (0 to 40 — PRIMARY [40%]: logical coherence, relevance to each prompt, and clear storytelling meaning; off-topic/incoherent -> 0-15; partial -> 16-27; coherent & relevant -> 28-40)
2. grammar (0 to 20 — [20%]: narrative sentence structure, tense consistency, and connectors; frequent broken clauses -> 0-8; minor learner slips with clear meaning -> 9-14; accurate & clear -> 15-20)
3. vocabulary (0 to 20 — [20%]: usage of Target Vocabulary and topic-appropriate words; repetitive/basic -> 0-8; adequate -> 9-14; rich & target-aligned -> 15-20)
4. fluency_pronunciation (0 to 10 — [10%]: storytelling flow, connected transitions like first/then/because/finally, & STT readability; choppy/garbled -> 0-4; understandable -> 5-7; smooth & natural -> 8-10)
5. task (0 to 10 — Completeness [10%]: completing all 10 prompts with >=30 clean words -> 8-10; partial/short -> 0-7)

Transcript:
${qaBlock}

Respond ONLY in valid JSON:
{
  "comprehension": { "score": 0..40, "feedback": "short specific English feedback" },
  "grammar": { "score": 0..20, "feedback": "short specific English feedback" },
  "vocabulary": { "score": 0..20, "feedback": "short specific English feedback" },
  "fluency_pronunciation": { "score": 0..10, "feedback": "short specific English feedback" },
  "task": { "score": 0..10, "feedback": "short specific English feedback" },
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
Score STRICTLY using the Weighted 5-Criterion Storytelling Rubric (Total = 100%):
1. comprehension (0 to 40 — PRIMARY [40%]: STRICT coherence & relevance—understands partner, stays on-topic, and responds logically; incoherent/off-topic -> 0-15; general meaning -> 16-27; detailed & coherent -> 28-40)
2. grammar (0 to 20 — [20%]: sentence structure, tenses, connectors; frequent errors -> 0-8; minor slips -> 9-14; accurate sentences -> 15-20)
3. vocabulary (0 to 20 — [20%]: lexical range, descriptive variety, and target vocab usage; repetitive/limited -> 0-8; adequate -> 9-14; wide & accurate -> 15-20)
4. fluency_pronunciation (0 to 10 — [10%]: conversational pacing, natural transitions, WPM & STT clarity; choppy/garbled -> 0-4; understandable -> 5-7; smooth & natural -> 8-10)
5. task (0 to 10 — Completeness [10%]: substantive, well-developed dialogue turns across stages -> 7-10; minimal/incomplete -> 0-6)

Transcript:
${transcriptText}

Respond ONLY in valid JSON:
{
  "comprehension": { "score": 0..40, "feedback": "short English feedback" },
  "grammar": { "score": 0..20, "feedback": "short English feedback" },
  "vocabulary": { "score": 0..20, "feedback": "short English feedback" },
  "fluency_pronunciation": { "score": 0..10, "feedback": "short English feedback" },
  "task": { "score": 0..10, "feedback": "short English feedback" },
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

    const clampMax = (obj: any, maxPts: number) => {
      if (obj && typeof obj.score === "number") return Math.max(0, Math.min(maxPts, Math.round(obj.score)));
      if (obj && typeof obj.level === "number") return Math.max(0, Math.min(maxPts, Math.round((obj.level / 5) * maxPts)));
      return Math.round(maxPts * 0.4);
    };
    if (mode === "monologue") {
      let c = clampMax(parsed?.comprehension, 40);
      const g = clampMax(parsed?.grammar, 20);
      const v = clampMax(parsed?.vocabulary, 20);
      let fp = clampMax(parsed?.fluency_pronunciation ?? parsed?.fluency, 10);
      // Deterministic Completeness (10%): 1 point per >=30-word question out of 10
      let t = totalPromptCount > 0 ? Math.round((qualifiedWordCount / totalPromptCount) * 10) : clampMax(parsed?.task, 10);

      if (answeredRatio < 0.5) {
        c = Math.min(c, 16);
        fp = Math.min(fp, 4);
        t = Math.min(t, 4);
      }

      const finalScore = Math.max(0, Math.min(100, c + g + v + fp + t));
      const { grade, predicate } = resolveGrade40(finalScore);

      return new Response(JSON.stringify({
        success: true,
        data: {
          final_score: finalScore,
          grade,
          predicate,
          task_completed: taskCompleted,
          pillars: {
            comprehension: { score: Math.round((c / 40) * 100), points: c, max_points: 40, weight: 40, feedback: parsed?.comprehension?.feedback || "" },
            grammar: { score: Math.round((g / 20) * 100), points: g, max_points: 20, weight: 20, feedback: parsed?.grammar?.feedback || "" },
            vocabulary: { score: Math.round((v / 20) * 100), points: v, max_points: 20, weight: 20, feedback: parsed?.vocabulary?.feedback || "" },
            fluency_pronunciation: { score: Math.round((fp / 10) * 100), points: fp, max_points: 10, weight: 10, feedback: parsed?.fluency_pronunciation?.feedback || "" },
            task: { score: Math.round((t / 10) * 100), points: t, max_points: 10, weight: 10, feedback: parsed?.task?.feedback || `${qualifiedWordCount}/${totalPromptCount} prompts >= 30 words.` },
          },
          feedback: parsed?.overall_feedback || `Score ${finalScore}%.`,
        },
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const c = clampMax(parsed?.comprehension, 40);
    const g = clampMax(parsed?.grammar, 20);
    const v = clampMax(parsed?.vocabulary, 20);
    const fp = clampMax(parsed?.fluency_pronunciation ?? parsed?.fluency, 10);
    const t = clampMax(parsed?.task ?? parsed?.pronunciation, 10);

    const finalScore = Math.max(0, Math.min(100, c + g + v + fp + t));
    const { grade, predicate } = resolveGrade40(finalScore);

    return new Response(JSON.stringify({
      success: true,
      data: {
        final_score: finalScore,
        grade,
        predicate,
        pillars: {
          comprehension: { score: Math.round((c / 40) * 100), points: c, max_points: 40, weight: 40, feedback: parsed?.comprehension?.feedback || "" },
          grammar: { score: Math.round((g / 20) * 100), points: g, max_points: 20, weight: 20, feedback: parsed?.grammar?.feedback || "" },
          vocabulary: { score: Math.round((v / 20) * 100), points: v, max_points: 20, weight: 20, feedback: parsed?.vocabulary?.feedback || "" },
          fluency_pronunciation: { score: Math.round((fp / 10) * 100), points: fp, max_points: 10, weight: 10, feedback: parsed?.fluency_pronunciation?.feedback || "" },
          task: { score: Math.round((t / 10) * 100), points: t, max_points: 10, weight: 10, feedback: parsed?.task?.feedback || "" },
        },
        feedback: parsed?.overall_feedback || `Score ${finalScore}%.`,
      },
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err?.message || "Evaluation failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
