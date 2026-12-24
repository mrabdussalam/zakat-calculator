'use client'

import { useTranslations } from 'next-intl'
import { cn, formatCurrency } from '@/lib/utils'

// Phones have no room for the Zakatable Amount column, so show it on its own line.
export function ZakatableLine({ amount, currency, className }: { amount: number; currency: string; className?: string }) {
  const t = useTranslations('summary')
  return (
    <div className={cn('sm:hidden mt-1 flex justify-between gap-2 text-xs text-gray-500', className)}>
      <span>{t('tableHeaders.zakatableAmount')}</span>
      <span>{formatCurrency(amount, currency)}</span>
    </div>
  )
}
