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
const STAGES = [ // 每场比赛随机一个场景
  { name: '月夜神社', sky: ['#0a1c3a', '#1d5570', '#4d9a9c', '#e9a9a0'], fog: 0x3d7f8a, light: 0xd8ecff, sun: 0xfff0dc, floor: 0xffffff, land: 0x2b5a55, tree: [0xf7a8c0, 0xffc4d4, 0xe988a8], petal: 0xffc4d4, hill: [0x2c6a7c, 0x1f5063, 0x163c4e] },
  { name: '红叶黄昏', sky: ['#5b2a4e', '#c4553f', '#f59a4c', '#ffd98a'], fog: 0xd9814a, light: 0xffe2c4, sun: 0xffc98a, floor: 0xffdfc0, land: 0x7a4a2a, tree: [0xe8502a, 0xf58a2c, 0xc9341f], petal: 0xff8a3c, hill: [0xa5483c, 0x7c3340, 0x54253a] },
  { name: '雪夜孤城', sky: ['#0b1230', '#26366e', '#6d86b8', '#cfe0f2'], fog: 0x8ea6c8, light: 0xe6f0ff, sun: 0xdfeaff, floor: 0xe9f2ff, land: 0xdfe9f5, tree: [0xffffff, 0xe6f0fa, 0xcfdff0], petal: 0xffffff, hill: [0x7f97bf, 0x5a72a0, 0x3e5485] },
];
const skyOf = (c) => canvasTexture(4, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h);
  [0, 0.42, 0.62, 0.7].forEach((t, i) => s.addColorStop(t, c[i]));
  g.fillStyle = s; g.fillRect(0, 0, w, h);
});
STAGES.forEach((t) => { t.map = skyOf(t.sky); });
const hillMats = [0, 1, 2].map(() => flat(0xffffff, { fog: false })), treeMats = [0, 1, 2].map(() => new THREE.MeshLambertMaterial()), floorMat = new THREE.MeshLambertMaterial(), landMat = new THREE.MeshLambertMaterial();
scene.fog = new THREE.Fog(0x3d7f8a, 30, 110);
const sky = new THREE.HemisphereLight(0xd8ecff, 0x6a5a70, 0.55);
scene.add(sky);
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
  for (const [n, z, c, h] of [[7, -80, 0, 13], [8, -62, 1, 9], [9, -48, 2, 6]]) {
    for (let i = 0; i < n; i++) add(new THREE.ConeGeometry(h * 1.25, h * (0.8 + ((i * 37) % 10) / 18), 5), hillMats[c], (i - n / 2) * h * 1.5 + 3, -1, z, 0, i);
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
  const ground = add(new THREE.PlaneGeometry(30, 13), floorMat, 0, 0, 0.6, -Math.PI / 2);
  floorMat.map = floorTex; ground.receiveShadow = false;
  add(box(30.6, 1.2, 13.6), new THREE.MeshLambertMaterial({ color: 0x4d5f69 }), 0, -0.62, 0.6);
  add(new THREE.PlaneGeometry(220, 120), landMat, 0, -1.2, -20, -Math.PI / 2);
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
  const pinks = treeMats, blob = new THREE.IcosahedronGeometry(1, 1);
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
function setStage(t) {
  scene.background = t.map; scene.fog.color.set(t.fog); sky.color.set(t.light); key.color.set(t.sun);
  floorMat.color.set(t.floor); landMat.color.set(t.land); petalMesh.material.color.set(t.petal);
  t.hill.forEach((c, i) => hillMats[i].color.set(c)); t.tree.forEach((c, i) => treeMats[i].color.set(c));
}
setStage(STAGES[0]);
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
    wind: { skin: 0xf3c9a5, hair: 0x1f3b34, top: 0xeef5ef, trim: 0x22a06b, leg: 0x2b4a44, eye: '#17935f', w: 0.96 },
    rock: { skin: 0xb9794a, hair: 0x3a2a20, top: 0xb5541f, trim: 0xe0b04a, leg: 0x5a3a26, eye: '#7a4a12', w: 1.24 },
    ink: { skin: 0xf0d6c4, hair: 0x2a2f3a, top: 0xe9ebee, trim: 0x2a2f3a, leg: 0x454c59, eye: '#3a4658', w: 0.94 },
    thread: { skin: 0xffe0d4, hair: 0x7a1338, top: 0x3a1526, trim: 0xff4f86, leg: 0x2b0f1d, eye: '#e0306a', w: 0.88 },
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
    const masked = c.id === 'shade', broad = c.id === 'thunder' || c.id === 'rock', soft = c.id === 'frost' || c.id === 'thread';
    if (masked) { g.fillStyle = '#f6f1ff'; g.beginPath(); g.ellipse(128, 128, 92, 108, 0, 0, 7); g.fill(); g.fillStyle = '#9a4dff'; g.beginPath(); g.moveTo(128, 38); g.lineTo(142, 88); g.lineTo(128, 108); g.lineTo(114, 88); g.fill(); }
    for (const s of [-1, 1]) {
      g.save(); g.translate(128 + s * 45, 132);
      if (masked) { g.fillStyle = '#1b1028'; g.beginPath(); g.ellipse(0, 2, 27, 11, s * 0.28, 0, 7); g.fill(); g.fillStyle = look.eye; g.beginPath(); g.arc(0, 2, 7, 0, 7); g.fill(); } else {
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 4, 23, broad ? 17 : 25, 0, 0, 7); g.fill();
        g.fillStyle = look.eye; g.beginPath(); g.ellipse(0, 6, 14, broad ? 14 : 19, 0, 0, 7); g.fill();
        g.fillStyle = '#1a1018'; g.beginPath(); g.ellipse(0, 7, 6, 9, 0, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(-5, -2, 5, 0, 7); g.fill();
        g.strokeStyle = '#1a1018'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, soft ? -14 : -12 + s * 7); g.quadraticCurveTo(0, -27, 26, soft ? -14 : -12 - s * 7); g.stroke();
        g.lineWidth = broad ? 13 : 8; g.strokeStyle = `#${new THREE.Color(c.id === 'frost' ? 0x8fb4cc : look.hair).getHexString()}`; g.beginPath(); g.moveTo(-24, -38 + s * 7); g.lineTo(22, -38 - s * 7); g.stroke();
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
  const back = c.id === 'flame' || c.id === 'thunder' || c.id === 'wind' || c.id === 'ink'; // 短发要盖住后脑勺
  if (c.id !== 'rock') put(head, new THREE.SphereGeometry(0.36, 18, 12, 0, 7, 0, back ? 1.62 : 1.25), hair, 0, back ? 0.31 : 0.33, -0.03, back ? -0.72 : -0.25);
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
  } else if (c.id === 'wind') { // 高马尾
    put(head, CONE(0.11, 0.3), hair, 0.13, 0.55, 0.26, 2.5, 0, 0.6); put(head, CONE(0.1, 0.28), hair, -0.12, 0.55, 0.26, 2.5, 0, -0.5);
    put(head, CYL(0.08, 0.08, 0.1), trim, 0, 0.58, -0.28, -0.9);
    ribbon(head, hair, 0, 0.6, -0.33, 5, 0.17, 0.17, 0.75);
    put(body, CYL(0.21, 0.36, 0.34, 12), top, 0, -0.2, 0); ribbon(body, trim, 0.12, 0, -0.18, 3, 0.11, 0.2);
  } else if (c.id === 'rock') { // 光头，佛珠
    for (let i = 0; i < 12; i++) { const a = i * 0.524; put(torso, SPH(0.065, 8, 6), trim, Math.sin(a) * 0.3, 0.5 - Math.cos(a) * 0.05 - (Math.cos(a) > 0 ? 0.08 : 0), Math.cos(a) * 0.25); }
    for (const x of [-0.07, 0.07]) for (const y of [0.55, 0.6]) put(head, SPH(0.022, 6, 4), dark, x, y, 0.19 - (y - 0.55), 0, 0, 0, false);
    put(torso, BOX(0.2, 0.62, 0.05), trim, 0.1, 0.28, 0.24, 0, 0, 0.5);
    put(head, CONE(0.14, 0.2, 8), hair, 0, 0.03, 0.25, 2.75);
  } else if (c.id === 'ink') { // 书生帽，长衫
    put(head, CYL(0.2, 0.24, 0.24, 8), trim, 0, 0.68, -0.06); put(head, BOX(0.46, 0.04, 0.2), trim, 0, 0.58, -0.06);
    for (const k of [-1, 1]) ribbon(head, trim, k * 0.14, 0.62, -0.26, 3, 0.07, 0.17, 0.5);
    put(body, CYL(0.22, 0.38, 0.46, 12), top, 0, -0.26, 0); put(body, CYL(0.38, 0.39, 0.05, 12), trim, 0, -0.49, 0);
  } else if (c.id === 'thread') { // 双丸子头
    hair.side = THREE.DoubleSide;
    put(head, new THREE.CylinderGeometry(0.355, 0.4, 0.34, 18, 1, true, Math.PI * 0.42, Math.PI * 1.16), hair, 0, 0.2, -0.02);
    for (const k of [-1, 1]) { put(head, SPH(0.15, 10, 8), hair, k * 0.27, 0.6, -0.08); put(head, CYL(0.1, 0.1, 0.06), trim, k * 0.23, 0.52, -0.06, 0, 0, -k * 0.6); put(head, CONE(0.1, 0.28), hair, k * 0.11, 0.53, 0.27, 2.55, 0, k * 0.5); ribbon(head, trim, k * 0.3, 0.56, -0.14, 3, 0.06, 0.18, 0.4); }
    put(body, CYL(0.22, 0.42, 0.3, 14), trim, 0, -0.19, 0);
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
  const sleeve = c.id === 'flame' || c.id === 'rock' ? skin : top;
  const arms = [-1, 1].map((s) => limb(torso, s * 0.31 * w, 0.5, sleeve, c.id === 'thunder' ? skin : c.id === 'flame' ? trim : c.id === 'rock' ? skin : top, 0.085 * w, 0.26, 0.25));
  const legs = [-1, 1].map((s) => { const l = limb(body, s * 0.12 * w, -0.1, leg, c.id === 'frost' ? white : leg, 0.1 * w, 0.29, 0.28); put(l.B, BOX(0.16 * w, 0.1, 0.3), c.id === 'thunder' ? trim : dark, 0, -0.3, 0.05); return l; });
  for (const [i, a] of arms.entries()) {
    const s = i ? 1 : -1, y = -0.29;
    if (c.id === 'flame') put(a.B, SPH(0.135), trim, 0, y, 0);
    else if (c.id === 'rock') put(a.B, new THREE.DodecahedronGeometry(0.2), M(0x8d8478), 0, y, 0);
    else if (c.id === 'thunder') { put(a.B, SPH(0.14), skin, 0, y, 0); put(a.B, CYL(0.04, 0.04, 0.5, 8), M(0x8a5a34), 0, y, 0.18, Math.PI / 2); put(a.B, CYL(0.13, 0.13, 0.26, 10), M(0xffc928), 0, y, 0.48, Math.PI / 2); } else {
      put(a.B, SPH(0.085), skin, 0, y, 0);
      if (c.id === 'frost') { put(a.B, CYL(0.09, 0.19, 0.24, 10), trim, 0, -0.16, 0); const fan = put(a.B, new THREE.CircleGeometry(0.42, 12, -0.2, Math.PI + 0.4), new THREE.MeshBasicMaterial({ color: s > 0 ? 0x9fe6ff : 0xffffff, side: THREE.DoubleSide }), 0, y, 0.06, Math.PI / 2, 0, 0, false); fan.name = 'fan'; } else if (c.id === 'shade') put(a.B, CONE(0.045, 0.52, 4), M(0xdfe6f2), 0, y, 0.28, Math.PI / 2);
      else if (c.id === 'wind') { if (i) { put(a.B, BOX(0.035, 0.09, 1.15), M(0xe8fff4), 0, y, 0.72); put(a.B, CYL(0.035, 0.035, 0.3, 8), dark, 0, y, 0, Math.PI / 2); put(a.B, BOX(0.1, 0.17, 0.04), trim, 0, y, 0.15); } } else if (c.id === 'ink') { if (i) { put(a.B, CYL(0.04, 0.04, 0.85, 8), M(0x9a6a3f), 0, y, 0.25, Math.PI / 2); put(a.B, CONE(0.11, 0.34, 8), dark, 0, y, 0.82, Math.PI / 2); } } else { put(a.B, new THREE.TorusGeometry(0.13, 0.025, 6, 14), trim, 0, y, 0.03); }
    }
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55 * w, 20), flat(0x0a1420, { transparent: true, opacity: 0.4, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  const ice = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 1), new THREE.MeshLambertMaterial({ color: 0xa8ecff, transparent: true, opacity: 0.5, emissive: 0x2a88b8 }));
  ice.scale.set(0.75, 1.05, 0.75); ice.visible = false;
  scene.add(root, shadow, ice);
  root.scale.setScalar(c.id === 'thunder' ? 1.22 : c.id === 'rock' ? 1.2 : 1.1);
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
POSES.low = P({ y: -0.36, lean: 0.1, twist: -0.5, lR: 1.45, kR: 0.05, lL: 1.1, kL: 1.9, aL: -0.9, oL: 0.6, aR: 0.4, oR: 0.8, spin: 6.28 });
const FISTS = { jab: [[0, 'wind'], [0.05, 'punchR']], cross: [[0, 'punchR'], [0.05, 'punchL']], kick: [[0, 'wind'], [0.07, 'kick']], sweep: [[0, 'crouch'], [0.07, 'low']], spin: [[0, 'kick'], [0.1, 'kick2']], upper: [[0, 'crouch'], [0.1, 'upper']], slam: [[0, 'raise'], [0.13, 'slam']], throw: [[0, 'wind'], [0.09, 'cast'], [0.3, 'raise'], [0.37, 'slam']] };
const BLADES = { ...FISTS, jab: [[0, 'wind'], [0.05, 'slash']], cross: [[0, 'slash'], [0.05, 'slash2']], spin: [[0, 'slash2'], [0.1, 'kick2'], [0.24, 'slash']] };
const STYLE = { flame: FISTS, rock: FISTS };
const ULT3 = [[0, 'seal'], [0.38, 'open'], [1.1, 'raise'], [1.32, 'slam']];
const MOVES = {
  flame: { s1: [[0, 'crouch'], [0.12, 'rush'], [0.37, 'upper']], s2: [[0, 'crouch'], [0.16, 'upper']], ult: [[0, 'seal'], [0.28, 'rush'], [0.85, 'crouch'], [1.1, 'cast']] },
  shade: { s1: [[0, 'wind'], [0.1, 'cast']], s2: [[0, 'seal'], [0.18, 'slash2'], [0.26, 'slash'], [0.37, 'upper']], ult: [[0, 'seal'], [0.34, 'slash'], [0.46, 'slash2'], [0.58, 'slash'], [0.7, 'slash2'], [0.82, 'slash'], [0.94, 'slash2'], [1.06, 'seal'], [1.36, 'slash']] },
  wind: { s1: [[0, 'wind'], [0.13, 'slash']], s2: [[0, 'slash2'], [0.14, 'kick2'], [0.42, 'slash'], [0.68, 'upper']], ult: [[0, 'crouch'], [0.33, 'rush'], [0.55, 'slash'], [1.0, 'seal'], [1.18, 'open']] },
  rock: { s1: [[0, 'crouch'], [0.14, 'cast'], [0.4, 'raise'], [0.68, 'slam']], s2: [[0, 'raise'], [0.22, 'slam']], ult: [[0, 'crouch'], [0.38, 'slam'], [0.7, 'raise'], [1.3, 'slam']] },
  frost: { s1: [[0, 'wind'], [0.12, 'cast']], s1b: [[0, 'dash'], [0.16, 'upper']], s2: [[0, 'raise'], [0.18, 'slam']], s2b: [[0, 'seal'], [0.12, 'open']], ult: [[0, 'seal'], [0.3, 'open'], [1.15, 'raise'], [1.32, 'slam']] },
  thunder: { s1: [[0, 'raise'], [0.24, 'slam']], s1b: [[0, 'raise'], [0.22, 'slam']], s2: [[0, 'crouch'], [0.17, 'rush'], [0.5, 'upper']], ult: [[0, 'raise'], [0.4, 'slam'], [0.65, 'raise'], [0.82, 'slam'], [1.05, 'raise'], [1.27, 'slam']] },
  ink: { s1: [[0, 'wind'], [0.14, 'cast']], s1b: [[0, 'raise'], [0.09, 'slash']], s2: [[0, 'raise'], [0.13, 'slash']], s2b: [[0, 'seal'], [0.2, 'upper']], ult: [[0, 'seal'], [0.36, 'slash'], [0.56, 'slash2'], [0.76, 'slash'], [0.96, 'slash2'], [1.15, 'raise'], [1.32, 'slam']] },
  thread: { s1: [[0, 'wind'], [0.16, 'cast'], [0.36, 'seal']], s1b: [[0, 'open'], [0.14, 'seal'], [0.28, 'raise']], s2: [[0, 'seal'], [0.12, 'open']], ult: ULT3 },
};
function poseOf(h, p, time) {
  if (p.win) return POSES.win;
  switch (p.state) {
    case 'move': {
      let name = 'wind';
      const line = p.move.atk ? (STYLE[p.c.id] || BLADES)[p.move.pose] : MOVES[p.c.id][p.move.kind];
      for (const [t, n] of line || []) if (p.t >= t) name = n;
      return POSES[name];
    }
    case 'stun': case 'grab': return POSES.hurt;
    case 'rise': return POSES.crouch;
    case 'cast': return p.t < 0.12 ? POSES.seal : POSES.raise;
    case 'air': return POSES.fly;
    case 'down': return p.t > 0.45 ? POSES.crouch : POSES.down;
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
  for (const m of h.mats) { if (p.freeze) m.emissive.setRGB(0.1, 0.4, 0.6); else if (p.superFor > 0 && h.flash < 0.2) m.emissive.setRGB(0.42 + Math.sin(time * 12) * 0.12, 0.28, 0.02); else m.emissive.setScalar(Math.max(h.flash, blink)); }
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
      if (s.kind === 'fan') { const f = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14, 0, Math.PI), flat(0x9fe9ff, { side: THREE.DoubleSide })); const b = new THREE.Mesh(new THREE.CircleGeometry(0.5, 14, Math.PI, Math.PI), flat(0xffffff, { side: THREE.DoubleSide })); m.add(f, b); m.rotation.x = -1.1; } else if (s.kind === 'wave') { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), flat(0x8dffc8, { map: TEX.arc, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); w.scale.x = Math.sign(s.vx); m.add(w); } else if (s.kind === 'tiger') m.add(beastModel('ink', Math.sign(s.vx))); else { const d = new THREE.Mesh(CONE(0.13, 0.85, 4), flat(0xe6c8ff)); d.rotation.z = -Math.sign(s.vx) * Math.PI / 2; m.add(d); }
      scene.add(m); shotMesh.set(s.id, m);
    }
    m.position.set(s.x, s.y, s.z);
    if (s.kind === 'fan') { m.children.forEach((q) => { q.rotation.z += dt * 24; }); if (Math.random() < 0.6) sprite('glow', 0x8fe6ff, s.x, s.y, s.z, 0.7, 0.3); } else if (s.kind === 'tiger') { m.position.y = 0.75 + Math.abs(Math.sin(s.t * 11)) * 0.3; if (Math.random() < 0.7) sprite('puff', 0x1c2029, s.x, rand(0.2, 1.2), s.z, rand(0.4, 0.8), 0.35, { solid: true, alpha: 0.7 }); } else if (s.kind === 'dart' && Math.random() < 0.5) sprite('moth', 0xc77dff, s.x, s.y, s.z, 0.35, 0.3, { solid: true });
  }
  for (const [id, m] of shotMesh) if (!live.has(id)) { scene.remove(m); m.traverse((q) => { if (q.geometry) { q.geometry.dispose(); q.material.dispose(); } }); shotMesh.delete(id); }
}

// ---------- 秘卷和通灵的样子 ----------
const GHOST = { ink: [0x1c2029, 0x59616e], tiger: [0xf4f8ff, 0x8fb8ff], dragon: [0x35d6a0, 0xd6fff0], bird: [0xff5a2a, 0xffd36b], turtle: [0x3c7a6a, 0x9fe0c8], puppet: [0xff4f86, 0xffd0e0] };
function beastModel(kind, dir) {
  const g = new THREE.Group(), [a, b] = GHOST[kind].map((c) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: kind === 'ink' ? 0.1 : 0.35, transparent: true, opacity: 0.92, flatShading: true })), eye = flat(kind === 'ink' ? 0xffffff : 0xffe14a);
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); g.add(q); return q; };
  const moving = [];
  if (kind === 'tiger' || kind === 'ink') {
    add(CYL(0.42, 0.34, 1.5, 7), a, 0, 0, 0, 0, 0, Math.PI / 2); add(SPH(0.42, 8, 6), a, 0.95, 0.28, 0); add(BOX(0.34, 0.22, 0.34), b, 1.32, 0.16, 0);
    for (const s of [-1, 1]) { add(CONE(0.14, 0.26, 4), b, 0.85, 0.72, s * 0.24); add(SPH(0.06, 6, 4), eye, 1.25, 0.4, s * 0.2); }
    for (const x of [-0.6, 0.55]) for (const s of [-1, 1]) { const l = add(CYL(0.13, 0.1, 0.8, 6), a, x, -0.45, s * 0.24); moving.push((t) => { l.rotation.z = Math.sin(t * 16 + x * 3 + s) * 0.7; }); }
    for (let i = 0; i < 4; i++) add(BOX(0.09, 0.5, 0.74), b, -0.6 + i * 0.38, 0.2, 0);
    add(CYL(0.05, 0.09, 1, 5), b, -1.1, 0.35, 0, 0, 0, 0.8);
  } else if (kind === 'dragon') {
    for (let i = 0; i < 13; i++) { const q = add(SPH(0.72 - i * 0.045, 8, 6), a, -i * 0.5, 0, 0); q.add(new THREE.Mesh(SPH(0.6 - i * 0.038, 8, 5), b)); q.children[0].position.y = -0.2; { const f = add(CONE(0.17, 0.55, 4), b, 0, 0.78 - i * 0.045, 0); g.remove(f); q.add(f); } moving.push((t) => { q.position.y = Math.sin(t * 9 - i * 0.55) * 0.55; q.position.z = Math.cos(t * 7 - i * 0.5) * 0.3; }); }
    const h = new THREE.Group(); g.add(h); const put = (geo, m, x, y, z, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.z = rz; h.add(q); };
    put(BOX(0.95, 0.5, 0.62), a, 0.75, 0.12, 0); put(BOX(0.8, 0.16, 0.5), b, 0.75, -0.3, 0, -0.25);
    for (const s of [-1, 1]) { put(CONE(0.1, 0.85, 5), b, 0.1, 0.6, s * 0.24, 0.9); put(SPH(0.1, 6, 5), eye, 0.72, 0.42, s * 0.3); put(CYL(0.025, 0.02, 1, 4), b, 0.7, 0, s * 0.4, 1.3); }
    moving.push((t) => { h.position.y = Math.sin(t * 9) * 0.55; });
  } else if (kind === 'bird') {
    add(SPH(0.5, 8, 6), a, 0, 0, 0).scale.set(1.5, 1, 1); add(SPH(0.3, 8, 6), a, 0.8, 0.4, 0); add(CONE(0.12, 0.4, 5), b, 1.18, 0.38, 0, 0, 0, -Math.PI / 2);
    for (const s of [-1, 1]) { add(SPH(0.06, 6, 4), eye, 0.95, 0.5, s * 0.2); const w = new THREE.Group(); g.add(w); for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(BOX(0.55 - i * 0.05, 0.05, 0.62), i % 2 ? b : a); f.position.set(-i * 0.14, 0, s * (0.5 + i * 0.52)); w.add(f); } moving.push((t) => { w.rotation.x = -s * Math.sin(t * 9) * 0.65; }); }
    for (let i = -1; i < 2; i++) add(CONE(0.13, 1.5, 4), b, -1.3, -0.1, i * 0.25, 0, i * 0.2, Math.PI / 2);
  } else if (kind === 'turtle') {
    add(new THREE.SphereGeometry(1.5, 9, 5, 0, 7, 0, 1.57), a, 0, 0.3, 0); for (let i = 0; i < 6; i++) add(CONE(0.28, 0.5, 5), b, Math.cos(i) * 0.85, 1.35, Math.sin(i) * 0.85);
    add(SPH(0.42, 8, 6), b, 1.7, 0.5, 0); for (const s of [-1, 1]) { add(SPH(0.07, 6, 4), eye, 2, 0.65, s * 0.18); for (const x of [-0.95, 0.95]) add(CYL(0.3, 0.34, 0.6, 7), b, x, 0.1, s * 0.95); }
  } else { // 傀儡
    add(SPH(0.3, 10, 8), b, 0, 0.95, 0); add(CONE(0.55, 1.2, 8), a, 0, 0.2, 0); add(CYL(0.34, 0.34, 0.08, 10), a, 0, 1.15, 0);
    for (const s of [-1, 1]) { add(SPH(0.05, 6, 4), flat(0x2b0f1d), s * 0.1, 0.98, 0.28); add(BOX(1.1, 0.09, 0.16), b, s * 0.75, 0.5, 0); add(BOX(0.02, 5, 0.02), flat(0xffb0c8), s * 0.6, 3, 0); }
  }
  g.scale.x = dir;
  g.userData.run = (t) => moving.forEach((f) => f(t));
  return g;
}
const zoneMesh = new Map();
function dispose(m) { scene.remove(m); m.traverse((q) => { if (q.geometry && !q.isSprite) q.geometry.dispose(); if (q.material) q.material.dispose(); }); }
function disc(tex, color, size, solidInk) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 1.35), flat(color, { map: TEX[tex], transparent: true, depthWrite: false, fog: false, blending: solidInk ? THREE.NormalBlending : THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; return m; }
const ZONES = { // 建模型，以及每一帧怎么动
  dragon: [(z) => beastModel('dragon', z.dir), (m, z) => { m.position.set(z.x, 1.35, z.z); if (Math.random() < 0.6) sprite('glow', 0x5dffc8, z.x - z.dir * rand(0, 5), rand(0.6, 2), z.z, rand(0.5, 1.2), 0.3); }],
  beast: [(z) => beastModel('tiger', z.dir), (m, z) => { const k = Math.min(1, z.t / 0.42); m.position.set(z.x - z.dir * (1 - k) * 5, 0.95 + Math.sin(k * Math.PI) * 3.4, z.z); m.rotation.z = z.dir * (0.6 - k * 0.9); m.scale.set(z.dir * 1.35, 1.35, 1.35); }],
  bird: [(z) => beastModel('bird', z.dir), (m, z) => { const a = z.t * 2.4; m.position.set(z.x + Math.cos(a) * 1.6, 3.3 + Math.sin(z.t * 4) * 0.25, z.z + Math.sin(a) * 0.8); m.rotation.y = -a - Math.PI / 2; if (Math.random() < 0.8) flame(z.x + rand(-2, 2), 0.2, z.z + rand(-1, 1), 1, 3); }],
  turtle: [(z) => beastModel('turtle', z.dir), (m, z) => { const s = Math.min(1, z.t * 7) * Math.min(1, (1 - z.t) * 5 + 0.01); m.position.set(z.x, 0, z.z - 0.9); m.scale.set(z.dir * s, s, s); }],
  puppet: [(z) => beastModel('puppet', z.dir), (m, z) => { m.position.set(z.x, 0.75 + Math.sin(z.t * 8) * 0.12, z.z + 0.5); m.rotation.y = z.t * 15; }],
  vortex: [() => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const d = disc('ring', 0xa8ffe0, 0.6 + i * 0.26); d.position.y = 0.15 + i * 0.55; g.add(d); } return g; }, (m, z) => { m.position.set(z.x, 0, z.z); m.children.forEach((d, i) => { d.rotation.z = z.t * (14 - i); d.position.x = Math.sin(z.t * 9 + i) * 0.14; }); if (Math.random() < 0.6) sprite('puff', 0xdffff2, z.x + rand(-1.5, 1.5), rand(0.2, 3), z.z, 0.4, 0.3, { solid: true, alpha: 0.6 }); }],
  freeze: [() => disc('ring', 0x9fe6ff, 3.6), (m, z) => { m.position.set(z.x, 0.05, z.z); m.rotation.z = z.t; m.material.opacity = z.t < 0.85 ? 0.35 + 0.4 * Math.abs(Math.sin(z.t * 12)) : Math.max(0, 1.9 - z.t); }],
  inkpool: [() => disc('glow', 0x0d1016, 2.5, true), (m, z) => { m.position.set(z.x, 0.04, z.z); m.scale.setScalar(Math.min(1, z.t * 5)); m.material.opacity = Math.min(1, (2 - z.t) * 2); }],
};
function drawZones() {
  const live = new Set();
  for (const z of fight ? fight.zones : []) {
    live.add(z.id);
    const k = ZONES[z.kind];
    if (!k) continue;
    if (!zoneMesh.has(z.id)) { const m = k[0](z); scene.add(m); zoneMesh.set(z.id, m); }
    const m = zoneMesh.get(z.id);
    k[1](m, z);
    if (m.userData.run) m.userData.run(z.t);
  }
  for (const [id, m] of zoneMesh) if (!live.has(id)) { dispose(m); zoneMesh.delete(id); }
}
function spikes(x, z, n, spread, colors, glow) { // 从地里刺出来
  for (let i = 0; i < n; i++) {
    const q = solid(spikeGeo, new THREE.MeshLambertMaterial({ color: pick(colors), emissive: glow, transparent: true, opacity: 0.95, flatShading: true }), x + (n > 1 ? (i / (n - 1) - 0.5) * spread * 2 : 0), -1.2, z + rand(-0.5, 0.5), 0.75, (e, k) => { q.position.y = -1.2 + Math.min(1, (1 - k) * 7) * rise; q.material.opacity = Math.min(0.95, k * 3); });
    const rise = rand(1.8, 2.6); q.rotation.z = ((n - 1) / 2 - i) * 0.16;
  }
}
const splash = (x, y, z, n, size = 1) => { for (let i = 0; i < n; i++) sprite('puff', pick([0x10131a, 0x2a303b, 0x454d5a]), x + rand(-0.8, 0.8), y + rand(-0.6, 0.8), z + 0.3, rand(0.5, 1.4) * size, rand(0.3, 0.7), { solid: true, v: [rand(-5, 5), rand(0, 6)], g: 12 }); };
function threads(x, y, z, n, len) { for (let i = 0; i < n; i++) sprite('glow', pick([0xff4f86, 0xffb0c8, 0xff2a5f]), x + rand(-0.4, 0.4), y + rand(-0.5, 0.6), z + 0.4, len * rand(0.7, 1.2), rand(0.2, 0.4), { sy: 0.02, rot: rand(0, 3.1) }); }
function pulse(e, col) { // 每次爆发
  const { x, z } = e;
  if (e.kind === 'bolt') { bolt(x, z, 1.2); noise(0.5, 0.5, 1500); tone(0.4, 0.4, 100, 35); }
  if (e.kind === 'rocks') { spikes(x, z, 6, 2, [0xa08468, 0x7d6650, 0xc2a888], 0x2a1a0c); puff(x, 0.3, z, 8, 0xc9b79c); shake = calm ? 0 : 0.3; noise(0.5, 0.35, 500); }
  if (e.kind === 'freeze') { ring(0xdffaff, x, z, 8, 0.6); spikes(x, z, 9, 3.2, [0xbff2ff, 0x7fdcff], 0x1f6f9a); noise(0.35, 0.5, 4500, 'highpass'); }
  if (e.kind === 'icebloom') { spikes(x, z, 7, 1.6, [0xffffff, 0x9fe6ff], 0x2a88b8); shards(x, 1, z, 14, 8); ring(0x9ff0ff, x, z, 5); noise(0.35, 0.35, 4000, 'bandpass'); }
  if (e.kind === 'inkburst') { splash(x, 1, z, 26, 1.4); ring(0x8fa3b8, x, z, 5); noise(0.45, 0.35, 700); }
  if (e.kind === 'inkpool') { splash(x, 0.4, z, 9); noise(0.2, 0.25, 600); }
  if (e.kind === 'puppet') { threads(x, 1.2, z, e.last ? 9 : 4, 4); noise(0.2, 0.12, 3000, 'bandpass'); }
  if (e.kind === 'beast') { puff(x, 0.3, z, 9, 0xe8f0ff); ring(0xcfe2ff, x, z, 6); for (const k of [-0.5, 0, 0.5]) sprite('arc', 0xe8f2ff, x + k, 1.4, z + 0.6, 3.6, 0.25, { rot: 0.5 }); shake = calm ? 0 : 0.35; noise(0.6, 0.4, 600); tone(0.35, 0.4, 160, 50, 'sawtooth'); }
  if (e.kind === 'bird') { flame(x, 0.8, z, 12, 6); ring(0xff7a1a, x, z, 6); noise(0.25, 0.3, 900); }
  if (e.kind === 'turtle') { ring(0x9fe0c8, x, z, 8, 0.5); puff(x, 0.3, z, 10, 0xbfd8cf); shake = calm ? 0 : 0.35; noise(0.55, 0.4, 420); }
  if (e.kind === 'dragon') noise(0.12, 0.15, 1800, 'bandpass');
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
let state = 'menu', mode = store.get('mode') || 'cpu', level = Number(store.get('level') || 1), team = store.get('team') === 'yes', ladder = null;
let squads = [[0, 1, 2], [4, 5, 6]], slots = [0, 0], scrolls = [0, 1], beasts = [0, 1]; // 两边各自选的忍者、秘卷、通灵
let fight = null, heroes = [], brains = [null, null], time = 0, acc = 0, speed = 1, slowFor = 0, shake = 0, zoom = 0, zoomOn = 0, dark = 0, darkTo = 0, sayFor = 0, comboFor = [0, 0], camX = 0, camD = 14, shownHp = [1, 1];
const STEP = 1 / 60;
const held = [{}, {}], tapped = [{}, {}], stick = { x: 0, z: 0 };
// 键位：J 普攻，U I 技能，O 奥义，空格替身，M 秘卷，N 通灵。菜单里可以自己改
const KEYNAMES = { up: '上', down: '下', left: '左', right: '右', a: '普攻', s1: '一技能', s2: '二技能', ult: '奥义', dodge: '替身 / 闪避', scroll: '秘卷', beast: '通灵' };
const WASD = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' }, ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const JUIO = { a: 'KeyJ', s1: 'KeyU', s2: 'KeyI', ult: 'KeyO', scroll: 'KeyM', beast: 'KeyN' };
const DEFAULTS = {
  cpu: [{ ...WASD, ...JUIO, dodge: 'Space' }],
  pad: [{ ...WASD, ...JUIO, dodge: 'Space' }, { ...ARROWS, a: 'Numpad1', s1: 'Numpad4', s2: 'Numpad5', ult: 'Numpad6', dodge: 'Numpad0', scroll: 'Numpad3', beast: 'Numpad2' }],
  nopad: [{ ...WASD, a: 'KeyF', s1: 'KeyR', s2: 'KeyT', ult: 'KeyY', dodge: 'Space', scroll: 'KeyB', beast: 'KeyV' }, { ...ARROWS, ...JUIO, dodge: 'KeyK' }],
};
const copyKeys = () => JSON.parse(JSON.stringify(DEFAULTS));
let binds = copyKeys();
try { // 读出自己改过的按键，缺的用默认补上
  const v = JSON.parse(store.get('keys'));
  for (const l in binds) binds[l].forEach((m, i) => { for (const k in m) if (v && v[l] && v[l][i] && typeof v[l][i][k] === 'string') m[k] = v[l][i][k]; });
} catch (e) { /* 没改过 */ }
let numpad = store.get('numpad') !== 'no';
const layout = () => (mode !== 'duo' ? 'cpu' : numpad ? 'pad' : 'nopad');
function keyOf(code) { // 这个键是谁的什么动作
  const l = binds[layout()];
  for (let i = 0; i < l.length; i++) for (const k in l[i]) if (l[i][k] === code) return [i, k];
  if (layout() === 'cpu') for (const k in ARROWS) if (ARROWS[k] === code) return [0, k]; // 单人时方向键也能移动
  return null;
}
const keyLabel = (c) => ({ Space: '空格', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', ControlRight: '右Ctrl', Enter: '回车', NumpadEnter: '小回车', NumpadAdd: '小+', NumpadSubtract: '小-', NumpadMultiply: '小*', NumpadDivide: '小/', NumpadDecimal: '小.', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' }[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, '小'));
function setState(s) { state = s; document.body.className = s + (touch ? ' touch' : ''); if (s === 'fight' && document.activeElement) document.activeElement.blur(); }
function setHero(i, index) { if (heroes[i]) heroes[i].free(); heroes[i] = buildHero(CHARS[index]); heroes[i].turn = i ? -1.18 : 1.18; }
function clearInput() { for (const l of [held, tapped]) for (const o of l) for (const k in o) delete o[k]; stick.x = stick.z = 0; }
const pickOf = (i) => (team ? squads[i] : [squads[i][0]]).map((char) => ({ char, scroll: scrolls[i], beast: beasts[i] }));
const randomPick = () => ({ char: Math.floor(Math.random() * CHARS.length), scroll: Math.floor(Math.random() * SCROLLS.length), beast: Math.floor(Math.random() * BEASTS.length) });
function begin() {
  startAudio();
  let a = pickOf(0), b = pickOf(1), lv = level, opt = { team, need: 2 };
  if (mode === 'ladder') { // 闯关：八个对手，越来越强
    if (!ladder) ladder = { at: 0, foes: CHARS.map((c, i) => i).sort(() => Math.random() - 0.5) };
    a = [a[0]]; b = [{ ...randomPick(), char: ladder.foes[ladder.at] }]; opt = { need: 1 }; lv = ladder.at < 3 ? 0 : ladder.at < 6 ? 1 : 2;
  }
  if (mode === 'train') { a = [a[0]]; b = [b[0]]; opt = { train: true }; }
  fight = createFight(a, b, opt);
  brains = [null, mode === 'cpu' || mode === 'ladder' ? createBrain(lv) : null];
  fight.f.forEach((f, i) => setHero(i, f.char));
  fx.forEach((e) => { e.life = 0; });
  $('cut').className = '';
  acc = 0; speed = 1; slowFor = shake = zoomOn = darkTo = 0; beat = 0; shownHp = [1, 1];
  const stage = pick(STAGES);
  setStage(stage); clearInput(); buildHud(); setState('fight');
  say(mode === 'ladder' ? `第 ${ladder.at + 1} 关` : mode === 'train' ? '训练场' : stage.name);
}
function toMenu(text) {
  fight = null; zoomOn = darkTo = 0; speed = 1;
  $('res').textContent = text || '选好忍者，开打';
  [0, 1].forEach((i) => setHero(i, squads[i][0]));
  setState('menu'); menuText();
}
function pause() { if (state === 'fight') { clearInput(); setState('pause'); } }
function say(text, secs = 1.3) { const e = $('say'); e.textContent = text; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); sayFor = secs; }

let noPad = !navigator.getGamepads;
function readPad(i) { // 手柄
  if (noPad) return null;
  let pads = [];
  try { pads = [...navigator.getGamepads()].filter(Boolean); } catch (e) { noPad = true; return null; } // 有些内嵌窗口禁止读取手柄
  const g = pads[mode !== 'duo' ? 0 : i];
  if (!g || (mode !== 'duo' && i)) return null;
  const b = (n) => g.buttons[n] && g.buttons[n].pressed, last = readPad['l' + i] || {}, alt = b(6), now = { a: b(0), s1: b(2) && !alt, s2: b(3), ult: b(1) && !alt, dodge: b(4), scroll: b(1) && alt, beast: b(2) && alt }, r = {};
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
    for (const k of SK) { if (t[k]) r[k] = true; delete t[k]; }
    if (h.a) r.a = true; // 按住攻击键会自动连打
  }
  if (!i) { r.x += stick.x; r.z += stick.z; }
  const g = readPad(i);
  if (g) { r.x += g.x; r.z += g.z; for (const k of SK) if (g[k]) r[k] = true; }
  r.x = Math.max(-1, Math.min(1, r.x)); r.z = Math.max(-1, Math.min(1, r.z));
  return r;
}

function react(e) {
  const p = e.who !== undefined ? fight.f[e.who] : null, h = p && heroes[e.who], id = p && p.c.id, col = p && p.c.color;
  switch (e.type) {
    case 'fight': say('开战！', 0.8); tone(0.3, 0.5, 220, 440, 'sawtooth'); noise(0.3, 0.3, 1500); break;
    case 'round': {
      fight.f.forEach((f, i) => { if (heroes[i].c !== f.c) setHero(i, f.char); });
      say(fight.team ? fight.f.map((f) => f.c.name).join(' 对 ') : fight.round >= 3 ? '决胜回合' : '第二回合');
      buildHud(); shownHp = fight.f.map((f) => f.hp / f.maxHp); speed = 1; slowFor = 0; break;
    }
    case 'cast': {
      const t = e.slot === 'beast' ? 0xffe9a8 : 0xffffff;
      ring(t, p.x, p.z, 4.5, 0.5); sprite('glow', t, p.x, 1.2, p.z + 0.3, 4, 0.35); puff(p.x, 0.4, p.z, 5);
      say(e.name, 0.6); tone(0.25, 0.35, 300, 750, 'triangle'); noise(0.2, 0.3, 1800, 'bandpass');
      if (e.id === 'heal') for (let i = 0; i < 16; i++) sprite('glow', 0x7dffa0, p.x + rand(-0.8, 0.8), rand(0, 2), p.z + rand(-0.4, 0.4), 0.45, rand(0.6, 1.6), { v: [0, rand(0.6, 1.8)] });
      break;
    }
    case 'pulse': pulse(e, col); break;
    case 'bounce': puff(e.x, 0.2, e.z, 4, 0xb9c8cf); noise(0.25, 0.12, 420); break;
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
      if (e.grab) say('抓取', 0.4);
      if (e.armor && !e.level) { sprite('ring', 0xffe28a, e.x, e.y, e.z + 0.6, 2.6, 0.22); tone(0.2, 0.12, 1300, 700, 'triangle'); } // 普攻打在技能体上，被弹开
      if (e.combo > 1) { const c = $('c' + e.who); c.innerHTML = `<b>${e.combo}</b> 连击<br>伤害 ${o.taken}`; c.style.opacity = 1; comboFor[e.who] = 1.1; }
      break;
    }
    case 'escape': ring(0xffffff, p.x, p.z, 4); sprite('ring', 0xfff2b0, p.x, 1, p.z + 0.3, 3, 0.35); tone(0.15, 0.2, 500, 900); break;
    case 'fall': puff(e.x, 0.2, e.z, 5, 0xb9c8cf); noise(0.3, 0.16, 350); if (!calm) shake = Math.max(shake, 0.15); break;
    case 'end':
      say(e.ko ? '胜负已分' : '时间到', 2.2); darkTo = 0;
      if (e.ko) { speed = 0.22; slowFor = 1.3; zoomOn = 0; shake = calm ? 0 : 0.5; tone(0.4, 1.4, 300, 50, 'sawtooth'); noise(0.5, 0.8, 700); }
      if (e.winner < 2) fight.f[e.winner].win = e.ko ? 2 : 1;
      break;
    case 'over': {
      const mine = e.winner === 0, name = e.winner < 2 ? fight.f[e.winner].c.name : '';
      if (mode === 'ladder') {
        const best = Number(store.get('ladder') || 0);
        if (mine) ladder.at++;
        if (ladder.at > best) store.set('ladder', ladder.at);
        if (mine && ladder.at < CHARS.length) { begin(); return; }
        const n = ladder.at; ladder = null;
        toMenu(n >= CHARS.length ? '全部通关！你是最强忍者' : `闯到第 ${n + 1} 关，最好成绩 ${Math.max(best, n)} 关`);
        return;
      }
      toMenu(e.winner === 2 ? '平局！再来一场？' : `${mode === 'duo' ? (mine ? '玩家一获胜' : '玩家二获胜') : mine ? '你赢了' : '电脑赢了'}！　最后站着的是${name}`);
      break;
    }
  }
}
function swing(p, h, id, e) { // 每次出手的招式特效
  const col = p.c.color, m = e.move, f = p.face, mv = moveOf(p.c, m), last = mv.hits.length - 1;
  if (mv.atk) {
    const [size, rot] = { jab: [2.6, 0.1], cross: [2.6, -0.5], kick: [2.9, e.i ? 0.7 : -0.2], sweep: [3.1, -0.9], spin: [3.3, e.i - 1], upper: [3.8, 0.9], slam: [4.3, -0.3], throw: [e.i ? 4.3 : 1.8, 0.2] }[mv.pose];
    slash(p, h, col, size * (id === 'wind' ? 1.3 : 1), rot);
    if (id === 'flame') flame(p.x + f * 1.1, 1.1, p.z, 2, 2);
    if (id === 'ink') splash(p.x + f * 1.2, 1, p.z, 2, 0.6);
    if (id === 'thread') threads(p.x + f * 1.2, 1.1, p.z, 2, 2.4);
    if (id === 'rock' && e.i === last) puff(p.x + f, 0.4, p.z, 2, 0xc9b79c);
    return;
  }
  if (id === 'wind') {
    if (m === 's2') { slash(p, h, 0x8dffc8, 4.6, e.i * 1.3); ring(0x8dffc8, p.x, p.z, 4.5, 0.3); }
    if (m === 'ult') { const o = fight.f[1 - p.side]; if (e.i < last) { sprite('glow', 0xbfffe2, p.x, 1.2, p.z + 0.5, 15, 0.35, { sy: 0.05 }); } else { for (let i = 0; i < 9; i++) sprite('glow', pick([0xffffff, 0x8dffc8]), o.x + rand(-1.5, 1.5), 1.3 + rand(-0.7, 0.9), o.z + 0.7, rand(7, 15), rand(0.25, 0.5), { sy: 0.02, rot: rand(0, 3.1) }); ring(0x8dffc8, o.x, o.z, 12, 0.6); shake = calm ? 0 : 0.5; noise(0.6, 0.5, 4200, 'bandpass'); } }
    return;
  }
  if (id === 'rock') {
    if (m === 's1' && e.i) { spikes(p.x + f * 1.4, p.z, 5, 1.3, [0xa08468, 0x7d6650], 0x2a1a0c); puff(p.x + f * 1.3, 0.3, p.z, 7, 0xc9b79c); shake = calm ? 0 : 0.35; }
    if (m === 's2') { for (let i = 0; i < 4; i++) spikes(p.x + f * (1 + i * 1.3), p.z, 2, 0.4, [0xa08468, 0x7d6650, 0xc2a888], 0x2a1a0c); puff(p.x + f * 2, 0.3, p.z, 8, 0xc9b79c); shake = calm ? 0 : 0.35; noise(0.55, 0.4, 420); }
    if (m === 'ult') { const o = fight.f[1 - p.side]; if (!e.i) { ring(0xe0b04a, p.x, p.z, 12, 0.7); const stone = solid(new THREE.DodecahedronGeometry(1.7), new THREE.MeshLambertMaterial({ color: 0x8d7a66, flatShading: true }), o.x, 9, o.z, 1.02, (q, k, dt) => { stone.rotation.x += dt * 2; stone.position.set(o.x, 1.4 + k * k * 8, o.z); }); } else { spikes(o.x, o.z, 11, 4, [0xa08468, 0x7d6650, 0xc2a888], 0x3a2208); puff(o.x, 0.6, o.z, 22, 0xc9b79c); ring(0xe0b04a, o.x, o.z, 15, 0.6); shake = calm ? 0 : 0.65; noise(0.8, 0.9, 380); tone(0.5, 0.7, 80, 28); } }
    return;
  }
  if (id === 'ink') {
    if (m === 's2b') { slash(p, h, 0xaab6c6, 4.2, 0.6); splash(p.x + f, 1, p.z, 14); }
    if (m === 'ult') { const o = fight.f[1 - p.side]; if (e.i < last) { splash(o.x, 1.2, o.z, 9, 1.3); for (let i = 0; i < 2; i++) sprite('arc', 0x0d1016, o.x + rand(-1, 1), 1.3, o.z + 0.7, rand(4, 6), 0.4, { rot: rand(0, 6), solid: true, turn: rand(-3, 3) }); } else { splash(o.x, 1.4, o.z, 46, 1.8); sprite('glow', 0xffffff, o.x, 1.4, o.z + 0.5, 15, 0.35); ring(0xffffff, o.x, o.z, 14, 0.6); shake = calm ? 0 : 0.5; noise(0.7, 0.6, 800); } }
    return;
  }
  if (id === 'thread') {
    const o = fight.f[1 - p.side];
    if (m === 's1') { const d = Math.min(6.5, Math.max(1, (o.x - p.x) * f)); for (let i = -1; i < 2; i++) sprite('glow', i ? 0xff4f86 : 0xffffff, p.x + f * d / 2, 1.1 + i * 0.12, p.z + 0.3, d * 1.15, 0.35, { sy: 0.02 }); noise(0.2, 0.2, 4500, 'bandpass'); }
    if (m === 's1b') { threads(o.x, 1.2 + o.y, o.z, e.i ? 12 : 5, 4); if (e.i) ring(0xff4f86, o.x, o.z, 5); }
    if (m === 'ult') { threads(o.x, 1.4 + o.y, o.z, e.i === last ? 26 : 12, e.i === last ? 13 : 8); if (e.i === last) { sprite('glow', 0xff4f86, o.x, 1.4, o.z + 0.5, 13, 0.4); ring(0xffb0c8, o.x, o.z, 13, 0.6); shake = calm ? 0 : 0.5; noise(0.6, 0.5, 3600, 'bandpass'); } }
    return;
  }
  if (id === 'flame') {
    if (m === 's1') { flame(p.x + f, 1, p.z, 7); slash(p, h, 0xff7a1a, 3.6, rand(-0.6, 0.6)); }
    if (m === 's2') { for (let i = 0; i < 16; i++) sprite('glow', pick([0xff3a10, 0xff8a1a, 0xffd050]), p.x + f * 0.9 + rand(-0.6, 0.6), rand(0, 1.5), p.z + rand(-0.3, 0.3), rand(1, 2), rand(0.35, 0.7), { v: [0, rand(4, 11)] }); ring(0xff7a1a, p.x + f, p.z, 5); }
    if (m === 'ult') { if (e.i < last) { flame(p.x + f, 1, p.z, 9, 6); slash(p, h, 0xff9a2a, 4.4, rand(-1, 1)); } else { wolf(p); flame(p.x + f * 0.5, 1.2, p.z - 0.5, 18, 9); ring(0xff5a2a, p.x + f * 2, p.z, 12, 0.6); shake = calm ? 0 : 0.5; noise(0.6, 0.8, 1100); tone(0.35, 0.7, 260, 60, 'sawtooth'); } }
  } else if (id === 'frost') {
    if (m === 's1b') { slash(p, h, 0xbff2ff, 4, 0.8); shards(p.x + f, 1, p.z, 9, 6); }
    if (m === 's2') {
      const at = p.x + f * (1.1 + e.i * 1.7);
      for (let i = 0; i < 3; i++) { const q = solid(spikeGeo, new THREE.MeshLambertMaterial({ color: pick([0xbff2ff, 0x7fdcff]), emissive: 0x1f6f9a, transparent: true, opacity: 0.92 }), at + (i - 1) * 0.42, -1.2, p.z + rand(-0.4, 0.4), 0.75, (z, k) => { q.position.y = -1.2 + Math.min(1, (1 - k) * 7) * (1.9 + (i === 1 ? 0.5 : 0)); q.material.opacity = Math.min(0.92, k * 3); }); q.rotation.z = (1 - i) * 0.25; }
      noise(0.16, 0.2, 4200, 'highpass');
    }
    if (m === 'ult') { if (!e.i) { ring(0x9ff0ff, p.x, p.z, 17, 0.9); ring(0xffffff, p.x, p.z, 11, 0.7); for (let i = 0; i < 26; i++) sprite('glow', 0xbff2ff, p.x + rand(-7, 7), rand(0, 4), p.z + rand(-2.5, 2.5), rand(0.3, 0.9), rand(0.6, 1.2), { v: [0, rand(0.5, 2)] }); noise(0.3, 0.9, 5200, 'highpass'); } else { const o = fight.f[1 - p.side]; shards(o.x, 1.2 + o.y, o.z, 42, 12); ring(0xdffaff, o.x, o.z, 14, 0.6); sprite('glow', 0xffffff, o.x, 1.4, o.z + 0.5, 12, 0.35); shake = calm ? 0 : 0.5; noise(0.6, 0.6, 3000, 'bandpass'); } }
  } else if (id === 'thunder') {
    if (m === 's1' || m === 's1b') { ring(0xffd23f, p.x, p.z, 9, 0.5); ring(0xffffff, p.x, p.z, 6, 0.35); for (let i = 0; i < 5; i++) bolt(p.x + Math.cos(i * 1.3) * 2.6, p.z + Math.sin(i * 1.3) * 1.5, 0.35); tone(0.5, 0.4, 110, 38); shake = calm ? 0 : 0.35; }
    if (m === 's2') { slash(p, h, 0xffe066, 3.8, 0); for (let i = 0; i < 3; i++) bolt(p.x - f * i * 0.8, p.z + rand(-0.5, 0.5), 0.28); }
    if (m === 'ult') { const o = fight.f[1 - p.side]; bolt(o.x, o.z, e.i === last ? 1.5 : 1); for (let i = 0; i < (e.i === last ? 7 : 3); i++) bolt(p.x + rand(-8, 8), rand(-3, 2), rand(0.6, 1)); sprite('glow', 0xfff3b0, o.x, 2, o.z + 0.5, 16, 0.25); shake = calm ? 0 : 0.5; noise(0.7, 0.7, 1400); tone(0.5, 0.6, 90, 32); }
  } else {
    if (m === 's2') { slash(p, h, 0xd9a0ff, 4, e.i ? 0.9 : -0.7); moths(p.x + f, 1.2, p.z, 5); }
    if (m === 'ult') { const o = fight.f[1 - p.side]; if (e.i < last) { for (let i = 0; i < 2; i++) sprite('arc', pick([0xc77dff, 0xffffff, 0x8a3dff]), o.x + rand(-0.7, 0.7), 1.2 + o.y + rand(-0.4, 0.5), o.z + 0.7, rand(3.2, 5), 0.2, { rot: rand(0, 6.3), turn: rand(-9, 9) }); moths(o.x, 1.2, o.z, 5); } else { sprite('glow', 0xc77dff, o.x, 1.3, o.z + 0.5, 11, 0.4); for (const r of [0.75, -0.75]) sprite('glow', 0xffffff, o.x, 1.3, o.z + 0.8, 13, 0.28, { sy: 0.035, rot: r }); moths(o.x, 1.3, o.z, 34); shake = calm ? 0 : 0.5; noise(0.5, 0.5, 3400, 'bandpass'); } }
  }
}

// ---------- 界面 ----------
const SK = ['a', 's1', 's2', 'dodge', 'ult', 'scroll', 'beast'];
const nameOf = (p, k) => ({ a: '普攻', dodge: '替身', ult: '奥义', scroll: p.scroll.name, beast: p.beast.name }[k] || (p[k === 's1' ? 'f1' : 'f2'] > 0 && p.c[k].next ? p.c[k].next.name : p.c[k].name));
function buildHud() {
  fight.f.forEach((p, i) => {
    const marks = fight.team ? fight.teams[i].map((t, n) => `<span class="dot ${n < fight.idx[i] ? 'out' : ''}" style="background:${CHARS[t.char].color}"></span>`).join('') : mode === 'train' ? '' : '<span class="win"></span>'.repeat(fight.need);
    document.querySelectorAll('.side')[i].innerHTML = `<div class="nm"><span>${p.c.name}</span><small>${mode === 'duo' ? `玩家${i ? '二' : '一'}` : i ? (mode === 'train' ? '木桩' : '电脑') : '你'}</small>${marks}</div><div class="hp"><i></i><i></i></div><div class="en">${'<b><i></i></b>'.repeat(4)}</div><div class="subcd"></div><div class="body"></div>`;
    const l = binds[layout()][i];
    $('p' + i).innerHTML = l ? SK.map((k) => `<div class="sk" data-k="${k}"><kbd>${keyLabel(l[k])}</kbd><span>${nameOf(p, k)}</span><i></i></div>`).join('') : '';
    $('c' + i).style.opacity = 0;
  });
  $('p1').classList.toggle('two', mode === 'duo'); $('p0').classList.toggle('two', mode === 'duo');
  for (const b of document.querySelectorAll('.tb')) b.innerHTML = `<span>${nameOf(fight.f[0], b.dataset.k)}</span><i></i>`;
}
const setText = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
function hud(dt) {
  setText($('clock'), fight.train ? '∞' : String(Math.ceil(fight.time)));
  sayFor -= dt; if (sayFor <= 0) setText($('say'), '');
  const sides = document.querySelectorAll('.side');
  fight.f.forEach((p, i) => {
    const s = sides[i], r = p.hp / p.maxHp, bar = s.querySelector('.hp');
    if (p.state === 'free' || p.state === 'down' || p.state === 'ko') shownHp[i] += (r - shownHp[i]) * ease(5, dt);
    shownHp[i] = Math.max(shownHp[i], r);
    bar.children[0].style.transform = `scaleX(${shownHp[i]})`; bar.children[1].style.transform = `scaleX(${r})`;
    bar.classList.toggle('low', r < 0.25);
    const g = ['stun', 'air', 'grab', 'down'].includes(p.state) ? guard(p) : 0;
    bar.classList.toggle('yellow', g === 1); bar.classList.toggle('red', g === 2);
    const tag = ['stun', 'air', 'grab', 'down', 'rise', 'ko'].includes(p.state) ? '' : ['', '技能体', '霸体', '金刚体'][bodyOf(p)] || (p.state === 'move' ? '普攻体' : ''), b = s.querySelector('.body');
    setText(b, tag); b.dataset.t = tag;
    setText(s.querySelector('.subcd'), p.subCd > 0 ? `替身 ${Math.ceil(p.subCd)} 秒` : p.energy < BEAN ? '没有豆，不能替身' : '替身就绪');
    s.querySelectorAll('.win').forEach((w, n) => w.classList.toggle('on', p.wins > n));
    const full = p.energy >= MAX_ENERGY, en = s.querySelector('.en');
    en.classList.toggle('full', full);
    [...en.children].forEach((b, n) => { b.firstElementChild.style.width = `${Math.max(0, Math.min(1, p.energy / BEAN - n)) * 100}%`; });
    comboFor[i] -= dt; if (comboFor[i] <= 0) $('c' + i).style.opacity = 0;
    const wait = { a: 0, s1: p.cd1 / p.c.s1.cd, s2: p.cd2 / p.c.s2.cd, dodge: p.subCd > 0 ? p.subCd / SUB_CD : p.energy < BEAN ? 1 : 0, ult: 1 - p.energy / MAX_ENERGY, scroll: p.cdS / p.scroll.cd, beast: p.cdB / p.beast.cd };
    if (p.f1 > 0) wait.s1 = 0;
    if (p.f2 > 0) wait.s2 = 0;
    const els = [...$('p' + i).children].concat(i ? [] : [...document.querySelectorAll('.tb')]);
    for (const e of els) {
      const k = e.dataset.k, cover = e.querySelector('i');
      if (cover) cover.style.transform = `scaleY(${wait[k]})`;
      setText(e.querySelector('span'), nameOf(p, k));
      if (k === 's1' || k === 's2') e.classList.toggle('next', p[k === 's1' ? 'f1' : 'f2'] > 0);
      if (k === 'ult') e.classList.toggle('hot', full);
    }
  });
}
const MODES = [['cpu', '打电脑'], ['duo', '双人'], ['ladder', '闯关'], ['train', '训练场']];
function menuText() {
  const solo = mode === 'ladder' || mode === 'train';
  for (const i of [0, 1]) {
    const hide = i && mode === 'ladder', c = CHARS[squads[i][slots[i]]], sc = SCROLLS[scrolls[i]], be = BEASTS[beasts[i]];
    $('k' + i).style.visibility = hide ? 'hidden' : '';
    const label = i ? (mode === 'duo' ? '玩家二' : mode === 'train' ? '木桩' : '电脑') : mode === 'duo' ? '玩家一' : '你';
    $('k' + i).innerHTML = `<p>${label}${team && !solo ? squads[i].map((n, k) => `<button class="slot ${k === slots[i] ? 'on' : ''}" data-slot="${k}" style="--c:${CHARS[n].color}">${CHARS[n].name}</button>`).join('') : ''}</p>
      <div class="grid">${CHARS.map((q, n) => { const at = team && !solo ? squads[i].indexOf(n) : squads[i][0] === n ? 0 : -1; return `<button style="--c:${q.color}" data-n="${n}" class="${at >= 0 ? 'on' : ''}"><b>${q.name}</b><small>${q.type}</small></button>`; }).join('')}</div>
      <div class="info"><b>${c.name}</b>　${c.title}<br>${c.text}<br><span>${c.s1.name}${c.s1.next ? ` → ${c.s1.next.name}` : ''}　${c.s2.name}${c.s2.next ? ` → ${c.s2.next.name}` : ''}　奥义 ${c.ult.name}</span></div>
      <div class="gear"><button data-gear="scroll"><small>秘卷</small><b>${sc.name}</b><span>${sc.text}</span></button><button data-gear="beast"><small>通灵</small><b>${be.name}</b><span>${be.text}</span></button></div>`;
  }
  $('modes').innerHTML = MODES.filter(([m]) => !(touch && m === 'duo')).map(([m, t]) => `<button data-m="${m}" class="${m === mode ? 'on' : ''}">${t}</button>`).join('');
  $('fmt').style.display = solo ? 'none' : ''; $('fmt').textContent = team ? '三人车轮战' : '单挑，三局两胜';
  $('lvl').style.display = mode === 'cpu' ? '' : 'none';
  $('lvl').textContent = `难度：${['简单', '普通', '困难'][level]}`;
  $('np').style.display = mode === 'duo' ? '' : 'none';
  $('np').textContent = `小键盘：${numpad ? '有' : '没有'}`;
  $('snd').textContent = `声音：${sound ? '开' : '关'}`;
  $('kb').style.display = touch ? 'none' : '';
  const line = (m) => `${['up', 'left', 'down', 'right'].map((k) => keyLabel(m[k])).join('')} 移动　${keyLabel(m.a)} 普攻　${keyLabel(m.s1)} ${keyLabel(m.s2)} 技能　${keyLabel(m.ult)} 奥义　${keyLabel(m.dodge)} 替身/闪避　${keyLabel(m.scroll)} 秘卷　${keyLabel(m.beast)} 通灵`;
  const l = binds[layout()];
  $('help').innerHTML = touch ? '左边摇杆移动，右边按钮出招。横着拿手机更好打。挨打时按替身可以逃走。'
    : l.length > 1 ? `玩家一：${line(l[0])}<br>玩家二：${line(l[1])}` : `${line(l[0])}　Esc 暂停`;
}

// ---------- 改按键 ----------
let waiting = null; // 正在等玩家按下新键：[玩家, 动作]
function drawKeys() {
  const l = binds[layout()];
  $('klist').innerHTML = l.map((m, i) => `<div><h3>${l.length > 1 ? `玩家${i ? '二' : '一'}` : '你的按键'}</h3>${Object.keys(KEYNAMES).map((k) => `<button data-i="${i}" data-k="${k}" class="${waiting && waiting[0] === i && waiting[1] === k ? 'on' : ''}"><span>${KEYNAMES[k]}</span><b>${waiting && waiting[0] === i && waiting[1] === k ? '按一个键' : keyLabel(m[k])}</b></button>`).join('')}</div>`).join('');
}
function catchKey(e) {
  if (e.code === 'Escape') { if (waiting) { waiting = null; drawKeys(); } else closeKeys(); e.preventDefault(); return; }
  if (!waiting) return;
  e.preventDefault();
  if (!e.code || /^(Meta|F\d|Tab|CapsLock|NumLock)/.test(e.code)) return;
  const l = binds[layout()], [i, k] = waiting, old = l[i][k];
  l.forEach((m) => { for (const n in m) if (m[n] === e.code) m[n] = old; }); // 键已被占用，就互换
  l[i][k] = e.code;
  waiting = null;
  store.set('keys', JSON.stringify(binds)); drawKeys();
}
function closeKeys() { waiting = null; setState('menu'); menuText(); }

function moveCamera(dt) {
  let x = 0, y = 1.55, d = 11.5, look = 1.25;
  const narrow = Math.max(1, 1.5 / camera.aspect);
  if (state === 'menu' || state === 'keys') { x = 0; d = 8.6 * Math.max(1, 1.25 / camera.aspect); y = 1.7; look = 1.05; } else {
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

const show = [0, 1].map((side) => ({ side, c: null, x: side ? 1.35 : -1.35, y: 0, z: 0, vx: 0, face: side ? -1 : 1, prot: 0, superFor: 0, state: 'free', moving: 0, inv: 0, freeze: false, t: 0 }));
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
  drawShots(dt); drawZones(); runFx(dt); drawPetals(dt, time);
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
  if (state === 'keys') { catchKey(e); return; }
  if (e.code === 'Escape' && !e.repeat) { if (state === 'fight') pause(); else if (state === 'pause') resume(); return; }
  if (state === 'menu' && e.code === 'Enter' && e.target.tagName !== 'BUTTON') { begin(); return; }
  if (e.metaKey || e.altKey || (e.ctrlKey && !e.code.startsWith('Control') && state !== 'fight')) return;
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
for (const i of [0, 1]) $('k' + i).addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.gear === 'scroll') scrolls[i] = (scrolls[i] + 1) % SCROLLS.length;
  else if (b.dataset.gear === 'beast') beasts[i] = (beasts[i] + 1) % BEASTS.length;
  else if (b.dataset.slot) slots[i] = Number(b.dataset.slot);
  else { // 选忍者。车轮战里同一个人不能选两次，选重复就互换位置
    const n = Number(b.dataset.n), solo = !team || mode === 'ladder' || mode === 'train', at = solo ? 0 : slots[i], dup = squads[i].indexOf(n);
    if (dup >= 0) squads[i][dup] = squads[i][at];
    squads[i][at] = n;
    setHero(i, n);
    if (!solo) slots[i] = (at + 1) % 3;
  }
  if (b.dataset.slot) setHero(i, squads[i][slots[i]]);
  store.set('pick', JSON.stringify({ squads, scrolls, beasts })); menuText();
});
$('modes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; ladder = null; slots = [0, 0]; store.set('mode', mode); [0, 1].forEach((i) => setHero(i, squads[i][0])); menuText(); });
$('fmt').addEventListener('click', () => { team = !team; slots = [0, 0]; store.set('team', team ? 'yes' : 'no'); menuText(); });
$('lvl').addEventListener('click', () => { level = (level + 1) % 3; store.set('level', level); menuText(); });
$('kb').addEventListener('click', () => { waiting = null; setState('keys'); drawKeys(); });
$('klist').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; waiting = [Number(b.dataset.i), b.dataset.k]; b.blur(); drawKeys(); });
$('kdef').addEventListener('click', () => { binds[layout()] = copyKeys()[layout()]; waiting = null; store.set('keys', JSON.stringify(binds)); drawKeys(); });
$('kok').addEventListener('click', closeKeys);
$('np').addEventListener('click', () => { numpad = !numpad; store.set('numpad', numpad ? 'yes' : 'no'); menuText(); });
$('snd').addEventListener('click', toggleSound);
$('go').addEventListener('click', begin);
$('cont').addEventListener('click', resume);
$('quit').addEventListener('click', () => { ladder = null; toMenu(); });
addEventListener('error', (e) => { fight = null; setState('menu'); $('res').textContent = `游戏出错了，请把这行字发给 Claude：${e.message}（第 ${e.lineno} 行）`; });

// 供自动测试使用
window.moon = { get fight() { return fight; }, get state() { return state; }, get fx() { return fx.length; }, get info() { return renderer.info; }, auto(a, b) { brains = [createBrain(a), createBrain(b)]; }, pick(a, b, sc = 0, be = 0) { squads = [[a, (a + 1) % 8, (a + 2) % 8], [b, (b + 1) % 8, (b + 2) % 8]]; scrolls = [sc, sc]; beasts = [be, be]; }, mode(m, t) { mode = m; team = Boolean(t); ladder = null; menuText(); }, go: begin, stage(i) { setStage(STAGES[i]); }, tick };

try { // 上次的选择
  const v = JSON.parse(store.get('pick'));
  const ok = (l, n, size) => Array.isArray(l) && l.length === size && l.every((x) => Number.isInteger(x) && x >= 0 && x < n);
  if (v && v.squads.length === 2 && v.squads.every((q) => ok(q, CHARS.length, 3)) && ok(v.scrolls, SCROLLS.length, 2) && ok(v.beasts, BEASTS.length, 2)) ({ squads, scrolls, beasts } = v);
} catch (e) { /* 第一次玩，用默认 */ }
if (!MODES.some(([m]) => m === mode) || (touch && mode === 'duo')) mode = 'cpu';
if (!(level >= 0 && level <= 2)) level = 1;
setHero(0, squads[0][0]); setHero(1, squads[1][0]);
menuText(); setState('menu');
requestAnimationFrame(frame);
}
