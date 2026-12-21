import { StockPriceResponse } from '@/types/api';

const BASE_URL = '/api/prices/stocks'

export interface StockPrice {
  symbol: string
  price: number
  lastUpdated: Date
  currency?: string
  sourceCurrency?: string
  exchangeName?: string
  conversionApplied?: boolean
  requestedCurrency?: string
}

export class StockAPIError extends Error {
  constructor(
    message: string,
    public readonly code?: number,
    public readonly symbol?: string
  ) {
    super(message)
    this.name = 'StockAPIError'
  }
}

const priceCache = new Map<string, { quote: StockPriceResponse; timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000

// Helper function to clear cache
export function clearStockPriceCache(): void {
  priceCache.clear();
}

// Main function to get stock price — single server call, server handles all API fallbacks
export async function getStockPrice(
  symbol: string,
  currency: string = 'USD',
  forceRefresh: boolean = false
): Promise<StockPriceResponse> {
  try {
    symbol = symbol.trim().toUpperCase()
    currency = currency.toUpperCase()
    const key = symbol + ':' + currency
    const cached = priceCache.get(key)
    if (!forceRefresh && cached && Date.now() - cached.timestamp < CACHE_DURATION) return cached.quote
    const response = await fetch(`${BASE_URL}?${new URLSearchParams({ symbol, currency })}`, { cache: 'no-store' })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMsg = errorData?.error || `Server returned ${response.status}`;
      throw new StockAPIError(errorMsg, response.status, symbol);
    }

    const data = await response.json();

    if (!Number.isFinite(data.price) || data.price <= 0 || data.currency !== currency ||
      data.symbol !== symbol || !Number.isFinite(Date.parse(data.lastUpdated))) {
      throw new StockAPIError(`Invalid quote for ${symbol} in ${currency}`, undefined, symbol)
    }
    priceCache.set(key, { quote: data, timestamp: Date.now() })
    return data
  } catch (error) {
    console.error(`Error fetching stock price for ${symbol}:`, error);
    throw error;
  }
}

export const getBatchStockPrices = async (symbols: string[], currency: string = 'USD'): Promise<StockPriceResponse[]> => {
  try {
    console.log(`Fetching batch stock prices for ${symbols.length} symbols in ${currency}`);
    const results: StockPriceResponse[] = [];

    // Process in batches to avoid overloading
    const batchSize = 5;
    for (let i = 0; i < symbols.length; i += batchSize) {
      const batch = symbols.slice(i, i + batchSize);
      const promises = batch.map(symbol => getStockPrice(symbol, currency, true));

      // Wait for this batch to complete before proceeding
      const batchResults = await Promise.allSettled(promises);

      // Process results, adding only successful ones
      batchResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          console.error(`Failed to fetch price for ${batch[index]}:`, result.reason);
        }
      });

      // Small delay between batches
      if (i + batchSize < symbols.length) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    return results;
  } catch (error) {
    console.error('Error in batch stock prices:', error);
    throw new StockAPIError(
      error instanceof Error ? error.message : 'Failed to fetch batch stock prices'
    );
  }
};

export async function validateSymbol(symbol: string): Promise<boolean> {
  if (!symbol || typeof symbol !== 'string') {
    return false
  }

  try {
    await getStockPrice(symbol.trim())
    return true
  } catch (error) {
    return false
  }
}
