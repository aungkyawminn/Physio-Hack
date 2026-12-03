/**
 * Physio Hack — Procedural Soft Felt-Piano Web Audio Synthesizer
 * 100% client-side, zero AI/API costs, zero external MP3 dependencies.
 * Generates warm, muted acoustic felt-piano harmonies tuned to a calm 30s story arc.
 */

// MIDI note -> frequency helper
function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 4-bar gentle felt-piano progression at 66 BPM (eighth-note grid = ~0.454s per step, 32 steps per loop)
// Chords: Cmaj9 -> Am9 -> Fmaj7 -> G6(add9)
const STEP_DURATION_SEC = 0.48;
const LOOP_STEPS = 32;

const PIANO_SCORE = [
  // Bar 1: Cmaj9 (steps 0..7)
  { step: 0, midi: 48, vel: 0.42, dur: 3.4 }, // C3 bass
  { step: 0, midi: 55, vel: 0.34, dur: 3.2 }, // G3
  { step: 0, midi: 64, vel: 0.44, dur: 2.8 }, // E4
  { step: 2, midi: 62, vel: 0.38, dur: 2.2 }, // D4 (9th)
  { step: 4, midi: 67, vel: 0.42, dur: 2.4 }, // G4
  { step: 6, midi: 71, vel: 0.36, dur: 2.6 }, // B4 (maj7)

  // Bar 2: Am9 (steps 8..15)
  { step: 8, midi: 45, vel: 0.42, dur: 3.4 }, // A2 bass
  { step: 8, midi: 52, vel: 0.32, dur: 3.1 }, // E3
  { step: 8, midi: 60, vel: 0.42, dur: 2.8 }, // C4
  { step: 10, midi: 64, vel: 0.38, dur: 2.2 }, // E4
  { step: 12, midi: 71, vel: 0.40, dur: 2.5 }, // B4 (9th)
  { step: 14, midi: 67, vel: 0.35, dur: 2.4 }, // G4

  // Bar 3: Fmaj7 (steps 16..23)
  { step: 16, midi: 41, vel: 0.40, dur: 3.5 }, // F2 bass
  { step: 16, midi: 53, vel: 0.34, dur: 3.2 }, // F3
  { step: 16, midi: 60, vel: 0.40, dur: 2.8 }, // C4
  { step: 18, midi: 64, vel: 0.38, dur: 2.4 }, // E4 (maj7)
  { step: 20, midi: 69, vel: 0.42, dur: 2.5 }, // A4
  { step: 22, midi: 67, vel: 0.34, dur: 2.2 }, // G4

  // Bar 4: G6 / Cadd9 resolution breath (steps 24..31)
  { step: 24, midi: 43, vel: 0.40, dur: 3.5 }, // G2 bass
  { step: 24, midi: 55, vel: 0.34, dur: 3.1 }, // G3
  { step: 24, midi: 62, vel: 0.40, dur: 2.6 }, // D4
  { step: 26, midi: 64, vel: 0.38, dur: 2.4 }, // E4 (6th)
  { step: 28, midi: 69, vel: 0.38, dur: 2.6 }, // A4 (9th)
  { step: 30, midi: 67, vel: 0.34, dur: 2.8 }, // G4
];

class FeltPianoEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.delayNode = null;
    this.feedbackGain = null;
    this.wetGain = null;
    this.isPlaying = false;
    this.muted = false;
    this.volume = 0.58;
    this.schedulerTimer = null;
    this.currentStep = 0;
    this.nextStepTime = 0;
  }

  ensureGraph() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }

      // Master output bus
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0.0001 : this.volume * 0.42, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      // Soft warm felt-room delay tail
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.setValueAtTime(0.32, this.ctx.currentTime);

      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(920, this.ctx.currentTime);

      this.feedbackGain = this.ctx.createGain();
      this.feedbackGain.gain.setValueAtTime(0.24, this.ctx.currentTime);

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.setValueAtTime(0.28, this.ctx.currentTime);

      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.feedbackGain);
      this.feedbackGain.connect(this.delayNode);
      delayFilter.connect(this.wetGain);
      this.wetGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  triggerFeltNote(midi, when, velocity = 0.4, duration = 2.6) {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    const freq = midiToHz(midi);
    const startAt = Math.max(ctx.currentTime + 0.005, when);

    // Velocity-damped felt hammer filter
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff = Math.min(1850, freq * 3.2 + velocity * 520);
    const tailCutoff = Math.max(320, freq * 1.45);
    filter.frequency.setValueAtTime(peakCutoff, startAt);
    filter.frequency.exponentialRampToValueAtTime(tailCutoff, startAt + Math.min(1.4, duration * 0.65));
    filter.Q.setValueAtTime(0.65, startAt);

    // Piano amplitude envelope: soft felt attack + smooth natural string decay
    const env = ctx.createGain();
    const peakGain = Math.max(0.02, Math.min(0.24, velocity * 0.34));
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(peakGain, startAt + 0.018);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.48, startAt + 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    // Fundamental warm sine body
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startAt);

    // 2nd harmonic soft triangle (slightly detuned like real unison piano strings)
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startAt);
    osc2.detune.setValueAtTime(2.4, startAt);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.18, startAt);

    // Gentle 3rd harmonic wooden resonance
    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, startAt);
    osc3.detune.setValueAtTime(-1.8, startAt);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.06, startAt);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    osc3.connect(g3);
    g3.connect(filter);

    filter.connect(env);
    env.connect(this.masterGain);
    if (this.delayNode) {
      env.connect(this.delayNode);
    }

    const stopAt = startAt + duration + 0.08;
    osc1.start(startAt);
    osc2.start(startAt);
    osc3.start(startAt);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  }

  scheduleLookahead() {
    if (!this.isPlaying || !this.ctx || this.ctx.state !== 'running') return;
    if (this.nextStepTime < this.ctx.currentTime - 0.5) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }
    const lookaheadSec = 0.28;
    let stepsScheduled = 0;
    while (this.nextStepTime < this.ctx.currentTime + lookaheadSec && stepsScheduled < 4) {
      const stepIdx = this.currentStep % LOOP_STEPS;
      const notes = PIANO_SCORE.filter((n) => n.step === stepIdx);
      notes.forEach((note, idx) => {
        // Subtle human timing micro-roll for chordal warmth
        const humanOffset = idx * 0.016 + (Math.sin(this.currentStep * 1.7 + idx) * 0.004);
        this.triggerFeltNote(note.midi, this.nextStepTime + humanOffset, note.vel, note.dur);
      });
      this.nextStepTime += STEP_DURATION_SEC;
      this.currentStep = (this.currentStep + 1) % LOOP_STEPS;
      stepsScheduled += 1;
    }
  }

  start(fromTimeSec = 0) {
    const ctx = this.ensureGraph();
    if (!ctx) return;

    this.applyMasterVolume(0.22);

    if (this.isPlaying) return;
    this.isPlaying = true;
    this.currentStep = Math.floor((Math.max(0, fromTimeSec) / STEP_DURATION_SEC)) % LOOP_STEPS;
    this.nextStepTime = ctx.currentTime + 0.04;
    this.scheduleLookahead();

    if (!this.schedulerTimer) {
      this.schedulerTimer = window.setInterval(() => {
        this.scheduleLookahead();
      }, 110);
    }
  }

  syncToTime(sec) {
    this.currentStep = Math.floor(Math.max(0, sec) / STEP_DURATION_SEC) % LOOP_STEPS;
    if (this.ctx && this.isPlaying) {
      this.nextStepTime = this.ctx.currentTime + 0.06;
    }
  }

  pause() {
    this.isPlaying = false;
    if (this.schedulerTimer) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.14);
      } catch {
        // Ignore ramp error
      }
    }
  }

  stop() {
    this.pause();
    this.currentStep = 0;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyMasterVolume(0.12);
  }

  setVolume(vol) {
    const clamped = Math.max(0, Math.min(1, Number(vol)));
    this.volume = Number.isFinite(clamped) ? clamped : 0.58;
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    this.applyMasterVolume(0.1);
  }

  applyMasterVolume(timeConstant = 0.12) {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0.0001 : Math.max(0.0001, this.volume * 0.44);
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    } catch {
      // Ignore audio node errors
    }
  }

  /**
   * Plays a single peaceful felt-piano chord cue (used by the 10-second Quick Reset mini-widget).
   */
  playSoftChord(kind = 'inhale') {
    if (this.muted) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    this.applyMasterVolume(0.08);
    const now = ctx.currentTime + 0.02;
    const chords = {
      inhale: [48, 55, 64, 67], // Cmaj
      exhale: [45, 52, 60, 62], // Am(add9) gentle release
      complete: [48, 55, 62, 64, 71], // Cmaj9 peaceful resolution
    };
    const notes = chords[kind] || chords.inhale;
    notes.forEach((midi, i) => {
      this.triggerFeltNote(midi, now + i * 0.045, 0.36, 2.8);
    });
  }

  /**
   * Plays a whisper-quiet harmonic bell cue when the 30s explainer transitions between chapters.
   */
  playChapterChime(chapterIndex = 0) {
    if (this.muted || !this.isPlaying) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    const chimeScale = [64, 67, 69, 71, 72, 76]; // E4 -> G4 -> A4 -> B4 -> C5 -> E5 ascending warmth
    const midi = chimeScale[Math.max(0, Math.min(chimeScale.length - 1, chapterIndex))];
    this.triggerFeltNote(midi, now, 0.24, 1.8);
    if (chapterIndex === 5) {
      // Gentle uplifting 5th on the final Hero HP payoff chapter
      this.triggerFeltNote(79, now + 0.09, 0.22, 2.4);
    }
  }
}

export const pianoEngine = new FeltPianoEngine();
