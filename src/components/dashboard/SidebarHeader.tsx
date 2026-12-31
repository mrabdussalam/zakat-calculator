'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { HomeIcon } from '@/components/ui/icons/home'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface SidebarHeaderProps {
  isCollapsed: boolean
}

/**
 * Top of the asset sidebar. The "Assets" title gives way to a home link while the
 * pointer is anywhere over the sidebar (the parent carries `group/sidebar`), or while
 * the link has keyboard focus. Touch screens can't hover, so they show both, and the
 * collapsed sidebar has no title, so it always shows the link.
 *
 * Below `lg` the fixed top bar covers this area and has its own home link.
 */
export function SidebarHeader({ isCollapsed }: SidebarHeaderProps) {
  const t = useTranslations('dashboard')
  const tc = useTranslations('common')

  return (
    <div className={cn(
      "relative flex-none h-20 transition-[height] duration-200",
      isCollapsed && "lg:h-28"
    )}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href="/"
            aria-label={tc('home')}
            className={cn(
              "peer absolute z-10 hidden items-center justify-center rounded-lg lg:flex",
              // Same box as the asset icons below, so they share one centre line
              isCollapsed ? "left-5 top-6 h-8 w-8" : "left-9 top-5 h-10 w-10",
              "text-gray-600 hover:bg-gray-200 hover:text-gray-900",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400",
              "transition-all duration-200 ease-out",
              !isCollapsed && [
                "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:delay-100",
                "[@media(hover:hover)]:group-hover/sidebar:opacity-100",
                "[@media(hover:hover)]:focus-visible:opacity-100",
                "[@media(hover:hover)]:motion-safe:translate-y-2",
                "[@media(hover:hover)]:motion-safe:group-hover/sidebar:translate-y-0",
                "[@media(hover:hover)]:motion-safe:focus-visible:translate-y-0",
              ]
            )}
          >
            <HomeIcon size={isCollapsed ? 18 : 20} />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={5}>{tc('home')}</TooltipContent>
      </Tooltip>

      <h2 className={cn(
        "section-title absolute left-6 top-6 whitespace-nowrap",
        "transition-all duration-200 ease-out",
        isCollapsed
          ? "opacity-0"
          : [
            "lg:[@media(hover:none)]:left-20",
            "lg:[@media(hover:hover)]:delay-100",
            "lg:[@media(hover:hover)]:group-hover/sidebar:opacity-0",
            "lg:[@media(hover:hover)]:peer-focus-visible:opacity-0",
            "lg:[@media(hover:hover)]:motion-safe:group-hover/sidebar:-translate-y-2",
            "lg:[@media(hover:hover)]:motion-safe:peer-focus-visible:-translate-y-2",
          ]
      )}>
        {t('assets')}
      </h2>
    </div>
  )
}
