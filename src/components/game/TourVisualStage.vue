<script setup>
import { computed } from 'vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';

defineProps({
  visualId: {
    type: String,
    required: true,
  },
});

const localeStore = useLocaleStore();
const themeStore = useThemeStore();

const pal = computed(() =>
  themeStore.isDark
    ? {
        accent: '#34D399',
        warm: '#F59E0B',
        body: '#E2ECE8',
        head: '#18272E',
        card: '#101B20',
        muted: '#9EB1AB',
        dash: 'rgba(226,238,234,0.28)',
      }
    : {
        accent: '#059669',
        warm: '#D97706',
        body: '#1F3A40',
        head: '#FFFFFF',
        card: '#FFFFFF',
        muted: '#526A70',
        dash: 'rgba(16,44,48,0.22)',
      }
);
</script>

<template>
  <div
    class="relative w-full aspect-[4/3] rounded-xl bg-gradient-to-b from-[#EFF6F3] to-[#E3EFEA] dark:from-[#0E181D] dark:to-[#142228] border border-[var(--df-border)] overflow-hidden flex flex-col items-center justify-between p-4"
    aria-hidden="true"
  >
    <!-- Subtle architectural grid backdrop -->
    <div
      class="absolute inset-0 opacity-20 pointer-events-none"
      style="background-image: radial-gradient(circle at 1px 1px, rgba(82, 106, 112, 0.35) 1px, transparent 0); background-size: 20px 20px;"
    />

    <!-- 1. Welcome & On-Device Privacy -->
    <svg v-if="visualId === 'welcome'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <defs>
        <radialGradient id="tourGlow1" cx="50%" cy="50%" r="50%">
          <stop offset="0%" :stop-color="pal.accent" stop-opacity="0.22" />
          <stop offset="100%" :stop-color="pal.accent" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="140" cy="92" r="74" fill="url(#tourGlow1)" />
      <rect x="64" y="34" width="152" height="96" rx="10" :fill="pal.card" :stroke="pal.accent" stroke-opacity="0.45" stroke-width="1.8" />
      <path d="M46 136 H234 L224 148 H56 Z" :fill="themeStore.isDark ? '#1C2C34' : '#DCE7E3'" :stroke="pal.accent" stroke-opacity="0.28" stroke-width="1.2" />
      <circle cx="140" cy="43" r="3" :fill="pal.accent" class="tour-pulse" />
      <circle cx="140" cy="68" r="10" fill="none" :stroke="pal.body" stroke-width="2" />
      <path d="M104 106 Q140 90 176 106" fill="none" :stroke="pal.accent" stroke-width="3" stroke-linecap="round" />
      <line x1="140" y1="78" x2="140" y2="98" :stroke="pal.muted" stroke-width="2" stroke-dasharray="3 3" />
      <circle cx="104" cy="106" r="4.5" :fill="pal.accent" />
      <circle cx="176" cy="106" r="4.5" :fill="pal.accent" />
      <circle cx="140" cy="68" r="3.5" :fill="pal.body" />
      <g transform="translate(182, 18)">
        <rect x="0" y="0" width="44" height="44" rx="12" :fill="pal.card" :stroke="pal.accent" stroke-width="1.5" />
        <path d="M22 11 L32 15 V23 C32 29 27.5 33.5 22 35 C16.5 33.5 12 29 12 23 V15 Z" fill="none" :stroke="pal.accent" stroke-width="1.8" />
        <path d="M18 23 L21 26 L27 19" fill="none" :stroke="pal.body" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </g>
    </svg>

    <!-- 2. 3-Second Neutral Posture Calibration -->
    <svg v-else-if="visualId === 'calibration'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <circle cx="140" cy="88" r="64" fill="none" :stroke="pal.dash" stroke-width="5" />
      <circle
        cx="140"
        cy="88"
        r="64"
        fill="none"
        :stroke="pal.accent"
        stroke-width="5"
        stroke-linecap="round"
        stroke-dasharray="300 405"
        transform="rotate(-90 140 88)"
      />
      <circle cx="140" cy="62" r="14" :fill="pal.head" :stroke="pal.body" stroke-width="2" />
      <path d="M100 122 C106 98, 120 92, 140 92 C160 92, 174 98, 180 122" fill="rgba(5,150,105,0.12)" :stroke="pal.accent" stroke-width="2.5" stroke-linecap="round" />
      <line x1="76" y1="98" x2="204" y2="98" :stroke="pal.accent" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="5 5" />
      <line x1="140" y1="42" x2="140" y2="136" :stroke="pal.body" stroke-opacity="0.38" stroke-width="1.5" stroke-dasharray="4 4" />
      <circle cx="110" cy="98" r="4.5" :fill="pal.accent" />
      <circle cx="170" cy="98" r="4.5" :fill="pal.accent" />
    </svg>

    <!-- 3. Mechanism 1: Autogenic Shrug & Drop -->
    <svg v-else-if="visualId === 'shrug-drop'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <rect x="44" y="52" width="192" height="36" rx="8" fill="rgba(217, 119, 6, 0.14)" stroke="rgba(217, 119, 6, 0.38)" stroke-width="1.2" />
      <line x1="36" y1="94" x2="244" y2="94" :stroke="pal.dash" stroke-width="1.5" stroke-dasharray="6 6" />
      <rect x="44" y="100" width="192" height="38" rx="8" fill="rgba(5, 150, 105, 0.14)" stroke="rgba(5, 150, 105, 0.4)" stroke-width="1.2" />

      <circle cx="140" cy="44" r="14" :fill="pal.head" :stroke="pal.body" stroke-width="2" />
      <g class="tour-shrug-motion">
        <path d="M90 94 Q140 84 190 94" fill="none" :stroke="pal.accent" stroke-width="4" stroke-linecap="round" />
        <circle cx="90" cy="94" r="6" :fill="pal.warm" :stroke="pal.head" stroke-width="2" />
        <circle cx="190" cy="94" r="6" :fill="pal.warm" :stroke="pal.head" stroke-width="2" />
      </g>

      <path d="M58 82 V62 M53 67 L58 62 L63 67" fill="none" :stroke="pal.warm" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M222 106 V126 M217 121 L222 126 L227 121" fill="none" :stroke="pal.accent" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>

    <!-- 4. Mechanism 2: Scapular W-Retraction -->
    <svg v-else-if="visualId === 'scapular-w'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <circle cx="140" cy="92" r="64" fill="rgba(5, 150, 105, 0.12)" :stroke="pal.accent" stroke-opacity="0.45" stroke-width="2" class="tour-aura-pulse" />
      <circle cx="140" cy="92" r="40" fill="rgba(5, 150, 105, 0.12)" :stroke="pal.accent" stroke-opacity="0.65" stroke-width="1.5" />
      <circle cx="72" cy="56" r="6" :fill="pal.accent" class="tour-pulse" />
      <circle cx="208" cy="56" r="6" :fill="pal.accent" class="tour-pulse" />
      <circle cx="64" cy="120" r="5" :fill="pal.body" class="tour-pulse" />
      <circle cx="216" cy="120" r="5" :fill="pal.body" class="tour-pulse" />

      <circle cx="140" cy="52" r="13" :fill="pal.head" :stroke="pal.body" stroke-width="2" />
      <path d="M84 72 L96 114 L122 92 L158 92 L184 114 L196 72" fill="none" :stroke="pal.accent" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="122" cy="92" r="4.5" :fill="pal.body" />
      <circle cx="158" cy="92" r="4.5" :fill="pal.body" />
      <circle cx="96" cy="114" r="4.5" :fill="pal.accent" />
      <circle cx="184" cy="114" r="4.5" :fill="pal.accent" />
    </svg>

    <!-- 5. Mechanism 3: Cervical Chin Tuck -->
    <svg v-else-if="visualId === 'cervical-tuck'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <circle cx="140" cy="88" r="48" fill="none" :stroke="pal.dash" stroke-width="2" />
      <circle cx="140" cy="88" r="36" fill="rgba(5, 150, 105, 0.1)" :stroke="pal.accent" stroke-width="2.5" />
      <line x1="140" y1="28" x2="140" y2="148" :stroke="pal.accent" stroke-opacity="0.4" stroke-width="1.5" stroke-dasharray="4 4" />
      <line x1="82" y1="88" x2="198" y2="88" :stroke="pal.accent" stroke-opacity="0.4" stroke-width="1.5" stroke-dasharray="4 4" />

      <circle cx="164" cy="88" r="14" fill="none" :stroke="pal.warm" stroke-opacity="0.55" stroke-width="1.8" stroke-dasharray="3 3" />
      <circle cx="140" cy="88" r="15" :fill="pal.head" :stroke="pal.accent" stroke-width="2.5" />
      <path d="M174 88 H156 M161 83 L156 88 L161 93" fill="none" :stroke="pal.accent" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>

    <!-- 6. Mechanism 4: Thoracic Mobility Gates -->
    <svg v-else-if="visualId === 'thoracic-rotation'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <rect x="40" y="42" width="38" height="92" rx="19" fill="rgba(5, 150, 105, 0.16)" :stroke="pal.accent" stroke-width="2.5" />
      <rect x="202" y="42" width="38" height="92" rx="19" fill="rgba(5, 150, 105, 0.04)" :stroke="pal.dash" stroke-width="2" />
      <circle cx="140" cy="88" r="18" :fill="pal.head" :stroke="pal.body" stroke-width="2" />
      <path d="M96 88 H184" :stroke="pal.accent" stroke-width="3.5" stroke-linecap="round" class="tour-rotate-gentle" />
      <path d="M84 88 L64 88 M70 82 L64 88 L70 94" fill="none" :stroke="pal.accent" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M196 88 L216 88 M210 82 L216 88 L210 94" fill="none" :stroke="pal.muted" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>

    <!-- 7. Mechanism 5: 4-6 Parasympathetic Breath -->
    <svg v-else-if="visualId === 'vagal-breath'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <path
        d="M24 122 C62 122, 78 56, 114 56 C154 56, 186 122, 256 122"
        fill="none"
        :stroke="pal.accent"
        stroke-width="3.5"
        stroke-linecap="round"
      />
      <path
        d="M24 122 C62 122, 78 56, 114 56"
        fill="none"
        :stroke="pal.warm"
        stroke-width="3.5"
        stroke-linecap="round"
      />
      <circle cx="114" cy="56" r="6.5" :fill="pal.head" :stroke="pal.accent" stroke-width="2.5" class="tour-pulse" />
      <text x="72" y="42" text-anchor="middle" :fill="pal.warm" font-size="11" font-weight="600" font-family="'JetBrains Mono', monospace">
        4s INHALE
      </text>
      <text x="196" y="82" text-anchor="middle" :fill="pal.accent" font-size="11" font-weight="600" font-family="'JetBrains Mono', monospace">
        6s EXHALE
      </text>
    </svg>

    <!-- 8. Progression, Readiness & Deep Biomechanics -->
    <svg v-else-if="visualId === 'progression'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <rect x="34" y="24" width="212" height="122" rx="14" :fill="pal.card" :stroke="pal.dash" stroke-width="1.5" />
      <text x="50" y="48" :fill="pal.muted" font-size="10.5" font-family="'DM Sans', sans-serif">Body Energy &amp; Symmetry</text>
      <text x="230" y="48" text-anchor="end" :fill="pal.accent" font-size="12" font-weight="700" font-family="'JetBrains Mono', monospace">94%</text>
      <polyline
        points="50,116 92,104 134,88 176,74 226,62"
        fill="none"
        :stroke="pal.accent"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx="92" cy="104" r="4" :fill="pal.warm" />
      <circle cx="134" cy="88" r="4" :fill="pal.accent" />
      <circle cx="176" cy="74" r="4" :fill="pal.accent" />
      <circle cx="226" cy="62" r="5" :fill="pal.head" :stroke="pal.accent" stroke-width="2" />
    </svg>

    <!-- 8b. Mechanism 6: Standing Glute & Hip Reset -->
    <svg v-else-if="visualId === 'standing-reset'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <line x1="56" y1="142" x2="224" y2="142" :stroke="pal.dash" stroke-width="2" stroke-linecap="round" />
      <circle cx="140" cy="40" r="12" :fill="pal.head" :stroke="pal.body" stroke-width="2" />
      <line x1="140" y1="52" x2="140" y2="96" :stroke="pal.accent" stroke-width="3.5" stroke-linecap="round" />
      <path d="M114 68 L140 62 L166 68" fill="none" :stroke="pal.accent" stroke-width="3" stroke-linecap="round" />
      <path d="M126 140 L134 96 H146 L154 140" fill="none" :stroke="pal.body" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <ellipse cx="140" cy="96" rx="26" ry="12" fill="rgba(5, 150, 105, 0.16)" :stroke="pal.accent" stroke-width="1.8" class="tour-aura-pulse" />
      <path d="M84 114 V72 M78 78 L84 72 L90 78" fill="none" :stroke="pal.accent" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M196 114 V72 M190 78 L196 72 L202 78" fill="none" :stroke="pal.accent" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>

    <!-- 8c. Mechanism 7: Hands & Fingers Soft Fist -> Finger Bloom -->
    <svg v-else-if="visualId === 'hand-relief'" viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <circle cx="140" cy="96" r="60" fill="rgba(5, 150, 105, 0.1)" :stroke="pal.accent" stroke-opacity="0.45" stroke-width="2" class="tour-aura-pulse" />
      <g class="tour-hand-bloom">
        <!-- Palm -->
        <path
          d="M118 134 C112 118, 112 96, 118 86 L162 86 C168 96, 168 118, 162 134 Z"
          :fill="pal.head"
          :stroke="pal.accent"
          stroke-width="2.4"
          stroke-linejoin="round"
        />
        <!-- 5 Fanned Fingers -->
        <line x1="116" y1="112" x2="90" y2="88" :stroke="pal.accent" stroke-width="3.2" stroke-linecap="round" />
        <line x1="122" y1="88" x2="108" y2="48" :stroke="pal.accent" stroke-width="3.2" stroke-linecap="round" />
        <line x1="138" y1="86" x2="138" y2="38" :stroke="pal.accent" stroke-width="3.4" stroke-linecap="round" />
        <line x1="152" y1="88" x2="168" y2="46" :stroke="pal.accent" stroke-width="3.2" stroke-linecap="round" />
        <line x1="163" y1="96" x2="188" y2="66" :stroke="pal.accent" stroke-width="3" stroke-linecap="round" />
        <!-- Fingertip Glow Nodes -->
        <circle cx="90" cy="88" r="4.5" :fill="pal.warm" />
        <circle cx="108" cy="48" r="4.5" :fill="pal.accent" />
        <circle cx="138" cy="38" r="5" :fill="pal.accent" />
        <circle cx="168" cy="46" r="4.5" :fill="pal.accent" />
        <circle cx="188" cy="66" r="4.5" :fill="pal.warm" />
      </g>
    </svg>

    <!-- 9. Ready to Launch -->
    <svg v-else viewBox="0 0 280 175" class="relative z-10 w-full flex-1">
      <circle cx="140" cy="88" r="56" fill="rgba(5, 150, 105, 0.14)" :stroke="pal.accent" stroke-opacity="0.5" stroke-width="2" class="tour-aura-pulse" />
      <rect x="104" y="52" width="72" height="72" rx="18" :fill="pal.card" :stroke="pal.accent" stroke-width="2" />
      <path d="M118 96 C126 87, 134 87, 140 91 C146 87, 154 87, 162 96" fill="none" :stroke="pal.accent" stroke-width="3.2" stroke-linecap="round" />
      <line x1="140" y1="70" x2="140" y2="104" :stroke="pal.body" stroke-width="2.2" stroke-linecap="round" />
      <circle cx="140" cy="70" r="5" :fill="pal.body" />
    </svg>

    <!-- Localized Diagram Caption -->
    <div class="relative z-10 text-center text-[11px] font-medium text-[var(--df-text-secondary)] pt-1">
      {{
        localeStore.t(
          visualId === 'shrug-drop'
            ? 'tour.visual.shrug'
            : visualId === 'scapular-w'
              ? 'tour.visual.scapular'
              : visualId === 'cervical-tuck'
                ? 'tour.visual.cervical'
                : visualId === 'thoracic-rotation'
                  ? 'tour.visual.thoracic'
                  : visualId === 'vagal-breath'
                    ? 'tour.visual.breath'
                    : visualId === 'standing-reset'
                      ? 'tour.visual.standing'
                      : visualId === 'hand-relief'
                        ? 'tour.visual.handRelief'
                        : `tour.visual.${visualId}`
        )
      }}
    </div>
  </div>
</template>
