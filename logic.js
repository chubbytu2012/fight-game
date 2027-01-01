'use strict';
// 格斗规则：忍者、招式、秘卷、通灵、判定和电脑对手。不涉及画面，所以可以单独测试。
// x 是左右，z 是前后（远近），y 是高度。face 是朝向：1 朝右，-1 朝左。

const ARENA = { x: 11, z: 3.2 };
const BEAN = 100;             // 一颗豆
const MAX_ENERGY = 400;       // 四颗豆，放奥义全部用掉
const SUB_CD = 15;            // 替身冷却，另外每次消耗一颗豆
const ROUND_TIME = 60;
const GRAVITY = 30;
// 浮空保护：一套连招的伤害占血量多少时变黄、变红。越高掉得越快、受伤越少
const YELLOW = 0.2, RED = 0.38, SWEEP_LIMIT = 0.16;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 一次判定：t 出手时间，x 往前打多远，z 前后宽度，d 伤害，stun 硬直，kx 击退，ky 击飞
// sweep 扫地：能打到倒地的人。grab 抓取：破霸体，抓住期间不能替身
const hit = (t, x, d, more = {}) => ({ t, x, d, z: 1.15, stun: 0.5, kx: 1.2, ky: 0, back: 0.7, ...more });

// ---------- 普攻 ----------
const ATTACKS = {
  jab: (r, p) => ({ dur: 0.3, hits: [hit(0.08, r, 24 * p)] }),
  cross: (r, p) => ({ dur: 0.3, hits: [hit(0.08, r, 24 * p)] }),
  kick: (r, p) => ({ dur: 0.36, hits: [hit(0.1, r, 14 * p), hit(0.18, r, 16 * p)] }),
  sweep: (r, p) => ({ dur: 0.36, hits: [hit(0.11, r, 28 * p, { sweep: true })] }),
  spin: (r, p) => ({ dur: 0.44, hits: [0.1, 0.18, 0.26].map((t) => hit(t, r, 13 * p, { back: 1.2 })) }),
  upper: (r, p) => ({ dur: 0.44, hits: [hit(0.14, r, 34 * p, { ky: 9, kx: 1, stun: 0.6, sweep: true })] }),
  slam: (r, p) => ({ dur: 0.5, hits: [hit(0.17, r + 0.2, 48 * p, { ky: 8.5, kx: 2, big: true, sweep: true })] }),
  throw: (r, p) => ({ dur: 0.62, hits: [hit(0.14, r, 16 * p, { grab: 0.4 }), hit(0.4, r + 0.5, 44 * p, { ky: 9, kx: 1.5, big: true })] }),
};
const chain = (names, reach, speed, power) => names.split(' ').map((n, i) => {
  const m = ATTACKS[n](reach, power);
  return { ...m, kind: 'atk' + i, pose: n, atk: true, dur: m.dur / speed, hits: m.hits.map((h) => ({ ...h, t: h.t / speed, d: Math.round(h.d) })) };
});

// 脱手的范围效果：放出去以后，自己被打断也照样生效
const zone = (t, kind, at, life, hits, more = {}) => ({ t, kind, at, life, hits, ...more });
const area = (t, r, d, more = {}) => ({ t, r, rz: 1.3, d, stun: 0.5, kx: 0.5, ky: 0, ...more });

// ---------- 忍者 ----------
const CHARS = [
  { id: 'flame', type: '体术型', name: '烈牙', title: '炎狼拳士', color: '#ff5a2a', speed: 6.6, hp: 1420, text: '六段普攻，贴身爆发', atk: chain('jab cross kick sweep upper slam', 2.1, 1.14, 1.06),
    s1: { name: '焰爪突', cd: 7, dur: 0.66, dash: [0.12, 0.42, 20], ai: [1.5, 6.5], hits: [hit(0.18, 1.8, 26), hit(0.28, 1.8, 26), hit(0.4, 2, 46, { ky: 9, sweep: true, big: true })] },
    s2: { name: '升炎', cd: 10, dur: 0.72, armor: true, ai: [0, 2.2], hits: [hit(0.2, 2.2, 40, { ky: 10, back: 1.5, sweep: true }), hit(0.34, 2.2, 60, { ky: 9, back: 1.5, big: true })] },
    ult: { name: '狼炎吞天', dur: 1.9, dash: [0.3, 0.72, 20], ai: [0, 7.5], hits: [0.4, 0.5, 0.6, 0.7].map((t) => hit(t, 2.6, 34, { z: 1.8, stun: 0.9, back: 1, sweep: true })).concat([hit(1.15, 5, 260, { z: 2.6, kx: 6, ky: 11, back: 5, big: true, sweep: true })]) } },
  { id: 'shade', type: '体术型', name: '影蝶', title: '无面刺客', color: '#c77dff', speed: 7.5, hp: 1300, text: '七段普攻，速度最快', atk: chain('jab cross jab kick spin sweep slam', 2.1, 1.25, 0.88),
    s1: { name: '蝶影镖', cd: 6, dur: 0.4, ai: [3, 10], shots: [-1, 0, 1].map((i) => ({ t: 0.12, kind: 'dart', v: 18, vz: i * 3.2, life: 0.9, r: 0.65, d: 34, stun: 0.6, kx: 1, ky: 0 })) },
    s2: { name: '瞬身斩', cd: 9, dur: 0.58, warp: 0.18, ai: [2, 10], safe: [0.05, 0.26], hits: [hit(0.28, 2.3, 36, { back: 1.4 }), hit(0.4, 2.4, 52, { back: 1.4, ky: 9, big: true, sweep: true })] },
    ult: { name: '千蝶乱舞', dur: 2, warp: 0.3, ai: [0, 9], hits: [0.38, 0.5, 0.62, 0.74, 0.86, 0.98, 1.1].map((t) => hit(t, 3.4, 24, { z: 2, back: 3.4, stun: 0.7, sweep: true })).concat([hit(1.4, 4, 220, { z: 2.6, back: 4, kx: 6, ky: 11, big: true, sweep: true })]) } },
  { id: 'wind', type: '体术型', name: '青岚', title: '风刃剑客', color: '#3ddc97', speed: 6.9, hp: 1410, text: '五段长剑，打得最远', atk: chain('cross jab spin upper slam', 2.8, 1.08, 1.12),
    s1: { name: '风斩', cd: 6, dur: 0.46, ai: [2.5, 9], shots: [{ t: 0.16, kind: 'wave', v: 15, life: 0.9, r: 1, d: 68, stun: 0.7, kx: 2, ky: 0 }] },
    s2: { name: '旋风连斩', cd: 10, dur: 0.95, armor: true, dash: [0.1, 0.7, 6], ai: [0, 4], hits: [0.16, 0.3, 0.44, 0.58].map((t) => hit(t, 2.2, 20, { back: 2.2, z: 1.5, sweep: true })).concat([hit(0.72, 2.6, 44, { back: 2.2, z: 1.5, ky: 10, big: true, sweep: true })]) },
    ult: { name: '一闪·断空', dur: 1.9, dash: [0.34, 0.5, 46], through: true, ai: [0, 8.5], hits: [hit(0.36, 2, 70, { z: 2.2, back: 2, stun: 1.4, sweep: true }), hit(0.44, 2, 70, { z: 2.2, back: 6, stun: 1.4, sweep: true }), hit(1.2, 11, 260, { z: 5, back: 11, kx: 3, ky: 11, big: true, sweep: true })] } },
  { id: 'rock', type: '体术型', name: '铁山', title: '岩拳武僧', color: '#c98a4b', speed: 5.7, hp: 1460, text: '普攻带抓取，专克霸体', atk: chain('jab cross sweep upper throw', 2.2, 0.95, 1.12),
    s1: { name: '崩山摔', cd: 8, dur: 0.95, armor: true, dash: [0.1, 0.24, 14], ai: [0, 3.4], hits: [hit(0.22, 2, 20, { grab: 0.55 }), hit(0.72, 2.6, 82, { ky: 10, big: true, sweep: true })] },
    s2: { name: '裂地拳', cd: 10, dur: 0.72, ai: [0, 5], hits: [hit(0.26, 5, 84, { z: 1.6, ky: 9.5, big: true, sweep: true })] },
    ult: { name: '万钧·落岳', dur: 2, ai: [0, 6.5], hits: [hit(0.4, 6.5, 60, { z: 3, back: 3, grab: 1 }), hit(1.35, 6.5, 330, { z: 4, back: 6, kx: 3, ky: 12, big: true, sweep: true })] } },

  { id: 'frost', type: '忍术型', name: '霜铃', title: '冰扇舞姬', color: '#45d4ff', speed: 6.4, hp: 1330, text: '扇子会飞回来，冰棘连环', atk: chain('jab cross kick slam', 2.3, 1, 0.9),
    s1: { name: '回雪扇', cd: 7, dur: 0.46, ai: [2.5, 9], shots: [{ t: 0.14, kind: 'fan', v: 13, life: 1.5, r: 0.9, d: 40, stun: 0.65, kx: 0.5, ky: 0, back: true }], next: { name: '踏雪', dur: 0.4, warp: 0.12, safe: [0, 0.3], hits: [hit(0.2, 2.2, 44, { ky: 9, back: 1.4, sweep: true })] } },
    s2: { name: '冰棘阵', cd: 9, dur: 0.66, ai: [1, 6.5], hits: [0, 1, 2, 3].map((i) => hit(0.22 + i * 0.06, 2.4 + i * 1.7, 76, { from: 0.2 + i * 1.7, ky: 10, kx: 0.5, back: 0, once: 'ice', big: true, sweep: true })), next: { name: '碎棘', dur: 0.5, zones: [zone(0.14, 'icebloom', 'target', 0.9, [area(0.1, 1.8, 70, { ky: 9, sweep: true, big: true })])] } },
    ult: { name: '万里霜天', dur: 2, ai: [0, 6.5], hits: [hit(0.35, 6.8, 60, { z: 4, back: 6.8, stun: 1.6, kx: 0, freeze: true, sweep: true }), hit(1.35, 7.5, 320, { z: 4, back: 7.5, kx: 6, ky: 11, big: true, sweep: true })] } },
  { id: 'thunder', type: '忍术型', name: '雷藏', title: '雷鼓力士', color: '#ffc928', speed: 5.6, hp: 1380, text: '技能带霸体，一路冲撞', atk: chain('jab cross upper slam', 2.2, 0.88, 1),
    s1: { name: '震地鼓', cd: 8, dur: 0.66, armor: true, ai: [0, 3], hits: [hit(0.28, 3.3, 52, { back: 3.3, z: 2.4, stun: 0.9, kx: 0.5, big: true })], next: { name: '二重鼓', dur: 0.7, armor: true, hits: [hit(0.26, 3.6, 66, { back: 3.6, z: 2.6, ky: 10, big: true, sweep: true })] } },
    s2: { name: '蛮雷冲', cd: 9, dur: 0.85, armor: true, dash: [0.18, 0.58, 18], ai: [2, 7.5], hits: [hit(0.28, 1.9, 34, { stun: 0.7, kx: 11 }), hit(0.54, 2.4, 58, { kx: 2, ky: 9, big: true, sweep: true })] },
    ult: { name: '天雷落', dur: 2, ai: [0, 8], hits: [hit(0.45, 9, 60, { z: 4, back: 9, stun: 1.1, kx: 0, sweep: true }), hit(0.85, 9, 80, { z: 4, back: 9, stun: 0.9, kx: 0, sweep: true }), hit(1.3, 9, 240, { z: 4, back: 9, kx: 4, ky: 12, big: true, sweep: true })] } },
  { id: 'ink', type: '忍术型', name: '墨尘', title: '水墨画师', color: '#8fa3b8', speed: 6.3, hp: 1300, text: '画出猛兽，还能瞬移到墨里', atk: chain('cross jab sweep slam', 2.5, 1, 0.9),
    s1: { name: '墨虎', cd: 7, dur: 0.5, ai: [2.5, 9.5], shots: [{ t: 0.18, kind: 'tiger', v: 12, life: 1.2, r: 1, d: 52, stun: 0.75, kx: 3, ky: 0 }], next: { name: '墨爆', dur: 0.46, zones: [zone(0.1, 'inkburst', 'target', 0.8, [area(0.1, 1.9, 62, { ky: 10, sweep: true, big: true })])] } },
    s2: { name: '泼墨', cd: 10, dur: 0.5, ai: [1, 9], zones: [zone(0.16, 'inkpool', 'target', 2, [area(0.35, 1.9, 36, { stun: 0.9 }), area(0.8, 1.9, 30, { stun: 0.9 })])], next: { name: '入画', dur: 0.5, warp: 0.1, safe: [0, 0.3], hits: [hit(0.24, 2.5, 52, { back: 1.5, ky: 10, big: true, sweep: true })] } },
    ult: { name: '万象成画', dur: 2, ai: [0, 8], hits: [0.4, 0.6, 0.8, 1].map((t) => hit(t, 9, 32, { z: 4, back: 9, stun: 0.8, kx: 0, sweep: true })).concat([hit(1.35, 9, 250, { z: 4, back: 9, kx: 4, ky: 11, big: true, sweep: true })]) } },
  { id: 'thread', type: '忍术型', name: '绯音', title: '丝线偶师', color: '#ff4f86', speed: 6.5, hp: 1470, text: '远距离抓人，傀儡助攻', atk: chain('jab cross spin slam', 2.4, 1.05, 0.96),
    s1: { name: '牵丝', cd: 9, dur: 0.62, ai: [1, 6.5], hits: [hit(0.2, 6.5, 24, { z: 0.9, grab: 0.55, pull: true })], next: { name: '绞丝', dur: 0.56, hits: [hit(0.16, 2.8, 30), hit(0.3, 2.8, 56, { ky: 10, big: true, sweep: true })] } },
    s2: { name: '傀儡舞', cd: 10, dur: 0.44, ai: [0, 7], zones: [zone(0.14, 'puppet', 'target', 1.3, [0.15, 0.4, 0.65].map((t) => area(t, 1.6, 20, { stun: 0.6, sweep: true })).concat([area(0.95, 1.8, 44, { ky: 9.5, sweep: true, big: true })]))] },
    ult: { name: '千丝缚', dur: 2, ai: [0, 8], hits: [hit(0.4, 8.5, 60, { z: 4, back: 3, grab: 1 }), hit(0.8, 8.5, 60, { z: 4, back: 3, stun: 1, kx: 0 }), hit(1.35, 9, 260, { z: 4, back: 4, kx: 3, ky: 11, big: true, sweep: true })] } },
];
for (const c of CHARS) {
  for (const k of ['s1', 's2', 'ult']) { c[k].kind = k; if (c[k].next) c[k].next.kind = k + 'b'; }
}
const moveOf = (c, kind) => (kind.startsWith('atk') ? c.atk[Number(kind.slice(3))] : kind.endsWith('b') ? c[kind.slice(0, 2)].next : c[kind]);

// ---------- 秘卷 ----------
const SCROLLS = [
  { id: 'bolt', name: '落雷', cd: 18, text: '锁定对手，打出长硬直', ai: [0, 9], zones: [zone(0.1, 'bolt', 'target', 0.7, [area(0.18, 1.3, 50, { stun: 1, big: true })], { range: 9.5 })] },
  { id: 'spike', name: '地龙刺', cd: 15, text: '近身把人顶飞，能扫地', ai: [0, 3.6], zones: [zone(0.08, 'rocks', 2, 0.8, [area(0.1, 2.3, 46, { ky: 11, sweep: true, big: true })])] },
  { id: 'freeze', name: '寒狱', cd: 24, text: '过一会儿才爆发，专抓替身', ai: [0, 4], zones: [zone(0.1, 'freeze', 'self', 1.9, [area(0.85, 3.4, 40, { rz: 2.2, stun: 1.5, freeze: true, sweep: true })])] },
  { id: 'vortex', name: '风涡', cd: 22, text: '把人吸住，连续伤害', ai: [1, 7], zones: [zone(0.1, 'vortex', 3, 1.4, [0.15, 0.4, 0.65, 0.9, 1.15].map((t) => area(t, 1.9, 14, { stun: 0.5, pull: true })), { v: 2.4 })] },
  { id: 'armor', name: '金身', cd: 28, text: '六秒霸体，只怕抓取', self: 'armor', dur: 6 },
  { id: 'heal', name: '回春', cd: 30, text: '慢慢恢复一成血', self: 'heal', dur: 3 },
];
// ---------- 通灵：四象 ----------
const BEASTS = [
  { id: 'dragon', name: '青龙', cd: 25, text: '贯穿全场，冲撞硬直', ai: [0, 11], zones: [zone(0.12, 'dragon', 'self', 1.3, [0.05, 0.25, 0.45, 0.65, 0.85, 1.05].map((t) => area(t, 1.6, 24, { stun: 0.7, kx: 4 })), { v: 17, once: 3 })] },
  { id: 'tiger', name: '白虎', cd: 24, text: '扑到对手身上，击飞', ai: [0, 9], zones: [zone(0.1, 'beast', 'target', 1.1, [area(0.42, 1.9, 74, { ky: 11.5, sweep: true, big: true })], { range: 9.5 })] },
  { id: 'bird', name: '朱雀', cd: 26, text: '烈焰覆盖，持续灼烧', ai: [0, 7], zones: [zone(0.1, 'bird', 'target', 2.4, [0.5, 0.9, 1.3, 1.7, 2.1].map((t, i) => area(t, 2.3, 20, { ky: i ? 0 : 8, rz: 1.8, sweep: true })), { range: 8 })] },
  { id: 'turtle', name: '玄武', cd: 28, text: '震开对手，四秒霸体', ai: [0, 2.8], zones: [zone(0.1, 'turtle', 'self', 1, [area(0.12, 2.9, 46, { rz: 2.2, ky: 7, kx: 7, sweep: true, big: true })])], self: 'armor', dur: 4 },
];

// ---------- 开局 ----------
function createFighter(pick, side, extra) {
  const c = CHARS[pick.char];
  return {
    char: pick.char, c, side, scroll: SCROLLS[pick.scroll], beast: BEASTS[pick.beast], maxHp: c.hp, hp: c.hp, energy: 2 * BEAN, wins: 0,
    x: side ? 4 : -4, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: side ? -1 : 1,
    state: 'free', t: 0, move: null, chain: 0, chainFor: 0, tags: [], landed: false,
    stun: 0, inv: 0, freeze: false, superFor: 0, healFor: 0, subCd: 0, cd1: 0, cd2: 0, cdS: 0, cdB: 0, dashCd: 0, f1: 0, f2: 0,
    prot: 0, swept: 0, bounced: false, ground: 0, comboHits: 0, taken: 0, buffer: null, bufferFor: 0, moving: 0, ...extra,
  };
}
// a、b 是两队，每队一个或多个 {char, scroll, beast}。team：车轮战；need：几胜获胜；train：训练场
function createFight(a, b, { team = false, need = 2, train = false } = {}) {
  return { teams: [a, b], idx: [0, 0], team, need, train, f: [createFighter(a[0], 0), createFighter(b[0], 1)], shots: [], zones: [], time: ROUND_TIME, round: 1, phase: 'ready', phaseFor: 1.5, stop: 0, winner: -1, id: 0 };
}
function nextRound(g) {
  const lost = g.f.map((p, i) => g.winner === 2 || g.winner === 1 - i);
  g.f = g.f.map((p, i) => {
    if (g.team && lost[i]) g.idx[i]++;
    const fresh = createFighter(g.teams[i][g.idx[i]], i, { wins: p.wins });
    if (!g.team) return { ...fresh, energy: Math.max(200, p.energy) };
    return lost[i] ? fresh : { ...fresh, hp: Math.min(p.maxHp, Math.round(p.hp + p.maxHp * 0.1)), energy: p.energy, cdS: p.cdS, cdB: p.cdB, subCd: p.subCd };
  });
  Object.assign(g, { shots: [], zones: [], time: ROUND_TIME, round: g.round + 1, phase: 'ready', phaseFor: 1.5, winner: -1, stop: 0 });
}

// ---------- 受击 ----------
// 身体强度：0 普攻体（普攻和走路时），1 技能体（放技能的全过程，普攻打不断），2 霸体（只怕抓取），3 金刚体（放奥义、秘卷、通灵时，打不断）
function bodyOf(p) {
  if (p.state === 'cast' || (p.state === 'move' && p.move.kind === 'ult')) return 3;
  if (p.superFor > 0 || (p.state === 'move' && p.move.armor)) return 2;
  return p.state === 'move' && !p.move.atk ? 1 : 0;
}
const HURT = ['stun', 'air', 'grab', 'down'];
const guard = (p) => (p.prot >= RED * p.maxHp ? 2 : p.prot >= YELLOW * p.maxHp ? 1 : 0); // 0 无保护，1 黄保，2 红保

// level：0 普攻，1 技能，2 秘卷和通灵，3 奥义。返回是否打中
function takeHit(g, p, o, h, level, dir, ev) {
  if (o.inv > 0 || o.state === 'ko' || o.state === 'rise') return false;
  if (o.state === 'down' && !h.sweep) return false;
  const inCombo = HURT.includes(o.state), body = inCombo ? 0 : bodyOf(o);
  const breaks = h.grab ? body < 3 : body === 0 || (body === 1 && level >= 1);
  if (!inCombo) { o.taken = o.comboHits = o.prot = o.swept = o.ground = 0; o.bounced = false; }
  const color = guard(o), less = level === 3 ? 1 : [1, 0.9, Math.max(0.5, 0.7 - (o.prot / o.maxHp - RED))][color];
  const dmg = Math.max(1, Math.round(h.d * less * (breaks ? 1 : level ? 0.5 : 0.25))); // 普攻打在技能体上只有很少的伤害
  o.hp = Math.max(g.train ? 1 : 0, o.hp - dmg);
  o.taken += dmg; o.comboHits++;
  if (level < 3) p.energy = Math.min(MAX_ENERGY, p.energy + dmg * 0.3);
  o.energy = Math.min(MAX_ENERGY, o.energy + dmg * 0.14);
  ev.push({ type: 'hit', who: p.side, to: o.side, dmg, level, x: o.x, y: o.y + 1.2, z: o.z, big: !!h.big, combo: o.comboHits, armor: !breaks, grab: !!h.grab, freeze: !!h.freeze });
  g.stop = Math.max(g.stop, h.big ? 0.1 : 0.045);
  if (!breaks && o.hp > 0) return true;
  // 第一下浮空不算保护，地面上挨打只算一半
  const wasAir = o.state === 'air', wasDown = o.state === 'down';
  if (wasAir || wasDown) o.prot += dmg; else if (inCombo && !h.grab) o.prot += dmg * 0.5;
  if (wasDown) { o.swept += dmg; o.bounced = true; }
  o.face = -dir; o.move = null; o.t = 0; o.freeze = !!h.freeze; o.superFor = 0; o.healFor = 0; o.vz = 0;
  if (o.hp <= 0) { Object.assign(o, { state: 'air', vy: 9, vx: dir * 5, freeze: false }); return true; }
  if (h.grab) { Object.assign(o, { state: 'grab', stun: h.grab, vx: 0, vy: 0, by: { far: !h.pull } }); return true; }
  const red = [1, 0.85, 0.3][guard(o)];
  const lift = h.ky ? h.ky * (wasAir ? 0.82 : 1) : wasAir || wasDown || o.y > 0.05 ? 5.6 : 0;
  o.vx = dir * h.kx * (wasAir ? 0.7 : 1);
  if (h.pull) { o.vx = clamp((h.cx - o.x) * 5, -6, 6); }
  if (lift) { o.state = 'air'; o.vy = lift * (wasAir || wasDown ? red : 1); } else {
    o.state = 'stun'; o.stun = h.stun; o.ground++;
    if (o.ground > 14) { o.state = 'air'; o.vy = 7; } // 地面上不能一直压到死
  }
  return true;
}

// ---------- 忍者每一步 ----------
const PRIORITY = ['dodge', 'ult', 'scroll', 'beast', 's2', 's1', 'a'];
function startMove(g, p, move, ev) {
  const o = g.f[1 - p.side], dx = o.x - p.x;
  if (Math.abs(dx) < 10 && (!move.atk || Math.abs(dx) < 4.5)) p.face = dx >= 0 ? 1 : -1; // 出招自动朝向对手
  Object.assign(p, { state: 'move', t: 0, move, tags: [], landed: false, vx: 0, vz: 0 });
  ev.push({ type: 'move', who: p.side, move: move.kind, name: move.name });
}
function addZone(g, p, z, level, ev) {
  const o = g.f[1 - p.side], dx = o.x - p.x;
  const x = z.at === 'self' ? p.x : z.at === 'target' ? (Math.abs(dx) <= (z.range || 8) ? o.x : p.x + p.face * 3) : p.x + p.face * Math.min(z.at, Math.max(1, Math.abs(dx)));
  const aim = z.at === 'target' || Math.abs(dx) < 8 ? o.z : p.z;
  g.zones.push({ id: ++g.id, kind: z.kind, z: z.at === 'self' && !z.v ? p.z : aim, x: clamp(x, -ARENA.x - 1, ARENA.x + 1), dir: p.face, v: z.v || 0, owner: p.side, def: z, level, t: 0, done: [], count: 0 });
  ev.push({ type: 'zone', who: p.side, kind: z.kind, x, z: aim });
}

function stepFighter(g, p, input, dt, ev) {
  const o = g.f[1 - p.side];
  p.t += dt;
  for (const k of ['inv', 'cd1', 'cd2', 'cdS', 'cdB', 'dashCd', 'subCd', 'superFor', 'chainFor', 'f1', 'f2']) p[k] = Math.max(0, p[k] - dt);
  if (p.healFor > 0) { p.healFor -= dt; p.hp = Math.min(p.maxHp, p.hp + (p.maxHp * 0.1 / 3) * dt); }
  if (g.train) { p.energy = MAX_ENERGY; if (!HURT.includes(p.state)) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * dt); }
  // 提前按的键会记住 0.25 秒。正在普攻时，下一次普攻会一直记到能接上为止
  const keep = p.state === 'move' && p.move.atk && p.buffer === 'a';
  if (!keep) p.bufferFor = Math.max(0, p.bufferFor - dt);
  for (const k of PRIORITY) if (input[k]) { p.buffer = k; p.bufferFor = 0.25; break; }
  const want = p.bufferFor > 0 ? p.buffer : null;
  const used = () => { p.bufferFor = 0; p.buffer = null; };
  p.moving = 0;

  // 替身：挨打时按，留下木桩，瞬移到对手背后。被抓住、中奥义时不能用
  if (want === 'dodge' && (p.state === 'stun' || p.state === 'air') && p.hp > 0 && p.energy >= BEAN && !p.subCd && !(o.move && o.move.kind === 'ult')) {
    ev.push({ type: 'sub', who: p.side, x: p.x, y: p.y, z: p.z });
    p.energy -= BEAN; p.subCd = SUB_CD;
    Object.assign(p, { x: clamp(o.x - o.face * 1.8, -ARENA.x, ARENA.x), z: o.z, y: 0, vx: 0, vy: 0, state: 'free', inv: 1, prot: 0, freeze: false, chain: 0 });
    if (Math.abs(p.x - o.x) < 1) p.x = o.x + o.face * 1.8;
    p.face = o.x >= p.x ? 1 : -1;
    used();
    return;
  }

  const begin = () => { // 除普攻以外的出招
    if (want === 'ult' && p.energy >= MAX_ENERGY) { p.energy = 0; startMove(g, p, p.c.ult, ev); g.stop = 0.85; ev.push({ type: 'ult', who: p.side, name: p.c.ult.name }); used(); return true; }
    for (const [k, cd, f] of [['s1', 'cd1', 'f1'], ['s2', 'cd2', 'f2']]) {
      if (want !== k) continue;
      const m = p.c[k];
      if (p[f] > 0 && m.next) { p[f] = 0; startMove(g, p, m.next, ev); used(); return true; } // 技能二段
      if (!p[cd]) { p[cd] = m.cd; if (m.next) p[f] = 2; startMove(g, p, m, ev); used(); return true; }
    }
    for (const [k, cd, item] of [['scroll', 'cdS', p.scroll], ['beast', 'cdB', p.beast]]) {
      if (want !== k || p[cd]) continue;
      p[cd] = item.cd;
      if (Math.abs(o.x - p.x) < 10) p.face = o.x >= p.x ? 1 : -1;
      Object.assign(p, { state: 'cast', t: 0, move: null, vx: 0, vz: 0, item, tags: [] });
      if (item.self === 'armor') p.superFor = item.dur;
      if (item.self === 'heal') p.healFor = item.dur;
      ev.push({ type: 'cast', who: p.side, slot: k, id: item.id, name: item.name });
      used(); return true;
    }
    if (want === 'dodge' && !p.dashCd) {
      const l = Math.hypot(input.x, input.z);
      Object.assign(p, { state: 'dash', t: 0, dashCd: 1.1, inv: 0.24, move: null, vx: (l ? input.x / l : -p.face) * 15, vz: (l ? input.z / l : 0) * 9 });
      ev.push({ type: 'dash', who: p.side }); used(); return true;
    }
    return false;
  };
  const attack = () => { const list = p.c.atk, i = p.chain % list.length; startMove(g, p, list[i], ev); p.chain = (i + 1) % list.length; used(); };

  if (p.state === 'free') {
    if (want && want !== 'a' && begin()) return;
    if (want === 'a') { if (!p.chainFor) p.chain = 0; attack(); } else {
      const l = Math.hypot(input.x, input.z), k = l > 1 ? 1 / l : 1;
      p.vx = input.x * k * p.c.speed; p.vz = input.z * k * p.c.speed * 0.72;
      p.moving = Math.min(1, l);
      if (Math.abs(input.x) > 0.2) p.face = Math.sign(input.x);
      else if (l < 0.1 && Math.abs(o.x - p.x) > 0.3) p.face = Math.sign(o.x - p.x);
    }
  } else if (p.state === 'dash') {
    if (p.t > 0.24) { p.state = 'free'; p.vx = p.vz = 0; }
  } else if (p.state === 'cast') {
    for (const [i, z] of (p.item.zones || []).entries()) if (p.t >= z.t && !p.tags.includes(i)) { p.tags.push(i); addZone(g, p, z, 2, ev); }
    if (p.t > 0.34) p.state = 'free';
  } else if (p.state === 'move') {
    const m = p.move, hits = m.hits || [], dist = (o.x - p.x) * p.face, near = HURT.includes(o.state) ? 5 : 3.4;
    const firstHit = hits.length ? hits[0].t : 0;
    p.vx = 0;
    // 普攻会自动贴近：出手前刚好走到打得到的位置
    if (m.atk && p.t < firstHit && dist > 1.15 && dist < near) p.vx = p.face * Math.min(17, (dist - 1.1) / Math.max(dt, firstHit - p.t + dt));
    if (m.dash && p.t >= m.dash[0] && p.t <= m.dash[1]) p.vx = p.face * m.dash[2] * (!m.through && Math.abs(o.x - p.x) < 1.2 ? 0.3 : 1);
    if (m.safe && p.t >= m.safe[0] && p.t <= m.safe[1]) p.inv = Math.max(p.inv, dt * 2);
    const gap = o.z - p.z; // 出招时稍微修正前后位置
    p.vz = p.t < 0.3 && Math.abs(o.x - p.x) < 7 ? clamp(gap * 9, -6, 6) : 0;
    if (m.warp && p.t >= m.warp && !p.tags.includes('warp')) {
      p.tags.push('warp');
      if (Math.abs(o.x - p.x) < 12) {
        ev.push({ type: 'warp', who: p.side, x: p.x, z: p.z });
        const at = o.x - o.face * 1.5;
        p.x = Math.abs(at) > ARENA.x ? o.x + o.face * 1.5 : at;
        p.z = o.z; p.face = o.x >= p.x ? 1 : -1;
      }
    }
    (m.shots || []).forEach((s, i) => {
      if (p.t < s.t || p.tags.includes('shot' + i)) return;
      p.tags.push('shot' + i);
      g.shots.push({ id: ++g.id, kind: s.kind, owner: p.side, s, x: p.x + p.face * 0.9, y: 1.1, z: p.z, vx: p.face * s.v, vz: s.vz || clamp(gap * 1.2, -2.5, 2.5), t: 0, hits: 0 });
      ev.push({ type: 'shot', who: p.side, kind: s.kind });
    });
    (m.zones || []).forEach((z, i) => { if (p.t >= z.t && !p.tags.includes('zone' + i)) { p.tags.push('zone' + i); addZone(g, p, z, 1, ev); } });
    const level = m.atk ? 0 : m.kind === 'ult' ? 3 : 1;
    hits.forEach((h, i) => { // 每个判定持续 0.07 秒，只打中一次
      if (p.t < h.t || p.t > h.t + 0.07 + dt || p.tags.includes(i) || (h.once && p.tags.includes(h.once))) return;
      if (!p.tags.includes('s' + i)) { p.tags.push('s' + i); ev.push({ type: 'swing', who: p.side, move: m.kind, i, x: p.x, z: p.z, face: p.face }); }
      const dx = (o.x - p.x) * p.face;
      if (dx < (h.from || 0) - h.back - 0.1 || dx > h.x + 0.45 || Math.abs(o.z - p.z) > h.z || o.y > 4.4) return;
      if (takeHit(g, p, o, h, level, dx >= -0.3 ? p.face : -p.face, ev)) { p.tags.push(i); if (h.once) p.tags.push(h.once); p.landed = true; }
    });
    const last = Math.max(0, ...hits.map((h) => h.t), ...(m.shots || []).map((s) => s.t), ...(m.zones || []).map((z) => z.t));
    const after = p.t > last + 0.06;
    if (after && m.kind !== 'ult' && want && want !== 'a' && want !== 'dodge' && (p.landed || p.f1 > 0 || p.f2 > 0) && begin()) return; // 打中后取消后摇，接技能
    if (m.atk && want === 'a' && p.t > last + 0.1) { attack(); return; }                     // 普攻接普攻
    if (!m.atk && m.kind !== 'ult' && want === 'a' && after && p.landed && p.t > last + 0.14) { p.chain = 0; attack(); return; } // 技能接普攻
    if (p.t >= m.dur) { p.state = 'free'; p.move = null; p.vx = p.vz = 0; p.chainFor = m.atk ? 0.4 : 0; if (!m.atk) p.chain = 0; }
  } else if (p.state === 'grab') { // 被抓住：拉到对手面前
    const at = o.x + o.face * 1.15;
    p.vx = clamp((at - p.x) * 12, -26, 26); p.vz = clamp((o.z - p.z) * 10, -12, 12);
    p.y = Math.min(0.5, p.y + dt * 3);
    if (p.t >= p.stun) { p.state = 'air'; p.vy = 2; p.vx = p.vz = 0; }
  } else if (p.state === 'stun') {
    p.vx *= Math.exp(-7 * dt);
    if (p.t >= p.stun) { p.state = 'free'; p.freeze = false; p.vx = 0; }
  } else if (p.state === 'air') {
    p.vy -= GRAVITY * (1 + (p.prot / p.maxHp) * 1.3) * dt; // 保护值越高，掉得越快
    p.y += p.vy * dt;
    if (p.y <= 0 && p.vy < 0) {
      p.y = 0; p.freeze = false; p.t = 0;
      if (p.hp <= 0) { p.state = 'ko'; p.vy = 0; ev.push({ type: 'fall', who: p.side, x: p.x, z: p.z }); } else if (guard(p) === 2 || p.swept > SWEEP_LIMIT * p.maxHp) { // 起身保护
        Object.assign(p, { state: 'rise', vy: 0, vx: 0 }); ev.push({ type: 'escape', who: p.side });
      } else if (!p.bounced && guard(p) === 0) { p.bounced = true; p.vy = 5.5; p.vx *= 0.5; ev.push({ type: 'bounce', who: p.side, x: p.x, z: p.z }); } else { p.state = 'down'; p.vy = 0; ev.push({ type: 'fall', who: p.side, x: p.x, z: p.z }); }
    }
  } else if (p.state === 'down') {
    p.vx *= Math.exp(-8 * dt);
    if (p.t > 0.55) { p.state = 'rise'; p.t = 0; p.vx = 0; }
  } else if (p.state === 'rise') {
    if (p.t > 0.25) { Object.assign(p, { state: 'free', inv: 0.8, prot: 0, swept: 0, taken: 0, comboHits: 0 }); }
  } else if (p.state === 'ko') p.vx *= Math.exp(-5 * dt);

  p.x = clamp(p.x + p.vx * dt, -ARENA.x, ARENA.x);
  p.z = clamp(p.z + p.vz * dt, -ARENA.z, ARENA.z);
}

function stepShots(g, dt, ev) {
  g.shots = g.shots.filter((s) => {
    const p = g.f[s.owner], o = g.f[1 - s.owner];
    s.t += dt;
    if (s.s.back && s.t > s.s.life * 0.45) { // 扇子飞回主人手里
      const dx = p.x - s.x, dz = p.z - s.z, l = Math.hypot(dx, dz) || 1;
      if (!s.home) { s.home = true; s.hits = 0; }
      s.vx = (dx / l) * s.s.v * 1.15; s.vz = (dz / l) * s.s.v * 1.15;
      if (l < 0.8) return false;
    }
    s.x += s.vx * dt; s.z += s.vz * dt;
    if (!s.hits && Math.abs(o.x - s.x) < s.s.r + 0.3 && Math.abs(o.z - s.z) < s.s.r + 0.2 && o.y < 2.6 && takeHit(g, p, o, s.s, 1, Math.sign(s.vx) || p.face, ev)) {
      s.hits++; p.landed = true;
      if (!s.s.back) return false;
    }
    return s.t < s.s.life * (s.s.back ? 2.2 : 1) && Math.abs(s.x) < ARENA.x + 3;
  });
}
function stepZones(g, dt, ev) {
  g.zones = g.zones.filter((z) => {
    const p = g.f[z.owner], o = g.f[1 - z.owner];
    z.t += dt; z.x += z.v * z.dir * dt;
    z.def.hits.forEach((h, i) => {
      if (z.t < h.t || z.t > h.t + 0.09 || z.done.includes(i) || z.count >= (z.def.once || 99)) return;
      if (!z.done.includes('v' + i)) { z.done.push('v' + i); ev.push({ type: 'pulse', who: z.owner, kind: z.kind, i, last: i === z.def.hits.length - 1, x: z.x, z: z.z }); }
      if (Math.abs(o.x - z.x) > h.r + 0.3 || Math.abs(o.z - z.z) > h.rz + 0.2 || o.y > 4.4) return;
      if (takeHit(g, p, o, { ...h, cx: z.x }, z.level, z.v ? z.dir : Math.sign(o.x - p.x) || z.dir, ev)) { z.done.push(i); z.count++; if (z.level === 1) p.landed = true; }
    });
    return z.t < z.def.life;
  });
}

// ---------- 整场比赛走一小步 ----------
// inputs 是两边的按键：{x, z, a, s1, s2, ult, dodge, scroll, beast}
const IDLE = { x: 0, z: 0 };
function stepFight(g, inputs, dt) {
  const ev = [];
  if (g.stop > 0) { // 打击停顿，期间按的键也记住
    g.stop -= dt;
    g.f.forEach((p, i) => { for (const k of PRIORITY) if (inputs[i][k]) { p.buffer = k; p.bufferFor = 0.25; break; } });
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
  stepZones(g, dt, ev);
  const [a, b] = g.f, solid = (p) => p.y < 1 && ['free', 'move', 'stun', 'cast'].includes(p.state) && !(p.move && p.move.through);
  if (solid(a) && solid(b) && Math.abs(a.z - b.z) < 0.7) { // 身体不重叠
    const dx = b.x - a.x, over = 0.95 - Math.abs(dx);
    if (over > 0) { const s = dx >= 0 ? 1 : -1; a.x = clamp(a.x - s * over / 2, -ARENA.x, ARENA.x); b.x = clamp(b.x + s * over / 2, -ARENA.x, ARENA.x); }
  }
  if (live) {
    if (!g.train) g.time = Math.max(0, g.time - dt);
    const ko = a.hp <= 0 || b.hp <= 0;
    if (ko || g.time <= 0) {
      const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
      g.winner = ra === rb ? 2 : ra > rb ? 0 : 1; // 2 是平局，双方都算赢一局
      g.f.forEach((p, i) => { if (g.winner === 2 || g.winner === i) p.wins++; });
      g.phase = 'end'; g.phaseFor = 2.8; g.shots = []; g.zones = [];
      ev.push({ type: 'end', ko, winner: g.winner });
    }
  } else if (g.phase === 'end') {
    g.phaseFor -= dt;
    if (g.phaseFor <= 0) {
      const out = g.team ? [0, 1].map((i) => g.idx[i] + (g.winner === 2 || g.winner === 1 - i ? 1 : 0) >= g.teams[i].length) : [b.wins >= g.need, a.wins >= g.need];
      if (out[0] || out[1]) { g.phase = 'over'; g.winner = out[0] && out[1] ? 2 : out[1] ? 0 : 1; ev.push({ type: 'over', winner: g.winner }); } else { nextRound(g); ev.push({ type: 'round' }); }
    }
  }
  return ev;
}

// ---------- 电脑对手 ----------
// think：多久想一次；hit：进攻意愿；skill：用技能；dodge：躲招；sub：挨打时用替身；chain：普攻接下去
const LEVELS = [
  { think: 0.42, hit: 0.45, skill: 0.22, dodge: 0.06, sub: 0.08, chain: 0.6 },
  { think: 0.22, hit: 0.75, skill: 0.5, dodge: 0.25, sub: 0.3, chain: 0.9 },
  { think: 0.1, hit: 0.95, skill: 0.85, dodge: 0.55, sub: 0.7, chain: 1 },
];
function createBrain(level) { return { level: LEVELS[level], wait: 0, x: 0, z: 0, wander: 0 }; }
function think(brain, g, side, dt) {
  const p = g.f[side], o = g.f[1 - side], L = brain.level, r = Math.random, out = { x: brain.x, z: brain.z };
  brain.wait -= dt;
  if (brain.wait > 0) return out;
  brain.wait = L.think * (0.7 + r() * 0.6);
  const dx = o.x - p.x, dist = Math.abs(dx), dz = o.z - p.z, toward = Math.sign(dx) || 1;
  const fit = (m) => dist >= m.ai[0] && dist <= m.ai[1];
  brain.x = brain.z = out.x = out.z = 0;
  if (p.state === 'stun' || p.state === 'air') {
    if (!(o.move && o.move.kind === 'ult') && p.energy >= BEAN && !p.subCd && r() < L.sub * (p.comboHits > 3 ? 0.5 : 0.1)) out.dodge = true;
    return out;
  }
  const hurt = HURT.includes(o.state), red = guard(o) === 2;
  if (p.state === 'move') { // 连招
    if (p.move.kind === 'ult') return out;
    if (!p.landed) { if (p.move.atk && r() < L.chain * 0.6) out.a = true; else if ((p.f1 || p.f2) && r() < L.skill * 0.3) out[p.f1 ? 's1' : 's2'] = true; return out; }
    if (r() > L.chain) return out;
    const lastA = p.move.atk && p.move === p.c.atk[p.c.atk.length - 1];
    if (p.energy >= MAX_ENERGY && hurt && r() < L.skill * 0.7) out.ult = true;
    else if (p.f1 && r() < L.skill) out.s1 = true;
    else if (p.f2 && r() < L.skill) out.s2 = true;
    else if (!red && (lastA || !p.move.atk) && r() < L.skill) out[!p.cd1 && p.c.s1.ai[0] < 2 ? 's1' : !p.cd2 ? 's2' : !p.cdS && p.scroll.zones ? 'scroll' : 'a'] = true;
    else out.a = true;
    return out;
  }
  if (p.state !== 'free') return out;
  if ((p.f1 || p.f2) && hurt && r() < L.skill) { out[p.f1 ? 's1' : 's2'] = true; return out; }
  const open = !o.inv && o.state !== 'rise' && o.state !== 'ko' && (o.state !== 'down' || dist < 2);
  const danger = (o.state === 'move' && dist < 3.5 && Math.abs(dz) < 1.6 && !o.move.atk) || [...g.shots, ...g.zones].some((s) => s.owner !== side && Math.abs(s.x - p.x) < 3.2 && Math.abs(s.z - p.z) < 1.6);
  if (danger && !p.dashCd && r() < L.dodge) { out.dodge = true; out.z = p.z > 0 ? -1 : 1; return out; }
  if (!p.cdS && p.scroll.self === 'heal' && p.hp < p.maxHp * 0.6 && dist > 4 && r() < L.skill) { out.scroll = true; return out; }
  if (!p.cdS && p.scroll.self === 'armor' && dist < 4 && r() < L.skill * 0.3) { out.scroll = true; return out; }
  if (open && Math.abs(dz) < 1.4) {
    if (p.energy >= MAX_ENERGY && fit(p.c.ult) && r() < L.skill * 0.35) { out.ult = true; return out; }
    if (!p.cdS && p.scroll.zones && fit(p.scroll) && r() < L.skill * 0.25) { out.scroll = true; return out; }
    if (!p.cdB && fit(p.beast) && r() < L.skill * 0.25) { out.beast = true; return out; }
    if (!p.cd1 && fit(p.c.s1) && r() < L.skill * 0.5) { out.s1 = true; return out; }
    if (!p.cd2 && fit(p.c.s2) && r() < L.skill * 0.5) { out.s2 = true; return out; }
    if (dist < 2.8 && Math.abs(dz) < 1 && r() < L.hit) { out.a = true; return out; }
  }
  brain.wander = brain.wander > 0 ? brain.wander - 1 : r() < 0.1 ? 2 : 0; // 走位
  if (!open || brain.wander) { brain.x = dist < 4 ? -toward * 0.7 : toward * 0.3; brain.z = r() * 2 - 1; } else {
    brain.x = dist > 1.5 ? toward : 0;
    brain.z = Math.abs(dz) > 0.35 ? clamp(dz * 1.5, -1, 1) : 0;
  }
  out.x = brain.x; out.z = brain.z;
  return out;
}

if (typeof module !== 'undefined') {
  module.exports = { ARENA, BEAN, MAX_ENERGY, SUB_CD, ROUND_TIME, CHARS, SCROLLS, BEASTS, moveOf, guard, bodyOf, createFight, stepFight, createBrain, think };
}
