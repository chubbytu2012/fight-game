// 运行：node test.js
// 让电脑互相打很多场，检查规则有没有漏洞，角色强弱是否接近。
const assert = require('node:assert');
const L = require('./logic.js');
const DT = 1 / 60;

function match(a, b, la, lb) {
  const g = L.createFight(a, b), brains = [L.createBrain(la), L.createBrain(lb)], seen = {};
  let steps = 0, maxCombo = 0, maxTaken = 0;
  while (g.phase !== 'over') {
    assert.ok(++steps < 60 * 60 * 8, '比赛没有结束');
    for (const e of L.stepFight(g, [0, 1].map((i) => L.think(brains[i], g, i, DT)), DT)) {
      seen[e.type] = (seen[e.type] || 0) + 1;
      if (e.type === 'hit') maxCombo = Math.max(maxCombo, e.combo);
    }
    for (const p of g.f) {
      assert.ok(Math.abs(p.x) <= L.ARENA.x && Math.abs(p.z) <= L.ARENA.z && p.y >= 0, '跑出场地');
      assert.ok(p.hp >= 0 && p.energy >= 0 && p.energy <= L.MAX_ENERGY && p.subs >= 0 && p.subs <= L.MAX_SUBS);
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.hp + p.energy));
      maxTaken = Math.max(maxTaken, p.taken);
    }
  }
  return { winner: g.winner, seen, maxCombo, maxTaken, secs: steps / 60 };
}

// 每招都能打中站着不动的对手
L.CHARS.forEach((c, i) => {
  for (const k of ['a', 's1', 's2', 'ult']) {
    const g = L.createFight(i, 0);
    g.phase = 'fight';
    g.f[0].x = -1; g.f[1].x = 0.8; g.f[0].energy = L.MAX_ENERGY;
    const before = g.f[1].hp;
    for (let n = 0; n < 260; n++) L.stepFight(g, [{ x: 0, z: 0, [k]: n === 0 }, { x: 0, z: 0 }], DT);
    assert.ok(g.f[1].hp < before, `${c.name} 的 ${k} 打不中`);
  }
});

// 替身：挨打时能逃走，并且消耗一次
{
  const g = L.createFight(0, 1);
  g.phase = 'fight'; g.f[0].x = -1; g.f[1].x = 0.8;
  let used = false;
  for (let n = 0; n < 60; n++) {
    const ev = L.stepFight(g, [{ x: 0, z: 0, a: true }, { x: 0, z: 0, dodge: g.f[1].state === 'stun' }], DT);
    used = used || ev.some((e) => e.type === 'sub');
  }
  assert.ok(used && g.f[1].subs < L.MAX_SUBS);
}

const wins = L.CHARS.map(() => [0, 0]), all = {};
let secs = 0, games = 0, combo = 0, taken = 0;
for (let n = 0; n < 40; n++) {
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    if (a === b) continue;
    const r = match(a, b, 2, 2);
    games++; secs += r.secs; combo = Math.max(combo, r.maxCombo); taken = Math.max(taken, r.maxTaken);
    for (const k in r.seen) all[k] = (all[k] || 0) + r.seen[k];
    if (r.winner < 2) { wins[r.winner ? b : a][0]++; wins[r.winner ? a : b][1]++; }
  }
}
const rate = wins.map(([w, l]) => w / (w + l));
L.CHARS.forEach((c, i) => console.log(`${c.name} 胜率 ${Math.round(rate[i] * 100)}%`));
console.log(`${games} 场，平均 ${Math.round(secs / games)} 秒，最长 ${combo} 连击，一套最多 ${taken} 血`, all);
assert.ok(rate.every((r) => r > 0.36 && r < 0.64), '角色强弱差太多');

// 难度要有区别
for (const [hi, lo] of [[1, 0], [2, 1]]) {
  let w = 0;
  for (let n = 0; n < 60; n++) if (match(n % 4, (n + 1) % 4, hi, lo).winner === 0) w++;
  console.log(`难度 ${hi} 对 ${lo}：赢 ${w}/60`);
  assert.ok(w > 38);
}
console.log('全部通过');
