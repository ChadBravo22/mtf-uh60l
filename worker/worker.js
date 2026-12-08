// Servidor intermedio (Cloudflare Worker) para leer fotos de CDU/PDU con Claude.
// La clave de Anthropic queda aquí como secreto; nunca llega al celular ni al repositorio.
//
// Variables (Settings → Variables and Secrets del Worker):
//   ANTHROPIC_API_KEY  (secreto)  clave de la consola de Anthropic
//   APP_CODE           (secreto, opcional)  si existe, la app pide este código; si no existe, no se pide
//   ALLOWED_ORIGINS    (texto)    origen de la app, ej. https://usuario.github.io
//   MODEL              (texto, opcional) modelo de Claude; por defecto claude-sonnet-5-5

const MAX_IMAGES = 2;
const MAX_IMAGE_B64 = 6_000_000;   // ~4,5 MB por foto (la app ya las reduce a 1568 px)
const MAX_PROMPT = 20_000;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : (allowed[0] || ''),
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-App-Code',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    const json = (obj, status) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
    if (!okOrigin) return json({ error: 'Origen no autorizado' }, 403);
    if (env.APP_CODE && req.headers.get('X-App-Code') !== env.APP_CODE) return json({ error: 'Código de acceso incorrecto' }, 401);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'Falta ANTHROPIC_API_KEY en el Worker' }, 500);

    let body;
    try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
    const prompt = typeof body.prompt === 'string' ? body.prompt : '';
    const images = Array.isArray(body.images) ? body.images : [];
    if (!prompt || prompt.length > MAX_PROMPT) return json({ error: 'Instrucción vacía o demasiado larga' }, 400);
    if (!images.length || images.length > MAX_IMAGES) return json({ error: 'Envíe 1 o 2 fotos' }, 400);
    for (const im of images) {
      if (!TYPES.includes(im.media_type) || typeof im.data !== 'string' || im.data.length > MAX_IMAGE_B64) return json({ error: 'Foto no válida o muy grande' }, 400);
    }

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.MODEL || 'claude-sonnet-5-5',
        max_tokens: 4096,
        messages: [{
          role: 'user',
          content: [
            ...images.map(im => ({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })),
            { type: 'text', text: prompt }
          ]
        }]
      })
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) return json({ error: 'Límite de uso de la API alcanzado' }, 429);
    if (!r.ok) return json({ error: (j.error && j.error.message) || ('API respondió ' + r.status) }, 502);
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    if (!text.trim()) return json({ error: 'Claude no devolvió texto (stop_reason: ' + (j.stop_reason || 'desconocido') + ')' }, 502);
    return json({ text, stop_reason: j.stop_reason }, 200);
  }
};
