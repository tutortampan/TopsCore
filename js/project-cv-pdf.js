// TopsCore LMS — 40/60 Modern CV Template & Lazy PDF Exporter
// Follows AGENTS.md §0.1.2: html2pdf.bundle.min.js is lazy-loaded only on click.

export function safeMediaUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  return '';
}

function getInitials(name) {
  const parts = String(name || 'S').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export function renderCvPreviewHtml(cvData, photoSrc, esc) {
  const d = cvData || {};
  const personal = d.personal || {};
  const fullName = personal.fullName || 'YOUR FULL NAME';
  const targetRole = personal.targetRole || 'Target Position';
  const phone = personal.phone || '';
  const email = personal.email || '';
  const address = personal.address || '';
  const summary = d.summary || '';
  const isFreshGrad = Boolean(d.freshGraduate);
  const education = Array.isArray(d.education) ? d.education.filter(e => e.school || e.degree || e.level) : [];
  const experience = Array.isArray(d.experience) ? d.experience.filter(e => e.company || e.role) : [];
  const skills = String(d.skills || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
  const training = Array.isArray(d.training) ? d.training.filter(t => t.title) : [];
  const achievements = String(d.achievements || '').split(/\n/).map(a => a.trim()).filter(Boolean);
  const references = Array.isArray(d.references) ? d.references.filter(r => r.name) : [];

  const safePhoto = safeMediaUrl(photoSrc || personal.photoUrl || '');
  const photoHtml = safePhoto
    ? `<img class="cv-photo" src="${esc(safePhoto)}" referrerpolicy="no-referrer" alt="${esc(fullName)}" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';"><div class="cv-photo-placeholder" style="display:none;">${esc(getInitials(fullName))}</div>`
    : `<div class="cv-photo-placeholder">${esc(getInitials(fullName))}</div>`;

  return `
    <div class="cv-sheet" id="cv-export-sheet">
      <aside class="cv-sidebar">
        <div class="cv-photo-wrap">${photoHtml}</div>

        <section class="cv-side-section">
          <h3>Contact</h3>
          ${phone ? `<p>${esc(phone)}</p>` : ''}
          ${email ? `<p>${esc(email)}</p>` : ''}
          ${address ? `<p>${esc(address)}</p>` : ''}
        </section>

        ${education.length ? `
          <div class="cv-side-divider"></div>
          <section class="cv-side-section">
            <h3>Education</h3>
            ${education.map(ed => `
              <div class="cv-edu-item">
                <div class="cv-edu-school">${esc(ed.school || '')}</div>
                ${ed.degree || ed.level ? `<div class="cv-edu-degree">${esc([ed.degree, ed.level].filter(Boolean).join(' — '))}</div>` : ''}
                ${ed.years ? `<div class="cv-edu-years">${esc(ed.years)}</div>` : ''}
              </div>
            `).join('')}
          </section>
        ` : ''}

        ${skills.length ? `
          <div class="cv-side-divider"></div>
          <section class="cv-side-section">
            <h3>Skills</h3>
            <ul class="cv-side-list">
              ${skills.map(s => `<li>${esc(s)}</li>`).join('')}
            </ul>
          </section>
        ` : ''}

        ${training.length ? `
          <div class="cv-side-divider"></div>
          <section class="cv-side-section">
            <h3>Training</h3>
            ${training.map(t => `<p><strong>${esc(t.year || '')}</strong> ${esc(t.title || '')}</p>`).join('')}
          </section>
        ` : ''}
      </aside>

      <div class="cv-main">
        <header class="cv-hero-right">
          <h2 class="cv-name">${esc(fullName)}</h2>
          <p class="cv-role">${esc(targetRole)}</p>
        </header>

        <div class="cv-timeline">
          <section class="cv-main-section cv-timeline-section">
            <span class="cv-timeline-node" aria-hidden="true"></span>
            <h3>About Me</h3>
            <p class="cv-summary">${summary ? esc(summary) : 'Motivated professional ready to contribute strong communication and problem-solving skills to a collaborative team.'}</p>
          </section>

          <section class="cv-main-section cv-timeline-section">
            <span class="cv-timeline-node" aria-hidden="true"></span>
            <h3>Experience</h3>
            ${isFreshGrad ? `
              <p class="cv-summary"><strong>Fresh Graduate</strong> — Eager to apply strong English communication and learning mindset in a professional team.</p>
            ` : (experience.length ? experience.map(ex => {
              const bullets = String(ex.duties || '').split(/\n/).map(b => b.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
              return `
                <div class="cv-exp-item">
                  <div class="cv-exp-meta">${esc(ex.role || '')}${ex.duration ? ` | ${esc(ex.duration)}` : ''}</div>
                  <div class="cv-exp-company">${esc(ex.company || '')}</div>
                  ${bullets.length ? `<ul class="cv-exp-bullets">${bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
                </div>
              `;
            }).join('') : `<p class="cv-summary">No work experience listed yet.</p>`)}
          </section>

          ${achievements.length ? `
            <section class="cv-main-section cv-timeline-section">
              <span class="cv-timeline-node" aria-hidden="true"></span>
              <h3>Achievements</h3>
              <ul class="cv-exp-bullets">
                ${achievements.map(a => `<li>${esc(a)}</li>`).join('')}
              </ul>
            </section>
          ` : ''}
        </div>

        <section class="cv-main-section cv-references-section">
          <h3>References</h3>
          ${references.length ? `
            <div class="cv-ref-grid">
              ${references.map(r => `
                <div class="cv-ref-card">
                  <strong>${esc(r.name || '')}</strong>
                  ${r.role ? `<div class="cv-ref-role">${esc(r.role)}</div>` : ''}
                  ${r.phone ? `<div class="cv-ref-line"><span class="cv-ref-label">Phone:</span> ${esc(r.phone)}</div>` : ''}
                  ${r.email ? `<div class="cv-ref-line"><span class="cv-ref-label">Email:</span> ${esc(r.email)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          ` : `<p class="cv-summary">Available upon request.</p>`}
        </section>
      </div>
    </div>
  `;
}

let _html2pdfPromise = null;
function loadHtml2Pdf() {
  if (typeof window !== 'undefined' && typeof window.html2pdf === 'function') {
    return Promise.resolve(window.html2pdf);
  }
  if (_html2pdfPromise) return _html2pdfPromise;
  _html2pdfPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = './js/vendor/html2pdf.bundle.min.js';
    s.async = true;
    s.onload = () => {
      if (typeof window.html2pdf === 'function') resolve(window.html2pdf);
      else reject(new Error('PDF engine failed to initialize.'));
    };
    s.onerror = () => {
      _html2pdfPromise = null;
      reject(new Error('Failed to load PDF generator.'));
    };
    document.head.appendChild(s);
  });
  return _html2pdfPromise;
}

export async function exportCvToPdf(sheetEl, studentName) {
  if (!sheetEl) throw new Error('Preview is not ready.');
  const html2pdf = await loadHtml2Pdf();
  const safeName = String(studentName || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');

  // Render an isolated true-A4 (794x1120px @ 96 DPI) clone at origin so mobile viewports never shift or shrink the PDF
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:794px;height:1120px;background:#ffffff;z-index:99999;pointer-events:none;overflow:hidden;';
  const clone = sheetEl.cloneNode(true);
  clone.id = 'cv-export-sheet-a4';
  clone.classList.add('is-a4-export');
  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    const imgs = [...clone.querySelectorAll('img')];
    await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })));
    const opt = {
      margin: 0,
      filename: `CV_${safeName}.pdf`,
      image: { type: 'jpeg', quality: 0.96 },
      html2canvas: { scale: 2, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 794, height: 1120, windowWidth: 794, useCORS: true, allowTaint: false, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    await html2pdf().set(opt).from(clone).save();
  } finally {
    host.remove();
  }
}
