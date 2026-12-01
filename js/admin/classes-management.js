import { adminFetchAll, adminInsert, adminSoftDelete, autoGenerateWordsTests, autoGeneratePhrasesTests, toShortLevel } from '../api.js?v=20261125_v688';
import { showToast, escapeHtml, escHtml } from '../app.js?v=20261106_v160';
import { openTestBuilder } from './test-builder.js?v=20261106_v160';
import { DataGrid } from './datagrid.js?v=20261106_v160';
import { openTestBuilderModal as openVocabWizard } from './vocab-vault.js?v=20261127_v693';
import { openCrudModal } from './crud-modals.js?v=20261115_v528';
import { getSvgIcon } from '../svg-icons.js?v=20261114_v487';

// ─────────────────────────────────────────────────────────────
// SMART CLASS-AWARE QUIZ / EXAM ROUTERS
// Detects class type by name → opens the correct wizard.
// All tests use category: 'QUIZ' or 'EXAM'
// ─────────────────────────────────────────────────────────────

/** Detects class type from its name */
function detectClassType(className) {
  const n = (className || '').toLowerCase();
  if (n.includes('vocab'))           return 'VOCABULARY';
  if (n.includes('phrase'))          return 'VOCABULARY';   // phrase classes use same vault
  if (n.includes('basic english'))   return 'BASIC_ENGLISH';
  if (n.includes('storytelling') && n.includes('1')) return 'STORYTELLING_L1';
  if (n.includes('telling story'))   return 'TELLING_STORY';
  if (n.includes('public speaking')) return 'PUBLIC_SPEAKING';
  if (n.includes('speaking project'))return 'SPEAKING_PROJECTS';
  return 'GENERIC';
}

/** ADD TASK — opens the correct Task wizard for the class */
window.handleAddTask = (classId, className) => {
  const type = detectClassType(className);
  switch (type) {
    case 'VOCABULARY':
      // Vocab/Phrase Task → use existing Vocab Vault wizard (tier: TASK)
      const asmTypeTask = 'VOCAB_MASTERY';
      openVocabWizard(null, { classId, className, testType: asmTypeTask, tier: 'TASK', category: 'TASK' });
      break;
    case 'BASIC_ENGLISH':
    case 'TELLING_STORY':
    case 'PUBLIC_SPEAKING':
    case 'SPEAKING_PROJECTS':
    case 'STORYTELLING_L1':
    case 'GENERIC':
    default:
      // All other Task types → generic Test Builder (with category pre-set to TASK)
      openTestBuilder(null, classId, { category: 'TASK' });
      break;
  }
};
window.handleAddQuiz = window.handleAddTask; // Backwards compatibility

/** ADD EXAM — opens the correct Exam wizard for the class */
window.handleAddExam = (classId, className) => {
  const type = detectClassType(className);
  switch (type) {
    case 'VOCABULARY':
      // Vocab Exam → Aggregator mode (combines Quiz words into one Exam)
      const asmTypeExam = 'VOCAB_MASTERY';
      openVocabWizard(null, { classId, className, testType: asmTypeExam, tier: 'EXAM', category: 'EXAM' });
      break;
    case 'BASIC_ENGLISH':
    case 'TELLING_STORY':
    case 'PUBLIC_SPEAKING':
    case 'SPEAKING_PROJECTS':
    case 'STORYTELLING_L1':
    case 'GENERIC':
    default:
      // All other Exam types → generic Test Builder (with category pre-set to EXAM)
      openTestBuilder(null, classId, { category: 'EXAM' });
      break;
  }
};
window.handleAddTest = window.handleAddExam; // Backwards compatibility

/** ADD PLACEMENT / TRY-OUT — opens standalone diagnostic test wizard */
window.handleAddPlacement = (classId, className) => {
  const type = detectClassType(className);
  switch (type) {
    case 'VOCABULARY':
      openVocabWizard(null, { classId, className, testType: 'VOCAB_MASTERY', tier: 'TRYOUT', category: 'EXAM', isStandalone: true });
      break;
    case 'BASIC_ENGLISH':
    case 'TELLING_STORY':
    case 'PUBLIC_SPEAKING':
    case 'SPEAKING_PROJECTS':
    case 'STORYTELLING_L1':
    case 'GENERIC':
    default:
      openTestBuilder(null, classId, { category: 'EXAM', isStandalone: true });
      break;
  }
};
window.handleAddTryout = window.handleAddPlacement;

/** OPEN TEST BUILDER — opens class-aware Test Builder (Task, Exam, Quiz, Pre-Test, Try-Out) */
window.handleOpenClassTestBuilder = (classId, className) => {
  const type = detectClassType(className);
  if (type === 'VOCABULARY') {
    openVocabWizard(null, { classId, className, testType: 'VOCAB_MASTERY' });
  } else {
    openTestBuilder(null, classId);
  }
};

/** @deprecated — Use handleAddQuiz / handleAddExam instead */
window.handleCreateClassTest = (classId, className) => {
  console.warn('[DEPRECATED] handleCreateClassTest — use handleAddQuiz or handleAddExam');
  window.handleAddQuiz(classId, className);
};


let currentSelectedClass = null;
let allLevels = [];
let allModules = [];
let currentArea = null;

export async function renderClasses(area) {
  currentArea = area;
  let [institutions, programs, classes, levels, modules] = await Promise.all([
    adminFetchAll('institutions', '*'),
    adminFetchAll('programs', '*'),
    adminFetchAll('classes', '*, class_levels(levels(name))'),
    adminFetchAll('levels', '*'),
    adminFetchAll('modules', '*')
  ]);

  institutions = (institutions || []).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  programs = (programs || []).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  classes = (classes || []).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  allLevels = (levels || []).sort((a, b) => a.level_number - b.level_number);
  allModules = (modules || []).sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  window.lastRenderedClassesArray = classes;
  window.renderClassDetailGlobal = renderClassDetail;

  area.innerHTML = `
    <div class="workspace-split" style="display:flex; height:100%; width:100%; overflow:hidden;">
      <!-- Left Panel -->
      <div id="class-sidebar" style="width:260px; border-right:1px solid var(--clr-border); background:var(--clr-surface); display:flex; flex-direction:column; flex-shrink:0;">

        <!-- Tab Bar -->
        <div style="display:flex; border-bottom:1px solid var(--clr-border); flex-shrink:0;">
          <button id="tab-btn-classes" style="flex:1; padding:0.6rem 0; font-size: 12px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; background:var(--clr-primary); color:#fff; border:none; cursor:pointer; border-radius:0; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
            ${getSvgIcon('graduation-cap', 14)} Classes
          </button>
          <button id="tab-btn-org" style="flex:1; padding:0.6rem 0; font-size: 12px; font-weight:600; letter-spacing:0.04em; text-transform:uppercase; background:transparent; color:var(--clr-text-muted); border:none; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
            ${getSvgIcon('building', 14)} Org
          </button>
        </div>

        <!-- Classes Tab (default active) -->
        <div id="panel-classes-tab" style="flex:1; overflow-y:auto; display:flex; flex-direction:column;">
          <!-- Search -->
          <div style="padding:0.5rem 0.75rem; border-bottom:1px solid var(--clr-border); flex-shrink:0;">
            <input id="class-search-input" type="text" placeholder="Search classes..." style="width:100%; padding:0.35rem 0.6rem; font-size: 12px; background:var(--clr-bg-1); border:1px solid var(--clr-border); border-radius:4px; color:var(--clr-text); outline:none; box-sizing:border-box;">
          </div>
          <!-- Class List -->
          <div id="classes-flat-list" style="flex:1; overflow-y:auto; padding:0.4rem 0;">
            <!-- injected -->
          </div>
        </div>

        <!-- Org Tree Tab (hidden by default) -->
        <div id="panel-org-tab" style="flex:1; overflow-y:auto; display:none; flex-direction:column;">
          <div style="padding:0.6rem 0.75rem; border-bottom:1px solid var(--clr-border); display:flex; justify-content:space-between; align-items:center; flex-shrink:0;">
            <span style="font-size: 12px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:var(--clr-text-muted);">Organization</span>
            <button class="btn btn-primary btn-sm edit-mode-only" id="btn-add-inst-global" style="padding:0.2rem 0.45rem; font-size: 12px;" title="Add Institution">+ Inst</button>
          </div>
          <div id="org-tree-list" style="flex:1; overflow-y:auto; padding:0.75rem; display:flex; flex-direction:column; gap:2px;">
            <!-- Tree injected here -->
          </div>
        </div>
      </div>

      <!-- Main Canvas -->
      <div id="class-detail-container" style="flex:1; overflow-y:auto; background:var(--clr-bg-1);">
        <div class="empty-state" style="height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; color:var(--clr-text-muted);">
          <div style="margin-bottom:1rem;">${getSvgIcon('graduation-cap', 40)}</div>
          <p>Select a class from the left panel.</p>
        </div>
      </div>
    </div>
  `;

  // ── Tab switching ──
  const tabClasses = document.getElementById('tab-btn-classes');
  const tabOrg    = document.getElementById('tab-btn-org');
  const panelCls  = document.getElementById('panel-classes-tab');
  const panelOrg  = document.getElementById('panel-org-tab');

  function activateTab(which) {
    const isClasses = which === 'classes';
    tabClasses.style.background   = isClasses ? 'var(--clr-primary)' : 'transparent';
    tabClasses.style.color        = isClasses ? '#fff' : 'var(--clr-text-muted)';
    tabOrg.style.background       = isClasses ? 'transparent' : 'var(--clr-primary)';
    tabOrg.style.color            = isClasses ? 'var(--clr-text-muted)' : '#fff';
    panelCls.style.display        = isClasses ? 'flex' : 'none';
    panelOrg.style.display        = isClasses ? 'none' : 'flex';
  }
  tabClasses.addEventListener('click', () => activateTab('classes'));
  tabOrg.addEventListener('click',    () => activateTab('org'));

  // ── Build flat classes list ──
  const flatList = document.getElementById('classes-flat-list');

  function buildFlatList(filter = '') {
    flatList.innerHTML = '';
    const lc = filter.toLowerCase();
    const isEditOn = typeof window.getGlobalEditMode === 'function' ? window.getGlobalEditMode() : false;
    const baseClasses = isEditOn ? classes : classes.filter(c => c.is_active !== false);
    const filtered = filter ? baseClasses.filter(c => (c.name || '').toLowerCase().includes(lc)) : baseClasses;

    if (!filtered.length) {
      flatList.innerHTML = '<div style="color:var(--clr-text-muted);font-size: 12px;text-align:center;padding:2rem 1rem;">No classes found</div>';
      return;
    }

    filtered.forEach(cls => {
      // Get level string
      let levelNames = [];
      if (cls.class_levels && cls.class_levels.length > 0) {
        levelNames = cls.class_levels.map(cl => typeof toShortLevel === 'function' ? toShortLevel(cl.levels?.name || cl.levels?.level_number) : cl.levels?.name).filter(Boolean);
      } else if (cls.levels?.name || cls.levels?.level_number) {
        levelNames = [typeof toShortLevel === 'function' ? toShortLevel(cls.levels.name || cls.levels.level_number) : cls.levels.name];
      }
      const lvlStr = levelNames.length > 0 ? levelNames.join(', ') : '';

      // Find program name
      const prog = programs.find(p => p.id === cls.program_id);
      const progName = prog?.name || '';

      const item = document.createElement('div');
      item.className = 'cls-flat-item';
      item.dataset.classId = cls.id;
      item.style.cssText = `
        padding: 0.45rem 0.75rem;
        cursor:pointer; border-radius:4px; margin:1px 6px;
        border-left:3px solid transparent;
        transition: background 0.12s, border-color 0.12s;
      `;

      item.innerHTML = `
        <div style="font-size: 12px; font-weight:600; color:var(--clr-text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${cls.name.replace(/</g,'&lt;')}</div>
        ${progName || lvlStr ? `<div style="font-size: 12px; color:var(--clr-text-muted); margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${[progName, lvlStr].filter(Boolean).join(' · ')}</div>` : ''}
      `;

      item.addEventListener('mouseenter', () => {
        if (currentSelectedClass?.id !== cls.id) item.style.background = 'var(--clr-surface-2, rgba(255,255,255,0.04))';
      });
      item.addEventListener('mouseleave', () => {
        if (currentSelectedClass?.id !== cls.id) { item.style.background = ''; item.style.borderColor = 'transparent'; }
      });

      item.addEventListener('click', () => {
        // Deactivate all
        flatList.querySelectorAll('.cls-flat-item').forEach(el => {
          el.style.background = '';
          el.style.borderColor = 'transparent';
        });
        // Activate this
        item.style.background = 'var(--clr-primary-light, rgba(0,112,243,0.08))';
        item.style.borderColor = 'var(--clr-primary)';
        currentSelectedClass = cls;

        // Attach program and institution context
        if (prog) {
          const inst = institutions.find(i => i.id === prog.institution_id);
          cls.programs      = { name: prog.name };
          cls.institutions  = { name: inst?.name || '' };
        }
        renderClassDetail(cls);
      });

      // Restore active state
      if (currentSelectedClass?.id === cls.id) {
        item.style.background = 'var(--clr-primary-light, rgba(0,112,243,0.08))';
        item.style.borderColor = 'var(--clr-primary)';
      }

      flatList.appendChild(item);
    });
  }

  buildFlatList();

  // Search
  document.getElementById('class-search-input')?.addEventListener('input', (e) => {
    buildFlatList(e.target.value);
  });

  // ── Build Org Tree ──
  const listContainer = document.getElementById('org-tree-list');

  if (!institutions.length) {
    listContainer.innerHTML = '<div class="text-muted text-sm text-center" style="padding:1rem;">No institutions found. Create one to begin.</div>';
  } else {
    institutions.forEach(inst => {
      const instNode = document.createElement('div');
      instNode.innerHTML = `
        <div class="tree-node inst-node" style="padding:0.5rem; font-weight:700; color:var(--clr-text); cursor:pointer; display:flex; align-items:center; border-radius:4px;">
          <span style="margin-right:8px; font-size: 16px; display:inline-flex; align-items:center;">${getSvgIcon('building', 16)}</span> ${inst.name}
        </div>
      `;
      listContainer.appendChild(instNode);

      instNode.querySelector('.inst-node').onclick = () => {
        clearActiveNodes();
        instNode.querySelector('.inst-node').style.background = 'var(--clr-primary-light, rgba(0, 112, 243, 0.05))';
        renderInstitutionDetail(inst);
      };

      const instPrograms = programs.filter(p => p.institution_id === inst.id);
      instPrograms.forEach(prog => {
        const progNode = document.createElement('div');
        progNode.innerHTML = `
          <div class="tree-node prog-node" style="padding:0.4rem 0.5rem 0.4rem 2rem; font-weight:600; color:var(--clr-text-1); cursor:pointer; display:flex; align-items:center; border-radius:4px;">
            <span style="margin-right:6px; font-size: 16px; opacity:0.8; display:inline-flex; align-items:center;">${getSvgIcon('clipboard', 16)}</span> ${prog.name}
          </div>
        `;
        listContainer.appendChild(progNode);

        progNode.querySelector('.prog-node').onclick = () => {
          clearActiveNodes();
          progNode.querySelector('.prog-node').style.background = 'var(--clr-primary-light, rgba(0, 112, 243, 0.05))';
          renderProgramDetail(prog, inst);
        };

        const progClasses = classes.filter(c => c.program_id === prog.id);
        progClasses.forEach(cls => {
          let levelNames = [];
          if (cls.class_levels && cls.class_levels.length > 0) {
            levelNames = cls.class_levels.map(cl => typeof toShortLevel === 'function' ? toShortLevel(cl.levels?.name || cl.levels?.level_number) : cl.levels?.name).filter(Boolean);
          } else if (cls.levels?.name || cls.levels?.level_number) {
            levelNames = [typeof toShortLevel === 'function' ? toShortLevel(cls.levels.name || cls.levels.level_number) : cls.levels.name];
          }
          const levelString = levelNames.length > 0 ? levelNames.join(', ') : 'Unassigned';

          const clsNode = document.createElement('div');
          clsNode.innerHTML = `
            <div class="tree-node cls-node" data-class-id="${cls.id}" style="padding:0.4rem 0.5rem 0.4rem 3.5rem; color:var(--clr-text-2); cursor:pointer; display:flex; align-items:center; justify-content:space-between; border-radius:4px; font-size:12px;">
              <div><span style="margin-right:4px; font-size:12px; display:inline-flex; align-items:center;">${getSvgIcon('graduation-cap', 12)}</span> ${cls.name}</div>
              <div style="font-size: 12px; opacity:0.6; max-width:80px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${levelString}">${levelString}</div>
            </div>
          `;
          listContainer.appendChild(clsNode);

          clsNode.querySelector('.cls-node').onclick = () => {
            clearActiveNodes();
            clsNode.querySelector('.cls-node').style.background = 'var(--clr-primary-light, rgba(0, 112, 243, 0.05))';
            currentSelectedClass = cls;
            cls.programs     = { name: prog.name };
            cls.institutions = { name: inst.name };
            renderClassDetail(cls);
          };

          if (currentSelectedClass?.id === cls.id) {
            clsNode.querySelector('.cls-node').style.background = 'var(--clr-primary-light, rgba(0, 112, 243, 0.05))';
            cls.programs     = { name: prog.name };
            cls.institutions = { name: inst.name };
            renderClassDetail(cls);
          }
        });
      });
    });
  }

  function clearActiveNodes() {
    document.querySelectorAll('.tree-node').forEach(n => n.style.background = 'transparent');
  }

  document.getElementById('btn-add-inst-global')?.addEventListener('click', () => {
    if (typeof openCrudModal === 'function') {
      openCrudModal('institutions', null);
    } else if (typeof window.openCrudModal === 'function') {
      window.openCrudModal('institutions', null);
    }
  });

  // Auto-open last selected class
  if (currentSelectedClass) {
    const prog = programs.find(p => p.id === currentSelectedClass.program_id);
    if (prog) {
      const inst = institutions.find(i => i.id === prog.institution_id);
      currentSelectedClass.programs     = { name: prog.name };
      currentSelectedClass.institutions = { name: inst?.name || '' };
      renderClassDetail(currentSelectedClass);
    }
  }
}


function renderInstitutionDetail(inst) {
  const container = document.getElementById('class-detail-container');
  container.innerHTML = `
    <div style="padding:2rem;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem;">
        <div>
          <h2 style="margin:0; font-size: 30px; font-weight:700; display:flex; align-items:center; gap:8px;">${getSvgIcon('building', 28)} ${inst.name}</h2>
          <p class="text-muted" style="margin-top:0.5rem;">Institution Workspace</p>
        </div>
        <button class="btn btn-primary edit-mode-only" id="btn-add-prog">+ Add Program</button>
      </div>
      <div class="card" style="padding:1.5rem; background:var(--clr-surface);">
        <h4 style="margin-top:0;">Institution Details</h4>
        <p><strong>Name:</strong> ${inst.name}</p>
        <p><strong>Status:</strong> ${inst.is_active !== false ? 'Active' : 'Inactive'}</p>
        <p class="text-muted text-sm mt-3">Additional configurations can be added here in the future.</p>
      </div>
    </div>
  `;
  document.getElementById('btn-add-prog').onclick = () => {
    if (typeof openCrudModal === 'function') {
      openCrudModal('programs', { institution_id: inst.id });
    } else if (typeof window.openCrudModal === 'function') {
      window.openCrudModal('programs', { institution_id: inst.id });
    }
  };
}

function renderProgramDetail(prog, inst) {
  const container = document.getElementById('class-detail-container');
  container.innerHTML = `
    <div style="padding:2rem;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem;">
        <div>
          <h2 style="margin:0; font-size: 30px; font-weight:700; display:flex; align-items:center; gap:8px;">${getSvgIcon('clipboard', 28)} ${prog.name}</h2>
          <p class="text-muted" style="margin-top:0.5rem;">Program under ${inst.name}</p>
        </div>
        <button class="btn btn-primary edit-mode-only" id="btn-add-class">+ Add Class</button>
      </div>
      <div class="card" style="padding:1.5rem; background:var(--clr-surface);">
        <h4 style="margin-top:0;">Program Details</h4>
        <p><strong>Name:</strong> ${prog.name}</p>
        <p><strong>Institution:</strong> ${inst.name}</p>
        <p class="text-muted text-sm mt-3">Program-level configurations can be added here in the future.</p>
      </div>
    </div>
  `;
  document.getElementById('btn-add-class').onclick = () => {
    const modalEl = document.getElementById('add-class-modal');
    if (!modalEl) return showToast("Modal element not found", "error");

    document.getElementById('add-class-name').value = '';

    const programSelect = document.getElementById('add-class-program-id');
    if (programSelect) {
      programSelect.innerHTML = `<option value="${prog.id}" data-inst="${inst.id}" selected>${prog.name}</option>`;
      programSelect.disabled = true;
    }

    const levelCheckboxes = document.getElementById('add-class-level-checkboxes');
    if (levelCheckboxes) {
      levelCheckboxes.innerHTML = '';
      allLevels.forEach(l => {
        levelCheckboxes.innerHTML += `
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:12px;">
            <input type="checkbox" name="class_levels[]" value="${l.id}"> ${l.name}
          </label>
        `;
      });
    }

    const labelEl = document.getElementById('add-class-level-label');
    if (labelEl) labelEl.textContent = 'New Class';
    modalEl.classList.remove('hidden');

    const saveBtn = document.getElementById('add-class-save-btn');
    const newSaveBtn = saveBtn.cloneNode(true);
    saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);

    newSaveBtn.addEventListener('click', async () => {
      const name = document.getElementById('add-class-name').value.trim();
      const checkedLevels = Array.from(document.querySelectorAll('input[name="class_levels[]"]:checked')).map(cb => cb.value);

      if (!name) return showToast('Class name is required', 'error');
      if (checkedLevels.length === 0) return showToast('Please select at least one Level', 'error');

      try {
        newSaveBtn.disabled = true;
        newSaveBtn.textContent = 'Saving...';

        const primary_level_id = checkedLevels[0];
        const newClass = await adminInsert('classes', {
          name,
          program_id: prog.id,
          institution_id: prog.institution_id || null,
          level_id: primary_level_id,
          status: 'active',
          is_active: true
        });

        if (newClass && newClass.id) {
          const classLevelsPayload = checkedLevels.map(lvlId => ({
            class_id: newClass.id,
            level_id: lvlId
          }));
          const sb = await import('../supabase.js?v=20261103_v105').then(m => m.getSupabase());
          await sb.from('class_levels').insert(classLevelsPayload);
        }

        showToast('Class created successfully!', 'success');
        modalEl.classList.add('hidden');
        renderClasses(currentArea); // Update the Org Hub list

        // Zero-Reload Sidebar Update & Selection
        if (window.loadSidebarClasses && newClass && newClass.id) {
           window.loadSidebarClasses(newClass.id);
        }
      } catch (err) {
        showToast('Error creating class: ' + err.message, 'error');
      } finally {
        newSaveBtn.disabled = false;
        newSaveBtn.textContent = 'Save Class';
      }
    });
  };
}

function renderClassDetail(cls) {
  const container = document.getElementById('class-detail-container');
  if(!container) return;

  const progName = cls.programs?.name || 'Unassigned Program';
  const instName = cls.institutions?.name || 'Unassigned Institution';
  const lvlName = cls.levels?.name || 'Unassigned Level';
  const statusBadge = cls.is_active ? '<span style="color:var(--grade-a);font-weight:600;text-shadow:none;">Active</span>' : '<span style="color:var(--grade-e);font-weight:600;text-shadow:none;">Inactive</span>';

  const isVocab = (cls.name || '').toLowerCase().includes('vocab');

  container.innerHTML = `
    <!-- HEADER IDENTITY -->
    <div style="padding: 2rem 2rem 0 2rem; border-bottom: 1px solid var(--clr-border); background: var(--clr-surface);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start;">
        <div>
          <h2 style="margin:0 0 0.75rem 0; font-size: 20px; color:var(--clr-text-1);">${cls.name.replace(/</g, '&lt;')}</h2>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap; font-size: 12px;">
            <span class="badge badge-neutral" style="background:var(--clr-surface-2);">${getSvgIcon('building', 12)} ${instName}</span>
            <span class="badge badge-neutral" style="background:var(--clr-surface-2);">${getSvgIcon('book-open', 12)} ${progName}</span>
            <span class="badge badge-neutral" style="background:var(--clr-surface-2);">${getSvgIcon('target', 12)} ${lvlName}</span>
            ${statusBadge}
          </div>
        </div>
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
           ${isVocab ? `
             <button class="btn btn-primary btn-sm edit-mode-only" id="btn-auto-gen-words" style="background:rgba(59,130,246,0.9); color:#fff; border:1px solid rgba(59,130,246,0.4); font-weight:700;">
               Sync Words (Vocab Mastery)
             </button>
             <button class="btn btn-primary btn-sm edit-mode-only" id="btn-auto-gen-phrases" style="background:rgba(59,130,246,0.9); color:#fff; border:1px solid rgba(59,130,246,0.4); font-weight:700;">
               Sync Phrases (Dropdown 10)
             </button>
           ` : ''}
           <button class="btn btn-primary btn-sm" onclick="window.handleOpenClassTestBuilder('${cls.id}', '${(cls.name || '').replace(/'/g, "\\'")}')"
             style="background:var(--primary-tactical, #38bdf8); color:#090D16; border:1px solid rgba(56,189,248,0.6); font-weight:800;" title="Open Test Builder (Task, Exam, Quiz, Pre-Test, Try-Out)">
             ${getSvgIcon('plus', 13)} Test Builder
           </button>
           <button class="btn btn-primary btn-sm edit-mode-only" onclick="window.handleAddTask('${cls.id}', '${(cls.name || '').replace(/'/g, "\\'")}')"
             style="background:rgba(245,158,11,0.9); color:#1a1a1a; border:1px solid rgba(245,158,11,0.4); font-weight:700;">
             Add Task
           </button>
           <button class="btn btn-secondary btn-sm edit-mode-only" onclick="window.handleAddExam('${cls.id}', '${(cls.name || '').replace(/'/g, "\\'")}')"
             style="background:rgba(239,68,68,0.9); color:#fff; border:1px solid rgba(239,68,68,0.4); font-weight:700;">
             Add Exam
           </button>
           <button class="btn btn-secondary btn-sm edit-mode-only" onclick="window.handleAddPlacement('${cls.id}', '${(cls.name || '').replace(/'/g, "\\'")}')"
             style="background:rgba(56,189,248,0.9); color:#090D16; border:1px solid rgba(56,189,248,0.4); font-weight:700;" title="Create Standalone Placement Test or Try-Out">
             Add Placement
           </button>
           <button class="btn btn-danger btn-sm edit-mode-only" id="btn-del-active-class">Delete</button>
        </div>
      </div>

      <!-- 3-TAB NAVIGATION -->
      <div style="display:flex; gap:2rem; margin-top:2rem; border-bottom:1px solid transparent;">
        <div class="workspace-tab active" data-tab="learning-path" style="padding-bottom:0.75rem; cursor:pointer; font-weight:600; color:var(--clr-primary); border-bottom:2px solid var(--clr-primary); font-size: 16px;">Learning Path & Tests</div>
        <div class="workspace-tab" data-tab="students" style="padding-bottom:0.75rem; cursor:pointer; font-weight:500; color:var(--clr-text-muted); border-bottom:2px solid transparent; font-size: 16px;">Students</div>
        <div class="workspace-tab" data-tab="gradebook" style="padding-bottom:0.75rem; cursor:pointer; font-weight:500; color:var(--clr-text-muted); border-bottom:2px solid transparent; font-size: 16px;">Gradebook</div>
      </div>
    </div>

    <!-- TAB CONTENTS -->
    <div style="padding:2rem;">
      <div id="class-learning-path-container" class="tab-content" style="display:block;">
         <div class="empty-state" style="padding:3rem; text-align:center;">
           <p class="text-muted text-sm">Learning path is empty. This area will display the auto-generated task & exam tree.</p>
         </div>
      </div>
      <div id="class-students-container" class="tab-content" style="display:none;">
         <div class="empty-state" style="padding:3rem; text-align:center;">
            <p class="text-muted text-sm">Student roster and enrollment status will be displayed here.</p>
         </div>
      </div>
      <div id="class-gradebook-container" class="tab-content" style="display:none;">
         <div class="empty-state" style="padding:3rem; text-align:center;">
            <p class="text-muted text-sm">Class grade summaries will be displayed here.</p>
         </div>
      </div>
    </div>
  `;

  // Hook up Delete active class
  document.getElementById('btn-del-active-class')?.addEventListener('click', async () => {
    if (!confirm('Are you sure you want to delete this class? This may hide it from existing batches.')) return;
    try {
      await adminSoftDelete('classes', cls.id);
      showToast('Class deleted', 'success');
      currentSelectedClass = null; // reset selection
      renderClasses(currentArea);
    } catch (e) {
      showToast('Error deleting class', 'error');
    }
  });

  const handleSyncGen = async (type) => {
    let targetLevelId = window._selectedLevelId || (document.querySelector('.level-tab.active') ? document.querySelector('.level-tab.active').dataset.id : null);
    if (!targetLevelId) {
      if (cls.level_id) {
        targetLevelId = cls.level_id;
      } else if (cls.class_levels && cls.class_levels.length > 0) {
        targetLevelId = cls.class_levels[0].level_id;
      } else if (allLevels && allLevels.length > 0) {
        targetLevelId = allLevels[0].id;
      } else {
        showToast("No active level found to sync", "error");
        return;
      }
    }

    try {
      showToast(`Generating ${type}...`, 'info');
      const payload = {
        classId: cls.id,
        levelId: targetLevelId,
        programId: cls.program_id,
        institutionId: cls.institutions?.id
      };

      let res;
      if (type === 'words') {
        res = await autoGenerateWordsTests(payload);
      } else {
        res = await autoGeneratePhrasesTests(payload);
      }

      showToast(`Success: Created ${res.tasks || 0} Tasks, ${res.exams || 0} Exams. Updated ${res.updated || 0}.`, 'success');
      loadClassLearningPath(cls.id); // Refresh view
    } catch (e) {
      console.error(e);
      showToast(`Error generating ${type}: ${e.message}`, 'error');
    }
  };

  document.getElementById('btn-auto-gen-words')?.addEventListener('click', () => handleSyncGen('words'));
  document.getElementById('btn-auto-gen-phrases')?.addEventListener('click', () => handleSyncGen('phrases'));

  // Tab Switching Logic
  const tabs = container.querySelectorAll('.workspace-tab');
  const contents = container.querySelectorAll('.tab-content');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      // reset tabs
      tabs.forEach(t => {
        t.style.fontWeight = '500';
        t.style.color = 'var(--clr-text-muted)';
        t.style.borderBottom = '2px solid transparent';
        t.classList.remove('active');
      });
      // hide contents
      contents.forEach(c => c.style.display = 'none');

      // activate tab
      tab.style.fontWeight = '600';
      tab.style.color = 'var(--clr-primary)';
      tab.style.borderBottom = '2px solid var(--clr-primary)';
      tab.classList.add('active');

      const targetId = 'class-' + tab.dataset.tab + '-container';
      document.getElementById(targetId).style.display = 'block';
    });
  });

  // Fetch and render learning path
  loadClassLearningPath(cls.id);
}

export async function loadClassLearningPath(classId) {
  const container = document.getElementById('class-learning-path-container');
  if (!container) return;

  container.innerHTML = '<div style="padding:2rem;text-align:center;color:var(--clr-text-muted);">Loading Learning Path...</div>';

  try {
    const filters = { class_id: classId };
    if (window._selectedLevelId && window._selectedLevelId !== 'no-level') {
        filters.level_id = window._selectedLevelId;
    }
    const testsRaw = await adminFetchAll('tests', '*, prerequisite_test_id(id, name, title, shell_code), levels!level_id(id, name)', filters);
    const tests = testsRaw.sort((a, b) => (a.display_order ?? a.order_index ?? 999) - (b.display_order ?? b.order_index ?? 999));

    if (!tests || tests.length === 0) {
      container.innerHTML = `
         <div class="empty-state" style="padding:3rem; text-align:center;">
           <div style="font-size: 30px; margin-bottom:1rem; color: #64748b;">${getSvgIcon('layers', 30)}</div>
           <h4 style="color:var(--clr-text-1); margin:0 0 0.5rem 0;">No tests yet</h4>
           <p class="text-muted text-sm">Use the <strong>Add Task</strong> or <strong>Add Exam</strong> buttons above to start building the curriculum for this class.</p>
         </div>`;
      return;
    }

    let taskCount = 0;
    let quizCount = 0;
    let pretestCount = 0;
    let examCount = 0;
    let tryoutCount = 0;

    tests.forEach(asm => {
      const typeStr = (asm.test_type || '').toUpperCase();
      const catStr = (asm.category || asm.payload?.tier || '').toUpperCase();
      const subStr = (asm.test_subtype || '').toUpperCase();
      const shell = (asm.shell_code || asm.payload?.shell_code || '').toUpperCase();
      const titleLower = (asm.title || '').toLowerCase();

      const isPretest = catStr === 'PRETEST' || subStr === 'VOCAB_PRETEST' || shell.startsWith('PRETEST-');
      const isVocabQuiz = !isPretest && (String(asm.payload?.tier || '').toUpperCase() === 'QUIZ' || subStr === 'VOCAB_QUIZ_TEST' || shell.startsWith('QUIZ-'));
      const isTryout = !isPretest && !isVocabQuiz && (catStr === 'TRYOUT' || shell.startsWith('TRYOUT'));
      const isExam = !isPretest && !isVocabQuiz && !isTryout && (catStr === 'EXAM' || typeStr === 'EXAM' || shell.endsWith('-EXAM') || titleLower.includes('exam'));

      if (isPretest) {
        pretestCount++;
      } else if (isVocabQuiz) {
        quizCount++;
      } else if (isTryout) {
        tryoutCount++;
      } else if (isExam) {
        examCount++;
      } else {
        taskCount++;
      }
    });

    const totalCount = taskCount + examCount + quizCount + pretestCount + tryoutCount;

    const summaryHtml = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; flex-wrap:wrap;">
        <div style="display:flex; gap:1rem;">
        </div>
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
          <button class="btn btn-sm" id="filter-all" style="background:var(--clr-primary); color:#fff;">All (${totalCount})</button>
          <button class="btn btn-sm btn-secondary" id="filter-tasks">Tasks (${taskCount})</button>
          <button class="btn btn-sm btn-secondary" id="filter-exams">Exams (${examCount})</button>
          <button class="btn btn-sm btn-secondary" id="filter-quizzes">Quizzes (${quizCount})</button>
          <button class="btn btn-sm btn-secondary" id="filter-pretests">Pre-Tests (${pretestCount})</button>
          <button class="btn btn-sm btn-secondary" id="filter-tryouts">Try-Outs (${tryoutCount})</button>
        </div>
      </div>
      <div id="class-datagrid-container"></div>
    `;
    container.innerHTML = summaryHtml;

    const gridData = tests.map((r, idx) => {
      const typeStr = (r.test_type || '').toUpperCase();
      const catStr = (r.category || r.payload?.tier || '').toUpperCase();
      const subStr = (r.test_subtype || '').toUpperCase();
      const shell = (r.shell_code || r.payload?.shell_code || '').toUpperCase();
      const titleLower = (r.title || '').toLowerCase();

      const isPretest = catStr === 'PRETEST' || subStr === 'VOCAB_PRETEST' || shell.startsWith('PRETEST-');
      const isVocabQuiz = !isPretest && (String(r.payload?.tier || '').toUpperCase() === 'QUIZ' || subStr === 'VOCAB_QUIZ_TEST' || shell.startsWith('QUIZ-'));
      const isTryout = !isPretest && !isVocabQuiz && (catStr === 'TRYOUT' || shell.startsWith('TRYOUT'));
      const isExam = !isPretest && !isVocabQuiz && !isTryout && (catStr === 'EXAM' || typeStr === 'EXAM' || shell.endsWith('-EXAM') || titleLower.includes('exam'));
      const isTask = !isExam && !isTryout && !isPretest && !isVocabQuiz;
      const isQuiz = isVocabQuiz;

      const _isDyn = r?.payload?.is_dynamic_shell;
      const _vaultQ = r?.payload?.snapshot_question_count || r?.payload?.total_questions || 0;
      const effectiveQCount = _isDyn ? _vaultQ : (r.questions ? r.questions.length : (r.total_questions || 0));

      const isPhrase = catStr === 'PHRASES' || typeStr === 'PHRASES' || shell.includes('PHRASE') || titleLower.includes('phrase');
      const isUnified = catStr === 'UNIFIED' || typeStr === 'UNIFIED' || shell.includes('UNIFIED') || titleLower.includes('words & phrases');

      let classTaskReps = null;
      try {
        const cachedSettings = (typeof window !== 'undefined' && window.localStorage) ? window.localStorage.getItem(`topscore_test_settings_${classId}`) : null;
        if (cachedSettings) {
          const parsed = JSON.parse(cachedSettings);
          if (parsed.taskRepetitions) classTaskReps = Number(parsed.taskRepetitions);
        }
      } catch (_) {}
      const isVocab = detectClassType(className) === 'VOCABULARY';
      const repetitions = (isExam || isTryout || isPretest || isVocabQuiz) ? 1 : Math.max(1, parseInt(r?.payload?.task_repetitions || r?.required_repetitions || classTaskReps, 10) || 7);

      let wordsCount = 0;
      let phrasesCount = 0;
      if (isPhrase) {
        wordsCount = 0;
        phrasesCount = effectiveQCount;
      } else if (isUnified) {
        wordsCount = Number(r?.payload?.words_count) || Math.round(effectiveQCount * 0.8);
        phrasesCount = Number(r?.payload?.phrases_count) || (effectiveQCount - wordsCount);
      } else {
        wordsCount = effectiveQCount;
        phrasesCount = 0;
      }

      return {
        id: r.id,
        title: r.title,
        order: r.display_order ?? r.order_index ?? r.order ?? (idx + 1),
        shellCode: r.shell_code || '',
        prereq: r.prerequisite_test_id ? (r.prerequisite_test_id.shell_code || r.prerequisite_test_id.title || r.prerequisite_test_id.name || 'Yes') : '',
        type: r.test_type || 'STANDARD',
        level: (r.levels?.level_number != null && typeof toShortLevel === 'function') ? toShortLevel(r.levels.level_number) : (r.levels?.name || '—'),
        access: r.question_order === 'fixed' ? 'Fixed' : 'Rand',
        answerType: formatAnswerType(r.payload?.answer_type || r.answer_type),
        timeLimit: r.time_limit || 60,
        minScore: r.passing_score || r.min_score || 60,
        qIsVault: _isDyn,
        qCount: effectiveQCount,
        repetitions,
        isVocab,
        wordsCount,
        phrasesCount,
        status: r.status,
        isExam, isTask, isQuiz, isPretest, isTryout,
        isTest: isExam, // backwards compatibility
        display_order: r.display_order,
        _raw: r
      };
    });

    const statusColors = { published: 'badge-success', draft: 'badge-neutral' };

    const ClassGrid = new DataGrid({
      container: 'class-datagrid-container',
      tableId: 'class-learning-path-grid',
      autoFitOnMount: false,
      data: gridData,
      pageSize: 1000,
      hideToolbar: true,
      searchKeys: ['title', 'status'],
      initialSortKey: 'order',
      initialSortAsc: true,
      bulkActions: false,  // Rule 13: Checkbox columns purged
      superHeaders: [
        { label: 'TEST IDENTITY', colSpan: 5, className: 'super-hdr super-hdr-divider', style: 'color:#38bdf8;' },
        { label: 'RULES & TIMING', colSpan: 5, className: 'super-hdr super-hdr-divider', style: 'color:#f8fafc;' },
        { label: 'CONTENT', colSpan: 3, className: 'super-hdr super-hdr-divider', style: 'color:#a5b4fc;' },
        { label: 'GOVERNANCE', colSpan: 2, className: 'super-hdr', style: 'color:#f8fafc;' }
      ],
      customBulkActions: [
        {
          label: 'Publish Selected',
          onClick: async (ids) => {
            if (!confirm(`Publish ${ids.length} selected tests?`)) return;
            try {
              await Promise.all(ids.map(id => adminUpdate('tests', id, { status: 'PUBLISHED' })));
              showToast(`Published ${ids.length} tests`, 'success');
              loadClassLearningPath(classId);
            } catch (e) {
              showToast('Error publishing: ' + e.message, 'error');
            }
          }
        },
        {
          label: 'Unpublish Selected',
          onClick: async (ids) => {
            if (!confirm(`Unpublish ${ids.length} selected tests?`)) return;
            try {
              await Promise.all(ids.map(id => adminUpdate('tests', id, { status: 'DRAFT' })));
              showToast(`Set ${ids.length} test(s) to Draft`, 'success');
              loadClassLearningPath(classId);
            } catch (e) {
              showToast('Error unpublishing: ' + e.message, 'error');
            }
          }
        }
      ],
      sortComparator: (sortKey, direction, a, b) => {
        if (sortKey === 'title' || sortKey === 'TITLE' || sortKey === 'order') {
          return direction === 'asc'
            ? (a.display_order ?? a.order ?? 0) - (b.display_order ?? b.order ?? 0)
            : (b.display_order ?? b.order ?? 0) - (a.display_order ?? a.order ?? 0);
        }
      },
      columns: [
        {
          key: 'level', label: 'LEVEL', sortable: true, align: 'center', width: '60px',
          render: (val, row) => `<div style="font-size:12px; color:var(--clr-text-2); white-space:nowrap;">${escapeHtml(row.level)}</div>`
        },
        {
          key: 'order', label: 'CODE', sortable: true, align: 'center', width: '205px',
          render: (val, row) => {
            if (row.shellCode) {
              return `<span style="font-size:12px; color:var(--clr-text-2, #cbd5e1); font-family: var(--font-body, 'Inter', sans-serif); font-weight:500; white-space:nowrap;" title="${escapeHtml(row.shellCode)}">${escapeHtml(row.shellCode)}</span>`;
            }
            return `<span style="font-size:12px; color:var(--clr-text-3, #94a3b8); font-weight:500; white-space:nowrap;">${row.order}</span>`;
          }
        },
        {
          // Flex Primary Column — absorbs all remaining viewport space (§TABLE-FLEX-PRIMARY)
          key: 'title', label: 'TITLE', sortable: true, align: 'left', minWidth: '240px',
          render: (val, row) => `<div class="fw-700" style="color:var(--clr-text-1); font-size:12px; white-space:nowrap !important; text-overflow:ellipsis; overflow:hidden;" title="${escapeHtml(row.title)}">${escapeHtml(row.title)}</div>`
        },
        {
          key: 'prereq', label: 'PREREQUISITE', sortable: true, align: 'center', width: '205px',
          render: (val, row) => {
             if(!row.prereq || row.prereq === '-') return `<span style="color:var(--clr-text-3); font-size:12px;">—</span>`;
             return `<div style="font-size:12px; color:var(--clr-text-2, #cbd5e1); font-family: var(--font-body, 'Inter', sans-serif); font-weight:500; white-space:nowrap;" title="${escapeHtml(row.prereq)}">${escapeHtml(row.prereq)}</div>`;
          }
        },
        {
          key: 'type', label: 'TYPE', sortable: true, align: 'center', width: '85px',
          render: (val, row) => {
            if (row.isPretest) {
              return `<div style="font-size:12px; color:#38bdf8; white-space:nowrap; font-weight:600;">Pre-Test</div>`;
            }
            if (row.isQuiz) {
              return `<div style="font-size:12px; color:var(--grade-c, #facc15); white-space:nowrap; font-weight:600;">Quiz</div>`;
            }
            if (row.isTryout) {
              return `<div style="font-size:12px; color:#a855f7; white-space:nowrap; font-weight:600;">Try-Out</div>`;
            }
            const rawType = String(row.type || 'Task').toLowerCase();
            const isExam = rawType.includes('exam');
            const label = isExam ? 'Exam' : 'Task';
            return `<div style="font-size:12px; color:${isExam ? 'var(--exam-color, #ff2d87)' : 'var(--task-color, #95ff00)'}; white-space:nowrap; font-weight:600;">${label}</div>`;
          }
        },
        {
          key: 'repetitions', label: 'REPETITIONS', shortLabel: 'REPS', microLabel: 'REP', sortable: true, align: 'center', width: '85px',
          render: (val, row) => {
            if (row.isExam || row.isPretest || row.isQuiz || row.isTryout) {
              const titleTip = row.isPretest ? 'Pre-Test (1 Attempt Only)' : (row.isQuiz ? 'Quiz (No Repetition)' : (row.isTryout ? 'Try-Out (No Repetition)' : 'Milestone Exam (1x Final)'));
              return `<span style="font-size:12px; font-weight:700; color:var(--clr-text-3, #94a3b8); font-variant-numeric:tabular-nums;" title="${titleTip}">1x</span>`;
            }
            const rCount = row.repetitions || 7;
            return `<span style="font-size:12px; font-weight:700; color:var(--clr-text-1, #f8fafc); font-variant-numeric:tabular-nums;" title="${rCount}x Repetitions Target">${rCount}x</span>`;
          }
        },
        {
          key: 'answerType', label: 'MODULE', sortable: true, align: 'center', width: '90px',
          render: (val, row) => {
            const ans = String(row.answerType || 'Selection').replace(/[^\w\s]/gi, '').trim();
            const titleCaseAns = ans.charAt(0).toUpperCase() + ans.slice(1);
            return `<div style="font-size:12px; color:var(--clr-text-2); white-space:nowrap;">${escapeHtml(titleCaseAns)}</div>`;
          }
        },
        {
          key: 'access', label: 'ORDER', sortable: true, align: 'center', width: '85px',
          render: (val, row) => {
            const isRand = String(row.access || '').toLowerCase().includes('rand');
            return `<div style="font-size:12px; color:var(--clr-text-2); white-space:nowrap;">${isRand ? 'Random' : 'Sequential'}</div>`;
          }
        },
        {
          key: 'timeLimit', label: 'DURATION', sortable: true, align: 'center', width: '85px',
          render: (val, row) => `<div style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-variant-numeric:tabular-nums;">${row.timeLimit} min</div>`
        },
        {
          key: 'minScore', label: 'PASS RATE', sortable: true, align: 'center', width: '85px',
          render: (val, row) => `<div style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-variant-numeric:tabular-nums;">${row.minScore}%</div>`
        },
        {
          key: 'qCount', label: 'QUESTIONS', sortable: true, align: 'center', width: '105px',
          render: (val, row) => {
            if(row.qIsVault) return `<div style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-variant-numeric:tabular-nums;" title="Dynamic Vault Source">${row.qCount} (Vault)</div>`;
            return `<div style="font-size:12px; color:var(--clr-text-2); white-space:nowrap; font-variant-numeric:tabular-nums;">${row.qCount}</div>`;
          }
        },
        {
          key: 'wordsCount', label: 'WORDS', shortLabel: 'WORD', sortable: true, align: 'center', width: '75px',
          render: (val, row) => {
            if (!row.isVocab) return `<span class="text-muted" style="font-size:12px;">—</span>`;
            const count = row.wordsCount || 0;
            if (count <= 0) return `<span style="font-size:12px; color:var(--clr-text-3, #64748b);">—</span>`;
            return `<span style="font-size:12px; font-weight:700; color:var(--clr-text-1, #f8fafc); font-variant-numeric:tabular-nums;" title="${count} Words in test">${count}</span>`;
          }
        },
        {
          key: 'phrasesCount', label: 'PHRASES', shortLabel: 'PHR', sortable: true, align: 'center', width: '75px',
          render: (val, row) => {
            if (!row.isVocab) return `<span class="text-muted" style="font-size:12px;">—</span>`;
            const count = row.phrasesCount || 0;
            if (count <= 0) return `<span style="font-size:12px; color:var(--clr-text-3, #64748b);">—</span>`;
            return `<span style="font-size:12px; font-weight:700; color:var(--clr-text-1, #f8fafc); font-variant-numeric:tabular-nums;" title="${count} Phrases in test">${count}</span>`;
          }
        },
        {
          key: 'status', label: 'STATUS', shortLabel: 'STATUS', microLabel: 'STATUS', sortable: true, align: 'center', width: '95px',
          render: (val, row) => {
            const rawSt = String(row.status || 'draft').toLowerCase();
            const isPub = rawSt === 'published';
            const displayStatus = isPub ? 'Published' : 'Draft';
            return `<span style="font-size:12px; font-weight:600; color:${isPub ? 'var(--grade-a)' : 'var(--clr-text-2)'};">${escapeHtml(displayStatus)}</span>`;
          }
        },
        {
          key: 'actions', label: 'ACTIONS', shortLabel: 'ACT', microLabel: 'ACT', sortable: false, width: '120px',
          render: (val, row) => `
            <div class="d-flex gap-1 justify-end align-center">
              <button class="btn btn-ghost" style="padding: 2px 6px; font-size: 12px; display:inline-flex; align-items:center; justify-content:center;" title="View Results" onclick="window._filterTestResults='${row.id}'; window.loadSection('results');"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg></button>
              <button class="btn ${row.status === 'published' ? 'btn-danger' : 'btn-success'} edit-mode-only" style="padding: 2px 6px; font-size: 12px;" onclick="window._toggleClassTestPublish('${row.id}', '${row.status || 'draft'}')">
                ${row.status === 'published' ? 'Unpub' : 'Pub'}
              </button>
              <button class="btn btn-secondary edit-mode-only" style="padding: 2px 6px; font-size: 12px;" onclick="window.openTestBuilder('${row.id}')">Edit</button>
              <button class="btn btn-secondary edit-mode-only" style="padding: 2px 6px; font-size: 12px; color: var(--clr-accent-1);" onclick="window._deleteRecord('Tests', '${row.id}', '${escapeHtml(row.title)}')">Del</button>
            </div>
          `
        }
      ]
    });

    const filterAll = document.getElementById('filter-all');
    const filterTasks = document.getElementById('filter-tasks');
    const filterExams = document.getElementById('filter-exams');
    const filterQuizzes = document.getElementById('filter-quizzes');
    const filterPretests = document.getElementById('filter-pretests');
    const filterTryouts = document.getElementById('filter-tryouts');

    const updateFilters = (btn, filterFn) => {
      [filterAll, filterTasks, filterExams, filterQuizzes, filterPretests, filterTryouts].forEach(b => {
        if (!b) return;
        b.style.background = 'transparent';
        b.style.color = 'var(--clr-text)';
        b.classList.add('btn-secondary');
      });
      btn.style.background = 'var(--clr-primary)';
      btn.style.color = '#fff';
      btn.classList.remove('btn-secondary');

      ClassGrid.filteredData = ClassGrid.rawData.filter(filterFn);
      ClassGrid.currentPage = 1;
      ClassGrid.render();
    };

    if (filterAll) filterAll.onclick = () => updateFilters(filterAll, () => true);
    if (filterTasks) filterTasks.onclick = () => updateFilters(filterTasks, r => r.isTask);
    if (filterExams) filterExams.onclick = () => updateFilters(filterExams, r => r.isExam || r.isTest);
    if (filterQuizzes) filterQuizzes.onclick = () => updateFilters(filterQuizzes, r => r.isQuiz);
    if (filterPretests) filterPretests.onclick = () => updateFilters(filterPretests, r => r.isPretest);
    if (filterTryouts) filterTryouts.onclick = () => updateFilters(filterTryouts, r => r.isTryout);

  } catch (err) {
    container.innerHTML = `<div class="text-danger p-3">Error loading learning path: ${err.message}</div>`;
  }
}


function formatAnswerType(type) {
  const norm = String(type || '').toLowerCase().trim();
  switch(norm) {
    case 'description': return `${getSvgIcon('target', 12)} Description`;
    case 'monologue': return `${getSvgIcon('book-open', 12)} Monologue`;
    case 'interview': return `${getSvgIcon('activity', 12)} Interview`;
    case 'selection':
    case 'multiple_choice': return `${getSvgIcon('check-circle', 12)} Selection`;
    case 'spoken':
    case 'speech_to_text': return `${getSvgIcon('mic', 12)} Spoken`;
    case 'dialogue': return `${getSvgIcon('users', 12)} Dialogue`;
    case 'speech': return `${getSvgIcon('award', 12)} Speech`;
    case 'written': return `${getSvgIcon('edit', 12)} Written`;
    default: return String(type || '—');
  }
}

// escapeHtml / escHtml imported canonically

window._toggleClassTestPublish = async (testId, currentStatus) => {
  const newStatus = (currentStatus || '').toUpperCase() === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
  try {
    await window.adminUpdate('tests', testId, { status: newStatus });
    window.showToast(`Test ${newStatus}.`, 'success');

    // Attempt to reload the current class learning path if possible
    const classSel = document.getElementById('class-select');
    if (classSel && classSel.value) {
      window.loadClassLearningPath(classSel.value);
    }
  } catch(e) { window.showToast(e.message, 'error'); }
};

if (typeof window !== 'undefined') {
  window.loadClassLearningPath = loadClassLearningPath;
}
