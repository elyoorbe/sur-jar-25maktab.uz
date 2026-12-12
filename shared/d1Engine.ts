export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
}

export interface D1RuntimeEnv {
  DB?: D1DatabaseLike;
  ADMIN_PASSCODE?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_API_BASE?: string;
}

export interface D1UserPublic {
  id: string;
  username: string;
  email: string;
  role: 'super_admin' | 'admin' | 'teacher';
  teacherId: string | null;
  displayName: string;
  mustChangePassword: boolean;
}

interface UserRow {
  id: string;
  username: string;
  email: string;
  role: 'super_admin' | 'admin' | 'teacher';
  teacher_id: string | null;
  display_name: string;
  password_hash: string;
  must_change_password: number;
  created_by: string;
  created_at: number;
  updated_at: number;
}

const SUPER_ADMIN_EMAIL = 'elyorbe900@gmail.com';
const SUPER_ADMIN_USERNAME = 'elyor';
const TEACHER_AUTH_DOMAIN = 'teacher.maktab25.uz';
const PBKDF2_ITERATIONS = 50_000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_MAX_AGE_SECONDS = Math.floor(SESSION_TTL_MS / 1000);
const SESSION_COOKIE_NAME = 'm25_session';

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,
  `CREATE INDEX IF NOT EXISTS idx_users_teacher_id ON users(teacher_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS teachers (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_teachers_order ON teachers(sort_order, name)`,
  `CREATE TABLE IF NOT EXISTS schedules (
    class_id TEXT PRIMARY KEY,
    shift TEXT NOT NULL CHECK (shift IN ('1', '2')) DEFAULT '1',
    times_json TEXT NOT NULL,
    days_json TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS news (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_news_pinned_created ON news(pinned DESC, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS admissions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    cls TEXT NOT NULL,
    msg TEXT NOT NULL DEFAULT '',
    lang TEXT NOT NULL CHECK (lang IN ('uz', 'ru', 'en')) DEFAULT 'uz',
    status TEXT NOT NULL CHECK (status IN ('new', 'contacted', 'accepted')) DEFAULT 'new',
    telegram_sent INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_admissions_created ON admissions(created_at DESC)`,
];

const ensuredDatabases = new WeakSet<D1DatabaseLike>();

export async function ensureD1Schema(db: D1DatabaseLike): Promise<void> {
  if (ensuredDatabases.has(db)) return;
  const stmts = SCHEMA_STATEMENTS.map((sql) => db.prepare(sql));
  await db.batch(stmts);
  ensuredDatabases.add(db);
}

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(body), {
    status,
    headers,
  });
}

async function readJsonBody(request: Request, maxBytes: number): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  let raw = '';
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonResponse({ ok: false, code: 'INVALID_BODY', error: 'So‘rov o‘qilmadi.' }, 400),
    };
  }
  if (raw.length > maxBytes) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Ma’lumot hajmi juda katta.' }, 413),
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      response: jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Noto‘g‘ri JSON formati.' }, 400),
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, code: 'INVALID_BODY', error: 'Noto‘g‘ri so‘rov formati.' }, 400),
    };
  }
  return { ok: true, data: parsed as Record<string, unknown> };
}

function stripControlChars(input: string, allowNewlines = false): string {
  return allowNewlines
    ? input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : input.replace(/[\u0000-\u001F\u007F]/g, ' ');
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqualBytes(ab, bb);
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(new Uint8Array(digest));
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number.parseInt(parts[1], 10);
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!Number.isFinite(iterations) || iterations < 1000 || iterations > 500_000 || !salt || !expected) {
    return false;
  }
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(bits), expected);
}

function generateSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

function toPublicUser(row: UserRow): D1UserPublic {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    teacherId: row.teacher_id || null,
    displayName: row.display_name || row.username,
    mustChangePassword: Boolean(row.must_change_password),
  };
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ў: 'o',
  қ: 'q',
  ғ: 'g',
  ҳ: 'h',
};

function transliterateAndSlugify(raw: string): string {
  const lower = stripControlChars(raw).trim().toLowerCase();
  let transliterated = '';
  for (const ch of lower) {
    transliterated += CYRILLIC_TO_LATIN[ch] !== undefined ? CYRILLIC_TO_LATIN[ch] : ch;
  }
  return transliterated
    .replace(/['’‘`ʼʻʹ"]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[._\s]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeIdentifier(raw: string): { username: string; email: string } {
  const trimmed = stripControlChars(raw).trim().toLowerCase();
  if (!trimmed) return { username: '', email: '' };
  if (trimmed === SUPER_ADMIN_USERNAME || trimmed === SUPER_ADMIN_EMAIL) {
    return { username: SUPER_ADMIN_USERNAME, email: SUPER_ADMIN_EMAIL };
  }
  if (trimmed.includes('@')) {
    const [rawLocal = '', rawDomain = ''] = trimmed.split('@');
    if (rawDomain === TEACHER_AUTH_DOMAIN) {
      const slug = transliterateAndSlugify(rawLocal);
      return {
        username: slug || rawLocal,
        email: slug ? `${slug}@${TEACHER_AUTH_DOMAIN}` : trimmed,
      };
    }
    return { username: rawLocal || trimmed, email: trimmed };
  }
  const slug = transliterateAndSlugify(trimmed);
  return {
    username: slug,
    email: slug ? `${slug}@${TEACHER_AUTH_DOMAIN}` : '',
  };
}

function normalizeSafeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed === 'none') return 'none';
  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.slice(0, 45000);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href.slice(0, 2000);
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeCertificates(raw: unknown): Array<{
  id: string;
  title: string;
  issuer: string;
  date: string;
  url: string;
}> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 15)
    .map((item, idx) => {
      const url = normalizeSafeUrl(item.url);
      const safeUrl = url === 'none' ? '' : url;
      const title =
        typeof item.title === 'string' && item.title.trim()
          ? stripControlChars(item.title).trim().slice(0, 200)
          : safeUrl || (typeof item.issuer === 'string' && item.issuer.trim())
            ? 'Sertifikat'
            : '';
      return {
        id:
          typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item.id.trim())
            ? item.id.trim()
            : `cert-${idx + 1}`,
        title,
        issuer: typeof item.issuer === 'string' ? stripControlChars(item.issuer).trim().slice(0, 200) : '',
        date: typeof item.date === 'string' ? stripControlChars(item.date).trim().slice(0, 40) : '',
        url: safeUrl,
      };
    })
    .filter((c) => c.title.length > 0);
}

function computeInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

async function createSessionForUser(db: D1DatabaseLike, userId: string): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    db
      .prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .bind(tokenHash, userId, expiresAt, now),
  ]);
  return token;
}

function parseCookieHeader(cookieHeader: string, name: string): string {
  if (!cookieHeader) return '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    if (part.slice(0, eqIdx).trim() === name) {
      return part.slice(eqIdx + 1).trim();
    }
  }
  return '';
}

function buildSessionCookieHeader(request: Request, token: string, maxAgeSeconds: number): string {
  let isHttps = false;
  try {
    const reqUrl = new URL(request.url);
    const forwardedProto = (request.headers.get('x-forwarded-proto') || '').toLowerCase();
    isHttps = reqUrl.protocol === 'https:' || forwardedProto === 'https';
  } catch {
    isHttps = false;
  }
  const fetchDest = (request.headers.get('sec-fetch-dest') || '').toLowerCase();
  const fetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  const isEmbeddedCrossSite = isHttps && (fetchDest === 'iframe' || fetchSite === 'cross-site');

  const attrs = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
  ];
  if (isEmbeddedCrossSite) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else if (isHttps) {
    attrs.push('SameSite=Lax', 'Secure');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

function isSafeCookieMutationRequest(request: Request, authSource: 'bearer' | 'cookie'): boolean {
  if (authSource === 'bearer') return true;
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (request.headers.get('x-requested-with')) return true;
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const reqHost = (
        request.headers.get('x-forwarded-host') ||
        request.headers.get('host') ||
        new URL(request.url).host
      ).toLowerCase();
      return Boolean(originHost && reqHost && originHost === reqHost);
    } catch {
      return false;
    }
  }
  return false;
}

async function authenticateRequest(
  db: D1DatabaseLike,
  request: Request
): Promise<{ user: UserRow; tokenHash: string; authSource: 'bearer' | 'cookie' } | null> {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization') || '';
  const match = /^Bearer\s+([0-9a-f]{32,128})$/i.exec(authHeader.trim());
  let token = match ? match[1] : '';
  let authSource: 'bearer' | 'cookie' = 'bearer';

  if (!token) {
    const cookieVal = parseCookieHeader(request.headers.get('cookie') || '', SESSION_COOKIE_NAME);
    if (/^[0-9a-f]{32,128}$/i.test(cookieVal)) {
      token = cookieVal;
      authSource = 'cookie';
    }
  }

  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .bind(tokenHash, now)
    .first<UserRow>();
  if (!row) return null;
  return { user: row, tokenHash, authSource };
}

function isAdminRole(user: UserRow): boolean {
  return user.role === 'super_admin' || user.role === 'admin';
}

function sanitizeTeacherPayload(
  raw: Record<string, unknown>,
  fallbackId?: string
): {
  id: string;
  sortOrder: number;
  name: string;
  ini: string;
  subj: string;
  grp: string;
  exp: number | null;
  cat: string;
  home: string;
  classes: string;
  room: string;
  q: string;
  about: string;
  education: string;
  certificatesJson: string;
  photoUrl: string;
} | null {
  const rawId = typeof raw.id === 'string' ? raw.id.trim() : fallbackId || '';
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(rawId)) return null;
  const name = typeof raw.name === 'string' ? stripControlChars(raw.name).trim().slice(0, 140) : '';
  if (name.length < 2) return null;
  const sortOrder =
    typeof raw.order === 'number' && Number.isFinite(raw.order)
      ? Math.max(0, Math.min(100000, Math.round(raw.order)))
      : 0;
  const ini =
    typeof raw.ini === 'string' && raw.ini.trim()
      ? stripControlChars(raw.ini).trim().slice(0, 8)
      : computeInitials(name);
  const subj =
    typeof raw.subj === 'string' && raw.subj.trim()
      ? stripControlChars(raw.subj).trim().slice(0, 120)
      : 'sub.teacher';
  const grp = typeof raw.grp === 'string' ? stripControlChars(raw.grp).trim().slice(0, 40) : '';
  const exp =
    typeof raw.exp === 'number' && Number.isFinite(raw.exp)
      ? Math.max(0, Math.min(80, Math.round(raw.exp)))
      : null;
  const cat = typeof raw.cat === 'string' ? stripControlChars(raw.cat).trim().slice(0, 20) : '';
  const home = typeof raw.home === 'string' ? stripControlChars(raw.home).trim().slice(0, 16) : '';
  const classes = typeof raw.classes === 'string' ? stripControlChars(raw.classes).trim().slice(0, 300) : '';
  const room = typeof raw.room === 'string' ? stripControlChars(raw.room).trim().slice(0, 40) : '';
  const q = typeof raw.q === 'string' ? stripControlChars(raw.q).trim().slice(0, 300) : '';
  const about = typeof raw.about === 'string' ? stripControlChars(raw.about, true).trim().slice(0, 2000) : '';
  const education = typeof raw.education === 'string' ? stripControlChars(raw.education).trim().slice(0, 300) : '';
  const certificatesJson = JSON.stringify(sanitizeCertificates(raw.certificates));
  const photoUrl = normalizeSafeUrl(raw.photoUrl);

  return {
    id: rawId,
    sortOrder,
    name,
    ini,
    subj,
    grp,
    exp,
    cat,
    home,
    classes,
    room,
    q,
    about,
    education,
    certificatesJson,
    photoUrl,
  };
}

function mapTeacherRow(row: Record<string, unknown>) {
  let certificates: unknown[] = [];
  if (typeof row.certificates_json === 'string') {
    try {
      const parsed = JSON.parse(row.certificates_json);
      if (Array.isArray(parsed)) certificates = parsed;
    } catch {
      certificates = [];
    }
  }
  return {
    id: String(row.id || ''),
    order: typeof row.sort_order === 'number' ? row.sort_order : 0,
    name: String(row.name || ''),
    ini: String(row.ini || ''),
    subj: String(row.subj || 'sub.teacher'),
    grp: String(row.grp || ''),
    exp: typeof row.exp === 'number' ? row.exp : null,
    cat: String(row.cat || ''),
    home: String(row.home || ''),
    classes: String(row.classes || ''),
    room: String(row.room || ''),
    q: String(row.q || ''),
    about: String(row.about || ''),
    education: String(row.education || ''),
    certificates,
    photoUrl: String(row.photo_url || ''),
    updatedBy: typeof row.updated_by === 'string' ? row.updated_by : undefined,
    updatedAt: typeof row.updated_at === 'number' ? row.updated_at : undefined,
  };
}

function mapScheduleRow(row: Record<string, unknown>) {
  let times: string[] = [];
  let days: Record<string, string[]> = {};
  try {
    const parsedTimes = JSON.parse(String(row.times_json || '[]'));
    if (Array.isArray(parsedTimes)) times = parsedTimes.map((x) => String(x || ''));
  } catch {
    times = [];
  }
  try {
    const parsedDays = JSON.parse(String(row.days_json || '{}'));
    if (parsedDays && typeof parsedDays === 'object') days = parsedDays as Record<string, string[]>;
  } catch {
    days = {};
  }
  return {
    classId: String(row.class_id || ''),
    shift: row.shift === '2' ? '2' : '1',
    times,
    days,
    note: String(row.note || ''),
    isPersisted: true,
    updatedBy: typeof row.updated_by === 'string' ? row.updated_by : undefined,
    updatedAt: typeof row.updated_at === 'number' ? row.updated_at : undefined,
  };
}

function mapNewsRow(row: Record<string, unknown>) {
  return {
    id: String(row.id || ''),
    title: String(row.title || ''),
    summary: String(row.summary || ''),
    content: String(row.content || ''),
    category: String(row.category || 'announcement'),
    imageUrl: String(row.image_url || ''),
    pinned: Boolean(row.pinned),
    authorName: String(row.author_name || '25-maktab'),
    createdBy: String(row.created_by || ''),
    createdAtMillis: typeof row.created_at === 'number' ? row.created_at : Date.now(),
    updatedAt: typeof row.updated_at === 'number' ? row.updated_at : undefined,
  };
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTashkentTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function resolveLangLabel(lang: string): string {
  if (lang === 'ru') return 'Русский (RU)';
  if (lang === 'en') return 'English (EN)';
  return "O'zbekcha (UZ)";
}

function resolveTelegramUrl(envBase: string | undefined, botToken: string): string {
  const customBase = (envBase || '').trim();
  if (customBase) {
    try {
      const parsed = new URL(customBase);
      if (parsed.protocol === 'https:' && parsed.hostname) {
        const cleanBase = parsed.pathname.replace(/\/+$/, '');
        return `https://${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}${cleanBase}/bot${botToken}/sendMessage`;
      }
    } catch {
      // fall back to official Telegram endpoint
    }
  }
  return `https://api.telegram.org/bot${botToken}/sendMessage`;
}

export async function handleD1ApiRequest(
  request: Request,
  env: D1RuntimeEnv
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!env.DB) {
    return jsonResponse(
      {
        ok: false,
        code: 'D1_NOT_BOUND',
        error: 'Cloudflare Settings → Bindings bo‘limida DB bog‘lanishini maktab25-db ga ulang.',
      },
      503
    );
  }

  const db = env.DB;
  await ensureD1Schema(db);

  // 1. Public portal data
  if (method === 'GET' && path === '/api/portal-data') {
    const [teachersRes, schedulesRes, newsRes] = await Promise.all([
      db.prepare('SELECT * FROM teachers ORDER BY sort_order ASC, name ASC').all(),
      db.prepare('SELECT * FROM schedules').all(),
      db.prepare('SELECT * FROM news ORDER BY pinned DESC, created_at DESC').all(),
    ]);

    return jsonResponse({
      ok: true,
      teachers: teachersRes.results.map(mapTeacherRow),
      persistedTeacherCount: teachersRes.results.length,
      schedules: schedulesRes.results.map(mapScheduleRow),
      news: newsRes.results.map(mapNewsRow),
    });
  }

  // 2. Auth status & session inspection
  if (method === 'GET' && path === '/api/auth/status') {
    const passcodeEnvConfigured = Boolean((env.ADMIN_PASSCODE || '').trim());
    const adminRow = await db
      .prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1")
      .first<{ id: string }>();
    const authCtx = await authenticateRequest(db, request);
    return jsonResponse({
      ok: true,
      dbReady: true,
      adminClaimed: Boolean(adminRow),
      passcodeEnvConfigured,
      user: authCtx ? toPublicUser(authCtx.user) : null,
    });
  }

  // 3. One-time first-run Super Admin claim (locked once claimed or when ADMIN_PASSCODE is set)
  if (method === 'POST' && path === '/api/auth/claim-admin') {
    if ((env.ADMIN_PASSCODE || '').trim()) {
      return jsonResponse(
        { ok: false, code: 'CLAIM_LOCKED', error: 'Serverda ADMIN_PASSCODE sozlangan. Shuning o‘zi bilan kiring.' },
        409
      );
    }
    const existingSuper = await db
      .prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1")
      .first<{ id: string }>();
    if (existingSuper) {
      return jsonResponse(
        { ok: false, code: 'ALREADY_CLAIMED', error: 'Super admin akkaunti allaqachon yaratilgan.' },
        409
      );
    }

    const bodyRes = await readJsonBody(request, 16384);
    if (!bodyRes.ok) return bodyRes.response;
    const rawPassword = typeof bodyRes.data.password === 'string' ? bodyRes.data.password : '';
    const rawEmail =
      typeof bodyRes.data.email === 'string' && bodyRes.data.email.trim()
        ? stripControlChars(bodyRes.data.email).trim().toLowerCase()
        : SUPER_ADMIN_EMAIL;

    if (rawPassword.length < 6 || rawPassword.length > 128) {
      return jsonResponse({ ok: false, code: 'INVALID_PASSWORD', error: 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak.' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 200) {
      return jsonResponse({ ok: false, code: 'INVALID_EMAIL', error: 'Email manzili noto‘g‘ri.' }, 400);
    }

    const passwordHash = await hashPassword(rawPassword);
    const now = Date.now();
    const userId = 'admin-super';

    const insertRes = await db
      .prepare(
        `INSERT INTO users (id, username, email, role, teacher_id, display_name, password_hash, must_change_password, created_by, created_at, updated_at)
         SELECT ?, ?, ?, 'super_admin', NULL, 'Admin', ?, 0, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'super_admin')`
      )
      .bind(userId, SUPER_ADMIN_USERNAME, rawEmail, passwordHash, userId, now, now)
      .run();

    const created = await db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
    if (!created || insertRes.success === false) {
      return jsonResponse({ ok: false, code: 'ALREADY_CLAIMED', error: 'Admin allaqachon yaratilgan.' }, 409);
    }

    const token = await createSessionForUser(db, created.id);
    return jsonResponse(
      { ok: true, token, user: toPublicUser(created) },
      200,
      { 'Set-Cookie': buildSessionCookieHeader(request, token, SESSION_MAX_AGE_SECONDS) }
    );
  }

  // 4. Login (super admin, delegated admin, or any of the 102 teachers)
  if (method === 'POST' && path === '/api/auth/login') {
    const bodyRes = await readJsonBody(request, 16384);
    if (!bodyRes.ok) return bodyRes.response;
    const rawIdentifier = typeof bodyRes.data.identifier === 'string' ? bodyRes.data.identifier : '';
    const rawPassword = typeof bodyRes.data.password === 'string' ? bodyRes.data.password : '';
    if (!rawIdentifier.trim() || !rawPassword) {
      return jsonResponse({ ok: false, code: 'MISSING_FIELDS', error: 'Login va parolni kiriting.' }, 400);
    }

    const { username, email } = normalizeIdentifier(rawIdentifier);
    if (!username && !email) {
      return jsonResponse({ ok: false, code: 'INVALID_CREDENTIALS', error: 'Login yoki parol noto‘g‘ri.' }, 401);
    }

    // Env ADMIN_PASSCODE override for super admin
    const envPasscode = (env.ADMIN_PASSCODE || '').trim();
    const isSuperLogin = username === SUPER_ADMIN_USERNAME || email === SUPER_ADMIN_EMAIL;
    if (envPasscode && isSuperLogin && timingSafeEqualStrings(rawPassword, envPasscode)) {
      let superUser = await db
        .prepare("SELECT * FROM users WHERE role = 'super_admin' LIMIT 1")
        .first<UserRow>();
      if (!superUser) {
        const now = Date.now();
        const passwordHash = await hashPassword(envPasscode);
        await db
          .prepare(
            `INSERT INTO users (id, username, email, role, teacher_id, display_name, password_hash, must_change_password, created_by, created_at, updated_at)
             VALUES (?, ?, ?, 'super_admin', NULL, 'Admin', ?, 0, 'env', ?, ?)`
          )
          .bind('admin-super', SUPER_ADMIN_USERNAME, SUPER_ADMIN_EMAIL, passwordHash, now, now)
          .run();
        superUser = await db.prepare('SELECT * FROM users WHERE id = ?').bind('admin-super').first<UserRow>();
      }
      if (superUser) {
        const token = await createSessionForUser(db, superUser.id);
        return jsonResponse(
          { ok: true, token, user: toPublicUser(superUser) },
          200,
          { 'Set-Cookie': buildSessionCookieHeader(request, token, SESSION_MAX_AGE_SECONDS) }
        );
      }
    }

    const userRow = await db
      .prepare('SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1')
      .bind(username, email)
      .first<UserRow>();

    if (!userRow) {
      return jsonResponse({ ok: false, code: 'INVALID_CREDENTIALS', error: 'Login yoki parol noto‘g‘ri.' }, 401);
    }

    let valid = await verifyPassword(rawPassword, userRow.password_hash);
    if (!valid && userRow.role === 'teacher') {
      const lowered = rawPassword.trim().toLowerCase();
      if (lowered && lowered !== rawPassword) {
        valid = await verifyPassword(lowered, userRow.password_hash);
      }
    }

    if (!valid) {
      return jsonResponse({ ok: false, code: 'INVALID_CREDENTIALS', error: 'Login yoki parol noto‘g‘ri.' }, 401);
    }

    const token = await createSessionForUser(db, userRow.id);
    return jsonResponse(
      { ok: true, token, user: toPublicUser(userRow) },
      200,
      { 'Set-Cookie': buildSessionCookieHeader(request, token, SESSION_MAX_AGE_SECONDS) }
    );
  }

  // 5. Logout
  if (method === 'POST' && path === '/api/auth/logout') {
    const authCtx = await authenticateRequest(db, request);
    if (authCtx) {
      if (!isSafeCookieMutationRequest(request, authCtx.authSource)) {
        return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat etilmagan so‘rov.' }, 403);
      }
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(authCtx.tokenHash).run();
    }
    return jsonResponse(
      { ok: true },
      200,
      { 'Set-Cookie': buildSessionCookieHeader(request, '', 0) }
    );
  }

  // 6. Change own password (admin or teacher)
  if (method === 'POST' && path === '/api/auth/change-password') {
    const authCtx = await authenticateRequest(db, request);
    if (!authCtx) {
      return jsonResponse({ ok: false, code: 'UNAUTHORIZED', error: 'Avval tizimga kiring.' }, 401);
    }
    if (!isSafeCookieMutationRequest(request, authCtx.authSource)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat etilmagan so‘rov.' }, 403);
    }
    const bodyRes = await readJsonBody(request, 16384);
    if (!bodyRes.ok) return bodyRes.response;
    const newPass = typeof bodyRes.data.newPassword === 'string' ? bodyRes.data.newPassword : '';
    if (newPass.length < 6 || newPass.length > 128) {
      return jsonResponse({ ok: false, code: 'INVALID_PASSWORD', error: 'Yangi parol kamida 6 ta belgidan iborat bo‘lishi kerak.' }, 400);
    }
    const passwordHash = await hashPassword(newPass);
    await db
      .prepare('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?')
      .bind(passwordHash, Date.now(), authCtx.user.id)
      .run();
    return jsonResponse({ ok: true });
  }

  // 7. Public Admissions Submit (stores in D1 + sends Telegram if configured)
  if (method === 'POST' && path === '/api/admissions') {
    const bodyRes = await readJsonBody(request, 16384);
    if (!bodyRes.ok) return bodyRes.response;
    const record = bodyRes.data;
    if (
      typeof record.name !== 'string' ||
      typeof record.phone !== 'string' ||
      typeof record.cls !== 'string' ||
      (record.msg !== undefined && typeof record.msg !== 'string') ||
      (record.lang !== undefined && typeof record.lang !== 'string') ||
      (record.refId !== undefined && typeof record.refId !== 'string')
    ) {
      return jsonResponse({ ok: false, code: 'INVALID_FIELDS', error: 'Maydonlar matn ko‘rinishida bo‘lishi kerak.' }, 400);
    }

    const name = stripControlChars(record.name).trim();
    const phone = stripControlChars(record.phone).trim();
    const cls = record.cls.trim();
    const msg = record.msg ? stripControlChars(record.msg, true).trim() : '';
    const lang = record.lang && ['uz', 'ru', 'en'].includes(record.lang) ? record.lang : 'uz';
    const rawRefId = typeof record.refId === 'string' ? record.refId.trim() : '';

    if (name.length < 3 || name.length > 140) {
      return jsonResponse({ ok: false, code: 'INVALID_NAME', error: "O'quvchining ism-sharifini to'liq kiriting (3–140 belgi)." }, 400);
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (phone.length > 32 || phoneDigits.length < 9 || phoneDigits.length > 18) {
      return jsonResponse({ ok: false, code: 'INVALID_PHONE', error: 'Telefon raqamini to‘g‘ri kiriting.' }, 400);
    }
    if (!/^([1-9]|1[01])$/.test(cls)) {
      return jsonResponse({ ok: false, code: 'INVALID_CLASS', error: 'Sinfni to‘g‘ri tanlang (1–11).' }, 400);
    }
    if (msg.length > 1000) {
      return jsonResponse({ ok: false, code: 'INVALID_MSG', error: 'Izoh 1000 ta belgidan oshmasligi kerak.' }, 400);
    }

    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const refId = /^ZM-2026-\d{4}$/.test(rawRefId) ? rawRefId : `ZM-2026-${1000 + (arr[0] % 9000)}`;

    let telegramSent = false;
    const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
    const chatId = (env.TELEGRAM_CHAT_ID || '-5421324736').trim();

    if (botToken && botToken !== 'MY_TELEGRAM_BOT_TOKEN' && chatId && chatId !== 'MY_TELEGRAM_CHAT_ID') {
      const submittedAt = formatTashkentTime(new Date());
      const lines = [
        `🎓 <b>Yangi qabul arizasi — 25-sonli maktab</b>`,
        ``,
        `🆔 <b>Ariza raqami:</b> <code>${escapeHtml(refId)}</code>`,
        `👤 <b>O‘quvchi F.I.Sh.:</b> ${escapeHtml(name)}`,
        `📞 <b>Telefon raqami:</b> ${escapeHtml(phone)}`,
        `🏫 <b>Sinf:</b> ${escapeHtml(cls)}-sinf`,
        `💬 <b>Izoh:</b> ${msg ? escapeHtml(msg) : '<i>Kiritilmagan</i>'}`,
        `🌐 <b>Sayt tili:</b> ${escapeHtml(resolveLangLabel(lang))}`,
        `🕒 <b>Vaqt (Toshkent):</b> ${escapeHtml(submittedAt)}`,
      ];
      try {
        const endpoint = resolveTelegramUrl(env.TELEGRAM_API_BASE, botToken);
        const tgRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: lines.join('\n'),
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });
        const parsed = (await tgRes.json().catch(() => null)) as { ok?: boolean } | null;
        if (tgRes.ok && parsed?.ok) {
          telegramSent = true;
        }
      } catch {
        telegramSent = false;
      }
    }

    await db
      .prepare(
        `INSERT OR REPLACE INTO admissions (id, name, phone, cls, msg, lang, status, telegram_sent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'new', ?, ?)`
      )
      .bind(refId, name, phone, cls, msg, lang, telegramSent ? 1 : 0, Date.now())
      .run();

    return jsonResponse({ ok: true, refId, telegramSent });
  }

  // Protected routes below require a valid Bearer or HttpOnly cookie session
  const authCtx = await authenticateRequest(db, request);
  if (!authCtx) {
    return jsonResponse({ ok: false, code: 'UNAUTHORIZED', error: 'Avtorizatsiya talab qilinadi.' }, 401);
  }
  if (!isSafeCookieMutationRequest(request, authCtx.authSource)) {
    return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat etilmagan so‘rov.' }, 403);
  }
  const actor = authCtx.user;

  // 8. Admin Overview (admissions, delegated admins, teacher accounts)
  if (method === 'GET' && path === '/api/admin/overview') {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }

    const [admRes, adminsRes, teacherAccRes] = await Promise.all([
      db.prepare('SELECT * FROM admissions ORDER BY created_at DESC LIMIT 250').all(),
      db
        .prepare("SELECT id, username, email, role, display_name, created_by, created_at FROM users WHERE role = 'admin' ORDER BY created_at DESC")
        .all(),
      db
        .prepare("SELECT id, username, email, teacher_id, created_by, created_at FROM users WHERE role = 'teacher'")
        .all(),
    ]);

    return jsonResponse({
      ok: true,
      admissions: admRes.results.map((r) => ({
        id: String(r.id || ''),
        name: String(r.name || ''),
        phone: String(r.phone || ''),
        cls: String(r.cls || ''),
        msg: String(r.msg || ''),
        lang: r.lang === 'ru' || r.lang === 'en' ? r.lang : 'uz',
        status: r.status === 'contacted' || r.status === 'accepted' ? r.status : 'new',
        telegramSent: Boolean(r.telegram_sent),
        createdAt: typeof r.created_at === 'number' ? r.created_at : Date.now(),
      })),
      admins: adminsRes.results.map((r) => ({
        uid: String(r.id || ''),
        email: String(r.email || ''),
        addedBy: String(r.created_by || ''),
        createdAt: typeof r.created_at === 'number' ? r.created_at : Date.now(),
      })),
      teacherAccounts: teacherAccRes.results
        .filter((r) => typeof r.teacher_id === 'string' && r.teacher_id)
        .map((r) => ({
          uid: String(r.id || ''),
          teacherId: String(r.teacher_id || ''),
          username: String(r.username || ''),
          authEmail: String(r.email || ''),
          createdBy: String(r.created_by || ''),
          createdAt: typeof r.created_at === 'number' ? r.created_at : Date.now(),
        })),
    });
  }

  // 9. Save Teacher (admin any, teacher only self with locked name/home/order)
  if (method === 'POST' && path === '/api/teachers') {
    const bodyRes = await readJsonBody(request, 1024 * 1024);
    if (!bodyRes.ok) return bodyRes.response;

    const rawTeacher =
      bodyRes.data.teacher && typeof bodyRes.data.teacher === 'object'
        ? (bodyRes.data.teacher as Record<string, unknown>)
        : bodyRes.data;
    const clean = sanitizeTeacherPayload(rawTeacher);
    if (!clean) {
      return jsonResponse({ ok: false, code: 'INVALID_TEACHER', error: 'O‘qituvchi ma’lumotlari noto‘g‘ri.' }, 400);
    }

    if (!isAdminRole(actor)) {
      if (actor.role !== 'teacher' || actor.teacher_id !== clean.id) {
        return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Faqat o‘z profilingizni tahrirlashingiz mumkin.' }, 403);
      }
      const existing = await db.prepare('SELECT name, home, sort_order FROM teachers WHERE id = ?').bind(clean.id).first<{
        name: string;
        home: string;
        sort_order: number;
      }>();
      if (existing) {
        clean.name = existing.name;
        clean.home = existing.home;
        clean.sortOrder = existing.sort_order;
        clean.ini = computeInitials(existing.name);
      }
    }

    const now = Date.now();
    const prevOwnerId =
      isAdminRole(actor) && typeof bodyRes.data.previousHomeroomOwnerId === 'string'
        ? bodyRes.data.previousHomeroomOwnerId.trim()
        : '';

    const upsertStmt = db
      .prepare(
        `INSERT INTO teachers (
          id, sort_order, name, ini, subj, grp, exp, cat, home, classes, room, q, about, education, certificates_json, photo_url, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          sort_order = excluded.sort_order,
          name = excluded.name,
          ini = excluded.ini,
          subj = excluded.subj,
          grp = excluded.grp,
          exp = excluded.exp,
          cat = excluded.cat,
          home = excluded.home,
          classes = excluded.classes,
          room = excluded.room,
          q = excluded.q,
          about = excluded.about,
          education = excluded.education,
          certificates_json = excluded.certificates_json,
          photo_url = excluded.photo_url,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at`
      )
      .bind(
        clean.id,
        clean.sortOrder,
        clean.name,
        clean.ini,
        clean.subj,
        clean.grp,
        clean.exp,
        clean.cat,
        clean.home,
        clean.classes,
        clean.room,
        clean.q,
        clean.about,
        clean.education,
        clean.certificatesJson,
        clean.photoUrl,
        actor.id,
        now
      );

    if (prevOwnerId && prevOwnerId !== clean.id && /^[a-zA-Z0-9_-]{1,64}$/.test(prevOwnerId)) {
      await db.batch([
        db.prepare("UPDATE teachers SET home = '', updated_by = ?, updated_at = ? WHERE id = ?").bind(actor.id, now, prevOwnerId),
        upsertStmt,
      ]);
    } else {
      await upsertStmt.run();
    }

    return jsonResponse({ ok: true });
  }

  // 10. Seed missing baseline teachers (Admin only)
  if (method === 'POST' && path === '/api/teachers/seed') {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const bodyRes = await readJsonBody(request, 2 * 1024 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const rawList = Array.isArray(bodyRes.data.teachers) ? bodyRes.data.teachers : [];
    const now = Date.now();
    const stmts = [];
    for (const item of rawList.slice(0, 200)) {
      if (!item || typeof item !== 'object') continue;
      const clean = sanitizeTeacherPayload(item as Record<string, unknown>);
      if (!clean) continue;
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO teachers (
              id, sort_order, name, ini, subj, grp, exp, cat, home, classes, room, q, about, education, certificates_json, photo_url, updated_by, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            clean.id,
            clean.sortOrder,
            clean.name,
            clean.ini,
            clean.subj,
            clean.grp,
            clean.exp,
            clean.cat,
            clean.home,
            clean.classes,
            clean.room,
            clean.q,
            clean.about,
            clean.education,
            clean.certificatesJson,
            clean.photoUrl,
            actor.id,
            now
          )
      );
    }
    for (let i = 0; i < stmts.length; i += 25) {
      await db.batch(stmts.slice(i, i + 25));
    }
    return jsonResponse({ ok: true, count: stmts.length });
  }

  // 11. Delete teacher (Admin only)
  if (method === 'DELETE' && path.startsWith('/api/teachers/')) {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const id = decodeURIComponent(path.slice('/api/teachers/'.length)).trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      return jsonResponse({ ok: false, code: 'INVALID_ID', error: 'ID noto‘g‘ri.' }, 400);
    }
    await db.prepare('DELETE FROM teachers WHERE id = ?').bind(id).run();
    return jsonResponse({ ok: true });
  }

  // 12. Save / Delete Schedule (Admin OR any signed-in teacher)
  if (path.startsWith('/api/schedules/') && (method === 'PUT' || method === 'DELETE')) {
    const classId = decodeURIComponent(path.slice('/api/schedules/'.length)).trim();
    if (!/^[a-zA-Z0-9_-]{2,16}$/.test(classId)) {
      return jsonResponse({ ok: false, code: 'INVALID_CLASS', error: 'Sinf ID noto‘g‘ri.' }, 400);
    }
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM schedules WHERE class_id = ?').bind(classId).run();
      return jsonResponse({ ok: true });
    }

    const bodyRes = await readJsonBody(request, 64 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const shift = bodyRes.data.shift === '2' ? '2' : '1';
    const fallbackTimes = ['08:30', '09:25', '10:30', '11:25', '13:00', '13:55'];
    const rawTimes = Array.isArray(bodyRes.data.times) ? bodyRes.data.times.slice(0, 8) : fallbackTimes;
    const times = rawTimes.map((item, idx) =>
      typeof item === 'string' && item.trim()
        ? stripControlChars(item).trim().slice(0, 20)
        : fallbackTimes[idx] || `${idx + 1}-dars`
    );
    if (times.length === 0) {
      return jsonResponse({ ok: false, code: 'INVALID_TIMES', error: 'Dars vaqtlari bo‘sh bo‘lmasligi kerak.' }, 400);
    }
    const rawDays =
      bodyRes.data.days && typeof bodyRes.data.days === 'object'
        ? (bodyRes.data.days as Record<string, unknown>)
        : {};
    const days: Record<string, string[]> = {};
    for (const key of ['du', 'se', 'ch', 'pa', 'ju', 'sh']) {
      const list = Array.isArray(rawDays[key]) ? (rawDays[key] as unknown[]) : [];
      days[key] = Array.from({ length: times.length }, (_, idx) =>
        typeof list[idx] === 'string' ? stripControlChars(String(list[idx])).trim().slice(0, 80) : ''
      );
    }
    const note = typeof bodyRes.data.note === 'string' ? stripControlChars(bodyRes.data.note, true).trim().slice(0, 300) : '';

    await db
      .prepare(
        `INSERT INTO schedules (class_id, shift, times_json, days_json, note, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(class_id) DO UPDATE SET
           shift = excluded.shift,
           times_json = excluded.times_json,
           days_json = excluded.days_json,
           note = excluded.note,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(classId, shift, JSON.stringify(times), JSON.stringify(days), note, actor.id, Date.now())
      .run();

    return jsonResponse({ ok: true });
  }

  // 13. News Create/Update/Delete (Admin only)
  if (method === 'POST' && path === '/api/news') {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const bodyRes = await readJsonBody(request, 256 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const id = typeof bodyRes.data.id === 'string' ? bodyRes.data.id.trim() : '';
    const title = typeof bodyRes.data.title === 'string' ? stripControlChars(bodyRes.data.title).trim().slice(0, 200) : '';
    const content = typeof bodyRes.data.content === 'string' ? stripControlChars(bodyRes.data.content, true).trim().slice(0, 4000) : '';
    const summaryRaw = typeof bodyRes.data.summary === 'string' ? stripControlChars(bodyRes.data.summary).trim() : '';
    const summary = (summaryRaw || content.slice(0, 220)).slice(0, 400);
    const category =
      typeof bodyRes.data.category === 'string' && ['announcement', 'event', 'achievement', 'urgent'].includes(bodyRes.data.category)
        ? bodyRes.data.category
        : 'announcement';
    const imgRaw = normalizeSafeUrl(bodyRes.data.imageUrl);
    const imageUrl = imgRaw === 'none' ? '' : imgRaw;
    const pinned = bodyRes.data.pinned ? 1 : 0;
    const authorName =
      typeof bodyRes.data.authorName === 'string' && bodyRes.data.authorName.trim()
        ? stripControlChars(bodyRes.data.authorName).trim().slice(0, 140)
        : '25-maktab';

    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || title.length < 3 || content.length < 5) {
      return jsonResponse({ ok: false, code: 'INVALID_NEWS', error: 'Yangilik maydonlari to‘liq emas.' }, 400);
    }

    const now = Date.now();
    await db
      .prepare(
        `INSERT INTO news (id, title, summary, content, category, image_url, pinned, author_name, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           summary = excluded.summary,
           content = excluded.content,
           category = excluded.category,
           image_url = excluded.image_url,
           pinned = excluded.pinned,
           author_name = excluded.author_name,
           updated_at = excluded.updated_at`
      )
      .bind(id, title, summary, content, category, imageUrl, pinned, authorName, actor.id, now, now)
      .run();

    return jsonResponse({ ok: true });
  }

  if (method === 'DELETE' && path.startsWith('/api/news/')) {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const id = decodeURIComponent(path.slice('/api/news/'.length)).trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      return jsonResponse({ ok: false, code: 'INVALID_ID', error: 'ID noto‘g‘ri.' }, 400);
    }
    await db.prepare('DELETE FROM news WHERE id = ?').bind(id).run();
    return jsonResponse({ ok: true });
  }

  // 14. Admissions Status / Delete (Admin only)
  if (path.startsWith('/api/admissions/') && (method === 'PATCH' || method === 'DELETE')) {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const id = decodeURIComponent(path.slice('/api/admissions/'.length)).trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      return jsonResponse({ ok: false, code: 'INVALID_ID', error: 'ID noto‘g‘ri.' }, 400);
    }
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM admissions WHERE id = ?').bind(id).run();
      return jsonResponse({ ok: true });
    }
    const bodyRes = await readJsonBody(request, 8192);
    if (!bodyRes.ok) return bodyRes.response;
    const status = bodyRes.data.status;
    if (status !== 'new' && status !== 'contacted' && status !== 'accepted') {
      return jsonResponse({ ok: false, code: 'INVALID_STATUS', error: 'Holat noto‘g‘ri.' }, 400);
    }
    await db.prepare('UPDATE admissions SET status = ? WHERE id = ?').bind(status, id).run();
    return jsonResponse({ ok: true });
  }

  // 15. Provision teacher accounts (single or small chunk <= 8 per request for Workers CPU budget)
  if (method === 'POST' && (path === '/api/teacher-accounts' || path === '/api/teacher-accounts/bulk')) {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const bodyRes = await readJsonBody(request, 512 * 1024);
    if (!bodyRes.ok) return bodyRes.response;

    const rawItems =
      path === '/api/teacher-accounts/bulk' && Array.isArray(bodyRes.data.items)
        ? bodyRes.data.items.slice(0, 8)
        : [bodyRes.data];

    const now = Date.now();
    const created: Array<{ uid: string; teacherId: string; username: string; authEmail: string; createdBy: string }> = [];

    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      const rawTeacher =
        item.teacher && typeof item.teacher === 'object'
          ? (item.teacher as Record<string, unknown>)
          : null;
      const teacherId =
        typeof item.teacherId === 'string'
          ? item.teacherId.trim()
          : rawTeacher && typeof rawTeacher.id === 'string'
            ? rawTeacher.id.trim()
            : '';
      const rawUsername = typeof item.username === 'string' ? item.username.trim().toLowerCase() : '';
      const password = typeof item.password === 'string' ? item.password : '';

      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(teacherId) || !rawUsername || password.length < 6 || password.length > 128) {
        return jsonResponse({ ok: false, code: 'INVALID_TEACHER_ACCOUNT', error: 'O‘qituvchi login ma’lumotlari noto‘g‘ri.' }, 400);
      }

      const username = transliterateAndSlugify(rawUsername).slice(0, 140);
      const authEmail = `${username}@${TEACHER_AUTH_DOMAIN}`;
      const userId = `u-${teacherId}`;
      const passwordHash = await hashPassword(password);
      const displayName = rawTeacher && typeof rawTeacher.name === 'string' ? stripControlChars(rawTeacher.name).trim().slice(0, 140) : username;

      const stmts = [
        db
          .prepare(
            `INSERT INTO users (id, username, email, role, teacher_id, display_name, password_hash, must_change_password, created_by, created_at, updated_at)
             VALUES (?, ?, ?, 'teacher', ?, ?, ?, 1, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               username = excluded.username,
               email = excluded.email,
               display_name = excluded.display_name,
               password_hash = excluded.password_hash,
               must_change_password = 1,
               updated_at = excluded.updated_at`
          )
          .bind(userId, username, authEmail, teacherId, displayName, passwordHash, actor.id, now, now),
      ];

      if (rawTeacher) {
        const cleanTeacher = sanitizeTeacherPayload(rawTeacher, teacherId);
        if (cleanTeacher) {
          stmts.push(
            db
              .prepare(
                `INSERT OR IGNORE INTO teachers (
                  id, sort_order, name, ini, subj, grp, exp, cat, home, classes, room, q, about, education, certificates_json, photo_url, updated_by, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .bind(
                cleanTeacher.id,
                cleanTeacher.sortOrder,
                cleanTeacher.name,
                cleanTeacher.ini,
                cleanTeacher.subj,
                cleanTeacher.grp,
                cleanTeacher.exp,
                cleanTeacher.cat,
                cleanTeacher.home,
                cleanTeacher.classes,
                cleanTeacher.room,
                cleanTeacher.q,
                cleanTeacher.about,
                cleanTeacher.education,
                cleanTeacher.certificatesJson,
                cleanTeacher.photoUrl,
                actor.id,
                now
              )
          );
        }
      }

      await db.batch(stmts);
      created.push({
        uid: userId,
        teacherId,
        username,
        authEmail,
        createdBy: actor.id,
      });
    }

    return jsonResponse({ ok: true, accounts: created });
  }

  if (method === 'DELETE' && path.startsWith('/api/teacher-accounts/')) {
    if (!isAdminRole(actor)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const uid = decodeURIComponent(path.slice('/api/teacher-accounts/'.length)).trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(uid)) {
      return jsonResponse({ ok: false, code: 'INVALID_ID', error: 'ID noto‘g‘ri.' }, 400);
    }
    await db.prepare("DELETE FROM users WHERE id = ? AND role = 'teacher'").bind(uid).run();
    return jsonResponse({ ok: true });
  }

  // 16. Delegated Admins (Super Admin only)
  if (method === 'POST' && path === '/api/admins') {
    if (actor.role !== 'super_admin') {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Faqat bosh admin yangi admin qo‘sha oladi.' }, 403);
    }
    const bodyRes = await readJsonBody(request, 16384);
    if (!bodyRes.ok) return bodyRes.response;
    const email = typeof bodyRes.data.email === 'string' ? stripControlChars(bodyRes.data.email).trim().toLowerCase() : '';
    const password = typeof bodyRes.data.password === 'string' ? bodyRes.data.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      return jsonResponse({ ok: false, code: 'INVALID_EMAIL', error: 'Email noto‘g‘ri.' }, 400);
    }
    if (email === SUPER_ADMIN_EMAIL) {
      return jsonResponse({ ok: false, code: 'INVALID_EMAIL', error: 'Asosiy admin allaqachon faol.' }, 400);
    }
    if (password.length < 6 || password.length > 128) {
      return jsonResponse({ ok: false, code: 'INVALID_PASSWORD', error: 'Parol kamida 6 ta belgi bo‘lsin.' }, 400);
    }
    const now = Date.now();
    const uid = `adm-${(await sha256Hex(email)).slice(0, 12)}`;
    const username = email.split('@')[0].replace(/[^a-z0-9-]+/g, '-').slice(0, 60) || uid;
    const passwordHash = await hashPassword(password);

    await db
      .prepare(
        `INSERT INTO users (id, username, email, role, teacher_id, display_name, password_hash, must_change_password, created_by, created_at, updated_at)
         VALUES (?, ?, ?, 'admin', NULL, ?, ?, 0, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           role = 'admin',
           password_hash = excluded.password_hash,
           updated_at = excluded.updated_at`
      )
      .bind(uid, username, email, email, passwordHash, actor.id, now, now)
      .run();

    return jsonResponse({ ok: true, admin: { uid, email, addedBy: actor.id } });
  }

  if (method === 'DELETE' && path.startsWith('/api/admins/')) {
    if (actor.role !== 'super_admin') {
      return jsonResponse({ ok: false, code: 'FORBIDDEN', error: 'Ruxsat yo‘q.' }, 403);
    }
    const uid = decodeURIComponent(path.slice('/api/admins/'.length)).trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(uid)) {
      return jsonResponse({ ok: false, code: 'INVALID_ID', error: 'ID noto‘g‘ri.' }, 400);
    }
    await db.prepare("DELETE FROM users WHERE id = ? AND role = 'admin'").bind(uid).run();
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ ok: false, code: 'NOT_FOUND', error: 'API yo‘li topilmadi.' }, 404);
}
