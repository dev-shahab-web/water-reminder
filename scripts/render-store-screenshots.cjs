// Sets real app captures on Mochi's river for the Play Store, and makes the small copies that
// the website shows. The captures themselves are never retouched.
// Run it after taking new captures: node scripts/render-store-screenshots.cjs
// To redo only some of them, name them: node scripts/render-store-screenshots.cjs 06-insights
const fs = require('node:fs');
const path = require('node:path');
const { openStage, saveWebp } = require('./mochi-studio.cjs');

const listing = 'docs/store/phone-play-listing-2026-12-31';
const width = 1080;
const height = 1920;
const shots = [
  ['01-today', 'day', 'Drink water', 'with Mochi'],
  ['02-goal', 'day', 'Every sip makes', 'Mochi happy'],
  ['03-widget', 'day', 'Mochi on your', 'home screen'],
  ['04-reminders', 'dusk', 'Gentle reminders,', 'never pressure'],
  ['05-history', 'dusk', 'Look back', 'at any day'],
  ['06-insights', 'dusk', 'See your good', 'days add up'],
  ['07-night', 'night', 'The river follows', 'your clock'],
  ['08-privacy', 'night', 'Private', 'by default'],
];

const only = process.argv.slice(2);
const wanted = (name) => only.length === 0 || only.includes(name);

const main = async () => {
  const { Skia, bank, box, paint, picture, river, root, surface } = await openStage();
  fs.mkdirSync(path.join(root, listing, 'upload'), { recursive: true });
  const bold = Skia.Typeface.MakeFreeTypeFaceFromData(
    Skia.Data.fromBytes(
      new Uint8Array(fs.readFileSync(path.join(root, 'assets/fonts/WR-Rounded-Bold.ttf'))),
    ),
  );
  const heading = Skia.Font(bold, 84);
  const waters = {};
  for (const light of new Set(shots.filter(([name]) => wanted(name)).map(([, light]) => light))) {
    // The river is soft behind the phone, so half the size is enough.
    const water = surface(width / 2, height / 2, 1);
    river(water.getCanvas(), light, {
      height: height / 2,
      left: 330,
      scale: height / 2 / 1024,
      top: 0,
      width: width / 2,
    });
    waters[light] = water.makeImageSnapshot();
  }

  for (const [name, light, ...lines] of shots) {
    if (!wanted(name)) continue;
    const made = surface(width, height, 1);
    const canvas = made.getCanvas();
    canvas.drawImageRectOptions(
      waters[light],
      box(0, 0, width / 2, height / 2),
      box(0, 0, width, height),
      1,
      1,
    );
    const widths = lines.map((line) => heading.getTextWidth(line));
    const panel = Math.max(...widths) + 120;
    canvas.drawRRect(
      Skia.RRectXY(box((width - panel) / 2, 84, panel, 276), 64, 64),
      paint(light === 'night' ? '#2c3c32' : '#fff8e8'),
    );
    lines.forEach((line, index) =>
      canvas.drawText(
        line,
        (width - widths[index]) / 2,
        202 + index * 100,
        paint(light === 'night' ? '#fff0cd' : '#233f2d'),
        heading,
      ),
    );

    const capture = picture(`${listing}/raw/${name}.png`);
    const phone = box(214, 426, 652, (652 * capture.height()) / capture.width());
    canvas.drawRRect(
      Skia.RRectXY(box(phone.x - 16, phone.y - 16, phone.width + 32, phone.height + 32), 72, 72),
      paint('#1c2a21'),
    );
    canvas.save();
    canvas.clipRRect(Skia.RRectXY(phone, 56, 56), 1, true);
    canvas.drawImageRectOptions(capture, box(0, 0, capture.width(), capture.height()), phone, 1, 1);
    canvas.restore();
    // The phone stands in the grass. Its picture stays clear of it.
    canvas.save();
    canvas.translate(0, height - 62);
    canvas.scale(1, 0.8);
    bank(canvas, light, width, 600);
    canvas.restore();
    saveWebp(made, `${listing}/upload/${name}.jpg`);
  }

  for (const [page, name] of [
    ['today', '01-today'],
    ['history', '05-history'],
    ['insights', '06-insights'],
  ]) {
    if (!wanted(name)) continue;
    const capture = picture(`${listing}/raw/${name}.png`);
    const small = surface(540, (540 * capture.height()) / capture.width(), 1);
    small
      .getCanvas()
      .drawImageRectOptions(
        capture,
        box(0, 0, capture.width(), capture.height()),
        box(0, 0, 540, (540 * capture.height()) / capture.width()),
        1,
        1,
      );
    saveWebp(small, `docs/assets/screen-${page}.webp`);
  }
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
