// SchoolFees web server with a server-side CoinGecko proxy.
// The API key stays in the server environment only. It is never sent
// to the browser, never in the page, and never in the repo.
//   npm start            (PORT env, default 3000)
//   GET /                the web demo
//   GET /api/prices      live legs + Naira rate, or labelled SAMPLE
// Without COINGECKO_API_KEY, /api/prices returns SAMPLE data labelled
// as sample, so a static or keyless deploy can never pass sample
// prices off as live. Data by CoinGecko API.
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import {
  fetchMarkets, fetchRates, fetchXstocksTop,
  SAMPLE_NGN_PER_USD, SAMPLE_PRICES, SAMPLE_RATES, SAMPLE_XSTOCKS, type HomeCurrency,
} from "./coingecko.js";
import { LEG_LABELS, LEG_SYMBOLS } from "./schoolfees.js";

// Minimal .env loader for local runs (same pattern as src/demo.ts).
// On a host, set COINGECKO_API_KEY in the host environment instead.
const envPath = new URL("../.env", import.meta.url);
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)=(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
  }
}

interface PricesPayload {
  source: "live" | "sample";
  ngnPerUsd: number;
  rates: Record<HomeCurrency, number>;
  fetchedAt: string;
  legs: Array<{ label: string; symbol: string; priceUsd: number; change24hPct: number | null }>;
}

function samplePayload(): PricesPayload {
  return {
    source: "sample",
    ngnPerUsd: SAMPLE_NGN_PER_USD,
    rates: { ...SAMPLE_RATES },
    fetchedAt: new Date().toISOString(),
    legs: [
      { label: LEG_LABELS[0], symbol: LEG_SYMBOLS[0], priceUsd: SAMPLE_PRICES["usd-coin"].priceUsd, change24hPct: 0 },
      { label: LEG_LABELS[1], symbol: LEG_SYMBOLS[1], priceUsd: SAMPLE_PRICES["tether-gold"].priceUsd, change24hPct: SAMPLE_PRICES["tether-gold"].change24hPct },
      { label: LEG_LABELS[2], symbol: LEG_SYMBOLS[2], priceUsd: SAMPLE_PRICES.bitcoin.priceUsd, change24hPct: SAMPLE_PRICES.bitcoin.change24hPct },
      { label: `${LEG_LABELS[3]} - ${SAMPLE_XSTOCKS.name}`, symbol: SAMPLE_XSTOCKS.symbol, priceUsd: SAMPLE_XSTOCKS.priceUsd, change24hPct: SAMPLE_XSTOCKS.change24hPct },
      { label: LEG_LABELS[4], symbol: LEG_SYMBOLS[4], priceUsd: SAMPLE_PRICES.solana.priceUsd, change24hPct: SAMPLE_PRICES.solana.change24hPct },
    ],
  };
}

async function livePayload(): Promise<PricesPayload> {
  const [markets, xstocks, fx] = await Promise.all([
    fetchMarkets(["usd-coin", "tether-gold", "bitcoin", "solana"]),
    fetchXstocksTop(),
    fetchRates(),
  ]);
  const byId = new Map(markets.map((m) => [m.id, m]));
  const pick = (id: string) => {
    const p = byId.get(id);
    if (!p) throw new Error(`No live price for ${id}`);
    return p;
  };
  return {
    source: "live",
    ngnPerUsd: fx.rates.NGN,
    rates: fx.rates,
    fetchedAt: new Date().toISOString(),
    legs: [
      { label: LEG_LABELS[0], symbol: LEG_SYMBOLS[0], priceUsd: pick("usd-coin").priceUsd, change24hPct: pick("usd-coin").change24hPct },
      { label: LEG_LABELS[1], symbol: LEG_SYMBOLS[1], priceUsd: pick("tether-gold").priceUsd, change24hPct: pick("tether-gold").change24hPct },
      { label: LEG_LABELS[2], symbol: LEG_SYMBOLS[2], priceUsd: pick("bitcoin").priceUsd, change24hPct: pick("bitcoin").change24hPct },
      { label: `${LEG_LABELS[3]} - ${xstocks.name}`, symbol: xstocks.symbol, priceUsd: xstocks.priceUsd, change24hPct: xstocks.change24hPct },
      { label: LEG_LABELS[4], symbol: LEG_SYMBOLS[4], priceUsd: pick("solana").priceUsd, change24hPct: pick("solana").change24hPct },
    ],
  };
}

// Cache for 60 seconds so judge traffic cannot burn the API quota.
let cache: { at: number; payload: PricesPayload } | null = null;
async function prices(): Promise<PricesPayload> {
  if (cache && Date.now() - cache.at < 60_000) return cache.payload;
  const payload = process.env.COINGECKO_API_KEY ? await livePayload() : samplePayload();
  cache = { at: Date.now(), payload };
  return payload;
}


// Read-only wallet balances via Solana mainnet RPC. No signing, no
// transactions. Address validated as base58 before any RPC call.
// Same endpoint race as functions/_lib/api.js: public mainnet-beta
// 403s Cloudflare Worker egress, PublicNode answers getBalance but
// refuses broad token scans, MagicBlock and Vibe Station are keyless.
// Optional SOLANA_RPC_URL env joins first, never sent to browser.
// Tokens are queried per basket mint, not by scanning all accounts.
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
async function rpcAt(endpoint: string, method: string, params: unknown[]): Promise<any> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Solana RPC returned ${res.status}`);
  const j: any = await res.json();
  if (j.error) throw new Error(j.error.message ?? "Solana RPC error");
  return j.result;
}
async function solanaRpc(method: string, params: unknown[]): Promise<any> {
  const endpoints = process.env.SOLANA_RPC_URL
    ? [process.env.SOLANA_RPC_URL, ...PUBLIC_RPC_ENDPOINTS]
    : PUBLIC_RPC_ENDPOINTS;
  try {
    return await Promise.any(endpoints.map((e) => rpcAt(e, method, params)));
  } catch (err: any) {
    const reasons = (err?.errors ?? [err]).map((e: any) => e instanceof Error ? e.message : "failed");
    throw new Error(`Solana RPC unavailable: ${[...new Set(reasons)].join("; ")}`);
  }
}
const balanceCache = new Map<string, { at: number; payload: any }>();
async function balancePayload(address: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) throw new Error("Invalid Solana address");
  const cached = balanceCache.get(address);
  if (cached && Date.now() - cached.at < 15_000) return cached.payload;
  const bal = await solanaRpc("getBalance", [address, { commitment: "confirmed" }]);
  const tokens: Record<string, number> = {};
  let partial = false;
  await Promise.all(BASKET_MINTS.map(async (mint) => {
    try {
      const r = await solanaRpc("getTokenAccountsByOwner", [address, { mint }, { encoding: "jsonParsed", commitment: "confirmed" }]);
      let total = 0;
      for (const a of r.value ?? []) {
        const info = a.account.data.parsed.info;
        total += Number(info.tokenAmount.uiAmountString ?? info.tokenAmount.uiAmount ?? 0);
      }
      if (total > 0) tokens[mint] = total;
    } catch { partial = true; }
  }));
  const payload = { address, sol: (bal.value ?? 0) / 1e9, tokens, partial, fetchedAt: new Date().toISOString() };
  balanceCache.set(address, { at: Date.now(), payload });
  return payload;
}

const pagePath = new URL("../web/index.html", import.meta.url);
const port = Number(process.env.PORT ?? "3000");

createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    if (pathname === "/api/balance") {
      const payload = await balancePayload(new URL(req.url ?? "/", "http://localhost").searchParams.get("address") ?? "");
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(payload));
    } else if (pathname === "/api/prices") {
      const payload = await prices();
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(payload));
    } else if (pathname === "/" || pathname === "/index.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(readFileSync(pagePath, "utf-8"));
    } else {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not found");
    }
  } catch (err) {
    // Honest failure: never fall back to sample while claiming live.
    res.writeHead(err instanceof Error && err.message === "Invalid Solana address" ? 400 : 502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Price fetch failed" }));
  }
}).listen(port, () => {
  console.log(`SchoolFees web demo on http://localhost:${port} (${process.env.COINGECKO_API_KEY ? "LIVE prices via server proxy" : "SAMPLE prices, no key set"})`);
});
