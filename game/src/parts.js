// Parts: the things a player can place, and the materials they are made of.
// Every part is built by one factory function so the world, the challenges
// and the staged screenshots all build the same pieces.
import { createBody } from './physics.js';

export const MATERIALS = {
  wood: { fill: '#b07a3e', dark: '#8a5a28', light: '#d9a55f', friction: 0.55, restitution: 0.1 },
  steel: { fill: '#7d8aa0', dark: '#55627a', light: '#aab6c8', friction: 0.35, restitution: 0.25 },
  stone: { fill: '#9a938a', dark: '#6f6a63', light: '#c2bcb2', friction: 0.8, restitution: 0.05 },
  rubber: { fill: '#d94f3d', dark: '#a82e20', light: '#f07a63', friction: 0.9, restitution: 0.72 },
  glass: { fill: '#8fd0dd', dark: '#5aa7b8', light: '#c4ecf3', friction: 0.2, restitution: 0.35 },
  gold: { fill: '#e8b93c', dark: '#b8891f', light: '#ffd968', friction: 0.4, restitution: 0.3 },
};

export const TOOLS = [
  { id: 'beam', name: 'Wood Beam', key: '1', hint: 'Drag to size a beam' },
  { id: 'block', name: 'Block', key: '2', hint: 'Click to drop a block' },
  { id: 'ball', name: 'Bouncy Ball', key: '3', hint: 'Click to drop a ball' },
  { id: 'wheel', name: 'Wheel', key: '4', hint: 'Click to drop a wheel' },
  { id: 'spring', name: 'Spring', key: '5', hint: 'Click two bodies to link them' },
  { id: 'rope', name: 'Rope', key: '6', hint: 'Click two bodies to tie them' },
  { id: 'wreck', name: 'Wrecking Ball', key: '7', hint: 'Swing the crane ball' },
  { id: 'bomb', name: 'Boom Barrel', key: '8', hint: 'Click to plant, it blows up' },
  { id: 'erase', name: 'Eraser', key: '9', hint: 'Click a part to remove it' },
];

function massFor(shape, size, density) {
  if (shape === 'circle') return Math.PI * size * size * density;
  return size.w * size.h * density;
}

export function makeBeam(x, y, w, angle = 0, material = 'wood') {
  const m = MATERIALS[material];
  const h = 14;
  return createBody({
    shape: 'box', x, y, w, h, angle,
    mass: massFor('box', { w, h }, 0.0016),
    friction: m.friction, restitution: m.restitution,
    material, kind: 'part', label: 'beam',
  });
}

export function makeBlock(x, y, size = 44, material = 'wood', angle = 0) {
  const m = MATERIALS[material];
  return createBody({
    shape: 'box', x, y, w: size, h: size, angle,
    mass: massFor('box', { w: size, h: size }, 0.0016),
    friction: m.friction, restitution: m.restitution,
    material, kind: 'part', label: 'block',
  });
}

export function makeBall(x, y, r = 20, material = 'rubber') {
  const m = MATERIALS[material];
  return createBody({
    shape: 'circle', x, y, r,
    mass: massFor('circle', r, 0.0022),
    friction: m.friction, restitution: m.restitution,
    material, kind: 'ball', label: 'ball',
  });
}

export function makeWheel(x, y, r = 26) {
  const m = MATERIALS.steel;
  return createBody({
    shape: 'circle', x, y, r,
    mass: massFor('circle', r, 0.0018),
    friction: 0.25, restitution: m.restitution,
    material: 'steel', kind: 'wheel', label: 'wheel',
  });
}

export function makeTarget(x, y, size = 40) {
  const m = MATERIALS.gold;
  return createBody({
    shape: 'box', x, y, w: size, h: size,
    mass: massFor('box', { w: size, h: size }, 0.0012),
    friction: m.friction, restitution: m.restitution,
    material: 'gold', kind: 'target', label: 'target',
  });
}

export function makeEgg(x, y) {
  return createBody({
    shape: 'circle', x, y, r: 16,
    mass: 30,
    friction: 0.5, restitution: 0.1,
    material: 'glass', kind: 'egg', label: 'egg',
  });
}

export function makeBomb(x, y) {
  return createBody({
    shape: 'circle', x, y, r: 18,
    mass: 60,
    friction: 0.6, restitution: 0.2,
    material: 'rubber', kind: 'bomb', label: 'bomb',
  });
}

export function makeCart(x, y) {
  // A round cart: a circle climbs the small step onto a beam deck, where a
  // box would jam against the beam's square end. Mass 40 keeps it heavy
  // enough to stay planted but light enough not to launch a 5-mass beam.
  return createBody({
    shape: 'circle', x, y, r: 26,
    mass: 40,
    friction: 0.25, restitution: 0.1,
    material: 'steel', kind: 'cart', label: 'cart',
  });
}

export function makeGround(x, y, w, h) {
  return createBody({
    shape: 'box', x, y, w, h,
    fixed: true, friction: 0.85, restitution: 0.05,
    material: 'stone', kind: 'ground', label: 'ground',
  });
}

export function makePlank(x, y, w, h, angle = 0) {
  return createBody({
    shape: 'box', x, y, w, h, angle,
    fixed: true, friction: 0.7, restitution: 0.05,
    material: 'wood', kind: 'ground', label: 'plank',
  });
}
