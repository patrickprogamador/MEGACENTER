export async function fetchCatalogFromAdmin(env) {
  if (!env.ADMIN_API_URL) {
    return { shippingEnabled: true, maxItemQty: 10, categories: [] };
  }
  const baseUrl = env.ADMIN_API_URL.replace(/\/+$/, '');
  const targetUrl = `${baseUrl}/api/public/catalog`;

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(targetUrl, { method: 'GET' });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return await cached.json();
    }
  }

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) {
      return { shippingEnabled: true, maxItemQty: 10, categories: [] };
    }
    const text = await res.text();
    if (cache) {
      const toCache = new Response(text, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=30, s-maxage=60'
        }
      });
      await cache.put(cacheKey, toCache);
    }
    return JSON.parse(text);
  } catch {
    return { shippingEnabled: true, maxItemQty: 10, categories: [] };
  }
}

export function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildStructuredData(catalog, origin, focusedCategory, focusedProduct) {
  const storeLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${origin}/#store`,
    name: 'Mega Center',
    alternateName: 'Lojão Center',
    description: 'Lojão Center. Para você, sua família e sua casa. Loja física em João Monlevade.',
    url: `${origin}/`,
    image: `${origin}/assets/img/logo-megacenter.webp`,
    telephone: '+55 31 3852-6503',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'R. Nova York, 191, Cruzeiro Celeste',
      addressLocality: 'João Monlevade',
      addressRegion: 'MG',
      postalCode: '35931-112',
      addressCountry: 'BR'
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '08:00',
        closes: '18:00'
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Saturday'],
        opens: '08:00',
        closes: '12:00'
      }
    ],
    sameAs: ['https://www.instagram.com/megacenterjm/']
  };

  const productToLd = (prod, catName) => {
    const anyInStock = (prod.sizes || []).some((s) => s.inStock);
    const images = (prod.photos || []).map((ph) => `${origin}/api/photos/${ph.id}`);
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prod.name,
      category: catName,
      description: prod.description || `${prod.name} — Mega Center em João Monlevade, MG`,
      image: images.length ? images : [`${origin}/assets/img/logo-megacenter.webp`],
      url: `${origin}/peca/${prod.slug}`,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'BRL',
        price: (prod.priceCents / 100).toFixed(2),
        availability: anyInStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        url: `${origin}/peca/${prod.slug}`
      }
    };
  };

  const graphs = [storeLd];
  if (focusedProduct) {
    graphs.push(productToLd(focusedProduct.product, focusedProduct.categoryName));
  } else {
    const sourceCats = focusedCategory ? [focusedCategory] : catalog.categories || [];
    for (const cat of sourceCats) {
      for (const prod of cat.products || []) {
        graphs.push(productToLd(prod, cat.name));
      }
    }
  }
  return JSON.stringify(graphs).replace(/</g, '\\u003c');
}
