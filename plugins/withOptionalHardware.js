// Marks hardware features that Google Play flags as "required" as optional,
// so tablets, Chromebooks and other devices can still install Nooks Owl.
// - screen.portrait is implied by "orientation": "portrait"
// - wifi is implied by Wi-Fi state permissions added by the voice-call SDK
const { withAndroidManifest } = require('@expo/config-plugins');

const OPTIONAL = ['android.hardware.screen.portrait', 'android.hardware.wifi'];

module.exports = function withOptionalHardware(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const features = (manifest['uses-feature'] = manifest['uses-feature'] || []);
    for (const name of OPTIONAL) {
      const existing = features.find((f) => f.$ && f.$['android:name'] === name);
      if (existing) {
        existing.$['android:required'] = 'false';
        existing.$['tools:replace'] = 'android:required';
      } else {
        features.push({ $: { 'android:name': name, 'android:required': 'false', 'tools:replace': 'android:required' } });
      }
    }
    return cfg;
  });
};
