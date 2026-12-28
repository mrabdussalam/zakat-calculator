import { readFileSync } from 'fs'
import { join } from 'path'
import {
  hasEnteredZakatData,
  resolveCurrencySelection,
  shouldResetOnStartCalculation,
} from '@/lib/utils/currencySwitch'

const emptyState = {
  cashValues: {
    cash_on_hand: 0,
    checking_account: 0,
    savings_account: 0,
    digital_wallets: 0,
    foreign_currency: 0,
    foreign_currency_entries: [],
  },
  metalsValues: {
    gold_regular: 0,
    gold_regular_purity: '24K',
    gold_occasional: 0,
    gold_occasional_purity: '24K',
    gold_investment: 0,
    gold_investment_purity: '24K',
    silver_regular: 0,
    silver_occasional: 0,
    silver_investment: 0,
  },
  stockValues: {
    activeStocks: [],
    market_value: 0,
    zakatable_value: 0,
    total_dividend_earnings: 0,
    fund_value: 0,
    is_passive_fund: false,
  },
  retirement: {
    traditional_401k: 0,
    traditional_ira: 0,
    roth_401k: 0,
    roth_ira: 0,
    pension: 0,
    other_retirement: 0,
    tax_rate: 0.25,
    penalty_rate: 0.1,
  },
  realEstateValues: {
    primary_residence_value: 0,
    rental_income: 0,
    rental_expenses: 0,
    property_for_sale_value: 0,
    property_for_sale_active: false,
    vacant_land_value: 0,
    vacant_land_sold: false,
    sale_price: 0,
  },
  cryptoValues: {
    coins: [],
    total_value: 0,
    zakatable_value: 0,
  },
  debtValues: {
    receivables: 0,
    short_term_liabilities: 0,
    long_term_liabilities_annual: 0,
    receivables_entries: [],
    liabilities_entries: [],
  },
}

describe('currency switching guards', () => {
  test('treats a fresh store with default settings as empty', () => {
    expect(hasEnteredZakatData(emptyState)).toBe(false)
  })

  test('detects entered values across all asset and liability categories', () => {
    expect(
      hasEnteredZakatData({
        ...emptyState,
        cashValues: { ...emptyState.cashValues, cash_on_hand: 1000 },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        cashValues: {
          ...emptyState.cashValues,
          foreign_currency_entries: [{ amount: 500, currency: 'EUR' }],
        },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        metalsValues: { ...emptyState.metalsValues, gold_investment: 10 },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        stockValues: { ...emptyState.stockValues, fund_value: 2500 },
      })
    ).toBe(true)

    // Adding and removing a share sets market_value to 0 while the fund is still held
    expect(
      hasEnteredZakatData({
        ...emptyState,
        stockValues: { ...emptyState.stockValues, passiveInvestments: { marketValue: 1000 } },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        retirement: { ...emptyState.retirement, traditional_401k: 50000 },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        realEstateValues: { ...emptyState.realEstateValues, rental_income: 1500 },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        cryptoValues: {
          ...emptyState.cryptoValues,
          coins: [{ symbol: 'BTC', quantity: 0.5 }],
        },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        debtValues: { ...emptyState.debtValues, short_term_liabilities: 400 },
      })
    ).toBe(true)

    expect(
      hasEnteredZakatData({
        ...emptyState,
        debtValues: {
          ...emptyState.debtValues,
          receivables_entries: [{ description: 'Loan', amount: 250 }],
        },
      })
    ).toBe(true)
  })

  test('resolves currency selection without silent deletion', () => {
    expect(
      resolveCurrencySelection({
        currentCurrency: 'USD',
        nextCurrency: 'USD',
        state: emptyState,
      })
    ).toBe('unchanged')

    expect(
      resolveCurrencySelection({
        currentCurrency: 'USD',
        nextCurrency: 'EUR',
        state: emptyState,
      })
    ).toBe('apply')

    const populated = {
      ...emptyState,
      cashValues: { ...emptyState.cashValues, checking_account: 2500 },
    }
    expect(
      resolveCurrencySelection({
        currentCurrency: 'USD',
        nextCurrency: 'EUR',
        state: populated,
      })
    ).toBe('confirm')
  })

  test('never wipes data when starting calculation with the same currency or unconfirmed switch', () => {
    const populated = {
      ...emptyState,
      cashValues: { ...emptyState.cashValues, savings_account: 12000 },
    }

    expect(
      shouldResetOnStartCalculation({
        storeCurrency: 'USD',
        selectedCurrency: 'USD',
        state: populated,
      })
    ).toBe('keep')

    expect(
      shouldResetOnStartCalculation({
        storeCurrency: 'USD',
        selectedCurrency: 'GBP',
        state: populated,
      })
    ).toBe('confirm')

    expect(
      shouldResetOnStartCalculation({
        storeCurrency: 'USD',
        selectedCurrency: 'GBP',
        state: emptyState,
      })
    ).toBe('reset')
  })
})

describe('regression: CurrencyContext and HomePage do not silently wipe entered data', () => {
  const root = join(__dirname, '..')
  const currencyContext = readFileSync(
    join(root, 'lib', 'context', 'CurrencyContext.tsx'),
    'utf8'
  )
  const homePage = readFileSync(join(root, 'app', 'page.tsx'), 'utf8')

  test('CurrencyContext does not silently call resetAllCalculators on currency-changed or URL param', () => {
    expect(currencyContext).not.toMatch(/clearCalculatorValuesFromStorage\(\)/)
    expect(currencyContext).not.toMatch(/resetAllCalculators\(\)/)
  })

  test('HomePage checks for saved data before resetting on currency selection or start', () => {
    expect(homePage).toMatch(/resolveCurrencySelection/)
    expect(homePage).toMatch(/shouldResetOnStartCalculation/)
    expect(homePage).toMatch(/Dialog/)
  })
})
