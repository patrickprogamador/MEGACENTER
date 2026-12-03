import { fetchCatalogFromAdmin } from '../../server/catalog.js';

export async function onRequestGet(context) {
  const catalog = await fetchCatalogFromAdmin(context.env);
  return new Response(JSON.stringify(catalog), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
