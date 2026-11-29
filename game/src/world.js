// World: the game state around the physics engine — modes, challenges,
// scoring, particles, explosions and the crane that holds the wrecking ball.
import { createWorld, DEFAULT_GRAVITY, wake } from './physics.js';
import {
  makeBeam, makeBlock, makeBall, makeWheel, makeTarget, makeEgg,
  makeBomb, makeCart, makeGround, makePlank,
} from './parts.js';
import { mulberry32, hashSeed, range } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 640;

export const CHALLENGES = [
  {
    id: 'free', name: 'Free Play', goal: 'Build anything. Smash it. No limits, no timer.',
    parts: Infinity,
  },
  {
    id: 'knockdown', name: 'Knockdown', goal: 'Knock every gold target off its platform. You get 3 launch balls.',
    parts: 3,
  },
  {
    id: 'bridge', name: 'Bridge the Gap', goal: 'Span the gap with 8 beams, then roll the cart across.',
    parts: 8,
  },
  {
    id: 'egg', name: 'Protect the Egg', goal: 'Build a shelter from 10 parts. The wrecking ball drops — keep the egg whole.',
    parts: 10,
  },
];

export function createGame(seedText = 'topple-yard') {
  const rand = mulberry32(hashSeed(seedText));
  const world = createWorld();
  const game = {
    world,
    rand,
    mode: 'free',
    paused: false,
    score: 0,
    message: '',
    messageAt: 0,
    partsLeft: Infinity,
    ballsLeft: 3,
    challengeState: 'build', // 'build' | 'running' | 'won' | 'lost'
    challengeTimer: 0,
    targetsDown: 0,
    targetsTotal: 0,
    particles: [],
    shake: 0,
    wind: 0,
    gravityScale: 1,
    crane: null, // {anchorX, anchorY, ball, rope}
    dragSpring: null,
    dragBody: null,
    placed: 0,
    smashed: 0,
    stats: { placed: 0, smashed: 0, launches: 0 },
  };

  game.buildGround = function buildGround() {
    world.clearDynamic();
    world.pins.length = 0;
    world.springs.length = 0;
    world.ropes.length = 0;
    game.particles.length = 0;
    game.crane = null;
    game.dragSpring = null;
    game.dragBody = null;
    world.addBody(makeGround(VIEW_W / 2, GROUND_Y + 40, VIEW_W + 200, 80));
    // A couple of starter props so free play never opens empty.
    if (game.mode === 'free') {
      const b1 = makeBlock(300, GROUND_Y - 22);
      const b2 = makeBlock(300, GROUND_Y - 66);
      const b3 = makeBlock(344, GROUND_Y - 22);
      const beam = makeBeam(322, GROUND_Y - 100, 130);
      world.addBody(b1);
      world.addBody(b2);
      world.addBody(b3);
      world.addBody(beam);
      world.weld(b2, beam);
      game.score = 0;
      game.partsLeft = Infinity;
    }
  };

  game.setMode = function setMode(modeId) {
    game.mode = modeId;
    game.score = 0;
    game.challengeState = 'build';
    game.challengeTimer = 0;
    game.targetsDown = 0;
    game.stats = { placed: 0, smashed: 0, launches: 0 };
    const ch = CHALLENGES.find((c) => c.id === modeId);
    game.partsLeft = ch.parts;
    game.ballsLeft = 3;
    game.buildGround();
    if (modeId === 'knockdown') game.setupKnockdown();
    if (modeId === 'bridge') game.setupBridge();
    if (modeId === 'egg') game.setupEgg();
    game.say(ch.goal);
  };

  game.setupKnockdown = function setupKnockdown() {
    // A pyramid of blocks with gold targets on top, on a raised platform.
    const px = 880;
    // A flush slab: its top is level with the yard, so a rolling launch
    // ball can run straight onto it and into the pyramid.
    const plat = makePlank(px, GROUND_Y + 7, 340, 14);
    world.addBody(plat);
    const cols = [5, 4, 3];
    let y = GROUND_Y;
    let targets = 0;
    for (let row = 0; row < cols.length; row++) {
      const n = cols[row];
      const w = n * 46;
      for (let i = 0; i < n; i++) {
        const x = px - w / 2 + 23 + i * 46;
        const b = row === 2 && i === 1 ? makeTarget(x, y - 20) : makeBlock(x, y - 20, 44, row === 0 ? 'stone' : 'wood');
        if (b.kind === 'target') targets++;
        world.addBody(b);
      }
      y -= 46;
    }
    // Two more targets perched on the sides.
    world.addBody(makeTarget(px - 150, GROUND_Y - 22));
    world.addBody(makeTarget(px + 150, GROUND_Y - 22));
    targets += 2;
    game.targetsTotal = targets;
    game.say('Drag a ball from the toolbar, pull back, and let fly!');
  };

  game.setupBridge = function setupBridge() {
    // Two cliffs with a gap; the cart waits on the left cliff.
    world.removeBody(world.bodies.find((b) => b.kind === 'ground'));
    world.addBody(makeGround(300, GROUND_Y + 40, 620, 80));
    world.addBody(makeGround(1060, GROUND_Y + 40, 460, 80));
    // A flag on the far cliff.
    const flag = makePlank(1120, GROUND_Y - 60, 10, 120);
    world.addBody(flag);
    const cart = makeCart(180, GROUND_Y - 40);
    world.addBody(cart);
    game.say('Build a bridge across the gap, then press Roll Cart.');
  };

  game.setupEgg = function setupEgg() {
    // A pedestal with the egg, and a crane holding the wrecking ball above.
    const ped = makePlank(640, GROUND_Y - 30, 120, 60);
    world.addBody(ped);
    const egg = makeEgg(640, GROUND_Y - 76);
    world.addBody(egg);
    game.spawnWreckingBall(640, 120, 260);
    game.say('Build a shelter over the egg, then press Drop the Ball.');
  };

  game.spawnWreckingBall = function spawnWreckingBall(x, y, ropeLen) {
    const ball = makeBall(x, y, 42, 'steel');
    ball.mass = 900;
    ball.invMass = 1 / 900;
    ball.inertia = 0.5 * 900 * 42 * 42;
    ball.invInertia = 1 / ball.inertia;
    ball.label = 'wreck';
    world.addBody(ball);
    const anchor = anchorBodyAt(x, 40);
    const rope = world.addRope(
      anchor,
      { x: 0, y: 0 },
      ball,
      { x: 0, y: 0 },
      ropeLen,
    );
    // The rope's fixed end is a dummy static body kept on the crane object.
    game.crane = { anchorX: anchor.x, anchorY: anchor.y, ball, rope, anchorBody: rope.a };
    return ball;
  };

  game.say = function say(text) {
    game.message = text;
    game.messageAt = world.time;
  };

  game.addScore = function addScore(n, label) {
    game.score += n;
    if (label) game.say(label);
  };

  game.burst = function burst(x, y, n, color, speed = 260) {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const s = range(rand, speed * 0.3, speed);
      game.particles.push({
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80,
        life: range(rand, 0.4, 0.9), maxLife: 0.9,
        size: range(rand, 2, 6), color,
      });
    }
  };

  game.explode = function explode(bomb) {
    const R = 260;
    const power = 260000;
    for (const b of world.bodies) {
      if (b === bomb || b.invMass === 0) continue;
      const dx = b.x - bomb.x;
      const dy = b.y - bomb.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > R) continue;
      wake(b);
      const f = (1 - d / R) * power * b.invMass;
      b.vx += (dx / d) * f * 0.016;
      b.vy += (dy / d) * f * 0.016 - 120;
      b.angVel += (rand() - 0.5) * 6;
    }
    game.burst(bomb.x, bomb.y, 40, '#ff9a3c', 420);
    game.burst(bomb.x, bomb.y, 24, '#5a5a5a', 200);
    game.shake = 14;
    game.addScore(5, 'Boom! +5');
    world.removeBody(bomb);
  };

  game.launchBall = function launchBall(x, y, vx, vy) {
    if (game.mode === 'knockdown' && game.ballsLeft <= 0) {
      game.say('Out of launch balls! Reset the challenge to try again.');
      return null;
    }
    const ball = makeBall(x, y, 22);
    // A launch ball is a heavy bowling ball: it has to plough through a
    // pyramid of blocks, not bounce off it. It also rolls freely.
    ball.mass = 42;
    ball.invMass = 1 / 42;
    ball.inertia = 0.5 * 42 * 22 * 22;
    ball.invInertia = 1 / ball.inertia;
    ball.friction = 0.3;
    ball.vx = vx;
    ball.vy = vy;
    world.addBody(ball);
    game.stats.launches++;
    if (game.mode === 'knockdown') game.ballsLeft--;
    return ball;
  };

  game.rollCart = function rollCart() {
    const cart = world.bodies.find((b) => b.kind === 'cart');
    if (!cart) return;
    cart.vx = 260;
    game.challengeState = 'running';
    game.say('Cart rolling! Hold the bridge together…');
  };

  game.dropBall = function dropBall() {
    if (!game.crane) return;
    // Release the rope: the ball free-falls onto whatever is below.
    const rope = game.crane.rope;
    const i = world.ropes.indexOf(rope);
    if (i >= 0) world.ropes.splice(i, 1);
    game.crane.released = true;
    game.challengeState = 'running';
    game.challengeTimer = 0;
    game.say('Wrecking ball away!');
  };

  game.update = function update(dt) {
    if (!game.paused) {
      world.gravity = DEFAULT_GRAVITY * game.gravityScale;
      world.wind = game.wind;
      world.step(dt);
      // Bombs blow up on a hard hit or after 4 seconds.
      for (const b of [...world.bodies]) {
        if (b.kind === 'bomb') {
          b.fuse = (b.fuse ?? 4) - dt;
          if (b.fuse <= 0) game.explode(b);
        }
      }
      // Impacts make dust and sound hooks.
      for (const hit of world.impacts) {
        if (hit.strength > 0.45) {
          game.burst(hit.x, hit.y, 3, '#cbb98f', 120);
        }
      }
      // Targets that fell off the platform score.
      if (game.mode === 'knockdown') {
        for (const b of world.bodies) {
          // Down = knocked off the slab (|x - 880| beyond its edge).
          if (b.kind === 'target' && !b.counted && Math.abs(b.x - 880) > 185) {
            b.counted = true;
            game.targetsDown++;
            game.addScore(50, `Target down! +50 (${game.targetsDown}/${game.targetsTotal})`);
            game.burst(b.x, b.y, 18, '#ffd968', 300);
            if (game.targetsDown >= game.targetsTotal) {
              game.challengeState = 'won';
              game.say(`All targets down! Challenge complete — ${game.score} points.`);
            }
          }
        }
        if (game.challengeState === 'build' && game.ballsLeft < 3) game.challengeState = 'running';
        if (game.challengeState === 'running' && game.ballsLeft === 0) {
          const moving = world.bodies.some((b) => !b.fixed && Math.hypot(b.vx, b.vy) > 60);
          if (!moving && game.targetsDown < game.targetsTotal) {
            game.challengeState = 'lost';
            game.say(`Out of balls — ${game.targetsDown}/${game.targetsTotal} targets. Reset to retry.`);
          }
        }
      }
      if (game.mode === 'bridge' && game.challengeState === 'running') {
        const cart = world.bodies.find((b) => b.kind === 'cart');
        if (cart) {
          // The cart has a little motor: it keeps driving right while the
          // challenge runs, so friction alone cannot stall it on the bridge.
          if (cart.vx < 280) cart.vx += 520 * dt;
          if (cart.x > 1000 && cart.y < GROUND_Y + 10) {
            game.challengeState = 'won';
            game.addScore(200, 'The cart made it across! Bridge complete — +200');
            game.burst(cart.x, cart.y, 30, '#ffd968', 320);
          } else if (cart.y > GROUND_Y + 60) {
            game.challengeState = 'lost';
            game.say('The cart fell into the gap. Add beams and try again.');
          }
        }
      }
      if (game.mode === 'egg' && game.challengeState === 'running') {
        game.challengeTimer += dt;
        const egg = world.bodies.find((b) => b.kind === 'egg');
        // A hard knock right on the egg cracks it.
        if (egg) {
          for (const hit of world.impacts) {
            if (hit.strength > 0.35 && Math.hypot(hit.x - egg.x, hit.y - egg.y) < 48) {
              game.challengeState = 'lost';
              game.burst(egg.x, egg.y, 26, '#fff6d8', 300);
              world.removeBody(egg);
              game.say('CRACK! The egg is smashed. Build a stronger shelter.');
              break;
            }
          }
        }
        if (game.challengeState === 'running' && (!egg || egg.y > GROUND_Y - 18)) {
          game.challengeState = 'lost';
          game.say('The egg is smashed! Build a stronger shelter.');
        } else if (game.challengeState === 'running' && game.challengeTimer > 6) {
          const ball = game.crane?.ball;
          const settled = !ball || Math.hypot(ball.vx, ball.vy) < 40;
          if (settled) {
            game.challengeState = 'won';
            game.addScore(200, 'Egg safe! Shelter held — +200');
          }
        }
      }
      // Bodies that fell out of the world are gone.
      for (const b of [...world.bodies]) {
        if (!b.fixed && b.y > 1400) world.removeBody(b);
      }
      // Particles.
      for (const p of game.particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 900 * dt;
      }
      game.particles = game.particles.filter((p) => p.life > 0);
      if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 30);
    }
  };

  game.buildGround();
  return game;
}

// A fresh game with the crane rope's fixed end wired as a real static body.
// The rope anchor needs a body object; createGame's dummy is replaced here
// by the caller when a wrecking ball is wanted (see shots.js and input.js).
export function anchorBodyAt(x, y) {
  return {
    id: 0, shape: 'circle', x, y, vx: 0, vy: 0, angle: 0, angVel: 0,
    mass: Infinity, invMass: 0, inertia: 0, invInertia: 0,
    restitution: 0, friction: 0, material: 'steel', label: 'anchor',
    kind: 'ground', fixed: true, fx: 0, fy: 0, torque: 0, r: 0, w: 0, h: 0,
  };
}
