-- Cloudflare D1 Schema for 25-sonli maktab (sur-jar-25maktab.uz)
-- Database: maktab25-db (74cb979d-5f0b-4bbd-b02f-02735022182b)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'teacher')),
  teacher_id TEXT,
  display_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_teacher_id ON users(teacher_id);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS teachers (
  id TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  ini TEXT NOT NULL DEFAULT '',
  subj TEXT NOT NULL DEFAULT 'sub.teacher',
  grp TEXT NOT NULL DEFAULT '',
  exp INTEGER,
  cat TEXT NOT NULL DEFAULT '',
  home TEXT NOT NULL DEFAULT '',
  classes TEXT NOT NULL DEFAULT '',
  room TEXT NOT NULL DEFAULT '',
  q TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '',
  education TEXT NOT NULL DEFAULT '',
  certificates_json TEXT NOT NULL DEFAULT '[]',
  photo_url TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_teachers_order ON teachers(sort_order, name);

CREATE TABLE IF NOT EXISTS schedules (
  class_id TEXT PRIMARY KEY,
  shift TEXT NOT NULL CHECK (shift IN ('1', '2')) DEFAULT '1',
  times_json TEXT NOT NULL,
  days_json TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('announcement', 'event', 'achievement', 'urgent')) DEFAULT 'announcement',
  image_url TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  author_name TEXT NOT NULL DEFAULT '25-maktab',
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_news_pinned_created ON news(pinned DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS admissions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  cls TEXT NOT NULL,
  msg TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL CHECK (lang IN ('uz', 'ru', 'en')) DEFAULT 'uz',
  status TEXT NOT NULL CHECK (status IN ('new', 'contacted', 'accepted')) DEFAULT 'new',
  telegram_sent INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admissions_created ON admissions(created_at DESC);
