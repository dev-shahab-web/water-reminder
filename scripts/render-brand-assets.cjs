/* global __dirname */
// Draws the "First sip" app icon with the app's own Mochi, using the web build of Skia.
// Run it after changing Mochi's looks: node scripts/render-brand-assets.cjs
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

const main = async () => {
  const canvasKitPath = path.dirname(require.resolve('canvaskit-wasm/bin/canvaskit.js'));
  const canvasKit = await require('canvaskit-wasm/bin/canvaskit.js')({
    locateFile: (file) => path.join(canvasKitPath, file),
  });
  const { JsiSkApi } = require(
    path.join(root, 'node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'),
  );
  const Skia = JsiSkApi(canvasKit);
  const { createMochiArt, drawMochi } = require(path.join(components, 'mochi-art.ts'));
  const { createRig, getPose, perform } = require(path.join(components, 'mochi-rig.ts'));
  const { getMugShape } = require(path.join(root, 'src/shared/components/mug-shape.ts'));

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

  // Everything is drawn on the 72 units a launcher shows, inside a 108 unit adaptive icon.
  const background = (canvas) => {
    const water = paint('#ffffff');
    water.setShader(
      Skia.Shader.MakeLinearGradient(
        { x: 0, y: 0 },
        { x: 0, y: 72 },
        [Skia.Color('#2f94a6'), Skia.Color('#176176')],
        null,
        0,
      ),
    );
    canvas.drawRect(Skia.XYWHRect(-18, -18, 108, 108), water);
    for (const [radius, color, alpha] of [
      [45, '#7fd0d6', 0.16],
      [34, '#a9e4e3', 0.2],
    ]) {
      canvas.drawOval(
        Skia.XYWHRect(36 - radius, 37 - radius, radius * 2, radius * 2),
        paint(color, { alpha, stroke: 5 }),
      );
    }
  };
  /** Mochi, one and a half seconds into a drink. */
  const mochi = (canvas, pixels) => {
    const at = 1500;
    const scale = 0.33;
    const rig = createRig();
    const resting = getPose('hello');
    perform(rig, 'hello', { action: 'drink' });
    const state = Object.fromEntries(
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
    canvas.save();
    canvas.translate(36 - 120 * scale, 35 - 88 * scale);
    canvas.scale(scale, scale);
    drawMochi(
      canvas,
      createMochiArt(Skia, scale * pixels * 2),
      { ...state, gulp: 0 },
      {
        cup: getMugShape(500),
        gazeX: 0,
        gazeY: 0,
        lying: false,
        now: 1000 + at,
        sleeping: false,
      },
    );
    canvas.restore();
  };
  /** One flat color for themed icons: the face behind a mug. */
  const silhouette = (canvas) => {
    const ink = paint('#ffffff');
    canvas.saveLayer();
    canvas.save();
    canvas.translate(9.5, 3);
    canvas.scale(2.2, 2.2);
    const head = shape(
      'M12 4.2C16.6 4.2 20.4 7.6 20.8 12C21.2 16.8 17.2 20 12 20C6.8 20 2.8 16.8 3.2 12C3.6 7.6 7.4 4.2 12 4.2ZM7.1 11.6a1.35 1.55 0 1 0 2.7 0a1.35 1.55 0 1 0-2.7 0ZM14.2 11.6a1.35 1.55 0 1 0 2.7 0a1.35 1.55 0 1 0-2.7 0Z',
    );
    canvas.drawPath(head, ink);
    canvas.drawPath(
      shape(
        'M1.4 9a2.5 2.5 0 0 1 4.3-1.7Q4 9 3.3 11.3A2.5 2.5 0 0 1 1.4 9ZM22.6 9a2.5 2.5 0 0 0-4.3-1.7Q20 9 20.7 11.3A2.5 2.5 0 0 0 22.6 9Z',
      ),
      ink,
    );
    canvas.restore();
    const clear = (stroke) => {
      const eraser = paint('#000000', { stroke });
      eraser.setBlendMode(8); // DstOut
      return eraser;
    };
    canvas.translate(0, 2);
    const mug = shape(
      'M23 36H49V49Q49 57 41 57H31Q23 57 23 49ZM49 40H52.5Q57 40 57 44.5T52.5 49H49',
    );
    canvas.drawPath(mug, clear(6));
    canvas.drawPath(shape('M23 36H49V49Q49 57 41 57H31Q23 57 23 49Z'), ink);
    canvas.drawPath(shape('M49 40H52.5Q57 40 57 44.5T52.5 49H49'), paint('#ffffff', { stroke: 3 }));
    canvas.drawPath(shape('M28 45Q32 41 36 45T44 45'), clear(2.4));
    canvas.restore();
  };

  const render = (files, size, { adaptive = false, inset = 0, layers, round = false }) => {
    const surface = Skia.Surface.Make(size, size);
    const canvas = surface.getCanvas();
    const pixels = (size * (1 - inset * 2)) / (adaptive ? 108 : 72);
    canvas.translate(size * inset, size * inset);
    canvas.scale(pixels, pixels);
    if (adaptive) canvas.translate(18, 18);
    if (round) canvas.clipRRect(Skia.RRectXY(Skia.XYWHRect(0, 0, 72, 72), 36, 36), 1, true);
    layers.forEach((layer) => layer(canvas, pixels));
    const image = surface.makeImageSnapshot().encodeToBytes();
    for (const file of [files].flat()) {
      fs.writeFileSync(path.join(root, file), image);
      console.log(`${file} ${Math.round(image.length / 1024)} KB`);
    }
  };
  const picture = [background, mochi];
  const app = 'assets/branding/app';
  render(`${app}/icon.png`, 1024, { layers: picture });
  render(`${app}/adaptive-icon-background.png`, 432, { adaptive: true, layers: [background] });
  render(`${app}/adaptive-icon-foreground.png`, 432, { adaptive: true, layers: [mochi] });
  render(`${app}/monochrome-icon.png`, 432, { adaptive: true, layers: [silhouette] });
  render(`${app}/splash-icon.png`, 1024, { layers: picture, round: true });
  render(
    [
      `${app}/widget-icon.png`,
      'plugins/water-reminder-widget/android/res/drawable/water_reminder_widget_mark.png',
    ],
    512,
    { layers: picture, round: true },
  );
  render(`${app}/favicon.png`, 64, { layers: picture, round: true });
  render('assets/branding/store/play-store-icon.png', 512, { layers: picture });
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
