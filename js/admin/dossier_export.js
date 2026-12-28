// js/admin/dossier_export.js
// Modern Certified Academic Dossier & Transcript Export Engine (A4 Print / PDF)

import { escapeHtml } from '../app.js';
import { getGradeColorByScore } from '../grading.js';
import { getSvgIcon } from '../svg-icons.js?v=20261114_01';

export function exportStudentDossier(studentData, educationList = [], skillsList = [], testList = []) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    if (typeof window !== 'undefined' && window.showToast) window.showToast('Please allow popups to print/export the Student Dossier.', 'warning');
    return;
  }

  const rawInst = String(studentData.institution_code || studentData.instCode || studentData.institution_name || studentData.instName || '').trim();
  const isTop = /\btop\b/i.test(rawInst) && !/\bcec\b|cake/i.test(rawInst);
  const instCode = isTop ? 'TOP' : 'CEC';
  const instFullName = isTop ? 'Top English Class' : 'Cake English Course';
  const docRef = `${instCode}-DOS-${String(studentData.id || '').substring(0, 8).toUpperCase()}-${new Date().getFullYear()}`;
  const generationDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  const eduHtml = educationList && educationList.length > 0
    ? educationList.map(e => `<div style="margin-bottom:6px;"><strong>[${escapeHtml(e.period || '')}]</strong> ${escapeHtml(e.institution || '')} &mdash; <span style="color:#64748b;">${escapeHtml(e.details || '')}</span></div>`).join('')
    : '<div style="color:var(--admin-text-muted, #94a3b8); font-style:italic;">No formal education history recorded.</div>';

  const skillHtml = skillsList && skillsList.length > 0
    ? skillsList.map(s => `<span style="display:inline-block; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:10px; padding:3px 8px; font-size: 12px; font-weight:var(--fw-strong); margin:2px 4px 2px 0; color:#334155;">${escapeHtml(s)}</span>`).join('')
    : '<div style="color:var(--admin-text-muted, #94a3b8); font-style:italic;">No skill competencies recorded.</div>';

  const testRowsHtml = testList && testList.length > 0
    ? testList.map((a) => {
        const scoreColor = typeof getGradeColorByScore === 'function' ? getGradeColorByScore(a.score ?? 0) : '#0f172a';
        return `
          <tr>
            <td style="font-weight:var(--fw-strong); color:#0f172a;">${escapeHtml(a.title || 'Test')}</td>
            <td style="text-align:center;"><span style="font-size: 12px; font-weight:var(--fw-strong); color:#475569;">${escapeHtml(a.type || 'Exam')}</span></td>
            <td style="text-align:center; color:#64748b; font-size: 12px;">${escapeHtml(a.date || '—')}</td>
            <td style="text-align:center; font-weight:var(--fw-strong); color:#0f172a;">${a.points != null ? `${Math.round(Number(a.points))} pts` : '—'}</td>
            <td style="text-align:center; font-weight:var(--fw-strong); color:${scoreColor};">${a.score != null ? `${a.score}%` : '—'}</td>
            <td style="text-align:center; font-weight:var(--fw-strong); color:${scoreColor};">${escapeHtml(a.grade || '—')}</td>
          </tr>
        `;
      }).join('')
    : '<tr><td colspan="6" style="text-align:center; padding:20px; color:var(--admin-text-muted, #94a3b8);">No official test history recorded.</td></tr>';

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Official Student Dossier — ${escapeHtml(studentData.name || 'Student')}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 portrait; margin: 8mm 10mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', sans-serif;
      font-size: 12px;
      line-height: 1.45;
      color: #0f172a;
      background: #cccccc;
      padding: 0;
      margin: 0;
    }
    .sheet {
      width: 100%;
      max-width: 100%;
      padding: 6mm 10mm;
      margin: 0 auto;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 10px;
    }
    .header-title {
      font-size: 16px;
      font-weight:var(--fw-strong);
      letter-spacing: 0.04em;
      color: #0f172a;
      text-transform: uppercase;
    }
    .header-sub {
      font-size: 12px;
      font-weight:var(--fw-strong);
      color: #334155;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-top: 2px;
    }
    .header-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 6px;
      font-size: 12px;
      color: #64748b;
      font-weight:var(--fw-strong);
      border-top: 1px solid #e2e8f0;
      padding-top: 5px;
    }
    .grid-identity {
      display: grid;
      grid-template-columns: 1fr 120px;
      gap: 20px;
      align-items: start;
      margin-bottom: 10px;
    }
    .id-table {
      width: 100%;
      font-size: 12px;
      line-height: 1.6;
      border-collapse: collapse;
    }
    .id-table td {
      padding: 2px 0;
      color: #0f172a;
    }
    .id-table td.label {
      width: 130px;
      color: #64748b;
      font-weight:var(--fw-strong);
    }
    .photo-box {
      width: 115px;
      height: 150px;
      border: 2px solid #cbd5e1;
      border-radius: 10px;
      overflow: hidden;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }
    .photo-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .summary-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 10px;
      margin-bottom: 10px;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      text-align: center;
    }
    .summary-item-label {
      font-size: 12px;
      font-weight:var(--fw-strong);
      color: #64748b;
      text-transform: uppercase;
    }
    .summary-item-val {
      font-size: 16px;
      font-weight:var(--fw-strong);
      color: #0f172a;
      line-height: 1.2;
    }
    .section-title {
      font-size: 12px;
      font-weight:var(--fw-strong);
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-left: 4px solid #0f172a;
      padding-left: 6px;
      margin: 10px 0 6px 0;
    }
    .dossier-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      margin-top: 6px;
      border: 1px solid #cbd5e1;
    }
    .dossier-table th {
      background: #f1f5f9;
      color: #334155;
      font-weight:var(--fw-strong);
      text-transform: uppercase;
      font-size: 12px;
      letter-spacing: 0.04em;
      padding: 6px 8px;
      border: 1px solid #cbd5e1;
      text-align: left;
    }
    .dossier-table td {
      padding: 5px 8px;
      border: 1px solid #e2e8f0;
      color: #1e293b;
    }
    .dossier-table tr:nth-child(even) td {
      background: #f8fafc;
    }
    .dossier-table tr {
      page-break-inside: avoid;
    }
    .signatures-block {
      display: grid;
      grid-template-columns: 1fr 110px 1fr;
      gap: 20px;
      align-items: center;
      padding-top: 10px;
      border-top: 1px dashed #cbd5e1;
      margin-top: 10px;
      page-break-inside: avoid;
    }
    .seal-circle {
      border: 2px dashed #94a3b8;
      border-radius: 50%;
      width: 74px;
      height: 70px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 3px;
      color: #64748b;
    }
    .footer-notice {
      text-align: center;
      margin-top: 10px;
      font-size: 12px;
      color: var(--admin-text-muted, #94a3b8);
      line-height: 1.3;
      page-break-inside: avoid;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body onload="window.print()">
  <div class="sheet">
    <!-- Official Header -->
    <div class="header">
      <div class="header-title">${getSvgIcon('shield', 14)} ${escapeHtml(instFullName.toUpperCase())}</div>
      <div class="header-sub">CENTRAL ENGLISH TEST &amp; CERTIFICATION BOARD</div>
      <div class="header-meta">
        <span>DOCUMENT REF: <strong>${escapeHtml(docRef)}</strong></span>
        <span>STATUS: <strong style="color:#15803d;">OFFICIAL &amp; CERTIFIED</strong></span>
        <span>ISSUED: <strong>${escapeHtml(generationDate)}</strong></span>
      </div>
    </div>

    <!-- Student Identity & Photo Grid -->
    <div class="grid-identity">
      <div>
        <table class="id-table">
          <tr>
            <td class="label">Student Full Name:</td>
            <td style="font-weight:var(--fw-strong); font-size: 16px; color:#0f172a;">${escapeHtml(studentData.name || '—')}</td>
          </tr>
          <tr>
            <td class="label">Date of Birth / Age:</td>
            <td style="font-weight:var(--fw-strong);">${escapeHtml(studentData.birth_date || '—')} (${escapeHtml(studentData.ageDisplay || '—')}) &bull; ${escapeHtml(studentData.gender || '—')}</td>
          </tr>
          <tr>
            <td class="label">Institution:</td>
            <td style="font-weight:var(--fw-strong);">${escapeHtml(studentData.institution_name || studentData.instName || '—')}</td>
          </tr>
          <tr>
            <td class="label">Academic Program:</td>
            <td style="font-weight:var(--fw-strong);">${escapeHtml(studentData.program_name || studentData.progName || '—')}</td>
          </tr>
          <tr>
            <td class="label">Batch &amp; Level:</td>
            <td style="font-weight:var(--fw-strong);">Batch ${escapeHtml(studentData.batch_name || studentData.batchName || '—')} &bull; ${escapeHtml(studentData.level_name || studentData.levelName || '—')}</td>
          </tr>
          <tr>
            <td class="label">Enrollment Status:</td>
            <td style="font-weight:var(--fw-strong); color:#15803d;">${studentData.is_active ? 'ACTIVE ENROLLED' : 'COMPLETED / INACTIVE'}</td>
          </tr>
        </table>
      </div>

      <!-- 3:4 Student Photo Box -->
      <div class="photo-box">
        ${studentData.photo_url 
          ? `<img src="${studentData.photo_url}" referrerpolicy="no-referrer" alt="Student Photo">` 
          : `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--admin-text-muted, #94a3b8);">${getSvgIcon('user', 36)}</div>`
        }
        <div style="position:absolute; bottom:0; inset-inline:0; background:var(--admin-bg-card, #111111); color:#cccccc; font-size: 12px; text-align:center; padding:2px 0; font-weight:var(--fw-strong); letter-spacing:0.04em;">
          CERTIFIED
        </div>
      </div>
    </div>

    <!-- Certified Academic Summary Box -->
    <div class="summary-box">
      <div>
        <div class="summary-item-label">Overall Grade</div>
        <div class="summary-item-val" style="font-size: 20px;">${escapeHtml(studentData.globalGrade || studentData.grade || '—')}</div>
      </div>
      <div>
        <div class="summary-item-label">Mastery Rate</div>
        <div class="summary-item-val">${studentData.overallScoreStr || (studentData.score != null ? `${studentData.score}%` : '—')}</div>
      </div>
      <div>
        <div class="summary-item-label">Curriculum Pace</div>
        <div class="summary-item-val" style="font-size: 16px;">${studentData.completedTests || 0} / ${studentData.totalAssigned || 40} <span style="font-size: 12px; color:#64748b; font-weight:var(--fw-strong);">(${studentData.completionPct || 0}%)</span></div>
      </div>
      <div>
        <div class="summary-item-label">Total Points</div>
        <div class="summary-item-val" style="font-size: 16px;">${studentData.totalEarnedScore != null ? `${studentData.totalEarnedScore} pts` : '—'}</div>
      </div>
    </div>

    <!-- Test Transcript Section -->
    <div>
      <div class="section-title">Official Test Transcript &amp; Module History</div>
      <table class="dossier-table">
        <thead>
          <tr>
            <th>TEST TITLE</th>
            <th style="width:65px; text-align:center;">TYPE</th>
            <th style="width:85px; text-align:center;">DATE</th>
            <th style="width:65px; text-align:center;">PTS</th>
            <th style="width:60px; text-align:center;">RATE</th>
            <th style="width:50px; text-align:center;">GRADE</th>
          </tr>
        </thead>
        <tbody>
          ${testRowsHtml}
        </tbody>
      </table>
    </div>

    <!-- Education Background & Skills (if any) -->
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px;">
      <div>
        <div class="section-title">Education Background</div>
        <div style="font-size: 12px; line-height:1.4;">${eduHtml}</div>
      </div>
      <div>
        <div class="section-title">Competencies &amp; Skills</div>
        <div style="font-size: 12px;">${skillHtml}</div>
      </div>
    </div>

    <!-- Signatures & Official Stamp Block -->
    <div class="signatures-block">
      <div style="text-align:center;">
        <div style="font-size: 12px; color:#64748b; margin-bottom:30px;">Lead Academic Instructor:</div>
        <div style="border-bottom:1px solid #0f172a; width:75%; margin:0 auto 3px;"></div>
        <div style="font-size: 12px; font-weight:var(--fw-strong);">Academic Operations Officer</div>
      </div>

      <div class="seal-circle">
        <span style="font-size: 16px;">${getSvgIcon('shield', 18)}</span>
        <span style="font-size: 12px; font-weight:var(--fw-strong); letter-spacing:0.04em; line-height:1.1;">${escapeHtml(instCode)} OFFICE<br>ACADEMIC<br>SEAL</span>
      </div>

      <div style="text-align:center;">
        <div style="font-size: 12px; color:#64748b; margin-bottom:30px;">Director of Academic Board:</div>
        <div style="border-bottom:1px solid #0f172a; width:75%; margin:0 auto 3px;"></div>
        <div style="font-size: 12px; font-weight:var(--fw-strong);">Head of Academic Board</div>
      </div>
    </div>

    <!-- Official Notice -->
    <div class="footer-notice">
      This dossier is an authoritative evaluation record issued by ${escapeHtml(instFullName)}.<br>
      Valid without wet signature if verification code matches the central registry &middot; ${escapeHtml(instFullName)} &copy; ${new Date().getFullYear()}
    </div>
    <div style="text-align:right; margin-top:6px; font-size:12px; color:#94a3b8; letter-spacing:0.02em;">
      Powered by TopsCore
    </div>
  </div>
</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
}
