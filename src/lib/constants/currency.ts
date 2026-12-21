// Units per USD, ExchangeRate-API open.er-api.com snapshot from 2026-12-21 UTC.
export const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.936057,
  GBP: 0.782327,
  JPY: 161.649079,
  CAD: 1.441632,
  AUD: 1.546979,
  INR: 92.585127,
  PKR: 276.700268,
  AED: 3.6725,
  SAR: 3.75,
  MYR: 4.185931,
  SGD: 1.302168,
  BDT: 125.012696,
  EGP: 54.090705,
  IDR: 18425.547983,
  KWD: 0.312004,
  NGN: 1384.25881,
  QAR: 3.64,
  ZAR: 17.745549,
  RUB: 82.998295,
  CNY: 6.708389,
  TRY: 51.385412,
  BRL: 5.676671,
  MXN: 20.096388,
  KRW: 1342.236277,
  THB: 34.239261,
  PHP: 64.153012,
  VND: 26056.814955,
  IQD: 1513.301657,
  MAD: 10.351098,
  JOD: 0.709,
  LBP: 89500,
  OMR: 0.384497,
  BHD: 0.376,
}

export function getFallbackRate(from: string, to: string): number | null {
  const fromUpper = from.toUpperCase();
  const toUpper = to.toUpperCase();

  // If currencies are the same, no conversion needed
  if (fromUpper === toUpper) {
    return 1;
  }

  // Check if both currencies are in our fallback rates
  if (FALLBACK_RATES[fromUpper] && FALLBACK_RATES[toUpper]) {
    // Convert via USD: (to units per USD) / (from units per USD)
    const rate = FALLBACK_RATES[toUpper] / FALLBACK_RATES[fromUpper];
    return rate;
  }

  return null;
}

/**
 * Convert an amount from one currency to another using fallback rates
 * @param amount Amount to convert
 * @param from Source currency code
 * @param to Target currency code
 * @returns Converted amount or null if conversion not possible
 */
export function convertCurrency(amount: number, from: string, to: string): number | null {
  const rate = getFallbackRate(from, to);
  if (rate === null) {
    return null;
  }
  return amount * rate;
}
