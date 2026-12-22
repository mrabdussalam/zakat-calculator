import type { HelpTopic } from '@/config/faqs'
import type { SourceKey } from '@/config/sources'

export type Language = 'en' | 'ru'
export type Explanation = { reached: string; below: string; empty: string }
export type AssistantRequest =
  | { mode: 'explain'; language: Language }
  | { mode: 'ask'; language: Language; topic: HelpTopic; question: string }

export type AnswerPart = { text: string } | { sources: SourceKey[] } | { error: true } | { done: true }
export const QUESTION_LIMIT = 500

// Help takes general questions. Personal amounts belong in the calculator.
export function hasPrivateDetails(text: string) {
  return /@|\p{Sc}|\d{4,}|\b(?:USD|EUR|GBP|PKR|CAD|INR|RUB|QAR|SAR|AED)\s*\d|\d[\d,. ]*\s*(?:dollars?|euros?|pounds?|rupees?|k|million|thousand)\b|\d{1,3}(?:[, ]\d{3})+|(?:LLM_|sk-|bearer\s|api[_ -]?key\b)/iu.test(text.replace(/\b401\s*\(?k\)?/gi, 'retirement plan'))
}

// Templates contain no actual financial data. Only substitute known tokens in the browser.
export function validExplanation(value: unknown): value is Explanation {
  if (!value || typeof value !== 'object') return false
  const required: Record<string, string[]> = { reached: ['BASE', 'LIMIT', 'RATE', 'DUE'], below: ['BASE', 'LIMIT', 'GAP'], empty: [] }
  return Object.entries(required).every(([key, expected]) => {
    const line = (value as Record<string, unknown>)[key]
    if (typeof line !== 'string' || !line.trim() || line.length > 440 || /[\d<>]|https?:|www\.|\p{Sc}/iu.test(line)) return false
    const names = [...line.matchAll(/\[([A-Z]+)\]/g)].map(match => match[1])
    return expected.every(token => names.includes(token)) && names.every(token => expected.includes(token)) &&
      !/[\[\]]/.test(line.replace(/\[[A-Z]+\]/g, ''))
  })
}
