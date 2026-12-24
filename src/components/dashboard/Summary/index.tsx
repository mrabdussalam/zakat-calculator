import { useTranslations } from 'next-intl'
import { useZakatStore } from "@/store/zakatStore"
import { TotalHeader } from "./TotalHeader"
import { NisabStatus } from "./NisabStatus"
import { AssetDistribution } from "./AssetDistribution"
import { BreakdownTable } from "./BreakdownTable"
import { adaptMetalsBreakdown } from "./utils"
import { SummaryCategory } from "./types"
import { trackEvent, AnalyticsEvents } from '@/lib/analytics'
import { useEffect } from 'react'

export function Summary({ currency }: { currency: string }) {
  const t = useTranslations('summary')
  const {
    getBreakdown, stockValues, cryptoValues, metalsPreferences,
    needsBalanceReview, metalPrices
  } = useZakatStore()

  const oldQuotes = [
    ...stockValues.activeStocks.filter(s => s.isStale),
    ...cryptoValues.coins.filter(c => c.isFallback)
  ].map(item => item.symbol)

  const estimatedRate = metalPrices.fxFallback || stockValues.activeStocks.some(s => s.fxFallback)
    || cryptoValues.coins.some(c => c.fxFallback)

  const breakdown = getBreakdown()
  const { nisabStatus } = breakdown

  // Track zakat calculation when values change
  useEffect(() => {
    trackEvent({
      ...AnalyticsEvents.ZAKAT_CALCULATION,
      currency: currency,
      label: nisabStatus.meetsNisab ? 'eligible' : 'not_eligible'
    })
  }, [breakdown.combined.zakatDue, currency, nisabStatus.meetsNisab])

  // Track nisab status changes
  useEffect(() => {
    trackEvent({
      ...AnalyticsEvents.NISAB_CHECK,
      label: nisabStatus.meetsNisab ? 'above' : 'below',
      currency: currency
    })
  }, [nisabStatus.meetsNisab, nisabStatus.totalValue, currency])

  const { cash, metals, stocks, crypto, retirement, realEstate, debt, combined } = breakdown
  const totalAssets = combined.totalValue
  const noQualifyingBalance = totalAssets > 0 && combined.zakatableValue === 0 && debt.total >= 0

  // Prepare asset breakdowns with consistent format
  const assetBreakdowns: Record<string, SummaryCategory> = {
    cash: {
      total: cash.total,
      breakdown: cash
    },
    metals: {
      total: metals.total,
      breakdown: adaptMetalsBreakdown(
        metals,
        metalsPreferences?.weightUnit || 'gram',
        currency
      )
    },
    stocks: {
      total: stocks.total,
      breakdown: stocks
    },
    retirement: {
      total: retirement.total,
      breakdown: retirement
    },
    realEstate: {
      total: realEstate.total,
      breakdown: realEstate
    },
    crypto: {
      total: crypto.total,
      breakdown: crypto
    },
    debt: {
      total: debt.total,
      breakdown: debt
    }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex-none space-y-6">
        {needsBalanceReview && (
          <div role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <p>{t('reviewBalances')}</p>
            <button type="button" className="mt-1 underline" onClick={() => useZakatStore.setState({ needsBalanceReview: false })}>
              {t('dismissReview')}
            </button>
          </div>
        )}
        <TotalHeader
          totalAssets={totalAssets}
          breakdown={breakdown}
          nisabStatus={nisabStatus}
          currency={currency}
        />

        <p className="text-xs text-gray-500">{t('hawlAssumption')}</p>

        <NisabStatus
          noQualifyingBalance={noQualifyingBalance}
          nisabStatus={nisabStatus}
          currency={currency}
          key={`nisab-status-${currency}`}
        />

        {estimatedRate && <p role="status" className="text-sm text-amber-700">{t('backupExchangeRate')}</p>}
        {oldQuotes.length > 0 && (
          <p role="status" className="text-sm text-amber-700">
            {t('previousPrices', { symbols: oldQuotes.join(', ') })}
          </p>
        )}

        <AssetDistribution
          assetValues={{
            cash: cash.total,
            'precious-metals': metals.total,
            stocks: stocks.total,
            retirement: retirement.total,
            'real-estate': realEstate.total,
            crypto: crypto.total,
            debt: debt.total
          }}
          totalAssets={totalAssets}
        />
      </div>

      <BreakdownTable
        currency={currency}
        totalAssets={totalAssets}
        breakdown={{
          total: totalAssets,
          zakatable: breakdown.combined.zakatableValue,
          zakatDue: breakdown.combined.zakatDue
        }}
        assetBreakdowns={assetBreakdowns}
      />
    </div>
  )
}
