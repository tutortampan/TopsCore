// @ts-nocheck
// TopsCore LMS — Edge Function: speech-evaluation
// Stateless Gemini AI evaluator for Storytelling (Monologue, Dialogue, Quick Check).
// Supports compressed audio (inlineData) AND transcript fallback under the
// 4-Pillar International Speaking Rubric (25% x 4 = 100%):
//   1. Fluency & Coherence (25%)
//   2. Grammar (25%)
//   3. Vocabulary (25%)
//   4. Pronunciation (25%)
// Audio is processed strictly in-memory and discarded immediately (0 Supabase Storage/Egress).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

const PLACEHOLDER_RE = /^(?:\(no spoken response recorded\)|\[no response\]|\[Audio Recorded[^\]]*\]|none|n\/a|nil|tap start below.*)$/i;

function getGeminiKeys(): string[] {
  const multi = Deno.env.get('GEMINI_API_KEYS') || '';
  const single = Deno.env.get('GEMINI_API_KEY') || '';
  const all = [...multi.split(','), single].map((k) => k.trim()).filter(Boolean);
  return Array.from(new Set(all));
}

function isPlaceholderText(text: string): boolean {
  const clean = String(text || '').trim();
  return !clean || PLACEHOLDER_RE.test(clean);
}

// Collapse consecutive 1-3 word Android SpeechRecognition stutters (e.g. "I I I went" -> "I went")
// and cumulative repeat loops while preserving genuine discourse.
function cleanSttTranscript(text: string): string {
  const raw = String(text || '').trim();
  if (!raw || isPlaceholderText(raw)) return '';
  let cleaned = raw.replace(/\b(\w+(?:\s+\w+){0,2})(?:\s+\1\b){2,}/gi, '$1');
  cleaned = cleaned.replace(/\b(\w+)\s+\1\b/gi, '$1');
  return cleaned.replace(/\s+/g, ' ').trim();
}

function stripMarkdownJson(raw: string): string {
  return String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

function clampScore(val: any): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function scoreToGrade(score: number, passThreshold = 60, maxScore = 100): { grade: string; predicate: string } {
  const s = clampScore(score);
  const max = maxScore > 0 ? maxScore : 100;
  const pass = Math.max(0, passThreshold);
  if (s >= max) return { grade: '★', predicate: 'EXCELLENT' };
  if (s < pass) {
    return s < (pass / 2) - 1e-6
      ? { grade: 'E', predicate: 'LESS' }
      : { grade: 'D', predicate: 'ENOUGH' };
  }
  const span = Math.max(1e-9, max - pass);
  if (s < pass + span / 3 - 1e-6) return { grade: 'C', predicate: 'GOOD' };
  if (s < pass + (span * 2) / 3 - 1e-6) return { grade: 'B', predicate: 'VERY GOOD' };
  return { grade: 'A', predicate: 'EXCELLENT' };
}

async function callGemini(
  apiKeyOrKeys: string | string[],
  prompt: string,
  audioBase64?: string,
  audioMimeType?: string,
  temperature = 0.2,
  requiredKeys: string[] = [],
  responseSchema?: Record<string, any>
): Promise<any> {
  const keys = (Array.isArray(apiKeyOrKeys) ? apiKeyOrKeys : [apiKeyOrKeys]).filter(Boolean);
  if (keys.length === 0) throw new Error('No Gemini API key configured.');
  const parts: any[] = [];
  if (audioBase64 && audioMimeType) {
    const cleanMime = String(audioMimeType).split(';')[0].trim() || 'audio/webm';
    parts.push({
      inlineData: {
        mimeType: cleanMime,
        data: audioBase64,
      },
    });
  }
  parts.push({ text: prompt });

  const generationConfig: Record<string, any> = {
    temperature,
    responseMimeType: 'application/json',
  };
  if (responseSchema) {
    generationConfig.responseSchema = responseSchema;
  }

  const payloadStr = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig,
  });

  let lastErr: Error | null = null;
  const maxAttempts = Math.max(3, keys.length + 1);
  let keyIdx = Math.floor(Math.random() * keys.length);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const activeKey = keys[keyIdx % keys.length];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(activeKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payloadStr,
    });

    if (res.ok) {
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) throw new Error('Gemini returned empty candidate content.');
      const parsed = JSON.parse(stripMarkdownJson(text));
      if (requiredKeys.length > 0) {
        const missing = requiredKeys.filter((k) => parsed[k] === undefined || parsed[k] === null || !Number.isFinite(Number(parsed[k])));
        if (missing.length > 0) {
          lastErr = new Error(`Gemini omitted required numeric keys: ${missing.join(', ')}`);
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          throw lastErr;
        }
      }
      return parsed;
    }

    const errText = await res.text();
    lastErr = new Error(`Gemini API ${res.status}: ${errText.slice(0, 300)}`);
    if ((res.status === 429 || res.status === 503) && attempt < maxAttempts) {
      keyIdx = (keyIdx + 1) % keys.length;
      const backoffMs = keys.length > 1 ? 600 : (attempt * 2500 + Math.floor(Math.random() * 1000));
      await new Promise((r) => setTimeout(r, backoffMs));
      continue;
    }
    throw lastErr;
  }
  throw lastErr || new Error('Gemini API call failed.');
}

const FOUR_PILLAR_SCHEMA = {
  type: 'OBJECT',
  properties: {
    fluency_coherence: { type: 'INTEGER' },
    grammar: { type: 'INTEGER' },
    vocabulary: { type: 'INTEGER' },
    pronunciation: { type: 'INTEGER' },
    feedback_fluency_coherence: { type: 'STRING' },
    feedback_grammar: { type: 'STRING' },
    feedback_vocabulary: { type: 'STRING' },
    feedback_pronunciation: { type: 'STRING' },
    summary: { type: 'STRING' },
  },
  required: [
    'fluency_coherence',
    'grammar',
    'vocabulary',
    'pronunciation',
    'feedback_fluency_coherence',
    'feedback_grammar',
    'feedback_vocabulary',
    'feedback_pronunciation',
    'summary',
  ],
};

function buildFourPillarResponse(
  fc: number,
  gr: number,
  vc: number,
  pr: number,
  feedbackObj: {
    fluency_coherence?: string;
    grammar?: string;
    vocabulary?: string;
    pronunciation?: string;
    summary?: string;
  },
  extra: Record<string, any> = {}
) {
  const fcScore = clampScore(fc);
  const grScore = clampScore(gr);
  const vcScore = clampScore(vc);
  const prScore = clampScore(pr);
  const finalScore = Math.round((fcScore + grScore + vcScore + prScore) / 4);
  const { grade, predicate } = scoreToGrade(finalScore);

  return {
    final_score: finalScore,
    grade,
    predicate,
    rubric_standard: 'international_4pillar_25x4',
    rubric: {
      fluency_coherence: fcScore,
      grammar: grScore,
      vocabulary: vcScore,
      pronunciation: prScore,
      weighted_pct: finalScore,
    },
    pillars: {
      fluency_coherence: {
        weight: 25,
        score: fcScore,
        feedback: feedbackObj.fluency_coherence || '',
      },
      grammar: {
        weight: 25,
        score: grScore,
        feedback: feedbackObj.grammar || '',
      },
      vocabulary: {
        weight: 25,
        score: vcScore,
        feedback: feedbackObj.vocabulary || '',
      },
      pronunciation: {
        weight: 25,
        score: prScore,
        feedback: feedbackObj.pronunciation || '',
      },
    },
    feedback: feedbackObj.summary || '',
    ...extra,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const apiKeys = getGeminiKeys();
    if (apiKeys.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: 'GEMINI_API_KEYS or GEMINI_API_KEY is not configured in Edge Function Secrets.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const apiKey = apiKeys;

    const body = await req.json();
    const mode = String(body?.mode || 'monologue').toLowerCase();

    // ─── MODE 1: QUICK CHECK (Per-Question Audio or Transcript) ───────────────
    if (mode === 'quick_check') {
      const topic = String(body?.topic || 'Storytelling');
      const question = String(body?.question || '');
      const answerRaw = cleanSttTranscript(String(body?.answer || ''));
      const audioBase64 = typeof body?.audio_base64 === 'string' && body.audio_base64.length > 0 ? body.audio_base64 : undefined;
      const audioMime = String(body?.audio_mime_type || 'audio/webm');

      if (!audioBase64 && (!answerRaw || answerRaw.split(/\s+/).filter(Boolean).length < 5)) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              transcript: answerRaw,
              weak_spans: [],
              tip: '',
              scores: null,
            },
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const prompt = `You are an international English Speaking & Storytelling examiner (CEFR / IELTS / Cambridge standards).
Topic: ${topic}
Question: ${question}
${answerRaw ? `Browser STT Hint (may contain homophone errors): """${answerRaw}"""` : ''}

${audioBase64
  ? 'Listen directly to the attached student audio recording. First transcribe verbatim every English word the student actually said (tolerant of Indonesian-English accent/grammar and fixing any browser STT homophone errors; never return an empty transcript if speech is audible). Then evaluate their spoken response, paying close attention to INTONATION (natural pitch variation, word/sentence stress, rhythm, and expressive delivery vs flat/monotone script-reading), pacing, hesitation, and whether the student is speaking spontaneously or repeating/looping prepared sentences.'
  : 'Evaluate the student transcript above (being tolerant of minor browser STT homophone glitches, while penalizing obvious repetitive looping of identical sentences).'}

Return JSON with:
{
  "transcript": "<accurate verbatim English transcript of what the student said>",
  "weak_spans": [
    { "phrase": "<exact short problematic phrase from transcript>", "reason": "<brief 3-6 word fix, e.g. 'use past tense: went'>" }
  ],
  "tip": "<one encouraging, actionable 1-sentence tip>",
  "scores": {
    "fluency_coherence": <0-100>,
    "grammar": <0-100>,
    "vocabulary": <0-100>,
    "pronunciation": <0-100>
  }
}
Keep weak_spans to at most 4 items. Score fairly and encouragingly on 0-100 calibrated for Indonesian EFL Camp learners (do not penalize natural Indonesian accent if intelligible, and reward fluent, coherent responses even with minor tense slips): 80-95 (Grade A) for fluent, well-developed, clear responses; 60-79 (Grade B) for solid communication with minor grammar/vocab gaps; 40-59 (Grade C) for basic understandable responses.`;

      const aiData = await callGemini(apiKey, prompt, audioBase64, audioMime, 0.15);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            transcript: String(aiData?.transcript || answerRaw).trim(),
            weak_spans: Array.isArray(aiData?.weak_spans) ? aiData.weak_spans.slice(0, 4) : [],
            tip: String(aiData?.tip || '').trim(),
            scores: aiData?.scores
              ? {
                  fluency_coherence: clampScore(aiData.scores.fluency_coherence),
                  grammar: clampScore(aiData.scores.grammar),
                  vocabulary: clampScore(aiData.scores.vocabulary),
                  pronunciation: clampScore(aiData.scores.pronunciation),
                }
              : null,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ─── MODE 2: MONOLOGUE (10-Question Storytelling Evaluation) ──────────────
    if (mode === 'monologue') {
      const testTitle = String(body?.test_title || body?.topic || 'Storytelling Task');
      const levelHint = Number(body?.level || 0) || (/\b(1st|first)\b|1stt/i.test(testTitle) ? 1 : (/\b(3rd|third)\b|3stt/i.test(testTitle) ? 3 : 2));
      const levelCalibration = levelHint === 1
        ? 'LEVEL 1 (1st Step — Elementary A1–A2): Prioritize courage to speak, basic fluency, and on-topic answers. Simple sentences are completely fine; do NOT penalize basic grammar slips if the meaning is clear (80–94 Grade A for fluent, relevant responses).'
        : (levelHint === 3
          ? 'LEVEL 3 (3rd Step — Intermediate B1–B2): Expect well-developed ideas, varied complex sentences, richer vocabulary, and stronger grammatical accuracy for 85–95.'
          : 'LEVEL 2 (2nd Step — Pre-Intermediate A2–B1): Reward fluent, expressive, well-developed answers with natural connectors (because, so, when, if). Minor grammar slips (e.g. occasional article, plural, or word-order slip) are completely acceptable in the 82–92 (Grade A / EXCELLENT) band.');
      const targetVocab = Array.isArray(body?.target_vocab)
        ? body.target_vocab
        : (Array.isArray(body?.targetVocab) ? body.targetVocab : []);
      const minWords = Math.max(10, Number(body?.min_words || 30));
      const answers = Array.isArray(body?.answers)
        ? body.answers
        : (Array.isArray(body?.entries) ? body.entries : []);

      const cleanedEntries = answers.map((a: any, idx: number) => {
        const cleanText = cleanSttTranscript(String(a?.student_answer || a?.answer || ''));
        const wc = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 0;
        const audioScores = a?.audio_scores || null;
        return {
          index: idx + 1,
          question: String(a?.question || a?.question_text || `Question ${idx + 1}`),
          answer: cleanText,
          word_count: wc,
          meets_min_words: wc >= minWords,
          audio_scores: audioScores,
        };
      });

      const answeredCount = cleanedEntries.filter((e: any) => e.word_count > 0).length;
      const completedCount = cleanedEntries.filter((e: any) => e.meets_min_words).length;
      const taskCompleted = cleanedEntries.length > 0 && completedCount === cleanedEntries.length;

      if (answeredCount === 0) {
        const emptyRes = buildFourPillarResponse(
          0,
          0,
          0,
          0,
          {
            fluency_coherence: 'No spoken responses recorded.',
            grammar: 'No sentences recorded.',
            vocabulary: 'No vocabulary usage recorded.',
            pronunciation: 'No audio or speech recorded.',
            summary: 'No spoken answers were recorded for this storytelling task.',
          },
          {
            task_completed: false,
            completed_questions: 0,
            total_questions: cleanedEntries.length || 10,
            audio_evaluated: false,
          }
        );
        return new Response(JSON.stringify({ success: true, data: emptyRes }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check if per-question audio scores exist from Gemini quick_check
      const audioEntries = cleanedEntries.filter((e: any) => e.audio_scores && typeof e.audio_scores.pronunciation === 'number');
      const hasAudioScores = audioEntries.length > 0;

      const avgAudio = hasAudioScores
        ? {
            fluency_coherence: Math.round(audioEntries.reduce((s: number, e: any) => s + clampScore(e.audio_scores.fluency_coherence), 0) / audioEntries.length),
            grammar: Math.round(audioEntries.reduce((s: number, e: any) => s + clampScore(e.audio_scores.grammar), 0) / audioEntries.length),
            vocabulary: Math.round(audioEntries.reduce((s: number, e: any) => s + clampScore(e.audio_scores.vocabulary), 0) / audioEntries.length),
            pronunciation: Math.round(audioEntries.reduce((s: number, e: any) => s + clampScore(e.audio_scores.pronunciation), 0) / audioEntries.length),
          }
        : null;

      const transcriptBlock = cleanedEntries
        .map((e: any) => `Q${e.index}: ${e.question}\nA${e.index} (${e.word_count} words): ${e.answer || '(no response)'}`)
        .join('\n\n');

      const prompt = `You are an international English Speaking & Storytelling examiner following IELTS / Cambridge / CEFR standards.
Task: ${testTitle}
Target Vocabulary: ${targetVocab.length ? targetVocab.join(', ') : 'General narrative vocabulary'}
Questions Completed (${minWords}+ words): ${completedCount} / ${cleanedEntries.length}
${avgAudio ? `Verified Per-Question Audio Sub-Scores Average (${audioEntries.length} clips heard by Gemini): FC=${avgAudio.fluency_coherence}, GR=${avgAudio.grammar}, VC=${avgAudio.vocabulary}, PR=${avgAudio.pronunciation}` : 'Evaluation Mode: Transcript-based (no raw audio clips attached; tolerate minor STT homophones/mic glitches).'}

Evaluate holistically on a 0–100 scale using the 4 EQUAL-WEIGHT (25% each) international criteria:
1. fluency_coherence (25%): Fluency, natural conversational flow, logical idea sequencing, discourse markers, and relevance to each specific question. STRICTLY penalize repetitive looping (repeating the same sentences/paragraphs just to fill time) or reading disconnected bullet-point notes aloud.
2. grammar (25%): Grammatical range & accuracy, and TENSE APPROPRIATENESS per question (expect Past Tense ONLY when the question asks about past events/experiences; accept Present Simple/Continuous for habits, descriptions, facts, and opinions; accept Future/Modal "would/will" for future plans or hypothetical questions — do NOT penalize Present/Future answers on non-past prompts).
3. vocabulary (25%): Lexical resource, descriptive precision, and Target Vocabulary usage (penalize heavily if the student recycles the exact same few phrases repeatedly).
4. pronunciation (25%): ${avgAudio ? 'Use the verified audio pronunciation score as primary anchor (~' + avgAudio.pronunciation + ') for intelligibility, INTONATION (natural pitch rise/fall, sentence stress, expressive tone vs flat/monotone reading), and pacing.' : 'Estimate intelligibility & phonological clarity from transcript readability and phrasing (note that raw audio was absent).'}

TopsCore Indonesian EFL Camp Calibration Guide — ${levelCalibration}
- 80–100 (A / ★): Strong, fluent, coherent, on-topic responses calibrated to the student's level (minor grammatical slips are acceptable at 80–92).
- 60–79 (B): Solid communication — conveys main ideas clearly with noticeable hesitation or recurring simple grammar/vocabulary gaps.
- 40–59 (C - Pass): Developing elementary — understandable basic narrative with frequent errors or short responses.
- 20–39 (D): Fragmented, very short, or heavy communication breakdown.
- 0–19 (E): Minimal English output, off-topic, or empty.

Student Transcripts:
${transcriptBlock}

Return strict JSON:
{
  "fluency_coherence": <0-100>,
  "grammar": <0-100>,
  "vocabulary": <0-100>,
  "pronunciation": <0-100>,
  "feedback_fluency_coherence": "<1-2 concise sentences>",
  "feedback_grammar": "<1-2 concise sentences>",
  "feedback_vocabulary": "<1-2 concise sentences>",
  "feedback_pronunciation": "<1-2 concise sentences>",
  "summary": "<2-3 concise sentences overall feedback>"
}`;

      const ai = await callGemini(apiKey, prompt, undefined, undefined, 0.2, [
        'fluency_coherence',
        'grammar',
        'vocabulary',
        'pronunciation',
      ], FOUR_PILLAR_SCHEMA);
      const result = buildFourPillarResponse(
        ai.fluency_coherence,
        ai.grammar,
        ai.vocabulary,
        avgAudio ? Math.round((clampScore(ai.pronunciation) + avgAudio.pronunciation) / 2) : ai.pronunciation,
        {
          fluency_coherence: ai.feedback_fluency_coherence,
          grammar: ai.feedback_grammar,
          vocabulary: ai.feedback_vocabulary,
          pronunciation: ai.feedback_pronunciation,
          summary: ai.summary,
        },
        {
          task_completed: taskCompleted,
          completed_questions: completedCount,
          total_questions: cleanedEntries.length,
          audio_evaluated: hasAudioScores,
        }
      );

      return new Response(JSON.stringify({ success: true, data: result }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── MODE 3: DIALOGUE (Live Dialogue Exam) ───────────────────────────
    if (mode === 'dialogue') {
      const studentName = String(body?.studentName || 'Student');
      const studentId = String(body?.studentId || '');
      const topic = String(body?.topic || 'Dialogue Exam');
      const targetVocab = Array.isArray(body?.targetVocab) ? body.targetVocab : [];
      const chatLog = Array.isArray(body?.chatLog) ? body.chatLog : [];
      const audioBase64 = typeof body?.audio_base64 === 'string' && body.audio_base64.length > 0 ? body.audio_base64 : undefined;
      const audioMime = String(body?.audio_mime_type || 'audio/webm');

      const studentTurns = chatLog.filter((t: any) => !studentId || String(t.speakerId) === studentId || String(t.speakerName || '').toLowerCase() === studentName.toLowerCase());
      const dialogueText = chatLog
        .map((t: any, i: number) => `[Turn ${i + 1} | ${t.speakerName || t.speakerId || 'Speaker'}]: ${cleanSttTranscript(t.text || '')}`)
        .join('\n');

      if (!audioBase64 && studentTurns.length === 0) {
        const emptyRes = buildFourPillarResponse(0, 0, 0, 0, {
          fluency_coherence: 'No spoken turns recorded.',
          grammar: 'No grammar sample recorded.',
          vocabulary: 'No vocabulary recorded.',
          pronunciation: 'No audio recorded.',
          summary: 'No spoken dialogue was recorded for this student.',
        });
        return new Response(JSON.stringify({ success: true, data: emptyRes }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const prompt = `You are an international English Speaking examiner (IELTS / Cambridge / CEFR) evaluating ONE specific participant in a live group dialogue exam.
Target Student: ${studentName}
Topic: ${topic}
Target Vocabulary: ${targetVocab.length ? targetVocab.join(', ') : 'General conversational vocabulary'}

${audioBase64 ? 'Listen to the attached audio recording of the target student alongside the conversation log below.' : 'Evaluate based on the conversation log below (be tolerant of minor browser STT homophones).'}

Conversation Log:
${dialogueText || '(Audio-only session)'}

Score ONLY ${studentName} on a 0–100 scale across the 4 EQUAL-WEIGHT (25% each) international pillars:
1. fluency_coherence (25%): Turn-taking flow, responsiveness to partner(s), logical coherence, and topic relevance. (If completely off-topic, cap <= 40).
2. grammar (25%): Grammatical range & accuracy in spontaneous conversation.
3. vocabulary (25%): Lexical resource & Target Vocabulary integration.
4. pronunciation (25%): Intelligibility, word/sentence stress, and natural conversational intonation.

Return strict JSON:
{
  "fluency_coherence": <0-100>,
  "grammar": <0-100>,
  "vocabulary": <0-100>,
  "pronunciation": <0-100>,
  "feedback_fluency_coherence": "<1-2 concise sentences>",
  "feedback_grammar": "<1-2 concise sentences>",
  "feedback_vocabulary": "<1-2 concise sentences>",
  "feedback_pronunciation": "<1-2 concise sentences>",
  "summary": "<2-3 concise sentences overall feedback>"
}`;

      const ai = await callGemini(apiKey, prompt, audioBase64, audioMime, 0.2, [
        'fluency_coherence',
        'grammar',
        'vocabulary',
        'pronunciation',
      ], FOUR_PILLAR_SCHEMA);
      const result = buildFourPillarResponse(
        ai.fluency_coherence,
        ai.grammar,
        ai.vocabulary,
        ai.pronunciation,
        {
          fluency_coherence: ai.feedback_fluency_coherence,
          grammar: ai.feedback_grammar,
          vocabulary: ai.feedback_vocabulary,
          pronunciation: ai.feedback_pronunciation,
          summary: ai.summary,
        },
        { audio_evaluated: Boolean(audioBase64) }
      );

      return new Response(JSON.stringify({ success: true, data: result }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── MODE 4: FINAL EXAM 4-PILLAR (Tutor Desk 3rd Speaking Interview) ─────
    if (mode === 'final_exam_4pillar') {
      const studentName = String(body?.studentName || 'Student');
      const rawAudio = body?.audio_base64 ?? body?.audioBase64;
      const audioBase64 = typeof rawAudio === 'string' && rawAudio.length > 0 ? rawAudio : undefined;
      const rawMime = String(body?.audio_mime_type || body?.mimeType || 'audio/webm');
      const audioMime = rawMime.split(';')[0].trim() || 'audio/webm';

      if (!audioBase64) {
        return new Response(JSON.stringify({ success: false, error: 'No audio recording provided for final exam analysis.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const FINAL_EXAM_SCHEMA = {
        type: 'OBJECT',
        properties: {
          examiner_turns_ignored: { type: 'INTEGER' },
          student_only_transcript: { type: 'STRING' },
          ...FOUR_PILLAR_SCHEMA.properties,
        },
        required: [
          'examiner_turns_ignored',
          'student_only_transcript',
          ...FOUR_PILLAR_SCHEMA.required,
        ],
      };

      const prompt = `You are a supportive, encouraging English Speaking examiner grading a **CEFR A1–A2 / B1–B2 Indonesian EFL Camp 3rd-Step** Final Exam interview recording.
Target Student: ${studentName}

STRICT 3-STEP SPEAKER DIARIZATION & ISOLATION (MANDATORY):
The audio contains a live interview with **2 Examiners/Tutors + 1 Student (${studentName})** (up to 3 speakers in the room):
- **Examiners / Tutors (1 or 2 people)**: ask interview questions, repeat/rephrase questions, give hints, translate, or say "okay / good / next".
- **Student (${studentName})**: the single candidate being tested, answering the questions.

You MUST perform these 3 steps in order:
1. **Step 1 (Diarize Multi-Examiner)**: Separate ALL Examiners/Tutors from ${studentName}'s voice acoustically and contextually. Count how many total Examiner/Tutor turns you excluded (\`examiner_turns_ignored\`).
2. **Step 2 (Isolate Student Speech)**: In \`student_only_transcript\`, transcribe **ONLY ${studentName}'s spoken responses** (including any Indonesian words or repeated phrases the student actually said — DO NOT clean them up or hide them, and DO NOT include Examiner speech).
3. **Step 3 (Score ONLY Student Quality — NOT Duration)**: Grade **strictly and exclusively** on ${studentName}'s own original English output.

CRITICAL PENALTY & QUALITY RULES (DO NOT SCORE BY DURATION):
- **Indonesian / Code-Switching Penalty**: If ${studentName} answers in Bahasa Indonesia or inserts Indonesian words because they cannot express it in English, penalize **Vocabulary** and **Fluency** noticeably (Indonesian does NOT count as English fluency).
- **Examiner Prompting / Repeated Questions**: If the Examiners have to repeat, simplify, or rephrase the same question multiple times for ${studentName} to understand, or feed hints/translations, cap **Fluency** and **Vocabulary** (this shows comprehension/production difficulty).
- **Repetition / Echoing Penalty**: Repeating the exact same sentences/ideas over and over, or simply echoing the Examiner's words, MUST NOT be rewarded — judge strictly on **unique, original English sentences**.
- **Duration ≠ Score**: A shorter interview with clear, independent English scores HIGHER than a long recording full of pauses, repetitions, Indonesian words, and heavy Examiner prompting.

CALIBRATION FOR TOPSCORE LEARNERS (CEFR A1–A2 / B1–B2):
- Be fair and encouraging for Indonesian EFL learners (do not penalize a natural Indonesian accent if words are intelligible), **but do NOT artificially inflate weak or heavily prompted performances**:
  • 100 (25/25) [★ Perfect]: Exceptional mastery — native-like fluency, zero errors, rich vocabulary, effortless clarity.
  • 87–99 (22–24/25) [B1–B2 / Grade A]: Genuinely independent, fluent, and clear communication; varied original sentences, minimal errors, almost zero Indonesian.
  • 74–86 (19–21/25) [A2+–B1 / Grade B]: Solid communication — conveys main ideas clearly in English with natural pauses or minor grammar slips, without heavy prompting or Indonesian fallback.
  • 60–73 (15–18/25) [A1+–A2 / Grade C]: Good developing elementary — understandable basic English with noticeable hesitation, repetition, or occasional prompting, but completes the interview.
  • 40–59 (10–14/25) [Below A1 / Grade D]: Limited original English, frequent hesitation, or noticeable Indonesian usage.
  • 0–39 (0–9/25) [Grade E]: Minimal English output, heavy Indonesian usage, or complete communication breakdown.

Score ONLY ${studentName} on a 0–100 scale across the 4 EQUAL-WEIGHT (25% each) pillars:
1. fluency_coherence (25%): Willingness to speak, conversational flow, and ability to answer questions logically.
2. grammar (25%): Basic sentence control, tense awareness, and comprehensibility of structure.
3. vocabulary (25%): Everyday vocabulary range and ability to express personal ideas/experiences.
4. pronunciation (25%): Overall intelligibility to a listener (do not penalize natural Indonesian accent if words are understandable).

Write constructive, encouraging feedback suitable to show directly to the student.

Return strict JSON matching the schema.`;

      const ai = await callGemini(apiKey, prompt, audioBase64, audioMime, 0.2, [
        'fluency_coherence',
        'grammar',
        'vocabulary',
        'pronunciation',
      ], FINAL_EXAM_SCHEMA);
      const result = buildFourPillarResponse(
        ai.fluency_coherence,
        ai.grammar,
        ai.vocabulary,
        ai.pronunciation,
        {
          fluency_coherence: ai.feedback_fluency_coherence,
          grammar: ai.feedback_grammar,
          vocabulary: ai.feedback_vocabulary,
          pronunciation: ai.feedback_pronunciation,
          summary: ai.summary,
        },
        {
          audio_evaluated: true,
          examiner_turns_ignored: Number(ai.examiner_turns_ignored || 0),
          student_only_transcript: String(ai.student_only_transcript || '').trim(),
        }
      );

      // Final Exam rubric stores 0–25 per pillar (total 0–100)
      const to25 = (v: number) => Math.max(0, Math.min(25, Math.round(Number(v || 0) / 4)));
      const fluency = to25(result.rubric.fluency_coherence);
      const grammar = to25(result.rubric.grammar);
      const lexical = to25(result.rubric.vocabulary);
      const pronunciation = to25(result.rubric.pronunciation);

      return new Response(JSON.stringify({
        success: true,
        fluency,
        grammar,
        lexical,
        pronunciation,
        total: fluency + grammar + lexical + pronunciation,
        feedback: result.feedback,
        scores: { fluency, grammar, lexical, pronunciation },
        data: result,
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── MODE: project_passion_5w1h (Blank-Canvas Free Typing 5W1H Analysis) ──
    if (mode === 'project_passion_5w1h') {
      const text = String(body.text || '').trim();
      if (!text || text.length < 15) {
        return new Response(JSON.stringify({
          success: false,
          error: 'Please write at least a couple of sentences before submitting for analysis.',
        }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const STAGE_PASS_MIN = 15; // 15 / 25 = 60% (Grade C minimum per pillar)
      const PASSION_SCHEMA = {
        type: 'OBJECT',
        properties: {
          vocabulary_score: { type: 'INTEGER' },
          vocabulary_errors: { type: 'ARRAY', items: { type: 'STRING' } },
          vocabulary_feedback: { type: 'STRING' },
          grammar_score: { type: 'INTEGER' },
          grammar_errors: { type: 'ARRAY', items: { type: 'STRING' } },
          grammar_feedback: { type: 'STRING' },
          task_response_score: { type: 'INTEGER' },
          task_response_feedback: { type: 'STRING' },
          coherence_score: { type: 'INTEGER' },
          coherence_errors: { type: 'ARRAY', items: { type: 'STRING' } },
          coherence_feedback: { type: 'STRING' },
          score: { type: 'INTEGER' },
          failed_stage: { type: 'STRING', enum: ['NONE', 'VOCABULARY', 'GRAMMAR', 'TASK_RESPONSE', 'COHERENCE'] },
          retry_reason: { type: 'STRING' },
          tone_feedback: { type: 'STRING' },
          what_present: { type: 'BOOLEAN' },
          what_excerpt: { type: 'STRING' },
          what_feedback: { type: 'STRING' },
          why_present: { type: 'BOOLEAN' },
          why_excerpt: { type: 'STRING' },
          why_feedback: { type: 'STRING' },
          where_present: { type: 'BOOLEAN' },
          where_excerpt: { type: 'STRING' },
          where_feedback: { type: 'STRING' },
          who_present: { type: 'BOOLEAN' },
          who_excerpt: { type: 'STRING' },
          who_feedback: { type: 'STRING' },
          when_present: { type: 'BOOLEAN' },
          when_excerpt: { type: 'STRING' },
          when_feedback: { type: 'STRING' },
          how_present: { type: 'BOOLEAN' },
          how_excerpt: { type: 'STRING' },
          how_feedback: { type: 'STRING' },
          summary: { type: 'STRING' },
        },
        required: [
          'vocabulary_score', 'vocabulary_errors',
          'grammar_score', 'grammar_errors',
          'task_response_score',
          'coherence_score', 'coherence_errors',
          'score', 'failed_stage', 'retry_reason',
          'what_present', 'why_present', 'where_present', 'who_present', 'when_present', 'how_present',
          'summary',
        ],
      };

      const prompt = `You are a ZERO-TOLERANCE certified IELTS / CEFR international writing examiner evaluating a student's "Passion & Ambition" essay for real-world professional readiness.

Student text:
"""
${text.slice(0, 6000)}
"""

EVALUATE IN THIS STRICT SEQUENTIAL ORDER (1 -> 2 -> 3 -> 4). A student is NOT allowed to submit until ALL 4 stages are 100% CLEAN and VALID. Stop failed_stage at the FIRST stage with ANY error!

STAGE 1 — VOCABULARY (vocabulary_score, 1–25) [CHECK FIRST — ZERO TOLERANCE]:
- Inspect every single word for spelling errors, typos, unintelligible/gibberish words, informal slang, or SMS/chat abbreviations ("u", "r", "ur", "gonna", "wanna", "btw", "cos", "cuz", "idk", "tbh", "pls", "thx", "im", "dont", "cant", "wont", etc.).
- Put EVERY single misspelled/typo/slang/abbreviated/wrong word into \`vocabulary_errors\` as "wrong_word -> correct_word".
- If there is even 1 error in \`vocabulary_errors\`, or vocabulary_score < ${STAGE_PASS_MIN}: set failed_stage = "VOCABULARY" and list every word to fix in retry_reason.
- Only return \`vocabulary_errors: []\` when spelling, word choice, and formal register are 100% clean.

STAGE 2 — GRAMMAR (grammar_score, 1–25) [CHECK SECOND — ZERO TOLERANCE]:
- FUTURE/AMBITION TENSES: Sentences stating future goals/plans MUST properly use future/intention forms ("will", "be going to", "would like to", "plan to", "aim to", "hope to"). Flag ANY bare present tense or missing future modal for future ambitions.
- NARRATIVE/PAST TENSES: Past experiences/inspiration must use accurate, consistent past tense.
- Check subject-verb agreement, missing/wrong articles (a/an/the), wrong prepositions, lowercase "i", missing sentence capitalization, and missing/incorrect punctuation.
- Put EVERY single grammar error into \`grammar_errors\` as "incorrect phrase -> corrected phrase (short reason)".
- If failed_stage is still "NONE" and (there is even 1 error in \`grammar_errors\` OR grammar_score < ${STAGE_PASS_MIN}): set failed_stage = "GRAMMAR" and quote the exact grammar errors in retry_reason.
- Only return \`grammar_errors: []\` when grammar is 100% correct.

STAGE 3 — TASK RESPONSE / 5W1H (task_response_score, 1–25) [CHECK THIRD]:
- Verify ALL 6 mandatory 5W1H dimensions appear clearly, specifically, and professionally:
  * WHAT: Target job / career ambition and industry/role.
  * WHY: Personal passion, reason, or motivation for choosing that job.
  * WHERE: Where the student intends to work (city, country, abroad, workplace type).
  * WHO: Person, mentor, family member, or figure who inspired them.
  * WHEN: Clear timeline or plan for when they will prepare or start pursuing this goal.
  * HOW: Concrete actionable steps to achieve it, including current strengths and skill gaps to improve.
- If failed_stage is still "NONE" and (any 5W1H element is missing/unclear OR task_response_score < ${STAGE_PASS_MIN}): set failed_stage = "TASK_RESPONSE" and specify which 5W1H details to add or sharpen in retry_reason.

STAGE 4 — COHERENCE & COHESION (coherence_score, 1–25) [CHECK FOURTH]:
- Check logical progression (background -> present -> future plan), clear paragraphing, and accurate cohesive linking devices ("therefore", "furthermore", "in addition", "consequently", "for example").
- Put ANY structural, run-on, abrupt jump, or missing transition issue into \`coherence_errors\`.
- If failed_stage is still "NONE" and (there is even 1 item in \`coherence_errors\` OR coherence_score < ${STAGE_PASS_MIN}): set failed_stage = "COHERENCE" and explain what to fix in retry_reason.
- Only return \`coherence_errors: []\` when coherence and cohesion are 100% clear and well-structured.

Scoring Rules:
- Be STRICT and objective. Do NOT inflate scores.
- Compute score = vocabulary_score + grammar_score + task_response_score + coherence_score (strictly 4–100).
- Only set failed_stage = "NONE" and retry_reason = "" when ALL 4 stages are 100% clean (0 vocab errors, 0 grammar errors, all 6 5W1H clear, 0 coherence errors, all scores >= ${STAGE_PASS_MIN}).
- Never invent content that is not present in the student's text.
- Return strict JSON matching the schema.`;

      const ai = await callGemini(apiKey, prompt, undefined, undefined, 0.1, ['score'], PASSION_SCHEMA);
      const clamp25 = (v: unknown) => Math.max(1, Math.min(25, Math.round(Number(v) || 1)));
      const vocabulary_score = clamp25(ai.vocabulary_score);
      const grammar_score = clamp25(ai.grammar_score);
      const task_response_score = clamp25(ai.task_response_score);
      const coherence_score = clamp25(ai.coherence_score);
      const toStrArr = (v: unknown) => Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean) : [];
      const vocabulary_errors = toStrArr(ai.vocabulary_errors);
      const grammar_errors = toStrArr(ai.grammar_errors);
      const coherence_errors = toStrArr(ai.coherence_errors);
      const detected_5w1h = {
        what: { present: Boolean(ai.what_present), excerpt: String(ai.what_excerpt || ''), feedback: String(ai.what_feedback || '') },
        why: { present: Boolean(ai.why_present), excerpt: String(ai.why_excerpt || ''), feedback: String(ai.why_feedback || '') },
        where: { present: Boolean(ai.where_present), excerpt: String(ai.where_excerpt || ''), feedback: String(ai.where_feedback || '') },
        who: { present: Boolean(ai.who_present), excerpt: String(ai.who_excerpt || ''), feedback: String(ai.who_feedback || '') },
        when: { present: Boolean(ai.when_present), excerpt: String(ai.when_excerpt || ''), feedback: String(ai.when_feedback || '') },
        how: { present: Boolean(ai.how_present), excerpt: String(ai.how_excerpt || ''), feedback: String(ai.how_feedback || '') },
      };
      const missing5w1h = Object.entries(detected_5w1h).filter(([, v]) => !v.present).map(([k]) => k.toUpperCase());

      // Deterministic ZERO-TOLERANCE sequential gate: VOCABULARY -> GRAMMAR -> 5W1H (TASK_RESPONSE) -> COHERENCE
      let failed_stage = 'NONE';
      let retry_reason = String(ai.retry_reason || '').trim();
      const rawFailed = String(ai.failed_stage || 'NONE').toUpperCase();
      if (vocabulary_errors.length > 0 || vocabulary_score < STAGE_PASS_MIN || rawFailed === 'VOCABULARY') {
        failed_stage = 'VOCABULARY';
        if (!retry_reason) retry_reason = vocabulary_errors.length > 0
          ? `Fix misspelled/slang word(s): ${vocabulary_errors.join('; ')}`
          : String(ai.vocabulary_feedback || 'Fix all spelling, typos, slang, or abbreviations before submitting.');
      } else if (grammar_errors.length > 0 || grammar_score < STAGE_PASS_MIN || rawFailed === 'GRAMMAR') {
        failed_stage = 'GRAMMAR';
        if (!retry_reason) retry_reason = grammar_errors.length > 0
          ? `Fix grammar error(s): ${grammar_errors.join('; ')}`
          : String(ai.grammar_feedback || 'Fix all grammar, tense (including future modals like "will"), capitalization, and punctuation errors.');
      } else if (missing5w1h.length > 0 || task_response_score < STAGE_PASS_MIN || rawFailed === 'TASK_RESPONSE') {
        failed_stage = 'TASK_RESPONSE';
        if (!retry_reason) retry_reason = missing5w1h.length > 0
          ? `Add clear, specific details for missing 5W1H element(s): ${missing5w1h.join(', ')}.`
          : String(ai.task_response_feedback || 'Make all 6 5W1H details clear, specific, and professional.');
      } else if (coherence_errors.length > 0 || coherence_score < STAGE_PASS_MIN || rawFailed === 'COHERENCE') {
        failed_stage = 'COHERENCE';
        if (!retry_reason) retry_reason = coherence_errors.length > 0
          ? `Fix flow/cohesion issue(s): ${coherence_errors.join('; ')}`
          : String(ai.coherence_feedback || 'Improve logical flow, paragraphing, and linking words.');
      } else {
        retry_reason = '';
      }

      const score = Math.max(4, Math.min(100, vocabulary_score + grammar_score + task_response_score + coherence_score));
      const { grade, predicate } = scoreToGrade(score, 60, 100);
      return new Response(JSON.stringify({
        success: true,
        score,
        grade,
        predicate,
        can_submit: failed_stage === 'NONE',
        stage_order: ['VOCABULARY', 'GRAMMAR', 'TASK_RESPONSE', 'COHERENCE'],
        failed_stage,
        retry_reason,
        vocabulary_score,
        vocabulary_errors,
        vocabulary_feedback: String(ai.vocabulary_feedback || ''),
        grammar_score,
        grammar_errors,
        grammar_feedback: String(ai.grammar_feedback || ''),
        task_response_score,
        task_response_feedback: String(ai.task_response_feedback || ''),
        coherence_score,
        coherence_errors,
        coherence_feedback: String(ai.coherence_feedback || ''),
        tone_feedback: String(ai.tone_feedback || ''),
        detected_5w1h,
        summary: String(ai.summary || ''),
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── MODE: project_cover_letter (8-Part Official Format + CV Consistency) ──
    if (mode === 'project_cover_letter') {
      const letter = body.coverLetter || {};
      const cvCtx = JSON.stringify(body.cvContext || {}).slice(0, 3500);
      const passionCtx = String(body.passionContext || '').slice(0, 2000);

      const CL_SCHEMA = {
        type: 'OBJECT',
        properties: {
          score: { type: 'INTEGER' },
          grammar_feedback: { type: 'STRING' },
          vocabulary_feedback: { type: 'STRING' },
          tone_feedback: { type: 'STRING' },
          consistency_issues: { type: 'ARRAY', items: { type: 'STRING' } },
          missing_or_weak_parts: { type: 'ARRAY', items: { type: 'STRING' } },
          summary: { type: 'STRING' },
        },
        required: ['score', 'summary'],
      };

      const prompt = `You are a professional English career coach evaluating a student's 8-part Cover Letter (Headings, Date, Recipients, Salutation, Opening, Promoting Yourself, Call to Action, Name & Signature).

Student Cover Letter JSON:
${JSON.stringify(letter).slice(0, 5000)}

Student CV Context (check consistency — education, skills, experience, target role):
${cvCtx}

Student Passion & Ambition Essay:
"""
${passionCtx}
"""

Evaluate:
1. Completeness & formatting of all 8 official cover letter parts.
2. Grammar, vocabulary, and professional tone.
3. Consistency between the cover letter and the student's CV + Passion & Ambition essay (list concrete mismatches in consistency_issues, or empty array if consistent).
4. Score 0–100 fairly for CEFR A2–B2 learners.
Return strict JSON matching the schema.`;

      const ai = await callGemini(apiKey, prompt, undefined, undefined, 0.2, ['score'], CL_SCHEMA);
      const score = clampScore(ai.score);
      const { grade, predicate } = scoreToGrade(score, 60, 100);
      return new Response(JSON.stringify({
        success: true,
        score,
        grade,
        predicate,
        grammar_feedback: String(ai.grammar_feedback || ''),
        vocabulary_feedback: String(ai.vocabulary_feedback || ''),
        tone_feedback: String(ai.tone_feedback || ''),
        consistency_issues: Array.isArray(ai.consistency_issues) ? ai.consistency_issues.map(String) : [],
        missing_or_weak_parts: Array.isArray(ai.missing_or_weak_parts) ? ai.missing_or_weak_parts.map(String) : [],
        summary: String(ai.summary || ''),
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── MODE: project_interview_prep (10 Qs Context-Aware 4-Pillar Eval) ─────
    if (mode === 'project_interview_prep') {
      const questionText = String(body.questionText || '').trim();
      const rawTranscript = cleanSttTranscript(body.transcript || '');
      const rawAudio = body?.audio_base64 ?? body?.audioBase64;
      const audioBase64 = typeof rawAudio === 'string' && rawAudio.length > 0 ? rawAudio : undefined;
      const rawMime = String(body?.audio_mime_type || body?.mimeType || 'audio/webm');
      const audioMime = rawMime.split(';')[0].trim() || 'audio/webm';
      const cvCtx = JSON.stringify(body.cvContext || {}).slice(0, 3000);
      const clCtx = JSON.stringify(body.coverLetterContext || {}).slice(0, 2000);
      const passionCtx = String(body.passionContext || '').slice(0, 1500);

      if (!rawTranscript && !audioBase64) {
        return new Response(JSON.stringify({
          success: false,
          error: 'No spoken or typed answer provided.',
        }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const INT_SCHEMA = {
        type: 'OBJECT',
        properties: {
          fluency_coherence: { type: 'INTEGER' },
          grammar: { type: 'INTEGER' },
          vocabulary: { type: 'INTEGER' },
          pronunciation: { type: 'INTEGER' },
          consistency_note: { type: 'STRING' },
          feedback_fluency_coherence: { type: 'STRING' },
          feedback_grammar: { type: 'STRING' },
          feedback_vocabulary: { type: 'STRING' },
          feedback_pronunciation: { type: 'STRING' },
          summary: { type: 'STRING' },
        },
        required: ['fluency_coherence', 'grammar', 'vocabulary', 'pronunciation', 'consistency_note', 'summary'],
      };

      const prompt = `You are a supportive HR interviewer evaluating a student's answer to a job interview question.
Question: "${questionText}"
${rawTranscript ? `Student Transcript/Answer: """${rawTranscript.slice(0, 3000)}"""` : 'Evaluate strictly from the attached audio.'}

Student's Own Documents (check if the answer aligns honestly and consistently):
- Passion & Ambition: ${passionCtx}
- CV Data: ${cvCtx}
- Cover Letter: ${clCtx}

Score 0–100 across the 4 equal-weight (25% each) pillars:
1. fluency_coherence: Natural flow, directness, professionalism.
2. grammar: Sentence control and accuracy.
3. vocabulary: Professional lexical choice (note: any natural English vocabulary is accepted).
4. pronunciation: Intelligibility (if text-only with no audio, base on spelling/clarity conservatively and note text mode).

In consistency_note, clearly state whether the answer matches the student's CV, Cover Letter, and Passion & Ambition (or flag any contradiction/missing link).
Return strict JSON matching the schema.`;

      const ai = await callGemini(
        apiKey,
        prompt,
        audioBase64 || undefined,
        audioMime || undefined,
        0.2,
        ['fluency_coherence', 'grammar', 'vocabulary', 'pronunciation'],
        INT_SCHEMA
      );
      const result = buildFourPillarResponse(
        ai.fluency_coherence,
        ai.grammar,
        ai.vocabulary,
        ai.pronunciation,
        {
          fluency_coherence: ai.feedback_fluency_coherence,
          grammar: ai.feedback_grammar,
          vocabulary: ai.feedback_vocabulary,
          pronunciation: ai.feedback_pronunciation,
          summary: ai.summary,
        },
        {
          audio_evaluated: Boolean(audioBase64),
          consistency_note: String(ai.consistency_note || ''),
        }
      );
      return new Response(JSON.stringify({
        success: true,
        score: result.final_score,
        grade: result.grade,
        predicate: result.predicate,
        consistency_note: String(ai.consistency_note || ''),
        data: result,
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── MODE: project_cv_review (8-Part CV Quality & Grammar Review) ─────────
    if (mode === 'project_cv_review') {
      const cvData = body.cvContext || {};
      const passionCtx = String(body.passionContext || '').slice(0, 2000);

      const CV_SCHEMA = {
        type: 'OBJECT',
        properties: {
          score: { type: 'INTEGER' },
          grammar_feedback: { type: 'STRING' },
          clarity_feedback: { type: 'STRING' },
          missing_or_weak_sections: { type: 'ARRAY', items: { type: 'STRING' } },
          consistency_note: { type: 'STRING' },
          summary: { type: 'STRING' },
        },
        required: ['score', 'summary'],
      };

      const prompt = `You are a professional English career coach reviewing a student's 8-part Curriculum Vitae (CV) before they export it as PDF.

Student CV JSON:
${JSON.stringify(cvData).slice(0, 5000)}

Student Passion & Ambition Essay (for alignment check):
"""
${passionCtx}
"""

Evaluate:
1. Completeness of key CV parts (Personal Info, Target Role, About Me / Summary, Education, Experience, Skills, Training, Achievements, References).
2. Grammar, spelling, and action-verb strength in About Me and Experience bullet points.
3. Alignment between Target Role/Skills in CV and the student's Passion & Ambition essay.
4. Score 0–100 fairly for CEFR A2–B2 learners.
Return strict JSON matching the schema.`;

      const ai = await callGemini(apiKey, prompt, undefined, undefined, 0.2, ['score'], CV_SCHEMA);
      const score = clampScore(ai.score);
      const { grade, predicate } = scoreToGrade(score, 60, 100);
      return new Response(JSON.stringify({
        success: true,
        score,
        grade,
        predicate,
        grammar_feedback: String(ai.grammar_feedback || ''),
        clarity_feedback: String(ai.clarity_feedback || ''),
        missing_or_weak_sections: Array.isArray(ai.missing_or_weak_sections) ? ai.missing_or_weak_sections.map(String) : [],
        consistency_note: String(ai.consistency_note || ''),
        summary: String(ai.summary || ''),
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ success: false, error: `Unsupported mode: ${mode}` }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || 'speech-evaluation internal error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
