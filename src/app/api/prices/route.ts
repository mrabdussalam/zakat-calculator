import { GET as stockQuote } from './stocks/route'
import { GET as cryptoQuote } from './crypto/route'
import { getMetalQuote } from '@/lib/services/metalQuotes'
import { SYMBOL_TO_ID } from '@/data/crypto-mappings'

interface PriceRequest {
  type: 'crypto' | 'stock' | 'metal'
  symbol: string
  currency: string
}

// This endpoint also accepts CoinGecko IDs used by older clients.
const coinSymbols = new Map(Object.entries(SYMBOL_TO_ID).map(([symbol, id]) => [id, symbol]))

async function lookup({ type, symbol, currency = 'USD' }: PriceRequest) {
  currency = currency.toUpperCase()
  const item = { type, symbol, currency }
  try {
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Invalid currency')
    const ticker = symbol.trim().toUpperCase()
    if (type === 'metal') {
      const field = { XAU: 'gold', GOLD: 'gold', XAG: 'silver', SILVER: 'silver' }[ticker]
      if (field !== 'gold' && field !== 'silver') throw new Error('Unknown metal')
      const quote = await getMetalQuote(currency)
      return { ...item, price: quote[field], timestamp: quote.lastUpdated, source: quote.source, fxFallback: quote.fxFallback, isFallback: quote.isFallback }
    }
    if (type !== 'crypto' && type !== 'stock') throw new Error('Unknown asset type')
    // A lowercase CoinGecko ID such as "bitcoin" can also be a different token's ticker.
    const id = type === 'crypto' ? coinSymbols.get(symbol.trim()) ?? ticker : ticker
    const params = new URLSearchParams({ symbol: id, currency })
    const handler = type === 'crypto' ? cryptoQuote : stockQuote
    const response = await handler(new Request(`http://localhost/api/prices?${params}`))
    if (!response.ok) throw new Error('Quote failed')
    const quote = await response.json()
    return {
      ...item, price: quote.price, timestamp: quote.lastUpdated, marketTime: quote.marketTime,
      source: quote.source, fxFallback: quote.fxFallback, isFallback: Boolean(quote.isFallback)
    }
  } catch {
    return { ...item, error: 'Failed to fetch price', timestamp: new Date().toISOString() }
  }
}

export async function POST(request: Request) {
  const items = await request.json().catch(() => null)
  if (!Array.isArray(items) || items.some(item => typeof item?.symbol !== 'string' ||
    (item.currency !== undefined && typeof item.currency !== 'string'))) {
    return Response.json({ error: 'Invalid price requests' }, { status: 400 })
  }
  return Response.json({ prices: await Promise.all(items.map(lookup)) })
}
