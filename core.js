/* MTF UH-60L – núcleo: esquema de la hoja, cálculos, límites y PDF.
   Fuentes: TM 1-1520-237-10 Cap. 5 (+Addendum H-60-26-AMAM-01), TM 1-1520-237-MTF, Quick Reference UH-60.
   Puede correr en el navegador o en Node (pruebas). */
(function (root) {
const D = (typeof MTF_DATA !== 'undefined') ? MTF_DATA : require('./data.js');

/* ---------- utilidades numéricas ---------- */
const num = v => (v === '' || v === null || v === undefined || isNaN(+v)) ? null : +v;
/* Campos donde "4.523" son miles y no decimales: horas, pies y libras de peso o combustible */
const MILES = /^(hours|ramp|pa|b14|c1pa|c1fuel|c3pa2?|hit_pa[12]|mp_hr[12]|firstFuel)$/;
/* Número digitado → texto que entiende num(): acepta 4.523,4 · 4523,4 · 4523.4 · 4,523.4. Si no es un número, lo deja igual. */
function parseNum(raw, key) {
  const t = String(raw ?? '').replace(/\s/g, '').replace(/[−–]/g, '-');
  if (!/^-?[\d.,]*\d[.,]?$/.test(t)) return String(raw ?? '');
  let u = t.replace(/[.,]$/, '');
  const p = u.lastIndexOf('.'), c = u.lastIndexOf(',');
  if (p >= 0 && c >= 0) { const dec = p > c ? '.' : ','; u = u.split(dec === '.' ? ',' : '.').join('').replace(dec, '.'); }
  else if (p >= 0 || c >= 0) {
    const s = p >= 0 ? '.' : ',', parts = u.split(s);
    if (parts.length > 2 || (MILES.test(key) && /^-?[1-9]\d{0,2}$/.test(parts[0]) && parts[1].length === 3)) u = parts.join('');
    else u = parts.join('.');
  }
  return isNaN(+u) ? String(raw) : u;
}
function lerp1(x, xs, ys) {
  if (x <= xs[0]) return { y: ys[0], i: 0, j: 0, f: 0 };
  const n = xs.length - 1;
  if (x >= xs[n]) return { y: ys[n], i: n, j: n, f: 0 };
  for (let i = 0; i < n; i++) if (x >= xs[i] && x <= xs[i + 1]) {
    const f = (x - xs[i]) / (xs[i + 1] - xs[i]);
    return { y: ys[i] + (ys[i + 1] - ys[i]) * f, i, j: i + 1, f };
  }
}
const fmt = (v, d = 0) => v === null || v === undefined || isNaN(v) ? '' :
  Number(v).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });

/* Tabla 2D: filas FAT, columnas PA. Devuelve valor y detalle legible de la interpolación */
function table2d(tab, fat, paCol, paLabel) {
  const fats = Object.keys(tab.rows).map(Number).sort((a, b) => a - b);
  const rowAt = f => tab.rows[String(f)];
  const lf = lerp1(fat, fats, fats);
  const fa = fats[lf.i], fb = fats[lf.j];
  const ra = lerp1(paCol, tab.pa, rowAt(fa)), rb = lerp1(paCol, tab.pa, rowAt(fb));
  const y = ra.y + (rb.y - ra.y) * (fb === fa ? 0 : (fat - fa) / (fb - fa));
  const pa1 = tab.pa[ra.i], pa2 = tab.pa[ra.j];
  const cell = (f, p) => rowAt(f)[tab.pa.indexOf(p)];
  const det = `FAT ${fa}→${fb} °C · PA ${paLabel(pa1)}→${paLabel(pa2)}: ` +
    `[${cell(fa, pa1)}, ${cell(fa, pa2)}] / [${cell(fb, pa1)}, ${cell(fb, pa2)}] ⇒ ${fmt(y, 1)}`;
  return { y, det };
}

/* Qué dato queda fuera de la tabla. Fuera de ella no se calcula: usar el valor del borde daría un resultado falso. esc: pies por unidad de columna */
function fueraTabla(tab, fat, pa, esc, lbl) {
  const fats = Object.keys(tab.rows).map(Number), f0 = Math.min(...fats), f1 = Math.max(...fats), p0 = tab.pa[0] * esc, p1 = tab.pa[tab.pa.length - 1] * esc;
  return [fat !== null && (fat < f0 || fat > f1) ? `${lbl} ${fmt(fat, fat % 1 ? 1 : 0)} °C (tabla: ${f0} a ${f1} °C)` : '',
    pa !== null && (pa < p0 || pa > p1) ? `PA ${fmt(pa)} ft (tabla: ${fmt(p0)} a ${fmt(p1)} ft)` : ''].filter(Boolean);
}

/* Caída del ETF a dos decimales: 0,90 − 0,85 da 0,05000000000000004 en coma flotante y superaría el límite de 0,05 sin serlo */
const caidaETF = (last, etf) => Math.round((last - etf) * 100) / 100;

/* ---------- cálculos ---------- */
const C = {
  isa: pa => 15 - 1.98 * pa / 1000,
  da(pa, fat) { pa = num(pa); fat = num(fat); if (pa === null || fat === null) return null; return Math.round((pa + 120 * (fat - C.isa(pa))) / 10) * 10; },
  tableTGT(fat, pa) { fat = num(fat); pa = num(pa); if (fat === null || pa === null) return null; const r = table2d(D.tgt, fat, pa, p => p + ' ft'); return { v: Math.round(r.y), det: r.det }; },
  ttv(fat, pa) { fat = num(fat); pa = num(pa); if (fat === null || pa === null) return null; const r = table2d(D.ttv, fat, pa / 1000, p => (p * 1000) + ' ft'); return { v: Math.round(r.y * 10) / 10, det: r.det }; },
  etf(str, fat) {
    str = num(str); fat = num(fat); if (str === null || fat === null) return null;
    if (str >= 1) return { v: 1, det: 'STR ≥ 1,00 ⇒ ETF = 1,00' };
    const ks = D.etfK, f = Math.max(fat, -5);
    const r = lerp1(f, ks.map(k => k[0]), ks.map(k => k[1]));
    const v = 1 - (1 - str) / r.y;
    return { v: Math.round(v * 100) / 100, det: `Fig. 9: línea FAT ${ks[r.i][0]}→${ks[r.j][0]} °C, k = ${fmt(r.y, 3)} ⇒ ETF = 1 − (1 − ${fmt(str, 3)}) / ${fmt(r.y, 3)} = ${fmt(v, 3)}` };
  },
  // Regla de Chad (01ENE2027): según el tercer decimal, de 6 a 9 sube y de 5 hacia abajo no sube (0,895 → 0,89). En milésimas enteras para no depender de la coma flotante
  atf(e1, e2) { const mil = Math.round((Math.round(e1 * 100) + Math.round(e2 * 100)) * 5); return { mil, atf: (Math.floor(mil / 10) + (mil % 10 >= 6 ? 1 : 0)) / 100 }; },
  targetNR(gw, da) {
    gw = num(gw); da = num(da); if (gw === null || da === null) return null;
    const g = gw / 1000, L = D.auto, k = da / 1000;
    const nrs = L.map(l => l[1] * k + l[2]);
    const r = lerp1(g, L.map(l => l[0]), nrs);
    return { v: Math.round(r.y * 10) / 10, det: `Fig. 2: GW ${L[r.i][0] * 1000}→${L[r.j][0] * 1000} lb a DA ${da} ft: ${fmt(nrs[r.i], 1)} / ${fmt(nrs[r.j], 1)} % ⇒ ${fmt(r.y, 1)} %` };
  }
};

/* ---------- esquema de la hoja ---------- */
// Campo: [clave, unidad, {min,max,txt}] ; ítem: {id,n,t,f:[campos],h:ayuda}
const F = (k, u, lim) => ({ k, u, lim: lim || null });
const I = (id, n, t, f, h, x) => Object.assign({ id, n, t, f: f || [], h: h || '' }, x || {});
const SECTIONS = [
  { id: 'prior', t: 'PRIOR TO MTF', pg: 1, col: 0, items: [
    I('p1', '1.', 'Forms and Records'), I('p2', '2.', 'Flight Readiness Inspection'), I('p3', '3.', 'Special Preflight Checks')] },
  { id: 'bse', t: 'BEFORE STARTING ENGINES', pg: 1, col: 0, items: [
    I('b1', '1.', 'Fuel Pump'), I('b2', '2.', 'APU Start'), I('b3', '3.', 'APU Generator'),
    I('b4', '4.', 'Cautions/Advisories/Master Warning', [], 'En TEST encienden todas; #1/#2 FUEL LOW parpadean 4/s'),
    I('b5', '5.', 'CDU/PDU/Torque', [], 'Dígitos CDU en 8; %TRQ 188; todos los segmentos encienden'),
    I('b6', '6.', 'Stabilator Audio Warning Priority'),
    I('b7', '7.', 'Flight Control Limiter Check', [], '', { hdr: true }),
    I('b7a', 'a.', 'Collective', [], '', { sub: 1 }), I('b7b', 'b.', 'Cyclic', [], '', { sub: 1 }), I('b7c', 'c.', 'Pedals', [], '', { sub: 1 }),
    I('b8', '8.', 'Flight Control Hydraulic System', [], 'Sin saltos, binding, feedback ni chatter; recorrido completo ≥ 5 s'),
    I('b8a', 'a.', 'Cyclic Forward Stop', [F('b8a', 'in')], 'Medir y registrar (referencia para Vh: ≥ 2 in atrás)', { sub: 1 }),
    I('b9', '9.', 'Collective Friction', [F('b9', 'lb', { min: 20, max: 40, txt: '20–40 lb' })], '20–40 lb arriba y abajo'),
    I('b10', '10.', 'Tail Rotor Servo (L In / R Out)'),
    I('b11', '11.', 'AFCS Check', [], '', { hdr: true }),
    I('b11a', 'a.', 'SAS/FPS Computer Check', [], '', { sub: 1 }),
    I('b11b', 'b.', 'SAS Engage/Disengage Error Check', [], 'Salto de cíclico ≤ 1/16 in', { sub: 1 }),
    I('b11c', 'c.', 'Flight Control Breakout Forces', [], '', { sub: 1, hdr: true }),
    I('b11c1', '(1)', 'Pitch Fwd / Aft', [F('b11c1a', 'oz', { max: 15, txt: '≤ 15 oz' }), F('b11c1b', 'oz', { max: 15, txt: '≤ 15 oz' })], '≤ 15 oz', { sub: 2 }),
    I('b11c2', '(2)', 'Roll Left / Right', [F('b11c2a', 'oz', { max: 15, txt: '≤ 15 oz' }), F('b11c2b', 'oz', { max: 15, txt: '≤ 15 oz' })], '≤ 15 oz', { sub: 2 }),
    I('b11c3', '(3)', 'Yaw Fwd / Aft', [F('b11c3a', 'lb', { max: 4, txt: '≤ 4 lb' }), F('b11c3b', 'lb', { max: 4, txt: '≤ 4 lb' })], '≤ 4 lb', { sub: 2 }),
    I('b11c4', '(4)', 'Coll Up / Down', [F('b11c4a', 'lb', { max: 3, txt: '≤ 3 lb' }), F('b11c4b', 'lb', { max: 3, txt: '≤ 3 lb' })], '≤ 3 lb', { sub: 2 }),
    I('b11d', 'd.', 'Trim System (±⅛")', [], '', { sub: 1, hdr: true }),
    I('b11d1', '(1)', 'Cyclic Aft / Right', [F('b11d1a', 'lb', { min: 4.7, max: 9, txt: '4,7–9,0 lb' }), F('b11d1b', 'lb', { min: 6, max: 9, txt: '6,0–9,0 lb' })], 'Aft 4,7–9,0 lb · Right 6,0–9,0 lb', { sub: 2 }),
    I('b11d2', '(2)', 'Yaw', [], 'Retorno suave al centro', { sub: 2 }),
    I('b11e', 'e.', 'Beep Time Rate', [], '', { sub: 1, hdr: true }),
    I('b11e1', '(1)', 'Aft to Forward', [F('b11e1', 'sec', { min: 19, max: 25, txt: '19–25 s' })], '19–25 s', { sub: 2 }),
    I('b11e2', '(2)', 'Left to Right', [F('b11e2', 'sec', { min: 18, max: 24, txt: '18–24 s' })], '18–24 s', { sub: 2 }),
    I('b11f', 'f.', 'Collective to Yaw Electronic Coupling', [], 'Pedal izq. full fwd y regresa ±1/8 in', { sub: 1 }),
    I('b11g', 'g.', 'FPS Heading Hold', [], '', { sub: 1 }),
    I('b12', '12.', 'Stabilator (34–42°/6–10°/~7 sec)', [F('b12', 'sec')], 'DN 34–42°, UP 6–10° en ~7 s'),
    I('b13', '13.', 'Fuel Quantity Indicator', [], 'Barras vs digital ≈ 140 lb'),
    I('b14', '14.', 'Barometric Altimeter', [F('b14', 'ft')], 'Error ≤ 70 ft vs elevación del campo'),
    I('b15', '15.', 'Radar Altimeter (0±3/1000±100)', [], 'Tierra 0 a +3 ft · HI SET 1000 ± 100 ft'),
    I('b16', '16.', 'Fire Detector Test'),
    I('b17', '17.', 'Windshield Anti-ice (n/a >27 °C)', [], 'No se hace con FAT > 27 °C → "–"'),
    I('b18', '18.', 'Pitot Heater'), I('b19', '19.', 'Blade Deice'), I('b20', '20.', 'Cargo Hook Operational Check'),
    I('b21', '21.', 'ASE'), I('b22', '22.', 'Fuel Boost Pumps'), I('b23', '23.', 'Avionics Ground Checks'), I('b24', '24.', 'Engine Start System Checks')] },
  { id: 'se', t: 'STARTING ENGINES', pg: 1, col: 1, photo: true, items: [
    I('s3', '3.', '#1 Engine Start'),
    I('s3a', 'a.', 'Starter Dropout (52–65 %)', [F('s3a', '%', { min: 52, max: 65, txt: '52–65 % Ng' })], '', { sub: 1 }),
    I('s3b', 'b.', 'Time to Idle (<45 sec)', [F('s3b', 'sec', { max: 45, txt: '≤ 45 s' })], 'Se digita a mano', { sub: 1 }),
    I('s3c', 'c.', 'Idle Speed', [F('s3c', '%', { min: 63, txt: 'mín. 63 % Ng' })], 'Mín. 63 % Ng', { sub: 1 }),
    I('s3d', 'd.', 'Engine Oil Pressure', [F('s3d', 'psi', { min: 22, txt: 'mín. 22 psi' })], 'Mín. 22 psi', { sub: 1 }),
    I('s4', '4.', 'Transmission Oil Pressure', [], 'Mín. 20 psi; en IDLE 20–30 psi'),
    I('s5', '5.', '#2 Engine Start'),
    I('s5a', 'a.', 'Starter Dropout (52–65 %)', [F('s5a', '%', { min: 52, max: 65, txt: '52–65 % Ng' })], '', { sub: 1 }),
    I('s5b', 'b.', 'Time to Idle (<45 sec)', [F('s5b', 'sec', { max: 45, txt: '≤ 45 s' })], 'Se digita a mano', { sub: 1 }),
    I('s5c', 'c.', 'Idle Speed', [F('s5c', '%', { min: 63, txt: 'mín. 63 % Ng' })], 'Mín. 63 % Ng; #1 y #2 dentro de 3 %', { sub: 1 }),
    I('s5d', 'd.', 'Engine Oil Pressure', [F('s5d', 'psi', { min: 22, txt: 'mín. 22 psi' })], '', { sub: 1 }),
    I('s6', '6.', 'Hydraulic Leak Test (>30 % NR)'),
    I('s7', '7.', 'Tail Rotor Servo Transfer Check'),
    I('s8', '8.', 'Droop Stops Out (70–75 %)', [F('s8', '%', { min: 70, max: 75, txt: '70–75 % RPM R' })]),
    I('s10', '10.', 'Main Generators Online (<97 %)', [], '', { hdr: true }),
    I('s10a', 'a.', '#1 Generator', [F('s10a', '%', { max: 97, txt: '≤ 97 % RPM R' })], '', { sub: 1 }),
    I('s10b', 'b.', '#2 Generator', [F('s10b', '%', { max: 97, txt: '≤ 97 % RPM R' })], '', { sub: 1 }),
    I('s11', '11.', 'Deice EOT'), I('s12', '12.', 'APU Generator Backup Check')] },
  { id: 'ru', t: 'RUN-UP', pg: 1, col: 1, photo: true, items: [
    I('r1', '1.', 'Torque', [F('r1a', '#1'), F('r1b', '#2')], 'Igualados dentro de 5 %'),
    I('r2', '2.', 'Engine Overspeed'), I('r3', '3.', 'DEC Lockout/NP Overspeed', [], 'No exceder 107 % RPM 1 o 2'),
    I('r4', '4.', 'Engine RPM Trim', [], 'DECR 96 % · INCR 100 %'), I('r5', '5.', 'Accel/Decel'),
    I('r6', '6.', 'Electrical Systems'),
    I('r6a', 'a.', 'Underfrequency Protection (93–97 %)', [], '', { sub: 1, hdr: true }),
    I('r6a1', '(1)', '#1 Generator', [F('r6a1', '%', { min: 93, max: 97, txt: '93–97 %' })], 'Se digita a mano', { sub: 2 }),
    I('r6a2', '(2)', '#2 Generator', [F('r6a2', '%', { min: 93, max: 97, txt: '93–97 %' })], 'Se digita a mano', { sub: 2 }),
    I('r6b', 'b.', 'AC System Primary Bus Tie Connector', [], '', { sub: 1 }),
    I('r6c', 'c.', 'AC Essential Bus Tie Connector', [], '', { sub: 1 }),
    I('r6d', 'd.', 'DC System Bus Tie Connector', [], '', { sub: 1 })] },
  { id: 'taxi', t: 'TAXI', pg: 1, col: 1, photo: true, items: [
    I('t1', '1.', 'Systems Instruments', [], 'ENG1 / ENG2 desde las fotos', { grid: [
      ['rpm', 'a. %RPM', '%'], ['xt', 'b. XMSN Oil Temp', '°C'], ['xp', 'c. XMSN Oil Pressure', 'psi'], ['ot', 'd. Oil Temp', '°C'],
      ['op', 'e. Oil Pressure', 'psi'], ['tgt', 'f. TGT', '°C'], ['ng', 'g. NG', '%'], ['trq', 'h. TRQ', '%']] }),
    I('t2', '2.', 'Brakes (Pilot & Copilot)'), I('t3', '3.', 'Tail Wheel Lock'), I('t4', '4.', 'Engine HIT/Anti-ice Check'),
    I('t5', '5.', 'HIT Baseline Procedure', [], 'Datos en IVHMS HIT Baseline (pág. 2)')] },
  { id: 'hover', t: 'HOVER', pg: 1, col: 1, photo: true, items: [
    I('h1', '1.', 'Hover Controllability', [], '', { hdr: true }),
    I('h1a', 'a.', 'Cyclic (~1" fwd)', [], 'Centrado lateral, ≈ 1 in adelante', { sub: 1 }),
    I('h1b', 'b.', 'Pedals (L ~½" fwd R)', [], 'Pedal izq. ≈ ½ in adelante del der.', { sub: 1 }),
    I('h2', '2.', 'SAS 1', [], 'Rumbo ≤ 15° con 20 % TRQ pies fuera'), I('h3', '3.', 'SAS 2', [], 'Rumbo ≤ 15° con 20 % TRQ pies fuera'),
    I('h4', '4.', 'FPS', [], 'Pitch/roll ± 1°, rumbo ± 2°'),
    I('h5', '5.', 'Tail Rotor Servo', [], 'BACK-UP PUMP ON ≈ 0,5 s; #2 TAIL RTR SERVO ON'),
    I('h6', '6.', 'Gen Underfrequency/Low Rotor', [], 'LOW ROTOR RPM a 95 %; no bajar de 85 %'),
    I('h7', '7.', 'Compass/Turn Rate Indicator')] },
  { id: 'bt', t: 'BEFORE TAKEOFF', pg: 1, col: 1, items: [I('bt1', '1.', 'FCC BITE Codes', [], 'Si sale código: X y código en REMARKS')] },
  { id: 'at', t: 'AFTER TAKEOFF', pg: 1, col: 1, items: [I('at1', '1.', 'Stabilator Programming', [], 'Empieza a subir entre 30 y 50 KIAS')] },
  { id: 'cl', t: 'CLIMB', pg: 1, col: 1, items: [I('cl1', '1.', 'Instruments', [], 'Velocímetros piloto/copiloto ≤ 5 KIAS')] },
  { id: 'cr', t: 'CRUISE', pg: 2, col: 0, photo: true, items: [
    I('c1', '1.', 'Airspeed 80 KIAS (±5 kts)', [F('c1', 'kts', { min: 75, max: 85, txt: '80 ± 5 kts' })]),
    I('c1a', 'a.', 'Autorotational RPM Check (±3 %)', [], 'Target NR calculado (Fig. 2) con DA y GW', { sub: 1, hdr: true }),
    I('c1a1', '(1)', 'Pressure Altitude', [F('c1pa', 'ft')], 'Altímetro en 29,92', { sub: 2 }),
    I('c1a2', '(2)', 'FAT', [F('c1fat', '°C')], '', { sub: 2 }),
    I('c1a3', '(3)', 'Density Altitude', [F('c1da', 'ft')], 'Calculado', { sub: 2, calc: 1 }),
    I('c1a4', '(4)', 'Target NR', [F('c1tnr', '%')], 'Calculado', { sub: 2, calc: 1 }),
    I('c1a5', '(5)', 'Observed NR', [F('c1onr', '%')], '± 3 % del target', { sub: 2 }),
    I('c1a6', '(6)', 'Zero Fuel Weight', [F('c1zfw', 'lb')], 'Ramp WGT − combustible de la primera foto', { sub: 2, calc: 1 }),
    I('c1a7', '(7)', 'Fuel Quantity', [F('c1fuel', 'lb')], '', { sub: 2 }),
    I('c1b', 'b.', 'Vibrations', [], '', { sub: 1 }),
    I('c2', '2.', 'Airspeed 100 KIAS (±5 kts)', [F('c2', 'kts', { min: 95, max: 105, txt: '100 ± 5 kts' })]),
    I('c2a', 'a.', 'In-Flight Controllability', [], '', { sub: 1, hdr: true }),
    I('c2a1', '(1)', 'Cyclic Position (1" Fwd of Center)', [], '', { sub: 2 }),
    I('c2a2', '(2)', 'Pedal Position (R 1–2" Fwd of L)', [], '', { sub: 2 }),
    I('c2b', 'b.', 'Auto Stab Pos (3–7° Up)', [F('c2b', '°', { min: 3, max: 7, txt: '3–7° UP' })], '', { sub: 1 }),
    I('c3', '3.', 'Maximum Power Check', [], 'Datos por motor en Maximum Power Data (pág. 2)', { hdr: true }),
    I('c3a', 'a.', 'PA', [F('c3pa', 'ft #1'), F('c3pa2', 'ft #2')], '', { sub: 1 }), I('c3b', 'b.', 'FAT', [F('c3fat', '°C #1'), F('c3fat2', '°C #2')], '', { sub: 1 }),
    I('c3c', 'c.', 'TGT', [F('mp_tgt1', '°C #1'), F('mp_tgt2', '°C #2')], '866 ± 9 °C (10 min)', { sub: 1 }), I('c3d', 'd.', 'IAS', [F('c3ias', 'kt #1'), F('c3ias2', 'kt #2')], '', { sub: 1 }),
    I('c3e', 'e.', 'TRQ', [F('mp_trq1', '% #1'), F('mp_trq2', '% #2')], 'Pasa a TRQobs de Maximum Power Data', { sub: 1 }), I('c3f', 'f.', 'NG', [F('mp_ng1', '% #1'), F('mp_ng2', '% #2')], '', { sub: 1 }),
    I('c4', '4.', 'TGT Limiter', [F('c4a', '°C', { min: 857, max: 901, txt: '866 ± 9 / 891 ± 10 °C' }), F('c4b', '°C', { min: 857, max: 901, txt: '866 ± 9 / 891 ± 10 °C' })], '866 ± 9 °C · 891 ± 10 °C'),
    I('c5', '5.', 'Airspeed 120 KIAS (±5 kts)', [F('c5', 'kts', { min: 115, max: 125, txt: '120 ± 5 kts' })]),
    I('c5a', 'a.', 'Vibrations', [], '', { sub: 1 }), I('c5b', 'b.', 'Stabilator (~3°/±½ Trim Ball)', [], '', { sub: 1 }),
    I('c5c', 'c.', 'FPS/SAS', [], '', { sub: 1 }), I('c5d', 'd.', 'Beep Trim', [], '', { sub: 1 }),
    I('c5e', 'e.', 'Attitude/Airspeed', [], 'Pulso 15 KIAS: sobrepaso ≤ 7 kt', { sub: 1 }),
    I('c6', '6.', 'Airspeed 145 KIAS (±5 kts)', [F('c6', 'kts', { min: 140, max: 150, txt: '145 ± 5 kts' })]),
    I('c6a', 'a.', 'Vibrations', [], '', { sub: 1 }), I('c6b', 'b.', 'Absorber Tuning', [], 'PHV nariz 0,30–0,60 IPS', { sub: 1 }),
    I('c7', '7.', 'Vh Check', [], '', { hdr: true }),
    I('c7a', 'a.', 'Cyclic Position (>2")', [F('c7a', 'in')], '≥ 2 in atrás del Cyclic Fwd Stop (BSE 8a)', { sub: 1 }),
    I('c7b', 'b.', 'Pedal Position (R <2" Fwd L)', [], '', { sub: 1 }),
    I('c7c', 'c.', 'High Pitch Stop (Vh before stop)', [], '', { sub: 1 }),
    I('c7d', 'd.', 'Stab Position (0–4° Down)', [F('c7d', '°', { min: 0, max: 4, txt: '0–4° DN' })], '', { sub: 1 }),
    I('c8', '8.', 'Airspeed Cruise', [], '', { hdr: true }),
    I('c8a', 'a.', 'Communication', [], '', { sub: 1, hdr: true }),
    I('c8a1', '(1)', 'FM1', [], '', { sub: 2 }), I('c8a2', '(2)', 'UHF', [], '', { sub: 2 }), I('c8a3', '(3)', 'VHF', [], '', { sub: 2 }),
    I('c8a4', '(4)', 'FM2', [], '', { sub: 2 }), I('c8a5', '(5)', 'HF', [], '', { sub: 2 }), I('c8a6', '(6)', 'SATCOM', [], '', { sub: 2 }),
    I('c8b', 'b.', 'Navigation', [], '', { sub: 1, hdr: true }),
    I('c8b1', '(1)', 'ADF', [], '', { sub: 2 }), I('c8b2', '(2)', 'VOR (±4° of station)', [], '', { sub: 2 }), I('c8b3', '(3)', 'ILS', [], '', { sub: 2 }),
    I('c8c', 'c.', 'Transponder/APX-118 (Mode C ±100)', [], '', { sub: 1 }), I('c8d', 'd.', 'Radar Altimeter', [], '', { sub: 1 }),
    I('c8e', 'e.', 'Doppler/GPS', [], '', { sub: 1 }), I('c8f', 'f.', 'CIS/Mode Select', [], '', { sub: 1 }),
    I('c8g', 'g.', 'Flight Instruments', [], '', { sub: 1, hdr: true }),
    I('c8g1', '(1)', 'Vertical Situation Indicator', [], '', { sub: 2 }), I('c8g2', '(2)', 'Horizontal Situation Indicator', [], 'Piloto/copiloto dentro de 2°', { sub: 2 }),
    I('c8g3', '(3)', 'Altimeter', [], '', { sub: 2 }), I('c8g4', '(4)', 'Vertical Speed Indicator', [], '', { sub: 2 }), I('c8g5', '(5)', 'Magnetic Compass', [], '', { sub: 2 }),
    I('c9', '9.', 'CEFS Fuel Transfer')] },
  { id: 'sd', t: 'BEFORE/AFTER LANDING · ENGINE SHUTDOWN', pg: 2, col: 0, photo: true, items: [
    I('d1', '1.', 'Droop Stops In', [F('d1', '%')], '≈ 50 % RPM R (foto de la PDU o a mano)'),
    I('d2', '2.', 'Post Flight Inspection'), I('d3', '3.', 'MTF Check Sheet'), I('d4', '4.', 'DA Form 2408-13-1 Entries')] },
  { id: 'eco', t: 'ENGINE CHECK OUT PROCEDURES', pg: 2, col: 1, dual: true, items: [
    I('e1', '', 'Chip Detector Circuit · WP 0101 00'), I('e2', '', 'Motor Eng for 30 Sec · 237-MTF'), I('e3', '', 'Priming · WP 0116 00'),
    I('e4', '', 'Engine Start · 237-MTF'), I('e5', '', 'Idle Speed · WP 0119 00'), I('e6', '', 'Idle Speed Leakage · WP 0118 00'),
    I('e7', '', 'Np Governing · WP 0120 00'), I('e8', '', 'Torque Matching · WP 0121 00'), I('e9', '', 'Np Overspeed · WP 0112 00'),
    I('e10', '', 'DEC Lockout System · WP 0113 00'), I('e11', '', 'Maximum Power · WP 0126 00'), I('e12', '', 'TGT Limiter/Conting Pwr · WP 0109 00')] }
];
const ITEMS = {}; SECTIONS.forEach(s => s.items.forEach(it => { it.sec = s.id; ITEMS[it.id] = it; }));
const TB_REG = ['Gnd Bal', 'Gnd Trk', 'Hover', '80', '120', '145', '150+'];
const VIB = [['v1', '#1 Engine High Speed Shaft (<0.5)', 0.5], ['v2', '#2 Engine High Speed Shaft (<0.5)', 0.5],
  ['v3', 'Oil Cooler, Axial (<1.0)', 1.0], ['v4', 'Oil Cooler, Longitudinal (<1.0)', 1.0], ['v5', 'Tail Rotor (≤0.20)', 0.2, true]];   // true: el límite mismo se acepta (Quick Reference, máx. 0,2 ips; pedido de los PPM, 01ENE2027)

/* Momentos de foto: qué campos se leen y con qué fase de límites */
const CTX = {
  xp: 'XMSN Oil Pressure psi (barra CDU, escala no lineal)', xt: 'XMSN Oil Temp °C (barra CDU, °C x10)',
  op1: 'Eng Oil Pressure #1 psi (barra CDU)', op2: 'Eng Oil Pressure #2 psi (barra CDU)',
  ot1: 'Eng Oil Temp #1 °C (barra CDU, x10)', ot2: 'Eng Oil Temp #2 °C (barra CDU, x10)',
  tgt1: 'TGT #1 °C (dígitos CDU)', tgt2: 'TGT #2 °C (dígitos CDU)', ng1: 'NG #1 % (dígitos CDU: 3 dígitos = xx,x)', ng2: 'NG #2 % (dígitos CDU: 3 dígitos = xx,x)',
  trq1: '%TRQ #1 (dígitos PDU, 2 dígitos)', trq2: '%TRQ #2 (dígitos PDU, 2 dígitos)', nr: '%RPM R (barra central PDU)',
  np1: '%RPM 1 (barra PDU)', np2: '%RPM 2 (barra PDU)', fuel: 'MAIN FUEL total lb (dígitos CDU)',
  ias: 'Velocímetro KIAS', pa: 'Altímetro ft (en 29,92)', fat: 'FAT °C (indicador FAT o IVHMS)', stab: 'STAB POS grados hacia abajo (DN, positivo)', stabUp: 'STAB POS grados hacia arriba (UP, positivo)'
};
/* Pantalla de origen de cada dato (regla de fuentes 07DIC2026): lo de la CDU sale de la foto de la CDU y lo de la PDU de la foto de la PDU. */
const SRC = { cdu: ['xp', 'xt', 'op1', 'op2', 'ot1', 'ot2', 'tgt1', 'tgt2', 'ng1', 'ng2', 'fuel'], pdu: ['trq1', 'trq2', 'nr', 'np1', 'np2'] };
/* Paso de los segmentos de cada barra: [desde, hasta, paso], una fila por tramo. Una barra solo puede mostrar esos valores.
   null = paso sin definir: la app pide al PPM confirmar cada lectura de esa barra y no genera el PDF sin eso. Los dígitos (TGT, NG, TRQ, Fuel) no van aquí. */
const SEG = { xt: [[-40, 40, 10], [40, 120, 5], [120, 170, 10]], xp: [[5, 30, 5], [30, 70, 2.5], [70, 110, 10], [110, 190, 80 / 3]], ot: [[-40, 70, 10], [70, 140, 5], [140, 180, 10]], op: [[14, 30, 2], [30, 100, 5], [100, 170, 10]], rpm: [[10, 70, 10], [70, 90, 5], [90, 110, 1], [110, 130, 2]] };
const SEG_OF = { xt: 'xt', xp: 'xp', ot1: 'ot', ot2: 'ot', op1: 'op', op2: 'op', nr: 'rpm', np1: 'rpm', np2: 'rpm' };
/* Valores que puede mostrar la barra de ese dato, o null si no es barra o no tiene paso definido */
function segVals(k) {
  const t = SEG_OF[k] && SEG[SEG_OF[k]]; if (!t) return null;
  const r = new Set(); t.forEach(([a, b, st]) => { for (let i = 0, x = a; x <= b + 1e-9; x = a + (++i) * st) r.add(Math.round(x * 10) / 10); });
  return [...r].sort((a, b) => a - b);
}
/* Compara una lectura con los segmentos: ok, o los dos segmentos vecinos entre los que quedó. No redondea por su cuenta. */
function segCheck(k, x) {
  const vs = segVals(k); if (!vs || vs.includes(x)) return { ok: true };
  return { ok: false, near: [vs.filter(s => s < x).pop(), vs.find(s => s > x)].filter(s => s !== undefined) };
}
/* Dónde cambia de color cada barra (limites-uh60l-cap5, secciones 1 y 2). NG y TRQ no están: su límite vigente no coincide con el color del instrumento o depende del régimen. */
const OFF_EDGE = { fuel: [200], xt: [105, 140], xp: [20, 30, 65, 130], ot: [135, 150], op: [22, 26, 100, 120], tgt: [810, 903], nr: [91, 95, 101, 107], np: [91, 95, 101, 107] };
const OFF_NAME = { fuel1: 'Fuel #1', fuel2: 'Fuel #2', xt: 'XMSN Temp', xp: 'XMSN Press', ot1: 'Eng Oil Temp #1', ot2: 'Eng Oil Temp #2', op1: 'Eng Oil Press #1', op2: 'Eng Oil Press #2', tgt1: 'TGT #1', tgt2: 'TGT #2', ng1: 'NG #1', ng2: 'NG #2', trq1: 'TRQ #1', trq2: 'TRQ #2', nr: '%RPM R', np1: '%RPM 1', np2: '%RPM 2' };
/* De lo que devuelve la lectura ([["ng2", 30, 40], …]) a { ng2: [[30, 40]] }; descarta lo que no sea una barra o un tramo válido */
function parseOff(...lists) {
  const r = {};
  lists.forEach(l => { if (Array.isArray(l)) l.forEach(x => {
    if (!Array.isArray(x) || !OFF_NAME[x[0]] || x[1] === null || x[2] === null || isNaN(+x[1]) || isNaN(+x[2])) return;
    let lo = Math.min(+x[1], +x[2]), hi = Math.max(+x[1], +x[2]); if (lo === hi) return;
    const g = x[0].replace(/\d$/, ''), mul = g === 'ng' && hi <= 11 ? 10 : g === 'tgt' && hi <= 10 ? 100 : g === 'fuel' && hi <= 15 ? 100 : (g === 'xt' || g === 'ot') && hi - lo < 5 ? 10 : 1;   // leyó la escala sin multiplicar
    lo *= mul; hi *= mul; const a = r[x[0]] = r[x[0]] || []; if (!a.some(y => y[0] === lo && y[1] === hi)) a.push([lo, hi]);
  }); });
  return r;
}
/* Tramos de dos o más segmentos seguidos apagados; trans = tocan o cruzan un cambio de color */
function offPairs(off) {
  const out = [];
  Object.entries(off || {}).forEach(([k, l]) => {
    const e = OFF_EDGE[k.replace(/\d$/, '')] || [];
    [...l].sort((a, b) => a[0] - b[0]).reduce((runs, x) => { const u = runs[runs.length - 1]; if (u && Math.abs(u.hi - x[0]) < 0.2) { u.hi = x[1]; u.n++; } else runs.push({ k, lo: x[0], hi: x[1], n: 1 }); return runs; }, [])
      .filter(u => u.n > 1).forEach(u => out.push(Object.assign(u, { trans: e.some(b => b >= u.lo && b <= u.hi) })));
  });
  return out;
}
/* Solo NG lleva decimal; los demás dígitos de CDU/PDU son enteros. Las barras llevan el valor de su segmento (XMSN Press tiene pasos de 2,5) */
/* Horas de la máquina: 4523,4 (coma decimal, sin punto de miles; decidido por Chad 23DIC2026). Si no es número, sale tal como se digitó. */
const fmtHrs = x => x === undefined || x === null || x === '' ? '' : num(x) === null ? String(x) : fmt(num(x), 1).replace(/\./g, '');
const fmtK = (k, x) => fmt(x, /^ng/.test(k) || x % 1 ? 1 : 0);
/* map: casilla ← dato */
const MOMENTS = {
  se: [
    { id: 'm1d', t: 'Motor #1 – Starter dropout', ph: 'idle', map: { s3a: 'ng1' } },
    { id: 'm2d', t: 'Motor #2 – Starter dropout', ph: 'idle', map: { s5a: 'ng2' } },
    { id: 'm2i', t: 'IDLE – motores #1 y #2', ph: 'idle', map: { s3c: 'ng1', s3d: 'op1', s5c: 'ng2', s5d: 'op2' } },
    { id: 'mdo', t: 'Droop Stops Out', ph: 'idle', map: { s8: 'nr' } },
    { id: 'mgo', t: 'Generadores online', ph: 'idle', map: { s10a: 'nr', s10b: 'nr' } }],
  ru: [{ id: 'mru', t: 'Run-Up 100 % – Torque', ph: 'flt', map: { r1a: 'trq1', r1b: 'trq2' } }],
  taxi: [{ id: 'mtx', t: 'Taxi – Systems Instruments', ph: 'flt', grid: true, map: {} }],
  hover: [{ id: 'mhv', t: 'Hover (solo revisión de anomalías)', ph: 'flt', map: {} }],
  cr: [
    { id: 'mc80', t: '80 KIAS – Autorrotación', ph: 'auto', map: { c1: 'ias', c1pa: 'pa', c1fat: 'fat', c1onr: 'nr', c1fuel: 'fuel' } },
    { id: 'mc100', t: '100 KIAS – Auto Stab Pos', ph: 'flt', map: { c2: 'ias', c2b: 'stabUp' } },
    { id: 'mcmp1', t: 'Maximum Power Check – Motor #1', ph: 'flt', eng: '1', map: { c3pa: 'pa', c3fat: 'fat', c3ias: 'ias', mp_trq1: 'trq1', mp_tgt1: 'tgt1', mp_ng1: 'ng1' } },
    { id: 'mcmp2', t: 'Maximum Power Check – Motor #2', ph: 'flt', eng: '2', map: { c3pa2: 'pa', c3fat2: 'fat', c3ias2: 'ias', mp_trq2: 'trq2', mp_tgt2: 'tgt2', mp_ng2: 'ng2' } },
    { id: 'mctl1', t: 'TGT Limiter – Motor #1', ph: 'flt', eng: '1', map: { c4a: 'tgt1' } },
    { id: 'mctl2', t: 'TGT Limiter – Motor #2', ph: 'flt', eng: '2', map: { c4b: 'tgt2' } },
    { id: 'mc120', t: '120 KIAS', ph: 'flt', map: { c5: 'ias' } },
    { id: 'mc145', t: '145 KIAS', ph: 'flt', map: { c6: 'ias' } },
    { id: 'mcvh', t: 'Vh', ph: 'flt', map: { c7d: 'stab' } }],
  sd: [{ id: 'mdi', t: 'Droop Stops In', ph: 'idle', map: { d1: 'nr' } }]
};
/* ---------- referencias y severidad de hallazgos ----------
   Niveles, como en los manuales técnicos:
   ADVERTENCIA (adv, rojo)   = límite operacional del TM 1-1520-237-10 Cap. 5 excedido (rango rojo) o arranque a abortar.
                               TM-10 par. 5-3: anotar en DA Form 2408-13-1; no vuela hasta la acción correctiva.
   PRECAUCIÓN (prec, amarillo) = fuera del criterio de aceptación del TM 1-1520-237-MTF / Quick Reference, o en rango
                               amarillo (precaución) del Cap. 5. Requiere ajuste, troubleshooting o anotación.
   NOTA (nota, gris)         = información para el PPM: datos faltantes, no legibles, fotos que no coinciden, X sin nota,
                               chequeo fuera de la condición de prueba. */
const LVL = { adv: { rank: 0, t: 'ADVERTENCIA' }, prec: { rank: 1, t: 'PRECAUCIÓN' }, nota: { rank: 2, t: 'NOTA' } };
const REF = {
  tm10: 'TM 1-1520-237-10 (C2, 28NOV2025), Cap. 5',
  cdu: 'TM 1-1520-237-10, Cap. 5, Fig. 5-2 (límites de instrumentos, CDU)',
  pdu: 'TM 1-1520-237-10, Cap. 5, Fig. 5-2 (límites de instrumentos, PDU)',
  p53: 'TM 1-1520-237-10, par. 5-3 (límite excedido: anotación en DA Form 2408-13-1)',
  ng: 'Addendum H-60-26-AMAM-01 (Ng Limits Update)',
  qr: 'UH-60 Maintenance Quick Reference (10DIC2017) · TM 1-6625-724-13&P, IPS Limits',
  wp132: 'UH-60 Maintenance Quick Reference, WP 0132 (Maximum Power, T701C/D)',
  wp75: 'Troubleshooting WP 0075',
  sheet2: 'Hoja MTF pág. 2 (límite impreso)'
};
const PARTS = { BSE: 'Before Starting Engines', SE: 'Starting Engines', RU: 'Run-Up', Hover: 'Hover', Cruise: 'Cruise', ES: 'Engine Shutdown' };
/* Párrafo del TM 1-1520-237-MTF de cada ítem de la hoja (de las notas de límites por ítem) */
const MTF_PAR = { b4: 'BSE 8', b5: 'BSE 9', b6: 'BSE 11', b7: 'BSE 15', b8: 'BSE 17', b8a: 'BSE 17c', b9: 'BSE 18', b10: 'BSE 19', b11b: 'BSE 21b',
  b11c1: 'BSE 21c', b11c2: 'BSE 21c', b11c3: 'BSE 21c', b11c4: 'BSE 21c', b11d1: 'BSE 21d', b11e1: 'BSE 21g', b11e2: 'BSE 21g', b11f: 'BSE 21h', b11g: 'BSE 21i',
  b12: 'BSE 24', b13: 'BSE 26', b14: 'BSE 28', b15: 'BSE 29', s3a: 'SE 19', s5a: 'SE 19', s3b: 'SE 20a', s5b: 'SE 20a', s3c: 'SE 20b', s5c: 'SE 20b, 24',
  s3d: 'SE 21', s5d: 'SE 21', s4: 'SE 22', s8: 'SE 29a', s10a: 'SE 29b-c', s10b: 'SE 29b-c', r1: 'RU 1', r2: 'RU 2', r3: 'RU 3', r4: 'RU 4', r5: 'RU 5',
  r6a1: 'RU 6a', r6a2: 'RU 6a', h1a: 'Hover 2b', h1b: 'Hover 2c', h2: 'Hover 3', h3: 'Hover 3', h4: 'Hover 4', h5: 'Hover 5', h6: 'Hover 6',
  c1a5: 'Cruise 1b', c2a1: 'Cruise 2b', c2a2: 'Cruise 2b', c2b: 'Cruise 2d', c3: 'Cruise 3', c3c: 'Cruise 3', c4: 'Cruise 3', c5b: 'Cruise 4', c5e: 'Cruise 4',
  c6b: 'Cruise 5', c7a: 'Cruise 6a', c7b: 'Cruise 6b', c7c: 'Cruise 6c', c7d: 'Cruise 6d', c8g2: 'Cruise 7b', d1: 'ES 21' };
const mtfRef = id => { const p = MTF_PAR[id]; if (!p) return null; const [a, ...b] = p.split(' '); return `TM 1-1520-237-MTF, ${PARTS[a] || a}, paso ${b.join(' ')}`; };

/* Ubicación en la hoja de cada ítem: "BEFORE STARTING ENGINES 11c(1) · Pitch Fwd / Aft" */
const SEC_NAME = { prior: 'Prior to MTF', bse: 'Before Starting Engines', se: 'Starting Engines', ru: 'Run-Up', taxi: 'Taxi', hover: 'Hover', bt: 'Before Takeoff', at: 'After Takeoff', cl: 'Climb', cr: 'Cruise', sd: 'Engine Shutdown', eco: 'Engine Check Out' };
const ITEM_NUM = {}, FIELD_ITEM = {};
SECTIONS.forEach(s => { const st = []; s.items.forEach(it => {
  const n = String(it.n || '').replace(/\.$/, ''), lv = it.sub || 0; st[lv] = n; st.length = lv + 1;
  ITEM_NUM[it.id] = st.join(''); it.f.forEach(f => FIELD_ITEM[f.k] = it);
}); });
const itemLoc = it => `${SEC_NAME[it.sec] || it.sec} ${ITEM_NUM[it.id] || ''} · ${it.t}`.replace(/\s+/g, ' ').trim();
function fieldLoc(k) {
  const it = FIELD_ITEM[k]; if (it) return itemLoc(it);
  let m;
  if ((m = k.match(/^tx_(\w+?)(\d)$/))) { const g = ITEMS.t1.grid.find(x => x[0] === m[1]); return `Taxi 1 · Systems Instruments · ${g ? g[1].replace(/^\w\.\s*/, '') : m[1]}${['xt', 'xp'].includes(m[1]) ? '' : ' ENG' + m[2]}`; }
  if ((m = k.match(/^tb_(ab|amb|trk)(\d)$/))) return `Pág. 2 · Main Rotor Track and Balance · ${TB_REG[+m[2]]} ${{ ab: 'A+B', amb: 'A−B', trk: 'Trk Sprd' }[m[1]]}`;
  const vb = VIB.find(x => x[0] === k); if (vb) return `Pág. 2 · Vibration Data · ${vb[1].replace(/\s*\(.*\)/, '')}`;
  if ((m = k.match(/^hit_.*?(\d)$/))) return `Pág. 2 · IVHMS HIT Baseline · Motor #${m[1]}`;
  if ((m = k.match(/^mp_\D+(\d)$/))) return `Pág. 2 · Maximum Power Data · Motor #${m[1]}`;
  if (k === 'mp_atf') return 'Pág. 2 · Maximum Power Data · ATF';
  return k;
}

/* Límites por fase para los valores leídos de las fotos (TM-10 Cap. 5, Fig. 5-2).
   g = rango normal (verde) · y = hasta dónde llega el rango de precaución (amarillo). Fuera de g → PRECAUCIÓN; fuera de y → ADVERTENCIA. */
const B = (g, y, txt, refs) => ({ g, y, txt, refs });
const LIM = {
  xpIdle: B([20, 30], [20, 130], 'IDLE 20–30 psi (criterio de la app 07DIC2026) · rojo < 20 / > 130 psi', [REF.cdu, 'TM 1-1520-237-MTF, Starting Engines, paso 22', 'TM 1-1520-237-10, par. 5-7a']),
  xp: B([30, 65], [20, 130], 'normal 30–65 psi · amarillo 20–30 / 65–130 · rojo < 20 / > 130 psi', [REF.cdu, 'TM 1-1520-237-10, par. 5-7a']),
  xt: B([null, 105], [null, 140], 'normal ≤ 105 °C · amarillo 105–140 · rojo > 140 °C', [REF.cdu, 'TM 1-1520-237-10, par. 5-7c']),
  opIdle: B([22, 100], [22, 120], 'IDLE mín. 22 psi · amarillo 100–120 · rojo < 22 / > 120 psi', [REF.cdu, 'TM 1-1520-237-MTF, Starting Engines, paso 21']),
  op: B([26, 100], [22, 120], 'normal 26–100 psi · amarillo 22–26 / 100–120 (5 min) · rojo < 22 / > 120 psi', [REF.cdu]),
  ot: B([null, 135], [null, 150], 'normal ≤ 135 °C · amarillo 135–150 (30 min) · rojo > 150 °C', [REF.cdu]),
  tgtStart: B([null, 851], [null, 851], 'arranque ≤ 851 °C (abortar el arranque)', ['TM 1-1520-237-MTF, Starting Engines, pasos 16–17', REF.cdu]),
  tgt: B([null, 810], [null, 903], 'continuo ≤ 810 °C · 810–851 (30 min) · 851–878 (10 min) · 878–903 (2,5 min) · rojo > 903 °C', [REF.cdu]),
  tgtMax: B([null, 903], [null, 903], 'Maximum Power / TGT Limiter: limitador 866 ± 9 °C (10 min) · 891 ± 10 °C (2,5 min) · rojo > 903 °C', [REF.cdu, 'TM 1-1520-237-MTF, Cruise, paso 3']),
  ng: B([null, 105], [null, 106], 'continuo ≤ 105 % · 105–106 % transitorio 12 s · rojo > 106 %', [REF.ng, REF.cdu]),
  trq100: B([null, 100], [null, 144], 'doble motor > 80 KIAS ≤ 100 % · transitorio 10 s hasta 144 % · rojo > 144 %', [REF.pdu]),
  trqMono: B([null, 135], [null, 144], 'monomotor ≤ 135 % · transitorio 10 s hasta 144 % · rojo > 144 %', [REF.pdu, 'TM 1-1520-237-MTF, Cruise, paso 3']),
  trq120: B([null, 120], [null, 144], 'doble motor ≤ 80 KIAS ≤ 120 % · transitorio 10 s hasta 144 % · rojo > 144 %', [REF.pdu]),
  nr: B([95, 101], [91, 107], 'normal 95–101 % · transitorio 91–95 / 101–107 % · rojo < 91 / > 107 %', [REF.pdu]),
  nrAuto: B([90, 105], [90, 120], 'autorrotación 90–105 % · 105–110 % transitorio · MTP hasta 120 % en el chequeo · fuera de 90–120 % = rojo', [REF.pdu, 'TM 1-1520-237-10, par. 5-6b', 'TM 1-1520-237-MTF, Cruise, paso 1b'])
};
const momById = (sec, id) => (MOMENTS[sec] || []).find(m => m.id === id);
const PHASE = {
  idle: { xp: LIM.xpIdle, op1: LIM.opIdle, op2: LIM.opIdle, tgt1: LIM.tgtStart, tgt2: LIM.tgtStart, xt: LIM.xt, ot1: LIM.ot, ot2: LIM.ot },
  flt: { xp: LIM.xp, xt: LIM.xt, op1: LIM.op, op2: LIM.op, ot1: LIM.ot, ot2: LIM.ot, tgt1: LIM.tgt, tgt2: LIM.tgt, ng1: LIM.ng, ng2: LIM.ng,
    trq1: LIM.trq120, trq2: LIM.trq120, nr: LIM.nr, np1: LIM.nr, np2: LIM.nr }
};
PHASE.auto = Object.assign({}, PHASE.flt, { nr: LIM.nrAuto, trq1: null, trq2: null });
const outOf = (x, r) => (r[0] !== null && x < r[0]) || (r[1] !== null && x > r[1]);

/* ---------- evaluación (cálculos derivados y hallazgos) ---------- */
function evaluate(S) {
  const v = S.v, out = { calc: {}, warn: [], fieldWarn: {}, fieldLvl: {}, count: { adv: 0, prec: 0, nota: 0 } };
  /* W(clave, nivel, {t: título del error, val, lim, act, ref:[...], loc}) */
  const W = (key, lvl, o) => {
    const ref = (o.ref || []).filter(Boolean);
    const msg = o.t + (o.val ? `: ${o.val}` : '') + (o.lim ? ` (límite ${o.lim})` : '');
    out.warn.push({ key, lvl, t: o.t, val: o.val || '', lim: o.lim || '', act: o.act || '', loc: o.loc || fieldLoc(key), ref, msg, go: o.go || key });
    out.count[lvl]++;
    if (!out.fieldLvl[key] || LVL[lvl].rank < LVL[out.fieldLvl[key]].rank) { out.fieldWarn[key] = msg; out.fieldLvl[key] = lvl; }
  };
  const ACT53 = 'Anotar en DA Form 2408-13-1 (límite, rango y tiempo fuera de límite). La aeronave no vuela hasta la acción correctiva.';
  // DA encabezado
  out.calc.hdrDA = C.da(S.h.pa, S.h.fat);
  // límites por campo (criterio de aceptación del MTF)
  const SPEED = ['c1', 'c2', 'c5', 'c6'], OILP = ['s3d', 's5d'];
  SECTIONS.forEach(s => s.items.forEach(it => it.f.forEach(f => {
    const x = num(v[f.k]); if (x === null || !f.lim) return;
    if (!((f.lim.min !== undefined && x < f.lim.min) || (f.lim.max !== undefined && x > f.lim.max))) return;
    const u = ['#1', '#2'].includes(f.u) ? '' : ' ' + f.u, base = { val: `${fmt(x, 1)}${u}`, lim: f.lim.txt, loc: itemLoc(it) };
    const sheet = `Hoja MTF: ${itemLoc(it)}`;
    if (SPEED.includes(f.k)) W(f.k, 'nota', Object.assign(base, { t: 'Velocidad fuera de la condición de prueba', act: 'El chequeo de este punto se hace a esa velocidad. Verifique el dato o repita el punto.', ref: [sheet, 'TM 1-1520-237-MTF, Cruise'] }));
    else if (OILP.includes(f.k)) W(f.k, 'adv', Object.assign(base, { t: 'Presión de aceite del motor bajo el mínimo', act: 'Rango rojo del Cap. 5. ' + ACT53, ref: [sheet, mtfRef(it.id), REF.cdu, REF.p53] }));
    else W(f.k, 'prec', Object.assign(base, { t: `${it.t.replace(/\s*\(.*\)$/, '')} fuera del criterio del MTF`, act: 'Fuera del criterio de aceptación. Marque X, describa la deficiencia y coordine el ajuste o troubleshooting.', ref: [sheet, mtfRef(it.id) || 'TM 1-1520-237-MTF'] }));
  })));
  const pair = (a, b, lim, t, id) => { const x = num(v[a]), y = num(v[b]); if (x !== null && y !== null && Math.abs(x - y) > lim) W(b, 'prec', { t, val: `#1 ${fmt(x, 1)} / #2 ${fmt(y, 1)} (diferencia ${fmt(Math.abs(x - y), 1)})`, lim: `≤ ${lim} %`, act: 'Fuera del criterio de aceptación del MTF. Coordine el ajuste.', ref: [`Hoja MTF: ${itemLoc(ITEMS[id])}`, mtfRef(id)] }); };
  pair('s3c', 's5c', 3, 'Idle Speed: Ng #1 y #2 no están igualados', 's5c');
  pair('r1a', 'r1b', 5, 'Torque #1 y #2 no están igualados', 'r1');
  // Vh vs cyclic fwd stop
  if (num(v.c7a) !== null && num(v.b8a) !== null && num(v.c7a) < num(v.b8a) + 2)
    W('c7a', 'prec', { t: 'Vh: margen de cíclico adelante insuficiente', val: `${fmt(v.c7a, 2)} in`, lim: `≥ ${fmt(num(v.b8a) + 2, 2)} in (Cyclic Fwd Stop ${fmt(v.b8a, 2)} in + 2 in)`, act: 'Revise el rigging de controles de vuelo antes de aceptar la aeronave.', ref: [`Hoja MTF: ${itemLoc(ITEMS.c7a)}`, `Hoja MTF: ${itemLoc(ITEMS.b8a)}`, mtfRef('c7a'), mtfRef('b8a')] });
  // Autorrotación
  const da = C.da(v.c1pa, v.c1fat); out.calc.c1da = da;
  const firstFuel = num(S.firstFuel), ramp = num(S.h.ramp);
  const zfw = (ramp !== null && firstFuel !== null) ? ramp - firstFuel : null; out.calc.c1zfw = zfw;
  const gw = (zfw !== null && num(v.c1fuel) !== null) ? zfw + num(v.c1fuel) : null; out.calc.gw = gw;
  const t = C.targetNR(gw, da); out.calc.c1tnr = t ? t.v : null;
  const falta = [];
  if (ramp === null) falta.push('Ramp WGT (Encabezado)');
  if (firstFuel === null) falta.push('combustible de la primera foto (arriba en Cruise)');
  if (num(v.c1fuel) === null) falta.push('(7) Fuel Quantity');
  if (da === null) falta.push('(1) PA y (2) FAT');
  out.calc.c1tnrDet = t ? t.det + ` · GW = ${fmt(zfw)} + ${fmt(v.c1fuel)} = ${fmt(gw)} lb` : (falta.length ? 'Falta: ' + falta.join(', ') : '');
  out.calc.c1zfwDet = zfw !== null ? `${fmt(ramp)} − ${fmt(firstFuel)} lb` : (ramp === null || firstFuel === null ? 'Falta: ' + [ramp === null ? 'Ramp WGT (Encabezado)' : '', firstFuel === null ? 'combustible de la primera foto (arriba en Cruise)' : ''].filter(Boolean).join(', ') : '');
  const onr = num(v.c1onr);
  if (onr !== null && onr > 120) W('c1onr', 'adv', { t: 'Autorrotación: %RPM R sobre el máximo del chequeo', val: `${fmt(onr, 1)} %`, lim: '≤ 120 % RPM R (MTP en el chequeo autorrotacional)', act: ACT53, ref: [`Hoja MTF: ${itemLoc(ITEMS.c1a5)}`, mtfRef('c1a5'), 'TM 1-1520-237-10, par. 5-6b', REF.p53] });
  if (t && onr !== null) {
    const d = onr - t.v;
    if (Math.abs(d) > 3) {
      const notches = Math.round(Math.abs(d) * 3);
      W('c1onr', 'prec', { t: `Autorrotación: RPM ${d < 0 ? 'baja' : 'alta'} fuera de ±3 % del target`, val: `observado ${fmt(onr, 1)} % vs target ${fmt(t.v, 1)} % (${d > 0 ? '+' : ''}${fmt(d, 1)} %)`, lim: `${fmt(t.v - 3, 1)}–${fmt(t.v + 3, 1)} %`,
        act: `Ajuste sugerido de las varillas P/C del rotor principal: ${notches} muescas ${d < 0 ? '(−) por RPM baja' : '(+) por RPM alta'} (3 muescas ≈ 1 % NR).`, ref: [`Hoja MTF: ${itemLoc(ITEMS.c1a5)}`, mtfRef('c1a5'), 'TM 1-1520-237-MTF, Fig. 2 (Autorotation RPM Correction)', 'Quick Reference UH-60 (ajuste de P/C rod)'] });
    }
  } else if (onr !== null && !t)
    W('c1onr', 'nota', { t: 'No se pudo comparar la RPM de autorrotación', val: `observado ${fmt(onr, 1)} %`, act: 'Falta: ' + falta.join(', ') + '. Sin GW y DA no hay Target NR.', ref: [`Hoja MTF: ${itemLoc(ITEMS.c1a4)}`, 'TM 1-1520-237-MTF, Fig. 2 (Autorotation RPM Correction)'] });
  // HIT
  ['1', '2'].forEach(e => {
    const oat = num(v['hit_oat' + e]), pa = num(v['hit_pa' + e]), fuera = fueraTabla(D.tgt, oat, pa, 1, 'OAT');
    const tb = fuera.length ? null : C.tableTGT(oat, pa);
    const r = [1, 2, 3].map(i => num(v[`hit_r${i}_${e}`])).filter(x => x !== null);
    out.calc['hit_tab' + e] = tb ? tb.v : null; out.calc['hit_tabDet' + e] = tb ? tb.det : '';
    const falta = [pa === null ? 'PA' : '', oat === null ? 'OAT' : '', ...[1, 2, 3].map(i => num(v[`hit_r${i}_${e}`]) === null ? ['1st', '2nd', '3rd'][i - 1] + ' Read' : '')].filter(Boolean);
    out.calc['hit_msg' + e] = fuera.length ? 'Fuera de la Fig. 5, no se calcula: ' + fuera.join(' · ') : falta.length ? 'Para el Margin falta: ' + falta.join(', ') : '';
    if (tb && r.length === 3) {
      const avg = r.reduce((a, b) => a + b, 0) / 3, m = Math.round(avg - tb.v);
      out.calc['hit_avg' + e] = Math.round(avg * 10) / 10; out.calc['hit_m' + e] = m; out.calc['hit_p' + e] = m + 20; out.calc['hit_n' + e] = m - 20;
      out.calc['hit_mDet' + e] = `Margin = promedio ${fmt(avg, 1)} − Table ${tb.v} = ${m}`;
    }
  });
  // Maximum power
  const etfs = [];
  ['1', '2'].forEach(e => {
    const n2 = e === '1' ? '' : '2', pa = num(v['c3pa' + n2]), fat = num(v['c3fat' + n2]);
    const fuera = fueraTabla(D.ttv, fat, pa, 1000, 'FAT'), tt = fuera.length ? null : C.ttv(fat, pa);
    out.calc['ttvMsg' + e] = fuera.length ? 'Fuera de la Fig. 12, no se calcula: ' + fuera.join(' · ') : '';
    if (fuera.length) W('mp_etf' + e, 'nota', { t: `Motor #${e}: sin TTV, dato fuera de la Fig. 12`, val: fuera.join(' · '), act: 'Verifique la PA y la FAT. Sin TTV no se hallan STR, ETF ni ATF.', ref: [`Hoja MTF pág. 2: Maximum Power Data · Motor #${e}`, 'TM 1-1520-237-MTF, Fig. 12 (TTV)'] });
    out.calc['ttv' + e] = tt ? tt.v : null; out.calc['ttvDet' + e] = tt ? tt.det : '';
    const trq = num(v['mp_trq' + e]), tsf = num(v['mp_tsf' + e]);
    // Con parte de los datos digitados, decir cuáles faltan: si no, STR, ETF y ATF quedan en blanco en el PDF sin explicación
    const falta = [[pa, 'PA'], [fat, 'FAT'], [trq, 'TRQobs'], [tsf, 'TSF']].filter(x => x[0] === null).map(x => x[1]);
    if (falta.length && falta.length < 4) W('mp_etf' + e, 'nota', { t: `Motor #${e}: faltan datos para STR, ETF y ATF`, val: 'Falta: ' + falta.join(', '), act: 'Digítelos en Maximum Power Data. Sin ellos STR, ETF y ATF salen en blanco en el PDF.', ref: [`Hoja MTF pág. 2: Maximum Power Data · Motor #${e}`] });
    if (trq === null || tsf === null) return;
    let adj = trq * tsf, det = `${fmt(trq, 1)} × ${fmt(tsf, 3)}`;
    if (fat !== null && fat <= -14) {
      const ref = num(v['mp_tgtref' + e]), ind = num(v['mp_tgt' + e]);
      if (ref !== null && ind !== null) { adj += 0.2 * ref - 0.2 * ind; det += ` + 0,2·${ref} − 0,2·${ind}`; }
      else W('mp_tgtref' + e, 'nota', { t: `Motor #${e}: falta TGTref para corregir TRQadj por frío`, val: `FAT ${fmt(fat, 1)} °C`, lim: 'con FAT ≤ −14 °C se corrige TRQadj', act: 'Digite TGTref (Fig. 7) y la TGT indicada. Sin eso, ETF y ATF salen sin la corrección.', ref: [REF.wp132, 'TM 1-1520-237-MTF, Fig. 7 (TGT Reference)'] });
    }
    adj = Math.round(adj * 10) / 10; out.calc['mp_adj' + e] = adj; out.calc['mp_adjDet' + e] = det + ` = ${fmt(adj, 1)}`;
    if (!tt) return;
    const str = Math.round(adj / tt.v * 1000) / 1000; out.calc['mp_str' + e] = str; out.calc['mp_strDet' + e] = `${fmt(adj, 1)} / ${fmt(tt.v, 1)} = ${fmt(str, 3)}`;
    const et = C.etf(str, fat); out.calc['mp_etf' + e] = et.v; out.calc['mp_etfDet' + e] = et.det; etfs.push(et.v);
    const mpRef = [`Hoja MTF pág. 2: Maximum Power Data · Motor #${e}`, REF.wp132, 'TM 1-1520-237-MTF, Fig. 9 (ETF) y Fig. 12 (TTV)'];
    if (et.v < 0.85) W('mp_etf' + e, 'prec', { t: `Motor #${e}: ETF bajo el mínimo`, val: fmt(et.v, 2), lim: 'ETF mín. 0,85 (T701C/D)', act: `Hacer ${REF.wp75}.`, ref: mpRef });
    const last = num(v['mp_last' + e]);
    if (last !== null && caidaETF(last, et.v) > 0.05) W('mp_etf' + e, 'prec', { t: `Motor #${e}: ETF degradado desde el último registro`, val: `${fmt(et.v, 2)} (último ${fmt(last, 2)}, bajó ${fmt(last - et.v, 2)})`, lim: 'caída ≤ 0,05', act: `Hacer ${REF.wp75}.`, ref: mpRef });
  });
  if (etfs.length === 2) { const { atf, mil } = C.atf(etfs[0], etfs[1]); out.calc.atf = atf; out.calc.atfDet = `(${fmt(etfs[0], 2)} + ${fmt(etfs[1], 2)}) / 2 = ${mil % 10 ? `${fmt(mil / 1000, 3)} ⇒ ` : ''}${fmt(atf, 2)}`;
    if (atf < 0.9) W('mp_atf', 'prec', { t: 'ATF de la aeronave bajo el mínimo', val: fmt(atf, 2), lim: 'ATF mín. 0,90 (T701C/D)', act: `Revise ETF de cada motor; ${REF.wp75}.`, ref: ['Hoja MTF pág. 2: Maximum Power Data · ATF', REF.wp132] }); }
  // Vibraciones y T&B
  VIB.forEach(([k, t2, lim, inc]) => { const x = num(v[k]); if (x !== null && (inc ? x > lim : x >= lim)) W(k, 'prec', { t: `Vibración alta: ${t2.replace(/\s*\(.*\)/, '')}`, val: `${fmt(x, inc && x < lim + 0.005 ? 3 : 2)} ips`, lim: `${inc ? '≤' : '<'} ${fmt(lim, 2)} ips`,
    act: k.startsWith('v1') || k.startsWith('v2') ? 'Balancear o revisar el eje (Quick Reference: > 2,0 ips reemplazar el eje).' : 'Balancear o revisar el componente.', ref: inc ? [REF.qr] : [REF.sheet2 + ': Vibration Data', REF.qr] }); });
  TB_REG.forEach((r, i) => {
    const ab = num(v['tb_ab' + i]), amb = num(v['tb_amb' + i]);
    const tbRef = [`Hoja MTF pág. 2: Main Rotor Track and Balance · ${r}`, REF.qr];
    if (i === 0 && amb !== null && amb > 0.2) W('tb_amb' + i, 'prec', { t: 'Ground Balance del rotor principal fuera de límite', val: `${fmt(amb, 2)} ips`, lim: '≤ 0,20 ips', act: 'Corregir el balance antes de volar los regímenes siguientes.', ref: tbRef });
    if (i >= 2) {
      if (ab !== null && ab > 0.25) W('tb_ab' + i, 'prec', { t: `Track & Balance ${r}: vibración vertical (A+B) alta`, val: `${fmt(ab, 2)} ips`, lim: '≤ 0,25 ips', act: 'Corregir Track & Balance.', ref: tbRef });
      if (amb !== null && amb > 0.2) W('tb_amb' + i, 'prec', { t: `Track & Balance ${r}: vibración lateral (A−B) alta`, val: `${fmt(amb, 2)} ips`, lim: '≤ 0,20 ips', act: 'Corregir Track & Balance.', ref: tbRef });
    }
  });
  // Valores leídos de las fotos (límites del Cap. 5 según la fase del momento)
  (S.moments || []).forEach(m => {
    const L = PHASE[m.ph] || {}, ias = num((m.ctx || {}).ias);
    Object.entries(m.ctx || {}).forEach(([k, x]) => {
      x = num(x); let l = L[k]; if (x === null || !l) return;
      if (/^trq/.test(k) && l === LIM.trq120 && ias !== null && ias > 80) l = LIM.trq100;
      const eng = (momById(m.sec, m.id) || {}).eng;   // chequeo de un motor a la vez: límites de potencia máxima solo para ese motor
      if (eng && k === 'tgt' + eng) l = LIM.tgtMax;
      if (eng && k === 'trq' + eng) l = LIM.trqMono;
      if (!outOf(x, l.g)) {
        if (k === 'xp' && m.ph !== 'idle' && x < 45 && ['hover', 'cr'].includes(m.sec)) W('ctx:' + m.uid + ':' + k, 'nota', { t: 'XMSN Oil Press bajo 45 psi', val: `${fmtK(k, x)} psi`, lim: 'estable 45–60 psi en hover o vuelo nivelado', act: 'Si la lectura es estable en hover o vuelo recto y nivelado, anotar en DA Form 2408-13-1.', ref: ['TM 1-1520-237-10, par. 5-7a'], loc: `Foto leída · ${m.t}`, go: 'mom:' + m.sec });
        return;
      }
      const red = outOf(x, l.y), full = CTX[k] ? CTX[k].split(' (')[0] : k, unit = (full.match(/\s(psi|°C|%)$/) || [, /TRQ|RPM/.test(full) ? '%' : ''])[1];
      const name = full.replace(/\s(psi|°C|%)$/, '');
      W('ctx:' + m.uid + ':' + k, red ? 'adv' : 'prec', { t: `${name} ${red ? 'en rango rojo (límite excedido)' : 'en rango de precaución'}`, val: `${fmtK(k, x)} ${unit}`.trim(), lim: l.txt,
        act: red ? (l === LIM.tgtStart ? 'Abortar el arranque. ' : '') + ACT53 : 'Rango amarillo del Cap. 5: verifique el tiempo en ese rango y si exige anotación en DA Form 2408-13-1.',
        ref: [...l.refs, ...(red ? [REF.p53] : [])], loc: `Foto leída · ${m.t}`, go: 'mom:' + m.sec });
    });
  });
  // Segmentos quemados (criterio de Chad, 23DIC2026): uno solo se acepta; dos seguidos en un cambio de color no se permiten; dos seguidos fuera de ahí solo se informan
  (S.moments || []).forEach(m => offPairs(m.off).forEach(p => {
    const n = OFF_NAME[p.k] || p.k, rng = `${fmtK(p.k, p.lo)} a ${fmtK(p.k, p.hi)}`, o = { val: rng, ref: ['Criterio del PPM (23DIC2026)', SRC.pdu.includes(p.k) ? REF.pdu : REF.cdu], loc: `Foto leída · ${m.t}`, go: 'mom:' + m.sec };
    if (p.trans) W('off:' + m.uid + ':' + p.k + p.lo, 'prec', Object.assign(o, { t: `${n}: segmentos seguidos apagados en el cambio de color`, act: 'Dos segmentos seguidos quemados en la transición rojo-amarillo o amarillo-verde no se permiten. Compruébelo en el instrumento; usted decide la marca.' }));
    else W('off:' + m.uid + ':' + p.k + p.lo, 'nota', Object.assign(o, { t: `${n}: segmentos seguidos apagados`, act: OFF_EDGE[p.k.replace(/\d$/, '')] ? 'Están fuera de los cambios de color. Se informa para que usted lo valore.' : 'La app no tiene definido dónde cambia de color esta barra. Verifique si están en una transición.' }));
  }));
  // Notas para el PPM: X sin descripción, datos no legibles y fotos que no coinciden
  Object.keys(S.m || {}).forEach(id => {
    if (S.m[id] !== 'x' || (S.note && (S.note[id] || '').trim())) return;
    const dm = id.match(/^(e\d+)_(\d)$/), it = ITEMS[dm ? dm[1] : id];
    if (!it) return;
    W('x:' + id, 'nota', { t: 'Ítem marcado X sin descripción de la deficiencia', val: dm ? `Motor #${dm[2]}` : '', act: 'Escriba la deficiencia; pasa a REMARKS y es obligatoria para generar el PDF.', ref: [`Hoja MTF: ${itemLoc(it)}`, 'Hoja MTF: REMARKS'], loc: itemLoc(it) + (dm ? ` · Motor #${dm[2]}` : ''), go: dm ? 'note:' + id : it.f[0] ? it.f[0].k : 'item:' + it.id });
  });
  Object.keys(S.ill || {}).forEach(k => { if (S.ill[k] && !((S.conf || {})[k] || {}).seg) W(k, 'nota', { t: 'Dato no legible en la foto', act: 'Digítelo a mano desde el instrumento o suba otra foto más clara.', ref: ['Lectura de fotos de la app (CDU/PDU)', REF.cdu] }); });
  Object.keys(S.conf || {}).forEach(k => { const c = S.conf[k]; if (c && c.seg) W(k, 'nota', { t: 'Lectura de barra entre dos segmentos', val: `${fmt(c.a)} o ${fmt(c.b)}`, act: 'Mire la foto y elija en el ítem el último segmento encendido.', ref: ['Lectura de fotos de la app (CDU/PDU)', REF.cdu] }); else if (c) W(k, 'nota', { t: 'Las dos fotos muestran valores distintos', val: `Foto 1: ${fmt(c.a, 1)} · Foto 2: ${fmt(c.b, 1)} (quedó ${fmt(num(v[k]), 1)})`, act: 'Elija en el ítem cuál foto vale.', ref: ['Lectura de fotos de la app (CDU/PDU)'] }); });
  out.warn = out.warn.map((w, i) => [w, i]).sort((a, b) => LVL[a[0].lvl].rank - LVL[b[0].lvl].rank || a[1] - b[1]).map(x => x[0]);
  return out;
}

/* ---------- PDF (réplica tipográfica de la hoja) ---------- */
async function buildPDF(S, E, PDFLib) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  const fR = await doc.embedFont(StandardFonts.Helvetica), fB = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 792, H = 612, M = 18, GAP = 10, CW = (W - 2 * M - GAP) / 2;
  const K = rgb(0, 0, 0), GR = rgb(0.82, 0.82, 0.82), LG = rgb(0.93, 0.93, 0.93);
  const clean = s => String(s ?? '').replace(/[≤]/g, '<=').replace(/[≥]/g, '>=').replace(/[−–—]/g, '-').replace(/[⇒→]/g, '>').replace(/[·]/g, '-').replace(/[^\n\x20-\x7E -ÿ]/g, '');
  const pages = [doc.addPage([W, H]), doc.addPage([W, H])];
  const v = S.v, c = E.calc;
  const val = (k, d) => { const x = c[k] !== undefined && c[k] !== null ? c[k] : v[k]; if (x === '' || x === null || x === undefined) return ''; return isNaN(+x) ? String(x) : fmt(+x, d === undefined ? (String(x).includes('.') ? 1 : 0) : d); };
  function txt(p, s, x, y, size, font, maxW) {
    s = clean(s); let sz = size; while (maxW && sz > 4 && font.widthOfTextAtSize(s, sz) > maxW) sz -= 0.25;
    p.drawText(s, { x, y, size: sz, font, color: K });
  }
  function mark(p, m, x, y, w, h) {
    const cx = x + w / 2, cy = y + h / 2, s = Math.min(w, h) * 0.32;
    if (m === 'ok') { p.drawLine({ start: { x: cx - s, y: cy }, end: { x: cx - s * 0.3, y: cy - s * 0.8 }, thickness: 1.2, color: K }); p.drawLine({ start: { x: cx - s * 0.3, y: cy - s * 0.8 }, end: { x: cx + s * 1.1, y: cy + s }, thickness: 1.2, color: K }); }
    else if (m === 'x') { p.drawLine({ start: { x: cx - s, y: cy - s }, end: { x: cx + s, y: cy + s }, thickness: 1.2, color: K }); p.drawLine({ start: { x: cx - s, y: cy + s }, end: { x: cx + s, y: cy - s }, thickness: 1.2, color: K }); }
    else if (m === '-') p.drawLine({ start: { x: cx - s * 0.7, y: cy }, end: { x: cx + s * 0.7, y: cy }, thickness: 0.8, color: K });
  }
  // Columna: lista de filas; cada fila = celdas {w, t, b, fill, m, al}
  function column(p, x0, rows, top, bottom) {
    const hsum = rows.reduce((a, r) => a + (r.h || 1), 0);
    const rh = Math.min(13, (top - bottom) / hsum);
    let y = top;
    rows.forEach(r => {
      const h = rh * (r.h || 1); y -= h;
      let x = x0; const fs = Math.min(7, rh * 0.62);
      r.c.forEach(cell => {
        const w = cell.w * CW;
        if (cell.fill) p.drawRectangle({ x, y, width: w, height: h, color: cell.fill });
        p.drawRectangle({ x, y, width: w, height: h, borderColor: K, borderWidth: 0.5 });
        if (cell.m !== undefined) mark(p, cell.m, x, y, w, h);
        else if (cell.t !== undefined && cell.t !== '') {
          const font = cell.b ? fB : fR, s = clean(cell.t);
          const lines = r.h > 1 ? wrap(s, font, fs, w - 4) : [s];
          lines.slice(0, Math.floor(h / (fs + 1.5))).forEach((ln, i) => {
            const tw = font.widthOfTextAtSize(ln, fs);
            const tx = cell.al === 'c' ? x + (w - Math.min(tw, w - 3)) / 2 : cell.al === 'r' ? x + w - 2 - Math.min(tw, w - 3) : x + 2 + (cell.ind || 0);
            txt(p, ln, tx, r.h > 1 ? y + h - (i + 1) * (fs + 1.5) : y + (h - fs) / 2 + 1, fs, font, w - 3 - (cell.ind || 0));
          });
        }
        x += w;
      });
    });
    return y;
  }
  function wrap(s, font, fs, w) { const out = []; String(s).split('\n').forEach(par => { let line = ''; par.split(' ').forEach(word => { const t = line ? line + ' ' + word : word; if (font.widthOfTextAtSize(t, fs) > w && line) { out.push(line); line = word; } else line = t; }); out.push(line); }); return out; }
  const head = t => ({ c: [{ w: 1, t, b: 1, fill: GR }] });
  function itemRows(sec) {
    const rows = [head(sec.t)];
    sec.items.forEach(it => {
      const ind = (it.sub || 0) * 9, m = S.m[it.id] || '-';
      const label = `${it.n} ${it.t}`.trim();
      if (it.grid) {
        rows.push({ c: [{ w: 0.6, t: label, ind }, { w: 0.15, t: 'ENG1', b: 1, al: 'c' }, { w: 0.15, t: 'ENG2', b: 1, al: 'c' }, { w: 0.1, m }] });
        it.grid.forEach(g => rows.push({ c: [{ w: 0.6, t: `${g[1]} (${g[2]})`, ind: 9 }, { w: 0.15, t: val('tx_' + g[0] + '1'), al: 'c' }, { w: 0.15, t: val('tx_' + g[0] + '2'), al: 'c' }, { w: 0.1, t: '' }] }));
        return;
      }
      if (it.hdr && !it.f.length && !['s3', 's5', 'r6', 'c3', 'c7', 'c8'].includes(it.id) && it.sub) { rows.push({ c: [{ w: 0.9, t: label, ind }, { w: 0.1, m }] }); return; }
      const fv = it.f.map(f => { const t = val(f.k); return t ? `${t} ${['#1', '#2'].includes(f.u) ? '' : f.u}`.trim() : ''; });
      const vt = it.f.length === 2 ? fv.join(' / ') : (fv[0] || '');
      rows.push({ c: [{ w: it.f.length ? 0.62 : 0.9, t: label, ind }, ...(it.f.length ? [{ w: 0.28, t: (it.f.length === 2 && !fv[0] && !fv[1]) ? '' : vt, al: 'c' }] : []), { w: 0.1, m }] });
    });
    return rows;
  }
  function remarkRows(key, secIds, n) {
    const auto = [];
    secIds.forEach(id => SECTIONS.find(s => s.id === id).items.forEach(it => { if (S.m[it.id] === 'x') auto.push(`${it.n} ${it.t}: ${S.note[it.id] || ''}`.trim()); if (it.dual) {} }));
    if (secIds.includes('eco')) SECTIONS.find(s => s.id === 'eco').items.forEach(it => ['1', '2'].forEach(e => { if (S.m[it.id + '_' + e] === 'x') auto.push(`Eng #${e} ${it.t}: ${S.note[it.id + '_' + e] || ''}`); }));
    const free = (S.rem[key] || '').trim();
    const text = [...auto, free].filter(Boolean).join('\n');
    return [{ c: [{ w: 1, t: 'REMARKS:', b: 1 }] }, { h: n, c: [{ w: 1, t: text }] }];
  }
  // ---- Página 1 ----
  const p1 = pages[0], h = S.h;
  const titleY = H - M - 10;
  txt(p1, 'UH-60A/L MAINTENANCE TEST FLIGHT CHECK SHEET', M, titleY, 10, fB);
  txt(p1, 'Para uso de este formato ver TM 1-1520-237-MTF', W - M - 190, titleY, 6.5, fR);
  const hdr = [
    { c: [{ w: 0.5, t: `Aircraft: ${h.aircraft || ''}` }, { w: 0.5, t: `Hours: ${fmtHrs(h.hours)}` }] },
    { c: [{ w: 1, t: `Purpose: ${[h.ptype, h.purpose === 'Otro' ? h.pother : h.purpose].filter(Boolean).join(' - ')}` }] },
    { c: [{ w: 1, t: `Pilot and Unit: ${[h.grade, h.name].filter(Boolean).join(' ')}${h.unit ? ' - ' + h.unit : ''}` }] },
    { c: [{ w: 0.25, t: `Ramp WGT: ${h.ramp ? fmt(num(h.ramp)) + ' lb' : ''}` }, { w: 0.15, t: 'CG:' }, { w: 0.08, m: S.m.cg || '-' }, { w: 0.22, t: `FAT: ${h.fat !== undefined && h.fat !== '' ? h.fat + ' °C' : ''}` }, { w: 0.3, t: `PA: ${h.pa ? fmt(num(h.pa)) + ' ft' : ''}` }] },
    { c: [{ w: 0.5, t: `DA: ${c.hdrDA !== null && c.hdrDA !== undefined ? fmt(c.hdrDA) + ' ft' : ''}` }, { w: 0.5, t: `Date: ${h.date || ''}` }] },
    { c: [{ w: 1, t: 'SYMBOLS:  (check) Satisfactory   X Deficiency   - No aplica', b: 1, fill: LG }] }
  ];
  const left1 = [...hdr, ...itemRows(SECTIONS[0]), ...itemRows(SECTIONS[1]), ...remarkRows('p1l', ['prior', 'bse'], 3)];
  const right1 = [...['se', 'ru', 'taxi', 'hover', 'bt', 'at', 'cl'].flatMap(id => itemRows(SECTIONS.find(s => s.id === id))), ...remarkRows('p1r', ['se', 'ru', 'taxi', 'hover', 'bt', 'at', 'cl'], 3)];
  column(p1, M, left1, titleY - 6, M);
  column(p1, M + CW + GAP, right1, titleY - 6, M);
  // ---- Página 2 ----
  const p2 = pages[1];
  const left2 = [...itemRows(SECTIONS.find(s => s.id === 'cr')), ...itemRows(SECTIONS.find(s => s.id === 'sd')), ...remarkRows('p2l', ['cr', 'sd'], 3)];
  column(p2, M, left2, H - M, M);
  const eco = SECTIONS.find(s => s.id === 'eco');
  const R = [];
  R.push({ c: [{ w: 0.7, t: 'ENGINE CHECK OUT PROCEDURES', b: 1, fill: GR }, { w: 0.15, t: '#1', b: 1, al: 'c', fill: GR }, { w: 0.15, t: '#2', b: 1, al: 'c', fill: GR }] });
  eco.items.forEach(it => R.push({ c: [{ w: 0.7, t: it.t }, { w: 0.15, m: S.m[it.id + '_1'] || '-' }, { w: 0.15, m: S.m[it.id + '_2'] || '-' }] }));
  R.push({ c: [{ w: 0.25, t: 'MAIN ROTOR TRACK AND BALANCE', b: 1, fill: GR }, { w: 0.25, t: 'A+B (ips)', b: 1, al: 'c', fill: GR }, { w: 0.25, t: 'A-B (ips)', b: 1, al: 'c', fill: GR }, { w: 0.25, t: 'Trk Sprd (mm)', b: 1, al: 'c', fill: GR }] });
  TB_REG.forEach((r, i) => R.push({ c: [{ w: 0.25, t: r }, { w: 0.25, t: val('tb_ab' + i, 2), al: 'c' }, { w: 0.25, t: val('tb_amb' + i, 2), al: 'c' }, { w: 0.25, t: val('tb_trk' + i), al: 'c' }] }));
  R.push({ c: [{ w: 0.75, t: 'VIBRATION DATA', b: 1, fill: GR }, { w: 0.25, t: 'ips', b: 1, al: 'c', fill: GR }] });
  VIB.forEach(([k, t]) => R.push({ c: [{ w: 0.75, t }, { w: 0.25, t: val(k, 2), al: 'c' }] }));
  R.push({ c: [{ w: 1, t: 'CONVERSION: 1 mm=0.04 · 2 mm=0.08 · 3 mm=0.12 · 4 mm=0.16 · 5 mm=0.20 · 6 mm=0.24 · 7 mm=0.28 · 8 mm=0.32 · 9 mm=0.35 · 10 mm=0.39', fill: LG }] });
  R.push({ c: [{ w: 0.5, t: 'IVHMS HIT BASELINE  #1 Engine', b: 1, fill: GR }, { w: 0.5, t: '#2 Engine', b: 1, fill: GR }] });
  const hitRow = (lab, k, u) => ({ c: [{ w: 0.22, t: lab }, { w: 0.28, t: (val(k + '1') ? val(k + '1') + ' ' + u : ''), al: 'c' }, { w: 0.22, t: lab }, { w: 0.28, t: (val(k + '2') ? val(k + '2') + ' ' + u : ''), al: 'c' }] });
  R.push({ c: [{ w: 0.22, t: 'SN: GE-E-' }, { w: 0.28, t: v.hit_sn1 || '' }, { w: 0.22, t: 'SN: GE-E-' }, { w: 0.28, t: v.hit_sn2 || '' }] });
  R.push(hitRow('PA', 'hit_pa', 'ft'), hitRow('OAT', 'hit_oat', '°C'), hitRow('IAS', 'hit_ias', 'kts'), hitRow('Table', 'hit_tab', '°C'));
  [1, 2, 3].forEach(i => R.push({ c: [{ w: 0.22, t: ['1st', '2nd', '3rd'][i - 1] + ' Read' }, { w: 0.28, t: val(`hit_r${i}_1`) ? val(`hit_r${i}_1`) + ' °C' : '', al: 'c' }, { w: 0.22, t: ['1st', '2nd', '3rd'][i - 1] + ' Read' }, { w: 0.28, t: val(`hit_r${i}_2`) ? val(`hit_r${i}_2`) + ' °C' : '', al: 'c' }] }));
  R.push(hitRow('Margin', 'hit_m', '°C'));
  R.push({ c: [{ w: 0.22, t: 'Accept. +20' }, { w: 0.28, t: val('hit_p1'), al: 'c' }, { w: 0.22, t: 'Accept. +20' }, { w: 0.28, t: val('hit_p2'), al: 'c' }] });
  R.push({ c: [{ w: 0.22, t: 'Accept. -20' }, { w: 0.28, t: val('hit_n1'), al: 'c' }, { w: 0.22, t: 'Accept. -20' }, { w: 0.28, t: val('hit_n2'), al: 'c' }] });
  R.push({ c: [{ w: 0.5, t: 'MAXIMUM POWER DATA  #1 Engine', b: 1, fill: GR }, { w: 0.5, t: '#2 Engine', b: 1, fill: GR }] });
  const mpRow = (lab, a, b, d) => ({ c: [{ w: 0.22, t: lab }, { w: 0.28, t: a, al: 'c' }, { w: 0.22, t: lab }, { w: 0.28, t: b, al: 'c' }] });
  R.push(mpRow('SN: GE-E-', v.mp_sn1 || '', v.mp_sn2 || ''), mpRow('Hours', val('mp_hr1', 1), val('mp_hr2', 1)));
  const tx = e => val('mp_trq' + e) && val('mp_tsf' + e) ? `${val('mp_trq' + e)} x ${val('mp_tsf' + e, 3)} = ${val('mp_adj' + e, 1)}` : '';
  R.push(mpRow('TRQobs x TSF', tx(1), tx(2)));
  const tv = e => c['mp_adj' + e] !== undefined && c['ttv' + e] ? `${fmt(c['mp_adj' + e], 1)} / ${fmt(c['ttv' + e], 1)}` : '';
  R.push(mpRow('TRQadj/TTV', tv(1), tv(2)), mpRow('STR', val('mp_str1', 3), val('mp_str2', 3)), mpRow('ETF', val('mp_etf1', 2), val('mp_etf2', 2)));
  R.push({ c: [{ w: 0.22, t: 'ATF' }, { w: 0.78, t: val('atf', 2) }] });
  const rr = remarkRows('p2r', ['eco'], 2);
  R.push(...rr);
  const sig = [h.grade, (h.name || '').toUpperCase()].filter(Boolean).join(' ');
  R.push({ c: [{ w: 0.2, t: 'Signature:', b: 1 }, { w: 0.45, t: sig, b: 1 }, { w: 0.35, t: `IDP: ${String(h.idp || '').trim()}`.trim(), b: 1 }], h: 1.4 });
  column(p2, M + CW + GAP, R, H - M, M);
  [p1, p2].forEach((p, i) => txt(p, `${h.aircraft || ''}  ${h.date || ''}  -  Pág. ${i + 1}/2`, W - M - 120, 6, 6, fR));
  return await doc.save();
}

const MTF = { D, C, SECTIONS, ITEMS, TB_REG, VIB, CTX, SRC, SEG, SEG_OF, segVals, segCheck, fmtK, MOMENTS, PHASE, LVL, REF, parseNum, parseOff, offPairs, fmtHrs, fieldLoc, itemLoc, evaluate, buildPDF, num, fmt };
if (typeof module !== 'undefined') module.exports = MTF; else root.MTF = MTF;
})(this);
