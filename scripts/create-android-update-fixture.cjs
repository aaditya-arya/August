// A tiny APK for updater instrumentation tests. Do not install or distribute it.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
function loadKeystoreProperties(file) {
  if (!fs.existsSync(file)) return {};
  const map = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) map[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return map;
}
const ksProps = loadKeystoreProperties(path.join(__dirname, '../apps/android/keystore.properties'));
const keystore = process.env.AUGUST_KEYSTORE || ksProps.storeFile || path.join(os.homedir(), '.android/debug.keystore');
const keyAlias = process.env.AUGUST_KEY_ALIAS || ksProps.keyAlias || 'androiddebugkey';
const storePassword = process.env.AUGUST_STORE_PASSWORD || ksProps.storePassword || 'android';
const keyPassword = process.env.AUGUST_KEY_PASSWORD || ksProps.keyPassword || storePassword;
const sdk = process.env.ANDROID_HOME || path.join(os.homedir(), 'AppData/Local/Android/Sdk');
const tools = path.join(sdk, 'build-tools', fs.readdirSync(path.join(sdk, 'build-tools')).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]);
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin/java.exe') : 'C:/Program Files/Android/Android Studio/jbr/bin/java.exe';
const gradle = fs.readFileSync(path.join(__dirname, '../apps/android/app/build.gradle.kts'), 'utf8');
const version = Number(/versionCode\s*=\s*(\d+)/.exec(gradle)[1]) + 1;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'august-update-fixture-'));
const manifest = path.join(folder, 'AndroidManifest.xml');
fs.writeFileSync(manifest, `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="app.august.nativejournal.debug" android:versionCode="${version}" android:versionName="update-test"><uses-sdk android:minSdkVersion="26" android:targetSdkVersion="36"/><application android:hasCode="false" android:label="August updater test fixture"/></manifest>`);
function run(file, args, env = process.env) { execFileSync(file, args, { env, stdio: 'pipe', windowsHide: true }); }
const unsigned = path.join(folder, 'unsigned.apk');
const aligned = path.join(folder, 'aligned.apk');
const output = path.join(folder, 'qa-update.apk');
run(path.join(tools, 'aapt2.exe'), ['link', '-I', path.join(sdk, 'platforms/android-36/android.jar'), '--manifest', manifest, '-o', unsigned]);
run(path.join(tools, 'zipalign.exe'), ['-f', '4', unsigned, aligned]);
run(java, ['-jar', path.join(tools, 'lib/apksigner.jar'), 'sign', '--ks', keystore,
  '--ks-key-alias', keyAlias, '--ks-pass', 'env:AUGUST_FIXTURE_STORE_PASSWORD', '--key-pass', 'env:AUGUST_FIXTURE_KEY_PASSWORD', '--out', output, aligned],
  { ...process.env, AUGUST_FIXTURE_STORE_PASSWORD: storePassword, AUGUST_FIXTURE_KEY_PASSWORD: keyPassword });
console.log(output);
