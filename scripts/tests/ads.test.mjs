import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { adIsStale, afterCallAdAllowed, afterCallPreloadAllowed, consentBlocksAds } from '../../src/lib/adRules.ts';

const MIN = 60 * 1000;

test('after-call ad: only after 2 minutes of talking and 15 minutes since the last ad', () => {
  assert.equal(afterCallAdAllowed(119, Infinity), false);
  assert.equal(afterCallAdAllowed(120, Infinity), true);
  assert.equal(afterCallAdAllowed(600, 14 * MIN), false);
  assert.equal(afterCallAdAllowed(600, 15 * MIN), true);
});

test('after-call ad starts loading before it can be shown', () => {
  assert.equal(afterCallPreloadAllowed(59, Infinity), false);
  assert.equal(afterCallPreloadAllowed(60, Infinity), true);
  assert.equal(afterCallPreloadAllowed(60, 5 * MIN), false);
});

test('a loaded ad is replaced before Google drops it at one hour', () => {
  assert.equal(adIsStale(null, 100 * MIN), false);
  assert.equal(adIsStale(0, 54 * MIN), false);
  assert.equal(adIsStale(0, 55 * MIN), true);
});

test('ads wait only where consent is required and unanswered', () => {
  assert.equal(consentBlocksAds({ status: 'REQUIRED', canRequestAds: false }), true);
  assert.equal(consentBlocksAds({ status: 'OBTAINED', canRequestAds: true }), false);
  assert.equal(consentBlocksAds({ status: 'NOT_REQUIRED', canRequestAds: true }), false);
  assert.equal(consentBlocksAds({ status: 'UNKNOWN', canRequestAds: false }), false);
  assert.equal(consentBlocksAds(null), false);
});

test('ad units: four different real units, all in the same AdMob account as the app IDs', () => {
  const units = readFileSync(new URL('../../src/lib/ads.ts', import.meta.url), 'utf8').match(/ca-app-pub-\d+\/\d+/g);
  const app = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
  const [, ads] = app.expo.plugins.find((p) => p[0] === 'react-native-google-mobile-ads');
  const account = (id) => id.split(/[/~]/)[0];
  assert.equal(units.length, 4);
  assert.equal(new Set(units).size, 4);
  assert.notEqual(ads.androidAppId, ads.iosAppId);
  // Google's test account.
  assert.notEqual(account(ads.iosAppId), 'ca-app-pub-3940256099942544');
  for (const id of [...units, ads.androidAppId]) assert.equal(account(id), account(ads.iosAppId));
  assert.ok(ads.userTrackingUsageDescription);
  assert.ok(ads.skAdNetworkItems.includes('cstr6suwn9.skadnetwork'));
});
