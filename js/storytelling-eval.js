/**
 * TopsCore LMS — Storytelling Monologue & Narrative Evaluation Engine
 * Evaluates 10-question structured storytelling monologues across 4 core pillars:
 *   1. Question Relevance (25%): Directness & WH-intent alignment with the prompt question
 *   2. Narrative Flow (25%): Story continuity, chronological connectors, and arc completion
 *   3. Grammar & Structure (25%): Complete sentences, narrative tense consistency, conjunctions
 *   4. Vocabulary & Expression (25%): Lexical diversity, descriptive richness, target words
 *
 * Stateless, deterministic, zero-egress client/edge compatible.
 */

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
  'my', 'your', 'his', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'into', 'about',
  'and', 'or', 'but', 'so', 'if', 'then', 'when', 'while', 'very', 'really', 'just',
  'do', 'does', 'did', 'have', 'has', 'had', 'will', 'would', 'can', 'could', 'there'
]);

const NARRATIVE_CONNECTORS = [
  'first', 'firstly', 'at first', 'in the beginning', 'one day', 'last week', 'last month',
  'yesterday', 'then', 'next', 'after that', 'afterward', 'afterwards', 'later',
  'suddenly', 'all of a sudden', 'meanwhile', 'while', 'when', 'eventually',
  'finally', 'in the end', 'at last', 'because of that', 'therefore', 'as a result',
  'since then', 'from that moment', 'overall', 'looking back'
];

const GRAMMAR_COMPLEXITY_MARKERS = [
  'because', 'although', 'though', 'even though', 'while', 'whereas', 'since',
  'however', 'therefore', 'moreover', 'in order to', 'so that', 'if', 'unless',
  'when', 'before', 'after', 'until', 'which', 'who', 'that'
];

const PAST_TENSE_IRREGULAR = new Set([
  'was', 'were', 'had', 'did', 'went', 'came', 'saw', 'saw', 'took', 'made', 'got',
  'gave', 'found', 'thought', 'told', 'became', 'left', 'felt', 'put', 'brought',
  'began', 'kept', 'held', 'wrote', 'stood', 'heard', 'let', 'meant', 'set', 'met',
  'ran', 'paid', 'sat', 'spoke', 'lay', 'led', 'read', 'grew', 'lost', 'fell',
  'sent', 'built', 'understood', 'drew', 'broke', 'spent', 'cut', 'rose', 'drove',
  'bought', 'wore', 'chose', 'knew', 'taught', 'caught', 'ate', 'drank', 'slept',
  'woke', 'forgot', 'forgave', 'decided', 'tried', 'learned', 'learnt', 'cried',
  'laughed', 'smiled', 'helped', 'worked', 'played', 'visited', 'traveled', 'travelled'
]);

const DESCRIPTIVE_MODIFIERS = new Set([
  'happy', 'excited', 'nervous', 'scared', 'afraid', 'surprised', 'amazed', 'proud',
  'disappointed', 'worried', 'tired', 'exhausted', 'grateful', 'thankful', 'angry',
  'calm', 'quiet', 'loud', 'beautiful', 'wonderful', 'terrible', 'horrible', 'amazing',
  'unforgettable', 'memorable', 'challenging', 'difficult', 'important', 'special',
  'unexpected', 'suddenly', 'quickly', 'slowly', 'carefully', 'finally', 'immediately',
  'bright', 'dark', 'crowded', 'peaceful', 'delicious', 'huge', 'tiny', 'brave',
  'kind', 'helpful', 'inspiring', 'creative', 'confident', 'honest', 'patient'
]);

const PLACE_HINTS = /\b(at|in|on|near|inside|outside|around|school|camp|home|house|park|beach|city|village|room|hall|office|market|hospital|mountain|station|restaurant|library|street|lombok|mataram|bali|campus|class)\b/i;
const TIME_HINTS = /\b(yesterday|last|ago|morning|afternoon|evening|night|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|weekend|holiday|summer|year|month|week|day|when|before|after|during|around|o'clock|\d{4})\b/i;
const PERSON_HINTS = /\b(i|my|me|we|us|friend|friends|family|mother|mom|father|dad|brother|sister|teacher|tutor|coach|classmate|partner|someone|person|people|he|she|they|him|her|team|group)\b/i;
const REASON_HINTS = /\b(because|since|so|for|to|in order|reason|wanted|needed|helped|inspired|taught|made me|learned)\b/i;

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function countPastVerbs(tokens) {
  let count = 0;
  for (const t of tokens) {
    if (PAST_TENSE_IRREGULAR.has(t)) {
      count++;
    } else if (t.length >= 4 && t.endsWith('ed') && !['bed', 'red', 'need', 'seed', 'feed', 'speed', 'hundred'].includes(t)) {
      count++;
    }
  }
  return count;
}

function getWhIntentMatch(questionText, answerText) {
  const q = String(questionText || '').toLowerCase();
  const a = String(answerText || '').toLowerCase();
  const checks = [];

  if (/\b(where|place|location|setting)\b/.test(q)) checks.push(PLACE_HINTS.test(a));
  if (/\b(when|what time|which day|how long)\b/.test(q)) checks.push(TIME_HINTS.test(a));
  if (/\b(who|with whom|person|character)\b/.test(q)) checks.push(PERSON_HINTS.test(a));
  if (/\b(why|reason|purpose|cause|lesson|moral|learn)\b/.test(q)) checks.push(REASON_HINTS.test(a));

  if (checks.length === 0) return true;
  return checks.some(Boolean);
}

function detectQuestionTense(questionText) {
  const q = String(questionText || '').toLowerCase();
  if (/\b(would you|will you|if you|if your|dream of|future|in the future|going to|want to have|want for your)\b/.test(q)) {
    return 'future';
  }
  if (/\b(did you|was |were |have you ever|first time|last |happened|childhood|used to|when was|regretted|could not)\b/.test(q)) {
    return 'past';
  }
  return 'present';
}

function resolveStoryLevel(meta = {}) {
  const explicit = Number(meta.level || meta.target_level || 0);
  if (explicit >= 1 && explicit <= 3) return explicit;
  const hint = `${meta.test_title || ''} ${meta.title || ''} ${meta.shell_code || ''} ${meta.topic || ''}`.toLowerCase();
  if (/\b(1st|first)\b|1stt/.test(hint)) return 1;
  if (/\b(3rd|third)\b|3stt/.test(hint)) return 3;
  return 2;
}

/**
 * Evaluate a single Monologue question response.
 * @param {string} studentAnswer
 * @param {object} questionMeta - { question_text, expected_keywords, target_tense, min_words, stage_label, level }
 */
export function evaluateMonologueAnswer(studentAnswer, questionMeta = {}) {
  const raw = String(studentAnswer || '').trim();
  const tokens = tokenize(raw);
  const wordCount = tokens.length;

  if (wordCount === 0) {
    return {
      result: 'incorrect',
      score: 0,
      is_correct: false,
      relevanceScore: 0,
      grammarScore: 0,
      vocabScore: 0,
      wordCount: 0,
      feedback: 'No spoken response recorded for this prompt.'
    };
  }

  const level = resolveStoryLevel(questionMeta);
  const questionText = questionMeta.question_text || questionMeta.questionText || '';
  const expectedTense = questionMeta.target_tense || detectQuestionTense(questionText);
  const defaultMinWords = level === 1 ? 18 : (level === 3 ? 35 : 25);
  const minWords = Number(questionMeta.min_words) || defaultMinWords;
  const expectedKeywords = Array.isArray(questionMeta.expected_keywords)
    ? questionMeta.expected_keywords.map(k => String(k).toLowerCase())
    : [];

  // 1. Question Relevance (0..100)
  const qContentWords = tokenize(questionText).filter(w => w.length >= 4 && !STOP_WORDS.has(w));
  const lower = raw.toLowerCase();
  let keywordHits = 0;
  for (const kw of expectedKeywords) {
    if (lower.includes(kw)) keywordHits++;
  }
  let qOverlap = 0;
  for (const qw of qContentWords) {
    if (lower.includes(qw)) qOverlap++;
  }
  const whAligned = getWhIntentMatch(questionText, raw);
  const lengthRatio = Math.min(1, wordCount / Math.max(4, minWords));

  let relevanceScore = Math.round(
    (lengthRatio * 48) +
    (whAligned ? 27 : 8) +
    (expectedKeywords.length > 0
      ? Math.max(Math.min(25, (keywordHits / Math.max(1, Math.min(4, expectedKeywords.length))) * 25), Math.min(25, qOverlap * 9 + 6))
      : Math.min(25, qOverlap * 9 + 8))
  );
  if (wordCount < 3) relevanceScore = Math.min(relevanceScore, 30);
  relevanceScore = Math.max(0, Math.min(95, relevanceScore));

  // 2. Grammar & Sentence Structure (0..100) — level-calibrated & tense-aware
  const pastVerbs = countPastVerbs(tokens);
  const hasModalOrFuture = /\b(will|would|going to|want to|hope to|plan to|like to|could|should)\b/.test(lower);
  const hasPresentMarkers = /\b(is|am|are|do|does|have|has|usually|often|always|prefer|like|love|think|believe)\b/.test(lower);
  const tenseMatched = expectedTense === 'past'
    ? pastVerbs >= 1
    : (expectedTense === 'future' ? (hasModalOrFuture || hasPresentMarkers) : (hasPresentMarkers || pastVerbs >= 1));

  const hasPronounOrSubject = PERSON_HINTS.test(lower) || /\b(it|that|this|the|there)\b/.test(lower);
  const complexHits = GRAMMAR_COMPLEXITY_MARKERS.filter(m => lower.includes(m)).length;
  let grammarScore = level === 1 ? 42 : (level === 2 ? 36 : 28);
  if (hasPronounOrSubject) grammarScore += 14;
  if (wordCount >= (level === 1 ? 10 : 14)) grammarScore += 12;
  if (wordCount >= (level === 1 ? 20 : 28)) grammarScore += 10;
  if (tenseMatched) grammarScore += 12;
  if (complexHits >= 1) grammarScore += (level === 1 ? 8 : 10);
  if (complexHits >= 2) grammarScore += 6;
  if (wordCount < 6) grammarScore = Math.min(grammarScore, 35);
  grammarScore = Math.max(0, Math.min(92, grammarScore));

  // 3. Vocabulary & Expression (0..100)
  const contentTokens = tokens.filter(w => !STOP_WORDS.has(w) && w.length >= 3);
  const uniqueContent = new Set(contentTokens).size;
  const ttr = contentTokens.length > 0 ? uniqueContent / contentTokens.length : 0;
  const descriptiveHits = tokens.filter(w => DESCRIPTIVE_MODIFIERS.has(w)).length;
  const vocabBase = level === 1 ? 35 : (level === 2 ? 30 : 24);
  let vocabScore = Math.round(vocabBase + Math.min(30, uniqueContent * 1.8) + Math.min(20, ttr * 25) + Math.min(15, descriptiveHits * 5));
  if (wordCount < 6) vocabScore = Math.min(vocabScore, 35);
  vocabScore = Math.max(0, Math.min(92, vocabScore));

  // Composite per-question normalized score (0.00 to 1.00)
  const pct = Math.round((relevanceScore * 0.40) + (grammarScore * 0.30) + (vocabScore * 0.30));
  const normalizedScore = Math.round((pct / 100) * 100) / 100;

  let result = 'incorrect';
  if (pct >= 75) result = 'correct';
  else if (pct >= 50) result = 'minor';

  const notes = [];
  if (wordCount < minWords) notes.push(`Brief answer (${wordCount} words; aim for ${minWords}+ words)`);
  else notes.push(`Good detail (${wordCount} words)`);
  if (!whAligned) notes.push('Answer could address the question focus more directly');
  if (tenseMatched) {
    notes.push(expectedTense === 'past' ? 'Appropriate past-tense narration' : 'Appropriate tense usage');
  } else if (wordCount >= 5 && expectedTense === 'past') {
    notes.push('Try using past tense verbs for past experiences');
  }
  if (descriptiveHits > 0) notes.push('Good descriptive vocabulary');

  return {
    result,
    score: normalizedScore,
    percentage: pct,
    is_correct: pct >= 60,
    relevanceScore,
    grammarScore,
    vocabScore,
    wordCount,
    pastVerbs,
    descriptiveHits,
    feedback: notes.join(' • ')
  };
}

/**
 * Evaluate the complete 10-question Storytelling Monologue attempt holistically.
 * @param {Array} answerEntries - [{ question_text, student_answer, snap, perQuestionEval }]
 * @param {object} testMeta - { title, topic, target_vocab, passThreshold }
 */
const MONOLOGUE_PLACEHOLDER_RE = /(?:tap record below and tell this part of your story\.{0,3}|listening to your story\.{0,3}|tap to speak\.{0,3}|listening\.{0,3}|\[Audio Recorded[^\]]*\])/gi;

export const COURSE_STT_GLOSSARY = [
  { term: 'CEC', meaning: 'Cake English Course', sttVariants: ['cc', 'ec', 'tc', 'ghe', 'ghei', 'thei', 'taj', 'csc', 'cac', 'thg', '@g', 'kat'] },
  { term: 'TOP', meaning: 'Top Occupational Program', sttVariants: ['t o p'] },
  { term: 'GFS', meaning: 'Grammar for Speaking', sttVariants: ['g f s'] },
  { term: 'STT', meaning: 'Storytelling / Speech-to-Text', sttVariants: ['s t t'] },
  { term: 'Camp / Step', meaning: 'Program Camp CEC (1st Step, 2nd Step, 3rd Step)', sttVariants: ['kim', 'first step', 'second step', 'third step'] }
];

const COURSE_STT_REPLACEMENTS = [
  [/\b(?:g\s*h\s*e\s*i?|t\s*h\s*e\s*i?|t\s*a\s*j|c\s*s\s*c|c\s*a\s*c|t\s*h\s*g)\b/gi, 'CEC'],
  [/@g\b/gi, 'CEC'],
  [/\b(at|in|to|from|into)\s+(?:cc|ec|tc|kat)\b/gi, '$1 CEC']
];

function cleanMonologueTranscript(raw) {
  let s = String(raw || '').replace(MONOLOGUE_PLACEHOLDER_RE, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, rep] of COURSE_STT_REPLACEMENTS) {
    s = s.replace(re, rep);
  }
  if (!s) return '';
  // Collapse immediate 1-word / 2-word STT stutters (e.g. "I I do not I do not")
  let words = s.split(/\s+/);
  const noStutter = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase();
    const prev = noStutter.length > 0 ? noStutter[noStutter.length - 1].toLowerCase() : '';
    if (w === prev) continue;
    noStutter.push(words[i]);
  }
  words = noStutter;
  if (words.length > 16) {
    const out = [];
    let i = 0;
    while (i < words.length) {
      let skip = 0;
      for (let len = Math.min(40, words.length - i); len >= 3; len--) {
        const phrase = words.slice(i, i + len).join(' ').toLowerCase();
        const prevWin = out.slice(-80).join(' ').toLowerCase();
        if (prevWin.endsWith(phrase) || (len >= 4 && prevWin.includes(phrase))) {
          skip = len;
          break;
        }
      }
      if (skip > 0) i += skip;
      else { out.push(words[i]); i++; }
    }
    s = out.join(' ').trim();
  } else {
    s = words.join(' ').trim();
  }
  return s;
}

export function evaluateMonologueAttempt(answerEntries = [], testMeta = {}) {
  const rawEntries = Array.isArray(answerEntries) ? answerEntries : [];
  const entries = rawEntries.map(e => ({
    ...e,
    student_answer: cleanMonologueTranscript(e?.student_answer || '')
  }));
  const totalQuestions = entries.length || 10;
  const answeredEntries = entries.filter(e => tokenize(e.student_answer).length > 0);
  const answeredCount = answeredEntries.length;

  if (answeredCount === 0) {
    return {
      final_score: 0,
      rubric_total: 0,
      rubric_average: 0,
      total_words: 0,
      answered_count: 0,
      total_questions: totalQuestions,
      pillars: {
        fluency_pronunciation: { level: 0, score: 0, feedback: 'No spoken responses recorded.' },
        comprehension: { level: 0, score: 0, feedback: 'No prompt responses recorded.' },
        grammar: { level: 0, score: 0, feedback: 'No sentences recorded.' },
        vocabulary: { level: 0, score: 0, feedback: 'No vocabulary recorded.' },
        task: { level: 0, score: 0, feedback: 'No task responses completed.' }
      },
      feedback: 'No spoken answers were recorded. Tap the microphone on each question to build your story.'
    };
  }

  const storyLevel = resolveStoryLevel(testMeta);
  const levelMinWords = storyLevel === 1 ? 18 : (storyLevel === 3 ? 35 : 25);
  const perQ = entries.map(e => {
    const meta = {
      level: storyLevel,
      question_text: e.question_text || e.snap?.question_text || '',
      expected_keywords: e.snap?.expected_keywords || [],
      min_words: Math.max(levelMinWords, Number(e.snap?.min_words || levelMinWords))
    };
    return evaluateMonologueAnswer(e.student_answer, meta);
  });

  // Cross-question duplicate / recycled answer detection (penalizes identical responses repeated across prompts)
  const tokenSets = answeredEntries.map(e => new Set(tokenize(e.student_answer).filter(w => w.length >= 3)));
  let recycledCount = 0;
  for (let i = 1; i < tokenSets.length; i++) {
    const cur = tokenSets[i];
    if (cur.size < 5) continue;
    for (let j = 0; j < i; j++) {
      const prev = tokenSets[j];
      if (prev.size < 5) continue;
      let inter = 0;
      for (const w of cur) if (prev.has(w)) inter++;
      const union = cur.size + prev.size - inter;
      if (union > 0 && (inter / union) >= 0.72) {
        recycledCount++;
        break;
      }
    }
  }
  const recyclePenalty = recycledCount * 12;
  const effectiveCompletionRatio = Math.max(0, (answeredCount - recycledCount) / totalQuestions);

  const rawRelevanceAvg = Math.round(perQ.reduce((sum, q) => sum + (q.relevanceScore || 0), 0) / totalQuestions);
  const relevanceAvg = Math.max(0, rawRelevanceAvg - recyclePenalty);
  const fullText = answeredEntries.map(e => String(e.student_answer || '')).join(' ').toLowerCase();
  const fullTokens = tokenize(fullText);
  const totalWords = fullTokens.length;
  const connectorHits = NARRATIVE_CONNECTORS.filter(c => fullText.includes(c)).length;
  const completionRatio = answeredCount / totalQuestions;
  const totalPastVerbs = perQ.reduce((sum, q) => sum + (q.pastVerbs || 0), 0);
  const tenseConsistencyRatio = answeredCount > 0 ? Math.min(1, totalPastVerbs / answeredCount) : 0;
  const avgWordsPerAnswered = answeredCount > 0 ? totalWords / answeredCount : 0;

  let narrativeScore = Math.round(
    (effectiveCompletionRatio * 40) +
    Math.min(30, connectorHits * 4) +
    (tenseConsistencyRatio * 30)
  );
  narrativeScore = Math.max(0, Math.min(100, narrativeScore));

  const grammarAvg = Math.round(perQ.reduce((sum, q) => sum + (q.grammarScore || 0), 0) / totalQuestions);
  const complexClauseHits = GRAMMAR_COMPLEXITY_MARKERS.filter(m => fullText.includes(m)).length;
  const grammarScore = Math.max(0, Math.min(100, Math.round(grammarAvg * 0.85 + Math.min(15, complexClauseHits * 2.5))));

  const vocabAvg = Math.round(perQ.reduce((sum, q) => sum + (q.vocabScore || 0), 0) / totalQuestions);
  const uniqueContentAll = new Set(fullTokens.filter(w => !STOP_WORDS.has(w) && w.length >= 3)).size;
  const targetVocab = Array.isArray(testMeta.target_vocab) ? testMeta.target_vocab : [];
  const targetHits = targetVocab.filter(v => fullText.includes(String(v).toLowerCase())).length;
  const vocabBonus = targetVocab.length > 0
    ? Math.round((targetHits / targetVocab.length) * 15)
    : Math.min(15, Math.floor(uniqueContentAll / 8));
  const vocabularyScore = Math.max(0, Math.min(100, Math.round(vocabAvg * 0.85 + vocabBonus)));

  // Task Achievement: effective completion ratio (55%) + meeting 40-word developed depth (45%)
  const depthRatio = Math.min(1, avgWordsPerAnswered / 40);
  const taskScore = Math.max(0, Math.min(100, Math.round((effectiveCompletionRatio * 55) + (depthRatio * 45))));

  const toLevel = (pctVal) => {
    const p = Number(pctVal) || 0;
    if (p >= 80) return 5;
    if (p >= 60) return 4;
    if (p >= 40) return 3;
    if (p >= 20) return 2;
    return 1;
  };
  const taskCompleted = totalQuestions > 0 && answeredCount >= totalQuestions && perQ.every(q => (q.wordCount || 0) >= 30);
  // Offline heuristic cannot reliably judge semantic coherence or grammar accuracy; cap qualitative pillars at Level 3
  let fpLvl = Math.min(3, toLevel(narrativeScore));
  let cLvl = Math.min(3, toLevel(relevanceAvg));
  const gLvl = Math.min(3, toLevel(grammarScore));
  const vLvl = Math.min(3, toLevel(vocabularyScore));
  let tLvl = toLevel(taskScore);

  if (completionRatio < 0.5 || recycledCount >= 2) {
    fpLvl = Math.min(fpLvl, 2);
    cLvl = Math.min(cLvl, 2);
    tLvl = Math.min(tLvl, 2);
  }

  const cPts = Math.round((Math.min(95, relevanceAvg) / 100) * 40);
  const gPts = Math.round((Math.min(92, grammarScore) / 100) * 20);
  const vPts = Math.round((Math.min(92, vocabularyScore) / 100) * 20);
  const fPts = Math.round((Math.min(95, narrativeScore) / 100) * 10);
  const qualifiedCount = perQ.filter(q => (q.wordCount || 0) >= 30).length;
  const tPts = totalQuestions > 0 ? Math.round((qualifiedCount / totalQuestions) * 10) : 0;
  const finalScore = Math.max(0, Math.min(100, cPts + gPts + vPts + fPts + tPts));
  const rubricTotal = finalScore;
  const rubricAverage = Number((finalScore / 20).toFixed(1));

  const pillars = {
    comprehension: {
      score: Math.round((cPts / 40) * 100),
      points: cPts,
      max_points: 40,
      weight: 40,
      feedback: `Comprehension & Relevance: logical alignment across ${answeredCount}/${totalQuestions} guided questions.`
    },
    grammar: {
      score: Math.round((gPts / 20) * 100),
      points: gPts,
      max_points: 20,
      weight: 20,
      feedback: `Grammar & Structure: ${totalPastVerbs} past-tense verbs and ${complexClauseHits} complex clause markers.`
    },
    vocabulary: {
      score: Math.round((vPts / 20) * 100),
      points: vPts,
      max_points: 20,
      weight: 20,
      feedback: `Vocabulary & Expression: ${uniqueContentAll} unique content words${targetVocab.length ? ` (${targetHits}/${targetVocab.length} target terms)` : ''}.`
    },
    fluency_pronunciation: {
      score: Math.round((fPts / 10) * 100),
      points: fPts,
      max_points: 10,
      weight: 10,
      feedback: `Fluency & Narrative Flow: ${answeredCount}/${totalQuestions} prompts (${connectorHits} transitions, ${totalWords} clean words).`
    },
    task: {
      score: Math.round((tPts / 10) * 100),
      points: tPts,
      max_points: 10,
      weight: 10,
      feedback: `Completeness: ${qualifiedCount}/${totalQuestions} prompts >= 30 words.`
    }
  };

  const grade40 = finalScore >= 100 ? '★'
    : finalScore >= 80 ? 'A'
      : finalScore >= 60 ? 'B'
        : finalScore >= 40 ? 'C'
          : finalScore >= 20 ? 'D'
            : 'E';
  const predicate40 = grade40 === '★' || grade40 === 'A' ? 'EXCELLENT'
    : grade40 === 'B' ? 'VERY GOOD'
      : grade40 === 'C' ? 'GOOD'
        : grade40 === 'D' ? 'ENOUGH'
          : 'LESS';

  return {
    final_score: finalScore,
    rubric_total: rubricTotal,
    rubric_average: rubricAverage,
    grade: grade40,
    predicate: predicate40,
    task_completed: taskCompleted,
    total_words: totalWords,
    unique_words: uniqueContentAll,
    answered_count: answeredCount,
    total_questions: totalQuestions,
    pillars,
    feedback: `Score ${finalScore}%.`
  };
}
