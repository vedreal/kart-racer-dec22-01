// The race itself: grid, countdown, laps, places, pickups, collisions and
// the finish. Rendering and sound read this state; they never change it.

import { COUNTDOWN_SECONDS, DIFFICULTIES, RACE_LAPS, RACERS, TRACKS } from './config.js';
import { aiInput } from './ai.js';
import { rollItem, stepItems, useItem } from './items.js';
import { collideKarts, createKart, hitKart, stepKart } from './kart.js';
import { createRandom } from './random.js';
import { arcDelta, buildTrack, nearestOnTrack, sampleAt, surfaceAt } from './track.js';

export function createRace(options) {
  const trackDef = TRACKS[options.trackIndex || 0];
  const seed = options.seed || 1;
  const track = buildTrack(trackDef, seed);
  const random = createRandom(seed * 7919 + 13);
  const difficulty = DIFFICULTIES[options.difficultyIndex ?? 1];

  const racers = RACERS.map((r, i) => ({ ...r }));
  if (options.playerColour) {
    racers[0].body = options.playerColour.body;
    racers[0].trim = options.playerColour.trim;
  }
  // Shuffle the rivals so the grid order changes with the seed; player starts 6th.
  const rivals = racers.slice(1);
  for (let i = rivals.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  const gridOrder = [...rivals.slice(0, 5), racers[0], ...rivals.slice(5)];

  const karts = gridOrder.map((racer, slot) => {
    const kart = createKart(racer, slot, racer === racers[0]);
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const back = 70 + row * 92;
    const spot = sampleAt(track, -back);
    const lateral = col * track.roadHalf * 0.42;
    kart.x = spot.x - Math.sin(spot.angle) * lateral;
    kart.y = spot.y + Math.cos(spot.angle) * lateral;
    kart.angle = spot.angle;
    kart.s = spot.s;
    kart.index = spot.index;
    kart.lateral = lateral;
    kart.progress = -back;
    kart.place = slot + 1;
    return kart;
  });

  const player = karts.find((k) => k.isPlayer);
  return {
    track,
    trackDef,
    karts,
    player,
    difficulty,
    random,
    seed,
    phase: 'countdown', // countdown, race, finished
    countdown: COUNTDOWN_SECONDS,
    time: 0,
    laps: RACE_LAPS,
    projectiles: [],
    hazards: [],
    particles: [],
    messages: [],
    shake: 0,
    winner: null,
    resultsAt: 0,
  };
}

export function standings(state) {
  return [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function updatePlaces(state) {
  standings(state).forEach((kart, i) => { kart.place = i + 1; });
}

function addMessage(state, text, colour) {
  state.messages.push({ text, colour: colour || '#ffffff', age: 0 });
  if (state.messages.length > 3) state.messages.shift();
}

function updateProgress(state, kart, events) {
  const track = state.track;
  const near = nearestOnTrack(track, kart.x, kart.y, kart.index);
  const delta = arcDelta(track, kart.s, near.s);
  if (Math.abs(delta) < 140) kart.progress += delta;
  kart.s = near.s;
  kart.index = near.index;
  kart.lateral = near.lateral;
  kart.surface = surfaceAt(track, kart.x, kart.y, near);
  kart.wrongWay = state.phase === 'race' && kart.speed > 60 &&
    Math.cos(kart.angle - near.angle) < -0.55 && kart.surface !== 'water';

  const lapNow = Math.max(1, Math.min(state.laps, Math.floor(kart.progress / track.length) + 1));
  if (lapNow > kart.lap && !kart.finished) {
    const lapTime = state.time - kart.lapStart;
    kart.lastLap = lapTime;
    if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    kart.lapStart = state.time;
    kart.lap = lapNow;
    events.push({ type: 'lap', kart, lap: lapNow, lapTime });
    if (kart.isPlayer) {
      addMessage(state, lapNow === state.laps ? 'FINAL LAP!' : `LAP ${lapNow} OF ${state.laps}`, '#ffd75e');
    }
  }
  if (!kart.finished && kart.progress >= state.laps * track.length) {
    kart.finished = true;
    kart.finishTime = state.time;
    const lapTime = state.time - kart.lapStart;
    kart.lastLap = lapTime;
    if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    if (!state.winner) state.winner = kart;
    events.push({ type: 'finish', kart });
    if (kart.isPlayer) {
      state.phase = 'finished';
      state.resultsAt = state.time + 2.4;
      addMessage(state, 'FINISH!', '#7ee081');
    }
  }
}

function updatePickups(state, kart, dt, events) {
  if (kart.roulette > 0) {
    kart.roulette -= dt;
    if (kart.roulette <= 0) {
      kart.item = rollItem(kart.place, state.karts.length, state.random);
      kart.itemCount = kart.item === 'peppers3' ? 3 : 1;
      events.push({ type: 'itemReady', kart, item: kart.item });
    }
  }
  for (const box of state.track.itemBoxes) {
    if (!box.active) continue;
    if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
      box.active = false;
      box.respawn = 6;
      if (!kart.item && kart.roulette <= 0) {
        kart.roulette = 0.85;
        events.push({ type: 'itemBox', kart });
      }
    }
  }
  for (const pad of state.track.boostPads) {
    if (kart.padCooldown <= 0 && Math.hypot(kart.x - pad.x, kart.y - pad.y) < 62) {
      kart.boost = Math.max(kart.boost, 1.0);
      kart.padCooldown = 1.6;
      events.push({ type: 'boostPad', kart });
    }
  }
}

function spawnParticles(state, kart, kind, count) {
  for (let i = 0; i < count; i += 1) {
    const a = state.random() * Math.PI * 2;
    const sp = 40 + state.random() * 150;
    state.particles.push({
      kind,
      x: kart.x, y: kart.y,
      vx: Math.cos(a) * sp - kart.vx * 0.25,
      vy: Math.sin(a) * sp - kart.vy * 0.25,
      life: 0.45 + state.random() * 0.6,
      age: 0,
      size: 3 + state.random() * 6,
    });
  }
}

/**
 * Advance the whole race one fixed step. `playerInput` drives the player's
 * kart; rivals drive themselves. Returns the events that happened.
 */
export function stepRace(state, playerInput, dt) {
  const events = [];
  for (const m of state.messages) m.age += dt;
  state.messages = state.messages.filter((m) => m.age < 2.6);
  for (const box of state.track.itemBoxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
    if (p.age >= p.life) state.particles.splice(i, 1);
  }
  state.shake = Math.max(0, state.shake - dt * 2.4);

  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown - 0.6);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown - 0.6);
    if (after !== before && after >= 0) events.push({ type: 'count', n: after });
    if (state.countdown <= 0.6) {
      state.phase = 'race';
      state.time = 0;
      for (const kart of state.karts) kart.lapStart = 0;
      events.push({ type: 'go' });
      addMessage(state, 'GO!', '#7ee081');
    }
    return events;
  }

  state.time += dt;
  for (const kart of state.karts) {
    let input;
    if (kart.isPlayer && state.phase !== 'finished') input = playerInput;
    else if (kart.finished || state.phase === 'finished') input = aiInput(state, kart, dt);
    else input = aiInput(state, kart, dt);
    if (input.useItem) {
      const used = useItem(state, kart);
      if (used) events.push({ type: 'itemUsed', kart, item: used });
    }
    const kartEvents = stepKart(kart, input, dt);
    for (const name of kartEvents) events.push({ type: name, kart });
    if (kart.drift.active) spawnParticles(state, kart, 'drift', 1);
    if (kart.boost > 0) spawnParticles(state, kart, 'flame', 2);
    if (kart.surface === 'water' && Math.abs(kart.speed) > 50) spawnParticles(state, kart, 'splash', 1);
    if (kart.crown > 0) spawnParticles(state, kart, 'sparkle', 1);
    updateProgress(state, kart, events);
    if (!kart.finished) updatePickups(state, kart, dt, events);
  }

  for (let i = 0; i < state.karts.length; i += 1) {
    for (let j = i + 1; j < state.karts.length; j += 1) {
      const a = state.karts[i];
      const b = state.karts[j];
      const impact = collideKarts(a, b);
      if (impact > 0.25) {
        events.push({ type: 'bump', kart: a, other: b, impact });
        if (a.isPlayer || b.isPlayer) state.shake = Math.min(1, impact);
      }
      // A crowned kart bowls rivals aside.
      if (a.crown > 0 && impact > 0) {
        const outcome = hitKart(b, a);
        if (outcome === 'spun') events.push({ type: 'itemHit', kart: b, outcome, by: a.id });
      }
      if (b.crown > 0 && impact > 0) {
        const outcome = hitKart(a, b);
        if (outcome === 'spun') events.push({ type: 'itemHit', kart: a, outcome, by: b.id });
      }
    }
  }

  stepItems(state, dt, events);
  updatePlaces(state);
  return events;
}

export function formatTime(seconds) {
  if (!seconds || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
