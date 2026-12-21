import { useCallback } from 'react'
import { useZakatStore } from '@/store/zakatStore'
import type { GoldPurity } from '@/store/modules/metals.types'

const PURITY = { '24K': 1, '22K': 0.9167, '21K': 21 / 24, '18K': 18 / 24 }

// The dashboard owns the quote. A separate price fetch here could disagree with nisab.
export function useMetalsPrices({ currency }: { currency: string }) {
  const metalPrices = useZakatStore(state => state.metalPrices)
  const isPricesLoading = metalPrices.currency !== currency || !metalPrices.gold || !metalPrices.silver
  const getGoldPriceForPurity = useCallback((purity: GoldPurity) =>
    isPricesLoading ? null : metalPrices.gold * PURITY[purity], [metalPrices, isPricesLoading])
  return { metalPrices, isPricesLoading, getGoldPriceForPurity }
}
