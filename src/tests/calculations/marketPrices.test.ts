import { POST as batchPrices } from '@/app/api/prices/route'
import { GET as metals } from '@/app/api/prices/metals/route'
import { GET as nisab } from '@/app/api/nisab/route'
import { GET as stocks } from '@/app/api/prices/stocks/route'
import { GET as crypto } from '@/app/api/prices/crypto/route'
import { FALLBACK_METAL_DATE } from '@/lib/constants/metals'
import { FALLBACK_CRYPTO_DATES } from '@/lib/constants/crypto'
import { clearStockPriceCache, getStockPrice } from '@/lib/api/stocks'
import { readQuantity } from '@/lib/amount'
import { formatUnitPrice } from '@/lib/utils/currency'
import { useZakatStore } from '@/store/zakatStore'

const initial = useZakatStore.getState()
const request = (query: string) => new Request('http://localhost/api?' + query)
const response = (value: unknown) => Promise.resolve(Response.json(value))
const lastUpdated = '2026-02-10T12:00:00Z'

beforeEach(() => {
  clearStockPriceCache()
  useZakatStore.setState(initial, true)
})

afterEach(() => jest.restoreAllMocks())

test('an outage produces dated backup metal prices with a visible fallback flag', async () => {
  jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'))
  const quote = await (await metals(request('refresh=true'))).json()
  expect(quote).toMatchObject({ isCache: true, isFallback: true, source: 'fallback', lastUpdated: FALLBACK_METAL_DATE })
  await initial.fetchNisabData()
  const state = useZakatStore.getState()
  expect(state.metalPrices.source).toBe('fallback')
  expect(state.metalPrices.lastUpdated.getTime()).toBe(Date.parse(FALLBACK_METAL_DATE))
  expect(state.getNisabStatus().nisabValue).toBeCloseTo(quote.silver * 612.36, 8)
})

test('gold and silver per troy ounce produce the same unrounded thresholds in the API and dashboard', async () => {
  const updatedAt = new Date(Date.now() - 120000).toISOString()
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(url =>
    response({ price: String(url).endsWith('XAU') ? 3664.07 : 43.223499, updatedAt }))
  const prices = await (await metals(request('currency=USD&refresh=true'))).json()
  const result = await (await nisab(request('currency=USD'))).json()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(prices.lastUpdated).toBe(updatedAt)
  expect(result.thresholds.gold).toBeCloseTo(3664.07 / 31.1034768 * 85, 8)
  expect(result.nisabThreshold).toBeCloseTo(43.223499 / 31.1034768 * 612.36, 8)
  expect(result.metadata.usedMetalType).toBe('silver')
  fetch.mockImplementation(() => response(prices))
  await initial.fetchNisabData()
  expect(initial.getNisabStatus().nisabValue).toBe(result.nisabThreshold)
})

test('a Yahoo rate limit falls back to the exact Nasdaq listing', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(url => {
    if (String(url).includes('api.nasdaq.com/api/quote/AAPL/')) return response({
      data: { symbol: 'AAPL', primaryData: { lastSalePrice: '$1,231.125', lastTradeTimestamp: 'Dec 18, 2026 4:00 PM ET' } }
    })
    return Promise.resolve(new Response(null, { status: 429 }))
  })
  const result = await (await stocks(request('symbol=aapl'))).json()
  expect(result).toMatchObject({ price: 1231.125, source: 'nasdaq', currency: 'USD' })
})

test('a Toronto listing in CAD does not receive a second USD conversion', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(() => response({
    chart: { result: [{ meta: { symbol: 'SHOP.TO', regularMarketPrice: 238.01, currency: 'CAD' } }] }
  }))
  const result = await (await stocks(request('symbol=SHOP.TO&currency=CAD'))).json()
  expect(result).toMatchObject({ price: 238.01, sourceCurrency: 'CAD', currency: 'CAD', conversionApplied: false })
})

test('a stock cache separates currencies and a forced refresh replaces the quote', async () => {
  const quote = { symbol: 'AAPL', currency: 'USD', lastUpdated, price: 120 }
  const fetch = jest.spyOn(global, 'fetch')
    .mockImplementationOnce(() => response(quote))
    .mockImplementationOnce(() => response({ ...quote, currency: 'EUR', price: 95 }))
    .mockImplementationOnce(() => response({ ...quote, price: 123 }))
  await getStockPrice('AAPL')
  expect(await getStockPrice('aapl')).toMatchObject(quote)
  expect((await getStockPrice('AAPL', 'EUR')).price).toBe(95)
  expect((await getStockPrice('AAPL', 'USD', true)).price).toBe(123)
  expect(fetch).toHaveBeenCalledTimes(3)
})

test('refresh updates successful symbols, marks failed ones and preserves manual prices', async () => {
  const quote = { symbol: 'AAPL', currency: 'USD', lastUpdated, price: 120, source: 'nasdaq' }
  const fetch = jest.spyOn(global, 'fetch')
    .mockImplementationOnce(() => response(quote))
    .mockImplementationOnce(() => response({ ...quote, symbol: 'MSFT' }))
    .mockImplementationOnce(() => response({ ...quote, price: 135 }))
    .mockRejectedValueOnce(new Error('unavailable'))
  await initial.addActiveStock('AAPL', 2)
  await initial.addActiveStock('MSFT', 3)
  await initial.addActiveStock('PRIVATE', 1, 10)
  await expect(initial.updateStockPrices()).rejects.toThrow('MSFT')
  const [apple, microsoft, manual] = useZakatStore.getState().stockValues.activeStocks
  expect(apple.marketValue).toBe(270)
  expect(microsoft).toMatchObject({ marketValue: 360, isStale: true, lastUpdated })
  expect(manual).toMatchObject({ source: 'manual', marketValue: 10 })
  expect(fetch).toHaveBeenCalledTimes(4)
})

test('crypto quotes use provider time, keep sub-cent precision, and update the whole position', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() =>
    response({ dogecoin: { usd: 0.00451234, last_updated_at: 1780000000 } }))
  const quote = await (await crypto(request('symbol=DOGE'))).json()
  expect(quote.lastUpdated).toBe(new Date(1780000000000).toISOString())
  fetch.mockImplementation(() => response(quote))
  await initial.addCoin('DOGE', 5000)
  await initial.addCoin('DOGE', 5000)
  expect(initial.getTotalCrypto()).toBe(45.12)
  fetch.mockImplementation(() => response({ ...quote, price: 0.004723 }))
  await initial.updatePrices()
  expect(initial.getTotalCrypto()).toBe(47.23)
  expect(useZakatStore.getState().cryptoValues.coins.map(c => c.quantity)).toEqual([5000, 5000])
})

test('Coinbase can supply a quote when CoinGecko fails', async () => {
  jest.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('limited'))
    .mockImplementationOnce(() => response({ data: { base: 'SOL', currency: 'USD', amount: '59.125' } }))
  expect(await (await crypto(request('symbol=SOL'))).json()).toMatchObject({
    price: 59.125, source: 'coinbase', isFallback: false
  })
})

test('crypto backup quotes are dated, and failed conversions are not relabeled', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'))
  const backup = await (await crypto(request('symbol=BTC'))).json()
  expect(backup).toMatchObject({ source: 'fallback', isFallback: true, lastUpdated: FALLBACK_CRYPTO_DATES.BTC })
  // Start with a cold server so an earlier SOL test cannot supply a cached quote.
  await jest.isolateModulesAsync(async () => {
    const { GET } = await import('@/app/api/prices/crypto/route')
    expect((await GET(request('symbol=SOL'))).status).toBe(503)
  })
  expect((await crypto(request('symbol=UNSUPPORTED_TICKER'))).status).toBe(400)
  fetch.mockImplementation(() => response(backup))
  await expect(initial.addCoin('BTC', 1, 'EUR')).rejects.toThrow('Invalid quote')
  expect(initial.getTotalCrypto()).toBe(0)
})

test('the batch endpoint reuses provider quotes and isolates unsupported symbols', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(url => String(url).includes('coingecko')
    ? response({ bitcoin: { usd: 45678 } })
    : response({ chart: { result: [{ meta: { symbol: 'MSFT', regularMarketPrice: 456.67, currency: 'USD' } }] } }))
  const result = await batchPrices(new Request('http://localhost/api/prices', {
    method: 'POST',
    body: JSON.stringify([
      { type: 'crypto', symbol: 'bitcoin', currency: 'USD' },
      { type: 'stock', symbol: 'MSFT', currency: 'USD' },
      { type: 'metal', symbol: 'invalid', currency: 'USD' }
    ])
  }))
  const { prices } = await result.json()
  expect(prices[0].price).toBe(45678)
  expect(prices[1].price).toBe(456.67)
  expect(prices[2].error).toBeDefined()
})

test.each([
  ['LINK', 'chainlink'], ['USDC', 'usd-coin'], ['SHIB', 'shiba-inu'], ['AVAX', 'avalanche-2'], ['XNO', 'nano']
])('resolves %s to the intended CoinGecko ID instead of a collision', async (symbol, id) => {
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => response({ [id]: { usd: 1.01 } }))
  const result = await (await crypto(request('symbol=' + symbol))).json()
  expect(result).toMatchObject({ symbol, coinId: id, price: 1.01, source: 'coingecko' })
  expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get('ids')!.split(',')).toContain(id)
  const repeated = await (await crypto(request('symbol=' + symbol))).json()
  expect(repeated.lastUpdated).toBe(result.lastUpdated)
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('when both providers fail a previously fetched quote keeps its original date and is flagged', async () => {
  const now = Date.now()
  const fetch = jest.spyOn(global, 'fetch').mockImplementationOnce(() =>
    response({ litecoin: { usd: 78.912, last_updated_at: 1780000100 } }))
  const quote = await (await crypto(request('symbol=LTC'))).json()
  jest.spyOn(Date, 'now').mockReturnValue(now + 301_000)
  fetch.mockRejectedValue(new Error('offline'))
  const retained = await (await crypto(request('symbol=LTC'))).json()
  expect(retained).toMatchObject({ price: 78.912, isFallback: true, lastUpdated: quote.lastUpdated })
})

test('adding shares increases the position while editing replaces the count', async () => {
  await initial.addActiveStock('AAPL', 10, 200)
  await initial.addActiveStock('aapl', 5, 200)
  expect(initial.getTotalStocks()).toBe(3000)
  expect(initial.getActiveStocksBreakdown().stocks).toMatchObject([{ shares: 15, currentPrice: 200 }])
  await initial.updateActiveStock('AAPL', 8)
  expect(initial.getTotalStocks()).toBe(1600)
})

test('BTC lots refresh together but removing one keeps the other quantity', async () => {
  const quote = { symbol: 'BTC', currency: 'USD', price: 45538, lastUpdated }
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => response(quote))
  await initial.addCoin('BTC', 0.1)
  await initial.addCoin('BTC', 0.3)
  await initial.updatePrices('USD', true)
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(fetch.mock.calls[2][0]).toContain('refresh=true')
  expect(useZakatStore.getState().cryptoValues.coins.map(c => c.quantity)).toEqual([0.1, 0.3])
  expect(initial.getTotalCrypto()).toBe(18215.2)
  initial.removeCoin('BTC', 1)
  expect(initial.getTotalCrypto()).toBe(4553.8)
  expect(useZakatStore.getState().cryptoValues.coins.map(c => c.quantity)).toEqual([0.1])
})

test('typed quantities reach the coin and share totals unchanged', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(() => response({ symbol: 'BTC', currency: 'USD', price: 50000, lastUpdated }))
  await initial.addCoin('BTC', readQuantity('0,5', 'ru').amount)
  await initial.addCoin('BTC', readQuantity('0.00012345').amount)
  expect(useZakatStore.getState().cryptoValues.coins.map(c => c.quantity)).toEqual([0.5, 0.00012345])
  expect(initial.getTotalCrypto()).toBe(25006.17)
  await initial.addActiveStock('AAPL', readQuantity('1,5', 'ru').amount, 200)
  await initial.addActiveStock('AAPL', readQuantity('1,000').amount, 200)
  expect(initial.getTotalStocks()).toBe(200300)
  // An unreadable quantity has no amount, and the store refuses to add it.
  await expect(initial.addCoin('BTC', readQuantity('0,5').amount)).rejects.toThrow('positive quantity')
  await expect(initial.addActiveStock('AAPL', readQuantity('1,5').amount, 200)).rejects.toThrow('Invalid')
})

test('explicit refresh bypasses the crypto quote cache and can use Coinbase for LTC', async () => {
  const fetch = jest.spyOn(global, 'fetch')
    .mockImplementationOnce(() => response({ litecoin: { usd: 40 } }))
    .mockRejectedValueOnce(new Error('rate limited'))
    .mockImplementationOnce(() => response({ data: { base: 'LTC', currency: 'USD', amount: '42.20' } }))
  await jest.isolateModulesAsync(async () => {
    const { GET } = await import('@/app/api/prices/crypto/route')
    expect((await (await GET(request('symbol=LTC'))).json()).price).toBe(40)
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000)
    expect(await (await GET(request('symbol=LTC&refresh=true'))).json()).toMatchObject({ source: 'coinbase', price: 42.2 })
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})

test('one CoinGecko call prices a whole portfolio, including when it is refreshed', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() =>
    response({ sui: { usd: 3.5 }, aave: { usd: 180 }, 'mantra-dao': { usd: 0.07 } }))
  await jest.isolateModulesAsync(async () => {
    const { GET } = await import('@/app/api/prices/crypto/route')
    const price = async (query: string) => (await (await GET(request(query))).json()).price
    expect(await price('symbol=SUI')).toBe(3.5)
    expect(await price('symbol=AAVE')).toBe(180)
    expect(fetch).toHaveBeenCalledTimes(1)
    // OM is outside the well-known list, so it needs one more call and joins later batches.
    expect(await price('symbol=OM')).toBe(0.07)
    expect(fetch).toHaveBeenCalledTimes(2)
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000)
    for (const symbol of ['SUI', 'AAVE', 'OM']) await price(`symbol=${symbol}&refresh=true`)
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})

test('a CoinGecko rate limit pauses further calls and keeps the prices already fetched', async () => {
  const start = Date.now()
  const now = jest.spyOn(Date, 'now').mockReturnValue(start)
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => response({ sui: { usd: 3.5 } }))
  await jest.isolateModulesAsync(async () => {
    const { GET } = await import('@/app/api/prices/crypto/route')
    await GET(request('symbol=SUI'))
    now.mockReturnValue(start + 61_000)
    fetch.mockImplementation(() => Promise.resolve(new Response(null, { status: 429 })))
    for (let i = 0; i < 3; i++) {
      expect(await (await GET(request('symbol=SUI'))).json()).toMatchObject({ price: 3.5, isFallback: false })
    }
    expect(fetch).toHaveBeenCalledTimes(2)
    now.mockReturnValue(start + 122_000)
    fetch.mockImplementation(() => response({ sui: { usd: 3.6 } }))
    expect(await (await GET(request('symbol=SUI'))).json()).toMatchObject({ price: 3.6, isFallback: false })
  })
})

test.each([
  [13400408.840000002, '13,400,408.84'], [48353.171, '48,353.17'], [3.4561, '3.4561'],
  [0.214019, '0.214019'], [0.1 + 0.2, '0.30'], [0.00000312, '0.00000312']
])('shows the coin price %d as %s without floating-point noise', (price, text) => {
  expect(formatUnitPrice(price, 'USD')).toBe('$' + text)
})

test('Xetra listings are searchable and priced in euros', async () => {
  const search = (await import('@/app/api/search/stocks/route')).GET
  jest.spyOn(global, 'fetch').mockImplementation(url => {
    const path = String(url)
    if (path.includes('api.stockanalysis.com/api/search')) return response({ data: [
      { s: 'etr/VOW3', t: 'sy', st: 's', n: 'Volkswagen AG' }
    ] })
    if (path.includes('/quote/etr/VOW3/')) return Promise.resolve(new Response(
      'exchange_symbol:"ETR:VOW3",quote:{p:101.35,ts:1797838252000,uid:"ETR-VOW3"},curr:{main:"EUR",price:"EUR"}'))
    return Promise.resolve(new Response(null, { status: 429 }))
  })
  expect(await (await search(request('q=Volkswagen'))).json()).toMatchObject([{ symbol: 'VOW3.DE', exchange: 'ETR' }])
  expect(await (await stocks(request('symbol=VOW3.DE&currency=EUR'))).json()).toMatchObject({ price: 101.35, currency: 'EUR' })
})

test('US class aliases, foreign listing search and exact delayed listing identity', async () => {
  const search = (await import('@/app/api/search/stocks/route')).GET
  jest.spyOn(global, 'fetch').mockImplementation(url => {
    const path = String(url)
    if (path.includes('api.stockanalysis.com/api/search')) return response({ data: [
      { s: 'nse/RELIANCE', t: 'sy', st: 's', n: 'Reliance Industries' }
    ] })
    if (path.includes('/quote/nse/RELIANCE/')) return Promise.resolve(new Response(
      'exchange_symbol:"NSE:RELIANCE",quote:{p:1233.8,ts:1797838252000,uid:"NSE-RELIANCE"},curr:{main:"INR",price:"INR"}'))
    if (path.includes('/quote/BRK.B/')) return response({ data: { symbol: 'BRK.B', primaryData: { lastSalePrice: '$512.70' } } })
    return Promise.resolve(new Response(null, { status: 429 }))
  })
  expect(await (await search(request('q=Reliance'))).json()).toMatchObject([{ symbol: 'RELIANCE.NS', exchange: 'NSE' }])
  expect(await (await stocks(request('symbol=RELIANCE.NS&currency=INR'))).json()).toMatchObject({ price: 1233.8, currency: 'INR' })
  expect(await (await stocks(request('symbol=BRK.B'))).json()).toMatchObject({ symbol: 'BRK.B', price: 512.7 })
})
