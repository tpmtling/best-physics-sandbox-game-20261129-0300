// Topple Yard physics: a small 2D rigid-body engine written for this game.
// Circles and oriented boxes, gravity, friction, restitution, pin (weld)
// constraints, springs and ropes, solved with sequential impulses.
// No dependencies, no DOM use, so it can be unit-tested in plain Node.

export const DEFAULT_GRAVITY = 1500; // px / s^2
const MAX_BODIES = 160;

let nextBodyId = 1;

function rot(x, y, c, s) {
  return { x: x * c - y * s, y: x * s + y * c };
}

export function createBody(opts) {
  const body = {
    id: nextBodyId++,
    shape: opts.shape, // 'circle' | 'box'
    x: opts.x,
    y: opts.y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    angVel: opts.angVel ?? 0,
    mass: opts.mass ?? 10,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.6,
    material: opts.material ?? 'wood',
    label: opts.label ?? '',
    kind: opts.kind ?? 'part', // 'part' | 'ground' | 'target' | 'egg' | 'cart' | 'ball'
    fixed: !!opts.fixed,
    asleep: false,
    sleepTimer: 0,
    // per-shape geometry
    r: opts.r ?? 0,
    w: opts.w ?? 0,
    h: opts.h ?? 0,
    // runtime scratch
    fx: 0,
    fy: 0,
    torque: 0,
  };
  if (body.fixed) body.mass = Infinity;
  body.invMass = body.fixed ? 0 : 1 / body.mass;
  if (body.shape === 'circle') {
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.inertia = (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  body.invInertia = body.fixed || body.inertia === 0 ? 0 : 1 / body.inertia;
  return body;
}

export function bodyPoint(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const p = rot(lx, ly, c, s);
  return { x: body.x + p.x, y: body.y + p.y };
}

export function bodyLocal(body, wx, wy) {
  const dx = wx - body.x;
  const dy = wy - body.y;
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  return rot(dx, dy, c, s);
}

function boxCorners(body) {
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    bodyPoint(body, -hw, -hh),
    bodyPoint(body, hw, -hh),
    bodyPoint(body, hw, hh),
    bodyPoint(body, -hw, hh),
  ];
}

function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

function projectBox(body, axis) {
  const corners = boxCorners(body);
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function wake(body) {
  if (!body) return;
  body.asleep = false;
  body.sleepTimer = 0;
}

export { wake };

function applyImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += body.invInertia * (rx * jy - ry * jx);
}

function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return {
    x: body.vx - body.angVel * ry,
    y: body.vy + body.angVel * rx,
  };
}

// ---- narrow-phase collision: returns null or {nx, ny, px, py, pen} ----
function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const rSum = a.r + b.r;
  if (distSq >= rSum * rSum || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  return {
    nx, ny,
    px: a.x + nx * (a.r - (rSum - dist) / 2),
    py: a.y + ny * (a.r - (rSum - dist) / 2),
    pen: rSum - dist,
  };
}

function collideCircleBox(circle, box) {
  const local = bodyLocal(box, circle.x, circle.y);
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, local.x));
  const cy = Math.max(-hh, Math.min(hh, local.y));
  const inside = cx === local.x && cy === local.y;
  let nxL;
  let nyL;
  let pen;
  let pxL;
  let pyL;
  if (inside) {
    // Circle centre inside the box: push out along the smallest exit.
    const dxR = hw - local.x;
    const dxL = local.x + hw;
    const dyB = hh - local.y;
    const dyT = local.y + hh;
    const m = Math.min(dxR, dxL, dyB, dyT);
    if (m === dxR) { nxL = 1; nyL = 0; pen = dxR + circle.r; pxL = hw; pyL = local.y; }
    else if (m === dxL) { nxL = -1; nyL = 0; pen = dxL + circle.r; pxL = -hw; pyL = local.y; }
    else if (m === dyB) { nxL = 0; nyL = 1; pen = dyB + circle.r; pxL = local.x; pyL = hh; }
    else { nxL = 0; nyL = -1; pen = dyT + circle.r; pxL = local.x; pyL = -hh; }
  } else {
    const dx = local.x - cx;
    const dy = local.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= circle.r || d === 0) return null;
    nxL = dx / d;
    nyL = dy / d;
    pen = circle.r - d;
    pxL = cx;
    pyL = cy;
  }
  const c = Math.cos(box.angle);
  const s = Math.sin(box.angle);
  const n = rot(nxL, nyL, c, s);
  const p = bodyPoint(box, pxL, pyL);
  return { nx: n.x, ny: n.y, px: p.x, py: p.y, pen };
}

function collideBoxBox(a, b) {
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectBox(a, axis);
    const pb = projectBox(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Normal points from a to b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  const dcx = b.x - a.x;
  const dcy = b.y - a.y;
  if (nx * dcx + ny * dcy < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: the overlap interval of the two boxes along the tangent
  // axis, at the interface plane along the normal. One point per end of the
  // interval gives a beam resting on two blocks a support point over each
  // block; a single midpoint contact lets it pivot and topple the stack.
  const tx = -ny;
  const ty = nx;
  const proj = (body, axis) => {
    let min = Infinity;
    let max = -Infinity;
    for (const p of boxCorners(body)) {
      const d = p.x * axis.x + p.y * axis.y;
      if (d < min) min = d;
      if (d > max) max = d;
    }
    return { min, max };
  };
  const ta = proj(a, { x: tx, y: ty });
  const tb = proj(b, { x: tx, y: ty });
  const lo = Math.max(ta.min, tb.min);
  const hi = Math.min(ta.max, tb.max);
  // Interface plane: halfway between a's support in +n and b's in -n.
  const supA = proj(a, { x: nx, y: ny }).max;
  const supB = proj(b, { x: nx, y: ny }).min;
  const nc = (supA + supB) / 2;
  const span = hi - lo;
  const cuts = span > 4 ? [lo + 2, hi - 2] : [(lo + hi) / 2];
  return cuts.map((tc) => ({
    nx, ny,
    px: tx * tc + nx * nc,
    py: ty * tc + ny * nc,
    pen: bestOverlap,
  }));
}

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const c = collideCircleCircle(a, b);
    return c ? [c] : null;
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    const c = collideCircleBox(a, b);
    if (!c) return null;
    return [{ nx: -c.nx, ny: -c.ny, px: c.px, py: c.py, pen: c.pen }];
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    const c = collideCircleBox(b, a);
    return c ? [c] : null;
  }
  return collideBoxBox(a, b);
}

// ---- constraints ----
// A pin holds two local anchor points together (two pins = a rigid weld).
// The position-error bias is applied on the first velocity iteration only:
// re-adding it every iteration feeds the same error back in and the joint
// explodes.
function solvePin(pin, dt, applyBias) {
  const { a, b, la, lb } = pin;
  const pa = bodyPoint(a, la.x, la.y);
  const pb = bodyPoint(b, lb.x, lb.y);
  const ex = pb.x - pa.x;
  const ey = pb.y - pa.y;
  if (Math.abs(ex) < 0.01 && Math.abs(ey) < 0.01) return;
  // A constraint only wakes a sleeping body when it actually has work to do.
  if ((a.asleep && !b.asleep) || (b.asleep && !a.asleep)) {
    const va0 = pointVelocity(a, pa.x, pa.y);
    const vb0 = pointVelocity(b, pb.x, pb.y);
    if (Math.hypot(ex, ey) > 1 || Math.hypot(vb0.x - va0.x, vb0.y - va0.y) > 20) {
      wake(a);
      wake(b);
    } else {
      return;
    }
  }
  const beta = 0.2;
  const biasX = applyBias ? (beta / dt) * ex : 0;
  const biasY = applyBias ? (beta / dt) * ey : 0;
  const va = pointVelocity(a, pa.x, pa.y);
  const vb = pointVelocity(b, pb.x, pb.y);
  const rvx = vb.x - va.x + biasX;
  const rvy = vb.y - va.y + biasY;
  const ra = { x: pa.x - a.x, y: pa.y - a.y };
  const rb = { x: pb.x - b.x, y: pb.y - b.y };
  // Effective mass matrix K (2x2), inverted directly.
  const k11 = a.invMass + b.invMass + a.invInertia * ra.y * ra.y + b.invInertia * rb.y * rb.y;
  const k22 = a.invMass + b.invMass + a.invInertia * ra.x * ra.x + b.invInertia * rb.x * rb.x;
  const k12 = -(a.invInertia * ra.x * ra.y + b.invInertia * rb.x * rb.y);
  const det = k11 * k22 - k12 * k12;
  if (Math.abs(det) < 1e-9) return;
  const jx = (-rvx * k22 + rvy * k12) / det;
  const jy = (rvx * k12 - rvy * k11) / det;
  applyImpulse(a, -jx, -jy, pa.x, pa.y);
  applyImpulse(b, jx, jy, pb.x, pb.y);
}

function solveRope(rope, dt, applyBias) {
  const { a, b, la, lb, maxLen } = rope;
  const pa = bodyPoint(a, la.x, la.y);
  const pb = bodyPoint(b, lb.x, lb.y);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxLen || dist === 0) return;
  if ((a.asleep && !b.asleep) || (b.asleep && !a.asleep)) {
    wake(a);
    wake(b);
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const va = pointVelocity(a, pa.x, pa.y);
  const vb = pointVelocity(b, pb.x, pb.y);
  const rvn = (vb.x - va.x) * nx + (vb.y - va.y) * ny + (applyBias ? (0.2 / dt) * (dist - maxLen) : 0);
  const ra = { x: pa.x - a.x, y: pa.y - a.y };
  const rb = { x: pb.x - b.x, y: pb.y - b.y };
  const kn = a.invMass + b.invMass
    + a.invInertia * (ra.x * ny - ra.y * nx) ** 2
    + b.invInertia * (rb.x * ny - rb.y * nx) ** 2;
  if (kn === 0) return;
  const j = -rvn / kn;
  if (j > 0) return; // rope only pulls, never pushes
  applyImpulse(a, -j * nx, -j * ny, pa.x, pa.y);
  applyImpulse(b, j * nx, j * ny, pb.x, pb.y);
}

export function createWorld(opts = {}) {
  const world = {
    gravity: opts.gravity ?? DEFAULT_GRAVITY,
    wind: 0,
    bodies: [],
    pins: [],
    springs: [],
    ropes: [],
    contactCache: new Map(), // pair key -> [{px, py, nx, ny, accN, accT}]
    time: 0,
    impacts: [], // {x, y, strength} filled each step for sound/particles
    addBody(body) {
      if (this.bodies.length >= MAX_BODIES) return null;
      this.bodies.push(body);
      return body;
    },
    removeBody(body) {
      const i = this.bodies.indexOf(body);
      if (i >= 0) this.bodies.splice(i, 1);
      this.pins = this.pins.filter((p) => p.a !== body && p.b !== body);
      this.springs = this.springs.filter((s) => s.a !== body && s.b !== body);
      this.ropes = this.ropes.filter((r) => r.a !== body && r.b !== body);
      this.contactCache = new Map();
    },
    addPin(a, la, b, lb) {
      const pin = { a, b, la, lb };
      this.pins.push(pin);
      return pin;
    },
    weld(a, b) {
      // Two pins at two different shared world points make the pair rigid.
      // Each pin holds one world point, expressed in each body's own frame.
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const la1 = bodyLocal(a, mx, my);
      const lb1 = bodyLocal(b, mx, my);
      this.addPin(a, la1, b, lb1);
      const la2 = bodyLocal(a, mx + 14, my);
      const lb2 = bodyLocal(b, mx + 14, my);
      this.addPin(a, la2, b, lb2);
    },
    addSpring(a, la, b, lb, rest, stiffness, damping) {
      const spring = { a, b, la, lb, rest, stiffness, damping };
      this.springs.push(spring);
      return spring;
    },
    addRope(a, la, b, lb, maxLen) {
      const rope = { a, b, la, lb, maxLen };
      this.ropes.push(rope);
      return rope;
    },
    clearDynamic() {
      for (const b of [...this.bodies]) {
        if (!b.fixed) this.removeBody(b);
      }
    },
    step(dt) {
      this.impacts.length = 0;
      const sub = 2;
      const h = dt / sub;
      for (let s = 0; s < sub; s++) this.substep(h);
      this.time += dt;
    },
    substep(h) {
      // Spring forces.
      for (const sp of this.springs) {
        const pa = bodyPoint(sp.a, sp.la.x, sp.la.y);
        const pb = bodyPoint(sp.b, sp.lb.x, sp.lb.y);
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const nx = dx / dist;
        const ny = dy / dist;
        const va = pointVelocity(sp.a, pa.x, pa.y);
        const vb = pointVelocity(sp.b, pb.x, pb.y);
        const rel = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
        const f = sp.stiffness * (dist - sp.rest) + sp.damping * rel;
        if (Math.abs(f) > 50) {
          wake(sp.a);
          wake(sp.b);
        }
        sp.a.fx += f * nx;
        sp.a.fy += f * ny;
        sp.b.fx -= f * nx;
        sp.b.fy -= f * ny;
      }
      // Integrate forces. Sleeping bodies feel nothing until woken.
      for (const b of this.bodies) {
        if (b.invMass === 0 || b.asleep) continue;
        const ax = b.fx * b.invMass + this.wind;
        const ay = b.fy * b.invMass + this.gravity;
        b.vx += ax * h;
        b.vy += ay * h;
        b.angVel += b.torque * b.invInertia * h;
        b.fx = 0;
        b.fy = 0;
        b.torque = 0;
        // Mild damping keeps stacks from jittering forever.
        b.vx *= 1 - 0.02 * h;
        b.vy *= 1 - 0.02 * h;
        b.angVel *= 1 - 0.05 * h;
      }
      // Contacts.
      const contacts = [];
      const list = this.bodies;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          if (a.invMass === 0 && b.invMass === 0) continue;
          if (a.asleep && b.asleep) continue;
          // A touch from a live body wakes a sleeping one; two sleepers
          // never need a contact at all.
          if (a.asleep || b.asleep) {
            wake(a);
            wake(b);
          }
          // Cheap broad-phase: bounding circles.
          const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
          const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
          const found = collide(a, b);
          if (found) {
            for (const c of found) contacts.push({ a, b, ...c });
          }
        }
      }
      // Warm start: a contact that existed last substep reuses its
      // accumulated impulse, so a resting stack starts each substep already
      // supported instead of re-solving the load from scratch. Without it,
      // the first iteration always loads one contact point of a pair more
      // than the other, the torque imbalance injects a steady spin, and a
      // tall stack walks itself over within a second.
      const cache = this.contactCache;
      const bounceEvents = new Map(); // pair key -> {a, b, rvn0, e, points}
      for (const c of contacts) {
        const key = `${c.a.id}:${c.b.id}`;
        const old = cache.get(key);
        c.accN = 0;
        c.accT = 0;
        if (old) {
          let best = null;
          let bestD = 20;
          for (const o of old) {
            const d = Math.hypot(o.px - c.px, o.py - c.py);
            if (d < bestD && o.nx * c.nx + o.ny * c.ny > 0.5) {
              best = o;
              bestD = d;
            }
          }
          if (best) {
            c.accN = best.accN;
            c.accT = best.accT;
          }
        }
        // Impact velocity, measured before the warm start changes the
        // velocities. A hard hit is recorded for sound and for the
        // post-step bounce (restitution is applied after the solver, never
        // inside the accumulated impulse, so a bounce can never be
        // warm-started back into the stack).
        const va0 = pointVelocity(c.a, c.px, c.py);
        const vb0 = pointVelocity(c.b, c.px, c.py);
        const rvn0 = (vb0.x - va0.x) * c.nx + (vb0.y - va0.y) * c.ny;
        if (rvn0 < -220) {
          this.impacts.push({ x: c.px, y: c.py, strength: Math.min(1, -rvn0 / 900) });
        }
        if (rvn0 < -80) {
          const key = `${c.a.id}:${c.b.id}`;
          if (!bounceEvents.has(key)) {
            bounceEvents.set(key, {
              a: c.a, b: c.b, rvn0,
              e: Math.max(c.a.restitution, c.b.restitution),
              points: [],
            });
          }
          bounceEvents.get(key).points.push({ px: c.px, py: c.py, nx: c.nx, ny: c.ny });
        }
        if (c.accN !== 0 || c.accT !== 0) {
          const tx = -c.ny;
          const ty = c.nx;
          applyImpulse(c.a, -(c.accN * c.nx + c.accT * tx), -(c.accN * c.ny + c.accT * ty), c.px, c.py);
          applyImpulse(c.b, c.accN * c.nx + c.accT * tx, c.accN * c.ny + c.accT * ty, c.px, c.py);
        }
      }
      // Sequential impulses with accumulated, clamped impulses.
      const iterations = 8;
      for (let it = 0; it < iterations; it++) {
        for (const c of contacts) {
          const { a, b, nx, ny, px, py } = c;
          const va = pointVelocity(a, px, py);
          const vb = pointVelocity(b, px, py);
          const rvx = vb.x - va.x;
          const rvy = vb.y - va.y;
          const rvn = rvx * nx + rvy * ny;
          const ra = { x: px - a.x, y: py - a.y };
          const rb = { x: px - b.x, y: py - b.y };
          const kn = a.invMass + b.invMass
            + a.invInertia * (ra.x * ny - ra.y * nx) ** 2
            + b.invInertia * (rb.x * ny - rb.y * nx) ** 2;
          if (kn === 0) continue;
          // Normal: drive the relative normal velocity to zero,
          // accumulating the impulse and never pulling.
          const lambdaN = -rvn / kn;
          const newAccN = Math.max(0, c.accN + lambdaN);
          const dN = newAccN - c.accN;
          c.accN = newAccN;
          if (dN !== 0) {
            applyImpulse(a, -dN * nx, -dN * ny, px, py);
            applyImpulse(b, dN * nx, dN * ny, px, py);
          }
          // Friction: drive the tangential velocity to zero, clamped by
          // the accumulated normal impulse.
          const tx = -ny;
          const ty = nx;
          const va2 = pointVelocity(a, px, py);
          const vb2 = pointVelocity(b, px, py);
          const rvt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
          const mu = Math.sqrt(a.friction * b.friction);
          const lambdaT = -rvt / kn;
          const newAccT = Math.max(-mu * c.accN, Math.min(mu * c.accN, c.accT + lambdaT));
          const dT = newAccT - c.accT;
          c.accT = newAccT;
          if (dT !== 0) {
            applyImpulse(a, -dT * tx, -dT * ty, px, py);
            applyImpulse(b, dT * tx, dT * ty, px, py);
          }
        }
        for (const pin of this.pins) solvePin(pin, h, it === 0);
        for (const rope of this.ropes) solveRope(rope, h, it === 0);
      }
      // Remember this substep's contacts for the next warm start.
      const nextCache = new Map();
      for (const c of contacts) {
        const key = `${c.a.id}:${c.b.id}`;
        if (!nextCache.has(key)) nextCache.set(key, []);
        nextCache.get(key).push({ px: c.px, py: c.py, nx: c.nx, ny: c.ny, accN: c.accN, accT: c.accT });
      }
      this.contactCache = nextCache;
      // Positional correction (Baumgarte, split by inverse mass). Contacts
      // of one pair share the correction, or two points per pair correct
      // twice as far and the stack jitters apart.
      const pairCounts = new Map();
      for (const c of contacts) {
        const key = `${c.a.id}:${c.b.id}`;
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
      }
      for (const c of contacts) {
        const { a, b, nx, ny, pen } = c;
        const total = a.invMass + b.invMass;
        if (total === 0 || pen <= 0.01) continue;
        const share = pairCounts.get(`${a.id}:${b.id}`) ?? 1;
        const corr = ((pen - 0.01) * 0.4) / share;
        a.x -= nx * corr * (a.invMass / total);
        a.y -= ny * corr * (a.invMass / total);
        b.x += nx * corr * (b.invMass / total);
        b.y += ny * corr * (b.invMass / total);
      }
      // Integrate positions.
      for (const b of this.bodies) {
        if (b.invMass === 0 || b.asleep) continue;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.angle += b.angVel * h;
      }
      // Restitution, after the solver: a hard hit bounces the pair apart
      // by e times the impact speed, split across the pair's contact
      // points. It is a one-time velocity change, never accumulated and
      // never warm-started, so it cannot feed back into the stack.
      for (const ev of bounceEvents.values()) {
        const n = ev.points.length;
        for (const p of ev.points) {
          const ra = { x: p.px - ev.a.x, y: p.py - ev.a.y };
          const rb = { x: p.px - ev.b.x, y: p.py - ev.b.y };
          const kn = ev.a.invMass + ev.b.invMass
            + ev.a.invInertia * (ra.x * p.ny - ra.y * p.nx) ** 2
            + ev.b.invInertia * (rb.x * p.ny - rb.y * p.nx) ** 2;
          if (kn === 0) continue;
          const j = (-ev.e * ev.rvn0) / kn / n;
          applyImpulse(ev.a, -j * p.nx, -j * p.ny, p.px, p.py);
          applyImpulse(ev.b, j * p.nx, j * p.ny, p.px, p.py);
          wake(ev.a);
          wake(ev.b);
        }
      }
      // Sleep: a body that has sat nearly still for half a second stops
      // being simulated, which is what keeps tall stacks from creeping
      // apart under solver noise. Any touch wakes it again.
      for (const b of this.bodies) {
        if (b.invMass === 0 || b.asleep) continue;
        if (Math.hypot(b.vx, b.vy) < 12 && Math.abs(b.angVel) < 0.08) {
          b.sleepTimer += h;
          if (b.sleepTimer > 0.5) {
            b.asleep = true;
            b.vx = 0;
            b.vy = 0;
            b.angVel = 0;
          }
        } else {
          b.sleepTimer = 0;
        }
      }
    },
  };
  return world;
}
