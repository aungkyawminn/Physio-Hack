# Physio Hack — Product, Business Logic & Technical Documentation

> **Physio Hack** is a calm, clinical-grade webcam micro-break, eye-care, and desk-ergonomics web app that guides solo desk workers through 2-to-5-minute tension-release routines for the neck, shoulders, thoracic spine, breath, hands/fingers, and eyes—paired with an interactive 7-game wellness Game Room and Pro posture co-pilot tools. All computer vision and procedural audio run **100% client-side in the browser** with zero video uploads and zero AI/LLM API costs.

---

## Table of Contents

1. [Product Philosophy & Clinical Guardrails](#1-product-philosophy--clinical-guardrails)
2. [Tech Stack & Module Architecture](#2-tech-stack--module-architecture)
3. [Business Logic & Progression Economy](#3-business-logic--progression-economy)
   - [Hero HP System (Daily Readiness Bar)](#31-hero-hp-system-daily-readiness-bar)
   - [Daily Goal, Streaks & Weekly Recovery Ratio](#32-daily-goal-streaks--weekly-recovery-ratio)
   - [XP, Leveling Curve & Sparks](#33-xp-leveling-curve--sparks)
   - [Transparent Estimated Movement Burn (MET Formula)](#34-transparent-estimated-movement-burn-met-formula)
   - [Solo Monetization: Free Core, 30-Day Pro Trial & Paid-Billing Waitlist](#35-solo-monetization-free-core-30-day-pro-trial--paid-billing-waitlist)
4. [Clinical Physiotherapy, Eye Care & Game Room](#4-clinical-physiotherapy-eye-care--game-room)
   - [3-Second Neutral Posture Calibration](#41-3-second-neutral-posture-calibration)
   - [Velocity, Smoothness Control & Combo Multipliers](#42-velocity-smoothness-control--combo-multipliers)
   - [Clinical Exercise Stages & Digital Eye Reset](#43-clinical-exercise-stages--digital-eye-reset)
   - [Guided Protocols](#44-guided-protocols)
   - [Interactive 7-Game Wellness Game Room](#45-interactive-7-game-wellness-game-room)
   - [Standing Glute & Hip Reset Bonus](#46-standing-glute--hip-reset-bonus)
   - [Simulated Keyboard & Mouse Fallback Mode](#47-simulated-keyboard--mouse-fallback-mode)
5. [Pro Desk Co-Pilot Suite](#5-pro-desk-co-pilot-suite)
   - [60-Second Webcam Workstation Audit & Multi-Desk Profiles](#51-60-second-webcam-workstation-audit--multi-desk-profiles)
   - [Live Posture & Eye Guardian + Layered Floating PiP](#52-live-posture--eye-guardian--layered-floating-pip)
   - [Personal Strain Heatmap, Stiffness Correlation & 7-Day Recovery Tracks](#53-personal-strain-heatmap-stiffness-correlation--7-day-recovery-tracks)
   - [Clinical Evidence Library, Printable Report & CSV Export](#54-clinical-evidence-library-printable-report--csv-export)
6. [Computer Vision & Procedural Audio Architecture](#6-computer-vision--procedural-audio-architecture)
7. [Landing Experience, 30s Explainer, Bilingual UX & Theming](#7-landing-experience-30s-explainer-bilingual-ux--theming)
8. [Firebase Architecture, Firestore Schema, Admin Console & Security](#8-firebase-architecture-firestore-schema-admin-console--security)
9. [Testing, URL Shortcuts & Local Development](#9-testing-url-shortcuts--local-development)

---

## 1. Product Philosophy & Clinical Guardrails

Physio Hack replaces frantic arcade reflexes with **slow, controlled neuromuscular release**:

- **Slowness Is Rewarded; Jerky Motion Is Penalized:** Every clinical stage tracks movement velocity and smoothness. Rushed or snapping reps trigger a gentle wooden knock (`soundEngine.playJerkyTap()`), reset the combo multiplier to `1.0×`, and reduce Form Accuracy.
- **Evidence-Grounded Desk Relief:** Incorporates autogenic inhibition shrug-drops, scapular W-retractions, cervical chin tucks, thoracic spine mobility rotations, 4s-inhale / 6s-exhale parasympathetic vagal pacing, radial-ulnar wrist/finger tendon glides, and 20-20-20 ocular rest & deliberate blinking—backed by an interactive Clinical Evidence modal (`PubMed`, `NHS`, `APTA`, `AAO`).
- **100% Private Local Vision:** Webcam frames are analyzed strictly in-browser memory via Google MediaPipe WebAssembly (`@mediapipe/tasks-vision`). Zero video or photos are ever recorded, stored, or uploaded.
- **No-Webcam Accessibility:** Every upper-body, hand/finger, eye-care, Game Room, and Workstation Audit flow works seamlessly in **Simulated Keyboard/Mouse Mode** using damped kinematic skeletons and deterministic desk presets.
- **Ethical Solo Monetization:** Core daily desk relief (Upper-Body Relief, Hands & Fingers Relief, Digital Eye Reset, 20-20-20 Eye Guard), all 7 Game Room games, Hero HP, streaks, and basic recovery summaries remain **100% free**. Deep continuous tools (Live Posture & Eye Guardian, Floating PiP, 60s Workstation Audit & Multi-Desk Profiles, Personal Strain Heatmap, 7-Day Targeted Clinical Recovery Tracks, Clinical Print/CSV Reports, and Pro audio/protocols) are unlocked via a **30-day Pro Free Trial** (auto-initialized on first sign-in or via one-click activation) and backed by a **Paid-Billing Waitlist** while checkout is being prepared.

---

## 2. Tech Stack & Module Architecture

- **Framework:** Vue 3 (`^3.5.46`, `<script setup>`, Composition API) in **pure JavaScript ES Modules** (`.js` & `.vue` only; zero TypeScript).
- **Build & Dev Server:** Vite (`^8.3.0`) on port `3000`.
- **State Management:** Pinia (`^4.1.0`).
- **Styling & Primitives:** Tailwind CSS v4 (`^4.3.3`) with `@custom-variant dark (&:where(.dark, .dark *));`, shadcn-vue accessible component primitives, and `lucide-vue-next` (`^1.0.0`) icons.
- **3D & Computer Vision:** `three` (`^0.187.0` for Sunset Coast 3D Cruise) and `@mediapipe/tasks-vision` (`^1.2.3`: `PoseLandmarker` 33-point upper body, lazy `HandLandmarker` dual 21-point hands, and lazy `FaceLandmarker` for live blink & eye-gaze tracking).
- **Audio:** Native **Web Audio API** (zero MP3 assets, zero external voice/TTS APIs; optional browser Web Speech narration on the 30s Explainer).
- **Backend, Signaling & Auth:** Modular Firebase Web SDK v13 (`^13.4.0`: `firebase/app`, `firebase/auth`, `firebase/firestore`, `firebase/app-check`) + WebRTC peer-to-peer data channel with Firestore room-code signaling for 2-player online Zen Paddle Rally.

### Directory Layout

```text
├── firebase-blueprint.json              # Authoritative Firestore schema & entity definitions
├── firestore.rules                      # Hardened Firestore RBAC, bounds & Eight-Pillars rules
├── security_spec.md                     # Security invariants & adversarial denial matrix
├── PHYSIO_HACK.md                       # Product, clinical, business & technical documentation
├── index.html                           # App entry HTML & DM Sans / Plus Jakarta / Noto Sans Myanmar fonts
├── src/
│   ├── main.js                          # Vue + Pinia bootstrap
│   ├── App.vue                          # Root state orchestration, URL shortcuts, modal routing, PiP dock
│   ├── index.css                        # Tailwind v4 + Light/Dark CSS custom properties + print styles
│   ├── services/
│   │   ├── physioEngine.js              # Clinical stages, protocols, HP/XP/MET math, upper/hand biomechanics
│   │   ├── eyeTherapyEngine.js          # Digital Eye Reset stages, 20-20-20 wall-clock timer, blink detector
│   │   ├── postureGuardian.js           # Low-CPU posture drift detector, framing, calibration & CSV builder
│   │   ├── proWorkspace.js              # 60s Workstation Audit, Multi-Desk Profiles, Distance Creep, Heatmap, 7-Day Tracks
│   │   ├── pipWidget.js                 # 3-tier Floating PiP controller (Document PiP -> Video PiP -> In-App Dock)
│   │   ├── clinicalEvidence.js          # Curated clinical citations (PubMed, NHS, APTA, AAO) per stage/protocol
│   │   ├── waitlist.js                  # Pro Pass waitlist validation, KPI rollups & RFC-4180 CSV export
│   │   ├── feedback.js                  # User reviews & feedback validation, local drafts, KPI rollups & CSV export
│   │   ├── entitlements.js              # Pro access evaluator & 30-day one-time trial lifecycle helpers
│   │   ├── gameConfig.js                # Remotely tunable clinical & economy mechanics with safe bounds
│   │   ├── poseTracker.js               # MediaPipe Pose/Hand/FaceLandmarker + simulated kinematics
│   │   ├── motionFilter.js              # One-Euro / damped smoothing filters for webcam landmarks
│   │   ├── soundEngine.js               # Procedural pentatonic chimes & harmonic ambient pads
│   │   ├── pianoEngine.js               # Procedural felt-piano synthesizer (30s film, Guardian whisper, 10s reset)
│   │   ├── audioPreferences.js          # Master/Music/SFX audio mix persistence
│   │   ├── explainerTimeline.js         # 30s 6-chapter storyboard, 6-zone check-in, 10s quick reset, 7-move deck
│   │   ├── explainerRenderer.js         # HTML5 Canvas renderer for the 30s explainer film
│   │   ├── gameRoomRegistry.js          # 7-game catalog, filters, metadata & personal-best storage
│   │   ├── gameRoomAudio.js             # Dedicated procedural soundtracks & SFX for all 7 Game Room games
│   │   ├── onlineRoomService.js         # 4-char Firestore room-code matchmaking & WebRTC P2P signaling
│   │   ├── bambooArcheryEngine.js / bambooArcheryRenderer.js
│   │   ├── fireflyGameEngine.js / fireflyRenderer.js
│   │   ├── pianoRippleEngine.js / pianoRippleRenderer.js
│   │   ├── koiGlideEngine.js / koiGlideRenderer.js
│   │   ├── pingPongEngine.js / pingPongRenderer.js
│   │   ├── coastalDriveEngine.js / coastalDriveScene3D.js / coastalSkySystem.js / coastalSteeringHud.js / coastalHandMirrorRenderer.js / coastalLeaderboard.js / postDriveRoutine.js
│   │   ├── horizonGazeEngine.js / horizonGazeRenderer.js / eyeCameraPipRenderer.js
│   │   ├── tourSteps.js                 # 9-step interactive guided tour definitions
│   │   ├── i18n.js                      # Complete English (en) & Burmese (my) dictionary (100% key parity)
│   │   ├── firebase.js                  # Firebase init, Google Auth, App Check, atomic batches, Waitlist & ProWorkspace sync
│   │   └── *.test.js                    # Node built-in unit test suite (121 tests)
│   ├── stores/
│   │   ├── userStore.js                 # Auth, Guest mode, Hero HP, XP, Sparks, 30d Trial, sessions, cloud sync
│   │   ├── gameStore.js                 # Active clinical session FSM, calibration, live HP healing
│   │   ├── guardianStore.js             # Live Posture & Eye Guardian, Distance Creep, Blink cadence, PiP & 20-20-20
│   │   ├── proWorkspaceStore.js         # Hybrid Firestore/localStorage store for Desk Profiles, Audit & 7-Day Tracks
│   │   ├── gameRoomStore.js             # 7-game Game Room shell, personal bests, multiplayer room state
│   │   ├── shopStore.js                 # Catalog, Sparks redemptions, Plans, Pro Waitlist state
│   │   ├── adminStore.js                # Verified Admin Console state (users, mechanics, catalog, waitlist, feedback, audit logs)
│   │   ├── configStore.js               # Live remote /appConfig/gameMechanics loader
│   │   ├── audioStore.js                # Global mute, music/SFX volume state
│   │   ├── themeStore.js                # Light/Dark color mode (defaults to Light)
│   │   └── localeStore.js               # Bilingual EN/MY locale state & persistence
│   └── components/
│       ├── ui/                          # Button, Card, Badge, Dialog, Progress, Switch, Tabs, AudioControlWidget, WorkspaceTopBar
│       ├── admin/                       # AdminConsole.vue (Overview, Mechanics, Users, Catalog, Waitlist, Feedback, Audit)
│       ├── gameroom/                    # GameRoomShell, GameRoomLobby, GameRoomStage, GameDetailsModal, CoastalCockpitHud, PostDriveMobilityCard, GameEmblemSvg
│       └── game/                        # TitleScreen, ExplainerTheater, GameCanvas, GameHud, CalibrationOverlay, PauseModal, SessionSummaryModal, ShopModal, ProWaitlistCard, FeedbackModal, InsightsPage, PostureGuardianPage, WorkstationAuditPanel, FloatingPipDock, GuardianCameraOverlay, GuardianCalibrationOverlay, HorizonRestOverlay, EyeMonitorOverlay, ClinicalEvidenceModal, SettingsModal, GuidedTourOverlay, TourVisualStage, PrivacyInfoModal, MechanicsGuideModal
```

---

## 3. Business Logic & Progression Economy

All core economy math lives as pure, unit-tested functions in `src/services/physioEngine.js` (with live admin-tunable overrides from `/appConfig/gameMechanics` via `src/services/gameConfig.js`) and is hydrated by `src/stores/userStore.js`.

### 3.1 Hero HP System (Daily Readiness Bar)

Inspired by RPG health bars, **Hero HP** (`0–100`, persisted in Firestore as `deskReadinessScore`) models how desk sitting gradually drains posture energy and how completed micro-breaks actively heal it back up.

#### Passive Desk-Sitting Drain (`calculateCurrentHeroHp`)
When the user returns after time away since their last break:

| Parameter | Default | Tunable Bounds | Behavior |
| :--- | :---: | :---: | :--- |
| Grace Window (`hpGraceHours`) | `1 hr` | `0–4 hr` | `0 HP` drain within the first hour after a break |
| Workday Drain (`hpDrainPerHour`) | `3 HP / hr` | `0–15 HP / hr` | Applies for up to `8` workday hours |
| Overnight Drain (`hpOvernightDrainPerHour`) | `0.5 HP / hr` | `0–5 HP / hr` | Gentle decay beyond the 8-hour workday |
| Recovery Floor (`hpFloor`) | `35 HP` | `10–60 HP` | Hero HP never drops below floor (avoids discouraging zero-states) |

#### Readiness Tiers (`getReadinessStatus`)
- **`75 – 100`:** Balanced / Ready (Emerald)
- **`45 – 74`:** Recovering (Amber)
- **`0 – 44`:** Stressed / Tense (Rose)

#### Live In-Session Healing & Anti-Farm Rules
- Completed rep: `+6 HP` (`1–20` tunable), Stage completion bonus: `+4 HP`, Standing Glute & Hip Reset bonus: `+8 HP` (clamped `0–100`).
- **Anti-Farm Guard (`buildSessionSummary`):** Full quality gain requires `exercisesCompleted >= 2 || elapsedSec >= 45 || standingResetCompleted`; brief effort (`>= 1` rep or `>= 15s`) grants at least `+4 HP`; immediate exits (`< 15s` and `0` reps) grant `0 HP`.

---

### 3.2 Daily Goal, Streaks & Weekly Recovery Ratio

- **Daily Micro-Break Goal:** Default `2` completed sessions per local calendar day (`YYYY-MM-DD`, tunable `1–6`).
- **Streak Logic:** Same-day sessions preserve the streak without double-counting; consecutive calendar days increment `streak += 1`; gaps of `2+` days reset to `1`.
- **Weekly Recovery Ratio (Deep Biomechanics):** Sessions completed over the last 7 days divided by a weekly target of `10` sessions, capped at `100%`.

---

### 3.3 XP, Leveling Curve & Sparks

- **XP Earned per Session:** Scaled by session score, exercises completed, optional standing reset, and live `xpMultiplier` (`0.5–3.0`).
- **Progressive Level Curve (`calculateLevelFromXp`):** Level `1 → 2` requires `200 XP`; each subsequent level `L` requires `200 + (L - 1) × 75 XP` (capped at level `999`).
- **Sparks (`coinBalance` in Firestore):** Closed-loop, non-cash in-app wellness rewards earned strictly through completed breaks—never sold for money, never transferable, never redeemable for cash. Redeeming Sparks in the Sanctuary Shop unlocks studio themes, ambient soundscapes, and select specialized protocols without deducting Hero HP.

---

### 3.4 Transparent Estimated Movement Burn (MET Formula)

All calorie displays are transparently labeled as **Estimated Movement Burn** (`calculateEstimatedCalories`):

$$\text{kcal} = \text{round}_{1\text{dp}}\!\left(\text{MET} \times \text{weightKg} \times \frac{\text{durationSec}}{3600}\right)$$

- `weightKg` defaults to `70 kg`, user-configurable in Settings (`30–250 kg`).
- Seated clinical routines use `MET 2.05` (`2.25` with Standing Glute & Hip Reset); Game Room games declare individual MET values (`1.2 – 1.9`).

---

### 3.5 Solo Monetization: Free Core, 30-Day Pro Trial & Paid-Billing Waitlist

Physio Hack currently focuses exclusively on **solo users** (B2B Teams UI is intentionally hidden until solo Pro billing launches). Because payment checkout is not yet integrated, Pro access runs on a **30-day Free Trial + Paid-Billing Early Access Waitlist** model:

| Capability | Free Core (`$0 forever`) | Pro Pass *(Expected `$4.99/mo` or `$39/yr` · 30d Free Trial)* |
| :--- | :--- | :--- |
| Daily Desk Relief, Hands & Fingers, Digital Eye Reset + Eye Monitor | Included | Included |
| All 7 Game Room Games (`Zen Bamboo Archery`, `Sunset Coast 3D`, `Zen Paddle Rally` 1P/2P/Online, `Lantern Gaze`, etc.) | Included | Included |
| 20-20-20 Eye Guard, 10s Quick Reset, Clinical Evidence Library, Hero HP & Sparks | Included | Included |
| Live Posture & Eye Guardian (Slouch, Screen-Distance Creep, Blink Cadence & Floating PiP) | — | Included |
| 60-Second Webcam Workstation Audit (0–100 Score) & Multi-Desk Profiles (up to 5) | — | Included |
| Personal Hour-of-Day Strain Heatmap, Deep Symmetry Trends & Print/CSV Clinical Reports | Core Summary only | Full Heatmap + Print/CSV |
| 7-Day Targeted Clinical Recovery Tracks (`Tech-Neck`, `Coder Wrist`, `Eye Strain`) | — | Included |
| Pro Protocols (`Evening Vagal Downshift`, `Screen Eye & Neck`) & `Deep Fjord Drone` Audio | — | Included |

- **One-Time 30-Day Pro Trial:** Eligible signed-in accounts receive a server-timestamped 30-day Pro trial (`entitlements.proTrialStartedAt` / `proTrialExpiresAt`) verified by Firestore rules (`29–31` day window, immutable once set; users can never self-grant permanent `isPro`). Guests can also preview the 30-day trial locally.
- **Paid-Billing Waitlist (`ProWaitlistCard.vue`, `waitlist.js`, `/waitlistLeads/{uid}`):** Users can save their billing preference (`annual`, `monthly`, `undecided`), up to 6 desired Pro features (`posture_guardian`, `workstation_audit`, `recovery_tracks`, `clinical_reports`, `pro_protocols`, `studio_audio`), and an optional note. Leads sync to Firestore and are managed with KPI filters and RFC-4180 CSV export inside the Admin Console.

---

## 4. Clinical Physiotherapy, Eye Care & Game Room

### 4.1 3-Second Neutral Posture Calibration
Before clinical gameplay begins (`CalibrationOverlay.vue`), `buildNeutralBaseline()` captures a 3.0-second neutral anchor (shoulder midpoint, width, head offsets, ear width, eye line, camera pitch proxy, and elbow spread). Can be skipped immediately (**Start Now**) or switched to **Simulated Mode** at any time.

### 4.2 Velocity, Smoothness Control & Combo Multipliers
- Upper-body and hand velocity derivatives flag rushed motion (`isJerky = true`), play a soft wooden knock, reset combo to `1.0×`, and increment `jerkyEvents`.
- Smooth reps increment combo by `+0.25×` up to `4.0×` max.

### 4.3 Clinical Exercise Stages & Digital Eye Reset
- **5 Upper-Body Stages (`physioEngine.js`):** `shrug-drop` (Autogenic Shrug & Drop), `scapular-w` (Scapular W-Retraction), `cervical-tuck` (Cervical Chin Tuck), `thoracic-rotation` (Thoracic Mobility Gates), `vagal-breath` (4-6 Parasympathetic Pacing).
- **2 Hand & Finger Stages (`physioEngine.js`):** `finger-bloom` (Soft Fist & Finger Bloom), `wrist-tendon-glide` (Wrist Wave & Tendon Glide).
- **3 Digital Eye Reset Stages (`eyeTherapyEngine.js`):** `eye-slow-blink` (Deliberate Tear-Film Blink), `eye-horizon-gaze` (20-20-20 Distant Accommodation), `eye-palming-rest` (Warm Palming & Optic Downshift)—paired with an opt-in low-glare **Eye Monitor Overlay** (`EyeMonitorOverlay.vue`) and **20-20-20 Horizon Rest Overlay** (`HorizonRestOverlay.vue`).

### 4.4 Guided Protocols
1. `daily-desk-relief` (**Free**) — 5-stage full upper-body desk relief
2. `hand-finger-relief` (**Free**) — 3-stage wrist, finger & breath relief
3. `digital-eye-reset` (**Free**) — 3-stage eye blink, accommodation & palming reset
4. `tech-neck-reset` (`150 Sparks`) — Cervical & scapular focus
5. `gamer-wrist-recovery` (`140 Sparks`) — Finger bloom, tendon glide & shoulder melt
6. `lower-back-reset` (`180 Sparks`) — Thoracic rotation, scapular opening & vagal exhale
7. `vagal-downshift` (**Pro**) — Breath-focused parasympathetic wind-down
8. `eye-neck-reset` (**Pro**) — Combined cervical chin tuck, trapezius melt & chest opening

### 4.5 Interactive 7-Game Wellness Game Room
All 7 games in `src/services/gameRoomRegistry.js` are **100% free**, feature dedicated Web Audio soundtracks (`gameRoomAudio.js`), per-game personal bests, and support both webcam tracking and keyboard fallback:
1. **Zen Bamboo Archery** (`zen-bamboo-archery`, Shoulders, upper back & chest opening — scapular W-retraction bow draw, 1.8s isometric steady hold, smooth release & autogenic trapezius shrug-drop Wind-Bell)
2. **Firefly Catch & Bloom** (`firefly-catch-bloom`, Hand circulation & pinch)
3. **Finger Piano Ripple** (`finger-piano-ripple`, Individual finger agility taps)
4. **Koi Pond Glide** (`koi-pond-glide`, Radial-ulnar wrist tendon glide)
5. **Zen Paddle Rally** (`zen-paddle-rally`, Solo AI, Local 2P, and **Online 2P** via 4-character Firestore room codes & WebRTC P2P signaling)
6. **Sunset Coast Cruise 3D** (`sunset-coast-cruise`, Three.js 3D steering & posture flow with cockpit HUD, leaderboard & 30-second Post-Drive Mobility Cooldown)
7. **Horizon Lantern Gaze** (`horizon-lantern-gaze`, Eye-gaze tracking & deliberate slow-blink focus)

### 4.6 Standing Glute & Hip Reset Bonus
Offered at `82%` of session duration (`gameStore.js`) for a 15-second standing posture break awarding `+8 HP`, `+180` score, `+45 XP`, `+20 Sparks`, and `MET 2.25`.

### 4.7 Simulated Keyboard & Mouse Fallback Mode
`poseTracker.js` synthesizes smooth spring-damped upper-body, dual-hand, and eye landmarks so every routine, audit, Guardian demo, and Game Room title is playable without a camera (`W/S`, `E`, `C`, `A/D`, `F/G`, `1–4`, `Space`).

---

## 5. Pro Desk Co-Pilot Suite

### 5.1 60-Second Webcam Workstation Audit & Multi-Desk Profiles
Implemented in `src/services/proWorkspace.js`, `src/stores/proWorkspaceStore.js`, and `src/components/game/WorkstationAuditPanel.vue`:
- **4-Axis Deterministic Ergonomic Score (`0–100`, 25 pts each):**
  1. *Eye-Line & Monitor Height* (camera pitch degrees & vertical eye band)
  2. *Viewing Distance* (arm's-length shoulder-width ratio)
  3. *Monitor Centering* (horizontal torso alignment)
  4. *Shoulder & Head Stack Balance* (tilt angle & lateral head offset)
- **Actionable Recommendations:** Deterministic ergonomic cues (`raise_screen`, `lower_screen`, `move_back`, `move_closer`, `center_monitor`, `level_armrests`, `optimal_setup`).
- **Zero-Webcam Guided Preview:** Supports deterministic simulated desk presets (`cam-low`, `tilted`, `too-close`, `optimal`).
- **Multi-Desk Calibration Profiles (up to 5):** Save named desk baselines (`monitor`, `laptop`, `standing`, `custom`) with latest audit scores and switch in 1 click inside Posture Guardian without recalibrating. Active desk profiles sync reactively into `guardianStore` on startup and after cloud login.

### 5.2 Live Posture & Eye Guardian + Layered Floating PiP
Implemented in `src/services/postureGuardian.js`, `src/services/pipWidget.js`, `src/stores/guardianStore.js`, `PostureGuardianPage.vue`, and `FloatingPipDock.vue`:
- **Low-CPU Watch (`~1.5 FPS` background / `~5.5 FPS` preview):** Monitors **Shoulder Creep**, **Forward-Head Drift**, **Asymmetric Lean**, and **Pro Screen-Distance Creep** (`evaluateScreenDistanceCreep`), plus burst **Live Blink Cadence** via `FaceLandmarker` when Eye Guard is active.
- **Layered 3-Tier Floating Picture-in-Picture (PiP):**
  1. *Tier 1 — Document Picture-in-Picture API* (interactive native always-on-top mini-window with live alignment %, desk name, eye timer, blink rate, and 1-click **10s Reset**, updated strictly via `.textContent`).
  2. *Tier 2 — Canvas-Stream Video PiP* (`2 FPS` floating HUD for browsers without Document PiP).
  3. *Tier 3 — In-App `FloatingPipDock`* (anchored cleanly below the top-right header when native PiP is blocked in iframes/restricted browsers—zero dead clicks).

### 5.3 Personal Strain Heatmap, Stiffness Correlation & 7-Day Recovery Tracks
Implemented in `src/services/proWorkspace.js`, `src/stores/proWorkspaceStore.js`, and `src/components/game/InsightsPage.vue`:
- **Personal Hour-of-Day Strain Heatmap (`8a–8p`):** Buckets up to 80 persisted local Guardian episodes across workday hours with zone filters (`all`, `shoulders`, `neck`, `lean`, `distance`), identifies the **Peak Slump Window**, and launches a 1-click targeted reset.
- **Stiffness-to-Break Correlation:** Compares self-reported stiffness relief (`1–5` local logs) on days with `>= 2` micro-breaks vs. `0–1` breaks.
- **7-Day Targeted Clinical Recovery Tracks:**
  - `tech-neck-7d` (*7-Day Tech-Neck Relief*)
  - `coder-wrist-7d` (*7-Day Coder Wrist & Hand Recovery*)
  - `eye-screen-7d` (*7-Day Screen Eye Reset*)
  - Tracks Day `1–7` progress, auto-advances when completing a matching session (deduplicated per local calendar day), records baseline vs. latest stiffness delta (`1–5`), and celebrates graduation.

### 5.4 Clinical Evidence Library, Printable Report & CSV Export
- **Clinical Evidence Modal (`ClinicalEvidenceModal.vue`):** Context-aware peer-reviewed citations (`PubMed`, `NHS`, `APTA`, `AAO`) accessible from Check-In, Shop protocols, Session Summary, and active Exercise HUD (auto-pausing safely during play).
- **Printable Clinical Report & RFC-4180 CSV (`InsightsPage.vue`, `buildClinicalCsv`):** Exports longitudinal symmetry %, hold stability variance, average Tension Drop %, Guardian strain breakdown, **Latest Workstation Audit Score**, **Active 7-Day Recovery Track**, and recent sessions with spreadsheet formula-injection neutralization.

---

## 6. Computer Vision & Procedural Audio Architecture

- **MediaPipe Local Vision (`src/services/poseTracker.js`):**
  - `PoseLandmarker` (`pose_landmarker_lite`, GPU delegate with CPU fallback) for 33-point upper body.
  - Lazy `HandLandmarker` (`numHands: 2`) loaded only on hand stages and hand Game Room games.
  - Lazy `FaceLandmarker` loaded only on Digital Eye Reset, Horizon Lantern Gaze, or active Eye Guard blink cadence bursts.
  - One-Euro / adaptive smoothing (`src/services/motionFilter.js`) prevents landmark jitter.
- **Procedural Web Audio (`soundEngine.js`, `pianoEngine.js`, `gameRoomAudio.js`, `audioStore.js`):**
  - 100% browser-native synthesis with unified Master / Music / SFX controls via persistent `AudioControlWidget.vue`.
  - Felt-piano engine powers the 30-second Explainer soundtrack, 10-second Quick Reset chords, and soft Posture Guardian whisper cues.

---

## 7. Landing Experience, 30s Explainer, Bilingual UX & Theming

- **Split-View Sanctuary Home (`TitleScreen.vue` + `ExplainerTheater.vue`):**
  - **6-Zone Stiffness Check-In:** `Tight Shoulders`, `Stiff Neck`, `Stiff Mid-Back`, `Stressed / Tense`, `Hands & Fingers`, and `Tired / Strained Eyes`.
  - **30-Second Interactive Explainer Film (`explainerTimeline.js` + `explainerRenderer.js`):** Six contiguous `5s` chapters (*1. Desk Toll*, *2. Physio*, *3. 4 Zones*, *4. Games*, *5. Private*, *6. Relief*) with scrubber, chapter pills, Full-View Cinema modal, felt-piano music slider, and optional browser Web Speech narration.
  - **Quick Sanctuary Tabs:** Instant switch between the 30s Explainer / 10s Quick Reset / 7-Stretch Deck and the 7-Game Room preview.
  - **Home Pro Co-Pilot Strip:** Compact single-elevation bottom bar displaying active Desk Profile & Audit Score, 7-Day Track status (or Track explorer), and direct shortcuts to Guardian + PiP, Strain Heatmap, and Pro Trial.
- **Full Bilingual Parity (English `en` & Burmese `my`):** Verified by `src/services/i18n.test.js` with `Noto Sans Myanmar` typography and tuned Burmese line-height.
- **Dual Color Mode + Studio Themes (`themeStore.js`):** Defaults to sunlit **Light Mode**, with instant Light/Dark toggle synced across CSS custom properties, Canvas renderers, and studio themes (`nordic-cedar`, `kyoto-moss`, `twilight-fjord`).

---

## 8. Firebase Architecture, Firestore Schema, Admin Console & Security

### Authentication & Hybrid Guest/Cloud Sync
- **Guest Mode:** Works immediately without login using `localStorage` (`physio_hack_guest_v1`, `physio_hack_pro_workspace_v1`, `physio_hack_guardian_v1`).
- **Google Sign-In:** Uses `GoogleAuthProvider` (`signInWithPopup`). Local guest stats and Pro Workspace (Desk Profiles, Workstation Audit, 7-Day Track) merge seamlessly to Firestore on first sign-in.
- **Zero Per-Frame Writes:** Firestore is **never** called inside `requestAnimationFrame` or Guardian polling loops. Writes occur strictly on explicit session completion, settings/shop actions, Pro Workspace mutations, waitlist updates, or admin actions.

### Firestore Collections (`firebase-blueprint.json`)

```text
users/{uid}
  ├── uid, displayName, email, photoURL, xp, level, streak, lastSessionDate
  ├── deskReadinessScore, totalEstimatedCalories, totalSessions, coinBalance
  ├── weightKg, sessionDurationMin, createdAt, updatedAt
  ├── entitlements: {
  │     isPro, unlockedInsights, ownedItemIds[],
  │     equippedThemeId, equippedAudioId, equippedProtocolId,
  │     proTrialStartedAt?, proTrialExpiresAt?
  │   }
  ├── sessions/{sessionId}        # Immutable completed micro-break summaries
  └── proWorkspace/studio         # Single user-owned Pro studio doc (max 5 deskProfiles, latestAudit, activeTrack, completedTrackIds)

shopItems/{itemId}                # Active catalog readable by clients; admin-managed
appConfig/gameMechanics           # Public single-doc live clinical/economy config; admin-writable with bounds
admins/{userId}                   # Split-collection admin role grants (owner-admin managed)
adminAuditLogs/{logId}            # Immutable append-only admin operational audit trail
gameRooms/{roomCode}              # Ephemeral 2P online Zen Paddle Rally rooms (direct code get only; no list)
waitlistLeads/{uid}               # Pro Pass paid-billing waitlist leads (owner prefs + admin outreach/status)
userFeedback/{feedbackId}         # User ratings, reviews, ideas & bug reports (owner read/create + admin triage/reply/delete)
```

### Verified Admin Console (`src/components/admin/AdminConsole.vue`)
Restricted to verified owner admin (`aungkyawminn.aya@gmail.com`) and split-collection `/admins/{uid}` grantees:
- Live **Game Mechanics** tuning (bounded clinical/economy parameters + Reset to Defaults)
- **User Directory & Support Grants** (Pro Pass, Deep Insights, Sparks, Hero HP)
- **Catalog Manager** (`/shopItems`)
- **Pro Waitlist Lead Manager** (KPI rollups, status filters, internal admin notes, RFC-4180 CSV export)
- **User Reviews & Feedback Triage** (average rating, 5★–1★ distribution, status workflow, visible Team Replies, spam cleanup, RFC-4180 CSV export)
- **Admin Role Delegation** (owner-only) & **Immutable Audit Log Viewer**

*(See `security_spec.md` and `firestore.rules` for the complete security invariants and adversarial denial rules.)*

---

## 9. Testing, URL Shortcuts & Local Development

### Scripts & Verification (`package.json`)

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts Vite development server on port `3000` |
| `npm run build` | Builds production bundle into `dist/` |
| `npm run lint` | Runs ESLint across `.js`, `.vue`, and `firestore.rules` (`@firebase/eslint-plugin-security-rules`) |
| `node --test src/services/*.test.js` | Runs the complete pure-logic unit test suite (**121 tests**) |

### Unit Test Suite (`121/121` Passing)
- `physioEngine.test.js` — Hero HP drain/floor/healing/anti-farm, streaks, XP curve, MET calories, upper-body & hand state machines, mirrored mapping
- `proWorkspace.test.js` — 4-axis Workstation Audit scorer, 5-profile cap & sanitization, Screen-Distance Creep, Hour-of-Day Strain Heatmap, Stiffness-Break Correlation, 7-Day Recovery Tracks, Firestore sanitization & CSV audit/track export
- `postureGuardian.test.js` — Drift detectors, alert sensitivity, camera framing, calibration readiness gate, overlay geometry, tension-drop index, CSV formula-injection neutralization
- `eyeTherapyEngine.test.js` — 20-20-20 wall-clock timer, blink detector, Digital Eye Reset stages
- `waitlist.test.js` — Email/feature/preference sanitization, account tier derivation, KPI rollups, CSV export
- `feedback.test.js` — Rating/category/area/message sanitization, KPI & star distribution rollups, RFC-4180 CSV formula-injection neutralization, account tier derivation
- `entitlements.test.js` — 30-day one-time Pro trial lifecycle & Pro access evaluation
- `explainerTimeline.test.js` — 30s 6-chapter contiguity, 6-zone check-in, 10s quick reset, 7-stretch deck
- `bambooArcheryEngine.test.js`, `gameRoom.test.js`, `horizonGazeEngine.test.js`, `coastalSkySystem.test.js`, `coastalSteeringHud.test.js`, `coastalLeaderboard.test.js`, `postDriveRoutine.test.js` — Game Room engines, filters, leaderboards & cooldowns
- `clinicalEvidence.test.js`, `gameConfig.test.js`, `audioPreferences.test.js`, `motionFilter.test.js`, `tourSteps.test.js`, `i18n.test.js` — Citations, bounded config, audio prefs, smoothing, guided tour & strict EN/MY key parity

### URL Query Shortcuts (Testing & Deep Links)

| Query Parameter | Effect |
| :--- | :--- |
| `?autostart=1` | Launches directly into a simulated Daily Desk Relief session |
| `?autostart=1&mode=hands` | Launches directly into a simulated Hands & Fingers Relief session |
| `?autostart=eyes` | Launches directly into a simulated Digital Eye Reset session |
| `?autostart=gameroom` | Opens the 7-Game Room lobby directly |
| `?autostart=archery\|firefly\|piano\|koi\|pingpong\|drive\|lantern` | Launches directly into the specified Game Room game in simulated mode |
| `?theme=light` / `?theme=dark` | Overrides the initial color mode for quick visual testing |
