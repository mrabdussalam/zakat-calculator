'use client'

import { useId, useState } from 'react'
import { cn } from '@/lib/utils'
import { FAQIcon } from '@/components/ui/icons'
import { helpTopics, type HelpTopic } from '@/config/faqs'
import { Ask } from '@/components/assistant/Ask'
import { useAssistant } from '@/components/assistant/client'
import { Sources } from './sources'

interface FAQProps {
  title: string
  description: string
  topic: HelpTopic
  className?: string
  defaultOpen?: boolean
}

export function FAQ({ title, description, topic, className, defaultOpen = false }: FAQProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  const { enabled, language } = useAssistant()
  const id = useId()
  return (
    <div className="min-w-0">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          <button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} aria-controls={id}
            className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-900',
              isOpen && 'bg-gray-50 text-gray-900')}>
            <FAQIcon className="h-3.5 w-3.5 stroke-[1.5]" />
            <span>{language === 'ru' ? 'Помощь' : 'Help'}</span>
          </button>
        </div>
        <p className="text-sm text-gray-600">{description}</p>
      </div>
      <div id={id} hidden={!isOpen} className={cn('my-4 space-y-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4', className)}>
        {helpTopics[topic].map((item, index) => (
          <div key={item.question} className={cn('space-y-1.5', index > 0 && 'border-t border-blue-100 pt-4')}>
            <h4 className="text-sm font-medium text-gray-900">{item.question}</h4>
            <p className="text-sm leading-relaxed text-gray-600">{item.answer}</p>
            <Sources sources={item.sources} />
          </div>
        ))}
        {enabled && <Ask key={topic + language} topic={topic} language={language} />}
      </div>
    </div>
  )
}
