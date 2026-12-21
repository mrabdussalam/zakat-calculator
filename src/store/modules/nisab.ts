import { StateCreator } from 'zustand'
import { NisabData, ZakatState } from '../types'
import { NISAB } from '../constants'
import { MetalPrices } from './metals.types'
import { calculateNisabThreshold } from '../utils/nisabUtils'
import { fetchMetalPrices } from '@/lib/api/metals'

export interface NisabSlice {
  // State
  nisabData?: NisabData
  isFetchingNisab: boolean
  fetchError?: string

  // Actions
  fetchNisabData: () => Promise<void>
  updateNisabWithPrices: (prices: MetalPrices) => boolean
  forceRefreshNisabForCurrency: (currency: string) => Promise<boolean>

  // Getters
  getNisabStatus: () => {
    meetsNisab: boolean
    totalValue: number
    nisabValue: number
    thresholds: {
      gold: number
      silver: number
    }
    currency: string
  }
  meetsNisab: () => boolean
}

export const createNisabSlice: StateCreator<
  ZakatState,
  [],
  [],
  NisabSlice
> = (set, get) => {
  const requests = new Map<string, Promise<boolean>>()
  function load(currency: string, refresh: boolean) {
    const pending = requests.get(currency)
    if (pending) return pending
    set({ isFetchingNisab: true, fetchError: undefined })
    const request = fetchMetalPrices(currency, { refresh }).then(prices => {
      if (get().currency !== currency) return false
      const previous = get().metalPrices
      if (prices.source === 'fallback' && previous.currency === currency &&
        previous.gold > 0 && previous.silver > 0 && previous.source &&
        previous.source !== 'fallback' &&
        new Date(previous.lastUpdated) > prices.lastUpdated) {
        get().setMetalPrices({ ...previous, isCache: true, source: 'fallback' })
      } else {
        get().setMetalPrices(prices)
      }
      return prices.source !== 'fallback'
    }).catch(() => {
      if (get().currency === currency) set({ fetchError: 'Metal prices unavailable in ' + currency })
      return false
    }).finally(() => {
      requests.delete(currency)
      if (get().currency === currency) set({ isFetchingNisab: false })
    })
    requests.set(currency, request)
    return request
  }

  return {
    nisabData: undefined,
    isFetchingNisab: false,
    fetchError: undefined,

    updateNisabWithPrices: (prices: MetalPrices) => {
      if (!prices?.currency || ![prices.gold, prices.silver].every(n => Number.isFinite(n) && n > 0)) return false
      const threshold = calculateNisabThreshold(prices.gold, prices.silver)
      const source = prices.source || 'calculated-from-prices'
      set({
        nisabData: {
          nisabThreshold: threshold,
          silverPrice: prices.silver,
          timestamp: new Date(prices.lastUpdated).toISOString(),
          source,
          currency: prices.currency
        },
        fetchError: undefined
      })
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nisab-updated', {
          detail: { currency: prices.currency, source, threshold, immediate: true }
        }))
      }
      return true
    },

    fetchNisabData: async () => { await load(get().currency, false) },
    forceRefreshNisabForCurrency: currency => load(currency, true),

    // Get nisab status
    getNisabStatus: () => {
      const state = get();
      const nisabData = state.nisabData;
      const currency = state.currency || 'USD';

      // Default values
      const defaultStatus = {
        meetsNisab: false,
        totalValue: 0,
        nisabValue: 0,
        thresholds: {
          gold: 0,
          silver: 0
        },
        currency
      };

      if (!nisabData) return defaultStatus;

      // Calculate total zakatable value using available getters
      // Ensure we handle potential complex return types by extracting only the numeric values we need
      const totalCash = typeof state.getTotalZakatableCash === 'function'
        ? state.getTotalZakatableCash() : 0;

      // Some getters might return objects instead of numbers, handle both cases
      const metalsZakatable = typeof state.getMetalsZakatable === 'function'
        ? state.getMetalsZakatable()
        : 0;
      const totalMetals = typeof metalsZakatable === 'number'
        ? metalsZakatable
        : (metalsZakatable && typeof metalsZakatable === 'object' && 'total' in metalsZakatable)
          ? (metalsZakatable as any).total
          : 0;

      const totalStocks = typeof state.getTotalZakatableStocks === 'function'
        ? state.getTotalZakatableStocks()
        : 0;

      // Use appropriate getters based on what's available in the state
      const totalRetirement = typeof state.getRetirementTotal === 'function'
        ? state.getRetirementTotal()
        : 0;

      const totalRealEstate = typeof state.getRealEstateTotal === 'function'
        ? state.getRealEstateTotal()
        : 0;

      const totalCrypto = typeof state.getTotalZakatableCrypto === 'function'
        ? state.getTotalZakatableCrypto()
        : 0;

      // Sum all the assets for total value, ensuring we only add numbers
      const totalValue = totalCash + totalMetals + totalStocks + totalRetirement + totalRealEstate + totalCrypto;

      // Determine if meets nisab
      const meetsNisab = totalValue >= nisabData.nisabThreshold;

      // Calculate gold and silver thresholds
      const goldPrice = state.metalPrices?.gold || 0;
      const silverPrice = state.metalPrices?.silver || nisabData.silverPrice || 0;

      const goldThreshold = NISAB.GOLD.GRAMS * goldPrice;
      const silverThreshold = NISAB.SILVER.GRAMS * silverPrice;

      return {
        meetsNisab,
        totalValue,
        nisabValue: nisabData.nisabThreshold,
        thresholds: {
          gold: goldThreshold,
          silver: silverThreshold
        },
        currency: nisabData.currency || currency
      };
    },

    // Simplified check if meets nisab
    meetsNisab: () => {
      const status = get().getNisabStatus();
      return status.meetsNisab;
    }
  }
}
