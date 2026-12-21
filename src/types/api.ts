export interface StockPriceResponse {
    symbol: string;
    price: number;
    lastUpdated: string;
    marketTime?: string;
    sourceCurrency: string;
    currency: string;
    source: string;
    conversionApplied?: boolean;
    fxFallback?: boolean;
} 