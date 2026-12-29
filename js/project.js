// TopsCore LMS — Reusable Student Project Workspace (project.html)
// Phase 1: CEC 3rd Step Speaking — Project 1 (Interview Practice)
// Zero-Egress: text/JSON only in student_projects; audio evaluated transiently in memory.

import { getStudentSession } from './session.js';
import { getSupabase } from './supabase.js';
import { renderCvPreviewHtml, exportCvToPdf } from './project-cv-pdf.js';

const PROJECT_CODE = new URLSearchParams(window.location.search).get('project') || '3SPK-P1-INTERVIEW';
const SELECT_COLS = 'id, step_key, status, content_json, ai_score, ai_feedback, tutor_notes, submitted_at, updated_at';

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
  { key: 'promoting', label: '6. Promoting Yourself (Education, Skills, Experience)', type: 'textarea', rows: 6 },
  { key: 'callToAction', label: '7. Call to Action (Closing)', type: 'textarea', rows: 3 },
  { key: 'signature', label: '8. Name and Signature', type: 'textarea', rows: 2 }
];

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

function gateRedirectUrl() {
  return resolveInst() === 'TOP' ? 'top-gate.html' : 'cec-gate.html';
}

function lobbyUrl() {
  return `lobby.html?inst=${resolveInst()}`;
}

function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

const session = getStudentSession();
if (!session || !session.student_id) {
  window.location.replace(gateRedirectUrl());
  throw new Error('Authentication required');
}

const stepCache = new Map();
let activeStep = 'passion_5w1h';
let localCvPhotoDataUrl = '';
let cvPreviewMode = false;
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
  _toastTimer = setTimeout(() => {
    el.classList.remove('is-visible');
  }, 3000);
}

function getStepRecord(stepKey) {
  return stepCache.get(stepKey) || {
    step_key: stepKey,
    status: 'DRAFT',
    content_json: {},
    ai_score: null,
    ai_feedback: null,
    tutor_notes: ''
  };
}

function syncTabDots() {
  document.querySelectorAll('[data-dot]').forEach(dot => {
    const key = dot.getAttribute('data-dot');
    const rec = stepCache.get(key);
    dot.setAttribute('data-status', rec?.status || 'EMPTY');
  });
  document.querySelectorAll('.project-tab').forEach(btn => {
    btn.classList.toggle('is-active', btn.getAttribute('data-step') === activeStep);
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
  const nextStatus = extras.status || existing.status || 'DRAFT';
  const payload = {
    student_id: session.student_id,
    class_id: session.class_id || null,
    project_code: PROJECT_CODE,
    step_key: stepKey,
    status: nextStatus,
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
  const passionText = String(getStepRecord('passion_5w1h').content_json?.text || '');
  return {
    personal: {
      fullName: session.student_name || '',
      targetRole: '',
      phone: '',
      email: '',
      address: city,
      photoUrl: session.photo_url || ''
    },
    summary: passionText ? '' : '',
    education: [
      { school: session.education_level || '', degree: '', years: '' }
    ],
    experience: [
      { company: '', role: '', duration: '', duties: '' }
    ],
    skills: '',
    training: [],
    achievements: '',
    references: []
  };
}

function getCvData() {
  const rec = getStepRecord('cv_maker');
  const saved = rec.content_json || {};
  const base = getDefaultCvData();
  return {
    ...base,
    ...saved,
    personal: { ...base.personal, ...(saved.personal || {}) },
    education: Array.isArray(saved.education) && saved.education.length ? saved.education : base.education,
    experience: Array.isArray(saved.experience) && saved.experience.length ? saved.experience : base.experience,
    training: Array.isArray(saved.training) ? saved.training : [],
    references: Array.isArray(saved.references) ? saved.references : []
  };
}

function getCoverLetterData() {
  const rec = getStepRecord('cover_letter');
  const saved = rec.content_json || {};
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
  return rec.content_json && typeof rec.content_json === 'object'
    ? (rec.content_json.answers || {})
    : {};
}

// ─── Renderers ──────────────────────────────────────────────────────────────

function renderPassionTab(stage) {
  const rec = getStepRecord('passion_5w1h');
  const text = String(rec.content_json?.text || '');
  const fb = rec.ai_feedback || null;
  const detected = fb?.detected_5w1h || null;

  stage.innerHTML = `
    <div class="project-card">
      <div class="project-card-head">
        <h2 class="project-card-title">Passion &amp; Ambition</h2>
        <span class="project-status-badge" data-status="${escapeHtml(rec.status)}">${escapeHtml(rec.status)}</span>
      </div>
      <div class="project-card-body">
        <textarea id="passion-text" class="project-textarea project-blank-canvas" aria-label="Passion and Ambition free writing area">${escapeHtml(text)}</textarea>
        <div class="project-meta-row">
          <span id="passion-word-count">${countWords(text)} words</span>
          <span>Typing only</span>
        </div>
        <div class="project-actions">
          <div class="project-btn-group">
            <button type="button" class="project-btn project-btn-secondary" data-action="save-passion">Save Draft</button>
            <button type="button" class="project-btn project-btn-primary" data-action="submit-passion">Submit &amp; Analyze</button>
          </div>
        </div>
        ${fb ? `
          <div class="project-score-row">
            <span class="project-score-pill">Score: ${escapeHtml(fb.score ?? rec.ai_score ?? 0)}</span>
            <span class="project-score-pill">Grammar: ${escapeHtml(fb.grammar_score ?? 0)}</span>
            <span class="project-score-pill">Vocabulary: ${escapeHtml(fb.vocabulary_score ?? 0)}</span>
            <span class="project-score-pill">Coherence: ${escapeHtml(fb.coherence_score ?? 0)}</span>
          </div>
          ${detected ? `
            <div class="project-5w1h-grid">
              ${FIVE_W_ONE_H_META.map(m => {
                const item = detected[m.key] || {};
                const ok = Boolean(item.present);
                return `
                  <div class="project-5w1h-item ${ok ? 'is-present' : 'is-missing'}">
                    <strong>${ok ? '✓' : '✕'} ${escapeHtml(m.label)}</strong>
                    <span style="font-size:12px;">${escapeHtml(item.feedback || (ok ? 'Detected in your writing.' : 'Not clearly found yet.'))}</span>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
          ${fb.summary ? `<div class="project-feedback-box"><strong>Feedback</strong><span>${escapeHtml(fb.summary)}</span></div>` : ''}
        ` : ''}
        ${rec.tutor_notes ? `<div class="project-feedback-box"><strong>Tutor Notes</strong><span>${escapeHtml(rec.tutor_notes)}</span></div>` : ''}
      </div>
    </div>
  `;
}

function renderCvTab(stage) {
  const rec = getStepRecord('cv_maker');
  const cv = getCvData();
  const fb = rec.ai_feedback || null;
  const photoSrc = localCvPhotoDataUrl || cv.personal.photoUrl || '';

  if (cvPreviewMode) {
    stage.innerHTML = `
      <div class="project-card">
        <div class="project-card-head">
          <h2 class="project-card-title">CV Preview</h2>
          <div class="project-btn-group">
            <button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="toggle-cv-preview">Edit Form</button>
            <button type="button" class="project-btn project-btn-sm project-btn-accent" data-action="export-cv-pdf">Export PDF</button>
          </div>
        </div>
        <div class="project-card-body" style="background:#e2e8f0; overflow-x:auto;">
          ${renderCvPreviewHtml(cv, photoSrc, escapeHtml)}
        </div>
      </div>
    `;
    return;
  }

  stage.innerHTML = `
    <div class="project-card">
      <div class="project-card-head">
        <h2 class="project-card-title">CV Maker</h2>
        <span class="project-status-badge" data-status="${escapeHtml(rec.status)}">${escapeHtml(rec.status)}</span>
      </div>
      <div class="project-card-body">
        <div class="project-actions">
          <div class="project-btn-group">
            <button type="button" class="project-btn project-btn-secondary" data-action="save-cv">Save Draft</button>
            <button type="button" class="project-btn project-btn-accent" data-action="analyze-cv">Analyze CV</button>
            <button type="button" class="project-btn project-btn-primary" data-action="toggle-cv-preview">Preview &amp; Export PDF</button>
          </div>
        </div>
        ${fb ? `
          <div class="project-score-row">
            <span class="project-score-pill">Score: ${escapeHtml(fb.score ?? rec.ai_score ?? 0)}</span>
          </div>
          <div class="project-feedback-box">
            <strong>CV Review</strong>
            <span>${escapeHtml(fb.summary || '')}</span>
            ${fb.grammar_feedback ? `<span><strong>Grammar:</strong> ${escapeHtml(fb.grammar_feedback)}</span>` : ''}
            ${fb.clarity_feedback ? `<span><strong>Clarity:</strong> ${escapeHtml(fb.clarity_feedback)}</span>` : ''}
            ${fb.consistency_note ? `<span><strong>Alignment:</strong> ${escapeHtml(fb.consistency_note)}</span>` : ''}
            ${Array.isArray(fb.missing_or_weak_sections) && fb.missing_or_weak_sections.length ? `<span><strong>Improve:</strong> ${escapeHtml(fb.missing_or_weak_sections.join(' | '))}</span>` : ''}
          </div>
        ` : ''}

        <section class="project-section-block">
          <h3 class="project-section-title">1. Personal Information</h3>
          <div class="project-grid-2">
            <div><label class="project-label">Full Name</label><input class="project-input" data-cv-field="personal.fullName" value="${escapeHtml(cv.personal.fullName)}" /></div>
            <div><label class="project-label">Target Role / Position</label><input class="project-input" data-cv-field="personal.targetRole" value="${escapeHtml(cv.personal.targetRole)}" /></div>
            <div><label class="project-label">Phone Number</label><input class="project-input" data-cv-field="personal.phone" value="${escapeHtml(cv.personal.phone)}" /></div>
            <div><label class="project-label">Email Address</label><input class="project-input" data-cv-field="personal.email" value="${escapeHtml(cv.personal.email)}" /></div>
          </div>
          <div><label class="project-label">Address</label><input class="project-input" data-cv-field="personal.address" value="${escapeHtml(cv.personal.address)}" /></div>
          <div>
            <label class="project-label">Photo (Local Preview for PDF Export)</label>
            <input type="file" id="cv-photo-file" accept="image/png,image/jpeg,image/webp" class="project-input" style="padding-top:8px;" />
            <p class="project-muted" style="margin-top:4px;">Uses your profile photo automatically when available. Local uploads stay in your browser for PDF export only.</p>
          </div>
        </section>

        <section class="project-section-block">
          <h3 class="project-section-title">2. Career Objective / About Me</h3>
          <textarea class="project-textarea" data-cv-field="summary">${escapeHtml(cv.summary)}</textarea>
        </section>

        <section class="project-section-block">
          <div class="project-section-head">
            <h3 class="project-section-title">3. Education Background</h3>
            <button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="cv-add-edu">+ Add</button>
          </div>
          ${cv.education.map((ed, i) => `
            <div class="project-repeat-item">
              <div class="project-grid-2">
                <div><label class="project-label">School / University</label><input class="project-input" data-cv-list="education" data-idx="${i}" data-key="school" value="${escapeHtml(ed.school || '')}" /></div>
                <div><label class="project-label">Years</label><input class="project-input" data-cv-list="education" data-idx="${i}" data-key="years" value="${escapeHtml(ed.years || '')}" /></div>
              </div>
              <div class="project-actions">
                <input class="project-input" style="flex:1;" data-cv-list="education" data-idx="${i}" data-key="degree" placeholder="Degree / Major" value="${escapeHtml(ed.degree || '')}" />
                <button type="button" class="project-btn project-btn-sm project-btn-danger" data-action="cv-del-edu" data-idx="${i}">Remove</button>
              </div>
            </div>
          `).join('')}
        </section>

        <section class="project-section-block">
          <div class="project-section-head">
            <h3 class="project-section-title">4. Work Experience</h3>
            <button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="cv-add-exp">+ Add</button>
          </div>
          ${cv.experience.map((ex, i) => `
            <div class="project-repeat-item">
              <div class="project-grid-2">
                <div><label class="project-label">Company / Organization</label><input class="project-input" data-cv-list="experience" data-idx="${i}" data-key="company" value="${escapeHtml(ex.company || '')}" /></div>
                <div><label class="project-label">Role / Position</label><input class="project-input" data-cv-list="experience" data-idx="${i}" data-key="role" value="${escapeHtml(ex.role || '')}" /></div>
              </div>
              <input class="project-input" data-cv-list="experience" data-idx="${i}" data-key="duration" placeholder="Duration (e.g., 2023 - 2025)" value="${escapeHtml(ex.duration || '')}" />
              <textarea class="project-textarea" data-cv-list="experience" data-idx="${i}" data-key="duties" placeholder="One duty or achievement per line">${escapeHtml(ex.duties || '')}</textarea>
              <div><button type="button" class="project-btn project-btn-sm project-btn-danger" data-action="cv-del-exp" data-idx="${i}">Remove</button></div>
            </div>
          `).join('')}
        </section>

        <section class="project-section-block">
          <h3 class="project-section-title">5. Skills</h3>
          <textarea class="project-textarea" data-cv-field="skills" placeholder="One skill per line">${escapeHtml(cv.skills)}</textarea>
        </section>

        <section class="project-section-block">
          <div class="project-section-head">
            <h3 class="project-section-title">6. Training / Certifications</h3>
            <button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="cv-add-trn">+ Add</button>
          </div>
          ${cv.training.map((t, i) => `
            <div class="project-repeat-item">
              <div class="project-grid-2">
                <input class="project-input" data-cv-list="training" data-idx="${i}" data-key="year" placeholder="Year" value="${escapeHtml(t.year || '')}" />
                <input class="project-input" data-cv-list="training" data-idx="${i}" data-key="title" placeholder="Course / Certificate" value="${escapeHtml(t.title || '')}" />
              </div>
              <div><button type="button" class="project-btn project-btn-sm project-btn-danger" data-action="cv-del-trn" data-idx="${i}">Remove</button></div>
            </div>
          `).join('')}
        </section>

        <section class="project-section-block">
          <h3 class="project-section-title">7. Achievements / Awards</h3>
          <textarea class="project-textarea" data-cv-field="achievements" placeholder="One achievement per line">${escapeHtml(cv.achievements)}</textarea>
        </section>

        <section class="project-section-block">
          <div class="project-section-head">
            <h3 class="project-section-title">8. References</h3>
            <button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="cv-add-ref">+ Add</button>
          </div>
          ${cv.references.map((r, i) => `
            <div class="project-repeat-item">
              <div class="project-grid-2">
                <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="name" placeholder="Reference Name" value="${escapeHtml(r.name || '')}" />
                <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="role" placeholder="Organization / Title" value="${escapeHtml(r.role || '')}" />
                <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="phone" placeholder="Phone" value="${escapeHtml(r.phone || '')}" />
                <input class="project-input" data-cv-list="references" data-idx="${i}" data-key="email" placeholder="Email" value="${escapeHtml(r.email || '')}" />
              </div>
              <div><button type="button" class="project-btn project-btn-sm project-btn-danger" data-action="cv-del-ref" data-idx="${i}">Remove</button></div>
            </div>
          `).join('')}
        </section>
      </div>
    </div>
  `;
}

function renderCoverLetterTab(stage) {
  const rec = getStepRecord('cover_letter');
  const cl = getCoverLetterData();
  const cv = getCvData();
  const fb = rec.ai_feedback || null;

  stage.innerHTML = `
    <div class="project-card">
      <div class="project-card-head">
        <h2 class="project-card-title">Cover Letter</h2>
        <span class="project-status-badge" data-status="${escapeHtml(rec.status)}">${escapeHtml(rec.status)}</span>
      </div>
      <div class="project-card-body">
        <details class="project-details">
          <summary>View My CV Reference</summary>
          <div class="project-details-body">
            <strong>${escapeHtml(cv.personal.fullName || '')}</strong> — ${escapeHtml(cv.personal.targetRole || 'No target role set')}<br>
            <span>Skills: ${escapeHtml(cv.skills || '-')}</span>
          </div>
        </details>

        ${CL_FIELDS.map(f => `
          <div>
            <label class="project-label">${escapeHtml(f.label)}</label>
            ${f.type === 'input'
              ? `<input class="project-input" data-cl-field="${f.key}" value="${escapeHtml(cl[f.key] || '')}" />`
              : `<textarea class="project-textarea" rows="${f.rows || 3}" data-cl-field="${f.key}">${escapeHtml(cl[f.key] || '')}</textarea>`
            }
          </div>
        `).join('')}

        <div class="project-actions">
          <span class="project-muted">Typing only</span>
          <div class="project-btn-group">
            <button type="button" class="project-btn project-btn-secondary" data-action="save-cl">Save Draft</button>
            <button type="button" class="project-btn project-btn-primary" data-action="submit-cl">Submit &amp; Analyze</button>
          </div>
        </div>

        ${fb ? `
          <div class="project-score-row">
            <span class="project-score-pill">Score: ${escapeHtml(fb.score ?? rec.ai_score ?? 0)}</span>
          </div>
          <div class="project-feedback-box">
            <strong>Summary</strong>
            <span>${escapeHtml(fb.summary || '')}</span>
            ${fb.grammar_feedback ? `<span><strong>Grammar:</strong> ${escapeHtml(fb.grammar_feedback)}</span>` : ''}
            ${fb.vocabulary_feedback ? `<span><strong>Vocabulary:</strong> ${escapeHtml(fb.vocabulary_feedback)}</span>` : ''}
            ${fb.tone_feedback ? `<span><strong>Tone:</strong> ${escapeHtml(fb.tone_feedback)}</span>` : ''}
            ${Array.isArray(fb.consistency_issues) && fb.consistency_issues.length ? `<span><strong>Consistency Check:</strong> ${escapeHtml(fb.consistency_issues.join(' | '))}</span>` : ''}
          </div>
        ` : ''}
        ${rec.tutor_notes ? `<div class="project-feedback-box"><strong>Tutor Notes</strong><span>${escapeHtml(rec.tutor_notes)}</span></div>` : ''}
      </div>
    </div>
  `;
}

function renderInterviewTab(stage) {
  const rec = getStepRecord('interview_prep');
  const answers = getInterviewData();
  const cv = getCvData();
  const passionText = String(getStepRecord('passion_5w1h').content_json?.text || '');

  stage.innerHTML = `
    <div class="project-card">
      <div class="project-card-head">
        <h2 class="project-card-title">Interview Practice</h2>
        <span class="project-status-badge" data-status="${escapeHtml(rec.status)}">${escapeHtml(rec.status)}</span>
      </div>
      <div class="project-card-body">
        <details class="project-details">
          <summary>My Documents Reference (Passion &amp; CV)</summary>
          <div class="project-details-body">
            <strong>Target Role:</strong> ${escapeHtml(cv.personal.targetRole || '-')}<br>
            <strong>Skills:</strong> ${escapeHtml(cv.skills || '-')}<br>
            <strong>Passion Excerpt:</strong> ${escapeHtml(passionText.slice(0, 260) || '-')}
          </div>
        </details>

        <details class="project-details">
          <summary>Optional Occupation Vocabulary Reference</summary>
          <div class="project-details-body">
            <div class="project-vocab-grid">
              ${OCCUPATION_VOCAB_REF.map(([en, id]) => `
                <div class="project-vocab-item"><strong>${escapeHtml(en)}</strong> — ${escapeHtml(id)}</div>
              `).join('')}
            </div>
          </div>
        </details>

        <div class="project-q-list">
          ${INTERVIEW_QUESTIONS.map((q, idx) => {
            const ans = answers[idx] || {};
            const isRec = _recordingIndex === idx;
            return `
              <div class="project-q-card">
                <div class="project-q-header">
                  <span class="project-q-num">${idx + 1}</span>
                  <div class="project-q-text">${escapeHtml(q)}</div>
                </div>
                <textarea class="project-textarea" rows="3" data-int-idx="${idx}" placeholder="Draft your answer or record audio below...">${escapeHtml(ans.text || '')}</textarea>
                <div class="project-btn-group">
                  <button type="button" class="project-btn project-btn-sm project-btn-record ${isRec ? 'is-recording' : ''}" data-action="int-record" data-idx="${idx}">
                    ${isRec ? 'Stop & Analyze' : 'Record Answer'}
                  </button>
                  <button type="button" class="project-btn project-btn-sm project-btn-primary" data-action="int-eval-text" data-idx="${idx}">Analyze Text</button>
                  <button type="button" class="project-btn project-btn-sm project-btn-secondary" data-action="int-save" data-idx="${idx}">Save</button>
                </div>
                ${ans.score !== undefined ? `
                  <div class="project-feedback-box">
                    <strong>Score: ${escapeHtml(ans.score)}</strong>
                    ${ans.consistency_note ? `<span><strong>Alignment:</strong> ${escapeHtml(ans.consistency_note)}</span>` : ''}
                    ${ans.summary ? `<span>${escapeHtml(ans.summary)}</span>` : ''}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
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
    const path = el.getAttribute('data-cv-field');
    if (path.startsWith('personal.')) {
      cv.personal[path.split('.')[1]] = el.value;
    } else {
      cv[path] = el.value;
    }
  });
  document.querySelectorAll('[data-cv-list]').forEach(el => {
    const listKey = el.getAttribute('data-cv-list');
    const idx = Number(el.getAttribute('data-idx'));
    const key = el.getAttribute('data-key');
    if (Array.isArray(cv[listKey]) && cv[listKey][idx]) {
      cv[listKey][idx][key] = el.value;
    }
  });
  return cv;
}

function collectCoverLetterFromDom() {
  const cl = getCoverLetterData();
  document.querySelectorAll('[data-cl-field]').forEach(el => {
    cl[el.getAttribute('data-cl-field')] = el.value;
  });
  return cl;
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
    try {
      _mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 });
    } catch (_) {
      _mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    }
    _mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) _audioChunks.push(ev.data);
    };
    _mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(_audioChunks, { type: _mediaRecorder?.mimeType || mimeType || 'audio/webm' });
      _recordingIndex = null;
      _mediaRecorder = null;
      renderActiveTab();
      await analyzeInterviewAnswer(idx, { blob });
    };
    _mediaRecorder.start();
    renderActiveTab();
    showToast('Recording started. Click Stop & Analyze when done.');
  } catch (err) {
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
    showToast('Please type or record an answer first.', 'error');
    return;
  }

  showToast('Analyzing interview answer...');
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
    answers[idx] = {
      text: textVal,
      score: res.score ?? 0,
      consistency_note: res.consistency_note || '',
      summary: res.data?.feedback?.summary || ''
    };
    await persistStep('interview_prep', { answers }, { status: 'SUBMITTED', submitted: true, ai_score: res.score ?? null });
    renderActiveTab();
    showToast('Interview feedback ready!', 'success');
  } catch (err) {
    showToast(err?.message || 'Analysis failed. Draft is safe.', 'error');
  }
}

// ─── Event Delegation ───────────────────────────────────────────────────────

function bindEvents() {
  document.getElementById('btn-project-back')?.addEventListener('click', () => {
    window.location.href = lobbyUrl();
  });

  document.getElementById('project-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.project-tab');
    if (!btn) return;
    activeStep = btn.getAttribute('data-step') || 'passion_5w1h';
    cvPreviewMode = false;
    renderActiveTab();
  });

  const stage = document.getElementById('project-stage');
  if (!stage) return;

  stage.addEventListener('input', (e) => {
    if (e.target.id === 'passion-text') {
      const wc = document.getElementById('passion-word-count');
      if (wc) wc.textContent = `${countWords(e.target.value)} words`;
    }
  });

  stage.addEventListener('change', (e) => {
    if (e.target.id === 'cv-photo-file') {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        localCvPhotoDataUrl = String(reader.result || '');
        showToast('Photo ready for CV preview & PDF.', 'success');
      };
      reader.readAsDataURL(file);
    }
  });

  stage.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const idx = Number(btn.getAttribute('data-idx'));

    try {
      if (action === 'save-passion') {
        const text = document.getElementById('passion-text')?.value || '';
        await persistStep('passion_5w1h', { text });
        showToast('Draft saved.', 'success');
      } else if (action === 'submit-passion') {
        const text = document.getElementById('passion-text')?.value.trim() || '';
        if (countWords(text) < 10) {
          showToast('Please write at least 10 words before submitting.', 'error');
          return;
        }
        btn.disabled = true;
        await persistStep('passion_5w1h', { text }, { status: 'SUBMITTED', submitted: true });
        showToast('Analyzing Passion & Ambition...');
        const fb = await invokeProjectAi({ mode: 'project_passion_5w1h', text });
        await persistStep('passion_5w1h', { text }, { status: 'SUBMITTED', ai_score: fb.score, ai_feedback: fb });
        renderActiveTab();
        showToast('Analysis complete!', 'success');
      } else if (action === 'save-cv') {
        await persistStep('cv_maker', collectCvFromDom());
        showToast('CV draft saved.', 'success');
      } else if (action === 'analyze-cv') {
        const cv = collectCvFromDom();
        btn.disabled = true;
        await persistStep('cv_maker', cv);
        showToast('Analyzing CV...');
        const fb = await invokeProjectAi({
          mode: 'project_cv_review',
          cvContext: cv,
          passionContext: String(getStepRecord('passion_5w1h').content_json?.text || '')
        });
        await persistStep('cv_maker', cv, { status: 'SUBMITTED', submitted: true, ai_score: fb.score, ai_feedback: fb });
        renderActiveTab();
        showToast('CV analysis complete!', 'success');
      } else if (action === 'toggle-cv-preview') {
        if (!cvPreviewMode) await persistStep('cv_maker', collectCvFromDom());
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
          'cv-add-edu': ['education', { school: '', degree: '', years: '' }],
          'cv-add-exp': ['experience', { company: '', role: '', duration: '', duties: '' }],
          'cv-add-trn': ['training', { year: '', title: '' }],
          'cv-add-ref': ['references', { name: '', role: '', phone: '', email: '' }]
        };
        const [listKey, rowObj] = defaults[action];
        cv[listKey].push(rowObj);
        stepCache.set('cv_maker', { ...getStepRecord('cv_maker'), content_json: cv });
        renderActiveTab();
      } else if (action === 'cv-del-edu' || action === 'cv-del-exp' || action === 'cv-del-trn' || action === 'cv-del-ref') {
        const cv = collectCvFromDom();
        const keyMap = { 'cv-del-edu': 'education', 'cv-del-exp': 'experience', 'cv-del-trn': 'training', 'cv-del-ref': 'references' };
        const listKey = keyMap[action];
        cv[listKey].splice(idx, 1);
        stepCache.set('cv_maker', { ...getStepRecord('cv_maker'), content_json: cv });
        renderActiveTab();
      } else if (action === 'save-cl') {
        await persistStep('cover_letter', collectCoverLetterFromDom());
        showToast('Cover letter draft saved.', 'success');
      } else if (action === 'submit-cl') {
        const cl = collectCoverLetterFromDom();
        btn.disabled = true;
        await persistStep('cover_letter', cl, { status: 'SUBMITTED', submitted: true });
        showToast('Analyzing cover letter...');
        const fb = await invokeProjectAi({
          mode: 'project_cover_letter',
          coverLetter: cl,
          cvContext: getCvData(),
          passionContext: String(getStepRecord('passion_5w1h').content_json?.text || '')
        });
        await persistStep('cover_letter', cl, { status: 'SUBMITTED', ai_score: fb.score, ai_feedback: fb });
        renderActiveTab();
        showToast('Analysis complete!', 'success');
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

async function init() {
  const nameChip = document.getElementById('project-student-name');
  if (nameChip) nameChip.textContent = session.student_name || 'Student';
  bindEvents();
  await loadAllSteps();
  renderActiveTab();
}

init();
