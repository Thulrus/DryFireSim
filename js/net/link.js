// WebRTC pairing via PeerJS public broker (no backend needed), with BroadcastChannel fallback for local testing.
// Only numbers and control messages are sent; video and audio never leave the phone.

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomRoomCode(len = 6) {
  let code = '';
  const buf = new Uint8Array(len);
  (globalThis.crypto || {}).getRandomValues?.(buf);
  for (let i = 0; i < len; i++) code += ALPHABET[(buf[i] || Math.floor(Math.random() * 256)) % ALPHABET.length];
  return `DFS-${code}`;
}

export function normalizePeerId(raw) {
  const s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!s) return '';
  if (s.startsWith('LOCAL-')) return s.toLowerCase();
  if (s.startsWith('DFS-')) return s;
  return `DFS-${s}`;
}

/** Tracks clock offset so phone timestamps map cleanly onto PC performance.now(). */
export class ClockSync {
  constructor() {
    this.offsetMs = 0; // localMs ~= remoteMs + offsetMs
    this.rttMs = Infinity;
    this.samples = [];
  }
  record(tSendLocal, tRemote, tRecvLocal = performance.now()) {
    const rtt = tRecvLocal - tSendLocal;
    if (!Number.isFinite(rtt) || rtt < 0 || rtt > 2000) return;
    const offset = tRecvLocal - rtt / 2 - tRemote;
    this.samples.push({ rtt, offset });
    if (this.samples.length > 15) this.samples.shift();
    // Prefer the lowest-RTT samples for accurate one-way delay estimation.
    const sorted = this.samples.slice().sort((a, b) => a.rtt - b.rtt);
    const keep = sorted.slice(0, Math.max(1, Math.min(5, sorted.length)));
    this.offsetMs = keep.reduce((s, x) => s + x.offset, 0) / keep.length;
    this.rttMs = keep[0].rtt;
  }
  toLocal(tRemote) {
    return this.samples.length ? tRemote + this.offsetMs : performance.now();
  }
}

function createLocalChannel(roomId, isHost, handlers) {
  const ch = new BroadcastChannel(`dryfiresim:${roomId}`);
  let connected = false;
  ch.onmessage = e => {
    const msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.__role === (isHost ? 'host' : 'client')) return;
    if (msg.__ctrl === 'hello' && isHost) {
      connected = true;
      ch.postMessage({ __role: 'host', __ctrl: 'welcome' });
      handlers.onState?.('connected');
      handlers.onConnect?.();
      return;
    }
    if (msg.__ctrl === 'welcome' && !isHost) {
      connected = true;
      handlers.onState?.('connected');
      handlers.onConnect?.();
      return;
    }
    if (msg.__ctrl === 'bye') {
      connected = false;
      handlers.onState?.('disconnected');
      handlers.onDisconnect?.();
      return;
    }
    handlers.onMessage?.(msg);
  };
  if (!isHost) {
    handlers.onState?.('connecting');
    ch.postMessage({ __role: 'client', __ctrl: 'hello' });
  } else {
    handlers.onState?.('waiting');
  }
  return {
    id: roomId,
    isConnected: () => connected,
    send: obj => {
      if (!connected) return false;
      ch.postMessage({ ...obj, __role: isHost ? 'host' : 'client' });
      return true;
    },
    close: () => {
      try { ch.postMessage({ __role: isHost ? 'host' : 'client', __ctrl: 'bye' }); } catch {}
      ch.close();
      connected = false;
    },
  };
}

function ensurePeer() {
  if (typeof globalThis.Peer !== 'function') {
    throw new Error('PeerJS library not loaded (vendor/peerjs.min.js)');
  }
  return globalThis.Peer;
}

/** PC side: creates a host peer waiting for a phone to connect. */
export function createHost(handlers = {}, requestedId = null) {
  const id = requestedId || randomRoomCode();
  if (id.startsWith('local-')) return createLocalChannel(id, true, handlers);

  const PeerCtor = ensurePeer();
  const peer = new PeerCtor(id, {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    },
  });

  let conn = null;
  let closed = false;
  let pingTimer = null;

  const stopPing = () => { if (pingTimer) { clearInterval(pingTimer); pingTimer = null; } };
  const startPing = () => {
    stopPing();
    const sendPing = () => {
      if (conn && conn.open) conn.send({ type: 'ping', t0: performance.now() });
    };
    sendPing();
    pingTimer = setInterval(sendPing, 2000);
  };

  handlers.onState?.('opening');

  peer.on('open', openId => {
    if (closed) return;
    handlers.onOpen?.(openId);
    handlers.onState?.('waiting');
  });

  peer.on('connection', c => {
    if (closed) { c.close(); return; }
    if (conn) { try { conn.close(); } catch {} }
    conn = c;
    handlers.onState?.('connecting');
    c.on('open', () => {
      handlers.onState?.('connected');
      handlers.onConnect?.();
      startPing();
    });
    c.on('data', data => {
      if (data && typeof data === 'object') handlers.onMessage?.(data);
    });
    c.on('close', () => {
      if (conn === c) {
        conn = null;
        stopPing();
        handlers.onState?.('waiting');
        handlers.onDisconnect?.();
      }
    });
    c.on('error', err => handlers.onError?.(err));
  });

  peer.on('disconnected', () => {
    if (!closed) {
      handlers.onState?.('reconnecting');
      try { peer.reconnect(); } catch {}
    }
  });

  peer.on('error', err => handlers.onError?.(err));

  return {
    id,
    isConnected: () => !!(conn && conn.open),
    send: obj => {
      if (!conn || !conn.open) return false;
      try { conn.send(obj); return true; } catch { return false; }
    },
    close: () => {
      closed = true;
      stopPing();
      try { conn?.close(); } catch {}
      try { peer.destroy(); } catch {}
    },
  };
}

/** Phone side: connects to a PC host peer ID. */
export function connectClient(rawId, handlers = {}) {
  const targetId = normalizePeerId(rawId);
  if (!targetId) throw new Error('Invalid pairing code');
  if (targetId.startsWith('local-')) return createLocalChannel(targetId, false, handlers);

  const PeerCtor = ensurePeer();
  const peer = new PeerCtor(undefined, {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    },
  });

  let conn = null;
  let closed = false;

  handlers.onState?.('connecting');

  peer.on('open', () => {
    if (closed) return;
    conn = peer.connect(targetId, { reliable: true, serialization: 'json' });
    conn.on('open', () => {
      handlers.onState?.('connected');
      handlers.onConnect?.();
    });
    conn.on('data', data => {
      if (data && typeof data === 'object') {
        if (data.type === 'ping') {
          try { conn.send({ type: 'pong', t0: data.t0, tRemote: performance.now() }); } catch {}
          return;
        }
        handlers.onMessage?.(data);
      }
    });
    conn.on('close', () => {
      if (!closed) {
        handlers.onState?.('disconnected');
        handlers.onDisconnect?.();
      }
    });
    conn.on('error', err => handlers.onError?.(err));
  });

  peer.on('error', err => handlers.onError?.(err));

  return {
    id: targetId,
    isConnected: () => !!(conn && conn.open),
    /** Bytes not sent yet. If this grows, the network is too slow and everything the PC gets is late. */
    waiting: () => conn?.dataChannel?.bufferedAmount ?? 0,
    send: obj => {
      if (!conn || !conn.open) return false;
      try { conn.send(obj); return true; } catch { return false; }
    },
    close: () => {
      closed = true;
      try { conn?.close(); } catch {}
      try { peer.destroy(); } catch {}
    },
  };
}
