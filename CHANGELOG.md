# Change log

## 2026-12-20 · Market prices and dashboard summary

### What changed

- **Metals and nisab.** The dashboard and the nisab API now use the same gold and silver quotes. The calculator converts troy ounces to grams and uses the lower of the values of 85 g of gold and 612.36 g of silver. It keeps full precision until display. The dashboard requests prices on load and every five minutes while visible. Expand the nisab panel and choose **Refresh metals** to request another quote.
- **Stocks and ETFs.** Saved active holdings refresh when the dashboard opens. If Yahoo Finance is unavailable, the calculator can use Nasdaq for US listings and delayed Stock Analysis quotes for supported Toronto listings. Cached quotes are separate for each currency. Newly entered manual prices are marked and preserved on refresh.
- **Crypto.** The calculator checks CoinGecko and can use Coinbase for selected pairs. The holdings list shows the asset name. Where symbols overlap, the calculator prioritizes the highest-ranked listing in the December 2026 CoinGecko top 250 snapshot. Check the asset name when a symbol can refer to multiple tokens. Quotes retain fractional precision and can be reused for 30 seconds.
- **Backup data.** Updated the stored metal, Bitcoin, Ethereum and exchange-rate estimates. When a live quote fails, the summary flags affected holdings or backup metal prices. A retained quote keeps its original date. Check any flagged values before relying on the total.

### Verification

The production build, TypeScript checks and 219 automated tests passed. Local checks covered gold and silver, AAPL, MSFT, BRK-B, SHOP.TO, SPY, VOO, BTC, ETH, SOL, DOGE, LINK, USDC and SHIB. A simulated browser test checked saved holdings, a manual stock price, the summary totals and the metal refresh button. Quote availability and delays vary by provider.

### Known calculation issue

This update leaves the existing eligibility rules unchanged. The dashboard and CSV can show 2.5% due below nisab. The dashboard eligibility check also omits debt and receivable adjustments and can count an exempt home. The separate `/api/zakat/calculate` endpoint checks cash against the gold threshold. For example, with a full lunar year completed and $5,000 in cash between the silver and gold thresholds, the dashboard shows $125 due and that endpoint returns $0. Verify eligibility independently before using a result.
