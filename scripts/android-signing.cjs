const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

function signerCertificate(apk) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
    path.join(os.homedir(), process.platform === 'win32' ? 'AppData/Local/Android/Sdk' : process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk');
  const directory = path.join(sdk, 'build-tools');
  if (!fs.existsSync(directory)) throw new Error('Set ANDROID_HOME to verify APK signing before packaging.');
  const versions = fs.readdirSync(directory).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const jar = versions.map(version => path.join(directory, version, 'lib/apksigner.jar')).find(file => fs.existsSync(file));
  if (!jar) throw new Error('Install Android SDK Build Tools to verify the APK signing certificate.');
  const studioJava = 'C:/Program Files/Android/Android Studio/jbr/bin/java.exe';
  const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
    : process.platform === 'win32' && fs.existsSync(studioJava) ? studioJava : 'java';
  const report = execFileSync(java, ['-jar', jar, 'verify', '--print-certs', apk], { encoding: 'utf8', windowsHide: true });
  const signers = [...report.matchAll(/Signer #\d+ certificate SHA-256 digest:\s*([a-f0-9]+)/gi)].map(match => match[1].toLowerCase()).sort();
  if (!signers.length) throw new Error('The APK has no verifiable signing certificate.');
  return signers.join(',');
}

function assertCompatibleRelease(previous, next, previousSigner, nextSigner) {
  if (previous.applicationId !== next.applicationId) throw new Error('The update application ID changed. Website installer left unchanged.');
  if (next.versionCode <= previous.versionCode) throw new Error('Increase the Android versionCode before publishing an update.');
  if (previousSigner !== nextSigner) throw new Error('The signing certificate changed. Supply the original keystore through AUGUST_KEYSTORE. Website installer left unchanged.');
}

module.exports = { signerCertificate, assertCompatibleRelease };
