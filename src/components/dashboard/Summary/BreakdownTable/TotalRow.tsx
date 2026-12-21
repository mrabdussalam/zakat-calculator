'use client'

import { formatCurrency } from "@/lib/utils"
import styles from './breakdown.module.css'
import { Amounts } from './Amounts'
import { useTranslations } from 'next-intl'

interface TotalRowProps {
  totalAssets: number
  zakatableValue: number
  zakatDue: number
  currency: string
}

export function TotalRow({ totalAssets, zakatableValue, zakatDue, currency }: TotalRowProps) {
  const t = useTranslations('summary')

  return (
    <div className="px-4 pt-4 pb-2 font-semibold">
      <div className={styles.row}>
        <span>{t('totalRow')}</span>
        <Amounts total={totalAssets} base={zakatableValue} due={zakatDue} currency={currency} />
      </div>
    </div>
  )
}
