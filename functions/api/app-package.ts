interface PagesContext {
  request: Request;
  env: {
    ASSETS?: { fetch: (input: Request | string) => Promise<Response> };
  };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  let sizeBytes: number | null = null;
  let available = false;

  try {
    if (context.env.ASSETS) {
      const apkUrl = new URL('/25-maktab.apk', context.request.url);
      const headRes = await context.env.ASSETS.fetch(
        new Request(apkUrl.toString(), { method: 'HEAD' })
      );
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
