<script setup>
import { onUnmounted, ref } from 'vue';
import GameRoomLobby from './GameRoomLobby.vue';
import GameRoomStage from './GameRoomStage.vue';
import { useGameRoomStore } from '../../stores/gameRoomStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useAlignmentStore } from '../../stores/alignmentStore.js';
import { gameRoomAudio } from '../../services/gameRoomAudio.js';
import { poseTracker } from '../../services/poseTracker.js';

const emit = defineEmits(['close', 'session-finished', 'open-guardian', 'open-analytics', 'open-shop', 'open-feedback']);

const gameRoomStore = useGameRoomStore();
const userStore = useUserStore();
const alignmentStore = useAlignmentStore();
const stageRef = ref(null);

function handleSelectGame({ gameId, mode, pingPongMode = null }) {
  if (mode === 'camera' && !alignmentStore.isVerifiedFor('game')) {
    alignmentStore.openForGame({
      gameId,
      onContinueCamera: () =>
        gameRoomStore.selectGame(gameId, 'camera', userStore.currentHeroHp, pingPongMode),
      onSwitchSimulated: () =>
        gameRoomStore.selectGame(gameId, 'simulated', userStore.currentHeroHp, pingPongMode),
    });
    return;
  }
  gameRoomStore.selectGame(gameId, mode, userStore.currentHeroHp, pingPongMode);
}

function handleBackToLobby(autoStartPostDrive = false) {
  poseTracker.stopCamera();
  gameRoomStore.returnToLobby(Boolean(autoStartPostDrive));
}

function handleCloseRoom() {
  poseTracker.stopCamera();
  gameRoomStore.closeGameRoom();
  emit('close');
}

function handleSessionFinished(summary) {
  emit('session-finished', summary);
}

onUnmounted(() => {
  poseTracker.stopCamera();
  gameRoomAudio.stopTrack();
});

defineExpose({
  startPlayingNow: () => stageRef.value?.startPlayingNow?.(),
  finishRoundNow: () => stageRef.value?.finishRoundNow?.(),
});
</script>

<template>
  <GameRoomLobby
    v-if="gameRoomStore.view === 'lobby'"
    @close="handleCloseRoom"
    @select-game="handleSelectGame"
    @open-guardian="emit('open-guardian')"
    @open-analytics="emit('open-analytics')"
    @open-shop="emit('open-shop')"
    @open-feedback="(payload) => emit('open-feedback', payload)"
  />
  <GameRoomStage
    v-else
    ref="stageRef"
    @back-lobby="handleBackToLobby"
    @close-room="handleCloseRoom"
    @session-finished="handleSessionFinished"
  />
</template>
