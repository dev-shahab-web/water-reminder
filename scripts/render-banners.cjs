// Draws the Play Store feature graphic, the GitHub banner and the website's pictures with the
// app's own river and Mochi. Run it after changing either: node scripts/render-banners.cjs
const fs = require('node:fs');
const path = require('node:path');
const { moods, openStage, saveWebp } = require('./mochi-studio.cjs');

const main = async () => {
  const { Skia, bank, mochi, mugVectors, paint, river, root, surface } = await openStage();
  const face = (file) =>
    Skia.Typeface.MakeFreeTypeFaceFromData(
      Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(path.join(root, 'assets/fonts', file)))),
    );
  const bold = face('WR-Rounded-Bold.ttf');
  const semibold = face('WR-Rounded-Semibold.ttf');
  const savePng = (made, file) => {
    const image = made.makeImageSnapshot().encodeToBytes();
    fs.writeFileSync(path.join(root, file), image);
    console.log(`${file} ${Math.round(image.length / 1024)} KB`);
  };
  /** A wide river with Mochi on the bank and grass along the lower edge. */
  const scene = (canvas, light, { bankHalf, height, mochiAt, mochiSize, mood, view, width }) => {
    const night = light === 'night' ? 1 : 0;
    river(canvas, light, { height, width, ...view });
    canvas.save();
    canvas.translate(mochiAt.x, mochiAt.y);
    canvas.scale(mochiSize / 240, mochiSize / 240);
    mochi(canvas, moods[mood], night, mochiSize / 240);
    canvas.restore();
    // Only the solid part of the grass: a banner ends at its edge.
    canvas.save();
    canvas.translate(0, height - (bankHalf * 47) / 300);
    bank(canvas, light, width, bankHalf);
    canvas.restore();
  };
  const banner = (width, height, { lines, panel, small, title, x, y, ...view }) => {
    const made = surface(width, height, 1);
    const canvas = made.getCanvas();
    scene(canvas, 'day', { height, width, ...view });
    const box = Skia.XYWHRect(x, y, panel.width, panel.height);
    canvas.drawRRect(Skia.RRectXY(box, panel.radius, panel.radius), paint('#fff8e8'));
    const inset = x + panel.inset;
    const heading = Skia.Font(bold, title.size);
    canvas.drawText('Water Reminder', inset, y + title.at, paint('#233f2d'), heading);
    lines.forEach((line, index) =>
      canvas.drawText(
        line,
        inset,
        y + small.at + index * small.step,
        paint('#4b5f45'),
        Skia.Font(semibold, small.size),
      ),
    );
    return made;
  };

  savePng(
    banner(1024, 500, {
      bankHalf: 560,
      lines: ['Drink water with Mochi,', 'one calm sip at a time.'],
      mochiAt: { x: 60, y: 118 },
      mochiSize: 340,
      mood: 'wave',
      panel: { height: 214, inset: 40, radius: 40, width: 540 },
      small: { at: 142, size: 33, step: 42 },
      title: { at: 82, size: 60 },
      view: { left: 120, scale: 1024 / 1300, top: 300 },
      x: 436,
      y: 128,
    }),
    'assets/branding/store/feature-graphic.png',
  );
  const github = banner(1280, 640, {
    bankHalf: 700,
    lines: ['Drink water with Mochi,', 'one calm sip at a time.'],
    mochiAt: { x: 90, y: 150 },
    mochiSize: 430,
    mood: 'wave',
    panel: { height: 262, inset: 50, radius: 50, width: 666 },
    small: { at: 172, size: 40, step: 52 },
    title: { at: 100, size: 73 },
    view: { left: 120, scale: 1280 / 1300, top: 290 },
    x: 554,
    y: 168,
  });
  savePng(github, 'assets/branding/github/github-banner.png');

  fs.mkdirSync(path.join(root, 'docs/assets'), { recursive: true });
  saveWebp(github, 'docs/assets/share.jpg');
  const names = {
    fillColor: 'fill',
    pathData: 'd',
    strokeColor: 'stroke',
    strokeWidth: 'stroke-width',
  };
  for (const [kind, vector] of Object.entries(mugVectors())) {
    const [, width, height] = vector.match(
      /viewportWidth="([\d.]+)" android:viewportHeight="([\d.]+)"/,
    );
    const [, x, y] = vector.match(/translateX="([\d.]+)" android:translateY="([\d.]+)"/);
    const paths = vector.match(/<path [^>]+>/g).map((drawn) =>
      drawn
        .replace(/ android:strokeLine\w+="round"/g, '')
        .replace(/android:(\w+)/g, (_, name) => names[name])
        .replace(/^<path(?!.* fill=)/, '<path fill="none"'),
    );
    fs.writeFileSync(
      path.join(root, `docs/assets/mug-${kind}.svg`),
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><g transform="translate(${x} ${y})" stroke-linecap="round" stroke-linejoin="round">${paths.join('')}</g></svg>\n`,
    );
  }

  // The large rivers take a minute or two: --banners leaves them alone.
  if (process.argv.includes('--banners')) return;
  // The website follows the river through a day: morning, dusk, night.
  for (const light of ['day', 'dusk', 'night']) {
    const water = surface(1920, 1080, 1);
    river(water.getCanvas(), light, {
      height: 1080,
      left: 0,
      scale: 1920 / 1536,
      top: 0,
      width: 1920,
    });
    saveWebp(water, `docs/assets/river-${light}.webp`);
    const grass = surface(1600, 252, 1);
    grass.getCanvas().scale(3, 3);
    bank(grass.getCanvas(), light, 1600 / 3, 300);
    saveWebp(grass, `docs/assets/grass-${light}.webp`);
  }
  for (const [name, night] of [
    ['wave', 0],
    ['joy', 0],
    ['hello', 0],
    ['sleep', 1],
  ]) {
    const portrait = surface(276, 276, 2.6);
    portrait.getCanvas().translate(8, 30);
    mochi(portrait.getCanvas(), moods[name], night, 2.6);
    saveWebp(portrait, `docs/assets/mochi-${name}.webp`);
  }
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
