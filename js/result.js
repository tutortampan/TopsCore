/**
 * TopsCore — Test Result Viewer Module
 * v5.3.3 — 10 Feature Upgrades: Score Ring, Student Name, Motivation Msg,
 *           Rank in Batch, Attempt Counter, Improvement Delta, BG Particles,
 *           Time Taken, Tutor Note Card, Staggered Entrance Animations
 */

import { hydrateAvatarFaceFocus, hydrateAvatarCrown, clearAvatarCrownAnchor } from './utils/avatar-engine.js?v=20261230_v726';
import {
  fetchAttemptResult,
  fetchAttemptAnswers,
  fetchAllStudentAttempts,
  fetchTestsForStudentLevel,
  fetchActiveTestSession,
  fetchStudentClasses,
  fetchClassTestSettings,
  submitTest,
  TOPSCORE_COLORS,
  GRADE_PALETTE,
  getGradeColor,
  getGradeTheme,
  cleanStudentName,
  renderSmartStudentName,
  formatAcademicTier,
  isCampContext
} from './api.js?v=20261230_v726';
import { isExam, getGradeColorByScore, calculateGrade, applyRemedialPenalty, getAchievementStatus as getCoreAchievementStatus, formatTestDisplay, validateDescriptionSentence, resolveTestCapabilities, evaluateMonologueAttempt } from './grading.js?v=20261230_v726';
import { getStudentSession, getAdminSession } from './session.js?v=20261230_v726';
import { showToast, getGrade, showLoading, hideLoading, escapeHtml, applyInstitutionTheme } from './app.js?v=20261230_v726';
import { getSupabase } from './supabase.js?v=20261230_v726';
import { getSvgIcon } from './svg-icons.js?v=20261230_v726';
import { formatProvinceName, formatCityDistrict, formatDistrictName, formatVillageName } from './indonesia-regions.js?v=20261230_v726';

const urlParams = new URLSearchParams(window.location.search);
const isAdminParam = urlParams.get('admin') === '1' || urlParams.get('is_admin') === 'true' || urlParams.get('from') === 'admin' || urlParams.get('mode') === 'tutor';

let session = getStudentSession();
const _explicitUrlInst = String(urlParams.get('inst') || '').trim().toUpperCase();
if (isAdminParam && (_explicitUrlInst === 'CEC' || _explicitUrlInst === 'TOP')) {
  applyInstitutionTheme(_explicitUrlInst);
} else if (session?.institution_name) {
  applyInstitutionTheme(session.institution_name);
}
if (!session) {
  const admin = getAdminSession();
  if (admin || isAdminParam) {
    session = { student_name: 'Student' };
  } else {
    const _fallbackInst = String(urlParams.get('inst') || localStorage.getItem('topscore_locked_institution') || '').trim().toUpperCase();
    window.location.replace(_fallbackInst === 'TOP' ? 'top-gate.html' : 'cec-gate.html');
    throw new Error('Not authenticated');
  }
}

const _earlyInst = String(session?.institution_name || urlParams.get('inst') || '').trim().toUpperCase();
const _earlyScopedLobby = (_earlyInst === 'CEC' || _earlyInst === 'TOP') ? `lobby.html?inst=${_earlyInst}` : 'lobby.html';

// Route mobile Back button cleanly from Result Page to Student Lobby
if (!isAdminParam && typeof window !== 'undefined' && window.history?.pushState) {
  window.history.pushState({ resultGuard: true }, '', window.location.href);
  window.addEventListener('popstate', () => {
    window.location.replace(_earlyScopedLobby);
  });
}

// V1: support ?attempt_id= URL param (from dashboard "View Result" button)
let attemptId = urlParams.get('attempt_id') || sessionStorage.getItem('topscore_attempt_id');
if (attemptId === 'undefined' || attemptId === 'null') attemptId = null;
const _isProjectResult = Boolean(urlParams.get('project') && urlParams.get('step'));
if (!attemptId && !_isProjectResult) {
  window.location.href = _earlyScopedLobby;
}

// ─── Universal Netlify Badge & External Floating Injections Purge ───
function purgeExternalBadges() {
  try {
    const netlifyEls = document.querySelectorAll('a[href*="netlify.com"], netlify-drawer, [data-netlify-badge], .netlify-badge, #netlify-badge');
    netlifyEls.forEach(el => {
      const container = el.closest('div') || el;
      container.remove();
    });
  } catch (_) {}
}
purgeExternalBadges();
setTimeout(purgeExternalBadges, 2000);

    // escapeHtml / escHtml imported canonically

    function getEvalCategory(a) {
      if (!a) return 'incorrect';
      const res = (a.evaluation_result || '').toLowerCase();
      const score = Number(a.score ?? 0);
      if (res === 'correct' || (!res && (a.is_correct === true || score >= 1))) {
        return 'correct';
      }
      if (res === 'minor_spelling_error' || res === 'minor_word_form_error' || res === 'partial' || (!res && score > 0 && score < 1)) {
        return 'minor_spelling_error';
      }
      return 'incorrect';
    }


    // Humanize raw test_type values from DB
    function humanizeType(raw) {
      if (!raw) return '';
      const map = {
        VOCABULARY: 'Vocabulary',
        GRAMMAR: 'Grammar',
        SPEAKING: 'Speaking',
        LISTENING: 'Listening',
        READING: 'Reading',
        WRITING: 'Writing',
        TEST: 'Exam',
        EXAM: 'Exam',
        PRETEST: 'Pretest',
        DRILL: 'Drill',
        TASK: 'Task',
        QUIZ: 'Quiz',
        WORD_DRILL: 'Word Drill',
        PHRASE_DRILL: 'Phrase Drill',
        WORD_TASK: 'Word Drill',
        PHRASE_TASK: 'Phrase Drill',
        VOCAB_QUIZ: 'Word Drill',
        PHRASE_QUIZ: 'Phrase Drill',
        VOCAB_TEST: 'Vocab Exam',
        VOCAB_EXAM: 'Vocab Exam',
        WORDS_TEST: 'Word Exam',
        WORDS_EXAM: 'Word Exam',
        PHRASES_TEST: 'Phrase Exam',
        PHRASES_EXAM: 'Phrase Exam',
      };
      return map[raw.toUpperCase()] || raw.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    }

    // Remove leading "N. " numbering from titles (e.g. "1. Building Your..." → "Building Your...")
    function cleanTitle(t) {
      if (!t) return '';
      return String(t).replace(/^\d+\.\s*/, '').trim();
    }

    // ═══════════════════════════════════════════════════════════
    // FEATURE 1: Grade-specific background particle field
    // ═══════════════════════════════════════════════════════════
    function launchBgParticles(grade) {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const canvas = document.getElementById('bg-particle-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      // Color palette per grade (2×2 Institutional SSOT resolved for Canvas fillStyle)
      const rootStyles = getComputedStyle(document.documentElement);
      const cssVar = (name, fallback) => rootStyles.getPropertyValue(name).trim() || fallback;
      const starColor = cssVar('--grade-star', TOPSCORE_COLORS.STAR);
      const aColor = cssVar('--grade-a', TOPSCORE_COLORS.A);
      const bColor = cssVar('--grade-b', TOPSCORE_COLORS.B);
      const cColor = cssVar('--grade-c', TOPSCORE_COLORS.C);
      const dColor = cssVar('--grade-d', TOPSCORE_COLORS.D);
      const eColor = cssVar('--grade-e', TOPSCORE_COLORS.E);
      const palettes = {
        '★': [starColor, aColor, bColor, starColor],
        S: [starColor, aColor, bColor, starColor],
        A: [aColor, aColor, starColor, bColor],
        B: [bColor, aColor, bColor, cColor],
        C: [cColor, cColor, dColor, bColor],
        D: [dColor, dColor, cColor, eColor],
        E: [eColor, eColor, dColor, eColor],
        F: [eColor, eColor, dColor, eColor],
        REMEDIAL: [cColor, cColor, dColor, bColor],
      };
      const colors = palettes[grade] || palettes.B;

      const particles = Array.from({ length: 18 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 2.5 + 0.5,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        color: colors[Math.floor(Math.random() * colors.length)],
        opacity: Math.random() * 0.5 + 0.2,
      }));

      let running = true;
      let frameSkip = false;
      function draw() {
        if (!running) return;
        frameSkip = !frameSkip;
        if (!document.hidden && !frameSkip) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          particles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < 0) p.x = canvas.width;
            if (p.x > canvas.width) p.x = 0;
            if (p.y < 0) p.y = canvas.height;
            if (p.y > canvas.height) p.y = 0;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = p.opacity;
            ctx.fill();
          });
          ctx.globalAlpha = 1;
        }
        requestAnimationFrame(draw);
      }
      draw();
      // Clean up on navigate
      window.addEventListener('beforeunload', () => { running = false; });
    }

    // ═══════════════════════════════════════════════════════════
    // FEATURE 4: Achievement Status (Dynamic 5-Color SSOT)
    // Red (E) = LESS | Orange (D) = ENOUGH | Yellow (C) = GOOD (Passing Standard)
    // Lime (B) = VERY GOOD | Green (A) = EXCELLENT | 100% (★) = PERFECT
    // ═══════════════════════════════════════════════════════════
    function getAchievementStatus(grade, pct = null, passThreshold = 60) {
      return getCoreAchievementStatus(grade, pct, true, { passThreshold });
    }

    // Victory Confetti Engine for Star (⭐) / 100%
    function launchConfetti() {
      const canvas = document.getElementById('confetti-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      const colors = [TOPSCORE_COLORS.C, TOPSCORE_COLORS.D, TOPSCORE_COLORS.B, 'var(--quad-c)', TOPSCORE_COLORS.A, TOPSCORE_COLORS.STAR, '#cccccc'];
      const particles = [];
      const count = 75;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: canvas.width / 2 + (Math.random() - 0.5) * 200,
          y: canvas.height * 0.35,
          vx: (Math.random() - 0.5) * 12,
          vy: (Math.random() - 1.2) * 10 - 3,
          size: Math.random() * 8 + 4,
          color: colors[Math.floor(Math.random() * colors.length)],
          rotation: Math.random() * 360,
          vRot: (Math.random() - 0.5) * 10,
          opacity: 1
        });
      }

      let start = performance.now();
      function animate(t) {
        const elapsed = t - start;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = false;
        particles.forEach(p => {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.28; // gravity
          p.rotation += p.vRot;
          if (elapsed > 1800) {
            p.opacity -= 0.02;
          }
          if (p.opacity > 0 && p.y < canvas.height + 50) {
            alive = true;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate((p.rotation * Math.PI) / 180);
            ctx.globalAlpha = Math.max(0, p.opacity);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
            ctx.restore();
          }
        });
        if (alive && elapsed < 4000) {
          requestAnimationFrame(animate);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
      requestAnimationFrame(animate);
    }

    // ─── Universal Lightbox Modal for Photo Review (Ide A) ───
    window.previewPhotoInModal = (photoUrl) => {
      let lightbox = document.getElementById('photo-lightbox-modal');
      if (!lightbox) {
        lightbox = document.createElement('div');
        lightbox.id = 'photo-lightbox-modal';
        lightbox.style.cssText = 'position:fixed; inset:0; background:rgba(2,6,23,0.92); -webkit-backdrop-filter: none; backdrop-filter: none; z-index:100000; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px; box-sizing:border-box; animation:modal-pop-in 0.2s ease forwards;';
        lightbox.innerHTML = `
          <div style="position:relative; max-width:92vw; max-height:86vh; display:flex; flex-direction:column; align-items:center;">
            <img id="photo-lightbox-img" src="" alt="Enlarged Photo Review" style="max-width:100%; max-height:76vh; border-radius:10px; border:1.5px solid rgba(255,255,255,0.25); box-shadow:0 10px 40px rgba(0,0,0,0.85); object-fit:contain;" />
            <button type="button" id="photo-lightbox-close" style="margin-top:10px; background:rgba(255,255,255,0.12); border:1px solid rgba(255,255,255,0.3); border-radius:10px; color:#cccccc; font-size:14px; font-weight:var(--fw-strong); padding:8px 20px; cursor:pointer;">CLOSE PREVIEW</button>
          </div>
        `;
        document.body.appendChild(lightbox);
        lightbox.addEventListener('click', (e) => {
          if (e.target === lightbox || e.target.id === 'photo-lightbox-close') {
            lightbox.style.display = 'none';
          }
        });
      }
      const img = document.getElementById('photo-lightbox-img');
      if (img) img.src = photoUrl;
      lightbox.style.display = 'flex';
    };

    let currentFilterCallback = null;

    // ─── Answer Breakdown Renderer with Filter Tabs & Description Review Cards (Ide A) ───
    function renderAnswers(answers, asmData = null, activeFilter = 'all') {
      const container = document.getElementById('answers-list-container');
      if (!container) return;
      container.innerHTML = '';

      if (!Array.isArray(answers) || answers.length === 0) {
        container.innerHTML = `
          <div style="text-align:center; padding:2rem 1rem; color:#94a3b8; font-size:12px;">
            No question responses recorded for this attempt.
          </div>
        `;
        return;
      }

      // Exclude Warm-Up & Bonus Round items from Result Breakdown (they are ungraded items)
      answers = answers.filter(a => {
        const snap = typeof a?.question_snapshot === 'string'
          ? (() => { try { return JSON.parse(a.question_snapshot); } catch(_) { return {}; } })()
          : (a?.question_snapshot || {});
        const dyn = String(snap?.dynamic_type || '').toLowerCase();
        return !(snap?.is_bonus_round || a?.is_bonus_round || ['bonus_round', 'live_time', 'live_day', 'live_date'].includes(dyn));
      });

      window._allAttemptAnswers = answers;
      if (asmData) window._currentAsmData = asmData;
      const effectiveAsmData = asmData || window._currentAsmData;

      // Check if this is a Dialogue attempt (keep P2P_CONVERSATION as legacy DB fallback)
      const _bdTest = effectiveAsmData?.tests || {};
      const isDialogue = answers.some(a => a.question_type_snapshot === 'DIALOGUE' || a.question_type_snapshot === 'P2P_CONVERSATION')
        || String(_bdTest.answer_type || _bdTest.payload?.answer_type || _bdTest.test_subtype || _bdTest.test_type || '').toLowerCase() === 'dialogue';
      if (isDialogue) {
        const firstAns = answers.find(a => a.question_type_snapshot === 'DIALOGUE' || a.question_type_snapshot === 'P2P_CONVERSATION') || answers[0];
        let evalData = null;
        try {
          evalData = typeof firstAns.accepted_answers_snapshot === 'string'
            ? JSON.parse(firstAns.accepted_answers_snapshot)
            : firstAns.accepted_answers_snapshot;
        } catch (_) {}

        let turns = [];
        try {
          turns = typeof firstAns.student_answer === 'string'
            ? JSON.parse(firstAns.student_answer)
            : firstAns.student_answer;
        } catch (_) {}

        const pillars = evalData?.pillars || {};
        const rubric = evalData?.rubric || {};
        const to25 = (pObj, legacyObj, fallbackVal) => {
          if (typeof pObj?.points === 'number') return Math.max(0, Math.min(25, Math.round(pObj.points)));
          const raw = pObj?.score ?? legacyObj?.score ?? fallbackVal;
          if (raw == null) return 0;
          const n = Number(raw);
          return n <= 25 ? Math.max(0, Math.round(n)) : Math.max(0, Math.min(25, Math.round(n / 4)));
        };
        const pillarCards = [
          { name: 'Fluency & Coherence', pts: to25(pillars.fluency_coherence, pillars.fluency, rubric.fluency_coherence) },
          { name: 'Grammar', pts: to25(pillars.grammar, null, rubric.grammar) },
          { name: 'Vocabulary', pts: to25(pillars.vocabulary, null, rubric.vocabulary) },
          { name: 'Pronunciation', pts: to25(pillars.pronunciation, null, rubric.pronunciation) }
        ];

        container.innerHTML = `
          <div style="display:flex; flex-direction:column; gap:10px; padding:10px 0;">
            <div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:8px;">
              ${pillarCards.map(p => `
                <div style="background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:10px; padding:8px 6px; text-align:center;">
                  <div style="font-size:12px; color:#94a3b8; font-weight:var(--fw-strong); text-transform:uppercase;">${p.name}</div>
                  <div style="font-size:16px; font-weight:var(--fw-strong); color:var(--primary-tactical); margin-top:2px;">${p.pts} / 25</div>
                </div>
              `).join('')}
            </div>
            ${(evalData?.summary || evalData?.feedback) ? `
              <div style="padding:10px 10px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:10px; font-size:12px; color:var(--clr-text-1); line-height:1.5;">
                <strong style="color:var(--primary-tactical);">Speech Evaluation Feedback:</strong> ${escapeHtml(evalData.summary || evalData.feedback)}
              </div>
            ` : ''}
            ${Array.isArray(evalData?.question_breakdown) && evalData.question_breakdown.length > 0 ? `
              <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-1); margin-top:4px;">Question Breakdown (${evalData.answered_questions_count ?? evalData.question_breakdown.filter(q => q.turns > 0 || q.spokenSec > 0 || q.audioCaptured).length}/${evalData.question_breakdown.length}):</div>
              <div style="display:flex; flex-direction:column; gap:6px; max-height:240px; overflow-y:auto;">
                ${evalData.question_breakdown.map(q => `
                  <div style="padding:8px 10px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:10px; font-size:12px; color:var(--clr-text-2); border-left:3px solid ${(q.turns > 0 || q.audioCaptured) ? 'var(--grade-a)' : 'var(--grade-e)'};">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                      <span style="font-weight:var(--fw-strong); color:var(--clr-text-1);">${q.questionNumber}. ${escapeHtml(q.questionText || `Question ${q.questionNumber}`)}</span>
                      <span style="font-weight:var(--fw-strong); color:var(--primary-tactical); white-space:nowrap;">${Number(q.spokenSec || 0)}s &bull; ${Number(q.turns || 0)} turns</span>
                    </div>
                    ${q.transcript ? `<div style="margin-top:4px; color:var(--clr-text-2);">"${escapeHtml(q.transcript)}"</div>` : ''}
                  </div>
                `).join('')}
              </div>
            ` : ''}
            ${Array.isArray(turns) && turns.length > 0 ? `
              <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-1); margin-top:4px;">Recorded Speaking Turns (${turns.length}):</div>
              <div style="display:flex; flex-direction:column; gap:6px; max-height:220px; overflow-y:auto;">
                ${turns.map((t, idx) => `
                  <div style="padding:8px 10px; background:var(--clr-surface-2); border-radius:10px; font-size:12px; color:var(--clr-text-2); border-left:3px solid var(--primary-tactical);">
                    <span style="font-weight:var(--fw-strong); color:var(--clr-text-1);">Turn ${idx + 1}:</span> "${escapeHtml(t)}"
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;
        return;
      }

      // Check if this is a Storytelling Monologue attempt
      const isMonologueTest = answers.some(a => {
        const snap = typeof a.question_snapshot === 'string'
          ? (() => { try { return JSON.parse(a.question_snapshot); } catch { return {}; } })()
          : (a.question_snapshot || {});
        return snap.answer_type === 'monologue' || String(a.question_type_snapshot || '').toLowerCase() === 'monologue' || snap.module === 'monologue';
      });
      if (isMonologueTest) {
        let holistic = null;
        for (const a of answers) {
          try {
            let parsed = a.accepted_answers_snapshot;
            if (typeof parsed === 'string') parsed = JSON.parse(parsed);
            if (typeof parsed === 'string') parsed = JSON.parse(parsed);
            if (parsed && parsed.monologue_holistic) {
              holistic = parsed.monologue_holistic;
              break;
            }
          } catch (_) {}
        }
        // Single-source AI evaluation: do not synthesize local heuristic scores on the Result page.

        const pillars = holistic?.pillars || {};
        const fallbackPct = Math.round(Number(effectiveAsmData?.percentage || 0));
        const isFourPillarHolistic = Boolean(pillars.fluency_coherence || pillars.pronunciation || holistic?.rubric_standard === 'international_4pillar_25x4');
        const resolvePillarPts = (pObj, fallbackObj, maxPts) => {
          const obj = pObj || fallbackObj;
          if (obj && obj.points != null) return Number(obj.points);
          const pct = obj?.score != null ? Number(obj.score) : fallbackPct;
          return Math.round((Math.max(0, Math.min(100, pct)) / 100) * maxPts);
        };
        const pillarCards = isFourPillarHolistic
          ? [
              { name: 'Fluency & Coherence', points: resolvePillarPts(pillars.fluency_coherence, pillars.fluency_pronunciation || pillars.comprehension, 25), maxPoints: 25 },
              { name: 'Grammar', points: resolvePillarPts(pillars.grammar, null, 25), maxPoints: 25 },
              { name: 'Vocabulary', points: resolvePillarPts(pillars.vocabulary, null, 25), maxPoints: 25 },
              { name: 'Pronunciation', points: resolvePillarPts(pillars.pronunciation, pillars.fluency_pronunciation || pillars.fluency, 25), maxPoints: 25 }
            ]
          : [
              { name: 'Comprehension', points: resolvePillarPts(pillars.comprehension, pillars.relevance, 40), maxPoints: pillars.comprehension?.max_points ?? 40 },
              { name: 'Grammar', points: resolvePillarPts(pillars.grammar, null, 20), maxPoints: pillars.grammar?.max_points ?? 20 },
              { name: 'Vocabulary', points: resolvePillarPts(pillars.vocabulary, null, 20), maxPoints: pillars.vocabulary?.max_points ?? 20 },
              { name: 'Fluency', points: resolvePillarPts(pillars.fluency_pronunciation, pillars.fluency || pillars.narrative, 10), maxPoints: pillars.fluency_pronunciation?.max_points ?? 10 },
              { name: 'Completeness', points: resolvePillarPts(pillars.task, null, 10), maxPoints: pillars.task?.max_points ?? 10 }
            ];

        const sortedMonoAnswers = [...answers].sort((a, b) => {
          const sa = typeof a.question_snapshot === 'string' ? (() => { try { return JSON.parse(a.question_snapshot); } catch { return {}; } })() : (a.question_snapshot || {});
          const sb = typeof b.question_snapshot === 'string' ? (() => { try { return JSON.parse(b.question_snapshot); } catch { return {}; } })() : (b.question_snapshot || {});
          return (Number(sa.display_order) || 999) - (Number(sb.display_order) || 999);
        });

        const totalEarnedPts = pillarCards.reduce((sum, p) => sum + p.points, 0);
        const totalMaxPts = pillarCards.reduce((sum, p) => sum + p.maxPoints, 0);

        container.innerHTML = `
          <div style="display:flex; flex-direction:column; gap:10px; padding:10px 0;">
            <div style="display:grid; grid-template-columns:${isFourPillarHolistic ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(110px, 1fr))'}; gap:10px;">
              ${pillarCards.map(p => `
                <div style="background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:10px; padding:10px; text-align:center;">
                  <div style="font-size:12px; color:#94a3b8; font-weight:var(--fw-strong); text-transform:uppercase;">${p.name}</div>
                  <div style="font-size:16px; font-weight:var(--fw-strong); color:var(--grade-d, #f47c2d); margin-top:2px; font-variant-numeric:tabular-nums;">${p.points} <span style="font-size:12px; font-weight:var(--fw-strong); color:#94a3b8;">/ ${p.maxPoints} PTS</span></div>
                </div>
              `).join('')}
            </div>
            ${holistic?.feedback ? `
              <div style="padding:10px; background:rgba(var(--grade-d-rgb, 244, 124, 45), 0.10); border:1px solid rgba(var(--grade-d-rgb, 244, 124, 45), 0.35); border-radius:10px; font-size:12px; color:var(--clr-text-1); line-height:1.5;">
                <strong style="color:var(--grade-d);">Storytelling Analysis (${totalEarnedPts}/${totalMaxPts} PTS):</strong> ${escapeHtml(holistic.feedback)}
                <div style="margin-top:6px; display:flex; flex-direction:column; gap:4px; color:var(--clr-text-2);">
                  ${isFourPillarHolistic ? `
                    ${pillars.fluency_coherence?.feedback ? `<div>• <strong>Fluency &amp; Coherence:</strong> ${escapeHtml(pillars.fluency_coherence.feedback)}</div>` : ''}
                    ${pillars.grammar?.feedback ? `<div>• <strong>Grammar:</strong> ${escapeHtml(pillars.grammar.feedback)}</div>` : ''}
                    ${pillars.vocabulary?.feedback ? `<div>• <strong>Vocabulary:</strong> ${escapeHtml(pillars.vocabulary.feedback)}</div>` : ''}
                    ${pillars.pronunciation?.feedback ? `<div>• <strong>Pronunciation:</strong> ${escapeHtml(pillars.pronunciation.feedback)}</div>` : ''}
                  ` : `
                    ${(pillars.comprehension?.feedback || pillars.relevance?.feedback) ? `<div>• <strong>Comprehension:</strong> ${escapeHtml(pillars.comprehension?.feedback || pillars.relevance?.feedback)}</div>` : ''}
                    ${pillars.grammar?.feedback ? `<div>• <strong>Grammar:</strong> ${escapeHtml(pillars.grammar.feedback)}</div>` : ''}
                    ${pillars.vocabulary?.feedback ? `<div>• <strong>Vocabulary:</strong> ${escapeHtml(pillars.vocabulary.feedback)}</div>` : ''}
                    ${(pillars.fluency_pronunciation?.feedback || pillars.fluency?.feedback || pillars.narrative?.feedback) ? `<div>• <strong>Fluency:</strong> ${escapeHtml(pillars.fluency_pronunciation?.feedback || pillars.fluency?.feedback || pillars.narrative?.feedback)}</div>` : ''}
                    ${pillars.task?.feedback ? `<div>• <strong>Completeness:</strong> ${escapeHtml(pillars.task.feedback)}</div>` : ''}
                  `}
                </div>
              </div>
            ` : ''}
            <div style="display:flex; flex-direction:column; gap:8px; max-height:360px; overflow-y:auto;">
              ${sortedMonoAnswers.map((a, idx) => {
                const snap = typeof a.question_snapshot === 'string'
                  ? (() => { try { return JSON.parse(a.question_snapshot); } catch { return {}; } })()
                  : (a.question_snapshot || {});
                let qEval = null;
                try {
                  const parsed = typeof a.accepted_answers_snapshot === 'string'
                    ? JSON.parse(a.accepted_answers_snapshot)
                    : a.accepted_answers_snapshot;
                  qEval = parsed?.monologue_question_eval || null;
                } catch (_) {}
                const qText = snap.question_text || snap.questionText || `Step ${idx + 1}`;
                const sAns = (a.student_answer || '').trim();
                const qPct = qEval?.percentage ?? Math.round(Number(a.score || 0) * 100);
                const badgeColor = qPct >= 75 ? 'var(--grade-a)' : (qPct >= 50 ? 'var(--grade-c)' : 'var(--grade-e)');
                return `
                  <div style="padding:10px; background:var(--clr-surface-2); border:1px solid var(--clr-border); border-left:3px solid ${badgeColor}; border-radius:10px; display:flex; flex-direction:column; gap:4px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--clr-text-1);">${idx + 1}. ${escapeHtml(qText)}</span>
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:${badgeColor}; white-space:nowrap;">${qPct}%</span>
                    </div>
                    <div style="font-size:12px; color:var(--clr-text-2);">
                      ${sAns ? `"${escapeHtml(sAns)}"` : '<span style="color:var(--clr-text-3);">No response recorded</span>'}
                    </div>
                    ${qEval?.feedback ? `<div style="font-size:12px; color:var(--clr-text-3);">${escapeHtml(qEval.feedback)}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
        return;
      }

      // Check if this attempt belongs to a Description test
      const isDescriptionTest = answers.some(a => {
        const snap = typeof a.question_snapshot === 'string'
          ? (() => { try { return JSON.parse(a.question_snapshot); } catch { return {}; } })()
          : (a.question_snapshot || {});
        return a.question_type_snapshot === 'Description' || snap.answer_type === 'description' || snap.module === 'description';
      }) || Boolean(effectiveAsmData?.title && (effectiveAsmData.title.includes('Tell Me What You See') || effectiveAsmData.title.includes('Basic English')));

      // Calculate category counts
      const totalCount = answers.length;
      const correctCount = answers.filter(a => getEvalCategory(a) === 'correct').length;
      const partialCount = answers.filter(a => getEvalCategory(a) === 'minor_spelling_error').length;
      const wrongCount = answers.filter(a => getEvalCategory(a) === 'incorrect').length;

      // Filter answers
      let filteredAnswers = answers;
      if (activeFilter === 'correct') {
        filteredAnswers = answers.filter(a => getEvalCategory(a) === 'correct');
      } else if (activeFilter === 'partial') {
        filteredAnswers = answers.filter(a => getEvalCategory(a) === 'minor_spelling_error');
      } else if (activeFilter === 'incorrect') {
        filteredAnswers = answers.filter(a => getEvalCategory(a) === 'incorrect');
      }

      // Build Top Filter Tabs Bar
      const filterBarHtml = `
        <div class="ans-filter-bar">
          <button type="button" class="ans-filter-btn ${activeFilter === 'all' ? 'active' : ''}" data-filter="all">ALL (${totalCount})</button>
          <button type="button" class="ans-filter-btn ${activeFilter === 'correct' ? 'active' : ''}" data-filter="correct" style="color:${activeFilter === 'correct' ? '#cccccc' : 'var(--grade-a)'};">CORRECT (${correctCount})</button>
          ${partialCount > 0 ? `<button type="button" class="ans-filter-btn ${activeFilter === 'partial' ? 'active' : ''}" data-filter="partial" style="color:${activeFilter === 'partial' ? '#cccccc' : 'var(--grade-c)'};">PARTIAL (${partialCount})</button>` : ''}
          <button type="button" class="ans-filter-btn ${activeFilter === 'incorrect' ? 'active' : ''}" data-filter="incorrect" style="color:${activeFilter === 'incorrect' ? '#cccccc' : 'var(--grade-e)'};">INCORRECT (${wrongCount})</button>
        </div>
      `;

      let contentHtml = '';

      if (filteredAnswers.length === 0) {
        contentHtml = `
          <div style="text-align:center; padding:2rem 1rem; color:#94a3b8; font-size:12px;">
            No ${escapeHtml(activeFilter)} answers recorded.
          </div>
        `;
      } else if (isDescriptionTest) {
        // Render Description Review Cards (Ide A)
        const cardsHtml = filteredAnswers.map((a, idx) => {
          const snap = typeof a.question_snapshot === 'string'
            ? (() => { try { return JSON.parse(a.question_snapshot); } catch { return {}; } })()
            : (a.question_snapshot || {});

          const qNum = a.question_index !== undefined ? (a.question_index + 1) : (idx + 1);
          let targetDemo = 'this';
          if (snap.target_demonstrative) {
            targetDemo = String(snap.target_demonstrative).toLowerCase().trim();
          } else if (snap.correct_answer && ['this', 'that', 'these', 'those'].includes(String(snap.correct_answer).toLowerCase().trim())) {
            targetDemo = String(snap.correct_answer).toLowerCase().trim();
          } else if (qNum > 15) {
            targetDemo = 'those';
          } else if (qNum > 10) {
            targetDemo = 'these';
          } else if (qNum > 5) {
            targetDemo = 'that';
          }

          const studentAns = (a.student_answer || '').trim();
          const cat = getEvalCategory(a);
          const isCorrect = cat === 'correct';
          const isPartial = cat === 'minor_spelling_error';
          const statusColor = isCorrect ? 'var(--grade-a)' : isPartial ? 'var(--grade-c)' : 'var(--grade-e)';
          const statusBg = isCorrect ? 'rgba(var(--grade-a-rgb), 0.12)' : isPartial ? 'rgba(var(--grade-c-rgb), 0.12)' : 'rgba(var(--grade-e-rgb), 0.12)';
          const statusBorder = isCorrect ? 'rgba(var(--grade-a-rgb), 0.35)' : isPartial ? 'rgba(var(--grade-c-rgb), 0.35)' : 'rgba(var(--grade-e-rgb), 0.35)';
          const rawScore = Number(a.score ?? 0);
          const pointStr = rawScore % 1 === 0 ? String(rawScore) : rawScore.toFixed(1);

          // Retrieve captured photo from localStorage / sessionStorage / snap
          const currAttId = attemptId || urlParams.get('attempt_id') || sessionStorage.getItem('topscore_attempt_id');
          let photoUrl = null;
          try {
            photoUrl = localStorage.getItem(`topscore_photo_${currAttId}_${a.id}`) ||
              sessionStorage.getItem(`topscore_photo_${a.id}`) ||
              (a.question_id ? localStorage.getItem(`topscore_photo_${currAttId}_${a.question_id}`) : null) ||
              (a.question_id ? sessionStorage.getItem(`topscore_photo_${a.question_id}`) : null) ||
              snap.photo_url || null;
          } catch (_) {}

          // Run Grammatical Diagnostics (Ide A)
          const valRes = typeof validateDescriptionSentence === 'function'
            ? validateDescriptionSentence(studentAns, targetDemo)
            : { valid: false, error: 'Validator unavailable' };

          const isSingular = (targetDemo === 'this' || targetDemo === 'that');
          const targetFormula = isSingular
            ? `${targetDemo.toUpperCase()} IS A/AN [3 ADJECTIVES] [NOUN]`
            : `${targetDemo.toUpperCase()} ARE [3 ADJECTIVES] [NOUNS]`;

          return `
            <div class="desc-review-card" style="border:1.5px solid ${statusBorder};">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <div style="display:flex; align-items:center; gap:6px;">
                  <span style="font-weight:var(--fw-strong); font-size:12px; color:var(--clr-text-1);">Object #${qNum}</span>
                  <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--grade-star); background:rgba(var(--grade-star-rgb), 0.15); border:1px solid var(--grade-star); border-radius:10px; padding:1px 6px; letter-spacing:0.5px;">${targetDemo.toUpperCase()}</span>
                </div>
                <span style="font-size:12px; font-weight:var(--fw-strong); color:${statusColor}; background:${statusBg}; border:1px solid ${statusBorder}; border-radius:10px; padding:2px 8px;">
                  ${pointStr} PTS
                </span>
              </div>

              <div style="display:flex; gap:10px; align-items:flex-start;">
                ${photoUrl ? `
                  <div style="position:relative; width:72px; height:70px; flex-shrink:0;">
                    <img src="${escapeHtml(photoUrl)}" alt="Object #${qNum}" class="desc-photo-thumb" onclick="window.previewPhotoInModal('${escapeHtml(photoUrl)}')" title="Click to enlarge" />
                    <div style="position:absolute; bottom:3px; right:3px; background:var(--hdr-dark); border-radius:3px; padding:1px 4px; font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c); pointer-events:none;">ZOOM</div>
                  </div>
                ` : `
                  <div class="desc-photo-placeholder" style="width:72px; height:70px; flex-shrink:0; border-radius:10px; background:rgba(255,255,255,0.03); border:1px dashed rgba(255,255,255,0.15); display:flex; flex-direction:column; align-items:center; justify-content:center; color:#64748b; font-size:12px; text-align:center; padding:2px;">
                    ${getSvgIcon('camera', 16)}
                    <span style="margin-top:2px;">No Photo</span>
                  </div>
                `}

                <div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:3px;">
                  <div style="font-size:12px; color:var(--clr-text-3); font-weight:var(--fw-strong);">Spoken Sentence:</div>
                  <div style="font-size:14px; font-weight:var(--fw-strong); color:${studentAns ? 'var(--clr-text-1)' : 'var(--clr-text-3)'}; line-height:1.35; word-break:break-word;">
                    ${studentAns ? `"${escapeHtml(studentAns)}"` : 'No sentence recorded'}
                  </div>

                  ${valRes.valid ? `
                    <div style="background:rgba(var(--grade-a-rgb), 0.12); border:1px solid var(--grade-a); border-radius:10px; padding:4px 6px; font-size:12px; color:var(--clr-text-1); margin-top:2px; line-height:1.3;">
                      <span style="font-weight:var(--fw-strong); color:var(--grade-a); display:inline-flex; align-items:center; gap:4px;">${getSvgIcon('check-circle', 14)} Royal Order:</span> ${valRes.adjectives.map(adj => `<span style="color:var(--grade-b); font-weight:var(--fw-strong);">${escapeHtml(adj.word)}</span> <span style="color:var(--clr-text-3); font-size:12px;">(${escapeHtml(adj.category)})</span>`).join(' <span style="color:var(--clr-text-3);">→</span> ')}
                    </div>
                  ` : studentAns ? `
                    <div style="background:rgba(var(--grade-d-rgb, 244, 124, 45), 0.12); border:1px solid var(--grade-d); border-radius:10px; padding:4px 6px; font-size:12px; color:var(--clr-text-1); margin-top:2px; line-height:1.3;">
                      <span style="font-weight:var(--fw-strong); color:var(--grade-d);">Grammar:</span> ${escapeHtml(valRes.error)}
                    </div>
                  ` : `
                    <div style="background:var(--clr-surface-2, var(--tier-surface, #f2f2f2)); border:1px solid #cbd5e1; border-radius:10px; padding:10px; font-size:12px; color:#525252; margin-top:2px;">
                      Pattern: <span style="color:#141414; font-weight:var(--fw-strong);">${targetFormula}</span>
                    </div>
                  `}
                </div>
              </div>
            </div>
          `;
        }).join('');

        contentHtml = `<div class="desc-review-list" style="display:flex; flex-direction:column; gap:2px;">${cardsHtml}</div>`;
      } else {
        // Standard 3-Column Table
        const rowsHtml = filteredAnswers.map((a, idx) => {
          const snap = typeof a.question_snapshot === 'string'
            ? (() => { try { return JSON.parse(a.question_snapshot); } catch { return {}; } })()
            : (a.question_snapshot || {});

          const cat = getEvalCategory(a);
          const isCorrect = cat === 'correct';
          const isPartial = cat === 'minor_spelling_error';
          const fontColor = isCorrect
            ? 'var(--grade-a, #22c55e)'
            : isPartial
              ? 'var(--grade-c, #facc15)'
              : 'var(--grade-e, #ef4444)';

          const qNum = a.question_index !== undefined ? (a.question_index + 1) : (idx + 1);
          const qText = snap.question_text || snap.question || snap.indonesian || snap.english || `Question ${qNum}`;
          const studentAns = a.student_answer || '—';
          const rawScore = Number(a.score ?? 0);
          const pointStr = rawScore % 1 === 0 ? String(rawScore) : rawScore.toFixed(1);

          return `
            <tr class="answer-row" style="border-bottom: 1px solid rgba(255, 255, 255, 0.08);">
              <td class="ans-col-q" style="padding: 10px 8px; font-size: 12px; color: var(--clr-text-1); font-weight:var(--fw-strong); text-align: left; vertical-align: middle;">
                <span style="color: #94A3B8; margin-right: 4px;">${qNum}.</span> ${escapeHtml(qText)}
              </td>
              <td class="ans-col-ans" style="padding: 10px 8px; font-size: 12px; font-weight:var(--fw-strong); color: ${fontColor}; text-align: left; vertical-align: middle; word-break: break-word;">
                ${escapeHtml(studentAns)}
              </td>
              <td class="ans-col-pts" style="padding: 10px 8px; font-size: 12px; font-weight:var(--fw-strong); color: ${fontColor}; text-align: center; vertical-align: middle; white-space: nowrap;">
                ${pointStr}
              </td>
            </tr>
          `;
        }).join('');

        contentHtml = `
          <div class="answers-table-wrap" style="width: 100%; overflow-x: auto;">
            <table class="answers-table" style="width: 100%; border-collapse: collapse; text-align: left;">
              <thead>
                <tr style="border-bottom: 2px solid var(--clr-border-subtle, rgba(255, 255, 255, 0.28)); background: var(--clr-surface-3, #0f172a);">
                  <th style="padding: 8px 8px; font-size: 12px; font-weight:var(--fw-strong); color: var(--clr-text-2, #94A3B8); text-transform: uppercase; letter-spacing: 0.5px; text-align: left; width: 50%;">QUESTION</th>
                  <th style="padding: 8px 8px; font-size: 12px; font-weight:var(--fw-strong); color: var(--clr-text-2, #94A3B8); text-transform: uppercase; letter-spacing: 0.5px; text-align: left; width: 35%;">YOUR ANSWER</th>
                  <th style="padding: 8px 8px; font-size: 12px; font-weight:var(--fw-strong); color: var(--clr-text-2, #94A3B8); text-transform: uppercase; letter-spacing: 0.5px; text-align: center; width: 15%;">PTS</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        `;
      }

      container.innerHTML = filterBarHtml + contentHtml;

      // Attach filter tab click handlers
      const filterBtns = container.querySelectorAll('.ans-filter-btn');
      filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const targetF = btn.getAttribute('data-filter') || 'all';
          renderAnswers(answers, effectiveAsmData, targetF);
        });
      });
    }

    currentFilterCallback = (filterType) => {
      renderAnswers(window._allAttemptAnswers || [], window._currentAsmData || null, filterType);
    };

    function openAnswersModal(filterType = 'all') {
      const modal = document.getElementById('answers-section');
      if (modal) {
        modal.classList.remove('hidden');
      }
      if (typeof currentFilterCallback === 'function' && filterType) {
        currentFilterCallback(filterType);
      }
    }

    function closeAnswersModal() {
      const modal = document.getElementById('answers-section');
      if (modal) {
        modal.classList.add('hidden');
      }
    }

    function openBreakdownWithFilter(filterType) {
      openAnswersModal(filterType);
    }

    async function renderSmartNextAction(attempt, answers, pct) {
      const container = document.getElementById('smart-next-action-container');
      if (!container) return;

      const targetStudentId = attempt.student_id || session.student_id;
      if (!targetStudentId) return;

      try {
        const supabase = await getSupabase();
        const { data: st } = await supabase.from('students').select('id, batch_id, level_id, program_id, institution_id').eq('id', targetStudentId).maybeSingle();
        if (!st) return;

        const programId = st.program_id || session.program_id;
        const asmMetaObj = attempt.tests || attempt.Tests;
        const levelId = asmMetaObj?.level_id || st.level_id || session.level_id;
        const institutionId = st.institution_id || session.institution_id;
        const batchId = st.batch_id || session.batch_id;

        const [allAssms, allAtts, classes] = await Promise.all([
          fetchTestsForStudentLevel(programId, levelId, institutionId).catch(() => []),
          fetchAllStudentAttempts(targetStudentId).catch(() => []),
          fetchStudentClasses(programId, institutionId, levelId).catch(() => [])
        ]);

        const myClassIds = new Set((classes || []).map(c => c.id));

        const bestMap = {};
        const isForgivenByTest = {};
        const isRemedialByTest = {};
        (allAtts || []).forEach(a => {
          const aid = a.test_id;
          const p = parseFloat(a.effective_score != null ? a.effective_score : (a.percentage || 0));
          if (bestMap[aid] == null || p > bestMap[aid]) {
            bestMap[aid] = p;
          }
          if (a.is_forgiven) {
            isForgivenByTest[aid] = true;
          }
          if (a.is_remedial_unlocked || a.is_remedial) {
            isRemedialByTest[aid] = true;
          }
        });

        const asmData = attempt.tests || attempt.Tests;
        const currentClassId = asmData?.class_id;

        const published = (allAssms || []).filter(a => {
          if (a.deleted_at) return false;
          const status = (a.status || '').toUpperCase();
          if (status !== 'PUBLISHED' && status !== 'ACTIVE') return false;
          if (currentClassId) return a.class_id === currentClassId;
          return myClassIds.has(a.class_id);
        });

        published.sort((a, b) => {
          const ordA = a.display_order ?? 999;
          const ordB = b.display_order ?? 999;
          if (ordA !== ordB) return ordA - ordB;
          return (a.title || '').localeCompare(b.title || '');
        });

        const curAsm = attempt.tests || attempt.Tests;
        const curThemeCode = curAsm?.payload?.theme_code || (curAsm?.shell_code ? curAsm.shell_code.replace(/^[0-9]+/, '').charAt(0) : '');
        const curTopicCode = curAsm?.payload?.topic_code != null ? String(curAsm.payload.topic_code) : null;
        const curIsExam = isExam(curAsm);

        // Fetch dynamic test system settings for this class (target repetitions & pass threshold)
        const currentClass = (classes || []).find(c => c.id === currentClassId);
        const isVocabClass = currentClass && (
          /vocab/i.test(currentClass.name || '') ||
          (allAssms || []).some(t => t.class_id === currentClassId && (/WORDS|PHRASE/i.test(t.shell_code || '') || /words|phrases/i.test(t.payload?.category || '')))
        );
        const testSettings = currentClassId ? await fetchClassTestSettings(currentClassId).catch(() => null) : null;
        const isStoryOrDialogue = curAsm?.answer_type === 'monologue' || curAsm?.answer_type === 'dialogue' || curAsm?.payload?.answer_type === 'monologue' || curAsm?.payload?.answer_type === 'dialogue';
        const explicitTaskReps = curAsm?.payload?.task_repetitions != null ? Math.max(1, Number(curAsm.payload.task_repetitions)) : null;
        const targetReps = explicitTaskReps != null
          ? explicitTaskReps
          : (isStoryOrDialogue ? 1 : (testSettings?.taskRepetitions != null ? Math.max(1, Number(testSettings.taskRepetitions)) : (isVocabClass ? 7 : 1)));
        const minScore = Number(curAsm?.minimum_required_score) || Number(curAsm?.payload?.min_score) || Number(testSettings?.taskMinScore) || 50;

        // Determine current attempt component (words vs phrases)
        const urlSection = (urlParams.get('section') || urlParams.get('part') || '').toLowerCase();
        const getAttemptComp = (att) => {
          if (!att) return 'words';
          const raw = att?.payload?.section || att?.payload?.subtype || att?.test_section || att?.section;
          if (raw) {
            const s = String(raw).toLowerCase();
            if (s.includes('phrase') || s === 'phr') return 'phrases';
            if (s.includes('word') || s === 'wrd') return 'words';
          }
          const fr = String(att?.forgiven_reason || '');
          if (/\b(phrases?|phr)\b/i.test(fr)) return 'phrases';
          if (/\b(words?|wrd)\b/i.test(fr)) return 'words';
          const tq = Number(att?.total_questions || 0);
          const correctCount = Number(att?.correct_count || att?.score || 0);
          if (tq > 0 && tq <= 20) return 'phrases';
          if (tq > 20) return 'words';
          if (correctCount > 15) return 'words';
          if (correctCount > 0 && correctCount <= 10) return 'phrases';
          return 'words';
        };

        let currentComp = (urlSection === 'words' || urlSection === 'phrases') ? urlSection : null;
        if (!currentComp && Array.isArray(answers) && answers.length > 0) {
          const answeredRows = answers.filter(a => a.student_answer != null && a.student_answer !== '');
          const hasWordsAns = answeredRows.some(a => a.question_snapshot?.test_section === 'words');
          const hasPhrasesAns = answeredRows.some(a => a.question_snapshot?.test_section === 'phrases');
          if (hasWordsAns && !hasPhrasesAns) currentComp = 'words';
          else if (hasPhrasesAns && !hasWordsAns) currentComp = 'phrases';
        }
        if (!currentComp) currentComp = getAttemptComp(attempt);

        // Map pass counts & completion status across all published tests in this class
        const wordsBestByTest = {};
        const phrasesBestByTest = {};
        const wordsPassCountByTest = {};
        const phrasesPassCountByTest = {};
        const passCountByTest = {};
        const isPassedByTest = {};

        // Merge all student attempts including current attempt
        const combinedAtts = [...(allAtts || [])];
        if (attempt && !combinedAtts.some(a => a.id === attempt.id)) {
          combinedAtts.push(attempt);
        }

        combinedAtts.forEach(a => {
          const aid = a.test_id || a.Test_id;
          if (!aid) return;
          const st = String(a.status || '').toLowerCase();
          if (!['submitted', 'auto_submitted', 'evaluated', 'graded'].includes(st)) return;

          const p = parseFloat(a.effective_score != null ? a.effective_score : (a.percentage || 0));
          const tObj = published.find(t => t.id === aid) || (aid === curAsm?.id ? curAsm : null);
          const tMin = Number(tObj?.minimum_required_score) || Number(tObj?.payload?.min_score) || (isExam(tObj) ? 60 : minScore);
          const isPass = Boolean(a.is_forgiven || a.is_passed === true || (a.is_remedial_unlocked || a.is_remedial ? p >= 60 : p >= tMin));

          const sec = getAttemptComp(a);
          if (sec === 'phrases') {
            if (phrasesBestByTest[aid] == null || p > phrasesBestByTest[aid]) phrasesBestByTest[aid] = p;
            if (isPass) phrasesPassCountByTest[aid] = (phrasesPassCountByTest[aid] || 0) + 1;
          } else {
            if (wordsBestByTest[aid] == null || p > wordsBestByTest[aid]) wordsBestByTest[aid] = p;
            if (isPass) wordsPassCountByTest[aid] = (wordsPassCountByTest[aid] || 0) + 1;
          }
        });

        // Compute authoritative completion for all published tests
        (published || []).forEach(t => {
          const isUni = resolveTestCapabilities(t, currentClass).isUnified;
          const req = Number(t.minimum_required_score) || Number(t.payload?.min_score) || (isExam(t) ? 60 : minScore);

          if (isExam(t)) {
            if (isUni) {
              const wScore = wordsBestByTest[t.id];
              const pScore = phrasesBestByTest[t.id];
              const isRem = Boolean(isRemedialByTest[t.id]);
              const wPass = (wordsPassCountByTest[t.id] || 0) >= 1 || (wScore != null && (wScore >= req || (isRem && wScore >= 60))) || Boolean(isForgivenByTest[t.id]);
              const pPass = (phrasesPassCountByTest[t.id] || 0) >= 1 || (pScore != null && (pScore >= req || (isRem && pScore >= 60))) || Boolean(isForgivenByTest[t.id]);
              isPassedByTest[t.id] = Boolean((wPass && pPass) || isForgivenByTest[t.id]);
            } else {
              const score = bestMap[t.id];
              const isRem = Boolean(isRemedialByTest[t.id]);
              isPassedByTest[t.id] = Boolean((wordsPassCountByTest[t.id] || 0) >= 1 || (score != null && (score >= req || (isRem && score >= 60))) || isForgivenByTest[t.id]);
            }
          } else {
            if (isUni) {
              const wPasses = wordsPassCountByTest[t.id] || 0;
              const pPasses = phrasesPassCountByTest[t.id] || 0;
              passCountByTest[t.id] = Math.min(wPasses, pPasses);
              isPassedByTest[t.id] = Boolean((wPasses >= targetReps && pPasses >= targetReps) || isForgivenByTest[t.id]);
            } else {
              const passes = (combinedAtts || []).filter(at =>
                (at.test_id === t.id || at.Test_id === t.id) &&
                (at.is_forgiven || at.is_passed === true || Boolean(at.is_remedial_unlocked || at.is_remedial) || parseFloat(at.percentage || 0) >= req || parseFloat(at.effective_score || 0) >= req)
              ).length;
              passCountByTest[t.id] = passes;
              isPassedByTest[t.id] = Boolean(passes >= targetReps || isForgivenByTest[t.id]);
            }
          }
        });

        // Current drill pass count & outcome
        const currentPassCount = passCountByTest[curAsm?.id] || 0;
        const curExamReq = Number(curAsm?.minimum_required_score) || Number(curAsm?.payload?.min_score) || 60;
        const curReq = curIsExam ? curExamReq : minScore;
        const curAttScore = parseFloat(attempt.effective_score != null ? attempt.effective_score : (attempt.percentage || 0));
        const currentAttemptPassed = Boolean(attempt.is_forgiven || attempt.is_passed === true) || (curAttScore >= curReq) || (parseFloat(attempt.percentage || 0) >= curReq);

        let nextTest = null;
        let actionTag = 'GO TO NEXT TEST:';
        let nextCustomTitle = null;
        let targetUrl = null;

        const curIsUni = resolveTestCapabilities(curAsm, currentClass).isUnified;
        const examReq = Number(curAsm?.minimum_required_score) || Number(curAsm?.payload?.min_score) || 60;
        const curWordsPass = (wordsBestByTest[curAsm?.id] != null && wordsBestByTest[curAsm?.id] >= examReq) || Boolean(isForgivenByTest[curAsm?.id]);
        const curPhrasesPass = (phrasesBestByTest[curAsm?.id] != null && phrasesBestByTest[curAsm?.id] >= examReq) || Boolean(isForgivenByTest[curAsm?.id]);

        // 1. DUAL-COMPONENT INTRA-EXAM NAVIGATION GATE:
        // When completing Words Exam or Phrase Exam, if the other counterpart component is not yet passed,
        // MUST immediately direct to the remaining component ("Phrase Exam" or "Words Exam") rather than "Completed"!
        if (curIsExam && curIsUni) {
          if (currentComp === 'words' && !curPhrasesPass) {
            nextTest = curAsm;
            actionTag = 'NEXT EXAM COMPONENT:';
            nextCustomTitle = 'Phrase Exam';
            targetUrl = `test.html?id=${curAsm.id}&section=phrases`;
          } else if (currentComp === 'phrases' && !curWordsPass) {
            nextTest = curAsm;
            actionTag = 'NEXT EXAM COMPONENT:';
            nextCustomTitle = 'Words Exam';
            targetUrl = `test.html?id=${curAsm.id}&section=words`;
          }
        } else if (curIsExam && !curIsUni && curThemeCode) {
          // Check paired sibling exam in the same theme (e.g. separate Words Exam and Phrase Exam)
          const siblingExam = published.find(a =>
            isExam(a) &&
            a.id !== curAsm?.id &&
            String(a.payload?.theme_code || '').toUpperCase() === String(curThemeCode).toUpperCase()
          );
          if (siblingExam && !isPassedByTest[siblingExam.id]) {
            const sibIsPhrases = /phrase/i.test(siblingExam.title || '') || siblingExam.payload?.category === 'phrases';
            nextTest = siblingExam;
            actionTag = 'NEXT EXAM COMPONENT:';
            nextCustomTitle = sibIsPhrases ? 'Phrase Exam' : 'Words Exam';
            targetUrl = `test.html?id=${siblingExam.id}`;
          }
        }

        if (!nextTest) {
          // Find the true earliest uncompleted test in curriculum linear order
          const earliestUncompleted = published.find(t => !isPassedByTest[t.id]);
          const curIndex = published.findIndex(t => t.id === curAsm?.id);
          const earliestIndex = earliestUncompleted ? published.findIndex(t => t.id === earliestUncompleted.id) : -1;

          if (earliestIndex !== -1 && earliestIndex < curIndex) {
            // CRITICAL PREREQUISITE DEFICIT GUARD:
            // Direct student immediately to the unfulfilled prerequisite task!
            nextTest = earliestUncompleted;
            const prereqPasses = passCountByTest[earliestUncompleted.id] || 0;
            actionTag = `COMPLETE PREREQUISITE (${prereqPasses}/${targetReps}):`;
          } else if (!curIsExam && targetReps > 1 && currentPassCount < targetReps) {
            // 2. REPETITIVE DRILL LOOP: Current task has all prerequisites fulfilled, continue drill to targetReps
            nextTest = curAsm;
            if (curIsUni) {
              const curWPasses = wordsPassCountByTest[curAsm?.id] || 0;
              const curPPasses = phrasesPassCountByTest[curAsm?.id] || 0;
              if (currentComp === 'words' && curPPasses < targetReps) {
                actionTag = 'NEXT TASK COMPONENT:';
                nextCustomTitle = 'Phrases Task';
                targetUrl = `test.html?id=${curAsm.id}&section=phrases`;
              } else if (currentComp === 'phrases' && curWPasses < targetReps) {
                actionTag = 'NEXT TASK COMPONENT:';
                nextCustomTitle = 'Words Task';
                targetUrl = `test.html?id=${curAsm.id}&section=words`;
              } else if (currentAttemptPassed) {
                actionTag = `CONTINUE THE DRILL (${currentPassCount}/${targetReps}):`;
              } else {
                actionTag = `RETRY THE DRILL (${currentPassCount}/${targetReps}):`;
              }
            } else if (currentAttemptPassed) {
              actionTag = `CONTINUE THE DRILL (${currentPassCount}/${targetReps}):`;
            } else {
              actionTag = `RETRY THE DRILL (${currentPassCount}/${targetReps}):`;
            }
          } else {
            // 3. Current drill completed (or Exam completed): Advance to next sibling task, next topic task, or next exam
            actionTag = 'NEXT TASK';

            if (curThemeCode && !curIsExam && curTopicCode) {
              // Task: Sibling component in same topic (e.g. phrases) needs balancing to target repetitions
              const siblingTask = published.find(a =>
                !isExam(a) &&
                a.id !== curAsm?.id &&
                String(a.payload?.theme_code || '').toUpperCase() === String(curThemeCode).toUpperCase() &&
                String(a.payload?.topic_code || '') === String(curTopicCode)
              );
              if (siblingTask) {
                const sibMin = Number(siblingTask.minimum_required_score) || Number(siblingTask.payload?.min_score) || minScore;
                const siblingPassCount = passCountByTest[siblingTask.id] || 0;
                if (siblingPassCount < targetReps) {
                  nextTest = siblingTask;
                }
              }
            }

            if (!nextTest && curIsExam && curThemeCode) {
              // Exam: Sibling exam in the same theme
              const siblingExam = published.find(a =>
                isExam(a) &&
                a.id !== curAsm?.id &&
                String(a.payload?.theme_code || '').toUpperCase() === String(curThemeCode).toUpperCase()
              );
              if (siblingExam && !isPassedByTest[siblingExam.id]) {
                nextTest = siblingExam;
              }
            }

            if (!nextTest) {
              // Find next uncompleted test in published list
              nextTest = published.find(a => !isPassedByTest[a.id]);
            }

            // If nextTest is an exam and student just failed this same exam, label as RETAKE
            if (nextTest && isExam(nextTest) && nextTest.id === curAsm?.id && !currentAttemptPassed) {
              actionTag = 'RETAKE THE EXAM:';
            }
          }
        }
        if (!nextTest && !currentAttemptPassed && curAsm) {
          nextTest = curAsm;
          actionTag = curIsExam ? 'RETAKE THE EXAM:' : `RETRY THE DRILL (${currentPassCount}/${targetReps}):`;
        }

        if (!nextTest) {
          const allPublishedPassed = published.length > 0 && published.every(t => Boolean(isPassedByTest[t.id]));
          if (!allPublishedPassed || !currentAttemptPassed) {
            container.innerHTML = '';
            return;
          }
          container.innerHTML = `
            <div class="result-complete-banner">
              <div class="result-banner-line">ALL TESTS COMPLETED!</div>
            </div>
          `;
          return;
        }

        const isTest = isExam(nextTest);
        const nextFormatted = formatTestDisplay(nextTest);
        const nextName = nextCustomTitle || nextFormatted.fullTitle || 'Next Test';
        const safeAttemptPct = (() => {
          const raw = Math.min(100.0, Math.max(0.0, parseFloat(attempt.percentage || 0)));
          const eff = attempt.effective_score != null ? parseFloat(attempt.effective_score) : raw;
          return (eff <= 100.0 && eff >= 0.0) ? eff : raw;
        })();
        const aPassMin = resolveResultPassThreshold(attempt, attempt?.tests);
        const gradeColor = getGradeColorByScore(safeAttemptPct, { passThreshold: aPassMin });
        const nextAnsMode = String(nextTest?.payload?.test_session?.answering_mode || nextTest?.answer_type || nextTest?.module || '').toLowerCase();
        const nextModuleMeta = String(nextTest?.payload?.module || nextTest?.payload?.category || '').toLowerCase();
        const nextShellCode = String(nextTest?.shell_code || '').toUpperCase();
        const isNextStorytelling = ['monologue', 'dialogue'].includes(nextAnsMode)
          || ['storytelling', 'dialogue', 'monologue'].includes(nextModuleMeta)
          || nextShellCode.includes('-STR-');
        const storytellingMode = nextAnsMode === 'monologue' ? 'monologue' : 'dialogue';
        const defaultLaunchUrl = isNextStorytelling
          ? `storytelling_test.html?id=${nextTest.id}&${storytellingMode}=1`
          : `test.html?id=${nextTest.id}`;
        const launchTargetUrl = targetUrl || defaultLaunchUrl;

        const hasStudentSession = Boolean(getStudentSession()?.student_id);

        const cleanNextName = cleanTitle(nextName);
        const shortKindLabel = isTest ? 'NEXT EXAM' : (/drill/i.test(cleanNextName) ? 'NEXT DRILL' : 'NEXT TASK');
        const resolvedActionTag = /^NEXT TASK$/i.test(actionTag)
          ? `${shortKindLabel}:`
          : String(actionTag || `${shortKindLabel}:`).replace(/^ADVANCE TO\s+/i, '');

        const renderNextMilestoneButton = (extraClass = '') => {
          const cls = extraClass ? `btn-next-milestone ${extraClass}` : 'btn-next-milestone';
          container.innerHTML = `
            <button class="${cls}" id="btn-next-milestone" type="button">
              <span class="next-btn-tag">${escapeHtml(resolvedActionTag)}</span>
              <span class="next-btn-title">${escapeHtml(cleanNextName)}</span>
            </button>
          `;
          document.getElementById('btn-next-milestone').onclick = () => {
            if (!hasStudentSession) {
              showToast(`Next test: ${cleanTitle(nextName)}`, 'info');
              return;
            }
            sessionStorage.setItem('topscore_test_id', nextTest.id);
            sessionStorage.removeItem('topscore_attempt_id');
            window.location.href = launchTargetUrl;
          };
        };

        if (!isTest) {
          renderNextMilestoneButton();
        } else {
          const isSameExamComponent = (nextTest.id === curAsm?.id);
          const activeSession = await fetchActiveTestSession(nextTest.id, batchId).catch(() => null);
          const isUnlocked = activeSession?.is_unlocked === true;
          const isWhitelisted = isUnlocked && (
            !activeSession?.allowed_student_ids ||
            activeSession.allowed_student_ids.length === 0 ||
            activeSession.allowed_student_ids.includes(targetStudentId)
          );

          if (isUnlocked && isWhitelisted) {
            renderNextMilestoneButton('btn-next-test');
          } else {
            container.innerHTML = `
              <div class="result-waiting-banner">
                <div class="result-banner-title">${escapeHtml(shortKindLabel)}: ${escapeHtml(cleanNextName)}</div>
                <div class="result-banner-sub">Waiting for Tutor to unlock this test session.</div>
              </div>
            `;
          }
        }
      } catch (err) {
        console.warn('Could not calculate next milestone:', err);
      }
    }


    function resolveResultPassThreshold(attemptObj, testObj) {
      const liveMin = Number(testObj?.minimum_required_score || testObj?.payload?.min_score);
      if (liveMin > 0) return liveMin;
      const snap = (attemptObj?.pass_threshold_snapshot != null && !isNaN(Number(attemptObj.pass_threshold_snapshot)))
        ? Number(attemptObj.pass_threshold_snapshot)
        : null;
      return snap ?? 60;
    }

    // Synchronized Tier Glow Trigger: Ignites ALL panels when evaluation description reveals
    function activateTierGlow(gradeColor, rgbColor, currentTier, isGradeSOr100) {
      document.body.classList.add('tier-glow-active');
      document.documentElement.style.setProperty('--tier-color', gradeColor);
      document.documentElement.style.setProperty('--tier-rgb', rgbColor);
      document.body.style.setProperty('--tier-color', gradeColor);
      document.body.style.setProperty('--tier-rgb', rgbColor);

      const heroEl = document.getElementById('result-hero-section') || document.querySelector('.result-hero');
      if (heroEl) {
        heroEl.className = `result-hero tier-${currentTier}`;
        heroEl.style.setProperty('--tier-color', gradeColor);
        heroEl.style.setProperty('--tier-rgb', rgbColor);
      }

      // 1. Identity & Metadata Card (borderless tonal panel)
      const idCard = document.getElementById('result-identity-card');
      if (idCard) {
        idCard.dataset.tier = currentTier;
        idCard.style.setProperty('--tier-color', gradeColor);
        idCard.style.setProperty('--tier-rgb', rgbColor);
        idCard.style.border = 'none';
        idCard.style.boxShadow = '';
      }

      // Divider inside Identity card
      const dividerEl = document.querySelector('.result-identity-card .hero-name-divider');
      if (dividerEl) {
        dividerEl.style.background = `linear-gradient(90deg, transparent 0%, rgba(${rgbColor}, 0.7) 20%, rgba(255, 255, 255, 0.9) 50%, rgba(${rgbColor}, 0.7) 80%, transparent 100%)`;
      }

      // 2. Avatar Container (solid institution dark, borderless, crisp white initial)
      const avatarCont = document.getElementById('result-avatar-container');
      if (avatarCont) {
        avatarCont.style.setProperty('--tier-color', gradeColor);
        if (isGradeSOr100) {
          avatarCont.style.background = TOPSCORE_COLORS.STAR;
          avatarCont.style.boxShadow = 'none';
          avatarCont.style.border = 'none';
        } else {
          avatarCont.style.background = 'var(--hdr-dark, #111111)';
          avatarCont.style.border = 'none';
          avatarCont.style.boxShadow = 'none';
        }
        avatarCont.style.color = '#ffffff';
      }

      // 3. Test Full Title Panel in Top Header
      const titleCard = document.getElementById('result-Test-name-container');
      if (titleCard) {
        titleCard.dataset.tier = currentTier;
        titleCard.style.setProperty('--tier-color', gradeColor);
        titleCard.style.setProperty('--tier-rgb', rgbColor);
      }
      const pageHeader = document.getElementById('result-page-header');
      if (pageHeader) {
        pageHeader.style.setProperty('--tier-color', gradeColor);
        pageHeader.style.setProperty('--tier-rgb', rgbColor);
      }

      // Topic Row inside Title Panel (high-contrast neutral secondary on light card)
      const topicEl = document.getElementById('result-test-topic-row');
      if (topicEl) {
        topicEl.style.color = '#475569';
        topicEl.style.textShadow = 'none';
      }

      // 4. Metrics Table Card (borderless tonal panel)
      const compositeCard = document.getElementById('result-metrics-bar') || document.getElementById('result-metrics-composite-card');
      if (compositeCard) {
        compositeCard.dataset.tier = currentTier;
        compositeCard.style.setProperty('--tier-color', gradeColor);
        compositeCard.style.setProperty('--tier-rgb', rgbColor);
        compositeCard.style.border = 'none';
        compositeCard.style.boxShadow = '';
      }

      // Dual Score & Grade Row (Row 5 - 40px, borderless)
      const scoreGradeRow = document.getElementById('result-score-grade-card');
      if (scoreGradeRow) {
        scoreGradeRow.dataset.tier = currentTier;
        scoreGradeRow.style.setProperty('--tier-color', gradeColor);
        scoreGradeRow.style.setProperty('--tier-rgb', rgbColor);
      }
      const scoreBox = document.getElementById('result-score-box');
      if (scoreBox) {
        scoreBox.style.border = 'none';
        scoreBox.style.boxShadow = '';
      }
      const gradeBox = document.getElementById('result-grade-box');
      if (gradeBox) {
        gradeBox.style.border = 'none';
        gradeBox.style.boxShadow = '';
      }

      // Score % and Points inside composite card
      const pctEl = document.getElementById('result-percentage');
      if (pctEl) {
        pctEl.style.setProperty('color', gradeColor, 'important');
        pctEl.style.setProperty('-webkit-text-fill-color', gradeColor, 'important');
        pctEl.style.setProperty('text-shadow', 'none', 'important');
      }
      const ptsEl = document.getElementById('res-points');
      if (ptsEl) {
        ptsEl.style.setProperty('color', gradeColor, 'important');
        ptsEl.style.setProperty('-webkit-text-fill-color', gradeColor, 'important');
        ptsEl.style.setProperty('text-shadow', 'none', 'important');
      }

      // 5. Evaluation Word Card (Row 6 - 50px: PERFECT, EXCELLENT, VERY GOOD, GOOD, ENOUGH, LESS)
      // Purple is reserved exclusively for PERFECT (100%) on Result Page and ★ star symbol
      const motEl = document.getElementById('result-motivation-msg');
      if (motEl) {
        const predTxt = (motEl.textContent || document.getElementById('result-predicate-text')?.textContent || '').trim().toUpperCase();
        const isPerfect = predTxt === 'PERFECT';
        const motColor = gradeColor;
        const motRgb = rgbColor;
        motEl.dataset.tier = currentTier;
        motEl.style.setProperty('--tier-color', motColor);
        motEl.style.setProperty('--tier-rgb', motRgb);
        motEl.style.border = 'none';
        motEl.style.boxShadow = '';
        motEl.style.color = motColor;
        motEl.style.textShadow = 'none';
      }

      // 6. Next Milestone CTA Button (institution-colored, borderless)
      const nextBtn = document.querySelector('.btn-next-milestone');
      if (nextBtn) {
        nextBtn.style.border = 'none';
        nextBtn.style.boxShadow = 'none';
      }
    }

    async function loadResult() {
      try {
        let [attempt, answers] = await Promise.all([
          fetchAttemptResult(attemptId),
          fetchAttemptAnswers(attemptId),
        ]);

        // Auto-Submit Recovery / Retry Engine:
        // If an attempt was auto_submitted or answers were not fully evaluated/saved
        // due to an Edge Function network timeout during submission, retry submission
        // using the safety buffer preserved in sessionStorage or localStorage.
        const fallbackRaw = sessionStorage.getItem('topscore_fallback_payload_' + attemptId);
        const localAnswersRaw = localStorage.getItem('topscore_local_answers_' + attemptId);

        let pendingPayload = null;
        if (fallbackRaw) {
          try {
            const parsed = JSON.parse(fallbackRaw);
            if (Array.isArray(parsed) && parsed.length > 0) pendingPayload = parsed;
          } catch (_) {}
        } else if (localAnswersRaw && Array.isArray(answers) && answers.length > 0) {
          try {
            const localMap = JSON.parse(localAnswersRaw) || {};
            if (Object.keys(localMap).length > 0) {
              pendingPayload = answers.map(a => ({
                attempt_answer_id: a.id,
                student_answer: localMap[a.id] || ''
              }));
            }
          } catch (_) {}
        }

        const isUnscored = !attempt.submitted_at || attempt.status === 'in_progress' || (answers.length > 0 && answers.every(a => a.student_answer == null));
        if (pendingPayload && pendingPayload.length > 0 && (attempt.status === 'auto_submitted' || isUnscored)) {
          try {
            showLoading('Finalizing and calculating your test score...');
            await submitTest(attemptId, pendingPayload, { status: 'submitted', answerRows: answers });
            sessionStorage.removeItem('topscore_fallback_payload_' + attemptId);
            localStorage.removeItem('topscore_local_answers_' + attemptId);

            // Re-fetch authoritative attempt and evaluated answers
            const [refreshedAttempt, refreshedAnswers] = await Promise.all([
              fetchAttemptResult(attemptId),
              fetchAttemptAnswers(attemptId),
            ]);
            attempt = refreshedAttempt;
            answers = refreshedAnswers;
          } catch (retryErr) {
            console.warn('Auto-submit recovery failed:', retryErr);
          } finally {
            hideLoading();
          }
        }

        // Keep result-loading visible while all DOM data and asynchronous dependencies finish loading


        const asmData = attempt.tests || attempt.Tests;
        const testId = attempt.test_id || attempt.Test_id;

        // Section-Aware Filter for Unified Tests (Words vs Phrases separation on Result Page)
        const isUnified = resolveTestCapabilities(asmData).isUnified;
        const attTotalQ = Number(attempt.total_questions || 0);
        const urlSection = (urlParams.get('section') || urlParams.get('part') || '').toLowerCase();
        let activeSectionName = null;

        if (urlSection === 'words') activeSectionName = 'Words';
        else if (urlSection === 'phrases') activeSectionName = 'Phrases';
        else if (isUnified) {
          const fr = String(attempt.forgiven_reason || '');
          if (/\b(phrases?|phr)\b/i.test(fr)) activeSectionName = 'Phrases';
          else if (/\b(words?|wrd)\b/i.test(fr)) activeSectionName = 'Words';
          else if (attTotalQ > 0 && attTotalQ <= 20) activeSectionName = 'Phrases';
          else if (attTotalQ > 20) activeSectionName = 'Words';
        }

        if (isUnified && Array.isArray(answers) && answers.length > 0) {
          const answeredRows = answers.filter(a => a.student_answer != null && a.student_answer !== '');
          const hasWords = answeredRows.some(a => a.question_snapshot?.test_section === 'words');
          const hasPhrases = answeredRows.some(a => a.question_snapshot?.test_section === 'phrases');

          if (!activeSectionName) {
            if (hasWords && !hasPhrases) activeSectionName = 'Words';
            else if (hasPhrases && !hasWords) activeSectionName = 'Phrases';
          }

          if (activeSectionName === 'Words') {
            answers = answers.filter(a => a.question_snapshot?.test_section !== 'phrases');
          } else if (activeSectionName === 'Phrases') {
            answers = answers.filter(a => a.question_snapshot?.test_section === 'phrases');
          } else if (attTotalQ > 0 && attTotalQ < answers.length) {
            const wordsRows = answers.filter(a => a.question_snapshot?.test_section !== 'phrases');
            const phrasesRows = answers.filter(a => a.question_snapshot?.test_section === 'phrases');
            if (wordsRows.length === attTotalQ) {
              activeSectionName = 'Words';
              answers = wordsRows;
            } else if (phrasesRows.length === attTotalQ) {
              activeSectionName = 'Phrases';
              answers = phrasesRows;
            }
          }
        }
        const rawPct = Math.min(100.0, Math.max(0.0, parseFloat(attempt.percentage || 0)));
        const isRemedial = Boolean(attempt.is_remedial_unlocked || attempt.is_remedial);
        const isForgiven = Boolean(attempt.is_forgiven);

        // SAFE EFFECTIVE SCORE RESOLUTION:
        // effective_score represents percentage (0.0 to 100.0), NEVER raw question points!
        // If database contains raw points (> 100), fall back to rawPct.
        let effPct = rawPct;
        if (attempt.effective_score != null) {
          const parsedEff = parseFloat(attempt.effective_score);
          if (parsedEff <= 100.0 && parsedEff >= 0.0) {
            effPct = parsedEff;
          }
        }
        const testPassMin = resolveResultPassThreshold(attempt, asmData);
        const remResolved = applyRemedialPenalty(rawPct, isRemedial, { passThreshold: testPassMin });
        const pct = isRemedial ? remResolved.finalPct : Math.min(effPct, 100.0);
        const grade = calculateGrade(pct, { passThreshold: testPassMin });
        let gradeColor = getGradeColorByScore(pct, { passThreshold: testPassMin });
        const rawGrade = calculateGrade(rawPct, { passThreshold: testPassMin });
        const rawGradeColor = getGradeColorByScore(rawPct, { passThreshold: testPassMin });
        const theme = (typeof getGradeTheme === 'function' ? getGradeTheme(grade, false) : null) || GRADE_PALETTE[grade] || GRADE_PALETTE['★'] || GRADE_PALETTE.E;
        const isGradeS = (grade === '★' || grade === 'S' || grade === 'STAR' || pct >= 100);

        // Background particles and dynamic tier atmosphere are deferred to Step 5 (Grade Reveal)
        // to deliver the authentic surprise impact requested by the user.
        const heroSection = document.getElementById('result-hero-section') || document.querySelector('.result-hero');
        if (heroSection) {
          heroSection.className = 'result-hero';
        }

        // Wire up Top Header matching Student Dashboard / Lobby
        const headerBrand = document.getElementById('result-header-brand');
        if (headerBrand) headerBrand.textContent = 'RESULT PAGE';
        const profileBtn = document.getElementById('view-profile-btn');
        const logoutBtn = document.getElementById('logout-btn');

        const _resInst = String(session?.institution_name || new URLSearchParams(window.location.search).get('inst') || '').trim().toUpperCase();
        const _scopedLobby = (_resInst === 'CEC' || _resInst === 'TOP') ? `lobby.html?inst=${_resInst}` : 'lobby.html';
        const _scopedGate = _resInst === 'TOP' ? 'top-gate.html' : 'cec-gate.html';

        if (profileBtn) {
          profileBtn.title = 'Back to Class';
          profileBtn.onclick = () => {
            try { sessionStorage.setItem('topscore_return_to_classroom', '1'); } catch (_) {}
            location.href = _scopedLobby;
          };
        }
        if (logoutBtn) {
          logoutBtn.onclick = () => {
            try {
              sessionStorage.removeItem('topscore_student_session');
              sessionStorage.removeItem('topscore_session');
              localStorage.removeItem('topscore_student_session');
              localStorage.removeItem('topscore_session');
              if (_resInst === 'CEC' || _resInst === 'TOP') {
                sessionStorage.removeItem(`topscore_session_${_resInst}`);
                localStorage.removeItem(`topscore_session_${_resInst}`);
              }
            } catch (_) {}
            location.href = _scopedGate;
          };
        }
        const backBtn = document.getElementById('back-dashboard-btn');
        if (backBtn) {
          backBtn.textContent = 'BACK TO CLASS';
          backBtn.href = _scopedLobby;
        }

        // Helper utilities for consistent Student Dashboard + Result Page naming (Mr./Miss & King/Queen)
        const extractCleanStudentBase = (rawName) => {
          const cleaned = cleanStudentName(rawName || '') || String(rawName || '').trim();
          const parts = cleaned.split(/\s+/).filter(Boolean);
          const firstLower = (parts[0] || '').toLowerCase();
          if (['mr.', 'mr', 'miss', 'mrs.', 'mrs', 'ms.', 'ms', 'king', 'queen'].includes(firstLower)) {
            parts.shift();
          }
          return parts.join(' ').trim() || cleaned || 'Student';
        };
        const getEffectiveStudentGender = (cleanBase, rawGender) => {
          if (/^lalu\s+/i.test(cleanBase)) return 'male';
          if (/^baiq\s+/i.test(cleanBase)) return 'female';
          return String(rawGender || '').trim().toLowerCase();
        };

        // Fetch student identity, institutional metadata, and photo
        let studentFullName = session.student_name || 'Student';
        let studentNickname = session.nickname || '';
        let studentGender = session.gender || '';
        let resolvedBatchId = session.batch_id || null;
        let resolvedInstName = session.institution_name || 'CEC';
        let resolvedProgName = (session.program_name || 'CAMP').toUpperCase();
        let resolvedBatchName = session.batch_name || '133';
        let resolvedLvlName = session.level_name || '3rd Step';

        const targetStudentId = attempt.student_id || session.student_id;
        try {
          const supabase = await getSupabase();
          if (targetStudentId) {
            const { data: st } = await supabase.from('students')
              .select('id, name, nickname, gender, religion, birth_date, village, district, city, province, photo_url, batch_id, level_id, program_id, institution_id, institutions(name), programs(name), batches!batch_id(name, enrollment_date), levels(name)')
              .eq('id', targetStudentId)
              .maybeSingle();
            if (st) {
              studentFullName = st.name || studentFullName;
              studentNickname = st.nickname || studentNickname;
              studentGender = st.gender || studentGender;
              if (st.batch_id) resolvedBatchId = st.batch_id;

              // Populate institutional metadata hierarchy (Wireframe: Institution | Program | Batch | Level)
              const metaInstEl = document.getElementById('meta-inst');
              const metaProgEl = document.getElementById('meta-prog');
              const metaBatchEl = document.getElementById('meta-batch');
              const metaLvlEl = document.getElementById('meta-lvl');

              if (st.institutions?.name) {
                resolvedInstName = st.institutions.name;
                applyInstitutionTheme(/top/i.test(resolvedInstName) ? 'TOP' : 'CEC');
              }
              if (st.programs?.name) resolvedProgName = st.programs.name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
              if (st.batches?.name) resolvedBatchName = st.batches.name.toUpperCase();
              if (asmData?.levels?.name || st.levels?.name) resolvedLvlName = asmData?.levels?.name || st.levels?.name;

              if (metaInstEl) metaInstEl.textContent = resolvedInstName;
              if (metaProgEl) metaProgEl.textContent = resolvedProgName;
              if (metaBatchEl) metaBatchEl.textContent = resolvedBatchName;
              if (metaLvlEl) {
                const isCamp = typeof isCampContext === 'function' ? isCampContext(st) : Boolean(/camp/i.test(resolvedProgName) || /cec|cake/i.test(resolvedInstName));
                const ctx = {
                  batch_name: resolvedBatchName,
                  enrollment_date: st.batches?.enrollment_date || st.enrollment_date,
                  created_at: st.created_at
                };
                metaLvlEl.textContent = (typeof formatAcademicTier === 'function' ? formatAcademicTier(resolvedLvlName, isCamp, ctx) : resolvedLvlName).toUpperCase();
              }

              // Unified Hero Card Biodata Table: DoB -> Age -> Rel -> Adr
              const resRelEl = document.getElementById('result-hero-rel');
              if (resRelEl) {
                const relVal = st.religion || session.religion || '';
                resRelEl.textContent = relVal ? String(relVal) : '—';
              }

              const resDobEl = document.getElementById('result-hero-dob');
              const resAgeEl = document.getElementById('result-hero-age');
              const rawDob = st.birth_date || st.dob || session.birth_date || session.dob;
              let ageText = '—';
              let dobText = '—';
              if (rawDob) {
                const parts = String(rawDob).split('-');
                if (parts.length === 3) {
                  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                  const mIdx = parseInt(parts[1], 10) - 1;
                  const day = parseInt(parts[2], 10);
                  const yr = parts[0];
                  const mName = months[mIdx] || '';
                  dobText = `${String(day).padStart(2, '0')} ${mName} ${yr}`;
                } else {
                  dobText = rawDob;
                }
                const d = new Date(rawDob);
                if (!isNaN(d.getTime())) {
                  const today = new Date();
                  let age = today.getFullYear() - d.getFullYear();
                  const m = today.getMonth() - d.getMonth();
                  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
                  if (age >= 0 && age <= 120) ageText = `${age} Yrs`;
                }
              }
              if (resDobEl) resDobEl.textContent = dobText;
              if (resAgeEl) resAgeEl.textContent = ageText;

              const resAdrEl = document.getElementById('result-hero-adr');
              if (resAdrEl) {
                const vRaw = st.village || session.village;
                const dRaw = st.district || session.district;
                const cRaw = st.city || session.city;
                const pRaw = st.province || session.province;
                const postal = String(st.postal_code || session.postal_code || '').trim();
                const fVill = vRaw ? (typeof formatVillageName === 'function' ? formatVillageName(vRaw) : vRaw) : '';
                const fDist = dRaw ? (typeof formatDistrictName === 'function' ? formatDistrictName(dRaw) : dRaw) : '';
                const fCity = cRaw ? (typeof formatCityDistrict === 'function' ? formatCityDistrict(cRaw) : cRaw) : '';
                const rawProv = pRaw ? (typeof formatProvinceName === 'function' ? formatProvinceName(pRaw) : pRaw) : '';
                const fProv = String(rawProv || '').replace(/\b(?:NTB|Nusa\s+Tenggara\s+Barat|West\s+Nusa\s+Tenggara\s+Barat)\b/gi, 'West Nusa Tenggara').trim();
                const fullAdr = [fVill, fDist, fCity, fProv].map(x => (x || '').trim()).filter(x => x && x !== '—').join(', ');
                resAdrEl.textContent = [fullAdr, postal].filter(Boolean).join(' ') || 'Mataram City, West Nusa Tenggara';
              }
              requestAnimationFrame(() => {
                const bio = document.querySelector('#result-identity-card .person-bento-grid, .result-identity-card .hero-bio-table');
                const box = document.getElementById('result-avatar-container');
                if (bio && box) {
                  const h = Math.round(bio.getBoundingClientRect().height);
                  if (h > 0) {
                    const w = `${Math.round(h * 0.75)}px`;
                    box.style.setProperty('width', w, 'important');
                    box.style.setProperty('min-width', w, 'important');
                  }
                }
              });

              // Dynamic Hero Photo Height Sync: Photo follows biodata height (3:4 ratio)
              const syncResultPhotoWithBio = () => {
                const bioTable = document.querySelector('.result-identity-card .hero-bio-table');
                const avatarBox = document.getElementById('result-avatar-container');
                const avatarWrap = document.getElementById('result-avatar-stage');
                if (bioTable && avatarBox) {
                  const h = bioTable.offsetHeight;
                  if (h >= 60 && h <= 140) {
                    const w = Math.round(h * 3 / 4);
                    avatarBox.style.setProperty('height', `${h}px`, 'important');
                    avatarBox.style.setProperty('width', `${w}px`, 'important');
                    avatarBox.style.setProperty('min-width', `${w}px`, 'important');
                    avatarBox.style.setProperty('min-height', `${h}px`, 'important');
                    if (avatarWrap) {
                      avatarWrap.style.setProperty('height', `${h}px`, 'important');
                      avatarWrap.style.setProperty('width', `${w}px`, 'important');
                    }
                  }
                }
              };
              requestAnimationFrame(syncResultPhotoWithBio);

              if (typeof ResizeObserver !== 'undefined' && !window.__resultHeroBioObserverBound) {
                window.__resultHeroBioObserverBound = true;
                const bioTable = document.querySelector('.result-identity-card .hero-bio-table');
                if (bioTable) {
                  new ResizeObserver(syncResultPhotoWithBio).observe(bioTable);
                }
              }
            }
            if (st && st.photo_url) {
              const avatarImg = document.getElementById('result-avatar-img');
              const avatarInitial = document.getElementById('result-avatar-initial');
              avatarImg.src = st.photo_url;
              hydrateAvatarFaceFocus(avatarImg);
              avatarImg.onerror = () => {
                avatarImg.classList.add('hidden');
                avatarInitial?.classList.remove('hidden');
              };
              avatarImg.classList.remove('hidden');
              avatarInitial?.classList.add('hidden');

              // Also sync top header avatar
              const headerAvatarImg = document.getElementById('header-avatar-img');
              const headerAvatarInitEl = document.getElementById('header-avatar-initial');
              if (headerAvatarImg) {
                headerAvatarImg.src = st.photo_url;
                hydrateAvatarFaceFocus(headerAvatarImg);
                headerAvatarImg.onerror = () => {
                  headerAvatarImg.classList.add('hidden');
                  headerAvatarInitEl?.classList.remove('hidden');
                };
                headerAvatarImg.classList.remove('hidden');
              }
              if (headerAvatarInitEl) headerAvatarInitEl.classList.add('hidden');
            } else {
              const rawInitBase = extractCleanStudentBase(st?.name || session.student_name || 'Student');
              const initLetter = rawInitBase.charAt(0).toUpperCase() || 'S';
              document.getElementById('result-avatar-initial').textContent = initLetter;
              const headerAvatarInitEl = document.getElementById('header-avatar-initial');
              if (headerAvatarInitEl) headerAvatarInitEl.textContent = initLetter;
            }
          }
        } catch (err) {
          console.warn('Could not load student photo:', err);
        }

        // Render student name with honorific title (Mr. / Miss, or King / Queen for batch champions) in Title Case
        const rawBaseName = extractCleanStudentBase(studentFullName);
        const studentBaseName = String(rawBaseName || '').trim().split(/\s+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
        const studentEffGender = getEffectiveStudentGender(studentBaseName, studentGender);
        const avatarInitialFallback = document.getElementById('result-avatar-initial');
        if (avatarInitialFallback && !avatarInitialFallback.textContent.trim()) {
          avatarInitialFallback.textContent = studentBaseName.charAt(0).toUpperCase() || 'S';
        }
        const nameLabel = document.getElementById('result-student-name-label');
        const isSessionChampion = Boolean(session.is_king || session.is_queen);
        if (nameLabel && studentFullName) {
          const prefix = isSessionChampion ? (studentEffGender === 'male' ? 'King ' : (studentEffGender === 'female' ? 'Queen ' : '')) : (studentEffGender === 'male' ? 'Mr. ' : (studentEffGender === 'female' ? 'Miss ' : ''));
          nameLabel.innerHTML = renderSmartStudentName(studentBaseName, { prefix, nickname: studentNickname });
        }

        // Authoritative Standard Grading System (Official Scale)
        const hexToRgbString = (hex) => {
          let c = String(hex || TOPSCORE_COLORS.STAR).replace('#', '').trim();
          if (c.length === 3) c = c.split('').map(x => x + x).join('');
          if (c.length === 8) c = c.substring(0, 6);
          const num = parseInt(c, 16);
          return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
        };

        const isGradeSOr100 = (pct >= 100 || grade === '★' || grade === 'S' || grade === 'STAR');
        const currentTier = isGradeSOr100 ? '★' : grade;
        if (isGradeSOr100) {
          gradeColor = TOPSCORE_COLORS.A; // 100% percentage & points use Pure Green; purple is reserved for ★ and PERFECT
        }
        const rgbColor = TOPSCORE_COLORS[`${isGradeSOr100 ? 'A' : grade}_RGB`] || hexToRgbString(gradeColor);

        // Guaranteed Clean Slate for Entrance Animation:
        // Tier glow and background particles are held until Step 5 (Grade Reveal / Stamp Impact)
        // so the user experiences the true visceral surprise!
        document.body.classList.remove('tier-glow-active');

        // 5. Achievement Status (Prepared for Step 6 reveal)
        const motEl = document.getElementById('result-motivation-msg');
        if (motEl) {
          const statusText = getAchievementStatus(grade, pct, testPassMin);
          const predEl = document.getElementById('result-predicate-text');
          if (predEl) {
            predEl.textContent = statusText;
          } else {
            motEl.textContent = statusText;
          }
          motEl.style.display = 'none';
          motEl.classList.remove('cascade-revealed');
        }

        let displayGradeHtml = isGradeSOr100 ? `
            <svg class="pure-star-svg" width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: none; display:inline-block; vertical-align:middle;">
              <defs>
                <linearGradient id="starHeroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="${TOPSCORE_COLORS.STAR}" />
                  <stop offset="100%" stop-color="${TOPSCORE_COLORS.STAR}" />
                </linearGradient>
              </defs>
              <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" fill="url(#starHeroGrad)" />
            </svg>
          ` : `${grade}`;

        // 1. Initial State for Student Avatar Container: Solid Institution Dark, Borderless
        const avatarContainer = document.getElementById('result-avatar-container');
        if (avatarContainer) {
          avatarContainer.style.background = 'var(--hdr-dark, #111111)';
          avatarContainer.style.border = 'none';
          avatarContainer.style.boxShadow = 'none';
          avatarContainer.style.color = '#ffffff';
        }

        // Modern Pure Star Accent (★ Vector Badge for S / Star 100%, Letter for A-E / R)
        const gradeBadge = document.getElementById('result-grade-badge');
        if (gradeBadge) {
          if (isGradeSOr100) {
            gradeBadge.innerHTML = `
              <span style="display:inline-flex; align-items:center;">
                <svg class="star-accent-vector" width="34" height="34" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <linearGradient id="starGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="${TOPSCORE_COLORS.STAR}" />
                      <stop offset="100%" stop-color="${TOPSCORE_COLORS.STAR}" />
                    </linearGradient>
                  </defs>
                  <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" fill="url(#starGrad)" />
                </svg>
              </span>
            `;
          } else {
            gradeBadge.textContent = grade;
            gradeBadge.style.color = gradeColor;
          }
        }

        const gradeStamp = document.getElementById('result-grade-stamp');
        if (gradeStamp) {
          const stampClass = (grade === '★' || grade === 'S') ? 'grade-star' : `grade-${grade}`;
          gradeStamp.className = `result-grade-stamp pure-stamp ${stampClass}`;
          gradeStamp.textContent = grade;
          gradeStamp.style.color = (grade === '★' || grade === 'S') ? (TOPSCORE_COLORS.LEGEND_GIMMICK || TOPSCORE_COLORS.STAR) : gradeColor;
        }

        // 3. Percentage in Dual Score & Grade Card (Clean white text during count-up)
        const pctEl = document.getElementById('result-percentage');
        pctEl.className = 'result-percentage';

        // 4. Score Box Accent (Transparent inside unified clay panel)
        const scoreBox = document.getElementById('result-score-box') || document.querySelector('.score-grade-box.score-box');
        if (scoreBox) {
          scoreBox.style.border = '';
          scoreBox.style.boxShadow = '';
        }

        pctEl.style.cssText = `font-family:'Inter', sans-serif !important;font-feature-settings:'tnum' on, 'lnum' on !important;letter-spacing:-0.01em !important;font-weight:var(--fw-title) !important;font-size:20px !important;line-height:1 !important;color:${gradeColor} !important;-webkit-text-fill-color:${gradeColor} !important;background:none !important;text-shadow:none !important;`;

        // 5. Grade Box & Value Accent (Transparent inside unified clay panel)
        const gradeBox = document.getElementById('result-grade-box') || document.querySelector('.score-grade-box.grade-box');
        if (gradeBox) {
          gradeBox.style.border = '';
          gradeBox.style.background = '';
          gradeBox.style.boxShadow = '';
          gradeBox.classList.remove('pure-star-nobox');
          gradeBox.classList.remove('box-stamped');
        }

        const gradeValEl = document.getElementById('result-grade-val');
        if (gradeValEl) {
          gradeValEl.innerHTML = displayGradeHtml;
          if (isGradeSOr100) {
            gradeValEl.style.cssText = `display:inline-flex !important;align-items:center !important;justify-content:center !important;line-height:1 !important;border:none !important;background:none !important;`;
          } else {
            gradeValEl.style.cssText = `font-family:'Inter', sans-serif !important;font-weight:var(--fw-title) !important;font-size:20px !important;line-height:1 !important;color:${gradeColor} !important;-webkit-text-fill-color:${gradeColor} !important;text-shadow:none !important;transform:none !important;`;
          }
          // Initial state: Delayed/Hidden until score animation completes
          gradeValEl.classList.add('grade-delayed');
          gradeValEl.classList.remove('grade-revealed');
        }

        // Hide stamp initially; slam it down when calculation reaches final score!
        if (gradeStamp) {
          gradeStamp.classList.remove('stamped');
        }

        // Initialize score to 0% for animated count-up sequence
        pctEl.textContent = '0%';

        // 2. Test Title: Authentic 2-Line Format (Line 1: Level + Class + Type/Code, Line 2: Topic/Theme in #38bdf8) per Phase 638 & AGENTS.md § 2.6.2
        const formattedAsm = formatTestDisplay(asmData);
        const asmRawTitle = String(asmData?.title || asmData?.name || formattedAsm.fullTitle || 'Test')
          .replace(/\s+(?:Words|Phrases)\s+/i, ' ')
          .trim();
        const titleParts = asmRawTitle.split(/\s+[-–:]\s+/);
        const titleType = titleParts.length > 1
          ? titleParts[0].trim()
          : (formattedAsm.typeLabel || asmRawTitle);
        const titleTopic = titleParts.length > 1
          ? titleParts.slice(1).join(' - ').trim()
          : (formattedAsm.line2 || '');

        const typeEl = document.getElementById('result-test-type-row') || document.getElementById('result-asm-type-row');
        const topicEl = document.getElementById('result-test-topic-row') || document.getElementById('result-asm-topic-row');
        const legacyNameEl = document.getElementById('result-Test-name');
        if (typeEl) {
          typeEl.textContent = titleType;
          typeEl.setAttribute('title', formattedAsm.fullTitle || asmRawTitle);
        }
        if (topicEl) {
          if (titleTopic) {
            topicEl.textContent = titleTopic;
            topicEl.setAttribute('title', titleTopic);
            topicEl.style.display = 'block';
            topicEl.style.color = '#475569';
            topicEl.style.textShadow = 'none';
          } else {
            topicEl.style.display = 'none';
          }
        }
        if (legacyNameEl) legacyNameEl.textContent = asmRawTitle;

        // Best score / not best score badge: Suppressed per user request ("tulisan best score atau not best score dihapus saja")
        const scoreBadgeEl = document.getElementById('result-best-score-badge');
        if (scoreBadgeEl) {
          scoreBadgeEl.innerHTML = '';
          scoreBadgeEl.style.display = 'none';
        }

        // Stats & Points (Linear / Apple Pill Row with Muted 0-Values)
        const attemptTotalQ = Number(attempt.total_questions || (answers.length > 0 ? answers.length : (activeSectionName === 'Phrases' ? 10 : 40)));
        const dbScore = Number(attempt.score ?? 0);
        const dbCorrect = Number(attempt.correct_count ?? (dbScore >= 1 ? Math.floor(dbScore) : 0));

        const correct = answers.length > 0 ? answers.filter(a => getEvalCategory(a) === 'correct').length : dbCorrect;
        const partial = answers.length > 0 ? answers.filter(a => getEvalCategory(a) === 'minor_spelling_error').length : 0;
        const wrong   = answers.length > 0 ? answers.filter(a => getEvalCategory(a) === 'incorrect').length : Math.max(0, attemptTotalQ - correct - partial);

        const rawTotalPoints = answers.length > 0 ? answers.reduce((sum, a) => sum + Number(a.score ?? 0), 0) : dbScore;
        const totalPoints = isRemedial ? Math.max(0, rawTotalPoints - attemptTotalQ * 0.2) : rawTotalPoints;
        // Rule 2.10: Points Half-Up Whole Integer Invariant (Math.round)
        const formattedPoints = Math.round(Number(totalPoints || 0));

        const resPointsEl = document.getElementById('res-points');
        if (resPointsEl) {
          resPointsEl.textContent = '0';
          resPointsEl.style.color = '#F8FAFC';
          resPointsEl.style.fontWeight = 'var(--fw-strong)';
        }

        const _isCecInst = String(document.documentElement.getAttribute('data-institution') || '').toUpperCase() === 'CEC';
        const correctEl = document.getElementById('res-correct');
        if (correctEl) {
          correctEl.textContent = '0';
          correctEl.style.color = _isCecInst ? '#0369a1' : '#15803d';
        }

        const partialEl = document.getElementById('res-partial');
        if (partialEl) {
          partialEl.textContent = '0';
          if (partial === 0) {
            partialEl.style.color = '#64748B';
            document.getElementById('card-filter-partial')?.style.setProperty('opacity', '0.65');
          } else {
            partialEl.style.color = '#b58900';
            document.getElementById('card-filter-partial')?.style.setProperty('opacity', '1');
          }
        }

        const wrongEl = document.getElementById('res-wrong');
        if (wrongEl) {
          wrongEl.textContent = '0';
          if (wrong === 0) {
            wrongEl.style.color = '#64748B';
            document.getElementById('card-filter-wrong')?.style.setProperty('opacity', '0.65');
          } else {
            wrongEl.style.color = '#b91c2e';
            document.getElementById('card-filter-wrong')?.style.setProperty('opacity', '1');
          }
        }

        // Breadcrumb & Card Header
        const crumbEl = document.getElementById('result-curriculum-crumb');
        if (crumbEl) {
          const className = asmData?.classes?.name || 'VOCABULARY';
          const levelName = document.getElementById('meta-lvl')?.textContent || asmData?.levels?.name || '3RD STEP';
          const asmCategory = (asmData?.category || asmData?.test_type || 'TASK').toUpperCase();
          crumbEl.textContent = `${className.toUpperCase()} • ${levelName.toUpperCase()} • ${humanizeType(asmCategory).toUpperCase()}`;
        }

        // ─── Adaptive Metrics Table across ALL 5 Assessment Variants ───
        const _ansType = String(asmData?.answer_type || asmData?.payload?.answer_type || '').toLowerCase();
        const _testType = String(asmData?.test_type || '').toLowerCase();
        const _testSubtype = String(asmData?.test_subtype || '').toLowerCase();
        const _modType = String(asmData?.module || asmData?.module_type || '').toLowerCase();
        const _clsName = String(asmData?.classes?.name || '').toLowerCase();
        const _hasRubricSnap = answers.some(a => {
          const raw = typeof a?.accepted_answers_snapshot === 'string'
            ? a.accepted_answers_snapshot
            : JSON.stringify(a?.accepted_answers_snapshot || '');
          return raw.includes('international_4pillar_25x4') || raw.includes('monologue_holistic');
        });
        const isDialogueVariant = answers.some(a => a.question_type_snapshot === 'DIALOGUE' || a.question_type_snapshot === 'P2P_CONVERSATION')
          || _ansType === 'dialogue'
          || _testSubtype === 'dialogue' || _testSubtype === 'p2p_conversation'
          || _testType === 'dialogue' || _testType === 'conversation'
          || _modType === 'dialogue' || _modType === 'conversational';
        const isMonologueVariant = !isDialogueVariant && (
          _ansType === 'monologue'
          || _testSubtype === 'monologue'
          || _testType === 'monologue'
          || _modType === 'monologue' || _modType === 'storytelling'
          || answers.some(a => String(a.question_type_snapshot || '').toLowerCase() === 'monologue')
          || _hasRubricSnap
          || (_clsName.includes('storytelling') && !/tell\s*me\s*what\s*you\s*see/i.test(asmRawTitle))
        );
        const isTellMeVariant = !isDialogueVariant && !isMonologueVariant && (
          String(asmData?.answer_type || asmData?.payload?.answer_type || '').toLowerCase() === 'description'
          || String(asmData?.answer_type || asmData?.payload?.answer_type || '').toLowerCase() === 'image_description'
          || /tell\s*me\s*what\s*you\s*see/i.test(asmRawTitle)
        );
        const is100QVariant = !isDialogueVariant && !isMonologueVariant && !isTellMeVariant && (
          attemptTotalQ >= 100
          || /100\s*questions|200q|unified/i.test(asmRawTitle)
        );

        const metricsBarEl = document.getElementById('result-metrics-bar');
        if (metricsBarEl && (isDialogueVariant || isMonologueVariant)) {
          let evalObj = null;
          if (isDialogueVariant) {
            const firstAns = answers.find(a => a.question_type_snapshot === 'DIALOGUE' || a.question_type_snapshot === 'P2P_CONVERSATION') || answers[0];
            try {
              evalObj = typeof firstAns?.accepted_answers_snapshot === 'string'
                ? JSON.parse(firstAns.accepted_answers_snapshot)
                : firstAns?.accepted_answers_snapshot;
            } catch (_) {}
          } else if (isMonologueVariant) {
            for (const a of answers) {
              try {
                let parsed = a.accepted_answers_snapshot;
                if (typeof parsed === 'string') parsed = JSON.parse(parsed);
                if (typeof parsed === 'string') parsed = JSON.parse(parsed);
                if (parsed && parsed.monologue_holistic) {
                  evalObj = parsed.monologue_holistic;
                  break;
                }
              } catch (_) {}
            }
            // Single-source AI evaluation: do not synthesize local heuristic scores in Result modal.
          }
          const p = evalObj?.pillars || {};
          const toPctVal = (obj, fallbackPct = pct) => {
            if (typeof obj?.score === 'number') return Math.max(0, Math.min(100, Math.round(obj.score)));
            if (typeof obj?.level === 'number') return Math.max(0, Math.min(100, Math.round(obj.level * 20)));
            return Math.max(0, Math.min(100, Math.round(Number(fallbackPct) || 0)));
          };
          const isFourPillar = Boolean(p.fluency_coherence || evalObj?.rubric_standard === 'international_4pillar_25x4');
          const fcPct = isFourPillar
            ? toPctVal(p.fluency_coherence)
            : Math.round((toPctVal(p.comprehension || p.relevance) + toPctVal(p.fluency_pronunciation || p.fluency || p.narrative)) / 2);
          const gPct = toPctVal(p.grammar);
          const vPct = toPctVal(p.vocabulary);
          const prPct = toPctVal(p.pronunciation || p.fluency_pronunciation || p.fluency);
          const totalPct = Math.round(
            typeof evalObj?.final_score === 'number'
              ? evalObj.final_score
              : ((fcPct + gPct + vPct + prPct) / 4)
          );

          const pctBadgeColor = (val) => {
            if (val >= 80) return 'var(--grade-a)';
            if (val >= 60) return 'var(--grade-b)';
            if (val >= 40) return 'var(--grade-c)';
            if (val >= 20) return 'var(--grade-d)';
            return 'var(--grade-e)';
          };
          const toPts25 = (pctVal) => Math.max(0, Math.min(25, Math.round((Number(pctVal) || 0) / 4)));
          const fcPts = toPts25(fcPct);
          const gPts = toPts25(gPct);
          const vPts = toPts25(vPct);
          const prPts = toPts25(prPct);
          const sumPts = fcPts + gPts + vPts + prPts;
          const totalColor = pctBadgeColor(totalPct);

          const rubricRows = [
            { lbl: 'FLUENCY & COHERENCE', val: `${fcPts} / 25`, color: pctBadgeColor(fcPts * 4) },
            { lbl: 'GRAMMAR', val: `${gPts} / 25`, color: pctBadgeColor(gPts * 4) },
            { lbl: 'VOCABULARY', val: `${vPts} / 25`, color: pctBadgeColor(vPts * 4) },
            { lbl: 'PRONUNCIATION', val: `${prPts} / 25`, color: pctBadgeColor(prPts * 4) },
            { lbl: 'TOTAL POINTS', val: `${sumPts} / 100`, color: totalColor }
          ];

          metricsBarEl.innerHTML = rubricRows.map(r => `
            <div class="metric-stacked-row summary-clickable cascade-metric-row" title="Click to view full rubric &amp; transcript">
              <span class="metric-stacked-lbl">${r.lbl}</span>
              <span class="metric-stacked-val" style="color:${r.color};">${r.val}</span>
            </div>
          `).join('');
          metricsBarEl.querySelectorAll('.metric-stacked-row').forEach(el => {
            el.addEventListener('click', () => openBreakdownWithFilter('all'));
          });
        } else if (isTellMeVariant) {
          const exactLbl = document.querySelector('#card-filter-correct .metric-stacked-lbl');
          if (exactLbl) exactLbl.textContent = 'EXACT';
        } else if (is100QVariant) {
          const partialRow = document.getElementById('card-filter-partial');
          if (partialRow) {
            const lbl = partialRow.querySelector('.metric-stacked-lbl');
            const val = document.getElementById('res-partial');
            if (lbl) lbl.textContent = 'TOTAL QUESTIONS';
            if (val) {
              val.removeAttribute('id');
              val.textContent = String(attemptTotalQ);
              val.style.color = '#141414';
            }
            partialRow.style.opacity = '1';
          }
        } else {
          // Vocabulary Recognition (MCQ / Recognition): No partial score exists
          const ansType = String(asmData?.answer_type || asmData?.payload?.answer_type || '').toLowerCase();
          const isTypingVocab = /typing|recall|write|spell|fill/i.test(ansType);
          const isRecognitionVocab = /mcq|recognition|multiple_choice|choice/.test(ansType)
            || answers.some(a => /mcq|recognition|multiple_choice/.test(String(a.question_type_snapshot || '').toLowerCase()))
            || (!isTypingVocab && partial === 0);
          if (isRecognitionVocab) {
            const partialRow = document.getElementById('card-filter-partial');
            if (partialRow) partialRow.style.display = 'none';
          }
        }

        // Batch Champion Crown Check (King / Queen per batch, scoped strictly to active batch students)
        try {
          if (targetStudentId) {
            const supabase = await getSupabase();
            let batchId = resolvedBatchId;
            if (!batchId) {
              const { data: stData } = await supabase.from('students').select('batch_id').eq('id', targetStudentId).maybeSingle();
              batchId = stData?.batch_id || null;
            }
            if (batchId) {
              const { data: batchStudents } = await supabase
                .from('students')
                .select('id, name, gender, is_active, is_repeat, program_status')
                .eq('batch_id', batchId)
                .eq('is_active', true)
                .is('deleted_at', null);

              // Dual defensive filter: strictly exclude INACTIVE and REPEAT students
              const activeBatchStudents = (batchStudents || []).filter(
                s => s.is_active === true && s.is_repeat !== true && String(s.program_status || '').toUpperCase() !== 'INACTIVE'
              );
              const activeBatchIds = activeBatchStudents.map(s => s.id);

              if (activeBatchIds.length > 0) {
                const fetchAllChampAttempts = async () => {
                  const out = [];
                  const PAGE = 1000;
                  for (let from = 0; from < 20000; from += PAGE) {
                    const { data: page, error: pErr } = await supabase
                      .from('attempts')
                      .select('student_id, test_id, percentage, effective_score, is_remedial_unlocked, tests(class_id)')
                      .in('student_id', activeBatchIds)
                      .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded'])
                      .order('id', { ascending: true })
                      .range(from, from + PAGE - 1);
                    if (pErr || !Array.isArray(page) || page.length === 0) break;
                    out.push(...page);
                    if (page.length < PAGE) break;
                  }
                  return out;
                };
                const [bAtts, { data: bManual }] = await Promise.all([
                  fetchAllChampAttempts(),
                  supabase
                    .from('student_academic_assessments')
                    .select('student_id, step_level, subject_code, assessment_key, percentage')
                    .in('student_id', activeBatchIds)
                    .limit(5000)
                ]);

                // Fixed batch denominator: missing test/item counts as 0%
                const allBatchItemKeys = new Set();
                const scoresByStu = new Map();
                activeBatchStudents.forEach(s => scoresByStu.set(s.id, new Map()));

                (bAtts || []).forEach(a => {
                  if (!a.test_id) return;
                  const k = `c:${a.test_id}`;
                  allBatchItemKeys.add(k);
                  const rawPct = a.effective_score != null ? Number(a.effective_score) : Number(a.percentage || 0);
                  const effPct = Math.min(100, Math.max(0, a.is_remedial_unlocked ? Math.min(rawPct, 60.0) : rawPct));
                  const stuMap = scoresByStu.get(a.student_id);
                  if (stuMap && (!stuMap.has(k) || effPct > stuMap.get(k))) stuMap.set(k, effPct);
                });

                (bManual || []).forEach(g => {
                  if (g.percentage == null) return;
                  const k = `m:${g.step_level ?? 0}:${String(g.subject_code || 'gen').toUpperCase()}:${String(g.assessment_key || '').toUpperCase()}`;
                  allBatchItemKeys.add(k);
                  const pct = Math.min(100, Math.max(0, Number(g.percentage)));
                  const stuMap = scoresByStu.get(g.student_id);
                  if (stuMap && (!stuMap.has(k) || pct > stuMap.get(k))) stuMap.set(k, pct);
                });

                const batchDenom = allBatchItemKeys.size;
                const ranked = batchDenom > 0 ? activeBatchStudents.map(s => {
                  const stuMap = scoresByStu.get(s.id);
                  let sumPct = 0;
                  stuMap.forEach(v => { sumPct += v; });
                  const avgPct = sumPct / batchDenom;
                  const base = extractCleanStudentBase(s.name);
                  const effG = getEffectiveStudentGender(base, s.gender);
                  return { id: s.id, base, effG, avgPct, doneCount: stuMap.size, classCount: batchDenom };
                }).filter(s => s.doneCount > 0 && s.avgPct > 0)
                  .sort((a, b) => {
                    if (b.avgPct !== a.avgPct) return b.avgPct - a.avgPct;
                    if (b.doneCount !== a.doneCount) return b.doneCount - a.doneCount;
                    return a.base.localeCompare(b.base, undefined, { sensitivity: 'base' });
                  }) : [];

                const topMale = ranked.find(s => s.effG === 'male') || null;
                const topFemale = ranked.find(s => s.effG === 'female') || null;
                const isKing = Boolean(topMale && topMale.id === targetStudentId);
                const isQueen = Boolean(topFemale && topFemale.id === targetStudentId);
                const isChampion = isKing || isQueen;

                const crownBadgeEl = document.getElementById('result-crown-badge');
                if (crownBadgeEl) {
                  crownBadgeEl.classList.remove('is-king', 'is-queen');
                  crownBadgeEl.classList.toggle('hidden', !isChampion);
                  if (isChampion) {
                    crownBadgeEl.innerHTML = getSvgIcon(isQueen ? 'crown-queen' : 'crown-king', isQueen ? 30 : 28);
                    crownBadgeEl.classList.add(isQueen ? 'is-queen' : 'is-king');
                    hydrateAvatarCrown(crownBadgeEl, document.getElementById('result-avatar-img'));
                  } else {
                    clearAvatarCrownAnchor(crownBadgeEl);
                  }
                }
                if (nameLabel && studentFullName) {
                  const prefix = isChampion ? (studentEffGender === 'male' ? 'King ' : (studentEffGender === 'female' ? 'Queen ' : '')) : (studentEffGender === 'male' ? 'Mr. ' : (studentEffGender === 'female' ? 'Miss ' : ''));
                  nameLabel.innerHTML = renderSmartStudentName(studentBaseName, { prefix, nickname: studentNickname });
                }
              }
            }
          }
        } catch(_) {}

        // Smart Next Milestone Action
        await renderSmartNextAction(attempt, answers, pct);

        // Clickable Summary Pills: jump into answer breakdown filtered
        document.getElementById('card-filter-correct')?.addEventListener('click', () => openBreakdownWithFilter('correct'));
        document.getElementById('card-filter-partial')?.addEventListener('click', () => openBreakdownWithFilter('partial'));
        document.getElementById('card-filter-wrong')?.addEventListener('click', () => openBreakdownWithFilter('incorrect'));
        document.getElementById('result-points-box')?.addEventListener('click', () => openBreakdownWithFilter('all'));
        document.getElementById('done-answers-modal-btn')?.addEventListener('click', closeAnswersModal);
        const answersModalEl = document.getElementById('answers-section');
        if (answersModalEl) {
          answersModalEl.addEventListener('click', (e) => {
            if (e.target === answersModalEl) closeAnswersModal();
          });
        }

        // FEATURE 9: Tutor note card (narrative_report support)
        if (attempt.narrative_report) {
          const heroSection = document.querySelector('.result-hero');
          if (heroSection && !document.getElementById('ai-narrative-card')) {
            const narrativeHtml = `
              <div id="ai-narrative-card" style="background:var(--clr-surface-2); border:1px solid var(--clr-border); border-radius:10px; padding:10px; margin:0; max-width:100%; text-align:left; box-sizing:border-box;">
                <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--primary-tactical); text-transform:uppercase; letter-spacing:0.06em; margin-bottom:5px;">${getSvgIcon('edit', 12)} Tutor Note</div>
                <p style="font-size:12px; color:var(--clr-text-2); line-height:1.55; margin:0;">${escapeHtml(attempt.narrative_report).replace(/\n/g, '<br>')}</p>
              </div>
            `;
            heroSection.insertAdjacentHTML('beforeend', narrativeHtml);
          }
        }

        // Render answer breakdown
        renderAnswers(answers, asmData);


        // Attempt history (all attempts for this test)
        if (testId) {
          try {
            const allAttempts = await fetchAllStudentAttempts(targetStudentId);
            const thisTestAttempts = allAttempts
              .filter(a => (a.test_id || a.Test_id) === testId && ['submitted','auto_submitted','SUBMITTED','AUTO_SUBMITTED'].includes(a.status))
              .sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at));

            if (thisTestAttempts.length > 1) {
              renderAttemptHistory(thisTestAttempts, attemptId);
            }
          } catch (histErr) {
            console.warn('Could not load attempt history:', histErr);
          }
        }


        // Wire up Try Again button with V1 test_id
        const tryAgainBtn = document.getElementById('try-again-btn');
        const asmStatus = (asmData?.status || 'PUBLISHED').toUpperCase();
        const isPublished = (asmStatus === 'PUBLISHED' || asmStatus === 'ACTIVE');

        if (tryAgainBtn) {
          tryAgainBtn.style.display = 'none';
        }

        // Setup complete: If arriving from fresh submit (?analyzing=1), show step-by-step analysis before unveiling score
        const loadingEl = document.getElementById('result-loading');
        const contentEl = document.getElementById('result-content');
        if (urlParams.get('analyzing') === '1' && Array.isArray(answers) && answers.length > 0) {
          if (loadingEl) loadingEl.classList.add('hidden');
          await new Promise((resolve) => {
            const items = answers.map((r, i) => {
              const s = typeof r?.question_snapshot === 'string'
                ? (() => { try { return JSON.parse(r.question_snapshot); } catch (_) { return {}; } })()
                : (r?.question_snapshot || {});
              const lbl = String(s?.topic_snapshot || r?.topic_snapshot || s?.stage_label || s?.question_text || r?.question_snapshot || `Question ${i + 1}`).trim();
              return `${i + 1}. ${lbl}`;
            });
            const overlay = document.createElement('div');
            overlay.id = 'submit-analysis-overlay';
            overlay.className = 'submit-analysis-overlay';
            overlay.innerHTML = `
              <div class="submit-analysis-card">
                <div class="submit-analysis-hdr">
                  <span>ANALYZING YOUR ANSWERS</span>
                  <span class="submit-analysis-pct" id="submit-analysis-pct">1%</span>
                </div>
                <div class="submit-analysis-track">
                  <div class="submit-analysis-fill" id="submit-analysis-fill"></div>
                </div>
                <div class="submit-analysis-status" id="submit-analysis-status">Checking question responses...</div>
                <ul class="submit-analysis-list${items.length > 12 ? ' is-two-col' : ''}">
                  ${items.map((lbl, i) => `<li class="submit-analysis-row" data-step-idx="${i}"><span class="submit-analysis-row-label">${escapeHtml(lbl)}</span><span class="submit-analysis-row-badge">•</span></li>`).join('')}
                </ul>
              </div>
            `;
            document.body.appendChild(overlay);
            const pctEl = document.getElementById('submit-analysis-pct');
            const fillEl = document.getElementById('submit-analysis-fill');
            const statusEl = document.getElementById('submit-analysis-status');
            const rowEls = Array.from(overlay.querySelectorAll('.submit-analysis-row'));
            const stageColorFor = (p) => {
              if (p >= 80) return 'var(--grade-a, #22c55e)';
              if (p >= 60) return 'var(--grade-b, #0d9488)';
              if (p >= 40) return 'var(--grade-c, #b58900)';
              if (p >= 20) return 'var(--grade-d, #f47c2d)';
              return 'var(--grade-e, #ef4444)';
            };
            let step = 0;
            const tick = () => {
              const pct = Math.min(100, Math.round(((step + 1) / items.length) * 100));
              if (pctEl) pctEl.textContent = `${pct}%`;
              if (fillEl) {
                fillEl.style.width = `${pct}%`;
                fillEl.style.backgroundColor = stageColorFor(pct);
              }
              rowEls.forEach((el, idx) => {
                const badge = el.querySelector('.submit-analysis-row-badge');
                if (idx < step || pct >= 100) {
                  el.classList.remove('is-active');
                  el.classList.add('is-done');
                  if (badge) badge.textContent = '✓';
                } else if (idx === step) {
                  el.classList.add('is-active');
                  el.classList.remove('is-done');
                  if (badge) badge.textContent = '⏳';
                }
              });
              if (step >= items.length - 1) {
                if (statusEl) statusEl.textContent = 'Score ready!';
                setTimeout(() => { overlay.remove(); resolve(); }, 300);
                return;
              }
              step += 1;
              setTimeout(tick, Math.max(90, Math.min(180, Math.round(1600 / items.length))));
            };
            tick();
          });
        }
        if (loadingEl) loadingEl.classList.add('hidden');
        if (contentEl) contentEl.classList.remove('hidden');

        // Launch unified top-to-bottom sequential cascade animation
        await runResultEntranceSequence({
          targetPct: pct,
          rawPct,
          rawGrade,
          rawGradeColor,
          rawStatusText: getAchievementStatus(rawGrade, rawPct, testPassMin),
          finalStatusText: getAchievementStatus(grade, pct, testPassMin),
          grade,
          isRemedial,
          correctCount: correct,
          partialCount: partial,
          wrongCount: wrong,
          formattedPoints,
          gradeColor,
          rgbColor,
          currentTier,
          isGradeSOr100
        });

      } catch(e) {
        showToast('Failed to load results: ' + e.message, 'error');
        document.getElementById('result-loading').innerHTML = `
          <div class="empty-state__icon" style="color:var(--grade-e, #ef4444);"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg></div>
          <h3>Could not load results</h3>
          <p class="text-muted">${escapeHtml(e.message)}</p>
          <a href="lobby.html" onclick="try{sessionStorage.setItem('topscore_return_to_classroom','1')}catch(_){}" class="btn btn-primary mt-4">Back to Class</a>
        `;
      }
    }

    function renderAttemptHistory(attempts, currentAttemptId) {
      // Create or find history container inside modal scroll body so it never stretches the zero-scroll main screen
      let histSection = document.getElementById('attempt-history-section');
      if (!histSection) {
        histSection = document.createElement('div');
        histSection.id = 'attempt-history-section';
        histSection.style.cssText = 'max-width:680px;margin:0 auto 1.25rem auto;';
        const listContainer = document.getElementById('answers-list-container');
        if (listContainer) {
          listContainer.parentNode.insertBefore(histSection, listContainer);
        }
      }

      const maxPct = attempts.length > 0 ? Math.max(...attempts.map(x => parseFloat(x.percentage || 0))) : 0;
      const bestAttempt = attempts.find(x => parseFloat(x.percentage || 0) === maxPct);

      const curAtt = attempts.find(x => x.id === currentAttemptId) || attempts[0] || null;
      const histPassMin = resolveResultPassThreshold(curAtt, curAtt?.tests);
      const rows = attempts.map(a => {
        const apct = parseFloat(a.percentage || 0).toFixed(1);
        const isRem = Boolean(a.is_remedial_unlocked || a.is_remedial);
        const isForg = Boolean(a.is_forgiven);
        const rowPassMin = resolveResultPassThreshold(a, curAtt?.tests) || histPassMin;
        const ag = typeof calculateGrade === 'function'
          ? calculateGrade(parseFloat(apct), { passThreshold: rowPassMin })
          : getGrade(parseFloat(apct), { passThreshold: rowPassMin });
        const isThis = a.id === currentAttemptId;
        const isBestRow = (a.is_best_score && parseFloat(a.percentage || 0) === maxPct) || (maxPct > 0 && a.id === bestAttempt?.id);
        const dateStr = a.submitted_at ? new Date(a.submitted_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
        const aTheme = (typeof getGradeTheme === 'function' ? getGradeTheme(ag, false) : null) || GRADE_PALETTE[ag] || GRADE_PALETTE['★'] || GRADE_PALETTE.E;
        const isGradeS = (ag === '★' || ag === 'S' || ag === 'STAR');
        const displayGrade = isGradeS ? '★' : ag;
        const pctColor = getGradeColorByScore(parseFloat(apct), { passThreshold: rowPassMin });
        const gradeColor = isGradeS ? (TOPSCORE_COLORS.LEGEND_GIMMICK || TOPSCORE_COLORS.STAR) : (aTheme.hex || aTheme.color);

        return `
          <tr style="${isThis ? 'background:var(--clr-surface-2, var(--tier-surface, #f2f2f2));' : ''}">
            <td style="padding:8px 10px;font-size:12px;color:var(--clr-text-3);">${escapeHtml(dateStr)}</td>
            <td style="padding:8px 10px;font-weight:var(--fw-strong);color:${pctColor};">${apct}%</td>
            <td style="padding:8px 10px;text-align:center;">
              <span style="font-weight:var(--fw-strong);font-size:14px;color:${gradeColor};">${displayGrade}</span>
            </td>
            <td style="padding:8px 10px;">
              ${isBestRow ? `<span style="font-size:12px;font-weight:var(--fw-strong);color:${TOPSCORE_COLORS.A};">Best</span>` : ''}
              ${isThis ? '<span style="font-size:12px;color:var(--quad-c);">&larr; This attempt</span>' : `<a href="result.html?attempt_id=${escapeHtml(a.id)}" style="font-size:12px;color:var(--clr-text-3);text-decoration:underline;">View</a>`}
            </td>
          </tr>
        `;
      }).join('');

      histSection.innerHTML = `
        <div style="background:var(--clr-surface-1,rgba(30,41,59,0.8));border:1px solid var(--clr-border-subtle,rgba(255,255,255,0.08));border-radius:10px;padding:10px;margin-bottom:10px;">
          <h3 style="font-size:16px;font-weight:var(--fw-strong);color:var(--clr-text-1);margin:0 0 10px;text-transform:uppercase;letter-spacing:0.04em;">Attempt History</h3>
          <div class="table-responsive" style="max-height:280px;overflow-y:auto;overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;">
              <thead>
                <tr style="border-bottom:2px solid var(--clr-border-subtle, rgba(255, 255, 255, 0.28));">
                  <th style="padding:8px 10px;font-size:12px;color:var(--clr-text-1);text-align:left;font-weight:var(--fw-strong);text-transform:uppercase;letter-spacing:0.05em;position:sticky;top:0;z-index:10;background:var(--clr-surface-3);box-shadow:0 1px 0 var(--clr-border-subtle);">DATE</th>
                  <th style="padding:8px 10px;font-size:12px;color:var(--clr-text-1);text-align:left;font-weight:var(--fw-strong);text-transform:uppercase;letter-spacing:0.05em;position:sticky;top:0;z-index:10;background:var(--clr-surface-3);box-shadow:0 1px 0 var(--clr-border-subtle);">SCR</th>
                  <th style="padding:8px 10px;font-size:12px;color:var(--clr-text-1);text-align:left;font-weight:var(--fw-strong);text-transform:uppercase;letter-spacing:0.05em;position:sticky;top:0;z-index:10;background:var(--clr-surface-3);box-shadow:0 1px 0 var(--clr-border-subtle);">GRADE</th>
                  <th style="padding:8px 10px;font-size:12px;color:var(--clr-text-1);text-align:left;font-weight:var(--fw-strong);text-transform:uppercase;letter-spacing:0.05em;position:sticky;top:0;z-index:10;background:var(--clr-surface-3);box-shadow:0 1px 0 var(--clr-border-subtle);">ACTION</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      `;
    }

    function animateCount(el, target, isRemedial = false, onComplete, fromVal = 0, duration = 1100) {
      const startTime = performance.now();
      function step(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        const current = fromVal + ease * (target - fromVal);
        el.textContent = (target % 1 === 0 && fromVal % 1 === 0 ? Math.round(current) : current.toFixed(1)) + '%';
        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          const finalVal = (target % 1 === 0 ? Math.round(target) : target.toFixed(1)) + '%';
          el.textContent = finalVal;
          if (typeof onComplete === 'function') onComplete();
        }
      }
      requestAnimationFrame(step);
    }

    async function runResultEntranceSequence({
      targetPct,
      rawPct = targetPct,
      rawGrade = null,
      rawGradeColor = null,
      rawStatusText = '',
      finalStatusText = '',
      grade,
      isRemedial,
      correctCount,
      partialCount,
      wrongCount,
      formattedPoints,
      gradeColor,
      rgbColor,
      currentTier,
      isGradeSOr100
    }) {
      const resolvedRgb = rgbColor || (TOPSCORE_COLORS && TOPSCORE_COLORS[`${isGradeSOr100 ? 'STAR' : (grade === '★' ? 'STAR' : grade)}_RGB`]) || '0, 192, 0';
      const resolvedTier = currentTier || (isGradeSOr100 ? '★' : grade);
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Immediate reveal if user prefers reduced motion
      if (prefersReducedMotion) {
        document.querySelectorAll('.cascade-item, .cascade-metric-row, .cascade-btn-item').forEach(el => {
          el.classList.add('cascade-revealed');
        });
        const pctEl = document.getElementById('result-percentage');
        if (pctEl) {
          const finalVal = (targetPct % 1 === 0 ? Math.round(targetPct) : targetPct.toFixed(1)) + '%';
          pctEl.textContent = finalVal;
        }
        const gradeValEl = document.getElementById('result-grade-val');
        if (gradeValEl) {
          gradeValEl.classList.remove('grade-delayed');
          gradeValEl.classList.add('grade-revealed');
        }
        const gradeBox = document.getElementById('result-grade-box');
        if (gradeBox) gradeBox.classList.add('box-stamped');
        const correctEl = document.getElementById('res-correct');
        if (correctEl) correctEl.textContent = correctCount;
        const partialEl = document.getElementById('res-partial');
        if (partialEl) partialEl.textContent = partialCount;
        const wrongEl = document.getElementById('res-wrong');
        if (wrongEl) wrongEl.textContent = wrongCount;
        const pointsEl = document.getElementById('res-points');
        if (pointsEl) pointsEl.textContent = formattedPoints;
        launchBgParticles(grade);
        activateTierGlow(gradeColor, resolvedRgb, resolvedTier, isGradeSOr100);
        return;
      }

      // Safety fallback: ensure all elements become visible even if unexpected error happens
      const safetyTimeout = setTimeout(() => {
        document.querySelectorAll('.cascade-item, .cascade-metric-row, .cascade-btn-item').forEach(el => {
          el.classList.add('cascade-revealed');
        });
        const gradeValEl = document.getElementById('result-grade-val');
        if (gradeValEl) {
          gradeValEl.classList.remove('grade-delayed');
          gradeValEl.classList.add('grade-revealed');
        }
        launchBgParticles(grade);
        activateTierGlow(gradeColor, resolvedRgb, resolvedTier, isGradeSOr100);
      }, 5000);

      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

      function countUp(el, target, duration = 300, isFloat = false) {
        if (!el) return;
        const numTarget = Number(target);
        if (isNaN(numTarget) || numTarget === 0) {
          el.textContent = isFloat ? '0.0' : '0';
          return;
        }
        const start = performance.now();
        function step(now) {
          const elapsed = now - start;
          const p = Math.min(elapsed / duration, 1);
          const ease = 1 - Math.pow(1 - p, 3);
          const current = ease * numTarget;
          el.textContent = isFloat ? current.toFixed(1) : Math.round(current);
          if (p < 1) requestAnimationFrame(step);
          else el.textContent = target;
        }
        requestAnimationFrame(step);
      }

      // Step 1: Student Identity Card cascades in from top
      const idCard = document.getElementById('result-identity-card');
      if (idCard) idCard.classList.add('cascade-revealed');
      await sleep(180);

      // Step 2: Test Title cascades in
      const titleCard = document.getElementById('result-Test-name-container');
      if (titleCard) titleCard.classList.add('cascade-revealed');
      await sleep(180);

      // Step 3: Metrics Table container cascades in
      const compositeCard = document.getElementById('result-metrics-composite-card') || document.getElementById('result-metrics-bar');
      if (compositeCard) compositeCard.classList.add('cascade-revealed');
      document.querySelectorAll('#result-metrics-bar .cascade-metric-row').forEach(r => r.classList.add('cascade-revealed'));
      await sleep(100);

      // Metric Row 1: CORRECT
      const rowCorrect = document.getElementById('card-filter-correct');
      if (rowCorrect) {
        rowCorrect.classList.add('cascade-revealed');
        countUp(document.getElementById('res-correct'), correctCount, 260);
      }
      await sleep(120);

      // Metric Row 2: PARTIAL
      const rowPartial = document.getElementById('card-filter-partial');
      if (rowPartial) {
        rowPartial.classList.add('cascade-revealed');
        countUp(document.getElementById('res-partial'), partialCount, 260);
      }
      await sleep(120);

      // Metric Row 3: INCORRECT
      const rowWrong = document.getElementById('card-filter-wrong');
      if (rowWrong) {
        rowWrong.classList.add('cascade-revealed');
        countUp(document.getElementById('res-wrong'), wrongCount, 260);
      }
      await sleep(140);

      // Metric Row 4: POINTS
      const rowPoints = document.getElementById('result-points-box');
      if (rowPoints) {
        rowPoints.classList.add('cascade-revealed');
        const isFloat = String(formattedPoints).includes('.');
        countUp(document.getElementById('res-points'), formattedPoints, 320, isFloat);
      }
      await sleep(180);

      // Step 4: Dual Score & Grade Card cascades in
      const scoreGradeCard = document.getElementById('result-score-grade-card');
      if (scoreGradeCard) scoreGradeCard.classList.add('cascade-revealed');
      await sleep(100);

      // Score starts at 0% and counts up
      const pctEl = document.getElementById('result-percentage');
      const gradeValEl = document.getElementById('result-grade-val');
      const gradeBox = document.getElementById('result-grade-box');
      const gradeStamp = document.getElementById('result-grade-stamp');
      const scoreBoxEl = document.getElementById('result-score-box') || document.querySelector('.score-grade-box.score-box');
      const evalCard = document.getElementById('result-motivation-msg');
      const predEl = document.getElementById('result-predicate-text');

      const showRemedialTransition = Boolean(isRemedial && rawPct > targetPct && rawGrade);

      if (showRemedialTransition) {
        const finalGradeHtml = gradeValEl ? gradeValEl.innerHTML : grade;
        const finalGradeStyle = gradeValEl ? gradeValEl.style.cssText : '';
        const isRawStar = rawPct >= 100 || rawGrade === '★' || rawGrade === 'S';

        // Stage 1: Count up to Raw Score & show Raw Grade/Predicate
        if (gradeValEl) {
          gradeValEl.textContent = isRawStar ? '★' : rawGrade;
          gradeValEl.style.cssText = `font-family:'Inter', sans-serif !important;font-weight:var(--fw-strong) !important;font-size:20px !important;line-height:1 !important;color:${rawGradeColor || gradeColor} !important;-webkit-text-fill-color:${rawGradeColor || gradeColor} !important;text-shadow:none !important;`;
        }
        await new Promise(resolve => animateCount(pctEl, rawPct, false, () => resolve(), 0, 950));

        if (gradeValEl) {
          gradeValEl.classList.remove('grade-delayed');
          gradeValEl.classList.add('grade-revealed');
        }
        if (gradeBox) gradeBox.classList.add('box-stamped');
        if (predEl && rawStatusText) predEl.textContent = rawStatusText;
        if (evalCard) {
          evalCard.style.display = 'flex';
          evalCard.classList.remove('hidden');
          evalCard.classList.add('cascade-revealed');
        }

        // Stage 2: Temporary -20% Remedial Penalty Indicator (removed after transition)
        let tempPill = null;
        if (scoreBoxEl) {
          tempPill = document.createElement('span');
          tempPill.id = 'temp-remedial-deduct';
          tempPill.textContent = 'REMEDIAL -20%';
          tempPill.style.cssText = 'display:block;font-size:12px;font-weight:var(--fw-strong);color:var(--grade-d, #f47c2d);margin-top:4px;letter-spacing:0.04em;opacity:0;transition:opacity 0.25s ease;';
          scoreBoxEl.appendChild(tempPill);
          requestAnimationFrame(() => { if (tempPill) tempPill.style.opacity = '1'; });
        }
        await sleep(850);

        // Stage 3: Count down to Final Score & shift Grade/Color/Predicate
        await new Promise(resolve => animateCount(pctEl, targetPct, false, () => resolve(), rawPct, 700));

        if (gradeValEl) {
          gradeValEl.innerHTML = finalGradeHtml;
          gradeValEl.style.cssText = finalGradeStyle;
        }
        if (gradeStamp) {
          gradeStamp.classList.add('stamped');
        }
        if (predEl && finalStatusText) predEl.textContent = finalStatusText;
        if (tempPill) {
          tempPill.style.opacity = '0';
          setTimeout(() => tempPill.remove(), 260);
        }

        launchBgParticles(grade);
        activateTierGlow(gradeColor, resolvedRgb, resolvedTier, isGradeSOr100);
      } else {
        await new Promise(resolve => {
          animateCount(pctEl, targetPct, isRemedial, () => resolve());
        });

        // Step 5: The EXACT moment score count-up finishes -> Grade Stamp Impact & SURPRISE TIER IGNITION!
        if (gradeValEl) {
          gradeValEl.classList.remove('grade-delayed');
          gradeValEl.classList.add('grade-revealed');
        }
        if (gradeBox) {
          gradeBox.classList.add('box-stamped');
        }
        if (gradeStamp) {
          gradeStamp.classList.add('stamped');
        }

        // SURPRISE EFFECT: Ignite Tier Glow & Launch Particles at this exact moment!
        launchBgParticles(grade);
        activateTierGlow(gradeColor, resolvedRgb, resolvedTier, isGradeSOr100);

        if (isGradeSOr100 || targetPct >= 100) {
          launchConfetti();
        }

        // Step 6: 280ms after Grade Stamp -> Evaluation Word Card reveals
        await sleep(280);
        if (evalCard) {
          evalCard.style.display = 'flex';
          evalCard.classList.remove('hidden');
          evalCard.classList.add('cascade-revealed');
        }
      }

      // Step 7: 220ms after Evaluation Word Card -> Action Buttons reveal in sequence
      await sleep(220);
      const actionsWrap = document.getElementById('result-actions-container') || document.querySelector('.result-action-buttons-wrap');
      if (actionsWrap) actionsWrap.classList.add('cascade-revealed');

      const smartNext = document.getElementById('smart-next-action-container');
      if (smartNext) smartNext.classList.add('cascade-revealed');
      await sleep(120);

      const backBtn = document.getElementById('back-dashboard-btn');
      if (backBtn) backBtn.classList.add('cascade-revealed');

      activateTierGlow(gradeColor, resolvedRgb, resolvedTier, isGradeSOr100);
      clearTimeout(safetyTimeout);
    }

    // Wire up Modal Close Trigger
    document.getElementById('done-answers-modal-btn')?.addEventListener('click', closeAnswersModal);

    // Close on backdrop click (outside card)
    document.getElementById('answers-section')?.addEventListener('click', (e) => {
      if (e.target.id === 'answers-section') {
        closeAnswersModal();
      }
    });

    // Close on Escape key
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAnswersModal();
      }
    });

    async function renderProjectTaskResult() {
      const projectCode = urlParams.get('project') || '3SPK-P1-INTERVIEW';
      const stepKey = urlParams.get('step') || '';
      const studentId = urlParams.get('student_id') || session?.student_id;
      const inst = String(urlParams.get('inst') || session?.institution_name || 'CEC').trim().toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
      const stepTitles = {
        passion_5w1h: 'Task 1 — Passion & Ambition',
        cv_maker: 'Task 2 — CV Maker',
        cover_letter: 'Task 3 — Cover Letter',
        interview_prep: 'Task 4 — Interview Prep'
      };
      const nextStepMap = {
        passion_5w1h: { key: 'cv_maker', label: 'NEXT TASK: CV MAKER' },
        cv_maker: { key: 'cover_letter', label: 'NEXT TASK: COVER LETTER' },
        cover_letter: { key: 'interview_prep', label: 'NEXT TASK: INTERVIEW PREP' },
        interview_prep: null
      };
      const fiveWKeys = ['what', 'why', 'where', 'who', 'when', 'how'];
      const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

      document.documentElement.setAttribute('data-institution', inst);
      document.documentElement.setAttribute('data-theme', 'light');
      document.getElementById('loading-overlay')?.classList.add('hidden');
      document.getElementById('loading-state')?.classList.add('hidden');
      document.getElementById('result-loading')?.classList.add('hidden');
      document.getElementById('result-content')?.classList.remove('hidden');

      let rec = null;
      try {
        const sb = await getSupabase();
        const { data } = await sb
          .from('student_projects')
          .select('step_key, status, content_json, ai_score, ai_feedback, tutor_notes, updated_at')
          .eq('student_id', studentId)
          .eq('project_code', projectCode)
          .eq('step_key', stepKey)
          .maybeSingle();
        rec = data || null;
      } catch (_) {}

      const fb = rec?.ai_feedback || {};
      const score = Math.max(0, Math.min(100, Math.round(Number(rec?.ai_score ?? fb?.score ?? 0))));
      const passMin = 60;
      const gradeLetter = typeof calculateGrade === 'function' ? calculateGrade(score, { passThreshold: passMin }) : (score >= 87 ? 'A' : score >= 74 ? 'B' : score >= 60 ? 'C' : score >= 30 ? 'D' : 'E');
      const isGradeSOr100 = (score >= 100 || gradeLetter === '★' || gradeLetter === 'S' || gradeLetter === 'STAR');
      const currentTier = isGradeSOr100 ? '★' : gradeLetter;
      const gKey = isGradeSOr100 ? 'star' : (['A', 'B', 'C', 'D', 'E'].includes(gradeLetter) ? gradeLetter.toLowerCase() : 'e');
      const predicate = typeof getAchievementStatus === 'function' ? getAchievementStatus(gradeLetter) : (score >= 87 ? 'EXCELLENT' : score >= 74 ? 'VERY GOOD' : score >= 60 ? 'GOOD' : score >= 30 ? 'ENOUGH' : 'LESS');
      const rootStyles = getComputedStyle(document.documentElement);
      const resolvedGradeHex = rootStyles.getPropertyValue(`--grade-${isGradeSOr100 ? 'a' : gKey}`).trim() || getGradeColor(gradeLetter);
      const gradeColor = `var(--grade-${isGradeSOr100 ? 'a' : gKey})`;
      const rgbColor = rootStyles.getPropertyValue(`--grade-${isGradeSOr100 ? 'a' : gKey}-rgb`).trim()
        || (TOPSCORE_COLORS && TOPSCORE_COLORS[`${isGradeSOr100 ? 'A' : gradeLetter}_RGB`])
        || (() => {
          let c = String(resolvedGradeHex || '#EA580C').replace('#', '');
          if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
          const n = parseInt(c, 16);
          return isNaN(n) ? '234, 88, 12' : `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
        })();

      // 1. Populate Shared Student Identity Card (.person-bento-card)
      const stuName = session?.student_name || 'Student';
      const nameEl = document.getElementById('result-student-name-label');
      if (nameEl) nameEl.textContent = stuName;
      const metaProg = document.getElementById('meta-prog');
      if (metaProg) metaProg.textContent = session?.program_name || (inst === 'TOP' ? 'TOP' : 'CAMP');
      const metaBatch = document.getElementById('meta-batch');
      if (metaBatch) metaBatch.textContent = session?.batch_name || '';
      const dobEl = document.getElementById('result-hero-dob');
      if (dobEl) dobEl.textContent = session?.dob || session?.date_of_birth || '—';
      const ageEl = document.getElementById('result-hero-age');
      if (ageEl) ageEl.textContent = session?.age ? `${session.age} Yrs` : '—';
      const relEl = document.getElementById('result-hero-rel');
      if (relEl) relEl.textContent = session?.religion || '—';
      const adrEl = document.getElementById('result-hero-adr');
      if (adrEl) adrEl.textContent = session?.address || [session?.city, session?.province].filter(Boolean).join(', ') || '—';
      const initEl = document.getElementById('result-avatar-initial');
      const imgEl = document.getElementById('result-avatar-img');
      const initials = stuName.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || 'S';
      if (initEl) initEl.textContent = initials;
      if (imgEl && session?.photo_url) {
        imgEl.src = session.photo_url;
        imgEl.setAttribute('referrerpolicy', 'no-referrer');
        imgEl.classList.remove('hidden');
        if (initEl) initEl.classList.add('hidden');
      }

      // 2. Populate Shared Test Title Card
      const typeRow = document.getElementById('result-test-type-row');
      const topicRow = document.getElementById('result-test-topic-row');
      if (typeRow) typeRow.textContent = 'INTERVIEW PROJECT';
      if (topicRow) topicRow.textContent = stepTitles[stepKey] || 'Speaking Task';

      // 3. Populate Shared Dynamic Metrics Table (#result-metrics-bar)
      const metricsBarEl = document.getElementById('result-metrics-bar');
      const detected = fb?.detected_5w1h || null;
      const metricColorFor = (pct) => {
        const g = typeof calculateGrade === 'function' ? calculateGrade(pct, { passThreshold: passMin }) : (pct >= 87 ? 'A' : pct >= 74 ? 'B' : pct >= 60 ? 'C' : pct >= 30 ? 'D' : 'E');
        const gk = (g === '★' || g === 'S') ? 'star' : (['A', 'B', 'C', 'D', 'E'].includes(g) ? g.toLowerCase() : 'e');
        return `var(--grade-${gk})`;
      };
      const to25 = (raw) => {
        const n = Number(raw);
        if (Number.isNaN(n)) return Math.max(1, Math.min(25, Math.round(score / 4)));
        return Math.max(1, Math.min(25, Math.round(n > 25 ? n / 4 : n)));
      };
      const rows = [];
      if (fb?.grammar_score != null || fb?.vocabulary_score != null || fb?.coherence_score != null) {
        const voc25 = to25(fb?.vocabulary_score ?? score);
        const grm25 = to25(fb?.grammar_score ?? score);
        const coh25 = to25(fb?.coherence_score ?? score);
        const taskResp25 = to25(fb?.task_response_score ?? fb?.content_score ?? score);
        const total25Sum = Math.min(100, voc25 + grm25 + coh25 + taskResp25);
        rows.push({ lbl: 'VOCABULARY', val: `${voc25} / 25`, color: metricColorFor(voc25 * 4) });
        rows.push({ lbl: 'GRAMMAR', val: `${grm25} / 25`, color: metricColorFor(grm25 * 4) });
        rows.push({ lbl: 'TASK RESPONSE (5W1H)', val: `${taskResp25} / 25`, color: metricColorFor(taskResp25 * 4) });
        rows.push({ lbl: 'COHERENCE & COHESION', val: `${coh25} / 25`, color: metricColorFor(coh25 * 4) });
        rows.push({ lbl: 'TOTAL POINTS', val: `${total25Sum} / 100`, color: metricColorFor(total25Sum) });
      } else {
        rows.push({ lbl: 'TOTAL POINTS', val: `${score} / 100`, color: gradeColor });
      }

      // Wire detailed feedback modal (#answers-section)
      const openProjectFeedbackModal = () => {
        const modal = document.getElementById('answers-section');
        const listEl = document.getElementById('answers-list-container');
        if (!modal || !listEl) return;
        const lines = [];
        if (fb?.summary) lines.push(`<div style="background:#f8fafc;border-radius:10px;padding:10px;border-left:4px solid var(--grade-a);"><strong>Professional Summary:</strong><div style="margin-top:4px;">${esc(fb.summary)}</div></div>`);
        const submittedText = String(rec?.content_json?.text || rec?.content_json?.fullText || '').trim();
        if (submittedText) lines.push(`<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:10px;"><strong>Your Submission:</strong><div style="margin-top:4px;white-space:pre-wrap;">${esc(submittedText)}</div></div>`);
        if (fb?.vocabulary_feedback) lines.push(`<div><strong>1. Vocabulary:</strong> ${esc(fb.vocabulary_feedback)}</div>`);
        if (fb?.grammar_feedback) lines.push(`<div><strong>2. Grammar:</strong> ${esc(fb.grammar_feedback)}</div>`);
        if (fb?.task_response_feedback) lines.push(`<div><strong>3. Task Response (5W1H):</strong> ${esc(fb.task_response_feedback)}</div>`);
        if (fb?.coherence_feedback) lines.push(`<div><strong>4. Coherence &amp; Cohesion:</strong> ${esc(fb.coherence_feedback)}</div>`);
        if (fb?.tone_feedback) lines.push(`<div><strong>Tone:</strong> ${esc(fb.tone_feedback)}</div>`);
        if (detected) {
          fiveWKeys.forEach(k => {
            const item = detected[k] || {};
            lines.push(`<div><strong>${item.present ? '✓' : '✕'} ${k.toUpperCase()}:</strong> ${esc(item.feedback || (item.present ? 'Detected.' : 'Missing.'))}</div>`);
          });
        }
        if (Array.isArray(fb?.consistency_issues) && fb.consistency_issues.length) lines.push(`<div><strong>Consistency:</strong> ${esc(fb.consistency_issues.join(' | '))}</div>`);
        if (fb?.consistency_note) lines.push(`<div><strong>Alignment:</strong> ${esc(fb.consistency_note)}</div>`);
        if (rec?.tutor_notes) lines.push(`<div><strong>Tutor Notes:</strong> ${esc(rec.tutor_notes)}</div>`);
        listEl.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;padding:10px;font-size:12px;line-height:1.5;color:#141414;">${lines.length ? lines.join('') : '<div>No detailed feedback available yet.</div>'}</div>`;
        modal.classList.remove('hidden');
      };

      if (metricsBarEl) {
        metricsBarEl.innerHTML = rows.map(r => `
          <div class="metric-stacked-row summary-clickable cascade-metric-row cascade-revealed" title="Click to view detailed feedback">
            <span class="metric-stacked-lbl">${r.lbl}</span>
            <span class="metric-stacked-val" style="color:${r.color};">${r.val}</span>
          </div>
        `).join('');
        metricsBarEl.querySelectorAll('.metric-stacked-row').forEach(el => {
          el.addEventListener('click', openProjectFeedbackModal);
        });
      }

      // 4. Populate Shared Unified Score | Predicate | Grade Panel
      const pctEl = document.getElementById('result-percentage');
      const predEl = document.getElementById('result-predicate-text');
      const gradeEl = document.getElementById('result-grade-val');
      if (pctEl) {
        pctEl.textContent = `${score}%`;
        pctEl.style.setProperty('color', gradeColor, 'important');
        pctEl.style.setProperty('-webkit-text-fill-color', gradeColor, 'important');
      }
      if (predEl) {
        predEl.textContent = String(predicate || '').toUpperCase();
        predEl.style.setProperty('color', gradeColor, 'important');
        predEl.style.setProperty('-webkit-text-fill-color', gradeColor, 'important');
      }
      if (gradeEl) {
        gradeEl.textContent = gradeLetter;
        gradeEl.style.setProperty('color', gradeColor, 'important');
        gradeEl.style.setProperty('-webkit-text-fill-color', gradeColor, 'important');
        gradeEl.classList.remove('grade-delayed');
      }

      document.body.setAttribute('data-tier', currentTier);
      activateTierGlow(gradeColor, rgbColor, currentTier, isGradeSOr100);
      document.querySelectorAll('.cascade-item').forEach(el => el.classList.add('cascade-revealed'));

      // 5. Populate Shared Smart Next Action & Back to Class
      try {
        sessionStorage.setItem('topscore_project_step', stepKey);
        sessionStorage.setItem('topscore_project_single', '1');
        sessionStorage.setItem('topscore_return_to_classroom', '1');
        sessionStorage.setItem('topscore_return_open_class', 'speaking');
      } catch (_) {}

      const nextSlot = document.getElementById('smart-next-action-container');
      const nextMeta = score >= passMin ? nextStepMap[stepKey] : null;
      if (nextSlot) {
        if (nextMeta) {
          const nextUrl = `speaking_project.html?project=${encodeURIComponent(projectCode)}&step=${encodeURIComponent(nextMeta.key)}&single=1&inst=${inst}`;
          nextSlot.innerHTML = `<a href="${esc(nextUrl)}" class="btn btn-smart-next-action" style="width:100%;height:80px;display:flex;align-items:center;justify-content:center;text-decoration:none;border-radius:10px;background:var(--hdr-dark,#111111);color:#ffffff;font-size:12px;font-weight:var(--fw-title);letter-spacing:0.04em;box-sizing:border-box;">${esc(nextMeta.label)}</a>`;
        } else {
          const editUrl = `speaking_project.html?project=${encodeURIComponent(projectCode)}&step=${encodeURIComponent(stepKey)}&single=1&inst=${inst}`;
          nextSlot.innerHTML = `<a href="${esc(editUrl)}" class="btn btn-smart-next-action" style="width:100%;height:80px;display:flex;align-items:center;justify-content:center;text-decoration:none;border-radius:10px;background:var(--hdr-dark,#111111);color:#ffffff;font-size:12px;font-weight:var(--fw-title);letter-spacing:0.04em;box-sizing:border-box;">EDIT &amp; RETRY</a>`;
        }
      }

      const backBtn = document.getElementById('back-dashboard-btn');
      if (backBtn) {
        backBtn.href = `lobby.html?inst=${inst}&open_class=speaking`;
        backBtn.textContent = 'BACK TO CLASS';
      }
    }

    const _bootResult = () => {
      if (urlParams.get('project') && urlParams.get('step')) renderProjectTaskResult();
      else loadResult();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _bootResult);
    } else {
      _bootResult();
    }

