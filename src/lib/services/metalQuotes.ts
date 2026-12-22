import { getFxQuote } from '@/lib/services/exchangeRateService'
import { DEFAULT_METAL_PRICES, FALLBACK_METAL_DATE } from '@/lib/constants/metals'
import { CacheValidationService } from './cacheValidation'

const GRAMS_PER_TROY_OUNCE = 31.1034768
type Quote = { gold: number; silver: number; source: string; lastUpdated: string }

async function request(url: string) {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(3500) })
  if (!response.ok) throw new Error(`Metal provider returned ${response.status}`)
  return response.json()
}

async function goldApi(): Promise<Quote> {
  const [gold, silver] = await Promise.all(['XAU', 'XAG'].map(async symbol => {
    const data = await request(`https://api.gold-api.com/price/${symbol}`)
    if ((data.symbol && data.symbol !== symbol) || (data.currency && data.currency !== 'USD')) {
      throw new Error('Unexpected metal quote')
    }
    return data
  }))
  const time = Math.min(...[gold, silver].map(q => Date.parse(q.updatedAt) || Date.now()))
  return { gold: gold.price, silver: silver.price, source: 'gold-api', lastUpdated: new Date(time).toISOString() }
}

async function goldPrice(): Promise<Quote> {
  const data = await request('https://data-asg.goldprice.org/dbXRates/USD')
  const rates = data.items[0]
  return {
    gold: rates.xauPrice, silver: rates.xagPrice, source: 'goldprice',
    lastUpdated: new Date(data.ts || Date.now()).toISOString()
  }
}

async function metalsLive(): Promise<Quote> {
  const data: Array<{ metal: string; price: number }> = await request('https://api.metals.live/v1/spot/gold,silver')
  return {
    gold: data.find(m => m.metal === 'gold')?.price ?? 0,
    silver: data.find(m => m.metal === 'silver')?.price ?? 0,
    source: 'metals-api', lastUpdated: new Date().toISOString()
  }
}

let cached: { quote: Quote; fetched: number } | undefined
let pending: Promise<Quote> | undefined

async function fetchPair(): Promise<Quote> {
  for (const provider of [goldApi, goldPrice, metalsLive]) {
    try {
      const raw = await provider()
      const quote = {
        ...raw,
        gold: raw.gold / GRAMS_PER_TROY_OUNCE,
        silver: raw.silver / GRAMS_PER_TROY_OUNCE
      }
      // Market closures can leave a valid provider timestamp several days old.
      if (!CacheValidationService.validateMetalPrices({ ...quote, currency: 'USD' }, {
        maxAge: 5 * 86400_000
      }).isValid) continue
      cached = { quote, fetched: Date.now() }
      return quote
    } catch (error) {
      console.warn('Metal quote unavailable', provider.name, error instanceof Error ? error.message : error)
    }
  }
  const backup = { ...DEFAULT_METAL_PRICES, lastUpdated: FALLBACK_METAL_DATE }
  const latest = cached && Date.parse(cached.quote.lastUpdated) > Date.parse(backup.lastUpdated)
    ? cached.quote : backup
  return { ...latest, source: 'fallback' }
}

// Share one USD quote across currencies and both the metals and nisab endpoints.
export async function getMetalQuote(currency: string, refresh = false) {
  const useCache = !refresh && cached && Date.now() - cached.fetched < 60_000
  const quote = useCache && cached ? cached.quote
    : await (pending ??= fetchPair().finally(() => { pending = undefined }))
  const { rate, fxFallback } = await getFxQuote('USD', currency)
  if (!rate || !Number.isFinite(rate) || rate <= 0) throw new Error('Exchange rate unavailable')
  return {
    ...quote, fxFallback,
    gold: quote.gold * rate,
    silver: quote.silver * rate,
    timestamp: Date.parse(quote.lastUpdated),
    currency,
    isCache: Boolean(useCache) || quote.source === 'fallback',
    isFallback: quote.source === 'fallback'
  }
}
