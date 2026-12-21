import { StockValues, StockPrices, StockHolding } from '@/lib/assets/stocks'
import { initialStockPrices, DEFAULT_HAWL_STATUS } from '../constants'
import { getAssetType } from '@/lib/assets/registry'
import { getStockPrice, getBatchStockPrices } from '@/lib/api/stocks'
import { Investment, PassiveCalculations } from '@/lib/assets/types'
import { StateCreator } from 'zustand'
import { ZakatState, ActiveStock } from '../types'
import { NISAB, ZAKAT_RATE } from '@/lib/constants'
import { roundCurrency } from '@/lib/utils/currency'

import { getFallbackRate } from '@/lib/constants/currency'

export interface PassiveInvestmentStateV1 {
  version: '1.0'
  investments: Array<{
    id: string
    name: string
    shares: number
    pricePerShare: number
    marketValue: number
  }>
  method: 'quick' | 'detailed'
  marketValue: number
  zakatableValue: number
  companyData?: {
    cash: number
    receivables: number
    inventory: number
    totalShares: number
    yourShares: number
    displayProperties?: {
      currency: string
      sharePercentage: number
    }
  }
}

export interface PassiveInvestmentStateV2 extends Omit<PassiveInvestmentStateV1, 'version'> {
  version: '2.0'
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

export type PassiveInvestmentState = PassiveInvestmentStateV2

// Add type for current state to handle migration cases
type CurrentPassiveInvestmentState = Partial<PassiveInvestmentState> & {
  version?: '1.0' | '2.0'
  method: 'quick' | 'detailed'
  investments?: Investment[]
  marketValue?: number
  zakatableValue?: number
  companyData?: {
    cash: number
    receivables: number
    inventory: number
    totalShares: number
    yourShares: number
    displayProperties?: {
      currency: string
      sharePercentage: number
    }
  }
  hawlStatus?: {
    isComplete: boolean
    startDate?: string
    endDate?: string
  }
  displayProperties?: {
    currency: string
    method: string
    totalLabel: string
  }
}

type Version = '1.0' | '2.0';

const migratePassiveInvestments = (state: CurrentPassiveInvestmentState): PassiveInvestmentState | undefined => {
  if (!state) return undefined

  try {
    // Handle unversioned state (pre-versioning)
    if (!state.version) {
      return {
        version: '2.0' as const,
        investments: Array.isArray(state.investments) ? state.investments : [{
          id: Date.now().toString(),
          name: '',
          shares: 0,
          pricePerShare: 0,
          marketValue: 0
        }],
        method: typeof state.method === 'string' && ['quick', 'detailed'].includes(state.method)
          ? state.method
          : 'quick',
        marketValue: typeof state.marketValue === 'number' ? state.marketValue : 0,
        zakatableValue: typeof state.zakatableValue === 'number' ? state.zakatableValue : 0,
        companyData: state.companyData || undefined,
        hawlStatus: {
          isComplete: false,
          startDate: new Date().toISOString(),
        },
        displayProperties: {
          currency: 'USD',
          method: state.method === 'quick' ? '30% Rule' : 'CRI Method',
          totalLabel: state.method === 'quick' ? 'Total Investments' : 'Total Company Assets'
        }
      }
    }

    // Migrate from V1 to V2
    const version = state.version as Version;
    if (version === '1.0') {
      const v2State: PassiveInvestmentState = {
        version: '2.0' as const,
        investments: Array.isArray(state.investments) ? state.investments : [{
          id: Date.now().toString(),
          name: '',
          shares: 0,
          pricePerShare: 0,
          marketValue: 0
        }],
        method: typeof state.method === 'string' && ['quick', 'detailed'].includes(state.method)
          ? state.method
          : 'quick',
        marketValue: typeof state.marketValue === 'number' ? state.marketValue : 0,
        zakatableValue: typeof state.zakatableValue === 'number' ? state.zakatableValue : 0,
        companyData: state.companyData,
        hawlStatus: {
          isComplete: false,
          startDate: new Date().toISOString(),
        },
        displayProperties: {
          currency: 'USD',
          method: state.method === 'quick' ? '30% Rule' : 'CRI Method',
          totalLabel: state.method === 'quick' ? 'Total Investments' : 'Total Company Assets'
        }
      }
      return v2State
    }

    // For V2, validate and sanitize the data
    if (version === '2.0') {
      return {
        version: '2.0' as const,
        investments: Array.isArray(state.investments) ? state.investments : [],
        method: typeof state.method === 'string' && ['quick', 'detailed'].includes(state.method)
          ? state.method
          : 'quick',
        marketValue: typeof state.marketValue === 'number' ? state.marketValue : 0,
        zakatableValue: typeof state.zakatableValue === 'number' ? state.zakatableValue : 0,
        companyData: state.companyData || undefined,
        hawlStatus: {
          isComplete: typeof state.hawlStatus?.isComplete === 'boolean'
            ? state.hawlStatus.isComplete
            : false,
          startDate: state.hawlStatus?.startDate || new Date().toISOString(),
          endDate: state.hawlStatus?.endDate
        },
        displayProperties: {
          currency: typeof state.displayProperties?.currency === 'string'
            ? state.displayProperties.currency
            : 'USD',
          method: state.method === 'quick' ? '30% Rule' : 'CRI Method',
          totalLabel: state.method === 'quick' ? 'Total Investments' : 'Total Company Assets'
        }
      }
    }

    // If version is not recognized, return undefined to trigger default state
    return undefined
  } catch (_error) {
    console.error('Error migrating passive investments state:', _error)
    return undefined
  }
}

export interface StocksSlice {
  // State
  stockValues: StockValues
  stockPrices: StockPrices
  stockHawlMet: boolean
  passiveInvestments?: CurrentPassiveInvestmentState

  // Active Trading Actions
  addActiveStock: (symbol: string, shares: number, manualPrice?: number, currency?: string) => Promise<void>
  updateActiveStock: (symbol: string, shares: number) => Promise<void>
  removeActiveStock: (symbol: string) => void
  updateStockPrices: (targetCurrency?: string, fromCurrency?: string) => Promise<void>

  // Legacy Actions
  setStockValue: (key: keyof StockValues, value: number | boolean) => void
  resetStockValues: () => void
  setStockPrices: (prices: StockPrices) => void
  setStockHawl: (value: boolean) => void

  // Getters
  getTotalStocks: () => number
  getTotalZakatableStocks: () => number
  getActiveStocksBreakdown: () => {
    stocks: StockHolding[]
    total: {
      marketValue: number
      zakatDue: number
    }
  }
  getStocksBreakdown: () => {
    total: number
    zakatable: number
    zakatDue: number
    items: Record<string, {
      value: number
      isZakatable: boolean
      zakatable: number
      zakatDue: number
      label: string
      tooltip: string
      percentage: number
    }>
  }

  // Add Passive Investment Actions
  updatePassiveInvestments: (
    method: 'quick' | 'detailed',
    data?: {
      investments?: Investment[]
      companyData?: {
        cash: number
        receivables: number
        inventory: number
        totalShares: number
        yourShares: number
      }
    },
    calculations?: PassiveCalculations
  ) => void

  // Add loading state
  isLoading: boolean
  lastError: string | null

  // Add nisab check
  meetsNisabThreshold: () => boolean
}

// Initial state
const initialStockValues: StockValues = {
  // Active Trading 
  activeStocks: [],

  // Required fields
  market_value: 0,
  zakatable_value: 0,

  // Optional fields
  total_dividend_earnings: 0,
  fund_value: 0,
  is_passive_fund: false
}

export const createStocksSlice: StateCreator<ZakatState, [], [], any> = (set, get) => ({
  // Add initial state for loading
  isLoading: false,
  lastError: null,

  // Initial state
  stockValues: initialStockValues,
  stockPrices: initialStockPrices,
  stockHawlMet: DEFAULT_HAWL_STATUS.stocks,
  passiveInvestments: {
    version: '2.0',
    method: 'quick',
    investments: [{
      id: Date.now().toString(),
      name: '',
      shares: 0,
      pricePerShare: 0,
      marketValue: 0
    }],
    marketValue: 0,
    zakatableValue: 0,
    hawlStatus: {
      isComplete: false,
      startDate: new Date().toISOString(),
    },
    displayProperties: {
      currency: 'USD',
      method: '30% Rule',
      totalLabel: 'Total Investments'
    }
  },

  // Active Trading Actions
  addActiveStock: async (symbol: string, shares: number, manualPrice?: number, currency = get().currency) => {
    symbol = symbol.trim().toUpperCase()
    if (!symbol || !Number.isFinite(shares) || shares <= 0) throw new Error('Invalid symbol or shares')
    const startCurrency = get().currency
    const quote = manualPrice === undefined
      ? await getStockPrice(symbol, currency)
      : { price: manualPrice, source: 'manual', lastUpdated: new Date().toISOString(), marketTime: undefined }
    if (startCurrency !== get().currency) throw new Error('Currency changed. Please try again.')
    if (!Number.isFinite(quote.price) || quote.price <= 0) throw new Error('Invalid price')
    const marketValue = roundCurrency(shares * quote.price)
    const holding = {
      symbol, shares, currency, currentPrice: quote.price, marketValue,
      zakatDue: roundCurrency(marketValue * ZAKAT_RATE), source: quote.source,
      lastUpdated: quote.lastUpdated, marketTime: quote.marketTime
    }
    set(state => {
      const activeStocks = [...state.stockValues.activeStocks]
      const index = activeStocks.findIndex(stock => stock.symbol.toUpperCase() === symbol)
      if (index === -1) activeStocks.push(holding)
      else activeStocks[index] = holding
      const total = roundCurrency(activeStocks.reduce((sum, stock) => sum + stock.marketValue, 0))
      return { stockValues: {
        ...state.stockValues, activeStocks, market_value: total, zakatable_value: state.stockHawlMet ? total : 0
      } }
    })
  },

  updateActiveStock: async (symbol: string, shares: number) => {
    const existing = get().stockValues.activeStocks.find(stock => stock.symbol === symbol.toUpperCase())
    await get().addActiveStock(symbol, shares, existing?.source === 'manual' ? existing.currentPrice : undefined)
  },

  removeActiveStock: (symbol: string) => {
    set((state) => {
      const updatedStocks = state.stockValues.activeStocks.filter(s => s.symbol !== symbol)
      const totalValue = updatedStocks.reduce((sum, s) => sum + (s.marketValue || 0), 0)

      return {
        stockValues: {
          ...state.stockValues,
          activeStocks: updatedStocks,
          market_value: totalValue,
          zakatable_value: state.stockHawlMet ? totalValue : 0
        }
      }
    })
  },

  updateStockPrices: async (currency = get().currency, fromCurrency?: string) => {
    const startCurrency = get().currency
    const stocks = get().stockValues.activeStocks
    if (!stocks.length) return
    const symbols = stocks.filter(stock => stock.source !== 'manual').map(stock => stock.symbol)
    const quotes = await getBatchStockPrices(symbols, currency)
    if (startCurrency !== get().currency) return
    const failed: string[] = []
    set(state => {
      const activeStocks = state.stockValues.activeStocks.map(stock => {
        const manual = stock.source === 'manual'
        const quote = manual ? undefined : quotes.find(q => q.symbol === stock.symbol.toUpperCase())
        const originalCurrency = stock.currency || fromCurrency || startCurrency
        if (!quote && !manual) failed.push(stock.symbol)
        const rate = getFallbackRate(originalCurrency, currency)
        if (!quote && !rate) return { ...stock, isStale: true }
        const price = quote ? quote.price : stock.currentPrice * (rate ?? 1)
        const marketValue = roundCurrency(stock.shares * price)
        return {
          ...stock, currentPrice: price, currency, marketValue,
          zakatDue: roundCurrency(marketValue * ZAKAT_RATE),
          lastUpdated: quote?.lastUpdated ?? stock.lastUpdated,
          source: quote?.source ?? stock.source,
          marketTime: quote ? quote.marketTime : stock.marketTime,
          isStale: !quote && !manual
        }
      })
      const total = roundCurrency(activeStocks.reduce((sum, stock) => sum + stock.marketValue, 0))
      return { stockValues: {
        ...state.stockValues, activeStocks, market_value: total, zakatable_value: state.stockHawlMet ? total : 0
      } }
    })
    if (failed.length) throw new Error('Previous prices retained for ' + failed.join(', '))
  },

  // Legacy Actions
  setStockValue: (key: keyof StockValues, value: number | boolean) => {
    set((state) => ({
      stockValues: {
        ...state.stockValues,
        [key]: value
      }
    }))
  },

  resetStockValues: () => {
    set({
      stockValues: {
        ...initialStockValues,
        passiveInvestments: {
          version: '2.0',
          method: 'quick',
          investments: [{
            id: Date.now().toString(),
            name: '',
            shares: 0,
            pricePerShare: 0,
            marketValue: 0
          }],
          marketValue: 0,
          zakatableValue: 0,
          hawlStatus: {
            isComplete: false,
            startDate: new Date().toISOString(),
          },
          displayProperties: {
            currency: 'USD',
            method: '30% Rule',
            totalLabel: 'Total Investments'
          }
        }
      },
      stockHawlMet: DEFAULT_HAWL_STATUS.stocks,
      passiveInvestments: undefined
    })
  },

  setStockPrices: (prices: StockPrices) => set({ stockPrices: prices }),

  setStockHawl: (value: boolean) => set({ stockHawlMet: value }),

  // Getters
  getTotalStocks: () => {
    const state = get()

    // Get active stocks total
    const activeTotal = Array.isArray(state.stockValues?.activeStocks)
      ? state.stockValues.activeStocks.reduce(
        (sum: number, stock: ActiveStock) => sum + (Number.isFinite(stock.marketValue) ? stock.marketValue : 0),
        0
      )
      : 0

    // Get passive investments total from new state structure
    const passiveTotal = state.stockValues?.passiveInvestments?.marketValue || 0

    // Get dividend total
    const dividendTotal = state.stockValues?.total_dividend_earnings || 0

    // Return total, ensuring it's a valid number
    const total = activeTotal + passiveTotal + dividendTotal
    return Number.isFinite(total) ? roundCurrency(total) : 0
  },

  getTotalZakatableStocks: () => {
    const state = get()
    if (!state.stockHawlMet) return 0

    // Get active stocks total (fully zakatable)
    const activeTotal = Array.isArray(state.stockValues?.activeStocks)
      ? state.stockValues.activeStocks.reduce(
        (sum: number, stock: ActiveStock) => sum + (Number.isFinite(stock.marketValue) ? stock.marketValue : 0),
        0
      )
      : 0

    // Get passive investments zakatable amount
    const passiveZakatable = state.stockValues?.passiveInvestments?.zakatableValue || 0

    // Get dividend total (fully zakatable)
    const dividendTotal = state.stockValues?.total_dividend_earnings || 0

    // Return total zakatable amount
    const total = activeTotal + passiveZakatable + dividendTotal
    return Number.isFinite(total) ? roundCurrency(total) : 0
  },

  getActiveStocksBreakdown: () => {
    const state = get()
    const stocks = state.stockValues.activeStocks.map(stock => ({
      ...stock,
      shares: typeof stock.shares === 'number' ? stock.shares : 0,
      currentPrice: typeof stock.currentPrice === 'number' ? stock.currentPrice : 0,
      marketValue: typeof stock.marketValue === 'number' ? stock.marketValue : 0,
      zakatDue: typeof stock.zakatDue === 'number' ? stock.zakatDue : 0
    }))

    const total = {
      marketValue: stocks.reduce((sum, stock) => sum + (isFinite(stock.marketValue) ? stock.marketValue : 0), 0),
      zakatDue: stocks.reduce((sum, stock) => sum + (isFinite(stock.zakatDue) ? stock.zakatDue : 0), 0)
    }

    return { stocks, total }
  },

  getStocksBreakdown: () => {
    const state = get()
    const total = state.getTotalStocks()
    const zakatable = state.getTotalZakatableStocks()
    const zakatDue = roundCurrency(zakatable * ZAKAT_RATE)

    const items: Record<string, {
      value: number
      isZakatable: boolean
      zakatable: number
      zakatDue: number
      label: string
      tooltip: string
      percentage: number
    }> = {}

    // Add active trading stocks
    if (Array.isArray(state.stockValues?.activeStocks) && state.stockValues.activeStocks.length > 0) {
      items.active_trading = {
        value: state.stockValues.activeStocks.reduce((sum, stock) =>
          sum + (Number.isFinite(stock.marketValue) ? stock.marketValue : 0), 0),
        isZakatable: state.stockHawlMet,
        zakatable: state.stockHawlMet ? state.stockValues.activeStocks.reduce((sum, stock) =>
          sum + (Number.isFinite(stock.marketValue) ? stock.marketValue : 0), 0) : 0,
        zakatDue: state.stockHawlMet ? roundCurrency(state.stockValues.activeStocks.reduce((sum, stock) =>
          sum + (Number.isFinite(stock.marketValue) ? stock.marketValue : 0), 0) * ZAKAT_RATE) : 0,
        label: 'Active Trading',
        tooltip: 'Full market value is zakatable',
        percentage: total > 0 ? roundCurrency((state.stockValues.activeStocks.reduce((sum, stock) =>
          sum + (Number.isFinite(stock.marketValue) ? stock.marketValue : 0), 0) / total) * 100) : 0
      }
    }

    // Add passive investments (only if they have a non-zero value)
    if (state.stockValues?.passiveInvestments && state.stockValues.passiveInvestments.marketValue > 0) {
      const passiveValue = state.stockValues.passiveInvestments.marketValue
      const passiveZakatable = state.stockValues.passiveInvestments.zakatableValue
      const method = state.stockValues.passiveInvestments.method

      items.passive_investments = {
        value: passiveValue,
        isZakatable: state.stockHawlMet,
        zakatable: state.stockHawlMet ? passiveZakatable : 0,
        zakatDue: state.stockHawlMet ? roundCurrency(passiveZakatable * ZAKAT_RATE) : 0,
        label: `Passive Investments (${method === 'quick' ? '30% Rule' : 'CRI Method'})`,
        tooltip: method === 'quick'
          ? '30% of market value is zakatable'
          : 'Based on company financials',
        percentage: total > 0 ? roundCurrency((passiveValue / total) * 100) : 0
      }
    }

    // Add dividend earnings
    const dividendValue = state.stockValues?.total_dividend_earnings || 0
    if (dividendValue > 0) {
      items.dividends = {
        value: dividendValue,
        isZakatable: state.stockHawlMet,
        zakatable: state.stockHawlMet ? dividendValue : 0,
        zakatDue: state.stockHawlMet ? roundCurrency(dividendValue * ZAKAT_RATE) : 0,
        label: 'Dividend Earnings',
        tooltip: 'Full dividend amount is zakatable',
        percentage: total > 0 ? roundCurrency((dividendValue / total) * 100) : 0
      }
    }

    // Add default item if no stocks at all
    if (Object.keys(items).length === 0) {
      items.stocks = {
        value: 0,
        isZakatable: false,
        zakatable: 0,
        zakatDue: 0,
        label: 'Stocks',
        tooltip: 'No stocks added yet',
        percentage: 0
      }
    }

    return {
      total,
      zakatable,
      zakatDue,
      items
    }
  },

  updatePassiveInvestments: (
    method: 'quick' | 'detailed',
    data?: {
      investments?: Investment[]
      companyData?: {
        cash: number
        receivables: number
        inventory: number
        totalShares: number
        yourShares: number
      }
    },
    calculations?: PassiveCalculations
  ) => {
    try {
      const currentState = get().stockValues.passiveInvestments
      const newState: PassiveInvestmentState = {
        version: '2.0',
        method,
        investments: Array.isArray(data?.investments) ? data.investments : (currentState?.investments || []),
        marketValue: typeof calculations?.marketValue === 'number'
          ? calculations.marketValue
          : (currentState?.marketValue || 0),
        zakatableValue: typeof calculations?.zakatableValue === 'number'
          ? calculations.zakatableValue
          : (currentState?.zakatableValue || 0),
        hawlStatus: currentState?.hawlStatus || {
          isComplete: false,
          startDate: new Date().toISOString(),
        },
        displayProperties: {
          currency: currentState?.displayProperties?.currency || 'USD',
          method: method === 'quick' ? '30% Rule' : 'CRI Method',
          totalLabel: method === 'quick' ? 'Total Investments' : 'Total Company Assets'
        }
      }

      // If we have company data, add it to the state properly
      if (data?.companyData) {
        // Create a separate companyData object to add to state
        const companyDataToAdd = {
          cash: data.companyData.cash,
          receivables: data.companyData.receivables,
          inventory: data.companyData.inventory,
          totalShares: data.companyData.totalShares,
          yourShares: data.companyData.yourShares,
          displayProperties: {
            currency: currentState?.displayProperties?.currency || 'USD',
            sharePercentage: data.companyData.yourShares / data.companyData.totalShares * 100
          }
        };

        // Handle this separately since it's not in the type
        (newState as any).companyData = companyDataToAdd;
      }

      const migratedState = migratePassiveInvestments(newState)
      if (!migratedState) {
        console.error('Failed to create valid passive investments state')
        return
      }

      // Update state and trigger recalculations
      const updatedState: Partial<ZakatState> = {
        stockValues: {
          ...get().stockValues,
          passiveInvestments: migratedState,
          // Update legacy fields for compatibility
          market_value: migratedState.marketValue,
          zakatable_value: migratedState.zakatableValue
        },
        // Use a type assertion to avoid the type error
        passiveInvestments: migratedState as any
      }

      // Get updated totals
      const stockAsset = getAssetType('stocks')
      if (stockAsset) {
        const newTotal = stockAsset.calculateTotal(updatedState.stockValues!, get().stockPrices)
        const newZakatable = stockAsset.calculateZakatable(
          updatedState.stockValues!,
          get().stockPrices,
          get().stockHawlMet
        )

        if (updatedState.stockValues) {
          updatedState.stockValues.market_value = newTotal
          updatedState.stockValues.zakatable_value = newZakatable
        }
      }

      // Instead of returning the state directly, use set() with the state
      set(updatedState)
    } catch (error) {
      console.error('Error updating passive investments:', error)
    }
  },

  meetsNisabThreshold: () => {
    const state = get()

    // Get metal prices from the metals slice
    const metalPrices = state.metalPrices || { gold: 0, silver: 0 }

    // Calculate nisab thresholds
    const goldNisab = NISAB.GOLD.GRAMS * metalPrices.gold
    const silverNisab = NISAB.SILVER.GRAMS * metalPrices.silver

    // Use the lower of the two nisab values
    const nisabThreshold = Math.min(goldNisab, silverNisab)

    // Get total stock value
    const totalStockValue = state.getTotalStocks()

    return totalStockValue >= nisabThreshold
  }
}) 