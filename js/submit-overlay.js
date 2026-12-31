// TopsCore LMS — Universal Submission & AI Analysis Progress Overlay (SSOT)
// Shared by test.html, storytelling_test.html, and future test/project engines.
// Strict Round-Ten heights/spacing (§1.2.1) & adaptive font-weight tokens (--fw-*).

export function createSubmitAnalysisOverlay(rows = [], options = {}) {
  const overlayId = options.overlayId || 'topscore-submit-overlay';
  const existing = document.getElementById(overlayId);
  if (existing) existing.remove();

  const isAuto = Boolean(options.isAuto);
  const titleText = options.title || (isAuto ? 'Auto-submitting…' : 'Analyzing Answers…');
  const countLabel = typeof options.countLabel === 'string'
    ? options.countLabel
    : `${Array.isArray(rows) ? rows.length : 0} item(s) processing`;

  const el = document.createElement('div');
  el.id = overlayId;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.88);display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;';
  el.innerHTML = `
    <div style="width:100%;max-width:360px;background:#ffffff;color:#111827;border-radius:12px;padding:20px;text-align:center;box-shadow:0 20px 40px rgba(0,0,0,0.4);box-sizing:border-box;">
      <div class="spinner" style="margin:0 auto 10px auto;"></div>
      <div data-submit-phase style="font-size:14px;font-weight:var(--fw-title);margin-bottom:10px;"></div>
      <div style="width:100%;height:10px;border-radius:10px;background:#e2e8f0;overflow:hidden;">
        <div data-submit-bar style="width:18%;height:100%;background:var(--grade-a);transition:width 0.3s ease;"></div>
      </div>
      <div data-submit-sub style="font-size:12px;color:#475569;margin-top:10px;"></div>
    </div>
  `;
  const phaseElInit = el.querySelector('[data-submit-phase]');
  const subElInit = el.querySelector('[data-submit-sub]');
  if (phaseElInit) phaseElInit.textContent = titleText;
  if (subElInit) subElInit.textContent = countLabel;
  document.body.appendChild(el);

  const phaseEl = el.querySelector('[data-submit-phase]');
  const barEl = el.querySelector('[data-submit-bar]');
  const subEl = el.querySelector('[data-submit-sub]');

  return {
    el,
    setPhase(text, pct, subText) {
      if (phaseEl && text) phaseEl.textContent = text;
      if (barEl && typeof pct === 'number') barEl.style.width = `${Math.max(5, Math.min(100, pct))}%`;
      if (subEl && typeof subText === 'string') subEl.textContent = subText;
    },
    close() {
      el.remove();
    },
  };
}
