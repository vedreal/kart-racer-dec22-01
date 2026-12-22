// Lantern Lagoon Kart Cup: screens, the fixed-step loop, and wiring between
// input, the race simulation, the renderer, the HUD and the synth audio.

import { BEST_KEY, PLAYER_COLOURS, STEP } from './config.js';
import { aiInput } from './ai.js';
import { GameAudio } from './audio.js';
import { drawHUD, drawHelp, drawMenu, drawPause, drawResults, ordinal } from './hud.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';
import { createRace, stepRace } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new GameAudio();

const ui = {
  screen: 'menu', // menu, help, race, pause, results
  trackIndex: 0,
  difficultyIndex: 1,
  colourIndex: 0,
  time: 0,
  mouse: input.mouse,
  best: loadBest(),
  buttons: [],
  seed: Math.floor(Math.random() * 100000) + 1,
};

function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveBest(state) {
  const result = { place: state.player.place, time: state.player.finishTime };
  if (!ui.best || result.place < ui.best.place ||
      (result.place === ui.best.place && result.time < ui.best.time)) {
    ui.best = result;
    try {
      window.localStorage.setItem(BEST_KEY, JSON.stringify(result));
    } catch {
      // Private browsing: the cup goes on without a record book.
    }
  }
}

// A demo race idles behind the menu so the lagoon is alive before you start.
let demo = createRace({ seed: 7, trackIndex: 0, difficultyIndex: 1 });
let state = demo;
let shotMode = false;

function startRace() {
  ui.seed += 1;
  state = createRace({
    seed: ui.seed,
    trackIndex: ui.trackIndex,
    difficultyIndex: ui.difficultyIndex,
    playerColour: PLAYER_COLOURS[ui.colourIndex],
  });
  ui.screen = 'race';
  renderer.follow(state, 0, true);
  status.textContent = `Race starting on ${state.trackDef.name}. You are on the grid in 6th.`;
}

function toMenu() {
  demo = createRace({ seed: ui.seed + 31, trackIndex: ui.trackIndex, difficultyIndex: 1 });
  state = demo;
  ui.screen = 'menu';
  renderer.follow(state, 0, true);
}

function handleEvents(events) {
  for (const e of events) {
    const mine = e.kart && e.kart.isPlayer;
    if (e.type === 'count') audio.play('count');
    else if (e.type === 'go') audio.play('go');
    else if (e.type === 'itemBox' && mine) audio.play('itemBox');
    else if (e.type === 'itemReady' && mine) audio.play('itemReady');
    else if (e.type === 'itemUsed' && mine) audio.play(e.item);
    else if (e.type === 'boostPad' && mine) audio.play('boostPad');
    else if (e.type === 'driftBoost' && mine) audio.play('driftBoost');
    else if (e.type === 'bump' && (mine || (e.other && e.other.isPlayer))) audio.play('bump');
    else if ((e.type === 'itemHit' || e.type === 'kelpHit')) {
      if (mine) audio.play(e.outcome === 'blocked' ? 'blocked' : 'hit');
      if (mine && e.outcome === 'spun') status.textContent = 'You spun out!';
    } else if (e.type === 'lap' && mine) {
      audio.play('lap');
      status.textContent = `Lap ${e.lap} of ${state.laps}, in ${ordinal(state.player.place)}.`;
    } else if (e.type === 'finish' && mine) {
      audio.play('finish');
      saveBest(state);
      status.textContent = `Finished ${ordinal(state.player.place)}.`;
    }
  }
}

function handleButtons() {
  if (!input.mouse.clicked) return;
  const hit = ui.buttons.find((b) =>
    input.mouse.x >= b.x && input.mouse.x <= b.x + b.w &&
    input.mouse.y >= b.y && input.mouse.y <= b.y + b.h);
  if (!hit) return;
  audio.ensure();
  audio.play('click');
  if (hit.id === 'start' || hit.id === 'again' || hit.id === 'restart') startRace();
  else if (hit.id === 'menu') toMenu();
  else if (hit.id === 'resume') ui.screen = 'race';
  else if (hit.id === 'closeHelp') ui.screen = 'menu';
  else if (hit.id.startsWith('track')) {
    ui.trackIndex = Number(hit.id.slice(5));
    toMenu();
  } else if (hit.id.startsWith('colour')) ui.colourIndex = Number(hit.id.slice(6));
  else if (hit.id.startsWith('diff')) ui.difficultyIndex = Number(hit.id.slice(4));
}

function handleKeys() {
  if (input.wasPressed('m')) {
    audio.ensure();
    status.textContent = audio.toggleMute() ? 'Sound off.' : 'Sound on.';
  }
  if (ui.screen === 'menu') {
    if (input.wasPressed('enter', ' ')) { audio.ensure(); startRace(); }
    if (input.wasPressed('h')) ui.screen = 'help';
    if (input.wasPressed('arrowleft', 'a')) ui.trackIndex = (ui.trackIndex + 1) % 2;
    if (input.wasPressed('arrowright', 'd')) ui.trackIndex = (ui.trackIndex + 1) % 2;
  } else if (ui.screen === 'help') {
    if (input.wasPressed('h', 'escape', 'enter')) ui.screen = 'menu';
  } else if (ui.screen === 'race') {
    if (input.wasPressed('p', 'escape')) ui.screen = 'pause';
  } else if (ui.screen === 'pause') {
    if (input.wasPressed('p', 'escape', 'enter')) ui.screen = 'race';
  } else if (ui.screen === 'results') {
    if (input.wasPressed('enter', ' ')) startRace();
    if (input.wasPressed('escape')) toMenu();
  }
}

function stepSimulation(dt) {
  if (ui.screen === 'menu' || ui.screen === 'help') {
    handleEvents(stepRace(demo, aiInput(demo, demo.player, dt), dt));
    renderer.follow(demo, dt, false);
    return;
  }
  if (ui.screen !== 'race' && ui.screen !== 'results') return;
  const kartScreen = renderer.worldToScreen(state.player.x, state.player.y);
  const driving = input.driving(kartScreen);
  handleEvents(stepRace(state, driving, dt));
  renderer.follow(state, dt, false);
  if (state.phase === 'finished' && state.time >= state.resultsAt && ui.screen === 'race') {
    ui.screen = 'results';
  }
}

function draw(dt) {
  const shown = (ui.screen === 'menu' || ui.screen === 'help') ? demo : state;
  renderer.beginFrame(shown, dt);
  renderer.drawWorld(shown);
  const ctx = renderer.ctx;
  ui.buttons = [];
  if (ui.screen === 'menu') ui.buttons = drawMenu(ctx, ui);
  else if (ui.screen === 'help') ui.buttons = drawHelp(ctx, ui);
  else if (ui.screen === 'pause') {
    drawHUD(ctx, state, ui);
    ui.buttons = drawPause(ctx, ui);
  } else if (ui.screen === 'results') {
    drawHUD(ctx, state, ui);
    ui.buttons = drawResults(ctx, state, ui);
  } else drawHUD(ctx, state, ui);
  renderer.endFrame();
}

// Screenshot scenes: ?shot=grid|race|items|finish&seed=N renders one staged
// frame of the real game and holds it.
const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  shotMode = true;
  const staged = stageShot(params.get('shot'), Number(params.get('seed')) || 1);
  state = staged.state;
  demo = staged.state;
  ui.screen = staged.screen;
  renderer.follow(state, 0, true);
  if (params.get('shot') === 'grid') {
    // Frame the whole grid and the gantry, not just the player's kart.
    renderer.camera.x += 115;
    renderer.camera.y -= 60;
    renderer.camera.zoom = 0.82;
  }
  draw(0.016);
  window.__shotReady = true;
}

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (shotMode) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  ui.time += dt;
  handleKeys();
  handleButtons();
  accumulator += dt;
  while (accumulator >= STEP) {
    stepSimulation(STEP);
    accumulator -= STEP;
  }
  const shown = (ui.screen === 'menu' || ui.screen === 'help') ? demo : state;
  audio.update(shown.player.speed / 420, ui.screen === 'race');
  draw(dt);
  input.endFrame();
}
requestAnimationFrame(frame);

window.addEventListener('pointerdown', () => audio.ensure(), { once: true });
window.addEventListener('keydown', () => audio.ensure(), { once: true });
