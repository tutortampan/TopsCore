// TopsCore LMS — 5-Pillar Conversation AI Evaluation Engine
// Evaluates synchronized dialog transcript and persists to Supabase attempts.

import { getSupabase, isEdgeFunctionOffline, markEdgeFunctionOffline } from './supabase.js';
import { resolveDynamicTier, GRADE_PALETTE, TOPSCORE_COLORS } from './grading.js';

export function evaluate5PillarsLocally(payload) {
  const { studentId, chatLog = [], targetVocab = [] } = payload;

  const studentTurns = chatLog.filter(t => t.speakerId === studentId && String(t.text || '').trim().length > 0);
  const studentWords = studentTurns.reduce((sum, t) => sum + (t.wordCount || t.text.trim().split(/\s+/).filter(Boolean).length), 0);

  if (studentWords === 0) {
    const tier = resolveDynamicTier(0);
    return {
      final_score: 0,
      rubric_total: 0,
      rubric_average: 0,
      grade: tier.grade,
      predicate: tier.predicate,
      color: tier.color,
      textColor: GRADE_PALETTE[tier.grade]?.textColor || TOPSCORE_COLORS.TEXT_DARK,
      pillars: {
        fluency_pronunciation: { level: 0, score: 0, feedback: 'No spoken responses recorded.' },
        comprehension: { level: 0, score: 0, feedback: 'No prompt responses recorded.' },
        grammar: { level: 0, score: 0, feedback: 'No sentences recorded to evaluate grammar.' },
        vocabulary: { level: 0, score: 0, feedback: `Integrated 0 of ${targetVocab.length} target vocabulary items.` },
        task: { level: 0, score: 0, feedback: 'No dialogue stages completed.' }
      },
      feedback: 'No spoken dialogue was recorded. Please speak during your turns to receive a rubric evaluation.'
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

  // 5. Comprehension (1–5: Substantive Prompt Coverage)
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

  // Total 25-Point Storytelling Rubric (5 pillars × 1–5) -> Average 1.0–5.0 -> Percentage (total / 25 * 100)
  const fpLevel = Math.max(1, Math.min(5, Math.round((fluencyLevel + pronLevel) / 2)));
  const fpScore = fpLevel * 20;
  let taskLevel = 1;
  if (substantiveStages >= 8 && studentWords >= 120) taskLevel = 5;
  else if (substantiveStages >= 6 && studentWords >= 80) taskLevel = 4;
  else if (substantiveStages >= 4 && studentWords >= 45) taskLevel = 3;
  else if (substantiveStages >= 2 || studentWords >= 20) taskLevel = 2;
  const taskScore = taskLevel * 20;

  const rubricTotal = fpLevel + compLevel + grammarLevel + vocabLevel + taskLevel;
  const rubricAverage = Number((rubricTotal / 5).toFixed(1));
  const compositeScore = Math.round((rubricTotal / 25) * 100);

  const tier = resolveDynamicTier(compositeScore);
  const grade = tier.grade;
  const predicate = tier.predicate;

  return {
    final_score: compositeScore,
    rubric_total: rubricTotal,
    rubric_average: rubricAverage,
    grade,
    predicate,
    color: tier.color,
    textColor: GRADE_PALETTE[grade]?.textColor || TOPSCORE_COLORS.TEXT_DARK,
    pillars: {
      fluency_pronunciation: {
        level: fpLevel,
        score: fpScore,
        feedback: `Fluency & Narrative Flow ${fpLevel}/5 (${studentWords} words${avgWpm ? `, ~${avgWpm} WPM` : ''}${avgConf !== null ? `, clarity ${Math.round(avgConf * 100)}%` : ''}).`
      },
      comprehension: {
        level: compLevel,
        score: compScore,
        feedback: `Comprehension & Relevance ${compLevel}/5 — Substantively responded across ${substantiveStages} prompt(s).`
      },
      grammar: {
        level: grammarLevel,
        score: grammarScore,
        feedback: `Grammar & Structure ${grammarLevel}/5 — ${Math.round(avgWordsPerTurn)} avg words/turn with ${markerHits} complex connectors.`
      },
      vocabulary: {
        level: vocabLevel,
        score: vocabScore,
        feedback: `Vocabulary & Expression ${vocabLevel}/5 — Integrated ${vocabHits} of ${targetVocab.length} target words (${uniqueWords} unique words).`
      },
      task: {
        level: taskLevel,
        score: taskScore,
        feedback: `Detail & Completeness ${taskLevel}/5 — Completed ${substantiveStages} dialogue stages (${studentWords} total words).`
      }
    },
    feedback: `Score ${rubricTotal}/25 (Avg ${rubricAverage}/5 · ${compositeScore}%). Fluency & Flow ${fpLevel}/5, Comprehension ${compLevel}/5, Grammar ${grammarLevel}/5, Vocabulary ${vocabLevel}/5, Detail ${taskLevel}/5.`
  };
}

/**
 * Perform 5-Pillar Evaluation and Persist to Supabase Database
 */
export async function evaluateAndSaveConversation(payload) {
  const sb = await getSupabase();
  let evalResult = null;

  // Try Edge Function if online (with Free Tier 429 auto-retry backoff)
  if (!isEdgeFunctionOffline('speech-evaluation')) {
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
          console.warn('[ConversationEval] Edge function unavailable, executing client fallback:', err);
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
    evalResult = evaluate5PillarsLocally(payload);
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

      // Use pre-loaded testMeta from conversation-room.js to eliminate redundant Supabase SELECT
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

      // Check existing attempts for attempt_number & best-score tracking
      let nextAttemptNum = 1;
      let isNewBest = true;
      try {
        const { data: prevRows } = await sb
          .from('attempts')
          .select('id, percentage')
          .eq('student_id', studentId)
          .eq('test_id', testId);
        if (Array.isArray(prevRows) && prevRows.length > 0) {
          nextAttemptNum = prevRows.length + 1;
          const maxPrev = prevRows.reduce((m, r) => Math.max(m, Number(r.percentage || 0)), 0);
          isNewBest = evalResult.final_score >= maxPrev;
          if (isNewBest) {
            await sb.from('attempts').update({ is_best_score: false }).eq('student_id', studentId).eq('test_id', testId);
          }
        }
      } catch (_) {}

      // 1. Insert completed attempt with required expires_at & class/theme metadata
      const { data: attemptRow, error: attemptErr } = await sb.from('attempts').insert({
        student_id: studentId,
        test_id: testId,
        attempt_number: nextAttemptNum,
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
        started_at: payload.startedAt || new Date(Date.now() - (payload.totalDurationSeconds || 1800) * 1000).toISOString(),
        expires_at: nowIso,
        submitted_at: nowIso
      }).select('id').single();

      if (attemptErr) {
        console.error('[ConversationEval] Attempt insert error:', attemptErr);
      }

      if (!attemptErr && attemptRow) {
        attemptId = attemptRow.id;

        // 2. Insert attempt_answers row containing full 5-pillar JSONB snapshot
        const { error: ansErr } = await sb.from('attempt_answers').insert({
          attempt_id: attemptId,
          question_id: null,
          question_snapshot: {
            question_text: `Peer Story Dialogue: ${payload.topic || 'General Discussion'}`,
            topic: payload.topic || 'Oral Conversation',
            answer_type: 'dialogue'
          },
          topic_snapshot: payload.topic || 'Oral Conversation',
          question_type_snapshot: 'P2P_CONVERSATION',
          student_answer: JSON.stringify((payload.chatLog || []).filter(t => t.speakerId === studentId).map(t => t.text)),
          is_correct: isPassed,
          similarity_score: Number(((evalResult.final_score || 0) / 100).toFixed(3)),
          evaluation_result: 'evaluated',
          score: evalResult.final_score,
          accepted_answers_snapshot: evalResult,
          answered_at: nowIso
        });
        if (ansErr) {
          console.error('[ConversationEval] Attempt answer insert error:', ansErr);
        }
      }
    }
  } catch (saveErr) {
    console.warn('[ConversationEval] Database save fallback notice:', saveErr);
  }

  return {
    ...evalResult,
    attemptId
  };
}
