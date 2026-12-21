import { useEffect } from 'react'
import { ForeignCurrencyEntry } from '@/store/types'
import { roundCurrency } from '@/lib/utils/currency'
import { useCurrencyStore } from '@/lib/services/currency'

type UseForeignCurrencyProps = {
  currency: string
  storeEntries: ForeignCurrencyEntry[] | undefined
  storeTotal: number
  convertAmount: (amount: number, from: string, to: string) => number
  updateStore: (entries: ForeignCurrencyEntry[], total: number) => void
}

// Function to determine the best default foreign currency based on user's global currency
const getDefaultForeignCurrency = (baseCurrency: string): string => {
  // Ensure baseCurrency is a valid string
  if (!baseCurrency || typeof baseCurrency !== 'string') {
    console.warn('Invalid baseCurrency provided to getDefaultForeignCurrency:', baseCurrency);
    return 'USD'; // Default to USD for invalid input
  }

  // Map of region-appropriate default currencies
  const currencyDefaults: Record<string, string> = {
    // South Asian defaults
    'PKR': 'USD', // Pakistan -> USD
    'INR': 'USD', // India -> USD
    'BDT': 'USD', // Bangladesh -> USD
    'LKR': 'USD', // Sri Lanka -> USD
    'NPR': 'USD', // Nepal -> USD
    'MVR': 'USD', // Maldives -> USD

    // Middle Eastern defaults
    'AED': 'USD', // UAE -> USD
    'SAR': 'USD', // Saudi Arabia -> USD
    'QAR': 'USD', // Qatar -> USD
    'KWD': 'USD', // Kuwait -> USD
    'BHD': 'USD', // Bahrain -> USD
    'OMR': 'USD', // Oman -> USD
    'JOD': 'USD', // Jordan -> USD
    'EGP': 'USD', // Egypt -> USD

    // European defaults
    'EUR': 'USD', // Euro -> USD
    'GBP': 'USD', // UK -> USD
    'CHF': 'EUR', // Switzerland -> EUR

    // North American defaults
    'USD': 'EUR', // US -> EUR
    'CAD': 'USD', // Canada -> USD
    'MXN': 'USD', // Mexico -> USD

    // East Asian defaults
    'JPY': 'USD', // Japan -> USD
    'CNY': 'USD', // China -> USD
    'HKD': 'USD', // Hong Kong -> USD
    'KRW': 'USD', // South Korea -> USD
    'SGD': 'USD', // Singapore -> USD
    'MYR': 'USD', // Malaysia -> USD
    'IDR': 'USD'  // Indonesia -> USD
  };

  // Default to USD or EUR if no specific mapping found
  if (currencyDefaults[baseCurrency]) {
    return currencyDefaults[baseCurrency];
  }

  // Add null check before accessing toUpperCase to prevent TypeError
  if (!baseCurrency) {
    return 'USD'; // Default to USD if baseCurrency is undefined or null
  }

  // If user's currency is USD, default to EUR, otherwise default to USD
  return baseCurrency.toUpperCase() === 'USD' ? 'EUR' : 'USD';
};

export function useForeignCurrency({
  currency,
  storeEntries,
  storeTotal,
  convertAmount,
  updateStore
}: UseForeignCurrencyProps) {
  const rates = useCurrencyStore(s => s.rates)
  const fallback = useCurrencyStore(s => s.fallbackCurrencies)
  const entries = storeEntries?.length ? storeEntries : [{ amount: 0, currency: getDefaultForeignCurrency(currency) }]
  function converted(entry: ForeignCurrencyEntry) {
    return convertAmount(entry.amount, entry.currency, currency)
  }
  const missing = entries.filter(entry => entry.amount && !Number.isFinite(converted(entry)))
  const estimated = entries.some(entry => entry.amount > 0 && entry.currency !== currency &&
    (fallback.includes(entry.currency) || fallback.includes(currency)))
  const conversionWarning = missing.length ? 'Missing exchange rate. Affected entries are excluded from totals.'
    : estimated ? 'Using a backup exchange rate. Verify converted balances.' : null

  function total(values: ForeignCurrencyEntry[]) {
    return roundCurrency(values.reduce((sum, entry) => {
      const value = converted(entry)
      return Number.isFinite(value) ? sum + value : sum
    }, 0))
  }
  function commit(values: ForeignCurrencyEntry[]) {
    updateStore(values, total(values))
  }
  const amount = total(entries)
  useEffect(() => {
    if (storeEntries?.length && storeTotal !== amount && Object.keys(rates).length) updateStore(storeEntries, amount)
  }, [rates, amount, storeTotal, storeEntries, updateStore])

  return {
    foreignCurrencies: entries,
    conversionWarning,
    handleForeignCurrencyChange(index: number, field: 'amount' | 'currency', value: string) {
      commit(entries.map((entry, i) => i !== index ? entry : field === 'amount'
        ? { ...entry, rawInput: value, amount: Number(value) }
        : { ...entry, currency: value }))
    },
    removeForeignCurrency(index: number) {
      commit(entries.filter((_, i) => i !== index))
    },
    addForeignCurrency() {
      const next = [getDefaultForeignCurrency(currency), 'USD', 'EUR', 'GBP'].find(code =>
        code !== currency && !entries.some(entry => entry.currency === code))
      commit([...entries, { amount: 0, currency: next || getDefaultForeignCurrency(currency) }])
    }
  }
}
