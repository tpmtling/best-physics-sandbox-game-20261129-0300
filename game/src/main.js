// Boot and game loop: fixed-timestep physics, rendering, sound hooks and
// the ?shot= staging mode used for the entry screenshots.
import { createGame, VIEW_W, VIEW_H } from './world.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { runShot } from './shots.js';
import { playThud, playWin, playLose } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') ?? 'topple-yard';
const game = createGame(seed);
const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

attachInput(canvas, game);

// Staged screenshot mode: build the scene, step it, freeze it.
const shotName = params.get('shot');
if (shotName) {
  const steps = Number(params.get('steps') ?? 60);
  runShot(game, shotName, steps);
  render(ctx, game);
  document.title = `Topple Yard — shot ${shotName}`;
}

window.__toppleYard = {
  game,
  state: () => ({
    mode: game.mode,
    score: game.score,
    bodies: game.world.bodies.length,
    challengeState: game.challengeState,
    targetsDown: game.targetsDown,
    targetsTotal: game.targetsTotal,
    paused: game.paused,
  }),
};

let lastState = game.challengeState;
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!shotName) {
    acc += dt;
    while (acc >= STEP) {
      game.update(STEP);
      acc -= STEP;
    }
    for (const hit of game.world.impacts) playThud(hit.strength);
    if (game.challengeState !== lastState) {
      if (game.challengeState === 'won') playWin();
      if (game.challengeState === 'lost') playLose();
      lastState = game.challengeState;
    }
    render(ctx, game);
  }
  requestAnimationFrame(frame);
}

if (!shotName) requestAnimationFrame(frame);
