// @vitest-environment jsdom
// Integratsiya testi: haqiqiy API serveri + soxta (fake) WebRTC. Signalizatsiya, ishtirokchilar, chat, kick oqimini tekshiradi.
// Talab: `npm run dev:api` ishlayotgan bo'lishi (aks holda test o'tkazib yuboriladi).
import { describe, it, expect, beforeAll } from 'vitest';
import { RoomEngine } from '../src/features/room/engine/RoomEngine';

const BASE = process.env.API_URL || 'http://localhost:3001';
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o) => realFetch(typeof u === 'string' && u.startsWith('/') ? BASE + u : u, o);

let up = false;
try { const r0 = await realFetch(`${BASE}/api/auth?action=me`); up = r0.status === 401; } catch (e) { up = false; }

const reg = new Map(); let seq = 0;
class FakeDC {
  constructor() { this.readyState = 'connecting'; this.bufferedAmount = 0; }
  send(d) { setTimeout(() => this.peer?.onmessage?.({ data: d }), 0); }
  close() { this.readyState = 'closed'; }
}
class FakePC {
  constructor() { this.id = ++seq; this.ts = []; this.signalingState = 'stable'; this.connectionState = 'new'; reg.set(this.id, this); }
  addTransceiver(kind) { const t = { receiver: { track: { kind } }, sender: { replaceTrack: async () => {} }, direction: 'sendrecv' }; this.ts.push(t); return t; }
  getTransceivers() { return this.ts; }
  createDataChannel() { this.localDC = new FakeDC(); return this.localDC; }
  async createOffer() { return { type: 'offer', sdp: `fake:${this.id}` }; }
  async createAnswer() { return { type: 'answer', sdp: `fake:${this.id}` }; }
  async setLocalDescription(d) { this.localDescription = d; if (d.type === 'offer') this.signalingState = 'have-local-offer'; }
  async setRemoteDescription(d) {
    this.remoteDescription = d; this.currentRemoteDescription = d;
    if (d.type === 'offer') {
      this.ts = ['audio', 'video'].map((kind) => ({ receiver: { track: { kind } }, sender: { replaceTrack: async () => {} }, direction: 'recvonly' }));
      const remote = reg.get(Number(d.sdp.split(':')[1]));
      const mine = new FakeDC(); mine.peer = remote.localDC; remote.localDC.peer = mine;
      setTimeout(() => {
        this.ondatachannel?.({ channel: mine });
        [mine, remote.localDC].forEach((x) => { x.readyState = 'open'; x.onopen?.(); });
        this.connectionState = 'connected'; remote.connectionState = 'connected';
        this.onconnectionstatechange?.(); remote.onconnectionstatechange?.();
      }, 0);
    } else this.signalingState = 'stable';
  }
  async addIceCandidate() {}
  close() { this.connectionState = 'closed'; }
}
class FakeStream {
  constructor(tracks = []) { this.tracks = [...tracks]; }
  getTracks() { return this.tracks; } getAudioTracks() { return this.tracks.filter((t) => t.kind === 'audio'); } getVideoTracks() { return this.tracks.filter((t) => t.kind === 'video'); }
  addTrack(t) { this.tracks.push(t); }
}
const track = (kind) => ({ kind, enabled: true, stop() {} });
globalThis.RTCPeerConnection = FakePC;
globalThis.MediaStream = FakeStream;
Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => new FakeStream([track('audio'), track('video')]) } });

const post = async (path, body, token) => (await realFetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).json();
const waitFor = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await new Promise((r) => { setTimeout(r, 50); }); } return false; };

describe.skipIf(!up)('RoomEngine (haqiqiy server + fake WebRTC)', () => {
  let t; let g; let lesson; let tEnter; let sEnter; let sSession;
  beforeAll(async () => {
    const { generateTotp } = await import('../api/_lib/totp.js');
    const adminTok = (await post('/api/auth?action=admin-login', { login: process.env.ADMIN_LOGIN || 'admin', password: process.env.ADMIN_TEST_PASSWORD || 'secret123456', code: generateTotp(process.env.ADMIN_TOTP_SECRET || 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', Date.now() + 5 * 30000) })).session;
    const school = (await post('/api/admin?action=school-create', { name: `Eng School ${Date.now()}` }, adminTok)).school;
    const tLogin = `eng${Date.now()}`;
    await post('/api/admin?action=teacher-create', { school_id: school.id, name: 'Eng Teacher', login: tLogin, password: 'Teacher#12345' }, adminTok);
    t = (await post('/api/auth?action=teacher-login', { login: tLogin, password: 'Teacher#12345' })).session;
    g = (await post('/api/groups?action=create', { name: `Eng-${Date.now()}`, section: 'A' }, t)).group;
    const login = `stu${Date.now()}`;
    await post('/api/groups?action=add-student', { group_id: g.id, name: 'Test Student', login, password: 'secret123' }, t);
    sSession = (await post('/api/auth?action=student-login', { login, password: 'secret123' })).session;
    lesson = (await post('/api/lessons?action=create', { group_id: g.id, title: 'Engine test' }, t)).lesson;
    tEnter = await post('/api/lessons?action=enter', { lesson_id: lesson.id }, t);
    sEnter = await post('/api/lessons?action=enter', { lesson_id: lesson.id }, sSession);
  });

  it('ikki ishtirokchi ulanadi, chat ishlaydi, ustoz chiqaradi', async () => {
    const teacher = new RoomEngine({ token: tEnter.room, role: 'teacher', name: tEnter.name, lessonId: lesson.id });
    const student = new RoomEngine({ token: sEnter.room, role: 'student', name: sEnter.name, lessonId: lesson.id });
    await teacher.start(); await student.start();
    expect(teacher.getSnapshot().status).toBe('live');
    // ustoz: mikrofon yoqiq; o'quvchi: o'chiq (sukut bo'yicha)
    expect(teacher.getSnapshot().local.micOn).toBe(true);
    expect(student.getSnapshot().local.micOn).toBe(false);

    const connected = await waitFor(() => teacher.getSnapshot().peers[0]?.dataOpen && student.getSnapshot().peers[0]?.dataOpen);
    expect(connected).toBe(true);
    expect(student.getSnapshot().peers[0].role).toBe('teacher');

    student.sendChat('Salom!');
    expect(await waitFor(() => teacher.getSnapshot().chat.some((m) => m.text === 'Salom!' && m.from === 'Test Student'))).toBe(true);

    // holat sinxronizatsiyasi (mikrofon)
    student.toggleMic();
    expect(await waitFor(() => teacher.getSnapshot().peers[0].micOn === true)).toBe(true);

    // katta xabar bo'laklanib yetib boradi
    const big = 'x'.repeat(50000); let got = '';
    student.onData((_p, m) => { if (m.t === 'big') got = m.d; });
    await teacher.send({ t: 'big', d: big });
    expect(await waitFor(() => got.length === 50000)).toBe(true);

    // ustoz o'quvchini chiqaradi
    await teacher.api('kick', { peer_id: student.getSnapshot().peerId });
    expect(await waitFor(() => { student.heartbeat(); return student.getSnapshot().status === 'kicked'; })).toBe(true);

    await teacher.leave(true);
    teacher.dispose(); student.dispose();
    await post('/api/groups?action=delete', { id: g.id }, t);
  }, 30000);
});
