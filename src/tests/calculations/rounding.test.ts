import { POST } from '@/app/api/zakat/calculate/route'
import { assessZakat, calculateZakat } from '@/lib/zakat'
import { buildZakatCsv } from '@/lib/zakatCsv'
import { useZakatStore } from '@/store/zakatStore'

const metalPrices = { gold: 100, silver: 2, currency: 'USD' }
const initial = useZakatStore.getInitialState()

function post(values: Record<string, unknown>) {
  return POST(new Request('http://localhost/api/zakat/calculate', {
    method: 'POST', body: JSON.stringify({ values, metalPrices, hawlMet: true })
  }))
}

afterEach(() => useZakatStore.setState(initial, true))

test('2.5% agrees with integer cents immediately below, at and above half-cent payments', () => {
  // A fortieth of 40n + 20 cents is exactly n + 0.5 cents.
  for (let n = 3100; n < 13100; n++) {
    for (const offset of [19, 20, 21]) {
      const cents = n * 40 + offset
      const expected = Math.floor((cents + 20) / 40) / 100
      const actual = assessZakat(cents / 100, 1224.72).zakatDue
      if (actual !== expected) throw new Error(`For ${cents} cents expected ${expected}, received ${actual}`)
    }
  }
})

test.each([
  [1288.60, 0, 32.22],
  [5464128.09, 433728.69, 125759.99],
  [1000000000.01, 999998711.41, 32.22]
])('payment on %s less %s agrees across the store, API, CSV and allocations', async (cash, debt, expected) => {
  initial.setMetalPrices(metalPrices)
  initial.setCashValue('cash_on_hand', cash)
  initial.setDebtValue('short_term_liabilities', debt)
  const values = { cash_on_hand: cash, short_term_liabilities: debt }
  const response = await post(values)
  expect((await response.json()).zakatDue).toBe(expected)
  const result = initial.getBreakdown()
  expect(result.combined.zakatDue).toBe(expected)
  expect(result.cash.zakatDue + result.debt.zakatDue).toBeCloseTo(expected, 7)
  const lines = buildZakatCsv(initial).trim().split('\n')
  expect(lines.at(-1)?.split(',')[4]).toBe(expected.toFixed(2))
  const rows = lines.slice(1, -1).filter(Boolean)
  expect(rows.reduce((sum, line) => sum + Number(line.split(',')[4]), 0)).toBeCloseTo(expected, 7)
  for (const distribute of [initial.distributeEqually, initial.distributeByScholar]) {
    distribute()
    expect(initial.getDistributionSummary()).toMatchObject({ remaining: 0, totalAllocated: expected })
  }
})

test('a large number of small stock and crypto lots cannot lose a cent of payment', () => {
  const lots = Array.from({ length: 6443 }, () => ({
    marketValue: 0.10, symbol: 'BTC', quantity: 0.000001, currentPrice: 100000
  }))
  const { combined } = calculateZakat({
    ...initial, metalPrices, stockValues: { activeStocks: lots }, cryptoValues: { coins: lots, total_value: 644.3 }
  })
  expect(combined.zakatableValue).toBe(1288.60)
  expect(combined.zakatDue).toBe(32.22)
})

test('metal values just below the half-cent payment retain their sub-cent precision', () => {
  const input = { ...initial, metalPrices }
  for (const [weight, due] of [[12.8859999, 32.21], [12.886, 32.22], [12.8860001, 32.22]]) {
    const metalsValues = { ...initial.metalsValues, gold_investment: weight }
    expect(calculateZakat({ ...input, metalsValues }).combined.zakatDue).toBe(due)
  }
})

test.each([
  [{ traditional_401k: 4750, tax_rate: 1.04, penalty_rate: 0 }, 4700.60, 117.52],
  [{ rental_income: 4225.98, rental_expenses: 3000.18 }, 1225.80, 30.65],
  [{ passive_stock_value: 4098 }, 1229.40, 30.74],
  [{ fund_value: 4098, is_passive_fund: true }, 1229.40, 30.74]
])('percentages and net amounts keep decimal precision for %j', async (values, base, due) => {
  const response = await post(values)
  expect(await response.json()).toMatchObject({ zakatableAmount: base, zakatDue: due })
})
