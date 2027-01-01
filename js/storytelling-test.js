// TopsCore LMS — Dedicated Storytelling Test Engine (storytelling_test.html)
// Strictly isolated from Vocabulary/Grammar/Basic English (test.html).
// Handles ONLY two Storytelling modes: Monologue & Dialogue (via js/dialogue-room.js).
// Zero-Egress Anti-Cheat powered by shared SSOT: js/anti-cheat.js.

import { startTest, submitTest, resolveActiveTestSession } from './api.js?v=20270101_v735';
import { requireStudentSession } from './session.js?v=20270101_v735';
import { showToast, showLoading, hideLoading, escapeHtml, applyInstitutionTheme } from './app.js?v=20270101_v735';
import { startCountdown } from './timer.js?v=20270101_v735';
import { createCompressedAudioRecorder } from './speech.js?v=20270101_v735';
import { getSupabase } from './supabase.js?v=20270101_v735';
import { requestScreenWakeLock, releaseScreenWakeLock, bindWakeLockGestures } from './wake-lock.js?v=20270101_v735';
import { formatTestDisplay } from './grading.js?v=20270101_v735';
import { createAntiCheatController } from './anti-cheat.js?v=20270101_v735';
import { createSubmitAnalysisOverlay } from './submit-overlay.js?v=20270101_v735';

const params = new URLSearchParams(window.location.search);
const testId = params.get('id') || params.get('test_id') || '';
const instParam = (params.get('inst') || params.get('tenant') || '').trim().toUpperCase();
const urlMode = params.get('monologue') === '1'
  ? 'monologue'
  : (params.get('dialogue') === '1' ? 'dialogue' : '');

const MIN_MONOLOGUE_SECONDS = 30;

function withInstQuery(url) {
  const inst = instParam === 'TOP' || instParam === 'CEC'
    ? instParam
    : (String(session?.institution_name || 'CEC').trim().toUpperCase() === 'TOP' ? 'TOP' : 'CEC');
  return `${url}${url.includes('?') ? '&' : '?'}inst=${encodeURIComponent(inst)}`;
}

const session = requireStudentSession();
if (!session) throw new Error('Not authenticated');
applyInstitutionTheme(session.institution_name);

let testData = null;
let attemptData = null;
let answerRows = [];
let answeredMap = {};
let activeIdx = 0;
let isTestActive = false;
let isRecording = false;
let recorderHandle = null;
let recTimer = null;
let recElapsedSec = 0;
let timerController = null;
let dialogueApp = null;
let antiCheat = null;

function setHeaderIdentity() {
  const avatar = document.getElementById('test-student-avatar');
  if (!avatar) return;
  if (session.photo_url) {
    avatar.src = session.photo_url;
    avatar.setAttribute('referrerpolicy', 'no-referrer');
  }
  avatar.alt = session.student_name || 'Student';
}

function setHeaderTitle(titleObj, fallbackTitle, fallbackSub) {
  const titleEl = document.getElementById('test-main-title');
  const subEl = document.getElementById('test-title-sub');
  const l1 = titleObj?.line1 || String(fallbackTitle || 'STORYTELLING').toUpperCase();
  const l2 = titleObj?.line2 || String(fallbackSub || '').toUpperCase();
  if (titleEl) {
    titleEl.textContent = l1;
    titleEl.setAttribute('title', titleObj?.fullTitle || fallbackTitle || 'STORYTELLING');
  }
  if (subEl) {
    subEl.textContent = l2;
    subEl.setAttribute('title', l2);
  }
}

function createSubmissionOverlay(rows, isAuto = false) {
  return createSubmitAnalysisOverlay(rows, {
    overlayId: 'story-submit-overlay',
    isAuto,
    title: isAuto ? 'Auto-submitting Storytelling Test…' : 'Analyzing Storytelling Test…',
  });
}

function loadCssOnce(href) {
  const base = href.split('?')[0];
  if (document.querySelector(`link[href^="${base}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

function initSharedAntiCheat() {
  antiCheat = createAntiCheatController({
    storageKey: () => `topscore_strikes_${attemptData?.id || testId || 'storytelling'}`,
    overlayId: 'cheat-overlay',
    returnLabel: 'RETURN TO TEST',
    lockBackButton: true,
    isActive: () => isTestActive,
    isMicActive: () => isRecording || Boolean(dialogueApp?.isRecording),
    onAutoSubmit: () => {
      submitStorytelling(true);
    },
  });
}

// ─── MODE 1: DIALOGUE (Uses existing js/dialogue-room.js cleanly) ─────────────────────────────────
async function bootDialogueMode() {
  loadCssOnce('css/components/avatars.min.css');
  loadCssOnce('css/dialogue.min.css?v=20261231_v733');
  document.body.classList.add('conv-embedded-mode');

  const fmt = formatTestDisplay(testData);
  setHeaderTitle(fmt, testData?.title || 'DIALOGUE', testData?.payload?.theme || 'DIALOGUE');
  const syncEl = document.getElementById('sync-status-text');
  if (syncEl) syncEl.textContent = 'Live';

  const mainEl = document.getElementById('test-main');
  if (mainEl) {
    mainEl.innerHTML = `
      <section class="conv-prompts-col" id="conv-card-prompts">
        <div id="conv-waiting-banner" class="conv-waiting-banner" style="display:none;"></div>
        <div id="conv-locked-prompts-area" style="display:none;flex-direction:column;gap:10px;flex-shrink:0;">
          <h2 class="conv-topic-title" id="conv-topic-title" style="display:none;">Topic</h2>
          <p class="conv-topic-desc" id="conv-topic-desc" style="display:none;"></p>
          <div class="conv-stage-instructions">
            <span class="conv-stage-badge" id="current-stage-badge" style="display:none;"></span>
            <h3 class="conv-stage-headline" id="current-stage-title" style="display:none;"></h3>
            <ul class="conv-stage-guidelines" id="current-stage-guidelines"></ul>
          </div>
          <div class="conv-vocab-cloud">
            <div class="conv-vocab-title" id="conv-vocab-title">Target Vocab:</div>
            <div class="conv-vocab-chips" id="conv-vocab-chips"></div>
          </div>
        </div>
        <div class="conv-transcript-wrap" id="transcript-feed" style="padding:0;overflow-y:auto;border-radius:10px;"></div>
      </section>
    `;
  }

  const bottomContainer = document.querySelector('#fixed-bottom-area .test-bottom-container');
  if (bottomContainer) {
    bottomContainer.innerHTML = `
      <div id="conv-speaker-buttons" class="conv-speaker-buttons"></div>
      <div class="conv-panel-right" id="conv-panel-right" style="display:none;width:100%;">
        <button id="btn-end-session" class="conv-btn conv-btn-submit-modern" style="display:none;width:100%;">
          <span>Submit</span>
        </button>
      </div>
    `;
  }

  if (!document.getElementById('lobby-modal')) {
    const modal = document.createElement('div');
    modal.id = 'lobby-modal';
    modal.className = 'conv-modal-overlay';
    modal.style.display = 'none';
    modal.innerHTML = `
      <div class="conv-modal-box">
        <div class="conv-modal-header title-area">
          <h2 class="conv-modal-title" id="lobby-modal-title">DIALOGUE</h2>
        </div>
        <div class="conv-modal-body" style="gap:10px;">
          <div id="conv-pool-panel" class="conv-pool-panel">
            <div class="conv-pool-header-row">
              <span id="pool-status-text" class="conv-pool-status">Waiting Room</span>
              <span id="pool-countdown" class="conv-pool-timer">02:00</span>
            </div>
            <div id="pool-members-list" class="conv-pool-grid"></div>
            <div id="pool-pairing-stage" class="conv-pairing-stage" style="display:none;"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  const { DialogueRoomApp } = await import('./dialogue-room.js?v=20270101_v735');
  dialogueApp = new DialogueRoomApp();
  window.dialogueRoomApp = dialogueApp;
  window.conversationRoomApp = dialogueApp;

  isTestActive = true;
  initSharedAntiCheat();
  requestScreenWakeLock().catch(() => {});

  await dialogueApp.init({
    embeddedInTestRoom: true,
    testId,
    attemptId: attemptData?.id || null,
    testMeta: testData,
    studentSession: session,
    onCreateOverlay: (rows, isAuto) => createSubmissionOverlay(rows, isAuto),
    onBeforeRedirect: () => {
      isTestActive = false;
      releaseScreenWakeLock();
      antiCheat?.destroy();
    },
    formatResultUrl: (resolvedId) => withInstQuery(`result.html?attempt_id=${encodeURIComponent(resolvedId)}&analyzing=1`),
    onSubmit: async () => {
      await submitStorytelling(false);
    },
  });
  hideLoading();
}

// ─── MODE 2: MONOLOGUE (Clean, dedicated sequential table + 16 kbps Opus transient audio) ────────
function getQuestionPrompt(row, idx) {
  const snap = row?.question_snapshot || {};
  return String(snap.prompt || snap.question || snap.topic_snapshot || snap.text || `Question ${idx + 1}`).trim();
}

function formatMmSs(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function renderMonologueUI() {
  const main = document.getElementById('test-main');
  if (!main) return;
  main.classList.add('monologue-mode');

  const doneCount = answerRows.filter(r => Boolean(answeredMap[r.id])).length;
  const allDone = answerRows.length > 0 && doneCount >= answerRows.length;

  const rowsHtml = answerRows.map((row, i) => {
    const prompt = getQuestionPrompt(row, i);
    const done = Boolean(answeredMap[row.id]);
    const isActive = i === activeIdx;
    const rowUnlocked = i === 0 || Boolean(answeredMap[answerRows[i - 1]?.id]) || done;
    const cls = isActive ? 'is-active' : (done ? 'is-done' : (rowUnlocked ? '' : 'is-locked'));
    const statusText = done ? '✓' : (isActive ? '●' : (rowUnlocked ? '—' : 'Locked'));
    return `
      <tr class="mono-row ${cls}" data-mono-idx="${i}" ${rowUnlocked && !isRecording ? 'style="cursor:pointer;"' : ''}>
        <td style="width:40px;text-align:center;font-weight:var(--fw-strong);">${i + 1}</td>
        <td style="padding:10px;font-size:14px;line-height:1.4;">${escapeHtml(prompt)}</td>
        <td style="width:60px;text-align:center;font-weight:var(--fw-title);color:${done ? 'var(--grade-a)' : (isActive ? 'var(--grade-e)' : 'var(--clr-muted)')};">${statusText}</td>
      </tr>
    `;
  }).join('');

  main.innerHTML = `
    <div style="background:#ffffff;color:#111827;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;height:100%;">
      <div style="overflow-y:auto;flex:1;">
        <table style="width:100%;border-collapse:collapse;">
          <thead style="position:sticky;top:0;background:var(--hdr-dark, #111111);color:#ffffff;height:40px;z-index:2;">
            <tr>
              <th style="width:40px;font-size:12px;">NO</th>
              <th style="text-align:left;padding:0 10px;font-size:12px;">QUESTIONS</th>
              <th style="width:60px;font-size:12px;">STATUS</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;

  main.querySelectorAll('tr[data-mono-idx]').forEach((tr) => {
    tr.addEventListener('click', () => {
      if (isRecording) return;
      const idx = Number(tr.getAttribute('data-mono-idx'));
      const unlocked = idx === 0 || Boolean(answeredMap[answerRows[idx - 1]?.id]) || Boolean(answeredMap[answerRows[idx]?.id]);
      if (!unlocked) return;
      activeIdx = idx;
      renderMonologueUI();
    });
  });

  const bottomContainer = document.querySelector('#fixed-bottom-area .test-bottom-container');
  if (bottomContainer) {
    const label = isRecording
      ? `■ STOP (${formatMmSs(recElapsedSec)} / ${formatMmSs(MIN_MONOLOGUE_SECONDS)})`
      : (allDone ? '✔ SUBMIT MONOLOGUE' : `● RECORD Q${activeIdx + 1}`);
    const bg = isRecording ? 'var(--grade-e)' : (allDone ? 'var(--grade-a)' : 'var(--hdr-dark, #111111)');
    bottomContainer.innerHTML = `
      <div style="display:flex;gap:10px;width:100%;align-items:center;">
        <button id="btn-mono-primary" type="button" style="flex:1;height:50px;border:none;border-radius:10px;background:${bg};color:#ffffff;font-size:14px;font-weight:var(--fw-title);cursor:pointer;">
          ${label}
        </button>
      </div>
    `;
    const btn = bottomContainer.querySelector('#btn-mono-primary');
    btn?.addEventListener('click', () => {
      if (isRecording) stopMonologueRecording();
      else if (allDone) submitStorytelling(false);
      else startMonologueRecording();
    });
  }
}

async function startMonologueRecording() {
  const row = answerRows[activeIdx];
  if (!row || isRecording) return;
  try {
    recorderHandle = createCompressedAudioRecorder({ audioBitsPerSecond: 16000 });
    const started = await recorderHandle.start();
    if (!started) {
      showToast('Microphone access is required for Monologue.', 'error');
      recorderHandle = null;
      return;
    }
    isRecording = true;
    recElapsedSec = 0;
    renderMonologueUI();
    recTimer = setInterval(() => {
      recElapsedSec += 1;
      const btn = document.getElementById('btn-mono-primary');
      if (btn) btn.textContent = `■ STOP (${formatMmSs(recElapsedSec)} / ${formatMmSs(MIN_MONOLOGUE_SECONDS)})`;
    }, 1000);
  } catch (err) {
    showToast('Microphone access is required for Monologue.', 'error');
    isRecording = false;
  }
}

async function stopMonologueRecording() {
  if (!isRecording || !recorderHandle) return;
  if (recElapsedSec < MIN_MONOLOGUE_SECONDS) {
    showToast(`Please speak at least ${MIN_MONOLOGUE_SECONDS} seconds.`, 'warning');
    return;
  }
  clearInterval(recTimer);
  recTimer = null;
  const durationSec = recElapsedSec;
  isRecording = false;

  const row = answerRows[activeIdx];
  const prompt = getQuestionPrompt(row, activeIdx);
  let transcript = `Recorded monologue response (${durationSec}s).`;

  try {
    const audioPayload = await recorderHandle.stop();
    const sb = await getSupabase();
    if (audioPayload?.base64 && sb) {
      const { data: qcRes, error: qcErr } = await sb.functions.invoke('speech-evaluation', {
        body: {
          mode: 'quick_check',
          topic: testData?.title || 'Storytelling',
          question: prompt,
          answer: '',
          audio_base64: audioPayload.base64,
          audio_mime_type: audioPayload.mimeType || 'audio/webm',
        },
      });
      const aiTranscript = String(qcRes?.data?.transcript || '').trim();
      if (!qcErr && qcRes?.success && aiTranscript && !/^\[Audio Recorded[^\]]*\]$/i.test(aiTranscript)) {
        transcript = aiTranscript;
      }
    }
  } catch (err) {
    console.warn('[Storytelling] Transient audio eval fallback:', err);
  } finally {
    recorderHandle = null;
  }

  answeredMap[row.id] = transcript;
  const nextUnanswered = answerRows.findIndex(r => !answeredMap[r.id]);
  if (nextUnanswered >= 0) activeIdx = nextUnanswered;
  renderMonologueUI();
}

async function submitStorytelling(isAuto = false) {
  isTestActive = false;
  releaseScreenWakeLock();
  timerController?.stop();
  antiCheat?.destroy();

  if (dialogueApp) {
    dialogueApp._skipZeroAudioGuard = Boolean(isAuto);
    const qs = Array.isArray(dialogueApp.topicData?.guidedQuestions) && dialogueApp.topicData.guidedQuestions.length > 0
      ? dialogueApp.topicData.guidedQuestions
      : ['Topic 1'];
    const rows = qs.map((q, i) => ({ id: `dlg_${i + 1}`, question_snapshot: { topic_snapshot: String(q) } }));
    const overlay = createSubmissionOverlay(rows, isAuto);
    await dialogueApp.finishAndEvaluate({ embeddedOverlay: overlay }, true);
    return;
  }

  const overlay = createSubmissionOverlay(answerRows, isAuto);
  overlay.setPhase('Evaluating Monologue answers…', 55);
  try {
    const payload = answerRows.map(row => ({
      attempt_answer_id: row.id,
      student_answer: answeredMap[row.id] || '',
    }));
    await submitTest(attemptData.id, payload, { isMonologue: true, autoSubmitted: isAuto });
    overlay.setPhase('Completed! Opening result…', 100);
    window.location.replace(withInstQuery(`result.html?attempt_id=${encodeURIComponent(attemptData.id)}&analyzing=1`));
  } catch (err) {
    overlay.close();
    showToast(err?.message || 'Submission failed. Please retry.', 'error');
    isTestActive = true;
  }
}

async function init() {
  setHeaderIdentity();
  bindWakeLockGestures();
  requestScreenWakeLock().catch(() => {});

  if (!testId) {
    showToast('Missing Storytelling test ID.', 'error');
    window.location.replace(withInstQuery('lobby.html'));
    return;
  }

  showLoading('Loading Storytelling Test…');
  try {
    const res = await startTest(session.student_id, testId);
    attemptData = res.attempt || res.attemptData || null;
    testData = res.test || res.testData || {};
    answerRows = Array.isArray(res.answers) ? res.answers : (Array.isArray(res.attempt_answers) ? res.attempt_answers : []);

    const activeSess = resolveActiveTestSession(testData, session.student_id);
    const detectedMode = urlMode
      || String(activeSess?.answering_mode || testData?.payload?.test_session?.answering_mode || '').toLowerCase()
      || (String(testData?.answer_type || testData?.module || '').toLowerCase().includes('monologue') ? 'monologue' : 'dialogue');

    if (detectedMode === 'dialogue') {
      await bootDialogueMode();
      return;
    }

    const fmt = formatTestDisplay(testData);
    setHeaderTitle(fmt, testData?.title || 'MONOLOGUE', 'MONOLOGUE');
    if (attemptData?.expires_at) {
      timerController = startCountdown(attemptData.expires_at, (txt) => {
        const el = document.getElementById('timer-display');
        if (el) el.textContent = txt;
      }, () => submitStorytelling(true));
    }

    isTestActive = true;
    initSharedAntiCheat();
    hideLoading();
    renderMonologueUI();
  } catch (err) {
    hideLoading();
    const msg = err?.message || 'Could not load Storytelling test.';
    showToast(msg, 'error');
    const main = document.getElementById('test-main');
    if (main) {
      main.innerHTML = `
        <div class="question-card" style="padding:20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;">
          <div style="font-size:16px;font-weight:var(--fw-title);color:#111827;">TEST LOCKED</div>
          <p id="story-error-msg" style="margin:0;font-size:14px;color:#475569;line-height:1.4;"></p>
          <a href="${escapeHtml(withInstQuery('lobby.html'))}" style="display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 20px;border-radius:10px;background:var(--hdr-dark, #111111);color:#ffffff;font-size:12px;font-weight:var(--fw-strong);text-decoration:none;margin-top:10px;">← BACK TO LOBBY</a>
        </div>
      `;
      const msgEl = main.querySelector('#story-error-msg');
      if (msgEl) msgEl.textContent = msg;
    }
  }
}

init();
