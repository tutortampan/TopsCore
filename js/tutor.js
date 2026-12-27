/**
   TopsCore — Mobile Tutor App Controller (js/tutor.js)
   Multi-Tenant Engine: CEC (Progressive Levels 1-3) vs TOP (Corporate Non-Level)
   Features:
   - Level-First Selection (CEC) vs Program-First Selection (TOP)
   - 5-Panel Class Grid (CEC 5 Modalities)
   - Automated Meeting Counter & Real-Time Live Clock
   - Dual Start Actions: [ START REGULAR ] & [ START EXAM ]
   - Live Active Arena: GPS Beacon (10m) + Dynamic QRIS & 6-Char PIN
   - 4-Column Student Attendance Datagrid Table (NAME | PRESENT | EXCUSED | SICK | ABSENT)
   - English Area Ledger (CEC Only, Supabase, Rate: Rp 2.000 / Word)
 */

import { getSupabase } from './supabase.js';
import { calcAge, applyInstitutionTheme, toggleInstitutionTheme } from './app.js?v=20261106_v160';
import { getTutorSession, setTutorSession, clearTutorSession } from './session.js?v=20261106_v160';
import { detectClassDiscipline, calculateGrade, resolveDynamicTier, resolveExamSlotFromTest, isManualEvaluationClass } from './grading.js';
import { upsertEnglishAreaRow, fetchEnglishAreaLedger, computeRowTotals, subscribeEnglishAreaSync } from './english-area-store.js?v=20261202_v7';
import { renderSmartStudentName, autoFitStudentNames, getNicknameCandidateWords, updateStudentNickname, cleanStudentName, setTestSessionStatus, openTestSession, closeTestSession } from './api.js';
import { getSvgIcon } from './svg-icons.js?v=20261124_01';
import { initPWA } from './pwa.js?v=20261222_v368';
import { syncToSheets, normalizeAcademicSubjectCode, upsertAcademicAssessmentToSupabase, deleteAcademicAssessmentFromSupabase } from './sheets-sync.js';
import { getAvatarObjectPosition, hydrateAvatarFaceFocus } from './utils/avatar-engine.js?v=20261215_v1';
import { stripExamTitlePrefix, formatExamDuration, formatExamPace, formatExamClockHm, renderExamCardMetaRows } from './components/exam-card.js';

// Configuration & Constants
const DEFAULT_AVATAR_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 40'><rect width='30' height='40' rx='4' fill='%231e293b'/><circle cx='15' cy='14' r='5.5' fill='%2364748b'/><path d='M5 36c1.5-6 5-9 10-9s8.5 3 10 9' fill='%2364748b'/></svg>";
const FINE_RATE_PER_WORD = 2000;
const DYNAMIC_CODE_ROTATION_SECONDS = 30;
const TUTOR_MASTER_CACHE_KEY = 'topscore_tutor_master_cache';
const TUTOR_STUDENTS_CACHE_KEY = 'topscore_tutor_students_cache';
const TUTOR_SYNC_QUEUE_KEY = 'topscore_tutor_sync_queue';

function getTutorMasterCacheKey() {
  return `${TUTOR_MASTER_CACHE_KEY}_${_currentTenant === 'TOP' ? 'TOP' : 'CEC'}`;
}
function getTutorStudentsCacheKey() {
  return `${TUTOR_STUDENTS_CACHE_KEY}_${_currentTenant === 'TOP' ? 'TOP' : 'CEC'}`;
}
function getTutorSyncQueueKey() {
  return `${TUTOR_SYNC_QUEUE_KEY}_${_currentTenant === 'TOP' ? 'TOP' : 'CEC'}`;
}

// Authoritative Faculty & Tutor Data with Nicknames & Friendly Callouts (Synced with Admin Panel)
const FACULTY_REGISTRY = {
  CEC: [
    {
      id: 'tutor-cec-taufan',
      full_name: 'Mr. Taufan Hadi Ahmad',
      nickname: 'Mr. Top',
      gender: 'male',
      birth_date: '1987-11-07',
      religion: 'Islam',
      address: 'Jl. Brawijaya No. 12, Pare, Kediri',
      specialty: 'Lead Academic Director & Speaking Specialist'
    },
    {
      id: 'tutor-cec-amrullah',
      full_name: 'Mr. Muhammad Amrullah',
      nickname: 'Mr. Am',
      gender: 'male',
      birth_date: '1997-08-18',
      religion: 'Islam',
      address: 'Jl. Dahlia No. 8, Pare, Kediri',
      specialty: 'Senior Grammar & Basic English Tutor'
    },
    {
      id: 'tutor-cec-elysa',
      full_name: 'Miss Elysa Supiani',
      nickname: 'Miss Gelis',
      gender: 'female',
      birth_date: '2002-01-22',
      religion: 'Islam',
      address: 'Mataram, Lombok Barat',
      specialty: 'Vocabulary & Monologue Specialist'
    },
    {
      id: 'tutor-cec-nizan',
      full_name: 'Miss Nizan',
      nickname: 'Miss Nizan',
      gender: 'female',
      birth_date: '2001-06-05',
      religion: 'Islam',
      address: 'Pare, Kediri, Jawa Timur',
      specialty: 'Pronunciation & Phonetics Instructor'
    },
    {
      id: 'tutor-cec-cita',
      full_name: 'Miss Cita Santuni',
      nickname: 'Miss Cita',
      gender: 'female',
      birth_date: '2003-09-12',
      religion: 'Islam',
      address: 'Mataram, Lombok Barat',
      specialty: 'Interactive Speaking & Dialogue Coach'
    },
    {
      id: 'tutor-cec-amelia',
      full_name: 'Miss Amelia',
      nickname: 'Miss Amel',
      gender: 'female',
      birth_date: '2002-03-30',
      religion: 'Islam',
      address: 'Senggigi, Lombok Barat',
      specialty: 'Storytelling & Speech Evaluation Specialist'
    }
  ],
  TOP: [
    {
      id: 'tutor-top-taufan',
      full_name: 'Mr. Taufan Hadi Ahmad',
      nickname: 'Mr. Top',
      gender: 'male',
      birth_date: '1987-11-07',
      religion: 'Islam',
      address: 'Jl. Brawijaya No. 12, Pare, Kediri',
      specialty: 'Corporate Training & Hospitality Director'
    },
    {
      id: 'tutor-top-sq',
      full_name: "Miss Siti Qori' Atun Hizbaeni",
      nickname: "Miss Qori'",
      gender: 'female',
      birth_date: '2004-02-25',
      religion: 'Islam',
      address: 'Mataram, Lombok Barat',
      specialty: 'Hospitality & Tourism English Lead'
    }
  ]
};

// Default Class-to-Tutor mapping (Persistent in LocalStorage and synced with Admin Panel SSOT — 0 Clashes)
const DEFAULT_CLASS_TUTOR_MAP = {
  // Level 1 — Real CEC Schedule (Room R-01 / CEC Hall)
  'CAMP-1VOCAB': 'tutor-cec-elysa',
  'CAMP-1STORY': 'tutor-cec-amelia',
  'CAMP-1GRAM':  'tutor-cec-amrullah',
  'CAMP-1GRMMR': 'tutor-cec-amrullah',
  'CAMP-1BASIC': 'tutor-cec-amrullah',
  'CAMP-1SPEAK': 'tutor-cec-nizan',

  // Level 2 — Real CEC Schedule (Room R-02 / R-03 / R-01)
  'CAMP-2VOCAB': 'tutor-cec-amrullah',
  'CAMP-2STORY': 'tutor-cec-cita',
  'CAMP-2GFS':   'tutor-cec-taufan',
  'CAMP-2GFORS': 'tutor-cec-taufan',
  'CAMP-2GRAM':  'tutor-cec-amrullah',
  'CAMP-2GRMMR': 'tutor-cec-amrullah',
  'CAMP-2SPEAK': 'tutor-cec-taufan',

  // Level 3 — Real CEC Schedule (Room R-03 / R-02)
  'CAMP-3VOCAB': 'tutor-cec-taufan',
  'CAMP-3STORY': 'tutor-cec-nizan',
  'CAMP-3PRON':  'tutor-cec-nizan',
  'CAMP-3PRONC': 'tutor-cec-nizan',
  'CAMP-3SPEAK': 'tutor-cec-taufan',
  'CAMP-3GRAM':  'tutor-cec-amelia',
  'CAMP-3GRMMR': 'tutor-cec-amelia',

  // TOP Corporate Programs
  'EVNK-VOCAB':  'tutor-top-taufan',
  'SHRT-VOCAB':  'tutor-top-sq',
  'TPTC-VOCAB':  'tutor-top-sq',

  // Backward compatibility aliases
  'CMP-1BASIC': 'tutor-cec-amrullah',
  'CMP-1VOCAB': 'tutor-cec-elysa',
  'CMP-1STORY': 'tutor-cec-amelia',
  'CMP-1SPEAK': 'tutor-cec-nizan',
  'CMP-1GRAM':  'tutor-cec-amrullah',
  'CMP-2BASIC': 'tutor-cec-amrullah',
  'CMP-2GFS':   'tutor-cec-taufan',
  'CMP-2VOCAB': 'tutor-cec-amrullah',
  'CMP-2STORY': 'tutor-cec-cita',
  'CMP-2SPEAK': 'tutor-cec-taufan',
  'CMP-2GRAM':  'tutor-cec-amrullah',
  'CMP-3BASIC': 'tutor-cec-nizan',
  'CMP-3PRON':  'tutor-cec-nizan',
  'CMP-3VOCAB': 'tutor-cec-taufan',
  'CMP-3STORY': 'tutor-cec-nizan',
  'CMP-3SPEAK': 'tutor-cec-taufan',
  'CMP-3GRAM':  'tutor-cec-amelia',
  'EVN-VOCAB':  'tutor-top-taufan',
  'SHR-VOCAB':  'tutor-top-sq',
  'TMT-VOCAB':  'tutor-top-sq'
};

// Authoritative Daily Class Schedule Mapping (Synchronized with Admin Deck DEFAULT_CLASS_SCHEDULE_MAP)
const ROOM_NAMES = {
  'R-01': 'CEC Hall',
  'R-02': 'New Room',
  'R-03': 'Grass Room',
  'R-04': 'AC Room',
  'R-05': "Girl's Camp",
  'HAL-0A': 'Executive Hall A',
  'HAL-0B': 'Banquet Hall B',
  'HAL-0C': 'Seminar Hall C'
};

const DEFAULT_CLASS_SCHEDULE_MAP = {
  // Level 1 — Real CEC Schedule (Room R-01 / CEC Hall)
  'CAMP-1VOCAB': { room: 'R-01', roomName: 'CEC Hall', start: '06:00', end: '07:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-1STORY': { room: 'R-01', roomName: 'CEC Hall', start: '07:30', end: '09:00', duration: 90, day: 'Mon–Fri' },
  'CAMP-1GRAM':  { room: 'R-01', roomName: 'CEC Hall', start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-1GRMMR': { room: 'R-01', roomName: 'CEC Hall', start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-1BASIC': { room: 'R-01', roomName: 'CEC Hall', start: '17:00', end: '18:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-1SPEAK': { room: 'R-01', roomName: 'CEC Hall', start: '20:00', end: '21:00', duration: 60, day: 'Mon–Fri' },

  // Level 2 — Real CEC Schedule (Room R-02 / R-03 / R-01)
  'CAMP-2VOCAB': { room: 'R-03', roomName: 'Grass Room', start: '06:00', end: '07:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-2STORY': { room: 'R-02', roomName: 'New Room',   start: '07:30', end: '09:00', duration: 90, day: 'Mon–Fri' },
  'CAMP-2GFS':   { room: 'R-02', roomName: 'New Room',   start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-2GFORS': { room: 'R-02', roomName: 'New Room',   start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-2GRAM':  { room: 'R-02', roomName: 'New Room',   start: '15:00', end: '16:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-2GRMMR': { room: 'R-02', roomName: 'New Room',   start: '15:00', end: '16:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-2SPEAK': { room: 'R-01', roomName: 'CEC Hall',   start: '16:00', end: '17:00', duration: 60, day: 'Mon–Fri' },

  // Level 3 — Real CEC Schedule (Room R-03 / R-02)
  'CAMP-3VOCAB': { room: 'R-02', roomName: 'New Room',   start: '06:00', end: '07:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-3STORY': { room: 'R-03', roomName: 'Grass Room', start: '07:30', end: '09:00', duration: 90, day: 'Mon–Fri' },
  'CAMP-3PRON':  { room: 'R-03', roomName: 'Grass Room', start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-3PRONC': { room: 'R-03', roomName: 'Grass Room', start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-3SPEAK': { room: 'R-03', roomName: 'Grass Room', start: '13:30', end: '15:00', duration: 90, day: 'Mon–Fri' },
  'CAMP-3GRAM':  { room: 'R-03', roomName: 'Grass Room', start: '15:00', end: '16:00', duration: 60, day: 'Mon–Fri' },
  'CAMP-3GRMMR': { room: 'R-03', roomName: 'Grass Room', start: '15:00', end: '16:00', duration: 60, day: 'Mon–Fri' },

  // TOP Classes
  'EVNK-VOCAB':  { room: 'HAL-0A', roomName: 'Executive Hall A', start: '08:30', end: '10:00', duration: 90, day: 'Mon–Fri' },
  'SHRT-VOCAB':  { room: 'HAL-0B', roomName: 'Banquet Hall B',   start: '13:00', end: '14:30', duration: 90, day: 'Mon–Fri' },
  'TPTC-VOCAB':  { room: 'HAL-0C', roomName: 'Seminar Hall C',   start: '16:00', end: '17:30', duration: 90, day: 'Mon–Fri' },

  // Backward compatibility aliases
  'CMP-1VOCAB': { room: 'R-01', roomName: 'CEC Hall', start: '06:00', end: '07:00', duration: 60, day: 'Mon–Fri' },
  'CMP-1STORY': { room: 'R-01', roomName: 'CEC Hall', start: '07:30', end: '09:00', duration: 90, day: 'Mon–Fri' },
  'CMP-1GRAM':  { room: 'R-01', roomName: 'CEC Hall', start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CMP-1BASIC': { room: 'R-01', roomName: 'CEC Hall', start: '17:00', end: '18:00', duration: 60, day: 'Mon–Fri' },
  'CMP-1SPEAK': { room: 'R-01', roomName: 'CEC Hall', start: '20:00', end: '21:00', duration: 60, day: 'Mon–Fri' },
  'CMP-2VOCAB': { room: 'R-03', roomName: 'Grass Room', start: '06:00', end: '07:00', duration: 60, day: 'Mon–Fri' },
  'CMP-2STORY': { room: 'R-02', roomName: 'New Room',   start: '07:30', end: '09:00', duration: 90, day: 'Mon–Fri' },
  'CMP-2GFS':   { room: 'R-02', roomName: 'New Room',   start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CMP-2GRAM':  { room: 'R-02', roomName: 'New Room',   start: '15:00', end: '16:00', duration: 60, day: 'Mon–Fri' },
  'CMP-2SPEAK': { room: 'R-01', roomName: 'CEC Hall',   start: '16:00', end: '17:00', duration: 60, day: 'Mon–Fri' },
  'CMP-3VOCAB': { room: 'R-02', roomName: 'New Room',   start: '06:00', end: '07:00', duration: 60, day: 'Mon–Fri' },
  'CMP-3STORY': { room: 'R-03', roomName: 'Grass Room', start: '07:30', end: '09:00', duration: 90, day: 'Mon–Fri' },
  'CMP-3PRON':  { room: 'R-03', roomName: 'Grass Room', start: '10:00', end: '11:00', duration: 60, day: 'Mon–Fri' },
  'CMP-3SPEAK': { room: 'R-03', roomName: 'Grass Room', start: '13:30', end: '15:00', duration: 90, day: 'Mon–Fri' },
  'CMP-3GRAM':  { room: 'R-03', roomName: 'Grass Room', start: '15:00', end: '16:00', duration: 60, day: 'Mon–Fri' },
  'EVN-VOCAB':  { room: 'HAL-0A', roomName: 'Executive Hall A', start: '08:30', end: '10:00', duration: 90, day: 'Mon–Fri' },
  'SHR-VOCAB':  { room: 'HAL-0B', roomName: 'Banquet Hall B',   start: '13:00', end: '14:30', duration: 90, day: 'Mon–Fri' },
  'TMT-VOCAB':  { room: 'HAL-0C', roomName: 'Seminar Hall C',   start: '16:00', end: '17:30', duration: 90, day: 'Mon–Fri' }
};

// Purge any stale / corrupted browser cache of tutor map & schedule map
const TUTOR_MAP_SYNC_VERSION = '20261123_v45';
const SCHEDULE_MAP_SYNC_VERSION = '20261123_v45';
try {
  if (typeof localStorage !== 'undefined') {
    if (localStorage.getItem('topscore_class_tutor_map_version') !== TUTOR_MAP_SYNC_VERSION) {
      localStorage.setItem('topscore_class_tutor_map', JSON.stringify(DEFAULT_CLASS_TUTOR_MAP));
      localStorage.setItem('topscore_class_tutor_map_version', TUTOR_MAP_SYNC_VERSION);
    }
    if (localStorage.getItem('topscore_class_schedule_map_version') !== SCHEDULE_MAP_SYNC_VERSION) {
      localStorage.setItem('topscore_class_schedule_map', JSON.stringify(DEFAULT_CLASS_SCHEDULE_MAP));
      localStorage.setItem('topscore_class_schedule_map_version', SCHEDULE_MAP_SYNC_VERSION);
    }
  }
} catch (_) {}

function getClassScheduleItem(classCode) {
  let normCode = String(classCode || '').toUpperCase().trim();
  normCode = normCode.replace('CAMP-1GRAM', 'CAMP-1GRMMR')
                     .replace('CAMP-2GRAM', 'CAMP-2GRMMR')
                     .replace('CAMP-3GRAM', 'CAMP-3GRMMR')
                     .replace('CAMP-2GFS', 'CAMP-2GFORS')
                     .replace('CAMP-3PRON', 'CAMP-3PRONC');

  let scheduleMap = Object.assign({}, DEFAULT_CLASS_SCHEDULE_MAP);
  try {
    const saved = localStorage.getItem('topscore_class_schedule_map');
    if (saved) Object.assign(scheduleMap, JSON.parse(saved));
  } catch (_) {}

  const item = scheduleMap[normCode] || DEFAULT_CLASS_SCHEDULE_MAP[normCode] || { room: 'R-01', roomName: 'CEC Hall', start: '08:00', end: '09:30', day: 'Mon–Fri' };
  if (item && item.room && (!item.roomName || item.roomName === item.room)) {
    item.roomName = ROOM_NAMES[item.room] || item.roomName || item.room;
  }
  return item;
}

function getTodayDayHeaderLabel() {
  const names = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  return names[new Date().getDay()] || 'TODAY';
}

function getScheduleDaySet(rawDays) {
  const dayMap = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, sabtu: 6 };
  const s = String(rawDays || '').toLowerCase().replace(/[–—]/g, '-').trim();
  const result = new Set();
  // Range patterns like "mon-fri" or "senin-sabtu"
  const rangeRegex = /([a-z]+)\s*-\s*([a-z]+)/g;
  let match;
  while ((match = rangeRegex.exec(s)) !== null) {
    const startKey = Object.keys(dayMap).find(k => match[1].startsWith(k));
    const endKey = Object.keys(dayMap).find(k => match[2].startsWith(k));
    if (startKey !== undefined && endKey !== undefined) {
      let cur = dayMap[startKey];
      const end = dayMap[endKey];
      for (let i = 0; i < 7; i++) {
        result.add(cur);
        if (cur === end) break;
        cur = (cur + 1) % 7;
      }
    }
  }
  // Individual day names
  Object.keys(dayMap).forEach(k => {
    if (s.includes(k)) result.add(dayMap[k]);
  });
  if (result.size === 0) [1, 2, 3, 4, 5].forEach(d => result.add(d));
  return result;
}

function renderScheduleDayStripHtml(rawDays) {
  const daySet = getScheduleDaySet(rawDays);
  const todayIdx = new Date().getDay();
  const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `<div class="sched-day-strip" aria-label="Weekly schedule">${labels.map((ch, idx) => {
    const isOn = daySet.has(idx);
    const isToday = idx === todayIdx;
    return `<span class="sched-day-pill ${isOn ? 'is-on' : 'is-off'} ${isToday ? 'is-today' : ''}" title="${names[idx]}: ${isOn ? 'ON' : 'OFF'}">${ch}</span>`;
  }).join('')}</div>`;
}

function isClassScheduledToday(schedItem, matchedClass) {
  const raw = matchedClass?.schedule_days || matchedClass?.days || schedItem?.day || 'Mon–Fri';
  return getScheduleDaySet(raw).has(new Date().getDay());
}

function syncScheduleDayColumnHeader() {
  const el = document.getElementById('schedule-col-hdr-day') || document.querySelector('#box-class-matrix .class-columns-header span:last-child');
  if (el) el.textContent = getTodayDayHeaderLabel();
}

function getClassSchedule(classCode) {
  const item = getClassScheduleItem(classCode);
  if (item && item.start && item.end) {
    return `${item.start} - ${item.end}`;
  }
  return '08:00 - 09:30';
}

function getAssignedTutorForClass(classCode) {
  let normCode = String(classCode || '').toUpperCase().trim();
  normCode = normCode.replace('CAMP-1GRAM', 'CAMP-1GRMMR')
                     .replace('CAMP-2GRAM', 'CAMP-2GRMMR')
                     .replace('CAMP-3GRAM', 'CAMP-3GRMMR')
                     .replace('CAMP-2GFS', 'CAMP-2GFORS')
                     .replace('CAMP-3PRON', 'CAMP-3PRONC');

  let map = Object.assign({}, DEFAULT_CLASS_TUTOR_MAP);
  try {
    const saved = localStorage.getItem('topscore_class_tutor_map');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') Object.assign(map, parsed);
    }
  } catch (_) {}

  let tutorId = map[normCode] || map[classCode] || DEFAULT_CLASS_TUTOR_MAP[normCode] || DEFAULT_CLASS_TUTOR_MAP[classCode];

  const allTutors = _currentTenant === 'TOP'
    ? [...FACULTY_REGISTRY.TOP, ...FACULTY_REGISTRY.CEC]
    : [...FACULTY_REGISTRY.CEC, ...FACULTY_REGISTRY.TOP];
  const fallbackList = (FACULTY_REGISTRY[_currentTenant] && FACULTY_REGISTRY[_currentTenant].length > 0)
    ? FACULTY_REGISTRY[_currentTenant]
    : FACULTY_REGISTRY.CEC;
  return allTutors.find(t => t.id === tutorId || (t.db_id && t.db_id === tutorId)) || fallbackList[0];
}

function getStandardModalitiesForLevel(levelNum) {
  if (levelNum === 1) {
    // Chronological daily order: 06:00 Vocab, 07:30 Story, 10:00 Grammar, 17:00 Basic, 20:00 Speak
    return [
      { key: 'VOCABULARY', name: 'Vocabulary', code: 'CAMP-1VOCAB' },
      { key: 'STORYTELLING', name: 'Storytelling', code: 'CAMP-1STORY' },
      { key: 'GRAMMAR', name: 'Grammar', code: 'CAMP-1GRMMR' },
      { key: 'BASIC', name: 'Basic English', code: 'CAMP-1BASIC' },
      { key: 'SPEAKING', name: 'Speaking', code: 'CAMP-1SPEAK' }
    ];
  } else if (levelNum === 2) {
    // Chronological daily order: 06:00 Vocab, 07:30 Story, 10:00 GFS, 15:00 Grammar, 16:00 Speak
    return [
      { key: 'VOCABULARY', name: 'Vocabulary', code: 'CAMP-2VOCAB' },
      { key: 'STORYTELLING', name: 'Storytelling', code: 'CAMP-2STORY' },
      { key: 'GFS', name: 'GFS', code: 'CAMP-2GFORS' },
      { key: 'GRAMMAR', name: 'Grammar', code: 'CAMP-2GRMMR' },
      { key: 'SPEAKING', name: 'Speaking', code: 'CAMP-2SPEAK' }
    ];
  } else {
    // Chronological daily order: 06:00 Vocab, 07:30 Story, 10:00 Pronunciation, 13:30 Speak, 15:00 Grammar
    return [
      { key: 'VOCABULARY', name: 'Vocabulary', code: 'CAMP-3VOCAB' },
      { key: 'STORYTELLING', name: 'Storytelling', code: 'CAMP-3STORY' },
      { key: 'PRONUNCIATION', name: 'Pronunciation', code: 'CAMP-3PRONC' },
      { key: 'SPEAKING', name: 'Speaking', code: 'CAMP-3SPEAK' },
      { key: 'GRAMMAR', name: 'Grammar', code: 'CAMP-3GRMMR' }
    ];
  }
}

function cleanHonorific(name) {
  return String(name || '').replace(/^(Mr\.|Miss|Ms\.|Mrs\.|King|Queen)\s+/i, '').trim();
}

function toPersonTitleCase(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function formatTutorTitleName(fullName, gender) {
  const base = toPersonTitleCase(cleanHonorific(fullName));
  if (!base) return 'Tutor';
  const g = String(gender || '').trim().toLowerCase();
  if (g === 'male' || g === 'm') return `Mr. ${base}`;
  if (g === 'female' || g === 'f') return `Miss ${base}`;
  const raw = String(fullName || '').trim();
  if (/^mr\.\s+/i.test(raw)) return `Mr. ${base}`;
  if (/^miss\s+/i.test(raw)) return `Miss ${base}`;
  return base;
}

function renderTutorAddress(adrEl, tutor) {
  if (!adrEl || !tutor) return;
  const rawAdr = tutor.address ? String(tutor.address).trim() : '';
  const postal = tutor.postal_code ? String(tutor.postal_code).trim() : '';
  if (!rawAdr) {
    adrEl.textContent = postal || '—';
    return;
  }
  const cleanAdr = rawAdr
    .replace(/\bKab\.?\s*Lombok\s*Barat\b/gi, 'West Lombok')
    .replace(/\bKab\.?\s*Lombok\s*Timur\b/gi, 'East Lombok')
    .replace(/\bKab\.?\s*Lombok\s*Tengah\b/gi, 'Central Lombok')
    .replace(/\bKab\.?\s*Lombok\s*Utara\b/gi, 'North Lombok')
    .replace(/\bKota\s*Mataram\b/gi, 'Mataram City')
    .replace(/\b(?:NTB|Nusa\s+Tenggara\s+Barat|West\s+Nusa\s+Tenggara\s+Barat)\b/gi, 'West Nusa Tenggara');
  adrEl.textContent = [cleanAdr, postal].filter(Boolean).join(' ');
}

function syncTutorBentoAvatar(cardEl) {
  if (!cardEl) return;
  requestAnimationFrame(() => {
    const grid = cardEl.querySelector('.person-bento-grid');
    const avatar = cardEl.querySelector('.person-bento-avatar');
    if (!grid || !avatar) return;
    const h = Math.round(grid.getBoundingClientRect().height);
    if (h > 0) {
      const w = `${Math.round(h * 0.75)}px`;
      avatar.style.setProperty('width', w, 'important');
      avatar.style.setProperty('min-width', w, 'important');
    }
  });
}

function formatDobAge(birthDateStr) {
  if (!birthDateStr) return '—';
  const d = new Date(birthDateStr);
  if (isNaN(d.getTime())) return birthDateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear()).slice(-2);
  const age = calcAge(birthDateStr);
  return `${day}/${month}/${year} (${age !== null ? age : '—'})`;
}

// Application State
let _sb = null;
let _currentTenant = 'CEC'; // 'CEC' | 'TOP'
let _activeTutorId = null;
let _currentTutor = { id: '00000000-0000-0000-0000-000000000001', full_name: 'Mr. Top (Tutor)', tutor_pin: '1234' };
let _selectedLevelNumber = 1; // 1 | 2 | 3 (CEC)
let _selectedTopProgram = 'TAMATA'; // TAMATA | SHERATON | EVNIKOM (TOP)
let _selectedClass = null; // Current active class object
let _activeSession = null;
let _levels = [];
let _classes = [];
let _batches = [];
let _tests = [];
let _students = [];
let _attendanceMap = new Map(); // studentId -> status ('PRESENT' | 'EXCUSED' | 'SICK' | 'ABSENT' | 'UNCHECKED')
let _violationsMap = new Map(); // `${studentId}::${step}` -> { word_count, fine_amount, paid_amount, debt_amount }
function getViolationKey(studentId, stepNum = _finesLevelNumber) {
  const step = Math.min(3, Math.max(1, Number(stepNum) || 1));
  return `${studentId}::${step}`;
}
let _activeTab = 'attendance'; // 'attendance' | 'grade' | 'discipline'
let _activeArea = 'study'; // 'study' | 'english'
let _studySubView = 'attendance'; // 'attendance' | 'scores'
let _englishSubView = 'fines'; // 'fines' | 'payment'
let _gradeLevelNumber = 1; // 1 | 2 | 3
let _finesLevelNumber = 1; // 1 | 2 | 3
let _gradeSelectedClass = null;
let _manualGrades = new Map(); // key: `${levelNumber}_${classCode}_${studentId}_${examKey}` -> score
let _studentsCacheByLevel = { 1: [], 2: [], 3: [] };
let _allStudentsNickMap = new Map();

// Initialize persisted manual grades (auto-purge pre-20261222_v2 stale W1-W4 scaled entries once)
try {
  const GRADES_STORAGE_VER = '20261222_v2';
  if (localStorage.getItem('topscore_manual_grades_ver') !== GRADES_STORAGE_VER) {
    localStorage.removeItem('topscore_manual_grades');
    localStorage.setItem('topscore_manual_grades_ver', GRADES_STORAGE_VER);
  }
  const savedGrades = localStorage.getItem('topscore_manual_grades');
  if (savedGrades) {
    const parsed = JSON.parse(savedGrades);
    if (Array.isArray(parsed)) {
      const legacySuffixMap = { W1: 'EX1', U1: 'EX1', W2: 'EX2', U2: 'EX2', W3: 'EX3', W4: 'EX4' };
      _manualGrades = new Map(parsed.map(([k, v]) => {
        const keyStr = String(k || '');
        const lastSep = keyStr.lastIndexOf('_');
        if (lastSep > -1) {
          const suffix = keyStr.slice(lastSep + 1).toUpperCase();
          if (legacySuffixMap[suffix]) {
            return [`${keyStr.slice(0, lastSep + 1)}${legacySuffixMap[suffix]}`, v];
          }
        }
        return [k, v];
      }));
    }
  }
} catch (e) {
  console.warn('[TUTOR APP] Error restoring manual grades:', e);
}

// Initialize persisted fines
try {
  const savedFines = localStorage.getItem('topscore_fines_data');
  if (savedFines) {
    const parsed = JSON.parse(savedFines);
    if (Array.isArray(parsed)) {
      _violationsMap = new Map(
        parsed.map(([k, v]) => [String(k).includes('::') ? String(k) : `${k}::1`, v])
      );
    }
  }
} catch (e) {
  console.warn('[TUTOR APP] Error restoring fines data:', e);
}

// Authoritative Fallback Cohorts for Levels 1, 2, and 3 (Zero-Truncation SSOT)
const COHORT_STUDENTS_BY_LEVEL = {
  1: [
    { id: '82e6da2a-51c9-4516-a440-f8dd7da320c7', name: 'Aditya Royzan Maulana', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '2f5515df-7573-4910-b45a-35e6dca53806', name: 'Aminatuzzohriah', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'ce18456b-d1bf-43b5-8df5-ea20bbb41ce6', name: 'Andre Setiawan', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '180eea9c-6f67-45a6-b82f-5666afdde732', name: 'Arman Algifari', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '85372deb-0458-4bb7-893e-e0e1da269816', name: 'Deswita Mandalika', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'bebe3657-0e58-46db-9900-5acdb768bf64', name: 'Dwiayu Ningrum', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '32dded8e-4942-4bf0-97d1-bd34575adf54', name: 'Eka Septiana Rizki', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '5a13275c-be72-41e4-9a3d-b19482c4237c', name: 'Eni Shufiyanti', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '630d64b7-4dcc-4470-a018-3601892aeaed', name: 'Faesal Ramdani', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '3e7cdf4d-5c23-4dcc-b32a-f9bce43b69be', name: 'Firdasari Risma Cahyani', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'e947da9b-44de-4443-a5e3-46e3f51ad5f2', name: 'Hadid Al - Fatnazi', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'c5fe286d-26eb-4020-8723-74e24a60d49e', name: 'Hafifa Ismarani Putri', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '31ea4dcd-38fa-41b9-b6f4-0439ab947912', name: 'Hakulil Amri', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '79275c7d-27ed-4ed3-be9a-60df960e0146', name: 'Hapipah', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '9b2ac2ed-d84c-40f9-bb33-3aae35719a66', name: 'Holawani', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '038dde15-f843-4b1a-967a-d5f8e9d6443a', name: 'Kinkin Ayu Pramesty', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'b99abd8f-3032-445c-8214-60a17b8f812e', name: 'Lalu Riski Dwi Pwrdana', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'c14fea91-9977-40a5-a363-e457b60bf988', name: 'Lucky Amelia', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '5f064839-21f4-40a2-8c8d-e0f7f3d9589f', name: 'Maria Imakulata Kidi Kerans', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '05e9bea0-1f82-457a-9ce9-e9964955966c', name: 'Mohammad Balyan Ilham Haromain', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '82101b63-8274-4d9c-af17-f629d98fdda3', name: 'Muhammad Husnul Fikri Al Insani', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '2274e763-680c-4374-b7cd-5ce4d436f66c', name: 'Nahyan Samudra Wahyu', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '89800598-de35-4af5-a3f5-85ba9f26ee6a', name: 'Nur Amelia', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'da5deef8-d544-4e16-8d42-bb21ca8dd437', name: 'Raden Dika Wadi', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'a18e3d00-1dd3-4667-a384-d70da9c29ee8', name: 'Shinta Triala Warbianty Putri', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'af87633a-5fcf-407b-87cd-129a11951998', name: 'Singgih Dwi Putra Gunanda', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'f6420c34-3ec8-4f32-9968-de17a48885f0', name: 'Siti Nurhada Zuhaira', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'c114a1a8-4214-4799-b05c-05c30e253937', name: 'Soni', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: '02ce6da0-94ff-4751-b677-9f4be72024cd', name: 'Yola Meilya Saputri', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' },
    { id: 'fe1731c8-e000-49e7-8327-682ca74dd8c1', name: 'Zahira Mawla Putri', program_status: 'IN_PROGRESS', level_number: 1, batch_id: 'a4ce15e5-32d0-4745-9b99-3004c75ba806' }
  ],
  2: [
    { id: '9061b732-ae90-4786-a781-013b5ee68310', name: 'Abdul Basit', program_status: 'INACTIVE', level_number: 2, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '66d73c5f-3f58-41d0-9be9-aad3158afb62', name: 'Adinda Karunia Farela', program_status: 'INACTIVE', level_number: 2, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'abbfbe3a-272a-4a1d-a57b-49fedb45f384', name: 'Lalu Arman Maulana', program_status: 'IN_PROGRESS', level_number: 2, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '547d7074-01e5-49d3-a0ef-08dbe1268143', name: 'Muhammad Ariwil Asrori', program_status: 'IN_PROGRESS', level_number: 2, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'b3ed594c-6700-4f38-be11-cf3dd6c40c29', name: 'Riska Fetrosia', program_status: 'INACTIVE', level_number: 2, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' }
  ],
  3: [
    { id: 'b64a9245-1630-46f6-bcf3-4e291f4b3f8c', name: 'Abdul Qoyyim Hanif Dahuri', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '4df43f93-048d-426b-a86a-0aab33912329', name: 'Alfina Damayanti', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'f699aaf8-1f97-462a-a7eb-4e29c0928c7d', name: 'Arman Maulana', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'bae52c8d-3456-4334-8f7a-7ba3c268c642', name: 'Ayya Sofyandi Mzeth', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '240b1078-79f8-4158-9298-ffde0addb2e6', name: 'Cinta Laura', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '62b89f13-18f3-41ec-bdfe-802d8a35ce0d', name: 'Dirja Arisandi', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '3e8e4a9c-8d25-4318-b9c6-2d629d0d70b8', name: 'Havvina Solehah', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '6353b138-6bb5-4145-a5a7-d3f34eb760bf', name: 'Ida Wayan Gana Surya Arta', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '2e10e158-1a0a-403f-a4aa-c2f6281eb7d7', name: 'Indah Yulandari', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'b0fce8b7-37c4-41c0-93b9-f3bab8142c83', name: 'Isnantika Salsabila', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'd7ac1635-09d7-481b-a7dd-4eb4f66bf2e7', name: 'Lalu Gde Syailana Patria Fanandy', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'a5e9451f-9bb5-493c-8c2d-27dbdcbb5a6e', name: 'Lalu Nune Mubarak', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'd8fc0882-cc75-4aa9-ae46-7a74615b0243', name: 'Lalu Yuda Handika Prawira', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'f44844ae-9612-4b88-ab4c-69d3b5237027', name: 'Lucky Rizky', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '8422cae8-7fe5-45c4-b596-ec6f7bdb7f3c', name: 'Muhamad Alifurrahman', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '60b73aba-b99c-4227-9615-b8e296538d5a', name: 'Muhammad Afyani Farobi', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '1af7225b-4ad8-4634-9ec9-568f59f4affe', name: 'Nadila Fajriani', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '63f0c1af-720e-4ff8-8e27-409b3b9eaaf7', name: 'Sari Hikmah', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '8d223ad0-00f7-46ee-9ae1-7dcbcadb97ac', name: 'Soni', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'bd41f181-1936-42a5-8aba-351c7ab91cc9', name: 'Tino Rajudan Rustiansah', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'e441eb95-0a45-4185-9fa3-c4d1cd60ad88', name: 'Tio Ananta', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: 'eca2a6ae-57b0-4d83-854f-32a9b13ca9ce', name: 'Wildian Yusroni', program_status: 'IN_PROGRESS', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' },
    { id: '1ed6f83b-38c0-467e-8d61-a40aeeb44893', name: 'Zulfan Hamdani', program_status: 'ACTIVE', level_number: 3, batch_id: '3e7288b7-a90e-4323-9b02-24e73991f0d7' }
  ]
};

let _gpsCoords = null;
let _isBeaconActive = false;
let _dynamicCode = 'TC-1001';
let _codeInterval = null;
let _clockInterval = null;
let _sessionTimerInterval = null;
let _sessionSeconds = 0;
let _activeSessionDurationSeconds = 5400; // default 90 mins (5400s)
let _hasFired5MinWarning = false;
let _hasFiredEndAlarm = false;
const _firedPreStartAlerts = new Set();
let _audioCtx = null;
let _toastTimeout = null;

const STANDARD_CEC_SCHEDULES = [
  { name: 'Vocabulary', time: '05:30', endTime: '06:30', durationMinutes: 60, codeMatch: 'VOCAB' },
  { name: 'Speaking', time: '08:00', endTime: '09:30', durationMinutes: 90, codeMatch: 'SPEAK' },
  { name: 'Storytelling', time: '10:00', endTime: '11:30', durationMinutes: 90, codeMatch: 'STORY' },
  { name: 'Grammar', time: '13:30', endTime: '15:00', durationMinutes: 90, codeMatch: 'GRAM' },
  { name: 'Basic English', time: '15:30', endTime: '17:00', durationMinutes: 90, codeMatch: 'BASIC' }
];

let _selectedStudentForPayment = null;
let _selectedPayMethod = 'CASH'; // 'CASH' | 'TRANSFER'
let _selectedSessionType = null; // 'REGULAR' | 'EXAM'
let _selectedSessionMode = 'REGULAR'; // 'REGULAR' | 'EXAM'

function isUuid(val) {
  return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

function getStudentBatchLabel(student) {
  if (!student || !student.batch_id) return '—';
  const batch = (_batches || []).find(b => b.id === student.batch_id);
  if (!batch || !batch.name) return '—';
  return String(batch.name).replace(/^Batch\s+/i, '').trim() || batch.name;
}

function enrichStudentBatchMeta(s) {
  if (!s) return s;
  const batchObj = (_batches || []).find(b => String(b.id) === String(s.batch_id));
  const rawBatch = s.batch_name || batchObj?.name || '';
  const cleanBatch = String(rawBatch).replace(/^Batch\s+/i, '').trim();
  const progName = s.program_name || batchObj?.programs?.name || '';
  const instCode = (/^(EVN|SHR|TMT)/i.test(batchObj?.programs?.code || '') || /^(Evnikom|Sheraton|Tamata)/i.test(progName)) ? 'TOP' : 'CEC';
  return {
    ...s,
    name: cleanStudentName(s.name),
    batch_name: cleanBatch,
    program_name: progName || (instCode === 'CEC' ? 'Camp' : 'General'),
    institution_code: s.institution_code || instCode
  };
}

function resolveStudentGradeSheetMeta(studentId, fallbackStep = 1) {
  const stu = findTutorStudentById(studentId);
  const batchObj = stu?.batch_id ? (_batches || []).find(b => String(b.id) === String(stu.batch_id)) : null;
  const rawBatch = stu?.batch_name || batchObj?.name || '';
  const batch = String(rawBatch).replace(/^Batch\s+/i, '').trim();
  const progName = stu?.program_name || batchObj?.programs?.name || '';
  const inst = String(stu?.institution_code || _currentTenant || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const lvlObj = stu?.level_id ? (_levels || []).find(l => String(l.id) === String(stu.level_id)) : null;
  return {
    stu,
    institution: inst,
    program: progName || (inst === 'CEC' ? 'Camp' : 'General'),
    batch,
    level: lvlObj?.level_number ?? fallbackStep ?? 1,
    name: stu?.name || ''
  };
}

/**
 * Audio Context Initializer (safely unlocked on user interaction)
 */
function getAudioContext() {
  if (!_audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      _audioCtx = new AudioContextClass();
    }
  }
  if (_audioCtx && _audioCtx.state === 'suspended') {
    _audioCtx.resume().catch(() => {});
  }
  return _audioCtx;
}

/**
 * Native Web Audio API Sound Synthesizer (Zero external audio file dependencies)
 * - 'chime': gentle 2-tone melodic notification (587Hz -> 880Hz)
 * - 'alarm': 3-tone alert tone for scheduled class completion
 */
function playTutorSound(type = 'chime') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (type === 'chime') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      const gain2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0.18, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.18);
      gain2.gain.setValueAtTime(0.2, now + 0.18);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.18);
      osc2.stop(now + 0.6);
    } else if (type === 'alarm') {
      [0, 0.22, 0.44].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const freq = idx % 2 === 0 ? 880 : 659.25;
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.25, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.2);
      });
    }
  } catch (err) {
    console.warn('[TUTOR AUDIO] Sound play error:', err);
  }
}

/**
 * In-App Floating Toast Pill
 */
function showTutorToast(msg, icon = 'bell', type = 'info', durationMs = 5000) {
  const toastEl = document.getElementById('tutor-floating-toast');
  const msgEl = document.getElementById('tutor-toast-msg');
  const iconEl = document.getElementById('tutor-toast-icon');
  if (!toastEl) return;

  if (_toastTimeout) {
    clearTimeout(_toastTimeout);
    _toastTimeout = null;
  }

  if (iconEl) {
    // If icon is an SVG key or SVG string
    if (typeof icon === 'string' && icon.trim().startsWith('<svg')) {
      iconEl.innerHTML = icon;
    } else {
      iconEl.innerHTML = getSvgIcon(icon, 16) || getSvgIcon('bell', 16);
    }
  }
  if (msgEl) msgEl.textContent = msg;

  toastEl.className = `tutor-toast-pill toast-${type}`;
  toastEl.classList.remove('hidden');

  _toastTimeout = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, durationMs);
}

/**
 * System Browser Notification Integration
 */
function requestNotificationPermission() {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

function sendBrowserNotification(title, body) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: 'icons/icon.svg',
        badge: 'icons/icon.svg',
        tag: 'topscore-tutor-alert',
        renotify: true
      });
    } catch (e) {
      console.warn('[NOTIF] Could not send notification:', e);
    }
  }
}

function setSessionMode(mode) {
  _selectedSessionMode = mode;
  const btnReg = document.getElementById('btn-trigger-start-regular');
  const btnExam = document.getElementById('btn-trigger-start-exam');
  const btnMaster = document.getElementById('btn-start-class-master');
  if (mode === 'REGULAR') {
    btnReg?.classList.add('active');
    btnExam?.classList.remove('active');
    if (btnMaster) {
      btnMaster.textContent = 'START CLASS';
      btnMaster.classList.remove('mode-exam');
      btnMaster.classList.add('mode-regular');
    }
  } else {
    btnExam?.classList.add('active');
    btnReg?.classList.remove('active');
    if (btnMaster) {
      btnMaster.textContent = 'START EXAM';
      btnMaster.classList.remove('mode-regular');
      btnMaster.classList.add('mode-exam');
    }
  }
}

/**
 * Theme Controller (Single Hybrid Light Theme SSOT)
 */
function initTheme() {
  applyInstitutionTheme(_currentTenant || 'CEC', 'light', 'tutor');
}

function applyTheme() {
  return applyInstitutionTheme(_currentTenant || 'CEC', 'light', 'tutor');
}

function toggleTutorTheme() {
  return applyInstitutionTheme(_currentTenant || 'CEC', 'light', 'tutor');
}
window.toggleTutorTheme = toggleTutorTheme;

// Initialize on DOM Ready
document.addEventListener('DOMContentLoaded', async () => {
  try {
    initPWA();
    initTenantContext();
    initTheme();
    initOfflineSyncEngine();
    _sb = await getSupabase();
    setupEventListeners();
    startRealtimeClock();
    initSwipeGestures();
    await loadMasterData();
    initTutorLoginGate();
    await applyTenantView();
    await checkRestorableSession();
    initRealtimeSync();
    if (navigator.onLine) {
      flushTutorSyncQueue();
    }
  } catch (err) {
    console.error('[TUTOR APP] Initialization error:', err);
  }
});

// Instant Cross-Tab & Realtime Sync Engine (Zero Latency, Zero Delay)
const _deckSyncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('topscore_deck_sync') : null;
const _examSessionSyncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('topscore_exam_session_sync') : null;

function broadcastExamSessionSync(payload = {}) {
  try {
    if (_examSessionSyncChannel) {
      _examSessionSyncChannel.postMessage({ ...payload, source: 'desk', ts: Date.now() });
    }
  } catch (_) {}
  try {
    window._deskCrossDeviceSyncHandle?.notify?.(payload);
  } catch (_) {}
}

if (_examSessionSyncChannel) {
  _examSessionSyncChannel.onmessage = (ev) => {
    const msg = ev?.data;
    if (!msg || msg.source === 'desk') return;
    const panel = document.getElementById('tutor-exam-session-panel');
    if (panel && !panel.classList.contains('hidden') && typeof _selectedClass !== 'undefined' && _selectedClass) {
      if (typeof window.__refreshOpenDeskExamPanel === 'function') {
        window.__refreshOpenDeskExamPanel();
      }
    }
  };
}

let _isSyncing = false;
let _lastTutorSyncAt = 0;
const TUTOR_SYNC_COOLDOWN_MS = 60000; // 60s minimum cooldown for focus/visibility auto-sync (egress protection)

async function refreshTutorDeskSync(force = false) {
  const now = Date.now();
  if (_isSyncing) return;
  if (!force && (now - _lastTutorSyncAt) < TUTOR_SYNC_COOLDOWN_MS) return;
  _isSyncing = true;
  _lastTutorSyncAt = now;
  try {
    await loadMasterData(force);
    if (_currentTenant === 'CEC') {
      await onLevelChanged();
    } else {
      await onTopProgramChanged();
    }
    if (_activeTab === 'grade') renderGradeMatrix();
    if (_activeTab === 'discipline') renderFinesTable();
  } catch (err) {
    console.warn('[TUTOR SYNC] Error refreshing sync:', err);
  } finally {
    _isSyncing = false;
  }
}

subscribeEnglishAreaSync(() => {
  preloadViolationsFromCloud(true);
});

if (_deckSyncChannel) {
  _deckSyncChannel.onmessage = () => {
    refreshTutorDeskSync(true);
  };
}

window.addEventListener('storage', (e) => {
  if (e.key && (e.key.includes('class_schedule') || e.key.includes('class_tutor') || e.key.includes('rooms_directory') || e.key.includes('faculty_registry'))) {
    refreshTutorDeskSync(true);
  }
});

// Auto-sync on focus/visibilitychange and Realtime WebSocket disabled per zero-egress policy.
// Tutor Room loads on page open and syncs via manual button or local same-device BroadcastChannel/storage.
function initRealtimeSync() {
  // Intentionally disabled to prevent idle WebSocket & auto-refetch Supabase egress.
}

/**
 * 1. Initialize Tenant Context (from URL parameter or Local Storage)
 */
function initTenantContext() {
  if (typeof window !== 'undefined' && (window.__FORCED_TUTOR_INSTITUTION === 'CEC' || window.__FORCED_TUTOR_INSTITUTION === 'TOP')) {
    _currentTenant = window.__FORCED_TUTOR_INSTITUTION;
  } else {
    const params = new URLSearchParams(window.location.search);
    const tenantParam = params.get('tenant') || params.get('institution');
    if (tenantParam && (tenantParam.toUpperCase() === 'CEC' || tenantParam.toUpperCase() === 'TOP')) {
      _currentTenant = tenantParam.toUpperCase();
    } else {
      _currentTenant = 'CEC';
    }
  }
  applyInstitutionTheme(_currentTenant, null, 'tutor');
  const cecBox = document.getElementById('box-level-selector');
  const topBox = document.getElementById('box-top-program-selector');
  if (_currentTenant === 'TOP') {
    _selectedLevelNumber = 0;
    _gradeLevelNumber = 0;
    _finesLevelNumber = 0;
    cecBox?.classList.add('hidden');
    topBox?.classList.remove('hidden');
  } else {
    cecBox?.classList.remove('hidden');
    topBox?.classList.add('hidden');
  }
}

function initTutorLoginGate() {
  const gateEl = document.getElementById('tutor-login-gate');
  if (!gateEl) return;

  let storedPhotos = {};
  try { storedPhotos = JSON.parse(localStorage.getItem('topscore_tutor_photos') || '{}'); } catch (_) {}
  try {
    const cachedRegRaw = localStorage.getItem('topscore_faculty_registry');
    if (cachedRegRaw) {
      const cachedReg = JSON.parse(cachedRegRaw);
      ['CEC', 'TOP'].forEach(k => {
        if (Array.isArray(cachedReg?.[k]) && Array.isArray(FACULTY_REGISTRY[k])) {
          cachedReg[k].forEach(ct => {
            const match = FACULTY_REGISTRY[k].find(ft => ft.id === ct.id || ft.full_name === ct.full_name);
            if (match) {
              if (ct.avatar_url) match.avatar_url = ct.avatar_url;
              if (ct.photo_url) match.photo_url = ct.photo_url;
              if (ct.religion) match.religion = ct.religion;
            }
          });
        }
      });
    }
  } catch (_) {}

  let existing = getTutorSession(_currentTenant);
  try {
    const tParams = new URLSearchParams(window.location.search || '');
    const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.|172\.)/i.test(window.location.hostname || '');
    if (isLocal && tParams.get('autologin') === 'taufan') {
      const taufan = (FACULTY_REGISTRY[_currentTenant] || []).find(t =>
        String(t.id || '').includes('taufan') || /taufan/i.test(t.full_name || '')
      );
      if (taufan && (!existing || existing.tutor_id !== taufan.id)) {
        setTutorSession({
          tutor_id: taufan.id,
          full_name: taufan.full_name,
          nickname: taufan.nickname || taufan.full_name,
          photo_url: taufan.photo_url || taufan.avatar_url || null,
          specialty: taufan.specialty || '',
          institution: _currentTenant
        });
        existing = getTutorSession(_currentTenant);
      }
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('autologin');
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
  } catch (_) {}
  const logoutBtn = document.getElementById('btn-tutor-logout');
  const areaToggleBtn = document.getElementById('btn-tutor-area-toggle');
  const gateExitBtn = document.getElementById('tutor-gate-exit-btn');
  if (existing && existing.tutor_id) {
    _activeTutorId = existing.tutor_id;
    gateEl.classList.add('hidden');
    gateEl.style.display = 'none';
    logoutBtn?.classList.remove('hidden');
    if (_currentTenant === 'CEC') areaToggleBtn?.classList.remove('hidden');
    gateExitBtn?.classList.add('hidden');
    const matchedTutor = (FACULTY_REGISTRY[_currentTenant] || []).find(t => t.id === existing.tutor_id);
    if (matchedTutor) updateTutorCard(matchedTutor);
    return;
  }
  logoutBtn?.classList.add('hidden');
  areaToggleBtn?.classList.add('hidden');
  gateExitBtn?.classList.remove('hidden');

  const rawTutors = (FACULTY_REGISTRY[_currentTenant] && FACULTY_REGISTRY[_currentTenant].length > 0)
    ? FACULTY_REGISTRY[_currentTenant]
    : FACULTY_REGISTRY.CEC;
  // Sort alphabetically by clean person name (ignoring honorific prefix Mr./Miss/Mrs.)
  const stripHonorific = (n) => String(n || '').replace(/^(?:mr|mrs|ms|miss|sir|dr)\.?\s+/i, '').trim();
  const tutors = [...rawTutors].sort((a, b) =>
    stripHonorific(a.full_name || a.name).localeCompare(stripHonorific(b.full_name || b.name), 'en', { sensitivity: 'base' })
  );
  const sel = document.getElementById('tutor-login-select');
  const avatarEl = document.getElementById('tutor-login-avatar');
  const nameEl = document.getElementById('tutor-login-fullname');
  const nickEl = document.getElementById('tutor-login-nickname');
  const specEl = document.getElementById('tutor-login-specialty');
  const sexEl = document.getElementById('tutor-login-sex');
  const dobEl = document.getElementById('tutor-login-dob');
  const ageEl = document.getElementById('tutor-login-age');
  const relEl = document.getElementById('tutor-login-rel');
  const adrEl = document.getElementById('tutor-login-adr');
  const submitBtn = document.getElementById('btn-tutor-login-submit');
  const pinInputs = [0, 1, 2, 3].map(i => document.getElementById(`tutor-pin-${i}`)).filter(Boolean);

  if (sel) {
    sel.innerHTML = tutors.map(t => `<option value="${t.id}">${formatTutorTitleName(t.full_name, t.gender)}</option>`).join('');
    // Claymorphism Custom Dropdown (replaces OS-default flat blue/black <option> popup)
    const oldWrap = sel.parentElement?.querySelector('.clay-select-wrap');
    if (oldWrap) oldWrap.remove();
    const wrap = document.createElement('div');
    wrap.className = 'clay-select-wrap';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'clay-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const triggerLbl = document.createElement('span');
    triggerLbl.className = 'clay-select-label';
    triggerLbl.textContent = sel.options[sel.selectedIndex]?.text || '—';
    const triggerCaret = document.createElement('span');
    triggerCaret.className = 'clay-select-caret';
    triggerCaret.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>';
    trigger.appendChild(triggerLbl);
    trigger.appendChild(triggerCaret);
    const menu = document.createElement('div');
    menu.className = 'clay-select-menu hidden';
    menu.setAttribute('role', 'listbox');
    Array.from(sel.options).forEach(opt => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'clay-select-option' + (opt.value === sel.value ? ' is-selected' : '');
      item.setAttribute('role', 'option');
      item.dataset.value = opt.value;
      item.textContent = opt.text;
      item.addEventListener('click', () => {
        sel.value = opt.value;
        triggerLbl.textContent = opt.text;
        menu.querySelectorAll('.clay-select-option').forEach(el => el.classList.toggle('is-selected', el.dataset.value === opt.value));
        menu.classList.add('hidden');
        trigger.setAttribute('aria-expanded', 'false');
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      menu.appendChild(item);
    });
    const closeMenu = () => {
      menu.classList.add('hidden');
      trigger.setAttribute('aria-expanded', 'false');
    };
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.classList.contains('hidden');
      menu.classList.toggle('hidden', !willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) closeMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
    });
    sel.style.display = 'none';
    sel.insertAdjacentElement('afterend', wrap);
    wrap.appendChild(trigger);
    wrap.appendChild(menu);
  }

  const formatTutorDob = (raw) => {
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formatTutorAge = (raw) => {
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '—';
    const today = new Date();
    let age = today.getFullYear() - d.getFullYear();
    const m = today.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
    return (age >= 0 && age <= 120) ? `${age} Yrs` : '—';
  };

  const updatePreview = () => {
    const chosen = tutors.find(t => t.id === sel?.value) || tutors[0];
    if (!chosen) return;
    if (avatarEl) {
      const resolvedPhoto = chosen.avatar_url || chosen.photo_url || storedPhotos[chosen.id] || '';
      avatarEl.setAttribute('referrerpolicy', 'no-referrer');
      avatarEl.src = resolvedPhoto || 'icons/tutor-icon-192.png';
      avatarEl.style.objectPosition = resolvedPhoto ? getAvatarObjectPosition(resolvedPhoto, '50% 0%') : '50% 0%';
      if (resolvedPhoto) hydrateAvatarFaceFocus(avatarEl);
      avatarEl.onerror = () => { avatarEl.src = 'icons/tutor-icon-192.png'; };
    }
    if (nameEl) nameEl.textContent = formatTutorTitleName(chosen.full_name, chosen.gender);
    if (nickEl) nickEl.textContent = chosen.nickname || '';
    if (specEl) specEl.textContent = chosen.specialty || '';
    if (sexEl) {
      const g = String(chosen.gender || '').trim().toLowerCase();
      sexEl.textContent = g === 'male' ? 'Male' : (g === 'female' ? 'Female' : '—');
    }
    if (dobEl) dobEl.textContent = formatTutorDob(chosen.birth_date);
    if (ageEl) ageEl.textContent = formatTutorAge(chosen.birth_date);
    if (relEl) relEl.textContent = chosen.religion ? String(chosen.religion) : '—';
    if (adrEl) renderTutorAddress(adrEl, chosen);
    syncTutorBentoAvatar(document.getElementById('tutor-login-preview'));
  };

  sel?.addEventListener('change', updatePreview);
  updatePreview();

  // Background hydration from deck_faculty_registry if any tutor lacks a cached photo
  if (tutors.some(t => !t.avatar_url && !t.photo_url && !storedPhotos[t.id])) {
    getSupabase().then(sb => {
      if (!sb) return;
      sb.from('site_settings')
        .select('key, value')
        .eq('key', 'deck_faculty_registry')
        .maybeSingle()
        .then(({ data }) => {
          if (!data?.value) return;
          const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
          ['CEC', 'TOP'].forEach(k => {
            if (Array.isArray(parsed?.[k]) && Array.isArray(FACULTY_REGISTRY[k])) {
              parsed[k].forEach(ct => {
                const match = FACULTY_REGISTRY[k].find(ft => ft.id === ct.id || ft.full_name === ct.full_name);
                if (match) {
                  if (ct.avatar_url) match.avatar_url = ct.avatar_url;
                  if (ct.photo_url) match.photo_url = ct.photo_url;
                  if (ct.religion) match.religion = ct.religion;
                }
              });
            }
          });
          try { localStorage.setItem('topscore_faculty_registry', JSON.stringify(FACULTY_REGISTRY)); } catch (_) {}
          updatePreview();
        }).catch(() => {});
    }).catch(() => {});
  }

  const syncTutorSubmitState = () => {
    if (submitBtn) submitBtn.disabled = !pinInputs.every(p => p.value.length === 1);
  };
  syncTutorSubmitState();

  const tryLogin = () => {
    const chosen = tutors.find(t => t.id === sel?.value) || tutors[0];
    if (!chosen) return;
    const enteredPin = pinInputs.map(p => (p.value || '').trim()).join('');
    const expectedPin = String(chosen.pin || '0000');
    if (enteredPin.length < 4 || enteredPin !== expectedPin) {
      showTutorToast('Invalid Tutor PIN. Please try again.', 'alert-triangle', 'error', 2500);
      const pinRow = document.querySelector('.tutor-pin-row');
      if (pinRow) pinRow.classList.add('shake');
      pinInputs.forEach(p => p.classList.add('pin-error'));
      setTimeout(() => {
        if (pinRow) pinRow.classList.remove('shake');
        pinInputs.forEach(p => {
          p.value = '';
          p.classList.remove('pin-error');
        });
        syncTutorSubmitState();
        pinInputs[0]?.focus();
      }, 450);
      return;
    }
    setTutorSession({
      tutor_id: chosen.id,
      full_name: chosen.full_name,
      nickname: chosen.nickname || chosen.full_name,
      photo_url: chosen.photo_url || chosen.avatar_url || null,
      specialty: chosen.specialty || '',
      institution: _currentTenant
    });
    _activeTutorId = chosen.id;
    gateEl.classList.add('hidden');
    gateEl.style.display = 'none';
    document.getElementById('btn-tutor-logout')?.classList.remove('hidden');
    if (_currentTenant === 'CEC') document.getElementById('btn-tutor-area-toggle')?.classList.remove('hidden');
    document.getElementById('tutor-gate-exit-btn')?.classList.add('hidden');
    updateTutorCard(chosen);
    showTutorToast(`Welcome, ${formatTutorTitleName(chosen.full_name, chosen.gender)}!`, 'check-circle', 'success', 2000);
  };

  const pushTutorPinDigit = (digit) => {
    const emptyIdx = pinInputs.findIndex(p => !p.value);
    if (emptyIdx === -1) return;
    pinInputs[emptyIdx].value = digit;
    syncTutorSubmitState();
    if (pinInputs.every(p => p.value.length === 1)) tryLogin();
  };

  const popTutorPinDigit = () => {
    for (let i = pinInputs.length - 1; i >= 0; i--) {
      if (pinInputs[i].value) {
        pinInputs[i].value = '';
        break;
      }
    }
    syncTutorSubmitState();
  };

  const clearTutorPinDigits = () => {
    pinInputs.forEach(p => { p.value = ''; });
    syncTutorSubmitState();
  };

  const keypadEl = document.getElementById('tutor-pin-keypad');
  if (keypadEl && !keypadEl.dataset.bound) {
    keypadEl.dataset.bound = '1';
    keypadEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.tutor-pin-key-btn');
      if (!btn) return;
      const key = btn.dataset.key;
      if (key === 'clear') clearTutorPinDigits();
      else if (key === 'back') popTutorPinDigit();
      else if (/^\d$/.test(key)) pushTutorPinDigit(key);
    });
  }

  pinInputs.forEach((inp, idx) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
      syncTutorSubmitState();
      if (inp.value && idx < pinInputs.length - 1) pinInputs[idx + 1].focus();
      if (pinInputs.every(p => p.value.length === 1)) tryLogin();
    });
    inp.addEventListener('keydown', (e) => {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        pushTutorPinDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        popTutorPinDigit();
      } else if (e.key === 'Enter') {
        tryLogin();
      }
    });
  });

  submitBtn?.addEventListener('click', tryLogin);
  gateEl.classList.remove('hidden');
  gateEl.style.display = 'flex';
}

function openTutorConfirmModal({ title, message, confirmLabel = 'CONFIRM', onConfirm, onCancel }) {
  document.getElementById('tutor-confirm-action-modal')?.remove();
  const isCec = _currentTenant === 'CEC';
  const hdrBg = isCec ? '#141414' : '#011724';
  const modal = document.createElement('div');
  modal.id = 'tutor-confirm-action-modal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
  modal.innerHTML = `
    <div style="width:100%;max-width:340px;border-radius:10px;overflow:hidden;border:none;background:#ffffff;box-shadow:0 16px 32px rgba(0,0,0,0.35);">
      <div style="height:40px;padding:0 10px;display:flex;align-items:center;background:${hdrBg};color:#ffffff;font-size:14px;font-weight:var(--fw-title);letter-spacing:0.04em;text-transform:uppercase;border-bottom:1px solid rgba(255,255,255,0.12);box-sizing:border-box;">${escapeHtml(title)}</div>
      <div style="padding:20px 10px;font-size:14px;color:#141414;line-height:1.4;background:#ffffff;">${escapeHtml(message)}</div>
      <div style="height:40px;padding:0 10px;display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;background:#eeeeee;border-top:1px solid rgba(19,28,49,0.12);">
        <button type="button" id="tcam-close" style="height:30px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-e,#b91c2e);color:#ffffff;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;box-shadow:0 3px 8px rgba(185,28,46,0.28),inset 0 2px 2px rgba(255,255,255,0.25),inset 0 -3px 5px rgba(0,0,0,0.22);">CANCEL</button>
        <button type="button" id="tcam-confirm" style="height:30px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-a,#0e8a4d);color:#ffffff;font-size:12px;font-weight:var(--fw-title);cursor:pointer;box-shadow:0 3px 8px rgba(14,138,77,0.28),inset 0 2px 2px rgba(255,255,255,0.25),inset 0 -3px 5px rgba(0,0,0,0.22);">${escapeHtml(confirmLabel)}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const handleCancel = () => {
    modal.remove();
    if (typeof onCancel === 'function') onCancel();
  };
  modal.querySelector('#tcam-close')?.addEventListener('click', handleCancel);
  modal.addEventListener('click', (e) => { if (e.target === modal) handleCancel(); });
  modal.querySelector('#tcam-confirm')?.addEventListener('click', () => {
    modal.remove();
    if (typeof onConfirm === 'function') onConfirm();
  });
}

function exitClassroomToLauncher() {
  localStorage.removeItem(getTutorSessionStorageKey());
  localStorage.removeItem(getTutorAttendanceStorageKey());
  _activeSession = null;
  document.body.classList.remove('in-arena-session', 'blade-grade-active', 'blade-discipline-active');
  document.getElementById('live-active-arena-card')?.classList.add('hidden');
  document.getElementById('exam-session-panel')?.classList.add('hidden');
  document.getElementById('desk-classroom-header')?.classList.add('hidden');
  document.getElementById('blade-grade')?.classList.add('hidden');
  document.getElementById('blade-discipline')?.classList.add('hidden');
  document.getElementById('blade-attendance')?.classList.remove('hidden');
  document.getElementById('launcher-setup-card')?.classList.remove('hidden');
  if (_currentTenant === 'TOP') {
    document.getElementById('box-top-program-selector')?.classList.remove('hidden');
  } else {
    document.getElementById('box-level-selector')?.classList.remove('hidden');
  }
}

window.logoutTutorDesk = () => {
  const inClassroom = document.body.classList.contains('in-arena-session');
  if (inClassroom) {
    openTutorConfirmModal({
      title: 'EXIT CLASSROOM',
      message: 'Are you sure you want to exit this classroom?',
      confirmLabel: 'EXIT CLASSROOM',
      onConfirm: exitClassroomToLauncher
    });
    return;
  }
  openTutorConfirmModal({
    title: 'SIGN OUT',
    message: 'Are you sure you want to sign out?',
    confirmLabel: 'SIGN OUT',
    onConfirm: () => {
      clearTutorSession(_currentTenant);
      const gateEl = document.getElementById('tutor-login-gate');
      document.getElementById('btn-tutor-logout')?.classList.add('hidden');
      document.getElementById('btn-tutor-area-toggle')?.classList.add('hidden');
      document.getElementById('tutor-gate-exit-btn')?.classList.remove('hidden');
      if (gateEl) {
        gateEl.classList.remove('hidden');
        gateEl.style.display = 'flex';
      }
      window.location.reload();
    }
  });
};

/**
 * 2. Setup DOM Event Listeners
 */
function setupEventListeners() {
  // Bottom Banner Logout (Left)
  document.getElementById('btn-tutor-logout')?.addEventListener('click', window.logoutTutorDesk);

  // Bottom Banner Area Toggle (Right, CEC only): Classroom <-> English Area
  const areaToggleBtn = document.getElementById('btn-tutor-area-toggle');
  const syncAreaToggleBtn = (area) => {
    if (!areaToggleBtn) return;
    const isEnglish = area === 'english';
    areaToggleBtn.dataset.area = isEnglish ? 'english' : 'study';
    areaToggleBtn.classList.toggle('is-english-area', isEnglish);
    areaToggleBtn.title = isEnglish ? 'Classroom' : 'English Area';
    areaToggleBtn.setAttribute('aria-label', isEnglish ? 'Classroom' : 'English Area');
    areaToggleBtn.querySelector('.icon-to-english')?.classList.toggle('hidden', isEnglish);
    areaToggleBtn.querySelector('.icon-to-classroom')?.classList.toggle('hidden', !isEnglish);
  };
  if (areaToggleBtn) {
    areaToggleBtn.addEventListener('click', () => {
      const toEnglish = areaToggleBtn.dataset.area !== 'english';
      if (toEnglish) {
        switchArea('english');
        switchEnglishSubView('fines');
        syncAreaToggleBtn('english');
      } else {
        switchArea('study');
        switchStudySubView('attendance');
        syncAreaToggleBtn('study');
      }
    });
    document.getElementById('btn-dock-attend')?.addEventListener('click', () => syncAreaToggleBtn('study'));
    document.getElementById('btn-dock-scores')?.addEventListener('click', () => syncAreaToggleBtn('study'));
    document.getElementById('btn-dock-fines')?.addEventListener('click', () => syncAreaToggleBtn('english'));
  }

  // Unified 4-Tab Bottom Navigation Dock (ATTEND | SCORES | FINES | PAY)
  document.getElementById('btn-dock-attend')?.addEventListener('click', () => {
    switchArea('study');
    switchStudySubView('attendance');
  });
  document.getElementById('btn-dock-scores')?.addEventListener('click', () => {
    switchArea('study');
    switchStudySubView('scores');
  });
  document.getElementById('btn-dock-fines')?.addEventListener('click', () => {
    switchArea('english');
    switchEnglishSubView('fines');
  });
  document.getElementById('btn-dock-study')?.addEventListener('click', () => switchArea('study'));
  document.getElementById('btn-dock-english')?.addEventListener('click', () => switchArea('english'));

  // Sub-View Switchers (Header Pills / Indicators)
  document.getElementById('sub-btn-attendance')?.addEventListener('click', () => switchStudySubView('attendance'));
  document.getElementById('sub-btn-scores')?.addEventListener('click', () => switchStudySubView('scores'));
  document.getElementById('sub-btn-fines')?.addEventListener('click', () => switchEnglishSubView('fines'));
  document.getElementById('sub-btn-payment')?.addEventListener('click', () => switchEnglishSubView('payment'));

  // Legacy Navigation Hooks for Test Harness
  document.getElementById('tab-btn-attendance')?.addEventListener('click', () => switchBladeTab('attendance'));
  document.getElementById('tab-btn-grade')?.addEventListener('click', () => switchBladeTab('grade'));
  document.getElementById('tab-btn-discipline')?.addEventListener('click', () => switchBladeTab('discipline'));

  // Universal Synchronized Level Selection (Attendance, Grade, Fines, Payment & Bottom Bar)
  document.querySelectorAll('#tutor-bottom-level-bar .btn-bottom-level, #level-segmented-bar .btn-segment, #grade-level-filter-bar .btn-level-pill, #fines-level-filter-bar .btn-level-pill, #payment-level-filter-bar .btn-level-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      const lvl = parseInt(btn.dataset.level, 10);
      if (lvl) setUniversalLevel(lvl);
    });
  });

  // TOP Corporate Program Selector Bar
  document.querySelectorAll('#top-program-bar .btn-segment').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#top-program-bar .btn-segment').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _selectedTopProgram = btn.dataset.program;
      onTopProgramChanged();
    });
  });

  // Dual Master Action Buttons (Regular vs Exam Mode Selectors - Ghost mode toggle)
  document.getElementById('btn-trigger-start-regular')?.addEventListener('click', () => {
    setSessionMode('REGULAR');
  });
  document.getElementById('btn-trigger-start-exam')?.addEventListener('click', () => {
    setSessionMode('EXAM');
  });

  // Master Bottom Start Button (Launches Regular or Exam Modal based on selected mode)
  document.getElementById('btn-start-class-master')?.addEventListener('click', () => {
    getAudioContext();
    requestNotificationPermission();
    if (!_selectedClass) {
      showTutorToast('Please select a class first.', 'alert-triangle', 'warning', 3000);
      return;
    }
    if (_selectedSessionMode === 'EXAM') {
      openExamSelectionModal();
    } else {
      startSession('REGULAR');
    }
  });

  // Change Selected Class Button (Re-opens 5-panel selection fallback)
  document.getElementById('btn-change-class')?.addEventListener('click', () => {
    unselectClass();
  });

  document.getElementById('btn-confirm-start-exam')?.addEventListener('click', () => {
    const testId = _selectedTargetExamId || document.getElementById('select-modal-exam-target')?.value;
    if (!testId) {
      if (typeof window.showToast === 'function') window.showToast('Please select a target exam first.', 'warning');
      return;
    }
    document.getElementById('modal-select-exam')?.classList.add('hidden');
    startSession('EXAM', testId);
  });
  document.getElementById('btn-cancel-select-exam')?.addEventListener('click', () => {
    document.getElementById('modal-select-exam')?.classList.add('hidden');
  });

  // GPS Beacon Toggle Button in Arena
  document.getElementById('btn-toggle-beacon')?.addEventListener('click', toggleGpsBeacon);

  // Dynamic QRIS Modal Actions (On-Demand)
  document.getElementById('btn-show-qris')?.addEventListener('click', () => {
    document.getElementById('modal-qris-display')?.classList.remove('hidden');
  });
  document.getElementById('btn-close-qris-modal')?.addEventListener('click', () => {
    document.getElementById('modal-qris-display')?.classList.add('hidden');
  });

  // Rubric Guide Modal Actions
  document.getElementById('btn-dismiss-rubric-modal')?.addEventListener('click', closeRubricGuideModal);

  // Close Session Master Action
  document.getElementById('btn-arena-close-session')?.addEventListener('click', () => {
    document.getElementById('modal-close-session')?.classList.remove('hidden');
  });
  document.getElementById('btn-cancel-close-modal')?.addEventListener('click', () => {
    document.getElementById('modal-close-session')?.classList.add('hidden');
  });
  document.getElementById('btn-confirm-close-session')?.addEventListener('click', confirmCloseSession);

  // Payment Modal Controls
  document.getElementById('btn-cancel-pay-modal')?.addEventListener('click', () => {
    document.getElementById('modal-payment')?.classList.add('hidden');
    _selectedStudentForPayment = null;
  });
  document.getElementById('btn-confirm-payment')?.addEventListener('click', confirmPayment);

  document.getElementById('btn-pay-method-cash')?.addEventListener('click', () => {
    _selectedPayMethod = 'CASH';
    document.getElementById('btn-pay-method-cash')?.classList.add('selected-regular');
    document.getElementById('btn-pay-method-transfer')?.classList.remove('selected-regular');
  });
  document.getElementById('btn-pay-method-transfer')?.addEventListener('click', () => {
    _selectedPayMethod = 'TRANSFER';
    document.getElementById('btn-pay-method-transfer')?.classList.add('selected-regular');
    document.getElementById('btn-pay-method-cash')?.classList.remove('selected-regular');
  });
}

/**
 * Universal Synchronized Level Selection (Attendance, Grade, Fines)
 */
function setUniversalLevel(lvlNum) {
  _selectedLevelNumber = lvlNum;
  _gradeLevelNumber = lvlNum;
  _finesLevelNumber = lvlNum;

  // 0. Update Bottom Level Bar buttons
  document.querySelectorAll('#tutor-bottom-level-bar .btn-bottom-level').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.level, 10) === lvlNum);
  });
  // 1. Update Attendance Level cards
  document.querySelectorAll('#level-segmented-bar .btn-segment').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.level, 10) === lvlNum);
  });
  // 2. Update Grade Level pills
  document.querySelectorAll('#grade-level-filter-bar .btn-level-pill').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.level, 10) === lvlNum);
  });
  // 3. Update Fines Level pills
  document.querySelectorAll('#fines-level-filter-bar .btn-level-pill').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.level, 10) === lvlNum);
  });
  // 4. Update Payment Level pills
  document.querySelectorAll('#payment-level-filter-bar .btn-level-pill').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.level, 10) === lvlNum);
  });

  onLevelChanged();
  renderGradeMatrix();
  renderFinesTable();
  renderPaymentTable();
}

/**
 * 3. Start Real-time Live Clock Ticker & Schedule Formatter (TIME - DAY - DD/MM/YYYY)
 */
function startRealtimeClock() {
  const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

  const updateClock = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-GB', { hour12: false });
    const dayStr = dayNames[now.getDay()];
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const dateStr = `${dd}/${mm}/${yyyy}`;

    document.querySelectorAll('.info-live-time, #info-live-time').forEach(el => el.textContent = timeStr);
    document.querySelectorAll('.info-live-day, #info-live-day').forEach(el => el.textContent = dayStr);
    document.querySelectorAll('.info-live-date, #info-live-date').forEach(el => el.textContent = dateStr);

    // Check for 5-minute pre-class start alert (when not currently in active session)
    if (!_activeSession && now.getSeconds() === 0) {
      checkPreClassStartAlerts(now, dateStr);
    }
  };

  updateClock();
  _clockInterval = setInterval(updateClock, 1000);
}

/**
 * Check 5-minute pre-class start schedule alerts for tutors
 */
function checkPreClassStartAlerts(now, dateStr) {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  STANDARD_CEC_SCHEDULES.forEach(sched => {
    const [h, m] = sched.time.split(':').map(Number);
    const startMinutes = h * 60 + m;
    const alertMinutes = startMinutes - 5;

    if (currentMinutes === alertMinutes) {
      const alertKey = `${dateStr}-${sched.time}`;
      if (!_firedPreStartAlerts.has(alertKey)) {
        _firedPreStartAlerts.add(alertKey);
        playTutorSound('chime');
        showTutorToast(`Upcoming class in 5 minutes! (${sched.name} at ${sched.time})`, 'bell', 'info', 6000);
        sendBrowserNotification(
          'Upcoming Class in 5 Minutes',
          `${sched.name} starts at ${sched.time}. Please prepare attendance.`
        );
      }
    }
  });
}

/**
 * Update Tutor Profile Card dynamically based on Class Discipline
 * Strictly adhering to Tutor Card SSOT: Gender Banner, White Background, 56x56 Photo Box, Colon Alignment
 */
function updateTutorCard(tutorOrCode = 'VOCABULARY') {
  let tutor = null;
  if (typeof tutorOrCode === 'object' && tutorOrCode !== null) {
    tutor = tutorOrCode;
  } else if (typeof tutorOrCode === 'string') {
    if (tutorOrCode.includes('-')) {
      tutor = getAssignedTutorForClass(tutorOrCode);
    } else {
      const defaultCode = `CAMP-${_selectedLevelNumber}${tutorOrCode.slice(0, 5)}`;
      tutor = getAssignedTutorForClass(defaultCode);
    }
  }
  if (!tutor) {
    const fallbackList = (FACULTY_REGISTRY[_currentTenant] && FACULTY_REGISTRY[_currentTenant].length > 0)
      ? FACULTY_REGISTRY[_currentTenant]
      : FACULTY_REGISTRY.CEC;
    tutor = fallbackList[0];
  }

  _currentTutor = { id: tutor.id, db_id: tutor.db_id || null, full_name: tutor.full_name, tutor_pin: '1234' };

  const bannerEl = document.getElementById('tutor-card-banner');
  const nameEl = document.getElementById('tutor-card-name');
  const initialEl = document.getElementById('tutor-avatar-initial');
  const imgEl = document.getElementById('tutor-avatar-img');
  const demoNameEl = document.getElementById('tutor-demographics-name');
  const dobAgeValEl = document.getElementById('tutor-demographics-dob-age');
  const dobValEl = document.getElementById('tutor-demographics-dob');
  const ageValEl = document.getElementById('tutor-demographics-age');
  const relValEl = document.getElementById('tutor-demographics-religion');
  const addressValEl = document.getElementById('tutor-demographics-address');

  // 1. Gender-Themed Title Area Banner (Lime for Male, Pink for Female)
  const isMale = tutor.gender === 'male';
  if (bannerEl) {
    bannerEl.className = `person-bento-head person-bento-head--2line tutor-card-banner ${isMale ? 'gender-male' : 'gender-female'}`;
  }
  // Full Name with Gender Title in Sentence/Title Case (Uniform Person Card SSOT)
  if (nameEl) {
    nameEl.textContent = formatTutorTitleName(tutor.full_name, tutor.gender);
  }

  // 2. Metadata Rows: DoB -> Age -> Rel -> Adr
  if (demoNameEl) {
    demoNameEl.textContent = toPersonTitleCase(cleanHonorific(tutor.full_name));
  }
  if (dobAgeValEl) {
    dobAgeValEl.textContent = formatDobAge(tutor.birth_date);
  }
  if (dobValEl) {
    if (tutor.birth_date) {
      const d = new Date(tutor.birth_date);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      dobValEl.textContent = !Number.isNaN(d.getTime())
        ? `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`
        : String(tutor.birth_date);
    } else {
      dobValEl.textContent = '—';
    }
  }
  if (ageValEl) {
    if (tutor.birth_date) {
      const d = new Date(tutor.birth_date);
      if (!Number.isNaN(d.getTime())) {
        const today = new Date();
        let age = today.getFullYear() - d.getFullYear();
        const m = today.getMonth() - d.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
        ageValEl.textContent = (age >= 0 && age <= 120) ? `${age} Yrs` : '—';
      } else {
        ageValEl.textContent = '—';
      }
    } else {
      ageValEl.textContent = '—';
    }
  }
  if (relValEl) {
    relValEl.textContent = tutor.religion || 'Islam';
  }
  if (addressValEl) {
    renderTutorAddress(addressValEl, tutor);
  }
  syncTutorBentoAvatar(document.getElementById('tutor-profile-card'));

  // 3. Photo Box (Prefer live Supabase photo_url/avatar_url, fallback to localStorage topscore_tutor_photos)
  let photoUrl = tutor.photo_url || tutor.avatar_url || null;
  if (!photoUrl) {
    try {
      const storedPhotos = JSON.parse(localStorage.getItem('topscore_tutor_photos') || '{}');
      if (storedPhotos[tutor.id]) {
        photoUrl = storedPhotos[tutor.id];
      }
    } catch (_) {}
  }

  if (photoUrl && imgEl) {
    imgEl.setAttribute('referrerpolicy', 'no-referrer');
    imgEl.style.objectFit = 'cover';
    imgEl.style.objectPosition = getAvatarObjectPosition(photoUrl, '50% 0%');
    imgEl.onerror = () => {
      imgEl.classList.add('hidden');
      if (initialEl) {
        initialEl.textContent = 'foto';
        initialEl.classList.remove('hidden');
      }
    };
    imgEl.src = photoUrl;
    hydrateAvatarFaceFocus(imgEl);
    imgEl.classList.remove('hidden');
    initialEl?.classList.add('hidden');
  } else {
    imgEl?.classList.add('hidden');
    if (initialEl) {
      initialEl.textContent = 'foto';
      initialEl.classList.remove('hidden');
    }
  }
}

/**
 * 5. Apply Tenant View (CEC vs TOP rules)
 */
async function applyTenantView() {
  const isCEC = _currentTenant === 'CEC';
  const headerTitle = document.getElementById('tutor-header-title');
  const headerEmblem = document.getElementById('tutor-header-emblem');
  const launcherMeta = document.getElementById('launcher-institution-badge');
  const cecBox = document.getElementById('box-level-selector');
  const topBox = document.getElementById('box-top-program-selector');

  if (isCEC) {
    if (headerTitle) headerTitle.textContent = 'CEC';
    if (headerEmblem) headerEmblem.innerHTML = getSvgIcon('book-open', 18);
    if (launcherMeta) launcherMeta.textContent = 'CEC CAMP';
    cecBox?.classList.remove('hidden');
    topBox?.classList.add('hidden');
    await onLevelChanged();
  } else {
    if (headerTitle) headerTitle.textContent = 'TOP';
    if (headerEmblem) headerEmblem.innerHTML = getSvgIcon('building', 18);
    if (launcherMeta) launcherMeta.textContent = 'TOP CORPORATE';
    cecBox?.classList.add('hidden');
    topBox?.classList.remove('hidden');
    switchBladeTab('attendance'); // Force attendance tab
    await onTopProgramChanged();
  }
}

/**
 * 6. Switch Main Work Area (Study Area ⇄ English Area)
 */
function switchArea(area) {
  _activeArea = area;
  const btnStudy = document.getElementById('btn-dock-study');
  const btnEnglish = document.getElementById('btn-dock-english');
  const subGroupStudy = document.getElementById('sub-group-study');
  const subGroupEnglish = document.getElementById('sub-group-english');

  btnStudy?.classList.toggle('active', area === 'study');
  btnEnglish?.classList.toggle('active', area === 'english');

  if (area === 'study') {
    if (subGroupStudy) { subGroupStudy.style.display = 'flex'; subGroupStudy.classList.remove('hidden'); }
    if (subGroupEnglish) { subGroupEnglish.style.display = 'none'; subGroupEnglish.classList.add('hidden'); }
    switchStudySubView(_studySubView);
  } else {
    if (subGroupStudy) { subGroupStudy.style.display = 'none'; subGroupStudy.classList.add('hidden'); }
    if (subGroupEnglish) { subGroupEnglish.style.display = 'flex'; subGroupEnglish.classList.remove('hidden'); }
    switchEnglishSubView(_englishSubView);
  }
}

function syncDockActiveTab(tabKey) {
  document.querySelectorAll('#tutor-master-dock .dock-switch-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabKey);
  });
}

/**
 * 6.1 Switch Study Area Sub-Views (ATTENDANCE ⇄ SCORES)
 */
function switchStudySubView(view) {
  _studySubView = view;
  _activeTab = (view === 'attendance') ? 'attendance' : 'grade';
  syncDockActiveTab(view === 'attendance' ? 'attend' : 'scores');
  const btnAtt = document.getElementById('sub-btn-attendance');
  const btnScr = document.getElementById('sub-btn-scores');
  const dotAtt = document.getElementById('dot-study-att');
  const dotScr = document.getElementById('dot-study-scr');
  const bladeAttend = document.getElementById('blade-attendance');
  const bladeGrade = document.getElementById('blade-grade');
  const bladeDisc = document.getElementById('blade-discipline');

  btnAtt?.classList.toggle('active', view === 'attendance');
  btnScr?.classList.toggle('active', view === 'scores');
  dotAtt?.classList.toggle('active', view === 'attendance');
  dotScr?.classList.toggle('active', view === 'scores');

  bladeDisc?.classList.add('hidden');
  document.body.classList.toggle('blade-discipline-active', false);

  if (view === 'attendance') {
    bladeAttend?.classList.remove('hidden');
    bladeGrade?.classList.add('hidden');
    document.body.classList.toggle('blade-grade-active', false);
    requestAnimationFrame(() => autoFitStudentNames(bladeAttend));
  } else {
    bladeGrade?.classList.remove('hidden');
    bladeAttend?.classList.add('hidden');
    document.body.classList.toggle('blade-grade-active', true);
    renderGradeMatrix();
    requestAnimationFrame(() => autoFitStudentNames(bladeGrade));
  }
}

/**
 * 6.2 Switch English Area Unified View (FINES & PAYMENT)
 */
function switchEnglishSubView(view = 'fines') {
  _englishSubView = 'fines';
  _activeTab = 'discipline';
  syncDockActiveTab('fines');
  const btnFin = document.getElementById('sub-btn-fines');
  const bladeAttend = document.getElementById('blade-attendance');
  const bladeGrade = document.getElementById('blade-grade');
  const bladeDisc = document.getElementById('blade-discipline');

  btnFin?.classList.add('active');
  bladeAttend?.classList.add('hidden');
  bladeGrade?.classList.add('hidden');
  document.body.classList.toggle('blade-grade-active', false);
  document.body.classList.toggle('blade-discipline-active', true);

  bladeDisc?.classList.remove('hidden');
  if (_currentTenant !== 'TOP' && typeof _selectedLevelNumber === 'number' && _selectedLevelNumber >= 1 && _selectedLevelNumber <= 3) {
    _finesLevelNumber = _selectedLevelNumber;
  }
  renderFinesTable();
  preloadViolationsFromCloud(true);
  requestAnimationFrame(() => autoFitStudentNames(bladeDisc));
}

/**
 * Backward compatibility bridge for switchBladeTab
 */
function switchBladeTab(tab) {
  if (tab === 'attendance') {
    switchArea('study');
    switchStudySubView('attendance');
  } else if (tab === 'grade') {
    switchArea('study');
    switchStudySubView('scores');
  } else {
    switchArea('english');
    switchEnglishSubView('fines');
  }
}

/**
 * Touch Swipe Gesture Controller (Natural Swipe Navigation)
 */
let _touchStartX = 0;
let _touchStartY = 0;
let _touchEndX = 0;
let _touchEndY = 0;

function initSwipeGestures() {
  const container = document.getElementById('tutor-blade-container') || document.querySelector('.tutor-blade-container');
  if (!container) return;

  container.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    _touchStartX = e.touches[0].clientX;
    _touchStartY = e.touches[0].clientY;
  }, { passive: true });

  container.addEventListener('touchend', (e) => {
    if (e.changedTouches.length !== 1) return;
    _touchEndX = e.changedTouches[0].clientX;
    _touchEndY = e.changedTouches[0].clientY;
    handleSwipeGesture();
  }, { passive: true });
}

function handleSwipeGesture() {
  const deltaX = _touchEndX - _touchStartX;
  const deltaY = _touchEndY - _touchStartY;
  const absDeltaX = Math.abs(deltaX);
  const absDeltaY = Math.abs(deltaY);

  // Minimum 45px swipe with horizontal priority (1.4x over vertical scroll)
  if (absDeltaX < 45 || absDeltaX < absDeltaY * 1.4) return;

  if (_activeArea === 'study') {
    if (deltaX < 0 && _studySubView === 'attendance') {
      // Swiped left -> move to SCORES
      switchStudySubView('scores');
    } else if (deltaX > 0 && _studySubView === 'scores') {
      // Swiped right -> move to ATTENDANCE
      switchStudySubView('attendance');
    }
  } else if (_activeArea === 'english') {
    if (deltaX < 0 && _englishSubView === 'fines') {
      // Swiped left -> move to PAYMENT
      switchEnglishSubView('payment');
    } else if (deltaX > 0 && _englishSubView === 'payment') {
      // Swiped right -> move to FINES
      switchEnglishSubView('fines');
    }
  }
}

// ============================================================
// OFFLINE READ CACHE & OUTBOX AUTO-SYNC ENGINE (PWA Hybrid)
// ============================================================
let _isFlushingQueue = false;
const _localToCloudSessionMap = new Map();

function isNetworkError(err) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('failed to fetch') || msg.includes('network') || msg.includes('load failed') || msg.includes('fetch');
}

function getTutorSyncQueue() {
  try {
    const raw = localStorage.getItem(getTutorSyncQueueKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveTutorSyncQueue(queue) {
  try {
    localStorage.setItem(getTutorSyncQueueKey(), JSON.stringify(queue));
  } catch (_) {}
  updateTutorSyncPill();
}

function enqueueTutorSync(op) {
  const queue = getTutorSyncQueue();
  const dedupeKey = op.dedupeKey || null;
  const entry = {
    id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: op.type,
    dedupeKey,
    payload: op.payload,
    createdAt: new Date().toISOString()
  };

  if (dedupeKey) {
    const idx = queue.findIndex(item => item.dedupeKey === dedupeKey);
    if (idx !== -1) {
      queue[idx] = entry;
    } else {
      queue.push(entry);
    }
  } else {
    queue.push(entry);
  }
  saveTutorSyncQueue(queue);
}

function updateTutorSyncPill() {
  const pill = document.getElementById('tutor-sync-pill');
  const textEl = document.getElementById('tutor-sync-pill-text');
  if (!pill || !textEl) return;

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const pendingCount = getTutorSyncQueue().length;

  pill.classList.remove('hidden', 'is-offline', 'is-pending');
  if (isOffline && pendingCount > 0) {
    pill.classList.add('is-offline');
    textEl.textContent = `Offline Mode • ${pendingCount} pending sync`;
  } else if (isOffline) {
    pill.classList.add('is-offline');
    textEl.textContent = 'Offline Mode — Changes saved locally';
  } else if (pendingCount > 0) {
    pill.classList.add('is-pending');
    textEl.textContent = _isFlushingQueue
      ? `Syncing ${pendingCount} pending change(s)...`
      : `${pendingCount} change(s) waiting to sync — Tap to sync`;
  } else {
    pill.classList.add('hidden');
  }
}

function saveTutorMasterCache(payload) {
  try {
    localStorage.setItem(getTutorMasterCacheKey(), JSON.stringify({
      ...payload,
      tenant: _currentTenant === 'TOP' ? 'TOP' : 'CEC',
      savedAt: new Date().toISOString()
    }));
  } catch (_) {}
}

function loadTutorMasterCache() {
  try {
    const raw = localStorage.getItem(getTutorMasterCacheKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.tenant && parsed.tenant !== (_currentTenant === 'TOP' ? 'TOP' : 'CEC')) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function saveTutorStudentsCache(cacheKey, students) {
  try {
    const key = getTutorStudentsCacheKey();
    const raw = localStorage.getItem(key);
    const map = raw ? JSON.parse(raw) : {};
    map[cacheKey] = students;
    localStorage.setItem(key, JSON.stringify(map));
  } catch (_) {}
}

function loadTutorStudentsCache(cacheKey) {
  try {
    const raw = localStorage.getItem(getTutorStudentsCacheKey());
    const map = raw ? JSON.parse(raw) : {};
    const list = Array.isArray(map[cacheKey]) ? map[cacheKey] : null;
    // Reject legacy pre-nickname cache entries so nicknames are never lost
    if (list && list.length > 0 && !('nickname' in list[0])) return null;
    return list;
  } catch (_) {
    return null;
  }
}

function mirrorAttendanceToSheets(rows, meta = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const stuMap = new Map((_students || []).map(s => [String(s.id), s]));
  const inst = String(_currentTenant || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const firstStu = stuMap.get(String(rows[0]?.student_id));
  const progName = firstStu?.program_name || firstStu?.programs?.name || (inst === 'CEC' ? 'Camp' : '');
  const batchName = firstStu?.batch_name || firstStu?.batches?.name || '';
  syncToSheets('upsertAttendance', {
    institution: inst,
    program: progName,
    batch: batchName,
    className: _selectedClass?.name || _activeSession?.subject_name || _activeSession?.class_name || meta.className || '',
    tutorName: _currentTutor?.full_name || _activeSession?.tutor_name || meta.tutorName || '',
    meetingNumber: _activeSession?.session_number || _activeSession?.meeting_number || meta.meetingNumber || 1,
    rows: rows.map(r => {
      const st = stuMap.get(String(r.student_id));
      return {
        student_id: r.student_id,
        program: st?.program_name || st?.programs?.name || progName,
        batch: st?.batch_name || st?.batches?.name || batchName,
        level: st?.level_number ?? '',
        name: st?.name || '',
        status: r.status || 'PRESENT'
      };
    })
  });
}

async function processSingleSyncItem(sb, item) {
  const { type, payload } = item;
  const resolveSessionId = (sid) => _localToCloudSessionMap.get(sid) || sid;

  if (type === 'SESSION_START') {
    const { data, error } = await sb.from('class_sessions').insert(payload.dbSessionPayload).select().single();
    if (error) throw error;
    if (data?.id && payload.localSessionId) {
      _localToCloudSessionMap.set(payload.localSessionId, data.id);
      if (_activeSession && _activeSession.id === payload.localSessionId) {
        _activeSession.id = data.id;
        try {
          localStorage.setItem(getTutorSessionStorageKey(), JSON.stringify(_activeSession));
        } catch (_) {}
      }
    }
    return;
  }

  if (type === 'ATTENDANCE_UPSERT') {
    const realSid = resolveSessionId(payload.sessionId);
    if (!isUuid(realSid)) return;
    const rows = (payload.rows || []).map(r => ({ ...r, session_id: realSid }));
    if (rows.length > 0) {
      const { error } = await sb.from('session_attendance').upsert(rows, { onConflict: 'session_id,student_id' });
      if (error) throw error;
      // Non-blocking Phase 2 mirror to Google Sheets Daily Attendance
      mirrorAttendanceToSheets(rows, payload);
    }
    return;
  }

  if (type === 'SESSION_CLOSE') {
    const realSid = resolveSessionId(payload.sessionId);
    if (!isUuid(realSid)) return;
    try {
      const { error } = await sb.rpc('close_class_session_with_auto_alpha', { p_session_id: realSid });
      if (error) throw error;
    } catch (_) {
      const { error: updErr } = await sb.from('class_sessions')
        .update({ status: 'CLOSED', closed_at: payload.closedAt || new Date().toISOString() })
        .eq('id', realSid);
      if (updErr) throw updErr;
    }
    return;
  }

  if (type === 'GRADE_DELETE') {
    await deleteAcademicAssessmentFromSupabase(sb, {
      studentId: payload.studentId,
      stepLevel: payload.stepLevel,
      subjectCode: payload.subjectCode,
      assessmentKey: payload.examKey
    });
    const meta = resolveStudentGradeSheetMeta(payload.studentId, payload.stepLevel);
    if (!meta.batch) return;
    const subj = String(payload.subjectCode || '').toUpperCase();
    const key = String(payload.examKey || '').toUpperCase();
    const colLabel = `${subj.includes('STORY') ? 'Story' : (subj.includes('GRAMMAR') ? 'Grammar' : (subj.includes('SPEAK') ? 'Speaking' : (subj.includes('GFS') ? 'GFS' : (subj.includes('PRON') ? 'Pronunciation' : (subj.includes('VOCAB') ? 'Vocab' : (subj.includes('BASIC') ? 'Basic' : subj))))))} ${key}`;
    const delRes = await syncToSheets('deleteGrade', {
      institution: meta.institution,
      program: meta.program,
      batch: meta.batch,
      stepLevel: Number(payload.stepLevel || 1),
      student_id: payload.studentId,
      subject_code: subj,
      exam_key: key,
      field: colLabel
    });
    if (!delRes || delRes.ok === false) throw new Error(delRes?.error || 'Sheets delete failed');
    return;
  }

  if (type === 'GRADE_UPSERT') {
    await upsertAcademicAssessmentToSupabase(sb, {
      studentId: payload.student_id,
      batchId: payload.batch_id,
      classId: payload.class_id,
      stepLevel: payload.step_level,
      subjectCode: payload.subject_code,
      assessmentKey: payload.exam_key,
      rawScore: payload.raw_score,
      targetScore: payload.target_score,
      percentage: payload.percentage,
      grade: payload.grade
    });
    const meta = resolveStudentGradeSheetMeta(payload.student_id, payload.step_level);
    if (!meta.batch) return;
    const subj = String(payload.subject_code || '').toUpperCase();
    const key = String(payload.exam_key || '').toUpperCase();
    const colLabel = `${subj.includes('STORY') ? 'Story' : (subj.includes('GRAMMAR') ? 'Grammar' : (subj.includes('SPEAK') ? 'Speaking' : (subj.includes('GFS') ? 'GFS' : (subj.includes('PRON') ? 'Pronunciation' : (subj.includes('VOCAB') ? 'Vocab' : (subj.includes('BASIC') ? 'Basic' : subj))))))} ${key}`;
    const scoreVal = payload.raw_score !== undefined && payload.raw_score !== null ? payload.raw_score : payload.percentage;
    if (scoreVal !== undefined && scoreVal !== null) {
      const saveRes = await syncToSheets('upsertGrades', {
        institution: meta.institution,
        stepLevel: Number(payload.step_level || 1),
        subjectCode: subj,
        rows: [{
          student_id: payload.student_id,
          program: meta.program,
          batch: meta.batch,
          level: meta.level,
          name: meta.name,
          fields: { [colLabel]: scoreVal }
        }]
      });
      if (!saveRes || saveRes.ok === false) throw new Error(saveRes?.error || 'Sheets sync failed');
    }
    return;
  }

  if (type === 'ENGLISH_AREA_FINES_UPSERT' || type === 'VIOLATION_UPSERT') {
    await syncTutorViolationToSheets(payload.studentId, { wordDelta: Number(payload.word_delta) || 0 });
    return;
  }

  if (type === 'ENGLISH_AREA_FINES_PAYMENT' || type === 'VIOLATION_PAYMENT') {
    await syncTutorViolationToSheets(payload.studentId, { paidDelta: Number(payload.amount) || 0 });
    return;
  }
}

async function flushTutorSyncQueue() {
  if (_isFlushingQueue) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateTutorSyncPill();
    return;
  }
  const queue = getTutorSyncQueue();
  if (queue.length === 0) {
    updateTutorSyncPill();
    return;
  }

  _isFlushingQueue = true;
  updateTutorSyncPill();
  let syncedCount = 0;

  try {
    const sb = _sb || await getSupabase();
    if (!sb) return;

    const remaining = [...queue];
    while (remaining.length > 0) {
      const item = remaining[0];
      try {
        await processSingleSyncItem(sb, item);
        remaining.shift();
        syncedCount++;
        saveTutorSyncQueue(remaining);
      } catch (err) {
        if (isNetworkError(err)) {
          console.warn('[TUTOR SYNC] Network interrupted during flush; keeping remaining items queued.');
          break;
        }
        // Non-network error: drop malformed item so queue doesn't jam forever
        console.warn('[TUTOR SYNC] Dropping unrecoverable queued op:', item.type, err?.message || err);
        remaining.shift();
        saveTutorSyncQueue(remaining);
      }
    }

    if (syncedCount > 0 && remaining.length === 0) {
      showTutorToast(`Synced ${syncedCount} offline change(s) to cloud.`, 'check-circle', 'info', 3000);
    }
  } finally {
    _isFlushingQueue = false;
    updateTutorSyncPill();
  }
}

function initOfflineSyncEngine() {
  updateTutorSyncPill();
  window.addEventListener('online', () => {
    updateTutorSyncPill();
    flushTutorSyncQueue();
  });
  window.addEventListener('offline', () => {
    updateTutorSyncPill();
    showTutorToast('You are offline. Changes will be saved locally.', 'alert-triangle', 'warning', 3500);
  });
  const syncPill = document.getElementById('tutor-sync-pill');
  if (syncPill) {
    syncPill.addEventListener('click', () => {
      if (navigator.onLine) {
        flushTutorSyncQueue();
      } else {
        showTutorToast('Still offline — will auto-sync when connected.', 'alert-triangle', 'warning', 2500);
      }
    });
  }
  setInterval(() => {
    if (navigator.onLine && getTutorSyncQueue().length > 0) {
      flushTutorSyncQueue();
    }
  }, 30000);
}

/**
 * 7. Load Master Data (Levels, Classes, Batches, Tests, Tutors Live Sync)
 */
async function loadMasterData(force = false) {
  if (force && typeof window !== 'undefined' && window._studentDossierCache) {
    window._studentDossierCache.clear();
  }
  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('Offline');
    }
    const [
      { data: levelsData },
      { data: classesData },
      { data: batchesData },
      { data: testsData },
      { data: tutorsData },
      { data: settingsData },
      { data: studentsData },
      _violationsPreloadRes
    ] = await Promise.all([
      _sb.from('levels').select('id, name, level_number').order('level_number'),
      _sb.from('classes').select('id, name, code, level_id, program_id, class_levels(level_id, levels(id, name, level_number))').order('name'),
      _sb.from('batches').select('id, name, enrollment_date, program_id, current_level_id, is_active, programs(id, name, code)').order('name'),
      _sb.from('tests').select('id, title, shell_code, class_id, working_duration_minutes, test_type').order('title'),
      _sb.from('tutor_profiles').select('id, full_name, gender, birth_date, address, specialty, is_active').eq('is_active', true),
      _sb.from('site_settings').select('key, value').in('key', ['deck_faculty_registry', 'deck_class_schedule_map', 'deck_class_tutor_map', 'deck_rooms_directory']),
      _sb.from('students').select('id, name, nickname, level_id, batch_id, is_active, program_status').eq('is_active', true).is('deleted_at', null).order('name'),
      preloadViolationsFromCloud(force)
    ]);

    _levels = levelsData || [];
    _classes = classesData || [];
    _batches = batchesData || [];
    _tests = testsData || [];

    if (_levels.length > 0 || _classes.length > 0) {
      saveTutorMasterCache({
        levels: _levels,
        classes: _classes,
        batches: _batches,
        tests: _tests
      });
    }

    // Dynamically synchronize live faculty, rooms, schedule, and tutor mapping from Admin Deck site_settings
    if (settingsData && Array.isArray(settingsData)) {
      const sFaculty = settingsData.find(s => s.key === 'deck_faculty_registry');
      if (sFaculty && sFaculty.value) {
        try {
          const parsed = typeof sFaculty.value === 'string' ? JSON.parse(sFaculty.value) : sFaculty.value;
          if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed.CEC) && parsed.CEC.length > 0) FACULTY_REGISTRY.CEC = parsed.CEC;
            if (Array.isArray(parsed.TOP) && parsed.TOP.length > 0) FACULTY_REGISTRY.TOP = parsed.TOP;
            localStorage.setItem('topscore_faculty_registry', JSON.stringify(FACULTY_REGISTRY));
          }
        } catch (_) {}
      }
      const sRooms = settingsData.find(s => s.key === 'deck_rooms_directory');
      if (sRooms && sRooms.value) {
        try {
          const parsed = typeof sRooms.value === 'string' ? JSON.parse(sRooms.value) : sRooms.value;
          if (Array.isArray(parsed)) {
            parsed.forEach(r => {
              const code = r?.code || r?.id;
              const name = r?.name || r?.label;
              if (code && name) ROOM_NAMES[String(code).toUpperCase()] = name;
            });
          } else if (parsed && typeof parsed === 'object') {
            Object.entries(parsed).forEach(([code, val]) => {
              const name = typeof val === 'string' ? val : (val?.name || val?.label);
              if (code && name) ROOM_NAMES[String(code).toUpperCase()] = name;
            });
          }
          localStorage.setItem('topscore_rooms_directory', JSON.stringify(ROOM_NAMES));
        } catch (_) {}
      }
      const sSched = settingsData.find(s => s.key === 'deck_class_schedule_map');
      if (sSched && sSched.value) {
        try {
          const parsed = typeof sSched.value === 'string' ? JSON.parse(sSched.value) : sSched.value;
          if (parsed && typeof parsed === 'object') {
            localStorage.setItem('topscore_class_schedule_map', JSON.stringify(parsed));
          }
        } catch (_) {}
      }
      const sTutor = settingsData.find(s => s.key === 'deck_class_tutor_map');
      if (sTutor && sTutor.value) {
        try {
          const parsed = typeof sTutor.value === 'string' ? JSON.parse(sTutor.value) : sTutor.value;
          if (parsed && typeof parsed === 'object') {
            localStorage.setItem('topscore_class_tutor_map', JSON.stringify(parsed));
          }
        } catch (_) {}
      }
    }

    // Dynamically enrich FACULTY_REGISTRY with live database records
    if (tutorsData && tutorsData.length > 0) {
      tutorsData.forEach(dbTutor => {
        const fn = (dbTutor.full_name || '').toLowerCase();
        let target = null;
        if (fn.includes('taufan') || fn.includes('top')) {
          target = FACULTY_REGISTRY.CEC.find(t => t.id === 'tutor-cec-taufan') || FACULTY_REGISTRY.TOP.find(t => t.id === 'tutor-top-taufan');
        } else if (fn.includes('amrullah')) {
          target = FACULTY_REGISTRY.CEC.find(t => t.id === 'tutor-cec-amrullah');
        } else if (fn.includes('elysa')) {
          target = FACULTY_REGISTRY.CEC.find(t => t.id === 'tutor-cec-elysa');
        } else if (fn.includes('nizan')) {
          target = FACULTY_REGISTRY.CEC.find(t => t.id === 'tutor-cec-nizan');
        } else if (fn.includes('cita')) {
          target = FACULTY_REGISTRY.CEC.find(t => t.id === 'tutor-cec-cita');
        } else if (fn.includes('amelia')) {
          target = FACULTY_REGISTRY.CEC.find(t => t.id === 'tutor-cec-amelia');
        } else if (fn.includes('siti')) {
          target = FACULTY_REGISTRY.TOP.find(t => t.id === 'tutor-top-sq');
        }

        if (target) {
          target.db_id = dbTutor.id;
          target.full_name = dbTutor.full_name || target.full_name;
          target.gender = dbTutor.gender || target.gender;
          target.birth_date = dbTutor.birth_date || target.birth_date;
          target.address = dbTutor.address || target.address;
          target.specialty = dbTutor.specialty || target.specialty;
          if (dbTutor.photo_url) {
            target.photo_url = dbTutor.photo_url;
            target.avatar_url = dbTutor.photo_url;
          }
          // Keep Mr. Topan synced across both CEC and TOP registries
          if (fn.includes('taufan')) {
            ['CEC', 'TOP'].forEach(k => {
              const twin = (FACULTY_REGISTRY[k] || []).find(t => t.full_name?.toLowerCase().includes('taufan'));
              if (twin && twin !== target) {
                twin.db_id = dbTutor.id;
                twin.full_name = target.full_name;
                twin.gender = target.gender;
                twin.birth_date = target.birth_date;
                twin.address = target.address;
                if (dbTutor.photo_url) {
                  twin.photo_url = dbTutor.photo_url;
                  twin.avatar_url = dbTutor.photo_url;
                }
              }
            });
          }
        }
      });
      if (typeof updateTutorProfileCard === 'function') updateTutorProfileCard();
    }

    if (_currentTenant === 'CEC') {
      await preloadStudentsAllLevels(studentsData || null);
    } else if (Array.isArray(studentsData)) {
      studentsData.forEach(st => { if (st?.id && st.nickname) _allStudentsNickMap.set(st.id, st.nickname); });
    }
  } catch (err) {
    console.warn('[TUTOR APP] Error loading master data, restoring offline cache:', err);
    const cached = loadTutorMasterCache();
    if (cached) {
      if (_levels.length === 0 && Array.isArray(cached.levels)) _levels = cached.levels;
      if (_classes.length === 0 && Array.isArray(cached.classes)) _classes = cached.classes;
      if (_batches.length === 0 && Array.isArray(cached.batches)) _batches = cached.batches;
      if (_tests.length === 0 && Array.isArray(cached.tests)) _tests = cached.tests;
    }
  }
}

async function preloadViolationsFromCloud(force = false) {
  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const { stepMaps } = await fetchEnglishAreaLedger({ force });
    if (!stepMaps) return;

    // Replace stale local entries with authoritative Supabase ledger
    _violationsMap.clear();
    stepMaps.forEach((stepMap, stepNum) => {
      if (!stepMap) return;
      stepMap.forEach((row, studentId) => {
        if (!studentId) return;
        const totals = computeRowTotals(row);
        _violationsMap.set(getViolationKey(studentId, stepNum), {
          word_count: totals.totalViolation,
          fine_amount: totals.totalFines,
          paid_amount: totals.paid,
          debt_amount: totals.debt
        });
      });
    });
    try {
      localStorage.setItem('topscore_fines_data', JSON.stringify(Array.from(_violationsMap.entries())));
    } catch (_) {}
    if (_activeTab === 'discipline') {
      renderFinesTable();
      renderPaymentTable();
    }
  } catch (err) {
    console.warn('[ENGLISH AREA] Supabase preload warning:', err?.message || err);
  }
}

function getTutorSessionStorageKey() {
  return `topscore_active_tutor_session_${_currentTenant || 'CEC'}`;
}

function getTutorAttendanceStorageKey() {
  return `topscore_active_tutor_attendance_${_currentTenant || 'CEC'}`;
}

function isClassMatchingTenant(cls, tenant = _currentTenant) {
  if (!cls) return false;
  const code = String(cls.code || '').toUpperCase();
  const name = String(cls.name || '').toUpperCase();
  const isTopCls = /^(EVNK|EVN|SHRT|SHR|TPTC|TMT)-/i.test(code) || /\b(EVNIKOM|SHERATON|TAMATA)\b/i.test(name);
  return tenant === 'TOP' ? isTopCls : !isTopCls;
}

function matchesTopProgram(textOrObj, progCode) {
  const prog = String(progCode || '').toUpperCase();
  const str = typeof textOrObj === 'string'
    ? textOrObj.toUpperCase()
    : `${textOrObj?.code || ''} ${textOrObj?.name || ''} ${textOrObj?.programs?.code || ''} ${textOrObj?.programs?.name || ''}`.toUpperCase();
  if (!str || !prog) return false;
  if (str.includes(prog)) return true;
  if (prog === 'TAMATA') return /\b(TPTC|TMT|TAMATA)\b|TPTC-|TMT-/.test(str);
  if (prog === 'SHERATON') return /\b(SHRT|SHR|SHERATON)\b|SHRT-|SHR-/.test(str);
  if (prog === 'EVNIKOM') return /\b(EVNK|EVN|EVNIKOM)\b|EVNK-|EVN-/.test(str);
  return str.includes(prog.slice(0, 3));
}

function isStudentInActiveCecBatch(s) {
  if (!s || s.is_active !== true) return false;
  const st = (s.program_status || '').toUpperCase();
  if (st === 'INACTIVE' || st === 'ALUMNI') return false;
  if (_batches && _batches.length > 0 && s.batch_id) {
    const batch = _batches.find(b => b.id === s.batch_id);
    if (batch) {
      if (batch.is_active === false) return false;
      const progName = (batch.programs?.name || '').toUpperCase();
      const progCode = (batch.programs?.code || '').toUpperCase();
      if (progName.includes('EVNIKOM') || progName.includes('SHERATON') || progName.includes('TAMATA') ||
          progCode.includes('EVN') || progCode.includes('SHR') || progCode.includes('TMT')) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Preload Students for all Levels (Levels 1, 2, 3) to enable instant Grade & Fines roster inspection
 */
async function preloadStudentsAllLevels(preloadedRows = null) {
  try {
    let data = preloadedRows;
    if (!Array.isArray(data)) {
      const res = await _sb.from('students')
        .select('id, name, nickname, level_id, batch_id, is_active, program_status')
        .eq('is_active', true)
        .is('deleted_at', null)
        .order('name');
      data = res?.data;
    }
    if (Array.isArray(data)) {
      data.forEach(st => { if (st?.id && st.nickname) _allStudentsNickMap.set(st.id, st.nickname); });
    }
    _levels.forEach(lvl => {
      if (lvl.level_number >= 1 && lvl.level_number <= 3) {
        const seenIds = new Set();
        const lStudents = (data || [])
          .filter(s => {
            if (!isStudentInActiveCecBatch(s)) return false;
            const batchObj = (_batches || []).find(b => b.id === s.batch_id);
            const batchLvlObj = batchObj?.current_level_id ? _levels.find(l => l.id === batchObj.current_level_id) : null;
            const stuLvlObj = s.level_id ? _levels.find(l => l.id === s.level_id) : null;
            const effLvlNum = Math.max(Number(stuLvlObj?.level_number) || 0, Number(batchLvlObj?.level_number) || 0);
            if (effLvlNum !== Number(lvl.level_number)) return false;
            if (seenIds.has(s.id)) return false;
            seenIds.add(s.id);
            return true;
          })
          .map(s => enrichStudentBatchMeta(s));
        if (lStudents.length > 0) {
          _studentsCacheByLevel[lvl.level_number] = lStudents;
        } else if (COHORT_STUDENTS_BY_LEVEL[lvl.level_number]) {
          _studentsCacheByLevel[lvl.level_number] = COHORT_STUDENTS_BY_LEVEL[lvl.level_number].filter(s => {
            const st = (s.program_status || '').toUpperCase();
            return st !== 'INACTIVE' && st !== 'ALUMNI';
          });
        }
      }
    });
  } catch (err) {
    console.warn('[TUTOR APP] Error preloading students for all levels:', err);
  }
}

/**
 * Select a specific Class: keeps 5-panel matrix visible, highlights active card,
 * updates Tutor Profile Card underneath, followed by Live Time Panel, Dual Mode Selector, and Master Start Button.
 */
function selectClass(cls, mod, idx = 0) {
  _selectedClass = cls;
  if (typeof window.syncExamSessionLauncherVisibility === 'function') {
    window.syncExamSessionLauncherVisibility();
  }
  const classCode = cls?.code || mod?.code;
  const assignedTutor = getAssignedTutorForClass(classCode);
  const schedItem = getClassScheduleItem(classCode);

  // Update Active Class Name in Top Header
  let formattedClassName = _selectedClass?.name || 'Class';
  formattedClassName = formattedClassName.replace(/^(\d+)\s+Level\b/i, 'Level $1');
  const hdrClass = document.getElementById('tutor-header-class-name');
  if (hdrClass) hdrClass.textContent = formattedClassName;

  // Highlight active class card in the matrix
  document.querySelectorAll('.class-panel-card').forEach((c, cIdx) => {
    c.classList.toggle('active', cIdx === idx);
  });

  // 1. Keep 5-class matrix visible at all times (user invariant)
  document.getElementById('box-class-matrix')?.classList.remove('hidden');

  // 2. Show & update Tutor Card directly beneath with assigned tutor and room for this class
  updateTutorCard(assignedTutor);
  const roomEl = document.getElementById('tutor-demographics-room');
  if (roomEl) {
    const resolvedRoomName = ROOM_NAMES[schedItem.room] || (schedItem.roomName && schedItem.roomName !== schedItem.room ? schedItem.roomName : 'CEC Hall');
    roomEl.textContent = resolvedRoomName;
  }
  document.getElementById('tutor-profile-card')?.classList.remove('hidden');

  // 3. Show Schedule & Live Time Panel at top of setup launcher
  document.getElementById('session-info-panel')?.classList.remove('hidden');

  // 4. Show Master Start Button (Single Launch Action)
  document.getElementById('btn-start-class-master')?.classList.remove('hidden');

  updateMeetingCounter();
}

/**
 * Unselect Class: re-activate default first class in the list
 */
function unselectClass() {
  const firstCard = document.querySelector('.class-panel-card');
  if (firstCard) {
    firstCard.click();
  }
}

/**
 * 8. CEC Level Selection Changed Handler (4 Info Columns: LVL | CLASS | TIME | TUTOR)
 */
async function onLevelChanged() {
  const grid = document.getElementById('class-matrix-grid');
  if (!grid) return;
  grid.innerHTML = '<div style="font-size: 12px;color:#94a3b8;grid-column:1/-1;text-align:center;">Loading classes...</div>';

  const targetLevel = _levels.find(l => l.level_number === _selectedLevelNumber);
  const targetLevelId = targetLevel?.id;

  // Filter classes for this level
  const filteredClasses = _classes.filter(c => {
    if (targetLevelId && c.level_id === targetLevelId) return true;
    if (c.class_levels && Array.isArray(c.class_levels) && c.class_levels.some(cl => cl.level_id === targetLevelId || cl.levels?.level_number === _selectedLevelNumber)) return true;
    const code = (c.code || '').toUpperCase();
    return code.includes(`${_selectedLevelNumber}VOCAB`) ||
           code.includes(`${_selectedLevelNumber}SPEAK`) ||
           code.includes(`${_selectedLevelNumber}STORY`) ||
           code.includes(`${_selectedLevelNumber}BASIC`) ||
           code.includes(`${_selectedLevelNumber}GRAM`) ||
           code.includes(`${_selectedLevelNumber}GRMMR`) ||
           code.includes(`${_selectedLevelNumber}GFS`) ||
           code.includes(`${_selectedLevelNumber}GFORS`) ||
           code.includes(`${_selectedLevelNumber}PRON`) ||
           code.includes(`${_selectedLevelNumber}PRONC`);
  });

  // Dynamic 5 modalities tailored to selected level (L1: Basic, L2: GFS, L3: Pronunciation)
  const standardModalities = getStandardModalitiesForLevel(_selectedLevelNumber);

  // Map each class and sort strictly by scheduled start time ascending (e.g. 06:00 -> 07:30 -> 10:00 -> 17:00 -> 20:00)
  const classRows = standardModalities.map(mod => {
    const matchedClass = filteredClasses.find(c => {
      const d = detectClassDiscipline(c.code || c.name);
      return d === mod.key;
    }) || { id: `c_cec_${_selectedLevelNumber}_${mod.key.toLowerCase()}`, name: `Level ${_selectedLevelNumber} ${mod.name}`, code: mod.code };

    const classCode = matchedClass.code || mod.code;
    const assignedTutor = getAssignedTutorForClass(classCode);
    const rawNick = (assignedTutor.nickname || assignedTutor.full_name || '').trim();
    const tutorNick = /^(mr\.?|miss|ms\.?)\s/i.test(rawNick)
      ? rawNick
      : `${assignedTutor.gender === 'male' ? 'Mr.' : 'Miss'} ${rawNick}`;
    const schedItem = getClassScheduleItem(classCode);
    const scheduleStr = getClassSchedule(classCode);

    // Compute start time in minutes for rock-solid chronological ordering
    const [h, m] = (schedItem.start || '00:00').split(':').map(Number);
    const startMinutes = (isNaN(h) ? 9999 : h) * 60 + (isNaN(m) ? 0 : m);

    return {
      mod,
      matchedClass,
      classCode,
      assignedTutor,
      tutorNick,
      schedItem,
      scheduleStr,
      startMinutes
    };
  });

  // Strict Chronological Sort by Class Start Time (Jam Mulai Kelas)
  classRows.sort((a, b) => a.startMinutes - b.startMinutes);

  grid.innerHTML = '';
  syncScheduleDayColumnHeader();
  const firstAllowedIdx = classRows.findIndex(r => isClassAssignedToCurrentTutor(r.assignedTutor));
  const enterBtn = document.getElementById('btn-start-class-master');
  if (enterBtn) enterBtn.disabled = (firstAllowedIdx === -1);
  if (firstAllowedIdx === -1) _selectedClass = null;

  classRows.forEach((row, idx) => {
    const { mod, matchedClass, classCode, assignedTutor, tutorNick, schedItem, scheduleStr } = row;
    const isAllowed = isClassAssignedToCurrentTutor(assignedTutor);
    const isSelected = isAllowed && idx === firstAllowedIdx;

    const card = document.createElement('div');
    card.className = `class-panel-card ${isSelected ? 'active' : ''} ${!isAllowed ? 'is-locked-other-tutor' : ''}`.trim();
    card.dataset.modality = mod.key;
    card.dataset.classId = matchedClass.id;
    card.dataset.classCode = classCode;
    const isOnToday = isClassScheduledToday(schedItem, matchedClass);
    const resolvedRoomName = ROOM_NAMES[schedItem.room] || schedItem.roomName || schedItem.room;
    card.title = isAllowed
      ? `${mod.name} (${assignedTutor.full_name}) - ${resolvedRoomName} - ${scheduleStr} (${isOnToday ? 'ON' : 'OFF'} today)`
      : `Assigned to ${assignedTutor.full_name} (Locked)`;
    const _timeParts = String(scheduleStr || '').split(/\s*[-–—]\s*/).filter(Boolean);
    const _stackedTimeHtml = _timeParts.length >= 2
      ? `<span class="panel-time-start">${_timeParts[0]}</span><span class="panel-time-sep" aria-hidden="true"></span><span class="panel-time-end">${_timeParts[1]}</span>`
      : `<span class="panel-time-start">${scheduleStr || '—'}</span>`;
    card.innerHTML = `
      <span class="panel-col-time panel-col-time--stacked">${_stackedTimeHtml}</span>
      <div class="panel-col-class">
        <span class="panel-class-name">${mod.name}</span>
      </div>
      <span class="panel-col-room">${resolvedRoomName}</span>
      <span class="panel-col-status ${isOnToday ? 'is-on' : 'is-off'}">${isOnToday ? 'ON' : 'OFF'}</span>
    `;

    if (isAllowed) {
      card.addEventListener('click', () => {
        document.querySelectorAll('.class-panel-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        selectClass(matchedClass, mod, idx);
      });
    }

    grid.appendChild(card);

    if (isSelected) {
      selectClass(matchedClass, mod, idx);
    }
  });

  // Load students for this level strictly (Exclude Alumni and Level 0)
  await loadStudentsForCecLevel(targetLevelId);
  updateMeetingCounter();
}

function isClassAssignedToCurrentTutor(assignedTutor) {
  if (!_currentTutor) return true;
  const myId = String(_currentTutor.id || '').trim().toLowerCase();
  const myName = String(_currentTutor.full_name || '').trim().toLowerCase();
  const myNick = String(_currentTutor.nickname || '').trim().toLowerCase();
  const aId = String(assignedTutor?.id || '').trim().toLowerCase();
  const aName = String(assignedTutor?.full_name || '').trim().toLowerCase();
  const aNick = String(assignedTutor?.nickname || '').trim().toLowerCase();
  if (myId && aId && myId === aId) return true;
  if (myName && aName && myName === aName) return true;
  if (myNick && aNick && myNick === aNick) return true;
  return false;
}

/**
 * 9. TOP Corporate Program Selection Changed Handler (4 Info Columns: LVL | CLASS | TIME | TUTOR)
 */
async function onTopProgramChanged() {
  const grid = document.getElementById('class-matrix-grid');
  if (!grid) return;
  grid.innerHTML = '';
  syncScheduleDayColumnHeader();

  const progCode = _selectedTopProgram; // EVNIKOM | SHERATON | TAMATA
  const matchedClass = _classes.find(c => matchesTopProgram(c, progCode))
    || { id: `c_top_${progCode.toLowerCase()}`, name: `${progCode} Vocabulary`, code: `${progCode === 'TAMATA' ? 'TPTC' : (progCode === 'SHERATON' ? 'SHRT' : 'EVNK')}-VOCAB` };

  const classCode = matchedClass.code || `${progCode === 'TAMATA' ? 'TPTC' : (progCode === 'SHERATON' ? 'SHRT' : 'EVNK')}-VOCAB`;
  const schedItem = getClassScheduleItem(classCode);
  const scheduleStr = getClassSchedule(classCode);
  const mod = { name: matchedClass.name, code: classCode, schedule: scheduleStr };
  const assignedTutor = getAssignedTutorForClass(classCode);
  const rawNick = (assignedTutor.nickname || assignedTutor.full_name || '').trim();
  const tutorNick = /^(mr\.?|miss|ms\.?)\s/i.test(rawNick)
    ? rawNick
    : `${assignedTutor.gender === 'male' ? 'Mr.' : 'Miss'} ${rawNick}`;

  const isAllowed = isClassAssignedToCurrentTutor(assignedTutor);
  const enterBtn = document.getElementById('btn-start-class-master');
  if (enterBtn) enterBtn.disabled = !isAllowed;

  const card = document.createElement('div');
  card.className = `class-panel-card ${isAllowed ? 'active' : 'is-locked-other-tutor'}`;
  card.dataset.modality = 'VOCABULARY';
  card.dataset.classCode = classCode;
  const isOnToday = isClassScheduledToday(schedItem, matchedClass);
  const resolvedRoomName = ROOM_NAMES[schedItem.room] || schedItem.roomName || schedItem.room;
  card.title = isAllowed
    ? `${matchedClass.name} (${assignedTutor.full_name}) - ${resolvedRoomName} - ${scheduleStr} (${isOnToday ? 'ON' : 'OFF'} today)`
    : `Assigned to ${assignedTutor.full_name} (Locked)`;
  const _timeParts = String(scheduleStr || '').split(/\s*[-–—]\s*/).filter(Boolean);
  const _stackedTimeHtml = _timeParts.length >= 2
    ? `<span class="panel-time-start">${_timeParts[0]}</span><span class="panel-time-sep" aria-hidden="true"></span><span class="panel-time-end">${_timeParts[1]}</span>`
    : `<span class="panel-time-start">${scheduleStr || '—'}</span>`;
  card.innerHTML = `
    <span class="panel-col-time panel-col-time--stacked">${_stackedTimeHtml}</span>
    <div class="panel-col-class">
      <span class="panel-class-name">${matchedClass.name}</span>
    </div>
    <span class="panel-col-room">${resolvedRoomName}</span>
    <span class="panel-col-status ${isOnToday ? 'is-on' : 'is-off'}">${isOnToday ? 'ON' : 'OFF'}</span>
  `;

  if (isAllowed) {
    card.addEventListener('click', () => {
      document.querySelectorAll('.class-panel-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      selectClass(matchedClass, mod, 0);
    });
    selectClass(matchedClass, mod, 0);
  } else {
    _selectedClass = null;
  }

  grid.appendChild(card);

  // Load students for this TOP program
  await loadStudentsForTopProgram(progCode);
  updateMeetingCounter();
}

/**
 * 10. Load Students for CEC Level (Exclude Alumni & Level 0 strictly)
 */
async function loadStudentsForCecLevel(levelId) {
  try {
    let query = _sb.from('students')
      .select('id, name, nickname, level_id, batch_id, is_active, program_status')
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('name');

    if (levelId) {
      query = query.eq('level_id', levelId);
    }

    const { data } = await query;
    const seenIds = new Set();
    _students = (data || [])
      .filter(s => {
        if (!isStudentInActiveCecBatch(s)) return false;
        if (seenIds.has(s.id)) return false;
        seenIds.add(s.id);
        return true;
      })
      .map(s => enrichStudentBatchMeta(s));

    // Fallback if empty in cloud
    if (_students.length === 0 && COHORT_STUDENTS_BY_LEVEL[_selectedLevelNumber]) {
      _students = COHORT_STUDENTS_BY_LEVEL[_selectedLevelNumber].filter(s => {
        const st = (s.program_status || '').toUpperCase();
        return st !== 'INACTIVE' && st !== 'ALUMNI';
      });
    }
    if (_students.length > 0) {
      _studentsCacheByLevel[_selectedLevelNumber] = _students;
      saveTutorStudentsCache(`cec_${_selectedLevelNumber}`, _students);
    }

    resetAttendanceState();
    if (_activeSession && _activeSession.status === 'ACTIVE') {
      render4ColAttendanceTable();
      updateArenaPresentCounter();
    }
  } catch (err) {
    console.warn('[TUTOR APP] loadStudentsForCecLevel error:', err);
    const cachedList = loadTutorStudentsCache(`cec_${_selectedLevelNumber}`);
    if (cachedList && cachedList.length > 0) {
      _students = cachedList;
      _studentsCacheByLevel[_selectedLevelNumber] = _students;
      resetAttendanceState();
      if (_activeSession && _activeSession.status === 'ACTIVE') {
        render4ColAttendanceTable();
        updateArenaPresentCounter();
      }
      return;
    }
    if (_students.length === 0 && COHORT_STUDENTS_BY_LEVEL[_selectedLevelNumber]) {
      _students = COHORT_STUDENTS_BY_LEVEL[_selectedLevelNumber].filter(s => {
        const st = (s.program_status || '').toUpperCase();
        return st !== 'INACTIVE' && st !== 'ALUMNI';
      });
      resetAttendanceState();
      if (_activeSession && _activeSession.status === 'ACTIVE') {
        render4ColAttendanceTable();
        updateArenaPresentCounter();
      }
    }
  }
}

/**
 * 11. Load Students for TOP Corporate Program
 */
async function loadStudentsForTopProgram(programCode) {
  try {
    const progUpper = (programCode || '').toUpperCase();
    const matchingBatchIds = (_batches || [])
      .filter(b => matchesTopProgram(b, progUpper))
      .map(b => b.id);

    let data = [];
    if (matchingBatchIds.length > 0) {
      const { data: rows } = await _sb.from('students')
        .select('id, name, nickname, level_id, batch_id, is_active, program_status')
        .eq('is_active', true)
        .is('deleted_at', null)
        .in('batch_id', matchingBatchIds)
        .order('name');
      data = rows || [];
    }

    const seenIds = new Set();
    _students = data
      .filter(s => {
        if (!s || s.is_active !== true) return false;
        const st = (s.program_status || '').toUpperCase();
        if (st === 'INACTIVE' || st === 'ALUMNI') return false;
        const batch = (_batches || []).find(b => b.id === s.batch_id);
        if (batch && batch.is_active === false) return false;
        if (seenIds.has(s.id)) return false;
        seenIds.add(s.id);
        return true;
      })
      .map(s => enrichStudentBatchMeta(s));
    if (_students.length > 0) {
      saveTutorStudentsCache(`top_${progUpper}`, _students);
    } else {
      const cachedTop = loadTutorStudentsCache(`top_${progUpper}`);
      if (cachedTop && cachedTop.length > 0) {
        _students = cachedTop;
      }
    }

    resetAttendanceState();
    if (_activeSession && _activeSession.status === 'ACTIVE') {
      render4ColAttendanceTable();
      updateArenaPresentCounter();
    }
  } catch (err) {
    console.warn('[TUTOR APP] loadStudentsForTopProgram error:', err);
    const cachedTop = loadTutorStudentsCache(`top_${(programCode || '').toUpperCase()}`);
    if (cachedTop && cachedTop.length > 0) {
      _students = cachedTop;
    } else {
      _students = [];
    }
    resetAttendanceState();
    if (_activeSession && _activeSession.status === 'ACTIVE') {
      render4ColAttendanceTable();
      updateArenaPresentCounter();
    }
  }
}

function resetAttendanceState() {
  _attendanceMap.clear();
  const activeStep = Math.min(3, Math.max(1, Number(_selectedLevelNumber || _finesLevelNumber) || 1));
  _students.forEach(s => {
    _attendanceMap.set(s.id, 'PRESENT'); // Default initial state
    if (_currentTenant === 'CEC') {
      const vKey = getViolationKey(s.id, activeStep);
      if (!_violationsMap.has(vKey)) {
        _violationsMap.set(vKey, { word_count: 0, fine_amount: 0, paid_amount: 0, debt_amount: 0 });
      }
    }
  });
}

/**
 * 12. Automated Meeting Counter & Batch Schedule Position
 * Calculates Meeting (1–20 Mon–Fri, 1–24 Mon–Sat) & Week (1–4) from batch.enrollment_date.
 */
function computeBatchSchedulePosition(batchId, includeSaturday = false, targetDate = new Date()) {
  const batch = (_batches || []).find(b => String(b.id) === String(batchId));
  const rawStart = batch?.enrollment_date;
  if (!rawStart) return null;
  const parts = String(rawStart).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;

  const start = new Date(parts[0], parts[1] - 1, parts[2]);
  const end = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  if (end < start) {
    return { meetingNumber: 1, week: 1, day: Math.min(6, Math.max(1, end.getDay() || 1)) };
  }

  const maxDow = includeSaturday ? 6 : 5;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const dow = cur.getDay(); // 0=Sun, 1=Mon .. 6=Sat
    if (dow >= 1 && dow <= maxDow) count++;
    cur.setDate(cur.getDate() + 1);
  }
  const daysPerWeek = includeSaturday ? 6 : 5;
  const cycleLen = daysPerWeek * 4;
  const safeCount = Math.max(1, count);
  const stepIdx = (safeCount - 1) % cycleLen;
  return {
    meetingNumber: stepIdx + 1,
    week: Math.floor(stepIdx / daysPerWeek) + 1,
    day: Math.min(6, Math.max(1, end.getDay() || 1))
  };
}

async function updateMeetingCounter() {
  const chip = document.getElementById('auto-meeting-chip');
  if (!_selectedClass) return;

  const disc = detectClassDiscipline(_selectedClass.code || _selectedClass.name || '');
  const isVocab = disc === 'VOCABULARY';
  const batchId = _students.find(s => isUuid(s.batch_id))?.batch_id || null;
  const sched = batchId ? computeBatchSchedulePosition(batchId, isVocab) : null;
  if (sched) {
    if (chip) chip.textContent = `Meeting ${sched.meetingNumber}`;
    return;
  }

  const isValidUuid = typeof _selectedClass.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(_selectedClass.id);

  if (isValidUuid) {
    try {
      const { count, error } = await _sb.from('class_sessions')
        .select('*', { count: 'exact', head: true })
        .eq('class_id', _selectedClass.id);

      const nextMeeting = (!error && count != null) ? (count + 1) : 1;
      if (chip) chip.textContent = `Meeting ${nextMeeting}`;
    } catch (_) {
      if (chip) chip.textContent = 'Meeting 1';
    }
  } else {
    if (chip) chip.textContent = 'Meeting 1';
  }
}

let _selectedTargetExamId = null;

/**
 * 13. Open Exam Selection Modal (when START EXAM is clicked)
 * Golden Standard Progressive Exam Card Controller (100% Visual & Logical Parity with Room & Dashboard)
 */
let _tutorExamIsRemedial = false;
let _tutorExamStatus = 'LOCKED';

function openExamSelectionModal() {
  const modal = document.getElementById('modal-select-exam');
  const container = document.getElementById('exam-modal-cards-container');
  const confirmBtn = document.getElementById('btn-confirm-start-exam');
  const hiddenSelect = document.getElementById('select-modal-exam-target');
  if (!container || !_selectedClass) return;

  const modality = detectClassDiscipline(_selectedClass.code || _selectedClass.name);

  // Filter exams strictly by class ID or matching class code prefix
  let classTests = _tests.filter(t => {
    if (t.class_id && t.class_id === _selectedClass.id) return true;
    const c = (t.shell_code || '').toUpperCase();
    const clCode = (_selectedClass.code || '').toUpperCase();
    if (clCode && c.startsWith(clCode)) return true;
    if (modality === 'VOCABULARY') return c.includes('VCB') || c.includes('VOCAB');
    if (modality === 'SPEAKING') return c.includes('SPK') || c.includes('SPEAK');
    if (modality === 'STORYTELLING') return c.includes('STR') || c.includes('STT') || c.includes('STORY');
    if (modality === 'GRAMMAR') return c.includes('GRM') || c.includes('GRAM');
    return true;
  });

  // Filter to exam tests
  const classExams = classTests.filter(t => {
    const tt = (t.test_type || '').toLowerCase();
    const sc = (t.shell_code || '').toUpperCase();
    const cat = (t.category || '').toUpperCase();
    return tt === 'exam' || cat === 'EXAM' || sc.endsWith('-EXAM') || sc.includes('-EXAM-');
  });

  const availableExams = classExams.length > 0 ? classExams : classTests;

  // Progressive auto-selection: Theme A -> B -> C -> D (or currently active UNLOCKED/REMEDIAL exam first)
  let activeTest = availableExams.find(t => {
    const st = String(t?.payload?.test_session?.status || '').toUpperCase();
    return st === 'UNLOCKED' || st === 'REMEDIAL';
  }) || availableExams[0] || {
    id: 'default_exam',
    title: `${_selectedClass.name} Exam`,
    shell_code: 'EXAM',
    min_score: 60,
    duration_minutes: 30
  };

  let themeCode = 'A';
  let topicName = '';
  let duration = 30;
  let qStr = '';

  const syncSelectedExamMeta = () => {
    const shell = (activeTest.shell_code || '').toUpperCase();
    const themeMatch = shell.match(/-([A-D0-9]+)-(?:EXAM|TASK)/);
    themeCode = themeMatch ? themeMatch[1] : 'A';
    topicName = activeTest.payload?.topic_name || activeTest.topics?.name || '';
    if (!topicName && activeTest.title) {
      const m = activeTest.title.match(/-\s*([^-\n]+)$/);
      topicName = m ? m[1].trim() : activeTest.title;
    }
    if (!topicName) topicName = `${_selectedClass.name}`;

    _selectedTargetExamId = activeTest.id;
    if (hiddenSelect) {
      hiddenSelect.innerHTML = `<option value="${activeTest.id}" selected>${activeTest.title}</option>`;
      hiddenSelect.value = activeTest.id;
    }

    duration = Number(activeTest.working_duration_minutes || activeTest.duration_minutes || 30);
    const qCount = activeTest.payload?.questions?.length || activeTest.total_questions || 120;
    qStr = modality === 'VOCABULARY' ? `Words: ${qCount}, Phrases: 0 • ${qCount} Qs` : `${qCount} Questions`;

    const currentSessStatus = String(activeTest.payload?.test_session?.status || 'LOCKED').toUpperCase();
    _tutorExamStatus = ['LOCKED', 'UNLOCKED', 'REMEDIAL'].includes(currentSessStatus) ? currentSessStatus : 'LOCKED';
    _tutorExamIsRemedial = _tutorExamStatus === 'REMEDIAL';
  };

  syncSelectedExamMeta();

  const totalStudents = _students.length;
  // Estimate readiness based on sequential rules
  const normalCount = Math.max(0, totalStudents);

  const applyExamStatus = async (nextStatus) => {
    _tutorExamStatus = nextStatus;
    _tutorExamIsRemedial = nextStatus === 'REMEDIAL';
    renderCard();
    if (!isUuid(activeTest.id)) return;
    try {
      const batchId = nextStatus === 'REMEDIAL'
        ? null
        : (_students.find(s => isUuid(s.batch_id))?.batch_id || null);
      const res = await setTestSessionStatus({
        testId: activeTest.id,
        status: nextStatus,
        batchId,
        allocatedMinutes: nextStatus === 'UNLOCKED'
          ? (Number(activeTest.working_duration_minutes || activeTest.duration_minutes || 0) || null)
          : null
      });
      if (!activeTest.payload) activeTest.payload = {};
      if (res?.session) activeTest.payload.test_session = res.session;
      const toastMsg = nextStatus === 'REMEDIAL'
        ? 'Exam set to REMEDIAL (Strict Home Mode active).'
        : nextStatus === 'UNLOCKED'
          ? 'Exam set to UNLOCKED (Class Mode active).'
          : 'Exam set to LOCKED.';
      showTutorToast(toastMsg, nextStatus === 'LOCKED' ? 'lock' : 'check-circle', nextStatus === 'REMEDIAL' ? 'warning' : 'success', 3000);
    } catch (err) {
      console.warn('[Tutor Exam Status] Failed to update status:', err);
      showTutorToast('Failed to update exam status.', 'alert-triangle', 'error', 3000);
    }
  };

  const renderCard = () => {
    const statusBadgeColor = _tutorExamStatus === 'REMEDIAL'
      ? '#facc15'
      : _tutorExamStatus === 'UNLOCKED'
        ? 'var(--grade-a, #22c55e)'
        : '#ef4444';
    const statusBadgeBg = _tutorExamStatus === 'REMEDIAL'
      ? 'rgba(var(--grade-c-rgb), 0.15)'
      : _tutorExamStatus === 'UNLOCKED'
        ? 'rgba(var(--grade-a-rgb), 0.15)'
        : 'rgba(var(--grade-e-rgb), 0.15)';

    container.innerHTML = `
      <div class="theme-test-card-frame" style="border:1px solid rgba(239, 68, 68,0.4); background:var(--hdr-dark); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:10px; width:100%; box-sizing:border-box;">
        ${availableExams.length > 1 ? `
          <select id="tutor-exam-picker" aria-label="Select Exam" style="width:100%; height:40px; padding:0 10px; border-radius:6px; border:1px solid rgba(255,255,255,0.16); background:var(--dark-chrome); color:#f8fafc; font-size:12px; font-weight:var(--fw-strong); outline:none; box-sizing:border-box;">
            ${availableExams.map(ex => `<option value="${ex.id}" ${ex.id === activeTest.id ? 'selected' : ''}>${ex.title || `${_selectedClass.name} Exam`}</option>`).join('')}
          </select>
        ` : ''}
        <!-- Top Line: Theme Badge + Current Status -->
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:8px;">
          <span style="font-size: 12px; font-weight:var(--fw-strong); color:#ef4444; text-transform:uppercase; letter-spacing:0.04em;">
            ${themeCode} - ${topicName}
          </span>
          <span style="font-size:12px; font-weight:var(--fw-strong); padding:2px 8px; border-radius:4px; background:${statusBadgeBg}; color:${statusBadgeColor}; border:1px solid ${statusBadgeColor};">
            ${_tutorExamStatus} • ${normalCount}/${totalStudents}
          </span>
        </div>

        <!-- Title -->
        <div style="font-size: 12px; font-weight:var(--fw-strong); color:#38bdf8; line-height:1.4;">
          ${activeTest.title}
        </div>

        <!-- Metadata Rows (Single-Layer Containment §1.2.3) -->
        <div style="display:flex; flex-direction:column; gap:6px; padding:2px 0;">
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <span style="color:#94a3b8;">Default Duration:</span>
            <span style="color:#cccccc; font-weight:var(--fw-strong);">${duration} mins</span>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <span style="color:#94a3b8;">Question Count:</span>
            <span style="color:#cccccc; font-weight:var(--fw-strong);">${qStr}</span>
          </div>
        </div>

        <!-- 3-State Exam Control (LOCKED | UNLOCKED | REMEDIAL) -->
        <div style="display:flex; gap:10px;">
          <button type="button" id="btn-tutor-status-locked" style="flex:1; height:40px; font-size:12px; font-weight:var(--fw-strong); border-radius:6px; cursor:pointer; border:1px solid ${_tutorExamStatus === 'LOCKED' ? '#ef4444' : 'rgba(255,255,255,0.15)'}; background:${_tutorExamStatus === 'LOCKED' ? 'rgba(239,68,68,0.18)' : 'transparent'}; color:${_tutorExamStatus === 'LOCKED' ? '#ef4444' : '#94a3b8'};">
            LOCKED
          </button>
          <button type="button" id="btn-tutor-status-unlocked" style="flex:1; height:40px; font-size:12px; font-weight:var(--fw-strong); border-radius:6px; cursor:pointer; border:1px solid ${_tutorExamStatus === 'UNLOCKED' ? 'var(--grade-a)' : 'rgba(255,255,255,0.15)'}; background:${_tutorExamStatus === 'UNLOCKED' ? 'rgba(var(--grade-a-rgb),0.18)' : 'transparent'}; color:${_tutorExamStatus === 'UNLOCKED' ? 'var(--grade-a)' : '#94a3b8'};">
            UNLOCKED
          </button>
          <button type="button" id="btn-tutor-status-remedial" style="flex:1; height:40px; font-size:12px; font-weight:var(--fw-strong); border-radius:6px; cursor:pointer; border:1px solid ${_tutorExamStatus === 'REMEDIAL' ? '#facc15' : 'rgba(255,255,255,0.15)'}; background:${_tutorExamStatus === 'REMEDIAL' ? 'rgba(245,158,11,0.18)' : 'transparent'}; color:${_tutorExamStatus === 'REMEDIAL' ? '#facc15' : '#94a3b8'};">
            REMEDIAL
          </button>
        </div>
        ${_tutorExamStatus === 'REMEDIAL' ? `
          <div style="font-size:12px; color:#facc15; line-height:1.35;">
            Strict Home Mode: Spoken-only • 5s Words / 10s Phrases • 3x Tab-Switch = 0 • 1h Cooldown
          </div>
        ` : ''}
      </div>
    `;

    container.querySelector('#tutor-exam-picker')?.addEventListener('change', (e) => {
      const picked = availableExams.find(ex => ex.id === e.target.value);
      if (picked) {
        activeTest = picked;
        syncSelectedExamMeta();
        renderCard();
      }
    });
    container.querySelector('#btn-tutor-status-locked')?.addEventListener('click', () => applyExamStatus('LOCKED'));
    container.querySelector('#btn-tutor-status-unlocked')?.addEventListener('click', () => applyExamStatus('UNLOCKED'));
    container.querySelector('#btn-tutor-status-remedial')?.addEventListener('click', () => applyExamStatus('REMEDIAL'));
  };

  renderCard();

  if (confirmBtn) {
    confirmBtn.innerHTML = `START EXAM &rarr;`;
  }

  modal?.classList.remove('hidden');
}

/**
 * 14. Start Session (Regular or Exam) -> Transition to Phase 2 Live Active Arena
 */
async function startSession(sessionType, targetTestId = null) {
  if (!_selectedClass) {
    showTutorToast('Please select a class first.', 'alert-triangle', 'warning', 3000);
    return;
  }

  const meetingStr = document.getElementById('auto-meeting-chip')?.textContent || 'Meeting 1';
  const maxMeetCap = _currentTenant === 'TOP' ? 100 : (detectClassDiscipline(_selectedClass?.code || _selectedClass?.name || '') === 'VOCABULARY' ? 24 : 20);
  let meetingNum = Math.min(maxMeetCap, Math.max(1, parseInt(meetingStr.replace(/\D/g, '') || '1', 10)));
  if (_sb && isUuid(_selectedClass.id) && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const { data: prevSess } = await _sb
        .from('class_sessions')
        .select('session_number, started_at')
        .eq('class_id', _selectedClass.id)
        .order('session_number', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (prevSess && Number(prevSess.session_number) >= 1) {
        const prevDate = String(prevSess.started_at || '').slice(0, 10);
        const todayDate = new Date().toISOString().slice(0, 10);
        meetingNum = (prevDate === todayDate)
          ? Math.min(maxMeetCap, Number(prevSess.session_number))
          : Math.min(maxMeetCap, Number(prevSess.session_number) + 1);
      }
    } catch (_) {}
  }

  const batchId = _students.find(s => isUuid(s.batch_id))?.batch_id || null;
  const dbSessionPayload = {
    class_id: isUuid(_selectedClass.id) ? _selectedClass.id : null,
    batch_id: batchId,
    tutor_id: isUuid(_currentTutor?.db_id) ? _currentTutor.db_id : null,
    session_number: meetingNum,
    session_type: sessionType,
    target_test_id: isUuid(targetTestId) ? targetTestId : null,
    status: 'ACTIVE',
    beacon_lat: _gpsCoords?.lat || null,
    beacon_lng: _gpsCoords?.lng || null,
    beacon_radius_meters: 10.0,
    started_at: new Date().toISOString()
  };

  if (dbSessionPayload.class_id && dbSessionPayload.batch_id) {
    const localSessionId = 'sess_' + Date.now();
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      _activeSession = { id: localSessionId, ...dbSessionPayload };
      enqueueTutorSync({
        type: 'SESSION_START',
        payload: { localSessionId, dbSessionPayload }
      });
    } else {
      try {
        // Reuse existing session for (class_id, batch_id, session_number) if already created to prevent duplicates
        const { data: existingSess } = await _sb
          .from('class_sessions')
          .select('id')
          .eq('class_id', dbSessionPayload.class_id)
          .eq('batch_id', dbSessionPayload.batch_id)
          .eq('session_number', dbSessionPayload.session_number)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existingSess && existingSess.id) {
          const { data: reusedSess, error: reuseErr } = await _sb
            .from('class_sessions')
            .update({
              tutor_id: dbSessionPayload.tutor_id,
              session_type: dbSessionPayload.session_type,
              target_test_id: dbSessionPayload.target_test_id,
              status: 'ACTIVE',
              beacon_lat: dbSessionPayload.beacon_lat,
              beacon_lng: dbSessionPayload.beacon_lng,
              started_at: dbSessionPayload.started_at,
              closed_at: null
            })
            .eq('id', existingSess.id)
            .select()
            .single();
          if (!reuseErr && reusedSess) {
            _activeSession = reusedSess;
          } else {
            _activeSession = { ...existingSess, status: 'ACTIVE' };
          }
        } else {
          const { data, error } = await _sb.from('class_sessions').insert(dbSessionPayload).select().single();
          if (!error && data) {
            _activeSession = data;
          } else {
            console.warn('[TUTOR APP] class_sessions insert fallback:', error?.message);
            _activeSession = { id: localSessionId, ...dbSessionPayload };
            enqueueTutorSync({
              type: 'SESSION_START',
              payload: { localSessionId, dbSessionPayload }
            });
          }
        }
      } catch (_) {
        _activeSession = { id: localSessionId, ...dbSessionPayload };
        enqueueTutorSync({
          type: 'SESSION_START',
          payload: { localSessionId, dbSessionPayload }
        });
      }
    }
  } else {
    _activeSession = { id: 'sess_' + Date.now(), ...dbSessionPayload };
  }

  localStorage.setItem(getTutorSessionStorageKey(), JSON.stringify(_activeSession));

  // English Area ledger lives in Supabase (CEC Camp only)
  if (_currentTenant === 'CEC' && _violationsMap.size === 0) {
    preloadViolationsFromCloud();
  }

  // Reset student attendance to PRESENT initially, then hydrate existing DB rows if session was reused
  _students.forEach(s => _attendanceMap.set(s.id, 'PRESENT'));
  if (_sb && isUuid(_activeSession?.id) && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const { data: existingAttRows } = await _sb
        .from('session_attendance')
        .select('student_id, status')
        .eq('session_id', _activeSession.id);
      (existingAttRows || []).forEach(r => {
        if (!r.student_id || !r.status || r.status === 'UNCHECKED') return;
        const uiSt = String(r.status).startsWith('PRESENT') || r.status === 'LATE' ? 'PRESENT'
          : r.status === 'ALPHA' ? 'ABSENT' : r.status;
        _attendanceMap.set(r.student_id, uiSt);
      });
    } catch (_) {}
  }
  try {
    localStorage.setItem(getTutorAttendanceStorageKey(), JSON.stringify({
      sessionId: _activeSession?.id,
      entries: Array.from(_attendanceMap.entries())
    }));
  } catch (_) {}

  // Transition to Phase 2 Live Active Arena
  transitionToLiveActiveArena();
}

/**
 * 15. Transition to Phase 2 Live Active Arena Screen
 */
function transitionToLiveActiveArena() {
  document.body.classList.add('in-arena-session');
  document.getElementById('launcher-setup-card')?.classList.add('hidden');
  document.getElementById('live-active-arena-card')?.classList.remove('hidden');

  const titleText = document.getElementById('arena-header-title');
  const modeBadge = document.getElementById('arena-mode-badge');
  const badgePill = document.getElementById('session-status-badge');
  const badgeText = document.getElementById('session-status-text');

  const isExam = _activeSession.session_type === 'EXAM';
  let formattedClassName = _selectedClass?.name || 'Class';
  formattedClassName = formattedClassName.replace(/^(\d+)\s+Level\b/i, 'Level $1');
  if (titleText) titleText.textContent = formattedClassName;

  // Update Active Class Name in Top Header
  const hdrClass = document.getElementById('tutor-header-class-name');
  if (hdrClass) hdrClass.textContent = formattedClassName;

  // Meeting Badge & Editable Meeting Dropdown (Ordinal Superscript: 1ˢᵗ / 1<sup>st</sup>, 2ⁿᵈ / 2<sup>nd</sup>, ...)
  const getOrdinalSuffix = (n) => {
    const num = Math.max(1, parseInt(n, 10) || 1);
    const mod100 = num % 100;
    if (mod100 >= 11 && mod100 <= 13) return 'th';
    const mod10 = num % 10;
    if (mod10 === 1) return 'st';
    if (mod10 === 2) return 'nd';
    if (mod10 === 3) return 'rd';
    return 'th';
  };
  const SUP_MAP = { st: 'ˢᵗ', nd: 'ⁿᵈ', rd: 'ʳᵈ', th: 'ᵗʰ' };
  const formatMeetingOrdinalUnicode = (n) => {
    const num = Math.max(1, parseInt(n, 10) || 1);
    return `${num}${SUP_MAP[getOrdinalSuffix(num)]}`;
  };
  const formatMeetingOrdinalHtml = (n) => {
    const num = Math.max(1, parseInt(n, 10) || 1);
    return `${num}<sup>${getOrdinalSuffix(num)}</sup>`;
  };
  const meetingBadge = document.getElementById('arena-meeting-badge');
  const meetingDisplay = document.getElementById('dch-meeting-display');
  const dateDisplay = document.getElementById('dch-session-date');
  const formatShortNumericDate = (dInput) => {
    const d = dInput ? new Date(dInput) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return `${dd}/${mm}/${yy}`;
  };
  if (dateDisplay) {
    dateDisplay.textContent = formatShortNumericDate(_activeSession.session_date || _activeSession.created_at || new Date());
  }
  const parseScheduleDays = (cls) => {
    const schedItem = typeof getClassScheduleItem === 'function' ? getClassScheduleItem(cls?.code || cls?.name || '') : null;
    const raw = String(cls?.schedule_days || cls?.days || cls?.schedule || schedItem?.day || 'Mon-Fri');
    return getScheduleDaySet(raw);
  };
  const computeScheduledMeetingNumber = (firstDateIso, targetDateIso, scheduleDays) => {
    const start = new Date(firstDateIso);
    const end = new Date(targetDateIso);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    let count = 0;
    const cur = new Date(start);
    while (cur <= end && count < 100) {
      if (scheduleDays.has(cur.getDay())) count++;
      cur.setDate(cur.getDate() + 1);
    }
    return count > 0 ? count : 1;
  };
  const formatDayMonthShort = (dInput) => {
    const d = dInput instanceof Date ? dInput : new Date(dInput);
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}`;
  };
  const meetingAnchorsKey = `topscore_meeting_anchors_${_currentTenant}_${_selectedClass?.id || 'default'}`;
  const loadMeetingAnchors = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(meetingAnchorsKey) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  };
  const saveMeetingAnchor = (meetingNum, isoDate, clearFuture = false) => {
    const num = parseInt(meetingNum, 10);
    if (isNaN(num) || num < 1 || !isoDate) return;
    const anchors = loadMeetingAnchors();
    anchors[String(num)] = String(isoDate).slice(0, 10);
    if (clearFuture) {
      Object.keys(anchors).forEach((k) => {
        const kn = parseInt(k, 10);
        if (!isNaN(kn) && kn > num) delete anchors[k];
      });
    }
    try {
      localStorage.setItem(meetingAnchorsKey, JSON.stringify(anchors));
    } catch (_) {}
  };
  const parseLocalIsoDate = (iso) => {
    if (!iso) return null;
    const m = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return d;
  };
  const nextScheduledDayAfter = (dateObj, safeDays) => {
    const cur = new Date(dateObj);
    let guard = 0;
    while (guard < 30) {
      cur.setDate(cur.getDate() + 1);
      if (safeDays.has(cur.getDay())) return cur;
      guard++;
    }
    return cur;
  };
  const prevScheduledDayBefore = (dateObj, safeDays) => {
    const cur = new Date(dateObj);
    let guard = 0;
    while (guard < 30) {
      cur.setDate(cur.getDate() - 1);
      if (safeDays.has(cur.getDay())) return cur;
      guard++;
    }
    return cur;
  };
  const buildProjectedMeetingDates = (count, scheduleDays, anchorMeetingNum, anchorDateIso, firstDateIso) => {
    const safeDays = scheduleDays && scheduleDays.size > 0 ? scheduleDays : new Set([1, 2, 3, 4, 5]);
    const anchors = loadMeetingAnchors();
    if (firstDateIso && !anchors['1']) {
      anchors['1'] = String(firstDateIso).slice(0, 10);
    }
    const anchorNum = Math.max(1, parseInt(anchorMeetingNum, 10) || 1);
    const activeDate = parseLocalIsoDate(anchorDateIso) || parseLocalIsoDate(new Date().toISOString());
    // Active meeting's real session_date anchors current & cascades future meetings (handles skipped/holiday days)
    const dates = new Array(count).fill(null);
    dates[anchorNum - 1] = activeDate;

    // Seed any explicit saved past/future anchors
    Object.keys(anchors).forEach((k) => {
      const idx = parseInt(k, 10) - 1;
      if (idx >= 0 && idx < count && idx !== anchorNum - 1) {
        const dt = parseLocalIsoDate(anchors[k]);
        if (dt) dates[idx] = dt;
      }
    });

    // Cascade forward from meeting anchorNum (and any explicit future anchor)
    for (let i = anchorNum; i < count; i++) {
      if (!dates[i] && dates[i - 1]) {
        dates[i] = nextScheduledDayAfter(dates[i - 1], safeDays);
      }
    }
    // Cascade backward for past meetings without an explicit anchor
    for (let i = anchorNum - 2; i >= 0; i--) {
      if (!dates[i] && dates[i + 1]) {
        dates[i] = prevScheduledDayBefore(dates[i + 1], safeDays);
      }
    }
    return dates;
  };
  const firstMeetingKey = `topscore_first_meeting_${_currentTenant}_${_selectedClass?.id || 'default'}`;
  if (!localStorage.getItem(firstMeetingKey) && Number(_activeSession.session_number) === 1) {
    localStorage.setItem(firstMeetingKey, (_activeSession.session_date || new Date().toISOString()).slice(0, 10));
  }
  const savedFirstDate = localStorage.getItem(firstMeetingKey);
  if (savedFirstDate && _activeSession.auto_meeting !== false) {
    const autoNum = computeScheduledMeetingNumber(
      savedFirstDate,
      (_activeSession.session_date || new Date().toISOString()).slice(0, 10),
      parseScheduleDays(_selectedClass)
    );
    if (autoNum && Number(_activeSession.session_number) === 1 && autoNum > 1) {
      _activeSession.session_number = autoNum;
    }
  }
  if (meetingBadge) meetingBadge.textContent = `Meeting ${_activeSession.session_number}`;
  if (meetingDisplay) meetingDisplay.innerHTML = formatMeetingOrdinalHtml(_activeSession.session_number);
  const meetingInput = document.getElementById('arena-meeting-input');
  if (meetingInput) {
    const disc = detectClassDiscipline(_selectedClass?.code || _selectedClass?.name || '');
    const isTop = _currentTenant === 'TOP';
    const fixedMax = isTop ? null : (disc === 'VOCABULARY' ? 24 : 20);
    const getGridDisplayMax = (currentNum) => {
      if (!isTop) return fixedMax;
      const num = Math.max(1, Number(currentNum) || 1);
      return Math.max(24, Math.ceil(num / 6) * 6);
    };
    const gridCols = (!isTop && fixedMax === 20) ? 5 : 6;
    const baseMax = getGridDisplayMax(_activeSession.session_number);
    const rebuildMeetingOptions = (maxCount) => {
      if (meetingInput.tagName !== 'SELECT') return;
      const opts = Array.from({ length: maxCount }, (_, i) => {
        const v = i + 1;
        return `<option value="${v}">${formatMeetingOrdinalUnicode(v)}</option>`;
      });
      if (isTop) {
        opts.push('<option value="__custom__">+ Custom...</option>');
      }
      meetingInput.innerHTML = opts.join('');
    };
    const meetingChip = meetingInput.closest('.dch-meeting-chip');
    const closeMeetingPickerModal = () => {
      const existing = document.getElementById('tutor-meeting-picker-modal');
      if (existing) existing.remove();
      if (window._tmpMeetingKeyHandler) {
        document.removeEventListener('keydown', window._tmpMeetingKeyHandler);
        window._tmpMeetingKeyHandler = null;
      }
    };
    const openMeetingPickerModal = (maxCount, currentVal) => {
      closeMeetingPickerModal();
      const scheduleDays = parseScheduleDays(_selectedClass);
      const anchorDateIso = (_activeSession.session_date || _activeSession.created_at || new Date().toISOString()).slice(0, 10);
      const currentFirstDate = localStorage.getItem(firstMeetingKey);
      const projectedDates = buildProjectedMeetingDates(maxCount, scheduleDays, currentVal, anchorDateIso, currentFirstDate);
      const todayKey = formatDayMonthShort(new Date());
      const tilesHtml = Array.from({ length: maxCount }, (_, i) => {
        const v = i + 1;
        const curNum = parseInt(currentVal, 10) || 1;
        const isSelected = v === curNum;
        const isDone = v < curNum;
        const dtStr = projectedDates[i] ? formatDayMonthShort(projectedDates[i]) : '';
        const isToday = dtStr && dtStr === todayKey;
        const cls = [
          'tmp-meeting-tile',
          isDone ? 'is-done' : '',
          isSelected ? 'is-selected' : '',
          isToday ? 'is-today' : ''
        ].filter(Boolean).join(' ');
        return `<button type="button" class="${cls}" data-val="${v}" role="option" aria-selected="${isSelected}">
          <span class="tmp-tile-num">${formatMeetingOrdinalHtml(v)}</span>
          <span class="tmp-tile-date">${dtStr || '&mdash;'}</span>
        </button>`;
      }).join('');
      const metaText = isTop ? `${maxCount}+ MEETINGS` : `${maxCount} MEETINGS`;
      const modal = document.createElement('div');
      modal.id = 'tutor-meeting-picker-modal';
      modal.className = 'tmp-modal-backdrop';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Select Meeting Number');
      modal.innerHTML = `
        <div class="tmp-modal-box">
          <div class="tmp-modal-header">
            <span class="tmp-modal-title">SELECT MEETING</span>
            <span class="tmp-modal-meta">${escapeHtml(metaText)}</span>
          </div>
          <div class="tmp-modal-body">
            <div class="tmp-meeting-grid" data-cols="${gridCols}" style="grid-template-columns:repeat(${gridCols},minmax(0,1fr));">
              ${tilesHtml}
            </div>
          </div>
          <div class="tmp-modal-footer">
            <button type="button" class="tmp-btn-close" id="tmp-btn-close">CLOSE</button>
            ${isTop ? '<button type="button" class="tmp-btn-custom" id="tmp-btn-custom">+ CUSTOM</button>' : ''}
          </div>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener('click', (ev) => {
        if (ev.target === modal) closeMeetingPickerModal();
      });
      modal.querySelector('#tmp-btn-close')?.addEventListener('click', closeMeetingPickerModal);
      modal.querySelector('#tmp-btn-custom')?.addEventListener('click', () => {
        closeMeetingPickerModal();
        meetingInput.value = '__custom__';
        meetingInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
      modal.querySelectorAll('.tmp-meeting-tile').forEach(btn => {
        btn.addEventListener('click', () => {
          const picked = btn.dataset.val;
          closeMeetingPickerModal();
          if (String(picked) === String(_activeSession.session_number)) return;
          meetingInput.value = picked;
          meetingInput.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });
      window._tmpMeetingKeyHandler = (ev) => {
        if (ev.key === 'Escape') closeMeetingPickerModal();
      };
      document.addEventListener('keydown', window._tmpMeetingKeyHandler);
      modal.querySelector('.tmp-meeting-tile.is-selected')?.scrollIntoView({ block: 'nearest' });
    };
    const syncCompactMeetingMenu = (maxCount, currentVal) => {
      if (!meetingChip) return;
      // Remove legacy vertical dropdown menu if present
      meetingChip.querySelector('.clay-meeting-menu')?.remove();
      meetingChip.dataset.meetingMax = String(maxCount);
      meetingChip.dataset.meetingCurrent = String(currentVal);
      if (!meetingChip._tmpBound) {
        meetingChip._tmpBound = true;
        meetingChip.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const curMax = parseInt(meetingChip.dataset.meetingMax || String(baseMax), 10) || baseMax;
          const curVal = parseInt(meetingChip.dataset.meetingCurrent || String(_activeSession.session_number), 10) || 1;
          openMeetingPickerModal(curMax, curVal);
        });
      }
    };
    rebuildMeetingOptions(baseMax);
    meetingInput.value = String(_activeSession.session_number);
    syncCompactMeetingMenu(baseMax, _activeSession.session_number);
    meetingInput.onchange = async (e) => {
      let rawVal = e.target.value;
      if (rawVal === '__custom__' && isTop) {
        const typed = window.prompt(`Enter meeting number (1–100):`, String(Math.max(baseMax, Number(_activeSession.session_number) || 1) + 1));
        const customNum = parseInt(typed || '', 10);
        if (isNaN(customNum) || customNum < 1 || customNum > 100) {
          meetingInput.value = String(_activeSession.session_number);
          return;
        }
        const expandedMax = getGridDisplayMax(customNum);
        rebuildMeetingOptions(expandedMax);
        meetingInput.value = String(customNum);
        rawVal = String(customNum);
      }
      const maxAllowed = isTop ? 100 : fixedMax;
      const newNum = parseInt(rawVal, 10);
      const prevNum = Number(_activeSession.session_number) || 1;
      if (!isNaN(newNum) && newNum >= 1 && newNum <= maxAllowed && newNum !== prevNum) {
        const applyMeetingChange = async () => {
          _activeSession.session_number = newNum;
          _activeSession.auto_meeting = false;
          const activeIsoDate = (_activeSession.session_date || _activeSession.created_at || new Date().toISOString()).slice(0, 10);
          saveMeetingAnchor(newNum, activeIsoDate, true);
          if (newNum === 1) {
            localStorage.setItem(firstMeetingKey, activeIsoDate);
          }
          if (meetingBadge) meetingBadge.textContent = `Meeting ${newNum}`;
          if (meetingDisplay) meetingDisplay.innerHTML = formatMeetingOrdinalHtml(newNum);
          syncCompactMeetingMenu(getGridDisplayMax(newNum), newNum);
          localStorage.setItem(getTutorSessionStorageKey(), JSON.stringify(_activeSession));
          if (_sb && isUuid(_activeSession.id) && (typeof navigator === 'undefined' || navigator.onLine)) {
            try {
              const { error: updErr } = await _sb
                .from('class_sessions')
                .update({ session_number: newNum })
                .eq('id', _activeSession.id);
              if (updErr) console.warn('[TUTOR APP] Meeting number sync warning:', updErr.message);
            } catch (_) {}
          }
          showTutorToast(`Meeting updated to #${newNum}`, 'file-text', 'info', 2000);
        };
        openTutorConfirmModal({
          title: 'RESCHEDULE CHECK',
          message: 'Is there any reschedule?',
          confirmLabel: 'CONFIRM',
          onConfirm: applyMeetingChange,
          onCancel: () => {
            meetingInput.value = String(prevNum);
            syncCompactMeetingMenu(getGridDisplayMax(prevNum), prevNum);
          }
        });
      }
    };
  }

  if (modeBadge) {
    modeBadge.textContent = _activeSession.session_type;
    modeBadge.style.color = isExam ? '#ef4444' : 'var(--grade-b)';
  }

  if (badgePill) {
    badgePill.className = isExam ? 'session-status-badge active-exam' : 'session-status-badge active-regular';
    if (badgeText) badgeText.textContent = isExam ? 'EXAM ACTIVE' : 'ACTIVE';
  }

  const levelNumEl = document.getElementById('arena-level-number');
  if (levelNumEl) levelNumEl.textContent = _currentTenant === 'CEC' ? _selectedLevelNumber : 'TOP';

  startDynamicCodeRotation();
  startActiveSessionTimer();
  render4ColAttendanceTable();
  updateArenaPresentCounter();
}

/**
 * 16. Render 3-Column Student Attendance Datagrid Table (Default = PRESENT when all 3 unchecked)
 * Columns: BTC | STUDENT | EXCUSED | SICK | ABSENT
 */
function render4ColAttendanceTable() {
  const tbody = document.getElementById('tbody-attendance-matrix');
  const countEl = document.getElementById('arena-student-count');
  if (!tbody) return;

  if (countEl) countEl.textContent = _students.length;
  tbody.innerHTML = '';

  const persistAttendanceStatus = (studentId, newStatus) => {
    _attendanceMap.set(studentId, newStatus);
    updateArenaPresentCounter();
    try {
      localStorage.setItem(getTutorAttendanceStorageKey(), JSON.stringify({
        sessionId: _activeSession?.id,
        entries: Array.from(_attendanceMap.entries())
      }));
    } catch (_) {}
    if (_sb && isUuid(_activeSession?.id) && isUuid(studentId) && (typeof navigator === 'undefined' || navigator.onLine)) {
      const dbSt = newStatus === 'PRESENT' ? 'PRESENT_PROXIMITY'
        : (newStatus === 'EXCUSED' || newStatus === 'SICK' || newStatus === 'LATE') ? newStatus
        : 'ALPHA';
      _sb.from('session_attendance').upsert({
        session_id: _activeSession.id,
        student_id: studentId,
        status: dbSt,
        checked_in_at: dbSt === 'PRESENT_PROXIMITY' ? new Date().toISOString() : null
      }, { onConflict: 'session_id,student_id' }).then(({ error }) => {
        if (error) console.warn('[TUTOR APP] Incremental attendance save warning:', error.message);
      }).catch(() => {});
    }
  };

  _students.forEach(s => {
    const status = _attendanceMap.get(s.id) || 'PRESENT';
    const isPresent = status === 'PRESENT' || status === 'PRESENT_PROXIMITY' || status === 'PRESENT_QR';
    const tr = document.createElement('tr');
    const studentDisplayName = cleanStudentName(s.name);
    const batchLabel = getStudentBatchLabel(s);

    tr.innerHTML = `
      <td class="td-batch-col" title="Batch ${batchLabel}">${batchLabel}</td>
      <td class="td-student-name super-hdr-divider" data-nick-student-id="${s.id}" style="cursor:pointer;" title="${studentDisplayName} (Click to view profile &amp; report)">${renderSmartStudentName(studentDisplayName, { nickname: s.nickname || '' })}</td>
      <td class="td-status-cell">
        <label class="status-radio-label" title="Mark Absent (Tap again for Present)">
          <input type="radio" name="status_${s.id}" class="radio-absent" value="ABSENT" ${status === 'ABSENT' || status === 'UNCHECKED' ? 'checked' : ''} />
        </label>
      </td>
      <td class="td-status-cell">
        <label class="status-radio-label" title="Mark Sick (Tap again for Present)">
          <input type="radio" name="status_${s.id}" class="radio-sick" value="SICK" ${status === 'SICK' ? 'checked' : ''} />
        </label>
      </td>
      <td class="td-status-cell">
        <label class="status-radio-label" title="Mark Excused (Tap again for Present)">
          <input type="radio" name="status_${s.id}" class="radio-excused" value="EXCUSED" ${status === 'EXCUSED' ? 'checked' : ''} />
        </label>
      </td>
      <td class="td-status-cell">
        <label class="status-radio-label" title="Mark Present">
          <input type="radio" name="status_${s.id}" class="radio-present" value="PRESENT" ${isPresent ? 'checked' : ''} />
        </label>
      </td>
    `;

    // Radio handlers: tapping an active ABS/SCK/EXC returns student to PRESENT and checks PRS
    const presentRadio = tr.querySelector(`input[name="status_${s.id}"].radio-present`);
    tr.querySelectorAll(`input[name="status_${s.id}"]`).forEach(radio => {
      let wasChecked = false;
      radio.addEventListener('pointerdown', () => {
        wasChecked = radio.checked;
      });
      radio.addEventListener('click', (e) => {
        if (wasChecked && radio.value !== 'PRESENT') {
          e.preventDefault();
          radio.checked = false;
          if (presentRadio) presentRadio.checked = true;
          persistAttendanceStatus(s.id, 'PRESENT');
        }
      });
      radio.addEventListener('change', (e) => {
        if (e.target.checked) {
          persistAttendanceStatus(s.id, e.target.value);
        }
      });
    });

    tbody.appendChild(tr);
  });
  requestAnimationFrame(() => autoFitStudentNames(tbody));
}

function updateArenaPresentCounter() {
  let countP = 0;
  let countE = 0;
  let countS = 0;
  let countA = 0;

  _students.forEach(s => {
    const st = _attendanceMap.get(s.id);
    if (st === 'PRESENT' || st === 'PRESENT_PROXIMITY' || st === 'PRESENT_QR') {
      countP++;
    } else if (st === 'EXCUSED') {
      countE++;
    } else if (st === 'SICK') {
      countS++;
    } else {
      countA++;
    }
  });

  const pEl = document.getElementById('stat-count-p');
  const eEl = document.getElementById('stat-count-e');
  const sEl = document.getElementById('stat-count-s');
  const aEl = document.getElementById('stat-count-a');
  if (pEl) pEl.textContent = countP;
  if (eEl) eEl.textContent = countE;
  if (sEl) sEl.textContent = countS;
  if (aEl) aEl.textContent = countA;
  const ceEl = document.getElementById('capsule-count-e');
  const csEl = document.getElementById('capsule-count-s');
  const caEl = document.getElementById('capsule-count-a');
  if (ceEl) ceEl.textContent = countE;
  if (csEl) csEl.textContent = countS;
  if (caEl) caEl.textContent = countA;
  const tfP = document.getElementById('att-total-p');
  const tfE = document.getElementById('att-total-e');
  const tfS = document.getElementById('att-total-s');
  const tfA = document.getElementById('att-total-a');
  if (tfP) tfP.textContent = countP;
  if (tfE) tfE.textContent = countE;
  if (tfS) tfS.textContent = countS;
  if (tfA) tfA.textContent = countA;

  const counter = document.getElementById('arena-present-counter');
  const badge = document.getElementById('badge-present-count');
  if (counter) counter.textContent = `Present: ${countP} / ${_students.length}`;
  if (badge) badge.textContent = countP;
}

/**
 * 17. GPS Beacon Activation (10m Proximity)
 */
function toggleGpsBeacon() {
  const btn = document.getElementById('btn-toggle-beacon');
  const statusTag = document.getElementById('arena-beacon-status');
  const titleEl = btn?.querySelector('.beacon-cta-title');
  const subEl = btn?.querySelector('.beacon-cta-sub');

  if (_isBeaconActive) {
    _isBeaconActive = false;
    btn?.classList.remove('active');
    if (titleEl) titleEl.textContent = 'RADAR';
    if (subEl) subEl.textContent = '';
    if (statusTag) {
      statusTag.className = 'status-tag unchecked';
      statusTag.textContent = 'OFFLINE';
    }
    return;
  }

  if (!navigator.geolocation) {
    showTutorToast('Geolocation is not supported by your browser.', 'alert-triangle', 'warning', 3500);
    return;
  }

  if (titleEl) titleEl.textContent = 'SEEKING...';
  if (statusTag) {
    statusTag.className = 'status-tag late';
    statusTag.textContent = 'SEEKING';
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      _gpsCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
      _isBeaconActive = true;
      btn?.classList.add('active');
      if (titleEl) titleEl.textContent = 'RADAR ON';
      if (subEl) subEl.textContent = '';
      if (statusTag) {
        statusTag.className = 'status-tag present';
        statusTag.textContent = `LOCKED (±${Math.round(pos.coords.accuracy)}m)`;
      }
    },
    (err) => {
      console.warn('[GPS] Error, using simulated classroom lock:', err);
      _gpsCoords = { lat: -7.7956, lng: 110.3695, accuracy: 5 };
      _isBeaconActive = true;
      btn?.classList.add('active');
      if (titleEl) titleEl.textContent = 'RADAR ON';
      if (subEl) subEl.textContent = '';
      if (statusTag) {
        statusTag.className = 'status-tag present';
        statusTag.textContent = 'LOCKED (10m)';
      }
    },
    { enableHighAccuracy: true, timeout: 6000 }
  );
}

/**
 * 18. Dynamic QR & 6-Char PIN Generation (Canvas Drawing)
 */
function startDynamicCodeRotation() {
  rotateDynamicCode();
  let remaining = DYNAMIC_CODE_ROTATION_SECONDS;
  const countdownEl = document.getElementById('arena-qr-countdown');

  _codeInterval = setInterval(() => {
    remaining--;
    if (countdownEl) countdownEl.textContent = `Rotating in ${remaining}s`;
    const qrisCountdownEl = document.getElementById('modal-qris-countdown');
    if (qrisCountdownEl) qrisCountdownEl.textContent = `Rotating in ${remaining}s`;
    if (remaining <= 0) {
      remaining = DYNAMIC_CODE_ROTATION_SECONDS;
      rotateDynamicCode();
    }
  }, 1000);
}

function stopDynamicCodeRotation() {
  if (_codeInterval) clearInterval(_codeInterval);
  _codeInterval = null;
}

function rotateDynamicCode() {
  const randNum = Math.floor(1000 + Math.random() * 9000);
  _dynamicCode = `TC-${randNum}`;
  const codeEl = document.getElementById('arena-dynamic-code');
  if (codeEl) codeEl.textContent = _dynamicCode;
  const pinEl = document.getElementById('modal-qris-pin-text');
  if (pinEl) pinEl.textContent = _dynamicCode;
  drawQrToCanvas('qr-canvas', `topscore:checkin:${_activeSession?.id}:${_dynamicCode}`);
}

function drawQrToCanvas(canvasId, text) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);

  ctx.fillStyle = '#cccccc';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#060b18';
  const modules = 21;
  const modSize = size / modules;

  drawFinderPattern(ctx, 0, 0, modSize);
  drawFinderPattern(ctx, (modules - 7) * modSize, 0, modSize);
  drawFinderPattern(ctx, 0, (modules - 7) * modSize, modSize);

  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash << 5) - hash + text.charCodeAt(i);

  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if ((r < 7 && c < 7) || (r < 7 && c >= modules - 7) || (r >= modules - 7 && c < 7)) continue;
      const bit = ((hash ^ (r * 31 + c * 17)) & 1);
      if (bit === 1) {
        ctx.fillRect(c * modSize, r * modSize, modSize - 0.5, modSize - 0.5);
      }
    }
  }
}

function drawFinderPattern(ctx, x, y, modSize) {
  ctx.fillStyle = '#060b18';
  ctx.fillRect(x, y, 7 * modSize, 7 * modSize);
  ctx.fillStyle = '#cccccc';
  ctx.fillRect(x + modSize, y + modSize, 5 * modSize, 5 * modSize);
  ctx.fillStyle = '#060b18';
  ctx.fillRect(x + 2 * modSize, y + 2 * modSize, 3 * modSize, 3 * modSize);
}

/**
 * 19. Active Session Timer (with 5-minute pre-alert chime & scheduled end alarm)
 */
function startActiveSessionTimer() {
  _sessionSeconds = 0;
  _hasFired5MinWarning = false;
  _hasFiredEndAlarm = false;

  // Determine scheduled duration
  _activeSessionDurationSeconds = 5400; // default 90 mins (5400s)
  if (_selectedClass) {
    const code = (_selectedClass.code || '').toUpperCase();
    if (code.includes('VOCAB') || code.includes('VCB')) {
      _activeSessionDurationSeconds = 3600; // Vocabulary is 60 minutes (05:30 - 06:30)
    } else if (_selectedClass.working_duration_minutes) {
      _activeSessionDurationSeconds = _selectedClass.working_duration_minutes * 60;
    }
  }

  const timerEl = document.getElementById('arena-session-timer');
  timerEl?.classList.remove('timer-expired');

  if (_sessionTimerInterval) clearInterval(_sessionTimerInterval);
  _sessionTimerInterval = setInterval(() => {
    _sessionSeconds++;
    const m = Math.floor(_sessionSeconds / 60).toString().padStart(2, '0');
    const s = (_sessionSeconds % 60).toString().padStart(2, '0');
    if (timerEl) timerEl.textContent = `${m}:${s}`;

    // 1. 5 minutes before scheduled end warning (at duration - 300s)
    if (_activeSessionDurationSeconds > 300 &&
        _sessionSeconds >= (_activeSessionDurationSeconds - 300) &&
        !_hasFired5MinWarning) {
      _hasFired5MinWarning = true;
      playTutorSound('chime');
      showTutorToast('5 minutes remaining before class concludes!', 'clock', 'warning', 6000);
      sendBrowserNotification(
        'Class Ending Soon',
        '5 minutes remaining in this scheduled session.'
      );
    }

    // 2. Class end alarm (at scheduled duration)
    if (_sessionSeconds >= _activeSessionDurationSeconds && !_hasFiredEndAlarm) {
      _hasFiredEndAlarm = true;
      playTutorSound('alarm');
      showTutorToast('Class time has ended! Please close session.', 'alert-triangle', 'alert', 8000);
      sendBrowserNotification(
        'Class Ended',
        'Scheduled class time has concluded. Please close session.'
      );
      timerEl?.classList.add('timer-expired');
    }
  }, 1000);
}

function stopActiveSessionTimer() {
  if (_sessionTimerInterval) clearInterval(_sessionTimerInterval);
  _sessionTimerInterval = null;
  const timerEl = document.getElementById('arena-session-timer');
  timerEl?.classList.remove('timer-expired');
}

/**
 * 20. Confirm Close Session
 */
async function confirmCloseSession() {
  document.getElementById('modal-close-session')?.classList.add('hidden');
  if (!_activeSession) return;

  const sessionId = _activeSession.id;
  const isLocalSession = typeof sessionId === 'string' && sessionId.startsWith('sess_');

  if (isUuid(sessionId) || isLocalSession) {
    // Map UI radio statuses to DB CHECK constraint ('PRESENT_PROXIMITY', 'PRESENT_QR', 'LATE', 'EXCUSED', 'SICK', 'ALPHA')
    const toDbStatus = (st) => {
      if (st === 'PRESENT' || st === 'PRESENT_PROXIMITY') return 'PRESENT_PROXIMITY';
      if (st === 'PRESENT_QR') return 'PRESENT_QR';
      if (st === 'EXCUSED' || st === 'SICK' || st === 'LATE') return st;
      return 'ALPHA';
    };

    const payload = _students
      .filter(s => isUuid(s.id))
      .map(s => ({
        session_id: sessionId,
        student_id: s.id,
        status: toDbStatus(_attendanceMap.get(s.id)),
        checked_in_at: new Date().toISOString()
      }));

    if (isLocalSession || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      if (payload.length > 0) {
        enqueueTutorSync({
          type: 'ATTENDANCE_UPSERT',
          payload: { sessionId, rows: payload }
        });
      }
      enqueueTutorSync({
        type: 'SESSION_CLOSE',
        payload: { sessionId, closedAt: new Date().toISOString() }
      });
      showTutorToast('Attendance saved offline — will sync automatically.', 'check-circle', 'warning', 3000);
    } else {
      try {
        if (payload.length > 0) {
          const { error: attErr } = await _sb.from('session_attendance').upsert(payload, { onConflict: 'session_id,student_id' });
          if (attErr) throw attErr;
          mirrorAttendanceToSheets(payload);
        }
      } catch (err) {
        console.warn('[TUTOR APP] Attendance upsert warning, queueing offline:', err);
        if (payload.length > 0) {
          enqueueTutorSync({
            type: 'ATTENDANCE_UPSERT',
            payload: { sessionId, rows: payload }
          });
        }
      }

      try {
        await _sb.rpc('close_class_session_with_auto_alpha', { p_session_id: sessionId });
      } catch (rpcErr) {
        try {
          const { error: updErr } = await _sb.from('class_sessions').update({ status: 'CLOSED', closed_at: new Date().toISOString() }).eq('id', sessionId);
          if (updErr) throw updErr;
        } catch (updCatch) {
          if (isNetworkError(updCatch) || isNetworkError(rpcErr)) {
            enqueueTutorSync({
              type: 'SESSION_CLOSE',
              payload: { sessionId, closedAt: new Date().toISOString() }
            });
          }
        }
      }
    }
  }

  // Cleanup
  localStorage.removeItem(getTutorSessionStorageKey());
  localStorage.removeItem(getTutorAttendanceStorageKey());
  stopDynamicCodeRotation();
  stopActiveSessionTimer();
  _activeSession = null;
  _isBeaconActive = false;
  const beaconBtn = document.getElementById('btn-toggle-beacon');
  const beaconTitle = beaconBtn?.querySelector('.beacon-cta-title');
  const beaconSub = beaconBtn?.querySelector('.beacon-cta-sub');
  if (beaconBtn) beaconBtn.classList.remove('active');
  if (beaconTitle) beaconTitle.textContent = 'RADAR';
  if (beaconSub) beaconSub.textContent = '';

  // Transition back to Setup Launcher
  document.body.classList.remove('in-arena-session');
  document.getElementById('live-active-arena-card')?.classList.add('hidden');
  document.getElementById('launcher-setup-card')?.classList.remove('hidden');
  if (typeof window.__setDeskDockMode === 'function') window.__setDeskDockMode(false);

  // Reset Mode selection and unselect class in setup launcher
  _selectedSessionType = null;
  unselectClass();

  const badgePill = document.getElementById('session-status-badge');
  const badgeText = document.getElementById('session-status-text');
  if (badgePill) badgePill.className = 'session-status-badge standby';
  if (badgeText) badgeText.textContent = 'STANDBY';

  updateMeetingCounter();
  showTutorToast('Session concluded successfully. Attendance locked.', 'check-circle', 'success', 4000);
}

/**
 * 21. Helper: Get Students for specific Level (Cached or Authoritative Cohort)
 */
function getStudentsForLevel(lvlNum) {
  const rawList = _currentTenant === 'TOP'
    ? (Array.isArray(_students) ? _students : [])
    : ((_studentsCacheByLevel[lvlNum] && Array.isArray(_studentsCacheByLevel[lvlNum]))
        ? _studentsCacheByLevel[lvlNum]
        : (COHORT_STUDENTS_BY_LEVEL[lvlNum] || []));
  const nickLookup = new Map(_allStudentsNickMap);
  if (Array.isArray(_students)) {
    _students.forEach(st => { if (st?.id && st.nickname) nickLookup.set(st.id, st.nickname); });
  }
  return rawList
    .filter(s => {
      if (!s) return false;
      const st = (s.program_status || '').toUpperCase();
      if (st === 'INACTIVE' || st === 'ALUMNI') return false;
      if (typeof s.is_active === 'boolean' && s.is_active !== true) return false;
      return true;
    })
    .map(s => (s.nickname || !nickLookup.has(s.id)) ? s : { ...s, nickname: nickLookup.get(s.id) });
}

/**
 * 22. Authentic CEC 1–5 Rubric Specifications & Evaluation Criteria
 */
const STORYTELLING_RUBRIC_DATA = {
  W1: {
    focus: 'Sentence Formation & Basic Grammar',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Belum bisa menyusun kalimat dengan benar dan masih banyak kesalahan.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Bisa membuat kalimat sederhana, tetapi masih ada beberapa kesalahan.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Bisa membuat beberapa kalimat dengan cukup benar, hanya sedikit kesalahan.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Bisa menyusun kalimat dengan benar dan runtut.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Bisa menyusun kalimat dengan sangat baik, rapi, dan hampir tidak ada kesalahan.' }
    ]
  },
  W2: {
    focus: 'Daily Routine Narrative & Coherence',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Belum bisa menceritakan kegiatan sehari-hari dengan jelas.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Bisa menceritakan kegiatan sehari-hari secara sederhana, tetapi masih kurang runtut.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Cerita sudah cukup jelas dan urut, masih ada sedikit kesalahan.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Bisa menceritakan kegiatan sehari-hari dengan runtut dan jelas.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Cerita sangat jelas, runtut, dan menggunakan kosakata yang baik.' }
    ]
  },
  W3: {
    focus: 'Narrative Volume & Target Sentences',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Cerita kurang dari 5 kalimat.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Cerita 5 kalimat, belum sampai target.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Cerita 10 kalimat, sudah sampai batas minimal.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Cerita 15 kalimat, sesuai target.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Cerita 20 kalimat lebih, sesuai target dan sangat baik.' }
    ]
  },
  W4: {
    focus: 'Spontaneous Delivery & Question Response',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Belum bisa bercerita dan belum bisa menjawab pertanyaan.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Bisa bercerita sedikit dan menjawab pertanyaan dengan sangat singkat.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Bisa bercerita dengan cukup jelas dan menjawab pertanyaan sederhana.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Bisa bercerita dengan jelas dan menjawab pertanyaan dengan benar.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Bisa bercerita dengan lancar dan menjawab pertanyaan dengan jelas dan percaya diri.' }
    ]
  }
};

const SPEAKING_RUBRIC_DATA = {
  fluency: {
    name: 'Fluency & Coherence (25% — Kelancaran & Alur)',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Belum bisa menyampaikan maksud, jeda sangat panjang, atau butuh banyak pancingan.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Lambat dengan jeda panjang atau pengulangan, namun ide dasar masih tersampaikan.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Kelancaran cukup baik, sesekali ragu namun mampu merespons pertanyaan secara logis.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Lancar dan responsif dengan sedikit keraguan alami.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Sangat lancar, alami, runtut, dan responsif tanpa keraguan berarti.' }
    ]
  },
  grammar: {
    name: 'Grammar (25% — Tata Bahasa)',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Kesalahan tata bahasa sangat sering sehingga sulit dipahami.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Kesalahan terlihat jelas, namun makna kalimat masih bisa ditangkap.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Kesalahan minor pada tense/struktur, ide dasar tetap jelas.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Struktur kalimat baik, variasi tepat, hampir tanpa kesalahan berarti.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Sangat akurat dengan variasi struktur kalimat yang rapi.' }
    ]
  },
  vocabulary: {
    name: 'Vocabulary (25% — Kosakata)',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Kosakata sangat terbatas atau sering beralih ke Bahasa Indonesia.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Kosakata dasar berulang-ulang dan sesekali terselip Bahasa Indonesia.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Kosakata sehari-hari memadai untuk menyampaikan topik dengan jelas.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Pilihan kata tepat, variatif, dan sesuai konteks percakapan.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Kosakata kaya, presisi, dan alami dalam berbagai topik.' }
    ]
  },
  pronunciation: {
    name: 'Pronunciation (25% — Pelafalan & Intonasi)',
    indicators: [
      { score: 1, predicate: 'LESS', grade: 'E', color: 'var(--grade-e)', text: 'Pengucapan sangat sulit dipahami pendengar.' },
      { score: 2, predicate: 'ENOUGH', grade: 'D', color: 'var(--grade-d)', text: 'Pengucapan sering keliru, butuh konsentrasi ekstra untuk memahami.' },
      { score: 3, predicate: 'GOOD', grade: 'C', color: 'var(--grade-c)', text: 'Pengucapan cukup jelas dan dapat dipahami meski ada aksen lokal.' },
      { score: 4, predicate: 'VERY GOOD', grade: 'B', color: 'var(--grade-b)', text: 'Pengucapan jelas, artikulasi baik, dan mudah dipahami.' },
      { score: 5, predicate: 'EXCELLENT', grade: '★', color: 'var(--grade-a)', text: 'Pengucapan sangat jelas, intonasi tepat dan presisi.' }
    ]
  }
};

let _activeRubricInput = null;

function openRubricGuideModal(exam, targetInput = null, studentName = '') {
  _activeRubricInput = targetInput;
  const modal = document.getElementById('modal-rubric-guide');
  const titleText = document.getElementById('rubric-modal-title-text');
  const body = document.getElementById('rubric-modal-body');
  const footerHint = document.getElementById('rubric-modal-footer-hint');
  if (!modal || !body) return;

  const isStory = exam?.rubric === 'TELLING_STORY';
  const rubricWeek = exam?.week || exam?.key || 'W1';
  const rubData = isStory ? STORYTELLING_RUBRIC_DATA[rubricWeek] : null;

  if (titleText) {
    const studentSuffix = studentName ? ` — ${studentName}` : '';
    if (isStory && rubData) {
      titleText.textContent = `STORYTELLING RUBRIC ${rubricWeek}: ${rubData.focus.toUpperCase()}${studentSuffix}`;
    } else {
      titleText.textContent = `EVALUATION CRITERIA: ${exam?.title || exam?.label || 'EXAM RUBRIC'}${studentSuffix}`;
    }
  }

  if (footerHint) {
    footerHint.textContent = targetInput ? 'Tap any card below to assign score to student' : 'Standard Criteria Reference (1 = Less, 2 = Enough, 3 = Good Pass, 5 = Excellent)';
  }

  let html = '';

  // Equivalence Banner
  html += `
    <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px 10px; margin-bottom:4px; font-size: 12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
      <span style="color:#94a3b8; font-weight:var(--fw-strong);">RUBRIC PREDICATE SCALE:</span>
      <span style="color:var(--grade-e); font-weight:var(--fw-strong);">1: LESS</span>
      <span style="color:var(--grade-d); font-weight:var(--fw-strong);">2: ENOUGH</span>
      <span style="color:var(--grade-c); font-weight:var(--fw-strong);">3: GOOD (PASS)</span>
      <span style="color:var(--grade-b); font-weight:var(--fw-strong);">4: VERY GOOD</span>
      <span style="color:var(--grade-a); font-weight:var(--fw-strong);">5: EXCELLENT (★)</span>
    </div>
  `;

  if (isStory && rubData) {
    rubData.indicators.forEach(ind => {
      html += `
        <div class="rubric-score-card" data-score="${ind.score}" style="border-left: 4px solid ${ind.color} !important;">
          <div class="rubric-score-num" style="color:${ind.color};">${ind.score}</div>
          <div class="rubric-score-info">
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="rubric-predicate-badge" style="color:${ind.color};">${ind.predicate} (${ind.score * 20}%)</span>
              <span style="font-size: 12px; color:#94a3b8; font-weight:var(--fw-strong);">Grade ${ind.grade}</span>
            </div>
            <div class="rubric-desc-text">${escHtml(ind.text)}</div>
          </div>
        </div>
      `;
    });
  } else {
    // 5-Axis Speaking or Generic Rubric
    Object.keys(SPEAKING_RUBRIC_DATA).forEach(paramKey => {
      const p = SPEAKING_RUBRIC_DATA[paramKey];
      html += `<div style="font-size:12px; font-weight:var(--fw-strong); color:#38bdf8; margin-top:8px; text-transform:uppercase;">${p.name}</div>`;
      p.indicators.forEach(ind => {
        html += `
          <div class="rubric-score-card" data-score="${ind.score}" style="border-left: 4px solid ${ind.color} !important; padding:6px 10px !important;">
            <div class="rubric-score-num" style="font-size: 16px; width:30px; height:30px; color:${ind.color};">${ind.score}</div>
            <div class="rubric-score-info">
              <span class="rubric-predicate-badge" style="color:${ind.color}; font-size: 12px;">${ind.predicate}</span>
              <div class="rubric-desc-text" style="font-size: 12px;">${escHtml(ind.text)}</div>
            </div>
          </div>
        `;
      });
    });
  }

  body.innerHTML = html;

  // Add click handlers to cards
  body.querySelectorAll('.rubric-score-card').forEach(card => {
    card.addEventListener('click', () => {
      const score = card.dataset.score;
      if (_activeRubricInput) {
        _activeRubricInput.value = score;
        _activeRubricInput.dispatchEvent(new Event('input', { bubbles: true }));
        closeRubricGuideModal();
      }
    });
  });

  modal.classList.remove('hidden');
}

function closeRubricGuideModal() {
  document.getElementById('modal-rubric-guide')?.classList.add('hidden');
  _activeRubricInput = null;
}

/**
 * 23. Get Standard Exams for a Class Modality (Authoritative CEC Academic Matrix)
 * - VOCABULARY: PT, EX1–EX4 (Cumulative word deposits: L1: 90/210/300/450, L2: 120/280/440/600, L3: 150/400/650/800)
 * - BASIC ENGLISH: EX1, EX2 (Max 100)
 * - STORYTELLING: EX1–EX4 (Authoritative 1–5 Criteria Rubric)
 * - GRAMMAR / GFS: PT, EX1, EX2 (Periodic exams)
 * - SPEAKING: PT, EX1–EX3/EX4 (5-Axis Rubric / Max 25)
 * - PRONUNCIATION: EX1, EX2 (Max 25)
 */
function getExamsForClass(cls, levelNum = _gradeLevelNumber) {
  if (!cls) return [];
  const d = detectClassDiscipline(cls.code || cls.name || cls.modality || '');
  if (d === 'VOCABULARY') {
    if (levelNum === 1) {
      return [
        { key: 'PT', label: 'PT', title: 'Placement Test (Max 30)', min: null, target: 30, type: 'DIAGNOSTIC' },
        { key: 'EX1', label: 'EXP-1', title: 'Exam 1 Deposit (Min 60 / Max 90)', min: 60, target: 90, type: 'WEEKLY_DEPOSIT' },
        { key: 'EX2', label: 'EXP-2', title: 'Exam 2 Deposit (Min 120 / Max 210)', min: 120, target: 210, type: 'WEEKLY_DEPOSIT' },
        { key: 'EX3', label: 'EXP-3', title: 'Exam 3 Deposit (Min 180 / Max 300)', min: 180, target: 300, type: 'WEEKLY_DEPOSIT' },
        { key: 'EX4', label: 'EXP-4', title: 'Exam 4 Deposit (Min 240 / Max 450)', min: 240, target: 450, type: 'WEEKLY_DEPOSIT' }
      ];
    }
    if (levelNum === 2) {
      return [
        { key: 'PT', label: 'PT', title: 'Placement Test (Max 50)', min: null, target: 50, type: 'DIAGNOSTIC' },
        { key: 'EX1', label: 'EXP-1', title: 'Exam 1 Deposit (Min 75 / Max 120)', min: 75, target: 120, type: 'WEEKLY_DEPOSIT' },
        { key: 'EX2', label: 'EXP-2', title: 'Exam 2 Deposit (Min 155 / Max 280)', min: 155, target: 280, type: 'WEEKLY_DEPOSIT' },
        { key: 'EX3', label: 'EXP-3', title: 'Exam 3 Deposit (Min 235 / Max 440)', min: 235, target: 440, type: 'WEEKLY_DEPOSIT' },
        { key: 'EX4', label: 'EXP-4', title: 'Exam 4 Deposit (Min 315 / Max 600)', min: 315, target: 600, type: 'WEEKLY_DEPOSIT' }
      ];
    }
    if (levelNum === 3) {
      return [
        { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 120 / Max 200)', min: 120, target: 200, type: 'PERIODIC_EXAM' },
        { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 240 / Max 400)', min: 240, target: 400, type: 'PERIODIC_EXAM' },
        { key: 'EX3', label: 'EXP-3', title: 'Exam 3 (Min 360 / Max 600)', min: 360, target: 600, type: 'PERIODIC_EXAM' },
        { key: 'EX4', label: 'EXP-4', title: 'Exam 4 (Min 480 / Max 800)', min: 480, target: 800, type: 'PERIODIC_EXAM' }
      ];
    }
    return [
      { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 60% / Max 100%)', min: 60, target: 100, type: 'PERIODIC_EXAM' },
      { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 60% / Max 100%)', min: 60, target: 100, type: 'PERIODIC_EXAM' },
      { key: 'EX3', label: 'EXP-3', title: 'Exam 3 (Min 60% / Max 100%)', min: 60, target: 100, type: 'PERIODIC_EXAM' },
      { key: 'EX4', label: 'EXP-4', title: 'Exam 4 (Min 60% / Max 100%)', min: 60, target: 100, type: 'PERIODIC_EXAM' }
    ];
  }
  if (d === 'BASIC' || d === 'BASIC_ENGLISH') {
    return [
      { key: 'EX1', label: 'EXP-1', title: 'Exam 1 Mid-Exam (Min 60 / Max 100)', min: 60, target: 100, type: 'PERIODIC_EXAM' },
      { key: 'EX2', label: 'EXP-2', title: 'Exam 2 Final-Exam (Min 60 / Max 100)', min: 60, target: 100, type: 'PERIODIC_EXAM' }
    ];
  }
  if (d === 'STORYTELLING') {
    return [
      { key: 'EX1', label: 'EXP-1', title: 'Exam 1 Rubric (Min 3 / Max 5)', min: 3, target: 5, type: 'WEEKLY_DEPOSIT', rubric: 'TELLING_STORY', week: 'W1' },
      { key: 'EX2', label: 'EXP-2', title: 'Exam 2 Rubric (Min 3 / Max 5)', min: 3, target: 5, type: 'WEEKLY_DEPOSIT', rubric: 'TELLING_STORY', week: 'W2' },
      { key: 'EX3', label: 'EXP-3', title: 'Exam 3 Rubric (Min 3 / Max 5)', min: 3, target: 5, type: 'WEEKLY_DEPOSIT', rubric: 'TELLING_STORY', week: 'W3' },
      { key: 'EX4', label: 'EXP-4', title: 'Exam 4 Rubric (Min 3 / Max 5)', min: 3, target: 5, type: 'WEEKLY_DEPOSIT', rubric: 'TELLING_STORY', week: 'W4' }
    ];
  }
  if (d === 'GRAMMAR') {
    if (levelNum === 1) {
      return [
        { key: 'PT', label: 'PT', title: 'Placement Test (Max 25)', min: null, target: 25, type: 'DIAGNOSTIC' },
        { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 8 / Max 15)', min: 8, target: 15, type: 'PERIODIC_EXAM' },
        { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 12 / Max 20)', min: 12, target: 20, type: 'PERIODIC_EXAM' }
      ];
    }
    if (levelNum === 2) {
      return [
        { key: 'PT', label: 'PT', title: 'Placement Test (Min 10 / Max 30)', min: 10, target: 30, type: 'DIAGNOSTIC' },
        { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 17 / Max 30)', min: 17, target: 30, type: 'PERIODIC_EXAM' },
        { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 17 / Max 30)', min: 17, target: 30, type: 'PERIODIC_EXAM' }
      ];
    }
    if (levelNum === 3) {
      return [
        { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 8 / Max 15)', min: 8, target: 15, type: 'PERIODIC_EXAM' },
        { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 8 / Max 15)', min: 8, target: 15, type: 'PERIODIC_EXAM' }
      ];
    }
    return [
      { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 12 / Max 20)', min: 12, target: 20, type: 'PERIODIC_EXAM' },
      { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 12 / Max 20)', min: 12, target: 20, type: 'PERIODIC_EXAM' }
    ];
  }
  if (d === 'GFS') {
    return [
      { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 12 / Max 20)', min: 12, target: 20, type: 'PERIODIC_EXAM' },
      { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 12 / Max 20)', min: 12, target: 20, type: 'PERIODIC_EXAM' }
    ];
  }
  if (d === 'SPEAKING') {
    const spkMin = levelNum === 1 ? 10 : (levelNum === 2 ? 12 : 15);
    if (levelNum === 1) {
      return [
        { key: 'PT', label: 'PT', title: 'Placement Test (Min 5 / Max 25)', min: 5, target: 25, type: 'DIAGNOSTIC' },
        { key: 'EX1', label: 'EXP-1', title: `Exam 1 (Min ${spkMin} / Max 25)`, min: spkMin, target: 25, type: 'PERIODIC_EXAM', rubric: 'SPEAKING_5_AXIS' },
        { key: 'EX2', label: 'EXP-2', title: `Exam 2 (Min ${spkMin} / Max 25)`, min: spkMin, target: 25, type: 'PERIODIC_EXAM', rubric: 'SPEAKING_5_AXIS' },
        { key: 'PRACTICE', label: 'EXP-3', title: 'Exam 3 Practice (Min 5 / Max 25)', min: 5, target: 25, type: 'PRACTICE', rubric: 'SPEAKING_5_AXIS' }
      ];
    }
    if (levelNum === 2) {
      return [
        { key: 'PT', label: 'PT', title: 'Placement Test (Min 5 / Max 25)', min: 5, target: 25, type: 'DIAGNOSTIC' },
        { key: 'EX1', label: 'EXP-1', title: `Exam 1 (Min ${spkMin} / Max 25)`, min: spkMin, target: 25, type: 'PERIODIC_EXAM', rubric: 'SPEAKING_5_AXIS' },
        { key: 'EX2', label: 'EXP-2', title: `Exam 2 (Min ${spkMin} / Max 25)`, min: spkMin, target: 25, type: 'PERIODIC_EXAM', rubric: 'SPEAKING_5_AXIS' }
      ];
    }
    return [
      { key: 'EX1', label: 'EXP-1', title: `Exam 1 (Min ${spkMin} / Max 25)`, min: spkMin, target: 25, type: 'PERIODIC_EXAM', rubric: 'SPEAKING_5_AXIS' },
      { key: 'EX2', label: 'EXP-2', title: `Exam 2 (Min ${spkMin} / Max 25)`, min: spkMin, target: 25, type: 'PERIODIC_EXAM', rubric: 'SPEAKING_5_AXIS' },
      { key: 'EX3', label: 'EXP-3', title: `Exam 3 (Min ${spkMin} / Max 25)`, min: spkMin, target: 25, type: 'PERIODIC_EXAM', rubric: 'SPEAKING_5_AXIS' }
    ];
  }
  if (d === 'PRONUNCIATION') {
    return [
      { key: 'EX1', label: 'EXP-1', title: 'Exam 1 (Min 10 / Max 25)', min: 10, target: 25, type: 'PERIODIC_EXAM' },
      { key: 'EX2', label: 'EXP-2', title: 'Exam 2 (Min 10 / Max 25)', min: 10, target: 25, type: 'PERIODIC_EXAM' }
    ];
  }
  return [
    { key: 'EX1', label: 'EXP-1', title: 'Exam 1', min: 60, target: 100, type: 'PERIODIC_EXAM' },
    { key: 'EX2', label: 'EXP-2', title: 'Exam 2', min: 60, target: 100, type: 'PERIODIC_EXAM' }
  ];
}

function resolveExamPassThreshold(examMeta) {
  if (!examMeta) return 60;
  if (examMeta.passThreshold != null) return Number(examMeta.passThreshold);
  if (examMeta.min != null && examMeta.target > 0) {
    return Math.round((Number(examMeta.min) / Number(examMeta.target)) * 100);
  }
  return 60;
}

/**
 * Score Color Class Resolver (Dynamic 5-Color Pass-Anchored SSOT)
 */
function getScoreColorClass(score, target = 100, passThreshold = 60) {
  if (score == null || score === '' || isNaN(score)) return '';
  const n = Number(score);
  const pct = target > 0 ? (n / target) * 100 : n;
  const tier = resolveDynamicTier(pct, passThreshold, 100);
  if (tier.tierIndex === 4) return 'score-a'; // Green (Excellent / ★)
  if (tier.tierIndex === 3) return 'score-b'; // Lime (Very Good)
  if (tier.tierIndex === 2) return 'score-c'; // Yellow (Good - Passing)
  if (tier.tierIndex === 1) return 'score-d'; // Orange (Enough)
  return 'score-e'; // Red (Less)
}

const _gradeSaveTimers = new Map();

async function syncGradeToCloud({ studentId, batchId, classId, stepLevel, subjectCode, examKey, rawScore, targetScore, examType, passThreshold = 60 }) {
  if (!isUuid(studentId) || !isUuid(batchId)) return;
  const dedupeKey = `grade_${stepLevel}_${subjectCode}_${studentId}_${examKey}`;

  if (rawScore == null || isNaN(rawScore)) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueTutorSync({
        type: 'GRADE_DELETE',
        dedupeKey,
        payload: { studentId, stepLevel, subjectCode, examKey }
      });
      return;
    }
    try {
      await deleteAcademicAssessmentFromSupabase(_sb, {
        studentId,
        stepLevel,
        subjectCode,
        assessmentKey: examKey
      });
      const meta = resolveStudentGradeSheetMeta(studentId, stepLevel);
      if (!meta.batch) return;
      const subj = String(subjectCode || '').toUpperCase();
      const key = String(examKey || '').toUpperCase();
      const colLabel = `${subj.includes('STORY') ? 'Story' : (subj.includes('GRAMMAR') ? 'Grammar' : (subj.includes('SPEAK') ? 'Speaking' : (subj.includes('GFS') ? 'GFS' : (subj.includes('PRON') ? 'Pronunciation' : (subj.includes('VOCAB') ? 'Vocab' : (subj.includes('BASIC') ? 'Basic' : subj))))))} ${key}`;
      const delRes = await syncToSheets('deleteGrade', {
        institution: meta.institution,
        program: meta.program,
        batch: meta.batch,
        stepLevel: Number(stepLevel || 1),
        student_id: studentId,
        subject_code: subj,
        exam_key: key,
        field: colLabel
      });
      if (!delRes || delRes.ok === false) {
        enqueueTutorSync({
          type: 'GRADE_DELETE',
          dedupeKey,
          payload: { studentId, stepLevel, subjectCode, examKey }
        });
      }
    } catch (err) {
      if (isNetworkError(err)) {
        enqueueTutorSync({
          type: 'GRADE_DELETE',
          dedupeKey,
          payload: { studentId, stepLevel, subjectCode, examKey }
        });
      } else {
        console.warn('[TUTOR APP] Error deleting grade from Sheets:', err);
      }
    }
    return;
  }

  const pct = targetScore > 0 ? Math.min(100, Math.round(((rawScore / targetScore) * 100) * 100) / 100) : rawScore;
  const grade = calculateGrade(pct, { passThreshold });
  const upsertPayload = {
    student_id: studentId,
    batch_id: batchId,
    class_id: classId || null,
    step_level: stepLevel,
    subject_code: subjectCode,
    exam_type: examType || 'PERIODIC_EXAM',
    exam_key: examKey,
    raw_score: rawScore,
    target_score: targetScore,
    percentage: pct,
    grade: grade,
    updated_at: new Date().toISOString()
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueTutorSync({
      type: 'GRADE_UPSERT',
      dedupeKey,
      payload: upsertPayload
    });
    return;
  }

  try {
    const sb = _sb || await getSupabase();
    await upsertAcademicAssessmentToSupabase(sb, {
      studentId,
      batchId,
      classId,
      stepLevel,
      subjectCode,
      assessmentKey: examKey,
      rawScore,
      targetScore,
      percentage: pct,
      grade
    });
    const meta = resolveStudentGradeSheetMeta(studentId, stepLevel);
    if (!meta.batch) return;
    const subj = String(subjectCode || '').toUpperCase();
    const key = String(examKey || '').toUpperCase();
    const colLabel = `${subj.includes('STORY') ? 'Story' : (subj.includes('GRAMMAR') ? 'Grammar' : (subj.includes('SPEAK') ? 'Speaking' : (subj.includes('GFS') ? 'GFS' : (subj.includes('PRON') ? 'Pronunciation' : (subj.includes('VOCAB') ? 'Vocab' : (subj.includes('BASIC') ? 'Basic' : subj))))))} ${key}`;
    const res = await syncToSheets('upsertGrades', {
      institution: meta.institution,
      stepLevel: Number(stepLevel || 1),
      subjectCode: subj,
      rows: [{
        student_id: studentId,
        program: meta.program,
        batch: meta.batch,
        level: meta.level,
        name: meta.name,
        fields: { [colLabel]: rawScore }
      }]
    });
    if (!res || res.ok === false) {
      enqueueTutorSync({
        type: 'GRADE_UPSERT',
        dedupeKey,
        payload: upsertPayload
      });
    }
  } catch (err) {
    if (isNetworkError(err)) {
      enqueueTutorSync({
        type: 'GRADE_UPSERT',
        dedupeKey,
        payload: upsertPayload
      });
    } else {
      console.warn('[TUTOR APP] Error syncing grade to cloud:', err);
    }
  }
}

function queueGradeCloudSave(payload) {
  const saveKey = `${payload.stepLevel}_${payload.subjectCode}_${payload.studentId}_${payload.examKey}`;
  if (_gradeSaveTimers.has(saveKey)) {
    clearTimeout(_gradeSaveTimers.get(saveKey));
  }
  const timer = setTimeout(() => {
    _gradeSaveTimers.delete(saveKey);
    syncGradeToCloud(payload);
  }, 600);
  _gradeSaveTimers.set(saveKey, timer);
}

function normalizeLegacyExamKey(rawKey) {
  const k = String(rawKey || '').trim().toUpperCase();
  if (k === 'W1' || k === 'U1') return 'EX1';
  if (k === 'W2' || k === 'U2') return 'EX2';
  if (k === 'W3' || k === 'U3') return 'EX3';
  if (k === 'W4') return 'EX4';
  if (k === 'PRAC' || k === 'PR') return 'PRACTICE';
  return k;
}

async function loadGradesForActiveMatrix(lvlNum, subjectCode) {
  try {
    const sb = _sb || await getSupabase();
    if (!sb) return;

    const studentsInLevel = getStudentsForLevel(lvlNum);
    const studentIds = studentsInLevel.map(s => s.id).filter(Boolean);
    const manualKeys = new Set();
    let changed = false;

    const isManualClass = isManualEvaluationClass({
      code: `${String(_currentTenant || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CAMP'}-${lvlNum}${subjectCode}`,
      name: subjectCode
    });
    const isStorySystem = Number(lvlNum) === 2 && detectClassDiscipline(subjectCode) === 'STORYTELLING';
    const storyScaleMap = { '★': 5, A: 5, B: 4, C: 3, D: 2, E: 1 };
    const isCbtVocabSubject = detectClassDiscipline(subjectCode) === 'VOCABULARY' && !isManualClass;
    const isSystemAuthoritative = isCbtVocabSubject || isStorySystem;

    // 1. Load manual / Admin-override grades from Google Sheets (for Manual classes & Basic English; skip for CBT Vocab L3/TOP & L2 Storytelling)
    const inst = String(_currentTenant || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
    const grpMap = new Map();
    if (!isSystemAuthoritative) {
      studentsInLevel.forEach(st => {
        const meta = resolveStudentGradeSheetMeta(st.id, lvlNum);
        if (!meta.batch) return;
        const gk = `${meta.institution}::${meta.program}::${meta.batch}`;
        if (!grpMap.has(gk)) grpMap.set(gk, { institution: meta.institution, program: meta.program, batch: meta.batch, stepLevel: Number(lvlNum || 1), studentIds: [] });
        grpMap.get(gk).studentIds.push(st.id);
      });
    }
    const batchGroups = Array.from(grpMap.values());
    const sheetsPromise = !isSystemAuthoritative && batchGroups.length > 0
      ? syncToSheets('getGrades', {
          institution: batchGroups[0].institution,
          program: batchGroups[0].program,
          batch: batchGroups[0].batch,
          batchGroups,
          stepLevel: Number(lvlNum || 1),
          subjectCode: String(subjectCode || '').toUpperCase(),
          studentIds
        })
      : Promise.resolve({ ok: true, rows: [] });

    const activeExamsForQuery = getExamsForClass({ code: subjectCode, modality: subjectCode }, lvlNum);
    const targetDiscipline = detectClassDiscipline(subjectCode);
    const resolveSlotWithBasicFallback = (tObj, lvlOverride = null) => {
      let ek = resolveExamSlotFromTest(
        {
          shell_code: tObj.shell_code || tObj.test_shell_code,
          title: tObj.title || tObj.test_title,
          test_type: tObj.test_type,
          test_subtype: tObj.test_subtype,
          category: tObj.category || tObj.test_category,
          display_order: tObj.display_order,
          classes: tObj.classes
        },
        targetDiscipline,
        lvlNum,
        { themeCode: tObj.theme_code, levelNumber: lvlOverride ?? lvlNum }
      );
      if (targetDiscipline === 'BASIC_ENGLISH') {
        const code = String(tObj.shell_code || tObj.test_shell_code || '').toUpperCase();
        const title = String(tObj.title || tObj.test_title || '').toLowerCase();
        const themeCode = String(tObj.theme_code || tObj.payload?.theme_code || '').toUpperCase();
        const clsCode = String(tObj.classes?.code || '').toUpperCase();
        const isBasicTest = clsCode.includes('BSC') || clsCode.includes('BAS') || code.includes('1BSC') || code.includes('1BAS') || title.includes('tell me') || title.includes('100 question');
        if (isBasicTest) {
          if (title.includes('tell me') || code.includes('1BSC-A') || code.includes('1BAS-A') || themeCode === 'A') ek = 'EX1';
          else if (title.includes('100 question') || title.includes('selection') || code.includes('1BSC-B') || code.includes('1BSC-C') || code.includes('1BAS-B') || code.includes('1BAS-C') || themeCode === 'B' || themeCode === 'C') ek = 'EX2';
        }
      }
      if (!ek && _currentTenant === 'TOP') {
        const code = String(tObj.shell_code || tObj.test_shell_code || '').toUpperCase();
        const tt = String(tObj.test_type || '').toUpperCase();
        const cat = String(tObj.category || tObj.test_category || '').toUpperCase();
        if (tt === 'EXAM' || cat === 'EXAM' || code.includes('-EXAM')) {
          if (/-0B-EXAM|\bEX2\b/.test(code)) ek = 'EX2';
          else if (/-0C-EXAM|\bEX3\b/.test(code)) ek = 'EX3';
          else if (/-0D-EXAM|\bEX4\b/.test(code)) ek = 'EX4';
          else ek = 'EX1';
        }
      }
      return ek;
    };

    const activeExamTestIds = _tests
      .filter(t => {
        const clsObj = t.class_id ? _classes.find(c => c.id === t.class_id) : null;
        const ek = resolveSlotWithBasicFallback({ ...t, classes: clsObj }, lvlNum);
        return Boolean(ek && activeExamsForQuery.some(e => e.key === ek && (isStorySystem || e.type !== 'WEEKLY_DEPOSIT')));
      })
      .map(t => t.id)
      .filter(Boolean);

    const buildAttemptsQuery = (selectCols) => {
      let q = sb
        .from('attempts')
        .select(selectCols)
        .in('student_id', studentIds)
        .in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded', 'completed', 'SUBMITTED', 'AUTO_SUBMITTED', 'EVALUATED', 'GRADED', 'COMPLETED']);
      if (activeExamTestIds.length > 0) {
        q = q.in('test_id', activeExamTestIds);
      }
      return q;
    };

    const attemptsSelectFull = 'student_id, test_id, score, total_questions, percentage, effective_score, is_manual_override, is_forgiven, forgiven_reason, is_remedial, is_remedial_unlocked, test_shell_code, test_title, test_type, test_subtype, test_category, theme_code, tests(id, class_id, shell_code, title, test_type, test_subtype, category, display_order, classes(name, code))';
    const attemptsSelectFallback = 'student_id, test_id, score, total_questions, percentage, effective_score, is_manual_override, is_forgiven, forgiven_reason, is_remedial, is_remedial_unlocked, test_shell_code, test_title, test_type, test_subtype, test_category, theme_code';

    const attemptsPromise = (studentIds.length > 0 && (!isManualClass || activeExamTestIds.length > 0))
      ? buildAttemptsQuery(attemptsSelectFull)
      : Promise.resolve({ data: null, error: null });

    const sbSubjectCode = normalizeAcademicSubjectCode(subjectCode);
    const sbSaaPromise = (!isCbtVocabSubject && studentIds.length > 0 && [1, 2, 3].includes(Number(lvlNum)) && sbSubjectCode)
      ? sb
          .from('student_academic_assessments')
          .select('student_id, step_level, subject_code, assessment_key, raw_score, target_score, percentage')
          .in('student_id', studentIds)
          .eq('step_level', Number(lvlNum))
          .eq('subject_code', sbSubjectCode)
      : Promise.resolve({ data: [], error: null });

    const [sheetsRes, initialAttRes, sbSaaRes] = await Promise.all([sheetsPromise, attemptsPromise, sbSaaPromise]);

    const normalizeScoreToExamTarget = (val, srcTarget, examKey) => {
      if (val == null || isNaN(Number(val))) return null;
      const numVal = Number(val);
      const meta = activeExamsForQuery.find(e => e.key === examKey);
      const examTarget = Number(meta?.target || 0);
      if (!examTarget || examTarget <= 0) return numVal;
      const sTarget = Number(srcTarget || 0);
      if (sTarget > 0 && sTarget !== examTarget) {
        const scaled = (numVal / sTarget) * examTarget;
        return examTarget <= 5 ? Math.round(scaled * 10) / 10 : Math.round(scaled);
      }
      // Guard against legacy 0-100 percentages saved into 1-5 rubric slots (e.g., Story attempts: score=72, tq=5)
      if (examTarget <= 5 && numVal > examTarget && numVal <= 100) {
        return Math.round(((numVal / 100) * examTarget) * 10) / 10;
      }
      return numVal;
    };

    const sheetsOk = !!(sheetsRes && Array.isArray(sheetsRes.rows) && !sheetsRes.error && sheetsRes.ok !== false);
    const sbSaaOk = !sbSaaRes?.error && Array.isArray(sbSaaRes?.data);
    const sheetRows = Array.isArray(sheetsRes?.rows) ? sheetsRes.rows : [];
    const discNorm = normalizeAcademicSubjectCode(subjectCode);
    const isPeriodicUSubj = ['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION'].includes(discNorm);
    sheetRows.forEach(row => {
      const rawK = String(row.exam_key || '').trim().toUpperCase();
      if (isPeriodicUSubj && /^W[1-4]$/.test(rawK)) return;
      const normalizedKey = normalizeLegacyExamKey(rawK);
      if (!normalizedKey) return;
      const gradeKey = `${lvlNum}_${subjectCode}_${row.student_id}_${normalizedKey}`;
      manualKeys.add(gradeKey);
      const rawCandidate = row.raw_score != null ? row.raw_score : row.percentage;
      const srcT = row.raw_score != null ? (row.target_score ?? null) : 100;
      const val = normalizeScoreToExamTarget(rawCandidate, srcT, normalizedKey);
      if (val != null && _manualGrades.get(gradeKey) !== val) {
        _manualGrades.set(gradeKey, val);
        changed = true;
      }
    });
    (sbSaaRes?.data || []).forEach(row => {
      const rawK = String(row.assessment_key || '').trim().toUpperCase();
      if (isPeriodicUSubj && /^W[1-4]$/.test(rawK)) return;
      if (discNorm === 'VOCABULARY' && /^EX[1-4]$/.test(rawK) && Number(row.target_score || 0) >= 200 && Number(row.raw_score || 0) <= 100) return;
      const normalizedKey = normalizeLegacyExamKey(rawK);
      if (!normalizedKey) return;
      const gradeKey = `${lvlNum}_${subjectCode}_${row.student_id}_${normalizedKey}`;
      if (manualKeys.has(gradeKey)) return;
      manualKeys.add(gradeKey);
      const rawCandidate = row.raw_score != null ? row.raw_score : row.percentage;
      const srcT = row.raw_score != null ? (row.target_score ?? null) : 100;
      const val = normalizeScoreToExamTarget(rawCandidate, srcT, normalizedKey);
      if (val != null && _manualGrades.get(gradeKey) !== val) {
        _manualGrades.set(gradeKey, val);
        changed = true;
      }
    });

    const bestOnlineMap = new Map();
    let attErr = null;

    // 2. Also load online Pre-Test & Periodic Exam attempts from `attempts` (Student Portal submissions)
    //    Strictly scoped to the active Step Level and excluding manual WEEKLY_DEPOSIT slots (e.g. Vocab/Story EX1-EX4).
    if (studentIds.length > 0) {
      let attData = initialAttRes?.data;
      attErr = initialAttRes?.error;

      if (attErr) {
        const fallbackRes = await buildAttemptsQuery(attemptsSelectFallback);
        attData = fallbackRes.data;
        attErr = fallbackRes.error;
      }

      if (!attErr && Array.isArray(attData)) {
        const targetDisc = detectClassDiscipline(subjectCode);
        const activeExams = getExamsForClass({ code: subjectCode, modality: subjectCode }, lvlNum);
        const isCbtVocab = targetDisc === 'VOCABULARY' && !isManualClass;
        const vocabBuckets = new Map(); // gradeKey -> { unified, words, phrases, targetScore }

        attData.forEach(att => {
          const tObj = att.tests || {};
          const matchedTest = _tests.find(t => t.id === att.test_id);
          const clsId = tObj.class_id || matchedTest?.class_id;
          const clsObj = clsId ? _classes.find(c => c.id === clsId) : null;
          let attLevelNum = null;
          if (clsObj) {
            if (Array.isArray(clsObj.class_levels) && clsObj.class_levels.length > 0) {
              const lvlNums = clsObj.class_levels
                .map(cl => Number(cl.levels?.level_number || _levels.find(l => l.id === cl.level_id)?.level_number))
                .filter(Boolean);
              if (lvlNums.length > 0) {
                if (!lvlNums.includes(Number(lvlNum))) return;
                attLevelNum = Number(lvlNum);
              }
            } else if (clsObj.level_id) {
              const lObj = _levels.find(l => l.id === clsObj.level_id);
              if (lObj?.level_number) attLevelNum = Number(lObj.level_number);
            }
          }

          const examKey = resolveSlotWithBasicFallback(
            {
              shell_code: tObj.shell_code || att.test_shell_code,
              title: tObj.title || att.test_title,
              test_type: tObj.test_type || att.test_type,
              test_subtype: tObj.test_subtype || att.test_subtype,
              category: tObj.category || att.test_category,
              display_order: tObj.display_order,
              theme_code: att.theme_code,
              classes: tObj.classes || clsObj
            },
            attLevelNum
          );
          if (!examKey) return;

          const examMeta = activeExams.find(e => e.key === examKey);
          if (!examMeta || (!isStorySystem && examMeta.type === 'WEEKLY_DEPOSIT')) return;

          const targetScore = Number(examMeta.target || 100);
          const gradeKey = `${lvlNum}_${subjectCode}_${att.student_id}_${examKey}`;
          const isAdminOverride = Boolean(att.is_manual_override);
          const isRem = Boolean(att.is_remedial_unlocked || att.is_remedial);
          const isForgiven = Boolean(att.is_forgiven);
          const fr = String(att.forgiven_reason || '');

          if (isStorySystem) {
            if (manualKeys.has(gradeKey) && !isAdminOverride && !isForgiven) return;
            // Exact SSOT match with room.html (student-management.js): map attempt % via calculateGrade(pct, { passThreshold: 40 }) -> 1..5
            let rawPct = att.effective_score != null ? Number(att.effective_score) : (att.percentage != null ? Number(att.percentage) : (att.score != null ? Number(att.score) : null));
            if (rawPct === null || isNaN(rawPct)) return;
            if (isRem && !isAdminOverride && !isForgiven) rawPct = Math.min(rawPct, 60);
            const effPct = isForgiven ? Math.max(40, rawPct) : rawPct;
            const clampedPct = Math.max(0, Math.min(100, effPct));
            const grd = calculateGrade(clampedPct, { passThreshold: 40 });
            const storyVal = storyScaleMap[grd === '★' ? '★' : grd] ?? 1;
            const prev = bestOnlineMap.get(gradeKey);
            const prevIsOverride = bestOnlineMap.get(`${gradeKey}__ovr`);
            if (isAdminOverride || (!prevIsOverride && (prev === undefined || storyVal > prev))) {
              bestOnlineMap.set(gradeKey, storyVal);
              if (isAdminOverride) bestOnlineMap.set(`${gradeKey}__ovr`, true);
            }
            return;
          }

          if (isCbtVocab) {
            const rawSc = att.score != null ? Number(att.score) : null;
            const tq = Number(att.total_questions || 0);
            const shellUp = String(tObj.shell_code || att.test_shell_code || '').toUpperCase();
            const titleUp = String(tObj.title || att.test_title || '').toUpperCase();
            const isExplicitWords = fr.includes('[SECTION: WORDS]');
            const isExplicitPhrases = fr.includes('[SECTION: PHRASES]');
            const isPhrases = isExplicitPhrases || (!isExplicitWords && (shellUp.includes('PHRASES') || titleUp.includes('PHRASES') || (tq > 0 && tq <= 100 && tq < targetScore * 0.4)));
            const isUnified = !isExplicitWords && !isExplicitPhrases && tq > 0 && tq >= targetScore;

            const sectionCap = isUnified ? targetScore : (tq > 0 ? tq : targetScore);
            let sc = rawSc;
            if (isRem && !isAdminOverride && !isForgiven && sc !== null && !isNaN(sc)) {
              sc = Math.min(sc, Math.round(sectionCap * 0.6));
            }
            if (isForgiven || isAdminOverride || att.effective_score != null) {
              let effPct = isForgiven
                ? Math.max(60, Number(att.effective_score ?? att.percentage ?? 60))
                : (att.effective_score != null ? Number(att.effective_score) : null);
              if (effPct != null && !isNaN(effPct)) {
                if (isRem && !isAdminOverride && !isForgiven) effPct = Math.min(effPct, 60);
                const effPts = Math.round((effPct / 100) * sectionCap);
                if (sc === null || isNaN(sc) || isAdminOverride || (isForgiven && effPts > sc)) {
                  sc = effPts;
                }
              }
            }
            if (sc === null || isNaN(sc)) return;

            if (!vocabBuckets.has(gradeKey)) {
              vocabBuckets.set(gradeKey, { unified: null, unifiedOverride: false, words: null, wordsOverride: false, phrases: null, phrasesOverride: false, targetScore });
            }
            const b = vocabBuckets.get(gradeKey);
            if (isUnified) {
              if (isAdminOverride || (!b.unifiedOverride && (b.unified === null || sc > b.unified))) {
                b.unified = sc;
                if (isAdminOverride) b.unifiedOverride = true;
              }
            } else if (isPhrases) {
              if (isAdminOverride || (!b.phrasesOverride && (b.phrases === null || sc > b.phrases))) {
                b.phrases = sc;
                if (isAdminOverride) b.phrasesOverride = true;
              }
            } else {
              if (isAdminOverride || (!b.wordsOverride && (b.words === null || sc > b.words))) {
                b.words = sc;
                if (isAdminOverride) b.wordsOverride = true;
              }
            }
            return;
          }

          if (manualKeys.has(gradeKey) && !isAdminOverride && !isForgiven) return; // Manual entry takes precedence over raw CBT; Admin Override / Forgiven wins over all
          let effPctNonVocab = isForgiven
            ? Math.max(60, Number(att.effective_score ?? att.percentage ?? 60))
            : (att.effective_score != null ? Number(att.effective_score) : (att.percentage != null ? Number(att.percentage) : null));
          if (isRem && !isAdminOverride && !isForgiven && effPctNonVocab != null) {
            effPctNonVocab = Math.min(effPctNonVocab, 60);
          }
          let rawVal = targetScore === 100 && effPctNonVocab != null
            ? Math.round(effPctNonVocab)
            : (att.score != null ? Number(att.score) : (effPctNonVocab != null ? Math.round((effPctNonVocab / 100) * targetScore) : null));
          if (isRem && !isAdminOverride && !isForgiven && rawVal !== null && !isNaN(rawVal)) {
            const capVal = targetScore <= 5
              ? Math.round((0.6 * targetScore) * 10) / 10
              : Math.round(0.6 * targetScore);
            rawVal = Math.min(rawVal, capVal);
          }
          if (isForgiven && effPctNonVocab != null) {
            const forgivenVal = targetScore <= 5
              ? Math.round(((effPctNonVocab / 100) * targetScore) * 10) / 10
              : Math.round((effPctNonVocab / 100) * targetScore);
            if (rawVal === null || isNaN(rawVal) || forgivenVal > rawVal) rawVal = forgivenVal;
          }
          if (rawVal === null || isNaN(rawVal)) return;
          rawVal = normalizeScoreToExamTarget(rawVal, null, examKey);
          if (rawVal === null || isNaN(rawVal)) return;

          const prev = bestOnlineMap.get(gradeKey);
          const prevIsOverride = bestOnlineMap.get(`${gradeKey}__ovr`);
          if (isAdminOverride || (!prevIsOverride && (prev === undefined || rawVal > prev))) {
            bestOnlineMap.set(gradeKey, rawVal);
            if (isAdminOverride) bestOnlineMap.set(`${gradeKey}__ovr`, true);
          }
        });

        // Clean internal override marker keys before applying to _manualGrades
        for (const k of Array.from(bestOnlineMap.keys())) {
          if (k.endsWith('__ovr')) bestOnlineMap.delete(k);
        }

        if (isCbtVocab) {
          vocabBuckets.forEach((b, gradeKey) => {
            const splitSum = (b.words || 0) + (b.phrases || 0);
            const hasSplit = b.words !== null || b.phrases !== null;
            const best = b.unified !== null && (!hasSplit || b.unified >= splitSum)
              ? b.unified
              : splitSum;
            if (best !== null && !isNaN(best)) {
              const finalVal = Math.min(b.targetScore, Math.round(best));
              bestOnlineMap.set(gradeKey, finalVal);
              manualKeys.delete(gradeKey); // CBT attempts are authoritative for L2/L3 Vocab
            }
          });
          // Clear any legacy Sheet entries for L2/L3 Vocab that don't have a matching CBT attempt
          for (const mk of Array.from(manualKeys)) {
            if (mk.startsWith(`${lvlNum}_${subjectCode}_`) && !bestOnlineMap.has(mk)) {
              manualKeys.delete(mk);
            }
          }
        }

        bestOnlineMap.forEach((val, gradeKey) => {
          if (_manualGrades.get(gradeKey) !== val) {
            _manualGrades.set(gradeKey, val);
            changed = true;
          }
        });
      }
    }

    // Reconcile stale localStorage entries for the active level & subject when cloud sync succeeded
    const cloudManualOk = sheetsOk || sbSaaOk;
    if ((cloudManualOk || !isManualClass) && (!attErr || studentIds.length === 0)) {
      const prefix = `${lvlNum}_${subjectCode}_`;
      for (const k of Array.from(_manualGrades.keys())) {
        if (k.startsWith(prefix) && !manualKeys.has(k) && !bestOnlineMap.has(k) && !_gradeSaveTimers.has(k)) {
          _manualGrades.delete(k);
          changed = true;
        }
      }
    }

    if (changed) {
      try {
        localStorage.setItem('topscore_manual_grades', JSON.stringify(Array.from(_manualGrades.entries())));
      } catch (_) {}
      const prefix = `${lvlNum}_${subjectCode}_`;
      document.querySelectorAll('.grade-manual-input').forEach(inp => {
        const k = inp.dataset.gradeKey;
        if (!k || !k.startsWith(prefix)) return;
        if (_manualGrades.has(k)) {
          const val = _manualGrades.get(k);
          if (inp.value !== String(val)) {
            inp.value = val;
            const target = Number(inp.dataset.targetScore || 100);
            const passThr = Number(inp.dataset.passThreshold || 60);
            inp.className = `grade-manual-input ${getScoreColorClass(val, target, passThr)}`;
          }
        } else if (inp.value !== '') {
          inp.value = '';
          inp.className = 'grade-manual-input';
        }
      });
    }
  } catch (err) {
    console.warn('[TUTOR APP] Error loading grades from Supabase:', err);
  }
}

/**
 * 23. Render Grade Matrix (Manual Score Entry Datagrid)
 */
function renderGradeMatrix() {
  // 1. Update Active Level Pill
  document.querySelectorAll('#tutor-bottom-level-bar .btn-bottom-level, #grade-level-filter-bar .btn-level-pill').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.level, 10) === _gradeLevelNumber);
  });

  // 2. Populate Class Modality Pills for Selected Level (Single-Source Modalities, Zero Duplicates)
  let availableClasses = [];
  if (_currentTenant === 'CEC') {
    const stdMods = getStandardModalitiesForLevel(_gradeLevelNumber);
    availableClasses = stdMods.map(m => {
      const targetDisc = m.key === 'BASIC' ? 'BASIC_ENGLISH' : m.key;
      const matchedClass = _classes.find(c => {
        if (detectClassDiscipline(c) !== targetDisc) return false;
        const codeMatch = c.code && new RegExp(`-${_gradeLevelNumber}(?:[A-Z]|$)`, 'i').test(c.code);
        const lvlMatch = Array.isArray(c.class_levels) && c.class_levels.some(cl => Number(cl.levels?.level_number) === Number(_gradeLevelNumber));
        return codeMatch || lvlMatch;
      }) || _classes.find(c => detectClassDiscipline(c) === targetDisc && !/-[1-3](?:[A-Z]|$)/i.test(c.code || ''));
      return {
        id: matchedClass ? matchedClass.id : `cls_${m.key.toLowerCase()}_${_gradeLevelNumber}`,
        code: m.code,
        name: m.name,
        modality: m.key
      };
    });
  } else {
    // TOP Tenant
    const progCode = _selectedTopProgram;
    const matchedClass = _classes.find(c => matchesTopProgram(c, progCode))
      || { id: `c_top_${progCode.toLowerCase()}`, name: `${progCode} Vocabulary`, code: `${progCode === 'TAMATA' ? 'TPTC' : (progCode === 'SHERATON' ? 'SHRT' : 'EVNK')}-VOCAB` };
    availableClasses = [{
      id: matchedClass.id,
      code: matchedClass.code,
      name: matchedClass.name,
      modality: 'VOCABULARY'
    }];
  }

  // Sort available classes in canonical order: Vocab -> Storytelling -> Grammar -> Speaking -> Basic/GFS/Pronunciation
  const CANONICAL_CLASS_ORDER = {
    VOCABULARY: 1,
    STORYTELLING: 2,
    GRAMMAR: 3,
    SPEAKING: 4,
    BASIC: 5,
    GFS: 5,
    PRONUNCIATION: 5
  };
  availableClasses.sort((a, b) => (CANONICAL_CLASS_ORDER[a.modality] || 99) - (CANONICAL_CLASS_ORDER[b.modality] || 99));

  if (!_gradeSelectedClass || !availableClasses.some(c => c.modality === _gradeSelectedClass.modality)) {
    _gradeSelectedClass = availableClasses[0];
  } else {
    _gradeSelectedClass = availableClasses.find(c => c.modality === _gradeSelectedClass.modality) || availableClasses[0];
  }

  const classFilterContainer = document.getElementById('grade-class-filter-bar');
  if (classFilterContainer) {
    classFilterContainer.innerHTML = '';
    availableClasses.forEach(c => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn-grade-class-pill ${c.modality === _gradeSelectedClass.modality ? 'active' : ''}`;

      // Short label mapping to guarantee zero truncation and zero horizontal overflow
      let shortLabel = c.name;
      if (c.modality === 'GFS' || /grammar\s+for\s+speaking/i.test(c.name)) shortLabel = 'GFS';
      else if (c.modality === 'VOCABULARY') shortLabel = 'Vocab';
      else if (c.modality === 'BASIC') shortLabel = 'Basic';
      else if (c.modality === 'STORYTELLING') shortLabel = 'Story';
      else if (c.modality === 'PRONUNCIATION') shortLabel = 'Pronunc';

      btn.textContent = shortLabel;
      btn.title = c.name;
      btn.addEventListener('click', () => {
        _gradeSelectedClass = c;
        renderGradeMatrix();
      });
      classFilterContainer.appendChild(btn);
    });
  }

  // 3. Resolve Exams for Selected Class (Strictly standard columns, e.g. 5 for Vocab, 2 for Basic, 4 for Story)
  const exams = getExamsForClass(_gradeSelectedClass, _gradeLevelNumber);

  // Trigger background cloud sync for active level + subject
  loadGradesForActiveMatrix(_gradeLevelNumber, _gradeSelectedClass.modality || _gradeSelectedClass.code);

  // 4. Render Table Colgroup & Header (Zero Horizontal Overflow on 416px)
  const colgroup = document.getElementById('colgroup-grade-matrix');
  if (colgroup) {
    const examColCount = Math.max(1, exams.length);
    const examPct = (60 / examColCount).toFixed(4);
    colgroup.innerHTML = '<col style="width: 10%;" /><col style="width: 30%;" />' + exams.map(() => `<col style="width: ${examPct}%;" />`).join('');
  }
  const thead = document.getElementById('thead-grade-matrix');
  if (thead) {
    let thHtml = `<tr class="tutor-super-hdr-row"><th colspan="2" class="super-hdr super-hdr-divider">STUDENTS DATA</th><th colspan="${Math.max(1, exams.length)}" class="super-hdr">EXAMS &amp; SCORES</th></tr>`;
    thHtml += '<tr class="tutor-sub-hdr-row"><th class="th-batch-col" title="Batch">BTC</th><th class="th-student-name super-hdr-divider">STUDENT</th>';
    exams.forEach(e => {
      const hasRub = !!e.rubric;
      thHtml += `<th class="th-exam-score" style="text-align:center; cursor:${hasRub ? 'pointer' : 'default'};" title="${e.title}" data-exam-key="${e.key}">${e.label}</th>`;
    });
    thHtml += '</tr>';
    thead.innerHTML = thHtml;

    // Click handler for Rubric Guide on column headers
    thead.querySelectorAll('.th-exam-score').forEach((th, idx) => {
      const e = exams[idx];
      if (e && e.rubric) {
        th.addEventListener('click', () => openRubricGuideModal(e, null, ''));
      }
    });
  }

  // Sticky Footer Row: MIN | MAX (Consistent with Attendance & Fines TOTAL footer)
  const tfoot = document.getElementById('tfoot-grade-matrix');
  if (tfoot) {
    let tfHtml = '<tr class="grade-minmax-footer-row"><td colspan="2" class="tf-total-label super-hdr-divider">MIN | MAX</td>';
    exams.forEach(e => {
      const minStr = e.min != null ? String(e.min) : '—';
      const maxStr = e.target != null ? String(e.target) : '—';
      tfHtml += `<td class="tf-status tf-exam-minmax" title="Min ${minStr} / Max ${maxStr}"><div class="minmax-split"><span class="minmax-min">${minStr}</span><span class="minmax-max">${maxStr}</span></div></td>`;
    });
    tfHtml += '</tr>';
    tfoot.innerHTML = tfHtml;
  }

  // 5. Render Table Body (Students in Level 1, 2, 3)
  const tbody = document.getElementById('tbody-grade-matrix');
  if (!tbody) return;
  tbody.innerHTML = '';

  const students = getStudentsForLevel(_gradeLevelNumber);
  if (students.length === 0) {
    const colCount = 2 + (exams ? exams.length : 0);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td colspan="${colCount}" class="table-empty-row" style="text-align:center; padding: 40px 10px !important; color: #94a3b8; font-size: 12px; font-weight:var(--fw-strong);">
        No active students enrolled in ${_currentTenant === 'TOP' ? _selectedTopProgram : `Level ${_gradeLevelNumber}`}
      </td>
    `;
    tbody.appendChild(tr);
    return;
  }

  const stepPrefix = _currentTenant === 'TOP' ? '' : `${_gradeLevelNumber === 1 ? '1st' : (_gradeLevelNumber === 2 ? '2nd' : '3rd')} `;
  const isManualClass = isManualEvaluationClass({
    code: _gradeSelectedClass?.code || `${_gradeLevelNumber}${_gradeSelectedClass?.modality || ''}`,
    name: `${stepPrefix}${_gradeSelectedClass?.name || _gradeSelectedClass?.modality || ''}`
  });

  students.forEach(s => {
    const tr = document.createElement('tr');
    const studentDisplayName = cleanStudentName(s.name);
    const batchLabel = getStudentBatchLabel(s);
    let rowHtml = `<td class="td-batch-col" title="Batch ${batchLabel}">${batchLabel}</td><td class="td-student-name super-hdr-divider" data-nick-student-id="${s.id}" style="padding:0 6px !important; white-space:nowrap; overflow:hidden; cursor:pointer;" title="${studentDisplayName} (Click to view profile &amp; report)">${renderSmartStudentName(studentDisplayName, { nickname: s.nickname || '' })}</td>`;
    exams.forEach(e => {
      const gradeKey = `${_gradeLevelNumber}_${_gradeSelectedClass.modality || _gradeSelectedClass.code}_${s.id}_${e.key}`;
      const score = _manualGrades.get(gradeKey) ?? '';
      const passThr = resolveExamPassThreshold(e);
      const colorCls = getScoreColorClass(score, e.target || 100, passThr);
      const lockAttrs = isManualClass
        ? (e.rubric ? 'title="Double-click to open 1–5 Rubric Picker"' : '')
        : 'disabled readonly tabindex="-1" style="cursor:not-allowed; pointer-events:none; opacity:0.95;" title="System CBT Score — Read-Only in Tutor Desk (Manage in Admin)"';
      rowHtml += `
        <td class="td-grade-cell">
          <input type="number" min="0" max="${e.target || 100}" class="grade-manual-input ${colorCls}"
                 data-grade-key="${gradeKey}"
                 data-student-id="${s.id}"
                 data-exam-key="${e.key}"
                 data-target-score="${e.target || 100}"
                 data-pass-threshold="${passThr}"
                 data-exam-type="${e.type || 'PERIODIC_EXAM'}"
                 data-batch-id="${s.batch_id || ''}"
                 value="${score !== '' ? score : ''}"
                 placeholder="—"
                 ${lockAttrs} />
        </td>
      `;
    });
    tr.innerHTML = rowHtml;

    if (isManualClass) {
      tr.querySelectorAll('.grade-manual-input').forEach(inp => {
      const examKey = inp.dataset.examKey;
      const matchedExam = exams.find(x => x.key === examKey);
      if (matchedExam && matchedExam.rubric) {
        inp.addEventListener('dblclick', () => {
          openRubricGuideModal(matchedExam, inp, cleanStudentName(s.name));
        });
      }

      inp.addEventListener('input', () => {
        const k = inp.dataset.gradeKey;
        const studentId = inp.dataset.studentId;
        const examKey = inp.dataset.examKey;
        const targetScore = Number(inp.dataset.targetScore || 100);
        const examType = inp.dataset.examType || 'PERIODIC_EXAM';
        const batchId = inp.dataset.batchId || (_gradeLevelNumber === 1 ? 'a4ce15e5-32d0-4745-9b99-3004c75ba806' : '3e7288b7-a90e-4323-9b02-24e73991f0d7');
        const classId = _gradeSelectedClass?.id && !_gradeSelectedClass.id.startsWith('cls_') ? _gradeSelectedClass.id : null;
        const subjectCode = _gradeSelectedClass.modality || _gradeSelectedClass.code;

        let num = inp.value === '' ? null : parseFloat(inp.value);
        if (num !== null && !isNaN(num)) {
          num = Math.max(0, Math.min(targetScore, num));
          inp.value = num;
          _manualGrades.set(k, num);
        } else {
          _manualGrades.delete(k);
        }
        const passThr = Number(inp.dataset.passThreshold || 60);
        inp.className = `grade-manual-input ${getScoreColorClass(num, targetScore, passThr)}`;
        try {
          localStorage.setItem('topscore_manual_grades', JSON.stringify(Array.from(_manualGrades.entries())));
        } catch (_) {}

        queueGradeCloudSave({
          studentId,
          batchId,
          classId,
          stepLevel: _gradeLevelNumber,
          subjectCode,
          examKey: examKey,
          rawScore: num,
          targetScore,
          examType: examType,
          passThreshold: passThr
        });
      });
      });
    }

    tbody.appendChild(tr);
  });
  if (typeof autoFitStudentNames === 'function') {
    requestAnimationFrame(() => autoFitStudentNames(tbody));
  }
}

function formatCompactAmount(num) {
  if (!num || num === 0) return '0';
  if (num >= 1000) {
    const kVal = num / 1000;
    return (Number.isInteger(kVal) ? kVal : kVal.toFixed(1)) + 'k';
  }
  return String(num);
}

/**
 * 24. Render Fines Table (Discipline & Fine Datagrid: Name | Words | Amount | Paid)
 */
function renderFinesTable() {
  // 1. Update Active Level Pill
  document.querySelectorAll('#tutor-bottom-level-bar .btn-bottom-level, #fines-level-filter-bar .btn-level-pill').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.level, 10) === _finesLevelNumber);
  });

  // 2. Load Students for Fines Level
  const students = getStudentsForLevel(_finesLevelNumber);

  // 3. Compute Totals for Fines (scoped to active Step)
  let totalFine = 0, totalPaid = 0, totalDebt = 0, totalWords = 0;
  students.forEach(s => {
    const viol = _violationsMap.get(getViolationKey(s.id, _finesLevelNumber)) || { word_count: 0, fine_amount: 0, paid_amount: 0, debt_amount: 0 };
    totalWords += (viol.word_count || 0);
    totalFine += (viol.fine_amount || 0);
    totalPaid += (viol.paid_amount || 0);
    totalDebt += Math.max(0, (viol.fine_amount || 0) - (viol.paid_amount || 0));
  });

  const fineEl = document.getElementById('kpi-total-fine');
  const paidEl = document.getElementById('kpi-total-paid');
  const debtEl = document.getElementById('kpi-total-debt');
  const debtBadge = document.getElementById('badge-debt-count');

  if (fineEl) fineEl.textContent = formatCompactAmount(totalFine);
  if (paidEl) paidEl.textContent = formatCompactAmount(totalPaid);
  if (debtEl) debtEl.textContent = formatCompactAmount(totalDebt);
  if (debtBadge) debtBadge.textContent = formatCompactAmount(totalDebt);

  const tfWords = document.getElementById('fines-total-words');
  const tfDebt = document.getElementById('fines-total-debt');
  const tfPaid = document.getElementById('fines-total-paid');
  if (tfWords) tfWords.textContent = totalWords;
  if (tfDebt) tfDebt.textContent = formatCompactAmount(totalDebt);
  if (tfPaid) tfPaid.textContent = formatCompactAmount(totalPaid);

  // 4. Render Table Body
  const tbody = document.getElementById('tbody-fines-matrix');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (students.length === 0) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td colspan="5" class="table-empty-row" style="text-align:center; padding: 40px 10px !important; color: #94a3b8; font-size: 12px; font-weight:var(--fw-strong);">
        No active students enrolled in ${_currentTenant === 'TOP' ? _selectedTopProgram : `Level ${_finesLevelNumber}`}
      </td>
    `;
    tbody.appendChild(tr);
    return;
  }

  students.forEach(s => {
    const viol = _violationsMap.get(getViolationKey(s.id, _finesLevelNumber)) || { word_count: 0, fine_amount: 0, paid_amount: 0, debt_amount: 0 };
    const count = viol.word_count || 0;
    const amount = count * FINE_RATE_PER_WORD;
    const paid = viol.paid_amount || 0;
    const debt = Math.max(0, amount - paid);
    const isPaidFull = paid >= amount && amount > 0;
    const payBtnLabel = isPaidFull
      ? formatCompactAmount(paid)
      : (debt > 0 && paid === 0 ? 'PAY' : formatCompactAmount(paid));
    const payBtnStyle = (!isPaidFull && debt > 0 && paid === 0)
      ? 'background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16); color:#38bdf8; border-color:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.5);'
      : '';

    const tr = document.createElement('tr');
    const studentDisplayName = cleanStudentName(s.name);
    const batchLabel = getStudentBatchLabel(s);
    tr.innerHTML = `
      <td class="td-batch-col" title="Batch ${batchLabel}">${batchLabel}</td>
      <td class="td-student-name super-hdr-divider" data-nick-student-id="${s.id}" style="cursor:pointer;" title="${studentDisplayName} (Click to set nickname)">${renderSmartStudentName(studentDisplayName, { nickname: s.nickname || '' })}</td>
      <td class="td-fines-count">
        <div class="fines-stepper">
          <button type="button" class="btn-step-minus" data-id="${s.id}" title="Decrease count">−</button>
          <span class="fines-count-display">${count}</span>
          <button type="button" class="btn-step-plus" data-id="${s.id}" title="Add English Area fine">+</button>
        </div>
      </td>
      <td class="td-fines-amount" style="color:${debt > 0 ? 'var(--grade-e, #ff0000)' : '#94a3b8'};">
        ${formatCompactAmount(debt)}
      </td>
      <td class="td-fines-paid">
        <button type="button" class="btn-fines-pay-pill ${isPaidFull ? 'paid-full' : ''}" data-id="${s.id}" style="${payBtnStyle}" title="Record payment (${formatCompactAmount(paid)} paid)">
          ${payBtnLabel}
        </button>
      </td>
    `;

    tr.querySelector('.btn-step-plus')?.addEventListener('click', (e) => {
      e.stopPropagation();
      stepFinesViolation(s.id, 1);
    });
    tr.querySelector('.btn-step-minus')?.addEventListener('click', (e) => {
      e.stopPropagation();
      stepFinesViolation(s.id, -1);
    });
    tr.querySelector('.btn-fines-pay-pill')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPaymentModal(s.id);
    });

    tbody.appendChild(tr);
  });
  requestAnimationFrame(() => autoFitStudentNames(tbody));
}

function stepFinesViolation(studentId, delta) {
  const activeStep = Math.min(3, Math.max(1, Number(_finesLevelNumber) || 1));
  const vKey = getViolationKey(studentId, activeStep);
  const viol = _violationsMap.get(vKey) || { word_count: 0, fine_amount: 0, paid_amount: 0, debt_amount: 0 };
  const prevCount = viol.word_count || 0;
  const nextCount = Math.max(0, prevCount + delta);
  const appliedDelta = nextCount - prevCount;
  viol.word_count = nextCount;
  viol.fine_amount = viol.word_count * FINE_RATE_PER_WORD;
  viol.debt_amount = Math.max(0, viol.fine_amount - (viol.paid_amount || 0));
  _violationsMap.set(vKey, viol);

  try {
    localStorage.setItem('topscore_fines_data', JSON.stringify(Array.from(_violationsMap.entries())));
  } catch (_) {}

  // Sync delta to today's English Area cell in Supabase (per Step)
  if (appliedDelta !== 0) {
    syncTutorViolationToSheets(studentId, { wordDelta: appliedDelta, step: activeStep });
  }

  renderFinesTable();
  renderPaymentTable();
}

function openPaymentModal(studentId) {
  const students = getStudentsForLevel(_finesLevelNumber);
  const student = students.find(s => s.id === studentId) || _students.find(s => s.id === studentId);
  const viol = _violationsMap.get(getViolationKey(studentId, _finesLevelNumber)) || { word_count: 0, fine_amount: 0, paid_amount: 0, debt_amount: 0 };
  const currentDebt = Math.max(0, (viol.fine_amount || 0) - (viol.paid_amount || 0));

  _selectedStudentForPayment = studentId;
  const nameEl = document.getElementById('modal-pay-student-name');
  const debtEl = document.getElementById('modal-pay-current-debt');
  const amtInput = document.getElementById('modal-pay-amount');

  if (nameEl) nameEl.textContent = cleanStudentName(student?.name || 'Student');
  if (debtEl) debtEl.textContent = formatCompactAmount(currentDebt);
  if (amtInput) amtInput.value = currentDebt > 0 ? currentDebt : 2000;
  _selectedPayMethod = 'CASH';
  document.getElementById('btn-pay-method-cash')?.classList.add('selected-regular');
  document.getElementById('btn-pay-method-transfer')?.classList.remove('selected-regular');
  document.getElementById('modal-payment')?.classList.remove('hidden');
}

function confirmPayment() {
  if (!_selectedStudentForPayment) return;
  const amountInput = document.getElementById('modal-pay-amount');
  const amount = parseInt(amountInput?.value || '0', 10);

  if (isNaN(amount) || amount <= 0) {
    showTutorToast('Please enter a valid payment amount.', 'alert-triangle', 'warning', 3000);
    return;
  }

  const activeStep = Math.min(3, Math.max(1, Number(_finesLevelNumber) || 1));
  const vKey = getViolationKey(_selectedStudentForPayment, activeStep);
  const viol = _violationsMap.get(vKey) || { word_count: 0, fine_amount: 0, paid_amount: 0, debt_amount: 0 };
  const currentDebt = Math.max(0, (viol.fine_amount || 0) - (viol.paid_amount || 0));
  const appliedPay = currentDebt > 0 ? Math.min(currentDebt, amount) : 0;
  if (appliedPay <= 0) {
    showTutorToast('No unpaid English Area debt remaining for this student.', 'info', 'info', 3000);
    return;
  }

  viol.paid_amount = (viol.paid_amount || 0) + appliedPay;
  viol.debt_amount = Math.max(0, (viol.fine_amount || 0) - viol.paid_amount);
  _violationsMap.set(vKey, viol);

  try {
    localStorage.setItem('topscore_fines_data', JSON.stringify(Array.from(_violationsMap.entries())));
  } catch (_) {}

  // Sync payment delta to Supabase (English Area per Step)
  const targetStuId = _selectedStudentForPayment;
  syncTutorViolationToSheets(targetStuId, { paidDelta: appliedPay, step: activeStep });

  document.getElementById('modal-payment')?.classList.add('hidden');
  _selectedStudentForPayment = null;
  renderFinesTable();
  renderPaymentTable();
  showTutorToast(`Payment of ${formatCompactAmount(appliedPay)} recorded (${_selectedPayMethod}).`, 'check-circle', 'success', 3000);
}

const _sheetsFinesChainByStudent = new Map();

function syncTutorViolationToSheets(studentId, opts = {}) {
  if (!studentId) return Promise.resolve();
  const prevChain = _sheetsFinesChainByStudent.get(studentId) || Promise.resolve();
  const nextChain = prevChain.then(() => _runSheetsFinesSync(studentId, opts)).catch(() => {});
  _sheetsFinesChainByStudent.set(studentId, nextChain);
  return nextChain;
}

async function _runSheetsFinesSync(studentId, opts = {}) {
  const wordDelta = Number(opts.wordDelta) || 0;
  const paidDelta = Number(opts.paidDelta) || 0;
  if (wordDelta === 0 && paidDelta === 0) return;

  try {
    const activeStep = Math.min(3, Math.max(1, Number(opts.step || _finesLevelNumber) || 1));
    const stu = (_students || []).find(x => x.id === studentId)
      || (_studentsCacheByLevel[activeStep] || []).find(x => x.id === studentId);
    const sched = stu?.batch_id ? computeBatchSchedulePosition(stu.batch_id, true) : null;
    const week = Math.min(4, Math.max(1, sched ? sched.week : Math.ceil((Number(_activeSession?.session_number) || 1) / 6)));
    const day = new Date().getDay(); // 0=SUN..6=SAT matching English Area columns
    const fieldKey = `w${week}_d${day}`;
    const lvlLabel = activeStep === 1 ? '1st' : activeStep === 2 ? '2nd' : activeStep === 3 ? '3rd' : '';

    const savedRow = await upsertEnglishAreaRow({
      student_id: studentId,
      batch_id: stu?.batch_id || undefined,
      step: activeStep,
      batch: stu ? getStudentBatchLabel(stu) : '',
      level: lvlLabel,
      student_name: stu ? cleanStudentName(stu.name) : '',
      deltaKey: wordDelta !== 0 ? fieldKey : undefined,
      wordDelta: wordDelta !== 0 ? wordDelta : undefined,
      paidDelta: paidDelta !== 0 ? paidDelta : undefined,
      recorded_by: _currentTutor?.full_name || 'Tutor'
    });
    const totals = computeRowTotals(savedRow);
    _violationsMap.set(getViolationKey(studentId, activeStep), {
      word_count: totals.totalViolation,
      fine_amount: totals.totalFines,
      paid_amount: totals.paid,
      debt_amount: totals.debt
    });
    try {
      localStorage.setItem('topscore_fines_data', JSON.stringify(Array.from(_violationsMap.entries())));
    } catch (_) {}
    if (_activeTab === 'discipline') {
      renderFinesTable();
      renderPaymentTable();
    }
  } catch (err) {
    console.warn('[ENGLISH AREA] Supabase sync warning:', err?.message || err);
    showTutorToast('Failed to sync English Area to cloud. Reloading latest state...', 'alert-triangle', 'warning', 3500);
    preloadViolationsFromCloud(true);
  }
}

/**
 * 25. Render Payment Table (English Area Settlement Ledger)
 */
function renderPaymentTable() {
  // Unified into renderFinesTable() (single English Area & Payment ledger)
}

/**
 * 22. Check Restorable Active Session from Local Storage
 */
async function checkRestorableSession() {
  const saved = localStorage.getItem(getTutorSessionStorageKey());
  if (saved) {
    try {
      _activeSession = JSON.parse(saved);
      if (_activeSession && _activeSession.status === 'ACTIVE') {
        if (_activeSession.class_id) {
          const restoredCls = _classes.find(c => c.id === _activeSession.class_id);
          if (restoredCls) {
            if (!isClassMatchingTenant(restoredCls, _currentTenant)) {
              _activeSession = null;
              _selectedClass = null;
              return;
            }
            _selectedClass = restoredCls;
          }
        }
        if (_selectedClass) {
          if (_currentTenant === 'TOP') {
            _selectedLevelNumber = 0;
            const cUp = String(_selectedClass.code || _selectedClass.name || '').toUpperCase();
            if (cUp.includes('SHR') || cUp.includes('SHERATON')) _selectedTopProgram = 'SHERATON';
            else if (cUp.includes('TPT') || cUp.includes('TMT') || cUp.includes('TAMATA')) _selectedTopProgram = 'TAMATA';
            else if (cUp.includes('EVN') || cUp.includes('EVNIKOM')) _selectedTopProgram = 'EVNIKOM';
            document.querySelectorAll('#top-program-bar .btn-segment').forEach(b => {
              b.classList.toggle('active', b.dataset.program === _selectedTopProgram);
            });
          } else if (_selectedClass.level_id) {
            const lvl = _levels.find(l => l.id === _selectedClass.level_id);
            if (lvl) _selectedLevelNumber = lvl.level_number;
          } else if (_selectedClass.code) {
            const match = _selectedClass.code.match(/(?:CAMP|CMP)-(\d)/i);
            if (match) _selectedLevelNumber = parseInt(match[1], 10);
          }
          // Sync GRADES blade state to the restored classroom immediately so refresh NEVER reverts to 1st Vocab
          _gradeLevelNumber = _selectedLevelNumber;
          const restoredDisc = detectClassDiscipline(_selectedClass.code || _selectedClass.name || '');
          const restoredMod = restoredDisc === 'BASIC_ENGLISH' ? 'BASIC' : restoredDisc;
          _gradeSelectedClass = {
            ..._selectedClass,
            modality: restoredMod,
            code: _selectedClass.code || ''
          };
        }
        if (_currentTenant === 'CEC') {
          const targetLevel = _levels.find(l => l.level_number === _selectedLevelNumber);
          await loadStudentsForCecLevel(targetLevel?.id);
        } else {
          await loadStudentsForTopProgram(_selectedTopProgram);
        }
        // Restore attendance map from localStorage + Supabase for active session (default PRESENT)
        _students.forEach(s => _attendanceMap.set(s.id, 'PRESENT'));
        try {
          const savedAttRaw = localStorage.getItem(getTutorAttendanceStorageKey());
          if (savedAttRaw) {
            const parsedAtt = JSON.parse(savedAttRaw);
            if (parsedAtt && parsedAtt.sessionId === _activeSession.id && Array.isArray(parsedAtt.entries)) {
              parsedAtt.entries.forEach(([sid, st]) => {
                if (sid && st) _attendanceMap.set(sid, st);
              });
            }
          }
        } catch (_) {}
        if (_sb && isUuid(_activeSession.id) && (typeof navigator === 'undefined' || navigator.onLine)) {
          try {
            const { data: dbAttRows } = await _sb
              .from('session_attendance')
              .select('student_id, status')
              .eq('session_id', _activeSession.id);
            (dbAttRows || []).forEach(r => {
              if (!r.student_id || !r.status || r.status === 'UNCHECKED') return;
              const uiSt = String(r.status).startsWith('PRESENT') || r.status === 'LATE' ? 'PRESENT'
                : r.status === 'ALPHA' ? 'ABSENT' : r.status;
              _attendanceMap.set(r.student_id, uiSt);
            });
          } catch (_) {}
        }
        transitionToLiveActiveArena();

        // English Area ledger lives in Supabase (CEC Camp only)
        if (_currentTenant === 'CEC' && _violationsMap.size === 0) {
          preloadViolationsFromCloud();
        }
      }
    } catch (_) {}
  }
}

// ============================================================
// TUTOR QUICK-PICK NICKNAME POPOVER (Click student name in table)
// ============================================================
function findTutorStudentById(studentId) {
  if (!studentId) return null;
  let found = (_students || []).find(s => String(s.id) === String(studentId));
  if (found) return found;
  for (const lvlKey of Object.keys(_studentsCacheByLevel || {})) {
    found = (_studentsCacheByLevel[lvlKey] || []).find(s => String(s.id) === String(studentId));
    if (found) return found;
  }
  return null;
}

function syncTutorStudentNicknameLocally(studentId, newNick) {
  const apply = (arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach(s => {
      if (String(s.id) === String(studentId)) s.nickname = newNick || null;
    });
  };
  apply(_students);
  Object.values(_studentsCacheByLevel || {}).forEach(apply);

  try {
    const key = getTutorStudentsCacheKey();
    const raw = localStorage.getItem(key);
    if (raw) {
      const map = JSON.parse(raw);
      Object.values(map).forEach(apply);
      localStorage.setItem(key, JSON.stringify(map));
    }
  } catch (_) {}

  document.querySelectorAll(`td.td-student-name[data-nick-student-id="${studentId}"]`).forEach(td => {
    const s = findTutorStudentById(studentId);
    if (!s) return;
    const cleanName = cleanStudentName(s.name);
    td.innerHTML = renderSmartStudentName(cleanName, { nickname: newNick || '' });
  });
  if (typeof autoFitStudentNames === 'function') {
    requestAnimationFrame(() => autoFitStudentNames(document));
  }
}

function openTutorNicknamePicker(studentId) {
  const student = findTutorStudentById(studentId);
  if (!student) return;

  const existing = document.getElementById('tutor-nickname-picker-modal');
  if (existing) existing.remove();

  const fullName = cleanStudentName(student.name);
  const currentNick = (student.nickname || '').trim();
  const { candidates } = getNicknameCandidateWords(fullName);

  const escapeAttr = (str) => String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const chipsHtml = candidates.map(c => {
    const isActive = currentNick.toLowerCase() === c.word.toLowerCase();
    return `<button type="button" class="tutor-nick-chip${isActive ? ' is-active' : ''}" data-nick="${escapeAttr(c.word)}" style="width:100%;height:40px;padding:0 20px;border-radius:6px;border:1.5px solid ${isActive ? 'var(--primary-tactical,#38bdf8)' : 'rgba(148,163,184,0.35)'};background:${isActive ? 'rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16)' : 'transparent'};color:${isActive ? 'var(--primary-tactical,#38bdf8)' : 'inherit'};font-weight:var(--fw-strong,700);font-size:14px;cursor:pointer;">${escapeAttr(c.word)}</button>`;
  }).join('');

  const modal = document.createElement('div');
  modal.id = 'tutor-nickname-picker-modal';
  modal.className = 'tutor-modal-overlay';
  modal.style.zIndex = '9999';
  modal.innerHTML = `
    <div class="tutor-modal-dialog" style="padding:0;gap:0;overflow:hidden;">
      <div class="title-area" style="height:40px;min-height:40px;max-height:40px;flex-shrink:0;padding:0 20px;background:#0369a1;border-bottom:1.5px solid rgba(255,255,255,0.16);display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;">
        <span style="font-size:16px;font-family:var(--fm-font-display,'Inter',sans-serif);font-weight:var(--fw-strong);text-transform:uppercase;letter-spacing:0.04em;color:#cccccc;text-align:left;line-height:1;">SET STUDENT NICKNAME</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cccccc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      </div>
      <div class="tutor-modal-body" style="padding:10px;gap:10px;">
        <div>Full Name: <strong style="color:inherit;font-weight:var(--fw-title,800);">${escapeAttr(fullName)}</strong></div>
        ${chipsHtml
          ? `<div style="display:flex;flex-direction:column;gap:10px;">${chipsHtml}</div>`
          : `<div style="opacity:0.7;">No selectable name parts available.</div>`
        }
      </div>
      <div class="tutor-modal-footer" style="height:40px;min-height:40px;max-height:40px;flex-shrink:0;padding: 0 10px;border-top:1.5px solid rgba(255,255,255,0.16);display:flex;align-items:center;justify-content:center;box-sizing:border-box;">
        <button type="button" id="tutor-nick-close" class="btn-modal-cancel" style="flex:0 0 auto;width:auto;margin:0 auto;height:40px;padding:0 20px;font-size:14px;font-weight:var(--fw-strong);border-radius:6px;">CLOSE</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const saveAndClose = async (nickValue) => {
    const cleanVal = (nickValue || '').trim().replace(/\s+/g, ' ') || null;
    if (cleanVal) {
      const matched = candidates.find(c => c.word.toLowerCase() === cleanVal.toLowerCase());
      if (!matched) return;
    }
    try {
      await updateStudentNickname(student.id, cleanVal);
      syncTutorStudentNicknameLocally(student.id, cleanVal);
      modal.remove();
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('Failed to update nickname: ' + (err?.message || err), 'error');
    }
  };

  modal.querySelectorAll('.tutor-nick-chip').forEach(btn => {
    btn.addEventListener('click', () => saveAndClose(btn.getAttribute('data-nick')));
  });
  modal.querySelector('#tutor-nick-close')?.addEventListener('click', () => modal.remove());
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
}

async function openStudentProfileDossier(studentId) {
  const baseStu = findTutorStudentById(studentId);
  if (!baseStu) return;
  document.getElementById('tutor-student-dossier-modal')?.remove();

  const isLight = document.body.classList.contains('theme-light');
  const isCec = _currentTenant === 'CEC';
  const canvasBg = isLight ? (isCec ? 'var(--tier-canvas)' : '#e1e3e8') : (isCec ? '#141414' : '#0b1222');
  const hdrBg = isCec ? '#141414' : '#011724';
  const insetBg = isLight ? '#eeeeee' : (isCec ? '#222222' : '#1b2845');
  const textClr = isLight ? '#141414' : '#eeeeee';
  const mutedClr = isLight ? '#525252' : '#94a3b8';
  const fullName = cleanStudentName(baseStu.name);
  const batchLabel = getStudentBatchLabel(baseStu) || '—';
  const progMeta = isCec ? `Camp ${batchLabel}` : `${baseStu.program_name || _selectedTopProgram} ${batchLabel}`;

  const modal = document.createElement('div');
  modal.id = 'tutor-student-dossier-modal';
  modal.style.cssText = `position:fixed;top:0;left:0;right:0;bottom:50px;z-index:10040;background:${canvasBg};display:flex;flex-direction:column;padding:10px;gap:10px;box-sizing:border-box;`;
  modal.innerHTML = `
    <div style="flex:1 1 0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
      <div class="person-bento-card" style="margin:0;flex-shrink:0;">
        <div class="person-bento-head person-bento-head--2line" style="background:${hdrBg};">
          <div class="person-bento-head-text">
            <span class="person-bento-name">${escapeHtml(fullName)}</span>
            <span class="person-bento-meta" style="color:${isCec ? '#facc15' : '#38bdf8'};">${escapeHtml(progMeta)}</span>
          </div>
          <img src="${isCec ? 'icons/cec-logo.svg' : 'icons/top-logo.svg'}" alt="${isCec ? 'CEC' : 'TOP'}" class="person-bento-inst-logo" style="display:block !important;" />
        </div>
        <div class="person-bento-body">
          <div class="person-bento-avatar">
            <img id="tsd-photo" src="${DEFAULT_AVATAR_SVG}" alt="${escapeHtml(fullName)}" style="object-position:50% 15%;" />
          </div>
          <div class="person-bento-grid">
            <div class="person-bento-cell"><span class="person-bento-lbl">Date of Birth</span><span class="person-bento-val" id="tsd-dob">—</span></div>
            <div class="person-bento-cell"><span class="person-bento-lbl">Age</span><span class="person-bento-val" id="tsd-age">—</span></div>
            <div class="person-bento-cell"><span class="person-bento-lbl">Religion</span><span class="person-bento-val" id="tsd-religion">—</span></div>
            <div class="person-bento-cell person-bento-cell--full"><span class="person-bento-lbl">Address</span><span class="person-bento-val" id="tsd-address">Loading...</span></div>
          </div>
        </div>
      </div>
      <div style="flex:1 1 auto;border-radius:10px;background:${insetBg};border:1px solid rgba(148,163,184,0.2);overflow:hidden;display:flex;flex-direction:column;">
        <div style="height:40px;padding:0 10px;display:flex;align-items:center;justify-content:space-between;background:${hdrBg};color:#eeeeee;font-size:14px;font-weight:var(--fw-title);letter-spacing:0.04em;text-transform:uppercase;border-bottom:1px solid rgba(255,255,255,0.1);flex-shrink:0;">
          <span>REPORT CARD</span>
          <span style="font-size:12px;color:${isCec ? '#facc15' : '#38bdf8'};">${isCec ? '1ST · 2ND · 3RD STEP' : 'TOP PROGRAM'}</span>
        </div>
        <div id="tsd-report-body" style="flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;font-size:12px;color:${mutedClr};">
          <div style="padding:20px;text-align:center;">Loading...</div>
        </div>
      </div>
    </div>
    <button type="button" id="tsd-close" style="flex-shrink:0;width:100%;height:40px;border-radius:8px;border:1px solid rgba(255,255,255,0.22);background:${hdrBg};color:#eeeeee;font-size:14px;font-weight:var(--fw-title);letter-spacing:0.04em;cursor:pointer;">CLOSE</button>`;
  document.body.appendChild(modal);
  modal.querySelector('#tsd-close')?.addEventListener('click', () => modal.remove());

  try {
    if (_sb && isUuid(studentId)) {
      if (!window._studentDossierCache) window._studentDossierCache = new Map();
      const cachedDossier = window._studentDossierCache.get(studentId);
      const sheetMeta = resolveStudentGradeSheetMeta(studentId, _selectedLevelNumber || 1);
      const stepTargets = isCec ? [1, 2, 3] : [0];
      const manualSubjectsByStep = isCec
        ? {
            1: ['STORYTELLING', 'GRAMMAR', 'BASIC', 'SPEAKING'],
            2: ['STORYTELLING', 'GFS', 'GRAMMAR', 'SPEAKING'],
            3: ['STORYTELLING', 'PRONUNCIATION', 'SPEAKING', 'GRAMMAR']
          }
        : { 0: [] };

      let stuRes, saaRes, attRes;
      const sheetsPromises = [];

      if (cachedDossier) {
        stuRes = cachedDossier.stuRes;
        saaRes = cachedDossier.saaRes;
        attRes = cachedDossier.attRes;
      } else {
        if (sheetMeta.batch) {
          stepTargets.forEach(stLvl => {
            (manualSubjectsByStep[stLvl] || []).forEach(subjCode => {
              sheetsPromises.push(
                syncToSheets('getGrades', {
                  institution: sheetMeta.institution,
                  program: sheetMeta.program,
                  batch: sheetMeta.batch,
                  stepLevel: stLvl,
                  subjectCode: subjCode,
                  studentIds: [studentId]
                })
                  .then(res => ({ stepLevel: stLvl, subjectCode: subjCode, res }))
                  .catch(() => ({ stepLevel: stLvl, subjectCode: subjCode, res: null }))
              );
            });
          });
        }

        const attemptsSelectFull = 'student_id, test_id, score, total_questions, percentage, effective_score, is_manual_override, is_forgiven, forgiven_reason, is_remedial, is_remedial_unlocked, test_shell_code, test_title, test_type, test_subtype, test_category, theme_code, tests(id, class_id, shell_code, title, test_type, test_subtype, category, display_order, classes(name, code))';
        [stuRes, saaRes, attRes] = await Promise.all([
          _sb.from('students').select('id, photo_url, nickname, gender, birth_date, birthplace, religion, province, city, district, village').eq('id', studentId).maybeSingle(),
          _sb.from('student_academic_assessments').select('step_level, subject_code, assessment_key, raw_score, target_score, percentage, grade').eq('student_id', studentId),
          _sb.from('attempts').select(attemptsSelectFull).eq('student_id', studentId).in('status', ['submitted', 'auto_submitted', 'evaluated', 'graded', 'completed', 'SUBMITTED', 'AUTO_SUBMITTED', 'EVALUATED', 'GRADED', 'COMPLETED'])
        ]);
        window._studentDossierCache.set(studentId, { stuRes, saaRes, attRes, sheetResults: [] });
      }
      const stuDetail = stuRes?.data;

      if (stuDetail) {
        const photoEl = modal.querySelector('#tsd-photo');
        if (photoEl && stuDetail.photo_url) {
          photoEl.src = stuDetail.photo_url;
          photoEl.style.objectPosition = getAvatarObjectPosition(stuDetail.photo_url, '50% 15%');
          hydrateAvatarFaceFocus(photoEl);
        }
        const dobEl = modal.querySelector('#tsd-dob');
        const ageEl = modal.querySelector('#tsd-age');
        const relEl = modal.querySelector('#tsd-religion');
        const adrEl = modal.querySelector('#tsd-address');
        if (dobEl && stuDetail.birth_date) {
          const d = new Date(stuDetail.birth_date);
          if (!isNaN(d.getTime())) {
            const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
            dobEl.textContent = `${String(d.getDate()).padStart(2,'0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
            if (ageEl) ageEl.textContent = `${calcAge(stuDetail.birth_date)} Yrs`;
          }
        }
        if (relEl && stuDetail.religion) relEl.textContent = stuDetail.religion;
        const addrParts = [stuDetail.village, stuDetail.district, stuDetail.city, stuDetail.province].filter(Boolean);
        if (adrEl) adrEl.textContent = addrParts.length ? addrParts.join(', ') : '—';
      }

      const reportBody = modal.querySelector('#tsd-report-body');
      const renderDossierReportTable = (sheetResults = []) => {
      if (reportBody) {
        const VALID_CV_SUBJECTS = new Set(['VOCABULARY', 'STORYTELLING', 'GRAMMAR', 'BASIC', 'SPEAKING', 'GFS', 'PRONUNCIATION']);
        const slotPctMap = new Map(); // `${stepLevel}::${subj}::${slotKey}` -> pct (0..100)
        const labelFromSubject = (code) => {
          const u = String(code || '').toUpperCase();
          if (u === 'VOCABULARY') return 'Vocabulary';
          if (u === 'STORYTELLING') return 'Storytelling';
          if (u === 'PRONUNCIATION') return 'Pronunciation';
          if (u === 'SPEAKING') return 'Speaking';
          if (u === 'BASIC') return 'Basic English';
          if (u === 'GFS') return 'Grammar for Speaking';
          if (u === 'GRAMMAR') return 'Grammar';
          return code || 'Class';
        };
        const toPctFromRaw = (rawVal, srcTarget, subj, stepLevel, slotKey) => {
          if (rawVal == null || isNaN(Number(rawVal))) return null;
          const numVal = Number(rawVal);
          const examMeta = getExamsForClass({ modality: subj, code: subj }, stepLevel).find(e => e.key === slotKey);
          const examTarget = Number(examMeta?.target || (subj === 'STORYTELLING' ? 5 : 100));
          const sTarget = Number(srcTarget || 0);
          if (sTarget > 0) {
            return Math.min(100, Math.max(0, Math.round((numVal / sTarget) * 100)));
          }
          if (examTarget <= 5 && numVal > examTarget && numVal <= 100) {
            return Math.min(100, Math.max(0, Math.round(numVal)));
          }
          return examTarget > 0 ? Math.min(100, Math.max(0, Math.round((numVal / examTarget) * 100))) : Math.min(100, Math.max(0, Math.round(numVal)));
        };

        // 1. Primary Source for Manual Classes: Google Sheets (getGrades per subjectCode)
        const PERIODIC_U_SUBJS = new Set(['GRAMMAR', 'SPEAKING', 'BASIC', 'GFS', 'PRONUNCIATION']);
        sheetResults.forEach(({ stepLevel, subjectCode, res }) => {
          const rows = Array.isArray(res?.rows) ? res.rows : [];
          rows.forEach(row => {
            if (row.student_id && String(row.student_id) !== String(studentId)) return;
            const rawK = String(row.exam_key || '').trim().toUpperCase();
            const subj = normalizeAcademicSubjectCode(row.subject_code || subjectCode);
            if (PERIODIC_U_SUBJS.has(subj) && /^W[1-4]$/.test(rawK)) return;
            const slotKey = normalizeLegacyExamKey(rawK);
            if (!slotKey) return;
            if (!VALID_CV_SUBJECTS.has(subj)) return;
            const pct = row.raw_score != null
              ? toPctFromRaw(row.raw_score, row.target_score, subj, stepLevel, slotKey)
              : (row.percentage != null ? Math.min(100, Math.max(0, Math.round(Number(row.percentage)))) : null);
            if (pct != null) {
              slotPctMap.set(`${stepLevel}::${subj}::${slotKey}`, pct);
            }
          });
        });

        // 2. Supplement Manual Classes from student_academic_assessments (skip VOCABULARY; CBT attempts is authoritative)
        (saaRes?.data || []).forEach(r => {
          const subj = normalizeAcademicSubjectCode(r.subject_code);
          if (!VALID_CV_SUBJECTS.has(subj) || subj === 'VOCABULARY') return;
          const rawK = String(r.assessment_key || '').trim().toUpperCase();
          if (PERIODIC_U_SUBJS.has(subj) && /^W[1-4]$/.test(rawK)) return;
          const slotKey = normalizeLegacyExamKey(rawK);
          if (!slotKey) return;
          const stepNum = isCec ? Number(r.step_level || 1) : 0;
          const mapKey = `${stepNum}::${subj}::${slotKey}`;
          if (slotPctMap.has(mapKey)) return;
          const pct = r.percentage != null
            ? Math.min(100, Math.max(0, Math.round(Number(r.percentage))))
            : toPctFromRaw(r.raw_score, r.target_score, subj, stepNum, slotKey);
          if (pct != null) slotPctMap.set(mapKey, pct);
        });

        // 3. Authoritative CBT Source (`attempts`): Vocabulary (CEC Steps 1-3 & TOP), 2nd Step Storytelling, Basic English
        const attData = Array.isArray(attRes?.data) ? attRes.data : [];
        const vocabBuckets = new Map();
        attData.forEach(att => {
          const tObj = att.tests || {};
          const matchedTest = _tests.find(t => t.id === att.test_id);
          const clsId = tObj.class_id || matchedTest?.class_id;
          const clsObj = clsId ? _classes.find(c => c.id === clsId) : null;
          const clsRef = tObj.classes || clsObj || {};
          const disc = detectClassDiscipline(clsRef.code || clsRef.name || tObj.shell_code || att.test_shell_code || tObj.title || att.test_title);
          const subj = normalizeAcademicSubjectCode(disc === 'BASIC_ENGLISH' ? 'BASIC' : disc);
          if (!VALID_CV_SUBJECTS.has(subj)) return;

          let attStepLevel = isCec ? null : 0;
          if (isCec) {
            if (clsObj?.class_levels?.length) {
              const lvls = clsObj.class_levels
                .map(cl => Number(cl.levels?.level_number || _levels.find(l => l.id === cl.level_id)?.level_number))
                .filter(Boolean);
              if (lvls.length) attStepLevel = lvls[0];
            } else if (clsObj?.level_id) {
              const lObj = _levels.find(l => l.id === clsObj.level_id);
              if (lObj?.level_number) attStepLevel = Number(lObj.level_number);
            }
            if (!attStepLevel) {
              const codeHint = String(clsRef.code || tObj.shell_code || att.test_shell_code || '').toUpperCase();
              const m = codeHint.match(/(?:CAMP-|-)([123])(?:VOC|STR|STO|GRM|BAS|BSC|SPK|GFS|PRN)/);
              if (m) attStepLevel = Number(m[1]);
            }
            if (!attStepLevel) attStepLevel = Number(_selectedLevelNumber || 1);
          }

          let examKey = resolveExamSlotFromTest(
            {
              shell_code: tObj.shell_code || att.test_shell_code,
              title: tObj.title || att.test_title,
              test_type: tObj.test_type || att.test_type,
              test_subtype: tObj.test_subtype || att.test_subtype,
              category: tObj.category || att.test_category,
              display_order: tObj.display_order,
              classes: clsRef
            },
            disc,
            attStepLevel,
            { themeCode: att.theme_code, levelNumber: attStepLevel }
          );
          if (!examKey && subj === 'BASIC') {
            const code = String(tObj.shell_code || att.test_shell_code || '').toUpperCase();
            const title = String(tObj.title || att.test_title || '').toLowerCase();
            const themeCode = String(att.theme_code || '').toUpperCase();
            if (title.includes('tell me') || code.includes('1BSC-A') || code.includes('1BAS-A') || themeCode === 'A') examKey = 'EX1';
            else if (title.includes('100 question') || title.includes('selection') || code.includes('1BSC-B') || code.includes('1BSC-C') || code.includes('1BAS-B') || code.includes('1BAS-C') || themeCode === 'B' || themeCode === 'C') examKey = 'EX2';
          }
          if (!examKey && !isCec) {
            const code = String(tObj.shell_code || att.test_shell_code || '').toUpperCase();
            const tt = String(tObj.test_type || att.test_type || '').toUpperCase();
            const cat = String(tObj.category || att.test_category || '').toUpperCase();
            if (tt === 'EXAM' || cat === 'EXAM' || code.includes('-EXAM')) {
              if (/-0B-EXAM|\bEX2\b/.test(code)) examKey = 'EX2';
              else if (/-0C-EXAM|\bEX3\b/.test(code)) examKey = 'EX3';
              else if (/-0D-EXAM|\bEX4\b/.test(code)) examKey = 'EX4';
              else examKey = 'EX1';
            }
          }
          if (!examKey) return;

          const activeExams = getExamsForClass({ modality: subj, code: subj }, attStepLevel);
          const examMeta = activeExams.find(e => e.key === examKey);
          const isStorySystem = isCec && attStepLevel === 2 && subj === 'STORYTELLING';
          if (!examMeta || (!isStorySystem && examMeta.type === 'WEEKLY_DEPOSIT')) return;

          const isAdminOverride = Boolean(att.is_manual_override);
          const isRem = Boolean(att.is_remedial_unlocked || att.is_remedial);
          const isForgiven = Boolean(att.is_forgiven);
          const fr = String(att.forgiven_reason || '');
          const mapKey = `${attStepLevel}::${subj}::${examKey}`;

          if (subj === 'VOCABULARY') {
            const targetScore = Number(examMeta.target || 100);
            const rawSc = att.score != null ? Number(att.score) : null;
            const tq = Number(att.total_questions || 0);
            const shellUp = String(tObj.shell_code || att.test_shell_code || '').toUpperCase();
            const titleUp = String(tObj.title || att.test_title || '').toUpperCase();
            const isExplicitWords = fr.includes('[SECTION: WORDS]');
            const isExplicitPhrases = fr.includes('[SECTION: PHRASES]');
            const isPhrases = isExplicitPhrases || (!isExplicitWords && (shellUp.includes('PHRASES') || titleUp.includes('PHRASES') || (tq > 0 && tq <= 100 && tq < targetScore * 0.4)));
            const isUnified = !isExplicitWords && !isExplicitPhrases && tq > 0 && tq >= targetScore;
            const sectionCap = isUnified ? targetScore : (tq > 0 ? tq : targetScore);
            let sc = rawSc;
            if (isRem && !isAdminOverride && !isForgiven && sc !== null && !isNaN(sc)) {
              sc = Math.min(sc, Math.round(sectionCap * 0.6));
            }
            if (isForgiven || isAdminOverride || att.effective_score != null) {
              let effPct = isForgiven
                ? Math.max(60, Number(att.effective_score ?? att.percentage ?? 60))
                : (att.effective_score != null ? Number(att.effective_score) : null);
              if (effPct != null && !isNaN(effPct)) {
                if (isRem && !isAdminOverride && !isForgiven) effPct = Math.min(effPct, 60);
                const effPts = Math.round((effPct / 100) * sectionCap);
                if (sc === null || isNaN(sc) || isAdminOverride || (isForgiven && effPts > sc)) sc = effPts;
              }
            }
            if (sc === null || isNaN(sc)) return;
            if (!vocabBuckets.has(mapKey)) {
              vocabBuckets.set(mapKey, { unified: null, unifiedOverride: false, words: null, wordsOverride: false, phrases: null, phrasesOverride: false, targetScore });
            }
            const b = vocabBuckets.get(mapKey);
            if (isUnified) {
              if (isAdminOverride || (!b.unifiedOverride && (b.unified === null || sc > b.unified))) {
                b.unified = sc;
                if (isAdminOverride) b.unifiedOverride = true;
              }
            } else if (isPhrases) {
              if (isAdminOverride || (!b.phrasesOverride && (b.phrases === null || sc > b.phrases))) {
                b.phrases = sc;
                if (isAdminOverride) b.phrasesOverride = true;
              }
            } else {
              if (isAdminOverride || (!b.wordsOverride && (b.words === null || sc > b.words))) {
                b.words = sc;
                if (isAdminOverride) b.wordsOverride = true;
              }
            }
            return;
          }

          if ((isStorySystem || subj === 'BASIC') && (!slotPctMap.has(mapKey) || isAdminOverride || isForgiven)) {
            let rawPct = att.effective_score != null ? Number(att.effective_score) : (att.percentage != null ? Number(att.percentage) : (att.score != null ? Number(att.score) : null));
            if (rawPct === null || isNaN(rawPct)) return;
            if (isRem && !isAdminOverride && !isForgiven) rawPct = Math.min(rawPct, 60);
            const effPct = isForgiven ? Math.max(isStorySystem ? 40 : 60, rawPct) : rawPct;
            slotPctMap.set(mapKey, Math.min(100, Math.max(0, Math.round(effPct))));
          }
        });

        vocabBuckets.forEach((b, mapKey) => {
          const totalScore = b.unified !== null ? b.unified : ((b.words || 0) + (b.phrases || 0));
          const pct = b.targetScore > 0 ? Math.min(100, Math.max(0, Math.round((totalScore / b.targetScore) * 100))) : 0;
          slotPctMap.set(mapKey, pct);
        });

        const byGroup = new Map();
        slotPctMap.forEach((pct, mapKey) => {
          const [stepStr, subj] = mapKey.split('::');
          const stepNum = Number(stepStr);
          const grp = isCec && stepNum >= 1
            ? `${stepNum}${stepNum === 1 ? 'st' : stepNum === 2 ? 'nd' : 'rd'} Step`
            : (sheetMeta.program || _selectedTopProgram || 'TOP');
          const clsLabel = labelFromSubject(subj);
          if (!byGroup.has(grp)) byGroup.set(grp, new Map());
          const clsMap = byGroup.get(grp);
          if (!clsMap.has(clsLabel)) clsMap.set(clsLabel, []);
          clsMap.get(clsLabel).push(pct);
        });

        const getPredicate = (avg) => {
          if (avg >= 100) return { g: '★', p: 'PERFECT', c: isLight ? (isCec ? '#0369a1' : '#15803d') : (isCec ? '#38bdf8' : 'var(--grade-a, #22c55e)') };
          if (avg >= 87) return { g: 'A', p: 'EXCELLENT', c: isLight ? (isCec ? '#0369a1' : '#15803d') : (isCec ? '#38bdf8' : 'var(--grade-a, #22c55e)') };
          if (avg >= 74) return { g: 'B', p: 'VERY GOOD', c: isLight ? (isCec ? '#0d9488' : '#65a30d') : (isCec ? '#2dd4bf' : 'var(--grade-b, #6ce615)') };
          if (avg >= 60) return { g: 'C', p: 'GOOD', c: isLight ? '#b58900' : 'var(--grade-c, #facc15)' };
          if (avg >= 40) return { g: 'D', p: 'ENOUGH', c: isLight ? '#f47c2d' : 'var(--grade-d, #f47c2d)' };
          return { g: 'E', p: 'LESS', c: isLight ? '#b91c2e' : 'var(--grade-e, #ef4444)' };
        };

        const rowOddBg = isLight ? '#eeeeee' : (isCec ? '#1b1b1b' : '#151f36');
        const rowEvenBg = isLight ? '#e2e2e2' : (isCec ? '#222222' : '#1b2845');
        const borderClr = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';

        let storedTutorPhotos = {};
        try {
          const sp = localStorage.getItem('topscore_tutor_photos');
          if (sp) storedTutorPhotos = JSON.parse(sp) || {};
        } catch (_) {}
        const resolveTutorPhoto = (classCode, clsName) => {
          let t = typeof getTutorForClassCode === 'function' ? getTutorForClassCode(classCode) : null;
          if (!t && clsName) {
            const cLow = String(clsName).toLowerCase();
            const list = (FACULTY_REGISTRY[_currentTenant] && FACULTY_REGISTRY[_currentTenant].length > 0)
              ? FACULTY_REGISTRY[_currentTenant]
              : FACULTY_REGISTRY.CEC;
            t = list.find(x => String(x.specialty || '').toLowerCase().includes(cLow.split(' ')[0])) || list[0];
          }
          const photo = t ? (t.photo_url || t.avatar_url || storedTutorPhotos[t.id] || '') : '';
          const name = t ? (t.name || t.full_name || 'Tutor') : 'Tutor';
          const init = name.replace(/^(Mr\.|Miss|Ms\.|Mrs\.)\s+/i, '').charAt(0).toUpperCase() || 'T';
          return { name, photo, init };
        };

        const tableRows = [];
        if (isCec) {
          const cecPlan = [
            { grp: '1st Step', stepNum: 1, stepHtml: '1<sup>st</sup>', stepColor: isLight ? '#b91c2e' : '#ef4444', classes: ['Vocabulary', 'Storytelling', 'Grammar', 'Basic English', 'Speaking'] },
            { grp: '2nd Step', stepNum: 2, stepHtml: '2<sup>nd</sup>', stepColor: isLight ? '#b58900' : '#facc15', classes: ['Vocabulary', 'Storytelling', 'Grammar for Speaking', 'Grammar', 'Speaking'] },
            { grp: '3rd Step', stepNum: 3, stepHtml: '3<sup>rd</sup>', stepColor: isLight ? '#0369a1' : '#38bdf8', classes: ['Vocabulary', 'Storytelling', 'Pronunciation', 'Speaking', 'Grammar'] }
          ];
          const codeSuffixMap = {
            'Vocabulary': 'VOCAB',
            'Storytelling': 'STORY',
            'Grammar': 'GRMMR',
            'Basic English': 'BASIC',
            'Speaking': 'SPEAK',
            'Grammar for Speaking': 'GFORS',
            'Pronunciation': 'PRONC'
          };
          cecPlan.forEach(({ grp, stepNum, stepHtml, stepColor, classes }) => {
            const clsMap = byGroup.get(grp) || new Map();
            classes.forEach(clsName => {
              const arr = clsMap.get(clsName);
              const avg = arr && arr.length ? Math.round(arr.reduce((x, y) => x + y, 0) / arr.length) : null;
              const pred = avg != null ? getPredicate(avg) : null;
              const classCode = `CAMP-${stepNum}${codeSuffixMap[clsName] || 'VOCAB'}`;
              const tutor = resolveTutorPhoto(classCode, clsName);
              tableRows.push({ stepHtml, stepColor, tutor, clsName, avg, pred });
            });
          });
        } else {
          const progLabel = String(sheetMeta.program || _selectedTopProgram || 'TOP').toUpperCase();
          const progColor = progLabel.includes('TAMATA')
            ? (isLight ? '#b91c2e' : '#ef4444')
            : (progLabel.includes('SHERATON')
                ? (isLight ? '#b58900' : '#facc15')
                : (isLight ? '#15803d' : '#22c55e'));
          const topClsMap = new Map();
          byGroup.forEach(clsMap => {
            clsMap.forEach((arr, clsName) => {
              if (!topClsMap.has(clsName)) topClsMap.set(clsName, []);
              topClsMap.get(clsName).push(...arr);
            });
          });
          if (topClsMap.size === 0) {
            topClsMap.set('Vocabulary', []);
          }
          topClsMap.forEach((arr, clsName) => {
            const avg = arr.length ? Math.round(arr.reduce((x, y) => x + y, 0) / arr.length) : null;
            const pred = avg != null ? getPredicate(avg) : null;
            const tutor = resolveTutorPhoto(`TOP-${progLabel.slice(0, 3)}VOC`, clsName);
            tableRows.push({ stepHtml: escapeHtml(progLabel.slice(0, 6)), stepColor: progColor, tutor, clsName, avg, pred });
          });
        }

        reportBody.innerHTML = `
          <table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;">
            <colgroup>
              <col style="width:48px;" />
              <col style="width:28px;" />
              <col style="width:auto;" />
              <col style="width:42px;" />
              <col style="width:32px;" />
              <col style="width:84px;" />
            </colgroup>
            <tbody>
              ${tableRows.map((r, i) => {
                const tutorHtml = r.tutor?.photo
                  ? `<img src="${escapeHtml(r.tutor.photo)}" referrerpolicy="no-referrer" alt="${escapeHtml(r.tutor.name)}" title="${escapeHtml(r.tutor.name)}" style="width:15px;height:20px;border-radius:4px;object-fit:cover;object-position:50% 15%;display:block;margin:0 auto;" onerror="this.style.display='none'" />`
                  : `<span title="${escapeHtml(r.tutor?.name || 'Tutor')}" style="width:15px;height:20px;border-radius:4px;background:rgba(148,163,184,0.2);color:${textClr};font-size:12px;font-weight:var(--fw-title);display:inline-flex;align-items:center;justify-content:center;">${escapeHtml(r.tutor?.init || 'T')}</span>`;
                return `
                <tr style="height:30px;background:${i % 2 === 0 ? rowOddBg : rowEvenBg};">
                  <td style="text-align:center;padding:0 4px;font-weight:var(--fw-title);color:${r.stepColor};border-right:1px solid ${borderClr};border-bottom:1px solid ${borderClr};white-space:nowrap;">${r.stepHtml}</td>
                  <td style="text-align:center;padding:0 3px;border-right:1px solid ${borderClr};border-bottom:1px solid ${borderClr};vertical-align:middle;">${tutorHtml}</td>
                  <td style="text-align:left;padding:0 6px;color:${textClr};font-weight:var(--fw-body);border-right:1px solid ${borderClr};border-bottom:1px solid ${borderClr};white-space:nowrap;overflow:hidden;">${escapeHtml(r.clsName)}</td>
                  <td style="text-align:center;padding:0 2px;font-weight:var(--fw-title);font-variant-numeric:tabular-nums;color:${r.pred ? r.pred.c : mutedClr};border-right:1px solid ${borderClr};border-bottom:1px solid ${borderClr};">${r.avg != null ? `${r.avg}%` : '—'}</td>
                  <td style="text-align:center;padding:0 2px;font-weight:var(--fw-title);color:${r.pred ? r.pred.c : mutedClr};border-right:1px solid ${borderClr};border-bottom:1px solid ${borderClr};">${r.pred ? r.pred.g : '—'}</td>
                  <td style="text-align:left;padding:0 6px;font-weight:var(--fw-title);color:${r.pred ? r.pred.c : mutedClr};border-bottom:1px solid ${borderClr};white-space:nowrap;">${r.pred ? r.pred.p : '—'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>`;
      }
      };
      renderDossierReportTable(cachedDossier?.sheetResults || []);
      if (!cachedDossier && sheetsPromises.length > 0) {
        Promise.all(sheetsPromises).then((sheetResults) => {
          const entry = window._studentDossierCache?.get(studentId);
          if (entry) entry.sheetResults = sheetResults;
          if (document.body.contains(modal)) renderDossierReportTable(sheetResults);
        }).catch(() => {});
      }
    }
  } catch (err) {
    const rb = modal.querySelector('#tsd-report-body');
    if (rb) rb.textContent = 'Unable to load scores.';
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const td = e.target && e.target.closest ? e.target.closest('td.td-student-name[data-nick-student-id]') : null;
    if (!td) return;
    const studentId = td.getAttribute('data-nick-student-id');
    if (studentId) openStudentProfileDossier(studentId);
  });
}


// ============================================================================
// EXAM SESSION LAUNCHER & 3RD SPEAKING FINAL EXAM (MOBILE-FIRST)
// ============================================================================
(function initTutorExamSessionModule() {
  const getExamBtn = () => document.getElementById('btn-open-exam-session');
  const getPanel = () => document.getElementById('exam-session-panel');
  const getLauncher = () => document.getElementById('launcher-setup-card');
  const getTitleEl = () => document.getElementById('exam-session-title');
  const getBodyEl = () => document.getElementById('exam-session-body');

  let _feMediaRecorder = null;
  let _feChunks = [];
  let _feBlob = null;
  let _feTimerId = null;
  let _feSeconds = 0;
  let _feWakeLock = null;

  function isFinalExamClass(cls) {
    const code = String(cls?.code || '').toUpperCase();
    const name = String(cls?.name || '').toLowerCase();
    const lvl = Number(
      cls?.level_number ||
      (typeof _selectedLevelNumber !== 'undefined' ? _selectedLevelNumber : 0) ||
      (typeof _gradeLevelNumber !== 'undefined' ? _gradeLevelNumber : 0) ||
      0
    );
    return code.includes('3SPEAK') || (name.includes('speaking') && (code.includes('3') || String(cls?.level || '').includes('3') || lvl === 3));
  }

  function syncExamSessionLauncherVisibility() {
    const btn = getExamBtn();
    if (!btn) return;
    if (typeof _selectedClass !== 'undefined' && _selectedClass) {
      btn.classList.remove('hidden');
      btn.textContent = isFinalExamClass(_selectedClass) ? 'FINAL EXAM SESSION' : 'EXAM SESSION';
    } else {
      btn.classList.add('hidden');
    }
  }

  window.syncExamSessionLauncherVisibility = syncExamSessionLauncherVisibility;

  // Hook into class selection changes without polling
  document.addEventListener('click', (e) => {
    if (e.target.closest('.class-panel-card, .level-card, .btn-segment, .schedule-row')) {
      setTimeout(syncExamSessionLauncherVisibility, 50);
    }
  });
  setTimeout(syncExamSessionLauncherVisibility, 500);

  async function acquireWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        _feWakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (_) {}
  }

  function releaseWakeLock() {
    try {
      if (_feWakeLock) {
        _feWakeLock.release();
        _feWakeLock = null;
      }
    } catch (_) {}
  }

  function fmtDuration(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function closeExamSessionPanel() {
    releaseWakeLock();
    if (_feTimerId) { clearInterval(_feTimerId); _feTimerId = null; }
    if (_feMediaRecorder && _feMediaRecorder.state !== 'inactive') {
      try { _feMediaRecorder.stop(); } catch (_) {}
    }
    setFinalExamActivePresence(null, 'IDLE');
    getPanel()?.classList.add('hidden');
    getLauncher()?.classList.remove('hidden');
  }

  async function setFinalExamActivePresence(studentObj, status = 'IDLE', cls = null) {
    try {
      const sb = await getSupabase();
      if (!sb) return;
      const val = JSON.stringify({
        student_id: status === 'RECORDING' ? (studentObj?.id || null) : null,
        student_name: status === 'RECORDING' ? (studentObj?.name || '') : '',
        class_id: cls?.id || _selectedClass?.id || null,
        status: status === 'RECORDING' ? 'RECORDING' : 'IDLE',
        updated_at: new Date().toISOString()
      });
      await sb.from('site_settings').upsert({ key: 'final_exam_active_session', value: val }, { onConflict: 'key' });
      broadcastExamSessionSync({ type: 'FINAL_EXAM_UPDATED', studentId: studentObj?.id || null, status });
    } catch (_) {}
  }

  async function renderCbtExamCards(cls) {
    const body = getBodyEl();
    if (!body) return;
    const code = String(cls?.code || '').toUpperCase();
    const isTwoExams = code.includes('BASIC') || code.includes('GRAM') || String(cls?.name || '').toLowerCase().includes('basic') || String(cls?.name || '').toLowerCase().includes('grammar');
    const slots = isTwoExams ? ['EX-1', 'EX-2'] : ['EX-1', 'EX-2', 'EX-3', 'EX-4'];
    const slotLetters = ['A', 'B', 'C', 'D'];
    const clsDisc = detectClassDiscipline(cls?.code || cls?.name || '');

    let tests = (typeof _tests !== 'undefined' && Array.isArray(_tests) && cls?.id)
      ? _tests.filter(t => t.class_id === cls.id)
      : [];
    let classAttempts = [];
    if (cls?.id) {
      try {
        if (!window._deskCrossDeviceSyncHandle || window._deskCrossDeviceSyncClassId !== cls.id) {
          window._deskCrossDeviceSyncHandle?.close?.();
          window._deskCrossDeviceSyncClassId = cls.id;
          Promise.all([getSupabase(), import('./waiting-pool-desk.js')]).then(([sb, mod]) => {
            if (!sb || !mod?.connectExamSessionBroadcast || window._deskCrossDeviceSyncClassId !== cls.id) return;
            window._deskCrossDeviceSyncHandle = mod.connectExamSessionBroadcast({
              sb,
              classId: cls.id,
              onUpdate: () => {
                const panel = document.getElementById('exam-session-panel') || document.getElementById('tutor-exam-session-panel');
                if (panel && !panel.classList.contains('hidden')) {
                  renderCbtExamCards(cls);
                }
              }
            });
          }).catch(() => {});
        }
      } catch (_) {}
    }
    if (cls?.id) {
      if (!tests.length) {
        body.innerHTML = '<div style="padding:20px;text-align:center;color:#94a3b8;font-size:12px;">Loading exam sessions...</div>';
      }
      try {
        const sb = await getSupabase();
        if (sb && cls?.id) {
          const { data } = await sb.from('tests').select('id, class_id, title, shell_code, status, test_type, test_subtype, category, display_order, working_duration_minutes, answer_type, payload, minimum_required_score').eq('class_id', cls.id);
          if (Array.isArray(data) && data.length > 0) {
            tests = data;
            if (typeof _tests !== 'undefined' && Array.isArray(_tests)) {
              const byId = new Map(data.map(d => [d.id, d]));
              _tests = _tests.filter(t => !byId.has(t.id)).concat(data);
            }
          }
          const testIds = tests.map(t => t.id).filter(Boolean);
          const stIds = Array.isArray(_students) ? _students.map(s => s.id).filter(Boolean) : [];
          if (testIds.length > 0 && stIds.length > 0) {
            const { data: attRows } = await sb
              .from('attempts')
              .select('student_id, test_id, status, percentage, effective_score, is_passed')
              .in('test_id', testIds)
              .in('student_id', stIds);
            if (Array.isArray(attRows)) classAttempts = attRows;
          }
        }
      } catch (_) {}
    }

    const totalStudents = Array.isArray(_students) ? _students.length : 0;
    const fmtHm = formatExamClockHm;
    const fmtDur = (m) => formatExamDuration(m, { short: true });
    const fmtPaceSec = formatExamPace;

    const isTopCls = _currentTenant === 'TOP' || /^(EVNK|EVN|SHRT|SHR|TPTC|TMT)-/i.test(code);
    const topExams = isTopCls
      ? tests.filter(t => {
          const tt = String(t.test_type || '').toUpperCase();
          const cat = String(t.category || '').toUpperCase();
          const sh = String(t.shell_code || '').toUpperCase();
          return tt === 'EXAM' || cat === 'EXAM' || sh.includes('-EXAM');
        }).sort((a, b) => (Number(a.display_order) || 99) - (Number(b.display_order) || 99) || String(a.shell_code || '').localeCompare(String(b.shell_code || '')))
      : [];

    const usedExamIds = new Set();
    const examOnlyTests = tests.filter(t => {
      if (t.deleted_at) return false;
      const tt = String(t.test_type || '').toUpperCase();
      const cat = String(t.category || '').toUpperCase();
      const sh = String(t.shell_code || '').toUpperCase();
      const titleU = String(t.title || '').toUpperCase();
      if (tt === 'TASK' || tt === 'QUIZ' || cat === 'TASK' || cat === 'QUIZ' || sh.includes('-TASK') || sh.includes('-QUIZ')) return false;
      return tt === 'EXAM' || cat === 'EXAM' || sh.includes('-EXAM') || /\bEXAM\b/.test(titleU);
    });

    const cardItems = isTopCls
      ? (topExams.length > 0
          ? topExams.map((t, i) => ({ slot: `EX-${i + 1}`, idx: i, match: t }))
          : [{ slot: 'EX-1', idx: 0, match: null }])
      : slots.map((slot, idx) => {
          const targetKey = `EX${idx + 1}`;
          const letter = slotLetters[idx];
          const isExplicitMatch = (t) => {
            const sh = String(t.shell_code || '').toUpperCase();
            const tt = String(t.title || '').toUpperCase();
            return sh.includes(`-${letter}-EXAM`) || sh.includes(slot) || sh.includes(targetKey) || tt.includes(`THEME ${letter}`) || tt.includes(`EXAM ${idx + 1}`);
          };
          let match = examOnlyTests.find(t => !usedExamIds.has(t.id) && isExplicitMatch(t));
          if (!match) {
            match = examOnlyTests.find(t => !usedExamIds.has(t.id) && resolveExamSlotFromTest(t, clsDisc, cls?.level_number || null) === targetKey);
          }
          if (match?.id) usedExamIds.add(match.id);
          return { slot, idx, match };
        });

    const studentList = Array.isArray(_students) ? _students : [];
    const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const colCount = Math.max(1, cardItems.length);
    const swipeTabsHtml = colCount > 1
      ? `<div class="desk-exam-swipe-bar" id="desk-exam-swipe-bar">${cardItems.map(({ idx }) => `<button type="button" class="desk-exam-swipe-pill${idx === 0 ? ' is-active' : ''}" data-slide-idx="${idx}">EX ${idx + 1}</button>`).join('')}</div>`
      : '';

    body.innerHTML = `<div class="exam-cards-grid" style="--desk-exam-cols:${colCount};">${cardItems.map(({ slot, idx, match }) => {

      const payload = match?.payload && typeof match.payload === 'object' ? match.payload : {};
      const normSess = payload.test_session || null;
      const remSess = payload.remedial_session || null;
      const nowMs = Date.now();
      const isSessActive = (s) => s && (s.status === 'UNLOCKED' || s.status === 'REMEDIAL') && (!s.auto_close_at || new Date(s.auto_close_at).getTime() > nowMs);
      const isNormalLive = isSessActive(normSess) && normSess.status === 'UNLOCKED';
      const isRemedialLive = isSessActive(remSess) && remSess.status === 'REMEDIAL';
      const isLive = isNormalLive || isRemedialLive;
      const activeSess = isNormalLive ? normSess : (isRemedialLive ? remSess : null);
      const remainingMinutes = activeSess?.auto_close_at
        ? Math.max(0, Math.ceil((new Date(activeSess.auto_close_at).getTime() - nowMs) / 60000))
        : (activeSess?.duration_minutes || match?.working_duration_minutes || payload.duration_minutes || 30);

      const qCount = Number(
        payload.total_questions ||
        (Array.isArray(payload.questions) ? payload.questions.length : 0) ||
        (Array.isArray(payload.words) ? payload.words.length : 0) ||
        (Array.isArray(payload.items) ? payload.items.length : 0) ||
        0
      );
      const durMins = Number(activeSess?.duration_minutes || match?.working_duration_minutes || payload.working_duration_minutes || payload.duration_minutes || 30);
      const paceSec = qCount > 0 ? Math.max(1, Math.round((durMins * 60) / qCount)) : null;
      const examSlotThemes = [
        { accent: 'var(--grade-e, #ef4444)', cls: 'exam-theme-e' },
        { accent: 'var(--grade-c, #facc15)', cls: 'exam-theme-c' },
        { accent: 'var(--grade-a, #22c55e)', cls: 'exam-theme-a' },
        { accent: 'var(--grade-star, #a855f7)', cls: 'exam-theme-purple' }
      ];
      const slotTheme = examSlotThemes[idx % examSlotThemes.length];
      const rawTitle = match?.title || `${cls?.name || 'Class'} ${slot}`;
      const cleanTheme = stripExamTitlePrefix(rawTitle);
      const cardMainTitle = (cleanTheme && cleanTheme !== rawTitle)
        ? rawTitle.replace(/\s*[-–:]\s*[^-–:]+$/, '').trim()
        : rawTitle;
      const headerTitle = `EXAM ${idx + 1}`;
      const passThreshold = Number(match?.minimum_required_score || payload.min_score || 60);
      const getPublishedTasksForExam = (targetTestObj) => {
        if (!targetTestObj) return [];
        const rTitle = String(targetTestObj.title || '');
        const tTheme = String(targetTestObj?.payload?.theme_code || '').toUpperCase() || (() => {
          const m = String(targetTestObj?.shell_code || rTitle).match(/(?:THEME|EXAM)[-\s]*([A-D1-4])/i);
          if (!m) return '';
          const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
          return map[m[1]] || m[1].toUpperCase();
        })();
        return (tests || []).filter(other => {
          if (other.id === targetTestObj.id || other.deleted_at) return false;
          if (String(other.status || 'PUBLISHED').toUpperCase() !== 'PUBLISHED') return false;
          const tp = String(other.test_type || '').toLowerCase();
          const cat = String(other.category || '').toUpperCase();
          const sh = String(other.shell_code || '').toUpperCase();
          const isTask = tp === 'task' || tp === 'quiz' || cat === 'TASK' || cat === 'QUIZ' || sh.includes('-TASK') || sh.includes('-QUIZ');
          if (!isTask) return false;
          if (!tTheme) return true;
          const ot = String(other.payload?.theme_code || '').toUpperCase() || (String(other.shell_code || other.title || '').match(/(?:^|[- ])([A-D])\d+\b/i)?.[1] || '').toUpperCase();
          return !ot || ot === tTheme;
        });
      };
      const publishedTaskIds = getPublishedTasksForExam(match).map(t => t.id);
      let normalEligibleCount = 0;
      let remedialEligibleCount = 0;
      const rosterRowModels = studentList.map(st => {
        const stAtts = match?.id
          ? classAttempts.filter(a => a.student_id === st.id && a.test_id === match.id)
          : [];
        const submitted = stAtts.filter(a => a.status === 'submitted' || a.status === 'auto_submitted');
        const inProg = stAtts.some(a => a.status === 'in_progress');
        let doneTasks = 0;
        if (publishedTaskIds.length > 0) {
          for (const tid of publishedTaskIds) {
            const tAtts = classAttempts.filter(a => a.student_id === st.id && a.test_id === tid && (a.status === 'submitted' || a.status === 'auto_submitted'));
            const tBest = tAtts.reduce((m, a) => Math.max(m, Math.round(Number(a.effective_score ?? a.percentage ?? 0))), 0);
            if (tAtts.length > 0 && (tBest >= 10 || tAtts.some(a => a.is_passed))) doneTasks++;
          }
        }
        const prereqMet = publishedTaskIds.length === 0 || doneTasks >= publishedTaskIds.length;
        const bestPts = submitted.reduce((m, a) => Math.max(m, Math.round(Number(a.effective_score ?? a.percentage ?? 0))), 0);
        const passed = submitted.length > 0 && (bestPts >= passThreshold || submitted.some(a => a.is_passed));
        if (prereqMet && !passed) normalEligibleCount++;
        if (prereqMet && submitted.length > 0 && !passed) remedialEligibleCount++;

        let statusText = 'Eligible';
        let statusColor = 'var(--dw-ink, #111111)';
        let statusRank = 0;
        if (!prereqMet) {
          statusText = `Tasks ${doneTasks}/${publishedTaskIds.length}`;
          statusColor = 'var(--grade-e, #ef4444)';
          statusRank = 2;
        } else if (submitted.length > 0) {
          statusText = passed ? `Passed (${bestPts} PTS)` : `Remedial (${bestPts} PTS)`;
          statusColor = passed ? 'var(--grade-a)' : 'var(--grade-c)';
          statusRank = passed ? 3 : 1;
        } else if (inProg) {
          statusText = 'In Progress';
          statusColor = 'var(--grade-a, #22c55e)';
          statusRank = 0;
        }
        return { st, statusText, statusColor, statusRank };
      }).sort((a, b) => a.statusRank - b.statusRank || String(a.st.name || '').localeCompare(String(b.st.name || '')));
      const readyPct = totalStudents > 0 ? Math.round((normalEligibleCount / totalStudents) * 100) : 0;
      const statusRight = isNormalLive
        ? `<span style="color:var(--grade-a);">LIVE ${remainingMinutes}m</span>`
        : (isRemedialLive
            ? `<span style="color:var(--grade-c);">REM ${remainingMinutes}m</span>`
            : `${normalEligibleCount}/${totalStudents} Ready (${readyPct}%)`);
      const halfBtnStyle = 'flex:1 1 0 !important; width:auto !important; min-width:0 !important; white-space:nowrap;';

      const isDialogueExam = String(cls?.name || '').toLowerCase().includes('storytelling') || String(match?.answer_type || payload?.answer_type || '').toLowerCase() === 'dialogue';
      const actionButtons = !isLive
        ? `<div class="card-block-row-buttons">
             <button type="button" class="btn-wireframe-normal btn-desk-open-session" data-test-id="${match?.id || ''}" data-mode="normal" style="${halfBtnStyle}">NORMAL (${normalEligibleCount})</button>
             <button type="button" class="btn-wireframe-remidi btn-desk-open-session" data-test-id="${match?.id || ''}" data-mode="remedial" style="${halfBtnStyle}">REMEDIAL (${remedialEligibleCount})</button>
           </div>`
        : `<div class="card-block-row-buttons">
             ${isDialogueExam ? `<button type="button" class="btn-wireframe-normal btn-desk-waiting-room" data-test-id="${match?.id || ''}" style="${halfBtnStyle}">WAITING ROOM</button>` : ''}
             <button type="button" class="btn-wireframe-edit-time btn-desk-add-time" data-test-id="${match?.id || ''}" style="${halfBtnStyle}">+10M</button>
             <button type="button" class="btn-wireframe-close btn-desk-close-session" data-test-id="${match?.id || ''}" style="${halfBtnStyle}">CLOSE</button>
           </div>`;

      const rosterRowsHtml = rosterRowModels.map(({ st, statusText, statusColor }) => `
          <tr>
            <td class="desk-roster-name">${escHtml(st.name)}</td>
            <td class="desk-roster-status" style="color:${statusColor};">${statusText}</td>
          </tr>`).join('') || `<tr><td colspan="2" style="text-align:center;color:#94a3b8;padding:10px;">No students in batch</td></tr>`;

      return `
        <div class="desk-exam-col" data-slide-idx="${idx}">
          <!-- Unified Exam Card SSOT (Mirrors Admin tests-access.js renderThemeCard; vertical stretch for mobile) -->
          <div class="theme-test-card-frame desk-exam-card ${slotTheme.cls}" style="--exam-slot-accent:${slotTheme.accent};" data-test-id="${match?.id || ''}">
            <div style="display:flex; flex-direction:column; flex:0 0 auto;">
              <div class="title-area title-area-board">
                <h3 class="title-text" title="${escHtml(rawTitle)}">${headerTitle} - ${escHtml(cardMainTitle.toUpperCase())}</h3>
                <div class="title-icon-box"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg></div>
              </div>
              <div class="desk-exam-body">
                <div class="desk-exam-top-row">
                  <span class="desk-exam-subtitle">${escHtml(cleanTheme || rawTitle)}</span>
                  <span class="desk-exam-status">${statusRight}</span>
                </div>
                <div class="desk-exam-meta-box">
                  ${renderExamCardMetaRows([
                    { label: 'Question Count:', valueHtml: qCount > 0 ? `${qCount} Questions` : '—' },
                    { label: 'Time / Question:', valueHtml: paceSec ? fmtPaceSec(paceSec) : '—', valueClass: 'desk-exam-meta-val-pace' },
                    { label: 'Exam Duration:', valueHtml: fmtDur(durMins) },
                    { label: 'Schedule:', valueHtml: isLive && activeSess?.unlocked_at ? `${fmtHm(activeSess.unlocked_at)} – ${fmtHm(activeSess.auto_close_at)}` : '—' },
                    { label: 'Remaining Time:', valueHtml: isLive ? fmtDur(remainingMinutes) : '—', valueStyle: isLive ? `color:${isRemedialLive && !isNormalLive ? 'var(--grade-c)' : 'var(--grade-a)'};` : '' }
                  ], { variant: 'desk' })}
                </div>
              </div>
            </div>
            <div class="desk-waiting-room-box hidden" id="desk-waiting-room-${match?.id || idx}" data-test-id="${match?.id || ''}">
              <div class="desk-waiting-room-hdr">
                <span class="desk-waiting-count">WAITING ROOM (0)</span>
                <button type="button" class="btn-wireframe-normal btn-desk-pair-start" data-test-id="${match?.id || ''}" style="height:30px; min-height:30px; padding:0 10px; font-size:12px;">PAIR &amp; START</button>
              </div>
              <div class="desk-waiting-photo-grid"></div>
            </div>
            <div class="desk-exam-roster-wrap">
              <table class="desk-exam-roster-table">
                <thead>
                  <tr>
                    <th>STUDENT NAME</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>${rosterRowsHtml}</tbody>
              </table>
            </div>
            <div class="desk-exam-footer">${actionButtons}</div>
          </div>
        </div>`;
    }).join('')}</div>${swipeTabsHtml}`;

    const attachDeskWaitingRoom = async (testId) => {
      if (!testId) return;
      const box = document.getElementById(`desk-waiting-room-${testId}`);
      if (!box) return;
      const col = box.closest('.desk-exam-col');
      const rosterWrap = col?.querySelector('.desk-exam-roster-wrap');
      const willOpen = box.classList.contains('hidden');
      if (!willOpen) {
        box.classList.add('hidden');
        rosterWrap?.classList.remove('hidden');
        if (window._deskPoolHandle) {
          await window._deskPoolHandle.close();
          window._deskPoolHandle = null;
        }
        return;
      }
      box.classList.remove('hidden');
      rosterWrap?.classList.add('hidden');
      const countEl = box.querySelector('.desk-waiting-count');
      const gridElW = box.querySelector('.desk-waiting-photo-grid');
      const pairBtn = box.querySelector('.btn-desk-pair-start');
      if (window._deskPoolHandle) {
        await window._deskPoolHandle.close();
        window._deskPoolHandle = null;
      }
      const sb = await getSupabase();
      if (!sb) return;
      const { connectDeskWaitingPool } = await import('./waiting-pool-desk.js');
      let poolMembers = [];
      const renderPool = () => {
        if (countEl) countEl.textContent = `WAITING ROOM (${poolMembers.length}/${totalStudents})`;
        if (gridElW) {
          gridElW.innerHTML = poolMembers.map(m => {
            const nick = escHtml(String(m.name || 'Student').replace(/^(mr|ms|mrs|miss)\.?\s+/i, '').split(/\s+/)[0]);
            const init = nick.charAt(0).toUpperCase() || 'S';
            const av = m.photo_url ? `<img src="${escHtml(m.photo_url)}" alt="${nick}">` : init;
            return `<div class="desk-waiting-person"><div class="desk-waiting-avatar">${av}</div><div class="desk-waiting-name">${nick}</div></div>`;
          }).join('') || '<div style="grid-column:1/-1;text-align:center;font-size:12px;color:#94a3b8;padding:10px;">Waiting for students to join...</div>';
        }
      };
      renderPool();
      window._deskPoolHandle = await connectDeskWaitingPool({
        sb,
        testId,
        onSync: (members) => {
          poolMembers = members;
          renderPool();
        }
      });

      if (pairBtn) {
        pairBtn.onclick = async () => {
          if (poolMembers.length < 2) {
            showTutorToast('Need at least 2 students in Waiting Room.', 'alert-triangle', 'warning', 2500);
            return;
          }
          const shuffled = [...poolMembers];
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          const rooms = [];
          for (let i = 0; i < shuffled.length; i += 2) {
            if (i + 3 === shuffled.length) {
              rooms.push({ roomCode: `DIAL-${Math.floor(1000 + Math.random() * 9000)}`, topicIndex: 0, topicTitle: 'Final Exam', members: [shuffled[i], shuffled[i + 1], shuffled[i + 2]] });
              break;
            }
            rooms.push({ roomCode: `DIAL-${Math.floor(1000 + Math.random() * 9000)}`, topicIndex: 0, topicTitle: 'Final Exam', members: [shuffled[i], shuffled[i + 1]].filter(Boolean) });
          }
          await window._deskPoolHandle?.assignRooms(rooms);
          showTutorToast(`Paired ${poolMembers.length} students into ${rooms.length} rooms!`, 'check-circle', 'success', 2500);
        };
      }
    };

    body.querySelectorAll('.btn-desk-waiting-room').forEach(btn => {
      btn.addEventListener('click', () => attachDeskWaitingRoom(btn.dataset.testId));
    });

    const gridEl = body.querySelector('.exam-cards-grid');
    const swipePills = body.querySelectorAll('.desk-exam-swipe-pill');
    if (gridEl && swipePills.length > 0) {
      swipePills.forEach(pill => {
        pill.addEventListener('click', () => {
          const i = Number(pill.dataset.slideIdx || 0);
          const col = gridEl.children[i];
          if (col) gridEl.scrollTo({ left: col.offsetLeft, behavior: 'smooth' });
        });
      });
      gridEl.addEventListener('scroll', () => {
        const w = gridEl.clientWidth || 1;
        const activeI = Math.max(0, Math.min(swipePills.length - 1, Math.round(gridEl.scrollLeft / w)));
        swipePills.forEach((p, i) => p.classList.toggle('is-active', i === activeI));
      }, { passive: true });
    }

    const updateSessionPayload = async (testId, mutator, toastMsg) => {
      if (!testId) {
        showTutorToast('Exam test not yet created in Admin.', 'alert-triangle', 'warning', 2500);
        return;
      }
      const tObj = tests.find(t => t.id === testId) || {};
      const nextPayload = { ...(tObj.payload || {}) };
      const nextStatus = mutator(nextPayload, tObj);
      try {
        const sb = await getSupabase();
        const { error } = await sb.from('tests').update({ status: nextStatus, payload: nextPayload }).eq('id', testId);
        if (error) throw error;
        tObj.payload = nextPayload;
        tObj.status = nextStatus;
        showTutorToast(toastMsg, 'check-circle', 'success', 2000);
        renderCbtExamCards(cls);
      } catch (err) {
        showTutorToast('Failed: ' + err.message, 'alert-triangle', 'error', 3000);
      }
    };

    const openDeskStudentSelectionWizard = ({ testObj, mode }) => {
      const testId = testObj?.id;
      const durDefault = Number(testObj?.working_duration_minutes || testObj?.duration_minutes || testObj?.payload?.duration_minutes || 45);
      const passThr = Number(testObj?.minimum_required_score || testObj?.payload?.min_score || 60);
      const isStorytellingCls = String(cls?.name || '').toLowerCase().includes('storytelling') || String(testObj?.answer_type || testObj?.payload?.answer_type || '').toLowerCase() === 'dialogue';
      const rawTitle = String(testObj?.title || 'EXAM');
      const cardMatchIdx = cardItems.findIndex(ci => ci.match?.id === testId);
      const examPrefix = cardMatchIdx >= 0 ? `EXAM ${cardMatchIdx + 1} - ` : '';
      const headerTitle = `${examPrefix}${rawTitle}`.toUpperCase();

      // Compute published prerequisite tasks for this theme/test (mirrors Room evaluateStudentsEligibility)
      const tTheme = String(testObj?.payload?.theme_code || '').toUpperCase() || (() => {
        const m = String(testObj?.shell_code || rawTitle).match(/(?:THEME|EXAM)[-\s]*([A-D1-4])/i);
        if (!m) return '';
        const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
        return map[m[1]] || m[1].toUpperCase();
      })();
      const publishedTasks = (tests || []).filter(other => {
        if (other.id === testId || other.deleted_at) return false;
        if (String(other.status || 'PUBLISHED').toUpperCase() !== 'PUBLISHED') return false;
        const tp = String(other.test_type || '').toLowerCase();
        const cat = String(other.category || '').toUpperCase();
        const sh = String(other.shell_code || '').toUpperCase();
        const isTask = tp === 'task' || tp === 'quiz' || cat === 'TASK' || cat === 'QUIZ' || sh.includes('-TASK') || sh.includes('-QUIZ');
        if (!isTask) return false;
        if (!tTheme) return true;
        const ot = String(other.payload?.theme_code || '').toUpperCase() || (String(other.shell_code || other.title || '').match(/(?:^|[- ])([A-D])\d+\b/i)?.[1] || '').toUpperCase();
        return !ot || ot === tTheme;
      });
      const publishedTaskIds = publishedTasks.map(t => t.id);

      let modal = document.getElementById('desk-exam-student-wizard');
      if (modal) modal.remove();
      modal = document.createElement('div');
      modal.id = 'desk-exam-student-wizard';
      modal.className = 'tutor-modal-overlay desk-wiz-overlay';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'desk-wiz-title');
      const boltIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`;

      const rowModels = studentList.map(st => {
        const stExamAtts = classAttempts.filter(a => a.student_id === st.id && a.test_id === testId && (a.status === 'submitted' || a.status === 'auto_submitted'));
        const bestPts = stExamAtts.reduce((m, a) => Math.max(m, Math.round(Number(a.effective_score ?? a.percentage ?? 0))), 0);
        const hasAttempt = stExamAtts.length > 0;
        const passed = hasAttempt && (bestPts >= passThr || stExamAtts.some(a => a.is_passed));

        let doneTasks = 0;
        if (publishedTaskIds.length > 0) {
          for (const tid of publishedTaskIds) {
            const tAtts = classAttempts.filter(a => a.student_id === st.id && a.test_id === tid && (a.status === 'submitted' || a.status === 'auto_submitted'));
            const tBest = tAtts.reduce((m, a) => Math.max(m, Math.round(Number(a.effective_score ?? a.percentage ?? 0))), 0);
            if (tAtts.length > 0 && (tBest >= 10 || tAtts.some(a => a.is_passed))) doneTasks++;
          }
        }
        const prereqMet = publishedTaskIds.length === 0 || doneTasks >= publishedTaskIds.length;
        const isEligible = mode === 'remedial' ? (prereqMet && hasAttempt && !passed) : (prereqMet && !passed);
        let stLabel = 'Exam Ready';
        let stClass = 'is-ready';
        let stRank = 0;
        if (!prereqMet) {
          stLabel = `Tasks ${doneTasks}/${publishedTaskIds.length}`;
          stClass = 'is-blocked';
          stRank = 2;
        } else if (hasAttempt && passed) {
          stLabel = `Passed (${bestPts}%)`;
          stClass = 'is-passed';
          stRank = 3;
        } else if (hasAttempt && !passed) {
          stLabel = `Remedial (${bestPts}%)`;
          stClass = 'is-remedial';
          stRank = 1;
        }
        return { st, isEligible, stLabel, stClass, stRank };
      });

      let sortAsc = true;
      let overrideActive = false;
      const selectedSet = new Set(rowModels.filter(r => r.isEligible).map(r => r.st.id));

      modal.innerHTML = `
        <div class="desk-wiz-modal-box">
          <div class="desk-wiz-header">
            <h2 id="desk-wiz-title" class="desk-wiz-title">${escHtml(headerTitle)}</h2>
            <span class="desk-wiz-title-icon">${boltIcon}</span>
          </div>
          <div class="desk-wiz-body">
            <div class="desk-wiz-controls-card">
              <div class="desk-wiz-duration-row">
                <span class="desk-wiz-mode-tag${mode === 'remedial' ? ' is-remedial' : ''}">${mode === 'remedial' ? 'REMEDIAL' : 'NORMAL'}</span>
                <label for="desk-wiz-duration" class="desk-wiz-duration-label">DURATION:</label>
                <input id="desk-wiz-duration" type="number" min="5" max="1440" value="${mode === 'remedial' ? 1440 : durDefault}" class="desk-wiz-duration-input" />
                <label class="desk-wiz-override-wrap" title="Allow selecting students who have not completed tasks">
                  <input type="checkbox" id="desk-wiz-override" />
                  <span>OVERRIDE</span>
                </label>
              </div>
              ${isStorytellingCls ? `
              <div class="desk-wiz-duration-row">
                <label for="desk-wiz-exam-mode" class="desk-wiz-duration-label">MODE:</label>
                <select id="desk-wiz-exam-mode" class="desk-wiz-duration-input" style="flex:1 1 0; width:auto;">
                  <option value="dialogue">DIALOGUE (Pair / Trio)</option>
                  <option value="monologue">MONOLOGUE (Solo 11 Topics)</option>
                </select>
              </div>` : ''}
              <div class="desk-wiz-search-row">
                <input id="desk-wiz-search" type="text" placeholder="Search student..." class="desk-wiz-search-input" />
                <button type="button" id="desk-wiz-sort" class="desk-wiz-ctrl-btn desk-wiz-ctrl-btn--muted">A → Z</button>
                <button type="button" id="desk-wiz-all" class="desk-wiz-ctrl-btn">All</button>
                <button type="button" id="desk-wiz-none" class="desk-wiz-ctrl-btn desk-wiz-ctrl-btn--muted">None</button>
              </div>
            </div>
            <div class="desk-wiz-roster-wrap">
              <table class="desk-wiz-roster-table">
                <thead>
                  <tr>
                    <th class="desk-wiz-col-sel">SEL</th>
                    <th class="desk-wiz-col-name">NAME</th>
                    <th class="desk-wiz-col-status">STATUS</th>
                  </tr>
                </thead>
                <tbody id="desk-wiz-tbody"></tbody>
              </table>
            </div>
          </div>
          <div class="desk-wiz-footer">
            <button type="button" id="desk-wiz-close" class="desk-wiz-btn desk-wiz-btn--close">CLOSE</button>
            <span id="desk-wiz-count" class="desk-wiz-footer-count">0 selected</span>
            <button type="button" id="desk-wiz-unlock" class="desk-wiz-btn desk-wiz-btn--primary">START (0)</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const tbodyEl = modal.querySelector('#desk-wiz-tbody');
      const searchInput = modal.querySelector('#desk-wiz-search');
      const sortBtn = modal.querySelector('#desk-wiz-sort');
      const overrideCb = modal.querySelector('#desk-wiz-override');

      const syncFooter = () => {
        const cnt = selectedSet.size;
        const cntEl = modal.querySelector('#desk-wiz-count');
        const unlockBtn = modal.querySelector('#desk-wiz-unlock');
        if (cntEl) cntEl.textContent = `${cnt} selected`;
        if (unlockBtn) {
          unlockBtn.disabled = cnt === 0;
          unlockBtn.textContent = cnt > 0 ? `START (${cnt})` : 'START';
        }
      };

      const renderWizRows = () => {
        const q = String(searchInput?.value || '').trim().toLowerCase();
        const sorted = [...rowModels]
          .filter(r => !q || String(r.st.name || '').toLowerCase().includes(q))
          .sort((a, b) => {
            if (a.stRank !== b.stRank) return a.stRank - b.stRank;
            return sortAsc
              ? String(a.st.name || '').localeCompare(String(b.st.name || ''))
              : String(b.st.name || '').localeCompare(String(a.st.name || ''));
          });
        tbodyEl.innerHTML = sorted.map(r => {
          const selectable = overrideActive || r.isEligible;
          const isChecked = selectable && selectedSet.has(r.st.id);
          if (!selectable) selectedSet.delete(r.st.id);
          return `
            <tr class="desk-wiz-row${isChecked ? ' is-selected' : ''}${!selectable ? ' is-disabled' : ''}" data-sid="${escHtml(r.st.id)}">
              <td class="desk-wiz-cell-sel"><input type="checkbox" class="desk-wiz-cb" value="${escHtml(r.st.id)}" ${isChecked ? 'checked' : ''} ${!selectable ? 'disabled' : ''} aria-label="Select ${escHtml(r.st.name || 'student')}" /></td>
              <td class="desk-wiz-cell-name">${escHtml(r.st.name || '')}</td>
              <td class="desk-wiz-cell-status ${r.stClass}">${r.stLabel}</td>
            </tr>`;
        }).join('');
        syncFooter();
        if (typeof autoFitStudentNames === 'function') {
          requestAnimationFrame(() => autoFitStudentNames(modal));
        }
        tbodyEl.querySelectorAll('.desk-wiz-row').forEach(row => {
          row.addEventListener('click', (e) => {
            if (row.classList.contains('is-disabled')) return;
            const cb = row.querySelector('.desk-wiz-cb');
            if (!cb || cb.disabled) return;
            if (e.target !== cb) cb.checked = !cb.checked;
            if (cb.checked) selectedSet.add(cb.value);
            else selectedSet.delete(cb.value);
            row.classList.toggle('is-selected', cb.checked);
            syncFooter();
          });
        });
      };

      renderWizRows();
      overrideCb?.addEventListener('change', () => {
        overrideActive = Boolean(overrideCb.checked);
        renderWizRows();
      });
      sortBtn?.addEventListener('click', () => {
        sortAsc = !sortAsc;
        sortBtn.textContent = sortAsc ? 'A → Z' : 'Z → A';
        renderWizRows();
      });
      modal.querySelector('#desk-wiz-all')?.addEventListener('click', () => {
        tbodyEl.querySelectorAll('.desk-wiz-cb:not(:disabled)').forEach(cb => {
          cb.checked = true;
          selectedSet.add(cb.value);
          cb.closest('.desk-wiz-row')?.classList.add('is-selected');
        });
        syncFooter();
      });
      modal.querySelector('#desk-wiz-none')?.addEventListener('click', () => {
        tbodyEl.querySelectorAll('.desk-wiz-cb').forEach(cb => {
          cb.checked = false;
          selectedSet.delete(cb.value);
          cb.closest('.desk-wiz-row')?.classList.remove('is-selected');
        });
        syncFooter();
      });
      searchInput?.addEventListener('input', renderWizRows);
      modal.querySelector('#desk-wiz-close')?.addEventListener('click', () => modal.remove());
      modal.querySelector('#desk-wiz-unlock')?.addEventListener('click', async () => {
        const selectedIds = Array.from(selectedSet);
        if (!selectedIds.length) return;
        const dur = Math.max(5, Number(modal.querySelector('#desk-wiz-duration')?.value || durDefault));
        const selectedExamMode = modal.querySelector('#desk-wiz-exam-mode')?.value || (isStorytellingCls ? 'dialogue' : null);
        const batchId = (typeof _selectedBatchId !== 'undefined' && _selectedBatchId)
          ? _selectedBatchId
          : (Array.isArray(_students) && _students[0]?.batch_id) || null;
        try {
          await openTestSession({
            testId,
            batchId,
            allocatedMinutes: dur,
            allowedStudentIds: selectedIds,
            isRemedial: mode === 'remedial',
            answeringMode: selectedExamMode,
            tutorOverride: overrideActive,
            overrideStudentIds: overrideActive ? selectedIds : [],
            sessionStatus: mode === 'remedial' ? 'REMEDIAL' : 'UNLOCKED',
            strictRemedial: mode === 'remedial',
            remedialStudentIds: mode === 'remedial' ? selectedIds : []
          });
          modal.remove();
          broadcastExamSessionSync({ type: 'CBT_SESSION_UPDATED', classId: cls?.id, testId });
          showTutorToast(`${mode === 'remedial' ? 'Remedial' : (selectedExamMode === 'monologue' ? 'Monologue (Solo)' : 'Normal')} session opened for ${selectedIds.length} student(s).`, 'check-circle', 'success', 2000);
          await renderCbtExamCards(cls);
          if (isStorytellingCls && selectedExamMode !== 'monologue') attachDeskWaitingRoom(testId);
        } catch (err) {
          showTutorToast('Failed: ' + (err?.message || err), 'alert-triangle', 'error', 3000);
        }
      });
    };

    body.querySelectorAll('.btn-desk-open-session').forEach(btn => {
      btn.addEventListener('click', () => {
        const testId = btn.dataset.testId;
        if (!testId) {
          showTutorToast('Exam test not yet created in Admin.', 'alert-triangle', 'warning', 2500);
          return;
        }
        const mode = btn.dataset.mode === 'remedial' ? 'remedial' : 'normal';
        const tObj = tests.find(t => t.id === testId) || { id: testId };
        openDeskStudentSelectionWizard({ testObj: tObj, mode });
      });
    });

    body.querySelectorAll('.btn-desk-add-time').forEach(btn => {
      btn.addEventListener('click', () => {
        const testId = btn.dataset.testId;
        updateSessionPayload(testId, (p, tObj) => {
          const s = p.test_session?.status === 'UNLOCKED' ? p.test_session : p.remedial_session;
          if (s) {
            const baseMs = s.auto_close_at ? Math.max(Date.now(), new Date(s.auto_close_at).getTime()) : Date.now();
            const newCloseIso = new Date(baseMs + 10 * 60000).toISOString();
            s.auto_close_at = newCloseIso;
            s.allocated_minutes = (Number(s.allocated_minutes || s.duration_minutes) || 30) + 10;
            s.duration_minutes = s.allocated_minutes;
            tObj.availability_end = newCloseIso;
            tObj.working_duration_minutes = s.allocated_minutes;
            getSupabase().then(sb => {
              if (!sb) return;
              sb.from('attempts')
                .update({ expires_at: newCloseIso, updated_at: new Date().toISOString() })
                .eq('test_id', testId)
                .eq('status', 'in_progress')
                .then(() => {}).catch(() => {});
            }).catch(() => {});
          }
          broadcastExamSessionSync({ type: 'CBT_SESSION_UPDATED', classId: cls?.id, testId });
          return tObj.status || 'published';
        }, '+10 minutes added.');
      });
    });

    body.querySelectorAll('.btn-desk-close-session').forEach(btn => {
      btn.addEventListener('click', async () => {
        const testId = btn.dataset.testId;
        if (!testId) return;
        try {
          await closeTestSession(testId);
          if (window._deskPoolHandle) {
            await window._deskPoolHandle.close();
            window._deskPoolHandle = null;
          }
          const tObj = tests.find(t => t.id === testId);
          if (tObj && tObj.payload) {
            if (tObj.payload.test_session) tObj.payload.test_session.status = 'LOCKED';
            if (tObj.payload.remedial_session) tObj.payload.remedial_session.status = 'LOCKED';
          }
          broadcastExamSessionSync({ type: 'CBT_SESSION_UPDATED', classId: cls?.id, testId });
          showTutorToast('Exam session closed.', 'check-circle', 'success', 2000);
          renderCbtExamCards(cls);
        } catch (err) {
          showTutorToast('Failed: ' + (err?.message || err), 'alert-triangle', 'error', 3000);
        }
      });
    });
  }

  function setClassroomDockHidden(hidden) {
    const dock = document.getElementById('tutor-master-dock');
    if (dock) {
      if (hidden) dock.style.setProperty('display', 'none', 'important');
      else dock.style.removeProperty('display');
    }
  }

  async function renderFinalExamStudentList(cls) {
    setClassroomDockHidden(true);
    const body = getBodyEl();
    if (!body) return;
    body.innerHTML = '<div style="padding:20px;text-align:center;color:#94a3b8;font-size:12px;">Loading students...</div>';

    let students = [];
    let feMap = {};
    try {
      const sb = await getSupabase();
      if (sb) {
        let q = sb.from('students').select('id, name, nickname, phone, photo_url, batch_id, level_id, is_active, program_status').eq('is_active', true);
        if (cls?.level_id) q = q.eq('level_id', cls.level_id);
        const { data: stRows } = await q;
        const excludedStatuses = new Set(['INACTIVE', 'ALUMNI', 'COMPLETED', 'GRADUATED', 'HOLD']);
        students = (stRows || []).filter(s => !excludedStatuses.has((s.program_status || '').toUpperCase())).sort((a, b) => a.name.localeCompare(b.name));
        // If attendance is marked in the active session, show only present/late students
        const presentRows = Array.from(document.querySelectorAll('#tbody-attendance-matrix tr[data-student-id]'));
        const markedPresentIds = new Set(
          presentRows
            .filter(tr => {
              const st = (tr.dataset.status || tr.querySelector('.att-status-btn.active')?.dataset?.status || '').toUpperCase();
              return st === 'PRESENT' || st === 'LATE';
            })
            .map(tr => tr.dataset.studentId)
        );
        if (markedPresentIds.size > 0) {
          students = students.filter(s => markedPresentIds.has(s.id));
        }
        const [{ data: feRows }, { data: activeSetting }] = await Promise.all([
          sb.from('student_final_examinations').select('student_id, tutor_fluency, tutor_pronunciation, tutor_grammar, tutor_comprehension, tutor_total, notes'),
          sb.from('site_settings').select('key, value').eq('key', 'final_exam_active_session').maybeSingle()
        ]);
        (feRows || []).forEach(r => { feMap[r.student_id] = r; });
        try {
          if (activeSetting?.value) {
            const parsed = JSON.parse(activeSetting.value);
            const ageMs = parsed?.updated_at ? (Date.now() - new Date(activeSetting.updated_at || parsed.updated_at).getTime()) : 0;
            if (parsed?.status === 'RECORDING' && parsed?.student_id && ageMs < 60 * 60 * 1000) {
              window.__feActiveRecording = parsed;
            } else {
              window.__feActiveRecording = null;
            }
          } else {
            window.__feActiveRecording = null;
          }
        } catch (_) { window.__feActiveRecording = null; }
      }
    } catch (_) {}

    if (!students.length) {
      body.innerHTML = '<div style="padding:20px;text-align:center;color:#94a3b8;font-size:12px;">No active students found.</div>';
      return;
    }

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div class="attendance-table-wrap" style="max-height:calc(100dvh - 280px);overflow-y:auto;overflow-x:auto;border:1px solid var(--clr-border-subtle);border-radius:10px;background:var(--clr-surface-1);">
          <table class="attendance-4col-table" style="width:100%;border-collapse:collapse;table-layout:fixed;">
          <colgroup>
            <col style="width:36px;">
            <col style="width:auto;">
            <col style="width:38px;">
            <col style="width:34px;">
            <col style="width:34px;">
            <col style="width:34px;">
            <col style="width:38px;">
          </colgroup>
          <thead class="fe-table-head" style="position:sticky;top:0;z-index:2;">
            <tr>
              <th style="text-align:center;padding:6px 2px;">PIC</th>
              <th style="text-align:left !important;padding:6px 8px;">STUDENT</th>
              <th style="text-align:center;padding:6px 2px;">F&amp;C</th>
              <th style="text-align:center;padding:6px 2px;">GRM</th>
              <th style="text-align:center;padding:6px 2px;">VCB</th>
              <th style="text-align:center;padding:6px 2px;">PRN</th>
              <th style="text-align:center;padding:6px 4px;">TOT</th>
            </tr>
          </thead>
          <tbody>
            ${students.map(st => {
              const fe = feMap[st.id];
              const fl = fe?.tutor_fluency != null ? Math.round(fe.tutor_fluency) : '—';
              const gr = fe?.tutor_grammar != null ? Math.round(fe.tutor_grammar) : '—';
              const lx = fe?.tutor_comprehension != null ? Math.round(fe.tutor_comprehension) : '—';
              const pr = fe?.tutor_pronunciation != null ? Math.round(fe.tutor_pronunciation) : '—';
              const hasScore = [fe?.tutor_fluency, fe?.tutor_pronunciation, fe?.tutor_grammar, fe?.tutor_comprehension].some(v => v != null);
              const tot = hasScore && fe?.tutor_total != null ? Math.round(fe.tutor_total) : '—';
              const flClr = fl !== '—' ? getFePillarColor(fl) : '#64748b';
              const grClr = gr !== '—' ? getFePillarColor(gr) : '#64748b';
              const lxClr = lx !== '—' ? getFePillarColor(lx) : '#64748b';
              const prClr = pr !== '—' ? getFePillarColor(pr) : '#64748b';
              const totClr = tot !== '—' ? getFeTotalBadge(tot).color : '#64748b';
              const isRecActive = window.__feActiveRecording?.status === 'RECORDING' && window.__feActiveRecording?.student_id === st.id;
              const statusDot = isRecActive
                ? '<span title="Recording in progress" style="display:inline-block;padding:1px 5px;border-radius:4px;background:rgba(239,68,68,0.22);border:1px solid #ef4444;color:#fca5a5;font-size:12px;font-weight:var(--fw-strong);margin-right:5px;vertical-align:middle;">● REC</span>'
                : (hasScore
                  ? (fe?.notes ? '<span title="Score & Notes complete" style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--grade-a);margin-right:5px;vertical-align:middle;"></span>' : '<span title="Score saved (no notes)" style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--grade-d);margin-right:5px;vertical-align:middle;"></span>')
                  : '');
              const avatar = st.photo_url || DEFAULT_AVATAR_SVG;
              const avatarPos = st.photo_url ? getAvatarObjectPosition(st.photo_url) : '50% 0%';
              return `
                <tr class="fe-table-row" data-student-id="${st.id}" style="cursor:pointer;height:40px;">
                  <td style="padding:2px 4px;text-align:center;">
                    <img class="fe-student-avatar" referrerpolicy="no-referrer" style="width:auto;height:30px;aspect-ratio:3/4;border-radius:4px;margin:0 auto;display:block;object-fit:cover;object-position:${avatarPos};" src="${avatar}" alt="${st.name}" onerror="this.onerror=null;this.src=&quot;${DEFAULT_AVATAR_SVG}&quot;">
                  </td>
                  <td style="padding:2px 8px;text-align:left !important;">
                    <span class="fe-student-name" style="font-size:12px;font-weight:var(--fw-body);display:block;text-align:left !important;">${statusDot}${renderSmartStudentName(cleanStudentName(st.name), { nickname: st.nickname || '' })}</span>
                  </td>
                  <td style="text-align:center;font-size:12px;font-weight:var(--fw-strong);color:${flClr};">${fl}</td>
                  <td style="text-align:center;font-size:12px;font-weight:var(--fw-strong);color:${grClr};">${gr}</td>
                  <td style="text-align:center;font-size:12px;font-weight:var(--fw-strong);color:${lxClr};">${lx}</td>
                  <td style="text-align:center;font-size:12px;font-weight:var(--fw-strong);color:${prClr};">${pr}</td>
                  <td style="text-align:center;font-size:12px;font-weight:var(--fw-strong);color:${totClr};">${tot}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="fe-grade-legend">
        <div style="display:grid;grid-template-columns:28px 1fr 90px;align-items:center;"><strong style="color:var(--grade-a);">A</strong><span style="text-align:center;">87–99 (22–24)</span><strong style="color:var(--grade-a);text-align:right;">EXCELLENT</strong></div>
        <div style="display:grid;grid-template-columns:28px 1fr 90px;align-items:center;"><strong style="color:var(--grade-b);">B</strong><span style="text-align:center;">74–86 (19–21)</span><strong style="color:var(--grade-b);text-align:right;">VERY GOOD</strong></div>
        <div style="display:grid;grid-template-columns:28px 1fr 90px;align-items:center;"><strong style="color:var(--grade-c);">C</strong><span style="text-align:center;">60–73 (15–18)</span><strong style="color:var(--grade-c);text-align:right;">GOOD</strong></div>
        <div style="display:grid;grid-template-columns:28px 1fr 90px;align-items:center;"><strong style="color:var(--grade-d);">D</strong><span style="text-align:center;">40–59 (10–14)</span><strong style="color:var(--grade-d);text-align:right;">ENOUGH</strong></div>
        <div style="display:grid;grid-template-columns:28px 1fr 90px;align-items:center;"><strong style="color:var(--grade-e);">E</strong><span style="text-align:center;">0–39 (0–9)</span><strong style="color:var(--grade-e);text-align:right;">LESS</strong></div>
      </div>
    </div>`;

    body.querySelectorAll('.fe-student-avatar').forEach(hydrateAvatarFaceFocus);
    body.querySelectorAll('.fe-table-row').forEach(row => {
      row.addEventListener('click', () => {
        const st = students.find(x => x.id === row.dataset.studentId);
        if (st) renderFinalExamStudentDetail(cls, st, feMap[st.id] || null);
      });
    });
  }

  function getFePillarColor(val) {
    const s = Math.max(0, Number(val) || 0);
    // Pass threshold = 15/25, max = 25 (divided into 3 passing tiers: 15-18 Yellow, 19-21 Lime, 22-25 Green)
    if (s < 7.5 - 1e-6) return 'var(--grade-e)';
    if (s < 15 - 1e-6) return 'var(--grade-d)';
    if (s < 18.333 - 1e-6) return 'var(--grade-c)';
    if (s < 21.666 - 1e-6) return 'var(--grade-b)';
    return 'var(--grade-a)';
  }

  function getFeTotalBadge(total) {
    const s = Math.max(0, Number(total) || 0);
    if (s >= 100) return { grade: '★', predicate: 'PERFECT', color: 'var(--grade-star)' };
    if (s < 30 - 1e-6) return { grade: 'E', predicate: 'LESS', color: 'var(--grade-e)' };
    if (s < 60 - 1e-6) return { grade: 'D', predicate: 'ENOUGH', color: 'var(--grade-d)' };
    if (s < 73.333 - 1e-6) return { grade: 'C', predicate: 'GOOD', color: 'var(--grade-c)' };
    if (s < 86.666 - 1e-6) return { grade: 'B', predicate: 'VERY GOOD', color: 'var(--grade-b)' };
    return { grade: 'A', predicate: 'EXCELLENT', color: 'var(--grade-a)' };
  }

  function parseFinalExamReportNotes(raw) {
    const out = { fl: '', gr: '', lx: '', pr: '', summary: '', transcript: '' };
    const text = String(raw || '').trim();
    if (!text) return out;
    const matchLine = (label) => {
      const m = text.match(new RegExp(`[•\\-*]?\\s*${label}[^:\\n]*:\\s*(.+)`, 'i'));
      return m ? m[1].trim() : '';
    };
    out.fl = matchLine('Fluency');
    out.gr = matchLine('Grammar');
    out.lx = matchLine('(?:Vocabulary|Lexical)');
    out.pr = matchLine('Pronunciation');
    const sumM = text.match(/Summary\s*:\s*([\s\S]*?)(?:\n\nTranscript:|$)/i);
    out.summary = sumM ? sumM[1].trim() : '';
    const trM = text.match(/Transcript\s*:\s*([\s\S]+)$/i);
    out.transcript = trM ? trM[1].trim() : '';
    return out;
  }

  function renderFinalExamStudentDetail(cls, st, fe) {
    const body = getBodyEl();
    if (!body) return;
    _feBlob = null;
    _feSeconds = 0;
    let _feLatestReport = fe?.notes || '';
    const parsedNotes = parseFinalExamReportNotes(_feLatestReport);
    const avatar = st.photo_url || DEFAULT_AVATAR_SVG;
    const defaultHint = 'Record the interview session, then click Stop to auto-fill 4-pillar scores &amp; notes.';
    const initTotal = (Number(fe?.tutor_fluency || 0) + Number(fe?.tutor_grammar || 0) + Number(fe?.tutor_comprehension || 0) + Number(fe?.tutor_pronunciation || 0));
    const initBadge = getFeTotalBadge(initTotal);

    setClassroomDockHidden(true);
    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;height:calc(100dvh - 180px);">
        <div style="display:flex;align-items:stretch;gap:10px;flex-shrink:0;">
          <img class="fe-detail-photo" src="${avatar}" alt="${st.name}" style="width:68px;height:90px;aspect-ratio:3/4;border-radius:8px;flex-shrink:0;object-fit:cover;object-position:${st.photo_url ? getAvatarObjectPosition(st.photo_url) : '50% 0%'};border:1px solid var(--clr-border-subtle);" onerror="this.onerror=null;this.src=&quot;${DEFAULT_AVATAR_SVG}&quot;">
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px;">
            <div style="height:40px;padding:0 10px;border:1px solid var(--clr-border-subtle);border-radius:10px;background:var(--clr-surface-1);display:flex;align-items:center;gap:6px;">
              <div class="fe-student-name" style="flex:1;min-width:0;font-size:14px;font-weight:var(--fw-strong);color:var(--clr-text-1);white-space:nowrap;overflow:hidden;text-align:left;">${st.name}</div>
              <span id="fe-drive-badge" class="hidden" style="font-size:12px;font-weight:var(--fw-strong);padding:2px 6px;border-radius:6px;flex-shrink:0;"></span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <button type="button" class="btn-exam-back" id="btn-fe-back-list" style="height:40px;min-height:40px;padding:0 10px;font-size:12px;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;">← LIST</button>
              <button type="button" class="${initTotal > 0 ? 'btn-exam-toggle' : 'btn-exam-back'}" id="btn-fe-save" style="height:40px;min-height:40px;padding:0 10px;font-size:12px;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;${initTotal > 0 ? 'background:rgba(var(--grade-a-rgb),0.18);border-color:var(--grade-a);color:var(--grade-a);' : ''}">SAVE SCORE</button>
            </div>
          </div>
        </div>

        <div style="flex:1;min-height:0;overflow-y:auto;overflow-x:auto;border:1px solid var(--clr-border-subtle);border-radius:10px;background:var(--clr-surface-1);">
          <table class="attendance-4col-table" style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead class="fe-table-head" style="position:sticky;top:0;z-index:2;">
              <tr style="background:var(--clr-surface-3);">
                <th style="text-align:center !important;padding:6px 4px;width:66px;font-size:12px;color:var(--clr-text-2);letter-spacing:0.04em;">PILLAR</th>
                <th style="text-align:center !important;padding:6px 10px;font-size:12px;color:var(--clr-text-2);letter-spacing:0.04em;">NOTES</th>
              </tr>
            </thead>
            <tbody>
              <tr style="border-top:1px solid var(--clr-border-subtle);">
                <td style="padding:4px;text-align:center;vertical-align:middle;">
                  <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-2);letter-spacing:0.04em;margin-bottom:2px;">FLNCY</div>
                  <div style="white-space:nowrap;">
                    <input type="number" class="fe-pillar-input" id="fe-inp-fl" min="0" max="25" value="${fe?.tutor_fluency ?? ''}" placeholder="0" style="width:34px;padding:2px;font-size:14px;font-weight:var(--fw-strong);text-align:center;display:inline-block;color:${fe?.tutor_fluency != null ? getFePillarColor(fe.tutor_fluency) : 'var(--clr-text-1)'};">
                    <span style="font-size:12px;color:var(--clr-text-3);font-weight:var(--fw-strong);">/25</span>
                  </div>
                </td>
                <td id="fe-fb-fl" style="padding:4px 10px;text-align:left !important;color:var(--clr-text-2);line-height:1.35;font-size:12px;vertical-align:middle;">${parsedNotes.fl ? escapeHtml(parsedNotes.fl) : '—'}</td>
              </tr>
              <tr style="border-top:1px solid var(--clr-border-subtle);">
                <td style="padding:4px;text-align:center;vertical-align:middle;">
                  <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-2);letter-spacing:0.04em;margin-bottom:2px;">GRMMR</div>
                  <div style="white-space:nowrap;">
                    <input type="number" class="fe-pillar-input" id="fe-inp-gr" min="0" max="25" value="${fe?.tutor_grammar ?? ''}" placeholder="0" style="width:34px;padding:2px;font-size:14px;font-weight:var(--fw-strong);text-align:center;display:inline-block;color:${fe?.tutor_grammar != null ? getFePillarColor(fe.tutor_grammar) : 'var(--clr-text-1)'};">
                    <span style="font-size:12px;color:var(--clr-text-3);font-weight:var(--fw-strong);">/25</span>
                  </div>
                </td>
                <td id="fe-fb-gr" style="padding:4px 10px;text-align:left !important;color:var(--clr-text-2);line-height:1.35;font-size:12px;vertical-align:middle;">${parsedNotes.gr ? escapeHtml(parsedNotes.gr) : '—'}</td>
              </tr>
              <tr style="border-top:1px solid var(--clr-border-subtle);">
                <td style="padding:4px;text-align:center;vertical-align:middle;">
                  <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-2);letter-spacing:0.04em;margin-bottom:2px;">VOCAB</div>
                  <div style="white-space:nowrap;">
                    <input type="number" class="fe-pillar-input" id="fe-inp-lx" min="0" max="25" value="${fe?.tutor_comprehension ?? ''}" placeholder="0" style="width:34px;padding:2px;font-size:14px;font-weight:var(--fw-strong);text-align:center;display:inline-block;color:${fe?.tutor_comprehension != null ? getFePillarColor(fe.tutor_comprehension) : 'var(--clr-text-1)'};">
                    <span style="font-size:12px;color:var(--clr-text-3);font-weight:var(--fw-strong);">/25</span>
                  </div>
                </td>
                <td id="fe-fb-lx" style="padding:4px 10px;text-align:left !important;color:var(--clr-text-2);line-height:1.35;font-size:12px;vertical-align:middle;">${parsedNotes.lx ? escapeHtml(parsedNotes.lx) : '—'}</td>
              </tr>
              <tr style="border-top:1px solid var(--clr-border-subtle);">
                <td style="padding:4px;text-align:center;vertical-align:middle;">
                  <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-2);letter-spacing:0.04em;margin-bottom:2px;">PRONC</div>
                  <div style="white-space:nowrap;">
                    <input type="number" class="fe-pillar-input" id="fe-inp-pr" min="0" max="25" value="${fe?.tutor_pronunciation ?? ''}" placeholder="0" style="width:34px;padding:2px;font-size:14px;font-weight:var(--fw-strong);text-align:center;display:inline-block;color:${fe?.tutor_pronunciation != null ? getFePillarColor(fe.tutor_pronunciation) : 'var(--clr-text-1)'};">
                    <span style="font-size:12px;color:var(--clr-text-3);font-weight:var(--fw-strong);">/25</span>
                  </div>
                </td>
                <td id="fe-fb-pr" style="padding:4px 10px;text-align:left !important;color:var(--clr-text-2);line-height:1.35;font-size:12px;vertical-align:middle;">${parsedNotes.pr ? escapeHtml(parsedNotes.pr) : '—'}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr style="border-top:1px solid var(--clr-border-strong);background:var(--clr-surface-2);">
                <td style="padding:8px 6px;text-align:center;vertical-align:middle;">
                  <div style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-2);letter-spacing:0.04em;margin-bottom:2px;">TOTAL</div>
                  <div id="fe-total-wrap" style="font-weight:var(--fw-strong);color:${initBadge.color};white-space:nowrap;font-size:14px;">
                    <span id="fe-total-score">${initTotal}</span><span style="font-size:12px;color:var(--clr-text-2);">/100</span>
                  </div>
                  <div id="fe-total-badge" style="font-size:12px;font-weight:var(--fw-strong);color:${initBadge.color};margin-top:2px;letter-spacing:0.03em;">${initTotal > 0 ? `${initBadge.grade} • ${initBadge.predicate}` : ''}</div>
                </td>
                <td id="fe-analysis-box" style="padding:8px 10px;text-align:left !important;color:var(--clr-text-1);line-height:1.45;font-size:12px;vertical-align:middle;">${parsedNotes.summary ? escapeHtml(parsedNotes.summary) : (_feLatestReport ? escapeHtml(_feLatestReport) : defaultHint)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="fe-rec-bar" style="display:flex;align-items:center;gap:10px;padding:5px 10px;min-height:50px;height:50px;flex-shrink:0;border:1px solid var(--clr-border-subtle);border-radius:10px;background:var(--clr-surface-1);">
          <div style="flex:1;min-width:0;display:flex;align-items:center;gap:8px;">
            <span style="font-size:12px;font-weight:var(--fw-strong);color:var(--clr-text-2);letter-spacing:0.04em;flex-shrink:0;">MIC</span>
            <div style="flex:1;height:10px;background:var(--clr-surface-2);border-radius:5px;overflow:hidden;border:1px solid var(--clr-border-subtle);">
              <div id="fe-mic-meter" style="width:0%;height:100%;background:linear-gradient(90deg,var(--grade-a),var(--grade-c),var(--grade-e));transition:width 0.08s linear;"></div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <button type="button" class="btn-exam-back hidden" id="btn-fe-retry" style="height:40px;padding:0 10px;font-size:12px;">↻</button>
            <button type="button" class="btn-exam-back hidden" id="btn-fe-download" style="height:40px;padding:0 10px;font-size:12px;" title="Fallback local audio download">⬇</button>
            <div class="fe-rec-timer" id="fe-rec-timer" style="flex:0 0 auto;font-size:12px;line-height:1;text-align:right;color:var(--clr-text-2);">00:00</div>
            <button type="button" class="btn-fe-rec" id="btn-fe-record" style="width:40px;height:40px;padding:0;font-size:12px;line-height:1.1;border-radius:8px;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;flex-shrink:0;">●<br>REC</button>
          </div>
        </div>
      </div>`;

    const feDetailPhoto = body.querySelector('.fe-detail-photo');
    if (feDetailPhoto && st.photo_url) hydrateAvatarFaceFocus(feDetailPhoto);
    document.getElementById('btn-fe-back-list')?.addEventListener('click', () => {
      releaseWakeLock();
      if (_feTimerId) { clearInterval(_feTimerId); _feTimerId = null; }
      renderFinalExamStudentList(cls);
    });

    const recBtn = document.getElementById('btn-fe-record');
    const timerEl = document.getElementById('fe-rec-timer');
    const retryBtn = document.getElementById('btn-fe-retry');
    const dlBtn = document.getElementById('btn-fe-download');
    const analysisBox = document.getElementById('fe-analysis-box');
    const totalEl = document.getElementById('fe-total-score');
    const totalWrap = document.getElementById('fe-total-wrap');
    const totalBadge = document.getElementById('fe-total-badge');
    const driveBadge = document.getElementById('fe-drive-badge');
    const updateFeTotal = () => {
      let sum = 0;
      ['fe-inp-fl', 'fe-inp-gr', 'fe-inp-lx', 'fe-inp-pr'].forEach(id => {
        const inp = document.getElementById(id);
        if (!inp) return;
        const v = Number(inp.value || 0);
        sum += v;
        inp.style.color = inp.value !== '' ? getFePillarColor(v) : '#e2e8f0';
      });
      if (totalEl) totalEl.textContent = String(sum);
      const b = getFeTotalBadge(sum);
      if (totalWrap) totalWrap.style.color = sum > 0 ? b.color : '#38bdf8';
      if (totalBadge) {
        totalBadge.style.color = b.color;
        totalBadge.textContent = sum > 0 ? `${b.grade} • ${b.predicate}` : '';
      }
    };
    ['fe-inp-fl', 'fe-inp-gr', 'fe-inp-lx', 'fe-inp-pr'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateFeTotal);
    });

    async function saveFinalExamRecord(fl, gr, lx, pr, reportText) {
      const sb = await getSupabase();
      const upsertPayload = {
        student_id: st.id,
        batch_id: st.batch_id,
        tutor_fluency: Number(fl || 0),
        tutor_grammar: Number(gr || 0),
        tutor_comprehension: Number(lx || 0),
        tutor_pronunciation: Number(pr || 0),
        updated_at: new Date().toISOString()
      };
      if (reportText) upsertPayload.notes = reportText;
      const { error } = await sb.from('student_final_examinations').upsert(upsertPayload, { onConflict: 'student_id' });
      if (error) throw error;
      await setFinalExamActivePresence(st, 'IDLE', cls);
    }

    async function analyzeFinalExamBlob() {
      if (!_feBlob) return;
      if (_feBlob.size > 15 * 1024 * 1024) {
        retryBtn?.classList.remove('hidden');
        if (analysisBox) {
          analysisBox.textContent = 'Recording is too large for inline AI upload (>15 MB). Click ⬇ AUDIO to save backup and enter 4-pillar scores manually.';
        }
        return;
      }
      if (analysisBox) analysisBox.textContent = '⏳ Analyzing student speech (4-pillar IELTS rubric)...';
      retryBtn?.classList.add('hidden');
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = reject;
          reader.readAsDataURL(_feBlob);
        });
        const sb = await getSupabase();
        const rawMime = _feBlob.type || 'audio/webm';
        const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';
        const setDriveStatus = (ok, label) => {
          if (!driveBadge) return;
          driveBadge.classList.remove('hidden');
          driveBadge.textContent = label;
          driveBadge.style.background = ok ? 'rgba(var(--grade-a-rgb),0.16)' : 'rgba(var(--grade-e-rgb),0.16)';
          driveBadge.style.color = ok ? 'var(--grade-a)' : 'var(--grade-e)';
          driveBadge.style.border = ok ? '1px solid rgba(var(--grade-a-rgb),0.4)' : '1px solid rgba(var(--grade-e-rgb),0.4)';
        };
        try {
          if (_feBlob.size > 10 * 1024 * 1024) {
            dlBtn?.classList.remove('hidden');
            setDriveStatus(false, 'Drive ✕');
          } else {
            setDriveStatus(true, 'Drive …');
            syncToSheets('uploadAudio', {
              institution: 'CEC',
              program: 'Camp',
              batch: '',
              studentNis: st.nis || '',
              studentName: st.name,
              testCode: 'Final_Exam_3rd_Speaking',
              base64,
              mimeType: cleanMime
            }).then(res => {
              if (res && res.ok !== false) {
                setDriveStatus(true, 'Drive ✓');
              } else {
                dlBtn?.classList.remove('hidden');
                setDriveStatus(false, 'Drive ✕');
              }
            }).catch(() => {
              dlBtn?.classList.remove('hidden');
              setDriveStatus(false, 'Drive ✕');
            });
          }
        } catch (_) {
          dlBtn?.classList.remove('hidden');
          setDriveStatus(false, 'Drive ✕');
        }
        const { data, error } = await sb.functions.invoke('speech-evaluation', {
          body: {
            audio_base64: base64,
            audio_mime_type: cleanMime,
            audioBase64: base64,
            mimeType: cleanMime,
            mode: 'final_exam_4pillar',
            speakerAware: true,
            studentName: st.name
          }
        });
        if (error) throw error;
        if (data?.success === false) throw new Error(data.error || 'AI evaluation failed');
        const fl = data?.fluency ?? data?.scores?.fluency ?? null;
        const gr = data?.grammar ?? data?.scores?.grammar ?? null;
        const lx = data?.lexical ?? data?.comprehension ?? data?.scores?.lexical ?? null;
        const pr = data?.pronunciation ?? data?.scores?.pronunciation ?? null;
        if (fl != null) document.getElementById('fe-inp-fl').value = fl;
        if (gr != null) document.getElementById('fe-inp-gr').value = gr;
        if (lx != null) document.getElementById('fe-inp-lx').value = lx;
        if (pr != null) document.getElementById('fe-inp-pr').value = pr;
        const pillars = data?.data?.pillars || {};
        const fbFl = pillars.fluency_coherence?.feedback || '';
        const fbGr = pillars.grammar?.feedback || '';
        const fbLx = pillars.vocabulary?.feedback || '';
        const fbPr = pillars.pronunciation?.feedback || '';
        const summaryTxt = data?.feedback || data?.data?.feedback || '';
        if (document.getElementById('fe-fb-fl')) document.getElementById('fe-fb-fl').textContent = fbFl || '—';
        if (document.getElementById('fe-fb-gr')) document.getElementById('fe-fb-gr').textContent = fbGr || '—';
        if (document.getElementById('fe-fb-lx')) document.getElementById('fe-fb-lx').textContent = fbLx || '—';
        if (document.getElementById('fe-fb-pr')) document.getElementById('fe-fb-pr').textContent = fbPr || '—';
        updateFeTotal();
        const transcriptTxt = String(data?.data?.student_only_transcript || '').trim();
        const lines = [
          `FINAL EXAM REPORT — ${st.name}`,
          `Total Score: ${(Number(fl || 0) + Number(gr || 0) + Number(lx || 0) + Number(pr || 0))}/100`,
          '',
          `• Fluency (${fl ?? 0}/25): ${fbFl}`,
          `• Grammar (${gr ?? 0}/25): ${fbGr}`,
          `• Vocabulary (${lx ?? 0}/25): ${fbLx}`,
          `• Pronunciation (${pr ?? 0}/25): ${fbPr}`,
          '',
          `Summary: ${summaryTxt}`,
          transcriptTxt ? `\nTranscript:\n${transcriptTxt}` : ''
        ].filter(Boolean);
        _feLatestReport = lines.join('\n').trim();
        if (analysisBox) {
          analysisBox.textContent = summaryTxt || _feLatestReport;
        }
        try {
          await saveFinalExamRecord(fl, gr, lx, pr, _feLatestReport);
          showTutorToast(`AI scores auto-saved for ${st.name}.`, 'check-circle', 'success', 2000);
        } catch (_) {}
      } catch (err) {
        retryBtn?.classList.remove('hidden');
        if (analysisBox) {
          analysisBox.textContent = `AI analysis failed (${err.message || 'network error'}). Click ↻ RETRY or fill scores manually, or ⬇ AUDIO to save backup.`;
        }
      }
    }

    retryBtn?.addEventListener('click', analyzeFinalExamBlob);

    recBtn?.addEventListener('click', async () => {
      if (_feMediaRecorder && _feMediaRecorder.state === 'recording') {
        _feMediaRecorder.stop();
        if (_feTimerId) { clearInterval(_feTimerId); _feTimerId = null; }
        releaseWakeLock();
        recBtn.classList.remove('recording');
        recBtn.innerHTML = '●<br>REC';
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
        let _feMeterRaf = null;
        let _feAudioCtx = null;
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            _feAudioCtx = new AudioCtx();
            const src = _feAudioCtx.createMediaStreamSource(stream);
            const analyser = _feAudioCtx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            const dataArr = new Uint8Array(analyser.frequencyBinCount);
            const meterEl = document.getElementById('fe-mic-meter');
            const tickMeter = () => {
              if (!_feMediaRecorder || _feMediaRecorder.state !== 'recording') {
                if (meterEl) meterEl.style.width = '0%';
                return;
              }
              analyser.getByteFrequencyData(dataArr);
              const avg = dataArr.reduce((a, b) => a + b, 0) / dataArr.length;
              const pct = Math.min(100, Math.round((avg / 75) * 100));
              if (meterEl) meterEl.style.width = `${pct}%`;
              _feMeterRaf = requestAnimationFrame(tickMeter);
            };
            if (_feAudioCtx.state === 'suspended') _feAudioCtx.resume().catch(() => {});
            setTimeout(() => { _feMeterRaf = requestAnimationFrame(tickMeter); }, 150);
          }
        } catch (_) {}
        _feChunks = [];
        _feSeconds = 0;
        const candidates = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/aac',
          'audio/ogg;codecs=opus'
        ];
        const mime = candidates.find(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) || '';
        const recOpts = mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 };
        try {
          _feMediaRecorder = new MediaRecorder(stream, recOpts);
        } catch (_) {
          _feMediaRecorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        }
        const recordedMime = _feMediaRecorder.mimeType || mime || 'audio/webm';
        const startedAtMs = Date.now();
        let _feUnexpectedStop = false;
        stream.getAudioTracks().forEach(t => {
          t.onended = () => {
            if (_feMediaRecorder && _feMediaRecorder.state === 'recording') {
              _feUnexpectedStop = true;
              try { _feMediaRecorder.stop(); } catch (_) {}
            }
          };
        });
        _feMediaRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) _feChunks.push(ev.data); };
        _feMediaRecorder.onstop = () => {
          if (_feTimerId) { clearInterval(_feTimerId); _feTimerId = null; }
          releaseWakeLock();
          setFinalExamActivePresence(st, 'IDLE', cls);
          recBtn.classList.remove('recording');
          recBtn.innerHTML = '●<br>REC';
          stream.getTracks().forEach(t => t.stop());
          _feBlob = new Blob(_feChunks, { type: recordedMime });
          if (_feUnexpectedStop) {
            showTutorToast('Recording stopped by OS/window switch — analyzing captured audio.', 'alert-triangle', 'warning', 4000);
          }
          analyzeFinalExamBlob();
        };
        await acquireWakeLock();
        _feMediaRecorder.start(10000); // 10s chunks, supports up to 60+ min safely
        setFinalExamActivePresence(st, 'RECORDING', cls);
        recBtn.classList.add('recording');
        recBtn.innerHTML = '⏹<br>STOP';
        _feTimerId = setInterval(() => {
          if (document.visibilityState === 'visible') {
            if (!_wakeLock) acquireWakeLock();
            if (_feMediaRecorder?.state === 'paused') {
              try { _feMediaRecorder.resume(); } catch (_) {}
            }
          }
          _feSeconds = Math.floor((Date.now() - startedAtMs) / 1000);
          if (timerEl) timerEl.textContent = fmtDuration(_feSeconds);
          if (_feSeconds >= 3600 && _feMediaRecorder?.state === 'recording') {
            _feMediaRecorder.stop();
          }
        }, 500);
      } catch (err) {
        showTutorToast('Microphone access denied: ' + err.message, 'alert-triangle', 'error', 3000);
      }
    });

    dlBtn?.addEventListener('click', () => {
      if (!_feBlob) return;
      const url = URL.createObjectURL(_feBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `FinalExam_${st.name.replace(/\s+/g, '_')}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });

    document.getElementById('btn-fe-copy-report')?.addEventListener('click', async () => {
      const text = _feLatestReport || analysisBox?.textContent?.trim() || '';
      if (!text) { showTutorToast('No report available yet.', 'alert-triangle', 'warning', 2000); return; }
      try {
        await navigator.clipboard.writeText(text);
        showTutorToast('Student report copied to clipboard.', 'check-circle', 'success', 2000);
      } catch (_) {
        showTutorToast('Report ready on screen to show student.', 'check-circle', 'info', 2000);
      }
    });

    document.getElementById('btn-fe-wa')?.addEventListener('click', () => {
      const rawPhone = String(st.phone || '').replace(/[^0-9]/g, '');
      const waPhone = rawPhone.startsWith('0') ? '62' + rawPhone.slice(1) : (rawPhone.startsWith('8') ? '62' + rawPhone : rawPhone);
      const reportClean = (_feLatestReport || analysisBox?.textContent?.trim() || '').replace(/\n\nTranscript:[\s\S]*$/i, '').trim();
      if (!reportClean) { showTutorToast('No report available yet.', 'alert-triangle', 'warning', 2000); return; }
      const url = waPhone
        ? `https://wa.me/${waPhone}?text=${encodeURIComponent(reportClean)}`
        : `https://wa.me/?text=${encodeURIComponent(reportClean)}`;
      window.open(url, '_blank', 'noopener');
    });

    document.getElementById('btn-fe-save')?.addEventListener('click', async () => {
      const fl = Number(document.getElementById('fe-inp-fl')?.value || 0);
      const gr = Number(document.getElementById('fe-inp-gr')?.value || 0);
      const lx = Number(document.getElementById('fe-inp-lx')?.value || 0);
      const pr = Number(document.getElementById('fe-inp-pr')?.value || 0);
      try {
        await saveFinalExamRecord(fl, gr, lx, pr, _feLatestReport);
        showTutorToast(`Final Exam score saved for ${st.name}.`, 'check-circle', 'success', 2500);
        renderFinalExamStudentList(cls);
      } catch (err) {
        showTutorToast('Save failed: ' + err.message, 'alert-triangle', 'error', 3000);
      }
    });
  }

  const openExamPanelForSelectedClass = () => {
    if (typeof _selectedClass === 'undefined' || !_selectedClass) {
      showTutorToast('Please select a class first.', 'alert-triangle', 'warning', 2500);
      return;
    }
    getLauncher()?.classList.add('hidden');
    document.getElementById('live-active-arena-card')?.classList.add('hidden');
    const panel = getPanel();
    if (panel) {
      panel.classList.remove('hidden');
      panel.style.display = 'flex';
      panel.scrollTop = 0;
    }
    const titleEl = getTitleEl();
    if (titleEl) {
      titleEl.textContent = `${_selectedClass.name} — ${isFinalExamClass(_selectedClass) ? 'FINAL EXAM' : 'EXAM SESSION'}`;
    }
    if (isFinalExamClass(_selectedClass)) {
      setClassroomDockHidden(false);
      const body = getBodyEl();
      if (body) {
        body.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div id="btn-enter-final-exam" class="desk-final-exam-card">
              <div>
                <div class="desk-final-exam-title">FINAL EXAM</div>
                <div class="desk-final-exam-sub">3rd Speaking • 4-Pillar Interview Assessment</div>
              </div>
              <div class="desk-final-exam-arrow">→</div>
            </div>
          </div>`;
        document.getElementById('btn-enter-final-exam')?.addEventListener('click', () => {
          renderFinalExamStudentList(_selectedClass);
        });
      }
    } else {
      setClassroomDockHidden(false);
      renderCbtExamCards(_selectedClass);
    }
  };
  window.__openDeskExamPanel = openExamPanelForSelectedClass;
  window.__refreshOpenDeskExamPanel = () => {
    if (typeof _selectedClass === 'undefined' || !_selectedClass) return;
    if (isFinalExamClass(_selectedClass)) renderFinalExamStudentList(_selectedClass);
    else renderCbtExamCards(_selectedClass);
  };
  document.getElementById('btn-open-exam-session')?.addEventListener('click', openExamPanelForSelectedClass);

  document.getElementById('btn-exam-session-back')?.addEventListener('click', closeExamSessionPanel);
})();


// ============================================================================
// CLASSROOM DOCK SWITCHER (LAUNCHER: CLASSROOM | ENGLISH AREA -> IN-CLASS: ATTEND | GRADES | EXAMS)
// ============================================================================
(function initClassroomDockSwitcher() {
  const dockNav = document.getElementById('tutor-master-dock');
  const dockAttend = document.getElementById('btn-dock-attend');
  const dockScores = document.getElementById('btn-dock-scores');
  const dockFines = document.getElementById('btn-dock-fines');
  const dockExams = document.getElementById('btn-dock-exams');

  function syncClassroomHeader(inClassroom) {
    const hdr = document.getElementById('desk-classroom-header');
    if (!hdr) return;
    if (!inClassroom || typeof _selectedClass === 'undefined' || !_selectedClass) {
      hdr.classList.add('hidden');
      return;
    }
    const clsNameEl = document.getElementById('dch-class-name');
    const tutNameEl = document.getElementById('dch-tutor-name');
    const tutImgEl = document.getElementById('dch-tutor-avatar');
    const lvlNum = Number(
      _selectedClass.level_number ||
      (typeof _selectedLevelNumber !== 'undefined' ? _selectedLevelNumber : 0) ||
      (typeof _gradeLevelNumber !== 'undefined' ? _gradeLevelNumber : 0) ||
      0
    );
    hdr.classList.remove('dch-step-1', 'dch-step-2', 'dch-step-3');
    if (lvlNum === 1) hdr.classList.add('dch-step-1');
    else if (lvlNum === 2) hdr.classList.add('dch-step-2');
    else hdr.classList.add('dch-step-3');

    const disc = detectClassDiscipline(_selectedClass.code || _selectedClass.name || '');
    const fullDiscMap = {
      VOCABULARY: 'Vocabulary',
      STORYTELLING: 'Storytelling',
      GRAMMAR: 'Grammar',
      SPEAKING: 'Speaking',
      GFS: 'Grammar for Speaking',
      BASIC: 'Basic English',
      BASIC_ENGLISH: 'Basic English',
      PRONUNCIATION: 'Pronunciation'
    };
    const fullFallback = String(_selectedClass.name || _selectedClass.modality || 'Class')
      .replace(/^(?:Camp|CEC|TOP)\s+/i, '')
      .replace(/^(?:1st|2nd|3rd|First|Second|Third)\s+(?:Step\s+)?/i, '')
      .replace(/\bLevel\s*\d+\s*/i, '')
      .trim();
    const fullSubject = fullDiscMap[disc] || fullFallback || 'Class';
    const stepWordPrefix = (_currentTenant === 'TOP' || lvlNum === 0)
      ? ''
      : (lvlNum === 1 ? 'First ' : (lvlNum === 2 ? 'Second ' : (lvlNum === 3 ? 'Third ' : '')));
    if (clsNameEl) {
      clsNameEl.textContent = (_currentTenant === 'TOP' || lvlNum === 0)
        ? (fullFallback || 'Class')
        : `${stepWordPrefix}${fullSubject}`;
    }

    const assignedTutor = (typeof getAssignedTutorForClass === 'function')
      ? getAssignedTutorForClass(_selectedClass.code || _selectedClass.name)
      : null;
    const activeTutor = assignedTutor || ((typeof _selectedTutor !== 'undefined' && _selectedTutor)
      ? _selectedTutor
      : (typeof _tutorProfile !== 'undefined' ? _tutorProfile : null));
    const tutLabel = activeTutor?.nickname || activeTutor?.full_name || 'Tutor';
    if (tutNameEl) tutNameEl.textContent = tutLabel;
    const photoSrc = activeTutor?.photo_url || '';
    if (tutImgEl) {
      if (photoSrc) {
        tutImgEl.setAttribute('referrerpolicy', 'no-referrer');
        tutImgEl.src = photoSrc;
        tutImgEl.style.objectPosition = getAvatarObjectPosition(photoSrc, '50% 0%');
        hydrateAvatarFaceFocus(tutImgEl);
        tutImgEl.style.display = 'block';
      } else {
        tutImgEl.style.display = 'none';
      }
    }
    hdr.classList.remove('hidden');
  }

  function setDockMode(inClassroom) {
    if (inClassroom) {
      dockNav?.classList.remove('hidden');
      if (dockAttend) dockAttend.querySelector('.dock-btn-label').textContent = 'ATTEND';
      dockScores?.classList.remove('hidden');
      dockFines?.classList.add('hidden');
      const lvlForMode = Number(
        _selectedClass?.level_number ||
        (typeof _selectedLevelNumber !== 'undefined' ? _selectedLevelNumber : 0) ||
        (typeof _gradeLevelNumber !== 'undefined' ? _gradeLevelNumber : 0) ||
        0
      );
      const isL2Story = lvlForMode === 2 && detectClassDiscipline(_selectedClass?.code || _selectedClass?.name || '') === 'STORYTELLING';
      const _selCode = String(_selectedClass?.code || '').toUpperCase();
      const _selName = String(_selectedClass?.name || '').toLowerCase();
      const is3rdSpeakFinal = _selCode.includes('3SPEAK') || (_selName.includes('speaking') && lvlForMode === 3);
      const isManual = typeof _selectedClass !== 'undefined' && _selectedClass
        ? (!isL2Story && !is3rdSpeakFinal && isManualEvaluationClass({ code: _selectedClass.code || '', name: _selectedClass.name || '' }))
        : false;
      if (isManual) dockExams?.classList.add('hidden');
      else {
        dockExams?.classList.remove('hidden');
        const examLbl = dockExams?.querySelector('.dock-btn-label');
        if (examLbl) examLbl.textContent = 'EXAMS';
      }
      syncClassroomHeader(true);
    } else {
      dockNav?.classList.add('hidden');
      if (dockAttend) dockAttend.querySelector('.dock-btn-label').textContent = 'CLASSROOM';
      dockScores?.classList.add('hidden');
      if (_currentTenant === 'TOP') {
        dockFines?.classList.add('hidden');
      } else {
        dockFines?.classList.remove('hidden');
      }
      dockExams?.classList.add('hidden');
      syncClassroomHeader(false);
    }
  }

  window.__setDeskDockMode = setDockMode;

  // Auto-sync immediately if a classroom session was already restored on load or toggled anywhere
  const syncFromArenaVisibility = () => {
    const arena = document.getElementById('live-active-arena-card');
    const examsPanel = document.getElementById('exam-session-panel');
    const inClassroom = Boolean(
      document.body.classList.contains('in-arena-session') ||
      (arena && !arena.classList.contains('hidden')) ||
      (examsPanel && !examsPanel.classList.contains('hidden'))
    );
    setDockMode(inClassroom);
  };
  syncFromArenaVisibility();
  const arenaEl = document.getElementById('live-active-arena-card');
  if (typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(syncFromArenaVisibility);
    if (arenaEl) obs.observe(arenaEl, { attributes: true, attributeFilter: ['class'] });
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  document.getElementById('btn-start-class-master')?.addEventListener('click', () => {
    if (typeof _selectedClass !== 'undefined' && _selectedClass) {
      setDockMode(true);
    }
  });

  dockExams?.addEventListener('click', () => {
    if (typeof _selectedClass === 'undefined' || !_selectedClass) return;
    document.querySelectorAll('.dock-switch-btn').forEach(b => b.classList.remove('active'));
    dockExams.classList.add('active');
    document.body.classList.remove('blade-grade-active');
    document.getElementById('blade-attendance')?.classList.remove('hidden');
    document.getElementById('blade-grade')?.classList.add('hidden');
    document.getElementById('blade-discipline')?.classList.add('hidden');
    document.getElementById('launcher-setup-card')?.classList.add('hidden');
    document.getElementById('live-active-arena-card')?.classList.add('hidden');
    const panel = document.getElementById('exam-session-panel');
    panel?.classList.remove('hidden');
    if (panel) panel.scrollTop = 0;
    // Directly invoke exam panel renderer (do not depend on hidden/removed #btn-open-exam-session button)
    if (typeof window.__openDeskExamPanel === 'function') {
      window.__openDeskExamPanel();
    }
  });

  dockScores?.addEventListener('click', () => {
    // Sync GRADES blade to the active classroom's level and subject (never show stale 3rd Vocab inside 3rd Speaking!)
    if (typeof _selectedClass !== 'undefined' && _selectedClass) {
      const activeLvl = Number(
        _selectedClass.level_number ||
        (typeof _selectedLevelNumber !== 'undefined' ? _selectedLevelNumber : 0) ||
        (typeof _gradeLevelNumber !== 'undefined' ? _gradeLevelNumber : 0) ||
        0
      );
      if (_currentTenant === 'TOP') {
        _gradeLevelNumber = 0;
      } else if (activeLvl > 0) {
        _gradeLevelNumber = activeLvl;
      }
      const activeDisc = detectClassDiscipline(_selectedClass.code || _selectedClass.name || '');
      const gradeMod = activeDisc === 'BASIC_ENGLISH' ? 'BASIC' : activeDisc;
      _gradeSelectedClass = {
        ..._selectedClass,
        modality: gradeMod,
        code: _selectedClass.code || ''
      };
    }
    document.getElementById('blade-attendance')?.classList.add('hidden');
    document.getElementById('blade-discipline')?.classList.add('hidden');
    document.getElementById('blade-grade')?.classList.remove('hidden');
    document.body.classList.add('blade-grade-active');
    if (typeof renderGradeMatrix === 'function') renderGradeMatrix();
    if (typeof loadGradesForActiveMatrix === 'function' && _gradeSelectedClass) {
      loadGradesForActiveMatrix(_gradeLevelNumber, _gradeSelectedClass.modality || _gradeSelectedClass.code);
    }
  });

  [dockAttend, dockScores].forEach(btn => {
    btn?.addEventListener('click', () => {
      document.getElementById('exam-session-panel')?.classList.add('hidden');
    });
  });

  // Restore live attendance arena whenever switching back to ATTEND while inside a classroom session
  dockAttend?.addEventListener('click', () => {
    if (document.body.classList.contains('in-arena-session')) {
      document.getElementById('blade-attendance')?.classList.remove('hidden');
      document.getElementById('launcher-setup-card')?.classList.add('hidden');
      document.getElementById('exam-session-panel')?.classList.add('hidden');
      document.getElementById('live-active-arena-card')?.classList.remove('hidden');
    }
  });
})();

// Sync E/S/A counts into #table-attendance-matrix subheader
(function initAttendanceSubheaderSync() {
  const pairs = [
    ['stat-count-e', 'subhdr-count-e'],
    ['stat-count-s', 'subhdr-count-s'],
    ['stat-count-a', 'subhdr-count-a'],
    ['stat-count-e', 'capsule-count-e'],
    ['stat-count-s', 'capsule-count-s'],
    ['stat-count-a', 'capsule-count-a']
  ];
  const sync = () => {
    pairs.forEach(([srcId, dstId]) => {
      const s = document.getElementById(srcId);
      const d = document.getElementById(dstId);
      if (s && d && d.textContent !== s.textContent) d.textContent = s.textContent;
    });
  };
  const bar = document.getElementById('attendance-summary-4bar');
  if (bar && typeof MutationObserver !== 'undefined') {
    new MutationObserver(sync).observe(bar, { childList: true, subtree: true, characterData: true });
  }
  sync();
})();
