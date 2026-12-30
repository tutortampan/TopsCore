/**
 * TopsCore — Student Auth & Onboarding Module
 * Extracted from index.html
 */

import { fetchInstitutions, fetchPrograms, fetchBatches, fetchStudentsByProgram, verifyStudentLogin, renderSmartStudentName } from './api.js?v=20261230_v726';
    import { getSupabase } from './supabase.js?v=20261230_v726';
    import { formatProvinceName, formatCityDistrict, formatDistrictName, formatVillageName } from './indonesia-regions.js?v=20261230_v726';
    import { setStudentSession, getStudentSession } from './session.js?v=20261230_v726';
    import { showToast, showLoading, hideLoading, escHtml, applyInstitutionTheme, toggleInstitutionTheme, getUrlThemeOverride } from './app.js?v=20261230_v726';

    // ── Redirect if already logged in (scoped by forced institution when present) ──
    const _forcedInst = (typeof window !== 'undefined' && (window.__FORCED_INSTITUTION === 'CEC' || window.__FORCED_INSTITUTION === 'TOP'))
      ? window.__FORCED_INSTITUTION
      : null;
    if (getStudentSession(_forcedInst)) {
      const _urlTheme = getUrlThemeOverride();
      const _baseLobby = _forcedInst ? `lobby.html?inst=${_forcedInst}` : 'lobby.html';
      window.location.href = _urlTheme ? `${_baseLobby}${_baseLobby.includes('?') ? '&' : '?'}theme=${_urlTheme}` : _baseLobby;
    }

    // ── State ──
    const state = {
      institutionId: null, institutionName: null,
      programId: null, programName: null,
      batchId: null, batchName: null,
      studentId: null, studentName: null,
    };

    // ── Remember Me & Institution Gate Lock (Strictly Scoped per Institution) ──
    const REMEMBER_KEY_BASE = 'topscore_saved_login_v2';
    const REMEMBER_KEY = _forcedInst ? `${REMEMBER_KEY_BASE}_${_forcedInst}` : REMEMBER_KEY_BASE;
    const LOCKED_INST_KEY = 'topscore_locked_institution';

    function resolveLockedInstitution() {
      try {
        if (_forcedInst === 'CEC' || _forcedInst === 'TOP') {
          localStorage.setItem(LOCKED_INST_KEY, _forcedInst);
          return _forcedInst;
        }
        const params = new URLSearchParams(window.location.search);
        const paramInst = (params.get('inst') || params.get('tenant') || '').trim().toUpperCase();
        if (paramInst === 'CEC' || paramInst === 'TOP') {
          localStorage.setItem(LOCKED_INST_KEY, paramInst);
          return paramInst;
        }
        const stored = (localStorage.getItem(LOCKED_INST_KEY) || '').trim().toUpperCase();
        if (stored === 'CEC' || stored === 'TOP') return stored;
        const saved = getSavedLogin();
        const savedInst = (saved?.institutionName || '').trim().toUpperCase();
        if (savedInst === 'CEC' || savedInst === 'TOP') {
          localStorage.setItem(LOCKED_INST_KEY, savedInst);
          return savedInst;
        }
      } catch (_) {}
      return null;
    }

    const LOCKED_INSTITUTION = resolveLockedInstitution();
    if (LOCKED_INSTITUTION) {
      document.title = LOCKED_INSTITUTION === 'CEC' ? 'CEC Lobby' : 'TOP Lobby';
      applyInstitutionTheme(LOCKED_INSTITUTION, 'light', 'student');
    }
    try {
      const revokedMsg = sessionStorage.getItem('topscore_session_revoked_msg');
      if (revokedMsg) {
        sessionStorage.removeItem('topscore_session_revoked_msg');
        setTimeout(() => showToast(revokedMsg, 'warning'), 0);
      }
    } catch (_) {}

    function getSavedLogin() {
      try {
        const raw = localStorage.getItem(REMEMBER_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && (!LOCKED_INSTITUTION || String(parsed.institutionName || '').trim().toUpperCase() === LOCKED_INSTITUTION)) {
            return parsed;
          }
        }
        if (!_forcedInst) return null;
        // Fallback migration from legacy unscoped key ONLY if its institution matches _forcedInst
        const legacyRaw = localStorage.getItem(REMEMBER_KEY_BASE);
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw);
          if (legacy && String(legacy.institutionName || '').trim().toUpperCase() === _forcedInst) {
            localStorage.setItem(REMEMBER_KEY, legacyRaw);
            return legacy;
          }
        }
        return null;
      } catch {
        return null;
      }
    }

    function saveLogin() {
      const payload = JSON.stringify({
        institutionId: state.institutionId, institutionName: state.institutionName,
        programId: state.programId, programName: state.programName,
        batchId: state.batchId, batchName: state.batchName,
        studentId: state.studentId, studentName: state.studentName,
      });
      localStorage.setItem(REMEMBER_KEY, payload);
      localStorage.setItem(REMEMBER_KEY_BASE, payload);
      const instNorm = (state.institutionName || '').trim().toUpperCase();
      if (instNorm === 'CEC' || instNorm === 'TOP') {
        try { localStorage.setItem(LOCKED_INST_KEY, instNorm); } catch (_) {}
      }
    }

    // ── Section helpers ──
    function unlockSection(id) {
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('unlocked');
        el.classList.remove('selected');
        if (!document.querySelector('.login-page.gate-fixed-layout')) {
          setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);
        }
      }
    }

    function toPersonTitleCase(name) {
      return String(name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }

    function formatStudentTitleName(name, gender) {
      const base = toPersonTitleCase(String(name || '').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim());
      if (!base) return 'Student';
      const g = String(gender || '').trim().toLowerCase();
      if (g === 'male' || g === 'm') return `Mr. ${base}`;
      if (g === 'female' || g === 'f') return `Miss ${base}`;
      return base;
    }

    function collapseSection(id, label, stepNumId) {
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('selected');
        const selLabel = document.getElementById(`sel-${id.replace('sec-','')}-label`);
        if (selLabel) {
          if (id === 'sec-student' && document.querySelector('.login-page.gate-fixed-layout')) {
            const formattedInitName = toPersonTitleCase(label);
            const progMeta = [state.programName, state.batchName].filter(Boolean).join(' ');
            const fallbackSvg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><rect width='40' height='40' rx='20' fill='%231e293b'/><circle cx='20' cy='15' r='7' fill='%2364748b'/><path d='M8 34c2-6 7-9 12-9s10 3 12 9' fill='%2364748b'/></svg>";
            const isTopInst = String(document.documentElement.getAttribute('data-institution') || window.__FORCED_INSTITUTION || state.institutionName || '').trim().toUpperCase() === 'TOP';
            const instLogoSrc = isTopInst ? 'icons/top-logo.svg' : 'icons/cec-logo.svg';
            const instLogoAlt = isTopInst ? 'TOP' : 'CEC';
            const instLogoCls = isTopInst ? 'person-bento-inst-logo person-bento-inst-logo--top' : 'person-bento-inst-logo person-bento-inst-logo--cec';
            selLabel.innerHTML = `
              <div class="gate-student-card person-bento-card">
                <div class="person-bento-head person-bento-head--2line">
                  <div class="person-bento-head-text">
                    <div class="gate-student-meta-name person-bento-name">${escHtml(formattedInitName)}</div>
                    <div class="person-bento-meta">${escHtml(progMeta || 'Student')}</div>
                  </div>
                  <img src="${instLogoSrc}" alt="${instLogoAlt}" class="${instLogoCls}" />
                </div>
                <div class="person-bento-body">
                  <div class="gate-student-avatar-wrap person-bento-avatar">
                    <img id="gate-selected-student-avatar" src="${fallbackSvg}" alt="${escHtml(label)}" />
                  </div>
                  <div class="gate-student-bio person-bento-grid">
                    <div class="person-bento-cell"><span class="person-bento-lbl">Date of Birth</span><span class="person-bento-val" id="gate-bio-dob">—</span></div>
                    <div class="person-bento-cell"><span class="person-bento-lbl">Age</span><span class="person-bento-val" id="gate-bio-age">—</span></div>
                    <div class="person-bento-cell"><span class="person-bento-lbl">Religion</span><span class="person-bento-val" id="gate-bio-rel">—</span></div>
                    <div class="person-bento-cell person-bento-cell--full"><span class="person-bento-lbl">Address</span><span class="person-bento-val" id="gate-bio-adr">—</span></div>
                  </div>
                </div>
              </div>
            `;
            const syncGateAvatarBox = () => {
              requestAnimationFrame(() => {
                const bio = document.querySelector('#sec-student .person-bento-grid');
                const box = document.querySelector('#sec-student .person-bento-avatar');
                if (!bio || !box) return;
                const h = Math.round(bio.getBoundingClientRect().height);
                if (h > 0) {
                  const w = `${Math.round(h * 0.75)}px`;
                  box.style.setProperty('width', w, 'important');
                  box.style.setProperty('min-width', w, 'important');
                }
              });
            };
            syncGateAvatarBox();
            if (state.studentId) {
              getSupabase().then(sb => {
                if (!sb) return;
                sb.from('students')
                  .select('name, gender, photo_url, birth_date, religion, province, city, district, village')
                  .eq('id', state.studentId)
                  .maybeSingle()
                  .then(({ data }) => {
                    if (!data) return;
                    const titleNameEl = document.querySelector('#sec-student .gate-student-meta-name');
                    if (titleNameEl) titleNameEl.textContent = formatStudentTitleName(data.name || label, data.gender);
                    const img = document.getElementById('gate-selected-student-avatar');
                    if (img && data.photo_url) {
                      img.onerror = () => { img.src = fallbackSvg; };
                      img.src = data.photo_url;
                    }
                    const relEl = document.getElementById('gate-bio-rel');
                    if (relEl) relEl.textContent = data.religion ? String(data.religion) : '—';
                    const dobEl = document.getElementById('gate-bio-dob');
                    const ageEl = document.getElementById('gate-bio-age');
                    if (data.birth_date) {
                      const d = new Date(data.birth_date);
                      if (!isNaN(d.getTime())) {
                        if (dobEl) dobEl.textContent = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                        if (ageEl) {
                          const now = new Date();
                          let age = now.getFullYear() - d.getFullYear();
                          const m = now.getMonth() - d.getMonth();
                          if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
                          ageEl.textContent = `${Math.max(0, age)} Yrs`;
                        }
                      } else if (dobEl) {
                        dobEl.textContent = String(data.birth_date);
                      }
                    }
                    const adrEl = document.getElementById('gate-bio-adr');
                    if (adrEl) {
                      const fVill = data.village ? formatVillageName(data.village) : '';
                      const fDist = data.district ? formatDistrictName(data.district) : '';
                      const fCity = data.city ? formatCityDistrict(data.city) : '';
                      const rawProv = data.province ? formatProvinceName(data.province) : '';
                      const fProv = String(rawProv || '').replace(/\b(?:NTB|Nusa\s+Tenggara\s+Barat|West\s+Nusa\s+Tenggara\s+Barat)\b/gi, 'West Nusa Tenggara').trim();
                      const postal = data.postal_code ? String(data.postal_code).trim() : '';
                      const fullAdr = [fVill, fDist, fCity, fProv].map(x => (x || '').trim()).filter(x => x && x !== '—').join(', ');
                      adrEl.textContent = [fullAdr, postal].filter(Boolean).join(' ') || '—';
                    }
                    syncGateAvatarBox();
                  }).catch(() => {});
              }).catch(() => {});
            }
          } else {
            selLabel.textContent = label;
          }
        }
        const changeBtn = el.querySelector('.cascade-change-btn');
        if (changeBtn) changeBtn.classList.remove('hidden');
        const numEl = document.getElementById(stepNumId);
        if (numEl) numEl.classList.add('done');
      }
    }

    function reopenSection(id) {
      const el = document.getElementById(id);
      if (el) {
        el.classList.remove('selected');
        el.classList.add('unlocked');
        const selLabel = document.getElementById(`sel-${id.replace('sec-','')}-label`);
        if (selLabel) { selLabel.textContent = ''; }
        const changeBtn = el.querySelector('.cascade-change-btn');
        if (changeBtn) changeBtn.classList.add('hidden');
        const numEl = el.querySelector('.cascade-step-num');
        if (numEl) numEl.classList.remove('done');
      }
    }

    // ── Render options helper ──
    function renderOptions(containerId, searchInputId, items, onSelect, selectedId = null, options = {}) {
      const container = document.getElementById(containerId);
      const searchInput = document.getElementById(searchInputId);
      const defaultFilter = typeof options?.defaultFilter === 'function' ? options.defaultFilter : null;

      if (!items.length) {
        container.innerHTML = `<div class="opts-empty">No options found</div>`;
        return;
      }

      const sorted = [...items].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      const initialList = defaultFilter ? sorted.filter(defaultFilter) : sorted;

      function buildCards(filtered) {
        container.innerHTML = '';
        if (!filtered.length) {
          container.innerHTML = `<div class="opts-empty">No results for your search</div>`;
          return;
        }
        filtered.forEach(item => {
          const btn = document.createElement('button');
          btn.className = 'opt-card' + (item.id === selectedId ? ' active' : '');
          btn.setAttribute('role', 'listitem');
          btn.dataset.id = item.id;
          const nameHtml = container.id === 'opts-student'
            ? renderSmartStudentName(item.name, { nickname: item.nickname || '' })
            : escHtml(item.name);
          btn.innerHTML = `
            <span class="opt-card-icon"><svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor"><circle cx="4" cy="4" r="3.5"/></svg></span>
            <span class="opt-card-name">${nameHtml}</span>
            <span class="opt-card-check"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>
          `;
          btn.addEventListener('click', () => {
            container.querySelectorAll('.opt-card').forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            onSelect(item);
          });
          container.appendChild(btn);
        });
      }

      buildCards(initialList);

      if (searchInput) {
        searchInput.value = '';
        // Remove old listener by cloning
        const newInput = searchInput.cloneNode(true);
        searchInput.parentNode.replaceChild(newInput, searchInput);
        let _inputDebounce = null;
        newInput.addEventListener('input', () => {
          clearTimeout(_inputDebounce);
          _inputDebounce = setTimeout(() => {
            const q = newInput.value.trim().toLowerCase();
            if (!q) {
              buildCards(initialList);
            } else {
              buildCards(sorted.filter(i => (i.name || '').toLowerCase().includes(q)));
            }
          }, 200);
        });
      }
    }

    // escHtml imported from app.js

    // ── Step 1: Load Institutions ──
    async function loadInstitutions(autoSelectId = null) {
      const container = document.getElementById('list-institution');
      if (container) container.innerHTML = `<div class="opts-spinner"><div class="spinner"></div></div>`;
      try {
        let institutions = await fetchInstitutions();
        if (LOCKED_INSTITUTION) {
          const filteredInst = institutions.filter(i => (i.name || '').trim().toUpperCase() === LOCKED_INSTITUTION || (i.code || '').trim().toUpperCase() === LOCKED_INSTITUTION);
          if (filteredInst.length > 0) {
            institutions = filteredInst;
            const instSec = document.getElementById('sec-institution');
            if (instSec) instSec.style.setProperty('display', 'none', 'important');
          }
        }
        if (container) {
          renderOptions('list-institution', 'search-institution', institutions, (p) => {
            state.institutionId = p.id; state.institutionName = p.name;
            collapseSection('sec-institution', p.name, 'step-num-1');
            resetFrom('program');
            loadPrograms();
          }, autoSelectId);
        }

        // Auto-select if restoring saved login, or directly advance when locked / no institution list in DOM
        if (autoSelectId) {
          const match = institutions.find(p => p.id === autoSelectId);
          if (match) {
            state.institutionId = match.id; state.institutionName = match.name;
          }
        } else if (LOCKED_INSTITUTION || !container || institutions.length === 1) {
          const target = institutions[0];
          if (target) {
            state.institutionId = target.id;
            state.institutionName = target.name;
            collapseSection('sec-institution', target.name, 'step-num-1');
            resetFrom('program');
            loadPrograms();
          }
        }
      } catch (e) {
        if (container) {
          container.innerHTML = `<div class="opts-empty" style="color:var(--clr-danger);">Failed to load institutions: ${escHtml(e.message)}</div>`;
        } else {
          showToast(`Failed to load institutions: ${e.message}`, 'error');
        }
      }
    }

    // ── Step 2: Load Programs ──
    async function loadPrograms(autoSelectId = null) {
      unlockSection('sec-program');
      const container = document.getElementById('list-program');
      container.innerHTML = `<div class="opts-spinner"><div class="spinner"></div></div>`;
      try {
        const programs = await fetchPrograms(state.institutionId, false, true);
        renderOptions('list-program', 'search-program', programs, (c) => {
          state.programId = c.id; state.programName = c.name;
          collapseSection('sec-program', c.name, 'step-num-2');
          resetFrom('batch');
          loadBatches();
        }, autoSelectId);

        if (autoSelectId) {
          const match = programs.find(c => c.id === autoSelectId);
          if (match) { state.programId = match.id; state.programName = match.name; }
        } else if (programs.length === 1) {
          setTimeout(() => {
            const card = document.querySelector('#list-program .opt-card');
            if (card) card.click();
          }, 100);
        }
      } catch (e) {
        container.innerHTML = `<div class="opts-empty" style="color:var(--grade-e, #ef4444);">Failed to load programs.</div>`;
      }
    }

    // ── Step 3: Load Batches ──
    async function loadBatches(autoSelectId = null) {
      unlockSection('sec-batch');
      const container = document.getElementById('list-batch');
      container.innerHTML = `<div class="opts-spinner"><div class="spinner"></div></div>`;
      try {
        const batches = await fetchBatches(state.programId, false, false);
        if (!batches || batches.length === 0) {
          container.innerHTML = `<div class="opts-empty">No batches available for this program.</div>`;
          return;
        }

        const activeBatches = batches.filter(b => b.is_active !== false);
        renderOptions('list-batch', 'search-batch', batches, (b) => {
          state.batchId = b.id;
          state.batchName = b.name;
          collapseSection('sec-batch', b.name, 'step-num-3');
          resetFrom('student');
          loadStudents();
        }, autoSelectId, { defaultFilter: (b) => b.is_active !== false });

        if (autoSelectId) {
          const match = batches.find(b => b.id === autoSelectId);
          if (match) { state.batchId = match.id; state.batchName = match.name; }
        } else if (activeBatches.length === 1) {
          setTimeout(() => {
            const card = document.querySelector('#list-batch .opt-card');
            if (card) card.click();
          }, 100);
        }
      } catch (e) {
        container.innerHTML = `<div class="opts-empty" style="color:var(--grade-e, #ef4444);">Failed to load batches.</div>`;
      }
    }

    // ── Step 4: Load Students ──
    async function loadStudents(autoSelectId = null) {
      unlockSection('sec-student');
      const container = document.getElementById('list-student');
      container.innerHTML = `<div class="opts-spinner"><div class="spinner"></div></div>`;
      try {
        const students = await fetchStudentsByProgram(state.programId, state.batchId);
        renderOptions('list-student', 'search-student', students, (s) => {
          state.studentId = s.id; state.studentName = s.name;
          collapseSection('sec-student', s.name, 'step-num-4');
          const pinWelcomeEl = document.getElementById('pin-welcome-text');
      if (pinWelcomeEl) pinWelcomeEl.textContent = 'Enter your 4-digit PIN.';
          unlockSection('sec-pin');
          const pin0 = document.getElementById('pin-0');
          if (pin0) {
            pin0.focus();
            setTimeout(() => pin0.focus(), 100);
          }
          saveLogin();
        }, autoSelectId);

        if (autoSelectId) {
          const match = students.find(s => s.id === autoSelectId);
          if (match) { state.studentId = match.id; state.studentName = match.name; }
        }
      } catch (e) {
        container.innerHTML = `<div class="opts-empty" style="color:var(--grade-e, #ef4444);">Failed to load students.</div>`;
      }
    }

    // ── Reset cascade from a given step downward ──
    function resetFrom(from) {
      const order = ['institution', 'program', 'batch', 'student', 'pin'];
      const idx = order.indexOf(from);
      if (idx < 0) return;
      for (let i = idx; i < order.length; i++) {
        const key = order[i];
        const el = document.getElementById(`sec-${key}`);
        if (el) {
          el.classList.remove('unlocked', 'selected');
          const selLabel = document.getElementById(`sel-${key}-label`);
          if (selLabel) { selLabel.textContent = ''; }
          const changeBtn = el.querySelector('.cascade-change-btn');
          if (changeBtn) changeBtn.classList.add('hidden');
          const numEl = el.querySelector('.cascade-step-num');
          if (numEl) numEl.classList.remove('done');
        }
        if (key === 'program') { state.programId = null; state.programName = null; }
        if (key === 'batch') { state.batchId = null; state.batchName = null; }
        if (key === 'student') { state.studentId = null; state.studentName = null; }
        if (key === 'pin') { resetPin(); }
      }
    }

    function resetPin() {
      const pinRow = document.querySelector('.pin-row');
      if (pinRow) pinRow.classList.remove('shake');
      const pins = [0,1,2,3].map(i => document.getElementById(`pin-${i}`));
      pins.forEach(p => { if (p) { p.value = ''; p.classList.remove('filled', 'pin-error'); } });
      const btn = document.getElementById('login-btn');
      if (btn) btn.disabled = true;
      const btnTxt = document.getElementById('login-btn-text');
      if (btnTxt) btnTxt.textContent = 'Sign In';
    }

    // ── Change buttons ──
    document.getElementById('change-institution-btn')?.addEventListener('click', () => {
      reopenSection('sec-institution');
      resetFrom('program');
    });
    document.getElementById('change-program-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      reopenSection('sec-program');
      resetFrom('batch');
    });
    document.querySelector('#sec-program .cascade-header')?.addEventListener('click', () => {
      if (document.getElementById('sec-program')?.classList.contains('selected')) {
        reopenSection('sec-program');
        resetFrom('batch');
      }
    });
    document.getElementById('change-batch-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      reopenSection('sec-batch');
      resetFrom('student');
    });
    document.querySelector('#sec-batch .cascade-header')?.addEventListener('click', () => {
      if (document.getElementById('sec-batch')?.classList.contains('selected')) {
        reopenSection('sec-batch');
        resetFrom('student');
      }
    });
    document.getElementById('change-student-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      reopenSection('sec-student');
      resetFrom('pin');
    });
    document.querySelector('#sec-student .cascade-header')?.addEventListener('click', () => {
      if (document.getElementById('sec-student')?.classList.contains('selected')) {
        reopenSection('sec-student');
        resetFrom('pin');
      }
    });

    // ── PIN Logic ──
    const pinInputs = [0,1,2,3].map(i => document.getElementById(`pin-${i}`));
    const loginBtn = document.getElementById('login-btn');

    pinInputs.forEach((inp, idx) => {
      inp.addEventListener('focus', () => {
        // If an earlier box is empty, redirect focus to the first empty box
        const firstEmpty = pinInputs.find(p => !p.value);
        if (firstEmpty && pinInputs.indexOf(firstEmpty) < idx) {
          firstEmpty.focus();
        }
      });
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
        inp.classList.toggle('filled', inp.value.length > 0);
        inp.classList.remove('pin-error');
        if (inp.value && idx < 3) pinInputs[idx + 1].focus();
        checkPinComplete();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace') {
          if (!inp.value && idx > 0) {
            e.preventDefault();
            const prev = pinInputs[idx - 1];
            prev.value = '';
            prev.classList.remove('filled', 'pin-error');
            prev.focus();
            checkPinComplete();
          } else if (inp.value) {
            inp.value = '';
            inp.classList.remove('filled', 'pin-error');
            checkPinComplete();
            e.preventDefault();
          }
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          e.preventDefault();
          pinInputs[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < 3) {
          e.preventDefault();
          pinInputs[idx + 1].focus();
        } else if (e.key === 'Enter' && pinInputs.every(p => p.value.length === 1)) {
          submitPinLogin();
        }
      });
      inp.addEventListener('paste', (e) => {
        const paste = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
        if (paste.length >= 4) {
          pinInputs.forEach((p, i) => {
            p.value = paste[i] || '';
            p.classList.toggle('filled', p.value.length > 0);
            p.classList.remove('pin-error');
          });
          pinInputs[3].focus();
          checkPinComplete();
          e.preventDefault();
        }
      });
    });

    let _isLoggingIn = false;
    function checkPinComplete() {
      const isComplete = pinInputs.every(p => p.value.length === 1);
      if (loginBtn) loginBtn.disabled = !isComplete;
      if (isComplete && !_isLoggingIn) {
        submitPinLogin();
      }
    }

    function pushPinDigit(digit) {
      const emptyIdx = pinInputs.findIndex(p => !p.value);
      if (emptyIdx === -1) return;
      pinInputs[emptyIdx].value = String(digit);
      pinInputs[emptyIdx].classList.add('filled');
      pinInputs[emptyIdx].classList.remove('pin-error');
      checkPinComplete();
    }

    function popPinDigit() {
      for (let i = pinInputs.length - 1; i >= 0; i--) {
        if (pinInputs[i].value) {
          pinInputs[i].value = '';
          pinInputs[i].classList.remove('filled', 'pin-error');
          break;
        }
      }
      checkPinComplete();
    }

    function clearAllPinDigits() {
      pinInputs.forEach(p => {
        p.value = '';
        p.classList.remove('filled', 'pin-error');
      });
      checkPinComplete();
    }

    document.getElementById('pin-keypad')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.pin-key-btn');
      if (!btn) return;
      const k = btn.dataset.key;
      if (k === 'clear') clearAllPinDigits();
      else if (k === 'back') popPinDigit();
      else if (/^\d$/.test(k)) pushPinDigit(k);
    });

    // Support physical keyboard typing even when pin-digit inputs are readonly (prevents mobile OS keyboard popup)
    document.addEventListener('keydown', (e) => {
      const pinSec = document.getElementById('sec-pin');
      if (!pinSec || !pinSec.classList.contains('unlocked')) return;
      if (document.activeElement && document.activeElement.tagName === 'INPUT' && !document.activeElement.classList.contains('pin-digit')) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        pushPinDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        popPinDigit();
      } else if (e.key === 'Enter' && pinInputs.every(p => p.value.length === 1)) {
        submitPinLogin();
      }
    });

    async function submitPinLogin() {
      if (_isLoggingIn) return;
      const pin = pinInputs.map(p => p.value).join('');
      if (pin.length !== 4) return;

      _isLoggingIn = true;
      if (loginBtn) loginBtn.disabled = true;
      const btnTxt = document.getElementById('login-btn-text');
      if (btnTxt) btnTxt.textContent = 'Signing in...';
      showLoading('Verifying credentials...');

      try {
        const result = await verifyStudentLogin({
          institutionId: state.institutionId,
          programId: state.programId,
          batchId: state.batchId,
          studentId: state.studentId,
          pin,
        });

        setStudentSession({
          student_id: state.studentId,
          student_name: result.student?.name || state.studentName,
          nis: result.student?.nis || null,
          nickname: result.student?.nickname || null,
          gender: result.student?.gender || null,
          institution_id: state.institutionId,
          institution_name: state.institutionName,
          program_id: state.programId,
          program_name: state.programName,
          batch_id: state.batchId,
          batch_name: state.batchName,
          level_id: result.student?.level_id || null,
          level_number: result.student?.level_number || null,
          level_name: result.student?.level_name || null,
          login_pin: pin,
          pin: pin,
          session_token: result.session_token || null
        });

        saveLogin();
        hideLoading();
        const _targetInst = String(state.institutionName || LOCKED_INSTITUTION || '').trim().toUpperCase();
        const _urlTheme = getUrlThemeOverride();
        const _baseLobby = (_targetInst === 'CEC' || _targetInst === 'TOP') ? `lobby.html?inst=${_targetInst}` : 'lobby.html';
        window.location.href = _urlTheme ? `${_baseLobby}${_baseLobby.includes('?') ? '&' : '?'}theme=${_urlTheme}` : _baseLobby;
      } catch (e) {
        console.error('[AUTH] Login FAILED with error:', e);
        hideLoading();
        showToast(e.message || 'Invalid PIN. Please try again.', 'error');
        const pinRow = document.querySelector('.pin-row');
        if (pinRow) pinRow.classList.add('shake');
        pinInputs.forEach(p => p.classList.add('pin-error'));
        setTimeout(() => {
          _isLoggingIn = false;
          if (pinRow) pinRow.classList.remove('shake');
          pinInputs.forEach(p => {
            p.value = '';
            p.classList.remove('filled', 'pin-error');
          });
          pinInputs[0]?.focus();
          if (loginBtn) loginBtn.disabled = true;
          if (btnTxt) btnTxt.textContent = 'Sign In';
        }, 450);
      }
    }

    if (loginBtn) {
      loginBtn.addEventListener('click', submitPinLogin);
    }

    // --- Restore saved login (Remember Me, strictly scoped per institution) ---
    async function restoreSavedLogin() {
      const saved = getSavedLogin();
      if (!saved || (LOCKED_INSTITUTION && String(saved.institutionName || '').trim().toUpperCase() !== LOCKED_INSTITUTION)) {
        await loadInstitutions();
        return;
      }

      showToast('Restoring your saved login...', 'info');

      // Step 1: Load institutions
      await loadInstitutions(saved.institutionId);
      if (!state.institutionId) { await loadInstitutions(); return; }

      // Collapse institution section
      collapseSection('sec-institution', saved.institutionName || state.institutionName, 'step-num-1');

      // Step 2: Load programs
      await loadPrograms(saved.programId);
      if (!state.programId) { unlockSection('sec-program'); return; }

      collapseSection('sec-program', saved.programName || state.programName, 'step-num-2');

      // Step 3: Load batches
      await loadBatches(saved.batchId);
      if (state.batchId && state.batchName) {
        collapseSection('sec-batch', saved.batchName || state.batchName, 'step-num-3');
      } else { unlockSection('sec-batch'); return; }

      // Step 4: Load students
      await loadStudents(saved.studentId);
      if (!state.studentId) { unlockSection('sec-student'); return; }

      collapseSection('sec-student', saved.studentName || state.studentName, 'step-num-4');
      const pinWelcomeEl = document.getElementById('pin-welcome-text');
      if (pinWelcomeEl) pinWelcomeEl.textContent = 'Enter your 4-digit PIN.';
      unlockSection('sec-pin');
      setTimeout(() => document.getElementById('pin-0').focus(), 300);
    }

    // ── Init ──
    restoreSavedLogin();
