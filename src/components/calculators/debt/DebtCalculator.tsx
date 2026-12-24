'use client'

import { useCallback, useState, useEffect } from 'react'
import { useStoreHydration } from '@/hooks/useStoreHydration'
import { useCalculatorReset } from '@/hooks/useCalculatorReset'
import { AmountInput } from '@/components/ui/form/amount-input'
import { Label } from '@/components/ui/label'
import { useZakatStore } from '@/store/zakatStore'
import { FAQ } from '@/components/ui/faq'
import { ASSET_FAQS } from '@/config/faqs'
import type { FAQItem } from '@/config/faqs'
import { CalculatorNav } from '@/components/ui/calculator-nav'
import { DebtCalculatorProps, DebtCategory, DebtKey } from './types'

// Define debt categories
const RECEIVABLE_CATEGORIES: DebtCategory[] = [
    {
        id: 'receivables',
        name: 'Money Owed to You',
        description: 'Total amount of money others owe you that you expect to be repaid'
    }
]

const LIABILITY_CATEGORIES: DebtCategory[] = [
    {
        id: 'short_term_liabilities',
        name: 'Short-Term Debt',
        description: 'Debts you owe that are due within the next 12 months'
    },
    {
        id: 'long_term_liabilities_annual',
        name: 'Long-Term Debt (Annual Payment)',
        description: 'Annual payment amount for long-term debts like mortgages or student loans'
    }
]

export function DebtCalculator({
    currency,
    onUpdateValues,
    onCalculatorChange,
    onOpenSummary
}: DebtCalculatorProps) {
    const { debtValues, setDebtValue } = useZakatStore()

    const isHydrated = useStoreHydration()

    // Handle store resets
    const handleStoreReset = useCallback(() => {
        setTimeout(() => {
            onUpdateValues?.({
                receivables: 0,
                short_term_liabilities: 0,
                long_term_liabilities_annual: 0
            });
        }, 100);
    }, [onUpdateValues])

    useCalculatorReset(isHydrated, handleStoreReset)

    const handleValueChange = (key: string, amount: number) => {
        setDebtValue(key as DebtKey, amount)
        const { receivables, short_term_liabilities, long_term_liabilities_annual } = useZakatStore.getState().debtValues
        onUpdateValues?.({ receivables, short_term_liabilities, long_term_liabilities_annual })
    }

    return (
        <div className="space-y-8 w-full">
            {/* Main Content */}
            <div className="space-y-10 w-full">
                {/* Receivables Section */}
                <section className="w-full">
                    <FAQ
                        title="Money Owed to You (Receivables)"
                        description="Enter money that others owe you that you expect to be repaid."
                        items={{
                            items: (ASSET_FAQS.debt?.items || []).filter((faq: FAQItem) =>
                                faq.question === "What debts are zakatable?" ||
                                faq.question === "How do I handle money owed to me?"
                            ),
                            sources: ASSET_FAQS.debt?.sources
                        }}
                        defaultOpen={false}
                    />
                    <div className="mt-6 space-y-6 w-full">
                        {RECEIVABLE_CATEGORIES.map((category) => (
                            <div key={category.id} className="space-y-2 w-full">
                                <div className="flex items-center gap-1.5">
                                    <Label htmlFor={category.id}>
                                        {category.name}
                                    </Label>
                                </div>
                                <div className="relative w-full">
                                    <div className="absolute top-0 h-10 left-3 flex items-center pointer-events-none">
                                        <span className="text-sm font-medium text-gray-900">{currency}</span>
                                    </div>
                                    <AmountInput
                                        id={category.id}
                                        className="pl-12 text-sm bg-white w-full"
                                        value={debtValues[category.id as DebtKey]}
                                        onAmount={amount => handleValueChange(category.id, amount)}
                                        placeholder="Enter amount or calculation"
                                    />
                                </div>

                                <p className="text-xs text-gray-500">
                                    Debts owed to you are considered part of your zakatable assets.
                                </p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Liabilities Section */}
                <section className="w-full">
                    <FAQ
                        title="Money You Owe (Liabilities)"
                        description="Enter money that you owe to others. These amounts can be deducted from your zakatable assets."
                        items={{
                            items: (ASSET_FAQS.debt?.items || []).filter((faq: FAQItem) =>
                                faq.question === "How are long-term debts handled?" ||
                                faq.question === "Are all liabilities deductible?" ||
                                faq.question === "Can I deduct my student loan from my zakat calculation?" ||
                                faq.question === "Do I pay zakat on my mortgage?" ||
                                faq.question === "Are business loans deductible in zakat calculation?" ||
                                faq.question === "Should I deduct my monthly bills when calculating zakat?"
                            ),
                            sources: ASSET_FAQS.debt?.sources
                        }}
                        defaultOpen={false}
                    />
                    <div className="mt-6 space-y-6 w-full">
                        {LIABILITY_CATEGORIES.map((category) => (
                            <div key={category.id} className="space-y-2 w-full">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                        <Label htmlFor={category.id}>
                                            {category.name}
                                        </Label>
                                    </div>
                                    <span className="text-xs text-green-600 font-medium">
                                        Deductible
                                    </span>
                                </div>
                                <div className="relative w-full">
                                    <div className="absolute top-0 h-10 left-3 flex items-center pointer-events-none">
                                        <span className="text-sm font-medium text-gray-900">{currency}</span>
                                    </div>
                                    <AmountInput
                                        id={category.id}
                                        className="pl-12 text-sm bg-white w-full"
                                        value={debtValues[category.id as DebtKey]}
                                        onAmount={amount => handleValueChange(category.id, amount)}
                                        placeholder="Enter amount or calculation"
                                    />
                                </div>

                                <p className="text-xs text-gray-500">
                                    {category.id === 'short_term_liabilities' ?
                                        'Current month\'s utility bills, rent, or any personal loans due within a year.' :
                                        'Mortgages or student loans etc. Deduct only up to 12 months\' worth of principal repayments due within the forthcoming lunar year. Interest payments cannot be deducted.'}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>
            </div>

            {/* Navigation */}
            <CalculatorNav
                currentCalculator="debt"
                onCalculatorChange={onCalculatorChange}
                onOpenSummary={onOpenSummary}
            />
        </div>
    )
}
