import { AssetType, AssetBreakdown, AssetBreakdownItem, ZAKAT_RATE, safeCalculate } from './types'
import Decimal from 'decimal.js'
import { sumAmounts } from '../utils/currency'

function activeTotal(holdings: StockHolding[]) {
  return Array.isArray(holdings)
    ? sumAmounts(holdings.map(stock => Number.isFinite(stock.marketValue) ? stock.marketValue : 0))
    : 0
}

// Quick estimate for passive funds. Keep fractional cents until the portfolio payment.
export function passiveFundBase(marketValue: number) {
  return new Decimal(marketValue).times(0.30).toNumber()
}

/**
 * Stocks Calculator - Calculates Zakat on various investment assets
 * - Active trading stocks: 100% of market value is zakatable if hawl is met
 * - Passive investments: Zakatable amount varies based on selected calculation method
 * - Dividends: 100% of earnings are zakatable if hawl is met
 * - Investment funds: 100% of value for active funds, partial for passive funds
 * - Different calculation methods for passive investments: market value, 25% rule, or purification method
 * - Applies standard 2.5% Zakat rate on zakatable amounts
 */

// Stock-specific interfaces
export interface StockHolding {
  symbol: string
  fxFallback?: boolean
  shares: number
  currentPrice: number
  marketValue: number
  zakatDue: number
  lastUpdated?: string
  currency?: string
  source?: string
  marketTime?: string
  isStale?: boolean
}

export interface StockValues {
  // Active Trading
  activeStocks: StockHolding[]

  // Passive Investments
  passiveInvestments?: {
    version: string
    method: 'quick' | 'detailed'
    investments: Array<{
      id: string
      name: string
      shares: number
      pricePerShare: number
      marketValue: number
    }>
    marketValue: number
    zakatableValue: number
    hawlStatus: {
      isComplete: boolean
      startDate?: string
      endDate?: string
    }
    displayProperties: {
      currency: string
      method: string
      totalLabel: string
    }
  }

  // Legacy fields (maintained for backward compatibility)
  total_dividend_earnings?: number
  fund_value?: number
  is_passive_fund?: boolean
  market_value: number
  zakatable_value: number
}

export interface StockPrices {
  prices: Record<string, number>
  lastUpdated?: Date
  currency?: string
}

export const stocks: AssetType = {
  id: 'stocks',
  name: 'Stocks & Investments',
  color: '#10B981', // Emerald color

  calculateTotal: (values: StockValues): number => {
    if (!values) return 0

    // Active Trading Stocks - Use marketValue which is already calculated
    const activeValue = activeTotal(values.activeStocks)

    // Passive Investments - Use stored marketValue
    const passiveValue = values.passiveInvestments && Number.isFinite(values.passiveInvestments.marketValue)
      ? values.passiveInvestments.marketValue
      : 0

    // Dividends - Use safe calculation
    const dividendValue = safeCalculate(values.total_dividend_earnings)

    // Investment Funds - Use safe calculation
    const fundValue = safeCalculate(values.fund_value)

    // Return total, ensuring it's a valid number
    const total = activeValue + passiveValue + dividendValue + fundValue
    return Number.isFinite(total) ? total : 0
  },

  calculateZakatable: (values: StockValues, _prices: StockPrices | undefined, hawlMet: boolean): number => {
    if (!values || !hawlMet) return 0

    // Active Trading Stocks - Full amount is zakatable
    const activeValue = activeTotal(values.activeStocks)
    const activeZakatable = hawlMet ? activeValue : 0

    // Passive Investments - Use stored zakatable value
    const passiveZakatable = hawlMet && values.passiveInvestments?.zakatableValue
      ? values.passiveInvestments.zakatableValue
      : 0

    // Dividends - Full amount is zakatable
    const dividendValue = safeCalculate(values.total_dividend_earnings)
    const dividendZakatable = hawlMet ? dividendValue : 0

    // Investment Funds - Apply 30% rule for passive funds
    const fundValue = safeCalculate(values.fund_value)
    const fundZakatable = hawlMet
      ? (values.is_passive_fund ? passiveFundBase(fundValue) : fundValue)
      : 0

    // Return total zakatable amount, ensuring it's a valid number
    const total = activeZakatable + passiveZakatable + dividendZakatable + fundZakatable
    return Number.isFinite(total) ? total : 0
  },

  getBreakdown: (values: StockValues, _prices: StockPrices | undefined, hawlMet: boolean): AssetBreakdown => {
    if (!values) {
      return {
        total: 0,
        zakatable: 0,
        zakatDue: 0,
        items: {}
      }
    }

    // Active Trading Stocks - Calculate from activeStocks array
    const activeValue = activeTotal(values.activeStocks)
    const activeZakatable = hawlMet ? activeValue : 0
    const activeZakatDue = activeZakatable * ZAKAT_RATE

    // Passive Investments - Use values directly from passiveInvestments state
    const passiveValue = values.passiveInvestments?.marketValue || 0
    const passiveZakatable = hawlMet ? (values.passiveInvestments?.zakatableValue || 0) : 0
    const passiveZakatDue = passiveZakatable * ZAKAT_RATE
    const passiveMethod = values.passiveInvestments?.method || 'detailed'

    // Dividends - Zakat is 2.5% of total earnings
    const dividendValue = safeCalculate(values.total_dividend_earnings)
    const dividendZakatable = hawlMet ? dividendValue : 0
    const dividendZakatDue = dividendZakatable * ZAKAT_RATE

    // Investment Funds
    const fundValue = safeCalculate(values.fund_value)
    const fundZakatable = hawlMet
      ? (values.is_passive_fund ? passiveFundBase(fundValue) : fundValue)
      : 0
    const fundZakatDue = fundZakatable * ZAKAT_RATE

    // Calculate totals
    const total = activeValue + passiveValue + dividendValue + fundValue
    const zakatable = activeZakatable + passiveZakatable + dividendZakatable + fundZakatable
    const zakatDue = zakatable * ZAKAT_RATE

    // Create breakdown with detailed information
    const items: Record<string, AssetBreakdownItem> = {
      active_trading: {
        value: activeValue,
        isZakatable: hawlMet,
        zakatable: activeZakatable,
        zakatDue: activeZakatDue,
        label: 'Actively Traded Stocks',
        tooltip: 'Full market value is zakatable'
      },
      passive_investments: {
        value: passiveValue,
        isZakatable: hawlMet,
        zakatable: passiveZakatable,
        zakatDue: passiveZakatDue,
        label: `Passive Investments (${passiveMethod === 'quick' ? '30% Rule' : 'CRI Method'})`,
        tooltip: passiveMethod === 'quick'
          ? '30% of market value is zakatable'
          : 'Based on company financials'
      },
      dividends: {
        value: dividendValue,
        isZakatable: hawlMet,
        zakatable: dividendZakatable,
        zakatDue: dividendZakatDue,
        label: 'Total Dividend Earnings',
        tooltip: 'Full dividend amount is zakatable'
      },
      investment_funds: {
        value: fundValue,
        isZakatable: hawlMet,
        zakatable: fundZakatable,
        zakatDue: fundZakatDue,
        label: values.is_passive_fund ? 'Passive Investment Funds (30% Rule)' : 'Active Investment Funds',
        tooltip: values.is_passive_fund
          ? '30% of fund value is zakatable'
          : 'Full fund value is zakatable'
      }
    }

    return {
      total,
      zakatable,
      zakatDue,
      items
    }
  }
}