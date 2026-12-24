/**
 * RoomEngine — WebRTC mesh xona dvigateli (React'dan mustaqil).
 *
 *  - Signalizatsiya: serverless /api/signal (short polling), ishtirokchilar: /api/room
 *  - Har bir juftlik uchun bitta RTCPeerConnection: audio + video transceiver'lari DOIM yaratiladi,
 *    shuning uchun kamera/mikrofon/ekran yoqilib-o'chganda qayta kelishuv (renegotiation) kerak emas — faqat replaceTrack.
 *  - Ma'lumotlar (chat, doska, holat) — server orqali (/api/signal), shuning uchun P2P bo'lmasa ham ishlaydi.
 *  - Initiator: peerId leksikografik jihatdan kichik tomon (glare bo'lmaydi).
 */
import { request } from '../../../lib/api';

const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const rid = () => Math.random().toString(36).slice(2, 10);
const roleOfId = (id) => (id.startsWith('tr-') ? 'teacher' : 'student');

export function makePeerId(role, lessonId) {
  return `${role === 'teacher' ? 'tr' : 'st'}-${lessonId.slice(0, 8)}-${rid()}${rid().slice(0, 4)}`;
}

export class RoomEngine {
  constructor({ token, role, name, lessonId }) {
    this.token = token;
    this.role = role;
    this.name = name;
    this.peerId = makePeerId(role, lessonId);
    this.headers = { 'X-Room-Token': token };

    this.status = 'connecting'; // connecting | live | closed | kicked | error
    this.error = '';
    this.peers = new Map();
    this.chat = [];
    this.participants = [];
    this.iceServers = STUN;
    this.stopped = false;
    this.timers = new Set();
    this.subs = new Set();
    this.handlers = new Set();
    this.queue = [];
    this.dataQueue = [];

    this.micTrack = null; this.camTrack = null; this.screenTrack = null;
    this.micOn = false; this.camOn = false; this.screenOn = false;
    this.mediaIssue = '';
    this.speaking = {};
    this.localStream = null; this.screenStream = null;
    this.audioCtx = null; this.analysers = new Map();
    this.snap = this.buildSnapshot();
  }

  /* ---------------- React integratsiyasi ---------------- */
  subscribe = (cb) => { this.subs.add(cb); return () => this.subs.delete(cb); };
  getSnapshot = () => this.snap;
  emit() { this.snap = this.buildSnapshot(); this.subs.forEach((cb) => cb()); }
  /** Doska/boshqa modullar uchun: (peerInfo, msg) => void. peerInfo.role/presenter serverdan keladi. */
  onData(cb) { this.handlers.add(cb); return () => this.handlers.delete(cb); }

  buildSnapshot() {
    return {
      status: this.status, error: this.error, peerId: this.peerId, role: this.role, name: this.name,
      local: {
        stream: this.localStream, screenStream: this.screenStream, micOn: this.micOn, camOn: this.camOn, screenOn: this.screenOn,
        hasMic: !!this.micTrack, speaking: !!this.speaking.local, mediaIssue: this.mediaIssue,
      },
      peers: [...this.peers.values()].map((p) => ({
        id: p.id, name: p.name, role: p.role, presenter: p.presenter, stream: p.stream, micOn: p.micOn, camOn: p.camOn,
        screenOn: p.screenOn, speaking: !!this.speaking[p.id], state: p.state, stuck: p.tries > 0 && p.state !== 'connected',
      })),
      chat: this.chat.map((m) => (m.fromId && this.peers.get(m.fromId) ? { ...m, from: this.peers.get(m.fromId).name, role: this.peers.get(m.fromId).role } : m)),
      participants: this.participants,
    };
  }

  /* ---------------- server bilan aloqa ---------------- */
  async api(action, body, method = 'POST') {
    try {
      return await request('room', action, { method, body: method === 'POST' ? body || {} : undefined, headers: this.headers, auth: false });
    } catch (e) {
      if (e.status === 403 && e.data?.kicked) this.terminal('kicked');
      else if (e.status === 404 && e.data?.closed) this.terminal('closed');
      throw e;
    }
  }

  /** Barcha xabarlar bitta navbatdan ketadi: tartib saqlanadi (offer candidate'dan oldin). */
  signal(to, type, data = '') {
    if (type === 'data') { this.dataQueue.push({ to, type, data }); this.pump(this.dataQueue); }
    else { this.queue.push({ to, type, data }); this.pump(this.queue); }
  }

  /** Candidate'lar to'planib bitta so'rovda ketadi (TURN bilan ular 20 tagacha bo'ladi). */
  queueCandidate(peer, candidate) {
    (peer.out ||= []).push(candidate);
    if (peer.out.length > 1) return;
    setTimeout(() => {
      const list = peer.out; peer.out = [];
      if (!this.stopped && list.length) this.signal(peer.id, 'candidate', JSON.stringify(list));
    }, 250);
  }

  /** To'g'ridan-to'g'ri kanal ochiq bo'lsa darhol, aks holda server orqali. */
  send(msg, toId = null) {
    const targets = [...this.peers.values()].filter((p) => !toId || p.id === toId);
    if (!targets.length) return;
    const str = JSON.stringify(msg);
    const direct = (p) => p.dc?.readyState === 'open' && str.length < 60000;
    if (!targets.some(direct)) { this.signal(toId || '*', 'data', msg); return; }
    for (const p of targets) {
      if (direct(p)) { try { p.dc.send(str); continue; } catch { /* server orqali */ } }
      this.signal(p.id, 'data', msg);
    }
  }

  attachDC(peer, dc) {
    peer.dc = dc;
    // Kanal ochilganda holat va doskani qayta yuboramiz — ikki yo'l orasida hech narsa yo'qolmaydi.
    dc.onopen = () => this.greet(peer);
    dc.onmessage = (e) => { try { this.onMessage(peer, JSON.parse(e.data)); } catch { /* buzuq xabar */ } };
  }

  async pump(queue) {
    if (queue.busy) return;
    queue.busy = true;
    while (queue.length) {
      const item = queue.shift();
      let { data } = item;
      if (item.type === 'data') {
        const batch = [data];
        let size = JSON.stringify(data).length;
        while (queue[0]?.to === item.to) {
          const next = JSON.stringify(queue[0].data).length;
          if (size + next > 2_500_000) break;
          size += next; batch.push(queue.shift().data);
        }
        data = JSON.stringify(batch);
      }
      for (let i = 0; i < 3; i++) {
        try {
          await request('signal', 'send', { method: 'POST', body: { from: this.peerId, to: item.to, type: item.type, data }, headers: this.headers, auth: false });
          break;
        } catch (e) {
          if (e.status >= 400 && e.status < 500) break;
          await sleep(500 * (i + 1));
        }
      }
      if (item.type === 'data') await sleep(60); // chizish nuqtalari to'planib ketadi
    }
    queue.busy = false;
  }

  terminal(status) {
    if (this.stopped) return;
    this.status = status;
    this.dispose({ leave: false });
    this.emit();
  }

  /* ---------------- ishga tushirish ---------------- */
  async start() {
    try {
      const { ice } = await request('ice', '', { headers: this.headers, auth: false }).catch(() => ({ ice: [] }));
      this.iceServers = [...STUN, ...(ice || [])];
      await this.initMedia();
      const { participants } = await this.api('join', { peer_id: this.peerId });
      this.status = 'live';
      this.syncParticipants(participants);
      this.emit();
      this.signalLoop();
      this.every(5000, () => this.heartbeat());
      this.every(350, () => this.measureSpeaking());
    } catch (e) {
      if (this.status === 'connecting') { this.status = 'error'; this.error = e.message || 'Could not connect'; this.emit(); }
    }
  }

  every(ms, fn) {
    const id = setInterval(() => { if (!this.stopped) fn(); }, ms);
    this.timers.add(id);
  }

  async heartbeat() {
    try {
      await this.api('heartbeat', { peer_id: this.peerId });
      const { participants } = await this.api('participants', null, 'GET');
      this.syncParticipants(participants);
      // Ulanmay qolgan bo'lsa (yo'qolgan offer/answer) — initiator qayta urinadi.
      for (const p of this.peers.values()) {
        if (p.state === 'connected' || Date.now() - p.triedAt < 40000) continue;
        p.tries++; p.triedAt = Date.now();
        if (p.initiator) { try { p.pc.close(); } catch { /* yopiq */ } this.buildPC(p); this.makeOffer(p); }
      }
      this.emit();
    } catch { /* keyingi urinish */ }
  }

  async signalLoop() {
    let errors = 0;
    while (!this.stopped) {
      try {
        const r = await request('signal', 'poll', { query: { peer_id: this.peerId }, headers: this.headers, auth: false });
        errors = 0;
        for (const m of r.messages) {
          await this.onSignal(m).catch((e) => console.warn('signal', e));
        }
      } catch (e) {
        errors++;
        if (e.status === 403 || e.status === 404) this.heartbeat();
      }
      await sleep(errors ? Math.min(6000, 1000 * errors) : [...this.peers.values()].every((p) => p.dc?.readyState === 'open') ? 2000 : 600);
    }
  }

  /* ---------------- ishtirokchilar ---------------- */
  syncParticipants(list) {
    this.participants = list;
    const seen = new Set();
    for (const p of list) {
      if (p.peerId === this.peerId) continue;
      seen.add(p.peerId);
      let peer = this.peers.get(p.peerId);
      if (!peer) {
        peer = this.createPeer(p.peerId, p);
        if (this.peerId < p.peerId) this.makeOffer(peer);
        this.greet(peer);
      } else {
        if (!peer.greeted) this.greet(peer);
        Object.assign(peer, { name: p.name, role: p.role, presenter: p.presenter });
      }
    }
    for (const peer of [...this.peers.values()]) {
      if (!seen.has(peer.id) && Date.now() - peer.createdAt > 8000) this.closePeer(peer.id);
    }
    this.emit();
  }

  /** Yangi ishtirokchiga o'z holatimiz, ko'rinish va doskani yuboramiz. */
  greet(peer) {
    peer.greeted = true;
    this.send({ t: 'state', micOn: this.micOn, camOn: this.camOn, screenOn: this.screenOn }, peer.id);
    this.handlers.forEach((h) => h(peer, { t: 'peer-open' }));
  }

  createPeer(id, info = {}) {
    const peer = {
      id, name: info.name || '…', role: info.role || roleOfId(id), presenter: !!info.presenter,
      initiator: this.peerId < id, stream: new MediaStream(), greeted: false, tries: 0, triedAt: Date.now(), pc: null, pending: [],
      micOn: false, camOn: false, screenOn: false, state: 'new', createdAt: Date.now(),
    };
    this.peers.set(id, peer);
    this.buildPC(peer);
    if (!info.name) this.refreshSoon(); // offer orqali kelgan begona peer: ismini darhol aniqlaymiz
    return peer;
  }

  refreshSoon() {
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(async () => {
      this.refreshTimer = null;
      if (this.stopped) return;
      try { this.syncParticipants((await this.api('participants', null, 'GET')).participants); } catch { /* keyingi heartbeat */ }
    }, 250);
  }

  buildPC(peer) {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    peer.pc = pc;
    peer.pending = [];
    peer.stream = new MediaStream();
    pc.ondatachannel = (e) => this.attachDC(peer, e.channel);
    pc.onicecandidate = (e) => { if (e.candidate) this.queueCandidate(peer, e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); };
    pc.ontrack = (e) => { if (!peer.stream.getTracks().includes(e.track)) peer.stream.addTrack(e.track); this.emit(); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      peer.state = s === 'connected' ? 'connected' : s === 'failed' || s === 'closed' ? 'failed' : 'connecting';
      if (s === 'failed') this.scheduleRetry(peer);
      this.emit();
    };
    if (peer.initiator) {
      pc.addTransceiver('audio', { direction: 'sendrecv' });
      pc.addTransceiver('video', { direction: 'sendrecv' });
      if (pc.createDataChannel) this.attachDC(peer, pc.createDataChannel('data'));
      this.applyTracks(peer);
    }
  }

  scheduleRetry(peer) {
    // Faqat initiator qayta ulanadi; ikkinchi tomon yangi offer kelganda PC'ni yangilaydi.
    if (!peer.initiator) return;
    setTimeout(() => {
      if (this.stopped || !this.peers.has(peer.id) || peer.pc.connectionState === 'connected') return;
      try { peer.pc.close(); } catch { /* yopilgan */ }
      this.buildPC(peer);
      this.makeOffer(peer);
    }, 1500);
  }

  async makeOffer(peer) {
    try {
      const offer = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(offer);
      this.signal(peer.id, 'offer', JSON.stringify(peer.pc.localDescription));
    } catch (e) { console.warn('offer', e); }
  }

  closePeer(id) {
    const peer = this.peers.get(id);
    if (!peer) return;
    try { peer.pc.close(); } catch { /* yopiq */ }
    this.analysers.delete(id);
    this.peers.delete(id);
    delete this.speaking[id];
    this.emit();
  }

  async onSignal({ from, type, data }) {
    if (type === 'bye') { this.closePeer(from); return; }
    let peer = this.peers.get(from);
    if (type === 'data') {
      if (!peer) {
        try { this.syncParticipants((await this.api('participants', null, 'GET')).participants); } catch { return; }
        peer = this.peers.get(from);
      }
      if (peer) JSON.parse(data).forEach((msg) => this.onMessage(peer, msg));
      return;
    }

    if (type === 'offer') {
      if (peer?.pc.currentRemoteDescription) { try { peer.pc.close(); } catch { /* yopiq */ } this.buildPC(peer); } // qayta ulanish
      if (!peer) peer = this.createPeer(from, {});
      const { pc } = peer;
      await pc.setRemoteDescription(JSON.parse(data));
      await this.flushIce(peer);
      pc.getTransceivers().forEach((t) => { t.direction = 'sendrecv'; });
      this.applyTracks(peer);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.signal(from, 'answer', JSON.stringify(pc.localDescription));
    } else if (type === 'answer' && peer) {
      if (peer.pc.signalingState === 'have-local-offer') { await peer.pc.setRemoteDescription(JSON.parse(data)); await this.flushIce(peer); }
    } else if (type === 'candidate' && peer) {
      for (const c of [JSON.parse(data)].flat()) {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(c).catch(() => {});
        else peer.pending.push(c);
      }
    }
  }

  async flushIce(peer) {
    const list = peer.pending; peer.pending = [];
    for (const c of list) await peer.pc.addIceCandidate(c).catch(() => {});
  }

  /* ---------------- kelgan xabarlar ---------------- */
  onMessage(peer, msg) {
    if (msg.t === 'state') {
      Object.assign(peer, { micOn: !!msg.micOn, camOn: !!msg.camOn, screenOn: !!msg.screenOn });
      this.emit();
    } else if (msg.t === 'chat') {
      const text = String(msg.text || '').slice(0, 500);
      if (text) { this.chat = [...this.chat.slice(-199), { id: `${peer.id}:${msg.id}`, fromId: peer.id, from: peer.name, role: peer.role, text, ts: Date.now(), me: false }]; this.emit(); }
    } else {
      this.handlers.forEach((h) => h(peer, msg));
    }
  }

  sendChat(text) {
    const t = text.trim().slice(0, 500);
    if (!t) return;
    const id = rid();
    this.chat = [...this.chat.slice(-199), { id: `me:${id}`, from: this.name, role: this.role, text: t, ts: Date.now(), me: true }];
    this.emit();
    this.send({ t: 'chat', id, text: t });
  }

  broadcastState() {
    this.send({ t: 'state', micOn: this.micOn, camOn: this.camOn, screenOn: this.screenOn });
    this.emit();
  }

  /* ---------------- media ---------------- */
  async initMedia() {
    const wantCam = true;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: wantCam ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } } : false });
      this.micTrack = s.getAudioTracks()[0] || null;
      this.camTrack = s.getVideoTracks()[0] || null;
    } catch {
      try { // kamera yo'q — faqat mikrofon
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.micTrack = s.getAudioTracks()[0] || null;
        this.mediaIssue = 'Camera not found or access was denied';
      } catch { this.mediaIssue = 'Microphone/camera access was denied. You can only watch'; }
    }
    // Ustoz ochiq boshlaydi; o'quvchi mikrofonni o'chirib, kamerani yoqib kiradi.
    this.micOn = !!this.micTrack && this.role === 'teacher';
    this.camOn = !!this.camTrack;
    if (this.micTrack) this.micTrack.enabled = this.micOn;
    this.refreshLocalStream();
  }

  refreshLocalStream() {
    this.localStream = this.camTrack ? new MediaStream([this.camTrack]) : null;
    this.screenStream = this.screenTrack ? new MediaStream([this.screenTrack]) : null;
  }

  videoOut() { return this.screenTrack || this.camTrack || null; }

  applyTracks(peer) {
    for (const t of peer.pc.getTransceivers()) {
      const kind = t.receiver.track?.kind;
      const track = kind === 'audio' ? this.micTrack : kind === 'video' ? this.videoOut() : null;
      if (kind) t.sender.replaceTrack(track).catch(() => {});
    }
  }
  applyAll() { this.peers.forEach((p) => this.applyTracks(p)); }

  toggleMic() {
    if (!this.micTrack) return false;
    this.micOn = !this.micOn;
    this.micTrack.enabled = this.micOn;
    this.broadcastState();
    return true;
  }

  async toggleCam() {
    if (this.camOn && this.camTrack) {
      this.camTrack.stop(); this.camTrack = null; this.camOn = false;
    } else {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } } });
        this.camTrack = s.getVideoTracks()[0]; this.camOn = true; this.mediaIssue = '';
      } catch { this.mediaIssue = 'Camera access was denied'; this.emit(); return; }
    }
    this.refreshLocalStream(); this.applyAll(); this.broadcastState();
  }

  async toggleScreen() {
    if (this.screenTrack) { this.stopScreen(); return; }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false });
      this.screenTrack = s.getVideoTracks()[0];
      this.screenTrack.onended = () => this.stopScreen();
      this.screenOn = true;
      this.refreshLocalStream(); this.applyAll(); this.broadcastState();
    } catch { /* foydalanuvchi bekor qildi */ }
  }

  stopScreen() {
    if (!this.screenTrack) return;
    this.screenTrack.onended = null; this.screenTrack.stop();
    this.screenTrack = null; this.screenOn = false;
    this.refreshLocalStream(); this.applyAll(); this.broadcastState();
  }

  /* ---------------- gapirayotganni aniqlash ---------------- */
  analyserFor(key, stream) {
    if (!this.audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; this.audioCtx = new AC(); }
    const cur = this.analysers.get(key);
    if (cur && cur.stream === stream && cur.tracks === stream.getAudioTracks().length) return cur;
    if (!stream.getAudioTracks().length) return null;
    const an = this.audioCtx.createAnalyser(); an.fftSize = 512;
    this.audioCtx.createMediaStreamSource(stream).connect(an);
    const entry = { an, stream, tracks: stream.getAudioTracks().length, buf: new Uint8Array(an.fftSize) };
    this.analysers.set(key, entry);
    return entry;
  }

  level(entry) {
    entry.an.getByteTimeDomainData(entry.buf);
    let sum = 0;
    for (let i = 0; i < entry.buf.length; i++) { const v = (entry.buf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / entry.buf.length);
  }

  measureSpeaking() {
    const next = {};
    if (this.micTrack && this.micOn) {
      this.micStream ??= new MediaStream([this.micTrack]);
      const e = this.analyserFor('local', this.micStream);
      if (e && this.level(e) > 0.04) next.local = true;
    }
    this.peers.forEach((p) => {
      if (!p.micOn) return;
      const e = this.analyserFor(p.id, p.stream);
      if (e && this.level(e) > 0.04) next[p.id] = true;
    });
    const keys = new Set([...Object.keys(next), ...Object.keys(this.speaking)]);
    if ([...keys].some((k) => !!next[k] !== !!this.speaking[k])) { this.speaking = next; this.emit(); }
  }

  /* ---------------- tugatish ---------------- */
  leaveBeacon(end = false) {
    fetch(`/api/room?action=leave`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', ...this.headers }, body: JSON.stringify({ peer_id: this.peerId, end }) }).catch(() => {});
  }

  async leave(end = false) {
    try { await this.api('leave', { peer_id: this.peerId, end }); } catch { /* allaqachon yopilgan */ }
    this.dispose({ leave: false });
  }

  dispose({ leave = false } = {}) {
    if (this.stopped) return;
    this.stopped = true;
    if (leave) this.leaveBeacon();
    this.timers.forEach(clearInterval); this.timers.clear();
    clearTimeout(this.refreshTimer);
    this.peers.forEach((p) => { this.signal(p.id, 'bye'); try { p.pc.close(); } catch { /* yopiq */ } });
    this.peers.clear();
    [this.micTrack, this.camTrack, this.screenTrack].forEach((t) => t?.stop());
    this.audioCtx?.close().catch(() => {});
  }
}
