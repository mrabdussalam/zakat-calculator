import { NISAB } from '@/lib/constants'
import { nisabThresholds } from '@/lib/zakat'
import { getMetalQuote } from '@/lib/services/metalQuotes'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const currency = (params.get('currency') || 'USD').toUpperCase()
  const metal = params.get('metal')?.toLowerCase()
  if (metal && metal !== 'gold' && metal !== 'silver') {
    return Response.json({ error: 'Invalid metal type. Must be "gold" or "silver".' }, { status: 400 })
  }
  if (!/^[A-Z]{3}$/.test(currency)) return Response.json({ error: 'Invalid currency' }, { status: 400 })

  try {
    const quote = await getMetalQuote(currency, params.get('refresh') === 'true')
    const { thresholds: { gold, silver }, nisabValue } = nisabThresholds(quote.gold, quote.silver)
    return Response.json({
      nisabThreshold: nisabValue,
      thresholds: { gold, silver },
      currency,
      timestamp: quote.lastUpdated,
      source: quote.source,
      isFallback: quote.isFallback,
      fxFallback: quote.fxFallback,
      metadata: {
        calculatedThresholds: {
          gold: { price: quote.gold, weight: NISAB.GOLD.GRAMS, threshold: gold, unit: 'gram' },
          silver: { price: quote.silver, weight: NISAB.SILVER.GRAMS, threshold: silver, unit: 'gram' }
        },
        source: quote.source,
        usedMetalType: gold <= silver ? 'gold' : 'silver',
        conversionFailed: false
      }
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: `Nisab unavailable in ${currency}` }, { status: 503 })
  }
}
