// Asset type to display name mapping
export const ASSET_DISPLAY_NAMES = {
  'cash': 'Cash & Bank',
  'precious-metals': 'Precious Metals',
  'stocks': 'Investments',
  'retirement': 'Retirement',
  'real-estate': 'Real Estate',
  'crypto': 'Crypto',
  'business-assets': 'Business Assets',
  'other-financial': 'Other Financial',
  'debt-receivable': 'Debt & Liabilities',
  'debt': 'Debt & Liabilities'
} as const

// Keep the original maximum column widths. On narrow panels, reduce the
// empty space around amounts before truncating category labels.
export const VALUE_COLUMN = 'min-w-min w-[clamp(70px,21cqw,100px)] sm:w-[clamp(94px,17cqw,140px)] text-right'
export const DUE_COLUMN = 'min-w-min w-[clamp(60px,18cqw,80px)] sm:w-[clamp(72px,13cqw,100px)] text-right'
