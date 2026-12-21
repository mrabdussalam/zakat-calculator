import { AssetBreakdown } from '@/lib/assets/types'
export type { AssetBreakdown }

export interface SummaryCategory {
  total: number
  breakdown?: AssetBreakdown
}
