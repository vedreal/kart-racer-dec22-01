// Ember-box items: the position-weighted roll, using each item, and the
// projectiles and hazards that live on the track after they are fired.

import { hitKart } from './kart.js';
import { wrapAngle } from './track.js';

/**
 * Roll an item for a kart in `place` of `total`. Leaders mostly draw defence,
 * the back of the field draws comebacks, so races stay alive to the last lap.
 */
export function rollItem(place, total, random) {
  const back = total > 1 ? (place - 1) / (total - 1) : 0; // 0 leading, 1 last
  const table = [
    ['kelp', 3.2 - back * 2.2],
    ['bubble', 3.4 - back * 1.8],
    ['pepper', 2.2 + back * 1.6],
    ['firefly', 1.2 + back * 3.4],
    ['peppers3', 0.25 + back * 2.4],
    ['gale', 0.15 + back * 2.0],
    ['crown', back > 0.55 ? (back - 0.55) * 3.2 : 0],
  ];
  let sum = 0;
  for (const [, w] of table) sum += Math.max(0, w);
  let roll = random() * sum;
  for (const [id, w] of table) {
    roll -= Math.max(0, w);
    if (roll <= 0) return id;
  }
  return 'pepper';
}

function kartAhead(state, kart) {
  let best = null;
  let bestGap = Infinity;
  for (const other of state.karts) {
    if (other === kart || other.finished) continue;
    const gap = other.progress - kart.progress;
    if (gap > 0 && gap < bestGap) {
      bestGap = gap;
      best = other;
    }
  }
  return best;
}

/** Fire the kart's held item. Returns an event name for sound and messages. */
export function useItem(state, kart) {
  if (!kart.item || kart.roulette > 0 || kart.spin > 0) return null;
  const id = kart.item;
  if (id === 'peppers3') {
    kart.itemCount -= 1;
    if (kart.itemCount <= 0) kart.item = null;
    kart.boost = Math.max(kart.boost, 1.05);
    return 'pepper';
  }
  kart.item = null;
  kart.itemCount = 0;
  if (id === 'pepper') {
    kart.boost = Math.max(kart.boost, 1.2);
    return 'pepper';
  }
  if (id === 'bubble') {
    kart.shield = 14;
    return 'bubble';
  }
  if (id === 'crown') {
    kart.crown = 6.5;
    kart.boost = Math.max(kart.boost, 6.5);
    return 'crown';
  }
  if (id === 'gale') {
    kart.gale = 2.6;
    kart.boost = Math.max(kart.boost, 2.2);
    return 'gale';
  }
  if (id === 'kelp') {
    const back = 46;
    state.hazards.push({
      x: kart.x - Math.cos(kart.angle) * back,
      y: kart.y - Math.sin(kart.angle) * back,
      owner: kart.id,
      age: 0,
      life: 26,
    });
    return 'kelp';
  }
  if (id === 'firefly') {
    const target = kartAhead(state, kart);
    state.projectiles.push({
      x: kart.x + Math.cos(kart.angle) * 34,
      y: kart.y + Math.sin(kart.angle) * 34,
      angle: kart.angle,
      speed: 430,
      owner: kart.id,
      target: target ? target.id : -1,
      life: 7,
      wobble: 0,
    });
    return 'firefly';
  }
  return null;
}

/** Advance fireflies and kelp; pushes hit events into `events`. */
export function stepItems(state, dt, events) {
  for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
    const p = state.projectiles[i];
    p.life -= dt;
    p.wobble += dt * 9;
    const target = state.karts[p.target];
    if (target && !target.finished) {
      const want = Math.atan2(target.y - p.y, target.x - p.x);
      const turn = wrapAngle(want - p.angle);
      p.angle += Math.max(-2.9 * dt, Math.min(2.9 * dt, turn));
      p.speed = Math.min(560, p.speed + 260 * dt);
    }
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;
    let dead = p.life <= 0;
    for (const kart of state.karts) {
      if (kart.id === p.owner || kart.finished) continue;
      if (Math.hypot(kart.x - p.x, kart.y - p.y) < 34) {
        const outcome = hitKart(kart, p);
        events.push({ type: 'itemHit', kart, outcome, by: p.owner });
        dead = true;
        break;
      }
    }
    if (dead) state.projectiles.splice(i, 1);
  }

  for (let i = state.hazards.length - 1; i >= 0; i -= 1) {
    const h = state.hazards[i];
    h.age += dt;
    h.life -= dt;
    let dead = h.life <= 0;
    if (!dead && h.age > 0.6) {
      for (const kart of state.karts) {
        if (kart.finished) continue;
        if (kart.id === h.owner && h.age < 2.2) continue;
        if (Math.hypot(kart.x - h.x, kart.y - h.y) < 30) {
          const outcome = hitKart(kart, h);
          events.push({ type: 'kelpHit', kart, outcome, by: h.owner });
          dead = outcome !== 'crowned';
          break;
        }
      }
    }
    if (dead) state.hazards.splice(i, 1);
  }
}
