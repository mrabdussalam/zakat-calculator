/**
 * Retirement Calculator - Calculates Zakat on retirement accounts
 * - Traditional accounts use their net amount after estimated taxes and penalties.
 * - Pension and Roth balances are excluded under the existing calculator rules.
 * - Withdrawn amounts are already net.
 * - Accounts are zakatable if hawl requirement is met
 * - Applies standard 2.5% Zakat rate on zakatable amounts
 */
import { AssetType, AssetBreakdown, AssetBreakdownItem, ZAKAT_RATE, safeCalculate } from './types'
import { RetirementValues } from '@/store/types'

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface RetirementPrices {
  // No additional prices needed for retirement accounts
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

    // Only accessible funds (traditional accounts) and withdrawn amounts are zakatable
    // Pension is exempt (locked funds)
    const traditional401k = safeCalculate(values.traditional_401k)
    const traditionalIRA = safeCalculate(values.traditional_ira)
    const traditionalTotal = traditional401k + traditionalIRA

    // Calculate net amount after tax and penalties
    const taxRate = 0.20 // 20% tax
    const penaltyRate = 0.10 // 10% penalty
    const taxAmount = traditionalTotal * taxRate
    const penaltyAmount = traditionalTotal * penaltyRate
    const netAmount = traditionalTotal - taxAmount - penaltyAmount

    // Other retirement is already net amount
    const otherRetirement = safeCalculate(values.other_retirement)

    return hawlMet ? (netAmount + otherRetirement) : 0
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

    const traditionalTotal = safeCalculate(values.traditional_401k) + safeCalculate(values.traditional_ira)
    const rothTotal = safeCalculate(values.roth_401k) + safeCalculate(values.roth_ira)
    const pension = safeCalculate(values.pension)
    const otherRetirement = safeCalculate(values.other_retirement)
    const otherZakatable = hawlMet ? otherRetirement : 0
    const total = retirement.calculateTotal(values)
    const zakatable = retirement.calculateZakatable(values, undefined, hawlMet)
    const netAmount = zakatable - otherZakatable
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
      value: pension,
      isZakatable: false,
      zakatable: 0,
      zakatDue: 0,
      label: 'Locked Funds',
      tooltip: pension > 0
        ? 'Funds are locked until retirement - Zakat is deferred'
        : 'No locked funds added yet',
      isExempt: true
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