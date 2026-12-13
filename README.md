# SchoolFees - will my child's school fees be covered in Naira by the due date?

Long Tail hackathon (CoinGecko API x Superteam), **Consumer Apps** track.
Build window Dec 1-15, 2026. Submit by Dec 15, 2026, 23:59 UTC.

## The idea in one line

Fees are fixed in dollars. You earn and save in Naira. SchoolFees prices
a fee-covering basket live and answers, in Naira: **covered, short, or
ahead - and by how much?**

## Why this, and why it is not Dollar Basket or a wallet viewer

Dollar Basket (the sister build in `../dollar-basket/`) starts from a
goal and shows whether you are on track. SchoolFees is the core idea
inside it, made into its own product:

- **It prices a liability, not an asset.** No savings app prices what
  you *owe* - a fee fixed in dollars, due on a date - against a basket.
  No crypto app speaks in school fees. The question is not "what is my
  money worth?" but "will it be enough on the day I have to pay?"
- **It buys the stuff for them.** The parent enters fee (USD), due date,
  and Naira now. The app shows *exactly* what that Naira buys, leg by
  leg: how many units of USDC, tokenized gold, Bitcoin, tokenized stocks
  and SOL, in Naira and in dollars, at live CoinGecko prices. That
  allocation table is the core - the rest (verdict, scenarios, top-up)
  is arithmetic on top of it.
- **It de-risks as the date approaches (glidepath).** More than 6 months
  out: USDC 40%, gold 20%, BTC 15%, tokenized stocks 15%, SOL 10%.
  3-6 months: USDC 55%, gold 20%, BTC 10%, stocks 10%, SOL 5%.
  Under 3 months: USDC 70%, gold 15%, BTC 5%, stocks 10%, SOL 0%.
  The fee is fixed in dollars, so close to the date the basket must
  mostly *be* dollars.
- **It shows the Naira-move scenarios.** If the Naira falls to ₦1,600 or
  ₦1,800, the fee in Naira rises - and so does the basket, because the
  basket is dollar-denominated. The app shows the fee, the basket and
  the gap at each rate, so the parent sees the shortfall *before*
  September, not after.
- **No wallet needed to try it.** Type three numbers, get the answer.
  Wallet connect is a later step, not the front door.

## How CoinGecko API is used

Data by CoinGecko API. CoinGecko data is the core: without it there is
no basket, no price, and no covered/short/ahead answer.

| What the user sees | CoinGecko API call |
|---|---|
| Live price, 24h change for every basket leg | `GET /coins/markets?vs_currency=usd&ids=usd-coin,tether-gold,bitcoin,solana&price_change_percentage=24h,7d,30d` |
| Live Naira per US dollar (USDC priced in NGN) | `GET /simple/price?ids=usd-coin&vs_currencies=ngn` |
| Which tokenized stock, and its live price | `GET /coins/markets?vs_currency=usd&category=xstocks-ecosystem&order=market_cap_desc&per_page=1` - resolved at runtime, never hard-coded |
| Basket value history (planned, 30/90 days) | `GET /coins/{id}/market_chart?vs_currency=usd&days=30` per leg |
| Live price of a tokenized-stock leg on Solana | `GET /onchain/simple/networks/solana/token_price/{token_address}?include_24hr_price_change=true` |

Base URL (Analyst plan): `https://pro-api.coingecko.com/api/v3`,
header `x-cg-pro-api-key: $COINGECKO_API_KEY`.
All calls go through `src/coingecko.ts`. No price is invented: without
a key the demo falls back to clearly labelled SAMPLE data (see
`src/coingecko.ts` and `web/index.html` - sample figures are marked
"SAMPLE, not live" and must never be presented as real).

Attribution: "Data by CoinGecko API" appears on every screen that shows
CoinGecko data, including the demo.

## How Solana is used

Each basket leg is a real SPL token on Solana (USDC, tokenized gold,
tokenized stocks via xStocks-style SPL tokens, BTC/SOL exposure via
Solana tokens). The demo is read-only and works without a wallet; the
live version connects a Solana wallet (Phantom / Solflare) and the
basket is held self-custodially by the user - the same self-custody
principle as NairaCast. A centralised app could show the same prices;
only Solana lets the user actually hold the basket without a bank or a
broker. No real money moves in this core: it is a planning/allocation
engine, devnet/sample first.

## How it works (user flow)

1. Enter the fee in US dollars, e.g. $2,000.
2. Enter the due date, e.g. 2027-09-01.
3. Enter the Naira you have now, e.g. ₦2,800,000.
4. See exactly what it buys: units, Naira and dollars per leg, at live
   prices, on the glidepath for your due date.
5. See the verdict in Naira: COVERED, SHORT by ₦X (with the exact top-up),
   or AHEAD by ₦X.
6. See the Naira-move scenarios: fee vs basket at ₦1,500 / ₦1,600 /
   ₦1,800 / ₦2,000 per dollar.
7. Later: connect a wallet, hold the basket on Solana, get drift and
   rebalance prompts as the date approaches.

## Worked example (SAMPLE prices)

Fee $2,000 due 2027-09-01, ₦2,800,000 now, SAMPLE rate ₦1,400 per dollar:

- Basket is worth $2,000 exactly - COVERED at today's rate.
- If the Naira falls to ₦1,600, the fee becomes ₦3,200,000 and the
  basket becomes ₦3,200,000 - still covered, because the basket is
  dollar-denominated. The gap in Naira grows only if the basket is
  short in *dollars*, which is why the verdict is in both currencies.
- With ₦2,500,000 instead: basket $1,785.71, SHORT by $214.29 -
  top up ₦300,000 at today's rate.

## Does the money earn in the basket?

Not like a bank account - there is no fixed interest. The basket can
grow, and it can fall:

- **Stablecoins** hold ~$1 - the steady part, no growth.
- **Tokenized stocks** rise (and pay small dividends) if the stocks rise.
- **Gold** rises if gold rises in dollars.
- **Bitcoin and SOL** can rise a lot - and fall a lot, which is why
  they are a small part, and 0% close to the due date.
- **The main "earn" for a Nigerian parent is protection:** when the
  Naira falls against the dollar, the whole basket is worth more in
  Naira, even if dollar prices stay flat. That is what covers the fee.

The app never promises a return. It shows covered / short / ahead every
day, and says plainly that prices move both ways.

## Project layout

```
schoolfees/
  README.md                  this file
  SUBMISSION_CHECKLIST.md    what is needed before Dec 15, 23:59 UTC
  package.json               TypeScript, no runtime deps for the CLI demo
  src/
    coingecko.ts             CoinGecko client (live + labelled SAMPLE fallback,
                             live NGN rate, live xstocks resolver)
    basket.ts                allocation, drift, rebalance maths (from Dollar Basket)
    schoolfees.ts            the core: glidepath, planFee, verdict, scenarios
    demo.ts                  CLI demo: fee + due date + Naira -> the plan
  web/
    index.html               interactive demo (SAMPLE data, clearly labelled)
  .env.example               NO real keys - copy to .env and add your own
  .gitignore                 .env is ignored; keys are never committed
```

## Run the CLI demo (no key needed - SAMPLE data)

```bash
npm install
npm run demo -- --fee 2000 --due 2027-09-01 --naira 2800000
npm run demo -- --fee 2000 --due 2027-09-01 --naira 2500000 --child "Ada - Year 9"
```

With the real Analyst key (claimed Dec 5, 2026, emailed to
israelgilbert06@gmail.com; never commit it):

```bash
cp .env.example .env   # then put your key in .env
npm run demo -- --fee 2000 --due 2027-09-01 --naira 2800000 --live
```

`--live` calls the CoinGecko Pro API. Without `--live`, the demo uses
labelled SAMPLE data so it works anywhere.

## Run the web demo

Live prices in the browser, with the key kept on the server only:

```bash
cp .env.example .env   # then put your key in .env
npm start
# open http://localhost:3000 - LIVE prices via the /api/prices proxy
```

`src/server.ts` serves the page and proxies CoinGecko calls
server-side, so the key never reaches the browser or the repo.
Prices are cached for 60 seconds. On a static host with no server
(for example GitHub Pages), the same page falls back to clearly
labelled SAMPLE prices and says so in the banner. Sample figures
are never presented as live. To deploy live, use any Node host and
set `COINGECKO_API_KEY` in the host environment, never in code.

Railway is prepped (`railway.json`, `npm start`, `PORT` from the
host): create a service from the public repo, set
`COINGECKO_API_KEY` (and `COINGECKO_BASE_URL` if needed) in the
service variables, generate a public domain, then check `/` shows
the LIVE banner and `/api/prices` returns `"source": "live"`.
Static hosting on Railway Websites alone would only serve the
labelled SAMPLE page, so deploy this as a server service, not a
static website. Servers are billed for usage, static sites are free.

## What is real, and what is simulated

| Part | Status |
|---|---|
| Basket maths (allocation, glidepath, verdict, scenarios, drift) | Real, tested logic in `src/schoolfees.ts` + `src/basket.ts` |
| CoinGecko client (endpoints, headers, parsing, live NGN rate, live xstocks) | Real - written against the documented Pro API |
| Live prices | **Verified against the real Analyst key on Dec 5, 2026:** `npm run demo -- --fee 2000 --due 2027-09-01 --naira 2800000 --live` returned LIVE prices, live NGN rate ₦1,356.76 per USD (USDC priced in NGN via CoinGecko), and the tokenized-stock leg resolved live from the xstocks-ecosystem category to NVIDIA xStock (NVDAX). Verdict on that run: AHEAD by ₦86,480. |
| Wallet connect / onchain basket holding | Not built - demo is read-only; this is the next build step |
| Deployment, demo video, submission | Not done - see SUBMISSION_CHECKLIST.md |

## Honest limits

- This is not financial advice. Baskets are presets, not recommendations.
- Tokenized stocks carry issuer and regulatory risk, and are not
  available to US persons. The UI must keep that warning visible.
- Past performance does not predict future returns; the basket can fall.
- The Naira comparison is deliberately simple: the fee and the basket
  are both re-valued at each scenario rate. It does not model inflation,
  bank interest, conversion spreads, or fees - and the app says so.
- No real money moves in the demo. Any live version must keep trades
  small, user-approved, and clearly explained.

## Links

- Long Tail hackathon: https://superteam.fun/earn/hackathon/long-tail
- Builder Kit: https://faint-thicket-5vqq.here.now/
- Analyst key claim (by Dec 12, 23:59 UTC): https://tally.so/r/4arjxO
- CoinGecko API docs: https://docs.coingecko.com/
- Dollar Basket (sister build): `../dollar-basket/`
- NairaCast (sister build, Perps hackathon): `../nairacast/`
