// TOPS CORE — Authoritative Centralized Grading & Vocabulary Engine
// Phases 9, 10, 11, 15, 16
import { evaluateMonologueAnswer, evaluateMonologueAttempt } from './storytelling-eval.js?v=20270101_v735';
export { evaluateMonologueAnswer, evaluateMonologueAttempt };

/**
 * Standard Damerau-Levenshtein Edit Distance
 */
export function damerauLevenshtein(a, b) {
  const la = a.length,
    lb = b.length;
  const dp = Array.from({ length: la + 1 }, (_, i) =>
    Array.from({ length: lb + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[la][lb];
}

/**
 * Normalize answer text:
 * - trim
 * - lowercase
 * - collapse multiple whitespace to single space
 * - normalize contractions (e.g. i'm -> i am)
 */
export const ENGLISH_CONTRACTIONS = {
  // Pronoun + Be
  "i'm": 'i am',
  "you're": 'you are',
  "he's": 'he is',
  "she's": 'she is',
  "it's": 'it is',
  "we're": 'we are',
  "they're": 'they are',
  // Pronoun + Will
  "i'll": 'i will',
  "you'll": 'you will',
  "he'll": 'he will',
  "she'll": 'she will',
  "it'll": 'it will',
  "we'll": 'we will',
  "they'll": 'they will',
  // Pronoun + Have
  "i've": 'i have',
  "you've": 'you have',
  "we've": 'we have',
  "they've": 'they have',
  // Pronoun + Would / Had
  "i'd": 'i would',
  "you'd": 'you would',
  "he'd": 'he would',
  "she'd": 'she would',
  "we'd": 'we would',
  "they'd": 'they would',
  // Negations
  "can't": 'cannot',
  cannot: 'cannot',
  'can not': 'cannot',
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "won't": 'will not',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "weren't": 'were not',
  "haven't": 'have not',
  "hasn't": 'has not',
  "hadn't": 'had not',
  "wouldn't": 'would not',
  "shouldn't": 'should not',
  "couldn't": 'could not',
  // Phrasal / Question
  "let's": 'let us',
  "that's": 'that is',
  "there's": 'there is',
  "what's": 'what is',
  "who's": 'who is',
  "where's": 'where is',
};

/**
 * Normalize answer text, expand English contractions, and eliminate all punctuation:
 * - trim & lowercase
 * - normalize smart/curly apostrophes to standard ASCII '
 * - expand contractions (e.g. I'm -> I am, I'll -> I will, won't -> will not)
 * - strip symbols & punctuation (. , ! ? - – — _ ; : ( ) [ ] { } " ' ` ~ * & ^ % $ # @ + \ /)
 * - collapse multiple whitespaces into a single space
 */
export function cleanPunctuationAndSymbols(text) {
  if (text === null || text === undefined) return '';
  let s = String(text).toLowerCase().trim();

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

  // 3. Strip all punctuation and typographical symbols (including unicode hyphens/dashes)
  s = s.replace(/[()[\]{}\-–—\u2010-\u2015\u2212\uFE63\uFF0D_.,;:!?'"`~*&^%$#@+\\/]/g, ' ');

  // 4. Collapse multiple spaces and trim
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Strip all punctuation and spaces for compact comparison:
 */
export function stripAllPunctuationAndSpaces(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Strip hyphens for hyphen tolerance comparison:
 * e.g. "check-in" -> "checkin", "part-time" -> "parttime"
 */
export function stripHyphens(text) {
  return stripAllPunctuationAndSpaces(text);
}

/**
 * Expand variants from strings with parentheses:
 * e.g. "look (up)" -> ["look (up)", "look up", "look"]
 */
export function expandAnswerVariants(raw) {
  if (!raw) return [];
  const str = String(raw).trim();
  const variants = new Set();
  variants.add(str);
  if (str.includes('(') && str.includes(')')) {
    const withoutParens = str
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (withoutParens) variants.add(withoutParens);
    const strippedParens = str.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (strippedParens) variants.add(strippedParens);
  }
  return Array.from(variants);
}

/**
 * Parse correct answers from raw string supporting ; | and / delimiters.
 * e.g. "run;jog|sprint/dash" -> ["run", "jog", "sprint", "dash"]
 * All three delimiters are treated as equivalent "OR" separators.
 */
export function parseCorrectAnswers(rawAnswer) {
  if (rawAnswer === null || rawAnswer === undefined) return [];
  const list = Array.isArray(rawAnswer) ? rawAnswer : [rawAnswer];
  const allVariants = [];
  list
    .flatMap((s) => String(s).split(/[;|/]/))
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((item) => {
      expandAnswerVariants(item).forEach((v) => allVariants.push(v));
    });
  return allVariants;
}

/**
 * Known derivational suffixes for morphological stem matching (Part-of-Speech variants).
 * Matches word-form transformations like locate/location, dedicate/dedicated, create/creative.
 */
const POS_DERIVATIONAL_SUFFIXES = new Set([
  'tion', 'sion', 'ion', 'ation', 'ition', 'ution', 'ication',
  'ment', 'ness', 'ity', 'ety', 'ing', 'ed', 'er', 'or',
  'ly', 'ful', 'iful', 'y', 'able', 'ible', 'ive', 'al',
  'ous', 'ious', 'ize', 'ise', 'ate', 'est', 's', 'es',
  'ance', 'ence', 'ant', 'ent', 'ic', 'ical', 'less', 'ss',
  't', 'ce', 'se', 'd', 'e'
]);

/**
 * Irregular morphological word families sharing common conceptual roots.
 */
const IRREGULAR_WORD_FAMILIES = [
  ['succeed', 'success', 'successful', 'successfully'],
  ['choose', 'choice'],
  ['decide', 'decision', 'decisive'],
  ['describe', 'description', 'descriptive'],
  ['conclude', 'conclusion', 'conclusive'],
  ['provide', 'provision'],
  ['apply', 'application', 'applicant'],
  ['know', 'knowledge'],
  ['fly', 'flight'],
  ['die', 'death', 'dead'],
  ['grow', 'growth'],
  ['strong', 'strength'],
  ['long', 'length'],
  ['wide', 'width'],
  ['deep', 'depth'],
  ['high', 'height'],
];

/**
 * Check if two single words share a morphological root / part-of-speech family.
 */
export function isSingleWordFormMatch(sW, tW) {
  if (!sW || !tW || sW === tW) return false;

  for (const fam of IRREGULAR_WORD_FAMILIES) {
    if (fam.includes(sW) && fam.includes(tW)) return true;
  }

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
    const isSuffix = (rest) => rest === '' || POS_DERIVATIONAL_SUFFIXES.has(rest);
    if (isSuffix(sRest) && isSuffix(tRest)) return true;
  }

  return false;
}

/**
 * Check if two answer phrases share morphological word-form stems across their words.
 */
export function isWordFormAnswerMatch(studentText, optText) {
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

/**
 * Curated Acoustic Homophone Pairs for Spoken Evaluation
 * When students pronounce words correctly into a speech-to-text engine,
 * the engine frequently produces phonetic homophones (e.g. "buy" -> "bye" or "by",
 * "wrap" -> "rap", "sea" -> "see", "hear" -> "here").
 * Evaluated ONLY in Spoken / Speech-to-Text modes.
 */
export const HOMOPHONE_MAP = {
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

/**
 * Royal Order of Adjectives Categories (OSASCOMP):
 * 1. Opinion / Quality
 * 2. Size
 * 3. Physical Quality / Texture / State
 * 4. Shape
 * 5. Age
 * 6. Color
 * 7. Origin
 * 8. Material
 * 9. Purpose / Qualifier
 */
export const ADJECTIVE_CATEGORIES = {
  1: {
    name: 'opinion',
    words: new Set([
      'beautiful', 'handsome', 'ugly', 'lovely', 'pretty', 'nice', 'cute', 'attractive',
      'wonderful', 'great', 'excellent', 'fantastic', 'cool', 'good', 'bad', 'awful',
      'terrible', 'horrible', 'dirty', 'clean', 'neat', 'tidy', 'messy', 'delicious',
      'tasty', 'yummy', 'fresh', 'sweet', 'bitter', 'sour', 'spicy', 'rich', 'poor',
      'comfortable', 'uncomfortable', 'cheap', 'expensive', 'precious', 'valuable',
      'simple', 'complex', 'funny', 'boring', 'interesting', 'exciting',
      'strange', 'weird', 'unique', 'perfect', 'normal', 'usual', 'unusual', 'favorite',
      'wild', 'calm', 'smart', 'clever', 'brave', 'strong', 'weak'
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
      'fluffy', 'silky', 'shiny', 'dull', 'bright', 'dark', 'fast', 'slow', 'snowy', 'loud', 'quiet'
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

export function isPluralNoun(noun) {
  const n = String(noun || '').toLowerCase().trim();
  if (IRREGULAR_PLURALS.has(n)) return true;
  return n.endsWith('s') || n.endsWith('es') || n.endsWith('ies');
}

export function classifyAdjective(word) {
  const w = String(word || '').toLowerCase().trim();
  for (const [order, cat] of Object.entries(ADJECTIVE_CATEGORIES)) {
    if (cat.words.has(w)) return { order: Number(order), category: cat.name };
  }
  return null;
}

/**
 * Validate Description Sentence against:
 * [This/That/These/Those] + [is/are] + (a/an) + [3 Adjectives in Royal Order] + [Noun]
 */
export function validateDescriptionSentence(sentence, targetDemonstrative = null) {
  const clean = String(sentence || '').trim().replace(/[.,!?;:]+$/, '').toLowerCase();
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length < 5) {
    return { valid: false, error: 'Sentence too short. Formula: [This/That/These/Those] [is/are] (a/an) [3 Adjectives] [Noun]' };
  }

  // 1. Demonstrative
  const demo = tokens[0];
  if (!['this', 'that', 'these', 'those'].includes(demo)) {
    return { valid: false, error: 'Must begin with a demonstrative pronoun (This, That, These, or Those).' };
  }

  if (targetDemonstrative && demo !== targetDemonstrative.toLowerCase().trim()) {
    return { valid: false, error: `This item requires demonstrative "${targetDemonstrative.toUpperCase()}" (you used "${demo}").` };
  }

  const isSingular = (demo === 'this' || demo === 'that');

  // 2. To-Be
  const tobe = tokens[1];
  if (isSingular && tobe !== 'is') {
    return { valid: false, error: `Singular demonstrative (${demo.toUpperCase()}) requires "is" (not "${tobe}").` };
  }
  if (!isSingular && tobe !== 'are') {
    return { valid: false, error: `Plural demonstrative (${demo.toUpperCase()}) requires "are" (not "${tobe}").` };
  }

  let idx = 2;
  // 3. Article (a/an) for singular
  if (isSingular) {
    if (tokens[idx] === 'a' || tokens[idx] === 'an') {
      idx++;
    }
  }

  // Remaining tokens: adjectives + noun
  const remaining = tokens.slice(idx);
  if (remaining.length < 4) {
    return { valid: false, error: 'Must include exactly 3 adjectives and 1 noun.' };
  }

  const noun = remaining[remaining.length - 1];
  const adjTokens = remaining.slice(0, remaining.length - 1);

  if (adjTokens.length !== 3) {
    return { valid: false, error: `Must include exactly 3 adjectives. Detected ${adjTokens.length}: "${adjTokens.join(', ')}".` };
  }

  // Check noun plurality agreement
  const nounPlural = isPluralNoun(noun);
  if (isSingular && nounPlural) {
    return { valid: false, error: `Noun "${noun}" is plural, which conflicts with "${demo} is". Use a singular noun.` };
  }
  if (!isSingular && !nounPlural) {
    return { valid: false, error: `Noun "${noun}" is singular, which conflicts with "${demo} are". Use a plural noun (add -s/-es).` };
  }

  const classified = [];
  for (const adj of adjTokens) {
    const c = classifyAdjective(adj);
    if (!c) {
      return { valid: false, error: `Adjective "${adj}" is not recognized in standard dictionary. Use common adjectives (opinion, size, age, shape, color, origin, material).` };
    }
    classified.push({ word: adj, ...c });
  }

  // Check strict increasing order
  for (let i = 0; i < classified.length - 1; i++) {
    if (classified[i].order >= classified[i + 1].order) {
      return {
        valid: false,
        error: `Adjective order violation: "${classified[i].word}" (${classified[i].category}) cannot precede "${classified[i + 1].word}" (${classified[i + 1].category}). Royal Order: Opinion → Size → Physical → Shape → Age → Color → Origin → Material → Purpose.`
      };
    }
  }

  return {
    valid: true,
    demonstrative: demo,
    tobe,
    adjectives: classified,
    noun,
    formatted: demo.charAt(0).toUpperCase() + demo.slice(1) + ' ' + tobe + ' ' + (isSingular ? (tokens[2] === 'an' ? 'an ' : 'a ') : '') + adjTokens.join(' ') + ' ' + noun
  };
}

/**
 * Check if two answer strings match either directly or via acoustic homophones (per word).
 */
export function isAcousticHomophoneMatch(studentText, targetText) {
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

const UK_TO_US_EXACT_MAP = {
  aeroplane: 'airplane', ageing: 'aging', acknowledgement: 'acknowledgment',
  aluminium: 'aluminum', analogue: 'analog', analyse: 'analyze', analysed: 'analyzed', analyses: 'analyzes', analysing: 'analyzing',
  apologise: 'apologize', apologised: 'apologized', apologises: 'apologizes', apologising: 'apologizing',
  behaviour: 'behavior', behaviours: 'behaviors', behavioural: 'behavioral',
  calibre: 'caliber', cancelled: 'canceled', cancelling: 'canceling',
  catalogue: 'catalog', catalogues: 'catalogs',
  centre: 'center', centres: 'centers', centred: 'centered', centring: 'centering',
  cheque: 'check', cheques: 'checks', colour: 'color', colours: 'colors', coloured: 'colored', colouring: 'coloring', colourful: 'colorful',
  cosy: 'cozy', counsellor: 'counselor', counsellors: 'counselors',
  defence: 'defense', defences: 'defenses', dialogue: 'dialog', dialogues: 'dialogs',
  doughnut: 'donut', doughnuts: 'donuts', draught: 'draft', draughts: 'drafts',
  encyclopaedia: 'encyclopedia', enrol: 'enroll', enrolled: 'enrolled', enrolling: 'enrolling',
  favour: 'favor', favours: 'favors', favoured: 'favored', favouring: 'favoring', favourite: 'favorite', favourites: 'favorites',
  fibre: 'fiber', fibres: 'fibers', flavour: 'flavor', flavours: 'flavors', flavoured: 'flavored', flavouring: 'flavoring',
  fulfil: 'fulfill', fulfilled: 'fulfilled', fulfilling: 'fulfilling',
  grey: 'gray', harbour: 'harbor', harbours: 'harbors',
  honour: 'honor', honours: 'honors', honoured: 'honored', honouring: 'honoring', honourable: 'honorable',
  humour: 'humor', humours: 'humors', humorous: 'humorous',
  instalment: 'installment', instalments: 'installments',
  jewellery: 'jewelry', judgement: 'judgment', judgements: 'judgments',
  kerb: 'curb', labelled: 'labeled', labelling: 'labeling',
  labour: 'labor', labours: 'labors', laboured: 'labored', labouring: 'laboring',
  licence: 'license', licences: 'licenses',
  litre: 'liter', litres: 'liters', lustre: 'luster',
  manoeuvre: 'maneuver', manoeuvres: 'maneuvers',
  marvelled: 'marveled', marvelling: 'marveling', marvellous: 'marvelous',
  meagre: 'meager', metre: 'meter', metres: 'meters',
  modelled: 'modeled', modelling: 'modeling', monologue: 'monolog', monologues: 'monologs',
  moustache: 'mustache', moustaches: 'mustaches',
  neighbour: 'neighbor', neighbours: 'neighbors', neighbourhood: 'neighborhood', neighbouring: 'neighboring',
  odour: 'odor', odours: 'odors', offence: 'offense', offences: 'offenses',
  organise: 'organize', organised: 'organized', organises: 'organizes', organising: 'organizing',
  parlour: 'parlor', parlours: 'parlors',
  plough: 'plow', ploughed: 'plowed', ploughing: 'plowing',
  practise: 'practice', practised: 'practiced', practises: 'practices', practising: 'practicing',
  pretence: 'pretense', programme: 'program', programmes: 'programs',
  prologue: 'prolog', prologues: 'prologs', pyjamas: 'pajamas',
  realise: 'realize', realised: 'realized', realises: 'realizes', realising: 'realizing',
  recognise: 'recognize', recognised: 'recognized', recognises: 'recognizes', recognising: 'recognizing',
  rumour: 'rumor', rumours: 'rumors', rumoured: 'rumored',
  savour: 'savor', savoured: 'savored', savouring: 'savoring', savoury: 'savory',
  skilful: 'skillful', sombre: 'somber', spectre: 'specter',
  splendour: 'splendor', storey: 'story', storeys: 'stories',
  theatre: 'theater', theatres: 'theaters',
  travelled: 'traveled', traveller: 'traveler', travellers: 'travelers', travelling: 'traveling',
  tyre: 'tire', tyres: 'tires',
  vapour: 'vapor', vapours: 'vapors', vigour: 'vigor', vigorous: 'vigorous',
  wilful: 'willful'
};

const NON_UK_IZE_WORDS = new Set([
  'advise', 'advised', 'advises', 'arise', 'arises', 'chastise', 'chastised',
  'comprise', 'comprised', 'comprises', 'compromise', 'compromised', 'compromises',
  'cruise', 'cruised', 'cruises', 'despise', 'despised', 'despises',
  'devise', 'devised', 'devises', 'disguise', 'disguised', 'disguises',
  'enterprise', 'enterprises', 'exercise', 'exercised', 'exercises',
  'expertise', 'franchise', 'franchises', 'improvise', 'improvised', 'improvises',
  'incise', 'merchandise', 'paradise', 'premise', 'premises',
  'promise', 'promised', 'promises', 'revise', 'revised', 'revises',
  'rise', 'rises', 'supervise', 'supervised', 'supervises',
  'surprise', 'surprised', 'surprises', 'televise', 'televised', 'televises', 'wise'
]);

const NON_UK_OUR_WORDS = new Set([
  'hour', 'hours', 'four', 'fours', 'pour', 'pours', 'poured', 'pouring',
  'sour', 'sours', 'tour', 'tours', 'toured', 'touring', 'tourist',
  'your', 'yours', 'flour', 'flours', 'devour', 'devours', 'scour', 'scours', 'velour'
]);

export function normalizeUsUkSpelling(text = '') {
  return String(text || '').toLowerCase().split(/\s+/).filter(Boolean).map((w) => {
    if (UK_TO_US_EXACT_MAP[w]) return UK_TO_US_EXACT_MAP[w];
    if (!NON_UK_OUR_WORDS.has(w) && /^[a-z]{3,}our(s|ed|ing|ite|ful|less)?$/.test(w)) {
      return w.replace(/our(s|ed|ing|ite|ful|less)?$/, 'or$1');
    }
    if (!NON_UK_IZE_WORDS.has(w) && /^[a-z]{4,}ise(s|d)?$/.test(w)) {
      return w.replace(/ise(s|d)?$/, 'ize$1');
    }
    if (/^[a-z]{4,}yse(s|d)?$/.test(w)) {
      return w.replace(/yse(s|d)?$/, 'yze$1');
    }
    return w;
  }).join(' ');
}

/**
 * Single Authoritative Answer Evaluation (Written, Speech, Dropdown, Multiple Choice)
 * Evaluates student answer against raw correct answer snapshot.
 *
 * @param {string} studentAnswer
 * @param {string|string[]} rawCorrectAnswer
 * @param {string} answerType ('written' | 'speech_to_text' | 'spoken' | 'dropdown' | 'multiple_choice')
 * @returns {{ result: 'correct'|'minor_spelling_error'|'minor_word_form_error'|'incorrect', score: number, matchedAnswer: string }}
 */
export function evaluateAnswer(studentAnswer, rawCorrectAnswer, answerType = 'written', questionMeta = {}) {
  // Storytelling Monologue Module (m6): Evaluates relevance, grammar, and vocabulary
  if (answerType === 'monologue') {
    const mRes = evaluateMonologueAnswer(studentAnswer, {
      ...questionMeta,
      expected_keywords: Array.isArray(rawCorrectAnswer)
        ? rawCorrectAnswer
        : (questionMeta?.expected_keywords || [])
    });
    return {
      result: mRes.result,
      score: mRes.score,
      is_correct: mRes.is_correct,
      matchedAnswer: mRes.feedback,
      similarity_score: mRes.score,
      feedback: mRes.feedback,
      pillars: {
        relevance: mRes.relevanceScore,
        grammar: mRes.grammarScore,
        vocabulary: mRes.vocabScore
      },
      wordCount: mRes.wordCount
    };
  }

  // Description Module (m1 / Point & Speak): Evaluates Demonstrative + To-Be + 3 Adjectives in Royal Order + Noun
  if (answerType === 'description') {
    const rawStr = Array.isArray(rawCorrectAnswer) ? (rawCorrectAnswer[0] || '') : String(rawCorrectAnswer || '');
    let targetDemo = null;
    const cleanRaw = rawStr.toLowerCase().trim();
    if (['this', 'that', 'these', 'those'].includes(cleanRaw)) {
      targetDemo = cleanRaw;
    } else {
      const matchDemo = cleanRaw.match(/\b(this|that|these|those)\b/);
      if (matchDemo) targetDemo = matchDemo[1];
    }

    const vRes = validateDescriptionSentence(studentAnswer, targetDemo);
    if (vRes.valid) {
      return {
        result: 'correct',
        score: 1.0,
        is_correct: true,
        matchedAnswer: vRes.formatted,
        similarity_score: 1.0,
        feedback: 'Valid grammatical order'
      };
    } else {
      return {
        result: 'incorrect',
        score: 0.0,
        is_correct: false,
        matchedAnswer: targetDemo ? `${targetDemo.toUpperCase()} + 3 Adjectives + Noun` : '',
        similarity_score: 0.0,
        error: vRes.error
      };
    }
  }

  const normStudent = cleanPunctuationAndSymbols(studentAnswer);
  const compactStudent = stripAllPunctuationAndSpaces(studentAnswer);
  const possibleAnswers = parseCorrectAnswers(rawCorrectAnswer);

  if (possibleAnswers.length === 0) {
    return {
      result: normStudent ? 'correct' : 'incorrect',
      score: normStudent ? 1.0 : 0.0,
      matchedAnswer: '',
    };
  }

  if (!normStudent && !compactStudent) {
    return { result: 'incorrect', score: 0.0, matchedAnswer: possibleAnswers[0] };
  }

  const isSpeech = answerType === 'speech_to_text' || answerType === 'spoken';
  let bestResult = { result: 'incorrect', score: 0.0, matchedAnswer: possibleAnswers[0] };

  for (const opt of possibleAnswers) {
    const normOpt = cleanPunctuationAndSymbols(opt);
    const compactOpt = stripAllPunctuationAndSpaces(opt);
    if (!normOpt && !compactOpt) continue;

    // 1. Direct Match with Punctuation & Spacing Normalization
    if (normStudent === normOpt || compactStudent === compactOpt) {
      return { result: 'correct', score: 1.0, matchedAnswer: opt };
    }

    // 1a. US <-> UK Spelling Auto-Equivalence (e.g., color <-> colour, center <-> centre)
    if (normalizeUsUkSpelling(normStudent) === normalizeUsUkSpelling(normOpt)) {
      return { result: 'correct', score: 1.0, matchedAnswer: opt, is_us_uk_variant: true };
    }

    // 1b. Acoustic Homophone Engine (Spoken / Speech-to-Text Mode Only)
    // When students speak, STT engines frequently transcribe phonetic homophones
    // (e.g. "buy" -> "bye" / "by", "wrap" -> "rap", "sea" -> "see", "hear" -> "here").
    // Under Spoken mode, this is awarded 1.0 pt (correct) because pronunciation was valid.
    if (isSpeech && isAcousticHomophoneMatch(normStudent, normOpt)) {
      return { result: 'correct', score: 1.0, matchedAnswer: opt, is_homophone: true };
    }

    // 2. Word Form / Part-of-Speech Matching (Morphological Stem Matching)
    // Awards 0.5 pt partial credit when beginner student demonstrates knowledge of the
    // root word family but produces an intentional grammatical variation (e.g. "success"
    // vs "succeed", "dedicate" vs "dedicated", "location" vs "locate").
    // Evaluated before acoustic typo leniency to distinguish morphological errors from
    // acoustic microphone noise. Applies across BOTH spoken and written modalities.
    const isWordForm = isWordFormAnswerMatch(normStudent, normOpt);
    if (isWordForm) {
      if (bestResult.score < 0.5) {
        bestResult = { result: 'minor_word_form_error', score: 0.5, matchedAnswer: opt };
      }
      continue; // do not treat intentional grammatical word form variations as acoustic typos
    }

    // 3. Edit distance (Damerau-Levenshtein)
    const distNorm = damerauLevenshtein(normStudent, normOpt);
    const distCompact = damerauLevenshtein(compactStudent, compactOpt);
    const dist = Math.min(distNorm, distCompact);
    const minLen = Math.min(normStudent.length, normOpt.length);

    const isWithin2Letters =
      (minLen >= 4 && dist <= 2) ||
      (minLen === 3 && dist <= 1) ||
      (minLen > 0 && dist <= 1 && distNorm <= 1);

    if (isWithin2Letters) {
      if (isSpeech) {
        // FOR SPEECH: Full leeway of 1 or 2 letters & undetected punctuation is treated as CORRECT (1.0 pt)
        return { result: 'correct', score: 1.0, matchedAnswer: opt };
      } else {
        // FOR WRITTEN: standard minor spelling error (0.5 pt)
        if (bestResult.score < 0.5) {
          bestResult = { result: 'minor_spelling_error', score: 0.5, matchedAnswer: opt };
        }
      }
    }

    // 4. Function-Word + Plural-S Tolerance (spoken only, multi-word idioms/phrases)
    // Covers STT dropping/inserting unstressed articles, prepositions, conjunctions,
    // and minor plural-s mismatches across multiple content words.
    // e.g. "cost an arm and leg" vs "cost an arm and a leg"        (function word)
    //      "back to drawing board" vs "back to the drawing board"   (function word)
    //      "cats dogs and birds"  vs "cat dog and bird"             (plural-s on 3 words, LD=3)
    //      "differences and similarities" vs "difference and similarity" (plural-s)
    // Only applied when the target is 4+ words to avoid false positives on short answers.
    if (isSpeech) {
      const FW_RE = /\b(a|an|the|to|in|on|of|at|for|from|with|by|as|up|out|off|over|into|onto|upon|and|or|but|so|yet|nor|both|just|very|too)\b/g;
      const optWordCount = normOpt.split(/\s+/).length;

      if (optWordCount >= 4) {
        // Strip function words first
        const contentStudent = normStudent.replace(FW_RE, ' ').replace(/\s+/g, ' ').trim();
        const contentOpt    = normOpt.replace(FW_RE, ' ').replace(/\s+/g, ' ').trim();

        // S-stem: strip trailing -s / -es / -ies from words ≥4 chars (safe — avoids "bus"→"bu")
        // "ies" → "y" (e.g. similarities→similarity), "es" → "" (e.g. boxes→box), "s" → "" (e.g. cats→cat)
        const sstem = (str) =>
          str.split(/\s+/).map(w =>
            w.length >= 4
              ? w.endsWith('ies') ? w.slice(0, -3) + 'y'
              : w.endsWith('es')  ? w.slice(0, -2)
              : w.endsWith('s')   ? w.slice(0, -1)
              : w
              : w
          ).join(' ');

        const stemStudent = sstem(contentStudent);
        const stemOpt     = sstem(contentOpt);

        if (contentStudent && contentOpt) {
          // Pass A — exact content-word match (function words stripped only)
          if (contentStudent === contentOpt) {
            return { result: 'correct', score: 1.0, matchedAnswer: opt };
          }
          // Pass B — exact stem match (function words + plural-s stripped)
          if (stemStudent === stemOpt) {
            return { result: 'correct', score: 1.0, matchedAnswer: opt };
          }
          // Pass C — near-miss on stems (≤2 LD) → correct (speech leniency)
          const stemDist   = damerauLevenshtein(stemStudent, stemOpt);
          const stemMinLen = Math.min(stemStudent.length, stemOpt.length);
          if (stemDist <= 2 && stemMinLen >= 4) {
            return { result: 'correct', score: 1.0, matchedAnswer: opt };
          }
        }
      }
    }
  }

  return bestResult;
}

/**
 * Centralized Percentage Calculation
 */
export function calculatePercentage(score, totalPoints) {
  const tot = Number(totalPoints) || 0;
  const sc = Number(score) || 0;
  if (tot <= 0) return 0;
  const pct = (sc / tot) * 100;
  return Math.round(pct * 100) / 100;
}

/**
 * Authoritative Passing Score Engine (Phase 9)
 * percentage >= configuredPassingPercentage
 */
export function isPassing(percentage, passingThreshold = 60) {
  const pct = Number(percentage) || 0;
  const threshold = Number(passingThreshold) || 60;
  return pct >= threshold;
}

/**
 * Centralized Dynamic 5-Color Pass-Anchored Grading SSOT
 * Evaluates any score (raw points or 0–100%) relative to passThreshold & maxScore:
 * - Below passThreshold: split into 2 equal bands -> Red (E / LESS) and Orange (D / ENOUGH)
 * - At or above passThreshold: split [passThreshold, maxScore] into 3 equal bands ->
 *   Yellow (C / GOOD - Passing Standard), Lime (B / VERY GOOD), Green (A or ★ / EXCELLENT)
 * - If passThreshold === null (e.g. diagnostic Pre-Test): returns neutral color without fail highlight.
 *
 * @param {number|string} score
 * @param {number|null} [passThreshold=60]
 * @param {number} [maxScore=100]
 * @returns {{ tierIndex: number, grade: string, predicate: string, color: string, isPassing: boolean|null }}
 */
export function resolveDynamicTier(score, passThreshold = 60, maxScore = 100) {
  if (passThreshold === null) {
    const valid = score !== null && score !== undefined && score !== '' && !isNaN(Number(score));
    return {
      tierIndex: -1,
      grade: '—',
      predicate: 'DIAGNOSTIC',
      color: valid ? 'var(--admin-text-main, #f8fafc)' : '#94a3b8',
      isPassing: null
    };
  }
  if (score === null || score === undefined || score === '') {
    return { tierIndex: -1, grade: '—', predicate: 'START', color: '#94a3b8', isPassing: false };
  }
  const s = Number(score);
  const max = Number(maxScore) > 0 ? Number(maxScore) : 100;
  const pass = (passThreshold !== undefined && !isNaN(Number(passThreshold))) ? Math.max(0, Number(passThreshold)) : 60;
  if (isNaN(s) || s < 0) {
    return { tierIndex: -1, grade: '—', predicate: 'START', color: '#94a3b8', isPassing: false };
  }

  if (s < pass) {
    const half = pass / 2;
    if (s < half - 1e-6) {
      return { tierIndex: 0, grade: 'E', predicate: 'LESS', color: TOPSCORE_COLORS.E, isPassing: false };
    }
    return { tierIndex: 1, grade: 'D', predicate: 'ENOUGH', color: TOPSCORE_COLORS.D, isPassing: false };
  }

  if (s >= max) {
    return { tierIndex: 4, grade: '★', predicate: 'EXCELLENT', color: TOPSCORE_COLORS.A, isPassing: true };
  }

  const span = Math.max(1e-9, max - pass);
  const third1 = pass + span / 3;
  const third2 = pass + (span * 2) / 3;

  if (s < third1 - 1e-6) {
    return { tierIndex: 2, grade: 'C', predicate: 'GOOD', color: TOPSCORE_COLORS.C, isPassing: true };
  }
  if (s < third2 - 1e-6) {
    return { tierIndex: 3, grade: 'B', predicate: 'VERY GOOD', color: TOPSCORE_COLORS.B, isPassing: true };
  }
  return { tierIndex: 4, grade: 'A', predicate: 'EXCELLENT', color: TOPSCORE_COLORS.A, isPassing: true };
}

/**
 * Dynamic 5-Color Pass-Anchored Color Resolver
 *
 * @param {number|string} score
 * @param {number|null} [passThreshold=60]
 * @param {number} [maxScore=100]
 * @returns {string}
 */
function resolveActiveInstitution(institutionOverride = null) {
  if (institutionOverride) return String(institutionOverride).trim().toUpperCase();
  try {
    if (typeof document !== 'undefined') {
      const inst = document.documentElement?.getAttribute('data-institution')
        || document.body?.getAttribute('data-institution');
      if (inst) return String(inst).trim().toUpperCase();
    }
  } catch (_) {}
  return 'TOP';
}

function isLightThemeActive() {
  try {
    if (typeof document !== 'undefined') {
      return document.documentElement?.getAttribute('data-theme') === 'light'
        || document.body?.getAttribute('data-theme') === 'light'
        || document.body?.classList?.contains('theme-light');
    }
  } catch (_) {}
  return false;
}

export function resolveInstitutionGradeHex(gradeSymbol, fallbackHex, institutionOverride = null) {
  const inst = resolveActiveInstitution(institutionOverride);
  const g = String(gradeSymbol || '').trim().toUpperCase();
  const isLight = isLightThemeActive();
  if (isLight) {
    if (inst === 'CEC') {
      if (g === '★' || g === 'S' || g === 'A') return '#0369a1'; // Butterfly Pea
      if (g === 'B') return '#0d9488'; // Mint Tea
    } else {
      if (g === '★' || g === 'S' || g === 'A') return '#15803d'; // Jade Tea
      if (g === 'B') return '#65a30d'; // Matcha
    }
    if (g === 'C' || g === 'R' || g === 'REMEDIAL') return '#b58900'; // Honey
    if (g === 'D') return '#ea580c'; // Thai Tea
    if (g === 'E' || g === 'F' || g === 'FORGIVEN') return '#b91c2e'; // Red Wine
    return fallbackHex;
  }
  if (inst === 'CEC') {
    if (g === '★' || g === 'S' || g === 'A') return '#38bdf8';
    if (g === 'B') return '#2dd4bf';
  }
  return fallbackHex;
}

export function getDynamicScoreColor(score, passThreshold = 60, maxScore = 100, options = {}) {
  const tier = resolveDynamicTier(score, passThreshold, maxScore);
  return resolveInstitutionGradeHex(tier.grade, tier.color, options?.institution);
}

/**
 * Centralized Authoritative Grade Engine (Dynamic 5-Tier SSOT)
 * Red (E / LESS) | Orange (D / ENOUGH) | Yellow (C / GOOD - Passing) | Lime (B / VERY GOOD) | Green (A & ★ / EXCELLENT)
 */
export function calculateGrade(percentage, options = {}) {
  const isAlumni = Boolean(options?.isAlumni);

  if (isAlumni) return 'X';

  const passThreshold = options?.passThreshold !== undefined ? options.passThreshold : 60;
  const maxScore = options?.maxScore !== undefined ? options.maxScore : 100;
  return resolveDynamicTier(Number(percentage) || 0, passThreshold, maxScore).grade;
}

/**
 * Authoritative Remedial Score & Grade Resolver (SSOT)
 * Applies a flat -20% deduction to all remedial exam attempts, floored at 0%.
 * Grade and color strictly follow the dynamic 5-tier scale without 'R' override.
 */
export function applyRemedialPenalty(rawPercentage, isRemedial = false, options = {}) {
  const raw = Math.min(100, Math.max(0, Number(rawPercentage) || 0));
  const passThreshold = options?.passThreshold !== undefined ? options.passThreshold : 60;
  const finalPct = isRemedial ? Math.max(0, Math.round((raw - 20) * 100) / 100) : raw;
  const grade = calculateGrade(finalPct, { passThreshold });
  const isPassed = finalPct >= (Number(passThreshold) || 60);
  return { rawPct: raw, finalPct, grade, isPassed };
}

/**
 * Authoritative Student Overall Score & Grade (AGENTS.md §2.8 & §2.10)
 * Evaluates strictly across taken/unlocked tests.
 * Unopened/locked tests do NOT penalize or drag down student score.
 *
 * Formula: average_score = sum(best_percentage_on_taken) / count(taken_tests)
 * Grade: getGrade(average_score)
 *
 * @param {Array<number>} takenPercentages Array of best percentages on completed/taken tests
 * @returns {{ averageScore: number, grade: string, count: number }}
 */
export function calculateOverallStudentScore(takenPercentages = []) {
  if (!Array.isArray(takenPercentages) || takenPercentages.length === 0) {
    return { averageScore: 0, grade: '—', count: 0 };
  }
  const validPcts = takenPercentages.map((p) => Number(p) || 0);
  const sum = validPcts.reduce((acc, curr) => acc + curr, 0);
  const averageScore = Math.round(sum / validPcts.length);
  const grade = calculateGrade(averageScore);
  return { averageScore, grade, count: validPcts.length };
}

export const TEST_FORM_PRIORITY = Object.freeze({
  PRETEST: 1,
  DRILL: 2,
  TASK: 3,
  QUIZ: 4,
  EXAM: 5
});

/**
 * Authoritative Helper to identify Vocabulary Pre-Tests (Priority 1: no repetition, no prerequisites, 1 attempt max, excluded from SCORE).
 */
export function isPretest(test) {
  if (!test) return false;
  const t = String(test.test_type || test.type || '').toLowerCase();
  const sub = String(test.test_subtype || '').toUpperCase();
  const cat = String(test.category || test.payload?.tier || '').toUpperCase();
  const shell = String(test.shell_code || test.payload?.shell_code || '').toUpperCase();
  return t === 'pretest' || cat === 'PRETEST' || sub === 'VOCAB_PRETEST' || sub === 'PHRASE_PRETEST' || shell.startsWith('PRETEST-');
}

/**
 * Authoritative Helper to identify Vocabulary Standalone Quizzes (Priority 4: no repetition, no prerequisites, retakes allowed, included in SCORE).
 */
export function isVocabQuiz(test) {
  if (!test || isPretest(test)) return false;
  const sub = String(test.test_subtype || '').toUpperCase();
  const tier = String(test.payload?.tier || '').toUpperCase();
  const shell = String(test.shell_code || test.payload?.shell_code || '').toUpperCase();
  return tier === 'QUIZ' || sub === 'VOCAB_QUIZ_TEST' || shell.startsWith('QUIZ-');
}

/**
 * Authoritative Helper to identify Repetitive Drills (Priority 2: e.g. Vocabulary Drills, regardless of 1x1..7x7 target).
 */
export function isDrill(test) {
  if (!test || isPretest(test) || isVocabQuiz(test)) return false;
  const t = String(test.test_type || test.type || '').toLowerCase();
  const c = String(test.category || test.payload?.tier || test.payload?.category || '').toUpperCase();
  if (t === 'exam' || c === 'EXAM') return false;
  if (t === 'drill' || c === 'DRILL') return true;
  if (t === 'task') return false;
  const sub = String(test.test_subtype || '').toUpperCase();
  const shell = String(test.shell_code || test.payload?.shell_code || '').toUpperCase();
  const title = String(test.title || test.name || '').toLowerCase();
  return (
    sub === 'VOCAB_TASK' ||
    sub === 'UNIFIED_TASK' ||
    sub === 'PHRASE_TASK' ||
    shell.includes('-VCB-') ||
    shell.includes('-VOCAB-') ||
    title.includes('vocab') ||
    isVocabularyClass(test.classes || test)
  );
}

/**
 * Authoritative Helper to identify Non-Repetition Tasks (Priority 3: e.g. Storytelling 10-question task).
 */
export function isTask(test) {
  if (!test || isPretest(test) || isVocabQuiz(test) || isDrill(test)) return false;
  const t = String(test.test_type || test.type || '').toLowerCase();
  const c = String(test.category || test.payload?.tier || test.payload?.category || '').toUpperCase();
  if (t === 'exam' || c === 'EXAM') return false;
  return true;
}

/**
 * Resolve the official 5-form test classification and priority (PRETEST -> DRILL -> TASK -> QUIZ -> EXAM).
 */
export function resolveTestForm(test) {
  if (isPretest(test)) return { form: 'PRETEST', label: 'Pretest', priority: TEST_FORM_PRIORITY.PRETEST };
  if (isVocabQuiz(test)) return { form: 'QUIZ', label: 'Quiz', priority: TEST_FORM_PRIORITY.QUIZ };
  if (isExam(test)) return { form: 'EXAM', label: 'Exam', priority: TEST_FORM_PRIORITY.EXAM };
  if (isDrill(test)) return { form: 'DRILL', label: 'Drill', priority: TEST_FORM_PRIORITY.DRILL };
  return { form: 'TASK', label: 'Task', priority: TEST_FORM_PRIORITY.TASK };
}

/**
 * Authoritative Helper to identify tests that operate WITHOUT repetition mastery or prerequisite gating
 * (Vocabulary Quiz, Vocabulary Pre-Test, Non-Repetition Tasks like Storytelling, and Placement/Try-Out).
 */
export function isNoRepetitionTest(test) {
  if (!test) return false;
  return Boolean(
    test.payload?.no_repetition === true ||
    test.payload?.no_prerequisites === true ||
    test.payload?.is_standalone_tryout === true ||
    isPretest(test) ||
    isVocabQuiz(test) ||
    isTask(test) ||
    String(test.category || test.payload?.tier || '').toUpperCase() === 'TRYOUT' ||
    String(test.shell_code || test.payload?.shell_code || '').toUpperCase().startsWith('TRYOUT-')
  );
}

/**
 * Authoritative Helper to accurately identify milestone exams vs drills/tasks.
 * Canonical nomenclature: isExam (replaces legacy isWeeklyExam).
 * Used for exam-only points, academic score, and grade isolation across Admin Class Hub and Student Dashboard.
 */
export function isExam(test) {
  if (!test) return false;
  if (isPretest(test)) return false;
  if (isVocabQuiz(test)) return true;
  const t = String(test.test_type || test.type || '').toLowerCase();
  if (t === 'exam') return true;
  if (t === 'quiz' || t === 'drill' || t === 'task') return false;
  const c = String(
    test.category || test.payload?.tier || test.payload?.category || ''
  ).toUpperCase();
  if (c === 'EXAM') return true;
  if (c === 'QUIZ' || c === 'TASK' || c === 'DRILL' || c === 'PRETEST') return false;
  const shell = String(test.shell_code || test.payload?.shell_code || '').toUpperCase();
  if (shell.endsWith('-EXAM') || shell.includes('-EXAM-')) return true;
  if (shell.endsWith('-QUIZ') || shell.includes('-QUIZ-')) return false;
  if (shell.endsWith('-TEST') || shell.includes('-TEST-')) return true;
  if (shell.endsWith('-TASK') || shell.includes('-TASK-') || shell.endsWith('-DRILL') || shell.includes('-DRILL-')) return false;
  return false;
}

export const isWeeklyExam = isExam; // Backward compatibility alias

/**
 * TOPSCORE SINGLE AUTHORITATIVE COLOR MASTER VAULT
 * Strictly 1 unified palette for all grades, scores, points, and answer evaluations.
 * No hardcoded hex codes may exist outside of this definition.
 */
export const TOPSCORE_COLORS = {
  // 1. Grade & Score Tiers (Nilai Ujian & Persentase)
  STAR: '#22c55e', // 100% Star ★ uses Modern Editorial Green in Dark Mode (Light Mode: #15803d Kiwi)
  STAR_8HEX: '#22c55eff', // 8-digit hex alias with alpha
  LEGEND_GIMMICK: '#a855f7', // Vibrant Purple exclusively for 100% celebration gimmick on Result Page
  LEGEND_GIMMICK_RGB: '168, 85, 247',
  A: '#22c55e', // Top 1/3 above pass (Default 87–99% | Modern Editorial Green - Excellent)
  A_8HEX: '#22c55eff', // 8-digit hex alias with alpha
  B: '#6ce615', // Middle 1/3 above pass (Default 74–86% | Exact HSL Midpoint A<->C - Very Good)
  C: '#facc15', // First 1/3 above pass (Default 60–73% | Modern Editorial Yellow - Good / Passing Standard)
  D: '#f47c2d', // Upper 1/2 below pass (Default 30–59% | Exact HSL Midpoint C<->E - Enough)
  E: '#ef4444', // Lower 1/2 below pass (Default 0–29% | Modern Editorial Red - Less)
  REMEDIAL: '#facc15', // Remedial Exam Grade R (identical to Grade C)
  FORGIVEN: '#ef4444', // Admin-Forgiven Prerequisite Override Grade F (identical to Grade E)
  X: '#a855f7', // Special Grade X for Alumni (Purple)
  PURPLE: '#a855f7',
  NEUTRAL: '#94a3b8', // Neutral Slate Gray for Cold Start / START / Placeholder
  NEUTRAL_RGB: '148, 163, 184',

  // 2. RGB Equivalents for Opacities, Shadows, & Glows
  STAR_RGB: '34, 197, 94',
  A_RGB: '34, 197, 94',
  B_RGB: '108, 230, 21',
  C_RGB: '250, 204, 21',
  D_RGB: '244, 124, 45',
  E_RGB: '239, 68, 68',
  REMEDIAL_RGB: '250, 204, 21',
  FORGIVEN_RGB: '239, 68, 68',
  X_RGB: '168, 85, 247',
  PURPLE_RGB: '168, 85, 247',

  // 3. Question Answer Evaluation Status (Result Page)
  CORRECT: '#22c55e', // Full point (1.0 pt)  -> Grade A
  PARTIAL: '#facc15', // Half point (0.5 pt)  -> Grade C
  INCORRECT: '#ef4444', // Zero point (0.0 pt)  -> Grade E

  // 4. Grade Badge Text Contrast
  TEXT_STAR: '#0F172A', // Deep dark slate star symbol on ★ badge (Universal Dark Standard)
  TEXT_DARK: '#0F172A', // Deep dark slate letters for A, B, C, D, E badges
};

/**
 * 4-Pillar Progression & ABCD System Colors (SSOT Rule 2.10.1: Pink -> Orange -> Lime -> Cyan)
 * A: Electric Pink (#ef4444 - Independent SSOT token source, decoupled from Grade Star)
 * B: Dark Orange (Grade D, #f47c2d)
 * C: Grade B / Editorial Lime (`TOPSCORE_COLORS.B`)
 * D: Tactical Cyan / Blue (#38bdf8)
 */
export const TOPSCORE_QUAD_COLORS = {
  A: '#ef4444',
  B: TOPSCORE_COLORS.D, // #f47c2d (Dark Orange)
  C: TOPSCORE_COLORS.B, // Grade B token (2×2 Institutional SSOT)
  D: '#38bdf8', // Tactical Cyan
  A_RGB: '239, 68, 68',
  B_RGB: TOPSCORE_COLORS.D_RGB,
  C_RGB: TOPSCORE_COLORS.B_RGB,
  D_RGB: '56, 189, 248'
};

/**
 * Authoritative Grade & Score Palette (6 Clean Tiers: ★, A, B, C, D, E)
 */
export const STAR_THEME = {
  symbol: '★',
  label: 'Excellent',
  predicate: 'Excellent',
  officialPredicate: 'Excellent',
  color: TOPSCORE_COLORS.STAR, // Grade A / Star token (2×2 Institutional SSOT)
  dark: '#006400',
  light: TOPSCORE_COLORS.A,
  rgb: TOPSCORE_COLORS.A_RGB,
  glow: 'rgba(34, 197, 94, 0.35)',
  textColor: TOPSCORE_COLORS.TEXT_DARK,
  name: 'Excellent (100%)',
  minScore: 100,
  maxScore: 100,
  sparkle: true,
};

export const GRADE_PALETTE = {
  '★': STAR_THEME,
  S: STAR_THEME, // Backward-compatibility alias for historical records
  A: {
    symbol: 'A',
    label: 'Excellent',
    predicate: 'Excellent',
    color: TOPSCORE_COLORS.A,
    dark: '#006400',
    light: TOPSCORE_COLORS.A,
    rgb: TOPSCORE_COLORS.A_RGB,
    glow: 'rgba(34, 197, 94, 0.35)',
    textColor: TOPSCORE_COLORS.TEXT_DARK,
    name: 'Excellent (87-99%)',
    minScore: 87,
    maxScore: 99,
    sparkle: false,
  },
  B: {
    symbol: 'B',
    label: 'Very Good',
    predicate: 'Very Good',
    color: TOPSCORE_COLORS.B,
    dark: '#5ebd00',
    light: '#d9f99d',
    rgb: TOPSCORE_COLORS.B_RGB,
    glow: 'rgba(108, 230, 21, 0.35)',
    textColor: TOPSCORE_COLORS.TEXT_DARK,
    name: 'Very Good (74-86%)',
    minScore: 74,
    maxScore: 86,
    sparkle: false,
  },
  C: {
    symbol: 'C',
    label: 'Good',
    predicate: 'Good',
    color: TOPSCORE_COLORS.C,
    dark: '#cccc00',
    light: '#ffff99',
    rgb: TOPSCORE_COLORS.C_RGB,
    glow: 'rgba(255, 255, 0, 0.35)',
    textColor: TOPSCORE_COLORS.TEXT_DARK,
    name: 'Good (60-73%)',
    minScore: 60,
    maxScore: 73,
    sparkle: false,
  },
  D: {
    symbol: 'D',
    label: 'Enough',
    predicate: 'Enough',
    color: TOPSCORE_COLORS.D,
    dark: '#cc7000',
    light: '#fed7aa',
    rgb: TOPSCORE_COLORS.D_RGB,
    glow: 'rgba(244, 124, 45, 0.35)',
    textColor: TOPSCORE_COLORS.TEXT_DARK,
    name: 'Enough (30-59%)',
    minScore: 30,
    maxScore: 59,
    sparkle: false,
  },
  E: {
    symbol: 'E',
    label: 'Less',
    predicate: 'Less',
    color: TOPSCORE_COLORS.E,
    dark: '#cc0000',
    light: '#ff9999',
    rgb: TOPSCORE_COLORS.E_RGB,
    glow: 'rgba(255, 0, 0, 0.35)',
    textColor: TOPSCORE_COLORS.TEXT_DARK,
    name: 'Less (<30%)',
    minScore: 0,
    maxScore: 29,
    sparkle: false,
  },
  R: {
    symbol: 'R',
    label: 'Remedial',
    predicate: 'Remedial',
    color: TOPSCORE_COLORS.C, // Grade C / Remedial token (2×2 Institutional SSOT)
    dark: '#cccc00',
    light: '#ffff99',
    rgb: TOPSCORE_COLORS.C_RGB,
    glow: 'rgba(255, 255, 0, 0.35)',
    textColor: TOPSCORE_COLORS.TEXT_DARK,
    name: 'Remedial (60%)',
    minScore: 0,
    maxScore: 60,
    sparkle: false,
  },
  F: {
    symbol: 'F',
    label: 'Forgiven',
    predicate: 'Forgiven',
    color: TOPSCORE_COLORS.E, // Merah seperti Grade E (var(--grade-e))
    dark: '#cc0000',
    light: '#ff9999',
    rgb: TOPSCORE_COLORS.E_RGB,
    glow: 'rgba(255, 0, 0, 0.35)',
    textColor: TOPSCORE_COLORS.TEXT_DARK,
    name: 'Forgiven',
    minScore: 0,
    maxScore: 0,
    sparkle: false,
  },
  X: {
    symbol: 'X',
    label: 'Alumni',
    predicate: 'Alumni',
    color: '#a855f7',
    dark: '#7e22ce',
    light: '#c4b5fd',
    rgb: '139, 92, 246',
    glow: 'rgba(139, 92, 246, 0.4)',
    textColor: '#eeeeee',
    name: 'Alumni',
    minScore: null,
    maxScore: null,
    sparkle: false,
  },
};

/**
 * Authoritative Dual-Tenant Grading Scales SSOT (CEC vs TOP)
 */
export const INSTITUTION_GRADING_SCALES = (() => {
  const unifiedDynamicScale = [
    { symbol: '★', min: 100, max: 100, label: '100%', predicate: 'EXCELLENT', color: TOPSCORE_COLORS.STAR, note: 'Perfect Score (100%)' },
    { symbol: 'A', min: 87, max: 99, label: '87 – 99%', predicate: 'EXCELLENT', color: TOPSCORE_COLORS.A, note: 'Excellent (Top 1/3 Above Pass)' },
    { symbol: 'B', min: 74, max: 86, label: '74 – 86%', predicate: 'VERY GOOD', color: TOPSCORE_COLORS.B, note: 'Very Good (Middle 1/3 Above Pass)' },
    { symbol: 'C', min: 60, max: 73, label: '60 – 73%', predicate: 'GOOD', color: TOPSCORE_COLORS.C, note: 'Good (Passing Standard)' },
    { symbol: 'D', min: 30, max: 59, label: '30 – 59%', predicate: 'ENOUGH', color: TOPSCORE_COLORS.D, note: 'Enough (Upper Half Below Pass)' },
    { symbol: 'E', min: 0, max: 29, label: '0 – 29%', predicate: 'LESS', color: TOPSCORE_COLORS.E, note: 'Less (Lower Half Below Pass)' },
  ];
  return {
    TOP: unifiedDynamicScale,
    CEC: unifiedDynamicScale,
  };
})();

/**
 * Authoritative Canonical Default Color System (SSOT)
 */
export const DEFAULT_COLOR_SYSTEM = Object.freeze({
  // 1. 4-Pillar Architecture (ABCD System & Themes: Grade E, Grade C, Grade A, Purple)
  quadA: '#ef4444', // Pilar A (ADMIN & Theme A) -> Grade E
  quadB: '#facc15', // Pilar B (BOARD & Theme B) -> Grade C
  quadC: '#22c55e', // Pilar C (CLASS & Theme C) -> Grade A
  quadD: '#a855f7', // Pilar D (DATA & Theme D) -> Purple

  // 2. Dual Pairs (Components & Test Types)
  words: '#6ce615', // Words (WRD) -> Lime
  phrases: '#ef4444', // Phrases (PHR) -> Pink
  task: '#6ce615', // Task (Formatif) -> Lime
  exam: '#ef4444', // Exam (Milestone) -> Pink

  // 3. 3-Pillar Evaluations & Semantic Alerts
  correct: '#22c55e', // Correct (1.0 pt) & Status Sukses/Aktif
  partial: '#facc15', // Partial (0.5 pt) & Status Warning/Pending/Remedi
  incorrect: '#ef4444', // Incorrect (0.0 pt) & Status Danger/Hapus/Forgive

  // 4. Action Buttons (Primary CTA & Permanent Danger) - Single Accent SSOT (#38bdf8)
  btnPrimary: '#38bdf8', // Primary Action CTA (Save, Proceed, Submit)
  btnPrimaryText: '#090d16', // High-contrast dark text on #38bdf8 (WCAG AAA 9.8:1)
  btnDanger: '#ef4444',  // Permanent Danger Action (Delete, Purge, Kick)

  // 5. 7-Step Repetition Rainbow Spectrum (Pips 1-7)
  rainbow1: '#ef4444', // Pip 1: Merah
  rainbow2: '#f47c2d', // Pip 2: Jingga
  rainbow3: '#facc15', // Pip 3: Kuning
  rainbow4: '#22c55e', // Pip 4: Hijau
  rainbow5: '#38bdf8', // Pip 5: Biru
  rainbow6: '#7e22ce', // Pip 6: Nila (Indigo)
  rainbow7: '#a855f7', // Pip 7: Ungu Spektrum (Tetap Ungu)

  // 5. Academic Grade Scale (Rapor Siswa)
  gradeStar: '#a855f7', // Grade Star ★ (100%)
  gradeA: '#22c55e', // Grade A (90-99%)
  gradeB: '#6ce615', // Grade B (80-89%)
  gradeC: '#facc15', // Grade C (60-79%)
  gradeD: '#f47c2d', // Grade D (30-59%)
  gradeE: '#ef4444'  // Grade E (0-29%)
});

/**
 * Convert Hex color string to comma-separated RGB string
 * @param {string} hex
 * @returns {string} e.g. "56, 189, 248"
 */
export function hexToRgbString(hex) {
  if (!hex || typeof hex !== 'string') return '148, 163, 184';
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 0;
    const g = parseInt(clean[1] + clean[1], 16) || 0;
    const b = parseInt(clean[2] + clean[2], 16) || 0;
    return `${r}, ${g}, ${b}`;
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.substring(0, 2), 16) || 0;
    const g = parseInt(clean.substring(2, 4), 16) || 0;
    const b = parseInt(clean.substring(4, 6), 16) || 0;
    return `${r}, ${g}, ${b}`;
  }
  return '148, 163, 184';
}

/**
 * Apply color system overrides globally to document CSS variables (:root)
 * and mutate JavaScript memory constants (TOPSCORE_COLORS, GRADE_PALETTE, STAR_THEME)
 * so all dynamic JavaScript views, table formatters, and CSS rules update immediately.
 * @param {Object} overrides
 */
export function applyGlobalColorSystem(overrides = {}) {
  const cfg = { ...DEFAULT_COLOR_SYSTEM, ...overrides };

  // 1. Mutate TOPSCORE_COLORS & palettes in memory so JS callers (getGradeColor, getGradeTheme, formatGradeBadgeHtml)
  // immediately return the updated colors without requiring page reloads
  if (cfg.gradeStar) {
    TOPSCORE_COLORS.STAR = cfg.gradeStar;
    TOPSCORE_COLORS.STAR_8HEX = cfg.gradeStar.length === 7 ? cfg.gradeStar + 'ff' : cfg.gradeStar;
    TOPSCORE_COLORS.STAR_RGB = hexToRgbString(cfg.gradeStar);
    if (typeof STAR_THEME !== 'undefined' && STAR_THEME) {
      STAR_THEME.color = cfg.gradeStar;
      STAR_THEME.rgb = TOPSCORE_COLORS.STAR_RGB;
      STAR_THEME.glow = `rgba(${TOPSCORE_COLORS.STAR_RGB}, 0.5)`;
    }
    if (typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE) {
      if (GRADE_PALETTE['★']) {
        GRADE_PALETTE['★'].color = cfg.gradeStar;
        GRADE_PALETTE['★'].rgb = TOPSCORE_COLORS.STAR_RGB;
        GRADE_PALETTE['★'].glow = `rgba(${TOPSCORE_COLORS.STAR_RGB}, 0.5)`;
      }
      if (GRADE_PALETTE['S']) {
        GRADE_PALETTE['S'].color = cfg.gradeStar;
        GRADE_PALETTE['S'].rgb = TOPSCORE_COLORS.STAR_RGB;
        GRADE_PALETTE['S'].glow = `rgba(${TOPSCORE_COLORS.STAR_RGB}, 0.5)`;
      }
    }
  }

  if (cfg.gradeA) {
    TOPSCORE_COLORS.A = cfg.gradeA;
    TOPSCORE_COLORS.A_8HEX = cfg.gradeA.length === 7 ? cfg.gradeA + 'ff' : cfg.gradeA;
    TOPSCORE_COLORS.A_RGB = hexToRgbString(cfg.gradeA);
    if (typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE && GRADE_PALETTE['A']) {
      GRADE_PALETTE['A'].color = cfg.gradeA;
      GRADE_PALETTE['A'].rgb = TOPSCORE_COLORS.A_RGB;
    }
  }

  if (cfg.gradeB) {
    TOPSCORE_COLORS.B = cfg.gradeB;
    TOPSCORE_COLORS.B_8HEX = cfg.gradeB.length === 7 ? cfg.gradeB + 'ff' : cfg.gradeB;
    TOPSCORE_COLORS.B_RGB = hexToRgbString(cfg.gradeB);
    if (typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE && GRADE_PALETTE['B']) {
      GRADE_PALETTE['B'].color = cfg.gradeB;
      GRADE_PALETTE['B'].rgb = TOPSCORE_COLORS.B_RGB;
    }
  }

  if (cfg.gradeC) {
    TOPSCORE_COLORS.C = cfg.gradeC;
    TOPSCORE_COLORS.C_RGB = hexToRgbString(cfg.gradeC);
    TOPSCORE_COLORS.REMEDIAL = cfg.gradeC;
    TOPSCORE_COLORS.REMEDIAL_RGB = TOPSCORE_COLORS.C_RGB;
    if (typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE) {
      if (GRADE_PALETTE['C']) {
        GRADE_PALETTE['C'].color = cfg.gradeC;
        GRADE_PALETTE['C'].rgb = TOPSCORE_COLORS.C_RGB;
      }
      if (GRADE_PALETTE['R']) {
        GRADE_PALETTE['R'].color = cfg.gradeC;
        GRADE_PALETTE['R'].rgb = TOPSCORE_COLORS.C_RGB;
      }
    }
  }

  if (cfg.gradeD) {
    TOPSCORE_COLORS.D = cfg.gradeD;
    TOPSCORE_COLORS.D_RGB = hexToRgbString(cfg.gradeD);
    if (typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE && GRADE_PALETTE['D']) {
      GRADE_PALETTE['D'].color = cfg.gradeD;
      GRADE_PALETTE['D'].rgb = TOPSCORE_COLORS.D_RGB;
    }
  }

  if (cfg.gradeE) {
    TOPSCORE_COLORS.E = cfg.gradeE;
    TOPSCORE_COLORS.E_RGB = hexToRgbString(cfg.gradeE);
    TOPSCORE_COLORS.FORGIVEN = cfg.gradeE;
    TOPSCORE_COLORS.FORGIVEN_RGB = TOPSCORE_COLORS.E_RGB;
    if (typeof GRADE_PALETTE !== 'undefined' && GRADE_PALETTE) {
      if (GRADE_PALETTE['E']) {
        GRADE_PALETTE['E'].color = cfg.gradeE;
        GRADE_PALETTE['E'].rgb = TOPSCORE_COLORS.E_RGB;
      }
      if (GRADE_PALETTE['F']) {
        GRADE_PALETTE['F'].color = cfg.gradeE;
        GRADE_PALETTE['F'].rgb = TOPSCORE_COLORS.E_RGB;
      }
    }
  }

  if (cfg.correct) TOPSCORE_COLORS.CORRECT = cfg.correct;
  if (cfg.partial) TOPSCORE_COLORS.PARTIAL = cfg.partial;
  if (cfg.incorrect) TOPSCORE_COLORS.INCORRECT = cfg.incorrect;

  if (typeof TOPSCORE_QUAD_COLORS !== 'undefined' && TOPSCORE_QUAD_COLORS) {
    if (cfg.quadA) TOPSCORE_QUAD_COLORS.A = cfg.quadA;
    if (cfg.quadB) TOPSCORE_QUAD_COLORS.B = cfg.quadB;
    if (cfg.quadC) TOPSCORE_QUAD_COLORS.C = cfg.quadC;
    if (cfg.quadD) TOPSCORE_QUAD_COLORS.D = cfg.quadD;
  }

  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!root || !root.style) return;

  // 4-Pillar: Only override CSS institution/theme tokens (--quad-a..d = Grade E, C, A, Purple) when explicitly customized
  const customConfig = overrides && typeof overrides === 'object' ? overrides : {};
  if (customConfig && customConfig.quadA) {
    root.style.setProperty('--quad-a', customConfig.quadA);
    root.style.setProperty('--quad-a-rgb', hexToRgbString(customConfig.quadA));
  } else {
    root.style.removeProperty('--quad-a');
    root.style.removeProperty('--quad-a-rgb');
  }
  if (customConfig && customConfig.quadB) {
    root.style.setProperty('--quad-b', customConfig.quadB);
    root.style.setProperty('--quad-b-rgb', hexToRgbString(customConfig.quadB));
  } else {
    root.style.removeProperty('--quad-b');
    root.style.removeProperty('--quad-b-rgb');
  }
  if (customConfig && customConfig.quadC) {
    root.style.setProperty('--quad-c', customConfig.quadC);
    root.style.setProperty('--quad-c-rgb', hexToRgbString(customConfig.quadC));
  } else {
    root.style.removeProperty('--quad-c');
    root.style.removeProperty('--quad-c-rgb');
  }
  if (customConfig && customConfig.quadD) {
    root.style.setProperty('--quad-d', customConfig.quadD);
    root.style.setProperty('--quad-d-rgb', hexToRgbString(customConfig.quadD));
  } else {
    root.style.removeProperty('--quad-d');
    root.style.removeProperty('--quad-d-rgb');
  }

  // Dual Pairs
  root.style.setProperty('--words-color', cfg.words);
  root.style.setProperty('--words-color-rgb', hexToRgbString(cfg.words));
  root.style.setProperty('--phrases-color', cfg.phrases);
  root.style.setProperty('--phrases-color-rgb', hexToRgbString(cfg.phrases));
  root.style.setProperty('--task-color', cfg.task);
  root.style.setProperty('--task-color-rgb', hexToRgbString(cfg.task));
  root.style.setProperty('--exam-color', cfg.exam);
  root.style.setProperty('--exam-color-rgb', hexToRgbString(cfg.exam));

  // 3-Pillar & Evaluation
  root.style.setProperty('--eval-correct', cfg.correct);
  root.style.setProperty('--eval-correct-rgb', hexToRgbString(cfg.correct));
  root.style.setProperty('--eval-partial', cfg.partial);
  root.style.setProperty('--eval-partial-rgb', hexToRgbString(cfg.partial));
  root.style.setProperty('--eval-incorrect', cfg.incorrect);
  root.style.setProperty('--eval-incorrect-rgb', hexToRgbString(cfg.incorrect));

  // 7 Rainbow Steps
  root.style.setProperty('--rainbow-step-1', cfg.rainbow1);
  root.style.setProperty('--rainbow-step-1-rgb', hexToRgbString(cfg.rainbow1));
  root.style.setProperty('--rainbow-step-2', cfg.rainbow2);
  root.style.setProperty('--rainbow-step-2-rgb', hexToRgbString(cfg.rainbow2));
  root.style.setProperty('--rainbow-step-3', cfg.rainbow3);
  root.style.setProperty('--rainbow-step-3-rgb', hexToRgbString(cfg.rainbow3));
  root.style.setProperty('--rainbow-step-4', cfg.rainbow4);
  root.style.setProperty('--rainbow-step-4-rgb', hexToRgbString(cfg.rainbow4));
  root.style.setProperty('--rainbow-step-5', cfg.rainbow5);
  root.style.setProperty('--rainbow-step-5-rgb', hexToRgbString(cfg.rainbow5));
  root.style.setProperty('--rainbow-step-6', cfg.rainbow6);
  root.style.setProperty('--rainbow-step-6-rgb', hexToRgbString(cfg.rainbow6));
  root.style.setProperty('--rainbow-step-7', cfg.rainbow7);
  root.style.setProperty('--rainbow-step-7-rgb', hexToRgbString(cfg.rainbow7));

  // Academic Grade Scale
  root.style.setProperty('--grade-star', cfg.gradeStar);
  root.style.setProperty('--grade-star-rgb', hexToRgbString(cfg.gradeStar));
  root.style.setProperty('--grade-star-glow', `rgba(${hexToRgbString(cfg.gradeStar)}, 0.45)`);
  root.style.setProperty('--grade-a', cfg.gradeA);
  root.style.setProperty('--grade-a-rgb', hexToRgbString(cfg.gradeA));
  root.style.setProperty('--grade-b', cfg.gradeB);
  root.style.setProperty('--grade-b-rgb', hexToRgbString(cfg.gradeB));
  root.style.setProperty('--grade-c', cfg.gradeC);
  root.style.setProperty('--grade-c-rgb', hexToRgbString(cfg.gradeC));
  root.style.setProperty('--grade-d', cfg.gradeD);
  root.style.setProperty('--grade-d-rgb', hexToRgbString(cfg.gradeD));
  root.style.setProperty('--grade-e', cfg.gradeE);
  root.style.setProperty('--grade-e-rgb', hexToRgbString(cfg.gradeE));

  // Action Buttons
  if (cfg.btnPrimary) {
    root.style.setProperty('--btn-primary-bg', cfg.btnPrimary);
    root.style.setProperty('--btn-primary-rgb', hexToRgbString(cfg.btnPrimary));
  }
  if (cfg.btnDanger) {
    root.style.setProperty('--btn-danger-bg', cfg.btnDanger);
    root.style.setProperty('--btn-danger-rgb', hexToRgbString(cfg.btnDanger));
  }
}

/**
 * Authoritative Canonical Default Interface System (SSOT)
 * Comprehensive 3-Pillar UI Governance: Colours, Typography, Surfaces
 */
export const DEFAULT_INTERFACE_SYSTEM = Object.freeze({
  colors: { ...DEFAULT_COLOR_SYSTEM },
  typography: {
    fontSans: "'Inter', sans-serif",
    fontMono: "'Inter', sans-serif",
    text1: '#eeeeee',
    text2: '#e2e8f0',
    text3: '#94a3b8'
  },
  surface: {
    bgMain: '#090D16',
    bgSidebar: '#0F172A',
    bgCard: '#121c35',
    bgStudent: '#060911',
    bgBanner: '#000000',
    borderOpacity: '0.08',
    glowIntensity: '1.0'
  }
});

/**
 * Apply interface system overrides globally to document CSS variables (:root)
 * @param {Object} custom
 */
export function applyGlobalInterfaceSystem(custom = {}) {
  const cfg = {
    colors: { ...DEFAULT_INTERFACE_SYSTEM.colors, ...(custom.colors || {}) },
    typography: { ...DEFAULT_INTERFACE_SYSTEM.typography, ...(custom.typography || {}) },
    surface: { ...DEFAULT_INTERFACE_SYSTEM.surface, ...(custom.surface || {}) }
  };

  // 1. Apply colours
  applyGlobalColorSystem(cfg.colors);

  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!root || !root.style) return;

  // 2. Apply typography
  if (cfg.typography.fontSans) {
    root.style.setProperty('--font-sans', cfg.typography.fontSans);
    root.style.setProperty('--font-body', cfg.typography.fontSans);
    root.style.setProperty('--font-display', cfg.typography.fontSans);
  }
  if (cfg.typography.fontMono) {
    root.style.setProperty('--font-mono', cfg.typography.fontMono);
  }
  if (cfg.typography.text1) root.style.setProperty('--clr-text-1', cfg.typography.text1);
  if (cfg.typography.text2) root.style.setProperty('--clr-text-2', cfg.typography.text2);
  if (cfg.typography.text3) root.style.setProperty('--clr-text-3', cfg.typography.text3);

  // 3. Apply surface
  if (cfg.surface.bgMain) root.style.setProperty('--fm-bg-main', cfg.surface.bgMain);
  if (cfg.surface.bgSidebar) root.style.setProperty('--fm-bg-sidebar', cfg.surface.bgSidebar);
  if (cfg.surface.bgCard) root.style.setProperty('--clr-surface', cfg.surface.bgCard);
  if (cfg.surface.bgStudent) root.style.setProperty('--fm-bg-student', cfg.surface.bgStudent);
  if (cfg.surface.bgBanner) root.style.setProperty('--fm-bg-banner', cfg.surface.bgBanner);
  if (cfg.surface.borderOpacity) {
    root.style.setProperty('--clr-border', `rgba(255, 255, 255, ${cfg.surface.borderOpacity})`);
  }
}

/**
 * Load saved interface system from localStorage and apply to :root
 */
export function loadAndApplyGlobalInterfaceSystem() {
  if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
    try {
      const cached = localStorage.getItem('topscore_interface_system');
      if (cached) {
        const parsed = JSON.parse(cached);
        applyGlobalInterfaceSystem(parsed);
        return;
      }
      const legacyColors = localStorage.getItem('topscore_color_system');
      if (legacyColors) {
        applyGlobalColorSystem(JSON.parse(legacyColors));
        return;
      }
    } catch (e) {
      console.warn('Failed to load interface system settings:', e);
    }
  }
  applyGlobalInterfaceSystem(DEFAULT_INTERFACE_SYSTEM);
}

/**
 * Load saved color system from localStorage / site_settings and apply to :root
 */
export function loadAndApplyGlobalColorSystem() {
  loadAndApplyGlobalInterfaceSystem();
}

// Auto-apply on script evaluation
if (typeof document !== 'undefined') {
  loadAndApplyGlobalInterfaceSystem();
}

// Cross-tab synchronization
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'topscore_interface_system' || e.key === 'topscore_color_system') {
      loadAndApplyGlobalInterfaceSystem();
    }
  });
}

/**
 * Universal Grade Color Resolver by Score & Dynamic Threshold (Single Source of Truth)
 * Delegates to resolveDynamicTier(score, passThreshold ?? 60, maxScore ?? 100).
 *
 * @param {number|string} percentage Score percentage or raw score
 * @param {Object|string} [options={}] Optional { passThreshold, maxScore }
 * @returns {string} Hex color string
 */
export function getGradeColorByScore(percentage, options = {}) {
  const passThreshold = (typeof options === 'object' && options !== null && options.passThreshold !== undefined)
    ? options.passThreshold
    : 60;
  const maxScore = (typeof options === 'object' && options !== null && options.maxScore !== undefined)
    ? options.maxScore
    : 100;
  return getDynamicScoreColor(percentage, passThreshold, maxScore, options);
}

export function getGradeColor(grade, isRemedial = false, institution = null) {
  const g = String(grade || '').trim();
  if (g === '★' || g.toUpperCase() === 'S') return resolveInstitutionGradeHex('★', TOPSCORE_COLORS.STAR, institution);
  if (g.toUpperCase() === 'X' || g.toUpperCase() === 'ALUMNI') return TOPSCORE_COLORS.X;
  if (g.toUpperCase() === "LET'S GO" || g.toUpperCase() === 'LETS GO' || g === '—' || g === '-' || g.toUpperCase() === 'START') return TOPSCORE_COLORS.NEUTRAL;
  const baseColor = GRADE_PALETTE[g.toUpperCase()]?.color || TOPSCORE_COLORS.NEUTRAL;
  return resolveInstitutionGradeHex(g, baseColor, institution);
}

export function getScoreColor(percentage, isRemedial = false) {
  return getGradeColorByScore(percentage);
}

/**
 * Authoritative Inverted Grade Color Resolver for Negative Metrics (Single Source of Truth)
 * Used for metrics where lower values represent better outcomes (error rate, mistake rate, fail rate, timeout rate).
 * Inverted Scale:
 * - 0% - 10% error -> Pure Green (Grade A, preserving Star exclusivity for 100% exam score)
 * - 11% - 20% error -> Electric Lime (Grade B)
 * - 21% - 40% error -> Pure Yellow (Grade C)
 * - 41% - 70% error -> Dark Orange (Grade D)
 * - > 70% error -> Pure Red (Grade E)
 * @param {number|string} percentage - Negative metric percentage (0 - 100)
 * @returns {string} Hex color string
 */
export function getInvertedGradeColor(percentage) {
  const p = Number(percentage);
  if (isNaN(p) || p < 0) return '#94a3b8';
  if (p <= 10) return TOPSCORE_COLORS.A;
  if (p <= 20) return TOPSCORE_COLORS.B;
  if (p <= 40) return TOPSCORE_COLORS.C;
  if (p <= 70) return TOPSCORE_COLORS.D;
  return TOPSCORE_COLORS.E;
}

/**
 * Authoritative Evaluation Result Color Resolver (Single Source of Truth)
 * @param {'correct'|'minor_spelling_error'|'partial'|'incorrect'} category
 * @returns {string} Hex color
 */
export function getEvaluationColor(category, institution = null) {
  const c = String(category || '').toLowerCase();
  if (c === 'correct' || c === 'full') return resolveInstitutionGradeHex('A', TOPSCORE_COLORS.CORRECT, institution);
  if (c === 'minor_spelling_error' || c === 'minor_word_form_error' || c === 'partial' || c === 'half')
    return TOPSCORE_COLORS.PARTIAL;
  return TOPSCORE_COLORS.INCORRECT;
}

export function getGradeSymbol(grade, percentage = null, isRemedial = false, options = {}) {
  if (percentage !== null && !isNaN(Number(percentage))) {
    return calculateGrade(percentage, typeof options === 'object' && options ? options : {});
  }
  const g = String(grade || '').trim();
  if (g === '★' || g === '⭐' || g.toUpperCase() === 'S' || g.toUpperCase() === 'STAR') {
    return '★';
  }
  if (g.toUpperCase() === 'R' || g.toUpperCase() === 'REMEDIAL' || g.toUpperCase() === 'F' || g.toUpperCase() === 'FORGIVEN') {
    return 'E';
  }
  return GRADE_PALETTE[g.toUpperCase()]?.symbol || g || '—';
}

export function formatGradeBadgeHtml(grade, isRemedial = false, customStyle = '') {
  const g = String(grade || '').trim();
  const isStar = g === '★' || g === '⭐' || g.toUpperCase() === 'S' || g.toUpperCase() === 'STAR';
  if (isStar) {
    return `<span class="grade-circle grade-circle-star" title="Grade ★ (100% Excellent)" style="${customStyle}">★</span>`;
  }
  let cleanGrade = g.toUpperCase();
  if (cleanGrade === 'R' || cleanGrade === 'REMEDIAL' || cleanGrade === 'F' || cleanGrade === 'FORGIVEN') {
    cleanGrade = 'E';
  }
  const lowerG = cleanGrade.toLowerCase();
  const color = getGradeColor(cleanGrade);
  const textColor = GRADE_PALETTE[cleanGrade]?.textColor || TOPSCORE_COLORS.TEXT_DARK;
  return `<span class="grade-circle grade-circle-${lowerG}" style="background:${color}; color:${textColor}; ${customStyle}" title="Grade ${cleanGrade}">${cleanGrade}</span>`;
}

export function getGradeTheme(grade, isRemedial = false, institution = null) {
  const g = String(grade || '').trim();
  const isStar = g === '★' || g === '⭐' || g.toUpperCase() === 'S' || g.toUpperCase() === 'STAR';
  let effectiveKey = isStar ? '★' : g.toUpperCase();
  if (effectiveKey === 'R' || effectiveKey === 'REMEDIAL' || effectiveKey === 'F' || effectiveKey === 'FORGIVEN') {
    effectiveKey = 'E';
  }
  const baseTheme = GRADE_PALETTE[effectiveKey] || {
    symbol: isStar ? '★' : g || '—',
    color: isStar ? TOPSCORE_COLORS.STAR : '#94a3b8',
    dark: isStar ? '#7e22ce' : '#64748b',
    light: isStar ? '#d8b4fe' : '#cbd5e1',
    rgb: isStar ? TOPSCORE_COLORS.STAR_RGB : '148, 163, 184',
    glow: isStar ? 'rgba(192, 132, 252, 0.5)' : 'rgba(148, 163, 184, 0.25)',
    textColor: isStar ? TOPSCORE_COLORS.TEXT_STAR : TOPSCORE_COLORS.TEXT_DARK,
    name: isStar ? 'Excellent (100%)' : 'Standard',
    sparkle: isStar,
  };
  const resolvedColor = resolveInstitutionGradeHex(effectiveKey, baseTheme.color, institution);
  return resolvedColor === baseTheme.color ? baseTheme : { ...baseTheme, color: resolvedColor };
}

/**
 * Authoritative Achievement Status (Official Dynamic Predicate SSOT)
 * Red (E) = LESS | Orange (D) = ENOUGH | Yellow (C) = GOOD (Passing Standard)
 * Lime (B) = VERY GOOD | Green (A) = EXCELLENT | 100% (★) = PERFECT (Student View) / EXCELLENT (Certificates)
 */
export function getAchievementStatus(grade, percentage = null, isStudentFacing = false, options = {}) {
  const g = String(grade || '').trim().toUpperCase();
  const p = percentage !== null && !isNaN(Number(percentage)) ? Number(percentage) : null;
  const maxScore = options?.maxScore !== undefined ? options.maxScore : 100;
  const passThreshold = options?.passThreshold !== undefined ? options.passThreshold : 60;
  const isHundred = (p !== null && p >= maxScore) || g === '★' || g === '⭐' || g === 'S' || g === 'STAR';

  if (isHundred) {
    return isStudentFacing ? 'PERFECT' : 'EXCELLENT';
  }
  if (g === 'X' || g === 'ALUMNI') {
    return 'ALUMNI';
  }
  if (g === "LET'S GO" || g === 'LETS GO' || g === '—' || g === '-' || g === 'START') {
    return 'START';
  }

  let effGrade = g;
  if (!['A', 'B', 'C', 'D', 'E'].includes(effGrade)) {
    const tier = resolveDynamicTier(p ?? 0, passThreshold, maxScore);
    if (tier.grade === '★') return isStudentFacing ? 'PERFECT' : 'EXCELLENT';
    effGrade = tier.grade;
  }
  const map = {
    A: 'EXCELLENT',
    B: 'VERY GOOD',
    C: 'GOOD',
    D: 'ENOUGH',
    E: 'LESS',
  };
  return map[effGrade] || 'START';
}

/**
 * Authoritative Milestone Progression & Exam Mastery Engine (Phase 159).
 *
 * Rules:
 * 1. Evaluated EXCLUSIVELY from Exams (Tasks excluded from academic score/points).
 * 2. Next Exam 0% Penalty:
 *    - Exams are grouped into Themes (A, B, C, D) in sequential order.
 *    - Once a student passes Milestone Theme N (>= 60%), Milestone Theme N+1 is
 *      automatically queued into the active denominator with 0 earned points,
 *      even if the student is not yet eligible to take it.
 *    - If Milestone Theme N was attempted but not passed (< 60%), Theme N is included
 *      in the denominator, but Theme N+1 is not queued yet.
 * 3. Zero-Exam Edge Case:
 *    - When 0 exams are completed, returns score: 0 (displays '—'), grade: '—', points: 0.
 *
 * @param {Array<{ effPoints: number, effPct: number, totalQ: number, test: object }>} examEntries - Student's best exam attempts
 * @param {Array<object>} allClassExams - All exam objects for the class
 * @returns {{ totalPoints: number, overallScore: number, grade: string, denominator: number, completedExamCount: number, completedWeeklyCount: number }}
 */
export function computeMilestoneExamMastery(examEntries = [], allClassExams = []) {
  // Exclude Forgiven 0% exam entries from academic points and mastery calculations.
  const cleanExamEntries = (Array.isArray(examEntries) ? examEntries : []).filter(e => {
    if (!e) return false;
    const isPureForgivenZero = Boolean(e.isForgiven) && Number(e.effPoints ?? e.points ?? 0) === 0;
    if (isPureForgivenZero) return false;
    return true;
  });

  const completedExamCount = cleanExamEntries.length;
  const completedWeeklyCount = completedExamCount; // Backward compatibility alias

  // Riwayat Akumulasi Seluruh Poin (Rule 2.10: Points Half-Up Whole Integer Invariant)
  const cumulativePoints =
    Math.round(cleanExamEntries.reduce((sum, e) => sum + Number(e.effPoints ?? e.points ?? 0), 0));

  // Helper to extract theme code from test
  const helperThemeCode = (t) => {
    if (!t) return 'A';
    if (t.payload?.theme_code) return String(t.payload.theme_code).toUpperCase();
    const shell = String(t.shell_code || t.payload?.shell_code || '');
    const m = shell.match(/^[0-9]+([A-Za-z])/);
    if (m) return m[1].toUpperCase();
    const titleM = String(t.title || '').match(/Theme\s+([A-Za-z])|Vocabulary\s+([A-Za-z])/i);
    if (titleM) return (titleM[1] || titleM[2]).toUpperCase();
    return 'A';
  };

  const getExpectedMax = (t) => {
    const isDyn = Boolean(t?.is_dynamic_shell || t?.payload?.is_dynamic_shell);
    const shell = String(t?.shell_code || t?.payload?.shell_code || '');
    const isLvl0 = t?.levels?.level_number === 0 || /^(SHRT|EVNK|TPTC)-/i.test(shell);
    if (isDyn && isLvl0 && !t?.payload?.custom_question_limit) {
      const storedQ = Number(t?.payload?.total_questions || t?.total_questions || 0);
      if (storedQ <= 40) return isExam(t) ? 120 : 30;
    }
    if (t.payload?.total_questions) return Number(t.payload.total_questions);
    if (t.total_questions) return Number(t.total_questions);
    const ord = Number(t.display_order || 0);
    if (ord === 7) return 120;
    if (ord === 8) return 30;
    if (ord === 17) return 280;
    if (ord === 18) return 70;
    if (ord === 29) return 480;
    if (ord === 30) return 120;
    if (ord === 39) return 640;
    if (ord === 40) return 160;
    return 100;
  };

  // Group class exams by theme
  const themeExamsMap = {};
  (allClassExams || []).forEach((t) => {
    if (!isExam(t)) return;
    const tc = helperThemeCode(t);
    if (!themeExamsMap[tc]) themeExamsMap[tc] = [];
    themeExamsMap[tc].push(t);
  });

  const sortedThemes = Object.keys(themeExamsMap).sort();
  if (sortedThemes.length === 0 || completedExamCount === 0) {
    return {
      totalPoints: 0,
      overallScore: 0,
      grade: '—',
      denominator: 0,
      completedExamCount,
      completedWeeklyCount,
      activeThemeCode: null,
      themeStats: [],
      includedThemeCodes: [],
      includedExamIds: new Set(),
    };
  }

  // Pre-calculate theme max questions and student earned points per theme
  const themeStats = sortedThemes.map((tc, idx) => {
    const examsInTheme = themeExamsMap[tc];
    const examIds = new Set(examsInTheme.map((t) => t.id));

    const studentAttemptsInTheme = cleanExamEntries.filter((e) => {
      const eId = e.test?.id || e.testId || e.test_id;
      if (eId && examIds.has(eId)) return true;
      const tcAttempt = helperThemeCode(e.test);
      return tcAttempt === tc;
    });

    // Package calculation: each theme is 1 package.
    // For each exam in the theme package:
    // If student attempted it, use their attempt's actual total_questions (or totalQ).
    // If student did not attempt it, count as unattempted (0 pts) with default expected questions.
    let dynamicThemeMaxQ = 0;
    examsInTheme.forEach(t => {
      const canonicalMax = getExpectedMax(t);
      const att = studentAttemptsInTheme.find(e => {
        const eId = e.test?.id || e.testId || e.test_id;
        return eId === t.id;
      });
      if (att && (att.totalQ || att.total_questions)) {
        dynamicThemeMaxQ += Math.max(canonicalMax, Number(att.totalQ || att.total_questions));
      } else {
        dynamicThemeMaxQ += canonicalMax;
      }
    });

    const maxQ = dynamicThemeMaxQ > 0 ? dynamicThemeMaxQ : examsInTheme.reduce((acc, t) => acc + getExpectedMax(t), 0);

    const earned = studentAttemptsInTheme.reduce(
      (sum, e) => sum + Number(e.effPoints ?? e.points ?? 0),
      0
    );
    const attempted = studentAttemptsInTheme.length > 0;
    const scorePct = maxQ > 0 ? Math.round((earned / maxQ) * 100) : 0;
    const passed = attempted && maxQ > 0 && earned / maxQ >= 0.6;

    return {
      themeCode: tc,
      index: idx,
      maxQ,
      earned,
      attempted,
      passed,
      scorePct,
    };
  });

  // 2. Authoritative Full Curriculum Cumulative Mastery Model
  // Nilai Global (Overall Score & Grade) dihitung dari Total Poin yang Diperoleh
  // dibanding Total Poin Kurikulum Seharusnya (misal 1.900 poin penuh pada 3rd Vocab)
  const totalCurriculumExpectedPoints = themeStats.reduce((sum, ts) => sum + (ts.maxQ || 0), 0);

  let overallScore = 0;
  let grade = '—';
  let denominator = totalCurriculumExpectedPoints;

  if (completedExamCount > 0 && totalCurriculumExpectedPoints > 0) {
    overallScore = Math.round((cumulativePoints / totalCurriculumExpectedPoints) * 100);
    grade = calculateGrade(overallScore);
  } else if (completedExamCount === 0) {
    overallScore = 0;
    grade = '—';
  }

  // Find latest attempted theme for contextual reference
  let latestAttemptedTheme = null;
  for (let i = themeStats.length - 1; i >= 0; i--) {
    if (themeStats[i].attempted) {
      latestAttemptedTheme = themeStats[i];
      break;
    }
  }
  const latestThemePoints = latestAttemptedTheme ? Math.round(latestAttemptedTheme.earned) : 0;

  return {
    totalPoints: cumulativePoints, // Authoritative: Total points earned from all completed exams
    latestThemePoints,
    cumulativePoints,
    overallScore,
    grade,
    denominator: totalCurriculumExpectedPoints,
    completedExamCount,
    completedWeeklyCount,
    activeThemeCode: latestAttemptedTheme?.themeCode || null,
    themeStats,
    includedThemeCodes: sortedThemes,
    includedExamIds: new Set((allClassExams || []).filter(isExam).map(t => t.id))
  };
}

// ============================================================
// VAULT DISTRACTOR SELECTION & SIMILARITY ENGINE (PHASE 357)
// ============================================================

/**
 * Calculates a multi-attribute similarity score between a target vault item and a candidate distractor.
 * Higher score = more plausible and pedagogically effective distractor.
 *
 * Dimensions:
 * 1. Topic & Theme Proximity (0 to 35 pts)
 * 2. Word Type / POS Match (0 to 25 pts)
 * 3. Length & Structural Parity (0 to 20 pts)
 * 4. Lexical / Syntactic Overlap (0 to 15 pts)
 * 5. Tie-Breaker Jitter (0 to 3 pts)
 *
 * @param {Object} target Target vault item being tested
 * @param {Object} candidate Candidate item from vault
 * @returns {number} Composite similarity score
 */
export function scoreDistractorSimilarity(target, candidate) {
  if (!target || !candidate) return 0;
  let score = 0;

  // 1. Topic & Theme Proximity (Max 35 pts)
  const targetTopic = (target.topic || target.topic_code || '').trim().toLowerCase();
  const candTopic = (candidate.topic || candidate.topic_code || '').trim().toLowerCase();
  const targetTheme = (target.theme || target.theme_code || '').trim().toLowerCase();
  const candTheme = (candidate.theme || candidate.theme_code || '').trim().toLowerCase();

  if (targetTopic && candTopic && targetTopic === candTopic) {
    score += 35;
  } else if (targetTheme && candTheme && targetTheme === candTheme) {
    score += 15;
  }

  // 2. Part of Speech / Word Type Match (Max 25 pts)
  const targetType = (target.word_type || '').trim().toLowerCase();
  const candType = (candidate.word_type || '').trim().toLowerCase();
  if (targetType && candType) {
    if (targetType === candType) {
      score += 25;
    } else {
      const verbGroup = ['verb', 'phrasal verb', 'irregular verb'];
      const modifierGroup = ['adjective', 'adverb'];
      if ((verbGroup.includes(targetType) && verbGroup.includes(candType)) ||
          (modifierGroup.includes(targetType) && modifierGroup.includes(candType))) {
        score += 12;
      }
    }
  }

  // 3. Length & Structural Parity (Max 20 pts)
  const targetEng = (target.english || '').split('/')[0].trim();
  const candEng = (candidate.english || '').split('/')[0].trim();
  const targetWords = targetEng.split(/\s+/).filter(Boolean);
  const candWords = candEng.split(/\s+/).filter(Boolean);

  if (targetWords.length > 1 || candWords.length > 1) {
    // Multi-word phrase/idiom matching
    const wordDiff = Math.abs(targetWords.length - candWords.length);
    if (wordDiff === 0) {
      score += 20;
    } else if (wordDiff === 1) {
      score += 10;
    }
  } else {
    // Single word length parity
    const charDiff = Math.abs(targetEng.length - candEng.length);
    if (charDiff <= 2) {
      score += 15;
    } else if (charDiff <= 4) {
      score += 8;
    }
  }

  // 4. Lexical / Syntactic Overlap & Collocation (Max 15 pts)
  const tLower = targetEng.toLowerCase();
  const cLower = candEng.toLowerCase();

  if (targetWords.length > 1 && candWords.length > 1) {
    const tFirst = targetWords[0].toLowerCase();
    const cFirst = candWords[0].toLowerCase();
    const tLast = targetWords[targetWords.length - 1].toLowerCase();
    const cLast = candWords[candWords.length - 1].toLowerCase();

    if (tFirst === cFirst || tLast === cLast) {
      score += 15;
    } else {
      const tTokens = new Set(targetWords.map(w => w.toLowerCase()));
      const hasOverlap = candWords.some(w => tTokens.has(w.toLowerCase()));
      if (hasOverlap) score += 8;
    }
  } else {
    // Single words: shared common prefix or suffix (>= 3 chars)
    if (tLower.length >= 4 && cLower.length >= 4) {
      if (tLower.slice(0, 3) === cLower.slice(0, 3) || tLower.slice(-3) === cLower.slice(-3)) {
        score += 10;
      }
    }
  }

  // 5. Deterministic tie-breaker / jitter (0 to 3 pts)
  score += Math.random() * 3;

  return score;
}

/**
 * Selects and ranks the top distractors from a candidate pool for a target vault item.
 * Strictly enforces anti-leak filters, Indonesian synonym protection, and modality bounds.
 *
 * @param {Object} target Target vault item
 * @param {Array<Object>} candidatePool Pool of vault items
 * @param {number} count Number of distractors needed (default: 4 for 5-option MCQ)
 * @returns {Array<string>} Top ranked distractor English strings
 */
export function rankDistractorsForVaultItem(target, candidatePool, count = 4) {
  if (!target || !Array.isArray(candidatePool) || candidatePool.length === 0) {
    return [];
  }

  const accepted = (target.english ? target.english.split('/') : [])
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  const targetIndo = (target.indonesian || '').trim().toLowerCase();
  const phraseTypes = ['expression', 'idiom', 'proverb', 'phrase'];
  const isTargetPhrase = phraseTypes.includes((target.word_type || '').toLowerCase()) || target.category === 'phrases';

  // 1. Strict Eligibility & Anti-Leak Filtering
  const seenCandidates = new Set();
  const eligible = candidatePool.filter(cand => {
    if (!cand) return false;
    const candEng = (cand.english || '').split('/')[0].trim();
    if (!candEng) return false;
    const candEngLower = candEng.toLowerCase();
    if (seenCandidates.has(candEngLower)) return false;

    // Anti-leak: cannot match any accepted answer
    if (accepted.includes(candEngLower)) return false;
    const candVariants = (cand.english || '').split('/').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (candVariants.some(v => accepted.includes(v))) return false;

    // Indonesian translation collision check
    if (targetIndo && (cand.indonesian || '').trim().toLowerCase() === targetIndo) return false;

    // Modality alignment: words only compete with words, phrases only with phrases
    const isCandPhrase = phraseTypes.includes((cand.word_type || '').toLowerCase()) || cand.category === 'phrases';
    if (isTargetPhrase !== isCandPhrase) return false;

    seenCandidates.add(candEngLower);
    return true;
  });

  if (eligible.length === 0) return [];

  // 2. Score all eligible candidates
  const scored = eligible.map(cand => ({
    candidate: cand,
    english: (cand.english || '').split('/')[0].trim(),
    score: scoreDistractorSimilarity(target, cand)
  }));

  // 3. Sort descending by similarity score
  scored.sort((a, b) => b.score - a.score);

  // 4. Return top `count` items as strings
  return scored.slice(0, count).map(s => s.english);
}

/**
 * Universal Vector SVG Icon Standard for Classes & Categories (Zero Emojis System)
 * Centralizes crisp, professional vector icons with smart keyword matching across the system.
 */
export function getClassSvgIcon(name = '', size = 18, strokeColor = '#38bdf8') {
  const n = String(name || '').toLowerCase();

  // 1. Vocabulary / Lexicon / Word Bank / Vault (Closed book with bookmark)
  if (n.includes('vocab') || n.includes('lexic') || n.includes('word') || n.includes('vault') || n.includes('lexis')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path><polyline points="11 2 11 9 13.5 7.2 16 9 16 2"></polyline></svg>`;
  }
  // 2. Pronunciation / Accent / Phonetics (Acoustic waveform — distinct from plain mic)
  if (n.includes('pronun') || n.includes('pronc') || n.includes('accent') || n.includes('phonet') || n.includes('intonat')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><line x1="3" y1="10" x2="3" y2="14"></line><line x1="7.5" y1="6" x2="7.5" y2="18"></line><line x1="12" y1="3" x2="12" y2="21"></line><line x1="16.5" y1="7" x2="16.5" y2="17"></line><line x1="21" y1="10" x2="21" y2="14"></line></svg>`;
  }
  // 3. Listening / Audio / Sound
  if (n.includes('listen') || n.includes('audio') || n.includes('hear') || n.includes('sound')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path></svg>`;
  }
  // 4. Grammar for Speaking (GFS / GFORS) — distinct speech bubble with structured syntax lines
  if (n.includes('grammar for speaking') || n.includes('gfors') || /\bgfs\b/.test(n)) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><line x1="8" y1="8" x2="16" y2="8"></line><line x1="8" y1="12" x2="13" y2="12"></line></svg>`;
  }
  // 5. Basic English (Foundational blocks — distinct from Grammar)
  if (n.includes('basic')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>`;
  }
  // 6. Grammar / Structure / Writing / Composition (Pen nib)
  if (n.includes('gramm') || n.includes('grmmr') || n.includes('struct') || n.includes('writ') || n.includes('compos')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg>`;
  }
  // 7. Presentation / Public / Business
  if (n.includes('present') || n.includes('public') || n.includes('busin') || n.includes('pitch')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>`;
  }
  // 8. Storytelling / Reading / Literature / Narrative (Open book)
  if (n.includes('story') || n.includes('read') || n.includes('litera') || n.includes('narrat')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>`;
  }
  // 9. Speaking / Conversation / Roleplay / Oral (Dual dialogue bubbles)
  if (n.includes('speak') || n.includes('convers') || n.includes('talk') || n.includes('oral') || n.includes('roleplay')) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"></path><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"></path></svg>`;
  }
  // 8. General / Fallback / Globe
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="class-svg-icon" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;
}

// Global attachment for seamless hybrid / non-module access
if (typeof window !== 'undefined') {
  window.getClassSvgIcon = getClassSvgIcon;
  window.TOPSCORE_QUAD_COLORS = TOPSCORE_QUAD_COLORS;
  window.formatTestDisplay = formatTestDisplay;
  window.formatTestTitleHtml = formatTestTitleHtml;
}

/**
 * Authoritative Test Display Name Formatter (SSOT AGENTS.md § 2.6 / DECISION-056)
 * Generates clean, zero-redundancy student presentation labels:
 * - Task: "[Code] Task - [Topic Name]" (e.g. "A1 Task - Greetings & Basics")
 * - Exam: "[Code] Exam - [Theme Name]" (e.g. "D Exam - Cooking Class")
 * Supports 2-line layout (for Dashboard Hero) and 1-line layout (Header, Modals, Results).
 */
export function formatTestDisplay(test) {
  if (!test) return { typeLabel: 'Task', topicOrTheme: '', fullTitle: 'Task', line1: 'Task', line2: '' };

  const rawTitle = String(test.title || test.name || '').trim();
  const shell = String(test.shell_code || '').toUpperCase();
  const formInfo = resolveTestForm(test);
  const isEx = formInfo.form === 'EXAM';
  const typePart = formInfo.label;

  // 1. Extract Topic / Theme (after dash)
  let topicOrTheme = '';
  const dashIdx = rawTitle.search(/\s+[-–:]\s+/);
  if (dashIdx !== -1) {
    topicOrTheme = rawTitle.substring(dashIdx).replace(/^[\s-–:]+/, '').trim();
  } else {
    topicOrTheme = rawTitle.replace(/^\d+(st|nd|rd|th)?\s+Vocabulary\s+/i, '')
                           .replace(/^(Theme\s+[A-Z0-9]+\s+)?(Words\s+|Phrases\s+)?(Task|Exam)\s*/i, '')
                           .trim();
  }
  // Sanitize common typos in topic/theme names
  topicOrTheme = topicOrTheme.replace(/\bDialy\b/gi, 'Daily');

  // Capitalize nicely if all uppercase (e.g. "COOKING CLASS" -> "Cooking Class")
  if (topicOrTheme && topicOrTheme === topicOrTheme.toUpperCase() && topicOrTheme.length > 3) {
    topicOrTheme = topicOrTheme.split(' ')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  // 2. Extract Code (e.g. A1, B2, D4, D, G1, G, 0A1, 0A)
  let codePart = '';
  const segments = shell.split('-');
  if (segments.length >= 4) {
    codePart = segments[2]; // e.g. "A1", "D", "0A1", "G1"
  } else if (shell) {
    const mLegacy = shell.match(/^([0-9]?[A-Z]+[0-9]?)-/);
    if (mLegacy) {
      codePart = mLegacy[1].replace(/^[123]/, ''); // remove level prefix e.g. "3A1" -> "A1", "3D" -> "D"
    }
  }

  if (!codePart && rawTitle) {
    // Check "Task A1", "Exam D", "Task 0A1", "Exam 0A"
    const mForward = rawTitle.match(/\b(?:Task|Exam)\s+([0-9]?[A-Z]+[0-9]?)\b/i);
    if (mForward) {
      codePart = mForward[1].toUpperCase();
    } else {
      // Check legacy "A1 Task", "D Exam", "A1 Words Task", "D Phrases Exam"
      const mBackward = rawTitle.match(/\b([0-9]?[A-Z]+[0-9]?)\s+(?:Words\s+|Phrases\s+)?(?:Task|Exam)\b/i);
      if (mBackward) {
        codePart = mBackward[1].toUpperCase();
      } else {
        const mTheme = rawTitle.match(/\bTheme\s+([A-Z]+[0-9]?)\b/i);
        if (mTheme) {
          codePart = mTheme[1].toUpperCase();
        }
      }
    }
  }

  // Fallback if codePart still empty
  if (!codePart) {
    codePart = isEx ? 'A' : 'A1';
  }

  // 3. Determine Level and Class Name
  const isLevel0 = test.levels?.level_number === 0 ||
                   String(test.levels?.name || '').toLowerCase().includes('non-level') ||
                   shell.startsWith('EVNK-') || shell.startsWith('EVN-') || shell.startsWith('SHRT-') || shell.startsWith('SHR-') || shell.startsWith('TPTC-') || shell.startsWith('TMT-') ||
                   /^(Evnikom|Sheraton|Tamata)/i.test(rawTitle) ||
                   /^(Evnikom|Sheraton|Tamata)/i.test(test.classes?.name || '');

  let levelOrdinal = '';
  let className = 'Vocabulary';

  if (isLevel0) {
    levelOrdinal = '';
    if (test.classes?.name) {
      className = test.classes.name.trim();
    } else {
      const instMatch = rawTitle.match(/^(Evnikom|Sheraton|Tamata)\s+([A-Za-z\s]+?)(?=\s+[0-9A-Z]|\s+Task|\s+Exam|\s+-|$)/i);
      if (instMatch) {
        className = `${instMatch[1]} ${instMatch[2]}`.trim();
      } else {
        className = 'Vocabulary';
      }
    }
  } else {
    // Regular levels 1, 2, 3
    if (test.levels?.level_number != null && test.levels.level_number > 0) {
      const num = test.levels.level_number;
      levelOrdinal = num === 1 ? '1st' : num === 2 ? '2nd' : num === 3 ? '3rd' : `${num}th`;
    }

    if (test.classes?.name) {
      const cn = test.classes.name
        .replace(/^(Camp|Evnikom|Sheraton|Tamata)\s+/i, '')
        .replace(/^(\d+(st|nd|rd|th)?|Level\s*\d+)\s+/i, '')
        .trim();
      if (cn) className = cn;
    }

    // Fallback from rawTitle (e.g. "Camp 2nd Vocabulary" or "2nd Vocabulary")
    if (!levelOrdinal) {
      const lvlMatch = rawTitle.match(/(?:Camp\s+)?(\d+)(st|nd|rd|th)?\s+([A-Za-z\s]+?)(?=\s+[A-D0-9]|\s+Theme|\s+Words|\s+Phrases|\s+Task|\s+Exam)/i);
      if (lvlMatch) {
        const n = parseInt(lvlMatch[1], 10);
        levelOrdinal = n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
        if (lvlMatch[3] && !test.classes?.name) className = lvlMatch[3].trim();
      }
    }

    // Fallback from shell_code (e.g. "CAMP-3VOCAB-...", "CMP-3VOCAB-...", "2B1-...", "3A-...")
    if (!levelOrdinal) {
      const shellLvl = shell.match(/(?:CAMP-|CMP-)?([123])/);
      if (shellLvl) {
        const n = parseInt(shellLvl[1], 10);
        levelOrdinal = n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
      } else {
        levelOrdinal = '1st';
      }
    }
  }

  // 4. Construct SSOT Format:
  // Drill: "2nd Vocabulary Drill A1 - Topic Name"
  // Task:  "2nd Storytelling Task A1 - Topic Name"
  // Exam:  "2nd Vocabulary Exam A - Theme Name"
  const classPrefix = `${levelOrdinal} ${className}`.trim();
  const typeLabel = `${classPrefix} ${typePart} ${codePart}`.trim();
  const normalizedRaw = (typePart === 'Drill')
    ? rawTitle.replace(/\bTask\b/gi, 'Drill')
    : rawTitle;
  let fullTitle = normalizedRaw || (topicOrTheme ? `${typeLabel} - ${topicOrTheme}` : typeLabel);
  let line1 = (dashIdx !== -1 ? normalizedRaw.substring(0, dashIdx).trim() : normalizedRaw) || typeLabel;
  const line2 = topicOrTheme;

  return {
    typeLabel,
    topicOrTheme,
    fullTitle,
    line1,
    line2
  };
}

export function formatTestTitleHtml(test) {
  const { line1, line2 } = formatTestDisplay(test);
  const esc1 = String(line1 || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const esc2 = String(line2 || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  if (esc2) {
    return `
      <span class="next-test-primary-name" title="${esc1}">${esc1}</span>
      <span class="next-test-topic-name" title="${esc2}">${esc2}</span>
    `;
  }
  return `<span class="next-test-primary-name" title="${esc1}">${esc1}</span>`;
}

/**
 * Authoritative Discipline / Subject Classifier for Classes.
 * Guarantees strict separation between Vocabulary, Basic English, Speaking, Storytelling, etc.
 * @param {Object|string} classObjOrName - Class object with { name, code } or class name string.
 * @returns {'VOCABULARY'|'BASIC_ENGLISH'|'SPEAKING'|'STORYTELLING'|'GENERAL'}
 */
export function detectClassDiscipline(classObjOrName) {
  if (!classObjOrName) return 'GENERAL';
  const name = typeof classObjOrName === 'string' ? classObjOrName : (classObjOrName.name || '');
  const code = typeof classObjOrName === 'string' ? classObjOrName : (classObjOrName.code || '');

  if (/\b(vocab|vocabulary)\b/i.test(name) || /-[0-9]*(?:VCB|VOCAB)\b/i.test(code)) {
    return 'VOCABULARY';
  }
  if (/\b(basic\s*english|basic)\b/i.test(name) || /-[0-9]*(?:BAS|BASIC|BSC)\b/i.test(code)) {
    return 'BASIC_ENGLISH';
  }
  if (/\b(speaking|public\s*speaking)\b/i.test(name) || /-[0-9]*(?:SPK|SPEAK)\b/i.test(code)) {
    return 'SPEAKING';
  }
  if (/\b(storytelling|story|conversation)\b/i.test(name) || /-[0-9]*(?:STR|STT|STORY|CONVR)\b/i.test(code)) {
    return 'STORYTELLING';
  }
  if (/\bgrammar\s*for\s*speaking\b/i.test(name) || /-[0-9]*(?:GFS|GFORS)\b/i.test(code)) {
    return 'GFS';
  }
  if (/\bpronunciation\b/i.test(name) || /-[0-9]*(?:PRN|PRON|PRONC)\b/i.test(code)) {
    return 'PRONUNCIATION';
  }
  if (/\bgrammar\b/i.test(name) || /-[0-9]*(?:GRM|GRAM|GRMMR)\b/i.test(code)) {
    return 'GRAMMAR';
  }
  return 'GENERAL';
}

/**
 * Canonical SSOT Exam Slot Resolver for CBT tests -> Gradebook / Tutor Desk / Sheets slots.
 * Supports all TopsCore disciplines including Storytelling (STT), Vocabulary (VCB),
 * Grammar (GRM), Speaking (SPK), Basic English (BSC), GFS, and Pronunciation (PRN).
 *
 * @param {Object} testObj - Test metadata (or attempt-joined test object)
 * @param {string} targetDiscipline - e.g. 'VOCABULARY', 'STORYTELLING', 'STT', 'BASIC', 'GRAMMAR', 'SPEAKING', 'GFS', 'PRONUNCIATION'
 * @param {number|null} [targetStepLevel=null] - Optional Step Level (1, 2, 3) to prevent cross-level leakage
 * @param {Object} [options={}] - Optional overrides: { themeCode, levelNumber }
 * @returns {'PT'|'EX1'|'EX2'|'EX3'|'EX4'|null}
 */
export function resolveExamSlotFromTest(testObj, targetDiscipline, targetStepLevel = null, options = {}) {
  if (!testObj) return null;

  const normDisc = (d) => {
    const u = String(d || '').toUpperCase().trim();
    if (u === 'BASIC' || u === 'BASIC_ENGLISH' || u === 'BSC') return 'BASIC_ENGLISH';
    if (u === 'STR' || u === 'STT' || u === 'STORY' || u === 'STORYTELLING' || u === 'CONVR' || u === 'CONVERSATION') return 'STORYTELLING';
    if (u === 'VCB' || u === 'VOCAB' || u === 'VOCABULARY') return 'VOCABULARY';
    if (u === 'GRM' || u === 'GRAM' || u === 'GRAMMAR') return 'GRAMMAR';
    if (u === 'SPK' || u === 'SPEAK' || u === 'SPEAKING') return 'SPEAKING';
    if (u === 'PRN' || u === 'PRON' || u === 'PRONUNCIATION') return 'PRONUNCIATION';
    if (u === 'GFS') return 'GFS';
    return detectClassDiscipline(u);
  };

  const wantDisc = normDisc(targetDiscipline);
  const shell = String(testObj.shell_code || testObj.test_shell_code || '').toUpperCase();
  const title = String(testObj.title || testObj.test_title || '').toUpperCase();
  const className = String(testObj.classes?.name || '').toUpperCase();
  const classCode = String(testObj.classes?.code || '').toUpperCase();
  const tType = String(testObj.test_type || '').toUpperCase();
  const tSub = String(testObj.test_subtype || '').toUpperCase();
  const tCat = String(testObj.category || '').toUpperCase();
  const themeCode = String(options.themeCode || testObj.theme_code || testObj.payload?.theme_code || '').toUpperCase();

  // Exclude formative tasks/quizzes from exam slots
  if (tType === 'QUIZ' || /-TASK\b/.test(shell) || /\bTASK\b/.test(title)) {
    return null;
  }

  const isPreTest = shell.includes('PT') || title.includes('PLACEMENT') || title.includes('PRE-TEST') || title.includes('PRETEST') || tType === 'DIAGNOSTIC' || tCat === 'DIAGNOSTIC';
  const isExam = isPreTest || tType === 'EXAM' || tSub === 'EXAM' || tSub.includes('EXAM') || tCat === 'EXAM' || /\b(EXAM|MID|FINAL|EVALUATION)\b/.test(title) || /-(?:EX[1-4]|EXAM|[A-D]-EXAM)\b/.test(shell);
  if (!isExam) return null;

  // Match discipline (checks both class metadata and test shell_code/title, including STR / legacy STT)
  const testDisc = detectClassDiscipline({
    name: `${className} ${title}`,
    code: `${classCode} ${shell}`
  });
  if (wantDisc && wantDisc !== 'GENERAL' && testDisc !== wantDisc) {
    return null;
  }

  // Strict Step Level guard when targetStepLevel is provided
  if (targetStepLevel != null && Number(targetStepLevel) > 0) {
    let detectedLevel = options.levelNumber != null ? Number(options.levelNumber) : null;
    if (detectedLevel == null || isNaN(detectedLevel)) {
      const lvlMatch = `${classCode} ${shell} ${className} ${title}`.match(/(?:CAMP-|CMP-|STEP\s*|LEVEL\s*|LVL\s*)([1-3])(?:[A-Z]{2,6}|-|\b)|\b([1-3])(?:ST|ND|RD)\b/);
      if (lvlMatch) detectedLevel = Number(lvlMatch[1] || lvlMatch[2]);
    }
    if (detectedLevel != null && !isNaN(detectedLevel) && detectedLevel !== Number(targetStepLevel)) {
      return null;
    }
  }

  if (isPreTest) return 'PT';

  const combined = `${themeCode} ${shell} ${title}`;
  if (/\b(EX4|EXAM\s*4|T4|TH4|THEME\s*4|W4|WEEK\s*4)\b/.test(combined) || /-(?:EX4|D-EXAM)\b|EX4|T4|W4/.test(shell) || themeCode === 'D') return 'EX4';
  if (/\b(EX3|EXAM\s*3|T3|TH3|THEME\s*3|W3|WEEK\s*3)\b/.test(combined) || /-(?:EX3|C-EXAM)\b|EX3|T3|W3/.test(shell) || themeCode === 'C') return 'EX3';
  if (/\b(TELL\s*ME\s*WHAT\s*YOU\s*SEE)\b/.test(combined) || /BSC-A-EXAM|BAS-A-EXAM|1BSC-A|1BAS-A/.test(shell)) return 'EX1';
  if (/\b(EX2|EXAM\s*2|FINAL|100\s*QUESTIONS?|SELECTION|T2|TH2|THEME\s*2|U2|W2|WEEK\s*2)\b/.test(combined) || /-(?:EX2|B-EXAM)\b|EX2|T2|U2|W2|FINAL|BSC-B-EXAM|BAS-B-EXAM/.test(shell) || themeCode === 'B') return 'EX2';
  if (/\b(EX1|EXAM\s*1|MID|T1|TH1|THEME\s*1|U1|W1|WEEK\s*1)\b/.test(combined) || /-(?:EX1|A-EXAM)\b|EX1|T1|U1|W1|MID/.test(shell) || themeCode === 'A') return 'EX1';

  const ord = Number(testObj.display_order);
  if (ord >= 1 && ord <= 4) return `EX${ord}`;

  return null;
}

/**
 * Strict boolean guard: is this class exclusively for Vocabulary Vault?
 * @param {Object|string} classObjOrName
 * @returns {boolean}
 */
export function isVocabularyClass(classObjOrName) {
  return detectClassDiscipline(classObjOrName) === 'VOCABULARY';
}

/**
 * Strict boolean guard: is this class evaluated manually by tutors rather than online TopsCore CBT tests?
 * - All Speaking, Storytelling, Grammar, GFS, Pronunciation classes are MANUAL
 * - Vocabulary 1st & 2nd Step (Vocab 1 & 2) are MANUAL
 * - Vocabulary 3rd Step + Non-level Vocab + Basic English are CBT / SYSTEM
 * @param {Object|string} classObjOrName
 * @returns {boolean}
 */
export function isManualEvaluationClass(classObjOrName) {
  if (!classObjOrName) return false;
  const discipline = detectClassDiscipline(classObjOrName);
  if (discipline === 'BASIC_ENGLISH') return false; // Basic English uses CBT Module M1

  const name = typeof classObjOrName === 'string' ? classObjOrName : (classObjOrName.name || '');
  const code = typeof classObjOrName === 'object' ? (classObjOrName.code || '') : '';

  if (discipline === 'STORYTELLING' && (/\b2nd\b|level\s*2|-2(?:STT|STORY)/i.test(name) || /-2(?:STT|STORY)/i.test(code))) {
    return false; // Camp 2nd Storytelling uses System Monologue & Dialogue
  }

  if (discipline === 'VOCABULARY') {
    // Vocab 1st & 2nd Step are Manual; 3rd Step & Non-level TOP Vocab are System/CBT
    return /\b(1st|2nd)\b|level\s*[12]|-[12](?:VCB|VOCAB)/i.test(name) || /-[12](?:VCB|VOCAB)/i.test(code);
  }

  return true;
}

/**
 * Resolve dynamic per-component repetition targets (supports 7x7, 5x5, 3x6, 5x4, 1x1, 10x10, etc.).
 * Explicit words_reps / phrases_reps always take precedence over legacy single task_repetitions.
 */
export function resolveTaskRepTargets(testObj = null, classSettings = null) {
  const isUni = Boolean(
    testObj?.payload?.is_unified === true ||
    testObj?.category === 'unified' ||
    (testObj?.test_subtype && String(testObj.test_subtype).startsWith('UNIFIED'))
  );
  const isStoryOrDialogue = Boolean(
    testObj?.answer_type === 'monologue' ||
    testObj?.answer_type === 'dialogue' ||
    testObj?.payload?.answer_type === 'monologue' ||
    testObj?.payload?.answer_type === 'dialogue' ||
    testObj?.payload?.module === 'monologue' ||
    testObj?.payload?.module === 'dialogue'
  );
  const defaultRepFallback = isStoryOrDialogue
    ? 1
    : resolveProgramVocabDefaults(testObj?.shell_code || classSettings?.classCode || '').taskRepetitions;
  const rawBase = Number(
    testObj?.payload?.task_repetitions ??
    (isStoryOrDialogue ? 1 : classSettings?.taskRepetitions) ??
    defaultRepFallback
  ) || defaultRepFallback;
  const normalizedBase = (isUni && rawBase >= 14) ? Math.round(rawBase / 2) : Math.max(1, rawBase);

  const rawWords = testObj?.payload?.words_reps ?? classSettings?.wordsRepetitions ?? classSettings?.words_reps;
  const rawPhrases = testObj?.payload?.phrases_reps ?? classSettings?.phrasesRepetitions ?? classSettings?.phrases_reps;

  const wordsTarget = (rawWords != null && !isNaN(Number(rawWords)))
    ? Math.max(0, parseInt(rawWords, 10))
    : normalizedBase;
  const phrasesTarget = (rawPhrases != null && !isNaN(Number(rawPhrases)))
    ? Math.max(0, parseInt(rawPhrases, 10))
    : normalizedBase;

  return {
    wordsTarget,
    phrasesTarget,
    maxTarget: Math.max(1, wordsTarget, phrasesTarget),
    label: `${wordsTarget}×${phrasesTarget}`
  };
}

/**
 * Returns true when a test or class is strictly Words-Only (zero Phrases component),
 * preventing phantom PHR cards/options on Words-Only vocabularies (SHRT/EVNK/TPTC) or phrases_reps=0 tests.
 */
export function isWordsOnlyTestOrClass(testObj = null, classObj = null) {
  const code = String(
    classObj?.code || classObj?.shell_code || testObj?.shell_code || ''
  ).toUpperCase();
  if (/^(SHRT|EVNK|TPTC)-(VOCAB|VCB)/.test(code)) {
    return true;
  }
  const pReps = testObj?.payload?.phrases_reps;
  if (pReps != null && !isNaN(Number(pReps)) && Number(pReps) === 0) {
    return true;
  }
  if (testObj?.payload?.category === 'words' && !testObj?.payload?.is_unified) {
    return true;
  }
  const qs = testObj?.questions || testObj?.payload?.questions;
  if (Array.isArray(qs) && qs.length > 0) {
    const hasPhr = qs.some(q => {
      const cat = String(q?.category || q?.section || q?.word_type || q?.type || '').toLowerCase();
      return ['phrases', 'phrase', 'expression', 'idiom', 'proverb'].includes(cat);
    });
    if (!hasPhr) return true;
  }
  return false;
}

/**
 * Single Source of Truth (SSOT) for a test's component capabilities.
 * Guarantees `isUnified` is true ONLY when both Words and Phrases components exist.
 */
export function resolveTestCapabilities(testObj = null, classObj = null, classSettings = null) {
  const { wordsTarget, phrasesTarget: rawPhrasesTarget, maxTarget } = resolveTaskRepTargets(testObj, classSettings);
  const wordsOnly = isWordsOnlyTestOrClass(testObj, classObj);
  const isVocab = isVocabularyClass(classObj || testObj);
  const rawUnified = Boolean(
    (testObj?.payload?.is_unified === true ||
     testObj?.payload?.category === 'unified' ||
     testObj?.category === 'unified' ||
     (testObj?.test_subtype && String(testObj.test_subtype).startsWith('UNIFIED'))) &&
    testObj?.payload?.has_phrases !== false &&
    testObj?.payload?.is_unified !== false &&
    testObj?.payload?.category !== 'words'
  );

  if (wordsOnly) {
    return {
      hasWords: true,
      hasPhrases: false,
      isUnified: false,
      wordsTarget,
      phrasesTarget: 0,
      maxTarget: Math.max(1, wordsTarget)
    };
  }

  if (!isVocab && !rawUnified) {
    return {
      hasWords: false,
      hasPhrases: false,
      isUnified: false,
      wordsTarget,
      phrasesTarget: 0,
      maxTarget
    };
  }

  const hasPhrases = rawUnified || Boolean(
    testObj?.payload?.category === 'phrases' ||
    testObj?.payload?.has_phrases === true ||
    /PHRASE/i.test(testObj?.shell_code || testObj?.title || '')
  );
  const hasWords = rawUnified || !hasPhrases || Boolean(
    testObj?.payload?.category === 'words' ||
    /WORDS/i.test(testObj?.shell_code || testObj?.title || '')
  );

  return {
    hasWords,
    hasPhrases,
    isUnified: rawUnified && hasWords && hasPhrases,
    wordsTarget,
    phrasesTarget: hasPhrases ? rawPhrasesTarget : 0,
    maxTarget: hasPhrases ? maxTarget : Math.max(1, wordsTarget)
  };
}

/**
 * Resolve expected question capacities (Words, Phrases, Full Unified) for a Vocab Exam theme.
 * Theme A = 160W / 40P (200 Full)
 * Theme B = 320W / 80P (400 Full)
 * Theme C = 480W / 120P (600 Full)
 * Theme D = 640W / 160P (800 Full)
 *
 * @param {Object} [testOrMeta] Test metadata object (with payload/shell_code/title)
 * @param {Object} [attempt] Optional attempt fallback (may carry .tests or .test_shell_code)
 * @returns {{ themeCode: string, expW: number, expP: number, expFull: number }}
 */
export function resolveVocabExamThemeCapacities(testOrMeta, attempt = null) {
  const src = testOrMeta || attempt?.tests || {};
  const rawTc = String(
    src?.payload?.theme_code ||
    src?.theme_code ||
    (String(src?.shell_code || attempt?.test_shell_code || '').match(/-(?:[0-9]*)([A-D])(?:-|$)/i)?.[1]) ||
    (String(src?.title || attempt?.test_title || '').match(/\bExam\s+([A-D])\b/i)?.[1]) ||
    'A'
  ).toUpperCase();
  const expW = rawTc === 'B' ? 320 : rawTc === 'C' ? 480 : rawTc === 'D' ? 640 : 160;
  const expP = expW / 4;
  return { themeCode: rawTc, expW, expP, expFull: expW + expP };
}

/**
 * Single Source of Truth (SSOT) for decomposing a Unified Exam attempt into Words & Phrases
 * using theme-aware capacities (A: 160/40, B: 320/80, C: 480/120, D: 640/160).
 * Prevents discrepancies between Next Assignment Hero, TESTS tab, Leaderboard, and Class Hub.
 *
 * @param {Object} attempt Attempt row from DB
 * @param {Object} [opts]
 * @param {Object} [opts.test] Optional test metadata object for theme capacity resolution
 * @param {boolean} [opts.isRemedialOverride=false] Additional remedial flag (e.g. from test-level remedial map)
 * @param {string} [opts.sectionHint] Optional pre-classified section ('words' | 'phrases')
 * @returns {{ wordsPct: number|null, phrasesPct: number|null, wordsPts: number|null, phrasesPts: number|null, isFull200Q: boolean }}
 */
export function resolveUnifiedExamAttemptBreakdown(attempt, opts = {}) {
  if (!attempt) return { wordsPct: null, phrasesPct: null, wordsPts: null, phrasesPts: null, isFull200Q: false };
  const isRem = Boolean(attempt.is_remedial_unlocked || attempt.is_remedial || opts.isRemedialOverride);
  const isForgiven = Boolean(attempt.is_forgiven);
  const tQ = Number(attempt.total_questions || 0);
  const fr = String(attempt.forgiven_reason || '');
  const { expW, expP } = resolveVocabExamThemeCapacities(opts.test, attempt);

  const rawExplicitSec = attempt?.payload?.section || attempt?.payload?.subtype || attempt?.payload?.component || attempt?.test_section || attempt?.section;
  const explicitSecStr = rawExplicitSec ? String(rawExplicitSec).toLowerCase() : '';
  const isExplicitWords = fr.includes('[SECTION: WORDS]') || explicitSecStr.includes('word') || explicitSecStr === 'wrd';
  const isExplicitPhrases = fr.includes('[SECTION: PHRASES]') || explicitSecStr.includes('phrase') || explicitSecStr === 'phr';
  const isTaggedWords = isExplicitWords || (tQ <= expW && opts.sectionHint === 'words');
  const isTaggedPhrases = isExplicitPhrases || (tQ <= expW && opts.sectionHint === 'phrases');

  // Full Unified Attempt: only when NOT section-tagged AND total_questions exceeds single-section Words capacity (expW)
  if (!isTaggedWords && !isTaggedPhrases && tQ > expW) {
    const rawScore = Number(attempt.score ?? attempt.correct_count ?? 0);
    const wSc = Math.min(expW, Math.round(rawScore));
    const rawWPct = expW > 0 ? (wSc / expW) * 100 : 0;
    const wordsPct = isRem ? Math.min(rawWPct, 60.0) : rawWPct;

    let phrasesPct = null;
    let phrasesPts = null;
    if (rawScore > expW || isForgiven) {
      phrasesPts = Math.min(expP, Math.round(Math.max(0, rawScore - expW)));
      const rawPPct = isForgiven && rawScore <= expW ? 60.0 : (expP > 0 ? (phrasesPts / expP) * 100 : 0);
      phrasesPct = isRem ? Math.min(rawPPct, 60.0) : rawPPct;
    }

    return { wordsPct, phrasesPct, wordsPts: wSc, phrasesPts, isFull200Q: true };
  }

  let rawPct = parseFloat(attempt.effective_score != null ? attempt.effective_score : (attempt.percentage ?? 0));
  if (tQ > 0 && attempt.score != null && !isForgiven && !/MANUAL_OVERRIDE/i.test(fr)) {
    const computedPct = (Number(attempt.score) / tQ) * 100;
    if (Math.abs(computedPct - rawPct) > 0.5) {
      rawPct = computedPct;
    }
  }
  const effPct = isRem ? Math.min(rawPct, 60.0) : rawPct;
  const sec = isTaggedPhrases
    ? 'phrases'
    : (isTaggedWords ? 'words' : (tQ > 0 && tQ <= expP ? 'phrases' : 'words'));

  if (sec === 'phrases') {
    const pPts = tQ === expP ? Math.round(Number(attempt.score ?? 0)) : Math.round(expP * (effPct / 100));
    return { wordsPct: null, phrasesPct: effPct, wordsPts: null, phrasesPts: pPts, isFull200Q: false };
  }

  const wPts = tQ === expW ? Math.round(Number(attempt.score ?? 0)) : Math.round(expW * (effPct / 100));
  return { wordsPct: effPct, phrasesPct: null, wordsPts: wPts, phrasesPts: null, isFull200Q: false };
}

// ── EXAM RULES & FINAL EVALUATION SSOT ENGINE ──
export {
  EXAM_RULES_SCHEMA,
  getCertificatePredicate,
  calculateWeeklyVocabPercentage,
  calculateStepVocabAverage,
  calculateSubjectCompositeScore,
  calculateMainExaminerScore,
  calculateSpeakingTutorScore,
  generateStudentCertificateTranscript
} from './admin/exam-rules-engine.js?v=20270101_v735';

/**
 * Component-specific Certificate Predicate SSOT (per CEC LEMBAR NILAI EXAM):
 * - SPEAKING: 0–25 point scale (<=5 LESS, <=10 ENOUGH, <=15 GOOD, <=20 VERY GOOD, <=25 EXCELLENT)
 * - PRONUNCIATION: 0–100% scale with <=95 VERY GOOD, 96–100 EXCELLENT
 * - PRACTICE / VOCABULARY / GRAMMAR / FINAL: 0–100% scale (<=60 LESS, <=70 ENOUGH, <=80 GOOD, <=90 VERY GOOD, <=100 EXCELLENT)
 */
export function getCertificateComponentPredicate(value, componentType = 'GENERAL') {
  const num = Number(value);
  if (value === null || value === undefined || value === '' || isNaN(num)) return '—';
  const t = String(componentType || 'GENERAL').toUpperCase();
  if (t === 'SPEAKING') {
    if (num <= 5) return 'LESS';
    if (num <= 10) return 'ENOUGH';
    if (num <= 15) return 'GOOD';
    if (num <= 20) return 'VERY GOOD';
    return 'EXCELLENT';
  }
  if (t === 'PRONUNCIATION') {
    if (num <= 60) return 'LESS';
    if (num <= 70) return 'ENOUGH';
    if (num <= 80) return 'GOOD';
    if (num <= 95) return 'VERY GOOD';
    return 'EXCELLENT';
  }
  if (num <= 60) return 'LESS';
  if (num <= 70) return 'ENOUGH';
  if (num <= 80) return 'GOOD';
  if (num <= 90) return 'VERY GOOD';
  return 'EXCELLENT';
}

export function getCertificatePredicateColor(predicate) {
  const p = String(predicate || '').toUpperCase().trim();
  if (p === 'EXCELLENT') return 'var(--grade-a, #22c55e)';
  if (p === 'VERY GOOD') return 'var(--grade-b)';
  if (p === 'GOOD') return 'var(--grade-c, #facc15)';
  if (p === 'ENOUGH') return 'var(--grade-d, #f47c2d)';
  if (p === 'LESS') return 'var(--grade-e, #ef4444)';
  return '#94a3b8';
}

/**
 * Preferred per-question pacing (seconds) for Vocabulary modes (SSOT).
 * Spoken: 15s Words / 20s Phrases
 * Recognition (selection/multiple_choice): 10s Words / 15s Phrases
 * Written: 20s Words / 30s Phrases
 */
export function getVocabDefaultPaceSeconds(answerType = 'spoken', category = 'words') {
  const ans = String(answerType || 'spoken').toLowerCase().trim();
  const isPhrase = String(category || 'words').toLowerCase().includes('phrase');
  if (ans === 'written') {
    return isPhrase ? 30 : 20;
  }
  if (ans === 'selection' || ans === 'recognition' || ans === 'multiple_choice' || ans === 'mc') {
    return isPhrase ? 15 : 10;
  }
  return isPhrase ? 20 : 15;
}

/**
 * Preferred Vocabulary defaults per program (overridable dynamically via class_test_settings).
 * - CEC & Evnikom: Drill 3x60 (spoken), Exam 60% (recognition), Remedial 60% (-20% penalty, written)
 * - Tamata & Sheraton: Drill 1x60 (spoken), Exam 60% (recognition), Remedial 60% (-20% penalty, written)
 */
export function resolveProgramVocabDefaults(programOrClassCode = '') {
  const code = String(programOrClassCode || '').toUpperCase().trim();
  const isSingleRepProgram = /^(SHRT|TPTC)\b|SHERATON|TAMATA/.test(code);
  const taskRepetitions = isSingleRepProgram ? 1 : 3;
  return {
    taskRepetitions,
    taskMinScore: 60,
    examMinScore: 60,
    remedialMinScore: 60,
    wordsTaskAnswer: 'spoken',
    phrasesTaskAnswer: 'spoken',
    wordsTaskPace: 15,
    phrasesTaskPace: 20,
    wordsExamAnswer: 'selection',
    phrasesExamAnswer: 'selection',
    wordsExamPace: 10,
    phrasesExamPace: 15,
    wordsRemedialAnswer: 'written',
    phrasesRemedialAnswer: 'written',
    wordsRemedialPace: 20,
    phrasesRemedialPace: 30,
    examNoBacktrack: true,
    remedialNoBacktrack: true
  };
}

/**
 * Computes a deterministic pair-group key for a test so paired tests
 * (e.g., Vocabulary Words + Phrases in the same Topic or Theme Exam)
 * are treated as a single sequential unit for prerequisite chaining.
 * @param {object} test
 * @returns {string}
 */
export function getTestPairGroupKey(test) {
  if (!test) return '';
  const isEx = isWeeklyExam(test) || isExam(test);
  const cat = String(test.payload?.category || '').toLowerCase();
  if (cat === 'unified') return `SINGLE:${test.id}`;

  const isWords = cat === 'words' || /\bwords\b/i.test(test.title || '') || /VOCAB/i.test(test.shell_code || '');
  const isPhrases = cat === 'phrases' || /\bphrases?\b/i.test(test.title || '') || /PHRASE/i.test(test.shell_code || '');

  if (isWords || isPhrases) {
    const theme = String(
      test.payload?.theme_code ||
      (test.shell_code ? test.shell_code.replace(/^[0-9]+/, '').charAt(0) : '')
    ).toUpperCase().trim();
    const topic = isEx
      ? '__EXAM__'
      : String(
          test.payload?.topic_code ||
          (test.shell_code ? test.shell_code.split('-')[0].replace(/^[0-9]+/, '') : '')
        ).toUpperCase().trim();
    if (theme && topic) {
      return `PAIR:${isEx ? 'EXAM' : 'TASK'}:${theme}:${topic}`;
    }
  }
  return `SINGLE:${test.id}`;
}

export function isPrerequisiteExempt(test) {
  if (!test) return false;
  return Boolean(
    test.payload?.no_prerequisites === true ||
    test.payload?.is_standalone_tryout === true ||
    isPretest(test) ||
    isVocabQuiz(test) ||
    String(test.category || test.payload?.tier || '').toUpperCase() === 'TRYOUT' ||
    String(test.shell_code || test.payload?.shell_code || '').toUpperCase().startsWith('TRYOUT-')
  );
}

/**
 * Resolves the effective prerequisite test(s) for a given test.
 * - Supports 'auto' (default): follows display_order among PUBLISHED non-standalone
 *   tests in the same class/level, automatically skipping DRAFT/deleted tests and
 *   treating paired tests (Words + Phrases) as a single unit.
 * - Supports 'manual': uses explicit prerequisite_test_id, automatically falling back
 *   to the nearest previous PUBLISHED test/pair if the chosen test is DRAFT/deleted.
 * - Supports 'none' or standalone/exempt tests: returns [].
 *
 * @param {object} targetTest
 * @param {Array<object>} allTestsInScope
 * @returns {{ mode: 'auto'|'manual'|'none'|'exempt', prerequisites: Array<object>, isAuto: boolean }}
 */
export function resolveEffectivePrerequisites(targetTest, allTestsInScope = []) {
  if (!targetTest) {
    return { mode: 'exempt', prerequisites: [], isAuto: false };
  }
  const explicitMode = targetTest.payload?.prerequisite_mode;
  if (isPrerequisiteExempt(targetTest)) {
    return { mode: 'exempt', prerequisites: [], isAuto: false };
  }
  if (explicitMode === 'none') {
    return { mode: 'none', prerequisites: [], isAuto: false };
  }

  const scoped = (allTestsInScope || []).filter(t => {
    if (!t || t.deleted_at) return false;
    if (targetTest.class_id && t.class_id && t.class_id !== targetTest.class_id) return false;
    if (targetTest.level_id && t.level_id && t.level_id !== targetTest.level_id) return false;
    if (isPrerequisiteExempt(t)) return false;
    return true;
  });

  if (!scoped.some(t => t.id === targetTest.id)) {
    scoped.push(targetTest);
  }

  scoped.sort((a, b) => {
    const oA = Number(a.display_order ?? 999);
    const oB = Number(b.display_order ?? 999);
    if (oA !== oB) return oA - oB;
    const cA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const cB = b.created_at ? new Date(b.created_at).getTime() : 0;
    if (cA !== cB) return cA - cB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  // Group into ordered units (paired tests share one group)
  const groups = [];
  const groupByKey = new Map();
  const groupIndexByTestId = new Map();

  for (const t of scoped) {
    const key = getTestPairGroupKey(t);
    let grp = groupByKey.get(key);
    if (!grp) {
      grp = { key, tests: [] };
      groupByKey.set(key, grp);
      groups.push(grp);
    }
    grp.tests.push(t);
  }

  groups.forEach((grp, idx) => {
    grp.tests.forEach(t => groupIndexByTestId.set(t.id, idx));
  });

  const findNearestPublishedBeforeGroup = (startGroupIdx) => {
    for (let i = startGroupIdx - 1; i >= 0; i--) {
      const pubTests = groups[i].tests.filter(
        t => String(t.status || '').toUpperCase() === 'PUBLISHED'
      );
      if (pubTests.length > 0) return pubTests;
    }
    return [];
  };

  if (explicitMode === 'manual') {
    let currId = targetTest.prerequisite_test_id || targetTest.prerequisite_id || null;
    if (!currId) {
      return { mode: 'manual', prerequisites: [], isAuto: false };
    }
    const visited = new Set([targetTest.id]);
    let lastValidGroupIdx = groupIndexByTestId.get(targetTest.id) ?? 0;

    while (currId && !visited.has(currId)) {
      visited.add(currId);
      const currTest = scoped.find(t => t.id === currId);
      if (!currTest) break;
      const gIdx = groupIndexByTestId.get(currTest.id);
      if (gIdx !== undefined) lastValidGroupIdx = gIdx;

      if (String(currTest.status || '').toUpperCase() === 'PUBLISHED') {
        const grp = groups[gIdx];
        if (grp && grp.key.startsWith('PAIR:')) {
          const pubPeers = grp.tests.filter(
            t => String(t.status || '').toUpperCase() === 'PUBLISHED'
          );
          return { mode: 'manual', prerequisites: pubPeers, isAuto: false };
        }
        return { mode: 'manual', prerequisites: [currTest], isAuto: false };
      }

      // Referenced test is DRAFT: follow its prerequisite chain or fall back by order
      currId = currTest.prerequisite_test_id || currTest.prerequisite_id || null;
    }

    // Fallback: nearest previous PUBLISHED group before the drafted manual target
    const fallbackPub = findNearestPublishedBeforeGroup(lastValidGroupIdx);
    return { mode: 'manual', prerequisites: fallbackPub, isAuto: false };
  }

  // Default ('auto'): walk backward from target test's group to nearest PUBLISHED group
  const targetGroupIdx = groupIndexByTestId.get(targetTest.id) ?? 0;
  const autoPrereqs = findNearestPublishedBeforeGroup(targetGroupIdx);
  return { mode: 'auto', prerequisites: autoPrereqs, isAuto: true };
}




