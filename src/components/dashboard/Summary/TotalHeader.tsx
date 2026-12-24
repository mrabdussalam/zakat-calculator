import { formatCurrency } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { motion, useMotionValue, useTransform, animate } from "framer-motion"
import { useEffect } from "react"
import { useTranslations } from 'next-intl'

// Animated number component
function AnimatedNumber({ value, currency = 'USD' }: { value: number, currency?: string }) {
  const motionValue = useMotionValue(value)
  const rounded = useTransform(motionValue, latest => {
    return formatCurrency(Math.round(latest * 100) / 100, currency)
  })

  useEffect(() => {
    const controls = animate(motionValue, value, {
      type: "tween",
      duration: 0.2,
      ease: [0.4, 0.0, 0.2, 1], // Ultra smooth easing
      onComplete: () => {
        motionValue.set(value)
      }
    })

    return controls.stop
  }, [value, motionValue])

  return (
    <motion.span
      initial={false}
      animate={{
        scale: value === 0 ? 1 : [1, 1.005, 1]
      }}
      transition={{ duration: 0.15 }}
    >
      {rounded}
    </motion.span>
  )
}

interface TotalHeaderProps {
  totalAssets: number
  breakdown: {
    combined: {
      zakatableValue: number
      zakatDue: number
    }
  }
  nisabStatus: {
    meetsNisab: boolean
    nisabValue: number
  }
  currency: string
}

export function TotalHeader({ totalAssets, breakdown, nisabStatus, currency }: TotalHeaderProps) {
  const t = useTranslations('summary')
  const isZakatDue = breakdown.combined.zakatDue > 0;

  return (
    <div className="flex flex-col gap-4 bg-white rounded-lg">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="text-sm text-gray-500">{t('totalAssets')}</div>
          <div className="text-xl sm:text-2xl font-medium">
            <motion.span
              initial={false}
              animate={{
                scale: totalAssets === 0 ? 1 : [1, 1.005, 1]
              }}
              transition={{ duration: 0.15 }}
              className="text-gray-900"
            >
              {formatCurrency(totalAssets, currency)}
            </motion.span>
          </div>
          <div className="text-xs sm:text-sm text-gray-500">
            {t('tableHeaders.zakatableAmount')}: {formatCurrency(breakdown.combined.zakatableValue, currency)}
          </div>
        </div>
        <div>
          <div className="text-sm text-gray-500">{t('zakatDue')}</div>
          <div>
            <div className="text-xl sm:text-2xl font-medium">
              <motion.span
                initial={false}
                animate={{
                  scale: breakdown.combined.zakatDue === 0 ? 1 : [1, 1.005, 1]
                }}
                transition={{ duration: 0.15 }}
                className="text-green-600"
              >
                {nisabStatus.nisabValue > 0 ? formatCurrency(breakdown.combined.zakatDue, currency) : '—'}
              </motion.span>
            </div>
            <div className="text-xs sm:text-sm text-gray-500">
              {nisabStatus.nisabValue > 0 && (isZakatDue ? t('eligibleAssets') : t('belowNisab'))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
