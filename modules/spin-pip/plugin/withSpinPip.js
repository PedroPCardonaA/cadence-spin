// Config plugin: lets MainActivity go into Picture-in-Picture.
// (The foreground service and permissions come from the module's own AndroidManifest.xml.)
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = function withSpinPip(config) {
  return withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity.$['android:supportsPictureInPicture'] = 'true';
    activity.$['android:resizeableActivity'] = 'true';
    // PiP resizes the window; make sure React Native handles it instead of recreating the activity.
    const needed = ['keyboard', 'keyboardHidden', 'orientation', 'screenSize', 'smallestScreenSize', 'screenLayout', 'uiMode'];
    const current = (activity.$['android:configChanges'] || '').split('|').filter(Boolean);
    activity.$['android:configChanges'] = Array.from(new Set([...current, ...needed])).join('|');
    return cfg;
  });
};
