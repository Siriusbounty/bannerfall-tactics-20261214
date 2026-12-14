// Bannerfall Tactics — game shell: input, animation queue, enemy phase, sound, screenshot scenes.
import { newGame, reachable, targetsInRange, moveUnit, attack, useSkill, enemyAct,
  startPlayerTurn, planIntents, previewAttack, unitAt, heroes, foes, dist, checkEnd } from './engine.js';
import { draw, tileCenter, pixelToTile } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

const s = { g: newGame(0, 11), selected: null, moveTiles: null, targets: null, skillTiles: null,
  preview: null, pathPreview: null, cursor: null, floats: [], particles: [], unitAnim: {},
  tutorial: true, shake: 0, hint: null, mode: 'idle', busy: false };
let hoverTile = null;

// --- tiny synthesized sound (no audio assets) ---
let audio = null, muted = false;
function beep(freq, dur = 0.09, type = 'square', gain = 0.05) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), gn = audio.createGain();
    o.type = type; o.frequency.value = freq;
    gn.gain.setValueAtTime(gain, audio.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(gn).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* sound is optional */ }
}
const sfx = { select: () => beep(660), move: () => beep(330, 0.07, 'triangle'),
  hit: () => { beep(160, 0.14, 'sawtooth', 0.08); beep(90, 0.18, 'square', 0.06); },
  miss: () => beep(880, 0.08, 'sine'), skill: () => { beep(520); setTimeout(() => beep(780), 70); },
  heal: () => { beep(620, 0.12, 'sine'); setTimeout(() => beep(930, 0.14, 'sine'), 90); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.2, 'triangle', 0.07), i * 130)) };

function floatAt(x, y, text, color, big) {
  const [cx, cy] = tileCenter(x, y);
  s.floats.push({ x: cx, y: cy - 52, text, color, big: !!big, life: 1.4 });
}
function burst(x, y, color, n = 16) {
  const [cx, cy] = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3.2;
    s.particles.push({ x: cx, y: cy - 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.6,
      r: 2 + Math.random() * 3.5, color, life: 0.8 + Math.random() * 0.5 });
  }
}

function refreshSelection() {
  const u = s.selected;
  s.preview = null; s.pathPreview = null;
  if (!u || !u.alive || s.g.phase !== 'player' || s.g.over) {
    s.moveTiles = null; s.targets = null; s.skillTiles = null; return;
  }
  s.moveTiles = u.moved || u.acted || s.mode === 'skill' ? null : reachable(s.g, u).filter(t => !(t.x === u.x && t.y === u.y));
  s.targets = u.acted || s.mode === 'skill' ? null : targetsInRange(s.g, u);
  if (s.mode === 'skill') {
    s.skillTiles = [];
    if (u.cls === 'Archer') for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++)
      if (Math.abs(x - u.x) + Math.abs(y - u.y) <= 3) s.skillTiles.push({ x, y });
    else if (u.cls === 'Mage') for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++)
      if (Math.abs(x - u.x) + Math.abs(y - u.y) <= 2) s.skillTiles.push({ x, y });
    else s.skillTiles = (u.cls === 'Knight' ? foes(s.g).filter(f => dist(u, f) === 1)
      : heroes(s.g).filter(h => dist(u, h) <= 3)).map(v => ({ x: v.x, y: v.y }));
  } else s.skillTiles = null;
  updateButtons();
}

function select(u) {
  s.selected = u; s.mode = 'idle'; s.hint = null;
  if (u) sfx.select();
  refreshSelection();
}

function animateMove(u, path, done) {
  if (!path || path.length < 2) { done && done(); return; }
  s.busy = true;
  let i = 0, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 130);
    const [ax, ay] = tileCenter(path[i][0], path[i][1]);
    const [bx, by] = tileCenter(path[i + 1][0], path[i + 1][1]);
    s.unitAnim[u.id] = { x: ax + (bx - ax) * k, y: ay + (by - ay) * k - Math.sin(k * Math.PI) * 7 };
    if (k >= 1) {
      i++; t0 = now;
      if (i >= path.length - 1) { delete s.unitAnim[u.id]; s.busy = false; done && done(); return; }
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function animateEvent(ev, done) {
  if (ev.type === 'move') { animateMove(ev.unit, ev.path, done); return; }
  const att = ev.att, def = ev.def;
  if (!att || !def) { done && done(); return; }
  const [ax, ay] = tileCenter(att.x, att.y), [dx, dy] = tileCenter(def.x, def.y);
  const ranged = Math.abs(att.x - def.x) + Math.abs(att.y - def.y) > 1;
  s.busy = true;
  let t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / (ranged ? 300 : 340));
    if (ranged) { // projectile trail
      const px = ax + (dx - ax) * k, py = ay - 26 + (dy - ay) * k - Math.sin(k * Math.PI) * 46;
      s.particles.push({ x: px, y: py, vx: 0, vy: 0, r: 4, color: att.side === 'hero' ? '#ffe9a8' : '#ff9f8a', life: 0.35 });
    } else {
      const lunge = Math.sin(k * Math.PI) * 26;
      const ang = Math.atan2(dy - ay, dx - ax);
      s.unitAnim[att.id] = { x: ax, y: ay, lunge: [Math.cos(ang) * lunge, Math.sin(ang) * lunge * 0.6] };
    }
    if (k < 1) { requestAnimationFrame(step); return; }
    delete s.unitAnim[att.id];
    if (ev.type === 'miss') { floatAt(def.x, def.y, 'MISS — cover!', '#dbeafe'); sfx.miss(); }
    else if (ev.type === 'heal') { floatAt(def.x, def.y, ev.label, '#57d977', true); burst(def.x, def.y, '#57d977'); sfx.heal(); }
    else {
      const label = ev.label ? `${ev.label} -${ev.dmg}` : `-${ev.dmg}${ev.preview && ev.preview.backstab ? ' BACKSTAB!' : ev.preview && ev.preview.flank ? ' FLANK!' : ''}`;
      floatAt(def.x, def.y, label, ev.died ? '#ffd34d' : '#ff6b5e', ev.died || (ev.preview && (ev.preview.flank || ev.preview.backstab)));
      burst(def.x, def.y, ev.died ? '#ffd34d' : '#ff8a70', ev.died ? 30 : 16);
      s.shake = ev.died ? 7 : 3.5;
      sfx.hit();
      if (ev.died) floatAt(def.x, def.y - 0.4, '☠ DEFEATED', '#ffd34d', true);
    }
    s.busy = false;
    setTimeout(() => done && done(), 190);
  };
  requestAnimationFrame(step);
}

function afterHeroAct(u) {
  u.acted = true;
  planIntents(s.g);
  checkEnd(s.g);
  if (s.g.over) { if (s.g.over.win) sfx.win(); refreshSelection(); updateButtons(); return; }
  const next = heroes(s.g).find(h => !h.acted);
  if (next) select(next); else { s.selected = null; refreshSelection(); }
  updateButtons();
}

function heroAttack(u, target) {
  const ev = attack(s.g, u, target);
  s.preview = null;
  animateEvent(ev, () => afterHeroAct(u));
}

function heroSkill(u, x, y) {
  const events = useSkill(s.g, u, x, y);
  if (!events.length) { s.hint = 'No valid target there — pick a highlighted tile.'; return; }
  s.mode = 'idle'; s.skillTiles = null; sfx.skill();
  let i = 0;
  const next = () => { if (i < events.length) animateEvent(events[i++], next); else afterHeroAct(u); };
  next();
}

function endTurn() {
  if (s.busy || s.g.phase !== 'player' || s.g.over || s.tutorial) return;
  s.g.phase = 'enemy'; s.selected = null; s.moveTiles = null; s.targets = null; s.preview = null;
  updateButtons();
  const queue = foes(s.g);
  let i = 0;
  const step = () => {
    if (s.g.over || i >= queue.length) {
      if (!s.g.over) { startPlayerTurn(s.g); const first = heroes(s.g)[0]; if (first) select(first); }
      else if (s.g.over.win) sfx.win();
      updateButtons(); refreshSelection();
      return;
    }
    const events = enemyAct(s.g, queue[i++]);
    let j = 0;
    const play = () => { if (j < events.length) animateEvent(events[j++], play); else setTimeout(step, 130); };
    play();
  };
  setTimeout(step, 420);
}

function restart(mapIndex) {
  s.g = newGame(mapIndex, 11 + mapIndex * 37);
  s.tutorial = false; s.floats = []; s.particles = []; s.mode = 'idle';
  select(heroes(s.g)[0]);
  updateButtons();
}

// --- input ---
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return [(ev.clientX - r.left) * 1280 / r.width, (ev.clientY - r.top) * 720 / r.height];
}

canvas.addEventListener('mousemove', ev => {
  const [px, py] = canvasPos(ev);
  const [tx, ty] = pixelToTile(px, py);
  hoverTile = [tx, ty];
  const u = s.selected;
  if (!u || s.busy || s.g.phase !== 'player') return;
  if (s.moveTiles) {
    const tile = s.moveTiles.find(t => t.x === tx && t.y === ty);
    s.pathPreview = tile ? tile.path : null;
  }
  if (s.targets && s.mode !== 'skill') {
    const target = s.targets.find(v => v.x === tx && v.y === ty);
    if (target) s.preview = { target, p: previewAttack(s.g, u, target) };
    else if (!s.previewLocked) s.preview = null;
  }
});

canvas.addEventListener('click', ev => {
  const [px, py] = canvasPos(ev);
  if (s.tutorial) { if (px > 520 && px < 760 && py > 512 && py < 556) { s.tutorial = false; select(heroes(s.g)[0]); } return; }
  if (s.g.over) {
    if (px > 470 && px < 810 && py > 400 && py < 450)
      restart(s.g.over.win && s.g.mapIndex < 2 ? s.g.mapIndex + 1 : 0);
    return;
  }
  if (s.busy || s.g.phase !== 'player') return;
  const [tx, ty] = pixelToTile(px, py);
  if (tx < 0 || ty < 0 || tx > 8 || ty > 6) return;
  s.cursor = [tx, ty];
  const clicked = unitAt(s.g, tx, ty);
  const u = s.selected;
  if (s.mode === 'skill' && u) { heroSkill(u, tx, ty); return; }
  if (clicked && clicked.side === 'hero') { select(clicked); return; }
  if (!u || u.acted) return;
  if (clicked && clicked.side === 'foe' && s.targets && s.targets.includes(clicked)) {
    if (s.preview && s.preview.target === clicked && s.previewLocked) { s.previewLocked = false; heroAttack(u, clicked); }
    else { s.preview = { target: clicked, p: previewAttack(s.g, u, clicked) }; s.previewLocked = true; sfx.select(); }
    return;
  }
  s.previewLocked = false; s.preview = null;
  if (s.moveTiles && !u.moved) {
    const tile = s.moveTiles.find(t => t.x === tx && t.y === ty);
    if (tile) {
      const path = moveUnit(s.g, u, tx, ty);
      s.moveTiles = null; s.pathPreview = null; sfx.move();
      animateMove(u, path, () => { planIntents(s.g); checkEnd(s.g); refreshSelection(); });
    }
  }
});

document.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (s.tutorial && (k === 'enter' || k === ' ')) { s.tutorial = false; select(heroes(s.g)[0]); return; }
  if (k === 'h') { s.tutorial = !s.tutorial; return; }
  if (k === 'm') { muted = !muted; updateButtons(); return; }
  if (s.busy || s.g.phase !== 'player' || s.g.over) return;
  if (k === ' ') { ev.preventDefault(); endTurn(); return; }
  if (k === 'tab') {
    ev.preventDefault();
    const hs = heroes(s.g).filter(h => !h.acted);
    if (hs.length) select(hs[(hs.indexOf(s.selected) + 1) % hs.length]);
    return;
  }
  if (k === 'escape') { s.mode = 'idle'; s.preview = null; s.previewLocked = false; refreshSelection(); return; }
  if (k === '1') { toggleSkill(); return; }
  if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
    ev.preventDefault();
    const cur = s.cursor || (s.selected ? [s.selected.x, s.selected.y] : [0, 0]);
    if (k === 'w' || k === 'arrowup') cur[1]--;
    if (k === 's' || k === 'arrowdown') cur[1]++;
    if (k === 'a' || k === 'arrowleft') cur[0]--;
    if (k === 'd' || k === 'arrowright') cur[0]++;
    s.cursor = [Math.max(0, Math.min(8, cur[0])), Math.max(0, Math.min(6, cur[1]))];
    return;
  }
  if (k === 'enter' && s.cursor) {
    const r = canvas.getBoundingClientRect();
    const [cx, cy] = tileCenter(s.cursor[0], s.cursor[1]);
    canvas.dispatchEvent(new MouseEvent('click', {
      clientX: r.left + cx * r.width / 1280, clientY: r.top + cy * r.height / 720, bubbles: true }));
  }
});

function toggleSkill() {
  const u = s.selected;
  if (!u || u.acted || u.cd > 0 || s.busy) { if (u && u.cd > 0) s.hint = `${u.skill} on cooldown (${u.cd} rounds).`; return; }
  s.mode = s.mode === 'skill' ? 'idle' : 'skill';
  s.hint = s.mode === 'skill' ? `✦ ${u.skill}: click a purple tile/target.` : null;
  sfx.select();
  refreshSelection();
  updateButtons();
}

function updateButtons() {
  const u = s.selected;
  $('btn-end').disabled = s.g.phase !== 'player' || !!s.g.over || s.tutorial;
  $('btn-skill').disabled = !u || u.acted || u.cd > 0 || s.g.phase !== 'player';
  $('btn-skill').textContent = u ? `✦ ${u.skill}${u.cd > 0 ? ` (${u.cd})` : ''} [1]` : '✦ Skill [1]';
  $('btn-wait').disabled = !u || u.acted || s.g.phase !== 'player';
  $('btn-mute').textContent = muted ? '🔇 Sound off [M]' : '🔊 Sound on [M]';
}
$('btn-end').addEventListener('click', endTurn);
$('btn-skill').addEventListener('click', toggleSkill);
$('btn-wait').addEventListener('click', () => { if (s.selected) afterHeroAct(s.selected); });
$('btn-restart').addEventListener('click', () => restart(s.g.mapIndex));
$('btn-help').addEventListener('click', () => { s.tutorial = !s.tutorial; });
$('btn-mute').addEventListener('click', () => { muted = !muted; updateButtons(); });

// --- deterministic screenshot scenes (?shot=1..4) — real game states, posed mid-battle ---
function setupShot(n) {
  s.tutorial = false;
  if (n === 1) { // cover: map 1, archer selected on highland, preview + intents + combo
    s.g = newGame(0, 11);
    const [knight, archer, mage, cleric] = heroes(s.g);
    knight.x = 4; knight.y = 3; archer.x = 3; archer.y = 1; mage.x = 3; mage.y = 5; cleric.x = 2; cleric.y = 3;
    const fs = foes(s.g);
    fs[0].x = 5; fs[0].y = 3; fs[0].hp = 19; fs[1].x = 5; fs[1].y = 1; fs[1].hp = 12;
    fs[2].x = 7; fs[2].y = 4; fs[3].x = 6; fs[3].y = 6; fs[4].x = 6; fs[4].y = 5; fs[4].hp = 24;
    s.g.combo = 2; s.g.round = 3;
    s.g.log.push('Bram hit Brute for 8 (FLANK)', 'Sylvi hit Skirmisher for 9 — combo x2!');
    planIntents(s.g);
    select(archer);
    s.preview = { target: fs[1], p: previewAttack(s.g, archer, fs[1]) };
    s.previewLocked = true;
    floatAt(fs[0].x, fs[0].y, '-8 FLANK!', '#ffb84d', true);
    burst(fs[0].x, fs[0].y, '#ffb84d', 14);
  } else if (n === 2) { // map 2 survive, mage frost-nova targeting
    s.g = newGame(1, 48);
    const [knight, archer, mage, cleric] = heroes(s.g);
    knight.x = 4; knight.y = 3; archer.x = 2; archer.y = 1; mage.x = 5; mage.y = 3; cleric.x = 4; cleric.y = 5;
    cleric.hp = 15;
    const fs = foes(s.g);
    fs[0].x = 2; fs[0].y = 3; fs[1].x = 6; fs[1].y = 2; fs[1].hp = 11; fs[2].x = 7; fs[2].y = 5;
    fs[3].x = 1; fs[3].y = 5; fs[4].x = 6; fs[4].y = 4; fs[4].hp = 22; fs[5].x = 1; fs[5].y = 2;
    s.g.round = 3; s.g.combo = 1;
    s.g.log.push('Round 3 of 5 — hold the Banner Stone!', 'Mira was hexed for 9.');
    planIntents(s.g);
    select(mage);
    s.mode = 'skill'; refreshSelection();
    s.hint = '✦ Frost Nova: freeze every foe within 2 tiles (damage + slow).';
    floatAt(cleric.x, cleric.y, '-9', '#ff6b5e');
  } else if (n === 3) { // map 3 extract vs the Warlord, knight backstab preview
    s.g = newGame(2, 85);
    const [knight, archer, mage, cleric] = heroes(s.g);
    knight.x = 5; knight.y = 3; archer.x = 4; archer.y = 1; mage.x = 3; mage.y = 4; cleric.x = 4; cleric.y = 5;
    knight.hp = 26; mage.hp = 14;
    const fs = foes(s.g);
    fs[0].x = 6; fs[0].y = 3; fs[0].hp = 31; fs[0].facing = 1;
    fs[1].x = 6; fs[1].y = 1; fs[2].x = 7; fs[2].y = 5; fs[3].x = 5; fs[3].y = 5; fs[3].hp = 9;
    s.g.round = 6; s.g.combo = 3; s.g.kills = 2;
    s.g.log.push('Warlord Vex blocks the gate!', 'Combo x3 — strike from behind!');
    planIntents(s.g);
    select(knight);
    s.preview = { target: fs[0], p: previewAttack(s.g, knight, fs[0]) };
    s.previewLocked = true;
    floatAt(archer.x, archer.y, 'EXIT →', '#ffd34d');
  } else { // shot 4: victory screen after map 1
    s.g = newGame(0, 11);
    const [knight, archer, mage, cleric] = heroes(s.g);
    knight.x = 5; knight.y = 3; archer.x = 4; archer.y = 1; mage.x = 4; mage.y = 5; cleric.x = 3; cleric.y = 3;
    for (const f of foes(s.g)) { f.alive = false; f.hp = 0; }
    s.g.round = 5; s.g.kills = 5; s.g.comboBest = 4;
    checkEnd(s.g);
    s.selected = null; refreshSelection();
  }
  updateButtons();
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) setupShot(Number(shot));
else select(heroes(s.g)[0]);
updateButtons();

// expose for headless verification
window.__bannerfall = { state: s, endTurn, restart, select };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  for (const fl of s.floats) { fl.y -= 34 * dt; fl.life -= dt * 0.75; }
  s.floats = s.floats.filter(f => f.life > 0);
  for (const p of s.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life -= dt; }
  s.particles = s.particles.filter(p => p.life > 0);
  if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 26);
  draw(ctx, s, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
