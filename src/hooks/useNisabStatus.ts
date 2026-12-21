import { useTranslations } from 'next-intl'
import { useEffect } from 'react'
import { useZakatStore } from '@/store/zakatStore'
import { useStoreHydration } from '@/hooks/useStoreHydration'
import { formatCurrency } from '@/lib/utils'
import type { NisabSlice } from '@/store/modules/nisab'

export function useNisabStatus(status: ReturnType<NisabSlice['getNisabStatus']>, currency: string) {
  const t = useTranslations('summary')
  const hydrated = useStoreHydration()
  const { metalPrices, isFetchingNisab, fetchError, fetchNisabData, forceRefreshNisabForCurrency } = useZakatStore()

  useEffect(() => {
    if (!hydrated) return
    void fetchNisabData()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void fetchNisabData()
    }, 5 * 60_000)
    return () => clearInterval(timer)
  }, [currency, hydrated, fetchNisabData])

  const { meetsNisab, totalValue, nisabValue, thresholds } = status
  const ready = status.currency === currency && nisabValue > 0
  const isOfflineMode = metalPrices.source === 'fallback'
  const threshold = formatCurrency(nisabValue, currency)
  const message = meetsNisab
    ? t('thresholdReached', { threshold })
    : totalValue > 0
      ? t('thresholdGap', { amount: formatCurrency(nisabValue - totalValue, currency) })
      : t('thresholdMinimum', { threshold })

  return {
    meetsNisab, thresholds, message, isOfflineMode, isFetchingNisab, metalPrices,
    errorMessage: fetchError,
    loading: !ready && !fetchError,
    handleRefresh: () => forceRefreshNisabForCurrency(currency)
  }
}
