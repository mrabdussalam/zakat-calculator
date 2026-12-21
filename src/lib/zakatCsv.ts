import type { ZakatState } from '@/store/types'

function column(value: string) {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value
}

export function buildZakatCsv(state: ZakatState) {
  const breakdown = state.getBreakdown()
  if (!breakdown.nisabStatus.nisabValue) throw new Error('Nisab is unavailable')
  const rows = ['Asset Type,Subcategory,Value,Zakatable Value,Zakat Due,Hawl Status,Currency']
  const groups = [
    ['Cash & Bank', breakdown.cash, state.cashHawlMet],
    ['Precious Metals', breakdown.metals, state.metalsHawlMet],
    ['Stocks & Investments', breakdown.stocks, state.stockHawlMet],
    ['Retirement Accounts', breakdown.retirement, state.retirementHawlMet],
    ['Real Estate', breakdown.realEstate, state.realEstateHawlMet],
    ['Cryptocurrency', breakdown.crypto, state.cryptoHawlMet],
    ['Debt & Liabilities', breakdown.debt, state.debtHawlMet]
  ] as const
  for (const [name, group, hawlMet] of groups) {
    for (const item of Object.values(group.items)) {
      rows.push([name, item.label, item.value.toFixed(2), item.zakatable.toFixed(2),
        item.zakatDue.toFixed(2), item.isLiability ? 'N/A' : hawlMet ? 'Met' : 'Not Met', state.currency].map(column).join(','))
    }
    rows.push('')
  }
  const { totalValue, zakatableValue, zakatDue } = breakdown.combined
  rows.push(['Summary', 'Total', totalValue.toFixed(2), zakatableValue.toFixed(2),
    zakatDue.toFixed(2), '', state.currency].join(','))
  return rows.join('\n') + '\n'
}
