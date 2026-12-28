export interface ZakatDataSnapshot {
  cashValues?: {
    cash_on_hand?: number
    checking_account?: number
    savings_account?: number
    digital_wallets?: number
    foreign_currency?: number
    foreign_currency_entries?: unknown[]
  }
  metalsValues?: {
    gold_regular?: number
    gold_occasional?: number
    gold_investment?: number
    silver_regular?: number
    silver_occasional?: number
    silver_investment?: number
  }
  stockValues?: {
    activeStocks?: unknown[]
    market_value?: number
    zakatable_value?: number
    total_dividend_earnings?: number
    fund_value?: number
    passiveInvestments?: { marketValue?: number }
  }
  retirement?: {
    traditional_401k?: number
    traditional_ira?: number
    roth_401k?: number
    roth_ira?: number
    pension?: number
    other_retirement?: number
  }
  realEstateValues?: {
    primary_residence_value?: number
    rental_income?: number
    rental_expenses?: number
    property_for_sale_value?: number
    vacant_land_value?: number
    sale_price?: number
  }
  cryptoValues?: {
    coins?: unknown[]
    total_value?: number
    zakatable_value?: number
  }
  debtValues?: {
    receivables?: number
    short_term_liabilities?: number
    long_term_liabilities_annual?: number
    receivables_entries?: unknown[]
    liabilities_entries?: unknown[]
  }
}

function hasPositiveNumber(values: unknown[]): boolean {
  return values.some(value => typeof value === 'number' && Number.isFinite(value) && value !== 0)
}

function hasItems(list: unknown): boolean {
  return Array.isArray(list) && list.length > 0
}

/**
 * Returns true if any calculator slice contains user-entered amounts,
 * weights, holdings, or liability/receivable entries.
 * Default rates, purities, and toggles are intentionally ignored.
 */
export function hasEnteredZakatData(state: ZakatDataSnapshot): boolean {
  const {
    cashValues,
    metalsValues,
    stockValues,
    retirement,
    realEstateValues,
    cryptoValues,
    debtValues,
  } = state

  if (
    cashValues &&
    (hasPositiveNumber([
      cashValues.cash_on_hand,
      cashValues.checking_account,
      cashValues.savings_account,
      cashValues.digital_wallets,
      cashValues.foreign_currency,
    ]) ||
      hasItems(cashValues.foreign_currency_entries))
  ) {
    return true
  }

  if (
    metalsValues &&
    hasPositiveNumber([
      metalsValues.gold_regular,
      metalsValues.gold_occasional,
      metalsValues.gold_investment,
      metalsValues.silver_regular,
      metalsValues.silver_occasional,
      metalsValues.silver_investment,
    ])
  ) {
    return true
  }

  if (
    stockValues &&
    (hasItems(stockValues.activeStocks) ||
      hasPositiveNumber([
        stockValues.market_value,
        stockValues.zakatable_value,
        stockValues.total_dividend_earnings,
        stockValues.fund_value,
        stockValues.passiveInvestments?.marketValue,
      ]))
  ) {
    return true
  }

  if (
    retirement &&
    hasPositiveNumber([
      retirement.traditional_401k,
      retirement.traditional_ira,
      retirement.roth_401k,
      retirement.roth_ira,
      retirement.pension,
      retirement.other_retirement,
    ])
  ) {
    return true
  }

  if (
    realEstateValues &&
    hasPositiveNumber([
      realEstateValues.primary_residence_value,
      realEstateValues.rental_income,
      realEstateValues.rental_expenses,
      realEstateValues.property_for_sale_value,
      realEstateValues.vacant_land_value,
      realEstateValues.sale_price,
    ])
  ) {
    return true
  }

  if (
    cryptoValues &&
    (hasItems(cryptoValues.coins) ||
      hasPositiveNumber([
        cryptoValues.total_value,
        cryptoValues.zakatable_value,
      ]))
  ) {
    return true
  }

  if (
    debtValues &&
    (hasPositiveNumber([
      debtValues.receivables,
      debtValues.short_term_liabilities,
      debtValues.long_term_liabilities_annual,
    ]) ||
      hasItems(debtValues.receivables_entries) ||
      hasItems(debtValues.liabilities_entries))
  ) {
    return true
  }

  return false
}

export type CurrencySelectionAction = 'unchanged' | 'apply' | 'confirm'

export function resolveCurrencySelection({
  currentCurrency,
  nextCurrency,
  state,
}: {
  currentCurrency: string
  nextCurrency: string
  state: ZakatDataSnapshot
}): CurrencySelectionAction {
  if (nextCurrency === currentCurrency) {
    return 'unchanged'
  }
  return hasEnteredZakatData(state) ? 'confirm' : 'apply'
}

export type StartCalculationAction = 'keep' | 'reset' | 'confirm'

export function shouldResetOnStartCalculation({
  storeCurrency,
  selectedCurrency,
  state,
}: {
  storeCurrency: string
  selectedCurrency: string
  state: ZakatDataSnapshot
}): StartCalculationAction {
  if (selectedCurrency === storeCurrency) {
    return 'keep'
  }
  return hasEnteredZakatData(state) ? 'confirm' : 'reset'
}
