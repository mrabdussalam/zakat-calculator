import snapshot from '../../../data/metal-prices-fallback.json'
import { FALLBACK_RATES } from './currency'

// Gold API XAU and XAG, USD per gram. A backup quote keeps its original date.
export const DEFAULT_METAL_PRICES = { gold: snapshot.gold, silver: snapshot.silver }
export const FALLBACK_METAL_DATE = snapshot.lastUpdated

export const FALLBACK_METAL_PRICES: Record<string, { gold: number; silver: number }> =
  Object.fromEntries(Object.entries(FALLBACK_RATES).map(([code, rate]) => [
    code, { gold: snapshot.gold * rate, silver: snapshot.silver * rate }
  ]))

export function getFallbackMetalPrices(currency: string) {
  const prices = FALLBACK_METAL_PRICES[currency.toUpperCase()]
  if (!prices) throw new Error(`No backup metal prices for ${currency}`)
  return prices
}
