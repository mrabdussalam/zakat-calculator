import { SYMBOL_TO_ID } from '@/data/crypto-mappings'
export { SYMBOL_TO_ID, DEFAULT_MAPPINGS } from '@/data/crypto-mappings'

export class CryptoAPIError extends Error {
  name = 'CryptoAPIError'
}

interface CryptoQuote {
  name?: string
  fxFallback?: boolean
  coinId?: string
  price: number
  lastUpdated: string
  isFallback: boolean
  source: string
  currency: string
}

export async function getCryptoQuote(symbol: string, currency = 'USD', refresh = false): Promise<CryptoQuote> {
  symbol = symbol.trim().toUpperCase()
  currency = currency.toUpperCase()
  const params = new URLSearchParams({ symbol, currency })
  if (refresh) params.set('refresh', 'true')
  const response = await fetch(`/api/prices/crypto?${params}`, { cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new CryptoAPIError(data.error || `Quote unavailable for ${symbol}`)
  if (data.symbol !== symbol || data.currency !== currency || !Number.isFinite(data.price) ||
      data.price <= 0 || !Number.isFinite(Date.parse(data.lastUpdated))) {
    throw new CryptoAPIError(`Invalid quote for ${symbol} in ${currency}`)
  }
  return data
}

export async function getCryptoPrice(symbol: string, currency = 'USD'): Promise<number> {
  return (await getCryptoQuote(symbol, currency)).price
}

export async function validateCryptoSymbol(symbol: string): Promise<boolean> {
  return Object.hasOwn(SYMBOL_TO_ID, symbol.trim().toUpperCase())
}
