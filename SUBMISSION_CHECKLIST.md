# SchoolFees - submission checklist (Consumer Apps track)

Submit by **Dec 15, 2026, 23:59 UTC** on Superteam Earn:
https://superteam.fun/earn/hackathon/long-tail
Track listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data

## Done

- [x] Core idea: fee (USD) + due date + Naira now -> allocation that shows
      exactly what the Naira buys, covered/short/ahead verdict, top-up,
      Naira-move scenarios, glidepath by due date
- [x] CoinGecko client: live markets, live NGN rate (USDC in NGN),
      live xstocks-ecosystem resolver, labelled SAMPLE fallback
- [x] Basket maths: allocation, drift/rebalance (in `src/basket.ts`)
- [x] CLI demo: `npm run demo -- --fee 2000 --due 2027-09-01 --naira 2800000 [--live]`
- [x] Web demo: `web/index.html` plus `src/server.ts` proxy (built and
      verified live Dec 11, 2026): `npm start` serves LIVE CoinGecko
      prices through `/api/prices` with the key in server env only;
      static hosting falls back to clearly labelled SAMPLE prices
- [x] Fresh-clone test done early on Dec 11, 2026 (was planned Dec 13):
      copy without `.env` or `node_modules`, `npm install`,
      `npm run typecheck` and the SAMPLE CLI demo all pass; secrets
      scan clean, no key value in any file
- [x] README with "How CoinGecko API is used", "How Solana is used",
      "Data by CoinGecko API" attribution, honest limits
- [x] `.env.example` with NO real key; `.gitignore` ignores `.env`
- [x] CoinGecko Analyst key claimed Dec 5, 2026 (emailed to
      israelgilbert06@gmail.com, Analyst until Dec 31, 2026)
- [x] Live prices verified against the real key (see README "What is real")
- [x] `npm install` + `npm run typecheck` pass

## Still needed

- [ ] Public GitHub repo for SchoolFees (separate repo is cleanest -
      do NOT reuse the NairaCast repo; do NOT commit `.env` or any key)
- [ ] Deploy the web demo and put the live link in the README.
      Route prepared Dec 12, 2026: Railway server deploy (railway.json
      added, npm start, healthcheck /, restart on failure; servers are
      usage-billed, static Websites are free but would only serve
      labelled SAMPLE prices). Needs Israel's approval and sign-in on
      Sun Dec 13, 2026 to set COINGECKO_API_KEY in the service
      variables, never in code or chat. Fallback if declined: static
      SAMPLE deploy plus the CLI live run on screen.
- [ ] Demo video, up to 3 minutes (YouTube / Loom / X, viewable by anyone
      with the link): a parent enters a fee, a date and Naira, and sees
      covered/short/ahead in Naira
- [ ] 2-4 screenshots / GIFs of the demo
- [ ] Wallet connect (Phantom / Solflare) + onchain basket holding on
      Solana devnet - later step; the core works without it, and the
      submission must say so honestly if it is not built yet
- [ ] README sections required by the track: "How CoinGecko API is used"
      (done), "How Solana is used" (done), setup steps, `.env.example`
- [ ] Submit on Superteam Earn (Consumer Apps track) by Dec 15, 23:59 UTC,
      with: live demo link, public GitHub repo, demo video, README,
      "Data by CoinGecko API" attribution wherever CoinGecko data is shown

## Never

- Never commit an API key. Leaked keys disqualify the entry.
- Never present SAMPLE prices as live. Since Dec 11, 2026 the web demo
  shows LIVE prices when run via `npm start` (server proxy, key in
  server env only) and falls back to clearly labelled SAMPLE prices on
  static hosting. Say which one any screenshot or video is showing.
- Never claim real users, trades or volume. The demo has none yet.
- Never present SchoolFees as financial advice.
