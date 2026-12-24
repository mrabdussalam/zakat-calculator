'use client'

import { useCallback, useState } from 'react'
import { useCalculatorReset } from '@/hooks/useCalculatorReset'
import { evaluateExpression, type AmountKind } from '@/lib/amount'
import { useLocale } from '@/i18n/LocaleProvider'
import { Input, type InputProps } from './input'

type AmountProps = Omit<InputProps, 'onChange' | 'value' | 'type'> & {
  value: number
  onAmount: (amount: number) => void
  kind?: AmountKind
  maximum?: number
  showZero?: boolean
}

// Keep the expression editable locally. Only validated numeric values enter
// the portfolio. An invalid draft explicitly excludes its previous amount.
export function AmountInput({ id, value, onAmount, kind, maximum, showZero, onBlur, ...props }: AmountProps) {
  const [draft, setDraft] = useState<string>()
  const [message, setMessage] = useState('')
  const { locale } = useLocale()
  const reset = useCallback(() => { setDraft(undefined); setMessage('') }, [])
  useCalculatorReset(true, reset)
  function input(raw: string) {
    setDraft(raw)
    let amount = 0
    try {
      amount = evaluateExpression(raw, kind, locale)
      if (maximum !== undefined && amount > maximum) throw new Error('This value is too large.')
      setMessage('')
    } catch (error) {
      amount = 0
      setMessage(error instanceof Error ? error.message : 'Check this value.')
    }
    onAmount(amount)
  }
  return (
    <>
      <Input {...props} id={id} type="text" inputMode="decimal"
        value={draft ?? (value || showZero ? String(value) : '')}
        error={message || props.error}
        aria-invalid={Boolean(message || props.error)}
        aria-describedby={message ? id + '-validation' : props['aria-describedby']}
        onChange={event => input(event.target.value)}
        onBlur={event => {
          if (!message) setDraft(undefined)
          onBlur?.(event)
        }}
      />
      {message && (
        <p id={id + '-validation'} role="alert" className="mt-1 text-xs text-red-600">
          {message} This entry is excluded from totals.
        </p>
      )}
    </>
  )
}
