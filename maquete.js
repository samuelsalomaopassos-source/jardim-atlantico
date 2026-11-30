/* Maquete 3D do Residencial Jardim Atlântico
   Geometria real da planta oficial (ruas, quadras, lotes, orla), luz do sol de Mucuri
   e passeio de câmera guiado pelo scroll. */
import * as THREE from 'three';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from './vendor/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';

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
let PR = Math.min(devicePixelRatio, mobile ? 1 : 1.25), PR_MIN = mobile ? .7 : .8;
renderer.setPixelRatio(PR);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // sombras só recalculadas quando o sol muda

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 2, 9000);

/* ---------- pós-processamento: brilho + efeito miniatura (tilt-shift) ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = mobile ? null : new UnrealBloomPass(new THREE.Vector2(512, 512), .42, .5, .86);
if (bloom) composer.addPass(bloom);
const TiltShift = { uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(1, 1) }, uFocus: { value: .55 }, uRange: { value: .14 }, uAmt: { value: 3.2 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir, uRes; uniform float uFocus, uRange, uAmt; varying vec2 vUv;
    void main(){
      float m = smoothstep(uRange, uRange + .38, abs(vUv.y - uFocus));
      vec2 st = uDir / uRes * uAmt * m;
      vec4 c = texture2D(tDiffuse, vUv) * .2270;
      c += (texture2D(tDiffuse, vUv + st * 1.3846) + texture2D(tDiffuse, vUv - st * 1.3846)) * .3162;
      c += (texture2D(tDiffuse, vUv + st * 3.2308) + texture2D(tDiffuse, vUv - st * 3.2308)) * .0703;
      gl_FragColor = c;
    }` };
const tsH = new ShaderPass(TiltShift), tsV = new ShaderPass(TiltShift); tsV.uniforms.uDir.value.set(0, 1);
composer.addPass(tsH); composer.addPass(tsV);
composer.addPass(new OutputPass());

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
scene.fog = new THREE.FogExp2(0xdcecf3, 0.00021);

/* ---------- luzes ---------- */
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b6447, .9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(mobile ? 1024 : 1536, mobile ? 1024 : 1536);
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
function noiseTex(cols, n = 512, blobs = 2600) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = cols[0]; g.fillRect(0, 0, n, n);
  for (let i = 0; i < blobs; i++) { const x = rnd() * n, y = rnd() * n, r = 2 + rnd() * (i < 200 ? 60 : 10);
    g.globalAlpha = .08 + rnd() * .22; g.fillStyle = cols[1 + Math.floor(rnd() * (cols.length - 1))];
    for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const texLand = noiseTex(['#8a9154', '#6f7c43', '#a3a066', '#5e7038', '#b3a777', '#7d8a4a']); texLand.repeat.set(1 / 90, 1 / 90);
const texGrass = noiseTex(['#97aa5c', '#87a052', '#a9b86c', '#7f9549', '#b4bf78']); texGrass.repeat.set(1 / 45, 1 / 45);
const texSand = noiseTex(['#e7d2a4', '#efdcb4', '#dcc596', '#f3e4c2'], 256, 900); texSand.repeat.set(1 / 30, 1 / 30);
const matLand = new THREE.MeshStandardMaterial({ map: texLand, roughness: 1 });
const matSand = new THREE.MeshStandardMaterial({ map: texSand, roughness: .95 });
const quad = (o1, o2, a1 = -4000, a2 = 4000) => { const s = new THREE.Shape(); [[a1, o1], [a2, o1], [a2, o2], [a1, o2]].forEach(([a, o], i) => { const [x, z] = AC(a, o); i ? s.lineTo(x, -z) : s.moveTo(x, -z); }); return s; };
{ const g = new THREE.ShapeGeometry(quad(-5000, 0)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, matLand); m.receiveShadow = true; scene.add(m); }
{ const g = new THREE.ShapeGeometry(quad(-1, SAND + 1)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, matSand); m.position.y = .04; m.receiveShadow = true; scene.add(m); }

/* ---------- mar ---------- */
const seaU = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff2d8') },
  uDeep: { value: new THREE.Color('#1f5a62') }, uShallow: { value: new THREE.Color('#4f9a8f') }, uSky: { value: new THREE.Color('#bcd8e8') },
  uLight: { value: 1 }, uS0: { value: new THREE.Vector2(S0x, S0z) }, uN: { value: new THREE.Vector2(NV[0], NV[1]) }, uEdge: { value: SAND },
  uFog: { value: new THREE.Color('#dcecf3') }, uDens: { value: 0.00021 },
};
{
  const g = new THREE.PlaneGeometry(14000, 14000, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: seaU,
    vertexShader: `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uLight, uEdge, uDens; uniform vec3 uSun, uSunCol, uDeep, uShallow, uSky, uFog; uniform vec2 uS0, uN; varying vec3 vW; varying float vD;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0., w = .5; for (int i = 0; i < 3; i++) { s += vn(p) * w; p = p * 2.03 + 17.1; w *= .5; } return s; }
      void main(){
        vec2 p = vW.xz; vec2 t = vec2(-uN.y, uN.x);
        float d = dot(p - uS0, uN) - uEdge;
        float a = dot(p, uN), b = dot(p, t);
        vec2 q = vec2(a * .9, b) * .045;
        float e = .35;
        vec2 fl = vec2(uTime * .09, uTime * .05);
        float h0 = fbm(q + fl), hx = fbm(q + vec2(e, 0.) + fl), hy = fbm(q + vec2(0., e) + fl);
        vec2 g = vec2(hx - h0, hy - h0) / e;
        vec2 sl = (uN * g.x + t * g.y) * .22 + uN * cos(a * .045 - uTime * .9) * .025;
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
        float br = vn(vec2(b * .06, uTime * .2)) * .8 + vn(vec2(b * .21, d * .1 - uTime * .4)) * .4;
        float sw = (1. - smoothstep(0., 4. + 5. * vn(vec2(b * .03, uTime * .35)), d)) * smoothstep(.15, .5, br + .2);
        float band = smoothstep(.86, 1., sin(d * .14 - uTime * .95 + vn(vec2(b * .02, 3.)) * 4.)) * (1. - smoothstep(6., 95., d)) * smoothstep(.35, .75, br);
        float foam = max(sw, band * .75) * step(-3., d);
        col = mix(col, vec3(.96, .97, .95) * max(uLight, .25), foam * .85);
        col = mix(col, uFog, 1. - exp(-pow(uDens * vD, 2.)));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`
  }));
  m.position.y = -.35; scene.add(m);
}

/* ---------- ruas e quadras (geometria real) ---------- */
const matRoad = new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: .92 });
const matBlock = new THREE.MeshStandardMaterial({ map: texGrass, roughness: 1 });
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
const lotGroup = new THREE.Group(); scene.add(lotGroup); const lotAnim = [];
const matLot = new THREE.MeshStandardMaterial({ color: '#e4ad45', emissive: '#c7831c', emissiveIntensity: .4, roughness: .45, metalness: .15 });
const LOT_H = 2.2;
const matEdge = new THREE.LineBasicMaterial({ color: '#fff3cf', transparent: true, opacity: .95 });
const lotPolys = D.lots.map(L => L.p.split(' ').map(s => s.split(',').map(Number)));
D.lots.forEach((L, i) => {
  const sh = shapeFrom(lotPolys[i]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: LOT_H, bevelEnabled: true, bevelThickness: .25, bevelSize: .35, bevelSegments: 2 }); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, matLot); m.position.y = .46; m.receiveShadow = true; m.castShadow = true; lotGroup.add(m);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), matEdge); e.position.y = .47; lotGroup.add(e);
  const [lx, lz] = toW(...L.c); lotAnim.push({ m, e, off: offshore(lx, lz) });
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

/* ---------- vegetação: geometrias ---------- */
const WIND = { value: 0 };
function addWind(mat, strength, frond) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWind = WIND;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float wph = uWind * 1.35 + ip.x * .045 + ip.z * .031;
      float wk = ${frond ? 'uv.x * uv.x' : 'max(position.y - .35, 0.)'};
      transformed.x += sin(wph) * ${strength.toFixed(3)} * wk;
      transformed.z += cos(wph * .83) * ${(strength * .6).toFixed(3)} * wk;
      ${frond ? `transformed.y += sin(wph * 1.9 + uv.x * 3.) * ${(strength * .7).toFixed(3)} * wk;` : ''}`);
  };
  return mat;
}
function merge(geos) {
  const parts = geos.map(g => g.index ? g.toNonIndexed() : g);
  const total = parts.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
  ['position', 'normal', 'color', 'uv'].forEach(n => {
    if (!parts.every(g => g.attributes[n])) return;
    const size = parts[0].attributes[n].itemSize, arr = new Float32Array(total * size); let o = 0;
    parts.forEach(g => { arr.set(g.attributes[n].array, o); o += g.attributes[n].array.length; });
    out.setAttribute(n, new THREE.BufferAttribute(arr, size));
  });
  return out;
}
function paint(g, fn) { // fn(x, y, z) -> THREE.Color
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const col = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const C = h => new THREE.Color(h);
const lerpC = (a, b, t) => a.clone().lerp(b, THREE.MathUtils.clamp(t, 0, 1));
const wob = (x, y, z) => 1 + .16 * Math.sin(x * 5.3 + y * 3.1) * Math.cos(z * 4.7 - y * 2.3) + .07 * Math.sin(x * 11.7 + z * 9.1);
// copa feita de vários volumes, mais escura embaixo e clara em cima
function canopy({ n, spread, flat, rise, dark, light, y0 }) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g0 = new THREE.IcosahedronGeometry(1, 1), g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), w = wob(x + i, y, z - i); p.setXYZ(k, x * w, y * w, z * w); }
    const r = i === 0 ? 1 : .55 + rnd() * .4, ang = rnd() * 6.283, d = i === 0 ? 0 : spread * (.5 + rnd() * .5);
    g.scale(r, r * flat, r); g.translate(Math.cos(ang) * d, y0 + (i === 0 ? 0 : (rnd() - .3) * rise), Math.sin(ang) * d);
    parts.push(g);
  }
  const m = merge(parts); m.computeVertexNormals();
  let lo = 1e9, hi = -1e9; const p = m.attributes.position; for (let k = 0; k < p.count; k++) { lo = Math.min(lo, p.getY(k)); hi = Math.max(hi, p.getY(k)); }
  const D0 = C(dark), L0 = C(light);
  return paint(m, (x, y) => lerpC(D0, L0, Math.pow((y - lo) / (hi - lo), .85)));
}
function trunk(r0, r1, h, col) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 6, 1); g.translate(0, h / 2, 0);
  return paint(g.toNonIndexed(), () => C(col));
}
const treeGeos = [
  merge([trunk(.11, .07, .55, '#5b4a36'), canopy({ n: 6, spread: .62, flat: .82, rise: .45, dark: '#2f4a24', light: '#6f9244', y0: 1 })]),      // copa redonda
  merge([trunk(.09, .06, .8, '#66533c'), canopy({ n: 7, spread: .95, flat: .5, rise: .2, dark: '#34502a', light: '#7c9a4a', y0: 1.05 })]),     // amendoeira (copa larga)
  merge([trunk(.08, .05, .5, '#5b4a36'), canopy({ n: 4, spread: .35, flat: 1.35, rise: .9, dark: '#2a4221', light: '#5f8239', y0: 1.15 })]),    // alta e estreita
];
treeGeos.forEach(g => g.computeVertexNormals());
const bushGeo = canopy({ n: 6, spread: 1.05, flat: .68, rise: .3, dark: '#26401f', light: '#62803c', y0: .4 });
const treeMat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), .05, false);
const tint = () => new THREE.Color().setHSL(.0 + rnd() * .04, 0, .82 + rnd() * .3).lerp(new THREE.Color().setHSL(.12 + rnd() * .1, .35, .75), .25);

/* ---------- restinga ---------- */
{
  const nB = mobile ? 500 : 1000;
  const bush = new THREE.InstancedMesh(bushGeo, treeMat, nB);
  for (let i = 0; i < nB; i++) {
    const a = (rnd() - .5) * 2600, o = -Math.pow(rnd(), .8) * 62 - 3, [x, z] = AC(a, o), s = (rnd() < .15 ? 4.5 : 2.2) + rnd() * 3.2;
    o3.position.set(x, 0, z); o3.rotation.set(0, rnd() * 6.283, 0); o3.scale.set(s * (1.1 + rnd() * .5), s * (.7 + rnd() * .4), s * (1.1 + rnd() * .5)); o3.updateMatrix();
    bush.setMatrixAt(i, o3.matrix); bush.setColorAt(i, tint());
  }
  bush.castShadow = bush.receiveShadow = true; scene.add(bush);
}

/* ---------- coqueiros ---------- */
{
  const nP = mobile ? 100 : 200;
  // tronco curvo com anéis
  const tg = new THREE.CylinderGeometry(.15, .25, 1, 7, 12); tg.translate(0, .5, 0);
  { const p = tg.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setX(k, p.getX(k) + .16 * y * y); } }
  const trunkG = paint(tg.toNonIndexed(), (x, y) => (Math.floor(y * 26) % 2 ? C('#8b7656') : C('#9e8a68')).lerp(C('#6d5c43'), 1 - y));
  trunkG.computeVertexNormals();
  // folha: lâmina comprida, afinando, caindo em arco e dobrada em V
  const fg = new THREE.PlaneGeometry(1, .26, 12, 2); fg.translate(.5, 0, 0); fg.rotateX(-Math.PI / 2);
  { const p = fg.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getX(k), zz = p.getZ(k), tap = Math.pow(1 - u, .55) * Math.min(1, u / .07);
      p.setZ(k, zz * tap); p.setY(k, -.62 * u * u + Math.abs(zz * tap) * .45 + .06 * u); } }
  const frondG = paint(fg.toNonIndexed(), (x) => lerpC(C('#4d7130'), C('#93b154'), x));
  frondG.computeVertexNormals();
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), nP);
  const FPER = 11, fronds = new THREE.InstancedMesh(frondG, addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide, flatShading: true }), .09, true), nP * FPER);
  const nuts = new THREE.InstancedMesh(new THREE.SphereGeometry(.28, 6, 5), new THREE.MeshStandardMaterial({ color: '#6b5a2a', roughness: .8 }), nP * 3);
  const top = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), sc = new THREE.Vector3(), mtx = new THREE.Matrix4();
  let fi = 0, ni = 0;
  for (let i = 0; i < nP; i++) {
    let x, z;
    if (i < nP * .45) { const a = (rnd() - .5) * 1500, o = -rnd() * 70 - 8; [x, z] = AC(a, o); }
    else { const s = spots[Math.floor(rnd() * spots.length)]; [x, z] = toW(s.px + (rnd() - .5) * 8, s.py + (rnd() < .5 ? -4.5 : 4.5)); }
    const h = 9 + rnd() * 8, yaw = rnd() * 6.283, tw = 1.1 + rnd() * .3;
    o3.position.set(x, .4, z); o3.rotation.set(0, yaw, (rnd() - .5) * .12); o3.scale.set(tw, h, tw); o3.updateMatrix(); trunks.setMatrixAt(i, o3.matrix);
    top.set(.16, 1, 0).applyMatrix4(o3.matrix);
    for (let f = 0; f < FPER; f++) {
      const young = f >= FPER - 3, L = (young ? 2.8 : 4.6) + rnd() * 1.8;
      e.set(0, yaw + f * 2.39996 + rnd() * .3, young ? .85 + rnd() * .3 : .12 + rnd() * .38);
      q.setFromEuler(e); sc.set(L, L, L); mtx.compose(top, q, sc); fronds.setMatrixAt(fi++, mtx);
    }
    for (let c = 0; c < 3; c++) { const an = rnd() * 6.283; mtx.makeTranslation(top.x + Math.cos(an) * .35, top.y - .35, top.z + Math.sin(an) * .35); nuts.setMatrixAt(ni++, mtx); }
  }
  trunks.castShadow = fronds.castShadow = true; fronds.receiveShadow = true;
  scene.add(trunks, fronds, nuts);
}

/* ---------- mata ao redor e árvores dos jardins ---------- */
{
  const outerP = R[0];
  const nT = mobile ? 700 : 1600;
  const meshes = treeGeos.map(g => new THREE.InstancedMesh(g, treeMat, nT)), cnt = [0, 0, 0];
  const put = (x, z, s, kind) => {
    const m = meshes[kind]; if (cnt[kind] >= nT) return;
    o3.position.set(x, 0, z); o3.rotation.set(0, rnd() * 6.283, 0); o3.scale.set(s * (.9 + rnd() * .25), s * (.85 + rnd() * .35), s * (.9 + rnd() * .25)); o3.updateMatrix();
    m.setMatrixAt(cnt[kind], o3.matrix); m.setColorAt(cnt[kind], tint()); cnt[kind]++;
  };
  const centers = []; for (let i = 0; i < 70; i++) centers.push([(rnd() - .5) * 3600, -260 - rnd() * 1700, 60 + rnd() * 200]);
  let k = 0, guard = 0;
  while (k < nT && guard++ < nT * 6) {
    const c = centers[Math.floor(rnd() * centers.length)], ang = rnd() * 6.283, r = Math.sqrt(rnd()) * c[2];
    const a = c[0] + Math.cos(ang) * r, o = c[1] + Math.sin(ang) * r; if (o > -90) continue;
    const [x, z] = AC(a, o), px = x / M + CX, py = z / M + CY;
    if (inPoly(px, py, outerP)) continue;
    const kind = rnd() < .5 ? 0 : rnd() < .6 ? 1 : 2;
    put(x, z, 6 + rnd() * 6, kind); k++;
  }
  // árvores nos quintais
  for (let i = 0; i < (mobile ? 60 : 140); i++) {
    const s = spots[Math.floor(rnd() * spots.length)], [x, z] = toW(s.px + (rnd() - .5) * 7, s.py + (s.face ? -1 : 1) * (5 + rnd() * 2));
    put(x, z, 3.6 + rnd() * 2.4, rnd() < .6 ? 1 : 0);
  }
  meshes.forEach((m, i) => { m.count = cnt[i]; m.castShadow = m.receiveShadow = true; scene.add(m); });
}

/* ---------- gaivotas ---------- */
const birds = [];
{
  const wingG = new THREE.BufferGeometry(); wingG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.35, 0, 0, .35, 1.7, .1, 0], 3)); wingG.computeVertexNormals();
  const bm = new THREE.MeshBasicMaterial({ color: '#f4f1ea', side: THREE.DoubleSide, fog: true });
  for (let i = 0; i < (mobile ? 8 : 14); i++) {
    const b = new THREE.Group(), l = new THREE.Mesh(wingG, bm), r = new THREE.Mesh(wingG, bm); r.scale.x = -1;
    const body = new THREE.Mesh(new THREE.ConeGeometry(.18, 1, 4), bm); body.rotation.z = -Math.PI / 2;
    b.add(l, r, body); b.scale.setScalar(1.3 + rnd() * .5); scene.add(b);
    birds.push({ b, l, r, a: (rnd() - .5) * 1400, o: 10 + rnd() * 70, h: 22 + rnd() * 26, sp: 9 + rnd() * 5, ph: rnd() * 6 });
  }
}

/* ---------- luzes das casas (noite) e partículas douradas ---------- */
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,200,110,.85)'); gr.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const winGeo = new THREE.BufferGeometry(); winGeo.setAttribute('position', new THREE.Float32BufferAttribute(windowPts, 3));
const winMat = new THREE.PointsMaterial({ map: dot, size: 26, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true, fog: false });
scene.add(new THREE.Points(winGeo, winMat));
const NP = mobile ? 220 : 450, mp = new Float32Array(NP * 3), mseed = new Float32Array(NP);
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
window.JA3D = { setTime: d => { setTime(d); renderer.shadowMap.needsUpdate = true; } };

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
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  if (bloom) bloom.resolution.set(w / 2, h / 2);
  const pr = renderer.getPixelRatio(); [tsH, tsV].forEach(p => p.uniforms.uRes.value.set(w * pr, h * pr));
}
let visible = false, last = performance.now(), riseStart = null, fAvg = .016, fN = 0, shadowAfterRise = false;
new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = performance.now(); requestAnimationFrame(loop); } }, { rootMargin: '60px' }).observe(section);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function loop(now) {
  if (!visible) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  readScroll();
  progS += (prog - progS) * (reduced ? 1 : Math.min(1, dt * 3.4));
  placeCamera(progS);
  if (!reduced) { // câmera respirando (leve movimento de drone parado)
    const tt = now / 1000, amp = camera.position.y * .012 * (1 - THREE.MathUtils.smoothstep(progS, .8, 1));
    camera.position.x += Math.sin(tt * .31) * amp * 2; camera.position.z += Math.cos(tt * .23) * amp * 2; camera.position.y += Math.sin(tt * .47) * amp;
  }
  // lotes sobem do chão em onda, do mar para a terra
  if (riseStart === null && section.getBoundingClientRect().top < innerHeight * .25) riseStart = now;
  const rt = riseStart === null ? -1 : (now - riseStart) / 1000;
  lotAnim.forEach(L => { const k = reduced ? 1 : THREE.MathUtils.clamp((rt - .25 - (-L.off) * .0022) / .9, 0, 1); const s = k === 1 ? 1 : Math.max(.001, 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2)); L.m.scale.y = s; L.e.scale.y = s; L.m.visible = L.e.visible = k > 0; });
  if (!shadowAfterRise && rt > 3.2) { shadowAfterRise = true; renderer.shadowMap.needsUpdate = true; }
  // gaivotas
  birds.forEach(B => { B.a += B.sp * dt; if (B.a > 900) B.a = -900; const [x, z] = AC(B.a, B.o + Math.sin(now / 2400 + B.ph) * 12); B.b.position.set(x, B.h + Math.sin(now / 1500 + B.ph) * 2, z); B.b.rotation.y = -Math.atan2(CV[1], CV[0]); const f = Math.sin(now / 140 + B.ph * 5) * .55; B.l.rotation.x = 0; B.l.rotation.z = f; B.r.rotation.z = -f; });
  // efeito miniatura mais forte nos voos baixos, suave na vista de cima
  const tsA = THREE.MathUtils.lerp(mobile ? 2.2 : 3.4, .6, THREE.MathUtils.smoothstep(progS, .75, 1));
  tsH.uniforms.uAmt.value = tsV.uniforms.uAmt.value = tsA;
  seaU.uTime.value = now / 1000; WIND.value = now / 1000;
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
  composer.render();
  // qualidade adaptativa: se o aparelho não segura, reduz a resolução
  fAvg = fAvg * .95 + dt * .05; fN++;
  if (fN > 45 && fAvg > .028 && PR > PR_MIN) { PR = Math.max(PR_MIN, PR - .15); renderer.setPixelRatio(PR); resize(); fN = 0; }
  requestAnimationFrame(loop);
}
addEventListener('resize', resize); resize();
setTime(X.currentDate ? X.currentDate() : new Date()); renderer.shadowMap.needsUpdate = true;
placeCamera(0); composer.render();
section.classList.add('ready');
