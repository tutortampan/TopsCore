/**
 * TopsCore LMS — Class & Batch Attendance Matrix (CEC)
 *
 * Rules:
 * - Vocabulary Class: 24 Meetings (Mon – Sat, 6 days/week), Divider after every 6 meetings.
 * - Non-Vocabulary Classes (Speaking, Storytelling, Grammar, Basic): 20 Meetings (Mon – Fri, 5 days/week), Divider after every 5 meetings.
 * - Header shows M1..M20/24 with auto-timestamp (date and time) when session exists.
 * - Sel allows manual quick toggle: PRESENT (P) -> EXCUSED (E) -> SICK (S) -> ABSENT (A) -> CLEAR.
 */

import { getSupabase } from '../supabase.js';
import { isVocabularyClass, getGradeColorByScore } from '../grading.js?v=20261202_v703';
import { showToast, escapeHtml } from '../app.js?v=20261106_v160';
import { renderSmartStudentName, cleanStudentName, getMinStudentNameColWidth, autoFitStudentNames, fetchBatchScheduleMap, getBatchScheduleConfig } from '../api.js?v=20261125_v688';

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
  const identityColSpan = 3;

  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:center; height:200px; color:var(--admin-text-muted, #94a3b8); font-size:12px;">
      Loading attendance matrix for ${escapeHtml(className || 'Class')} (${cfg.totalMeetings} meetings)...
    </div>
  `;

  try {
    const sb = await getSupabase();
    // 1. Fetch class sessions
    let sessQuery = sb
      .from('class_sessions')
      .select('id, class_id, batch_id, session_number, session_type, status, created_at, closed_at')
      .eq('class_id', classId);
    if (batchId) sessQuery = sessQuery.eq('batch_id', batchId);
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

    // 2. Fetch session attendance for existing sessions
    const sessionIds = (sessions || []).map(s => s.id);
    const attMap = new Map(); // key: `${student_id}::${session_number}`
    if (sessionIds.length > 0) {
      const { data: attList, error: attErr } = await sb
        .from('session_attendance')
        .select('id, session_id, student_id, status, created_at')
        .in('session_id', sessionIds);

      if (!attErr && attList) {
        const sessIdToNum = new Map((sessions || []).map(s => [s.id, Number(s.session_number)]));
        attList.forEach(a => {
          const sNum = sessIdToNum.get(a.session_id);
          if (sNum) {
            attMap.set(`${a.student_id}::${sNum}`, a);
          }
        });
      }
    }

    // 3. Build Two-Tier Sticky Header (Row 1: Super-Headers, Row 2: Sub-Headers)
    let superHeadersHtml = `
      <tr class="datagrid-super-header-row">
        <th colspan="${identityColSpan}" class="super-hdr super-hdr-identity super-hdr-students-data col-sticky-group-hdr">
          STUDENTS DATA
        </th>
    `;

    for (let w = 1; w <= cfg.weekCount; w++) {
      const startM = (w - 1) * cfg.weekDays + 1;
      const endM = Math.min(cfg.totalMeetings, w * cfg.weekDays);
      const colSpanW = Math.max(1, endM - startM + 1);
      const isCurWeek = cfg.currentWeek === w;
      superHeadersHtml += `
        <th colspan="${colSpanW}" class="super-hdr super-hdr-divider col-week-end" style="background:var(--admin-header-bg, #0f172a); color:#38bdf8;">
          WEEK ${w} (M${startM}–M${endM})${isCurWeek ? ' <span style="color:#95ff00;font-weight:800;">· NOW</span>' : ''}
        </th>
      `;
    }

    superHeadersHtml += `
        <th colspan="5" class="super-hdr super-hdr-overall" style="color:#ffffff !important; height:30px; text-align:center;">
          ATTENDANCE RECAP
        </th>
      </tr>
    `;

    let subHeadersHtml = `<tr>
      <th class="att-col-lvl col-sticky" title="${isCampClass ? 'Academic Step' : 'Academic Level'}">${isCampClass ? 'STEP' : 'LVL'}</th>
      <th class="att-col-btc col-sticky" title="Cohort Batch" style="color:#38bdf8;">BTC</th>
      <th class="att-col-name col-sticky super-hdr-divider" title="Student Full Name" style="text-align:center; color:#ffffff;">STUDENT NAME</th>
    `;
    for (let m = 1; m <= cfg.totalMeetings; m++) {
      const isWeekEnd = (m % cfg.weekDays === 0) || (m === cfg.totalMeetings);
      const isCurMeeting = cfg.currentMeeting === m;
      const sess = sessionByNum.get(m);
      let timeHtml = isCurMeeting
        ? `<span class="hdr-timestamp" id="hdr-time-m-${m}" style="color:#95ff00;font-weight:800;">NOW</span>`
        : `<span class="hdr-timestamp" id="hdr-time-m-${m}" style="opacity:0.35;">—</span>`;
      if (sess && sess.created_at) {
        const d = new Date(sess.created_at);
        const dtStr = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        const tmStr = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
        timeHtml = `<span class="hdr-timestamp" id="hdr-time-m-${m}" title="${sess.session_type || 'REGULAR'} Session">${dtStr} ${tmStr}</span>`;
      }
      subHeadersHtml += `
        <th class="col-meeting-th ${isWeekEnd ? 'col-week-end super-hdr-divider' : ''}" style="width:50px; min-width:50px;${isCurMeeting ? ' background:rgba(56,189,248,0.16); box-shadow:inset 0 -2px 0 #95ff00;' : ''}" data-session-num="${m}">
          <span class="hdr-meeting-num"${isCurMeeting ? ' style="color:#95ff00;"' : ''}>M${m}</span>
          ${timeHtml}
        </th>
      `;
    }

    subHeadersHtml += `
      <th style="width:36px; text-align:center; color:var(--grade-a, #00c000); background:var(--admin-header-bg, #1e293b);" title="Present">P</th>
      <th style="width:36px; text-align:center; color:var(--primary-tactical, #38bdf8); background:var(--admin-header-bg, #1e293b);" title="Excused">E</th>
      <th style="width:36px; text-align:center; color:var(--grade-c, #ffff00); background:var(--admin-header-bg, #1e293b);" title="Sick">S</th>
      <th style="width:36px; text-align:center; color:var(--grade-e, #ff0000); background:var(--admin-header-bg, #1e293b);" title="Absent">A</th>
      <th style="width:54px; text-align:center; color:#ffffff; background:var(--admin-header-bg, #1e293b);" title="Attendance Rate">RATE</th>
    </tr>`;

    // 4. Build Table Rows
    let rowsHtml = '';
    const sortedStudents = (activeBatchStudents || []).slice().sort((a, b) =>
      (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { numeric: true })
    );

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
        ? `<img src="${escapeHtml(st.photo_url)}" referrerpolicy="no-referrer" alt="" style="width:24px; height:20px; border-radius:50%; object-fit:cover;" />`
        : `<div style="width:24px; height:20px; border-radius:50%; background:var(--admin-bg-card, #0f172a); color:var(--admin-text-muted, #94a3b8); display:inline-flex; align-items:center; justify-content:center; font-size: 12px; font-weight:700;">${escapeHtml((st.name || '?').charAt(0))}</div>`;

      let presentCount = 0;
      let excusedCount = 0;
      let sickCount = 0;
      let absentCount = 0;

      let cellsHtml = '';
      for (let m = 1; m <= cfg.totalMeetings; m++) {
        const isWeekEnd = (m % cfg.weekDays === 0);
        const att = attMap.get(`${st.id}::${m}`);
        const status = att ? att.status : '';

        let badgeClass = 'badge-empty';
        let badgeChar = '—';
        if (status === 'PRESENT' || status.startsWith('PRESENT')) {
          badgeClass = 'badge-p';
          badgeChar = 'P';
          presentCount++;
        } else if (status === 'EXCUSED') {
          badgeClass = 'badge-e';
          badgeChar = 'E';
          excusedCount++;
        } else if (status === 'SICK') {
          badgeClass = 'badge-s';
          badgeChar = 'S';
          sickCount++;
        } else if (status === 'ABSENT' || status === 'ALPHA') {
          badgeClass = 'badge-a';
          badgeChar = 'A';
          absentCount++;
        }

        cellsHtml += `
          <td class="${isWeekEnd ? 'col-week-end super-hdr-divider' : ''}" style="text-align:center; padding:2px;">
            <span class="att-cell-badge ${badgeClass}"
                  data-student-id="${st.id}"
                  data-student-name="${escapeHtml(st.displayName || st.name)}"
                  data-batch-id="${st.batch_id || ''}"
                  data-session-num="${m}"
                  data-status="${status}"
                  title="Click to change: M${m} - ${status || 'Unrecorded'}">
              ${badgeChar}
            </span>
          </td>
        `;
      }

      const totalRecorded = presentCount + excusedCount + sickCount + absentCount;
      const ratePct = totalRecorded > 0 ? Math.round((presentCount / totalRecorded) * 100) : 0;
      const rateColor = totalRecorded === 0 ? '#64748b' : getGradeColorByScore(ratePct);

      rowsHtml += `
        <tr data-student-id="${st.id}">
          <td class="att-col-lvl col-sticky" style="text-align:center; font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(lvlDisplay)}</td>
          <td class="att-col-btc col-sticky" style="text-align:center; color:#38bdf8; font-variant-numeric:tabular-nums; font-size:12px;" title="Batch ${escapeHtml(rawBatch)}">${escapeHtml(batchNumStr)}</td>
          <td class="att-col-name col-sticky super-hdr-divider" style="font-weight:600; color:var(--admin-text-main, #f1f5f9); padding-left:10px; font-size:12px;" title="${escapeHtml(st.displayName || st.name)}">
            ${renderSmartStudentName(st.displayName || st.name, { nickname: st.nickname || '', studentId: st.id })}
          </td>
          ${cellsHtml}
          <td style="text-align:center; font-size:12px;"><span class="sum-p" style="font-weight:700; color:var(--grade-a, #00c000); font-variant-numeric:tabular-nums;">${presentCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-e" style="font-weight:700; color:var(--primary-tactical, #38bdf8); font-variant-numeric:tabular-nums;">${excusedCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-s" style="font-weight:700; color:var(--grade-c, #ffff00); font-variant-numeric:tabular-nums;">${sickCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-a" style="font-weight:700; color:var(--grade-e, #ff0000); font-variant-numeric:tabular-nums;">${absentCount}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-rate" style="font-weight:800; color:${rateColor}; font-variant-numeric:tabular-nums;">${totalRecorded > 0 ? ratePct + '%' : '—'}</span></td>
        </tr>
      `;
    });

    if (sortedStudents.length === 0) {
      rowsHtml = `
        <tr>
          <td colspan="${identityColSpan + cfg.totalMeetings + 5}" style="text-align:center; padding:30px; color:#64748b;">
            No active students enrolled in this class.
          </td>
        </tr>
      `;
    }

    container.innerHTML = `
      <div class="attendance-grid-container" style="flex:1 1 0; min-height:0; height:100%; display:flex; flex-direction:column;">
        <!-- Table Viewport (Strict Top Element Invariant & Direct Ceiling Docking SSOT) -->
        <div class="table-wrap attendance-grid-table-wrap" style="flex:1 1 0; min-height:0; height:100%; overflow:auto; background:var(--admin-bg-card, #0f172a);">
          <table class="attendance-grid-table no-pic" id="class-meetings-attendance-table">
            <thead class="datagrid-thead has-super-headers">
              ${superHeadersHtml}
              ${subHeadersHtml}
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
        <div style="display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:600;">
          <span style="font-size:12px; font-weight:800; color:#38bdf8; text-transform:uppercase; letter-spacing:0.04em;">
            ${escapeHtml(className)} Attendance
          </span>
          <span style="font-size: 12px; background:rgba(56,189,248,0.15); color:var(--primary-tactical, #38bdf8); padding:2px 8px; border-radius:12px; font-weight:700;">
            ${cfg.scheduleDaysText}
          </span>
          <span style="font-size: 12px; color:var(--admin-text-muted, #94a3b8);">
            ${cfg.totalMeetings} Meetings Total (Dividers Every ${cfg.weekDays})
          </span>
        </div>
      `;
      const rightHtml = `
        <div style="display:inline-flex; align-items:center; gap:10px; font-size: 12px; color:var(--admin-text-muted, #94a3b8);">
          <span style="display:inline-flex; align-items:center; gap:4px;"><span class="att-cell-badge badge-p" style="width:18px;height:20px;font-size: 12px;">P</span> Present</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span class="att-cell-badge badge-e" style="width:18px;height:20px;font-size: 12px;">E</span> Excused</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span class="att-cell-badge badge-s" style="width:18px;height:20px;font-size: 12px;">S</span> Sick</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span class="att-cell-badge badge-a" style="width:18px;height:20px;font-size: 12px;">A</span> Absent</span>
        </div>
      `;
      window.setBottomInfobar(leftHtml, rightHtml);
    }

    // 5. Wire Interactive Sel Click for Manual Attendance
    const tableEl = container.querySelector('#class-meetings-attendance-table');
    if (tableEl) {
      tableEl.addEventListener('click', async (e) => {
        const badge = e.target.closest('.att-cell-badge');
        if (!badge) return;

        const studentId = badge.dataset.studentId;
        const studentName = badge.dataset.studentName || 'Student';
        const batchId = badge.dataset.batchId;
        const sessionNum = parseInt(badge.dataset.sessionNum, 10);
        const currentStatus = badge.dataset.status || '';

        // Cycle: '' -> 'PRESENT' -> 'EXCUSED' -> 'SICK' -> 'ABSENT' -> ''
        let nextStatus = 'PRESENT';
        if (currentStatus === 'PRESENT') nextStatus = 'EXCUSED';
        else if (currentStatus === 'EXCUSED') nextStatus = 'SICK';
        else if (currentStatus === 'SICK') nextStatus = 'ABSENT';
        else if (currentStatus === 'ABSENT') nextStatus = '';

        // Optimistic UI Update
        badge.dataset.status = nextStatus;
        badge.className = 'att-cell-badge ' + (
          nextStatus === 'PRESENT' ? 'badge-p' :
          nextStatus === 'EXCUSED' ? 'badge-e' :
          nextStatus === 'SICK' ? 'badge-s' :
          nextStatus === 'ABSENT' ? 'badge-a' : 'badge-empty'
        );
        badge.textContent = nextStatus ? nextStatus.charAt(0) : '—';
        badge.title = `Click to change: M${sessionNum} - ${nextStatus || 'Unrecorded'}`;

        // Recalculate row summary
        const row = badge.closest('tr');
        if (row) {
          const allBadges = row.querySelectorAll('.att-cell-badge');
          let rp = 0, re = 0, rs = 0, ra = 0;
          allBadges.forEach(b => {
            const st = b.dataset.status;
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
        }

        // Persist to Supabase Database
        try {
          // Check or create session in class_sessions
          let targetSession = sessionByNum.get(sessionNum);
          if (!targetSession) {
            const { data: newSess, error: newSessErr } = await sb
              .from('class_sessions')
              .insert({
                class_id: classId,
                batch_id: batchId || null,
                session_number: sessionNum,
                session_type: 'REGULAR',
                is_active: false
              })
              .select()
              .single();

            if (!newSessErr && newSess) {
              targetSession = newSess;
              sessionByNum.set(sessionNum, newSess);
              // Update header timestamp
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

          if (targetSession) {
            if (nextStatus) {
              await sb.from('session_attendance').upsert({
                session_id: targetSession.id,
                student_id: studentId,
                status: nextStatus,
                method: 'MANUAL'
              }, { onConflict: 'session_id,student_id' });
            } else {
              await sb.from('session_attendance').delete().match({
                session_id: targetSession.id,
                student_id: studentId
              });
            }
            import('../sheets-sync.js').then(({ syncToSheets }) => {
              const cName = currentClass?.name || className || '';
              const instCode = String(currentClass?.institutions?.code || currentClass?.institution_code || (/^(Sheraton|Evnikom|Tamata)/i.test(cName) ? 'TOP' : 'CEC')).toUpperCase().includes('TOP') ? 'TOP' : 'CEC';
              const bObj = (batchId && batchMap?.[batchId]) || (allBatches || []).find(b => b.id === batchId);
              syncToSheets('upsertAttendance', {
                institution: instCode,
                program: currentClass?.programs?.name || (instCode === 'CEC' ? 'Camp' : ''),
                batch: bObj?.name || currentClass?.batches?.name || '',
                className: cName,
                meetingNumber: sessionNum,
                rows: [{
                  student_id: studentId,
                  name: studentName || '',
                  status: nextStatus || 'ABSENT'
                }]
              });
            }).catch(() => {});
          }
          showToast(`M${sessionNum}: ${studentName} -> ${nextStatus || 'CLEAR'}`, 'success');
        } catch(err) {
          console.error('[renderClassMeetingsAttendance] save error:', err);
          showToast('Failed to save attendance change', 'error');
        }
      });
    }

  } catch(err) {
    console.error('[renderClassMeetingsAttendance] fatal error:', err);
    container.innerHTML = `
      <div style="padding:20px; color:var(--grade-e, #ff0000); font-size:12px;">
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
  else if (/story|stt/i.test(code + ' ' + name)) mod = 'STORY';
  else if (/grammar|grm|gram/i.test(code + ' ' + name)) mod = 'GRAM';
  else if (/speak|spk/i.test(code + ' ' + name)) mod = 'SPEAK';

  if (mod) return mod;

  if (code) {
    const parts = code.split('-');
    if (parts.length >= 2 && !/TASK|EXAM/i.test(parts[1])) return parts[1];
    if (parts.length >= 3 && /VCB|SPK|STT|BSC|GRM/i.test(parts[1])) return parts[1];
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

    // Map by: `${student_id}::${class_id}::${session_number}` -> status
    const attMap = new Map();
    attList.forEach(a => {
      const s = sessMap.get(a.session_id);
      if (s && s.session_number) {
        attMap.set(`${a.student_id}::${s.class_id}::${Number(s.session_number)}`, a.status);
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
    const stepColor = isCampProgram
      ? (activeStepNum === 1 ? '#22c55e' : activeStepNum === 2 ? '#ff8c00' : '#a855f7')
      : '#38bdf8';
    const weekOffset = isCampProgram ? (activeStepNum - 1) * 4 : 0;
    const stepOrd = activeStepNum === 1 ? '1ST' : activeStepNum === 2 ? '2ND' : '3RD';

    // Sort students first so we can compute Priority Student Name Column width
    const sortedStudents = (students || []).slice().sort((a, b) =>
      (a.displayName || a.name || '').localeCompare(b.displayName || b.name || '', undefined, { numeric: true })
    );

    const availW = Math.max(920, (container.clientWidth || 1200) - 4);
    const lvlW = 44;
    const btcW = 44;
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
    const baseOtherW = lvlW + btcW + (totalClassCols * classColW) + (totalWeekTotCols * weekTotW) + recapTotW + recapAbsW + recapRateW;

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
      const shrunkOtherW = lvlW + btcW + (totalClassCols * classColW) + (totalWeekTotCols * weekTotW) + recapTotW + recapAbsW + recapRateW;
      nameW = Math.max(minNameFloor, availW - shrunkOtherW);
    }

    const totalTableW = Math.max(availW, lvlW + btcW + nameW + (totalClassCols * classColW) + (totalWeekTotCols * weekTotW) + recapTotW + recapAbsW + recapRateW);

    const colgroupHtml = `
      <colgroup>
        <col style="width:${lvlW}px;">
        <col style="width:${btcW}px;">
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
        <th colspan="3" class="super-hdr super-hdr-identity super-hdr-students-data super-hdr-divider col-sticky-group-hdr" style="height:30px; left:0; background:var(--admin-header-bg, #0b1120) !important; color:#ff2d87 !important; border-right:2px solid rgba(255,255,255,0.22) !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          STUDENTS DATA
        </th>
        <th colspan="${maxWeeks * colsPerWeek}" class="super-hdr super-hdr-divider" style="height:30px; background:var(--admin-header-bg, #0b1120) !important; color:${stepColor} !important; text-align:center; border-right:2px solid rgba(255,255,255,0.32) !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          ${stepSuperLabel}
        </th>
        <th colspan="3" class="super-hdr super-hdr-overall" style="background:var(--admin-header-bg, #0b1120) !important; color:#ffffff !important; height:30px; text-align:center; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          ATTENDANCE RECAP
        </th>
      </tr>
    `;

    let weekHeadersHtml = `<tr class="datagrid-sub-header-row" style="height:30px;">
      <th rowspan="2" class="att-col-lvl col-sticky" style="left:0; background:var(--admin-header-bg, #0f172a) !important; color:#ff2d87 !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="${isCampProgram ? 'Academic Step' : 'Academic Level'}">${isCampProgram ? 'STEP' : 'LVL'}</th>
      <th rowspan="2" class="att-col-btc col-sticky" style="left:${lvlW}px; background:var(--admin-header-bg, #0f172a) !important; color:#ff2d87 !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Cohort Batch">BTC</th>
      <th rowspan="2" class="att-col-name col-sticky super-hdr-divider col-name" style="left:${lvlW + btcW}px; background:var(--admin-header-bg, #0f172a) !important; text-align:left; color:#ff2d87 !important; border-right:2px solid rgba(255,255,255,0.22) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Student Full Name">STUDENT NAME</th>
    `;

    for (let w = 1; w <= maxWeeks; w++) {
      const dispWeek = weekOffset + w;
      const isCurWeek = batchSchedCfg.currentWeek === w || batchSchedCfg.currentWeek === dispWeek;
      const curDayTag = (isCurWeek && batchSchedCfg.currentMeeting)
        ? ` <span style="color:#95ff00;font-weight:800;">· D${batchSchedCfg.currentMeeting}</span>`
        : '';
      const isBlockEnd = (w === maxWeeks);
      weekHeadersHtml += `
        <th colspan="${colsPerWeek}" class="super-hdr-divider col-week-end" style="height:30px; background:var(--admin-header-bg, #0f172a) !important; color:${stepColor} !important; text-align:center; border-right:2px solid ${isBlockEnd ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)'} !important; border-bottom:1px solid rgba(255,255,255,0.14) !important;">
          WEEK ${dispWeek}${curDayTag}
        </th>
      `;
    }

    weekHeadersHtml += `
      <th rowspan="2" style="padding:0 4px; text-align:center; color:var(--grade-a, #00c000) !important; background:var(--admin-header-bg, #0f172a) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Total Attended Across All Classes">TOT</th>
      <th rowspan="2" style="padding:0 4px; text-align:center; color:var(--grade-e, #ff0000) !important; background:var(--admin-header-bg, #0f172a) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Total Absent Across All Classes">ABS</th>
      <th rowspan="2" style="padding:0 4px; text-align:center; color:#ffffff !important; background:var(--admin-header-bg, #0f172a) !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Cumulative Attendance Rate %">RATE</th>
    </tr>`;

    let subHeadersHtml = `<tr class="datagrid-sub-sub-header-row" style="height:30px;">`;
    for (let w = 1; w <= maxWeeks; w++) {
      const dispWeek = weekOffset + w;
      const isBlockEnd = (w === maxWeeks);
      classesForBatch.forEach(c => {
        const shortName = formatClassShortHeader(c, levelNumber);
        subHeadersHtml += `
          <th style="padding:0 2px; text-align:center; background:var(--admin-header-bg, #0f172a) !important; color:${stepColor} !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="${escapeHtml(c.name)} (Week ${dispWeek})">
            ${escapeHtml(shortName)}
          </th>
        `;
      });
      subHeadersHtml += `
        <th class="col-week-end col-subhdr-total super-hdr-divider" style="padding:0 2px; text-align:center; background:var(--admin-header-bg, #0f172a) !important; color:${stepColor} !important; border-right:2px solid ${isBlockEnd ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)'} !important; border-bottom:1.5px solid rgba(255,255,255,0.18) !important;" title="Week ${dispWeek} Total Accumulation">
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
        ? `<img src="${escapeHtml(st.photo_url)}" referrerpolicy="no-referrer" alt="" style="width:24px; height:20px; border-radius:50%; object-fit:cover;" />`
        : `<div style="width:24px; height:20px; border-radius:50%; background:var(--admin-bg-card, #0f172a); color:var(--admin-text-muted, #94a3b8); display:inline-flex; align-items:center; justify-content:center; font-size: 12px; font-weight:700;">${escapeHtml((st.name || '?').charAt(0))}</div>`;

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
            const status = attMap.get(`${st.id}::${c.id}::${m}`);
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
            let color = 'var(--grade-e, #ff0000)';
            if (classPresent === cfg.weekDays) color = 'var(--grade-a, #00c000)';
            else if (classPresent >= cfg.weekDays - 1) color = 'var(--grade-b, #95ff00)';
            else if (classPresent >= 1) color = 'var(--grade-c, #ffff00)';
            cellStyle = `font-weight:700; color:${color}; font-size:12px; font-variant-numeric:tabular-nums;`;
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
          <td class="col-week-end col-cell-total super-hdr-divider" style="padding:2px; text-align:center; ${isStepEnd ? 'border-right:2px solid rgba(255,255,255,0.32) !important;' : ''}" title="Week ${w} Total Accumulation: ${weekSumRecorded > 0 ? `${weekSumPresent}/${weekSumExpected} Meetings` : 'Unrecorded'}">
            <span>${weekAccDisplay}</span>
          </td>
        `;
      }

      grandPresent += allWeeksTotalPresent;
      grandAbsent += allWeeksTotalAbsent;
      grandRecorded += allWeeksTotalRecorded;

      // Overall Recap Calculation
      const ratePct = allWeeksTotalRecorded > 0 ? Math.round((allWeeksTotalPresent / allWeeksTotalRecorded) * 100) : 0;
      const rateColor = allWeeksTotalRecorded === 0 ? '#64748b' : getGradeColorByScore(ratePct);

      rowsHtml += `
        <tr data-student-id="${st.id}" style="height:30px;">
          <td class="att-col-lvl col-sticky" style="left:0; text-align:center; font-weight:700; color:var(--admin-text-main, #f8fafc); font-size:12px;">${escapeHtml(lvlDisplay)}</td>
          <td class="att-col-btc col-sticky" style="left:${lvlW}px; text-align:center; color:#38bdf8; font-variant-numeric:tabular-nums; font-size:12px;" title="Batch ${escapeHtml(rawBatch)}">${escapeHtml(batchNumStr)}</td>
          <td class="att-col-name col-sticky super-hdr-divider col-name" style="left:${lvlW + btcW}px; text-align:left; font-weight:600; color:var(--admin-text-main, #f1f5f9); padding:0 10px; font-size:12px; border-right:2px solid rgba(255,255,255,0.22) !important;" title="${escapeHtml(st.displayName || st.name)}">
            ${renderSmartStudentName(st.displayName || st.name, { nickname: st.nickname || '', studentId: st.id })}
          </td>
          ${weeklyCellsHtml}
          <td style="text-align:center; font-size:12px;"><span class="sum-tot" style="font-weight:700; color:var(--grade-a, #00c000); font-variant-numeric:tabular-nums;">${allWeeksTotalRecorded > 0 ? allWeeksTotalPresent : '—'}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-abs" style="font-weight:700; color:var(--grade-e, #ff0000); font-variant-numeric:tabular-nums;">${allWeeksTotalRecorded > 0 ? allWeeksTotalAbsent : '—'}</span></td>
          <td style="text-align:center; font-size:12px;"><span class="sum-rate" style="font-weight:800; color:${rateColor}; font-variant-numeric:tabular-nums;">${allWeeksTotalRecorded > 0 ? ratePct + '%' : '—'}</span></td>
        </tr>
      `;
    });

    if (sortedStudents.length === 0) {
      const totalCols = 3 + (maxWeeks * (classesForBatch.length + 1)) + 3;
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
          <td colspan="3" class="col-sticky super-hdr-divider" style="left:0; text-align:left; padding:0 10px; font-weight:800; color:#ffffff; border-right:2px solid rgba(255,255,255,0.22) !important;">TOTAL (${sortedStudents.length} Students)</td>
          <td colspan="${maxWeeks * colsPerWeek}" class="super-hdr-divider" style="text-align:center; color:var(--admin-text-muted, #94a3b8); font-size:12px; border-right:2px solid rgba(255,255,255,0.22) !important;">${maxWeeks}-Week Attendance Matrix</td>
          <td style="text-align:center; font-weight:800; color:var(--grade-a, #00c000);">${grandRecorded > 0 ? grandPresent : '—'}</td>
          <td style="text-align:center; font-weight:800; color:var(--grade-e, #ff0000);">${grandRecorded > 0 ? grandAbsent : '—'}</td>
          <td style="text-align:center; font-weight:800; color:${grandRateColor};">${grandRecorded > 0 ? grandRatePct + '%' : '—'}</td>
        </tr>
      </tfoot>
    `;

    // Direct ceiling docking: The table wrap is the first element, no floating header bar or legend strips
    container.innerHTML = `
      <div class="attendance-grid-container" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; height:100%; overflow:hidden;">
        <!-- Table Viewport (Ceiling Docked with 10px perimeter gap) -->
        <div class="table-wrap attendance-grid-table-wrap" style="flex:1 1 0; min-height:0; height:100%; overflow-y:auto; overflow-x:${totalTableW > availW ? 'auto' : 'hidden'};">
          <table class="attendance-grid-table no-pic" id="batch-weekly-attendance-table" data-autofit-skip="1" style="width:${totalTableW > availW ? totalTableW + 'px' : '100%'} !important; max-width:none !important; min-width:0;">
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
        <div style="display:inline-flex; align-items:center; gap:10px; font-size:12px; color:var(--admin-text-muted, #94a3b8); font-weight:600;">
          ${attendanceSwitcherHtml}
          <span style="font-size:12px; font-weight:800; color:#38bdf8; text-transform:uppercase; letter-spacing:0.04em;">
            ${escapeHtml(batchName)} — ${levelTitle}Weekly Attendance Recap
          </span>
          <span style="font-size: 12px; background:rgba(56,189,248,0.15); color:var(--primary-tactical, #38bdf8); padding:2px 8px; border-radius:12px; font-weight:700;">
            ${classesForBatch.length} Classes • ${maxWeeks} Weeks Matrix
          </span>
        </div>
      `;
      const rightHtml = `
        <div style="display:inline-flex; align-items:center; gap:10px; font-size: 12px; color:var(--admin-text-muted, #94a3b8);">
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-a, #00c000); font-weight:700;">●</span> Full</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-c, #ffff00); font-weight:700;">●</span> Partial</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><span style="color:var(--grade-e, #ff0000); font-weight:700;">●</span> Missed</span>
          <span style="display:inline-flex; align-items:center; gap:4px;"><strong style="color:#38bdf8;">TOTAL</strong> = Weekly Accumulation</span>
        </div>
      `;
      window.setBottomInfobar(leftHtml, rightHtml, '');
    }

  } catch(err) {
    console.error('[renderBatchAttendance] error:', err);
    container.innerHTML = `<div style="padding:20px; color:var(--grade-e, #ff0000); font-size:12px;">Error: ${escapeHtml(err.message || String(err))}</div>`;
  }
}
