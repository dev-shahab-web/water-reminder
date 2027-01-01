// Draws the pictures of the home screen widget: the river at three times of day, Mochi in four
// moods, the grass between the river and the numbers, and the mugs on the buttons.
// Run it after changing Mochi, the river or the bank: node scripts/render-widget-art.cjs
const fs = require('node:fs');
const path = require('node:path');
const { lights, moods, openStage, saveWebp } = require('./mochi-studio.cjs');

const res = 'plugins/water-reminder-widget/android/res';

const main = async () => {
  const { Skia, bank, box, mochi, mugVectors, picture, river, root, surface } = await openStage();
  fs.mkdirSync(path.join(root, res, 'drawable-nodpi'), { recursive: true });
  const save = (surface, name) => saveWebp(surface, `${res}/drawable-nodpi/widget_${name}.webp`);

  for (const [light, { night }] of Object.entries(lights)) {
    const scene = surface(1080, 720, 1);
    river(scene.getCanvas(), light, {
      height: 720,
      left: 170,
      scale: 1080 / 1290,
      top: 140,
      width: 1080,
    });
    save(scene, `river_${light}`);

    // The grass runs out before the last sixth of the bank, so the widget leaves that part out.
    // The third strip stops at solid ground, for a river that fills the whole widget.
    for (const [size, width, half, end] of [
      ['wide', 350, 250, 72],
      ['small', 170, 150, 72],
      ['edge', 350, 224, 50],
    ]) {
      const strip = surface(width, (half * end) / 300, 3);
      bank(strip.getCanvas(), light, width, half);
      save(strip, `bank_${size}_${light}`);
    }

    if (light === 'dusk') continue;
    for (const [name, mood] of Object.entries(moods)) {
      const portrait = surface(276, 276, 1.65);
      portrait.getCanvas().translate(8, 30);
      mochi(portrait.getCanvas(), mood, night, 1.65);
      save(portrait, `mochi_${name}_${light}`);
    }
  }

  // For the widget list of Android 11 and older, which can only show one picture.
  const preview = surface(170, 170, 3);
  const canvas = preview.getCanvas();
  const page = Skia.RRectXY(box(0, 0, 170, 170), 24, 24);
  canvas.clipRRect(page, 1, true);
  canvas.drawImageRectOptions(
    picture(`${res}/drawable-nodpi/widget_river_day.webp`),
    box(90, 0, 900, 720),
    box(0, 0, 170, 136),
    1,
    1,
  );
  const paper = Skia.Paint();
  paper.setColor(Skia.Color('#fff4df'));
  canvas.save();
  canvas.translate(27, 8);
  canvas.scale(0.48, 0.48);
  mochi(canvas, moods.hello, 0, 1.44);
  canvas.restore();
  canvas.drawRect(box(0, 125, 170, 45), paper);
  canvas.translate(0, 101);
  bank(canvas, 'day', 170, 150);
  save(preview, 'preview');

  for (const [kind, vector] of Object.entries(mugVectors()))
    fs.writeFileSync(path.join(root, res, `drawable/widget_mug_${kind}.xml`), vector);
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
