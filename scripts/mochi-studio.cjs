/* global __dirname */
// Runs the app's own Mochi and river code in Node, with the web build of Skia.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const babel = require('@babel/core');

const root = path.resolve(__dirname, '..');
const components = path.join(root, 'src/modules/hydration/components');

for (const extension of ['.ts', '.tsx']) {
  Module._extensions[extension] = (module, filename) =>
    module._compile(
      babel.transformSync(fs.readFileSync(filename, 'utf8'), {
        babelrc: false,
        configFile: false,
        filename,
        plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
        presets: [
          [
            require.resolve('@babel/preset-typescript'),
            { allExtensions: true, isTSX: filename.endsWith('x') },
          ],
        ],
      }).code,
      filename,
    );
}

// The rig only needs to be read at one moment, so an animation is a plain list of steps.
const curves = {
  back: (s) => (t) => t * t * ((s + 1) * t - s),
  cubic: (t) => t ** 3,
  in: (curve) => curve,
  inOut: (curve) => (t) => (t < 0.5 ? curve(2 * t) / 2 : 1 - curve(2 * (1 - t)) / 2),
  out: (curve) => (t) => 1 - curve(1 - t),
  quad: (t) => t * t,
  sin: (t) => 1 - Math.cos((t * Math.PI) / 2),
};
const reanimated = {
  Easing: new Proxy(curves, { get: (known, name) => known[name] ?? ((t) => t) }),
  cancelAnimation: () => undefined,
  makeMutable: (initial) => ({
    value: initial,
    set(next) {
      this.value = next;
    },
  }),
  withSequence: (...steps) => steps.flat(),
  withTiming: (value, { duration, easing } = {}) => [{ duration, easing, value }],
};
const load = Module._load;
Module._load = function resolve(request, parent, isMain) {
  if (request === 'react-native-reanimated') return reanimated;
  if (request === 'react') return {};
  const local = request.startsWith('@shared/')
    ? path.join(root, 'src/shared', request.slice('@shared/'.length))
    : request;
  return load.call(this, local, parent, isMain);
};

/** Where every part of Mochi is, `at` milliseconds into a gesture. */
const getMoment = (rigs, pose, action, at) => {
  const rig = rigs.createRig();
  const resting = rigs.getPose(pose);
  rigs.perform(rig, pose, { action });
  return Object.fromEntries(
    Object.entries(rig).map(([channel, { value: steps }]) => {
      if (!Array.isArray(steps)) return [channel, steps];
      let value = resting[channel];
      let left = at;
      for (const step of steps) {
        if (left < step.duration) {
          const progress = (step.easing ?? ((t) => t))(left / step.duration);
          return [channel, value + (step.value - value) * progress];
        }
        left -= step.duration;
        value = step.value;
      }
      return [channel, value];
    }),
  );
};

const openStudio = async () => {
  const canvasKitPath = path.dirname(require.resolve('canvaskit-wasm/bin/canvaskit.js'));
  const canvasKit = await require('canvaskit-wasm/bin/canvaskit.js')({
    locateFile: (file) => path.join(canvasKitPath, file),
  });
  const { JsiSkApi } = require(
    path.join(root, 'node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'),
  );
  const Skia = JsiSkApi(canvasKit);
  const rigs = require(path.join(components, 'mochi-rig.ts'));
  const paint = (color, { alpha = 1, stroke } = {}) => {
    const next = Skia.Paint();
    next.setAntiAlias(true);
    next.setColor(Skia.Color(color));
    next.setAlphaf(alpha);
    if (stroke) {
      next.setStyle(1);
      next.setStrokeWidth(stroke);
      next.setStrokeCap(1);
      next.setStrokeJoin(1);
    }
    return next;
  };
  const shape = (d) => Skia.Path.MakeFromSVGString(d);
  return {
    Skia,
    component: (name) => require(path.join(components, name)),
    getMoment: (pose, action, at) => getMoment(rigs, pose, action, at),
    mugs: require(path.join(root, 'src/shared/components/mug-shape.ts')),
    paint,
    picture: (file) =>
      Skia.Image.MakeImageFromEncoded(
        Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(path.join(root, file)))),
      ),
    root,
    shape,
  };
};

const toWebp = `
import io, sys
from PIL import Image
image = Image.open(io.BytesIO(sys.stdin.buffer.read()))
if sys.argv[1].endswith('.jpg'): image = image.convert('RGB')
image.save(sys.argv[1], quality=86, alpha_quality=90, method=6)
`;
/** CanvasKit cannot write WebP or small JPEG files, so this needs python3 with Pillow. */
const saveWebp = (surface, file) => {
  const target = path.join(root, file);
  execFileSync('python3', ['-c', toWebp, target], {
    input: surface.makeImageSnapshot().encodeToBytes(),
  });
  console.log(`${path.basename(file)} ${Math.round(fs.statSync(target).size / 1024)} KB`);
};

const lights = {
  day: { hour: 11, night: 0 },
  dusk: { hour: 18, night: 0 },
  night: { hour: 22, night: 1 },
};
const moods = {
  hello: { action: 'nod', at: 0, pose: 'hello' },
  joy: { action: 'party', at: 900, pose: 'joy' },
  sleep: { action: 'nod', at: 0, pose: 'sleep' },
  wave: { action: 'wave', at: 700, pose: 'hello' },
};

/** The studio with the scene set up: the river, Mochi, the grass and the mugs. */
const openStage = async () => {
  const studio = await openStudio();
  const { Skia, component, getMoment, mugs, picture } = studio;
  const { createRiverArt, drawRiver } = component('river-art.ts');
  const { createMochiArt, drawMochi } = component('mochi-art.ts');
  const { getSky } = component('mochi-sky.ts');
  const box = Skia.XYWHRect;
  const surface = (width, height, pixels) => {
    const made = Skia.Surface.Make(Math.round(width * pixels), Math.round(height * pixels));
    made.getCanvas().scale(pixels, pixels);
    return made;
  };
  const art = createRiverArt(Skia, {
    art: picture('assets/mochi/river.webp'),
    mask: picture('assets/mochi/river-mask.webp'),
    sky: picture('assets/mochi/river-sky.webp'),
  });
  const river = (canvas, light, { height, left, scale, top, width }) =>
    canvas.drawPicture(
      drawRiver(
        Skia,
        art,
        { left, scale, top },
        {
          dim: 1,
          height,
          ripple: { at: -1, x: 0, y: 0 },
          sky: getSky(new Date(2026, 5, 1, lights[light].hour)),
          time: 20,
          veil: null,
          veilHeight: 0,
          width,
        },
      ),
    );
  const mochi = (canvas, { action, at, pose }, night, pixels) => {
    if (night) {
      const moonlight = Skia.Paint();
      moonlight.setColorFilter(
        Skia.ColorFilter.MakeMatrix([
          ...[0.62, 0, 0, 0, 0],
          ...[0, 0.69, 0, 0, 0],
          ...[0, 0, 0.9, 0, 0],
          ...[0, 0, 0, 1, 0],
        ]),
      );
      canvas.saveLayer(moonlight);
    }
    drawMochi(canvas, createMochiArt(Skia, pixels * 1.5), getMoment(pose, action, at), {
      cup: mugs.getMugShape(250),
      gazeX: 0,
      gazeY: 0,
      lying: false,
      now: 1000 + at,
      sleeping: pose === 'sleep',
    });
    if (night) canvas.restore();
  };
  /** The grass at both sides, each `half` wide, on a strip of `width`. */
  const bank = (canvas, light, width, half) => {
    const height = (half * 84) / 300;
    for (const side of ['left', 'right'])
      canvas.drawImageRectOptions(
        picture(`assets/mochi/bank-${side}-${light}.webp`),
        box(0, 0, 900, 252),
        box(side === 'left' ? 0 : width - half, 0, half, height),
        1,
        1,
      );
  };
  /** The mugs of the app as Android vectors, by kind. */
  const mugVectors = () =>
    Object.fromEntries(
      [250, 500, 750, 1000].map((amount) => {
        const mug = mugs.getMugShape(amount);
        const paths = mugs.getMugPaths(mug);
        const rim = mug.top * 0.23;
        const width = mugs.getMugWidth(mug);
        const height = mug.height + rim + 9;
        const line = (d, color, size) =>
          `<path android:pathData="${d}" android:strokeColor="${color}" android:strokeWidth="${size}" android:strokeLineCap="round" android:strokeLineJoin="round" />`;
        const fill = (d, color) => `<path android:pathData="${d}" android:fillColor="${color}" />`;
        const ellipse = (x, y, top = 0) =>
          `M${-x} ${top} a${x} ${y} 0 1 0 ${2 * x} 0 a${x} ${y} 0 1 0 ${-2 * x} 0Z`;
        const parts = [
          ...(mug.handle
            ? [line(paths.handle, '#50382D', 10), line(paths.handle, '#86A4C2', 5)]
            : []),
          fill(paths.body, '#527EAA'),
          line(paths.body, '#50382D', 3),
          line(paths.shine, '#8DB4CE', 5),
          line(paths.wave, '#FFF4DB', 4),
          fill(ellipse(mug.top, rim), '#FFF4DB'),
          line(ellipse(mug.top, rim), '#50382D', 3),
          fill(ellipse(mug.top * 0.78, rim * 0.6, 1), '#79C1D6'),
        ];
        return [
          mug.kind,
          `<?xml version="1.0" encoding="utf-8"?>
<!-- Drawn by scripts/render-widget-art.cjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${(width * 0.6).toFixed(1)}dp" android:height="${(height * 0.6).toFixed(1)}dp"
    android:viewportWidth="${width}" android:viewportHeight="${height.toFixed(2)}">
    <group android:translateX="${mug.top + 4}" android:translateY="${(rim + 4).toFixed(2)}">
        ${parts.join('\n        ')}
    </group>
</vector>
`,
        ];
      }),
    );
  return { ...studio, bank, box, mochi, mugVectors, river, surface };
};

module.exports = { lights, moods, openStage, openStudio, saveWebp };
