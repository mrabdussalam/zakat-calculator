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
  if (!/^[A-Z]{1,6}(-[AB])?$/.test(symbol) && !/^BRK\.[AB]$/.test(symbol)) return null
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

// Stock Analysis uses exchange codes while the chart API uses ticker suffixes.
const exchanges = [
  ['NSE', 'NS', 'INR'], ['BOM', 'BO', 'INR'], ['PSX', 'KA', 'PKR'],
  ['TADAWUL', 'SR', 'SAR'], ['TSX', 'TO', 'CAD'], ['TYO', 'T', 'JPY'],
  ['ASX', 'AX', 'AUD'], ['HKG', 'HK', 'HKD'], ['XETR', 'DE', 'EUR'],
  ['DFM', 'DU', 'AED'], ['QSE', 'QA', 'QAR'], ['LON', 'L', 'GBP']
] as const

interface Listing { s: string; n: string; t: string; st?: string }
export async function searchListings(query: string) {
  const res = await get(`https://api.stockanalysis.com/api/search?q=${encodeURIComponent(query)}`)
  if (!res.ok) return []
  const { data }: { data: Listing[] } = await res.json()
  return data.flatMap(entry => {
    if (!entry.s || !entry.n) return []
    const [first, second] = entry.s.toUpperCase().split('/')
    const type = second ? entry.st : entry.t
    if (type !== 's' && type !== 'e') return []
    const market = second && exchanges.find(([name]) => name === first)
    if (second && !market) return []
    const symbol = market ? `${second}.${market[1]}` : first
    if (!/^[A-Z0-9.-]{1,24}$/.test(symbol)) return []
    return [{ symbol, name: entry.n, exchange: market ? first : 'US', type: type === 'e' ? 'ETF' : 'EQUITY' }]
  })
}

// Only accept a delayed quote for the requested exchange, listing and currency.
export async function internationalQuote(symbol: string): Promise<StockQuote | null> {
  const parts = /^([A-Z0-9-]{1,18})\.([A-Z]{1,3})$/.exec(symbol)
  if (!parts) return null
  const [, ticker, suffix] = parts
  const market = exchanges.find(([, code]) => code === suffix)
  if (!market) return null
  const [name, , currency] = market
  const response = await get(`https://stockanalysis.com/quote/${name.toLowerCase()}/${ticker}/`)
  if (!response.ok) return null
  const html = await response.text()
  const listing = html.split(`exchange_symbol:"${name}:${ticker}"`)[1]?.slice(0, 1200)
  const quote = listing?.match(/quote:\{([^{}]+)\}/)?.[1]
  const unit = listing?.match(/curr:\{[^}]*price:"([^"]+)"/)?.[1]
  const pence = currency === 'GBP' && (unit === 'GBX' || unit === 'GBp')
  if (!quote?.includes(`uid:"${name}-${ticker}"`) || (!pence && unit !== currency)) return null
  const price = Number(quote.match(/(?:^|,)p:([\d.]+),/)?.[1]) / (pence ? 100 : 1)
  const time = Number(quote.match(/(?:^|,)ts:(\d+)/)?.[1])
  if (!(price > 0) || !Number.isFinite(price) || !Number.isFinite(time)) return null
  return { price, currency, source: 'stockanalysis', marketTime: new Date(time).toISOString() }
}
