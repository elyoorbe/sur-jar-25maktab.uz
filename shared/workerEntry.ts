import { D1RuntimeEnv, handleD1ApiRequest } from './d1Engine';

export interface WorkerAssetsBinding {
  fetch(input: Request | string): Promise<Response>;
}

export interface WorkerEnv extends D1RuntimeEnv {
  ASSETS: WorkerAssetsBinding;
}

const DEFAULT_PORTAL_URL = 'https://sur-jar-25maktab.uz/';

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function arrayBufferToBase64Wrapped(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/(.{76})/g, '$1\n');
}

function resolvePortalUrl(request: Request): string {
  try {
    const parsed = new URL(request.url);
    const host = parsed.host.trim();
    if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host)) {
      const isLocal =
        host.startsWith('localhost') ||
        host.startsWith('127.0.0.1') ||
        host.startsWith('[::1]');
      return `${isLocal ? 'http' : 'https'}://${host}/`;
    }
  } catch {
    // fallback to canonical domain
  }
  return DEFAULT_PORTAL_URL;
}

async function handleAppPackage(request: Request, env: WorkerEnv): Promise<Response> {
  let sizeBytes: number | null = null;
  let available = false;

  try {
    if (env.ASSETS) {
      const apkUrl = new URL('/25-maktab.apk', request.url);
      const headRes = await env.ASSETS.fetch(new Request(apkUrl.toString(), { method: 'HEAD' }));
      if (headRes.ok) {
        const lenHeader = headRes.headers.get('content-length');
        const parsedLen = lenHeader ? Number(lenHeader) : 0;
        if (Number.isFinite(parsedLen) && parsedLen >= 10240) {
          sizeBytes = parsedLen;
          available = true;
        } else {
          available = true;
        }
      }
    }
  } catch {
    // ignore asset inspection errors
  }

  return new Response(
    JSON.stringify({
      ok: true,
      available,
      filename: '25-maktab.apk',
      downloadUrl: available ? '/25-maktab.apk' : null,
      sizeBytes,
      iosProfileUrl: '/api/ios-profile',
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    }
  );
}

async function handleIosProfile(request: Request, env: WorkerEnv, method: string): Promise<Response> {
  const targetUrl = resolvePortalUrl(request);
  let iconBase64 = '';

  try {
    if (env.ASSETS) {
      const iconUrl = new URL('/apple-touch-icon.png', request.url);
      const res = await env.ASSETS.fetch(new Request(iconUrl.toString()));
      if (res.ok) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) {
          iconBase64 = arrayBufferToBase64Wrapped(buf);
        }
      }
    }
  } catch {
    // serve profile without icon if asset fetch fails
  }

  const profileUuid = crypto.randomUUID().toUpperCase();
  const clipUuid = crypto.randomUUID().toUpperCase();
  const safeUrl = escapeXml(targetUrl);
  const iconSection = iconBase64
    ? `      <key>Icon</key>\n      <data>\n${iconBase64}\n      </data>\n`
    : '';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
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

  return new Response(method === 'HEAD' ? null : xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-apple-aspen-config',
      'Content-Disposition': 'attachment; filename="25-maktab.mobileconfig"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    },
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if ((method === 'GET' || method === 'HEAD') && path === '/api/health') {
      return new Response(method === 'HEAD' ? null : JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-cache',
        },
      });
    }

    if ((method === 'GET' || method === 'HEAD') && path === '/api/app-package') {
      return handleAppPackage(request, env);
    }

    if (
      (method === 'GET' || method === 'HEAD') &&
      (path === '/api/ios-profile' || path === '/25-maktab.mobileconfig')
    ) {
      return handleIosProfile(request, env, method);
    }

    if ((method === 'GET' || method === 'HEAD') && path === '/downloads/25-maktab.apk') {
      const apkUrl = new URL('/25-maktab.apk', request.url);
      const assetRes = await env.ASSETS.fetch(new Request(apkUrl.toString(), { method }));
      if (!assetRes.ok) {
        return new Response(JSON.stringify({ ok: false, error: 'APK topilmadi.' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }
      const headers = new Headers(assetRes.headers);
      headers.set('Content-Type', 'application/vnd.android.package-archive');
      headers.set('Content-Disposition', 'attachment; filename="25-maktab.apk"');
      headers.set('X-Content-Type-Options', 'nosniff');
      return new Response(method === 'HEAD' ? null : assetRes.body, {
        status: assetRes.status,
        headers,
      });
    }

    if (path.startsWith('/api/')) {
      return handleD1ApiRequest(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
