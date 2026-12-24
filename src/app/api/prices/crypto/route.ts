import { DEFAULT_MAPPINGS, SYMBOL_TO_ID, priority } from '@/data/crypto-mappings'
import { getFxQuote } from '@/lib/services/exchangeRateService'
import { FALLBACK_CRYPTO_DATES, FALLBACK_CRYPTO_PRICES } from '@/lib/constants/crypto'

type Quote = { price: number; source: string; lastUpdated: string }

// CoinGecko's public API allows about five calls a minute, shared by every visitor. Each call
// therefore asks for all well-known coins at once and caches them. Prices stay in USD here and
// are converted per request.
const COINGECKO_URL = 'https://api.coingecko.com/api/v3/simple/price'
const prices = new Map<string, { quote: Quote; fetched: number }>()
const pending = new Map<string, Promise<Quote | null>>()
const priorityIds = [...new Set(Object.values(priority).map(coin => coin.id))]
const MAX_RECENT_IDS = 100 // CoinGecko accepts 515 ids per call.
const recentIds = new Set<string>()
let batch: { ids: Set<string>; quotes: Promise<Map<string, Quote>> } | null = null
let coinGeckoPausedUntil = 0
const coinbasePairs = new Set([...Object.keys(DEFAULT_MAPPINGS), 'LINK', 'USDC', 'SHIB', 'AVAX', 'LTC'])

async function getQuote(symbol: string, id: string, refresh: boolean) {
  const cached = prices.get(id)
  const age = cached ? Date.now() - cached.fetched : Infinity
  // Refreshing a portfolio asks for one coin after another, so a refresh also reuses a recent batch.
  if (cached && age < (refresh ? 30_000 : 60_000)) return cached.quote
  const existing = pending.get(id)
  if (existing) return existing
  const request = fetchQuote(symbol, id).then(quote => {
    if (quote && quote.source !== 'fallback') {
      prices.set(id, { quote, fetched: Date.now() })
      return quote
    }
    // Right after a rate limit, a price from the last few minutes is still current, not a backup.
    if (cached && age < 300_000) return cached.quote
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
  if (res.status === 429 && url.startsWith(COINGECKO_URL)) {
    const seconds = Number(res.headers.get('retry-after')) || 60
    coinGeckoPausedUntil = Date.now() + Math.min(seconds, 300) * 1000
  }
  if (!res.ok) throw new Error(`Quote request failed (${res.status})`)
  return res.json()
}

async function fetchBatch(ids: string[]) {
  // Plain commas keep this long address short.
  const list = ids.map(encodeURIComponent).join(',')
  const data = await request(`${COINGECKO_URL}?ids=${list}&vs_currencies=usd&include_last_updated_at=true`)
  const quotes = new Map<string, Quote>()
  for (const id of ids) {
    const coin = data[id]
    if (!Number.isFinite(coin?.usd) || coin.usd <= 0) continue
    const quote = {
      price: coin.usd, source: 'coingecko',
      lastUpdated: new Date(coin.last_updated_at ? coin.last_updated_at * 1000 : Date.now()).toISOString()
    }
    quotes.set(id, quote)
    prices.set(id, { quote, fetched: Date.now() })
  }
  return quotes
}

async function coinGeckoQuote(id: string): Promise<Quote> {
  if (Date.now() < coinGeckoPausedUntil) throw new Error('CoinGecko rate limit reached')
  recentIds.delete(id)
  recentIds.add(id)
  if (recentIds.size > MAX_RECENT_IDS) recentIds.delete(recentIds.values().next().value!)
  if (!batch?.ids.has(id)) {
    const ids = new Set([id, ...recentIds, ...priorityIds])
    const current = { ids, quotes: fetchBatch([...ids]).finally(() => { if (batch === current) batch = null }) }
    batch = current
  }
  const quote = (await batch.quotes).get(id)
  if (!quote) throw new Error('CoinGecko has no price for this coin')
  return quote
}

async function fetchQuote(symbol: string, id: string): Promise<Quote | null> {
  const providers = [
    () => coinGeckoQuote(id)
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
