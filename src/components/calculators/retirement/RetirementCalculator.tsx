'use client'

import { useCallback, useState } from 'react'
import { useZakatStore } from '@/store/zakatStore'
import { Label } from '@/components/ui/label'
import { AmountInput } from '@/components/ui/form/amount-input'
import { RadioGroup, RadioGroupCard } from '@/components/ui/form/radio-group'
import { FAQ } from '@/components/ui/faq'
import { ASSET_FAQS } from '@/config/faqs'
import { InfoIcon } from '@/components/ui/icons'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { CalculatorSummary } from '@/components/ui/calculator-summary'
import { formatCurrency as formatCurrencyBase } from '@/lib/utils'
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

  const accessibility = section
  const accountDetails = {
    balance, taxRate: tax, penaltyRate: penalty,
    isWithdrawn: restricted && values.other_retirement > 0,
    withdrawnAmount: values.other_retirement
  }
  const netAmount = item.zakatable
  const formatCurrency = (amount: number) => formatCurrencyBase(amount, currency)

  const deductions = (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <Label htmlFor="taxRate">Estimated Tax Rate</Label>
          <Tooltip>
            <TooltipTrigger>
              <InfoIcon className="h-4 w-4 text-gray-400" />
            </TooltipTrigger>
            <TooltipContent>
              Percentage of your account balance that would be deducted for taxes if withdrawn early
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="relative">
          <AmountInput
            id="taxRate"
            maximum={100} showZero
            value={tax}
            onAmount={amount => updateRetirementValues({ [taxKey]: amount })}
            placeholder="e.g., 20"
            className="pr-8 text-sm bg-white"
          />
          <div className="absolute top-0 h-10 right-3 pointer-events-none flex items-center">
            <span className="text-sm font-medium text-gray-600">%</span>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <Label htmlFor="penaltyRate">Early Withdrawal Penalty</Label>
          <Tooltip>
            <TooltipTrigger>
              <InfoIcon className="h-4 w-4 text-gray-400" />
            </TooltipTrigger>
            <TooltipContent>
              Percentage penalty applied for withdrawing before retirement age
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="relative">
          <AmountInput
            id="penaltyRate"
            maximum={100} showZero
            value={penalty}
            onAmount={amount => updateRetirementValues({ [penaltyKey]: amount })}
            placeholder="e.g., 10"
            className="pr-8 text-sm bg-white"
          />
          <div className="absolute top-0 h-10 right-3 pointer-events-none flex items-center">
            <span className="text-sm font-medium text-gray-600">%</span>
          </div>
        </div>
      </div>
      {tax + penalty > 100 && (
        <p role="alert" className="text-sm text-red-600">Combined deductions exceed 100%. This balance contributes zero until corrected.</p>
      )}
    </>
  )

  // Prepare summary sections based on accessibility
  const summaryItems = annual ? [
    {
      title: "Account Details",
      items: [
        {
          label: "Current Balance",
          value: formatCurrency(accountDetails.balance),
          tooltip: "Total value of accessible retirement funds",
          isExempt: false,
          isZakatable: false
        },
        {
          label: "Tax Rate",
          value: `${accountDetails.taxRate}%`,
          tooltip: "Estimated tax rate on withdrawal",
          isExempt: false,
          isZakatable: false
        },
        {
          label: "Early Withdrawal Penalty",
          value: `${accountDetails.penaltyRate}%`,
          tooltip: "Additional penalty for early withdrawal",
          isExempt: false,
          isZakatable: false
        }
      ]
    },
    {
      title: "Calculation",
      items: [
        {
          label: "Gross Amount",
          value: formatCurrency(accountDetails.balance),
          tooltip: "Total retirement account balance",
          isExempt: false,
          isZakatable: false
        },
        {
          label: "Tax Amount",
          value: formatCurrency((accountDetails.taxRate / 100) * accountDetails.balance),
          tooltip: "Estimated taxes on withdrawal",
          isExempt: true,
          isZakatable: false
        },
        {
          label: "Penalty Amount",
          value: formatCurrency((accountDetails.penaltyRate / 100) * accountDetails.balance),
          tooltip: "Early withdrawal penalty",
          isExempt: true,
          isZakatable: false
        },
        {
          label: "Net Amount (After Tax & Penalties)",
          value: formatCurrency(netAmount),
          tooltip: "Amount available after deducting taxes and penalties",
          isExempt: false,
          isZakatable: true
        }
      ],
      showBorder: true
    }
  ] : accountDetails.isWithdrawn ? [
    {
      title: "Withdrawn Funds",
      items: [
        {
          label: "Withdrawn Amount",
          value: formatCurrency(accountDetails.withdrawnAmount),
          tooltip: "Amount already withdrawn from retirement account",
          isExempt: false,
          isZakatable: true
        }
      ]
    }
  ] : [
    {
      title: "Account Details",
      items: [
        {
          label: "Current Balance",
          value: formatCurrency(accountDetails.balance),
          tooltip: "Total value of retirement funds (for record keeping only)",
          isExempt: true,
          isZakatable: false
        }
      ]
    }
  ]

  return (
    <div className="space-y-6">
      <div>
        <FAQ
          title="Retirement Accounts"
          description="Determine if your retirement funds are accessible and calculate Zakat accordingly."
          items={ASSET_FAQS.retirement}
          defaultOpen={false}
        />
      </div>

      <div className="space-y-10">
        {/* Fund Accessibility Selection */}
        <section>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Label>Are These Funds Accessible?</Label>
              </div>
            </div>
            <RadioGroup
              value={accessibility}
              onValueChange={setSection}
              className="grid grid-cols-2 gap-4"
            >
              <RadioGroupCard
                value="accessible"
                title="Accessible Funds"
                description="Can be withdrawn now (e.g., vested 401k if over 59½)"
              />
              <RadioGroupCard
                value="restricted"
                title="Restricted Funds"
                description="Cannot withdraw without penalties"
              />
            </RadioGroup>
          </div>
        </section>

        {accessibility === 'accessible' ? (
          // Inputs for accessible funds
          <section>
            <div className="space-y-6">
              <div className="space-y-1.5">
                <Label htmlFor="balance">Total Retirement Account Balance</Label>
                <p className="text-sm text-gray-600">
                  Enter the total value of your retirement savings (401k, IRA, pension funds). You can find this in your retirement account summary or brokerage statement.
                </p>
                <div className="relative">
                  <div className="absolute top-0 h-10 left-3 pointer-events-none flex items-center">
                    <span className="text-sm font-medium text-gray-900">{currency}</span>
                  </div>
                  <AmountInput
                    id="balance"
                    value={balance}
                    onAmount={amount => updateRetirementValues({ traditional_401k: amount, tax_rate: tax, penalty_rate: penalty })}
                    placeholder="e.g., 50,000"
                    className="pl-12 text-sm bg-white"
                  />
                </div>
              </div>

              {deductions}
            </div>
          </section>
        ) : (
          // Information for locked funds
          <section>
            <div className="space-y-6">
              <div className="space-y-4">
                <p className="text-sm text-gray-600">
                  Your retirement funds are restricted until retirement. There are two scholarly views on Zakat for such funds:
                </p>

                <div className="grid grid-cols-2 gap-4">
                  <button type="button" aria-pressed={!!annual}
                    onClick={() => updateRetirementValues({ include_restricted: true })}
                    className="text-left p-4 bg-blue-50/50 rounded-lg border border-blue-100 aria-pressed:border-gray-900">
                    <div className="mb-2">
                      <p className="text-[10px] font-medium text-gray-900 uppercase tracking-widest">View 1</p>
                      <h4 className="text-sm font-medium text-gray-900">Annual Payment</h4>
                    </div>
                    <p className="text-sm text-gray-600">Pay Zakat yearly on the estimated amount you would receive after penalties and taxes (2.5% of net withdrawable amount).</p>
                  </button>
                  <button type="button" aria-pressed={!annual}
                    onClick={() => updateRetirementValues({ include_restricted: false })}
                    className="text-left p-4 bg-blue-50/50 rounded-lg border border-blue-100 aria-pressed:border-gray-900">
                    <div className="mb-2">
                      <p className="text-[10px] font-medium text-gray-900 uppercase tracking-widest">View 2</p>
                      <h4 className="text-sm font-medium text-gray-900">Defer Payment</h4>
                    </div>
                    <p className="text-sm text-gray-600">Delay Zakat until funds are accessible. Then pay on total balance and consider previous years.</p>
                  </button>
                </div>

                <p className="text-xs text-gray-500">See FAQ above for detailed guidance from the Fiqh Council of North America.</p>
              </div>

              {/* Account Balance Input for Record Keeping */}
              <div className="space-y-2">
                <Label htmlFor="recordBalance">Account Balance</Label>
                <div className="relative">
                  <div className="absolute top-0 h-10 left-3 pointer-events-none flex items-center">
                    <span className="text-sm font-medium text-gray-900 mr-1">{currency}</span>
                  </div>
                  <AmountInput
                    id="recordBalance"
                    value={balance}
                    onAmount={amount => updateRetirementValues({ pension: amount })}
                    placeholder={annual ? 'Enter account balance' : 'Enter account balance (for record only)'}
                    className="pl-12 text-sm bg-white"
                  />
                </div>
                <p className="text-xs text-gray-500">
                  {annual ? 'The net amount after taxes and penalties will be included in Zakat calculations.'
                    : 'This value is for record-keeping only and will not be included in Zakat calculations'}
                </p>
              </div>
              {annual && deductions}
            </div>
          </section>
        )}

        {(accessibility === 'accessible' || accountDetails.isWithdrawn || accountDetails.balance > 0) && (
          <section>
            <CalculatorSummary
              title="Retirement Account Summary"
              description="Review your retirement account details and calculated Zakat."
              sections={summaryItems}
              hawlMet={true}
              zakatAmount={item.zakatDue}
              currency={currency}
              footnote={annual ? {
                text: "Zakat is calculated on the net amount after taxes and penalties.",
                tooltip: "This ensures you only pay Zakat on the amount you can actually access."
              } : accountDetails.isWithdrawn ? {
                text: "Zakat is due on withdrawn amounts in the year they are received.",
                tooltip: "Future withdrawals will be subject to Zakat when they occur."
              } : {
                text: "Zakat is deferred on locked retirement funds until they become accessible.",
                tooltip: "The balance is recorded for asset tracking but is not included in Zakat calculations."
              }}
            />
          </section>
        )}
      </div>

      {/* Navigation */}
      <CalculatorNav
        currentCalculator="retirement"
        onCalculatorChange={onCalculatorChange}
        onOpenSummary={onOpenSummary}
      />
    </div>
  )
}
