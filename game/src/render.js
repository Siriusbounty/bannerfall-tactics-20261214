// Bannerfall Tactics — canvas renderer: 2.5D extruded board, class sprites, telegraphs, HUD panels.
import { W, H, terrainAt, heroes, foes, turnOrder, previewAttack, effectiveRange } from './engine.js';

export const TILE_W = 80, TILE_H = 64, OX = 24, OY = 104;
export const tileCenter = (x, y) => [OX + x * TILE_W + TILE_W / 2, OY + y * TILE_H + TILE_H / 2];
export const pixelToTile = (px, py) => [Math.floor((px - OX) / TILE_W), Math.floor((py - OY) / TILE_H)];

const TILE_COLORS = {
  '.': ['#7ec850', '#6db843'], 'F': ['#4e9e4f', '#418a43'], '^': ['#c9b458', '#b39e45'],
  '~': ['#3d9be9', '#2f83cc'], 'B': ['#e8dcc0', '#d6c69e'], 'G': ['#ffe9a8', '#f2cf6e'], '#': ['#9a8f85', '#7d7268'],
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawTerrainIcon(ctx, ch, cx, cy, t) {
  ctx.save(); ctx.translate(cx, cy);
  if (ch === 'F') { // pine trees
    for (const [ox, oy, s] of [[-16, 6, 0.8], [14, 8, 0.65], [0, -4, 1]]) {
      ctx.fillStyle = '#6b4a2b'; ctx.fillRect(ox - 2, oy + 8 * s, 4, 8 * s);
      ctx.fillStyle = '#1e6b34';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(ox, oy - 22 * s + i * 9 * s); ctx.lineTo(ox - (15 - i * 3) * s, oy + 2 * s + i * 7 * s);
        ctx.lineTo(ox + (15 - i * 3) * s, oy + 2 * s + i * 7 * s); ctx.closePath(); ctx.fill();
      }
    }
  } else if (ch === '^') { // highland peak + flag
    ctx.fillStyle = '#a8893c'; ctx.beginPath(); ctx.moveTo(-26, 16); ctx.lineTo(0, -20); ctx.lineTo(26, 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff6dd'; ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(0, -20); ctx.lineTo(8, -9); ctx.lineTo(0, -4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5b4326'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, -32); ctx.stroke();
    ctx.fillStyle = '#e83e3e'; ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(14, -28); ctx.lineTo(0, -24); ctx.closePath(); ctx.fill();
  } else if (ch === '~') { // river waves
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (const oy of [-12, 2, 16]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) ctx.lineTo(-26 + i * 13, oy + Math.sin(t / 300 + i + oy) * 3);
      ctx.stroke();
    }
  } else if (ch === 'B') { // banner stone
    ctx.fillStyle = '#8d8272'; rr(ctx, -14, 2, 28, 16, 4); ctx.fill();
    ctx.strokeStyle = '#5b4326'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = '#2f6fd6'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(26, -27); ctx.lineTo(0, -19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('★', 9, -24);
  } else if (ch === 'G') { // escape gate arch
    ctx.fillStyle = '#b8862e'; ctx.fillRect(-26, -26, 9, 44); ctx.fillRect(17, -26, 9, 44);
    ctx.fillStyle = '#e0a83c'; rr(ctx, -30, -36, 60, 13, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,.55)'; ctx.fillRect(-17, -23, 34, 41);
    ctx.fillStyle = '#7a5510'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('EXIT', 0, -26);
  } else if (ch === '#') { // ruined wall
    ctx.fillStyle = '#6e6257';
    ctx.fillRect(-30, -8, 60, 26); ctx.fillRect(-30, -20, 18, 12); ctx.fillRect(6, -16, 24, 8);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-30, 5); ctx.lineTo(30, 5); ctx.moveTo(-8, -8); ctx.lineTo(-8, 18); ctx.moveTo(16, -8); ctx.lineTo(16, 18); ctx.stroke();
  } else { // meadow tufts + flowers
    ctx.strokeStyle = 'rgba(30,90,30,.5)'; ctx.lineWidth = 2;
    for (const ox of [-22, 4, 24]) { ctx.beginPath(); ctx.moveTo(ox, 16); ctx.lineTo(ox - 3, 6); ctx.moveTo(ox + 4, 16); ctx.lineTo(ox + 7, 7); ctx.stroke(); }
    ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(-12, -14, 3, 0, 7); ctx.arc(18, -8, 2.5, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// Distinct class silhouettes drawn from primitives — no external art assets.
function drawSprite(ctx, u, cx, cy, t, lunge) {
  const bob = Math.sin(t / 380 + u.id * 1.7) * 2;
  const x = cx + (lunge ? lunge[0] : 0), y = cy + bob + (lunge ? lunge[1] : 0);
  const f = u.facing || 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(f, 1);
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 24, 20, 6, 0, 0, 7); ctx.fill();
  const c = u.color;
  // cloak / body
  ctx.fillStyle = c;
  ctx.beginPath(); ctx.moveTo(-13, 24); ctx.quadraticCurveTo(-16, -6, -7, -14); ctx.lineTo(8, -14);
  ctx.quadraticCurveTo(16, -4, 13, 24); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(-13, 12, 26, 5); // belt shadow
  // head
  ctx.fillStyle = u.side === 'foe' ? '#d9a077' : '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -21, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#26221f';
  ctx.beginPath(); ctx.arc(3.5, -22, 1.6, 0, 7); ctx.fill(); // eye
  if (u.cls === 'Knight') {
    ctx.fillStyle = '#c7d3e0'; ctx.beginPath(); ctx.arc(0, -23, 10.5, Math.PI, 0); ctx.fill(); ctx.fillRect(-10.5, -23, 21, 4);
    ctx.fillStyle = '#e83e3e'; ctx.beginPath(); ctx.moveTo(-2, -33); ctx.quadraticCurveTo(-16, -30, -15, -18); ctx.quadraticCurveTo(-8, -26, -2, -27); ctx.closePath(); ctx.fill(); // plume
    ctx.fillStyle = '#8fa9c4'; rr(ctx, 8, -10, 15, 24, 5); ctx.fill(); // shield
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('★', 15.5, 6);
    ctx.strokeStyle = '#dfe9f5'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(-22, -16); ctx.stroke(); // sword
  } else if (u.cls === 'Archer') {
    ctx.fillStyle = '#2e7d46'; ctx.beginPath(); ctx.moveTo(-11, -16); ctx.quadraticCurveTo(0, -36, 11, -16); ctx.quadraticCurveTo(0, -22, -11, -16); ctx.fill(); // hood
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(16, -6, 17, -1.25, 1.25); ctx.stroke(); // bow
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(16 + 17 * Math.cos(-1.25), -6 + 17 * Math.sin(-1.25)); ctx.lineTo(16 + 17 * Math.cos(1.25), -6 + 17 * Math.sin(1.25)); ctx.stroke();
    ctx.strokeStyle = '#5b4326'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(20, -6); ctx.stroke(); // arrow
  } else if (u.cls === 'Mage') {
    ctx.fillStyle = '#6d3fc4'; ctx.beginPath(); ctx.moveTo(-13, -26); ctx.lineTo(3, -46); ctx.lineTo(13, -26); ctx.closePath(); ctx.fill(); // hat
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(3, -46, 3.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(18, -26); ctx.stroke(); // staff
    ctx.fillStyle = '#7dd7ff'; ctx.beginPath(); ctx.arc(18, -30, 6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(16, -32, 2, 0, 7); ctx.fill();
  } else if (u.cls === 'Cleric') {
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -34, 9, 3.5, 0, 0, 7); ctx.stroke(); // halo
    ctx.fillStyle = '#fff6dd'; ctx.beginPath(); ctx.moveTo(-13, 24); ctx.lineTo(0, -12); ctx.lineTo(13, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8b93c'; ctx.fillRect(-2, -4, 4, 16); ctx.fillRect(-7, 1, 14, 4); // sun cross
    ctx.strokeStyle = '#b8862e'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(15, 18); ctx.lineTo(18, -14); ctx.stroke();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(18, -18, 5.5, 0, 7); ctx.fill();
  } else if (u.kind === 'warlord') {
    ctx.fillStyle = '#7a1420'; ctx.beginPath(); ctx.moveTo(-14, 24); ctx.quadraticCurveTo(-24, -10, -8, -18); ctx.lineTo(-4, 24); ctx.closePath(); ctx.fill(); // cape
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.moveTo(-10, -27); ctx.lineTo(-10, -38); ctx.lineTo(-4, -30); ctx.lineTo(0, -40); ctx.lineTo(4, -30); ctx.lineTo(10, -38); ctx.lineTo(10, -27); ctx.closePath(); ctx.fill(); // crown
    ctx.strokeStyle = '#dfe9f5'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(13, 4); ctx.lineTo(27, -20); ctx.stroke(); // greatsword
    ctx.fillStyle = '#3a3f4a'; rr(ctx, -8, -14, 17, 20, 4); ctx.fill();
  } else if (u.kind === 'brute') {
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -28); ctx.quadraticCurveTo(-18, -34, -17, -24); ctx.stroke(); // horns
    ctx.beginPath(); ctx.moveTo(8, -28); ctx.quadraticCurveTo(18, -34, 17, -24); ctx.stroke();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(14, 16); ctx.lineTo(22, -12); ctx.stroke(); // club
    ctx.fillStyle = '#5b4326'; ctx.beginPath(); ctx.arc(23, -15, 7, 0, 7); ctx.fill();
  } else if (u.kind === 'hexer') {
    ctx.fillStyle = '#8e1e5a'; ctx.beginPath(); ctx.moveTo(-12, -16); ctx.quadraticCurveTo(-4, -40, 12, -30); ctx.quadraticCurveTo(14, -18, 11, -14); ctx.quadraticCurveTo(0, -21, -12, -16); ctx.fill();
    ctx.fillStyle = '#ff5e9c'; ctx.beginPath(); ctx.arc(17, -18, 6, 0, 7); ctx.fill(); // hex orb
    ctx.fillStyle = '#fff'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✦', 17, -15);
  } else { // skirmisher
    ctx.fillStyle = '#8a4b16'; ctx.fillRect(-10, -30, 20, 7); // headband
    ctx.fillStyle = '#e83e3e'; ctx.beginPath(); ctx.moveTo(-10, -27); ctx.lineTo(-20, -14); ctx.lineTo(-13, -12); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#dfe9f5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(24, -8); ctx.stroke(); // dagger
    ctx.beginPath(); ctx.moveTo(-12, 4); ctx.lineTo(-22, -4); ctx.stroke();
  }
  ctx.restore();
  // name + HP bar (unflipped, always readable)
  ctx.save(); ctx.textAlign = 'center';
  ctx.font = 'bold 12px system-ui';
  const label = u.side === 'hero' ? `${u.name} · ${u.cls}` : u.cls;
  const tw = ctx.measureText(label).width + 12;
  ctx.fillStyle = u.side === 'hero' ? 'rgba(18,52,110,.88)' : 'rgba(110,22,22,.88)';
  rr(ctx, cx - tw / 2, cy - 58, tw, 17, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, cx, cy - 45.5);
  const bw = 52, pct = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(ctx, cx - bw / 2, cy + 27, bw, 9, 4); ctx.fill();
  ctx.fillStyle = pct > 0.5 ? '#57d977' : pct > 0.25 ? '#ffb84d' : '#ff5e5e';
  if (pct > 0) { rr(ctx, cx - bw / 2 + 1, cy + 28, (bw - 2) * pct, 7, 3); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 9px system-ui'; ctx.fillText(`${u.hp}/${u.maxHp}`, cx, cy + 34.5);
  const badges = [];
  if (u.stunned > 0) badges.push('💫');
  if (u.slowed > 0) badges.push('❄');
  if (u.side === 'hero' && u.acted) badges.push('✓');
  if (badges.length) { ctx.font = '14px system-ui'; ctx.fillText(badges.join(' '), cx + 30, cy - 34); }
  ctx.restore();
}

function drawBoard(ctx, s, t) {
  const g = s.g;
  // extruded south edge first (2.5D depth), then tile tops
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = g.map.rows[y][x];
    ctx.fillStyle = 'rgba(60,40,20,.55)';
    ctx.fillRect(OX + x * TILE_W + 2, OY + y * TILE_H + TILE_H - 2, TILE_W - 4, 10);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = g.map.rows[y][x];
    const [c1, c2] = TILE_COLORS[ch];
    const px = OX + x * TILE_W, py = OY + y * TILE_H;
    const grad = ctx.createLinearGradient(px, py, px, py + TILE_H);
    grad.addColorStop(0, c1); grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    rr(ctx, px + 1.5, py + 1.5, TILE_W - 3, TILE_H - 3, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
    const [cx, cy] = tileCenter(x, y);
    drawTerrainIcon(ctx, ch, cx, cy + 4, t);
  }
  // movement / target overlays — translucent so the board stays readable
  if (s.moveTiles) for (const tile of s.moveTiles) {
    const px = OX + tile.x * TILE_W, py = OY + tile.y * TILE_H;
    ctx.fillStyle = 'rgba(70,160,255,.34)'; rr(ctx, px + 3, py + 3, TILE_W - 6, TILE_H - 6, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath();
    ctx.arc(px + TILE_W / 2, py + TILE_H / 2, 5, 0, 7); ctx.fill();
  }
  if (s.skillTiles) for (const tile of s.skillTiles) {
    const px = OX + tile.x * TILE_W, py = OY + tile.y * TILE_H;
    ctx.fillStyle = 'rgba(192,125,255,.42)'; rr(ctx, px + 3, py + 3, TILE_W - 6, TILE_H - 6, 8); ctx.fill();
    ctx.strokeStyle = '#c07dff'; ctx.lineWidth = 2; ctx.stroke();
  }
  // path preview dots to hovered tile
  if (s.pathPreview && s.pathPreview.length > 1) {
    ctx.fillStyle = '#fff';
    for (const [x, y] of s.pathPreview.slice(1)) {
      const [cx, cy] = tileCenter(x, y);
      ctx.beginPath(); ctx.arc(cx, cy + 18, 4.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2f6fd6'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // enemy intent telegraphs: dashed arrow from each foe to its announced target
  for (const f of foes(g)) {
    if (!f.intent || !f.intent.targetId) continue;
    const target = g.units.find(u => u.id === f.intent.targetId && u.alive);
    if (!target) continue;
    const [x1, y1] = tileCenter(f.x, f.y), [x2, y2] = tileCenter(target.x, target.y);
    const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 34;
    ctx.save();
    ctx.strokeStyle = f.intent.kind === 'attack' ? 'rgba(255,60,50,.95)' : 'rgba(255,150,50,.8)';
    ctx.lineWidth = f.intent.kind === 'attack' ? 3.5 : 2.5;
    ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t / 40;
    ctx.beginPath(); ctx.moveTo(x1, y1 - 30); ctx.quadraticCurveTo(mx, my, x2, y2 - 34); ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(y2 - 34 - my, x2 - mx);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath(); ctx.moveTo(x2, y2 - 34);
    ctx.lineTo(x2 - 13 * Math.cos(ang - 0.42), y2 - 34 - 13 * Math.sin(ang - 0.42));
    ctx.lineTo(x2 - 13 * Math.cos(ang + 0.42), y2 - 34 - 13 * Math.sin(ang + 0.42));
    ctx.closePath(); ctx.fill();
    ctx.font = '15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(f.intent.icon, mx, my + 4);
    ctx.restore();
  }
  // attackable targets pulse red; hovered target gets the preview ring
  if (s.targets) for (const v of s.targets) {
    const [cx, cy] = tileCenter(v.x, v.y);
    ctx.strokeStyle = `rgba(255,70,60,${0.65 + Math.sin(t / 180) * 0.3})`; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, 30, 11, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ff4640'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('⚔', cx + 30, cy - 30);
  }
  // units sorted by row so southern sprites overlap northern ones
  const sorted = [...g.units].filter(u => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    let [cx, cy] = tileCenter(u.x, u.y);
    const anim = s.unitAnim && s.unitAnim[u.id];
    if (anim) { cx = anim.x; cy = anim.y; }
    if (s.selected && s.selected.id === u.id) {
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(cx, cy + 22, 34, 13, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('▼', cx, cy - 66 + Math.sin(t / 200) * 3);
    }
    drawSprite(ctx, u, cx, cy - 2, t, anim && anim.lunge);
  }
  // keyboard cursor
  if (s.cursor) {
    const px = OX + s.cursor[0] * TILE_W, py = OY + s.cursor[1] * TILE_H;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([8, 5]);
    rr(ctx, px + 4, py + 4, TILE_W - 8, TILE_H - 8, 8); ctx.stroke(); ctx.setLineDash([]);
  }
  // particles + floating combat text
  for (const p of s.particles || []) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const fl of s.floats || []) {
    ctx.globalAlpha = Math.max(0, Math.min(1, fl.life));
    ctx.font = `900 ${fl.big ? 30 : 22}px system-ui`;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.65)';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color; ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(16,24,44,.92)'; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,180,255,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  if (title) {
    ctx.fillStyle = '#ffd34d'; ctx.font = '900 14px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(title, x + 14, y + 22);
  }
}

function drawHud(ctx, s, t) {
  const g = s.g;
  // header banner
  const grad = ctx.createLinearGradient(0, 0, 1280, 0);
  grad.addColorStop(0, '#16294d'); grad.addColorStop(0.55, '#274b8f'); grad.addColorStop(1, '#16294d');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1280, 92);
  ctx.fillStyle = '#ffd34d'; ctx.font = '900 34px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('🏳 BANNERFALL TACTICS', 24, 42);
  ctx.fillStyle = '#dbeafe'; ctx.font = 'bold 16px system-ui';
  ctx.fillText(`${g.map.title} — ${g.map.objective}`, 26, 70);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff'; ctx.font = '900 22px system-ui';
  ctx.fillText(`ROUND ${g.round}${g.map.kind === 'survive' ? ' / ' + g.map.rounds : ''}`, 1254, 38);
  ctx.font = 'bold 15px system-ui';
  ctx.fillStyle = g.phase === 'player' ? '#57d977' : '#ff9f43';
  ctx.fillText(g.over ? (g.over.win ? '★ VICTORY' : '✖ DEFEAT') : g.phase === 'player' ? '▶ YOUR TURN — move + act with each hero' : '▶ ENEMY TURN', 1254, 64);
  if (g.combo > 0) {
    ctx.fillStyle = '#ffb84d'; ctx.font = '900 19px system-ui';
    ctx.fillText(`🔥 COMBO x${g.combo}  (+${g.combo} dmg next hit)`, 1254, 88);
  }
  // turn order strip under the board
  ctx.textAlign = 'left'; ctx.fillStyle = '#dbeafe'; ctx.font = '900 13px system-ui';
  ctx.fillText('TURN ORDER', 24, 578);
  let tx = 118;
  for (const u of turnOrder(g)) {
    const done = u.side === 'hero' ? u.acted : g.phase === 'player';
    ctx.fillStyle = u.side === 'hero' ? (done ? '#33507e' : '#2f6fd6') : '#8e2f28';
    rr(ctx, tx, 562, 96, 24, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(`${u.side === 'hero' ? '●' : '◆'} ${u.name}`, tx + 48, 578);
    tx += 102;
    if (tx > 660) break;
  }
  // right column
  const RX = 764, RW = 492;
  panel(ctx, RX, 104, RW, 118, '⚠ ENEMY INTENT — telegraphed before you commit');
  ctx.font = 'bold 14.5px system-ui'; ctx.textAlign = 'left';
  foes(g).slice(0, 5).forEach((f, i) => {
    ctx.fillStyle = f.intent && f.intent.kind === 'attack' ? '#ff8a80' : '#ffd9a0';
    ctx.fillText(`${f.cls} (${f.hp} HP): ${f.intent ? f.intent.label : '—'}`, RX + 16, 150 + i * 19);
  });
  // selected unit card / damage preview
  const sel = s.selected;
  panel(ctx, RX, 232, RW, 168, sel ? `SELECTED — ${sel.name} the ${sel.cls}` : 'SELECT A HERO');
  ctx.textAlign = 'left';
  if (sel) {
    ctx.fillStyle = sel.color; ctx.beginPath(); ctx.arc(RX + 40, 292, 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 20px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(sel.cls[0], RX + 40, 299);
    ctx.textAlign = 'left'; ctx.font = 'bold 15px system-ui'; ctx.fillStyle = '#eaf2ff';
    const terr = terrainAt(g, sel.x, sel.y);
    ctx.fillText(`HP ${sel.hp}/${sel.maxHp}   ATK ${sel.atk}   DEF ${sel.def}   MOVE ${sel.move}   RANGE ${effectiveRange(g, sel)}`, RX + 76, 282);
    ctx.fillStyle = '#a9c6f5';
    ctx.fillText(`Standing on ${terr.name}${terr.def ? ` (+${terr.def} DEF)` : ''}${terr.high ? ' (+1 range, +2 dmg downhill)' : ''}${terr.banner ? ' (+2 dmg)' : ''}`, RX + 76, 304);
    ctx.fillStyle = sel.cd > 0 ? '#8fa3c4' : '#c07dff'; ctx.font = '900 15px system-ui';
    ctx.fillText(`✦ ${sel.skill}${sel.cd > 0 ? ` — cooldown ${sel.cd}` : ' — READY (key 1 / Skill button)'}`, RX + 16, 332);
    ctx.fillStyle = '#c9d9f6'; ctx.font = '14px system-ui';
    ctx.fillText(sel.skillDesc, RX + 16, 354);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14px system-ui';
    ctx.fillText(s.hint || 'Blue tiles = move · Red ⚔ = attack · Flank +25% · Backstab +50%', RX + 16, 382);
  } else {
    ctx.fillStyle = '#c9d9f6'; ctx.font = '15px system-ui';
    ctx.fillText('Click a hero (or press Tab). Blue tiles show movement,', RX + 16, 282);
    ctx.fillText('red ⚔ marks show who they can strike this turn.', RX + 16, 304);
    ctx.fillText('Forest = cover + evasion · Highland = range · River blocks', RX + 16, 330);
    ctx.fillText('movement · Banner Stone = +2 damage · flank & backstab!', RX + 16, 352);
  }
  // damage preview box
  if (s.preview && sel) {
    const { target, p } = s.preview;
    ctx.fillStyle = 'rgba(120,20,20,.94)'; rr(ctx, RX, 410, RW, 86, 14); ctx.fill();
    ctx.strokeStyle = '#ff8a80'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 19px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`⚔ ${sel.name} → ${target.cls}: ${p.dmg} damage · ${p.hit}% hit${p.lethal ? ' · LETHAL ☠' : ''}`, RX + 16, 440);
    ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#ffd9d4';
    ctx.fillText(p.notes.length ? p.notes.join(' · ') : 'Clean hit — flank or take highland for bonus damage', RX + 16, 466);
    ctx.fillText('Click the target again to strike · Esc to cancel', RX + 16, 486);
  } else {
    panel(ctx, RX, 410, RW, 86, 'BATTLE LOG');
    ctx.font = '13.5px system-ui'; ctx.fillStyle = '#c9d9f6'; ctx.textAlign = 'left';
    g.log.slice(-3).forEach((line, i) => ctx.fillText(line.slice(0, 60), RX + 16, 452 + i * 18));
  }
  // heroes status row
  panel(ctx, RX, 506, RW, 84, 'YOUR BANNER COMPANY');
  heroes(g).forEach((u, i) => {
    const x = RX + 16 + i * 120;
    ctx.fillStyle = u.acted ? '#33507e' : u.color; rr(ctx, x, 536, 110, 42, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 13px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(`${u.name} ${u.cls}`, x + 55, 554);
    ctx.font = 'bold 12px system-ui';
    ctx.fillText(`${u.hp}/${u.maxHp} HP${u.acted ? ' ✓ done' : ''}`, x + 55, 571);
  });
  const dead = g.units.filter(u => u.side === 'hero' && !u.alive).length;
  if (dead) { ctx.fillStyle = '#ff8a80'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`${dead} hero(es) fallen`, RX + 16, 530); }
}

function drawOverlay(ctx, s) {
  const g = s.g;
  if (s.tutorial) {
    ctx.fillStyle = 'rgba(8,14,30,.72)'; ctx.fillRect(0, 92, 1280, 628);
    panel(ctx, 290, 150, 700, 420, null);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd34d'; ctx.font = '900 34px system-ui';
    ctx.fillText('🏳 BANNERFALL TACTICS', 640, 205);
    ctx.fillStyle = '#eaf2ff'; ctx.font = '17px system-ui';
    const lines = [
      'Four heroes. Three maps. Every enemy telegraphs its intent',
      'with a dashed arrow — read the board, then out-position it.',
      '',
      '🖱 Click a hero → blue tiles move, red ⚔ targets attack.',
      '⚔ Flank (+25%) and backstab (+50%) reward positioning.',
      '🌲 Forest gives cover · ⛰ Highland extends range · ★ Banner +2 dmg.',
      '✦ Each hero has a cooldown skill. Chain hits to build COMBO.',
      '⌨ Tab cycle hero · Arrows + Enter · Space end turn · H help.',
      '',
      'Map 1 eliminate · Map 2 survive 5 rounds · Map 3 escape.',
    ];
    lines.forEach((l, i) => ctx.fillText(l, 640, 248 + i * 27));
    ctx.fillStyle = '#57d977'; rr(ctx, 520, 512, 240, 44, 12); ctx.fill();
    ctx.fillStyle = '#0b2a16'; ctx.font = '900 19px system-ui';
    ctx.fillText('▶  START BATTLE', 640, 541);
  }
  if (g.over) {
    ctx.fillStyle = 'rgba(8,14,30,.66)'; ctx.fillRect(0, 92, 1280, 628);
    panel(ctx, 340, 210, 600, 300, null);
    ctx.textAlign = 'center';
    ctx.fillStyle = g.over.win ? '#ffd34d' : '#ff8a80'; ctx.font = '900 46px system-ui';
    ctx.fillText(g.over.win ? '★ VICTORY ★' : '✖ DEFEAT', 640, 285);
    ctx.fillStyle = '#eaf2ff'; ctx.font = '18px system-ui';
    ctx.fillText(g.over.reason, 640, 328);
    ctx.font = 'bold 16px system-ui'; ctx.fillStyle = '#a9c6f5';
    ctx.fillText(`Rounds: ${g.round} · Foes defeated: ${g.kills} · Best combo: x${g.comboBest}`, 640, 362);
    ctx.fillStyle = '#57d977'; rr(ctx, 470, 400, 340, 50, 12); ctx.fill();
    ctx.fillStyle = '#0b2a16'; ctx.font = '900 19px system-ui';
    ctx.fillText(g.over.win && g.mapIndex < 2 ? '▶  NEXT MAP' : '↻  PLAY AGAIN', 640, 432);
  }
}

export function draw(ctx, s, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#1b3358'); sky.addColorStop(0.35, '#2c5a3c'); sky.addColorStop(1, '#173d24');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1280, 720);
  // distant hills + banner poles behind the board
  ctx.fillStyle = 'rgba(255,255,255,.07)';
  ctx.beginPath(); ctx.ellipse(180, 120, 300, 60, 0, Math.PI, 0); ctx.ellipse(620, 116, 340, 70, 0, Math.PI, 0); ctx.fill();
  ctx.save();
  if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
  drawBoard(ctx, s, t);
  ctx.restore();
  drawHud(ctx, s, t);
  drawOverlay(ctx, s);
}
