import { FALLBACK_RATES } from '@/lib/constants/currency'
import { useCurrencyStore } from '@/lib/services/currency'

const service = () => import('@/lib/services/exchangeRateService')
const row = (quote: string, rate: number) => ({ base: 'USD', quote, rate, date: '2026-12-21' })

afterEach(() => { jest.restoreAllMocks() })

test('supplements a partial table, uses reciprocal rates across currencies and marks only backup pairs', async () => {
  const fetch = jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(Response.json([row('RUB', 83.2), row('SAR', 3.75), row('AED', 3.6725)]))
    .mockResolvedValueOnce(Response.json({ result: 'success', base_code: 'USD', rates: { RUB: 90, PKR: 276.99 } }))
  await jest.isolateModulesAsync(async () => {
    const { fetchExchangeRates, getFxQuote } = await service()
    const pkr = await fetchExchangeRates('PKR')
    expect(pkr.rates.USD).toBeCloseTo(1 / 276.99, 10)
    expect(pkr.rates.RUB).toBeCloseTo(83.2 / 276.99, 10)
    expect(await getFxQuote('USD', 'RUB')).toEqual({ rate: 83.2, fxFallback: false })
    expect(await getFxQuote('PKR', 'SAR')).toEqual({ rate: 3.75 / 276.99, fxFallback: false })
    expect(await getFxQuote('USD', 'QAR')).toEqual({ rate: FALLBACK_RATES.QAR, fxFallback: true })
    expect((await getFxQuote('QAR', 'EUR')).fxFallback).toBe(true)
    expect((await getFxQuote('USD', 'XYZ')).rate).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(2)
    fetch.mockResolvedValueOnce(Response.json(pkr))
    await useCurrencyStore.getState().fetchRates('PKR')
    expect(useCurrencyStore.getState().convertAmount(1000, 'USD', 'PKR')).toBeCloseTo(276990, 6)
    expect(useCurrencyStore.getState().fallbackCurrencies).toContain('QAR')
  })
})

test('rates missing from both providers are identified on nisab and prices', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(async url => {
    if (String(url).includes('gold-api.com')) return Response.json({
      price: String(url).endsWith('XAU') ? 3663.5 : 43.218, updatedAt: new Date().toISOString()
    })
    throw new Error('Unable to connect')
  })
  await jest.isolateModulesAsync(async () => {
    const { GET } = await import('@/app/api/nisab/route')
    const result = await (await GET(new Request('http://localhost/api/nisab?currency=QAR'))).json()
    expect(result).toMatchObject({ fxFallback: true, isFallback: false, currency: 'QAR' })
    expect(result.nisabThreshold).toBeCloseTo(43.218 / 31.1034768 * FALLBACK_RATES.QAR * 612.36, 6)
  })
})
