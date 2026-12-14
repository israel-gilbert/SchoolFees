# SchoolFees

**Will school fees be covered on time?**

For families everywhere. School fees are often fixed in dollars, while
you earn and save in your own currency. SchoolFees prices a
fee-covering basket at live prices and answers in your home currency:
**covered, short, or ahead, and by how much.**

Nigeria is featured first, with live Naira pricing. Home currencies
supported with live rates: NGN, USD, GBP, EUR, KES, GHS and ZAR.

- Live demo: https://schoolfees.pages.dev
- Repository: https://github.com/israel-gilbert/SchoolFees
- Data by CoinGecko API

## How it works

1. Enter the school fee in US dollars, for example $2,000.
2. Enter the due date, for example 1 September 2027.
3. Choose your home currency and enter what you have now, for example
   2,800,000 NGN.
4. See exactly what that amount buys, leg by leg, at live prices:
   units, home-currency value and dollar value for each part of the
   basket.
5. See the verdict in your home currency: covered, short with the
   exact top-up needed, or ahead with the buffer.
6. See currency scenarios, so a shortfall is visible early, not on
   the due date.

Type three numbers and get the answer, then connect Phantom or Solflare to hold the basket in your own wallet.

## The basket and the glidepath

The basket is allocated across five legs: USDC, tokenized gold,
Bitcoin, tokenized stocks and SOL. The mix de-risks as the due date
approaches, because a fee fixed in dollars should mostly be held in
dollars close to the date.

| Time to due date | USDC | Gold | BTC | Tokenized stocks | SOL |
|---|---|---|---|---|---|
| More than 6 months | 40% | 20% | 15% | 15% | 10% |
| 3 to 6 months | 55% | 20% | 10% | 10% | 5% |
| Under 3 months | 70% | 15% | 5% | 10% | 0% |

Scenarios re-value the fee and the basket if your home currency
weakens. For NGN the app shows 1,500, 1,600, 1,800 and 2,000 NGN per
dollar. For other home currencies it shows weakening stress tests at
converted live rates.

## Worked example, illustrative only

Illustrative figures, not live prices. Fee $2,000 due 1 September
2027, with 2,800,000 NGN available at an illustrative rate of 1,400
NGN per dollar:

- The basket is worth $2,000, so the verdict is covered.
- With 2,500,000 NGN instead, the basket is worth about $1,786, so
  the verdict is short, with a top-up of 300,000 NGN at that rate.

Live figures change with market prices and exchange rates. Always
read the verdict from the live app, not from this example.

## Does the money earn in the basket?

There is no fixed interest and no promised return. The basket can
grow and it can fall:

- Stablecoins aim to hold a steady dollar value.
- Tokenized stocks, gold, Bitcoin and SOL move with their markets,
  up and down.
- The main protection for many families is currency cover: if your
  home currency weakens against the dollar, a dollar-denominated
  basket is worth more in home-currency terms, which helps cover a
  dollar fee.

SchoolFees shows covered, short or ahead each time you check, and
says plainly that prices move both ways.

## How CoinGecko API is used

Data by CoinGecko API. Live market data drives the product: without
it there is no basket price and no verdict.

| What you see | CoinGecko API use |
|---|---|
| Live price and 24 hour change for each basket leg | Coin markets data in USD |
| Live home-currency rates for NGN, USD, GBP, EUR, KES, GHS, ZAR | USDC priced in each home currency |
| Tokenized stock leg and its live price | Resolved at runtime from the tokenized stocks category, never hard-coded |

Attribution, "Data by CoinGecko API", appears on every screen that
shows CoinGecko data.

When no API key is configured, or the app is hosted as a static page,
it falls back to clearly labelled SAMPLE prices and says so in the
banner. Sample figures are never presented as live.

## How Solana is used

Each basket leg corresponds to a real SPL token on Solana: USDC,
XAUt0 tokenized gold, cbBTC, NVDAx tokenized stock, and SOL.
Connect Phantom or Solflare and SchoolFees reads real SOL and token
balances from Solana mainnet, compares holdings with the basket
target leg by leg, and shows the exact top-up still needed.

Plans can be saved with a wallet-signed message, shared by link, and
exported as a summary. Each basket leg has a Jupiter buy link with
the pair and amount prepared. SchoolFees is self-custodial: it never
holds funds or keys, and the user approves every swap in their own
wallet.

## Run it locally

Requires Node.js 18 or later.

```bash
npm install
cp .env.example .env
```

Add your own CoinGecko API key to `.env` as `COINGECKO_API_KEY`.
The key is used on the server only. Never commit `.env`, and never
put a real key in code, in the browser, or in this repository.

Web app with live prices:

```bash
npm start
# open http://localhost:3000
```

The server serves the page and proxies CoinGecko calls, so the key
never reaches the browser. Prices are cached briefly to avoid
unnecessary API calls.

Command line demo, labelled SAMPLE data, no key needed:

```bash
npm run demo -- --fee 2000 --due 2027-09-01 --naira 2800000
```

Command line demo with live prices, key required in `.env`:

```bash
npm run demo -- --fee 2000 --due 2027-09-01 --naira 2800000 --live
```

Type check:

```bash
npm run typecheck
```

## Deploy

Recommended free host: Cloudflare Pages. The static page is served
from `web/`, and Pages Functions in `functions/` handle
`/api/prices` and `/api/balance`, so live prices work and the API
key stays on the server. There is no server to sleep, so the demo
answers straight away for every visitor.

1. In Cloudflare, create a Pages project and connect this
   repository, production branch `main`.
2. Build settings: no build command, build output directory
   `web`. `wrangler.toml` in the repository root already sets
   this, and `web/_routes.json` sends only `/api/*` to Functions.
3. In the Pages project settings, add `COINGECKO_API_KEY` as an
   encrypted variable for Production. Add it yourself in the
   dashboard. Never put a real key in code or in this repository.
4. Deploy, then open the `*.pages.dev` address. The banner should
   read LIVE, and `/api/prices` should return `"source": "live"`
   with rates for NGN, USD, GBP, EUR, KES, GHS and ZAR. Without
   the key, prices are clearly labelled SAMPLE.

Any Node host also works: set `COINGECKO_API_KEY` in the host
environment and run `npm start`, which serves the same page and
API from `src/server.ts`. `railway.json` is included for Railway.
On purely static hosting the page still loads, but it will show
labelled SAMPLE prices only.

## Project layout

```text
schoolfees/
  README.md            this file
  package.json         scripts: start, demo, typecheck
  wrangler.toml        Cloudflare Pages config, output web/
  railway.json         Railway deploy config, npm start
  tsconfig.json        TypeScript config
  .env.example         placeholder only, copy to .env locally
  .gitignore           .env and build output are never committed
  functions/
    api/prices.js      Cloudflare Pages Function, /api/prices
    api/balance.js     Cloudflare Pages Function, /api/balance
    _lib/api.js        shared proxy logic, key server-side only
  src/
    server.ts          web server and /api/prices proxy, key server-side
    coingecko.ts       CoinGecko client, live rates, SAMPLE fallback
    schoolfees.ts      glidepath, plan, verdict and scenarios
    basket.ts          allocation maths
    demo.ts            command line demo
  web/
    index.html         global web app, LIVE and SAMPLE states
    _routes.json       only /api/* invokes Pages Functions
```

## Honest limits

- This is not financial advice. Basket mixes are presets for
  planning, not personal recommendations.
- SchoolFees never holds funds or keys. Swaps happen on Jupiter and
  are approved by the user in their own wallet. Check the mint,
  price and slippage before approving.
- Tokenized stocks carry issuer and regulatory risk and may not be
  available in every country. Check local rules before using them.
- Prices and exchange rates move both ways. Past performance does
  not predict future returns, and the basket can fall in value.
- Scenarios are deliberately simple. They re-value the fee and the
  basket at each rate and do not model inflation, bank interest,
  conversion spreads or fees.
- Fee currency is currently US dollars, for dollar-billed schools.
  Home currency is selectable from the supported live list above.

## Links

- Repository: https://github.com/israel-gilbert/SchoolFees
- Live demo: https://schoolfees.pages.dev
- CoinGecko API docs: https://docs.coingecko.com/
