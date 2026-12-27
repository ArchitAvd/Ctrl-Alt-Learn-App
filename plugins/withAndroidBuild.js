// Android build settings that must survive "expo prebuild".
// Signs release builds with the key described in ~/.learning-coach/keystore.properties when it exists.
// Without that file, release builds keep the template's debug key.
const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const LOADER = `
def coachKeyFile = new File(System.getProperty("user.home"), ".learning-coach/keystore.properties")
def coachKey = new Properties()
if (coachKeyFile.exists()) { coachKeyFile.withInputStream { coachKey.load(it) } }
`;

module.exports = (config) => {
  config = withAppBuildGradle(config, (c) => {
    let s = c.modResults.contents;
    if (s.includes('coachKeyFile')) return c;
    const before = s;
    s = s.replace(/\nandroid \{/, `${LOADER}\nandroid {`);
    s = s.replace(
      /signingConfigs \{/,
      `signingConfigs {
        if (coachKeyFile.exists()) {
            coach {
                storeFile file(coachKey['storeFile'])
                storePassword coachKey['storePassword']
                keyAlias coachKey['keyAlias']
                keyPassword coachKey['keyPassword']
            }
        }`,
    );
    s = s.replace(
      /(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig coachKeyFile.exists() ? signingConfigs.coach : signingConfigs.debug',
    );
    // Windows limits paths to 260 characters. This makes CMake use short hashed names for long object paths. Much lower values switch the shortening off.
    s = s.replace(/defaultConfig \{/, `defaultConfig {
        externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=245" } }`);
    if (s === before || !s.includes('signingConfigs.coach')) {
      throw new Error('withAndroidBuild: build.gradle layout changed; update the plugin');
    }
    c.modResults.contents = s;
    return c;
  });
  return withGradleProperties(config, (c) => {
    const set = (key, value) => {
      c.modResults = c.modResults.filter((i) => !(i.type === 'property' && i.key === key));
      c.modResults.push({ type: 'property', key, value });
    };
    set('reactNativeArchitectures', 'arm64-v8a,x86_64');
    return c;
  });
};