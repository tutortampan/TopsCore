// TopsCore LMS — Universal Locked Virtual Keyboard Engine (SSOT)
// Single canonical keyboard layout & interaction controller shared by all test & project pages.
// Pair with css/components/virtual-keyboard.min.css (220px total, 40px keys, 10px row gap, 6px key gap).

const ALPHA_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

const NUM_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['@', '#', '$', '%', '&', '-', '+', '(', ')'],
  ['*', '"', "'", ':', ';', '!', '?'],
];

function escapeAttr(val) {
  return String(val)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function buildVirtualKeyboardRowsHtml(isNumeric, isShifted) {
  const rows = isNumeric ? NUM_ROWS : ALPHA_ROWS;
  const renderKeys = (keys) => keys.map((k) => {
    const out = (!isNumeric && isShifted) ? k.toUpperCase() : k;
    return `<button type="button" class="vk-key" data-key="${escapeAttr(out)}">${escapeAttr(out)}</button>`;
  }).join('');

  return `
    <div class="vk-row vk-row-1">${renderKeys(rows[0])}</div>
    <div class="vk-row vk-row-2">${renderKeys(rows[1])}</div>
    <div class="vk-row vk-row-3">
      <button type="button" class="vk-key special vk-shift ${(!isNumeric && isShifted) ? 'active' : ''}" data-key="Shift" title="Shift">⇧</button>
      ${renderKeys(rows[2])}
      <button type="button" class="vk-key special vk-backspace" data-key="Backspace" title="Backspace">⌫</button>
    </div>
    <div class="vk-row vk-row-4">
      <button type="button" class="vk-key special vk-mode" data-key="${isNumeric ? 'ABC' : '?123'}">${isNumeric ? 'ABC' : '?123'}</button>
      <button type="button" class="vk-key vk-comma" data-key=",">,</button>
      <button type="button" class="vk-key space" data-key=" ">Space</button>
      <button type="button" class="vk-key vk-dot" data-key=".">.</button>
      <button type="button" class="vk-key special vk-enter" data-key="Enter">↵</button>
    </div>
  `;
}

function ensureStylesheetLoaded(href = 'css/components/virtual-keyboard.min.css') {
  const base = href.split('?')[0];
  if (document.querySelector(`link[href^="${base}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

/**
 * Mount and control the canonical TopsCore Virtual Keyboard on any test or project page.
 *
 * @param {Object} options
 * @param {string} [options.containerId='virtual-keyboard-container']
 * @param {HTMLElement} [options.mountParent] - where to append container if missing (defaults to document.body)
 * @param {boolean} [options.edgeToEdgeMobile=false]
 * @param {() => HTMLInputElement|HTMLTextAreaElement|null} [options.getTarget] - active input element to type into
 * @param {(key: string) => void} [options.onKey] - optional custom key handler
 * @param {() => void} [options.onEnter] - optional Enter/submit callback
 * @param {boolean} [options.autoShiftAfterReset=false]
 * @param {boolean} [options.initiallyVisible=false]
 */
export function createVirtualKeyboard(options = {}) {
  const containerId = options.containerId || 'virtual-keyboard-container';
  let isNumeric = false;
  let isShifted = Boolean(options.autoShiftAfterReset);
  let visible = Boolean(options.initiallyVisible);

  ensureStylesheetLoaded(options.cssHref);

  let el = document.getElementById(containerId);
  if (!el) {
    el = document.createElement('div');
    el.id = containerId;
    (options.mountParent || document.body).appendChild(el);
  }
  el.classList.add('tc-virtual-keyboard');
  if (options.edgeToEdgeMobile) el.classList.add('is-edge-to-edge');

  function render() {
    el.innerHTML = buildVirtualKeyboardRowsHtml(isNumeric, isShifted);
    el.classList.toggle('is-visible', visible);
    el.style.display = visible ? 'flex' : 'none';
  }

  function applyKeyToInput(target, key) {
    if (!target || typeof target.value !== 'string') return;
    const start = typeof target.selectionStart === 'number' ? target.selectionStart : target.value.length;
    const end = typeof target.selectionEnd === 'number' ? target.selectionEnd : target.value.length;
    if (key === 'Backspace') {
      if (start !== end) {
        target.value = target.value.slice(0, start) + target.value.slice(end);
        target.setSelectionRange?.(start, start);
      } else if (start > 0) {
        target.value = target.value.slice(0, start - 1) + target.value.slice(end);
        target.setSelectionRange?.(start - 1, start - 1);
      }
    } else if (key === 'Enter') {
      if (typeof options.onEnter === 'function') {
        options.onEnter();
        return;
      }
      if (target.tagName === 'TEXTAREA') {
        target.value = target.value.slice(0, start) + '\n' + target.value.slice(end);
        target.setSelectionRange?.(start + 1, start + 1);
      }
    } else {
      target.value = target.value.slice(0, start) + key + target.value.slice(end);
      target.setSelectionRange?.(start + key.length, start + key.length);
    }
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function handleKeyPress(key) {
    if (key === 'Shift') {
      isShifted = !isShifted;
      render();
      return;
    }
    if (key === '?123') {
      isNumeric = true;
      render();
      return;
    }
    if (key === 'ABC') {
      isNumeric = false;
      render();
      return;
    }
    if (typeof options.onKey === 'function') {
      options.onKey(key);
    } else {
      const target = typeof options.getTarget === 'function' ? options.getTarget() : document.activeElement;
      if (key === 'Enter' && typeof options.onEnter === 'function') options.onEnter();
      else applyKeyToInput(target, key);
    }
    if (!isNumeric && isShifted && key !== 'Backspace' && key !== ' ') {
      isShifted = false;
      render();
    }
  }

  const onPointerDown = (e) => {
    const keyBtn = e.target.closest('.vk-key');
    if (!keyBtn) return;
    e.preventDefault();
    keyBtn.classList.add('vk-pressed');
    const key = keyBtn.getAttribute('data-key');
    if (key !== null) handleKeyPress(key);
  };

  const clearPressed = () => {
    el.querySelectorAll('.vk-key.vk-pressed').forEach((k) => k.classList.remove('vk-pressed'));
  };

  el.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', clearPressed);
  window.addEventListener('pointercancel', clearPressed);

  render();

  return {
    el,
    show() { visible = true; el.classList.add('is-visible'); el.style.display = 'flex'; },
    hide() { visible = false; el.classList.remove('is-visible'); el.style.display = 'none'; },
    setNumeric(flag) { isNumeric = Boolean(flag); render(); },
    setShifted(flag) { isShifted = Boolean(flag); render(); },
    render,
    destroy() {
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', clearPressed);
      window.removeEventListener('pointercancel', clearPressed);
    },
  };
}
