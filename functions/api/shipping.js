import { z } from 'zod';

const ShippingPayloadSchema = z.object({
  cep: z.string().trim().regex(/^\d{5}-?\d{3}$/, 'CEP inválido.'),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(64),
        quantity: z.number().int().min(1).max(99)
      })
    )
    .min(1)
    .max(50)
});

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ available: false, services: [], message: 'Requisição inválida.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  const parsed = ShippingPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        available: false,
        services: [],
        message: parsed.error.issues[0]?.message || 'CEP inválido.'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  if (!env.ADMIN_API_URL) {
    return new Response(
      JSON.stringify({
        available: false,
        services: [],
        message: 'Cálculo de frete indisponível no momento. Consulte pelo WhatsApp.'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const baseUrl = env.ADMIN_API_URL.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/public/shipping`, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        'Content-Type': 'application/json',
        Origin: new URL(request.url).origin
      },
      body: JSON.stringify(parsed.data)
    });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      }
    });
  } catch {
    return new Response(
      JSON.stringify({
        available: false,
        services: [],
        message: 'Serviço dos Correios indisponível no momento. Consulte pelo WhatsApp.'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }
}
