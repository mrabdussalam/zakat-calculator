import { useTranslations } from 'next-intl'
import { useZakatStore } from "@/store/zakatStore"
import { TotalHeader } from "./TotalHeader"
import { NisabStatus } from "./NisabStatus"
import { AssetDistribution } from "./AssetDistribution"
import { BreakdownTable } from "./BreakdownTable"
import { adaptMetalsBreakdown } from "./utils"
import { AssetBreakdownWithHawl } from "./types"
import { trackEvent, AnalyticsEvents } from '@/lib/analytics'
import { useEffect } from 'react'

export function Summary({ currency }: { currency: string }) {
  const t = useTranslations('summary')
  const {
    getBreakdown, stockValues, cryptoValues, metalsPreferences,
    cashHawlMet, metalsHawlMet, stockHawlMet, retirementHawlMet,
    realEstateHawlMet, cryptoHawlMet, debtHawlMet
  } = useZakatStore()

  const oldQuotes = [
    ...stockValues.activeStocks.filter(s => s.isStale),
    ...cryptoValues.coins.filter(c => c.isFallback)
  ].map(item => item.symbol)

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

  // Prepare asset breakdowns with consistent format
  const assetBreakdowns: Record<string, AssetBreakdownWithHawl> = {
    cash: {
      total: cash.total,
      hawlMet: cashHawlMet,
      breakdown: cash
    },
    metals: {
      total: metals.total,
      hawlMet: metalsHawlMet,
      breakdown: adaptMetalsBreakdown(
        metals,
        metalsPreferences?.weightUnit || 'gram',
        currency
      )
    },
    stocks: {
      total: stocks.total,
      hawlMet: stockHawlMet,
      breakdown: stocks
    },
    retirement: {
      total: retirement.total,
      hawlMet: retirementHawlMet,
      breakdown: retirement
    },
    realEstate: {
      total: realEstate.total,
      hawlMet: realEstateHawlMet,
      breakdown: realEstate
    },
    crypto: {
      total: crypto.total,
      hawlMet: cryptoHawlMet,
      breakdown: crypto
    },
    debt: {
      total: debt.total,
      hawlMet: debtHawlMet,
      breakdown: debt
    }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex-none space-y-6">
        <TotalHeader
          totalAssets={totalAssets}
          breakdown={breakdown}
          nisabStatus={nisabStatus}
          currency={currency}
        />

        <NisabStatus
          nisabStatus={nisabStatus}
          currency={currency}
          key={`nisab-status-${currency}`}
        />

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
