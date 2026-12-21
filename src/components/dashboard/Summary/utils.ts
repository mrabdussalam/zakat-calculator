import { AssetBreakdown } from "./types"
import { WeightUnit, weightText, WEIGHT_UNITS } from '@/lib/utils/units'
import { GoldPurity } from '@/store/modules/metals.types'

type MetalsBreakdownItem = {
  value: number
  isZakatable: boolean
  zakatable: number
  zakatDue: number
  label: string
  tooltip: string
  isExempt?: boolean
  purity?: string
}

export function adaptMetalsBreakdown(
  breakdown: {
    total: number
    zakatable: number
    zakatDue: number
    goldGrams: number
    silverGrams: number
    items: Record<string, {
      value: number
      weight: number
      purity?: GoldPurity
      silverPurity?: number
      isZakatable: boolean
      isExempt: boolean
      zakatable: number
      zakatDue: number
    }>
  },
  weightUnit: WeightUnit = 'gram',
  currency: string = 'USD'
): AssetBreakdown {
  return {
    total: breakdown.total,
    zakatable: breakdown.zakatable,
    zakatDue: breakdown.zakatDue,
    items: Object.entries(breakdown.items).reduce<Record<string, MetalsBreakdownItem>>((acc, [key, item]) => {
      // Convert weight from grams to selected unit
      const formattedWeight = weightText(item.weight, weightUnit)
      const unitSymbol = WEIGHT_UNITS[weightUnit].symbol

      const purity = item.purity ?? (item.silverPurity ? `${item.silverPurity}%` : '')
      const name = key.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
      const label = `${name} (${purity ? purity + ', ' : ''}${formattedWeight}${unitSymbol})`

      acc[key] = {
        value: item.value,
        isZakatable: item.isZakatable,
        zakatable: item.zakatable,
        zakatDue: item.zakatDue,
        label,
        purity: item.purity,
        tooltip: item.isExempt ? 'Exempt from Zakat' : `${label}: ${item.value.toLocaleString('en-US', { style: 'currency', currency })}`,
        isExempt: item.isExempt
      }
      return acc
    }, {})
  }
}

export function adaptEmptyBreakdown(total: number): AssetBreakdown {
  return {
    total,
    zakatable: 0,
    zakatDue: 0,
    items: {}
  }
} 