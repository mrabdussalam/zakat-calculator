# Change log

## 2026-12-28 · Home link in the dashboard

- Pointing anywhere in the asset sidebar fades out its "Assets" title and brings in a home icon. The asset list stays in place. Keyboard users get the same swap when they tab to the link.
- Where nothing can hover, or there is no title to hide, the icon always shows: beside the title on large touch screens, above the arrow in the collapsed sidebar, and in the top bar below 1024px.

## 2026-12-28 · Switching currency

- Choosing another currency on the home page asks before clearing saved amounts, and Start Calculation keeps them when the currency is the same (#20).
- The question also appears when amounts were added in another tab, and for a fund whose shares list was emptied. It has the size and wording style of the Reset dialog.
- Dialogs keep their rounded corners on phones, and the broker list keeps a margin from the screen edges. Dialog buttons are 8px apart on every screen size. The confirm buttons use the destructive button style, whose red is darker so white text on it is easier to read.

## 2026-12-28 · Next.js 16

- Next.js moves from 15.5 to 16.5, because security fixes for 15 end on 31 January 2027. `npm audit` goes from eight warnings, one of them high, to none.
- Node.js 20.9 or later is now required. Next.js 16 supports Safari 16.4, Chrome 111, Edge 111, Firefox 111 and later.
- Builds use Turbopack, so the custom webpack settings are gone. `src/middleware.ts` is now `src/proxy.ts` and still sends visitors to HTTPS. `npm run lint` runs ESLint directly, because `next lint` was removed.
- The new React Hooks lint rules report 24 places in existing components. They show as warnings, and no component changed.

## 2026-12-28 · Real Estate page

- `/real-estate` now opens the dashboard. The old page on that address crashed because it kept updating itself in an endless loop. Nothing on the site linked to it, and the dashboard already has a Real Estate section.

## 2026-12-24 · Crypto quantities and share counts

- The crypto Quantity and Active Trading share boxes now follow the same number rules as Cash. Before, the browser dropped a comma from these boxes, so `0,5` BTC was added as 5 and `1,5` shares as 15. In Russian, `0,5` and `1,5` are now read as decimals. In English they show a message and can't be added, while `0.5`, `1,000`, `1,00,000` and long fractions such as `0.00000001` are accepted.
- In every English amount field, a group can no longer start with 0. `0,125` was read as 125 and now shows a message.

## 2026-12-24 · Summary, section switching and price sources

- The summary shows the zakatable amount under Total Assets, and phones show it for each category and the total (#27).
- Choosing another section replaces the form together with its heading. The new form no longer waits for the old one to animate out (#35).
- The summary states that the total assumes a full lunar year (Hawl) has passed on the amounts entered (#37).
- German (Xetra) listings from the backup stock search are recognised (#21).
- `XNO` is priced as Nano instead of Xeno Token (#41).

## 2026-12-24 · Real Estate amounts and Russian number formats

- Real Estate fields and Active Trading's manual price now use the shared amount input. Before, a pasted `1,000` was read as 1, a typed decimal point was dropped (`1500.75` became 150075) and `$1,000` was ignored while the old value stayed in the totals.
- Amounts follow the selected language. In Russian, thousands are grouped with spaces and a comma is the decimal mark (`1 000,50`, `1,5`), and a trailing currency sign is accepted (`1 000 ₽`). In English, `1,500` stays 1500, spaced thousands (`1 000`) and `1 000,50` are also accepted, and ambiguous forms such as `1 000,000` are rejected with a message.
- Help is back to the earlier design: the original questions and answers, and the Sources pill with source icons and the Amazon guide. The AI question box, its `/api/assistant` endpoint and the `META_API_KEY` and `ZAKAT_AI_ENABLED` settings are removed for now, and the privacy and analytics text no longer mentions AI.

## 2026-12-21 · Calculator corrections and contextual Help

- Restored the original dashboard proportions, side-by-side totals, retirement fields, card styles, gold purity choices, tab transitions and weight-conversion highlights. The summary no longer displays the AI explainer. The expanded Help panel contains the question input and compact reference links.
- Cash, debt, dividend, passive investment and metal fields validate the full expression. Invalid entries show an error and are excluded until corrected. The calculator accepts grouped amounts, leading zeros and expressions such as `2*(100+50)`.
- The eligibility comparison uses the two decimal places displayed for the balance and nisab. Calculations keep the precision of underlying quotes. A negative net balance yields zero assets available for zakat. Reset requires confirmation and CSV export is available from the mobile summary.
- Weights stay in grams when the display unit changes. Jewelry and investment gold have separate purities. Silver fineness is configurable. Accessible and restricted retirement balances use separate editable percentages. Restricted funds default to deferred.
- Adding shares increases the existing position. Crypto entries can be removed separately and manual refresh bypasses the short quote cache. Additional search and quote sources cover supported international exchanges, Berkshire share classes and Litecoin.
- Cash, metals, stocks and crypto use rates derived from a shared USD table. Missing currencies are supplemented from another feed. Backup conversions are flagged.
- Payment calculations now use decimal arithmetic for half-cent cases. With nisab met, $1,288.60 of qualifying assets yields $32.22. Regression tests cover deductions, passive investments, retirement rates, metal weights, many small holdings, CSV exports and distribution totals.
- The Summary table keeps its original maximum column widths and adjusts the spacing around amounts when the panel narrows. The final column stays reachable by scrolling within the table if the columns cannot fit together (#33).

### Help and privacy

Set `META_API_KEY` as a server secret to enable questions. Set `ZAKAT_AI_ENABLED=false` to disable AI. The built-in answers remain usable without a key. The assistant uses Muse Ember 1.1 with low reasoning effort. It receives the question and section guidance, never the calculator’s stored balances. Users should leave personal details out of questions. Up to ten replies per topic and language are retained in the current tab. Clear them from Help or reset the calculator.

The request limits are per server process. A multi-instance deployment needs a shared limit for a global spending cap.

### Verification

The local and PR builds each passed 298 tests, TypeScript checks and a production build. Lint completed with the same 100 warnings as before the stress test.

- Each isolated build handled 10,000 local calculation requests at up to 20 concurrent requests. All 9,000 valid results agreed with the expected amounts and all 1,000 invalid submissions returned HTTP 400. The 95th percentile was 22 ms on this machine.
- Chrome checks covered 15 viewport widths from 320 to 1,920 pixels, including expanded nisab at 390 and 540 pixels. Rapid edits, saved balances, tab and metal unit transitions, retirement inputs, CSV export and reset passed.
- Simulated outages covered metals, stocks, crypto and exchange rates. With a simulated provider, the Help endpoint accepted eight of 64 simultaneous questions from one client and rate-limited the remaining 56. These tests did not load-test external services or a deployed site.

## 2026-12-20 · Shared eligibility and zakat calculations

The dashboard, CSV, distribution planner and `POST /api/zakat/calculate` now use the same calculation for all seven asset categories. Personal balances stay in the browser when using the dashboard.

- **Nisab and payment.** The calculator compares net qualifying wealth with the lower value of 85 g of gold or 612.36 g of silver. It shows zero due below nisab and charges 2.5% on the full qualifying balance at or above nisab. Qualifying balances remain visible below the threshold.
- **Exemptions and debts.** Primary homes, personal-use metals, locked retirement funds and other exempt balances stay out of the eligibility check. The calculation counts net rent, eligible retirement funds and qualifying receivables. It deducts short-term debt and the annual portion of long-term debt once, even if receivables have not completed Hawl.
- **Mixed balances.** Enter the portion you’re including for this zakat year. For example, if $7,000 of a $10,000 cash balance qualifies, enter $7,000. The dashboard no longer asks for a single Hawl decision for a whole category. Older saves retain their amounts and show a review reminder if a category was excluded. The CSV omits the Hawl status column. Explicit API settings remain supported.
- **Totals.** Each category, expanded row and CSV entry follows the portfolio decision. Deductions appear as negative contributions when zakat is due. Preset distribution amounts reconcile to cents.

With test prices of $100 per gram of gold and $2 per gram of silver, the threshold is $1,224.72. A cash balance of $1,224.71 owes $0, the threshold balance owes $30.62, and $5,000 owes $125 if Hawl is met. Adding $4,000 of deductible payments to that last example reduces the qualifying balance to $1,000 and the amount due to $0.

### Verification

Production builds and all 240 automated tests passed in the Replit copy and the GitHub-based checkout. A simulated browser with fixed metal quotes confirmed the dashboard, API, CSV and distribution planner agree for balances below and above nisab. Boundary checks covered the exact threshold, the cent below it, Hawl changes, debt deductions, collectible receivables and an exempt primary home. Additional checks confirmed that a saved exclusion triggers a review reminder, the entered balance counts, and the reminder stays dismissed after reload.

### Calculation API

The original `values`, `metalPrices` and boolean `hawlMet` request fields are supported. Prices must be positive and expressed per gram in the same currency as all amounts. The optional `currency` defaults to USD. The response includes the net balance in `zakatableAmount`, the threshold in `nisabThreshold`, and the payment in `zakatDue`.

The flat `values` object also accepts active stock and crypto market values as `stocks` and `crypto`, `passive_stock_value` with optional `passive_stock_zakatable` (default 30%), `total_dividend_earnings`, `fund_value`, `is_passive_fund`, retirement and real estate fields, `receivables`, `short_term_liabilities` and `long_term_liabilities_annual`. For individual category settings, send `hawlMet` as an object using `cash`, `metals`, `stocks`, `retirement`, `real_estate`, `crypto` and `debt`. Omitted categories default to true.

## 2026-12-20 · Market prices and dashboard summary

### What changed

- **Metals and nisab.** The dashboard and the nisab API now use the same gold and silver quotes. The calculator converts troy ounces to grams and uses the lower of the values of 85 g of gold and 612.36 g of silver. It keeps full precision until display. The dashboard requests prices on load and every five minutes while visible. Expand the nisab panel and choose **Refresh metals** to request another quote.
- **Stocks and ETFs.** Saved active holdings refresh when the dashboard opens. If Yahoo Finance is unavailable, the calculator can use Nasdaq for US listings and delayed Stock Analysis quotes for supported Toronto listings. Cached quotes are separate for each currency. Newly entered manual prices are marked and preserved on refresh.
- **Crypto.** The calculator checks CoinGecko and can use Coinbase for selected pairs. The holdings list shows the asset name. Where symbols overlap, the calculator prioritizes the highest-ranked listing in the December 2026 CoinGecko top 250 snapshot. Check the asset name when a symbol can refer to multiple tokens. Quotes retain fractional precision and can be reused for 30 seconds.
- **Backup data.** Updated the stored metal, Bitcoin, Ethereum and exchange-rate estimates. When a live quote fails, the summary flags affected holdings or backup metal prices. A retained quote keeps its original date. Check any flagged values before relying on the total.

### Verification

The production build, TypeScript checks and 219 automated tests passed. Local checks covered gold and silver, AAPL, MSFT, BRK-B, SHOP.TO, SPY, VOO, BTC, ETH, SOL, DOGE, LINK, USDC and SHIB. A simulated browser test checked saved holdings, a manual stock price, the summary totals and the metal refresh button. Quote availability and delays vary by provider.

### Calculation issue resolved in the following update

The original pricing update left different eligibility checks in the dashboard and calculation API. The shared calculation update above resolves that mismatch.
