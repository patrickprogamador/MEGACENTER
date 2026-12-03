import { escapeAttr, fetchCatalogFromAdmin } from '../server/catalog.js';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const origin = url.origin;
  const catalog = await fetchCatalogFromAdmin(context.env);

  const urls = [`${origin}/`];
  for (const cat of catalog.categories || []) {
    urls.push(`${origin}/categoria/${encodeURIComponent(cat.slug)}`);
    for (const prod of cat.products || []) {
      urls.push(`${origin}/peca/${encodeURIComponent(prod.slug)}`);
    }
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${escapeAttr(u)}</loc></url>`).join('\n')}
</urlset>`;

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
