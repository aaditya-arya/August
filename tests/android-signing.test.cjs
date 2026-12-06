const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assertCompatibleRelease } = require('../scripts/android-signing.cjs');
const old = { applicationId: 'app.august.nativejournal.debug', versionCode: 9 };
const next = { ...old, versionCode: 10 };

test('website Android updates retain the installed identity and advance the version', () => {
  assert.doesNotThrow(() => assertCompatibleRelease(old, next, 'original', 'original'));
  assert.throws(() => assertCompatibleRelease(old, next, 'original', 'different'), /signing certificate changed/);
  assert.throws(() => assertCompatibleRelease(old, old, 'original', 'original'), /Increase.*versionCode/);
  assert.throws(() => assertCompatibleRelease(old, { ...next, applicationId: 'other' }, 'original', 'original'), /application ID changed/);
});
