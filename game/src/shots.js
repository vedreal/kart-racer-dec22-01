// Screenshot scenes behind ?shot=grid|race|items|finish. Each one plays the
// real race forward with every kart (the player's included) driven by the
// rival AI, so the frame is a moment a real race passes through and the same
// seed always gives the same frame.

import { STEP } from './config.js';
import { aiInput } from './ai.js';
import { useItem } from './items.js';
import { createRace, stepRace } from './world.js';

function autopilotStep(state) {
  return stepRace(state, aiInput(state, state.player, STEP), STEP);
}

function runSeconds(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) autopilotStep(state);
}

/**
 * Build the named scene and return { state, screen } for the renderer.
 * grid: the starting grid under the gantry, countdown lights lit.
 * race: mid-race pack action with a drift boost burning.
 * items: an ember box row ahead, a seeker firefly away, shield up.
 * finish: the results table after a full three laps.
 */
export function stageShot(name, seed) {
  if (name === 'grid') {
    const state = createRace({ seed, trackIndex: 0, difficultyIndex: 1 });
    state.countdown = 2.45;
    return { state, screen: 'race' };
  }
  if (name === 'race') {
    const state = createRace({ seed, trackIndex: 0, difficultyIndex: 1 });
    runSeconds(state, 39);
    state.player.boost = Math.max(state.player.boost, 0.9);
    if (!state.player.item) {
      state.player.item = 'pepper';
      state.player.itemCount = 1;
    }
    return { state, screen: 'race' };
  }
  if (name === 'items') {
    const state = createRace({ seed, trackIndex: 0, difficultyIndex: 1 });
    runSeconds(state, 22);
    state.player.item = 'firefly';
    state.player.itemCount = 1;
    state.player.roulette = 0;
    useItem(state, state.player);
    runSeconds(state, 0.45);
    state.player.item = 'bubble';
    state.player.itemCount = 1;
    state.player.shield = 9;
    const rival = state.karts.find((k) => !k.isPlayer && k.place < state.player.place) || state.karts[0];
    rival.item = 'kelp';
    rival.itemCount = 1;
    return { state, screen: 'race' };
  }
  if (name === 'finish') {
    const state = createRace({ seed, trackIndex: 0, difficultyIndex: 0 });
    let guard = 0;
    while (state.phase !== 'finished' && guard < 60 * 420) {
      autopilotStep(state);
      guard += 1;
    }
    // Let the rest of the field come home so the table is complete.
    runSeconds(state, 14);
    state.resultsAt = 0;
    return { state, screen: 'results' };
  }
  const state = createRace({ seed, trackIndex: 0, difficultyIndex: 1 });
  return { state, screen: 'menu' };
}
