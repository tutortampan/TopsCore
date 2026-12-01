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
  
  const bgGrad1 = isMale ? 'var(--primary-tactical, #38bdf8)' : isFemale ? '#a855f7' : 'var(--primary-tactical, #38bdf8)';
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
  <text x="120" y="138" font-family="'Inter', sans-serif" font-size="40" font-weight="800" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${initial}</text>
</svg>`;
}

/**
 * Returns a Data URI for the zero-egress SVG avatar.
 */
export function generateAvatarDataUri(name = '', gender = '') {
  const svg = generateAvatarSvg(name, gender);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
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
      sy = (img.height - sHeight) * 0.35;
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

  const { syncToSheets } = await import('../sheets-sync.js');
  const upRes = await syncToSheets('uploadPhoto', {
    institution: meta.institution || 'CEC',
    program: meta.program || '',
    batch: meta.batch || '',
    studentName: meta.studentName || String(studentId || 'student_' + Date.now()),
    base64: compressedDataUrl,
    mimeType: compressedDataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg',
    overwrite: true
  });

  if (upRes && upRes.ok && upRes.photoUrl && /^https?:\/\//i.test(upRes.photoUrl)) {
    return upRes.photoUrl;
  }

  throw new Error(upRes?.error || 'Google Drive photo upload failed. Please try again.');
}

/**
 * Cache-busting URL helper with graceful fallback to zero-egress SVG avatar.
 */
export function getBustedAvatarUrl(url, name = '', gender = '') {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return generateAvatarDataUri(name, gender);
  }
  const clean = url.trim();
  if (clean.startsWith('data:')) return clean;
  const separator = clean.includes('?') ? '&' : '?';
  return `${clean}${separator}t=${Date.now()}`;
}
