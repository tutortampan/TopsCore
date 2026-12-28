// TOPS CORE — Storytelling System Wizard Modal
// Configures Passing Score, Minimum Words per Question, Minutes per Question,
// Total Duration (Task & Exam), and Question Order for any Storytelling class.

import {
  fetchClassTestSettings,
  saveClassTestSettings,
  clearAdminCache,
  escapeHtml,
  showToast
} from '../api.js?v=20261125_v688';
import { getSupabase } from '../supabase.js?v=20261027c';
import { getSvgIcon } from '../svg-icons.js?v=20261114_v487';

function inferStoryLevel(className = '') {
  const s = String(className || '').toLowerCase();
  if (/\b(1st|first)\b|1stt/.test(s)) return 1;
  if (/\b(3rd|third)\b|3stt/.test(s)) return 3;
  return 2;
}

function getLevelDefaultMinWords(level) {
  if (level === 1) return 20;
  if (level === 3) return 40;
  return 30;
}

export async function openStorytellingSystemModal(options = {}) {
  const {
    classId = null,
    className = 'Storytelling Class',
    onComplete = null
  } = options;

  if (!classId) {
    showToast('Class ID is required for Storytelling System.', 'error');
    return;
  }

  const existing = document.getElementById('storytelling-system-modal');
  if (existing) existing.remove();

  const sb = await getSupabase();
  const [savedSettings, testsRes] = await Promise.all([
    fetchClassTestSettings(classId).catch(() => null),
    sb.from('tests')
      .select('id, title, test_type, shell_code, minimum_required_score, working_duration_minutes, question_order, payload')
      .eq('class_id', classId)
      .is('deleted_at', null)
  ]);

  const classTests = Array.isArray(testsRes?.data) ? testsRes.data : [];
  const taskTests = classTests.filter(t => (t.test_type || '').toLowerCase() !== 'exam');
  const examTests = classTests.filter(t => (t.test_type || '').toLowerCase() === 'exam');
  const firstTask = taskTests[0] || classTests[0] || null;
  const firstExam = examTests[0] || null;

  const level = inferStoryLevel(className);
  const defaultMinWords = getLevelDefaultMinWords(level);

  const curTaskPass = Number(firstTask?.minimum_required_score ?? savedSettings?.taskMinScore ?? 40);
  const curTaskPts = Number(firstTask?.payload?.min_points ?? savedSettings?.taskMinPoints ?? curTaskPass);
  const curExamPass = Number(firstExam?.minimum_required_score ?? savedSettings?.examMinScore ?? 40);
  const curExamPts = Number(firstExam?.payload?.min_points ?? savedSettings?.examMinPoints ?? curExamPass);
  const curMinWords = Number(firstTask?.payload?.min_words ?? savedSettings?.storyMinWords ?? defaultMinWords);
  const curTaskQCount = Array.isArray(firstTask?.payload?.questions) ? firstTask.payload.questions.length : 10;
  const curExamQCount = Array.isArray(firstExam?.payload?.questions) ? firstExam.payload.questions.length : 10;
  const curTaskDur = Number(firstTask?.working_duration_minutes ?? savedSettings?.storyTaskDuration ?? 30);
  const curExamDur = Number(firstExam?.working_duration_minutes ?? savedSettings?.storyExamDuration ?? 45);
  const curMinPerQ = Number(
    firstTask?.payload?.minutes_per_question ??
    savedSettings?.storyMinutesPerQuestion ??
    (curTaskQCount > 0 ? Math.round((curTaskDur / curTaskQCount) * 10) / 10 : 3)
  );
  const curOrder = String(firstTask?.question_order || savedSettings?.taskQuestionOrder || 'SEQUENTIAL').toUpperCase() === 'RANDOM'
    ? 'RANDOM'
    : 'SEQUENTIAL';

  const overlay = document.createElement('div');
  overlay.id = 'storytelling-system-modal';
  overlay.className = 'modal-overlay active';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2,6,23,0.78); backdrop-filter: none; display:flex; align-items:center; justify-content:center; padding:10px;';

  const labelStyle = 'display:block; font-size:12px; font-weight:var(--fw-strong); color:#94a3b8; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.04em;';
  const inputStyle = 'width:100%; height:40px; padding:0 10px; border-radius:10px; border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.28); background:var(--hdr-dark); color:#f8fafc; font-size:12px; font-weight:var(--fw-strong); outline:none; box-sizing:border-box;';
  const cardStyle = 'background:var(--dark-chrome); border:1px solid rgba(148,163,184,0.18); border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:10px;';

  overlay.innerHTML = `
    <div style="width:100%; max-width:640px; background:var(--hdr-dark); border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.35); border-radius:10px; box-shadow:0 24px 60px rgba(0,0,0,0.65); overflow:hidden; display:flex; flex-direction:column;">
      <div style="height:50px; padding:0 10px; background:var(--hdr-dark); border-bottom:1px solid rgba(148,163,184,0.16); display:flex; align-items:center; justify-content:space-between;">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="display:inline-flex; align-items:center; justify-content:center; width:30px; height:30px; border-radius:10px; background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16); color:var(--quad-c);">
            ${getSvgIcon('settings', 16)}
          </span>
          <span style="font-size:14px; font-weight:var(--fw-strong); color:#f8fafc;">Storytelling System — ${escapeHtml(className)}</span>
        </div>
        <button type="button" id="stt-sys-close" style="width:30px; height:30px; border-radius:10px; border:none; background:var(--dark-chrome, #222222); color:#94a3b8; cursor:pointer; font-size:16px; font-weight:var(--fw-strong);">&times;</button>
      </div>

      <div style="padding:10px; display:flex; flex-direction:column; gap:10px;">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div style="${cardStyle}">
            <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c); text-transform:uppercase; letter-spacing:0.05em;">Passing Score (%) &amp; Points (PTS)</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div>
                <label style="${labelStyle}" for="stt-task-pass">Task Min Score (%)</label>
                <input id="stt-task-pass" type="number" min="1" max="100" value="${curTaskPass}" style="${inputStyle}" />
              </div>
              <div>
                <label style="${labelStyle}" for="stt-task-pts">Task Min Points (PTS)</label>
                <input id="stt-task-pts" type="number" min="1" max="100" value="${curTaskPts}" style="${inputStyle}" />
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div>
                <label style="${labelStyle}" for="stt-exam-pass">Exam Min Score (%)</label>
                <input id="stt-exam-pass" type="number" min="1" max="100" value="${curExamPass}" style="${inputStyle}" />
              </div>
              <div>
                <label style="${labelStyle}" for="stt-exam-pts">Exam Min Points (PTS)</label>
                <input id="stt-exam-pts" type="number" min="1" max="100" value="${curExamPts}" style="${inputStyle}" />
              </div>
            </div>
            <div>
              <label style="${labelStyle}" for="stt-min-words">Min Words per Question (Baseline)</label>
              <input id="stt-min-words" type="number" min="5" max="200" value="${curMinWords}" style="${inputStyle}" />
            </div>
          </div>

          <div style="${cardStyle}">
            <div style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c); text-transform:uppercase; letter-spacing:0.05em;">Time Pacing &amp; Order</div>
            <div>
              <label style="${labelStyle}" for="stt-min-per-q">Minutes per Question (${curTaskQCount} Qs / Task)</label>
              <input id="stt-min-per-q" type="number" min="0.5" max="30" step="0.5" value="${curMinPerQ}" style="${inputStyle}" />
            </div>
            <div>
              <label style="${labelStyle}" for="stt-task-dur">Total Task Duration (Minutes)</label>
              <input id="stt-task-dur" type="number" min="5" max="180" value="${curTaskDur}" style="${inputStyle}" />
            </div>
            <div>
              <label style="${labelStyle}" for="stt-exam-dur">Total Exam Duration (Minutes)</label>
              <input id="stt-exam-dur" type="number" min="5" max="180" value="${curExamDur}" style="${inputStyle}" />
            </div>
          </div>
        </div>

        <div style="${cardStyle}">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; align-items:end;">
            <div>
              <label style="${labelStyle}" for="stt-q-order">Question Order</label>
              <select id="stt-q-order" style="${inputStyle}">
                <option value="SEQUENTIAL" ${curOrder === 'SEQUENTIAL' ? 'selected' : ''}>Sequential (1 → 10)</option>
                <option value="RANDOM" ${curOrder === 'RANDOM' ? 'selected' : ''}>Random</option>
              </select>
            </div>
            <div id="stt-live-summary" style="height:40px; padding:0 10px; border-radius:10px; background:var(--hdr-dark); border:1px solid rgba(148,163,184,0.2); display:flex; align-items:center; justify-content:space-between; font-size:12px; color:#cbd5e1; font-weight:var(--fw-strong);">
              <span>Tests in class: <strong style="color:var(--quad-c);">${classTests.length}</strong> (${taskTests.length} Task, ${examTests.length} Exam)</span>
            </div>
          </div>
        </div>
      </div>

      <div style="height:50px; padding:0 10px; background:var(--hdr-dark); border-top:1px solid rgba(148,163,184,0.16); display:flex; align-items:center; justify-content:flex-end; gap:10px;">
        <button type="button" id="stt-sys-cancel" style="height:30px; padding:0 10px; border-radius:10px; border:none; background:var(--dark-chrome, #222222); color:#cbd5e1; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">CLOSE</button>
        <button type="button" id="stt-sys-save" style="height:30px; padding:0 10px; border-radius:10px; border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.6); background:var(--quad-c); color:#ffffff; font-size:12px; font-weight:var(--fw-strong); cursor:pointer;">Save &amp; Apply to All Tests</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#stt-sys-close')?.addEventListener('click', close);
  overlay.querySelector('#stt-sys-cancel')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  const taskPassInput = overlay.querySelector('#stt-task-pass');
  const taskPtsInput = overlay.querySelector('#stt-task-pts');
  const examPassInput = overlay.querySelector('#stt-exam-pass');
  const examPtsInput = overlay.querySelector('#stt-exam-pts');
  taskPassInput?.addEventListener('input', () => { if (taskPtsInput) taskPtsInput.value = taskPassInput.value; });
  taskPtsInput?.addEventListener('input', () => { if (taskPassInput) taskPassInput.value = taskPtsInput.value; });
  examPassInput?.addEventListener('input', () => { if (examPtsInput) examPtsInput.value = examPassInput.value; });
  examPtsInput?.addEventListener('input', () => { if (examPassInput) examPassInput.value = examPtsInput.value; });

  const minPerQInput = overlay.querySelector('#stt-min-per-q');
  const taskDurInput = overlay.querySelector('#stt-task-dur');
  minPerQInput?.addEventListener('input', () => {
    const mpq = parseFloat(minPerQInput.value);
    if (Number.isFinite(mpq) && mpq > 0 && taskDurInput) {
      taskDurInput.value = String(Math.max(5, Math.round(mpq * curTaskQCount)));
    }
  });

  const saveBtn = overlay.querySelector('#stt-sys-save');
  saveBtn?.addEventListener('click', async () => {
    const taskPass = Math.min(100, Math.max(1, parseInt(taskPassInput?.value, 10) || 40));
    const taskPts = Math.min(100, Math.max(1, parseInt(taskPtsInput?.value, 10) || taskPass));
    const examPass = Math.min(100, Math.max(1, parseInt(examPassInput?.value, 10) || 40));
    const examPts = Math.min(100, Math.max(1, parseInt(examPtsInput?.value, 10) || examPass));
    const minWords = Math.min(200, Math.max(5, parseInt(overlay.querySelector('#stt-min-words')?.value, 10) || defaultMinWords));
    const minPerQ = Math.min(30, Math.max(0.5, parseFloat(minPerQInput?.value) || 3));
    const taskDur = Math.min(180, Math.max(5, parseInt(taskDurInput?.value, 10) || 30));
    const examDur = Math.min(180, Math.max(5, parseInt(overlay.querySelector('#stt-exam-dur')?.value, 10) || 45));
    const qOrder = overlay.querySelector('#stt-q-order')?.value === 'RANDOM' ? 'RANDOM' : 'SEQUENTIAL';

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      await saveClassTestSettings(classId, {
        taskMinScore: taskPass,
        taskMinPoints: taskPts,
        examMinScore: examPass,
        examMinPoints: examPts,
        taskQuestionOrder: qOrder.toLowerCase(),
        examQuestionOrder: qOrder.toLowerCase(),
        storyMinWords: minWords,
        storyMinutesPerQuestion: minPerQ,
        storyTaskDuration: taskDur,
        storyExamDuration: examDur
      }, false);

      const nowIso = new Date().toISOString();
      for (const t of classTests) {
        const isEx = (t.test_type || '').toLowerCase() === 'exam';
        const targetPass = isEx ? examPass : taskPass;
        const targetPts = isEx ? examPts : taskPts;
        const targetDur = isEx ? examDur : taskDur;
        const nextPayload = { ...(t.payload || {}) };
        nextPayload.min_score = targetPass;
        nextPayload.min_points = targetPts;
        nextPayload.min_words = minWords;
        nextPayload.minutes_per_question = minPerQ;
        nextPayload.working_duration_minutes = targetDur;
        nextPayload.question_order = qOrder;
        if (Array.isArray(nextPayload.questions)) {
          nextPayload.questions = nextPayload.questions.map(q => ({ ...q, min_words: minWords }));
        }
        const { error: updErr } = await sb.from('tests').update({
          minimum_required_score: targetPass,
          working_duration_minutes: targetDur,
          question_order: qOrder,
          payload: nextPayload,
          updated_at: nowIso
        }).eq('id', t.id);
        if (updErr) throw updErr;
      }

      clearAdminCache();
      if (window._classHubCache) delete window._classHubCache[classId];
      showToast(`Storytelling System applied to ${classTests.length} tests.`, 'success');
      close();
      if (typeof onComplete === 'function') onComplete();
    } catch (err) {
      console.error('Storytelling System save error:', err);
      showToast('Failed to save Storytelling System: ' + (err?.message || err), 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save & Apply to All Tests';
    }
  });
}
