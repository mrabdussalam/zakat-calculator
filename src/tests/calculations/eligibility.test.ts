import { POST } from '@/app/api/zakat/calculate/route'
import { calculateZakat } from '@/lib/zakat'
import { buildZakatCsv } from '@/lib/zakatCsv'
import { restoreDashboardBalances, useZakatStore } from '@/store/zakatStore'

const prices = { gold: 100, silver: 2, currency: 'USD' }
const silverNisab = 1224.72
const initial = useZakatStore.getInitialState()

function post(values: Record<string, unknown>, hawlMet: unknown = true, metalPrices = prices) {
  return POST(new Request('http://localhost/api/zakat/calculate', {
    method: 'POST',
    body: JSON.stringify({ values, metalPrices, hawlMet })
  }))
}

beforeEach(() => {
  useZakatStore.setState(initial, true)
  initial.setMetalPrices({ ...prices, lastUpdated: new Date(), isCache: false })
})
afterEach(() => useZakatStore.setState(initial, true))

test.each([
  [0, false, 0], [500, false, 0], [1224.71, false, 0],
  [silverNisab, true, 30.62], [1224.73, true, 30.62], [5000, true, 125], [15000, true, 375]
])('cash %s has the same eligibility and due on every surface', async (cash, meetsNisab, expected) => {
  initial.setCashValue('cash_on_hand', cash)
  const { combined, nisabStatus, cash: details } = initial.getBreakdown()
  const result = await (await post({ cash_on_hand: cash })).json()
  expect(nisabStatus.nisabValue).toBeCloseTo(silverNisab)
  expect(nisabStatus.totalValue).toBe(cash)
  expect(initial.getNisabStatus()).toEqual(nisabStatus)
  expect(initial.meetsNisab()).toBe(meetsNisab)
  expect(combined).toMatchObject({ meetsNisab, zakatDue: expected })
  expect(result).toMatchObject({ isEligible: meetsNisab, zakatDue: expected, zakatableAmount: cash })
  expect(details.zakatDue).toBe(expected)
  expect(details.items.cash_on_hand.zakatDue).toBe(expected)
  const csv = buildZakatCsv(initial)
  expect(csv).toContain('Cash & Bank,Cash On Hand,' + [cash, cash, expected].map(n => n.toFixed(2)).join(','))
  expect(csv).toContain('Summary,Total,' + [cash, cash, expected].map(n => n.toFixed(2)).join(','))
  initial.distributeEqually()
  expect(initial.getDistributionSummary().totalAllocated).toBeCloseTo(expected)
})

test('cash and gold combine to reach nisab, accounting for purity and regular use', async () => {
  const values = { cash_on_hand: 500, gold_regular: 100, gold_investment: 10, gold_investment_purity: '18K' }
  initial.setCashValue('cash_on_hand', 500)
  initial.setMetalsValues({ gold_regular: 100, gold_investment: 10, gold_investment_purity: '18K' })
  const { combined, metals } = initial.getBreakdown()
  expect(combined).toEqual({ totalValue: 11250, zakatableValue: 1250, meetsNisab: true, zakatDue: 31.25 })
  expect(metals.items.gold_regular.zakatDue).toBe(0)
  expect(metals.items.gold_investment.zakatDue).toBe(18.75)
  expect(await (await post(values)).json()).toMatchObject({ isEligible: true, zakatDue: 31.25 })
})

test('the gold threshold is used when lower, including an exact boundary', async () => {
  const reversed = { ...prices, gold: 10 }
  initial.setMetalPrices(reversed)
  initial.setCashValue('cash_on_hand', 850)
  expect(initial.getNisabStatus()).toMatchObject({ nisabValue: 850, meetsNisab: true })
  expect(await (await post({ cash_on_hand: 850 }, true, reversed)).json()).toMatchObject({ zakatDue: 21.25 })
})

test('exempt property, locked retirement, expenses and debts do not push cash above nisab', async () => {
  initial.setCashValue('cash_on_hand', 2000)
  initial.updateDebtValues({ short_term_liabilities: 700, long_term_liabilities_annual: 300 })
  initial.updateRealEstateValues({ primary_residence_value: 300000, rental_income: 800, rental_expenses: 700, vacant_land_value: 20000 })
  initial.updateRetirementValues({ pension: 50000 })
  const { combined, nisabStatus, ...groups } = initial.getBreakdown()
  expect(nisabStatus.totalValue).toBe(1100)
  expect(combined).toMatchObject({ totalValue: 371800, zakatableValue: 1100, meetsNisab: false, zakatDue: 0 })
  for (const group of Object.values(groups)) {
    expect(group.zakatDue).toBe(0)
    for (const item of Object.values(group.items)) expect(item.zakatDue).toBe(0)
  }
  for (const line of buildZakatCsv(initial).split('\n').slice(1).filter(Boolean)) {
    expect(line.split(',')[4]).toBe('0.00')
  }
  const result = await (await post({
    cash_on_hand: 2000, primary_residence_value: 300000, pension: 50000, vacant_land_value: 20000,
    rental_income: 800, rental_expenses: 700, short_term_liabilities: 700, long_term_liabilities_annual: 300
  })).json()
  expect(result).toMatchObject({ isEligible: false, zakatDue: 0, zakatableAmount: 1100 })
})

test('net debt counts once, can reduce the balance to zero, and receivables can qualify alone', () => {
  initial.updateDebtValues({ receivables: 5000, short_term_liabilities: 800, long_term_liabilities_annual: 200 })
  expect(initial.getBreakdown().combined).toMatchObject({ meetsNisab: true, zakatableValue: 4000, zakatDue: 100 })
  expect(initial.getBreakdown().debt.items.short_term_liabilities.zakatDue).toBe(-20)
  initial.setDebtValue('receivables', 0)
  expect(initial.getBreakdown().combined).toMatchObject({ meetsNisab: false, zakatableValue: 0, zakatDue: 0 })
})

test('Hawl applies to each category before the threshold check', async () => {
  initial.setCashValue('cash_on_hand', 20000)
  initial.setCashHawlMet(false)
  initial.updateRetirementValues({ traditional_401k: 1000, other_retirement: 100 })
  initial.setRealEstateValue('rental_income', 1000)
  initial.setRealEstateHawlMet(false)
  expect(initial.getNisabStatus()).toMatchObject({ totalValue: 800, meetsNisab: false })
  initial.setRetirementHawlMet(false)
  expect(initial.getBreakdown().retirement.items.traditional_accounts.zakatable).toBe(0)
  expect(initial.getBreakdown().combined.zakatableValue).toBe(0)
  expect(await (await post({ cash_on_hand: 20000 }, false)).json()).toMatchObject({ zakatDue: 0, isEligible: false })
  const result = await (await post({ cash_on_hand: 20000, stocks: 2000 }, { cash: false })).json()
  expect(result).toMatchObject({ isEligible: true, zakatDue: 50, zakatableAmount: 2000 })
})

test('all seven categories reconcile to the same payment, including signed deductions', async () => {
  initial.setCashValue('cash_on_hand', 1000)
  initial.setMetalsValue('silver_investment', 200)
  initial.setStockValue('fund_value', 1000)
  initial.setStockValue('is_passive_fund', true)
  await initial.addActiveStock('TEST', 5, 100)
  initial.updateRealEstateValues({ primary_residence_value: 500000, rental_income: 1000, rental_expenses: 200 })
  initial.updateRetirementValues({ traditional_401k: 1000, pension: 40000, other_retirement: 100 })
  initial.updateDebtValues({ receivables: 100, short_term_liabilities: 200, long_term_liabilities_annual: 100 })
  useZakatStore.setState({ cryptoValues: {
    coins: [{ symbol: 'ETH', quantity: 1, currentPrice: 500, marketValue: 500, zakatDue: 0 }],
    total_value: 500, zakatable_value: 500
  } })
  const { combined, nisabStatus, ...groups } = initial.getBreakdown()
  expect(nisabStatus.totalValue).toBe(4100)
  expect(combined).toMatchObject({ zakatableValue: 4100, zakatDue: 102.5 })
  expect(Object.values(groups).reduce((sum, group) => sum + group.zakatDue, 0)).toBeCloseTo(102.5)
  const result = await (await post({
    cash_on_hand: 1000, silver_investment: 200, stocks: 500, fund_value: 1000, is_passive_fund: true,
    crypto: 500, traditional_401k: 1000, pension: 40000, other_retirement: 100,
    primary_residence_value: 500000, rental_income: 1000, rental_expenses: 200,
    receivables: 100, short_term_liabilities: 200, long_term_liabilities_annual: 100
  })).json()
  expect(result).toMatchObject({ totalAssets: combined.totalValue, zakatDue: 102.5, isEligible: true, zakatableAmount: 4100 })
  expect(result.breakdown.debt.zakatDue).toBe(-5)
})

test('invalid or mismatched quotes do not make a zero threshold eligible', async () => {
  initial.setCashValue('cash_on_hand', 4000)
  expect(calculateZakat({ ...useZakatStore.getState(), currency: 'EUR' }).combined.meetsNisab).toBe(false)
  expect(calculateZakat({ ...useZakatStore.getState(), metalPrices: { ...prices, silver: 0 } }).combined.zakatDue).toBe(0)
  expect((await post({ cash_on_hand: 2000 }, true, { ...prices, gold: 0 })).status).toBe(400)
  expect((await post({ cash_on_hand: -2000 })).status).toBe(400)
  expect((await post({ cash_on_hand: '1000' })).status).toBe(400)
})

test('ineligible receivables do not cancel deductible payments', async () => {
  initial.setCashValue('cash_on_hand', 2000)
  initial.updateDebtValues({ receivables: 9000, short_term_liabilities: 1000 })
  initial.setDebtHawlMet(false)
  expect(initial.getBreakdown().combined).toMatchObject({ zakatableValue: 1000, meetsNisab: false, zakatDue: 0 })
  const result = await (await post({ cash_on_hand: 2000, receivables: 9000, short_term_liabilities: 1000 }, { debt: false })).json()
  expect(result).toMatchObject({ isEligible: false, zakatDue: 0 })
})

test('fractional cents reconcile across the summary, CSV and distribution options', () => {
  initial.setCashValue('cash_on_hand', 1500.2)
  initial.setCashValue('checking_account', 1000.2)
  initial.setDebtValue('short_term_liabilities', 1)
  const due = initial.getBreakdown().combined.zakatDue
  expect(due).toBe(62.49)
  const details = buildZakatCsv(initial).split('\n').slice(1).filter(row => row && !row.startsWith('Summary'))
  expect(details.reduce((sum, row) => sum + Number(row.split(',')[4]), 0)).toBeCloseTo(due, 8)
  for (const allocate of [initial.distributeEqually, initial.distributeByScholar]) {
    allocate()
    const summary = initial.getDistributionSummary()
    expect(summary.remaining).toBe(0)
    expect(summary.totalAllocated).toBe(due)
    for (const entry of Object.values(summary.allocations)) expect(entry.amount).toBe(Number(entry.amount.toFixed(2)))
  }
})

test('a prior distribution cannot show a balance due after eligibility is lost', () => {
  initial.setCashValue('cash_on_hand', 5000)
  initial.distributeEqually()
  expect(initial.getDistributionSummary().totalAllocated).toBe(125)
  initial.setCashValue('cash_on_hand', 500)
  expect(initial.getDistributionSummary()).toMatchObject({ totalAllocated: 0, remaining: 0 })
})

test('passive holdings use the qualifying portion and a sold plot uses its sale proceeds', async () => {
  const result = await (await post({
    passive_stock_value: 2000, vacant_land_value: 20000, vacant_land_sold: true, sale_price: 800
  })).json()
  expect(result).toMatchObject({ totalAssets: 2800, zakatableAmount: 1400, zakatDue: 35, isEligible: true })
})

test('a single holding exactly at silver nisab qualifies without truncating the price per gram', () => {
  initial.setMetalPrices({ ...prices, silver: 1.3798617844549133 })
  initial.setMetalsValue('silver_investment', 612.36)
  expect(initial.getBreakdown().combined).toMatchObject({ meetsNisab: true, zakatDue: 21.12 })
  initial.setMetalsValue('silver_investment', 612.35)
  expect(initial.getBreakdown().combined).toMatchObject({ meetsNisab: false, zakatDue: 0 })
})

test('saved exclusions cannot silently suppress new entries and balances survive the transition', () => {
  const saved = {
    cashHawlMet: false, debtHawlMet: false, stockHawlMet: false, cryptoHawlMet: false,
    retirementHawlMet: false, realEstateHawlMet: false, metalsHawlMet: false,
    cashValues: { ...initial.cashValues, savings_account: 7000 },
    debtValues: { ...initial.debtValues, receivables: 500, short_term_liabilities: 1000 }
  }
  const restored = restoreDashboardBalances(saved, useZakatStore.getState())
  expect(restored.needsBalanceReview).toBe(true)
  expect(restored.cashValues).toEqual(saved.cashValues)
  expect(restored.debtValues).toEqual(saved.debtValues)
  expect(restored).toMatchObject({
    cashHawlMet: true, debtHawlMet: true, stockHawlMet: true, cryptoHawlMet: true,
    retirementHawlMet: true, realEstateHawlMet: true, metalsHawlMet: true
  })
  useZakatStore.setState(restored)
  expect(initial.getBreakdown().combined).toMatchObject({ zakatableValue: 6500, zakatDue: 162.5 })
  initial.setCashValue('savings_account', 5000)
  expect(initial.getBreakdown().combined.zakatDue).toBe(112.5)
  const reviewed = { ...useZakatStore.getState(), needsBalanceReview: false }
  expect(restoreDashboardBalances(reviewed, initial).needsBalanceReview).toBe(false)
  expect(restoreDashboardBalances(undefined, initial).needsBalanceReview).toBe(false)
})

test('the export reports entered amounts without asserting that an entire category met Hawl', () => {
  initial.setCashValue('cash_on_hand', 7000)
  const csv = buildZakatCsv(useZakatStore.getState())
  expect(csv).not.toContain('Hawl')
  expect(csv).toContain('Cash & Bank,Cash On Hand,7000.00,7000.00,175.00,USD')
  expect(csv).toContain('Summary,Total,7000.00,7000.00,175.00,USD')
})

test('gold and silver purity are independent of investment grade and nisab', async () => {
  const fields = { gold_regular: 50, gold_regular_purity: '18K' as const, gold_investment: 10,
    silver_investment: 200, silver_investment_purity: 92.5 }
  initial.setMetalsValues(fields)
  const { combined, metals, nisabStatus } = initial.getBreakdown()
  expect(metals.items.gold_regular.value).toBe(3750)
  expect(metals.items.gold_investment.value).toBe(1000)
  expect(metals.items.silver_investment.value).toBeCloseTo(370)
  expect(nisabStatus.nisabValue).toBeCloseTo(1224.72)
  expect(combined.zakatDue).toBe(34.25)
  expect((await (await post(fields)).json()).zakatDue).toBe(34.25)
  expect((await post({ silver_regular_purity: 105 })).status).toBe(400)
})

test('editable retirement rates include zero and restricted funds stay deferred until selected', async () => {
  const amounts = { traditional_401k: 50000, tax_rate: 15, penalty_rate: 0, pension: 10000 }
  initial.updateRetirementValues(amounts)
  expect(initial.getBreakdown().combined.zakatableValue).toBe(42500)
  const annual = { ...amounts, include_restricted: true, restricted_tax_rate: 10, restricted_penalty_rate: 5 }
  initial.updateRetirementValues(annual)
  expect(initial.getBreakdown().combined.zakatableValue).toBe(51000)
  expect(await (await post(annual)).json()).toMatchObject({ zakatableAmount: 51000, zakatDue: 1275 })
  expect((await post({ tax_rate: 105 })).status).toBe(400)
})

test('the displayed threshold qualifies even if the exact silver product has a fraction of a cent', async () => {
  const quote = { ...prices, silver: 1.39 }
  initial.setMetalPrices(quote)
  expect(initial.getNisabStatus().nisabValue).toBeCloseTo(851.1804, 6)
  for (const [amount, expected] of [[851.17, 0], [851.18, 21.28], [851.19, 21.28]]) {
    initial.setCashValue('checking_account', amount)
    expect(initial.getBreakdown().combined.zakatDue).toBe(expected)
    expect((await (await post({ checking_account: amount }, true, quote)).json()).zakatDue).toBe(expected)
  }
})

test('liabilities exceeding all assets never produce a negative total or a payment', () => {
  initial.updateDebtValues({ receivables: 1000, short_term_liabilities: 5000 })
  const result = initial.getBreakdown()
  expect(result.combined).toEqual({ totalValue: 0, zakatableValue: 0, zakatDue: 0, meetsNisab: false })
  expect(result.debt.total).toBe(-4000)
  expect(result.debt.zakatDue).toBe(0)
})
