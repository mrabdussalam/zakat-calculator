import { getMetalQuote } from '@/lib/services/metalQuotes'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const currency = (params.get('currency') || 'USD').toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) return Response.json({ error: 'Invalid currency' }, { status: 400 })
  try {
    const quote = await getMetalQuote(currency, params.get('refresh') === 'true')
    return Response.json(quote, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: `No metal prices available in ${currency}` }, { status: 503 })
  }
}
