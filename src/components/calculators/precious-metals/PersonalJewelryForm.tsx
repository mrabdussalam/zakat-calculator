'use client'

import { useState, useRef, useLayoutEffect, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AmountInput } from '@/components/ui/form/amount-input'
import { Label } from '@/components/ui/label'
import { TooltipProvider } from '@/components/ui/tooltip'
import { FAQ } from '@/components/ui/faq'
import { ASSET_FAQS } from '@/config/faqs'
import { CalculatorNav } from '@/components/ui/calculator-nav'
import { cn, formatCurrency as formatCurrencyBase } from '@/lib/utils'
import { WEIGHT_UNITS, weightText, type WeightUnit } from '@/lib/utils/units'
import { useMetalsForm, useMetalsPrices, METAL_CATEGORIES, type MetalCategory } from '@/hooks/calculators/metals'
import { useZakatStore } from '@/store/zakatStore'
import type { GoldPurity } from '@/store/modules/metals.types'
import type { CalculatorProps } from '@/types/calculator'

// Gold purity options
const GOLD_PURITY_OPTIONS = [
  { value: '24K', label: '24K (99.9% pure)' },
  { value: '22K', label: '22K (91.7% pure)' },
  { value: '21K', label: '21K (87.5% pure)' },
  { value: '18K', label: '18K (75.0% pure)' }
];


export function PersonalJewelryForm({ currency, onCalculatorChange, onOpenSummary }: CalculatorProps) {
  const { selectedUnit, showInvestment, handleValueChange, handleUnitChange, handleInvestmentToggle } = useMetalsForm()
  const { metalPrices, isPricesLoading, getGoldPriceForPurity } = useMetalsPrices({ currency })
  const { metalsValues, setMetalsValues, setMetalsValue, getMetalsBreakdown } = useZakatStore()
  const { items } = getMetalsBreakdown()
  const selectedGoldPurity = metalsValues.gold_regular_purity || '24K'
  const handleGoldPurityChange = (purity: GoldPurity) =>
    setMetalsValues({ gold_regular_purity: purity, gold_occasional_purity: purity })
  const formatCurrency = (value: number) => formatCurrencyBase(value, currency)
  const getCurrentGoldPrice = () => getGoldPriceForPurity(selectedGoldPurity) ?? metalPrices.gold

  const unitRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [indicatorStyle, setIndicatorStyle] = useState({ width: 0, left: 0 })
  useLayoutEffect(() => {
    const element = unitRefs.current[selectedUnit]
    if (!element) return
    const measure = () => setIndicatorStyle({ width: element.offsetWidth, left: element.offsetLeft })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [selectedUnit])

  // Highlight only weights that were already filled when the unit changed.
  const [highlighted, setHighlighted] = useState<string[]>([])
  useEffect(() => {
    if (!highlighted.length) return
    const timer = setTimeout(() => setHighlighted([]), 1500)
    return () => clearTimeout(timer)
  }, [highlighted])

  function changeUnit(unit: WeightUnit) {
    if (unit === selectedUnit) return
    setHighlighted(METAL_CATEGORIES.filter(({ id }) => metalsValues[id] > 0).map(({ id }) => id))
    handleUnitChange(unit)
  }

  function weightField(category: MetalCategory) {
    const { id } = category
    const silver = id.startsWith('silver')
    const purityKey = `${id}_purity` as const
    return (
      <div key={id} className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Label htmlFor={id} className="font-medium">{category.name}</Label>
            {silver && metalsValues[id] > 0 && (
              <select id={purityKey} aria-label={category.name + ' purity'} className="bg-transparent text-xs text-gray-500"
                value={metalsValues[purityKey] ?? 100} onChange={e => setMetalsValue(purityKey, Number(e.target.value))}>
                {[100, 99.9, 95.8, 92.5, 90, 80].map(value => <option key={value} value={value}>{value}%</option>)}
              </select>
            )}
          </div>
          {!category.isZakatable && <span className="text-xs text-green-600 font-medium">May be exempt</span>}
        </div>
        <div className="relative group">
          <div className="absolute top-0 h-10 left-3 flex items-center pointer-events-none">
            <AnimatePresence mode="popLayout">
              <motion.span
                key={selectedUnit}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="flex h-6 min-w-6 items-center justify-center rounded-md bg-gray-100 px-1.5 text-sm font-medium text-gray-800"
              >
                {WEIGHT_UNITS[selectedUnit].symbol}
              </motion.span>
            </AnimatePresence>
          </div>
          <AmountInput
            id={id} kind="weight"
            maximum={Number.MAX_SAFE_INTEGER / WEIGHT_UNITS[selectedUnit].conversionFactor}
            className={cn(
              'pl-12 pr-32 text-sm bg-white border-gray-200 transition-colors duration-300 ease-in-out',
              highlighted.includes(id) && metalsValues[id] > 0 && 'bg-yellow-50'
            )}
            value={Number(weightText(metalsValues[id], selectedUnit))}
            onAmount={value => handleValueChange(id, value)}
            placeholder={`Enter weight in ${WEIGHT_UNITS[selectedUnit].label.toLowerCase()}`}
          />
          <div className="absolute top-0 h-10 right-3 flex items-center pointer-events-none">
            {isPricesLoading ? (
              <div className="flex items-center gap-2">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />
                <span className="text-sm text-gray-500">Fetching price...</span>
              </div>
            ) : (
              <span className="text-sm text-gray-500 whitespace-nowrap">≈ {formatCurrency(items[id].value)}</span>
            )}
          </div>
        </div>
        {id === 'gold_investment' && (
          <div className="text-xs text-gray-500 ml-1">
            Using <select id="gold_investment_purity" aria-label="Investment Gold purity"
              value={metalsValues.gold_investment_purity ?? '24K'}
              onChange={e => setMetalsValue('gold_investment_purity', e.target.value as GoldPurity)}
              className="bg-transparent text-xs text-gray-500">
              {GOLD_PURITY_OPTIONS.map(option => <option key={option.value}>{option.value}</option>)}
            </select> gold purity for calculation
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Form content */}
      <TooltipProvider delayDuration={50}>
        <div className="space-y-8">
          {/* Main Content */}
          <div className="space-y-10">
            {/* Personal Jewelry Section */}
            <div>
              <FAQ
                title="Personal Jewelry"
                description={`Enter the weight of your personal jewelry in ${WEIGHT_UNITS[selectedUnit].label.toLowerCase()}. Include all gold and silver items worn for personal use.`}
                items={ASSET_FAQS.metals}
                defaultOpen={false}
              />

              {/* Weight Unit Selection - More Compact UI */}
              <div className="mt-8 mb-8">
                <div className="relative">
                  <div className="flex rounded-xl bg-gray-50 px-1 py-1.5 relative">
                    <motion.div
                      className="absolute z-0 top-0 bottom-0 bg-white border border-gray-900 rounded-lg"
                      initial={false}
                      animate={{
                        width: indicatorStyle.width,
                        left: indicatorStyle.left,
                      }}
                      transition={{
                        type: "tween",
                        duration: 0.1
                      }}
                    />
                    {Object.values(WEIGHT_UNITS).map((unit) => (
                      <button
                        key={unit.value}
                        type="button"
                        aria-pressed={selectedUnit === unit.value}
                        onClick={() => changeUnit(unit.value)}
                        className={cn(
                          "flex-1 flex items-center justify-center px-4 py-1.5 text-sm font-medium rounded-lg relative z-10",
                          selectedUnit === unit.value
                            ? "text-gray-900"
                            : "text-gray-600 hover:text-gray-900"
                        )}
                        ref={(el) => {
                          if (el) unitRefs.current[unit.value] = el
                          return undefined
                        }}
                      >
                        <span className="text-sm">{unit.label} <span className={`text-sm ${selectedUnit === unit.value ? "text-gray-500" : "text-gray-500"}`}>({unit.symbol})</span></span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Gold Purity Selection */}
              <div className="mb-8">
                <div className="flex items-center justify-between mb-2">
                  <Label htmlFor="gold-purity" className="font-medium">Gold Purity</Label>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {GOLD_PURITY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selectedGoldPurity === option.value}
                      onClick={() => handleGoldPurityChange(option.value as '24K' | '22K' | '21K' | '18K')}
                      className={cn(
                        "flex flex-col items-center justify-center p-3 rounded-lg border",
                        selectedGoldPurity === option.value
                          ? "border-gray-700 bg-gray-50"
                          : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                      )}
                    >
                      <span className="text-sm font-medium">{option.value}</span>
                      <span className="text-xs text-gray-500">
                        {option.label.match(/\((.+)\)/)?.[1] || option.label.split(' ')[1]}
                      </span>
                    </button>
                  ))}
                </div>
                {!isPricesLoading && (
                  <div className="mt-2 text-xs text-gray-600">
                    Current {selectedGoldPurity} gold price: {formatCurrency(getCurrentGoldPrice())} per gram
                  </div>
                )}
              </div>

              <div className="space-y-8">
                {METAL_CATEGORIES.filter(cat => !cat.id.includes('investment')).map(weightField)}
              </div>
            </div>

            {/* Investment Metals Section */}
            <div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-gray-900">Investment Metals</h3>
                <p className="text-sm text-gray-600">
                  Do you also have any gold or silver held for investment? This includes gold/silver bars, coins, ETFs, or any precious metals held for value.
                </p>
              </div>
              <div className="mt-6">
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      handleInvestmentToggle(true);
                    }}
                    className={`relative rounded-lg border ${showInvestment ? 'border-gray-900 bg-gray-50' : 'border-gray-100'} p-4 hover:border-gray-200 hover:bg-gray-50/50`}
                  >
                    <h4 className="text-sm font-medium text-gray-900">Yes, I do</h4>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleInvestmentToggle(false);
                    }}
                    className={`relative rounded-lg border ${!showInvestment ? 'border-gray-900 bg-gray-50' : 'border-gray-100'} p-4 hover:border-gray-200 hover:bg-gray-50/50`}
                  >
                    <h4 className="text-sm font-medium text-gray-900">No, just jewelry</h4>
                  </button>
                </div>
              </div>

              {showInvestment && (
                <motion.div
                  className="mt-6 space-y-6"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{
                    duration: 0.2
                  }}
                >
                  {METAL_CATEGORIES.filter(cat => cat.id.includes('investment')).map(weightField)}
                </motion.div>
              )}
            </div>
            {/* Price Source Indicator - Compact Version */}
            <div className="mt-6 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  {!metalPrices.isCache && (
                    <span className="relative flex h-[8px] w-[8px] mr-2">
                      <span className="relative inline-flex rounded-full h-full w-full bg-green-500 opacity-80 animate-pulse"></span>
                    </span>
                  )}
                  <div className="flex items-center">
                    <span className="text-xs text-gray-400">
                      {isPricesLoading ? 'Waiting for metal prices' :
                        `${metalPrices.source === 'fallback' ? 'Backup prices' : 'Metal prices'} as of ${new Date(metalPrices.lastUpdated).toLocaleString()}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </TooltipProvider>
      <CalculatorNav currentCalculator="precious-metals" onCalculatorChange={onCalculatorChange} onOpenSummary={onOpenSummary} />
    </div>
  )
}
