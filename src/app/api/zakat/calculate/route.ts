import { calculateZakat, type Portfolio } from '@/lib/zakat'
import { passiveFundBase } from '@/lib/assets/stocks'
import { GOLD_PURITY } from '@/lib/assets/precious-metals'
import type { GoldPurity } from '@/store/modules/metals.types'

type Fields = Record<string, unknown>
function fields(value: unknown): Fields {
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('Expected an object')
  return value as Fields
}

function amount(value: unknown = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error('Invalid amount')
  return value
}

function flag(value: unknown = false) {
  if (typeof value !== 'boolean') throw new Error('Invalid flag')
  return value
}

function rate(value: unknown, fallback: number) {
  const percent = amount(value === undefined ? fallback : value)
  if (percent > 100) throw new Error('Invalid percentage')
  return percent
}

function silverPurity(value: unknown = 100) {
  const percent = amount(value)
  if (percent <= 0 || percent > 100) throw new Error('Invalid silver purity')
  return percent
}

function purity(value: unknown = '24K'): GoldPurity {
  if (typeof value !== 'string' || !Object.hasOwn(GOLD_PURITY, value)) throw new Error('Invalid gold purity')
  return value as GoldPurity
}

// Keep the original flat cash and gram fields. Holdings are already valued in the
// supplied currency, so a calculation never fetches quotes or saves caller data.
function readPortfolio(body: unknown): Portfolio {
  const data = fields(body)
  const values = fields(data.values)
  const prices = fields(data.metalPrices)
  const gold = amount(prices.gold)
  const silver = amount(prices.silver)
  const currency = data.currency ?? prices.currency ?? 'USD'
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) ||
    (prices.currency !== undefined && prices.currency !== currency) || !gold || !silver) {
    throw new Error('Invalid metal prices or currency')
  }

  const hawl = typeof data.hawlMet === 'boolean' ? data.hawlMet : fields(data.hawlMet)
  const held = (key: string) => typeof hawl === 'boolean' ? hawl : flag(hawl[key] === undefined ? true : hawl[key])
  const n = (key: string) => amount(values[key])
  const stockValue = n('stocks')
  const cryptoValue = n('crypto')
  const passiveValue = n('passive_stock_value')
  const passiveBase = amount(values.passive_stock_zakatable ?? passiveFundBase(passiveValue))
  if (passiveBase > passiveValue) throw new Error('Invalid passive stock amount')

  return {
    currency, metalPrices: { gold, silver, currency },
    cashHawlMet: held('cash'), metalsHawlMet: held('metals'), stockHawlMet: held('stocks'),
    retirementHawlMet: held('retirement'), realEstateHawlMet: held('real_estate'),
    cryptoHawlMet: held('crypto'), debtHawlMet: held('debt'),
    cashValues: {
      cash_on_hand: n('cash_on_hand'), checking_account: n('checking_account'),
      savings_account: n('savings_account'), digital_wallets: n('digital_wallets'),
      foreign_currency: n('foreign_currency')
    },
    metalsValues: {
      gold_regular: n('gold_regular'), gold_occasional: n('gold_occasional'), gold_investment: n('gold_investment'),
      silver_regular: n('silver_regular'), silver_occasional: n('silver_occasional'), silver_investment: n('silver_investment'),
      silver_regular_purity: silverPurity(values.silver_regular_purity),
      silver_occasional_purity: silverPurity(values.silver_occasional_purity),
      silver_investment_purity: silverPurity(values.silver_investment_purity),
      gold_regular_purity: purity(values.gold_regular_purity),
      gold_occasional_purity: purity(values.gold_occasional_purity),
      gold_investment_purity: purity(values.gold_investment_purity)
    },
    stockValues: {
      activeStocks: [{ marketValue: stockValue }],
      passiveInvestments: { marketValue: passiveValue, zakatableValue: passiveBase },
      total_dividend_earnings: n('total_dividend_earnings'),
      fund_value: n('fund_value'), is_passive_fund: flag(values.is_passive_fund)
    },
    cryptoValues: { coins: [], total_value: cryptoValue },
    retirement: {
      tax_rate: rate(values.tax_rate, 20), penalty_rate: rate(values.penalty_rate, 10),
      include_restricted: flag(values.include_restricted),
      restricted_tax_rate: rate(values.restricted_tax_rate, 20),
      restricted_penalty_rate: rate(values.restricted_penalty_rate, 10),
      traditional_401k: n('traditional_401k'), traditional_ira: n('traditional_ira'),
      roth_401k: n('roth_401k'), roth_ira: n('roth_ira'), pension: n('pension'), other_retirement: n('other_retirement')
    },
    realEstateValues: {
      primary_residence_value: n('primary_residence_value'), rental_income: n('rental_income'),
      rental_expenses: n('rental_expenses'), property_for_sale_value: n('property_for_sale_value'),
      property_for_sale_active: flag(values.property_for_sale_active), vacant_land_value: n('vacant_land_value'),
      vacant_land_sold: flag(values.vacant_land_sold), sale_price: n('sale_price')
    },
    debtValues: {
      receivables: n('receivables'), short_term_liabilities: n('short_term_liabilities'),
      long_term_liabilities_annual: n('long_term_liabilities_annual')
    }
  }
}

export async function POST(request: Request) {
  let input: Portfolio
  try {
    input = readPortfolio(await request.json())
  } catch {
    return Response.json({ error: 'Provide valid asset values, Hawl status and positive metal prices in one currency.' }, { status: 400 })
  }

  const { combined, nisabStatus, cash, metals, stocks, crypto, retirement, realEstate, debt } = calculateZakat(input)
  if (![combined.totalValue, combined.zakatableValue, combined.zakatDue, nisabStatus.nisabValue].every(Number.isFinite)) {
    return Response.json({ error: 'Amounts exceed the supported range.' }, { status: 400 })
  }
  const totals = ({ total, zakatable, zakatDue }: typeof cash) => ({ total, zakatable, zakatDue })
  return Response.json({
    totalAssets: combined.totalValue,
    zakatableAmount: combined.zakatableValue,
    zakatDue: combined.zakatDue,
    isEligible: combined.meetsNisab,
    nisabThreshold: nisabStatus.nisabValue,
    currency: input.currency,
    breakdown: {
      cashAndBank: totals(cash),
      preciousMetals: { ...totals(metals), meetsNisab: combined.meetsNisab },
      stocks: totals(stocks), crypto: totals(crypto), retirement: totals(retirement),
      realEstate: totals(realEstate), debt: totals(debt)
    }
  })
}
