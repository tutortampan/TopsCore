// TopsCore LMS — 4-Pillar Speech Evaluation Engine
// Evaluates synchronized dialogue transcript/audio and persists to Supabase attempts.

import { getSupabase, isEdgeFunctionOffline, markEdgeFunctionOffline } from './supabase.js?v=20261231_v734';
import { resolveDynamicTier, GRADE_PALETTE, TOPSCORE_COLORS } from './grading.js?v=20261231_v734';

export function evaluateSpeechLocally(payload) {
  const { studentId, chatLog = [], targetVocab = [] } = payload;

  const studentTurns = chatLog.filter(t => t.speakerId === studentId && String(t.text || '').trim().length > 0);
  const studentWords = studentTurns.reduce((sum, t) => sum + (t.wordCount || t.text.trim().split(/\s+/).filter(Boolean).length), 0);

  if (studentWords === 0) {
    const tier = resolveDynamicTier(0);
    return {
      final_score: 0,
      grade: tier.grade,
      predicate: tier.predicate,
      color: tier.color,
      textColor: GRADE_PALETTE[tier.grade]?.textColor || TOPSCORE_COLORS.TEXT_DARK,
      rubric_standard: 'international_4pillar_25x4',
      rubric: { fluency_coherence: 0, grammar: 0, vocabulary: 0, pronunciation: 0, weighted_pct: 0 },
      pillars: {
        fluency_coherence: { weight: 25, score: 0, feedback: 'No spoken responses recorded.' },
        grammar: { weight: 25, score: 0, feedback: 'No sentences recorded to evaluate grammar.' },
        vocabulary: { weight: 25, score: 0, feedback: `Integrated 0 of ${targetVocab.length} target vocabulary items.` },
        pronunciation: { weight: 25, score: 0, feedback: 'No audio recorded.' }
      },
      summary: 'No spoken dialogue was recorded. Please speak during your turns to receive an evaluation.',
      feedback: 'No spoken dialogue was recorded. Please speak during your turns to receive an evaluation.'
    };
  }

  // 1. Fluency (1–5: WPM + Total Spoken Words)
  const wpmList = studentTurns.map(t => Number(t.wpm)).filter(n => n > 0);
  const avgWpm = wpmList.length > 0 ? Math.round(wpmList.reduce((a, b) => a + b, 0) / wpmList.length) : 0;
  let fluencyLevel = 1;
  if (studentWords >= 140 || (studentWords >= 90 && avgWpm >= 95)) fluencyLevel = 5;
  else if (studentWords >= 80 || (studentWords >= 50 && avgWpm >= 75)) fluencyLevel = 4;
  else if (studentWords >= 40 || (studentWords >= 25 && avgWpm >= 50)) fluencyLevel = 3;
  else if (studentWords >= 15) fluencyLevel = 2;
  const fluencyScore = fluencyLevel * 20;

  // 2. Pronunciation (1–5: Web Speech API STT Confidence)
  const confList = studentTurns.map(t => Number(t.confidence)).filter(n => n > 0 && n <= 1);
  const avgConf = confList.length > 0 ? (confList.reduce((a, b) => a + b, 0) / confList.length) : null;
  let pronLevel = 3;
  if (avgConf !== null) {
    if (avgConf >= 0.90) pronLevel = 5;
    else if (avgConf >= 0.80) pronLevel = 4;
    else if (avgConf >= 0.70) pronLevel = 3;
    else if (avgConf >= 0.55) pronLevel = 2;
    else pronLevel = 1;
  }
  const pronScore = pronLevel * 20;

  // 3. Vocabulary (1–5: Target Vocab + Unique Words)
  const fullText = studentTurns.map(t => t.text.toLowerCase()).join(' ');
  const uniqueWords = new Set(fullText.replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean)).size;
  let vocabHits = 0;
  targetVocab.forEach(vocab => {
    if (fullText.includes(String(vocab).toLowerCase())) vocabHits++;
  });
  const vocabRatio = targetVocab.length > 0 ? (vocabHits / targetVocab.length) : 0;
  let vocabLevel = 1;
  if (vocabRatio >= 0.7 || uniqueWords >= 65) vocabLevel = 5;
  else if (vocabRatio >= 0.45 || uniqueWords >= 45) vocabLevel = 4;
  else if (vocabRatio >= 0.25 || uniqueWords >= 28) vocabLevel = 3;
  else if (vocabRatio > 0 || uniqueWords >= 12) vocabLevel = 2;
  const vocabScore = vocabLevel * 20;

  // 4. Grammar (1–5: Average Sentence/Turn Length + Complex Connectors)
  const avgWordsPerTurn = studentWords / Math.max(1, studentTurns.length);
  const complexMarkers = ['because', 'therefore', 'however', 'although', 'in order to', 'moreover', 'consequently', 'when', 'while', 'since', 'if', 'so'];
  let markerHits = 0;
  complexMarkers.forEach(m => {
    if (fullText.includes(m)) markerHits++;
  });
  let grammarLevel = 1;
  if (markerHits >= 4 && avgWordsPerTurn >= 10) grammarLevel = 5;
  else if (markerHits >= 2 && avgWordsPerTurn >= 7) grammarLevel = 4;
  else if (markerHits >= 1 || avgWordsPerTurn >= 6) grammarLevel = 3;
  else if (avgWordsPerTurn >= 3) grammarLevel = 2;
  const grammarScore = grammarLevel * 20;

  // 5. Coverage (1–5: Substantive Prompt Coverage)
  const substantiveStages = new Set(
    studentTurns
      .filter(t => (t.wordCount || t.text.trim().split(/\s+/).filter(Boolean).length) >= 4)
      .map(t => t.questionIndex ?? t.stage ?? 0)
  ).size;
  let compLevel = 1;
  if (substantiveStages >= 8) compLevel = 5;
  else if (substantiveStages >= 6) compLevel = 4;
  else if (substantiveStages >= 4) compLevel = 3;
  else if (substantiveStages >= 2) compLevel = 2;
  const compScore = compLevel * 20;

  const fcScore = Math.max(0, Math.min(100, Math.round((fluencyScore + compScore) / 2)));
  const compositeScore = Math.round((fcScore + grammarScore + vocabScore + pronScore) / 4);

  const tier = resolveDynamicTier(compositeScore);
  const grade = tier.grade;
  const predicate = tier.predicate;
  const summaryText = `Overall ${compositeScore}/100 (${grade}). Fluency & Coherence ${Math.round(fcScore / 4)}/25, Grammar ${Math.round(grammarScore / 4)}/25, Vocabulary ${Math.round(vocabScore / 4)}/25, Pronunciation ${Math.round(pronScore / 4)}/25.`;

  return {
    final_score: compositeScore,
    grade,
    predicate,
    color: tier.color,
    textColor: GRADE_PALETTE[grade]?.textColor || TOPSCORE_COLORS.TEXT_DARK,
    rubric_standard: 'international_4pillar_25x4',
    rubric: {
      fluency_coherence: fcScore,
      grammar: grammarScore,
      vocabulary: vocabScore,
      pronunciation: pronScore,
      weighted_pct: compositeScore
    },
    pillars: {
      fluency_coherence: {
        weight: 25,
        score: fcScore,
        feedback: `Fluency & Coherence ${Math.round(fcScore / 4)}/25 (${studentWords} words${avgWpm ? `, ~${avgWpm} WPM` : ''}, ${substantiveStages} prompt(s)).`
      },
      grammar: {
        weight: 25,
        score: grammarScore,
        feedback: `Grammar ${Math.round(grammarScore / 4)}/25 — ${Math.round(avgWordsPerTurn)} avg words/turn with ${markerHits} complex connectors.`
      },
      vocabulary: {
        weight: 25,
        score: vocabScore,
        feedback: `Vocabulary ${Math.round(vocabScore / 4)}/25 — Integrated ${vocabHits} of ${targetVocab.length} target words (${uniqueWords} unique words).`
      },
      pronunciation: {
        weight: 25,
        score: pronScore,
        feedback: `Pronunciation ${Math.round(pronScore / 4)}/25${avgConf !== null ? ` (clarity ${Math.round(avgConf * 100)}%)` : ''}.`
      }
    },
    summary: summaryText,
    feedback: summaryText
  };
}

/**
 * Perform 4-Pillar Speech Evaluation and Persist to Supabase Database
 */
export async function evaluateAndSaveSpeech(payload) {
  const sb = await getSupabase();
  let evalResult = payload?.precomputedEval ? { ...payload.precomputedEval } : null;

  // Try Edge Function if online (with Free Tier 429 auto-retry backoff)
  if (!evalResult && !isEdgeFunctionOffline('speech-evaluation')) {
    const edgeBody = { mode: 'dialogue', ...payload };
    for (let tryIdx = 0; tryIdx < 3 && !evalResult; tryIdx++) {
      try {
        const resp = await sb.functions.invoke('speech-evaluation', { body: edgeBody });
        if (resp.data && resp.data.success && resp.data.data) {
          evalResult = resp.data.data;
          break;
        }
      } catch (err) {
        if (tryIdx === 2) {
          console.warn('[SpeechEval] Edge function unavailable, executing client fallback:', err);
          markEdgeFunctionOffline('speech-evaluation');
        }
      }
      if (!evalResult && tryIdx < 2) {
        await new Promise(r => setTimeout(r, (tryIdx + 1) * 2500 + Math.floor(Math.random() * 1000)));
      }
    }
  }

  // Fallback to authoritative local engine
  if (!evalResult) {
    evalResult = evaluateSpeechLocally(payload);
  }

  // Persist to attempts table
  let attemptId = null;
  try {
    const studentId = payload.studentId;
    const testId = payload.testId;

    if (studentId && testId) {
      const totalQuestions = 100;
      const earnedPoints = Math.max(0, Math.min(100, Math.round(Number(evalResult.final_score || 0))));
      const nowIso = new Date().toISOString();

      // Use pre-loaded testMeta from dialogue-room.js to eliminate redundant Supabase SELECT
      let testMeta = payload.testMeta || null;
      if (!testMeta) {
        try {
          const { data: tRow } = await sb
            .from('tests')
            .select('id, class_id, level_id, shell_code, title, test_type, test_subtype, category, minimum_required_score, payload')
            .eq('id', testId)
            .maybeSingle();
          testMeta = tRow || null;
        } catch (_) {}
      }

      const passMin = Number(testMeta?.minimum_required_score || testMeta?.payload?.min_score || 60);
      const isPassed = evalResult.final_score >= passMin;

      // Check existing attempts for attempt_number & best-score tracking (excluding current in_progress attemptId if provided)
      const existingAttemptId = payload.attemptId ? String(payload.attemptId).trim() : null;
      let nextAttemptNum = 1;
      let isNewBest = true;
      try {
        const { data: prevRows } = await sb
          .from('attempts')
          .select('id, percentage, status')
          .eq('student_id', studentId)
          .eq('test_id', testId);
        const completedPrev = (prevRows || []).filter(r => r.id !== existingAttemptId && r.status !== 'in_progress');
        if (completedPrev.length > 0) {
          nextAttemptNum = (prevRows || []).length + (existingAttemptId ? 0 : 1);
          const maxPrev = completedPrev.reduce((m, r) => Math.max(m, Number(r.percentage || 0)), 0);
          isNewBest = evalResult.final_score >= maxPrev;
          if (isNewBest) {
            await sb.from('attempts').update({ is_best_score: false }).eq('student_id', studentId).eq('test_id', testId);
          }
        }
      } catch (_) {}

      const attemptFields = {
        status: 'submitted',
        percentage: evalResult.final_score,
        grade: evalResult.grade,
        effective_score: evalResult.final_score,
        score: earnedPoints,
        correct_count: earnedPoints,
        total_questions: totalQuestions,
        is_passed: isPassed,
        is_best_score: isNewBest,
        pass_threshold_snapshot: passMin,
        class_id: testMeta?.class_id || null,
        level_id: testMeta?.level_id || null,
        theme_code: testMeta?.payload?.theme_code || null,
        test_shell_code: testMeta?.shell_code || null,
        test_title: testMeta?.title || null,
        test_type: testMeta?.test_type || 'exam',
        test_subtype: testMeta?.test_subtype || 'DIALOGUE',
        test_category: testMeta?.category || 'EXAM',
        expires_at: nowIso,
        submitted_at: nowIso
      };

      // 1. Update existing in_progress attempt from test.js redirect, or insert new row if absent
      let attemptRow = null;
      let attemptErr = null;
      if (existingAttemptId) {
        const upd = await sb
          .from('attempts')
          .update(attemptFields)
          .eq('id', existingAttemptId)
          .eq('student_id', studentId)
          .select('id')
          .maybeSingle();
        attemptRow = upd.data || null;
        attemptErr = upd.error || null;
      }

      if (!attemptRow) {
        const ins = await sb.from('attempts').insert({
          student_id: studentId,
          test_id: testId,
          attempt_number: nextAttemptNum,
          started_at: payload.startedAt || new Date(Date.now() - (payload.totalDurationSeconds || 1800) * 1000).toISOString(),
          ...attemptFields
        }).select('id').single();
        attemptRow = ins.data || null;
        attemptErr = ins.error || null;
      }

      if (attemptErr) {
        console.error('[SpeechEval] Attempt save error:', attemptErr);
      }

      if (!attemptErr && attemptRow) {
        attemptId = attemptRow.id;

        const questionBreakdown = Array.isArray(payload.questionBreakdown) ? payload.questionBreakdown : [];
        const answeredCount = questionBreakdown.filter(q => q.turns > 0 || q.spokenSec > 0 || q.audioCaptured || (q.transcript && q.transcript.trim())).length;
        const enrichedSnapshot = {
          ...evalResult,
          answered_questions_count: answeredCount,
          question_breakdown: questionBreakdown
        };

        // 2. Insert attempt_answers row containing full rubric JSONB snapshot
        const { error: ansErr } = await sb.from('attempt_answers').insert({
          attempt_id: attemptId,
          question_id: null,
          question_snapshot: {
            question_text: `Peer Story Dialogue: ${payload.topic || 'General Discussion'}`,
            topic: payload.topic || 'Oral Dialogue',
            answer_type: 'dialogue'
          },
          topic_snapshot: payload.topic || 'Oral Dialogue',
          question_type_snapshot: 'DIALOGUE',
          student_answer: JSON.stringify((payload.chatLog || []).filter(t => t.speakerId === studentId).map(t => t.text)),
          is_correct: isPassed,
          similarity_score: Number(((evalResult.final_score || 0) / 100).toFixed(3)),
          evaluation_result: 'evaluated',
          score: evalResult.final_score,
          accepted_answers_snapshot: enrichedSnapshot,
          answered_at: nowIso
        });
        if (ansErr) {
          console.error('[SpeechEval] Attempt answer insert error:', ansErr);
        }
      }
    }
  } catch (saveErr) {
    console.warn('[SpeechEval] Database save fallback notice:', saveErr);
  }

  return {
    ...evalResult,
    attemptId
  };
}
