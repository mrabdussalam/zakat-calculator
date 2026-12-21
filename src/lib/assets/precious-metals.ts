import Decimal from 'decimal.js'
import { ZAKAT_RATE, type AssetType, type AssetBreakdownItem } from './types'
import type { GoldPurity, MetalsValues } from '@/store/modules/metals.types'

export const GOLD_PURITY = { '24K': 1, '22K': 0.9167, '21K': 0.875, '18K': 0.75 }

const labels = {
  gold_regular: 'Gold (Regular Use)', gold_occasional: 'Gold (Occasional Use)', gold_investment: 'Gold Investment',
  silver_regular: 'Silver (Regular Use)', silver_occasional: 'Silver (Occasional Use)', silver_investment: 'Silver Investment'
}

export function metalBreakdown(
  values: Partial<MetalsValues>, prices: { gold: number; silver: number }, hawlMet: boolean
) {
  const items: Record<string, AssetBreakdownItem & { weight: number; purity?: GoldPurity; silverPurity?: number; isExempt: boolean }> = {}
  let goldGrams = 0
  let silverGrams = 0
  let total = 0
  let zakatable = 0
  const purityByKey: Partial<Record<keyof typeof labels, GoldPurity>> = {
    gold_regular: values.gold_regular_purity ?? '24K',
    gold_occasional: values.gold_occasional_purity ?? '24K',
    gold_investment: values.gold_investment_purity ?? '24K'
  }
  const silverByKey: Partial<Record<keyof typeof labels, number>> = {
    silver_regular: values.silver_regular_purity ?? 100,
    silver_occasional: values.silver_occasional_purity ?? 100,
    silver_investment: values.silver_investment_purity ?? 100
  }
  for (const key of Object.keys(labels) as Array<keyof typeof labels>) {
    const weight = values[key] ?? 0
    const purity = purityByKey[key]
    const silverPurity = silverByKey[key]
    const fraction = purity ? GOLD_PURITY[purity] : new Decimal(silverPurity ?? 100).div(100)
    const value = new Decimal(weight).times(fraction).times(purity ? prices.gold : prices.silver).toNumber()
    const isExempt = key.endsWith('_regular')
    const isZakatable = hawlMet && !isExempt
    const amount = isZakatable ? value : 0
    if (purity) goldGrams += weight
    else silverGrams += weight
    total += value
    zakatable += amount
    items[key] = {
      value, weight, purity, silverPurity, isZakatable, isExempt, zakatable: amount, zakatDue: amount * ZAKAT_RATE,
      label: labels[key], tooltip: isExempt ? 'Exempt from Zakat' : labels[key]
    }
  }
  return { total, zakatable, zakatDue: zakatable * ZAKAT_RATE, goldGrams, silverGrams, items }
}

export const preciousMetals: AssetType = {
  id: 'precious-metals',
  name: 'Precious Metals',
  color: '#F59E0B',
  calculateTotal: (values, prices) => metalBreakdown(values, prices, true).total,
  calculateZakatable: (values, prices, hawlMet) => metalBreakdown(values, prices, hawlMet).zakatable,
  getBreakdown: metalBreakdown
}
