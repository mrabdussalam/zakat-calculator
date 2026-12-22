// Only these reviewed destinations can appear in Help, including generated replies.
export const SOURCES = {
  basics: { name: 'NZF · Zakat', url: 'https://nzf.org.uk/knowledge/what-is-zakat' },
  nisab: { name: 'NZF · Nisab', url: 'https://nzf.org.uk/knowledge/what-is-nisab/' },
  metals: { name: 'Joe Bradford', url: 'https://joebradford.net/nisab-for-zakat-on-gold-and-silver/' },
  property: { name: 'NZF · Property', url: 'https://nzf.org.uk/knowledge/zakat-on-property/' },
  rental: { name: 'Islamic Finance Guru', url: 'https://www.islamicfinanceguru.com/articles/calculate-zakat-on-property-btl-and-family-home' },
  shares: { name: 'NZF · Shares', url: 'https://nzf.org.uk/knowledge/zakat-on-shares/' },
  crypto: { name: 'NZF · Crypto', url: 'https://nzf.org.uk/knowledge/zakat-on-cryptocurrencies/' },
  retirement: { name: 'Fiqh Council', url: 'https://fiqhcouncil.org/zakah-on-retirement-funds/' },
  debts: { name: 'NZF · Debts', url: 'https://nzf.org.uk/knowledge/payment-of-zakat-deductible-liabilities/' },
  loans: { name: 'UM Relief', url: 'https://www.umrelief.org/do-you-pay-zakat-if-you-have-loans/' },
  receivables: { name: 'NZF Canada', url: 'https://www.nzfcanada.com/zakat-faq/zakat-on-debts-how-to-handle-owed-money-and-its-impact-on-zakat-calculation' }
} as const

export type SourceKey = keyof typeof SOURCES
