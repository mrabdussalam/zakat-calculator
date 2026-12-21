'use client'

import styles from './breakdown.module.css'
import { Amounts } from './Amounts'
import { useTranslations } from 'next-intl'

export function TableHeader() {
  const t = useTranslations('summary')

  return (
    <div className={styles.header}>
      <span>{t('tableHeaders.category')}</span>
      <span>{t('tableHeaders.assetValue')}</span>
      <span>{t('tableHeaders.zakatableAmount')}</span>
      <span>{t('tableHeaders.zakatDue')}</span>
    </div>
  )
}
