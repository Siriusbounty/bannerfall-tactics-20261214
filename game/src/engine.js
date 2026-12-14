// Bannerfall Tactics — pure rules engine: maps, movement, combat, enemy AI, objectives.
// No DOM here, so the same code that plays in the browser is unit-tested headlessly in Node.

export const W = 9, H = 7;
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, evade: 0 },
  'F': { name: 'Forest', cost: 2, def: 2, evade: 20 },
  '^': { name: 'Highland', cost: 2, def: 1, evade: 0, high: true },
  '~': { name: 'River', cost: 99, def: 0, evade: 0, water: true },
  'B': { name: 'Banner Stone', cost: 1, def: 1, evade: 0, banner: true },
  'G': { name: 'Escape Gate', cost: 1, def: 0, evade: 0, gate: true },
  '#': { name: 'Ruined Wall', cost: 99, def: 0, evade: 0, wall: true },
};

export const HEROES = [
  { cls: 'Knight', name: 'Bram', hp: 38, atk: 10, def: 4, move: 4, range: 1, speed: 5, color: '#4da3ff', skill: 'Shield Bash', skillDesc: 'Stun an adjacent foe for 1 turn', cd: 3 },
  { cls: 'Archer', name: 'Sylvi', hp: 24, atk: 9, def: 1, move: 4, range: 3, speed: 8, color: '#57d977', skill: 'Arrow Volley', skillDesc: 'Hit a 3x3 area at range 3', cd: 3 },
  { cls: 'Mage', name: 'Orin', hp: 22, atk: 12, def: 0, move: 3, range: 2, speed: 6, color: '#c07dff', skill: 'Frost Nova', skillDesc: 'Freeze foes around you: damage + slow', cd: 4 },
  { cls: 'Cleric', name: 'Mira', hp: 27, atk: 7, def: 2, move: 4, range: 2, speed: 7, color: '#ffd34d', skill: 'Radiant Mend', skillDesc: 'Heal an ally for 14 HP at range 3', cd: 2 },
];

const FOES = {
  brute:     { cls: 'Brute', hp: 26, atk: 8, def: 3, move: 3, range: 1, speed: 3, color: '#ff6b5e' },
  skirmisher:{ cls: 'Skirmisher', hp: 18, atk: 6, def: 1, move: 5, range: 1, speed: 9, color: '#ff9f43' },
  hexer:     { cls: 'Hexer', hp: 17, atk: 8, def: 0, move: 3, range: 3, speed: 6, color: '#ff5e9c' },
  warlord:   { cls: 'Warlord Vex', hp: 36, atk: 9, def: 4, move: 3, range: 1, speed: 7, color: '#e83e3e' },
};

export const MAPS = [
  {
    title: 'Map 1 · Bannerfall Meadow', objective: 'Eliminate every raider',
    kind: 'eliminate',
    rows: ['..F...F..', '.^..~..^.', '...F~F...', '.F..B..F.', '...F~F...', '.^..~..^.', '..F...F..'],
    heroes: [[1, 5], [0, 3], [1, 1], [0, 6]],
    foes: [['brute', 7, 3], ['skirmisher', 6, 1], ['hexer', 8, 5], ['skirmisher', 7, 6], ['brute', 6, 5]],
  },
  {
    title: 'Map 2 · Hold the Banner Stone', objective: 'Survive 5 rounds — keep the banner standing',
    kind: 'survive', rounds: 5,
    rows: ['F...#...F', '..^...^..', '.F..B..F.', '....~....', '.F..~..F.', '..^.~.^..', 'F...~...F'],
    heroes: [[3, 3], [2, 1], [5, 1], [4, 5]],
    foes: [['brute', 0, 0], ['skirmisher', 8, 0], ['hexer', 8, 6], ['skirmisher', 0, 6], ['brute', 8, 3], ['hexer', 0, 3]],
  },
  {
    title: 'Map 3 · Escape of the Standard', objective: 'Move every living hero onto the Escape Gate',
    kind: 'extract',
    rows: ['..F..#..G', '.^...#..G', '...FF...G', '.~..B..#G', '.~..FF...', '.^...#..F', '..F..#..F'],
    heroes: [[1, 3], [2, 1], [1, 5], [2, 6]],
    foes: [['warlord', 6, 3], ['brute', 5, 0], ['hexer', 7, 6], ['skirmisher', 4, 5]],
  },
];

let uid = 1;
export function makeUnit(tpl, side, x, y, kind) {
  return { id: uid++, kind: kind || tpl.cls, cls: tpl.cls, name: tpl.name || tpl.cls, side, x, y,
    hp: tpl.hp, maxHp: tpl.hp, atk: tpl.atk, def: tpl.def, move: tpl.move, range: tpl.range,
    speed: tpl.speed, color: tpl.color, skill: tpl.skill || null, skillDesc: tpl.skillDesc || '',
    cdMax: tpl.cd || 0, cd: 0, moved: false, acted: false, stunned: 0, slowed: 0, facing: side === 'hero' ? 1 : -1, alive: true };
}

export function newGame(mapIndex = 0, seed = 7) {
  uid = 1;
  const map = MAPS[mapIndex];
  const units = [];
  HEROES.forEach((h, i) => units.push(makeUnit(h, 'hero', map.heroes[i][0], map.heroes[i][1])));
  map.foes.forEach(([k, x, y]) => units.push(makeUnit(FOES[k], 'foe', x, y, k)));
  const g = { mapIndex, map, units, round: 1, phase: 'player', combo: 0, comboBest: 0,
    log: [`${map.title} — ${map.objective}.`], over: null, rngState: seed >>> 0 || 7, kills: 0 };
  planIntents(g);
  return g;
}

export function rng(g) { // deterministic LCG so tests and screenshots are reproducible
  g.rngState = (g.rngState * 1664525 + 1013904223) >>> 0;
  return g.rngState / 4294967296;
}
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const terrainAt = (g, x, y) => TERRAIN[g.map.rows[y][x]];
export const unitAt = (g, x, y) => g.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const heroes = g => g.units.filter(u => u.side === 'hero' && u.alive);
export const foes = g => g.units.filter(u => u.side === 'foe' && u.alive);
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Dijkstra over terrain costs; occupied tiles block, allies may be passed through.
export function reachable(g, u) {
  const budget = u.move - (u.slowed > 0 ? 2 : 0);
  const best = new Map([[u.x + ',' + u.y, 0]]);
  const prev = new Map();
  const queue = [[0, u.x, u.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > best.get(x + ',' + y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(g, nx, ny);
      if (t.cost > 90) continue;
      const occ = unitAt(g, nx, ny);
      if (occ && occ.side !== u.side) continue;
      const nc = c + t.cost;
      if (nc > budget) continue;
      const k = nx + ',' + ny;
      if (nc < (best.get(k) ?? 99)) { best.set(k, nc); prev.set(k, x + ',' + y); queue.push([nc, nx, ny]); }
    }
  }
  const tiles = [];
  for (const [k, c] of best) {
    const [x, y] = k.split(',').map(Number);
    if (unitAt(g, x, y) && !(x === u.x && y === u.y)) continue;
    const path = [];
    let cur = k;
    while (cur) { const [px, py] = cur.split(',').map(Number); path.unshift([px, py]); cur = prev.get(cur); }
    tiles.push({ x, y, cost: c, path });
  }
  return tiles;
}

// Ranged shots fly over water but forest and walls between shooter and target block sight.
export function lineBlocked(g, a, b) {
  if (dist(a, b) <= 1) return false;
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(a.x + (b.x - a.x) * i / steps);
    const y = Math.round(a.y + (b.y - a.y) * i / steps);
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    const t = terrainAt(g, x, y);
    if (t.wall) return true;
    if (g.map.rows[y][x] === 'F' && terrainAt(g, a.x, a.y).high !== true) return true;
  }
  return false;
}

export function effectiveRange(g, u) {
  return u.range + (u.range > 1 && terrainAt(g, u.x, u.y).high ? 1 : 0);
}

// Full damage preview: terrain, highland, banner, flank, backstab, combo, hit chance.
export function previewAttack(g, att, def, opts = {}) {
  const tDef = terrainAt(g, def.x, def.y), tAtt = terrainAt(g, att.x, att.y);
  const notes = [];
  let dmg = att.atk + (opts.bonus || 0);
  if (tAtt.high && !tDef.high) { dmg += 2; notes.push('Highland +2'); }
  if (tAtt.banner) { dmg += 2; notes.push('Banner Stone +2'); }
  const allies = g.units.filter(u => u.alive && u.side === att.side && u.id !== att.id && dist(u, def) === 1);
  const flank = allies.length > 0;
  if (flank) { dmg = Math.round(dmg * 1.25); notes.push('FLANK +25%'); }
  const behind = (def.facing > 0 && att.x < def.x) || (def.facing < 0 && att.x > def.x);
  const backstab = behind && dist(att, def) === 1;
  if (backstab) { dmg = Math.round(dmg * 1.5); notes.push('BACKSTAB +50%'); }
  if (att.side === 'hero' && g.combo > 0) { dmg += g.combo; notes.push(`Combo x${g.combo} +${g.combo}`); }
  const armor = def.def + tDef.def;
  if (tDef.def) notes.push(`${tDef.name} cover +${tDef.def} DEF`);
  dmg = Math.max(1, dmg - armor);
  const hit = Math.max(55, 100 - tDef.evade - (dist(att, def) > 2 ? 5 : 0));
  if (tDef.evade) notes.push(`${tDef.name} evade ${tDef.evade}%`);
  return { dmg, hit, flank, backstab, notes, lethal: dmg >= def.hp };
}

export function targetsInRange(g, u) {
  const r = effectiveRange(g, u);
  return g.units.filter(v => v.alive && v.side !== u.side && dist(u, v) <= r && dist(u, v) >= 1 && !lineBlocked(g, u, v));
}

export function moveUnit(g, u, x, y) {
  const tile = reachable(g, u).find(t => t.x === x && t.y === y);
  if (!tile) return null;
  if (x !== u.x) u.facing = x > u.x ? 1 : -1;
  u.x = x; u.y = y; u.moved = true;
  return tile.path;
}

// Resolve one attack; returns an event the renderer animates (damage number, miss reason).
export function attack(g, att, def, opts = {}) {
  const p = previewAttack(g, att, def, opts);
  att.facing = def.x >= att.x ? 1 : -1;
  def.facing = att.x >= def.x ? 1 : -1;
  const roll = rng(g) * 100;
  if (roll > p.hit) {
    g.log.push(`${att.name} missed ${def.name} — ${terrainAt(g, def.x, def.y).name} evasion (${p.hit}% to hit).`);
    if (att.side === 'hero') g.combo = 0;
    return { type: 'miss', att, def, preview: p };
  }
  def.hp -= p.dmg;
  if (att.side === 'hero') { g.combo++; g.comboBest = Math.max(g.comboBest, g.combo); }
  const died = def.hp <= 0;
  if (died) { def.alive = false; def.hp = 0; if (def.side === 'foe') g.kills++; }
  g.log.push(`${att.name} hit ${def.name} for ${p.dmg}${p.backstab ? ' (BACKSTAB)' : p.flank ? ' (FLANK)' : ''}${died ? ' — defeated!' : ''}`);
  checkEnd(g);
  return { type: 'hit', att, def, dmg: p.dmg, preview: p, died };
}

export function useSkill(g, u, tx, ty) {
  const events = [];
  if (u.cd > 0) return events;
  if (u.cls === 'Knight') {
    const t = unitAt(g, tx, ty);
    if (!t || t.side !== 'foe' || dist(u, t) !== 1) return events;
    t.stunned = 1; t.hp -= 4;
    if (t.hp <= 0) { t.alive = false; t.hp = 0; g.kills++; }
    events.push({ type: 'skill', att: u, def: t, dmg: 4, label: 'STUNNED' });
    g.log.push(`${u.name} Shield Bash: ${t.name} stunned.`);
  } else if (u.cls === 'Archer') {
    if (Math.abs(tx - u.x) + Math.abs(ty - u.y) > 3) return events;
    for (const t of foes(g).filter(v => Math.abs(v.x - tx) <= 1 && Math.abs(v.y - ty) <= 1)) {
      t.hp -= 7;
      if (t.hp <= 0) { t.alive = false; t.hp = 0; g.kills++; }
      events.push({ type: 'skill', att: u, def: t, dmg: 7, label: 'VOLLEY' });
    }
    if (!events.length) return events;
    g.log.push(`${u.name} Arrow Volley rains on ${events.length} foe(s).`);
  } else if (u.cls === 'Mage') {
    for (const t of foes(g).filter(v => dist(u, v) <= 2)) {
      t.hp -= 6; t.slowed = 2;
      if (t.hp <= 0) { t.alive = false; t.hp = 0; g.kills++; }
      events.push({ type: 'skill', att: u, def: t, dmg: 6, label: 'FROZEN -2 MOVE' });
    }
    if (!events.length) return events;
    g.log.push(`${u.name} Frost Nova freezes ${events.length} foe(s).`);
  } else if (u.cls === 'Cleric') {
    const t = unitAt(g, tx, ty);
    if (!t || t.side !== 'hero' || dist(u, t) > 3) return events;
    const healed = Math.min(14, t.maxHp - t.hp);
    t.hp += healed;
    events.push({ type: 'heal', att: u, def: t, dmg: -healed, label: `+${healed} HP` });
    g.log.push(`${u.name} Radiant Mend heals ${t.name} for ${healed}.`);
  }
  u.cd = u.cdMax; u.acted = true;
  checkEnd(g);
  return events;
}

// Enemy intent: telegraphed before the player commits — target, icon and expected damage.
export function planIntents(g) {
  for (const f of foes(g)) {
    if (f.stunned > 0) { f.intent = { kind: 'stunned', label: '💫 stunned' }; continue; }
    const hs = heroes(g);
    if (!hs.length) { f.intent = null; continue; }
    // Hexers hunt the frailest hero in reach; brutes charge the nearest; skirmishers flank the back line.
    let target;
    if (f.kind === 'hexer') target = [...hs].sort((a, b) => a.hp - b.hp)[0];
    else if (f.kind === 'skirmisher') target = [...hs].sort((a, b) => (a.range > 1 ? 0 : 1) - (b.range > 1 ? 0 : 1) || dist(f, a) - dist(f, b))[0];
    else target = [...hs].sort((a, b) => dist(f, a) - dist(f, b))[0];
    const canHitNow = dist(f, target) <= effectiveRange(g, f) && !lineBlocked(g, f, target);
    const icon = f.kind === 'hexer' ? '✦' : f.kind === 'skirmisher' ? '➶' : f.kind === 'warlord' ? '♛' : '⚔';
    f.intent = { kind: canHitNow ? 'attack' : 'advance', targetId: target.id, icon,
      label: canHitNow ? `${icon} hits ${target.name}` : `${icon} hunts ${target.name}` };
  }
}

// One enemy activation: path toward its telegraphed target, prefer cover/flank tiles, then strike.
export function enemyAct(g, f) {
  const events = [];
  if (!f.alive || g.over) return events;
  if (f.stunned > 0) { f.stunned--; g.log.push(`${f.name} is stunned and loses the turn.`); return events; }
  const target = g.units.find(u => u.id === (f.intent && f.intent.targetId) && u.alive) ||
    [...heroes(g)].sort((a, b) => dist(f, a) - dist(f, b))[0];
  if (!target) return events;
  const inRange = () => dist(f, target) <= effectiveRange(g, f) && !lineBlocked(g, f, target);
  if (!inRange()) {
    const tiles = reachable(g, f);
    let bestTile = null, bestScore = -1e9;
    for (const t of tiles) {
      const d = Math.abs(t.x - target.x) + Math.abs(t.y - target.y);
      const terr = terrainAt(g, t.x, t.y);
      let score = -d * 10 + terr.def * 3 + (terr.high ? 4 : 0) - t.cost;
      if (d <= effectiveRange(g, f)) score += 60;
      const flankTile = g.units.some(u => u.alive && u.side === 'foe' && u.id !== f.id &&
        Math.abs(u.x - target.x) + Math.abs(u.y - target.y) === 1) && d === 1;
      if (flankTile) score += 15;
      if (score > bestScore) { bestScore = score; bestTile = t; }
    }
    if (bestTile && (bestTile.x !== f.x || bestTile.y !== f.y)) {
      events.push({ type: 'move', unit: f, path: bestTile.path });
      f.facing = bestTile.x >= f.x ? 1 : -1;
      f.x = bestTile.x; f.y = bestTile.y;
    }
  }
  const victims = targetsInRange(g, f);
  if (victims.length) {
    const victim = victims.includes(target) ? target : [...victims].sort((a, b) => a.hp - b.hp)[0];
    events.push(attack(g, f, victim));
  }
  f.moved = true; f.acted = true;
  return events;
}

export function startPlayerTurn(g) {
  g.round++; g.phase = 'player'; g.combo = 0;
  for (const u of g.units) {
    if (u.side === 'hero') { u.moved = false; u.acted = false; if (u.cd > 0) u.cd--; }
    if (u.slowed > 0) u.slowed--;
  }
  planIntents(g);
  g.log.push(`— Round ${g.round}: your move. Enemy intents are telegraphed.`);
  checkEnd(g);
}

export function checkEnd(g) {
  if (g.over) return g.over;
  if (!heroes(g).length) g.over = { win: false, reason: 'The banner has fallen. Every hero is down.' };
  else if (g.map.kind === 'eliminate' && !foes(g).length)
    g.over = { win: true, reason: 'Every raider defeated — the meadow is yours.' };
  else if (g.map.kind === 'survive' && g.round > g.map.rounds)
    g.over = { win: true, reason: `You held the Banner Stone for ${g.map.rounds} rounds.` };
  else if (g.map.kind === 'extract' && heroes(g).every(u => terrainAt(g, u.x, u.y).gate))
    g.over = { win: true, reason: 'Every living hero escaped through the gate.' };
  if (g.over) g.log.push(g.over.win ? `VICTORY — ${g.over.reason}` : `DEFEAT — ${g.over.reason}`);
  return g.over;
}

export function turnOrder(g) {
  return [...g.units].filter(u => u.alive).sort((a, b) => b.speed - a.speed || a.id - b.id);
}
