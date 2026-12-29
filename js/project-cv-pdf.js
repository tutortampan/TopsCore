// TopsCore LMS — Modern 2-Column CV Template & Lazy PDF Exporter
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
  const education = Array.isArray(d.education) ? d.education.filter(e => e.school || e.degree) : [];
  const experience = Array.isArray(d.experience) ? d.experience.filter(e => e.company || e.role) : [];
  const skills = String(d.skills || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
  const training = Array.isArray(d.training) ? d.training.filter(t => t.title) : [];
  const achievements = String(d.achievements || '').split(/\n/).map(a => a.trim()).filter(Boolean);
  const references = Array.isArray(d.references) ? d.references.filter(r => r.name) : [];

  const safePhoto = safeMediaUrl(photoSrc || personal.photoUrl || '');
  const photoHtml = safePhoto
    ? `<img class="cv-photo" src="${esc(safePhoto)}" crossorigin="anonymous" alt="${esc(fullName)}" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';"><div class="cv-photo-placeholder" style="display:none;">${esc(getInitials(fullName))}</div>`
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
          <section class="cv-side-section">
            <h3>Education</h3>
            ${education.map(ed => `
              <div style="margin-bottom:8px;">
                <p style="font-weight:700; color:#ffffff;">${esc(ed.school || '')}</p>
                ${ed.degree ? `<p>${esc(ed.degree)}</p>` : ''}
                ${ed.years ? `<p style="color:#cbd5e1;">${esc(ed.years)}</p>` : ''}
              </div>
            `).join('')}
          </section>
        ` : ''}

        ${skills.length ? `
          <section class="cv-side-section">
            <h3>Skills</h3>
            <ul class="cv-side-list">
              ${skills.map(s => `<li>${esc(s)}</li>`).join('')}
            </ul>
          </section>
        ` : ''}

        ${training.length ? `
          <section class="cv-side-section">
            <h3>Training</h3>
            ${training.map(t => `<p><strong>${esc(t.year || '')}</strong> ${esc(t.title || '')}</p>`).join('')}
          </section>
        ` : ''}
      </aside>

      <div class="cv-main">
        <header>
          <h2 class="cv-name">${esc(fullName)}</h2>
          <p class="cv-role">${esc(targetRole)}</p>
        </header>

        ${summary ? `
          <section class="cv-main-section">
            <h3>About Me</h3>
            <p class="cv-summary">${esc(summary)}</p>
          </section>
        ` : ''}

        ${experience.length ? `
          <section class="cv-main-section">
            <h3>Experience</h3>
            ${experience.map(ex => {
              const bullets = String(ex.duties || '').split(/\n/).map(b => b.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
              return `
                <div class="cv-exp-item">
                  <div class="cv-exp-meta">${esc(ex.role || '')}${ex.duration ? ` | ${esc(ex.duration)}` : ''}</div>
                  <div class="cv-exp-company">${esc(ex.company || '')}</div>
                  ${bullets.length ? `<ul class="cv-exp-bullets">${bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
                </div>
              `;
            }).join('')}
          </section>
        ` : ''}

        ${achievements.length ? `
          <section class="cv-main-section">
            <h3>Achievements</h3>
            <ul class="cv-exp-bullets">
              ${achievements.map(a => `<li>${esc(a)}</li>`).join('')}
            </ul>
          </section>
        ` : ''}

        <section class="cv-main-section">
          <h3>References</h3>
          ${references.length ? `
            <div class="cv-ref-grid">
              ${references.map(r => `
                <div class="cv-ref-card">
                  <strong>${esc(r.name || '')}</strong>
                  ${r.role ? `<div>${esc(r.role)}</div>` : ''}
                  ${r.phone ? `<div>Phone: ${esc(r.phone)}</div>` : ''}
                  ${r.email ? `<div>Email: ${esc(r.email)}</div>` : ''}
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
  const opt = {
    margin: 0,
    filename: `CV_${safeName}.pdf`,
    image: { type: 'jpeg', quality: 0.96 },
    html2canvas: { scale: 2, useCORS: true, allowTaint: false, backgroundColor: '#ffffff' },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };
  await html2pdf().set(opt).from(sheetEl).save();
}
