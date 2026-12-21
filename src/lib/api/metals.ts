import { FALLBACK_METAL_DATE, getFallbackMetalPrices } from '@/lib/constants/metals'
import type { MetalPrices } from '@/store/modules/metals.types'

export function backupMetalPrices(currency: string): MetalPrices {
  return {
    ...getFallbackMetalPrices(currency), currency, isCache: true,
    source: 'fallback', fxFallback: currency !== 'USD', lastUpdated: new Date(FALLBACK_METAL_DATE)
  }
}

export async function fetchMetalPrices(currency = 'USD', { refresh = false } = {}): Promise<MetalPrices> {
  const params = new URLSearchParams({ currency, refresh: String(refresh) })
  try {
    const response = await fetch(`/api/prices/metals?${params}`, {
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    })
    if (!response.ok) throw new Error(`Price request failed (${response.status})`)
    const data = await response.json()
    if (data.currency !== currency || ![data.gold, data.silver].every(n => Number.isFinite(n) && n > 0)
      || !Number.isFinite(Date.parse(data.lastUpdated))) throw new Error('Invalid metal prices')
    return {
      gold: data.gold, silver: data.silver, currency, lastUpdated: new Date(data.lastUpdated),
      fxFallback: Boolean(data.fxFallback), isCache: Boolean(data.isCache), source: data.isFallback ? 'fallback' : data.source
    }
  } catch {
    return backupMetalPrices(currency)
  }
}
