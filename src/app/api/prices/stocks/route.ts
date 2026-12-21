import { NextResponse } from 'next/server'
import { getYahooSession, clearYahooSession, YAHOO_USER_AGENT } from '@/lib/api/yahooSession'
import { getFxQuote } from '@/lib/services/exchangeRateService'
import { nasdaqQuote, internationalQuote } from '@/lib/services/stockQuotes'

// Use multiple APIs for better reliability
const YAHOO_FINANCE_API_URL = 'https://query1.finance.yahoo.com/v8/finance/chart'
const YAHOO_QUOTE_API_URL = 'https://query1.finance.yahoo.com/v6/finance/quote'
const ALPHA_VANTAGE_API_URL = 'https://www.alphavantage.co/query'
const IEX_CLOUD_API_URL = 'https://cloud.iexapis.com/stable'

// Check which API keys are available at startup
const HAS_ALPHA_VANTAGE_KEY = !!process.env.ALPHA_VANTAGE_API_KEY
const HAS_IEX_CLOUD_KEY = !!process.env.IEX_CLOUD_API_KEY

// Extract price from Yahoo Finance v8 chart response
function extractYahooPrice(data: Record<string, unknown>, symbol: string) {
  if (data.error) {
    console.warn(`Yahoo Finance API error:`, (data.error as Record<string, string>)?.description);
    return null;
  }

  const result = (data as { chart?: { result?: Array<{
    meta?: { regularMarketPrice?: number; currency?: string; symbol?: string; regularMarketTime?: number }
    indicators?: { quote?: Array<{ close?: number[] }> }
  }> } })?.chart?.result?.[0]
  const meta = result?.meta
  if (!meta?.currency || (meta.symbol && meta.symbol.toUpperCase() !== symbol)) return null
  const price = meta.regularMarketPrice ?? result?.indicators?.quote?.[0]?.close?.filter(n => n > 0).at(-1)
  if (!price || price <= 0 || !Number.isFinite(price)) return null
  const pence = meta.currency === 'GBp' || meta.currency === 'GBX'
  return {
    price: pence ? price / 100 : price,
    currency: pence ? 'GBP' : meta.currency,
    marketTime: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : undefined
  }
}

async function fetchFromYahooFinance(symbol: string) {
  try {
    console.log(`Trying Yahoo Finance v8 chart API for ${symbol}`);

    // 1. Try simple request first (no crumb auth) — works most of the time
    const simpleRes = await fetch(
      `${YAHOO_FINANCE_API_URL}/${encodeURIComponent(symbol)}?interval=1d&range=1d&includePrePost=false`,
      {
        headers: {
          'User-Agent': YAHOO_USER_AGENT,
          'Accept': 'application/json',
          'Origin': 'https://finance.yahoo.com',
          'Referer': 'https://finance.yahoo.com',
        },
        signal: AbortSignal.timeout(5000),
      }
    );

    if (simpleRes.ok) {
      const data = await simpleRes.json();
      const price = extractYahooPrice(data, symbol);
      if (price) {
        console.log(`Yahoo Finance price for ${symbol}: $${price} (simple request)`);
        return price;
      }
    }

    // 2. If simple request fails with auth error, try crumb-based auth
    //    Skip crumb auth for 429 (rate limit) — it would generate even more requests
    if (simpleRes.status === 401 || simpleRes.status === 403) {
      console.log(`Yahoo Finance requires auth for ${symbol}, trying crumb-based session`);
      try {
        let session = await getYahooSession();
        let crumbRes = await fetch(
          `${YAHOO_FINANCE_API_URL}/${encodeURIComponent(symbol)}?interval=1d&range=1d&includePrePost=false&crumb=${encodeURIComponent(session.crumb)}`,
          {
            headers: {
              'User-Agent': YAHOO_USER_AGENT,
              'Accept': 'application/json',
              'Cookie': session.cookie,
            },
            signal: AbortSignal.timeout(5000),
          }
        );

        // If still unauthorized, refresh session and retry once
        if (crumbRes.status === 401 || crumbRes.status === 403) {
          clearYahooSession();
          session = await getYahooSession();
          crumbRes = await fetch(
            `${YAHOO_FINANCE_API_URL}/${encodeURIComponent(symbol)}?interval=1d&range=1d&includePrePost=false&crumb=${encodeURIComponent(session.crumb)}`,
            {
              headers: {
                'User-Agent': YAHOO_USER_AGENT,
                'Accept': 'application/json',
                'Cookie': session.cookie,
              },
              signal: AbortSignal.timeout(5000),
            }
          );
        }

        if (crumbRes.ok) {
          const data = await crumbRes.json();
          const price = extractYahooPrice(data, symbol);
          if (price) {
            console.log(`Yahoo Finance price for ${symbol}: $${price} (crumb auth)`);
            return price;
          }
        }
      } catch (crumbError) {
        console.warn(`Crumb-based Yahoo auth failed for ${symbol}:`, crumbError);
      }
    }

    console.warn(`Yahoo Finance v8 API returned ${simpleRes.status} for ${symbol}`);
    return null;
  } catch (error) {
    console.error(`Error fetching from Yahoo Finance v8 for ${symbol}:`, error);
    return null;
  }
}

// Try Yahoo Finance v6 quote API as an alternative endpoint
async function fetchFromYahooQuote(symbol: string): Promise<number | null> {
  try {
    console.log(`Trying Yahoo Finance v6 quote API for ${symbol}`);

    // Try with crumb session
    let session;
    try {
      session = await getYahooSession();
    } catch {
      console.warn('Could not establish Yahoo session for quote API');
      return null;
    }

    const res = await fetch(
      `${YAHOO_QUOTE_API_URL}?symbols=${encodeURIComponent(symbol)}&crumb=${encodeURIComponent(session.crumb)}`,
      {
        headers: {
          'User-Agent': YAHOO_USER_AGENT,
          'Accept': 'application/json',
          'Cookie': session.cookie,
        },
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!res.ok) {
      console.warn(`Yahoo Finance v6 quote API returned ${res.status} for ${symbol}`);
      return null;
    }

    const data = await res.json();
    const quote = (data as { quoteResponse?: { result?: Array<{ regularMarketPrice?: number }> } })
      ?.quoteResponse?.result?.[0];

    if (quote?.regularMarketPrice) {
      console.log(`Yahoo Finance quote price for ${symbol}: $${quote.regularMarketPrice}`);
      return quote.regularMarketPrice;
    }

    return null;
  } catch (error) {
    console.error(`Error fetching from Yahoo Finance v6 quote for ${symbol}:`, error);
    return null;
  }
}

// Try to scrape price from Yahoo Finance website as last resort
async function fetchFromYahooScraping(symbol: string): Promise<number | null> {
  try {
    console.log(`Trying Yahoo Finance page scraping for ${symbol}`);

    const res = await fetch(
      `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`,
      {
        headers: {
          'User-Agent': YAHOO_USER_AGENT,
          'Accept': 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) {
      console.warn(`Yahoo Finance page returned ${res.status} for ${symbol}`);
      return null;
    }

    const html = await res.text();

    // Try to extract price from the page using several patterns.
    // IMPORTANT: The page contains prices for many trending stocks in embedded JSON.
    // We must use patterns that target the SPECIFIC stock's quote page price,
    // not generic regularMarketPrice which matches the first trending stock.
    const patterns = [
      // Pattern 1 (most reliable): The primary quote-page price element
      // Yahoo renders the stock's price in: <fin-streamer ... data-testid="qsp-price">640.16</fin-streamer>
      /data-testid="qsp-price"[^>]*>([\d,]+\.?\d*)/,
      // Pattern 2: fin-streamer with the specific symbol's data-symbol attribute
      new RegExp(`data-symbol="${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*data-field="regularMarketPrice"[^>]*data-value="([\\d.]+)"`),
      // Pattern 3: Find the symbol in embedded JSON, then its regularMarketPrice nearby
      new RegExp(`"symbol":"${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^}]*?"regularMarketPrice":\\{[^}]*"raw":\\s*([\\d.]+)`),
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match && match[1]) {
        const price = parseFloat(match[1].replace(/,/g, ''));
        if (!isNaN(price) && price > 0) {
          console.log(`Yahoo Finance scraped price for ${symbol}: $${price}`);
          return price;
        }
      }
    }

    console.warn(`Could not extract price from Yahoo Finance page for ${symbol}`);
    return null;
  } catch (error) {
    console.error(`Error scraping Yahoo Finance for ${symbol}:`, error);
    return null;
  }
}

// Try to fetch from Alpha Vantage API (only if API key is configured)
async function fetchFromAlphaVantage(symbol: string): Promise<number | null> {
  if (!HAS_ALPHA_VANTAGE_KEY) {
    return null;
  }

  try {
    console.log(`Trying Alpha Vantage API for ${symbol}`);
    const response = await fetch(
      `${ALPHA_VANTAGE_API_URL}?function=GLOBAL_QUOTE&symbol=${symbol}&apikey=${process.env.ALPHA_VANTAGE_API_KEY}`
    );

    if (!response.ok) {
      console.warn(`Alpha Vantage API returned ${response.status} for ${symbol}`);
      return null;
    }

    const data = await response.json();
    const price = parseFloat(data['Global Quote']?.['05. price']);

    if (price && !isNaN(price)) {
      console.log(`Alpha Vantage price for ${symbol}: $${price}`);
      return price;
    }

    console.warn(`No valid price found in Alpha Vantage response for ${symbol}`);
    return null;
  } catch (error) {
    console.error(`Error fetching from Alpha Vantage for ${symbol}:`, error);
    return null;
  }
}

// Try to fetch from IEX Cloud API (only if API key is configured)
async function fetchFromIEXCloud(symbol: string): Promise<number | null> {
  if (!HAS_IEX_CLOUD_KEY) {
    return null;
  }

  try {
    console.log(`Trying IEX Cloud API for ${symbol}`);
    const response = await fetch(
      `${IEX_CLOUD_API_URL}/stock/${symbol}/quote?token=${process.env.IEX_CLOUD_API_KEY}`
    );

    if (!response.ok) {
      console.warn(`IEX Cloud API returned ${response.status} for ${symbol}`);
      return null;
    }

    const data = await response.json();
    const price = data?.latestPrice;

    if (price && typeof price === 'number') {
      console.log(`IEX Cloud price for ${symbol}: $${price}`);
      return price;
    }

    console.warn(`No valid price found in IEX Cloud response for ${symbol}`);
    return null;
  } catch (error) {
    console.error(`Error fetching from IEX Cloud for ${symbol}:`, error);
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const symbol = searchParams.get('symbol')?.trim().toUpperCase()
  const requestedCurrency = (searchParams.get('currency') || 'USD').toUpperCase()

  if (!symbol) {
    return NextResponse.json(
      { error: 'Symbol is required' },
      { status: 400 }
    )
  }

  if (!/^[A-Z]{3}$/.test(requestedCurrency) || !/^[A-Z0-9.^=-]{1,32}$/.test(symbol)) {
    return NextResponse.json({ error: 'Invalid ticker or currency' }, { status: 400 })
  }

  try {
    const canonical = symbol.replace(/^BRK\.([AB])$/, 'BRK-$1')
    const yahoo = await fetchFromYahooFinance(canonical)
    const secondary = yahoo ? null : await (
      canonical.includes('.') ? internationalQuote(canonical) : nasdaqQuote(canonical)
    ).catch(() => null)
    let price = yahoo?.price ?? secondary?.price ?? null
    let source = yahoo ? 'yahoo-finance' : secondary?.source
    const sourceCurrency = yahoo?.currency ?? secondary?.currency ?? 'USD'
    const marketTime = yahoo?.marketTime ?? secondary?.marketTime
    const triedSources = ['yahoo-finance-v8']
    if (!yahoo && canonical.includes('.')) triedSources.push('stockanalysis')
    // Providers without currency information are only suitable for US symbols.
    if (price === null && /^[A-Z]{1,6}(-[AB])?$/.test(symbol)) {
      triedSources.push('nasdaq')
      const alternatives: Array<[string, (ticker: string) => Promise<number | null>]> = [
        ['yahoo-quote-v6', fetchFromYahooQuote],
        ['yahoo-scraping', fetchFromYahooScraping]
      ]
      if (HAS_ALPHA_VANTAGE_KEY) alternatives.unshift(['alpha-vantage', fetchFromAlphaVantage])
      if (HAS_IEX_CLOUD_KEY) alternatives.unshift(['iex-cloud', fetchFromIEXCloud])
      for (const [name, provider] of alternatives) {
        triedSources.push(name)
        const result = await provider(symbol)
        if (result && result > 0 && Number.isFinite(result)) {
          price = result
          source = name
          break
        }
      }
    }

    // If all sources fail, return error
    if (price === null) {
      console.error(`All stock price sources failed for ${symbol}. Tried: ${triedSources.join(', ')}`);

      return NextResponse.json(
        {
          error: `Could not fetch stock price for ${symbol}. Please try again or enter the price manually.`,
          symbol,
          triedSources
        },
        { status: 502 }
      );
    }

    const { rate, fxFallback } = await getFxQuote(sourceCurrency, requestedCurrency)
    if (!rate || !Number.isFinite(rate) || rate <= 0) {
      return NextResponse.json({ error: 'Currency conversion unavailable', symbol }, { status: 503 })
    }
    return NextResponse.json({
      symbol, fxFallback, price: price * rate, lastUpdated: new Date().toISOString(), marketTime,
      sourceCurrency, currency: requestedCurrency, conversionApplied: sourceCurrency !== requestedCurrency,
      source
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Stock API Error:', error);
    return NextResponse.json(
      {
        error: `Failed to fetch stock price for ${symbol}. Please try again or enter the price manually.`,
        symbol
      },
      { status: 500 }
    );
  }
}
