'use client'

import { useEffect, useId, useState } from 'react'
import { ChevronDown, Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { ZakatState } from '@/store/types'
import { type Explanation, type Language, validExplanation } from '@/lib/assistant'
import { ZAKAT_RATE } from '@/lib/constants'
import { formatCurrency } from '@/lib/utils'
import { roundCurrency } from '@/lib/utils/currency'
import { sendRequest, useAssistant } from './client'

type Result = ReturnType<ZakatState['getBreakdown']>
// Templates have no portfolio data. Share an in-flight request across the desktop
// and mobile panels and React's development remounts.
const cached = new Map<Language, Promise<Explanation>>()
function getCopy(language: Language) {
  const existing = cached.get(language)
  if (existing) return existing
  const request = sendRequest({ mode: 'explain', language }, AbortSignal.timeout(30000))
    .then(response => response.json())
    .then(value => {
      if (!validExplanation(value)) throw new Error('Invalid explanation')
      return value
    })
  cached.set(language, request)
  request.catch(() => cached.delete(language))
  return request
}
const local = {
  en: {
    reached: 'Your qualifying balance of [BASE] meets the [LIMIT] nisab. Applying [RATE] to the full balance gives [DUE] in zakat.',
    below: 'Your qualifying balance of [BASE] is [GAP] below the [LIMIT] nisab. No payment is due.',
    empty: 'No qualifying balance remains after exemptions and deductions.'
  },
  ru: {
    reached: 'Облагаемая сумма [BASE] достигает нисаба [LIMIT]. При ставке [RATE] со всей суммы закят составляет [DUE].',
    below: 'Облагаемая сумма [BASE] ниже нисаба [LIMIT] на [GAP]. Закят не требуется.',
    empty: 'После исключений и вычетов облагаемая сумма отсутствует.'
  }
}

function explanationText(result: Result, template: Explanation) {
  const { combined, nisabStatus } = result
  const money = (value: number) => formatCurrency(value, nisabStatus.currency)
  const amounts: Record<string, string> = {
    BASE: money(combined.zakatableValue), LIMIT: money(nisabStatus.nisabValue),
    RATE: ZAKAT_RATE * 100 + '%', DUE: money(combined.zakatDue),
    GAP: money(roundCurrency(nisabStatus.nisabValue) - roundCurrency(combined.zakatableValue))
  }
  const line = combined.meetsNisab ? template.reached : combined.zakatableValue ? template.below : template.empty
  return line.replace(/\[([A-Z]+)\]/g, (_, key: string) => amounts[key])
}

function ExplanationBody({ result, language }: { result: Result; language: Language }) {
  const t = useTranslations('summary')
  const ru = language === 'ru'
  const [copy, setCopy] = useState<Explanation>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    getCopy(language)
      .then(value => { if (current) setCopy(value) })
      .catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [language])

  const { cash, metals, stocks, retirement, realEstate, crypto, debt, combined, nisabStatus } = result
  const money = (value: number) => formatCurrency(value, nisabStatus.currency)
  const categories = [
    [t('assetBreakdown.cashBank'), cash], [t('assetBreakdown.preciousMetals'), metals],
    [t('assetBreakdown.stocks'), stocks], [t('assetBreakdown.retirement'), retirement],
    [t('assetBreakdown.realEstate'), realEstate], [t('assetBreakdown.crypto'), crypto]
  ] as const
  const excluded = categories.reduce((sum, [, group]) => sum + Math.max(0, group.total - group.zakatable), 0)
  const silver = nisabStatus.thresholds.silver <= nisabStatus.thresholds.gold
  return (
    <div className="space-y-3 pt-3 text-sm leading-relaxed text-gray-700" aria-live="polite">
      <dl className="space-y-1.5 text-xs tabular-nums">
        {categories.filter(([, group]) => group.zakatable > 0).map(([label, group]) => (
          <div key={label} className="flex flex-wrap justify-between gap-1"><dt>{label}</dt><dd>{money(group.zakatable)}</dd></div>
        ))}
        {Object.entries(debt.items).filter(([, item]) => item.zakatable !== 0).map(([key, item]) => (
          <div key={key} className="flex flex-wrap justify-between gap-1"><dt>{item.label}</dt><dd>{money(item.zakatable)}</dd></div>
        ))}
        {excluded > 0 && <div className="flex flex-wrap justify-between gap-1 text-gray-500">
          <dt>{ru ? 'Не включено' : 'Excluded from the calculation'}</dt><dd>{money(excluded)}</dd></div>}
        <div className="flex flex-wrap justify-between gap-1 border-t border-blue-100 pt-2 font-semibold text-gray-900">
          <dt>{t('tableHeaders.zakatableAmount')}</dt><dd>{money(combined.zakatableValue)}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-1">
          <dt>{silver ? t('silverNisab') : t('goldNisab')}</dt><dd>{money(nisabStatus.nisabValue)}</dd>
        </div>
      </dl>
      {copy || failed ? <p>{explanationText(result, copy ?? local[language])}</p>
        : <p className="animate-pulse">{ru ? 'Готовим пояснение…' : 'Preparing your explanation…'}</p>}
      <p className="text-xs leading-5 text-gray-500">
        {failed ? (ru ? 'ИИ недоступен. Показано локальное пояснение.' : 'AI unavailable. Showing the calculator’s explanation.')
          : (ru ? 'Пояснение ИИ. Суммы остаются в браузере.' : 'AI explanation. Your amounts stay in this browser.')}
      </p>
    </div>
  )
}

export function Explain({ result }: { result: Result }) {
  const { enabled, language } = useAssistant()
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!enabled || !result.nisabStatus.nisabValue) return null
  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-3">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 text-left text-sm font-medium text-blue-900">
        <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
        {language === 'ru' ? 'Объяснить расчёт' : 'Explain my calculation'}
        <ChevronDown aria-hidden className={`ml-auto h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} hidden={!open}>
        {open && <ExplanationBody key={language} result={result} language={language} />}
      </div>
    </div>
  )
}
