import { StateCreator } from 'zustand'
import { NisabData, ZakatState } from '../types'
import { MetalPrices } from './metals.types'
import { nisabThresholds } from '@/lib/zakat'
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
      const { nisabValue: threshold } = nisabThresholds(prices.gold, prices.silver)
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

    getNisabStatus: () => get().getBreakdown().nisabStatus,
    meetsNisab: () => get().getBreakdown().combined.meetsNisab
  }
}
