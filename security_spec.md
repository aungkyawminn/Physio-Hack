# Physio Hack — Security Specification

> Synchronized with `firestore.rules` and `firebase-blueprint.json`. All rules enforce default-deny (`match /{document=**} { allow read, write: if false; }`), verified identity, explicit field allowlists (`hasAll`/`hasOnly`), strict numeric/string bounds, and zero unverified privilege escalation.

## 1. Data Invariants

1. **User Ownership & PII Isolation (`/users/{userId}`)**:
   - `/users/{userId}` stores `email`, `displayName`, and `photoURL`. Only the owning user (`request.auth.uid == userId`) or a verified admin (`isOwnerAdmin()` or `/admins/{uid}`) may `get` a profile. Non-admins cannot `list` `/users`, and `delete` is permanently denied.
2. **Verified Identity & Zero Email Spoofing**:
   - All writes and all admin checks require `request.auth != null && request.auth.token.email_verified == true`. Owner bootstrap (`aungkyawminn.aya@gmail.com`) strictly verifies `email_verified == true`.
3. **One-Time 30-Day Pro Trial & Entitlement Guard (`/users/{userId}`)**:
   - Users can never self-grant permanent `entitlements.isPro == true` or `entitlements.unlockedInsights == true` on create or update.
   - First-login or one-time trial activation strictly enforces `proTrialStartedAt == request.time`, `proTrialExpiresAt` within `29–31` days of `request.time`, and immutability once recorded (`!hasTrialRecorded(prevEnt)`). Only verified admins may grant permanent `isPro`/`unlockedInsights`.
4. **Split-Collection Admin Roles (`/admins/{userId}`)**:
   - Admin privileges live in `/admins/{userId}` rather than inside `/users/{userId}`. Only the verified Owner Admin can `create` or `delete` `/admins/{userId}` records (`update` is denied), preventing self-escalation or horizontal admin takeovers.
5. **Bounded Remote Config (`/appConfig/gameMechanics`)**:
   - Single-document public `get` only (`list` and `delete` denied), writable exclusively by verified admins with strict clinical min/max bounds enforced by `isValidGameMechanicsConfig()`.
6. **Immutable Audit Trail (`/adminAuditLogs/{logId}`)**:
   - Readable (`get`/`list`) and creatable only by verified admins with `actorUid == request.auth.uid` and `createdAt == request.time`. `update` and `delete` are permanently denied.
7. **Immutable Sessions & Master Gate (`/users/{userId}/sessions/{sessionId}`)**:
   - Requires the parent `/users/{userId}` document to exist, enforces `userId == request.auth.uid`, requires `completedAt == request.time`, and permanently denies `update`.
8. **User-Scoped Pro Studio Workspace (`/users/{userId}/proWorkspace/studio`)**:
   - Restricted strictly to singleton `docId == 'studio'` (`list` and `delete` denied). Readable by owner or verified admin; creatable/updatable exclusively by verified owner when parent `/users/{userId}` exists.
   - Validates `uid` immutability, `updatedAt == request.time`, max 5 `deskProfiles` (validating every slot `0..4` with bounded baseline maps), bounded `latestAudit` (`0–100` score, `-45..45` pitch, `0–25` per axis, allowlisted recommendation codes), bounded `activeTrack` (allowlisted track IDs, max 7 day keys, `1–5` stiffness), and allowlisted `completedTrackIds`.
9. **Pro Pass Paid-Billing Waitlist (`/waitlistLeads/{leadId}`)**:
   - Keyed by verified user UID (`isOwner(leadId)`). Owner may `get`, `create` (strictly with `status == 'new'` and `adminNote == ''`), and `update` only their preference fields (`displayName`, `billingPreference`, `featureInterests`, `note`, `updatedAt`) while `uid`, `email`, `planInterest`, `sourceSurface`, `accountTierAtSignup`, `status`, `adminNote`, and `createdAt` remain immutable to the owner.
   - Only verified admins may `list` waitlist leads, `update` outreach `status`/`adminNote`, or `delete` leads.
10. **Admin-Managed Catalog (`/shopItems/{itemId}`)**:
    - Clients may only read active items (`isActive == true`). Verified admins may read all items and create/update items with strict schema bounds; `delete` is denied.
11. **Direct-Code Ephemeral Multiplayer Rooms (`/gameRooms/{roomCode}`)**:
    - Zero collection scraping (`allow list: if false`). Direct `get` requires a verified user who is the host, joined guest, or joining an open `'waiting'` room (`guestUid == ''`). Strict 3-action state machine restricts host vs. joining guest vs. joined guest field mutations and caps SDP/ICE/sync payload lengths.
12. **Client-Side Privacy & Injection Defenses**:
    - Zero webcam video or frames leave the browser; Posture Guardian episodes and self-reported stiffness notes stay strictly in browser `localStorage`.
    - Document Picture-in-Picture updates use `.textContent` (never interpolating untrusted strings into `innerHTML`).
    - All CSV exports (`buildClinicalCsv`, `exportWaitlistCsv`) escape quotes/commas per RFC-4180 and neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR).

## 2. Adversarial Denial Matrix (All Must Return `PERMISSION_DENIED`)

1. **Cross-User Profile Read**: Regular User B calls `get(/users/userA)` -> DENIED.
2. **Non-Admin Users Collection Scrape**: Regular User A calls `list(/users)` -> DENIED.
3. **Self-Admin Escalation**: Regular User A calls `create(/admins/userA)` -> DENIED (owner-only).
4. **Email Spoofing Attack**: Auth token has `email: "aungkyawminn.aya@gmail.com"` with `email_verified: false` -> DENIED.
5. **Shadow Field Injection on User Create**: User A creates `/users/userA` with extra field `isAdmin: true` -> DENIED (`keys().hasOnly`).
6. **Self-Granted Permanent Pro or Trial Extension**: User A updates `/users/userA` setting `entitlements.isPro: true` or extending `proTrialExpiresAt` past 31 days or re-activating an already-used trial -> DENIED.
7. **Immutable Field Tampering on Update**: User A or Admin updates `/users/userA` changing `createdAt` or `uid` -> DENIED.
8. **Non-Admin Remote Config Tampering**: Regular User A calls `update(/appConfig/gameMechanics)` with `sparksMultiplier: 3.0` -> DENIED.
9. **Out-of-Bounds Clinical Config Poisoning**: Even an Admin writes `breathInhaleSec: 0` or `hpDrainPerHour: 999` to `/appConfig/gameMechanics` -> DENIED (`isValidGameMechanicsConfig`).
10. **Audit Log Tampering / Deletion**: Admin calls `update` or `delete` on `/adminAuditLogs/log1` -> DENIED.
11. **Audit Actor Spoofing**: Admin A creates `/adminAuditLogs/log2` with `actorUid: "otherAdminUid"` -> DENIED (`actorUid == request.auth.uid`).
12. **Non-Admin Shop Catalog Write**: Regular User A updates `/shopItems/kyoto-moss` with `priceCoins: 0` -> DENIED.
13. **Orphaned / Mutated Session**: User A creates `/users/userB/sessions/s1` or updates `/users/userA/sessions/s1` -> DENIED.
14. **ProWorkspace Cross-User Write / Arbitrary Doc ID / Overflow**: User A writes `/users/userB/proWorkspace/studio`, writes `/users/userA/proWorkspace/otherDoc`, lists `/users/userA/proWorkspace`, or submits `> 5` desk profiles or an invalid profile in slot `1..4` -> DENIED.
15. **Waitlist Lead Scrape or Status Spoofing**: Regular User A calls `list(/waitlistLeads)`, creates `/waitlistLeads/userA` with `status: "invited"`, or updates their own `adminNote` / `status` -> DENIED.
16. **GameRoom Collection Scrape or Host Hijack**: Regular User B calls `list(/gameRooms)` or modifies `hostUid` / `offerSdp` on a room owned by User A -> DENIED.
