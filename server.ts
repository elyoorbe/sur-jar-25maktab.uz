import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  D1DatabaseLike,
  D1PreparedStatementLike,
  ensureD1Schema,
  handleD1ApiRequest,
} from './shared/d1Engine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Simple bounded sliding-window rate limiter per client IP
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const submissionBuckets = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  const timestamps = (submissionBuckets.get(ip) || []).filter((ts) => ts > cutoff);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    submissionBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  submissionBuckets.set(ip, timestamps);

  // Keep memory bounded if many distinct IPs appear
  if (submissionBuckets.size > 2000) {
    for (const [key, list] of submissionBuckets.entries()) {
      if (list.every((ts) => ts <= cutoff)) {
        submissionBuckets.delete(key);
      }
    }
  }
  return false;
}

function stripControlChars(input: string, allowNewlines = false): string {
  return allowNewlines
    ? input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : input.replace(/[\u0000-\u001F\u007F]/g, ' ');
}

type SqliteParam = null | number | bigint | string | Uint8Array;

function normalizeSqliteParam(val: unknown): SqliteParam {
  if (val === undefined || val === null) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number' || typeof val === 'bigint' || typeof val === 'string') {
    return val;
  }
  if (val instanceof Uint8Array) return val;
  return String(val);
}

function createSqliteD1Adapter(sqliteDb: DatabaseSync): D1DatabaseLike {
  const makeStmt = (sql: string, boundValues: SqliteParam[] = []): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values.map(normalizeSqliteParam));
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const stmt = sqliteDb.prepare(sql);
      const row = stmt.get(...boundValues) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) {
        return ((row[colName] as T) ?? null);
      }
      return row as T;
    },
    async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
      const stmt = sqliteDb.prepare(sql);
      const rows = stmt.all(...boundValues) as T[];
      return { results: rows };
    },
    async run(): Promise<{ success: boolean; meta?: Record<string, unknown> }> {
      const stmt = sqliteDb.prepare(sql);
      const info = stmt.run(...boundValues);
      return {
        success: true,
        meta: {
          changes: Number(info.changes),
          last_row_id: Number(info.lastInsertRowid),
        },
      };
    },
  });

  return {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]> {
      sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        const results: T[] = [];
        for (const stmt of statements) {
          results.push((await stmt.run()) as T);
        }
        sqliteDb.exec('COMMIT');
        return results;
      } catch (err) {
        try {
          sqliteDb.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    },
  };
}

function openLocalSqliteD1(): D1DatabaseLike {
  const dataDir = path.resolve(__dirname, '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'maktab25.sqlite');
  const sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return createSqliteD1Adapter(sqliteDb);
}

const MAX_EXPRESS_BODY_BYTES = 2 * 1024 * 1024 + 65536;

function readRawExpressBody(req: Request): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_EXPRESS_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function expressToWebRequest(req: Request): Promise<globalThis.Request> {
  const protocol = req.protocol === 'https' ? 'https' : 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  const fullUrl = `${protocol}://${host}${req.originalUrl}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      headers.set(key, value.join(', '));
    }
  }
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD') {
    return new globalThis.Request(fullUrl, { method, headers });
  }
  const rawBody = await readRawExpressBody(req);
  return new globalThis.Request(fullUrl, { method, headers, body: rawBody });
}

const DEFAULT_PUBLIC_PORTAL_URL = 'https://sur-jar-25maktab.uz/';

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveSafePortalUrl(req: Request): string {
  const rawHost = stripControlChars(req.get('host') || '').trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    const isLocal =
      rawHost.startsWith('localhost') ||
      rawHost.startsWith('127.0.0.1') ||
      rawHost.startsWith('[::1]');
    return `${isLocal ? 'http' : 'https'}://${rawHost}/`;
  }
  return DEFAULT_PUBLIC_PORTAL_URL;
}

function resolveAppleTouchIconBase64(): string {
  const candidates = [
    path.resolve(__dirname, 'public', 'apple-touch-icon.png'),
    path.resolve(__dirname, 'dist', 'apple-touch-icon.png'),
    path.resolve(__dirname, 'public', 'pwa-192x192.png'),
    path.resolve(__dirname, 'dist', 'pwa-192x192.png'),
  ];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const buf = fs.readFileSync(candidate);
      if (buf.length > 0) {
        return buf.toString('base64').replace(/(.{76})/g, '$1\n');
      }
    } catch {
      // try next candidate
    }
  }
  return '';
}

function buildIosWebClipProfile(targetUrl: string, iconBase64: string): string {
  const profileUuid = crypto.randomUUID().toUpperCase();
  const clipUuid = crypto.randomUUID().toUpperCase();
  const safeUrl = escapeXml(targetUrl);
  const iconSection = iconBase64
    ? `      <key>Icon</key>\n      <data>\n${iconBase64}\n      </data>\n`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>
${iconSection}      <key>IgnoreManifestScope</key>
      <false/>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>25-maktab</string>
      <key>PayloadDescription</key>
      <string>25-sonli maktab mobil ilovasi (Web Clip)</string>
      <key>PayloadDisplayName</key>
      <string>25-maktab</string>
      <key>PayloadIdentifier</key>
      <string>uz.maktab25.webclip.item</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>${clipUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${safeUrl}</string>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>25-sonli maktab rasmiy portali — iPhone va iPad bosh ekraniga ilova sifatida qo‘shish profili.</string>
  <key>PayloadDisplayName</key>
  <string>25-maktab</string>
  <key>PayloadIdentifier</key>
  <string>uz.maktab25.webclip.profile</string>
  <key>PayloadOrganization</key>
  <string>25-sonli maktab</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}

function resolveApkFile(): { filePath: string; sizeBytes: number } | null {
  const candidates = [
    path.resolve(__dirname, 'public', '25-maktab.apk'),
    path.resolve(__dirname, 'dist', '25-maktab.apk'),
  ];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const stat = fs.statSync(candidate);
      if (!stat.isFile() || stat.size < 10240) continue;
      const fd = fs.openSync(candidate, 'r');
      const header = Buffer.alloc(4);
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      // Real Android APK files are ZIP archives starting with PK\x03\x04
      if (header[0] === 0x50 && header[1] === 0x4b && header[2] === 0x03 && header[3] === 0x04) {
        return { filePath: candidate, sizeBytes: stat.size };
      }
    } catch {
      // ignore invalid candidate
    }
  }
  return null;
}

const D1_API_PREFIXES = [
  '/api/portal-data',
  '/api/auth/',
  '/api/admin/',
  '/api/admins',
  '/api/teachers',
  '/api/schedules/',
  '/api/news',
  '/api/admissions',
];

async function startServer() {
  const d1Db = openLocalSqliteD1();
  await ensureD1Schema(d1Db);

  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, db: 'sqlite-d1-local' });
  });

  app.get('/api/app-package', (_req: Request, res: Response) => {
    const apk = resolveApkFile();
    res.json({
      ok: true,
      available: Boolean(apk),
      filename: '25-maktab.apk',
      downloadUrl: apk ? '/25-maktab.apk' : null,
      sizeBytes: apk ? apk.sizeBytes : null,
      iosProfileUrl: '/25-maktab.mobileconfig',
    });
  });

  app.get(['/25-maktab.apk', '/downloads/25-maktab.apk'], (_req: Request, res: Response) => {
    const apk = resolveApkFile();
    if (!apk) {
      res.status(404).json({
        ok: false,
        code: 'APK_NOT_UPLOADED',
        error: "APK fayli hali serverga yuklanmagan. Hozircha saytdagi «Ilovani o'rnatish» orqali telefoningizga o'rnatishingiz mumkin.",
      });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="25-maktab.apk"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(apk.filePath);
  });

  app.get(['/25-maktab.mobileconfig', '/api/ios-profile'], (req: Request, res: Response) => {
    const targetUrl = resolveSafePortalUrl(req);
    const iconBase64 = resolveAppleTouchIconBase64();
    const xml = buildIosWebClipProfile(targetUrl, iconBase64);
    res.setHeader('Content-Type', 'application/x-apple-aspen-config');
    res.setHeader('Content-Disposition', 'attachment; filename="25-maktab.mobileconfig"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(xml);
  });

  app.use(async (req: Request, res: Response, next) => {
    const matchesD1 = D1_API_PREFIXES.some(
      (prefix) => req.path === prefix || req.path.startsWith(prefix)
    );
    if (!matchesD1) {
      next();
      return;
    }

    if (req.method.toUpperCase() === 'POST' && req.path === '/api/admissions') {
      const clientIp = req.ip || 'unknown';
      if (isRateLimited(clientIp)) {
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Juda ko‘p ariza yuborildi. Iltimos, birozdan keyin qayta urinib ko‘ring.',
        });
        return;
      }
    }

    try {
      const webReq = await expressToWebRequest(req);
      const apiRes = await handleD1ApiRequest(webReq, {
        DB: d1Db,
        ADMIN_PASSCODE: process.env.ADMIN_PASSCODE,
        TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
        TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID,
        TELEGRAM_API_BASE: process.env.TELEGRAM_API_BASE,
      });
      res.status(apiRes.status);
      const setCookies =
        typeof apiRes.headers.getSetCookie === 'function' ? apiRes.headers.getSetCookie() : [];
      apiRes.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'set-cookie') {
          res.setHeader(key, value);
        }
      });
      if (setCookies.length > 0) {
        res.setHeader('Set-Cookie', setCookies);
      }
      const text = await apiRes.text();
      res.send(text);
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        res.status(413).json({ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Ma’lumot hajmi juda katta.' });
        return;
      }
      console.error('D1 API error:', err);
      res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', error: 'Server xatoligi yuz berdi.' });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ ok: false, error: 'Not found' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

void startServer();
