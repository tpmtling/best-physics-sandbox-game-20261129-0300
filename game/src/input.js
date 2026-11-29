// Input: mouse, touch and keyboard play, plus the toolbar and bottom bar.
// Placing, dragging, linking and launching all live here; the physics and
// the game rules live in physics.js and world.js.
import { makeBeam, makeBlock, makeBall, makeWheel, makeBomb, TOOLS } from './parts.js';
import { bodyPoint, bodyLocal, wake } from './physics.js';
import { anchorBodyAt } from './world.js';
import { playPop, playPlace, playBoom, setMuted, isMuted } from './audio.js';

function canvasPos(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height,
  };
}

function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.fixed) continue;
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
    } else {
      const l = bodyLocal(b, x, y);
      if (Math.abs(l.x) <= b.w / 2 + 4 && Math.abs(l.y) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

function bodiesOverlap(a, b, pad = 8) {
  const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
  const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
  return Math.hypot(a.x - b.x, a.y - b.y) < ra + rb + pad;
}

export function attachInput(canvas, game) {
  const world = game.world;
  const state = {
    tool: 'beam',
    glue: false,
    downPos: null,
    downBody: null,
    downMoved: false,
    linkFrom: null,
    dragAnchor: null,
    dragSpring: null,
    slingBall: null,
    slingAnchor: null,
  };

  function selectTool(id) {
    state.tool = id;
    state.linkFrom = null;
    document.querySelectorAll('[data-tool]').forEach((el) => {
      el.classList.toggle('active', el.dataset.tool === id);
    });
    const tool = TOOLS.find((t) => t.id === id);
    const hint = document.getElementById('hint');
    if (hint && tool) hint.textContent = `${tool.name} — ${tool.hint}`;
  }

  function canSpendPart() {
    if (game.partsLeft === Infinity) return true;
    if (game.partsLeft <= 0) {
      game.say('No parts left in this challenge — press Reset to try again.');
      return false;
    }
    return true;
  }

  function spendPart() {
    if (game.partsLeft !== Infinity) game.partsLeft--;
    game.stats.placed++;
  }

  function maybeWeld(newBody) {
    if (!state.glue) return;
    for (const b of world.bodies) {
      if (b === newBody || b.fixed) continue;
      if (bodiesOverlap(newBody, b, 4)) world.weld(newBody, b);
    }
  }

  function placeAt(toolId, x, y) {
    if (!canSpendPart()) return;
    let body = null;
    if (toolId === 'block') body = makeBlock(x, y);
    else if (toolId === 'ball') body = makeBall(x, y);
    else if (toolId === 'wheel') body = makeWheel(x, y);
    else if (toolId === 'bomb') body = makeBomb(x, y);
    if (!body) return;
    world.addBody(body);
    maybeWeld(body);
    spendPart();
    playPlace();
    game.burst(x, y, 6, '#ffffff', 120);
  }

  function startDrag(body, x, y) {
    wake(body);
    const local = bodyLocal(body, x, y);
    state.dragBody = body;
    state.dragAnchor = anchorBodyAt(x, y);
    state.dragSpring = world.addSpring(state.dragAnchor, { x: 0, y: 0 }, body, local, 0, 9000, 320);
    state.dragSpring.isDrag = true;
  }

  function endDrag() {
    if (state.dragSpring) {
      const i = world.springs.indexOf(state.dragSpring);
      if (i >= 0) world.springs.splice(i, 1);
      state.dragSpring = null;
    }
    // Slingshot release: a ball pulled from its anchor flies.
    if (state.slingBall && state.slingAnchor) {
      const dx = state.slingAnchor.x - state.slingBall.x;
      const dy = state.slingAnchor.y - state.slingBall.y;
      const pull = Math.hypot(dx, dy);
      if (pull > 30) {
        const v = Math.min(pull * 7, 1400);
        state.slingBall.vx = (dx / pull) * v;
        state.slingBall.vy = (dy / pull) * v;
        game.stats.launches++;
        if (game.mode === 'knockdown') game.ballsLeft--;
        playPop();
      } else {
        world.removeBody(state.slingBall);
        if (game.mode === 'knockdown') game.ballsLeft++;
      }
      state.slingBall = null;
      state.slingAnchor = null;
    }
    state.dragBody = null;
    state.dragAnchor = null;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    const p = canvasPos(canvas, ev.clientX, ev.clientY);
    state.downPos = p;
    state.downMoved = false;
    const hit = bodyAt(world, p.x, p.y);
    if (state.tool === 'erase') {
      if (hit && hit.kind !== 'ground') {
        world.removeBody(hit);
        game.burst(p.x, p.y, 8, '#999999', 140);
        playPop();
      }
      return;
    }
    if (state.tool === 'spring' || state.tool === 'rope') {
      if (!hit) return;
      if (!state.linkFrom) {
        state.linkFrom = hit;
        game.say(`Linked from ${hit.label || 'part'} — now click a second body.`);
      } else if (hit !== state.linkFrom) {
        if (state.tool === 'spring') {
          const d = Math.hypot(hit.x - state.linkFrom.x, hit.y - state.linkFrom.y);
          world.addSpring(state.linkFrom, { x: 0, y: 0 }, hit, { x: 0, y: 0 }, d, 2200, 120);
          game.say('Spring linked!');
        } else {
          const d = Math.hypot(hit.x - state.linkFrom.x, hit.y - state.linkFrom.y);
          world.addRope(state.linkFrom, { x: 0, y: 0 }, hit, { x: 0, y: 0 }, d);
          game.say('Rope tied!');
        }
        state.linkFrom = null;
        playPop();
      }
      return;
    }
    if (state.tool === 'wreck') {
      const ball = game.spawnWreckingBall(p.x, Math.max(60, p.y - 200), 200);
      void ball;
      game.say('Wrecking ball hung from the crane — drag it and let go!');
      return;
    }
    if (hit) {
      startDrag(hit, p.x, p.y);
      state.downBody = hit;
      return;
    }
    // Empty space: placement tools act on release (beam needs a drag).
    state.downBody = null;
  });

  canvas.addEventListener('pointermove', (ev) => {
    const p = canvasPos(canvas, ev.clientX, ev.clientY);
    if (state.downPos) {
      if (Math.hypot(p.x - state.downPos.x, p.y - state.downPos.y) > 6) state.downMoved = true;
    }
    if (state.dragAnchor) {
      state.dragAnchor.x = p.x;
      state.dragAnchor.y = p.y;
    }
  });

  canvas.addEventListener('pointerup', (ev) => {
    const p = canvasPos(canvas, ev.clientX, ev.clientY);
    if (state.dragBody || state.slingBall) {
      endDrag();
      state.downPos = null;
      return;
    }
    if (!state.downPos) return;
    const tool = state.tool;
    if (tool === 'beam' && state.downMoved) {
      const dx = p.x - state.downPos.x;
      const dy = p.y - state.downPos.y;
      const len = Math.hypot(dx, dy);
      if (len >= 30 && canSpendPart()) {
        const beam = makeBeam(
          (p.x + state.downPos.x) / 2,
          (p.y + state.downPos.y) / 2,
          Math.min(len, 420),
          Math.atan2(dy, dx),
        );
        world.addBody(beam);
        maybeWeld(beam);
        spendPart();
        playPlace();
      }
    } else if (!state.downMoved && ['block', 'ball', 'wheel', 'bomb'].includes(tool)) {
      placeAt(tool, p.x, p.y);
    }
    state.downPos = null;
    state.downBody = null;
  });

  canvas.addEventListener('pointerleave', () => {
    if (state.dragBody || state.slingBall) endDrag();
    state.downPos = null;
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT')) return;
    const tool = TOOLS.find((t) => t.key === ev.key);
    if (tool) {
      selectTool(tool.id);
      return;
    }
    if (ev.key === ' ') {
      ev.preventDefault();
      game.paused = !game.paused;
      document.getElementById('pauseBtn')?.classList.toggle('active', game.paused);
    }
    if (ev.key === 'c' || ev.key === 'C') clearDynamic();
    if (ev.key === 'r' || ev.key === 'R') resetMode();
    if (ev.key === 'm' || ev.key === 'M') toggleMute();
    if (ev.key === 'g' || ev.key === 'G') cycleGravity();
  });

  function clearDynamic() {
    world.clearDynamic();
    game.say('Yard cleared — build something new.');
  }

  function resetMode() {
    game.setMode(game.mode);
  }

  function cycleGravity() {
    game.gravityScale = game.gravityScale >= 1 ? 0.4 : game.gravityScale >= 0.4 ? 0 : 1;
    const label = game.gravityScale === 0 ? 'Zero-G!' : game.gravityScale < 1 ? 'Moon gravity' : 'Earth gravity';
    game.say(label);
    document.getElementById('gravityBtn').textContent = `Gravity: ${label}`;
  }

  function toggleMute() {
    setMuted(!isMuted());
    document.getElementById('muteBtn').textContent = isMuted() ? 'Sound: Off' : 'Sound: On';
  }

  function armSling() {
    if (game.mode === 'knockdown' && game.ballsLeft <= 0) {
      game.say('Out of launch balls! Reset the challenge to try again.');
      return;
    }
    if (state.slingBall) return;
    const anchor = { x: 130, y: 430 };
    const ball = makeBall(anchor.x, anchor.y, 22);
    world.addBody(ball);
    state.slingBall = ball;
    state.slingAnchor = anchor;
    startDrag(ball, anchor.x, anchor.y);
    game.say('Pull the ball back and release to launch!');
  }

  // Toolbar buttons.
  document.querySelectorAll('[data-tool]').forEach((el) => {
    el.addEventListener('click', () => selectTool(el.dataset.tool));
  });
  document.querySelectorAll('[data-mode]').forEach((el) => {
    el.addEventListener('click', () => {
      game.setMode(el.dataset.mode);
      document.querySelectorAll('[data-mode]').forEach((b) => {
        b.classList.toggle('active', b === el);
      });
    });
  });
  document.getElementById('pauseBtn')?.addEventListener('click', () => {
    game.paused = !game.paused;
    document.getElementById('pauseBtn').classList.toggle('active', game.paused);
  });
  document.getElementById('resetBtn')?.addEventListener('click', resetMode);
  document.getElementById('clearBtn')?.addEventListener('click', clearDynamic);
  document.getElementById('gravityBtn')?.addEventListener('click', cycleGravity);
  document.getElementById('muteBtn')?.addEventListener('click', toggleMute);
  document.getElementById('glueBtn')?.addEventListener('click', (ev) => {
    state.glue = !state.glue;
    ev.currentTarget.classList.toggle('active', state.glue);
    ev.currentTarget.textContent = state.glue ? 'Glue: On' : 'Glue: Off';
    game.say(state.glue ? 'Glue on — new parts weld to what they touch.' : 'Glue off.');
  });
  document.getElementById('launchBtn')?.addEventListener('click', armSling);
  document.getElementById('rollBtn')?.addEventListener('click', () => game.rollCart());
  document.getElementById('dropBtn')?.addEventListener('click', () => game.dropBall());
  document.getElementById('bombBtn')?.addEventListener('click', () => {
    // Detonate the oldest bomb on the field.
    const bomb = world.bodies.find((b) => b.kind === 'bomb');
    if (bomb) {
      playBoom();
      game.explode(bomb);
    } else {
      game.say('No boom barrel on the field — place one with tool 8.');
    }
  });

  // Wind slider.
  const wind = document.getElementById('windRange');
  if (wind) {
    wind.addEventListener('input', () => {
      game.wind = Number(wind.value);
      document.getElementById('windLabel').textContent = `Wind ${game.wind > 0 ? '+' : ''}${game.wind}`;
    });
  }

  selectTool('beam');
  return state;
}
