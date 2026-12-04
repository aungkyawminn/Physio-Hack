import test from 'node:test';
import assert from 'node:assert/strict';
import { SANCTUARY_ASSET_KEYS, resolveSanctuaryAtmosphere } from './sanctuaryBackdrop.js';

test('resolveSanctuaryAtmosphere selects sunlit studio in Light Mode and twilight lantern pavilion in Dark Mode for nordic-cedar', () => {
  const light = resolveSanctuaryAtmosphere({ equippedThemeId: 'nordic-cedar', colorMode: 'light' });
  assert.equal(light.assetKey, SANCTUARY_ASSET_KEYS.NORDIC_LIGHT);
  assert.equal(light.scrimVariant, 'scrim-light-sunlit');
  assert.equal(light.edgeVariant, 'edge-light-sunlit');
  assert.equal(light.glowVariant, 'glow-nordic-light');

  const dark = resolveSanctuaryAtmosphere({ equippedThemeId: 'nordic-cedar', colorMode: 'dark' });
  assert.equal(dark.assetKey, SANCTUARY_ASSET_KEYS.NORDIC_DARK);
  assert.equal(dark.scrimVariant, 'scrim-dark-sanctuary');
  assert.equal(dark.edgeVariant, 'edge-dark-sanctuary');
  assert.equal(dark.glowVariant, 'glow-nordic-dark');
});

test('resolveSanctuaryAtmosphere maps kyoto-moss and twilight-fjord with contrast-safe scrims in both Light and Dark modes', () => {
  const kyotoLight = resolveSanctuaryAtmosphere({ equippedThemeId: 'kyoto-moss', colorMode: 'light' });
  assert.equal(kyotoLight.assetKey, SANCTUARY_ASSET_KEYS.KYOTO_MOSS);
  assert.equal(kyotoLight.scrimVariant, 'scrim-light-over-dusk');

  const kyotoDark = resolveSanctuaryAtmosphere({ equippedThemeId: 'kyoto-moss', colorMode: 'dark' });
  assert.equal(kyotoDark.assetKey, SANCTUARY_ASSET_KEYS.KYOTO_MOSS);
  assert.equal(kyotoDark.scrimVariant, 'scrim-dark-sanctuary');

  const fjordLight = resolveSanctuaryAtmosphere({ equippedThemeId: 'twilight-fjord', colorMode: 'light' });
  assert.equal(fjordLight.assetKey, SANCTUARY_ASSET_KEYS.TWILIGHT_FJORD);
  assert.equal(fjordLight.scrimVariant, 'scrim-light-over-dusk');

  const fjordDark = resolveSanctuaryAtmosphere({ equippedThemeId: 'twilight-fjord', colorMode: 'dark' });
  assert.equal(fjordDark.assetKey, SANCTUARY_ASSET_KEYS.TWILIGHT_FJORD);
  assert.equal(fjordDark.glowVariant, 'glow-fjord-dark');
});

test('resolveSanctuaryAtmosphere falls back gracefully on unknown theme IDs', () => {
  const fallback = resolveSanctuaryAtmosphere({ equippedThemeId: 'unknown-theme', colorMode: 'light' });
  assert.equal(fallback.assetKey, SANCTUARY_ASSET_KEYS.NORDIC_LIGHT);
});
