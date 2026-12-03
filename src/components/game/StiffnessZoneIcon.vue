<script setup>
defineProps({
  zoneId: {
    type: String,
    required: true, // 'shoulders' | 'neck' | 'midback' | 'stress' | 'hands' | 'eyes'
  },
  active: {
    type: Boolean,
    default: false,
  },
});
</script>

<template>
  <!-- Tight Shoulders: Upper trapezius silhouette with gentle release drop lines -->
  <svg
    v-if="zoneId === 'shoulders'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    class="w-[18px] h-[18px] shrink-0 transition-transform duration-200"
  >
    <circle cx="12" cy="6.2" r="2.7" stroke="currentColor" stroke-width="1.75" />
    <path
      d="M5.2 19.2v-2.6c0-2.5 2.1-4.6 4.7-4.6h4.2c2.6 0 4.7 2.1 4.7 4.6v2.6"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
    />
    <path
      d="M4.5 9.2l1.8 1.8 1.8-1.8M15.9 9.2l1.8 1.8 1.8-1.8"
      :stroke="active ? 'currentColor' : 'var(--df-accent)'"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      :opacity="active ? '1' : '0.8'"
    />
  </svg>

  <!-- Stiff Neck: Side-profile head & cervical spine with chin-tuck alignment vector -->
  <svg
    v-else-if="zoneId === 'neck'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    class="w-[18px] h-[18px] shrink-0 transition-transform duration-200"
  >
    <path
      d="M14.5 4.2a4.3 4.3 0 0 0-4.3 4.3c0 1.4.6 2.6 1.5 3.4l.1 3.3c0 1.6-1 3.1-2.5 3.8l-.8.4"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path
      d="M14.5 4.2a4.3 4.3 0 0 1 4.1 5.5l-.4 1.3a2.2 2.2 0 0 1-2.1 1.5h-1.2v2.4c0 1.7.9 3.2 2.4 4.1"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path
      d="M8.4 10.8H4.6m0 0l1.7-1.6M4.6 10.8l1.7 1.6"
      :stroke="active ? 'currentColor' : 'var(--df-accent)'"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>

  <!-- Stiff Mid-Back: Segmented thoracic spine with smooth rotation arcs -->
  <svg
    v-else-if="zoneId === 'midback'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    class="w-[18px] h-[18px] shrink-0 transition-transform duration-200"
  >
    <path
      d="M12 4.2v15.6"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
    />
    <path
      d="M9.6 7h4.8M9.2 12h5.6M9.6 17h4.8"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
    />
    <path
      d="M6.4 8.6a5.4 5.4 0 0 0 0 6.8M17.6 8.6a5.4 5.4 0 0 1 0 6.8"
      :stroke="active ? 'currentColor' : 'var(--df-accent)'"
      stroke-width="1.65"
      stroke-linecap="round"
    />
  </svg>

  <!-- Stressed / Tense: Calm vagal breathing cadence waves -->
  <svg
    v-else-if="zoneId === 'stress'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    class="w-[18px] h-[18px] shrink-0 transition-transform duration-200"
  >
    <path
      d="M3.8 9.2c2.1-2.2 4.1-2.2 6.2 0s4.1 2.2 6.2 0 2.9-1.5 4-.6"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
    />
    <path
      d="M3.8 14.2c2.1-2.2 4.1-2.2 6.2 0s4.1 2.2 6.2 0 2.9-1.5 4-.6"
      :stroke="active ? 'currentColor' : 'var(--df-accent)'"
      stroke-width="1.75"
      stroke-linecap="round"
    />
    <path
      d="M6.8 18.6c1.6-1.3 3.2-1.3 5.2 0s3.6 1.3 5.2 0"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      opacity="0.72"
    />
  </svg>

  <!-- Hands & Fingers: Open-palm finger bloom for tendon glide & wrist relief -->
  <svg
    v-else-if="zoneId === 'hands'"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    class="w-[18px] h-[18px] shrink-0 transition-transform duration-200"
  >
    <path
      d="M7.8 12.6V6.9a1.1 1.1 0 0 1 2.2 0v4.3M10 11.2V5.2a1.1 1.1 0 0 1 2.2 0v6M12.2 11.2V5.9a1.1 1.1 0 0 1 2.2 0v5.5M14.4 11.4V7.6a1.1 1.1 0 0 1 2.2 0v5.8c0 3.4-2.1 5.9-5.3 5.9-2.8 0-4.9-1.7-5.8-4.3l-1-2.6a1.15 1.15 0 0 1 2-.9l1.3 1.7"
      stroke="currentColor"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path
      d="M18.6 5.2l1.2-1.2M19.4 9h1.6"
      :stroke="active ? 'currentColor' : 'var(--df-accent)'"
      stroke-width="1.6"
      stroke-linecap="round"
    />
  </svg>

  <!-- Tired / Strained Eyes: Serene eye contour with horizon focus ring -->
  <svg
    v-else
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    class="w-[18px] h-[18px] shrink-0 transition-transform duration-200"
  >
    <path
      d="M2.8 12s3.5-5.6 9.2-5.6S21.2 12 21.2 12s-3.5 5.6-9.2 5.6S2.8 12 2.8 12Z"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <circle
      cx="12"
      cy="12"
      r="2.6"
      :stroke="active ? 'currentColor' : 'var(--df-accent)'"
      stroke-width="1.75"
    />
    <path
      d="M12 4.1v1.1M7.3 5.4l.6.9M16.7 5.4l-.6.9"
      :stroke="active ? 'currentColor' : 'var(--df-accent)'"
      stroke-width="1.5"
      stroke-linecap="round"
      opacity="0.8"
    />
  </svg>
</template>
