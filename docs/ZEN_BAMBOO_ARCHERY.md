# Zen Bamboo Archery — Game Room Flagship for Shoulders & Chest

Add **Zen Bamboo Archery** as the 7th playable Game Room experience—and the first Game Room game dedicated specifically to **shoulders, upper back, and chest opening**—using a serene 2D Canvas sanctuary aesthetic, live on-device MediaPipe upper-body pose tracking with full keyboard/mouse fallback, and free access for all users.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The decisions below reflect your confirmed choices from our alignment step. Review the planned experience and defaults before clicking **Proceed**.

- **Confirmed Game Concept**: **Zen Bamboo Archery** targeting rounded desk shoulders, upper-trapezius tension, and tight chest muscles via controlled scapular retraction and gentle release.
- **Confirmed Milestone Scope**: **1 polished flagship game** built to the full quality bar of the Game Room (custom emblem, clinical citations, dedicated procedural soundtrack, live Hero HP healing, personal bests, and 100% English/Burmese parity).
- **Confirmed Visual Style**: **Serene 2D Canvas** crafted to harmonize with *Firefly Catch & Bloom*, *Koi Pond Glide*, and *Horizon Lantern Gaze*.
- **Confirmed Access Tier**: **Free for all users** to expand daily engagement and broaden upper-body recovery adoption across both Free and Pro accounts.
- **Recommended Default — Round Length & Calibration**: 90-second calm archery round preceded by a quick **3-second neutral shoulder calibration** (or instant skip in Simulated Keyboard/Mouse mode) so draw sensitivity adapts accurately to each player's desk camera angle and shoulder width.
- **Recommended Default — Lobby & Home Integration**: Add a new **Shoulders & Posture** filter tab to the Game Room Lobby so upper-body games are easy to discover alongside Eyes, Hands, Wrist, and Multiplayer, and feature **Zen Bamboo Archery** prominently in the Landing Page Game Room showcase.

---

## 1. Overview & Core Concept

### What It Does
**Zen Bamboo Archery** transforms clinical **Scapular W-Retraction** and **Autogenic Shoulder Release** into a calm, deeply satisfying 90-second archery ritual in a misty sunlit bamboo grove. Rather than rewarding frantic clicking or fast jerking, the bow responds to **slow, symmetrical chest opening** (drawing your elbows and shoulder blades back), rewards a **steady 1.8–2.2 second isometric hold** as the aim ring focuses into golden clarity, and fires a whistling cedar arrow when you **softly relax your shoulders down**—chiming paper-lantern and wind-bell targets drifting across the grove.

### Target Audience & Context
Desk workers, developers, designers, and students experiencing rounded shoulders ("desk hunch"), pectoralis tightness, and mid-afternoon upper-back fatigue who want a fun, 90-second physical reset directly from their laptop—with or without a webcam.

### Key Value
- **Closes the Biggest Game Room Gap**: Five existing games focus on hands/wrists and one targets eyes; Zen Bamboo Archery brings **upper-body posture & shoulder decompression** into the Game Room for the first time.
- **Clinically Grounded Biomechanics**: Directly reinforces lower/middle trapezius and rhomboid activation (scapular retraction + external rotation) while penalizing rushed, jerky draws and rewarding symmetrical left-right shoulder balance.
- **Zero-Friction Access**: Free for every user (Guest or Signed-In), with live Hero HP healing, XP/Sparks rewards, and automatic progression credit toward the 7-Day Tech-Neck Recovery Track when active.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Discovery & Launch**:
   - In the Game Room Lobby (and Landing Page Game Room tab), players see **Zen Bamboo Archery** with a bespoke SVG emblem, `Shoulders & Chest` focus indicator, `90s` duration, and `Free · Solo` metadata (rendered as clean unboxed typography with `·` separators).
   - Clicking **Play** opens the dedicated Game Room Stage with the player's preferred input mode (**Webcam** or **Simulated**) and a clear gesture/key guide plus a **Clinical Benefits & Sources** modal link.
2. **3-Second Neutral Posture Calibration (Webcam Mode)**:
   - On entering **Ready**, a calm translucent posture guide shows the player's live shoulder alignment and gently captures a 3-second neutral baseline (shoulder width, resting shoulder height, elbow baseline) so every user's natural build calibrates accurately. Players without a webcam—or who toggle to Simulated mode—can start immediately.
3. **Core Calm Archery Loop (90 Seconds)**:
   - **Aim Gently**: Slight, smooth torso lean left/right (`A / D` or `← / →` in simulated mode, or gentle shoulder-line tilt/pan on webcam) glides the bamboo bow's sight smoothly across 3 layered depth planes of drifting targets (near bamboo chimes, mid-grove paper targets, and distant golden spirit bells).
   - **Draw Slowly (Chest Open / Scapular W)**: Opening the elbows wide and pulling shoulder blades gently together (or holding `W` / `Space` / mouse hold in simulated mode) bends the laminated bamboo bow smoothly and draws the silk bowstring back. If movement velocity spikes too quickly, a soft **Slow & Steady** wave cue appears instead of punishing with harsh buzzers—encouraging neuromuscular control.
   - **Steady Hold (Isometric Sweet Spot)**: Holding full draw steadily for **~1.8 seconds** converges a luminous **Focus Ring** around the target and fills a circular **Steady Hold** arc (paired with text cues like `Drawing → Hold Steady → Release!` so state is never communicated by color alone).
   - **Soft Release (Shoulder Drop & Fire)**: Relaxing the arms/shoulders back down (or releasing `W` / `Space` / mouse) looses the arrow along a graceful curved arc with subtle bamboo-string twang and wind-chime resonance on impact.
   - **Bonus Reset — Shrug & Melt**: Periodically, a golden **Cloud Wind-Bell** drifts overhead; performing one slow shoulder shrug-and-drop (or tapping `S`) clears tension, triggers a breeze of floating bamboo leaves, and restores bonus **Hero HP**.
4. **Session Summary & Recovery Credit**:
   - At 90 seconds (or when ending early), the existing Game Room summary displays **Score**, **Best Streak**, **Bullseyes / Targets Hit**, **Average Shoulder Symmetry %**, **Steady Holds Completed**, **Hero HP Healed**, **XP**, **Sparks**, and transparent **MET Estimated Burn**, plus an immediate **Play Again** button with zero page reload.

### Visual Identity & Theme
- **Aesthetic Direction**: Serene **Sunlit Kyoto Bamboo Grove** in crisp 2D HTML5 Canvas—harmonizing directly with *Firefly Catch & Bloom* and *Koi Pond Glide* while feeling distinct through layered sage-emerald parallax stalks, warm parchment paper targets, cedar-wood bow craft, and drifting golden pollen/leaves.
- **Color Palette & 60-30-10 Budget (Light & Dark Adaptive)**:
  - *60% Dominant Atmosphere*: Soft mist-jade sunlit gradient (`#E8F3EE` → `#CFE5DC` in Light mode; deep twilight bamboo slate `#0A171C` → `#12272D` in Dark mode) with multi-depth silhouette bamboo stalks swaying gently on sine-wave breezes.
  - *30% Structural Game Elements*: Warm cedar bow & fletched arrows, cream washi-paper concentric target rings (`#FAF7F0`), and translucent low-occlusion HUD surfaces matching `--df-surface` and `--df-border`.
  - *10% Focal Accent & Telemetry*: Living emerald (`#10B981`) for aligned scapular symmetry & steady-hold lock, warm amber-gold (`#F59E0B`) for bullseyes, wind-bells, and streak multipliers, and calm vermilion target cores (`#DC2626`) for crisp visual sightlines.
- **Typography & HUD Discipline**:
  - Uses Physio Hack's established display/body typography with `tabular-nums` for score, timer, draw percentage, hold countdown, and shoulder symmetry percentage.
  - Compact top HUD bar + subtle bottom simulated-controls tray keeps 85%+ of the viewport completely clear for the archery field.
  - Every draw/hold/aim state pairs explicit text labels (`Open Chest to Draw`, `Hold Steady · 1.5s`, `Soft Release`) and iconography with visual arcs—strictly enforcing non-hue-only affordances.
- **Interactive Feedback & Motion**:
  - Real-time laminated bow limb flex, taut bowstring tension vibration on release, arrow trail ribbon, target ring chime ripples, drifting bamboo leaf bursts on bullseyes, and subtle live posture mirror indicator in the corner showing shoulder levelness & scapular openness without obstructing gameplay.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Upper-Body Pose Tracking via Existing MediaPipe `PoseLandmarker` (Not HandLandmarker)**
  - *Chosen Approach*: Drive bow draw, shoulder symmetry, aim glide, and shrug-drop directly from MediaPipe `PoseLandmarker` landmarks (shoulders `#11/#12`, elbows `#13/#14`, wrists `#15/#16`, and nose `#0`), reusing the existing calibrated pose extraction & One-Euro smoothing pipeline.
  - *Why*: `PoseLandmarker` already runs reliably in the browser for guided exercises and Posture Guardian, captures elbow spread (scapular W-retraction), shoulder height (shrug-drop), and left-right shoulder symmetry even when hands move slightly wider than the laptop frame, and requires zero additional ML model downloads.
  - *Alternatives Considered*: Using dual-hand `HandLandmarker` tracking; passed over because pulling elbows back during genuine scapular retraction frequently moves wrists near the edges of narrow laptop webcams, whereas shoulder + elbow pose landmarks remain robustly tracked.

- **Decision 2: Calm Precision Scoring Over Twitch Speed**
  - *Chosen Approach*: Base score and combo multipliers reward **controlled draw speed** (smooth 1.0–2.5s draw), **steady isometric hold** (1.5–2.2s), **balanced left-right shoulder symmetry**, and target ring accuracy (outer, inner, golden bullseye). Jerky rapid snaps soften arrow power and prompt a gentle pacing cue rather than rewarding spam.
  - *Why*: Aligns 100% with physiotherapy guardrails—slow, controlled neuromuscular recruitment releases upper-trapezius guarding and prevents neck strain.
  - *Alternatives Considered*: Fast rapid-fire target shooting; passed over because speed-chasing induces shoulder shrugging and neck tension, contradicting clinical goals.

- **Decision 3: Dedicated Procedural Web Audio Soundtrack ("Bamboo Grove Shakuhachi")**
  - *Chosen Approach*: Add a bespoke procedural Web Audio soundtrack in D Minor / Hirajoshi-inspired calm pentatonic intervals (airy bamboo flute overtone voice + warm wooden marimba/pad chords) plus in-key bow-creak tension swell, soft silk string release, and harmonic wind-bell target chimes.
  - *Why*: Zero external MP3 dependencies, instant zero-latency start, automatic integration with the global Audio Control Widget and mute/volume preferences, and cohesive sensory identity with the other 6 games.

- **Decision 4: Seamless Integration into Existing Progression & Clinical Evidence**
  - *Chosen Approach*: Plug directly into the Game Room registry, personal-best persistence, Hero HP live healing, XP/Sparks summary, session history (Firestore when signed in, local for guests), and the centralized Clinical Evidence registry (citing scapular stabilizer and workplace shoulder/neck physiotherapy studies already verified in the app).
  - *Why*: Zero new Firestore collections or rule changes required—maintains full security compliance while giving Zen Bamboo Archery first-class visibility across Home, Game Room, and Insights.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                     Game Room Lobby & Landing Showcase                   │
│   • Catalog Registry (+ "Shoulders" filter)   • Bespoke Archery Emblem   │
│   • Clinical Evidence Preview                 • Personal Bests & Streak  │
└────────────────────────────────────┬─────────────────────────────────────┘
                                     │ selectGame('zen-bamboo-archery')
                                     ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                     GameRoomStage (60fps Game Shell)                     │
│  ┌──────────────────────────────┐   ┌─────────────────────────────────┐  │
│  │ Input Layer (Zero-Per-Frame  │   │ Pure Archery Simulation Engine  │  │
│  │ Vue Reactivity)              │   │  • 3s Neutral Shoulder Baseline │  │
│  │ • MediaPipe PoseLandmarker   ├──►│  • Draw / Hold / Release FSM    │  │
│  │ • One-Euro Landmark Smoother │   │  • Anti-Jerk Velocity Guard     │  │
│  │ • Simulated Keyboard/Mouse   │   │  • Target Waves & Wind-Bells    │  │
│  └──────────────────────────────┘   │  • Arrow Arc Physics & Scoring  │  │
│                                     └────────────────┬────────────────┘  │
│  ┌───────────────────────────────────────────────────┴────────────────┐  │
│  │ 2D Sanctuary Canvas Renderer & Procedural Audio                    │  │
│  │ • Parallax Bamboo Grove (Light/Dark)  • Bow Flex & Aim Focus Ring  │  │
│  │ • Subtle Shoulder-Symmetry Guide      • Bamboo Flute & Chime SFX   │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────┬─────────────────────────────────────┘
                                     │ onSessionComplete (once per round)
                                     ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                   Shared Stores & Persistence Layer                      │
│  • gameRoomStore (HUD snapshot, personal bests, aggregate stats)         │
│  • userStore (Hero HP heal, XP, Sparks, Firestore/local session save)    │
│  • proWorkspaceStore (optional credit toward active 7-Day Recovery Track)│
└──────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State
- **Catalog Metadata**: Registered in the Game Room catalog with `id: 'zen-bamboo-archery'`, `category: 'shoulders'`, `durationSec: 90`, `metValue: 2.1`, `soundtrackId: 'bamboo-grove'`, `supportsMultiplayer: false`, and four clear gesture/key descriptors (Aim Left/Right, Chest-Open Draw, Steady Hold & Release, Shrug-Drop Breeze).
- **Pure Simulation State (Non-Reactive 60fps Object)**: Tracks round timer, 3-second shoulder calibration buffer, draw phase (`idle` → `drawing` → `holding` → `releasing` → `cooldown`), normalized draw tension (`0..1`), smooth aim coordinates, anti-jerk pace stability, active targets/wind-bells, in-flight arrows, hit particles, combo streak, bullseyes, steady-hold count, cumulative symmetry samples, and live Hero HP healed.
- **Session Summary & Personal Bests**: Uses existing Game Room run recording (`bestScore`, `bestCombo`, `targetsHit`, `bullseyes`, `steadyHolds`, `symmetryIndex`, `estimatedCalories`, `xpEarned`, `coinsEarned`) persisted once on completion to local storage (and Firestore `users/{uid}/sessions/{sessionId}` when signed in).

### Interactive Component & State Mapping
- **Ready Screen & Calibration**: Selecting **Webcam** activates `PoseLandmarker` and previews shoulder alignment; clicking **Start** runs a smooth 3-second neutral shoulder capture (with an instant **Switch to Keyboard/Mouse** option). Selecting **Simulated** enables keyboard (`A/D` or `←/→` aim, hold `W`/`Space` to draw & release to loose, `S` shrug-drop breeze) and on-screen press-and-hold/mouse controls.
- **Active Gameplay Loop**: Each animation frame reads smoothed upper-body pose metrics (or simulated controls), steps the pure archery engine, triggers procedural Web Audio bow-draw/release/chime cues on discrete state transitions, renders the 2D bamboo sanctuary canvas, and throttles HUD store syncs (~10Hz) for smooth 60fps performance.
- **Pause, Restart & Clinical Info**: Pause halts the simulation clock and softens audio without losing calibration; **Play Again** resets engine state cleanly with zero orphaned timers; clicking **Benefits & Sources** pauses safely and opens the verified clinical citation modal.
- **Bilingual Support & Automated Testing**: Full 1:1 English and Burmese (`en`/`my`) translations verified by the i18n parity test suite, plus dedicated unit tests validating calibration baseline math, draw/hold/release state transitions, anti-jerk guarding, target scoring, symmetry aggregation, and personal-best recording.
