const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const receiver = '.notifications.WaterReminderNotificationsService';
const actions = [
  'expo.modules.notifications.NOTIFICATION_EVENT',
  'android.intent.action.BOOT_COMPLETED',
  'android.intent.action.REBOOT',
  'android.intent.action.QUICKBOOT_POWERON',
  'com.htc.intent.action.QUICKBOOT_POWERON',
  'android.intent.action.MY_PACKAGE_REPLACED',
];

// Kept as app sources, never patches node_modules. Expo still owns scheduling,
// permissions, channels, response delivery and request serialization.
module.exports = function withWaterReminderNotifications(config) {
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.receiver ??= [];
    if (!app.receiver.some((item) => item.$['android:name'] === receiver)) {
      app.receiver.push({
        $: { 'android:name': receiver, 'android:exported': 'false' },
        'intent-filter': [
          {
            $: { 'android:priority': '1' },
            action: actions.map((name) => ({ $: { 'android:name': name } })),
          },
        ],
      });
    }
    // Leave Expo's lower-priority receiver registered so old pending intents
    // survive an app upgrade; newly scheduled intents use the custom receiver.
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const packageName = mod.android?.package;
      if (!packageName) throw new Error('Notification artwork requires an Android package.');
      const main = path.join(mod.modRequest.platformProjectRoot, 'app/src/main');
      const copy = (source, destination) => {
        fs.mkdirSync(destination, { recursive: true });
        for (const item of fs.readdirSync(source, { withFileTypes: true })) {
          const from = path.join(source, item.name);
          const to = path.join(destination, item.name);
          if (item.isDirectory()) copy(from, to);
          else
            fs.writeFileSync(
              to,
              fs.readFileSync(from, 'utf8').replaceAll('__PACKAGE__', packageName),
            );
        }
      };
      // Files of the earlier design use colors that are gone, so a leftover copy stops the build
      // or stays in the app unused.
      for (const retired of [
        'drawable/notification_glass_tile.xml',
        'layout/water_reminder_notification.xml',
        ...['bottle', 'cup', 'mug', 'pitcher', 'tall', 'tumbler'].map(
          (kind) => `drawable/notification_glass_${kind}.xml`,
        ),
      ])
        fs.rmSync(path.join(main, 'res', retired), { force: true });
      copy(path.join(__dirname, 'android/res'), path.join(main, 'res'));
      copy(
        path.join(__dirname, 'android/java'),
        path.join(main, 'java', ...packageName.split('.'), 'notifications'),
      );
      // The app shows the same pictures in its own notification preview.
      const art = path.join(__dirname, '../../assets/mochi/notifications');
      const pictures = path.join(main, 'res/drawable-nodpi');
      fs.mkdirSync(pictures, { recursive: true });
      for (const name of fs.readdirSync(art))
        fs.copyFileSync(path.join(art, name), path.join(pictures, name));
      return mod;
    },
  ]);
};
