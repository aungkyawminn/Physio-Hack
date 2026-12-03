<script setup>
import { computed, ref } from 'vue';
import { Eye, EyeOff, Hand, Wind, CircleStop, Compass, CheckCircle2 } from 'lucide-vue-next';
import { useLocaleStore } from '../../stores/localeStore.js';

const props = defineProps({
  cockpitState: {
    type: Object,
    required: true,
  },
  inputMode: {
    type: String,
    default: 'camera',
  },
  activeCueKey: {
    type: String,
    default: 'gameroom.cue.driveSteer',
  },
  simButtons: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits([
  'sim-control',
  'wheel-drag',
  'set-transmission-mode',
  'set-gear',
  'toggle-drive-state',
  'set-drive-state',
  'finish',
]);

const localeStore = useLocaleStore();

const mirrorCanvasRef = ref(null);
const showMirror = ref(true);
const isDraggingWheel = ref(false);
let dragPointerId = null;
let dragStartX = 0;

// Inner speedometer arc (radius 37, ~220 deg sweep) & outer RPM tachometer arc (radius 45)
const SPEED_ARC_LEN = 144;
const RPM_ARC_LEN = 176;
const speedArcOffset = computed(() => {
  const ratio = Math.max(0, Math.min(1, props.cockpitState?.speedRatio ?? 0));
  return Math.round(SPEED_ARC_LEN * (1 - ratio) * 10) / 10;
});
const rpmArcOffset = computed(() => {
  const ratio = Math.max(0, Math.min(1, props.cockpitState?.rpmRatio ?? 0.2));
  return Math.round(RPM_ARC_LEN * (1 - ratio) * 10) / 10;
});

const isNeutral = computed(() => props.cockpitState?.driveState === 'neutral');
const isManualTrans = computed(() => props.cockpitState?.transmissionMode === 'manual');
const activeGear = computed(() => props.cockpitState?.gear ?? 1);
const gearBadgeText = computed(() => {
  if (isNeutral.value) return 'N';
  return isManualTrans.value ? `G${activeGear.value}` : `A${activeGear.value}`;
});
const gearModeLabel = computed(() => {
  const key = props.cockpitState?.gearLabelKey || 'gameroom.drive.gear1Name';
  return localeStore.t(key);
});

const wheelRotationDeg = computed(() => props.cockpitState?.wheelAngleDeg ?? 0);
const absAngleDeg = computed(() => Math.round(Math.abs(wheelRotationDeg.value)));

const steeringDirectionLabel = computed(() => {
  const deg = wheelRotationDeg.value;
  if (deg <= -4) return `◀ ${Math.round(Math.abs(deg))}°`;
  if (deg >= 4) return `${Math.round(Math.abs(deg))}° ▶`;
  return localeStore.t('gameroom.drive.centered');
});

const gripStatusInfo = computed(() => {
  const status = props.cockpitState?.gripStatus || 'searching';
  if (status === 'locked-2h') {
    return {
      label: localeStore.t('gameroom.drive.gripLocked2H'),
      toneClass: 'text-emerald-300',
    };
  }
  if (status === 'one-hand') {
    return {
      label: localeStore.t('gameroom.drive.gripOneHand'),
      toneClass: 'text-amber-300',
    };
  }
  if (status === 'sim') {
    return {
      label: localeStore.t('gameroom.drive.gripSimWheel'),
      toneClass: 'text-emerald-300',
    };
  }
  return {
    label: localeStore.t('gameroom.drive.gripSearching'),
    toneClass: 'text-amber-200',
  };
});

const pedalBadge = computed(() => {
  const p = props.cockpitState?.pedalState || 'cruise';
  if (p === 'brake') {
    return {
      label: localeStore.t('gameroom.drive.pedalBrake'),
      toneClass: 'text-rose-300',
      icon: CircleStop,
    };
  }
  if (isNeutral.value || p === 'coast') {
    return {
      label: localeStore.t('gameroom.drive.pedalCoast'),
      toneClass: 'text-sky-300',
      icon: Wind,
    };
  }
  if (isManualTrans.value) {
    return {
      label: gearModeLabel.value,
      toneClass:
        activeGear.value === 3
          ? 'text-amber-300'
          : activeGear.value === 1
            ? 'text-sky-300'
            : 'text-emerald-300',
      icon: activeGear.value === 3 ? Wind : Compass,
    };
  }
  if (p === 'boost') {
    return {
      label: localeStore.t('gameroom.drive.pedalBoost'),
      toneClass: 'text-amber-300',
      icon: Wind,
    };
  }
  return {
    label: localeStore.t('gameroom.drive.pedalCruise'),
    toneClass: 'text-emerald-300',
    icon: Compass,
  };
});

const activePromptText = computed(() => {
  if (props.cockpitState?.postureHintKey) {
    return localeStore.t(props.cockpitState.postureHintKey);
  }
  return localeStore.t(props.activeCueKey || 'gameroom.cue.driveSteer');
});

const laneDotLeftPct = computed(() => {
  const norm = Math.max(-1, Math.min(1, props.cockpitState?.laneNorm ?? 0));
  return Math.round((50 + norm * 40) * 10) / 10;
});

function handFillColor(hand) {
  if (!hand?.detected) return 'rgba(15, 23, 42, 0.55)';
  if (hand.gesture === 'brake') return '#F43F5E';
  if (hand.gesture === 'boost') return '#F59E0B';
  return '#10B981';
}

function handStrokeColor(hand) {
  if (!hand?.detected) return 'rgba(248, 250, 252, 0.45)';
  if (hand.gesture === 'brake') return '#FECDD3';
  if (hand.gesture === 'boost') return '#FEF08A';
  return '#A7F3D0';
}

// Interactive direct drag on the steering wheel (Sim Mode or touch/mouse grab)
function onWheelPointerDown(e) {
  if (props.inputMode !== 'simulated') return;
  isDraggingWheel.value = true;
  dragPointerId = e.pointerId;
  dragStartX = e.clientX;
  e.currentTarget?.setPointerCapture?.(e.pointerId);
}

function onWheelPointerMove(e) {
  if (!isDraggingWheel.value || e.pointerId !== dragPointerId) return;
  const dx = e.clientX - dragStartX;
  const steer = Math.max(-1, Math.min(1, dx / 88));
  emit('wheel-drag', steer);
}

function onWheelPointerUp(e) {
  if (!isDraggingWheel.value) return;
  isDraggingWheel.value = false;
  if (dragPointerId !== null) {
    e.currentTarget?.releasePointerCapture?.(dragPointerId);
    dragPointerId = null;
  }
  emit('wheel-drag', null);
}

defineExpose({
  getMirrorCanvas: () => (showMirror.value ? mirrorCanvasRef.value : null),
});
</script>

<template>
  <div
    data-testid="coastal-cockpit-hud"
    class="w-full max-w-[892px] mx-auto flex flex-col items-center gap-5 select-none"
  >
    <!-- Single-Line Live Driving Guidance Strip (Zero Pills, High Contrast over 3D Road) -->
    <div
      data-testid="coastal-drive-cue-bar"
      class="inline-flex items-center gap-2 rounded-xl bg-[#0B151A]/90 border border-white/15 px-3.5 py-1 text-xs font-medium text-slate-100 shadow-lg"
    >
      <Hand
        :class="[
          'w-3.5 h-3.5 shrink-0',
          cockpitState.gripStatus === 'locked-2h' || cockpitState.gripStatus === 'sim'
            ? 'text-emerald-400'
            : 'text-amber-300',
        ]"
      />
      <span>{{ activePromptText }}</span>
      <span aria-hidden="true" class="text-white/25">·</span>
      <span :class="['font-semibold whitespace-nowrap', gripStatusInfo.toneClass]">
        {{ gripStatusInfo.label }}
      </span>
    </div>

    <!-- Sculpted Coastal Roadster Dashboard Console (Zero backdrop-blur over WebGL) -->
    <div
      class="pointer-events-auto w-full rounded-t-3xl rounded-b-2xl bg-[#0B151A]/94 border border-white/15 px-3.5 sm:px-5 py-2.5 shadow-2xl grid grid-cols-1 md:grid-cols-[1fr_auto_auto_1fr] items-center gap-3"
    >
      <!-- LEFT POD: Dual-Ring RPM Tachometer + Speedometer + Auto/1-2-3 Gear Shifter -->
      <div class="hidden md:flex items-center gap-3 min-w-0">
        <!-- Speedometer & Outer RPM Radial Dial -->
        <div
          data-testid="coastal-speedometer"
          class="relative w-[92px] h-[82px] shrink-0 flex flex-col items-center justify-center"
        >
          <svg viewBox="0 0 108 92" class="w-full h-full overflow-visible" aria-hidden="true">
            <!-- Outer RPM tachometer track -->
            <path
              d="M 14 75 A 45 45 0 1 1 94 75"
              fill="none"
              stroke="rgba(148, 163, 184, 0.16)"
              stroke-width="3.2"
              stroke-linecap="round"
            />
            <!-- Active outer RPM arc -->
            <path
              data-testid="coastal-rpm-arc"
              d="M 14 75 A 45 45 0 1 1 94 75"
              fill="none"
              :stroke="
                (cockpitState.rpmRatio ?? 0) >= 0.8
                  ? '#FBBF24'
                  : (cockpitState.rpmRatio ?? 0) >= 0.55
                    ? '#38BDF8'
                    : '#34D399'
              "
              stroke-width="3.2"
              stroke-linecap="round"
              :stroke-dasharray="RPM_ARC_LEN"
              :stroke-dashoffset="rpmArcOffset"
              class="transition-all duration-100"
            />
            <!-- Inner speed track arc -->
            <path
              d="M 21 71 A 37 37 0 1 1 87 71"
              fill="none"
              stroke="rgba(148, 163, 184, 0.22)"
              stroke-width="6.5"
              stroke-linecap="round"
            />
            <!-- Active inner speed arc -->
            <path
              v-if="(cockpitState.speedRatio ?? 0) > 0.01"
              d="M 21 71 A 37 37 0 1 1 87 71"
              fill="none"
              :stroke="
                cockpitState.pedalState === 'brake'
                  ? '#FB7185'
                  : isNeutral
                    ? '#38BDF8'
                    : cockpitState.pedalState === 'boost' || activeGear === 3
                      ? '#FBBF24'
                      : '#34D399'
              "
              stroke-width="6.5"
              stroke-linecap="round"
              :stroke-dasharray="SPEED_ARC_LEN"
              :stroke-dashoffset="speedArcOffset"
              class="transition-all duration-100"
            />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center pt-1 tabular-nums">
            <span
              data-testid="coastal-speed-value"
              class="font-mono-tabular text-[22px] font-bold text-white leading-none"
            >
              {{ cockpitState.speedKmh }}
            </span>
            <span class="text-[8.5px] uppercase tracking-wider text-slate-400 mt-0.5">
              km/h
            </span>
            <span
              data-testid="coastal-gear-badge"
              :class="[
                'mt-1 px-1.5 py-px rounded text-[10px] font-mono-tabular font-bold leading-tight border',
                isNeutral
                  ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                  : isManualTrans
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
              ]"
            >
              {{ gearBadgeText }}
            </span>
          </div>
        </div>

        <!-- Transmission Shifter (Auto / G1 / G2 / G3) + Road Lane Ribbon -->
        <div class="min-w-0 flex-1 space-y-1.5">
          <!-- Mode & Speed State Readout -->
          <div class="flex items-center justify-between gap-1 text-[11px] font-semibold tabular-nums">
            <div class="flex items-center gap-1 min-w-0">
              <component :is="pedalBadge.icon" :class="['w-3.5 h-3.5 shrink-0', pedalBadge.toneClass]" />
              <span data-testid="coastal-pedal-status" :class="['truncate', pedalBadge.toneClass]">
                {{ pedalBadge.label }}
              </span>
            </div>
            <span class="font-mono-tabular text-[10px] text-slate-300 shrink-0">
              {{ steeringDirectionLabel }}
            </span>
          </div>

          <!-- Compact Tactile Gear Selector Bar (Auto | 1 | 2 | 3) -->
          <div
            role="group"
            :aria-label="localeStore.t('gameroom.drive.gearAria')"
            class="flex items-center gap-1"
          >
            <button
              type="button"
              tabindex="-1"
              data-testid="coastal-trans-auto"
              :title="localeStore.t('gameroom.drive.transToggleTitle')"
              :class="[
                'h-6 px-2 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors',
                !isNeutral && !isManualTrans
                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                  : 'bg-slate-800/90 border-white/15 text-slate-300 hover:bg-slate-700',
              ]"
              @click="emit('set-transmission-mode', 'auto')"
            >
              {{ localeStore.t('gameroom.drive.transAuto') }}
            </button>
            <button
              v-for="g in [1, 2, 3]"
              :key="g"
              type="button"
              tabindex="-1"
              :data-testid="`coastal-gear-${g}`"
              :class="[
                'h-6 w-7 rounded-md font-mono-tabular text-[11px] font-bold border cursor-pointer transition-colors',
                !isNeutral && activeGear === g
                  ? isManualTrans
                    ? 'bg-amber-500/30 border-amber-400/70 text-amber-100'
                    : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-slate-800/80 border-white/10 text-slate-400 hover:bg-slate-700 hover:text-slate-100',
              ]"
              @click="emit('set-gear', g)"
            >
              {{ g }}
            </button>
          </div>

          <!-- Compact Asphalt Lane Alignment Ribbon -->
          <div
            class="relative h-2 w-full rounded-full bg-slate-800/90 border border-white/10 overflow-hidden"
            aria-hidden="true"
          >
            <!-- Center dashed lane reference -->
            <div class="absolute left-1/2 top-0 bottom-0 w-px bg-amber-400/50 -translate-x-1/2" />
            <!-- Live car position marker -->
            <div
              class="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-1.5 rounded-full bg-teal-300 border border-white/80 transition-all duration-75"
              :style="{ left: `${laneDotLeftPct}%` }"
            />
          </div>
        </div>
      </div>

      <!-- CENTERPIECE: Tactile Roadster Steering Wheel with Anatomical Left & Right Gripping Hands -->
      <div class="flex flex-col items-center justify-center">
        <div
          data-testid="drive-wheel-telemetry"
          :class="[
            'relative w-[208px] h-[132px] -mt-2 flex items-center justify-center',
            inputMode === 'simulated' ? 'cursor-grab active:cursor-grabbing' : '',
          ]"
          @pointerdown="onWheelPointerDown"
          @pointermove="onWheelPointerMove"
          @pointerup="onWheelPointerUp"
          @pointercancel="onWheelPointerUp"
        >
          <svg
            viewBox="0 0 250 198"
            class="w-[224px] h-[176px] overflow-visible"
            role="img"
            :aria-label="`${localeStore.t('gameroom.drive.wheelAria')} ${absAngleDeg}°`"
          >
            <!-- Static Outer Turn Angle Reference Arc (Fixed to Dash Binnacle) -->
            <path
              d="M 48 64 A 86 86 0 0 1 202 64"
              fill="none"
              stroke="rgba(226, 232, 240, 0.2)"
              stroke-width="3"
              stroke-linecap="round"
            />
            <!-- Center 12-o'clock Fixed Reference Triangle -->
            <polygon points="125,20 119,10 131,10" fill="#F59E0B" opacity="0.95" />

            <!-- ROTATING STEERING WHEEL GROUP (Rotates directly with hand air-wheel / sim steer) -->
            <g
              data-testid="coastal-steering-wheel-rotor"
              :style="{
                transform: `rotate(${wheelRotationDeg}deg)`,
                transformOrigin: '125px 106px',
              }"
              class="transition-transform duration-75 ease-out"
            >
              <!-- Soft Brake Glow Ring (visible when Soft-Fist Brake is held) -->
              <circle
                v-if="cockpitState.pedalState === 'brake'"
                cx="125"
                cy="106"
                r="76"
                fill="none"
                stroke="#FB7185"
                stroke-width="4.5"
                stroke-dasharray="90 390"
                stroke-dashoffset="-165"
                opacity="0.9"
              />

              <!-- Golden Breeze Glow Arcs (visible when Open-Palm Boost is held) -->
              <circle
                v-if="cockpitState.pedalState === 'boost'"
                cx="125"
                cy="106"
                r="78"
                fill="none"
                stroke="#FBBF24"
                stroke-width="3.8"
                stroke-dasharray="104 380"
                stroke-dashoffset="52"
                opacity="0.92"
              />

              <!-- Outer Wood/Leather Stitched Rim -->
              <circle
                cx="125"
                cy="106"
                r="67"
                fill="none"
                stroke="#1C1917"
                stroke-width="16"
              />
              <circle
                cx="125"
                cy="106"
                r="67"
                fill="none"
                stroke="#B8713E"
                stroke-width="11.5"
              />
              <!-- Specular highlight on walnut wood rim -->
              <circle
                cx="125"
                cy="106"
                r="67"
                fill="none"
                stroke="rgba(255, 243, 214, 0.28)"
                stroke-width="2"
                stroke-dasharray="78 360"
                stroke-dashoffset="26"
              />

              <!-- 12-O'Clock Top Centering Stripe on Wheel Rim -->
              <rect
                x="121"
                y="31"
                width="8"
                height="16"
                rx="3"
                fill="#F59E0B"
                stroke="#1C1917"
                stroke-width="1.4"
              />

              <!-- Brushed Aluminum 3-Spoke Core -->
              <path
                d="M 64 102 L 109 102 L 109 111 L 64 111 Z"
                fill="#CBD5E1"
                stroke="#475569"
                stroke-width="1"
              />
              <path
                d="M 141 102 L 186 102 L 186 111 L 141 111 Z"
                fill="#CBD5E1"
                stroke="#475569"
                stroke-width="1"
              />
              <path
                d="M 119 119 L 131 119 L 133 169 L 117 169 Z"
                fill="#94A3B8"
                stroke="#475569"
                stroke-width="1"
              />

              <!-- Sculpted Center Horn Cap with Coastal Crest -->
              <circle
                cx="125"
                cy="106"
                r="21"
                fill="#132229"
                stroke="#E2E8F0"
                stroke-width="2.2"
              />
              <circle
                cx="125"
                cy="106"
                r="14.5"
                fill="#0D191F"
                stroke="rgba(245, 158, 11, 0.58)"
                stroke-width="1.2"
              />
              <path
                d="M 115 108 Q 120 101 125 107 T 135 106"
                fill="none"
                stroke="#34D399"
                stroke-width="2.2"
                stroke-linecap="round"
              />

              <!-- LEFT ANATOMICAL HAND GRIPPING 9 O'CLOCK RIM -->
              <g data-testid="coastal-left-hand-grip" transform="translate(58, 106)">
                <!-- Ghostly dashed target hand silhouette when searching for Left Hand -->
                <g v-if="!cockpitState.leftHand.detected" opacity="0.88">
                  <path
                    d="M -17 -19 C -22 -14, -22 14, -15 21 L -3 23 C 5 23, 9 17, 9 8 L 9 -11 C 9 -18, 3 -22, -6 -22 Z"
                    fill="rgba(15, 23, 42, 0.65)"
                    stroke="#FBBF24"
                    stroke-width="2"
                    stroke-dasharray="4 3"
                  />
                  <rect
                    x="7"
                    y="-8"
                    width="13"
                    height="7.5"
                    rx="3.75"
                    fill="rgba(15, 23, 42, 0.65)"
                    stroke="#FBBF24"
                    stroke-width="1.6"
                    stroke-dasharray="3 2"
                  />
                  <text x="-6" y="4" text-anchor="middle" font-size="10" font-weight="800" fill="#FDE68A">L</text>
                </g>

                <!-- Active Sculpted Human/Gloved Hand Holding 9 O'Clock Rim -->
                <g v-else>
                  <!-- Open-Palm Breeze Boost: 4 outstretched fanned fingers + golden wind streaks -->
                  <g v-if="cockpitState.leftHand.gesture === 'boost'">
                    <path
                      d="M -12 -14 L -31 -24 M -15 -5 L -35 -9 M -15 5 L -34 10 M -11 14 L -28 24"
                      stroke="#FEF08A"
                      stroke-width="5.2"
                      stroke-linecap="round"
                    />
                    <path
                      d="M -12 -14 L -31 -24 M -15 -5 L -35 -9 M -15 5 L -34 10 M -11 14 L -28 24"
                      :stroke="handFillColor(cockpitState.leftHand)"
                      stroke-width="3.2"
                      stroke-linecap="round"
                    />
                  </g>

                  <!-- Outer 4 Curled Fingers Wrapping Around the Steering Rim (Cruise / Brake) -->
                  <g v-else>
                    <rect
                      x="-20"
                      y="-21"
                      width="13"
                      height="9.2"
                      rx="4.5"
                      :fill="handFillColor(cockpitState.leftHand)"
                      :stroke="handStrokeColor(cockpitState.leftHand)"
                      stroke-width="1.6"
                    />
                    <rect
                      x="-22"
                      y="-10.5"
                      width="14.5"
                      height="9.4"
                      rx="4.6"
                      :fill="handFillColor(cockpitState.leftHand)"
                      :stroke="handStrokeColor(cockpitState.leftHand)"
                      stroke-width="1.6"
                    />
                    <rect
                      x="-22"
                      y="0.5"
                      width="14.5"
                      height="9.4"
                      rx="4.6"
                      :fill="handFillColor(cockpitState.leftHand)"
                      :stroke="handStrokeColor(cockpitState.leftHand)"
                      stroke-width="1.6"
                    />
                    <rect
                      x="-19"
                      y="11"
                      width="12.5"
                      height="8.8"
                      rx="4.4"
                      :fill="handFillColor(cockpitState.leftHand)"
                      :stroke="handStrokeColor(cockpitState.leftHand)"
                      stroke-width="1.6"
                    />
                  </g>

                  <!-- Palm & Back-of-Hand Cushion Wrapping Over Rim -->
                  <path
                    d="M -10 -18 C -14 -16, -15 16, -10 19 L 3 21 C 9 20, 12 14, 12 6 L 12 -9 C 12 -16, 7 -20, -1 -20 Z"
                    :fill="handFillColor(cockpitState.leftHand)"
                    :stroke="handStrokeColor(cockpitState.leftHand)"
                    stroke-width="2"
                  />

                  <!-- Opposable Thumb Resting Inward Across the Horizontal Spoke -->
                  <path
                    d="M 8 -9 L 21 -6 C 25 -5, 25 2, 20 3 L 8 2 Z"
                    :fill="handFillColor(cockpitState.leftHand)"
                    :stroke="handStrokeColor(cockpitState.leftHand)"
                    stroke-width="1.8"
                    stroke-linejoin="round"
                  />

                  <!-- Crisp Left-Hand Badge on Back of Hand -->
                  <text
                    x="-1"
                    y="4"
                    text-anchor="middle"
                    font-size="10"
                    font-weight="800"
                    fill="#052E16"
                  >
                    L
                  </text>
                </g>
              </g>

              <!-- RIGHT ANATOMICAL HAND GRIPPING 3 O'CLOCK RIM -->
              <g data-testid="coastal-right-hand-grip" transform="translate(192, 106)">
                <g v-if="!cockpitState.rightHand.detected" opacity="0.88">
                  <path
                    d="M 17 -19 C 22 -14, 22 14, 15 21 L 3 23 C -5 23, -9 17, -9 8 L -9 -11 C -9 -18, -3 -22, 6 -22 Z"
                    fill="rgba(15, 23, 42, 0.65)"
                    stroke="#FBBF24"
                    stroke-width="2"
                    stroke-dasharray="4 3"
                  />
                  <rect
                    x="-20"
                    y="-8"
                    width="13"
                    height="7.5"
                    rx="3.75"
                    fill="rgba(15, 23, 42, 0.65)"
                    stroke="#FBBF24"
                    stroke-width="1.6"
                    stroke-dasharray="3 2"
                  />
                  <text x="6" y="4" text-anchor="middle" font-size="10" font-weight="800" fill="#FDE68A">R</text>
                </g>

                <g v-else>
                  <!-- Open-Palm Breeze Boost: 4 outstretched fanned fingers + golden wind streaks -->
                  <g v-if="cockpitState.rightHand.gesture === 'boost'">
                    <path
                      d="M 12 -14 L 31 -24 M 15 -5 L 35 -9 M 15 5 L 34 10 M 11 14 L 28 24"
                      stroke="#FEF08A"
                      stroke-width="5.2"
                      stroke-linecap="round"
                    />
                    <path
                      d="M 12 -14 L 31 -24 M 15 -5 L 35 -9 M 15 5 L 34 10 M 11 14 L 28 24"
                      :stroke="handFillColor(cockpitState.rightHand)"
                      stroke-width="3.2"
                      stroke-linecap="round"
                    />
                  </g>

                  <!-- Outer 4 Curled Fingers Wrapping Around the Steering Rim -->
                  <g v-else>
                    <rect
                      x="7"
                      y="-21"
                      width="13"
                      height="9.2"
                      rx="4.5"
                      :fill="handFillColor(cockpitState.rightHand)"
                      :stroke="handStrokeColor(cockpitState.rightHand)"
                      stroke-width="1.6"
                    />
                    <rect
                      x="7.5"
                      y="-10.5"
                      width="14.5"
                      height="9.4"
                      rx="4.6"
                      :fill="handFillColor(cockpitState.rightHand)"
                      :stroke="handStrokeColor(cockpitState.rightHand)"
                      stroke-width="1.6"
                    />
                    <rect
                      x="7.5"
                      y="0.5"
                      width="14.5"
                      height="9.4"
                      rx="4.6"
                      :fill="handFillColor(cockpitState.rightHand)"
                      :stroke="handStrokeColor(cockpitState.rightHand)"
                      stroke-width="1.6"
                    />
                    <rect
                      x="6.5"
                      y="11"
                      width="12.5"
                      height="8.8"
                      rx="4.4"
                      :fill="handFillColor(cockpitState.rightHand)"
                      :stroke="handStrokeColor(cockpitState.rightHand)"
                      stroke-width="1.6"
                    />
                  </g>

                  <!-- Palm & Back-of-Hand Cushion Wrapping Over Rim -->
                  <path
                    d="M 10 -18 C 14 -16, 15 16, 10 19 L -3 21 C -9 20, -12 14, -12 6 L -12 -9 C -12 -16, -7 -20, 1 -20 Z"
                    :fill="handFillColor(cockpitState.rightHand)"
                    :stroke="handStrokeColor(cockpitState.rightHand)"
                    stroke-width="2"
                  />

                  <!-- Opposable Thumb Resting Inward Across the Horizontal Spoke -->
                  <path
                    d="M -8 -9 L -21 -6 C -25 -5, -25 2, -20 3 L -8 2 Z"
                    :fill="handFillColor(cockpitState.rightHand)"
                    :stroke="handStrokeColor(cockpitState.rightHand)"
                    stroke-width="1.8"
                    stroke-linejoin="round"
                  />

                  <text
                    x="1"
                    y="4"
                    text-anchor="middle"
                    font-size="10"
                    font-weight="800"
                    fill="#052E16"
                  >
                    R
                  </text>
                </g>
              </g>
            </g>
          </svg>
        </div>

        <!-- Mobile-Only Compact Speed + Gear + D/N Shifter Toggle + Angle Line -->
        <div class="flex md:hidden items-center gap-2 text-[11px] text-slate-200 tabular-nums mt-0.5">
          <strong class="font-mono-tabular text-emerald-300">{{ cockpitState.speedKmh }} km/h</strong>
          <span aria-hidden="true" class="text-white/30">·</span>
          <span
            :class="[
              'font-mono-tabular font-bold',
              isNeutral ? 'text-sky-300' : 'text-amber-200',
            ]"
          >
            {{ gearBadgeText }}
          </span>
          <button
            type="button"
            tabindex="-1"
            data-testid="coastal-gear-shifter-mobile"
            :aria-label="localeStore.t('gameroom.drive.shifterAria')"
            :class="[
              'px-2 py-0.5 rounded-md border text-[10px] font-mono-tabular font-bold cursor-pointer transition-colors',
              isNeutral
                ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200',
            ]"
            @click="emit('toggle-drive-state')"
          >
            {{ isNeutral ? 'N → D' : 'D → N' }}
          </button>
          <span aria-hidden="true" class="text-white/30">·</span>
          <span class="font-mono-tabular">{{ steeringDirectionLabel }}</span>
        </div>
      </div>

      <!-- VIRTUAL GEAR SHIFT LEVER (Roadster Gated D / N Console Beside Steering Wheel) -->
      <div class="hidden md:flex flex-col items-center justify-center">
        <button
          type="button"
          tabindex="-1"
          role="switch"
          :aria-checked="!isNeutral"
          :aria-label="localeStore.t('gameroom.drive.shifterAria')"
          :title="localeStore.t('gameroom.drive.shifterAria')"
          data-testid="coastal-gear-shifter"
          :data-drive-state="isNeutral ? 'neutral' : 'drive'"
          class="group relative w-[88px] rounded-2xl bg-[#071015] hover:bg-[#0B1820] border border-white/15 px-2 py-1.5 shadow-inner flex flex-col items-center gap-1 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
          @click="emit('toggle-drive-state')"
        >
          <!-- Single-Line Micro Header -->
          <div class="w-full flex items-center justify-between gap-1 text-[8px] font-semibold uppercase tracking-wide text-slate-400 whitespace-nowrap">
            <span>{{ localeStore.t('gameroom.drive.shifterLabel') }}</span>
            <span class="font-mono-tabular text-slate-500">[N]</span>
          </div>

          <!-- Gated Chrome Track + Sliding Walnut Lever -->
          <div class="relative w-full h-[64px] rounded-xl bg-slate-950/95 border border-white/10 flex items-center justify-between px-2.5 overflow-hidden">
            <!-- Left Gate Letters: D (Top) & N (Bottom) -->
            <div class="flex flex-col justify-between h-[44px] font-mono-tabular text-[12px] font-black leading-none">
              <span
                :class="[
                  'transition-colors duration-150',
                  !isNeutral ? 'text-emerald-300' : 'text-slate-600',
                ]"
              >
                D
              </span>
              <span
                :class="[
                  'transition-colors duration-150',
                  isNeutral ? 'text-sky-300' : 'text-slate-600',
                ]"
              >
                N
              </span>
            </div>

            <!-- Recessed Metallic Shift Slot + Chrome Lever Stalk + Sliding Knob -->
            <div class="relative w-[30px] h-[52px] flex items-center justify-center">
              <!-- Dark Recessed Vertical Channel -->
              <div class="w-[8px] h-[44px] rounded-full bg-[#03070A] border border-slate-700/80 shadow-inner" />
              <!-- Upper & Lower Detent Notches -->
              <div
                :class="[
                  'absolute top-[8px] w-[16px] h-[2px] rounded-full transition-colors',
                  !isNeutral ? 'bg-emerald-400/85' : 'bg-slate-700/60',
                ]"
              />
              <div
                :class="[
                  'absolute bottom-[8px] w-[16px] h-[2px] rounded-full transition-colors',
                  isNeutral ? 'bg-sky-400/85' : 'bg-slate-700/60',
                ]"
              />

              <!-- Brushed Chrome Shift Stalk Anchored at Center Boot -->
              <div
                aria-hidden="true"
                :class="[
                  'absolute left-1/2 -translate-x-1/2 w-[4px] rounded-full bg-gradient-to-r from-slate-400 via-slate-100 to-slate-500 transition-all duration-200 ease-out',
                  isNeutral ? 'top-[24px] h-[16px]' : 'top-[12px] h-[16px]',
                ]"
              />

              <!-- Sliding Sculpted Walnut / Sky-Cyan Roadster Shift Knob -->
              <div
                data-testid="coastal-shifter-knob"
                :class="[
                  'absolute left-1/2 -translate-x-1/2 top-[3px] flex flex-col items-center transition-transform duration-200 ease-out',
                  isNeutral ? 'translate-y-[25px]' : 'translate-y-0',
                ]"
              >
                <div
                  :class="[
                    'w-[22px] h-[21px] rounded-full border-2 shadow-md flex items-center justify-center transition-colors duration-150',
                    isNeutral
                      ? 'bg-gradient-to-b from-sky-300 via-sky-500 to-sky-700 border-sky-200/85'
                      : 'bg-gradient-to-b from-[#D99B66] via-[#B8713E] to-[#6B3D1E] border-amber-200/85',
                  ]"
                >
                  <span class="font-mono-tabular text-[9.5px] font-black text-slate-950 leading-none">
                    {{ isNeutral ? 'N' : 'D' }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Active Mode Caption -->
          <span
            data-testid="coastal-shifter-state"
            :class="[
              'text-[10px] font-semibold leading-none transition-colors',
              isNeutral ? 'text-sky-300' : 'text-emerald-300',
            ]"
          >
            {{
              isNeutral
                ? localeStore.t('gameroom.drive.shiftNeutral')
                : localeStore.t('gameroom.drive.shiftDrive')
            }}
          </span>
        </button>
      </div>

      <!-- RIGHT POD: Live Hand-Alignment Mirror (Webcam Mode) OR Unified Sim Controls -->
      <div class="flex items-center justify-center md:justify-end gap-2">
        <!-- WEBCAM MODE: Live Mirrored Hand-Wheel Alignment Monitor -->
        <template v-if="inputMode === 'camera'">
          <div class="flex flex-col items-end gap-1.5">
            <div
              v-if="showMirror"
              data-testid="coastal-hand-mirror"
              class="relative w-[166px] h-[94px] rounded-xl overflow-hidden border border-white/15 bg-[#081116] shadow-inner"
            >
              <canvas
                ref="mirrorCanvasRef"
                width="332"
                height="188"
                class="block w-full h-full"
              />
              <span
                class="absolute top-1 left-1.5 text-[9px] font-semibold uppercase tracking-wider text-slate-200/90 pointer-events-none"
              >
                {{ localeStore.t('gameroom.drive.handMirrorLabel') }}
              </span>
            </div>

            <div class="flex items-center gap-1.5">
              <button
                type="button"
                tabindex="-1"
                data-testid="coastal-mirror-toggle"
                class="h-7 px-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
                @click="showMirror = !showMirror"
              >
                <EyeOff v-if="showMirror" class="w-3 h-3" />
                <Eye v-else class="w-3 h-3" />
                <span>
                  {{
                    showMirror
                      ? localeStore.t('gameroom.drive.hideMirror')
                      : localeStore.t('gameroom.drive.showMirror')
                  }}
                </span>
              </button>

              <button
                type="button"
                tabindex="-1"
                data-testid="firefly-finish-btn"
                class="h-7 px-2.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
                @click="emit('finish')"
              >
                <CheckCircle2 class="w-3 h-3" />
                <span>{{ localeStore.t('hud.finishSave') }}</span>
              </button>
            </div>
          </div>
        </template>

        <!-- SIMULATED MODE: Unified Cockpit Pedal & Steer Buttons -->
        <template v-else>
          <div class="flex flex-col items-center md:items-end gap-1.5">
            <div class="grid grid-cols-2 gap-1.5">
              <button
                v-for="ctrl in simButtons"
                :key="ctrl.id"
                type="button"
                tabindex="-1"
                :data-testid="`firefly-sim-${ctrl.id}`"
                class="h-8 px-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 active:bg-emerald-600 border border-white/15 text-[11px] font-medium text-slate-100 inline-flex items-center justify-between gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                @pointerdown.prevent="emit('sim-control', { ctrl, active: true })"
                @pointerup="emit('sim-control', { ctrl, active: false })"
                @pointerleave="emit('sim-control', { ctrl, active: false })"
                @pointercancel="emit('sim-control', { ctrl, active: false })"
              >
                <span>
                  {{
                    isManualTrans && ctrl.id === 'bloom'
                      ? localeStore.t('gameroom.drive.shiftUp')
                      : isManualTrans && ctrl.id === 'fist'
                        ? localeStore.t('gameroom.drive.shiftDown')
                        : ctrl.label
                  }}
                </span>
                <span class="font-mono-tabular text-[10px] text-slate-400">[{{ ctrl.key }}]</span>
              </button>
            </div>
            <button
              type="button"
              tabindex="-1"
              data-testid="firefly-finish-btn"
              class="h-7 px-3 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
              @click="emit('finish')"
            >
              <CheckCircle2 class="w-3 h-3" />
              <span>{{ localeStore.t('hud.finishSave') }}</span>
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
