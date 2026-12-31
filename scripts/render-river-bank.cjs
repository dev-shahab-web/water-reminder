// Paints the grassy bank between Mochi's river and the page, in the style of the river painting.
// Run it after changing the bank or the light in river-shader.ts:
//   node scripts/render-river-bank.cjs
const { openStudio, saveWebp } = require('./mochi-studio.cjs');

/** One half of the bank in layout units. The app shows a left and a right one, overlapping. */
const half = { ground: 42, height: 84, width: 300 };
const pixels = 3;

/** The same "random" bank every time. */
const createRandom = (seed) => {
  let state = seed;
  return (from = 0, to = 1) => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return from + (state / 4294967296) * (to - from);
  };
};
const clamp = (value) => Math.min(1, Math.max(0, value));
const smooth = (from, to, value) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// The formulas of river-shader.ts, so the bank always stands in the light of the river.
const light = `
uniform shader bank;
uniform float3 share; // day, golden, night
float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float noise(float2 p) {
  float2 i = floor(p); float2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), f.x),
             mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y);
}
half4 main(float2 p) {
  // A brush never draws a perfect line, and paper always shows a little grain.
  float2 q = p + 1.5 * float2(noise(p * 0.16) - 0.5, noise(p * 0.16 + 40.0) - 0.5);
  half4 paint = bank.eval(q);
  if (paint.a < 0.004) return half4(0.0);
  float3 c = paint.rgb / paint.a;
  // Below the ground the brush runs dry: the paper shows through in small flecks.
  float fleck = 0.6 * noise(p * float2(0.13, 0.2)) + 0.4 * noise(p * float2(0.42, 0.6) + 9.0);
  float dry = smoothstep(fleck * 0.5, fleck * 0.5 + 0.7, paint.a);
  paint.a = mix(paint.a, dry * mix(paint.a, 1.0, 0.25), smoothstep(141.0, 156.0, p.y));
  c *= 0.93 + 0.10 * noise(p * float2(0.10, 0.22)) + 0.07 * noise(p * 0.8);
  float grey = dot(c, float3(0.3, 0.59, 0.11));
  float3 day = pow(max(c, 0.0), float3(0.98, 0.9, 0.9)) * float3(0.96, 1.05, 1.07);
  float3 night = mix(float3(grey), c, 0.55) * float3(0.24, 0.34, 0.56) + float3(0.012, 0.022, 0.055);
  // White petals catch the moon.
  night += smoothstep(0.78, 0.92, grey) * float3(0.26, 0.23, 0.13);
  float3 lit = clamp(day * share.x + c * share.y + night * share.z, 0.0, 1.0);
  return half4(lit * paint.a, paint.a);
}`;
const lights = { day: [1, 0, 0], dusk: [0, 1, 0], night: [0, 0, 1] };

const main = async () => {
  const { Skia, paint, picture, shape } = await openStudio();
  const painting = picture('assets/mochi/river.webp');

  const draw = (canvas, { plants, seed }) => {
    const random = createRandom(seed);
    const pick = (options) => options[Math.floor(random(0, options.length))];
    /** Rolls gently, and rises towards the outside of the screen. */
    const riseAt = (x) => 7 * smooth(90, 0, x);
    const groundAt = (x) =>
      half.ground +
      2.2 * Math.sin(x * 0.034 + seed) +
      1.4 * Math.sin(x * 0.083 + seed * 2) -
      riseAt(x);
    /** The inner end runs out softly, on top of the other half. */
    const here = (x) => 1 - smooth(228, 296, x);

    const blade = (x, y, tall, lean, wide, tone, alpha = 1) => {
      const tipX = x + lean;
      const tipY = y - tall;
      // Tall blades bow under their own weight.
      const bendX = x + lean * 0.18;
      const bendY = y - tall * 0.92;
      const d = `M${x - wide / 2} ${y} Q${bendX - wide / 2} ${bendY} ${tipX} ${tipY} Q${bendX + wide * 0.75} ${bendY + wide * 1.1} ${x + wide / 2} ${y}Z`;
      const [dark, middle, bright] = tone;
      const fill = paint(middle, { alpha });
      fill.setShader(
        Skia.Shader.MakeLinearGradient(
          { x, y },
          { x: tipX, y: tipY },
          [Skia.Color(dark), Skia.Color(middle), Skia.Color(bright)],
          [0, 0.45, 1],
          0,
        ),
      );
      fill.setAlphaf(alpha);
      canvas.drawPath(shape(d), fill);
      if (tall > 11) {
        canvas.drawPath(shape(d), paint('#34421a', { alpha: alpha * 0.55, stroke: 0.4 }));
        canvas.drawPath(
          shape(
            `M${x} ${y - tall * 0.25} Q${bendX} ${bendY + wide * 0.4} ${tipX - lean * 0.12} ${tipY + tall * 0.03}`,
          ),
          paint('#dbd873', { alpha: alpha * 0.42, stroke: wide * 0.16 }),
        );
      }
    };
    const greens = [
      ['#34481d', '#5c7426', '#93a23c'],
      ['#2f441f', '#546d29', '#83943a'],
      ['#3a4e1e', '#6b7f2a', '#b1b44c'],
      ['#2c4323', '#4b662f', '#768a3b'],
    ];
    const shade = [
      ['#273a1c', '#374f22', '#4a6229'],
      ['#2a3d1b', '#3e5524', '#566c2b'],
    ];

    /** Loose dabs of moss. They get fewer and fainter until only the page is left. */
    const moss = (from, to, count, tones, size) => {
      for (let i = 0; i < count; i += 1) {
        const x = random(-6, half.width);
        const deep = random();
        const y = groundAt(x) + from + (to - from) * deep;
        const width = size * random(0.7, 1.4);
        const alpha = here(x) * random(0.75, 1);
        if (alpha < 0.03) continue;
        canvas.save();
        canvas.rotate(random(-24, 24), x, y);
        canvas.drawOval(
          Skia.XYWHRect(x - width, y - width * 0.5, width * 2, width * random(0.8, 1.15)),
          paint(pick(tones), { alpha }),
        );
        canvas.restore();
      }
    };

    // Shadowed grass at the back, so nothing stands in front of bare rock.
    for (let x = -4; x < half.width; x += 1.5) {
      const y = groundAt(x) + 5;
      const corner = 1 + 0.9 * smooth(70, 0, x);
      blade(
        x + random(-1, 1),
        y,
        random(7, 13) * corner,
        random(-5, 5),
        random(1.8, 3),
        pick(shade),
        here(x),
      );
    }
    // Solid ground that thins out like a watercolor wash. The page begins behind it.
    for (let x = -4; x < half.width; x += 1) {
      const y = groundAt(x);
      const alpha = here(x);
      if (alpha < 0.02) continue;
      // Below the rise the ground is deeper, so the page starts at one height everywhere.
      const deep =
        30 + 1.1 * riseAt(x) + 2 * Math.sin(x * 0.052 + seed) + 1.3 * Math.sin(x * 0.13 + seed * 3);
      const earth = paint('#3f5223');
      earth.setAntiAlias(false);
      earth.setShader(
        Skia.Shader.MakeLinearGradient(
          { x: 0, y },
          { x: 0, y: y + deep },
          ['#3a4f20ff', '#475c27ff', '#5f7334c8', '#7c8c4659', '#97a4631a', '#a3ae7000'].map(
            (color) => Skia.Color(color),
          ),
          [0, 0.38, 0.55, 0.73, 0.88, 1],
          0,
        ),
      );
      earth.setAlphaf(alpha);
      canvas.drawRect(Skia.XYWHRect(x, y, 1, deep), earth);
    }
    moss(1, 9, 300, ['#3b4f20', '#46591f', '#54682a', '#33481f'], 3.2);
    moss(4, 12, 220, ['#5f7230', '#6d7d35', '#4f6429', '#7c883b'], 2.7);
    // A few last tufts reach into the page.
    for (let x = random(4, 12); x < half.width; x += random(9, 24)) {
      const deep = random();
      const y = groundAt(x) + 15 + deep * 7;
      const alpha = here(x) * (0.8 - deep * 0.35);
      for (const side of [-1, 0, 1]) {
        blade(
          x + side * 0.8,
          y,
          random(4, 6.5) - Math.abs(side) * 1.2,
          side * random(2, 3.4) + random(-0.5, 0.5),
          random(1.1, 1.6),
          pick(greens),
          alpha,
        );
      }
    }

    const stone = ({ height, source: [sx, sy, sw, sh], width, x, y }) => {
      const outline = shape(
        `M${x} ${y} C${x} ${y - height * 0.8} ${x + width * 0.22} ${y - height} ${x + width * 0.52} ${y - height} C${x + width * 0.84} ${y - height} ${x + width} ${y - height * 0.62} ${x + width} ${y} C${x + width * 0.8} ${y + height * 0.16} ${x + width * 0.2} ${y + height * 0.16} ${x} ${y}Z`,
      );
      canvas.drawOval(
        Skia.XYWHRect(x - 2, y - 2, width + 5, 5.5),
        paint('#22331a', { alpha: 0.55 }),
      );
      canvas.save();
      canvas.clipPath(outline, 1, true);
      canvas.drawImageRect(
        painting,
        Skia.XYWHRect(sx, sy, sw, sh),
        Skia.XYWHRect(x - 1, y - height - 1, width + 2, height * 1.2 + 2),
        paint('#ffffff'),
      );
      const shadow = paint('#ffffff');
      shadow.setShader(
        Skia.Shader.MakeLinearGradient(
          { x: x + width * 0.4, y: y - height * 0.6 },
          { x: x + width * 0.55, y: y + height * 0.1 },
          ['#2b2c2400', '#2b2c24a0'].map((color) => Skia.Color(color)),
          null,
          0,
        ),
      );
      canvas.drawPath(outline, shadow);
      canvas.restore();
      canvas.drawPath(outline, paint('#4c3b2a', { alpha: 0.6, stroke: 0.5 }));
    };
    const leaf = (x, y, reach, rise, tone) => {
      const [dark, , bright] = tone;
      const fill = paint(dark);
      fill.setShader(
        Skia.Shader.MakeLinearGradient(
          { x, y },
          { x: x + reach, y: y - rise },
          [Skia.Color(dark), Skia.Color(bright)],
          null,
          0,
        ),
      );
      const d = `M${x} ${y} C${x + reach * 0.1} ${y - rise * 0.9} ${x + reach * 0.6} ${y - rise * 1.25} ${x + reach} ${y - rise} C${x + reach * 0.85} ${y - rise * 0.3} ${x + reach * 0.4} ${y - rise * 0.05} ${x} ${y}Z`;
      canvas.drawPath(shape(d), fill);
      canvas.drawPath(shape(d), paint('#34421a', { alpha: 0.6, stroke: 0.45 }));
    };
    const daisy = ({ lean, size, tall, x }) => {
      const y = groundAt(x) + 7;
      const topX = x + lean;
      const topY = y - tall;
      const stem = `M${x} ${y} Q${x + lean * 0.1} ${y - tall * 0.6} ${topX} ${topY}`;
      canvas.drawPath(shape(stem), paint('#3a4c1c', { stroke: 1.9 }));
      canvas.drawPath(shape(stem), paint('#8c9b39', { stroke: 1.1 }));
      leaf(x, y - tall * 0.12, 7.5, 7, greens[2]);
      leaf(x, y - tall * 0.05, -7, 5.5, greens[0]);
      canvas.save();
      canvas.translate(topX, topY);
      // Seen a little from the side, like the flowers in the painting.
      canvas.rotate(lean * 1.6, 0, 0);
      canvas.scale(1, 0.88);
      for (const outline of [true, false]) {
        for (let i = 0; i < 6; i += 1) {
          canvas.save();
          canvas.rotate(i * 60 + 6 * Math.sin(i * 4 + x), 0, 0);
          const petal = Skia.XYWHRect(-size * 0.21, -size * 0.52, size * 0.42, size * 0.42);
          if (outline) {
            canvas.drawOval(petal, paint('#5b4a2c', { alpha: 0.85, stroke: 1.1 }));
          } else {
            const white = paint('#fdf1d4');
            white.setShader(
              Skia.Shader.MakeLinearGradient(
                { x: 0, y: -size * 0.12 },
                { x: 0, y: -size * 0.52 },
                [Skia.Color('#e6d1a6'), Skia.Color('#fff6e0')],
                null,
                0,
              ),
            );
            canvas.drawOval(petal, white);
          }
          canvas.restore();
        }
      }
      const heart = size * 0.155;
      canvas.drawOval(
        Skia.XYWHRect(-heart * 1.12, -heart, heart * 2.24, heart * 2),
        paint('#a8661a', { stroke: 0.8 }),
      );
      canvas.drawOval(
        Skia.XYWHRect(-heart * 1.12, -heart, heart * 2.24, heart * 2),
        paint('#eba31f'),
      );
      canvas.drawOval(
        Skia.XYWHRect(-heart * 0.7, -heart * 0.75, heart, heart * 0.7),
        paint('#fcd04c'),
      );
      canvas.restore();
    };
    const tuft = (x, count, tall, spread) => {
      for (let i = 0; i < count; i += 1) {
        const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
        const height = tall * (1 - 0.35 * Math.abs(side)) * random(0.8, 1.1);
        blade(
          x + side * spread * 0.22,
          groundAt(x) + random(5, 9),
          height,
          side * spread + random(-2, 2),
          1.7 + tall * 0.075,
          pick(greens),
          here(x),
        );
      }
    };

    plants.tufts.forEach((item) => tuft(...item));
    plants.stones.forEach((item) => stone({ ...item, y: groundAt(item.x) + item.sink }));
    plants.daisies.forEach(daisy);
    // Short grass in front holds everything to the ground.
    for (let x = -3; x < half.width; x += 2.1) {
      if (random() < 0.24) continue;
      const y = groundAt(x) + random(9, 15);
      blade(
        x + random(-1, 1),
        y,
        random(5, 10),
        random(-4, 4),
        random(1.3, 2.3),
        pick(greens),
        here(x) * random(0.8, 1),
      );
    }
  };

  const effect = Skia.RuntimeEffect.Make(light);
  const banks = {
    left: {
      plants: {
        daisies: [
          { lean: -2, size: 15, tall: 24, x: 11 },
          { lean: 3, size: 16.5, tall: 31, x: 27 },
          { lean: 4, size: 13.5, tall: 19, x: 42 },
          { lean: 2, size: 10, tall: 14, x: 131 },
        ],
        stones: [
          { height: 9, sink: 11, source: [1166, 566, 170, 40], width: 25, x: 58 },
          { height: 5.5, sink: 12, source: [1312, 500, 150, 38], width: 14, x: 81 },
        ],
        tufts: [
          [3, 5, 36, 13],
          [19, 4, 25, 12],
          [48, 6, 27, 17],
          [92, 4, 13, 9],
          [126, 4, 12, 8],
          [168, 4, 11, 9],
          [205, 3, 12, 8],
          [246, 3, 11, 7],
        ],
      },
      seed: 7,
    },
    right: {
      mirrored: true,
      plants: {
        daisies: [
          { lean: 2, size: 16, tall: 29, x: 16 },
          { lean: 5, size: 14, tall: 20, x: 34 },
          { lean: -1, size: 10.5, tall: 15, x: 96 },
          { lean: 3, size: 9, tall: 11.5, x: 105 },
        ],
        stones: [{ height: 10, sink: 11, source: [1312, 500, 150, 38], width: 27, x: 50 }],
        tufts: [
          [6, 6, 38, 16],
          [28, 4, 24, 13],
          [44, 5, 21, 15],
          [90, 4, 14, 10],
          [118, 3, 12, 8],
          [152, 4, 11, 9],
          [190, 3, 12, 8],
          [232, 3, 11, 8],
        ],
      },
      seed: 23,
    },
  };
  for (const [side, bank] of Object.entries(banks)) {
    const width = half.width * pixels;
    const height = half.height * pixels;
    const sketch = Skia.Surface.Make(width, height);
    const canvas = sketch.getCanvas();
    if (bank.mirrored) {
      canvas.translate(width, 0);
      canvas.scale(-1, 1);
    }
    canvas.scale(pixels, pixels);
    draw(canvas, bank);
    const drawn = sketch.makeImageSnapshot();
    for (const [name, share] of Object.entries(lights)) {
      const surface = Skia.Surface.Make(width, height);
      const lit = Skia.Paint();
      // Clamp to nothing outside, linear, no mipmaps.
      lit.setShader(effect.makeShaderWithChildren(share, [drawn.makeShaderOptions(3, 3, 1, 0)]));
      surface.getCanvas().drawRect(Skia.XYWHRect(0, 0, width, height), lit);
      const file = `bank-${side}-${name}.webp`;
      saveWebp(surface, `assets/mochi/${file}`);
    }
  }
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
