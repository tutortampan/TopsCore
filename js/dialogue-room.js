// TopsCore LMS — Peer-to-Peer Dialogue Room Controller
// Wires WebRTC audio mesh, pacing, and 4-Pillar Speech Evaluation.

import { getSupabase } from './supabase.js?v=20261231_v734';
import { WebRTCCallEngine } from './webrtc-call.js?v=20261231_v734';
import { DialoguePacingEngine } from './dialogue-pacing.js?v=20261231_v734';
import { evaluateAndSaveSpeech } from './speech-eval.js?v=20261231_v734';
import { TOPSCORE_COLORS } from './grading.js?v=20261231_v734';
import { applyInstitutionTheme } from './app.js?v=20261231_v734';
import { getSvgIcon } from './svg-icons.js?v=20261231_v734';
import { syncToSheets } from './sheets-sync.js?v=20261231_v734';
import { requestScreenWakeLock, releaseScreenWakeLock, bindWakeLockGestures } from './wake-lock.js?v=20261231_v734';

const FINAL_EXAM_TOPICS = [
  'Internet',
  'Fashion',
  'What If',
  'First Impression',
  'Past Relationship',
  'Green Flag & Red Flag',
  'Favorite Restaurant',
  'Store, Market, and Mall',
  'Party and Celebration',
  'Black Magic',
  'Passion and Future Goals'
];

export class DialogueRoomApp {
  constructor() {
    this.sb = null;
    this.channel = null;
    this.webrtc = null;
    this.pacing = null;

    this.roomCode = null;
    this.testId = null;
    this.student = null;
    this.peer = null;
    this.isInitiator = false;

    this.topicData = {
      title: 'Cross-Cultural Project Deadline Settlement',
      category: 'Business & Workplace Negotiation',
      description: 'Two division leads must negotiate client feature deliveries, timeline delays, and resource allocations.',
      targetVocab: [
        'mutual concession',
        'milestone deliverable',
        'resource constraint',
        'contingency buffer',
        'equitable compromise',
        'stakeholder alignment'
      ]
    };

    this.avatarState = 'idle';
    this.currentVolume = 0;
    this.remoteVolume = 0;
    this._avatarIdleTimer = null;
    this._animFrame = null;

    this.classId = null;
    this.attemptId = null;
    this.testTitle = null;
    this.className = null;
    this.lastAttemptId = null;
    this.topicOptions = [];
    this.selectedTopicIndex = 0;
    this.currentQuestionIndex = 0;
    this.topicLocked = false;
    this.hasStarted = false;
    this.isQuestionCompleted = false;
    this.isSessionCompleted = false;
    this.activeTurnId = null;
    this.questionTurnCount = 0;
    this.questionSpeakerTurns = {};
    this._finalizedAudioQuestions = new Set();
    this._pendingAudioArchives = [];
    this._lastAudioPayload = null;
    this._questionAudioPayloads = {};
    this.isTopicMode = false;
    this.minTurnSeconds = 15;
    this.maxTurnSeconds = 60;
    this.minTurnActiveVoiceMs = 1500;
    this.questionMetrics = {};
    this._turnStartedAt = null;
    this._turnActiveVoiceMs = 0;
    this._lastVoiceTickAt = null;
    this._turnTimerInterval = null;
    this._topicTimeLeftSec = 0;
    this._topicTimerInterval = null;
    this._turnSeq = 0;
    this._syncHeartbeatTimer = null;
    this.participants = [];
    this.poolChannel = null;
    this.poolMembers = [];
    this.poolCountdownTimer = null;
    this.poolAssigned = false;
    this._channelSubscribed = false;
    this._pendingBroadcasts = [];
  }

  async init(opts = {}) {
    this.embeddedInTestRoom = Boolean(opts.embeddedInTestRoom);
    this.onEmbeddedSubmit = typeof opts.onSubmit === 'function' ? opts.onSubmit : null;
    this.onCreateOverlay = typeof opts.onCreateOverlay === 'function' ? opts.onCreateOverlay : null;
    this.onBeforeRedirect = typeof opts.onBeforeRedirect === 'function' ? opts.onBeforeRedirect : null;
    this.formatResultUrl = typeof opts.formatResultUrl === 'function' ? opts.formatResultUrl : null;
    this.sb = await getSupabase();
    this._loadStudentSession(opts.studentSession || null);
    if (this.student && this.student.institution_name) {
      applyInstitutionTheme(this.student.institution_name);
    }
    this._parseUrlParams();
    if (opts.testId) this.testId = opts.testId;
    if (opts.attemptId) this.attemptId = opts.attemptId;
    if (opts.testMeta) this._testMeta = opts.testMeta;
    this._bindDomEvents();
    await this._hydrateStudentProfile();
    await this._loadTestDetails();
    const canEnter = await this._verifySessionAccessOnLoad();
    if (!canEnter) return;

    if (!this.embeddedInTestRoom) {
      this._initAntiDimAndAntiCheat();
    }
    this.initWaveformVisualizer();
    this.setAvatarState('idle');

    if (!this.roomCode) {
      const restoredRoom = this._loadActiveRoomPointer();
      if (restoredRoom) this.roomCode = restoredRoom;
    }

    if (!this.roomCode) {
      this._showLobbyModal();
    } else {
      await this.joinRoom(this.roomCode);
    }

    window.addEventListener('pagehide', () => this._saveRoomState());
    window.addEventListener('beforeunload', () => this._saveRoomState());
  }

  _getActiveRoomPointerKey() {
    return `topscore_dialogue_room_${this.testId || 'default'}_${this.student?.id || 'anon'}`;
  }

  _getPersistKey(roomCode = this.roomCode) {
    return `topscore_dialogue_state_${this.testId || 'default'}_${this.student?.id || 'anon'}_${roomCode || 'pending'}`;
  }

  _loadActiveRoomPointer() {
    try {
      const key = this._getActiveRoomPointerKey();
      const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.roomCode && parsed?.ts && (Date.now() - parsed.ts) < 4 * 60 * 60 * 1000) {
        return String(parsed.roomCode).toUpperCase();
      }
    } catch (_) {}
    return null;
  }

  _saveRoomState() {
    if (!this.roomCode || this._hasFinished) return;
    try {
      const pointerPayload = JSON.stringify({ roomCode: this.roomCode, ts: Date.now() });
      const pKey = this._getActiveRoomPointerKey();
      try { sessionStorage.setItem(pKey, pointerPayload); } catch (_) {}
      try { localStorage.setItem(pKey, pointerPayload); } catch (_) {}

      const snapshot = {
        ts: Date.now(),
        roomCode: this.roomCode,
        testId: this.testId,
        isInitiator: Boolean(this.isInitiator),
        participants: Array.isArray(this.participants) ? this.participants : [],
        selectedTopicIndex: Number(this.selectedTopicIndex || 0),
        currentQuestionIndex: Number(this.currentQuestionIndex || 0),
        topicLocked: Boolean(this.topicLocked),
        hasStarted: Boolean(this.hasStarted),
        isQuestionCompleted: Boolean(this.isQuestionCompleted),
        isSessionCompleted: Boolean(this.isSessionCompleted),
        activeTurnId: this.activeTurnId || null,
        questionTurnCount: Number(this.questionTurnCount || 0),
        questionSpeakerTurns: this.questionSpeakerTurns || {},
        questionMetrics: this.questionMetrics || {},
        isTopicMode: Boolean(this.isTopicMode),
        topicTimeLeftSec: Number(this._topicTimeLeftSec || 0),
        turnSeq: Number(this._turnSeq || 0),
        pacing: this.pacing ? {
          currentStage: this.pacing.currentStage,
          secondsRemaining: this.pacing.secondsRemaining,
          stageSecondsRemaining: this.pacing.stageSecondsRemaining,
          chatLog: Array.isArray(this.pacing.chatLog) ? this.pacing.chatLog : [],
          stats: {
            selfWords: this.pacing.stats?.selfWords || 0,
            peerWords: this.pacing.stats?.peerWords || 0,
            selfTurns: this.pacing.stats?.selfTurns || 0,
            peerTurns: this.pacing.stats?.peerTurns || 0,
            vocabHits: Array.from(this.pacing.stats?.vocabHits || [])
          }
        } : null
      };
      const serialized = JSON.stringify(snapshot);
      const sKey = this._getPersistKey();
      try { sessionStorage.setItem(sKey, serialized); } catch (_) {}
      try { localStorage.setItem(sKey, serialized); } catch (_) {}
    } catch (_) {}
  }

  _clearRoomState() {
    try {
      const pKey = this._getActiveRoomPointerKey();
      const sKey = this._getPersistKey();
      sessionStorage.removeItem(pKey);
      localStorage.removeItem(pKey);
      sessionStorage.removeItem(sKey);
      localStorage.removeItem(sKey);
    } catch (_) {}
  }

  _restoreRoomState() {
    if (!this.roomCode) return false;
    try {
      const sKey = this._getPersistKey();
      const raw = sessionStorage.getItem(sKey) || localStorage.getItem(sKey);
      if (!raw) return false;
      const snap = JSON.parse(raw);
      if (!snap || !snap.ts || (Date.now() - snap.ts) > 4 * 60 * 60 * 1000) return false;

      this.isInitiator = Boolean(snap.isInitiator);
      if (Array.isArray(snap.participants) && snap.participants.length > 0) {
        this.participants = snap.participants;
        const others = this.participants.filter(p => p && p.id !== this.student?.id);
        this.peer = others[0] || null;
        this._renderParticipantsStrip(others);
        const topicBar = document.getElementById('conv-topic-lock-bar');
        if (topicBar) topicBar.style.display = 'flex';
      }
      this.poolAssigned = true;

      if (typeof snap.selectedTopicIndex === 'number') {
        this.applySelectedTopic(snap.selectedTopicIndex, false);
      }

      this.topicLocked = Boolean(snap.topicLocked);
      this.hasStarted = Boolean(snap.hasStarted);
      this.isQuestionCompleted = Boolean(snap.isQuestionCompleted);
      this.isSessionCompleted = Boolean(snap.isSessionCompleted);
      this.currentQuestionIndex = Number(snap.currentQuestionIndex || 0);
      this.questionTurnCount = Number(snap.questionTurnCount || 0);
      this.questionSpeakerTurns = snap.questionSpeakerTurns || {};
      this.questionMetrics = snap.questionMetrics || {};
      if (typeof snap.isTopicMode === 'boolean') this.isTopicMode = snap.isTopicMode;
      if (typeof snap.topicTimeLeftSec === 'number') this._topicTimeLeftSec = snap.topicTimeLeftSec;
      this._turnSeq = Number(snap.turnSeq || 0);
      this.activeTurnId = snap.activeTurnId || null;

      if (this.pacing && snap.pacing) {
        if (typeof snap.pacing.currentStage === 'number') this.pacing.currentStage = snap.pacing.currentStage;
        if (typeof snap.pacing.secondsRemaining === 'number') this.pacing.secondsRemaining = snap.pacing.secondsRemaining;
        if (typeof snap.pacing.stageSecondsRemaining === 'number') this.pacing.stageSecondsRemaining = snap.pacing.stageSecondsRemaining;
        if (Array.isArray(snap.pacing.chatLog)) this.pacing.chatLog = snap.pacing.chatLog;
        if (snap.pacing.stats) {
          this.pacing.stats.selfWords = snap.pacing.stats.selfWords || 0;
          this.pacing.stats.peerWords = snap.pacing.stats.peerWords || 0;
          this.pacing.stats.selfTurns = snap.pacing.stats.selfTurns || 0;
          this.pacing.stats.peerTurns = snap.pacing.stats.peerTurns || 0;
          this.pacing.stats.vocabHits = new Set(snap.pacing.stats.vocabHits || []);
        }
        this.pacing.currentQuestionIndex = this.currentQuestionIndex;
      }

      if (this.topicLocked) {
        const waitBanner = document.getElementById('conv-waiting-banner');
        const promptsArea = document.getElementById('conv-locked-prompts-area');
        if (waitBanner) waitBanner.style.display = 'none';
        if (promptsArea) promptsArea.style.display = 'flex';
      }

      if (this.hasStarted && !this.isSessionCompleted) {
        if (this.pacing && !this.pacing.isRunning) {
          this.pacing.start();
        }
        this._ensureMicAndRecorder();
      }

      this._applyTurnState(this.activeTurnId);
      this._renderTopicData();
      return true;
    } catch (_) {
      return false;
    }
  }

  setAvatarState(state) {
    const stage = document.getElementById('living-avatar-stage');
    const badge = document.getElementById('avatar-state-badge');
    const text = document.getElementById('avatar-state-text');
    const norm = String(state || 'idle').toLowerCase();

    if (stage) stage.dataset.state = norm;
    if (badge) {
      badge.className = `avatar-state-pill state-${norm}`;
    }
    if (text) {
      const labels = {
        idle: 'IDLE • READY',
        listening: `${getSvgIcon('mic', 12)} LISTENING...`,
        thinking: `${getSvgIcon('activity', 12)} THINKING...`,
        speaking: `${getSvgIcon('volume-2', 12)} SPEAKING...`
      };
      text.innerHTML = labels[norm] || norm.toUpperCase();
    }
    this.avatarState = norm;
  }

  initWaveformVisualizer() {
    const canvas = document.getElementById('conv-waveform-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let phase = 0;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      // Determine wave amplitude and color based on avatarState and current volume
      const state = this.avatarState || 'idle';
      let amp = 3;
      let strokeColor = 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4)'; // idle blue

      if (state === 'listening') {
        amp = Math.max(8, (this.currentVolume || 0) * 0.4);
        strokeColor = (typeof TOPSCORE_COLORS !== 'undefined' ? TOPSCORE_COLORS.A : 'var(--grade-a)'); // Grade A Green
      } else if (state === 'thinking') {
        amp = 5 + Math.sin(phase * 2) * 3;
        strokeColor = '#a855f7'; // Indigo
      } else if (state === 'speaking') {
        amp = Math.max(12, (this.remoteVolume || 0) * 0.5);
        strokeColor = 'var(--quad-c)'; // Tactical Blue
      }

      ctx.beginPath();
      ctx.lineWidth = 2;
      ctx.strokeStyle = strokeColor;

      for (let x = 0; x < width; x++) {
        const y = height / 2 + Math.sin((x * 0.05) + phase) * amp * Math.sin((x / width) * Math.PI);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      phase += (state === 'idle' ? 0.04 : 0.12);
      this._animFrame = requestAnimationFrame(render);
    };

    render();
  }

  _initAntiDimAndAntiCheat() {
    if (this._antiCheatBound) return;
    this._antiCheatBound = true;
    this._antiCheatViolations = 0;
    this._lastAntiCheatAt = 0;
    this._blurGraceTimer = null;

    try {
      bindWakeLockGestures();
      requestScreenWakeLock();
    } catch (_) {}

    const isTestLive = () => Boolean(this.hasStarted && !this.isSessionCompleted && !this._hasFinished);

    const playWarningBeep = () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.26);
        setTimeout(() => { try { ctx.close(); } catch (_) {} }, 350);
      } catch (_) {}
    };

    const recordViolation = (reason) => {
      if (!isTestLive()) return;
      const now = Date.now();
      if (now - this._lastAntiCheatAt < 4000) return;
      this._lastAntiCheatAt = now;
      this._antiCheatViolations += 1;
      playWarningBeep();
      this._showTurnSignal(`Focus warning (${this._antiCheatViolations}): Stay on the test screen (${reason}).`);
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (this._blurGraceTimer) {
          clearTimeout(this._blurGraceTimer);
          this._blurGraceTimer = null;
        }
        try { requestScreenWakeLock(); } catch (_) {}
      } else if (isTestLive()) {
        recordViolation('tab switched');
      }
    });

    window.addEventListener('focus', () => {
      if (this._blurGraceTimer) {
        clearTimeout(this._blurGraceTimer);
        this._blurGraceTimer = null;
      }
      if (isTestLive()) {
        try { requestScreenWakeLock(); } catch (_) {}
      }
    });

    window.addEventListener('blur', () => {
      if (!isTestLive()) return;
      if (this._blurGraceTimer) clearTimeout(this._blurGraceTimer);
      this._blurGraceTimer = setTimeout(() => {
        this._blurGraceTimer = null;
        if (isTestLive() && !document.hasFocus()) {
          recordViolation('window lost focus');
        }
      }, 2500);
    });

    const promptsCard = document.getElementById('conv-card-prompts');
    if (promptsCard) {
      ['contextmenu', 'copy', 'cut'].forEach(evt => {
        promptsCard.addEventListener(evt, (e) => {
          if (isTestLive()) e.preventDefault();
        });
      });
    }
  }

  _loadStudentSession(overrideSession = null) {
    let session = overrideSession || null;
    if (!session) {
      try {
        const raw = sessionStorage.getItem('topscore_session') || localStorage.getItem('topscore_session');
        if (raw) session = JSON.parse(raw);
      } catch (_) {}
    }

    if (session && session.student_id) {
      this.student = {
        id: session.student_id,
        name: session.student_name || 'Student A',
        gender: session.gender || null,
        birth_date: session.birth_date || null,
        city: session.city || null,
        photo_url: session.photo_url || null,
        role: session.assigned_role || 'Lead Engineer'
      };
    } else {
      // Demo / Test session
      const randId = 'std_' + Math.random().toString(36).substring(2, 8);
      this.student = {
        id: randId,
        name: 'You (Speaker A)',
        role: 'Lead Engineer'
      };
    }
  }

  _parseUrlParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) this.roomCode = params.get('room').toUpperCase();
    if (params.get('test_id') || params.get('id')) this.testId = params.get('test_id') || params.get('id');
    if (params.get('attempt_id')) this.attemptId = params.get('attempt_id');
    if (params.get('role')) this.student.role = params.get('role');
    this.classId = params.get('class_id') || null;
    this.testTitle = params.get('title') ? decodeURIComponent(params.get('title')) : null;
    this._initMobileTabs();
  }

  _initMobileTabs() {
    const tabsWrap = document.getElementById('conv-mobile-tabs');
    if (!tabsWrap) return;
    tabsWrap.querySelectorAll('.conv-mobile-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        tabsWrap.querySelectorAll('.conv-mobile-tab').forEach(b => {
          const isAct = b === btn;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        });
        document.body.classList.toggle('mobile-tab-stream', target === 'stream');
      });
    });
  }

  async _loadTestDetails() {
    if (!this.testId || !this.sb) return;
    try {
      let testData = this._testMeta || null;
      const cacheKey = `conv_test_cache_${this.testId}`;
      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && (Date.now() - parsed.ts) < 10 * 60 * 1000 && parsed.data) {
            testData = parsed.data;
          }
        }
      } catch (_) {}

      if (!testData) {
        const { data } = await this.sb.from('tests')
          .select('id, class_id, level_id, shell_code, title, display_order, test_type, test_subtype, category, minimum_required_score, payload, description, working_duration_minutes, classes(name)')
          .eq('id', this.testId)
          .single();
        testData = data || null;
        if (testData) {
          try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: testData })); } catch (_) {}
        }
      }

      if (testData) {
        this._testMeta = testData;
        if (testData.title) this.testTitle = testData.title;
        if (testData.classes?.name) this.className = testData.classes.name;
        if (testData.payload?.topic) this.topicData.title = testData.payload.topic;
        if (testData.payload?.category) this.topicData.category = testData.payload.category;
        if (testData.payload?.description || testData.description) {
          this.topicData.description = testData.payload?.description || testData.description;
        }
        if (Array.isArray(testData.payload?.target_vocab) && testData.payload.target_vocab.length > 0) {
          this.topicData.targetVocab = testData.payload.target_vocab;
        }
        const isExamTest = /final\s*exam/i.test(testData.title || '') || testData.payload?.exam_mode === 'final_11_topics' || String(testData.test_type || '').toLowerCase() === 'exam' || String(testData.category || '').toUpperCase() === 'EXAM';
        this.minTurnSeconds = 15;
        this.maxTurnSeconds = 60;
        if (Array.isArray(testData.payload?.dialogue_topics) && testData.payload.dialogue_topics.length > 0) {
          this.enableTopicMode(testData.payload.dialogue_topics);
        } else if (Array.isArray(testData.payload?.guided_questions) && testData.payload.guided_questions.length > 0) {
          this.topicData.guidedQuestions = testData.payload.guided_questions;
          if (/final\s*exam/i.test(testData.title || '') || testData.payload?.exam_mode === 'final_11_topics') {
            this.enableTopicMode(FINAL_EXAM_TOPICS);
          }
        } else if (isExamTest) {
          this.enableTopicMode(FINAL_EXAM_TOPICS);
        } else if (Array.isArray(testData.payload?.questions) && testData.payload.questions.length > 0) {
          this.topicData.guidedQuestions = testData.payload.questions
            .map(q => (typeof q === 'string' ? q : (q?.question_text || q?.question_text_snapshot || q?.question || q?.prompt || q?.text || q?.title || '')))
            .filter(Boolean);
        }
        if (!this.isTopicMode && Array.isArray(testData.payload?.topic_options) && testData.payload.topic_options.length > 0) {
          this.topicOptions = testData.payload.topic_options;
          this._populateTopicSelectors();
          this.applySelectedTopic(0, false);
        }
        if (testData.payload?.role_a && this.isInitiator) this.student.role = testData.payload.role_a;
        if (testData.payload?.role_b && !this.isInitiator) this.student.role = testData.payload.role_b;
        this._renderTopicData();
      }
    } catch (e) {
      console.warn('[Room] Could not load test metadata:', e);
    }
  }

  async _verifySessionAccessOnLoad() {
    if (!this.sb || !this.testId || !this.student?.id || String(this.student.id).startsWith('std_')) return true;
    try {
      const { data } = await this.sb
        .from('tests')
        .select('payload')
        .eq('id', this.testId)
        .maybeSingle();
      if (!data) return true;
      const p = data.payload || {};
      const ts = p.test_session || null;
      const rs = p.remedial_session || null;
      const now = Date.now();
      const isLive = (s) => Boolean(s && (s.status === 'UNLOCKED' || s.status === 'REMEDIAL') && (!s.auto_close_at || new Date(s.auto_close_at).getTime() > now));
      const canUse = (s) => {
        if (!isLive(s)) return false;
        const allow = Array.isArray(s.allowed_student_ids) ? s.allowed_student_ids : [];
        return allow.length === 0 || allow.includes(this.student.id);
      };
      if ((ts || rs) && !canUse(ts) && !canUse(rs)) {
        this._clearRoomState();
        try { sessionStorage.removeItem(`conv_test_cache_${this.testId}`); } catch (_) {}
        const inst = String(this.student?.institution_name || new URLSearchParams(window.location.search).get('inst') || '').trim().toUpperCase();
        window.location.replace((inst === 'CEC' || inst === 'TOP') ? `lobby.html?inst=${inst}` : 'lobby.html');
        return false;
      }
    } catch (_) {}
    return true;
  }

  _populateTopicSelectors() {
    const lobbyGroup = document.getElementById('lobby-topic-group');
    const lobbySel = document.getElementById('input-selected-topic');
    const roomSel = document.getElementById('room-topic-switcher');
    const optsHtml = this.topicOptions.map((t, i) => `<option value="${i}">${i + 1}. ${String(t.topic || t.title || 'Topic').replace(/</g, '&lt;')}</option>`).join('');
    if (lobbyGroup && lobbySel) {
      lobbyGroup.style.display = 'flex';
      lobbySel.innerHTML = optsHtml;
      lobbySel.value = String(this.selectedTopicIndex);
      lobbySel.onchange = () => {
        this.applySelectedTopic(Number(lobbySel.value) || 0, false);
      };
    }
    if (roomSel) {
      roomSel.style.display = 'block';
      roomSel.innerHTML = optsHtml;
      roomSel.value = String(this.selectedTopicIndex);
      roomSel.onchange = () => {
        this.applySelectedTopic(Number(roomSel.value) || 0, true);
      };
    }
    const titleEl = document.getElementById('conv-topic-title');
    if (titleEl && roomSel) titleEl.style.display = 'none';
    const roleSel = document.getElementById('input-assigned-role');
    if (roleSel) {
      roleSel.innerHTML = `
        <option value="Storyteller A (Questioner)">Role A — Storyteller A (Starts Asking)</option>
        <option value="Storyteller B (Responder)">Role B — Storyteller B (Starts Answering)</option>
      `;
    }
  }

  applySelectedTopic(index, broadcast = false) {
    if (this.isTopicMode) return;
    if (!Array.isArray(this.topicOptions) || !this.topicOptions.length) return;
    const safeIdx = Math.max(0, Math.min(this.topicOptions.length - 1, Number(index) || 0));
    this.selectedTopicIndex = safeIdx;
    this.currentQuestionIndex = 0;
    const chosen = this.topicOptions[safeIdx];
    if (chosen) {
      this.topicData.title = chosen.topic || chosen.title || this.topicData.title;
      if (chosen.description) this.topicData.description = chosen.description;
      if (Array.isArray(chosen.target_vocab)) this.topicData.targetVocab = chosen.target_vocab;
      if (Array.isArray(chosen.guided_questions)) this.topicData.guidedQuestions = chosen.guided_questions;
      if (this.pacing) this.pacing.targetVocab = this.topicData.targetVocab;
    }
    const lobbySel = document.getElementById('input-selected-topic');
    const roomSel = document.getElementById('room-topic-switcher');
    if (lobbySel) lobbySel.value = String(safeIdx);
    if (roomSel) roomSel.value = String(safeIdx);
    this._renderTopicData();
    if (broadcast) {
      this._broadcast({ type: 'topic_select', topicIndex: safeIdx });
    }
  }

  _renderTopicData() {
    const titleEl = document.getElementById('conv-topic-title');
    const catEl = document.getElementById('conv-topic-category');
    const descEl = document.getElementById('conv-topic-desc');
    const titleTextEl = document.getElementById('conv-theme-title-text');
    if (titleTextEl) {
      const tTitle = this.testTitle || this.topicData?.title || 'DIALOGUE';
      titleTextEl.textContent = String(tTitle).toUpperCase();
    }
    if (this.embeddedInTestRoom) {
      const fullRaw = String(this.testTitle || this.topicData?.title || 'DIALOGUE').trim();
      const dashParts = fullRaw.split(/\s+[-–—]\s+/);
      const shortTitle = (dashParts[0] || fullRaw).trim();
      const rightPart = dashParts.length > 1 ? dashParts.slice(1).join(' — ').trim() : '';
      const hostTitle = document.getElementById('test-main-title');
      if (hostTitle) {
        hostTitle.textContent = shortTitle.toUpperCase();
        hostTitle.setAttribute('title', fullRaw);
      }
      const hostSub = document.getElementById('test-title-sub');
      if (hostSub) {
        const rawTheme = String(this._testMeta?.payload?.theme || this.topicData.category || '').replace(/\s+theme$/i, '').trim();
        const topicClean = String(this.topicData?.title || '').replace(/^\d+\.\s*/, '').trim();
        const subText = rightPart || (topicClean && topicClean.toLowerCase() !== fullRaw.toLowerCase() ? topicClean : rawTheme) || 'DIALOGUE';
        hostSub.textContent = subText.toUpperCase();
        hostSub.setAttribute('title', subText);
      }
    }
    const chipsEl = document.getElementById('conv-vocab-chips');
    const brandBadge = document.querySelector('.conv-brand-badge');

    const assignedLabel = document.getElementById('conv-assigned-topic-label');
    const cleanTopic = String(this.topicData.title || '').replace(/^\d+\.\s*/, '').trim();
    if (titleEl && this.topicData.title) titleEl.textContent = cleanTopic;
    if (assignedLabel && this.topicData.title) assignedLabel.textContent = cleanTopic;
    if (catEl) {
      const rawTheme = String(this._testMeta?.payload?.theme || this.topicData.category || 'General').replace(/\s+theme$/i, '').trim();
      catEl.textContent = rawTheme;
    }
    if (descEl && this.topicData.description) descEl.textContent = this.topicData.description;
    if (brandBadge && this.testTitle) brandBadge.textContent = `${this.testTitle} • Dialogue`;

    if (chipsEl && Array.isArray(this.topicData.targetVocab)) {
      const fullVocab = this.topicData.targetVocab;
      const vocabCloudEl = chipsEl.closest('.conv-vocab-cloud');
      if (vocabCloudEl) {
        vocabCloudEl.style.display = fullVocab.length > 0 ? '' : 'none';
      }
      const totalQs = Math.max(1, (this.topicData.guidedQuestions || []).length || 10);
      const qIdx = Math.max(0, Math.min(totalQs - 1, this.currentQuestionIndex || 0));
      const perQ = Math.max(4, Math.ceil(fullVocab.length / totalQs));
      const start = (qIdx * perQ) % Math.max(1, fullVocab.length);
      let slice = [];
      for (let i = 0; i < Math.min(perQ, fullVocab.length); i++) {
        slice.push(fullVocab[(start + i) % fullVocab.length]);
      }
      if (slice.length === 0) slice = fullVocab;
      chipsEl.innerHTML = slice.map(v => `<span class="conv-vocab-chip">${String(v).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`).join('');
    }
    const guidelinesEl = document.getElementById('current-stage-guidelines');
    if (guidelinesEl && Array.isArray(this.topicData.guidedQuestions) && this.topicData.guidedQuestions.length > 0) {
      const qs = this.topicData.guidedQuestions;
      const total = qs.length;
      const safeQIdx = Math.max(0, Math.min(total - 1, this.currentQuestionIndex || 0));
      this.currentQuestionIndex = safeQIdx;

      const stageBadge = document.getElementById('current-stage-badge');
      const stageTitle = document.getElementById('current-stage-title');
      if (stageBadge) stageBadge.style.display = 'none';
      if (stageTitle) stageTitle.style.display = 'none';

      const endBtn = document.getElementById('btn-end-session');
      const panelRight = document.getElementById('conv-panel-right');
      const spkWrap = document.getElementById('conv-speaker-buttons');
      const showSubmitOnly = this.isSessionCompleted === true;
      if (endBtn) endBtn.style.display = showSubmitOnly ? 'inline-flex' : 'none';
      if (panelRight) panelRight.style.display = showSubmitOnly ? 'flex' : 'none';
      if (spkWrap) spkWrap.style.display = showSubmitOnly ? 'none' : 'grid';

      const qText = String(qs[safeQIdx] || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      guidelinesEl.innerHTML = `
        <li class="conv-single-prompt-item">
          <div class="conv-single-prompt-text"><strong>${safeQIdx + 1}.</strong> ${qText}</div>
        </li>
      `;
      this._renderDialogueQuestionsTable(qs, safeQIdx);
    }
  }

  _renderDialogueQuestionsTable(qs = [], activeIdx = 0) {
    const feed = document.getElementById('transcript-feed');
    if (!feed || !Array.isArray(qs) || qs.length === 0) return;
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const isFinished = this.isSessionCompleted === true;
    const speakers = (this.participants && this.participants.length >= 2)
      ? this.participants
      : [this.student, this.peer].filter(Boolean);
    const spCount = Math.max(1, speakers.length);
    const qTurns = (this.questionSpeakerTurns && this.questionSpeakerTurns[activeIdx]) || {};
    const spColors = spCount >= 3
      ? ['var(--grade-e)', 'var(--grade-c)', 'var(--grade-a)']
      : ['var(--grade-b)', 'var(--grade-d)'];

    const rowsHtml = (this.isTopicMode ? qs : qs.slice(0, 10)).map((qText, qIdx) => {
      const hasDone = isFinished || qIdx < activeIdx;
      const isSelected = !isFinished && qIdx === activeIdx;
      const isLocked = !hasDone && !isSelected;

      let rowBg = 'var(--clr-surface-2)';
      let rowText = 'var(--clr-text-3)';
      let noColor = 'var(--clr-text-3)';
      let statusCellsHtml = `<td colspan="${spCount}" style="text-align:center; padding:4px; vertical-align:middle;"><span style="display:inline-flex; align-items:center; justify-content:center;" title="Locked"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--grade-c)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg></span></td>`;

      if (hasDone) {
        rowBg = 'var(--clr-surface-1, #ffffff)';
        rowText = 'var(--clr-text-1)';
        noColor = 'var(--clr-text-1)';
        statusCellsHtml = speakers.map((_, sIdx) => `
          <td style="text-align:center; padding:0; vertical-align:middle;${sIdx < spCount - 1 ? ' border-right:1px solid var(--clr-border-subtle);' : ''}">
            <span style="color:var(--grade-a); font-size:16px; font-weight:var(--fw-strong);" title="Completed (3/3)">✔</span>
          </td>
        `).join('');
      } else if (isSelected) {
        rowBg = 'var(--clr-surface-1)';
        rowText = 'var(--clr-text-1)';
        noColor = 'var(--clr-accent, #0369a1)';
        statusCellsHtml = speakers.map((sp, sIdx) => {
          const rawCnt = Number(qTurns[sp?.id] || 0);
          const cnt = this.isTopicMode ? rawCnt : Math.min(3, rawCnt);
          const isTurnNow = sp?.id && sp.id === this.activeTurnId;
          const clr = spColors[sIdx % spColors.length];
          let cellInner = '';
          if (!this.isTopicMode && cnt >= 3) {
            cellInner = `<span style="color:var(--grade-a); font-size:16px; font-weight:var(--fw-strong);" title="3/3 Done">✔</span>`;
          } else if (isTurnNow) {
            cellInner = cnt > 0
              ? `<span style="display:inline-flex; align-items:center; gap:3px; font-size:12px; font-weight:var(--fw-strong); color:${clr};"><span class="conv-rec-dot"></span>${cnt}</span>`
              : `<span class="conv-rec-dot" title="Speaking now"></span>`;
          } else {
            cellInner = `<span style="font-size:12px; font-weight:var(--fw-strong); color:${cnt > 0 ? clr : 'var(--clr-text-3)'};">${cnt}</span>`;
          }
          return `
            <td style="text-align:center; padding:2px; vertical-align:middle;${sIdx < spCount - 1 ? ' border-right:1px solid var(--clr-border-subtle);' : ''}" title="${esc(this._formatCallName(sp, `Speaker ${sIdx + 1}`))}: ${cnt}${this.isTopicMode ? ' turns' : '/3'}">
              ${cellInner}
            </td>
          `;
        }).join('');
      }

      return `
        <tr data-conv-qidx="${qIdx}" style="background:${rowBg}; border-bottom:${isSelected ? '2px solid var(--clr-accent, var(--quad-c))' : '1px solid var(--clr-border-subtle)'}; ${isSelected ? 'outline:2px solid var(--clr-accent, var(--quad-c)); outline-offset:-2px;' : ''} cursor:${isLocked ? 'not-allowed' : 'pointer'};">
          <td style="text-align:center; font-size:12px; font-weight:var(--fw-strong); color:${noColor}; padding:5px 2px; vertical-align:middle; border-right:1px solid var(--clr-border-subtle);">${qIdx + 1}</td>
          <td style="text-align:left; font-size:12px; font-weight:${isSelected ? 'var(--fw-strong)' : 'var(--fw-body)'}; color:${rowText}; line-height:1.25; padding:5px 8px; vertical-align:middle; white-space:normal; word-break:break-word; border-right:1px solid var(--clr-border-subtle);">${esc(qText)}</td>
          ${statusCellsHtml}
        </tr>
      `;
    }).join('');

    const statusColWidth = spCount * 30;
    const hdrColors = spCount >= 3
      ? ['var(--grade-e)', 'var(--grade-c)', 'var(--grade-a)']
      : ['var(--grade-b)', 'var(--grade-d)'];
    const speakerSubHdrCells = speakers.map((sp, sIdx) => {
      const spName = sp?.id === this.student?.id ? 'You' : this._formatCallName(sp, `S${sIdx + 1}`);
      if (spCount === 1) {
        return `<th style="width:60px; text-align:center; font-size:12px; font-weight:var(--fw-strong); color:#ffffff !important; letter-spacing:0.3px; padding:0 4px; vertical-align:middle;" title="${esc(spName)}">STATUS</th>`;
      }
      const initial = (spName === 'You' ? 'Y' : spName.replace(/^(Mr\.|Ms\.)\s*/i, '').trim().charAt(0) || `S${sIdx + 1}`).toUpperCase();
      return `<th style="width:30px; text-align:center; font-size:12px; font-weight:var(--fw-strong); color:${hdrColors[sIdx % hdrColors.length]} !important; padding:4px 2px; vertical-align:middle;${sIdx < spCount - 1 ? ' border-right:1px solid var(--clr-border-subtle);' : ''}" title="${esc(spName)}">${esc(initial)}</th>`;
    }).join('');
    feed.innerHTML = `
      <style>
        @keyframes convRecPulse {
          0%, 100% { transform: scale(0.9); }
          50% { transform: scale(1.15); }
        }
        .conv-rec-dot {
          display: inline-block; width: 10px; height: 10px; border-radius: 50%;
          background: var(--grade-e, #b91c2e); animation: convRecPulse 1.1s ease-in-out infinite;
        }
      </style>
      <table id="conv-questions-table" style="width:100%; height:100%; border-collapse:collapse; table-layout:fixed; background:var(--clr-surface-2);">
        <thead>
          <tr style="background:var(--hdr-dark, #111111) !important; border-bottom:1px solid var(--clr-border-subtle); height:40px; min-height:40px; max-height:40px;">
            <th style="width:40px; text-align:center; font-size:12px; font-weight:var(--fw-strong); color:#ffffff !important; letter-spacing:0.3px; padding:0; border-right:1px solid rgba(255,255,255,0.16); vertical-align:middle;">NO</th>
            <th style="text-align:left; font-size:12px; font-weight:var(--fw-strong); color:#ffffff !important; letter-spacing:0.3px; padding:0 10px; border-right:1px solid rgba(255,255,255,0.16); vertical-align:middle;">${this.isTopicMode ? 'TOPICS' : 'QUESTIONS'}</th>
            ${speakerSubHdrCells}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    feed.querySelectorAll('tr[data-conv-qidx]').forEach(tr => {
      tr.addEventListener('click', () => {
        const qIdx = Number(tr.dataset.convQidx);
        if (qIdx <= activeIdx && qIdx !== activeIdx) {
          this.setQuestionIndex(qIdx, true);
        }
      });
    });
    const roleSelfEl = document.getElementById('role-self');
    if (roleSelfEl && this.student?.role) {
      roleSelfEl.textContent = this.student.role;
    }
  }

  lockTopicAndStart(broadcast = true, starterId = null) {
    if (this.topicLocked) return;
    this.topicLocked = true;
    this.hasStarted = false;
    this.isQuestionCompleted = false;
    const roomSel = document.getElementById('room-topic-switcher');
    const lockBtn = document.getElementById('btn-lock-topic');
    const waitBanner = document.getElementById('conv-waiting-banner');
    const promptsArea = document.getElementById('conv-locked-prompts-area');
    if (roomSel) roomSel.disabled = true;
    if (lockBtn) {
      lockBtn.disabled = true;
      lockBtn.textContent = 'OK';
      lockBtn.classList.add('is-locked');
    }
    if (waitBanner) waitBanner.style.display = 'none';
    if (promptsArea) promptsArea.style.display = 'flex';

    // Wait for explicit Start click before activating Turn 1
    this._applyTurnState(null);
    this._renderTopicData();
    this._saveRoomState();
    if (broadcast) {
      this._broadcast({ type: 'topic_lock', topicIndex: this.selectedTopicIndex, activeTurnId: null });
    }
  }

  async _ensureMicAndRecorder() {
    if (!this.webrtc) return false;
    try {
      if (!this.webrtc.localStream || !this.webrtc.localStream.getAudioTracks().some(t => t.readyState === 'live')) {
        await this.webrtc.initLocalMedia();
      }
      if (this.webrtc.audioContext && this.webrtc.audioContext.state === 'suspended') {
        await this.webrtc.audioContext.resume().catch(() => {});
      }
      // Keep local mic track enabled so MediaRecorder captures continuous audio on mobile/Android
      if (this.hasStarted && !this.isSessionCompleted && this.webrtc.localStream) {
        this.webrtc.localStream.getAudioTracks().forEach(t => { if (!t.enabled) t.enabled = true; });
      }
      this._ensureDialogueAudioRecorder();
      return Boolean(this.webrtc.localStream);
    } catch (err) {
      console.warn('[Room] Microphone access error:', err);
      this._showTurnSignal('Microphone access required! Please allow mic permission in browser.');
      return false;
    }
  }

  enableTopicMode(topicsList = FINAL_EXAM_TOPICS) {
    this.isTopicMode = true;
    this.minTurnSeconds = 15;
    this.maxTurnSeconds = 60;
    this.topicData.title = this.testTitle || 'FINAL EXAM (11 TOPICS)';
    this.topicData.targetVocab = [];
    this.topicData.guidedQuestions = Array.isArray(topicsList) && topicsList.length > 0
      ? topicsList.slice()
      : FINAL_EXAM_TOPICS.slice();
    if (!this._topicTimeLeftSec || this._topicTimeLeftSec <= 0) {
      this._topicTimeLeftSec = this._getTopicDurationSec();
    }
    this._updateTopicTimerUi();
  }

  _getTopicDurationSec() {
    const count = (this.participants && this.participants.length >= 3) ? 3 : 2;
    return count >= 3 ? 270 : 180; // 4m30s for Trio, 3m00s for Pair
  }

  _updateTopicTimerUi() {
    const pill = document.getElementById('conv-topic-timer-pill');
    if (pill) pill.style.display = 'none';
    if (this.embeddedInTestRoom && this.isTopicMode) {
      const timerDisp = document.getElementById('timer-display');
      if (timerDisp) {
        const sec = Math.max(0, Number(this._topicTimeLeftSec || 0));
        const mm = String(Math.floor(sec / 60)).padStart(2, '0');
        const ss = String(sec % 60).padStart(2, '0');
        timerDisp.textContent = `${mm}:${ss}`;
      }
    }
    return;
  }

  _stopTopicTimer() {
    if (this._topicTimerInterval) {
      clearInterval(this._topicTimerInterval);
      this._topicTimerInterval = null;
    }
  }

  _startTopicTimer(resetDuration = false) {
    this._stopTopicTimer();
    if (!this.isTopicMode) return;
    if (resetDuration || !this._topicTimeLeftSec || this._topicTimeLeftSec <= 0) {
      this._topicTimeLeftSec = this._getTopicDurationSec();
    }
    this._updateTopicTimerUi();
    this._topicTimerInterval = setInterval(() => {
      if (!this.hasStarted || this.isQuestionCompleted || this.isSessionCompleted || this._hasFinished) return;
      this._topicTimeLeftSec = Math.max(0, (this._topicTimeLeftSec || 0) - 1);
      this._updateTopicTimerUi();
      if (this._topicTimeLeftSec <= 0) {
        this._completeCurrentTopicByTimer();
      }
    }, 1000);
  }

  _completeCurrentTopicByTimer() {
    this._stopTopicTimer();
    if (!this.isTopicMode || this.isQuestionCompleted || this.isSessionCompleted) return;
    const qIdx = Number(this.currentQuestionIndex || 0);
    const totalQs = (this.topicData?.guidedQuestions || []).length || 11;
    this._finalizeQuestionAudio(qIdx);
    this._turnSeq = (this._turnSeq || 0) + 1;
    if (qIdx < totalQs - 1) {
      this.isQuestionCompleted = true;
      this._applyTurnState(null);
      this._renderTopicData();
      this._broadcast({
        type: 'turn_pass',
        nextSpeakerId: null,
        questionTurnCount: this.questionTurnCount,
        questionIndex: qIdx,
        speakerTurns: this.questionSpeakerTurns?.[qIdx] || {},
        questionMetrics: this.questionMetrics?.[qIdx] || {},
        questionCompleted: true,
        turnSeq: this._turnSeq
      });
      return;
    }
    this.isSessionCompleted = true;
    this.isQuestionCompleted = true;
    this._applyTurnState(null);
    this._renderTopicData();
    this._broadcast({
      type: 'turn_pass',
      nextSpeakerId: null,
      questionTurnCount: this.questionTurnCount,
      questionIndex: qIdx,
      speakerTurns: this.questionSpeakerTurns?.[qIdx] || {},
      questionMetrics: this.questionMetrics?.[qIdx] || {},
      completed: true,
      turnSeq: this._turnSeq
    });
  }

  startDialogueSession(broadcast = true, starterId = null) {
    const firstSpeaker = starterId || this.participants[0]?.id || this.student.id;
    if (this.hasStarted) {
      if (!this.activeTurnId && firstSpeaker) {
        this._applyTurnState(firstSpeaker);
        this._renderTopicData();
        this._saveRoomState();
      }
      return;
    }
    this.hasStarted = true;
    this.isQuestionCompleted = false;
    this._turnSeq = Math.max(this._turnSeq || 0, 1);
    if (this.pacing && !this.pacing.isRunning) {
      this.pacing.start();
    }
    this._ensureMicAndRecorder();
    try { requestScreenWakeLock(); } catch (_) {}
    this._applyTurnState(firstSpeaker);
    this._renderTopicData();
    this._saveRoomState();
    this._startAntiDeadlockSync();
    if (this.isTopicMode) this._startTopicTimer(true);
    if (broadcast) {
      this._broadcast({ type: 'session_start', activeTurnId: firstSpeaker, turnSeq: this._turnSeq });
    }
  }

  _startAntiDeadlockSync() {
    if (this._syncHeartbeatTimer) clearInterval(this._syncHeartbeatTimer);
    this._syncHeartbeatTimer = setInterval(() => {
      if (!this.hasStarted || this.isSessionCompleted || this._hasFinished || !this._channelSubscribed) return;
      const shouldBroadcast = this.activeTurnId === this.student?.id || this.isQuestionCompleted || this.isInitiator;
      if (!shouldBroadcast) return;
      this._broadcast({
        type: 'room_state_sync',
        turnSeq: this._turnSeq || 0,
        topicIndex: this.selectedTopicIndex,
        topicLocked: this.topicLocked,
        hasStarted: this.hasStarted,
        activeTurnId: this.activeTurnId,
        currentQuestionIndex: this.currentQuestionIndex,
        questionTurnCount: this.questionTurnCount,
        questionSpeakerTurns: this.questionSpeakerTurns,
        questionMetrics: this.questionMetrics,
        isQuestionCompleted: this.isQuestionCompleted,
        isSessionCompleted: this.isSessionCompleted,
        isTopicMode: this.isTopicMode,
        topicTimeLeftSec: this._topicTimeLeftSec
      });
    }, 4000);
  }

  advanceToNextQuestion(broadcast = true) {
    const qs = this.topicData?.guidedQuestions || [];
    if (!qs.length) return;
    const curIdx = Number(this.currentQuestionIndex || 0);
    if (curIdx >= qs.length - 1) return;
    this._finalizeQuestionAudio(curIdx);
    const nextQ = curIdx + 1;
    this.isQuestionCompleted = false;
    this.questionTurnCount = 0;
    this._turnSeq = (this._turnSeq || 0) + 1;
    const firstSpeaker = this.participants[0]?.id || this.student.id;
    this.setQuestionIndex(nextQ, false);
    this._applyTurnState(firstSpeaker);
    this._ensureMicAndRecorder();
    if (this.isTopicMode) this._startTopicTimer(true);
    this._saveRoomState();
    if (broadcast) {
      this._broadcast({ type: 'prompt_step', questionIndex: nextQ, activeTurnId: firstSpeaker, turnSeq: this._turnSeq });
    }
  }

  _formatTurnElapsed() {
    const sec = this._turnStartedAt ? Math.max(0, Math.floor((Date.now() - this._turnStartedAt) / 1000)) : 0;
    const minSec = Math.max(1, Number(this.minTurnSeconds || 15));
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    const tMm = String(Math.floor(minSec / 60)).padStart(2, '0');
    const tSs = String(minSec % 60).padStart(2, '0');
    return `${mm}:${ss} / ${tMm}:${tSs}`;
  }

  _isCecInstitution() {
    const inst = String(this.student?.institution_name || document.documentElement?.getAttribute('data-institution') || 'CEC').trim().toUpperCase();
    return inst !== 'TOP';
  }

  _getGradeStage(pct) {
    const isCec = this._isCecInstitution();
    if (pct >= 100) return { grade: 'A', color: 'var(--grade-a)', isBlue: isCec };
    if (pct >= 80) return { grade: 'A', color: 'var(--grade-a)', isBlue: false };
    if (pct >= 60) return { grade: 'B', color: 'var(--grade-b)', isBlue: false };
    if (pct >= 40) return { grade: 'C', color: 'var(--grade-c)', isBlue: false };
    if (pct >= 20) return { grade: 'D', color: 'var(--grade-d)', isBlue: false };
    return { grade: 'E', color: 'var(--grade-e)', isBlue: false };
  }

  _updateTurnProgressVisuals() {
    const elapsed = this._turnStartedAt ? Math.max(0, (Date.now() - this._turnStartedAt) / 1000) : 0;
    const minSec = Math.max(1, Number(this.minTurnSeconds || 15));
    const pct = Math.min(100, Math.round((elapsed / minSec) * 100));
    const isReady = elapsed >= minSec;
    const stage = this._getGradeStage(pct);
    const isCec = this._isCecInstitution();

    const timerEl = document.getElementById('conv-turn-timer');
    if (timerEl) timerEl.textContent = this._formatTurnElapsed();

    const barBtn = document.getElementById('btn-unified-speak-bar');
    const fillEl = document.getElementById('conv-turn-fill');
    if (barBtn && fillEl && this.hasStarted && !this.isQuestionCompleted && !this.isSessionCompleted) {
      fillEl.style.width = `${pct}%`;
      fillEl.style.background = stage.color;
      fillEl.style.opacity = '1';
      barBtn.style.borderColor = 'transparent';
      barBtn.style.background = isReady ? 'var(--grade-a)' : '#475569';
      barBtn.style.color = '#ffffff';
      barBtn.classList.toggle('is-ready-blue', isReady);

      const lblEl = barBtn.querySelector('.conv-unified-lbl');
      const timeEl = barBtn.querySelector('.conv-unified-time');
      if (timeEl) timeEl.textContent = this._formatTurnElapsed();
      if (lblEl) {
        if (isReady) {
          const actionTxt = this.isTopicMode ? 'NEXT TOPIC' : 'PASS TURN';
          lblEl.textContent = `STOP & ${actionTxt}`;
        } else {
          lblEl.textContent = 'RECORDING';
        }
      }
    }
  }

  _applyTurnState(speakerId) {
    this.activeTurnId = speakerId;
    const isMyTurn = Boolean(speakerId) && speakerId === this.student.id;
    const isActiveSpeakingTurn = isMyTurn && this.hasStarted && !this.isSessionCompleted && !this.isQuestionCompleted;

    if (this._turnTimerInterval) {
      clearInterval(this._turnTimerInterval);
      this._turnTimerInterval = null;
    }
    if (isActiveSpeakingTurn) {
      this._turnStartedAt = Date.now();
      this._turnActiveVoiceMs = 0;
      this._lastVoiceTickAt = null;
      this._turnTimerInterval = setInterval(() => {
        this._updateTurnProgressVisuals();
        const maxSec = Number(this.maxTurnSeconds || 0);
        if (maxSec > 0 && this._turnStartedAt && ((Date.now() - this._turnStartedAt) / 1000) >= maxSec) {
          this.passTurnToPeer({ autoAdvanced: true });
        }
      }, 1000);
    } else {
      this._turnStartedAt = null;
      this._turnActiveVoiceMs = 0;
      this._lastVoiceTickAt = null;
    }

    // Turn-taking mic gating: only active speaker's mic & STT are live
    if (this.hasStarted && !this.isSessionCompleted && (!this.webrtc?.localStream || !this._audioRec)) {
      this._ensureMicAndRecorder();
    }
    if (this.webrtc && typeof this.webrtc.toggleMute === 'function') {
      if (this.webrtc.localStream) {
        // Keep local mic track enabled for MediaRecorder; WebRTC P2P audio is disabled
        this.webrtc.localStream.getAudioTracks().forEach(t => { if (!t.enabled) t.enabled = true; });
      }
    }
    if (this.pacing && typeof this.pacing.toggleSTT === 'function') {
      this.pacing.toggleSTT(isMyTurn);
    }

    this._renderSpeakerButtons();
    this._updateDeadlineOrRoundBadge();
    this._saveRoomState();
  }

  _updateDeadlineOrRoundBadge() {
    const pill = document.getElementById('conv-deadline-pill');
    if (!pill) return;
    const list = (this.participants && this.participants.length >= 2)
      ? this.participants
      : [this.student, this.peer].filter(Boolean);
    const speakerCount = Math.max(2, list.length);
    const turns = Number(this.questionTurnCount || 0);
    const currentRound = Math.min(3, Math.floor(turns / speakerCount) + 1);
    const isRoundDone = turns >= speakerCount * 3;
    const closesAt = this._testMeta?.payload?.test_session?.closes_at;
    let duePrefix = '';
    pill.classList.remove('is-warning', 'is-urgent', 'is-round-complete');
    if (closesAt) {
      const closeDate = new Date(closesAt);
      const minsLeft = (closeDate.getTime() - Date.now()) / 60000;
      const hh = String(closeDate.getHours()).padStart(2, '0');
      const mm = String(closeDate.getMinutes()).padStart(2, '0');
      duePrefix = `Due ${hh}:${mm} · `;
      if (minsLeft <= 10) pill.classList.add('is-urgent');
      else if (minsLeft <= 30) pill.classList.add('is-warning');
    }
    if (isRoundDone) pill.classList.add('is-round-complete');
    pill.textContent = isRoundDone
      ? `${duePrefix}3/3 Done ✓`
      : `${duePrefix}Round ${currentRound}/3`;
  }

  _renderSpeakerButtons() {
    const wrap = document.getElementById('conv-speaker-buttons');
    const panelRight = document.getElementById('conv-panel-right');
    if (!wrap) return;

    const list = (this.participants && this.participants.length >= 2)
      ? this.participants
      : [this.student, this.peer].filter(Boolean);
    const isTrio = list.length >= 3;
    const hasActiveTurn = Boolean(this.hasStarted && !this.isSessionCompleted && this.topicLocked && this.activeTurnId);
    const activePerson = list.find(p => p.id === this.activeTurnId) || list[0];

    const cardsHtml = list.map((person) => {
      const isSelf = person.id === this.student?.id;
      const isActive = hasActiveTurn
        ? person.id === this.activeTurnId
        : (!this.hasStarted && person.id === (list[0]?.id));
      const isDimmed = !isActive;
      const nickname = this._formatNickname(person, isSelf ? 'You' : 'Partner');
      const initial = (person?.name || nickname || 'S').trim().charAt(0).toUpperCase();
      const stateCls = isActive ? ' is-active-neutral' : (isDimmed ? ' is-monochrome' : '');
      const cls = `conv-speaker-btn conv-speaker-card-btn conv-neutral-member-card${isTrio ? ' is-trio' : ''}${stateCls}`;
      const avatarHtml = person?.photo_url
        ? `<img src="${person.photo_url}" alt="${nickname}" class="conv-avatar-img">`
        : initial;
      const statusTxt = isActive
        ? (this.hasStarted ? 'Speaking...' : 'Ready')
        : 'Waiting';
      return `
        <div class="${cls}" data-speaker-id="${person.id}">
          <div class="conv-card-avatar">${avatarHtml}</div>
          <div class="conv-card-info">
            <span class="conv-card-name">${nickname}</span>
            <span class="conv-card-status-txt">${statusTxt}</span>
          </div>
        </div>
      `;
    }).join('');

    let unifiedBarHtml = '';
    if (!this.hasStarted) {
      const starterName = activePerson ? this._formatNickname(activePerson, activePerson.id === this.student?.id ? 'You' : 'Partner') : 'Start';
      const startLbl = `▶ START (${starterName.toUpperCase()})`;
      unifiedBarHtml = `
        <button type="button" id="btn-start-dialogue" class="conv-unified-bar is-standby-red">
          <span class="conv-turn-fill" id="conv-turn-fill" style="width:0%;"></span>
          <span class="conv-unified-lbl">${startLbl}</span>
          <span class="conv-unified-time">${this._formatTurnElapsed()}</span>
        </button>
      `;
    } else if (this.isQuestionCompleted && !this.isSessionCompleted) {
      const nextLbl = this.isTopicMode ? 'NEXT TOPIC →' : 'NEXT QUESTION →';
      unifiedBarHtml = `
        <button type="button" id="btn-next-question" class="conv-unified-bar is-ready-blue">
          <span class="conv-turn-fill" id="conv-turn-fill" style="width:100%; background:#0369a1; opacity:0.92;"></span>
          <span class="conv-unified-lbl">${nextLbl}</span>
          <span class="conv-unified-time">READY</span>
        </button>
      `;
    } else if (!this.isSessionCompleted) {
      const isMyTurn = this.activeTurnId === this.student?.id;
      if (isMyTurn) {
        unifiedBarHtml = `
          <button type="button" id="btn-unified-speak-bar" class="conv-unified-bar is-recording-stage">
            <span class="conv-turn-fill" id="conv-turn-fill" style="width:0%; background:#ef4444; opacity:1;"></span>
            <span class="conv-unified-lbl">RECORDING</span>
            <span class="conv-unified-time">${this._formatTurnElapsed()}</span>
          </button>
        `;
      } else {
        const activeName = activePerson ? this._formatNickname(activePerson, 'Partner') : 'Partner';
        unifiedBarHtml = `
          <button type="button" id="btn-unified-speak-bar" class="conv-unified-bar is-peer-waiting" disabled>
            <span class="conv-unified-lbl">WAITING FOR ${activeName.toUpperCase()}...</span>
            <span class="conv-unified-time">LIVE</span>
          </button>
        `;
      }
    }

    wrap.className = `conv-speaker-buttons${isTrio ? ' is-trio' : ''}`;
    wrap.innerHTML = cardsHtml + (unifiedBarHtml ? `<div class="conv-flow-cta-row">${unifiedBarHtml}</div>` : '');

    if (panelRight) {
      panelRight.style.display = this.isSessionCompleted ? 'flex' : 'none';
    }

    const startBtn = document.getElementById('btn-start-dialogue');
    if (startBtn) startBtn.onclick = null;
    this._updateTurnProgressVisuals();
  }

  _initWaitingPool() {
    const poolPanel = document.getElementById('conv-pool-panel');
    if (!poolPanel || !this.sb || !this.testId) return;

    poolPanel.style.display = 'flex';

    const allowedIds = this._testMeta?.payload?.test_session?.allowed_student_ids || [];
    const expectedCount = Array.isArray(allowedIds) && allowedIds.length >= 2 ? allowedIds.length : 0;
    let remainingSec = 120;

    const updateCountdownLabel = () => {
      const el = document.getElementById('pool-countdown');
      if (!el) return;
      const m = String(Math.floor(remainingSec / 60)).padStart(2, '0');
      const s = String(remainingSec % 60).padStart(2, '0');
      el.textContent = `${m}:${s}`;
    };

    const renderPoolGrid = () => {
      const statusEl = document.getElementById('pool-status-text');
      const listEl = document.getElementById('pool-members-list');
      if (statusEl) {
        const expTxt = expectedCount >= 2 ? ` / ${expectedCount}` : '';
        statusEl.textContent = `Waiting Room · ${this.poolMembers.length}${expTxt}`;
      }
      if (listEl) {
        listEl.innerHTML = this.poolMembers.map(m => {
          const isSelf = m.id === this.student.id;
          const label = isSelf ? `${this._formatCallName(m)} (You)` : this._formatCallName(m);
          const initial = (m.name || 'S').trim().charAt(0).toUpperCase();
          const avatarHtml = m.photo_url
            ? `<img src="${m.photo_url}" alt="${label}" class="conv-avatar-img">`
            : initial;
          return `
            <div class="conv-pool-person${isSelf ? ' is-self' : ''}">
              <div class="conv-pool-avatar">${avatarHtml}</div>
              <div class="conv-pool-name">${label}</div>
            </div>
          `;
        }).join('');
      }
    };

    const buildAndBroadcastPairs = async (requireLeader = true) => {
      if (this.poolAssigned || this.poolMembers.length < 2) return;
      const sorted = [...this.poolMembers].sort((a, b) => String(a.id).localeCompare(String(b.id)));
      if (requireLeader && sorted[0]?.id !== this.student.id) return;

      const shuffled = [...sorted];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      const topicCount = Math.max(1, (this.topicOptions || []).length);
      const topicDeck = Array.from({ length: topicCount }, (_, idx) => idx);
      for (let i = topicDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [topicDeck[i], topicDeck[j]] = [topicDeck[j], topicDeck[i]];
      }
      const rooms = [];
      for (let i = 0; i < shuffled.length; i += 2) {
        const assignedTopicIdx = topicDeck[rooms.length % topicCount];
        const rawTopic = this.topicOptions?.[assignedTopicIdx]?.title || `Topic ${assignedTopicIdx + 1}`;
        const assignedTopicTitle = String(rawTopic).replace(/^\d+\.\s*/, '').trim();
        if (i + 3 === shuffled.length) {
          rooms.push({
            roomCode: `DIAL-${Math.floor(1000 + Math.random() * 9000)}`,
            topicIndex: assignedTopicIdx,
            topicTitle: assignedTopicTitle,
            members: [shuffled[i], shuffled[i + 1], shuffled[i + 2]]
          });
          break;
        }
        rooms.push({
          roomCode: `DIAL-${Math.floor(1000 + Math.random() * 9000)}`,
          topicIndex: assignedTopicIdx,
          topicTitle: assignedTopicTitle,
          members: [shuffled[i], shuffled[i + 1]].filter(Boolean)
        });
      }

      try {
        await this.poolChannel?.send({
          type: 'broadcast',
          event: 'pool_msg',
          payload: { type: 'pool_assigned', rooms }
        });
      } catch (_) {}
      this._handlePoolAssigned(rooms);
    };

    const poolChanName = `exam_pool_${this.testId}`;
    this.poolChannel = this.sb.channel(poolChanName, {
      config: { broadcast: { self: false }, presence: { key: this.student.id } }
    });

    this.poolChannel
      .on('broadcast', { event: 'pool_msg' }, ({ payload }) => {
        if (payload?.type === 'pool_assigned' && Array.isArray(payload.rooms)) {
          this._handlePoolAssigned(payload.rooms);
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = this.poolChannel.presenceState();
        const unique = new Map();
        Object.values(state).forEach(arr => {
          (arr || []).forEach(p => { if (p?.id) unique.set(p.id, p); });
        });
        this.poolMembers = Array.from(unique.values());
        renderPoolGrid();
        if (expectedCount >= 2 && this.poolMembers.length >= expectedCount) {
          buildAndBroadcastPairs(true);
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await this.poolChannel.track({
            id: this.student.id,
            name: this.student.name,
            gender: this.student.gender || 'male',
            birth_date: this.student.birth_date || null,
            city: this.student.city || null,
            photo_url: this.student.photo_url || null,
            joinedAt: Date.now()
          });
          updateCountdownLabel();
          this.poolCountdownTimer = setInterval(() => {
            if (this.poolAssigned) {
              clearInterval(this.poolCountdownTimer);
              return;
            }
            remainingSec = Math.max(0, remainingSec - 1);
            updateCountdownLabel();
            if (remainingSec === 0) {
              clearInterval(this.poolCountdownTimer);
              buildAndBroadcastPairs(true);
            }
          }, 1000);
        }
      });
  }

  _handlePoolAssigned(rooms) {
    if (this.poolAssigned) return;
    const myRoom = (rooms || []).find(r => (r.members || []).some(m => m.id === this.student.id));
    if (!myRoom) return;
    this.poolAssigned = true;
    if (this.poolCountdownTimer) clearInterval(this.poolCountdownTimer);
    setTimeout(() => {
      try { this.poolChannel?.unsubscribe(); } catch (_) {}
    }, 400);

    this.participants = myRoom.members || [];
    const others = this.participants.filter(m => m.id !== this.student.id);
    this._renderParticipantsStrip(others);

    this.isInitiator = this.participants[0]?.id === this.student.id;
    this.roomCode = myRoom.roomCode;
    const assignedTopicIdx = typeof myRoom.topicIndex === 'number' ? myRoom.topicIndex : 0;

    this._renderPairingAnimation(rooms, async () => {
      await this.joinRoom(this.roomCode);
      others.forEach(o => this._onPeerJoined(o));
      this.applySelectedTopic(assignedTopicIdx, false);
      this.lockTopicAndStart(false, this.participants[0]?.id);
    });
  }

  _renderPairingAnimation(rooms, onDone) {
    const grid = document.getElementById('pool-members-list');
    const stage = document.getElementById('pool-pairing-stage');
    const statusEl = document.getElementById('pool-status-text');
    const timerEl = document.getElementById('pool-countdown');
    if (statusEl) statusEl.textContent = 'Dialogue Start';
    if (timerEl) timerEl.textContent = 'READY';
    if (grid) grid.style.display = 'none';
    if (stage) {
      stage.style.display = 'flex';
      stage.innerHTML = (rooms || []).map((room, idx) => {
        const isMyPair = (room.members || []).some(m => m.id === this.student.id);
        const isTrioRoom = (room.members || []).length >= 3;
        const rawTopic = room.topicTitle || this.topicOptions?.[room.topicIndex || 0]?.title || 'Assigned Topic';
        const topicName = String(rawTopic).replace(/^\d+\.\s*/, '').trim();
        const topicMidHtml = `<div class="conv-pairing-topic-mid">${topicName}</div>`;
        const membersHtml = (room.members || []).map((m, mIdx) => {
          const isSelf = m.id === this.student.id;
          const label = isSelf ? `${this._formatCallName(m)} (You)` : this._formatCallName(m);
          const initial = (m.name || 'S').trim().charAt(0).toUpperCase();
          const avatarHtml = m.photo_url
            ? `<img src="${m.photo_url}" alt="${label}" class="conv-avatar-img">`
            : initial;
          const sep = (!isTrioRoom && mIdx === 0) ? topicMidHtml : '';
          return `
            <div class="conv-pool-person${isSelf ? ' is-self' : ''}">
              <div class="conv-pool-avatar">${avatarHtml}</div>
              <div class="conv-pool-name">${label}</div>
            </div>${sep}
          `;
        }).join('');
        return `<div class="conv-pairing-group${isMyPair ? ' is-my-pair' : ''}${isTrioRoom ? ' is-trio-pair' : ''}" style="animation-delay:${idx * 120}ms;">${isTrioRoom ? topicMidHtml : ''}${membersHtml}</div>`;
      }).join('');
    }
    setTimeout(() => {
      if (typeof onDone === 'function') onDone();
    }, 1800);
  }

  _renderParticipantsStrip() {
    this._renderSpeakerButtons();
  }

  passTurnToPeer(opts = {}) {
    const autoAdvanced = Boolean(opts?.autoAdvanced);
    if (!this.hasStarted || this.isQuestionCompleted || this.isSessionCompleted) return false;
    if (this.activeTurnId && this.activeTurnId !== this.student.id) return false;
    const list = (this.participants && this.participants.length >= 2)
      ? this.participants
      : [this.student, this.peer].filter(Boolean);
    if (list.length < 2) return false;
    const curIdx = list.findIndex(p => p.id === this.student.id);
    const nextPerson = list[(curIdx + 1) % list.length];
    if (!nextPerson?.id) return false;

    const elapsedSec = this._turnStartedAt ? (Date.now() - this._turnStartedAt) / 1000 : 0;
    const minSec = Number(this.minTurnSeconds ?? 15);
    if (!autoAdvanced && minSec > 0 && elapsedSec < minSec) {
      const rem = Math.max(1, Math.ceil(minSec - elapsedSec));
      const remTxt = rem >= 60 ? `${Math.floor(rem / 60)}m ${rem % 60}s` : `${rem}s`;
      this._showTurnSignal(`Recording not complete yet — speak at least ${minSec >= 60 ? `${Math.round(minSec / 60)}m` : `${minSec}s`} (${remTxt} left).`);
      return false;
    }
    const minVoiceMs = Number(this.minTurnActiveVoiceMs ?? 1500);
    const hasVoice = autoAdvanced || minVoiceMs <= 0 || this._turnActiveVoiceMs >= minVoiceMs || (this._audioChunkBytes || 0) >= 800;
    if (!hasVoice) {
      this._showTurnSignal('No voice detected — please speak clearly before passing turn.');
      return false;
    }

    const qIdx = Number(this.currentQuestionIndex || 0);
    if (!this.questionSpeakerTurns) this.questionSpeakerTurns = {};
    if (!this.questionSpeakerTurns[qIdx]) this.questionSpeakerTurns[qIdx] = {};
    this.questionSpeakerTurns[qIdx][this.student.id] = (this.questionSpeakerTurns[qIdx][this.student.id] || 0) + 1;

    if (!this.questionMetrics) this.questionMetrics = {};
    if (!this.questionMetrics[qIdx]) this.questionMetrics[qIdx] = { speakers: {}, audioArchived: false };
    if (!this.questionMetrics[qIdx].speakers[this.student.id]) {
      this.questionMetrics[qIdx].speakers[this.student.id] = { spokenSec: 0, activeVoiceSec: 0, turns: 0 };
    }
    const spkMetric = this.questionMetrics[qIdx].speakers[this.student.id];
    spkMetric.spokenSec += Math.max(1, Math.round(elapsedSec));
    spkMetric.activeVoiceSec += Math.round((this._turnActiveVoiceMs || 0) / 1000);
    spkMetric.turns += 1;

    this.questionTurnCount = (this.questionTurnCount || 0) + 1;
    this._turnSeq = (this._turnSeq || 0) + 1;
    const allDoneForQuestion = this.isTopicMode
      ? false
      : list.every(p => (this.questionSpeakerTurns[qIdx][p.id] || 0) >= 3);
    const totalQs = (this.topicData?.guidedQuestions || []).length || 10;

    if (allDoneForQuestion) {
      this._finalizeQuestionAudio(qIdx);
      if (qIdx < totalQs - 1) {
        this.isQuestionCompleted = true;
        this._applyTurnState(null);
        this._renderTopicData();
        this._broadcast({
          type: 'turn_pass',
          nextSpeakerId: null,
          questionTurnCount: this.questionTurnCount,
          questionIndex: qIdx,
          speakerTurns: this.questionSpeakerTurns[qIdx],
          questionMetrics: this.questionMetrics[qIdx],
          questionCompleted: true,
          turnSeq: this._turnSeq
        });
        return true;
      }
      this.isSessionCompleted = true;
      this.isQuestionCompleted = true;
      this._applyTurnState(null);
      this._renderTopicData();
      this._broadcast({
        type: 'turn_pass',
        nextSpeakerId: null,
        questionTurnCount: this.questionTurnCount,
        questionIndex: qIdx,
        speakerTurns: this.questionSpeakerTurns[qIdx],
        questionMetrics: this.questionMetrics[qIdx],
        completed: true,
        turnSeq: this._turnSeq
      });
      return true;
    }

    this._applyTurnState(nextPerson.id);
    this._renderTopicData();
    this._broadcast({
      type: 'turn_pass',
      nextSpeakerId: nextPerson.id,
      questionTurnCount: this.questionTurnCount,
      questionIndex: qIdx,
      speakerTurns: this.questionSpeakerTurns[qIdx],
      questionMetrics: this.questionMetrics[qIdx],
      turnSeq: this._turnSeq
    });
    return true;
  }

  setQuestionIndex(index, broadcast = false) {
    const qs = this.topicData?.guidedQuestions || [];
    if (!qs.length) return;
    const safeIdx = Math.max(0, Math.min(qs.length - 1, Number(index) || 0));
    this.currentQuestionIndex = safeIdx;
    if (this.pacing) this.pacing.currentQuestionIndex = safeIdx;
    this.questionTurnCount = 0;
    this._renderTopicData();
    this._updateDeadlineOrRoundBadge();
    if (broadcast) {
      this._broadcast({ type: 'prompt_step', questionIndex: safeIdx });
    }
  }

  _bindDomEvents() {
    const lockBtn = document.getElementById('btn-lock-topic');
    if (lockBtn) {
      lockBtn.onclick = () => this.lockTopicAndStart(true);
    }

    // Room code copy
    const roomCodeBadge = document.getElementById('room-code-badge');
    if (roomCodeBadge) {
      roomCodeBadge.onclick = () => {
        if (this.roomCode) {
          navigator.clipboard?.writeText(this.roomCode);
          roomCodeBadge.textContent = 'COPIED!';
          setTimeout(() => {
            roomCodeBadge.textContent = `ROOM: ${this.roomCode}`;
          }, 1500);
        }
      };
    }

    // Turn-taking action button (Done Speaking -> Pass Turn)
    const btnTurnAction = document.getElementById('btn-turn-action');
    if (btnTurnAction) {
      btnTurnAction.onclick = () => this.passTurnToPeer();
    }

    // Delegated click handler on speaker bar container (immune to innerHTML re-renders)
    const speakerWrap = document.getElementById('conv-speaker-buttons');
    if (speakerWrap && !speakerWrap._delegatedBound) {
      speakerWrap._delegatedBound = true;
      speakerWrap.addEventListener('click', (e) => {
        const startEl = e.target.closest('#btn-start-dialogue');
        if (startEl) { this.startDialogueSession(true); return; }
        const nextEl = e.target.closest('#btn-next-question');
        if (nextEl) { this.advanceToNextQuestion(true); return; }
        const speakEl = e.target.closest('#btn-unified-speak-bar');
        if (speakEl && !speakEl.disabled) { this.passTurnToPeer(); }
      });
    }

    // STT toggle
    const btnStt = document.getElementById('btn-toggle-stt');
    if (btnStt) {
      btnStt.onclick = () => {
        if (this.pacing) {
          const active = this.pacing.toggleSTT();
          btnStt.classList.toggle('conv-btn-active', active);
          btnStt.classList.toggle('conv-btn-secondary', !active);
          btnStt.querySelector('span:last-child').textContent = active ? 'STT: ON' : 'STT: OFF';
        }
      };
    }

    // Signal turn
    const btnTurn = document.getElementById('btn-turn-cue');
    if (btnTurn) {
      btnTurn.onclick = () => {
        this._broadcast({
          type: 'turn_cue',
          speakerName: this.student.name
        });
        this._showTurnSignal(`${this.student.name} requested turn.`);
      };
    }

    // Advance Stage
    const btnNext = document.getElementById('btn-next-stage');
    if (btnNext) {
      btnNext.onclick = () => {
        if (this.pacing) {
          const next = Math.min(4, this.pacing.currentStage + 1);
          this.pacing.advanceStage(next, true);
        }
      };
    }

    // End Session (Embedded Submit Gate or Direct Submit)
    const btnEnd = document.getElementById('btn-end-session');
    if (btnEnd) {
      btnEnd.onclick = () => {
        if (this.embeddedInTestRoom && typeof this.onEmbeddedSubmit === 'function') {
          this.onEmbeddedSubmit();
        } else {
          this.finishAndEvaluate();
        }
      };
    }

    // Return to dashboard
    const btnDash = document.getElementById('btn-return-dashboard');
    if (btnDash) {
      btnDash.onclick = () => {
        const inst = String(this.student?.institution_name || new URLSearchParams(window.location.search).get('inst') || '').trim().toUpperCase();
        window.location.href = (inst === 'CEC' || inst === 'TOP') ? `lobby.html?inst=${inst}` : 'lobby.html';
      };
    }

    // Lobby buttons
    const btnCreate = document.getElementById('btn-create-room');
    if (btnCreate) {
      btnCreate.onclick = () => {
        const prefix = this.testId ? 'DIAL-' : 'CONV-';
        const randCode = prefix + Math.floor(1000 + Math.random() * 9000);
        this.isInitiator = true;
        this.joinRoom(randCode);
      };
    }

    const btnJoin = document.getElementById('btn-join-room');
    if (btnJoin) {
      btnJoin.onclick = () => {
        const inputCode = document.getElementById('input-room-code')?.value.trim().toUpperCase();
        if (inputCode) {
          this.joinRoom(inputCode);
        } else {
          this._showTurnSignal('Please enter a valid room code.');
        }
      };
    }
  }

  _showLobbyModal() {
    const modal = document.getElementById('lobby-modal');
    if (modal) {
      modal.style.display = 'flex';
      const titleEl = document.getElementById('lobby-modal-title');
      if (titleEl) {
        titleEl.textContent = (this.testTitle || 'DIALOGUE').toUpperCase();
      }
      if (this.testId && this.sb && !this.poolChannel && !this.poolAssigned) {
        this._initWaitingPool();
      }
    }
  }

  _hideLobbyModal() {
    const modal = document.getElementById('lobby-modal');
    if (modal) modal.style.display = 'none';
  }

  /**
   * Connect to Supabase Realtime channel and establish WebRTC mesh
   */
  async joinRoom(roomCode) {
    this.roomCode = roomCode;
    this._hideLobbyModal();

    const roomBadge = document.getElementById('room-code-badge');
    if (roomBadge) roomBadge.textContent = `ROOM: ${this.roomCode}`;

    // Update URL without reload
    const url = new URL(window.location.href);
    url.searchParams.set('room', this.roomCode);
    window.history.replaceState({}, '', url.toString());

    // 1. Initialize Pacing Engine
    this.pacing = new DialoguePacingEngine({
      durationMinutes: 60,
      studentInfo: this.student,
      targetVocab: this.topicData.targetVocab,
      onTick: (tick) => this._renderTimerTick(tick),
      onStageChange: (stage, def) => this._renderStageChange(stage, def),
      onNewTurn: (turn) => this._appendTranscriptBubble(turn),
      onInterimTranscript: (text) => this._renderInterimTranscript(text),
      onVocabUsed: (vocab) => this._markVocabUsed(vocab),
      onSpeakingBalance: (balance) => this._renderSpeakingBalance(balance),
      onSessionComplete: (payload) => this.finishAndEvaluate(payload),
      broadcastSync: (msg) => this._broadcast(msg)
    });

    // 2. Initialize WebRTC Call Engine
    this.webrtc = new WebRTCCallEngine({
      signalingSend: (signal) => this._broadcast({ type: 'webrtc_signal', signal }),
      onRemoteStream: () => {
        this._updateNetworkPill('connected', 'P2P Audio Connected');
      },
      onLocalVolume: (vol) => {
        const bar = document.getElementById('vu-bar-self');
        if (bar) bar.style.width = `${vol}%`;
        const card = document.getElementById('speaker-card-self');
        if (card) card.classList.toggle('speaking', vol > 15);

        this.currentVolume = vol;
        if (this.webrtc?.localStream && !this._audioRec) {
          this._ensureDialogueAudioRecorder();
        }
        // Live mic health, voice-capture button animation & silent-mic recovery
        const isMyActiveTurn = this.hasStarted && !this.isSessionCompleted && this.activeTurnId === this.student?.id;
        const myActiveBtn = document.querySelector('.conv-speaker-btn.is-my-active-turn');
        if (myActiveBtn) {
          const micLevel = Math.min(1, Math.max(0.15, vol / 45)).toFixed(2);
          myActiveBtn.style.setProperty('--mic-level', micLevel);
          if (vol > 6) {
            myActiveBtn.classList.add('is-capturing-voice');
            clearTimeout(this._voiceCaptureAnimTimer);
            this._voiceCaptureAnimTimer = setTimeout(() => {
              const btn = document.querySelector('.conv-speaker-btn.is-my-active-turn');
              if (btn) btn.classList.remove('is-capturing-voice');
            }, 350);
          }
        }
        if (isMyActiveTurn) {
          const nowMs = Date.now();
          if (vol > 6) {
            this._turnActiveVoiceMs = (this._turnActiveVoiceMs || 0) + Math.min(250, nowMs - (this._lastVoiceTickAt || nowMs));
            this._lastVoiceTickAt = nowMs;
          } else {
            this._lastVoiceTickAt = null;
          }
          if ((this.currentQuestionIndex || 0) === 0 && (this.questionTurnCount || 0) === 0 && this._turnStartedAt && (nowMs - this._turnStartedAt) > 4000 && this._audioChunkBytes === 0 && !this._earlyMicWarned) {
            this._earlyMicWarned = true;
            this._restartRecorderWithRawStream();
            this._showTurnSignal('Mic not capturing audio yet — please check mic permission or speak closer!');
          }
          if (vol > 5) {
            this._lastNonSilentMicAt = nowMs;
            // If recorder has produced 0 bytes despite live mic volume, fall back to raw localStream
            if (this._audioRec && this._audioChunkBytes === 0 && this._audioRecStartedAt && (nowMs - this._audioRecStartedAt) > 4000 && !this._usingRawRecFallback) {
              this._restartRecorderWithRawStream();
            }
          } else {
            if (!this._lastNonSilentMicAt) this._lastNonSilentMicAt = nowMs;
            if ((nowMs - this._lastNonSilentMicAt) > 8000) {
              if (this.webrtc?.audioContext?.state === 'suspended') {
                this.webrtc.audioContext.resume().catch(() => {});
              }
              if (this.webrtc?.localStream) {
                this.webrtc.localStream.getAudioTracks().forEach(t => { if (!t.enabled) t.enabled = true; });
              }
              if (!this._lastSilentMicWarnAt || (nowMs - this._lastSilentMicWarnAt) > 20000) {
                this._lastSilentMicWarnAt = nowMs;
                this._showTurnSignal('Mic not detecting audio — check mic permission or speak closer to the mic.');
              }
            }
          }
        } else {
          this._lastNonSilentMicAt = null;
        }
        if (vol > 15) {
          this.setAvatarState('listening');
          clearTimeout(this._avatarIdleTimer);
          this._avatarIdleTimer = setTimeout(() => {
            if (this.avatarState === 'listening') this.setAvatarState('idle');
          }, 1200);
        }
      },
      onRemoteVolume: (vol) => {
        const bar = document.getElementById('vu-bar-peer');
        if (bar) bar.style.width = `${vol}%`;
        const card = document.getElementById('speaker-card-peer');
        if (card) card.classList.toggle('speaking', vol > 15);

        this.remoteVolume = vol;
        if (vol > 15) {
          this.setAvatarState('speaking');
          clearTimeout(this._avatarIdleTimer);
          this._avatarIdleTimer = setTimeout(() => {
            if (this.avatarState === 'speaking') this.setAvatarState('idle');
          }, 1200);
        }
      },
      onConnectionStateChange: (state) => {
        if (state === 'connected') {
          this._updateNetworkPill('connected', 'P2P Opus &bull; Active');
        } else if (state === 'disconnected' || state === 'failed') {
          this._updateNetworkPill('disconnected', 'Reconnecting...');
        }
      }
    });

    // 3. Connect Supabase Realtime Channel
    this._connectRealtimeChannel();

    // 4. Update UI labels & restore persisted progress across refresh
    this._renderStudentSlot('self', this.student, 'You');
    const restored = this._restoreRoomState();
    if (!restored) {
      this._renderSpeakerButtons();
      this._saveRoomState();
    }
  }

  _connectRealtimeChannel() {
    this._channelSubscribed = false;
    const channelName = `conv_${this.roomCode}`;
    this.channel = this.sb.channel(channelName, {
      config: { broadcast: { self: false }, presence: { key: this.student.id } }
    });

    this.channel
      .on('broadcast', { event: 'room_msg' }, ({ payload }) => {
        this._handleBroadcastMessage(payload);
      })
      .on('presence', { event: 'sync' }, () => {
        const state = this.channel.presenceState();
        this._handlePresenceSync(state);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          this._channelSubscribed = true;
          this._updateNetworkPill('connecting', 'Waiting for peer...');
          await this.channel.track({
            id: this.student.id,
            name: this.student.name,
            role: this.student.role,
            onlineAt: new Date().toISOString()
          });

          // Flush any critical broadcasts queued before channel finished subscribing
          if (Array.isArray(this._pendingBroadcasts) && this._pendingBroadcasts.length > 0) {
            const queued = [...this._pendingBroadcasts];
            this._pendingBroadcasts = [];
            queued.forEach(m => this._broadcast(m));
          }

          // Announce presence & request latest room state if joining/reconnecting late
          this._broadcast({
            type: 'peer_joined',
            student: this.student
          });
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this._channelSubscribed = false;
        }
      });
  }

  _broadcast(msg) {
    if (!this.channel || !this._channelSubscribed) {
      if (['session_start', 'topic_lock', 'turn_pass', 'prompt_step', 'session_complete', 'room_state_sync'].includes(msg?.type)) {
        if (!this._pendingBroadcasts) this._pendingBroadcasts = [];
        this._pendingBroadcasts.push(msg);
      }
      return;
    }
    // Minimize Supabase Realtime usage: skip turn/stage/transcript broadcasts while waiting solo
    if (!this.peer && ['turn_cue', 'stage_advance', 'transcript_turn', 'topic_select'].includes(msg?.type)) {
      return;
    }
    this.channel.send({
      type: 'broadcast',
      event: 'room_msg',
      payload: {
        senderId: this.student.id,
        ...msg
      }
    });
  }

  async _handleBroadcastMessage(payload) {
    if (!payload || payload.senderId === this.student.id) return;

    switch (payload.type) {
      case 'peer_joined':
        this._onPeerJoined(payload.student);
        if (this._hasFinished) {
          this._broadcast({
            type: 'session_complete'
          });
          break;
        }
        // Sync full active room state so any late-subscribing device in a 2- or 3-student room never gets stuck on Start
        if (this.hasStarted || this.topicLocked || this.isInitiator) {
          this._broadcast({
            type: 'room_state_sync',
            targetId: payload.senderId,
            topicIndex: this.selectedTopicIndex,
            topicLocked: this.topicLocked,
            hasStarted: this.hasStarted,
            activeTurnId: this.activeTurnId,
            currentQuestionIndex: this.currentQuestionIndex,
            questionTurnCount: this.questionTurnCount,
            questionSpeakerTurns: this.questionSpeakerTurns,
            isQuestionCompleted: this.isQuestionCompleted,
            isSessionCompleted: this.isSessionCompleted
          });
        }
        break;

      case 'room_state_sync': {
        if (payload.targetId && payload.targetId !== this.student.id) break;
        const incomingSeq = Number(payload.turnSeq || 0);
        if (incomingSeq > 0 && incomingSeq < (this._turnSeq || 0)) break;
        if (incomingSeq > (this._turnSeq || 0)) this._turnSeq = incomingSeq;
        if (typeof payload.topicIndex === 'number') {
          this.applySelectedTopic(payload.topicIndex, false);
        }
        if (payload.topicLocked && !this.topicLocked) {
          this.lockTopicAndStart(false, payload.activeTurnId);
        }
        if (typeof payload.questionTurnCount === 'number') {
          this.questionTurnCount = Math.max(this.questionTurnCount || 0, payload.questionTurnCount);
        }
        if (payload.questionSpeakerTurns && typeof payload.questionSpeakerTurns === 'object') {
          this.questionSpeakerTurns = { ...(this.questionSpeakerTurns || {}), ...payload.questionSpeakerTurns };
        }
        if (payload.questionMetrics && typeof payload.questionMetrics === 'object') {
          this.questionMetrics = { ...(this.questionMetrics || {}), ...payload.questionMetrics };
        }
        if (typeof payload.currentQuestionIndex === 'number' && payload.currentQuestionIndex > (this.currentQuestionIndex || 0)) {
          this.isQuestionCompleted = false;
          this.setQuestionIndex(payload.currentQuestionIndex, false);
        }
        if (typeof payload.topicTimeLeftSec === 'number' && this.isTopicMode) {
          this._topicTimeLeftSec = Math.min(this._topicTimeLeftSec || payload.topicTimeLeftSec, payload.topicTimeLeftSec);
          this._updateTopicTimerUi();
        }
        if (payload.isQuestionCompleted !== undefined) {
          this.isQuestionCompleted = Boolean(payload.isQuestionCompleted);
          if (this.isQuestionCompleted) this._stopTopicTimer();
        }
        if (payload.isSessionCompleted) this.isSessionCompleted = true;
        if (payload.hasStarted && !this.hasStarted) {
          this.startDialogueSession(false, payload.activeTurnId);
        } else if (payload.hasStarted && (incomingSeq > 0 || (payload.activeTurnId !== undefined && this.activeTurnId !== payload.activeTurnId))) {
          this._applyTurnState(payload.activeTurnId ?? null);
          this._renderTopicData();
        }
        break;
      }

      case 'topic_select':
        this.applySelectedTopic(payload.topicIndex, false);
        this._showTurnSignal(`Shared topic synced: ${this.topicData.title}`);
        break;

      case 'topic_lock':
        this.applySelectedTopic(payload.topicIndex, false);
        this.lockTopicAndStart(false, payload.activeTurnId);
        this._showTurnSignal(`Topic locked: ${this.topicData.title}. Press Start when ready!`);
        break;

      case 'session_start':
        if (typeof payload.turnSeq === 'number') this._turnSeq = Math.max(this._turnSeq || 0, payload.turnSeq);
        this.startDialogueSession(false, payload.activeTurnId);
        break;

      case 'turn_pass':
        if (typeof payload.turnSeq === 'number') this._turnSeq = Math.max(this._turnSeq || 0, payload.turnSeq);
        if (typeof payload.questionTurnCount === 'number') {
          this.questionTurnCount = payload.questionTurnCount;
        }
        if (typeof payload.questionIndex === 'number' && payload.speakerTurns) {
          if (!this.questionSpeakerTurns) this.questionSpeakerTurns = {};
          this.questionSpeakerTurns[payload.questionIndex] = payload.speakerTurns;
        }
        if (typeof payload.questionIndex === 'number' && payload.questionMetrics) {
          if (!this.questionMetrics) this.questionMetrics = {};
          this.questionMetrics[payload.questionIndex] = payload.questionMetrics;
        }
        if (payload.questionCompleted === true) {
          this.isQuestionCompleted = true;
          if (typeof payload.questionIndex === 'number') {
            this._finalizeQuestionAudio(payload.questionIndex);
          }
        }
        if (payload.completed === true) {
          this.isSessionCompleted = true;
          this.isQuestionCompleted = true;
          if (typeof payload.questionIndex === 'number') {
            this._finalizeQuestionAudio(payload.questionIndex);
          }
        }
        if (payload.nextSpeakerId !== undefined) {
          this._applyTurnState(payload.nextSpeakerId);
        }
        this._renderTopicData();
        break;

      case 'prompt_step':
        if (typeof payload.turnSeq === 'number') this._turnSeq = Math.max(this._turnSeq || 0, payload.turnSeq);
        if (typeof this.currentQuestionIndex === 'number' && payload.questionIndex !== this.currentQuestionIndex) {
          this._finalizeQuestionAudio(this.currentQuestionIndex);
        }
        this.isQuestionCompleted = false;
        this.setQuestionIndex(payload.questionIndex, false);
        if (payload.activeTurnId) {
          this._applyTurnState(payload.activeTurnId);
        }
        if (this.hasStarted && !this.isSessionCompleted) {
          this._ensureMicAndRecorder();
          if (this.isTopicMode) this._startTopicTimer(true);
        }
        break;

      case 'webrtc_signal':
        // Disabled: students sit together in person and hear each other directly.
        break;

      case 'transcript_turn':
        if (this.pacing && payload.turn) {
          this.pacing.receivePeerTurn(payload.turn);
        }
        break;

      case 'stage_advance':
        if (this.pacing) {
          this.pacing.syncFromPeer(payload);
        }
        break;

      case 'turn_cue':
        this._showTurnSignal(`${payload.speakerName || 'Peer'} signaled for a turn.`);
        break;

      case 'session_complete':
        this.finishAndEvaluate(null, false);
        break;
    }
  }

  async _hydrateStudentProfile() {
    if (!this.sb || !this.student?.id || String(this.student.id).startsWith('std_')) return;
    if (this.student.gender && this.student.birth_date && this.student.city && this.student.photo_url) return;
    try {
      const { data } = await this.sb
        .from('students')
        .select('name, gender, birth_date, city, photo_url')
        .eq('id', this.student.id)
        .single();
      if (data) {
        if (data.name) this.student.name = data.name;
        if (data.gender) this.student.gender = data.gender;
        if (data.birth_date) this.student.birth_date = data.birth_date;
        if (data.city) this.student.city = data.city;
        if (data.photo_url) this.student.photo_url = data.photo_url;
      }
    } catch (_) {}
  }

  _formatStudentMeta(person) {
    const parts = [];
    if (person?.birth_date) {
      const dob = new Date(person.birth_date);
      if (!Number.isNaN(dob.getTime())) {
        const now = new Date();
        let age = now.getFullYear() - dob.getFullYear();
        const m = now.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
        if (age > 0 && age < 100) parts.push(`${age} yrs`);
      }
    }
    if (person?.city) {
      const cleanCity = String(person.city).replace(/^(kab\.|kota)\s+/i, '').trim();
      if (cleanCity) parts.push(this._toCapitalCase(cleanCity));
    }
    return parts.length > 0 ? parts.join(' · ') : '—';
  }

  _renderStudentSlot(slot, person, fallback = 'Friend') {
    const nickname = this._formatNickname(person, fallback);
    const initial = (person?.name || fallback || 'S').trim().charAt(0).toUpperCase();

    const card = document.getElementById(`speaker-card-${slot}`);
    if (card && person?.id) {
      card.dataset.speakerId = person.id;
    }

    const slotNameEl = document.getElementById(`slot-name-${slot}`);
    if (slotNameEl) slotNameEl.textContent = nickname;

    const btnName = document.getElementById(`name-${slot}`);
    if (btnName) btnName.textContent = nickname;

    const avatarEl = document.getElementById(`avatar-${slot}`);
    if (avatarEl) {
      if (person?.photo_url) {
        avatarEl.innerHTML = `<img src="${person.photo_url}" alt="${nickname}" class="conv-avatar-img">`;
      } else {
        avatarEl.textContent = initial;
      }
    }
  }

  _formatNickname(person, fallback = 'Friend') {
    const nick = String(person?.nickname || person?.call_name || '').trim();
    if (nick) return this._toCapitalCase(nick);
    const raw = String(person?.name || '').trim();
    if (!raw) return fallback;
    const stripped = raw.replace(/^(mr|ms|mrs|miss)\.?\s+/i, '').trim();
    const parts = stripped.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return fallback;
    return this._toCapitalCase(parts[0]);
  }

  _toCapitalCase(str) {
    return String(str || '').trim().toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  }

  _formatCallName(person, fallback = 'Friend') {
    const raw = String(person?.name || '').trim();
    if (!raw) return fallback;
    const stripped = raw.replace(/^(mr|ms|mrs|miss)\.?\s+/i, '').trim();
    const first = this._toCapitalCase(stripped.split(/\s+/)[0] || fallback);
    const isFemale = String(person?.gender || '').toLowerCase() === 'female';
    return `${isFemale ? 'Ms.' : 'Mr.'} ${first}`;
  }

  _onPeerJoined(peerInfo) {
    if (!peerInfo?.id) return;
    if (!this._joinedPeerIds) this._joinedPeerIds = new Set();
    const isNewJoin = !this._joinedPeerIds.has(peerInfo.id);
    this._joinedPeerIds.add(peerInfo.id);

    if (!this.participants || this.participants.length < 2) {
      this.participants = [this.student, peerInfo].filter(Boolean);
    } else if (!this.participants.some(p => p.id === peerInfo.id)) {
      this.participants.push(peerInfo);
    }

    const others = this.participants.filter(p => p.id !== this.student?.id);
    const firstPeer = others[0] || peerInfo;
    this.peer = firstPeer;

    const topicBar = document.getElementById('conv-topic-lock-bar');
    if (topicBar) topicBar.style.display = 'flex';
    const waitBanner = document.getElementById('conv-waiting-banner');
    if (waitBanner && !this.topicLocked) {
      waitBanner.textContent = `${this._formatCallName(firstPeer)} joined!`;
    }

    this._renderStudentSlot('peer', firstPeer, 'Your Friend');
    if (others.length >= 2) {
      this._renderParticipantsStrip(others);
    }

    if (isNewJoin) {
      this._appendTranscriptBubble({
        isSelf: false,
        speakerName: 'System',
        text: `${this._formatCallName(peerInfo)} joined the dialogue.`,
        timestamp: new Date().toISOString()
      });
    }
  }

  async _handleWebRTCSignal(signal) {
    if (!signal || !this.webrtc) return;
    const pc = this.webrtc.pc;
    try {
      if (signal.type === 'offer') {
        if (pc && pc.signalingState !== 'stable') return;
        await this.webrtc.handleOffer(signal.sdp);
      } else if (signal.type === 'answer') {
        if (pc && pc.signalingState !== 'have-local-offer') return;
        await this.webrtc.handleAnswer(signal.sdp);
      } else if (signal.type === 'candidate') {
        if (pc && !pc.remoteDescription) return;
        await this.webrtc.handleCandidate(signal.candidate);
      }
    } catch (_) {}
  }

  _handlePresenceSync(state) {
    const userIds = Object.keys(state);
    if (userIds.length >= 2) {
      this._updateNetworkPill('connected', 'Live (2/2)');
    }
  }

  _updateNetworkPill(status, text) {
    const pill = document.getElementById('network-pill');
    const label = document.getElementById('network-text');
    if (pill) {
      pill.className = `conv-network-pill ${status}`;
    }
    if (label) {
      label.innerHTML = text;
    }
  }

  _renderTimerTick(tick) {
    const timerElem = document.getElementById('conv-timer');
    if (timerElem) {
      timerElem.textContent = `⏱️ ${tick.formattedTotal}`;
      timerElem.classList.toggle('warning', tick.totalRemaining < 300);
    }

    if (this.embeddedInTestRoom && !this.isTopicMode) {
      const timerDisp = document.getElementById('timer-display');
      if (timerDisp && tick?.formattedTotal) {
        timerDisp.textContent = tick.formattedTotal;
      }
    }

    const stageBadge = document.getElementById('stage-timer-badge');
    if (stageBadge) {
      stageBadge.textContent = `Stage ${tick.currentStage} Time: ${tick.formattedStage}`;
    }
  }

  _renderStageChange(stageNum, stageDef) {
    // Update topbar pills
    const pills = document.querySelectorAll('#stage-pills .conv-stage-pill');
    pills.forEach((p, idx) => {
      const pStage = idx + 1;
      p.classList.toggle('active', pStage === stageNum);
      p.classList.toggle('completed', pStage < stageNum);
    });

    // Update left panel
    const currentBadge = document.getElementById('current-stage-badge');
    if (currentBadge) currentBadge.textContent = `Current Stage: ${stageDef.name}`;

    const currentTitle = document.getElementById('current-stage-title');
    if (currentTitle) currentTitle.textContent = stageDef.headline;

    const list = document.getElementById('current-stage-guidelines');
    if (list && stageDef.guidelines) {
      list.innerHTML = stageDef.guidelines.map(g => `<li>${g}</li>`).join('');
    }

    // System announcement
    this._appendTranscriptBubble({
      isSelf: false,
      speakerName: 'System',
      text: `Advanced to Stage ${stageNum}: ${stageDef.name}`,
      timestamp: new Date().toISOString()
    });
  }

  _renderInterimTranscript(text) {
    if (document.getElementById('conv-questions-table')) return;
    const feed = document.getElementById('transcript-feed');
    if (!feed) return;
    // Skip live bubble injection when 10-question table is rendered
    if (document.getElementById('conv-questions-table')) return;
    let liveEl = document.getElementById('conv-live-interim-bubble');
    const clean = String(text || '').trim();
    if (!clean) {
      if (liveEl) liveEl.remove();
      return;
    }
    if (!liveEl) {
      liveEl = document.createElement('div');
      liveEl.id = 'conv-live-interim-bubble';
      liveEl.className = 'conv-turn-bubble mine';
      liveEl.style.opacity = '0.78';
      liveEl.style.borderStyle = 'dashed';
      feed.appendChild(liveEl);
    }
    liveEl.innerHTML = `
      <div class="conv-turn-meta">
        <strong>You (Speaking...)</strong>
        <span>Live</span>
      </div>
      <div>${clean.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
    `;
    feed.scrollTop = feed.scrollHeight;
  }

  _appendTranscriptBubble(turn) {
    if (document.getElementById('conv-questions-table')) return;
    const liveEl = document.getElementById('conv-live-interim-bubble');
    if (liveEl && turn?.isSelf) liveEl.remove();
    const feed = document.getElementById('transcript-feed');
    if (!feed) return;

    if (document.getElementById('conv-questions-table')) return;
    const bubble = document.createElement('div');
    const isSystem = turn.speakerName === 'System';
    bubble.className = `conv-turn-bubble ${isSystem ? 'system' : (turn.isSelf ? 'mine' : 'peer')}`;

    const timeStr = new Date(turn.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    bubble.innerHTML = `
      <div class="conv-turn-meta">
        <strong>${this._toCapitalCase(turn.speakerName)}</strong>
        <span>${timeStr}</span>
      </div>
      <div>${turn.text}</div>
    `;

    feed.appendChild(bubble);
    feed.scrollTop = feed.scrollHeight;
  }

  _markVocabUsed(vocab) {
    const chips = document.querySelectorAll('#conv-vocab-chips .conv-vocab-chip');
    chips.forEach(chip => {
      if (chip.textContent.trim().toLowerCase() === vocab.toLowerCase()) {
        chip.classList.add('used');
      }
    });
  }

  _renderSpeakingBalance() {
    // Speaking share bar removed per user request (redundant during live turn-taking)
  }

  _showTurnSignal(text) {
    const banner = document.getElementById('bottom-app-banner');
    if (!banner || !text) return;
    if (!this._defaultBannerHtml) this._defaultBannerHtml = banner.innerHTML;
    banner.innerHTML = `<span style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c); white-space:nowrap; overflow:hidden; padding:0 10px;">${String(text).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`;
    clearTimeout(this._bannerRestoreTimer);
    this._bannerRestoreTimer = setTimeout(() => {
      if (banner && this._defaultBannerHtml) banner.innerHTML = this._defaultBannerHtml;
    }, 3500);
  }

  _getProcessedRecordingStream() {
    // Always record directly from raw localStream (same reliable path as Monologue)
    // to avoid AudioContext suspension/silence bugs on mobile/Android browsers.
    return this.webrtc?.localStream || null;
  }

  _restartRecorderWithRawStream() {
    try {
      const oldRec = this._audioRec;
      this._audioRec = null;
      this._usingRawRecFallback = true;
      if (oldRec && oldRec.state !== 'inactive') {
        try { oldRec.stop(); } catch (_) {}
      }
      this._ensureDialogueAudioRecorder();
    } catch (_) {}
  }

  _ensureDialogueAudioRecorder() {
    if (this._audioRec || !this.webrtc?.localStream || typeof MediaRecorder === 'undefined') return;
    const hasLiveTrack = this.webrtc.localStream.getAudioTracks().some(t => t.readyState === 'live');
    if (!hasLiveTrack) return;
    if (this._recStopPromise) {
      if (!this._waitingRecRestart) {
        this._waitingRecRestart = true;
        this._recStopPromise.finally(() => {
          this._waitingRecRestart = false;
          if (!this.isSessionCompleted && !this._hasFinished) {
            this._ensureDialogueAudioRecorder();
          }
        });
      }
      return;
    }
    try {
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const mimeType = candidates.find(m => MediaRecorder.isTypeSupported?.(m)) || '';
      const opts = { audioBitsPerSecond: 32000 };
      if (mimeType) opts.mimeType = mimeType;
      const recStream = this.webrtc.localStream;
      recStream.getAudioTracks().forEach(t => { if (!t.enabled) t.enabled = true; });
      const rec = new MediaRecorder(recStream, opts);
      const recChunks = [];
      this._audioChunks = recChunks;
      this._audioChunkBytes = 0;
      this._audioRecStartedAt = Date.now();
      this._audioMime = rec.mimeType || mimeType || 'audio/webm';
      this._usingRawRecFallback = true;
      rec._ownChunks = recChunks;
      rec._ownMime = this._audioMime;
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0 && this._audioChunkBytes < 7.5 * 1024 * 1024) {
          recChunks.push(e.data);
          this._audioChunkBytes += e.data.size;
        }
      };
      rec.onerror = () => {
        if (this._audioRec === rec) this._audioRec = null;
      };
      rec.start(1000);
      this._audioRec = rec;
    } catch (err) {
      console.warn('[Room] Dialogue MediaRecorder init skipped:', err);
    }
  }

  _finalizeQuestionAudio(qIdx) {
    const idx = Number(qIdx || 0);
    if (!this._finalizedAudioQuestions) this._finalizedAudioQuestions = new Set();
    if (this._finalizedAudioQuestions.has(idx)) return Promise.resolve(null);
    this._finalizedAudioQuestions.add(idx);

    const task = (async () => {
      const audioPayload = await this._stopDialogueAudioRecorder();
      if (audioPayload?.base64) {
        if (!this._questionAudioPayloads) this._questionAudioPayloads = {};
        this._questionAudioPayloads[idx] = audioPayload;
        if (!this.questionMetrics) this.questionMetrics = {};
        if (!this.questionMetrics[idx]) this.questionMetrics[idx] = { speakers: {}, audioArchived: false };
        this.questionMetrics[idx].audioArchived = true;
        this._lastAudioPayload = audioPayload;
        if (!this._bestAudioPayload || audioPayload.base64.length > this._bestAudioPayload.base64.length) {
          this._bestAudioPayload = audioPayload;
        }
        await this._archiveDialogueAudioToDrive(audioPayload, idx + 1);
      }
      return audioPayload;
    })();
    if (!this._pendingAudioArchives) this._pendingAudioArchives = [];
    this._pendingAudioArchives.push(task);
    return task;
  }

  _stopDialogueAudioRecorder() {
    const p = new Promise((resolve) => {
      const rec = this._audioRec;
      this._audioRec = null;
      const ownChunks = rec?._ownChunks || this._audioChunks || [];
      const ownMime = rec?._ownMime || this._audioMime || 'audio/webm';
      if (!rec) this._audioChunks = [];
      let settled = false;
      const finalizeChunks = () => {
        if (settled) return;
        settled = true;
        clearTimeout(stopTimer);
        const chunks = ownChunks.slice();
        ownChunks.length = 0;
        if (chunks.length === 0) { resolve(null); return; }
        const blob = new Blob(chunks, { type: ownMime });
        if (blob.size < 200) { resolve(null); return; }
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          const commaIdx = dataUrl.indexOf(',');
          const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          resolve(base64 ? { base64, mimeType: blob.type || ownMime } : null);
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      };
      const stopTimer = setTimeout(finalizeChunks, 1500);
      if (!rec || rec.state === 'inactive') {
        finalizeChunks();
        return;
      }
      rec.onstop = finalizeChunks;
      try {
        rec.stop();
      } catch (_) {
        finalizeChunks();
      }
    });
    this._recStopPromise = p.finally(() => {
      if (this._recStopPromise === p) this._recStopPromise = null;
    });
    return p;
  }

  async _archiveDialogueAudioToDrive(audioPayload, questionNum = null) {
    if (!audioPayload?.base64) return;
    try {
      let session = {};
      try {
        const rawSess = sessionStorage.getItem('topscore_session') || localStorage.getItem('topscore_session');
        if (rawSess) session = JSON.parse(rawSess);
      } catch (_) {}
      let stNis = session?.nis || '';
      const stName = this.student?.name || session?.student_name || session?.name || 'Student';
      if (!stNis && this.sb && this.student?.id && !String(this.student.id).startsWith('std_')) {
        try {
          const { data: stRow } = await this.sb.from('students').select('nis').eq('id', this.student.id).maybeSingle();
          if (stRow?.nis) stNis = String(stRow.nis).trim();
        } catch (_) {}
      }
      const rawTitle = String(this._testMeta?.title || this.testTitle || 'Dialogue').trim();
      const instCode = String(session?.institution_name || session?.institution_code || 'CEC').toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
      const progLabel = String(session?.program_name || 'Camp').replace(new RegExp(`^${instCode}\\s+`, 'i'), '').trim() || 'Camp';
      const batchLabel = String(session?.batch_name || '').replace(new RegExp(`^(?:${instCode}\\s+)?(?:${progLabel}\\s+)?`, 'i'), '').trim();
      const derivedClassName = String(this.className || this._testMeta?.classes?.name || 'Storytelling')
        .replace(new RegExp(`^${progLabel}\\s+`, 'i'), '')
        .trim();
      const ord = Number(this._testMeta?.display_order || 0);
      const topicFolder = ord > 0
        ? `Test ${String(ord).padStart(2, '0')}`
        : (String(this._testMeta?.shell_code || rawTitle).trim() || 'Test');
      await syncToSheets('uploadAudio', {
        institution: instCode,
        program: progLabel,
        batch: batchLabel,
        className: derivedClassName,
        topicFolder,
        studentNis: stNis,
        studentName: stName,
        testCode: this._testMeta?.shell_code || rawTitle,
        questionNumber: questionNum || ((this.currentQuestionIndex || 0) + 1),
        base64: audioPayload.base64,
        mimeType: audioPayload.mimeType || 'audio/webm'
      });
    } catch (_) {}
  }

  _buildQuestionBreakdown(chatLog = []) {
    const qs = this.topicData?.guidedQuestions || [];
    const myId = this.student?.id;
    return qs.map((qText, idx) => {
      const m = this.questionMetrics?.[idx] || {};
      const myStats = m.speakers?.[myId] || {};
      const turns = this.questionSpeakerTurns?.[idx]?.[myId] || myStats.turns || 0;
      const hasAudio = Boolean(m.audioArchived || this._questionAudioPayloads?.[idx]?.base64);
      const qTranscript = (chatLog || [])
        .filter(t => t.speakerId === myId && Number(t.questionIndex) === idx)
        .map(t => t.text)
        .filter(Boolean)
        .join(' ');
      return {
        questionNumber: idx + 1,
        questionText: String(qText || ''),
        turns,
        spokenSec: Number(myStats.spokenSec || 0),
        activeVoiceSec: Number(myStats.activeVoiceSec || 0),
        audioCaptured: hasAudio,
        transcript: qTranscript
      };
    });
  }

  async finishAndEvaluate(payload = null, broadcast = true) {
    if (this._hasFinished) return;
    this._hasFinished = true;
    if (this._turnTimerInterval) {
      clearInterval(this._turnTimerInterval);
      this._turnTimerInterval = null;
    }
    if (this._syncHeartbeatTimer) {
      clearInterval(this._syncHeartbeatTimer);
      this._syncHeartbeatTimer = null;
    }
    const lastAudio = await this._finalizeQuestionAudio(this.currentQuestionIndex || 0);
    if (Array.isArray(this._pendingAudioArchives) && this._pendingAudioArchives.length > 0) {
      await Promise.allSettled(this._pendingAudioArchives);
    }
    const fallbackQAudio = Object.values(this._questionAudioPayloads || {}).find(p => p?.base64) || null;
    const audioPayload = lastAudio || this._bestAudioPayload || this._lastAudioPayload || fallbackQAudio || null;
    const localSession = this.pacing ? this.pacing.finishSession() : { chatLog: [] };
    let embeddedOverlay = payload?.embeddedOverlay || null;
    const finalPayload = (payload && !payload.embeddedOverlay) ? payload : localSession;

    if (broadcast && !this._skipZeroAudioGuard && !audioPayload?.base64 && (!finalPayload?.chatLog || finalPayload.chatLog.length === 0)) {
      this._hasFinished = false;
      if (embeddedOverlay) embeddedOverlay.close();
      this._ensureMicAndRecorder();
      this._showTurnSignal('No audio was recorded! Please check your microphone and speak before submitting.');
      return null;
    }

    if (!embeddedOverlay && this.embeddedInTestRoom && typeof this.onCreateOverlay === 'function') {
      const qs = Array.isArray(this.topicData?.guidedQuestions) && this.topicData.guidedQuestions.length > 0
        ? this.topicData.guidedQuestions
        : ['Topic 1'];
      const rows = qs.map((qText, i) => ({
        id: `dlg_${i + 1}`,
        question_snapshot: { topic_snapshot: String(qText || `Question ${i + 1}`) }
      }));
      embeddedOverlay = this.onCreateOverlay(rows, Boolean(this._skipZeroAudioGuard));
    }

    this._clearRoomState();
    try { releaseScreenWakeLock(); } catch (_) {}
    if (this.webrtc) this.webrtc.close();
    this._finalPayload = finalPayload;
    const questionBreakdown = this._buildQuestionBreakdown(finalPayload.chatLog);
    if (embeddedOverlay) {
      embeddedOverlay.setPhase('Evaluating speech & calculating final score...', 55);
    }

    // Individual evaluation: each student is evaluated on their own local recording & speech
    const evalData = await evaluateAndSaveSpeech({
      mode: 'dialogue',
      attemptId: this.attemptId || undefined,
      studentId: this.student.id,
      studentName: this.student.name,
      testId: this.testId,
      testMeta: this._testMeta,
      topic: this.topicData.title,
      targetVocab: this.topicData.targetVocab,
      chatLog: finalPayload.chatLog,
      questionBreakdown,
      totalDurationSeconds: finalPayload.totalDurationSeconds,
      audio_base64: audioPayload?.base64 || undefined,
      audio_mime_type: audioPayload?.mimeType || undefined
    });

    if (broadcast) {
      this._broadcast({
        type: 'session_complete'
      });
    }

    if (Array.isArray(this._pendingAudioArchives) && this._pendingAudioArchives.length > 0) {
      await Promise.allSettled(this._pendingAudioArchives);
    }
    const resolvedAttemptId = evalData?.attemptId || (this.embeddedInTestRoom ? this.attemptId : null);
    if (embeddedOverlay) {
      await embeddedOverlay.finish();
    }
    if (resolvedAttemptId) {
      if (typeof this.onBeforeRedirect === 'function') {
        this.onBeforeRedirect();
      }
      const targetUrl = typeof this.formatResultUrl === 'function'
        ? this.formatResultUrl(resolvedAttemptId)
        : `result.html?attempt_id=${encodeURIComponent(resolvedAttemptId)}`;
      window.location.replace(targetUrl);
      return;
    }
    this._showEvaluationModal(evalData);
  }

  _showEvaluationModal(evalData) {
    const modal = document.getElementById('eval-modal');
    if (!modal) return;

    const to25 = (raw) => Math.max(0, Math.min(25, Math.round(Number(raw || 0) / 4)));
    const fcPts = to25(evalData.pillars?.fluency_coherence?.score ?? evalData.rubric?.fluency_coherence ?? evalData.pillars?.fluency?.score ?? 0);
    const grPts = to25(evalData.pillars?.grammar?.score ?? evalData.rubric?.grammar ?? 0);
    const vcPts = to25(evalData.pillars?.vocabulary?.score ?? evalData.rubric?.vocabulary ?? 0);
    const prPts = to25(evalData.pillars?.pronunciation?.score ?? evalData.rubric?.pronunciation ?? 0);
    const totalPts = Math.max(0, Math.min(100, fcPts + grPts + vcPts + prPts));

    const tierColor = evalData.color || '#22c55e';

    const scoreElem = document.getElementById('modal-final-score');
    if (scoreElem) {
      scoreElem.textContent = `${evalData.final_score ?? totalPts}%`;
      scoreElem.style.color = tierColor;
    }

    const ptsElem = document.getElementById('modal-final-points');
    if (ptsElem) {
      ptsElem.textContent = `${totalPts} / 100`;
      ptsElem.style.color = tierColor;
    }

    const gradeBadge = document.getElementById('modal-final-grade');
    if (gradeBadge) {
      gradeBadge.textContent = evalData.grade || '—';
      gradeBadge.style.color = tierColor;
    }

    const setPillarVal = (id, pts) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = `${pts} / 25`;
      el.style.color = tierColor;
    };
    setPillarVal('score-fluency-coherence', fcPts);
    setPillarVal('score-grammar', grPts);
    setPillarVal('score-vocab', vcPts);
    setPillarVal('score-pronunciation', prPts);

    const feedbackElem = document.getElementById('modal-eval-feedback');
    if (feedbackElem) feedbackElem.textContent = evalData.summary || evalData.feedback || '';

    const btnReport = document.getElementById('btn-view-report');
    if (btnReport && evalData.attemptId) {
      btnReport.style.display = 'inline-flex';
      btnReport.onclick = () => {
        window.location.href = `result.html?attempt_id=${evalData.attemptId}`;
      };
    }

    modal.style.display = 'flex';
  }
}

// Auto-start on load (only when not hosted inside test.html)
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    if (window.__testRoomHostsDialogue) return;
    if (!document.getElementById('conv-speaker-buttons')) return;
    const app = new DialogueRoomApp();
    window.dialogueRoomApp = app;
    window.conversationRoomApp = app;
    window.convRoomApp = app;
    app.init().catch(err => console.error('[Room] Init failed:', err));
  });
}
