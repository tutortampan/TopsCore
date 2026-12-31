// TopsCore LMS — Reusable Student Project Workspace (project.html)
// Mobile-First Phase 1: CEC & TOP Speaking — Interview Project
// Zero-Egress: text/JSON only in student_projects; audio evaluated transiently in memory.

import { getStudentSession } from './session.js?v=20261230_v726';
import { getSupabase } from './supabase.js?v=20261230_v726';
import { renderCvPreviewHtml, exportCvToPdf, safeMediaUrl } from './project-cv-pdf.js?v=20261230_v726';
import { requestScreenWakeLock, releaseScreenWakeLock, bindWakeLockGestures, getWakeLockStatus } from './wake-lock.js?v=20261230_v726';
import {
  MONTHS,
  EDU_LEVELS as CV_EDU_LEVELS,
  INDONESIAN_UNIVERSITIES,
  SKILL_CATALOG,
  ALL_SKILLS_FLAT,
  COMPANY_CATALOG,
  JOB_POSITION_CATALOG,
  searchIndonesianSchools,
  computeAgeFromDob,
  getEducationRulesForAge,
  validateExperiencePeriods
} from './cv-catalogs.js?v=20261230_v726';

const _params = new URLSearchParams(window.location.search);
let _storedStep = '';
let _storedSingle = '';
try {
  _storedStep = sessionStorage.getItem('topscore_project_step') || '';
  _storedSingle = sessionStorage.getItem('topscore_project_single') || '';
} catch (_) {}
const PROJECT_CODE = _params.get('project') || '3SPK-P1-INTERVIEW';
const PARAM_STEP = _params.get('step') || _storedStep || '';
const PROJECT_STEP_ORDER = ['passion_5w1h', 'cv_maker', 'cover_letter', 'interview_prep'];
const VALID_STEPS = new Set(PROJECT_STEP_ORDER);
const SINGLE_TASK_MODE = _params.get('single') === '1' || _storedSingle === '1' || VALID_STEPS.has(PARAM_STEP) || true;

function isProjectStepDone(rec) {
  if (!rec) return false;
  const st = String(rec.status || '').toUpperCase();
  return st === 'SUBMITTED' || st === 'APPROVED' || (rec.ai_score != null && Number(rec.ai_score) >= 60);
}

function getFirstIncompleteStepIndex() {
  for (let i = 0; i < PROJECT_STEP_ORDER.length; i++) {
    if (!isProjectStepDone(stepCache.get(PROJECT_STEP_ORDER[i]))) return i;
  }
  return PROJECT_STEP_ORDER.length;
}

function isProjectStepUnlocked(stepKey) {
  const idx = PROJECT_STEP_ORDER.indexOf(stepKey);
  if (idx <= 0) return true;
  return idx <= getFirstIncompleteStepIndex();
}
const STEP_TITLES = {
  passion_5w1h: 'Task 1 — Passion & Ambition',
  cv_maker: 'Task 2 — CV Maker',
  cover_letter: 'Task 3 — Cover Letter',
  interview_prep: 'Task 4 — Interview Prep'
};
const SELECT_COLS = 'id, step_key, status, content_json, ai_score, ai_feedback, tutor_notes, submitted_at, updated_at';

function renderVerdictBadge(score) {
  if (score === null || score === undefined || Number.isNaN(Number(score))) return '';
  const n = Number(score);
  const passed = n >= 60;
  return `<span class="project-verdict ${passed ? 'is-pass' : 'is-fail'}">${passed ? '✓ PASSED' : '✕ NEEDS REVISION'} (${n}/100)</span>`;
}

const INTERVIEW_QUESTIONS = [
  'Can you tell me about yourself?',
  'Why do you want to work here?',
  'What do you know about our hotel/company?',
  'Can you tell us about your educational background?',
  'What skills do you have that are relevant to this position?',
  'Can you describe your previous work experience?',
  'What are your strengths?',
  'What are your weaknesses?',
  'Where do you see yourself in five years?',
  'Why should we hire you?'
];

const OCCUPATION_VOCAB_REF = [
  ['Job application', 'Lamaran kerja'], ['Cover letter', 'Surat lamaran'],
  ['Curriculum vitae (CV)', 'Daftar riwayat hidup'], ['Interview', 'Wawancara'],
  ['Position', 'Posisi'], ['Salary', 'Gaji'],
  ['Work experience', 'Pengalaman kerja'], ['Qualifications', 'Kualifikasi'],
  ['Responsibilities', 'Tanggung jawab'], ['Career objective', 'Tujuan karier'],
  ['Achievement', 'Prestasi'], ['Communication skills', 'Kemampuan komunikasi'],
  ['Teamwork skills', 'Kerja sama tim'], ['Leadership', 'Kepemimpinan'],
  ['Time management', 'Manajemen waktu'], ['Problem solving', 'Penyelesaian masalah'],
  ['Strength', 'Keunggulan'], ['Weakness', 'Kelemahan'],
  ['Confidence', 'Kepercayaan diri'], ['Career plan', 'Rencana karier']
];

const FIVE_W_ONE_H_META = [
  { key: 'what', label: 'WHAT — Target Job' },
  { key: 'why', label: 'WHY — Passion & Reason' },
  { key: 'where', label: 'WHERE — Preferred Location' },
  { key: 'who', label: 'WHO — Inspiration' },
  { key: 'when', label: 'WHEN — Timeline' },
  { key: 'how', label: 'HOW — Skills, Gap & Plan' }
];

const CL_FIELDS = [
  { key: 'headings', label: '1. Headings (Your Name, Address, Phone, Email)', type: 'textarea', rows: 3 },
  { key: 'date', label: '2. Date', type: 'input' },
  { key: 'recipients', label: '3. Recipients (Name, Title, Company, Address)', type: 'textarea', rows: 3 },
  { key: 'salutation', label: '4. Salutation', type: 'input' },
  { key: 'opening', label: '5. Opening', type: 'textarea', rows: 4 },
  { key: 'promoting', label: '6. Promoting Yourself (Education, Skills, Experience)', type: 'textarea', rows: 5 },
  { key: 'callToAction', label: '7. Call to Action (Closing)', type: 'textarea', rows: 3 },
  { key: 'signature', label: '8. Name and Signature', type: 'textarea', rows: 2 }
];

const CV_STEPS = [
  'Welcome',
  'Personal Information',
  'Education Background',
  'Work Experience',
  'Skills',
  'Training & Certificates',
  'Achievements & Awards',
  'References',
  'About Me / Objective'
];

const _schoolSearchTimers = {};
let _cvAnalyzeState = ''; // '', 'passed', 'failed'

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function resolveInst() {
  const q = (new URLSearchParams(window.location.search).get('inst') || '').trim().toUpperCase();
  if (q === 'CEC' || q === 'TOP') return q;
  const s = getStudentSession();
  return String(s?.institution_name || '').trim().toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
}

function gateRedirectUrl() { return resolveInst() === 'TOP' ? 'top-gate.html' : 'cec-gate.html'; }
function lobbyUrl() { return `lobby.html?inst=${resolveInst()}&open_class=speaking`; }
const MIN_PASSION_CHARS = 500;
function countWords(text) { return String(text || '').trim().split(/\s+/).filter(Boolean).length; }
function countCharsNoSpace(text) { return String(text || '').replace(/\s+/g, '').length; }

function analyzeWritingValidity(text) {
  const tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
  let validChars = 0;
  let invalidWords = 0;
  const flaggedTerms = [];
  const slangAbbrSet = new Set([
    'u', 'r', 'ur', 'gonna', 'wanna', 'gotta', 'kinda', 'sorta',
    'btw', 'cos', 'cuz', 'idk', 'tbh', 'pls', 'plz', 'thx', 'tnx',
    'im', 'dont', 'cant', 'wont', 'didnt', 'doesnt', 'isnt', 'arent',
    'wasnt', 'werent', 'havent', 'hasnt', 'shouldnt', 'couldnt', 'wouldnt',
    'yg', 'dgn', 'krn', 'utk', 'bgt', 'gak', 'nggak', 'brb', 'omg', 'lol'
  ]);
  const commonClusterExceptions = /\b(through|thought|strength|strengths|school|schools|english|night|nights|month|months|high|light|right|might|fight|brought|taught|caught|world|child|children|friend|friends|psych\w*|christ\w*|match\w*|watch\w*|catch\w*|sketch\w*|switch\w*|stretch\w*|rhythm)\b/i;

  for (const raw of tokens) {
    const clean = raw.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
    if (!clean) continue;
    const lower = clean.toLowerCase();
    const isSingleInvalid = lower.length === 1 && lower !== 'a' && lower !== 'i';
    const hasNonAlpha = !/^[a-z'-]+$/.test(lower);
    const hasTripleRepeat = /(.)\1{2,}/.test(lower);
    const noVowel = lower.length > 1 && !/[aeiouy]/.test(lower);
    const tooLong = lower.length > 20;
    const badCluster = lower.length >= 5 && /[^aeiouy'-]{5,}/.test(lower) && !commonClusterExceptions.test(lower);
    const keyMash = /(asdf|qwer|zxcv|hjkl|yuio|jkl;|fdsa|rewq|vcxz)/.test(lower);
    const isSlangOrAbbr = slangAbbrSet.has(lower);

    if (isSingleInvalid || hasNonAlpha || hasTripleRepeat || noVowel || tooLong || badCluster || keyMash || isSlangOrAbbr) {
      invalidWords++;
      if (flaggedTerms.length < 8 && !flaggedTerms.includes(clean)) flaggedTerms.push(clean);
    } else {
      validChars += lower.length;
    }
  }
  return { validChars, invalidWords, flaggedTerms };
}

function check5W1HPresence(text) {
  const s = ` ${String(text || '').toLowerCase()} `;
  const checks = {
    WHAT: /\b(passion|dream|goal|ambition|career|job|skill|hobby|interest|business|teacher|doctor|engineer|designer|developer|writer|speaker|guide|chef|manager|leader|entrepreneur|artist|want to be|would like to|love doing|enjoy)\b/,
    WHY: /\b(because|reason|since|so that|in order to|purpose|motivation|motivated|inspire|inspired|meaning|important|passionate|proud|happy|believe|help others|make a difference)\b/,
    WHERE: /\b(in|at|from|across|school|campus|university|college|office|company|hospital|hotel|restaurant|home|city|village|town|country|indonesia|lombok|bali|jakarta|abroad|world|online|community|place|environment)\b/,
    WHO: /\b(parents|mother|father|mom|dad|family|brother|sister|friend|friends|teacher|teachers|mentor|coach|boss|colleague|team|people|students|children|kids|customers|clients|guests|society|everyone|someone)\b/,
    WHEN: /\b(when|since|ago|year|years|month|months|week|day|today|now|currently|future|tomorrow|soon|later|next|after|before|while|always|every|often|childhood|young|teenager|graduate|graduated|graduation|20\d\d)\b/,
    HOW: /\b(by|through|how|plan|plans|step|steps|start|practice|learn|learning|study|studying|work|working|hard|build|create|develop|improve|join|take|focus|keep|try|prepare|achieve|reach|effort|consistent|daily)\b/
  };
  const missing = [];
  Object.entries(checks).forEach(([key, regex]) => {
    if (!regex.test(s)) missing.push(key);
  });
  return { ok: missing.length === 0, missing };
}
function getInitials(name) {
  const p = String(name || 'S').trim().split(/\s+/).filter(Boolean);
  return p.length <= 1 ? (p[0]?.[0] || 'S').toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
}

const session = getStudentSession();
if (!session || !session.student_id) {
  window.location.replace(gateRedirectUrl());
  throw new Error('Authentication required');
}

const stepCache = new Map();
let activeStep = VALID_STEPS.has(PARAM_STEP) ? PARAM_STEP : 'passion_5w1h';
let cvWizardStep = 1; // 1..8
let cvPreviewMode = false;
let clPreviewMode = false;
let interviewIndex = 0; // 0..9 (Monologue 1-at-a-time)
let localCvPhotoDataUrl = '';
let _mediaRecorder = null;
let _recordingIndex = null;
let _audioChunks = [];
let _toastTimer = null;

function showToast(msg, variant = '') {
  const el = document.getElementById('project-toast');
  if (!el) return;
  el.textContent = msg;
  el.className = 'project-toast is-visible' + (variant ? ` is-${variant}` : '');
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3000);
}

function getStepRecord(stepKey) {
  return stepCache.get(stepKey) || { step_key: stepKey, status: 'DRAFT', content_json: {}, ai_score: null, ai_feedback: null, tutor_notes: '' };
}

function syncTabDots() {
  const tabBar = document.getElementById('project-tabs');
  if (tabBar) tabBar.style.display = SINGLE_TASK_MODE ? 'none' : '';
  const hdrTitle = document.getElementById('project-header-title');
  if (hdrTitle && SINGLE_TASK_MODE) hdrTitle.textContent = (STEP_TITLES[activeStep] || 'Task').toUpperCase();
  const hdrSub = document.getElementById('project-header-sub');
  if (hdrSub) hdrSub.textContent = session.class_name ? String(session.class_name).toUpperCase() : 'SPEAKING';
  const syncText = document.getElementById('project-sync-text');
  const activeRec = stepCache.get(activeStep);
  if (syncText) syncText.textContent = activeRec?.status === 'SUBMITTED' ? 'Submitted' : (activeRec?.status === 'APPROVED' ? 'Approved' : 'Saved');
  document.querySelectorAll('[data-dot]').forEach(dot => {
    const rec = stepCache.get(dot.getAttribute('data-dot'));
    dot.setAttribute('data-status', rec?.status || 'EMPTY');
  });
  document.querySelectorAll('.project-tab').forEach(btn => {
    const stepKey = btn.getAttribute('data-step');
    const unlocked = isProjectStepUnlocked(stepKey);
    btn.classList.toggle('is-active', stepKey === activeStep);
    btn.classList.toggle('is-locked', !unlocked);
    btn.disabled = !unlocked;
    btn.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
  });
}

async function loadAllSteps() {
  try {
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('student_projects')
      .select(SELECT_COLS)
      .eq('student_id', session.student_id)
      .eq('project_code', PROJECT_CODE);
    if (error) throw error;
    stepCache.clear();
    (data || []).forEach(row => stepCache.set(row.step_key, row));
  } catch (err) {
    console.warn('[project.js] Failed to load saved steps:', err?.message || err);
    showToast('Could not load saved drafts. Check connection.', 'error');
  }
}

async function persistStep(stepKey, contentJson, extras = {}) {
  const existing = getStepRecord(stepKey);
  const payload = {
    student_id: session.student_id,
    class_id: session.class_id || null,
    project_code: PROJECT_CODE,
    step_key: stepKey,
    status: extras.status || existing.status || 'DRAFT',
    content_json: contentJson,
    updated_at: new Date().toISOString()
  };
  if (extras.submitted) payload.submitted_at = new Date().toISOString();
  if (extras.ai_score !== undefined) payload.ai_score = extras.ai_score;
  if (extras.ai_feedback !== undefined) payload.ai_feedback = extras.ai_feedback;

  const sb = await getSupabase();
  const { data, error } = await sb
    .from('student_projects')
    .upsert(payload, { onConflict: 'student_id,project_code,step_key' })
    .select(SELECT_COLS)
    .single();
  if (error) throw error;
  stepCache.set(stepKey, data);
  syncTabDots();
  return data;
}

function getDefaultCvData() {
  const city = [session.city, session.province].filter(Boolean).join(', ');
  return {
    personal: {
      fullName: session.student_name || '',
      targetRole: '',
      phone: '',
      email: '',
      address: city,
      photoUrl: session.photo_url || ''
    },
    summary: '',
    freshGraduate: false,
    noTraining: false,
    noAchievements: false,
    education: [
      { level: 'SD', school: '', degree: '', years: '' },
      { level: 'SMP', school: '', degree: '', years: '' },
      { level: 'SMA', school: '', degree: '', years: '' }
    ],
    experience: [{ company: '', role: '', startMonth: '06', startYear: '', endMonth: '06', endYear: '', isCurrent: false, duties: '' }],
    skills: '',
    training: [],
    achievements: '',
    references: []
  };
}

function getCvData() {
  const saved = getStepRecord('cv_maker').content_json || {};
  const base = getDefaultCvData();
  const mergedPersonal = { ...base.personal, ...(saved.personal || {}) };
  if (!String(mergedPersonal.photoUrl || '').trim()) {
    mergedPersonal.photoUrl = session.photo_url || '';
  }
  return {
    ...base,
    ...saved,
    personal: mergedPersonal,
    freshGraduate: Boolean(saved.freshGraduate),
    noTraining: Boolean(saved.noTraining),
    noAchievements: Boolean(saved.noAchievements),
    education: Array.isArray(saved.education) && saved.education.length ? saved.education : base.education,
    experience: Array.isArray(saved.experience) && saved.experience.length ? saved.experience : base.experience,
    training: Array.isArray(saved.training) ? saved.training : [],
    references: Array.isArray(saved.references) ? saved.references : []
  };
}

function getCoverLetterData() {
  const saved = getStepRecord('cover_letter').content_json || {};
  const cv = getCvData();
  const defaultHeadings = [cv.personal.fullName, cv.personal.address, cv.personal.phone ? `Phone: ${cv.personal.phone}` : '', cv.personal.email ? `Email: ${cv.personal.email}` : ''].filter(Boolean).join('\n');
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return {
    headings: saved.headings ?? defaultHeadings,
    date: saved.date ?? today,
    recipients: saved.recipients ?? '',
    salutation: saved.salutation ?? 'Dear Hiring Manager,',
    opening: saved.opening ?? '',
    promoting: saved.promoting ?? '',
    callToAction: saved.callToAction ?? '',
    signature: saved.signature ?? `Sincerely,\n\n${cv.personal.fullName || ''}`
  };
}

function getInterviewData() {
  const rec = getStepRecord('interview_prep');
  return rec.content_json && typeof rec.content_json === 'object' ? (rec.content_json.answers || {}) : {};
}

// ─── Renderers ──────────────────────────────────────────────────────────────

function resultPageUrl(stepKey) {
  return `result.html?project=${encodeURIComponent(PROJECT_CODE)}&step=${encodeURIComponent(stepKey)}&inst=${resolveInst()}`;
}

function getCoverLetterFullText() {
  const rec = getStepRecord('cover_letter');
  const saved = rec.content_json || {};
  if (typeof saved.fullText === 'string' && saved.fullText.trim()) return saved.fullText;
  const cl = getCoverLetterData();
  return [cl.headings, cl.date, cl.recipients, cl.salutation, cl.opening, cl.promoting, cl.callToAction, cl.signature]
    .map(s => String(s || '').trim())
    .filter(Boolean)
    .join('\n\n');
}

function showPassionStageAlert(stageTitle, reasonText, errorItems = []) {
  const box = document.getElementById('passion-stage-alert');
  if (!box) return;
  const listHtml = Array.isArray(errorItems) && errorItems.length
    ? `<ul style="margin:4px 0 0 16px;padding:0;font-size:12px;color:#141414;line-height:1.4;">${errorItems.map(it => `<li>${escapeHtml(it)}</li>`).join('')}</ul>`
    : '';
  box.style.display = 'flex';
  box.innerHTML = `<strong style="color:var(--grade-e,#b91c2e);font-size:12px;">${escapeHtml(stageTitle)}</strong><div style="font-size:12px;color:#141414;line-height:1.4;">${escapeHtml(reasonText)}</div>${listHtml}`;
}

function hidePassionStageAlert() {
  const box = document.getElementById('passion-stage-alert');
  if (!box) return;
  box.style.display = 'none';
  box.innerHTML = '';
}

function renderPassionTab(stage) {
  const rec = getStepRecord('passion_5w1h');
  const text = String(rec.content_json?.text || '');

  stage.innerHTML = `
    <div class="project-card">
      <div class="project-card-body is-canvas">
        <div id="passion-stage-alert" role="alert" style="display:none;flex-direction:column;gap:4px;margin:10px 10px 0;padding:10px;border-radius:10px;background:#fef2f2;border:1px solid var(--grade-e,#b91c2e);"></div>
        <textarea id="passion-text" class="project-fill-textarea" aria-label="Passion and Ambition writing area">${escapeHtml(text)}</textarea>
        <div class="project-word-footer">
          <span id="passion-word-count" style="color:${analyzeWritingValidity(text).validChars >= MIN_PASSION_CHARS ? 'var(--grade-a)' : 'inherit'};font-weight:var(--fw-strong);">${(() => { const v = analyzeWritingValidity(text); return `${v.validChars} / ${MIN_PASSION_CHARS} valid chars${v.invalidWords > 0 ? ` (${v.invalidWords} ignored)` : ''}`; })()}</span>
          <span>Typing only</span>
        </div>
      </div>
    </div>
    <div class="project-action-bar">
      <button type="button" class="project-btn project-btn-accent" data-action="submit-passion">SUBMIT</button>
    </div>
  `;
}

function renderCvTab(stage) {
  const rec = getStepRecord('cv_maker');
  const cv = getCvData();
  const fb = rec.ai_feedback || null;
  const photoSrc = safeMediaUrl(cv.personal.photoUrl || session.photo_url || '');

  if (cvPreviewMode) {
    stage.innerHTML = `
      <div class="project-card">
        <div class="project-card-head">
          <h2 class="project-card-title">CV PREVIEW</h2>
          <div class="project-preview-head-actions">
            <button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="toggle-cv-preview">Edit</button>
            <button type="button" class="project-btn project-btn-sm project-btn-accent" data-action="export-cv-pdf">Export PDF</button>
          </div>
        </div>
        <div class="project-card-body cv-preview-canvas">
          ${renderCvPreviewHtml(cv, photoSrc, escapeHtml)}
        </div>
      </div>
    `;
    return;
  }

  const totalSteps = CV_STEPS.length;
  const stepLabel = CV_STEPS[cvWizardStep - 1] || '';
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: currentYear - 1995 + 1 }, (_, i) => currentYear - i);
  const skillList = String(cv.skills || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);

  let bodyHtml = '';
  if (cvWizardStep === 1) {
    bodyHtml = `
      <div class="cv-welcome-box">
        <h3>Welcome to CV Maker</h3>
        <p class="project-muted" style="max-width:420px;">Build a clean, verified CV step by step on your phone. Your profile photo is loaded automatically from your account.</p>
        <button type="button" class="project-btn project-btn-accent project-btn-lg" data-action="cv-next">Start Building CV &rarr;</button>
        <button type="button" class="project-btn project-btn-secondary" data-action="toggle-cv-preview">Preview Current CV</button>
      </div>
    `;
  } else if (cvWizardStep === 2) {
    bodyHtml = `
      <div class="cv-personal-fit">
        <div class="cv-upload-preview is-compact">
          ${photoSrc
            ? `<img id="cv-photo-thumb" class="cv-upload-thumb is-compact" src="${escapeHtml(photoSrc)}" referrerpolicy="no-referrer" alt="Profile Photo" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';"><div id="cv-photo-thumb-ph" class="cv-upload-thumb-placeholder is-compact" style="display:none;">${escapeHtml(getInitials(cv.personal.fullName))}</div>`
            : `<div id="cv-photo-thumb-ph" class="cv-upload-thumb-placeholder is-compact">${escapeHtml(getInitials(cv.personal.fullName))}</div>`
          }
          <div class="cv-upload-meta">
            <span class="project-label">Profile Photo</span>
            <span class="project-muted">Loaded automatically from your account.</span>
          </div>
        </div>
        <div><label class="project-label">Full Name</label><input class="project-input" data-cv-field="personal.fullName" value="${escapeHtml(cv.personal.fullName)}" /></div>
        <div><label class="project-label">Target Role / Position</label><input class="project-input" data-cv-field="personal.targetRole" value="${escapeHtml(cv.personal.targetRole)}" placeholder="e.g., Front Office Receptionist" /></div>
        <div class="project-grid-2">
          <div><label class="project-label">Phone Number</label><input class="project-input" data-cv-field="personal.phone" value="${escapeHtml(cv.personal.phone)}" /></div>
          <div><label class="project-label">Email Address</label><input class="project-input" data-cv-field="personal.email" value="${escapeHtml(cv.personal.email)}" /></div>
        </div>
        <div><label class="project-label">Address</label><input class="project-input" data-cv-field="personal.address" value="${escapeHtml(cv.personal.address)}" /></div>
      </div>
    `;
  } else if (cvWizardStep === 3) {
    bodyHtml = `
      <div class="cv-edu-adder">
        <div class="cv-edu-pick-row">
          <select id="cv-edu-new-level" class="project-select">
            ${CV_EDU_LEVELS.map(lv => `<option value="${escapeHtml(lv.key)}">${escapeHtml(lv.key)}</option>`).join('')}
          </select>
          <select id="cv-edu-new-year" class="project-select">
            <option value="">Year</option>
            <option value="Present">Present</option>
            ${yearOptions.map(y => `<option value="${y}">${y}</option>`).join('')}
          </select>
          <button type="button" class="project-btn project-btn-sm project-btn-accent" data-action="cv-add-edu-quick">+ Add</button>
        </div>
        <div class="cv-search-wrap">
          <input id="cv-edu-new-school" class="project-input cv-school-search" data-school-idx="new" placeholder="Search school or university..." autocomplete="off" />
          <div class="cv-dropdown-list" id="cv-school-dd-new" hidden></div>
        </div>
        <input id="cv-edu-new-degree" class="project-input" placeholder="Major / Program (optional, e.g., Teknik Mesin)" />
      </div>
      <div class="cv-edu-stack">
        ${cv.education.length ? cv.education.map((ed, i) => `
          <div class="cv-edu-row">
            <div class="cv-edu-row-main">
              <div class="cv-edu-row-top">
                <span class="cv-edu-pill">${escapeHtml(ed.level || 'EDU')}</span>
                <span class="cv-edu-year">${escapeHtml(ed.years || '-')}</span>
              </div>
              <div class="cv-edu-school">${escapeHtml(ed.school || '—')}</div>
              ${ed.degree ? `<div class="cv-edu-major">${escapeHtml(ed.degree)}</div>` : ''}
            </div>
            <button type="button" class="cv-edu-del" data-action="cv-del-edu" data-idx="${i}" aria-label="Remove">&times;</button>
          </div>
        `).join('') : `<p class="project-muted">No education added yet.</p>`}
      </div>
    `;
  } else if (cvWizardStep === 4) {
    bodyHtml = `
      <div class="cv-exp-fit">
        ${!cv.freshGraduate ? cv.experience.map((ex, i) => `
          <div class="project-repeat-item is-compact">
            <div class="project-meta-row">
              <span>Experience #${i + 1}</span>
              <div style="display:flex;gap:6px;">
                ${i === 0 ? `<button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="cv-add-exp">+ Add</button>` : ''}
                <button type="button" class="project-btn project-btn-sm project-btn-danger" data-action="cv-del-exp" data-idx="${i}">Remove</button>
              </div>
            </div>
            <div class="project-grid-2">
              <div>
                <label class="project-label">Company</label>
                <select class="project-select" data-cv-list="experience" data-idx="${i}" data-key="company">
                  <option value="">— Company —</option>
                  ${COMPANY_CATALOG.map(c => `<option value="${escapeHtml(c)}" ${ex.company === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="project-label">Position</label>
                <select class="project-select" data-cv-list="experience" data-idx="${i}" data-key="role">
                  <option value="">— Position —</option>
                  ${JOB_POSITION_CATALOG.map(p => `<option value="${escapeHtml(p)}" ${ex.role === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="project-grid-2">
              <div>
                <label class="project-label">Start</label>
                <div class="cv-date-pair">
                  <select class="project-select" data-cv-list="experience" data-idx="${i}" data-key="startMonth">
                    ${MONTHS.map(m => `<option value="${m.value}" ${(ex.startMonth || '06') === m.value ? 'selected' : ''}>${m.label.slice(0, 3)}</option>`).join('')}
                  </select>
                  <select class="project-select" data-cv-list="experience" data-idx="${i}" data-key="startYear">
                    <option value="">Yr</option>
                    ${yearOptions.map(y => `<option value="${y}" ${String(ex.startYear || '') === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
              </div>
              ${!ex.isCurrent ? `<div>
                <label class="project-label">End</label>
                <div class="cv-date-pair">
                  <select class="project-select" data-cv-list="experience" data-idx="${i}" data-key="endMonth">
                    ${MONTHS.map(m => `<option value="${m.value}" ${(ex.endMonth || '06') === m.value ? 'selected' : ''}>${m.label.slice(0, 3)}</option>`).join('')}
                  </select>
                  <select class="project-select" data-cv-list="experience" data-idx="${i}" data-key="endYear">
                    <option value="">Yr</option>
                    ${yearOptions.map(y => `<option value="${y}" ${String(ex.endYear || '') === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
              </div>` : ''}
            </div>
            <label class="cv-check-row"><input type="checkbox" data-exp-current="${i}" ${ex.isCurrent ? 'checked' : ''} /> Currently working here (Present)</label>
            <textarea class="project-textarea cv-exp-duties" data-cv-list="experience" data-idx="${i}" data-key="duties" placeholder="Describe what you did (one duty per line)">${escapeHtml(ex.duties || '')}</textarea>
          </div>
        `).join('') : `<p class="project-muted">You marked yourself as a Fresh Graduate with no prior work experience.</p>`}
      </div>
      <div class="cv-bottom-spacer"></div>
      <button type="button" class="cv-fresh-toggle ${cv.freshGraduate ? 'is-active' : ''}" data-action="cv-toggle-fresh">
        ${cv.freshGraduate ? '✓ I am a Fresh Graduate (No Experience Yet)' : 'I am a Fresh Graduate (No Experience Yet)'}
      </button>
    `;
  } else if (cvWizardStep === 5) {
    bodyHtml = `
      <p class="project-muted">Choose from Soft Skills, Hard Skills, or Digital &amp; Languages.</p>
      <div class="project-grid-2">
        <select id="cv-skill-cat" class="project-select">
          ${Object.keys(SKILL_CATALOG).map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('')}
        </select>
        <select id="cv-skill-pick" class="project-select">
          <option value="">— Select Skill —</option>
          ${ALL_SKILLS_FLAT.map(s => `<option value="${escapeHtml(s.name)}" data-cat="${escapeHtml(s.category)}">${escapeHtml(s.name)}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="project-btn project-btn-secondary" data-action="cv-add-skill">+ Add Selected Skill</button>
      <div class="cv-chip-wrap">
        ${skillList.length
          ? skillList.map((sk, i) => `<span class="cv-skill-chip">${escapeHtml(sk)} <button type="button" data-action="cv-del-skill" data-idx="${i}" aria-label="Remove skill">&times;</button></span>`).join('')
          : `<p class="project-muted">No skills added yet. Select at least 3 skills.</p>`}
      </div>
    `;
  } else if (cvWizardStep === 6) {
    bodyHtml = `
      <div class="project-section-head">
        <span class="project-muted">Add training, courses, or certificates.</span>
        ${!cv.noTraining ? `<button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="cv-add-trn">+ Add</button>` : ''}
      </div>
      ${!cv.noTraining ? (cv.training.length ? cv.training.map((t, i) => `
        <div class="project-repeat-item">
          <div class="project-grid-2">
            <select class="project-select" data-cv-list="training" data-idx="${i}" data-key="year">
              <option value="">— Year —</option>
              ${yearOptions.map(y => `<option value="${y}" ${String(t.year || '') === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
            </select>
            <input class="project-input" data-cv-list="training" data-idx="${i}" data-key="title" placeholder="Training / Certificate Title" value="${escapeHtml(t.title || '')}" />
          </div>
          <div><button type="button" class="project-btn project-btn-sm project-btn-danger" data-action="cv-del-trn" data-idx="${i}">Remove</button></div>
        </div>
      `).join('') : `<p class="project-muted">Tap "+ Add" to list any training, workshop, or certificate.</p>`) : `<p class="project-muted">Marked as no training or certifications yet.</p>`}
      <div class="cv-bottom-spacer"></div>
      <button type="button" class="cv-fresh-toggle ${cv.noTraining ? 'is-active' : ''}" data-action="cv-toggle-no-trn">
        ${cv.noTraining ? '✓ I don\'t have any training or certifications' : 'I don\'t have any training or certifications'}
      </button>
    `;
  } else if (cvWizardStep === 7) {
    bodyHtml = `
      ${!cv.noAchievements
        ? `<textarea class="project-textarea cv-fill-area" data-cv-field="achievements" placeholder="List awards, competitions, or honors (one per line)...">${escapeHtml(cv.achievements)}</textarea>`
        : `<p class="project-muted">Marked as no achievements or awards yet.</p><div class="cv-bottom-spacer"></div>`}
      <button type="button" class="cv-fresh-toggle ${cv.noAchievements ? 'is-active' : ''}" data-action="cv-toggle-no-ach">
        ${cv.noAchievements ? '✓ I don\'t have any achievements or awards' : 'I don\'t have any achievements or awards'}
      </button>
    `;
  } else if (cvWizardStep === 8) {
    bodyHtml = `
      <div class="project-section-head">
        <span class="project-muted">Add 1–2 references (optional).</span>
        <button type="button" class="project-btn project-btn-sm project-btn-accent" data-action="cv-add-ref">+ Add Reference</button>
      </div>
      ${cv.references.length ? cv.references.map((r, i) => `
        <div class="project-repeat-item is-compact">
          <div class="project-grid-2">
            <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="name" placeholder="Name" value="${escapeHtml(r.name || '')}" />
            <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="role" placeholder="Organization / Title" value="${escapeHtml(r.role || '')}" />
            <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="phone" placeholder="Phone" value="${escapeHtml(r.phone || '')}" />
            <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="email" placeholder="Email" value="${escapeHtml(r.email || '')}" />
          </div>
          <div><button type="button" class="project-btn project-btn-sm project-btn-danger" data-action="cv-del-ref" data-idx="${i}">Remove</button></div>
        </div>
      `).join('') : `<p class="project-muted">Leave blank to show "Available upon request".</p>`}
      <div class="cv-bottom-spacer"></div>
    `;
  } else if (cvWizardStep === 9) {
    const passionText = String(getStepRecord('passion_5w1h').content_json?.text || '').trim();
    const lastScore = fb?.score ?? rec.ai_score;
    const isPassed = lastScore !== null && lastScore !== undefined && Number(lastScore) >= 60;
    const analyzeLabel = _cvAnalyzeState === 'passed' || isPassed
      ? `✓ Passed (${lastScore}/100) — View Review`
      : (_cvAnalyzeState === 'failed' ? 'Needs Revision — Analyze Again' : 'Analyze My CV');
    const summaryVal = cv.summary || (passionText ? passionText.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ') : '');
    bodyHtml = `
      ${passionText ? `<button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="cv-fill-about-from-passion">Pull Summary from Task 1 Passion</button>` : ''}
      <textarea class="project-textarea cv-fill-area" data-cv-field="summary" placeholder="Write a short summary about yourself, your strengths, and your career goal...">${escapeHtml(summaryVal)}</textarea>
      <button type="button" class="project-btn ${isPassed ? 'project-btn-accent' : 'project-btn-primary'} project-btn-lg" data-action="${isPassed ? 'view-cv-result' : 'analyze-cv'}">${escapeHtml(analyzeLabel)}</button>
    `;
  }

  stage.innerHTML = `
    <div class="project-card">
      <div class="project-card-head">
        <h2 class="project-card-title">${escapeHtml(stepLabel.toUpperCase())}</h2>
      </div>
      <div class="project-card-body">
        ${bodyHtml}
        ${cvWizardStep > 1 ? `
          <div class="cv-wizard-nav is-two">
            <button type="button" class="project-btn project-btn-secondary" data-action="cv-prev">&larr; Back</button>
            ${cvWizardStep < totalSteps
              ? `<button type="button" class="project-btn project-btn-accent" data-action="cv-next">Next &rarr;</button>`
              : `<button type="button" class="project-btn project-btn-accent" data-action="toggle-cv-preview">Preview PDF</button>`}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function renderCoverLetterTab(stage) {
  const letterText = getCoverLetterFullText();

  stage.innerHTML = `
    <div class="project-card">
      <div class="project-card-body is-canvas">
        <textarea id="cover-letter-text" class="project-fill-textarea project-letter-textarea" aria-label="Cover letter writing sheet">${escapeHtml(letterText)}</textarea>
        <div class="project-word-footer">
          <span id="cl-word-count">${countWords(letterText)} words</span>
          <span>Direct letter sheet</span>
        </div>
      </div>
    </div>
    <div class="project-action-bar">
      <button type="button" class="project-btn project-btn-accent" data-action="submit-cl">SUBMIT</button>
    </div>
  `;
}

const MIN_MONOLOGUE_SECONDS = 30;
let _monoRecordStartMs = 0;
let _monoTimerInterval = null;
let _monoReRecordMode = false;

function formatMonoTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function clearMonoTimer() {
  if (_monoTimerInterval) {
    clearInterval(_monoTimerInterval);
    _monoTimerInterval = null;
  }
}

function isInterviewQuestionDone(ans) {
  if (!ans) return false;
  return ans.score !== undefined || ans.recorded === true || Number(ans.durationSec || 0) >= MIN_MONOLOGUE_SECONDS;
}

function renderInterviewTab(stage) {
  const answers = getInterviewData();
  const firstUnansweredIdx = INTERVIEW_QUESTIONS.findIndex((_, i) => !isInterviewQuestionDone(answers[i]));
  const allDone = firstUnansweredIdx === -1;
  const maxUnlockedIdx = allDone ? INTERVIEW_QUESTIONS.length - 1 : firstUnansweredIdx;
  if (!_monoReRecordMode && isInterviewQuestionDone(answers[interviewIndex]) && !allDone) {
    interviewIndex = firstUnansweredIdx;
  }
  const activeIdx = (!allDone || _monoReRecordMode) ? Math.min(interviewIndex, maxUnlockedIdx) : -1;
  const isRec = _recordingIndex !== null && _recordingIndex === activeIdx;
  const elapsedSec = isRec ? Math.floor((Date.now() - _monoRecordStartMs) / 1000) : 0;
  const remainingSec = Math.max(0, MIN_MONOLOGUE_SECONDS - elapsedSec);

  const lockSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--grade-c, #b58900)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';

  const rowsHtml = INTERVIEW_QUESTIONS.map((qText, i) => {
    const ans = answers[i];
    const hasAns = isInterviewQuestionDone(ans);
    const isSelected = i === activeIdx;
    const isLocked = !hasAns && i > maxUnlockedIdx;
    let statusHtml = lockSvg;
    let stateCls = 'is-locked';
    if (hasAns && !isSelected) {
      stateCls = 'is-done';
      statusHtml = '<span class="mono-status-check" title="Answered">&#10004;</span>';
    } else if (isSelected) {
      stateCls = 'is-selected';
      statusHtml = isRec
        ? '<span class="mono-rec-dot" title="Recording"></span>'
        : '<span class="mono-rec-dot is-ready" title="Active Question"></span>';
    }
    return `
      <tr class="mono-q-row ${stateCls}" data-action="int-jump" data-idx="${i}" data-locked="${isLocked ? '1' : '0'}">
        <td class="mono-col-no">${i + 1}</td>
        <td class="mono-col-q">${escapeHtml(qText)}</td>
        <td class="mono-col-status">${statusHtml}</td>
      </tr>
    `;
  }).join('');

  const bottomPanelHtml = (allDone && !_monoReRecordMode)
    ? `<button type="button" class="mono-submit-btn" data-action="int-submit">&#10004; Submit Interview</button>`
    : (isRec
        ? `<button type="button" id="mono-rec-action-btn" class="mono-rec-btn is-recording ${remainingSec > 0 ? 'is-min-locked' : 'is-ready-stop'}" data-action="int-record" data-idx="${activeIdx}">
             <span class="mono-rec-dot"></span>
             <span id="mono-rec-timer-label">${formatMonoTimer(elapsedSec)} / 00:${MIN_MONOLOGUE_SECONDS} ${remainingSec > 0 ? `(min ${remainingSec}s)` : '— Tap to Stop'}</span>
           </button>`
        : `<button type="button" id="mono-rec-action-btn" class="mono-rec-btn" data-action="int-record" data-idx="${activeIdx}">
             <span>&#9679; Record Answer Q${activeIdx + 1} (min ${MIN_MONOLOGUE_SECONDS}s)</span>
           </button>`);

  stage.innerHTML = `
    <div class="mono-interview-shell">
      <div class="mono-questions-list notranslate" translate="no">
        <table class="mono-q-table">
          <thead>
            <tr>
              <th class="mono-col-no">NO</th>
              <th class="mono-col-q">QUESTIONS</th>
              <th class="mono-col-status">STATUS</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
      <div class="mono-control-panel">
        ${bottomPanelHtml}
      </div>
    </div>
  `;
}

function renderActiveTab() {
  const stage = document.getElementById('project-stage');
  if (!stage) return;
  syncTabDots();
  if (activeStep === 'passion_5w1h') renderPassionTab(stage);
  else if (activeStep === 'cv_maker') renderCvTab(stage);
  else if (activeStep === 'cover_letter') renderCoverLetterTab(stage);
  else renderInterviewTab(stage);
}

// ─── Form Readers ───────────────────────────────────────────────────────────

function collectCvFromDom() {
  const cv = getCvData();
  document.querySelectorAll('[data-cv-field]').forEach(el => {
    const p = el.getAttribute('data-cv-field');
    if (p.startsWith('personal.')) cv.personal[p.split('.')[1]] = el.value;
    else cv[p] = el.value;
  });
  document.querySelectorAll('[data-cv-list]').forEach(el => {
    const listKey = el.getAttribute('data-cv-list');
    const idx = Number(el.getAttribute('data-idx'));
    const key = el.getAttribute('data-key');
    if (Array.isArray(cv[listKey]) && cv[listKey][idx]) cv[listKey][idx][key] = el.value;
  });
  return cv;
}

function collectCoverLetterFromDom() {
  const cl = getCoverLetterData();
  document.querySelectorAll('[data-cl-field]').forEach(el => { cl[el.getAttribute('data-cl-field')] = el.value; });
  return cl;
}

function cacheCvDraft(cv) {
  stepCache.set('cv_maker', { ...getStepRecord('cv_maker'), content_json: cv });
}

// ─── Edge Function Helper ───────────────────────────────────────────────────

async function invokeProjectAi(body) {
  const sb = await getSupabase();
  const { data, error } = await sb.functions.invoke('speech-evaluation', { body });
  if (error) throw new Error(error.message || 'Evaluation service unavailable.');
  if (data && data.success === false) throw new Error(data.error || 'Evaluation failed.');
  return data;
}

// ─── Audio Recording (Transient Opus 16 kbps, Zero Storage) ────────────────

async function toggleInterviewRecording(idx) {
  if (_mediaRecorder && _mediaRecorder.state === 'recording') {
    const elapsedSec = Math.floor((Date.now() - _monoRecordStartMs) / 1000);
    if (elapsedSec < MIN_MONOLOGUE_SECONDS) {
      showToast(`Please speak at least ${MIN_MONOLOGUE_SECONDS} seconds (${MIN_MONOLOGUE_SECONDS - elapsedSec}s remaining).`, 'error');
      return;
    }
    clearMonoTimer();
    _mediaRecorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('Microphone not available on this device.', 'error');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    const mimeType = candidates.find(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) || '';
    _audioChunks = [];
    _recordingIndex = idx;
    _monoRecordStartMs = Date.now();
    try {
      _mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 });
    } catch (_) {
      _mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    }
    _mediaRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) _audioChunks.push(ev.data); };
    _mediaRecorder.onstop = async () => {
      clearMonoTimer();
      stream.getTracks().forEach(t => t.stop());
      const durationSec = Math.floor((Date.now() - _monoRecordStartMs) / 1000);
      const blob = new Blob(_audioChunks, { type: _mediaRecorder?.mimeType || mimeType || 'audio/webm' });
      _recordingIndex = null;
      _mediaRecorder = null;
      _monoReRecordMode = false;
      renderActiveTab();
      await analyzeInterviewAnswer(idx, { blob, durationSec });
    };
    _mediaRecorder.start();
    renderActiveTab();
    clearMonoTimer();
    _monoTimerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - _monoRecordStartMs) / 1000);
      const rem = Math.max(0, MIN_MONOLOGUE_SECONDS - elapsed);
      const lbl = document.getElementById('mono-rec-timer-label');
      const btn = document.getElementById('mono-rec-action-btn');
      if (lbl) lbl.textContent = `${formatMonoTimer(elapsed)} / 00:${MIN_MONOLOGUE_SECONDS} ${rem > 0 ? `(min ${rem}s)` : '— Tap to Stop'}`;
      if (btn) {
        btn.classList.toggle('is-min-locked', rem > 0);
        btn.classList.toggle('is-ready-stop', rem === 0);
      }
    }, 500);
    showToast(`Recording started. Speak at least ${MIN_MONOLOGUE_SECONDS} seconds.`);
  } catch (err) {
    clearMonoTimer();
    _recordingIndex = null;
    showToast(err?.message || 'Microphone access denied.', 'error');
  }
}

async function analyzeInterviewAnswer(idx, opts = {}) {
  const answers = { ...getInterviewData() };
  const ta = document.querySelector(`[data-int-idx="${idx}"]`);
  const textVal = ta ? ta.value.trim() : String(answers[idx]?.text || '');
  let audioBase64 = '';
  let audioMime = '';
  if (opts.blob) {
    audioBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
      reader.onerror = reject;
      reader.readAsDataURL(opts.blob);
    });
    audioMime = (opts.blob.type || 'audio/webm').split(';')[0].trim();
  }
  if (!textVal && !audioBase64) {
    showToast('Please record an answer first.', 'error');
    return;
  }
  showToast(`Saving & analyzing Q${idx + 1}...`);
  try {
    const res = await invokeProjectAi({
      mode: 'project_interview_prep',
      questionIndex: idx + 1,
      questionText: INTERVIEW_QUESTIONS[idx],
      transcript: textVal,
      audio_base64: audioBase64 || undefined,
      audio_mime_type: audioMime || undefined,
      cvContext: getCvData(),
      coverLetterContext: getCoverLetterData(),
      passionContext: String(getStepRecord('passion_5w1h').content_json?.text || '')
    });
    const scoreVal = res.score ?? res.data?.final_score ?? res.data?.score ?? 0;
    answers[idx] = {
      text: textVal,
      recorded: true,
      durationSec: Number(opts.durationSec || MIN_MONOLOGUE_SECONDS),
      score: scoreVal,
      consistency_note: res.consistency_note || '',
      summary: res.data?.feedback?.summary || (typeof res.data?.feedback === 'string' ? res.data.feedback : '')
    };
    const nextUnanswered = INTERVIEW_QUESTIONS.findIndex((_, i) => !isInterviewQuestionDone(answers[i]));
    await persistStep('interview_prep', { answers }, { status: nextUnanswered === -1 ? 'SUBMITTED' : 'DRAFT', ai_score: scoreVal });
    if (nextUnanswered !== -1) interviewIndex = nextUnanswered;
    renderActiveTab();
    showToast(nextUnanswered === -1 ? 'All 10 questions completed! Tap Submit.' : `Q${idx + 1} saved! Moving to Q${nextUnanswered + 1}.`, 'success');
  } catch (err) {
    showToast(err?.message || 'Analysis failed. Draft is safe.', 'error');
  }
}

// ─── Event Delegation ───────────────────────────────────────────────────────

function openProjectExitConfirm(onConfirm) {
  let modal = document.getElementById('project-exit-confirm-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'project-exit-confirm-modal';
    modal.className = 'project-confirm-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'project-exit-confirm-title');
    modal.hidden = true;
    modal.innerHTML = `
      <div class="project-confirm-card">
        <div class="project-confirm-head">
          <h3 id="project-exit-confirm-title" class="project-confirm-title">BACK TO CLASS</h3>
          <span class="project-confirm-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4"></path><polyline points="8 17 3 12 8 7"></polyline><line x1="3" y1="12" x2="15" y2="12"></line></svg>
          </span>
        </div>
        <div class="project-confirm-body">
          <p class="project-confirm-desc">Are you sure you want to leave this project and return to your class? All unsaved work will be cleared.</p>
        </div>
        <div class="project-confirm-footer">
          <button type="button" class="project-confirm-btn project-confirm-btn-cancel" id="project-exit-btn-cancel">CANCEL</button>
          <button type="button" class="project-confirm-btn project-confirm-btn-action" id="project-exit-btn-confirm">BACK TO CLASS</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  const cancelBtn = modal.querySelector('#project-exit-btn-cancel');
  const confirmBtn = modal.querySelector('#project-exit-btn-confirm');

  const cleanup = () => {
    modal.hidden = true;
    cancelBtn?.removeEventListener('click', onCancel);
    confirmBtn?.removeEventListener('click', onAction);
    modal.removeEventListener('click', onBackdrop);
  };
  const onCancel = () => cleanup();
  const onAction = () => {
    cleanup();
    onConfirm?.();
  };
  const onBackdrop = (e) => {
    if (e.target === modal) cleanup();
  };

  cancelBtn?.addEventListener('click', onCancel, { once: true });
  confirmBtn?.addEventListener('click', onAction, { once: true });
  modal.addEventListener('click', onBackdrop, { once: true });
  modal.hidden = false;
}

function bindEvents() {
  document.getElementById('btn-project-back')?.addEventListener('click', () => {
    openProjectExitConfirm(() => {
      try {
        sessionStorage.setItem('topscore_return_to_classroom', '1');
        sessionStorage.setItem('topscore_return_open_class', 'speaking');
        sessionStorage.removeItem('topscore_project_step');
        sessionStorage.removeItem('topscore_project_single');
      } catch (_) {}
      window.location.href = lobbyUrl();
    });
  });

  document.getElementById('project-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.project-tab');
    if (!btn) return;
    const nextStep = btn.getAttribute('data-step') || 'passion_5w1h';
    if (!isProjectStepUnlocked(nextStep)) {
      const reqIdx = getFirstIncompleteStepIndex();
      showToast(`Complete Task ${reqIdx + 1} first.`, 'error');
      return;
    }
    activeStep = nextStep;
    cvPreviewMode = false;
    clPreviewMode = false;
    renderActiveTab();
  });

  const stage = document.getElementById('project-stage');
  if (!stage) return;

  stage.addEventListener('input', (e) => {
    if (e.target.id === 'passion-text') {
      const wc = document.getElementById('passion-word-count');
      const v = analyzeWritingValidity(e.target.value);
      if (wc) {
        wc.textContent = `${v.validChars} / ${MIN_PASSION_CHARS} valid chars${v.invalidWords > 0 ? ` (${v.invalidWords} ignored)` : ''}`;
        wc.style.color = v.validChars >= MIN_PASSION_CHARS ? 'var(--grade-a)' : 'inherit';
      }
    } else if (e.target.id === 'cover-letter-text') {
      const wc = document.getElementById('cl-word-count');
      if (wc) wc.textContent = `${countWords(e.target.value)} words`;
    } else if (e.target.classList.contains('cv-school-search')) {
      const sIdx = Number(e.target.getAttribute('data-school-idx'));
      const q = e.target.value.trim();
      const dd = document.getElementById(`cv-school-dd-${sIdx}`);
      if (!dd) return;
      if (q.length < 3) { dd.hidden = true; dd.innerHTML = ''; return; }
      const cv = collectCvFromDom();
      const levelKey = String(cv.education[sIdx]?.level || '').toUpperCase();
      if (_schoolSearchTimers[sIdx]) clearTimeout(_schoolSearchTimers[sIdx]);
      _schoolSearchTimers[sIdx] = setTimeout(async () => {
        dd.hidden = false;
        dd.innerHTML = `<div class="cv-dd-item"><span class="cv-dd-sub">Searching official data...</span></div>`;
        let items = [];
        if (['D3', 'S1', 'S2', 'S3'].some(k => levelKey.includes(k))) {
          items = INDONESIAN_UNIVERSITIES
            .filter(u => u.toLowerCase().includes(q.toLowerCase()))
            .slice(0, 12)
            .map(name => ({ name, sub: 'Indonesian University' }));
        } else {
          const rows = await searchIndonesianSchools(q, levelKey);
          items = rows.map(r => ({ name: r.name, sub: [r.npsn ? `NPSN ${r.npsn}` : '', r.city, r.province].filter(Boolean).join(' • ') }));
        }
        if (!items.length) {
          dd.innerHTML = `<div class="cv-dd-item"><span class="cv-dd-sub">No matching official institution found.</span></div>`;
          return;
        }
        dd.innerHTML = items.map(it =>
          `<button type="button" class="cv-dd-item" data-action="cv-pick-school" data-idx="${sIdx}" data-school-name="${escapeHtml(it.name)}"><strong>${escapeHtml(it.name)}</strong>${it.sub ? `<span class="cv-dd-sub">${escapeHtml(it.sub)}</span>` : ''}</button>`
        ).join('');
      }, 300);
    }
  });

  stage.addEventListener('change', (e) => {
    if (e.target.hasAttribute('data-exp-current')) {
      const i = Number(e.target.getAttribute('data-exp-current'));
      const cv = collectCvFromDom();
      if (cv.experience[i]) cv.experience[i].isCurrent = e.target.checked;
      cacheCvDraft(cv);
      renderActiveTab();
    } else if (e.target.id === 'cv-skill-cat') {
      const cat = e.target.value;
      const pick = document.getElementById('cv-skill-pick');
      if (pick) {
        const list = SKILL_CATALOG[cat] || [];
        pick.innerHTML = `<option value="">— Select Skill —</option>` + list.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
      }
    }
  });

  stage.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const idx = Number(btn.getAttribute('data-idx'));

    try {
      if (action === 'save-passion') {
        await persistStep('passion_5w1h', { text: document.getElementById('passion-text')?.value || '' });
        showToast('Draft saved.', 'success');
      } else if (action === 'submit-passion') {
        const text = document.getElementById('passion-text')?.value.trim() || '';
        hidePassionStageAlert();
        // Stage 1 (local zero-egress): minimum valid characters & zero typos/slang/abbreviations
        const validity = analyzeWritingValidity(text);
        if (validity.validChars < MIN_PASSION_CHARS) {
          const msg = `Please write at least ${MIN_PASSION_CHARS} valid characters (spaces & misspelled/slang words excluded). Currently ${validity.validChars}/${MIN_PASSION_CHARS}${validity.invalidWords > 0 ? ` (${validity.invalidWords} ignored)` : ''}.`;
          showPassionStageAlert('Stage 1 of 4 — Vocabulary Check', msg);
          showToast(msg, 'error', 5000);
          return;
        }
        if (validity.invalidWords > 0) {
          const sample = validity.flaggedTerms.length ? ` Fix: ${validity.flaggedTerms.join(', ')}.` : '';
          const msg = `Found ${validity.invalidWords} misspelled, gibberish, slang, or abbreviated word(s).${sample} Remove all slang/typos before continuing to Grammar.`;
          showPassionStageAlert('Stage 1 of 4 Failed — Vocabulary', msg);
          showToast(msg, 'error', 5500);
          return;
        }
        const w1h = check5W1HPresence(text);
        if (!w1h.ok) {
          const msg = `Missing 5W1H elements: ${w1h.missing.join(', ')}. Please include them before submitting.`;
          showPassionStageAlert('Stage 4 of 4 — Task Response (5W1H)', msg);
          showToast(msg, 'error', 5000);
          return;
        }
        btn.disabled = true;
        showToast('Checking 100%: 1. Vocabulary → 2. Grammar → 3. 5W1H → 4. Coherence...');
        const fb = await invokeProjectAi({ mode: 'project_passion_5w1h', text });
        const stageLabels = {
          VOCABULARY: 'Stage 1 of 4 Failed — Vocabulary (Must Be 100% Error-Free)',
          GRAMMAR: 'Stage 2 of 4 Failed — Grammar (Must Be 100% Error-Free)',
          TASK_RESPONSE: 'Stage 3 of 4 Failed — 5W1H / Task Response (All 6 Required)',
          COHERENCE: 'Stage 4 of 4 Failed — Coherence & Cohesion'
        };
        const errorListByStage = {
          VOCABULARY: Array.isArray(fb?.vocabulary_errors) ? fb.vocabulary_errors : [],
          GRAMMAR: Array.isArray(fb?.grammar_errors) ? fb.grammar_errors : [],
          TASK_RESPONSE: [],
          COHERENCE: Array.isArray(fb?.coherence_errors) ? fb.coherence_errors : []
        };
        const failedStage = String(fb?.failed_stage || 'NONE').toUpperCase();
        const blocked = fb?.can_submit === false || failedStage !== 'NONE'
          || errorListByStage.VOCABULARY.length > 0
          || errorListByStage.GRAMMAR.length > 0
          || errorListByStage.COHERENCE.length > 0;
        if (blocked) {
          const activeFail = failedStage !== 'NONE'
            ? failedStage
            : (errorListByStage.VOCABULARY.length ? 'VOCABULARY' : (errorListByStage.GRAMMAR.length ? 'GRAMMAR' : 'COHERENCE'));
          const reason = String(fb?.retry_reason || fb?.summary || 'Please fix all errors and try submitting again.');
          showPassionStageAlert(stageLabels[activeFail] || `Stage Failed — ${activeFail}`, reason, errorListByStage[activeFail]);
          showToast(`${stageLabels[activeFail] || activeFail}: Please revise and retry.`, 'error', 6500);
          btn.disabled = false;
          return;
        }
        await persistStep('passion_5w1h', { text }, { status: 'SUBMITTED', submitted: true, ai_score: fb.score, ai_feedback: fb });
        window.location.href = resultPageUrl('passion_5w1h');
      } else if (action === 'cv-next') {
        if (cvWizardStep > 1) {
          const cvNow = collectCvFromDom();
          if (cvWizardStep === 4 && !cvNow.freshGraduate) {
            const err = validateExperiencePeriods(cvNow.experience);
            if (err) { showToast(err, 'error'); return; }
          }
          cacheCvDraft(cvNow);
        }
        cvWizardStep = Math.min(CV_STEPS.length, cvWizardStep + 1);
        renderActiveTab();
      } else if (action === 'cv-prev') {
        cacheCvDraft(collectCvFromDom());
        cvWizardStep = Math.max(1, cvWizardStep - 1);
        renderActiveTab();
      } else if (action === 'cv-add-edu-quick') {
        const level = document.getElementById('cv-edu-new-level')?.value || 'SMA';
        const years = document.getElementById('cv-edu-new-year')?.value || '';
        const school = document.getElementById('cv-edu-new-school')?.value.trim() || '';
        const degree = document.getElementById('cv-edu-new-degree')?.value.trim() || '';
        if (!school) { showToast('Please search and select a school first.', 'error'); return; }
        const cv = collectCvFromDom();
        cv.education.push({ level, school, degree, years });
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'cv-pick-school') {
        const picked = btn.getAttribute('data-school-name') || '';
        const idxAttr = btn.getAttribute('data-idx');
        if (idxAttr === 'new') {
          const inp = document.getElementById('cv-edu-new-school');
          if (inp) inp.value = picked;
          const dd = document.getElementById('cv-school-dd-new');
          if (dd) dd.hidden = true;
          return;
        }
        const cv = collectCvFromDom();
        if (cv.education[idx]) cv.education[idx].school = picked;
        cacheCvDraft(cv);
        const dd = document.getElementById(`cv-school-dd-${idx}`);
        if (dd) dd.hidden = true;
        renderActiveTab();
      } else if (action === 'cv-toggle-fresh') {
        const cv = collectCvFromDom();
        cv.freshGraduate = !cv.freshGraduate;
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'cv-toggle-no-trn') {
        const cv = collectCvFromDom();
        cv.noTraining = !cv.noTraining;
        if (cv.noTraining) cv.training = [];
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'cv-toggle-no-ach') {
        const cv = collectCvFromDom();
        cv.noAchievements = !cv.noAchievements;
        if (cv.noAchievements) cv.achievements = '';
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'cv-add-skill') {
        const pick = document.getElementById('cv-skill-pick')?.value || '';
        if (!pick) { showToast('Please select a skill from the dropdown.', 'error'); return; }
        const cv = collectCvFromDom();
        const cur = String(cv.skills || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
        if (!cur.includes(pick)) cur.push(pick);
        cv.skills = cur.join('\n');
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'cv-del-skill') {
        const cv = collectCvFromDom();
        const cur = String(cv.skills || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
        cur.splice(idx, 1);
        cv.skills = cur.join('\n');
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'save-cv') {
        await persistStep('cv_maker', collectCvFromDom());
        showToast('CV draft saved.', 'success');
      } else if (action === 'cv-fill-about-from-passion') {
        const passionText = String(getStepRecord('passion_5w1h').content_json?.text || '').trim();
        if (!passionText) { showToast('Complete Task 1 Passion & Ambition first.', 'error'); return; }
        const cv = collectCvFromDom();
        const topSkills = String(cv.skills || '').split(/\n|,/).map(s => s.trim()).filter(Boolean).slice(0, 3).join(', ');
        const leadSentences = passionText.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
        const eduTop = cv.education[cv.education.length - 1];
        const eduClause = eduTop?.school ? ` Currently studying${eduTop.degree ? ` ${eduTop.degree}` : ''} at ${eduTop.school}.` : '';
        const skillClause = topSkills ? ` Strengths include ${topSkills}.` : '';
        cv.summary = `${leadSentences}${eduClause}${skillClause}`.trim();
        cacheCvDraft(cv);
        renderActiveTab();
        showToast('About Me updated from Task 1 Passion & CV.', 'success');
      } else if (action === 'view-cv-result') {
        window.location.href = resultPageUrl('cv_maker');
      } else if (action === 'analyze-cv') {
        const cv = collectCvFromDom();
        btn.disabled = true;
        await persistStep('cv_maker', cv);
        showToast('Analyzing your CV...');
        const fb = await invokeProjectAi({ mode: 'project_cv_review', cvContext: cv, passionContext: String(getStepRecord('passion_5w1h').content_json?.text || '') });
        const score = Number(fb.score ?? 0);
        _cvAnalyzeState = score >= 60 ? 'passed' : 'failed';
        await persistStep('cv_maker', cv, { status: 'SUBMITTED', submitted: true, ai_score: score, ai_feedback: fb });
        if (score >= 60) {
          window.location.href = resultPageUrl('cv_maker');
        } else {
          renderActiveTab();
          showToast(`Needs revision (${score}/100). Check your details and try again.`, 'error');
        }
      } else if (action === 'toggle-cv-preview') {
        if (!cvPreviewMode) {
          const cv = collectCvFromDom();
          cacheCvDraft(cv);
          await persistStep('cv_maker', cv);
        }
        cvPreviewMode = !cvPreviewMode;
        renderActiveTab();
      } else if (action === 'export-cv-pdf') {
        btn.disabled = true;
        showToast('Generating PDF...');
        const cv = getCvData();
        await exportCvToPdf(document.getElementById('cv-export-sheet'), cv.personal.fullName || session.student_name);
        showToast('CV PDF exported!', 'success');
      } else if (action === 'cv-add-edu' || action === 'cv-add-exp' || action === 'cv-add-trn' || action === 'cv-add-ref') {
        const cv = collectCvFromDom();
        const defaults = {
          'cv-add-edu': ['education', { level: 'SMA', school: '', degree: '', years: '' }],
          'cv-add-exp': ['experience', { company: '', role: '', startMonth: '06', startYear: '', endMonth: '06', endYear: '', isCurrent: false, duties: '' }],
          'cv-add-trn': ['training', { year: '', title: '' }],
          'cv-add-ref': ['references', { name: '', role: '', phone: '', email: '' }]
        };
        const [k, rowObj] = defaults[action];
        cv[k].push(rowObj);
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'cv-del-edu' || action === 'cv-del-exp' || action === 'cv-del-trn' || action === 'cv-del-ref') {
        const cv = collectCvFromDom();
        const km = { 'cv-del-edu': 'education', 'cv-del-exp': 'experience', 'cv-del-trn': 'training', 'cv-del-ref': 'references' };
        cv[km[action]].splice(idx, 1);
        cacheCvDraft(cv);
        renderActiveTab();
      } else if (action === 'toggle-cl-preview') {
        if (!clPreviewMode) await persistStep('cover_letter', collectCoverLetterFromDom());
        clPreviewMode = !clPreviewMode;
        renderActiveTab();
      } else if (action === 'save-cl') {
        await persistStep('cover_letter', collectCoverLetterFromDom());
        showToast('Cover letter draft saved.', 'success');
      } else if (action === 'submit-cl') {
        const fullText = document.getElementById('cover-letter-text')?.value.trim() || '';
        if (countWords(fullText) < 15) { showToast('Please write your cover letter before submitting.', 'error'); return; }
        btn.disabled = true;
        const cl = { fullText };
        await persistStep('cover_letter', cl, { status: 'SUBMITTED', submitted: true });
        showToast('Analyzing cover letter...');
        const fb = await invokeProjectAi({ mode: 'project_cover_letter', coverLetter: cl, cvContext: getCvData(), passionContext: String(getStepRecord('passion_5w1h').content_json?.text || '') });
        await persistStep('cover_letter', cl, { status: 'SUBMITTED', ai_score: fb.score, ai_feedback: fb });
        window.location.href = resultPageUrl('cover_letter');
      } else if (action === 'int-jump') {
        if (btn.dataset.locked === '1' || _recordingIndex !== null) return;
        _monoReRecordMode = true;
        interviewIndex = idx;
        renderActiveTab();
      } else if (action === 'int-submit') {
        const answers = getInterviewData();
        const scores = INTERVIEW_QUESTIONS.map((_, i) => Number(answers[i]?.score || 0));
        const avgScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        btn.disabled = true;
        await persistStep('interview_prep', { answers }, { status: 'SUBMITTED', submitted: true, ai_score: avgScore });
        window.location.href = resultPageUrl('interview_prep');
      } else if (action === 'int-prev') {
        interviewIndex = Math.max(0, interviewIndex - 1);
        renderActiveTab();
      } else if (action === 'int-next') {
        interviewIndex = Math.min(9, interviewIndex + 1);
        renderActiveTab();
      } else if (action === 'int-save') {
        const answers = { ...getInterviewData() };
        const ta = document.querySelector(`[data-int-idx="${idx}"]`);
        answers[idx] = { ...(answers[idx] || {}), text: ta ? ta.value : '' };
        await persistStep('interview_prep', { answers });
        showToast('Answer saved.', 'success');
      } else if (action === 'int-eval-text') {
        btn.disabled = true;
        await analyzeInterviewAnswer(idx);
      } else if (action === 'int-record') {
        await toggleInterviewRecording(idx);
      }
    } catch (err) {
      showToast(err?.message || 'Action failed. Please try again.', 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

// ─── Zero-Egress Anti-Cheat Suite (Synced with test.html — Web Audio API, Mobile & Mic Safe) ────
const MAX_AC_STRIKES = 10;
const AC_COUNTDOWN_SECONDS = 10;
let _acViolations = 0;
let _acLastTrigger = 0;
let _acBlurTimer = null;
let _acCountdownTimer = null;
let _acCountdownRemaining = AC_COUNTDOWN_SECONDS;
let _acOverlayOpen = false;
let _acAudioCtx = null;
let _acBaselineW = window.visualViewport ? window.visualViewport.width : window.innerWidth;
let _acBaselineH = window.visualViewport ? window.visualViewport.height : window.innerHeight;

function playAntiCheatBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_acAudioCtx) _acAudioCtx = new AudioCtx();
    if (_acAudioCtx.state === 'suspended') _acAudioCtx.resume().catch(() => {});
    const now = _acAudioCtx.currentTime;
    [0, 0.18].forEach((offset, i) => {
      const osc = _acAudioCtx.createOscillator();
      const gain = _acAudioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(i === 0 ? 780 : 620, now + offset);
      gain.gain.setValueAtTime(0.08, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(gain);
      gain.connect(_acAudioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    });
  } catch (_) {}
}

function clearAntiCheatCountdown() {
  if (_acCountdownTimer) {
    clearInterval(_acCountdownTimer);
    _acCountdownTimer = null;
  }
}

function dismissProjectCheatAlert() {
  clearAntiCheatCountdown();
  _acOverlayOpen = false;
  const el = document.getElementById('project-anticheat-overlay');
  if (el) el.hidden = true;
  const stage = document.getElementById('project-stage');
  if (stage) stage.classList.remove('is-ac-blurred');
}

function autoSubmitOnCheatLimit() {
  clearAntiCheatCountdown();
  showToast('Warning limit or countdown exceeded. Saving & submitting...', 'error', 5000);
  const submitBtn = document.querySelector('#project-stage button[data-action="submit"], #btn-passion-submit, #btn-cl-submit, #btn-cv-submit');
  setTimeout(() => {
    dismissProjectCheatAlert();
    if (submitBtn && !submitBtn.disabled) {
      submitBtn.click();
    } else if (typeof persistStep === 'function') {
      persistStep(activeStep, 'draft', true);
    }
  }, 1200);
}

function ensureAntiCheatOverlay() {
  let el = document.getElementById('project-anticheat-overlay');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'project-anticheat-overlay';
  el.className = 'project-ac-overlay';
  el.hidden = true;
  el.innerHTML = `
    <div class="project-ac-card" role="alertdialog" aria-modal="true" aria-labelledby="project-ac-title">
      <div class="project-ac-head">
        <h2 id="project-ac-title" class="project-ac-title">WARNING!</h2>
      </div>
      <div class="project-ac-body">
        <div id="project-ac-strikes" class="project-ac-strikes">STRIKE 1 / ${MAX_AC_STRIKES}</div>
        <div class="project-ac-dial">
          <span id="project-ac-timer" class="project-ac-timer">${AC_COUNTDOWN_SECONDS}</span>
        </div>
        <div class="project-ac-label">SECONDS TO AUTO-SUBMIT</div>
      </div>
      <div class="project-ac-footer">
        <button type="button" id="project-ac-dismiss" class="project-ac-btn-return">RETURN TO TASK</button>
      </div>
      <div id="project-ac-reason" class="sr-only" aria-hidden="true" style="display:none;"></div>
    </div>
  `;
  document.body.appendChild(el);
  el.querySelector('#project-ac-dismiss')?.addEventListener('click', dismissProjectCheatAlert);
  return el;
}

function triggerProjectCheatAlert(reason) {
  const now = Date.now();
  if (_acOverlayOpen || now - _acLastTrigger < 2000) return;
  _acLastTrigger = now;
  _acViolations += 1;
  _acOverlayOpen = true;
  try {
    sessionStorage.setItem(`topscore_ac_${PROJECT_CODE}_${activeStep}`, String(_acViolations));
  } catch (_) {}
  playAntiCheatBeep();
  const stage = document.getElementById('project-stage');
  if (stage) stage.classList.add('is-ac-blurred');
  const overlay = ensureAntiCheatOverlay();
  const strikesEl = overlay.querySelector('#project-ac-strikes');
  const timerEl = overlay.querySelector('#project-ac-timer');
  const reasonEl = overlay.querySelector('#project-ac-reason');
  const dismissBtn = overlay.querySelector('#project-ac-dismiss');
  if (reasonEl) reasonEl.textContent = reason;

  if (_acViolations > MAX_AC_STRIKES) {
    if (strikesEl) strikesEl.textContent = `LIMIT EXCEEDED (${MAX_AC_STRIKES} / ${MAX_AC_STRIKES})`;
    if (timerEl) timerEl.textContent = '0';
    if (dismissBtn) dismissBtn.style.display = 'none';
    overlay.hidden = false;
    autoSubmitOnCheatLimit();
    return;
  }

  const isFinalWarning = _acViolations === MAX_AC_STRIKES;
  if (strikesEl) {
    strikesEl.textContent = isFinalWarning
      ? `FINAL WARNING (${_acViolations} / ${MAX_AC_STRIKES})`
      : `STRIKE ${_acViolations} / ${MAX_AC_STRIKES}`;
  }
  if (dismissBtn) dismissBtn.style.display = '';
  _acCountdownRemaining = AC_COUNTDOWN_SECONDS;
  if (timerEl) timerEl.textContent = String(_acCountdownRemaining);
  overlay.hidden = false;

  clearAntiCheatCountdown();
  _acCountdownTimer = setInterval(() => {
    _acCountdownRemaining -= 1;
    if (timerEl) timerEl.textContent = String(Math.max(0, _acCountdownRemaining));
    if (_acCountdownRemaining <= 0) {
      autoSubmitOnCheatLimit();
    }
  }, 1000);
}

function checkProjectScreenCovered() {
  if (_recordingIndex !== null) return;
  const ae = document.activeElement;
  // Ignore virtual keyboard shrinkage when typing in inputs/textareas on mobile
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
  const curW = window.visualViewport ? window.visualViewport.width : window.innerWidth;
  const curH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  if (_acBaselineW > 50 && _acBaselineH > 50 && curW > 0 && curH > 0) {
    const baseArea = _acBaselineW * _acBaselineH;
    const curArea = curW * curH;
    const areaRed = (baseArea - curArea) / baseArea;
    const sameOrient = (_acBaselineH >= _acBaselineW) === (curH >= curW);
    const hRed = (_acBaselineH - curH) / _acBaselineH;
    const wRed = (_acBaselineW - curW) / _acBaselineW;
    if ((sameOrient && (hRed >= 0.25 || wRed >= 0.25)) || areaRed >= 0.25) {
      triggerProjectCheatAlert('Split-screen or screen resize detected');
    }
  }
}

function isProtectedWritingTarget(el) {
  if (!el || typeof el.matches !== 'function') return false;
  return el.matches('#passion-text, #cover-letter-text, [data-int-idx], [data-cv-field="summary"], [data-cv-field="achievements"]');
}

function initProjectAntiCheat() {
  try {
    const saved = Number(sessionStorage.getItem(`topscore_ac_${PROJECT_CODE}_${activeStep}`) || 0);
    if (!Number.isNaN(saved) && saved > 0) _acViolations = saved;
  } catch (_) {}

  document.addEventListener('paste', (e) => {
    if (isProtectedWritingTarget(e.target)) {
      e.preventDefault();
      triggerProjectCheatAlert('Clipboard paste blocked');
    }
  });

  document.addEventListener('copy', (e) => {
    if (isProtectedWritingTarget(e.target)) {
      e.preventDefault();
      showToast('Copying is disabled on writing fields.', 'error');
    }
  });

  document.addEventListener('cut', (e) => {
    if (isProtectedWritingTarget(e.target)) {
      e.preventDefault();
      showToast('Cutting is disabled on writing fields.', 'error');
    }
  });

  document.addEventListener('contextmenu', (e) => {
    if (isProtectedWritingTarget(e.target)) {
      e.preventDefault();
    }
  });

  document.addEventListener('drop', (e) => {
    if (isProtectedWritingTarget(e.target)) {
      e.preventDefault();
      triggerProjectCheatAlert('Drag-and-drop paste blocked');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && _recordingIndex === null) {
      triggerProjectCheatAlert('Tab or app switch detected');
    }
  });

  window.addEventListener('blur', () => {
    // Guard against false alarms during mic recording or native mobile <select> pickers
    if (_recordingIndex !== null) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'SELECT' || (ae.tagName === 'INPUT' && ae.type === 'file'))) return;
    if (_acBlurTimer) clearTimeout(_acBlurTimer);
    _acBlurTimer = setTimeout(() => {
      _acBlurTimer = null;
      if (!document.hasFocus() && _recordingIndex === null) {
        triggerProjectCheatAlert('Window focus lost');
      }
    }, 600);
  });

  window.addEventListener('focus', () => {
    if (_acBlurTimer) {
      clearTimeout(_acBlurTimer);
      _acBlurTimer = null;
    }
  });

  window.addEventListener('resize', checkProjectScreenCovered);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', checkProjectScreenCovered);
  }
}

async function init() {
  const avatarEl = document.getElementById('project-student-avatar');
  if (avatarEl) {
    if (session.photo_url) {
      avatarEl.src = session.photo_url;
      avatarEl.setAttribute('referrerpolicy', 'no-referrer');
    } else {
      const initText = encodeURIComponent(getInitials(session.student_name));
      avatarEl.src = `data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20240%20320%22%20width%3D%22240%22%20height%3D%22320%22%3E%3Crect%20width%3D%22240%22%20height%3D%22320%22%20rx%3D%2216%22%20fill%3D%22%23334155%22%2F%3E%3Ctext%20x%3D%22120%22%20y%3D%22170%22%20font-family%3D%22Inter%2C%20sans-serif%22%20font-size%3D%2272%22%20font-weight%3D%22800%22%20fill%3D%22%23ffffff%22%20text-anchor%3D%22middle%22%3E${initText}%3C%2Ftext%3E%3C%2Fsvg%3E`;
    }
    avatarEl.alt = session.student_name || 'Student';
  }
  bindWakeLockGestures();
  requestScreenWakeLock().catch(() => {});
  window.getWakeLockStatus = getWakeLockStatus;
  window.addEventListener('pagehide', () => releaseScreenWakeLock());
  bindEvents();
  initProjectAntiCheat();
  await loadAllSteps();
  if (!isProjectStepUnlocked(activeStep)) {
    const unlockedIdx = Math.min(getFirstIncompleteStepIndex(), PROJECT_STEP_ORDER.length - 1);
    activeStep = PROJECT_STEP_ORDER[unlockedIdx];
    showToast(`Complete Task ${unlockedIdx + 1} first.`, 'error');
  }
  renderActiveTab();
}

init();
