'use client'

import { AmountInput } from '@/components/ui/form/amount-input'
import { Label } from '@/components/ui/form/label'
import { RealEstateValues } from '@/store/modules/realEstate'
import { Alert } from '@/components/ui/alert'
import { FAQ } from '@/components/ui/faq'
import { ASSET_FAQS } from '@/config/faqs'

export interface PrimaryResidenceTabProps {
  values: RealEstateValues
  errors: Record<string, string | undefined>
  currency: string
  onValueChange: (
    fieldId: keyof RealEstateValues,
    amount: number
  ) => void
}

export function PrimaryResidenceTab({
  values,
  errors,
  currency,
  onValueChange
}: PrimaryResidenceTabProps) {
  return (
    <div className="pt-6">
      <div className="space-y-6">
        <div>
          <FAQ
            title="Primary Residence"
            description="Primary residence used for personal accommodation is exempt from Zakat."
            items={ASSET_FAQS.realestate.primary}
            defaultOpen={false}
          />
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="primary_residence_value">Property Value</Label>
            <div className="relative">
              <div className="absolute inset-y-0 left-3 flex items-center">
                <span className="text-sm font-medium text-gray-900 mr-1">{currency}</span>
              </div>
              <AmountInput
                id="primary_residence_value"
                className="pl-16 text-sm bg-white"
                value={values.primary_residence_value || 0}
                onAmount={amount => onValueChange('primary_residence_value', amount)}
                placeholder="Enter property value (for record only)"
                error={errors.primary_residence_value}
              />
            </div>
            {errors.primary_residence_value && (
              <p className="text-sm text-red-500">{errors.primary_residence_value}</p>
            )}
            <p className="text-xs text-gray-500">
              This value is for record-keeping only and will not be included in Zakat calculations
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}