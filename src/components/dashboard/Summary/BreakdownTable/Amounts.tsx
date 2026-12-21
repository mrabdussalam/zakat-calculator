import { useTranslations } from 'next-intl'
import { formatCurrency } from '@/lib/utils'

export function Amounts({ total, base, due, currency }: { total: number; base: number; due: number; currency: string }) {
  const t = useTranslations('summary')
  return (
    <>
      <span><small>{t('tableHeaders.assetValue')}</small>{formatCurrency(total, currency)}</span>
      <span><small>{t('tableHeaders.zakatableAmount')}</small>{formatCurrency(base, currency)}</span>
      <span><small>{t('tableHeaders.zakatDue')}</small>
        {due < 0 ? t('reduction') + ' ' + formatCurrency(-due, currency) : formatCurrency(due, currency)}
      </span>
    </>
  )
}
