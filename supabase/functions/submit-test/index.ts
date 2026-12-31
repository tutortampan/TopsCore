// @ts-nocheck
// TOPSCORE LMS — Edge Function: submit-test
// Server-authoritative scoring, grading, best score resolution, and usage logging.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function damerauLevenshtein(a: string, b: string): number {
  const la = a.length, lb = b.length;
  const dp: number[][] = Array.from({ length: la + 1 }, (_, i) =>
    Array.from({ length: lb + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[la][lb];
}

const ENGLISH_CONTRACTIONS: Record<string, string> = {
  "i'm": "i am", "you're": "you are", "he's": "he is", "she's": "she is",
  "it's": "it is", "we're": "we are", "they're": "they are",
  "i'll": "i will", "you'll": "you will", "he'll": "he will", "she'll": "she will",
  "it'll": "it will", "we'll": "we will", "they'll": "they will",
  "i've": "i have", "you've": "you have", "we've": "we have", "they've": "they have",
  "i'd": "i would", "you'd": "you would", "he'd": "he would", "she'd": "she would",
  "we'd": "we would", "they'd": "they would",
  "can't": "cannot", "cannot": "cannot", "can not": "cannot",
  "don't": "do not", "doesn't": "does not", "didn't": "did not",
  "won't": "will not", "isn't": "is not", "aren't": "are not",
  "wasn't": "was not", "weren't": "were not",
  "haven't": "have not", "hasn't": "has not", "hadn't": "had not",
  "wouldn't": "would not", "shouldn't": "should not", "couldn't": "could not",
  "let's": "let us", "that's": "that is", "there's": "there is",
  "what's": "what is", "who's": "who is", "where's": "where is"
};

function cleanPunctuationAndSymbols(text: string): string {
  if (!text) return "";
  let s = text.toLowerCase().trim();

  // 1. Normalize all quote and apostrophe variants to standard ASCII single quote '
  s = s.replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'");

  // 2. Normalize contractions BEFORE stripping punctuation
  for (const [contracted, expanded] of Object.entries(ENGLISH_CONTRACTIONS)) {
    const reg = new RegExp('\\b' + contracted.replace("'", "['’]?") + '\\b', 'gi');
    s = s.replace(reg, expanded);
  }

  // Also handle common speech-to-text / typed contractions that omit apostrophe
  s = s.replace(/\bim\b/g, 'i am');
  s = s.replace(/\bill\b/g, 'i will');
  s = s.replace(/\bdont\b/g, 'do not');
  s = s.replace(/\bcant\b/g, 'cannot');
  s = s.replace(/\bwont\b/g, 'will not');
  s = s.replace(/\byoure\b/g, 'you are');
  s = s.replace(/\btheyre\b/g, 'they are');
  s = s.replace(/\bweve\b/g, 'we have');
  s = s.replace(/\bive\b/g, 'i have');

  // 3. Strip all punctuation and typographical symbols
  s = s.replace(/[()[\]{}\-–—_.,;:!?'"`~*&^%$#@+\\/]/g, " ");

  // 4. Collapse multiple spaces and trim
  return s.replace(/\s+/g, " ").trim();
}

function stripAllPunctuationAndSpaces(text: string): string {
  if (!text) return "";
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function expandAnswerVariants(raw: string): string[] {
  if (!raw) return [];
  const variants = new Set<string>();
  variants.add(raw);
  if (raw.includes("(") && raw.includes(")")) {
    const withoutParens = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    if (withoutParens) variants.add(withoutParens);
    const strippedParens = raw.replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
    if (strippedParens) variants.add(strippedParens);
  }
  return Array.from(variants);
}

function parseValidAnswers(row: any): string[] {
  let list: string[] = [];
  if (Array.isArray(row.accepted_answers_snapshot) && row.accepted_answers_snapshot.length > 0) {
    list = row.accepted_answers_snapshot.map((s: any) => String(s));
  } else if (typeof row.accepted_answers_snapshot === "string") {
    list = row.accepted_answers_snapshot.split(/[;/|]/);
  } else if (row.correct_answer_snapshot) {
    list = String(row.correct_answer_snapshot).split(/[;/|]/);
  }

  const allVariants: string[] = [];
  for (const item of list) {
    const parts = String(item).split(/[;/|]/);
    for (const p of parts) {
      const trimmed = p.trim();
      if (trimmed) {
        expandAnswerVariants(trimmed).forEach(v => allVariants.push(v));
      }
    }
  }
  return allVariants;
}

const POS_DERIVATIONAL_SUFFIXES = new Set([
  'ion', 'tion', 'ation', 'ition', 'sion',
  'ment', 'ments',
  'ness', 'ance', 'ence', 'ity', 'ty',
  'able', 'ible', 'al', 'ial', 'ful', 'less', 'ive', 'ous', 'ious',
  'ate', 'en', 'ify', 'ize', 'ise',
  'ly', 'ward', 'wise',
  'er', 'or', 'ist', 'ee',
  'ed', 'ing', 's', 'es',
]);

function isSingleWordFormMatch(sW: string, tW: string): boolean {
  if (!sW || !tW || sW === tW) return false;
  if (sW.length < 4 || tW.length < 4) return false;

  let commonPrefixLen = 0;
  while (
    commonPrefixLen < sW.length &&
    commonPrefixLen < tW.length &&
    sW[commonPrefixLen] === tW[commonPrefixLen]
  ) {
    commonPrefixLen++;
  }

  if (commonPrefixLen >= 4) {
    const sRest = sW.slice(commonPrefixLen);
    const tRest = tW.slice(commonPrefixLen);
    const isSuffix = (rest: string) => rest === '' || POS_DERIVATIONAL_SUFFIXES.has(rest);
    if (isSuffix(sRest) && isSuffix(tRest)) return true;
  }
  return false;
}

function isWordFormAnswerMatch(studentText: string, optText: string): boolean {
  const s = String(studentText || '').toLowerCase().trim();
  const t = String(optText || '').toLowerCase().trim();
  if (!s || !t || s === t) return false;

  const sWords = s.split(/\s+/).filter(Boolean);
  const tWords = t.split(/\s+/).filter(Boolean);
  if (sWords.length !== tWords.length || sWords.length === 0) return false;

  let hasFormDiff = false;
  for (let i = 0; i < sWords.length; i++) {
    const sw = sWords[i];
    const tw = tWords[i];
    if (sw === tw) continue;
    if (isSingleWordFormMatch(sw, tw)) {
      hasFormDiff = true;
    } else {
      return false;
    }
  }
  return hasFormDiff;
}

const HOMOPHONE_MAP: Record<string, string[]> = {
  'buy': ['bye', 'by'],
  'bye': ['buy', 'by'],
  'by': ['buy', 'bye'],
  'wrap': ['rap'],
  'rap': ['wrap'],
  'sea': ['see'],
  'see': ['sea'],
  'hear': ['here'],
  'here': ['hear'],
  'right': ['write'],
  'write': ['right'],
  'meat': ['meet'],
  'meet': ['meat'],
  'flour': ['flower'],
  'flower': ['flour'],
  'hour': ['our'],
  'our': ['hour'],
  'son': ['sun'],
  'sun': ['son'],
  'piece': ['peace'],
  'peace': ['piece'],
  'whole': ['hole'],
  'hole': ['whole'],
  'wait': ['weight'],
  'weight': ['wait'],
  'break': ['brake'],
  'brake': ['break'],
  'stair': ['stare'],
  'stare': ['stair'],
  'tail': ['tale'],
  'tale': ['tail'],
  'bare': ['bear'],
  'bear': ['bare'],
  'weather': ['whether'],
  'whether': ['weather'],
  'knight': ['night'],
  'night': ['knight'],
  'week': ['weak'],
  'weak': ['week'],
  'road': ['rode'],
  'rode': ['road'],
  'mail': ['male'],
  'male': ['mail'],
  'to': ['too', 'two'],
  'too': ['to', 'two'],
  'two': ['to', 'too'],
  'there': ['their', "they're"],
  'their': ['there', "they're"],
  "they're": ['there', 'their'],
  'pair': ['pear'],
  'pear': ['pair'],
  'plain': ['plane'],
  'plane': ['plain'],
  'sail': ['sale'],
  'sale': ['sail'],
  'steal': ['steel'],
  'steel': ['steal'],
  'blew': ['blue'],
  'blue': ['blew'],
  'know': ['no'],
  'no': ['know'],
  'knew': ['new'],
  'new': ['knew'],
  'one': ['won'],
  'won': ['one'],
  'wear': ['where'],
  'where': ['wear'],
  'which': ['witch'],
  'witch': ['which'],
  'wood': ['would'],
  'would': ['wood'],
  'eight': ['ate'],
  'ate': ['eight'],
  'dear': ['deer'],
  'deer': ['dear'],
  'die': ['dye'],
  'dye': ['die'],
  'fair': ['fare'],
  'fare': ['fair'],
  'heal': ['heel'],
  'heel': ['heal'],
  'idle': ['idol'],
  'idol': ['idle'],
  'knot': ['not'],
  'not': ['knot'],
  'made': ['maid'],
  'maid': ['made'],
  'main': ['mane'],
  'mane': ['main'],
  'pale': ['pail'],
  'pail': ['pale'],
  'past': ['passed'],
  'passed': ['past'],
  'poor': ['pour'],
  'pour': ['poor'],
  'pray': ['prey'],
  'prey': ['pray'],
  'root': ['route'],
  'route': ['root'],
  'scene': ['seen'],
  'seen': ['scene'],
  'sight': ['site'],
  'site': ['sight'],
  'sole': ['soul'],
  'soul': ['sole'],
  'some': ['sum'],
  'sum': ['some'],
  'toe': ['tow'],
  'tow': ['toe'],
  'waist': ['waste'],
  'waste': ['waist'],
  'warn': ['worn'],
  'worn': ['warn']
};

function isAcousticHomophoneMatch(studentText: string, targetText: string): boolean {
  const normS = cleanPunctuationAndSymbols(studentText).toLowerCase().trim();
  const normT = cleanPunctuationAndSymbols(targetText).toLowerCase().trim();
  if (!normS || !normT) return false;
  if (normS === normT) return true;

  const sWords = normS.split(/\s+/).filter(Boolean);
  const tWords = normT.split(/\s+/).filter(Boolean);
  if (sWords.length !== tWords.length || sWords.length === 0) return false;

  let hasHomophone = false;
  for (let i = 0; i < tWords.length; i++) {
    const sw = sWords[i];
    const tw = tWords[i];
    if (sw === tw) continue;
    const homophones = HOMOPHONE_MAP[tw];
    if (homophones && homophones.includes(sw)) {
      hasHomophone = true;
      continue;
    }
    return false;
  }
  return hasHomophone;
}

const ADJECTIVE_CATEGORIES: Record<number, { name: string; words: Set<string> }> = {
  1: {
    name: 'opinion',
    words: new Set([
      'beautiful', 'handsome', 'ugly', 'lovely', 'pretty', 'nice', 'cute', 'attractive',
      'wonderful', 'great', 'excellent', 'fantastic', 'cool', 'good', 'bad', 'awful',
      'terrible', 'horrible', 'dirty', 'clean', 'neat', 'tidy', 'messy', 'delicious',
      'tasty', 'yummy', 'fresh', 'sweet', 'bitter', 'sour', 'spicy', 'rich', 'poor',
      'comfortable', 'uncomfortable', 'cheap', 'expensive', 'precious', 'valuable',
      'simple', 'complex', 'funny', 'boring', 'interesting', 'exciting',
      'strange', 'weird', 'unique', 'perfect', 'normal', 'usual', 'unusual', 'favorite'
    ])
  },
  2: {
    name: 'size',
    words: new Set([
      'big', 'small', 'little', 'tiny', 'huge', 'giant', 'gigantic', 'massive', 'large',
      'mini', 'tall', 'short', 'high', 'low', 'long', 'medium', 'slender', 'slim',
      'thin', 'fat', 'thick', 'wide', 'broad', 'narrow', 'deep', 'shallow'
    ])
  },
  3: {
    name: 'physical',
    words: new Set([
      'hard', 'soft', 'rough', 'smooth', 'heavy', 'light', 'sharp', 'blunt', 'wet',
      'dry', 'moist', 'hot', 'warm', 'cold', 'cool', 'freezing', 'boiling', 'sticky',
      'slippery', 'greasy', 'oily', 'stiff', 'flexible', 'fragile', 'solid', 'hollow',
      'fluffy', 'silky', 'shiny', 'dull', 'bright', 'dark'
    ])
  },
  4: {
    name: 'shape',
    words: new Set([
      'round', 'circular', 'square', 'rectangular', 'triangular', 'oval', 'cylindrical',
      'conical', 'spherical', 'flat', 'curved', 'straight', 'crooked', 'bent', 'wavy'
    ])
  },
  5: {
    name: 'age',
    words: new Set([
      'new', 'old', 'young', 'antique', 'ancient', 'vintage', 'modern', 'contemporary',
      'fresh', 'brand-new', 'elderly', 'mature'
    ])
  },
  6: {
    name: 'color',
    words: new Set([
      'red', 'blue', 'green', 'yellow', 'black', 'white', 'brown', 'grey', 'gray',
      'purple', 'pink', 'orange', 'violet', 'indigo', 'golden', 'silver', 'bronze',
      'navy', 'beige', 'cyan', 'magenta', 'maroon', 'blonde', 'turquoise'
    ])
  },
  7: {
    name: 'origin',
    words: new Set([
      'indonesian', 'english', 'american', 'japanese', 'chinese', 'korean', 'italian',
      'french', 'german', 'spanish', 'australian', 'indian', 'asian', 'european',
      'african', 'western', 'eastern', 'oriental', 'local', 'foreign', 'native', 'traditional'
    ])
  },
  8: {
    name: 'material',
    words: new Set([
      'wooden', 'plastic', 'metallic', 'metal', 'iron', 'steel', 'leather', 'paper',
      'cotton', 'silk', 'woolen', 'wool', 'glass', 'ceramic', 'stone', 'marble',
      'clay', 'rubber', 'cardboard', 'wax', 'diamond', 'concrete'
    ])
  },
  9: {
    name: 'purpose',
    words: new Set([
      'cooking', 'sleeping', 'reading', 'writing', 'swimming', 'running', 'walking',
      'dining', 'coffee', 'tea', 'sports', 'racing', 'travel', 'school', 'office',
      'work', 'shopping', 'wedding', 'winter', 'summer', 'water', 'storage', 'kitchen'
    ])
  }
};

const IRREGULAR_PLURALS = new Set(['people', 'men', 'women', 'children', 'teeth', 'feet', 'mice', 'geese', 'oxen']);

function isPluralNoun(noun: string): boolean {
  const n = String(noun || '').toLowerCase().trim();
  if (IRREGULAR_PLURALS.has(n)) return true;
  return n.endsWith('s') || n.endsWith('es') || n.endsWith('ies');
}

function classifyAdjective(word: string): { order: number; category: string } | null {
  const w = String(word || '').toLowerCase().trim();
  for (const [order, cat] of Object.entries(ADJECTIVE_CATEGORIES)) {
    if (cat.words.has(w)) return { order: Number(order), category: cat.name };
  }
  return null;
}

function validateDescriptionSentence(sentence: string, targetDemonstrative: string | null = null): { valid: boolean; error?: string } {
  const clean = String(sentence || '').trim().replace(/[.,!?;:]+$/, '').toLowerCase();
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length < 5) {
    return { valid: false, error: 'Kalimat terlalu pendek.' };
  }

  const demo = tokens[0];
  if (!['this', 'that', 'these', 'those'].includes(demo)) {
    return { valid: false, error: 'Harus diawali demonstrative pronoun (This, That, These, atau Those).' };
  }

  if (targetDemonstrative && demo !== targetDemonstrative.toLowerCase().trim()) {
    return { valid: false, error: `Target demonstrative mismatch.` };
  }

  const isSingular = (demo === 'this' || demo === 'that');
  const tobe = tokens[1];
  if (isSingular && tobe !== 'is') return { valid: false, error: 'To-be must be is.' };
  if (!isSingular && tobe !== 'are') return { valid: false, error: 'To-be must be are.' };

  let idx = 2;
  if (isSingular && (tokens[idx] === 'a' || tokens[idx] === 'an')) {
    idx++;
  }

  const remaining = tokens.slice(idx);
  if (remaining.length < 4) return { valid: false, error: 'Insufficient adjectives/noun.' };

  const noun = remaining[remaining.length - 1];
  const adjTokens = remaining.slice(0, remaining.length - 1);
  if (adjTokens.length !== 3) return { valid: false, error: 'Must have exactly 3 adjectives.' };

  const nounPlural = isPluralNoun(noun);
  if (isSingular && nounPlural) return { valid: false, error: 'Singular demo requires singular noun.' };
  if (!isSingular && !nounPlural) return { valid: false, error: 'Plural demo requires plural noun.' };

  const classified: Array<{ word: string; order: number; category: string }> = [];
  for (const adj of adjTokens) {
    const c = classifyAdjective(adj);
    if (!c) return { valid: false, error: `Unrecognized adjective: ${adj}` };
    classified.push({ word: adj, ...c });
  }

  for (let i = 0; i < classified.length - 1; i++) {
    if (classified[i].order >= classified[i + 1].order) {
      return { valid: false, error: 'Adjective order violation.' };
    }
  }

  return { valid: true };
}

function evaluateStudentAnswer(
  studentAnswer: string,
  validAnswers: string[],
  isSpeech: boolean = false,
  isDescription: boolean = false,
  isSelection: boolean = false
): { result: string; score: number; is_correct: boolean; similarity_score: number } {
  if (isDescription) {
    let targetDemo: string | null = null;
    for (const v of validAnswers) {
      const m = String(v).toLowerCase().trim().match(/\b(this|that|these|those)\b/);
      if (m) { targetDemo = m[1]; break; }
    }
    const dRes = validateDescriptionSentence(studentAnswer, targetDemo);
    if (dRes.valid) {
      return { result: "correct", score: 1.0, is_correct: true, similarity_score: 1.0 };
    } else {
      return { result: "incorrect", score: 0.0, is_correct: false, similarity_score: 0.0 };
    }
  }

  const normStudent = cleanPunctuationAndSymbols(studentAnswer);
  const compactStudent = stripAllPunctuationAndSpaces(studentAnswer);

  if (!normStudent && !compactStudent) {
    return { result: "incorrect", score: 0.0, is_correct: false, similarity_score: 0 };
  }

  for (const rawValid of validAnswers) {
    const normValid = cleanPunctuationAndSymbols(rawValid);
    const compactValid = stripAllPunctuationAndSpaces(rawValid);

    if (normStudent === normValid || (compactStudent && compactStudent === compactValid)) {
      return { result: "correct", score: 1.0, is_correct: true, similarity_score: 1.0 };
    }

    if (isSelection) {
      continue;
    }

    if (isSpeech && isAcousticHomophoneMatch(normStudent, normValid)) {
      return { result: "correct", score: 1.0, is_correct: true, similarity_score: 1.0 };
    }

    if (isWordFormAnswerMatch(normStudent, normValid)) {
      return { result: "minor_word_form_error", score: 0.5, is_correct: true, similarity_score: 0.5 };
    }

    if (isSpeech) {
      const targetLength = normValid.length;
      const dist = damerauLevenshtein(normStudent, normValid);
      const similarity = targetLength > 0 ? Math.max(0, 1 - dist / targetLength) : 0;

      if (similarity >= 0.85 || dist <= 2) {
        return { result: "correct", score: 1.0, is_correct: true, similarity_score: Math.max(0.85, similarity) };
      }
      if (similarity >= 0.65) {
        return { result: "minor_spelling_error", score: 0.5, is_correct: true, similarity_score: similarity };
      }
    } else {
      const targetLength = normValid.length;
      const dist = damerauLevenshtein(normStudent, normValid);
      const similarity = targetLength > 0 ? Math.max(0, 1 - dist / targetLength) : 0;

      if (dist === 0) {
        return { result: "correct", score: 1.0, is_correct: true, similarity_score: 1.0 };
      }
      if (dist <= 2 && targetLength >= 4) {
        return { result: "minor_spelling_error", score: 0.5, is_correct: true, similarity_score: similarity };
      }
    }
  }

  return { result: "incorrect", score: 0.0, is_correct: false, similarity_score: 0.0 };
}

function calculateGrade(pct: number, passThreshold = 60, maxScore = 100): string {
  const s = Number.isFinite(pct) ? pct : 0;
  const max = maxScore > 0 ? maxScore : 100;
  const pass = Math.max(0, passThreshold);
  if (s >= max) return "★";
  if (s < pass) {
    return s < (pass / 2) - 1e-6 ? "E" : "D";
  }
  const span = Math.max(1e-9, max - pass);
  if (s < pass + span / 3 - 1e-6) return "C";
  if (s < pass + (span * 2) / 3 - 1e-6) return "B";
  return "A";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    const attempt_id = payload.attempt_id;
    const answers = payload.answers; // array of { attempt_answer_id, student_answer }

    if (!attempt_id) {
      return new Response(JSON.stringify({ error: "Missing attempt_id." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1. Fetch Attempt
    const { data: attempt, error: attErr } = await supabase
      .from("attempts")
      .select("*")
      .eq("id", attempt_id)
      .single();

    if (attErr || !attempt) {
      return new Response(JSON.stringify({ error: "Attempt not found." }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const targetTestId = attempt.test_id;

    // Strict tenant boundary check
    const [{ data: testRec }, { data: studRec }] = await Promise.all([
      supabase.from("tests").select("id, program_id, test_type, test_subtype, class_id, level_id, minimum_required_score, payload, classes(level_id, program_id)").eq("id", targetTestId).single(),
      supabase.from("students").select("id, program_id, batch_id").eq("id", attempt.student_id).single()
    ]);

    const testProg = testRec?.program_id || testRec?.classes?.program_id;
    if (testProg && studRec?.program_id && testProg !== studRec.program_id) {
      return new Response(JSON.stringify({ error: "Tenant mismatch: test does not belong to student program." }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Idempotency check
    const currentStatus = String(attempt.status || "").toLowerCase();
    if (["submitted", "auto_submitted", "evaluated"].includes(currentStatus)) {
      return new Response(JSON.stringify({
        message: "Attempt already submitted.",
        attempt,
        already_submitted: true
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 2. Fetch Questions Snapshot
    const { data: attemptAnswers, error: ansErr } = await supabase
      .from("attempt_answers")
      .select("*")
      .eq("attempt_id", attempt_id);

    if (ansErr || !attemptAnswers || attemptAnswers.length === 0) {
      return new Response(JSON.stringify({ error: "No answers found for attempt." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 3. Batch Update Student Answers
    const answersMap = new Map<string, string>();
    if (Array.isArray(answers)) {
      for (const a of answers) {
        if (a.attempt_answer_id) {
          answersMap.set(a.attempt_answer_id, a.student_answer ?? "");
        }
      }
    }

    // 4. Server-Authoritative Scoring
    // Section-aware denominator: If only a subset of questions is submitted (e.g. Words-only section of a
    // Unified test), count only the submitted questions in the denominator so Phrases (not sent yet)
    // do NOT drag down the score. This prevents "always wrong" scoring when students take Words or Phrases
    // separately from a single Unified test shell.
    const submittedIds = new Set<string>(answersMap.keys());
    const isPartialSubmit = submittedIds.size > 0 && submittedIds.size < attemptAnswers.length;
    // Determine which questions count in the denominator:
    // - Full submit (all questions sent): use all attempt_answers
    // - Partial/section submit (only subset sent): only count the rows that were sent
    const scoredRows = isPartialSubmit
      ? attemptAnswers.filter((r: any) => submittedIds.has(r.id))
      : attemptAnswers;

    let totalScore = 0;
    let correctCount = 0;
    const totalQuestions = scoredRows.length;
    const updates: any[] = [];

    for (const row of attemptAnswers) {
      // For section-based submission, skip scoring rows not in the submitted set
      const isInSubmit = !isPartialSubmit || submittedIds.has(row.id);
      const studentAns = answersMap.has(row.id)
        ? answersMap.get(row.id)!
        : (isInSubmit ? (row.student_answer ?? "") : "");

      const validAnswers = parseValidAnswers(row);
      const isSpeech = row.question_snapshot?.answer_type === "spoken" ||
                       row.question_type_snapshot === "spoken" ||
                       row.answer_type === "spoken";
      const isDescription = row.question_snapshot?.answer_type === "description" ||
                            row.question_type_snapshot === "description" ||
                            row.answer_type === "description";
      const isSelection = row.question_snapshot?.answer_type === "selection" ||
                          row.question_type_snapshot === "selection" ||
                          row.answer_type === "selection" ||
                          (Array.isArray(row.question_snapshot?.options_snapshot) && row.question_snapshot.options_snapshot.length > 0) ||
                          (Array.isArray(row.question_snapshot?.options) && row.question_snapshot.options.length > 0);

      const evalResult = evaluateStudentAnswer(studentAns, validAnswers, isSpeech, isDescription, isSelection);

      // Only accumulate score for rows that are part of this submission
      if (isInSubmit) {
        totalScore += evalResult.score;
        if (evalResult.is_correct) correctCount++;
      }

      updates.push({
        id: row.id,
        student_answer: studentAns,
        is_correct: evalResult.is_correct,
        similarity_score: evalResult.similarity_score,
        evaluation_result: evalResult.result,
        score: evalResult.score,
        answered_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }

    for (const u of updates) {
      // On partial (section-based) submit, only update rows that were actually submitted.
      // Skip rows from other sections to avoid overwriting their answers with empty strings.
      if (isPartialSubmit && !submittedIds.has(u.id)) continue;
      await supabase
        .from("attempt_answers")
        .update({
          student_answer: u.student_answer,
          is_correct: u.is_correct,
          similarity_score: u.similarity_score,
          evaluation_result: u.evaluation_result,
          score: u.score,
          answered_at: u.answered_at,
          updated_at: u.updated_at
        })
        .eq("id", u.id);
    }

    // 5. Calculate Percentage & Grade
    const rawPercentage = totalQuestions > 0 ? (totalScore / totalQuestions) * 100 : 0;
    const roundedPct = Math.round(rawPercentage * 100) / 100;

    let effectiveScore = roundedPct;
    const isRem = Boolean(attempt.is_remedial_unlocked || attempt.is_remedial);
    const isForgiven = Boolean(attempt.is_forgiven);
    if (isRem) {
      effectiveScore = Math.min(roundedPct, 60.0);
    }

    const isExamRec = (testRec?.test_type || '').toLowerCase() === 'exam' || (testRec?.test_subtype || '').toUpperCase().includes('EXAM');
    const passThresholdSnapshot = Number(testRec?.minimum_required_score) || Number(testRec?.payload?.min_score) || (isExamRec ? 60 : 50);
    const isPassed = Boolean(isForgiven || isRem || effectiveScore >= passThresholdSnapshot);
    const grade = calculateGrade(effectiveScore, passThresholdSnapshot, 100);

    // 6. Update Attempt Record with 60s network transmission grace period
    const now = new Date();
    const deadline = attempt.expires_at ? new Date(attempt.expires_at) : null;
    const GRACE_PERIOD_MS = 60 * 1000; // 60-second network latency buffer
    const isPastDeadline = deadline && (now.getTime() > (deadline.getTime() + GRACE_PERIOD_MS));
    const finalStatus = (payload.is_auto_submit || isPastDeadline) ? "auto_submitted" : "submitted";

    const { data: updatedAttempt, error: updErr } = await supabase
      .from("attempts")
      .update({
        status: finalStatus,
        submitted_at: now.toISOString(),
        score: totalScore,
        correct_count: correctCount,
        total_questions: totalQuestions,
        percentage: roundedPct,
        effective_score: effectiveScore,
        grade,
        pass_threshold_snapshot: passThresholdSnapshot,
        is_passed: isPassed,
        updated_at: now.toISOString()
      })
      .eq("id", attempt_id)
      .select()
      .single();

    if (updErr) throw updErr;

    // 7. Resolve Best Score across attempts
    const { data: allAttempts } = await supabase
      .from("attempts")
      .select("id, effective_score, percentage, is_forgiven, created_at")
      .eq("student_id", attempt.student_id)
      .eq("test_id", targetTestId)
      .in("status", ["submitted", "auto_submitted", "evaluated", "SUBMITTED", "AUTO_SUBMITTED", "EVALUATED"]);

    if (allAttempts && allAttempts.length > 0) {
      allAttempts.sort((a: any, b: any) => {
        const scoreA = Number(a.effective_score ?? a.percentage ?? 0);
        const scoreB = Number(b.effective_score ?? b.percentage ?? 0);
        // An authentic passing score (>=60%) beats a 0% forgiven waiver
        if (scoreA >= 60 && Boolean(b.is_forgiven) && scoreB < 60) return -1;
        if (scoreB >= 60 && Boolean(a.is_forgiven) && scoreA < 60) return 1;
        // Otherwise, an administrative forgiven waiver beats a failed score (<60%)
        if (Boolean(a.is_forgiven) && !Boolean(b.is_forgiven) && scoreB < 60) return -1;
        if (Boolean(b.is_forgiven) && !Boolean(a.is_forgiven) && scoreA < 60) return 1;

        if (scoreB !== scoreA) return scoreB - scoreA;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      const bestId = allAttempts[0].id;
      for (const a of allAttempts) {
        await supabase
          .from("attempts")
          .update({ is_best_score: a.id === bestId })
          .eq("id", a.id);
      }
    }

    // 8. Milestone Progression: Student attempt is recorded. Batch leveling is evaluated comprehensively,
    // not prematurely on a single individual submission.

    return new Response(JSON.stringify({
      message: "Test submitted successfully.",
      attempt: updatedAttempt,
      score: totalScore,
      total_questions: totalQuestions,
      percentage: roundedPct,
      effective_score: effectiveScore,
      grade
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });

  } catch (err: any) {
    console.error("submit-test error:", err);
    return new Response(JSON.stringify({ error: "Internal server error." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
