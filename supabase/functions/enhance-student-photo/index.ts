// @ts-nocheck
// TopsCore LMS — Edge Function: enhance-student-photo
// Standardizes student portrait photos via Gemini Nano Banana (3:4, ~50% head height,
// ~22-25% headroom, 85mm f/1.8 background blur) while preserving 100% facial identity & expression.
// Supports automatic multi-account / multi-API-key rotation on 429/503 quota errors.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_IMAGE_MODEL = 'gemini-nano-banana-2.1';

const DEFAULT_PHOTO_PROMPT =
  'Outpaint or crop this photo into a balanced chest-up 3:4 portrait where the subject\'s entire head—including the top of the crown, hair, and both ears—is completely uncropped. ' +
  'Frame the final 3:4 portrait so the subject\'s head (from chin to top of hair/crown) occupies ~50% (48%–52%) of the total image height, with ~22%–25% empty headroom above the top of the head, ~25%–28% upper-chest area below the chin, and balanced ~20%–25% side margins on both the left and right sides, keeping the tip of the nose on the exact vertical centerline. ' +
  'Keep the subject\'s exact original facial identity, natural head tilt, gaze, and facial expression 100% unchanged while straightening tilted background or horizon lines if needed. ' +
  'Preserve tack-sharp focus on the subject\'s face, eyes, natural skin texture, and matte hair finish without plastic smoothing or digital overlays, while rendering the entire background behind the subject with a pronounced, creamy DSLR 85mm f/1.8 shallow depth-of-field background blur and smooth optical bokeh (keeping hair edges natural). ' +
  'Apply balanced exposure, contrast, and color levels with a warm, lifelike iPhone look.';

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function collectApiKeys(): string[] {
  const multi = Deno.env.get('GEMINI_API_KEYS') || '';
  const single = Deno.env.get('GEMINI_API_KEY') || '';
  const rawList = [
    ...multi.split(/[\r\n,;]+/),
    single,
  ]
    .map((k) => k.trim())
    .filter(Boolean);

  return [...new Set(rawList)];
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function resolveInputImage(body: Record<string, any>): Promise<{ base64: string; mimeType: string }> {
  const rawB64 = String(body.imageBase64 || '').trim();
  if (rawB64) {
    const dataUrlMatch = rawB64.match(/^data:([^;]+);base64,(.+)$/i);
    if (dataUrlMatch) {
      return {
        mimeType: dataUrlMatch[1].trim() || 'image/jpeg',
        base64: dataUrlMatch[2].trim(),
      };
    }
    return {
      mimeType: String(body.mimeType || 'image/jpeg').split(';')[0].trim() || 'image/jpeg',
      base64: rawB64,
    };
  }

  const imageUrl = String(body.imageUrl || '').trim();
  if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) {
    throw new Error('Missing valid imageBase64 or imageUrl.');
  }

  const imgResp = await fetch(imageUrl, {
    headers: { 'User-Agent': 'TopsCore-Photo-Enhancer/1.0' },
  });
  if (!imgResp.ok) {
    throw new Error(`Failed to fetch source image (${imgResp.status}).`);
  }
  const contentType = (imgResp.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
  const buf = await imgResp.arrayBuffer();
  return {
    mimeType: contentType.startsWith('image/') ? contentType : 'image/jpeg',
    base64: arrayBufferToBase64(buf),
  };
}

function extractImageFromInteraction(data: any): { data: string; mimeType: string } | null {
  if (data?.output_image?.data) {
    return {
      data: data.output_image.data,
      mimeType: data.output_image.mime_type || 'image/jpeg',
    };
  }

  const buckets = [
    ...(Array.isArray(data?.outputs) ? data.outputs : []),
    ...(Array.isArray(data?.steps) ? data.steps.flatMap((s: any) => Array.isArray(s?.content) ? s.content : []) : []),
  ];

  for (let i = buckets.length - 1; i >= 0; i--) {
    const item = buckets[i];
    if (item && item.type === 'image' && item.data) {
      return {
        data: item.data,
        mimeType: item.mime_type || 'image/jpeg',
      };
    }
  }

  return null;
}

async function callGeminiImageEdit(
  apiKey: string,
  model: string,
  prompt: string,
  imageBase64: string,
  mimeType: string
): Promise<{ ok: true; data: string; mimeType: string } | { ok: false; status: number; error: string; retryable: boolean }> {
  const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify({
      model,
      input: [
        { type: 'text', text: prompt },
        { type: 'image', mime_type: mimeType, data: imageBase64 },
      ],
      response_format: {
        type: 'image',
        aspect_ratio: '3:4',
        image_size: '1K',
      },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const retryable = resp.status === 429 || resp.status === 503 || resp.status === 403;
    return {
      ok: false,
      status: resp.status,
      error: errText || `HTTP ${resp.status}`,
      retryable,
    };
  }

  const json = await resp.json();
  const img = extractImageFromInteraction(json);
  if (!img) {
    return {
      ok: false,
      status: 502,
      error: 'Gemini returned no image output.',
      retryable: false,
    };
  }

  return { ok: true, data: img.data, mimeType: img.mimeType };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const apiKeys = collectApiKeys();
    if (!apiKeys.length) {
      return jsonResponse({
        ok: false,
        error: 'No GEMINI_API_KEYS or GEMINI_API_KEY configured in Supabase Secrets.',
      }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const { base64, mimeType } = await resolveInputImage(body);
    const prompt = String(body.customPrompt || '').trim() || DEFAULT_PHOTO_PROMPT;
    const model = String(Deno.env.get('GEMINI_IMAGE_MODEL') || DEFAULT_IMAGE_MODEL).trim();

    let lastErr: { status: number; error: string } = { status: 500, error: 'Unknown error' };

    for (let idx = 0; idx < apiKeys.length; idx++) {
      const res = await callGeminiImageEdit(apiKeys[idx], model, prompt, base64, mimeType);
      if (res.ok) {
        return jsonResponse({
          ok: true,
          imageBase64: res.data,
          mimeType: res.mimeType,
          dataUrl: `data:${res.mimeType};base64,${res.data}`,
          keyIndexUsed: idx + 1,
          totalKeys: apiKeys.length,
        });
      }

      lastErr = { status: res.status, error: res.error };
      console.warn(`enhance-student-photo key #${idx + 1}/${apiKeys.length} failed (${res.status})`);
      if (!res.retryable) break;
    }

    return jsonResponse({
      ok: false,
      error: `All ${apiKeys.length} Gemini key(s) failed. Last error (${lastErr.status}): ${lastErr.error}`,
    }, lastErr.status === 429 ? 429 : 502);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || 'Unexpected error' }, 400);
  }
});
