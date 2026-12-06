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

/**
 * Evaluate a single Monologue question response.
 * @param {string} studentAnswer
 * @param {object} questionMeta - { question_text, expected_keywords, target_tense, min_words, stage_label }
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

  const questionText = questionMeta.question_text || questionMeta.questionText || '';
  const minWords = Number(questionMeta.min_words) || 6;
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
    (lengthRatio * 55) +
    (whAligned ? 25 : 5) +
    (expectedKeywords.length > 0 ? Math.min(20, (keywordHits / expectedKeywords.length) * 20) : Math.min(20, qOverlap * 10 + 10))
  );
  if (wordCount < 3) relevanceScore = Math.min(relevanceScore, 30);
  relevanceScore = Math.max(0, Math.min(100, relevanceScore));

  // 2. Grammar & Sentence Structure (0..100)
  const pastVerbs = countPastVerbs(tokens);
  const hasPronounOrSubject = PERSON_HINTS.test(lower) || /\b(it|that|this|the|there)\b/.test(lower);
  const complexHits = GRAMMAR_COMPLEXITY_MARKERS.filter(m => lower.includes(m)).length;
  let grammarScore = 45;
  if (hasPronounOrSubject) grammarScore += 15;
  if (wordCount >= 6) grammarScore += 15;
  if (pastVerbs >= 1) grammarScore += 15;
  if (complexHits >= 1) grammarScore += 10;
  if (wordCount < 4) grammarScore = Math.min(grammarScore, 45);
  grammarScore = Math.max(0, Math.min(100, grammarScore));

  // 3. Vocabulary & Expression (0..100)
  const contentTokens = tokens.filter(w => !STOP_WORDS.has(w) && w.length >= 3);
  const uniqueContent = new Set(contentTokens).size;
  const ttr = contentTokens.length > 0 ? uniqueContent / contentTokens.length : 0;
  const descriptiveHits = tokens.filter(w => DESCRIPTIVE_MODIFIERS.has(w)).length;
  let vocabScore = Math.round(45 + Math.min(25, uniqueContent * 3) + Math.min(15, ttr * 18) + Math.min(15, descriptiveHits * 7));
  if (wordCount < 4) vocabScore = Math.min(vocabScore, 45);
  vocabScore = Math.max(0, Math.min(100, vocabScore));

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
  if (pastVerbs > 0) notes.push('Narrative past tense detected');
  else if (wordCount >= 5) notes.push('Try using past tense verbs for storytelling');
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
export function evaluateMonologueAttempt(answerEntries = [], testMeta = {}) {
  const entries = Array.isArray(answerEntries) ? answerEntries : [];
  const totalQuestions = entries.length || 10;
  const answeredEntries = entries.filter(e => tokenize(e.student_answer).length > 0);
  const answeredCount = answeredEntries.length;

  if (answeredCount === 0) {
    return {
      final_score: 0,
      relevance_score: 0,
      narrative_score: 0,
      grammar_score: 0,
      vocabulary_score: 0,
      total_words: 0,
      answered_count: 0,
      total_questions: totalQuestions,
      pillars: {
        relevance: { score: 0, feedback: 'No answers recorded.' },
        narrative: { score: 0, feedback: 'No story progression recorded.' },
        grammar: { score: 0, feedback: 'No sentences available to analyze grammar.' },
        vocabulary: { score: 0, feedback: 'No vocabulary usage recorded.' }
      },
      feedback: 'No spoken answers were recorded. Tap the microphone on each question to build your story.'
    };
  }

  const perQ = entries.map(e => {
    const meta = {
      question_text: e.question_text || e.snap?.question_text || '',
      expected_keywords: e.snap?.expected_keywords || [],
      min_words: e.snap?.min_words || 6
    };
    return e.perQuestionEval || evaluateMonologueAnswer(e.student_answer, meta);
  });

  // Pillar 1: Question Relevance (average across all questions so unanswered questions count as 0)
  const relevanceAvg = Math.round(perQ.reduce((sum, q) => sum + (q.relevanceScore || 0), 0) / totalQuestions);

  // Pillar 2: Narrative Flow & Storytelling Continuity
  const fullText = answeredEntries.map(e => String(e.student_answer || '')).join(' ').toLowerCase();
  const fullTokens = tokenize(fullText);
  const totalWords = fullTokens.length;
  const connectorHits = NARRATIVE_CONNECTORS.filter(c => fullText.includes(c)).length;
  const completionRatio = answeredCount / totalQuestions;
  const totalPastVerbs = perQ.reduce((sum, q) => sum + (q.pastVerbs || 0), 0);
  const tenseConsistencyRatio = answeredCount > 0 ? Math.min(1, totalPastVerbs / answeredCount) : 0;

  let narrativeScore = Math.round(
    (completionRatio * 50) +
    Math.min(25, connectorHits * 6 + (answeredCount >= 5 ? 7 : 0)) +
    (tenseConsistencyRatio * 25)
  );
  narrativeScore = Math.max(0, Math.min(100, narrativeScore));

  // Pillar 3: Grammar & Sentence Structure
  const grammarAvg = Math.round(perQ.reduce((sum, q) => sum + (q.grammarScore || 0), 0) / totalQuestions);
  const complexClauseHits = GRAMMAR_COMPLEXITY_MARKERS.filter(m => fullText.includes(m)).length;
  const grammarScore = Math.max(0, Math.min(100, Math.round(grammarAvg * 0.85 + Math.min(15, complexClauseHits * 4))));

  // Pillar 4: Vocabulary & Expression
  const vocabAvg = Math.round(perQ.reduce((sum, q) => sum + (q.vocabScore || 0), 0) / totalQuestions);
  const uniqueContentAll = new Set(fullTokens.filter(w => !STOP_WORDS.has(w) && w.length >= 3)).size;
  const targetVocab = Array.isArray(testMeta.target_vocab) ? testMeta.target_vocab : [];
  const targetHits = targetVocab.filter(v => fullText.includes(String(v).toLowerCase())).length;
  const vocabBonus = targetVocab.length > 0
    ? Math.round((targetHits / targetVocab.length) * 15)
    : Math.min(15, Math.floor(uniqueContentAll / 4));
  const vocabularyScore = Math.max(0, Math.min(100, Math.round(vocabAvg * 0.85 + vocabBonus)));

  const finalScore = Math.round(
    (relevanceAvg * 0.25) +
    (narrativeScore * 0.25) +
    (grammarScore * 0.25) +
    (vocabularyScore * 0.25)
  );

  const pillars = {
    relevance: {
      score: relevanceAvg,
      feedback: relevanceAvg >= 80
        ? `Strong alignment across ${answeredCount}/${totalQuestions} guided prompts.`
        : `Answered ${answeredCount}/${totalQuestions} prompts; elaborate more directly on each question.`
    },
    narrative: {
      score: narrativeScore,
      feedback: connectorHits >= 2
        ? `Cohesive story flow with ${connectorHits} narrative transitions and ${totalWords} total words.`
        : `Completed ${answeredCount}/${totalQuestions} story stages (${totalWords} words). Use transitions like "after that", "suddenly", and "finally".`
    },
    grammar: {
      score: grammarScore,
      feedback: totalPastVerbs >= Math.max(3, Math.floor(answeredCount / 2))
        ? `Consistent narrative past-tense usage (${totalPastVerbs} past verbs, ${complexClauseHits} complex clauses).`
        : `Include clearer past-tense verbs and connectors (because, when, although) to strengthen sentence structure.`
    },
    vocabulary: {
      score: vocabularyScore,
      feedback: `Used ${uniqueContentAll} unique content words across your story${targetVocab.length ? ` (${targetHits}/${targetVocab.length} target terms)` : ''}.`
    }
  };

  return {
    final_score: finalScore,
    relevance_score: relevanceAvg,
    narrative_score: narrativeScore,
    grammar_score: grammarScore,
    vocabulary_score: vocabularyScore,
    total_words: totalWords,
    unique_words: uniqueContentAll,
    answered_count: answeredCount,
    total_questions: totalQuestions,
    pillars,
    feedback: `Storytelling Monologue evaluated across 4 pillars (Relevance ${relevanceAvg}%, Narrative ${narrativeScore}%, Grammar ${grammarScore}%, Vocabulary ${vocabularyScore}%).`
  };
}
