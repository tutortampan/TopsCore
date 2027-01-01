/**
 * avatar-engine.js
 * 
 * 3:4 Center-Crop Avatar Engine, Supabase Storage Uploader, Zero-Egress SVG Avatars & Cache Busting.
 */

/**
 * Strips honorific prefix ('Mister', 'Mr.', 'Miss', 'Mrs.', 'Ms.') from student names.
 */
export function stripHonorific(name) {
  if (!name) return '';
  return String(name).trim().replace(/^(mister\.?|mr\.?|miss\.?|mrs\.?|ms\.?)\s+/i, '').trim();
}

/**
 * Extracts true student initial ignoring honorific prefix.
 */
export function getStudentInitial(name) {
  const stripped = stripHonorific(name);
  return stripped ? stripped.charAt(0).toUpperCase() : 'S';
}

/**
 * Generates lightweight, zero-egress styled inline SVG avatar for 3:4 aspect ratio.
 */
export function generateAvatarSvg(name = '', gender = '') {
  const initial = getStudentInitial(name);
  const g = String(gender || '').toLowerCase().trim();
  const isMale = g === 'male' || g === 'm' || g === 'laki-laki' || g === 'l';
  const isFemale = g === 'female' || g === 'f' || g === 'perempuan' || g === 'p';
  
  const bgGrad1 = isMale ? 'var(--quad-c)' : isFemale ? '#a855f7' : 'var(--quad-c)';
  const bgGrad2 = isMale ? '#1d4ed8' : isFemale ? '#7e22ce' : '#4338ca';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320" width="240" height="320">
  <defs>
    <linearGradient id="avatarGrad_${initial}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bgGrad1}" />
      <stop offset="100%" stop-color="${bgGrad2}" />
    </linearGradient>
  </defs>
  <rect width="240" height="320" rx="16" fill="url(#avatarGrad_${initial})" />
  <circle cx="120" cy="120" r="50" fill="rgba(255,255,255,0.2)" />
  <path d="M 36 288 C 36 210, 204 210, 204 288 Z" fill="rgba(255,255,255,0.2)" />
  <text x="120" y="138" font-family="Inter, sans-serif" font-size="40" font-weight="800" fill="#cccccc" text-anchor="middle" dominant-baseline="middle">${initial}</text>
</svg>`;
}

/**
 * Returns a Data URI for the zero-egress SVG avatar.
 */
export function generateAvatarDataUri(name = '', gender = '') {
  const svg = generateAvatarSvg(name, gender);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
}

/**
 * Center-crops and compresses image to 3:4 WebP (Client-side Canvas)
 */
/**
 * Helper to load an image from either a File/Blob or a dataURL/URL string.
 */
function loadImageSource(source) {
  return new Promise((resolve, reject) => {
    if (!source) return reject(new Error("No image source provided."));
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Invalid image source or format."));

    if (typeof source === "string") {
      img.src = source;
    } else if (source instanceof Blob) {
      const reader = new FileReader();
      reader.onload = (e) => {
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error("File read error."));
      reader.readAsDataURL(source);
    } else {
      reject(new Error("Unsupported image source type. Expected File, Blob, or string."));
    }
  });
}

/**
 * Center-crops and compresses image to 3:4 WebP (Client-side Canvas)
 */
export async function processAndCompressAvatar(file, type = "student") {
  if (!file) throw new Error("No file provided.");
  const isStudent = type === "student";
  let targetWidth = isStudent ? 900 : 900;
  let targetHeight = isStudent ? 1200 : 1200;
  const MAX_SIZE_KB = 100;
  const QUALITY = 0.85;

  const img = await loadImageSource(file);

  const renderResized = (w, h, fmt, q) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    const ratio = img.width / img.height;
    const targetRatio = w / h;

    let sx, sy, sWidth, sHeight;
    if (ratio > targetRatio) {
      sHeight = img.height;
      sWidth = img.height * targetRatio;
      sx = (img.width - sWidth) / 2;
      sy = 0;
    } else {
      sWidth = img.width;
      sHeight = img.width / targetRatio;
      sx = 0;
      sy = (img.height - sHeight) * 0.15;
    }

    ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, w, h);
    return canvas.toDataURL(fmt, q);
  };

  // Attempt WebP, fallback to JPEG if browser doesn't support WebP canvas export
  let format = "image/webp";
  let currentQuality = QUALITY;
  let dataUrl = renderResized(targetWidth, targetHeight, format, currentQuality);
  if (!dataUrl.startsWith("data:image/webp")) {
    format = "image/jpeg";
    dataUrl = renderResized(targetWidth, targetHeight, format, currentQuality);
  }
  let sizeKB = (dataUrl.length * 0.75) / 1024;

  // Adaptive quality compression if size exceeds 100 KB
  while (sizeKB > MAX_SIZE_KB && currentQuality > 0.35) {
    currentQuality -= 0.1;
    dataUrl = renderResized(targetWidth, targetHeight, format, currentQuality);
    sizeKB = (dataUrl.length * 0.75) / 1024;
  }

  // Fallback downscale to 600x800 if still > 100 KB
  if (sizeKB > MAX_SIZE_KB) {
    targetWidth = 600;
    targetHeight = 800;
    currentQuality = 0.80;
    dataUrl = renderResized(targetWidth, targetHeight, format, currentQuality);
    sizeKB = (dataUrl.length * 0.75) / 1024;
    while (sizeKB > MAX_SIZE_KB && currentQuality > 0.3) {
      currentQuality -= 0.1;
      dataUrl = renderResized(targetWidth, targetHeight, format, currentQuality);
      sizeKB = (dataUrl.length * 0.75) / 1024;
    }
  }

  return dataUrl;
}

/**
 * Processes (<= 100 KB 3:4) and uploads student avatar strictly to Google Drive
 * via syncToSheets Edge Function (zero photos stored in Supabase).
 * Never falls back to returning raw/Base64 data URLs.
 */
export async function uploadStudentAvatar(file, studentId = null, meta = {}) {
  if (!file) throw new Error("No file provided.");
  const compressedDataUrl = await processAndCompressAvatar(file, 'student');
  const focus = await detectFaceFocalPoint(compressedDataUrl).catch(() => null);

  const { syncToSheets } = await import('../sheets-sync.js?v=20270101_v735');
  const upRes = await syncToSheets('uploadPhoto', {
    institution: meta.institution || 'CEC',
    program: meta.program || '',
    batch: meta.batch || '',
    nis: meta.nis || '',
    studentName: meta.studentName || String(studentId || 'student_' + Date.now()),
    base64: compressedDataUrl,
    mimeType: compressedDataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg',
    overwrite: true
  });

  if (upRes && upRes.ok && upRes.photoUrl && /^https?:\/\//i.test(upRes.photoUrl)) {
    return focus ? appendAvatarFocus(upRes.photoUrl, focus) : upRes.photoUrl;
  }

  throw new Error(upRes?.error || 'Google Drive photo upload failed. Please try again.');
}

/**
 * Processes (<= 100 KB 3:4) and uploads a tutor portrait strictly to Google Drive
 * (TopsCore Database / Tutor Photos) via syncToSheets (zero photos stored in Supabase).
 */
export async function uploadTutorAvatar(file, meta = {}) {
  if (!file) throw new Error('No file provided.');
  const compressedDataUrl = await processAndCompressAvatar(file, 'tutor');
  const focus = await detectFaceFocalPoint(compressedDataUrl).catch(() => null);

  const { syncToSheets } = await import('../sheets-sync.js?v=20270101_v735');
  const upRes = await syncToSheets('uploadPhoto', {
    isTutor: true,
    institution: meta.institution || 'CEC',
    program: 'Tutor',
    batch: 'Photos',
    studentName: meta.fullName || meta.tutorName || ('Tutor_' + Date.now()),
    base64: compressedDataUrl,
    mimeType: compressedDataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg',
    overwrite: true
  });

  if (upRes && upRes.ok && upRes.photoUrl && /^https?:\/\//i.test(upRes.photoUrl)) {
    return focus ? appendAvatarFocus(upRes.photoUrl, focus) : upRes.photoUrl;
  }

  throw new Error(upRes?.error || 'Google Drive tutor photo upload failed. Please try again.');
}

const _FOCUS_CACHE_KEY = 'topscore_face_focus_v1';
let _focusCacheObj = null;

function _loadFocusCache() {
  if (_focusCacheObj) return _focusCacheObj;
  try {
    _focusCacheObj = JSON.parse(localStorage.getItem(_FOCUS_CACHE_KEY) || '{}') || {};
  } catch {
    _focusCacheObj = {};
  }
  return _focusCacheObj;
}

function _saveFocusCache(cleanKey, focus) {
  if (!cleanKey || !focus) return;
  const cache = _loadFocusCache();
  cache[cleanKey] = `${focus.x},${focus.y}`;
  const keys = Object.keys(cache);
  if (keys.length > 500) {
    keys.slice(0, keys.length - 500).forEach(k => delete cache[k]);
  }
  try {
    localStorage.setItem(_FOCUS_CACHE_KEY, JSON.stringify(cache));
  } catch {}
}

function _stripUrlQueryAndHash(url) {
  return String(url || '').split('#')[0].split('?')[0].trim();
}

/**
 * Parses #focus=X,Y (0..100 percentages) from an avatar URL.
 */
export function parseAvatarFocus(url) {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/#focus=(\d{1,3}),(\d{1,3})/i);
  if (!match) return null;
  const x = Math.max(0, Math.min(100, Number(match[1])));
  const y = Math.max(0, Math.min(100, Number(match[2])));
  return { x, y };
}

/**
 * Attaches #focus=X,Y fragment to an HTTP(S) photo URL without altering server requests.
 */
export function appendAvatarFocus(url, focus) {
  if (!url || typeof url !== 'string' || !focus) return url;
  const clean = url.trim();
  if (!clean || clean.startsWith('data:')) return clean;
  const base = clean.replace(/#focus=\d{1,3},\d{1,3}/gi, '').replace(/#$/, '');
  const x = Math.max(0, Math.min(100, Math.round(focus.x)));
  const y = Math.max(0, Math.min(100, Math.round(focus.y)));
  return `${base}#focus=${x},${y}`;
}

/**
 * Returns CSS object-position value ('X% Y%') from #focus=X,Y or cached face scan,
 * defaulting to '50% 0%' (center top) so 3:4 portraits never clip heads in 1:1 boxes.
 */
export function getAvatarObjectPosition(url, fallback = '50% 0%') {
  if (!url || typeof url !== 'string' || url.startsWith('data:image/svg+xml')) {
    return fallback;
  }
  const parsed = parseAvatarFocus(url);
  if (parsed) return `${parsed.x}% ${parsed.y}%`;
  const key = _stripUrlQueryAndHash(url);
  const cached = _loadFocusCache()[key];
  if (cached) {
    const [cx, cy] = cached.split(',').map(Number);
    if (Number.isFinite(cx) && Number.isFinite(cy)) {
      return `${cx}% ${cy}%`;
    }
  }
  return fallback;
}

/**
 * Cache-busting URL helper preserving #focus=X,Y hash and falling back to zero-egress SVG avatar.
 */
export function getBustedAvatarUrl(url, name = '', gender = '') {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return generateAvatarDataUri(name, gender);
  }
  const clean = url.trim();
  if (clean.startsWith('data:')) return clean;
  const hashIdx = clean.indexOf('#');
  const basePart = hashIdx >= 0 ? clean.slice(0, hashIdx) : clean;
  const hashPart = hashIdx >= 0 ? clean.slice(hashIdx) : '';
  const separator = basePart.includes('?') ? '&' : '?';
  return `${basePart}${separator}t=${Date.now()}${hashPart}`;
}

/**
 * Interactive 3:4 Pan & Zoom Photo Cropper (Zero-Dependency).
 * Supports mouse/touch drag, wheel zoom, range slider, and exact canvas export.
 *
 * @param {HTMLElement} stageEl - Viewport element where the photo is framed
 * @param {File|Blob|string} imageSource - Source image File/Blob/DataURL/URL
 * @param {object} [opts] - Optional controls { sliderEl, zoomLabelEl, resetBtnEl, minZoom, maxZoom }
 * @returns {Promise<{ exportCroppedDataUrl: (w?: number, h?: number) => string, reset: () => void, destroy: () => void }>}
 */
export async function mountPhotoCropper(stageEl, imageSource, opts = {}) {
  if (!stageEl) throw new Error('Cropper stage element is required.');
  const minZoom = Number(opts.minZoom) || 1;
  const maxZoom = Number(opts.maxZoom) || 3;

  let objectUrl = null;
  let imgSrc = imageSource;
  if (imageSource instanceof File || imageSource instanceof Blob) {
    objectUrl = URL.createObjectURL(imageSource);
    imgSrc = objectUrl;
  }

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    if (typeof imgSrc === 'string' && /^https?:\/\//i.test(imgSrc)) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image for cropping.'));
    el.src = imgSrc;
  });

  const natW = img.naturalWidth || img.width || 900;
  const natH = img.naturalHeight || img.height || 1200;

  stageEl.innerHTML = '';
  stageEl.style.position = 'relative';
  stageEl.style.overflow = 'hidden';
  stageEl.style.touchAction = 'none';
  stageEl.style.userSelect = 'none';
  stageEl.style.cursor = 'grab';

  const viewImg = document.createElement('img');
  viewImg.src = img.src;
  viewImg.alt = 'Crop Preview';
  viewImg.draggable = false;
  viewImg.style.cssText = 'position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;max-width:none;max-height:none;will-change:transform;';

  const gridOverlay = document.createElement('div');
  gridOverlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.35);background-image:linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px),linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px);background-size:33.333% 33.333%;background-position:0 0;display:flex;align-items:center;justify-content:center;';

  const centerGuide = document.createElement('div');
  centerGuide.style.cssText = 'width:54%;height:50%;border-radius:50%;border:1.5px dashed rgba(var(--primary-tactical-rgb, 238, 238, 238), 0.6);pointer-events:none;';
  gridOverlay.appendChild(centerGuide);

  stageEl.appendChild(viewImg);
  stageEl.appendChild(gridOverlay);

  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;
  let initialized = false;
  let destroyed = false;
  let userInteracted = false;
  let cachedFace = null;
  let adjustTimer = null;

  const notifyAdjust = (immediate = false) => {
    if (typeof opts.onAdjustEnd !== 'function' || destroyed) return;
    if (adjustTimer) clearTimeout(adjustTimer);
    if (immediate) {
      opts.onAdjustEnd();
    } else {
      adjustTimer = setTimeout(() => {
        if (!destroyed) opts.onAdjustEnd();
      }, 260);
    }
  };

  const getStageSize = () => ({
    w: stageEl.clientWidth || 240,
    h: stageEl.clientHeight || 320
  });

  const getBaseScale = (w, h) => Math.max(w / natW, h / natH);

  const clampOffsets = (w, h, scale) => {
    const dispW = natW * scale;
    const dispH = natH * scale;
    const minX = Math.min(0, w - dispW);
    const minY = Math.min(0, h - dispH);
    offsetX = Math.max(minX, Math.min(0, offsetX));
    offsetY = Math.max(minY, Math.min(0, offsetY));
  };

  const syncUi = () => {
    const { w, h } = getStageSize();
    const baseScale = getBaseScale(w, h);
    const scale = baseScale * zoom;
    clampOffsets(w, h, scale);
    viewImg.style.width = `${natW}px`;
    viewImg.style.height = `${natH}px`;
    viewImg.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scale})`;
    if (opts.sliderEl && Number(opts.sliderEl.value) !== zoom) {
      opts.sliderEl.value = String(zoom.toFixed(2));
    }
    if (opts.zoomLabelEl) {
      opts.zoomLabelEl.textContent = `${zoom.toFixed(1)}×`;
    }
  };

  const applyFaceCenter = (face) => {
    if (!face || destroyed) return;
    const { w, h } = getStageSize();
    const baseScale = getBaseScale(w, h);
    const desiredFacePx = h * 0.35; // Face box (brows-to-chin) ~35% -> full head ~50% of 3:4 height
    const currentFacePx = face.height * baseScale;
    zoom = currentFacePx < desiredFacePx * 0.88
      ? Math.max(minZoom, Math.min(2.0, desiredFacePx / Math.max(1, currentFacePx)))
      : 1;
    const scale = baseScale * zoom;
    const fx = face.x + face.width / 2;
    const crownY = face.y - face.height * 0.40; // Estimated top of crown/hair above BlazeFace box
    offsetX = w * 0.5 - fx * scale;
    offsetY = h * 0.25 - crownY * scale; // Enforce ~25% empty headroom above top of head
    syncUi();
    notifyAdjust(true);
  };

  const reset = () => {
    const { w, h } = getStageSize();
    userInteracted = false;
    if (cachedFace) {
      applyFaceCenter(cachedFace);
      initialized = true;
      return;
    }
    zoom = 1;
    const scale = getBaseScale(w, h);
    offsetX = (w - natW * scale) / 2;
    offsetY = (h - natH * scale) * 0.35;
    initialized = true;
    syncUi();
    notifyAdjust(true);
  };

  const setZoomAtCenter = (nextZoom) => {
    const { w, h } = getStageSize();
    const baseScale = getBaseScale(w, h);
    const oldScale = baseScale * zoom;
    const clampedZoom = Math.max(minZoom, Math.min(maxZoom, Number(nextZoom) || 1));
    const cx = (w / 2 - offsetX) / oldScale;
    const cy = (h / 2 - offsetY) / oldScale;
    zoom = clampedZoom;
    const newScale = baseScale * zoom;
    offsetX = w / 2 - cx * newScale;
    offsetY = h / 2 - cy * newScale;
    syncUi();
  };

  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let startOffsetX = 0;
  let startOffsetY = 0;

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    userInteracted = true;
    dragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    startOffsetX = offsetX;
    startOffsetY = offsetY;
    stageEl.style.cursor = 'grabbing';
    try { stageEl.setPointerCapture(e.pointerId); } catch {}
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    offsetX = startOffsetX + (e.clientX - dragStartX);
    offsetY = startOffsetY + (e.clientY - dragStartY);
    syncUi();
  };

  const onPointerUp = (e) => {
    if (!dragging) return;
    dragging = false;
    stageEl.style.cursor = 'grab';
    try { stageEl.releasePointerCapture(e.pointerId); } catch {}
    notifyAdjust(true);
  };

  const onWheel = (e) => {
    e.preventDefault();
    userInteracted = true;
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoomAtCenter(zoom + delta);
    notifyAdjust(false);
  };

  const onSliderInput = (e) => {
    userInteracted = true;
    setZoomAtCenter(parseFloat(e.target.value));
    notifyAdjust(false);
  };

  const onResetClick = (e) => {
    e.preventDefault();
    reset();
  };

  stageEl.addEventListener('pointerdown', onPointerDown);
  stageEl.addEventListener('pointermove', onPointerMove);
  stageEl.addEventListener('pointerup', onPointerUp);
  stageEl.addEventListener('pointercancel', onPointerUp);
  stageEl.addEventListener('wheel', onWheel, { passive: false });
  opts.sliderEl?.addEventListener('input', onSliderInput);
  opts.resetBtnEl?.addEventListener('click', onResetClick);

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      if (!initialized && stageEl.clientWidth > 0) reset();
      else syncUi();
    });
    ro.observe(stageEl);
  }

  reset();
  requestAnimationFrame(() => {
    if (stageEl.clientWidth > 0) reset();
  });

  if (opts.autoCenterFace !== false) {
    detectPrimaryFace(img, 480)
      .then(({ face }) => {
        if (!face || destroyed) return;
        cachedFace = face;
        if (!userInteracted) {
          applyFaceCenter(face);
        }
      })
      .catch(() => {});
  }

  const exportCroppedDataUrl = (targetW = 900, targetH = 1200) => {
    const { w, h } = getStageSize();
    const scale = getBaseScale(w, h) * zoom;
    const visX = -offsetX / scale;
    const visY = -offsetY / scale;
    const visW = w / scale;
    const visH = h / scale;
    const targetRatio = targetW / targetH;
    const visRatio = visW / visH;

    let sw = visW;
    let sh = visH;
    if (visRatio > targetRatio) {
      sw = visH * targetRatio;
    } else if (visRatio < targetRatio) {
      sh = visW / targetRatio;
    }
    const centerX = visX + visW / 2;
    const centerY = visY + visH / 2;
    const sx = Math.max(0, Math.min(natW - sw, centerX - sw / 2));
    const sy = Math.max(0, Math.min(natH - sh, centerY - sh / 2));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL('image/webp', 0.88);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    }
    return dataUrl;
  };

  const destroy = () => {
    destroyed = true;
    if (adjustTimer) clearTimeout(adjustTimer);
    stageEl.removeEventListener('pointerdown', onPointerDown);
    stageEl.removeEventListener('pointermove', onPointerMove);
    stageEl.removeEventListener('pointerup', onPointerUp);
    stageEl.removeEventListener('pointercancel', onPointerUp);
    stageEl.removeEventListener('wheel', onWheel);
    opts.sliderEl?.removeEventListener('input', onSliderInput);
    opts.resetBtnEl?.removeEventListener('click', onResetClick);
    if (ro) ro.disconnect();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };

  return { exportCroppedDataUrl, reset, destroy };
}

let _mediapipeFaceDetectorPromise = null;
let _mediapipeDisabled = false;

async function getMediaPipeFaceDetector() {
  if (_mediapipeDisabled) {
    throw new Error('MediaPipe FaceDetector disabled after previous failure');
  }
  if (_mediapipeFaceDetectorPromise) return _mediapipeFaceDetectorPromise;
  const timeoutMs = 6000;
  _mediapipeFaceDetectorPromise = Promise.race([
    (async () => {
      const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      return await vision.FaceDetector.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
          delegate: 'CPU'
        },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.55
      });
    })(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Face detector load timeout')), timeoutMs))
  ]);
  try {
    return await _mediapipeFaceDetectorPromise;
  } catch (err) {
    _mediapipeFaceDetectorPromise = null;
    if (err && /Content Security Policy|unsafe-eval|CompileError|WebAssembly|Aborted/i.test(String(err))) {
      _mediapipeDisabled = true;
    }
    throw err;
  }
}

/**
 * Shared face detector helper (MediaPipe BlazeFace with native FaceDetector fallback).
 * Scales detection canvas down to `maxDim` for speed and maps coordinates back to natural image size.
 */
async function detectPrimaryFace(img, maxDim = 0) {
  const natW = img.naturalWidth || img.width || 900;
  const natH = img.naturalHeight || img.height || 1200;
  let scale = 1;
  if (maxDim > 0 && Math.max(natW, natH) > maxDim) {
    scale = maxDim / Math.max(natW, natH);
  }
  const detW = Math.max(1, Math.round(natW * scale));
  const detH = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = detW;
  canvas.height = detH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, detW, detH);

  let bestFace = null;

  try {
    const detector = await getMediaPipeFaceDetector();
    const res = detector.detect(canvas);
    const detections = Array.isArray(res?.detections) ? res.detections : [];
    if (detections.length > 0) {
      const sorted = detections
        .filter(d => d?.boundingBox && (!d.categories?.[0] || d.categories[0].score >= 0.55))
        .sort((a, b) => (b.boundingBox.width * b.boundingBox.height) - (a.boundingBox.width * a.boundingBox.height));
      if (sorted[0]) {
        const b = sorted[0].boundingBox;
        bestFace = {
          x: b.originX / scale,
          y: b.originY / scale,
          width: b.width / scale,
          height: b.height / scale,
          keypoints: sorted[0].keypoints || null
        };
      }
    }
    return { face: bestFace, available: true, imgW: natW, imgH: natH };
  } catch (mpErr) {
    if (typeof window !== 'undefined' && 'FaceDetector' in window) {
      try {
        const nativeDetector = new window.FaceDetector({ fastMode: false, maxDetectedFaces: 3 });
        const faces = await nativeDetector.detect(canvas);
        if (Array.isArray(faces) && faces.length > 0) {
          const sorted = faces.sort((a, b) => (b.boundingBox.width * b.boundingBox.height) - (a.boundingBox.width * a.boundingBox.height));
          const b = sorted[0].boundingBox;
          bestFace = {
            x: b.x / scale,
            y: b.y / scale,
            width: b.width / scale,
            height: b.height / scale,
            keypoints: null
          };
        }
        return { face: bestFace, available: true, imgW: natW, imgH: natH };
      } catch (nativeErr) {
        console.warn('Native FaceDetector fallback failed:', nativeErr);
        return { face: null, available: false, imgW: natW, imgH: natH };
      }
    }
    console.warn('Face detection unavailable:', mpErr);
    return { face: null, available: false, imgW: natW, imgH: natH };
  }
}

/**
 * Validates that an image contains a clear, full, uncropped human face.
 * Uses MediaPipe BlazeFace (lazy-loaded on demand) with native FaceDetector fallback.
 *
 * @param {File|Blob|string} imageSource - Cropped or raw photo to validate
 * @returns {Promise<{ ok: boolean, message?: string }>}
 */
export async function validateStudentFace(imageSource) {
  const img = await loadImageSource(imageSource);
  const { face: bestFace, available, imgW, imgH } = await detectPrimaryFace(img, 0);

  if (!available) {
    return { ok: true, bypassed: true, reason: 'unavailable' };
  }

  if (!bestFace) {
    return {
      ok: false,
      softReject: true,
      message: 'No face detected. Please make sure your full face is clearly visible in the photo.'
    };
  }

  if (bestFace.width < imgW * 0.16 || bestFace.height < imgH * 0.12) {
    return {
      ok: false,
      softReject: true,
      message: 'Your face is too small or too far. Please zoom in or move closer.'
    };
  }

  const marginX = imgW * 0.03;
  const marginY = imgH * 0.03;
  if (
    bestFace.x < marginX ||
    bestFace.y < marginY ||
    (bestFace.x + bestFace.width) > (imgW - marginX) ||
    (bestFace.y + bestFace.height) > (imgH - marginY)
  ) {
    return {
      ok: false,
      softReject: true,
      message: 'Your face is partially cut off. Please adjust zoom and position so your entire face fits inside the frame.'
    };
  }

  // Verify core facial landmarks (right eye, left eye, nose, mouth = indices 0..3) are inside frame
  if (Array.isArray(bestFace.keypoints) && bestFace.keypoints.length >= 4) {
    const corePoints = bestFace.keypoints.slice(0, 4);
    const clipped = corePoints.some(kp => kp.x < 0.05 || kp.x > 0.95 || kp.y < 0.05 || kp.y > 0.95);
    if (clipped) {
      return {
        ok: false,
        softReject: true,
        message: 'Half-face detected. Please frame both eyes, nose, and mouth clearly inside the frame.'
      };
    }
  }

  // Enforce centered face alignment inside the 3:4 portrait frame
  const faceCenterX = (bestFace.x + bestFace.width / 2) / imgW;
  const faceCenterY = (bestFace.y + bestFace.height / 2) / imgH;
  if (Math.abs(faceCenterX - 0.5) > 0.16 || faceCenterY < 0.20 || faceCenterY > 0.62) {
    return {
      ok: false,
      softReject: true,
      message: 'Please center your face inside the middle of the frame.'
    };
  }

  return { ok: true };
}

const _sharedFaceScanPromises = new Map();

/**
 * Shared in-memory cached face scan per URL/source so focal-point and crown-anchor
 * reuse ONE image fetch + ONE BlazeFace pass (prevents Google Drive 429 rate-limits).
 */
async function _getCachedFaceScan(imageSource) {
  const isStr = typeof imageSource === 'string';
  const cacheKey = isStr && !imageSource.startsWith('data:')
    ? _stripUrlQueryAndHash(imageSource)
    : null;

  if (cacheKey && _sharedFaceScanPromises.has(cacheKey)) {
    return _sharedFaceScanPromises.get(cacheKey);
  }

  const promise = (async () => {
    const img = (typeof HTMLImageElement !== 'undefined' && imageSource instanceof HTMLImageElement && imageSource.complete && imageSource.naturalWidth > 0)
      ? imageSource
      : await loadImageSource(imageSource);
    return await detectPrimaryFace(img, 480);
  })();

  if (cacheKey) {
    _sharedFaceScanPromises.set(cacheKey, promise);
    promise.catch(() => _sharedFaceScanPromises.delete(cacheKey));
  }

  return promise;
}

/**
 * Computes CSS object-position focal percentages { x, y } centered on the detected face,
 * mapping 3:4 head position onto 1:1 square/circle containers without clipping the head.
 *
 * @param {File|Blob|string|HTMLImageElement} imageSource
 * @returns {Promise<{ x: number, y: number } | null>}
 */
export async function detectFaceFocalPoint(imageSource) {
  try {
    const { face, imgW, imgH } = await _getCachedFaceScan(imageSource);
    if (!face || !imgW || !imgH) return null;

    const faceCenterXFrac = (face.x + face.width / 2) / imgW;
    // BlazeFace box starts near eyebrows; 0.32 down the box approximates true head+face center
    const headCenterYFrac = (face.y + face.height * 0.32) / imgH;

    // For a 3:4 portrait inside a 1:1 container, object-position Y% maps visible center to 0.375 + 0.25*(Y/100)
    const ratio = imgW / imgH;
    let focusY;
    if (ratio < 0.95) {
      const span = Math.max(0.05, 1 - ratio);
      const minCenter = (1 - span) / 2;
      focusY = ((headCenterYFrac - minCenter) / span) * 100;
    } else {
      focusY = headCenterYFrac * 100;
    }

    let focusX = faceCenterXFrac * 100;
    if (ratio > 1.05) {
      const spanX = Math.max(0.05, 1 - 1 / ratio);
      const minCenterX = (1 - spanX) / 2;
      focusX = ((faceCenterXFrac - minCenterX) / spanX) * 100;
    }

    return {
      x: Math.max(0, Math.min(100, Math.round(focusX))),
      y: Math.max(0, Math.min(100, Math.round(focusY)))
    };
  } catch {
    return null;
  }
}

const _focusScanQueue = [];
let _focusScanRunning = false;

const _failedFocusUrls = new Set();

const _imgCrownMap = new WeakMap();

async function _drainFocusScanQueue() {
  if (_focusScanRunning) return;
  _focusScanRunning = true;
  try {
    while (_focusScanQueue.length > 0) {
      const { imgEl, cleanKey } = _focusScanQueue.shift();
      if (!imgEl || !imgEl.isConnected) continue;
      if (_failedFocusUrls.has(cleanKey)) continue;
      if (parseAvatarFocus(imgEl.src)) continue;
      const cache = _loadFocusCache();
      if (cache[cleanKey]) {
        const [cx, cy] = cache[cleanKey].split(',').map(Number);
        if (Number.isFinite(cx) && Number.isFinite(cy)) {
          imgEl.style.objectPosition = `${cx}% ${cy}%`;
          const linked = _imgCrownMap.get(imgEl);
          const crownAnchor = _loadCrownCache()[cleanKey];
          if (linked && crownAnchor && !linked.classList.contains('hidden')) {
            _applyCrownAnchorToElement(linked, imgEl, crownAnchor);
          }
          continue;
        }
      }
      const focus = await detectFaceFocalPoint(imgEl.src);
      if (focus) {
        _saveFocusCache(cleanKey, focus);
        if (imgEl.isConnected) {
          imgEl.style.objectPosition = `${focus.x}% ${focus.y}%`;
          const linked = _imgCrownMap.get(imgEl);
          const crownAnchor = _loadCrownCache()[cleanKey];
          if (linked && crownAnchor && !linked.classList.contains('hidden')) {
            _applyCrownAnchorToElement(linked, imgEl, crownAnchor);
          }
        }
      } else {
        _failedFocusUrls.add(cleanKey);
      }
    }
  } finally {
    _focusScanRunning = false;
  }
}

/**
 * Applies cached/parsed face focal point immediately to an <img>, and queues a 1-time
 * background BlazeFace scan if the photo URL has not been scanned yet.
 */
export function hydrateAvatarFaceFocus(imgEl) {
  if (!imgEl || !imgEl.src || imgEl.src.startsWith('data:image/svg+xml')) return;
  const pos = getAvatarObjectPosition(imgEl.src, '50% 0%');
  imgEl.style.objectPosition = pos;
  if (parseAvatarFocus(imgEl.src)) return;
  const cleanKey = _stripUrlQueryAndHash(imgEl.src);
  if (!cleanKey || _failedFocusUrls.has(cleanKey) || _loadFocusCache()[cleanKey]) return;
  if (_focusScanQueue.length < 40 && !_focusScanQueue.some(item => item.imgEl === imgEl)) {
    _focusScanQueue.push({ imgEl, cleanKey });
    _drainFocusScanQueue();
  }
}

const _CROWN_CACHE_KEY = 'topscore_head_crown_v17';
let _crownCacheObj = null;
const _failedCrownUrls = new Set();
const _crownScanQueue = [];
let _crownScanRunning = false;

function _loadCrownCache() {
  if (_crownCacheObj) return _crownCacheObj;
  try {
    _crownCacheObj = JSON.parse(localStorage.getItem(_CROWN_CACHE_KEY) || '{}') || {};
  } catch {
    _crownCacheObj = {};
  }
  return _crownCacheObj;
}

function _saveCrownCache(cleanKey, anchor) {
  if (!cleanKey || !anchor) return;
  let disk = {};
  try {
    disk = JSON.parse(localStorage.getItem(_CROWN_CACHE_KEY) || '{}') || {};
  } catch {}
  const cache = { ...disk, ..._loadCrownCache() };
  cache[cleanKey] = {
    x: Math.round(anchor.x * 1000) / 1000,
    y: Math.round(anchor.y * 1000) / 1000,
    w: Math.round(anchor.w * 1000) / 1000,
    a: Math.round(anchor.a * 10) / 10
  };
  _crownCacheObj = cache;
  const keys = Object.keys(cache);
  if (keys.length > 500) {
    keys.slice(0, keys.length - 500).forEach(k => delete cache[k]);
  }
  try {
    localStorage.setItem(_CROWN_CACHE_KEY, JSON.stringify(cache));
  } catch {}
}

/**
 * Detects normalized head-top crown anchor { x, y, w, a } from a student portrait.
 * Uses MediaPipe BlazeFace (with native FaceDetector fallback) and computes the
 * crown sitting point along the head's tilted axis above the eyebrows/forehead.
 *
 * @param {File|Blob|string|HTMLImageElement} imageSource
 * @returns {Promise<{ x: number, y: number, w: number, a: number } | null>}
 */
export async function detectHeadCrownAnchor(imageSource) {
  try {
    const { face, imgW, imgH } = await _getCachedFaceScan(imageSource);
    if (!face || !imgW || !imgH) return null;

    let angleDeg = 0;
    let headTopX;
    let headTopY;
    let wFrac;

    if (Array.isArray(face.keypoints) && face.keypoints.length >= 2 &&
        face.keypoints[0] && face.keypoints[1] &&
        Number.isFinite(face.keypoints[0].x) && Number.isFinite(face.keypoints[1].x)) {
      const k0 = face.keypoints[0];
      const k1 = face.keypoints[1];
      const left = k0.x <= k1.x ? k0 : k1;
      const right = k0.x <= k1.x ? k1 : k0;
      const dx = (right.x - left.x) * imgW;
      const dy = (right.y - left.y) * imgH;
      const eyeDist = Math.hypot(dx, dy);

      if (Math.abs(dx) > 1) {
        angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
        angleDeg = Math.max(-24, Math.min(24, angleDeg));
      }

      const eyeMidX = ((left.x + right.x) / 2) * imgW;
      const eyeMidY = ((left.y + right.y) / 2) * imgH;

      // Follow real head tilt cleanly (only snap microscopic jitter < 3° to 0°)
      if (Math.abs(angleDeg) < 3) {
        angleDeg = 0;
      } else {
        angleDeg = Math.max(-20, Math.min(20, angleDeg));
      }
      const effRad = (angleDeg * Math.PI) / 180;
      // Sweet-spot vertical seat right at the upper hair/hijab crest along the true tilted head axis
      const upFromEyes = Math.max(eyeDist * 1.03, face.height * 0.51);
      headTopX = (eyeMidX + Math.sin(effRad) * upFromEyes) / imgW;
      headTopY = (eyeMidY - Math.cos(effRad) * upFromEyes) / imgH;
      // Estimate true head width from inter-eye axis (eyeDist ≈ 42%–46% of full head width)
      const estHeadWidth = Math.max(eyeDist * 2.25, face.width * 1.12);
      wFrac = Math.max(0.32, Math.min(0.68, estHeadWidth / imgW));
    } else {
      const cx = face.x + face.width / 2;
      const cy = face.y + face.height / 2;
      const upDist = face.height * 0.57;
      headTopX = cx / imgW;
      headTopY = (cy - upDist) / imgH;
      const estHeadWidth = face.width * 1.12;
      wFrac = Math.max(0.32, Math.min(0.68, estHeadWidth / imgW));
    }

    return {
      x: Math.max(0.10, Math.min(0.90, headTopX)),
      y: Math.max(0.03, Math.min(0.88, headTopY)),
      w: wFrac,
      a: angleDeg
    };
  } catch {
    return null;
  }
}

function _parseObjectPositionPct(posStr) {
  const parts = String(posStr || '50% 0%').trim().split(/\s+/);
  const parseOne = (val, fallback) => {
    if (!val) return fallback;
    if (val === 'left' || val === 'top') return 0;
    if (val === 'right' || val === 'bottom') return 1;
    if (val === 'center') return 0.5;
    if (val.endsWith('%')) {
      const n = parseFloat(val);
      return Number.isFinite(n) ? n / 100 : fallback;
    }
    return fallback;
  };
  return {
    x: parseOne(parts[0], 0.5),
    y: parseOne(parts[1], 0)
  };
}

const _crownResizeObserver = (typeof ResizeObserver !== 'undefined')
  ? new ResizeObserver((entries) => {
      for (const entry of entries) {
        const imgEl = entry.target;
        const crownEl = _imgCrownMap.get(imgEl);
        if (!crownEl || !crownEl.isConnected || crownEl.classList.contains('hidden')) {
          _crownResizeObserver.unobserve(imgEl);
          continue;
        }
        const rect = entry.contentRect;
        if (rect && rect.width >= 16 && rect.height >= 16) {
          const cleanKey = _stripUrlQueryAndHash(imgEl.src);
          const cached = cleanKey ? _loadCrownCache()[cleanKey] : null;
          if (cached) {
            _applyCrownAnchorToElement(crownEl, imgEl, cached);
          }
        }
      }
    })
  : null;

function _applyCrownAnchorToElement(crownEl, imgEl, anchor) {
  if (!crownEl || !imgEl || !anchor || !crownEl.isConnected) return;
  if (_crownResizeObserver) {
    try { _crownResizeObserver.observe(imgEl); } catch {}
  }
  const imgRect = imgEl.getBoundingClientRect();
  const parent = crownEl.offsetParent || crownEl.parentElement;
  if (!parent || imgRect.width < 16 || imgRect.height < 16) {
    crownEl.style.left = `${(anchor.x * 100).toFixed(2)}%`;
    crownEl.style.top = `${Math.max(6, anchor.y * 100).toFixed(2)}%`;
    crownEl.style.setProperty('--crown-angle', `${anchor.a.toFixed(1)}deg`);
    crownEl.classList.add('is-head-anchored');
    return;
  }

  const parentRect = parent.getBoundingClientRect();
  const natW = imgEl.naturalWidth || 900;
  const natH = imgEl.naturalHeight || 1200;

  // Map normalized image coordinates through object-fit: cover + object-position
  const scale = Math.max(imgRect.width / natW, imgRect.height / natH);
  const drawW = natW * scale;
  const drawH = natH * scale;
  const objPos = _parseObjectPositionPct(imgEl.style.objectPosition || getComputedStyle(imgEl).objectPosition);
  const offsetX = (imgRect.width - drawW) * objPos.x;
  const offsetY = (imgRect.height - drawH) * objPos.y;

  const pxInImgX = offsetX + anchor.x * drawW;
  const pxInImgY = offsetY + anchor.y * drawH;

  // Convert into crown's offsetParent coordinate space
  const targetX = (imgRect.left - parentRect.left) + pxInImgX;
  const targetY = (imgRect.top - parentRect.top) + pxInImgY;

  const isKing = crownEl.classList.contains('is-king');
  // Size derives directly from estimated full head width (anchor.w), with subtle King/Queen silhouette tuning
  const CROWN_SCALE_BOOST = isKing ? 1.04 : 0.96;
  const minPx = Math.max(16, Math.min(isKing ? 38 : 34, Math.round(imgRect.width * 0.30)));
  const maxPx = Math.max(minPx, Math.min(isKing ? 120 : 108, Math.round(imgRect.width * 0.85)));
  const crownPx = Math.max(minPx, Math.min(maxPx, Math.round(drawW * (anchor.w || 0.50) * CROWN_SCALE_BOOST)));
  const adjustedX = isKing ? (targetX + (crownPx * 0.03)) : targetX;
  const adjustedY = targetY + (crownPx * 0.08);
  // SVG viewBox is 78x46 (h/w = 0.59) and CSS shifts up by -82% (0.484 * crownPx), so keep top edge unclipped
  const halfW = crownPx * 0.50;
  const minTopPx = Math.round(crownPx * 0.49) + 2;
  const clampedX = Math.max(halfW, Math.min(parentRect.width - halfW, adjustedX));
  const clampedY = Math.max(minTopPx, Math.min(parentRect.height - 4, adjustedY));

  crownEl.style.setProperty('left', `${clampedX.toFixed(1)}px`, 'important');
  crownEl.style.setProperty('top', `${clampedY.toFixed(1)}px`, 'important');
  crownEl.style.setProperty('--crown-size', `${crownPx}px`);
  crownEl.style.setProperty('--crown-angle', `${(anchor.a || 0).toFixed(1)}deg`);
  crownEl.classList.add('is-head-anchored');
}

export function clearAvatarCrownAnchor(crownEl) {
  if (!crownEl) return;
  crownEl.classList.remove('is-head-anchored');
  crownEl.style.removeProperty('left');
  crownEl.style.removeProperty('top');
  crownEl.style.removeProperty('--crown-size');
  crownEl.style.removeProperty('--crown-angle');
}

async function _drainCrownScanQueue() {
  if (_crownScanRunning) return;
  _crownScanRunning = true;
  try {
    while (_crownScanQueue.length > 0) {
      const { crownEl, imgEl, cleanKey } = _crownScanQueue.shift();
      if (!crownEl || !imgEl || !crownEl.isConnected || !imgEl.isConnected) continue;
      if (crownEl.classList.contains('hidden')) continue;
      const cached = _loadCrownCache()[cleanKey];
      if (cached) {
        _applyCrownAnchorToElement(crownEl, imgEl, cached);
        continue;
      }
      const anchor = await detectHeadCrownAnchor(imgEl.src);
      if (anchor) {
        _saveCrownCache(cleanKey, anchor);
        if (crownEl.isConnected && imgEl.isConnected && !crownEl.classList.contains('hidden')) {
          _applyCrownAnchorToElement(crownEl, imgEl, anchor);
        }
      }
    }
  } finally {
    _crownScanRunning = false;
  }
}

/**
 * Positions a crown badge precisely on top of the detected head/hair/hijab crest
 * inside an avatar photo. Uses cached coordinates instantly; otherwise runs a
 * one-time background BlazeFace scan per photo URL (zero repeated egress).
 */
export function hydrateAvatarCrown(crownEl, imgEl) {
  if (!crownEl) return;
  if (!imgEl || !imgEl.src || imgEl.src.startsWith('data:image/svg+xml') || crownEl.classList.contains('hidden')) {
    clearAvatarCrownAnchor(crownEl);
    return;
  }
  const cleanKey = _stripUrlQueryAndHash(imgEl.src);
  if (!cleanKey) {
    clearAvatarCrownAnchor(crownEl);
    return;
  }

  _imgCrownMap.set(imgEl, crownEl);

  // One-time cleanup of stale older crown cache keys
  try {
    for (let v = 2; v <= 16; v++) localStorage.removeItem(`topscore_head_crown_v${v}`);
  } catch {}

  const cached = _loadCrownCache()[cleanKey];
  if (cached) {
    const applyWhenReady = () => {
      if (crownEl.isConnected && imgEl.isConnected && !crownEl.classList.contains('hidden')) {
        _applyCrownAnchorToElement(crownEl, imgEl, cached);
      }
    };
    if (imgEl.complete && imgEl.naturalWidth > 0) {
      requestAnimationFrame(applyWhenReady);
    } else {
      imgEl.addEventListener('load', applyWhenReady, { once: true });
    }
    return;
  }

  if (_failedCrownUrls.has(cleanKey)) return;
  if (_crownScanQueue.length < 40 && !_crownScanQueue.some(item => item.crownEl === crownEl)) {
    _crownScanQueue.push({ crownEl, imgEl, cleanKey });
    _drainCrownScanQueue();
  }
}
