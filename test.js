// 运行：node test.js
// 检查连招能不能接上、每条规则对不对，再让电脑互相打很多场，看强弱是否接近。
const assert = require('node:assert');
const L = require('./logic.js');
const DT = 1 / 60, N = L.CHARS.length, NONE = { x: 0, z: 0 };
const one = (char, scroll = 0, beast = 0) => [{ char, scroll, beast }];
const index = (list, id) => list.findIndex((x) => x.id === id);

function setup(a, b, dist, energy = 200) {
  const g = L.createFight(a, b);
  g.phase = 'fight';
  Object.assign(g.f[0], { x: -dist / 2, energy }); Object.assign(g.f[1], { x: dist / 2, hp: 1e5, maxHp: 1e5 });
  return g;
}

// 1. 普攻接普攻：不管按得快慢、站得远近，一整套都要打完，并且打飞后还能再接一套
for (let c = 0; c < N; c++) {
  const len = L.CHARS[c].atk.length;
  for (const gap of [1, 4, 7, 10, 13, 16, 19]) for (const dist of [1, 1.8, 2.6]) for (const dz of [0, 0.8]) for (let phase = 0; phase < gap; phase += 3) {
    const g = setup(one(c), one(4), dist);
    g.f[1].z = dz;
    let moves = 0, hit = false, any = false;
    for (let i = 0; i < 400 && moves < len * 2; i++) {
      for (const e of L.stepFight(g, [{ x: 0, z: 0, a: i >= phase && (i - phase) % gap === 0 }, NONE], DT)) {
        if (e.type === 'hit') hit = any = true;
        if (e.type === 'move' && e.who === 0) { if (moves) assert.ok(hit, `${L.CHARS[c].name} 第 ${moves} 下普攻落空（间隔 ${gap}，距离 ${dist}）`); moves++; hit = false; }
      }
      assert.ok(!any || !['free', 'rise'].includes(g.f[1].state), `${L.CHARS[c].name} 普攻断了：第 ${moves} 下之后（间隔 ${gap}，距离 ${dist}）`);
    }
    assert.ok(moves >= len * 2);
  }
}
console.log('普攻连招：八名忍者，各种手速和距离都能接满两套');

// 2. 每个技能、二段、秘卷、通灵都能打中
for (let c = 0; c < N; c++) for (const k of ['s1', 's2', 'ult']) {
  const g = setup(one(c), one(0), k === 'ult' || !L.CHARS[c][k].ai[0] ? 1.8 : 3, 400);
  let hits = 0, second = 0;
  for (let i = 0; i < 260; i++) for (const e of L.stepFight(g, [{ x: 0, z: 0, [k]: i === 0 || i % 12 === 0 }, NONE], DT)) { if (e.type === 'hit') hits++; if (e.type === 'move' && e.move === k + 'b') second++; }
  assert.ok(hits, `${L.CHARS[c].name} ${k} 打不中`);
  assert.strictEqual(second > 0, Boolean(L.CHARS[c][k].next), `${L.CHARS[c].name} ${k} 二段`);
}
L.SCROLLS.concat(L.BEASTS).forEach((it) => {
  if (!it.zones) return;
  const s = L.SCROLLS.indexOf(it), b = L.BEASTS.indexOf(it), g = setup(one(0, Math.max(0, s), Math.max(0, b)), one(0), 2);
  let hits = 0;
  for (let i = 0; i < 200; i++) hits += L.stepFight(g, [{ x: 0, z: 0, [s >= 0 ? 'scroll' : 'beast']: i === 0 }, NONE], DT).filter((e) => e.type === 'hit').length;
  assert.ok(hits, `${it.name} 打不中`);
});

// 3. 强度：普攻打不断技能，抓取能破霸体，金刚体打不断，抓住时不能替身
{
  const clash = (state, h, level) => {
    const g = setup(one(index(L.CHARS, 'rock')), one(index(L.CHARS, 'thunder')), 1.5);
    Object.assign(g.f[1], state);
    g.f[0].state = 'move'; g.f[0].t = 0; g.f[0].move = { kind: level ? 's1' : 'atk0', atk: !level, dur: 0.3, hits: [{ t: 0.02, x: 3, d: 10, z: 2, back: 1, stun: 0.5, kx: 0, ky: 0, ...h }] };
    for (let i = 0; i < 6; i++) L.stepFight(g, [NONE, NONE], DT);
    return ['stun', 'grab', 'air'].includes(g.f[1].state);
  };
  const skill = { state: 'move', t: 0, tags: [], move: { kind: 's1', dur: 2, hits: [] } }, armor = { superFor: 5 }, cast = { state: 'cast', t: 0, item: { zones: [] } };
  assert.deepStrictEqual([clash({}, {}, 0), clash(skill, {}, 0), clash(skill, {}, 1), clash(armor, {}, 1), clash(armor, { grab: 0.5 }, 1), clash(cast, { grab: 0.5 }, 1)], [true, false, true, false, true, false]);
  const g = setup(one(3), one(0), 1.5); // 崩山摔抓住后狂按替身
  for (let i = 0; i < 30; i++) { const s = g.f[1].state; const ev = L.stepFight(g, [{ x: 0, z: 0, s1: i === 0 }, { x: 0, z: 0, dodge: s === 'grab' }], DT); assert.ok(!ev.some((e) => e.type === 'sub')); }
}
// 3b. 普攻体打不过技能体：同时出手，放技能的人不会被打断，普攻的人会挨打
for (let c = 0; c < N; c++) for (const k of ['s1', 's2']) for (let foe = 0; foe < N; foe++) for (const late of [0, 3]) {
  const g = setup(one(foe), one(c), 1.6);
  g.f[1].hp = g.f[1].maxHp = 1e5; g.f[0].hp = g.f[0].maxHp = 1e5;
  let lost = false, seen = false;
  for (let i = 0; i < 70; i++) {
    const ev = L.stepFight(g, [{ x: 0, z: 0, a: i >= late }, { x: 0, z: 0, [k]: i === 0 }], DT);
    if (g.f[1].state === 'move' && g.f[1].move.kind === k) seen = true;
    if (seen && !lost && g.f[1].state === 'move') assert.ok(!['stun', 'air'].includes(g.f[1].state));
    if (ev.some((e) => e.type === 'hit' && e.to === 0)) lost = true;
    if (!lost && seen) assert.ok(g.f[1].state !== 'stun' && g.f[1].state !== 'air', `${L.CHARS[c].name} 的 ${k} 被 ${L.CHARS[foe].name} 的普攻打断了`);
    if (lost) break;
  }
  assert.ok(seen && lost, `${L.CHARS[c].name} 的 ${k} 没压住 ${L.CHARS[foe].name} 的普攻`);
}
console.log('技能体压制普攻体：通过');
// 4. 替身：用掉一颗豆，15 秒内不能再用
{
  const g = setup(one(0), one(1), 1.6);
  let subs = 0;
  for (let i = 0; i < 300; i++) subs += L.stepFight(g, [{ x: 0, z: 0, a: true }, { x: 0, z: 0, dodge: ['stun', 'air'].includes(g.f[1].state) }], DT).filter((e) => e.type === 'sub').length;
  assert.strictEqual(subs, 1);
}
// 5. 不能一套连到死：一直按普攻，对手迟早触发保护起身
for (let c = 0; c < N; c++) {
  const g = L.createFight(one(c), one(1));
  g.phase = 'fight'; g.f[0].x = -0.8; g.f[1].x = 0.8;
  let out = false;
  for (let i = 0; i < 60 * 20 && !out; i++) { L.stepFight(g, [{ x: 0, z: 0, a: true }, NONE], DT); out = g.f[1].state === 'rise'; }
  assert.ok(out && g.f[1].hp > g.f[1].maxHp * 0.3, `${L.CHARS[c].name} 光靠普攻就能连到死，剩 ${g.f[1].hp}`);
}

// 6. 电脑互打
function match(a, b, la, lb, opt) {
  const g = L.createFight(a, b, opt), brains = [L.createBrain(la), L.createBrain(lb)], seen = {};
  let steps = 0, combo = 0, taken = 0;
  while (g.phase !== 'over') {
    assert.ok(++steps < 60 * 60 * 10, '比赛没有结束');
    for (const e of L.stepFight(g, [0, 1].map((i) => L.think(brains[i], g, i, DT)), DT)) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.type === 'hit') combo = Math.max(combo, e.combo); }
    for (const p of g.f) {
      assert.ok(Math.abs(p.x) <= L.ARENA.x && Math.abs(p.z) <= L.ARENA.z && p.y >= 0 && p.hp >= 0 && p.energy >= 0 && p.energy <= L.MAX_ENERGY);
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.hp + p.energy));
      taken = Math.max(taken, p.taken / p.maxHp);
    }
  }
  return { winner: g.winner, seen, combo, taken, secs: steps / 60, rounds: g.round };
}
const rnd = (n) => Math.floor(Math.random() * n), loadout = (c) => one(c, rnd(L.SCROLLS.length), rnd(L.BEASTS.length));
const wins = L.CHARS.map(() => [0, 0]), all = {};
let secs = 0, games = 0, combo = 0, taken = 0;
for (let n = 0; n < (Number(process.argv[2]) || 16); n++) for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
  if (a === b) continue;
  const r = match(loadout(a), loadout(b), 2, 2);
  games++; secs += r.secs; combo = Math.max(combo, r.combo); taken = Math.max(taken, r.taken);
  for (const k in r.seen) all[k] = (all[k] || 0) + r.seen[k];
  if (r.winner < 2) { wins[r.winner ? b : a][0]++; wins[r.winner ? a : b][1]++; }
}
const rate = wins.map(([w, l]) => w / (w + l));
console.log(L.CHARS.map((c, i) => `${c.name}（${c.type}）${Math.round(rate[i] * 100)}%`).join('　'));
console.log(`${games} 场，平均 ${Math.round(secs / games)} 秒，最长 ${combo} 连击，一套最多打掉 ${Math.round(taken * 100)}% 血`);
console.log(Object.entries(all).map(([k, v]) => `${k} ${(v / games).toFixed(1)}`).join('，'));
assert.ok(rate.every((r) => r > 0.38 && r < 0.62), '忍者强弱差太多');

for (const [hi, lo] of [[1, 0], [2, 1]]) {
  let w = 0;
  for (let n = 0; n < 60; n++) if (match(loadout(n % N), loadout((n + 3) % N), hi, lo).winner === 0) w++;
  console.log(`难度 ${hi} 对 ${lo}：赢 ${w}/60`);
  assert.ok(w > 38);
}
for (let n = 0; n < 20; n++) { // 三人车轮战
  const team = () => [0, 1, 2].map(() => loadout(rnd(N))[0]);
  const r = match(team(), team(), 2, 2, { team: true });
  assert.ok(r.rounds >= 2 && r.rounds <= 5);
}
console.log('全部通过');
