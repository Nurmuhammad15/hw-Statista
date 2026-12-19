# Statista IELTS — React birlashgan loyiha

## Tuzilma

```text
src/
  main.jsx          # dashboard, role switch, guruh bo‘yicha dars filtri va yaratish oynasi
  style.css         # responsive light theme, #4f8ef7 accent
public/
  legacy/           # asl Statista homework ilovasi va media fayllari
  classroom.html    # Study WebRTC xonasi (asl interaktiv whiteboard/PDF/chat bilan)
api/                # Study mavjud Vercel/Neon API yo‘llari
index.html          # Vite kirish sahifasi
```

### Asosiy komponentlar

- **App** — role, tanlangan guruh, navigatsiya va umumiy dashboard holati.
- **Sidebar / Header** — bo‘lim navigatsiyasi, qidiruv va rol tanlash.
- **LessonList** — o‘qituvchi uchun barcha guruh darslari, o‘quvchi uchun faqat tanlangan guruh darslari.
- **CreateLessonModal** — faqat ustoz rolida ko‘rinadi, guruh tanlashni talab qiladi.
- **Homework / Progress summary** — mavjud trackerdagi vazifa, ball va progress ma’lumotlar yuzasi.
- **Classroom** — Study loyihasidagi WebRTC, whiteboard, PDF va chat sahifasi.

## Loyihalarni birlashtirish

React/Vite dashboard birinchi ZIP’dagi o‘quvchi/ustoz ko‘rinishini yangi komponentli interfeysga olib chiqadi. Asl Supabase asosidagi tracker kodi `public/legacy` ichida saqlanadi. Study loyihasining serverless dars, xona, autentifikatsiya va signal API’lari `api/` ichida; classroom’ning amaldagi WebRTC, whiteboard, PDF va chat interfeysi `public/classroom.html` orqali saqlangan.

Guruhlar `id` bo‘yicha ajratilgan: bir xil ko‘rinadigan nomli parallel guruhlar alohida identifikatorga ega bo‘lishi mumkin. Demo dashboardning guruh tanlovi va yaratilgan darslari hozircha brauzer `localStorage`ida saqlanadi. Real foydalanuvchi va darslararo ruxsatni backendda yakunlash uchun mavjud ma’lumotlar bazasidagi ustoz/ro‘yxatga olish jadvali bilan API tekshiruvini ulash kerak; UI filtrining o‘zi xavfsizlik chegarasi emas.

## Ishga tushirish

Node.js 20+ talab qilinadi.

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

Vercel API’larini ishga tushirish uchun mavjud `DATABASE_URL` (Neon/PostgreSQL) va `SESSION_SECRET` environment variable’larini sozlang. Homework tracker’dagi Supabase loyihasi va jadval siyosatlari mavjud holicha saqlanadi. `api/` ichidagi endpointlar Vercel funksiyalaridir; oddiy Vite preview ularni ishga tushirmaydi.
