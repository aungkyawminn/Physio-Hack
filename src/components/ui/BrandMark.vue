<script setup>
import { useThemeStore } from '../../stores/themeStore.js';

defineProps({
  sizeClass: {
    type: String,
    default: 'w-7 h-7 sm:w-8 sm:h-8',
  },
});

const themeStore = useThemeStore();
</script>

<template>
  <svg
    viewBox="0 0 64 64"
    :class="[sizeClass, 'shrink-0']"
    role="img"
    aria-hidden="true"
  >
    <rect
      x="1.5"
      y="1.5"
      width="61"
      height="61"
      rx="16"
      :fill="themeStore.isDark ? '#16252B' : '#FFFFFF'"
      :stroke="themeStore.isDark ? '#34D399' : '#059669'"
      stroke-opacity="0.55"
      stroke-width="2.5"
    />
    <path
      d="M12 41 C20 33, 27 33, 32 37 C37 33, 44 33, 52 41"
      fill="none"
      :stroke="themeStore.isDark ? '#34D399' : '#059669'"
      stroke-width="4.2"
      stroke-linecap="round"
    />
    <line
      x1="32"
      y1="17"
      x2="32"
      y2="48"
      :stroke="themeStore.isDark ? '#E2ECE8' : '#1E3A40'"
      stroke-opacity="0.78"
      stroke-width="2.6"
      stroke-linecap="round"
    />
    <circle
      cx="32"
      cy="17"
      r="4.8"
      :fill="themeStore.isDark ? '#F1F5F3' : '#102026'"
    />
    <path
      d="M32 28 C38 22, 46 22, 48 27 C43 31, 37 31, 32 28 Z"
      :fill="themeStore.isDark ? '#34D399' : '#059669'"
      fill-opacity="0.95"
    />
  </svg>
</template>
