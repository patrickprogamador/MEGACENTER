import { buildStructuredData, escapeAttr, fetchCatalogFromAdmin } from '../server/catalog.js';

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Skip static assets & API routes
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/robots.txt' ||
    url.pathname === '/sitemap.xml'
  ) {
    return next();
  }

  const isHtmlRoute =
    url.pathname === '/' ||
    url.pathname.startsWith('/categoria/') ||
    url.pathname.startsWith('/peca/');

  if (!isHtmlRoute) {
    return next();
  }

  const indexUrl = new URL('/', url.origin);
  const assetResponse = await env.ASSETS.fetch(new Request(indexUrl, { method: 'GET', headers: request.headers }));
  if (!assetResponse.ok) return assetResponse;

  const catalog = await fetchCatalogFromAdmin(env);
  const origin = url.origin;

  let pageTitle = 'Mega Center — Lojão Center em João Monlevade, MG';
  let pageDesc = 'Lojão Center. Para você, sua família e sua casa. Loja física em João Monlevade. Compre aqui ou faça uma visita.';
  let canonicalUrl = `${origin}/`;
  let ogImage = `${origin}/assets/img/logo-megacenter.webp`;
  let focusedCategory = null;
  let focusedProduct = null;

  if (url.pathname.startsWith('/categoria/')) {
    const slug = decodeURIComponent(url.pathname.replace(/^\/categoria\//, '').replace(/\/+$/, ''));
    focusedCategory = (catalog.categories || []).find((c) => c.slug === slug) || null;
    if (focusedCategory) {
      pageTitle = `${focusedCategory.name} — Mega Center em João Monlevade, MG`;
      pageDesc = `Peças de ${focusedCategory.name} na Mega Center. Compre aqui ou visite nossa loja em João Monlevade.`;
      canonicalUrl = `${origin}/categoria/${focusedCategory.slug}`;
    }
  } else if (url.pathname.startsWith('/peca/')) {
    const slug = decodeURIComponent(url.pathname.replace(/^\/peca\//, '').replace(/\/+$/, ''));
    for (const cat of catalog.categories || []) {
      const found = (cat.products || []).find((p) => p.slug === slug);
      if (found) {
        focusedProduct = { product: found, categoryName: cat.name };
        pageTitle = `${found.name} — Mega Center`;
        pageDesc = found.description || `${found.name} em ${cat.name}. Mega Center em João Monlevade, MG.`;
        canonicalUrl = `${origin}/peca/${found.slug}`;
        if (found.photos && found.photos.length) {
          ogImage = `${origin}/api/photos/${found.photos[0].id}`;
        }
        break;
      }
    }
  }

  const jsonLd = buildStructuredData(catalog, origin, focusedCategory, focusedProduct);

  let html = await assetResponse.text();
  html = html
    .replace(/__PAGE_TITLE__/g, escapeAttr(pageTitle))
    .replace(/__PAGE_DESC__/g, escapeAttr(pageDesc))
    .replace(/__CANONICAL_URL__/g, escapeAttr(canonicalUrl))
    .replace(/__OG_IMAGE__/g, escapeAttr(ogImage))
    .replace('__STRUCTURED_DATA__', jsonLd);

  const headers = new Headers(assetResponse.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=30, s-maxage=60');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );

  return new Response(html, { status: 200, headers });
}
