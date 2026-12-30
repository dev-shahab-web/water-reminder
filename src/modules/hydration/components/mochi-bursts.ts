import type { SkCanvas, Skia as SkiaValue } from '@shopify/react-native-skia';

import { createInker, createPaint, drawLayer, type Layer } from './mochi-ink';
import type { BurstKind } from './mochi-rig';

type SkiaApi = typeof SkiaValue;

type Shape = 'heart' | 'star' | 'drop' | 'paper' | 'puff' | 'z';
type Particle = {
  color: string;
  /** Part of the burst this piece waits before it appears. */
  delay?: number;
  fall: number;
  shape: Shape;
  size: number;
  spin?: number;
  vx: number;
  vy: number;
  x: number;
  y: number;
};

const water = ['#79c1d6', '#a9dcea', '#e9f8fb'];
const paper = ['#ea5225', '#f2b63d', '#527eaa', '#81a052', '#f3a77f', '#fff3cf'];
const spread = (count: number, make: (index: number, side: number) => Particle) =>
  Array.from({ length: count }, (_, index) =>
    make(index, count < 2 ? 0 : (index / (count - 1)) * 2 - 1),
  );

/** The same scatter every time, without looking arranged. */
const scatter = (index: number, salt = 1) => {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

// Positions and speeds are artboard units over the life of the burst.
const bursts: Record<Exclude<BurstKind, 'visitor'>, { ms: number; pieces: Particle[] }> = {
  hearts: {
    ms: 2300,
    pieces: spread(5, (i, side) => ({
      color: i % 2 ? '#f07a63' : '#ea5225',
      delay: i * 0.07,
      fall: 0,
      shape: 'heart',
      size: 17 + (i % 3) * 5,
      spin: side * 24,
      vx: side * 48,
      vy: -82 - (i % 2) * 24,
      x: 120 + side * 58,
      y: 34,
    })),
  },
  stars: {
    ms: 1300,
    pieces: spread(6, (i, side) => ({
      color: i % 2 ? '#fff3a0' : '#f2a531',
      fall: 24,
      shape: 'star',
      size: 16 + (i % 3) * 6,
      spin: 70,
      vx: side * 74,
      vy: -58 - (1 - Math.abs(side)) * 26,
      x: 150 + side * 56,
      y: 42,
    })),
  },
  clap: {
    ms: 850,
    pieces: spread(7, (i, side) => ({
      color: i % 2 ? '#fff3a0' : '#f2a531',
      fall: 0,
      shape: 'star',
      size: 14 + (i % 3) * 5,
      spin: 60,
      vx: Math.sin(side * 2.2) * 58,
      vy: -Math.cos(side * 2.2) * 58,
      x: 220,
      y: 76,
    })),
  },
  splash: {
    ms: 1150,
    pieces: spread(17, (i, side) => ({
      color: water[i % 3],
      fall: 230,
      shape: 'drop',
      size: 8 + scatter(i) * 12,
      spin: side * 70,
      vx: side * (70 + scatter(i, 2) * 80),
      vy: -110 - scatter(i, 3) * 130,
      x: 120 + side * 66,
      y: 214,
    })),
  },
  confetti: {
    ms: 3600,
    pieces: spread(34, (i) => ({
      color: paper[i % paper.length],
      delay: scatter(i, 4) * 0.12,
      fall: 520,
      shape: 'paper',
      size: 9 + scatter(i) * 7,
      spin: (i % 2 ? 1 : -1) * (300 + scatter(i, 2) * 400),
      // Two poppers, one behind each shoulder, reaching across the river.
      vx: (i % 2 ? 1 : -1) * (scatter(i, 3) * 185 - 45),
      vy: -300 - scatter(i, 5) * 160,
      x: i % 2 ? 200 : 44,
      y: 120,
    })),
  },
  drips: {
    ms: 950,
    pieces: spread(3, (i, side) => ({
      color: water[i % 2],
      delay: (i % 2) * 0.16,
      fall: 58,
      shape: 'drop',
      size: 7 + (i % 2) * 3,
      vx: side * 8,
      vy: -6,
      x: 120 + side * 20,
      y: 116,
    })),
  },
  puff: {
    ms: 1400,
    pieces: spread(3, (i) => ({
      color: '#fffaf0',
      delay: i * 0.1,
      fall: 0,
      shape: 'puff',
      size: 8 + i * 4,
      vx: 26 + i * 14,
      vy: -14 - i * 8,
      x: 206,
      y: 104,
    })),
  },
  plop: {
    ms: 850,
    pieces: spread(5, (i, side) => ({
      color: water[i % 3],
      fall: 74,
      shape: 'drop',
      size: 7 + (i % 2) * 3,
      vx: side * 30,
      vy: -58 - (1 - Math.abs(side)) * 16,
      x: 120 + side * 14,
      y: 146,
    })),
  },
  zzz: {
    ms: 3400,
    pieces: spread(3, (i) => ({
      color: '#fff7e4',
      delay: i * 0.16,
      fall: 0,
      shape: 'z',
      size: 13 + i * 5,
      spin: 12,
      vx: 34,
      vy: -58,
      x: 182 + i * 8,
      y: 42 - i * 8,
    })),
  },
};
/** How long a butterfly, or a firefly after dark, stays. */
export const visitMs = 7000;
/** How long it takes to leave when Mochi starts something else. */
export const startleMs = 1300;
export const getBurstMs = (kind: BurstKind) => (kind === 'visitor' ? visitMs : bursts[kind].ms);
/** Water and paper fly behind Mochi, so the face stays clear. */
export const isBehind = (kind: BurstKind) => {
  'worklet';
  return kind === 'splash' || kind === 'confetti';
};

const paths: Record<Shape, string> = {
  drop: 'M12 1 C15 8 20 11 20 16 A8 7.5 0 0 1 4 16 C4 11 9 8 12 1Z',
  heart: 'M12 21 C2 14 1 8 4 5 C7 2 11 4 12 7 C13 4 17 2 20 5 C23 8 22 14 12 21Z',
  paper: 'M2 5 H22 Q24 5 24 7 V17 Q24 19 22 19 H2 Q0 19 0 17 V7 Q0 5 2 5Z',
  puff: 'M0 12 A12 12 0 1 1 24 12 A12 12 0 1 1 0 12Z',
  star: 'M12 1 Q13 11 23 12 Q13 13 12 23 Q11 13 1 12 Q11 11 12 1Z',
  z: 'M5 5 H19 L6 19 H20',
};

type Piece = Particle & { layer: Layer };
export const createBurstArt = (Skia: SkiaApi, scale: number) => {
  const inker = createInker(Skia, scale);
  const drawn = new Map<string, Layer>();
  /** Pieces that look the same share one picture. */
  const getLayer = ({ color, shape }: Particle) => {
    const key = shape + color;
    const known = drawn.get(key);
    if (known) return known;
    const layer = inker([
      paths[shape],
      shape === 'z'
        ? { line: color, width: 4 }
        : shape === 'paper' || shape === 'puff'
          ? { fill: color }
          : { fill: color, line: shape === 'drop' ? '#4d92ab' : '#8a361e', width: 1.4 },
    ]);
    drawn.set(key, layer);
    return layer;
  };
  const ring = createPaint(Skia, '#e9f8fb');
  ring.setStyle(1);
  ring.setStrokeWidth(3);
  return {
    body: inker(['M0 -5 V7', { line: '#4a2a1c', width: 2.6 }]),
    foam: createPaint(Skia, '#bfe6ef'),
    glow: createPaint(Skia, '#f6e27a'),
    pieces: Object.fromEntries(
      Object.entries(bursts).map(([kind, burst]) => [
        kind,
        burst.pieces.map((piece): Piece => ({ ...piece, layer: getLayer(piece) })),
      ]),
    ) as Record<Exclude<BurstKind, 'visitor'>, Piece[]>,
    ring,
    spot: createPaint(Skia, '#fff3cf'),
    wing: inker([
      'M0 0 C4 -15 21 -17 20 -4 C19 4 8 4 0 1 C9 4 16 8 12 14 C8 19 1 11 0 2Z',
      { fill: '#f2a03d', line: '#7a3a1c', width: 1.8 },
    ]),
  };
};
export type BurstArt = ReturnType<typeof createBurstArt>;

const ease = (value: number) => {
  'worklet';
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

/** Flies in, rests on Mochi's nose for a while and leaves again. */
const drawVisitor = (
  canvas: SkCanvas,
  art: BurstArt,
  t: number,
  night: boolean,
  startled: number,
) => {
  'worklet';
  const arrive = ease(t / 0.36);
  const leave = Math.max(ease((t - 0.7) / 0.3), ease(startled));
  const seated = arrive > 0.99 && leave < 0.01;
  const loose = 1 - arrive + leave;
  const x = 120 + (1 - arrive) * 190 - leave * 200 + Math.sin(t * 34) * 13 * Math.min(1, loose * 2);
  const y = 70 - (1 - arrive) * 74 - leave * 128 + Math.sin(t * 47) * 11 * Math.min(1, loose * 2);
  const alpha = Math.min(1, t * 12, (1 - t) * 8, (1 - startled) * 4);
  if (night) {
    const pulse = 0.65 + 0.35 * Math.sin(t * 30);
    [16, 10, 6].forEach((radius) => {
      art.glow.setAlphaf(0.2 * alpha * pulse);
      canvas.drawCircle(x, y, radius, art.glow);
    });
    art.spot.setAlphaf(alpha);
    canvas.drawCircle(x, y, 3, art.spot);
    return;
  }
  // Wings beat in the air and open slowly at rest.
  const flap = seated ? 0.66 + 0.3 * Math.sin(t * 40) : 0.2 + 0.8 * Math.abs(Math.sin(t * 125));
  canvas.save();
  canvas.translate(x, y);
  canvas.rotate(seated ? 0 : leave > 0 ? -14 : 12, 0, 0);
  [-1, 1].forEach((side) => {
    canvas.save();
    canvas.scale(side * flap * 0.8, 0.8);
    drawLayer(canvas, art.wing, alpha);
    canvas.restore();
  });
  drawLayer(canvas, art.body, alpha);
  canvas.restore();
};

/** Draws one moment, `t` from 0 to 1, of a burst around the 240-unit artboard. */
export const drawBurst = (
  canvas: SkCanvas,
  art: BurstArt,
  kind: BurstKind,
  t: number,
  night: boolean,
  /** From 0 to 1 while a guest flies off early. */
  startled = 0,
) => {
  'worklet';
  if (kind === 'visitor') {
    drawVisitor(canvas, art, t, night, startled);
    return;
  }
  if (kind === 'splash') {
    // Rings spreading where Mochi lands.
    canvas.save();
    canvas.translate(120, 220);
    const size = 0.35 + t * 0.95;
    canvas.scale(size, size * 0.15);
    art.foam.setAlphaf(0.4 * (1 - t));
    canvas.drawCircle(0, 0, 129, art.foam);
    art.ring.setAlphaf(1 - t);
    canvas.drawCircle(0, 0, 129, art.ring);
    canvas.drawCircle(0, 0, 84, art.ring);
    canvas.restore();
  }
  for (const piece of art.pieces[kind]) {
    const { delay = 0, fall, layer, shape, size, spin = 0, vx, vy, x, y } = piece;
    const p = Math.min(1, Math.max(0, (t - delay) / (1 - delay)));
    if (p === 0 || p === 1) continue;
    const alpha = p < 0.7 ? 1 : (1 - p) / 0.3;
    // Paper flutters on the way down.
    const flutter = shape === 'paper' ? Math.sin(p * 13 + x + size) * 8 * p : 0;
    const scale = (Math.min(1, 0.3 + p * 5) * size) / 24;
    canvas.save();
    canvas.translate(x + vx * p + flutter, y + vy * p + fall * p * p);
    canvas.rotate(spin * p, 0, 0);
    canvas.scale(scale, scale * (shape === 'paper' ? Math.cos(p * 15 + size) : 1));
    canvas.translate(-12, -12);
    drawLayer(canvas, layer, alpha);
    canvas.restore();
  }
};
