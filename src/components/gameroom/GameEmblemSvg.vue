<script setup>
import { computed, useId } from 'vue';

const props = defineProps({
  gameId: {
    type: String,
    default: 'firefly-catch-bloom',
  },
  size: {
    type: String,
    default: 'card', // 'sm' | 'card' | 'modal'
  },
});

const uid = useId();
const g = (name) => `emblem-${name}-${uid}`;

const sizeClass = computed(() => {
  if (props.size === 'modal') return 'w-16 h-16 shrink-0';
  if (props.size === 'sm') return 'w-10 h-10 shrink-0';
  return 'w-13 h-13 shrink-0';
});
</script>

<template>
  <svg
    :class="sizeClass"
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- 1. Firefly Catch & Bloom: Twilight Lantern & Glowing Fireflies over Emerald Reeds -->
    <template v-if="gameId === 'firefly-catch-bloom'">
      <defs>
        <linearGradient :id="g('ff-bg')" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#0E3B35" />
          <stop offset="100%" stop-color="#082026" />
        </linearGradient>
        <radialGradient :id="g('ff-glow')" cx="32" cy="30" r="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FDE047" stop-opacity="0.88" />
          <stop offset="55%" stop-color="#34D399" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#0E3B35" stop-opacity="0" />
        </radialGradient>
        <linearGradient :id="g('ff-lantern')" x1="25" y1="20" x2="39" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FEF08A" />
          <stop offset="100%" stop-color="#F59E0B" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" :fill="`url(#${g('ff-bg')})`" stroke="#34D399" stroke-opacity="0.36" stroke-width="1.5" />
      <circle cx="32" cy="30" r="20" :fill="`url(#${g('ff-glow')})`" />
      <!-- Calm pond ripples -->
      <ellipse cx="32" cy="51" rx="18" ry="3.5" stroke="#6EE7B7" stroke-opacity="0.45" stroke-width="1.4" />
      <ellipse cx="32" cy="51" rx="10" ry="1.8" stroke="#A7F3D0" stroke-opacity="0.5" stroke-width="1.1" />
      <!-- Lantern cap & glowing body -->
      <path d="M27 20H37L39 24H25L27 20Z" fill="#064E3B" stroke="#FDE68A" stroke-width="1.2" />
      <rect x="25.5" y="24" width="13" height="17" rx="5.5" :fill="`url(#${g('ff-lantern')})`" stroke="#FFFBEB" stroke-opacity="0.7" stroke-width="1.2" />
      <path d="M28 41H36" stroke="#065F46" stroke-width="2" stroke-linecap="round" />
      <path d="M32 15V20" stroke="#FDE68A" stroke-width="1.6" stroke-linecap="round" />
      <!-- Three orbiting fireflies -->
      <circle cx="17" cy="24" r="3" fill="#FEF08A" />
      <circle cx="17" cy="24" r="6" fill="#FDE047" fill-opacity="0.22" />
      <circle cx="48" cy="21" r="2.6" fill="#A7F3D0" />
      <circle cx="48" cy="21" r="5.5" fill="#34D399" fill-opacity="0.25" />
      <circle cx="46" cy="39" r="2.3" fill="#FEF08A" />
      <path d="M18 39C21 35 23 34 25.5 34" stroke="#6EE7B7" stroke-opacity="0.55" stroke-width="1.3" stroke-linecap="round" />
    </template>

    <!-- 2. Finger Piano Ripple: 4 Water Keys & Dewdrop Notes over Concentric Ripples -->
    <template v-else-if="gameId === 'finger-piano-ripple'">
      <defs>
        <linearGradient :id="g('pr-bg')" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#0C2D48" />
          <stop offset="100%" stop-color="#091C30" />
        </linearGradient>
        <linearGradient :id="g('pr-key')" x1="0" y1="26" x2="0" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#E0F2FE" />
          <stop offset="100%" stop-color="#38BDF8" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" :fill="`url(#${g('pr-bg')})`" stroke="#38BDF8" stroke-opacity="0.38" stroke-width="1.5" />
      <!-- Concentric pond ripples -->
      <ellipse cx="32" cy="48" rx="22" ry="6" stroke="#38BDF8" stroke-opacity="0.32" stroke-width="1.3" />
      <ellipse cx="32" cy="48" rx="13" ry="3.2" stroke="#BAE6FD" stroke-opacity="0.45" stroke-width="1.2" />
      <!-- 4 Crystalline Water Piano Keys -->
      <rect x="13" y="29" width="7.5" height="19" rx="3.5" :fill="`url(#${g('pr-key')})`" fill-opacity="0.88" />
      <rect x="23" y="25" width="7.5" height="23" rx="3.5" :fill="`url(#${g('pr-key')})`" />
      <rect x="33" y="27" width="7.5" height="21" rx="3.5" :fill="`url(#${g('pr-key')})`" fill-opacity="0.92" />
      <rect x="43" y="31" width="7.5" height="17" rx="3.5" :fill="`url(#${g('pr-key')})`" fill-opacity="0.82" />
      <!-- Falling glowing dewdrop notes -->
      <path d="M26.75 11C26.75 11 23 15.6 23 18.2C23 20.3 24.7 22 26.75 22C28.8 22 30.5 20.3 30.5 18.2C30.5 15.6 26.75 11 26.75 11Z" fill="#FDE047" />
      <circle cx="36.75" cy="18" r="2.8" fill="#7DD3FC" />
      <circle cx="16.75" cy="21" r="2.2" fill="#BAE6FD" />
    </template>

    <!-- 3. Koi Pond Wrist Glide: Luminous Kohaku Koi Curving Through Golden Lotus Arc -->
    <template v-else-if="gameId === 'koi-pond-glide'">
      <defs>
        <linearGradient :id="g('kp-bg')" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1E2B23" />
          <stop offset="100%" stop-color="#0E1D21" />
        </linearGradient>
        <linearGradient :id="g('kp-koi')" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFBEB" />
          <stop offset="50%" stop-color="#FB923C" />
          <stop offset="100%" stop-color="#EA580C" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" :fill="`url(#${g('kp-bg')})`" stroke="#F59E0B" stroke-opacity="0.38" stroke-width="1.5" />
      <!-- Golden Lotus Gate Arc -->
      <path d="M13 38C13 24 21 15 32 15C43 15 51 24 51 38" stroke="#FBBF24" stroke-opacity="0.55" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 4" />
      <circle cx="32" cy="15" r="3" fill="#FDE047" />
      <!-- Graceful curved Kohaku Koi body -->
      <path
        d="M20 43C20 33 27 25 36 25C41 25 45 27.5 46 31C43 32 39.5 32.5 36 34.5C32.5 36.5 30 40.5 29 46C25 46.5 21.5 45 20 43Z"
        :fill="`url(#${g('kp-koi')})`"
      />
      <!-- Koi flowing tail & dorsal fin -->
      <path d="M20 43C15.5 44 13.5 47.5 14 51C17.5 50 20.5 48.5 23 46.5" fill="#FDBA74" fill-opacity="0.85" />
      <circle cx="40.5" cy="28.5" r="1.4" fill="#1E293B" />
      <!-- Calm water S-curve wake -->
      <path d="M16 52C23 49 30 54 39 51C44 49.5 47 47 50 45" stroke="#34D399" stroke-opacity="0.48" stroke-width="1.6" stroke-linecap="round" />
    </template>

    <!-- 4. Zen Paddle Rally: Bamboo Ping Pong Paddles, Curved Spin Rally Arc & Orb -->
    <template v-else-if="gameId === 'zen-paddle-rally'">
      <defs>
        <linearGradient :id="g('pp-bg')" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#112E2E" />
          <stop offset="100%" stop-color="#1E1E24" />
        </linearGradient>
        <linearGradient :id="g('pp-left')" x1="12" y1="18" x2="26" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#6EE7B7" />
          <stop offset="100%" stop-color="#0D9488" />
        </linearGradient>
        <linearGradient :id="g('pp-right')" x1="38" y1="16" x2="52" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FDBA74" />
          <stop offset="100%" stop-color="#EA580C" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" :fill="`url(#${g('pp-bg')})`" stroke="#FB923C" stroke-opacity="0.42" stroke-width="1.5" />
      <!-- Subtle center court net -->
      <line x1="32" y1="14" x2="32" y2="50" stroke="#FDE68A" stroke-opacity="0.32" stroke-width="1.5" stroke-dasharray="3 4" />
      <!-- Left Emerald Bamboo Paddle -->
      <rect x="13" y="22" width="7" height="22" rx="3.5" :fill="`url(#${g('pp-left')})`" transform="rotate(-10 16.5 33)" />
      <!-- Right Warm-Coral Bamboo Paddle -->
      <rect x="44" y="20" width="7" height="22" rx="3.5" :fill="`url(#${g('pp-right')})`" transform="rotate(10 47.5 31)" />
      <!-- Curved Spin Rally Trajectory Arc -->
      <path d="M21 35C27 21 37 21 43 31" stroke="#FDE047" stroke-opacity="0.72" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 3" />
      <!-- Luminous Rally Ball -->
      <circle cx="32" cy="23.5" r="5" fill="#FEF08A" />
      <circle cx="30.5" cy="22" r="1.6" fill="#FFFFFF" />
      <!-- Zen Shield subtle aura ring -->
      <path d="M10 26C8.5 31 8.5 35 10 40" stroke="#6EE7B7" stroke-opacity="0.55" stroke-width="1.5" stroke-linecap="round" />
      <path d="M54 24C55.5 29 55.5 33 54 38" stroke="#FDBA74" stroke-opacity="0.55" stroke-width="1.5" stroke-linecap="round" />
    </template>

    <!-- 5. Sunset Coast Cruise: Golden Horizon Sun, Winding Coastal Highway & Teal Convertible -->
    <template v-else-if="gameId === 'sunset-coast-cruise'">
      <defs>
        <linearGradient :id="g('cd-sky')" x1="32" y1="2" x2="32" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#27204A" />
          <stop offset="52%" stop-color="#B84B62" />
          <stop offset="100%" stop-color="#F7B36E" />
        </linearGradient>
        <linearGradient :id="g('cd-road')" x1="32" y1="32" x2="32" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#3A3342" />
          <stop offset="100%" stop-color="#1E1B26" />
        </linearGradient>
        <linearGradient :id="g('cd-car')" x1="20" y1="42" x2="44" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#5EEAD4" />
          <stop offset="100%" stop-color="#0F766E" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" :fill="`url(#${g('cd-sky')})`" stroke="#FDBA74" stroke-opacity="0.52" stroke-width="1.5" />
      <!-- Glowing Sunset Sun Disk over Ocean Horizon -->
      <circle cx="24" cy="28" r="10" fill="#FEF08A" fill-opacity="0.92" />
      <circle cx="24" cy="28" r="14" fill="#FDBA74" fill-opacity="0.22" />
      <!-- Left Turquoise Ocean Horizon & Right Terracotta Cliff -->
      <path d="M2 35H30V45H2V35Z" fill="#0E7490" fill-opacity="0.72" />
      <path d="M34 35C41 29 50 26 62 30V45H34V35Z" fill="#B4533C" fill-opacity="0.88" />
      <!-- Coastal Palm Silhouette on Right Cliff -->
      <path d="M49 35C48 29 47 24 46 20" stroke="#1E1B26" stroke-width="2" stroke-linecap="round" />
      <path d="M46 20C42 18.5 39.5 19.5 38 22M46 20C49.5 17.5 53 18.5 54.5 21M46 20C45 16.5 47 14.5 50 15" stroke="#1E1B26" stroke-width="1.6" stroke-linecap="round" />
      <!-- Perspective Winding Coastal Highway -->
      <path d="M26 35H38L56 62H8L26 35Z" :fill="`url(#${g('cd-road')})`" />
      <path d="M32 37L32 42M32 45L32 51" stroke="#FDE047" stroke-width="1.8" stroke-linecap="round" />
      <!-- Sculpted Seafoam Convertible Rear Silhouette -->
      <path d="M20 50C20.5 45.5 24 43.5 32 43.5C40 43.5 43.5 45.5 44 50L45 54.5C45 55.8 43.8 56.5 42 56.5H22C20.2 56.5 19 55.8 19 54.5L20 50Z" :fill="`url(#${g('cd-car')})`" stroke="#CCFBF1" stroke-opacity="0.65" stroke-width="1" />
      <path d="M24 45.5H40L38.5 42.5H25.5L24 45.5Z" fill="#E0F2FE" fill-opacity="0.78" />
      <!-- Ruby Tail Lights & Tires -->
      <rect x="21.5" y="51" width="4.5" height="2.2" rx="1" fill="#FB7185" />
      <rect x="38" y="51" width="4.5" height="2.2" rx="1" fill="#FB7185" />
      <rect x="20.5" y="56" width="4.5" height="2.8" rx="1" fill="#0F172A" />
      <rect x="39" y="56" width="4.5" height="2.8" rx="1" fill="#0F172A" />
    </template>

    <!-- 6. Horizon Lantern Gaze: Twilight Lake, Mountain Silhouettes, Golden Ripples & Floating Paper Lantern -->
    <template v-else-if="gameId === 'horizon-lantern-gaze'">
      <defs>
        <linearGradient :id="g('hl-bg')" x1="32" y1="2" x2="32" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#061119" />
          <stop offset="56%" stop-color="#0E2531" />
          <stop offset="100%" stop-color="#07151E" />
        </linearGradient>
        <radialGradient :id="g('hl-glow')" cx="32" cy="27" r="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.72" />
          <stop offset="52%" stop-color="#F59E0B" stop-opacity="0.25" />
          <stop offset="100%" stop-color="#0E2531" stop-opacity="0" />
        </radialGradient>
        <linearGradient :id="g('hl-lantern')" x1="32" y1="18" x2="32" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FEF9C3" />
          <stop offset="55%" stop-color="#FBBF24" />
          <stop offset="100%" stop-color="#D97706" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" :fill="`url(#${g('hl-bg')})`" stroke="#FBBF24" stroke-opacity="0.42" stroke-width="1.5" />
      <!-- Distant twilight mountains -->
      <path d="M2 40L15 31L27 36L40 29L52 35L62 31V42H2V40Z" fill="#0A1B24" />
      <!-- Subtle dotted infinity gaze arc -->
      <path d="M13 28C13 21 23 21 32 28C41 35 51 35 51 28C51 21 41 21 32 28C23 35 13 35 13 28Z" stroke="#FDE68A" stroke-opacity="0.24" stroke-width="1.2" stroke-dasharray="2.5 3.5" />
      <!-- Warm lantern glow -->
      <circle cx="32" cy="27" r="19" :fill="`url(#${g('hl-glow')})`" />
      <!-- Lake horizon & golden blink ripples -->
      <line x1="6" y1="42" x2="58" y2="42" stroke="#FDE68A" stroke-opacity="0.22" stroke-width="1" />
      <ellipse cx="32" cy="50" rx="20" ry="5.5" stroke="#FBBF24" stroke-opacity="0.52" stroke-width="1.3" />
      <ellipse cx="32" cy="50" rx="11.5" ry="3" stroke="#6EE7B7" stroke-opacity="0.58" stroke-width="1.2" />
      <!-- Lotus mist orbs -->
      <circle cx="15" cy="31" r="2.3" fill="#A7F3D0" />
      <circle cx="49" cy="24" r="2.3" fill="#A7F3D0" />
      <!-- Warm Amber Paper Lantern -->
      <rect x="27.5" y="16" width="9" height="2.4" rx="1" fill="#451A03" />
      <rect x="25.5" y="18.2" width="13" height="16.5" rx="5.5" :fill="`url(#${g('hl-lantern')})`" stroke="#FFFBEB" stroke-opacity="0.6" stroke-width="1" />
      <rect x="28.5" y="34.5" width="7" height="2" rx="1" fill="#451A03" />
      <circle cx="32" cy="26.5" r="2.6" fill="#FFFBEB" fill-opacity="0.92" />
    </template>

    <!-- 7. Zen Bamboo Archery: Sunlit Bamboo Stalks, Curved Cedar Bow & Concentric Washi Target -->
    <template v-else-if="gameId === 'zen-bamboo-archery'">
      <defs>
        <linearGradient :id="g('ba-bg')" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#11382E" />
          <stop offset="100%" stop-color="#08201E" />
        </linearGradient>
        <radialGradient :id="g('ba-glow')" cx="38" cy="24" r="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.6" />
          <stop offset="55%" stop-color="#34D399" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#11382E" stop-opacity="0" />
        </radialGradient>
        <linearGradient :id="g('ba-bow')" x1="12" y1="36" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#C87A41" />
          <stop offset="50%" stop-color="#F2BF83" />
          <stop offset="100%" stop-color="#B4652E" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" :fill="`url(#${g('ba-bg')})`" stroke="#34D399" stroke-opacity="0.44" stroke-width="1.5" />
      <circle cx="38" cy="24" r="18" :fill="`url(#${g('ba-glow')})`" />
      <!-- Framing Bamboo Stalks -->
      <path d="M11 6V58" stroke="#1E6B52" stroke-width="4" stroke-linecap="round" />
      <path d="M9 22H13M9 38H13" stroke="#6EE7B7" stroke-opacity="0.55" stroke-width="1.3" />
      <path d="M53 6V58" stroke="#1E6B52" stroke-width="4" stroke-linecap="round" />
      <path d="M51 20H55M51 36H55" stroke="#6EE7B7" stroke-opacity="0.55" stroke-width="1.3" />
      <!-- Concentric Washi Target -->
      <line x1="36" y1="6" x2="36" y2="14" stroke="#A7F3D0" stroke-opacity="0.45" stroke-width="1.2" />
      <circle cx="36" cy="24" r="11" fill="#FBF7EE" stroke="#8C6239" stroke-width="1.6" />
      <circle cx="36" cy="24" r="7.5" fill="none" stroke="#0F766E" stroke-width="2" />
      <circle cx="36" cy="24" r="4.5" fill="#D95D39" />
      <circle cx="36" cy="24" r="2.2" fill="#FBBF24" />
      <!-- Curved Cedar Bow & Silk String -->
      <path d="M16 49C22 38 42 38 48 49" :stroke="`url(#${g('ba-bow')})`" stroke-width="3.2" stroke-linecap="round" />
      <path d="M16 49Q32 54 48 49" stroke="#E2E8F0" stroke-opacity="0.72" stroke-width="1.2" />
      <!-- Cedar Arrow aimed at Bullseye -->
      <line x1="32" y1="53" x2="35.5" y2="27" stroke="#F6DEC0" stroke-width="2" stroke-linecap="round" />
      <path d="M36 24.5L33.5 29L37.8 28.5Z" fill="#FBBF24" />
      <path d="M31.4 53.5L28.5 55.5L31.8 50.5L34.6 55L31.4 53.5Z" fill="#EF4444" />
    </template>

    <!-- Generic Sanctuary Fallback for Future Games -->
    <template v-else>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#0F2929" stroke="#34D399" stroke-opacity="0.35" stroke-width="1.5" />
      <circle cx="32" cy="32" r="15" stroke="#6EE7B7" stroke-opacity="0.5" stroke-width="1.8" />
      <circle cx="32" cy="32" r="6" fill="#FDE047" />
    </template>
  </svg>
</template>
