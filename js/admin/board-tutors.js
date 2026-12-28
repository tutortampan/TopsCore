/**
 * TopsCore Admin — Board Tutors Panel (js/admin/board-tutors.js)
 * Renders the full-height CEC & TOP Tutors datagrid inside A — ADMIN -> Board,
 * supporting inline Edit Mode (demographics, residence, teaching status,
 * Step 1-3 / TOP class assignments) and a 3:4 Photo Cropper Modal synced to
 * Google Drive (Tutor Photos), tutor_profiles, and deck_faculty_registry.
 */

import { getSupabase } from '../supabase.js?v=20261106_v160';
import { showToast, calcAge } from '../app.js?v=20261202_v703';
import { clearAdminCache } from '../api.js?v=20261125_v688';
import { notifySsotSync } from '../data-ssot.js?v=20261228_v1';
import { getSvgIcon } from '../svg-icons.js?v=20261114_v487';
import {
  uploadTutorAvatar,
  generateAvatarDataUri,
  getBustedAvatarUrl,
  mountPhotoCropper,
  getAvatarObjectPosition,
  hydrateAvatarFaceFocus
} from '../utils/avatar-engine.js?v=20261215_v1';
import {
  INDONESIA_REGIONS,
  NTB_DISTRICTS_AND_VILLAGES,
  formatProvinceName,
  formatCityDistrict,
  formatDistrictName,
  formatVillageName,
  getDistrictsForCity,
  getVillagesForDistrict
} from '../indonesia-regions.js?v=20261117_v547';
import {
  searchEducationInstitutions,
  searchMajors
} from '../indonesia-education.js?v=20261228_v2';

const TUTOR_EDUCATION_DEFAULTS = {
  'taufan hadi ahmad': {
    education: "Bachelor's Degree",
    education_institution: 'Universitas Pendidikan Mandalika Mataram',
    major: 'Pendidikan Bahasa Inggris'
  },
  'muhammad amrullah': {
    education: "Bachelor's Degree",
    education_institution: 'Universitas Terbuka Mataram',
    major: 'Sastra Inggris'
  },
  'elysa supiani': {
    education: "Bachelor's Degree",
    education_institution: 'Universitas Terbuka Mataram',
    major: 'Sastra Inggris'
  }
};

let _tutorAddrIndex = null;
function _getTutorAddressIndex() {
  if (_tutorAddrIndex) return _tutorAddrIndex;
  const idx = [];
  const seen = new Set();
  const pushEntry = (v, d, c, p) => {
    const key = `${v}|${d}|${c}|${p}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const vDisp = v ? formatVillageName(v) : '';
    const dDisp = d ? formatDistrictName(d) : '';
    const cDisp = c ? formatCityDistrict(c) : '';
    const pDisp = p ? formatProvinceName(p) : '';
    const parts = [vDisp, dDisp, cDisp, pDisp].filter(Boolean);
    idx.push({
      village: v || '',
      district: d || '',
      regency: c || '',
      province: p || '',
      main: vDisp || dDisp || cDisp || pDisp,
      sub: parts.join(', '),
      search: parts.join(' ').toLowerCase()
    });
  };

  Object.entries(INDONESIA_REGIONS || {}).forEach(([prov, citiesObj]) => {
    Object.keys(citiesObj || {}).forEach((city) => {
      const dists = getDistrictsForCity(city, prov) || Object.keys((citiesObj || {})[city] || {});
      if (!dists.length) {
        pushEntry('', '', city, prov);
        return;
      }
      dists.forEach((dist) => {
        const vils = getVillagesForDistrict(city, dist, prov) || [];
        if (!vils.length) {
          pushEntry('', dist, city, prov);
        } else {
          vils.forEach((vil) => pushEntry(vil, dist, city, prov));
        }
      });
    });
  });

  Object.entries(NTB_DISTRICTS_AND_VILLAGES || {}).forEach(([city, distMap]) => {
    Object.entries(distMap || {}).forEach(([dist, vils]) => {
      (vils || []).forEach((vil) => pushEntry(vil, dist, city, 'West Nusa Tenggara'));
    });
  });

  _tutorAddrIndex = idx;
  return idx;
}

function _searchTutorAddress(query, limit = 12) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/[\s,]+/).filter(Boolean);
  const index = _getTutorAddressIndex();
  const hits = [];
  for (const item of index) {
    if (tokens.every(tok => item.search.includes(tok))) {
      hits.push(item);
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const CEC_STEP_GROUPS = [
  {
    key: 'step1',
    label: '1ST STEP',
    color: 'var(--grade-e)',
    classes: [
      { code: 'CAMP-1BASIC', short: 'BSC', title: 'Camp 1st Basic English' },
      { code: 'CAMP-1GRMMR', short: 'GRM', title: 'Camp 1st Grammar' },
      { code: 'CAMP-1SPEAK', short: 'SPK', title: 'Camp 1st Speaking' },
      { code: 'CAMP-1STORY', short: 'STR', title: 'Camp 1st Storytelling' },
      { code: 'CAMP-1VOCAB', short: 'VCB', title: 'Camp 1st Vocabulary' }
    ]
  },
  {
    key: 'step2',
    label: '2ND STEP',
    color: 'var(--grade-c)',
    classes: [
      { code: 'CAMP-2GFORS', short: 'GFS', title: 'Camp 2nd Grammar for Speaking' },
      { code: 'CAMP-2GRMMR', short: 'GRM', title: 'Camp 2nd Grammar' },
      { code: 'CAMP-2SPEAK', short: 'SPK', title: 'Camp 2nd Speaking' },
      { code: 'CAMP-2STORY', short: 'STR', title: 'Camp 2nd Storytelling' },
      { code: 'CAMP-2VOCAB', short: 'VCB', title: 'Camp 2nd Vocabulary' }
    ]
  },
  {
    key: 'step3',
    label: '3RD STEP',
    color: 'var(--grade-a)',
    classes: [
      { code: 'CAMP-3GRMMR', short: 'GRM', title: 'Camp 3rd Grammar' },
      { code: 'CAMP-3PRONC', short: 'PRN', title: 'Camp 3rd Pronunciation' },
      { code: 'CAMP-3SPEAK', short: 'SPK', title: 'Camp 3rd Speaking' },
      { code: 'CAMP-3STORY', short: 'STR', title: 'Camp 3rd Storytelling' },
      { code: 'CAMP-3VOCAB', short: 'VCB', title: 'Camp 3rd Vocabulary' }
    ]
  }
];

const TOP_PROGRAM_GROUPS = [
  {
    key: 'evnikom',
    label: 'EVNIKOM',
    color: 'var(--grade-e)',
    classes: [
      { code: 'EVNK-VOCAB', short: 'EVN', title: 'Evnikom Vocabulary' }
    ]
  },
  {
    key: 'sheraton',
    label: 'SHERATON',
    color: 'var(--grade-c)',
    classes: [
      { code: 'SHRT-VOCAB', short: 'SHR', title: 'Sheraton Vocabulary' }
    ]
  },
  {
    key: 'tamata',
    label: 'TAMATA',
    color: 'var(--grade-a)',
    classes: [
      { code: 'TPTC-VOCAB', short: 'TMT', title: 'Tamata Vocabulary' }
    ]
  }
];

const RELIGION_OPTIONS = ['Islam', 'Christian', 'Catholic', 'Hindu', 'Buddhist', 'Confucian'];
const EDUCATION_OPTIONS = [
  { value: 'kindergarten', label: 'Kindergarten' },
  { value: 'elementary', label: 'Elementary School' },
  { value: 'junior_high', label: 'Junior High School' },
  { value: 'senior_high', label: 'Senior High School' },
  { value: 'diploma', label: 'Diploma Degree' },
  { value: 'bachelor', label: "Bachelor's Degree" },
  { value: 'master', label: "Master's Degree" },
  { value: 'doctorate', label: 'Doctorate Degree' }
];
function _formatEducationLabel(edu) {
  const raw = String(edu || '').trim();
  if (!raw || raw === '—') return '—';
  const lower = raw.toLowerCase();
  const match = EDUCATION_OPTIONS.find(o => o.value === lower || o.label.toLowerCase() === lower);
  if (match) return match.label;
  if (lower === 'sd' || lower === 'mi') return 'Elementary School';
  if (lower === 'smp' || lower === 'mts') return 'Junior High School';
  if (lower === 'sma' || lower === 'smk' || lower === 'ma' || lower === 'high school') return 'Senior High School';
  if (lower.startsWith('d1') || lower.startsWith('d2') || lower.startsWith('d3') || lower.includes('diploma')) return 'Diploma Degree';
  if (lower === 's1' || lower === 'd4' || lower.includes('bachelor')) return "Bachelor's Degree";
  if (lower === 's2' || lower.includes('master')) return "Master's Degree";
  if (lower === 's3' || lower === 'phd' || lower.includes('doctorate')) return 'Doctorate Degree';
  return raw;
}
const STATUS_OPTIONS = [
  { value: 'TEACHING', label: 'TEACHING', color: 'var(--admin-text-main, #f8fafc)' },
  { value: 'NON_TEACHING', label: 'NON-TEACHING', color: 'var(--admin-text-main, #f8fafc)' },
  { value: 'INACTIVE', label: 'INACTIVE', color: 'var(--admin-text-muted, #94a3b8)' }
];

const _normName = (n) => String(n || '').replace(/^(Mr\.|Miss|Mrs\.|Ms\.)\s+/i, '').trim().toLowerCase();
const _stripHonorific = (n) => String(n || '').replace(/^(Mr\.|Miss|Mrs\.|Ms\.)\s+/i, '').trim();
const _formatTutorNickname = (nick, fullName, gender) => {
  const clean = _stripHonorific(nick || fullName);
  if (!clean) return '—';
  const prefix = String(gender || '').toLowerCase() === 'female' ? 'Miss' : 'Mr.';
  return `${prefix} ${clean}`;
};
const _wrapTwoWordsPerLine = (text) => {
  const raw = String(text ?? '').trim();
  if (!raw || raw === '—') return esc(raw || '—');
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length <= 2) return esc(raw);
  const lines = [];
  for (let i = 0; i < words.length; i += 2) {
    lines.push(esc(words.slice(i, i + 2).join(' ')));
  }
  return lines.join('<br>');
};

function _parseAddressParts(addr) {
  const parts = String(addr || '').split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length >= 4) {
    return { village: parts[0], district: parts[1], regency: parts[2], province: parts.slice(3).join(', ') };
  }
  if (parts.length === 3) {
    return { village: '', district: parts[0], regency: parts[1], province: parts[2] };
  }
  if (parts.length === 2) {
    return { village: '', district: '', regency: parts[0], province: parts[1] };
  }
  return { village: '', district: '', regency: parts[0] || '', province: '' };
}

function _formatAddressFromParts(t) {
  return [t.village, t.district, t.regency, t.province].map(s => String(s || '').trim()).filter(Boolean).join(', ');
}

function _formatDobShort(iso) {
  if (!iso) return '—';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return esc(iso);
  return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
}

function _genTutorCode(fullName) {
  const clean = _normName(fullName).toUpperCase().replace(/[^A-Z]/g, '');
  return `T-${(clean.slice(0, 3) || 'TUT')}`;
}

async function _loadTutorBoardState() {
  const sb = await getSupabase();
  const [tpRes, ssRes] = await Promise.all([
    sb.from('tutor_profiles').select('id, full_name, phone, institution_id, is_active, gender, birth_date, address, specialty, photo_url'),
    sb.from('site_settings').select('key, value').in('key', ['deck_faculty_registry', 'deck_class_tutor_map'])
  ]);
  if (tpRes.error) throw tpRes.error;
  if (ssRes.error) throw ssRes.error;

  const tpRows = tpRes.data || [];
  let registry = { CEC: [], TOP: [] };
  let classMap = {};
  (ssRes.data || []).forEach(r => {
    try {
      const parsed = typeof r.value === 'string' ? JSON.parse(r.value) : r.value;
      if (r.key === 'deck_faculty_registry' && parsed) registry = { CEC: parsed.CEC || [], TOP: parsed.TOP || [] };
      if (r.key === 'deck_class_tutor_map' && parsed) classMap = parsed;
    } catch (_) {}
  });

  const tpByNorm = new Map();
  tpRows.forEach(tp => tpByNorm.set(_normName(tp.full_name), tp));

  const hydrateList = (inst) => {
    const list = Array.isArray(registry[inst]) ? registry[inst] : [];
    return list.map(item => {
      const tp = tpByNorm.get(_normName(item.full_name)) || tpRows.find(x => x.id === item.tp_id) || null;
      const addrParts = _parseAddressParts(item.address || tp?.address || '');
      const status = item.teaching_status
        || (tp && tp.is_active === false ? 'INACTIVE'
          : ((Array.isArray(item.assigned_classes) && item.assigned_classes.length > 0) ? 'TEACHING' : 'TEACHING'));
      const photo = (tp?.photo_url || item.avatar_url || '').trim();
      const normKey = _normName(item.full_name || tp?.full_name || '');
      const eduSeed = TUTOR_EDUCATION_DEFAULTS[normKey] || null;
      return {
        ...item,
        tp_id: tp?.id || item.tp_id || null,
        full_name: item.full_name || tp?.full_name || 'Tutor',
        code: item.code || _genTutorCode(item.full_name),
        gender: String(item.gender || tp?.gender || 'male').toLowerCase() === 'female' ? 'female' : 'male',
        religion: item.religion || 'Islam',
        birth_place: item.birth_place || '',
        birth_date: item.birth_date || tp?.birth_date || '',
        education: item.education || eduSeed?.education || '',
        education_institution: String(item.education_institution || eduSeed?.education_institution || '').replace(/\s*\([A-Z0-9/]+\)/g, '').trim(),
        major: item.major || eduSeed?.major || '',
        village: item.village ?? addrParts.village,
        district: item.district ?? addrParts.district,
        regency: item.regency ?? addrParts.regency,
        province: item.province ?? addrParts.province,
        teaching_status: status,
        assigned_classes: Array.isArray(item.assigned_classes) ? [...item.assigned_classes] : [],
        avatar_url: photo,
        photo_url: photo
      };
    });
  };

  return { sb, tpRows, registry: { CEC: hydrateList('CEC'), TOP: hydrateList('TOP') }, classMap };
}

async function _persistTutorBoardState(state) {
  const { sb, registry, classMap } = state;
  const cleanRegistry = {
    CEC: registry.CEC.map(t => ({ ...t, address: _formatAddressFromParts(t) || t.address || '' })),
    TOP: registry.TOP.map(t => ({ ...t, address: _formatAddressFromParts(t) || t.address || '' }))
  };
  const { error } = await sb.from('site_settings').upsert([
    { key: 'deck_faculty_registry', value: JSON.stringify(cleanRegistry) },
    { key: 'deck_class_tutor_map', value: JSON.stringify(classMap) }
  ], { onConflict: 'key' });
  if (error) throw error;
  clearAdminCache();
  notifySsotSync('tutor', { source: 'board-tutors' });
}

async function _syncTutorProfileRow(sb, tutor) {
  if (!tutor?.tp_id) return;
  const payload = {
    full_name: tutor.full_name,
    gender: tutor.gender,
    birth_date: tutor.birth_date || null,
    address: _formatAddressFromParts(tutor) || tutor.address || null,
    is_active: tutor.teaching_status !== 'INACTIVE',
    photo_url: tutor.photo_url || null
  };
  const { error } = await sb.from('tutor_profiles').update(payload).eq('id', tutor.tp_id);
  if (error) throw error;
}

function _openTutorPhotoModal(state, inst, tutorId, onUpdated) {
  const list = state.registry[inst] || [];
  const tutor = list.find(t => t.id === tutorId);
  if (!tutor) return;

  const existing = document.getElementById('tutor-photo-zoom-modal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'tutor-photo-zoom-modal';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,0.82);backdrop-filter: none;display:flex;align-items:center;justify-content:center;padding:10px;';

  let isReplaceMode = false;
  let pendingSource = null;
  let activeCropper = null;
  let isSaving = false;

  const destroyCropper = () => {
    if (activeCropper && typeof activeCropper.destroy === 'function') activeCropper.destroy();
    activeCropper = null;
  };

  const render = () => {
    destroyCropper();
    const curPhoto = tutor.photo_url || tutor.avatar_url || '';
    const displaySrc = curPhoto ? getBustedAvatarUrl(curPhoto, tutor.full_name, tutor.gender) : generateAvatarDataUri(tutor.full_name, tutor.gender);
    const objPos = curPhoto ? getAvatarObjectPosition(curPhoto, '50% 0%') : '50% 0%';

    overlay.innerHTML = `
      <div style="width:100%;max-width:440px;background:var(--admin-bg-card, #111111);border:1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45);border-radius:10px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.7);display:flex;flex-direction:column;">
        <div style="height:50px;padding:0 10px;background:var(--admin-header-bg, #111111);border-bottom:1px solid rgba(148,163,184,0.18);display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <span style="font-size:12px;font-weight:var(--fw-strong);padding:2px 8px;border-radius:10px;background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.15);color:var(--quad-c);flex-shrink:0;">${esc(tutor.code)}</span>
            <span style="font-size:14px;font-weight:var(--fw-strong);color:#f8fafc;white-space:nowrap;overflow:hidden;">${esc(tutor.full_name)}</span>
          </div>
          <button type="button" id="tpzm-close" style="width:30px;height:30px;border-radius:10px;border:none;background:var(--dark-chrome, #222222);color:#94a3b8;font-size:16px;font-weight:var(--fw-strong);cursor:pointer;">&times;</button>
        </div>

        <div style="padding:10px;display:flex;flex-direction:column;gap:10px;align-items:center;">
          ${!isReplaceMode ? `
            <div style="width:240px;height:320px;border-radius:10px;overflow:hidden;border:2px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.4);background:#020617;">
              <img id="tpzm-preview-img" src="${esc(displaySrc)}" referrerpolicy="no-referrer" alt="${esc(tutor.full_name)}" style="width:100%;height:100%;object-fit:cover;object-position:${objPos};display:block;" />
            </div>
            <div style="font-size:12px;color:#94a3b8;text-align:center;">
              Synced to <strong style="color:var(--quad-c);">Google Drive (Tutor Photos)</strong> &amp; <strong style="color:var(--quad-c);">${esc(inst)}</strong>
            </div>
          ` : `
            <div id="tpzm-crop-stage" style="width:240px;height:320px;border-radius:10px;overflow:hidden;border:2px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.55);background:#020617;position:relative;"></div>
            <div style="width:100%;display:flex;align-items:center;gap:10px;padding:0 10px;">
              <span style="font-size:12px;font-weight:var(--fw-strong);color:#94a3b8;">Zoom</span>
              <input id="tpzm-zoom-slider" type="range" min="1" max="3" step="0.02" value="1" style="flex:1;accent-color:var(--quad-c);" />
              <span id="tpzm-zoom-val" style="font-size:12px;font-weight:var(--fw-strong);color:var(--quad-c);min-width:40px;text-align:right;">100%</span>
              <button type="button" id="tpzm-crop-reset" style="height:30px;padding:0 10px;border-radius:10px;border:none;background:var(--dark-chrome, #222222);color:#cbd5e1;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">Reset</button>
            </div>
          `}
        </div>

        <div style="height:60px;padding:0 10px;background:var(--admin-header-bg, #111111);border-top:1px solid rgba(148,163,184,0.18);display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <input type="file" id="tpzm-file-input" accept="image/*" style="display:none;" />
          ${!isReplaceMode ? `
            <button type="button" id="tpzm-btn-choose" style="height:40px;padding:0 10px;border-radius:10px;border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.5);background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.14);color:var(--quad-c);font-size:12px;font-weight:var(--fw-strong);cursor:pointer;flex:1;">Replace / Upload Photo</button>
            <button type="button" id="tpzm-btn-done" style="height:40px;padding:0 10px;border-radius:10px;border:none;background:var(--dark-chrome, #222222);color:#cbd5e1;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">Close</button>
          ` : `
            <button type="button" id="tpzm-btn-cancel" style="height:40px;padding:0 10px;border-radius:10px;border:none;background:var(--dark-chrome, #222222);color:#cbd5e1;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">Back</button>
            <button type="button" id="tpzm-btn-save" ${isSaving ? 'disabled' : ''} style="height:40px;padding:0 10px;border-radius:10px;border:none;background:var(--quad-c);color:#ffffff;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;flex:1;">${isSaving ? 'Uploading to Drive…' : 'Save & Upload Photo'}</button>
          `}
        </div>
      </div>
    `;

    const closeModal = () => {
      destroyCropper();
      overlay.remove();
    };
    overlay.querySelector('#tpzm-close')?.addEventListener('click', closeModal);
    overlay.querySelector('#tpzm-btn-done')?.addEventListener('click', closeModal);
    overlay.onclick = (e) => { if (e.target === overlay && !isSaving) closeModal(); };

    const previewImg = overlay.querySelector('#tpzm-preview-img');
    if (previewImg && curPhoto) hydrateAvatarFaceFocus(previewImg);

    const fileInp = overlay.querySelector('#tpzm-file-input');
    overlay.querySelector('#tpzm-btn-choose')?.addEventListener('click', () => fileInp?.click());
    fileInp?.addEventListener('change', () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        pendingSource = reader.result;
        isReplaceMode = true;
        render();
      };
      reader.readAsDataURL(f);
    });

    if (isReplaceMode && pendingSource) {
      const stageEl = overlay.querySelector('#tpzm-crop-stage');
      if (stageEl) {
        mountPhotoCropper(stageEl, pendingSource, {
          sliderEl: overlay.querySelector('#tpzm-zoom-slider'),
          zoomLabelEl: overlay.querySelector('#tpzm-zoom-val'),
          resetBtnEl: overlay.querySelector('#tpzm-crop-reset')
        }).then(c => { activeCropper = c; }).catch(err => showToast('Cropper error: ' + err.message, 'error'));
      }
    }

    overlay.querySelector('#tpzm-btn-cancel')?.addEventListener('click', () => {
      if (isSaving) return;
      isReplaceMode = false;
      pendingSource = null;
      render();
    });

    overlay.querySelector('#tpzm-btn-save')?.addEventListener('click', async () => {
      if (!pendingSource || isSaving) return;
      isSaving = true;
      const cropped = activeCropper ? activeCropper.exportCroppedDataUrl(900, 1200) : pendingSource;
      render();
      try {
        const newUrl = await uploadTutorAvatar(cropped, { institution: inst, fullName: tutor.full_name });
        tutor.photo_url = newUrl;
        tutor.avatar_url = newUrl;
        // Keep shared Mr. Topan photo synced across CEC and TOP
        const norm = _normName(tutor.full_name);
        ['CEC', 'TOP'].forEach(k => {
          (state.registry[k] || []).forEach(other => {
            if (_normName(other.full_name) === norm) {
              other.photo_url = newUrl;
              other.avatar_url = newUrl;
            }
          });
        });
        await Promise.all([
          _syncTutorProfileRow(state.sb, tutor),
          _persistTutorBoardState(state)
        ]);
        showToast(`Tutor photo for ${tutor.full_name} uploaded & synced.`, 'success');
        isReplaceMode = false;
        pendingSource = null;
        if (typeof onUpdated === 'function') onUpdated();
      } catch (err) {
        showToast('Upload failed: ' + (err?.message || err), 'error');
      } finally {
        isSaving = false;
        render();
      }
    });
  };

  document.body.appendChild(overlay);
  render();
}

export async function renderBoardTutorsView(area, ctx) {
  const inst = ctx.activeTab === 'TOP' ? 'TOP' : 'CEC';
  const stepGroups = inst === 'CEC' ? CEC_STEP_GROUPS : TOP_PROGRAM_GROUPS;
  const totalClassCols = stepGroups.reduce((sum, g) => sum + g.classes.length, 0);

  if (!window._boardTutorState || ctx.forceReload) {
    window._boardTutorState = await _loadTutorBoardState();
  }
  const state = window._boardTutorState;
  const allTutors = state.registry[inst] || [];
  const filterStatus = window._boardTutorFilter || 'ALL';
  const isEditMode = Boolean(ctx.isEditMode);

  const filteredTutors = allTutors
    .filter(t => {
      if (filterStatus === 'ALL') return true;
      return (t.teaching_status || 'TEACHING') === filterStatus;
    })
    .sort((a, b) => _normName(a.full_name).localeCompare(_normName(b.full_name), undefined, { sensitivity: 'base' }));

  const refreshView = () => renderBoardTutorsView(area, { ...ctx, forceReload: false, isEditMode: document.body.classList.contains('global-edit-mode-on') || window._boardEditMode });

  window._setBoardTutorFilter = (f) => {
    window._boardTutorFilter = f;
    refreshView();
  };

  window._openBoardTutorPhoto = (tutorId) => {
    _openTutorPhotoModal(state, inst, tutorId, refreshView);
  };

  window._addBoardTutor = async () => {
    const newId = `tutor-${inst.toLowerCase()}-${Date.now()}`;
    const nextIdx = (state.registry[inst]?.length || 0) + 1;
    const newTutor = {
      id: newId,
      tp_id: null,
      code: `T-N${nextIdx}`,
      full_name: `New Tutor ${nextIdx}`,
      nickname: `Tutor ${nextIdx}`,
      gender: 'male',
      religion: 'Islam',
      birth_place: '',
      birth_date: '',
      education: '',
      education_institution: '',
      major: '',
      village: '',
      district: '',
      regency: '',
      province: '',
      teaching_status: 'TEACHING',
      assigned_classes: [],
      avatar_url: '',
      photo_url: ''
    };
    try {
      const { data: instRows } = await state.sb.from('institutions').select('id, name');
      const instRow = (instRows || []).find(i => String(i.name || '').toUpperCase() === inst);
      const { data: inserted, error } = await state.sb.from('tutor_profiles').insert({
        full_name: newTutor.full_name,
        gender: newTutor.gender,
        institution_id: instRow?.id || null,
        is_active: true
      }).select('id').single();
      if (!error && inserted?.id) newTutor.tp_id = inserted.id;
      state.registry[inst].push(newTutor);
      await _persistTutorBoardState(state);
      showToast('Tutor added.', 'success');
      refreshView();
    } catch (err) {
      showToast('Failed to add tutor: ' + (err?.message || err), 'error');
    }
  };

  window._onBoardTutorAddressPick = async (tutorId, picked) => {
    const tutor = (state.registry[inst] || []).find(t => t.id === tutorId);
    if (!tutor || !picked) return;
    tutor.village = picked.village || '';
    tutor.district = picked.district || '';
    tutor.regency = picked.regency || '';
    tutor.province = picked.province || '';
    tutor.address = _formatAddressFromParts(tutor);
    try {
      await Promise.all([
        _syncTutorProfileRow(state.sb, tutor),
        _persistTutorBoardState(state)
      ]);
      showToast(`Address updated for ${tutor.full_name}`, 'success');
      refreshView();
    } catch (err) {
      showToast('Save error: ' + (err?.message || err), 'error');
    }
  };

  window._onBoardTutorEducationPick = async (tutorId, picked) => {
    const tutor = (state.registry[inst] || []).find(t => t.id === tutorId);
    if (!tutor || !picked) return;
    tutor.education = picked.degree || '';
    tutor.education_institution = picked.institution || '';
    try {
      await _persistTutorBoardState(state);
      showToast(`Education updated for ${tutor.full_name}`, 'success');
      refreshView();
    } catch (err) {
      showToast('Save error: ' + (err?.message || err), 'error');
    }
  };

  window._onBoardTutorMajorPick = async (tutorId, majorVal) => {
    const tutor = (state.registry[inst] || []).find(t => t.id === tutorId);
    if (!tutor) return;
    tutor.major = majorVal || '';
    try {
      await _persistTutorBoardState(state);
      showToast(`Major updated for ${tutor.full_name}`, 'success');
      refreshView();
    } catch (err) {
      showToast('Save error: ' + (err?.message || err), 'error');
    }
  };

  window._onBoardTutorFieldChange = async (tutorId, field, value) => {
    const tutor = (state.registry[inst] || []).find(t => t.id === tutorId);
    if (!tutor) return;
    tutor[field] = value;
    if (field === 'teaching_status' && value !== 'TEACHING') {
      (tutor.assigned_classes || []).forEach(c => {
        if (state.classMap[c] === tutor.id) delete state.classMap[c];
      });
      tutor.assigned_classes = [];
    }
    try {
      await Promise.all([
        _syncTutorProfileRow(state.sb, tutor),
        _persistTutorBoardState(state)
      ]);
      if (field === 'birth_date' || field === 'teaching_status') refreshView();
    } catch (err) {
      showToast('Save error: ' + (err?.message || err), 'error');
    }
  };

  window._toggleBoardTutorClass = async (tutorId, classCode) => {
    const tutor = (state.registry[inst] || []).find(t => t.id === tutorId);
    if (!tutor) return;
    if (tutor.teaching_status !== 'TEACHING') {
      showToast('Set tutor status to TEACHING before assigning classes.', 'warning');
      return;
    }
    const list = Array.isArray(tutor.assigned_classes) ? tutor.assigned_classes : [];
    const idx = list.indexOf(classCode);
    if (idx >= 0) {
      list.splice(idx, 1);
      if (state.classMap[classCode] === tutor.id) delete state.classMap[classCode];
    } else {
      list.push(classCode);
      state.classMap[classCode] = tutor.id;
      (state.registry[inst] || []).forEach(other => {
        if (other.id !== tutor.id && Array.isArray(other.assigned_classes)) {
          other.assigned_classes = other.assigned_classes.filter(c => c !== classCode);
        }
      });
    }
    tutor.assigned_classes = list;
    try {
      await _persistTutorBoardState(state);
      refreshView();
    } catch (err) {
      showToast('Assignment save error: ' + (err?.message || err), 'error');
    }
  };

  // Bottom Infobar (40px Sub Panel)
  if (typeof window.setBottomInfobar === 'function') {
    const cntTeach = allTutors.filter(t => (t.teaching_status || 'TEACHING') === 'TEACHING').length;
    const cntNon = allTutors.filter(t => t.teaching_status === 'NON_TEACHING').length;
    const cntInact = allTutors.filter(t => t.teaching_status === 'INACTIVE').length;
    const leftHtml = `
      <div style="display:inline-flex;align-items:center;gap:6px;font-size:12px;">
        <span style="color:#64748b;font-weight:var(--fw-strong);text-transform:uppercase;margin-right:2px;">Filter:</span>
        <button type="button" onclick="window._setBoardTutorFilter('ALL')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${filterStatus === 'ALL' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">ALL (${allTutors.length})</button>
        <button type="button" onclick="window._setBoardTutorFilter('TEACHING')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${filterStatus === 'TEACHING' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">TEACHING (${cntTeach})</button>
        <button type="button" onclick="window._setBoardTutorFilter('NON_TEACHING')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${filterStatus === 'NON_TEACHING' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">NON-TEACHING (${cntNon})</button>
        <button type="button" onclick="window._setBoardTutorFilter('INACTIVE')" style="height:30px !important;line-height:30px !important;padding:0 10px;border-radius:10px;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;${filterStatus === 'INACTIVE' ? 'background:var(--admin-text-main,#f8fafc);color:var(--hdr-dark,#111111);border:1px solid transparent;' : 'background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.14);'}">INACTIVE (${cntInact})</button>
      </div>
    `;
    const centerHtml = `
      <div style="display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:var(--fw-strong);">
        <span style="color:var(--admin-text-main,#f8fafc);">${esc(inst)} Tutors: <strong style="color:var(--quad-c);">${filteredTutors.length}</strong></span>
        <span style="color:#475569;">·</span>
        <span style="color:var(--admin-text-main,#f8fafc);">Teaching: <strong style="color:var(--quad-c);">${cntTeach}</strong></span>
      </div>
    `;
    const editBtnStyle = isEditMode
      ? 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--quad-c);border:1px solid var(--quad-c);color:#060b18;'
      : 'height:30px !important;min-height:30px !important;max-height:30px !important;line-height:30px !important;padding:0 10px !important;font-size:12px !important;font-weight:var(--fw-strong);border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:transparent;border:1px solid rgba(255,255,255,0.2);color:#cbd5e1;';
    const rightHtml = `
      <div style="display:inline-flex;align-items:center;gap:10px;font-size:12px;color:#94a3b8;font-weight:var(--fw-strong);white-space:nowrap;">
        ${isEditMode ? `<button type="button" onclick="window._addBoardTutor()" style="height:30px !important;padding:0 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.25);background:rgba(255,255,255,0.08);color:var(--admin-text-main,#f8fafc);font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">+ Add Tutor</button>` : ''}
        <button type="button" id="btn-toggle-board-edit-mode" onclick="window.toggleBoardEditMode()" style="${editBtnStyle}">${isEditMode ? `${getSvgIcon('check', 14)} Done Editing` : `${getSvgIcon('edit', 14)} Edit Mode`}</button>
      </div>
    `;
    window.setBottomInfobar(leftHtml, rightHtml, centerHtml);
  }

  const inpStyle = 'width:100%;height:20px;line-height:20px;padding:0;font-size:12px;font-weight:400;background:transparent;color:var(--admin-text-main,#0f172a);border:none;border-radius:0;box-sizing:border-box;outline:none;min-width:0;';

  const rowsHtml = filteredTutors.length === 0
    ? `<tr><td colspan="${16 + totalClassCols}" style="text-align:center;padding:20px;color:#94a3b8;">No tutors match the selected filter.</td></tr>`
    : filteredTutors.map((t, idx) => {
      const rowBg = idx % 2 === 1 ? 'var(--admin-row-zebra, rgba(255,255,255,0.015))' : 'transparent';
      const photoSrc = t.photo_url || t.avatar_url || '';
      const fallbackUri = generateAvatarDataUri(t.full_name, t.gender);
      const objPos = photoSrc ? getAvatarObjectPosition(photoSrc, '50% 0%') : '50% 0%';
      const ageVal = calcAge(t.birth_date);
      const ageStr = ageVal !== null ? `${ageVal}` : '—';
      const stOpt = STATUS_OPTIONS.find(o => o.value === t.teaching_status) || STATUS_OPTIONS[0];
      const assigned = new Set(t.assigned_classes || []);

      const classCellsHtml = stepGroups.map((grp, gIdx) =>
        grp.classes.map((c, cIdx) => {
          const isLastInGrp = cIdx === grp.classes.length - 1;
          const borderR = isLastInGrp ? '' : 'border-right:1px solid rgba(0,0,0,0.06);';
          const clsR = isLastInGrp ? ' class="board-group-divider"' : '';
          const active = assigned.has(c.code);
          const content = isEditMode
            ? `<button type="button" onclick="window._toggleBoardTutorClass('${esc(t.id)}','${esc(c.code)}')" title="${esc(c.title)}" style="width:20px;height:20px;padding:0;border-radius:10px;border:1px solid ${active ? grp.color : 'rgba(100,116,139,0.35)'};background:${active ? 'rgba(0,0,0,0.06)' : 'transparent'};color:${active ? grp.color : '#64748b'};font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">${active ? '✓' : '—'}</button>`
            : `<span title="${esc(c.title)}" style="font-weight:var(--fw-strong);color:${active ? grp.color : '#94a3b8'};">${active ? '✓' : '—'}</span>`;
          return `<td${clsR} style="text-align:center;padding:0 3px;${borderR}white-space:nowrap;">${content}</td>`;
        }).join('')
      ).join('');

      const curProv = t.province || '';
      const curCity = t.regency || '';
      const curDist = t.district || '';
      const curVil = t.village || '';
      const unifiedAddrText = [
        curVil ? formatVillageName(curVil) : '',
        curDist ? formatDistrictName(curDist) : '',
        curCity ? formatCityDistrict(curCity) : '',
        curProv ? formatProvinceName(curProv) : ''
      ].filter(Boolean).join(', ');

      return `
        <tr style="height:var(--tutor-row-h, 40px);min-height:40px;max-height:200px;border-bottom:1px solid rgba(255,255,255,0.05);background:${rowBg};">
          <td class="board-tutor-pic-col" style="width:var(--tutor-pic-col-w, 44px) !important;min-width:var(--tutor-pic-col-w, 44px) !important;max-width:var(--tutor-pic-col-w, 44px) !important;text-align:center;padding:5px 8px;border-right:1px solid rgba(255,255,255,0.05);white-space:nowrap;vertical-align:middle;box-sizing:border-box;">
            <img class="board-tutor-pic" src="${esc(photoSrc || fallbackUri)}" referrerpolicy="no-referrer" alt="${esc(t.full_name)}" onclick="window._openBoardTutorPhoto('${esc(t.id)}')" title="Click to view or replace photo" style="width:var(--tutor-pic-w, 23px) !important;height:var(--tutor-pic-h, 30px) !important;max-width:none !important;aspect-ratio:3/4;border-radius:10px;object-fit:cover;object-position:${objPos};border:1px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.45);cursor:pointer;display:block;margin:0 auto;" />
          </td>
          <td class="tutor-wrap-cell" style="text-align:left;color:var(--admin-text-main,#f8fafc);border-right:1px solid rgba(0,0,0,0.06);">
            ${isEditMode ? `<input type="text" size="1" value="${esc(_stripHonorific(t.full_name))}" onchange="window._onBoardTutorFieldChange('${esc(t.id)}','full_name',this.value)" style="${inpStyle}text-align:left;" />` : esc(_stripHonorific(t.full_name))}
          </td>
          <td class="tutor-wrap-cell board-group-divider" style="text-align:left;color:#cbd5e1;">
            ${isEditMode ? `<input type="text" size="1" value="${esc(_formatTutorNickname(t.nickname, t.full_name, t.gender))}" onchange="window._onBoardTutorFieldChange('${esc(t.id)}','nickname',this.value)" style="${inpStyle}text-align:left;" />` : esc(_formatTutorNickname(t.nickname, t.full_name, t.gender))}
          </td>

          <td class="tutor-nowrap-cell" style="text-align:center;padding:0 4px;border-right:1px solid rgba(0,0,0,0.06);">
            ${isEditMode ? `
              <select onchange="window._onBoardTutorFieldChange('${esc(t.id)}','gender',this.value)" style="${inpStyle}text-align:center;text-align-last:center;">
                <option value="male" ${t.gender === 'male' ? 'selected' : ''} style="background:var(--hdr-dark);">M</option>
                <option value="female" ${t.gender === 'female' ? 'selected' : ''} style="background:var(--hdr-dark);">F</option>
              </select>
            ` : (t.gender === 'female' ? 'F' : 'M')}
          </td>
          <td class="tutor-wrap-cell" style="text-align:left;border-right:1px solid rgba(0,0,0,0.06);">
            ${isEditMode ? `<input type="text" size="1" value="${esc(t.birth_place)}" onchange="window._onBoardTutorFieldChange('${esc(t.id)}','birth_place',this.value)" style="${inpStyle}text-align:left;" />` : _wrapTwoWordsPerLine(t.birth_place || '—')}
          </td>
          <td class="tutor-nowrap-cell" style="text-align:center;padding:0 4px;font-variant-numeric:tabular-nums;border-right:1px solid rgba(0,0,0,0.06);">
            ${isEditMode ? `<input type="date" value="${esc(t.birth_date || '')}" onchange="window._onBoardTutorFieldChange('${esc(t.id)}','birth_date',this.value)" style="${inpStyle}text-align:center;" />` : _formatDobShort(t.birth_date)}
          </td>
          <td class="tutor-nowrap-cell" style="text-align:right;padding:0 6px;font-variant-numeric:tabular-nums;border-right:1px solid rgba(0,0,0,0.06);">${ageStr}</td>
          <td class="tutor-nowrap-cell" style="text-align:center;padding:0 4px;border-right:1px solid rgba(0,0,0,0.06);">
            ${isEditMode ? `
              <select onchange="window._onBoardTutorFieldChange('${esc(t.id)}','religion',this.value)" style="${inpStyle}">
                ${RELIGION_OPTIONS.map(r => `<option value="${r}" ${t.religion === r ? 'selected' : ''} style="background:var(--hdr-dark);">${r}</option>`).join('')}
              </select>
            ` : esc(t.religion)}
          </td>
          <td class="tutor-wrap-cell" style="text-align:left;border-right:1px solid rgba(0,0,0,0.06);">
            ${isEditMode ? `
              <input type="text" size="1" class="board-tutor-edu-search" data-tutor-id="${esc(t.id)}" value="${esc(t.education_institution || (t.education ? _formatEducationLabel(t.education) : ''))}" placeholder="Type UNRAM, UNDIKMA, UT, SMA…" autocomplete="off" style="${inpStyle}text-align:left;" />
            ` : (t.education_institution
              ? `<span title="${esc(t.education)}">${_wrapTwoWordsPerLine(t.education_institution)}</span>`
              : _wrapTwoWordsPerLine(_formatEducationLabel(t.education)))}
          </td>
          <td class="tutor-wrap-cell board-group-divider" style="text-align:left;">
            ${isEditMode ? `
              <input type="text" size="1" class="board-tutor-major-search" data-tutor-id="${esc(t.id)}" data-edu-inst="${esc(t.education_institution || '')}" value="${esc(t.major || '')}" placeholder="Type major…" autocomplete="off" style="${inpStyle}text-align:left;" />
            ` : _wrapTwoWordsPerLine(t.major || '—')}
          </td>

          ${isEditMode ? `
            <td colspan="4" class="board-group-divider" style="text-align:left;padding:0 6px;">
              <input type="text" size="1" class="board-tutor-addr-search" data-tutor-id="${esc(t.id)}" value="${esc(unifiedAddrText)}" placeholder="Type village, district, regency, or province…" autocomplete="off" style="${inpStyle}text-align:left;" />
            </td>
          ` : `
            <td class="tutor-wrap-cell" style="text-align:left;border-right:1px solid rgba(0,0,0,0.06);">${_wrapTwoWordsPerLine(curVil ? formatVillageName(curVil) : '—')}</td>
            <td class="tutor-wrap-cell" style="text-align:left;border-right:1px solid rgba(0,0,0,0.06);">${_wrapTwoWordsPerLine(curDist ? formatDistrictName(curDist) : '—')}</td>
            <td class="tutor-wrap-cell" style="text-align:left;border-right:1px solid rgba(0,0,0,0.06);">${_wrapTwoWordsPerLine(curCity ? formatCityDistrict(curCity) : '—')}</td>
            <td class="tutor-wrap-cell board-group-divider" style="text-align:left;">${_wrapTwoWordsPerLine(curProv ? formatProvinceName(curProv) : '—')}</td>
          `}

          ${classCellsHtml}

          <td class="tutor-nowrap-cell" style="text-align:center;padding:0 4px;color:var(--admin-text-main,#f8fafc);border-right:1px solid rgba(0,0,0,0.06);">
            ${isEditMode ? `<input type="text" size="1" value="${esc(t.code)}" onchange="window._onBoardTutorFieldChange('${esc(t.id)}','code',this.value)" style="${inpStyle}text-align:center;" />` : esc(t.code)}
          </td>
          <td class="tutor-nowrap-cell" style="text-align:center;padding:0 6px;color:var(--admin-text-main,#f8fafc);">
            ${isEditMode ? `
              <select onchange="window._onBoardTutorFieldChange('${esc(t.id)}','teaching_status',this.value)" style="${inpStyle}text-align:center;text-align-last:center;color:var(--admin-text-main,#f8fafc);">
                ${STATUS_OPTIONS.map(o => `<option value="${o.value}" ${t.teaching_status === o.value ? 'selected' : ''} style="background:var(--hdr-dark);color:#f8fafc;">${o.label}</option>`).join('')}
              </select>
            ` : `<span style="color:${stOpt.color};">${stOpt.label}</span>`}
          </td>
        </tr>
      `;
    }).join('');

  area.innerHTML = `
    <div class="board-workspace-matrix" style="display:flex;flex-direction:column;height:100%;min-height:0;box-sizing:border-box;overflow:hidden;">
      <style>
        #board-tutors-table { width: 100% !important; min-width: 100% !important; max-width: 100% !important; table-layout: fixed !important; }
        #board-tutors-table th { overflow: hidden !important; text-overflow: clip !important; }
        #board-tutors-table td { overflow: hidden !important; text-overflow: clip !important; vertical-align: middle !important; }
        #board-tutors-table .board-tutor-pic-col { width: var(--tutor-pic-col-w, 44px) !important; min-width: var(--tutor-pic-col-w, 44px) !important; max-width: var(--tutor-pic-col-w, 44px) !important; box-sizing: border-box !important; }
        #board-tutors-table .board-tutor-pic { width: var(--tutor-pic-w, 23px) !important; height: var(--tutor-pic-h, 30px) !important; max-width: none !important; display: block !important; margin: 0 auto !important; }
        #board-tutors-table tbody td { font-weight: 400 !important; }
        #board-tutors-table tbody td.tutor-wrap-cell { white-space: normal !important; word-break: normal !important; overflow-wrap: break-word !important; line-height: 1.3 !important; padding: 6px 8px !important; }
        #board-tutors-table tbody td.tutor-nowrap-cell { white-space: nowrap !important; }
        #board-tutors-table thead tr:nth-child(2) th { font-size: 12px !important; font-weight: 400 !important; letter-spacing: 0.01em !important; white-space: nowrap !important; text-align: center !important; padding: 0 3px !important; border-bottom: 2px solid rgba(255,255,255,0.28) !important; }
      </style>
      <div class="table-wrap" style="flex:0 1 auto;min-height:0;max-height:100%;overflow-y:auto;overflow-x:hidden;margin:0 !important;background:var(--admin-bg-card, #111111);border:2px solid var(--admin-border-perimeter,rgba(255,255,255,0.28)) !important;border-radius:10px;">
        <table id="board-tutors-table" data-dynamic-row-matrix="true" class="datagrid-table has-super-headers super-wide-matrix" style="width:100% !important;min-width:100% !important;max-width:100% !important;table-layout:fixed !important;border-collapse:separate;border-spacing:0;font-size:12px;font-family:'Inter',sans-serif;">
          <colgroup>
            <col class="board-tutor-pic-col" style="width:var(--tutor-pic-col-w, 44px);" />
            <col style="width:104px;" />
            <col style="width:74px;" />
            <col style="width:32px;" />
            <col style="width:70px;" />
            <col style="width:66px;" />
            <col style="width:34px;" />
            <col style="width:46px;" />
            <col style="width:154px;" />
            <col style="width:110px;" />
            <col style="width:80px;" />
            <col style="width:76px;" />
            <col style="width:82px;" />
            <col style="width:92px;" />
            ${stepGroups.map(g => g.classes.map(() => `<col style="width:30px;" />`).join('')).join('')}
            <col style="width:52px;" />
            <col style="width:74px;" />
          </colgroup>
          <thead class="datagrid-thead has-super-headers" style="position:sticky;top:0;z-index:20;background:var(--admin-header-bg, #111111);color:#cccccc;">
            <tr class="datagrid-super-header-row" style="height:30px;line-height:30px;border-bottom:1px solid rgba(255,255,255,0.12);">
              <th colspan="3" class="super-hdr super-hdr-identity board-group-divider" style="background:var(--admin-header-bg,#0e1b2f) !important;color:var(--quad-c) !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">TUTOR IDENTITY</th>
              <th colspan="7" class="super-hdr board-group-divider" style="color:#cccccc !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">DEMOGRAPHIC</th>
              <th colspan="4" class="super-hdr board-group-divider" style="color:#cbd5e1 !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">RESIDENCE ADDRESS</th>
              ${stepGroups.map((g) => `
                <th colspan="${g.classes.length}" class="super-hdr board-group-divider" style="color:${g.color} !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">${g.label}</th>
              `).join('')}
              <th colspan="2" class="super-hdr" style="color:#a5b4fc !important;font-weight:var(--fw-strong);letter-spacing:0.04em;text-align:center;">CODE &amp; STATUS</th>
            </tr>
            <tr style="height:30px;line-height:30px;border-bottom:2px solid rgba(255,255,255,0.28);background:var(--admin-header-bg, #111111);color:#cccccc;">
              <th class="board-tutor-pic-col" style="text-align:center;padding:0 4px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">PIC</th>
              <th style="text-align:center;padding:0 6px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">FULL NAME</th>
              <th class="board-group-divider" style="text-align:center;padding:0 6px;white-space:nowrap;">NICKNAME</th>

              <th style="text-align:center;padding:0 4px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">M/F</th>
              <th style="text-align:center;padding:0 6px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;" title="Birthplace">BIRTHPLACE</th>
              <th style="text-align:center;padding:0 4px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">DOB</th>
              <th style="text-align:center;padding:0 4px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">AGE</th>
              <th style="text-align:center;padding:0 4px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">REL</th>
              <th style="text-align:center;padding:0 6px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">EDUCATION</th>
              <th class="board-group-divider" style="text-align:center;padding:0 6px;white-space:nowrap;">MAJOR</th>

              ${isEditMode ? `
                <th colspan="4" class="board-group-divider" style="text-align:center;padding:0 6px;white-space:nowrap;">ADDRESS SEARCH</th>
              ` : `
                <th style="text-align:center;padding:0 6px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;" title="Village">VLG</th>
                <th style="text-align:center;padding:0 6px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;" title="District">DST</th>
                <th style="text-align:center;padding:0 6px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;" title="Regency">RGC</th>
                <th class="board-group-divider" style="text-align:center;padding:0 6px;white-space:nowrap;" title="Province">PRV</th>
              `}

              ${stepGroups.map((g) => g.classes.map((c, cIdx) => {
                const isLastInGrp = cIdx === g.classes.length - 1;
                const clsR = isLastInGrp ? ' class="board-group-divider"' : '';
                const borderR = isLastInGrp ? '' : 'border-right:1px solid rgba(255,255,255,0.06);';
                return `<th${clsR} title="${esc(c.title)}" style="text-align:center;padding:0 3px;${borderR}white-space:nowrap;">${c.short}</th>`;
              }).join('')).join('')}

              <th style="text-align:center;padding:0 4px;border-right:1px solid rgba(255,255,255,0.06);white-space:nowrap;">CODE</th>
              <th style="text-align:center;padding:0 6px;white-space:nowrap;">STATUS</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;

  area.querySelectorAll('.board-tutor-pic').forEach(hydrateAvatarFaceFocus);

  // Dynamic row-height scaling invariant (min 40px, max 200px, ZERO bottom remainder) with proportional 3:4 photo scaling
  const matrixEl = area.querySelector('.board-workspace-matrix');
  const wrapEl = matrixEl?.querySelector('.table-wrap');
  const tableEl = area.querySelector('#board-tutors-table');
  const rowCount = Math.max(1, filteredTutors.length);
  const applyDynamicTutorRowHeight = () => {
    if (!matrixEl || !wrapEl || !tableEl) return;
    const theadH = tableEl.querySelector('thead')?.offsetHeight || 60;
    const tfootH = tableEl.querySelector('tfoot')?.offsetHeight || 0;
    const borderV = Math.max(0, wrapEl.offsetHeight - wrapEl.clientHeight);
    const availH = Math.max(0, matrixEl.clientHeight - theadH - tfootH - borderV);
    const exactRowH = availH / rowCount;
    const rowH = Math.max(40, Math.min(200, Math.floor(exactRowH)));
    const picH = Math.max(30, Math.min(190, rowH - 10));
    const picW = Math.round(picH * 0.75); // exact 3:4 portrait width
    const picColW = Math.max(44, picW + 16); // photo width + 8px left/right cell padding
    tableEl.style.setProperty('--tutor-row-h', `${rowH}px`);
    tableEl.style.setProperty('--tutor-pic-h', `${picH}px`);
    tableEl.style.setProperty('--tutor-pic-w', `${picW}px`);
    tableEl.style.setProperty('--tutor-pic-col-w', `${picColW}px`);
    // Sync colgroup widths proportionally to container so ALL 29 columns fit with ZERO horizontal scroll
    const cols = Array.from(tableEl.querySelectorAll('colgroup col'));
    if (cols.length > 0 && matrixEl.clientWidth > 0) {
      const targetTotalW = Math.max(960, matrixEl.clientWidth - 4);
      const stepCount = totalClassCols;
      const fixedRest = 32 + 66 + 34 + 46 + (stepCount * 30) + 52 + 74; // M/F, DOB, AGE, REL, Steps, CODE, STATUS
      const flexTotal = Math.max(360, targetTotalW - picColW - fixedRest);
      // Weights for 9 flexible text cols: FULL NAME, NICKNAME, BIRTH PLACE, EDUCATION, MAJOR, VILLAGE, DISTRICT, REGENCY, PROVINCE
      const weights = [104, 72, 68, 160, 114, 78, 76, 82, 92];
      const wSum = weights.reduce((a, b) => a + b, 0);
      const px = (w) => `${Math.floor((w / wSum) * flexTotal)}px`;
      let ci = 0;
      cols[ci++].style.width = `${picColW}px`;
      cols[ci++].style.width = px(weights[0]); // FULL NAME
      cols[ci++].style.width = px(weights[1]); // NICKNAME
      cols[ci++].style.width = '32px';         // M/F
      cols[ci++].style.width = px(weights[2]); // BIRTH PLACE
      cols[ci++].style.width = '66px';         // DOB
      cols[ci++].style.width = '34px';         // AGE
      cols[ci++].style.width = '46px';         // REL
      cols[ci++].style.width = px(weights[3]); // EDUCATION
      cols[ci++].style.width = px(weights[4]); // MAJOR
      cols[ci++].style.width = px(weights[5]); // VILLAGE
      cols[ci++].style.width = px(weights[6]); // DISTRICT
      cols[ci++].style.width = px(weights[7]); // REGENCY
      cols[ci++].style.width = px(weights[8]); // PROVINCE
      for (let s = 0; s < stepCount && ci < cols.length - 2; s++) {
        cols[ci++].style.width = '30px';
      }
      if (ci < cols.length) cols[ci++].style.width = '52px'; // CODE
      if (ci < cols.length) cols[ci++].style.width = '74px'; // STATUS
    }
    if (exactRowH >= 40 && exactRowH <= 200) {
      wrapEl.style.flex = '1 1 auto';
      tableEl.style.height = '100%';
    } else {
      wrapEl.style.flex = '0 1 auto';
      tableEl.style.height = 'auto';
    }
  };
  applyDynamicTutorRowHeight();
  if (window._boardTutorResizeObs) {
    try { window._boardTutorResizeObs.disconnect(); } catch (_) {}
    window._boardTutorResizeObs = null;
  }
  if (typeof ResizeObserver === 'function' && matrixEl) {
    window._boardTutorResizeObs = new ResizeObserver(applyDynamicTutorRowHeight);
    window._boardTutorResizeObs.observe(matrixEl);
  }

  if (isEditMode) {
    let pop = document.getElementById('board-tutor-addr-popover');
    if (pop) pop.remove();
    pop = document.createElement('div');
    pop.id = 'board-tutor-addr-popover';
    pop.style.cssText = 'position:fixed;z-index:99998;display:none;background:var(--hdr-dark);border:1.5px solid rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.55);border-radius:10px;box-shadow:0 16px 40px rgba(0,0,0,0.7);max-height:240px;overflow-y:auto;padding:4px;';
    document.body.appendChild(pop);

    const hidePop = () => { pop.style.display = 'none'; pop.innerHTML = ''; };
    area.querySelectorAll('.board-tutor-addr-search').forEach((inp) => {
      const tutorId = inp.getAttribute('data-tutor-id');
      const showSuggestions = () => {
        const hits = _searchTutorAddress(inp.value, 12);
        if (!hits.length) { hidePop(); return; }
        const rect = inp.getBoundingClientRect();
        pop.style.left = `${Math.max(10, rect.left)}px`;
        pop.style.top = `${rect.bottom + 4}px`;
        pop.style.minWidth = `${Math.max(280, rect.width)}px`;
        pop.innerHTML = hits.map((h, i) => `
          <button type="button" data-hit-idx="${i}" style="display:flex;flex-direction:column;width:100%;text-align:left;padding:6px 10px;border:none;border-radius:10px;background:transparent;color:#f8fafc;cursor:pointer;font-size:12px;">
            <strong style="color:var(--quad-c);">${esc(h.main)}</strong>
            <span style="color:#94a3b8;font-size:12px;">${esc(h.sub)}</span>
          </button>
        `).join('');
        pop.style.display = 'block';
        pop.querySelectorAll('button[data-hit-idx]').forEach((btn) => {
          btn.onmousedown = (e) => {
            e.preventDefault();
            const picked = hits[Number(btn.getAttribute('data-hit-idx'))];
            hidePop();
            if (picked && typeof window._onBoardTutorAddressPick === 'function') {
              window._onBoardTutorAddressPick(tutorId, picked);
            }
          };
        });
      };
      inp.addEventListener('input', showSuggestions);
      inp.addEventListener('focus', showSuggestions);
      inp.addEventListener('blur', () => setTimeout(hidePop, 150));
    });

    // Searchable Education Institution Autocomplete (zero free-text typos)
    area.querySelectorAll('.board-tutor-edu-search').forEach((inp) => {
      const tutorId = inp.getAttribute('data-tutor-id');
      const showEduHits = () => {
        const hits = searchEducationInstitutions(inp.value, 12);
        if (!hits.length) { hidePop(); return; }
        const rect = inp.getBoundingClientRect();
        pop.style.left = `${Math.max(10, rect.left)}px`;
        pop.style.top = `${rect.bottom + 4}px`;
        pop.style.minWidth = `${Math.max(300, rect.width)}px`;
        pop.innerHTML = hits.map((h, i) => `
          <button type="button" data-edu-idx="${i}" style="display:flex;flex-direction:column;width:100%;text-align:left;padding:6px 10px;border:none;border-radius:10px;background:transparent;color:#f8fafc;cursor:pointer;font-size:12px;">
            <strong style="color:var(--quad-c);">${esc(h.institution)}</strong>
            <span style="color:#94a3b8;font-size:12px;">${esc(h.degree)}</span>
          </button>
        `).join('');
        pop.style.display = 'block';
        pop.querySelectorAll('button[data-edu-idx]').forEach((btn) => {
          btn.onmousedown = (e) => {
            e.preventDefault();
            const picked = hits[Number(btn.getAttribute('data-edu-idx'))];
            hidePop();
            if (picked && typeof window._onBoardTutorEducationPick === 'function') {
              window._onBoardTutorEducationPick(tutorId, picked);
            }
          };
        });
      };
      inp.addEventListener('input', showEduHits);
      inp.addEventListener('focus', showEduHits);
      inp.addEventListener('blur', () => setTimeout(hidePop, 150));
    });

    // Searchable Major / Jurusan Autocomplete (filtered by chosen institution)
    area.querySelectorAll('.board-tutor-major-search').forEach((inp) => {
      const tutorId = inp.getAttribute('data-tutor-id');
      const eduInst = inp.getAttribute('data-edu-inst') || '';
      const showMajorHits = () => {
        const hits = searchMajors(eduInst, inp.value, 14);
        if (!hits.length) { hidePop(); return; }
        const rect = inp.getBoundingClientRect();
        pop.style.left = `${Math.max(10, rect.left)}px`;
        pop.style.top = `${rect.bottom + 4}px`;
        pop.style.minWidth = `${Math.max(260, rect.width)}px`;
        pop.innerHTML = hits.map((m, i) => `
          <button type="button" data-major-idx="${i}" style="display:block;width:100%;text-align:left;padding:6px 10px;border:none;border-radius:10px;background:transparent;color:#f8fafc;cursor:pointer;font-size:12px;">
            <strong style="color:var(--quad-c);">${esc(m)}</strong>
          </button>
        `).join('');
        pop.style.display = 'block';
        pop.querySelectorAll('button[data-major-idx]').forEach((btn) => {
          btn.onmousedown = (e) => {
            e.preventDefault();
            const picked = hits[Number(btn.getAttribute('data-major-idx'))];
            hidePop();
            if (picked && typeof window._onBoardTutorMajorPick === 'function') {
              window._onBoardTutorMajorPick(tutorId, picked);
            }
          };
        });
      };
      inp.addEventListener('input', showMajorHits);
      inp.addEventListener('focus', showMajorHits);
      inp.addEventListener('blur', () => setTimeout(hidePop, 150));
    });
  }
}
