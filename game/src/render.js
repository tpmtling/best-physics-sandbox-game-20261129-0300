// Renderer: draws the whole yard on one 2D canvas — sky, ground, bodies
// with material textures, joints, particles and the crane. No images: every
// texture is drawn from gradients and strokes, so the game loads nothing.
import { MATERIALS } from './parts.js';
import { VIEW_W, VIEW_H, GROUND_Y } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#bfe3f7');
  sky.addColorStop(1, '#f7e8c8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun.
  const sun = ctx.createRadialGradient(1120, 90, 10, 1120, 90, 90);
  sun.addColorStop(0, 'rgba(255, 236, 160, 0.95)');
  sun.addColorStop(1, 'rgba(255, 236, 160, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(1000, 0, 240, 200);
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(1120, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + time * 12) % (VIEW_W + 320)) - 160;
    const cy = 70 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 44, cy + 6, 52, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 48, cy + 8, 46, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#9dc98f';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, GROUND_Y - 120, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, GROUND_Y - 90, 1020, GROUND_Y);
  ctx.quadraticCurveTo(1180, GROUND_Y - 60, VIEW_W, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx) {
  const g = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
  g.addColorStop(0, '#8a6b45');
  g.addColorStop(0.12, '#6f5433');
  g.addColorStop(1, '#4e3a22');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = '#7fb069';
  ctx.fillRect(0, GROUND_Y, VIEW_W, 10);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let x = 24; x < VIEW_W; x += 72) {
    ctx.fillRect(x, GROUND_Y + 26, 26, 4);
    ctx.fillRect(x + 36, GROUND_Y + 48, 18, 4);
  }
}

function drawBody(ctx, body) {
  const m = MATERIALS[body.material] ?? MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.shape === 'circle') {
    const r = body.r;
    const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    grad.addColorStop(0, m.light);
    grad.addColorStop(1, m.dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.stroke();
    if (body.kind === 'ball' || body.kind === 'wheel') {
      // A stripe shows spin.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, 0);
      ctx.lineTo(r * 0.8, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.kind === 'cart') {
      // A round cart body with a little cabin and wheels.
      ctx.fillStyle = '#33415c';
      roundRect(ctx, -r * 0.9, -r * 1.15, r * 1.8, r * 0.85, 4);
      ctx.fill();
      ctx.fillStyle = '#9fd8ef';
      ctx.fillRect(-r * 0.55, -r * 1.0, r * 0.6, r * 0.5);
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(-r * 0.55, r * 0.75, r * 0.34, 0, Math.PI * 2);
      ctx.arc(r * 0.55, r * 0.75, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#888';
      ctx.beginPath();
      ctx.arc(-r * 0.55, r * 0.75, r * 0.14, 0, Math.PI * 2);
      ctx.arc(r * 0.55, r * 0.75, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.kind === 'egg') {
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.15, r * 0.62, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8c08a';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Face.
      ctx.fillStyle = '#333';
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.25, 2.4, 0, Math.PI * 2);
      ctx.arc(r * 0.22, -r * 0.25, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    if (body.kind === 'bomb') {
      ctx.fillStyle = '#2e2e2e';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff9a3c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.5, -r * 1.5, r * 0.7, -r * 1.1);
      ctx.stroke();
      ctx.fillStyle = '#ffcf3f';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BOOM', 0, 1);
    }
    if (body.label === 'wreck') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.35, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#222';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1T', 0, 1);
    }
  } else {
    const w = body.w;
    const h = body.h;
    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, m.light);
    grad.addColorStop(1, m.dark);
    ctx.fillStyle = grad;
    roundRect(ctx, -w / 2, -h / 2, w, h, 4);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.stroke();
    if (body.material === 'wood') {
      ctx.strokeStyle = 'rgba(90, 55, 15, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 6, 0);
      ctx.lineTo(w / 2 - 6, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(90, 55, 15, 0.6)';
      ctx.beginPath();
      ctx.arc(-w / 2 + 8, -h / 2 + 7, 2, 0, Math.PI * 2);
      ctx.arc(w / 2 - 8, h / 2 - 7, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.material === 'steel') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (const sx of [-w / 2 + 9, w / 2 - 9]) {
        for (const sy of [-h / 2 + 9, h / 2 - 9]) {
          ctx.beginPath();
          ctx.arc(sx, sy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (body.kind === 'target') {
      ctx.fillStyle = '#7a5b00';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    }
  }
  ctx.restore();
}

function drawJoints(ctx, game) {
  const world = game.world;
  ctx.save();
  ctx.lineCap = 'round';
  for (const sp of world.springs) {
    const pa = { x: sp.a.x, y: sp.a.y };
    const pb = { x: sp.b.x, y: sp.b.y };
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const segs = 8;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = pa.x + (pb.x - pa.x) * t;
      const y = pa.y + (pb.y - pa.y) * t + (i % 2 === 0 ? 0 : 7) * (i > 0 && i < segs ? 1 : 0);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (const rope of world.ropes) {
    const pa = { x: rope.a.x, y: rope.a.y };
    const pb = { x: rope.b.x, y: rope.b.y };
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  // Crane gantry.
  if (game.crane) {
    const c = game.crane;
    ctx.strokeStyle = '#3d4a5c';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(c.anchorX - 70, 0);
    ctx.lineTo(c.anchorX, 0);
    ctx.lineTo(c.anchorX, c.anchorY);
    ctx.moveTo(c.anchorX, 0);
    ctx.lineTo(c.anchorX + 70, 0);
    ctx.stroke();
    ctx.fillStyle = '#f4b400';
    ctx.fillRect(c.anchorX - 78, 0, 156, 12);
    ctx.fillStyle = '#3d4a5c';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CRANE', c.anchorX, 26);
  }
  ctx.restore();
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, game) {
  if (!game.message) return;
  const age = game.world.time - game.messageAt;
  if (age > 7) return;
  const alpha = age > 6 ? Math.max(0, 7 - age) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(20, 30, 45, 0.82)';
  ctx.font = '600 17px sans-serif';
  const w = ctx.measureText(game.message).width + 36;
  roundRect(ctx, (VIEW_W - w) / 2, 66, w, 38, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.message, VIEW_W / 2, 86);
  ctx.restore();
}

function drawStatus(ctx, game) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = 'rgba(20, 30, 45, 0.85)';
  const ch = game.mode.toUpperCase();
  ctx.fillText(`TOPPLE YARD · ${ch}`, 18, 26);
  ctx.font = '600 16px sans-serif';
  ctx.fillStyle = '#3d4a5c';
  ctx.fillText(`Score ${game.score}`, 18, 50);
  if (game.mode === 'knockdown') {
    ctx.fillText(`Targets ${game.targetsDown}/${game.targetsTotal} · Balls ${game.ballsLeft}`, 18, 72);
  }
  if (game.mode !== 'free' && game.partsLeft !== Infinity) {
    ctx.fillText(`Parts left: ${game.partsLeft}`, 18, game.mode === 'knockdown' ? 94 : 72);
  }
  if (game.challengeState === 'won') {
    ctx.fillStyle = '#1e7d32';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ CHALLENGE COMPLETE ★', VIEW_W / 2, 140);
  } else if (game.challengeState === 'lost') {
    ctx.fillStyle = '#b3261e';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Not this time — press Reset', VIEW_W / 2, 140);
  }
  ctx.restore();
}

export function render(ctx, game) {
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  drawSky(ctx, game.world.time);
  drawGround(ctx);
  drawJoints(ctx, game);
  for (const body of game.world.bodies) {
    if (body.kind === 'ground' && body.label === 'ground') continue;
    drawBody(ctx, body);
  }
  drawParticles(ctx, game);
  drawBanner(ctx, game);
  drawStatus(ctx, game);
  ctx.restore();
}
