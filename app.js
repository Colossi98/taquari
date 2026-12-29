{
const M = window.TaquariModel;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 1) => (+v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const T = 240;
const UCOL = ['#4285f4', '#34a853', '#fbbc05', '#ea4335', '#ab47bc', '#00acc1', '#ff7043', '#7cb342'];
const UNAME = ['Alto Antas (Campos de Cima da Serra)', 'Rio Turvo', 'Médio Antas (Serra)', 'Rio Carreiro', 'Rio Guaporé', 'Taquari médio (Muçum–Encantado)', 'Rio Forqueta', 'Taquari baixo (Encantado–Lajeado)'];
const EVENTS = [[33.67, 'mai/2024']];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- state ---------------- */
const S = { tab: 'bacia', theta: 0.5, t: 0, playing: false, speed: 6, sched: Array.from({ length: 8 }, () => new Float32Array(T)), brush: false, bi: 10, bd: 12,
  lsrc: 'sim', lvMan: 19, lr: 0, cap: 25, layer: 'sat', hover: -1, challenge: null, scen: 'mai24' };
let P = {}, series = [], sinter = [], cities = [], rivers = [], bmeta = null, cmeta = null;

/* ---------------- loading ---------------- */
const files = ['params.json', 'basin_meta.json', 'cities.json', 'rivers.json', 'city_meta.json', 'basin_h.webp', 'basin_lab.webp', 'basin_tex_s.webp', 'city_a.webp', 'city_b.webp', 'city_c.webp', 'city_tex0_s.webp', 'city_tex1_s.webp'];
let got = 0;
function prog(name) { got++; $('ld-bar').style.width = (got / files.length * 100) + '%'; $('ld-txt').textContent = `${got} de ${files.length} arquivos · ${name}`; }
const loadJSON = f => fetch(f).then(r => r.json()).then(j => (prog(f), j));
const loadImg = f => new Promise((res, rej) => { const im = new Image(); im.onload = () => (prog(f), res(im)); im.onerror = rej; im.src = f; });
function pixels(im) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; }

/* ---------------- three setup ---------------- */
const canvas = $('gl');
const LOWEND = matchMedia('(max-width:900px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(LOWEND ? 1.5 : 2, devicePixelRatio || 1)); renderer.setClearColor(0x000000, 0); }
catch (e) { renderer = null; }
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000);
const controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.47;
const sceneB = new THREE.Scene(), sceneC = new THREE.Scene();
const sun = new THREE.Vector3(-0.5, 0.75, 0.35).normalize();
let viewB = { pos: new THREE.Vector3(-35, 78, 128), tgt: new THREE.Vector3(-12, 0, 2) };
let viewC = { pos: new THREE.Vector3(30, 90, 120), tgt: new THREE.Vector3(0, 0, 5) };
function resize() { const r = $('stage').getBoundingClientRect(); if (renderer) renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
const ro = new ResizeObserver(resize); ro.observe($('stage'));

/* ---------------- basin ---------------- */
let BW, BH, Bh, Bkm = [1, 1], EXB = 9, basinMesh, basinMat, labArr, labW, labH, riverMesh, riverGeo, rvMeta = [], rainLines, rainGeo, cloudGroup;
function bHeightAt(u, v) { // bilinear in mesh grid, km
  const x = cl(u, 0, 1) * (BW - 1), y = cl(v, 0, 1) * (BH - 1), x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(BW - 1, x0 + 1), y1 = Math.min(BH - 1, y0 + 1), fx = x - x0, fy = y - y0;
  const h = Bh[y0 * BW + x0] * (1 - fx) * (1 - fy) + Bh[y0 * BW + x1] * fx * (1 - fy) + Bh[y1 * BW + x0] * (1 - fx) * fy + Bh[y1 * BW + x1] * fx * fy;
  return h / 1000 * EXB;
}
const bxy = (u, v) => [(u - 0.5) * Bkm[0], (v - 0.5) * Bkm[1]];
function unitAt(u, v) { const x = Math.floor(cl(u, 0, 0.9999) * labW), y = Math.floor(cl(v, 0, 0.9999) * labH); return Math.round(labArr[(y * labW + x) * 4] / 30) - 1; }

function gridGeometry(W, H, heightFn, wkm, hkm) {
  const pos = new Float32Array(W * H * 3), uv = new Float32Array(W * H * 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, u = i / (W - 1), v = j / (H - 1);
    pos[k * 3] = (u - 0.5) * wkm; pos[k * 3 + 1] = heightFn(k); pos[k * 3 + 2] = (v - 0.5) * hkm; uv[k * 2] = u; uv[k * 2 + 1] = 1 - v;
  }
  const idx = new Uint32Array((W - 1) * (H - 1) * 6); let n = 0;
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

const terrainVS = `varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main(){ vUv=uv; vN=normalMatrix*normal; vN=normal; vec4 wp=modelMatrix*vec4(position,1.0); vP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`;
const basinFS = `uniform sampler2D tex; uniform sampler2D lab; uniform vec3 sun; uniform float rain[8]; uniform float wet[8]; uniform float hover; uniform float time; uniform vec2 px; uniform float storm;
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p*=2.1;a*=.5;}return s;}
float uid(vec2 uv){return floor(texture2D(lab,uv).r*255./30.+.5);}
void main(){ vec3 c=texture2D(tex,vUv).rgb; c=c*1.06; vec3 n=normalize(vN); float d=max(dot(n,sun),0.); float sh=0.82+0.3*d;
 vec2 luv=vec2(vUv.x,1.-vUv.y); float id=uid(luv); float r=0.,w=0.; for(int i=0;i<8;i++){ if(abs(id-float(i+1))<.5){ r=rain[i]; w=wet[i]; } }
 float edge=0.; if(id>0.5){ float a=uid(luv+vec2(px.x,0.)),b=uid(luv-vec2(px.x,0.)),e=uid(luv+vec2(0.,px.y)),f=uid(luv-vec2(0.,px.y)); edge=step(.5,abs(a-id)+abs(b-id)+abs(e-id)+abs(f-id)); }
 vec3 col=c*sh; if(id<0.5){ col=mix(col,vec3(dot(col,vec3(.33))),.3)*.78; }
 col=mix(col,col*vec3(.72,.8,.86),cl01(w));
 float cloud=fbm(vP.xz*.035+vec2(time*.02,time*.012)); float cs=smoothstep(.0,1.,r)*(.55+.45*cloud); col*=1.-.55*cs;
 if(abs(id-hover)<.5){ col=mix(col,vec3(1.,.85,.6),.18); }
 col=mix(col,vec3(1.,1.,.95),edge*.55); col*=1.-.35*storm; gl_FragColor=vec4(col,1.); }`.replace('cl01(w)', 'clamp(w,0.,1.)');

function buildBasin(imH, imLab, imTex) {
  BW = bmeta.mesh[0]; BH = bmeta.mesh[1];
  const d = pixels(imH); Bh = new Float32Array(BW * BH);
  for (let i = 0; i < BW * BH; i++) Bh[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 20 - 50;
  const pxkm = bmeta.pxm / 1000; Bkm = [(bmeta.crop[3] - bmeta.crop[2]) * pxkm, (bmeta.crop[1] - bmeta.crop[0]) * pxkm];
  labArr = pixels(imLab); labW = imLab.width; labH = imLab.height;
  const st = LOWEND ? 2 : 1, GW = Math.floor((BW - 1) / st) + 1, GH = Math.floor((BH - 1) / st) + 1;
  const g = gridGeometry(GW, GH, k => Bh[Math.floor(k / GW) * st * BW + (k % GW) * st] / 1000 * EXB, Bkm[0] * (GW - 1) * st / (BW - 1), Bkm[1] * (GH - 1) * st / (BH - 1));
  if (st > 1) g.translate(-(Bkm[0] - Bkm[0] * (GW - 1) * st / (BW - 1)) / 2, 0, -(Bkm[1] - Bkm[1] * (GH - 1) * st / (BH - 1)) / 2);
  const tex = new THREE.Texture(imTex); tex.needsUpdate = true; tex.anisotropy = 4; tex.minFilter = THREE.LinearMipMapLinearFilter;
  const lt = new THREE.DataTexture(new Uint8Array(labArr), labW, labH, THREE.RGBAFormat); lt.magFilter = lt.minFilter = THREE.NearestFilter; lt.flipY = false; lt.needsUpdate = true;
  basinMat = new THREE.ShaderMaterial({ vertexShader: terrainVS, fragmentShader: basinFS, uniforms: { tex: { value: tex }, lab: { value: lt }, sun: { value: sun }, rain: { value: new Array(8).fill(0) }, wet: { value: new Array(8).fill(0) }, hover: { value: -1 }, time: { value: 0 }, px: { value: new THREE.Vector2(1.5 / labW, 1.5 / labH) }, storm: { value: 0 } } });
  basinMesh = new THREE.Mesh(g, basinMat); sceneB.add(basinMesh);
  // skirt / base
  const base = new THREE.Mesh(new THREE.BoxGeometry(Bkm[0], 2, Bkm[1]), new THREE.MeshBasicMaterial({ color: 0x0a1114 })); base.position.y = -1.05; sceneB.add(base);
  buildRivers(); buildRain(); buildClouds();
  sceneB.background = null; sceneB.fog = new THREE.Fog(0x4a6472, 240, 560);
}

const riverVS = `attribute float aFlow; attribute float aDist; attribute float aSide; varying float vF; varying float vD; varying float vS; void main(){ vF=aFlow; vD=aDist; vS=aSide; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `;
const riverFS = `uniform float time; varying float vF; varying float vD; varying float vS; void main(){ float r=clamp(vF,0.,3.); vec3 calm=vec3(.35,.72,.9), high=vec3(.95,.62,.25), ext=vec3(.92,.25,.2);
 vec3 c=r<1.?mix(calm,high,r):mix(high,ext,clamp(r-1.,0.,1.)); float wave=.5+.5*sin(vD*.9+time*(2.+3.*r)); c+=vec3(.25)*smoothstep(.75,1.,wave)*clamp(r,0.,1.);
 float a=1.-smoothstep(.55,1.,abs(vS)); gl_FragColor=vec4(c,a*(.75+.25*clamp(r,0.,1.))); }`;
function buildRivers() {
  rivers.forEach(ln => ln.forEach(v => { v.wz = bxy(v[0], v[1]); v.y = bHeightAt(v[0], v[1]) + 0.12; }));
  let nv = 0; rivers.forEach(ln => nv += ln.length * 2);
  const pos = new Float32Array(nv * 3), fl = new Float32Array(nv), ds = new Float32Array(nv), sd = new Float32Array(nv), idx = []; let k = 0;
  rvMeta = [];
  rivers.forEach(ln => {
    const start = k;
    for (let i = 0; i < ln.length; i++) {
      const a = ln[Math.max(0, i - 1)], b = ln[Math.min(ln.length - 1, i + 1)], v = ln[i];
      let dx = b.wz[0] - a.wz[0], dz = b.wz[1] - a.wz[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const wdt = 0.12 + 0.22 * Math.log10(Math.max(v[2], 100) / 100) * 1.6;
      for (const s of [-1, 1]) { pos[k * 3] = v.wz[0] - dz * wdt * s; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.wz[1] + dx * wdt * s; ds[k] = v[3]; sd[k] = s; k++; }
      rvMeta.push({ v, base: wdt, i0: k - 2 });
      if (i > 0) { const p = k - 4; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
    }
  });
  riverGeo = new THREE.BufferGeometry(); riverGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); riverGeo.setAttribute('aFlow', new THREE.BufferAttribute(fl, 1)); riverGeo.setAttribute('aDist', new THREE.BufferAttribute(ds, 1)); riverGeo.setAttribute('aSide', new THREE.BufferAttribute(sd, 1)); riverGeo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ vertexShader: riverVS, fragmentShader: riverFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 } } });
  riverMesh = new THREE.Mesh(riverGeo, mat); riverMesh.renderOrder = 2; sceneB.add(riverMesh);
}
function updateRivers(t) {
  const ti = Math.min(T - 1, Math.floor(t)); const pos = riverGeo.attributes.position.array, fl = riverGeo.attributes.aFlow.array;
  const uo = tt => series[Math.max(0, Math.min(T - 1, tt))].units;
  for (const m of rvMeta) {
    const v = m.v, u = v[4] - 1; let q = u >= 0 ? v[5] * uo(ti)[u] : 0;
    for (const [a, d] of v[6]) q += uo(ti - Math.round(d / (P.v * 3.6)))[a - 1];
    const r = q / (v[2] * 0.23 * M.AREA_FIX);
    fl[m.i0] = fl[m.i0 + 1] = r;
    const w = m.base * (1 + 1.3 * cl(r, 0, 2.5));
    // widen around center line
    const cx = (pos[m.i0 * 3] + pos[m.i0 * 3 + 3]) / 2, cz = (pos[m.i0 * 3 + 2] + pos[m.i0 * 3 + 5]) / 2;
    let dx = pos[m.i0 * 3 + 3] - cx, dz = pos[m.i0 * 3 + 5] - cz; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    pos[m.i0 * 3] = cx - dx * w; pos[m.i0 * 3 + 2] = cz - dz * w; pos[m.i0 * 3 + 3] = cx + dx * w; pos[m.i0 * 3 + 5] = cz + dz * w;
  }
  riverGeo.attributes.aFlow.needsUpdate = true; riverGeo.attributes.position.needsUpdate = true;
}
// rain streaks + clouds over raining units
let unitSamples = [];
function buildRain() {
  unitSamples = Array.from({ length: 8 }, () => []);
  let tries = 0; while (tries++ < 60000) { const u = Math.random(), v = Math.random(), id = unitAt(u, v); if (id >= 0 && unitSamples[id].length < 400) unitSamples[id].push([u, v]); }
  const N = 5000; rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); rainGeo.setDrawRange(0, 0);
  rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbfd6e6, transparent: true, opacity: 0.55 })); sceneB.add(rainLines);
  rainLines.userData = { drops: Array.from({ length: N }, () => ({ u: 0, x: 0, y: -1, z: 0, s: 0.7 + Math.random() * 0.6 })) };
}
function cloudTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 6, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
function buildClouds() {
  cloudGroup = new THREE.Group(); const tx = cloudTex();
  for (let u = 0; u < 8; u++) for (let k = 0; k < 9; k++) {
    const smp = unitSamples[u][Math.floor(Math.random() * unitSamples[u].length)] || [0.5, 0.5];
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: 0x8a949b, transparent: true, opacity: 0, depthWrite: false }));
    const [x, z] = bxy(smp[0], smp[1]); sp.position.set(x, 20 + Math.random() * 6, z); const s = 22 + Math.random() * 20; sp.scale.set(s, s * 0.55, 1); sp.userData = { u, ph: Math.random() * 6, x, z };
    cloudGroup.add(sp);
  }
  sceneB.add(cloudGroup);
}
function updateRainBasin(dt, ti) {
  const d = rainLines.userData.drops, pos = rainGeo.attributes.position.array; let n = 0;
  const now = S.sched.map(a => a[ti] || 0);
  for (let i = 0; i < d.length; i++) {
    const p = d[i];
    if (p.y < 0) { // respawn by weight
      const tot = now.reduce((a, b) => a + b, 0); if (tot <= 0.05) continue;
      let r = Math.random() * tot, u = 0; for (; u < 7; u++) { r -= now[u]; if (r <= 0) break; }
      if (Math.random() > cl(now[u] / 25, 0.15, 1)) continue;
      const smp = unitSamples[u][Math.floor(Math.random() * unitSamples[u].length)]; if (!smp) continue;
      const [x, z] = bxy(smp[0] + (Math.random() - .5) * .01, smp[1] + (Math.random() - .5) * .01); p.x = x; p.z = z; p.g = bHeightAt(smp[0], smp[1]); p.y = p.g + 8 + Math.random() * 12; p.u = u;
    }
    p.y -= dt * 28 * p.s; if (p.y < p.g) { p.y = -1; continue; }
    if (n < d.length) { pos[n * 6] = p.x; pos[n * 6 + 1] = p.y; pos[n * 6 + 2] = p.z; pos[n * 6 + 3] = p.x + 0.08; pos[n * 6 + 4] = p.y + 1.1; pos[n * 6 + 5] = p.z; n++; }
  }
  rainGeo.setDrawRange(0, n * 2); rainGeo.attributes.position.needsUpdate = true;
  for (const sp of cloudGroup.children) { const r = now[sp.userData.u]; const o = cl(r / 12, 0, 0.85); sp.material.opacity += (o - sp.material.opacity) * cl(dt * 2); sp.position.x = sp.userData.x + Math.sin(clock + sp.userData.ph) * 2; }
}

/* ---------------- city ---------------- */
let CW, CH, CE, Cthr, Crel, Chand, Cnear, Curb, Cseed, CX = [1, 1], EXC = 2.2, cityMat, waterMat, cityMesh, waterMesh, cRain, cRainGeo;
function buildCity(ia, ib, ic, itexs) {
  CW = cmeta.W; CH = cmeta.H; const a = pixels(ia), b = pixels(ib), c = pixels(ic); const n = CW * CH;
  CE = new Float32Array(n); Cthr = new Float32Array(n); Crel = new Float32Array(n); Chand = new Float32Array(n); Cnear = new Float32Array(n); Curb = new Float32Array(n); Cseed = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const j = i * 4; CE[i] = (a[j] * 256 + a[j + 1]) / 50 - 20; Curb[i] = a[j + 2] / 255; Cthr[i] = (b[j] * 256 + b[j + 1]) / 50; const off = (b[j + 2] - 128) / 20; Crel[i] = CE[i] - off; Chand[i] = c[j] / 4; Cnear[i] = c[j + 1] / 255; Cseed[i] = c[j + 2] > 127 ? 1 : 0; }
  CX = [CW * cmeta.px / 100, CH * cmeta.px / 100];
  // data texture: R thr, G rel, B hand, A near  (10–48 m mapped to bytes)
  const towns = cmeta.labels.filter(l => l.k === 'city').map(l => [l.x * CW, l.y * CH, (l.n === 'Lajeado' ? 4.2 : l.n === 'Estrela' ? 2.6 : 2.0) * 1000 / cmeta.px]);
  const cmask = new Float32Array(n);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { let m = 0; for (const [x, y, r] of towns) { const d = Math.hypot(i - x, j - y) / r; m = Math.max(m, cl(1.4 - d * 1.4)); } cmask[j * CW + i] = cl(m); }
  for (let i = 0; i < n; i++) Cnear[i] *= cmask[i];
  const dt = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { dt[i * 4] = cl(Math.round((Cthr[i] - 10) / 0.15), 0, 255); dt[i * 4 + 1] = cl(Math.round((Crel[i] - 10) / 0.15), 0, 255); dt[i * 4 + 2] = cl(Math.round(Chand[i] * 20), 0, 255); dt[i * 4 + 3] = Math.round(Cnear[i] * 255); }
  const dtex = new THREE.DataTexture(dt, CW, CH, THREE.RGBAFormat); dtex.magFilter = dtex.minFilter = THREE.LinearFilter; dtex.flipY = false; dtex.needsUpdate = true;
  const maxA = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
  const texs = itexs.map(im => { const t = new THREE.Texture(im); t.needsUpdate = true; t.anisotropy = Math.min(8, maxA); t.minFilter = THREE.LinearMipMapLinearFilter; return t; });
  const step = 2, W2 = Math.floor((CW - 1) / step) + 1, H2 = Math.floor((CH - 1) / step) + 1;
  const wkm = (W2 - 1) * step * cmeta.px / 100, hkm = (H2 - 1) * step * cmeta.px / 100;
  const hAt = (i, j) => CE[Math.min(CH - 1, j * step) * CW + Math.min(CW - 1, i * step)] / 100 * EXC;
  const split = 0.5;
  const cityFS = `uniform sampler2D tex; uniform sampler2D dat; uniform vec3 sun; uniform float level; uniform float risk; uniform float wetness; uniform float storm; uniform float off; uniform float scl; uniform sampler2D core; uniform vec4 crect; uniform float coreOn; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main(){ float vf=1.-vUv.y; vec2 tu=vec2(vUv.x,1.-clamp((vf-off)/scl,0.,1.)); vec3 c=texture2D(tex,tu).rgb;
   vec2 cu=vec2((vUv.x-crect.x)/(crect.z-crect.x),(vf-crect.y)/(crect.w-crect.y)); if(coreOn>.5&&cu.x>0.&&cu.x<1.&&cu.y>0.&&cu.y<1.){ vec3 cc=texture2D(core,vec2(cu.x,1.-cu.y)).rgb; float e=min(min(cu.x,1.-cu.x),min(cu.y,1.-cu.y)); c=mix(c,cc,smoothstep(0.,.03,e)); }
   c=pow(c,vec3(.92))*1.08; vec3 n=normalize(vN); float d=max(dot(n,sun),0.); vec3 col=c*(.72+.42*d);
   vec4 D=texture2D(dat,vec2(vUv.x,1.-vUv.y)); float thr=10.+D.r*255.*.15; float rel=10.+D.g*255.*.15;
   if(risk>.5){ vec3 rc=thr<19.?vec3(.85,.15,.15):thr<25.?vec3(.95,.45,.15):thr<30.?vec3(.98,.75,.2):thr<33.67?vec3(.98,.95,.5):vec3(0.); if(thr<33.67) col=mix(col,rc,.5); }
   float wetEdge=smoothstep(1.2,0.,thr-level); col=mix(col,col*vec3(.55,.5,.45),wetEdge*.6);
   col*=1.-.18*wetness; col*=1.-.3*storm; gl_FragColor=vec4(col,1.);} `;
  cityMat = []; cityMesh = [];
  const js = Math.round(split * (H2 - 1));
  [[0, js, 0, js / (H2 - 1)], [js, H2 - 1, js / (H2 - 1), 1 - js / (H2 - 1)]].forEach(([j0, j1, off, scl], k) => {
    const rows = j1 - j0 + 1, pos = new Float32Array(W2 * rows * 3), uv = new Float32Array(W2 * rows * 2);
    for (let j = j0; j <= j1; j++) for (let i = 0; i < W2; i++) { const q = (j - j0) * W2 + i, u = i / (W2 - 1), v = j / (H2 - 1); pos[q * 3] = (u - .5) * wkm; pos[q * 3 + 1] = hAt(i, j); pos[q * 3 + 2] = (v - .5) * hkm; uv[q * 2] = u; uv[q * 2 + 1] = 1 - v; }
    const idx = new Uint32Array((W2 - 1) * (rows - 1) * 6); let n2 = 0;
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < W2 - 1; i++) { const a = j * W2 + i, b = a + 1, c = a + W2, d = c + 1; idx[n2++] = a; idx[n2++] = c; idx[n2++] = b; idx[n2++] = b; idx[n2++] = c; idx[n2++] = d; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({ vertexShader: terrainVS, fragmentShader: cityFS, uniforms: { tex: { value: texs[k] }, dat: { value: dtex }, sun: { value: sun }, level: { value: 13 }, risk: { value: 0 }, wetness: { value: 0 }, storm: { value: 0 }, off: { value: off }, scl: { value: scl }, core: { value: new THREE.Texture() }, crect: { value: new THREE.Vector4(...(cmeta.core || [0, 0, 0, 0])) }, coreOn: { value: 0 } } });
    const mesh = new THREE.Mesh(g, m); sceneC.add(mesh); cityMat.push(m); cityMesh.push(mesh);
  });
  // water surface mesh
  const wvs = `uniform sampler2D dat; uniform float level; uniform float hint; uniform float ex; attribute float aE; varying float vDep; varying float vKind; varying vec3 vP; varying vec2 vUv;
  void main(){ vUv=uv; vec4 D=texture2D(dat,vec2(uv.x,1.-uv.y)); float thr=10.+D.r*255.*.15; float rel=10.+D.g*255.*.15; float hand=D.b*255./20.; float near=D.a;
   float surf=aE-5.; vKind=0.; if(level>=thr){ surf=rel+(level-rel)+(aE-rel>0.?0.:0.); surf=level+(aE-rel); vKind=1.; }
   else if(near>.25 && hand<hint){ surf=aE-hand+hint; vKind=2.; }
   if(thr<10.5){ surf=max(surf,aE+.7); vKind=1.; }
   vDep=surf-aE; vec3 p=position; p.y=surf/100.*ex+.02; vec4 wp=modelMatrix*vec4(p,1.); vP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`.replace('surf=rel+(level-rel)+(aE-rel>0.?0.:0.); ', '');
  const wfs = `uniform float time; uniform vec3 sun; uniform vec3 cam; varying float vDep; varying float vKind; varying vec3 vP; varying vec2 vUv;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  void main(){ if(vKind<.5||vDep<.04) discard; float dep=vDep; vec2 q=vP.xz*2.2; float t=time;
   float n1=noise(q+vec2(t*.5,t*.8)),n2=noise(q*2.7-vec2(t*.9,t*.2)),n3=noise(q*7.+vec2(t*1.7,-t*1.1));
   vec3 nrm=normalize(vec3((n1-.5)*.5+(n3-.5)*.15,1.,(n2-.5)*.5+(n3-.5)*.15));
   vec3 shallow=vKind>1.5?vec3(.40,.48,.50):vec3(.62,.50,.34); vec3 deep=vKind>1.5?vec3(.18,.26,.30):vec3(.36,.26,.15);
   vec3 c=mix(shallow,deep,clamp(dep/3.,0.,1.));
   vec3 v=normalize(cam-vP); vec3 h=normalize(v+sun); float sp=pow(max(dot(nrm,h),0.),80.)*.55;
   float fr=pow(1.-max(dot(nrm,v),0.),4.); vec3 sky=mix(vec3(.55,.66,.74),vec3(.86,.9,.95),clamp(nrm.y,0.,1.));
   c=mix(c*(.75+.35*max(dot(nrm,sun),0.)),sky,fr*.45)+sp;
   float foam=smoothstep(.35,0.,dep)*(.55+.45*n3); c=mix(c,vec3(.86,.82,.74),foam*.65);
   gl_FragColor=vec4(c,clamp(.5+dep*.4,0.,.95));} `;
  const wg = gridGeometry(W2, H2, k => 0, wkm, hkm);
  const aE = new Float32Array(W2 * H2); for (let k = 0; k < W2 * H2; k++) { const i = (k % W2) * step, j = Math.floor(k / W2) * step; aE[k] = CE[j * CW + i]; }
  wg.setAttribute('aE', new THREE.BufferAttribute(aE, 1));
  waterMat = new THREE.ShaderMaterial({ vertexShader: wvs, fragmentShader: wfs, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { dat: { value: dtex }, level: { value: 13 }, hint: { value: 0 }, ex: { value: EXC }, time: { value: 0 }, sun: { value: sun }, cam: { value: new THREE.Vector3() } } });
  waterMesh = new THREE.Mesh(wg, waterMat); waterMesh.renderOrder = 2; waterMesh.frustumCulled = false; sceneC.add(waterMesh);
  const base = new THREE.Mesh(new THREE.BoxGeometry(CX[0], 1, CX[1]), new THREE.MeshBasicMaterial({ color: 0x0a1114 })); base.position.y = -0.2; sceneC.add(base);
  // rain over city
  const N = 4000; cRainGeo = new THREE.BufferGeometry(); cRainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  cRain = new THREE.LineSegments(cRainGeo, new THREE.LineBasicMaterial({ color: 0xc8d8e4, transparent: true, opacity: 0.5 })); cRain.frustumCulled = false; sceneC.add(cRain);
  cRain.userData = Array.from({ length: N }, () => ({ x: (Math.random() - .5) * CX[0], z: (Math.random() - .5) * CX[1], y: Math.random() * 30, s: .7 + Math.random() * .6 }));
  sceneC.background = null; sceneC.fog = new THREE.Fog(0x4a6472, 150, 440);
}
function updateRainCity(dt, mmh) {
  const pos = cRainGeo.attributes.position.array, d = cRain.userData; const n = Math.round(cl(mmh / 60, 0, 1) ** 0.7 * d.length);
  for (let i = 0; i < n; i++) { const p = d[i]; p.y -= dt * 40 * p.s; if (p.y < 0) { p.y = 25 + Math.random() * 10; p.x = (Math.random() - .5) * CX[0]; p.z = (Math.random() - .5) * CX[1]; }
    pos[i * 6] = p.x; pos[i * 6 + 1] = p.y; pos[i * 6 + 2] = p.z; pos[i * 6 + 3] = p.x + .15; pos[i * 6 + 4] = p.y + 1.4; pos[i * 6 + 5] = p.z; }
  cRainGeo.setDrawRange(0, n * 2); cRainGeo.attributes.position.needsUpdate = true;
}

/* ---------------- prédios 3D (contornos Microsoft, alturas estimadas) ---------------- */
let bldMesh = null;
function buildBuildings(buf) {
  if (!buf || !CE) return; const dv = new DataView(buf), n = dv.getUint32(0, true); let o = 4;
  const minA = LOWEND ? 90 : 0, pos = [], col = [], px2 = cmeta.px * cmeta.px;
  const sh = Math.hypot(sun.x, sun.z) || 1, sx = sun.x / sh, sz = sun.z / sh;
  const X = c => (c / CW - .5) * CX[0], Z = r => (r / CH - .5) * CX[1];
  const tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
  for (let b = 0; b < n; b++) {
    const nv = dv.getUint8(o), ht = dv.getUint8(o + 1) / 2, r = dv.getUint8(o + 2) / 255, g = dv.getUint8(o + 3) / 255, bl = dv.getUint8(o + 4) / 255; o += 5;
    const P = []; for (let k = 0; k < nv; k++) { P.push([dv.getUint16(o, true) / 60, dv.getUint16(o + 2, true) / 60]); o += 4; }
    let A = 0; for (let k = 0; k < nv; k++) { const p = P[k], q = P[(k + 1) % nv]; A += p[0] * q[1] - q[0] * p[1]; }
    if (Math.abs(A) / 2 * px2 < minA) continue;
    let base = 1e9; for (const [c, rw] of P) { const k = Math.min(CH - 1, Math.max(0, Math.round(rw))) * CW + Math.min(CW - 1, Math.max(0, Math.round(c))); base = Math.min(base, CE[k]); }
    const y0 = base / 100 * EXC - 0.03, y1 = (base + ht) / 100 * EXC;
    const roof = [Math.min(1, r * 1.1), Math.min(1, g * 1.1), Math.min(1, bl * 1.1)], wall = [roof[0] * .3 + .64, roof[1] * .3 + .61, roof[2] * .3 + .57];
    for (let k = 0; k < nv; k++) { const p = P[k], q = P[(k + 1) % nv], x0 = X(p[0]), z0 = Z(p[1]), x1 = X(q[0]), z1 = Z(q[1]);
      let nx = z1 - z0, nz = -(x1 - x0); if (A < 0) { nx = -nx; nz = -nz; } const L = Math.hypot(nx, nz) || 1;
      const f = .58 + .42 * Math.max(0, (nx * sx + nz * sz) / L), top = wall.map(v => v * f), bot = wall.map(v => v * f * .72);
      tri([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], bot, bot, top); tri([x0, y0, z0], [x1, y1, z1], [x0, y1, z0], bot, top, top); }
    const T2 = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const [a, b2, c] of T2) tri([X(P[a][0]), y1, Z(P[a][1])], [X(P[b2][0]), y1, Z(P[b2][1])], [X(P[c][0]), y1, Z(P[c][1])], roof, roof, roof);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  bldMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); sceneC.add(bldMesh);
}

/* ---------------- simulation ---------------- */
function recompute() {
  const sim = M.makeSim(S.theta, P); series = [];
  for (let t = 0; t < T; t++) series.push(sim.step(S.sched.map(a => a[t])));
  if (S.h0 != null) { const dQ = qOf(S.h0) - series[0].Q; for (let t = 0; t < T; t++) { const r = series[t]; r.Q = Math.max(1, r.Q + dQ * Math.exp(-t / 72)); r.h = M.levelFromQ(r.Q); } }
  let W = 0; sinter = [];
  for (let t = 0; t < T; t++) {
    const r = series[t];
    const local = S.sched[7][t];
    const bw = cl(1 - (r.h - 16) / 5, 0.1, 1);
    W = Math.max(0, W + local - S.cap * bw);
    sinter.push({ W, bw });
  }
  drawCharts(); drawSim(); updateUnitsList(); dirtyRivers = true;
}
let dirtyRivers = true, lastTi = -1;
function scenario(key) {
  S.sched.forEach(a => a.fill(0)); S.scen = key; S.h0 = null;
  const set = (tot, dur, th, t0 = 6) => { S.theta = th; for (let u = 0; u < 8; u++) for (let t = 0; t < T; t++) S.sched[u][t] = M.hyeto(tot[u], dur, t0, t); };
  if (key === 'set23') set([190, 220, 180, 260, 250, 180, 160, 120], 40, 0.8);
  if (key === 'hoje' && LIVE && PREV) { S.theta = PREV.th0; LIVE.rain.h.forEach((a, u) => { for (let t = 0; t < Math.min(T, LIVE.rain.horizon, a.length); t++) S.sched[u][t] = a[t]; }); }
  if (key === 'mai24') set([420, 340, 520, 390, 430, 450, 560, 410], 120, 0.95);
  if (key === 'jul26') set([60, 90, 80, 170, 160, 100, 110, 80], 32, 0.7);
  if (key === 'serra') set([220, 0, 0, 0, 0, 0, 0, 0], 24, 0.6);
  if (key === 'forq') set([0, 0, 0, 0, 0, 0, 180, 0], 14, 0.6);
  if (key === 'local') set([0, 0, 0, 0, 0, 0, 0, 90], 4, 0.5, 10);
  if (key === 'limpo') S.theta = S.theta;
  syncSoil(); recompute(); setT(0);
}
const SCEN = [['hoje', 'Previsão de hoje'], ['mai24', 'Mai/2024 · recorde'], ['serra', 'Chuva só nos Campos de Cima da Serra'], ['forq', 'Temporal no Forqueta'], ['local', 'Temporal só em Lajeado']];
$('scen').innerHTML = SCEN.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('');
$('scen').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; endChallenge(true); scenario(b.dataset.k); markScen(); });
function markScen() { $('scen').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === S.scen)); }
function syncSoil() { for (const id of ['soil', 'soil2']) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', Math.abs(+b.dataset.v - S.theta) < 0.21 && (b.dataset.v === nearestSoil()))); }
const nearestSoil = () => ['0.2', '0.5', '0.9'].reduce((a, b) => Math.abs(+b - S.theta) < Math.abs(+a - S.theta) ? b : a);
for (const id of ['soil', 'soil2']) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.theta = +b.dataset.v; syncSoil(); recompute(); if (S.tab === 'chuva') buildThrTable(); });

function status(h) { if (h >= 19) return ['Inundação', 'var(--red)']; if (h >= 17) return ['Alerta', 'var(--org)']; if (h >= 15) return ['Atenção', 'var(--yel)']; return ['Normal', 'var(--ok)']; }
const fmtT = t => { if (S.scen === 'hoje' && LIVE) { const d = new Date(pdate(LIVE.start).getTime() + Math.floor(t) * 36e5); return `${cap(WDs[d.getDay()])} ${dm(d)} · ${String(d.getHours()).padStart(2, '0')}h`; } const d = Math.floor(t / 24) + 1, h = Math.floor(t % 24); return `Dia ${d} · ${String(h).padStart(2, '0')}h`; };
function setT(t) { S.t = cl(t, 0, T - 1); $('tslider').value = S.t; }
$('tslider').addEventListener('input', e => { S.t = +e.target.value; });
$('play').addEventListener('click', () => { S.playing = !S.playing; if (S.t >= T - 1.5) S.t = 0; $('play').setAttribute('aria-pressed', S.playing); $('play').textContent = S.playing ? '❚❚' : '▶'; });
$('speed').addEventListener('change', e => S.speed = +e.target.value);

/* ---------------- charts ---------------- */
function prepCanvas(c) { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); c.width = Math.max(10, r.width * d); c.height = Math.max(10, r.height * d); const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return [x, r.width, r.height]; }
function drawCharts() {
  if (!series.length) return;
  const hide = S.challenge && !S.challenge.done;
  const tmax = hide ? Math.floor(S.t) : T - 1;
  { const [x, w, h] = prepCanvas($('c-level')); x.clearRect(0, 0, w, h); const L = 36, Bm = 11, pl = 30, pr = 6, pt = 8, pb = 18;
    const X = t => pl + t / (T - 1) * (w - pl - pr), Y = v => pt + (L - v) / (L - Bm) * (h - pt - pb);
    [[19, 36, 'rgba(235,87,87,.12)'], [17, 19, 'rgba(242,153,74,.12)'], [15, 17, 'rgba(242,201,76,.1)']].forEach(([a, b, c]) => { x.fillStyle = c; x.fillRect(pl, Y(b), w - pl - pr, Y(a) - Y(b)); });
    x.fillStyle = '#9fb2b7'; x.font = '12px Barlow,sans-serif'; [15, 19, 25, 30, 35].forEach(v => { x.fillText(v, 4, Y(v) + 4); x.strokeStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.moveTo(pl, Y(v)); x.lineTo(w - pr, Y(v)); x.stroke(); });
    EVENTS.forEach(([v, n]) => { x.strokeStyle = 'rgba(211,154,92,.35)'; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(pl, Y(v)); x.lineTo(w - pr, Y(v)); x.stroke(); x.setLineDash([]); x.fillStyle = 'rgba(211,154,92,.8)'; x.fillText(n, w - pr - 54, Y(v) - 3); });
    x.strokeStyle = '#5fb7d4'; x.lineWidth = 2; x.beginPath(); for (let t = 0; t <= tmax; t++) { const v = series[t].h; t ? x.lineTo(X(t), Y(v)) : x.moveTo(X(t), Y(v)); } x.stroke(); x.lineWidth = 1;
    if (!hide) { x.fillStyle = 'rgba(95,183,212,.12)'; x.beginPath(); for (let t = 0; t < T; t++) x.lineTo(X(t), Y(series[t].h + 1.5)); for (let t = T - 1; t >= 0; t--) x.lineTo(X(t), Y(series[t].h - 1.5)); x.fill(); }
    x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(X(S.t), pt); x.lineTo(X(S.t), h - pb); x.stroke();
    x.fillStyle = '#9fb2b7'; for (let d = 0; d < 10; d++) x.fillText('d' + (d + 1), X(d * 24) + 2, h - 4);
  }
  { const [x, w, h] = prepCanvas($('c-flow')); x.clearRect(0, 0, w, h); const pl = 30, pr = 6, pt = 8, pb = 18; const X = t => pl + t / (T - 1) * (w - pl - pr);
    const areas = M.UNITS.map(u => u.A), At = areas.reduce((a, b) => a + b, 0); let rmax = 1; const rm = [];
    for (let t = 0; t <= tmax; t++) { let s = 0; for (let u = 0; u < 8; u++) s += S.sched[u][t] * areas[u]; rm.push(s / At); rmax = Math.max(rmax, s / At); }
    x.fillStyle = 'rgba(95,183,212,.55)'; rm.forEach((v, t) => { const hh = v / Math.max(rmax, 4) * (h - pt - pb) * 0.45; x.fillRect(X(t), pt, Math.max(1, (w - pl - pr) / T), hh); });
    let qmax = 2000; for (let t = 0; t < (hide ? tmax + 1 : T); t++) qmax = Math.max(qmax, series[t].Q);
    const Y = q => h - pb - q / qmax * (h - pt - pb) * 0.95;
    [['QM', '#fbbc05'], ['QE', '#ab47bc'], ['Q', '#d39a5c']].forEach(([k, c]) => { x.strokeStyle = c; x.lineWidth = 2; x.beginPath(); for (let t = 0; t <= tmax; t++) { const v = series[t][k]; t ? x.lineTo(X(t), Y(v)) : x.moveTo(X(t), Y(v)); } x.stroke(); });
    x.lineWidth = 1; x.fillStyle = '#9fb2b7'; x.font = '12px Barlow,sans-serif'; x.fillText('chuva média (mm/h, barras azuis) · vazão m³/s: ', pl, h - 4);
    const lg = [['Muçum', '#fbbc05'], ['Encantado', '#ab47bc'], ['Lajeado', '#d39a5c']]; let xx = pl + 4; x.font = '12px Barlow,sans-serif'; lg.forEach(([n, c]) => { x.fillStyle = c; x.fillText(n, xx, pt + 12); xx += x.measureText(n).width + 12; });
    x.fillStyle = '#9fb2b7'; x.fillText(Math.round(qmax / 1000) + ' mil', 2, Y(qmax) + 10);
    x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(X(S.t), pt); x.lineTo(X(S.t), h - pb); x.stroke();
  }
}
const roC = new ResizeObserver(() => { drawCharts(); drawSim(); }); roC.observe($('c-level')); roC.observe($('c-sim'));

/* ---------------- units list ---------------- */
function updateUnitsList() {
  const ti = Math.floor(S.t);
  $('units').innerHTML = M.UNITS.map((u, i) => { let acc = 0; for (let t = 0; t < T; t++) acc += S.sched[i][t]; const cs = cities.filter(c => c.u === i + 1).map(c => c.n).slice(0, 4).join(', ');
    const q = series.length ? series[ti].units[i] : 0;
    return `<div class="u" data-u="${i}"><i style="background:${UCOL[i]}"></i><span>${esc(UNAME[i])}</span><em>${Math.round(acc)} mm</em><div class="rb"><span style="width:${cl(acc / 500) * 100}%"></span></div><small class="note" style="grid-column:2/-1">${esc(cs)} · saída agora ${nf(q / 1000, 1)} mil m³/s · ${nf(u.dist, 0)} km até Lajeado</small></div>`; }).join('');
}
$('units').addEventListener('mouseover', e => { const d = e.target.closest('.u'); S.hover = d ? +d.dataset.u : -1; });
$('units').addEventListener('mouseleave', () => S.hover = -1);

/* ---------------- brush ---------------- */
function outBI() { $('o-bi').textContent = S.bi + ' mm/h'; $('o-bd').textContent = S.bd + ' h'; }
$('bi').addEventListener('input', e => { S.bi = +e.target.value; outBI(); });
$('bd').addEventListener('input', e => { S.bd = +e.target.value; outBI(); });
$('brush').addEventListener('click', () => { S.brush = !S.brush; $('brush').setAttribute('aria-pressed', S.brush); $('brush').textContent = S.brush ? 'Pincel ligado · arraste no mapa' : 'Ligar pincel'; controls.enableRotate = !S.brush; controls.enablePan = !S.brush; });
$('clear').addEventListener('click', () => { S.sched.forEach(a => a.fill(0)); S.scen = ''; markScen(); recompute(); });
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function pick(ev, mesh) { const r = canvas.getBoundingClientRect(); mouse.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mouse, camera); const h = Array.isArray(mesh) ? ray.intersectObjects(mesh) : ray.intersectObject(mesh); return h[0] || null; }
let painting = false, lastPaint = 0, lastHover = 0;
function paintAt(ev) {
  const hit = pick(ev, basinMesh); if (!hit) return; const u = hit.uv.x, v = 1 - hit.uv.y, id = unitAt(u, v); if (id < 0) return;
  const t0 = Math.floor(S.t); for (let t = t0; t < Math.min(T, t0 + S.bd); t++) S.sched[id][t] = Math.min(120, S.sched[id][t] + S.bi * 0.12);
  S.scen = ''; markScen(); recompute();
  showTip(ev, `<b>${esc(UNAME[id])}</b><br>+chuva de ${S.bi} mm/h por ${S.bd} h a partir de ${fmtT(t0)}`);
}
canvas.addEventListener('pointerdown', ev => {
  if (S.tab === 'bacia' && S.brush && basinMesh) { painting = true; canvas.setPointerCapture(ev.pointerId); paintAt(ev); }
  else if (isCity() && cityMesh) { downAt = [ev.clientX, ev.clientY]; }
});
let downAt = null;
canvas.addEventListener('pointerup', ev => { painting = false; if (isCity() && downAt && Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) < 6) queryCity(ev); downAt = null; });
canvas.addEventListener('pointermove', ev => {
  const now = performance.now();
  if (painting && now - lastPaint > 90) { lastPaint = now; paintAt(ev); return; }
  if (S.tab === 'bacia' && basinMesh && now - lastHover > 120 && !painting) { lastHover = now; const hit = pick(ev, basinMesh);
    if (hit) { const id = unitAt(hit.uv.x, 1 - hit.uv.y); S.hover = id; if (id >= 0) { const u = M.UNITS[id]; let acc = 0; for (let t = 0; t < T; t++) acc += S.sched[id][t]; const cs = cities.filter(c => c.u === id + 1).map(c => c.n).join(', ');
      showTip(ev, `<b>${esc(UNAME[id])}</b><br>${nf(u.A, 0)} km² · ${nf(u.dist, 0)} km de rio até Lajeado<br>Chuva programada: ${Math.round(acc)} mm<br><span class="note">${esc(cs)}</span>`); } else hideTip(); } else { S.hover = -1; hideTip(); } }
});
canvas.addEventListener('pointerleave', () => { hideTip(); S.hover = -1; });
function showTip(ev, html) { const r = $('stage').getBoundingClientRect(), t = $('tip'); t.innerHTML = html; t.hidden = false; const x = Math.min(ev.clientX - r.left + 14, r.width - 310), y = Math.min(ev.clientY - r.top + 14, r.height - 140); t.style.left = Math.max(4, x) + 'px'; t.style.top = Math.max(60, y) + 'px'; }
function hideTip() { $('tip').hidden = true; }

/* ---------------- city interaction ---------------- */
function isCity() { return S.tab === 'lajeado' || S.tab === 'prev' || S.tab === 'busca'; }
function currentLevel() { if (S.tab === 'busca') return levelFor(S.bview); if (S.tab === 'prev') return PREV ? PREV.days[selDay][S.pmode] : 13; return S.lsrc === 'man' ? S.lvMan : series.length ? series[Math.floor(S.t)].h : 13; }
function curBW() { return cl(1 - (currentLevel() - 16) / 5, 0.1, 1); }
function currentHint() { if (!sinter.length) return 0; const s = sinter[Math.floor(S.t)]; const bw = curBW(); const W = (S.lsrc === "man" ? 0 : s.W) + Math.max(0, S.sched[7][Math.floor(S.t)] + S.lr - S.cap * bw) * 1.5; return cl(W / 1000 * 22, 0, 2.5); }
function queryCity(ev) {
  const hit = pick(ev, cityMesh); if (!hit) return; const i = Math.floor(hit.uv.x * (CW - 1)), j = Math.floor((1 - hit.uv.y) * (CH - 1)), k = j * CW + i;
  const L = currentLevel(), e = CE[k], th = Cthr[k], dep = L >= th ? L - Crel[k] : 0; const when = S.tab === 'busca' ? bName(S.bview).toLowerCase() : S.tab === 'prev' && PREV ? (S.pmode === 'p90' ? 'no pior cenário de ' : 'no nível mais provável de ') + PREV.days[selDay].lbl : 'agora';
  const ev2 = EVENTS.filter(([v]) => v >= th).map(([, n]) => n);
  const txt = th > 40 ? `Este ponto (≈${nf(e, 0)} m de altitude) não é alcançado pelo Taquari nem em 36 m na régua.` :
    `Altitude ≈${nf(e, 0)} m. O Taquari chega aqui quando a régua passa de <b>${nf(th, 1)} m</b>${ev2.length ? ' (já aconteceu em ' + ev2.join(', ') + ')' : ''}. Com ${nf(L, 1)} m ${when}: ${dep > 0.05 ? '<b>' + nf(dep, 1) + ' m de água</b>' : 'seco'}.` + (Cnear[k] > .25 && Chand[k] < 3 ? ` Fica ${nf(Chand[k], 1)} m acima do arroio mais próximo: pode alagar com chuva local forte.` : '');
  if (S.tab === 'lajeado') $('pt-info').innerHTML = txt; showTip(ev, txt);
}
function outCity() { $('o-lv').textContent = nf(S.lvMan, 2) + ' m'; $('o-lr').textContent = S.lr + ' mm/h'; $('o-cap').textContent = S.cap + ' mm/h'; }
$('lv').addEventListener('input', e => { S.lvMan = +e.target.value; S.lsrc = 'man'; syncSeg('lsrc', 'man'); outCity(); });
$('lr').addEventListener('input', e => { S.lr = +e.target.value; outCity(); });
$('cap').addEventListener('input', e => { S.cap = +e.target.value; outCity(); recompute(); });
$('lsrc').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.lsrc = b.dataset.v; syncSeg('lsrc', S.lsrc); });
$('lvq').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.lvMan = +b.dataset.v; $('lv').value = S.lvMan; S.lsrc = 'man'; syncSeg('lsrc', 'man'); outCity(); });
$('layers').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.layer = b.dataset.v; syncSeg('layers', S.layer); legend(); });
$('tgt').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; syncSeg('tgt', b.dataset.v); buildThrTable(); });
function syncSeg(id, v) { $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); }
let dsL = -1, dsTxt = '—';
function depthStats(L) { if (Math.abs(L - dsL) < 0.05) return dsTxt; dsL = L; let n = 0, s = 0, mx = 0; for (let i = 0; i < CE.length; i += 3) { if (!Cseed[i] && L >= Cthr[i]) { const d = L - Crel[i]; if (d > 0) { n++; s += d; if (d > mx) mx = d; } } } dsTxt = n ? nf(s / n, 1) + ' m · máx ' + nf(mx, 0) + ' m' : '—'; return dsTxt; }
function areaAt(L) { const a = cmeta.area; let lo = a[0]; for (const r of a) { if (r[0] <= L) lo = r; } return lo; }

/* ---------------- tabs ---------------- */
const TABS = ['prev', 'sim', 'busca', 'bacia', 'lajeado', 'porque', 'chuva', 'metodo'], SIM = ['sim', 'busca', 'bacia', 'lajeado', 'porque', 'chuva'];
let lastSim = 'sim', viewP = null, viewS = null;
function saveView() { const v = S.tab === 'prev' ? viewP : S.tab === 'busca' ? viewS : S.tab === 'lajeado' ? viewC : viewB; if (v) { v.pos.copy(camera.position); v.tgt.copy(controls.target); } }
function setTab(t) {
  if (SIM.includes(t)) lastSim = t;
  S.tab = t; TABS.forEach(k => $('p-' + k).hidden = k !== t); document.body.classList.toggle('prev', t === 'prev'); placeTop();
  $('t-prev').setAttribute('aria-selected', t === 'prev'); $('t-sim').setAttribute('aria-selected', SIM.includes(t)); $('t-metodo').setAttribute('aria-selected', t === 'metodo');
  $('subnav').hidden = !SIM.includes(t); $('subnav').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
  $('daystrip').hidden = t !== 'prev'; $('timeline').hidden = t === 'prev' || t === 'busca';
  const v = t === 'prev' ? viewP : t === 'busca' ? viewS : t === 'lajeado' ? viewC : viewB; if (v) { camera.position.copy(v.pos); controls.target.copy(v.tgt); controls.update(); }
  controls.enableRotate = !(t === 'bacia' && S.brush); controls.enablePan = controls.enableRotate;
  if (t !== 'prev') { document.querySelector('#hud-level small').textContent = 'Rio Taquari em Lajeado'; $('h-rain').previousElementSibling.textContent = 'Chuva caindo agora'; }
  buildLabels(); legend();
  if (t === 'chuva') buildThrTable();
  if (t === 'prev') drawPrev();
  $('simov').hidden = t !== 'sim';
  if (t === 'sim' && S.scen !== 'rapida') qsRun(true, true);
  hideTip(); drawCharts(); drawSim(); $('panel').scrollTop = 0;
}
$('t-prev').addEventListener('click', () => { saveView(); setTab('prev'); });
$('t-sim').addEventListener('click', () => { saveView(); setTab(lastSim); });
$('t-metodo').addEventListener('click', () => { saveView(); setTab('metodo'); });
$('subnav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { saveView(); setTab(b.dataset.t); } });
function legend() {
  const L = $('legend');
  if (S.tab === 'busca') L.innerHTML = `<span><i style="background:#94785a"></i>Água do rio</span>` + (PICK && PICK.it.kind === 'rua' ? `<span><i style="background:#f2d633"></i>Rua buscada, seca</span><span><i style="background:#f24d40"></i>Rua buscada, com água</span>` : '') + `<span>Toque no mapa para ver um ponto</span>`;
  else if (S.tab === 'prev') L.innerHTML = `<span><i style="background:#94785a"></i>Água do Taquari e do Forqueta</span><span>Toque no mapa para ver um ponto</span>`;
  else if (S.tab === 'lajeado') L.innerHTML = `<span><i style="background:#94785a"></i>Água do rio (externa)</span><span><i style="background:#6b8c99"></i>Chuva local presa (interna)</span>` + (S.layer === 'risk' ? `<span><i style="background:#d92626"></i>Alaga abaixo de 19 m</span><span><i style="background:#f27326"></i>até 25 m</span><span><i style="background:#fabf33"></i>até 30 m</span><span><i style="background:#faf280"></i>até 33,7 m (mai/24)</span>` : '');
  else L.innerHTML = `<span><i style="background:#59b8e6"></i>Rio em nível normal</span><span><i style="background:#f29e40"></i>Vazão de cheia</span><span><i style="background:#eb4033"></i>Cheia extrema</span><span><i style="background:#fff;opacity:.7"></i>Divisa de sub-bacia</span>`;
}

/* ---------------- labels ---------------- */
let labelEls = [];
function buildLabels() {
  const box = $('labels'); box.innerHTML = ''; labelEls = [];
  const add = (txt, cls, p) => { const d = document.createElement('div'); d.className = 'lab ' + cls; d.textContent = txt; box.appendChild(d); labelEls.push({ d, p }); };
  if (S.tab === 'busca' && cmeta) {
    const l = cmeta.labels.find(l => l.k === 'gauge'); const i = Math.floor(l.x * (CW - 1)), j = Math.floor(l.y * (CH - 1)); add('Régua do rio · ponte da BR-386', 'gauge', new THREE.Vector3((l.x - .5) * CX[0], CE[j * CW + i] / 100 * EXC + 1.2, (l.y - .5) * CX[1]));
    if (PICK) { const p = PICK.it.kind === 'rua' ? cellPos(PICK.low % CW, Math.floor(PICK.low / CW)) : cellPos(PICK.cx, PICK.cy); p.y += 0.8; add(PICK.it.kind === 'rua' ? PICK.it.name + ' · ponto mais baixo' : PICK.it.name, 'pin', p); }
  } else if (S.tab === 'prev' && cmeta) {
    const l = cmeta.labels.find(l => l.k === 'gauge'); const i = Math.floor(l.x * (CW - 1)), j = Math.floor(l.y * (CH - 1)); add('Régua do rio · ponte da BR-386', 'gauge', new THREE.Vector3((l.x - .5) * CX[0], CE[j * CW + i] / 100 * EXC + 1.2, (l.y - .5) * CX[1]));
  } else if (S.tab === 'lajeado' && cmeta) {
    for (const l of cmeta.labels) { const i = Math.floor(l.x * (CW - 1)), j = Math.floor(l.y * (CH - 1)); const y = CE[j * CW + i] / 100 * EXC + 1.5; add(l.n, l.k === 'city' ? 'city big' : l.k, new THREE.Vector3((l.x - .5) * CX[0], y, (l.y - .5) * CX[1])); }
  } else if (bmeta && !isCity()) {
    const main = ['Lajeado', 'Estrela', 'Encantado', 'Muçum', 'Roca Sales', 'Arroio do Meio', 'Guaporé', 'Serafina Corrêa', 'Soledade', 'Bento Gonçalves', 'Caxias do Sul', 'Vacaria', 'Bom Jesus', 'Cambará do Sul', 'Marau', 'Lagoa Vermelha', 'Veranópolis', 'Nova Prata', 'Fontoura Xavier', 'Casca', 'São José dos Ausentes', 'Antônio Prado', 'Marques de Souza', 'Arvorezinha'];
    for (const c of cities) { if (!main.includes(c.n)) continue; const [x, z] = bxy(c.x, c.y); add(c.n, 'city' + (c.n === 'Lajeado' ? ' big' : ''), new THREE.Vector3(x, bHeightAt(c.x, c.y) + 0.6, z)); }
    const rv = [['Rio das Antas', 1, 0.55], ['Rio Turvo', 2, 0.6], ['Rio Carreiro', 4, 0.6], ['Rio Guaporé', 5, 0.6], ['Rio Forqueta', 7, 0.6], ['Rio Taquari', 6, 0.97]];
    for (const [n, uid, f] of rv) { let mx = 0; rivers.forEach(ln => ln.forEach(v => { if (v[4] === uid) mx = Math.max(mx, v[2]); })); let best = null, bd = 1e18;
      rivers.forEach(ln => ln.forEach(v => { if (v[4] === uid) { const d = Math.abs(v[2] - f * mx); if (d < bd) { bd = d; best = v; } } }));
      if (best) { const [x, z] = bxy(best[0], best[1]); add(n, 'river', new THREE.Vector3(x, bHeightAt(best[0], best[1]) + 0.5, z)); } }
  }
}
const vtmp = new THREE.Vector3();
function placeLabels() { const r = $('stage').getBoundingClientRect(); for (const l of labelEls) { vtmp.copy(l.p).project(camera); const vis = vtmp.z < 1 && Math.abs(vtmp.x) < 1.05 && Math.abs(vtmp.y) < 1.05; l.d.style.display = vis ? '' : 'none'; if (vis) { l.d.style.left = ((vtmp.x + 1) / 2 * r.width) + 'px'; l.d.style.top = ((1 - vtmp.y) / 2 * r.height) + 'px'; } } }

/* ---------------- why (explainer) ---------------- */
const WHY = [
  ['Um funil de 23.665 km²', 'Tudo o que chove em 119 municípios, dos Campos de Cima da Serra a Lajeado, passa pela régua da ponte. A bacia toda tem cerca de 26.400 km², 9% do Rio Grande do Sul.', () => { setTab('bacia'); flyB(new THREE.Vector3(0, 210, 150), new THREE.Vector3(0, 0, 0)); }],
  ['Serra alta, vales fundos', 'As nascentes ficam a mais de 1.000 m. O Antas corre em cânions encaixados e a água ganha velocidade. Lajeado está a uns 15 a 30 m de altitude, no fim da descida.', () => { setTab('bacia'); flyB(new THREE.Vector3(80, 45, 40), new THREE.Vector3(40, 0, -10)); }],
  ['Solo cheio não segura nada', 'Com o solo seco, o modelo precisa de ~186 mm na bacia toda, em 48 h, para Lajeado passar de 19 m. Com o solo encharcado, ~53 mm bastam. Em 2024 a chuva de maio caiu sobre um abril que, em partes da Serra, já tinha chovido de 2 a 3 vezes a média.', () => { setTab('chuva'); }],
  ['Ondas que chegam juntas', 'No modelo, a água que cai nos Campos de Cima da Serra leva cerca de 2 dias para fazer pico em Lajeado; a do Carreiro, cerca de 1 dia; a do Guaporé, ~20 h; a do Forqueta, ~13 h. Se as chuvas caem no momento "certo", os picos se somam em Lajeado. Rode Mai/2024 e veja as ondas se encontrarem.', () => { setTab('bacia'); scenario('mai24'); markScen(); S.playing = true; $('play').setAttribute('aria-pressed', true); $('play').textContent = '❚❚'; }],
  ['O Forqueta entra logo acima', 'O Forqueta deságua na divisa norte de Lajeado. É rápido e chega cheio ao mesmo tempo em que o Taquari sobe, empurrando água para os bairros do norte.', () => { setTab('lajeado'); flyC(new THREE.Vector3(-25, 40, -40), new THREE.Vector3(-5, 0, -55)); }],
  ['Remanso: a cidade alaga por dentro', 'No simulador, quando o Taquari passa de ~16 m, as saídas dos arroios urbanos ficam afogadas (valor estimado). A chuva da própria cidade não tem para onde ir e acumula nas partes baixas, mesmo longe do rio.', () => { setTab('lajeado'); S.lsrc = 'man'; S.lvMan = 22; $('lv').value = 22; S.lr = 70; $('lr').value = 70; syncSeg('lsrc', 'man'); outCity(); }]
];
$('why').innerHTML = WHY.map((w, i) => `<li><b>${w[0]}</b><p>${w[1]}</p><button class="btn" data-i="${i}">Mostrar no mapa</button></li>`).join('');
$('why').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { endChallenge(true); WHY[+b.dataset.i][2](); } });
let fly = null;
function flyB(p, t) { fly = { p, t, k: 0 }; }
function flyC(p, t) { fly = { p, t, k: 0 }; }

/* ---------------- threshold table ---------------- */
function buildThrTable() {
  const tg = +[...$('tgt').querySelectorAll('button')].find(b => b.getAttribute('aria-pressed') === 'true').dataset.v;
  const rows = [];
  for (let i = 0; i < 9; i++) {
    const ui = i < 8 ? i : -1; const vals = [24, 48, 72].map(d => M.rainNeeded(ui, d, S.theta, tg, P));
    let arr = ''; { const tot = Array(8).fill(0); if (ui < 0) tot.fill(80); else tot[ui] = 150; const r = M.runEvent(tot, 24, S.theta, 240, P, 0); arr = Math.max(1, r.peak.t - 12) + ' h'; }
    const cs = ui < 0 ? 'chuva espalhada igualmente' : cities.filter(c => c.u === ui + 1).map(c => c.n).join(', ');
    rows.push(`<tr><td><b style="color:${ui < 0 ? '#fff' : UCOL[i]}">${esc(ui < 0 ? 'Bacia toda' : UNAME[i])}</b><br><span class="note">${esc(cs)}</span></td>${vals.map(v => `<td class="n">${v == null ? 'não alcança' : Math.round(v) + ' mm'}</td>`).join('')}<td class="n">${arr}</td></tr>`);
  }
  $('thr-table').tBodies[0].innerHTML = rows.join('');
  cityInfo();
}
function cityInfo() {
  const c = cities[+$('citysel').value]; if (!c) return; const ui = c.u - 1;
  const v = M.rainNeeded(ui, 48, S.theta, 19, P); const u = M.UNITS[ui];
  $('cityinfo').innerHTML = `<b>${esc(c.n)}</b> drena para <b>${esc(UNAME[ui])}</b> (${nf(u.A, 0)} km², ${nf(u.dist, 0)} km de rio até Lajeado). ` +
    (v == null ? 'Só a chuva nessa região, mesmo extrema, não leva Lajeado a 19 m: precisa chover junto em outras áreas.' : `Só com chuva nessa região, seriam necessários cerca de <b>${Math.round(v)} mm em 48 h</b> para Lajeado passar de 19 m (solo ${nearestSoil() === '0.2' ? 'seco' : nearestSoil() === '0.9' ? 'encharcado' : 'normal'}).`);
}
$('citysel').addEventListener('change', cityInfo);

/* ---------------- challenge ---------------- */
function startChallenge() {
  S.sched.forEach(a => a.fill(0));
  const R = Math.random; S.theta = [0.25, 0.5, 0.75, 0.9][Math.floor(R() * 4)];
  const nst = 1 + Math.floor(R() * 3);
  for (let k = 0; k < nst; k++) { const t0 = 4 + Math.floor(R() * 60), dur = 12 + Math.floor(R() * 48), tot = 30 + R() * 170; for (let u = 0; u < 8; u++) { const w = R() < 0.35 ? 0.2 + R() * 0.4 : 0.6 + R() * 0.8; for (let t = 0; t < T; t++) S.sched[u][t] += M.hyeto(tot * w, dur, t0, t); } }
  syncSoil(); S.scen = ''; S.h0 = null; markScen(); recompute();
  let tc = -1; for (let t = 0; t < T; t++) if (series[t].h >= 19) { tc = t; break; }
  const pk = Math.max(...series.map(s => s.h));
  S.challenge = { tc, pk, ta: -1, done: false };
  setT(0); S.playing = true; $('play').setAttribute('aria-pressed', true); $('play').textContent = '❚❚';
  $('ch-alert').disabled = false; $('ch-msg').textContent = 'Tempestade em andamento. Observe a chuva e os rios e decida.';
  banner(`Desafio: solo ${nearestSoil() === '0.2' ? 'seco' : nearestSoil() === '0.9' ? 'encharcado' : 'normal'}. A previsão está escondida. Emita o alerta antes de 19 m em Lajeado.`);
}
function alertNow() { const c = S.challenge; if (!c || c.done || c.ta >= 0) return; c.ta = S.t; $('ch-alert').disabled = true; $('ch-msg').textContent = `Alerta emitido em ${fmtT(c.ta)}. Aguarde o desfecho.`; }
function endChallenge(abort) {
  const c = S.challenge; if (!c || c.done) return; c.done = true; $('ch-alert').disabled = true;
  if (abort) { S.challenge = null; return; }
  let msg;
  if (c.tc >= 0) { if (c.ta >= 0 && c.ta <= c.tc) { const lead = c.tc - c.ta; msg = `Cheia de ${nf(c.pk, 1)} m. Seu alerta saiu ${nf(lead, 0)} h antes de o rio passar de 19 m. ${lead >= 12 ? 'Tempo para retirar as famílias.' : lead >= 6 ? 'Apertado, mas deu.' : 'Pouco tempo para evacuar.'} Pontos: ${Math.round(Math.min(100, lead * 5))}.`; }
    else if (c.ta >= 0) msg = `Tarde: o rio passou de 19 m em ${fmtT(c.tc)}, antes do seu alerta. Pico de ${nf(c.pk, 1)} m. Pontos: 0.`;
    else msg = `Sem alerta, e o rio chegou a ${nf(c.pk, 1)} m. Pontos: 0.`; }
  else msg = c.ta >= 0 ? `Alarme falso: o pico foi ${nf(c.pk, 1)} m, abaixo dos 19 m. ${c.pk >= 17 ? 'Mas chegou à cota de alerta, então era uma decisão difícil. Pontos: 20.' : 'Pontos: −20.'}` : `Decisão certa: o pico foi ${nf(c.pk, 1)} m e não houve inundação. Pontos: 50.`;
  $('ch-msg').textContent = msg + ' A previsão completa agora aparece no gráfico.'; banner(msg); drawCharts();
}
$('ch-start').addEventListener('click', () => { setTab('bacia'); startChallenge(); });
$('ch-alert').addEventListener('click', alertNow);
let bannerT = 0; function banner(t) { const b = $('banner'); b.textContent = t; b.hidden = false; bannerT = 9; }

/* ---------------- previsão (tela principal) ---------------- */
let LIVE = null, PREV = null, selDay = 0;
S.pmode = 'p50';
const WD = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'], WDs = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const pdate = iso => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +(iso.slice(11, 13) || 0), +(iso.slice(14, 16) || 0));
const dm = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
const hm = d => String(d.getHours()).padStart(2, '0') + 'h' + String(d.getMinutes()).padStart(2, '0');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayOff = d => { const n = new Date(); return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); }; // dias de hoje até a data (negativo = já passou)
const RMULT = [[0.6, .1], [0.8, .2], [1, .3], [1.25, .2], [1.6, .13], [2.2, .07]];
const pct = p => p < 0.03 ? 'menos de 3%' : Math.round(p * 100) + '%';
const STATUS_TXT = h => h >= 19 ? 'acima da cota de inundação' : h >= 17 ? 'na cota de alerta' : h >= 15 ? 'na cota de atenção' : 'no nível normal';
function wq(vals, q) { const a = vals.slice().sort((x, y) => x[0] - y[0]); let c = 0; for (const [v, w] of a) { c += w; if (c >= q - 1e-9) return v; } return a[a.length - 1][0]; }
const rainWord = mm => mm < 1 ? 'sem chuva' : mm < 5 ? 'chuva fraca' : mm < 20 ? 'chuva moderada' : mm < 50 ? 'chuva forte' : 'chuva muito forte';
function glofas(a, b) { const m = LIVE.members; if (!m) return null; const q19 = M.qFromLevel(19); let n = 0, k = 0; for (const q of m.q) { const s = q.slice(a, b).filter(v => v != null); if (!s.length) continue; n++; if (Math.max(...s) >= q19) k++; } return n ? { p19: k / n, n, k } : null; }

function buildPrev() {
  if (!LIVE || !LIVE.obs) { $('pv-hero').innerHTML = '<small>Não foi possível carregar a medição de hoje. Recarregue a página.</small>'; return; }
  const st = LIVE.obs.find(o => o.code === '86879300'); const start = pdate(LIVE.start); const hz = LIVE.rain.horizon;
  const rain = LIVE.rain.h.map(a => { const f = new Float32Array(T); for (let t = 0; t < Math.min(T, hz, a.length); t++) f[t] = a[t]; return f; });
  const ob = LIVE.obs, r7 = ob.reduce((a, o) => a + o.r7, 0) / ob.length, r14 = ob.reduce((a, o) => a + o.r14, 0) / ob.length;
  const th0 = cl(0.2 + 0.0035 * r7 + 0.0015 * r14, 0.2, 0.9); // umidade do solo estimada pela chuva medida nos postos
  const ths = [[th0 - .15, .25], [th0, .5], [th0 + .15, .25]].map(([t, w]) => [cl(t, .1, .95), w]);
  const h0 = st.last, runs = [];
  for (const [m, wm] of RMULT) for (const [th, ws] of ths) {
    const sim = M.makeSim(th, P); const h = new Float32Array(T);
    for (let t = 0; t < T; t++) h[t] = sim.step(rain.map(a => a[t] * m)).h;
    const d = h0 - h[0]; for (let t = 0; t < T; t++) h[t] += d * Math.exp(-t / 72); // parte do nível medido agora
    runs.push({ h, w: wm * ws });
  }
  const first = 24 - start.getHours(), days = [], At = M.UNITS.reduce((a, u) => a + u.A, 0);
  for (let d = 0; d < 7; d++) {
    const a = d === 0 ? 0 : first + (d - 1) * 24, b = d === 0 ? first : a + 24;
    const mx = runs.map(r => { let m = 0; for (let t = a; t < Math.min(b, T); t++) m = Math.max(m, r.h[t]); return [m, r.w]; });
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d);
    let rL = 0, rS = 0; for (let t = a; t < b; t++) { rL += rain[7][t] || 0; let s = 0; for (let u = 0; u < 7; u++) s += (rain[u][t] || 0) * M.UNITS[u].A; rS += s / (At - M.UNITS[7].A); }
    const p19 = mx.reduce((s, [v, w]) => s + (v >= 19 ? w : 0), 0), p17 = mx.reduce((s, [v, w]) => s + (v >= 17 ? w : 0), 0);
    days.push({ d, date, p10: wq(mx, .1), p50: wq(mx, .5), p90: wq(mx, .9), p19, p17, rL, rS, lbl: dayOff(date) === 0 ? 'hoje' : dayOff(date) === 1 ? 'amanhã' : WD[date.getDay()] + ', ' + dm(date) });
  }
  days[0].p50 = Math.max(days[0].p50, h0); days[0].p10 = Math.min(days[0].p10, h0);
  const med = new Float32Array(T), lo = new Float32Array(T), hi = new Float32Array(T);
  for (let t = 0; t < T; t++) { const v = runs.map(r => [r.h[t], r.w]); med[t] = wq(v, .5); lo[t] = wq(v, .05); hi[t] = wq(v, .95); }
  const end7 = first + 6 * 24;
  const pRun = runs.reduce((s, r) => { let m = 0; for (let t = 0; t < Math.min(end7, T); t++) m = Math.max(m, r.h[t]); return s + (m >= 19 ? r.w : 0); }, 0);
  const g = glofas(0, 7);
  PREV = { st, start, days, med, lo, hi, first, end7, p7: g ? (pRun + g.p19) / 2 : pRun, g45: glofas(7, 45), th0, r7 };
  renderPrev();
}

function renderPrev() {
  const Q = PREV, st = Q.st, [stx, col] = status(st.last), lt = pdate(st.last_t);
  const trs = Math.abs(st.trend) < 1 ? 'estável' : (st.trend > 0 ? 'subindo ' : 'baixando ') + nf(Math.abs(st.trend), 0) + ' cm por hora';
  const toFlood = 19 - st.last, today = lt.toDateString() === new Date().toDateString();
  $('pv-hero').style.setProperty('--c', col);
  const up = pdate(LIVE.updated), ageH = (Date.now() - up) / 36e5, old = ageH > 6;
  const oldTxt = old ? `<p style="margin:0 0 10px;padding:9px 12px;border-radius:10px;border:1px solid #e37400;background:rgba(227,116,0,.16)"><b>Dados desatualizados.</b> A última atualização foi em ${dm(up)} às ${hm(up)}, há ${ageH < 48 ? Math.round(ageH) + ' horas' : Math.round(ageH / 24) + ' dias'}. O nível e a previsão abaixo são daquela hora; os dias que já passaram aparecem apagados. Recarregue a página para buscar os dados novos.</p>` : '';
  $('pv-hero').innerHTML = `${oldTxt}<small>${old ? 'Última medição na régua da ponte' : 'Agora, na régua da ponte'} · medido ${today ? 'hoje' : 'em ' + dm(lt)} às ${hm(lt)}</small>
   <div class="lvl">${nf(st.last, 2)} m</div><span class="pill" style="--c:${col}">${stx}</span><span class="tr">${trs}</span>
   <p>${toFlood > 0 ? `O rio está ${STATUS_TXT(st.last)}. Faltam <b>${nf(toFlood, 1)} m</b> para a cota de inundação (19 m).` : `<b>O rio está ${nf(-toFlood, 1)} m acima da cota de inundação.</b> Siga as orientações da Defesa Civil (199).`} Nos últimos 7 dias choveu, em média, ${nf(Q.r7, 0)} mm nos postos da bacia.</p>`;
  const worst = Q.days.reduce((a, d) => d.p90 > a.p90 ? d : a, Q.days[0]), peak = Q.days.reduce((a, d) => d.p50 > a.p50 ? d : a, Q.days[0]);
  const [vt, vc] = Q.p7 < 0.05 ? ['Sem previsão de enchente nos próximos 7 dias', 'var(--ok)'] : Q.p7 < 0.2 ? ['Risco baixo de enchente nos próximos 7 dias', 'var(--yel)'] : Q.p7 < 0.5 ? ['Enchente possível nos próximos dias', 'var(--org)'] : ['Enchente provável nos próximos dias', 'var(--red)'];
  $('pv-verdict').style.setProperty('--c', vc);
  $('pv-verdict').innerHTML = `<b class="vt">${old ? 'Previsão antiga, feita em ' + dm(up) + ': ' + vt.charAt(0).toLowerCase() + vt.slice(1).replace('nos próximos 7 dias', 'nos 7 dias seguintes').replace('nos próximos dias', 'nos dias seguintes') : vt}</b>${peak.p50 > st.last + 0.4 ? `O rio deve subir até cerca de <b>${nf(peak.p50, 1)} m</b> (${peak.lbl}).` : 'O rio deve ficar perto do nível de agora.'} ${worst.p90 >= 16 ? `No pior cenário, chega a ${nf(worst.p90, 1)} m (${worst.lbl}).` : ''} Chance de passar de 19 m: <b>${pct(Q.p7)}</b>.`;
  const maxR = Math.max(20, ...Q.days.map(d => Math.max(d.rL, d.rS)));
  const dname = d => { const k = dayOff(d.date); return k === 0 ? 'Hoje' : k === 1 ? 'Amanhã' : k === -1 ? 'Ontem' : cap(WDs[d.date.getDay()]); };
  $('pv-days').innerHTML = Q.days.map((d, i) => {
    const v = d[S.pmode], [s2, c2] = status(v), prev = i ? Q.days[i - 1].p50 : st.last, ch = d.p50 - prev;
    const mv = Math.abs(ch) < 0.3 ? 'fica estável' : ch > 0 ? (ch > 2 ? 'sobe bastante' : 'sobe um pouco') : (ch < -2 ? 'baixa bastante' : 'baixa um pouco');
    const risk = d.p19 >= 0.2 ? ` <b style="color:var(--red)">Risco de enchente: ${pct(d.p19)}.</b>` : d.p17 >= 0.2 ? ' Pode chegar à cota de alerta.' : '';
    const txt = `${cap(rainWord(d.rS))} na Serra${d.rS >= 1 ? ` (${nf(d.rS, 0)} mm)` : ''}, ${rainWord(d.rL)} em Lajeado${d.rL >= 1 ? ` (${nf(d.rL, 0)} mm)` : ''}. O rio ${mv}: entre ${nf(d.p10, 1)} e ${nf(d.p90, 1)} m.${risk}`;
    return `<button class="dl" data-d="${i}" aria-pressed="${i === selDay}"${dayOff(d.date) < 0 ? ' style="opacity:.5"' : ''}><span class="dn">${dname(d)}<small>${dm(d.date)}${dayOff(d.date) < 0 ? ' · já passou' : ''}</small></span>
     <span class="rb2"><div><span>Serra</span><i style="width:${cl(d.rS / maxR) * 100}%"></i><em>${nf(d.rS, 0)} mm</em></div><div><span>Lajeado</span><i style="width:${cl(d.rL / maxR) * 100}%"></i><em>${nf(d.rL, 0)} mm</em></div></span>
     <span class="lv" style="color:${c2}">${nf(v, 1)} m<br><span class="pill" style="--c:${c2}">${s2}</span></span><span class="tx">${txt}</span></button>`;
  }).join('');
  $('daystrip').innerHTML = Q.days.map((d, i) => { const v = d[S.pmode]; return `<button data-d="${i}" aria-pressed="${i === selDay}"><b><i style="background:${status(v)[1]}"></i>${dname(d)} · ${nf(v, 1)} m</b><small>${dm(d.date)} · chuva ${nf(d.rL, 0)} mm</small></button>`; }).join('');
  const TRAV = { 'Passo Tainhas': '~2,5 dias', 'RS-122': '~2 dias', 'Linha José Júlio': '~12 h', 'Passo Carreiro': '~1 dia', 'Linha Colombo': '~15 h', 'Santa Tereza': '~10 h', 'Muçum': '~8 h', 'Encantado': '~6 h' };
  $('pv-up').innerHTML = LIVE.obs.filter(o => o.code !== '86879300').map(o => {
    const t = Math.abs(o.trend) < 1 ? 'estável' : (o.trend > 0 ? '▲ subindo ' : '▼ baixando ') + nf(Math.abs(o.trend), 0) + ' cm/h';
    const fl = o.flood ? ` · ${Math.round(o.last / o.flood * 100)}% da cota de inundação local` : '';
    return `<div class="ur"><span><b>${esc(o.name)}</b> · ${esc(o.river)}<br><span>${t}${fl} · choveu ${nf(o.r7, 0)} mm em 7 dias · chega a Lajeado em ${TRAV[o.name] || '—'}</span></span><span class="v">${nf(o.last, 2)} m</span></div>`;
  }).join('');
  const g = Q.g45, last = LIVE.members.time[LIVE.members.time.length - 1];
  $('pv-long').innerHTML = g ? `De ${dm(new Date(Q.start.getFullYear(), Q.start.getMonth(), Q.start.getDate() + 7))} até ${dm(pdate(last + 'T00'))}, ${g.k} de ${g.n} cenários do modelo global GloFAS levam Lajeado acima de 19 m: chance de cerca de <b>${pct(g.p19)}</b>. Serve como tendência, não como previsão do dia.` : '';
  $('pv-clima').textContent = LIVE.clima.txt + ' Fonte: ' + LIVE.clima.src + '.';
  $('pv-src').textContent = `Dados de ${dm(up)} às ${hm(up)}. Nível e chuva medidos: ANA (telemetria). Chuva prevista: MET Norway. Nível previsto: modelo deste app em ${RMULT.length * 3} cenários, partindo do nível medido agora. Não é alerta oficial: em caso de risco, siga o SGB (SACE Taquari) e a Defesa Civil (199).`;
  drawPrev();
}
const mq = matchMedia('(max-width:900px)');
function placeTop() { const top = mq.matches && S.tab === 'prev', box = top ? $('mtop') : $('p-prev'); const hero = $('pv-hero'), v = $('pv-verdict');
  if (hero.parentNode !== box) { if (top) { box.append(hero, v); } else { box.prepend(hero, v); } } }
mq.addEventListener('change', placeTop);
function selectDay(i) { selDay = i; renderPrev(); }
$('pv-days').addEventListener('click', e => { const b = e.target.closest('.dl'); if (b) selectDay(+b.dataset.d); });
$('daystrip').addEventListener('click', e => { const b = e.target.closest('button'); if (b) selectDay(+b.dataset.d); });
$('pv-mode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.pmode = b.dataset.v; syncSeg('pv-mode', S.pmode); if (PREV) renderPrev(); });
function drawPrev() {
  if (!PREV || $('p-prev').hidden) return; const [x, w, h] = prepCanvas($('c-prev')); x.clearRect(0, 0, w, h);
  const past = PREV.st.series.map(([t, v]) => [(pdate(t) - PREV.start) / 36e5, v]).filter(p => p[0] >= -72 && p[0] <= 0.5);
  const t0 = -72, t1 = PREV.end7 + 24, pl = 28, pr = 92, pt = 8, pb = 20;
  const vals = [...past.map(p => p[1]), ...Array.from(PREV.hi.slice(0, t1)), ...Array.from(PREV.lo.slice(0, t1))];
  const Lmx = Math.max(20, Math.ceil(Math.max(...vals) + 1)), Lmn = Math.min(12, Math.floor(Math.min(...vals) - 0.5));
  const X = t => pl + (t - t0) / (t1 - t0) * (w - pl - pr), Y = v => pt + (Lmx - v) / (Lmx - Lmn) * (h - pt - pb);
  x.font = '12px Barlow,sans-serif';
  [[19, Lmx, 'rgba(235,87,87,.14)', 'inundação 19 m'], [17, 19, 'rgba(242,153,74,.13)', 'alerta 17 m'], [15, 17, 'rgba(242,201,76,.10)', 'atenção 15 m']].forEach(([a, b, c, l]) => { x.fillStyle = c; x.fillRect(pl, Y(b), w - pl - pr, Y(a) - Y(b)); x.fillStyle = '#9fb2b7'; x.fillText(l, w - pr + 4, Y(a) + 4); });
  x.fillStyle = '#9fb2b7'; for (let v = Math.ceil(Lmn / 2) * 2; v <= Lmx; v += 2) x.fillText(v, 4, Y(v) + 4);
  for (let d = 0; d < 7; d++) { const tt = d === 0 ? 0 : PREV.first + (d - 1) * 24; if (d > 0) { x.strokeStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.moveTo(X(tt), pt); x.lineTo(X(tt), h - pb); x.stroke(); }
    const mid = d === 0 ? PREV.first / 2 : tt + 12; if (d === 0 && PREV.first < 14) continue; x.fillStyle = d === selDay ? '#d39a5c' : '#9fb2b7'; x.fillText(d === 0 ? 'hoje' : WDs[PREV.days[d].date.getDay()], X(mid) - 10, h - 5); }
  x.fillStyle = 'rgba(95,183,212,.2)'; x.beginPath(); for (let t = 0; t < t1; t++) x.lineTo(X(t), Y(PREV.hi[t])); for (let t = t1 - 1; t >= 0; t--) x.lineTo(X(t), Y(PREV.lo[t])); x.fill();
  x.strokeStyle = '#8fd3ef'; x.setLineDash([5, 4]); x.lineWidth = 2; x.beginPath(); for (let t = 0; t < t1; t++) t ? x.lineTo(X(t), Y(PREV.med[t])) : x.moveTo(X(t), Y(PREV.med[t])); x.stroke(); x.setLineDash([]);
  x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); past.forEach(([t, v], i) => i ? x.lineTo(X(t), Y(v)) : x.moveTo(X(t), Y(v))); x.stroke(); x.lineWidth = 1;
  x.strokeStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.moveTo(X(0), pt); x.lineTo(X(0), h - pb); x.stroke(); x.fillStyle = '#fff'; x.fillText('agora', X(0) + 3, pt + 12);
  x.fillStyle = '#9fb2b7'; x.fillText('3 dias atrás', X(-72) + 2, h - 5);
}
const roP = new ResizeObserver(() => drawPrev()); roP.observe($('c-prev'));
function hudPrev() {
  if (!PREV) return; const d = PREV.days[selDay], v = d[S.pmode], [s2, c2] = status(v);
  document.querySelector('#hud-level small').textContent = S.pmode === 'p90' ? 'Rio no pior cenário' : selDay === 0 ? 'Rio Taquari em Lajeado' : 'Rio, mais provável';
  $('h-level').textContent = nf(v, 2) + ' m'; $('h-level').style.color = c2; $('h-status').textContent = s2; $('h-status').style.color = c2;
  $('h-fcl').textContent = 'Dia no mapa'; $('h-fc').textContent = dayOff(d.date) === 0 ? 'Hoje, ' + dm(d.date) : dayOff(d.date) === 1 ? 'Amanhã, ' + dm(d.date) : cap(WD[d.date.getDay()]) + ', ' + dm(d.date);
  $('h-rain').textContent = nf(d.rL, 0) + ' mm em Lajeado'; document.querySelector('#h-rain').previousElementSibling.textContent = 'Chuva no dia';
}

/* ---------------- simulador: pesquisa por endereço ---------------- */
let ADDR = null, PICK = null, IDX = [];
S.bview = '0'; S.blv = 22;
const BVIEWS = ['0', '3', '6'];
const bName = v => v === '0' ? 'Agora' : v === 'man' ? 'Nível escolhido' : 'Em ' + v + ' dias';
function levelFor(v) { if (v === 'man') return S.blv; if (!PREV) return 13; if (v === '0') return PREV.st.last; return PREV.days[+v].p50; }
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['rua', 'r', 'av', 'avenida', 'travessa', 'tv', 'estrada', 'rodovia', 'beco', 'alameda', 'de', 'da', 'do', 'das', 'dos', 'e']);
function buildIndex() {
  IDX = [];
  ADDR.streets.forEach((s, i) => IDX.push({ kind: 'rua', i, name: s.n, sub: [s.b.join(', '), s.t].filter(Boolean).join(' · '), key: norm(s.n + ' ' + s.b.join(' ') + ' ' + s.t) }));
  ADDR.pois.forEach((p, i) => IDX.push({ kind: p.k === 'bairro' ? 'bairro' : 'lugar', i, name: p.n, sub: [p.k === 'bairro' ? 'Bairro' : cap(p.k || 'lugar'), p.b, p.t].filter(Boolean).join(' · '), key: norm(p.n + ' ' + p.b + ' ' + p.t) }));
}
function search(q) {
  const toks = norm(q).split(' ').filter(t => t && !STOP.has(t)); if (!toks.length) return [];
  const out = [];
  for (const it of IDX) { let sc = 0, ok = true; const nm = norm(it.name);
    for (const t of toks) { if (new RegExp('(^| )' + t).test(nm)) sc += 3; else if (nm.includes(t)) sc += 1.5; else if (it.key.includes(t)) sc += 1; else { ok = false; break; } }
    if (ok) out.push([sc + (it.kind === 'bairro' ? 1 : 0) + (/lajeado/.test(it.key) ? 0.5 : 0), it]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 8).map(x => x[1]);
}
let sugItems = [], sugOn = -1;
function showSug(list) {
  sugItems = list; sugOn = -1; const box = $('sug');
  if (!list.length) { box.innerHTML = $('q').value.trim().length > 2 ? '<button disabled>Nada encontrado. Tente o nome da rua sem o número.</button>' : ''; box.hidden = !box.innerHTML; return; }
  box.innerHTML = list.map((it, k) => `<button role="option" data-k="${k}">${esc(it.name)}<small>${esc(it.sub)}</small></button>`).join(''); box.hidden = false;
}
$('q').addEventListener('input', () => showSug(ADDR ? search($('q').value) : []));
$('q').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!sugItems.length) return; sugOn = (sugOn + (e.key === 'ArrowDown' ? 1 : -1) + sugItems.length) % sugItems.length; $('sug').querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === sugOn)); }
  else if (e.key === 'Enter') { const it = sugItems[Math.max(0, sugOn)]; if (it) choose(it); }
  else if (e.key === 'Escape') $('sug').hidden = true;
});
$('sug').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b) choose(sugItems[+b.dataset.k]); });
document.addEventListener('click', e => { if (!e.target.closest('.search')) $('sug').hidden = true; });
$('bview').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.bview = b.dataset.v; syncSeg('bview', S.bview); $('blv-row').hidden = S.bview !== 'man'; renderAddr(); });
$('blv').addEventListener('input', e => { S.blv = +e.target.value; $('o-blv').textContent = nf(S.blv, 1) + ' m'; renderAddr(); });

function cellsOf(it) {
  if (it.kind === 'rua') { const s = ADDR.streets[it.i], cells = []; for (const seg of s.s) for (let k = 0; k < seg.length; k += 2) cells.push(seg[k + 1] * CW + seg[k]); return cells; }
  const p = ADDR.pois[it.i];
  if (it.kind === 'bairro') { const cells = []; ADDR.streets.forEach(s => { if (s.b[0] === p.n && s.t === p.t) for (const seg of s.s) for (let k = 0; k < seg.length; k += 2) cells.push(seg[k + 1] * CW + seg[k]); }); if (cells.length > 20) return cells; }
  const R = it.kind === 'bairro' ? 22 : 2, cells = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { if (dx * dx + dy * dy > R * R) continue; const x = p.p[0] + dx, y = p.p[1] + dy; if (x >= 0 && y >= 0 && x < CW && y < CH) cells.push(y * CW + x); }
  return cells;
}
function cellPos(c, r) { const k = Math.min(CH - 1, Math.round(r)) * CW + Math.min(CW - 1, Math.round(c)); return new THREE.Vector3((c / CW - .5) * CX[0], CE[k] / 100 * EXC, (r / CH - .5) * CX[1]); }
function choose(it) {
  $('sug').hidden = true; $('q').value = it.name; $('q').blur();
  const cells = cellsOf(it).filter(k => !Cseed[k]); if (!cells.length) return;
  const th = cells.map(k => Cthr[k]).sort((a, b) => a - b);
  let low = cells[0]; for (const k of cells) if (Cthr[k] < Cthr[low]) low = k;
  let cx = 0, cy = 0; for (const k of cells) { cx += k % CW; cy += Math.floor(k / CW); } cx /= cells.length; cy /= cells.length;
  PICK = { it, cells, th, low, cx, cy, mid: th[Math.floor(th.length / 2)] };
  drawPick(); renderAddr(); buildLabels(); legend();
  const p = cellPos(cx, cy); fly = { p: new THREE.Vector3(p.x + 4, p.y + 16, p.z + 20), t: new THREE.Vector3(p.x, p.y, p.z), k: 0 };
  if (matchMedia('(max-width:900px)').matches) $('stage').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}
function stateAt(L) { const ds = []; for (const k of PICK.cells) if (L >= Cthr[k]) ds.push(Math.max(0.1, L - Crel[k])); ds.sort((a, b) => a - b); return { f: ds.length / PICK.cells.length, d: ds.length ? ds[Math.floor(ds.length / 2)] : 0 }; }
function stateTxt(L, it) {
  const s = stateAt(L); if (s.f === 0) return ['Seco', 'var(--ok)'];
  if (it.kind === 'lugar') return [`Alagado, cerca de ${nf(s.d, 1)} m de água`, 'var(--red)'];
  return [`${s.f > .97 ? 'Toda' : Math.max(1, Math.round(s.f * 100)) + '%'} ${it.kind === 'rua' ? 'da rua' : 'do bairro'} com água, em média ${nf(s.d, 1)} m`, s.f > .3 ? 'var(--red)' : 'var(--org)'];
}
function renderAddr() {
  const box = $('pv-addr'); if (!PICK) { box.hidden = true; return; } box.hidden = false;
  const it = PICK.it, first = it.kind === 'lugar' ? PICK.th[0] : PICK.th[Math.min(PICK.th.length - 1, Math.floor(PICK.th.length * 0.03))], L = levelFor(S.bview), [tx, col] = stateTxt(L, it);
  const where = it.kind === 'rua' ? 'no trecho mais baixo da rua' : it.kind === 'bairro' ? 'na parte mais baixa do bairro' : 'neste ponto';
  const firstTxt = first > 36 ? 'A água do Taquari não chega aqui, nem com o rio em 36 m.' : `A água começa a chegar ${where} quando o rio passa de <b>${nf(first, 1)} m</b> na régua.` + (it.kind !== 'lugar' && PICK.mid < 36 && PICK.mid - first > 0.5 ? ` Metade ${it.kind === 'rua' ? 'da rua' : 'do bairro'} fica com água a partir de ${nf(PICK.mid, 1)} m.` : '');
  box.style.setProperty('--c', col);
  box.innerHTML = `<h3>${esc(it.name)}</h3><p class="sub">${esc(it.sub)}</p>
    <div class="big">${bName(S.bview)} (${nf(L, 1)} m): ${tx}</div><p>${firstTxt}</p>
    <div class="trio">${BVIEWS.map(v => { const l = levelFor(v), [t2, c2] = stateTxt(l, it); return `<div class="${v === S.bview ? 'on' : ''}"><small>${bName(v)} · ${nf(l, 1)} m</small><b style="color:${c2}">${t2.split(',')[0]}</b></div>`; }).join('')}</div>
    <p class="note" style="margin-top:10px">Estimativa pelo relevo de satélite (precisão de alguns metros); a altura real de cada casa pode ser diferente.</p>`;
}
let pickLine = null, pickVerts = [];
function drawPick() {
  if (pickLine) { sceneC.remove(pickLine); pickLine.geometry.dispose(); pickLine = null; }
  pickVerts = []; if (!PICK || PICK.it.kind !== 'rua') return;
  const s = ADDR.streets[PICK.it.i], pos = [], idx = [], wd = 0.14;
  for (const seg of s.s) { const pts = []; for (let k = 0; k < seg.length; k += 2) pts.push([seg[k], seg[k + 1]]); const base = pos.length / 3;
    pts.forEach(([c, r], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const pa = cellPos(a[0], a[1]), pb = cellPos(b[0], b[1]), p = cellPos(c, r);
      let dx = pb.x - pa.x, dz = pb.z - pa.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      pos.push(p.x - dz * wd, p.y + 0.3, p.z + dx * wd, p.x + dz * wd, p.y + 0.3, p.z - dx * wd); pickVerts.push(r * CW + c, r * CW + c);
      if (i) { const q = base + (i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(idx);
  pickLine = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.95, side: THREE.DoubleSide })); pickLine.renderOrder = 5; pickLine.visible = S.tab === 'busca'; sceneC.add(pickLine);
}
function colorPick(L) {
  if (!pickLine) return; pickLine.visible = S.tab === 'busca'; const c = pickLine.geometry.attributes.color.array;
  pickVerts.forEach((cell, n) => { const wet = !Cseed[cell] && L >= Cthr[cell]; c[n * 3] = wet ? 0.95 : 1; c[n * 3 + 1] = wet ? 0.3 : 0.85; c[n * 3 + 2] = wet ? 0.25 : 0.2; });
  pickLine.geometry.attributes.color.needsUpdate = true;
}
function hudBusca() {
  const L = levelFor(S.bview), [s2, c2] = status(L);
  document.querySelector('#hud-level small').textContent = 'Rio no mapa';
  $('h-level').textContent = nf(L, 2) + ' m'; $('h-level').style.color = c2; $('h-status').textContent = s2; $('h-status').style.color = c2;
  $('h-fcl').textContent = 'Momento'; $('h-fc').textContent = bName(S.bview);
  $('h-rain').previousElementSibling.textContent = 'Lugar buscado'; $('h-rain').textContent = PICK ? stateTxt(L, PICK.it)[0].split(',')[0] : '—';
  colorPick(L);
}

/* ---------------- simulação rápida ---------------- */
const QS = { sel: new Set(['all']), mm: 120, dur: 24, h0: 13 };
const qsUnits = () => QS.sel.has('all') ? [0, 1, 2, 3, 4, 5, 6, 7] : [...new Set([...QS.sel].map(i => cities[i].u - 1))];
const qOf = h => h >= 13.6 ? M.qFromLevel(h) : cl(h - 12.6) * M.qFromLevel(13.6);
const fmtH = h => h < 48 ? Math.round(h) + ' h' : Math.floor(h / 24) + ' dias e ' + Math.round(h % 24) + ' h';
function playNow() { S.playing = true; $('play').setAttribute('aria-pressed', true); $('play').textContent = '❚❚'; }
function qsOut() { $('o-qs-mm').textContent = QS.mm + ' mm'; $('o-qs-lv').textContent = nf(QS.h0, 1) + ' m'; }
function qsMark() { $('qs-city').querySelectorAll('button').forEach(b => { const on = b.dataset.v === 'all' ? QS.sel.has('all') : QS.sel.has(+b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
function qsBuild() {
  $('qs-city').innerHTML = '<button data-v="all">Toda a bacia</button>' + cities.map((c, i) => [c.n, i]).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([n, i]) => `<button data-v="${i}">${esc(n)}</button>`).join('');
  qsMark(); qsOut();
}
function qsLive() { if (!PREV) return; QS.h0 = cl(Math.round(PREV.st.last * 10) / 10, 13, 30); $('qs-lv').value = QS.h0; qsOut(); if (S.scen === 'rapida') qsRun(false); }
function qsRun(play, frameIt) {
  if (!cities.length || !P.Smax) return;
  endChallenge(true);
  S.sched.forEach(a => a.fill(0));
  const us = qsUnits();
  for (const u of us) for (let t = 0; t < T; t++) S.sched[u][t] = M.hyeto(QS.mm, QS.dur, 0, t);
  S.theta = cl(Math.max(PREV ? PREV.th0 : 0.5, 0.5 + (QS.h0 - 14) * 0.05), 0.2, 0.95);
  S.h0 = QS.h0; S.scen = 'rapida'; markScen(); syncSoil(); recompute();
  $('qs-where').textContent = 'Chove em: ' + us.map(u => UNAME[u]).join(', ') + '. Cada cidade molha a região inteira em volta dela.';
  qsResult();
  if (frameIt && S.tab === 'sim') qsFrame();
  if (play) { setT(0); playNow(); }
}
function qsFrame() {
  if (QS.sel.has('all')) { fly = { p: viewB.pos.clone(), t: viewB.tgt.clone(), k: 0 }; return; }
  const us = qsUnits(), pts = cities.filter(c => us.includes(c.u - 1) || c.n === 'Lajeado').map(c => bxy(c.x, c.y));
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ext = Math.max(x1 - x0, z1 - z0, 40);
  fly = { p: new THREE.Vector3(cx - ext * 0.2, ext * 0.55 + 22, cz + ext * 0.75 + 25), t: new THREE.Vector3(cx, 0, cz), k: 0 };
}
function qsResult() {
  const hs = series.map(s => s.h), h0 = hs[0]; let pk = 0, tp = 0; hs.forEach((v, t) => { if (v > pk) { pk = v; tp = t; } });
  const rise = hs.findIndex(v => v > h0 + 0.2), [st, col] = status(pk);
  const when = c => { if (h0 >= c) return 'já está acima'; const k = hs.findIndex(v => v >= c); return k < 0 ? 'não chega' : 'em ' + fmtH(k); };
  const ov = $('simov'); ov.style.setProperty('--c', col);
  ov.innerHTML = `<small>Lajeado · ${QS.mm} mm em ${QS.dur} h · rio começando em ${nf(h0, 1)} m</small><b>${pk > h0 + 0.2 ? `Sobe até ${nf(pk, 1)} m em ${fmtH(tp)}` : 'O rio quase não sobe'} · ${st}</b>
   <div class="ovk"><span class="y">15 m: ${when(15)}</span><span class="o">17 m: ${when(17)}</span><span class="r">19 m: ${when(19)}</span></div><div class="ovn" id="simnow"></div>`;
  const box = $('qs-res'); box.style.setProperty('--c', col);
  box.innerHTML = `<h3>Resultado em Lajeado</h3><p class="sub">${QS.mm} mm em ${QS.dur} h · rio começando em ${nf(h0, 1)} m</p>
   <div class="big">${pk > h0 + 0.2 ? `Sobe até ${nf(pk, 1)} m em ${fmtH(tp)}` : 'O rio quase não sobe'} · ${st}</div>
   <div class="kv"><div><small>Começa a subir</small><b>${rise < 0 ? '—' : 'em ' + fmtH(rise)}</b></div><div><small>Atenção · 15 m</small><b>${when(15)}</b></div><div><small>Alerta · 17 m</small><b>${when(17)}</b></div><div><small>Inundação · 19 m</small><b style="color:${pk >= 19 ? 'var(--red)' : 'var(--ink)'}">${when(19)}</b></div></div>
   <p class="note" style="margin-top:10px">Tempos contados a partir do início da chuva. A água que cai na Serra leva até 2 dias para chegar; perto de Lajeado, poucas horas. Estimativa do modelo, com erro típico de ±1,5 m.</p>`;
}
function drawSim() {
  if (!series.length || $('p-sim').hidden) return;
  const [x, w, h] = prepCanvas($('c-sim')); x.clearRect(0, 0, w, h);
  const pl = 28, pr = 8, pt = 8, pb = 18, hs = series.map(s => s.h);
  const Lmx = Math.max(20, Math.ceil(Math.max(...hs) + 1)), Lmn = Math.min(12, Math.floor(Math.min(...hs) - .5));
  const X = t => pl + t / (T - 1) * (w - pl - pr), Y = v => pt + (Lmx - v) / (Lmx - Lmn) * (h - pt - pb);
  x.font = '12px Barlow,sans-serif';
  [[19, Lmx, 'rgba(235,87,87,.14)'], [17, 19, 'rgba(242,153,74,.13)'], [15, 17, 'rgba(242,201,76,.10)']].forEach(([a, b, c]) => { x.fillStyle = c; x.fillRect(pl, Y(b), w - pl - pr, Y(a) - Y(b)); });
  const us = qsUnits(); let rmax = 4; const rr = []; for (let t = 0; t < T; t++) { let s = 0; for (const u of us) s += S.sched[u][t]; s /= us.length; rr.push(s); rmax = Math.max(rmax, s); }
  x.fillStyle = 'rgba(95,183,212,.45)'; rr.forEach((v, t) => { if (v > 0) x.fillRect(X(t), pt, Math.max(1, (w - pl - pr) / T), v / rmax * (h - pt - pb) * .3); });
  const stp = Lmx - Lmn > 12 ? 4 : 2; x.fillStyle = '#9fb2b7'; for (let v = Math.ceil(Lmn / stp) * stp; v <= Lmx; v += stp) x.fillText(v, 4, Y(v) + 4);
  for (let d = 2; d < 10; d += 2) { x.strokeStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.moveTo(X(d * 24), pt); x.lineTo(X(d * 24), h - pb); x.stroke(); x.fillStyle = '#9fb2b7'; x.fillText(d * 24 + ' h', X(d * 24) - 12, h - 4); }
  x.strokeStyle = '#5fb7d4'; x.lineWidth = 2; x.beginPath(); hs.forEach((v, t) => t ? x.lineTo(X(t), Y(v)) : x.moveTo(X(t), Y(v))); x.stroke(); x.lineWidth = 1;
  let pk = 0, tp = 0; hs.forEach((v, t) => { if (v > pk) { pk = v; tp = t; } });
  x.fillStyle = '#fff'; x.fillText('pico ' + nf(pk, 1) + ' m', Math.min(X(tp) + 4, w - pr - 70), Math.max(pt + 12, Y(pk) - 5));
  const ti = Math.min(T - 1, Math.floor(S.t)); x.strokeStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.moveTo(X(S.t), pt); x.lineTo(X(S.t), h - pb); x.stroke();
  x.fillStyle = status(hs[ti])[1]; x.beginPath(); x.arc(X(S.t), Y(hs[ti]), 4, 0, 7); x.fill();
}
$('qs-city').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v;
  if (v === 'all') QS.sel = new Set(['all']); else { QS.sel.delete('all'); const i = +v; if (QS.sel.has(i)) QS.sel.delete(i); else QS.sel.add(i); if (!QS.sel.size) QS.sel.add('all'); }
  qsMark(); qsRun(true, true); });
$('qs-mm').addEventListener('input', e => { QS.mm = +e.target.value; qsOut(); qsRun(false); });
$('qs-lv').addEventListener('input', e => { QS.h0 = +e.target.value; qsOut(); qsRun(false); });
for (const id of ['qs-mm', 'qs-lv']) $(id).addEventListener('change', () => { setT(0); playNow(); });
$('qs-dur').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; QS.dur = +b.dataset.v; syncSeg('qs-dur', b.dataset.v); qsRun(true); });
$('qs-lvq').addEventListener('click', e => { if (!e.target.closest('button') || !PREV) return; QS.h0 = cl(Math.round(PREV.st.last * 10) / 10, 13, 30); $('qs-lv').value = QS.h0; qsOut(); qsRun(true); });
$('qs-replay').addEventListener('click', () => { setT(0); playNow(); });
$('qs-city3d').addEventListener('click', () => { S.lsrc = 'sim'; syncSeg('lsrc', 'sim'); saveView(); setTab('lajeado'); });

/* ---------------- loop ---------------- */
let clock = 0, last = performance.now(), hudT = 0;
function frame(now) {
  if (window.TAQ_MAPA_OPEN) { last = now; requestAnimationFrame(frame); return; }
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (S.playing) { S.t += dt * S.speed; if (S.t >= T - 1) { S.t = T - 1; S.playing = false; $('play').setAttribute('aria-pressed', false); $('play').textContent = '▶'; if (S.challenge && !S.challenge.done) endChallenge(); } $('tslider').value = S.t; }
  if (S.challenge && !S.challenge.done && S.challenge.tc >= 0 && S.t > S.challenge.tc + 24) endChallenge();
  const ti = Math.min(T - 1, Math.floor(S.t));
  if (fly) { fly.k = Math.min(1, fly.k + dt * 0.9); camera.position.lerp(fly.p, 0.06); controls.target.lerp(fly.t, 0.06); if (fly.k >= 1) fly = null; }
  controls.update();
  const rainNow = S.sched.map(a => a[ti] || 0); const storm = cl(Math.max(...rainNow) / 30, 0, 0.6);
  if (!isCity() && basinMesh) {
    if (ti !== lastTi || dirtyRivers) { updateRivers(S.t); lastTi = ti; dirtyRivers = false; const wet = M.UNITS.map((u, i) => { let a = 0; for (let t = Math.max(0, ti - 72); t <= ti; t++) a += S.sched[i][t]; return cl(a / 150); }); basinMat.uniforms.wet.value = wet; }
    basinMat.uniforms.rain.value = rainNow.map(r => cl(r / 15)); basinMat.uniforms.time.value = clock; basinMat.uniforms.hover.value = S.hover + 1; basinMat.uniforms.storm.value = storm * 0.4;
    riverMesh.material.uniforms.time.value = reduce ? 0 : clock; updateRainBasin(dt, ti);
    if (renderer) renderer.render(sceneB, camera);
  } else if (cityMesh) {
    const L = currentLevel(), hint = S.tab === 'prev' || S.tab === 'busca' ? 0 : currentHint(), local = S.tab === 'busca' ? 0 : S.tab === 'prev' ? (PREV ? PREV.days[selDay].rL / 8 : 0) : rainNow[7] + S.lr;
    for (const m of cityMat) { m.uniforms.level.value = L; m.uniforms.risk.value = (S.layer === 'risk' && S.tab === 'lajeado') ? 1 : 0; m.uniforms.wetness.value = cl(local / 30); m.uniforms.storm.value = cl(local / 60, 0, .5); }
    waterMat.uniforms.level.value = L; waterMat.uniforms.hint.value = hint; waterMat.uniforms.time.value = reduce ? 0 : clock; waterMat.uniforms.cam.value.copy(camera.position);
    updateRainCity(dt, local);
    if (renderer) renderer.render(sceneC, camera);
  }
  placeLabels();
  hudT += dt; if (hudT > 0.15) { hudT = 0; hud(ti, rainNow); }
  requestAnimationFrame(frame);
}
function hud(ti, rainNow) {
  if (S.tab === 'sim' && series.length && $('simnow')) { const h = series[ti].h, [s3, c3] = status(h); $('simnow').innerHTML = `Na animação: <b>${fmtH(Math.floor(S.t))}</b> depois do início · rio em <b style="color:${c3}">${nf(h, 1)} m</b>`; }
  if (S.tab === 'busca') { hudBusca(); return; }
  if (S.tab === 'prev') { hudPrev(); if (bannerT > 0) { bannerT -= 0.15; if (bannerT <= 0) $('banner').hidden = true; } return; }
  if (!series.length) return;
  const city = isCity(); const L = city ? currentLevel() : series[ti].h; const [st, col] = status(L);
  $('h-level').textContent = nf(L, 2) + ' m'; $('h-level').style.color = col; $('h-status').textContent = st; $('h-status').style.color = col;
  $('tlabel').textContent = fmtT(S.t);
  const hide = S.challenge && !S.challenge.done;
  if (hide) { $('h-fcl').textContent = 'Previsão'; $('h-fc').textContent = 'escondida'; }
  else { let pk = 0, tp = 0; for (let t = ti; t < T; t++) if (series[t].h > pk) { pk = series[t].h; tp = t; } let pa = 0; for (let t = 0; t < T; t++) pa = Math.max(pa, series[t].h);
    if (pk > L + 0.05) { $('h-fcl').textContent = 'Pico previsto'; $('h-fc').textContent = `${nf(pk, 1)} m em ${Math.round(tp - S.t)} h`; } else { $('h-fcl').textContent = 'Pico do evento'; $('h-fc').textContent = nf(pa, 1) + ' m'; } }
  const At = M.UNITS.reduce((a, u) => a + u.A, 0); const rm = rainNow.reduce((a, r, i) => a + r * M.UNITS[i].A, 0) / At;
  $('h-rain').textContent = city ? nf(rainNow[7] + S.lr, 0) + ' mm/h em Lajeado' : nf(rm, 1) + ' mm/h na bacia';
  if (S.tab === 'bacia') { drawCharts(); if (Math.floor(clock * 2) % 2 === 0) updateUnitsList(); }
  if (S.tab === 'sim') drawSim();
  if (city && cmeta) { const a = areaAt(L); $('k-area').textContent = nf(a[1], 1) + ' km²'; $('k-urb').textContent = depthStats(L); $('k-bw').textContent = L > 16 ? '−' + Math.round((1 - curBW()) * 100) + '% de escoamento' : 'sem remanso'; $('k-int').textContent = nf(currentHint(), 1) + ' m'; }
  if (bannerT > 0) { bannerT -= 0.15; if (bannerT <= 0) $('banner').hidden = true; }
}

/* ---------------- boot ---------------- */
function fillStatic() {
  $('citysel').innerHTML = cities.map((c, i) => [c.n, i]).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([n, i]) => `<option value="${i}">${esc(n)}</option>`).join('');
  const lj = cities.findIndex(c => c.n === 'Serafina Corrêa'); if (lj >= 0) $('citysel').value = lj;
  const off = { 8: ['Lajeado (régua)', 23665], 6: ['Encantado', 19200], 1: ['Rio das Antas na RS-122', 7367], 2: ['Rio Turvo (foz)', 3783], 4: ['Rio Carreiro (foz)', 2566], 5: ['Rio Guaporé (foz)', 2489], 7: ['Rio Forqueta (foz)', 2848], 3: ['Antas em Linha José Júlio', 12985] };
  $('area-table').tBodies[0].innerHTML = bmeta.outlets.map(o => `<tr><td>${esc(off[o.id][0])}</td><td class="n">${nf(o.Atot, 0)} km²</td><td class="n">${nf(off[o.id][1], 0)} km²</td></tr>`).join('');
  const ev = [['Set/2023', 29.53, [190, 220, 180, 260, 250, 180, 160, 120], 40, 0.8], ['Mai/2024', 33.67, [420, 340, 520, 390, 430, 450, 560, 410], 120, 0.95], ['Jul/2026', 24.76, [60, 90, 80, 170, 160, 100, 110, 80], 32, 0.7]];
  $('cal-table').innerHTML = ev.map(([n, o, tot, d, th]) => `<tr><td>${n}</td><td class="n">${nf(o, 2)} m</td><td class="n">${nf(M.runEvent(tot, d, th, 300, P).peak.h, 2)} m</td></tr>`).join('');
  outBI(); outCity(); qsBuild();
}
const addrP = fetch('addr.json').then(r => r.ok ? r.json() : null).catch(() => null);
/* Dados do dia (nível medido, chuva prevista, cenários). No app do Claude vêm do live.json ao lado da página, trocado por uma tarefa agendada.
   No site (GitHub Pages) vêm do ramo "dados" do repositório, refeito de hora em hora por uma rotina gratuita do GitHub; vale o mais novo dos dois. */
const LIVE_URL = window.TAQ_LIVE_URL || (() => { const m = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i), rp = location.pathname.split('/').filter(Boolean)[0]; return m && rp ? `https://raw.githubusercontent.com/${m[1]}/${rp}/dados/live.json` : null; })();
const getLive = () => { const loc = () => fetch('live.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null); if (!LIVE_URL) return loc();
  return Promise.all([fetch(LIVE_URL + '?t=' + Math.floor(Date.now() / 3e5), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null), loc()]).then(([a, b]) => !a || !a.obs ? b : !b || !b.updated || a.updated >= b.updated ? a : b); };
const liveP = window.TAQ_LIVEP = getLive();
Promise.all([loadJSON('params.json'), loadJSON('basin_meta.json'), loadJSON('cities.json'), loadJSON('rivers.json'), loadJSON('city_meta.json'),
  loadImg('basin_h.webp'), loadImg('basin_lab.webp'), loadImg('basin_tex_s.webp'), loadImg('city_a.webp'), loadImg('city_b.webp'), loadImg('city_c.webp'), loadImg('city_tex0_s.webp'), loadImg('city_tex1_s.webp')])
  .then(([p, bm, cs, rv, cm, bh, bl, bt, ca, cb, cc, ct0, ct1]) => {
    P = p; bmeta = bm; cities = cs; rivers = rv; cmeta = cm;
    buildBasin(bh, bl, bt); buildCity(ca, cb, cc, [ct0, ct1]);
    { const gl = cmeta.labels.find(l => l.k === 'gauge'); const gx = (gl.x - .5) * CX[0], gz = (gl.y - .5) * CX[1]; viewP = { pos: new THREE.Vector3(gx + 6, 34, gz + 40), tgt: new THREE.Vector3(gx - 4, 1, gz - 6) }; viewS = { pos: viewP.pos.clone(), tgt: viewP.tgt.clone() }; }
    fillStatic(); resize();
    const saved = window.claude?.hot?.data;
    scenario('mai24'); markScen();
    if (saved && saved.sched) { try { saved.sched.forEach((a, u) => a.forEach((v, t) => S.sched[u][t] = v)); S.theta = saved.theta; S.scen = saved.scen || ''; S.h0 = saved.h0 ?? null; syncSoil(); recompute(); markScen(); setT(saved.t || 0); setTab(saved.tab && TABS.includes(saved.tab) ? saved.tab : 'prev'); } catch (e) { setTab('prev'); } }
    else setTab('prev');
    liveP.then(l => { LIVE = l; buildPrev(); qsLive(); if (PREV && S.scen === 'mai24' && S.tab === 'prev') { scenario('hoje'); markScen(); }
      setInterval(() => { // de 15 em 15 min: busca dados novos e refaz os rótulos de data
        getLive().then(n => { if (n && n.obs && (!LIVE || n.updated > LIVE.updated)) { LIVE = n; buildPrev(); qsLive(); window.dispatchEvent(new CustomEvent('taq-live', { detail: n })); } else if (PREV) renderPrev(); }); }, 15 * 60 * 1000); });
    addrP.then(a => { ADDR = a; if (a) buildIndex(); else $('q').placeholder = 'Busca indisponível'; });
    $('loading').hidden = true; requestAnimationFrame(frame);
    const swap = (src, tex) => { const im = new Image(); im.onload = () => { tex.image = im; tex.needsUpdate = true; }; im.src = src; };
    const heavy = () => { if (window.TAQ_MAPA_OPEN) return setTimeout(heavy, 1500); swap('basin_tex.webp', basinMat.uniforms.tex.value); cityMat.forEach((m, k) => swap('city_tex' + k + '.webp', m.uniforms.tex.value));
      const ci = new Image(); ci.onload = () => { const t = new THREE.Texture(ci); t.needsUpdate = true; t.anisotropy = Math.min(8, renderer ? renderer.capabilities.getMaxAnisotropy() : 1); t.minFilter = THREE.LinearMipMapLinearFilter; cityMat.forEach(m => { m.uniforms.core.value = t; m.uniforms.coreOn.value = 1; }); }; ci.src = 'core_tex.webp';
      fetch('buildings.json').then(r => r.ok ? r.json() : null).then(j => { if (!j) return null; const bs = atob(j.b64), u = new Uint8Array(bs.length); for (let i = 0; i < bs.length; i++) u[i] = bs.charCodeAt(i); return u.buffer; }).then(buildBuildings).catch(() => { }); }; setTimeout(heavy, 300);
    if (!renderer) { const b = $('banner'); b.textContent = 'Este navegador não liberou o 3D (WebGL). Os gráficos, a tabela de chuva e o desafio funcionam; para ver o mapa, ative a aceleração de hardware ou use outro navegador.'; b.hidden = false; bannerT = 1e9; }
  }).catch(e => { $('ld-txt').textContent = 'Não foi possível carregar os dados do mapa. Recarregue a página.'; console.error(e); });
window.TAQ = { prev: () => PREV, live: () => LIVE };
window.claude?.hot?.snapshot?.(() => ({ mapa: !!window.TAQ_MAPA_OPEN, tab: S.tab, theta: S.theta, t: S.t, scen: S.scen, h0: S.h0, sched: S.sched.map(a => Array.from(a, v => Math.round(v * 100) / 100)) }));
}
