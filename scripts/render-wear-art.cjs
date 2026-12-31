// Draws the pictures of the watch app and its tile: the river at three times of day, the grass,
// Mochi in four moods, the mugs and the launcher icon.
// Run it after changing Mochi, the river or the bank: node scripts/render-wear-art.cjs
const fs = require('node:fs');
const path = require('node:path');
const { lights, moods, openStage, saveWebp } = require('./mochi-studio.cjs');

const res = 'wear/src/main/res';

const main = async () => {
  const { bank, box, mochi, mugVectors, picture, river, root, surface } = await openStage();
  for (const folder of ['drawable', 'drawable-nodpi', 'mipmap-nodpi'])
    fs.mkdirSync(path.join(root, res, folder), { recursive: true });
  const save = (made, name) => saveWebp(made, `${res}/drawable-nodpi/${name}.webp`);

  for (const [light, { night }] of Object.entries(lights)) {
    const scene = surface(480, 300, 1);
    river(scene.getCanvas(), light, {
      height: 300,
      left: 170,
      scale: 480 / 1290,
      top: 190,
      width: 480,
    });
    save(scene, `watch_river_${light}`);

    const grass = surface(225, 40, 2);
    bank(grass.getCanvas(), light, 225, 168);
    save(grass, `watch_bank_${light}`);

    if (light === 'dusk') continue;
    for (const [name, mood] of Object.entries(moods)) {
      const portrait = surface(276, 276, 0.8);
      portrait.getCanvas().translate(8, 30);
      mochi(portrait.getCanvas(), mood, night, 0.8);
      save(portrait, `watch_mochi_${name}_${light}`);
    }
  }

  for (const [kind, vector] of Object.entries(mugVectors()))
    fs.writeFileSync(path.join(root, res, `drawable/watch_mug_${kind}.xml`), vector);

  // The phone's icon, at the size of the largest watch launcher.
  for (const layer of ['background', 'foreground']) {
    const icon = surface(216, 216, 1);
    icon
      .getCanvas()
      .drawImageRectOptions(
        picture(`assets/branding/app/adaptive-icon-${layer}.png`),
        box(0, 0, 432, 432),
        box(0, 0, 216, 216),
        1,
        1,
      );
    saveWebp(icon, `${res}/mipmap-nodpi/ic_launcher_${layer}.webp`);
  }
  const head = fs.readFileSync(
    path.join(
      root,
      'plugins/water-reminder-notifications/android/res/drawable/notification_mochi.xml',
    ),
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, res, 'drawable/ic_mochi_mono.xml'),
    head.replace(
      /<!--.*?-->/,
      "<!-- Mochi's head, as in the phone's status bar. The watch face tints it. -->",
    ),
  );
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
