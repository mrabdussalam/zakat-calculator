import { NISAB, ZAKAT_RATE } from './constants'
import { cash } from './assets/cash'
import { stocks } from './assets/stocks'
import { crypto } from './assets/crypto'
import { debt } from './assets/debt'
import { realEstate } from './assets/real-estate'
import { retirement } from './assets/retirement'
import { metalBreakdown } from './assets/precious-metals'
import Decimal from 'decimal.js'
import { roundCurrency, sumAmounts } from './utils/currency'
import type { ZakatState } from '@/store/types'

// The calculation takes only values, with no dependency on browser storage or live services.
export type Portfolio = Pick<ZakatState,
  'currency' | 'cashValues' | 'metalsValues' | 'retirement' |
  'realEstateValues' | 'debtValues' | 'cashHawlMet' | 'metalsHawlMet' |
  'stockHawlMet' | 'retirementHawlMet' | 'realEstateHawlMet' | 'cryptoHawlMet' | 'debtHawlMet'
> & {
  metalPrices: { gold: number; silver: number; currency: string }
  stockValues: {
    activeStocks: Array<{ marketValue: number }>
    passiveInvestments?: { marketValue: number; zakatableValue: number }
    total_dividend_earnings?: number
    fund_value?: number
    is_passive_fund?: boolean
  }
  cryptoValues: { total_value: number; coins: Array<{ marketValue: number; symbol: string; quantity: number; currentPrice: number }> }
}

export function nisabThresholds(gold: number, silver: number) {
  const thresholds = {
    gold: new Decimal(gold).times(NISAB.GOLD.GRAMS).toNumber(),
    silver: new Decimal(silver).times(NISAB.SILVER.GRAMS).toNumber()
  }
  return { thresholds, nisabValue: Math.min(thresholds.gold, thresholds.silver) }
}

function payment(base: number) {
  return new Decimal(base).times(ZAKAT_RATE).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()
}

export function assessZakat(net: number, threshold: number) {
  const zakatableValue = Math.max(0, net)
  const ready = Number.isFinite(net) && Number.isFinite(threshold) && threshold > 0
  // Compare the two final monetary values at the same precision shown on screen.
  // Metal weights, quotes and the payment calculation retain full precision.
  const meetsNisab = ready && zakatableValue > 0 && roundCurrency(zakatableValue) >= roundCurrency(threshold)
  const zakatDue = meetsNisab ? payment(zakatableValue) : 0
  return { zakatableValue, meetsNisab, zakatDue }
}

export function calculateZakat(input: Portfolio) {
  const { currency, metalPrices: prices } = input
  const ready = prices.currency === currency && [prices.gold, prices.silver].every(n => Number.isFinite(n) && n > 0)
  const { thresholds, nisabValue } = ready ? nisabThresholds(prices.gold, prices.silver) : nisabThresholds(0, 0)
  const groups = {
    cash: cash.getBreakdown(input.cashValues, undefined, input.cashHawlMet, currency),
    metals: metalBreakdown(input.metalsValues, ready ? prices : { gold: 0, silver: 0 }, input.metalsHawlMet),
    stocks: stocks.getBreakdown(input.stockValues, undefined, input.stockHawlMet, currency),
    retirement: retirement.getBreakdown(input.retirement, undefined, input.retirementHawlMet, currency),
    realEstate: realEstate.getBreakdown(input.realEstateValues, undefined, input.realEstateHawlMet, currency),
    crypto: crypto.getBreakdown(input.cryptoValues, undefined, input.cryptoHawlMet, currency),
    debt: debt.getBreakdown(input.debtValues, undefined, true, currency)
  }

  // Hawl applies to receivables. Payments due within the year remain deductible.
  if (!input.debtHawlMet) {
    const receivables = groups.debt.items.receivables
    receivables.zakatable = 0
    receivables.zakatDue = 0
    receivables.isZakatable = false
  }

  const categories = Object.values(groups)
  // Reconcile the signed line items before using the category subtotals.
  for (const group of categories) {
    const items = Object.values(group.items)
    group.total = sumAmounts(items.map(item => item.value))
    group.zakatable = sumAmounts(items.map(item => item.zakatable))
  }
  const lines = categories.flatMap(group => Object.values(group.items))
  const totalValue = Math.max(0, sumAmounts(lines.map(item => item.value)))
  const net = sumAmounts(lines.map(item => item.zakatable))
  const combined = { totalValue, ...assessZakat(net, nisabValue) }

  // Only this portfolio-wide decision can create a payment. Round running totals so the
  // displayed rows, including signed deductions, reconcile to the last cent.
  let runningBase = new Decimal(0)
  let runningDue = 0
  for (const group of categories) {
    const start = runningDue
    const items = Object.values(group.items).filter(item => item.zakatable !== 0)
    for (const item of items) {
      runningBase = runningBase.plus(item.zakatable)
      const due = combined.meetsNisab ? payment(runningBase.toNumber()) : 0
      item.zakatDue = roundCurrency(due - runningDue)
      runningDue = due
    }
    group.zakatDue = roundCurrency(runningDue - start)
  }

  const nisabStatus = {
    currency, thresholds, nisabValue,
    meetsNisab: combined.meetsNisab,
    totalValue: combined.zakatableValue
  }
  return { ...groups, combined, nisabStatus }
}
