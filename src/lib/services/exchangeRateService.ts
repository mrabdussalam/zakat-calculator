import { FALLBACK_RATES } from '@/lib/constants/currency'

type Rates = Record<string, number>
interface Snapshot { rates: Rates; date: string; fallbackCurrencies: string[] }
interface RateRow { quote: string; base: string; rate: number; date: string }

const valid = (n: number) => Number.isFinite(n) && n > 0
let cache: { value: Snapshot; expires: number } | undefined
let pending: Promise<Snapshot> | undefined

async function request(url: string) {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
  if (!res.ok) throw new Error('Exchange rate provider unavailable')
  return res.json()
}

// A single USD table makes opposite conversions reciprocal. In particular, fetching
// PKR as the base must not select a different provider than fetching it as a quote.
async function load(): Promise<Snapshot> {
  const rates: Rates = { USD: 1 }
  let date = ''
  try {
    const rows: RateRow[] = await request('https://api.frankfurter.dev/v2/rates?base=USD')
    for (const row of rows) {
      if (row.base !== 'USD' || !/^[A-Z]{3}$/.test(row.quote) || !valid(row.rate)) continue
      rates[row.quote] = row.rate
      if (row.date > date) date = row.date
    }
  } catch { /* Fill missing values from the second provider below. */ }

  if (Object.keys(FALLBACK_RATES).some(code => !rates[code])) {
    try {
      const second = await request('https://open.er-api.com/v6/latest/USD')
      if (second.base_code === 'USD' && second.result === 'success') {
        for (const [code, rate] of Object.entries(second.rates as Rates)) {
          if (!rates[code] && /^[A-Z]{3}$/.test(code) && valid(rate)) rates[code] = rate
        }
        if (!date && second.time_last_update_unix) date = new Date(second.time_last_update_unix * 1000).toISOString().slice(0, 10)
      }
    } catch { /* Use the last known rates and identify them to callers. */ }
  }
  const fallbackCurrencies: string[] = []
  const backup = { ...FALLBACK_RATES, ...cache?.value.rates }
  for (const [code, rate] of Object.entries(backup)) {
    if (!rates[code]) {
      rates[code] = rate
      fallbackCurrencies.push(code)
    }
  }
  return { rates, date: date || cache?.value.date || '2026-12-21', fallbackCurrencies }
}

async function snapshot() {
  if (cache && cache.expires > Date.now()) return cache.value
  pending ??= load().then(value => {
    cache = { value, expires: Date.now() + (value.fallbackCurrencies.length ? 60_000 : 300_000) }
    return value
  }).finally(() => { pending = undefined })
  return pending
}

export async function fetchExchangeRates(base: string, symbols?: string) {
  base = base.toUpperCase()
  const table = await snapshot()
  if (!valid(table.rates[base])) throw new Error('Unsupported base currency')
  const codes = symbols ? symbols.toUpperCase().split(',') : Object.keys(table.rates)
  const rates: Rates = {}
  for (const code of codes) {
    if (valid(table.rates[code])) rates[code] = table.rates[code] / table.rates[base]
  }
  return { ...table, base, rates }
}

export async function getFxQuote(from: string, to: string) {
  const a = from.toUpperCase()
  const b = to.toUpperCase()
  if (a === b) return { rate: 1, fxFallback: false }
  const { rates, fallbackCurrencies } = await snapshot()
  return {
    rate: valid(rates[a]) && valid(rates[b]) ? rates[b] / rates[a] : null,
    fxFallback: fallbackCurrencies.includes(a) || fallbackCurrencies.includes(b)
  }
}

export async function getExchangeRate(from: string, to: string) {
  return (await getFxQuote(from, to)).rate
}
