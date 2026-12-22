import { DEFAULT_MAPPINGS, SYMBOL_TO_ID, priority } from '@/data/crypto-mappings'
import { getFxQuote } from '@/lib/services/exchangeRateService'
import { FALLBACK_CRYPTO_DATES, FALLBACK_CRYPTO_PRICES } from '@/lib/constants/crypto'

type Quote = { price: number; source: string; lastUpdated: string }

// CoinGecko has a shared rate limit. Keep unit prices in USD and convert per request.
const prices = new Map<string, { quote: Quote; fetched: number }>()
const pending = new Map<string, Promise<Quote | null>>()
const coinbasePairs = new Set([...Object.keys(DEFAULT_MAPPINGS), 'LINK', 'USDC', 'SHIB', 'AVAX', 'LTC'])

async function getQuote(symbol: string, id: string, refresh: boolean) {
  const cached = prices.get(id)
  if (!refresh && cached && Date.now() - cached.fetched < 30_000) return cached.quote
  const existing = pending.get(id)
  if (existing) return existing
  const request = fetchQuote(symbol, id).then(quote => {
    if (quote && quote.source !== 'fallback') {
      prices.set(id, { quote, fetched: Date.now() })
      return quote
    }
    if (cached && (!quote || Date.parse(cached.quote.lastUpdated) > Date.parse(quote.lastUpdated))) {
      return { ...cached.quote, source: 'fallback' }
    }
    return quote
  }).finally(() => pending.delete(id))
  pending.set(id, request)
  return request
}

async function request(url: string) {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(4500) })
  if (!res.ok) throw new Error(`Quote request failed (${res.status})`)
  return res.json()
}

async function fetchQuote(symbol: string, id: string): Promise<Quote | null> {
  const providers = [
    async () => {
      const params = new URLSearchParams({ ids: id, vs_currencies: 'usd', include_last_updated_at: 'true' })
      const data = await request(`https://api.coingecko.com/api/v3/simple/price?${params}`)
      const coin = data[id]
      return {
        price: coin.usd, source: 'coingecko',
        lastUpdated: new Date(coin.last_updated_at ? coin.last_updated_at * 1000 : Date.now()).toISOString()
      }
    }
  ]
  // A symbol may refer to several tokens. Only use symbol-based providers for known mappings.
  if (coinbasePairs.has(symbol)) {
    providers.push(async () => {
      const { data } = await request(`https://api.coinbase.com/v2/prices/${symbol}-USD/spot`)
      if (data.base !== symbol || data.currency !== 'USD') throw new Error('Unexpected trading pair')
      return { price: Number(data.amount), source: 'coinbase', lastUpdated: new Date().toISOString() }
    })
  }
  for (const provider of providers) {
    try {
      const quote = await provider()
      if (Number.isFinite(quote.price) && quote.price > 0) return quote
    } catch (error) {
      console.warn('Could not get quote', symbol, error instanceof Error ? error.message : error)
    }
  }
  if (!FALLBACK_CRYPTO_PRICES[symbol]) return null
  return {
    price: FALLBACK_CRYPTO_PRICES[symbol], source: 'fallback', lastUpdated: FALLBACK_CRYPTO_DATES[symbol]
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const symbol = params.get('symbol')?.trim().toUpperCase()
  const currency = (params.get('currency') || 'USD').toUpperCase()
  const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }
  if (!symbol || !Object.hasOwn(SYMBOL_TO_ID, symbol) || !/^[A-Z]{3}$/.test(currency)) {
    return Response.json({ error: 'Unsupported cryptocurrency symbol or currency' }, { status: 400, headers })
  }
  const quote = await getQuote(symbol, SYMBOL_TO_ID[symbol], params.get('refresh') === 'true')
  if (!quote) return Response.json({ error: `No quote available for ${symbol}` }, { status: 503, headers })
  const { rate, fxFallback } = await getFxQuote('USD', currency)
  if (!rate || rate <= 0 || !Number.isFinite(rate)) {
    return Response.json({ error: 'Currency conversion unavailable' }, { status: 503, headers })
  }
  return Response.json({
    ...quote, fxFallback, price: quote.price * rate, symbol, coinId: SYMBOL_TO_ID[symbol],
    name: priority[symbol]?.name ?? SYMBOL_TO_ID[symbol], sourceCurrency: 'USD', currency,
    conversionApplied: currency !== 'USD', isFallback: quote.source === 'fallback'
  }, { headers })
}
