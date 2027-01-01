/* Mis vuelos de prueba: récord personal del PPM, guardado solo en este equipo (IndexedDB). Sin cuentas ni servidor: nada sale del equipo
   salvo los archivos que el PPM exporte. Recibe de la app, en iniciar(), cómo entregar archivos y dibujar el PDF. */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const AVISO = 'Apoyo personal del PPM. No reemplaza los registros oficiales de vuelo.';
  const plano = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const isoHoy = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const txtFecha = iso => iso.slice(8) + MES[+iso.slice(5, 7) - 1] + iso.slice(0, 4);
  function isoDe(t) {   // 08DIC2026 → 2026-12-08; null si no es una fecha
    const m = String(t || '').toUpperCase().match(/^\s*(\d{1,2})\s*([A-Z]{3})[A-Z]*\s*(\d{4})\s*$/), i = m ? MES.indexOf(m[2]) : -1;
    if (i < 0) return null;
    const d = new Date(+m[3], i, +m[1]); return d.getMonth() === i && d.getDate() === +m[1] ? isoHoy(d) : null;
  }
  const nuevoId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

  /* ---------- base de datos del equipo: 'vuelos' (datos) y 'pdf' (archivo, aparte para que la lista abra rápido) ---------- */
  let conex;
  const db = () => conex = conex || new Promise((ok, mal) => {
    const r = indexedDB.open('mtf-vuelos', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('vuelos', { keyPath: 'id' }); r.result.createObjectStore('pdf'); };
    r.onsuccess = () => { r.result.onclose = () => { conex = null; }; ok(r.result); };
    r.onerror = () => { conex = null; mal(r.error); };
  });
  async function tx(modo, f) {
    const d = await db();
    return new Promise((ok, mal) => { const t = d.transaction(['vuelos', 'pdf'], modo); let r; t.oncomplete = () => ok(r && 'result' in r ? r.result : r); t.onerror = t.onabort = () => mal(t.error || new Error('no se pudo guardar')); r = f(t.objectStore('vuelos'), t.objectStore('pdf')); });
  }
  const lee = id => tx('readonly', v => v.get(id));
  const leePDF = id => tx('readonly', (v, p) => p.get(id));
  const todos = async () => (await tx('readonly', v => v.getAll())).sort((a, b) => b.iso.localeCompare(a.iso) || b.creado - a.creado);
  const escribe = (r, pdf) => tx('readwrite', (v, p) => { v.put(r); if (pdf) p.put(pdf, r.id); });

  /* ---------- de la hoja al récord. Se copia el texto de cada tarea para que el récord no cambie si cambia la app ---------- */
  function desdeHoja(S, E) {
    const h = S.h, tareas = [];
    const sub = (id, t) => { const m = S.m[id]; return m === 'ok' || m === 'x' ? [{ t, m, n: m === 'x' ? S.note[id] || '' : '' }] : []; };
    for (const s of MTF.SECTIONS) {
      let g = null;
      for (const it of s.items) {
        const hechos = it.dual || s.id === 'eco' ? [...sub(it.id + '_1', 'Motor #1'), ...sub(it.id + '_2', 'Motor #2')] : sub(it.id, it.sub ? it.t : '');
        if (!it.sub) { g = { k: it.id, sec: s.t, t: it.t, p: [] }; tareas.push(g); }
        g.p.push(...hechos);
      }
    }
    const lleno = re => Object.keys(S.v).some(k => re.test(k) && S.v[k] !== '');
    for (const [k, t, re] of [['tb', 'Main Rotor Track and Balance', /^tb_/], ['vib', 'Vibration Data', /^v\d$/]]) if (lleno(re)) tareas.push({ k, sec: 'PÁGINA 2', t, p: [{ t: '', m: 'ok', n: '' }] });
    const ts = tareas.filter(t => t.p.length);
    return { iso: isoDe(h.date) || isoHoy(), fecha: h.date || '', aeronave: (h.aircraft || '').trim(), horas: h.hours || '', tipo: h.ptype || '', proposito: h.purpose === 'Otro' ? h.pother || 'Otro' : h.purpose || '',
      grado: h.grade || '', ppm: (h.name || '').trim(), unidad: h.unit || '', tareas: ts, equis: ts.reduce((n, t) => n + t.p.filter(x => x.m === 'x').length, 0), adv: E.count.adv || 0, prec: E.count.prec || 0 };
  }
  /* Guarda o actualiza. La misma hoja actualiza su vuelo; si ya es otra aeronave u otra fecha es otro vuelo, y no se pisa el anterior. */
  async function guardar(S, E, pdf, nombre) {
    const d = desdeHoja(S, E), ant = S.vid ? await lee(S.vid) : null, mismo = ant && ant.aeronave === d.aeronave && ant.iso === d.iso;
    if (ant && !mismo || !S.vid) S.vid = nuevoId();
    const ya = Date.now();
    await escribe({ ...d, id: S.vid, creado: mismo ? ant.creado : ya, cambio: ya, resp: false, archivo: nombre }, pdf.slice().buffer);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return { nuevo: !mismo, sinResp: (await todos()).filter(r => !r.resp).length };
  }

  /* ---------- respaldo con clave: AES-GCM con llave PBKDF2. Sin la clave no se puede leer, y nadie la puede recuperar ---------- */
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32766) s += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 32766))); return s; };   // trozos múltiplos de 3
  const de64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function llave(clave, sal, vueltas) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: vueltas }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function haceRespaldo(clave) {
    const rs = await todos(), pdfs = await Promise.all(rs.map(r => leePDF(r.id)));
    const cab = new TextEncoder().encode(JSON.stringify(rs.map((r, i) => ({ r, n: pdfs[i] ? pdfs[i].byteLength : 0 }))));
    const u = new Uint8Array(4 + cab.length + pdfs.reduce((n, p) => n + (p ? p.byteLength : 0), 0));
    new DataView(u.buffer).setUint32(0, cab.length); u.set(cab, 4);
    let at = 4 + cab.length; for (const p of pdfs) if (p) { u.set(new Uint8Array(p), at); at += p.byteLength; }
    const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), vueltas = 600000;
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await llave(clave, sal, vueltas), u);
    return { rs, blob: new Blob([JSON.stringify({ app: 'mtf-uh60l', respaldo: 1, vueltas, sal: b64(sal), iv: b64(iv), datos: b64(new Uint8Array(c)) })], { type: 'application/json' }) };
  }
  const marcaResp = rs => tx('readwrite', v => { rs.forEach(x => { const q = v.get(x.id); q.onsuccess = () => { const r = q.result; if (r && r.cambio === x.cambio) { r.resp = true; v.put(r); } }; }); });
  function limpia(r) {   // un respaldo es un archivo de afuera: solo entran los campos conocidos, con su tipo
    const s = x => String(x ?? '').slice(0, 2000), n = x => Number.isFinite(+x) ? +x : 0;
    if (!r || !/^[0-9a-f]{24}$/.test(r.id) || !/^\d{4}-(0[1-9]|1[0-2])-\d\d$/.test(r.iso) || !Array.isArray(r.tareas)) throw new Error('formato');
    const o = { id: r.id, iso: r.iso, creado: n(r.creado), cambio: n(r.cambio), resp: true, equis: n(r.equis), adv: n(r.adv), prec: n(r.prec) };
    for (const k of ['fecha', 'aeronave', 'horas', 'tipo', 'proposito', 'grado', 'ppm', 'unidad', 'archivo']) o[k] = s(r[k]);
    o.tareas = r.tareas.map(t => ({ k: s(t.k), sec: s(t.sec), t: s(t.t), p: (Array.isArray(t.p) ? t.p : []).map(p => ({ t: s(p.t), m: p.m === 'x' ? 'x' : 'ok', n: s(p.n) })) }));
    return o;
  }
  async function restaura(file, clave) {
    let j; try { j = JSON.parse(await file.text()); } catch (e) { j = null; }
    if (!j || j.app !== 'mtf-uh60l' || j.respaldo !== 1 || !(j.vueltas >= 1e5 && j.vueltas <= 5e6)) throw new Error('Ese archivo no es un respaldo de Mis vuelos de prueba.');
    let u; try { u = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: de64(j.iv) }, await llave(clave, de64(j.sal), j.vueltas), de64(j.datos))); }
    catch (e) { throw new Error('La clave no corresponde a este respaldo, o el archivo está dañado.'); }
    const largo = new DataView(u.buffer).getUint32(0); let at = 4 + largo, nuevos = 0, act = 0, igual = 0;
    const lista = JSON.parse(new TextDecoder().decode(u.subarray(4, at))).map(({ r, n }) => { const pdf = n ? u.slice(at, at + n).buffer : null; at += n; return [limpia(r), pdf]; });
    for (const [r, pdf] of lista) {
      const a = await lee(r.id);
      if (a && a.cambio >= r.cambio) { igual++; continue; }
      try { await escribe(r, pdf); } catch (e) {
        const van = nuevos + act + igual; RS = await todos();
        throw new Error(`${e && e.name === 'QuotaExceededError' ? 'Este equipo no tiene espacio para todo el respaldo.' : 'No se pudo guardar todo el respaldo.'} Quedaron ${van} de ${pl(lista.length, 'vuelo', 'vuelos')}. Libere espacio y traiga el mismo archivo otra vez: sigue donde quedó.`);
      }
      a ? act++ : nuevos++;
    }
    return { nuevos, act, igual };
  }

  /* ---------- exportar ---------- */
  const vez = (t, rs) => rs.filter(r => r.tareas.some(x => x.k === t));
  function resumen(rs) {   // cada tarea: cuántos vuelos la tienen y la última fecha, en el orden de la hoja
    const m = new Map();
    for (const r of rs) for (const t of r.tareas) { const x = m.get(t.k) || { k: t.k, sec: t.sec, t: t.t, n: 0, ult: '', x: 0 }; x.n++; if (r.iso > x.ult) x.ult = r.iso; if (t.p.some(p => p.m === 'x')) x.x++; m.set(t.k, x); }
    const orden = Object.keys(MTF.ITEMS), pos = k => { const i = orden.indexOf(k); return i < 0 ? 1e4 : i; };
    return [...m.values()].sort((a, b) => pos(a.k) - pos(b.k));
  }
  const ppmDe = r => [r.grado, r.ppm].filter(Boolean).join(' ') || 'Sin nombre';
  const resul = r => r.equis ? pl(r.equis, 'deficiencia', 'deficiencias') : 'Sin deficiencias';

  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  function zip(arch) {   // zip sin compresión: lo que pide un .xlsx
    const T = new TextEncoder(), loc = [], cen = []; let at = 0;
    for (const [nom, txt] of arch) {
      const n = T.encode(nom), d = T.encode(txt); let c = ~0; for (const b of d) c = CRC[(c ^ b) & 255] ^ c >>> 8; c = ~c >>> 0;
      const campos = v => { v.setUint16(0, 20, 1); v.setUint16(2, 0x800, 1); v.setUint16(8, 0x21, 1); v.setUint32(10, c, 1); v.setUint32(14, d.length, 1); v.setUint32(18, d.length, 1); v.setUint16(22, n.length, 1); };
      const l = new Uint8Array(30), lv = new DataView(l.buffer); lv.setUint32(0, 0x04034b50, 1); campos(new DataView(l.buffer, 4));
      const e = new Uint8Array(46), ev = new DataView(e.buffer); ev.setUint32(0, 0x02014b50, 1); ev.setUint16(4, 20, 1); campos(new DataView(e.buffer, 6)); ev.setUint32(42, at, 1);
      loc.push(l, n, d); cen.push(e, n); at += 30 + n.length + d.length;
    }
    const f = new Uint8Array(22), v = new DataView(f.buffer); v.setUint32(0, 0x06054b50, 1); v.setUint16(8, arch.length, 1); v.setUint16(10, arch.length, 1); v.setUint32(12, cen.reduce((n, x) => n + x.length, 0), 1); v.setUint32(16, at, 1);
    return new Blob([...loc, ...cen, f], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function excel(rs) {
    const X = s => esc(String(s ?? '').replace(/[^\t\n\x20-\uD7FF\uE000-\uFFFD]/g, ''));
    const col = i => String.fromCharCode(65 + i), dia = iso => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8)) - Date.UTC(1899, 11, 30)) / 864e5);
    const num = x => x !== '' && Number.isFinite(+x) ? +x : x;
    const celda = (x, r, c, cab) => { const ref = col(c) + r; return x && x.iso ? `<c r="${ref}" s="2"><v>${dia(x.iso)}</v></c>` : typeof x === 'number' ? `<c r="${ref}"><v>${x}</v></c>` : `<c r="${ref}" t="inlineStr"${cab ? ' s="1"' : ''}><is><t xml:space="preserve">${X(x)}</t></is></c>`; };
    const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const hoja = (filas, anchos) => `${H}<worksheet ${NS}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${filas.map((f, i) => `<row r="${i + 1}">${f.map((x, c) => celda(x, i + 1, c, !i)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${col(anchos.length - 1)}${filas.length}"/></worksheet>`;
    const hojas = [
      ['Vuelos', hoja([['Fecha', 'Aeronave', 'Horas aeronave', 'Tipo', 'Propósito', 'Tareas', 'Deficiencias (X)', 'Advertencias', 'Precauciones', 'Grado', 'PPM', 'Unidad'], ...rs.map(r => [{ iso: r.iso }, r.aeronave, num(r.horas), r.tipo, r.proposito, r.tareas.length, r.equis, r.adv, r.prec, r.grado, r.ppm, r.unidad])], [13, 12, 15, 8, 46, 9, 17, 14, 14, 8, 38, 11])],
      ['Tareas por vuelo', hoja([['Fecha', 'Aeronave', 'Tipo', 'Sección', 'Tarea', 'Marca', 'Deficiencia', 'PPM'], ...rs.flatMap(r => r.tareas.map(t => { const x = t.p.filter(p => p.m === 'x'); return [{ iso: r.iso }, r.aeronave, r.tipo, t.sec, t.t, x.length ? 'X' : '✓', x.map(p => (p.t ? p.t + ': ' : '') + p.n).join('; '), r.ppm]; }))], [13, 12, 8, 30, 44, 8, 50, 38])],
      ['Resumen de tareas', hoja([['Sección', 'Tarea', 'Vuelos', 'Con deficiencia', 'Última vez'], ...resumen(rs).map(t => [t.sec, t.t, t.n, t.x, { iso: t.ult }])], [38, 46, 9, 17, 13])]];
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip([
      ['[Content_Types].xml', `${H}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${H}<workbook ${NS} xmlns:r="${R}"><sheets>${hojas.map((h, i) => `<sheet name="${h[0]}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId9" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${H}<styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`],
      ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, h[1]])]);
  }
  async function recordPDF(rs, filtro) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib, doc = await PDFDocument.create(), f = await doc.embedFont(StandardFonts.Helvetica), b = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 792, Hh = 612, M = 36, neg = rgb(0, 0, 0), gris = rgb(.45, .45, .45);
    const L = s => String(s ?? '').replace(/⅛/g, '1/8').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•]/g, ' ');
    const parte = (s, w, ft, z) => { const out = ['']; for (let p of L(s).split(' ')) { const u = out[out.length - 1], j = u ? u + ' ' + p : p; if (ft.widthOfTextAtSize(j, z) <= w) { out[out.length - 1] = j; continue; } while (ft.widthOfTextAtSize(p, z) > w) p = p.slice(0, -1); if (u) out.push(p); else out[0] = p; } return out; };
    let pg, y; const pagina = () => { pg = doc.addPage([W, Hh]); y = Hh - M; };
    const t = (s, x, yy, z, ft, c) => pg.drawText(L(s), { x, y: yy, size: z, font: ft || f, color: c || neg });
    function tabla(cols, filas) {
      const cab = () => { let x = M; cols.forEach(([n, w]) => { t(n, x + 3, y - 11, 8.5, b); x += w; }); pg.drawLine({ start: { x: M, y: y - 16 }, end: { x: W - M, y: y - 16 }, thickness: 1, color: neg }); y -= 16; };
      if (y < M + 70) pagina(); cab();
      for (const fila of filas) {
        const cs = fila.map((s, i) => parte(s, cols[i][1] - 6, f, 8.5)), alto = Math.max(...cs.map(c => c.length)) * 10.5 + 6;
        if (y - alto < M + 18) { pagina(); cab(); }
        let x = M; cs.forEach((c, i) => { c.forEach((s, k) => t(s, x + 3, y - 11 - k * 10.5, 8.5)); x += cols[i][1]; });
        y -= alto; pg.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: .4, color: gris });
      }
    }
    pagina();
    const ppms = [...new Set(rs.map(ppmDe))], uno = ppms.length === 1, fs = rs.map(r => r.iso).sort();
    t('RÉCORD DE VUELOS DE PRUEBA DE MANTENIMIENTO UH-60L', M, y - 14, 15, b); y -= 34;
    const lin = [['PPM', uno ? ppms[0] : `${ppms.length} pilotos`], ['Período', `${txtFecha(fs[0])} a ${txtFecha(fs[fs.length - 1])}`], ['Vuelos', `${rs.length} (${['GMTF', 'LMTF'].map(k => `${k}: ${rs.filter(r => r.tipo === k).length}`).join(', ')})`], ['Aeronaves', String(new Set(rs.map(r => r.aeronave)).size)], ...(filtro ? [['Selección', filtro]] : [])];
    for (const [k, v] of lin) { t(k, M, y, 10, b); for (const s of parte(v, 620, f, 10)) { t(s, M + 74, y, 10); y -= 14; } } y -= 6;
    tabla(uno ? [['Fecha', 62], ['Aeronave', 62], ['Horas', 50], ['Tipo', 40], ['Propósito', 286], ['Tareas', 50], ['Resultado de la hoja', 170]] : [['Fecha', 62], ['Aeronave', 58], ['Horas', 48], ['Tipo', 38], ['Propósito', 180], ['Tareas', 42], ['Resultado de la hoja', 122], ['PPM', 170]],
      rs.map(r => [txtFecha(r.iso), r.aeronave || '-', String(r.horas).replace('.', ','), r.tipo, r.proposito, String(r.tareas.length), resul(r) + (r.adv ? `, ${pl(r.adv, 'advertencia', 'advertencias')}` : ''), ...(uno ? [] : [ppmDe(r)])]));
    y -= 26; if (y < M + 90) pagina(); t('Tareas realizadas', M, y, 12, b); y -= 8;
    tabla([['Sección', 250], ['Tarea', 290], ['Vuelos', 70], ['Última vez', 110]], resumen(rs).map(x => [x.sec, x.t, String(x.n), txtFecha(x.ult)]));
    const ps = doc.getPages(); ps.forEach((p, i) => { pg = p; t(AVISO, M, 22, 8, f, gris); const s = `Generado el ${txtFecha(isoHoy())} · Hoja ${i + 1} de ${ps.length}`; t(s, W - M - f.widthOfTextAtSize(L(s), 8), 22, 8, f, gris); });
    return doc.save();
  }

  /* ---------- pantalla ---------- */
  let el, app, RS = [], tab = 'vuelos', F, quietos = [], volverA, detalle = null, turno = 0;
  const F0 = () => ({ q: '', ac: '', ta: '', ti: '', pe: '', pp: '' });
  const filtra = () => RS.filter(r => (!F.ac || r.aeronave === F.ac) && (!F.ti || r.tipo === F.ti) && (!F.pp || ppmDe(r) === F.pp) && (!F.ta || r.tareas.some(t => t.k === F.ta))
    && (!F.pe || (F.pe[0] === 'd' ? r.iso >= isoHoy(new Date(Date.now() - 864e5 * F.pe.slice(1))) : r.iso.startsWith(F.pe)))
    && plano(F.q).split(/\s+/).every(p => !p || plano([r.fecha, txtFecha(r.iso), r.aeronave, r.tipo, r.proposito, ppmDe(r), ...r.tareas.flatMap(t => [t.t, ...t.p.flatMap(x => [x.t, x.n])])].join(' ')).includes(p)));
  const nomTarea = k => { for (const r of RS) for (const t of r.tareas) if (t.k === k) return t.t; return ''; };
  const txtFiltro = () => [F.q && `"${F.q}"`, F.ac, F.ta && nomTarea(F.ta), F.ti, F.pe && (F.pe[0] === 'd' ? `últimos ${F.pe.slice(1)} días` : F.pe), F.pp].filter(Boolean).join(', ');
  const marca = r => (r.equis ? `<span class="mv-x">X ${esc(resul(r))}</span>` : `<span class="mv-ok">✓ Sin deficiencias</span>`) + (r.adv ? ` · <span class="mv-x">${pl(r.adv, 'advertencia', 'advertencias')}</span>` : '');
  const btn = (a, t, g, x) => `<button class="btn${g ? ' ghost' : ''}" type="button" data-mv="${a}" ${x || ''}>${t}</button>`;
  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const iOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

  function avisos() {
    const sin = RS.filter(r => !r.resp), viejo = sin.some(r => Date.now() - r.cambio > 15 * 864e5);
    return (iOS() && !instalada() && !app.muestra ? '<p class="mv-av"><b>Abra la app desde la pantalla de inicio.</b> En Safari toque Compartir y luego Agregar a inicio. El iPhone puede borrar lo guardado en una página que no se usa, y los vuelos guardados en Safari no aparecen en la app instalada.</p>' : '')
      + (sin.length >= 5 || viejo ? `<p class="mv-av"><b>${pl(sin.length, 'vuelo sin respaldo', 'vuelos sin respaldo')}.</b> Si este equipo se daña o se pierde, se pierden. ${btn('tab', 'Hacer respaldo', 1, 'data-tab="resp"')}</p>` : '');
  }
  const sel = (k, todos, ops) => `<select data-mf="${k}" aria-label="${esc(todos)}"><option value="">${esc(todos)}</option>${ops.map(([v, t]) => `<option value="${esc(v)}" ${F[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const unicos = f => [...new Set(RS.map(f))].filter(Boolean).sort().map(x => [x, x]);
  function vistaVuelos() {
    if (!RS.length) return `${avisos()}<div class="mv-vacio"><h2>Todavía no hay vuelos</h2><p>Cada vez que genere el PDF de una hoja, el vuelo queda guardado aquí con sus tareas y su PDF.</p></div>`;
    const secs = new Map(); resumen(RS).forEach(t => secs.set(t.sec, [...(secs.get(t.sec) || []), t])); const ppms = unicos(ppmDe);
    return `${avisos()}<div class="mv-filtros"><input type="search" data-mf="q" value="${esc(F.q)}" placeholder="Buscar matrícula, fecha o tarea" aria-label="Buscar matrícula, fecha o tarea" autocomplete="off" enterkeyhint="search">
      ${sel('ac', 'Todas las aeronaves', unicos(r => r.aeronave))}
      <select data-mf="ta" aria-label="Todas las tareas"><option value="">Todas las tareas</option>${[...secs].map(([s, ts]) => `<optgroup label="${esc(s)}">${ts.map(t => `<option value="${esc(t.k)}" ${F.ta === t.k ? 'selected' : ''}>${esc(t.t)}</option>`).join('')}</optgroup>`).join('')}</select>
      ${sel('ti', 'GMTF y LMTF', unicos(r => r.tipo))}${sel('pe', 'Todas las fechas', [['d30', 'Últimos 30 días'], ['d90', 'Últimos 90 días'], ...unicos(r => r.iso.slice(0, 4)).reverse()])}${ppms.length > 1 ? sel('pp', 'Todos los PPM', ppms) : ''}</div>
      <div id="mvRes">${resultados()}</div>`;
  }
  function resultados() {
    const rs = filtra(), con = k => rs.filter(r => r.tipo === k).length, hay = txtFiltro();
    return `<div class="mv-cta" aria-live="polite"><p><b>${rs.length}</b>${rs.length === 1 ? 'vuelo de prueba' : 'vuelos de prueba'}</p><p><b>${con('GMTF')}</b>GMTF</p><p><b>${con('LMTF')}</b>LMTF</p><p><b>${new Set(rs.map(r => r.aeronave)).size}</b>aeronaves</p></div>
      ${hay ? `<p class="mv-fil"><span>Selección: ${esc(hay)}</span>${btn('limpiar', 'Ver todos', 1)}</p>` : ''}
      ${rs.length ? `<div class="mv-lista">${rs.map(r => `<button type="button" class="mv-v" data-mv="ver" data-id="${esc(r.id)}"><span class="mv-f">${esc(txtFecha(r.iso))}</span><b>${esc(r.aeronave || 'Sin aeronave')}</b><span class="mv-t">${esc(r.tipo)}</span><span class="mv-p">${esc(r.proposito || 'Sin propósito')}</span><span class="mv-r">${pl(r.tareas.length, 'tarea', 'tareas')} · ${marca(r)}</span></button>`).join('')}</div>
      <div class="mv-exp"><h3>Sacar este récord como evidencia</h3><p class="lead">${hay ? 'Lleva solo los vuelos de la selección.' : 'Lleva todos los vuelos de la lista.'}</p><div class="acts">${btn('pdf', 'Récord en PDF')}${btn('xls', 'Récord en Excel', 1)}</div><div id="mvOut" aria-live="polite"></div></div>` : '<p class="mv-vacio">Ningún vuelo coincide. Cambie la búsqueda o toque Ver todos.</p>'}`;
  }
  function vistaTareas() {
    const ts = resumen(RS); if (!ts.length) return '<p class="mv-vacio">Aquí verá cuántas veces ha hecho cada tarea y cuándo fue la última.</p>';
    const secs = new Map(); ts.forEach(t => secs.set(t.sec, [...(secs.get(t.sec) || []), t]));
    return `<p class="lead">Cuántos vuelos tienen cada tarea y cuándo fue la última. Toque una tarea para ver esos vuelos.</p>${[...secs].map(([s, l]) => `<h3 class="mv-sec">${esc(s)}</h3><div class="mv-tareas">${l.map(t => `<button type="button" data-mv="tarea" data-k="${esc(t.k)}"><span>${esc(t.t)}</span><small>Última: ${esc(txtFecha(t.ult))}</small><b>${t.n}</b></button>`).join('')}</div>`).join('')}`;
  }
  function vistaResp() {
    const sin = RS.filter(r => !r.resp).length;
    return `<section class="card"><h2>Hacer una copia de respaldo</h2><p class="lead">${RS.length ? `Un solo archivo con ${pl(RS.length, 'vuelo', 'vuelos')} y sus PDF, cerrado con una clave. ${sin ? `${pl(sin, 'vuelo no está', 'vuelos no están')} en ningún respaldo.` : 'Todos los vuelos ya están en un respaldo.'}` : 'Cuando tenga vuelos guardados podrá sacar aquí su respaldo.'}</p>
      <form id="mvHace" class="grid"><label class="f"><b>Clave del respaldo (mínimo 8 caracteres)</b><input type="password" id="mvC1" autocomplete="new-password" minlength="8" required></label><label class="f"><b>Repita la clave</b><input type="password" id="mvC2" autocomplete="new-password" required></label>
      <p class="mv-clave">Anote la clave. Sin ella el respaldo no se puede abrir, y nadie la puede recuperar.</p><button class="btn" ${RS.length ? '' : 'disabled'}>Crear respaldo</button></form><div id="mvOut" aria-live="polite"></div></section>
      <section class="card"><h2>Traer un respaldo a este equipo</h2><p class="lead">Suma los vuelos del archivo a los que ya están aquí. No borra ni repite ninguno.</p>
      <form id="mvTrae" class="grid"><label class="f"><b>Archivo de respaldo</b><input type="file" id="mvArch" required></label><label class="f"><b>Clave del respaldo</b><input type="password" id="mvC3" autocomplete="off" required></label><button class="btn ghost">Traer respaldo</button></form><div id="mvOut2" aria-live="polite"></div></section>`;
  }
  function vistaDetalle(r) {
    const kv = [['Fecha', txtFecha(r.iso)], ['Tipo', r.tipo], ['Propósito', r.proposito], ['Horas aeronave', String(r.horas).replace('.', ',')], ['PPM', ppmDe(r)], ['Unidad', r.unidad], ['Alertas de la app', [r.adv && pl(r.adv, 'advertencia', 'advertencias'), r.prec && pl(r.prec, 'precaución', 'precauciones')].filter(Boolean).join(', ') || 'Ninguna']].filter(x => x[1]);
    const secs = new Map(); r.tareas.forEach(t => secs.set(t.sec, [...(secs.get(t.sec) || []), t]));
    const malas = r.tareas.flatMap(t => t.p.filter(p => p.m === 'x').map(p => [t.t + (p.t ? ', ' + p.t : ''), p.n]));
    return `<section class="card"><h2>${esc(r.aeronave || 'Sin aeronave')}</h2><p class="mv-r">${marca(r)}</p><dl class="fd-kv">${kv.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
      ${malas.length ? `<h3>Deficiencias</h3><ul class="mv-malas">${malas.map(([a, b]) => `<li><b>${esc(a)}</b>${b ? `<br>${esc(b)}` : ''}</li>`).join('')}</ul>` : ''}
      <div class="acts">${btn('hoja', 'Ver la hoja en PDF', 0, `data-id="${esc(r.id)}"`)}</div><div id="mvOut" aria-live="polite"></div></section>
      <section class="card"><h2>${pl(r.tareas.length, 'tarea realizada', 'tareas realizadas')}</h2>${[...secs].map(([s, l]) => `<details><summary><b>${esc(s)}</b> (${l.length})</summary><ul class="mv-hechas">${l.map(t => { const x = t.p.some(p => p.m === 'x'), d = t.p.filter(p => p.t); return `<li class="${x ? 'x' : ''}"><i>${x ? 'X' : '✓'}</i><span>${esc(t.t)}${d.length ? `<small>${d.map(p => esc(p.t) + (p.m === 'x' ? ' (X)' : '')).join(' · ')}</small>` : ''}</span></li>`; }).join('')}</ul></details>`).join('')}</section>
      <div id="mvBorra" class="acts">${btn('borrar', 'Borrar este vuelo del récord', 1)}</div>`;
  }
  function pinta() {
    if (!el) return; turno++;
    const r = detalle && RS.find(x => x.id === detalle);
    el.querySelector('.mv-cab').innerHTML = `${btn(r ? 'atras' : 'cerrar', r ? '‹ Mis vuelos' : '‹ Volver', 1)}<h1 tabindex="-1">${r ? 'Vuelo de prueba' : 'Mis vuelos de prueba'}</h1>`;
    el.querySelector('.mv-tabs').hidden = !!r;
    el.querySelector('.mv-tabs').innerHTML = [['vuelos', 'Vuelos'], ['tareas', 'Tareas'], ['resp', 'Respaldo']].map(([k, t]) => `<button class="chip" type="button" data-mv="tab" data-tab="${k}" aria-current="${tab === k}">${t}</button>`).join('');
    el.querySelector('.mv-cuerpo').innerHTML = (app.muestra ? `<p class="mv-av">${esc(app.muestra)}</p>` : '') + (r ? vistaDetalle(r) : tab === 'tareas' ? vistaTareas() : tab === 'resp' ? vistaResp() : vistaVuelos()) + `<p class="foot">${AVISO}<br>Solo se guarda en este equipo. Lo ve quien use este equipo.</p>`;
  }
  const ir = () => { pinta(); el.scrollTop = 0; el.querySelector('h1').focus({ preventScroll: true }); };
  const nombreArch = (pre, ext) => `${pre}_${isoHoy()}.${ext}`;
  /* mientras se prepara un archivo el PPM puede cambiar de pantalla: el resultado solo se pinta si sigue en la misma */
  async function trabajo(id, msg, f) {
    const out = document.getElementById(id), yo = turno; if (!out || out.dataset.ocupado) return; out.dataset.ocupado = '1'; out.innerHTML = `<p class="status">${msg}</p>`;
    try { const r = await f(); if (yo === turno && el) await r(out); } catch (e) { if (yo === turno && el) out.innerHTML = `<p class="mv-err">${esc(e.message || e)}</p>`; } finally { delete out.dataset.ocupado; }
  }
  async function clic(e) {
    const b = e.target.closest('[data-mv]'); if (!b) return; const k = b.dataset.mv;
    if (k === 'cerrar') cerrar();
    else if (k === 'atras') { const id = detalle; detalle = null; pinta(); const v = el.querySelector(`[data-id="${CSS.escape(id)}"]`); if (v) { v.scrollIntoView({ block: 'center' }); v.focus({ preventScroll: true }); } }
    else if (k === 'tab') { tab = b.dataset.tab; detalle = null; ir(); }
    else if (k === 'ver') { detalle = b.dataset.id; ir(); }
    else if (k === 'tarea') { F = F0(); F.ta = b.dataset.k; tab = 'vuelos'; ir(); }
    else if (k === 'limpiar') { F = F0(); pinta(); }
    else if (k === 'pdf') trabajo('mvOut', 'Preparando el récord en PDF…', async () => { const u = await recordPDF(filtra(), txtFiltro()); return out => app.entrega(out, nombreArch('Record_MTF', 'pdf'), new Blob([u], { type: 'application/pdf' }), 'Récord de vuelos de prueba UH-60L'); });
    else if (k === 'xls') trabajo('mvOut', 'Preparando el récord en Excel…', async () => { const x = excel(filtra()); return out => app.entrega(out, nombreArch('Record_MTF', 'xlsx'), x, 'Récord de vuelos de prueba UH-60L'); });
    else if (k === 'hoja') { const r = RS.find(x => x.id === b.dataset.id); trabajo('mvOut', 'Abriendo la hoja…', async () => { const p = await leePDF(r.id); if (!p) throw new Error('Este vuelo no tiene el PDF guardado.');
      return out => { const bl = new Blob([p], { type: 'application/pdf' }); app.entrega(out, r.archivo || 'MTF.pdf', bl, `MTF ${r.aeronave} · ${txtFecha(r.iso)}`); const h = document.createElement('div'); h.className = 'hojas'; h.textContent = 'Preparando la vista previa…'; out.append(h); return app.vista(new Uint8Array(p), URL.createObjectURL(bl), h); }; }); }
    else if (k === 'borrar') { document.getElementById('mvBorra').innerHTML = `<p class="mv-av"><b>¿Borrar este vuelo?</b> Se borra de este equipo con su PDF y no se puede deshacer.</p>${btn('ir-no', 'Conservar')}${btn('ir-si', 'Borrar', 1)}`; }
    else if (k === 'ir-no') document.getElementById('mvBorra').innerHTML = btn('borrar', 'Borrar este vuelo del récord', 1);
    else if (k === 'ir-si') { const id = detalle; try { await tx('readwrite', (v, p) => { v.delete(id); p.delete(id); }); RS = await todos(); detalle = null; if (el) ir(); } catch (x) { document.getElementById('mvBorra').innerHTML = '<p class="mv-err">No se pudo borrar. Cierre y abra la app, e intente de nuevo.</p>'; } }
  }
  function cambio(e) { const k = e.target.dataset.mf; if (!k) return; F[k] = e.target.value; turno++; document.getElementById('mvRes').innerHTML = resultados(); }
  function envio(e) {
    e.preventDefault(); const V = id => document.getElementById(id).value;
    if (e.target.id === 'mvHace') {
      const c = V('mvC1');
      trabajo('mvOut', 'Cerrando el respaldo con su clave…', async () => {
        if (c.length < 8) throw new Error('La clave debe tener mínimo 8 caracteres.'); if (c !== V('mvC2')) throw new Error('Las dos claves no son iguales. Escríbalas de nuevo.');
        const { rs, blob } = await haceRespaldo(c);
        return out => app.entrega(out, nombreArch('Respaldo_MTF', 'json'), blob, 'Respaldo de Mis vuelos de prueba', async () => { await marcaResp(rs); RS = await todos(); });
      });
    } else trabajo('mvOut2', 'Abriendo el respaldo…', async () => {
      const r = await restaura(document.getElementById('mvArch').files[0], V('mvC3')); RS = await todos();
      return () => { pinta(); document.getElementById('mvOut2').innerHTML = `<p class="mv-listo">Respaldo traído: ${pl(r.nuevos, 'vuelo nuevo', 'vuelos nuevos')}, ${pl(r.act, 'actualizado', 'actualizados')} y ${r.igual} que ya ${r.igual === 1 ? 'estaba' : 'estaban'}.</p>`; };
    });
  }
  const tecla = e => { if (e.key === 'Escape') cerrar(); };
  function cerrar() {
    if (!el) return; turno++; el.remove(); el = null; document.removeEventListener('keydown', tecla); document.body.classList.remove('con-mv');
    quietos.forEach(x => { x.inert = false; }); if (volverA && volverA.isConnected) volverA.focus({ preventScroll: true });
  }
  async function abrir() {
    if (el) return; volverA = document.activeElement; tab = 'vuelos'; F = F0(); detalle = null;
    el = document.createElement('div'); el.className = 'mv'; el.id = 'mv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Mis vuelos de prueba');
    el.innerHTML = '<div class="mv-top"><div class="mv-cab"></div><nav class="mv-tabs chips" aria-label="Partes del récord"></nav></div><div class="mv-cuerpo"></div>';
    quietos = [...document.body.children].filter(x => !x.inert && !/^(SCRIPT|STYLE)$/.test(x.tagName)); quietos.forEach(x => { x.inert = true; });
    document.body.append(el); document.body.classList.add('con-mv');
    el.addEventListener('click', clic); el.addEventListener('input', cambio); el.addEventListener('submit', envio); document.addEventListener('keydown', tecla);
    try { RS = await todos(); if (el) ir(); }
    catch (e) { if (el) { RS = []; pinta(); el.querySelector('.mv-cuerpo').innerHTML = '<p class="mv-err">Este navegador no deja guardar vuelos en el equipo. Si está en navegación privada, abra la app desde la pantalla de inicio.</p>'; } }
  }
  window.MTFVuelos = { iniciar(x) { app = { ...app, ...x }; }, abrir, guardar, _: { isoDe, desdeHoja, todos, leePDF, haceRespaldo, restaura, excel, recordPDF } };
})();
