-- Statista — yagona schema (Neon / PostgreSQL). Idempotent: qayta ishga tushirish xavfsiz.

CREATE TABLE IF NOT EXISTS teachers (
  id            serial PRIMARY KEY,
  login         text NOT NULL,
  name          text NOT NULL,
  password_hash text NOT NULL,
  fail_count    int  NOT NULL DEFAULT 0,
  locked_until  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS teachers_login_uq ON teachers (lower(login));

-- The administrator account is NOT stored in the database (server environment variables only).
-- Retained for existing installations; administrator authentication now uses WebAuthn passkeys.
CREATE TABLE IF NOT EXISTS admin_state (
  id             smallint PRIMARY KEY CHECK (id = 1),
  totp_last_step bigint NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS admin_passkey_state (
  id                     smallint PRIMARY KEY CHECK (id = 1),
  bootstrap_completed_at timestamptz
);
INSERT INTO admin_passkey_state(id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS admin_passkeys (
  credential_id text PRIMARY KEY,
  public_key    bytea NOT NULL,
  counter       bigint NOT NULL DEFAULT 0,
  transports    text[] NOT NULL DEFAULT ARRAY[]::text[],
  device_type   text NOT NULL CHECK (device_type IN ('singleDevice','multiDevice')),
  backed_up     boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_trusted_devices (
  token_hash   text PRIMARY KEY,
  expires_at   timestamptz NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
CREATE INDEX IF NOT EXISTS admin_trusted_devices_expiry_idx ON admin_trusted_devices (expires_at);

CREATE TABLE IF NOT EXISTS admin_passkey_challenges (
  id         text PRIMARY KEY,
  challenge  text NOT NULL,
  kind       text NOT NULL CHECK (kind IN ('bootstrap','login','add')),
  ip         text NOT NULL,
  origin     text NOT NULL,
  rp_id      text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at    timestamptz
);
CREATE INDEX IF NOT EXISTS admin_passkey_challenges_expiry_idx ON admin_passkey_challenges (expires_at);

CREATE TABLE IF NOT EXISTS schools (
  id         serial PRIMARY KEY,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS schools_name_uq ON schools (lower(name));

-- A teacher belongs to one school (NULL = not assigned yet, e.g. teachers created before schools existed).
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS school_id int REFERENCES schools(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS teachers_school_idx ON teachers (school_id);

-- Failed sign-in attempts per IP address (brute-force protection).
CREATE TABLE IF NOT EXISTS login_attempts (
  id         bigserial PRIMARY KEY,
  ip         text NOT NULL,
  kind       text NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE login_attempts ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'user';
CREATE INDEX IF NOT EXISTS login_attempts_ip_idx ON login_attempts (ip, created_at);

-- Guruh: nomi bir xil bo'lishi mumkin (Elementary A / Elementary B), lekin har biri alohida qator va alohida id.
CREATE TABLE IF NOT EXISTS groups (
  id         serial PRIMARY KEY,
  teacher_id int  NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name       text NOT NULL,
  section    text NOT NULL DEFAULT '',
  code       text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS groups_name_uq ON groups (teacher_id, lower(name), lower(section));

CREATE TABLE IF NOT EXISTS students (
  id          serial PRIMARY KEY,
  group_id    int  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  name        text NOT NULL,
  claim_hash  text,                       -- null = hali hech kim "egallamagan"
  target_band numeric(2,1) NOT NULL DEFAULT 7.0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS students_name_uq ON students (group_id, lower(name));

-- Student sign-in: login + password, created by the teacher (idempotent upgrade for existing databases).
ALTER TABLE students ADD COLUMN IF NOT EXISTS login         text;
ALTER TABLE students ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE students ADD COLUMN IF NOT EXISTS fail_count    int NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN IF NOT EXISTS locked_until  timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS students_login_uq ON students (lower(login)) WHERE login IS NOT NULL;

-- Online dars har doim ANIQ bitta guruhga (group_id) bog'langan.
CREATE TABLE IF NOT EXISTS lessons (
  id            text PRIMARY KEY,
  group_id      int  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  teacher_id    int  NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  title         text NOT NULL,
  scheduled_at  timestamptz NOT NULL,
  duration_min  int  NOT NULL DEFAULT 60,
  status        text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','live','ended')),
  pass_hash     text,
  pass_fails    int  NOT NULL DEFAULT 0,
  locked_until  timestamptz,
  started_at    timestamptz,
  ended_at      timestamptz,
  ends_by       timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lessons_group_idx ON lessons (group_id, status, scheduled_at);

CREATE TABLE IF NOT EXISTS room_participants (
  id         serial PRIMARY KEY,
  lesson_id  text NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  peer_id    text NOT NULL,
  user_kind  text NOT NULL CHECK (user_kind IN ('teacher','student')),
  user_id    int  NOT NULL,
  name       text NOT NULL,
  presenter  boolean NOT NULL DEFAULT false,
  joined_at  timestamptz NOT NULL DEFAULT now(),
  last_seen  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lesson_id, peer_id)
);

CREATE TABLE IF NOT EXISTS lesson_kicks (
  lesson_id  text NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  student_id int  NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  PRIMARY KEY (lesson_id, student_id)
);

CREATE TABLE IF NOT EXISTS attendance (
  lesson_id  text NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  student_id int  NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  joined_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lesson_id, student_id)
);

CREATE TABLE IF NOT EXISTS signals (
  id         bigserial PRIMARY KEY,
  lesson_id  text NOT NULL,
  from_peer  text NOT NULL,
  to_peer    text NOT NULL,
  type       text NOT NULL,
  data       text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS signals_lookup ON signals (lesson_id, to_peer, id);

CREATE TABLE IF NOT EXISTS homework (
  id          serial PRIMARY KEY,
  group_id    int  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  teacher_id  int  NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  title       text NOT NULL,
  type        text NOT NULL DEFAULT 'other' CHECK (type IN ('listening','reading','writing','speaking','other')),
  details     text NOT NULL DEFAULT '',
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  due_at      timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS homework_group_idx ON homework (group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS submissions (
  id           serial PRIMARY KEY,
  homework_id  int NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id   int NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status       text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','graded')),
  answer_text  text NOT NULL DEFAULT '',
  attachments  jsonb NOT NULL DEFAULT '[]'::jsonb,
  submitted_at timestamptz,
  score        int,
  band         numeric(2,1),
  feedback     text NOT NULL DEFAULT '',
  graded_at    timestamptz,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (homework_id, student_id)
);

-- O'quvchi o'zi kiritgan test natijalari (Cambridge / Listening / Reading / Writing / Speaking)
CREATE TABLE IF NOT EXISTS test_results (
  id         serial PRIMARY KEY,
  student_id int  NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  skill      text NOT NULL CHECK (skill IN ('listening','reading','writing','speaking')),
  label      text NOT NULL,
  correct    int  NOT NULL,
  max        int  NOT NULL,
  pct        int  NOT NULL,
  band       numeric(2,1) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, skill, label)
);

-- Ball daftari: umumiy ball = SUM(points). `ref` takroriy hisoblashning oldini oladi.
CREATE TABLE IF NOT EXISTS point_events (
  id         bigserial PRIMARY KEY,
  student_id int  NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  points     int  NOT NULL,
  reason     text NOT NULL,
  ref        text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, ref)
);
CREATE INDEX IF NOT EXISTS point_events_student_idx ON point_events (student_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id         bigserial PRIMARY KEY,
  student_id int  NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind       text NOT NULL DEFAULT 'info',
  title      text NOT NULL,
  body       text NOT NULL DEFAULT '',
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_student_idx ON notifications (student_id, created_at DESC);

-- Kichik fayllar (audio javob, rasm, PDF) — bazada saqlanadi, 3 MB gacha.
CREATE TABLE IF NOT EXISTS files (
  id         text PRIMARY KEY,
  group_id   int  REFERENCES groups(id) ON DELETE CASCADE,
  owner_kind text NOT NULL,
  owner_id   int  NOT NULL,
  name       text NOT NULL,
  mime       text NOT NULL,
  size       int  NOT NULL,
  data       bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Read-only copies of data from the previous schema. The source tables in public are never modified.
CREATE TABLE IF NOT EXISTS legacy_attendance (
  id           bigserial PRIMARY KEY,
  teacher_id   int NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  group_id     int REFERENCES groups(id) ON DELETE SET NULL,
  group_name   text NOT NULL,
  day          text NOT NULL,
  records      jsonb NOT NULL,
  source_hash  text NOT NULL UNIQUE,
  imported_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS legacy_attendance_group_idx ON legacy_attendance (group_id, day DESC);

CREATE TABLE IF NOT EXISTS legacy_submissions (
  id            bigserial PRIMARY KEY,
  teacher_id    int NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  group_id      int REFERENCES groups(id) ON DELETE SET NULL,
  student_id    int REFERENCES students(id) ON DELETE SET NULL,
  group_name    text NOT NULL,
  student_name  text NOT NULL,
  stage         text NOT NULL DEFAULT '',
  lesson        text NOT NULL DEFAULT '',
  hw            text NOT NULL DEFAULT '',
  data          jsonb NOT NULL,
  legacy_ts     bigint,
  source_hash   text NOT NULL UNIQUE,
  imported_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS legacy_submissions_group_idx ON legacy_submissions (group_id, legacy_ts DESC);

-- Defence in depth (Supabase and similar): switch on row level security for THIS application's tables and add no
-- policies, so the public REST/Data API (anon / authenticated roles) can never read or change them. The application
-- connects as the table owner, which is not affected by RLS. Tables of other applications are never touched.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['teachers', 'admin_state', 'admin_passkey_state', 'admin_passkeys', 'admin_trusted_devices', 'admin_passkey_challenges', 'schools', 'login_attempts', 'groups', 'students', 'lessons', 'room_participants', 'lesson_kicks', 'attendance', 'signals', 'homework', 'submissions', 'test_results', 'point_events', 'notifications', 'files', 'legacy_attendance', 'legacy_submissions'] LOOP
    BEGIN
      EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', current_schema(), t);
    EXCEPTION WHEN insufficient_privilege OR undefined_table THEN NULL;
    END;
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS chat_messages (
  id          serial PRIMARY KEY,
  group_id    int  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  student_id  int  REFERENCES students(id) ON DELETE CASCADE,
  sender_role text NOT NULL,
  sender_id   int  NOT NULL,
  body        text NOT NULL DEFAULT '',
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  file_ids    text[] NOT NULL DEFAULT ARRAY[]::text[],
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_thread_idx ON chat_messages (group_id, student_id, id DESC);
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
