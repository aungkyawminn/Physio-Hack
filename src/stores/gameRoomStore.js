import { defineStore } from 'pinia';
import {
  GAME_ROOM_CATALOG,
  getGameById,
  readGameRoomBests,
  recordGameRoomRun,
  getGameRoomAggregateStats,
} from '../services/gameRoomRegistry.js';
import {
  createEmptyCoastalLeaderboard,
  readCoastalLeaderboard,
  recordCoastalLeaderboardRun,
} from '../services/coastalLeaderboard.js';
import { gameRoomAudio } from '../services/gameRoomAudio.js';
import { soundEngine } from '../services/soundEngine.js';
import { trackGameStart, trackGameComplete } from '../services/analytics.js';
import { useAudioStore } from './audioStore.js';

export const useGameRoomStore = defineStore('gameRoom', {
  state: () => ({
    isOpen: false,
    view: 'lobby', // 'lobby' | 'ready' | 'playing' | 'paused' | 'summary'
    activeGameId: 'firefly-catch-bloom',
    preferredInputMode: 'camera', // 'camera' | 'simulated'
    inputMode: 'camera', // active stage mode
    cameraStatus: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    cameraMessage: '',
    musicEnabled: true,
    sfxMuted: false,

    // Per-game personal bests (loaded per uid || 'guest')
    bestsOwnerId: 'guest',
    bestsByGame: {},
    coastalLeaderboard: createEmptyCoastalLeaderboard(),

    // Lobby discovery filter & search
    activeFilter: 'all',
    searchQuery: '',

    // Ping Pong mode & Online Room state
    pingPongMode: 'solo', // 'solo' | 'local2p' | 'online'
    onlineRole: null, // null | 'host' | 'guest'
    onlineRoomCode: '',
    onlineStatus: 'idle', // 'idle' | 'waiting' | 'connecting' | 'connected'
    onlinePeerName: '',
    onlineTransport: 'idle', // 'idle' | 'webrtc' | 'firestore'

    // Throttled live HUD snapshot during active play
    score: 0,
    combo: 1,
    bestCombo: 1,
    circulationWarmth: 18,
    remainingSec: 90,
    liveHeroHp: 60,
    lastHpHealDelta: 0,
    lastHpHealSeq: 0,
    firefliesBloomed: 0,
    lanternsPinched: 0,
    wavesCount: 0,
    primaryStatCount: 0,
    secondaryStatCount: 0,
    playerScore: 0,
    opponentScore: 0,
    rallyStreak: 0,
    bestRally: 1,
    driveSteerAngle: 0,
    driveSteerMode: 'none',
    driveSpeedKmh: 58,
    driveDistanceM: 0,
    orbitingCount: 0,
    handsDetected: 0,
    activeCueKey: 'gameroom.cue.gatherFist',
    warningCueKey: '',

    // Frozen end-of-round summary
    lastSummary: null,
    lastRunIsNewBest: false,
    roundRunId: 0,

    // 30-second Post-Drive Shoulder Mobility routine offer shown in Game Room after Sunset Coast Cruise
    postDriveMobilityOffer: null,
    postDriveAutoStart: false,
  }),

  getters: {
    catalog: () => GAME_ROOM_CATALOG,
    activeGame: (state) => getGameById(state.activeGameId),
    aggregateStats: (state) => getGameRoomAggregateStats(state.bestsByGame),
    activeGameBest: (state) => state.bestsByGame[state.activeGameId] || null,
  },

  actions: {
    syncBodyState() {
      if (typeof document === 'undefined') return;
      if (!this.isOpen) return;
      if (this.view === 'playing') {
        document.body.dataset.state = 'playing';
      } else if (this.view === 'paused') {
        document.body.dataset.state = 'paused';
      } else if (this.view === 'summary') {
        document.body.dataset.state = 'gameover';
      } else {
        document.body.dataset.state = 'gameroom';
      }
    },

    loadBestsForUser(uid = 'guest') {
      const owner = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
      this.bestsOwnerId = owner;
      this.bestsByGame = readGameRoomBests(owner);
      this.coastalLeaderboard = readCoastalLeaderboard(owner);
    },

    resetForAccountChange(uid = null) {
      this.lastSummary = null;
      this.lastRunIsNewBest = false;
      this.postDriveMobilityOffer = null;
      this.postDriveAutoStart = false;
      this.loadBestsForUser(uid || 'guest');
    },

    openLobby({ uid = 'guest', startGameId = null, preferSimulated = null } = {}) {
      this.loadBestsForUser(uid);
      if (preferSimulated === true) {
        this.preferredInputMode = 'simulated';
      } else if (preferSimulated === false) {
        this.preferredInputMode = 'camera';
      }
      // Ensure main routine ambient sound is silent when entering Game Room
      soundEngine.stopAmbient();
      this.isOpen = true;

      if (startGameId) {
        this.selectGame(startGameId, this.preferredInputMode);
      } else {
        this.view = 'lobby';
        this.syncBodyState();
        const audioStore = useAudioStore();
        this.musicEnabled = audioStore.isMusicAudible;
        this.sfxMuted = !audioStore.isSfxAudible;
        audioStore.applyToEngines();
        gameRoomAudio.playTrack('lobby-lounge');
      }
    },

    closeGameRoom() {
      this.isOpen = false;
      this.view = 'lobby';
      gameRoomAudio.stopTrack();
      if (typeof document !== 'undefined') {
        document.body.dataset.state = 'title';
      }
    },

    setActiveFilter(filterId) {
      this.activeFilter = typeof filterId === 'string' && filterId.trim() ? filterId.trim() : 'all';
    },

    setSearchQuery(query) {
      this.searchQuery = String(query || '').slice(0, 60);
    },

    resetDiscoveryFilters() {
      this.activeFilter = 'all';
      this.searchQuery = '';
    },

    setPingPongMode(mode) {
      if (['solo', 'local2p', 'online'].includes(mode)) {
        this.pingPongMode = mode;
      }
    },

    setOnlineRoomMeta({ role, roomCode, status, peerName, transport } = {}) {
      if (role !== undefined) this.onlineRole = role;
      if (roomCode !== undefined) this.onlineRoomCode = roomCode;
      if (status !== undefined) this.onlineStatus = status;
      if (peerName !== undefined) this.onlinePeerName = peerName;
      if (transport !== undefined) this.onlineTransport = transport;
    },

    resetOnlineRoomMeta() {
      this.onlineRole = null;
      this.onlineRoomCode = '';
      this.onlineStatus = 'idle';
      this.onlinePeerName = '';
      this.onlineTransport = 'idle';
    },

    selectGame(gameId, modeOverride = null, startingHp = 60, pingPongModeOverride = null) {
      const game = getGameById(gameId);
      if (!game || game.status !== 'playable') return;
      this.activeGameId = game.id;
      this.inputMode = modeOverride === 'simulated' || modeOverride === 'camera'
        ? modeOverride
        : this.preferredInputMode;
      this.preferredInputMode = this.inputMode;
      if (pingPongModeOverride && ['solo', 'local2p', 'online'].includes(pingPongModeOverride)) {
        this.pingPongMode = pingPongModeOverride;
      }
      this.cameraStatus = 'idle';
      this.cameraMessage = '';
      this.resetLiveHud(game.durationSec, startingHp);
      this.view = 'ready';
      this.syncBodyState();

      const audioStore = useAudioStore();
      this.musicEnabled = audioStore.isMusicAudible;
      this.sfxMuted = !audioStore.isSfxAudible;
      audioStore.applyToEngines();
      gameRoomAudio.playTrack(game.soundtrackId);
    },

    resetLiveHud(durationSec = 90, startingHp = 60) {
      const safeHp = Math.max(0, Math.min(100, Math.round(Number(startingHp) ?? 60)));
      this.score = 0;
      this.combo = 1;
      this.bestCombo = 1;
      this.circulationWarmth = 18;
      this.remainingSec = durationSec;
      this.liveHeroHp = safeHp;
      this.lastHpHealDelta = 0;
      this.firefliesBloomed = 0;
      this.lanternsPinched = 0;
      this.wavesCount = 0;
      this.primaryStatCount = 0;
      this.secondaryStatCount = 0;
      this.playerScore = 0;
      this.opponentScore = 0;
      this.rallyStreak = 0;
      this.bestRally = 1;
      this.driveSteerAngle = 0;
      this.driveSteerMode = 'none';
      this.driveSpeedKmh = 58;
      this.driveDistanceM = 0;
      this.orbitingCount = 0;
      this.handsDetected = 0;
      if (this.activeGameId === 'finger-piano-ripple') {
        this.activeCueKey = 'gameroom.cue.pianoTap';
      } else if (this.activeGameId === 'koi-pond-glide') {
        this.activeCueKey = 'gameroom.cue.koiSteer';
      } else if (this.activeGameId === 'zen-paddle-rally') {
        this.activeCueKey = 'gameroom.cue.ppGlide';
      } else if (this.activeGameId === 'sunset-coast-cruise') {
        this.activeCueKey = 'gameroom.cue.driveSteer';
      } else if (this.activeGameId === 'horizon-lantern-gaze') {
        this.activeCueKey = 'gameroom.cue.gazeTrack';
      } else if (this.activeGameId === 'zen-bamboo-archery') {
        this.activeCueKey = 'gameroom.cue.archeryDraw';
      } else {
        this.activeCueKey = 'gameroom.cue.gatherFist';
      }
      this.warningCueKey = '';
      this.lastSummary = null;
      this.lastRunIsNewBest = false;
    },

    beginRound(startingHp = 60) {
      const game = this.activeGame;
      this.resetLiveHud(game.durationSec, startingHp);
      this.roundRunId += 1;
      this.view = 'playing';
      this.syncBodyState();
      const audioStore = useAudioStore();
      this.musicEnabled = audioStore.isMusicAudible;
      this.sfxMuted = !audioStore.isSfxAudible;
      audioStore.applyToEngines();
      if (gameRoomAudio.activeTrackId !== game.soundtrackId || !gameRoomAudio.isPlaying) {
        gameRoomAudio.playTrack(game.soundtrackId);
      } else {
        gameRoomAudio.resumeTrack();
      }
      trackGameStart({
        gameId: game.id,
        inputMode: this.inputMode,
        playMode: game.id === 'zen-paddle-rally' ? this.pingPongMode : 'solo',
      });
    },

    pauseRound() {
      if (this.view !== 'playing') return;
      this.view = 'paused';
      this.syncBodyState();
      gameRoomAudio.pauseTrack();
    },

    resumeRound() {
      if (this.view !== 'paused') return;
      this.view = 'playing';
      this.syncBodyState();
      gameRoomAudio.resumeTrack();
    },

    returnToLobby(autoStartPostDrive = false) {
      this.postDriveAutoStart = Boolean(autoStartPostDrive && this.postDriveMobilityOffer);
      this.view = 'lobby';
      this.syncBodyState();
      gameRoomAudio.playTrack('lobby-lounge');
    },

    markPostDriveMobilityCompleted() {
      if (this.postDriveMobilityOffer) {
        this.postDriveMobilityOffer = {
          ...this.postDriveMobilityOffer,
          completed: true,
        };
      }
      this.postDriveAutoStart = false;
    },

    dismissPostDriveMobility() {
      this.postDriveMobilityOffer = null;
      this.postDriveAutoStart = false;
    },

    setPreferredInputMode(mode) {
      const safeMode = mode === 'simulated' ? 'simulated' : 'camera';
      this.preferredInputMode = safeMode;
      this.inputMode = safeMode;
    },

    toggleMusic() {
      const audioStore = useAudioStore();
      audioStore.toggleMusicMute();
      this.musicEnabled = audioStore.isMusicAudible;
      if (audioStore.isMusicAudible && this.isOpen && this.view !== 'paused') {
        const trackId = this.view === 'lobby' ? 'lobby-lounge' : this.activeGame.soundtrackId;
        if (!gameRoomAudio.isPlaying || gameRoomAudio.activeTrackId !== trackId) {
          gameRoomAudio.playTrack(trackId);
        } else {
          gameRoomAudio.resumeTrack();
        }
      }
    },

    toggleSfxMute() {
      const audioStore = useAudioStore();
      audioStore.toggleSfxMute();
      this.sfxMuted = !audioStore.isSfxAudible;
    },

    pulseHpHeal(amount, nextHp) {
      if (typeof nextHp === 'number') {
        this.liveHeroHp = Math.max(0, Math.min(100, Math.round(nextHp)));
      }
      if (amount > 0) {
        this.lastHpHealDelta = amount;
        this.lastHpHealSeq += 1;
      }
    },

    updateHudSnapshot(snap) {
      if (!snap) return;
      this.score = snap.score;
      this.combo = snap.combo;
      this.bestCombo = snap.bestCombo;
      this.circulationWarmth = snap.circulationWarmth;
      this.remainingSec = snap.remainingSec;
      this.liveHeroHp = snap.liveHeroHp;
      this.firefliesBloomed = snap.firefliesBloomed ?? 0;
      this.lanternsPinched = snap.lanternsPinched ?? 0;
      this.wavesCount = snap.wavesCount ?? 0;
      this.primaryStatCount = snap.primaryStatCount ?? snap.firefliesBloomed ?? 0;
      this.secondaryStatCount = snap.secondaryStatCount ?? snap.lanternsPinched ?? 0;
      this.playerScore = snap.playerScore ?? 0;
      this.opponentScore = snap.opponentScore ?? 0;
      this.rallyStreak = snap.rallyStreak ?? 0;
      this.bestRally = snap.bestRally ?? 1;
      this.driveSteerAngle = snap.steerAngle ?? 0;
      this.driveSteerMode = snap.steerMode ?? 'none';
      this.driveSpeedKmh = snap.speedKmh ?? 58;
      this.driveDistanceM = snap.distanceM ?? 0;
      this.orbitingCount = snap.orbitingCount ?? 0;
      this.handsDetected = snap.handsDetected ?? 0;
      this.activeCueKey = snap.activeCueKey;
      this.warningCueKey = snap.warningCueKey;
    },

    completeRound(summary, uid = 'guest') {
      const owner = uid || this.bestsOwnerId;
      const result = recordGameRoomRun(owner, this.activeGameId, summary);
      this.bestsByGame = result.bestsByGame;
      this.lastRunIsNewBest = result.isNewBest;

      let cruiseBoardMeta = {};
      if (this.activeGameId === 'sunset-coast-cruise' || summary?.protocolId === 'sunset-coast-cruise') {
        const boardRes = recordCoastalLeaderboardRun(owner, summary);
        this.coastalLeaderboard = boardRes.leaderboard;
        this.postDriveMobilityOffer = {
          distanceM: Math.max(0, Math.round(Number(summary?.distanceM) || 0)),
          checkpointsPassed: Math.max(0, Math.round(Number(summary?.checkpointsPassed) || 0)),
          completedAtIso: summary?.completedAtIso || new Date().toISOString(),
          completed: false,
        };
        this.postDriveAutoStart = false;
        cruiseBoardMeta = {
          bestDistanceM: boardRes.leaderboard.bestDistanceM,
          bestCheckpoints: boardRes.leaderboard.bestCheckpoints,
          leaderboardRank: boardRes.rank,
          isNewBestDistance: boardRes.isNewBestDistance,
          isNewBestCheckpoints: boardRes.isNewBestCheckpoints,
        };
      }

      this.lastSummary = {
        ...summary,
        personalBestScore: result.entry.bestScore,
        personalBestCombo: result.entry.bestCombo,
        ...cruiseBoardMeta,
      };
      this.view = 'summary';
      this.syncBodyState();
      gameRoomAudio.pauseTrack();
      gameRoomAudio.playRoundComplete();
      trackGameComplete({
        gameId: this.activeGameId,
        score: summary?.score || 0,
        isNewBest: result.isNewBest,
        inputMode: this.inputMode,
      });
    },
  },
});
