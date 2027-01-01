'use strict';
{
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const touch = matchMedia('(pointer:coarse)').matches;
const store = {
  get(k) { try { return localStorage.getItem('moon-' + k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('moon-' + k, v); } catch (e) { /* 存不了就算了 */ } },
};

// ---------- 画面 ----------
const TIERS = [1.75, 1, 0.7, 0.45];
let tier = Math.max(0, Math.min(3, Number(store.get('tier')) || 0));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: tier < 2, powerPreference: 'high-performance' });
} catch (e) {
  document.body.className = 'menu';
  $('res').textContent = '这个浏览器打不开 3D 画面。请换用最新版 Chrome 或 Edge，并打开硬件加速。';
  throw e;
}
document.body.prepend(renderer.domElement);
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[tier]));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
let slowMs = 0, frames = 0;
function watchSpeed(ms) { // 太慢就自动降低清晰度
  if (ms > 1000) return;
  slowMs += ms;
  if (++frames < 30) return;
  if (slowMs / frames > 25 && tier < 3) { tier++; store.set('tier', tier); resize(); }
  slowMs = frames = 0;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
const ramp = canvasTexture(4, 1, (g) => ['#777', '#bbb', '#fff', '#fff'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i, 0, 1, 1); }));
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.generateMipmaps = false;
const toon = (color) => new THREE.MeshToonMaterial({ color, gradientMap: ramp });
const flat = (color, more) => new THREE.MeshBasicMaterial({ color, ...more });
const outline = flat(0x150d1c, { side: THREE.BackSide });
outline.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.022;'); };

// ---------- 场景：月夜神社 ----------
scene.background = canvasTexture(4, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, '#0a1c3a'); s.addColorStop(0.42, '#1d5570'); s.addColorStop(0.62, '#4d9a9c'); s.addColorStop(0.7, '#e9a9a0');
  g.fillStyle = s; g.fillRect(0, 0, w, h);
});
scene.fog = new THREE.Fog(0x3d7f8a, 30, 110);
scene.add(new THREE.HemisphereLight(0xd8ecff, 0x6a5a70, 0.55));
const key = new THREE.DirectionalLight(0xfff0dc, 0.62);
key.position.set(-5, 9, 9);
scene.add(key);
const lanterns = [];
{
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const moon = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.fillStyle = '#eddcb8'; for (const [x, y, r] of [[90, 80, 26], [160, 110, 18], [110, 165, 34], [180, 175, 14], [60, 135, 12]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });
  add(new THREE.PlaneGeometry(26, 26), flat(0xffffff, { map: moon, transparent: true, fog: false }), 9, 19, -85);
  for (const [n, z, c, h] of [[7, -80, 0x2c6a7c, 13], [8, -62, 0x1f5063, 9], [9, -48, 0x163c4e, 6]]) {
    for (let i = 0; i < n; i++) add(new THREE.ConeGeometry(h * 1.25, h * (0.8 + ((i * 37) % 10) / 18), 5), flat(c, { fog: false }), (i - n / 2) * h * 1.5 + 3, -1, z, 0, i);
  }
  const floorTex = canvasTexture(1024, 512, (g) => {
    g.fillStyle = '#76868f'; g.fillRect(0, 0, 1024, 512);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 13; x++) {
      const v = (x * 53 + y * 97) % 23;
      g.fillStyle = `rgb(${128 + v},${143 + v},${150 + v})`;
      g.fillRect(x * 80 - (y % 2) * 40 + 2, y * 64 + 2, 76, 60);
    }
    g.strokeStyle = '#4f626d'; g.lineWidth = 9;
    g.beginPath(); g.ellipse(512, 256, 300, 205, 0, 0, 7); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.ellipse(512, 256, 272, 180, 0, 0, 7); g.stroke();
    g.fillStyle = '#4f626d'; g.beginPath(); g.ellipse(512, 256, 120, 84, 0, 0, 7); g.fill();
    g.fillStyle = '#8d9ca4'; g.beginPath(); g.ellipse(545, 240, 104, 74, 0, 0, 7); g.fill(); // 弯月
  });
  const ground = add(new THREE.PlaneGeometry(30, 13), new THREE.MeshLambertMaterial({ map: floorTex }), 0, 0, 0.6, -Math.PI / 2);
  ground.receiveShadow = false;
  add(box(30.6, 1.2, 13.6), new THREE.MeshLambertMaterial({ color: 0x4d5f69 }), 0, -0.62, 0.6);
  add(new THREE.PlaneGeometry(220, 120), new THREE.MeshLambertMaterial({ color: 0x2b5a55 }), 0, -1.2, -20, -Math.PI / 2);
  const red = new THREE.MeshLambertMaterial({ color: 0xc8302f }), dark = new THREE.MeshLambertMaterial({ color: 0x24303c }), wood = new THREE.MeshLambertMaterial({ color: 0x6b4334 }), stone = new THREE.MeshLambertMaterial({ color: 0x8b9aa2 });
  // 神社大殿
  const hall = new THREE.Group();
  hall.position.set(-3, -1, -19);
  scene.add(hall);
  add(box(20, 1.6, 8), stone, 0, 0.8, 0, 0, 0, 0, hall);
  add(box(15, 4.4, 5), wood, 0, 3.8, 0, 0, 0, 0, hall);
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.28, 0.28, 4.6, 8), red, -7.5 + i * 3, 3.8, 3, 0, 0, 0, hall);
  for (let i = 0; i < 5; i++) add(new THREE.PlaneGeometry(2.1, 2.8), flat(0xffca70), -6 + i * 3, 3.7, 2.56, 0, 0, 0, hall);
  for (const [y, s] of [[6.9, 1], [9.9, 0.66]]) {
    const roof = add(new THREE.CylinderGeometry(5.5 * s, 13.5 * s, 2.3, 4, 1), dark, 0, y, 0, 0, Math.PI / 4, 0, hall);
    roof.scale.z = 0.62;
    for (const k of [-1, 1]) add(new THREE.ConeGeometry(0.4, 2.2, 4), red, k * 9.6 * s, y - 0.7, 3.5 * s, 0, 0, -k * 1.1, hall);
  }
  add(box(8.6, 2, 3.6), wood, 0, 8.5, 0, 0, 0, 0, hall);
  // 灯笼
  const paper = flat(0xff6a3d), glow = canvasTexture(64, 64, (g) => { const s = g.createRadialGradient(32, 32, 0, 32, 32, 32); s.addColorStop(0, '#ffb066aa'); s.addColorStop(1, '#ff703000'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); });
  for (const x of [-14, -8.6, 8.6, 14]) {
    add(new THREE.CylinderGeometry(0.1, 0.13, 3.6, 6), dark, x, 1.8, -5.4);
    add(box(1.1, 0.12, 0.12), dark, x, 3.5, -5.2);
    const l = add(new THREE.SphereGeometry(0.46, 12, 8), paper, x, 2.75, -5.1);
    l.scale.y = 1.25;
    for (const y of [-0.5, 0.5]) add(new THREE.CylinderGeometry(0.24, 0.24, 0.13, 10), dark, x, 2.75 + y * 1.15, -5.1);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.set(x, 2.75, -4.9); s.scale.setScalar(4.6);
    scene.add(s); lanterns.push(s);
  }
  // 樱花树
  const pinks = [0xf7a8c0, 0xffc4d4, 0xe988a8].map((c) => new THREE.MeshLambertMaterial({ color: c })), blob = new THREE.IcosahedronGeometry(1, 1);
  for (const [x, z, s] of [[-14.5, -10, 1.25], [13.5, -9, 1.35], [20, -15, 1.6], [-22, -16, 1.7], [9, -24, 1.5]]) {
    add(new THREE.CylinderGeometry(0.28 * s, 0.5 * s, 4.4 * s, 7), wood, x, 1.2 * s, z, 0, 0, 0.12);
    for (let i = 0; i < 8; i++) { const a = i * 2.4, r = i ? 1.9 * s : 0, m = add(blob, pinks[i % 3], x + Math.cos(a) * r, 4.2 * s + Math.sin(i * 1.7) * 0.8 * s, z + Math.sin(a) * r * 0.7, i, i); m.scale.setScalar((1.25 + (i % 3) * 0.3) * s); }
  }
}
const PETALS = 70, dummy = new THREE.Object3D();
const petalMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.11), flat(0xffc4d4, { side: THREE.DoubleSide }), PETALS);
petalMesh.frustumCulled = false;
scene.add(petalMesh);
const petals = Array.from({ length: PETALS }, () => ({ x: rand(-16, 16), y: rand(0, 9), z: rand(-9, 5), s: rand(0, 6) }));
function drawPetals(dt, time) {
  petals.forEach((p, i) => {
    p.y -= dt * 0.75; p.x += dt * (0.6 + Math.sin(time + p.s) * 0.7);
    if (p.y < 0) { p.y = 9; p.x = rand(-18, 14); }
    dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(time * 1.3 + p.s, p.s, time + p.s); dummy.scale.setScalar(1); dummy.updateMatrix();
    petalMesh.setMatrixAt(i, dummy.matrix);
  });
  petalMesh.instanceMatrix.needsUpdate = true;
}
// 放奥义时压暗背景
const veil = new THREE.Mesh(new THREE.PlaneGeometry(200, 90), flat(0x080412, { transparent: true, opacity: 0, depthWrite: false, fog: false }));
veil.position.set(0, 10, -4.3);
const veilFloor = new THREE.Mesh(new THREE.PlaneGeometry(200, 30), veil.material);
veilFloor.rotation.x = -Math.PI / 2; veilFloor.position.set(0, 0.012, 10.7);
scene.add(veil, veilFloor);

// ---------- 人物 ----------
const SPH = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const CYL = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const CONE = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n);
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function buildHero(c) {
  const root = new THREE.Group(), body = new THREE.Group(), mats = [], geos = [];
  root.add(body);
  const M = (color) => { const m = toon(color); mats.push(m); return m; };
  const put = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, line = true) => {
    const m = new THREE.Mesh(geo, mat);
    geos.push(geo);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    if (line) m.add(new THREE.Mesh(geo, outline));
    parent.add(m);
    return m;
  };
  const look = {
    flame: { skin: 0xe9b083, hair: 0x8c2216, top: 0x2b2230, trim: 0xff5a2a, leg: 0x3a2b33, eye: '#ff6a1f', w: 1 },
    frost: { skin: 0xffe3d6, hair: 0x8fd0f0, top: 0x2f7fc4, trim: 0xe8f8ff, leg: 0x20456e, eye: '#1f9be0', w: 0.88 },
    thunder: { skin: 0xc98d5e, hair: 0x2c2620, top: 0xd99a1c, trim: 0x4b3523, leg: 0x4b3523, eye: '#a86a00', w: 1.28 },
    shade: { skin: 0xf2d8cc, hair: 0x1b1626, top: 0x2b2140, trim: 0x9a4dff, leg: 0x211a31, eye: '#9a4dff', w: 0.9 },
  }[c.id];
  const skin = M(look.skin), hair = M(look.hair), top = M(look.top), trim = M(look.trim), leg = M(look.leg), white = M(0xf7f3ea), dark = M(0x241d2b);
  const w = look.w;
  // 躯干
  const torso = new THREE.Group();
  body.add(torso);
  put(torso, CYL(0.27 * w, 0.2 * w, 0.52), top, 0, 0.3, 0).scale.z = 0.78;
  put(torso, CYL(0.225 * w, 0.235 * w, 0.13), trim, 0, 0.06, 0).scale.z = 0.85;
  put(body, CYL(0.21 * w, 0.24 * w, 0.18), leg, 0, -0.06, 0).scale.z = 0.85;
  // 头和脸
  const head = new THREE.Group();
  head.position.y = 0.62;
  torso.add(head);
  put(head, CYL(0.09 * w, 0.1 * w, 0.14), skin, 0, -0.02, 0, 0, 0, 0, false);
  const face = canvasTexture(256, 256, (g) => {
    const masked = c.id === 'shade';
    if (masked) { g.fillStyle = '#f6f1ff'; g.beginPath(); g.ellipse(128, 128, 92, 108, 0, 0, 7); g.fill(); g.fillStyle = '#9a4dff'; g.beginPath(); g.moveTo(128, 38); g.lineTo(142, 88); g.lineTo(128, 108); g.lineTo(114, 88); g.fill(); }
    for (const s of [-1, 1]) {
      g.save(); g.translate(128 + s * 45, 132);
      if (masked) { g.fillStyle = '#1b1028'; g.beginPath(); g.ellipse(0, 2, 27, 11, s * 0.28, 0, 7); g.fill(); g.fillStyle = look.eye; g.beginPath(); g.arc(0, 2, 7, 0, 7); g.fill(); } else {
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 4, 23, c.id === 'thunder' ? 17 : 25, 0, 0, 7); g.fill();
        g.fillStyle = look.eye; g.beginPath(); g.ellipse(0, 6, 14, c.id === 'thunder' ? 14 : 19, 0, 0, 7); g.fill();
        g.fillStyle = '#1a1018'; g.beginPath(); g.ellipse(0, 7, 6, 9, 0, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(-5, -2, 5, 0, 7); g.fill();
        g.strokeStyle = '#1a1018'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, c.id === 'frost' ? -14 : -12 + s * 7); g.quadraticCurveTo(0, -27, 26, c.id === 'frost' ? -14 : -12 - s * 7); g.stroke();
        g.lineWidth = c.id === 'thunder' ? 13 : 8; g.strokeStyle = `#${new THREE.Color(c.id === 'frost' ? 0x8fb4cc : look.hair).getHexString()}`; g.beginPath(); g.moveTo(-24, -38 + s * 7); g.lineTo(22, -38 - s * 7); g.stroke();
      }
      g.restore();
    }
    if (!masked) { g.strokeStyle = '#7a3328'; g.lineWidth = 6; g.beginPath(); g.moveTo(110, 200); g.quadraticCurveTo(128, c.id === 'flame' ? 212 : 204, 148, 196); g.stroke(); }
    if (c.id === 'flame') { g.strokeStyle = '#ff5a2a'; g.lineWidth = 9; g.beginPath(); g.moveTo(36, 176); g.lineTo(66, 190); g.stroke(); }
  });
  put(head, SPH(0.33, 20, 16), skin, 0, 0.3, 0);
  const visor = put(head, new THREE.SphereGeometry(0.338, 20, 14, Math.PI * 0.5 - 0.95, 1.9, 0.62, 1.75), new THREE.MeshBasicMaterial({ map: face, transparent: true }), 0, 0.3, 0, 0, 0, 0, false);
  // 头发和装扮
  const tails = [];
  const ribbon = (parent, mat, x, y, z, n, width, len, base = 0.5) => { // 随动作飘动的布带
    let at = parent;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      g.position.set(i ? 0 : x, i ? -len : y, i ? 0 : z);
      put(g, BOX(width * (1 - i * 0.07), len, 0.04), mat, 0, -len / 2, 0);
      at.add(g); tails.push({ g, i, base: i ? 0.08 : base }); at = g;
    }
  };
  const back = c.id === 'flame' || c.id === 'thunder'; // 这两人的头发要盖住后脑勺
  put(head, new THREE.SphereGeometry(0.36, 18, 12, 0, 7, 0, back ? 1.62 : 1.25), hair, 0, back ? 0.31 : 0.33, -0.03, back ? -0.72 : -0.25);
  if (c.id !== 'shade') for (const s of [-1, 1]) put(head, SPH(0.075, 8, 6), skin, s * 0.33, 0.27, 0.02);
  if (c.id === 'flame') {
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.42; put(head, CONE(0.13, 0.46), hair, Math.sin(a) * 0.24, 0.52 + Math.cos(a) * 0.1, -0.2 - Math.cos(a) * 0.04, -1.1 - (i % 2) * 0.35, 0, -a * 0.75); }
    for (const s of [-1, 1]) { put(head, CONE(0.1, 0.26, 4), hair, s * 0.2, 0.7, 0.04, 0.1, 0, -s * 0.3); put(head, CONE(0.1, 0.3), hair, s * 0.16, 0.54, 0.26, 2.3, 0, s * 0.4); }
    put(torso, new THREE.TorusGeometry(0.17, 0.07, 6, 14), white, 0, 0.55, 0, Math.PI / 2);
    ribbon(body, trim, 0.1, 0, -0.18, 4, 0.13, 0.2); ribbon(body, trim, -0.07, 0, -0.18, 3, 0.13, 0.2);
  } else if (c.id === 'frost') {
    hair.side = THREE.DoubleSide;
    put(head, new THREE.CylinderGeometry(0.355, 0.43, 0.5, 18, 1, true, Math.PI * 0.42, Math.PI * 1.16), hair, 0, 0.13, -0.02); // 只盖住后面，不挡脸
    for (const s of [-1, 1]) { put(head, BOX(0.07, 0.4, 0.1), hair, s * 0.335, 0.2, 0.08, 0, 0, s * 0.05); put(head, CONE(0.11, 0.3), hair, s * 0.11, 0.53, 0.27, 2.55, 0, s * 0.5); }
    put(head, SPH(0.07), M(0xffcf3f), 0.3, 0.52, 0.05);
    put(body, CYL(0.22, 0.44, 0.4, 14), top, 0, -0.24, 0); put(body, CYL(0.44, 0.45, 0.05, 14), trim, 0, -0.45, 0);
    ribbon(torso, trim, 0, 0.2, -0.2, 4, 0.2, 0.19);
  } else if (c.id === 'thunder') {
    put(head, SPH(0.15), hair, 0, 0.74, -0.06); put(head, CYL(0.09, 0.09, 0.08), trim, 0, 0.64, -0.05);
    for (const s of [-1, 1]) put(head, BOX(0.08, 0.3, 0.16), hair, s * 0.31, 0.22, 0.02);
    put(head, CONE(0.16, 0.26, 8), hair, 0, 0.02, 0.24, 2.75);
    for (const s of [-1, 1]) put(torso, SPH(0.19), trim, s * 0.4, 0.5, 0);
    const halo = new THREE.Group(); halo.position.set(0, 0.5, -0.38); torso.add(halo); // 背后的一圈鼓
    put(halo, new THREE.TorusGeometry(0.72, 0.035, 6, 28), trim);
    for (let i = 0; i < 7; i++) { const a = -0.4 + i * (Math.PI + 0.8) / 6; put(halo, CYL(0.15, 0.15, 0.13, 12), M(0xc8302f), Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0, Math.PI / 2); put(halo, CYL(0.11, 0.11, 0.15, 12), white, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0, Math.PI / 2, 0, 0, false); }
  } else {
    put(head, new THREE.SphereGeometry(0.4, 18, 14, 0, 7, 0, 1.75), top, 0, 0.31, -0.07, -0.5); // 兜帽
    put(head, CONE(0.17, 0.34, 8), top, 0, 0.55, -0.36, -1.9);
    put(torso, new THREE.TorusGeometry(0.2, 0.085, 7, 14), trim, 0, 0.55, 0, Math.PI / 2);
    ribbon(torso, trim, 0.1, 0.55, -0.2, 6, 0.17, 0.2, 0.9); ribbon(torso, trim, -0.1, 0.55, -0.2, 5, 0.15, 0.2, 0.8);
  }
  // 手脚
  const limb = (parent, x, y, mA, mB, r, a, b) => {
    const A = new THREE.Group(), B = new THREE.Group();
    A.position.set(x, y, 0); B.position.y = -a; A.rotation.order = 'ZXY';
    put(A, CYL(r * 1.12, r, a), mA, 0, -a / 2, 0); put(A, SPH(r * 1.12, 10, 8), mA, 0, 0, 0, 0, 0, 0, false);
    put(B, SPH(r, 10, 8), mB, 0, 0, 0, 0, 0, 0, false); put(B, CYL(r, r * 0.85, b), mB, 0, -b / 2, 0);
    A.add(B); parent.add(A);
    return { A, B };
  };
  const sleeve = c.id === 'flame' ? skin : top;
  const arms = [-1, 1].map((s) => limb(torso, s * 0.31 * w, 0.5, sleeve, c.id === 'thunder' ? skin : c.id === 'flame' ? trim : top, 0.085 * w, 0.26, 0.25));
  const legs = [-1, 1].map((s) => { const l = limb(body, s * 0.12 * w, -0.1, leg, c.id === 'frost' ? white : leg, 0.1 * w, 0.29, 0.28); put(l.B, BOX(0.16 * w, 0.1, 0.3), c.id === 'thunder' ? trim : dark, 0, -0.3, 0.05); return l; });
  for (const [i, a] of arms.entries()) {
    const s = i ? 1 : -1, y = -0.29;
    if (c.id === 'flame') put(a.B, SPH(0.135), trim, 0, y, 0);
    else if (c.id === 'thunder') { put(a.B, SPH(0.14), skin, 0, y, 0); put(a.B, CYL(0.04, 0.04, 0.5, 8), M(0x8a5a34), 0, y, 0.18, Math.PI / 2); put(a.B, CYL(0.13, 0.13, 0.26, 10), M(0xffc928), 0, y, 0.48, Math.PI / 2); } else {
      put(a.B, SPH(0.085), skin, 0, y, 0);
      if (c.id === 'frost') { put(a.B, CYL(0.09, 0.19, 0.24, 10), trim, 0, -0.16, 0); const fan = put(a.B, new THREE.CircleGeometry(0.42, 12, -0.2, Math.PI + 0.4), new THREE.MeshBasicMaterial({ color: s > 0 ? 0x9fe6ff : 0xffffff, side: THREE.DoubleSide }), 0, y, 0.06, Math.PI / 2, 0, 0, false); fan.name = 'fan'; } else put(a.B, CONE(0.045, 0.52, 4), M(0xdfe6f2), 0, y, 0.28, Math.PI / 2);
    }
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55 * w, 20), flat(0x0a1420, { transparent: true, opacity: 0.4, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  const ice = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 1), new THREE.MeshLambertMaterial({ color: 0xa8ecff, transparent: true, opacity: 0.5, emissive: 0x2a88b8 }));
  ice.scale.set(0.75, 1.05, 0.75); ice.visible = false;
  scene.add(root, shadow, ice);
  root.scale.setScalar(c.id === 'thunder' ? 1.22 : 1.1);
  return { c, root, body, torso, head, arms, legs, tails, mats, shadow, ice, pose: { ...STAND }, turn: 0, runT: 0, flash: 0, shake: 0,
    free() { scene.remove(root, shadow, ice); geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); visor.material.dispose(); face.dispose(); } };
}

// ---------- 动作 ----------
// 角度都是弧度：a 手臂往前抬，o 往外张，e 手肘弯曲，l 大腿往前抬，k 膝盖弯曲
const STAND = { y: -0.05, lean: 0.12, twist: 0.45, tilt: 0, spin: 0, aL: 1, oL: 0.25, eL: 1.3, aR: 0.35, oR: 0.35, eR: 1.7, lL: 0.42, kL: 0.45, lR: -0.38, kR: 0.35, head: 0 };
const P = (o) => ({ ...STAND, ...o });
const POSES = {
  wind: P({ twist: 0.95, aR: -0.7, eR: 1.9, aL: 1.2, lean: 0 }),
  punchR: P({ twist: -0.75, aR: 1.6, oR: 0, eR: 0.05, aL: -0.4, eL: 1.8, lean: 0.35, lL: 0.8, kL: 0.8, lR: -0.75, kR: 0.1 }),
  punchL: P({ twist: 0.95, aL: 1.6, oL: 0, eL: 0.05, aR: -0.5, eR: 1.8, lean: 0.35, lL: 0.8, kL: 0.8, lR: -0.75, kR: 0.1 }),
  kick: P({ twist: -0.6, lR: 1.75, kR: 0.05, lL: -0.15, kL: 0.2, lean: -0.55, aL: 0.6, aR: -0.9, oR: 0.9, y: 0.05 }),
  kick2: P({ twist: 0.8, lL: 1.65, kL: 0.05, lR: -0.15, kR: 0.2, lean: -0.5, aR: 0.6, aL: -0.9, oL: 0.9, y: 0.05, spin: 6.28 }),
  crouch: P({ y: -0.28, lean: 0.55, lL: 1.25, kL: 1.7, lR: 0.3, kR: 1.3, aR: -0.9, eR: 1.2, aL: 0.4 }),
  upper: P({ y: 0.14, lean: -0.25, twist: -0.7, aR: 2.9, oR: 0.05, eR: 0.15, aL: -0.5, lL: 0.9, kL: 1.3, lR: -0.2, kR: 0 }),
  rush: P({ y: -0.16, lean: 0.95, twist: -0.3, aR: 1.9, eR: 0.1, aL: -1.2, oL: 0.3, eL: 0.2, lL: 1.15, kL: 1, lR: -1, kR: 0.5, head: -0.6 }),
  raise: P({ y: 0.05, lean: -0.3, twist: 0, aL: 2.9, aR: 2.9, oL: 0.25, oR: 0.25, eL: 0.35, eR: 0.35 }),
  slam: P({ y: -0.34, lean: 0.95, twist: 0, aL: 1.15, aR: 1.15, oL: 0.1, oR: 0.1, eL: 0.05, eR: 0.05, lL: 1.25, kL: 1.7, lR: 0.2, kR: 1.3, head: -0.5 }),
  cast: P({ lean: 0.25, twist: -0.7, aR: 1.65, oR: 0.05, eR: 0, aL: -0.7, oL: 0.6, lL: 0.7, kL: 0.7, lR: -0.6 }),
  open: P({ lean: -0.22, twist: 0, aL: 1.4, aR: 1.4, oL: 1.3, oR: 1.3, eL: 0.1, eR: 0.1, y: 0.06 }),
  seal: P({ twist: 0, lean: 0.05, aL: 1.25, aR: 1.25, oL: -0.35, oR: -0.35, eL: 1.1, eR: 1.1, lL: 0.2, kL: 0.2, lR: -0.15, kR: 0.15 }),
  slash: P({ twist: -1.1, lean: 0.45, aR: 1.2, oR: 0.9, eR: 0.1, aL: 0.3, oL: 1.1, eL: 0.2, lL: 0.9, kL: 0.9, lR: -0.8, kR: 0.1 }),
  slash2: P({ twist: 1.1, lean: 0.45, aL: 1.2, oL: 0.9, eL: 0.1, aR: 0.3, oR: 1.1, eR: 0.2, lL: 0.9, kL: 0.9, lR: -0.8, kR: 0.1 }),
  hurt: P({ lean: -0.5, twist: 0.2, aL: -0.3, aR: -0.5, oL: 0.9, oR: 0.9, eL: 0.6, eR: 0.6, head: -0.4, lL: 0.5, kL: 0.6 }),
  fly: P({ tilt: -1.15, lean: -0.3, twist: 0, aL: 1.9, aR: 1.7, oL: 0.6, oR: 0.6, eL: 0.3, eR: 0.3, lL: 0.9, kL: 0.5, lR: 0.5, kR: 0.7, head: -0.3 }),
  down: P({ y: -0.57, tilt: -1.5, lean: 0, twist: 0, aL: 0.3, aR: 0.2, oL: 1.1, oR: 1, eL: 0.2, eR: 0.3, lL: 0.1, kL: 0.25, lR: 0, kR: 0.1 }),
  dash: P({ y: -0.2, lean: 0.85, twist: 0, aL: -1.1, aR: -1.1, oL: 0.25, oR: 0.25, eL: 0.1, eR: 0.1, lL: 0.9, kL: 1.2, lR: -0.7, kR: 0.6, head: -0.5 }),
  win: P({ lean: -0.08, twist: 0, aR: 2.95, oR: 0.15, eR: 0.1, aL: 0.15, oL: 0.45, eL: 1.7, lL: 0.05, kL: 0, lR: -0.05, kR: 0 }),
};
const blades = { atk0: [[0, 'wind'], [0.08, 'slash']], atk1: [[0, 'slash'], [0.08, 'slash2']], atk2: [[0, 'slash2'], [0.1, 'slash'], [0.22, 'slash2']], atk3: [[0, 'crouch'], [0.16, 'upper']] };
const MOVES = {
  flame: { atk0: [[0, 'wind'], [0.08, 'punchR']], atk1: [[0, 'punchR'], [0.08, 'punchL']], atk2: [[0, 'wind'], [0.1, 'kick'], [0.21, 'kick2']], atk3: [[0, 'crouch'], [0.15, 'upper']],
    s1: [[0, 'crouch'], [0.14, 'rush'], [0.4, 'upper']], s2: [[0, 'crouch'], [0.2, 'upper']], ult: [[0, 'seal'], [0.28, 'rush'], [0.85, 'crouch'], [1.1, 'cast']] },
  frost: { ...blades, s1: [[0, 'wind'], [0.14, 'cast']], s2: [[0, 'raise'], [0.22, 'slam']], ult: [[0, 'seal'], [0.3, 'open'], [1.15, 'raise'], [1.32, 'slam']] },
  thunder: { ...blades, s1: [[0, 'raise'], [0.3, 'slam']], s2: [[0, 'crouch'], [0.2, 'rush'], [0.58, 'upper']], ult: [[0, 'raise'], [0.4, 'slam'], [0.65, 'raise'], [0.82, 'slam'], [1.05, 'raise'], [1.27, 'slam']] },
  shade: { ...blades, s1: [[0, 'wind'], [0.1, 'cast']], s2: [[0, 'seal'], [0.2, 'slash2'], [0.28, 'slash'], [0.4, 'upper']], ult: [[0, 'seal'], [0.34, 'slash'], [0.46, 'slash2'], [0.58, 'slash'], [0.7, 'slash2'], [0.82, 'slash'], [0.94, 'slash2'], [1.06, 'seal'], [1.36, 'slash']] },
};
function poseOf(h, p, time) {
  if (p.win) return POSES.win;
  switch (p.state) {
    case 'move': {
      let name = 'wind';
      for (const [t, n] of (MOVES[p.c.id] || {})[p.move.kind] || []) if (p.t >= t) name = n;
      return POSES[name];
    }
    case 'stun': return POSES.hurt;
    case 'air': return POSES.fly;
    case 'down': return p.t > 0.34 ? POSES.crouch : POSES.down;
    case 'ko': return POSES.down;
    case 'dash': return POSES.dash;
  }
  if (p.moving > 0.1) {
    const s = Math.sin(h.runT), c = Math.cos(h.runT);
    return P({ y: -0.08 + Math.abs(c) * 0.07, lean: 0.5, twist: s * 0.2, aL: -0.8 - s * 0.25, aR: -0.8 + s * 0.25, oL: 0.3, oR: 0.3, eL: 0.3, eR: 0.3, lL: s * 1.15 + 0.2, kL: 0.35 + Math.max(0, -c) * 1.4, lR: -s * 1.15 + 0.2, kR: 0.35 + Math.max(0, c) * 1.4, head: -0.35 });
  }
  const b = Math.sin(time * 3.2 + p.side);
  return P({ y: -0.06 + b * 0.018, lean: 0.12 + b * 0.02, aL: 1 + b * 0.05, aR: 0.35 - b * 0.05 });
}
function drawHero(h, p, dt, time) {
  const target = poseOf(h, p, time), k = ease(p.state === 'move' ? 34 : p.state === 'free' ? 16 : 24, dt), q = h.pose;
  h.runT += dt * p.moving * 13;
  for (const n in STAND) { if (n === 'spin') { q.spin = target.spin ? q.spin + (target.spin - q.spin) * ease(16, dt) : 0; } else q[n] += (target[n] - q[n]) * k; }
  const want = p.face * 1.18;
  h.turn += (want - h.turn) * ease(18, dt);
  h.shake = Math.max(0, h.shake - dt * 4);
  h.root.position.set(p.x + (h.shake ? rand(-1, 1) * h.shake * 0.12 : 0), p.y, p.z);
  h.root.rotation.y = h.turn + q.spin * p.face;
  h.body.position.y = 0.72 + q.y;
  h.body.rotation.x = q.tilt;
  h.torso.rotation.set(q.lean, q.twist, 0);
  h.head.rotation.set(q.head - q.lean * 0.5, -q.twist * 0.8, 0);
  h.arms[0].A.rotation.set(-q.aL, 0, -q.oL); h.arms[1].A.rotation.set(-q.aR, 0, q.oR);
  h.arms[0].B.rotation.x = -q.eL; h.arms[1].B.rotation.x = -q.eR;
  h.legs[0].A.rotation.x = -q.lL; h.legs[1].A.rotation.x = -q.lR;
  h.legs[0].B.rotation.x = q.kL; h.legs[1].B.rotation.x = q.kR;
  const fast = Math.min(1.3, Math.abs(p.vx) * 0.11);
  for (const t of h.tails) t.g.rotation.x = t.base + fast * (t.i ? 0.12 : 0.9) + Math.sin(time * (5 + fast * 6) - t.i * 0.9) * (0.1 + fast * 0.08);
  h.flash = Math.max(0, h.flash - dt * 7);
  const blink = p.inv > 0 && p.state === 'free' && Math.sin(time * 45) > 0 ? 0.35 : 0;
  for (const m of h.mats) { if (p.freeze) m.emissive.setRGB(0.1, 0.4, 0.6); else m.emissive.setScalar(Math.max(h.flash, blink)); }
  h.ice.visible = p.freeze; h.ice.position.set(p.x, p.y + 1.05, p.z);
  h.shadow.position.set(p.x, 0.02, p.z); h.shadow.scale.setScalar(Math.max(0.35, 1 - p.y * 0.14));
}

// ---------- 特效 ----------
let fx = [];
const TEX = {
  glow: canvasTexture(64, 64, (g) => { const s = g.createRadialGradient(32, 32, 0, 32, 32, 32); s.addColorStop(0, '#fff'); s.addColorStop(0.3, '#fffc'); s.addColorStop(1, '#fff0'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); }),
  star: canvasTexture(128, 128, (g) => { g.translate(64, 64); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 20; i++) { const r = i % 2 ? 13 : i % 4 ? 42 : 63; g.lineTo(Math.cos(i * 0.314) * r, Math.sin(i * 0.314) * r); } g.fill(); }),
  arc: canvasTexture(256, 256, (g) => { g.translate(128, 128); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 122, -1.5, 1.1); g.arc(-26, 4, 104, 0.95, -1.28, true); g.fill(); }),
  puff: canvasTexture(64, 64, (g) => { g.fillStyle = '#fff'; for (const [x, y, r] of [[32, 32, 19], [18, 36, 13], [46, 36, 13], [26, 20, 12], [40, 20, 11]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }),
  ring: canvasTexture(256, 256, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 16; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.globalAlpha = 0.45; g.lineWidth = 34; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.stroke(); }),
  moth: canvasTexture(64, 64, (g) => { g.translate(32, 32); g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 14, -9, 15, 11, s * 0.6, 0, 7); g.fill(); g.beginPath(); g.ellipse(s * 10, 12, 9, 10, -s * 0.5, 0, 7); g.fill(); } g.fillRect(-2, -14, 4, 30); }),
  bolt: canvasTexture(128, 512, (g) => { g.lineJoin = 'round'; for (const [w, a] of [[30, 0.25], [14, 0.6], [6, 1]]) { g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = w; g.beginPath(); [[70, 0], [45, 90], [82, 150], [50, 250], [88, 310], [48, 410], [64, 512]].forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); } }),
};
function addFx(m, life, run) { scene.add(m); fx.push({ m, life, max: life, run }); return m; }
function sprite(tex, color, x, y, z, size, life, o = {}) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX[tex], color, transparent: true, depthWrite: false, fog: false, rotation: o.rot || 0, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending }));
  m.position.set(x, y, z);
  const sx = o.sx || 1, sy = o.sy || 1;
  return addFx(m, life, (e, k, dt) => {
    const s = size * (o.grow ? 0.35 + (1 - k) * o.grow : 1);
    m.scale.set(s * sx, s * sy, 1);
    m.material.opacity = Math.min(1, k * (o.fade || 2)) * (o.alpha || 1);
    if (o.v) { m.position.x += o.v[0] * dt; m.position.y += o.v[1] * dt; m.position.z += (o.v[2] || 0) * dt; if (o.g) o.v[1] -= o.g * dt; }
    if (o.turn) m.material.rotation += o.turn * dt;
  });
}
function ring(color, x, z, size, life = 0.4) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat(color, { map: TEX.ring, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z);
  addFx(m, life, (e, k) => { m.scale.setScalar(size * (0.2 + (1 - k) * 1)); m.material.opacity = k; }).userData.own = true;
}
function solid(geo, mat, x, y, z, life, run) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.own = true; addFx(m, life, run); return m; }
const flame = (x, y, z, n, up = 5) => { for (let i = 0; i < n; i++) sprite('glow', pick([0xff3a10, 0xff7a1a, 0xffc040]), x + rand(-0.5, 0.5), y + rand(-0.4, 0.5), z + rand(-0.3, 0.3), rand(0.6, 1.4), rand(0.25, 0.55), { v: [rand(-1, 1), rand(1, up)], fade: 1.6 }); };
const moths = (x, y, z, n) => { for (let i = 0; i < n; i++) sprite('moth', pick([0xc77dff, 0x8a3dff, 0xf0c0ff]), x + rand(-0.6, 0.6), y + rand(-0.8, 0.8), z + rand(0, 0.5), rand(0.25, 0.6), rand(0.5, 1), { v: [rand(-4, 4), rand(-1, 4)], solid: true }); };
const shards = (x, y, z, n, power) => { for (let i = 0; i < n; i++) { const v = [rand(-1, 1) * power, rand(0.2, 1) * power, rand(-0.5, 0.6) * power], r = rand(3, 12); solid(new THREE.TetrahedronGeometry(rand(0.1, 0.28)), flat(pick([0xbff2ff, 0xffffff, 0x6fd4ff])), x, y, z, rand(0.4, 0.8), (e, k, dt) => { v[1] -= 20 * dt; e.m.position.x += v[0] * dt; e.m.position.y += v[1] * dt; e.m.position.z += v[2] * dt; e.m.rotation.x += r * dt; e.m.scale.setScalar(k); }); } };
function puff(x, y, z, n = 7, color = 0xffffff) { for (let i = 0; i < n; i++) sprite('puff', color, x + rand(-0.5, 0.5), y + rand(-0.5, 0.6), z + 0.2, rand(0.7, 1.3), rand(0.3, 0.6), { solid: true, v: [rand(-1.6, 1.6), rand(0, 1.8)], alpha: 0.9 }); }
function bolt(x, z, size = 1) {
  sprite('bolt', 0xffe97a, x, 4.5 * size, z, 9 * size, 0.28, { sx: 0.28, fade: 3 }); sprite('glow', 0xffd23f, x, 0.6, z, 4.5 * size, 0.3); ring(0xffe97a, x, z, 5 * size);
}
function slash(p, h, color, size, rot) { // 贴着身前的弧形刀光
  const m = sprite('arc', color, p.x + p.face * 0.85, 1.05 + p.y, p.z + 0.5, size, 0.17, { rot: p.face > 0 ? rot : -rot, fade: 2.4, turn: -p.face * 5 });
  if (p.face < 0) m.material.rotation += Math.PI;
}
const spikeGeo = CONE(0.42, 2.3, 5);
const wolfMat = () => new THREE.MeshLambertMaterial({ color: 0xff5a12, emissive: 0xb32a00, transparent: true, opacity: 0.9, flatShading: true });
function wolf(p) { // 火焰狼头
  const g = new THREE.Group(), mat = wolfMat(), hot = flat(0xffe28a);
  const add = (geo, m, x, y, z, rz = 0, rx = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, 0, rz); g.add(q); return q; };
  add(SPH(1, 10, 8), mat, 0, 0.3, 0); const jaw = new THREE.Group(); g.add(jaw);
  add(CYL(0.28, 0.75, 1.5, 6), mat, 1.15, 0.35, 0, -Math.PI / 2 - 0.1);
  const low = add(CYL(0.2, 0.55, 1.3, 6), mat, 0.95, -0.55, 0, -Math.PI / 2 - 0.5);
  for (const s of [-1, 1]) { add(CONE(0.34, 1.1, 4), mat, -0.35, 1.35, s * 0.5, 0.35); add(SPH(0.13, 6, 5), hot, 0.72, 0.62, s * 0.52); }
  add(SPH(0.2, 7, 5), flat(0x3a0d08), 1.95, 0.42, 0);
  for (let i = 0; i < 4; i++) add(CONE(0.1, 0.4, 4), flat(0xfff3d0), 0.75 + i * 0.3, -0.12, 0.42, Math.PI);
  for (let i = 0; i < 5; i++) add(CONE(0.4, 1.6, 5), mat, -1 - (i % 2) * 0.3, 0.9 - i * 0.4, (i % 3 - 1) * 0.4, 1.6 + (2 - i) * 0.25);
  g.position.set(p.x + p.face, 1.5, p.z + 0.4); g.userData.own = true;
  addFx(g, 0.75, (e, k, dt) => { g.position.x += p.face * 7 * dt; const s = 1.1 + (1 - k) * 1.4; g.scale.set(s * p.face, s, s); mat.opacity = Math.min(0.9, k * 2.5); low.rotation.z = -Math.PI / 2 - 0.5 + Math.sin((1 - k) * 9) * 0.35; });
}
function runFx(dt) {
  fx = fx.filter((e) => {
    e.life -= dt;
    if (e.life <= 0) {
      scene.remove(e.m);
      e.m.traverse((q) => { if (q.geometry && !q.isSprite && q.geometry !== spikeGeo) q.geometry.dispose(); if (q.material) q.material.dispose(); });
      return false;
    }
    e.run(e, e.life / e.max, dt);
    return true;
  });
}
// 飞行道具
const shotMesh = new Map();
function drawShots(dt) {
  const live = new Set();
  for (const s of fight ? fight.shots : []) {
    live.add(s.id);
    let m = shotMesh.get(s.id);
    if (!m) {
      m = new THREE.Group();
      if (s.kind === 'fan') { const f = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14, 0, Math.PI), flat(0x9fe9ff, { side: THREE.DoubleSide })); const b = new THREE.Mesh(new THREE.CircleGeometry(0.5, 14, Math.PI, Math.PI), flat(0xffffff, { side: THREE.DoubleSide })); m.add(f, b); m.rotation.x = -1.1; } else { const d = new THREE.Mesh(CONE(0.13, 0.85, 4), flat(0xe6c8ff)); d.rotation.z = -Math.sign(s.vx) * Math.PI / 2; m.add(d); }
      scene.add(m); shotMesh.set(s.id, m);
    }
    m.position.set(s.x, s.y, s.z);
    if (s.kind === 'fan') { m.children.forEach((q) => { q.rotation.z += dt * 24; }); if (Math.random() < 0.6) sprite('glow', 0x8fe6ff, s.x, s.y, s.z, 0.7, 0.3); } else if (Math.random() < 0.5) sprite('moth', 0xc77dff, s.x, s.y, s.z, 0.35, 0.3, { solid: true });
  }
  for (const [id, m] of shotMesh) if (!live.has(id)) { scene.remove(m); m.traverse((q) => { if (q.geometry) { q.geometry.dispose(); q.material.dispose(); } }); shotMesh.delete(id); }
}

// ---------- 声音 ----------
let audio = null, out = null, noiseBuf = null, sound = store.get('sound') !== 'off', nextBeat = 0, beat = 0;
function startAudio() {
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      out = audio.createGain();
      const c = audio.createDynamicsCompressor();
      out.connect(c); c.connect(audio.destination);
      noiseBuf = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    audio.resume(); out.gain.value = sound ? 0.7 : 0; nextBeat = audio.currentTime + 0.05;
  } catch (e) { audio = null; }
}
function gainFor(vol, len, t) { const g = audio.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); g.connect(out); return g; }
function tone(vol, len, a, b = a, type = 'sine', when = 0) {
  if (!audio) return;
  const t = when || audio.currentTime, o = audio.createOscillator();
  o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len);
  o.connect(gainFor(vol, len, t)); o.start(t); o.stop(t + len);
}
function noise(vol, len, freq, type = 'lowpass', when = 0) {
  if (!audio) return;
  const t = when || audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  s.connect(f); f.connect(gainFor(vol, len, t)); s.start(t, Math.random() * 0.3, len);
}
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17], TUNE = [0, , 3, 4, , 3, 2, , 4, , 5, 7, 5, , 4, 3, 2, , 3, , 0, , 2, 3, 4, 3, 2, , 1, , 0, ,];
function music() { // 太鼓和拨弦
  if (!audio) return;
  const len = 60 / 138 / 4;
  if (nextBeat < audio.currentTime - 0.3) nextBeat = audio.currentTime;
  while (nextBeat < audio.currentTime + 0.12) {
    const i = beat % 16, t = Math.max(nextBeat, audio.currentTime), root = [45, 45, 41, 43][Math.floor(beat / 32) % 4], hz = (n) => 440 * 2 ** ((n - 69) / 12);
    if ([0, 3, 6, 10, 12].includes(i)) { tone(i ? 0.28 : 0.42, 0.24, 120, 48, 'sine', t); noise(0.07, 0.05, 500, 'lowpass', t); }
    if (i % 8 === 4) noise(0.1, 0.09, 2200, 'bandpass', t);
    if (i % 2 === 0) noise(0.02, 0.03, 7000, 'highpass', t);
    if (i % 4 === 0) tone(0.1, 0.2, hz(root), hz(root), 'sawtooth', t);
    const n = TUNE[beat % 32];
    if (n !== undefined) tone(0.075, 0.32, hz(69 + SCALE[n]), hz(69 + SCALE[n]) * 0.995, 'triangle', t);
    nextBeat += len; beat++;
  }
}

// ---------- 比赛 ----------
let state = 'menu', mode = store.get('mode') || 'cpu', level = Number(store.get('level') || 1), picks = [0, 1];
let fight = null, heroes = [], brains = [null, null], time = 0, acc = 0, speed = 1, slowFor = 0, shake = 0, zoom = 0, zoomOn = 0, dark = 0, darkTo = 0, sayFor = 0, comboFor = [0, 0], camX = 0, camD = 14, shownHp = [1, 1];
const STEP = 1 / 60;
const held = [{}, {}], tapped = [{}, {}], stick = { x: 0, z: 0 };
// 键位和模拟器玩《火影忍者》手游的默认方案一致：K 普攻，J 一技能，I 二技能，L 奥义，空格替身
const WASD = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' }, ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const KJIL = { KeyK: 'a', KeyJ: 's1', KeyI: 's2', KeyL: 'ult' };
const LAYOUTS = { // 每个玩家的按键，以及屏幕上显示的名字（顺序：攻击、技能一、技能二、替身、奥义）
  cpu: [{ ...WASD, ...ARROWS, ...KJIL, Space: 'dodge' }, {}],
  pad: [{ ...WASD, ...KJIL, Space: 'dodge' }, { ...ARROWS, Numpad5: 'a', Numpad4: 's1', Numpad8: 's2', Numpad6: 'ult', Numpad0: 'dodge' }],
  nopad: [{ ...WASD, KeyG: 'a', KeyF: 's1', KeyT: 's2', KeyH: 'ult', Space: 'dodge' }, { ...ARROWS, ...KJIL, KeyN: 'dodge' }],
};
const LABEL = { cpu: [['K', 'J', 'I', '空格', 'L']], pad: [['K', 'J', 'I', '空格', 'L'], ['小5', '小4', '小8', '小0', '小6']], nopad: [['G', 'F', 'T', '空格', 'H'], ['K', 'J', 'I', 'N', 'L']] };
let numpad = store.get('numpad') !== 'no';
const layout = () => (mode === 'cpu' ? 'cpu' : numpad ? 'pad' : 'nopad');
const keyOf = (code) => { const i = LAYOUTS[layout()].findIndex((m) => m[code]); return i < 0 ? null : [i, LAYOUTS[layout()][i][code]]; };
function setState(s) { state = s; document.body.className = s + (touch ? ' touch' : ''); if (s === 'fight' && document.activeElement) document.activeElement.blur(); }
function setHero(i, index) { if (heroes[i]) heroes[i].free(); heroes[i] = buildHero(CHARS[index]); heroes[i].turn = i ? -1.18 : 1.18; }
function clearInput() { for (const l of [held, tapped]) for (const o of l) for (const k in o) delete o[k]; stick.x = stick.z = 0; }
function begin() {
  startAudio();
  fight = createFight(picks[0], picks[1]);
  brains = [null, mode === 'cpu' ? createBrain(level) : null];
  fx.forEach((e) => { e.life = 0; });
  $('cut').className = '';
  acc = 0; speed = 1; slowFor = shake = zoomOn = darkTo = 0; beat = 0; shownHp = [1, 1];
  clearInput(); buildHud(); setState('fight'); say('第一回合');
}
function toMenu(text) { fight = null; zoomOn = darkTo = 0; speed = 1; $('res').textContent = text || '选好忍者，开打'; setState('menu'); menuText(); }
function pause() { if (state === 'fight') { clearInput(); setState('pause'); } }
function say(text, secs = 1.3) { const e = $('say'); e.textContent = text; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); sayFor = secs; }

let noPad = !navigator.getGamepads;
function readPad(i) { // 手柄
  if (noPad) return null;
  let pads = [];
  try { pads = [...navigator.getGamepads()].filter(Boolean); } catch (e) { noPad = true; return null; } // 有些内嵌窗口禁止读取手柄
  const g = pads[mode === 'cpu' ? 0 : i];
  if (!g || (mode === 'cpu' && i)) return null;
  const b = (n) => g.buttons[n] && g.buttons[n].pressed, last = readPad['l' + i] || {}, now = { a: b(0), s1: b(2), s2: b(3), ult: b(1), dodge: b(4) }, r = {};
  for (const k in now) r[k] = now[k] && !last[k];
  readPad['l' + i] = now;
  const dead = (v) => (Math.abs(v) > 0.25 ? v : 0);
  r.x = dead(g.axes[0] || 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0); r.z = dead(g.axes[1] || 0) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
  return r;
}
function inputFor(i) {
  if (brains[i]) return think(brains[i], fight, i, STEP);
  const r = { x: 0, z: 0 };
  {
    const h = held[i], t = tapped[i];
    r.x += (h.right ? 1 : 0) - (h.left ? 1 : 0); r.z += (h.down ? 1 : 0) - (h.up ? 1 : 0);
    for (const k of ['a', 's1', 's2', 'ult', 'dodge']) { if (t[k]) r[k] = true; delete t[k]; }
    if (h.a) r.a = true; // 按住攻击键会自动连打
  }
  if (!i) { r.x += stick.x; r.z += stick.z; }
  const g = readPad(i);
  if (g) { r.x += g.x; r.z += g.z; for (const k of ['a', 's1', 's2', 'ult', 'dodge']) if (g[k]) r[k] = true; }
  r.x = Math.max(-1, Math.min(1, r.x)); r.z = Math.max(-1, Math.min(1, r.z));
  return r;
}

function react(e) {
  const p = e.who !== undefined ? fight.f[e.who] : null, h = p && heroes[e.who], id = p && p.c.id, col = p && p.c.color;
  switch (e.type) {
    case 'fight': say('开战！', 0.8); tone(0.3, 0.5, 220, 440, 'sawtooth'); noise(0.3, 0.3, 1500); break;
    case 'round': say(fight.round >= 3 ? '决胜回合' : '第二回合'); shownHp = [1, 1]; speed = 1; slowFor = 0; break;
    case 'move': if (e.move.startsWith('atk')) noise(0.07, 0.1, 1600, 'bandpass'); else { noise(0.16, 0.25, 1000, 'bandpass'); tone(0.1, 0.25, 200, 500, 'sawtooth'); } break;
    case 'dash': puff(p.x, 0.3, p.z, 4, 0xcfdde3); noise(0.14, 0.18, 2200, 'bandpass'); break;
    case 'shot': noise(0.16, 0.2, 3200, 'bandpass'); break;
    case 'warp': (id === 'shade' ? moths(e.x, 1.1, e.z, 14) : puff(e.x, 1, e.z)); moths(p.x, 1.1, p.z, 8); noise(0.15, 0.2, 2600, 'bandpass'); break;
    case 'sub': { // 木桩替身
      puff(e.x, 1, e.z, 11);
      let v = 4;
      const log = solid(CYL(0.26, 0.26, 1.35, 9), new THREE.MeshLambertMaterial({ color: 0x9a6a3f }), e.x, 1 + e.y, e.z, 0.95, (q, k, dt) => { v -= 20 * dt; log.position.y = Math.max(0.28, log.position.y + v * dt); log.rotation.z += dt * 6 * (log.position.y > 0.3 ? 1 : 0); });
      puff(p.x, 1, p.z, 5); tone(0.2, 0.09, 900, 300, 'square'); noise(0.3, 0.25, 900);
      say('替身！', 0.6);
      break;
    }
    case 'ult': {
      const c = $('cut'); c.className = e.who ? 'r' : ''; c.firstElementChild.textContent = e.name;
      c.style.background = `linear-gradient(90deg,${e.who ? '#0b0614e0,' + col : col + ',#0b0614e0'})`;
      void c.offsetWidth; c.classList.add('go');
      zoomOn = 0.85; zoom = e.who; darkTo = 0.72; setTimeout(() => { darkTo = 0; }, 2500);
      noise(0.4, 0.8, 900); tone(0.3, 0.8, 70, 420, 'sawtooth'); tone(0.2, 0.9, 440, 880, 'triangle');
      for (let i = 0; i < 3; i++) ring(col, p.x, p.z, 4 + i * 2, 0.9);
      break;
    }
    case 'swing': swing(p, h, id, e); break;
    case 'hit': {
      const o = fight.f[e.to], oh = heroes[e.to];
      oh.flash = 0.9; oh.shake = 1;
      const big = e.big ? 1 : 0.55, x = e.x - p.face * 0.2;
      sprite('star', e.armor ? 0xffe28a : 0xffffff, x, e.y, e.z + 0.7, 2.6 * big + 0.6, 0.16, { rot: rand(0, 3), grow: 0.9 });
      sprite('glow', col, x, e.y, e.z + 0.6, 4 * big, 0.25);
      for (let i = 0; i < (e.big ? 9 : 4); i++) sprite('glow', col, x, e.y, e.z + 0.5, rand(0.15, 0.4), rand(0.2, 0.45), { v: [p.face * rand(0, 9) + rand(-3, 3), rand(-2, 7)], g: 18 });
      if (id === 'frost') shards(x, e.y, e.z, e.big ? 7 : 2, 5);
      if (!calm) shake = Math.max(shake, e.big ? 0.32 : 0.1);
      noise(e.big ? 0.5 : 0.28, e.big ? 0.22 : 0.1, e.big ? 900 : 1700); tone(e.big ? 0.4 : 0.2, e.big ? 0.22 : 0.1, e.big ? 150 : 210, 50, 'square');
      if (e.combo > 1) { const c = $('c' + e.who); c.innerHTML = `<b>${e.combo}</b> 连击<br>伤害 ${o.taken}`; c.style.opacity = 1; comboFor[e.who] = 1.1; }
      break;
    }
    case 'escape': ring(0xffffff, p.x, p.z, 4); tone(0.15, 0.2, 500, 900); break;
    case 'fall': puff(e.x, 0.2, e.z, 5, 0xb9c8cf); noise(0.3, 0.16, 350); if (!calm) shake = Math.max(shake, 0.15); break;
    case 'end':
      say(e.ko ? '胜负已分' : '时间到', 2.2); darkTo = 0;
      if (e.ko) { speed = 0.22; slowFor = 1.3; zoomOn = 0; shake = calm ? 0 : 0.5; tone(0.4, 1.4, 300, 50, 'sawtooth'); noise(0.5, 0.8, 700); }
      if (e.winner < 2) fight.f[e.winner].win = e.ko ? 2 : 1;
      break;
    case 'over': {
      const names = mode === 'cpu' ? ['你赢了！', '电脑赢了'] : ['玩家一获胜！', '玩家二获胜！'];
      const w = e.winner < 2 ? fight.f[e.winner].c.name : '';
      toMenu(e.winner === 2 ? '平局！再来一场？' : `${names[e.winner]}　${w} ${fight.f[0].wins} : ${fight.f[1].wins}`);
      break;
    }
  }
}
function swing(p, h, id, e) { // 每次出手的招式特效
  const col = p.c.color, m = e.move, f = p.face, last = m.startsWith('atk') ? 0 : p.c[m].hits.length - 1;
  if (m.startsWith('atk')) {
    const n = Number(m[3]);
    slash(p, h, col, n === 3 ? 4 : 2.9, [0.1, -0.5, e.i ? 0.7 : -0.2, 0.9][n]);
    if (id === 'flame') flame(p.x + f * 1.1, 1.1, p.z, 2, 2);
    return;
  }
  if (id === 'flame') {
    if (m === 's1') { flame(p.x + f, 1, p.z, 7); slash(p, h, 0xff7a1a, 3.6, rand(-0.6, 0.6)); }
    if (m === 's2') { for (let i = 0; i < 16; i++) sprite('glow', pick([0xff3a10, 0xff8a1a, 0xffd050]), p.x + f * 0.9 + rand(-0.6, 0.6), rand(0, 1.5), p.z + rand(-0.3, 0.3), rand(1, 2), rand(0.35, 0.7), { v: [0, rand(4, 11)] }); ring(0xff7a1a, p.x + f, p.z, 5); }
    if (m === 'ult') { if (e.i < last) { flame(p.x + f, 1, p.z, 9, 6); slash(p, h, 0xff9a2a, 4.4, rand(-1, 1)); } else { wolf(p); flame(p.x + f * 0.5, 1.2, p.z - 0.5, 18, 9); ring(0xff5a2a, p.x + f * 2, p.z, 12, 0.6); shake = calm ? 0 : 0.5; noise(0.6, 0.8, 1100); tone(0.35, 0.7, 260, 60, 'sawtooth'); } }
  } else if (id === 'frost') {
    if (m === 's2') {
      const at = p.x + f * (1.1 + e.i * 1.7);
      for (let i = 0; i < 3; i++) { const q = solid(spikeGeo, new THREE.MeshLambertMaterial({ color: pick([0xbff2ff, 0x7fdcff]), emissive: 0x1f6f9a, transparent: true, opacity: 0.92 }), at + (i - 1) * 0.42, -1.2, p.z + rand(-0.4, 0.4), 0.75, (z, k) => { q.position.y = -1.2 + Math.min(1, (1 - k) * 7) * (1.9 + (i === 1 ? 0.5 : 0)); q.material.opacity = Math.min(0.92, k * 3); }); q.rotation.z = (1 - i) * 0.25; }
      noise(0.16, 0.2, 4200, 'highpass');
    }
    if (m === 'ult') { if (!e.i) { ring(0x9ff0ff, p.x, p.z, 17, 0.9); ring(0xffffff, p.x, p.z, 11, 0.7); for (let i = 0; i < 26; i++) sprite('glow', 0xbff2ff, p.x + rand(-7, 7), rand(0, 4), p.z + rand(-2.5, 2.5), rand(0.3, 0.9), rand(0.6, 1.2), { v: [0, rand(0.5, 2)] }); noise(0.3, 0.9, 5200, 'highpass'); } else { const o = fight.f[1 - p.side]; shards(o.x, 1.2 + o.y, o.z, 42, 12); ring(0xdffaff, o.x, o.z, 14, 0.6); sprite('glow', 0xffffff, o.x, 1.4, o.z + 0.5, 12, 0.35); shake = calm ? 0 : 0.5; noise(0.6, 0.6, 3000, 'bandpass'); } }
  } else if (id === 'thunder') {
    if (m === 's1') { ring(0xffd23f, p.x, p.z, 9, 0.5); ring(0xffffff, p.x, p.z, 6, 0.35); for (let i = 0; i < 5; i++) bolt(p.x + Math.cos(i * 1.3) * 2.6, p.z + Math.sin(i * 1.3) * 1.5, 0.35); tone(0.5, 0.4, 110, 38); shake = calm ? 0 : 0.35; }
    if (m === 's2') { slash(p, h, 0xffe066, 3.8, 0); for (let i = 0; i < 3; i++) bolt(p.x - f * i * 0.8, p.z + rand(-0.5, 0.5), 0.28); }
    if (m === 'ult') { const o = fight.f[1 - p.side]; bolt(o.x, o.z, e.i === last ? 1.5 : 1); for (let i = 0; i < (e.i === last ? 7 : 3); i++) bolt(p.x + rand(-8, 8), rand(-3, 2), rand(0.6, 1)); sprite('glow', 0xfff3b0, o.x, 2, o.z + 0.5, 16, 0.25); shake = calm ? 0 : 0.5; noise(0.7, 0.7, 1400); tone(0.5, 0.6, 90, 32); }
  } else {
    if (m === 's2') { slash(p, h, 0xd9a0ff, 4, e.i ? 0.9 : -0.7); moths(p.x + f, 1.2, p.z, 5); }
    if (m === 'ult') { const o = fight.f[1 - p.side]; if (e.i < last) { for (let i = 0; i < 2; i++) sprite('arc', pick([0xc77dff, 0xffffff, 0x8a3dff]), o.x + rand(-0.7, 0.7), 1.2 + o.y + rand(-0.4, 0.5), o.z + 0.7, rand(3.2, 5), 0.2, { rot: rand(0, 6.3), turn: rand(-9, 9) }); moths(o.x, 1.2, o.z, 5); } else { sprite('glow', 0xc77dff, o.x, 1.3, o.z + 0.5, 11, 0.4); for (const r of [0.75, -0.75]) sprite('glow', 0xffffff, o.x, 1.3, o.z + 0.8, 13, 0.28, { sy: 0.035, rot: r }); moths(o.x, 1.3, o.z, 34); shake = calm ? 0 : 0.5; noise(0.5, 0.5, 3400, 'bandpass'); } }
  }
}

// ---------- 界面 ----------
const SK = ['a', 's1', 's2', 'dodge', 'ult'];
function buildHud() {
  fight.f.forEach((p, i) => {
    document.querySelectorAll('.side')[i].innerHTML = `<div class="nm"><span>${p.c.name}</span>${mode === 'cpu' ? `<small>${i ? '电脑' : '你'}</small>` : `<small>玩家${i ? '二' : '一'}</small>`}<span class="win"></span><span class="win"></span></div><div class="hp"><i></i><i></i></div><div class="en"><b><i></i></b><b><i></i></b><b><i></i></b></div>`;
    const l = LABEL[layout()][i];
    $('p' + i).innerHTML = l ? SK.map((k, n) => `<div class="sk" data-k="${k}"><kbd>${l[n]}</kbd><span>${k === 'a' ? '攻击' : k === 'dodge' ? '' : k === 'ult' ? '奥义' : p.c[k].name}</span><i></i></div>`).join('') : '';
    $('c' + i).style.opacity = 0;
  });
  for (const k of ['s1', 's2']) $('t' + k).innerHTML = `${fight.f[0].c[k].name}<i></i>`;
  $('tdodge').innerHTML = '<span></span><i></i>'; $('tult').innerHTML = '奥义<i></i>';
}
const setText = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
function hud(dt) {
  setText($('clock'), String(Math.ceil(fight.time)));
  sayFor -= dt; if (sayFor <= 0) setText($('say'), '');
  const sides = document.querySelectorAll('.side');
  fight.f.forEach((p, i) => {
    const s = sides[i], r = p.hp / p.maxHp, bar = s.querySelector('.hp');
    if (p.state === 'free' || p.state === 'down' || p.state === 'ko') shownHp[i] += (r - shownHp[i]) * ease(5, dt);
    shownHp[i] = Math.max(shownHp[i], r);
    bar.children[0].style.transform = `scaleX(${shownHp[i]})`; bar.children[1].style.transform = `scaleX(${r})`;
    bar.classList.toggle('low', r < 0.25);
    s.querySelectorAll('.win').forEach((w, n) => w.classList.toggle('on', p.wins > n));
    const full = p.energy >= MAX_ENERGY, en = s.querySelector('.en');
    en.classList.toggle('full', full);
    [...en.children].forEach((b, n) => { b.firstElementChild.style.width = `${Math.max(0, Math.min(1, p.energy / 100 - n)) * 100}%`; });
    comboFor[i] -= dt; if (comboFor[i] <= 0) $('c' + i).style.opacity = 0;
    const wait = { a: 0, s1: p.cd1 / p.c.s1.cd, s2: p.cd2 / p.c.s2.cd, dodge: p.subs ? 0 : 1 - p.subFor / SUB_TIME, ult: 1 - p.energy / MAX_ENERGY };
    const els = [...$('p' + i).children].concat(i ? [] : [...document.querySelectorAll('.tb')]);
    for (const e of els) {
      const k = e.dataset.k, cover = e.querySelector('i');
      if (cover) cover.style.transform = `scaleY(${wait[k]})`;
      if (k === 'dodge') setText(e.querySelector('span'), `替身 ${p.subs}`);
      if (k === 'ult') e.classList.toggle('hot', full);
    }
  });
}
function menuText() {
  for (const i of [0, 1]) {
    $('k' + i).innerHTML = `<p>${i ? (mode === 'cpu' ? '电脑' : '玩家二') : (mode === 'cpu' ? '你' : '玩家一')}</p>` + CHARS.map((c, n) => `<button style="--c:${c.color}" data-n="${n}" class="${picks[i] === n ? 'on' : ''}"><b>${c.name}</b>${c.title}<br><span>${c.text}</span></button>`).join('');
  }
  $('mcpu').classList.toggle('on', mode === 'cpu'); $('mduo').classList.toggle('on', mode === 'duo');
  $('mduo').style.display = touch ? 'none' : '';
  $('lvl').style.display = mode === 'cpu' ? '' : 'none';
  $('lvl').textContent = `难度：${['简单', '普通', '困难'][level]}`;
  $('np').style.display = mode === 'duo' ? '' : 'none';
  $('np').textContent = `小键盘：${numpad ? '有' : '没有'}`;
  $('snd').textContent = `声音：${sound ? '开' : '关'}`;
  $('help').innerHTML = touch ? '左边摇杆移动，右边按钮出招。横着拿手机更好打。挨打时按替身可以逃走。'
    : mode === 'cpu' ? '移动 WASD　攻击 K　技能 J I　奥义 L　替身/闪避 空格　暂停 Esc<br>挨打时按空格，会用替身逃到对手背后'
      : numpad ? '玩家一：WASD 移动，K 攻击，J I 技能，L 奥义，空格 替身/闪避<br>玩家二：方向键移动，小键盘 5 攻击，4 8 技能，6 奥义，0 替身/闪避'
        : '玩家一：WASD 移动，G 攻击，F T 技能，H 奥义，空格 替身/闪避<br>玩家二：方向键移动，K 攻击，J I 技能，L 奥义，N 替身/闪避';
}

function moveCamera(dt) {
  let x = 0, y = 1.55, d = 11.5, look = 1.25;
  const narrow = Math.max(1, 1.5 / camera.aspect);
  if (state === 'menu') { x = 0; d = 8.6 * Math.max(1, 1.25 / camera.aspect); y = 1.7; look = 1.05; } else {
    const [a, b] = fight.f;
    x = (a.x + b.x) / 2 * 0.92; d = (8.6 + Math.abs(a.x - b.x) * 0.62) * narrow; y = 2.3 + d * 0.085; look = 1.35;
    if (zoomOn > 0) { zoomOn -= dt; x = fight.f[zoom].x + fight.f[zoom].face * 0.4; d = 4.6 * Math.min(1.5, narrow); y = 1.35; look = 1.25; }
  }
  const k = ease(zoomOn > 0 ? 14 : 6, dt);
  camX += (x - camX) * k; camD += (d - camD) * k;
  camera.userData.y = (camera.userData.y || y) + (y - (camera.userData.y || y)) * k;
  camera.userData.l = (camera.userData.l || look) + (look - (camera.userData.l || look)) * k;
  shake = Math.max(0, shake - dt * 1.4);
  camera.position.set(camX + rand(-1, 1) * shake * 0.5, camera.userData.y + rand(-1, 1) * shake * 0.5, camD);
  camera.lookAt(camX, camera.userData.l, -0.5);
}

const show = [0, 1].map((side) => ({ side, c: null, x: side ? 1.35 : -1.35, y: 0, z: 0, vx: 0, face: side ? -1 : 1, state: 'free', moving: 0, inv: 0, freeze: false, t: 0 }));
function tick(real) {
  time += real;
  if (state === 'fight') {
    slowFor -= real; if (slowFor <= 0 && speed < 1) speed = 1;
    acc = Math.min(acc + real * speed, 0.15);
    while (acc >= STEP && state === 'fight') {
      acc -= STEP;
      for (const e of stepFight(fight, [inputFor(0), inputFor(1)], STEP)) { react(e); if (!fight) break; }
    }
    if (state === 'fight') { hud(real); music(); }
  }
  const dt = state === 'pause' ? 0 : real * speed;
  const stopped = fight && fight.stop > 0; // 打击停顿时人物定住
  heroes.forEach((h, i) => {
    const p = fight ? fight.f[i] : show[i];
    if (!p.c) p.c = h.c;
    drawHero(h, { ...p, c: h.c, win: p.win && fight && fight.phase === 'end' && fight.phaseFor < 2.4 && p.state === 'free' }, stopped && zoomOn <= 0 ? dt * 0.12 : dt, time);
    if (!p.freeze && p.state === 'move' && p.move.dash && p.t > p.move.dash[0] && p.t < p.move.dash[1] && Math.random() < 0.7 && dt) { if (h.c.id === 'flame') flame(p.x, 0.9, p.z, 2, 3); else sprite('glow', h.c.color, p.x, 0.9, p.z, 1.6, 0.25); }
  });
  dark += (darkTo - dark) * ease(9, real);
  veil.material.opacity = dark; veil.visible = veilFloor.visible = dark > 0.01;
  drawShots(dt); runFx(dt); drawPetals(dt, time);
  lanterns.forEach((l, i) => l.scale.setScalar(4.5 + Math.sin(time * 5 + i * 2) * 0.25));
  moveCamera(real);
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last || 0;
  last = now;
  watchSpeed(ms);
  tick(Math.min(0.1, ms / 1000));
  renderer.render(scene, camera);
}

// ---------- 操作 ----------
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat) toggleSound();
  if (e.code === 'Escape' && !e.repeat) { if (state === 'fight') pause(); else if (state === 'pause') resume(); return; }
  if (state === 'menu' && e.code === 'Enter' && e.target.tagName !== 'BUTTON') { begin(); return; }
  const k = keyOf(e.code);
  if (state !== 'fight' || !k) return;
  e.preventDefault();
  if (!e.repeat) { held[k[0]][k[1]] = true; tapped[k[0]][k[1]] = true; }
});
addEventListener('keyup', (e) => { const k = keyOf(e.code); if (k) delete held[k[0]][k[1]]; });
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
function resume() { startAudio(); setState('fight'); }
function toggleSound() { sound = !sound; store.set('sound', sound ? 'on' : 'off'); if (out) out.gain.value = sound ? 0.7 : 0; menuText(); }
{ // 触屏摇杆
  const area = $('stick'), knob = $('knob'), base = $('base');
  let id = null, ox = 0, oy = 0;
  const place = (x, y) => { knob.style.left = `${x - 27}px`; knob.style.bottom = 'auto'; knob.style.top = `${y - 27}px`; };
  area.addEventListener('pointerdown', (e) => { id = e.pointerId; try { area.setPointerCapture(id); } catch (x) { /* 忽略 */ } const r = area.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top; base.style.left = `${ox - 60}px`; base.style.bottom = 'auto'; base.style.top = `${oy - 60}px`; place(ox, oy); });
  area.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const r = area.getBoundingClientRect(); let dx = e.clientX - r.left - ox, dy = e.clientY - r.top - oy; const l = Math.hypot(dx, dy); if (l > 48) { dx *= 48 / l; dy *= 48 / l; } place(ox + dx, oy + dy); stick.x = l > 10 ? dx / 48 : 0; stick.z = l > 10 ? dy / 48 : 0; });
  for (const n of ['pointerup', 'pointercancel']) area.addEventListener(n, (e) => { if (e.pointerId !== id) return; id = null; stick.x = stick.z = 0; place(ox, oy); });
  for (const b of document.querySelectorAll('.tb')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); tapped[0][b.dataset.k] = true; if (b.dataset.k === 'a') held[0].a = true; });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (b.dataset.k === 'a') delete held[0].a; });
  }
}
for (const i of [0, 1]) $('k' + i).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; picks[i] = Number(b.dataset.n); setHero(i, picks[i]); store.set('p' + i, picks[i]); menuText(); });
$('mcpu').addEventListener('click', () => { mode = 'cpu'; store.set('mode', mode); menuText(); });
$('mduo').addEventListener('click', () => { mode = 'duo'; store.set('mode', mode); menuText(); });
$('lvl').addEventListener('click', () => { level = (level + 1) % 3; store.set('level', level); menuText(); });
$('np').addEventListener('click', () => { numpad = !numpad; store.set('numpad', numpad ? 'yes' : 'no'); menuText(); });
$('snd').addEventListener('click', toggleSound);
$('go').addEventListener('click', begin);
$('cont').addEventListener('click', resume);
$('quit').addEventListener('click', () => toMenu());
addEventListener('error', (e) => { fight = null; setState('menu'); $('res').textContent = `游戏出错了，请把这行字发给 Claude：${e.message}（第 ${e.lineno} 行）`; });

// 供自动测试使用
window.moon = { get fight() { return fight; }, get state() { return state; }, get tier() { return tier; }, get fx() { return fx.length; }, get info() { return renderer.info; }, auto(a, b) { brains = [createBrain(a), createBrain(b)]; }, pick(a, b) { picks = [a, b]; setHero(0, a); setHero(1, b); menuText(); }, tick };

picks = [0, 1].map((i) => { const v = Number(store.get('p' + i) ?? i); return CHARS[v] ? v : i; });
if (touch || mode !== 'duo') mode = 'cpu';
if (!(level >= 0 && level <= 2)) level = 1;
setHero(0, picks[0]); setHero(1, picks[1]);
menuText(); setState('menu');
requestAnimationFrame(frame);
}
