/**
 * Physio Hack — Native Web Audio API Procedural Sound Engine
 * Gentle chimes, soothing harmonic breath pads, and subtle wooden cues.
 */

import { computeEffectiveGain } from './audioPreferences.js';

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicMuted = false;
    this.sfxMuted = false;
    this.masterVolume = 75;
    this.musicVolume = 68;
    this.sfxVolume = 75;
    this.soundscapeId = 'warm-chimes';
    this.ambientGain = null;
    this.ambientOscs = [];
    this.isAmbientRunning = false;
    this.ambientDesired = false;
  }

  ensureContext() {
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
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getAmbientTargetGain() {
    return computeEffectiveGain({
      muted: this.muted,
      channelMuted: this.musicMuted,
      masterVolume: this.masterVolume,
      channelVolume: this.musicVolume,
      maxGain: 0.055,
    });
  }

  getSfxGainMultiplier() {
    return computeEffectiveGain({
      muted: this.muted,
      channelMuted: this.sfxMuted,
      masterVolume: this.masterVolume,
      channelVolume: this.sfxVolume,
      maxGain: 1.35,
    });
  }

  applyAmbientGain(timeConstant = 0.14) {
    if (
      this.ambientDesired &&
      !this.isAmbientRunning &&
      !this.muted &&
      !this.musicMuted &&
      this.getAmbientTargetGain() > 0.0002
    ) {
      this.startAmbient();
      return;
    }
    if (!this.ambientGain || !this.ctx) return;
    const target = Math.max(0.0001, this.getAmbientTargetGain());
    try {
      this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    } catch {
      // Ignore Web Audio ramp error
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyAmbientGain(0.12);
  }

  setMusicMuted(muted) {
    this.musicMuted = Boolean(muted);
    this.applyAmbientGain(0.12);
  }

  setSfxMuted(muted) {
    this.sfxMuted = Boolean(muted);
  }

  setMasterVolume(pct) {
    this.masterVolume = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    this.applyAmbientGain(0.08);
  }

  setMusicVolume(pct) {
    this.musicVolume = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    this.applyAmbientGain(0.08);
  }

  setSfxVolume(pct) {
    this.sfxVolume = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  }

  setSoundscape(soundscapeId) {
    this.soundscapeId = soundscapeId || 'warm-chimes';
    if (this.isAmbientRunning) {
      this.stopAmbient();
      this.startAmbient();
    }
  }

  startAmbient() {
    this.ambientDesired = true;
    if (this.muted || this.musicMuted || this.isAmbientRunning) return;
    const targetGain = this.getAmbientTargetGain();
    if (targetGain <= 0.0002) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, targetGain), ctx.currentTime + 1.5);
    gain.connect(ctx.destination);

    // Pick harmonic intervals matching the equipped ambient soundscape
    const freqs =
      this.soundscapeId === 'kyoto-rain'
        ? [174.61, 261.63, 349.23]
        : this.soundscapeId === 'fjord-drone'
          ? [130.81, 196.0, 293.66]
          : [196.0, 293.66];

    const oscs = freqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, ctx.currentTime);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(idx === 0 ? 0.65 : 0.25, ctx.currentTime);

      osc.connect(filter);
      filter.connect(subGain);
      subGain.connect(gain);
      osc.start();
      return osc;
    });

    this.ambientGain = gain;
    this.ambientOscs = oscs;
    this.isAmbientRunning = true;
  }

  stopAmbient() {
    this.ambientDesired = false;
    if (!this.isAmbientRunning) return;
    const ctx = this.ctx;
    if (this.ambientGain && ctx) {
      try {
        this.ambientGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
      } catch {
        // Ignore stopped node error
      }
    }
    const oscsToStop = this.ambientOscs;
    this.ambientOscs = [];
    this.ambientGain = null;
    this.isAmbientRunning = false;

    setTimeout(() => {
      oscsToStop.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore
        }
      });
    }, 300);
  }

  playTone(freq, { duration = 0.55, type = 'sine', volume = 0.11, detune = 0 } = {}) {
    if (this.muted || this.sfxMuted) return;
    const sfxScale = this.getSfxGainMultiplier();
    const scaledVolume = volume * sfxScale;
    if (scaledVolume <= 0.0005) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detune) osc.detune.setValueAtTime(detune, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(scaledVolume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  playCalibrationTick(step) {
    const pitch = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(0, step))];
    this.playTone(pitch, { duration: 0.35, volume: 0.08 });
  }

  playChargeFull() {
    this.playTone(392.0, { duration: 0.45, volume: 0.09 });
    setTimeout(() => this.playTone(440.0, { duration: 0.45, volume: 0.08 }), 110);
  }

  playPromptRelease() {
    this.playTone(523.25, { duration: 0.5, volume: 0.09 });
    setTimeout(() => this.playTone(392.0, { duration: 0.7, volume: 0.08 }), 140);
  }

  playRepComplete(combo = 1) {
    const baseIdx = Math.min(3, Math.floor(combo));
    const n1 = PENTATONIC_HZ[baseIdx];
    const n2 = PENTATONIC_HZ[baseIdx + 2];
    const n3 = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, baseIdx + 3)];
    const jitter = (Math.random() - 0.5) * 12;
    this.playTone(n1, { duration: 0.65, volume: 0.1, detune: jitter });
    setTimeout(() => this.playTone(n2, { duration: 0.7, volume: 0.09, detune: jitter }), 95);
    setTimeout(() => this.playTone(n3, { duration: 0.85, volume: 0.08, detune: jitter }), 190);
  }

  playStageComplete() {
    [261.63, 329.63, 392.0, 523.25].forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, { duration: 0.9, volume: 0.09 });
      }, idx * 110);
    });
  }

  playJerkyTap() {
    // Soft muted wooden knock — gentle reminder, never harsh
    this.playTone(165, { duration: 0.14, type: 'triangle', volume: 0.08 });
  }

  playSessionComplete() {
    [261.63, 329.63, 392.0, 440.0, 523.25].forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, { duration: 1.2, volume: 0.1 });
      }, idx * 130);
    });
  }

  // Distinct closed-eye audio cues for Digital Eye Reset & 20-20-20 Horizon Rest
  playEyeCloseCue() {
    // Low warm descending fifth — signals soft eyelid closure
    this.playTone(329.63, { duration: 0.55, volume: 0.08 });
    setTimeout(() => this.playTone(246.94, { duration: 0.75, volume: 0.075 }), 130);
  }

  playEyeOpenNearCue() {
    // Gentle mid-range bell — signals soft open / near-focus anchor
    this.playTone(392.0, { duration: 0.55, volume: 0.085 });
  }

  playEyeHorizonCue() {
    // Airy open fifth — signals shift gaze to distant horizon (20ft / 6m)
    this.playTone(392.0, { duration: 0.7, volume: 0.08 });
    setTimeout(() => this.playTone(587.33, { duration: 0.95, volume: 0.075 }), 120);
  }

  playHorizonRestComplete() {
    // Serene warm 3-note chime signaling 20-second rest complete (safe with eyes shut)
    [329.63, 392.0, 523.25].forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, { duration: 1.0, volume: 0.09 });
      }, idx * 140);
    });
  }
}

export const soundEngine = new SoundEngine();
