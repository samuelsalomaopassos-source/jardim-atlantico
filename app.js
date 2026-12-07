/* Residencial Jardim Atlântico — site vivo
   CONFIG: troque o número antes de mostrar ao cliente. */
const CONFIG = {
  whatsapp: '5573900000000', // FICTÍCIO — trocar pelo número real do corretor (DDI+DDD+número)
  pin: '2026',               // código de demonstração da área do corretor
  lat: -18.0858, lng: -39.5508, // Mucuri, BA
};

(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ni = new Intl.NumberFormat('pt-BR');
const TZ = 'America/Bahia';
const fmtHM = d => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- SOL (algoritmo SunCalc, V. Agafonkin, BSD) ---------- */
const Sun = (() => {
  const PI = Math.PI, rad = PI / 180, dayMs = 864e5, J1970 = 2440588, J2000 = 2451545, e = rad * 23.4397, J0 = 0.0009;
  const toJ = d => d.valueOf() / dayMs - 0.5 + J1970, fromJ = j => new Date((j + 0.5 - J1970) * dayMs), days = d => toJ(d) - J2000;
  const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = (l, b) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const az = (H, phi, d) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(d) * Math.cos(phi));
  const alt = (H, phi, d) => Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H));
  const sid = (d, lw) => rad * (280.16 + 360.9856235 * d) - lw;
  const M = d => rad * (357.5291 + 0.98560028 * d);
  const L = m => m + rad * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m)) + rad * 102.9372 + PI;
  function position(date, lat, lng) {
    const lw = rad * -lng, phi = rad * lat, d = days(date), m = M(d), l = L(m);
    const H = sid(d, lw) - ra(l, 0), de = dec(l, 0);
    const a = az(H, phi, de);
    return { altitude: alt(H, phi, de) / rad, bearing: (a / rad + 180 + 360) % 360 };
  }
  function times(date, lat, lng) {
    const lw = rad * -lng, phi = rad * lat, d = days(date);
    const n = Math.round(d - J0 - lw / (2 * PI));
    const ds = J0 + (0 + lw) / (2 * PI) + n;
    const m = M(ds), l = L(m), de = dec(l, 0);
    const Jnoon = J2000 + ds + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);
    const h0 = -0.833 * rad;
    const w = Math.acos((Math.sin(h0) - Math.sin(phi) * Math.sin(de)) / (Math.cos(phi) * Math.cos(de)));
    const a = J0 + (w + lw) / (2 * PI) + n;
    const Jset = J2000 + a + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);
    return { sunrise: fromJ(Jnoon - (Jset - Jnoon)), sunset: fromJ(Jset), noon: fromJ(Jnoon) };
  }
  return { position, times };
})();
const compassWord = b => ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'][Math.round(b / 45) % 8];
const compassFine = b => ['norte', 'norte-nordeste', 'nordeste', 'leste-nordeste', 'leste', 'leste-sudeste', 'sudeste', 'sul-sudeste', 'sul', 'sul-sudoeste', 'sudoeste', 'oeste-sudoeste', 'oeste', 'oeste-noroeste', 'noroeste', 'norte-noroeste'][Math.round(b / 22.5) % 16];

function bahiaToday() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, min: +p.hour * 60 + +p.minute };
}
const bahiaDate = (min, dayOffset = 0) => { const t = bahiaToday(); return new Date(Date.UTC(t.y, t.m - 1, t.d + dayOffset, 3, 0) + min * 6e4); }; // Bahia = UTC-3 fixo
function nextSunrise(from = new Date()) {
  const today = Sun.times(bahiaDate(720), CONFIG.lat, CONFIG.lng);
  if (from < today.sunrise) return { when: today.sunrise, label: 'hoje' };
  return { when: Sun.times(bahiaDate(720, 1), CONFIG.lat, CONFIG.lng).sunrise, label: 'amanhã' };
}

/* ---------- LUZ DO DIA ---------- */
const KEYS = [
  { a: -12, b: .42, s: .7, ov: [24, 38, 80], ovo: .62, lights: 1, stars: 1, top: [6, 11, 28], hor: [22, 34, 64] },
  { a: -5, b: .58, s: .8, ov: [70, 58, 118], ovo: .45, lights: .9, stars: .35, top: [26, 36, 80], hor: [170, 104, 118] },
  { a: 1, b: .84, s: .95, ov: [255, 140, 80], ovo: .32, lights: .3, stars: 0, top: [62, 88, 148], hor: [246, 158, 98] },
  { a: 9, b: 1, s: 1.12, ov: [255, 170, 90], ovo: .2, lights: 0, stars: 0, top: [104, 156, 210], hor: [248, 214, 160] },
  { a: 22, b: 1.03, s: 1.06, ov: [255, 236, 210], ovo: .04, lights: 0, stars: 0, top: [86, 150, 214], hor: [206, 228, 240] },
];
function lightAt(altDeg) {
  let i = 0; while (i < KEYS.length - 2 && altDeg > KEYS[i + 1].a) i++;
  const A = KEYS[i], B = KEYS[i + 1], t = clamp((altDeg - A.a) / (B.a - A.a), 0, 1);
  const mix = k => Array.isArray(A[k]) ? A[k].map((v, j) => Math.round(lerp(v, B[k][j], t))) : lerp(A[k], B[k], t);
  return { b: mix('b'), s: mix('s'), ov: mix('ov'), ovo: mix('ovo'), lights: mix('lights'), stars: mix('stars'), top: mix('top'), hor: mix('hor') };
}
const rgb = a => `rgb(${a.join(',')})`;

const hero = $('#hero'), heroPhoto = $('#heroPhoto'), sunEl = $('#sun'), sky = $('#sky');
let simMinutes = null; // null = ao vivo
let heroGeom = { top: 0, imgW: 0, imgH: 0, horizon: 0, left: 0 };
const CAM_BEARING = 149, H_FOV = 115; // a foto do lote olha para o mar (~149°)

function layoutHero() {
  const H = hero.clientHeight, W = hero.clientWidth;
  const top = H * (W < 680 ? .3 : .24);
  const imgW = Math.max(W, (H - top) * 4 / 3), imgH = imgW * .75;
  heroPhoto.style.cssText = `top:${top}px;width:${imgW}px;height:${imgH}px`;
  heroGeom = { top, imgW, imgH, horizon: top + imgH * .058, left: (W - imgW) / 2 };
  $('#horizon').style.top = heroGeom.horizon + 'px';
  drawArc();
}
function applyLight(date) {
  const pos = Sun.position(date, CONFIG.lat, CONFIG.lng);
  const L = lightAt(pos.altitude);
  const r = document.documentElement.style;
  r.setProperty('--b', L.b.toFixed(3)); r.setProperty('--s', L.s.toFixed(3));
  r.setProperty('--ov', rgb(L.ov)); r.setProperty('--ovo', L.ovo.toFixed(3));
  r.setProperty('--ovm', pos.altitude < -1 ? 'multiply' : 'soft-light');
  r.setProperty('--lights', L.lights.toFixed(2)); r.setProperty('--starsO', L.stars.toFixed(2));
  // sol sobre o mar (só de manhã, quando está à frente da câmera)
  const g = heroGeom, rel = pos.bearing - CAM_BEARING;
  const inFront = Math.abs(rel) < 70 && pos.altitude > -4 && pos.altitude < 32;
  const x = g.left + g.imgW * (.5 + rel / H_FOV), y = g.horizon - pos.altitude * g.imgH / 60;
  sunEl.style.left = clamp(x, 40, hero.clientWidth - 40) + 'px';
  sunEl.style.top = y + 'px';
  sunEl.style.opacity = inFront ? clamp((pos.altitude + 4) / 4, 0, 1) : 0;
  const glowX = inFront ? (clamp(x, 0, hero.clientWidth) / hero.clientWidth * 100) : 50;
  const glowA = inFront ? clamp(1 - Math.abs(pos.altitude - 2) / 14, 0, .85) : clamp(.35 - Math.abs(pos.altitude) / 30, 0, .35);
  sky.style.background = `radial-gradient(60% 40% at ${glowX}% ${(g.horizon / hero.clientHeight * 100).toFixed(1)}%, rgba(255,190,110,${glowA.toFixed(2)}), transparent 70%), linear-gradient(180deg, ${rgb(L.top)} 0%, ${rgb(L.hor)} ${(g.horizon / hero.clientHeight * 100).toFixed(1)}%, ${rgb(L.hor)} 100%)`;
  return pos;
}

/* ---------- CURVA DO SOL ---------- */
const ARC = { W: 280, HZ: 62, K: 0.62 };
const arcY = alt => ARC.HZ - Math.sin(alt * Math.PI / 180) * 54;
const arcX = min => min / 1440 * ARC.W;
function drawArc() {
  let d = '';
  for (let m = 0; m <= 1440; m += 15) { const a = Sun.position(bahiaDate(m), CONFIG.lat, CONFIG.lng).altitude; d += (m ? ' L' : 'M') + arcX(m).toFixed(1) + ',' + arcY(a).toFixed(1); }
  $('#arcAbove').setAttribute('d', d); $('#arcBelow').setAttribute('d', d);
  const t = Sun.times(bahiaDate(720), CONFIG.lat, CONFIG.lng), mins = dt => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(dt).split(':'); return +p[0] * 60 + +p[1]; };
  const r = $('#tRise'), s = $('#tSet');
  r.setAttribute('x', arcX(mins(t.sunrise))); r.textContent = '↑ ' + fmtHM(t.sunrise);
  s.setAttribute('x', arcX(mins(t.sunset))); s.textContent = fmtHM(t.sunset) + ' ↓';
}
function placeArcSun(min, alt) {
  $('#arcSun').setAttribute('transform', `translate(${arcX(min).toFixed(1)},${Math.min(arcY(alt), 90).toFixed(1)})`);
  $('#solarArc').setAttribute('aria-valuenow', Math.round(min));
  $('#solarArc').setAttribute('aria-valuetext', String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(Math.round(min % 60)).padStart(2, '0'));
}
function initArc() {
  const el = $('#solarArc'); let dragging = false;
  const setFrom = e => { const r = el.getBoundingClientRect(); simMinutes = Math.round(clamp((e.clientX - r.left) / r.width, 0, .9999) * 1440 / 5) * 5; updateClock(); };
  el.addEventListener('pointerdown', e => { dragging = true; el.classList.add('drag'); el.setPointerCapture(e.pointerId); setFrom(e); });
  el.addEventListener('pointermove', e => { if (dragging) setFrom(e); });
  const endDrag = () => { dragging = false; el.classList.remove('drag'); }; el.addEventListener('pointerup', endDrag); el.addEventListener('pointercancel', endDrag);
  el.addEventListener('keydown', e => { const cur = simMinutes ?? bahiaToday().min; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); simMinutes = (cur + (e.key === 'ArrowRight' ? 15 : -15) + 1440) % 1440; updateClock(); } });
}
function updateClock() {
  const live = simMinutes === null;
  const date = live ? new Date() : bahiaDate(simMinutes);
  const pos = applyLight(date);
  if (window.JA3D) window.JA3D.setTime(date);
  $('#clockTime').textContent = fmtHM(date);
  $('#clockLabel').textContent = live ? 'Agora em Mucuri' : 'Simulando em Mucuri';
  $('#clockDot').classList.toggle('sim', !live);
  $('#clockReset').hidden = live;
  const t = Sun.times(bahiaDate(720), CONFIG.lat, CONFIG.lng);
  let msg;
  if (pos.altitude > 10) msg = `Sol a ${Math.round(pos.altitude)}° no céu. Hoje ele se põe às ${fmtHM(t.sunset)}.`;
  else if (pos.altitude > -1 && pos.bearing < 180) msg = `Amanhecendo. O sol nasceu às ${fmtHM(t.sunrise)}, sobre o mar.`;
  else if (pos.altitude > -1) msg = `Fim de tarde, a luz mais dourada do dia. Pôr do sol às ${fmtHM(t.sunset)}.`;
  else { const n = nextSunrise(date); msg = `As luzes das casas já acenderam. O sol nasce ${n.label} às ${fmtHM(n.when)}, bem na frente do residencial.`; }
  $('#clockSun').textContent = msg;
  const curMin = live ? bahiaToday().min : simMinutes;
  placeArcSun(curMin, pos.altitude);
  if (live) $('#scrub').value = curMin;
}
function initHero() {
  const L = $('#heroLights');
  [[6, 80], [12, 73], [19, 77], [27, 83], [16, 88], [33, 72], [3, 90], [24, 69], [68, 76], [75, 81], [82, 74], [89, 79], [94, 72], [79, 89], [91, 88], [86, 84], [97, 82], [62, 84]].forEach(([x, y], i) => {
    const s = document.createElement('i'); s.style.left = x + '%'; s.style.top = y + '%'; s.style.animationDelay = (i * .37) + 's'; L.appendChild(s);
  });
  initArc(); layoutHero(); updateClock();
  setInterval(() => { if (simMinutes === null) updateClock(); }, 30000);
  $('#scrub').addEventListener('input', e => { simMinutes = +e.target.value; updateClock(); });
  $('#clockReset').addEventListener('click', () => { simMinutes = null; updateClock(); });
  addEventListener('resize', () => { layoutHero(); updateClock(); });
}

window.JAX = { Sun, lightAt, CONFIG, currentDate: () => simMinutes === null ? new Date() : bahiaDate(simMinutes) };

/* ---------- SCROLL SUAVE ---------- */
let lenis = null;
if (window.Lenis && !reduced) {
  lenis = new Lenis({ lerp: .085, smoothWheel: true });
  const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const id = a.getAttribute('href'); if (id.length < 2) return; const el = document.querySelector(id); if (!el) return; e.preventDefault(); lenis.scrollTo(el, { offset: id === '#lotes' ? -70 : 0, duration: 1.6 }); });
}

/* ---------- NAV + VOO (rolo de filme horizontal) ---------- */
const nav = $('#nav'), voo = $('#voo'), film = $('#film'), panels = $$('.reel'), frames = panels.map(p => p.querySelector('.frame')), caps = $$('.cap'), bar = $('.voo-progress i');
const steps = $$('.voo-steps li'), hudAlt = $('#hudAlt'), hudHdg = $('#hudHdg'), hudTicks = $('#hudTicks');
$$('.reel .pin').forEach(el => el.style.setProperty('--k', el.dataset.k || 0));
let filmGeo = null, vel = 0, lastY = scrollY, lastT = performance.now(), skewRAF = 0, active = -1;
function measureFilm() {
  const cs = getComputedStyle(film), pad = parseFloat(cs.paddingLeft), gap = parseFloat(cs.columnGap || cs.gap) || 0, pw = panels[0].offsetWidth;
  filmGeo = { pad, gap, pw, total: film.scrollWidth - innerWidth };
}
function filmFrame(p) {
  const g = filmGeo, x = -p * g.total, skew = reduced ? 0 : clamp(vel * .012, -5, 5);
  film.style.transform = `translate3d(${x.toFixed(1)}px,0,0) skewX(${(-skew).toFixed(2)}deg)`;
  let best = 0, bestD = 1e9;
  panels.forEach((pn, i) => {
    const center = g.pad + i * (g.pw + g.gap) + g.pw / 2 + x, off = (center - innerWidth / 2) / innerWidth; // -1..1
    if (Math.abs(off) < bestD) { bestD = Math.abs(off); best = i; }
    if (!reduced && Math.abs(off) < 1.3) frames[i].style.transform = `translate3d(${(-off * 9).toFixed(2)}%,0,0) scale(${(1.04 + Math.abs(vel) * .00025).toFixed(3)})`;
  });
  if (bestD > .22) best = -1;
  if (best !== active) {
    active = best;
    panels.forEach((pn, i) => pn.classList.toggle('on', i === best));
    steps.forEach((s, i) => s.classList.toggle('on', i === best));
    if (best >= 0) placePins(panels[best]);
  }
}
function placePins(pn) { // decide o lado de cada etiqueta e esconde pontos fora da tela (uma vez por quadro ativo)
  const W = innerWidth, H = innerHeight, x = -(scrollY - voo.offsetTop) / (voo.offsetHeight - H) * filmGeo.total;
  pn.querySelectorAll('.pin').forEach(el => {
    const r = el.getBoundingClientRect(), left = r.left, top = r.top;
    const ok = top > 120 && top < H - 60 && left > 20 && left < W - 20;
    el.style.visibility = ok ? '' : 'hidden';
    el.classList.toggle('pin-l', left > W * .58);
    el.classList.add('on');
  });
  panels.forEach(o => { if (o !== pn) o.querySelectorAll('.pin').forEach(el => el.classList.remove('on')); });
}
function onScroll() {
  nav.classList.toggle('solid', scrollY > hero.offsetHeight - 80);
  const now = performance.now(), dt = Math.max(16, now - lastT);
  vel = lerp(vel, (scrollY - lastY) / dt * 16, .35); lastY = scrollY; lastT = now;
  const r = voo.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  if (!filmGeo) measureFilm();
  const p = clamp(-r.top / (voo.offsetHeight - innerHeight), 0, 1);
  filmFrame(p);
  const alt = Math.round(lerp(180, 18, p)), hdg = String(Math.round((340 + 55 * p) % 360)).padStart(3, '0');
  if (hudAlt.textContent != alt) hudAlt.textContent = alt;
  if (hudHdg.textContent != hdg) hudHdg.textContent = hdg;
  hudTicks.style.transform = `translateY(${(-((180 - alt) * 2.2) % 100 - 25).toFixed(1)}px)`;
  bar.style.width = (p * 100).toFixed(1) + '%';
  if (!skewRAF && Math.abs(vel) > .5) skewRAF = requestAnimationFrame(settle);
}
function settle() { // a inclinação do rolo volta ao normal quando o scroll para
  skewRAF = 0; vel *= .86;
  const r = voo.getBoundingClientRect();
  if (filmGeo && r.bottom > 0 && r.top < innerHeight) filmFrame(clamp(-r.top / (voo.offsetHeight - innerHeight), 0, 1));
  if (Math.abs(vel) > .3) skewRAF = requestAnimationFrame(settle); else vel = 0;
}
addEventListener('resize', () => { filmGeo = null; active = -1; onScroll(); });

/* ---------- CONTADORES ---------- */
function initCounters() {
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return; io.unobserve(en.target);
    const el = en.target, to = +el.dataset.count, t0 = performance.now(), dur = 1400;
    if (reduced) return;
    const step = now => { const k = clamp((now - t0) / dur, 0, 1), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = ni.format(v); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), { threshold: .6 });
  $$('[data-count]').forEach(el => io.observe(el));
}

/* ---------- STATUS (painel) ---------- */
const SKEY = 'ja_status_v1';
const loadStatus = () => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch { return {}; } };
const saveStatus = s => { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch {} };
let STATUS = loadStatus();
const st = id => (STATUS[id] === 'res' || STATUS[id] === 'sold') ? STATUS[id] : 'av'; // só aceita valores conhecidos
const ST_LABEL = { av: 'Disponível', res: 'Reservado', sold: 'Vendido' };

/* ---------- WHATSAPP ---------- */
const wa = text => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
const lotMsg = L => `Olá! Tenho interesse no lote ${L.id} (Quadra ${L.q}, Lote ${L.l}, ${nf.format(L.a)} m²) do Residencial Jardim Atlântico. Pode me passar o valor e as condições?`;
function initWa() {
  $$('.js-wa').forEach(a => a.href = wa('Olá! Vi o site do Residencial Jardim Atlântico e quero saber mais sobre os lotes disponíveis.'));
}

/* ---------- MAPA ---------- */
const D = window.JA, LOTS = D.lots;
LOTS.forEach(L => { L.pts = L.p.split(' ').map(s => s.split(',').map(Number)); L.key = L.id; });
const svg = $('#map'), rotG = $('#rot'), lotsLayer = $('#lotsLayer'), rayLayer = $('#rayLayer'), wrap = $('#mapWrap');
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs = {}, parent) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); if (parent) parent.appendChild(el); return el; };
let ROT = 0, CX = 0, CY = 0, FIT = null, VIEW = null, selected = null;
const filters = { pos: 'all', size: 'all' };
const elById = {};
const labelLayer = mk('g', { id: 'labels' }, svg);

(function centre() { let sx = 0, sy = 0; LOTS.forEach(L => { sx += L.c[0]; sy += L.c[1]; }); CX = sx / LOTS.length; CY = sy / LOTS.length; })();
const R = (x, y) => { const a = ROT * Math.PI / 180, dx = x - CX, dy = y - CY; return [CX + dx * Math.cos(a) - dy * Math.sin(a), CY + dx * Math.sin(a) + dy * Math.cos(a)]; };

function buildMap() {
  const [cx0, cy0, cw, ch] = D.clip;
  const img = $('#planImg'); img.setAttribute('x', cx0); img.setAttribute('y', cy0); img.setAttribute('width', cw); img.setAttribute('height', ch);
  // mar, areia e ondas no lado leste da orla
  const sea = $('#seaLayer'), [S0, S1] = D.coast, n = D.nrm;
  const len = Math.hypot(S1[0] - S0[0], S1[1] - S0[1]), cv = [(S1[0] - S0[0]) / len, (S1[1] - S0[1]) / len];
  const P = (base, along, off) => [base[0] + cv[0] * along + n[0] * off, base[1] + cv[1] * along + n[1] * off];
  const quad = (o1, o2) => [P(S0, -500, o1), P(S1, 500, o1), P(S1, 500, o2), P(S0, -500, o2)].map(p => p.join(',')).join(' ');
  mk('polygon', { points: quad(0, 600), fill: '#CFE0DA' }, sea);
  mk('polygon', { points: quad(1.5, 22), fill: '#EBDDBE' }, sea);
  mk('polygon', { points: quad(20, 26), fill: '#E3EDE6', opacity: .8 }, sea);
  for (let k = 0; k < 9; k++) {
    const off = 34 + k * 13 + (k % 2) * 3, a = P(S0, -400, off), b = P(S1, 400, off);
    let d = `M${a[0]},${a[1]}`; const N = 40;
    for (let i = 1; i <= N; i++) { const t = i / N, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), w = Math.sin(t * 60 + k) * 1.6; d += ` L${x + n[0] * w},${y + n[1] * w}`; }
    mk('path', { d, class: 'wave', style: `animation:none` }, sea);
  }
  const mid = P([(S0[0] + S1[0]) / 2, (S0[1] + S1[1]) / 2], 0, 75);
  const t = mk('text', { x: mid[0], y: mid[1], class: 'sea-text', transform: `rotate(${D.ang} ${mid[0]} ${mid[1]})` }, sea); t.textContent = 'OCEANO ATLÂNTICO';
  // lotes
  LOTS.forEach(L => {
    const pg = mk('polygon', { points: L.p, class: 'lot', tabindex: 0, role: 'button', 'aria-label': `Quadra ${L.q}, lote ${L.l}, ${nf.format(L.a)} metros quadrados` }, lotsLayer);
    pg.dataset.id = L.id; elById[L.id] = pg; L.el = pg;
    const tx = mk('text', { class: 'lot-label' }, labelLayer); tx.textContent = L.id; L.lab = tx;
  });
  // bússola
  const comp = document.createElement('div'); comp.className = 'compass-ui'; comp.setAttribute('aria-hidden', 'true');
  comp.innerHTML = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="rgba(251,247,240,.92)" stroke="rgba(36,34,31,.15)"/><path d="M20 6l5 14h-10z" fill="#8A6A28"/><path d="M20 34l5-14h-10z" fill="#c9bfae"/><text x="20" y="5.2" text-anchor="middle" font-size="5" font-weight="800" fill="#24221F">N</text></svg>';
  comp.style.cssText = 'position:absolute;left:.8rem;top:.8rem;width:44px;height:44px;transition:transform .6s';
  wrap.appendChild(comp);
  orient();
}
function orient() {
  const landscape = wrap.clientWidth >= wrap.clientHeight * .9;
  ROT = landscape ? -D.ang : 90 - D.ang;
  rotG.setAttribute('transform', `rotate(${ROT} ${CX} ${CY})`);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  LOTS.forEach(L => L.pts.forEach(([x, y]) => { const [a, b] = R(x, y); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }));
  // inclui uma faixa do mar
  const pad = 22, seaPad = 34;
  if (landscape) { y0 -= seaPad; } else { x1 += seaPad; }
  FIT = fitAspect({ x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad });
  LOTS.forEach(L => { const [a, b] = R(L.c[0], L.c[1]); L.lab.setAttribute('x', a); L.lab.setAttribute('y', b); });
  const comp = $('.compass-ui'); if (comp) comp.style.transform = `rotate(${180 + ROT + 90}deg)`;
  setView(FIT);
  if (selected) drawRay(selected);
}
function fitAspect(v) {
  const ar = wrap.clientWidth / wrap.clientHeight;
  if (v.w / v.h > ar) { const h = v.w / ar; return { x: v.x, y: v.y - (h - v.h) / 2, w: v.w, h }; }
  const w = v.h * ar; return { x: v.x - (w - v.w) / 2, y: v.y, w, h: v.h };
}
function setView(v) {
  VIEW = { ...v };
  svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  wrap.classList.toggle('zoomed', FIT.w / v.w > 2.2);
  labelLayer.setAttribute('font-size', (v.w * 11 / Math.max(wrap.clientWidth, 1)).toFixed(3));
}
function animateView(to, dur = 650) {
  if (reduced) return setView(to);
  const from = { ...VIEW }, t0 = performance.now();
  const step = now => { const k = clamp((now - t0) / dur, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    setView({ x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), w: lerp(from.w, to.w, e), h: lerp(from.h, to.h, e) });
    if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function zoomAt(f, sx, sy) { // sx,sy em 0..1 da área
  const minW = FIT.w / 9, maxW = FIT.w;
  const w = clamp(VIEW.w / f, minW, maxW), h = w * VIEW.h / VIEW.w;
  const px = VIEW.x + VIEW.w * sx, py = VIEW.y + VIEW.h * sy;
  setView(clampView({ x: px - w * sx, y: py - h * sy, w, h }));
}
function clampView(v) {
  const mx = FIT.w * .25, my = FIT.h * .25;
  v.x = clamp(v.x, FIT.x - mx, FIT.x + FIT.w - v.w + mx); v.y = clamp(v.y, FIT.y - my, FIT.y + FIT.h - v.h + my); return v;
}
function initPanZoom() {
  const pts = new Map(); let moved = 0, last = null, pinch = null;
  wrap.addEventListener('pointerdown', e => { if (e.target.closest('.map-tools')) return; wrap.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; last = [e.clientX, e.clientY]; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  wrap.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    const r = wrap.getBoundingClientRect();
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt(d / pinch, ((a[0] + b[0]) / 2 - r.left) / r.width, ((a[1] + b[1]) / 2 - r.top) / r.height); pinch = d; moved += 10; return; }
    const dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) { wrap.classList.add('drag'); setView(clampView({ ...VIEW, x: VIEW.x - dx * VIEW.w / r.width, y: VIEW.y - dy * VIEW.h / r.height })); }
  });
  const up = e => {
    const wasClick = moved <= 4 && pts.size === 1;
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null; wrap.classList.remove('drag');
    if (wasClick && e.type === 'pointerup') { const hit = document.elementFromPoint(e.clientX, e.clientY); if (hit && hit.classList.contains('lot')) select(hit.dataset.id, false); }
  };
  wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
  wrap.addEventListener('wheel', e => { e.preventDefault(); const r = wrap.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, { passive: false });
  $('#zIn').onclick = () => zoomAt(1.5, .5, .5); $('#zOut').onclick = () => zoomAt(1 / 1.5, .5, .5); $('#zFit').onclick = () => animateView(FIT);
  // teclado e hover
  lotsLayer.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.id) { e.preventDefault(); select(e.target.dataset.id, true); } });
  const tip = $('#tip');
  lotsLayer.addEventListener('pointerover', e => { const id = e.target.dataset && e.target.dataset.id; if (!id || e.pointerType === 'touch') return; const L = byId[id]; tip.textContent = `${L.id} · ${nf.format(L.a)} m² · ${ST_LABEL[st(id)]}`; tip.classList.add('on'); });
  lotsLayer.addEventListener('pointermove', e => { const r = wrap.getBoundingClientRect(); tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; });
  lotsLayer.addEventListener('pointerout', () => tip.classList.remove('on'));
  addEventListener('resize', () => { clearTimeout(initPanZoom.t); initPanZoom.t = setTimeout(orient, 150); });
}
const byId = Object.fromEntries(LOTS.map(L => [L.id, L]));

function matches(L) {
  if (filters.pos !== 'all') { if (filters.pos === 'A consultar' ? L.q !== 'U' : L.pos !== filters.pos) return false; }
  if (filters.size !== 'all') { const [a, b] = filters.size.split('-').map(Number); if (L.a < a || L.a >= b) return false; }
  return true;
}
function paint() {
  let nShown = 0, nAv = 0;
  LOTS.forEach(L => {
    const s = st(L.id), m = matches(L);
    L.el.setAttribute('class', `lot${s !== 'av' ? ' ' + s : ''}${m ? '' : ' dim'}${selected === L.id ? ' sel' : ''}`);
    if (m) { nShown++; if (s === 'av') nAv++; }
  });
  $('#count').textContent = `${nShown} ${nShown === 1 ? 'lote' : 'lotes'} no filtro · ${nAv} disponíveis`;
  renderList();
}
const POS_SHORT = { 'Esquina': 'Esquina', 'Meio da quadra': 'Meio', 'Cul-de-sac': 'Cul-de-sac', 'A consultar': 'Frente mar' };
function lotRow(L, withQ) {
  const s = st(L.id), b = document.createElement('button');
  b.className = 'lrow' + (s !== 'av' ? ' is-' + s : '') + (selected === L.id ? ' is-sel' : '');
  b.type = 'button';
  b.setAttribute('aria-label', `Quadra ${L.q}, lote ${L.l}, ${nf.format(L.a)} metros quadrados, ${ST_LABEL[s]}`);
  const pos = L.q === 'U' ? 'Frente mar' : POS_SHORT[L.pos] || L.pos;
  b.innerHTML = '<span class="l-n"></span><span class="l-a"></span><span class="l-p"></span><span class="l-d"></span><i class="l-s"></i>';
  b.children[0].textContent = withQ ? L.id : String(L.l).padStart(2, '0');
  b.children[1].innerHTML = ''; b.children[1].append(nf.format(L.a), Object.assign(document.createElement('small'), { textContent: ' m²' }));
  b.children[2].textContent = pos; b.children[2].dataset.p = pos;
  b.children[3].textContent = `${L.dist} m`;
  b.children[4].title = ST_LABEL[s];
  b.onclick = () => { select(L.id, true); if (innerWidth > 680) $('#mapWrap').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); };
  return b;
}
function renderList() {
  const sort = $('#sort').value, list = LOTS.filter(matches).slice();
  const cmp = { q: (a, b) => a.q.localeCompare(b.q) || a.l - b.l, dist: (a, b) => a.dist - b.dist || b.a - a.a, 'area-desc': (a, b) => b.a - a.a, 'area-asc': (a, b) => a.a - b.a }[sort];
  list.sort(cmp);
  const box = $('#lotList'); box.textContent = ''; box.className = 'lot-list ' + (sort === 'q' ? 'by-q' : 'flat');
  $('#listCount').textContent = list.length ? `${list.length} ${list.length === 1 ? 'lote' : 'lotes'}` : '';
  if (!list.length) { const p = document.createElement('p'); p.className = 'l-empty'; p.textContent = 'Nenhum lote com esses filtros. Tente outro tamanho ou posição.'; box.appendChild(p); return; }
  const head = () => { const h = document.createElement('div'); h.className = 'lhead'; h.innerHTML = '<span>Lote</span><span>Área</span><span>Posição</span><span>Orla</span><span></span>'; return h; };
  if (sort === 'q') {
    const groups = {}; list.forEach(L => (groups[L.q] = groups[L.q] || []).push(L));
    Object.keys(groups).forEach(q => {
      const g = groups[q], card = document.createElement('section'); card.className = 'qcard' + (q === 'U' ? ' is-sea' : '');
      const min = Math.min(...g.map(L => L.a)), max = Math.max(...g.map(L => L.a)), av = g.filter(L => st(L.id) === 'av').length;
      card.innerHTML = '<header><b></b><div><span></span><small></small></div></header>';
      card.querySelector('b').textContent = q;
      card.querySelector('header span').textContent = q === 'U' ? 'Quadra U · frente mar' : `Quadra ${q}`;
      card.querySelector('header small').textContent = `${g.length} ${g.length === 1 ? 'lote' : 'lotes'} · ${min === max ? nf.format(min) : ni.format(Math.round(min)) + '–' + ni.format(Math.round(max))} m²${av < g.length ? ` · ${av} disponíveis` : ''}`;
      card.appendChild(head());
      g.forEach(L => card.appendChild(lotRow(L, false)));
      box.appendChild(card);
    });
  } else {
    const card = document.createElement('section'); card.className = 'qcard wide';
    card.appendChild(head()); list.forEach(L => card.appendChild(lotRow(L, true))); box.appendChild(card);
  }
}
function drawRay(id) {
  rayLayer.textContent = '';
  const L = byId[id], sr = nextSunrise(), pos = Sun.position(sr.when, CONFIG.lat, CONFIG.lng), b = pos.bearing * Math.PI / 180;
  const v = [-Math.cos(b), -Math.sin(b)], toSea = Math.max(.25, v[0] * D.nrm[0] + v[1] * D.nrm[1]);
  const len = (L.dist / D.mpp + 48) / toSea, [x, y] = L.c, ex = x + v[0] * len, ey = y + v[1] * len;
  const g = mk('g', { class: 'ray' }, rayLayer);
  mk('line', { x1: x, y1: y, x2: ex, y2: ey, class: 'ray-line' }, g);
  mk('circle', { cx: ex, cy: ey, r: 22, fill: 'url(#sunGlow)' }, g);
  mk('circle', { cx: ex, cy: ey, r: 5.5, fill: '#FFC861' }, g);
  return { sr, bearing: pos.bearing };
}
function select(id, fly) {
  const L = byId[id]; if (!L) return;
  selected = id; paint();
  L.el.classList.add('pulse'); setTimeout(() => L.el.classList.remove('pulse'), 1700);
  const { sr, bearing } = drawRay(id);
  $('#dQuadra').textContent = `Quadra ${L.q}`;
  $('#dTitle').textContent = `Lote ${L.l}`;
  const s = st(id), sEl = $('#dStatus'); sEl.textContent = ST_LABEL[s]; sEl.className = 'status' + (s !== 'av' ? ' ' + s : '');
  $('#dArea').textContent = `${nf.format(L.a)} m²`;
  $('#dPos').textContent = L.q === 'U' ? (L.pos === 'A consultar' ? 'Frente mar' : `Frente mar · ${L.pos}`) : L.pos;
  $('#dDist').textContent = `≈ ${L.dist} m`;
  $('#dSun').textContent = `Daqui, o sol nasce ${sr.label} às ${fmtHM(sr.when)}, na direção ${compassFine(bearing)}, sobre o mar. O raio dourado no mapa mostra o caminho da luz.`;
  const a = $('.js-wa-lot'); a.href = wa(lotMsg(L));
  a.textContent = s === 'sold' ? 'Avise-me de lotes parecidos' : 'Quero saber o valor';
  if (s === 'sold') a.href = wa(`Olá! Vi que o lote ${L.id} do Residencial Jardim Atlântico já foi vendido. Tem algum parecido disponível?`);
  $('#drawerEmpty').hidden = true; $('#drawerBody').hidden = false;
  $('#drawer').classList.add('open');
  if (fly) {
    const [cx, cy] = R(L.c[0], L.c[1]), w = Math.min(VIEW.w, FIT.w / 3.2), h = w * FIT.h / FIT.w;
    const ky = innerWidth <= 680 ? .22 : .5; // no celular o lote fica acima da ficha
    animateView(clampView({ x: cx - w / 2, y: cy - h * ky, w, h }));
  }
}
function initMapUI() {
  const chipGroup = (sel, key) => $(sel).addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; $$('.chip', $(sel)).forEach(c => c.classList.toggle('on', c === b)); filters[key] = b.dataset.v; paint(); });
  chipGroup('#fPos', 'pos'); chipGroup('#fSize', 'size');
  $('#sort').addEventListener('change', renderList);
  $('#drawerClose').onclick = () => { $('#drawer').classList.remove('open'); selected = null; rayLayer.textContent = ''; paint(); $('#drawerEmpty').hidden = false; $('#drawerBody').hidden = true; };
  $('#dVisit').onclick = () => { if (!selected) return; $('#visitLot').value = selected; $('#visitHint').textContent = `Lote ${selected} selecionado para a visita.`; $('#drawer').classList.remove('open'); $('#visita').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); };
}

/* ---------- VISITA ---------- */
function initVisit() {
  const sel = $('#visitLot');
  LOTS.forEach(L => { const o = document.createElement('option'); o.value = L.id; o.textContent = `${L.id} · ${nf.format(L.a)} m²`; sel.appendChild(o); });
  const t = bahiaToday(), iso = `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
  $('#visitDate').min = iso;
  $('#visitForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(e.target), nome = (f.get('nome') || '').trim(), tel = (f.get('tel') || '').trim(), dia = f.get('dia'), err = $('#formErr');
    const digits = tel.replace(/\D/g, '');
    if (nome.length < 2) return err.textContent = 'Coloque seu nome.';
    if (digits.length < 10 || digits.length > 13) return err.textContent = 'Confira o número de WhatsApp com DDD.';
    if (!dia || dia < iso) return err.textContent = 'Escolha um dia a partir de hoje.';
    err.textContent = '';
    const [y, m, d] = dia.split('-'), lote = f.get('lote');
    const txt = `Olá! Quero agendar uma visita ao Residencial Jardim Atlântico.\nNome: ${nome}\nWhatsApp: ${tel}\nLote de interesse: ${lote ? lote + ' (' + nf.format(byId[lote].a) + ' m²)' : 'ainda não sei, quero ver alguns'}\nDia: ${d}/${m}/${y}, período da ${String(f.get('periodo')).toLowerCase()}.`;
    const a = document.createElement('a'); a.href = wa(txt); a.target = '_blank'; a.rel = 'noopener noreferrer'; document.body.appendChild(a); a.click(); a.remove();
  });
}

/* ---------- PAINEL DO CORRETOR ---------- */
function initPanel() {
  const panel = $('#panel');
  const open = () => { panel.hidden = false; if (sessionStorage.getItem('ja_ok') === '1') showBody(); else $('#pin').focus(); };
  const close = () => { panel.hidden = true; };
  $('#openPanel').onclick = open; $('#panelClose').onclick = close;
  panel.addEventListener('click', e => { if (e.target === panel) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close(); });
  if (location.hash === '#corretor') open();
  $('#pinForm').addEventListener('submit', e => { e.preventDefault(); if ($('#pin').value === CONFIG.pin) { sessionStorage.setItem('ja_ok', '1'); showBody(); } else { $('#pin').value = ''; $('#pin').placeholder = 'Código incorreto'; } });
  $('#panelSearch').addEventListener('input', renderPanel);
  $('#panelReset').onclick = () => { STATUS = {}; saveStatus(STATUS); renderPanel(); paint(); if (selected) select(selected, false); };
  function showBody() { $('#pinForm').hidden = true; $('#panelBody').hidden = false; renderPanel(); }
}
function renderPanel() {
  const q = ($('#panelSearch').value || '').trim().toUpperCase().replace(/\s/g, '');
  const box = $('#panelList'); box.textContent = '';
  const c = { av: 0, res: 0, sold: 0 }; LOTS.forEach(L => c[st(L.id)]++);
  $('#panelSum').textContent = `${c.av} disponíveis · ${c.res} reservados · ${c.sold} vendidos`;
  LOTS.filter(L => !q || L.id.replace('-', '').startsWith(q.replace('-', '')) || L.id.startsWith(q)).forEach(L => {
    const row = document.createElement('div'); row.className = 'prow';
    row.innerHTML = '<div><b></b><small></small></div><div class="seg"><button data-s="av">Livre</button><button data-s="res">Reserva</button><button data-s="sold">Vendido</button></div>';
    row.querySelector('b').textContent = L.id; row.querySelector('small').textContent = `${nf.format(L.a)} m²`;
    row.querySelectorAll('.seg button').forEach(b => { b.classList.toggle('on', b.dataset.s === st(L.id)); b.onclick = () => {
      if (b.dataset.s === 'av') delete STATUS[L.id]; else STATUS[L.id] = b.dataset.s;
      saveStatus(STATUS); renderPanel(); paint(); if (selected === L.id) select(L.id, false);
    }; });
    box.appendChild(row);
  });
}
addEventListener('storage', e => { if (e.key === SKEY) { STATUS = loadStatus(); paint(); } });

/* ---------- INIT ---------- */
initHero(); initWa(); initCounters();
buildMap(); initPanZoom(); initMapUI(); paint(); initVisit(); initPanel();
caps.forEach(c => { const h = c.querySelector('h2'); const words = h.textContent.split(' ');
  h.setAttribute('aria-label', h.textContent); h.textContent = '';
  words.forEach((w, i) => { const o = document.createElement('span'); o.className = 'w'; o.setAttribute('aria-hidden', 'true'); const s = document.createElement('span'); s.textContent = w; s.style.transitionDelay = (i * .07) + 's'; o.appendChild(s); h.appendChild(o); if (i < words.length - 1) h.appendChild(document.createTextNode(' ')); }); });
for (let i = 0; i < 40; i++) hudTicks.appendChild(document.createElement('i'));
addEventListener('scroll', onScroll, { passive: true }); onScroll();
})();
