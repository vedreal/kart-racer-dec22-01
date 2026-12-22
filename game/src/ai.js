// Rival drivers: each follows a racing line that opens up corners, brakes for
// the sharp ones, drifts the hairpins, dodges kelp, overtakes, uses its items
// and rubber-bands gently so the pack never fully escapes or collapses.

import { KART } from './config.js';
import { arcDelta, sampleAt, wrapAngle } from './track.js';

function racingLineOffset(track, kart, lookS) {
  const ahead = sampleAt(track, lookS);
  // Swing wide before a corner, clip the inside through it.
  const line = -ahead.curve * track.roadHalf * 0.85;
  return Math.max(-track.roadHalf * 0.72, Math.min(track.roadHalf * 0.72, line));
}

function avoidanceOffset(state, kart) {
  let shift = 0;
  for (const other of state.karts) {
    if (other === kart) continue;
    const gap = arcDelta(state.track, kart.s, other.s);
    if (gap > 0 && gap < 130 && Math.abs(other.lateral - kart.lateral) < 52) {
      shift += (kart.lateral <= other.lateral ? -1 : 1) * 62;
    }
  }
  for (const hazard of state.hazards) {
    const dx = hazard.x - kart.x;
    const dy = hazard.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 0 && ahead < 150 && Math.abs(side) < 56) shift += (side > 0 ? -1 : 1) * 74;
  }
  return Math.max(-110, Math.min(110, shift));
}

function cornerSpeed(track, kart) {
  let limit = KART.topSpeed * 1.04;
  for (const look of [90, 170, 260, 360]) {
    const c = sampleAt(track, kart.s + look + Math.max(0, kart.speed) * 0.35);
    const sharp = Math.abs(c.curve);
    const allowed = KART.topSpeed * (1.06 - Math.min(0.62, sharp * 0.52));
    limit = Math.min(limit, allowed + look * 0.12);
  }
  return limit;
}

function wantsItem(state, kart, dt) {
  if (!kart.item || kart.roulette > 0) return false;
  kart.ai.itemTimer -= dt * state.difficulty.aiItemRate;
  if (kart.ai.itemTimer > 0) return false;
  const ahead = state.karts.some((o) => o !== kart && o.progress > kart.progress && o.progress - kart.progress < 850);
  const behind = state.karts.some((o) => o !== kart && kart.progress > o.progress && kart.progress - o.progress < 260);
  const straight = Math.abs(sampleAt(state.track, kart.s + 220).curve) < 0.35;
  let use = false;
  if (kart.item === 'pepper' || kart.item === 'peppers3' || kart.item === 'gale') use = straight;
  else if (kart.item === 'firefly') use = ahead;
  else if (kart.item === 'kelp') use = behind || state.random() < 0.3;
  else use = true; // bubble and crown go on straight away
  if (use) kart.ai.itemTimer = 1.4 + state.random() * 2.6;
  return use;
}

/** One rival's controls for this step, in the same shape as the player's. */
export function aiInput(state, kart, dt) {
  const track = state.track;
  kart.ai.wobble += dt;
  const personal = Math.sin(kart.ai.wobble * 0.35 + kart.id * 2.1) * track.roadHalf * 0.3;
  const lookS = kart.s + 120 + Math.max(0, kart.speed) * 0.62;
  const target = sampleAt(track, lookS);
  const offset = racingLineOffset(track, kart, lookS + 160) + personal + avoidanceOffset(state, kart);
  const clamped = Math.max(-track.roadHalf * 0.82, Math.min(track.roadHalf * 0.82, offset));
  const tx = target.x - Math.sin(target.angle) * clamped;
  const ty = target.y + Math.cos(target.angle) * clamped;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Pace: skill and difficulty, eased toward the player by rubber-banding.
  let pace = kart.skill * state.difficulty.aiSpeed;
  const gapToPlayer = kart.progress - state.player.progress;
  const rubber = state.difficulty.rubber;
  if (gapToPlayer > 700) pace -= Math.min(0.09, (gapToPlayer - 700) / 9000) * rubber;
  if (gapToPlayer < -700) pace += Math.min(0.1, (-gapToPlayer - 700) / 8000) * rubber;
  if (kart.place === 1 && gapToPlayer > 0) pace -= 0.012 * rubber;

  const limit = cornerSpeed(track, kart) * pace + (kart.boost > 0 ? 150 : 0);
  let throttle = 1;
  if (kart.speed > limit + 26) throttle = -0.55;
  else if (kart.speed > limit) throttle = 0.15;
  // Spun around and facing the wrong way: arc back around at full lock
  // instead of reversing down the track, which never recovers.
  if (Math.abs(diff) > 1.9 && kart.spin <= 0) {
    return {
      throttle: kart.speed < -30 ? -0.4 : 0.85,
      steer: Math.sign(diff),
      drift: false,
      useItem: false,
    };
  }

  // Drift with commitment: once a rival tips into a hairpin it holds the
  // slide long enough to charge a mini-turbo, like a player would.
  const sharpAhead = Math.abs(sampleAt(track, kart.s + 190).curve);
  kart.ai.driftTime = Math.max(0, (kart.ai.driftTime || 0) - dt);
  if (kart.ai.driftTime <= 0 && sharpAhead > 0.58 && kart.speed > 198 &&
      Math.abs(steer) > 0.4 && kart.surface === 'road') {
    kart.ai.driftTime = 0.85 + state.random() * 0.55;
    kart.ai.driftDir = Math.sign(steer);
  }
  const drift = kart.ai.driftTime > 0 && kart.speed > 150 && kart.surface === 'road';
  const finalSteer = drift
    ? kart.ai.driftDir * Math.max(0.55, Math.min(1, kart.ai.driftDir * steer))
    : steer;

  // Stuck against scenery or a rival: back up briefly, then go again.
  if (Math.abs(kart.speed) < 16 && state.phase === 'race') kart.ai.stuck += dt;
  else kart.ai.stuck = 0;
  if (kart.ai.stuck > 1.1 && kart.ai.stuck < 1.9) {
    return { throttle: -1, steer: -steer, drift: false, useItem: false };
  }

  return { throttle, steer: finalSteer, drift, useItem: wantsItem(state, kart, dt) };
}
