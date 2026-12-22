import type { ZakatState } from '@/store/types'

function column(value: string) {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value
}

export function buildZakatCsv(state: ZakatState) {
  const breakdown = state.getBreakdown()
  if (!breakdown.nisabStatus.nisabValue) throw new Error('Nisab is unavailable')
  const rows = ['Asset Type,Subcategory,Value,Zakatable Value,Zakat Due,Currency']
  const groups = [
    ['Cash & Bank', breakdown.cash],
    ['Precious Metals', breakdown.metals],
    ['Stocks & Investments', breakdown.stocks],
    ['Retirement Accounts', breakdown.retirement],
    ['Real Estate', breakdown.realEstate],
    ['Cryptocurrency', breakdown.crypto],
    ['Debt & Liabilities', breakdown.debt]
  ] as const
  for (const [name, group] of groups) {
    for (const item of Object.values(group.items)) {
      rows.push([name, item.label, item.value.toFixed(2), item.zakatable.toFixed(2),
        item.zakatDue.toFixed(2), state.currency].map(column).join(','))
    }
    rows.push('')
  }
  const { totalValue, zakatableValue, zakatDue } = breakdown.combined
  rows.push(['Summary', 'Total', totalValue.toFixed(2), zakatableValue.toFixed(2),
    zakatDue.toFixed(2), state.currency].join(','))
  return rows.join('\n') + '\n'
}
