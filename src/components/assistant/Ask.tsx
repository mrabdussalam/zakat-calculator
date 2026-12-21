'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ArrowUp, LoaderCircle, Sparkles } from 'lucide-react'
import { Sources } from '@/components/ui/sources'
import type { FAQItem, HelpTopic } from '@/config/faqs'
import { hasPrivateDetails, QUESTION_LIMIT, type Language } from '@/lib/assistant'
import { historyPrefix, sendRequest, streamAnswer } from './client'

export function Ask({ topic, language }: { topic: HelpTopic; language: Language }) {
  const ru = language === 'ru'
  const key = historyPrefix + language + ':' + topic
  const notice = useId()
  const [rows, setRows] = useState<FAQItem[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || '[]')
      return Array.isArray(saved) ? saved.filter(row => typeof row?.answer === 'string' &&
        typeof row?.question === 'string' && Array.isArray(row.sources)).slice(-10) : []
    } catch { return [] }
  })
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<FAQItem>()
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    function reset() {
      request.current?.abort()
      request.current = null
      setPending(undefined)
      setRows([])
      setDraft('')
      setError('')
    }
    window.addEventListener('zakat-store-reset', reset)
    return () => {
      request.current?.abort()
      window.removeEventListener('zakat-store-reset', reset)
    }
  }, [])

  function save(next: FAQItem[]) {
    setRows(next)
    try {
      if (next.length) sessionStorage.setItem(key, JSON.stringify(next))
      else sessionStorage.removeItem(key)
    } catch { /* Keep answers in memory if tab storage is unavailable. */ }
  }

  async function submit() {
    const question = draft.trim()
    if (!question || request.current) return
    if (hasPrivateDetails(question)) {
      setError(ru ? 'Удалите личные данные и суммы.' : 'Remove personal details and amounts, then ask in general terms.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    let item: FAQItem = { question, answer: '', sources: [] }
    setPending(item)
    setDraft('')
    setError('')
    try {
      const response = await sendRequest({ mode: 'ask', topic, language, question }, controller.signal)
      await streamAnswer(response, part => {
        if (controller.signal.aborted) return
        if ('text' in part) item = { ...item, answer: item.answer + part.text }
        if ('sources' in part) item = { ...item, sources: part.sources }
        setPending(item)
      })
      if (!controller.signal.aborted && item.answer) save([...rows, item].slice(-10))
    } catch (e) {
      if (controller.signal.aborted) return
      setDraft(question)
      setError(e instanceof Error && e.message === '429'
        ? (ru ? 'Лимит запросов исчерпан. Попробуйте позже.' : 'Question limit reached. Please try again later.')
        : (ru ? 'Ответ недоступен. Попробуйте ещё раз.' : 'Couldn’t get an answer. Please try again.'))
    } finally {
      if (request.current === controller) {
        request.current = null
        setPending(undefined)
        input.current?.focus({ preventScroll: true })
      }
    }
  }

  const prompt = ru ? 'Задайте вопрос о закяте…' : 'Ask a question about this section…'
  return (
    <>
      {[...rows, ...(pending ? [pending] : [])].map((row, index) => (
        <div key={index} className="space-y-1.5 border-t border-blue-100 pt-4 [overflow-wrap:anywhere]">
          <h4 className="text-sm font-medium text-gray-900">{row.question}</h4>
          <div className="flex items-center gap-1 text-[11px] font-medium text-blue-700">
            <Sparkles aria-hidden className="h-3 w-3" />{ru ? 'Ответ ИИ' : 'AI answer'}
          </div>
          <p aria-live="polite" aria-busy={row === pending} className="whitespace-pre-line text-sm leading-relaxed text-gray-700">
            {row.answer || (ru ? 'Подготовка ответа…' : 'Writing an answer…')}
          </p>
          {row !== pending && <Sources sources={row.sources} />}
        </div>
      ))}
      <div className="space-y-2 border-t border-blue-100 pt-3">
        <div className="flex items-end gap-2 rounded-2xl border border-blue-100 bg-white p-1.5 shadow-sm focus-within:border-blue-400">
          <textarea ref={input} value={draft} onChange={e => { setDraft(e.target.value); setError('') }}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void submit()
              }
            }}
            rows={1} maxLength={QUESTION_LIMIT} readOnly={Boolean(pending)} autoComplete="off"
            aria-label={prompt} aria-describedby={notice} placeholder={prompt}
            className="max-h-28 min-h-9 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm outline-none [field-sizing:content]" />
          <button type="button" disabled={!draft.trim() || !!pending} onClick={() => void submit()}
            aria-label={ru ? 'Отправить вопрос' : 'Send question'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white hover:bg-blue-800 disabled:bg-gray-300">
            {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
          </button>
        </div>
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        <p id={notice} className="text-xs leading-5 text-gray-600">
          {ru ? 'Вопрос и тема отправляются ИИ Meta. Не указывайте личные данные и суммы. Ответы могут быть неточными.'
            : 'Meta AI receives your question and topic. Leave out personal details and amounts. Answers can be wrong.'}
        </p>
        {!!rows.length && <button type="button" className="text-xs text-blue-800 hover:underline" onClick={() => save([])}>
          {ru ? 'Очистить мои вопросы' : 'Clear my questions'}
        </button>}
      </div>
    </>
  )
}
