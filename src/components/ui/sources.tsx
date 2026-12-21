import { ArrowUpRight } from 'lucide-react'
import { SOURCES, type SourceKey } from '@/config/sources'

export function Sources({ sources = [] }: { sources?: SourceKey[] }) {
  if (!sources.length) return null
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {sources.map(key => Object.hasOwn(SOURCES, key) && (
        <a key={key} target="_blank" rel="noopener noreferrer" href={SOURCES[key].url}
          className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-white px-2 py-1 text-[11px] font-medium leading-tight text-blue-800 hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-blue-600">
          {SOURCES[key].name}<ArrowUpRight aria-hidden className="h-3 w-3" />
        </a>
      ))}
    </div>
  )
}
