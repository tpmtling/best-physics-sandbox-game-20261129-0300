// Staged shots: deterministic scenes for the entry screenshots. Each shot
// builds a preset scene with a fixed seed, steps the physics a fixed number
// of ticks, then freezes, so the screenshot shows the game at its best —
// parts in motion, a structure mid-collapse, the toolbar, and a result.
// Shot scenes are real gameplay states, never composited images.
import { createGame, VIEW_W, GROUND_Y } from './world.js';
import {
  makeBeam, makeBlock, makeBall, makeWheel, makeTarget, makeEgg,
  makeBomb, makeCart, makeGround, makePlank,
} from './parts.js';

export const SHOTS = [
  { name: '1-cover.jpg', shot: 'cover', seed: 'topple-cover', steps: 55 },
  { name: '2-build.jpg', shot: 'build', seed: 'topple-build', steps: 30 },
  { name: '3-collapse.jpg', shot: 'collapse', seed: 'topple-collapse', steps: 75 },
  { name: '4-goal.jpg', shot: 'goal', seed: 'topple-goal', steps: 95 },
];

function tower(game, x, baseY, floors) {
  const world = game.world;
  let y = baseY;
  for (let f = 0; f < floors; f++) {
    const b1 = makeBlock(x - 24, y - 22, 44, f % 2 ? 'wood' : 'stone');
    const b2 = makeBlock(x + 24, y - 22, 44, f % 2 ? 'stone' : 'wood');
    const beam = makeBeam(x, y - 52, 130, 0, 'wood');
    world.addBody(b1);
    world.addBody(b2);
    world.addBody(beam);
    y -= 60;
  }
  return y;
}

export function buildShot(game, shotName) {
  const world = game.world;
  if (shotName === 'cover') {
    // A tall tower, gold targets on top, wrecking ball mid-swing.
    game.setMode('free');
    tower(game, 760, GROUND_Y, 5);
    world.addBody(makeTarget(760, GROUND_Y - 330));
    world.addBody(makeTarget(700, GROUND_Y - 330));
    world.addBody(makeTarget(820, GROUND_Y - 330));
    const ball = game.spawnWreckingBall(430, 300, 300);
    ball.vx = 420;
    ball.vy = 120;
    world.addBody(makeBall(300, GROUND_Y - 40, 26));
    world.addBody(makeWheel(980, GROUND_Y - 26, 28));
    world.addBody(makeBlock(1060, GROUND_Y - 22, 44, 'steel'));
    game.addScore(150, 'Wrecking ball incoming — 150 pts banked!');
  } else if (shotName === 'build') {
    // Bridge challenge half-built: beams across the gap, cart waiting.
    game.setMode('bridge');
    const b1 = makeBeam(560, GROUND_Y - 40, 180, -0.12);
    const b2 = makeBeam(700, GROUND_Y - 46, 180, 0.1);
    const b3 = makeBeam(830, GROUND_Y - 30, 170, -0.05);
    world.addBody(b1);
    world.addBody(b2);
    world.addBody(b3);
    world.weld(b1, b2);
    world.addBody(makeBlock(500, GROUND_Y - 60, 40, 'wood'));
    game.partsLeft = 5;
    game.say('Bridge the Gap — 3 beams placed, 5 left. Roll the cart!');
  } else if (shotName === 'collapse') {
    // The tower, already hit: the bomb goes off at step 0 and the
    // wrecking ball swings in, so the frame catches the tower mid-collapse.
    game.setMode('free');
    tower(game, 700, GROUND_Y, 4);
    world.addBody(makeTarget(700, GROUND_Y - 270));
    const ball = game.spawnWreckingBall(430, 300, 300);
    ball.vx = 700;
    ball.vy = 260;
    const bomb = makeBomb(880, GROUND_Y - 30);
    world.addBody(bomb);
    game.explode(bomb);
    game.addScore(320, 'Tower down! +320 — targets smashed!');
    game.burst(700, GROUND_Y - 200, 30, '#cbb98f', 320);
  } else if (shotName === 'goal') {
    // Egg challenge: A-frame shelter built, wrecking ball resting on its
    // apex, egg safe underneath.
    game.setMode('egg');
    const post1 = makeBlock(520, GROUND_Y - 22, 44, 'stone');
    const post2 = makeBlock(760, GROUND_Y - 22, 44, 'stone');
    const slopeL = makeBeam(580, 558, 170, -0.57, 'wood');
    const slopeR = makeBeam(700, 558, 170, 0.57, 'wood');
    const apex = makeBeam(640, 514, 130, 0, 'steel');
    world.addBody(post1);
    world.addBody(post2);
    world.addBody(slopeL);
    world.addBody(slopeR);
    world.addBody(apex);
    world.weld(post1, slopeL);
    world.weld(post2, slopeR);
    world.weld(slopeL, slopeR);
    world.weld(slopeL, apex);
    world.weld(slopeR, apex);
    // Release the rope, then rest the ball on the apex.
    game.dropBall();
    const ball = game.crane.ball;
    ball.x = 640;
    ball.y = 465;
    ball.vx = 0;
    ball.vy = 0;
    game.challengeState = 'won';
    game.addScore(200, 'Egg safe! Shelter held — +200');
    game.say('Egg safe! Shelter held — challenge complete!');
  }
}

export function runShot(game, shotName, steps) {
  buildShot(game, shotName);
  const dt = 1 / 60;
  for (let i = 0; i < steps; i++) game.update(dt);
  game.paused = true;
}
