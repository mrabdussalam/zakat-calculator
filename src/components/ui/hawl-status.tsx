'use client'

import * as React from "react"
import { useTranslations } from 'next-intl'
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { InfoIcon } from "lucide-react"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export interface HawlStatusProps {
  isHawlMet: boolean
  onChange: (checked: boolean) => void
  description?: string
  receivables?: boolean
  className?: string
}

export function HawlStatus({
  isHawlMet,
  onChange,
  description,
  receivables,
  className
}: HawlStatusProps) {
  const t = useTranslations('hawl')
  const id = React.useId()
  return (
    <div className={className}>
      <div className="flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Label htmlFor={id}>{t('label')}</Label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <InfoIcon className="h-4 w-4 text-gray-400" />
                </TooltipTrigger>
                <TooltipContent>
                  <p className="max-w-xs text-sm">
                    {t('tooltip')}
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <p id={id + '-description'} className="text-sm text-gray-500">
            {description ?? t(receivables ? 'receivables' : 'description')}
          </p>
        </div>
        <Switch
          id={id}
          aria-describedby={id + '-description'}
          checked={isHawlMet}
          onCheckedChange={onChange}
        />
      </div>
    </div>
  )
}