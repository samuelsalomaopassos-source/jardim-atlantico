/* Maquete 3D do Residencial Jardim Atlântico
   Geometria real da planta oficial (ruas, quadras, lotes, orla), luz do sol de Mucuri
   e passeio de câmera guiado pelo scroll. */
import * as THREE from './vendor/three.module.min.js';

const D = window.JA, X = window.JAX;
const section = document.getElementById('maquete');
const canvas = document.getElementById('mq');
if (!section || !canvas || !D || !X) throw new Error('maquete: faltam dados');

const M = D.mpp; // metros por ponto da planta
let CX = 0, CY = 0;
D.lots.forEach(L => { CX += L.c[0]; CY += L.c[1]; }); CX /= D.lots.length; CY /= D.lots.length;
const toW = (px, py) => [(px - CX) * M, (py - CY) * M];          // planta -> mundo (x, z)
const [S0x, S0z] = toW(...D.coast[0]), [S1x, S1z] = toW(...D.coast[1]);
const cl = Math.hypot(S1x - S0x, S1z - S0z);
const CV = [(S1x - S0x) / cl, (S1z - S0z) / cl];                    // direção da orla
const NV = [D.nrm[0], D.nrm[1]];                                     // para o mar
const SAND = 40;                                                     // m de areia até a água
const AC = (a, o) => [S0x + CV[0] * (a + cl / 2) + NV[0] * o, S0z + CV[1] * (a + cl / 2) + NV[1] * o]; // along/offshore a partir do meio da orla
const offshore = (x, z) => (x - S0x) * NV[0] + (z - S0z) * NV[1];

/* ---------- renderer ---------- */
const mobile = matchMedia('(max-width: 760px)').matches;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
} catch (e) { section.classList.add('no-webgl'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 2, 9000);

/* ---------- céu ---------- */
const skyU = { top: { value: new THREE.Color('#5d97d6') }, hor: { value: new THREE.Color('#dcecf3') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: .4 }, stars: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform float glow; uniform float stars; varying vec3 vDir;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main(){
      float h = vDir.y;
      vec3 c = mix(hor, top, smoothstep(-.02, .55, h));
      c = mix(c, hor * .55, smoothstep(0., -.25, h));
      float s = max(dot(vDir, sunDir), 0.);
      c += vec3(1., .78, .5) * (pow(s, 7.) * glow * .55 + pow(s, 900.) * 6.);
      vec2 g = floor(vec2(atan(vDir.z, vDir.x) * 260., h * 260.));
      float st = step(.9965, h21(g)) * smoothstep(.05, .4, h);
      c += vec3(st) * stars;
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`
}));
scene.add(sky);
scene.fog = new THREE.Fog(0xdcecf3, 900, 5200);

/* ---------- luzes ---------- */
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b6447, .9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
const sc = sun.shadow.camera; sc.left = -650; sc.right = 650; sc.top = 650; sc.bottom = -650; sc.near = 10; sc.far = 3000;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = .6;
scene.add(sun); scene.add(sun.target);

/* ---------- utilidades de forma ---------- */
const shapeFrom = pts => { const s = new THREE.Shape(); pts.forEach(([px, py], i) => { const [x, z] = toW(px, py); i ? s.lineTo(x, -z) : s.moveTo(x, -z); }); s.closePath(); return s; };
const pathFrom = pts => { const s = new THREE.Path(); pts.forEach(([px, py], i) => { const [x, z] = toW(px, py); i ? s.lineTo(x, -z) : s.moveTo(x, -z); }); s.closePath(); return s; };
const extrude = (shape, depth, mat, y = 0) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 }); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; scene.add(m); return m; };
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- chão, areia e restinga ---------- */
const matLand = new THREE.MeshStandardMaterial({ color: '#8e9459', roughness: 1 });
const matSand = new THREE.MeshStandardMaterial({ color: '#e7d2a4', roughness: .95 });
const quad = (o1, o2, a1 = -4000, a2 = 4000) => { const s = new THREE.Shape(); [[a1, o1], [a2, o1], [a2, o2], [a1, o2]].forEach(([a, o], i) => { const [x, z] = AC(a, o); i ? s.lineTo(x, -z) : s.moveTo(x, -z); }); return s; };
{ const g = new THREE.ShapeGeometry(quad(-5000, 0)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, matLand); m.receiveShadow = true; scene.add(m); }
{ const g = new THREE.ShapeGeometry(quad(-1, SAND + 1)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, matSand); m.position.y = .04; m.receiveShadow = true; scene.add(m); }

/* ---------- mar ---------- */
const seaU = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff2d8') },
  uDeep: { value: new THREE.Color('#1f5a62') }, uShallow: { value: new THREE.Color('#4f9a8f') }, uSky: { value: new THREE.Color('#bcd8e8') },
  uLight: { value: 1 }, uS0: { value: new THREE.Vector2(S0x, S0z) }, uN: { value: new THREE.Vector2(NV[0], NV[1]) }, uEdge: { value: SAND },
  uFog: { value: new THREE.Color('#dcecf3') }, uFogN: { value: 900 }, uFogF: { value: 5200 },
};
{
  const g = new THREE.PlaneGeometry(14000, 14000, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: seaU,
    vertexShader: `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uLight, uEdge, uFogN, uFogF; uniform vec3 uSun, uSunCol, uDeep, uShallow, uSky, uFog; uniform vec2 uS0, uN; varying vec3 vW; varying float vD;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 p = vW.xz; vec2 t = vec2(-uN.y, uN.x);
        float d = dot(p - uS0, uN) - uEdge;
        float a = dot(p, uN), b = dot(p, t);
        vec2 sl = vec2(0.);
        sl += uN * cos(a * .07 - uTime * 1.3) * .09;
        sl += normalize(uN + t * .6) * cos(dot(p, normalize(uN + t * .6)) * .19 - uTime * 2.2) * .05;
        sl += t * cos(b * .043 + a * .02 + uTime * .7) * .05;
        sl += vec2(cos(p.x * .61 + uTime * 3.1), sin(p.y * .57 - uTime * 2.7)) * .025;
        vec3 n = normalize(vec3(-sl.x, 1., -sl.y));
        vec3 v = normalize(cameraPosition - vW);
        float fr = pow(1. - max(dot(n, v), 0.), 4.);
        vec3 col = mix(uShallow, uDeep, smoothstep(0., 320., d));
        col = mix(col, uSky, clamp(fr * .85, 0., .85));
        float sunUp = smoothstep(-.05, .08, uSun.y);
        float sp = pow(max(dot(reflect(-uSun, n), v), 0.), 180.);
        float gl = step(.985, h21(floor(p * .9) + floor(uTime * 6.))) * pow(max(dot(reflect(-uSun, n), v), 0.), 30.);
        col += uSunCol * (sp * 3. + gl * 2.5) * sunUp;
        col *= uLight;
        float sw = 1. - smoothstep(0., 5. + 4. * sin(uTime * .55 + b * .015), d);
        float band = smoothstep(.82, 1., sin(d * .16 - uTime * 1.05 + sin(b * .025) * 1.6)) * (1. - smoothstep(8., 110., d));
        float foam = max(sw, band * .75) * step(-3., d);
        col = mix(col, vec3(.96, .97, .95) * max(uLight, .25), foam * .85);
        col = mix(col, uFog, smoothstep(uFogN, uFogF, vD));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`
  }));
  m.position.y = -.35; scene.add(m);
}

/* ---------- ruas e quadras (geometria real) ---------- */
const matRoad = new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: .92 });
const matBlock = new THREE.MeshStandardMaterial({ color: '#98ab5e', roughness: 1 });
const matCurb = new THREE.MeshStandardMaterial({ color: '#efe9dd', roughness: .9 });
const R = D.roads; // [0] contorno externo, [1..] quadras (buracos)
{
  const outer = shapeFrom(R[0]); R.slice(1).forEach(h => outer.holes.push(pathFrom(h)));
  extrude(outer, .12, matRoad);
  R.slice(1).forEach(h => { extrude(shapeFrom(h), .45, matBlock); });
  // meio-fio
  R.slice(1).forEach(h => {
    const pts = h.map(([px, py]) => { const [x, z] = toW(px, py); return new THREE.Vector3(x, .5, z); });
    pts.push(pts[0].clone());
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#f4efe4', transparent: true, opacity: .75 }));
    scene.add(line);
  });
}
// faixa da quadra U (entre a avenida e a restinga)
const U = D.lots.filter(L => L.q === 'U').sort((a, b) => b.l - a.l); // 36 ... 4
{
  const strip = new THREE.Shape();
  const ends = [U[0], U[U.length - 1]];
  const [a0] = [(() => { const [x, z] = toW(...ends[0].c); return [x, z]; })()];
  const [a1] = [(() => { const [x, z] = toW(...ends[1].c); return [x, z]; })()];
  const ext = 70;
  const along = (p, k) => [p[0] + CV[0] * k, p[1] + CV[1] * k];
  const off = (p, k) => [p[0] + NV[0] * k, p[1] + NV[1] * k];
  const s0 = along(a0, -ext), s1 = along(a1, ext * 2.2);
  [off(s0, -24), off(s1, -24), off(s1, 22), off(s0, 22)].forEach(([x, z], i) => i ? strip.lineTo(x, -z) : strip.moveTo(x, -z));
  extrude(strip, .45, matBlock);
}

/* ---------- lotes disponíveis ---------- */
const lotGroup = new THREE.Group(); scene.add(lotGroup);
const matLot = new THREE.MeshStandardMaterial({ color: '#e4ad45', emissive: '#c7831c', emissiveIntensity: .4, roughness: .5, metalness: .1 });
const matEdge = new THREE.LineBasicMaterial({ color: '#fff3cf', transparent: true, opacity: .95 });
const lotPolys = D.lots.map(L => L.p.split(' ').map(s => s.split(',').map(Number)));
D.lots.forEach((L, i) => {
  const sh = shapeFrom(lotPolys[i]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: .9, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, matLot); m.position.y = .46; m.receiveShadow = true; lotGroup.add(m);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), matEdge); e.position.y = .47; lotGroup.add(e);
});

/* ---------- casas (procedurais nas quadras, fora dos lotes livres) ---------- */
const spots = [];
const freeNear = (px, py) => lotPolys.some((P, i) => inPoly(px, py, P) || Math.hypot(D.lots[i].c[0] - px, D.lots[i].c[1] - py) < 5.2);
R.slice(1).forEach(P => {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; P.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  for (let x = x0 + 4; x < x1 - 3; x += 7.2) {
    // intervalos verticais dentro da quadra
    let inside = false, start = 0; const iv = [];
    for (let y = y0; y <= y1 + .5; y += .5) { const ins = inPoly(x, y, P); if (ins && !inside) { inside = true; start = y; } if (!ins && inside) { inside = false; iv.push([start, y]); } }
    iv.forEach(([a, b]) => {
      if (b - a < 11) return;
      [a + 6.2, b - 6.2].forEach((y, k) => { if (b - a < 22 && k) return; if (!inPoly(x - 3, y, P) || !inPoly(x + 3, y, P)) return; if (freeNear(x, y)) return; if (rnd() < .12) return; spots.push({ px: x + (rnd() - .5) * 1.2, py: y, face: k ? 1 : -1, rot: 0 }); });
    });
  }
});
// quadra U: posições por número de lote (36 lotes ao longo da orla)
{
  const p36 = U[0].c, p4 = U[U.length - 1].c, step = [(p4[0] - p36[0]) / 32, (p4[1] - p36[1]) / 32];
  const freeU = new Set(U.map(L => L.l));
  for (let n = 1; n <= 36; n++) {
    if (freeU.has(n)) continue;
    const px = p36[0] + step[0] * (36 - n), py = p36[1] + step[1] * (36 - n);
    if (rnd() < .1) continue;
    spots.push({ px, py, face: 0, rot: Math.atan2(CV[1], CV[0]), big: true });
  }
}
const nH = spots.length;
const bodyG = new THREE.BoxGeometry(1, 1, 1); bodyG.translate(0, .5, 0);
const roofG = new THREE.ConeGeometry(.75, 1, 4, 1); roofG.rotateY(Math.PI / 4); roofG.translate(0, .5, 0);
const poolG = new THREE.BoxGeometry(1, .2, 1);
const matBody = new THREE.MeshStandardMaterial({ color: '#f3eee4', roughness: .85, emissive: '#ffb45e', emissiveIntensity: 0 });
const matRoof = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8 });
const matPool = new THREE.MeshStandardMaterial({ color: '#58c3d6', roughness: .15, metalness: .1, emissive: '#1d7f93', emissiveIntensity: .25 });
const bodies = new THREE.InstancedMesh(bodyG, matBody, nH), roofs = new THREE.InstancedMesh(roofG, matRoof, nH), pools = new THREE.InstancedMesh(poolG, matPool, nH);
bodies.castShadow = roofs.castShadow = true; bodies.receiveShadow = roofs.receiveShadow = true;
const o3 = new THREE.Object3D(), roofCols = ['#b4532c', '#c0643a', '#a84a28', '#c96f43', '#9f4426'].map(c => new THREE.Color(c));
let nPool = 0; const windowPts = [];
spots.forEach((s, i) => {
  const [x, z] = toW(s.px, s.py);
  const w = (s.big ? 13 : 9.5) + rnd() * 3, dpt = (s.big ? 11 : 9) + rnd() * 2.5, h = 3.1 + (rnd() < .18 ? 2.8 : 0);
  o3.position.set(x, .45, z); o3.rotation.set(0, -s.rot, 0); o3.scale.set(w, h, dpt); o3.updateMatrix(); bodies.setMatrixAt(i, o3.matrix);
  o3.position.set(x, .45 + h, z); o3.scale.set(w * 1.18, 2.3 + rnd() * .8, dpt * 1.18); o3.updateMatrix(); roofs.setMatrixAt(i, o3.matrix);
  roofs.setColorAt(i, roofCols[Math.floor(rnd() * roofCols.length)]);
  windowPts.push(x, .45 + h + 3.2, z);
  if (rnd() < .2) { const back = s.face ? -1 : 1, dz = s.big ? 0 : back * 9; const dx = s.big ? 0 : 0; const [ox, oz] = s.big ? [x - NV[0] * 11, z - NV[1] * 11] : [x + dx, z + dz];
    o3.position.set(ox, .55, oz); o3.rotation.set(0, -s.rot, 0); o3.scale.set(5, 1, 3.2); o3.updateMatrix(); pools.setMatrixAt(nPool++, o3.matrix); }
});
pools.count = nPool;
scene.add(bodies, roofs, pools);

/* ---------- restinga e coqueiros ---------- */
{
  const bushG = new THREE.IcosahedronGeometry(1, 1);
  const nB = mobile ? 900 : 1600;
  const bush = new THREE.InstancedMesh(bushG, new THREE.MeshStandardMaterial({ color: '#4f6a36', roughness: 1, flatShading: true }), nB);
  const bc = ['#4a6533', '#58753b', '#3f5a2e', '#6b7f41'].map(c => new THREE.Color(c));
  for (let i = 0; i < nB; i++) {
    const a = (rnd() - .5) * 2600, o = -rnd() * 62 - 2;
    const [x, z] = AC(a, o), s = 2.2 + rnd() * 3.6;
    o3.position.set(x, s * .35, z); o3.rotation.set(rnd(), rnd() * 6, 0); o3.scale.set(s * 1.3, s * .8, s * 1.3); o3.updateMatrix();
    bush.setMatrixAt(i, o3.matrix); bush.setColorAt(i, bc[i % 4]);
  }
  bush.castShadow = true; bush.receiveShadow = true; scene.add(bush);
  // coqueiros
  const nP = mobile ? 140 : 260;
  const trunkG = new THREE.CylinderGeometry(.22, .35, 1, 5); trunkG.translate(0, .5, 0);
  const frondG = new THREE.ConeGeometry(1, .5, 7, 1, true); frondG.rotateX(Math.PI); frondG.translate(0, 0, 0);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: '#8a7656', roughness: 1 }), nP);
  const fronds = new THREE.InstancedMesh(frondG, new THREE.MeshStandardMaterial({ color: '#4c7a33', roughness: 1, side: THREE.DoubleSide, flatShading: true }), nP);
  for (let i = 0; i < nP; i++) {
    let x, z;
    if (i < nP * .45) { const a = (rnd() - .5) * 1500, o = -rnd() * 70 - 8; [x, z] = AC(a, o); }
    else { const s = spots[Math.floor(rnd() * spots.length)]; [x, z] = toW(s.px + (rnd() - .5) * 8, s.py + (rnd() < .5 ? -4.5 : 4.5)); }
    const h = 9 + rnd() * 7, lean = (rnd() - .5) * .25;
    o3.position.set(x, .4, z); o3.rotation.set(lean, rnd() * 6, lean * .6); o3.scale.set(1, h, 1); o3.updateMatrix(); trunks.setMatrixAt(i, o3.matrix);
    const top = new THREE.Vector3(0, h, 0).applyEuler(new THREE.Euler(lean, 0, lean * .6));
    o3.position.set(x + top.x, .4 + top.y, z + top.z); o3.rotation.set(0, rnd() * 6, 0); const fs = 3.6 + rnd() * 1.6; o3.scale.set(fs, fs, fs); o3.updateMatrix(); fronds.setMatrixAt(i, o3.matrix);
  }
  trunks.castShadow = fronds.castShadow = true; scene.add(trunks, fronds);
}

/* ---------- luzes das casas (noite) e partículas douradas ---------- */
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,200,110,.85)'); gr.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const winGeo = new THREE.BufferGeometry(); winGeo.setAttribute('position', new THREE.Float32BufferAttribute(windowPts, 3));
const winMat = new THREE.PointsMaterial({ map: dot, size: 26, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true, fog: false });
scene.add(new THREE.Points(winGeo, winMat));
const NP = mobile ? 380 : 800, mp = new Float32Array(NP * 3), mseed = new Float32Array(NP);
for (let i = 0; i < NP; i++) { const L = D.lots[i % D.lots.length], [x, z] = toW(L.c[0] + (rnd() - .5) * 6, L.c[1] + (rnd() - .5) * 8); mp[i * 3] = x; mp[i * 3 + 1] = rnd() * 40; mp[i * 3 + 2] = z; mseed[i] = rnd(); }
const motesGeo = new THREE.BufferGeometry(); motesGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3));
const motesMat = new THREE.PointsMaterial({ map: dot, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 });
scene.add(new THREE.Points(motesGeo, motesMat));

/* ---------- luz do dia (sincronizada com a abertura) ---------- */
const tmpC = new THREE.Color(); let lotBase = .4;
function setTime(date) {
  const pos = X.Sun.position(date, X.CONFIG.lat, X.CONFIG.lng);
  const L = X.lightAt(pos.altitude);
  const b = pos.bearing * Math.PI / 180, al = pos.altitude * Math.PI / 180;
  // planta: norte = -x, leste = -y  ->  mundo: x = planta x, z = planta y
  const dir = new THREE.Vector3(-Math.cos(b) * Math.cos(al), Math.sin(al), -Math.sin(b) * Math.cos(al)).normalize();
  const above = pos.altitude > -2;
  const d2 = above ? dir.clone() : new THREE.Vector3(-dir.x, Math.max(.35, -dir.y), -dir.z).normalize(); // à noite: luz fria da lua
  sun.position.copy(d2).multiplyScalar(1600); sun.target.position.set(0, 0, 0);
  const day = THREE.MathUtils.clamp((pos.altitude + 2) / 14, 0, 1);
  sun.intensity = above ? .4 + 2.6 * day : 1.1;
  sun.color.set(above ? (pos.altitude < 10 ? '#ffc58a' : '#fff1dc') : '#9fb4e0');
  hemi.intensity = .6 + .5 * day;
  hemi.color.setRGB(L.top[0] / 255, L.top[1] / 255, L.top[2] / 255, THREE.SRGBColorSpace).lerp(new THREE.Color('#b9c8ea'), .55);
  skyU.top.value.setRGB(L.top[0] / 255, L.top[1] / 255, L.top[2] / 255, THREE.SRGBColorSpace);
  skyU.hor.value.setRGB(L.hor[0] / 255, L.hor[1] / 255, L.hor[2] / 255, THREE.SRGBColorSpace);
  skyU.sunDir.value.copy(dir); skyU.glow.value = THREE.MathUtils.clamp(1.1 - Math.abs(pos.altitude - 3) / 18, .15, 1.1); skyU.stars.value = L.stars;
  scene.fog.color.copy(skyU.hor.value); seaU.uFog.value.copy(skyU.hor.value);
  seaU.uSun.value.copy(dir); seaU.uSky.value.copy(skyU.hor.value).lerp(skyU.top.value, .35);
  seaU.uLight.value = .32 + .68 * day; seaU.uSunCol.value.set(pos.altitude < 10 ? '#ffc27a' : '#fff4dd');
  const night = L.lights;
  matBody.emissiveIntensity = night * .32; winMat.opacity = night;
  lotBase = .32 + night * 1.1;
  renderer.toneMappingExposure = 1.15 + .1 * day + .35 * night;
}
window.JA3D = { setTime };

/* ---------- câmera: passeio pelo scroll ---------- */
const V = (a, o, h) => { const [x, z] = AC(a, o); return new THREE.Vector3(x, h, z); };
// centro dos lotes em along/offshore
const cOff = offshore(0, 0), cAlong = (0 - S0x) * CV[0] + (0 - S0z) * CV[1] - cl / 2;
const KEYS = [
  { p: V(cAlong - 520, 760, 230), t: V(cAlong - 80, -120, 0), fov: 30 },
  { p: V(cAlong - 330, 120, 46), t: V(cAlong - 120, -60, 8), fov: 34 },
  { p: V(cAlong + 40, 95, 34), t: V(cAlong + 190, -40, 6), fov: 36 },
  { p: V(cAlong + 330, -40, 150), t: V(cAlong + 120, cOff - 40, 0), fov: 38 },
  { p: V(cAlong, cOff + 4, mobile ? 2300 : 1350), t: V(cAlong, cOff, 0), fov: 34, top: true },
];
const posCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.p), false, 'centripetal');
const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.t), false, 'centripetal');
const upEnd = new THREE.Vector3(NV[0], 0, NV[1]); // mar no topo da tela no fim
const UPY = new THREE.Vector3(0, 1, 0);
let prog = 0, progS = 0;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function placeCamera(p) {
  const e = ease(p);
  camera.position.copy(posCurve.getPoint(e));
  const tg = tgtCurve.getPoint(e);
  const k = THREE.MathUtils.smoothstep(p, .78, 1);
  camera.up.copy(UPY).lerp(upEnd, k).normalize();
  camera.lookAt(tg);
  const i = Math.min(KEYS.length - 2, Math.floor(e * (KEYS.length - 1))), f = e * (KEYS.length - 1) - i;
  camera.fov = THREE.MathUtils.lerp(KEYS[i].fov, KEYS[i + 1].fov, f); camera.updateProjectionMatrix();
}

/* ---------- legendas e laço ---------- */
const caps = [...section.querySelectorAll('.mq-cap')], bar = section.querySelector('.mq-bar i');
function readScroll() {
  const r = section.getBoundingClientRect(), total = section.offsetHeight - innerHeight;
  prog = THREE.MathUtils.clamp(-r.top / total, 0, 1);
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
let visible = false, last = performance.now();
new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = performance.now(); requestAnimationFrame(loop); } }, { rootMargin: '200px' }).observe(section);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function loop(now) {
  if (!visible) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  readScroll();
  progS += (prog - progS) * (reduced ? 1 : Math.min(1, dt * 6));
  placeCamera(progS);
  seaU.uTime.value = now / 1000;
  // partículas sobem e somem
  const a = motesGeo.attributes.position.array;
  for (let i = 0; i < NP; i++) { a[i * 3 + 1] += dt * (3 + mseed[i] * 5); if (a[i * 3 + 1] > 45) a[i * 3 + 1] = 0; }
  motesGeo.attributes.position.needsUpdate = true;
  motesMat.opacity = .55 + .35 * Math.sin(now / 900);
  matLot.emissiveIntensity = lotBase * (1 + .22 * Math.sin(now / 650));
  const ci = progS < .22 ? 0 : progS < .5 ? 1 : progS < .78 ? 2 : 3;
  caps.forEach((c, i) => c.classList.toggle('on', i === ci));
  if (bar) bar.style.width = (progS * 100).toFixed(1) + '%';
  section.style.setProperty('--mq-end', THREE.MathUtils.smoothstep(progS, .9, 1).toFixed(3));
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
addEventListener('resize', resize); resize();
setTime(X.currentDate ? X.currentDate() : new Date());
placeCamera(0); renderer.render(scene, camera);
section.classList.add('ready');
