'use strict';
// 格斗规则：角色、招式、判定和电脑对手。不涉及画面，所以可以单独测试。
// x 是左右，z 是前后（远近），y 是高度。face 是朝向：1 朝右，-1 朝左。

const ARENA = { x: 11, z: 3.2 };
const MAX_HP = 1000;
const MAX_ENERGY = 300;       // 每 100 一格，满 3 格放奥义
const MAX_SUBS = 2;           // 替身次数
const SUB_TIME = 12;          // 每 12 秒恢复一次替身
const ROUND_TIME = 60;
const COMBO_LIMIT = 400;      // 一套连招打掉这么多血后，对方强制受身，防止被连到死
const GRAVITY = 30;

// 一次判定：t 出手时间，x 往前打多远，z 前后宽度，d 伤害，stun 硬直，kx/ky 击退和击飞
const hit = (t, x, d, more = {}) => ({ t, x, d, z: 1.1, stun: 0.42, kx: 2.5, ky: 0, back: 0.6, ...more });

// 普通攻击四连，所有人共用结构，数值按角色缩放
const chain = (reach, speed, power) => [
  { dur: 0.34, step: 3, hits: [hit(0.1, reach, 32 * power)] },
  { dur: 0.34, step: 3, hits: [hit(0.1, reach, 32 * power)] },
  { dur: 0.42, step: 4, hits: [hit(0.13, reach, 20 * power), hit(0.24, reach, 24 * power)] },
  { dur: 0.56, step: 5, hits: [hit(0.2, reach + 0.3, 58 * power, { kx: 5, ky: 9, stun: 0.6, big: true })] },
].map((m, i) => ({ ...m, kind: 'atk' + i, dur: m.dur / speed, hits: m.hits.map((h) => ({ ...h, t: h.t / speed })) }));

const CHARS = [
  {
    id: 'flame', name: '烈牙', title: '炎狼拳士', color: '#ff5a2a', speed: 6.6, text: '近身爆发，拳拳带火',
    hp: 1030, atk: chain(2.1, 1.12, 1.03),
    s1: { name: '焰爪突', cd: 6, dur: 0.72, dash: [0.14, 0.44, 19], ai: [1.5, 6],
      hits: [hit(0.2, 1.7, 30), hit(0.3, 1.7, 30), hit(0.42, 2, 60, { kx: 7, ky: 6, big: true })] },
    s2: { name: '升炎', cd: 9, dur: 0.8, armor: true, ai: [0, 2.2],
      hits: [hit(0.24, 2.2, 45, { ky: 11, kx: 1, back: 1.5 }), hit(0.4, 2.2, 75, { ky: 9, kx: 2, back: 1.5, big: true })] },
    ult: { name: '狼炎吞天', dur: 1.9, dash: [0.3, 0.72, 20], ai: [0, 7.5],
      hits: [0.4, 0.5, 0.6, 0.7].map((t) => hit(t, 2.6, 32, { z: 1.6, stun: 0.9, kx: 3, back: 1 })).concat([hit(1.15, 5, 190, { z: 2.4, kx: 9, ky: 12, back: 5, big: true })]) },
  },
  {
    id: 'frost', name: '霜铃', title: '冰扇舞姬', color: '#45d4ff', speed: 6.4, text: '远程牵制，扇子会飞回来',
    hp: 1010, atk: chain(2.3, 1.05, 1),
    s1: { name: '回雪扇', cd: 6, dur: 0.5, ai: [3, 9],
      shots: [{ t: 0.16, kind: 'fan', v: 13, life: 1.5, r: 0.9, d: 42, stun: 0.5, kx: 1, ky: 0, back: true }] },
    s2: { name: '冰棘阵', cd: 9, dur: 0.75, ai: [1, 6.5],
      hits: [0, 1, 2, 3].map((i) => hit(0.26 + i * 0.07, 2.4 + i * 1.7, 88, { from: 0.2 + i * 1.7, ky: 11, kx: 1, back: 0, once: 'ice', big: true })) },
    ult: { name: '万里霜天', dur: 2, ai: [0, 6.5],
      hits: [hit(0.35, 6.8, 60, { z: 4, back: 6.8, stun: 1.6, kx: 0, freeze: true }), hit(1.35, 7.5, 255, { z: 4, back: 7.5, kx: 9, ky: 11, big: true })] },
  },
  {
    id: 'thunder', name: '雷藏', title: '雷鼓力士', color: '#ffc928', speed: 5.5, text: '血厚力大，出招不怕打断',
    hp: 1060, atk: chain(2.2, 0.88, 1.06),
    s1: { name: '震地鼓', cd: 7, dur: 0.8, armor: true, ai: [0, 3],
      hits: [hit(0.34, 3.3, 74, { back: 3.5, z: 2.6, stun: 0.95, kx: 1, big: true })] },
    s2: { name: '蛮雷冲', cd: 9, dur: 0.95, armor: true, dash: [0.22, 0.66, 17], ai: [2, 7.5],
      hits: [hit(0.34, 1.9, 34, { stun: 0.6, kx: 12 }), hit(0.62, 2.4, 64, { kx: 10, ky: 8, big: true })] },
    ult: { name: '天雷落', dur: 2, ai: [0, 8],
      hits: [hit(0.45, 9, 50, { z: 4, back: 9, stun: 1.1, kx: 0 }), hit(0.85, 9, 70, { z: 4, back: 9, stun: 0.9, kx: 0 }), hit(1.3, 9, 190, { z: 4, back: 9, kx: 6, ky: 13, big: true })] },
  },
  {
    id: 'shade', name: '影蝶', title: '无面刺客', color: '#c77dff', speed: 7.4, text: '速度最快，神出鬼没',
    hp: 920, atk: chain(2, 1.2, 0.88),
    s1: { name: '蝶影镖', cd: 5, dur: 0.42, ai: [3, 10],
      shots: [-1, 0, 1].map((i) => ({ t: 0.13, kind: 'dart', v: 18, vz: i * 3.2, life: 0.9, r: 0.65, d: 34, stun: 0.45, kx: 3, ky: 0 })) },
    s2: { name: '瞬身斩', cd: 8, dur: 0.62, warp: 0.2, ai: [2, 10], safe: [0.05, 0.28],
      hits: [hit(0.3, 2.3, 42, { back: 1.4 }), hit(0.42, 2.4, 62, { back: 1.4, kx: 4, ky: 9, big: true })] },
    ult: { name: '千蝶乱舞', dur: 2, warp: 0.3, ai: [0, 9],
      hits: [0.38, 0.5, 0.62, 0.74, 0.86, 0.98, 1.1].map((t) => hit(t, 3.4, 20, { z: 2, back: 3.4, stun: 0.7, kx: 0.5 })).concat([hit(1.4, 4, 175, { z: 2.4, back: 4, kx: 9, ky: 11, big: true })]) },
  },
];
for (const c of CHARS) { c.s1.kind = 's1'; c.s2.kind = 's2'; c.ult.kind = 'ult'; }

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function createFighter(index, side) {
  const c = CHARS[index], hp = c.hp || MAX_HP;
  return {
    char: index, c, side, maxHp: hp, hp, energy: 0, wins: 0,
    x: side ? 4 : -4, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: side ? -1 : 1,
    state: 'free', t: 0, move: null, chain: 0, chainFor: 0, done: 0, tags: [], landed: false,
    stun: 0, inv: 0, subs: MAX_SUBS, subFor: 0, cd1: 0, cd2: 0, dashCd: 0, freeze: false,
    taken: 0, comboHits: 0, forced: false, buffer: null, bufferFor: 0, moving: 0,
  };
}
function createFight(a, b) {
  return { f: [createFighter(a, 0), createFighter(b, 1)], shots: [], time: ROUND_TIME, round: 1, phase: 'ready', phaseFor: 1.6, stop: 0, winner: -1, slow: 0, id: 0 };
}
function nextRound(g) {
  const energy = g.f.map((p) => p.energy);
  g.f = g.f.map((p, i) => ({ ...createFighter(p.char, p.side), wins: p.wins, energy: energy[i] }));
  Object.assign(g, { shots: [], time: ROUND_TIME, round: g.round + 1, phase: 'ready', phaseFor: 1.6, winner: -1, stop: 0 });
}

const canAct = (p) => p.state === 'free';
function startMove(g, p, move, ev) {
  const o = g.f[1 - p.side], dx = o.x - p.x;
  if (Math.abs(dx) < 9 && (move.kind !== 'atk0' || Math.abs(dx) < 4)) p.face = dx >= 0 ? 1 : -1; // 出招自动朝向对手
  Object.assign(p, { state: 'move', t: 0, move, done: 0, tags: [], landed: false, vx: 0, vz: 0 });
  ev.push({ type: 'move', who: p.side, move: move.kind, name: move.name });
}

// 受到一次攻击。返回是否打中
function takeHit(g, p, o, h, ev, shot) { // p 出手，o 挨打
  if (o.inv > 0 || o.state === 'ko' || o.state === 'down' || o.forced) return false;
  if (o.state !== 'stun' && o.state !== 'air') { o.taken = 0; o.comboHits = 0; }
  const ult = p.move && p.move.kind === 'ult' && !shot;
  const dmg = Math.max(1, Math.round(h.d * (ult ? 1 : Math.max(0.45, 1 - o.comboHits * 0.05))));
  o.hp = Math.max(0, o.hp - dmg);
  o.taken += dmg; o.comboHits++;
  p.energy = Math.min(MAX_ENERGY, p.energy + (ult ? 0 : dmg * 0.24));
  o.energy = Math.min(MAX_ENERGY, o.energy + dmg * 0.16);
  const dir = shot ? Math.sign(shot.vx) || p.face : (o.x - p.x) * p.face >= -0.3 ? p.face : -p.face;
  const armor = o.state === 'move' && o.move.armor && !ult && o.hp > 0;
  ev.push({ type: 'hit', who: p.side, to: o.side, dmg, x: o.x, y: o.y + 1.2, z: o.z, big: !!h.big, combo: o.comboHits, armor, freeze: !!h.freeze });
  g.stop = Math.max(g.stop, h.big ? 0.11 : 0.05);
  if (armor) return true;
  o.face = -dir;
  o.move = null; o.t = 0; o.freeze = !!h.freeze;
  o.vx = dir * h.kx; o.vz = 0;
  const lift = h.ky || (o.y > 0.05 || o.state === 'air' ? 4.5 : 0); // 已经在空中的，继续浮空
  if (lift || o.hp <= 0) { o.state = 'air'; o.vy = o.hp <= 0 ? Math.max(9, lift) : lift; } else { o.state = 'stun'; o.stun = h.stun; }
  if (o.taken >= COMBO_LIMIT && !ult && o.hp > 0) { o.state = 'air'; o.vy = 8; o.vx = dir * 8; o.forced = true; ev.push({ type: 'escape', who: o.side }); }
  return true;
}

const PRIORITY = ['dodge', 'ult', 's2', 's1', 'a'];
function stepFighter(g, p, input, dt, ev) {
  const o = g.f[1 - p.side];
  p.t += dt;
  for (const k of ['inv', 'cd1', 'cd2', 'dashCd', 'bufferFor', 'chainFor']) p[k] = Math.max(0, p[k] - dt);
  if (p.subs < MAX_SUBS) { p.subFor += dt; if (p.subFor >= SUB_TIME) { p.subs++; p.subFor = 0; } }
  for (const k of PRIORITY) if (input[k]) { p.buffer = k; p.bufferFor = 0.2; break; } // 提前按的键记住 0.2 秒
  const want = p.bufferFor > 0 ? p.buffer : null;
  const used = () => { p.bufferFor = 0; p.buffer = null; };
  p.moving = 0;

  // 替身：挨打时按闪避，留下木桩，瞬移到对手背后
  if (want === 'dodge' && (p.state === 'stun' || p.state === 'air') && p.hp > 0 && p.subs > 0 && !p.forced && !(o.move && o.move.kind === 'ult')) {
    ev.push({ type: 'sub', who: p.side, x: p.x, y: p.y, z: p.z });
    p.subs--;
    const back = o.x - o.face * 1.8;
    Object.assign(p, { x: clamp(back, -ARENA.x, ARENA.x), z: o.z, y: 0, vx: 0, vy: 0, state: 'free', inv: 0.55, taken: 0, comboHits: 0, freeze: false });
    if (Math.abs(p.x - o.x) < 1) p.x = o.x + o.face * 1.8;
    p.face = o.x >= p.x ? 1 : -1;
    used();
    return;
  }

  const begin = () => { // 能不能出招，出哪招
    if (!want) return false;
    if (want === 'ult') { if (p.energy < MAX_ENERGY) return false; p.energy = 0; startMove(g, p, p.c.ult, ev); p.inv = 0.4; g.stop = 0.85; ev.push({ type: 'ult', who: p.side, name: p.c.ult.name }); used(); return true; }
    if (want === 's1' && !p.cd1) { p.cd1 = p.c.s1.cd; startMove(g, p, p.c.s1, ev); used(); return true; }
    if (want === 's2' && !p.cd2) { p.cd2 = p.c.s2.cd; startMove(g, p, p.c.s2, ev); used(); return true; }
    if (want === 'dodge' && !p.dashCd) {
      const l = Math.hypot(input.x, input.z);
      Object.assign(p, { state: 'dash', t: 0, dashCd: 1.1, inv: 0.26, move: null, vx: (l ? input.x / l : -p.face) * 15, vz: (l ? input.z / l : 0) * 9 });
      ev.push({ type: 'dash', who: p.side }); used(); return true;
    }
    return false;
  };

  if (p.state === 'free') {
    if (!begin()) {
      if (want === 'a') { const i = p.chainFor > 0 ? p.chain : 0; startMove(g, p, p.c.atk[i], ev); p.chain = (i + 1) % 4; used(); }
      else {
        const l = Math.hypot(input.x, input.z), k = l > 1 ? 1 / l : 1;
        p.vx = input.x * k * p.c.speed; p.vz = input.z * k * p.c.speed * 0.72;
        p.moving = Math.min(1, l);
        if (Math.abs(input.x) > 0.2) p.face = Math.sign(input.x);
        else if (l < 0.1 && Math.abs(o.x - p.x) > 0.3) p.face = Math.sign(o.x - p.x);
      }
    }
  } else if (p.state === 'dash') {
    if (p.t > 0.24) { p.state = 'free'; p.vx = p.vz = 0; }
  } else if (p.state === 'move') {
    const m = p.move;
    p.vx = m.step && p.t < 0.14 && Math.abs(o.x - p.x) > 1.1 ? p.face * m.step : 0;
    if (m.dash && p.t >= m.dash[0] && p.t <= m.dash[1]) p.vx = p.face * m.dash[2] * (Math.abs(o.x - p.x) < 1.2 ? 0.35 : 1);
    if (m.safe && p.t >= m.safe[0] && p.t <= m.safe[1]) p.inv = Math.max(p.inv, dt * 2);
    const gap = o.z - p.z; // 出招时稍微修正前后位置，更容易打中
    p.vz = p.t < 0.3 && Math.abs(o.x - p.x) < 7 ? clamp(gap * 7, -4, 4) : 0;
    if (m.warp && p.t >= m.warp && !p.tags.includes('warp')) {
      p.tags.push('warp');
      if (Math.abs(o.x - p.x) < 11) {
        ev.push({ type: 'warp', who: p.side, x: p.x, z: p.z });
        const side = o.x - o.face * 1.5;
        p.x = Math.abs(side) > ARENA.x ? o.x + o.face * 1.5 : side;
        p.z = o.z; p.face = o.x >= p.x ? 1 : -1;
      }
    }
    for (const s of m.shots || []) {
      if (p.t >= s.t && p.t - dt < s.t) {
        g.shots.push({ id: ++g.id, kind: s.kind, owner: p.side, s, x: p.x + p.face * 0.9, y: 1.1, z: p.z, vx: p.face * s.v, vz: s.vz || clamp(gap * 1.2, -2.5, 2.5), t: 0, hits: 0, again: 0 });
        ev.push({ type: 'shot', who: p.side, kind: s.kind });
      }
    }
    const hits = m.hits || [];
    hits.forEach((h, i) => { // 每个判定持续 0.07 秒，只打中一次
      if (p.t < h.t || p.t > h.t + 0.07 + dt || p.tags.includes(i) || (h.once && p.tags.includes(h.once))) return;
      if (!p.tags.includes('s' + i)) { p.tags.push('s' + i); ev.push({ type: 'swing', who: p.side, move: m.kind, i, x: p.x, z: p.z, face: p.face }); }
      const dx = (o.x - p.x) * p.face;
      if (dx < (h.from || 0) - h.back - 0.1 || dx > h.x + 0.4 || Math.abs(o.z - p.z) > h.z || o.y > 4.2) return;
      if (takeHit(g, p, o, h, ev)) { p.tags.push(i); if (h.once) p.tags.push(h.once); p.landed = true; }
    });
    const last = hits.length ? hits[hits.length - 1].t : 0.2;
    const atk = m.kind.startsWith('atk');
    if (atk && p.t > last + 0.05 && p.landed && want && want !== 'a' && begin()) return; // 普攻打中后可以直接接技能
    if (atk && want === 'a' && m.kind !== 'atk3' && p.t > m.dur * 0.72) {
      startMove(g, p, p.c.atk[p.chain], ev); p.chain = (p.chain + 1) % 4; used();
    } else if (p.t >= m.dur) {
      p.state = 'free'; p.move = null; p.vx = p.vz = 0;
      p.chainFor = atk && p.chain ? 0.25 : 0;
      if (!atk) p.chain = 0;
    }
  } else if (p.state === 'stun') {
    p.vx *= Math.exp(-7 * dt);
    if (p.t >= p.stun) { p.state = 'free'; p.taken = p.comboHits = 0; p.freeze = false; }
  } else if (p.state === 'air') {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y <= 0 && p.vy < 0) { p.y = 0; p.vy = 0; p.state = p.hp <= 0 ? 'ko' : 'down'; p.t = 0; p.freeze = false; ev.push({ type: 'fall', who: p.side, x: p.x, z: p.z }); }
  } else if (p.state === 'down') {
    p.vx *= Math.exp(-8 * dt);
    if (p.t > 0.5) { p.state = 'free'; p.inv = 0.5; p.taken = p.comboHits = 0; p.forced = false; }
  } else if (p.state === 'ko') p.vx *= Math.exp(-5 * dt);

  p.x = clamp(p.x + p.vx * dt, -ARENA.x, ARENA.x);
  p.z = clamp(p.z + p.vz * dt, -ARENA.z, ARENA.z);
}

function stepShots(g, dt, ev) {
  g.shots = g.shots.filter((s) => {
    const p = g.f[s.owner], o = g.f[1 - s.owner];
    s.t += dt; s.again -= dt;
    if (s.s.back && s.t > s.s.life * 0.45) { // 扇子飞回主人手里
      const dx = p.x - s.x, dz = p.z - s.z, l = Math.hypot(dx, dz) || 1;
      if (!s.home) { s.home = true; s.hits = 0; s.again = 0; }
      s.vx = (dx / l) * s.s.v * 1.15; s.vz = (dz / l) * s.s.v * 1.15;
      if (l < 0.8) return false;
    }
    s.x += s.vx * dt; s.z += s.vz * dt;
    if (!s.hits && Math.abs(o.x - s.x) < s.s.r + 0.3 && Math.abs(o.z - s.z) < s.s.r + 0.2 && o.y < 2.4 && takeHit(g, p, o, s.s, ev, s)) {
      s.hits++;
      if (!s.s.back) return false;
    }
    return s.t < s.s.life * (s.s.back ? 2.2 : 1) && Math.abs(s.x) < ARENA.x + 3;
  });
}

// 整场比赛走一小步。inputs 是两边的按键：{x, z, a, s1, s2, ult, dodge}
const IDLE = { x: 0, z: 0 };
function stepFight(g, inputs, dt) {
  const ev = [];
  if (g.stop > 0) { // 打击停顿，期间按的键也记住
    g.stop -= dt;
    g.f.forEach((p, i) => { for (const k of PRIORITY) if (inputs[i][k]) { p.buffer = k; p.bufferFor = 0.2; break; } });
    return ev;
  }
  if (g.phase === 'ready') {
    g.phaseFor -= dt;
    if (g.phaseFor <= 0) { g.phase = 'fight'; ev.push({ type: 'fight' }); }
    return ev;
  }
  const live = g.phase === 'fight';
  const first = Math.random() < 0.5 ? 0 : 1; // 同时出手时不偏向任何一边
  for (const i of [first, 1 - first]) stepFighter(g, g.f[i], live ? inputs[i] : IDLE, dt, ev);
  stepShots(g, dt, ev);
  const [a, b] = g.f;
  const solid = (p) => p.y < 1 && ['free', 'move', 'stun'].includes(p.state);
  if (solid(a) && solid(b) && Math.abs(a.z - b.z) < 0.7) { // 身体不重叠
    const dx = b.x - a.x, over = 0.95 - Math.abs(dx);
    if (over > 0) { const s = dx >= 0 ? 1 : -1; a.x = clamp(a.x - s * over / 2, -ARENA.x, ARENA.x); b.x = clamp(b.x + s * over / 2, -ARENA.x, ARENA.x); }
  }
  if (live) {
    g.time = Math.max(0, g.time - dt);
    const ko = a.hp <= 0 || b.hp <= 0;
    if (ko || g.time <= 0) {
      const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
      g.winner = ra === rb ? 2 : ra > rb ? 0 : 1; // 2 是平局，双方各得一分
      g.f.forEach((p, i) => { if (g.winner === 2 || g.winner === i) p.wins++; });
      g.phase = 'end'; g.phaseFor = 3; g.shots = [];
      ev.push({ type: 'end', ko, winner: g.winner });
    }
  } else if (g.phase === 'end') {
    g.phaseFor -= dt;
    if (g.phaseFor <= 0) {
      const top = Math.max(a.wins, b.wins);
      if (top >= 2) { g.phase = 'over'; g.winner = a.wins === b.wins ? 2 : a.wins > b.wins ? 0 : 1; ev.push({ type: 'over', winner: g.winner }); } else { nextRound(g); ev.push({ type: 'round' }); }
    }
  }
  return ev;
}

// ---------- 电脑对手 ----------
// think：多久想一次；hit：想进攻的概率；dodge：躲招的概率；sub：挨打时用替身的概率
const LEVELS = [
  { think: 0.42, hit: 0.45, skill: 0.25, dodge: 0.08, sub: 0.1, chain: 0.55 },
  { think: 0.22, hit: 0.75, skill: 0.55, dodge: 0.3, sub: 0.35, chain: 0.85 },
  { think: 0.11, hit: 0.95, skill: 0.85, dodge: 0.6, sub: 0.7, chain: 1 },
];
function createBrain(level) { return { level: LEVELS[level], wait: 0, x: 0, z: 0, wander: 0, sub: 0 }; }
function think(brain, g, side, dt) {
  const p = g.f[side], o = g.f[1 - side], L = brain.level, r = Math.random;
  const out = { x: brain.x, z: brain.z };
  brain.wait -= dt;
  if (brain.wait > 0) return out;
  brain.wait = L.think * (0.7 + r() * 0.6);
  const dx = o.x - p.x, dist = Math.abs(dx), dz = o.z - p.z, toward = Math.sign(dx) || 1;
  brain.x = brain.z = out.x = out.z = 0;
  if (p.state === 'stun' || p.state === 'air') {
    if (o.move && o.move.kind === 'ult') return out;
    if (p.subs && r() < L.sub * (p.comboHits > 2 ? 0.55 : 0.12)) out.dodge = true;
    return out;
  }
  if (p.state === 'move') { // 连招：普攻打中就接下去
    if (p.move.kind.startsWith('atk') && r() < L.chain) {
      if (p.landed && p.energy >= MAX_ENERGY && r() < L.skill) out.ult = true;
      else if (p.landed && p.move.kind === 'atk3' && !p.cd1 && r() < L.skill) out.s1 = true;
      else if (p.landed && p.move.kind !== 'atk0' && !p.cd2 && r() < L.skill * 0.5) out.s2 = true;
      else out.a = true;
    }
    return out;
  }
  const open = o.state !== 'down' && !o.inv && !o.forced && o.state !== 'ko';
  const danger = (o.state === 'move' && dist < 3.5 && Math.abs(dz) < 1.6 && !o.move.kind.startsWith('atk')) || g.shots.some((s) => s.owner !== side && Math.abs(s.x - p.x) < 3.5 && Math.abs(s.z - p.z) < 1.2);
  if (danger && !p.dashCd && r() < L.dodge) { out.dodge = true; out.z = p.z > 0 ? -1 : 1; return out; }
  if (open && Math.abs(dz) < 1.3) {
    const fit = (m) => dist >= m.ai[0] && dist <= m.ai[1];
    if (p.energy >= MAX_ENERGY && fit(p.c.ult) && r() < L.skill * 0.6) { out.ult = true; return out; }
    if (!p.cd1 && fit(p.c.s1) && r() < L.skill * 0.5) { out.s1 = true; return out; }
    if (!p.cd2 && fit(p.c.s2) && r() < L.skill * 0.5) { out.s2 = true; return out; }
    if (dist < 2.2 && Math.abs(dz) < 1 && r() < L.hit) { out.a = true; return out; }
  }
  // 走位
  brain.wander = brain.wander > 0 ? brain.wander - 1 : r() < 0.12 ? 2 : 0;
  if (!open || brain.wander) { brain.x = dist < 4 ? -toward * 0.7 : toward * 0.3; brain.z = r() * 2 - 1; } else {
    brain.x = dist > 1.5 ? toward : 0;
    brain.z = Math.abs(dz) > 0.35 ? clamp(dz * 1.5, -1, 1) : 0;
  }
  out.x = brain.x; out.z = brain.z;
  return out;
}

if (typeof module !== 'undefined') {
  module.exports = { ARENA, MAX_HP, MAX_ENERGY, MAX_SUBS, SUB_TIME, ROUND_TIME, COMBO_LIMIT, CHARS, createFight, stepFight, createBrain, think };
}
