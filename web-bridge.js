// Puente para la versión web (GitHub Pages).
// Dentro de claude.ai la app usa window.claude (lectura de fotos con Claude y descargas).
// Fuera de claude.ai este archivo crea un window.claude equivalente:
//  - 'sample'    → envía las fotos al servidor intermedio (Cloudflare Worker) que llama a Claude con la clave oculta.
//  - 'downloads' → descarga el PDF con el navegador.
(function () {
  if (window.claude && typeof window.claude.use === 'function') return; // ya estamos en claude.ai

  const CODE_KEY = 'mtf-codigo-acceso';
  const cfg = () => window.MTF_CONFIG || {};

  const toBase64 = blob => new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => fail(new Error('no se pudo leer la foto'));
    r.readAsDataURL(blob);
  });

  function askCode(msg) {
    const c = window.prompt(msg || 'Código de acceso de la unidad para leer fotos con Claude:');
    if (c) localStorage.setItem(CODE_KEY, c.trim());
    return c ? c.trim() : null;
  }

  async function sample(prompt, opts) {
    const url = cfg().proxyUrl;
    const images = [];
    for (const b of (opts && opts.images) || []) images.push({ media_type: b.type || 'image/jpeg', data: await toBase64(b) });
    // Solo pide código si el servidor lo exige (respuesta 401). Si el Worker no tiene APP_CODE, nunca se pide.
    let code = localStorage.getItem(CODE_KEY) || '';
    for (let intento = 0; intento < 2; intento++) {
      if (opts && opts.onText) opts.onText('');
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Code': code },
        body: JSON.stringify({ prompt, images })
      });
      if (r.status === 401) {
        localStorage.removeItem(CODE_KEY);
        code = askCode(code ? 'Código de acceso incorrecto. Escríbalo de nuevo:' : undefined);
        if (!code) { const e = new Error('Código de acceso incorrecto'); e.code = 'not_granted'; throw e; }
        continue;
      }
      if (r.status === 429) { const e = new Error('Límite de uso alcanzado'); e.code = 'rate_limited'; throw e; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('servidor respondió ' + r.status));
      return { text: j.text || '', stop_reason: j.stop_reason };
    }
  }
  sample.limits = async () => ({ images: true });

  const downloads = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };

  window.claude = {
    use: async name => {
      if (name === 'sample') return cfg().proxyUrl ? sample : null;
      if (name === 'downloads') return downloads;
      return null;
    }
  };
})();
