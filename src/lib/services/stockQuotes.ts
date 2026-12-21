type StockQuote = {
  price: number
  currency: string
  source: string
  marketTime?: string
}

function get(url: string) {
  return fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(4500) })
}

// Nasdaq separates ETFs from common stocks. Don't substitute a similarly named US
// listing for a symbol that carries a foreign exchange suffix.
export async function nasdaqQuote(symbol: string): Promise<StockQuote | null> {
  if (!/^[A-Z]{1,6}(-[AB])?$/.test(symbol)) return null
  const ticker = symbol.replace('-', '.')
  for (const asset of ['stocks', 'etf']) {
    const response = await get(`https://api.nasdaq.com/api/quote/${ticker}/info?assetclass=${asset}`)
    if (!response.ok) return null
    const { data } = await response.json()
    if (data?.symbol !== ticker) continue
    for (const quote of [data.primaryData, data.secondaryData]) {
      const raw = quote?.lastSalePrice
      if (typeof raw !== 'string' || !/^\$[\d,]+(?:\.\d+)?$/.test(raw)) continue
      const price = Number(raw.slice(1).replace(/,/g, ''))
      if (price > 0 && Number.isFinite(price)) {
        return { price, currency: 'USD', source: 'nasdaq', marketTime: quote.lastTradeTimestamp }
      }
    }
  }
  return null
}

// Delayed Toronto quote. Only accept the exact listing, quote ID, and CAD price.
export async function torontoQuote(symbol: string): Promise<StockQuote | null> {
  if (!/^[A-Z]{1,8}\.TO$/.test(symbol)) return null
  const ticker = symbol.slice(0, -3)
  const response = await get(`https://stockanalysis.com/quote/tsx/${ticker}/`)
  if (!response.ok) return null
  const html = await response.text()
  const listing = html.split(`exchange_symbol:"TSX:${ticker}"`)[1]?.slice(0, 1200)
  const quote = listing?.match(/quote:\{([^{}]+)\}/)?.[1]
  if (!quote?.includes(`uid:"TSX-${ticker}"`) || !listing?.match(/curr:\{[^}]*price:"CAD"/)) return null
  const price = Number(quote.match(/(?:^|,)p:([\d.]+),/)?.[1])
  const time = Number(quote.match(/(?:^|,)ts:(\d+)/)?.[1])
  if (!(price > 0) || !Number.isFinite(price) || !Number.isFinite(time)) return null
  return { price, currency: 'CAD', source: 'stockanalysis', marketTime: new Date(time).toISOString() }
}
