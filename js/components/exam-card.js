/**
 * Shared Exam Card Component (Single Source of Truth for Admin & Tutor Desk)
 * Guarantees visual & structural parity between js/admin/tests-access.js and js/tutor.js.
 * Zero external dependencies — pure ES6+ HTML helpers with strict XSS escaping.
 */

export function escapeExamHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strip redundant institution/class/theme exam prefixes so card subtitles stay concise.
 * e.g. "Camp 2nd Storytelling Theme A Exam - General Theme Dialogue" -> "General Theme Dialogue"
 */
export function stripExamTitlePrefix(rawTitle) {
  return String(rawTitle || '')
    .replace(/^.*?(?:Exam\s*(?:\d+|[A-D])|Theme\s*[A-D]\s*Exam)\s*[-–:]\s*/i, '')
    .trim();
}

/**
 * Format duration in minutes cleanly (e.g. 45 -> "45 mins", 120 -> "2h", 150 -> "2h 30m").
 */
export function formatExamDuration(minutes, { short = false } = {}) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total < 60) return short ? `${total}m` : `${total} mins`;
  const h = Math.floor(total / 60);
  const rem = total % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

/**
 * Format per-question pace in seconds cleanly (e.g. 45 -> "45s/Q", 720 -> "12m/Q").
 */
export function formatExamPace(seconds) {
  const s = Math.max(1, Math.round(Number(seconds) || 0));
  if (s < 60) return `${s}s/Q`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const remS = s % 60;
    return remS > 0 ? `${m}m ${remS}s/Q` : `${m}m/Q`;
  }
  const h = Math.floor(s / 3600);
  const remM = Math.floor((s % 3600) / 60);
  return remM > 0 ? `${h}h ${remM}m/Q` : `${h}h/Q`;
}

/**
 * Format ISO timestamp to HH:MM (24-hour local).
 */
export function formatExamClockHm(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Render the unified metadata key/value rows shared by Admin and Tutor Desk Exam Cards.
 * @param {Array<{label: string, valueHtml: string, valueClass?: string, valueStyle?: string, valueAttrs?: string}>} rows
 * @param {{ variant?: 'desk' | 'admin' }} opts
 */
export function renderExamCardMetaRows(rows = [], { variant = 'desk' } = {}) {
  if (variant === 'admin') {
    return rows.map(r => `
      <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
        <span style="color: var(--admin-text-muted, #94a3b8); font-weight:var(--fw-body);">${escapeExamHtml(r.label)}</span>
        <span ${r.valueAttrs || ''} style="color: var(--admin-text-main, #cccccc); font-weight:var(--fw-strong); font-variant-numeric: tabular-nums;${r.valueStyle || ''}">${r.valueHtml}</span>
      </div>`).join('');
  }
  return rows.map(r => `
    <div class="desk-exam-meta-row">
      <span class="desk-exam-meta-lbl">${escapeExamHtml(r.label)}</span>
      <span ${r.valueAttrs || ''} class="desk-exam-meta-val${r.valueClass ? ` ${r.valueClass}` : ''}" style="${r.valueStyle || ''}">${r.valueHtml}</span>
    </div>`).join('');
}
