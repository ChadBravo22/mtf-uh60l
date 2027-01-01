/* MTF UH-60L – PDF sobre el formato original escaneado (certificado). Coordenadas en píxeles de bg1.jpg (2294x1857) y bg2.jpg (2199x1802). */
(function (root) {
const M = root.MTF || require('./core.js');
const { SECTIONS, TB_REG, VIB, num, fmt, fmtHrs } = M;
// Líneas de fila detectadas en el escaneo, medidas en dos x por banda (corrige la inclinación)
const B = {
  1: {
    A: { xa: 275, xb: 585, la: [140,179,253,291,365,403,476,512,551,588,624,660,698,735,772,809,846,882,919,956,993,1030,1067,1104,1140,1177,1214,1251,1288,1325,1361,1398,1435,1470,1802],
                          lb: [142,180,254,293,366,404,477,514,552,589,625,661,699,736,772,809,846,882,919,956,993,1029,1066,1103,1139,1176,1213,1250,1286,1323,1360,1397,1434,1469,1802] },
    B: { xa: 745, xb: 1065, la: [142,181,255,294,367,406,478,515,553,590,626,663,699,736,773,809,846,882,919,956,992,1029,1066,1102,1139,1175,1212,1249,1285,1322,1359,1395,1432,1468,1801],
                           lb: [146,185,259,297,370,408,481,517,555,592,628,665,701,738,774,810,846,883,919,955,992,1028,1065,1101,1137,1174,1210,1246,1283,1320,1356,1393,1430,1465,1799] },
    C: { xa: 1275, xb: 1580, la: [149,186,224,261,298,335,372,409,446,483,520,556,593,629,666,702,738,774,811,846,883,919,955,992,1028,1064,1100,1137,1173,1209,1246,1282,1318,1797],
                            lb: [149,186,223,261,298,335,372,409,446,482,519,556,592,628,665,702,738,774,810,846,883,919,955,992,1028,1064,1100,1137,1173,1209,1246,1282,1317,1796] },
    D: { xa: 1735, xb: 2165, la: [149,186,223,261,298,335,371,408,445,482,519,556,592,628,664,701,738,774,810,847,883,919,956,992,1027,1064,1100,1137,1172,1210,1246,1283,1318,1795] }
  },
  2: {
    E: { xa: 270, xb: 550, la: [70,106,142,178,214,250,286,323,360,396,433,469,505,542,578,615,651,688,724,760,797,833,870,906,942,979,1015,1051,1088,1124,1161,1197,1233,1269,1707],
                          lb: [74,110,146,183,219,255,292,328,364,401,437,473,510,546,582,618,654,691,727,763,799,835,871,907,943,979,1015,1051,1087,1123,1159,1196,1232,1267,1705] },
    F: { xa: 730, xb: 1030, la: [78,114,151,187,223,260,296,332,368,404,440,476,513,549,584,621,656,692,728,764,800,835,871,907,943,979,1015,1049,1085,1122,1158,1194,1230,1265,1703],
                           lb: [83,119,155,191,228,264,300,336,372,408,444,480,516,551,587,623,658,694,729,765,801,836,872,907,943,978,1014,1049,1084,1121,1157,1193,1228,1263,1699] },
    G: { xa: 1190, xb: 1520, la: [84,120,156,193,228,265,301,337,373,408,445,480,515,552,588,623,659,694,729,765,801,836,872,907,972,1049,1085,1121,1155,1698],
                            lb: [82,119,154,190,226,262,298,334,370,406,442,477,512,549,585,621,656,692,726,763,799,835,870,906,971,1048,1084,1120,1154,1697] },
    H: { xa: 1720, xb: 1980, la: [79,116,151,188,223,259,295,331,365,402,438,474,510,546,581,617,653,689,725,761,796,832,868,904,940,975,1007,1154,1698],
                            lb: [81,117,153,188,224,260,296,332,367,403,440,475,511,547,582,619,654,690,726,762,798,833,869,905,941,977,1008,1155,1695] }
  }
};
const XC = { A: 650, B: 650, C: 1645, D: 1645, E: 630, F: 630, G: 1650, H: 1650 };
let STRAIGHT = false;
function lineY(pg, b, i, x) { if (STRAIGHT) x = XC[b]; const d = B[pg][b], a = d.la[i], c = (d.lb || d.la)[i]; return d.lb ? a + (c - a) * (x - d.xa) / (d.xb - d.xa) : a; }
const rowY = (pg, b, i, x) => (lineY(pg, b, i, x) + lineY(pg, b, i + 1, x)) / 2;
// Ubicación de cada ítem: [página, banda, fila]; columna de marca por banda
const MARKX = { A: 200, B: 679, C: 1203, D: 1670, E: 186, F: 655 };
const POS = {};
const put = (pg, b, start, ids) => ids.forEach((id, k) => { if (id) POS[id] = [pg, b, start + k]; });
put(1, 'A', 8, ['p1', 'p2', 'p3']);
put(1, 'A', 12, ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b7a', 'b7b', 'b7c', 'b8', 'b8a', 'b9', 'b10', 'b11', 'b11a', 'b11b']);
put(1, 'B', 7, ['b11c', 'b11c1', 'b11c2', 'b11c3', 'b11c4', 'b11d', 'b11d1', 'b11d2', 'b11e', 'b11e1', 'b11e2', 'b11f', 'b11g', 'b12', 'b13', 'b14', 'b15', 'b16', 'b17', 'b18', 'b19', 'b20', 'b21', 'b22', 'b23', 'b24']);
put(1, 'C', 0, ['s3', 's3a', 's3b', 's3c', 's3d', 's4', 's5', 's5a', 's5b', 's5c', 's5d', 's6', 's7', 's8', 's10', 's10a', 's10b', 's11', 's12', null, 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r6a', 'r6a1', 'r6a2', 'r6b', 'r6c', 'r6d']);
put(1, 'D', 0, ['t1']); put(1, 'D', 10, ['t2', 't3', 't4', 't5', null, 'h1', 'h1a', 'h1b', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', null, 'bt1', null, 'at1', null, 'cl1']);
put(2, 'E', 0, ['c1', 'c1a', 'c1a1', 'c1a2', 'c1a3', 'c1a4', 'c1a5', 'c1a6', 'c1a7', 'c1b', 'c2', 'c2a', 'c2a1', 'c2a2', 'c2b', 'c3', 'c3a', 'c3b', 'c3c', 'c3d', 'c3e', 'c3f', 'c4', 'c5', 'c5a', 'c5b', 'c5c', 'c5d', 'c5e', 'c6', 'c6a', 'c6b']);
put(2, 'F', 0, ['c7a', 'c7b', 'c7c', 'c7d', 'c8', 'c8a', 'c8a1', 'c8a2', 'c8a3', 'c8a4', 'c8a5', 'c8a6', 'c8b', 'c8b1', 'c8b2', 'c8b3', 'c8c', 'c8d', 'c8e', 'c8f', 'c8g', 'c8g1', 'c8g2', 'c8g3', 'c8g4', 'c8g5', 'c9', null, null, 'd1', 'd2', 'd3', 'd4']);
POS.c7 = [2, 'F', -1];
// Celdas de valor: clave -> [página, banda, fila, x centro]
const VAL = {};
const val = (k, id, x) => { VAL[k] = [POS[id][0], POS[id][1], POS[id][2], x]; };
val('b8a', 'b8a', 592); val('b9', 'b9', 592);
[['b11c1', 'a', 900], ['b11c1', 'b', 1062], ['b11c2', 'a', 900], ['b11c2', 'b', 1062], ['b11c3', 'a', 900], ['b11c3', 'b', 1062], ['b11c4', 'a', 900], ['b11c4', 'b', 1062], ['b11d1', 'a', 900], ['b11d1', 'b', 1062]].forEach(([id, s, x]) => val(id + s, id, x));
val('b11e1', 'b11e1', 1062); val('b11e2', 'b11e2', 1062); val('b12', 'b12', 1062); val('b14', 'b14', 1062);
['s3a', 's3b', 's3c', 's3d', 's5a', 's5b', 's5c', 's5d', 's8', 's10a', 's10b', 'r6a1', 'r6a2'].forEach(k => val(k, k, 1578));
val('r1a', 'r1', 1492); val('r1b', 'r1', 1612);
['c1', 'c2', 'c5', 'c6'].forEach(k => val(k, k, 568));
[['c1pa', 'c1a1'], ['c1fat', 'c1a2'], ['c1da', 'c1a3'], ['c1tnr', 'c1a4'], ['c1onr', 'c1a5'], ['c1zfw', 'c1a6'], ['c1fuel', 'c1a7'], ['c2b', 'c2b']].forEach(([k, id]) => val(k, id, 575));
val('c7a', 'c7a', 1045); val('c7d', 'c7d', 1045); val('d1', 'd1', 1030);
const C3 = { c3a: ['c3pa', 'c3pa2'], c3b: ['c3fat', 'c3fat2'], c3c: ['mp_tgt1', 'mp_tgt2'], c3d: ['c3ias', 'c3ias2'], c3e: ['mp_trq1', 'mp_trq2'], c3f: ['mp_ng1', 'mp_ng2'] };

async function buildOverlayPDF(S, E, PDFLib, bgBytes) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const INK = rgb(0, 0, 0);
  const clean = s => String(s ?? '').replace(/[≤]/g, '<=').replace(/[≥]/g, '>=').replace(/[−–—]/g, '-').replace(/[⇒→]/g, '>').replace(/[·]/g, '-').replace(/[^\n\x20-\x7E -ÿ]/g, '');
  const pages = {}, dims = { 1: [2294, 1857], 2: [2199, 1802] };
  STRAIGHT = !!(bgBytes && bgBytes.form);
  let formPages = null;
  if (STRAIGHT) formPages = await doc.embedPdf(bgBytes.form, [0, 1]);
  for (const pg of [1, 2]) {
    const p = doc.addPage([792, 612]);
    const s = Math.min(792 / dims[pg][0], 612 / dims[pg][1]), w = dims[pg][0] * s, h = dims[pg][1] * s, ox = (792 - w) / 2, oy = (612 - h) / 2;
    if (STRAIGHT) p.drawPage(formPages[pg - 1], { x: 0, y: 0, width: 792, height: 612 });
    else { const img = await doc.embedJpg(bgBytes[pg]); p.drawImage(img, { x: ox, y: oy, width: w, height: h }); }
    pages[pg] = { p, s, ox, top: oy + h };
  }
  const P = (pg, x, y) => ({ x: pages[pg].ox + x * pages[pg].s, y: pages[pg].top - y * pages[pg].s });
  const v = S.v, c = E.calc;
  const V = (k, d) => { const x = (c[k] !== undefined && c[k] !== null) ? c[k] : v[k]; if (x === '' || x === null || x === undefined) return ''; if (isNaN(+x)) return String(x); return fmt(+x, d === undefined ? (String(x).includes('.') ? 1 : 0) : d); };
  // texto: centrado (al:'c'), izquierda ('l') o derecha ('r') en coordenadas de imagen; pxSize = alto de letra en px de imagen
  function T(pg, str, x, y, al, px, maxW, bold) {
    str = clean(str); if (!str) return; const font = bold ? fb : f; const s = pages[pg].s; let size = (px || 22) * s;
    while (maxW && size > 3.5 && font.widthOfTextAtSize(str, size) > maxW * s) size -= 0.2;
    const w = font.widthOfTextAtSize(str, size) / s;
    const x0 = al === 'c' ? x - w / 2 : al === 'r' ? x - w : x;
    const q = P(pg, x0, y + (px || 22) * 0.36);
    pages[pg].p.drawText(str, { x: q.x, y: q.y, size, font, color: INK });
  }
  function MK(pg, m, x, y) {
    if (!m) return; const p = pages[pg].p, L = (a, b, cc, d, t) => p.drawLine({ start: P(pg, a, b), end: P(pg, cc, d), thickness: (t || 3.2) * pages[pg].s, color: INK });
    if (m === 'ok') { L(x - 13, y + 1, x - 4, y + 11); L(x - 4, y + 11, x + 14, y - 12); }
    else if (m === 'x') { L(x - 11, y - 11, x + 11, y + 11); L(x - 11, y + 11, x + 11, y - 11); }
    else if (m === '-') L(x - 9, y, x + 9, y, 2.6);
  }
  const rowAt = (pos, x) => pos[2] < 0 ? lineY(pos[0], pos[1], 0, x) - 18 : rowY(pos[0], pos[1], pos[2], x);
  // Marcas
  Object.entries(POS).forEach(([id, pos]) => { const x = MARKX[pos[1]]; MK(pos[0], S.m[id] || '-', x, rowAt(pos, x)); });
  // Valores
  Object.entries(VAL).forEach(([k, [pg, b, i, x]]) => { const t = V(k); if (t) T(pg, t, x, rowY(pg, b, i, x), 'c', 22, k.startsWith('c1') && k.length > 2 ? 64 : 95); });
  // Maximum Power Check (dos columnas por motor)
  Object.entries(C3).forEach(([id, [k1, k2]]) => {
    const pos = POS[id];
    const a = V(k1), b2 = V(k2);
    if (a) T(2, a, 385, rowY(2, 'E', pos[2], 385), 'c', 22, 120); if (b2) T(2, b2, 540, rowY(2, 'E', pos[2], 540), 'c', 22, 120);
  });
  if (V('c4a')) T(2, V('c4a'), 462, rowY(2, 'E', POS.c4[2], 440), 'c', 22, 110);
  if (V('c4b')) T(2, V('c4b'), 565, rowY(2, 'E', POS.c4[2], 565), 'c', 22, 90);
  // Taxi: grilla ENG1/ENG2
  ['rpm', 'xt', 'xp', 'ot', 'op', 'tgt', 'ng', 'trq'].forEach((g, k) => {
    if (g === 'xt' || g === 'xp') { const t = V('tx_' + g + '1') || V('tx_' + g + '2'); if (t) T(1, t, 2060, rowY(1, 'D', 2 + k, 2060), 'c', 22, 75); return; }
    ['1', '2'].forEach((e, j) => { const t = V('tx_' + g + e); if (t) T(1, t, j ? 2060 : 1950, rowY(1, 'D', 2 + k, 1950), 'c', 22, 75); });
  });
  // Encabezado
  const h = S.h, hy = rowY(1, 'A', 1, 600), py = rowY(1, 'A', 3, 600), ry = rowY(1, 'A', 5, 600);
  // Un dato del encabezado que no se entiende como número sale tal como se digitó, nunca en blanco
  const H = (k, d, u) => { const x = h[k]; return x === undefined || x === null || x === '' ? '' : (num(x) === null ? String(x) : fmt(num(x), d)) + (u || ''); };
  T(1, h.aircraft || '', 247, hy, 'c', 26, 140, true); T(1, fmtHrs(h.hours), 402, hy, 'c', 26, 150);
  T(1, [h.ptype, h.purpose === 'Otro' ? h.pother : h.purpose].filter(Boolean).join(' - '), 800, hy, 'c', 24, 620);
  T(1, [h.grade, h.name].filter(Boolean).join(' ') + (h.unit ? '  -  ' + h.unit : ''), 646, py, 'c', 26, 920);
  T(1, H('ramp', 0, ' lb'), 247, ry, 'c', 24, 140); MK(1, S.m.cg, 403, ry);
  T(1, H('fat', num(h.fat) % 1 ? 1 : 0, ' °C'), 567, ry, 'c', 24, 150); T(1, H('pa', 0, ' ft'), 726, ry, 'c', 24, 150);
  T(1, c.hdrDA !== null && c.hdrDA !== undefined ? fmt(c.hdrDA) + ' ft' : '', 885, ry, 'c', 24, 150); T(1, h.date || '', 1042, ry, 'c', 24, 150);
  // Página 2 derecha: Engine check out
  SECTIONS.find(s => s.id === 'eco').items.forEach((it, k) => ['1', '2'].forEach((e, j) => { const x = j ? 1626 : 1575; MK(2, S.m[it.id + '_' + e] || '-', x, rowY(2, 'G', k, x)); }));
  // Track & Balance
  TB_REG.forEach((r, i) => [['tb_ab' + i, 1795, 2], ['tb_amb' + i, 1897, 2], ['tb_trk' + i, 1995, undefined]].forEach(([k, x, d]) => { const t = V(k, d); if (t && !(i === 0 && k.startsWith('tb_trk'))) T(2, t, x, rowY(2, 'H', 1 + i, x), 'c', 22, 75); }));
  // Vibration
  VIB.forEach(([k], i) => { const t = V(k, 2); if (t) T(2, t, 1560, rowY(2, 'G', 13 + i, 1560), 'c', 22, 110); });
  // HIT
  const hitR = { hit_pa: 17, hit_oat: 18, hit_ias: 19, hit_tab: 20, hit_r1_: 21, hit_r2_: 22, hit_r3_: 23, hit_m: 24 };
  ['1', '2'].forEach((e, j) => {
    const x = j ? 1990 : 1790; T(2, v['hit_sn' + e] || '', j ? 1915 : 1715, rowY(2, 'H', 16, x), 'l', 22, 120);
    Object.entries(hitR).forEach(([k, r]) => { const t = V(k + e); if (t) T(2, t, x, rowY(2, 'H', r, x), 'c', 22, 80); });
    const xm = j ? 1991 : 1791, ya = lineY(2, 'H', 26, xm), yb = lineY(2, 'H', 27, xm);   // centro del espacio "_____", encima de la raya
    if (V('hit_p' + e)) T(2, V('hit_p' + e), xm, ya + 46, 'c', 22, 52);
    if (V('hit_n' + e)) T(2, V('hit_n' + e), xm, yb - 34, 'c', 22, 52);
  });
  // Maximum Power Data
  ['1', '2'].forEach((e, j) => {
    const o = j ? 250 : 0, y = r => rowY(2, 'G', r, 1260 + o);
    T(2, v['mp_sn' + e] || '', 1262 + o, y(20), 'l', 22, 120); T(2, V('mp_hr' + e, 1), 1215 + o, y(21), 'l', 22, 160);
    if (V('mp_trq' + e)) { T(2, V('mp_trq' + e), 1184 + o, y(23), 'c', 22, 56); T(2, V('mp_tsf' + e, 3), 1254 + o, y(23), 'c', 22, 56); T(2, V('mp_adj' + e, 1), 1325 + o, y(23), 'c', 22, 56); }
    if (c['mp_str' + e] !== undefined) T(2, fmt(c['mp_str' + e], 3), 1309 + o, y(24) - 17, 'c', 22, 90);
    T(2, V('mp_str' + e, 3), 1205 + o, y(25), 'l', 22, 150); T(2, V('mp_etf' + e, 2), 1205 + o, y(26), 'l', 22, 150);
  });
  T(2, V('atf', 2), 1205, rowY(2, 'G', 27, 1205), 'l', 22, 200);
  // Remarks (ítems X + notas libres)
  const auto = ids => ids.flatMap(id => SECTIONS.find(s => s.id === id).items.flatMap(it => it.dual
    ? ['1', '2'].filter(e => S.m[it.id + '_' + e] === 'x').map(e => `Eng #${e} ${it.t}: ${S.note[it.id + '_' + e] || ''}`)
    : (S.m[it.id] === 'x' ? [`${it.n} ${it.t}: ${S.note[it.id] || ''}`] : [])));
  function REM(pg, ids, key, x0, y0, wpx, y1) {
    const text = [...auto(ids), (S.rem[key] || '').trim()].filter(Boolean).join('\n'); if (!text) return;
    const s = pages[pg].s, size = 21 * s, lines = [];
    clean(text).split('\n').forEach(par => { let ln = ''; par.split(' ').forEach(w => { const t = ln ? ln + ' ' + w : w; if (f.widthOfTextAtSize(t, size) > wpx * s && ln) { lines.push(ln); ln = w; } else ln = t; }); lines.push(ln); });
    const lh = 30, max = Math.floor((y1 - y0) / lh);
    lines.slice(0, max).forEach((ln, i) => T(pg, ln, x0, y0 + i * lh + 15, 'l', 21));
  }
  REM(1, ['prior', 'bse'], 'p1l', 185, 1520, 920, 1790);
  REM(1, ['se', 'ru', 'taxi', 'hover', 'bt', 'at', 'cl'], 'p1r', 1190, 1370, 1040, 1785);
  REM(2, ['cr', 'sd'], 'p2l', 170, 1320, 910, 1695);
  REM(2, ['eco'], 'p2r', 1150, 1200, 890, 1640);
  T(2, [h.grade, (h.name || '').toUpperCase()].filter(Boolean).join(' '), 1292, 1671, 'l', 24, 470, true);
  T(2, 'IDP:', 1780, 1671, 'l', 24, 60, true);
  T(2, String(h.idp || '').trim(), 1845, 1671, 'l', 24, 195, true);   // opcional: vacío, el PPM escribe el número a mano sobre la raya
  return await doc.save();
}
M.buildOverlayPDF = buildOverlayPDF;
if (typeof module !== 'undefined') module.exports = M;
})(typeof window !== 'undefined' ? window : this);
