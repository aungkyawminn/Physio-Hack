/**
 * Physio Hack — Online Ping Pong Room Signaling & Real-Time Transport
 * Uses Firestore `gameRooms/{roomCode}` for 4-char room handshake & WebRTC SDP/ICE signaling,
 * opens a direct WebRTC DataChannel (~25Hz paddle/ball sync), and automatically falls back
 * to throttled (~5Hz) Firestore state sync if strict NAT/firewalls block P2P.
 * Never writes inside requestAnimationFrame.
 */
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase.js';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function isValidRoomCodeFormat(code) {
  return /^[A-Z0-9]{4,8}$/.test(String(code || ''));
}

export function generateRoomCode(length = 4, randomFn = Math.random) {
  const safeLen = Math.max(4, Math.min(8, Math.round(Number(length) || 4)));
  let out = '';
  for (let i = 0; i < safeLen; i += 1) {
    const idx = Math.floor(randomFn() * ROOM_ALPHABET.length) % ROOM_ALPHABET.length;
    out += ROOM_ALPHABET[idx];
  }
  return out;
}

function serializeCandidate(cand) {
  if (!cand) return null;
  const raw = typeof cand.toJSON === 'function' ? cand.toJSON() : cand;
  return JSON.stringify({
    candidate: raw.candidate || '',
    sdpMid: raw.sdpMid ?? null,
    sdpMLineIndex: raw.sdpMLineIndex ?? null,
  }).slice(0, 600);
}

function serializeSyncPayload(payload) {
  try {
    return JSON.stringify(payload || {}).slice(0, 900);
  } catch {
    return '';
  }
}

function parseJsonSafe(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function createOnlineRoomController({
  onStatusChange = () => {},
  onRemoteGuestInput = () => {},
  onRemoteHostState = () => {},
  onPeerJoined = () => {},
  onRoomClosed = () => {},
} = {}) {
  let role = null; // 'host' | 'guest'
  let roomCode = '';
  let unsubRoom = null;
  let pc = null;
  let dataChannel = null;
  let transportMode = 'idle'; // 'idle' | 'webrtc' | 'firestore'
  let fallbackTimer = null;
  let disposed = false;

  const appliedIceSet = new Set();
  const localIceQueue = [];
  let iceFlushTimer = null;
  let hasRemoteDescription = false;
  let lastFirestoreWriteMs = 0;
  let lastRtcSendMs = 0;
  let lastAppliedSyncStr = '';

  function emitStatus(status, extra = {}) {
    if (disposed) return;
    onStatusChange({
      status,
      role,
      roomCode,
      transport: transportMode,
      ...extra,
    });
  }

  function clearFallbackTimer() {
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
  }

  function clearIceFlushTimer() {
    if (iceFlushTimer) {
      clearTimeout(iceFlushTimer);
      iceFlushTimer = null;
    }
  }

  async function flushIceCandidates() {
    if (!db || !roomCode || !role || localIceQueue.length === 0) return;
    const field = role === 'host' ? 'hostIce' : 'guestIce';
    const payload = localIceQueue.slice(0, 12);
    try {
      await updateDoc(doc(db, 'gameRooms', roomCode), {
        [field]: payload,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal: Firestore fallback remains available
    }
  }

  function scheduleIceFlush() {
    if (iceFlushTimer) return;
    iceFlushTimer = setTimeout(() => {
      iceFlushTimer = null;
      flushIceCandidates();
    }, 350);
  }

  function wireDataChannel(ch) {
    dataChannel = ch;
    ch.onopen = () => {
      clearFallbackTimer();
      transportMode = 'webrtc';
      emitStatus('connected', { transport: 'webrtc' });
    };
    ch.onclose = () => {
      if (!disposed && roomCode) {
        transportMode = 'firestore';
        emitStatus('connected', { transport: 'firestore' });
      }
    };
    ch.onerror = () => {
      if (!disposed && roomCode && transportMode !== 'webrtc') {
        transportMode = 'firestore';
        emitStatus('connected', { transport: 'firestore' });
      }
    };
    ch.onmessage = (ev) => {
      const msg = parseJsonSafe(typeof ev.data === 'string' ? ev.data : '');
      if (!msg) return;
      if (msg.t === 'g' && role === 'host') {
        onRemoteGuestInput(msg.d);
      } else if (msg.t === 'h' && role === 'guest') {
        onRemoteHostState(msg.d);
      }
    };
  }

  function initPeerConnection() {
    if (typeof window === 'undefined' || typeof window.RTCPeerConnection !== 'function') {
      return null;
    }
    const peer = new window.RTCPeerConnection(RTC_CONFIG);
    peer.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      const serialized = serializeCandidate(ev.candidate);
      if (serialized && localIceQueue.length < 12) {
        localIceQueue.push(serialized);
        scheduleIceFlush();
      }
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed' || peer.connectionState === 'disconnected') {
        if (!disposed && roomCode) {
          transportMode = 'firestore';
          emitStatus('connected', { transport: 'firestore' });
        }
      }
    };
    return peer;
  }

  async function applyRemoteIceList(list) {
    if (!pc || !hasRemoteDescription || !Array.isArray(list)) return;
    for (let i = 0; i < list.length; i += 1) {
      const raw = list[i];
      if (!raw || appliedIceSet.has(raw)) continue;
      appliedIceSet.add(raw);
      const parsed = parseJsonSafe(raw);
      if (parsed && parsed.candidate) {
        try {
          await pc.addIceCandidate(parsed);
        } catch {
          // Ignore stale ICE candidates
        }
      }
    }
  }

  function startFirestoreFallbackCountdown() {
    clearFallbackTimer();
    fallbackTimer = setTimeout(() => {
      if (!disposed && roomCode && transportMode !== 'webrtc') {
        transportMode = 'firestore';
        emitStatus('connected', { transport: 'firestore' });
      }
    }, 4200);
  }

  async function createRoom(hostUser) {
    if (!db || !hostUser?.uid) {
      throw new Error('Verified Google sign-in required for Online Room.');
    }
    await leaveRoom();
    disposed = false;
    role = 'host';

    // Pick a collision-free 4-character room code
    let code = generateRoomCode(4);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const snap = await getDoc(doc(db, 'gameRooms', code));
      if (!snap.exists()) break;
      code = generateRoomCode(4);
    }
    roomCode = code;
    const roomRef = doc(db, 'gameRooms', code);
    const roomPath = `gameRooms/${code}`;

    let offerSdp = '';
    pc = initPeerConnection();
    if (pc) {
      const ch = pc.createDataChannel('zen-pong', { ordered: false, maxRetransmits: 0 });
      wireDataChannel(ch);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        offerSdp = String(offer.sdp || '').slice(0, 12000);
      } catch {
        offerSdp = '';
      }
    }

    const payload = {
      roomCode: code,
      gameId: 'zen-paddle-rally',
      status: 'waiting',
      hostUid: String(hostUser.uid).slice(0, 128),
      hostName: String(hostUser.displayName || 'Player 1').slice(0, 60),
      guestUid: '',
      guestName: '',
      offerSdp,
      answerSdp: '',
      hostIce: [],
      guestIce: [],
      hostSync: '',
      guestSync: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(roomRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }

    emitStatus('waiting', { peerName: '' });

    unsubRoom = onSnapshot(
      roomRef,
      async (snap) => {
        if (disposed) return;
        if (!snap.exists()) {
          onRoomClosed();
          return;
        }
        const data = snap.data();

        if (data.guestUid) {
          onPeerJoined({ peerName: data.guestName || 'Player 2', peerUid: data.guestUid });
          if (transportMode === 'idle') {
            startFirestoreFallbackCountdown();
          }
        }

        if (pc && data.answerSdp && !hasRemoteDescription) {
          try {
            await pc.setRemoteDescription({ type: 'answer', sdp: data.answerSdp });
            hasRemoteDescription = true;
          } catch {
            transportMode = 'firestore';
            emitStatus('connected', { transport: 'firestore', peerName: data.guestName || 'Player 2' });
          }
        }

        if (Array.isArray(data.guestIce) && data.guestIce.length > 0) {
          await applyRemoteIceList(data.guestIce);
        }

        if (data.guestSync && data.guestSync !== lastAppliedSyncStr && transportMode !== 'webrtc') {
          lastAppliedSyncStr = data.guestSync;
          const parsed = parseJsonSafe(data.guestSync);
          if (parsed) onRemoteGuestInput(parsed);
        }

        if (data.status === 'closed') {
          onRoomClosed();
        }
      },
      () => {
        // Ignore transient snapshot errors on cleanup
      }
    );

    return { roomCode: code };
  }

  async function joinRoom(rawCode, guestUser) {
    if (!db || !guestUser?.uid) {
      throw new Error('Verified Google sign-in required for Online Room.');
    }
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCodeFormat(code)) {
      throw new Error('Please enter a valid 4-character room code.');
    }

    await leaveRoom();
    disposed = false;
    role = 'guest';
    roomCode = code;

    const roomRef = doc(db, 'gameRooms', code);
    const roomPath = `gameRooms/${code}`;
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      roomCode = '';
      role = null;
      throw new Error('Room not found. Ask your partner to check the 4-letter code.');
    }
    const data = snap.data();
    if (data.status === 'closed' || data.status === 'finished') {
      roomCode = '';
      role = null;
      throw new Error('That room has already ended.');
    }
    if (data.hostUid === guestUser.uid) {
      roomCode = '';
      role = null;
      throw new Error('You are already hosting this room. Open on a second device or account to join.');
    }
    if (data.guestUid && data.guestUid !== guestUser.uid) {
      roomCode = '';
      role = null;
      throw new Error('This room already has two players.');
    }

    let answerSdp = '';
    pc = initPeerConnection();
    if (pc && data.offerSdp) {
      pc.ondatachannel = (ev) => {
        if (ev.channel) wireDataChannel(ev.channel);
      };
      try {
        await pc.setRemoteDescription({ type: 'offer', sdp: data.offerSdp });
        hasRemoteDescription = true;
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        answerSdp = String(answer.sdp || '').slice(0, 12000);
        if (Array.isArray(data.hostIce) && data.hostIce.length > 0) {
          await applyRemoteIceList(data.hostIce);
        }
      } catch {
        answerSdp = '';
      }
    }

    try {
      await updateDoc(roomRef, {
        guestUid: String(guestUser.uid).slice(0, 128),
        guestName: String(guestUser.displayName || 'Player 2').slice(0, 60),
        answerSdp,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      roomCode = '';
      role = null;
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }

    onPeerJoined({ peerName: data.hostName || 'Player 1', peerUid: data.hostUid });
    emitStatus('connecting', { peerName: data.hostName || 'Player 1' });
    startFirestoreFallbackCountdown();

    unsubRoom = onSnapshot(
      roomRef,
      async (docSnap) => {
        if (disposed) return;
        if (!docSnap.exists()) {
          onRoomClosed();
          return;
        }
        const next = docSnap.data();

        if (Array.isArray(next.hostIce) && next.hostIce.length > 0) {
          await applyRemoteIceList(next.hostIce);
        }

        if (next.hostSync && next.hostSync !== lastAppliedSyncStr && transportMode !== 'webrtc') {
          lastAppliedSyncStr = next.hostSync;
          const parsed = parseJsonSafe(next.hostSync);
          if (parsed) onRemoteHostState(parsed);
        }

        if (next.status === 'closed') {
          onRoomClosed();
        }
      },
      () => {
        // Ignore transient snapshot errors on cleanup
      }
    );

    return { roomCode: code, hostName: data.hostName || 'Player 1' };
  }

  function sendHostState(stateSnapshot, nowMs = Date.now()) {
    if (disposed || role !== 'host' || !roomCode) return;
    if (dataChannel && dataChannel.readyState === 'open') {
      if (nowMs - lastRtcSendMs < 38) return; // ~26 Hz over P2P DataChannel
      lastRtcSendMs = nowMs;
      try {
        dataChannel.send(JSON.stringify({ t: 'h', d: stateSnapshot }));
      } catch {
        // Ignore transient datachannel congestion
      }
      return;
    }

    // Throttled ~4.5 Hz Firestore fallback (only when WebRTC is unavailable)
    if (transportMode === 'firestore' && db && nowMs - lastFirestoreWriteMs >= 220) {
      lastFirestoreWriteMs = nowMs;
      updateDoc(doc(db, 'gameRooms', roomCode), {
        hostSync: serializeSyncPayload(stateSnapshot),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  function sendGuestInput(inputSnapshot, nowMs = Date.now()) {
    if (disposed || role !== 'guest' || !roomCode) return;
    if (dataChannel && dataChannel.readyState === 'open') {
      if (nowMs - lastRtcSendMs < 38) return;
      lastRtcSendMs = nowMs;
      try {
        dataChannel.send(JSON.stringify({ t: 'g', d: inputSnapshot }));
      } catch {
        // Ignore transient datachannel congestion
      }
      return;
    }

    if (transportMode === 'firestore' && db && nowMs - lastFirestoreWriteMs >= 220) {
      lastFirestoreWriteMs = nowMs;
      updateDoc(doc(db, 'gameRooms', roomCode), {
        guestSync: serializeSyncPayload(inputSnapshot),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  async function leaveRoom() {
    clearFallbackTimer();
    clearIceFlushTimer();
    if (unsubRoom) {
      unsubRoom();
      unsubRoom = null;
    }
    if (dataChannel) {
      try {
        dataChannel.close();
      } catch {
        // Ignore
      }
      dataChannel = null;
    }
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
      pc = null;
    }

    const closingCode = roomCode;
    const closingRole = role;
    roomCode = '';
    role = null;
    transportMode = 'idle';
    hasRemoteDescription = false;
    appliedIceSet.clear();
    localIceQueue.length = 0;
    lastAppliedSyncStr = '';

    if (db && closingCode && auth?.currentUser?.uid) {
      try {
        if (closingRole === 'host') {
          await deleteDoc(doc(db, 'gameRooms', closingCode));
        } else {
          await updateDoc(doc(db, 'gameRooms', closingCode), {
            status: 'closed',
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Room may already be deleted or expired
      }
    }
  }

  function destroy() {
    disposed = true;
    leaveRoom();
  }

  return {
    createRoom,
    joinRoom,
    sendHostState,
    sendGuestInput,
    leaveRoom,
    destroy,
    getState: () => ({ role, roomCode, transport: transportMode }),
  };
}
