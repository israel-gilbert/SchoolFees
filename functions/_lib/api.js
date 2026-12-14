// Shared SchoolFees API logic for Cloudflare Pages Functions.
// Data by CoinGecko API. The API key comes from the host environment
// (context.env.COINGECKO_API_KEY) and is only used in server-side
// fetch headers. It is never returned to the browser.
// Without a key, prices return clearly labelled SAMPLE data, matching
// src/server.ts, so sample prices can never pass as live.

const LEG_LABELS = [
  "USDC (stablecoin)",
  "Tokenized gold (Tether Gold)",
  "Bitcoin",
  "Tokenized stocks (Solana)",
  "Solana",
];
const LEG_SYMBOLS = ["USDC", "XAUt", "BTC", "xSTK", "SOL"];
const HOME_CURRENCIES = ["NGN", "USD", "GBP", "EUR", "KES", "GHS", "ZAR"];

// SAMPLE figures, illustrative only, labelled in the UI. Mirrors
// src/coingecko.ts. Never present these as live prices.
const SAMPLE_PRICES = {
  "usd-coin": { priceUsd: 1.0, change24hPct: 0.0 },
  "tether-gold": { priceUsd: 4180, change24hPct: 0.6 },
  bitcoin: { priceUsd: 90500, change24hPct: -1.2 },
  solana: { priceUsd: 142, change24hPct: -2.1 },
};
const SAMPLE_XSTOCKS = {
  symbol: "xSTK", name: "Tokenized stock (SAMPLE)",
  priceUsd: 175, change24hPct: 0.4,
};
const SAMPLE_RATES = {
  NGN: 1400, USD: 1, GBP: 0.79, EUR: 0.92, KES: 129, GHS: 12.4, ZAR: 18.1,
};

function samplePayload() {
  return {
    source: "sample",
    ngnPerUsd: SAMPLE_RATES.NGN,
    rates: { ...SAMPLE_RATES },
    fetchedAt: new Date().toISOString(),
    legs: [
      { label: LEG_LABELS[0], symbol: LEG_SYMBOLS[0], ...SAMPLE_PRICES["usd-coin"] },
      { label: LEG_LABELS[1], symbol: LEG_SYMBOLS[1], ...SAMPLE_PRICES["tether-gold"] },
      { label: LEG_LABELS[2], symbol: LEG_SYMBOLS[2], ...SAMPLE_PRICES.bitcoin },
      { label: `${LEG_LABELS[3]} - ${SAMPLE_XSTOCKS.name}`, symbol: SAMPLE_XSTOCKS.symbol, priceUsd: SAMPLE_XSTOCKS.priceUsd, change24hPct: SAMPLE_XSTOCKS.change24hPct },
      { label: LEG_LABELS[4], symbol: LEG_SYMBOLS[4], ...SAMPLE_PRICES.solana },
    ],
  };
}

async function cg(env, path) {
  const base = env.COINGECKO_BASE_URL || "https://pro-api.coingecko.com/api/v3";
  const res = await fetch(`${base}${path}`, {
    headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`CoinGecko request failed: ${res.status}`);
  return res.json();
}

async function livePayload(env) {
  const vs = HOME_CURRENCIES.map((c) => c.toLowerCase()).join(",");
  const [markets, xrows, fx] = await Promise.all([
    cg(env, "/coins/markets?vs_currency=usd&ids=usd-coin,tether-gold,bitcoin,solana&price_change_percentage=24h,7d,30d"),
    cg(env, "/coins/markets?vs_currency=usd&category=xstocks-ecosystem&order=market_cap_desc&per_page=1&page=1&price_change_percentage=24h,7d,30d"),
    cg(env, `/simple/price?ids=usd-coin&vs_currencies=${vs}`),
  ]);
  const byId = new Map(markets.map((m) => [m.id, m]));
  const pick = (id) => {
    const row = byId.get(id);
    if (!row) throw new Error(`No live price for ${id}`);
    return {
      priceUsd: row.current_price,
      change24hPct: row.price_change_percentage_24h_in_currency ?? null,
    };
  };
  if (!xrows.length) throw new Error("CoinGecko xstocks-ecosystem category returned no tokens");
  const x = xrows[0];
  // CoinGecko prices USDC in each currency. Normalize by USDC in USD
  // so rates are true home currency per 1 USD, USD exactly 1. This is
  // the single snapshot every section uses, no section recomputes FX.
  const usdcUsd = fx["usd-coin"]?.usd;
  if (!usdcUsd || usdcUsd <= 0) throw new Error("CoinGecko returned no USD rate");
  const rates = {};
  for (const c of HOME_CURRENCIES) {
    const v = fx["usd-coin"]?.[c.toLowerCase()];
    if (!v || v <= 0) throw new Error(`CoinGecko returned no ${c} rate`);
    rates[c] = v / usdcUsd;
  }
  rates.USD = 1;
  return {
    source: "live",
    ngnPerUsd: rates.NGN,
    rates,
    fetchedAt: new Date().toISOString(),
    legs: [
      { label: LEG_LABELS[0], symbol: LEG_SYMBOLS[0], ...pick("usd-coin") },
      { label: LEG_LABELS[1], symbol: LEG_SYMBOLS[1], ...pick("tether-gold") },
      { label: LEG_LABELS[2], symbol: LEG_SYMBOLS[2], ...pick("bitcoin") },
      {
        label: `${LEG_LABELS[3]} - ${x.name}`,
        symbol: String(x.symbol).toUpperCase(),
        priceUsd: x.current_price,
        change24hPct: x.price_change_percentage_24h_in_currency ?? null,
      },
      { label: LEG_LABELS[4], symbol: LEG_SYMBOLS[4], ...pick("solana") },
    ],
  };
}

export async function pricesPayload(env) {
  return env.COINGECKO_API_KEY ? livePayload(env) : samplePayload();
}

// Read-only wallet balances via Solana mainnet RPC. No signing, no
// transactions. Address validated as base58 first.
// Endpoint reality from Cloudflare Workers, researched Dec 2026:
// api.mainnet-beta.solana.com returns 403 to Worker egress, Ankr
// keyless is 403, dRPC free is paid-plan only. PublicNode answers
// getBalance from Workers but refuses broad token scans, MagicBlock
// and Solana Vibe Station are keyless. So: race every endpoint per
// call, first success wins, and query tokens per basket mint instead
// of scanning every token account the wallet owns. Optional
// SOLANA_RPC_URL env (a keyed provider URL) joins the race first and
// is never returned to the browser.
const BASKET_MINTS = [
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P",
  "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij",
  "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  "So11111111111111111111111111111111111111112",
];
const PUBLIC_RPC_ENDPOINTS = [
  "https://solana-rpc.publicnode.com",
  "https://rpc.magicblock.app/mainnet",
  "https://public.rpc.solanavibestation.com",
  "https://api.mainnet-beta.solana.com",
  "https://api.mainnet.solana.com",
];
function rpcEndpoints(env) {
  const custom = env && env.SOLANA_RPC_URL ? [env.SOLANA_RPC_URL] : [];
  return [...custom, ...PUBLIC_RPC_ENDPOINTS];
}
async function rpcAt(endpoint, method, params) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Solana RPC returned ${res.status}`);
  const j = await res.json();
  if (j.error) throw new Error(j.error.message ?? "Solana RPC error");
  return j.result;
}
async function solanaRpc(env, method, params) {
  // Race all endpoints, first success wins. AggregateError only if
  // every endpoint fails, then report statuses honestly, no URLs
  // (a custom URL may carry a key).
  try {
    return await Promise.any(rpcEndpoints(env).map((e) => rpcAt(e, method, params)));
  } catch (err) {
    const reasons = (err && err.errors ? err.errors : [err])
      .map((e) => (e instanceof Error ? e.message : "failed"));
    throw new Error(`Solana RPC unavailable: ${[...new Set(reasons)].join("; ")}`);
  }
}

// Short cache so refresh clicks and judge traffic do not hammer RPC.
const balanceCache = new Map();
export async function balancePayload(address, env = {}) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address || "")) {
    throw new Error("Invalid Solana address");
  }
  const cached = balanceCache.get(address);
  if (cached && Date.now() - cached.at < 15_000) return cached.payload;
  const bal = await solanaRpc(env, "getBalance", [address, { commitment: "confirmed" }]);
  const tokens = {};
  let partial = false;
  await Promise.all(BASKET_MINTS.map(async (mint) => {
    try {
      const r = await solanaRpc(env, "getTokenAccountsByOwner", [
        address, { mint }, { encoding: "jsonParsed", commitment: "confirmed" },
      ]);
      let total = 0;
      for (const a of r.value ?? []) {
        const info = a.account.data.parsed.info;
        total += Number(info.tokenAmount.uiAmountString ?? info.tokenAmount.uiAmount ?? 0);
      }
      if (total > 0) tokens[mint] = total;
    } catch {
      partial = true;
    }
  }));
  const payload = {
    address,
    sol: (bal.value ?? 0) / 1e9,
    tokens,
    partial,
    fetchedAt: new Date().toISOString(),
  };
  balanceCache.set(address, { at: Date.now(), payload });
  return payload;
}

export function jsonResponse(payload, status = 200, cacheControl = "no-store") {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", "cache-control": cacheControl },
  });
}
