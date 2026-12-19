# Statista — IELTS Homework Tracker + Live Classroom

`hw-Statista` (uy vazifasi, ball, reyting, progress) va `Study-main` (WebRTC dars, doska, PDF, chat) loyihalari **bitta React + Vercel + Neon** loyihasiga birlashtirildi.

**Stack:** React 18 · Vite · React Router · Vercel Serverless (`/api`) · Neon PostgreSQL (`pg`) · WebRTC (mesh) · pdf.js

## Asosiy qoidalar (serverda majburlanadi)

| Qoida | Qayerda tekshiriladi |
|---|---|
| Faqat **ustoz** dars yaratadi | `api/lessons.js → create` (`auth: 'teacher'`) |
| Dars **aniq bitta guruhga** (`group_id`) bog'lanadi, guruh tanlash majburiy | `create` + `CreateLessonModal` |
| Bir xil nomli parallel guruhlar mumkin (Elementary **A** / **B**) | `groups` jadvali: `UNIQUE(teacher, name, section)` |
| O'quvchi **faqat o'z guruhining** darslarini ko'radi | `lessons?action=mine` — guruh **bazadan** olinadi, so'rovdan emas |
| Boshqa guruh o'quvchisi xonaga kira olmaydi | `lessons?action=enter` → 404 (mavjudligi ham sezilmaydi) |
| Xona tokeni faqat shu darsga yaraydi, signalizatsiya ishtirokchi egaligini tekshiradi | `signal.js`, `room.js` |

`npm run test:api` — shu qoidalarni uchidan-uchiga tekshiradi (45 ta tekshiruv).

## Ishga tushirish

```bash
npm install
cp .env.example .env        # DATABASE_URL, SESSION_SECRET, TEACHER_LOGIN/PASSWORD ni to'ldiring
npm run db:migrate          # jadvallarni yaratadi (API ham o'zi avtomatik yaratadi)
npm run dev                 # API :3001 + Vite :5173  →  http://localhost:5173
```

Yangi ustoz: `npm run teacher:add -- login parol "Ism Familiya"`

**Tekshiruvlar:** `npm run lint` · `npm test` (sahifa render + doska + WebRTC signalizatsiya) · `npm run test:api` (server ishlab turganda)

## Vercel'ga deploy

1. Repo'ni Vercel'ga ulang (Framework: Vite — `vercel.json` tayyor).
2. Environment variables: `DATABASE_URL` (Neon), `SESSION_SECRET`, `TEACHER_LOGIN`, `TEACHER_PASSWORD`, `TEACHER_NAME`.
3. Ixtiyoriy: `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` — qiyin tarmoqlarda (mobil internet) video ulanishi uchun **tavsiya etiladi**.

Railway/VPS: `npm run build && npm start` (`server/index.js` `dist/` ni tarqatadi va `api/` ni ishga tushiradi).

## Oqim

- **Ustoz:** `/teacher/login` → Guruhlarim → guruh yaratadi (nom + bo'lim) → **kod/QR** oladi → Jonli dars yaratadi (guruh → bo'lim tanlash) → `Boshlash` → xona.
- **O'quvchi:** `/join` → ism + guruh kodi (yoki QR) → faqat o'z guruhining darslari. Ro'yxatdan o'tish shart emas.
- **Token tizimi:** kirgandan so'ng imzolangan sessiya tokeni; ism egalligi brauzerdagi "qurilma kaliti" bilan himoyalanadi. Boshqa qurilmada ism band bo'lsa — ustoz *Guruh → o'quvchi → Kirishni tiklash* qiladi.

## Ball qoidalari (`shared/band.js`, `api/_lib/points.js`)

Uy vazifasi topshirish **+10** (kechiksa +5) · ustoz bahosi **+0…100** · darsda qatnashish **+10** · test natijasi **+foiz**. Hammasi `point_events` daftarida (`ref` orqali takroriy hisoblash yo'q). Reyting — shu daftardan.

## Struktura

```
api/            Vercel funksiyalari: auth, groups, lessons, room, signal, ice, homework, progress, files
  _lib/         db, auth (HMAC token), http (defineApi), points
db/schema.sql   yagona schema (idempotent)
shared/band.js  IELTS band hisoblash (frontend + API)
server/         lokal/Railway server
scripts/        migrate, create-teacher, smoke-test
src/
  pages/        public · student · teacher
  features/room/  LiveRoom, Whiteboard, PdfPanel, VideoGrid, Panels
    engine/     RoomEngine (WebRTC), whiteboard (vektor amallar jurnali)
  components/   ui · layout · lessons · homework
  styles/       tokens (#4f8ef7), base, components, layout, pages, room
tests/
```

## Eski loyihalardan nima o'zgardi

**Saqlandi / yaxshilandi:** WebRTC video, mikrofon/kamera/ekran ulashish, chat, doska, PDF darslik, token kirish, uy vazifasi, ball, reyting, progress, bildirishnomalar, ustoz boshqaruvi (chiqarish).
- Audio/video har doim transceiver bilan ulanadi → kamera/ekran yoqilganda qayta kelishuvsiz ishlaydi.
- Doska: JPEG o'rniga vektor amallar (tez), undo/redo/clear hamma bilan sinxron, kechikib kirganga snapshot, ustoz o'quvchiga chizish huquqi beradi.
- Data channel katta xabarlarni bo'laklaydi (PDF sahifa, snapshot).
- Ustoz paroli kodda emas (scrypt, bazada); tokenlar HMAC; chiqarilgan o'quvchi qayta kira olmaydi (serverda).
- Supabase → Neon; yagona schema.

**Ko'chirilmadi (ongli qaror):**
- Telegram bot orqali dars yaratish (`webhook.py`, cron) — u guruhsiz xona yaratardi, yangi qoidaga zid. Kerak bo'lsa bot ustozni tekshirib, `group_id` bilan `/api/lessons?action=create` ni chaqirishi mumkin.
- Eski `STAGES` o'quv dasturi, Cambridge test banki, AI avtomatik tekshiruv, peer-chat — o'rniga ustoz topshiriq beradi/baholaydi, o'quvchi test natijasini o'zi kiritadi.
- Dars yozuvi (recording).
- Eski Supabase ma'lumotlarini ko'chirish skripti yo'q (schema boshqacha; guruhlarni kod orqali qayta ulash tavsiya etiladi).

## Cheklovlar
- Mesh WebRTC: ~6–8 ishtirokchigacha yaxshi. Kattaroq sinf uchun SFU (LiveKit va h.k.) kerak.
- Fayllar bazada (≤2.5 MB, audio/rasm/PDF). Kattasi uchun Vercel Blob/S3.
- Signalizatsiya short-polling (serverless uchun oddiy); WebSocket bo'lsa tezroq bo'ladi.
