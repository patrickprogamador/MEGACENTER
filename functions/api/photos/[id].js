const RETRY_DELAY_MS = 120;

function buildErrorResponse(status) {
  return new Response(JSON.stringify({ ok: false }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'CDN-Cache-Control': 'no-store',
      'Cloudflare-CDN-Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

async function fetchUpstreamPhoto(targetUrl) {
  const res = await fetch(targetUrl, {
    method: 'GET',
    signal: AbortSignal.timeout(7000)
  });
  if (!res.ok) {
    return { ok: false, status: res.status };
  }
  const body = await res.arrayBuffer();
  if (!body.byteLength) {
    return { ok: false, status: 502 };
  }
  return {
    ok: true,
    status: 200,
    contentType: res.headers.get('Content-Type') || 'image/webp',
    body
  };
}

export async function onRequestGet(context) {
  const { params, env } = context;
  const id = String(params.id || '').trim();
  if (!id || !env.ADMIN_API_URL) {
    return buildErrorResponse(404);
  }

  const baseUrl = env.ADMIN_API_URL.replace(/\/+$/, '');
  const targetUrl = `${baseUrl}/api/public/photos/${encodeURIComponent(id)}`;
  let lastStatus = 502;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
    try {
      const result = await fetchUpstreamPhoto(targetUrl);
      if (result.ok) {
        const headers = new Headers();
        headers.set('Content-Type', result.contentType);
        headers.set('Content-Length', String(result.body.byteLength));
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(result.body, { status: 200, headers });
      }
      lastStatus = result.status;
    } catch {
      lastStatus = 502;
    }
  }

  return buildErrorResponse(lastStatus === 404 ? 404 : 502);
}
