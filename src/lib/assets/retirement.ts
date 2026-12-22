/**
 * Retirement Calculator - Calculates Zakat on retirement accounts
 * - Traditional accounts use their net amount after estimated taxes and penalties.
 * - Restricted funds default to deferred. Annual treatment uses the estimated net amount.
 * - Withdrawn amounts are already net.
 * - Accounts are zakatable if hawl requirement is met
 * - Applies standard 2.5% Zakat rate on zakatable amounts
 */
import { AssetType, AssetBreakdown, AssetBreakdownItem, ZAKAT_RATE, safeCalculate } from './types'
import Decimal from 'decimal.js'
import { sumAmounts } from '../utils/currency'
import { RetirementValues } from '@/store/types'

export function netRetirement(balance: number, tax: number, penalty: number) {
  const retained = Decimal.max(0, new Decimal(100).minus(tax).minus(penalty))
  return new Decimal(balance).times(retained).div(100).toNumber()
}

function netTraditional(values: RetirementValues) {
  const balance = sumAmounts([safeCalculate(values.traditional_401k), safeCalculate(values.traditional_ira)])
  // Preserve estimates for existing accounts that predate editable rates.
  return netRetirement(balance, values.tax_rate ?? 20, values.penalty_rate ?? 10)
}

function netRestricted(values: RetirementValues) {
  return values.include_restricted
    ? netRetirement(safeCalculate(values.pension), values.restricted_tax_rate ?? 20, values.restricted_penalty_rate ?? 10)
    : 0
}

export const retirement: AssetType = {
  id: 'retirement',
  name: 'Retirement Accounts',
  color: '#0EA5E9', // Sky color

  calculateTotal: (values: RetirementValues): number => {
    if (!values) return 0

    const traditional401k = safeCalculate(values.traditional_401k)
    const traditionalIRA = safeCalculate(values.traditional_ira)
    const roth401k = safeCalculate(values.roth_401k)
    const rothIRA = safeCalculate(values.roth_ira)
    const pension = safeCalculate(values.pension)
    const otherRetirement = safeCalculate(values.other_retirement)

    return traditional401k + traditionalIRA + roth401k + rothIRA + pension + otherRetirement
  },

  calculateZakatable: (values: RetirementValues, _prices: undefined, hawlMet: boolean): number => {
    if (!values || !hawlMet) return 0

    return netTraditional(values) + netRestricted(values) + safeCalculate(values.other_retirement)
  },

  getBreakdown: (values: RetirementValues, _prices: undefined, hawlMet: boolean): AssetBreakdown => {
    if (!values) {
      return {
        total: 0,
        zakatable: 0,
        zakatDue: 0,
        items: {
          retirement_accounts: {
            value: 0,
            isZakatable: false,
            zakatable: 0,
            zakatDue: 0,
            label: 'Retirement Accounts',
            tooltip: 'No retirement accounts added yet',
            isExempt: false
          }
        }
      }
    }

    const traditionalTotal = sumAmounts([safeCalculate(values.traditional_401k), safeCalculate(values.traditional_ira)])
    const rothTotal = safeCalculate(values.roth_401k) + safeCalculate(values.roth_ira)
    const pension = safeCalculate(values.pension)
    const otherRetirement = safeCalculate(values.other_retirement)
    const otherZakatable = hawlMet ? otherRetirement : 0
    const total = retirement.calculateTotal(values)
    const zakatable = retirement.calculateZakatable(values, undefined, hawlMet)
    const netAmount = hawlMet ? netTraditional(values) : 0
    const pensionBase = hawlMet ? netRestricted(values) : 0
    const zakatDue = zakatable * ZAKAT_RATE
    const items: Record<string, AssetBreakdownItem> = {}

    // Always add traditional accounts, even if zero
    items.traditional_accounts = {
      value: traditionalTotal,
      isZakatable: hawlMet,
      zakatable: netAmount,
      zakatDue: netAmount * ZAKAT_RATE,
      label: 'Accessible Funds',
      tooltip: traditionalTotal > 0
        ? 'Gross amount before taxes and penalties. Zakat is due on net amount after deductions.'
        : 'No accessible funds added yet',
      isExempt: false
    }

    // Always add pension, even if zero
    items.pension = {
      value: pension, isZakatable: Boolean(hawlMet && values.include_restricted),
      zakatable: pensionBase, zakatDue: pensionBase * ZAKAT_RATE,
      label: 'Restricted Funds',
      tooltip: values.include_restricted ? 'Estimated net withdrawal' : 'Payment deferred until accessible',
      isExempt: !values.include_restricted
    }

    if (rothTotal) items.roth_accounts = {
      value: rothTotal, isZakatable: false, isExempt: true, zakatable: 0, zakatDue: 0,
      label: 'Roth Accounts', tooltip: 'Exempt Roth accounts'
    }
    if (otherRetirement) items.other_retirement = {
      value: otherRetirement, isZakatable: hawlMet, zakatable: otherZakatable, zakatDue: otherZakatable * ZAKAT_RATE,
      label: 'Withdrawn Funds', tooltip: 'Net retirement funds already withdrawn'
    }

    return {
      total,
      zakatable,
      zakatDue,
      items
    }
  }
} 