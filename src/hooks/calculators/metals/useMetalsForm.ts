import { useCallback, useState } from 'react'
import { useZakatStore } from '@/store/zakatStore'
import { toGrams } from '@/lib/utils/units'
import { useCalculatorReset } from '@/hooks/useCalculatorReset'

// Define and export the MetalCategory interface
export interface MetalCategory {
    id: `${'gold' | 'silver'}_${'regular' | 'occasional' | 'investment'}`;
    name: string;
    description: string;
    isZakatable: boolean;
}

// Define and export the METAL_CATEGORIES constant
export const METAL_CATEGORIES: MetalCategory[] = [
    {
        id: 'gold_regular',
        name: 'Regularly Worn Gold',
        description: 'Gold jewelry worn daily or very frequently',
        isZakatable: false
    },
    {
        id: 'gold_occasional',
        name: 'Occasionally Worn Gold',
        description: 'Gold jewelry worn only for special occasions',
        isZakatable: true
    },
    {
        id: 'gold_investment',
        name: 'Investment Gold',
        description: 'Gold bars, coins, or jewelry kept for investment',
        isZakatable: true
    },
    {
        id: 'silver_regular',
        name: 'Regularly Worn Silver',
        description: 'Silver jewelry worn daily or very frequently',
        isZakatable: false
    },
    {
        id: 'silver_occasional',
        name: 'Occasionally Worn Silver',
        description: 'Silver jewelry worn only for special occasions',
        isZakatable: true
    },
    {
        id: 'silver_investment',
        name: 'Investment Silver',
        description: 'Silver bars, coins, or jewelry kept for investment',
        isZakatable: true
    }
];

export function useMetalsForm() {
  const { metalsValues, metalsPreferences, setMetalsValue, setMetalsValues, setMetalsWeightUnit } = useZakatStore()
  const selectedUnit = metalsPreferences.weightUnit
  const [showInvestment, setShowInvestment] = useState(() =>
    metalsValues.gold_investment > 0 || metalsValues.silver_investment > 0)
  useCalculatorReset(true, useCallback(() => setShowInvestment(false), []))

  function handleInvestmentToggle(show: boolean) {
    setShowInvestment(show)
    if (!show) setMetalsValues({ gold_investment: 0, silver_investment: 0 })
  }

  return {
    selectedUnit, showInvestment, handleInvestmentToggle,
    handleUnitChange: setMetalsWeightUnit,
    handleValueChange: (id: MetalCategory['id'], amount: number) =>
      setMetalsValue(id, toGrams(amount, selectedUnit))
  }
}
