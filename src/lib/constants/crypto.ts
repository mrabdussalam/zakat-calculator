// CoinGecko USD quotes for offline estimates. Preserve the provider timestamp.
export const FALLBACK_CRYPTO_PRICES: Record<string, number> = {
  BTC: 45566,
  ETH: 1505.37,
}

export const FALLBACK_CRYPTO_DATES: Record<string, string> = {
  BTC: '2026-12-21T05:19:24Z',
  ETH: '2026-12-21T05:19:14Z',
}
