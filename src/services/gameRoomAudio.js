/**
 * Physio Hack — Game Room Per-Game Adaptive Web Audio Soundtrack & In-Key SFX Engine
 * 100% client-side procedural synthesis: zero external MP3 dependencies, zero latency.
 * Each game registers its own unique musical scale, tempo, pad/melody voice, and adaptive combo layer.
 */

import { computeEffectiveGain } from './audioPreferences.js';

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Unique soundtrack blueprints per Game Room space/title.
 * Future games drop in a new track entry here and link via game.soundtrackId.
 */
export const GAME_SOUNDTRACKS = {
  'lobby-lounge': {
    id: 'lobby-lounge',
    titleKey: 'gameroom.bgm.lobbyLounge',
    bpm: 58,
    stepSec: 0.52,
    loopSteps: 32,
    keyScaleMidi: [60, 62, 64, 67, 69, 72, 74, 76], // C Major Pentatonic
    voice: 'kalimba',
    padVolume: 0.14,
    melodyVolume: 0.22,
    // 4 calm 8-step bars: Cmaj9 -> Fmaj7 -> Am9 -> G6
    padChords: {
      0: [48, 55, 64, 67],
      8: [41, 53, 60, 64],
      16: [45, 52, 60, 62],
      24: [43, 55, 62, 64],
    },
    melodySteps: [
      { step: 0, midi: 64, vel: 0.34, dur: 1.9 },
      { step: 3, midi: 67, vel: 0.28, dur: 1.6 },
      { step: 6, midi: 71, vel: 0.26, dur: 1.8 },
      { step: 8, midi: 69, vel: 0.32, dur: 2.0 },
      { step: 11, midi: 67, vel: 0.26, dur: 1.7 },
      { step: 14, midi: 64, vel: 0.28, dur: 1.9 },
      { step: 16, midi: 60, vel: 0.32, dur: 2.0 },
      { step: 19, midi: 64, vel: 0.28, dur: 1.6 },
      { step: 22, midi: 67, vel: 0.28, dur: 1.8 },
      { step: 24, midi: 62, vel: 0.30, dur: 2.1 },
      { step: 28, midi: 67, vel: 0.26, dur: 1.9 },
    ],
    harmonySteps: [],
  },

  'firefly-nocturne': {
    id: 'firefly-nocturne',
    titleKey: 'gameroom.bgm.fireflyNocturne',
    bpm: 68,
    stepSec: 0.44,
    loopSteps: 32,
    // D Major Pentatonic / Lydian shimmer (D4, E4, F#4, A4, B4, D5, E5, F#5, A5)
    keyScaleMidi: [62, 64, 66, 69, 71, 74, 76, 78, 81],
    voice: 'celesta',
    padVolume: 0.16,
    melodyVolume: 0.26,
    // 4 luminous bars: Dmaj9 -> Bm9 -> Gmaj7 -> A6(add9)
    padChords: {
      0: [50, 57, 64, 66],
      8: [47, 54, 61, 62],
      16: [43, 50, 59, 66],
      24: [45, 52, 61, 64],
    },
    melodySteps: [
      { step: 0, midi: 66, vel: 0.38, dur: 2.2 },
      { step: 2, midi: 69, vel: 0.32, dur: 1.7 },
      { step: 4, midi: 74, vel: 0.36, dur: 2.1 },
      { step: 6, midi: 73, vel: 0.30, dur: 1.8 },
      { step: 8, midi: 71, vel: 0.36, dur: 2.2 },
      { step: 10, midi: 69, vel: 0.30, dur: 1.6 },
      { step: 12, midi: 66, vel: 0.34, dur: 2.0 },
      { step: 14, midi: 69, vel: 0.28, dur: 1.7 },
      { step: 16, midi: 67, vel: 0.36, dur: 2.2 },
      { step: 18, midi: 71, vel: 0.32, dur: 1.8 },
      { step: 20, midi: 74, vel: 0.38, dur: 2.1 },
      { step: 22, midi: 76, vel: 0.30, dur: 1.9 },
      { step: 24, midi: 73, vel: 0.36, dur: 2.2 },
      { step: 26, midi: 71, vel: 0.30, dur: 1.8 },
      { step: 28, midi: 69, vel: 0.34, dur: 2.0 },
      { step: 30, midi: 64, vel: 0.28, dur: 2.1 },
    ],
    // Adaptive upper sparkling harp/firefly layer that blooms smoothly as combo >= 2 or warmth >= 50%
    harmonySteps: [
      { step: 1, midi: 78, vel: 0.24, dur: 1.8 },
      { step: 5, midi: 81, vel: 0.22, dur: 1.9 },
      { step: 9, midi: 78, vel: 0.24, dur: 1.8 },
      { step: 13, midi: 74, vel: 0.22, dur: 1.9 },
      { step: 17, midi: 78, vel: 0.25, dur: 1.9 },
      { step: 21, midi: 81, vel: 0.24, dur: 2.1 },
      { step: 25, midi: 76, vel: 0.24, dur: 1.8 },
      { step: 29, midi: 74, vel: 0.26, dur: 2.2 },
    ],
  },

  // Game #2: Finger Piano Ripple — Felt Piano & Raindrop Waltz (3/4 gentle feel in C Major / Am9)
  'piano-waltz': {
    id: 'piano-waltz',
    titleKey: 'gameroom.bgm.pianoWaltz',
    bpm: 64,
    stepSec: 0.45,
    loopSteps: 24,
    // C5, D5, E5, G5, A5, C6 (C Major Pentatonic for crystalline finger taps)
    keyScaleMidi: [60, 62, 64, 67, 69, 72, 74, 76, 79],
    voice: 'kalimba',
    padVolume: 0.15,
    melodyVolume: 0.25,
    // 4 waltz bars (6 eighth-beats each): Cmaj9 -> Am9 -> Fmaj7 -> G6
    padChords: {
      0: [48, 55, 64, 67],
      6: [45, 52, 60, 64],
      12: [41, 53, 60, 64],
      18: [43, 55, 62, 64],
    },
    melodySteps: [
      { step: 0, midi: 64, vel: 0.36, dur: 2.1 },
      { step: 2, midi: 67, vel: 0.28, dur: 1.5 },
      { step: 4, midi: 71, vel: 0.30, dur: 1.7 },
      { step: 6, midi: 69, vel: 0.34, dur: 2.0 },
      { step: 8, midi: 64, vel: 0.28, dur: 1.6 },
      { step: 10, midi: 67, vel: 0.30, dur: 1.7 },
      { step: 12, midi: 65, vel: 0.34, dur: 2.0 },
      { step: 14, midi: 69, vel: 0.30, dur: 1.7 },
      { step: 16, midi: 72, vel: 0.32, dur: 1.9 },
      { step: 18, midi: 67, vel: 0.34, dur: 2.1 },
      { step: 20, midi: 64, vel: 0.28, dur: 1.7 },
      { step: 22, midi: 62, vel: 0.26, dur: 1.8 },
    ],
    harmonySteps: [
      { step: 1, midi: 76, vel: 0.22, dur: 1.8 },
      { step: 7, midi: 74, vel: 0.20, dur: 1.7 },
      { step: 13, midi: 76, vel: 0.22, dur: 1.9 },
      { step: 19, midi: 79, vel: 0.24, dur: 2.0 },
    ],
  },

  // Game #3: Koi Pond Wrist Glide — Bamboo Flute & Koto Drift (Japanese Yo Pentatonic in D)
  'koto-drift': {
    id: 'koto-drift',
    titleKey: 'gameroom.bgm.kotoDrift',
    bpm: 62,
    stepSec: 0.47,
    loopSteps: 32,
    // Japanese Yo Pentatonic (D4, E4, G4, A4, B4, D5, E5, G5, A5)
    keyScaleMidi: [62, 64, 67, 69, 71, 74, 76, 79, 81],
    voice: 'celesta',
    padVolume: 0.16,
    melodyVolume: 0.26,
    // Open serene quartal/quintal water chords: Dsus4 -> Gmaj9(no3) -> Em7 -> Asus4
    padChords: {
      0: [50, 57, 62, 67],
      8: [43, 50, 57, 64],
      16: [52, 59, 64, 67],
      24: [45, 52, 57, 64],
    },
    melodySteps: [
      { step: 0, midi: 69, vel: 0.38, dur: 2.3 },
      { step: 3, midi: 67, vel: 0.30, dur: 1.8 },
      { step: 5, midi: 64, vel: 0.32, dur: 1.9 },
      { step: 8, midi: 67, vel: 0.36, dur: 2.2 },
      { step: 11, midi: 71, vel: 0.32, dur: 2.0 },
      { step: 14, midi: 74, vel: 0.34, dur: 2.1 },
      { step: 16, midi: 71, vel: 0.36, dur: 2.3 },
      { step: 19, midi: 69, vel: 0.30, dur: 1.8 },
      { step: 22, midi: 67, vel: 0.30, dur: 1.9 },
      { step: 24, midi: 64, vel: 0.36, dur: 2.2 },
      { step: 27, midi: 67, vel: 0.32, dur: 1.9 },
      { step: 30, midi: 62, vel: 0.30, dur: 2.3 },
    ],
    harmonySteps: [
      { step: 2, midi: 76, vel: 0.23, dur: 2.0 },
      { step: 10, midi: 79, vel: 0.24, dur: 2.1 },
      { step: 18, midi: 81, vel: 0.24, dur: 2.1 },
      { step: 26, midi: 76, vel: 0.22, dur: 2.2 },
    ],
  },

  // Game #4: Zen Paddle Rally — Bamboo Marimba Rally (Warm G Major Pentatonic rhythmic pulse)
  'bamboo-rally': {
    id: 'bamboo-rally',
    titleKey: 'gameroom.bgm.bambooRally',
    bpm: 74,
    stepSec: 0.405,
    loopSteps: 32,
    // G Major Pentatonic (G4, A4, B4, D5, E5, G5, A5, B5)
    keyScaleMidi: [67, 69, 71, 74, 76, 79, 81, 83],
    voice: 'kalimba',
    padVolume: 0.14,
    melodyVolume: 0.27,
    // 4 buoyant sanctuary bars: Gmaj9 -> Em9 -> Cmaj7 -> D6(add9)
    padChords: {
      0: [43, 55, 62, 66],
      8: [40, 52, 59, 62],
      16: [48, 55, 64, 67],
      24: [50, 57, 62, 66],
    },
    melodySteps: [
      { step: 0, midi: 67, vel: 0.36, dur: 1.45 },
      { step: 2, midi: 71, vel: 0.30, dur: 1.25 },
      { step: 4, midi: 74, vel: 0.35, dur: 1.55 },
      { step: 6, midi: 71, vel: 0.28, dur: 1.3 },
      { step: 8, midi: 69, vel: 0.34, dur: 1.5 },
      { step: 10, midi: 71, vel: 0.30, dur: 1.25 },
      { step: 12, midi: 76, vel: 0.36, dur: 1.6 },
      { step: 14, midi: 74, vel: 0.28, dur: 1.35 },
      { step: 16, midi: 71, vel: 0.34, dur: 1.5 },
      { step: 18, midi: 74, vel: 0.30, dur: 1.3 },
      { step: 20, midi: 79, vel: 0.36, dur: 1.65 },
      { step: 22, midi: 76, vel: 0.28, dur: 1.3 },
      { step: 24, midi: 74, vel: 0.35, dur: 1.55 },
      { step: 26, midi: 71, vel: 0.30, dur: 1.3 },
      { step: 28, midi: 69, vel: 0.32, dur: 1.5 },
      { step: 30, midi: 67, vel: 0.28, dur: 1.6 },
    ],
    harmonySteps: [
      { step: 1, midi: 79, vel: 0.22, dur: 1.4 },
      { step: 5, midi: 83, vel: 0.21, dur: 1.5 },
      { step: 9, midi: 81, vel: 0.22, dur: 1.4 },
      { step: 13, midi: 79, vel: 0.20, dur: 1.5 },
      { step: 17, midi: 83, vel: 0.23, dur: 1.5 },
      { step: 21, midi: 86, vel: 0.22, dur: 1.6 },
      { step: 25, midi: 81, vel: 0.22, dur: 1.4 },
      { step: 29, midi: 79, vel: 0.24, dur: 1.6 },
    ],
  },

  // Game #5: Sunset Coast Cruise — Golden Coast Rhodes & Waves (Warm F Major Pentatonic sunset drive groove)
  'coastal-cruise': {
    id: 'coastal-cruise',
    titleKey: 'gameroom.bgm.coastalCruise',
    bpm: 78,
    stepSec: 0.385,
    loopSteps: 32,
    // F Major Pentatonic (F4, G4, A4, C5, D5, F5, G5, A5)
    keyScaleMidi: [65, 67, 69, 72, 74, 77, 79, 81],
    voice: 'kalimba',
    padVolume: 0.16,
    melodyVolume: 0.27,
    // 4 sunlit coastal Rhodes bars: Fmaj9 -> Dm9 -> Bbmaj7 -> C6(add9)
    padChords: {
      0: [41, 53, 60, 64],
      8: [38, 50, 57, 60],
      16: [46, 53, 62, 65],
      24: [48, 55, 62, 64],
    },
    melodySteps: [
      { step: 0, midi: 69, vel: 0.36, dur: 1.75 },
      { step: 3, midi: 72, vel: 0.31, dur: 1.4 },
      { step: 6, midi: 74, vel: 0.34, dur: 1.65 },
      { step: 8, midi: 72, vel: 0.35, dur: 1.8 },
      { step: 11, midi: 69, vel: 0.29, dur: 1.45 },
      { step: 14, midi: 67, vel: 0.32, dur: 1.6 },
      { step: 16, midi: 65, vel: 0.36, dur: 1.8 },
      { step: 19, midi: 69, vel: 0.31, dur: 1.5 },
      { step: 22, midi: 74, vel: 0.35, dur: 1.7 },
      { step: 24, midi: 72, vel: 0.36, dur: 1.85 },
      { step: 27, midi: 69, vel: 0.30, dur: 1.45 },
      { step: 30, midi: 67, vel: 0.28, dur: 1.65 },
    ],
    harmonySteps: [
      { step: 2, midi: 77, vel: 0.22, dur: 1.5 },
      { step: 6, midi: 79, vel: 0.21, dur: 1.5 },
      { step: 10, midi: 77, vel: 0.22, dur: 1.5 },
      { step: 14, midi: 74, vel: 0.20, dur: 1.5 },
      { step: 18, midi: 77, vel: 0.23, dur: 1.6 },
      { step: 22, midi: 81, vel: 0.23, dur: 1.7 },
      { step: 26, midi: 79, vel: 0.22, dur: 1.5 },
      { step: 30, midi: 77, vel: 0.22, dur: 1.6 },
    ],
  },

  // Game #6: Horizon Lantern Gaze — Nocturnal Lake Bowl & Mist (Calm E-flat Major Pentatonic at 54 BPM)
  'twilight-horizon': {
    id: 'twilight-horizon',
    titleKey: 'gameroom.bgm.twilightHorizon',
    bpm: 54,
    stepSec: 0.56,
    loopSteps: 32,
    // Eb Major Pentatonic (Eb4, F4, G4, Bb4, C5, Eb5, F5, G5)
    keyScaleMidi: [63, 65, 67, 70, 72, 75, 77, 79],
    voice: 'celesta',
    padVolume: 0.16,
    melodyVolume: 0.22,
    // 4 spacious lake chords: Ebmaj9 -> Cm9 -> Abmaj7 -> Bb6(add9)
    padChords: {
      0: [51, 58, 63, 67],
      8: [48, 55, 62, 63],
      16: [44, 51, 60, 63],
      24: [46, 53, 60, 62],
    },
    melodySteps: [
      { step: 0, midi: 67, vel: 0.30, dur: 2.4 },
      { step: 3, midi: 70, vel: 0.23, dur: 2.0 },
      { step: 6, midi: 72, vel: 0.26, dur: 2.2 },
      { step: 8, midi: 75, vel: 0.28, dur: 2.4 },
      { step: 11, midi: 72, vel: 0.23, dur: 2.0 },
      { step: 14, midi: 70, vel: 0.24, dur: 2.1 },
      { step: 16, midi: 67, vel: 0.30, dur: 2.4 },
      { step: 19, midi: 65, vel: 0.23, dur: 2.0 },
      { step: 22, midi: 67, vel: 0.25, dur: 2.2 },
      { step: 24, midi: 70, vel: 0.28, dur: 2.4 },
      { step: 27, midi: 67, vel: 0.23, dur: 2.1 },
      { step: 30, midi: 63, vel: 0.26, dur: 2.5 },
    ],
    harmonySteps: [
      { step: 2, midi: 75, vel: 0.20, dur: 2.3 },
      { step: 10, midi: 77, vel: 0.20, dur: 2.3 },
      { step: 18, midi: 79, vel: 0.22, dur: 2.4 },
      { step: 26, midi: 75, vel: 0.20, dur: 2.4 },
    ],
  },

  // Game #7: Zen Bamboo Archery — Sunlit Bamboo Grove Flute & Marimba (Serene D Yo Pentatonic at 58 BPM)
  'bamboo-grove': {
    id: 'bamboo-grove',
    titleKey: 'gameroom.bgm.bambooGrove',
    bpm: 58,
    stepSec: 0.515,
    loopSteps: 32,
    // Serene D Pentatonic (D4, E4, G4, A4, C5, D5, E5, G5, A5)
    keyScaleMidi: [62, 64, 67, 69, 72, 74, 76, 79, 81],
    voice: 'kalimba',
    padVolume: 0.15,
    melodyVolume: 0.24,
    // 4 spacious Kyoto temple bars: Dm9 -> Bbmaj7 -> Gm9 -> Asus4
    padChords: {
      0: [50, 57, 64, 69],
      8: [46, 53, 62, 65],
      16: [43, 50, 57, 62],
      24: [45, 52, 57, 62],
    },
    melodySteps: [
      { step: 0, midi: 69, vel: 0.34, dur: 2.4 },
      { step: 3, midi: 67, vel: 0.26, dur: 1.9 },
      { step: 6, midi: 64, vel: 0.28, dur: 2.1 },
      { step: 8, midi: 62, vel: 0.32, dur: 2.4 },
      { step: 12, midi: 67, vel: 0.30, dur: 2.1 },
      { step: 14, midi: 69, vel: 0.28, dur: 2.0 },
      { step: 16, midi: 74, vel: 0.34, dur: 2.5 },
      { step: 19, midi: 72, vel: 0.26, dur: 2.0 },
      { step: 22, midi: 69, vel: 0.28, dur: 2.1 },
      { step: 24, midi: 67, vel: 0.32, dur: 2.3 },
      { step: 27, midi: 64, vel: 0.26, dur: 2.0 },
      { step: 30, midi: 62, vel: 0.28, dur: 2.6 },
    ],
    harmonySteps: [
      { step: 2, midi: 76, vel: 0.20, dur: 2.2 },
      { step: 10, midi: 74, vel: 0.20, dur: 2.2 },
      { step: 18, midi: 79, vel: 0.22, dur: 2.4 },
      { step: 26, midi: 76, vel: 0.20, dur: 2.3 },
    ],
  },
};

export function getSoundtrackProfile(trackId) {
  return GAME_SOUNDTRACKS[trackId] || GAME_SOUNDTRACKS['lobby-lounge'];
}

class GameRoomAudioEngine {
  constructor() {
    this.ctx = null;
    this.bgmMaster = null;
    this.sfxMaster = null;
    this.delayNode = null;
    this.activeTrackId = null;
    this.isPlaying = false;
    this.isPaused = false;
    this.masterMuted = false;
    this.musicMuted = false;
    this.sfxMuted = false;
    this.masterVolumePct = 75;
    this.musicVolumePct = 68;
    this.sfxVolumePct = 75;
    this.adaptiveIntensity = 0; // 0..1 based on combo + circulation warmth
    this.currentStep = 0;
    this.nextStepTime = 0;
    this.schedulerTimer = null;
  }

  ensureGraph() {
    if (typeof window === 'undefined') return null;
    if (
      typeof navigator !== 'undefined' &&
      navigator.userActivation &&
      !navigator.userActivation.hasBeenActive
    ) {
      return null;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }

      this.bgmMaster = this.ctx.createGain();
      this.bgmMaster.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.bgmMaster.connect(this.ctx.destination);

      this.sfxMaster = this.ctx.createGain();
      const initSfx = computeEffectiveGain({
        muted: this.masterMuted,
        channelMuted: this.sfxMuted,
        masterVolume: this.masterVolumePct,
        channelVolume: this.sfxVolumePct,
        maxGain: 0.62,
      });
      this.sfxMaster.gain.setValueAtTime(Math.max(0.0001, initSfx), this.ctx.currentTime);
      this.sfxMaster.connect(this.ctx.destination);

      // Soft nocturnal water-garden shimmer delay shared by BGM & chimes
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.setValueAtTime(0.36, this.ctx.currentTime);

      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(1150, this.ctx.currentTime);

      const feedback = this.ctx.createGain();
      feedback.gain.setValueAtTime(0.28, this.ctx.currentTime);

      const wet = this.ctx.createGain();
      wet.gain.setValueAtTime(0.32, this.ctx.currentTime);

      this.delayNode.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(this.delayNode);
      delayFilter.connect(wet);
      wet.connect(this.bgmMaster);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isBgmAudible() {
    return (
      this.isPlaying &&
      !this.isPaused &&
      !this.masterMuted &&
      !this.musicMuted &&
      this.masterVolumePct > 0 &&
      this.musicVolumePct > 0
    );
  }

  isSfxAudible() {
    return !this.masterMuted && !this.sfxMuted && this.masterVolumePct > 0 && this.sfxVolumePct > 0;
  }

  applyBgmGain(timeConstant = 0.25) {
    if (!this.bgmMaster || !this.ctx) return;
    const raw = this.isPlaying && !this.isPaused
      ? computeEffectiveGain({
          muted: this.masterMuted,
          channelMuted: this.musicMuted,
          masterVolume: this.masterVolumePct,
          channelVolume: this.musicVolumePct,
          maxGain: 0.56,
        })
      : 0;
    const target = Math.max(0.0001, raw);
    try {
      this.bgmMaster.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    } catch {
      // Ignore Web Audio ramp error
    }
  }

  applySfxGain(timeConstant = 0.08) {
    if (!this.sfxMaster || !this.ctx) return;
    const raw = computeEffectiveGain({
      muted: this.masterMuted,
      channelMuted: this.sfxMuted,
      masterVolume: this.masterVolumePct,
      channelVolume: this.sfxVolumePct,
      maxGain: 0.62,
    });
    const target = Math.max(0.0001, raw);
    try {
      this.sfxMaster.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    } catch {
      // Ignore Web Audio ramp error
    }
  }

  triggerPadChord(notes, when, durationSec, volume = 0.14) {
    const ctx = this.ctx;
    if (!ctx || !this.bgmMaster || !Array.isArray(notes)) return;
    const startAt = Math.max(ctx.currentTime + 0.01, when);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620 + this.adaptiveIntensity * 320, startAt);
    filter.Q.setValueAtTime(0.5, startAt);

    const env = ctx.createGain();
    const peak = Math.max(0.01, volume * 0.28);
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(peak, startAt + 0.75);
    env.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    filter.connect(env);
    env.connect(this.bgmMaster);

    notes.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToHz(midi), startAt);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * 2.5, startAt);
      osc.connect(filter);
      osc.start(startAt);
      osc.stop(startAt + durationSec + 0.08);
    });
  }

  triggerPluckNote(midi, when, velocity = 0.34, duration = 1.9, voice = 'celesta', targetBus = null) {
    const ctx = this.ctx;
    const dest = targetBus || this.bgmMaster;
    if (!ctx || !dest) return;
    const startAt = Math.max(ctx.currentTime + 0.008, when);
    const freq = midiToHz(midi);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(voice === 'celesta' ? Math.min(2800, freq * 3.8) : Math.min(1600, freq * 2.5), startAt);
    filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.3), startAt + Math.min(1.2, duration * 0.65));

    const env = ctx.createGain();
    const peak = Math.max(0.015, Math.min(0.24, velocity * 0.36));
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(peak, startAt + 0.014);
    env.gain.exponentialRampToValueAtTime(peak * 0.35, startAt + 0.28);
    env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startAt);

    const osc2 = ctx.createOscillator();
    osc2.type = voice === 'celesta' ? 'sine' : 'triangle';
    osc2.frequency.setValueAtTime(freq * (voice === 'celesta' ? 2 : 3), startAt);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(voice === 'celesta' ? 0.24 : 0.1, startAt);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(env);
    env.connect(dest);
    if (this.delayNode && dest === this.bgmMaster) {
      env.connect(this.delayNode);
    }

    const stopAt = startAt + duration + 0.06;
    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  scheduleLookahead() {
    if (!this.isBgmAudible() || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    const track = getSoundtrackProfile(this.activeTrackId);
    if (this.nextStepTime < this.ctx.currentTime - 0.5) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }
    const lookaheadSec = 0.3;
    let count = 0;
    while (this.nextStepTime < this.ctx.currentTime + lookaheadSec && count < 4) {
      const stepIdx = this.currentStep % track.loopSteps;
      const padChord = track.padChords[stepIdx];
      if (padChord) {
        this.triggerPadChord(padChord, this.nextStepTime, track.stepSec * 8.2, track.padVolume);
      }

      const melodyNotes = track.melodySteps.filter((n) => n.step === stepIdx);
      melodyNotes.forEach((n, idx) => {
        this.triggerPluckNote(
          n.midi,
          this.nextStepTime + idx * 0.02,
          n.vel * (track.melodyVolume / 0.25),
          n.dur,
          track.voice
        );
      });

      // Adaptive upper harmony layer blooms in smoothly as combo/warmth rises
      if (this.adaptiveIntensity >= 0.3 && track.harmonySteps?.length) {
        const harmonyScale = Math.min(1, (this.adaptiveIntensity - 0.25) / 0.75);
        const harmonyNotes = track.harmonySteps.filter((n) => n.step === stepIdx);
        harmonyNotes.forEach((n) => {
          this.triggerPluckNote(
            n.midi,
            this.nextStepTime + 0.025,
            n.vel * harmonyScale,
            n.dur,
            'celesta'
          );
        });
      }

      this.nextStepTime += track.stepSec;
      this.currentStep = (this.currentStep + 1) % track.loopSteps;
      count += 1;
    }
  }

  playTrack(trackId) {
    const nextId = trackId || 'lobby-lounge';
    const ctx = this.ensureGraph();
    this.activeTrackId = nextId;
    this.isPaused = false;
    this.isPlaying = true;
    if (!ctx) return;

    this.currentStep = 0;
    this.nextStepTime = ctx.currentTime + 0.06;
    this.applyBgmGain(0.35);
    this.scheduleLookahead();

    if (!this.schedulerTimer && typeof window !== 'undefined') {
      this.schedulerTimer = window.setInterval(() => {
        this.scheduleLookahead();
      }, 115);
    }
  }

  setIntensity(combo = 1, warmthPct = 0) {
    const comboFactor = Math.max(0, Math.min(1, (combo - 1) / 3));
    const warmthFactor = Math.max(0, Math.min(1, warmthPct / 100));
    this.adaptiveIntensity = Math.min(1, comboFactor * 0.55 + warmthFactor * 0.45);
  }

  pauseTrack() {
    this.isPaused = true;
    this.applyBgmGain(0.18);
  }

  resumeTrack() {
    if (!this.activeTrackId) return;
    const ctx = this.ensureGraph();
    this.isPaused = false;
    if (ctx) {
      this.nextStepTime = ctx.currentTime + 0.08;
      this.applyBgmGain(0.24);
      this.scheduleLookahead();
    }
  }

  stopTrack() {
    this.isPlaying = false;
    this.isPaused = false;
    this.activeTrackId = null;
    this.adaptiveIntensity = 0;
    if (this.schedulerTimer && typeof window !== 'undefined') {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.applyBgmGain(0.2);
  }

  wakeSchedulerIfAudible() {
    if (!this.isBgmAudible() || !this.activeTrackId) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.nextStepTime = ctx.currentTime + 0.06;
    this.applyBgmGain(0.16);
    this.scheduleLookahead();
    if (!this.schedulerTimer && typeof window !== 'undefined') {
      this.schedulerTimer = window.setInterval(() => {
        this.scheduleLookahead();
      }, 115);
    }
  }

  setMasterMuted(muted) {
    this.masterMuted = Boolean(muted);
    this.applyBgmGain(0.12);
    this.applySfxGain(0.08);
    if (!this.masterMuted) {
      this.wakeSchedulerIfAudible();
    }
  }

  setMasterVolume(pct) {
    this.masterVolumePct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    this.applyBgmGain(0.08);
    this.applySfxGain(0.06);
    if (this.masterVolumePct > 0) {
      this.wakeSchedulerIfAudible();
    }
  }

  setMusicVolume(pct) {
    this.musicVolumePct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    this.applyBgmGain(0.08);
    if (this.musicVolumePct > 0) {
      this.wakeSchedulerIfAudible();
    }
  }

  setSfxVolume(pct) {
    this.sfxVolumePct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    this.applySfxGain(0.06);
  }

  setMusicMuted(muted) {
    this.musicMuted = Boolean(muted);
    this.applyBgmGain(0.15);
    if (!this.musicMuted) {
      this.wakeSchedulerIfAudible();
    }
  }

  setSfxMuted(muted) {
    this.sfxMuted = Boolean(muted);
    this.applySfxGain(0.08);
  }

  // --- In-Key Gesture Sound Effects (locked to active soundtrack's musical scale) ---

  playGatherPulse(orbitCount = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = getSoundtrackProfile(this.activeTrackId || 'firefly-nocturne').keyScaleMidi;
    const midi = scale[Math.min(2, Math.max(0, orbitCount % 3))] - 12;
    this.triggerPluckNote(midi, ctx.currentTime + 0.01, 0.24, 0.55, 'kalimba', this.sfxMaster);
  }

  playBloomChord(bloomCount = 1, combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = getSoundtrackProfile(this.activeTrackId || 'firefly-nocturne').keyScaleMidi;
    const baseIdx = Math.min(scale.length - 4, Math.max(0, combo - 1));
    const notesCount = Math.min(4, Math.max(2, bloomCount + 1));
    const now = ctx.currentTime + 0.01;
    for (let i = 0; i < notesCount; i += 1) {
      const midi = scale[Math.min(scale.length - 1, baseIdx + i)];
      this.triggerPluckNote(midi, now + i * 0.065, 0.42, 1.35, 'celesta', this.sfxMaster);
    }
  }

  playLanternPinch(combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = getSoundtrackProfile(this.activeTrackId || 'firefly-nocturne').keyScaleMidi;
    const highIdx = Math.min(scale.length - 1, 4 + Math.min(4, combo));
    const now = ctx.currentTime + 0.01;
    this.triggerPluckNote(scale[Math.max(0, highIdx - 2)], now, 0.45, 1.5, 'celesta', this.sfxMaster);
    this.triggerPluckNote(scale[highIdx], now + 0.08, 0.48, 1.8, 'celesta', this.sfxMaster);
    this.triggerPluckNote(scale[highIdx] + 12, now + 0.16, 0.30, 1.9, 'celesta', this.sfxMaster);
  }

  playBreezeWave() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = getSoundtrackProfile(this.activeTrackId || 'firefly-nocturne').keyScaleMidi;
    const now = ctx.currentTime + 0.01;
    [scale[1], scale[3], scale[4]].forEach((midi, idx) => {
      this.triggerPluckNote(midi, now + idx * 0.055, 0.22, 0.9, 'celesta', this.sfxMaster);
    });
  }

  playGentleSlowCue() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    this.triggerPluckNote(50, ctx.currentTime + 0.01, 0.22, 0.24, 'kalimba', this.sfxMaster);
  }

  playFingerNote(fingerIndex = 0, combo = 1, isHit = true) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    // 4 fingers map cleanly to C5 (72), D5 (74), E5 (76), G5 (79)
    const fingerMidis = [72, 74, 76, 79];
    const midi = fingerMidis[Math.max(0, Math.min(3, fingerIndex))];
    const now = ctx.currentTime + 0.008;
    this.triggerPluckNote(midi, now, isHit ? 0.46 : 0.28, isHit ? 1.55 : 0.9, 'kalimba', this.sfxMaster);
    if (isHit && combo >= 2) {
      this.triggerPluckNote(midi + 12, now + 0.045, 0.22, 1.35, 'celesta', this.sfxMaster);
    }
  }

  playFlourishChord(combo = 2) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const notes = combo >= 3 ? [60, 64, 67, 72, 76, 79] : [60, 64, 67, 72, 74];
    const now = ctx.currentTime + 0.01;
    notes.forEach((midi, idx) => {
      this.triggerPluckNote(midi, now + idx * 0.055, 0.38, 1.85, 'celesta', this.sfxMaster);
    });
  }

  playLotusGateChime(combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    // Japanese Yo pentatonic chord (D, G, A, D5, E5)
    const scale = [62, 67, 69, 74, 76, 79];
    const baseIdx = Math.min(2, Math.max(0, combo - 1));
    const now = ctx.currentTime + 0.01;
    this.triggerPluckNote(scale[baseIdx], now, 0.42, 1.6, 'celesta', this.sfxMaster);
    this.triggerPluckNote(scale[baseIdx + 2], now + 0.075, 0.44, 1.8, 'celesta', this.sfxMaster);
    if (combo >= 3) {
      this.triggerPluckNote(scale[baseIdx + 3], now + 0.145, 0.34, 1.9, 'celesta', this.sfxMaster);
    }
  }

  playBlossomChime() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.01;
    this.triggerPluckNote(79, now, 0.32, 1.15, 'celesta', this.sfxMaster);
    this.triggerPluckNote(81, now + 0.06, 0.24, 1.25, 'celesta', this.sfxMaster);
  }

  playPaddleHit(spin = 0, rallyStreak = 1, side = 'left') {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = getSoundtrackProfile(this.activeTrackId || 'bamboo-rally').keyScaleMidi;
    const stepIdx = Math.min(scale.length - 1, Math.max(0, (rallyStreak - 1) % scale.length));
    const baseMidi = scale[stepIdx] + (side === 'right' ? 2 : 0);
    const now = ctx.currentTime + 0.008;
    // Warm wooden bamboo paddle knock + subtle pentatonic chime
    this.triggerPluckNote(baseMidi - 12, now, 0.36, 0.32, 'kalimba', this.sfxMaster);
    this.triggerPluckNote(baseMidi, now + 0.015, 0.34, 0.95, 'kalimba', this.sfxMaster);
    if (Math.abs(spin) >= 0.28) {
      // Shimmering overtone when wrist-tilt spin is applied
      this.triggerPluckNote(baseMidi + 12, now + 0.04, 0.22, 1.1, 'celesta', this.sfxMaster);
    }
  }

  playShieldBounce(rallyStreak = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = getSoundtrackProfile(this.activeTrackId || 'bamboo-rally').keyScaleMidi;
    const baseIdx = Math.min(scale.length - 3, Math.max(0, rallyStreak % 4));
    const now = ctx.currentTime + 0.008;
    this.triggerPluckNote(scale[baseIdx], now, 0.38, 1.25, 'celesta', this.sfxMaster);
    this.triggerPluckNote(scale[baseIdx + 2], now + 0.055, 0.34, 1.45, 'celesta', this.sfxMaster);
  }

  playSoftServe() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.01;
    this.triggerPluckNote(67, now, 0.28, 0.85, 'kalimba', this.sfxMaster);
    this.triggerPluckNote(74, now + 0.055, 0.26, 1.0, 'celesta', this.sfxMaster);
  }

  playRallyPoint(isPlayerPoint = true) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.01;
    const notes = isPlayerPoint ? [67, 71, 74, 79] : [71, 67, 64];
    notes.forEach((midi, idx) => {
      this.triggerPluckNote(midi, now + idx * 0.065, isPlayerPoint ? 0.36 : 0.24, 1.35, 'celesta', this.sfxMaster);
    });
  }

  playCheckpointPass(combo = 1, centered = false) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = [65, 69, 72, 74, 77, 81];
    const baseIdx = Math.min(2, Math.max(0, combo - 1));
    const now = ctx.currentTime + 0.01;
    this.triggerPluckNote(scale[baseIdx], now, 0.42, 1.45, 'kalimba', this.sfxMaster);
    this.triggerPluckNote(scale[baseIdx + 2], now + 0.065, 0.44, 1.75, 'celesta', this.sfxMaster);
    if (centered || combo >= 3) {
      this.triggerPluckNote(scale[Math.min(scale.length - 1, baseIdx + 3)], now + 0.13, 0.34, 1.9, 'celesta', this.sfxMaster);
    }
  }

  playBreezeOrb(combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = [69, 72, 74, 77, 79, 81];
    const midi = scale[Math.min(scale.length - 1, Math.max(0, combo % scale.length))];
    const now = ctx.currentTime + 0.008;
    this.triggerPluckNote(midi, now, 0.32, 0.95, 'celesta', this.sfxMaster);
  }

  playBreezeBoost() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.01;
    [65, 69, 72, 77].forEach((midi, idx) => {
      this.triggerPluckNote(midi, now + idx * 0.045, 0.24, 0.9, 'celesta', this.sfxMaster);
    });
  }

  playGearShift(direction = 'up', gear = 2) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.008;
    const baseMidi = 53 + Math.max(0, Math.min(2, (Number(gear) || 2) - 1)) * 5;
    if (direction === 'down') {
      this.triggerPluckNote(baseMidi + 5, now, 0.22, 0.22, 'kalimba', this.sfxMaster);
      this.triggerPluckNote(baseMidi, now + 0.055, 0.24, 0.34, 'kalimba', this.sfxMaster);
    } else {
      this.triggerPluckNote(baseMidi, now, 0.2, 0.2, 'kalimba', this.sfxMaster);
      this.triggerPluckNote(baseMidi + 7, now + 0.05, 0.26, 0.38, 'celesta', this.sfxMaster);
    }
  }

  playShoulderNudge() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    this.triggerPluckNote(45, ctx.currentTime + 0.01, 0.22, 0.28, 'kalimba', this.sfxMaster);
  }

  playLanternRipple(combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = [63, 67, 70, 72, 75, 79];
    const baseIdx = Math.min(2, Math.max(0, combo - 1));
    const now = ctx.currentTime + 0.01;
    this.triggerPluckNote(scale[baseIdx], now, 0.38, 1.8, 'celesta', this.sfxMaster);
    this.triggerPluckNote(scale[baseIdx + 2], now + 0.085, 0.4, 2.0, 'celesta', this.sfxMaster);
    if (combo >= 2) {
      this.triggerPluckNote(scale[Math.min(scale.length - 1, baseIdx + 3)], now + 0.17, 0.28, 2.2, 'celesta', this.sfxMaster);
    }
  }

  playGazeHarmony(combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = [63, 65, 67, 70, 72, 75];
    const midi = scale[Math.min(scale.length - 1, Math.max(0, combo % scale.length))];
    this.triggerPluckNote(midi, ctx.currentTime + 0.01, 0.26, 1.35, 'celesta', this.sfxMaster);
  }

  playBowDrawCue() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.008;
    // Soft warm wooden tension cue
    this.triggerPluckNote(50, now, 0.20, 0.42, 'kalimba', this.sfxMaster);
    this.triggerPluckNote(57, now + 0.055, 0.16, 0.55, 'kalimba', this.sfxMaster);
  }

  playSteadyLockChime(combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = [69, 72, 74, 76, 79, 81];
    const midi = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    const now = ctx.currentTime + 0.01;
    this.triggerPluckNote(midi, now, 0.32, 1.55, 'celesta', this.sfxMaster);
    this.triggerPluckNote(midi + 12, now + 0.045, 0.18, 1.75, 'celesta', this.sfxMaster);
  }

  playBowRelease(wasSteady = false) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.006;
    // Silk bowstring pluck + crisp upward release overtone
    this.triggerPluckNote(57, now, 0.30, 0.35, 'kalimba', this.sfxMaster);
    this.triggerPluckNote(wasSteady ? 69 : 64, now + 0.02, 0.24, 0.65, 'celesta', this.sfxMaster);
  }

  playTargetHit(ring = 'inner', combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.008;
    if (ring === 'miss') {
      this.triggerPluckNote(50, now, 0.14, 0.24, 'kalimba', this.sfxMaster);
      return;
    }
    const scale = [62, 67, 69, 74, 76, 79, 81];
    const baseIdx = Math.min(3, Math.max(0, combo - 1));
    if (ring === 'bullseye') {
      // Resonant wooden impact + luminous 3-note temple bell chord
      this.triggerPluckNote(50, now, 0.26, 0.28, 'kalimba', this.sfxMaster);
      this.triggerPluckNote(scale[baseIdx], now + 0.015, 0.42, 1.65, 'celesta', this.sfxMaster);
      this.triggerPluckNote(scale[baseIdx + 2], now + 0.075, 0.44, 1.85, 'celesta', this.sfxMaster);
      this.triggerPluckNote(scale[baseIdx + 3] || 81, now + 0.14, 0.34, 2.05, 'celesta', this.sfxMaster);
    } else if (ring === 'inner') {
      this.triggerPluckNote(50, now, 0.22, 0.26, 'kalimba', this.sfxMaster);
      this.triggerPluckNote(scale[baseIdx], now + 0.015, 0.36, 1.35, 'celesta', this.sfxMaster);
      this.triggerPluckNote(scale[baseIdx + 2], now + 0.07, 0.32, 1.5, 'celesta', this.sfxMaster);
    } else {
      this.triggerPluckNote(50, now, 0.20, 0.24, 'kalimba', this.sfxMaster);
      this.triggerPluckNote(scale[baseIdx], now + 0.015, 0.30, 1.1, 'kalimba', this.sfxMaster);
    }
  }

  playWindBellBreeze(combo = 1) {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const now = ctx.currentTime + 0.01;
    const notes = combo >= 3 ? [74, 76, 79, 81, 86] : [69, 74, 76, 79];
    notes.forEach((midi, idx) => {
      this.triggerPluckNote(midi, now + idx * 0.06, 0.32, 1.85, 'celesta', this.sfxMaster);
    });
  }

  playRoundComplete() {
    if (!this.isSfxAudible()) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applySfxGain();
    const scale = getSoundtrackProfile(this.activeTrackId || 'firefly-nocturne').keyScaleMidi;
    const now = ctx.currentTime + 0.02;
    [scale[0], scale[2], scale[3], scale[5], scale[7] || scale[scale.length - 1]].forEach((midi, idx) => {
      this.triggerPluckNote(midi, now + idx * 0.11, 0.42, 2.2, 'celesta', this.sfxMaster);
    });
  }
}

export const gameRoomAudio = new GameRoomAudioEngine();
