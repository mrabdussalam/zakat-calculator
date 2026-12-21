import { create } from 'zustand'
import { FALLBACK_RATES, getFallbackRate } from '@/lib/constants/currency'

interface ExchangeRates {
  [key: string]: number;
}

interface CurrencyState {
  rates: ExchangeRates;
  fallbackCurrencies: string[];
  baseCurrency: string;
  lastUpdated: Date | null;
  isLoading: boolean;
  error: string | null;
  fetchRates: (base?: string) => Promise<void>;
  convertAmount: (amount: number, from: string, to: string) => number;
  forceRefreshRates: (base?: string) => Promise<boolean>;
}

// Add currency names mapping
export const CURRENCY_NAMES: { [key: string]: string } = {
  // Major Global Currencies
  usd: "United States Dollar",
  eur: "Euro",
  gbp: "British Pound Sterling",
  jpy: "Japanese Yen",
  chf: "Swiss Franc",
  aud: "Australian Dollar",
  cad: "Canadian Dollar",
  nzd: "New Zealand Dollar",

  // Middle Eastern & Islamic Countries
  aed: "UAE Dirham",
  sar: "Saudi Riyal",
  kwd: "Kuwaiti Dinar",
  bhd: "Bahraini Dinar",
  omr: "Omani Rial",
  qar: "Qatari Riyal",
  jod: "Jordanian Dinar",
  egp: "Egyptian Pound",
  lyd: "Libyan Dinar",
  dzd: "Algerian Dinar",
  mad: "Moroccan Dirham",
  tnd: "Tunisian Dinar",
  iqd: "Iraqi Dinar",
  syp: "Syrian Pound",
  yer: "Yemeni Rial",
  bnd: "Brunei Dollar",
  myr: "Malaysian Ringgit",
  idr: "Indonesian Rupiah",
  pkr: "Pakistani Rupee",
  bdt: "Bangladeshi Taka",
  mvr: "Maldivian Rufiyaa",
  lbp: "Lebanese Pound",

  // Asian Currencies
  cny: "Chinese Yuan",
  hkd: "Hong Kong Dollar",
  twd: "Taiwan Dollar",
  sgd: "Singapore Dollar",
  krw: "South Korean Won",
  inr: "Indian Rupee",
  thb: "Thai Baht",
  php: "Philippine Peso",
  vnd: "Vietnamese Dong",
  mmk: "Myanmar Kyat",
  lkr: "Sri Lankan Rupee",
  npr: "Nepalese Rupee",

  // European Currencies
  sek: "Swedish Krona",
  nok: "Norwegian Krone",
  dkk: "Danish Krone",
  pln: "Polish Złoty",
  czk: "Czech Koruna",
  huf: "Hungarian Forint",
  ron: "Romanian Leu",
  bgn: "Bulgarian Lev",
  hrk: "Croatian Kuna",
  rsd: "Serbian Dinar",
  isk: "Icelandic Króna",

  // American Currencies
  mxn: "Mexican Peso",
  brl: "Brazilian Real",
  ars: "Argentine Peso",
  clp: "Chilean Peso",
  cop: "Colombian Peso",
  pen: "Peruvian Sol",
  uyu: "Uruguayan Peso",

  // African Currencies
  zar: "South African Rand",
  ngn: "Nigerian Naira",
  ghs: "Ghanaian Cedi",
  kes: "Kenyan Shilling",
  ugx: "Ugandan Shilling",
  tzs: "Tanzanian Shilling",
  mur: "Mauritian Rupee",

  // Other Major Currencies
  rub: "Russian Ruble",
  try: "Turkish Lira",
  ils: "Israeli Shekel",
  afn: "Afghan Afghani",
  azn: "Azerbaijani Manat",
  kzt: "Kazakhstani Tenge",
  uzs: "Uzbekistani Som"
}


let pending: Promise<void> | undefined
let fetchedAt = 0

export const useCurrencyStore = create<CurrencyState>((set, get) => ({
  rates: {}, fallbackCurrencies: [], baseCurrency: 'usd', lastUpdated: null, isLoading: false, error: null,
  fetchRates: async (base = 'USD') => {
    base = base.toUpperCase()
    if (pending) {
      await pending
      if (get().baseCurrency === base.toLowerCase()) return
    }
    if (get().baseCurrency === base.toLowerCase() && Date.now() - fetchedAt < 60000) return
    set({ isLoading: true, error: null })
    pending = (async () => {
      try {
        const response = await fetch(`/api/proxy/currency?base=${encodeURIComponent(base)}`, {
          cache: 'no-store', signal: AbortSignal.timeout(11000)
        })
        if (!response.ok) throw new Error('Rates unavailable')
        const data = await response.json()
        if (data.base !== base || !data.rates || !data.rates.USD) throw new Error('Invalid rates')
        const rates: ExchangeRates = {}
        for (const [code, rate] of Object.entries(data.rates as ExchangeRates)) {
          if (Number.isFinite(rate) && rate > 0) rates[code.toLowerCase()] = rate
        }
        rates[base.toLowerCase()] = 1
        set({ rates, baseCurrency: base.toLowerCase(), fallbackCurrencies: data.fallbackCurrencies || [],
          lastUpdated: new Date(data.date), isLoading: false, error: null })
        fetchedAt = Date.now()
      } catch {
        set({ fallbackCurrencies: Object.keys(FALLBACK_RATES), isLoading: false,
          error: 'Current exchange rates are unavailable. Using backup rates where possible.' })
      }
    })().finally(() => { pending = undefined })
    await pending
  },
  forceRefreshRates: async (base = 'USD') => {
    fetchedAt = 0
    await get().fetchRates(base)
    return !get().error
  },
  convertAmount: (amount, from, to) => {
    if (!Number.isFinite(amount) || !amount) return 0
    if (from.toUpperCase() === to.toUpperCase()) return amount
    const { rates } = get()
    const source = rates[from.toLowerCase()]
    const target = rates[to.toLowerCase()]
    const rate = source && target ? target / source : getFallbackRate(from, to)
    return rate ? amount * rate : NaN
  }
}))
