// One kart's motion: throttle, steering, the drift-and-mini-turbo dance,
// surface grip and speed caps, boosts and spins. Pure numbers, no drawing.

import { DRIFT_TIERS, KART } from './config.js';
import { wrapAngle } from './track.js';

export function createKart(racer, id, isPlayer) {
  return {
    id,
    name: racer.name,
    body: racer.body,
    trim: racer.trim,
    suit: racer.suit,
    skill: racer.skill,
    isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    speed: 0, steerVisual: 0,
    surface: 'road',
    s: 0, index: 0, lateral: 0, progress: 0, lap: 1, place: id + 1,
    drift: { active: false, dir: 0, charge: 0, tier: -1 },
    boost: 0, spin: 0, spinDir: 1, shield: 0, crown: 0, gale: 0,
    item: null, itemCount: 0, roulette: 0,
    finished: false, finishTime: 0, lapStart: 0, lastLap: 0, bestLap: 0,
    wrongWay: false, padCooldown: 0, bumpCooldown: 0, flash: 0,
    ai: { offset: 0, offsetTarget: 0, itemTimer: 2 + id, wobble: id * 1.7, stuck: 0 },
    trail: [],
  };
}

export function driftTierFor(charge) {
  let tier = -1;
  for (let i = 0; i < DRIFT_TIERS.length; i += 1) {
    if (charge >= DRIFT_TIERS[i].charge) tier = i;
  }
  return tier;
}

function surfaceCap(kart) {
  if (kart.boost > 0 || kart.crown > 0) return KART.boostSpeed;
  if (kart.surface === 'water') return KART.waterTop;
  if (kart.surface === 'grass' || kart.surface === 'shoulder') return KART.offroadTop;
  return KART.topSpeed;
}

/**
 * Advance one kart. `input` is { throttle: -1..1, steer: -1..1, drift: bool }.
 * Returns event names that happened this step ('driftBoost', 'splash', ...).
 */
export function stepKart(kart, input, dt) {
  const events = [];
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  const rx = -fy;
  const ry = fx;
  let vf = kart.vx * fx + kart.vy * fy;
  let vr = kart.vx * rx + kart.vy * ry;

  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.crown = Math.max(0, kart.crown - dt);
  kart.gale = Math.max(0, kart.gale - dt);
  kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);
  kart.flash = Math.max(0, kart.flash - dt);

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += kart.spinDir * 9.5 * dt * Math.min(1, kart.spin * 2);
    vf *= Math.exp(-2.6 * dt);
    vr *= Math.exp(-2.6 * dt);
    kart.drift.active = false;
    kart.drift.charge = 0;
  } else {
    const cap = surfaceCap(kart);
    const boosting = kart.boost > 0 || kart.crown > 0 || kart.gale > 0;
    if (input.throttle > 0) {
      const push = boosting ? KART.boostAccel : KART.accel;
      if (vf < cap) vf += push * input.throttle * dt * (1 - Math.max(0, vf) / (cap * 1.6));
    } else if (input.throttle < 0) {
      if (vf > 14) vf -= KART.brake * dt;
      else vf = Math.max(-KART.reverseSpeed, vf + KART.accel * 0.55 * input.throttle * dt);
    }
    if (boosting && vf < cap) vf += KART.boostAccel * 0.55 * dt;

    // Drag bites harder above the surface cap, which is what makes sand slow.
    const dragK = vf > cap ? 2.4 : KART.drag * (input.throttle > 0 ? 0.25 : 1);
    vf *= Math.exp(-dragK * dt * (vf > cap ? 1 : 0.35));

    // Steering: full lock only once rolling, a little less at top speed.
    const speedFactor = Math.max(-1, Math.min(1, vf / 150));
    const highSpeedTrim = 1 - 0.22 * Math.min(1, Math.abs(vf) / KART.boostSpeed);
    // Ramp human steering in so a held key arcs instead of snapping around.
    // Rival drivers already steer in smooth increments of their own.
    if (input.smooth) {
      kart.steerInput = (kart.steerInput || 0) +
        Math.max(-dt * 5.5, Math.min(dt * 5.5, input.steer - (kart.steerInput || 0)));
    } else {
      kart.steerInput = input.steer;
    }
    let steer = kart.steerInput;

    const wantDrift = input.drift && Math.abs(steer) > 0.25 && vf > 130 &&
      (kart.surface === 'road' || kart.surface === 'pier');
    if (wantDrift && !kart.drift.active) {
      kart.drift.active = true;
      kart.drift.dir = Math.sign(steer);
      kart.drift.charge = 0;
      events.push('driftStart');
    }
    if (kart.drift.active) {
      if (!input.drift || vf < 70) {
        const tier = driftTierFor(kart.drift.charge);
        if (tier >= 0) {
          kart.boost = Math.max(kart.boost, DRIFT_TIERS[tier].boost);
          kart.drift.tier = tier;
          events.push('driftBoost');
        }
        kart.drift.active = false;
        kart.drift.charge = 0;
      } else {
        // Hold the slide: steering into the drift charges faster.
        const into = steer * kart.drift.dir;
        kart.drift.charge += dt * (0.75 + 0.55 * Math.max(0, into));
        kart.drift.tier = driftTierFor(kart.drift.charge);
        steer = kart.drift.dir * (0.55 + 0.45 * Math.max(-0.4, into));
      }
    }

    const rate = KART.steerRate * highSpeedTrim * (kart.drift.active ? KART.driftSteerBonus : 1);
    kart.angle = wrapAngle(kart.angle + steer * rate * speedFactor * dt);
    kart.steerVisual += (input.steer - kart.steerVisual) * Math.min(1, dt * 10);

    const grip = kart.drift.active ? KART.driftGrip : KART.grip;
    vr *= Math.exp(-grip * dt);
    if (kart.drift.active) vr += kart.drift.dir * vf * 0.55 * dt;
  }

  const nfx = Math.cos(kart.angle);
  const nfy = Math.sin(kart.angle);
  kart.vx = nfx * vf - nfy * vr;
  kart.vy = nfy * vf + nfx * vr;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = vf;

  if (kart.surface === 'water' && Math.abs(vf) > 40 && Math.random() < dt * 14) events.push('splash');
  return events;
}

/** Shove two karts apart; returns impact strength 0..1 for sound and sparks. */
export function collideKarts(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = KART.radius * 2;
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.62;
    a.vx -= nx * impulse; a.vy -= ny * impulse;
    b.vx += nx * impulse; b.vy += ny * impulse;
    return Math.min(1, -rel / 260);
  }
  return 0.15;
}

/** Spin a kart out exactly once, unless shielded or crowned. Returns what happened. */
export function hitKart(kart, source) {
  if (kart.finished) return 'ignored';
  if (kart.crown > 0) return 'crowned';
  if (kart.shield > 0) {
    kart.shield = 0;
    kart.flash = 0.35;
    return 'blocked';
  }
  if (kart.spin > 0) return 'already';
  kart.spin = 1.15;
  kart.spinDir = source && source.x < kart.x ? 1 : -1;
  kart.boost = 0;
  kart.flash = 0.4;
  return 'spun';
}
