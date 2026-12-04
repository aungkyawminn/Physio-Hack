/**
 * Physio Hack — Pure Sanctuary Backdrop & Atmospheric Scrim Resolver
 *
 * Maps the active studio theme (`nordic-cedar`, `kyoto-moss`, `twilight-fjord`)
 * and color mode (`light` | `dark`) to its matching artwork slot, directional
 * reading veil, edge feathering, and ambient sunbeam/lantern glow classes.
 */

export const SANCTUARY_ASSET_KEYS = Object.freeze({
  NORDIC_LIGHT: 'nordic-light',
  NORDIC_DARK: 'nordic-dark',
  KYOTO_MOSS: 'kyoto-moss',
  TWILIGHT_FJORD: 'twilight-fjord',
});

export function resolveSanctuaryAtmosphere({
  equippedThemeId = 'nordic-cedar',
  colorMode = 'light',
} = {}) {
  const isDark = colorMode === 'dark';
  const theme =
    equippedThemeId === 'kyoto-moss' || equippedThemeId === 'twilight-fjord'
      ? equippedThemeId
      : 'nordic-cedar';

  if (theme === 'kyoto-moss') {
    return {
      assetKey: SANCTUARY_ASSET_KEYS.KYOTO_MOSS,
      altText: 'Misty Kyoto moss garden pavilion with warm glowing paper lanterns',
      scrimVariant: isDark ? 'scrim-dark-sanctuary' : 'scrim-light-over-dusk',
      edgeVariant: isDark ? 'edge-dark-sanctuary' : 'edge-light-over-dusk',
      glowVariant: isDark ? 'glow-kyoto-dark' : 'glow-kyoto-light',
      imageFilterClass: isDark
        ? 'brightness-[0.96] contrast-[1.03] saturate-[1.06]'
        : 'brightness-[1.08] contrast-[0.96] saturate-[1.04]',
    };
  }

  if (theme === 'twilight-fjord') {
    return {
      assetKey: SANCTUARY_ASSET_KEYS.TWILIGHT_FJORD,
      altText: 'Tranquil Nordic glass retreat overlooking a mirror-still misty fjord at twilight',
      scrimVariant: isDark ? 'scrim-dark-sanctuary' : 'scrim-light-over-dusk',
      edgeVariant: isDark ? 'edge-dark-sanctuary' : 'edge-light-over-dusk',
      glowVariant: isDark ? 'glow-fjord-dark' : 'glow-fjord-light',
      imageFilterClass: isDark
        ? 'brightness-[0.92] contrast-[1.04] saturate-[1.05]'
        : 'brightness-[1.06] contrast-[0.98] saturate-[1.02]',
    };
  }

  // Default: Nordic Cedar Studio (dedicated sunlit morning art in Light Mode, blue-hour lantern art in Dark Mode)
  if (isDark) {
    return {
      assetKey: SANCTUARY_ASSET_KEYS.NORDIC_DARK,
      altText: 'Calm Scandinavian cedar and stone wellness sanctuary at blue-hour twilight',
      scrimVariant: 'scrim-dark-sanctuary',
      edgeVariant: 'edge-dark-sanctuary',
      glowVariant: 'glow-nordic-dark',
      imageFilterClass: 'brightness-[0.98] contrast-[1.03] saturate-[1.05]',
    };
  }

  return {
    assetKey: SANCTUARY_ASSET_KEYS.NORDIC_LIGHT,
    altText: 'Sunlit Scandinavian wellness studio with warm cedar windows and dappled eucalyptus light',
    scrimVariant: 'scrim-light-sunlit',
    edgeVariant: 'edge-light-sunlit',
    glowVariant: 'glow-nordic-light',
    imageFilterClass: 'brightness-[1.01] contrast-[1.02] saturate-[1.06]',
  };
}
