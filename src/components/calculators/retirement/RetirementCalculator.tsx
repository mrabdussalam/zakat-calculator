'use client'

import { useCallback, useState } from 'react'
import { useZakatStore } from '@/store/zakatStore'
import { Label } from '@/components/ui/label'
import { AmountInput } from '@/components/ui/form/amount-input'
import { RadioGroup, RadioGroupCard } from '@/components/ui/form/radio-group'
import { FAQ } from '@/components/ui/faq'
import { ASSET_FAQS } from '@/config/faqs'
import { formatCurrency } from '@/lib/utils'
import { CalculatorNav } from '@/components/ui/calculator-nav'
import type { CalculatorProps } from '@/types/calculator'
import { useCalculatorReset } from '@/hooks/useCalculatorReset'

export function RetirementCalculator({ currency, onCalculatorChange, onOpenSummary }: CalculatorProps) {
  const { retirement: values, updateRetirementValues, getBreakdown } = useZakatStore()
  const [section, setSection] = useState(values.traditional_401k > 0 ? 'accessible' : 'restricted')
  useCalculatorReset(true, useCallback(() => setSection('restricted'), []))
  const restricted = section === 'restricted'
  const annual = !restricted || values.include_restricted
  const balance = restricted ? values.pension : values.traditional_401k
  const taxKey = restricted ? 'restricted_tax_rate' : 'tax_rate'
  const penaltyKey = restricted ? 'restricted_penalty_rate' : 'penalty_rate'
  const tax = values[taxKey] ?? 20
  // New accessible funds have no presumed early-withdrawal penalty. Saved balances keep the prior estimate.
  const penalty = values[penaltyKey] ?? (restricted || values.traditional_401k || values.traditional_ira ? 10 : 0)
  const item = getBreakdown().retirement.items[restricted ? 'pension' : 'traditional_accounts']

  function percentage(id: string, label: string, key: typeof taxKey | typeof penaltyKey, value: number) {
    return (
      <div className="min-w-0 space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <div className="relative">
          <AmountInput id={id} value={value} maximum={100} showZero
            onAmount={amount => updateRetirementValues({ [key]: amount })} className="pr-9" />
          <span aria-hidden className="pointer-events-none absolute right-3 top-2 text-gray-500">%</span>
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-8">
      <FAQ title="Retirement Accounts" description="Enter accessible and restricted balances separately. Count each account once."
        items={ASSET_FAQS.retirement} defaultOpen={false} />
      <RadioGroup aria-label="Balance to edit" value={section} onValueChange={setSection} className="grid grid-cols-2 gap-3">
        <RadioGroupCard value="accessible" title="Accessible Funds" description={formatCurrency(values.traditional_401k, currency)} />
        <RadioGroupCard value="restricted" title="Restricted Funds" description={formatCurrency(values.pension, currency)} />
      </RadioGroup>
      {restricted && (
        <div className="space-y-3">
          <h3 className="font-medium">How do you treat restricted funds?</h3>
          <RadioGroup aria-label="Restricted funds treatment" value={annual ? 'annual' : 'defer'}
            onValueChange={method => updateRetirementValues({ include_restricted: method === 'annual' })}>
            <RadioGroupCard value="annual" title="Annual Payment" description="Include the amount you could withdraw after taxes and penalties." />
            <RadioGroupCard value="defer" title="Defer Payment" description="Keep the balance for your records. It is excluded from qualifying wealth until accessible." />
          </RadioGroup>
        </div>
      )}
      <section key={section} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor={restricted ? 'recordBalance' : 'balance'}>{restricted ? 'Restricted' : 'Accessible'} balance ({currency})</Label>
          <AmountInput id={restricted ? 'recordBalance' : 'balance'} value={balance}
            onAmount={amount => updateRetirementValues(restricted ? { pension: amount }
              : { traditional_401k: amount, tax_rate: tax, penalty_rate: penalty })} placeholder="Enter balance" />
        </div>
        {annual && (
          <>
            <div className="grid grid-cols-2 gap-4">
              {percentage('taxRate', 'Estimated Tax Rate', taxKey, tax)}
              {percentage('penaltyRate', 'Withdrawal Penalty', penaltyKey, penalty)}
            </div>
            <p className="text-sm text-gray-600">Enter your estimated rates. Use 0% for any deduction that does not apply.</p>
            {tax + penalty > 100 && <p role="alert" className="text-sm text-red-600">Combined deductions exceed 100%. This balance contributes zero until corrected.</p>}
          </>
        )}
        <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-gray-50 p-4 text-sm">
          <span>Qualifying {section} funds</span><strong>{formatCurrency(item.zakatable, currency)}</strong>
        </div>
      </section>
      <CalculatorNav currentCalculator="retirement" onCalculatorChange={onCalculatorChange} onOpenSummary={onOpenSummary} />
    </div>
  )
}
