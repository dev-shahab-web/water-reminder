const { test } = require('node:test');
const { Buffer } = require('node:buffer');
const assert = require('node:assert/strict');
const { assertSharedEngine, engineSignature } = require('./verify-android-release.cjs');
const { assertIntegrity } = require('./verify-android-release.cjs');
const { verifyGeneratedSources } = require('./verify-android-release.cjs');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('rejects stale generated Kotlin even when the template contains the fix', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'water-release-test-'));
  try {
    fs.writeFileSync(
      path.join(directory, 'app.json'),
      JSON.stringify({
        expo: { version: '2.0.2', android: { package: 'com.example.water', versionCode: 8 } },
      }),
    );
    const templates = path.join(directory, 'plugins/water-reminder-widget/android/java');
    const generated = path.join(directory, 'android/app/src/main/java/com/example/water/widgets');
    fs.mkdirSync(templates, { recursive: true });
    fs.mkdirSync(generated, { recursive: true });
    fs.writeFileSync(
      path.join(templates, 'WidgetDatabase.kt'),
      'package __PACKAGE__.widgets\n// new engine',
    );
    fs.writeFileSync(
      path.join(generated, 'WidgetDatabase.kt'),
      'package com.example.water.widgets\n// stale',
    );
    assert.throws(() => verifyGeneratedSources(directory), /Generated WidgetDatabase.kt is stale/);
  } finally {
    fs.rmSync(directory, { recursive: true });
  }
});

test('never accepts a validation clone as a production release', () => {
  const expected = {
    applicationId: 'com.shahab.waterreminder',
    version: '2.0.2',
    versionCode: 8,
    sourceSha256: 'current',
  };
  assert.throws(
    () =>
      assertIntegrity(
        { ...expected, applicationId: expected.applicationId + '.syncvalidation' },
        expected,
        'clone.apk',
      ),
    /fingerprint\/version/,
  );
});

test('rejects same-version artifacts built from different sources', () => {
  const expected = { version: '2.0.2', versionCode: 8, sourceSha256: 'current' };
  assert.throws(
    () => assertIntegrity({ ...expected, sourceSha256: 'old' }, expected, 'old.aab'),
    /fingerprint/,
  );
});
test('rejects a reused version code and accepts matching build metadata', () => {
  const expected = { version: '2.0.2', versionCode: 8, sourceSha256: 'current' };
  assert.throws(
    () => assertIntegrity({ ...expected, versionCode: 7 }, expected, 'old.aab'),
    /version/,
  );
  assert.doesNotThrow(() => assertIntegrity({ ...expected }, expected, 'new.aab'));
});

test('rejects the old Android SQLite release instead of accepting its version number', () => {
  assert.throws(
    () => assertSharedEngine(Buffer.from('SQLiteDatabase.openDatabase'), 'old.aab'),
    /shared Expo SQLite adapter missing/,
  );
});
test('accepts the shared-engine compiled marker in release DEX', () => {
  assert.doesNotThrow(() =>
    assertSharedEngine(Buffer.from(`dex\0${engineSignature}\0`), 'new.aab'),
  );
});
test('does not confuse Expo default busy timeout with the widget adapter', () => {
  assert.throws(
    () => assertSharedEngine(Buffer.from('PRAGMA busy_timeout=0;'), 'old.apk'),
    /stale artifact/,
  );
});

test('a clean project gets every notification resource that any plugin uses', async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'notification-art-'));
  const plugins = path.join(path.dirname(require.resolve('../package.json')), 'plugins');
  try {
    const config =
      require('../plugins/water-reminder-notifications/withWaterReminderNotifications')({
        android: { package: 'com.example.water' },
        name: 'Water',
        slug: 'water',
      });
    await config.mods.android.dangerous({
      ...config,
      modRequest: {
        modName: 'dangerous',
        nextMod: async (mod) => mod,
        platform: 'android',
        platformProjectRoot: project,
        projectRoot: project,
      },
      modResults: {},
    });

    const res = path.join(project, 'app/src/main/res');
    const available = new Set();
    for (const folder of fs.readdirSync(res))
      for (const file of fs.readdirSync(path.join(res, folder))) {
        if (!folder.startsWith('values')) available.add(file.split('.')[0]);
        else
          for (const [, name] of fs
            .readFileSync(path.join(res, folder, file), 'utf8')
            .matchAll(/name="(\w+)"/g))
            available.add(name);
      }

    const used = new Set();
    for (const file of fs.readdirSync(plugins, { recursive: true }))
      if (/\.(kt|xml)$/.test(file))
        for (const [, name] of fs
          .readFileSync(path.join(plugins, file), 'utf8')
          .matchAll(
            /(?:R\.(?:drawable|layout|color)\.|@(?:drawable|layout|color)\/)(notification_\w+)/g,
          ))
          used.add(name);

    assert.ok(used.has('notification_mochi'));
    assert.deepEqual(
      [...used].filter((name) => !available.has(name)),
      [],
    );
  } finally {
    fs.rmSync(project, { force: true, recursive: true });
  }
});

test('the home screen widget brings every picture, shape and color it uses', () => {
  const plugin = path.join(
    path.dirname(require.resolve('../package.json')),
    'plugins/water-reminder-widget/android',
  );
  const files = fs
    .readdirSync(plugin, { recursive: true })
    .map((file) => path.join(plugin, file))
    .filter((file) => fs.statSync(file).isFile());
  const available = new Set(files.map((file) => path.basename(file).split('.')[0]));
  const used = new Set();
  for (const file of files.filter((name) => /\.(kt|xml)$/.test(name))) {
    const source = fs.readFileSync(file, 'utf8');
    if (path.basename(path.dirname(file)).startsWith('values'))
      for (const [, name] of source.matchAll(/name="(\w+)"/g)) available.add(name);
    for (const [, name] of source.matchAll(
      /(?:(?<!android\.)R\.(?:drawable|layout|color)\.|@(?:drawable|layout|color)\/)(\w+)/g,
    ))
      used.add(name);
  }
  assert.ok(used.has('widget_river_night') && used.has('widget_mug_jug'));
  assert.deepEqual(
    [...used].filter((name) => !available.has(name)),
    [],
  );
});

test('only Android 9 shades its navigation bar, by day and by night', async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'release-themes-'));
  try {
    fs.mkdirSync(path.join(project, 'app'));
    fs.writeFileSync(path.join(project, 'app/proguard-rules.pro'), '# rules\n');
    const config = require('../plugins/water-reminder-release/withWaterReminderRelease')({
      name: 'Water',
      slug: 'water',
    });
    await config.mods.android.dangerous({
      ...config,
      modRequest: {
        modName: 'dangerous',
        nextMod: async (mod) => mod,
        platform: 'android',
        platformProjectRoot: project,
        projectRoot: project,
      },
      modResults: {},
    });
    const color = (folder) =>
      fs
        .readFileSync(
          path.join(project, `app/src/main/res/${folder}/window_navigation.xml`),
          'utf8',
        )
        .match(/"window_navigation">([^<]+)</)[1];
    // The two shades of React Native's WindowUtil.kt.
    assert.equal(color('values'), '#E6FFFFFF');
    assert.equal(color('values-night'), '#801B1B1B');
    assert.equal(color('values-v29'), '@android:color/transparent');
    assert.equal(color('values-night-v29'), '@android:color/transparent');
  } finally {
    fs.rmSync(project, { force: true, recursive: true });
  }
});
