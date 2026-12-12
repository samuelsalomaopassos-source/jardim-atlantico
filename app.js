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
  function moon(date, lat, lng) { // posição e fase da lua (mesmo algoritmo)
    const lw = rad * -lng, phi = rad * lat, d = days(date);
    const Lm = rad * (218.316 + 13.176396 * d), Mm = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
    const l = Lm + rad * 6.289 * Math.sin(Mm), b = rad * 5.128 * Math.sin(F), dist = 385001 - 20905 * Math.cos(Mm);
    const mra = ra(l, b), mde = dec(l, b), H = sid(d, lw) - mra;
    const sl = L(M(d)), sra = ra(sl, 0), sde = dec(sl, 0);
    const ph = Math.acos(Math.sin(sde) * Math.sin(mde) + Math.cos(sde) * Math.cos(mde) * Math.cos(sra - mra));
    const inc = Math.atan2(149598000 * Math.sin(ph), dist - 149598000 * Math.cos(ph));
    return { altitude: alt(H, phi, mde) / rad, bearing: (az(H, phi, mde) / rad + 180 + 360) % 360, fraction: (1 + Math.cos(inc)) / 2 };
  }
  return { position, times, moon };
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
const HERO_LIGHTS = [[6, 80], [12, 73], [19, 77], [27, 83], [16, 88], [33, 72], [3, 90], [24, 69], [68, 76], [75, 81], [82, 74], [89, 79], [94, 72], [79, 89], [91, 88], [86, 84], [97, 82], [62, 84]]; // janelas das casas da foto

function layoutHero() {
  const H = hero.clientHeight, W = hero.clientWidth;
  const top = H * (W < 680 ? .3 : .24);
  const imgW = Math.max(W, (H - top) * 4 / 3), imgH = imgW * .75;
  heroPhoto.style.cssText = `top:${top}px;width:${imgW}px;height:${imgH}px`;
  heroGeom = { top, imgW, imgH, horizon: top + imgH * .058, left: (W - imgW) / 2 };
  $('#horizon').style.top = heroGeom.horizon + 'px';
  drawArc();
}
const greyMix = (c, k) => { const l = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map(v => Math.round(lerp(v, l * 1.02 + 6, k))); };
function applyLight(date) {
  const pos = Sun.position(date, CONFIG.lat, CONFIG.lng);
  const L = lightAt(pos.altitude), over = WX.over;
  const r = document.documentElement.style;
  r.setProperty('--b', (L.b * (1 - .18 * over - .05 * WX.rain)).toFixed(3)); r.setProperty('--s', (L.s * (1 - .3 * over)).toFixed(3));
  r.setProperty('--ov', rgb(L.ov)); r.setProperty('--ovo', (L.ovo * (1 - .4 * over)).toFixed(3));
  r.setProperty('--ovm', pos.altitude < -1 ? 'multiply' : 'soft-light');
  r.setProperty('--lights', L.lights.toFixed(2)); r.setProperty('--starsO', (L.stars * (1 - .9 * WX.cover)).toFixed(2));
  // "O lugar": a noite fica azul de fim de tarde, sem apagar as fotos (as janelas acendem por cima)
  r.setProperty('--vb', (lerp(L.b, 1, .55) * (1 - .15 * over - .05 * WX.rain)).toFixed(3)); r.setProperty('--vs', (lerp(L.s, 1, .1) * (1 - .3 * over)).toFixed(3));
  r.setProperty('--vov', rgb(L.ov.map((v, j) => Math.round(lerp(v, [100, 130, 200][j], L.lights * .85))))); r.setProperty('--vovo', (lerp(L.ovo * .8, .66, L.lights) * (1 - .3 * over)).toFixed(3));
  r.setProperty('--vlift', (L.lights * .3).toFixed(3));
  // sol sobre o mar (só de manhã, quando está à frente da câmera)
  const g = heroGeom, rel = pos.bearing - CAM_BEARING;
  const inFront = Math.abs(rel) < 70 && pos.altitude > -4 && pos.altitude < 32;
  const x = g.left + g.imgW * (.5 + rel / H_FOV), y = g.horizon - pos.altitude * g.imgH / 60;
  sunEl.style.left = clamp(x, 40, hero.clientWidth - 40) + 'px';
  sunEl.style.top = y + 'px';
  sunEl.style.opacity = inFront ? clamp((pos.altitude + 4) / 4, 0, 1) * (1 - .88 * over) : 0;
  const glowX = inFront ? (clamp(x, 0, hero.clientWidth) / hero.clientWidth * 100) : 50;
  const glowA = (inFront ? clamp(1 - Math.abs(pos.altitude - 2) / 14, 0, .85) : clamp(.35 - Math.abs(pos.altitude) / 30, 0, .35)) * (1 - .85 * over);
  const top = greyMix(L.top, over * .72), hor = greyMix(L.hor, over * .78);
  sky.style.background = `radial-gradient(60% 40% at ${glowX}% ${(g.horizon / hero.clientHeight * 100).toFixed(1)}%, rgba(255,190,110,${glowA.toFixed(2)}), transparent 70%), linear-gradient(180deg, ${rgb(top)} 0%, ${rgb(hor)} ${(g.horizon / hero.clientHeight * 100).toFixed(1)}%, ${rgb(hor)} 100%)`;
  heroWxLight(pos.altitude);
  vooSky(date, pos, over);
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
  if (WX.ok) renderWxLine();
  if (window.JA3D) window.JA3D.setTime(date);
  $('#clockTime').textContent = fmtHM(date);
  $('#clockLabel').textContent = live ? 'Agora em Mucuri' : 'Simulando em Mucuri';
  $('#clockDot').classList.toggle('sim', !live);
  $('#clockReset').hidden = live;
  const t = Sun.times(bahiaDate(720), CONFIG.lat, CONFIG.lng);
  let msg;
  const hidden = live && WX.ok && WX.over > .6; // tempo de agora: sol escondido, chuva
  if (pos.altitude > 10) msg = `Sol a ${Math.round(pos.altitude)}° no céu${hidden ? ', atrás das nuvens' : ''}. Hoje ele se põe às ${fmtHM(t.sunset)}.`;
  else if (pos.altitude > -1 && pos.bearing < 180) msg = `Amanhecendo. O sol nasceu às ${fmtHM(t.sunrise)}, sobre o mar${hidden ? ', por trás das nuvens' : ''}.`;
  else if (pos.altitude > -1) msg = hidden ? `Fim de tarde nublado. Pôr do sol às ${fmtHM(t.sunset)}.` : `Fim de tarde, a luz mais dourada do dia. Pôr do sol às ${fmtHM(t.sunset)}.`;
  else { const n = nextSunrise(date); msg = `As luzes das casas já acenderam. O sol nasce ${n.label} às ${fmtHM(n.when)}, bem na frente do residencial.`; }
  if (live && WX.rain > 0) msg = (WX.kind === 'garoa' ? 'Garoando em Mucuri agora. ' : WX.storm ? 'Trovoada em Mucuri agora. ' : 'Chovendo em Mucuri agora. ') + msg;
  $('#clockSun').textContent = msg;
  const curMin = live ? bahiaToday().min : simMinutes;
  placeArcSun(curMin, pos.altitude);
  if (live) $('#scrub').value = curMin;
}
function initHero() {
  const L = $('#heroLights');
  HERO_LIGHTS.forEach(([x, y], i) => {
    const s = document.createElement('i'); s.style.left = x + '%'; s.style.top = y + '%'; s.style.animationDelay = (i * .37) + 's'; L.appendChild(s);
  });
  initArc(); layoutHero(); updateClock();
  setInterval(() => { if (simMinutes === null) updateClock(); }, 30000);
  $('#scrub').addEventListener('input', e => { simMinutes = +e.target.value; updateClock(); });
  $('#clockReset').addEventListener('click', () => { simMinutes = null; updateClock(); });
  let rz = 0, lastW = innerWidth;
  addEventListener('resize', () => { layoutHero(); updateClock(); clearTimeout(rz); rz = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40) { lastW = innerWidth; buildHeroClouds(); } setupRain(); }, 250); });
}

/* ---------- TEMPO DE VERDADE: céu, nuvens, chuva e vento de Mucuri agora ----------
   Dados abertos da Open-Meteo (sem chave). Sem rede, o site segue só com a luz do sol.
   ?tempo=chuva (ou limpo, nuvens, nublado, garoa, trovoada, neblina) simula outro tempo para apresentar. */
const WX_URL = `https://api.open-meteo.com/v1/forecast?latitude=${CONFIG.lat}&longitude=${CONFIG.lng}&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&timezone=America%2FBahia`;
const WX_KEY = 'ja_wx_v1', WX_TTL = 20 * 6e4;
const WX_DEMO = { limpo: [0, 6], nuvens: [2, 48], nublado: [3, 97], garoa: [53, 94], chuva: [63, 100], trovoada: [95, 100], neblina: [45, 100] };
let WX = { kind: 'limpo', label: '', cover: 0, over: 0, rain: 0, fog: 0, storm: 0, temp: null, wind: 8, dir: 90, live: false, ok: false };
function wxFrom(c, live) {
  const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? null : +v;
  const code = Math.round(num(c.weather_code) ?? 0), cc = clamp((num(c.cloud_cover) ?? 0) / 100, 0, 1);
  let kind = 'limpo', label = 'céu limpo', rain = 0, fog = 0, storm = 0;
  if (code === 1) label = 'poucas nuvens';
  else if (code === 2) { kind = 'nuvens'; label = 'parcialmente nublado'; }
  else if (code === 3) { kind = 'nublado'; label = 'nublado'; }
  else if (code === 45 || code === 48) { kind = 'neblina'; label = 'neblina'; fog = 1; }
  else if (code >= 51 && code <= 57) { kind = 'garoa'; label = 'garoa'; rain = .35; }
  else if (code >= 61 && code <= 86) { const k = code % 10; kind = 'chuva'; rain = (code === 82 || k === 5 || k === 7) ? 1 : (k === 3 || code === 81) ? .78 : .55; label = rain === 1 ? 'chuva forte' : rain > .7 ? 'chuva' : 'chuva fraca'; }
  else if (code >= 95) { kind = 'trovoada'; label = 'trovoada'; rain = .9; storm = 1; }
  const cover = kind === 'limpo' ? Math.min(cc, code === 1 ? .3 : .16) : Math.max(cc, kind === 'nuvens' ? .32 : .8);
  const over = kind === 'limpo' ? 0 : kind === 'nuvens' ? clamp((cover - .5) * 1.1, 0, .3) : clamp(.55 + cover * .45, 0, 1);
  return { kind, label, cover, over, rain, fog: Math.max(fog, rain * .45), storm, temp: num(c.temperature_2m),
    wind: clamp(num(c.wind_speed_10m) ?? 8, 0, 150), dir: (((num(c.wind_direction_10m) ?? 90) % 360) + 360) % 360, live, ok: true };
}
async function loadWeather() {
  const q = new URLSearchParams(location.search).get('tempo'), demo = q && Object.prototype.hasOwnProperty.call(WX_DEMO, q) ? WX_DEMO[q] : null;
  if (demo) return setWeather(wxFrom({ weather_code: demo[0], cloud_cover: demo[1], wind_speed_10m: 16, wind_direction_10m: 70 }, false));
  try { const c = JSON.parse(localStorage.getItem(WX_KEY) || 'null'); if (c && c.cur && Date.now() - c.t < WX_TTL) return setWeather(wxFrom(c.cur, true)); } catch {}
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 7000);
  try {
    const res = await fetch(WX_URL, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return;
    const j = await res.json(), c = j && j.current;
    if (!c || !Number.isFinite(+c.weather_code)) return;
    const cur = { weather_code: +c.weather_code, cloud_cover: +c.cloud_cover, temperature_2m: +c.temperature_2m, wind_speed_10m: +c.wind_speed_10m, wind_direction_10m: +c.wind_direction_10m };
    try { localStorage.setItem(WX_KEY, JSON.stringify({ t: Date.now(), cur })); } catch {}
    setWeather(wxFrom(cur, true));
  } catch { /* sem rede ou API fora do ar: fica só a luz do sol */ } finally { clearTimeout(to); }
}
function setWeather(m) {
  const same = WX.ok && WX.kind === m.kind && Math.abs(WX.cover - m.cover) < .06 && Math.abs(WX.wind - m.wind) < 5;
  WX = m; window.JAX.weather = m; hero.dataset.wx = m.kind;
  renderWxLine(); if (!same) { buildHeroClouds(); setupRain(); } stormTick(); updateClock();
  document.dispatchEvent(new CustomEvent('ja:weather', { detail: m }));
  if (selected) select(selected, false); // a ficha do lote mostra o vento de agora
}
const ICO = { // desenhos fixos (nada vindo da API entra no HTML)
  sun: '<circle cx="12" cy="12" r="4.6" fill="#FFD27A"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7" stroke="#FFD27A" stroke-width="1.7" stroke-linecap="round"/>',
  moon: '<path d="M20 14.2A8.2 8.2 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2z" fill="#E6ECF7"/>',
  cloud: '<path d="M7 19h10.2a4.2 4.2 0 0 0 .5-8.4 6 6 0 0 0-11.3 1.7A3.4 3.4 0 0 0 7 19z" fill="#EEF2F7"/>',
  small: '<path d="M10.5 21h8.2a3.3 3.3 0 0 0 .4-6.6 4.7 4.7 0 0 0-8.9 1.3 2.7 2.7 0 0 0 .3 5.3z" fill="#EEF2F7"/>',
  drops: '<path d="M8.5 20.5l-1 2.2M12.5 20.5l-1 2.2M16.5 20.5l-1 2.2" stroke="#BFD6EE" stroke-width="1.6" stroke-linecap="round"/>',
  bolt: '<path d="M12.8 17.5l-2.6 3.6h2.4l-1.4 2.9 3.8-4.4h-2.4l1.6-2.1z" fill="#FFD27A"/>',
};
function renderWxLine() {
  const el = $('#wx'); if (!WX.ok) { el.hidden = true; return; }
  const night = Sun.position(simMinutes === null ? new Date() : bahiaDate(simMinutes), CONFIG.lat, CONFIG.lng).altitude < -2, k = WX.kind;
  let svg;
  if (k === 'limpo') svg = night ? ICO.moon : ICO.sun;
  else if (k === 'nuvens') svg = `<g transform="translate(-2.2 -2.6) scale(.82)">${night ? ICO.moon : ICO.sun}</g>` + ICO.small;
  else svg = ICO.cloud.replace('19h', '17h').replace('A3.4 3.4 0 0 0 7 19z', 'A3.4 3.4 0 0 0 7 17z') + (k === 'trovoada' ? ICO.bolt : WX.rain > 0 ? ICO.drops : '');
  $('#wxIco').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>`;
  const parts = [];
  if (WX.temp !== null && WX.live) parts.push(`${Math.round(WX.temp)}°`);
  parts.push(WX.label);
  parts.push(WX.wind < 3 ? 'sem vento' : `vento ${compassWord(WX.dir)} ${Math.round(WX.wind)} km/h`);
  $('#wxText').textContent = (WX.live ? '' : 'Simulação: ') + parts.join(' · ');
  el.classList.toggle('sim', !WX.live);
  el.hidden = false;
}
// para onde o vento empurra as nuvens na foto (a câmera olha para ~149°, a direita da tela fica a ~239°)
const windScreen = () => { const v = Math.cos((WX.dir + 180 - (CAM_BEARING + 90)) * Math.PI / 180); return Math.abs(v) < .2 ? (v < 0 ? -.2 : .2) : v; };
function paintCloud(g, cx, cy, w, h, rnd) { // cúmulo feito de bolhas macias, base mais cinza
  const n = 18 + Math.floor(rnd() * 10);
  for (let i = 0; i < n; i++) {
    const t = rnd(), hump = Math.sin(Math.PI * (.06 + t * .88));
    const r = h * (.2 + rnd() * .14) * (.55 + hump * .75);
    const px = cx + (t - .5) * (w - r * 1.7), py = cy + h * .3 - r * .78 - hump * h * (.05 + rnd() * .2);
    const gr = g.createRadialGradient(px, py - r * .35, r * .12, px, py, r);
    gr.addColorStop(0, 'rgba(255,255,255,.92)'); gr.addColorStop(.55, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, 6.2832); g.fill();
  }
  g.save(); g.globalCompositeOperation = 'source-atop';
  const sh = g.createLinearGradient(0, cy - h * .5, 0, cy + h * .5);
  sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.5, 'rgba(200,207,219,.3)'); sh.addColorStop(1, 'rgba(146,156,175,.8)');
  g.fillStyle = sh; g.fillRect(cx - w / 2, cy - h / 2, w, h); g.restore();
}
const wxClouds = $('#wxClouds'), cloudShadows = $('#cloudShadows');
function buildHeroClouds() {
  wxClouds.textContent = '';
  const cover = WX.cover; if (cover < .04) return;
  const W = hero.clientWidth, small = W < 680, top = small ? 60 : 70, band = Math.max(70, heroGeom.horizon - top);
  const n = Math.min(small ? 8 : 12, Math.round(1 + cover * (small ? 7 : 11)));
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const sx = windScreen();
  for (let i = 0; i < n; i++) {
    const f = Math.pow(rnd(), .85), sc = lerp(1, .36, f) * (small ? .62 : 1); // f: 0 = alto no céu, 1 = no horizonte
    const w = Math.round(band * (1.5 + rnd() * 1.1) * sc), h = Math.round(w * (.36 + rnd() * .1) * lerp(1, .72, f));
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'cl';
    paintCloud(c.getContext('2d'), w / 2, h / 2, w * .96, h * .92, rnd);
    const speed = (5 + WX.wind * .5) * lerp(1, .45, f) * Math.abs(sx), dur = (W + w * 2) / speed;
    c.style.cssText = `top:${Math.round(top + f * band - h * .62)}px;left:${reduced ? Math.round(rnd() * (W - w * .5)) : -w}px;--x:${W + w}px;animation-duration:${dur.toFixed(1)}s;animation-delay:${(-rnd() * dur).toFixed(1)}s;opacity:${(.6 + rnd() * .35 - f * .12).toFixed(2)}`;
    if (sx < 0) c.classList.add('rev');
    wxClouds.appendChild(c);
  }
  // sombras das nuvens passando sobre o lote da foto
  cloudShadows.classList.toggle('rev', sx > 0);
  cloudShadows.style.animationDuration = (heroGeom.imgW / ((4 + WX.wind * .45) * Math.abs(sx))).toFixed(1) + 's';
}
function heroWxLight(alt) {
  const r = document.documentElement.style, over = WX.over;
  const dusk = clamp(1 - Math.abs(alt - 2) / 9, 0, 1), night = clamp(-(alt + 1) / 6, 0, 1), sunUp = clamp((alt + 1) / 6, 0, 1);
  r.setProperty('--clb', (lerp(1, .3, night) * (1 - .22 * over)).toFixed(3)); // nuvens brancas de dia, douradas no nascer e no pôr, escuras à noite
  r.setProperty('--cls', (dusk * .62 * (1 - .7 * over)).toFixed(3));
  r.setProperty('--clsat', (1 + dusk * 1.4 * (1 - over)).toFixed(2));
  r.setProperty('--clh', (-14 * dusk).toFixed(1) + 'deg');
  r.setProperty('--csh', (sunUp * clamp((WX.cover - .08) * 2.4, 0, 1) * (1 - over) * .8).toFixed(3));
  r.setProperty('--fog', (WX.fog * .55).toFixed(3));
  r.setProperty('--fogc', night > .5 ? '40,48,62' : '214,220,224');
  rainRGB = night > .5 ? '165,182,210' : '226,233,242';
}
// chuva fina desenhada num canvas (só roda com o topo na tela)
const rainCv = $('#wxRain'), rgx = rainCv.getContext('2d');
let drops = [], rainRAF = 0, rainT = 0, heroOn = true, rainRGB = '226,233,242', flashT = 0;
new IntersectionObserver(es => { heroOn = es[0].isIntersecting; if (heroOn) startRain(); }).observe(hero);
function setupRain() {
  const on = WX.rain > 0; rainCv.hidden = !on;
  if (!on) { cancelAnimationFrame(rainRAF); rainRAF = 0; drops = []; return; }
  const W = hero.clientWidth, H = hero.clientHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
  rainCv.width = Math.round(W * dpr); rainCv.height = Math.round(H * dpr); rgx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fine = WX.kind === 'garoa', n = Math.round((fine ? 320 : 200) * WX.rain * W * H / 1.3e6);
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  drops = Array.from({ length: n }, () => ({ x: rnd() * W, y: rnd() * H, l: fine ? 5 + rnd() * 7 : 14 + rnd() * 18, v: fine ? 200 + rnd() * 150 : 780 + rnd() * 520, k: Math.floor(rnd() * 3) }));
  if (reduced) drawRain(0); else startRain();
}
function startRain() { if (!rainRAF && drops.length && heroOn && !reduced) { rainT = 0; rainRAF = requestAnimationFrame(rainLoop); } }
function drawRain(dt) {
  const W = hero.clientWidth, H = hero.clientHeight, sl = clamp(windScreen() * WX.wind / 55, -.45, .45);
  rgx.clearRect(0, 0, W, H); rgx.lineWidth = 1;
  for (let k = 0; k < 3; k++) {
    rgx.strokeStyle = `rgba(${rainRGB},${(.14 + k * .1).toFixed(2)})`; rgx.beginPath();
    for (const d of drops) {
      if (d.k !== k) continue;
      d.y += d.v * dt; d.x += d.v * dt * sl;
      if (d.y > H + d.l) { d.y = -d.l; d.x = Math.random() * W; }
      if (d.x > W) d.x -= W; else if (d.x < 0) d.x += W;
      rgx.moveTo(d.x, d.y); rgx.lineTo(d.x - sl * d.l, d.y - d.l);
    }
    rgx.stroke();
  }
}
function rainLoop(t) { rainRAF = 0; if (!heroOn || !drops.length) return; const dt = rainT ? Math.min(.05, (t - rainT) / 1000) : 0; rainT = t; drawRain(dt); rainRAF = requestAnimationFrame(rainLoop); }
function stormTick() { // relâmpago de vez em quando (nunca com "reduzir movimento")
  clearTimeout(flashT); if (!WX.storm || reduced) return;
  flashT = setTimeout(() => { if (heroOn) { const f = $('#wxFlash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); } stormTick(); }, 7000 + Math.random() * 11000);
}

window.JAX = { Sun, lightAt, CONFIG, weather: WX, paintCloud, currentDate: () => simMinutes === null ? new Date() : bahiaDate(simMinutes) };

/* ---------- SCROLL SUAVE ---------- */
let lenis = null;
if (window.Lenis && !reduced) {
  lenis = new Lenis({ lerp: .085, smoothWheel: true });
  const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const id = a.getAttribute('href'); if (id.length < 2) return; const el = document.querySelector(id); if (!el) return; e.preventDefault(); lenis.scrollTo(el, { offset: id === '#lotes' ? -70 : 0, duration: 1.6 }); });
}

/* ---------- NAV + VOO (rolo de filme horizontal) ---------- */
const nav = $('#nav'), voo = $('#voo'), film = $('#film'), panels = $$('.reel'), frames = panels.map(p => p.querySelector('.frame')), caps = $$('.cap'), bar = $('.voo-progress i');
const steps = $$('.voo-steps li'), mini = $('#mini'), miniDir = $('#miniDir');
$$('.reel .pin').forEach(el => el.style.setProperty('--k', el.dataset.k || 0));
let filmGeo = null, vel = 0, lastY = scrollY, lastT = performance.now(), skewRAF = 0, active = -1, vooStuck = false;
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
function placePins(pn) { // decide o lado de cada etiqueta e esconde pontos fora da tela ou em cima do texto (uma vez por quadro ativo)
  const W = innerWidth, H = innerHeight, pad = 14;
  // a etiqueta não pode cair em cima do título nem do texto; em cima do número grande, o número se apaga
  const box = e => { const k = e.getBoundingClientRect(); return { l: k.left - pad, t: k.top - pad, r: k.right + pad, b: k.bottom + pad }; };
  const text = [...pn.querySelectorAll('.cap h2, .cap p')].map(box), num = pn.querySelector('.reel-num'), numB = num ? [box(num)] : [];
  if (mini && mini.offsetParent) text.push(box(mini)); // nem embaixo do mapa do drone
  const hit = (e, list) => { const a = e.getBoundingClientRect(); return list.some(k => a.left < k.r && a.right > k.l && a.top < k.b && a.bottom > k.t); };
  let soft = false;
  pn.querySelectorAll('.pin').forEach(el => {
    const r = el.getBoundingClientRect(), left = r.left, top = r.top, lab = el.querySelector('b');
    let ok = top > 120 && top < H - 60 && left > 20 && left < W - 20;
    el.classList.toggle('pin-l', left > W * .58);
    if (ok && lab && (hit(lab, text) || hit(lab, numB))) { // tenta o outro lado
      el.classList.toggle('pin-l');
      if (hit(lab, text)) { el.classList.toggle('pin-l'); if (hit(lab, text)) ok = false; } // nos dois lados cobre o texto: some
    }
    if (ok && lab && hit(lab, numB)) soft = true;
    const was = el.style.visibility !== 'hidden' && el.classList.contains('on');
    el.style.visibility = ok ? '' : 'hidden';
    if (ok && !was) { el.classList.remove('on'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on'))); } // aparece com a animação
    else el.classList.add('on');
  });
  pn.classList.toggle('num-soft', soft);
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
  // quando a seção encaixa na tela, as etiquetas são conferidas de novo (ao entrar, as de baixo ainda estavam fora da tela)
  const stuck = r.top <= 1 && r.bottom >= innerHeight - 1;
  if (stuck !== vooStuck) { vooStuck = stuck; if (stuck && active >= 0) placePins(panels[active]); }
  miniFrame(p);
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

/* ---------- O LUGAR: o céu de agora em cada foto e o mapa do drone ----------
   Rumo, campo de visão, horizonte (% da altura) e ponto de cada foto na planta foram estimados olhando as fotos
   [A CONFIRMAR]. at = [ao longo da orla a partir da ponta nordeste, em direção ao mar], em pixels da planta. */
const VCAM = [
  { brg: 261, fov: 72, vf: 57, hz: 8.3, sea: [0, 20], seaB: 62, at: [-214, -45], far: 1, towns: [[20, 11.6, 36.7, 15.6], [56, 12, 97, 15]] },
  { brg: 285, fov: 72, vf: 57, hz: 2.9, sea: null, at: [198, 64], far: 1 },
  { brg: 149, fov: 115, vf: 60, hz: 5.8, sea: [0, 100], seaB: 38, at: [250, -85], far: 0 },
];
const WINDOWS = [ // janelas que acendem à noite, nas casas achadas pela cor dos telhados de cada foto
  [[35.5,49],[68.4,42.7],[59,53.1],[29.3,35.4],[61.3,35.4],[37.9,53.1],[65.2,59.4],[68.4,37.5],[54.3,53.1],[51.2,49],[71.5,39.6],[58.2,26],[73,43.8],[54.3,58.3],[37.1,56.3],[40.2,58.3],[69.9,45.8],[80.9,47.9],[44.9,52.1],[49.6,45.8],[48.8,51],[42.6,32.3],[71.5,46.9],[52,52.1],[51.2,38.5],[37.1,50],[52.7,45.8],[51.2,57.3],[38.7,55.2],[57.4,33.3],[40.2,32.3],[83.2,46.9],[59.8,34.4],[56.6,52.1],[69.1,39.6],[55.1,46.9],[99.6,49],[27.7,26],[30.1,50],[98,47.9],[55.9,57.3],[30.9,41.7],[63.7,58.3],[36.3,52.1],[28.5,28.1],[35.5,32.3],[34,55.2],[44.9,34.4],[46.5,51],[45.7,31.3],[48.8,36.5],[47.3,45.8],[51.2,35.4],[27.7,34.4],[64.5,37.5],[33.2,50],[36.3,59.4],[57.4,61.5],[62.1,59.4],[84.8,47.9],[37.9,58.3],[27.7,39.6],[70.7,37.5],[49.6,58.3],[47.3,42.7],[31.6,39.6],[75.4,46.9],[57.4,58.3]],
  [[85.5,27.1],[69.1,28.1],[46.5,30.2],[36.3,19.8],[98.8,46.9],[52.7,19.8],[98.8,32.3],[52.7,25],[86.3,20.8],[84.8,39.6],[50.4,17.7],[73.8,29.2],[63.7,22.9],[44.9,20.8],[48,25],[71.5,30.2],[77,29.2],[93.4,27.1],[66,22.9],[87.9,34.4],[41,19.8],[32.4,21.9],[82.4,41.7],[27.7,25],[12.1,21.9],[50.4,33.3],[40.2,27.1],[52.7,32.3],[97.3,44.8],[78.5,25],[56.6,32.3],[99.6,42.7],[50.4,25],[41.8,22.9],[62.9,27.1],[60.5,24],[16,22.9],[23,25],[85.5,32.3],[65.2,26],[83.2,29.2],[94.9,31.3],[44.1,15.6],[36.3,28.1],[72.3,27.1],[88.7,31.3],[98.8,29.2],[30.1,19.8],[48,32.3],[51.2,21.9],[38.7,20.8],[67.6,26],[66,18.8],[30.1,25],[84,21.9],[79.3,30.2],[55.1,25]],
  HERO_LIGHTS, // a foto 3 é a mesma do topo
];
const POLES = [[23.4, 91.8], [47.8, 91.6], [88, 94.5]]; // postes da rua de baixo, na foto 3
const RAD = Math.PI / 180, wrap180 = d => ((d % 360) + 540) % 360 - 180;
let vooFx = [];
function initVooNight() {
  let s = 5; const rr = () => (s = (s * 16807) % 2147483647) / 2147483647;
  vooFx = frames.map((fr, k) => {
    const c = VCAM[k], pins = fr.querySelector('.pins');
    const add = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); else { e.setAttribute('aria-hidden', 'true'); fr.insertBefore(e, pins); } return e; };
    add('div', 'ftint'); add('div', 'flift');
    const night = add('div', c.far ? 'night far' : 'night');
    WINDOWS[k].forEach(([x, y]) => { const u = rr(); add('i', u < .05 ? 'tv' : u < .27 ? 'cool' : '', night).style.cssText = `left:${x}%;top:${y}%;--t:${(rr() * .8).toFixed(2)}`; });
    (c.towns || []).forEach(([x0, y0, x1, y1]) => { for (let j = 0; j < 16; j++) add('i', 'dist', night).style.cssText = `left:${lerp(x0, x1, rr()).toFixed(1)}%;top:${lerp(y0, y1, rr()).toFixed(1)}%;--t:${(rr() * .5).toFixed(2)}`; }); // a cidade lá longe
    if (k === 2) POLES.forEach(([x, y]) => { add('b', 'pool', night).style.cssText = `left:${x}%;top:${y + 4.5}%;--t:.04`; add('i', 'lamp', night).style.cssText = `left:${x}%;top:${y}%;--t:.04`; });
    const sun = add('div', 'sunfx'), glint = add('div', 'glint'), mglint = add('div', 'glint moonglint'), mhalo = add('div', 'moonhalo'), moon = add('div', 'moonfx');
    if (c.sea) [glint, mglint].forEach(g => { g.style.top = c.hz + '%'; g.style.height = (c.seaB - c.hz) + '%'; });
    moon.innerHTML = '<svg viewBox="-10 -10 20 20"><circle class="m-dark" r="9"/><path class="m-lit"/></svg>';
    return { sun, glint, mglint, mhalo, moon, lit: moon.querySelector('.m-lit') };
  });
}
function vooSky(date, sun, over) { // o sol e a lua de agora, na posição real dentro de cada foto
  if (!vooFx.length) return;
  const moon = Sun.moon(date, CONFIG.lat, CONFIG.lng), clear = 1 - .85 * over, dark = clamp((-sun.altitude - 2) / 8, 0, 1);
  VCAM.forEach((c, k) => {
    const fx = vooFx[k], at = (brg, alt) => { const rel = wrap180(brg - c.brg); return { rel, x: 50 + rel / c.fov * 100, y: c.hz - alt / c.vf * 100 }; };
    const onSea = (x, alt, max) => !!c.sea && x > c.sea[0] && x < c.sea[1] && alt > -1 && alt < max;
    const path = (el, x, a) => { el.style.left = x.toFixed(1) + '%'; el.style.opacity = a.toFixed(3); };
    // sol: o brilho fica onde ele está de verdade; fora do quadro, vira só um clarão na borda
    const S = at(sun.bearing, sun.altitude), half = c.fov / 2;
    let sa = 0;
    if (sun.altitude > -5 && sun.altitude < 40) sa = Math.abs(S.rel) < half ? clamp(1 - Math.abs(sun.altitude - 3) / 20, 0, .95) : clamp(.3 - (Math.abs(S.rel) - half) / 90, 0, .3) * clamp(sun.altitude / 4 + 1, 0, 1);
    fx.sun.style.left = clamp(S.x, -8, 108).toFixed(1) + '%'; fx.sun.style.top = clamp(S.y, -14, 96).toFixed(1) + '%';
    fx.sun.style.opacity = (sa * clear).toFixed(3);
    path(fx.glint, S.x, onSea(S.x, sun.altitude, 26) ? clamp(1 - sun.altitude / 26, 0, 1) * .75 * clear : 0);
    // lua: posição, fase (a parte acesa olha para o sol) e o caminho de luz no mar
    const Mn = at(moon.bearing, moon.altitude), up = clamp(moon.altitude / 3, 0, 1) * dark;
    const inF = Mn.x > -3 && Mn.x < 103 && Mn.y > -5 && Mn.y < c.hz - .5;
    fx.moon.style.left = Mn.x.toFixed(2) + '%'; fx.moon.style.top = Mn.y.toFixed(2) + '%';
    fx.moon.style.opacity = inF ? (up * (1 - .9 * over)).toFixed(3) : 0;
    if (inF) {
      const f = moon.fraction, rx = Math.abs(1 - 2 * f) * 9, ang = Math.atan2((S.y - Mn.y) * 3, (S.x - Mn.x) * 4) / RAD;
      fx.lit.setAttribute('d', `M0,-9A9,9 0 0 1 0,9A${rx.toFixed(2)},9 0 0 ${f < .5 ? 0 : 1} 0,-9Z`);
      fx.lit.setAttribute('transform', `rotate(${ang.toFixed(1)})`);
    }
    // nas telas largas o topo da foto fica cortado: a lua acima do quadro ainda clareia o céu
    const hv = Math.abs(Mn.rel) < half + 8 && moon.altitude > 0 && moon.altitude < 40 ? up * (.2 + .8 * moon.fraction) * clamp(1 - moon.altitude / 40, 0, 1) * (1 - .9 * over) : 0;
    fx.mhalo.style.left = Mn.x.toFixed(1) + '%'; fx.mhalo.style.top = Mn.y.toFixed(1) + '%'; fx.mhalo.style.opacity = hv.toFixed(3);
    path(fx.mglint, Mn.x, onSea(Mn.x, moon.altitude, 70) && moon.altitude > 0 ? up * (.3 + .7 * moon.fraction) * clamp(1.25 - moon.altitude / 55, 0, 1) * .85 * (1 - .9 * over) : 0);
  });
}
// mapa do drone: a planta em pé (mar à direita) e um cone mostrando de onde cada foto foi tirada
let miniCone = null, miniGrad = null, miniCam = null, miniPulse = null, miniLast = '';
const MINI_R = [760, 340, 230]; // alcance do cone de cada foto, em pixels da planta
const dirOf = b => [Math.cos((b - 90 - window.JA.ang) * RAD), Math.cos((b - 180 - window.JA.ang) * RAD)]; // rumo -> direção no mapa
function initMini() {
  if (!mini) return;
  const J = window.JA, [S0, S1] = J.coast, n = J.nrm, len = Math.hypot(S1[0] - S0[0], S1[1] - S0[1]), cv = [(S1[0] - S0[0]) / len, (S1[1] - S0[1]) / len];
  const P = p => { const dx = p[0] - S0[0], dy = p[1] - S0[1]; return [dx * n[0] + dy * n[1], dx * cv[0] + dy * cv[1]]; };
  const pts = arr => arr.map(p => P(p).map(v => v.toFixed(1)).join(',')).join(' ');
  const svgM = mini.querySelector('svg'); svgM.setAttribute('viewBox', '-232 -250 340 840');
  const defs = mk('defs', {}, svgM), g = mk('radialGradient', { id: 'mmGrad', gradientUnits: 'userSpaceOnUse', r: 300 }, defs);
  mk('stop', { offset: 0, 'stop-color': '#F2D48A', 'stop-opacity': .6 }, g); mk('stop', { offset: 1, 'stop-color': '#F2D48A', 'stop-opacity': 0 }, g);
  const sg = mk('linearGradient', { id: 'mmSea', x1: 0, x2: 1, y1: 0, y2: 0 }, defs);
  mk('stop', { offset: 0, 'stop-color': '#7fb3cc', 'stop-opacity': .6 }, sg); mk('stop', { offset: 1, 'stop-color': '#2f5f86', 'stop-opacity': .55 }, sg);
  mk('rect', { x: 22, y: -250, width: 86, height: 840, fill: 'url(#mmSea)' }, svgM);
  for (let k = 0, x = 36, gap = 12; k < 4; k++, x += gap, gap *= 1.45) mk('line', { x1: x, y1: -250, x2: x, y2: 590, class: 'mm-wave', 'stroke-opacity': (.28 * Math.pow(.75, k)).toFixed(2) }, svgM);
  mk('rect', { x: 1.5, y: -250, width: 20.5, height: 840, class: 'mm-sand' }, svgM);
  mk('line', { x1: 22, y1: -250, x2: 22, y2: 590, class: 'mm-shore' }, svgM);
  mk('polygon', { points: pts(J.roads[0]), class: 'mm-roads' }, svgM);
  J.roads.slice(1).forEach(b => mk('polygon', { points: pts(b), class: 'mm-block' }, svgM));
  J.lots.forEach(L => mk('polygon', { points: pts(L.p.split(' ').map(s => s.split(',').map(Number))), class: 'mm-lot' }, svgM));
  miniCone = mk('polygon', { fill: 'url(#mmGrad)' }, svgM); miniGrad = g;
  mk('polyline', { points: VCAM.map(c => c.at[1] + ',' + c.at[0]).join(' '), class: 'mm-route' }, svgM);
  VCAM.forEach(c => mk('circle', { cx: c.at[1], cy: c.at[0], r: 8, class: 'mm-stop' }, svgM));
  miniPulse = mk('circle', { r: 10, class: 'mm-pulse' }, svgM); miniCam = mk('circle', { r: 10, class: 'mm-cam' }, svgM);
  const nd = dirOf(0), nx = -196, ny = -205; // o norte de verdade (com o mar à direita, fica para cima e para a esquerda)
  mk('path', { d: 'M0,-17L7,8L0,4L-7,8Z', transform: `translate(${nx},${ny}) rotate(${(Math.atan2(nd[0], -nd[1]) / RAD).toFixed(1)})`, class: 'mm-n' }, svgM);
  mk('text', { x: (nx + nd[0] * 33).toFixed(1), y: (ny + nd[1] * 33).toFixed(1), class: 'mm-nt' }, svgM).textContent = 'N';
}
function miniFrame(p) {
  if (!miniCone) return;
  const s = p * 2, i = Math.min(1, Math.floor(s)), t = clamp((s - i - .18) / .64, 0, 1), k = t * t * (3 - 2 * t); // para em cada foto e voa entre elas
  const A = VCAM[i], B = VCAM[i + 1], x = lerp(A.at[1], B.at[1], k), y = lerp(A.at[0], B.at[0], k);
  const brg = (A.brg + wrap180(B.brg - A.brg) * k + 360) % 360, fov = lerp(A.fov, B.fov, k), R = lerp(MINI_R[i], MINI_R[i + 1], k);
  let pts = x.toFixed(1) + ',' + y.toFixed(1);
  for (let j = 0; j <= 10; j++) { const d = dirOf(brg - fov / 2 + fov * j / 10); pts += ' ' + (x + d[0] * R).toFixed(1) + ',' + (y + d[1] * R).toFixed(1); }
  miniCone.setAttribute('points', pts); miniGrad.setAttribute('r', R.toFixed(0));
  [miniGrad, miniCam, miniPulse].forEach(e => { e.setAttribute('cx', x.toFixed(1)); e.setAttribute('cy', y.toFixed(1)); });
  const w = compassFine(brg); if (w !== miniLast) { miniLast = w; miniDir.textContent = w; }
}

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
  // mar, areia e restinga a leste da orla: cores chapadas até a aquarela (paintWash) ficar pronta
  const sea = $('#seaLayer'), [S0, S1] = D.coast, n = D.nrm;
  const len = Math.hypot(S1[0] - S0[0], S1[1] - S0[1]), cv = [(S1[0] - S0[0]) / len, (S1[1] - S0[1]) / len];
  const P = (along, off) => [S0[0] + cv[0] * along + n[0] * off, S0[1] + cv[1] * along + n[1] * off];
  const quad = (o1, o2) => [P(-500, o1), P(len + 500, o1), P(len + 500, o2), P(-500, o2)].map(p => p.join(',')).join(' ');
  mk('polygon', { points: quad(0, 600), fill: '#CFE0DA', class: 'flat' }, sea);
  mk('polygon', { points: quad(1.5, 22), fill: '#EBDDBE', class: 'flat' }, sea);
  mk('polygon', { points: quad(20, 26), fill: '#E3EDE6', opacity: .8, class: 'flat' }, sea);
  // como nas cartas antigas: linhas d'água paralelas à costa, cada vez mais espaçadas mar adentro
  const line = (off, amp, f, ph) => { let d = ''; const N = 72; for (let i = 0; i <= N; i++) { const t = i / N, p = P(-560 + (len + 1120) * t, off + (Math.sin(t * f + ph) + Math.sin(t * f * 2.3 + ph * 2) * .45) * amp); d += (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); } return d; };
  for (let k = 0, off = 25, gap = 2.3; k < 15; k++, off += gap, gap *= 1.18) mk('path', { d: line(off, .35 + k * .1, 19 + k * 3, k * 1.3), class: 'wline', 'stroke-opacity': (.5 * Math.pow(.85, k)).toFixed(3) }, sea);
  mk('path', { d: line(22, .55, 27, .4), class: 'shore' }, sea);      // onde a água encontra a areia
  mk('path', { d: line(1.5, .7, 15, 1.9), class: 'shore-in' }, sea);  // onde a areia encontra a restinga
  const label = (txt, along, off, cls) => { const [x, y] = P(along, off).map(v => +v.toFixed(1)); const t = mk('text', { x, y, class: cls, transform: `rotate(${D.ang} ${x} ${y})` }, sea); t.textContent = txt; return t; };
  label('Oceano Atlântico', len / 2, 80, 'sea-text');
  label('Costa das Baleias', len / 2, 98, 'sea-text sm');
  [.2, .86].forEach(k => { label('praia', len * k, 12, 'map-lab sand'); label('restinga', len * k, -15, 'map-lab green'); });
  whale(sea, P(len * .76, 118));
  // lotes
  LOTS.forEach(L => {
    const pg = mk('polygon', { points: L.p, class: 'lot', tabindex: 0, role: 'button', 'aria-label': `Quadra ${L.q}, lote ${L.l}, ${nf.format(L.a)} metros quadrados` }, lotsLayer);
    pg.dataset.id = L.id; elById[L.id] = pg; L.el = pg;
    const tx = mk('text', { class: 'lot-label' }, labelLayer); tx.textContent = L.id; L.lab = tx;
  });
  // rosa dos ventos (gira junto com a planta: o N aponta sempre para o norte de verdade)
  const comp = document.createElement('div'); comp.className = 'compass-ui'; comp.setAttribute('aria-hidden', 'true');
  let star = '';
  [[9, 1.9, '#C9B48A', '#A39A8B', 1], [15, 3.4, '#B8913F', '#6E675D', 2], [23, 4.6, '#8A6A28', '#2C2925', 4]].forEach(([r, w, lt, dk, step], t) => {
    for (let i = 0; i < 16; i++) { if (t === 0 ? i % 2 === 0 : t === 1 ? i % 4 !== 2 : i % 4 !== 0) continue; star += `<g transform="rotate(${i * 22.5})"><path d="M0 ${-r}L${w} 0H0Z" fill="${lt}"/><path d="M0 ${-r}L${-w} 0H0Z" fill="${dk}"/></g>`; }
  });
  comp.innerHTML = `<svg viewBox="-34 -34 68 68"><circle r="32" fill="rgba(251,247,240,.88)"/><circle r="31" fill="none" stroke="#2C2925" stroke-opacity=".55" stroke-width=".6"/><circle r="28.6" fill="none" stroke="#2C2925" stroke-opacity=".38" stroke-width="1.6" stroke-dasharray=".7 2.1"/><circle r="26.4" fill="none" stroke="#2C2925" stroke-opacity=".45" stroke-width=".5"/><circle r="10.5" fill="none" stroke="#8A6A28" stroke-opacity=".55" stroke-width=".5"/>${star}<circle r="2" fill="#F2EADA" stroke="#2C2925" stroke-width=".5"/><circle cy="-28.6" r="4.6" fill="#FBF7F0"/><text x="0" y="-28.4" text-anchor="middle" dominant-baseline="central" font-family="Instrument Serif, Georgia, serif" font-style="italic" font-size="9" fill="#2C2925">N</text></svg>`;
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
  updScale(v);
}
const scaleEl = $('#mapScale');
function updScale(v) { // escala gráfica: um comprimento redondo que caiba em ~130 px
  if (!scaleEl) return;
  const mpx = v.w * D.mpp / Math.max(wrap.clientWidth, 1);
  let m = 10; for (const k of [10, 20, 25, 50, 100, 200, 250, 500]) if (k / mpx <= 132) m = k;
  scaleEl.style.setProperty('--w', (m / mpx).toFixed(1) + 'px');
  const sp = scaleEl.querySelectorAll('span'); sp[1].textContent = ni.format(m / 2); sp[2].textContent = ni.format(m) + ' m';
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
/* ---------- mapa em aquarela: pintado uma vez, em código, quando o mapa se aproxima da tela ---------- */
function whale(parent, [x, y]) { // baleia-jubarte a bico de pena; na temporada (julho a novembro) ela solta o borrifo
  const g = mk('g', { class: 'whale', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${D.ang}) scale(.24)` }, parent);
  mk('title', {}, g).textContent = 'Baleia-jubarte: de julho a novembro elas passam pela Costa das Baleias, o litoral de Mucuri.';
  const b = mk('g', { class: 'w-in' }, g);
  mk('path', { class: 'w-body', d: 'M-42 2C-30-6 2-12 28-8C40-6 48-2 50 2C46 6 36 9 20 9C0 9-22 8-38 5Z' }, b);
  mk('path', { class: 'w-body', d: 'M-40 3C-46-2-50-8-56-10C-52-4-52 0-48 3C-52 6-54 10-58 14C-50 12-44 8-40 4Z' }, b);
  mk('path', { class: 'w-body', d: 'M16 8C10 16 0 22-10 24C-2 18 6 13 10 8Z' }, b); // nadadeira longa, a marca das jubartes
  mk('path', { class: 'w-line', d: 'M-10-9C-7-13-4-13-2-10M30 6L46 4M28 4L44 2' }, b);
  mk('circle', { cx: 38, cy: 0, r: .9, class: 'w-eye' }, b);
  mk('path', { class: 'w-spout', d: 'M32-9C30-16 28-20 24-22M32-9C33-17 35-21 39-23M32-9L32-21' }, b);
  mk('path', { class: 'w-sea', d: 'M-66 7C-58 4-50 10-42 7S-26 4-18 7-2 10 6 7 22 4 30 7 46 10 58 7' }, g);
  const m = bahiaToday().m; if (m >= 7 && m <= 11) g.classList.add('season');
}
function paintWash() {
  const img = $('#washImg'); if (!img || paintWash.done) return; paintWash.done = true;
  const [S0, S1] = D.coast, n = D.nrm, len = Math.hypot(S1[0] - S0[0], S1[1] - S0[1]), cv = [(S1[0] - S0[0]) / len, (S1[1] - S0[1]) / len];
  const S = innerWidth <= 760 ? 1 : 1.6, HALF = 640, x0 = CX - HALF, y0 = CY - HALF, W = Math.round(HALF * 2 * S);
  const c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d'); if (!g) return;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const X = x => (x - x0) * S, Y = y => (y - y0) * S;
  const P = (a, o) => [S0[0] + cv[0] * a + n[0] * o, S0[1] + cv[1] * a + n[1] * o];
  const vn = (t, k) => { const i = Math.floor(t), f = t - i, h = j => { const v = Math.sin(j * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f); };
  const A0 = -HALF * 1.7, A1 = len + HALF * 1.7;
  const band = (o1, o2, m1, m2, k) => { // faixa paralela à costa, com a borda "escorrendo" como tinta
    g.beginPath(); const N = 180;
    const edge = (a, o, m, kk) => { const sc = 24 + m * 2.6; return o + ((vn(a / sc, kk) - .5) + (vn(a / (sc * .28), kk + 9) - .5) * (m > 8 ? .12 : .35)) * m; };
    for (let i = 0; i <= N; i++) { const a = A0 + (A1 - A0) * i / N, p = P(a, edge(a, o1, m1, k)); i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])); }
    for (let i = N; i >= 0; i--) { const a = A0 + (A1 - A0) * i / N, p = P(a, edge(a, o2, m2, k + 4)); g.lineTo(X(p[0]), Y(p[1])); }
    g.closePath();
  };
  const poly = (pts, jit, k) => { g.beginPath(); pts.forEach(([x, y], i) => { const jx = (vn(i * .37, k) - .5) * jit, jy = (vn(i * .37, k + 5) - .5) * jit; i ? g.lineTo(X(x + jx), Y(y + jy)) : g.moveTo(X(x + jx), Y(y + jy)); }); g.closePath(); };
  const wash = (col, alpha, draw, edge = .16, layers = 3) => { // camadas finas que se somam, como pigmento
    g.fillStyle = g.strokeStyle = col; g.lineWidth = 2.4 * S; g.lineJoin = 'round';
    for (let l = 0; l < layers; l++) { draw(l); g.globalAlpha = alpha / layers * (1.25 - l * .25); g.fill(); if (edge) { g.globalAlpha = edge / layers; g.stroke(); } }
    g.globalAlpha = 1;
  };
  const dots = (count, oMin, oMax, rMin, rMax, col, aMin, aMax, bias = 1) => {
    g.fillStyle = col;
    for (let i = 0; i < count; i++) { const a = A0 + (A1 - A0) * rnd(), o = oMin + (oMax - oMin) * Math.pow(rnd(), bias), p = P(a, o); g.globalAlpha = aMin + (aMax - aMin) * rnd(); g.beginPath(); g.arc(X(p[0]), Y(p[1]), (rMin + (rMax - rMin) * rnd()) * S, 0, 6.283); g.fill(); }
    g.globalAlpha = 1;
  };
  g.fillStyle = '#F2EADA'; g.fillRect(0, 0, W, W); // papel
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 26; i++) { const x = rnd() * W, y = rnd() * W, r = (80 + rnd() * 260) * S, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(196,170,120,${(.05 + rnd() * .06).toFixed(3)})`); gr.addColorStop(1, 'rgba(196,170,120,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  wash('#E2D9B6', .55, l => band(-1500, -30, 0, 26, 3 + l), .1);                 // terra firme
  D.roads.slice(1).forEach((b, i) => wash('#C9D4A2', .6, l => poly(b, 1.3, i * 7 + l), .22)); // quadras: jardins
  wash('#A3BA86', .58, l => band(-31, 1.6, 10, 2.4, 20 + l), .24);               // restinga
  dots(2100, -30, .5, .8, 2.1, '#6C8D59', .25, .55, .8);                          // moitas da restinga
  dots(700, -28, 0, .5, 1.1, '#4F6F45', .2, .4);
  wash('#EAD4A4', .85, l => band(1.2, 22.6, 1.6, 1.1, 30 + l), .2);              // areia
  dots(3200, 2, 21.5, .22, .55, '#B79A62', .18, .4);                              // grãos de areia
  wash('#C2DBD4', .82, l => band(21.6, 74, 1, 16, 40 + l), .12);                  // água rasa
  wash('#A5C7C5', .55, l => band(46, 200, 18, 34, 50 + l), .08);                  // mais fundo
  wash('#86B0B8', .5, l => band(150, 1500, 34, 0, 60 + l), 0);                    // mar aberto
  const nz = document.createElement('canvas'); nz.width = nz.height = 128; const ng = nz.getContext('2d'), id = ng.createImageData(128, 128);
  for (let i = 0; i < id.data.length; i += 4) { const v = 222 + rnd() * 33; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  ng.putImageData(id, 0, 0); g.globalAlpha = .55; g.fillStyle = g.createPattern(nz, 'repeat'); g.fillRect(0, 0, W, W); // grão do papel
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  c.toBlob(bl => {
    if (!bl) return;
    img.addEventListener('load', () => { $$('#seaLayer .flat').forEach(e => e.remove()); wrap.classList.add('painted'); }, { once: true });
    img.setAttribute('x', x0); img.setAttribute('y', y0); img.setAttribute('width', HALF * 2); img.setAttribute('height', HALF * 2);
    img.setAttribute('href', URL.createObjectURL(bl));
  }, 'image/jpeg', .86);
}
function initWash() {
  const go = () => (window.requestIdleCallback || (f => setTimeout(f, 60)))(paintWash, { timeout: 1500 });
  if (!('IntersectionObserver' in window)) return go();
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '1200px 0px' });
  io.observe($('#lotes'));
}

/* ---------- o lote por dentro: frente para a rua, sol da manhã e da tarde, vento e retrato ---------- */
// Histórias reais de cada lote ou quadra, quando o cliente mandar: { 'U-4': 'texto', U: 'texto da quadra' }. [A CONFIRMAR]
const NOTAS = {};
const BLOCKS = D.roads.slice(1);
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; const t = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0; return Math.hypot(ax + t * dx - px, ay + t * dy - py); };
const polyDist = (px, py, pl) => { let m = 1e9; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) m = Math.min(m, segDist(px, py, pl[j][0], pl[j][1], pl[i][0], pl[i][1])); return m; };
const inPoly = (px, py, pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; } return c; };
const brgOf = (x, y) => ((Math.atan2(-y, -x) * 180 / Math.PI) + 360) % 360; // vetor da planta -> rumo (norte = -x, leste = -y)
const adiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const SEA_B = brgOf(D.nrm[0], D.nrm[1]); // ~149°: para onde o bairro olha o mar
function frontsOf(L) { // lados do lote que dão para a rua (arestas sobre a borda do quarteirão)
  if (L.fr) return L.fr;
  let blk = BLOCKS.find(b => inPoly(L.c[0], L.c[1], b)); const inside = !!blk;
  if (!blk) { let bd = 1e9; BLOCKS.forEach(b => { const d = polyDist(L.c[0], L.c[1], b); if (d < bd) { bd = d; blk = b; } }); }
  const cl = [];
  let edges = streetEdges(L, blk);
  if (!edges.length) edges = streetEdges(L, D.roads[0]);
  edges.forEach(e => { const c = cl.find(c => adiff(brgOf(c.nx, c.ny), e.br) < 35); if (c) { c.nx += e.nx * e.len; c.ny += e.ny * e.len; c.len += e.len; } else cl.push({ nx: e.nx * e.len, ny: e.ny * e.len, len: e.len }); });
  const dirs = cl.filter(c => c.len >= 2.5).sort((p, q) => q.len - p.len).map(c => brgOf(c.nx, c.ny));
  // confiáveis: lotes dentro de um quarteirão da planta e os da Quadra U (frente para a avenida, mar nos fundos)
  return L.fr = { dirs, edges, sure: dirs.length > 0 && (inside || L.q === 'U') };
}
function streetEdges(L, blk) {
  const P = L.pts, edges = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .2) continue;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if (polyDist(a[0], a[1], blk) > 1.6 || polyDist(b[0], b[1], blk) > 1.6 || polyDist(mx, my, blk) > 1.6) continue;
    let nx = b[1] - a[1], ny = a[0] - b[0]; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
    if ((mx - L.c[0]) * nx + (my - L.c[1]) * ny < 0) { nx = -nx; ny = -ny; }
    edges.push({ a, b, len, nx, ny, br: brgOf(nx, ny) });
  }
  return edges;
}
function sunToday() { // caminho do sol de hoje em Mucuri
  const day = bahiaToday().d; if (sunToday.c && sunToday.c.day === day) return sunToday.c;
  const at = m => Sun.position(bahiaDate(m), CONFIG.lat, CONFIG.lng), pts = [];
  for (let m = 240; m <= 1200; m += 6) { const p = at(m); if (p.altitude > -.6) pts.push({ m, alt: p.altitude, az: p.bearing }); }
  const t = Sun.times(bahiaDate(720), CONFIG.lat, CONFIG.lng), minOf = d => (d - bahiaDate(0)) / 6e4;
  const noon = pts.reduce((a, b) => b.alt > a.alt ? b : a), rise = minOf(t.sunrise), set = minOf(t.sunset);
  return sunToday.c = { day, pts, noonM: noon.m, rise: t.sunrise, set: t.sunset, riseAz: at(rise).bearing, setAz: at(set).bearing, am: at(rise + 150).bearing, pm: at(set - 150).bearing };
}
const REL = { frente: 'Na frente do lote', fundos: 'Nos fundos', lateral: 'Na lateral' };
const sunRel = (az, dirs) => !dirs.length ? null : dirs.some(f => adiff(az, f) < 60) ? 'frente' : adiff(az, (dirs[0] + 180) % 360) < 60 ? 'fundos' : 'lateral';
function windLine() {
  if (!WX.ok) return '';
  const pre = WX.live ? 'Vento agora' : 'Vento na simulação', d = adiff(WX.dir, SEA_B);
  if (WX.wind < 3) return pre + ': quase parado.';
  return `${pre}: ${compassWord(WX.dir)}, ${Math.round(WX.wind)} km/h. ${d < 60 ? 'Vem do mar.' : d < 120 ? 'Sopra ao longo da praia.' : 'Vem do continente.'}`;
}
function portraitOf(L) { // só com os números da planta
  const out = [], N = LOTS.length, ar = 1 + LOTS.filter(o => o.a > L.a).length, inQ = LOTS.filter(o => o.q === L.q);
  if (L.q === 'U') out.push('Fica na Quadra U, a primeira quadra do mar.');
  const tie = arr => arr.filter(o => o.a === L.a).length > 1;
  if (ar === 1 && !tie(LOTS)) out.push(`É o maior dos ${N} lotes livres.`);
  else if (ar <= 10) out.push(`Está entre os 10 maiores dos ${N} lotes livres.`);
  else if (inQ.length > 1 && L.a >= Math.max(...inQ.map(o => o.a)) && !tie(inQ)) out.push(`É o maior lote livre da Quadra ${L.q}.`);
  if (L.pos === 'Esquina') out.push('De esquina, com duas frentes de rua.');
  else if (L.pos === 'Cul-de-sac') out.push('Fica numa rua sem saída.');
  const min = Math.max(1, Math.ceil(L.dist / 80));
  out.push(`A orla fica a uns ${min} ${min === 1 ? 'minuto' : 'minutos'} a pé.`);
  return out.join(' ');
}
function drawSunMap(L, fr, sd) { // carta solar: o lote com o norte para cima e o caminho do sol de hoje
  const el = $('#dSunMap'); el.textContent = '';
  const C = 70, Rs = 56, pol = (az, alt) => { const r = Rs * (1 - Math.max(0, alt) / 90), a = az * Math.PI / 180; return [C + Math.sin(a) * r, C - Math.cos(a) * r]; };
  const f1 = v => v.toFixed(1);
  mk('circle', { cx: C, cy: C, r: Rs, class: 'sm-sky' }, el);
  [30, 60].forEach(h => mk('circle', { cx: C, cy: C, r: Rs * (1 - h / 90), class: 'sm-ring' }, el));
  const [ax, ay] = pol(SEA_B - 30, 0), [bx, by] = pol(SEA_B + 30, 0);
  mk('path', { d: `M${f1(ax)},${f1(ay)}A${Rs},${Rs} 0 0 1 ${f1(bx)},${f1(by)}`, class: 'sm-sea' }, el);
  const mt = mk('text', { x: f1(C + Math.sin(SEA_B * Math.PI / 180) * (Rs - 8)), y: f1(C - Math.cos(SEA_B * Math.PI / 180) * (Rs - 8)), class: 'sm-mar' }, el); mt.textContent = 'mar';
  [['N', 0], ['L', 90], ['S', 180], ['O', 270]].forEach(([t, b]) => { const a = b * Math.PI / 180; mk('text', { x: f1(C + Math.sin(a) * (Rs + 7.5)), y: f1(C - Math.cos(a) * (Rs + 7.5)), class: 'sm-card' }, el).textContent = t; });
  const cx = L.c[0], cy = L.c[1], tr = ([px, py]) => [-(py - cy), px - cx]; // norte para cima, leste à direita
  const pts = L.pts.map(tr), k = 17 / Math.max(...pts.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
  mk('polygon', { points: pts.map(([x, y]) => f1(C + x * k) + ',' + f1(C + y * k)).join(' '), class: 'sm-lot' }, el);
  if (fr.sure) fr.edges.forEach(e => { const [x1, y1] = tr(e.a), [x2, y2] = tr(e.b); mk('line', { x1: f1(C + x1 * k), y1: f1(C + y1 * k), x2: f1(C + x2 * k), y2: f1(C + y2 * k), class: 'sm-street' }, el); });
  const path = arr => arr.map((p, i) => (i ? 'L' : 'M') + pol(p.az, p.alt).map(f1).join(',')).join('');
  mk('path', { d: path(sd.pts.filter(p => p.m <= sd.noonM)), class: 'sm-am' }, el);
  mk('path', { d: path(sd.pts.filter(p => p.m >= sd.noonM)), class: 'sm-pm' }, el);
  const now = Sun.position(simMinutes === null ? new Date() : bahiaDate(simMinutes), CONFIG.lat, CONFIG.lng);
  if (now.altitude > 0) { const [x, y] = pol(now.bearing, now.altitude); mk('circle', { cx: f1(x), cy: f1(y), r: 8, fill: 'url(#sunGlow)' }, el); mk('circle', { cx: f1(x), cy: f1(y), r: 3.2, class: 'sm-sun' }, el); }
  el.setAttribute('aria-label', `Caminho do sol hoje sobre o lote ${L.id}: nasce às ${fmtHM(sd.rise)} no ${compassFine(sd.riseAz)} e se põe às ${fmtHM(sd.set)} no ${compassFine(sd.setAz)}.`);
}
function lotSun(L) {
  const fr = frontsOf(L), sd = sunToday(), dirs = fr.sure ? fr.dirs : [];
  const txt = az => { const r = sunRel(az, dirs); return (r ? REL[r] + ', vindo' : 'Vindo') + ' do ' + compassFine(az) + '.'; };
  $('#dAM').textContent = txt(sd.am); $('#dPM').textContent = txt(sd.pm);
  $('#dKeyStreet').hidden = !fr.sure;
  drawSunMap(L, fr, sd);
  const w = windLine(), we = $('#dWind'); we.hidden = !w; we.textContent = w;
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
  $('#dPortrait').textContent = portraitOf(L);
  lotSun(L);
  const nota = NOTAS[L.id] || NOTAS[L.q]; $('#dStory').hidden = !nota; if (nota) $('#dStoryText').textContent = nota;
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
  // rascunho só nesta aba (sessionStorage): volta se o celular descartar a aba ou a página recarregar
  const form = $('#visitForm'), DKEY = 'ja_visita', FIELDS = ['nome', 'tel', 'lote', 'dia', 'periodo'];
  let tSave, sent = false;
  try {
    const d = JSON.parse(sessionStorage.getItem(DKEY) || 'null');
    if (d && (d.nome || d.tel)) {
      FIELDS.forEach(k => { const el = form.elements[k], v = d[k]; if (!el || typeof v !== 'string' || !v) return;
        if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === v)) return;
        if (k === 'dia' && v < iso) return;
        el.value = v; });
      $('#visitHint').textContent = 'Recuperamos o que você estava preenchendo.';
    }
  } catch {}
  const saveDraft = () => { clearTimeout(tSave); if (sent) return; try { const d = {}; FIELDS.forEach(k => d[k] = String(form.elements[k].value || '').slice(0, 80)); sessionStorage.setItem(DKEY, JSON.stringify(d)); } catch {} };
  form.addEventListener('input', () => { sent = false; clearTimeout(tSave); tSave = setTimeout(saveDraft, 500); });
  form.addEventListener('change', () => { sent = false; saveDraft(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveDraft(); });
  addEventListener('pagehide', saveDraft);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(e.target), nome = (f.get('nome') || '').trim(), tel = (f.get('tel') || '').trim(), dia = f.get('dia'), err = $('#formErr');
    const digits = tel.replace(/\D/g, '');
    if (nome.length < 2) return err.textContent = 'Coloque seu nome.';
    if (digits.length < 10 || digits.length > 13) return err.textContent = 'Confira o número de WhatsApp com DDD.';
    if (!dia || dia < iso) return err.textContent = 'Escolha um dia a partir de hoje.';
    err.textContent = '';
    const [y, m, d] = dia.split('-'), lote = f.get('lote');
    const txt = `Olá! Quero agendar uma visita ao Residencial Jardim Atlântico.\nNome: ${nome}\nWhatsApp: ${tel}\nLote de interesse: ${lote ? lote + ' (' + nf.format(byId[lote].a) + ' m²)' : 'ainda não sei, quero ver alguns'}\nDia: ${d}/${m}/${y}, período da ${String(f.get('periodo')).toLowerCase()}.`;
    sent = true; clearTimeout(tSave); try { sessionStorage.removeItem(DKEY); } catch {}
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
initVooNight(); initMini(); initHero(); initWa(); initCounters();
buildMap(); initWash(); initPanZoom(); initMapUI(); paint(); initVisit(); initPanel();
caps.forEach(c => { const h = c.querySelector('h2'); const words = h.textContent.split(' ');
  h.setAttribute('aria-label', h.textContent); h.textContent = '';
  words.forEach((w, i) => { const o = document.createElement('span'); o.className = 'w'; o.setAttribute('aria-hidden', 'true'); const s = document.createElement('span'); s.textContent = w; s.style.transitionDelay = (i * .07) + 's'; o.appendChild(s); h.appendChild(o); if (i < words.length - 1) h.appendChild(document.createTextNode(' ')); }); });
addEventListener('scroll', onScroll, { passive: true }); onScroll();
loadWeather(); setInterval(() => { if (!document.hidden) loadWeather(); }, WX_TTL + 3e4);
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (simMinutes === null) updateClock(); loadWeather(); });
})();
