import type { SkCanvas, Skia as SkiaValue } from '@shopify/react-native-skia';

import { getMugPaths, getMugShape, mugShapes, type MugShape } from '@shared/components/mug-shape';

import { createInker, createPaint, drawLayer, oval, type InkPart } from './mochi-ink';
import { mouths, restDrop, type MochiState } from './mochi-rig';

type SkiaApi = typeof SkiaValue;

// Both grips travel the same distance as the enamel rim, in the 240-unit artboard.
const sipTravel = 60;
const cocoa = '#572e20';
const scarfLine = '#8a361e';
const rimX = 120;
const rimY = 148;
const shoulderY = 154;

/**
 * Everything Mochi is made of, prepared once so a frame only has to place it.
 * `scale` is the number of pixels in one artboard unit.
 */
export const createMochiArt = (Skia: SkiaApi, scale: number) => {
  const layer = createInker(Skia, scale);
  const lip: InkPart = [
    'M100 89 Q110 99 120 88 Q130 99 140 89',
    { fill: '#ffe4bd', line: cocoa, width: 3.2 },
  ];
  const cup = (shape: MugShape) => {
    const { base, handle, top } = shape;
    const paths = getMugPaths(shape);
    const rim = top * 0.23;
    return {
      foot: layer(
        [oval(0, 0, base, base * 0.5 - 2), { fill: '#6b95bd', line: cocoa }],
        [oval(0, 0, base * 0.66, base * 0.29), { fill: '#456f99' }],
      ),
      rim: layer(
        [oval(0, 0, top, rim), { fill: '#fff1cf', line: cocoa }],
        [oval(0, 0.6, top * 0.82, rim * 0.68), { fill: '#d3bd93' }],
      ),
      wall: layer(
        ...(handle
          ? ([
              [paths.handle, { line: cocoa, width: 10 }],
              [paths.handle, { line: '#85a5c2', width: 5 }],
            ] as const)
          : []),
        [paths.body, { fill: '#527eaa', line: cocoa }],
        [paths.shine, { line: '#8db4ce', width: 5 }],
        [paths.wave, { line: '#fff6dc', width: 4 }],
      ),
      water: layer(
        [oval(0, rim * 0.05, top * 0.79, rim * 0.62), { fill: '#b9e3ec' }],
        [oval(0, rim * 0.05 + 0.9, top * 0.77, rim * 0.58), { fill: '#79c1d6' }],
      ),
    };
  };
  const camp = getMugPaths(getMugShape(500));
  return {
    arm: { fill: createPaint(Skia, '#a95d31'), line: createPaint(Skia, cocoa) },
    belly: layer([
      'M102 125 Q118 112 138 125 C167 143 176 190 157 209 Q124 227 84 208 Q64 167 102 125',
      { fill: '#ffdbab' },
    ]),
    blush: layer([oval(0, 0, 14, 8), { fill: '#f68b69' }]),
    body: layer([
      'M76 107 C54 138 39 176 62 205 C78 231 161 234 181 205 Q204 173 165 106Z',
      { fill: '#cd8246', line: cocoa, shade: ['#864220', 107, 231] },
    ]),
    brows: layer(
      ['M75 54 Q85 53 91 46', { line: cocoa, width: 3.2 }],
      ['M165 54 Q155 53 149 46', { line: cocoa, width: 3.2 }],
    ),
    camp: layer(
      [camp.body, { fill: '#527eaa', line: cocoa, width: 4 }],
      [camp.wave, { line: '#fff6dc', width: 4 }],
      [oval(0, 0, 35, 8), { fill: '#fff1cf', line: cocoa, width: 4 }],
      [oval(0, 1, 27, 5), { fill: '#79c1d6' }],
    ),
    // The head's own shading at this height.
    cheekBack: layer([oval(0, 0, 22.5, 20.5), { fill: '#f9c38b', line: cocoa }]),
    cheekFront: layer([oval(0, 0, 21.5, 19.5), { fill: '#f9c38b' }]),
    cups: Object.fromEntries(mugShapes.map((shape) => [shape.kind, cup(shape)])) as Record<
      MugShape['kind'],
      ReturnType<typeof cup>
    >,
    ear: layer(
      [oval(0, 0, 17, 17), { fill: '#a96136', line: cocoa }],
      [oval(0, 0, 9, 9), { fill: '#67301b' }],
    ),
    eye: layer(
      [oval(0, 0, 9, 11.5), { fill: '#452318' }],
      ['M-7 4 Q0 8 7 4 Q0 15 -7 4', { fill: '#90502a' }],
      [oval(-3, -5, 3.4, 3.4), { fill: '#fff9e7' }],
      [oval(3, 2, 1.6, 1.6), { fill: '#fff9e7' }],
    ),
    eyeAsleep: layer(['M-9 -1 Q0 10 9 -1', { line: cocoa, width: 4.5 }]),
    eyeShut: layer(['M-9 2 Q0 -9 9 2', { line: cocoa, width: 4.5 }]),
    foot: layer([oval(0, 0, 26, 32), { fill: '#a05a36', line: cocoa }]),
    head: layer(
      [
        'M43 57 Q54 23 94 16 L89 12 109 13 104 8 Q138 8 161 21 Q197 35 201 72 L205 80 201 79 Q195 125 120 126 Q46 126 39 82 L35 84 39 72Z',
        { fill: '#ffdcab', line: cocoa, shade: ['#f5b477', 8, 126] },
      ],
      ['M60 43 Q74 26 104 22 M111 21 L119 21', { line: '#ffedca', width: 4 }],
    ),
    knuckles: layer(['M-13 -3 L-7 -4 M-13 3 L-7 2', { line: '#83421e', width: 2.2 }]),
    lying: layer(
      ['M70 198 Q92 124 158 118 Q218 116 226 198Z', { fill: '#98552f', line: cocoa }],
      [
        'M58 172 Q22 160 6 184 L30 186 14 204 Q52 206 78 190Z',
        { fill: '#ea5225', line: scarfLine, width: 2.6 },
      ],
      ['M54 168 Q120 214 186 168 L182 190 Q120 212 58 190Z', { fill: '#da3c19', line: scarfLine }],
    ),
    mouths: [
      layer(
        [
          'M106 93 Q120 89 134 93 Q131 112 120 112 Q109 112 106 93',
          { fill: '#742d20', line: cocoa, width: 2.6 },
        ],
        ['M111 103 Q120 97 129 103 Q121 118 111 103', { fill: '#ff9977' }],
        lip,
      ),
      layer(lip),
      layer([oval(120, 101, 7, 8), { fill: '#742d20', line: cocoa, width: 2.6 }], lip),
      layer(
        [
          'M101 93 Q120 87 139 93 Q138 121 120 121 Q102 121 101 93',
          { fill: '#742d20', line: cocoa, width: 2.6 },
        ],
        ['M108 109 Q120 99 132 109 Q121 125 108 109', { fill: '#ff9977' }],
        lip,
      ),
    ],
    muzzle: layer(
      [
        'M81 99 C74 79 96 74 120 79 C143 73 167 83 158 102 Q142 125 120 124 Q95 124 81 99',
        { fill: '#ffe4bd' },
      ],
      [
        'M62 91 Q41 84 22 88 M63 95 Q41 95 28 102 M67 99 Q51 103 46 110',
        { line: '#784426', width: 2 },
      ],
      [
        'M178 91 Q199 84 218 88 M177 95 Q199 95 212 102 M173 99 Q189 103 194 110',
        { line: '#784426', width: 2 },
      ],
    ),
    nose: layer(
      ['M109 79 C107 73 133 73 131 79 Q120 93 109 79', { fill: '#51291b' }],
      ['M114 78 L119 77', { line: '#b97444', width: 2.5 }],
    ),
    palm: layer(
      [oval(0, 5, 7.5, 6), { fill: '#f3a77f' }],
      [oval(-7, -5.5, 2.8, 2.8), { fill: '#ffc49a' }],
      [oval(0, -8, 2.8, 2.8), { fill: '#ffc49a' }],
      [oval(7, -5.5, 2.8, 2.8), { fill: '#ffc49a' }],
    ),
    paw: layer([oval(0, 0, 15, 16), { fill: '#b96d39', line: cocoa, width: 2.5 }]),
    restingPaws: layer(
      [oval(78, 194, 24, 13), { fill: '#b96d39', line: cocoa, width: 2.6 }],
      [oval(158, 194, 24, 13), { fill: '#b96d39', line: cocoa, width: 2.6 }],
      ['M71 199 v6 M83 199 v6 M151 199 v6 M163 199 v6', { line: '#83421e', width: 2.2 }],
    ),
    rock: layer(
      [
        'M3 215 Q10 189 44 190 Q82 182 122 187 Q170 180 204 190 Q234 192 237 215 Q239 238 212 238 H28 Q1 238 3 215Z',
        { fill: '#a99177', line: cocoa },
      ],
      [
        'M12 205 Q24 195 50 197 Q84 191 116 194 M150 192 Q184 189 210 198',
        { line: '#cdb898', width: 5 },
      ],
      ['M60 222 L78 230 M150 218 L172 224 M196 212 L204 222', { line: '#7c644f', width: 3 }],
    ),
    scarf: layer(
      ['M63 104 Q118 138 177 104 L173 124 Q120 161 66 124Z', { fill: '#da3c19', line: scarfLine }],
      ['M68 114 Q111 144 164 121', { line: '#ff7541', width: 5 }],
    ),
    scarfEnd: layer(
      [
        'M83 115 Q32 107 7 148 L32 144 19 164 Q68 161 95 125',
        { fill: '#ea5225', line: scarfLine, width: 2.6 },
      ],
      ['M29 142 Q53 126 80 122', { blunt: true, line: '#ff9760', width: 4 }],
    ),
    shadow: layer([oval(0, 0, 98, 13), { fill: '#49250d' }]),
    soles: layer(
      [oval(0, 7, 13, 12), { fill: '#f3a77f' }],
      [oval(-10, -10, 4, 5), { fill: '#ffc49a' }],
      [oval(0, -14, 4, 5), { fill: '#ffc49a' }],
      [oval(10, -10, 4, 5), { fill: '#ffc49a' }],
    ),
    tail: layer(
      [
        'M108 195 Q61 198 35 167 C14 142 0 166 17 192 Q44 228 102 220',
        { fill: '#98552f', line: cocoa },
      ],
      ['M18 170 Q37 199 59 200', { line: '#cb8446', width: 5 }],
    ),
    toes: layer(['M-9 6 v9 M0 8 v9 M9 6 v9', { line: '#6f3820', width: 2.6 }]),
  };
};
export type MochiArt = ReturnType<typeof createMochiArt>;

/** Opens a transform around a point. The caller restores. */
const around = (canvas: SkCanvas, x: number, y: number, degrees: number, sx: number, sy = sx) => {
  'worklet';
  canvas.save();
  canvas.translate(x, y);
  canvas.rotate(degrees, 0, 0);
  canvas.scale(sx, sy);
  canvas.translate(-x, -y);
};
const placed = (canvas: SkCanvas, x: number, y: number, degrees: number, sx: number, sy = sx) => {
  'worklet';
  canvas.save();
  canvas.translate(x, y);
  canvas.rotate(degrees, 0, 0);
  canvas.scale(sx, sy);
};
const wave = (now: number, period: number) => {
  'worklet';
  return Math.sin((now / period) * Math.PI * 2);
};
/** Eyes close quickly and open a little slower, twice in a row now and then. */
const blinkAt = (now: number) => {
  'worklet';
  const t = now % 8600;
  let lids = 0;
  for (const at of [2900, 7100, 7560]) {
    const since = t - at;
    if (since > 0 && since < 330) lids = since < 120 ? since / 120 : 1 - (since - 120) / 210;
  }
  return lids;
};

export type MochiView = {
  cup: MugShape;
  gazeX: number;
  gazeY: number;
  lying: boolean;
  /** Milliseconds. Breathing, blinking and the breeze follow it; 0 holds Mochi still. */
  now: number;
  sleeping: boolean;
};

export const drawMochi = (
  canvas: SkCanvas,
  art: MochiArt,
  s: MochiState,
  { cup, gazeX, gazeY, lying, now, sleeping }: MochiView,
) => {
  'worklet';
  const sides = [-1, 1] as const;
  const free = 1 - s.lift;
  const lookX = gazeX * free;
  const lookY = gazeY * free;
  const turn = s.facing;
  const breath = 0.5 - 0.5 * Math.cos((now / (sleeping ? 5600 : 4200)) * Math.PI * 2);
  const lids = Math.max(now ? blinkAt(now) : 0, s.lids);
  // One step for every half turn, with the weight rolling onto the standing foot.
  const phase = s.stride * Math.PI;
  const step = Math.sin(phase) * s.pace;
  const bob = -Math.abs(step) * 3.4;
  const rise = s.stand * 9;

  if (!lying) {
    placed(canvas, 120, 227, 0, (1 + s.hop / 130) * (1 - 0.12 * s.stand), 1);
    drawLayer(canvas, art.shadow, 0.25 * Math.max(0.2, 1 + s.hop / 80));
    canvas.restore();
  }
  canvas.save();
  canvas.translate(0, s.hop + bob);
  around(
    canvas,
    120,
    230,
    s.sway + step * 3.4 + turn * 1.6 * s.pace,
    (1 + s.near * 0.12) * (1 + s.squash * 0.07),
    (1 + s.near * 0.12) * (1 - s.squash * 0.09),
  );

  if (lying) {
    around(canvas, 120, 230, 0, 1, 1 + 0.02 * breath);
    drawLayer(canvas, art.lying);
    canvas.restore();
    drawLayer(canvas, art.rock);
  } else {
    canvas.save();
    canvas.translate(0, -rise);
    // The tail trails behind whichever way Mochi goes.
    around(canvas, 120, 200, 0, turn < 0 ? 1 + 2 * Math.max(-1, turn) : 1, 1);
    around(canvas, 86, 197, s.tail + (now ? wave(now, 5200) * 2.6 : 0) + step * 4, 1);
    drawLayer(canvas, art.tail);
    canvas.restore();
    canvas.restore();
    canvas.save();
    canvas.translate(0, -1.6 * breath);
    around(canvas, 120, 120, 0, 1, 1 + 0.014 * breath);
    drawLayer(canvas, art.body);
    canvas.save();
    canvas.translate(turn * 8, 0);
    drawLayer(canvas, art.belly);
    canvas.restore();
    canvas.save();
    canvas.translate(turn * 3, 0);
    // The loose end lifts a little in the breeze.
    const breeze = now ? wave(now, 3100) * 2.4 + wave(now, 7300) * 2 : 0;
    around(canvas, 88, 120, breeze + step * 5 - turn * 6 * s.pace, 1);
    drawLayer(canvas, art.scarfEnd);
    canvas.restore();
    drawLayer(canvas, art.scarf);
    canvas.restore();
    canvas.restore();
    canvas.restore();
    canvas.restore();
    for (const side of sides) {
      const lifted = Math.max(0, side * -step);
      const reach = Math.cos(phase) * s.pace * side * turn;
      placed(
        canvas,
        120 + side * (44 - 14 * s.stand) + reach * 11,
        201 + 19 * s.stand - bob - Math.abs(s.kick) * 5 - lifted * 11,
        (s.kick * -16 - 24 * (1 - s.stand)) * -side + turn * lifted * 12,
        1 - 0.1 * s.stand,
        1 - 0.54 * s.stand,
      );
      drawLayer(canvas, art.foot);
      drawLayer(canvas, art.soles, 1 - s.stand * 1.6);
      drawLayer(canvas, art.toes, s.stand * 1.6 - 0.6);
      canvas.restore();
    }
  }

  canvas.save();
  canvas.translate(0, lying ? 0 : -rise);

  // Head
  canvas.save();
  canvas.translate(
    lookX * 7 + turn * 5,
    lookY * (lying ? 1 : 4) - 3 * breath * free + s.nod * 0.8 + (lying ? restDrop : 0),
  );
  around(canvas, 120, 110, lookX * 8 + s.headTurn * free - step * 2.2 + turn * 2, 1);
  for (const side of sides) {
    placed(
      canvas,
      120 + side * 82 - turn * 6,
      61 - Math.max(0, s.ears) * 5,
      s.ears * side * 24,
      1 + s.ears * 0.08,
    );
    drawLayer(canvas, art.ear);
    canvas.restore();
  }
  /**
   * A mouthful of water rounds out the cheeks. The outlined half sits behind the head and the
   * plain half in front hides the seam, so the whole face changes shape.
   */
  const puffed = s.gulp > 0.02;
  for (const half of [art.cheekBack, art.cheekFront]) {
    if (puffed) {
      for (const side of sides) {
        placed(canvas, 120 + side * (62 + 10 * s.gulp - 8), 92, 0, 0.75 + 0.25 * s.gulp);
        drawLayer(canvas, half);
        canvas.restore();
      }
    }
    if (half === art.cheekBack) drawLayer(canvas, art.head);
  }
  // The face slides a little further than the head, which gives it depth.
  canvas.save();
  canvas.translate((lookX + s.glanceX * 0.6) * 4 + turn * 11, lookY * 1.5 + s.nod * 0.35);
  drawLayer(canvas, art.muzzle);
  for (const side of sides) {
    placed(
      canvas,
      120 + side * (54 + 7 * s.gulp) - turn * 3,
      86,
      0,
      1 + s.blush * 0.18 + s.gulp * 0.12,
    );
    drawLayer(canvas, art.blush, 0.72 + s.blush * 0.28);
    canvas.restore();
  }
  drawLayer(canvas, art.mouths[Math.round(s.mouth)] ?? art.mouths[mouths.smile]);
  canvas.save();
  canvas.translate(turn * 3, 0);
  around(canvas, 120, 81, 0, 1 + s.nose * 0.35, 1 - s.nose * 0.45);
  drawLayer(canvas, art.nose);
  canvas.restore();
  canvas.restore();
  drawLayer(canvas, art.brows, s.brow);
  for (const side of sides) {
    const eyeX = 120 + side * 35 + turn;
    if (lids <= 0.8) {
      placed(
        canvas,
        eyeX + (lookX + s.glanceX - s.cross * side) * 4,
        68 + (lookY + s.glanceY) * 3,
        0,
        // The far eye narrows as the head turns away.
        1 - 0.16 * Math.max(0, turn * side),
        1 - lids,
      );
      drawLayer(canvas, art.eye);
      canvas.restore();
    }
    if (lids > 0.8) {
      canvas.save();
      canvas.translate(eyeX, 68);
      drawLayer(canvas, sleeping ? art.eyeAsleep : art.eyeShut);
      canvas.restore();
    }
  }
  canvas.restore();
  canvas.restore();
  canvas.restore();

  if (lying) {
    placed(canvas, 29, 163, 0, 0.62);
    drawLayer(canvas, art.camp);
    canvas.restore();
    drawLayer(canvas, art.restingPaws);
  } else {
    canvas.save();
    canvas.translate(turn * 5, -1.8 * breath * free);
    const { height, top } = cup;
    const raise = (sipTravel - s.nod * 1.15) * s.lift;
    /** Where a paw is: on its side of the cup, or wherever a gesture sends it. */
    const hands = sides.map((side) => {
      const away = side < 0 ? s.leftFree : s.rightFree;
      const gripX = rimX + s.cupX + side * (top - 3);
      const gripY = rimY + s.cupY - raise + height * 0.45 * (1 - 0.4 * s.tilt);
      const x = gripX + ((side < 0 ? s.leftX : s.rightX) - gripX) * away;
      const y = gripY + ((side < 0 ? s.leftY : s.rightY) - gripY) * away;
      return { away, side, x, y };
    });
    for (const { side, x, y } of hands) {
      const fromX = rimX + side * 58;
      const dx = x - fromX;
      const dy = y - shoulderY;
      const reach = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      // Round at both ends, from inside the shoulder to just under the paw.
      canvas.save();
      canvas.translate(fromX, shoulderY);
      canvas.rotate((Math.atan2(dy, dx) * 180) / Math.PI, 0, 0);
      const length = reach + 30;
      canvas.drawRRect(
        { rect: { height: 34, width: length, x: -17, y: -17 }, rx: 17, ry: 17 },
        art.arm.line,
      );
      canvas.drawRRect(
        { rect: { height: 28.8, width: length - 5.2, x: -14.4, y: -14.4 }, rx: 14.4, ry: 14.4 },
        art.arm.fill,
      );
      canvas.restore();
    }

    // A real cup: it tips over Mochi's mouth, shows its base, and comes down emptier.
    const mug = art.cups[cup.kind];
    const rim = top * 0.23;
    placed(canvas, rimX + s.cupX, rimY + s.cupY - raise, s.cupTurn, s.cupPop);
    // Seen from the front, a tipping cup gets shorter while its base swings into view.
    const short = 1 - 0.42 * s.tilt;
    canvas.save();
    canvas.scale(1, short);
    drawLayer(canvas, mug.wall);
    canvas.restore();
    if (s.tilt > 0.04) {
      canvas.save();
      canvas.translate(0, height * short);
      canvas.scale(1, Math.max(0.02, Math.sin(s.tilt * 1.25)));
      drawLayer(canvas, mug.foot);
      canvas.restore();
    }
    canvas.save();
    canvas.scale(1, Math.max(0.12, 1 - 1.05 * s.tilt));
    drawLayer(canvas, mug.rim);
    if (s.level >= 0.04) {
      canvas.translate(0, (1 - s.level) * rim * 0.3 + step * 0.8);
      const full = 0.45 + 0.55 * s.level;
      canvas.scale(full, full);
      drawLayer(canvas, mug.water);
    }
    canvas.restore();
    canvas.restore();

    for (const { away, side, x, y } of hands) {
      placed(canvas, x, y, 0, 1 + away * 0.16);
      drawLayer(canvas, art.paw);
      canvas.save();
      canvas.scale(side, 1);
      drawLayer(canvas, art.knuckles, 1 - away);
      canvas.restore();
      drawLayer(canvas, art.palm, away);
      canvas.restore();
    }
    canvas.restore();
  }
  canvas.restore();
  canvas.restore();
  canvas.restore();
};
