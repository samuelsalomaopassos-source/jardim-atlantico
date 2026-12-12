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
// corredor da rua do passeio no chão (nada de árvore no meio do caminho da câmera)
const [sq0x, sq0z] = toW(CX - 80, CY + 39.75), [sq1x, sq1z] = toW(CX + 80, CY + 39.75);
const nearStreet = (x, z, r = 9) => { const dx = sq1x - sq0x, dz = sq1z - sq0z, L2 = dx * dx + dz * dz; const t = Math.max(0, Math.min(1, ((x - sq0x) * dx + (z - sq0z) * dz) / L2)); return Math.hypot(x - sq0x - dx * t, z - sq0z - dz * t) < r; };
const offshore = (x, z) => (x - S0x) * NV[0] + (z - S0z) * NV[1];

/* ---------- renderer ---------- */
const mobile = matchMedia('(max-width: 760px)').matches;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
} catch (e) { section.classList.add('no-webgl'); throw e; }
let PR = Math.min(devicePixelRatio, mobile ? 1 : 1.5), PR_MIN = mobile ? .7 : .8;
renderer.setPixelRatio(PR);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // sombras só recalculadas quando o sol muda

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 2, 45000);

/* ---------- pós-processamento: brilho + efeito miniatura (tilt-shift) ---------- */
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })); // 4 amostras por pixel: bordas lisas mesmo com o pós-processamento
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
const skyU = { top: { value: new THREE.Color('#5d97d6') }, hor: { value: new THREE.Color('#dcecf3') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: .4 }, stars: { value: 0 }, disc: { value: 1 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform float glow; uniform float stars; uniform float disc; varying vec3 vDir;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main(){
      float h = vDir.y;
      vec3 c = mix(hor, top, smoothstep(-.02, .55, h));
      c = mix(c, hor * .55, smoothstep(0., -.25, h));
      float s = max(dot(vDir, sunDir), 0.);
      c += vec3(1., .78, .5) * (pow(s, 7.) * glow * .55 + pow(s, 900.) * 6. * disc);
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
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
const shC = new THREE.Vector3(), sunDir = new THREE.Vector3(0, 1, 0); // centro da área de sombra e direção da luz
const sc = sun.shadow.camera; sc.left = -650; sc.right = 650; sc.top = 650; sc.bottom = -650; sc.near = 10; sc.far = 3000;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = .6;
scene.add(sun); scene.add(sun.target);

/* ---------- utilidades de forma ---------- */
const shapeFrom = pts => { const s = new THREE.Shape(); pts.forEach(([px, py], i) => { const [x, z] = toW(px, py); i ? s.lineTo(x, -z) : s.moveTo(x, -z); }); s.closePath(); return s; };
const pathFrom = pts => { const s = new THREE.Path(); pts.forEach(([px, py], i) => { const [x, z] = toW(px, py); i ? s.lineTo(x, -z) : s.moveTo(x, -z); }); s.closePath(); return s; };
const extrude = (shape, depth, mat, y = 0) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 }); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; scene.add(m); return m; };
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// sorteio separado para o tempo (nuvens e chuva), sem mudar a maquete já aprovada
let seed2 = 4242; const rnd2 = () => (seed2 = (seed2 * 16807) % 2147483647) / 2147483647;

/* ---------- sombras de nuvem no chão (andam com o vento de verdade) ---------- */
const csTex = (() => { // ruído contínuo e repetível, 256 px
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N);
  const sm = t => t * t * (3 - 2 * t), oct = [4, 8, 16, 32].map(n => ({ n, a: Float32Array.from({ length: n * n }, rnd2) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, w = .5, tw = 0;
    for (const { n, a } of oct) {
      const fx = x / N * n, fy = y / N * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy), j0 = ix % n, j1 = (ix + 1) % n, i0 = iy % n, i1 = (iy + 1) % n;
      v += ((a[i0 * n + j0] * (1 - tx) + a[i0 * n + j1] * tx) * (1 - ty) + (a[i1 * n + j0] * (1 - tx) + a[i1 * n + j1] * tx) * ty) * w; tw += w; w *= .5;
    }
    const k = (y * N + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(v / tw * 255); img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const CSU = { uCsTex: { value: csTex }, uCsOff: { value: new THREE.Vector2() }, uCsAmt: { value: 0 }, uCsThr: { value: .6 } };
const CS_GLSL = `uniform sampler2D uCsTex; uniform vec2 uCsOff; uniform float uCsAmt, uCsThr;
  float csShade(vec2 w){ float n = texture2D(uCsTex, w / 1650. + uCsOff).r * .65 + texture2D(uCsTex, w / 610. + uCsOff * 1.6 + .37).r * .35; return 1. - uCsAmt * smoothstep(uCsThr, uCsThr + .14, n); }`;
let csN = 0;
function withCS(mat) { // escurece o que estiver embaixo de uma nuvem (chão, telhados, árvores)
  const prev = mat.onBeforeCompile, key = 'cs' + (++csN);
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, CSU);
    sh.vertexShader = 'varying vec2 vCsW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 csw = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        csw = instanceMatrix * csw;
      #endif
        vCsW = (modelMatrix * csw).xz; }`);
    sh.fragmentShader = 'varying vec2 vCsW;\n' + CS_GLSL + '\n' + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.rgb *= csShade(vCsW);');
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

let aoN = 0;
function withAO(mat, { base = .62, h = 1.5, eave = false } = {}) { // oclusão de ambiente barata: a base das paredes escurece (e, nas casas, a faixa sob o beiral)
  const prev = mat.onBeforeCompile, key = 'ao' + (++aoN) + (mat.customProgramCacheKey ? String(mat.customProgramCacheKey()).slice(0, 12) : '');
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.vertexShader = (eave ? 'attribute float aEave; varying float vEave;\n' : '') + 'varying float vAoY;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vAoY = position.y;${eave ? ' vEave = aEave;' : ''}`);
    sh.fragmentShader = (eave ? 'varying float vEave;\n' : '') + 'varying float vAoY;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float ao = mix(${base.toFixed(3)}, 1., smoothstep(0., ${h.toFixed(3)}, vAoY));
        ${eave ? 'ao *= 1. - .2 * smoothstep(vEave - .9, vEave - .12, vAoY) * (1. - smoothstep(vEave + .02, vEave + .3, vAoY));' : ''}
        diffuseColor.rgb *= ao; }`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
// sorteio separado para os detalhes novos (placas, muros, jardins, postes), sem mudar a maquete já aprovada
let seed3 = 913; const rnd3 = () => (seed3 = (seed3 * 16807) % 2147483647) / 2147483647;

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
const matLand = withCS(new THREE.MeshStandardMaterial({ map: texLand, roughness: 1 }));
const matSand = withCS(new THREE.MeshStandardMaterial({ map: texSand, roughness: .95 }));
const quad = (o1, o2, a1 = -4000, a2 = 4000) => { const s = new THREE.Shape(); [[a1, o1], [a2, o1], [a2, o2], [a1, o2]].forEach(([a, o], i) => { const [x, z] = AC(a, o); i ? s.lineTo(x, -z) : s.moveTo(x, -z); }); return s; };
{ const g = new THREE.ShapeGeometry(quad(-30000, 0, -30000, 30000)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, matLand); m.receiveShadow = true; scene.add(m); }
{ const g = new THREE.ShapeGeometry(quad(-1, SAND + 1)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, matSand); m.position.y = .04; m.receiveShadow = true; scene.add(m); }

/* ---------- mar ---------- */
const seaU = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff2d8') },
  uDeep: { value: new THREE.Color('#1f5a62') }, uShallow: { value: new THREE.Color('#4f9a8f') }, uSky: { value: new THREE.Color('#bcd8e8') },
  uLight: { value: 1 }, uS0: { value: new THREE.Vector2(S0x, S0z) }, uN: { value: new THREE.Vector2(NV[0], NV[1]) }, uEdge: { value: SAND },
  uFog: { value: new THREE.Color('#dcecf3') }, uDens: { value: 0.00021 }, ...CSU,
};
{
  const g = new THREE.PlaneGeometry(60000, 60000, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: seaU,
    vertexShader: `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uLight, uEdge, uDens; uniform vec3 uSun, uSunCol, uDeep, uShallow, uSky, uFog; uniform vec2 uS0, uN; varying vec3 vW; varying float vD;
      ${CS_GLSL}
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
        col *= uLight * mix(1., csShade(p), .8);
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
const matRoad = withCS(new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: .92 }));
const matBlock = withCS(new THREE.MeshStandardMaterial({ map: texGrass, roughness: 1 }));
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
const matLot = withCS(new THREE.MeshStandardMaterial({ color: '#e4ad45', emissive: '#c7831c', emissiveIntensity: .4, roughness: .45, metalness: .15 }));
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
const HC = h => new THREE.Color(h);
/* ---------- casas: modelos com telhado de telha, beiral, janelas, varanda e mureta ---------- */
// textura de telha colonial (tons claros, tingida por instância com a cor do barro)
const tileTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const cols = 8, rows = 6, cw = 256 / cols, rh = 256 / rows;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = k * cw + (r % 2 ? cw / 2 : 0), y = r * rh;
    for (const xx of [x, x - 256]) {
      const gr = g.createLinearGradient(xx, 0, xx + cw, 0);
      gr.addColorStop(0, '#9a8b80'); gr.addColorStop(.28, '#f2ebe4'); gr.addColorStop(.55, '#ffffff'); gr.addColorStop(.85, '#c9bcb2'); gr.addColorStop(1, '#8a7b70');
      g.fillStyle = gr; g.fillRect(xx, y, cw, rh);
    }
    const sh = g.createLinearGradient(0, y + rh * .72, 0, y + rh); sh.addColorStop(0, 'rgba(60,30,20,0)'); sh.addColorStop(1, 'rgba(60,30,20,.55)');
    g.fillStyle = sh; g.fillRect(0, y + rh * .72, 256, rh * .28);
  }
  const id = g.getImageData(0, 0, 256, 256), d = id.data; // manchas de tempo nas telhas
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 26; d[i] += n; d[i + 1] += n * .9; d[i + 2] += n * .8; }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
})();
const TILE = 2.4; // metros por repetição da textura

// construtor de geometria com cor por vértice e UV
class GB {
  constructor() { this.p = []; this.c = []; this.u = []; }
  tri(a, b, c, col, ua = [0, 0], ub = [0, 0], uc = [0, 0]) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b); this.u.push(...ua, ...ub, ...uc); }
  quad(a, b, c, d, col, uv) { uv = uv || [[0, 0], [0, 0], [0, 0], [0, 0]]; this.tri(a, b, c, col, uv[0], uv[1], uv[2]); this.tri(a, c, d, col, uv[0], uv[2], uv[3]); }
  box(x0, y0, z0, x1, y1, z1, col, bottom = false) {
    const q = (a, b, c, d) => this.quad(a, b, c, d, col);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); if (bottom) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  // abertura numa fachada: face = 'f' (+z), 'b' (-z), 'r' (+x), 'l' (-x); s = posição ao longo da fachada
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.computeVertexNormals(); return g; }
}
const WHITE = HC('#ffffff'), FRAME = HC('#fbfaf6'), SOFFIT = HC('#f1ece2'), DOOR = HC('#7a4f31'), GARAGE = HC('#cfcac0'), PLINTH = HC('#b9b2a6'), FLOOR = HC('#d9cdb8'), RAIL = HC('#f7f5f0');
// coloca um retângulo vertical na fachada, deslocado "off" para fora da parede
function onFace(B, f, W, D, s, y0, w, h, off, col) {
  const hw = w / 2;
  if (f === 'f') B.quad([s - hw, y0, D / 2 + off], [s + hw, y0, D / 2 + off], [s + hw, y0 + h, D / 2 + off], [s - hw, y0 + h, D / 2 + off], col);
  if (f === 'b') B.quad([s + hw, y0, -D / 2 - off], [s - hw, y0, -D / 2 - off], [s - hw, y0 + h, -D / 2 - off], [s + hw, y0 + h, -D / 2 - off], col);
  if (f === 'r') B.quad([W / 2 + off, y0, s + hw], [W / 2 + off, y0, s - hw], [W / 2 + off, y0 + h, s - hw], [W / 2 + off, y0 + h, s + hw], col);
  if (f === 'l') B.quad([-W / 2 - off, y0, s - hw], [-W / 2 - off, y0, s + hw], [-W / 2 - off, y0 + h, s + hw], [-W / 2 - off, y0 + h, s - hw], col);
}
function windowAt(Wb, Gb, f, W, D, s, y0, w, h) {
  onFace(Wb, f, W, D, s, y0 - .12, w + .26, h + .2, .02, FRAME);   // moldura
  onFace(Wb, f, W, D, s, y0 - .22, w + .5, .1, .05, FRAME);        // peitoril
  onFace(Gb, f, W, D, s, y0, w, h, .045, WHITE);                   // vidro
  onFace(Wb, f, W, D, s, y0 + h / 2 - .03, w, .06, .055, FRAME);   // travessa
  onFace(Wb, f, W, D, s - .02, y0, .06, h, .056, FRAME);            // montante
}
// telhado de quatro águas (hip) ou duas águas (gable), com beiral, testeira e forro
function roofOn(R, Wb, W, D, H, pitch, type, o = .7) {
  const X = W / 2 + o, Z = D / 2 + o, ey = H - .08, Rh = Z * pitch, ry = ey + Rh, rx = type === 'hip' ? Math.max(0, X - Z) : X;
  const uvf = (p, p0, dir, nh) => { const dx = p[0] - p0[0], dz = p[2] - p0[2]; const u = dx * dir[0] + dz * dir[1], hh = dx * nh[0] + dz * nh[1]; return [u / TILE, Math.hypot(hh, p[1] - p0[1]) / TILE]; };
  const face4 = (a, b, c, d, dir, nh) => R.quad(a, b, c, d, WHITE, [a, b, c, d].map(p => uvf(p, a, dir, nh)));
  const face3 = (a, b, c, dir, nh) => R.tri(a, b, c, WHITE, uvf(a, a, dir, nh), uvf(b, a, dir, nh), uvf(c, a, dir, nh));
  face4([-X, ey, Z], [X, ey, Z], [rx, ry, 0], [-rx, ry, 0], [1, 0], [0, -1]);
  face4([X, ey, -Z], [-X, ey, -Z], [-rx, ry, 0], [rx, ry, 0], [-1, 0], [0, 1]);
  if (type === 'hip') { face3([X, ey, Z], [X, ey, -Z], [rx, ry, 0], [0, -1], [-1, 0]); face3([-X, ey, -Z], [-X, ey, Z], [-rx, ry, 0], [0, 1], [1, 0]); }
  else { // oitões (paredes triangulares) e as pontas do beiral
    const yw = ey + Rh * (o / Z);
    Wb.tri([W / 2, H - .1, D / 2], [W / 2, H - .1, -D / 2], [W / 2, ry - .02, 0], WALL_REF);
    Wb.tri([-W / 2, H - .1, -D / 2], [-W / 2, H - .1, D / 2], [-W / 2, ry - .02, 0], WALL_REF);
    // espessura da borda do telhado nas pontas
    Wb.quad([X, ey - .16, Z], [X, ey - .16, -Z], [X, ry, 0], [X, ey, Z], FRAME); Wb.tri([X, ey - .16, -Z], [X, ey, -Z], [X, ry, 0], FRAME);
    Wb.quad([-X, ey - .16, -Z], [-X, ey - .16, Z], [-X, ey, Z], [-X, ry, 0], FRAME); Wb.tri([-X, ey, -Z], [-X, ey - .16, -Z], [-X, ry, 0], FRAME);
    void yw;
  }
  // cumeeira
  if (rx > 0) R.box(-rx - .05, ry - .06, -.16, rx + .05, ry + .1, .16, HC('#d8d0c8'));
  // testeira branca e forro do beiral
  Wb.quad([-X, ey - .2, Z], [X, ey - .2, Z], [X, ey, Z], [-X, ey, Z], FRAME); Wb.quad([X, ey - .2, -Z], [-X, ey - .2, -Z], [-X, ey, -Z], [X, ey, -Z], FRAME);
  Wb.quad([X, ey - .2, Z], [X, ey - .2, -Z], [X, ey, -Z], [X, ey, Z], FRAME); Wb.quad([-X, ey - .2, -Z], [-X, ey - .2, Z], [-X, ey, Z], [-X, ey, -Z], FRAME);
  Wb.quad([-X, ey - .2, -Z], [X, ey - .2, -Z], [X, ey - .2, Z], [-X, ey - .2, Z], SOFFIT);
  return { X, Z, ry };
}
const WALL_REF = HC('#ffffff'); // paredes em branco no vértice; a cor da casa vem da instância
function buildHouse(kind) {
  const Wb = new GB(), Rb = new GB(), Gb = new GB(); let W, D, H, door, lamp;
  if (kind === 0) { // térrea, quatro águas, varanda lateral
    W = 10.6; D = 8.6; H = 3.1;
    Wb.box(-W / 2, 0, -D / 2, W / 2, H, D / 2, WALL_REF);
    Wb.box(-W / 2 - .06, 0, -D / 2 - .06, W / 2 + .06, .42, D / 2 + .06, PLINTH);
    windowAt(Wb, Gb, 'f', W, D, -3.2, 1.05, 1.5, 1.15); windowAt(Wb, Gb, 'f', W, D, -.9, 1.05, 1.2, 1.15);
    door = 1.6; onFace(Wb, 'f', W, D, door, 0, 1.25, 2.25, .02, FRAME); onFace(Wb, 'f', W, D, door, .02, 1.05, 2.15, .035, DOOR);
    [-2.5, 1.5].forEach(s => windowAt(Wb, Gb, 'b', W, D, s, 1.05, 1.4, 1.1)); [-1.8, 1.8].forEach(s => { windowAt(Wb, Gb, 'r', W, D, s, 1.05, 1.1, 1.1); windowAt(Wb, Gb, 'l', W, D, s, 1.05, 1.1, 1.1); });
    roofOn(Rb, Wb, W, D, H, .58, 'hip');
    // varanda com pilares e telhadinho
    const z0 = D / 2, z1 = D / 2 + 2.5, x0 = .1, x1 = W / 2 + .2;
    Wb.box(x0 - .2, 0, z0, x1 + .1, .32, z1 + .15, FLOOR);
    [x0 + .12, x1 - .14].forEach(x => Wb.box(x - .13, .3, z1 - .26, x + .13, 2.75, z1, FRAME));
    const pz = z1 + .45, py0 = 2.72, py1 = 3.0;
    Rb.quad([x0 - .3, py0, pz], [x1 + .4, py0, pz], [x1 + .4, py1, z0], [x0 - .3, py1, z0], WHITE, [[0, 0], [(x1 - x0 + .7) / TILE, 0], [(x1 - x0 + .7) / TILE, 1.1], [0, 1.1]]);
    Wb.quad([x0 - .3, py0 - .14, pz], [x1 + .4, py0 - .14, pz], [x1 + .4, py0, pz], [x0 - .3, py0, pz], FRAME);
    Wb.quad([x0 - .3, py0 - .14, z0], [x1 + .4, py0 - .14, z0], [x1 + .4, py0 - .14, pz], [x0 - .3, py0 - .14, pz], SOFFIT);
    lamp = [door, 2.45, D / 2 + .2];
  } else if (kind === 1) { // sobrado com sacada
    W = 9.4; D = 8.4; H = 6.0;
    Wb.box(-W / 2, 0, -D / 2, W / 2, H, D / 2, WALL_REF);
    Wb.box(-W / 2 - .06, 0, -D / 2 - .06, W / 2 + .06, .42, D / 2 + .06, PLINTH);
    Wb.box(-W / 2 - .04, 2.95, -D / 2 - .04, W / 2 + .04, 3.12, D / 2 + .04, FRAME); // cinta entre os andares
    windowAt(Wb, Gb, 'f', W, D, -2.6, 1.05, 1.6, 1.15); door = 1.4; onFace(Wb, 'f', W, D, door, 0, 1.25, 2.25, .02, FRAME); onFace(Wb, 'f', W, D, door, .02, 1.05, 2.15, .035, DOOR);
    windowAt(Wb, Gb, 'f', W, D, -2.6, 4.0, 1.3, 1.1); onFace(Gb, 'f', W, D, 1.4, 3.3, 1.7, 2.1, .045, WHITE); onFace(Wb, 'f', W, D, 1.4, 3.2, 1.96, 2.3, .02, FRAME);
    // sacada
    Wb.box(-.1, 3.12, D / 2, 2.9, 3.32, D / 2 + 1.1, FRAME, true);
    Wb.box(-.1, 3.32, D / 2 + 1.04, 2.9, 4.25, D / 2 + 1.1, RAIL); Wb.box(-.1, 3.32, D / 2, -.04, 4.25, D / 2 + 1.1, RAIL); Wb.box(2.84, 3.32, D / 2, 2.9, 4.25, D / 2 + 1.1, RAIL);
    [-2, 2].forEach(s => { windowAt(Wb, Gb, 'b', W, D, s, 1.05, 1.3, 1.1); windowAt(Wb, Gb, 'b', W, D, s, 4.0, 1.3, 1.1); });
    [0].forEach(s => { ['r', 'l'].forEach(f => { windowAt(Wb, Gb, f, W, D, s, 1.05, 1.2, 1.1); windowAt(Wb, Gb, f, W, D, s, 4.0, 1.2, 1.1); }); });
    roofOn(Rb, Wb, W, D, H, .55, 'hip', .65);
    lamp = [door, 2.45, D / 2 + .2];
  } else { // térrea de duas águas com garagem
    W = 11.4; D = 8.2; H = 3.0;
    Wb.box(-W / 2, 0, -D / 2, W / 2, H, D / 2, WALL_REF);
    Wb.box(-W / 2 - .06, 0, -D / 2 - .06, W / 2 + .06, .42, D / 2 + .06, PLINTH);
    onFace(Wb, 'f', W, D, -3.4, 0, 3.0, 2.45, .02, FRAME); onFace(Wb, 'f', W, D, -3.4, .02, 2.7, 2.3, .035, GARAGE);
    for (let k = 1; k < 6; k++) onFace(Wb, 'f', W, D, -3.4, .02 + k * .38, 2.7, .03, .04, HC('#a9a397'));
    door = .4; onFace(Wb, 'f', W, D, door, 0, 1.25, 2.25, .02, FRAME); onFace(Wb, 'f', W, D, door, .02, 1.05, 2.15, .035, DOOR);
    windowAt(Wb, Gb, 'f', W, D, 2.4, 1.05, 1.5, 1.15); windowAt(Wb, Gb, 'f', W, D, 4.4, 1.05, 1.0, 1.15);
    [-3, 0, 3].forEach(s => windowAt(Wb, Gb, 'b', W, D, s, 1.05, 1.3, 1.1)); ['r', 'l'].forEach(f => windowAt(Wb, Gb, f, W, D, 0, 1.05, 1.2, 1.1));
    roofOn(Rb, Wb, W, D, H, .5, 'gable', .75);
    lamp = [door, 2.45, D / 2 + .2];
  }
  return { walls: Wb.geo(), roof: Rb.geo(), glass: Gb.geo(), W, D, H, lamp };
}
const HOUSE = [0, 1, 2].map(buildHouse);
HOUSE.forEach(Hh => { const n = Hh.walls.attributes.position.count; Hh.walls.setAttribute('aEave', new THREE.Float32BufferAttribute(new Float32Array(n).fill(Hh.H), 1)); });
const matBody = withAO(withCS(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, emissive: '#ffb45e', emissiveIntensity: 0 })), { eave: true });
const matRoof = withCS(new THREE.MeshStandardMaterial({ map: tileTex, roughness: .78 }));
const matGlass = new THREE.MeshStandardMaterial({ color: '#3d4f5c', roughness: .12, metalness: .35, emissive: '#ffc070', emissiveIntensity: 0 });
const matGlassOff = new THREE.MeshStandardMaterial({ color: '#34444f', roughness: .12, metalness: .35 });
const matPool = new THREE.MeshStandardMaterial({ color: '#58c3d6', roughness: .15, metalness: .1, emissive: '#1d7f93', emissiveIntensity: .25 });
const o3 = new THREE.Object3D(), roofCols = ['#b4532c', '#c0643a', '#a84a28', '#c96f43', '#9f4426', '#b85a33'].map(c => new THREE.Color(c));
const wallCols = ['#f7f3ea', '#f2eadb', '#efe3cf', '#f6efe6', '#e8dcc8', '#f9f7f2', '#eee4d6'].map(c => new THREE.Color(c));
const windowPts = [];
// sorteio do modelo e transformação de cada casa
const plan = spots.map(s => {
  const kind = s.big ? (rnd() < .5 ? 0 : 1) : (rnd() < .45 ? 0 : rnd() < .45 ? 1 : 2);
  const [x, z] = toW(s.px, s.py);
  const yaw = s.big ? Math.atan2(-NV[0], -NV[1]) : (s.face >= 0 ? 0 : Math.PI); // frente para a rua
  const sc = (s.big ? 1.2 : 1) * (.92 + rnd() * .14);
  return { s, kind, x, z, yaw, sc, lit: rnd() < .72 };
});
const counts = [0, 0, 0], litCounts = [0, 0, 0]; plan.forEach(h => { counts[h.kind]++; if (h.lit) litCounts[h.kind]++; });
const IM = HOUSE.map((H, k) => ({
  walls: new THREE.InstancedMesh(H.walls, matBody, counts[k]), roof: new THREE.InstancedMesh(H.roof, matRoof, counts[k]),
  glassOn: new THREE.InstancedMesh(H.glass, matGlass, litCounts[k]), glassOff: new THREE.InstancedMesh(H.glass, matGlassOff, counts[k] - litCounts[k]), i: 0, on: 0, off: 0,
}));
const nW = plan.length * 3, muretas = new THREE.InstancedMesh((() => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); return g; })(), withAO(withCS(new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: .9, emissive: '#4a453d', emissiveIntensity: .35 })), { base: .78, h: .5 }), nW);
const pools = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .2, 1), matPool, plan.length);
const hm = new THREE.Matrix4(), lm = new THREE.Matrix4(), tv = new THREE.Vector3(); let nMur = 0, nPool = 0;
plan.forEach(h => {
  const H = HOUSE[h.kind], M3 = IM[h.kind];
  o3.position.set(h.x, .45, h.z); o3.rotation.set(0, h.yaw, 0); o3.scale.setScalar(h.sc); o3.updateMatrix(); hm.copy(o3.matrix);
  M3.walls.setMatrixAt(M3.i, hm); M3.walls.setColorAt(M3.i, wallCols[Math.floor(rnd() * wallCols.length)]);
  M3.roof.setMatrixAt(M3.i, hm); M3.roof.setColorAt(M3.i, roofCols[Math.floor(rnd() * roofCols.length)]); M3.i++;
  if (h.lit) M3.glassOn.setMatrixAt(M3.on++, hm); else M3.glassOff.setMatrixAt(M3.off++, hm);
  // luz da porta
  tv.set(...H.lamp).applyMatrix4(hm); windowPts.push(tv.x, tv.y, tv.z);
  // mureta baixa na divisa da frente, com portão
  const zf = H.D / 2 + (h.s.big ? 4.2 : 5.6), xl = -H.W / 2 - 1.4, xr = H.W / 2 + 1.4, gate0 = (h.kind === 2 ? -5.2 : H.lamp[0] - 1.6), gate1 = gate0 + 3.4;
  [[xl, gate0], [gate1, xr]].forEach(([a, b]) => { if (b - a < .5) return;
    lm.compose(tv.set((a + b) / 2, 0, zf), new THREE.Quaternion(), new THREE.Vector3(b - a, 1.05, .16)); muretas.setMatrixAt(nMur++, hm.clone().multiply(lm)); });
  // piscina no quintal dos fundos
  if (rnd() < .22) { lm.compose(tv.set(rnd() < .5 ? -1.8 : 1.8, .1, -H.D / 2 - 3.2), new THREE.Quaternion(), new THREE.Vector3(5, 1, 2.8)); pools.setMatrixAt(nPool++, hm.clone().multiply(lm)); }
});
muretas.count = nMur; pools.count = nPool;
IM.forEach(m => { m.walls.castShadow = m.roof.castShadow = true; m.walls.receiveShadow = m.roof.receiveShadow = true; scene.add(m.walls, m.roof, m.glassOn, m.glassOff); });
muretas.castShadow = muretas.receiveShadow = true;
scene.add(muretas, pools);


/* ---------- vegetação: geometrias ---------- */
const WIND = { value: 0 }, WINDAMP = { value: 1 };
function addWind(mat, strength, frond) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWind = WIND; sh.uniforms.uWindAmp = WINDAMP;
    sh.vertexShader = 'uniform float uWind; uniform float uWindAmp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float wph = uWind * 1.35 + ip.x * .045 + ip.z * .031;
      float wk = ${frond ? 'uv.x * uv.x' : 'max(position.y - .35, 0.)'} * uWindAmp;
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
const treeMat = withCS(addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), .05, false));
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
const treeSpots = [], palmSpots = []; // onde ficam árvores e coqueiros (para a sombra de contato)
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
  const trunks = new THREE.InstancedMesh(trunkG, withCS(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })), nP);
  const FPER = 11, fronds = new THREE.InstancedMesh(frondG, withCS(addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide, flatShading: true }), .09, true)), nP * FPER);
  const nuts = new THREE.InstancedMesh(new THREE.SphereGeometry(.28, 6, 5), new THREE.MeshStandardMaterial({ color: '#6b5a2a', roughness: .8 }), nP * 3);
  const top = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), sc = new THREE.Vector3(), mtx = new THREE.Matrix4();
  let fi = 0, ni = 0;
  for (let i = 0; i < nP; i++) {
    let x, z;
    if (i < nP * .45) { const a = (rnd() - .5) * 1500, o = -rnd() * 70 - 8; [x, z] = AC(a, o); }
    else { const s = spots[Math.floor(rnd() * spots.length)]; [x, z] = toW(s.px + (rnd() - .5) * 8, s.py + (rnd() < .5 ? -4.5 : 4.5)); }
    if (nearStreet(x, z)) { const a = (rnd() - .5) * 1500, o = -rnd() * 70 - 8; [x, z] = AC(a, o); }
    const h = 9 + rnd() * 8, yaw = rnd() * 6.283, tw = 1.1 + rnd() * .3;
    o3.position.set(x, .4, z); o3.rotation.set(0, yaw, (rnd() - .5) * .12); o3.scale.set(tw, h, tw); o3.updateMatrix(); trunks.setMatrixAt(i, o3.matrix); palmSpots.push(x, z);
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
    const m = meshes[kind]; if (cnt[kind] >= nT || nearStreet(x, z, 8)) return;
    treeSpots.push(x, z, s);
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

/* ---------- detalhes das casas e da rua: sombra de contato, muros, placas solares, caminhos, jardins e postes ---------- */
const BLOCKS_P = R.slice(1);
const inBlockW = (x, z) => { const px = x / M + CX, py = z / M + CY; return BLOCKS_P.some(P => inPoly(px, py, P)); };
function softTex(k, pw) { // sombra suave em preto: k = tamanho do miolo escuro (0 = redonda)
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + .5) / n * 2 - 1, v = (y + .5) / n * 2 - 1;
    const d = k ? Math.hypot(Math.max(Math.abs(u) - k, 0), Math.max(Math.abs(v) - k, 0)) / (1 - k) : Math.hypot(u, v);
    img.data[(y * n + x) * 4 + 3] = Math.round(Math.pow(Math.max(0, 1 - d), pw) * 255);
  }
  g.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}
const flatG = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
const aoMat = (tex, op) => new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const nH = plan.length;
const aoHouse = new THREE.InstancedMesh(flatG, aoMat(softTex(.7, 1.7), .5), nH);
const aoWall = new THREE.InstancedMesh(flatG, aoMat(softTex(.15, 1.3), .36), nH * 3);
bushGeo.computeBoundingBox(); const BUSH_W = bushGeo.boundingBox.max.x - bushGeo.boundingBox.min.x;
const shrubs = new THREE.InstancedMesh(bushGeo, treeMat, nH * 6);
const aoRound = new THREE.InstancedMesh(flatG, aoMat(softTex(0, 1.4), .4), treeSpots.length / 3 + palmSpots.length / 2 + nH * 6);
// placa solar: módulos azul-escuros com moldura clara
const panelTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#18253d'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(150,170,200,.35)'; g.lineWidth = 1;
  for (let x = 8; x < 256; x += 8) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, 128); g.stroke(); }
  for (let y = 8; y < 128; y += 8) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(256, y + .5); g.stroke(); }
  g.strokeStyle = '#cfd5dc'; g.lineWidth = 3;
  for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(Math.min(254.5, x + 1.5), 0); g.lineTo(Math.min(254.5, x + 1.5), 128); g.stroke(); }
  for (let y = 0; y <= 128; y += 64) { g.beginPath(); g.moveTo(0, Math.min(126.5, y + 1.5)); g.lineTo(256, Math.min(126.5, y + 1.5)); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
})();
const panels = new THREE.InstancedMesh(flatG, withCS(new THREE.MeshStandardMaterial({ map: panelTex, roughness: .3, metalness: .5 })), Math.ceil(nH * .45));
const slabs = new THREE.InstancedMesh((() => { const g = new THREE.BoxGeometry(1, .05, 1); g.translate(0, .025, 0); return g; })(), withCS(new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: .92 })), nH * 2);
// telhados de cada modelo (iguais aos de buildHouse): X, Z, beiral e caimento
const ROOF = [{ hip: true, X: 10.6 / 2 + .7, Z: 8.6 / 2 + .7, ey: 3.1 - .08, p: .58 }, { hip: true, X: 9.4 / 2 + .65, Z: 8.4 / 2 + .65, ey: 6 - .08, p: .55 }, { hip: false, X: 11.4 / 2 + .75, Z: 8.2 / 2 + .75, ey: 3 - .08, p: .5 }];
const DOOR_X = [1.6, 1.4, .4], PORCH = [2.65, 0, 0];
const NORTH = new THREE.Vector3(-1, 0, 0); // norte do mundo (planta: norte = -x)
{
  const q = new THREE.Quaternion(), qy = new THREE.Quaternion(), qt = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), lm2 = new THREE.Matrix4(), mm = new THREE.Matrix4();
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), I = new THREE.Quaternion();
  let nHo = 0, nWa = 0, nSh = 0, nRo = 0, nPa = 0, nSl = 0;
  const local = (x, y, z, rot, sx, sy, sz) => { lm2.compose(pv.set(x, y, z), rot, sv.set(sx, sy, sz)); return mm.copy(hm).multiply(lm2); };
  const roundAO = (x, y, z, d) => { o3.position.set(x, y, z); o3.rotation.set(0, 0, 0); o3.scale.set(d, 1, d); o3.updateMatrix(); aoRound.setMatrixAt(nRo++, o3.matrix); };
  const tint3 = () => new THREE.Color().setHSL(rnd3() * .04, 0, .8 + rnd3() * .3).lerp(new THREE.Color().setHSL(.12 + rnd3() * .1, .35, .75), .25);
  plan.forEach(h => {
    const Hh = HOUSE[h.kind], RF = ROOF[h.kind], W = Hh.W, Dd = Hh.D;
    o3.position.set(h.x, .45, h.z); o3.rotation.set(0, h.yaw, 0); o3.scale.setScalar(h.sc); o3.updateMatrix(); hm.copy(o3.matrix);
    // sombra de contato da casa
    aoHouse.setMatrixAt(nHo++, local(0, .012, 0, I, W + 3.4, 1, Dd + 3.4));
    // muro da frente (sombra), muro lateral (de um lado só: o vizinho fecha o outro) e caminho até a porta
    const zf = Dd / 2 + (h.s.big ? 4.2 : 5.6), xl = -W / 2 - 1.4, xr = W / 2 + 1.4, gate0 = (h.kind === 2 ? -5.2 : Hh.lamp[0] - 1.6), gate1 = gate0 + 3.4;
    [[xl, gate0], [gate1, xr]].forEach(([a, b]) => { if (b - a < .5) return; aoWall.setMatrixAt(nWa++, local((a + b) / 2, .012, zf, I, b - a + .9, 1, 1.3));
      // arbustos do jardim, rente ao muro, por dentro
      const n = Math.max(1, Math.floor((b - a) / 2.3));
      for (let k = 0; k < n; k++) {
        if (mobile && k % 2) continue;
        const x = a + (b - a) * (k + .5) / n + (rnd3() - .5) * .5, w = 1.1 + rnd3() * .6, s = w / BUSH_W;
        lm2.compose(pv.set(x, 0, zf - .85), qy.setFromAxisAngle(AY, rnd3() * 6.283), sv.set(s, s * (.75 + rnd3() * .35), s)); mm.copy(hm).multiply(lm2);
        shrubs.setMatrixAt(nSh, mm); shrubs.setColorAt(nSh++, tint3());
        pv.setFromMatrixPosition(mm); roundAO(pv.x, .462, pv.z, w * 1.5);
      }
    });
    const zb = -Dd / 2 - 3.5, zc = (zf + zb) / 2, len = zf - zb;
    muretas.setMatrixAt(nMur++, local(xr, 0, zc, I, .16, 1.2, len));
    aoWall.setMatrixAt(nWa++, local(xr, .012, zc, I, 1.3, 1, len + .9));
    if (h.kind === 2) slabs.setMatrixAt(nSl++, local(-3.4, 0, (Dd / 2 + zf) / 2, I, 3.0, 1, zf - Dd / 2 - .1)); // garagem
    else { const z0 = Dd / 2 + PORCH[h.kind]; slabs.setMatrixAt(nSl++, local(DOOR_X[h.kind] + .1, 0, (z0 + zf) / 2, I, 1.2, 1, zf - z0 - .1)); }
    // um arbusto no canto da frente da casa
    { const w = 1.2 + rnd3() * .5, s = w / BUSH_W; lm2.compose(pv.set(-W / 2 + .7, 0, Dd / 2 + .8), qy.setFromAxisAngle(AY, rnd3() * 6.283), sv.set(s, s * .8, s)); mm.copy(hm).multiply(lm2);
      shrubs.setMatrixAt(nSh, mm); shrubs.setColorAt(nSh++, tint3()); pv.setFromMatrixPosition(mm); roundAO(pv.x, .462, pv.z, w * 1.5); }
    // placas solares em uma a cada quatro casas, na água do telhado que olha para o norte (no hemisfério sul, o sol passa pelo norte)
    if (rnd3() < .26) {
      const th = Math.atan(RF.p), dc = 1.45, y = RF.ey + dc * RF.p + .13;
      if (RF.hip) {
        const plusX = pv.set(Math.cos(h.yaw), 0, -Math.sin(h.yaw)).dot(NORTH) > 0, sg = plusX ? 1 : -1;
        q.copy(qt.setFromAxisAngle(AZ, -sg * th)).multiply(qy.setFromAxisAngle(AY, Math.PI / 2));
        panels.setMatrixAt(nPa++, local(sg * (RF.X - dc), y, 0, q, 3.4, 1, 2.0));
      } else {
        const dn = pv.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)).dot(NORTH), sg = dn > .05 ? 1 : dn < -.05 ? -1 : (rnd3() < .5 ? 1 : -1);
        q.copy(qt.setFromAxisAngle(AX, sg * th));
        panels.setMatrixAt(nPa++, local(rnd3() < .5 ? -1.3 : 1.3, y, sg * (RF.Z - dc), q, 5.0, 1, 2.2));
      }
    }
  });
  for (let i = 0; i < treeSpots.length; i += 3) { const x = treeSpots[i], z = treeSpots[i + 1], s = treeSpots[i + 2]; roundAO(x, inBlockW(x, z) ? .462 : .03, z, s * 1.7); }
  for (let i = 0; i < palmSpots.length; i += 2) { const x = palmSpots[i], z = palmSpots[i + 1]; roundAO(x, inBlockW(x, z) ? .462 : .05, z, 2.8); }
  aoHouse.count = nHo; aoWall.count = nWa; shrubs.count = nSh; aoRound.count = nRo; panels.count = nPa; slabs.count = nSl;
  muretas.count = nMur; muretas.instanceMatrix.needsUpdate = true;
  shrubs.receiveShadow = true; slabs.receiveShadow = true; panels.receiveShadow = true;
  aoHouse.renderOrder = aoWall.renderOrder = aoRound.renderOrder = 1;
  scene.add(aoHouse, aoWall, aoRound, shrubs, panels, slabs);
}
// postes de concreto com braço de luz, como os da rua real (ver a foto do lote), e as poças de luz que eles fazem à noite
const poleG = merge([
  paint(new THREE.CylinderGeometry(.1, .17, 8.2, 6).translate(0, 4.1, 0).toNonIndexed(), () => C('#c9c4b9')),
  paint(new THREE.BoxGeometry(2.0, .09, .09).translate(1.0, 7.92, 0).toNonIndexed(), () => C('#9c9890')),
  paint(new THREE.BoxGeometry(.6, .17, .28).translate(1.95, 7.8, 0).toNonIndexed(), () => C('#ebe8df')),
]);
poleG.computeVertexNormals();
const lampMesh = new THREE.InstancedMesh(poleG, withCS(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 })), 420);
const poolTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: '#ffc27e', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false });
const lightPools = new THREE.InstancedMesh(flatG, poolMat, 420 + nH);
const lampGlowMat = new THREE.PointsMaterial({ map: dot, size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true, fog: false });
{
  const outerP = R[0], lampPos = [], heads = [], dim = new THREE.Color(.5, .5, .5), full = new THREE.Color(1, 1, 1);
  const onRoad = (x, z) => { const px = x / M + CX, py = z / M + CY; return inPoly(px, py, outerP) && !BLOCKS_P.some(P => inPoly(px, py, P)); };
  let nL = 0, nP = 0;
  const pool = (x, y, z, d, col) => { o3.position.set(x, y, z); o3.rotation.set(0, 0, 0); o3.scale.set(d, 1, d); o3.updateMatrix(); lightPools.setMatrixAt(nP, o3.matrix); lightPools.setColorAt(nP++, col); };
  BLOCKS_P.forEach(P => {
    const Wp = P.map(([px, py]) => toW(px, py));
    let carry = 8 + rnd3() * 20;
    for (let i = 0; i < Wp.length && nL < 420; i++) {
      const a = Wp[i], b = Wp[(i + 1) % Wp.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < 1e-3) continue;
      const ux = dx / len, uz = dz / len;
      let t = carry;
      for (; t < len; t += 34) {
        const ex = a[0] + ux * t, ez = a[1] + uz * t;
        let nx = -uz, nz = ux; // normal da borda, virada para a rua
        if (!onRoad(ex + nx * 2.5, ez + nz * 2.5)) { nx = -nx; nz = -nz; if (!onRoad(ex + nx * 2.5, ez + nz * 2.5)) continue; }
        const x = ex - nx * .7, z = ez - nz * .7; // poste na calçada, braço sobre a rua
        if (lampPos.some(p => Math.hypot(p[0] - x, p[1] - z) < 17) || nL >= 420) continue;
        o3.position.set(x, .45, z); o3.rotation.set(0, Math.atan2(-nz, nx), 0); o3.scale.set(1, 1, 1); o3.updateMatrix(); lampMesh.setMatrixAt(nL++, o3.matrix);
        lampPos.push([x, z]); heads.push(x + nx * 1.95, .45 + 7.7, z + nz * 1.95);
        pool(x + nx * 2.6, .135, z + nz * 2.6, 14, full);
      }
      carry = t - len;
    }
  });
  // luz que sai das casas acesas e cai no jardim da frente
  plan.forEach(h => { if (!h.lit) return; o3.position.set(h.x, .45, h.z); o3.rotation.set(0, h.yaw, 0); o3.scale.setScalar(h.sc); o3.updateMatrix();
    const Hh = HOUSE[h.kind], p = new THREE.Vector3(Hh.lamp[0], 0, Hh.D / 2 + 1.6).applyMatrix4(o3.matrix); pool(p.x, .466, p.z, 7.5, dim); });
  lampMesh.count = nL; lightPools.count = nP;
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(heads, 3));
  scene.add(lampMesh, lightPools, new THREE.Points(hg, lampGlowMat));
}

/* ---------- luz do dia (sincronizada com a abertura) e o tempo de agora em Mucuri ---------- */
const tmpC = new THREE.Color(); let lotBase = .4, lastDate = new Date(), hemiBase = 1, fogBase = .00021, fogClear = .00021, fogAltK = 1, upK = 1; // upK: 1 = câmera acima da camada de nuvens
let WXd = { cover: 0, over: 0, rain: 0, fog: 0, storm: 0, wind: 8, dir: 90, kind: 'limpo', ok: false };
const WV = new THREE.Vector2();                                   // vento (m/s) no mundo, para onde ele sopra
const cLit = new THREE.Color(), cShade = new THREE.Color(), C2 = new THREE.Color();
const greyOf = (c, k) => { const l = c.r * .3 + c.g * .55 + c.b * .15; return c.lerp(C2.setRGB(l, l, l), k); };
function setTime(date) { lastDate = date; relight(); }
function relight() {
  const pos = X.Sun.position(lastDate, X.CONFIG.lat, X.CONFIG.lng), alt = pos.altitude;
  const L = X.lightAt(alt), over = WXd.over, cover = WXd.cover;
  // acima da camada de nuvens o céu é limpo (estrelas, lua, sol nos topos); o chão, embaixo, segue com o tempo de Mucuri
  const overS = over * (1 - upK), coverS = cover * (1 - upK);
  const b = pos.bearing * Math.PI / 180, al = alt * Math.PI / 180;
  // planta: norte = -x, leste = -y  ->  mundo: x = planta x, z = planta y
  const dir = new THREE.Vector3(-Math.cos(b) * Math.cos(al), Math.sin(al), -Math.sin(b) * Math.cos(al)).normalize();
  const above = alt > -2;
  const d2 = above ? dir.clone() : new THREE.Vector3(-dir.x, Math.max(.35, -dir.y), -dir.z).normalize(); // à noite: luz fria da lua
  sunDir.copy(d2); sun.position.copy(d2).multiplyScalar(1600).add(shC); sun.target.position.copy(shC);
  const day = THREE.MathUtils.clamp((alt + 2) / 14, 0, 1);
  sun.intensity = (above ? .4 + 2.6 * day : 1.1) * (1 - .7 * over);   // céu fechado: sem sol direto
  sun.color.set(above ? (alt < 10 ? '#ffc58a' : '#fff1dc') : '#9fb4e0');
  hemiBase = hemi.intensity = (.6 + .5 * day) * (1 + .12 * over);
  hemi.color.setRGB(L.top[0] / 255, L.top[1] / 255, L.top[2] / 255, THREE.SRGBColorSpace).lerp(new THREE.Color('#b9c8ea'), .55);
  skyU.top.value.setRGB(L.top[0] / 255, L.top[1] / 255, L.top[2] / 255, THREE.SRGBColorSpace); greyOf(skyU.top.value, overS * .7);
  skyU.hor.value.setRGB(L.hor[0] / 255, L.hor[1] / 255, L.hor[2] / 255, THREE.SRGBColorSpace); greyOf(skyU.hor.value, overS * .76);
  skyU.sunDir.value.copy(dir); skyU.glow.value = THREE.MathUtils.clamp(1.1 - Math.abs(alt - 3) / 18, .15, 1.1) * (1 - .85 * overS);
  skyU.disc.value = 1 - .95 * overS; skyU.stars.value = L.stars * (1 - .9 * coverS);
  const dens = fogBase = 0.00021 * (1 + .9 * overS + 5 * WXd.fog * (1 - .8 * upK)); // acima das nuvens o ar é limpo
  fogClear = 0.00021 * (1 + .12 * over + .6 * WXd.fog); // vistas do alto: o tempo aparece, mas os lotes continuam legíveis
  scene.fog.density = dens * fogAltK; seaU.uDens.value = dens * fogAltK;
  scene.fog.color.copy(skyU.hor.value); seaU.uFog.value.copy(skyU.hor.value);
  seaU.uSun.value.copy(dir); seaU.uSky.value.copy(skyU.hor.value).lerp(skyU.top.value, .35);
  seaU.uLight.value = (.32 + .68 * day) * (1 - .22 * over); seaU.uSunCol.value.set(alt < 10 ? '#ffc27a' : '#fff4dd').multiplyScalar(1 - .92 * over);
  const night = L.lights;
  matBody.emissiveIntensity = night * .05; matGlass.emissiveIntensity = night * 2.4; winMat.opacity = night * .9;
  lampGlowMat.opacity = night * .85; poolMat.opacity = night * .42;
  lotBase = .32 + night * 1.1;
  renderer.toneMappingExposure = 1.15 + .1 * day + .35 * night;
  // nuvens: brancas de dia, douradas no nascer e no pôr, azul-escuras à noite, cinzentas com o céu fechado
  const dusk = THREE.MathUtils.clamp(1 - Math.abs(alt - 2) / 10, 0, 1), nightK = THREE.MathUtils.clamp(-(alt + 1) / 7, 0, 1);
  cLit.set('#ffffff').lerp(C2.set('#ffc493'), dusk * .85).lerp(C2.set('#4f5a76'), nightK); greyOf(cLit, overS * .6).multiplyScalar((1 - .28 * overS) * (1 - .17 * cover * upK * (1 - nightK))); // camada fechada vista de cima: um pouco menos de branco, para não estourar e ainda mostrar relevo
  cShade.set('#aab8c9').lerp(C2.set('#8a7a92'), dusk * .8).lerp(C2.set('#1b2131'), nightK); greyOf(cShade, overS * .5).multiplyScalar(1 - .3 * overS);
  cloudU.uLit.value.copy(cLit); cloudU.uShade.value.copy(cShade);
  cloudU.uFogC.value.copy(skyU.hor.value); cloudU.uFogD.value = dens * .55;
  section.style.setProperty('--mist-c', '#' + C2.copy(cLit).lerp(cShade, .25).getHexString());
  // sombras das nuvens no chão: só com sol e céu com nuvens soltas
  CSU.uCsAmt.value = .42 * THREE.MathUtils.clamp((alt + 1) / 8, 0, 1) * THREE.MathUtils.clamp(cover * 2.6, 0, 1) * (1 - .75 * over);
  CSU.uCsThr.value = THREE.MathUtils.lerp(.64, .42, cover);
  rainU.uCol.value.copy(cLit).lerp(skyU.hor.value, .4);
}
function setWeather(m) {
  if (!m || !m.ok) return;
  WXd = m;
  const ms = Math.max(.6, m.wind / 3.6), toB = (m.dir + 180) * Math.PI / 180;
  WV.set(-Math.cos(toB) * ms, -Math.sin(toB) * ms);
  rain.visible = m.rain > 0;
  rain.geometry.setDrawRange(0, Math.round(RN * Math.min(1, m.rain)) * 2);
  rainU.uLen.value = m.kind === 'garoa' ? .35 : 1.4; rainU.uA.value = m.kind === 'garoa' ? .24 : .42;
  const fall = m.kind === 'garoa' ? 3.2 : 9.5;
  rainU.uVel.value.set(WV.x * 1.1, -fall, WV.y * 1.1);
  setCaption0();
  relight();
}
window.JA3D = { setTime: d => { setTime(d); renderer.shadowMap.needsUpdate = true; } };

/* ---------- câmera: passeio pelo scroll ----------
   Acima das nuvens -> atravessa as nuvens -> voo alto -> desce na rua real da planta -> desliza no nível das casas até o fim da rua
   -> sobe em grua revelando o mar -> recua para a vista "em relevo" -> planta vista de cima. */
const V = (a, o, h) => { const [x, z] = AC(a, o); return new THREE.Vector3(x, h, z); };
const cOff = offshore(0, 0), cAlong = (0 - S0x) * CV[0] + (0 - S0z) * CV[1] - cl / 2;
// rua reta da planta oficial (eixo medido no desenho): sai do fundo do bairro e corre em direção ao mar
const [r0x, r0z] = toW(CX - 74, CY + 39.75), [r1x, r1z] = toW(CX + 74, CY + 39.75);
const RD = new THREE.Vector3(r1x - r0x, 0, r1z - r0z).normalize();
// área de sombra: o bairro inteiro (1300 m) no alto; na rua, só a rua e as casas em volta (480 m), com sombras 2,7 vezes mais finas
let shClose = false;
function shadowZone(close) {
  shClose = close; const h = close ? 240 : 650;
  if (close) shC.set((r0x + r1x) / 2 + RD.x * 30, 0, (r0z + r1z) / 2 + RD.z * 30); else shC.set(0, 0, 0);
  sc.left = -h; sc.right = h; sc.top = h; sc.bottom = -h; sc.updateProjectionMatrix();
  sun.position.copy(sunDir).multiplyScalar(1600).add(shC); sun.target.position.copy(shC);
  renderer.shadowMap.needsUpdate = true;
}
const onSt = (k, d, h) => new THREE.Vector3(r0x + (r1x - r0x) * k + RD.x * d, h, r0z + (r1z - r0z) * k + RD.z * d);
const EYE = 4.6; // acima dos lotes dourados, abaixo dos telhados
// vista "em relevo": quase isométrica, de longe e com lente fechada
const isoDir = new THREE.Vector3(-NV[0] + CV[0] * .55, 0, -NV[1] + CV[1] * .55).normalize();
const ISO_D = mobile ? 3900 : 2350, ISO_EL = 34 * Math.PI / 180;
const isoP = isoDir.clone().multiplyScalar(ISO_D * Math.cos(ISO_EL)).setY(ISO_D * Math.sin(ISO_EL));
const seaT = new THREE.Vector3(r1x + NV[0] * 420, 18, r1z + NV[1] * 420);
const KEYS = [
  { p: onSt(-.2, -1150, 1180), t: onSt(1.2, 1900, 575), fov: 34, ts: 1.1 }, // 0 acima das nuvens, o mar no horizonte
  { p: onSt(0, -420, 240), t: onSt(1, 160, 0), fov: 32, ts: 3.4 },          // 1 voo alto, por trás do bairro
  { p: onSt(0, -70, 30), t: onSt(0, 90, 3), fov: 42, ts: 2.2 },             // 2 descendo na entrada da rua
  { p: onSt(0, 4, EYE), t: onSt(.45, 0, EYE - .4), fov: 52, ts: .8 },       // 3 no chão
  { p: onSt(.5, 0, EYE), t: onSt(1, 40, EYE), fov: 52, ts: .8 },            // 4 meio da rua
  { p: onSt(1, -8, EYE + .6), t: onSt(1, 120, EYE + 4), fov: 50, ts: 1 },   // 5 fim da rua
  { p: onSt(1, 40, 78), t: seaT, fov: 44, ts: 1.8 },                        // 6 grua: o mar aparece
  { p: isoP, t: new THREE.Vector3(0, 0, 0), fov: mobile ? 17 : 15, ts: 4.2 }, // 7 em relevo
  { p: V(cAlong, cOff + 4, mobile ? 2300 : 1350), t: V(cAlong, cOff, 0), fov: 34, ts: .6, top: true }, // 8 planta
];
// quanto de scroll cada trecho recebe (rua mais longa = passeio mais calmo)
const WTS = [1.15, 1, .75, 1.5, 1.35, 1.05, 1.35, 1];
const G_ROAD = 3, G_CRANE = 5, G_ISO = 6; // trechos: 0 nuvens, 1 voo, 2 descida, 3-4 rua, 5 grua, 6 relevo, 7 planta
const WSUM = WTS.reduce((a, b) => a + b, 0);
const posCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.p), false, 'centripetal');
const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.t), false, 'centripetal');
const upEnd = new THREE.Vector3(NV[0], 0, NV[1]); // mar no topo da tela no fim
const UPY = new THREE.Vector3(0, 1, 0);
const NSEG = KEYS.length - 1;
// altura com interpolação monotônica (a curva não "mergulha" abaixo do chão entre um ponto alto e a rua)
const HY = KEYS.map(k => k.p.y), HD = HY.slice(1).map((h, i) => h - HY[i]);
const HM = HY.map((_, i) => {
  if (i === 0) return HD[0]; if (i === NSEG) return HD[NSEG - 1];
  const a = HD[i - 1], b = HD[i]; if (a * b <= 0) return 0;
  return 3 * (a + b) / ((2 * b + a) / a + (b + 2 * a) / b); // Fritsch–Carlson
});
const heightAt = (i, t) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * HY[i] + (t3 - 2 * t2 + t) * HM[i] + (-2 * t3 + 3 * t2) * HY[i + 1] + (t3 - t2) * HM[i + 1]; };
let prog = 0, progS = 0, seg = 0, segF = 0;
const sm = t => t * t * (3 - 2 * t);
function segOf(p) {
  let acc = 0;
  for (let i = 0; i < NSEG; i++) { const w = WTS[i] / WSUM; if (p <= acc + w || i === NSEG - 1) return [i, THREE.MathUtils.clamp((p - acc) / w, 0, 1)]; acc += w; }
}
function placeCamera(p) {
  [seg, segF] = segOf(p);
  // dentro de cada trecho, movimento quase linear (sem parar em cada ponto); suaviza só a saída e a chegada
  let f = segF;
  if (seg === 0) f = THREE.MathUtils.lerp(f, sm(f), .6);
  else if (seg === NSEG - 1) f = THREE.MathUtils.lerp(f, sm(f), .6);
  const e = (seg + f) / NSEG;
  camera.position.copy(posCurve.getPoint(e));
  camera.position.y = heightAt(seg, seg === G_CRANE ? 1 - (1 - f) * (1 - f) : f); // na grua, sobe logo no começo pra passar por cima da quadra U
  const tg = tgtCurve.getPoint(e);
  if (seg >= 2 && seg <= 4) tg.y = THREE.MathUtils.lerp(KEYS[seg].t.y, KEYS[seg + 1].t.y, f);
  const k = seg === NSEG - 1 ? THREE.MathUtils.smoothstep(segF, .35, 1) : 0;
  camera.up.copy(UPY).lerp(upEnd, k).normalize();
  camera.lookAt(tg);
  const A = KEYS[seg], B = KEYS[seg + 1], fs = sm(f);
  camera.fov = THREE.MathUtils.lerp(A.fov, B.fov, fs);
  camera.near = THREE.MathUtils.clamp(camera.position.y * .15, .3, 2);
  camera.updateProjectionMatrix();
  return THREE.MathUtils.lerp(A.ts, B.ts, fs);
}

/* ---------- nuvens: andam com o vento real; um tapete delas na abertura, que a câmera atravessa ---------- */
const cloudTex = (() => { // 4 nuvens num atlas 2x2 (desenho de app.js)
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) X.paintCloud(g, (i % 2) * 512 + 256, (i < 2 ? 384 : 128), 490, 236, rnd2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const cloudU = { uTex: { value: cloudTex }, uLit: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(.7, .75, .8) }, uFogC: { value: new THREE.Color(1, 1, 1) }, uFogD: { value: .0001 } };
const FIELD = 4800, HALF = FIELD / 2, clouds = [];
for (let i = 0; i < (mobile ? 60 : 105); i++) clouds.push({ x: (rnd2() - .5) * FIELD, z: (rnd2() - .5) * FIELD, y: 300 + rnd2() * 220, s: 130 + rnd2() * 170, cell: i % 4, a: .55 + rnd2() * .4, k: rnd2(), deck: false, ph: rnd2() * 6.3 });
{ // tapete da abertura: entre o primeiro quadro (visto de cima) e o ponto em que a câmera cruza as nuvens
  const fw = new THREE.Vector3(RD.x, 0, RD.z), side = new THREE.Vector3(-RD.z, 0, RD.x), p0 = KEYS[0].p;
  for (let i = 0; i < (mobile ? 26 : 40); i++) {
    const ahead = 300 + Math.pow(rnd2(), .7) * 3400, lat = (rnd2() - .5) * (500 + ahead * 1.1);
    clouds.push({ x: p0.x + fw.x * ahead + side.x * lat, z: p0.z + fw.z * ahead + side.z * lat, y: 330 + rnd2() * 170, s: 160 + rnd2() * 190, cell: i % 4, a: .6 + rnd2() * .35, k: rnd2(), deck: true, ph: rnd2() * 6.3 });
  }
  for (let t = .45; t < .95; t += mobile ? .08 : .05) { // bem no caminho da descida
    const c = posCurve.getPoint(t / NSEG), lat = (rnd2() - .5) * 260;
    clouds.push({ x: c.x + side.x * lat, z: c.z + side.z * lat, y: 360 + rnd2() * 110, s: 170 + rnd2() * 120, cell: Math.floor(rnd2() * 4), a: .75, k: rnd2() * .5, deck: true, ph: rnd2() * 6.3 });
  }
}
const CLN = clouds.length, clGeo = new THREE.InstancedBufferGeometry();
clGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
clGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
clGeo.setIndex([0, 1, 2, 0, 2, 3]);
const clA = new THREE.InstancedBufferAttribute(new Float32Array(CLN * 4), 4), clB = new THREE.InstancedBufferAttribute(new Float32Array(CLN * 2), 2);
clA.setUsage(THREE.DynamicDrawUsage); clB.setUsage(THREE.DynamicDrawUsage);
clGeo.setAttribute('aC', clA); clGeo.setAttribute('aD', clB); clGeo.instanceCount = 0;
const cloudMesh = new THREE.Mesh(clGeo, new THREE.ShaderMaterial({
  uniforms: cloudU, transparent: true, depthWrite: false,
  vertexShader: `attribute vec4 aC; attribute vec2 aD; varying vec2 vUv; varying float vA, vD;
    void main(){
      vec4 mv = viewMatrix * vec4(aC.xyz, 1.);
      float d = -mv.z;
      mv.xy += position.xy * aC.w * vec2(1., .52);
      vUv = vec2(mod(aD.x, 2.), floor(aD.x / 2.)) * .5 + uv * .5;
      vA = aD.y * smoothstep(aC.w * .3, aC.w * 1.3, d); // some quando a câmera entra nela
      vD = d;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `uniform sampler2D uTex; uniform vec3 uLit, uShade, uFogC; uniform float uFogD; varying vec2 vUv; varying float vA, vD;
    void main(){
      vec4 t = texture2D(uTex, vUv);
      vec3 col = mix(uShade, uLit, smoothstep(.45, 1., t.r));
      float f = 1. - exp(-pow(uFogD * vD, 2.));
      col = mix(col, uFogC, f * .8);
      float a = t.a * vA * (1. - f * .5);
      if (a < .004) discard;
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`,
}));
cloudMesh.frustumCulled = false; cloudMesh.renderOrder = 2; scene.add(cloudMesh);
// mar de nuvens visto de cima: uma camada contínua com falhas, que vai até o horizonte (só na abertura)
const DECK_Y = 440;
const deckU = { uTex: { value: csTex }, uOff: { value: new THREE.Vector2() }, uLit: cloudU.uLit, uShade: cloudU.uShade, uFogC: cloudU.uFogC, uFogD: { value: .00008 }, uA: { value: 0 }, uThr: { value: .5 } };
const deck = new THREE.Mesh((() => { const g = new THREE.PlaneGeometry(60000, 60000, 1, 1); g.rotateX(-Math.PI / 2); return g; })(), new THREE.ShaderMaterial({
  uniforms: deckU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
  fragmentShader: `uniform sampler2D uTex; uniform vec2 uOff; uniform vec3 uLit, uShade, uFogC; uniform float uFogD, uA, uThr; varying vec3 vW;
    void main(){
      vec2 p = vW.xz;
      float n = texture2D(uTex, p / 5200. + uOff).r * .58 + texture2D(uTex, p / 1900. + uOff * 2.1 + .5).r * .3 + texture2D(uTex, p / 640. + uOff * 3.3 + .21).r * .12;
      float a = smoothstep(uThr, uThr + .15, n);
      bool above = cameraPosition.y > vW.y;
      vec3 col = above ? mix(uShade, uLit, .45 + .55 * smoothstep(uThr, uThr + .3, n)) : mix(uShade * .85, uShade, smoothstep(uThr + .3, uThr, n));
      float d = distance(vW, cameraPosition);
      float f = 1. - exp(-pow(uFogD * d, 2.));
      col = mix(col, uFogC, f);
      a *= uA * smoothstep(50., 240., abs(cameraPosition.y - vW.y));
      if (a < .003) discard;
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`,
}));
deck.position.y = DECK_Y; deck.frustumCulled = false; deck.renderOrder = 1; deck.visible = false; scene.add(deck);
const clOrder = clouds.map((_, i) => i), clDepth = new Float32Array(CLN), camFw = new THREE.Vector3();
let clDrift = new THREE.Vector2(), cloudVis = 1, deckK = .6;
function updateClouds(dt, t) {
  clDrift.x += WV.x * dt; clDrift.y += WV.y * dt;
  const fieldK = THREE.MathUtils.clamp(WXd.cover * 1.15 + .03, 0, 1);
  deckK = (.55 + .45 * WXd.cover) * (WXd.ok ? 1 : .8);
  camera.getWorldDirection(camFw);
  const cp = camera.position, wl = Math.hypot(WV.x, WV.y) || 1;
  clouds.forEach((c, i) => {
    let x, z;
    if (c.deck) { const o = Math.sin(t * .021 + c.ph) * 70; x = c.x + WV.x / wl * o; z = c.z + WV.y / wl * o; } // vai e volta devagar: o tapete fica no caminho
    else { x = ((c.x + clDrift.x + HALF) % FIELD + FIELD) % FIELD - HALF; z = ((c.z + clDrift.y + HALF) % FIELD + FIELD) % FIELD - HALF; }
    c.cx = x; c.cz = z;
    const on = c.k < (c.deck ? deckK : fieldK) ? 1 : 0, edge = c.deck ? 1 : 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(z)), HALF * .72, HALF);
    c.alpha = on * edge * c.a * cloudVis;
    clDepth[i] = (x - cp.x) * camFw.x + (c.y - cp.y) * camFw.y + (z - cp.z) * camFw.z;
  });
  clOrder.sort((a, b) => clDepth[b] - clDepth[a]); // de trás para a frente
  let n = 0;
  for (const i of clOrder) {
    const c = clouds[i]; if (c.alpha < .01 || clDepth[i] < c.s * .3) continue;
    clA.setXYZW(n, c.cx, c.y, c.cz, c.s); clB.setXY(n, c.cell, c.alpha); n++;
  }
  clGeo.instanceCount = n; clA.needsUpdate = clB.needsUpdate = true;
}

/* ---------- chuva: riscos finos em volta da câmera, inclinados pelo vento ---------- */
const RN = mobile ? 1100 : 2600;
const rainU = { uTime: { value: 0 }, uBox: { value: 40 }, uLen: { value: 1.1 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -9.5, 0) }, uCol: { value: new THREE.Color('#dfe6ee') }, uA: { value: .34 } };
const rain = (() => {
  const g = new THREE.BufferGeometry(), seeds = new Float32Array(RN * 6), ends = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) { const a = rnd2(), b = rnd2(), c = rnd2(); seeds.set([a, b, c, a, b, c], i * 6); ends[i * 2 + 1] = 1; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms: rainU, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aSeed; attribute float aEnd; uniform float uTime, uBox, uLen; uniform vec3 uCam, uVel; varying float vA;
      void main(){
        vec3 p = aSeed * uBox + uVel * uTime;
        p = mod(p - uCam, uBox) - uBox * .5 + uCam;
        p -= normalize(uVel) * uLen * aEnd;
        vA = (1. - aEnd * .85) * (1. - smoothstep(.2, .5, length(p - uCam) / uBox));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vA;
      void main(){
        gl_FragColor = vec4(uCol, uA * vA);
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.visible = false; scene.add(m); return m;
})();

/* ---------- legenda de abertura: o céu desta maquete é o de agora ---------- */
const capWx = document.getElementById('mqWx');
function setCaption0() {
  if (!capWx) return;
  const m = WXd, wind = m.wind < 3 ? 'sem vento' : `vento ${['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'][Math.round(m.dir / 45) % 8]} a ${Math.round(m.wind)} km/h`;
  capWx.textContent = !m.ok ? 'A luz desta maquete é a de Mucuri neste momento: o sol está onde ele está agora.'
    : m.live ? `O céu desta maquete é o de Mucuri neste momento: ${m.temp !== null ? Math.round(m.temp) + '°, ' : ''}${m.label}, ${wind}. As nuvens andam com o vento de verdade.`
    : `Simulação de tempo: ${m.label}, ${wind}. As nuvens andam com o vento.`;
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
let visible = false, last = performance.now(), riseStart = null, fAvg = .016, fN = 0, shadowAfterRise = false, windPh = 0, boltAt = -1e9, nextBolt = 0;
new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = performance.now(); requestAnimationFrame(loop); } }, { rootMargin: '60px' }).observe(section);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function loop(now) {
  if (!visible) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  readScroll();
  progS += (prog - progS) * (reduced ? 1 : Math.min(1, dt * 3.4));
  const tsBase = placeCamera(progS);
  if (!reduced) { // câmera respirando (leve movimento de drone parado; no chão, o balanço de quem caminha)
    const tt = now / 1000, amp = Math.max(camera.position.y * .012, .05) * (seg === NSEG - 1 ? 1 - THREE.MathUtils.smoothstep(segF, .2, 1) : 1);
    camera.position.x += Math.sin(tt * .31) * amp * 2; camera.position.z += Math.cos(tt * .23) * amp * 2; camera.position.y += Math.sin(tt * .47) * amp;
  }
  const upN = seg === 0 ? THREE.MathUtils.smoothstep(camera.position.y, DECK_Y - 60, DECK_Y + 160) : 0; // só na descida da abertura; nas vistas do alto o tempo continua aparecendo
  if (Math.abs(upN - upK) > .02 || ((upN === 0 || upN === 1) && upN !== upK)) { upK = upN; relight(); }
  // lotes sobem do chão em onda, do mar para a terra (depois de atravessar as nuvens)
  if (riseStart === null && seg >= 1 && section.getBoundingClientRect().top < innerHeight * .25) riseStart = now;
  const rt = riseStart === null ? -1 : (now - riseStart) / 1000;
  lotAnim.forEach(L => { const k = reduced ? 1 : THREE.MathUtils.clamp((rt - .25 - (-L.off) * .0022) / .9, 0, 1); const s = k === 1 ? 1 : Math.max(.001, 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2)); L.m.scale.y = s; L.e.scale.y = s; L.m.visible = L.e.visible = k > 0; });
  if (!shadowAfterRise && rt > 3.2) { shadowAfterRise = true; renderer.shadowMap.needsUpdate = true; }
  // gaivotas
  birds.forEach(B => { B.a += B.sp * dt; if (B.a > 900) B.a = -900; const [x, z] = AC(B.a, B.o + Math.sin(now / 2400 + B.ph) * 12); B.b.position.set(x, B.h + Math.sin(now / 1500 + B.ph) * 2, z); B.b.rotation.y = -Math.atan2(CV[1], CV[0]); const f = Math.sin(now / 140 + B.ph * 5) * .55; B.l.rotation.x = 0; B.l.rotation.z = f; B.r.rotation.z = -f; });
  // efeito miniatura: leve no chão (só profundidade), forte na vista em relevo, suave na planta
  const tsA = tsBase * (mobile ? .65 : 1);
  tsH.uniforms.uAmt.value = tsV.uniforms.uAmt.value = tsA;
  seaU.uTime.value = now / 1000;
  // vento de verdade: árvores e coqueiros balançam mais forte e mais rápido quando venta
  windPh += dt * (.75 + Math.min(WXd.wind, 45) / 40); WIND.value = windPh;
  WINDAMP.value = THREE.MathUtils.clamp(.55 + WXd.wind / 22, .55, 2.2);
  // nuvens (somem na vista em relevo e na planta, para não tapar os lotes) e suas sombras no chão
  const pp = seg + segF;
  cloudVis = 1 - THREE.MathUtils.smoothstep(pp, G_ISO - .45, G_ISO + .15);
  updateClouds(reduced ? 0 : dt, now / 1000);
  CSU.uCsOff.value.set(-clDrift.x / 1650, -clDrift.y / 1650);
  // lá no alto o ar é limpo: dá para ver o mar e a terra pelas falhas das nuvens
  fogAltK = seg === 0 ? THREE.MathUtils.lerp(.3, 1, THREE.MathUtils.smoothstep(segF, .45, 1)) : 1;
  const hiK = THREE.MathUtils.smoothstep(pp, G_ISO - .6, G_ISO + .1);
  scene.fog.density = seaU.uDens.value = THREE.MathUtils.lerp(fogBase, fogClear, hiK) * fogAltK;
  const deckA = seg === 0 ? 1 : seg === 1 ? 1 - THREE.MathUtils.smoothstep(segF, .1, .6) : 0;
  deck.visible = deckA > .001;
  if (deck.visible) {
    deck.position.x = camera.position.x; deck.position.z = camera.position.z;
    deckU.uA.value = deckA * (.82 + .18 * WXd.cover); deckU.uThr.value = THREE.MathUtils.lerp(.56, .38, WXd.cover);
    deckU.uOff.value.set(-clDrift.x / 5200, -clDrift.y / 5200);
  }
  // travessia: um véu de nuvem quando a câmera passa pela camada
  const mist = seg <= 1 ? Math.pow(THREE.MathUtils.clamp(1 - Math.abs(camera.position.y - 420) / 130, 0, 1), 1.3) * (.25 + .6 * deckK) : 0;
  section.style.setProperty('--mist', mist.toFixed(3));
  // chuva: só embaixo das nuvens
  if (WXd.rain > 0) { rain.visible = camera.position.y < 500; rainU.uTime.value = reduced ? 0 : now / 1000; rainU.uCam.value.copy(camera.position); }
  // trovoada: relâmpago clareia o céu de vez em quando
  if (WXd.storm && !reduced) {
    if (now > nextBolt) { boltAt = now; nextBolt = now + 7000 + Math.random() * 11000; }
    const e = (now - boltAt) / 1000, fl = e > .6 ? 0 : e < .07 ? 1 : e < .15 ? .15 : e < .22 ? .8 : Math.max(0, .5 - (e - .22) * 1.3);
    hemi.intensity = hemiBase * (1 + 2.4 * fl);
  }
  // partículas sobem e somem
  const a = motesGeo.attributes.position.array;
  for (let i = 0; i < NP; i++) { a[i * 3 + 1] += dt * (3 + mseed[i] * 5); if (a[i * 3 + 1] > 45) a[i * 3 + 1] = 0; }
  motesGeo.attributes.position.needsUpdate = true;
  motesMat.opacity = .55 + .35 * Math.sin(now / 900);
  const near = THREE.MathUtils.clamp(camera.position.y / 60, .14, 1); // no chão, brilhos menores (senão viram bolhas na lente)
  motesMat.size = 3.4 * near; winMat.size = 9 * Math.max(near, .35);
  matLot.emissiveIntensity = lotBase * (1 + .22 * Math.sin(now / 650));
  const ci = seg === 0 ? (upK > 0 ? 0 : 1) : seg === 1 ? 1 : seg < G_CRANE ? 2 : seg === G_CRANE ? 3 : seg === G_ISO ? (segF < .4 ? 3 : 4) : (segF < .45 ? 4 : 5);
  caps.forEach((c, i) => c.classList.toggle('on', i === ci));
  if (bar) bar.style.width = (progS * 100).toFixed(1) + '%';
  section.style.setProperty('--mq-end', THREE.MathUtils.smoothstep(progS, .9, 1).toFixed(3));
  const wantClose = pp > 1.8 && pp < 5.15;
  if (wantClose !== shClose) shadowZone(wantClose);
  // qualidade adaptativa: se o aparelho não segura, reduz a resolução (antes do render, para não mostrar um quadro vazio)
  fAvg = fAvg * .95 + dt * .05; fN++;
  if (fN > 45 && fAvg > .028 && PR > PR_MIN && !document.hidden) { PR = Math.max(PR_MIN, PR - .15); renderer.setPixelRatio(PR); resize(); fN = 0; }
  composer.render();
  requestAnimationFrame(loop);
}
addEventListener('resize', resize); resize();
document.addEventListener('ja:weather', e => setWeather(e.detail));
setCaption0(); if (X.weather && X.weather.ok) setWeather(X.weather);
setTime(X.currentDate ? X.currentDate() : new Date()); renderer.shadowMap.needsUpdate = true;
placeCamera(0); composer.render();
section.classList.add('ready');
