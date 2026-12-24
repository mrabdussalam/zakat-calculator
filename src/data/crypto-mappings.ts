// Default fallback mapping in case API fetch fails
export const DEFAULT_MAPPINGS = {
    'BTC': 'bitcoin',
    'ETH': 'ethereum',
    'USDT': 'tether',
    'BNB': 'binancecoin',
    'XRP': 'ripple',
    'ADA': 'cardano',
    'DOGE': 'dogecoin',
    'SOL': 'solana',
    'DOT': 'polkadot',
    'MATIC': 'matic-network'
};

import coinList from './coin_list.json'
import priorityCoins from './priority-coins.json'

// CoinGecko's coin list contains duplicate symbols. Prefer the highest-ranked
// listing for each symbol in its top 250 by market cap on 2026-12-21 UTC.
// XNO is outside that list: Nano shares its symbol with Xeno Token.
export const priority: Record<string, { id: string; name: string }> = priorityCoins
export const SYMBOL_TO_ID: Record<string, string> = {
    ...coinList,
    ...DEFAULT_MAPPINGS,
    ...Object.fromEntries(Object.entries(priority).map(([symbol, coin]) => [symbol, coin.id]))
}
