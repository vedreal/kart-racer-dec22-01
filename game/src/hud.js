// Everything drawn over the race: lap counter, position, item slot, minimap,
// standings, countdown lights, menus, help and the results table.

import { CUP_POINTS, DIFFICULTIES, DRIFT_TIERS, FONT, ITEMS, PLAYER_COLOURS, TRACKS, VIEW } from './config.js';
import { roundRect } from './render.js';
import { formatTime, standings } from './world.js';

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function panel(ctx, x, y, w, h, alpha) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = `rgba(13,32,46,${alpha ?? 0.78})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,220,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, align, weight) {
  ctx.font = `${weight || 800} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(8,22,34,0.8)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = colour || '#ffffff';
  ctx.fillText(str, x, y);
}

/** Little painted icons for every item, shared by the slot and the help page. */
export function drawItemIcon(ctx, id, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 54, size / 54);
  if (id === 'pepper' || id === 'peppers3') {
    const spots = id === 'pepper' ? [[0, 0]] : [[-13, 8], [13, 8], [0, -11]];
    for (const [ox, oy] of spots) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(0.6);
      ctx.fillStyle = '#e2543e';
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.quadraticCurveTo(17, -6, 9, 14);
      ctx.quadraticCurveTo(3, 24, -7, 20);
      ctx.quadraticCurveTo(4, 4, -6, -14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2e9e5b';
      ctx.beginPath(); ctx.ellipse(0, -20, 10, 6, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else if (id === 'firefly') {
    ctx.fillStyle = 'rgba(220,245,255,0.75)';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(-2, side * 15, 15, 7, side * 0.55, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#5d4a1f';
    ctx.beginPath(); ctx.ellipse(2, 0, 18, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath(); ctx.arc(-13, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d4a1f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(16, -4); ctx.quadraticCurveTo(26, -14, 30, -20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, 4); ctx.quadraticCurveTo(26, 14, 30, 20); ctx.stroke();
  } else if (id === 'bubble') {
    const grad = ctx.createRadialGradient(-8, -10, 3, 0, 0, 26);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.5, 'rgba(140,225,255,0.45)');
    grad.addColorStop(1, 'rgba(80,170,255,0.25)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#bdeaff';
    ctx.lineWidth = 3; ctx.stroke();
  } else if (id === 'kelp') {
    for (let i = 0; i < 5; i += 1) {
      const a = i * 1.26;
      ctx.strokeStyle = i % 2 ? '#2e9e5b' : '#57c46a';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.cos(a) * 14, Math.sin(a) * 12, Math.cos(a) * 26, Math.sin(a) * 22);
      ctx.stroke();
    }
  } else if (id === 'crown') {
    ctx.fillStyle = '#ffd75e';
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-24, 16); ctx.lineTo(-24, -12); ctx.lineTo(-11, 2); ctx.lineTo(0, -20);
    ctx.lineTo(11, 2); ctx.lineTo(24, -12); ctx.lineTo(24, 16);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath(); ctx.arc(0, 7, 5, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'gale') {
    ctx.strokeStyle = '#bdeaff';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const [yy, len] of [[-15, 34], [0, 44], [15, 30]]) {
      ctx.beginPath();
      ctx.moveTo(-len / 2, yy);
      ctx.lineTo(len / 2 - 8, yy);
      ctx.arc(len / 2 - 8, yy - 7, 7, Math.PI / 2, Math.PI * 1.7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMinimap(ctx, state) {
  const w = 196;
  const h = 150;
  const x = VIEW.width - w - 22;
  const y = VIEW.height - h - 22;
  panel(ctx, x, y, w, h, 0.66);
  const b = state.track.bounds;
  const scale = Math.min((w - 28) / (b.maxX - b.minX), (h - 28) / (b.maxY - b.minY));
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = y + h / 2 - ((b.minY + b.maxY) / 2) * scale;
  ctx.beginPath();
  state.track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(ox + s.x * scale, oy + s.y * scale);
    else if (i % 3 === 0) ctx.lineTo(ox + s.x * scale, oy + s.y * scale);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,246,220,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#33566e';
  ctx.lineWidth = 4;
  ctx.stroke();
  const pier = state.track.pier;
  ctx.strokeStyle = '#e8b06a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox + pier.ax * scale, oy + pier.ay * scale);
  ctx.lineTo(ox + pier.bx * scale, oy + pier.by * scale);
  ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    const dotX = Math.max(x + 10, Math.min(x + w - 10, ox + kart.x * scale));
    const dotY = Math.max(y + 10, Math.min(y + h - 10, oy + kart.y * scale));
    ctx.beginPath();
    ctx.arc(dotX, dotY, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawStandings(ctx, state) {
  const x = 22;
  const y = 118;
  panel(ctx, x, y, 196, 8 * 27 + 16, 0.62);
  standings(state).forEach((kart, i) => {
    const rowY = y + 24 + i * 27;
    if (kart.isPlayer) {
      roundRect(ctx, x + 6, rowY - 12, 184, 24, 8);
      ctx.fillStyle = 'rgba(255,215,94,0.28)';
      ctx.fill();
    }
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(x + 24, rowY, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, `${i + 1}  ${kart.name}`, x + 40, rowY, 19, kart.isPlayer ? '#ffd75e' : '#ffffff');
    if (kart.finished) text(ctx, 'FIN', x + 188, rowY, 15, '#7ee081', 'right');
  });
}

export function drawHUD(ctx, state, ui) {
  const player = state.player;
  // Lap counter and race clock, top left.
  panel(ctx, 22, 20, 300, 82);
  text(ctx, `LAP ${player.lap}/${state.laps}`, 42, 48, 40, '#ffd75e');
  text(ctx, formatTime(state.time), 42, 84, 24, '#ffffff');
  text(ctx, player.bestLap ? `BEST ${formatTime(player.bestLap)}` : state.trackDef.name, 302, 84, 19, '#bdeaff', 'right');

  // Position, top right, big enough to read at a glance.
  panel(ctx, VIEW.width - 222, 20, 200, 104);
  text(ctx, ordinal(player.place), VIEW.width - 122, 66, 62, '#ffffff', 'center', 900);
  text(ctx, `of ${state.karts.length} racers`, VIEW.width - 122, 106, 19, '#bdeaff', 'center');

  drawStandings(ctx, state);
  drawMinimap(ctx, state);

  // Item slot, bottom left.
  const slotX = 22;
  const slotY = VIEW.height - 148;
  panel(ctx, slotX, slotY, 126, 126, 0.82);
  if (player.roulette > 0) {
    const ids = Object.keys(ITEMS);
    const spinId = ids[Math.floor(ui.time * 14) % ids.length];
    drawItemIcon(ctx, spinId, slotX + 63, slotY + 56, 74);
    text(ctx, '...', slotX + 63, slotY + 108, 22, '#ffd75e', 'center');
  } else if (player.item) {
    drawItemIcon(ctx, player.item, slotX + 63, slotY + 52, 80);
    text(ctx, ITEMS[player.item].name, slotX + 63, slotY + 106, 17, '#ffffff', 'center');
    if (player.itemCount > 1) text(ctx, `x${player.itemCount}`, slotX + 108, slotY + 24, 24, '#ffd75e', 'center', 900);
  } else {
    text(ctx, 'ITEM', slotX + 63, slotY + 44, 24, 'rgba(255,255,255,0.45)', 'center');
    text(ctx, 'grab a ? box', slotX + 63, slotY + 82, 17, 'rgba(255,255,255,0.55)', 'center');
  }

  // Speed and drift charge, bottom centre.
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  text(ctx, `${kmh}`, VIEW.width / 2 - 8, VIEW.height - 52, 54, '#ffffff', 'right', 900);
  text(ctx, 'km/h', VIEW.width / 2 + 4, VIEW.height - 40, 22, '#bdeaff');
  if (player.drift.active) {
    const tier = player.drift.tier;
    const frac = Math.min(1, player.drift.charge / DRIFT_TIERS[DRIFT_TIERS.length - 1].charge);
    roundRect(ctx, VIEW.width / 2 - 130, VIEW.height - 104, 260, 18, 9);
    ctx.fillStyle = 'rgba(10,25,35,0.7)';
    ctx.fill();
    roundRect(ctx, VIEW.width / 2 - 126, VIEW.height - 100, 252 * frac, 10, 5);
    ctx.fillStyle = tier >= 0 ? DRIFT_TIERS[tier].colour : '#bdeaff';
    ctx.fill();
    text(ctx, tier >= 0 ? `${DRIFT_TIERS[tier].name} boost ready: release Shift` : 'DRIFTING...',
      VIEW.width / 2, VIEW.height - 126, 20, '#ffffff', 'center');
  }
  if (player.boost > 0) text(ctx, 'BOOST!', VIEW.width / 2, VIEW.height - 160, 30, '#ffb347', 'center', 900);
  if (player.wrongWay) {
    const flash = Math.sin(ui.time * 9) > 0;
    text(ctx, 'WRONG WAY!', VIEW.width / 2, 150, 46, flash ? '#ff5d5d' : '#ffffff', 'center', 900);
  }

  // Centre messages: GO, FINAL LAP, FINISH.
  state.messages.forEach((m, i) => {
    const scale = m.age < 0.22 ? 0.6 + (m.age / 0.22) * 0.4 : 1;
    const alpha = m.age > 2 ? Math.max(0, 1 - (m.age - 2) / 0.6) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    text(ctx, m.text, VIEW.width / 2, 210 + i * 64, 64 * scale, m.colour, 'center', 900);
    ctx.restore();
  });

  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown - 0.6);
    panel(ctx, VIEW.width / 2 - 170, 24, 340, 128, 0.82);
    for (let i = 0; i < 3; i += 1) {
      const lit = n <= 3 - i && n >= 1;
      ctx.fillStyle = lit ? '#ff5d5d' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 90 + i * 90, 66, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 3; ctx.stroke();
    }
    text(ctx, n >= 1 ? String(n) : 'GO!', VIEW.width / 2, 126, 38, '#ffd75e', 'center', 900);
    text(ctx, 'Hold W to launch. Drift with Shift, items with Space.',
      VIEW.width / 2, VIEW.height - 196, 23, '#ffffff', 'center');
  }
}

function button(ctx, buttons, id, x, y, w, h, label, active, mouse) {
  const hover = mouse && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = active ? '#ffcf3f' : hover ? 'rgba(255,246,220,0.92)' : 'rgba(255,246,220,0.78)';
  ctx.fill();
  ctx.strokeStyle = active ? '#b3541e' : 'rgba(39,65,86,0.5)';
  ctx.lineWidth = active ? 4 : 2;
  ctx.stroke();
  ctx.font = `800 ${h > 52 ? 26 : 21}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#274156';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  buttons.push({ id, x, y, w, h });
}

function drawTrackOutline(ctx, def, x, y, w, h, colour) {
  const xs = def.points.map((p) => p[0]);
  const ys = def.points.map((p) => p[1]);
  const scale = Math.min(w / (Math.max(...xs) - Math.min(...xs)), h / (Math.max(...ys) - Math.min(...ys)));
  const ox = x + w / 2 - ((Math.max(...xs) + Math.min(...xs)) / 2) * scale;
  const oy = y + h / 2 - ((Math.max(...ys) + Math.min(...ys)) / 2) * scale;
  ctx.beginPath();
  def.points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(ox + p[0] * scale, oy + p[1] * scale);
    else ctx.lineTo(ox + p[0] * scale, oy + p[1] * scale);
  });
  ctx.closePath();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Title and setup screen. Returns the clickable buttons it drew. */
export function drawMenu(ctx, ui) {
  const buttons = [];
  ctx.fillStyle = 'rgba(9,28,42,0.42)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 56, 44, 620, 632, 0.88);
  text(ctx, 'LANTERN LAGOON', 92, 116, 54, '#ffd75e', 'left', 900);
  text(ctx, 'KART CUP', 92, 176, 54, '#ffffff', 'left', 900);
  text(ctx, 'Drift the sunset circuit, grab ember items,', 92, 232, 24, '#dff4ff');
  text(ctx, 'risk the pier shortcut and cross the finish first.', 92, 264, 24, '#dff4ff');

  text(ctx, 'TRACK', 92, 318, 22, '#ffb347');
  TRACKS.forEach((def, i) => {
    const x = 92 + i * 292;
    const active = ui.trackIndex === i;
    roundRect(ctx, x, 342, 272, 148, 16);
    ctx.fillStyle = active ? 'rgba(255,207,63,0.92)' : 'rgba(255,246,220,0.82)';
    ctx.fill();
    ctx.strokeStyle = active ? '#b3541e' : 'rgba(39,65,86,0.4)';
    ctx.lineWidth = active ? 4 : 2;
    ctx.stroke();
    drawTrackOutline(ctx, def, x + 16, 352, 240, 82, '#274156');
    ctx.font = `900 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#274156';
    ctx.fillText(def.name, x + 136, 462);
    buttons.push({ id: `track${i}`, x, y: 342, w: 272, h: 148 });
  });
  text(ctx, TRACKS[ui.trackIndex].blurb, 92, 516, 19, '#dff4ff');

  text(ctx, 'KART COLOUR', 92, 556, 21, '#ffb347');
  PLAYER_COLOURS.forEach((c, i) => {
    const x = 292 + i * 45;
    ctx.fillStyle = c.body;
    ctx.beginPath(); ctx.arc(x, 556, 19, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ui.colourIndex === i ? '#ffffff' : 'rgba(0,0,0,0.35)';
    ctx.lineWidth = ui.colourIndex === i ? 5 : 2;
    ctx.stroke();
    buttons.push({ id: `colour${i}`, x: x - 22, y: 534, w: 44, h: 44 });
  });

  text(ctx, 'RIVALS', 92, 610, 22, '#ffb347');
  DIFFICULTIES.forEach((d, i) => {
    button(ctx, buttons, `diff${i}`, 252 + i * 138, 588, 126, 44, d.name, ui.difficultyIndex === i, ui.mouse);
  });

  panel(ctx, 712, 44, 512, 632, 0.88);
  text(ctx, 'HOW TO RACE', 748, 100, 34, '#ffd75e', 'left', 900);
  const lines = [
    ['W / Up', 'accelerate'],
    ['S / Down', 'brake and reverse'],
    ['A D / Arrows', 'steer (or hold mouse)'],
    ['Shift + steer', 'drift, release for boost'],
    ['Space / E', 'use item'],
    ['P', 'pause'],
    ['M', 'mute'],
    ['H', 'item guide'],
  ];
  lines.forEach(([key, what], i) => {
    text(ctx, key, 748, 152 + i * 42, 23, '#ffd75e');
    text(ctx, what, 950, 152 + i * 42, 23, '#ffffff');
  });
  text(ctx, '3 laps, 8 racers. Ember boxes hold boosts,', 748, 492, 22, '#dff4ff');
  text(ctx, 'seekers, shields and worse. The pier is', 748, 520, 22, '#dff4ff');
  text(ctx, 'faster, until you go for a swim.', 748, 548, 22, '#dff4ff');
  if (ui.best) text(ctx, `Your best finish: ${ordinal(ui.best.place)} in ${formatTime(ui.best.time)}`, 748, 580, 21, '#7ee081');
  button(ctx, buttons, 'start', 748, 598, 440, 64, 'START RACE', true, ui.mouse);
  return buttons;
}

export function drawHelp(ctx, ui) {
  const buttons = [];
  ctx.fillStyle = 'rgba(9,28,42,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 240, 70, 800, 580, 0.94);
  text(ctx, 'EMBER BOX ITEMS', VIEW.width / 2, 128, 42, '#ffd75e', 'center', 900);
  Object.entries(ITEMS).forEach(([id, item], i) => {
    const y = 196 + i * 62;
    drawItemIcon(ctx, id, 360, y, 56);
    text(ctx, item.name, 420, y, 27, '#ffffff');
    text(ctx, item.blurb, 680, y, 23, '#bdeaff');
  });
  button(ctx, buttons, 'closeHelp', VIEW.width / 2 - 110, 612 - 44, 220, 52, 'BACK', true, ui.mouse);
  return buttons;
}

export function drawPause(ctx, ui) {
  const buttons = [];
  ctx.fillStyle = 'rgba(9,28,42,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 230, 190, 460, 340, 0.94);
  text(ctx, 'PAUSED', VIEW.width / 2, 252, 48, '#ffd75e', 'center', 900);
  button(ctx, buttons, 'resume', VIEW.width / 2 - 160, 300, 320, 58, 'RESUME', true, ui.mouse);
  button(ctx, buttons, 'restart', VIEW.width / 2 - 160, 372, 320, 58, 'RESTART RACE', false, ui.mouse);
  button(ctx, buttons, 'menu', VIEW.width / 2 - 160, 444, 320, 58, 'MAIN MENU', false, ui.mouse);
  return buttons;
}

/** Final standings with cup points. Returns clickable buttons. */
export function drawResults(ctx, state, ui) {
  const buttons = [];
  ctx.fillStyle = 'rgba(9,28,42,0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 300, 56, 680, 608, 0.94);
  const place = state.player.place;
  text(ctx, place === 1 ? 'YOU WIN THE CUP RACE!' : `YOU FINISH ${ordinal(place).toUpperCase()}`,
    VIEW.width / 2, 116, 44, place === 1 ? '#ffd75e' : '#ffffff', 'center', 900);
  text(ctx, `${state.trackDef.name}  ·  ${state.laps} laps  ·  ${formatTime(state.player.finishTime)}`,
    VIEW.width / 2, 162, 23, '#bdeaff', 'center');
  standings(state).forEach((kart, i) => {
    const y = 216 + i * 46;
    if (kart.isPlayer) {
      roundRect(ctx, 340, y - 20, 600, 40, 12);
      ctx.fillStyle = 'rgba(255,215,94,0.3)';
      ctx.fill();
    }
    text(ctx, ordinal(i + 1), 386, y, 27, '#ffd75e', 'center', 900);
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(436, y, 13, 0, Math.PI * 2); ctx.fill();
    text(ctx, kart.name, 466, y, 27, kart.isPlayer ? '#ffd75e' : '#ffffff');
    text(ctx, kart.finished ? formatTime(kart.finishTime) : 'racing...', 716, y, 23, '#dff4ff', 'right');
    text(ctx, kart.bestLap ? `best ${formatTime(kart.bestLap)}` : '', 848, y, 20, '#bdeaff', 'right');
    text(ctx, `${CUP_POINTS[i]} pts`, 940, y, 23, '#7ee081', 'right');
  });
  button(ctx, buttons, 'again', 356, 584, 260, 60, 'RACE AGAIN', true, ui.mouse);
  button(ctx, buttons, 'menu', 664, 584, 260, 60, 'MAIN MENU', false, ui.mouse);
  return buttons;
}
