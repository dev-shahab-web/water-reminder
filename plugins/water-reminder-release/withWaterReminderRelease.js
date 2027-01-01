const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidStyles,
  withAppBuildGradle,
  withDangerousMod,
} = require('expo/config-plugins');

const marker = '# water-reminder-release';

// Android 15 draws behind the system bars by itself and has deprecated these calls. React Native,
// AndroidX and Material still make them, so R8 takes them out. The themes below say the same
// thing to older versions of Android. R8 cannot take out writes to a field, so React Native and
// Compose still set the deprecated modes of `layoutInDisplayCutoutMode`.
const rules = `
${marker}
-assumenosideeffects class android.view.Window {
    void setStatusBarColor(int);
    void setNavigationBarColor(int);
    int getStatusBarColor() return 0;
    int getNavigationBarColor() return 0;
}
`;

// The window of every React Native <Modal>. The first lines are React Native's own.
const dialogTheme = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.FullScreenDialog">
        <item name="android:windowNoTitle">true</item>
        <item name="android:windowIsFloating">false</item>
        <item name="android:windowBackground">@android:color/transparent</item>
        <item name="android:windowDrawsSystemBarBackgrounds">true</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@color/window_navigation</item>
    </style>
</resources>
`;

// Android 9 cannot keep its own buttons readable, so there the bar gets React Native's shade. The
// night folder wins over a version folder, so it needs the later version as well.
const navigation = (color) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="window_navigation">${color}</color>
</resources>
`;

module.exports = function withWaterReminderRelease(config) {
  config = withAppBuildGradle(config, (mod) => {
    // The plain file switches R8's optimizations off.
    mod.modResults.contents = mod.modResults.contents.replace(
      'getDefaultProguardFile("proguard-android.txt")',
      'getDefaultProguardFile("proguard-android-optimize.txt")',
    );
    if (!mod.modResults.contents.includes('proguard-android-optimize.txt'))
      throw new Error('Could not turn on the R8 optimizations.');
    return mod;
  });
  config = withAndroidStyles(config, (mod) => {
    mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      name: 'android:navigationBarColor',
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      value: '@color/window_navigation',
    });
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const app = path.join(mod.modRequest.platformProjectRoot, 'app');
      const file = path.join(app, 'proguard-rules.pro');
      const [before] = fs.readFileSync(file, 'utf8').split(`\n${marker}`);
      fs.writeFileSync(file, before + rules);
      for (const [target, text] of [
        ['values/window_themes.xml', dialogTheme],
        ['values/window_navigation.xml', navigation('#E6FFFFFF')],
        ['values-night/window_navigation.xml', navigation('#801B1B1B')],
        ['values-v29/window_navigation.xml', navigation('@android:color/transparent')],
        ['values-night-v29/window_navigation.xml', navigation('@android:color/transparent')],
      ]) {
        const to = path.join(app, 'src/main/res', target);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, text);
      }
      return mod;
    },
  ]);
};
