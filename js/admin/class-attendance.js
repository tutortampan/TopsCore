/**
 * TopsCore LMS — Class & Batch Attendance Matrix (CEC)
 *
 * Rules:
 * - Vocabulary Class: 24 Meetings (Mon – Sat, 6 days/week), Divider after every 6 meetings.
 * - Non-Vocabulary Classes (Speaking, Storytelling, Grammar, Basic): 20 Meetings (Mon – Fri, 5 days/week), Divider after every 5 meetings.
 * - Header shows M1..M20/24 with auto-timestamp (date and time) when session exists.
 * - Sel allows manual quick toggle: PRESENT (P) -> EXCUSED (E) -> SICK (S) -> ABSENT (A) -> CLEAR.
 */

import { getSupabase } from '../supabase.js?v=20261231_v734';
import { isVocabularyClass, getGradeColorByScore } from '../grading.js?v=20261231_v734';
import { showToast, escapeHtml } from '../app.js?v=20261231_v734';
import { renderSmartStudentName, cleanStudentName, toShortLevel, getMinStudentNameColWidth, autoFitStudentNames, fetchBatchScheduleMap, getBatchScheduleConfig } from '../api.js?v=20261231_v734';
import { notifySsotSync } from '../data-ssot.js?v=20261231_v734';
import { getSvgIcon } from '../svg-icons.js?v=20261231_v734';

export function normalizeAttendanceUiStatus(rawStatus) {
  const s = String(rawStatus || '').trim().toUpperCase();
  if (!s || s === 'UNCHECKED') return '';
  if (s === 'PRESENT' || s.startsWith('PRESENT') || s === 'LATE' || s === 'P') return 'PRESENT';
  if (s === 'EXCUSED' || s === 'E') return 'EXCUSED';
  if (s === 'SICK' || s === 'S') return 'SICK';
  if (s === 'ABSENT' || s === 'ALPHA' || s === 'A') return 'ABSENT';
  return '';
}

export function toDbAttendanceStatus(uiStatus) {
  const s = String(uiStatus || '').trim().toUpperCase();
  if (s === 'PRESENT' || s === 'PRESENT_PROXIMITY' || s === 'P') return 'PRESENT_PROXIMITY';
  if (s === 'PRESENT_QR') return 'PRESENT_QR';
  if (s === 'LATE') return 'LATE';
  if (s === 'EXCUSED' || s === 'E') return 'EXCUSED';
  if (s === 'SICK' || s === 'S') return 'SICK';
  if (s === 'ABSENT' || s === 'ALPHA' || s === 'A') return 'ALPHA';
  return null;
}

export function getMeetingsConfigForClass(classObjOrName, batchObjOrId = null) {
  const isVocab = isVocabularyClass(classObjOrName);
  const bCfg = getBatchScheduleConfig(batchObjOrId, classObjOrName);
  const weekDays = bCfg.meetingsPerWeek || (isVocab ? 6 : 5);
  const weekCount = bCfg.durationWeeks || 4;
  const totalMeetings = bCfg.totalMeetings || (weekDays * weekCount);
  const currentMeeting = bCfg.currentMeeting || null;
  const currentWeek = bCfg.currentWeek || null;
  const scheduleDaysText = weekDays === 6
    ? 'Mon – Sat (6 days/week)'
    : weekDays === 5
      ? 'Mon – Fri (5 days/week)'
      : `${weekDays} days/week`;
  return {
    isVocab,
    totalMeetings,
    weekDays,
    weekCount,
    currentMeeting,
    currentWeek,
    scheduleDaysText
  };
}

export async function renderClassMeetingsAttendance(container, context = {}) {
  if (!container) return;
  const {
    classId,
    className,
    currentClass,
    batchId = null,
    scheduleBatchObj = null,
    activeBatchStudents = [],
    allBatches = [],
    allLevels = [],
    batchMap = {},
    levelMap = {},
    showPic = false,
    skipInfobar = false
  } = context;

  await fetchBatchScheduleMap().catch(() => ({}));
  const fallbackStudentBatchId = (!batchId && !scheduleBatchObj && Array.isArray(activeBatchStudents))
    ? (activeBatchStudents.find(s => s?.batch_id)?.batch_id || null)
    : null;
  const effBatchId = batchId || fallbackStudentBatchId;
  const batchObj = scheduleBatchObj
    || (effBatchId && Array.isArray(allBatches) ? allBatches.find(b => b.id === effBatchId) : null)
    || (effBatchId && batchMap ? batchMap[effBatchId] : null)
    || effBatchId;
  const cfg = getMeetingsConfigForClass(currentClass || className, batchObj);
  const isCampClass = Boolean(
    (className && /camp/i.test(className)) ||
    (currentClass?.name && /camp/i.test(currentClass.name))
  );
  const identityColSpan = 4;

  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:center; height:200px; color:var(--admin-text-muted, #94a3b8); font-size:12px;">
      Loading attendance matrix for ${escapeHtml(className || 'Class')} (${cfg.totalMeetings} meetings)...
    </div>
  `;

  try {
    const sb = await getSupabase();
    // 1. Fetch class sessions (scoped to active batch when available to prevent cross-batch truncation)
    const activeBatchIds = batchId
      ? [batchId]
      : [...new Set((activeBatchStudents || []).map(s => s?.batch_id).filter(Boolean))];
    let sessQuery = sb
      .from('class_sessions')
      .select('id, class_id, batch_id, session_number, session_type, status, created_at, closed_at')
      .eq('class_id', classId);
    if (activeBatchIds.length === 1) {
      sessQuery = sessQuery.eq('batch_id', activeBatchIds[0]);
    } else if (activeBatchIds.length > 1) {
      sessQuery = sessQuery.in('batch_id', activeBatchIds);
    }
    const { data: sessions, error: sessErr } = await sessQuery.order('session_number', { ascending: true });

    if (sessErr) {
      console.warn('[renderClassMeetingsAttendance] sessions fetch error:', sessErr);
    }

    const sessionByNum = new Map();
    (sessions || []).forEach(sess => {
      if (sess.session_number && !sessionByNum.has(Number(sess.session_number))) {
        sessionByNum.set(Number(sess.session_number), sess);
      }
    });

    // Helper for cohort step rank (shared by default-present group detection and row sorting)
    const getSortStepRank = (st) => {
      let n = Number(st?.studentLevelNum || st?.level_number || 0);
      if (!n && levelMap && st?.level_id) n = Number(levelMap[st.level_id]?.level_number || 0);
      if (!n && st?.level_label) { const m = String(st.level_label).match(/(\d+)/); if (m) n = Number(m[1]); }
      return n > 0 ? n : 99;
    };

    // 2. Fetch session attendance for existing sessions (scoped to active students + paginated past 1000 rows)
    const sessionIds = (sessions || []).map(s => s.id);
    const activeStudentIds = (activeBatchStudents || []).map(s => s?.id).filter(Boolean);
    const studentById = new Map((activeBatchStudents || []).map(s => [s.id, s]));
    const attMap = new Map(); // key: `${student_id}::${session_number}`
    const recordedMeetingGroups = new Map(); // key: session_number -> Set<`${batch_id}::${stepRank}`>
    if (sessionIds.length > 0 && activeStudentIds.length > 0) {
      const sessIdToNum = new Map((sessions || []).map(s => [s.id, Number(s.session_number)]));
      const PAGE_SIZE = 1000;
      for (let from = 0; from < 10000; from += PAGE_SIZE) {
        const { data: attList, error: attErr } = await sb
          .from('session_attendance')
          .select('id, session_id, student_id, status, created_at')
          .in('session_id', sessionIds)
          .in('student_id', activeStudentIds)
          .range(from, from + PAGE_SIZE - 1);
        if (attErr || !attList || attList.length === 0) break;
        attList.forEach(a => {
          const sNum = sessIdToNum.get(a.session_id);
          if (sNum) {
            attMap.set(`${a.student_id}::${sNum}`, a);
            const normSt = normalizeAttendanceUiStatus(a.status);
            if (normSt) {
              const stu = studentById.get(a.student_id);
              const grpKey = `${stu?.batch_id || ''}::${getSortStepRank(stu)}`;
              if (!recordedMeetingGroups.has(sNum)) recordedMeetingGroups.set(sNum, new Set());
              recordedMeetingGroups.get(sNum).add(grpKey);
            }
          }
        });
        if (attList.length < PAGE_SIZE) break;
      }
    }

    // 3. Build Two-Tier Sticky Header (Row 1: Super-Headers, Row 2: Sub-Headers)
    let superHeadersHtml = `
      <tr class="datagrid-super-header-row">
        <th colspan="${identityColSpan}" class="super-hdr super-hdr-identity super-hdr-students-data col-sticky-group-hdr" style="position:sticky !important; top:0 !important; left:auto !important; border-right:2px solid #525252 !important;">
          STUDENTS DATA
        </th>
    `;

    for (let w = 1; w <= cfg.weekCount; w++) {
      const startM = (w - 1) * cfg.weekDays + 1;
      const endM = Math.min(cfg.totalMeetings, w * cfg.weekDays);
      const colSpanW = Math.max(1, endM - startM + 1) + 1;
      const isCurWeek = cfg.currentWeek === w;
      superHeadersHtml += `
        <th colspan="${colSpanW}" class="super-hdr super-hdr-divider col-week-end" style="background:var(--admin-header-bg, #111111); color:var(--quad-c);">
          WEEK ${w} (M${startM}–M${endM})${isCurWeek ? ' <span style="color:var(--quad-c);font-weight:var(--fw-strong);">· NOW</span>' : ''}
        </th>
      `;
    }

    superHeadersHtml += `
        <th colspan="5" class="super-hdr super-hdr-overall" style="color:#cccccc !important; height:30px; text-align:center;">
          ATTENDANCE RECAP
        </th>
      </tr>
    `;

    const stickyThReset = 'position:sticky !important; top:30px !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; box-sizing:border-box !important;';
    let subHeadersHtml = `<tr class="datagrid-sub-header-row">
      <th rowspan="2" class="att-col-lvl col-sticky" style="${stickyThReset}" title="${isCampClass ? 'Academic Step' : 'Academic Level'}">${isCampClass ? 'STEP' : 'LVL'}</th>
      <th rowspan="2" class="att-col-btc col-sticky" style="${stickyThReset} color:#ffffff;" title="Cohort Batch">BTC</th>
      <th rowspan="2" class="att-col-nis col-sticky" style="${stickyThReset}" title="Student Registration Number (NIS)">NIS</th>
      <th rowspan="2" class="att-col-name col-sticky super-hdr-divider col-name" style="${stickyThReset} text-align:center; color:#ffffff; border-right:2px solid #525252 !important;" title="Student Full Name">STUDENT NAME</th>
    `;
    let subSubHeadersHtml = `<tr class="datagrid-sub-sub-header-row">`;
    const scheduleDayLabels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].slice(0, Math.max(1, cfg.weekDays));
    const scheduleDayFullNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].slice(0, Math.max(1, cfg.weekDays));
    for (let m = 1; m <= cfg.totalMeetings; m++) {
      const isWeekEnd = (m % cfg.weekDays === 0) || (m === cfg.totalMeetings);
      const isCurMeeting = cfg.currentMeeting === m;
      const sess = sessionByNum.get(m);
      const dayIdx = (m - 1) % scheduleDayLabels.length;
      const dayLabel = scheduleDayLabels[dayIdx] || `D${m}`;
      const dayFull = scheduleDayFullNames[dayIdx] || dayLabel;
      let sessionTooltip = `Meeting ${m} (${dayFull})`;
      if (sess && sess.created_at) {
        const d = new Date(sess.created_at);
        const dtStr = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        const tmStr = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
        sessionTooltip = `Meeting ${m} (${dayFull}) · ${sess.session_type || 'REGULAR'} Session · ${dtStr} ${tmStr}`;
      }
      const dayColorStyle = isCurMeeting
        ? 'color:#ffffff;font-weight:400;'
        : 'color:#cbd5e1;font-weight:400;';
      const colW = cfg.totalMeetings >= 24 ? '30px' : '32px';
      const colMinW = cfg.totalMeetings >= 24 ? '28px' : '30px';
      const totW = cfg.totalMeetings >= 24 ? '32px' : '34px';
      subHeadersHtml += `
        <th class="col-meeting-th" style="padding:0 1px !important;${isCurMeeting ? ' background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16);' : ''}" data-session-num="${m}" title="${escapeHtml(sessionTooltip)}">
          <span class="hdr-meeting-num"${isCurMeeting ? ' style="color:var(--quad-c);"' : ''}>M${m}</span>
        </th>
      `;
      subSubHeadersHtml += `
        <th class="col-meeting-day-th" style="padding:0 1px !important;${isCurMeeting ? ' background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.16); box-shadow:inset 0 -2px 0 var(--quad-c);' : ''}" data-session-num="${m}" title="${escapeHtml(sessionTooltip)}">
          <span class="hdr-timestamp" id="hdr-time-m-${m}" style="${dayColorStyle} margin-top:0 !important;">${dayLabel}</span>
        </th>
      `;
      if (isWeekEnd) {
        const weekNum = Math.ceil(m / cfg.weekDays);
        subHeadersHtml += `
          <th rowspan="2" class="col-meeting-th col-week-end col-subhdr-total super-hdr-divider" style="padding:0 2px !important; color:#ffffff;" title="Week ${weekNum} Total Attendance">TOT</th>
        `;
      }
    }

    subHeadersHtml += `
      <th rowspan="2" style="padding:0 2px !important; text-align:center; font-weight:400; color:#ffffff; background:var(--hdr-dark, #111111);" title="Present">P</th>
      <th rowspan="2" style="padding:0 2px !important; text-align:center; font-weight:400; color:var(--grade-c); background:var(--hdr-dark, #111111);" title="Excused">E</th>
      <th rowspan="2" style="padding:0 2px !important; text-align:center; font-weight:400; color:var(--grade-d); background:var(--hdr-dark, #111111);" title="Sick">S</th>
      <th rowspan="2" style="padding:0 2px !important; text-align:center; font-weight:400; color:var(--grade-e); background:var(--hdr-dark, #111111);" title="Absent">A</th>
      <th rowspan="2" style="padding:0 2px !important; text-align:center; font-weight:400; color:#ffffff; background:var(--hdr-dark, #111111);" title="Attendance Rate">RATE</th>
    </tr>`;
    subSubHeadersHtml += `</tr>`;

    // 4. Build Table Rows (Primary sort: STEP 1st -> 2nd -> 3rd, then BATCH, then NAME)
    let rowsHtml = '';
    const getSortBatch = (st) => String(st?.batchName || (batchMap && batchMap[st?.batch_id]?.name) || (allBatches && allBatches.find(x => x.id === st?.batch_id)?.name) || '');
    const sortedStudents = (activeBatchStudents || []).slice().sort((a, b) => {
      const sd = getSortStepRank(a) - getSortStepRank(b);
      if (sd !== 0) return sd;
      const bd = getSortBatch(a).localeCompare(getSortBatch(b), undefined, { numeric: true });
      if (bd !== 0) return bd;
      return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { numeric: true });
    });

    sortedStudents.forEach(st => {
      // 1. Resolve Batch Name / Number cleanly
      const rawBatch = st.batchName || (batchMap && batchMap[st.batch_id]?.name) || (allBatches && allBatches.find(b => b.id === st.batch_id)?.name) || '';
      const batchNumStr = rawBatch ? rawBatch.replace(/^(Camp|Batch|TOP|CEC)\s*/i, '').trim() || rawBatch : '—';

      // 2. Resolve Academic Level SSOT (Never UUID)
      let rawLvl = st.studentLevelNum || st.level_number;
      if (!rawLvl && levelMap && st.level_id) {
        rawLvl = levelMap[st.level_id]?.level_number || levelMap[st.level_id]?.name;
      }
      if (!rawLvl && allLevels && st.level_id) {
        const foundLvl = allLevels.find(l => l.id === st.level_id);
        rawLvl = foundLvl?.level_number || foundLvl?.name;
      }
      if (!rawLvl && st.levelName && !st.levelName.includes('-')) {
        rawLvl = st.levelName;
      }
      if (!rawLvl && currentClass) {
        rawLvl = currentClass.level_number || currentClass.level || currentClass.levels?.level_number || currentClass.levels?.name;
        if (!rawLvl && currentClass.name) {
          const m = currentClass.name.match(/\b([1-3]|1st|2nd|3rd)\b/i);
          if (m) rawLvl = m[1];
        }
      }
      let lvlDisplay = typeof toShortLevel === 'function' ? toShortLevel(rawLvl) : (rawLvl ? String(rawLvl) : '3rd');
      if (!lvlDisplay || lvlDisplay === '—' || lvlDisplay.length > 5 || lvlDisplay.includes('-')) {
        if (currentClass?.name && /3|3rd/i.test(currentClass.name)) lvlDisplay = '3rd';
        else if (currentClass?.name && /2|2nd/i.test(currentClass.name)) lvlDisplay = '2nd';
        else if (currentClass?.name && /1|1st/i.test(currentClass.name)) lvlDisplay = '1st';
        else if (currentClass?.name && /0|non-level|evnikom|sheraton|tamata/i.test(currentClass.name)) lvlDisplay = '0';
        else lvlDisplay = '3rd';
      }

      const picHtml = st.photo_url
        ? `<img src="${escapeHtml(st.photo_url)}" referrerpolicy="no-referrer" alt="" style="width:auto; height:30px; aspect-ratio:3/4; border-radius:10px; object-fit:cover; object-position:50% 15%;" />`
        : `<div style="width:auto; height:30px; aspect-ratio:3/4; border-radius:10px; background:var(--admin-bg-card, #111111); color:var(--admin-text-muted, #94a3b8); display:inline-flex; align-items:center; justify-content:center; font-size: 12px; font-weight:var(--fw-strong);">${escapeHtml((st.name || '?').charAt(0))}</div>`;

      let presentCount = 0;
      let excusedCount = 0;
      let sickCount = 0;
      let absentCount = 0;

      let cellsHtml = '';
      let weekPresent = 0;
      let weekRecorded = 0;
      let weekDaysInCurrent = 0;
      for (let m = 1; m <= cfg.totalMeetings; m++) {
        const isWeekEnd = (m % cfg.weekDays === 0) || (m === cfg.totalMeetings);
        const att = attMap.get(`${st.id}::${m}`);
        const explicitStatus = normalizeAttendanceUiStatus(att ? att.status : '');
        const stuGroupKey = `${st.batch_id || ''}::${getSortStepRank(st)}`;
        const isDefaultPresent = !explicitStatus && Boolean(recordedMeetingGroups.get(m)?.has(stuGroupKey));
        const status = explicitStatus || (isDefaultPresent ? 'PRESENT' : '');
        weekDaysInCurrent++;

        let badgeClass = 'badge-empty';
        let badgeChar = '—';
        if (status === 'PRESENT' || status.startsWith('PRESENT')) {
          badgeClass = 'badge-p';
          badgeChar = '✓';
          presentCount++;
          weekPresent++;
          weekRecorded++;
        } else if (status === 'EXCUSED') {
          badgeClass = 'badge-e';
          badgeChar = 'E';
          excusedCount++;
          weekRecorded++;
        } else if (status === 'SICK') {
          badgeClass = 'badge-s';
          badgeChar = 'S';
          sickCount++;
          weekRecorded++;
        } else if (status === 'ABSENT' || status === 'ALPHA') {
          badgeClass = 'badge-a';
          badgeChar = 'A';
          absentCount++;
          weekRecorded++;
        }

        cellsHtml += `
          <td style="text-align:center; padding:1px !important;">
            <span class="att-cell-badge ${badgeClass}"
                  style="width:100% !important; max-width:26px !important;"
                  data-student-id="${st.id}"
                  data-student-name="${escapeHtml(st.displayName || st.name)}"
                  data-batch-id="${st.batch_id || ''}"
                  data-session-num="${m}"
                  data-status="${status}"
                  title="Click to change: M${m} - ${status ? (isDefaultPresent ? 'PRESENT (Default)' : status) : 'Unrecorded'}">
              ${badgeChar}
            </span>
          </td>
        `;

        if (isWeekEnd) {
          const weekNum = Math.ceil(m / cfg.weekDays);
          const wkPct = weekDaysInCurrent > 0 ? Math.round((weekPresent / weekDaysInCurrent) * 100) : 0;
          const wkColor = weekRecorded === 0 ? '#64748b' : getGradeColorByScore(wkPct);
          const wkText = weekRecorded > 0 ? `${weekPresent}/${weekDaysInCurrent}` : '—';
          cellsHtml += `
            <td class="col-week-end col-cell-total super-hdr-divider" style="text-align:center; padding:2px;" title="Week ${weekNum} Total Attendance: ${weekRecorded > 0 ? `${weekPresent}/${weekDaysInCurrent} Present` : 'Unrecorded'}">
              <span class="sum-week sum-week-${weekNum}" data-week-days="${weekDaysInCurrent}" style="font-weight:var(--fw-strong); font-size:12px; color:${wkColor}; font-variant-numeric:tabular-nums;">${wkText}</span>
            </td>
          `;
          weekPresent = 0;
          weekRecorded = 0;
          weekDaysInCurrent = 0;
        }
      }

      const totalRecorded = presentCount + excusedCount + sickCount + absentCount;
      const ratePct = totalRecorded > 0 ? Math.round((presentCount / totalRecorded) * 100) : 0;
      const rateColor = totalRecorded === 0 ? 'var(--clr-text-3)' : getGradeColorByScore(ratePct);

      const stickyTdReset = 'position:static !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; box-sizing:border-box !important;';
      rowsHtml += `
        <tr data-student-id="${st.id}">
          <td class="att-col-lvl col-sticky" style="${stickyTdReset} text-align:center; font-weight:400; color:${/^1/i.test(lvlDisplay) ? 'var(--grade-e)' : /^2/i.test(lvlDisplay) ? 'var(--grade-c)' : /^3/i.test(lvlDisplay) ? 'var(--grade-a)' : 'var(--bev-purple, #6b21a8)'} !important; font-size:12px;">${escapeHtml(lvlDisplay)}</td>
          <td class="att-col-btc col-sticky" style="${stickyTdReset} text-align:center; color:var(--clr-text-1, #141414); font-weight:var(--fw-strong); font-variant-numeric:tabular-nums; font-size:12px;" title="Batch ${escapeHtml(rawBatch)}">${escapeHtml(batchNumStr)}</td>
          <td class="att-col-nis col-sticky" style="${stickyTdReset} text-align:center; color:${st.nis ? 'var(--clr-text-1)' : 'var(--clr-text-3)'}; font-weight:${st.nis ? 'var(--fw-strong)' : 'var(--fw-body)'}; font-variant-numeric:tabular-nums; font-size:12px; white-space:nowrap;" title="NIS: ${escapeHtml(st.nis || '—')}">${escapeHtml(st.nis || '—')}</td>
          <td class="att-col-name col-sticky super-hdr-divider" style="${stickyTdReset} text-align:left; font-weight:var(--fw-strong); color:var(--admin-text-main, #f1f5f9); padding:0 8px !important; border-right:2px solid #525252 !important; font-size:12px;" title="${escapeHtml(st.displayName || st.name)}">
            ${renderSmartStudentName(st.displayName || st.name, { nickname: st.nickname || '', studentId: st.id })}
          </td>
          ${cellsHtml}
          <td style="text-align:center; font-size:12px;"><span class="sum-p" style="font-weight:var(--fw-strong); color:var(--clr-text-1, #141414); font-variant-numeric:tabular-nums;">${presentCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-e" style="font-weight:var(--fw-strong); color:var(--grade-c); font-variant-numeric:tabular-nums;">${excusedCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-s" style="font-weight:var(--fw-strong); color:var(--grade-d); font-variant-numeric:tabular-nums;">${sickCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-a" style="font-weight:var(--fw-strong); color:var(--grade-e); font-variant-numeric:tabular-nums;">${absentCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-rate" style="font-weight:var(--fw-strong); color:${rateColor}; font-variant-numeric:tabular-nums;">${totalRecorded > 0 ? ratePct + '%' : '—'}</span></td>
        </tr>
      `;
    });

    if (sortedStudents.length === 0) {
      rowsHtml = `
        <tr>
          <td colspan="${identityColSpan + cfg.totalMeetings + cfg.weekCount + 5}" style="text-align:center; padding:30px; color:var(--clr-text-3);">
            No active students enrolled in this class.
          </td>
        </tr>
      `;
    }

    const attAvailW = Math.max(900, (container.clientWidth || window.innerWidth || 1280) - 2);
    const attStepW = 40, attBtcW = 40, attNisW = 58, attRateW = 50, attRecapW = 28, attTotW = 34;
    const attFixedOther = attStepW + attBtcW + attNisW + (cfg.weekCount * attTotW) + (4 * attRecapW) + attRateW;
    const attNameW = Math.max(150, Math.min(205, Math.round(attAvailW * 0.16)));
    const attDayW = Math.max(24, Math.floor((attAvailW - attFixedOther - attNameW) / Math.max(1, cfg.totalMeetings)));
    const attUsedW = attFixedOther + attNameW + (attDayW * cfg.totalMeetings);
    const attFinalNameW = attNameW + Math.max(0, attAvailW - attUsedW);
    let attColsHtml = `<col style="width:${attStepW}px;"><col style="width:${attBtcW}px;"><col style="width:${attNisW}px;"><col style="width:${attFinalNameW}px;">`;
    for (let m = 1; m <= cfg.totalMeetings; m++) {
      attColsHtml += `<col style="width:${attDayW}px;">`;
      if ((m % cfg.weekDays === 0) || (m === cfg.totalMeetings)) {
        attColsHtml += `<col style="width:${attTotW}px;">`;
      }
    }
    attColsHtml += `<col style="width:${attRecapW}px;"><col style="width:${attRecapW}px;"><col style="width:${attRecapW}px;"><col style="width:${attRecapW}px;"><col style="width:${attRateW}px;">`;

    container.innerHTML = `
      <div class="attendance-grid-container" style="flex:1 1 0; min-height:0; height:100%; display:flex; flex-direction:column;">
        <!-- Table Viewport (Strict Top Element Invariant & Direct Ceiling Docking SSOT) -->
        <div class="table-wrap attendance-grid-table-wrap" style="flex:1 1 0; min-height:0; height:100%; overflow-y:auto; overflow-x:hidden; background:var(--admin-bg-card, #111111);">
          <table class="attendance-grid-table no-pic" id="class-meetings-attendance-table" style="table-layout:fixed; width:100% !important; max-width:100% !important; min-width:0;">
            <colgroup>${attColsHtml}</colgroup>
            <thead class="datagrid-thead has-super-headers">
              ${superHeadersHtml}
              ${subHeadersHtml}
              ${subSubHeadersHtml}
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Dock Class Info & Legend into Lower Sub Panel (Sole SSOT Domain for Legends & Triage per Rule 0.2.3)
    if (!skipInfobar && typeof window.setBottomInfobar === 'function') {
      const leftHtml = `
        <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:#e5e7eb; font-weight:var(--fw-strong);">
          <span style="font-size:12px; font-weight:var(--fw-strong); color:#e5e7eb; text-transform:uppercase; letter-spacing:0.04em;">
            ${escapeHtml(className)} Attendance
          </span>
          <span style="font-size:12px; color:#94a3b8; font-weight:var(--fw-strong);">
            ${cfg.scheduleDaysText} &middot; ${cfg.totalMeetings} Meetings Total (Dividers Every ${cfg.weekDays})
          </span>
        </div>
      `;
      const rightHtml = `
        <div style="display:inline-flex; align-items:center; gap:10px; font-size:12px; color:#cbd5e1; font-weight:var(--fw-strong);">
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:#ffffff;font-weight:var(--fw-title);">✓</span> Present</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-c, #facc15);font-weight:var(--fw-title);">E</span> Excused</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-d, #f47c2d);font-weight:var(--fw-title);">S</span> Sick</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--quad-a, #ef4444);font-weight:var(--fw-title);">A</span> Absent</span>
        </div>
      `;
      window.setBottomInfobar(leftHtml, rightHtml);
    }

    // 5. Wire Interactive Sel Click for Manual Attendance & Dynamic Row Height (40–200px zero-gap)
    const tableEl = container.querySelector('#class-meetings-attendance-table');
    if (tableEl && typeof window.bindDynamicRowMatrix === 'function') {
      window.bindDynamicRowMatrix(container, tableEl, { minRowH: 40, maxRowH: 200 });
    }
    if (tableEl) {
      tableEl.addEventListener('click', async (e) => {
        const badge = e.target.closest('.att-cell-badge');
        if (!badge) return;

        const studentId = badge.dataset.studentId;
        const studentName = badge.dataset.studentName || 'Student';
        const batchId = badge.dataset.batchId;
        const sessionNum = parseInt(badge.dataset.sessionNum, 10);
        const currentStatus = normalizeAttendanceUiStatus(badge.dataset.status || '');
        const prevStatus = currentStatus;
        const prevClass = badge.className;
        const prevText = badge.textContent;
        const prevTitle = badge.title;

        // Cycle: '' -> 'PRESENT' -> 'EXCUSED' -> 'SICK' -> 'ABSENT' -> ''
        let nextStatus = 'PRESENT';
        if (currentStatus === 'PRESENT') nextStatus = 'EXCUSED';
        else if (currentStatus === 'EXCUSED') nextStatus = 'SICK';
        else if (currentStatus === 'SICK') nextStatus = 'ABSENT';
        else if (currentStatus === 'ABSENT') nextStatus = '';

        const recalcRowSummary = () => {
          const row = badge.closest('tr');
          if (!row) return;
          const allBadges = row.querySelectorAll('.att-cell-badge');
          let rp = 0, re = 0, rs = 0, ra = 0;
          allBadges.forEach(b => {
            const st = normalizeAttendanceUiStatus(b.dataset.status);
            if (st === 'PRESENT') rp++;
            else if (st === 'EXCUSED') re++;
            else if (st === 'SICK') rs++;
            else if (st === 'ABSENT') ra++;
          });
          const rTot = rp + re + rs + ra;
          const rPct = rTot > 0 ? Math.round((rp / rTot) * 100) : 0;
          const sumP = row.querySelector('.sum-p');
          const sumE = row.querySelector('.sum-e');
          const sumS = row.querySelector('.sum-s');
          const sumA = row.querySelector('.sum-a');
          const sumRate = row.querySelector('.sum-rate');
          if (sumP) sumP.textContent = rp;
          if (sumE) sumE.textContent = re;
          if (sumS) sumS.textContent = rs;
          if (sumA) sumA.textContent = ra;
          if (sumRate) {
            sumRate.textContent = rTot > 0 ? rPct + '%' : '—';
            sumRate.style.color = rTot === 0 ? '#64748b' : getGradeColorByScore(rPct);
          }
          const wkNum = Math.ceil(sessionNum / cfg.weekDays);
          const wkEl = row.querySelector(`.sum-week-${wkNum}`);
          if (wkEl) {
            const wkStart = (wkNum - 1) * cfg.weekDays + 1;
            const wkEnd = Math.min(cfg.totalMeetings, wkNum * cfg.weekDays);
            let wp = 0, wrec = 0;
            allBadges.forEach(b => {
              const sn = parseInt(b.dataset.sessionNum, 10);
              if (sn >= wkStart && sn <= wkEnd) {
                const st = normalizeAttendanceUiStatus(b.dataset.status);
                if (st) wrec++;
                if (st === 'PRESENT') wp++;
              }
            });
            const wkDays = Number(wkEl.dataset.weekDays || (wkEnd - wkStart + 1));
            const wkPct = wkDays > 0 ? Math.round((wp / wkDays) * 100) : 0;
            wkEl.textContent = wrec > 0 ? `${wp}/${wkDays}` : '—';
            wkEl.style.color = wrec === 0 ? '#64748b' : getGradeColorByScore(wkPct);
          }
        };

        // Optimistic UI Update
        badge.dataset.status = nextStatus;
        badge.className = 'att-cell-badge ' + (
          nextStatus === 'PRESENT' ? 'badge-p' :
          nextStatus === 'EXCUSED' ? 'badge-e' :
          nextStatus === 'SICK' ? 'badge-s' :
          nextStatus === 'ABSENT' ? 'badge-a' : 'badge-empty'
        );
        badge.textContent = nextStatus === 'PRESENT' ? '✓' : (nextStatus ? nextStatus.charAt(0) : '—');
        badge.title = `Click to change: M${sessionNum} - ${nextStatus || 'Unrecorded'}`;
        recalcRowSummary();

        // Persist to Supabase Database
        try {
          const resolvedBatchId = batchId
            || activeBatchStudents.find(s => s.id === studentId)?.batch_id
            || currentClass?.batch_id
            || activeBatchStudents[0]?.batch_id
            || null;

          // Check or create session in class_sessions
          let targetSession = sessionByNum.get(sessionNum);
          if (!targetSession) {
            if (!resolvedBatchId) {
              throw new Error('Cannot create session without a valid batch_id');
            }
            const { data: existingSess } = await sb
              .from('class_sessions')
              .select('id, class_id, batch_id, session_number, session_type, status, created_at, closed_at')
              .eq('class_id', classId)
              .eq('batch_id', resolvedBatchId)
              .eq('session_number', sessionNum)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (existingSess) {
              targetSession = existingSess;
              sessionByNum.set(sessionNum, existingSess);
            } else {
              const { data: newSess, error: newSessErr } = await sb
                .from('class_sessions')
                .insert({
                  class_id: classId,
                  batch_id: resolvedBatchId,
                  session_number: sessionNum,
                  session_type: 'REGULAR',
                  status: 'CLOSED',
                  closed_at: new Date().toISOString()
                })
                .select()
                .single();

              if (newSessErr || !newSess) {
                throw newSessErr || new Error('Failed to create class_sessions row');
              }
              targetSession = newSess;
              sessionByNum.set(sessionNum, newSess);
              const hdrTimeEl = container.querySelector(`#hdr-time-m-${sessionNum}`);
              if (hdrTimeEl) {
                const now = new Date();
                const dtStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                const tmStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
                hdrTimeEl.textContent = `${dtStr} ${tmStr}`;
                hdrTimeEl.style.opacity = '1';
              }
            }
          }

          if (nextStatus) {
            const dbStatus = toDbAttendanceStatus(nextStatus);
            const { error: upErr } = await sb.from('session_attendance').upsert({
              session_id: targetSession.id,
              student_id: studentId,
              status: dbStatus,
              checked_in_at: dbStatus === 'PRESENT_PROXIMITY' ? new Date().toISOString() : null
            }, { onConflict: 'session_id,student_id' });
            if (upErr) throw upErr;
          } else {
            const { error: delErr } = await sb.from('session_attendance').delete().match({
              session_id: targetSession.id,
              student_id: studentId
            });
            if (delErr) throw delErr;
          }

          notifySsotSync('attendance', { class_id: classId, batch_id: resolvedBatchId, session_number: sessionNum });
          import('../sheets-sync.js?v=20261231_v734').then(({ syncToSheets }) => {
            const cName = currentClass?.name || className || '';
            const instCode = String(currentClass?.institutions?.code || currentClass?.institution_code || (/^(Sheraton|Evnikom|Tamata)/i.test(cName) ? 'TOP' : 'CEC')).toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
            const bObj = (resolvedBatchId && batchMap?.[resolvedBatchId]) || (allBatches || []).find(b => b.id === resolvedBatchId);
            const lvlNum = currentClass?.levels?.level_number ?? currentClass?.level_number ?? 0;
            const savedLink = localStorage.getItem(`topscore_attendance_sheet_url_${resolvedBatchId || 'default'}_${lvlNum}`) || localStorage.getItem('topscore_attendance_sheet_url') || '';
            const ssId = extractSpreadsheetIdFromUrl(savedLink);
            syncToSheets('upsertAttendance', {
              ...(ssId ? { spreadsheetId: ssId } : {}),
              institution: instCode,
              program: currentClass?.programs?.name || (instCode === 'CEC' ? 'Camp' : ''),
              batch: bObj?.name || currentClass?.batches?.name || '',
              className: cName,
              meetingNumber: sessionNum,
              rows: [{
                student_id: studentId,
                name: studentName || '',
                status: nextStatus
              }]
            });
          }).catch(() => {});
          showToast(`M${sessionNum}: ${studentName} -> ${nextStatus || 'CLEAR'}`, 'success');
        } catch(err) {
          console.error('[renderClassMeetingsAttendance] save error:', err);
          badge.dataset.status = prevStatus;
          badge.className = prevClass;
          badge.textContent = prevText;
          badge.title = prevTitle;
          recalcRowSummary();
          showToast(`Failed to save attendance: ${err?.message || 'Database error'}`, 'error');
        }
      });
    }

  } catch(err) {
    console.error('[renderClassMeetingsAttendance] fatal error:', err);
    container.innerHTML = `
      <div style="padding:20px; color:var(--grade-e); font-size:12px;">
        Failed to load attendance matrix: ${escapeHtml(err.message || String(err))}
      </div>
    `;
  }
}

export function formatClassShortHeader(cls, levelNumber = 0) {
  if (!cls) return 'CLASS';
  const name = cls.name || '';
  const code = cls.code || '';

  let mod = '';
  if (/vocab|vcb/i.test(code + ' ' + name)) mod = 'VCB';
  else if (/basic|bsc/i.test(code + ' ' + name)) mod = 'BASIC';
  else if (/gfors|gfs|grammar for speaking/i.test(code + ' ' + name)) mod = 'GFS';
  else if (/pron|prn|pronunciation/i.test(code + ' ' + name)) mod = 'PRON';
  else if (/story|str|stt/i.test(code + ' ' + name)) mod = 'STORY';
  else if (/grammar|grm|gram/i.test(code + ' ' + name)) mod = 'GRAM';
  else if (/speak|spk/i.test(code + ' ' + name)) mod = 'SPEAK';

  if (mod) return mod;

  if (code) {
    const parts = code.split('-');
    if (parts.length >= 2 && !/TASK|EXAM/i.test(parts[1])) return parts[1];
    if (parts.length >= 3 && /VCB|SPK|STR|STT|BSC|GRM/i.test(parts[1])) return parts[1];
  }
  let short = name.replace(/^Camp\s*/i, '').replace(/Attendance/i, '').trim();
  short = short
    .replace(/Vocabulary/i, 'VCB')
    .replace(/Basic English/i, 'BASIC')
    .replace(/Storytelling/i, 'STORY')
    .replace(/Speaking Projects/i, 'SPEAK')
    .replace(/Public Speaking/i, 'SPEAK')
    .replace(/Grammar for Speaking/i, 'GFS')
    .replace(/Pronunciation/i, 'PRON')
    .replace(/Grammar/i, 'GRAM');
  return short.toUpperCase() || 'CLASS';
}

export async function renderBatchAttendance(container, context = {}) {
  if (!container) return;
  const {
    batchId,
    batchName = 'Batch',
    programId,
    levelNumber = 0,
    students = [],
    batchClasses = [],
    allClasses = [],
    allBatches = [],
    allLevels = [],
    batchMap = {},
    levelMap = {},
    skipInfobar = false
  } = context;

  // 1. Determine active classes for this batch
  let classesForBatch = (batchClasses && batchClasses.length > 0) ? batchClasses.slice() : [];
  if (classesForBatch.length === 0 && allClasses && allClasses.length > 0) {
    classesForBatch = allClasses.filter(c => {
      if (programId && c.program_id === programId) return true;
      return (c.name || '').toLowerCase().startsWith('camp');
    });
  }

  // Deduplicate classes
  const seenClassIds = new Set();
  classesForBatch = classesForBatch.filter(c => {
    if (!c || !c.id || seenClassIds.has(c.id)) return false;
    seenClassIds.add(c.id);
    return true;
  });

  const isCampProgram = Boolean(
    (batchName && /camp/i.test(batchName)) ||
    (programId && typeof programId === 'string' && /camp/i.test(programId)) ||
    (levelNumber && Number(levelNumber) > 0) ||
    (classesForBatch && classesForBatch.some(c => (c.name || '').toLowerCase().includes('camp')))
  );

  if (classesForBatch.length === 0) {
    container.innerHTML = `<div style="padding:20px; color:var(--admin-text-muted, #94a3b8); font-size:12px; text-align:center;">No active classes found for this batch.</div>`;
    return;
  }

  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:center; height:200px; color:var(--admin-text-muted, #94a3b8); font-size:12px;">
      Loading weekly attendance recap for ${escapeHtml(batchName)} across ${classesForBatch.length} classes...
    </div>
  `;

  try {
    const scheduleMapPromise = fetchBatchScheduleMap().catch(() => ({}));
    const sb = await getSupabase();
    const classIds = classesForBatch.map(c => c.id);

    // 2. Fetch all sessions for these classes
    let sessQuery = sb
      .from('class_sessions')
      .select('id, class_id, batch_id, session_number, session_type, status, created_at')
      .in('class_id', classIds);
    if (batchId) {
      sessQuery = sessQuery.eq('batch_id', batchId);
    }
    const { data: sessions, error: sessErr } = await sessQuery.order('session_number', { ascending: true });

    if (sessErr) {
      console.warn('[renderBatchAttendance] sessions fetch error:', sessErr);
    }

    const sessionIds = (sessions || []).map(s => s.id);
    const sessMap = new Map((sessions || []).map(s => [s.id, s]));

    // 3. Fetch attendance records (paginated to bypass PostgREST 1000-row cap)
    let attList = [];
    if (sessionIds.length > 0) {
      const PAGE_SIZE = 1000;
      let offset = 0;
      while (true) {
        const { data: records, error: attErr } = await sb
          .from('session_attendance')
          .select('id, session_id, student_id, status')
          .in('session_id', sessionIds)
          .range(offset, offset + PAGE_SIZE - 1);
        if (attErr || !records || records.length === 0) break;
        attList = attList.concat(records);
        if (records.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }
    }

    const getWeeklyStepRank = (st) => {
      let n = Number(st?.studentLevelNum || st?.level_number || 0);
      if (!n && levelMap && st?.level_id) n = Number(levelMap[st.level_id]?.level_number || 0);
      if (!n && st?.level_label) { const m = String(st.level_label).match(/(\d+)/); if (m) n = Number(m[1]); }
      return n > 0 ? n : 99;
    };
    const batchStudentById = new Map((students || []).map(s => [s.id, s]));

    // Map by: `${student_id}::${class_id}::${session_number}` -> status
    // Track recorded meeting cohorts so unrecorded peers default to PRESENT
    const attMap = new Map();
    const recordedClassMeetingSteps = new Map(); // `${class_id}::${session_number}` -> Set<stepRank>
    attList.forEach(a => {
      const s = sessMap.get(a.session_id);
      if (s && s.session_number) {
        const sNum = Number(s.session_number);
        attMap.set(`${a.student_id}::${s.class_id}::${sNum}`, a.status);
        const normSt = normalizeAttendanceUiStatus(a.status);
        if (normSt) {
          const stu = batchStudentById.get(a.student_id);
          const cmKey = `${s.class_id}::${sNum}`;
          if (!recordedClassMeetingSteps.has(cmKey)) recordedClassMeetingSteps.set(cmKey, new Set());
          recordedClassMeetingSteps.get(cmKey).add(getWeeklyStepRank(stu));
        }
      }
    });

    await scheduleMapPromise;
    const batchObj = (batchId && Array.isArray(allBatches) ? allBatches.find(b => b.id === batchId) : null)
      || (batchId && batchMap ? batchMap[batchId] : null)
      || batchId;
    const batchSchedCfg = getBatchScheduleConfig(batchObj);

    const classConfigs = new Map();
    classesForBatch.forEach(c => {
      classConfigs.set(c.id, getMeetingsConfigForClass(c, batchObj));
    });
    const maxWeeks = batchSchedCfg.isCustom
      ? batchSchedCfg.durationWeeks
      : Math.max(1, ...Array.from(classConfigs.values()).map(cfg => cfg.weekCount || 4));
    const colsPerWeek = classesForBatch.length + 1;
    const activeStepNum = isCampProgram ? (Number(levelNumber) >= 1 && Number(levelNumber) <= 3 ? Number(levelNumber) : 1) : 1;
    const progNameUpper = String(context?.programName || context?.program?.name || classesForBatch?.[0]?.name || '').toUpperCase();
    const stepColor = isCampProgram
      ? (activeStepNum === 1 ? 'var(--grade-e)' : activeStepNum === 2 ? 'var(--grade-c)' : 'var(--grade-a)')
      : (progNameUpper.includes('EVNIKOM') ? 'var(--grade-e)' : progNameUpper.includes('SHERATON') ? 'var(--grade-c)' : progNameUpper.includes('TAMATA') ? 'var(--grade-a)' : 'var(--grade-a)');
    const weekOffset = isCampProgram ? (activeStepNum - 1) * 4 : 0;
    const stepOrd = activeStepNum === 1 ? '1ST' : activeStepNum === 2 ? '2ND' : '3RD';

    // Sort students first (Primary sort: STEP 1st -> 2nd -> 3rd, then BATCH, then NAME)
    const getWeeklyBatch = (st) => String(st?.batchName || (batchMap && batchMap[st?.batch_id]?.name) || '');
    const sortedStudents = (students || []).slice().sort((a, b) => {
      const sd = getWeeklyStepRank(a) - getWeeklyStepRank(b);
      if (sd !== 0) return sd;
      const bd = getWeeklyBatch(a).localeCompare(getWeeklyBatch(b), undefined, { numeric: true });
      if (bd !== 0) return bd;
      return (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { numeric: true });
    });

    const availW = Math.max(920, (container.clientWidth || 1200) - 4);
    const lvlW = 42;
    const btcW = 60;
    const nisW = 72;
    let classColW = 42;
    let weekTotW = 40;
    let recapTotW = 44;
    let recapAbsW = 44;
    let recapRateW = 52;
    const minNameFloor = getMinStudentNameColWidth(
      sortedStudents.map(s => ({ name: s.displayName || s.name || '', nickname: s.nickname || '' })),
      { paddingPx: 24, headerMinPx: 140 }
    );
    const longestFullChars = sortedStudents.reduce((mx, s) => {
      const len = cleanStudentName(s.displayName || s.name || '').length + (s.nickname ? s.nickname.length + 3 : 0);
      return len > mx ? len : mx;
    }, 16);
    const desiredFullNameW = Math.max(minNameFloor, Math.min(280, Math.ceil(longestFullChars * 7.5) + 28));

    const totalClassCols = maxWeeks * classesForBatch.length;
    const totalWeekTotCols = maxWeeks;
    const baseOtherW = lvlW + btcW + nisW + (totalClassCols * classColW) + (totalWeekTotCols * weekTotW) + recapTotW + recapAbsW + recapRateW;

    let nameW = Math.max(minNameFloor, availW - baseOtherW);
    if (nameW > desiredFullNameW) {
      const surplus = nameW - desiredFullNameW;
      nameW = desiredFullNameW;
      const totalFlexCols = totalClassCols + totalWeekTotCols + 3;
      const perColExtra = Math.floor(surplus / totalFlexCols);
      const rem = surplus - (perColExtra * totalFlexCols);
      classColW += perColExtra;
      weekTotW += perColExtra;
      recapTotW += perColExtra;
      recapAbsW += perColExtra;
      recapRateW += perColExtra + rem;
    } else if (baseOtherW + minNameFloor > availW) {
      // Slightly tighten class cols if needed to fit 1 screen without horizontal scroll
      const deficit = (baseOtherW + minNameFloor) - availW;
      const maxShrinkPerCol = Math.min(6, Math.ceil(deficit / (totalClassCols + totalWeekTotCols)));
      if (maxShrinkPerCol > 0) {
        classColW = Math.max(36, classColW - maxShrinkPerCol);
        weekTotW = Math.max(34, weekTotW - maxShrinkPerCol);
      }
      const shrunkOtherW = lvlW + btcW + nisW + (totalClassCols * classColW) + (totalWeekTotCols * weekTotW) + recapTotW + recapAbsW + recapRateW;
      nameW = Math.max(minNameFloor, availW - shrunkOtherW);
    }

    const totalTableW = Math.max(availW, lvlW + btcW + nisW + nameW + (totalClassCols * classColW) + (totalWeekTotCols * weekTotW) + recapTotW + recapAbsW + recapRateW);

    const colgroupHtml = `
      <colgroup>
        <col style="width:${lvlW}px;">
        <col style="width:${btcW}px;">
        <col style="width:${nisW}px;">
        <col style="width:${nameW}px;">
        ${Array.from({ length: maxWeeks }, () =>
          classesForBatch.map(() => `<col style="width:${classColW}px;">`).join('') + `<col style="width:${weekTotW}px;">`
        ).join('')}
        <col style="width:${recapTotW}px;">
        <col style="width:${recapAbsW}px;">
        <col style="width:${recapRateW}px;">
      </colgroup>
    `;

    // 4. Build Three-Tier Sticky Header (Step Super-Header -> Week Header -> Class/TOT Header)
    const stepSuperLabel = isCampProgram
      ? `${stepOrd} STEP (WEEK ${weekOffset + 1}–${weekOffset + maxWeeks})`
      : `PROGRAM WEEKS (WEEK 1–${maxWeeks})`;

    let superHeadersHtml = `
      <tr class="datagrid-super-header-row" style="height:30px;">
        <th colspan="4" class="super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider col-sticky-group-hdr" style="height:30px; left:0; background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          STUDENTS DATA
        </th>
        <th colspan="${maxWeeks * colsPerWeek}" class="super-hdr super-hdr-divider" style="height:30px; color:${stepColor} !important; text-align:center; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          ${stepSuperLabel}
        </th>
        <th colspan="3" class="super-hdr super-hdr-overall" style="background:var(--admin-header-bg, #111111) !important; color:#cccccc !important; height:30px; text-align:center; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          ATTENDANCE RECAP
        </th>
      </tr>
    `;

    let weekHeadersHtml = `<tr class="datagrid-sub-header-row" style="height:30px;">
      <th rowspan="2" class="att-col-lvl col-sticky" style="position:sticky !important; top:30px !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; background:var(--admin-header-bg, #111111) !important; color:#ffffff !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="${isCampProgram ? 'Academic Step' : 'Academic Level'}">${isCampProgram ? 'STEP' : 'LVL'}</th>
      <th rowspan="2" class="att-col-btc col-sticky" style="position:sticky !important; top:30px !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; background:var(--admin-header-bg, #111111) !important; color:#ffffff !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Cohort Batch">BTC</th>
      <th rowspan="2" class="att-col-nis col-sticky" style="position:sticky !important; top:30px !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; background:var(--admin-header-bg, #111111) !important; color:#ffffff !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Student Registration Number (NIS)">NIS</th>
      <th rowspan="2" class="att-col-name col-sticky super-hdr-divider col-name" style="position:sticky !important; top:30px !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; background:var(--admin-header-bg, #111111) !important; text-align:center; color:#ffffff !important; border-right:2px solid #525252 !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Student Full Name">STUDENT NAME</th>
    `;

    for (let w = 1; w <= maxWeeks; w++) {
      const dispWeek = weekOffset + w;
      const isCurWeek = batchSchedCfg.currentWeek === w || batchSchedCfg.currentWeek === dispWeek;
      const curDayTag = (isCurWeek && batchSchedCfg.currentMeeting)
        ? ` <span style="color:var(--quad-c);font-weight:var(--fw-strong);">· D${batchSchedCfg.currentMeeting}</span>`
        : '';
      const isBlockEnd = (w === maxWeeks);
      weekHeadersHtml += `
        <th colspan="${colsPerWeek}" class="super-hdr-divider col-week-end" style="height:30px; background:var(--admin-header-bg, #111111) !important; color:${stepColor} !important; text-align:center; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          WEEK ${dispWeek}${curDayTag}
        </th>
      `;
    }

    weekHeadersHtml += `
      <th rowspan="2" style="padding:0 4px; text-align:center; color:var(--grade-a, #22c55e) !important; background:var(--admin-header-bg, #111111) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Total Attended Across All Classes">TOT</th>
      <th rowspan="2" style="padding:0 4px; text-align:center; color:var(--grade-e) !important; background:var(--admin-header-bg, #111111) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Total Absent Across All Classes">ABS</th>
      <th rowspan="2" style="padding:0 4px; text-align:center; color:#cccccc !important; background:var(--admin-header-bg, #111111) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Cumulative Attendance Rate %">RATE</th>
    </tr>`;

    let subHeadersHtml = `<tr class="datagrid-sub-sub-header-row" style="height:30px;">`;
    for (let w = 1; w <= maxWeeks; w++) {
      const dispWeek = weekOffset + w;
      const isBlockEnd = (w === maxWeeks);
      classesForBatch.forEach(c => {
        const shortName = formatClassShortHeader(c, levelNumber);
        subHeadersHtml += `
          <th style="padding:0 2px; text-align:center; background:var(--admin-header-bg, #111111) !important; color:${stepColor} !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="${escapeHtml(c.name)} (Week ${dispWeek})">
            ${escapeHtml(shortName)}
          </th>
        `;
      });
      subHeadersHtml += `
        <th class="col-week-end col-subhdr-total super-hdr-divider" style="padding:0 2px; text-align:center; background:var(--admin-header-bg, #111111) !important; color:${stepColor} !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Week ${dispWeek} Total Accumulation">
          TOT
        </th>
      `;
    }
    subHeadersHtml += `</tr>`;

    // 5. Build Table Rows
    let rowsHtml = '';
    let grandPresent = 0;
    let grandAbsent = 0;
    let grandRecorded = 0;

    sortedStudents.forEach(st => {
      const rawBatch = st.batchName || (batchMap && batchMap[st.batch_id]?.name) || batchName || '';
      const batchNumStr = rawBatch ? rawBatch.replace(/^(Camp|Batch|TOP|CEC)\s*/i, '').trim() || rawBatch : '—';

      let rawLvl = st.studentLevelNum || st.level_number;
      if (!rawLvl && levelMap && st.level_id) rawLvl = levelMap[st.level_id]?.level_number || levelMap[st.level_id]?.name;
      if (!rawLvl && allLevels && st.level_id) {
        const found = allLevels.find(l => l.id === st.level_id);
        rawLvl = found?.level_number || found?.name;
      }
      const isZeroLvl = rawLvl === 0 || rawLvl === '0' || (!isCampProgram && !rawLvl);
      let lvlDisplay = isZeroLvl ? '0' : (typeof toShortLevel === 'function' ? toShortLevel(rawLvl) : (rawLvl ? String(rawLvl) : (isCampProgram ? '1st' : '0')));
      if (!isZeroLvl && (!lvlDisplay || lvlDisplay === '—' || lvlDisplay.length > 5 || lvlDisplay.includes('-'))) {
        lvlDisplay = isCampProgram ? '1st' : '0';
      }

      const picHtml = st.photo_url
        ? `<img src="${escapeHtml(st.photo_url)}" referrerpolicy="no-referrer" alt="" style="width:auto; height:30px; aspect-ratio:3/4; border-radius:10px; object-fit:cover; object-position:50% 15%;" />`
        : `<div style="width:auto; height:30px; aspect-ratio:3/4; border-radius:10px; background:var(--admin-bg-card, #111111); color:var(--admin-text-muted, #94a3b8); display:inline-flex; align-items:center; justify-content:center; font-size: 12px; font-weight:var(--fw-strong);">${escapeHtml((st.name || '?').charAt(0))}</div>`;

      let allWeeksTotalPresent = 0;
      let allWeeksTotalRecorded = 0;
      let allWeeksTotalAbsent = 0;

      let weeklyCellsHtml = '';

      for (let w = 1; w <= maxWeeks; w++) {
        let weekSumPresent = 0;
        let weekSumRecorded = 0;
        let weekSumExpected = 0;

        classesForBatch.forEach(c => {
          const cfg = classConfigs.get(c.id);
          const startM = (w - 1) * cfg.weekDays + 1;
          const endM = Math.min(cfg.totalMeetings, w * cfg.weekDays);
          weekSumExpected += Math.max(0, endM - startM + 1);

          let classPresent = 0;
          let classRecorded = 0;
          let classAbsent = 0;

          for (let m = startM; m <= endM; m++) {
            const explicitRaw = attMap.get(`${st.id}::${c.id}::${m}`);
            const explicitStatus = normalizeAttendanceUiStatus(explicitRaw);
            const isDefaultPresent = !explicitStatus && Boolean(recordedClassMeetingSteps.get(`${c.id}::${m}`)?.has(getWeeklyStepRank(st)));
            const status = explicitStatus || (isDefaultPresent ? 'PRESENT' : '');
            if (status) {
              classRecorded++;
              if (status === 'PRESENT' || status.startsWith('PRESENT')) classPresent++;
              else if (status === 'ABSENT' || status === 'ALPHA') classAbsent++;
            }
          }

          weekSumPresent += classPresent;
          weekSumRecorded += classRecorded;

          allWeeksTotalPresent += classPresent;
          allWeeksTotalRecorded += classRecorded;
          allWeeksTotalAbsent += classAbsent;

          let cellDisplay = '—';
          let cellStyle = 'color:#64748b; font-size:12px;';
          if (classRecorded > 0) {
            cellDisplay = `${classPresent}`;
            let color = 'var(--grade-e)';
            if (classPresent === cfg.weekDays) color = 'var(--grade-a, #22c55e)';
            else if (classPresent >= cfg.weekDays - 1) color = 'var(--grade-b)';
            else if (classPresent >= 1) color = 'var(--grade-c, #facc15)';
            cellStyle = `font-weight:var(--fw-strong); color:${color}; font-size:12px; font-variant-numeric:tabular-nums;`;
          }

          weeklyCellsHtml += `
            <td style="text-align:center; padding:2px;" title="${escapeHtml(c.name)} Week ${w}: ${classRecorded > 0 ? `${classPresent}/${cfg.weekDays} Present` : 'No sessions recorded yet'}">
              <span style="${cellStyle}">${cellDisplay}</span>
            </td>
          `;
        });

        // Weekly Accumulation Cell
        let weekAccDisplay = '—';
        if (weekSumRecorded > 0) {
          weekAccDisplay = `${weekSumPresent}`;
        }
        const isStepEnd = (w % 4 === 0);
        weeklyCellsHtml += `
          <td class="col-week-end col-cell-total super-hdr-divider" style="padding:2px; text-align:center;" title="Week ${w} Total Accumulation: ${weekSumRecorded > 0 ? `${weekSumPresent}/${weekSumExpected} Meetings` : 'Unrecorded'}">
            <span>${weekAccDisplay}</span>
          </td>
        `;
      }

      grandPresent += allWeeksTotalPresent;
      grandAbsent += allWeeksTotalAbsent;
      grandRecorded += allWeeksTotalRecorded;

      // Overall Recap Calculation
      const ratePct = allWeeksTotalRecorded > 0 ? Math.round((allWeeksTotalPresent / allWeeksTotalRecorded) * 100) : 0;
      const rateColor = allWeeksTotalRecorded === 0 ? 'var(--clr-text-3)' : getGradeColorByScore(ratePct);
      const lvlClr = /^1/i.test(lvlDisplay) ? 'var(--grade-e)' : /^2/i.test(lvlDisplay) ? 'var(--grade-c)' : /^3/i.test(lvlDisplay) ? 'var(--grade-a)' : 'var(--bev-purple, #6b21a8)';

      rowsHtml += `
        <tr data-student-id="${st.id}">
          <td class="att-col-lvl col-sticky" style="position:static !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; text-align:center; font-weight:400; color:${lvlClr} !important; font-size:12px;">${escapeHtml(lvlDisplay)}</td>
          <td class="att-col-btc col-sticky" style="position:static !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; text-align:center; color:var(--clr-text-1, #141414); font-weight:var(--fw-strong); font-variant-numeric:tabular-nums; font-size:12px;" title="Batch ${escapeHtml(rawBatch)}">${escapeHtml(batchNumStr)}</td>
          <td class="att-col-nis col-sticky" style="position:static !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; text-align:center; color:${st.nis ? 'var(--clr-text-1)' : 'var(--clr-text-3)'}; font-weight:${st.nis ? 'var(--fw-strong)' : 'var(--fw-body)'}; font-variant-numeric:tabular-nums; font-size:12px; white-space:nowrap;" title="NIS: ${escapeHtml(st.nis || '—')}">${escapeHtml(st.nis || '—')}</td>
          <td class="att-col-name col-sticky super-hdr-divider col-name" style="position:static !important; left:auto !important; width:auto !important; min-width:0 !important; max-width:none !important; text-align:left; font-weight:var(--fw-strong); color:var(--admin-text-main, #f1f5f9); padding:0 8px !important; border-right:2px solid #525252 !important; font-size:12px;" title="${escapeHtml(st.displayName || st.name)}">
            ${renderSmartStudentName(st.displayName || st.name, { nickname: st.nickname || '', studentId: st.id })}
          </td>
          ${weeklyCellsHtml}
          <td style="text-align:center; font-size:12px;"><span class="sum-tot" style="font-weight:var(--fw-strong); color:var(--grade-a, #22c55e); font-variant-numeric:tabular-nums;">${allWeeksTotalRecorded > 0 ? allWeeksTotalPresent : '—'}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-abs" style="font-weight:var(--fw-strong); color:var(--grade-e); font-variant-numeric:tabular-nums;">${allWeeksTotalRecorded > 0 ? allWeeksTotalAbsent : '—'}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-rate" style="font-weight:var(--fw-strong); color:${rateColor}; font-variant-numeric:tabular-nums;">${allWeeksTotalRecorded > 0 ? ratePct + '%' : '—'}</span></td>
        </tr>
      `;
    });

    if (sortedStudents.length === 0) {
      const totalCols = 4 + (maxWeeks * (classesForBatch.length + 1)) + 3;
      rowsHtml = `
        <tr>
          <td colspan="${totalCols}" style="text-align:center; padding:30px; color:#64748b;">
            No active students in this batch.
          </td>
        </tr>
      `;
    }

    const grandRatePct = grandRecorded > 0 ? Math.round((grandPresent / grandRecorded) * 100) : 0;
    const grandRateColor = grandRecorded === 0 ? '#64748b' : getGradeColorByScore(grandRatePct);
    const tfootHtml = `
      <tfoot>
        <tr class="datagrid-summary-row" style="height:30px;">
          <td colspan="4" class="col-sticky super-hdr-divider" style="left:0; text-align:left; padding:0 10px; font-weight:var(--fw-strong); color:#cccccc;">TOTAL (${sortedStudents.length} Students)</td>
          <td colspan="${maxWeeks * colsPerWeek}" class="super-hdr-divider" style="text-align:center; color:var(--admin-text-muted, #94a3b8); font-size:12px;">${maxWeeks}-Week Attendance Matrix</td>
          <td style="text-align:center; font-weight:var(--fw-strong); color:var(--grade-a, #22c55e);">${grandRecorded > 0 ? grandPresent : '—'}</td>
          <td style="text-align:center; font-weight:var(--fw-strong); color:var(--grade-e);">${grandRecorded > 0 ? grandAbsent : '—'}</td>
          <td style="text-align:center; font-weight:var(--fw-strong); color:${grandRateColor};">${grandRecorded > 0 ? grandRatePct + '%' : '—'}</td>
        </tr>
      </tfoot>
    `;

    // Direct ceiling docking: The table wrap is the first element, no floating header bar or legend strips
    container.innerHTML = `
      <div class="attendance-grid-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; height:100%; overflow:hidden;">
        <!-- Table Viewport (Ceiling Docked with 10px perimeter gap) -->
        <div class="table-wrap attendance-grid-table-wrap" style="flex:1 1 0; min-height:0; height:100%; overflow-y:auto; overflow-x:hidden;">
          <table class="attendance-grid-table no-pic" id="batch-weekly-attendance-table" data-autofit-skip="1" style="table-layout:fixed; width:100% !important; max-width:100% !important; min-width:0;">
            ${colgroupHtml}
            <thead class="datagrid-thead has-super-headers">
              ${superHeadersHtml}
              ${weekHeadersHtml}
              ${subHeadersHtml}
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
            ${tfootHtml}
          </table>
        </div>
      </div>
    `;
    autoFitStudentNames(container);
    const batchAttTable = container.querySelector('#batch-weekly-attendance-table');
    if (batchAttTable && typeof window.bindDynamicRowMatrix === 'function') {
      window.bindDynamicRowMatrix(container, batchAttTable, { minRowH: 40, maxRowH: 200 });
    }

    // Dock Batch Info & Legend into Lower Sub Panel (Sole SSOT Domain for Legends & Triage)
    if (!skipInfobar && typeof window.setBottomInfobar === 'function') {
      const levelOrdinal = levelNumber === 1 ? '1st' : (levelNumber === 2 ? '2nd' : (levelNumber === 3 ? '3rd' : ''));
      const levelTitle = levelNumber > 0 ? `Level ${levelNumber} (${levelOrdinal}) ` : '';
      const attendanceSwitcherHtml = (levelNumber > 0 || /camp/i.test(batchName || '')) ? `
        <div class="attendance-page-switcher desk-level-switcher" style="margin-right:8px;">
          <span class="desk-level-label">ATTENDANCE:</span>
          <button type="button" class="desk-lvl-btn lvl-1 ${levelNumber === 1 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchAttendancePage==='function')window._switchAttendancePage(1);" title="1st Level Attendance">1st</button>
          <button type="button" class="desk-lvl-btn lvl-2 ${levelNumber === 2 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchAttendancePage==='function')window._switchAttendancePage(2);" title="2nd Level Attendance">2nd</button>
          <button type="button" class="desk-lvl-btn lvl-3 ${levelNumber === 3 ? 'active' : ''}" onclick="event.stopPropagation();if(typeof window._switchAttendancePage==='function')window._switchAttendancePage(3);" title="3rd Level Attendance">3rd</button>
        </div>
      ` : '';
      const leftHtml = `
        <div style="display:inline-flex; align-items:center; gap:10px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:var(--fw-strong);">
          ${attendanceSwitcherHtml}
          <span style="font-size:12px; font-weight:var(--fw-strong); color:var(--quad-c); text-transform:uppercase; letter-spacing:0.04em;">
            ${escapeHtml(batchName)} — ${levelTitle}Weekly Attendance Recap
          </span>
          <span style="font-size: 12px; background:rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.15); color:var(--primary-tactical); padding:2px 8px; border-radius:10px; font-weight:var(--fw-strong);">
            ${classesForBatch.length} Classes • ${maxWeeks} Weeks Matrix
          </span>
        </div>
      `;
      const rightHtml = `
        <div style="display:inline-flex; align-items:center; gap:10px; font-size: 12px; color:var(--admin-text-muted, #94a3b8);">
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-a, #22c55e); font-weight:var(--fw-strong);">●</span> Full</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-c, #facc15); font-weight:var(--fw-strong);">●</span> Partial</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-e); font-weight:var(--fw-strong);">●</span> Missed</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><strong style="color:var(--quad-c);">TOTAL</strong> = Weekly Accumulation</span>
        </div>
      `;
      window.setBottomInfobar(leftHtml, rightHtml, '');
    }

  } catch(err) {
    console.error('[renderBatchAttendance] error:', err);
    container.innerHTML = `<div style="padding:20px; color:var(--grade-e); font-size:12px;">Error: ${escapeHtml(err.message || String(err))}</div>`;
  }
}

function extractSpreadsheetIdFromUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const m = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(raw)) return raw;
  return '';
}

function normalizeAttKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/^(camp\s*(1st|2nd|3rd|1|2|3)?\s*[-:]?\s*)/i, '')
    .replace(/[^a-z0-9]/g, '');
}

export async function openAttendanceSheetsSyncModal(container, context, classesForBatch, students, options = {}) {
  const STORAGE_KEY = `topscore_attendance_sheet_url_${context?.batchId || 'default'}_${context?.levelNumber ?? 0}`;
  const savedUrl = options?.defaultSheetUrl || localStorage.getItem(STORAGE_KEY) || '';
  const existing = document.getElementById('att-sheets-sync-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'att-sheets-sync-modal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:12000;background:rgba(15,23,42,0.62);display:flex;align-items:center;justify-content:center;padding:20px;';
  modal.innerHTML = `
    <div role="dialog" aria-modal="true" aria-label="Sync Attendances" style="width:100%;max-width:520px;background:var(--admin-surface-card);border:none;border-radius:10px;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.35);color:var(--admin-text-main);">
      <div style="height:40px;padding:0 20px;background:var(--hdr-dark);color:#FFFFFF;display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;">
        <h3 style="margin:0;font-size:16px;font-weight:var(--fw-title);color:#FFFFFF;text-transform:uppercase;letter-spacing:0.04em;text-align:left;">SYNC ATTENDANCES</h3>
        ${getSvgIcon('calendar-check', 16)}
      </div>
      <div style="padding:10px;display:flex;flex-direction:column;gap:10px;">
        <p style="margin:0;font-size:12px;color:var(--admin-text-muted);line-height:1.5;">
          Paste the Google Sheets link containing <strong style="color:var(--admin-text-main);">JURNAL PEMBELAJARAN</strong> for <strong style="color:var(--quad-c);">${escapeHtml(context?.batchName || 'this batch')}</strong>.
          Unchecked (<strong style="color:var(--grade-a);">False</strong>) = Present, Checked (<strong style="color:var(--grade-e);">True</strong>) = Absent.
        </p>
        <input type="url" id="att-sync-url-input" value="${escapeHtml(savedUrl)}" placeholder="https://docs.google.com/spreadsheets/d/..." style="width:100%;height:40px;padding:0 10px;border-radius:10px;border:none;background:var(--admin-surface-subtle);color:var(--admin-text-main);font-size:12px;box-sizing:border-box;outline:none;box-shadow:inset 0 2px 4px rgba(15,23,42,0.08);" />
        <div id="att-sync-status" style="font-size:12px;color:var(--admin-text-muted);min-height:20px;"></div>
      </div>
      <div style="height:60px;padding:0 10px;background:var(--admin-surface-subtle);display:flex;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;">
        <button type="button" id="att-sync-cancel" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-e);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">CANCEL</button>
        <button type="button" id="att-sync-run" style="height:40px;line-height:40px;padding:0 20px;border-radius:10px;border:none;background:var(--grade-a);color:#FFFFFF;font-size:12px;font-weight:var(--fw-strong);cursor:pointer;">SYNC ATTENDANCES</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
  const closeModal = () => {
    document.removeEventListener('keydown', onKey);
    modal.remove();
  };
  document.addEventListener('keydown', onKey);
  modal.querySelector('#att-sync-cancel').onclick = closeModal;
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };

  modal.querySelector('#att-sync-run').onclick = async () => {
    const urlVal = modal.querySelector('#att-sync-url-input').value.trim();
    const spreadsheetId = extractSpreadsheetIdFromUrl(urlVal);
    const statusEl = modal.querySelector('#att-sync-status');
    const runBtn = modal.querySelector('#att-sync-run');
    if (!spreadsheetId) {
      statusEl.innerHTML = `<span style="color:var(--grade-e);">Invalid Google Sheets URL or Spreadsheet ID.</span>`;
      return;
    }
    localStorage.setItem(STORAGE_KEY, urlVal);
    runBtn.disabled = true;
    runBtn.textContent = 'Syncing...';
    statusEl.innerHTML = `<span style="color:var(--quad-c);">Fetching attendance rows from Google Sheets...</span>`;

    try {
      const { syncToSheets } = await import('../sheets-sync.js?v=20261231_v734');
      const res = await syncToSheets('getAttendance', {
        spreadsheetId,
        batch: context?.batchName || '',
        levelNumber: context?.levelNumber || 0
      }, { timeoutMs: 20000 });

      if (!res || res.ok === false || !Array.isArray(res.rows)) {
        throw new Error(res?.error || 'Google Apps Script returned no attendance rows. Ensure getAttendance is deployed in GAS.');
      }

      const sb = await getSupabase();
      const classByNorm = new Map();
      (classesForBatch || []).forEach(c => {
        classByNorm.set(normalizeAttKey(c.name), c);
        if (c.code) classByNorm.set(normalizeAttKey(c.code), c);
      });

      const stuById = new Map();
      const stuByNis = new Map();
      const stuByName = new Map();
      (students || []).forEach(s => {
        if (s.id) stuById.set(String(s.id).trim(), s);
        if (s.nis) stuByNis.set(String(s.nis).trim(), s);
        const cName = cleanStudentName(s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cName) stuByName.set(cName, s);
      });

      // Group matched records by (class_id, session_number)
      const grouped = new Map();
      let skippedCount = 0;
      for (const r of res.rows) {
        const cls = classByNorm.get(normalizeAttKey(r.className || r.materi));
        const stu = (r.student_id && stuById.get(String(r.student_id).trim()))
          || (r.nis && stuByNis.get(String(r.nis).trim()))
          || stuByName.get(cleanStudentName(r.name || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
        const mNum = parseInt(r.meetingNumber, 10);
        if (!cls || !stu || !mNum || mNum < 1) {
          skippedCount++;
          continue;
        }
        const key = `${cls.id}::${mNum}`;
        if (!grouped.has(key)) grouped.set(key, { classId: cls.id, meetingNumber: mNum, items: [] });
        const rawSt = String(r.status || 'PRESENT').trim().toUpperCase();
        const dbSt = (rawSt === 'ABSENT' || rawSt === 'ALPHA' || rawSt === 'A')
          ? 'ALPHA'
          : (rawSt === 'EXCUSED' || rawSt === 'E')
            ? 'EXCUSED'
            : (rawSt === 'SICK' || rawSt === 'S')
              ? 'SICK'
              : 'PRESENT_PROXIMITY';
        grouped.get(key).items.push({
          student_id: stu.id,
          status: dbSt
        });
      }

      if (grouped.size === 0) {
        statusEl.innerHTML = `<span style="color:var(--quad-b);">No matching class/student records found for this batch (${res.rows.length} rows scanned).</span>`;
        runBtn.disabled = false;
        runBtn.textContent = 'Pull & Sync Now';
        return;
      }

      // Fetch existing class_sessions for this batch
      const classIds = [...new Set([...grouped.values()].map(g => g.classId))];
      const { data: existingSess } = await sb
        .from('class_sessions')
        .select('id, class_id, session_number')
        .eq('batch_id', context.batchId)
        .in('class_id', classIds);

      const sessIdMap = new Map((existingSess || []).map(s => [`${s.class_id}::${s.session_number}`, s.id]));
      const missingSessions = [];
      for (const [k, g] of grouped.entries()) {
        if (!sessIdMap.has(k)) {
          missingSessions.push({
            class_id: g.classId,
            batch_id: context.batchId,
            session_number: g.meetingNumber,
            session_type: 'REGULAR',
            status: 'CLOSED',
            closed_at: new Date().toISOString()
          });
        }
      }
      if (missingSessions.length > 0) {
        const { data: createdSess, error: insErr } = await sb
          .from('class_sessions')
          .insert(missingSessions)
          .select('id, class_id, session_number');
        if (insErr) throw insErr;
        (createdSess || []).forEach(s => sessIdMap.set(`${s.class_id}::${s.session_number}`, s.id));
      }

      // Upsert session_attendance in chunks
      const upsertRows = [];
      for (const [k, g] of grouped.entries()) {
        const sid = sessIdMap.get(k);
        if (!sid) continue;
        for (const it of g.items) {
          upsertRows.push({
            session_id: sid,
            student_id: it.student_id,
            status: it.status,
            checked_in_at: it.status === 'PRESENT_PROXIMITY' ? new Date().toISOString() : null
          });
        }
      }

      for (let i = 0; i < upsertRows.length; i += 200) {
        const chunk = upsertRows.slice(i, i + 200);
        const { error: upErr } = await sb
          .from('session_attendance')
          .upsert(chunk, { onConflict: 'session_id,student_id' });
        if (upErr) throw upErr;
      }

      notifySsotSync('attendance', { batch_id: context.batchId, source: 'sheets-sync' });
      showToast(`Synced ${upsertRows.length} attendance records from Google Sheets${skippedCount ? ` (${skippedCount} skipped)` : ''}.`, 'success');
      closeModal();
      if (typeof options?.onSynced === 'function') {
        await options.onSynced();
      } else if (typeof window._rerenderBatchAttendanceFast === 'function') {
        await window._rerenderBatchAttendanceFast();
      } else {
        await renderBatchAttendance(container, context);
      }
    } catch (err) {
      console.error('[openAttendanceSheetsSyncModal] error:', err);
      statusEl.innerHTML = `<span style="color:var(--grade-e);">${escapeHtml(err?.message || String(err))}</span>`;
      runBtn.disabled = false;
      runBtn.textContent = 'Pull & Sync Now';
    }
  };
}
