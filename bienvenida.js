/* Bienvenida: mensaje, Black Hawk en 3D, TEST (autochequeo real de la app) y las preguntas para empezar la hoja.
   No conoce la hoja: recibe los datos en open() y devuelve la decisión con seguir() o empezar(). */
(function () {
  const MSG = 'Somos la minoría selecta, haciendo mantenimiento de calidad.';
  // Escudo del BAMAV2 en 3D: frente, reverso y canto dorado en capas; gira con CSS (sin WebGL, funciona sin señal)
  const ESCUDO = `<span class="esc3d" role="img" aria-label="Escudo del BAMAV2"><span class="e-giro">${[-4, -3, -2, -1, 0, 1, 2, 3, 4].map(i => `<img src="bienvenida/escudo-canto.webp" alt="" style="--i:${i}">`).join('')}<img class="e-cara" src="bienvenida/escudo-bamav2.webp" alt=""><img class="e-cara e-rev" src="bienvenida/escudo-bamav2.webp" alt=""></span></span>`;
  document.querySelectorAll('.crestwrap').forEach(x => { x.innerHTML = ESCUDO; });
  const TIPOS = [['GMTF', 'General Maintenance Test Flight'], ['LMTF', 'Limited Maintenance Test Flight']];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const espera = ms => new Promise(r => setTimeout(r, ms));
  let el, o, h3d, paso, res, corrida = 0;

  /* ---------- autochequeo ---------- */
  const CHK = [
    ['Formato original de la hoja', async () => {
      const r = await fetch('formato.pdf'); if (!r.ok) return ['no', 'No cargó'];
      const b = new Uint8Array(await r.arrayBuffer());
      return String.fromCharCode(...b.slice(0, 5)) === '%PDF-' ? ['ok', 'OK'] : ['no', 'Dañado'];
    }],
    ['Límites TM 1-1520-237-10, Cap. 5', async () => {
      // Prueba con un valor conocido: 101 %RPM está en rango y 102 debe dar aviso
      const ph = MTF.MOMENTS.taxi[0].ph;
      const n = x => MTF.evaluate({ h: {}, m: {}, v: {}, note: {}, rem: {}, ill: {}, conf: {}, src: {}, bar: {}, moments: [{ uid: 't', sec: 'taxi', t: 'TEST', ph, ctx: { np1: x, nr: x, np2: x } }] }).warn.filter(w => /RPM/.test(w.t)).length;
      return n(101) === 0 && n(102) === 3 ? ['ok', 'OK'] : ['no', 'Falla'];
    }],
    ['Conexión para leer las fotos', async () => {
      const url = (window.MTF_CONFIG || {}).proxyUrl;
      if (!url) return window.claude && await window.claude.use('sample') ? ['ok', 'OK'] : ['av', 'No disponible'];
      if (!navigator.onLine) return ['av', 'Sin señal'];
      const c = new AbortController(), t = setTimeout(() => c.abort(), 4000);
      try { await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: c.signal }); return ['ok', 'OK']; }   // solo toca el servidor; no lee nada ni gasta
      catch (e) { return ['av', 'Sin conexión']; } finally { clearTimeout(t); }
    }],
    ['Guardado en este dispositivo', async () => {
      try { localStorage.setItem('mtf-test', '1'); const ok = localStorage.getItem('mtf-test') === '1'; localStorage.removeItem('mtf-test'); return ok ? ['ok', 'OK'] : ['no', 'No guarda']; }
      catch (e) { return ['no', 'No guarda']; }
    }]
  ];

  async function test() {
    const yo = ++corrida; res = CHK.map(() => null); paso = 'test'; pinta();
    if (h3d) h3d.speed(16);
    for (let i = 0; i < CHK.length; i++) {
      const [r] = await Promise.all([CHK[i][1]().catch(() => ['no', 'Falla']), espera(420)]);
      if (yo !== corrida || !el) return;
      res[i] = r; marca();
    }
    await espera(350); if (yo !== corrida || !el) return;
    paso = 'fin'; pinta();
  }
  function marca() {
    el.querySelectorAll('.h-seg i').forEach((s, i) => { const r = res && res[Math.floor(i / 5)];
      s.className = r ? r[0] : !res && o.hoja && i < Math.round(o.hoja.avance[0] / o.hoja.avance[1] * 20) ? 'ok' : ''; });
    el.querySelectorAll('.h-chk b').forEach((b, i) => { const r = res && res[i]; b.className = r ? r[0] : ''; b.textContent = r ? r[1] : '- -'; });
  }

  /* ---------- pantallas ---------- */
  const lista = () => `<ul class="h-chk">${CHK.map(c => `<li><span>${esc(c[0])}</span><b>- -</b></li>`).join('')}</ul>`;
  const btn = (a, t, g) => `<button class="btn${g ? ' ghost' : ''}" type="button" data-a="${a}">${esc(t)}</button>`;
  const ops = (arr, sel, cls) => `<div class="h-ops ${cls || ''}">${arr.map(x => { const [v, d] = Array.isArray(x) ? x : [x]; return `<button type="button" data-op="${esc(v)}" aria-pressed="${sel === v}">${esc(v)}${d ? `<small>${esc(d)}</small>` : ''}</button>`; }).join('')}</div>`;
  // Entrada: un botón por acción, cada uno siempre con el mismo color de la paleta Camaleón (nunca rojo, amarillo ni verde vivos: son operacionales).
  // Los dibujos son macizos, con degradado y sombra, para que se vean en relieve; cada máscara (m) recorta ventanas, renglones y chulo.
  const HELI = ['nuevo', 'Nuevo vuelo', '<path d="M10.500 25.500c1-2.700 3.300-4.300 6.500-4.300v4.300z"/><rect x="19.800" y="21.200" width="5" height="4.600" rx=".9"/><rect x="26.800" y="21.200" width="4" height="4.600" rx=".9"/>',
    '<rect x="3" y="10.200" width="37" height="2.700" rx="1.350"/><path d="M19.500 12h5l1.500 5.500h-8z"/><path d="M6.500 27.500C6.500 21.500 11.500 17 18.500 17H29c2.600 0 4.300 1.200 6 2.300l6.300 1.200 2-7.300c.2-.8.800-1.200 1.500-1.200s1.300.7 1.200 1.500L44.700 23c-.2 1.200-1 1.900-2.200 2.100l-8.200 1.400C32.800 30.700 29.500 33 25 33H13c-4.200 0-6.500-2.200-6.500-5.500z"/><path d="M13.700 32h2.600v3h-2.600z"/><circle cx="15" cy="36.600" r="2.700"/><path d="M27 31.500h2.400l1.600 4h-2.500z"/><circle cx="30" cy="36.600" r="2.200"/>'];
  const ICO = { nueva: HELI, tipo: HELI,
    seguir: ['seguir', 'Continuar', '<path d="M15 14.500h14M15 21h10M15 27.500h6" stroke="#000" stroke-width="2.700" stroke-linecap="round" fill="none"/><path d="m22.500 40.500 1.800-7.500L37.500 19.800a4.500 4.500 0 0 1 6.300 6.300L30.500 39.300z" stroke="#000" stroke-width="4.500" stroke-linejoin="round"/>',
      '<rect x="8" y="5" width="28" height="37" rx="5"/>', '<path d="m23.800 39.700 1.700-6 11.700-11.700 4.600 4.600-11.700 11.700zM38.700 20.500l1-1a2.800 2.800 0 0 1 4 0l.6.600a2.800 2.800 0 0 1 0 4l-1 1z"/>'],
    mis: ['mis', 'Mis vuelos', '<path d="M17.300 5v38" stroke="#000" stroke-width="1.800"/><path d="m22.300 23.500 4.200 4.300 7.500-8.600" stroke="#000" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
      '<rect x="10" y="5" width="30" height="38" rx="5"/>', '<rect x="6" y="12" width="8" height="3.400" rx="1.700"/><rect x="6" y="22.300" width="8" height="3.400" rx="1.700"/><rect x="6" y="32.600" width="8" height="3.400" rx="1.700"/>'] };
  const dibujo = ([k, , recorte, base, encima]) => `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="g-${k}" gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="43"><stop class="g1"/><stop offset="1" class="g2"/></linearGradient><mask id="m-${k}" maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48"><path d="M0 0h48v48H0z" fill="#fff"/>${recorte}</mask></defs><g fill="url(#g-${k})"><g mask="url(#m-${k})">${base}</g>${encima || ''}</g></svg>`;
  const dock = l => `<div class="h-dock">${l.map(a => `<button type="button" data-a="${a}" class="d-${ICO[a][0]}"><span>${dibujo(ICO[a])}</span>${ICO[a][1]}</button>`).join('')}</div>`;
  const R = {};
  const VISTA = {
    inicio: () => o.hoja
      ? `<h2 tabindex="-1">Tiene una hoja pendiente</h2><p>${esc(o.hoja.txt)}</p><p class="h-av"><span><b>${o.hoja.avance[0]}</b> de ${o.hoja.avance[1]} ítems marcados</span><span><b>${o.hoja.alertas}</b> ${o.hoja.alertas === 1 ? 'alerta' : 'alertas'}</span></p>${dock(['seguir', 'nueva', 'mis'])}`
      : dock(['tipo', 'mis']),
    test: () => `<h2 tabindex="-1">Revisando la app</h2>${lista()}`,
    fin: () => {
      const no = res.some(r => r[0] === 'no'), av = res.some(r => r[0] === 'av');
      return `<h2 tabindex="-1">${no ? 'La app tiene una falla' : av ? 'Lista, sin lectura de fotos' : 'App lista'}</h2>${lista()}
        ${no ? '<p>Cierre la app, ábrala con internet y repita el TEST antes de usarla.</p>' : av ? '<p>Puede trabajar la hoja; los valores se digitan a mano hasta que vuelva la conexión.</p>' : ''}
        <div class="h-pie">${btn('inicio', 'Volver al inicio')}${btn('test', 'Repetir TEST', 1)}</div>`;
    },
    borrar: () => `<h2 tabindex="-1">¿Empezar otra prueba?</h2><p>Se borra de este dispositivo la hoja ${esc(o.hoja.txt)}. Genere antes el PDF si lo necesita.</p><div class="h-pie">${btn('seguir', 'Conservar la hoja y continuar')}${btn('tipo', 'Borrar y empezar', 1)}</div>`,
    tipo: () => `<h2 tabindex="-1">¿Qué prueba hace hoy?</h2>${ops(TIPOS, R.ptype)}${o.preguntar ? '' : `<div class="h-pie">${btn('inicio', 'Atrás', 1)}</div>`}`,
    prop: () => `<h2 tabindex="-1">¿Cuál es el propósito?</h2>${ops(o.purp[R.ptype], R.purpose)}<div class="h-pie">${btn('tipo', 'Atrás', 1)}</div>`,
    aero: () => `<h2 tabindex="-1">¿En qué aeronave?</h2>${ops(o.ac.concat('Otra'), R.aircraft, 'ac')}<div class="h-pie">${btn('prop', 'Atrás', 1)}</div>`
  };
  function pinta(quieto) {
    const preg = ['tipo', 'prop', 'aero'].includes(paso);
    el.classList.toggle('preg', preg);
    el.querySelector('.h-pan').innerHTML = (preg ? `<span class="h-n">${['tipo', 'prop', 'aero'].indexOf(paso) + 1} de 3</span>` : paso === 'inicio' && !o.hoja ? '' : `<div class="h-seg" aria-hidden="true">${'<i></i>'.repeat(20)}</div>`) + VISTA[paso]();
    marca();
    if (quieto) return;
    el.scrollTop = 0; const t = el.querySelector('.h-pan h2'); if (t) t.focus({ preventScroll: true });
  }
  function clic(e) {
    const op = e.target.closest('[data-op]'), a = e.target.closest('[data-a]');
    if (op) {
      const v = op.dataset.op;
      if (paso === 'tipo') { if (R.ptype !== v) R.purpose = ''; R.ptype = v; paso = 'prop'; pinta(); }
      else if (paso === 'prop') { R.purpose = v; paso = 'aero'; pinta(); }
      else if (paso === 'aero') { R.aircraft = v; const x = { ...R }; cerrar(); o.empezar(x); }
      return;
    }
    if (!a) return;
    const k = a.dataset.a;
    if (k === 'test') test();
    else if (k === 'mis') o.mis();
    else if (k === 'seguir') { cerrar(); o.seguir(); }
    else { if (k === 'inicio') { corrida++; res = null; if (h3d) h3d.speed(6); } paso = k === 'nueva' ? 'borrar' : k; pinta(); }
  }

  /* ---------- Black Hawk ---------- */
  function carga3D() {
    if (window.BlackHawk3D) return Promise.resolve();
    return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'bienvenida/blackhawk-3d.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  async function monta() {
    try {
      await carga3D(); if (!el || h3d) return;
      const cv = el.querySelector('canvas');
      const m = h3d = BlackHawk3D.mount(cv, { base: 'bienvenida/', yaw: .62, pitch: .11, fit: 9, alto: 4.2, px: 3, y: .3, giro: 24, speed: paso === 'test' ? 16 : 6, exp: 1.25, key: 3, rim: '#DDDCBE', rimI: 2.6 });
      await m.listo; if (!el || h3d !== m) return;
      cv.hidden = false; el.querySelector('.h-3d img').hidden = true; m.draw();
    } catch (e) { if (h3d) { h3d.stop(); h3d = null; } /* sin WebGL o sin el modelo queda la imagen fija */ }
  }

  /* TEST solo para el administrador: mantener presionado el escudo 2 segundos. No es una clave; solo evita que se confunda en el uso diario */
  function admin(e) {
    let t; const no = () => { clearTimeout(t); e.classList.remove('pres'); };
    e.addEventListener('pointerdown', () => { if (paso !== 'inicio' && paso !== 'fin') return; e.classList.add('pres'); t = setTimeout(() => { no(); test(); }, 2000); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(x => e.addEventListener(x, no)); e.addEventListener('contextmenu', x => x.preventDefault());
  }

  /* Foto de fondo: cambia sola cada 8 días según la fecha del equipo, también sin señal. El ciclo se cuenta desde el 02ENE2027, con la de la cola.
     Para sumar una foto: guardarla en bienvenida/, ponerla aquí y en FILES de sw.js. */
  const FONDOS = ['cola', 'curva', 'tarde', 'selva', 'rio'], DIAS = 8;
  function fondo(h = new Date()) {
    const d = Math.floor((Date.UTC(h.getFullYear(), h.getMonth(), h.getDate()) - Date.UTC(2027, 0, 2)) / 864e5 / DIAS), n = FONDOS.length;
    return `bienvenida/fondo-${FONDOS[((d % n) + n) % n]}.jpg`;
  }

  const RESTO = () => [...document.body.children].filter(x => x !== el && !/^(SCRIPT|STYLE)$/.test(x.tagName));
  function cerrar() {
    corrida++; try { sessionStorage.setItem('mtf-hola', '1'); } catch (e) {}
    if (h3d) { h3d.stop(); h3d = null; }
    RESTO().forEach(x => { x.inert = false; }); document.body.classList.remove('con-hola'); el.remove(); el = null;
  }
  window.MTFHola = {
    vista() { try { return sessionStorage.getItem('mtf-hola') === '1'; } catch (e) { return false; } },
    /* op: { mis(): abre Mis vuelos de prueba, hoja: null | {txt, vista, avance: [hechos, total], alertas}, purp, ac, seguir(), empezar({ptype,purpose,aircraft}), preguntar } */
    open(op) {
      if (el) return; o = op; res = null; Object.assign(R, { ptype: '', purpose: '', aircraft: '' }); paso = op.preguntar ? 'tipo' : 'inicio';
      el = document.createElement('div'); el.className = 'hola'; el.id = 'hola'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Bienvenida'); el.style.setProperty('--fondo', `url(${fondo()})`);
      el.innerHTML = `<div class="h-esc"><div class="h-top">${ESCUDO}<span>MTF UH-60L Check Sheet</span></div><h1>${MSG}</h1>
        <div class="h-3d"><img src="bienvenida/blackhawk.png" alt=""><canvas hidden role="img" aria-label="Black Hawk del Ejército en 3D, girando sobre su eje; arrastre para girarlo"></canvas></div></div><div class="h-pan" aria-live="polite"></div>`;
      document.body.appendChild(el); document.body.classList.add('con-hola'); RESTO().forEach(x => { x.inert = true; });
      el.addEventListener('click', clic); admin(el.querySelector('.esc3d')); pinta(true); monta();
    }
  };
})();
