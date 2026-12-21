'use client'

import { AmountInput } from '@/components/ui/form/amount-input'
import { Label } from '@/components/ui/label'
import { FAQ } from '@/components/ui/faq'
import { ASSET_FAQS } from '@/config/faqs'
import { CalculatorNav } from '@/components/ui/calculator-nav'
import { cn, formatCurrency } from '@/lib/utils'
import { WEIGHT_UNITS, weightText } from '@/lib/utils/units'
import { useMetalsForm, useMetalsPrices, METAL_CATEGORIES, type MetalCategory } from '@/hooks/calculators/metals'
import { useZakatStore } from '@/store/zakatStore'
import { GOLD_PURITY } from '@/lib/assets/precious-metals'
import type { GoldPurity } from '@/store/modules/metals.types'
import type { CalculatorProps } from '@/types/calculator'

export function PersonalJewelryForm({ currency, onCalculatorChange, onOpenSummary }: CalculatorProps) {
  const { selectedUnit, showInvestment, handleValueChange, handleUnitChange, handleInvestmentToggle } = useMetalsForm()
  const { metalPrices, isPricesLoading } = useMetalsPrices({ currency })
  const { metalsValues, setMetalsValue, getMetalsBreakdown } = useZakatStore()
  const { items } = getMetalsBreakdown()
  const unit = WEIGHT_UNITS[selectedUnit]

  function weightField({ id, name, isZakatable }: MetalCategory) {
    const gold = id.startsWith('gold')
    const key = `${id}_purity` as const
    const purity = metalsValues[key] ?? (gold ? '24K' : 100)
    return (
      <div key={id} className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={id}>{name}</Label>
          {!isZakatable && <span className="text-xs text-green-700">May be exempt</span>}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <div className="relative min-w-0">
            <span className="absolute left-3 top-2 flex h-6 min-w-6 items-center justify-center rounded-md bg-gray-100 px-1.5 text-sm">
              {unit.symbol}
            </span>
            <AmountInput
              key={selectedUnit}
              id={id} kind="weight" className="pl-12" placeholder={`Weight in ${unit.label.toLowerCase()}`}
              maximum={Number.MAX_SAFE_INTEGER / unit.conversionFactor}
              value={Number(weightText(metalsValues[id], selectedUnit))}
              onAmount={amount => handleValueChange(id, amount)}
            />
          </div>
          <select id={key} aria-label={`${name} purity`} className="h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm"
            value={purity} onChange={event => setMetalsValue(key, gold ? event.target.value as GoldPurity : Number(event.target.value))}>
            {gold ? Object.keys(GOLD_PURITY).map(k => <option key={k} value={k}>{k}</option>)
              : [100, 99.9, 95.8, 92.5, 90, 80].map(percent =>
                <option key={percent} value={percent}>{percent}%{percent === 92.5 ? ' sterling' : ''}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap justify-between gap-1 text-xs text-gray-500">
          <span>{gold ? 'Gold' : 'Silver'} purity · {purity}{gold ? '' : '%'}</span>
          <span>{isPricesLoading ? 'Fetching price…' : '≈ ' + formatCurrency(items[id].value, currency)}</span>
        </div>
      </div>
    )
  }

  const option = 'flex-1 rounded-lg border px-2 py-2 text-sm font-medium'
  return (
    <div className="space-y-8">
      <FAQ title="Personal Jewelry"
        description="Enter each weight and select its purity. Keep investment metals separate from jewelry."
        items={ASSET_FAQS.metals} defaultOpen={false} />
      <div className="flex gap-1 rounded-xl bg-gray-50 p-1" role="group" aria-label="Weight unit">
        {Object.values(WEIGHT_UNITS).map(choice => (
          <button key={choice.value} type="button" onClick={() => handleUnitChange(choice.value)}
            aria-pressed={choice.value === selectedUnit}
            className={cn(option, choice.value === selectedUnit ? 'border-gray-900 bg-white' : 'border-transparent text-gray-600')}>
            {choice.label} ({choice.symbol})
          </button>
        ))}
      </div>
      {!isPricesLoading && (
        <p className="text-sm text-gray-600">
          Pure metal per gram · Gold {formatCurrency(metalPrices.gold, currency)} · Silver {formatCurrency(metalPrices.silver, currency)}
        </p>
      )}
      {METAL_CATEGORIES.filter(c => !c.id.endsWith('_investment')).map(weightField)}
      <section className="space-y-3">
        <h3 className="text-base font-semibold">Investment Metals</h3>
        <p className="text-sm text-gray-600">Do you hold gold or silver as an investment?</p>
        <div className="flex gap-3">
          {[true, false].map(show => (
            <button key={String(show)} type="button" aria-pressed={showInvestment === show}
              onClick={() => handleInvestmentToggle(show)}
              className={cn(option, showInvestment === show ? 'border-gray-900 bg-gray-50' : 'border-gray-200')}>
              {show ? 'Yes, I do' : 'No, just jewelry'}
            </button>
          ))}
        </div>
      </section>
      {showInvestment && METAL_CATEGORIES.filter(c => c.id.endsWith('_investment')).map(weightField)}
      <p className="text-xs text-gray-500">{isPricesLoading ? 'Waiting for metal prices' :
        `${metalPrices.source === 'fallback' ? 'Backup prices' : 'Metal prices'} as of ${new Date(metalPrices.lastUpdated).toLocaleString()}`}</p>
      <CalculatorNav currentCalculator="precious-metals" onCalculatorChange={onCalculatorChange} onOpenSummary={onOpenSummary} />
    </div>
  )
}
