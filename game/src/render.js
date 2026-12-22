// Drawing the lagoon: water, island, road, pier shortcut, scenery, items and
// karts, all with canvas paths. The camera follows the player with a little
// lookahead and pulls back as speed builds.

import { DRIFT_TIERS, FONT, VIEW } from './config.js';
import { positionNoise } from './random.js';
import { sampleAt } from './track.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0, zoom: 0.9 };
    this.time = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.scale = Math.min(this.canvas.width / VIEW.width, this.canvas.height / VIEW.height);
    this.offsetX = (this.canvas.width - VIEW.width * this.scale) / 2;
    this.offsetY = (this.canvas.height - VIEW.height * this.scale) / 2;
  }

  follow(state, dt, snap) {
    const p = state.player;
    const look = 0.55;
    const tx = p.x + p.vx * look;
    const ty = p.y + p.vy * look;
    const targetZoom = 0.94 - Math.min(0.16, Math.abs(p.speed) / 3200);
    if (snap) {
      this.camera.x = tx;
      this.camera.y = ty;
      this.camera.zoom = targetZoom;
    } else {
      const k = Math.min(1, dt * 4.2);
      this.camera.x += (tx - this.camera.x) * k;
      this.camera.y += (ty - this.camera.y) * k;
      this.camera.zoom += (targetZoom - this.camera.zoom) * Math.min(1, dt * 2);
    }
  }

  worldToScreen(x, y) {
    return {
      x: (x - this.camera.x) * this.camera.zoom + VIEW.width / 2,
      y: (y - this.camera.y) * this.camera.zoom + VIEW.height / 2,
    };
  }

  beginFrame(state, dt) {
    this.time += dt;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = state.trackDef.waterDeep;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW.width, VIEW.height);
    ctx.clip();
    if (state.shake > 0) {
      const s = state.shake * 9;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
  }

  endFrame() {
    this.ctx.restore();
  }

  toWorld() {
    const ctx = this.ctx;
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);
  }

  drawWorld(state) {
    const ctx = this.ctx;
    ctx.save();
    this.toWorld();
    this.drawWater(state);
    this.drawIsland(state);
    this.drawPier(state);
    this.drawRoad(state);
    this.drawStartLine(state);
    this.drawBoostPads(state);
    this.drawScenery(state, false);
    this.drawHazards(state);
    this.drawItemBoxes(state);
    this.drawParticles(state);
    const sorted = [...state.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(state, kart);
    this.drawProjectiles(state);
    this.drawScenery(state, true);
    ctx.restore();
    this.drawAtmosphere(state);
  }

  visibleRadius() {
    return (VIEW.width / this.camera.zoom) * 0.72;
  }

  drawWater(state) {
    const ctx = this.ctx;
    const def = state.trackDef;
    const r = this.visibleRadius();
    const grad = ctx.createRadialGradient(this.camera.x, this.camera.y, r * 0.2, this.camera.x, this.camera.y, r);
    grad.addColorStop(0, def.water);
    grad.addColorStop(1, def.waterDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(this.camera.x - r, this.camera.y - r, r * 2, r * 2);
    // Lazy wavelets on a fixed grid so they drift past like real water.
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const grid = 150;
    const x0 = Math.floor((this.camera.x - r) / grid) * grid;
    const y0 = Math.floor((this.camera.y - r) / grid) * grid;
    for (let x = x0; x < this.camera.x + r; x += grid) {
      for (let y = y0; y < this.camera.y + r; y += grid) {
        const n = positionNoise(x, y);
        if (n < 0.35) continue;
        const wx = x + n * 90 + Math.sin(this.time * 0.9 + n * 9) * 7;
        const wy = y + positionNoise(y, x) * 90;
        ctx.beginPath();
        ctx.arc(wx, wy, 16 + n * 22, Math.PI * 1.08, Math.PI * 1.62);
        ctx.stroke();
      }
    }
  }

  centrelinePath(state) {
    const ctx = this.ctx;
    const samples = state.track.samples;
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 2; i < samples.length; i += 2) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
  }

  drawIsland(state) {
    const ctx = this.ctx;
    const def = state.trackDef;
    const w = state.track.def.roadWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.centrelinePath(state);
    ctx.strokeStyle = def.sand;
    ctx.lineWidth = w + 590;
    ctx.stroke();
    this.centrelinePath(state);
    ctx.strokeStyle = def.land;
    ctx.lineWidth = w + 452;
    ctx.stroke();
    // Mown bands following the circuit, plus speckle, so grass is not flat.
    this.centrelinePath(state);
    ctx.strokeStyle = def.landDark;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = w + 452;
    ctx.setLineDash([210, 210]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    const r = this.visibleRadius();
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i < 130; i += 1) {
      const x = this.camera.x - r + positionNoise(i * 37, 11) * r * 2;
      const y = this.camera.y - r + positionNoise(7, i * 53) * r * 2;
      ctx.beginPath();
      ctx.arc(x, y, 3 + positionNoise(i, i) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawRoad(state) {
    const ctx = this.ctx;
    const def = state.trackDef;
    const w = def.roadWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.centrelinePath(state);
    ctx.strokeStyle = def.kerbA;
    ctx.lineWidth = w + 34;
    ctx.stroke();
    this.centrelinePath(state);
    ctx.strokeStyle = def.kerbB;
    ctx.lineWidth = w + 34;
    ctx.setLineDash([52, 52]);
    ctx.stroke();
    ctx.setLineDash([]);
    this.centrelinePath(state);
    ctx.strokeStyle = def.road;
    ctx.lineWidth = w;
    ctx.stroke();
    // Sun-bleached centre and a dashed racing guide.
    this.centrelinePath(state);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = w * 0.62;
    ctx.stroke();
    this.centrelinePath(state);
    ctx.strokeStyle = 'rgba(255,246,220,0.5)';
    ctx.lineWidth = 7;
    ctx.setLineDash([42, 58]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawPier(state) {
    const ctx = this.ctx;
    const pier = state.track.pier;
    const dx = pier.bx - pier.ax;
    const dy = pier.by - pier.ay;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(pier.ax, pier.ay);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(6, -pier.halfWidth + 12, len, pier.halfWidth * 2);
    ctx.fillStyle = '#9a6a42';
    ctx.fillRect(0, -pier.halfWidth, len, pier.halfWidth * 2);
    ctx.fillStyle = '#b07d4f';
    for (let x = 4; x < len - 10; x += 34) ctx.fillRect(x, -pier.halfWidth + 4, 26, pier.halfWidth * 2 - 8);
    ctx.strokeStyle = '#6e4a2c';
    ctx.lineWidth = 5;
    for (let x = 0; x < len; x += 34) {
      ctx.beginPath(); ctx.moveTo(x, -pier.halfWidth); ctx.lineTo(x, pier.halfWidth); ctx.stroke();
    }
    // Rope rails and posts: pretty, but they do not stop you swimming.
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let x = 0; x <= len; x += 68) {
        const sag = Math.sin((x / 68) * Math.PI) * 5;
        if (x === 0) ctx.moveTo(x, side * (pier.halfWidth - 4));
        else ctx.lineTo(x, side * (pier.halfWidth - 4) + sag * side);
      }
      ctx.stroke();
      ctx.fillStyle = '#5d3d24';
      for (let x = 0; x <= len; x += 136) {
        ctx.beginPath(); ctx.arc(x, side * (pier.halfWidth - 4), 8, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    // Shortcut sign at the pier mouth.
    const sign = sampleAt(state.track, pier.sFrom - 130);
    ctx.save();
    ctx.translate(sign.x - Math.sin(sign.angle) * (state.track.roadHalf + 52),
      sign.y + Math.cos(sign.angle) * (state.track.roadHalf + 52));
    ctx.rotate(sign.angle);
    ctx.fillStyle = '#5d3d24';
    ctx.fillRect(-4, 0, 8, 44);
    roundRect(ctx, -78, -44, 156, 46, 10);
    ctx.fillStyle = '#ffd75e';
    ctx.fill();
    ctx.strokeStyle = '#8a5a12';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#5d3d24';
    ctx.font = `900 25px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SHORTCUT', 0, -20);
    ctx.restore();
  }

  drawStartLine(state) {
    const ctx = this.ctx;
    const track = state.track;
    const c = sampleAt(track, 0);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    const half = track.roadHalf;
    const cell = 26;
    for (let row = 0; row < 2; row += 1) {
      for (let y = -half; y < half; y += cell) {
        ctx.fillStyle = ((row + Math.round((y + half) / cell)) % 2 === 0) ? '#20242e' : '#f6f0dc';
        ctx.fillRect(-cell + row * cell, y, cell, Math.min(cell, half - y));
      }
    }
    // Gantry with the cup banner and pennant flags.
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#274156';
      ctx.fillRect(-10, side * (half + 26) - 10, 20, 20);
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath(); ctx.arc(0, side * (half + 26), 13, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#274156';
    ctx.fillRect(-16, -half - 30, 32, (half + 30) * 2);
    ctx.fillStyle = '#ffcf3f';
    ctx.fillRect(-16, -half - 30, 7, (half + 30) * 2);
    ctx.save();
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.trackDef.name.toUpperCase(), 0, 2);
    ctx.restore();
    const flagColours = ['#ff5d8f', '#4fc3f7', '#7ee081', '#ffb347', '#b388ff'];
    for (let i = 0; i < 9; i += 1) {
      const y = -half - 20 + i * ((half + 20) * 2 / 8);
      const wave = Math.sin(this.time * 5 + i * 1.3) * 5;
      ctx.fillStyle = flagColours[i % flagColours.length];
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(58 + wave, y + 13);
      ctx.lineTo(18, y + 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawBoostPads(state) {
    const ctx = this.ctx;
    for (const pad of state.track.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      const pulse = 0.75 + Math.sin(this.time * 6) * 0.25;
      ctx.fillStyle = `rgba(87,200,255,${0.24 * pulse})`;
      roundRect(ctx, -58, -86, 116, 172, 18);
      ctx.fill();
      ctx.strokeStyle = `rgba(140,225,255,${pulse})`;
      ctx.lineWidth = 5;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 34 - 16, -52);
        ctx.lineTo(i * 34 + 18, 0);
        ctx.lineTo(i * 34 - 16, 52);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawScenery(state, foreground) {
    const ctx = this.ctx;
    const r = this.visibleRadius();
    for (const item of state.track.scenery) {
      const isLantern = item.kind === 'lantern';
      if (foreground !== isLantern) continue;
      if (Math.hypot(item.x - this.camera.x, item.y - this.camera.y) > r) continue;
      if (isLantern) this.drawLantern(state, item);
      else if (item.kind === 'palm') this.drawPalm(item);
      else if (item.kind === 'bush') this.drawBush(state, item);
      else if (item.kind === 'rock') this.drawRock(item);
      else this.drawFlowers(item);
    }
  }

  drawLantern(state, item) {
    const ctx = this.ctx;
    const flicker = 0.82 + Math.sin(this.time * 7 + item.phase * 6) * 0.18;
    const glow = ctx.createRadialGradient(item.x, item.y, 2, item.x, item.y, 74 * item.scale);
    glow.addColorStop(0, `rgba(255,205,110,${0.5 * flicker})`);
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(item.x, item.y, 74 * item.scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3421';
    ctx.fillRect(item.x - 3, item.y, 6, 26 * item.scale);
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(item.scale, item.scale);
    roundRect(ctx, -13, -19, 26, 34, 11);
    const body = ctx.createLinearGradient(0, -19, 0, 15);
    body.addColorStop(0, '#ffe3a3');
    body.addColorStop(0.55, '#ffb347');
    body.addColorStop(1, '#ff8a3d');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,66,18,0.65)';
    ctx.lineWidth = 2;
    for (const y of [-9, 0, 9]) {
      ctx.beginPath(); ctx.moveTo(-13, y); ctx.lineTo(13, y); ctx.stroke();
    }
    ctx.fillStyle = '#7a4212';
    ctx.fillRect(-8, -24, 16, 6);
    ctx.fillRect(-8, 15, 16, 5);
    ctx.restore();
  }

  drawPalm(item) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.phase);
    ctx.scale(item.scale, item.scale);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(10, 14, 44, 20, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a5a38';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 22); ctx.quadraticCurveTo(8, 4, 16, -8); ctx.stroke();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.sin(this.time * 1.4 + item.phase) * 0.04;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      ctx.fillStyle = i % 2 ? '#2e8b57' : '#3cb371';
      ctx.beginPath();
      ctx.moveTo(16 - dy * 7, -8 + dx * 7);
      ctx.quadraticCurveTo(16 + dx * 36 - dy * 10, -8 + dy * 32 + dx * 10,
        16 + dx * 62, -8 + dy * 54 + 14);
      ctx.quadraticCurveTo(16 + dx * 34 + dy * 9, -8 + dy * 30 - dx * 9,
        16 + dy * 7, -8 - dx * 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#6e4a2c';
    ctx.beginPath(); ctx.arc(12, -4, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(22, -2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawBush(state, item) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(item.scale, item.scale);
    ctx.fillStyle = state.trackDef.landDark;
    for (const [x, y, r] of [[0, 0, 30], [-24, 8, 22], [24, 8, 23], [0, -18, 24]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(-8, -14, 15, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawRock(item) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.phase);
    ctx.scale(item.scale, item.scale);
    ctx.fillStyle = '#8d99a6';
    ctx.beginPath();
    ctx.moveTo(-30, 16); ctx.lineTo(-16, -20); ctx.lineTo(12, -28); ctx.lineTo(32, 4); ctx.lineTo(18, 20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aeb9c4';
    ctx.beginPath();
    ctx.moveTo(-16, -20); ctx.lineTo(12, -28); ctx.lineTo(18, 2); ctx.lineTo(-4, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawFlowers(item) {
    const ctx = this.ctx;
    const colours = ['#ff8fb3', '#ffd75e', '#ffffff', '#b388ff'];
    for (let i = 0; i < 9; i += 1) {
      const a = item.phase + i * 2.4;
      const d = 8 + positionNoise(item.x + i, item.y) * 34 * item.scale;
      ctx.fillStyle = colours[i % colours.length];
      ctx.beginPath();
      ctx.arc(item.x + Math.cos(a) * d, item.y + Math.sin(a) * d, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawItemBoxes(state) {
    const ctx = this.ctx;
    for (const box of state.track.itemBoxes) {
      if (!box.active) continue;
      const bob = Math.sin(this.time * 3.4 + box.phase) * 6;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(box.x, box.y + 30, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
      const glow = ctx.createRadialGradient(box.x, box.y + bob, 4, box.x, box.y + bob, 58);
      glow.addColorStop(0, 'rgba(255,190,90,0.55)');
      glow.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(box.x, box.y + bob, 58, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.rotate(Math.sin(this.time * 2.2 + box.phase) * 0.16);
      roundRect(ctx, -27, -27, 54, 54, 13);
      const grad = ctx.createLinearGradient(-27, -27, 27, 27);
      grad.addColorStop(0, '#ffe9b0');
      grad.addColorStop(0.5, '#ffb347');
      grad.addColorStop(1, '#ff7a45');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#fff6dc';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#7a4212';
      ctx.font = `900 38px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 2);
      ctx.restore();
    }
  }

  drawHazards(state) {
    const ctx = this.ctx;
    for (const h of state.hazards) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.fillStyle = 'rgba(20,90,50,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 6, 32, 15, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 6; i += 1) {
        const a = i * 1.05 + Math.sin(this.time * 3 + i) * 0.15;
        ctx.strokeStyle = i % 2 ? '#2e9e5b' : '#57c46a';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a) * 18, Math.sin(a) * 14, Math.cos(a) * 32, Math.sin(a) * 24);
        ctx.stroke();
      }
      ctx.fillStyle = '#b7e4a8';
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  drawProjectiles(state) {
    const ctx = this.ctx;
    for (const p of state.projectiles) {
      const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 52);
      glow.addColorStop(0, 'rgba(255,240,170,0.9)');
      glow.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, 52, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const flap = Math.sin(p.wobble * 3) * 0.7;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.rotate(side * (0.7 + flap * 0.4));
        ctx.beginPath(); ctx.ellipse(-4, side * 15, 17, 7, side * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#5d4a1f';
      ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath(); ctx.arc(-8, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  drawParticles(state) {
    const ctx = this.ctx;
    for (const p of state.particles) {
      const left = 1 - p.age / p.life;
      if (p.kind === 'flame') ctx.fillStyle = `rgba(255,${140 + Math.round(left * 90)},60,${left * 0.85})`;
      else if (p.kind === 'drift') ctx.fillStyle = `rgba(240,240,240,${left * 0.5})`;
      else if (p.kind === 'splash') ctx.fillStyle = `rgba(190,235,255,${left * 0.9})`;
      else ctx.fillStyle = `rgba(255,230,150,${left})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.62 * (p.kind === 'drift' ? 1.7 - left : left + 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawKart(state, kart) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(kart.x, kart.y);
    // Name tag so rivals read as people, not traffic.
    if (!kart.isPlayer) {
      ctx.font = `700 19px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,25,35,0.75)';
      ctx.strokeText(kart.name, 0, -52);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(kart.name, 0, -52);
    }
    ctx.rotate(kart.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(3, 7, 38, 25, 0, 0, Math.PI * 2); ctx.fill();

    if (kart.boost > 0 || kart.crown > 0) {
      const flame = 26 + Math.sin(this.time * 34 + kart.id) * 9;
      const grad = ctx.createLinearGradient(-34, 0, -34 - flame, 0);
      grad.addColorStop(0, 'rgba(255,240,170,0.95)');
      grad.addColorStop(0.45, 'rgba(255,150,60,0.85)');
      grad.addColorStop(1, 'rgba(255,80,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-32, -11); ctx.lineTo(-34 - flame, 0); ctx.lineTo(-32, 11);
      ctx.closePath(); ctx.fill();
    }

    // Wheels, front pair steered.
    ctx.fillStyle = '#20242e';
    for (const [wx, wy, front] of [[22, -24, 1], [22, 24, 1], [-24, -25, 0], [-24, 25, 0]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (front) ctx.rotate(kart.steerVisual * 0.42);
      roundRect(ctx, -12, -7, 24, 14, 6);
      ctx.fill();
      ctx.fillStyle = '#8d99a6';
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#20242e';
      ctx.restore();
    }

    // Body: rounded nose, side pods, rear wing.
    ctx.fillStyle = kart.trim;
    roundRect(ctx, -40, -27, 20, 54, 7); ctx.fill();
    ctx.fillStyle = kart.body;
    ctx.beginPath();
    ctx.moveTo(42, 0);
    ctx.quadraticCurveTo(40, -20, 18, -23);
    ctx.lineTo(-16, -25);
    ctx.quadraticCurveTo(-34, -24, -34, -10);
    ctx.lineTo(-34, 10);
    ctx.quadraticCurveTo(-34, 24, -16, 25);
    ctx.lineTo(18, 23);
    ctx.quadraticCurveTo(40, 20, 42, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = kart.trim;
    ctx.beginPath();
    ctx.moveTo(42, 0); ctx.quadraticCurveTo(34, -13, 14, -14); ctx.lineTo(14, 14);
    ctx.quadraticCurveTo(34, 13, 42, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(27, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#274156';
    ctx.font = `900 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.id + 1), 27, 1);

    // Seat, driver suit and helmet.
    ctx.fillStyle = '#2b2f3a';
    roundRect(ctx, -22, -16, 30, 32, 10); ctx.fill();
    ctx.fillStyle = kart.suit;
    ctx.beginPath(); ctx.ellipse(-6, 0, 15, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(-4, 0, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = kart.trim;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(-4, 0, 12.5, -0.7, 0.7); ctx.stroke();
    ctx.fillStyle = '#dff4ff';
    ctx.beginPath(); ctx.ellipse(4, 0, 6, 8.5, 0, 0, Math.PI * 2); ctx.fill();

    if (kart.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${kart.flash * 1.4})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 44, 30, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Drift sparks in the tier colour, shield bubble, crown and spin stars.
    if (kart.drift.active && kart.drift.tier >= 0) {
      ctx.fillStyle = DRIFT_TIERS[kart.drift.tier].colour;
      for (let i = 0; i < 5; i += 1) {
        const a = kart.angle + Math.PI + (Math.random() - 0.5) * 1.1;
        const d = 34 + Math.random() * 22;
        ctx.beginPath();
        ctx.arc(kart.x + Math.cos(a) * d, kart.y + Math.sin(a) * d, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (kart.shield > 0) {
      ctx.strokeStyle = 'rgba(140,225,255,0.9)';
      ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(140,225,255,0.16)';
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 52 + Math.sin(this.time * 5) * 3, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    if (kart.crown > 0) {
      ctx.save();
      ctx.translate(kart.x, kart.y - 40 + Math.sin(this.time * 6) * 3);
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.moveTo(-17, 9); ctx.lineTo(-17, -7); ctx.lineTo(-8, 2); ctx.lineTo(0, -13);
      ctx.lineTo(8, 2); ctx.lineTo(17, -7); ctx.lineTo(17, 9);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (kart.spin > 0) {
      ctx.fillStyle = '#ffd75e';
      for (let i = 0; i < 3; i += 1) {
        const a = this.time * 7 + i * 2.1;
        ctx.beginPath();
        ctx.arc(kart.x + Math.cos(a) * 34, kart.y - 34 + Math.sin(a) * 9, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (kart.isPlayer) {
      const bob = Math.sin(this.time * 4.5) * 4;
      ctx.fillStyle = '#ffd75e';
      ctx.strokeStyle = '#8a5a12';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(kart.x, kart.y - 44 + bob);
      ctx.lineTo(kart.x - 12, kart.y - 64 + bob);
      ctx.lineTo(kart.x + 12, kart.y - 64 + bob);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  drawAtmosphere(state) {
    const ctx = this.ctx;
    const def = state.trackDef;
    if (def.night) {
      ctx.fillStyle = 'rgba(8,14,38,0.24)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = 'rgba(255,240,170,0.85)';
      for (let i = 0; i < 46; i += 1) {
        const x = (positionNoise(i * 91, 3) * VIEW.width + Math.sin(this.time * 0.7 + i) * 26 + VIEW.width) % VIEW.width;
        const y = (positionNoise(5, i * 57) * VIEW.height + Math.cos(this.time * 0.5 + i * 2) * 18 + VIEW.height) % VIEW.height;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(this.time * 2 + i * 1.7));
        ctx.globalAlpha = tw;
        ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
      grad.addColorStop(0, 'rgba(255,170,110,0.13)');
      grad.addColorStop(0.55, 'rgba(255,170,110,0)');
      grad.addColorStop(1, 'rgba(60,30,80,0.12)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    const vignette = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.52,
      VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.98);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(6,18,28,0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

export { roundRect };
