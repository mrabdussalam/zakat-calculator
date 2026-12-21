import { formatCurrency } from "@/lib/utils"
import { useTranslations } from 'next-intl'

interface TotalHeaderProps {
  totalAssets: number
  breakdown: {
    combined: {
      zakatDue: number
      zakatableValue: number
    }
  }
  nisabStatus: {
    meetsNisab: boolean
    nisabValue: number
  }
  currency: string
}

export function TotalHeader({ totalAssets, breakdown, nisabStatus, currency }: TotalHeaderProps) {
  const t = useTranslations('summary')
  const { zakatableValue, zakatDue } = breakdown.combined
  const ready = nisabStatus.nisabValue > 0
  return (
    <div className="space-y-3 tabular-nums">
      <dl className="space-y-2 text-sm">
        <div className="flex flex-wrap justify-between gap-1 text-gray-600">
          <dt>{t('netAssets')}</dt>
          <dd>{formatCurrency(totalAssets, currency)}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-1 font-medium text-gray-900">
          <dt>{t('tableHeaders.zakatableAmount')}</dt>
          <dd>{formatCurrency(zakatableValue, currency)}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-gray-100 pt-3 font-medium">
          <dt>{t('zakatDue')}</dt>
          <dd className="text-2xl text-green-700">{ready ? formatCurrency(zakatDue, currency) : '—'}</dd>
        </div>
      </dl>
      {ready && <p className="text-xs text-gray-500">
        {nisabStatus.meetsNisab ? t('eligibleAssets') : t('belowNisab')}
      </p>}
    </div>
  )
}
