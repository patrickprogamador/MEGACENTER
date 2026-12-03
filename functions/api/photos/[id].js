const RETRY_DELAYS_MS = [0, 300, 700];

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
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'image/*,*/*;q=0.8' }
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
  const { params, env, request, waitUntil } = context;
  const id = String(params.id || '').trim();
  if (!id || !env.ADMIN_API_URL) {
    return buildErrorResponse(404);
  }

  const reqUrl = new URL(request.url);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(`${reqUrl.origin}/api/photos/${encodeURIComponent(id)}`, { method: 'GET' });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached && cached.status === 200) {
      return cached;
    }
  }

  const baseUrl = env.ADMIN_API_URL.replace(/\/+$/, '');
  const targetUrl = `${baseUrl}/api/public/photos/${encodeURIComponent(id)}`;
  let lastStatus = 502;

  for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt += 1) {
    if (RETRY_DELAYS_MS[attempt] > 0) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
    try {
      const result = await fetchUpstreamPhoto(targetUrl);
      if (result.ok) {
        const headers = new Headers();
        headers.set('Content-Type', result.contentType);
        headers.set('Content-Length', String(result.body.byteLength));
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        headers.set('X-Content-Type-Options', 'nosniff');
        const response = new Response(result.body, { status: 200, headers });
        if (cache && typeof waitUntil === 'function') {
          waitUntil(cache.put(cacheKey, response.clone()));
        }
        return response;
      }
      lastStatus = result.status;
    } catch {
      lastStatus = 502;
    }
  }

  return buildErrorResponse(lastStatus === 404 ? 404 : 502);
}
