import { getSvgIcon } from '../svg-icons.js?v=20261226_01';

export const OFFICIAL_MODULES = [
  { id: 'm1', key: 'description', name: 'Description & Structure', icon: 'target', desc: 'Visual context, pronouns, and sentence mechanics.' },
  { id: 'm2', key: 'recognition', name: 'Vocabulary Recognition',  icon: 'check-circle', desc: 'Standardized multiple choice exclusively from Vocabulary Vault.' },
  { id: 'selection', key: 'selection', name: 'Selection', icon: 'list', desc: 'Dedicated 4-option multiple choice for Basic English & non-vault classes.' },
  { id: 'm3', key: 'spoken',      name: 'Spoken Vocabulary',       icon: 'mic', desc: 'Phonetic analysis & pronunciation accuracy evaluation.' },
  { id: 'm4', key: 'written',     name: 'Written Vocabulary',      icon: 'edit', desc: 'Rigorous target lexicon typing, spelling, and meaning verification.' },
  { id: 'm5', key: 'speech',      name: 'Public Speech',           icon: 'award', desc: 'Formal 4-pillar Speech Evaluation.' },
  { id: 'monologue', key: 'monologue', name: 'Storytelling Monologue',  icon: 'book-open', desc: 'Independent sequential 10-question narrative speech.' },
  { id: 'dialogue',  key: 'dialogue',  name: 'Interactive Dialogue',    icon: 'users', desc: 'Live pair/trio dialogue evaluated via WebRTC & Speech Evaluation.' },
  { id: 'm8', key: 'interview',   name: 'Oral Interview', icon: 'activity', desc: 'Guided sequential oral Q&A responsiveness.' }
];

export const CLASS_DISCIPLINES = [
  { key: 'vocabulary', label: 'Vocabulary', shortLabel: 'Vocab', color: '#0369a1', darkColor: '#38bdf8', bg: 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.14)', border: 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45)', desc: 'Words, Phrases & Vocabulary Vault' },
  { key: 'storytelling', label: 'Storytelling', shortLabel: 'Storytelling', color: '#c2410c', darkColor: '#fb923c', bg: 'rgba(251, 146, 60, 0.14)', border: 'rgba(251, 146, 60, 0.45)', desc: 'Daily Narrative & Pair Stories' },
  { key: 'speaking', label: 'Speaking', shortLabel: 'Speaking', color: '#7c5800', darkColor: '#facc15', bg: 'rgba(250, 204, 21, 0.14)', border: 'rgba(250, 204, 21, 0.45)', desc: 'Public Speaking & Speech Projects' },
  { key: 'grammar', label: 'Basic English', shortLabel: 'Basic / Grammar', color: '#7e22ce', darkColor: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)', border: 'rgba(192, 132, 252, 0.45)', desc: 'Sentence Structures & Fundamentals' }
];

export const DEFAULT_MODULE_CLASS_MAP = {
  m1: ['grammar'],                     // Description -> Basic English
  selection: ['grammar'],              // Selection -> Basic English (4-Option MCQ)
  m2: ['vocabulary'],                  // Recognition -> Vocabulary Vault ONLY
  m3: ['vocabulary'],                  // Vocabulary Mastery - Spoken      (Strictly Vocabulary)
  m4: ['vocabulary'],                  // Vocabulary Mastery - Written     (Strictly Vocabulary)
  m5: ['speaking'],                    // Speech      -> Speaking
  monologue: ['storytelling'],         // Monologue   -> Storytelling
  dialogue: ['storytelling', 'speaking'], // Dialogue -> Storytelling, Speaking
  m8: ['storytelling', 'speaking']     // Interview   -> Storytelling, Speaking
};

export function getModuleClassAssignments() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('topscore_module_class_assignments') : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        const merged = { ...DEFAULT_MODULE_CLASS_MAP, ...parsed };
        if (merged.m6 && !parsed.monologue) merged.monologue = merged.m6;
        if (merged.m7 && !parsed.dialogue) merged.dialogue = merged.m7;
        delete merged.m6;
        delete merged.m7;
        return merged;
      }
    }
  } catch (e) {
    console.warn('Failed to read topscore_module_class_assignments', e);
  }
  return { ...DEFAULT_MODULE_CLASS_MAP };
}

export function saveModuleClassAssignments(assignments) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('topscore_module_class_assignments', JSON.stringify(assignments));
    }
  } catch (e) {
    console.warn('Failed to save topscore_module_class_assignments', e);
  }
}

export function toggleModuleClassAssignment(moduleId, disciplineKey) {
  const current = getModuleClassAssignments();
  const list = current[moduleId] ? [...current[moduleId]] : [...(DEFAULT_MODULE_CLASS_MAP[moduleId] || [])];
  const idx = list.indexOf(disciplineKey);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push(disciplineKey);
  }
  current[moduleId] = list;
  saveModuleClassAssignments(current);
  return current;
}

export function getDisciplineFromClassName(className = '') {
  const norm = String(className || '').toLowerCase();
  if (norm.includes('vocab') || norm.includes('word') || norm.includes('phrase') || norm.includes('lexic')) return 'vocabulary';
  if (norm.includes('story') || norm.includes('telling')) return 'storytelling';
  if (norm.includes('speak') || norm.includes('speech') || norm.includes('oral') || norm.includes('project')) return 'speaking';
  if (norm.includes('grammar') || norm.includes('basic') || norm.includes('structure')) return 'grammar';
  return 'general';
}

export function getAllowedModulesForClass(className = '') {
  const discipline = getDisciplineFromClassName(className);
  const assignments = getModuleClassAssignments();

  const allowedKeys = [];
  OFFICIAL_MODULES.forEach(mod => {
    const assignedDisciplines = assignments[mod.id] || DEFAULT_MODULE_CLASS_MAP[mod.id] || [];
    if (discipline === 'general' || assignedDisciplines.includes(discipline)) {
      allowedKeys.push(mod.key);
    }
  });

  // Safe fallback if none assigned
  if (allowedKeys.length === 0) {
    allowedKeys.push('selection');
  }

  const primaryKey = allowedKeys.includes('spoken') ? 'spoken' : (allowedKeys.includes('monologue') ? 'monologue' : (allowedKeys.includes('speech') ? 'speech' : allowedKeys[0]));

  const discObj = CLASS_DISCIPLINES.find(d => d.key === discipline);
  const disciplineLabel = discObj ? `${discObj.label} Class` : 'General Curriculum';
  const reason = discObj 
    ? `${discObj.label} classes strictly use modules mapped in the Modules Warehouse: ${allowedKeys.map(k => k.toUpperCase()).join(', ')}.`
    : 'All modules available.';

  return {
    discipline,
    disciplineLabel,
    allowedKeys,
    primaryKey,
    reason
  };
}

export async function renderModules(area) {
  // Utility to escape HTML to prevent breaking the template string
  const escapeHtml = (unsafe) => {
    return String(unsafe || '')
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
  };

  const assignments = getModuleClassAssignments();

  const modules = [
    { id: 'm1', name: 'Description', type: 'Visual Context', desc: 'Real-time object, pronoun, and image context description.', status: 'Active', icon: 'target', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nMedia (photos) must be processed transiently in the browser, sent directly to the AI API for evaluation via Edge Functions, and discarded.' },
    { id: 'm2', name: 'Recognition', type: 'Vocabulary Vault Choices', desc: 'Multiple-choice evaluation sourced exclusively from the Vocabulary Vault.', status: 'Active', icon: 'check-circle', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nVocabulary Vault multi-option evaluation only.' },
    { id: 'selection', name: 'Selection', type: 'Standardized 4-Option MCQ', desc: 'Dedicated 4-option multiple choice for Basic English with Live Dynamic & Bonus Round support.', status: 'Active', icon: 'list', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nDedicated 4-option multiple choice for Basic English (independent from Vocabulary Vault).' },
    { id: 'm3', name: 'Spoken', type: 'Phonetic Analysis', desc: 'Speech analysis comparing spoken words and pronunciation against standard targets.', status: 'Active', icon: 'mic', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nMedia (audio) must be processed transiently in the browser, sent directly to the AI API for evaluation, and discarded.' },
    { id: 'm4', name: 'Written', type: 'Text & Spelling', desc: 'Rigorous testing of target lexicon spelling, meaning, and written precision.', status: 'Active', icon: 'clipboard', directive: 'Direct English Only.\nFor vocabulary-style written evaluation, normalize at minimum: leading/trailing whitespace, repeated spaces, case, unnecessary punctuation.\nRequired result labels: Correct, Minor Spelling Error, Incorrect.\nDefault tolerance: 0 errors -> 1pt, 1-2 errors -> 0.5pt, 3+ errors -> 0pt.' },
    { id: 'm5', name: 'Speech', type: '4 Pillars Performance', desc: 'Comprehensive grading on Fluency & Coherence, Grammar, Vocabulary, and Pronunciation.', status: 'Active', icon: 'award', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nEvaluate based on 4 Pillars: Fluency & Coherence, Grammar, Vocabulary, Pronunciation.' },
    { id: 'monologue', name: 'Monologue', type: 'Narrative Speech', desc: 'Evaluates independent 10-question monologue via 4-Pillar Speech Evaluation (Fluency & Coherence, Grammar, Vocabulary, Pronunciation).', status: 'Active', icon: 'book-open', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nEvaluate 4 Pillars: Fluency & Coherence, Grammar, Vocabulary, Pronunciation.' },
    { id: 'dialogue', name: 'Dialogue', type: 'Live Dialogue', desc: 'Live pair/trio dialogue room evaluating real-time interaction via Speech Evaluation.', status: 'Active', icon: 'users', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nReal-world dialogue simulation via WebSockets/WebRTC.' },
    { id: 'm8', name: 'Interview', type: 'Guided Q&A', desc: 'Contextual sequential Q&A with the system to test responsive agility.', status: 'Active', icon: 'activity', directive: 'Direct English Only.\nArchitecture: Stateless & Low-Egress.\nGuided sequential Q&A.' }
  ].sort((a, b) => a.id.localeCompare(b.id));

  // Elevate topbar title and subtitle without duplicating inside content view (SSOT)
  const topbarTabsEl = document.getElementById('topbar-tabs-container');
  if (topbarTabsEl) {
    topbarTabsEl.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="font-size:16px; font-weight:var(--fw-strong); font-family:var(--fm-font-display, 'Inter', sans-serif); color:var(--admin-text-main, #f8fafc);">Modules (Core Engines)</span>
        <span style="color:#64748b; font-size:12px;">—</span>
        <span style="font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-body);">Central warehouse for the 9 core AI evaluation engines &amp; class assignment mapping</span>
      </div>
    `;
  }

  // Count modules assigned per discipline for Sub Panel summary pills (Gambar 2)
  const disciplineCounts = {};
  CLASS_DISCIPLINES.forEach(d => {
    disciplineCounts[d.key] = modules.filter(m => (assignments[m.id] || DEFAULT_MODULE_CLASS_MAP[m.id] || []).includes(d.key)).length;
  });

  // Authoritative Lower Panel Sync for Modules (Phase 419 Universal 5-Panel Architecture)
  // Houses the 4 Discipline Allocation Summary Pills and Engine Status strictly within Sub Panel (40px)
  if (window.setBottomInfobar) {
    const leftHtml = `
      <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
        <span style="color:var(--primary-tactical, #38bdf8);">${getSvgIcon('layers', 14)}</span>
        <span>9 Core AI Evaluation Modules (Stateless &amp; Low-Egress)</span>
      </div>
    `;
    const rightHtml = `
      <div style="display:inline-flex; align-items:center; gap:6px;">
        ${CLASS_DISCIPLINES.map(d => `
          <div style="display:inline-flex; align-items:center; gap:5px; padding:0 8px; height:30px; line-height:1; border-radius:4px; background:${d.bg}; border:1px solid ${d.border}; box-sizing:border-box;">
            <span style="width:6px; height:6px; border-radius:50%; background:${d.darkColor};"></span>
            <span style="font-size:12px; font-weight:var(--fw-strong); color:${d.darkColor};">${d.label}:</span>
            <span style="font-size:12px; font-weight:var(--fw-strong); color:#f8fafc; font-variant-numeric:tabular-nums;">${disciplineCounts[d.key]}</span>
          </div>
        `).join('')}
        <span class="badge" style="background:rgba(74,222,128,0.14); color:#22c55e; border:1px solid rgba(74,222,128,0.45); font-size:12px; font-weight:var(--fw-strong); padding:0 8px; height:30px; line-height:1; border-radius:4px; display:inline-flex; align-items:center; box-sizing:border-box;">● ACTIVE</span>
      </div>
    `;
    window.setBottomInfobar(leftHtml, rightHtml);
  }

  const renderModuleCard = (mod) => {
    const assignedList = assignments[mod.id] || DEFAULT_MODULE_CLASS_MAP[mod.id] || [];
    return `
      <div class="module-card card" style="background: var(--admin-surface-card, #ffffff); border: 1px solid #cbd5e1; border-radius: 10px; padding: 0; display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; transition: border-color 0.2s; box-sizing: border-box;" 
           onmouseover="this.style.borderColor='#94a3b8'" 
           onmouseout="this.style.borderColor='#cbd5e1'">
        
        <div class="title-area" style="height: 40px; min-height: 40px; max-height: 40px; padding: 0 10px; background: var(--admin-header-bg, #141414); border-bottom: 1.5px solid rgba(255, 255, 255, 0.16); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0; box-sizing: border-box;">
          <h3 style="font-size: 16px; font-family: var(--fm-font-display, 'Inter', sans-serif); font-weight: var(--fw-title, 800); color: #ffffff; margin: 0; text-transform: uppercase; letter-spacing: 0.04em; line-height: 1; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0;">
            ${escapeHtml(mod.name)}
          </h3>
          <div class="module-header-icon" style="width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; color: #eeeeee; background: transparent; border: none; box-shadow: none; flex-shrink: 0;">
            ${getSvgIcon(mod.icon, 20)}
          </div>
        </div>
        
        <div class="module-card-body" style="padding: 10px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; flex: 1 1 0; min-height: 0; box-sizing: border-box;">
          <p style="font-size: 12px; color: #475569; line-height: 1.4; margin: 0; flex-shrink: 0;">
            ${escapeHtml(mod.desc)}
          </p>
          
          <div class="module-class-pills" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; width: 100%; margin-top: auto; flex-shrink: 0;">
            ${CLASS_DISCIPLINES.map(d => {
              const isAssigned = assignedList.includes(d.key);
              return `
                <button type="button" class="btn-toggle-disc-pill ${isAssigned ? 'is-assigned' : ''}" data-mod="${mod.id}" data-mod-name="${escapeHtml(mod.name)}" data-disc="${d.key}" data-disc-label="${escapeHtml(d.label)}"
                        title="${isAssigned ? `Active for ${d.label} (Click to remove)` : `Inactive for ${d.label} (Click to add)`}"
                        style="display: flex; align-items: center; justify-content: flex-start; gap: 6px; width: 100%; min-width: 0; box-sizing: border-box; padding: 0 10px; height: 30px; line-height: 1; border-radius: 10px; font-size: 12px; font-weight: ${isAssigned ? 'var(--fw-strong)' : 'var(--fw-body)'}; color: ${isAssigned ? d.color : '#475569'}; background: ${isAssigned ? d.bg : '#f1f5f9'}; border: 1px solid ${isAssigned ? d.border : '#cbd5e1'}; cursor: pointer; transition: background 0.15s, border-color 0.15s; user-select: none; white-space: nowrap; overflow: hidden;">
                  <span style="display: inline-flex; align-items: center; justify-content: center; width: 14px; flex-shrink: 0;">${isAssigned ? getSvgIcon('check', 12) : getSvgIcon('plus', 12)}</span>
                  <span style="flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis;">${d.label}</span>
                </button>
              `;
            }).join('')}
          </div>

          <button class="btn-configure-engine edit-mode-only" data-id="${mod.id}" data-name="${escapeHtml(mod.name)}" data-directive="${escapeHtml(mod.directive)}"
                  style="background: #141414; border: none; color: #ffffff; padding: 0 10px; height: 30px; line-height: 1; border-radius: 10px; font-size: 12px; font-weight: var(--fw-strong); cursor: pointer; width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 10px; flex-shrink: 0;">
            <span>${getSvgIcon('settings', 14)}</span>
            <span>Configure Engine</span>
          </button>
        </div>
      </div>
    `;
  };

  area.innerHTML = `
    <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(3, minmax(0, 1fr)); gap: 10px; flex: 1 1 0; min-height: 0; height: 100%; width: 100%; overflow: hidden; box-sizing: border-box;">
      ${modules.map(renderModuleCard).join('')}
    </div>
  `;

  // Wire interactive pill toggles directly on the cards
  area.querySelectorAll('.btn-toggle-disc-pill').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const modId = btn.getAttribute('data-mod');
      const modName = btn.getAttribute('data-mod-name');
      const discKey = btn.getAttribute('data-disc');
      const discLabel = btn.getAttribute('data-disc-label');

      const updated = toggleModuleClassAssignment(modId, discKey);
      const isNowActive = (updated[modId] || []).includes(discKey);

      if (window.showToast) {
        window.showToast(
          isNowActive 
            ? `✓ ${modName} is now assigned to ${discLabel} classes.` 
            : `Removed ${modName} from ${discLabel} classes.`,
          isNowActive ? 'success' : 'info'
        );
      }

      // Re-render modules area to update pills and summary counters
      renderModules(area);
    });
  });

  // Wire Configure Drawer
  area.querySelectorAll('.btn-configure-engine').forEach(btn => {
    btn.addEventListener('click', () => {
      const modId = btn.getAttribute('data-id');
      const modName = btn.getAttribute('data-name');
      const modDirective = btn.getAttribute('data-directive');
      const currentAssigned = getModuleClassAssignments()[modId] || DEFAULT_MODULE_CLASS_MAP[modId] || [];
      
      const bodyHTML = `
        <div style="display:flex; flex-direction:column; gap:10px;">
          <!-- Engine Status -->
          <div class="form-group" style="display:flex; flex-direction:column; gap:4px;">
            <label style="font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); font-size:12px; margin:0; text-transform:uppercase; letter-spacing:0.05em;">ENGINE STATUS</label>
            <select class="form-control" style="background:var(--admin-bg-card, #0f172a); border: 1px solid rgba(255,255,255,0.12); color:var(--admin-text-main, #f8fafc); padding: 6px 10px; border-radius: 6px; font-size: 12px; height: 30px;">
              <option selected>Active</option>
              <option>Maintenance Mode</option>
              <option>Disabled</option>
            </select>
          </div>

          <!-- Applicable Class Disciplines -->
          <div class="form-group" style="display:flex; flex-direction:column; gap:6px;">
            <label style="font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); font-size:12px; margin:0; text-transform:uppercase; letter-spacing:0.05em;">ASSIGNED CLASS DISCIPLINES</label>
            <div style="display:flex; flex-direction:column; gap:8px; background:var(--admin-bg-card, #0f172a); padding:10px 10px; border-radius:6px; border:1px solid rgba(255,255,255,0.08);">
              ${CLASS_DISCIPLINES.map(d => {
                const checked = currentAssigned.includes(d.key);
                return `
                  <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer; margin:0; user-select:none;">
                    <input type="checkbox" class="drawer-disc-chk" data-disc="${d.key}" ${checked ? 'checked' : ''} style="margin-top:2px; accent-color: #38bdf8; width:15px; height:20px; cursor:pointer;">
                    <div style="display:flex; flex-direction:column;">
                      <span style="font-size:12px; font-weight:var(--fw-strong); color:${d.color};">${d.label}</span>
                      <span style="font-size:12px; color:var(--admin-text-muted, #94a3b8); line-height:1.3;">${d.desc}</span>
                    </div>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
          
          <!-- System Prompt Instructions -->
          <div class="form-group" style="display:flex; flex-direction:column; gap:4px;">
            <label style="font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); font-size:12px; margin:0; text-transform:uppercase; letter-spacing:0.05em;">SYSTEM PROMPT / INSTRUCTIONS (ENGLISH ONLY)</label>
            <textarea class="form-control" rows="5" style="background:var(--admin-bg-card, #0f172a); border: 1px solid rgba(255,255,255,0.12); color:var(--admin-text-main, #f8fafc); padding: 8px 10px; border-radius: 6px; resize:vertical; font-family: 'Inter', sans-serif; font-size: 12px;" placeholder="Enter base instructions for the AI...">${modDirective}</textarea>
          </div>
          
          <!-- Teacher Override Checkbox -->
          <div class="form-group" style="display:flex; justify-content:space-between; align-items:center; background:var(--admin-bg-card, #0f172a); padding: 10px 10px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.08);">
            <label style="margin:0; font-weight:var(--fw-strong); color:var(--admin-text-main, #cbd5e1); font-size: 12px;">ALLOW TEACHER MANUAL OVERRIDE</label>
            <input type="checkbox" checked style="accent-color:#38bdf8; width:16px; height:20px; cursor:pointer;">
          </div>
          
          <!-- Tolerance Engine -->
          <div class="form-group" style="display:flex; flex-direction:column; gap:4px;">
            <label style="font-weight:var(--fw-strong); color:var(--admin-text-muted, #94a3b8); font-size:12px; margin:0; text-transform:uppercase; letter-spacing:0.05em;">TOLERANCE ENGINE (EDIT-DISTANCE)</label>
            <select class="form-control" style="background:var(--admin-bg-card, #0f172a); border: 1px solid rgba(255,255,255,0.12); color:var(--admin-text-main, #f8fafc); padding: 6px 10px; border-radius: 6px; font-size: 12px; height: 30px;">
              <option>Default (0 err = 1pt, 1-2 err = 0.5pt, 3+ = 0)</option>
              <option>Strict (0 err = 1pt, else 0)</option>
              <option>Custom Engine Settings...</option>
            </select>
          </div>
        </div>
      `;
      
      const footerHTML = `
        <div style="display:flex; gap:10px; justify-content:space-between; align-items:center; width:100%;">
          <button type="button" class="btn btn-secondary btn-sm btn-modal-close-left" onclick="closeRecordDrawer()">CLOSE</button>
          <button type="button" class="btn btn-primary btn-sm" id="drawer-save-btn">Save Configuration</button>
        </div>
      `;
      
      if (window.openRecordDrawer) {
        window.openRecordDrawer(`${getSvgIcon('settings', 16)} Configure: ${modName}`, bodyHTML, footerHTML);
        
        setTimeout(() => {
          const saveBtn = document.getElementById('drawer-save-btn');
          if (saveBtn) {
            saveBtn.addEventListener('click', () => {
              const chks = document.querySelectorAll('.drawer-disc-chk');
              const newAssigned = [];
              chks.forEach(c => {
                if (c.checked) newAssigned.push(c.getAttribute('data-disc'));
              });
              const allAssigns = getModuleClassAssignments();
              allAssigns[modId] = newAssigned;
              saveModuleClassAssignments(allAssigns);

              if (window.showToast) window.showToast(`Configuration and class mappings saved for ${modName}.`, 'success');
              if (window.closeRecordDrawer) window.closeRecordDrawer();
              renderModules(area);
            });
          }
        }, 50);
      }
    });
  });
}
