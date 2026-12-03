export async function onRequestGet(context) {
  const { params, env } = context;
  const id = String(params.id || '').trim();
  if (!id || !env.ADMIN_API_URL) {
    return new Response('Not found', { status: 404 });
  }

  const baseUrl = env.ADMIN_API_URL.replace(/\/+$/, '');
  const targetUrl = `${baseUrl}/api/public/photos/${encodeURIComponent(id)}`;

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) {
      return new Response('Not found', { status: 404 });
    }
    const headers = new Headers();
    headers.set('Content-Type', res.headers.get('Content-Type') || 'image/webp');
    headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(res.body, { status: 200, headers });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
