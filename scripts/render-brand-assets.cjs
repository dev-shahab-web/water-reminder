// Draws the "First sip" app icon with the app's own Mochi, using the web build of Skia.
// Run it after changing Mochi's looks: node scripts/render-brand-assets.cjs
const fs = require('node:fs');
const path = require('node:path');
const { openStudio, saveWebp } = require('./mochi-studio.cjs');

const main = async () => {
  const { Skia, component, getMoment, mugs, paint, root, shape } = await openStudio();
  const { createMochiArt, drawMochi } = component('mochi-art.ts');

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
    const state = getMoment('hello', 'drink', at);
    canvas.save();
    canvas.translate(36 - 120 * scale, 35 - 88 * scale);
    canvas.scale(scale, scale);
    drawMochi(
      canvas,
      createMochiArt(Skia, scale * pixels * 2),
      { ...state, gulp: 0 },
      {
        cup: mugs.getMugShape(500),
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

  const draw = (size, { adaptive = false, inset = 0, layers, round = false }) => {
    const surface = Skia.Surface.Make(size, size);
    const canvas = surface.getCanvas();
    const pixels = (size * (1 - inset * 2)) / (adaptive ? 108 : 72);
    canvas.translate(size * inset, size * inset);
    canvas.scale(pixels, pixels);
    if (adaptive) canvas.translate(18, 18);
    if (round) canvas.clipRRect(Skia.RRectXY(Skia.XYWHRect(0, 0, 72, 72), 36, 36), 1, true);
    layers.forEach((layer) => layer(canvas, pixels));
    return surface;
  };
  const render = (files, size, options) => {
    const image = draw(size, options).makeImageSnapshot().encodeToBytes();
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
  render([`${app}/widget-icon.png`], 512, { layers: picture, round: true });
  render(`${app}/favicon.png`, 64, { layers: picture, round: true });
  render('assets/branding/store/play-store-icon.png', 512, { layers: picture });
  // Inside the app every screen density loads just the size it shows.
  for (const [name, size] of [
    ['brand-mark', 112],
    ['opening-icon', 192],
  ])
    for (const density of [1, 2, 3, 4])
      saveWebp(
        draw(size * density, { layers: picture, round: true }),
        `assets/mochi/${name}${density === 1 ? '' : `@${density}x`}.webp`,
      );
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
