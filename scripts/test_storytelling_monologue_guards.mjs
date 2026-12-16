import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const testJs = fs.readFileSync(path.join(ROOT, 'js/test.js'), 'utf8');
const evalJs = fs.readFileSync(path.join(ROOT, 'js/storytelling-eval.js'), 'utf8');
const edgeTs = fs.readFileSync(path.join(ROOT, 'supabase/functions/speech-evaluation/index.ts'), 'utf8');

// 1. renderMonologue must NOT reference undeclared `idx` (must use `questionIdx`)
const monoStart = testJs.indexOf('function renderMonologue(');
const monoEnd = testJs.indexOf('function persistLocalBuffer(');
assert.ok(monoStart !== -1 && monoEnd > monoStart, 'renderMonologue block must exist in js/test.js');
const monoBody = testJs.slice(monoStart, monoEnd);
const badIdxRefs = monoBody.split('\n').filter((line) => /\bidx\b/.test(line));
assert.equal(badIdxRefs.length, 0, `renderMonologue must not reference undeclared idx: ${badIdxRefs.join(' | ')}`);

// 2. renderMonologue must invoke speech-evaluation quick_check with audio_base64 and flush in doSubmit
assert.match(testJs, /transcribeMonologueAudioBlob/, 'transcribeMonologueAudioBlob helper must exist');
assert.match(testJs, /const sb = await getSupabase\(\)/, 'transcribeMonologueAudioBlob must resolve sb via getSupabase()');
assert.match(testJs, /mode:\s*['"]quick_check['"]/, 'quick_check mode must be invoked for recorded audio');
assert.match(testJs, /audio_base64:\s*audioPayload\.base64/, 'audio_base64 must be forwarded to speech-evaluation');
assert.match(testJs, /await\s+flushPendingMonologueTranscriptions\(\)/, 'doSubmit must flush pending transcriptions before submit');

// 3. activeMonoIdx must respect _monoReRecordMode so clicking answered rows works
assert.match(testJs, /!window\._monoReRecordMode/, 'activeMonoIdx must respect _monoReRecordMode');
assert.doesNotMatch(testJs, /student\?\.(?:name|institution_code|program_name|batch_name)/, 'archiveAudioToDrive must use session?. instead of undefined student?.');
assert.match(testJs, /studentNis:\s*stNis/, 'archiveAudioToDrive must pass studentNis for sorted Drive filenames');
assert.match(testJs, /session\?\.student_name/, 'archiveAudioToDrive must read session?.student_name');
const gasJs = fs.readFileSync(path.join(ROOT, 'scripts/gas/Code.js'), 'utf8');
assert.match(gasJs, /'yyyyMMdd'/, 'GAS handleUploadAudio_ must format dates as compact YYYYMMDD');
assert.match(gasJs, /topicFolder/, 'GAS handleUploadAudio_ must create nested topicFolder and studentFolder');

// 4. Placeholder [Audio Recorded ...] must be stripped in both storytelling-eval.js and speech-evaluation/index.ts
assert.match(evalJs, /\\\[Audio Recorded\[/, 'storytelling-eval.js must strip [Audio Recorded...] placeholders');
assert.match(edgeTs, /\\\[Audio Recorded\[/, 'speech-evaluation/index.ts must strip [Audio Recorded...] placeholders');

// 5. speech-evaluation/index.ts must support GEMINI_API_KEYS rotation
assert.match(edgeTs, /GEMINI_API_KEYS/, 'speech-evaluation/index.ts must support GEMINI_API_KEYS rotation');

// 6. Dialogue (conversation-room.js + conversation-eval.js) must record localStream audio and pass mode: 'dialogue'
const convRoomJs = fs.readFileSync(path.join(ROOT, 'js/conversation-room.js'), 'utf8');
const convEvalJs = fs.readFileSync(path.join(ROOT, 'js/conversation-eval.js'), 'utf8');
assert.match(convRoomJs, /_ensureDialogueAudioRecorder/, 'conversation-room.js must record localStream audio via MediaRecorder');
assert.match(convRoomJs, /audio_base64:\s*audioPayload\?\.base64/, 'conversation-room.js must forward audio_base64 to evaluateAndSaveConversation');
assert.match(convEvalJs, /mode:\s*['"]dialogue['"]/, 'conversation-eval.js must pass mode: dialogue to speech-evaluation');

console.log('PASS: Storytelling Monologue & Dialogue regression guards verified.');
