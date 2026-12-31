import {
  adminFetchAll,
  adminInsert,
  adminUpdate,
  clearAdminCache,
  clearApiCache,
  detectDuplicateStudents,
  mergeStudentPair,
  detectDuplicateQuestions,
  resequenceTestQuestions,
  resolveDuplicateQuestionGroup,
  batchResolveTestDuplicateQuestions,
  toLevelLetter,
  fetchBatchScheduleMap,
  getBatchScheduleConfig,
  saveBatchScheduleConfig
} from '../api.js?v=20261231_v734';
import { cleanStudentName } from '../api.js?v=20261231_v734';
import { showToast, showLoading, hideLoading, escapeHtml } from '../app.js?v=20261231_v734';
import { getSupabase } from '../supabase.js?v=20261231_v734';
import { getSvgIcon } from '../svg-icons.js?v=20261231_v734';
import { getAllowedModulesForClass, OFFICIAL_MODULES } from './modules.js?v=20261231_v734';

function formatLevelOption(l) {
  if (l && l.name) return l.name;
  if (l && typeof toLevelLetter === 'function') return toLevelLetter(l.level_number);
  return l ? `Level ${l.level_number ?? ''}` : '—';
}

// escapeHtml imported from app.js

async function hashPin(pin) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}

// -- Module-level state & DOM references (assigned lazily on first use) --
let crudModal   = null;
let crudForm    = null;
let _currentSection = null;
let _editId     = null;
let _editRecord = null;

const formFields = {

  work_records: [
    { id: 'company_name', label: 'Company / Organization', type: 'text', required: true },
    { id: 'role_title', label: 'Role / Job Title', type: 'text', required: true },
    { id: 'start_date', label: 'Start Date', type: 'date', required: true },
    { id: 'end_date', label: 'End Date', type: 'date', required: false },
    { id: 'description', label: 'Description', type: 'textarea', required: false }
  ],
  professional_skills: [
    { id: 'skill_name', label: 'Skill Name', type: 'text', required: true },
    { id: 'proficiency_level', label: 'Proficiency Level', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced', 'Expert'], required: true }
  ],
  institutions: [
    { id: 'name', label: 'Institution Name', type: 'text', required: true, placeholder: 'e.g. CEC Pare' },
    { id: 'code', label: 'Short Code', type: 'text', required: false, placeholder: 'e.g. CEC, TOP' },
    { id: 'logo_url', label: 'Logo URL / Image Link', type: 'text', required: false, placeholder: 'https://...' },
    { id: 'address', label: 'Address / City', type: 'textarea', required: false, placeholder: 'e.g. Jl. Brawijaya No. 10, Pare, Kediri' },
    { id: 'phone', label: 'Phone / WhatsApp', type: 'text', required: false, placeholder: 'e.g. 08123456789' },
    { id: 'email', label: 'Official Email', type: 'text', required: false, placeholder: 'e.g. info@cec.ac.id' },
    { id: 'is_active', label: 'Active', type: 'checkbox' },
  ],

  classes: [
    { id: 'institution_id', label: 'Institution', type: 'select', source: 'institutions', required: false },
    { id: 'program_id', label: 'Program', type: 'select', source: 'programs', required: true, dependsOn: 'institution_id' },
    { id: 'name', label: 'Class Name', type: 'text', required: true, placeholder: 'e.g. Vocabulary' },
    { id: 'code', label: 'Class Code', type: 'text', required: false, placeholder: 'e.g. CAMP-3VOCAB, CAMP-1BASIC (PROGRAM-LEVELCLASS)' },
    { id: 'level_id', label: 'Level', type: 'select', source: 'levels', required: false },
    { id: 'is_active', label: 'Active', type: 'checkbox' },
  ],
  class_instances: [
    { id: 'batch_id', label: 'Batch', type: 'select', source: 'batches', required: true },
    { id: 'class_id', label: 'Class', type: 'select', source: 'classes', required: true },
    { id: 'start_date', label: 'Start Date', type: 'date', required: false },
    { id: 'estimated_finish', label: 'Estimated Finish Date', type: 'date', required: false },
    { id: 'recurring_schedule', label: 'Recurring Schedule (JSON)', type: 'textarea', placeholder: 'e.g. [{"day": "Monday", "start_time": "15:00", "end_time": "16:30", "zoom_link": "https://zoom.us/j/123"}]', required: false },
    { id: 'status', label: 'Status', type: 'select', options: [{val:'active',text:'Active'},{val:'inactive',text:'Inactive'}], required: true }
  ],
  levels: [
    { id: 'institution_id', label: 'Institution', type: 'select', source: 'institutions', required: true, uiOnly: true },
    { id: 'program_id', label: 'Program', type: 'select', source: 'programs', required: false, dependsOn: 'institution_id' },

    { id: 'level_number', label: 'Level Number', type: 'number', required: true, placeholder: 'e.g. 1' },
    { id: 'name', label: 'Level Name', type: 'text', required: true, placeholder: 'e.g. Level 1 - Beginner' },
    { id: 'is_active', label: 'Active', type: 'checkbox' },
  ],
  programs: [
    { id: 'name', label: 'Program Name', type: 'text', required: true, placeholder: 'e.g. Camp' },
    { id: 'code', label: 'Program Code', type: 'text', required: false, placeholder: 'e.g. CAMP-01' },
    { id: 'institution_id', label: 'Institution', type: 'select', source: 'institutions', required: true },
    { id: 'description', label: 'Description', type: 'textarea', required: false, placeholder: 'Program description or syllabus notes' },
    { id: 'is_active', label: 'Active', type: 'checkbox' },
  ],
  batches: [
    { id: 'institution_id', label: 'Institution', type: 'select', source: 'institutions', required: false, uiOnly: true },
    { id: 'program_id', label: 'Program', type: 'select', source: 'programs', required: true, dependsOn: 'institution_id' },
    { id: 'name', label: 'Batch Name', type: 'text', required: true, placeholder: 'e.g. 133' },
    { id: 'current_level_id', label: 'Current Level', type: 'select', source: 'levels', required: false },
    { id: 'duration_weeks', label: 'Program Duration (Weeks)', type: 'number', uiOnly: true, placeholder: 'e.g. 3 or 4' },
    { id: 'meetings_per_week', label: 'Meetings / Week', type: 'select', uiOnly: true, options: [
      { value: '7', label: '7 Meetings / Week (Daily)' },
      { value: '6', label: '6 Meetings / Week (Mon – Sat)' },
      { value: '5', label: '5 Meetings / Week (Mon – Fri)' },
      { value: '4', label: '4 Meetings / Week' },
      { value: '3', label: '3 Meetings / Week' },
      { value: '2', label: '2 Meetings / Week' },
      { value: '1', label: '1 Meeting / Week' }
    ]},
    { id: 'total_meetings', label: 'Total Meetings', type: 'number', uiOnly: true, placeholder: 'e.g. 18 or 24' },
    { id: 'current_meeting', label: 'Current Meeting / Day', type: 'number', uiOnly: true, placeholder: 'e.g. 10 (Week 2, Day 10)' },
    { id: 'enrollment_date', label: 'Start Date (Enrollment)', type: 'date', required: false },
    { id: 'actual_final_date', label: 'Finish Date', type: 'date', required: false },
    { id: 'is_active', label: 'Active', type: 'checkbox' },
  ],
  students: [
    { id: 'institution_id', label: 'Institution', type: 'select', source: 'institutions', required: true },
    { id: 'program_id', label: 'Program', type: 'select', source: 'programs', required: true, dependsOn: 'institution_id' },
    { id: 'batch_id', label: 'Batch', type: 'select', source: 'batches', required: false, dependsOn: 'program_id' },

    { id: 'name', label: 'Full Name', type: 'text', required: true },
    { id: 'gender', label: 'Gender', type: 'select', options: [
      { value: '', label: '— Unassigned (Student will choose) —' },
      { value: 'male', label: 'Male (Mr.)' },
      { value: 'female', label: 'Female (Miss)' }
    ]},
    { id: 'birth_date', label: 'Birth Date', type: 'date' },
    { id: 'pin_hash', label: 'PIN (4 digits)', type: 'password', placeholder: '****' },
    { id: 'is_active', label: 'Active', type: 'checkbox' },
  ],
  tests: [
    { id: 'title', label: 'Test Title', type: 'text', required: true, placeholder: 'e.g. 3rd Vocabulary A1 Words Task' },
    { id: 'status', label: 'Status', type: 'select', options: [
      { value: 'PUBLISHED', label: 'PUBLISHED (Aktif / Bisa Dikerjakan)' },
      { value: 'DRAFT', label: 'DRAFT (Konsep / Tersembunyi)' }
    ], required: true },
    { id: 'working_duration_minutes', label: 'Duration (Minutes)', type: 'number', required: true, defaultValue: 5 },
    { id: 'answer_type', label: 'Module', type: 'select', options: [
      { value: 'description', label: 'Description & Structure' },
      { value: 'selection', label: 'Vocabulary Recognition (Multiple Choice)' },
      { value: 'spoken', label: 'Spoken Vocabulary (Pronunciation)' },
      { value: 'written', label: 'Written Vocabulary (Typing)' },
      { value: 'speech', label: 'Public Speech' },
      { value: 'monologue', label: 'Storytelling Monologue' },
      { value: 'dialogue', label: 'Interactive Dialogue' },
      { value: 'interview', label: 'Oral Interview' }
    ], required: true },
    { id: 'minimum_required_score', label: 'Passing Rate %', type: 'number', defaultValue: 60 },
    { id: 'question_order', label: 'Question Order', type: 'select', options: [
      { value: 'sequential', label: 'Sequential (Berurutan)' },
      { value: 'random', label: 'Random (Diacak)' }
    ] },
    { id: 'display_order', label: 'Display Order', type: 'number', defaultValue: 1 },
    { id: 'prerequisite_test_id', label: 'Prerequisite (Optional)', type: 'select', source: 'tests', required: false },
    { id: 'description', label: 'Description / Notes', type: 'textarea', required: false, placeholder: 'Catatan test / silabus' }
  ],
  questions: [
    { id: 'question_text', label: 'Question Text', type: 'textarea', required: true },
    { id: 'question_order', label: 'Order', type: 'number', required: true },
    { id: 'test_id', label: 'Test', type: 'select', source: 'Tests', required: true },
    { id: 'answer_type', label: 'Module', type: 'select', options: [
      { value: 'description', label: 'Description & Structure' },
      { value: 'selection', label: 'Vocabulary Recognition (Multiple Choice)' },
      { value: 'spoken', label: 'Spoken Vocabulary (Pronunciation)' },
      { value: 'written', label: 'Written Vocabulary (Typing)' },
      { value: 'speech', label: 'Public Speech' },
      { value: 'monologue', label: 'Storytelling Monologue' },
      { value: 'dialogue', label: 'Interactive Dialogue' },
      { value: 'interview', label: 'Oral Interview' }
    ], required: true },
    { id: 'correct_answer', label: 'Correct Answer', type: 'text', required: true, placeholder: 'e.g. run / jog / sprint  (use / ; or | to separate multiple accepted answers)' },
    { id: 'options_json', label: 'Options (separated by / ; or JSON array)', type: 'textarea', placeholder: 'e.g. Option A / Option B / Option C  (use / or ; to separate choices)' },
    { id: 'metadata', label: 'Metadata / Word Type', type: 'text', placeholder: 'e.g. 1 - VERB' },
  ],
};

function _ensureDomRefs() {
  if (!crudModal) crudModal = document.getElementById('crud-modal');
  if (!crudForm)  crudForm  = document.getElementById('crud-form');
}

async function openCrudModal(section, record) {
      _ensureDomRefs();
      _currentSection = section;
      _editId = record?.id || null;
      _editRecord = record ? { ...record } : null;
      window.isProfileDirty = false;
      const sectionTitles = {
          programs: 'Program',
          batches: 'Batch',
          institutions: 'Institution',
          classes: 'Class',

          levels: 'Level',
          students: 'Student',
          Tests: 'Test',
          class_instances: 'Class Instance',
          class_meetings: 'Meeting',
          topics: 'Topic',
          word_types: 'Word Type',
          questions: 'Question'
      };
      const titleName = sectionTitles[section] || section.charAt(0).toUpperCase() + section.slice(1);
      const titleEl = document.getElementById('crud-modal-title');
      if (titleEl) titleEl.textContent = record ? `Edit ${titleName}` : `Add ${titleName}`;

      crudForm.innerHTML = '';
      const fields = formFields[section];
      if (!fields) {
        crudForm.innerHTML = `<p class="text-muted">Form for "${section}" not yet configured.</p>`;
        crudModal?.classList.remove('hidden');
        return;
      }

      if ((section === 'tests' || section === 'Tests') && record) {
        const infoCard = document.createElement('div');
        infoCard.className = 'test-settings-card';
        infoCard.style.cssText = 'background: var(--admin-bg-card, #111111); border: 1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.25); border-radius: 10px; padding: 10px 20px; margin-bottom: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);';
        infoCard.innerHTML = `
          <div style="font-size: 16px; font-weight:var(--fw-strong); color: var(--quad-c); line-height: 1.35;">
            ${escapeHtml(record.title || record.display_name || 'Test Settings')}
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; color: var(--admin-text-muted, #94a3b8); margin-top: 6px;">
            ${record.shell_code ? `<span>Code: <strong style="color:#f1f5f9;">${escapeHtml(record.shell_code)}</strong></span>` : ''}
            ${record.status ? `<span>Status: <strong style="color:${String(record.status).toUpperCase() === 'PUBLISHED' ? 'var(--clr-success)' : 'var(--clr-warning)'};">${escapeHtml(record.status)}</strong></span>` : ''}
            ${record.test_type ? `<span>Type: <strong style="color:#f1f5f9;">${escapeHtml(record.test_type)}</strong></span>` : ''}
          </div>
        `;
        crudForm.appendChild(infoCard);
      }

      const formGrid = document.createElement('div');
      formGrid.className = 'form-grid';

      for (const f of fields) {
        const group = document.createElement('div');
        const isFull = (['title', 'question_text', 'options_json'].includes(f.id) || (f.id === 'name' && _currentSection !== 'batches' && _currentSection !== 'classes') || f.type === 'textarea');
        group.className = `form-group ${isFull ? 'form-group-full' : ''}`;

        const label = document.createElement('label');
        label.className = 'form-label';
        label.setAttribute('for', `field-${f.id}`);
        label.textContent = f.label;
        group.appendChild(label);

        if (f.type === 'select' && f.source) {
          const sel = document.createElement('select');
          sel.className = 'form-control';
          sel.id = `field-${f.id}`;
          sel.name = f.id;
          if (f.required) sel.required = true;
          if (f.readonly) sel.disabled = true;
          if (f.id === 'prerequisite_test_id') {
            sel.innerHTML = `<option value="">None (Optional)</option>`;
            sel.disabled = false;
          } else if (f.source === 'levels' || f.id === 'level_id' || f.id === 'current_level_id') {
            sel.innerHTML = `<option value="">— No Level / Optional —</option>`;
            let opts = await adminFetchAll('levels');
            opts = (opts || []).filter(o => !o.deleted_at);
            opts.sort((a, b) => (Number(a.level_number) || 0) - (Number(b.level_number) || 0));
            const targetLvl = record ? (record.current_level_id || record.level_id || null) : null;
            opts.forEach(o => {
              const opt = document.createElement('option');
              opt.value = o.id;
              opt.textContent = formatLevelOption(o);
              if (targetLvl && o.id === targetLvl) opt.selected = true;
              sel.appendChild(opt);
            });
            if (targetLvl) sel.value = targetLvl;
            else sel.value = '';
          } else if (!f.dependsOn) {
            sel.innerHTML = `<option value="">— Select —</option>`;
            let opts = await adminFetchAll(f.source);
            opts = opts.filter(o => !o.deleted_at);

            // Phase 5: Filter out inactive items in dropdowns
            opts = opts.filter(o => {
              if (o.is_active !== undefined) return o.is_active === true;
              if (o.status !== undefined) return o.status.toLowerCase() === 'published' || o.status.toLowerCase() === 'active';
              return true;
            });

            opts.forEach(o => {
              const opt = document.createElement('option');
              opt.value = o.id;
              opt.textContent = o.name || o.title || o.title || o.id;
              if (record && (record[f.id] === o.id || (f.id === 'current_level_id' && record.level_id === o.id))) opt.selected = true;
              sel.appendChild(opt);
            });

            // If field is institution_id and none selected yet, auto-select active institution or first available
            if (f.id === 'institution_id' && !sel.value) {
              if (window._curriculumActiveInstId && opts.some(o => o.id === window._curriculumActiveInstId)) {
                sel.value = window._curriculumActiveInstId;
              } else if (sel.options.length > 1) {
                sel.value = sel.options[1].value;
              }
            }
          } else {
            sel.innerHTML = `<option value="">— Select Previous First —</option>`;
            sel.disabled = true;
          }
          group.appendChild(sel);
        } else if (f.type === 'select' && f.options) {
          const sel = document.createElement('select');
          sel.className = 'form-control';
          sel.id = `field-${f.id}`;
          sel.name = f.id;
          if (f.required) sel.required = true;
          if (f.readonly) sel.disabled = true;

          // Smart Module Guardrail for Test creation / edit
          if (f.id === 'answer_type' && (_currentSection === 'tests' || _currentSection === 'Tests')) {
            const clsName = record?.class_name || (record?.title ? record.title : '') || (window._activeClassName || window._activeClass?.name || '');
            const compat = getAllowedModulesForClass(clsName);
            const allowedSet = new Set(compat.allowedKeys);
            const curVal = String(record?.answer_type || '').toLowerCase().trim();
            const normVal = curVal === 'multiple_choice' ? 'selection' : (curVal === 'speech_to_text' ? 'spoken' : curVal);

            let optHtml = `<option value="">— Select Module —</option>`;
            if (compat.discipline !== 'general') {
              optHtml += `<optgroup label="Compatible with ${compat.disciplineLabel}">`;
              OFFICIAL_MODULES.filter(m => allowedSet.has(m.key)).forEach(m => {
                const isSel = (normVal === m.key) || (!record && m.key === compat.primaryKey);
                optHtml += `<option value="${m.key}" ${isSel ? 'selected' : ''}>${m.name} — ${m.desc}</option>`;
              });
              optHtml += `</optgroup>`;

              optHtml += `<optgroup label="Incompatible with ${compat.disciplineLabel} (Disabled)">`;
              OFFICIAL_MODULES.filter(m => !allowedSet.has(m.key)).forEach(m => {
                optHtml += `<option value="${m.key}" disabled>${m.name} — (Incompatible with ${compat.disciplineLabel})</option>`;
              });
              optHtml += `</optgroup>`;
            } else {
              OFFICIAL_MODULES.forEach(m => {
                const isSel = normVal === m.key;
                optHtml += `<option value="${m.key}" ${isSel ? 'selected' : ''}>${m.name} — ${m.desc}</option>`;
              });
            }
            sel.innerHTML = optHtml;
            group.appendChild(sel);

            if (compat.discipline !== 'general') {
              const hint = document.createElement('div');
              hint.style.cssText = 'font-size: 12px; color: var(--quad-c); margin-top: 4px; line-height: 1.4;';
              hint.innerHTML = `ℹ️ <strong>${compat.disciplineLabel}:</strong> ${compat.reason}`;
              group.appendChild(hint);
            }
          } else {
            sel.innerHTML = `<option value="">— Select —</option>` + f.options.map(o => {
              const val = typeof o === 'object' ? o.value : o;
              const labelStr = typeof o === 'object' ? o.label : o;
              let isSelected = String(record?.[f.id] || '').toUpperCase() === String(val).toUpperCase() || (!record && (val === 'sequential' || val === 'PUBLISHED'));
              if (f.id === 'answer_type' && record?.answer_type) {
                const norm = String(record.answer_type).toLowerCase();
                if ((norm === 'spoken' || norm === 'speech_to_text') && val === 'spoken') isSelected = true;
                else if ((norm === 'written' || norm === 'text') && val === 'written') isSelected = true;
                else if ((norm === 'selection' || norm === 'dropdown' || norm === 'multiple_choice') && val === 'selection') isSelected = true;
                else if (norm === 'mixed' && val === 'mixed') isSelected = true;
              }
              return `<option value="${val}" ${isSelected ? 'selected' : ''}>${labelStr}</option>`;
            }).join('');
            group.appendChild(sel);
          }
        } else if (f.type === 'textarea') {
          const ta = document.createElement('textarea');
          ta.className = 'form-control';
          ta.id = `field-${f.id}`;
          ta.name = f.id;
          ta.rows = 2;
          if (f.required) ta.required = true;
          if (f.readonly) ta.readOnly = true;
          if (f.placeholder) ta.placeholder = f.placeholder;
          if (record?.[f.id]) ta.value = typeof record[f.id] === 'object' ? JSON.stringify(record[f.id]) : record[f.id];
          group.appendChild(ta);
        } else if (f.type === 'checkbox') {
          const wrap = document.createElement('div');
          wrap.className = 'd-flex align-center gap-3 mt-1';
          const inp = document.createElement('input');
          inp.type = 'checkbox';
          inp.id = `field-${f.id}`;
          inp.name = f.id;
          inp.style.width = '18px';
          inp.style.height = '18px';
          inp.style.cursor = 'pointer';
          if (record ? record[f.id] : true) inp.checked = true;
          wrap.appendChild(inp);
          group.appendChild(wrap);
        } else {
          const inp = document.createElement('input');
          inp.className = 'form-control';
          inp.type = f.type || 'text';
          inp.id = `field-${f.id}`;
          inp.name = f.id;
          if (f.required) inp.required = true;
          if (f.readonly) inp.readOnly = true;
          if (f.placeholder) inp.placeholder = f.placeholder;
          if (record?.[f.id] !== undefined && record?.[f.id] !== null) {
            inp.value = record[f.id];
          } else if (f.id === 'working_duration_minutes') {
            const isTask = record && (record.test_type === 'VOCAB_TASK' || record.test_type === 'PHRASE_TASK' || /\bTASK\b/i.test(record.title || ''));
            let dur = record?.working_duration_minutes ?? record?.duration_minutes ?? record?.payload?.working_duration_minutes ?? record?.payload?.duration_minutes;
            if (isTask && (!dur || Number(dur) === 60)) {
              dur = 5;
            } else if (!dur) {
              dur = isTask ? 5 : (f.defaultValue ?? 5);
            }
            inp.value = dur;
          } else if (f.defaultValue !== undefined) {
            inp.value = f.defaultValue;
          }
          group.appendChild(inp);

          // Add quick presets for duration and passing score in test editing
          if ((_currentSection === 'tests' || _currentSection === 'Tests') && f.id === 'working_duration_minutes') {
            const presets = document.createElement('div');
            presets.className = 'bulk-edit-preset-row mt-1';
            [
              { label: '5m (Task)', val: 5, icon: 'zap' },
              { label: '15m', val: 15 },
              { label: '30m', val: 30 },
              { label: '60m', val: 60 },
              { label: '120m (Test)', val: 120, icon: 'clipboard' }
            ].forEach(p => {
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'btn btn-secondary btn-sm bulk-preset-btn';
              btn.innerHTML = (p.icon ? getSvgIcon(p.icon, 12) + ' ' : '') + p.label;
              btn.onclick = () => { inp.value = p.val; window.isProfileDirty = true; };
              presets.appendChild(btn);
            });
            group.appendChild(presets);
          } else if ((_currentSection === 'tests' || _currentSection === 'Tests') && f.id === 'minimum_required_score') {
            const presets = document.createElement('div');
            presets.className = 'bulk-edit-preset-row mt-1';
            [
              { label: '60% (Grade C)', val: 60 },
              { label: '70%', val: 70 },
              { label: '80% (Grade B)', val: 80 }
            ].forEach(p => {
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'btn btn-secondary btn-sm bulk-preset-btn';
              btn.textContent = p.label;
              btn.onclick = () => { inp.value = p.val; window.isProfileDirty = true; };
              presets.appendChild(btn);
            });
            group.appendChild(presets);
          }
        }

        formGrid.appendChild(group);
      }

      crudForm.appendChild(formGrid);

      const progSelect = crudForm.querySelector('#field-institution_id');
      const classSelect = crudForm.querySelector('#field-program_id');
      const batchSelect = crudForm.querySelector('#field-batch_id');
      const Classeselect = crudForm.querySelector('#field-class_id');
      const prereqSelect = crudForm.querySelector('#field-prerequisite_test_id') || crudForm.querySelector('#field-prerequisite_test_id');
      const titleInput = crudForm.querySelector('#field-title') || crudForm.querySelector('#field-name');
      const levelSelect = crudForm.querySelector('#field-level_id') || crudForm.querySelector('#field-current_level_id');
      const TestTypeInput = crudForm.querySelector('#field-test_type') || crudForm.querySelector('#field-category');
      const orderSelect = crudForm.querySelector('#field-order_num') || crudForm.querySelector('#field-display_order');

      const updatePrereqRequirement = () => {
        if (!prereqSelect) return;
        // Keep prerequisite optional unless business rules require it later
        prereqSelect.required = false;
      };

      if (prereqSelect) {
        prereqSelect.disabled = false;
        const currentPrereq = record ? (record.prerequisite_test_id || record.prerequisite_id || null) : null;
        const isNoneSelected = !currentPrereq;
        prereqSelect.innerHTML = `<option value="" ${isNoneSelected ? 'selected' : ''}>None (Optional)</option>`;
        const allTests = await adminFetchAll('tests');
        const eligible = allTests.filter(e => !e.deleted_at && e.id !== _editId);
        eligible.sort((a, b) => (a.title || '').localeCompare(b.title || '')).forEach(e => {
          const opt = document.createElement('option');
          opt.value = e.id;
          const codePrefix = e.shell_code ? `[${e.shell_code}] ` : '';
          opt.textContent = codePrefix + (e.title || e.display_name || e.id);
          if (currentPrereq === e.id) opt.selected = true;
          prereqSelect.appendChild(opt);
        });
        updatePrereqRequirement();
      }

            let _titleManuallyEdited = Boolean(_editId && (record?.title || record?.name));
      const triggerAutoTitle = () => {
        if (_titleManuallyEdited || !titleInput) return;
        if (_currentSection === 'Tests') {
          const instText = progSelect && progSelect.selectedIndex > 0 ? progSelect.options[progSelect.selectedIndex].textContent.trim() : '';
          const pText = classSelect && classSelect.selectedIndex > 0 ? classSelect.options[classSelect.selectedIndex].textContent.trim() : '';
          const tText = Classeselect && Classeselect.selectedIndex > 0 ? Classeselect.options[Classeselect.selectedIndex].textContent.trim() : '';
          const selectedLvlOpt = levelSelect && levelSelect.selectedIndex > 0 ? levelSelect.options[levelSelect.selectedIndex] : null;
          const mText = selectedLvlOpt ? (selectedLvlOpt.getAttribute('data-level-letter') || selectedLvlOpt.textContent.trim()) : '';
          const typeText = TestTypeInput ? TestTypeInput.value.trim() : '';

          const parts = [instText, pText, tText, mText, typeText].filter(Boolean);
          if (parts.length > 0) {
            titleInput.value = parts.join(' - ');
          }
        } else if (_currentSection === 'tests') {
          const mSelect = document.getElementById('field-module_id');
          const mText = mSelect && mSelect.selectedIndex > 0 ? mSelect.options[mSelect.selectedIndex].textContent.trim() : '';
          const progText = progSelect && progSelect.selectedIndex > 0 ? progSelect.options[progSelect.selectedIndex].textContent.trim() : '';
          const bSelect = document.getElementById('field-batch_id');
          const batchText = bSelect && bSelect.selectedIndex > 0 ? bSelect.options[bSelect.selectedIndex].textContent.trim() : '';

          const parts = [progText, batchText, mText].filter(Boolean);
          if (parts.length > 0) {
            titleInput.value = parts.join(' - ');
          }
        }
      };

      if (titleInput && (_currentSection === 'Tests' || _currentSection === 'tests')) {
        titleInput.addEventListener('input', () => {
          _titleManuallyEdited = true;
        });
      }

      const populateLevelsForSection = async () => {
        if (!levelSelect) return;
        const currentVal = levelSelect.value;
        const targetLvl = record ? (record.current_level_id || record.level_id || null) : null;

        levelSelect.innerHTML = `<option value="">— No Level / Optional —</option>`;

        const isLevelReadonly = fields.find(f => f.id === 'level_id' || f.id === 'current_level_id')?.readonly;
        levelSelect.disabled = !!isLevelReadonly;

        try {
          const allLevels = await adminFetchAll('levels');
          const activeLevels = (allLevels || []).filter(l => !l.deleted_at);

          const seen = new Set();
          activeLevels.sort((a, b) => (Number(a.level_number) || 0) - (Number(b.level_number) || 0)).forEach(l => {
            if (!seen.has(l.id)) {
              seen.add(l.id);
              const opt = document.createElement('option');
              opt.value = l.id;
              const letter = typeof toLevelLetter === 'function' ? toLevelLetter(l.level_number) : (l.name || `Level ${l.level_number}`);
              opt.textContent = formatLevelOption(l);
              opt.setAttribute('data-level-letter', letter);
              opt.setAttribute('data-level-num', l.level_number);

              if (targetLvl ? (targetLvl === l.id) : (currentVal === l.id)) {
                opt.selected = true;
              }

              levelSelect.appendChild(opt);
            }
          });

          // Pre-select existing level or retain selected value without forcing Level 1
          if (targetLvl) {
            levelSelect.value = targetLvl;
          } else if (currentVal && Array.from(levelSelect.options).some(o => o.value === currentVal)) {
            levelSelect.value = currentVal;
          } else {
            levelSelect.value = '';
          }
        } catch (lvlErr) {
          console.warn('[crud-modals] Level population notice:', lvlErr);
        }

        updatePrereqRequirement();
        triggerAutoTitle();
      };

      if (_currentSection === 'batches') {
        const enrollInput = crudForm.querySelector('#field-enrollment_date');
        const finalInput = crudForm.querySelector('#field-actual_final_date');
        const durWeeksInput = crudForm.querySelector('#field-duration_weeks');
        const mpwInput = crudForm.querySelector('#field-meetings_per_week');
        const totalMInput = crudForm.querySelector('#field-total_meetings');
        const curMInput = crudForm.querySelector('#field-current_meeting');

        const hydrateBatchScheduleFields = async () => {
          await fetchBatchScheduleMap().catch(() => {});
          const cfg = getBatchScheduleConfig(_editRecord || _editId);
          if (durWeeksInput) durWeeksInput.value = String(cfg.durationWeeks || 4);
          if (mpwInput) mpwInput.value = String(cfg.meetingsPerWeek || 6);
          if (totalMInput) totalMInput.value = String(cfg.totalMeetings || (cfg.durationWeeks * cfg.meetingsPerWeek));
          if (curMInput) curMInput.value = cfg.currentMeeting ? String(cfg.currentMeeting) : '';
        };
        hydrateBatchScheduleFields();

        if (enrollInput && finalInput) {
          // Live duration hint element placed after finish date group (keeps start and finish dates on one row!)
          let durationHint = crudForm.querySelector('#cec-batch-duration-hint');
          if (!durationHint) {
            durationHint = document.createElement('div');
            durationHint.id = 'cec-batch-duration-hint';
            durationHint.style.gridColumn = '1 / -1';
            durationHint.style.fontSize = '12px';
            durationHint.style.marginTop = '-6px';
            durationHint.style.marginBottom = '4px';
            durationHint.style.color = 'var(--fm-text-muted)';
            finalInput.closest('.form-group')?.after(durationHint);
          }

          const syncTotalAndHint = (recalcDate = false) => {
            const w = Math.max(1, parseInt(durWeeksInput?.value || '4', 10) || 4);
            const mpw = Math.max(1, parseInt(mpwInput?.value || '6', 10) || 6);
            if (totalMInput && recalcDate !== 'manualTotal') {
              totalMInput.value = String(w * mpw);
            }
            const tot = Math.max(1, parseInt(totalMInput?.value || String(w * mpw), 10) || (w * mpw));
            const curM = curMInput?.value ? parseInt(curMInput.value, 10) : null;
            const curW = curM ? Math.min(w, Math.max(1, Math.ceil(curM / mpw))) : null;
            const curSuffix = curM ? ` · <span style="color:var(--quad-c);">Week ${curW}, Day ${curM}</span>` : '';

            const val = enrollInput.value;
            if (!val) {
              if (durationHint) {
                durationHint.innerHTML = `<span style="color: var(--grade-a); font-weight:var(--fw-strong);">${getSvgIcon('zap', 13)} ${w} Week${w > 1 ? 's' : ''} × ${mpw}/wk = ${tot} Meetings</span>${curSuffix}`;
              }
              return;
            }
            const parts = val.split('-');
            if (parts.length !== 3) return;
            const y = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10);
            const d = parseInt(parts[2], 10);
            if (isNaN(y) || y < 2000 || isNaN(m) || isNaN(d)) return;

            if (recalcDate === true) {
              const spanDays = (w - 1) * 7 + Math.max(0, mpw - 1);
              const startDate = new Date(Date.UTC(y, m - 1, d));
              const endDate = new Date(startDate.getTime() + spanDays * 86400000);
              const endY = endDate.getUTCFullYear();
              const endM = String(endDate.getUTCMonth() + 1).padStart(2, '0');
              const endD = String(endDate.getUTCDate()).padStart(2, '0');
              finalInput.value = `${endY}-${endM}-${endD}`;
            }

            const fParts = (finalInput.value || '').split('-');
            const endTxt = fParts.length === 3 ? ` (${fParts[2]}/${fParts[1]}/${fParts[0]})` : '';
            if (durationHint) {
              durationHint.innerHTML = `<span style="color: var(--grade-a); font-weight:var(--fw-strong);">${getSvgIcon('zap', 13)} ${w} Week${w > 1 ? 's' : ''} × ${mpw}/wk = ${tot} Meetings</span>${endTxt}${curSuffix}`;
            }
          };

          enrollInput.addEventListener('input', () => syncTotalAndHint(true));
          enrollInput.addEventListener('change', () => syncTotalAndHint(true));
          durWeeksInput?.addEventListener('input', () => syncTotalAndHint(true));
          durWeeksInput?.addEventListener('change', () => syncTotalAndHint(true));
          mpwInput?.addEventListener('change', () => syncTotalAndHint(true));
          totalMInput?.addEventListener('input', () => syncTotalAndHint('manualTotal'));
          curMInput?.addEventListener('input', () => syncTotalAndHint(false));
          finalInput.addEventListener('input', () => syncTotalAndHint(false));

          setTimeout(() => syncTotalAndHint(!finalInput.value), 0);
        }
      }

      if (progSelect && classSelect) {
        const populateBatchesForClass = async (selectedClassId) => {
          if (!batchSelect) return;
          batchSelect.innerHTML = `<option value="">— Select Batch —</option>`;
          if (!selectedClassId) {
            batchSelect.disabled = true;
            batchSelect.innerHTML = `<option value="">— Select Program First —</option>`;
            return;
          }
          batchSelect.disabled = false;
          const allBatches = await adminFetchAll('batches');
          const filteredBatches = allBatches.filter(b => b.program_id === selectedClassId && !b.deleted_at && (b.is_active === undefined || b.is_active === true));
          filteredBatches.sort((a, b) => (a.name || '').localeCompare(b.name || '')).forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.id;
            opt.textContent = b.name;
            if (record && record.batch_id === b.id) opt.selected = true;
            batchSelect.appendChild(opt);
          });
        };

        const populateClassesForProgram = async (selectedProgId) => {
          classSelect.innerHTML = `<option value="">${_currentSection === 'levels' ? '— Select Program (Optional / All Programs) —' : '— Select Program —'}</option>`;
          if (batchSelect) {
            batchSelect.innerHTML = `<option value="">— Select Program First —</option>`;
            batchSelect.disabled = true;
          }
          if (!selectedProgId) {
            classSelect.disabled = true;
            return;
          }
          classSelect.disabled = false;
          const allClasses = await adminFetchAll('programs');
          const filteredClasses = allClasses.filter(c => c.institution_id === selectedProgId && !c.deleted_at && (c.is_active === undefined || c.is_active === true));
          filteredClasses.sort((a, b) => (a.name || '').localeCompare(b.name || '')).forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            if (record && (record.program_id === c.id || record.id === c.id)) opt.selected = true;
            classSelect.appendChild(opt);
          });
          if (record?.program_id) {
            classSelect.value = record.program_id;
          } else if (!classSelect.value && classSelect.options.length > 1 && _currentSection !== 'levels') {
            classSelect.value = classSelect.options[1].value;
          }
          if (classSelect.value) {
            await populateBatchesForClass(classSelect.value);
          }
          await populateLevelsForSection();
          triggerAutoTitle();
        };

        let initialProgId = record?.institution_id || (record?.programs?.institution_id) || (record?.classes?.institution_id) || progSelect.value;
        if (!initialProgId && record?.program_id) {
          try {
            const allProgs = await adminFetchAll('programs');
            const foundProg = allProgs.find(p => p.id === record.program_id);
            if (foundProg && foundProg.institution_id) {
              initialProgId = foundProg.institution_id;
            }
          } catch (err) {
            console.warn('[crud-modals] Program lookup failed:', err);
          }
        }
        if (!initialProgId && window._curriculumActiveInstId) {
          initialProgId = window._curriculumActiveInstId;
        }
        if (!initialProgId && progSelect.options.length > 1) {
          initialProgId = progSelect.options[1].value;
        }

        if (initialProgId) {
          progSelect.value = initialProgId;
          await populateClassesForProgram(initialProgId);
          if (record?.program_id) {
            classSelect.value = record.program_id;
          } else if (!classSelect.value && classSelect.options.length > 1 && _currentSection !== 'levels') {
            classSelect.value = classSelect.options[1].value;
          }
          if (classSelect.value) {
            await populateBatchesForClass(classSelect.value);
            if (record?.batch_id && batchSelect) {
              batchSelect.value = record.batch_id;
            } else if (batchSelect && !batchSelect.value && batchSelect.options.length > 1 && _currentSection === 'students') {
              batchSelect.value = batchSelect.options[1].value;
            }
          }
        } else {
          classSelect.disabled = true;
          classSelect.innerHTML = `<option value="">— Select Program First —</option>`;
        }

        progSelect.addEventListener('change', async (e) => {
          await populateClassesForProgram(e.target.value);
        });
        classSelect.addEventListener('change', async (e) => {
          if (typeof populateBatchesForClass === 'function') {
            await populateBatchesForClass(e.target.value);
          }
          await populateLevelsForSection();
          triggerAutoTitle();
        });
      }

      // Program -> Class -> Level cascading dependencies
      if (progSelect && Classeselect) {
        const populateClassesForProgram = async (selectedProgId) => {
          Classeselect.innerHTML = `<option value="">— Select Class —</option>`;
          const currentProgramId = classSelect?.value || record?.program_id;
          if (!selectedProgId && !currentProgramId && !record?.class_id) {
            Classeselect.disabled = true;
            return;
          }
          Classeselect.disabled = false;
          const allClasses = await adminFetchAll('classes');
          const filteredClasses = allClasses.filter(s => {
            if (s.deleted_at) return false;
            if (currentProgramId && s.program_id === currentProgramId) return true;
            if (selectedProgId && s.institution_id === selectedProgId) return true;
            if (record && record.class_id === s.id) return true;
            return false;
          });
          filteredClasses.sort((a, b) => (a.name || '').localeCompare(b.name || '')).forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.name;
            if (record && record.class_id === s.id) opt.selected = true;
            Classeselect.appendChild(opt);
          });
          if (record && record.class_id) {
            Classeselect.value = record.class_id;
          }
          await populateLevelsForSection();
          triggerAutoTitle();
        };

        const initialProgIdForClass = record?.institution_id || (record?.classes?.institution_id) || progSelect?.value;
        if (Classeselect) {
          await populateClassesForProgram(initialProgIdForClass);
          Classeselect.addEventListener('change', async () => {
            await populateLevelsForSection();
            triggerAutoTitle();
          });
        }

        if (progSelect) {
          progSelect.addEventListener('change', async (e) => {
            await populateClassesForProgram(e.target.value);
          });
        }
        if (classSelect) {
          classSelect.addEventListener('change', async () => {
            await populateClassesForProgram(progSelect?.value);
          });
        }
      }

      if (levelSelect) {
        levelSelect.addEventListener('change', () => {
          updatePrereqRequirement();
          triggerAutoTitle();
        });
        await populateLevelsForSection();
      }
      if (orderSelect) {
        orderSelect.addEventListener('change', () => {
          updatePrereqRequirement();
          triggerAutoTitle();
        });
      }
      if (TestTypeInput) {
        TestTypeInput.addEventListener('change', triggerAutoTitle);
        TestTypeInput.addEventListener('input', triggerAutoTitle);
      }


      crudModal.classList.remove('hidden');
    }

let _crudModalsInitialized = false;
function _initCrudModals() {
  if (_crudModalsInitialized) return;
  _ensureDomRefs();
  if (!crudForm) return; // DOM not ready yet
  _crudModalsInitialized = true;

  crudForm.addEventListener('input', () => { window.isProfileDirty = true; });
  crudForm.addEventListener('change', () => { window.isProfileDirty = true; });

  crudForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fields = formFields[_currentSection];
      if (!fields) return;

      const payload = {};
      for (const f of fields) {
        if (f.uiOnly) continue; // Skip UI-only fields (e.g. program filter for levels)
        const el = document.getElementById(`field-${f.id}`);
        if (!el) continue;
        if (f.type === 'checkbox') payload[f.id] = el.checked;
        else if (f.type === 'number') payload[f.id] = el.value ? parseFloat(el.value) : null;
        else if (f.id === 'recurring_schedule') {
          if (!el.value || !el.value.trim()) {
            payload[f.id] = null;
          } else {
            try {
              payload[f.id] = JSON.parse(el.value.trim());
            } catch (err) {
              if (window.showToast) window.showToast('Invalid JSON format in Recurring Schedule.', 'error');
              return;
            }
          }
        }
        else if (f.id === 'options_json') {
          if (!el.value || !el.value.trim()) {
            payload[f.id] = null;
          } else {
            const raw = el.value.trim();
            if (raw.startsWith('[') && raw.endsWith(']')) {
              try {
                payload[f.id] = JSON.parse(raw);
              } catch {
                if (/[;/|]/.test(raw)) {
                  payload[f.id] = (raw || '').replace(/^[\[\]"']+|[\[\]"']+$/g, '').split(/[;/|]/).map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
                } else {
                  payload[f.id] = (raw || '').replace(/^[\[\]"']+|[\[\]"']+$/g, '').split(',').map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
                }
              }
            } else if (/[;/|]/.test(raw)) {
              payload[f.id] = raw.split(/[;/|]/).map(s => s.trim()).filter(Boolean);
            } else if (raw.includes(',')) {
              payload[f.id] = raw.split(',').map(s => s.trim()).filter(Boolean);
            } else {
              payload[f.id] = [raw];
            }
          }
        }
        else if (f.type === 'password' && _editId && !el.value) continue; // Don't overwrite PIN if empty on edit
        else if (f.type === 'password' && el.value) {
          payload[f.id] = await hashPin(el.value);
        }
        else if (f.readonly && _editId && _editRecord?.[f.id] !== undefined) {
          payload[f.id] = _editRecord[f.id];
        }
        else if (_editId && !el.value && _editRecord?.[f.id] !== undefined && (f.id === 'class_id' || f.id === 'program_id' || f.id === 'level_id' || f.id === 'institution_id')) {
          payload[f.id] = _editRecord[f.id];
        }
        else payload[f.id] = el.value || null;
      }

      // Convert empty string prerequisite to null for UUID column safety
      if (payload.prerequisite_test_id === '') {
        payload.prerequisite_test_id = null;
      }
      if ('prerequisite_id' in payload) {
        if (!payload.prerequisite_test_id) {
          payload.prerequisite_test_id = payload.prerequisite_id;
        }
        delete payload.prerequisite_id;
      }

      // Prerequisite Test Validation: Must fill if level and order are not Level A and Order 1
      if (_currentSection === 'Tests' || _currentSection === 'tests') {
        // Prerequisite logic handled in Test Builder
      }

      // Never send display_name or non-existent columns (causes Postgres 428C9 or PGRST204)
      delete payload.display_name;
      delete payload.duration_minutes;
      delete payload.prerequisite_id;

      const targetTable = (_currentSection || '').replace('-', '_');
      const normTarget = (targetTable || '').toLowerCase();

      // Synchronize dynamic payload for vocabulary tests / dynamic shells
      if (normTarget === 'tests' && _editRecord) {
        delete payload.duration_minutes;
        if (_editRecord.payload && typeof _editRecord.payload === 'object') {
          payload.payload = {
            ..._editRecord.payload,
            ...(payload.answer_type ? { answer_type: payload.answer_type } : {}),
            ...(payload.working_duration_minutes !== undefined && payload.working_duration_minutes !== null ? {
              working_duration_minutes: payload.working_duration_minutes,
              duration_minutes: payload.working_duration_minutes
            } : {}),
            ...(payload.minimum_required_score !== undefined && payload.minimum_required_score !== null ? {
              minimum_required_score: payload.minimum_required_score
            } : {}),
            ...(payload.question_order ? { question_order: payload.question_order } : {})
          };
        }
      }

      if (_currentSection === 'students') {
        if (payload.name) payload.name = cleanStudentName(payload.name);
        if (payload.batch_id) {
          try {
            const bList = await adminFetchAll('batches', 'id, program_id, programs(institution_id)');
            const bMatch = (bList || []).find(b => b.id === payload.batch_id);
            if (bMatch) {
              if (bMatch.program_id) payload.program_id = bMatch.program_id;
              if (bMatch.programs?.institution_id) payload.institution_id = bMatch.programs.institution_id;
            }
          } catch (e) { console.warn('Sync batch error in crud-modal:', e); }
        }
      }
      try {
        let payloadToSave = { ...payload };

        if (targetTable === 'classes') {
          let lvlNum = 1;
          if (payloadToSave.level_id) {
            const cachedLevels = await adminFetchAll('levels').catch(() => []);
            const lvlObj = (cachedLevels || []).find(l => l.id === payloadToSave.level_id);
            if (lvlObj?.level_number) lvlNum = lvlObj.level_number;
          }
          if (!payloadToSave.code || !payloadToSave.code.trim()) {
            const raw = (payloadToSave.name || '').toUpperCase();
            const cachedPrograms = payloadToSave.program_id ? await adminFetchAll('programs').catch(() => []) : [];
            const progObj = payloadToSave.program_id ? (cachedPrograms || []).find(p => p.id === payloadToSave.program_id) : null;
            let progAbbr = 'CMP';
            if (raw.includes('CAMP') || (progObj && (progObj.name || '').toUpperCase().includes('CAMP'))) {
              progAbbr = 'CMP';
            } else if (raw.includes('EVNIKOM') || (progObj && (progObj.name || '').toUpperCase().includes('EVNIKOM'))) {
              progAbbr = 'EVN';
            } else if (raw.includes('SHERATON') || (progObj && (progObj.name || '').toUpperCase().includes('SHERATON'))) {
              progAbbr = 'SHR';
            } else if (raw.includes('TAMATA') || (progObj && (progObj.name || '').toUpperCase().includes('TAMATA'))) {
              progAbbr = 'TMT';
            } else if (progObj && progObj.code) {
              progAbbr = progObj.code.slice(0, 3).toUpperCase();
            }

            let classAbbr = 'VOCAB';
            if (raw.includes('BASIC')) classAbbr = 'BASIC';
            else if (raw.includes('STORY')) classAbbr = 'STORY';
            else if (raw.includes('SPEAK')) classAbbr = 'SPEAK';
            else if (raw.includes('VOCAB')) classAbbr = 'VOCAB';
            else {
              const words = raw.split(/\s+/).filter(w => !['CAMP', '1ST', '2ND', '3RD', 'LEVEL'].includes(w));
              classAbbr = (words[0] || 'CLASS').slice(0, 5);
            }
            payloadToSave.code = `${progAbbr}-${lvlNum}${classAbbr}`;
          } else {
            payloadToSave.code = payloadToSave.code.trim().toUpperCase();
          }
        }

        let inserted = null;
        if (_editId) {
          try {
            await adminUpdate(targetTable, _editId, payloadToSave);
          } catch (err) {
            if (targetTable === 'levels' && payloadToSave.program_id && (err.message?.includes('program_id') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
              delete payloadToSave.program_id;
              await adminUpdate(targetTable, _editId, payloadToSave);
            } else if (normTarget === 'tests') {
              let retried = false;
              if ('program_id' in payloadToSave && (err.message?.includes('program_id') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
                delete payloadToSave.program_id;
                retried = true;
              }
              if ('prerequisite_test_id' in payloadToSave && (err.message?.includes('prerequisite') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
                delete payloadToSave.prerequisite_test_id;
                delete payloadToSave.prerequisite_id;
                retried = true;
              }
              if ('test_order' in payloadToSave && (err.message?.includes('order') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
                delete payloadToSave.test_order;
                retried = true;
              }
              if (retried) {
                await adminUpdate(targetTable, _editId, payloadToSave);
              } else {
                throw err;
              }
            } else {
              throw err;
            }
          }
          if (normTarget === 'tests' && payloadToSave.answer_type && _editId) {
            // Modern tests encapsulate answer_type within the tests record itself
          }
          if (targetTable === 'classes') {
            try {
              const sb = await getSupabase();
              if (sb) {
                await sb.from('class_levels').delete().eq('class_id', _editId);
                if (payloadToSave.level_id) {
                  await sb.from('class_levels').insert({ class_id: _editId, level_id: payloadToSave.level_id });
                }
              }
            } catch (clErr) {
              console.warn('[crud-modals] class_levels sync notice:', clErr);
            }
          }
          showToast('Record updated.', 'success');
        } else {
          // If manually adding a student, check if identical student already exists in same class
          if (_currentSection === 'students') {
            const existingList = await adminFetchAll('students');
            const existingMatch = existingList.find(s => !s.deleted_at && s.program_id === payload.program_id && (s.name || '').toLowerCase().trim() === (payload.name || '').toLowerCase().trim());
            if (existingMatch) {
              if (payload.is_active !== undefined) {
                payload.program_status = payload.is_active ? 'ACTIVE' : 'INACTIVE';
              }
              await adminUpdate('students', existingMatch.id, { ...payload, updated_at: new Date().toISOString() });
              showToast('A student with this name already exists in the class. Data successfully merged/updated!', 'success');
              crudModal.classList.add('hidden');
              if (typeof window.loadSection === 'function') window.loadSection('students');
              return;
            }
          }
          try {
            if (targetTable === 'students' && payloadToSave.is_active !== undefined) {
              payloadToSave.program_status = payloadToSave.is_active ? 'ACTIVE' : 'INACTIVE';
            }
            inserted = await adminInsert(targetTable, payloadToSave);
          } catch (err) {
            if (targetTable === 'levels' && payloadToSave.program_id && (err.message?.includes('program_id') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
              delete payloadToSave.program_id;
              inserted = await adminInsert(targetTable, payloadToSave);
            } else if (targetTable === 'Tests') {
              let retried = false;
              if ('program_id' in payloadToSave && (err.message?.includes('program_id') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
                delete payloadToSave.program_id;
                retried = true;
              }
              if ('prerequisite_test_id' in payloadToSave && (err.message?.includes('prerequisite') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
                delete payloadToSave.prerequisite_test_id;
                delete payloadToSave.prerequisite_id;
                retried = true;
              }
              if ('Test_order' in payloadToSave && (err.message?.includes('order') || err.message?.includes('PGRST204') || err.message?.includes('400'))) {
                delete payloadToSave.Test_order;
                retried = true;
              }
              if (retried) {
                inserted = await adminInsert(targetTable, payloadToSave);
              } else {
                throw err;
              }
            } else {
              throw err;
            }
          }
          if (targetTable === 'classes' && inserted?.id && payloadToSave.level_id) {
            try {
              const sb = await getSupabase();
              if (sb) {
                await sb.from('class_levels').insert({ class_id: inserted.id, level_id: payloadToSave.level_id });
              }
            } catch (clErr) {
              console.warn('[crud-modals] class_levels sync notice:', clErr);
            }
          }
          showToast('Record added.', 'success');
        }
        if (targetTable === 'batches') {
          const savedBatchId = _editId || inserted?.id || null;
          if (savedBatchId) {
            const dw = document.getElementById('field-duration_weeks')?.value;
            const mpw = document.getElementById('field-meetings_per_week')?.value;
            const tm = document.getElementById('field-total_meetings')?.value;
            const cm = document.getElementById('field-current_meeting')?.value;
            await saveBatchScheduleConfig(savedBatchId, {
              durationWeeks: dw ? parseInt(dw, 10) : 4,
              meetingsPerWeek: mpw ? parseInt(mpw, 10) : 6,
              totalMeetings: tm ? parseInt(tm, 10) : undefined,
              currentMeeting: cm ? parseInt(cm, 10) : null
            });
          }
        }
        window.isProfileDirty = false;
        _editRecord = null;
        _editId = null;
        crudModal.classList.add('hidden');
        if (typeof window.loadSection === 'function') {
          window.loadSection(window._activeSectionAlias || _currentSection);
        }
      } catch(e) {
        showToast('Save failed: ' + e.message, 'error');
      }
    });


    // Note: window._editRecord is centralized in app.js

    // Note: window._deleteRecord and delete-confirm-btn are centralized with cascade safeguards in app.js


    // Modal close handlers
    ['close-crud-modal','crud-cancel-btn'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', async () => {
        if (window.isProfileDirty) {
          const ok = await window.showAdminConfirm({
            title: 'UNSAVED CHANGES',
            message: 'You have unsaved changes. Are you sure you want to close?',
            confirmText: 'DISCARD',
            danger: true
          });
          if (!ok) return;
        }
        window.isProfileDirty = false;
        _editRecord = null;
        _editId = null;
        crudModal?.classList.add('hidden');
        if (crudForm) {
          crudForm.reset();
          crudForm.innerHTML = '';
        }
      });
    });
    ['delete-cancel-btn'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', () => {
        document.getElementById('delete-modal')?.classList.add('hidden');
      });
    });

} // end _initCrudModals

// ============================================================
// DUPLICATE STUDENTS & QUESTIONS MODAL CONTROLLERS
// ============================================================
let currentDupStudScope = 'all';
let dupStudentGroups = [];
let currentDupQTab = 'same_test';
let _dupModalsInitialized = false;

function _initDuplicateModals() {
  if (_dupModalsInitialized) return;
  const dupStudModal = document.getElementById('duplicate-students-modal');
  const dupQModal = document.getElementById('duplicate-questions-modal');
  if (!dupStudModal && !dupQModal) return; // DOM not ready yet
  _dupModalsInitialized = true;

  // --- Student Duplicate Modal Events ---
  document.getElementById('close-dup-students-modal')?.addEventListener('click', () => {
    dupStudModal?.classList.add('hidden');
    if (typeof window.loadSection === 'function') window.loadSection('students');
  });

  document.getElementById('btn-merge-all-visible-students')?.addEventListener('click', async () => {
    if (!dupStudentGroups || dupStudentGroups.length === 0) {
      showToast('No duplicate student groups to merge.', 'info');
      return;
    }
    const ok = await window.showAdminConfirm({
      title: 'QUICK-MERGE DUPLICATES',
      message: `Are you sure you want to quick-merge ALL ${dupStudentGroups.length} visible groups into their respective primary profiles?`,
      confirmText: 'MERGE ALL',
      danger: true
    });
    if (!ok) return;

    showLoading('Batch merging duplicate students...');
    try {
      let successCount = 0;
      for (const group of dupStudentGroups) {
        const primaryId = group.recommendedPrimaryId || (group.candidates && group.candidates[0]?.id);
        if (!primaryId || !group.candidates) continue;
        for (const cand of group.candidates) {
          if (cand.id !== primaryId) {
            await mergeStudentPair(primaryId, cand.id);
            successCount++;
          }
        }
      }
      hideLoading();
      showToast(`Successfully processed batch merge (${successCount} records merged).`, 'success');
      await loadDuplicateStudents(currentDupStudScope);
    } catch (err) {
      hideLoading();
      showToast(`Batch merge interrupted: ${err.message}`, 'error');
      await loadDuplicateStudents(currentDupStudScope);
    }
  });

  // --- Question Duplicate Modal Events ---
  document.getElementById('close-dup-questions-modal')?.addEventListener('click', () => {
    dupQModal?.classList.add('hidden');
  });

  document.getElementById('dup-q-test-select')?.addEventListener('change', () => loadDuplicateQuestions());

  document.querySelectorAll('.dup-q-tab-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      document.querySelectorAll('.dup-q-tab-btn').forEach(b => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-secondary');
      });
      const target = e.currentTarget;
      target.classList.remove('btn-secondary');
      target.classList.add('btn-primary');
      currentDupQTab = target.dataset.qtab || 'same_test';
      await loadDuplicateQuestions();
    });
  });

  const batchCleanQuestionsHandler = async () => {
    const dupQTestselect = document.getElementById('dup-q-test-select');
    const testId = dupQTestselect?.value || null;
    if (!testId) {
      showToast('Please select a specific Test from the filter above to perform Batch Auto-Resolve.', 'warning');
      return;
    }
    const ok = await window.showAdminConfirm({
      title: 'BATCH RESOLVE QUESTIONS',
      message: 'Are you sure you want to batch resolve ALL duplicate questions for this Test? This is irreversible.',
      confirmText: 'RESOLVE ALL',
      danger: true
    });
    if (!ok) return;

    showLoading('Batch resolving duplicate questions...');
    try {
      const res = await batchResolveTestDuplicateQuestions(testId);
      hideLoading();
      showToast(`Successfully processed Test: repointed ${res.totalRepointedAnswers || 0} answers across ${res.groupsResolved || 0} duplicate groups.`, 'success');
      await loadDuplicateQuestions();
    } catch (err) {
      hideLoading();
      showToast(`Batch resolve failed: ${err.message}`, 'error');
      await loadDuplicateQuestions();
    }
  };

  document.getElementById('btn-batch-clean-test-questions')?.addEventListener('click', batchCleanQuestionsHandler);
}

// --- STUDENT DUPLICATE LOADER ---
async function loadDuplicateStudents(scope = 'all') {
  const dupStudContent = document.getElementById('dup-students-content');
  if (!dupStudContent) return;
  dupStudContent.innerHTML = (window.getLoadingStateHtml || ((msg) => `<div class="topscore-loading-center"><div class="spinner"></div><p class="loading-text">${msg}</p></div>`))('Scanning for duplicate students...');
  try {
    const duplicateGroups = await detectDuplicateStudents('all');
    dupStudentGroups = duplicateGroups || [];

    // Update counters
    const sameCount = dupStudentGroups.filter(g => g.isSameClass).length;
    const crossCount = dupStudentGroups.filter(g => !g.isSameClass).length;
    const totalGroups = dupStudentGroups.length;

    const totalCountEl = document.getElementById('dup-stud-total-count');
    const sameCountEl = document.getElementById('dup-stud-same-count');
    const crossCountEl = document.getElementById('dup-stud-cross-count');
    const mergeAllBtn = document.getElementById('btn-merge-all-visible-students');

    if (totalCountEl) totalCountEl.textContent = `${totalGroups} group${totalGroups !== 1 ? 's' : ''}`;
    if (sameCountEl) sameCountEl.textContent = sameCount;
    if (crossCountEl) crossCountEl.textContent = crossCount;

    if (dupStudentGroups.length === 0) {
      if (mergeAllBtn) {
        mergeAllBtn.disabled = true;
        mergeAllBtn.style.opacity = '0.5';
        mergeAllBtn.style.cursor = 'not-allowed';
      }
      dupStudContent.innerHTML = `<div class="empty-state p-6 text-center"><p>${getSvgIcon('check-circle', 16)} No duplicate students found.</p></div>`;
      return;
    }

    if (mergeAllBtn) {
      mergeAllBtn.disabled = false;
      mergeAllBtn.style.opacity = '1';
      mergeAllBtn.style.cursor = 'pointer';
    }

    const renderGroups = () => {
      let html = '';
      dupStudentGroups.forEach((group, gIdx) => {
        const primaryCandidate = (group.candidates || []).find(c => c.id === group.recommendedPrimaryId) || group.candidates?.[0];
        const otherCandidates = (group.candidates || []).filter(c => c.id !== primaryCandidate?.id);
        const totalAttempts = (group.candidates || []).reduce((acc, c) => acc + (c.attemptsCount || 0), 0);

        // Determine resulting batch & display
        const primaryBatchNum = (primaryCandidate?.batches?.name || primaryCandidate?.batchName || '').replace(/^batch\s*/i, '').trim();
        const otherCandidateWithBatch = otherCandidates.find(c => {
          const b = (c.batches?.name || c.batchName || '').replace(/^batch\s*/i, '').trim();
          return b && b !== primaryBatchNum && b !== 'Unassigned';
        });
        const otherBatchNum = otherCandidateWithBatch ? (otherCandidateWithBatch.batches?.name || otherCandidateWithBatch.batchName || '').replace(/^batch\s*/i, '').trim() : '';

        // Suffix preview: - Repeat <earlier batch> or - Alumni <batch> or clean
        let resultSuffixHtml = '';
        const pNum = parseInt(primaryBatchNum.replace(/\D/g, ''), 10);
        const oNum = parseInt(otherBatchNum.replace(/\D/g, ''), 10);
        const hasBothBatches = Boolean(primaryBatchNum && otherBatchNum && primaryBatchNum !== otherBatchNum);

        if (hasBothBatches) {
          const isPrimaryNewer = (!isNaN(pNum) && !isNaN(oNum))
            ? pNum > oNum
            : new Date(primaryCandidate?.created_at || 0) >= new Date(otherCandidates[0]?.created_at || 0);

          if (isPrimaryNewer) {
            // Student is active in newer batch, repeating from earlier batch (user rule: suffix must show earlier batch!)
            resultSuffixHtml = `<span style="color: var(--repeat-tag-color, var(--bev-purple, #6b21a8)); font-weight: var(--fw-strong, 600); font-size: 12px; margin-left: 6px;">(Repeat - ${escapeHtml(otherBatchNum)})</span>`;
          } else {
            // User manually selected earlier batch as primary
            if ((primaryCandidate?.program_status || '').toUpperCase() === 'ALUMNI' || primaryCandidate?.level_id === 99) {
              resultSuffixHtml = `<span style="color: var(--alumni-tag-color, #a855f7); font-weight: var(--fw-strong, 600); font-size: 12px; margin-left: 6px;">(Alumni - ${escapeHtml(primaryBatchNum)})</span>`;
            }
          }
        } else if ((primaryCandidate?.program_status || '').toUpperCase() === 'ALUMNI' || primaryCandidate?.level_id === 99) {
          resultSuffixHtml = `<span style="color: var(--alumni-tag-color, #a855f7); font-weight: var(--fw-strong, 600); font-size: 12px; margin-left: 6px;">(Alumni - ${escapeHtml(primaryBatchNum)})</span>`;
        }

        const activeBatchDisplay = primaryBatchNum ? `Batch ${primaryBatchNum}` : 'Unassigned';

        // Same Class vs Cross-Class label (Strict Zero-Pill / Zero-Box Invariant: clean unboxed text)
        const isSameClass = group.isSameClass ?? (group.candidates || []).every(c => c.batch_id === group.candidates[0]?.batch_id);
        const typeTagHtml = isSameClass
          ? `<span style="color: var(--primary-tactical); font-size: 12px; font-weight:var(--fw-strong); margin-left: 6px;">(Same Class)</span>`
          : `<span style="color: var(--quad-b, #f47c2d); font-size: 12px; font-weight:var(--fw-strong); margin-left: 6px;">(Cross-Class)</span>`;

        html += `
          <div class="card" style="padding: 10px; margin-bottom: 10px; background: var(--admin-bg-card, #111111); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; flex-shrink: 0 !important; min-height: auto !important; overflow: visible !important;">
            <div style="font-size: 14px; font-weight:var(--fw-strong); color: var(--admin-text-main, #f8fafc); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; white-space: nowrap;">
                <span>Duplicate Group ${gIdx + 1} &mdash; Name:</span>
                <span style="color: #cccccc; font-weight:var(--fw-strong);">&ldquo;${escapeHtml(group.name)}&rdquo;</span>
                ${typeTagHtml}
              </div>
              <div style="display: flex; align-items: center; gap: 6px; background: var(--admin-bg-card, #111111); border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 10px; padding: 4px 10px; font-size: 12px; white-space: nowrap;">
                <span style="color: var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong); text-transform: uppercase; font-size: 12px; letter-spacing: 0.04em;">RESULT:</span>
                <strong style="color: #cccccc; font-size: 12px;">${escapeHtml(group.name)}</strong>
                ${resultSuffixHtml}
                <span style="color: rgba(255,255,255,0.25);">&bull;</span>
                <span style="color: var(--primary-tactical); font-weight:var(--fw-strong);">${escapeHtml(activeBatchDisplay)}</span>
                <span style="color: rgba(255,255,255,0.25);">&bull;</span>
                <span style="color: var(--grade-a, #22c55e); font-weight:var(--fw-strong);">${totalAttempts} ATTEMPTS</span>
              </div>
            </div>
            <div style="width: 100%;">
              <table class="admin-standard-table" style="width: 100%; border-collapse: collapse; font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; table-layout: auto;">
                <thead>
                  <tr style="height: 30px; border-bottom: 1.5px solid rgba(255, 255, 255, 0.12); background: var(--admin-bg-card, #111111);">
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 90px; white-space: nowrap !important;">RECORD UUID</th>
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 140px; white-space: nowrap !important;">PROGRAM / LEVEL</th>
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 90px; white-space: nowrap !important;">BATCH</th>
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 75px; white-space: nowrap !important;">INSTITUTION</th>
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 100px; white-space: nowrap !important;">ATTEMPTS</th>
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 95px; white-space: nowrap !important;">CREATED AT</th>
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 220px; white-space: nowrap !important;">ACTION</th>
                    <th style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: var(--admin-text-muted, #94a3b8); text-transform: uppercase; letter-spacing: 0.04em; text-align: center; width: 250px; white-space: nowrap !important;">RESULT PREVIEW</th>
                  </tr>
                </thead>
                <tbody>
          `;
          (group.candidates || []).forEach((student, sIdx) => {
            const isPrimary = student.id === group.recommendedPrimaryId || (!group.recommendedPrimaryId && sIdx === 0);
            const createdDateStr = student.created_at ? new Date(student.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
            const rawBatchName = student.batchName || student.batches?.name || '';
            const batchDisplay = rawBatchName ? (rawBatchName.replace(/^batch\s*/i, '').trim() || '—') : 'Unassigned';
            const progDisplay = student.programName || student.programs?.name || '—';
            const levelDisplay = student.levelName || student.levels?.name || '';
            const instDisplay = student.institutionName || student.programs?.institutions?.code || student.institutions?.name || '—';
            const attCount = typeof student.attemptsCount === 'number' ? student.attemptsCount : 0;

            html += `
                  <tr style="height: 40px; min-height: 40px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); ${isPrimary ? 'background: rgba(34, 197, 94, 0.12);' : ''}">
                    <td style="padding: 0 10px; font-family: var(--fm-font-sans, 'Inter', sans-serif); font-size: 12px; color: var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong); white-space: nowrap !important;">${student.id.substring(0,8)}...</td>
                    <td style="padding: 0 10px; font-size: 12px; white-space: nowrap !important; line-height: 40px;">
                      <strong style="color: var(--admin-text-main, #f8fafc); font-weight:var(--fw-strong); font-size: 12px;">${escapeHtml(progDisplay)}</strong>
                      ${levelDisplay ? ` <span style="color: var(--grade-star, #a855f7); font-weight:var(--fw-strong); font-size: 12px;">(${escapeHtml(levelDisplay)})</span>` : ''}
                    </td>
                    <td style="padding: 0 10px; font-size: 12px; font-weight:var(--fw-strong); color: ${batchDisplay !== 'Unassigned' ? 'var(--primary-tactical)' : '#94a3b8'}; line-height: 40px; white-space: nowrap !important;">${escapeHtml(batchDisplay)}</td>
                    <td style="padding: 0 10px; font-size: 12px; line-height: 40px; white-space: nowrap !important;">
                      <span style="font-size: 12px !important; font-weight:var(--fw-strong); color: ${instDisplay === 'TOP' ? 'var(--quad-b, #f47c2d)' : 'var(--quad-a, #ef4444)'}; display: inline-block; white-space: nowrap !important;">${escapeHtml(instDisplay)}</span>
                    </td>
                    <td style="padding: 0 10px; font-size: 12px; line-height: 40px; white-space: nowrap !important;">
                      <span style="display: inline-block; color: ${attCount > 0 ? 'var(--quad-c)' : '#94a3b8'}; font-weight:var(--fw-strong); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap !important;">${attCount} ATTEMPTS</span>
                    </td>
                    <td style="padding: 0 10px; font-size: 12px; color: var(--admin-text-muted, #94a3b8); font-variant-numeric: tabular-nums; line-height: 40px; white-space: nowrap !important;">${createdDateStr}</td>
                    <td style="padding: 0 10px; text-align: right; white-space: nowrap !important; line-height: 40px;">
                      ${isPrimary ? `
                        <span style="display: inline-flex; align-items: center; justify-content: center; height: 30px; padding: 0 8px; color: var(--grade-a, #22c55e) !important; font-weight:var(--fw-strong) !important; font-size: 12px !important; text-transform: uppercase; letter-spacing: 0.04em; white-space: nowrap !important;">PRIMARY TARGET</span>
                      ` : `
                        <div style="display: inline-flex; gap: 6px; align-items: center; justify-content: flex-end; white-space: nowrap !important;">
                          <button type="button" class="btn btn-secondary btn-sm btn-set-primary" data-gidx="${gIdx}" data-id="${student.id}" style="height: 30px !important; min-height: 30px !important; line-height: 20px !important; padding: 0 8px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.25); white-space: nowrap !important;" title="Set this student as the primary profile to keep">Set as Primary</button>
                          <button type="button" class="btn btn-warning btn-sm btn-merge-student" data-primary="${group.recommendedPrimaryId}" data-secondary="${student.id}" style="height: 30px !important; min-height: 30px !important; line-height: 20px !important; padding: 0 10px !important; font-size: 12px !important; font-weight:var(--fw-strong); border-radius: 10px; text-transform: uppercase; letter-spacing: 0.04em; white-space: nowrap !important;">Merge to Primary</button>
                        </div>
                      `}
                    </td>
                    <td style="padding: 0 10px; font-size: 12px; white-space: nowrap !important; line-height: normal; vertical-align: middle;">
                      ${isPrimary ? `
                        <div>
                          <div style="display: flex; align-items: center; gap: 4px;">
                            <span style="color: #cccccc; font-weight:var(--fw-strong); font-size: 12px;">${escapeHtml(group.name)}</span>
                            ${resultSuffixHtml}
                            <span style="color: var(--grade-a, #22c55e); font-size: 12px; font-weight:var(--fw-strong); text-transform: uppercase; margin-left: 4px;">[KEPT ACTIVE]</span>
                          </div>
                          <div style="font-size: 12px; color: var(--admin-text-muted, #94a3b8); margin-top: 1px;">
                            <span style="color: var(--grade-a, #22c55e); font-weight:var(--fw-strong);">${totalAttempts} attempts</span> &bull; <span style="color: var(--quad-c); font-weight:var(--fw-strong);">${escapeHtml(activeBatchDisplay)}</span>
                          </div>
                        </div>
                      ` : `
                        <div>
                          <div style="color: var(--admin-text-muted, #94a3b8); font-size: 12px; font-weight:var(--fw-strong);">
                            Merged &rarr; <span style="color: var(--grade-e, #ef4444); font-weight:var(--fw-strong);">Soft-Deleted</span>
                          </div>
                          <div style="font-size: 12px; color: #64748b; margin-top: 1px;">
                            Data & ${attCount} attempts moved to Primary
                          </div>
                        </div>
                      `}
                    </td>
                  </tr>
            `;
          });
          html += `
                </tbody>
              </table>
            </div>
          </div>
        `;
      });
      dupStudContent.innerHTML = html;

      // Attach individual merge listeners
      dupStudContent.querySelectorAll('.btn-merge-student').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const primaryId = e.currentTarget.dataset.primary;
          const secondaryId = e.currentTarget.dataset.secondary;
          const ok = await window.showAdminConfirm({
            title: 'MERGE STUDENT PROFILE',
            message: 'Merge this student into the primary profile? All Test attempts and progress will be transferred, and this duplicate profile will be soft-deleted. This cannot be undone.',
            confirmText: 'MERGE',
            danger: true
          });
          if (!ok) return;

          e.currentTarget.disabled = true;
          e.currentTarget.innerHTML = '<div class="spinner" style="width:12px;height:10px;"></div>';
          try {
            const res = await mergeStudentPair(primaryId, secondaryId);
            showToast(`Successfully merged student! Transferred ${res.transferredAttempts || 0} attempts and ${res.transferredProgress || 0} progress records.`, 'success');
            await loadDuplicateStudents('all');
          } catch (err) {
            showToast(`Merge failed: ${err.message}`, 'error');
            e.currentTarget.disabled = false;
            e.currentTarget.textContent = 'Merge to Primary';
          }
        });
      });

      // Attach set as primary listener
      dupStudContent.querySelectorAll('.btn-set-primary').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const gIdx = parseInt(e.currentTarget.dataset.gidx, 10);
          const targetId = e.currentTarget.dataset.id;
          if (dupStudentGroups[gIdx]) {
            dupStudentGroups[gIdx].recommendedPrimaryId = targetId;
            renderGroups();
          }
        });
      });
    };

    renderGroups();

  } catch (err) {
    console.error('Error loading duplicate students:', err);
    dupStudContent.innerHTML = `<div class="empty-state p-6 text-center text-danger"><p>Error loading duplicate students: ${escapeHtml(err.message)}</p></div>`;
  }
}

// --- QUESTION DUPLICATE LOADER ---
async function loadDuplicateQuestions() {
  const dupQContent = document.getElementById('dup-questions-content');
  const dupQTestselect = document.getElementById('dup-q-test-select');
  if (!dupQContent) return;

  dupQContent.innerHTML = (window.getLoadingStateHtml || ((msg) => `<div class="topscore-loading-center"><div class="spinner"></div><p class="loading-text">${msg}</p></div>`))('Scanning for duplicate questions...');
  try {
    const testId = dupQTestselect?.value || null;
    const data = await detectDuplicateQuestions(testId);

    // Update count badges
    const sameCountEl = document.getElementById('dup-q-same-count');
    if (sameCountEl) sameCountEl.textContent = data.totalSameTestDupCount || 0;
    const orderCountEl = document.getElementById('dup-q-order-count');
    if (orderCountEl) orderCountEl.textContent = (data.sameTestOrderConflicts || []).length;
    const crossCountEl = document.getElementById('dup-q-cross-count');
    if (crossCountEl) crossCountEl.textContent = (data.crossTestDuplicates || []).length;

    // View tab 1: SAME Test DUPLICATES
    if (currentDupQTab === 'same_test' || currentDupQTab === 'same_Test') {
      if (!data.sameTestDuplicates || data.sameTestDuplicates.length === 0) {
        dupQContent.innerHTML = `<div class="empty-state p-6 text-center"><p>${getSvgIcon('check-circle', 16)} No duplicate questions found in this test scope.</p></div>`;
        return;
      }

      let html = '';
      data.sameTestDuplicates.forEach((group) => {
        const TestTitle = group.TestTitle || 'Unknown Test';
        const primaryQ = group.candidates[0];

        let optsDisplay = '';
        if (primaryQ.options_json) {
          try {
            const opts = typeof primaryQ.options_json === 'string' ? JSON.parse(primaryQ.options_json) : primaryQ.options_json;
            optsDisplay = Array.isArray(opts) ? opts.join(' | ') : String(primaryQ.options_json);
          } catch {
            optsDisplay = String(primaryQ.options_json);
          }
        }

        html += `
          <div class="card p-4 mb-4" style="border-left:4px solid var(--clr-warning); background:var(--clr-surface, #222222); border-radius:10px;">
            <div class="d-flex justify-between align-center mb-2 flex-wrap gap-2">
              <div class="fw-700" style="color:var(--admin-text-main, #f8fafc);">Duplicate Question in: ${escapeHtml(TestTitle)}</div>
              <button class="btn btn-warning btn-sm btn-resolve-q-group" data-primary="${primaryQ.id}" style="font-size: 12px;">Auto-Resolve Group</button>
            </div>
            <div class="text-sm mb-3 px-3 py-2 rounded" style="background:rgba(0,0,0,0.2); border:1px solid rgba(255,255,255,0.08);">
              <div class="mb-2"><strong>Text:</strong> ${escapeHtml(primaryQ.question_text)}</div>
              ${optsDisplay ? `<div class="mb-2 text-muted"><strong>Options:</strong> ${escapeHtml(optsDisplay)}</div>` : ''}
              <div class="text-muted"><strong>Correct Answer:</strong> ${escapeHtml(primaryQ.correct_answer || '-')}</div>
            </div>
            <table class="table-sm w-100 text-xs" style="border-collapse:collapse; width:100%;">
              <thead>
                <tr style="border-bottom:1px solid rgba(255,255,255,0.1); text-align:left;">
                  <th style="padding:6px 4px;">ID</th>
                  <th style="padding:6px 4px;">ORDER</th>
                  <th style="padding:6px 4px;">MODULE</th>
                  <th style="padding:6px 4px;">LOGGED ANSWERS</th>
                  <th style="padding:6px 4px;">CREATED AT</th>
                  <th style="padding:6px 4px; text-align:right;">STATUS</th>
                </tr>
              </thead>
              <tbody>
        `;
        group.candidates.forEach((q, qIdx) => {
          html += `
                <tr style="${qIdx === 0 ? 'background:rgba(var(--grade-a-rgb, 34, 197, 94), 0.1);' : 'background:rgba(var(--grade-e-rgb, 255, 0, 0), 0.05);'} border-bottom:1px solid rgba(255,255,255,0.05);">
                  <td style="padding:6px 4px; font-family: 'Inter', sans-serif;">${q.id.substring(0,8)}...</td>
                  <td style="padding:6px 4px; font-weight:var(--fw-strong);">#${q.question_order}</td>
                  <td style="padding:6px 4px;">${escapeHtml(q.answer_type)}</td>
                  <td style="padding:6px 4px;" class="fw-700 text-primary">${q.answersCount || 0}</td>
                  <td style="padding:6px 4px; color:var(--admin-text-muted, #94a3b8);">${new Date(q.created_at).toLocaleDateString()}</td>
                  <td style="padding:6px 4px; text-align:right;">${qIdx === 0 ? '<span style="color:var(--grade-a); font-weight:var(--fw-strong); font-size:12px;">Primary (Keep)</span>' : '<span style="color:var(--grade-e); font-weight:var(--fw-strong); font-size:12px;">Duplicate (Remove)</span>'}</td>
                </tr>
          `;
        });
        html += `
              </tbody>
            </table>
          </div>
        `;
      });
      dupQContent.innerHTML = html;

      // Attach resolve listeners
      dupQContent.querySelectorAll('.btn-resolve-q-group').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const primaryId = e.currentTarget.dataset.primary;
          const group = data.sameTestDuplicates.find(g => g.recommendedPrimaryId === primaryId);
          if (!group) return;

          const ok = await window.showAdminConfirm({
            title: 'RESOLVE DUPLICATE GROUP',
            message: 'Resolve this duplicate question group? All student answers tied to the duplicates will be repointed to the primary question, and the duplicates will be removed. Finally, questions will be re-sequenced.',
            confirmText: 'RESOLVE',
            danger: true
          });
          if (!ok) return;

          e.currentTarget.disabled = true;
          e.currentTarget.innerHTML = '<div class="spinner" style="width:12px;height:10px;"></div>';
          try {
            let count = 0;
            for (let i = 1; i < group.candidates.length; i++) {
              await resolveDuplicateQuestionGroup(group.recommendedPrimaryId, group.candidates[i].id, false);
              count++;
            }
            await resequenceTestQuestions(group.testId);
            showToast(`Resolved! Repointed answers. ${count} duplicates removed.`, 'success');
            await loadDuplicateQuestions();
          } catch (err) {
            showToast(`Resolve failed: ${err.message}`, 'error');
            e.currentTarget.disabled = false;
            e.currentTarget.textContent = 'Auto-Resolve Group';
          }
        });
      });
      return;
    }

    // View tab 2: ORDER CONFLICTS
    if (currentDupQTab === 'order_conflicts') {
      if (!data.sameTestOrderConflicts || data.sameTestOrderConflicts.length === 0) {
        dupQContent.innerHTML = `<div class="empty-state p-6 text-center"><p>${getSvgIcon('check-circle', 16)} No question order conflicts detected.</p></div>`;
        return;
      }

      let html = '';
      data.sameTestOrderConflicts.forEach((group) => {
        const TestTitle = group.TestTitle || 'Unknown Test';
        html += `
          <div class="card p-4 mb-4" style="border-left:4px solid var(--clr-info); background:var(--clr-surface, #222222); border-radius:10px;">
            <div class="d-flex justify-between align-center mb-2 flex-wrap gap-2">
              <div class="fw-700" style="color:var(--admin-text-main, #f8fafc);">Order Conflict (#${group.order}) in: ${escapeHtml(TestTitle)}</div>
              <button class="btn btn-secondary btn-sm btn-resequence-Test" data-test="${group.testId}" style="font-size: 12px;">Resequence Test (1..N)</button>
            </div>
            <table class="table-sm w-100 text-xs" style="border-collapse:collapse; width:100%;">
              <thead>
                <tr style="border-bottom:1px solid rgba(255,255,255,0.1); text-align:left;">
                  <th style="padding:6px 4px;">ORDER</th>
                  <th style="padding:6px 4px;">QUESTION TEXT</th>
                  <th style="padding:6px 4px;">MODULE</th>
                </tr>
              </thead>
              <tbody>
                ${group.candidates.map(q => `
                  <tr style="border-bottom:1px solid rgba(255,255,255,0.05);">
                    <td style="padding:6px 4px; font-weight:var(--fw-strong); color:var(--grade-c);">#${q.question_order}</td>
                    <td style="padding:6px 4px;">${escapeHtml(q.question_text || '')}</td>
                    <td style="padding:6px 4px;">${escapeHtml(q.answer_type || '')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      });
      dupQContent.innerHTML = html;

      dupQContent.querySelectorAll('.btn-resequence-Test').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const testId = e.currentTarget.dataset.test;
          if (!testId) {
            showToast('Resequence failed: missing test ID.', 'error');
            return;
          }
          e.currentTarget.disabled = true;
          try {
            await resequenceTestQuestions(testId);
            showToast('Test questions resequenced sequentially!', 'success');
            await loadDuplicateQuestions();
          } catch (err) {
            showToast(`Resequence failed: ${err.message}`, 'error');
            e.currentTarget.disabled = false;
          }
        });
      });
      return;
    }

    // View tab 3: CROSS Test DUPLICATES
    if (currentDupQTab === 'cross_test' || currentDupQTab === 'cross_Test') {
      if (!data.crossTestDuplicates || data.crossTestDuplicates.length === 0) {
        dupQContent.innerHTML = `<div class="empty-state p-6 text-center"><p>${getSvgIcon('check-circle', 16)} No cross-Test duplicate questions found.</p></div>`;
        return;
      }

      let html = '';
      data.crossTestDuplicates.forEach((group) => {
        html += `
          <div class="card p-4 mb-4" style="border-left:4px solid var(--primary-tactical); background:var(--clr-surface, #222222); border-radius:10px;">
            <div class="fw-700 mb-2" style="color:var(--admin-text-main, #f8fafc);">Identical Text in ${group.TestCount} tests (${group.candidatesCount} instances)</div>
            <div class="text-sm mb-2 px-3 py-2 rounded" style="background:rgba(0,0,0,0.2); border:1px solid rgba(255,255,255,0.08);">
              ${escapeHtml(group.questionText)}
            </div>
            <div class="text-xs text-muted"><strong>Tests:</strong> ${(group.Tests || []).map(e => escapeHtml(e.title)).join(' • ')}</div>
          </div>
        `;
      });
      dupQContent.innerHTML = html;
      return;
    }

  } catch (err) {
    console.error('Error loading duplicate questions:', err);
    dupQContent.innerHTML = `<div class="empty-state p-6 text-center text-danger"><p>Error loading duplicates: ${escapeHtml(err.message)}</p></div>`;
  }
}

// --- POPULATE Test SELECT IN QUESTIONS MODAL ---
async function initDuplicateQuestionsSelect() {
  const dupQTestselect = document.getElementById('dup-q-test-select');
  if (!dupQTestselect) return;
  try {
    const Tests = await adminFetchAll('tests', 'id, title, status');
    const sortedTests = (Tests || []).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    dupQTestselect.innerHTML = '<option value="">— All Tests (Global Search) —</option>' +
      sortedTests.map(e => `<option value="${e.id}">${escapeHtml(e.title)} (${e.status || 'published'})</option>`).join('');
  } catch (e) {
    console.warn('Could not load Tests for duplicate select:', e);
  }
}

// --- TOP-LEVEL MODAL OPENERS ---
async function openDuplicateStudentsModal() {
  _ensureDomRefs();
  _initDuplicateModals();
  const dupStudModal = document.getElementById('duplicate-students-modal');
  if (dupStudModal) dupStudModal.classList.remove('hidden');
  await loadDuplicateStudents(currentDupStudScope);
}

async function openDuplicateQuestionsModal() {
  _ensureDomRefs();
  _initDuplicateModals();
  const dupQModal = document.getElementById('duplicate-questions-modal');
  if (dupQModal) dupQModal.classList.remove('hidden');
  await initDuplicateQuestionsSelect();
  await loadDuplicateQuestions();
}

// --- BULK EDIT TESTS IMPLEMENTATION ---
let _bulkEditSelectedIds = [];
let _bulkEditOnComplete = null;
let _bulkEditInitialized = false;

function _initBulkEditModal() {
  if (_bulkEditInitialized) return;
  _bulkEditInitialized = true;

  const modal = document.getElementById('bulk-edit-tests-modal');
  const closeBtn = document.getElementById('close-bulk-edit-tests-modal') || document.getElementById('close-bulk-edit-asm-modal');
  const cancelBtn = document.getElementById('bulk-cancel-btn');
  const saveBtn = document.getElementById('bulk-save-btn');

  // Toggle handlers for enabling/disabling field input wrappers
  const wireToggle = (chkId, wrapId) => {
    const chk = document.getElementById(chkId);
    const wrap = document.getElementById(wrapId);
    if (chk && wrap) {
      chk.addEventListener('change', () => {
        wrap.style.opacity = chk.checked ? '1' : '0.45';
        wrap.style.pointerEvents = chk.checked ? 'auto' : 'none';
      });
    }
  };

  wireToggle('bulk-check-duration', 'bulk-wrap-duration');
  wireToggle('bulk-check-answertype', 'bulk-wrap-answertype');
  wireToggle('bulk-check-minscore', 'bulk-wrap-minscore');
  wireToggle('bulk-check-order', 'bulk-wrap-order');

  // Helper to auto-activate checkbox when user interacts with input/select
  const activateField = (chkId, wrapId) => {
    const chk = document.getElementById(chkId);
    const wrap = document.getElementById(wrapId);
    if (chk && !chk.checked) {
      chk.checked = true;
      chk.dispatchEvent(new Event('change'));
    } else if (wrap) {
      wrap.style.opacity = '1';
      wrap.style.pointerEvents = 'auto';
    }
  };

  // Wire auto-activation on user input/change
  document.getElementById('bulk-input-duration')?.addEventListener('input', () => activateField('bulk-check-duration', 'bulk-wrap-duration'));
  document.getElementById('bulk-select-answertype')?.addEventListener('change', () => activateField('bulk-check-answertype', 'bulk-wrap-answertype'));
  document.getElementById('bulk-input-minscore')?.addEventListener('input', () => activateField('bulk-check-minscore', 'bulk-wrap-minscore'));
  document.getElementById('bulk-select-order')?.addEventListener('change', () => activateField('bulk-check-order', 'bulk-wrap-order'));

  // Wire header clicks to toggle checkbox
  document.querySelectorAll('.bulk-edit-field-header').forEach(hdr => {
    hdr.style.cursor = 'pointer';
    hdr.addEventListener('click', (e) => {
      if (e.target.tagName && e.target.tagName.toLowerCase() === 'input') return;
      const chk = hdr.querySelector('input[type="checkbox"]');
      if (chk) {
        chk.checked = !chk.checked;
        chk.dispatchEvent(new Event('change'));
      }
    });
  });

  // Presets
  const setDur = (mins) => {
    const chk = document.getElementById('bulk-check-duration');
    const input = document.getElementById('bulk-input-duration');
    const wrap = document.getElementById('bulk-wrap-duration');
    if (chk && input && wrap) {
      chk.checked = true;
      wrap.style.opacity = '1';
      wrap.style.pointerEvents = 'auto';
      input.value = mins;
      input.focus();
    }
  };

  const setMin = (score) => {
    const chk = document.getElementById('bulk-check-minscore');
    const input = document.getElementById('bulk-input-minscore');
    const wrap = document.getElementById('bulk-wrap-minscore');
    if (chk && input && wrap) {
      chk.checked = true;
      wrap.style.opacity = '1';
      wrap.style.pointerEvents = 'auto';
      input.value = score;
      input.focus();
    }
  };

  document.getElementById('btn-preset-dur-5')?.addEventListener('click', () => setDur(5));
  document.getElementById('btn-preset-dur-15')?.addEventListener('click', () => setDur(15));
  document.getElementById('btn-preset-dur-30')?.addEventListener('click', () => setDur(30));
  document.getElementById('btn-preset-dur-60')?.addEventListener('click', () => setDur(60));
  document.getElementById('btn-preset-dur-120')?.addEventListener('click', () => setDur(120));

  document.getElementById('btn-preset-min-60')?.addEventListener('click', () => setMin(60));
  document.getElementById('btn-preset-min-70')?.addEventListener('click', () => setMin(70));
  document.getElementById('btn-preset-min-80')?.addEventListener('click', () => setMin(80));

  const closeModal = () => {
    if (modal) modal.classList.add('hidden');
    _bulkEditSelectedIds = [];
    _bulkEditOnComplete = null;
  };

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }

  // Save handler
  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      if (!_bulkEditSelectedIds || _bulkEditSelectedIds.length === 0) {
        showToast('No tests selected.', 'warning');
        return;
      }

      const chkDur = document.getElementById('bulk-check-duration')?.checked;
      const chkAns = document.getElementById('bulk-check-answertype')?.checked;
      const chkMin = document.getElementById('bulk-check-minscore')?.checked;
      const chkOrd = document.getElementById('bulk-check-order')?.checked;

      if (!chkDur && !chkAns && !chkMin && !chkOrd) {
        showToast('Select at least one checkbox option (Duration, Module, or Passing Rate) to modify.', 'warning');
        return;
      }

      const durVal = chkDur ? parseInt(document.getElementById('bulk-input-duration')?.value || '5', 10) : null;
      const ansVal = chkAns ? document.getElementById('bulk-select-answertype')?.value : null;
      const minVal = chkMin ? parseInt(document.getElementById('bulk-input-minscore')?.value || '60', 10) : null;
      const ordVal = chkOrd ? document.getElementById('bulk-select-order')?.value : null;

      const count = _bulkEditSelectedIds.length;
      const ok = await window.showAdminConfirm({
        title: 'BULK UPDATE TESTS',
        message: `Are you sure you want to apply bulk changes to ${count} selected tests?`,
        confirmText: 'APPLY CHANGES'
      });
      if (!ok) return;

      saveBtn.disabled = true;
      const origText = saveBtn.innerHTML;
      saveBtn.innerHTML = `<span>⏳ Saving...</span>`;

      try {
        const sb = await getSupabase();
        if (!sb) throw new Error('Database client is not available.');

        // Build atomic bulk update payload
        const commonUpdate = {
          updated_at: new Date().toISOString()
        };
        if (chkDur && durVal != null) {
          commonUpdate.working_duration_minutes = durVal;
        }
        if (chkAns && ansVal) {
          commonUpdate.answer_type = ansVal;
        }
        if (chkMin && minVal != null) {
          commonUpdate.minimum_required_score = minVal;
        }
        if (chkOrd && ordVal) {
          commonUpdate.question_order = ordVal;
        }

        // 1. Direct atomic batch update across all selected tests in one single statement
        const { error: batchErr } = await sb
          .from('tests')
          .update(commonUpdate)
          .in('id', _bulkEditSelectedIds);

        if (batchErr) throw batchErr;

        // 2. Concurrently sync nested JSON payload for dynamic shells
        const { data: currentRows } = await sb
          .from('tests')
          .select('id, payload')
          .in('id', _bulkEditSelectedIds);

        if (currentRows && currentRows.length > 0) {
          const payloadUpdates = currentRows
            .filter(r => r.payload && typeof r.payload === 'object')
            .map(r => {
              const nextPayload = { ...r.payload, ...commonUpdate };
              if (chkDur && durVal != null) {
                nextPayload.duration_minutes = durVal;
              }
              return sb.from('tests').update({ payload: nextPayload }).eq('id', r.id);
            });
          if (payloadUpdates.length > 0) {
            await Promise.all(payloadUpdates);
          }
        }

        // 3. If answer_type changed, modern tests encapsulate it directly in tests record
        if (chkAns && ansVal) {
          // No separate test_items table exists in modern schema
        }

        // 4. SSOT Synchronization: Propagate bulk passing score changes to affected class settings
        if (chkMin && minVal != null) {
          try {
            const { data: affectedClasses } = await sb
              .from('tests')
              .select('class_id, test_type, category')
              .in('id', _bulkEditSelectedIds);

            if (affectedClasses && affectedClasses.length > 0 && typeof window.saveClassTestSettings === 'function') {
              const uniqueClasses = Array.from(new Set(affectedClasses.map(t => t.class_id).filter(Boolean)));
              for (const cId of uniqueClasses) {
                const currentSettings = typeof window.fetchClassTestSettings === 'function'
                  ? await window.fetchClassTestSettings(cId)
                  : { taskRepetitions: 7, taskMinScore: 60, examMinScore: 60 };
                const classTests = affectedClasses.filter(t => t.class_id === cId);
                const hasExam = classTests.some(t => (t.category || t.test_type || '').toUpperCase() === 'EXAM');
                const hasTask = classTests.some(t => (t.category || t.test_type || '').toUpperCase() !== 'EXAM');
                await window.saveClassTestSettings(cId, {
                  ...currentSettings,
                  taskMinScore: hasTask ? minVal : currentSettings.taskMinScore,
                  examMinScore: hasExam ? minVal : currentSettings.examMinScore
                }, false);
              }
            }
          } catch (syncErr) {
            console.warn('[BulkEdit] Class settings sync note:', syncErr);
          }
        }

        // Invalidate caches so UI immediately displays new values
        clearAdminCache('tests');
        clearApiCache('tests');

        showToast(`Successfully updated ${count} tests in bulk.`, 'success');
        closeModal();

        if (typeof _bulkEditOnComplete === 'function') {
          _bulkEditOnComplete();
        }
      } catch (err) {
        console.error('[BulkEdit] Failed:', err);
        showToast('Failed to apply changes: ' + (err.message || 'Unknown error'), 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.innerHTML = origText;
      }
    });
  }
}

async function openBulkEditTestsModal(selectedIds = [], onComplete = null) {
  _ensureDomRefs();
  _initBulkEditModal();

  if (!selectedIds || selectedIds.length === 0) {
    showToast('Select at least one test to edit.', 'warning');
    return;
  }

  _bulkEditSelectedIds = [...selectedIds];
  _bulkEditOnComplete = onComplete;

  const modal = document.getElementById('bulk-edit-tests-modal');
  const countBadge = document.getElementById('bulk-edit-target-count');
  const saveCount = document.getElementById('bulk-save-count');
  const previewBox = document.getElementById('bulk-edit-target-preview');

  if (countBadge) countBadge.textContent = `${_bulkEditSelectedIds.length} Selected`;
  if (saveCount) saveCount.textContent = _bulkEditSelectedIds.length;

  // Render preview chips of selected tests
  if (previewBox) {
    previewBox.innerHTML = '';
    const recordsMap = window._classHubRecords || {};
    _bulkEditSelectedIds.forEach(id => {
      const rec = recordsMap[id];
      const title = rec?.title || rec?.shell_code || `ID: ${id.slice(0, 8)}...`;
      const isTask = /\b(TASK|QUIZ)\b/i.test(title) || rec?.test_type === 'quiz' || rec?.test_type === 'VOCAB_TASK' || rec?.test_type === 'PHRASE_TASK';
      const chip = document.createElement('span');
      chip.className = `badge ${isTask ? 'badge-task-chip' : 'badge-test-chip'}`;
      chip.textContent = title;
      previewBox.appendChild(chip);
    });
  }

  // Reset checkboxes
  ['bulk-check-duration', 'bulk-check-answertype', 'bulk-check-minscore', 'bulk-check-order'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.checked = false;
  });
  ['bulk-wrap-duration', 'bulk-wrap-answertype', 'bulk-wrap-minscore', 'bulk-wrap-order'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.style.opacity = '0.45';
      el.style.pointerEvents = 'none';
    }
  });

  // If all selected items are tasks, pre-select 5 minutes by default as convenience
  const allAreTasks = _bulkEditSelectedIds.every(id => {
    const r = window._classHubRecords?.[id];
    return r ? (r.test_type === 'quiz' || r.test_type === 'VOCAB_TASK' || r.test_type === 'PHRASE_TASK' || /\b(QUIZ|TASK)\b/i.test(r.title || '') || r.category === 'quiz') : false;
  });
  const allAreQuizzes = allAreTasks; // Backward compatibility

  if (allAreTasks) {
    const durChk = document.getElementById('bulk-check-duration');
    const durWrap = document.getElementById('bulk-wrap-duration');
    const durInput = document.getElementById('bulk-input-duration');
    if (durChk && durWrap && durInput) {
      durChk.checked = true;
      durWrap.style.opacity = '1';
      durWrap.style.pointerEvents = 'auto';
      durInput.value = '5';
    }
  }

  if (modal) modal.classList.remove('hidden');
}

// Ensure global accessibility across all views
if (typeof window !== 'undefined') {
  window.openDuplicateStudentsModal = openDuplicateStudentsModal;
  window.openDuplicateQuestionsModal = openDuplicateQuestionsModal;
  window.openBulkEditTestsModal = openBulkEditTestsModal;
}

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    _initCrudModals();
    _initDuplicateModals();
    _initBulkEditModal();
  });
} else {
  _initCrudModals();
  _initDuplicateModals();
  _initBulkEditModal();
}

export { openCrudModal, openDuplicateStudentsModal, openDuplicateQuestionsModal, openBulkEditTestsModal, hashPin };



