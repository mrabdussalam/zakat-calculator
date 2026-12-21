import { useCallback } from 'react'
import { useZakatStore } from '@/store/zakatStore'
import type { GoldPurity } from '@/store/modules/metals.types'

import { GOLD_PURITY } from '@/lib/assets/precious-metals'

// The dashboard owns the quote. A separate price fetch here could disagree with nisab.
export function useMetalsPrices({ currency }: { currency: string }) {
  const metalPrices = useZakatStore(state => state.metalPrices)
  const isPricesLoading = metalPrices.currency !== currency || !metalPrices.gold || !metalPrices.silver
  const getGoldPriceForPurity = useCallback((purity: GoldPurity) =>
    isPricesLoading ? null : metalPrices.gold * GOLD_PURITY[purity], [metalPrices, isPricesLoading])
  return { metalPrices, isPricesLoading, getGoldPriceForPurity }
}
