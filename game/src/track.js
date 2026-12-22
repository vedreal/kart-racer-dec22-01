// Builds a circuit from its control points: a closed Catmull-Rom spline sampled
// into centreline points with tangents and curvature, plus the pier shortcut,
// item-box rows, boost pads and deterministic scenery anchors.

import { createRandom } from './random.js';

const SAMPLE_STEP = 14;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
}

export function buildTrack(def, seed) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const approx = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(8, Math.round(approx / SAMPLE_STEP));
    for (let j = 0; j < steps; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / steps));
  }
  const count = raw.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % count];
    const seg = Math.hypot(nx - x, ny - y);
    samples.push({ x, y, s: length, seg, angle: Math.atan2(ny - y, nx - x), curve: 0 });
    length += seg;
  }
  // Curvature: how much the heading turns over the next stretch of road.
  for (let i = 0; i < count; i += 1) {
    const ahead = samples[(i + 14) % count];
    samples[i].curve = wrapAngle(ahead.angle - samples[i].angle);
  }

  const track = {
    def,
    samples,
    length,
    roadHalf: def.roadWidth / 2,
    pier: null,
    itemBoxes: [],
    boostPads: [],
    scenery: [],
    bounds: null,
  };

  const at = (fraction) => sampleAt(track, fraction * length);
  const pierA = at(def.pier.from);
  const pierB = at(def.pier.to);
  track.pier = {
    ax: pierA.x, ay: pierA.y, bx: pierB.x, by: pierB.y,
    sFrom: def.pier.from * length, sTo: def.pier.to * length,
    halfWidth: 46,
  };

  for (const fraction of def.itemRows) {
    const c = at(fraction);
    const px = -Math.sin(c.angle);
    const py = Math.cos(c.angle);
    for (const offset of [-0.62, -0.21, 0.21, 0.62]) {
      track.itemBoxes.push({
        x: c.x + px * offset * track.roadHalf,
        y: c.y + py * offset * track.roadHalf,
        s: fraction * length,
        active: true,
        respawn: 0,
        phase: offset * 5 + fraction * 40,
      });
    }
  }
  for (const fraction of def.boostPads) {
    const c = at(fraction);
    track.boostPads.push({ x: c.x, y: c.y, angle: c.angle, s: fraction * length });
  }

  // Scenery anchors: lanterns hugging the kerbs, palms and rocks on the island.
  const random = createRandom(seed ^ 0x5eed);
  for (let s = 60; s < length; s += 150) {
    const c = sampleAt(track, s);
    const side = Math.round(s / 150) % 2 === 0 ? 1 : -1;
    const px = -Math.sin(c.angle) * side;
    const py = Math.cos(c.angle) * side;
    track.scenery.push({
      kind: 'lantern',
      x: c.x + px * (track.roadHalf + 34),
      y: c.y + py * (track.roadHalf + 34),
      phase: random() * Math.PI * 2,
      scale: 0.9 + random() * 0.3,
    });
  }
  for (let i = 0; i < 340; i += 1) {
    const c = sampleAt(track, random() * length);
    const side = random() < 0.5 ? -1 : 1;
    const dist = track.roadHalf + 90 + random() * 330;
    const px = -Math.sin(c.angle) * side;
    const py = Math.cos(c.angle) * side;
    const x = c.x + px * dist;
    const y = c.y + py * dist;
    if (nearestOnTrack(track, x, y, -1).dist < track.roadHalf + 56) continue;
    if (distanceToSegment(x, y, track.pier.ax, track.pier.ay, track.pier.bx, track.pier.by).dist < 90) continue;
    const roll = random();
    track.scenery.push({
      kind: roll < 0.52 ? 'palm' : roll < 0.78 ? 'bush' : roll < 0.92 ? 'rock' : 'flowers',
      x, y,
      phase: random() * Math.PI * 2,
      scale: 0.75 + random() * 0.9,
    });
  }

  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const sm of samples) {
    minX = Math.min(minX, sm.x); maxX = Math.max(maxX, sm.x);
    minY = Math.min(minY, sm.y); maxY = Math.max(maxY, sm.y);
  }
  track.bounds = { minX, minY, maxX, maxY };
  return track;
}

/** Interpolated centreline point at arc length s (wraps around the lap). */
export function sampleAt(track, s) {
  const length = track.length;
  let wrapped = s % length;
  if (wrapped < 0) wrapped += length;
  const samples = track.samples;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const t = a.seg > 0 ? (wrapped - a.s) / a.seg : 0;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle + wrapAngle(b.angle - a.angle) * t,
    curve: a.curve,
    index: lo,
    s: wrapped,
  };
}

/**
 * Nearest centreline point to (x, y). With a hint index the search stays in a
 * window around it, which keeps race progress honest through the shortcut.
 */
export function nearestOnTrack(track, x, y, hint) {
  const samples = track.samples;
  const count = samples.length;
  let best = null;
  const consider = (i) => {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const hit = distanceToSegment(x, y, a.x, a.y, b.x, b.y);
    if (!best || hit.dist < best.dist) {
      const s = a.s + hit.t * a.seg;
      const side = Math.sign((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) || 1;
      best = { dist: hit.dist, s, index: i, angle: a.angle, lateral: side * hit.dist, curve: a.curve };
    }
  };
  if (hint >= 0) {
    for (let d = -26; d <= 46; d += 1) consider(((hint + d) % count + count) % count);
  } else {
    for (let i = 0; i < count; i += 2) consider(i);
    const centre = best.index;
    for (let d = -3; d <= 3; d += 1) consider(((centre + d) % count + count) % count);
  }
  return best;
}

/** What the kart is driving on: road, pier, sand/grass shoulder, or water. */
export function surfaceAt(track, x, y, near) {
  const pier = distanceToSegment(x, y, track.pier.ax, track.pier.ay, track.pier.bx, track.pier.by);
  if (pier.dist <= track.pier.halfWidth && pier.t > 0.02 && pier.t < 0.98) return 'pier';
  if (near.dist <= track.roadHalf) return 'road';
  if (near.dist <= track.roadHalf + 150) return 'shoulder';
  if (near.dist <= track.roadHalf + 300) return 'grass';
  return 'water';
}

/** Signed shortest arc-length difference b - a around the lap. */
export function arcDelta(track, a, b) {
  let d = (b - a) % track.length;
  if (d > track.length / 2) d -= track.length;
  if (d < -track.length / 2) d += track.length;
  return d;
}
