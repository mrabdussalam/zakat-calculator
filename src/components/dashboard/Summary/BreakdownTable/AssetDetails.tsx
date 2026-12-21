import { motion } from "framer-motion"
import styles from './breakdown.module.css'
import { Amounts } from './Amounts'
import { cn } from "@/lib/utils"

interface AssetDetailsProps {
  items: Record<string, {
    value: number
    isZakatable: boolean
    zakatable: number
    zakatDue: number
    label: string
    tooltip?: string
    isExempt?: boolean
    isLiability?: boolean
  }>
  currency: string
}

export function AssetDetails({ items, currency }: AssetDetailsProps) {
  return (
    <div className="px-2 pb-2 pt-1">
      <motion.div
        className="space-y-2"
        initial="hidden"
        animate="visible"
        variants={{
          visible: {
            transition: {
              staggerChildren: 0.05
            }
          }
        }}
      >
        {Object.entries(items).map(([key, item]) => {
          const isLiability = item.isLiability || key.includes('liabilities') || item.label?.includes('Liabilities') || item.label?.includes('Debts')
          const isNegativeValue = item.value < 0

          return (
          <motion.div
            key={key}
            className={styles.row}
            variants={{
              hidden: { opacity: 0, y: 5 },
              visible: { opacity: 1, y: 0 }
            }}
            transition={{
              duration: 0.2,
              ease: [0.2, 0.4, 0.2, 1]
            }}
          >
            <div className="flex flex-wrap items-center gap-1 pl-4">
              <span className="text-gray-500">{item.label}</span>
              {!isNegativeValue && item.isExempt && !item.isLiability && (
                <span className="text-xs text-green-600">(Exempt)</span>
              )}
            </div>
            <Amounts total={item.value} base={item.zakatable} due={item.zakatDue} currency={currency} />
          </motion.div>
          )
        })}
      </motion.div>
    </div>
  )
}