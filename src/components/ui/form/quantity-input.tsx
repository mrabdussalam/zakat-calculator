'use client'

import type { Ref } from 'react'
import { readQuantity } from '@/lib/amount'
import { useLocale } from '@/i18n/LocaleProvider'
import { Input, type InputProps } from './input'

type QuantityProps = Omit<InputProps, 'onChange' | 'value' | 'type'> & {
  id: string
  value: string
  onText: (text: string) => void
  ref?: Ref<HTMLInputElement>
}

// A coin or share count. It follows the same number rules as AmountInput, but
// keeps the text as typed: long fractions stay exact and the form can clear it.
// A type="number" box can't be used here: browsers drop the comma from "0,5".
export function QuantityInput({ id, value, onText, ...props }: QuantityProps) {
  const { locale } = useLocale()
  const { message } = readQuantity(value, locale)
  return (
    <>
      <Input {...props} id={id} type="text" inputMode="decimal"
        value={value}
        error={message || props.error}
        aria-invalid={Boolean(message || props.error)}
        aria-describedby={message ? id + '-validation' : props['aria-describedby']}
        onChange={event => onText(event.target.value)}
      />
      {message && (
        <p id={id + '-validation'} role="alert" className="mt-1 text-xs text-red-600">{message}</p>
      )}
    </>
  )
}
