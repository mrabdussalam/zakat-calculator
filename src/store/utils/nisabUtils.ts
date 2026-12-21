import { NISAB } from '../constants'
import { DEFAULT_METAL_PRICES } from '@/lib/constants/metals'
export { getFallbackRate as getFallbackExchangeRate } from '@/lib/constants/currency'

export function calculateNisabThreshold(goldPrice: number, silverPrice: number): number {
  const gold = Number.isFinite(goldPrice) && goldPrice > 0 ? goldPrice : DEFAULT_METAL_PRICES.gold
  const silver = Number.isFinite(silverPrice) && silverPrice > 0 ? silverPrice : DEFAULT_METAL_PRICES.silver
  return Math.min(gold * NISAB.GOLD.GRAMS, silver * NISAB.SILVER.GRAMS)
}
