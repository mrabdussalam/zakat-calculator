'use client'

import { DUE_COLUMN, VALUE_COLUMN } from "../constants"
import { formatCurrency } from "@/lib/utils"
import { useTranslations } from 'next-intl'
import { ZakatableLine } from './ZakatableLine'

interface TotalRowProps {
  totalAssets: number
  zakatableValue: number
  zakatDue: number
  currency: string
}

export function TotalRow({ totalAssets, zakatableValue, zakatDue, currency }: TotalRowProps) {
  const t = useTranslations('summary')

  return (
    <div className="px-2 py-2.5 bg-gray-50 mt-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-gray-900">{t('totalRow')}</span>
        <div className="flex items-center gap-2 sm:gap-4">
          <span className={`${VALUE_COLUMN} text-xs font-medium text-gray-900`}>
            {formatCurrency(totalAssets, currency)}
          </span>
          <span className={`hidden sm:block ${VALUE_COLUMN} text-xs font-medium text-gray-900`}>
            {formatCurrency(zakatableValue, currency)}
          </span>
          <span className={`${DUE_COLUMN} text-xs font-medium text-green-600`}>
            {formatCurrency(zakatDue, currency)}
          </span>
        </div>
      </div>
      <ZakatableLine amount={zakatableValue} currency={currency} />
    </div>
  )
}
