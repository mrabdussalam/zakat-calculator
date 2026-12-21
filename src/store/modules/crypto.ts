import { StateCreator } from 'zustand'
import { ZakatState } from '../types'
import { ZAKAT_RATE } from '@/lib/constants'
import { DEFAULT_HAWL_STATUS } from '../constants'
import { getCryptoQuote, CryptoAPIError } from '@/lib/api/crypto'
import { roundCurrency } from '@/lib/utils/currency'
import { CryptoSlice, CryptoValues, CryptoHolding } from './crypto.types'
import { getFallbackRate } from '@/lib/constants/currency'

function holding(symbol: string, quantity: number, quote: Awaited<ReturnType<typeof getCryptoQuote>>): CryptoHolding {
  const marketValue = roundCurrency(quantity * quote.price)
  return {
    symbol, name: quote.name, coinId: quote.coinId, quantity, currentPrice: quote.price, marketValue,
    zakatDue: roundCurrency(marketValue * ZAKAT_RATE), currency: quote.currency,
    isFallback: quote.isFallback, source: quote.source, lastUpdated: quote.lastUpdated
  }
}

function portfolio(coins: CryptoHolding[], hawlMet: boolean): CryptoValues {
  const total = roundCurrency(coins.reduce((sum, coin) => sum + coin.marketValue, 0))
  return { coins, total_value: total, zakatable_value: hawlMet ? total : 0 }
}

// Initial state
const initialCryptoValues: CryptoValues = {
  coins: [],
  total_value: 0,
  zakatable_value: 0
}

export const createCryptoSlice: StateCreator<
  ZakatState,
  [["zustand/persist", unknown]],
  [],
  CryptoSlice
> = (set, get) => ({
  // Initial state
  cryptoValues: initialCryptoValues,
  cryptoHawlMet: DEFAULT_HAWL_STATUS.crypto,
  isLoading: false,
  lastError: null,

  // Actions
  addCoin: async (symbol, quantity, currency = get().currency) => {
    symbol = symbol.trim().toUpperCase()
    if (!Number.isFinite(quantity) || quantity <= 0) throw new CryptoAPIError('Enter a positive quantity.')
    const startCurrency = get().currency
    set({ isLoading: true, lastError: null })
    try {
      const quote = await getCryptoQuote(symbol, currency)
      if (startCurrency !== get().currency) throw new CryptoAPIError('Currency changed. Please try again.')
      set(state => {
        const coins = state.cryptoValues.coins
        const existing = coins.filter(c => c.symbol === symbol).reduce((sum, c) => sum + c.quantity, 0)
        const next = [...coins.filter(c => c.symbol !== symbol), holding(symbol, existing + quantity, quote)]
        return { cryptoValues: portfolio(next, state.cryptoHawlMet), isLoading: false }
      })
    } catch (error) {
      set({ isLoading: false, lastError: error instanceof Error ? error.message : 'Failed to add coin' })
      throw error
    }
  },

  removeCoin: (symbol: string) => {
    // Set loading state to true
    set({ isLoading: true })

    set((state: ZakatState) => {
      const newCoins = state.cryptoValues.coins.filter(
        (coin: CryptoHolding) => coin.symbol !== symbol.toUpperCase()
      )

      const total = roundCurrency(newCoins.reduce((sum: number, coin: CryptoHolding) => sum + coin.marketValue, 0))

      return {
        cryptoValues: {
          ...state.cryptoValues,
          coins: newCoins,
          total_value: total,
          zakatable_value: state.cryptoHawlMet ? total : 0
        },
        isLoading: false // Set loading state to false after operation
      }
    })
  },

  resetCryptoValues: () => set({
    cryptoValues: initialCryptoValues,
    cryptoHawlMet: DEFAULT_HAWL_STATUS.crypto
  }),

  setCryptoHawl: (value: boolean) => {
    set((state: ZakatState) => ({
      cryptoHawlMet: value,
      cryptoValues: {
        ...state.cryptoValues,
        zakatable_value: value ? state.cryptoValues.total_value : 0
      }
    }))
  },

  updatePrices: async (currency = get().currency) => {
    const startCurrency = get().currency
    const symbols = new Set(get().cryptoValues.coins.map(coin => coin.symbol))
    if (!symbols.size) return
    set({ isLoading: true, lastError: null })
    try {
      const quotes = new Map<string, Awaited<ReturnType<typeof getCryptoQuote>>>()
      for (const symbol of symbols) {
        try {
          quotes.set(symbol, await getCryptoQuote(symbol, currency))
        } catch {
          // Keep the last known price for this symbol and refresh the remaining coins.
        }
      }
      if (get().currency !== startCurrency) return
      const failed = new Set<string>()
      set(state => {
        const coins = state.cryptoValues.coins.map(coin => {
          if (!symbols.has(coin.symbol)) return coin
          const quote = quotes.get(coin.symbol)
          if (!quote || (coin.coinId && coin.coinId !== quote.coinId) || (quote.isFallback && coin.currency === currency && coin.lastUpdated &&
            Date.parse(coin.lastUpdated) > Date.parse(quote.lastUpdated))) {
            failed.add(coin.symbol)
            return { ...coin, isFallback: true }
          }
          return holding(coin.symbol, coin.quantity, quote)
        })
        return { cryptoValues: portfolio(coins, state.cryptoHawlMet) }
      })
      if (failed.size) throw new CryptoAPIError('Previous prices retained for ' + [...failed].join(', '))
    } finally {
      set({ isLoading: false })
    }
  },

  // Implementation of updateCryptoPrices for currency conversion
  updateCryptoPrices: (targetCurrency: string, fromCurrency?: string) => {
    console.log(`Updating crypto prices from ${fromCurrency || 'current'} to ${targetCurrency}`);
    const state = get();

    // Check if we have coins to update
    if (!state.cryptoValues || !Array.isArray(state.cryptoValues.coins) || state.cryptoValues.coins.length === 0) {
      console.warn('Cannot update crypto prices: no coins to update');
      return;
    }

    // Use shared fallback rate conversion function
    const convertValue = (value: number, fromCurr: string, toCurr: string): number => {
      console.log(`Crypto conversion: ${value} ${fromCurr} → ${toCurr}`);

      // If same currency, no conversion needed
      if (fromCurr === toCurr) {
        console.log(`No conversion needed for ${fromCurr} to ${toCurr}`);
        return value;
      }

      // Use shared fallback rate function
      const rate = getFallbackRate(fromCurr, toCurr);

      if (rate !== null) {
        const result = value * rate;
        console.log(`Conversion ${fromCurr} to ${toCurr}: ${value} * ${rate} = ${result}`);
        return result;
      }

      // If conversion not possible, return original value with warning
      console.warn(`No conversion rate found for ${fromCurr} to ${toCurr}, using original value`);
      return value;
    };

    // Update each coin with the new currency
    const updatedCoins = state.cryptoValues.coins.map(coin => {
      // If coin already has this currency or no from currency specified, don't convert
      if (coin.currency === targetCurrency) {
        console.log(`Coin ${coin.symbol} already in ${targetCurrency}, skipping conversion`);
        return coin;
      }

      // Determine the source currency - use the coin's currency if available, otherwise use fromCurrency or default to USD
      const sourceCurrency = coin.currency || fromCurrency || 'USD';
      console.log(`Converting coin ${coin.symbol} from ${sourceCurrency} to ${targetCurrency}`);

      // Convert the coin's values to the new currency
      const convertedPrice = convertValue(coin.currentPrice, sourceCurrency, targetCurrency);
      const convertedMarketValue = convertValue(coin.marketValue, sourceCurrency, targetCurrency);
      const convertedZakatDue = convertValue(coin.zakatDue, sourceCurrency, targetCurrency);

      console.log(`Conversion results for ${coin.symbol}:`, {
        price: `${coin.currentPrice} ${sourceCurrency} → ${convertedPrice} ${targetCurrency}`,
        marketValue: `${coin.marketValue} ${sourceCurrency} → ${convertedMarketValue} ${targetCurrency}`,
        zakatDue: `${coin.zakatDue} ${sourceCurrency} → ${convertedZakatDue} ${targetCurrency}`
      });

      return {
        ...coin,
        currentPrice: convertedPrice,
        marketValue: roundCurrency(convertedMarketValue),
        zakatDue: roundCurrency(convertedZakatDue),
        currency: targetCurrency, // Update the currency property
        sourceCurrency: sourceCurrency // Track the original currency
      };
    });

    // Calculate the new total 
    const newTotal = roundCurrency(updatedCoins.reduce((sum, coin) => sum + coin.marketValue, 0));
    const newZakatable = state.cryptoHawlMet ? newTotal : 0;

    console.log(`Calculated new crypto totals:`, {
      total: newTotal,
      zakatable: newZakatable,
      coins: updatedCoins.map(coin => ({
        symbol: coin.symbol,
        marketValue: coin.marketValue,
        currency: coin.currency
      }))
    });

    // Update the state
    set({
      cryptoValues: {
        coins: updatedCoins,
        total_value: newTotal,
        zakatable_value: newZakatable
      }
    });

    console.log(`Crypto values updated to ${targetCurrency}`, {
      coinCount: updatedCoins.length,
      newTotal,
      newZakatable
    });
  },

  // Getters
  getTotalCrypto: () => {
    const { cryptoValues } = get()
    return cryptoValues.total_value
  },

  getTotalZakatableCrypto: () => {
    const { cryptoValues, cryptoHawlMet } = get()
    return cryptoHawlMet ? cryptoValues.total_value : 0
  },

  getCryptoBreakdown: () => {
    const state = get()
    const total = roundCurrency(state.getTotalCrypto())
    const zakatable = roundCurrency(state.getTotalZakatableCrypto())

    // Ensure coins array exists
    const coins = state.cryptoValues?.coins || []

    // Get the current currency from the state or default to USD
    const currentCurrency = state.currency || 'USD'
    console.log(`Getting crypto breakdown with currency: ${currentCurrency}`)

    return {
      total,
      zakatable,
      zakatDue: roundCurrency(zakatable * ZAKAT_RATE),
      items: coins.reduce((acc: Record<string, {
        value: number;
        isZakatable: boolean;
        zakatable: number;
        zakatDue: number;
        label: string;
        tooltip: string;
        percentage: number;
        isExempt: boolean;
      }>, coin: CryptoHolding) => ({
        ...acc,
        [coin.symbol.toLowerCase()]: {
          value: roundCurrency(coin.marketValue),
          isZakatable: state.cryptoHawlMet,
          zakatable: state.cryptoHawlMet ? roundCurrency(coin.marketValue) : 0,
          zakatDue: state.cryptoHawlMet ? roundCurrency(coin.marketValue * ZAKAT_RATE) : 0,
          label: `${coin.symbol} (${coin.quantity} coins)`,
          tooltip: `${coin.quantity} ${coin.symbol} at ${new Intl.NumberFormat(undefined, {
            style: 'currency',
            currency: coin.currency || currentCurrency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 10
          }).format(coin.currentPrice)} each`,
          percentage: total > 0 ? roundCurrency((coin.marketValue / total) * 100) : 0,
          isExempt: false
        }
      }), {})
    }
  }
}) 