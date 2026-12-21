'use client'

import { useEffect, useState } from 'react'
import type { AnswerPart, AssistantRequest } from '@/lib/assistant'
import { useLocale } from '@/i18n/LocaleProvider'

export const historyPrefix = 'zakat-help-v1:'
export function clearHelpHistory() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(historyPrefix)) sessionStorage.removeItem(key)
    }
  } catch { /* Private browsing may block storage. */ }
}

let availability: Promise<boolean> | undefined
export function useAssistant() {
  const [enabled, setEnabled] = useState(false)
  const { locale } = useLocale()
  useEffect(() => {
    let mounted = true
    availability ??= fetch('/api/assistant', { cache: 'no-store' })
      .then(async r => r.ok && (await r.json()).enabled === true)
      .catch(() => { availability = undefined; return false })
    availability.then(value => { if (mounted) setEnabled(value) })
    return () => { mounted = false }
  }, [])
  return { enabled, language: locale }
}

export async function sendRequest(input: AssistantRequest, signal: AbortSignal) {
  const response = await fetch('/api/assistant', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    cache: 'no-store', signal
  })
  if (!response.ok) throw new Error(String(response.status))
  return response
}

export async function streamAnswer(response: Response, update: (part: AnswerPart) => void) {
  if (!response.body) throw new Error('Missing stream')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) throw new Error('Incomplete reply')
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        if (!line) continue
        const part = JSON.parse(line) as AnswerPart
        if ('error' in part) throw new Error('Reply failed')
        if ('done' in part) return
        update(part)
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
