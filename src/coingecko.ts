// CoinGecko API client for SchoolFees (built on the Dollar Basket client).
// Data by CoinGecko API.
//
// Live mode: CoinGecko Pro API (Analyst plan), header x-cg-pro-api-key.
//   GET /coins/markets?vs_currency=usd&ids=...&price_change_percentage=24h,7d,30d
//   GET /coins/{id}/market_chart?vs_currency=usd&days=30|90
//   GET /onchain/simple/networks/solana/token_price/{address}?include_24hr_price_change=true
//   GET /coins/markets?vs_currency=usd&category=xstocks-ecosystem
//
// SAMPLE mode: when no key is set (or --live is not passed), returns
// clearly labelled sample prices so the demo works anywhere. Sample
// figures must NEVER be presented as live prices.

export interface LegPrice {
  id: string;
  symbol: string;
  priceUsd: number;
  change24hPct: number | null;
  change7dPct: number | null;
  change30dPct: number | null;
  source: "live" | "sample";
}

const BASE_URL =
  process.env.COINGECKO_BASE_URL ?? "https://pro-api.coingecko.com/api/v3";

// SAMPLE prices, labelled as such everywhere they are shown.
// These are illustrative only, from early Dec 2026 levels, and are NOT live.
export const SAMPLE_PRICES: Record<string, Omit<LegPrice, "source">> = {
  bitcoin: { id: "bitcoin", symbol: "BTC", priceUsd: 90500, change24hPct: -1.2, change7dPct: 3.4, change30dPct: 8.1 },
  solana: { id: "solana", symbol: "SOL", priceUsd: 142, change24hPct: -2.1, change7dPct: 1.8, change30dPct: -4.5 },
  "usd-coin": { id: "usd-coin", symbol: "USDC", priceUsd: 1.0, change24hPct: 0.0, change7dPct: 0.0, change30dPct: 0.0 },
  tether: { id: "tether", symbol: "USDT", priceUsd: 1.0, change24hPct: 0.0, change7dPct: 0.0, change30dPct: 0.0 },
  "tether-gold": { id: "tether-gold", symbol: "XAUt", priceUsd: 4180, change24hPct: 0.6, change7dPct: 2.2, change30dPct: 5.9 },
  "pax-gold": { id: "pax-gold", symbol: "PAXG", priceUsd: 4175, change24hPct: 0.6, change7dPct: 2.1, change30dPct: 5.7 },
};

export const SAMPLE_NGN_PER_USD = 1400; // SAMPLE rate, labelled in the UI.

// SAMPLE home-currency rates per US dollar, labelled in the UI.
// Live mode replaces every entry from CoinGecko /simple/price.
export const HOME_CURRENCIES = ["NGN", "USD", "GBP", "EUR", "KES", "GHS", "ZAR"] as const;
export type HomeCurrency = (typeof HOME_CURRENCIES)[number];
export const SAMPLE_RATES: Record<HomeCurrency, number> = {
  NGN: 1400, USD: 1, GBP: 0.79, EUR: 0.92, KES: 129, GHS: 12.4, ZAR: 18.1,
};

/** Home-currency units per US dollar, live from CoinGecko (USDC priced in each). */
export async function fetchRates(): Promise<{ rates: Record<HomeCurrency, number>; source: "live" | "sample" }> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return { rates: { ...SAMPLE_RATES }, source: "sample" };
  const vs = HOME_CURRENCIES.map((c) => c.toLowerCase()).join(",");
  const url = `${BASE_URL}/simple/price?ids=usd-coin&vs_currencies=${vs}`;
  const res = await fetch(url, { headers: { "x-cg-pro-api-key": key } });
  if (!res.ok) throw new Error(`CoinGecko /simple/price (rates) failed: ${res.status}`);
  const data = (await res.json()) as { "usd-coin": Record<string, number> };
  const usdcUsd = data["usd-coin"].usd;
  if (!usdcUsd || usdcUsd <= 0) throw new Error("CoinGecko returned no USD rate");
  const rates = {} as Record<HomeCurrency, number>;
  for (const c of HOME_CURRENCIES) {
    const v = data["usd-coin"][c.toLowerCase()];
    if (!v || v <= 0) throw new Error(`CoinGecko returned no ${c} rate`);
    rates[c] = v / usdcUsd;
  }
  rates.USD = 1;
  return { rates, source: "live" };
}

// SAMPLE price for the tokenized-stock leg: one representative tokenized
// stock, illustrative only. Live mode resolves the real top tokenized stock
// from the CoinGecko xstocks-ecosystem category (see fetchXstocksTop).
export const SAMPLE_XSTOCKS = {
  id: "xstocks-sample", symbol: "xSTK", name: "Tokenized stock (SAMPLE)",
  priceUsd: 175, change24hPct: 0.4, change7dPct: 1.1, change30dPct: 2.3,
};

/** Naira per US dollar, live from CoinGecko (USDC priced in NGN). */
export async function fetchNgnPerUsd(): Promise<{ rate: number; source: "live" | "sample" }> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return { rate: SAMPLE_NGN_PER_USD, source: "sample" };
  const url = `${BASE_URL}/simple/price?ids=usd-coin&vs_currencies=ngn`;
  const res = await fetch(url, { headers: { "x-cg-pro-api-key": key } });
  if (!res.ok) throw new Error(`CoinGecko /simple/price (NGN) failed: ${res.status}`);
  const data = (await res.json()) as { "usd-coin": { ngn: number } };
  return { rate: data["usd-coin"].ngn, source: "live" };
}

/** Top tokenized stock on Solana, resolved live from the xstocks category. */
export async function fetchXstocksTop(): Promise<LegPrice & { name: string }> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return { ...SAMPLE_XSTOCKS, source: "sample" as const };
  const url =
    `${BASE_URL}/coins/markets?vs_currency=usd&category=xstocks-ecosystem` +
    `&order=market_cap_desc&per_page=1&page=1&price_change_percentage=24h,7d,30d`;
  const res = await fetch(url, { headers: { "x-cg-pro-api-key": key } });
  if (!res.ok) throw new Error(`CoinGecko xstocks category failed: ${res.status}`);
  const rows = (await res.json()) as Array<{
    id: string; symbol: string; name: string; current_price: number;
    price_change_percentage_24h_in_currency?: number | null;
    price_change_percentage_7d_in_currency?: number | null;
    price_change_percentage_30d_in_currency?: number | null;
  }>;
  if (!rows.length) throw new Error("CoinGecko xstocks-ecosystem category returned no tokens");
  const r = rows[0];
  return {
    id: r.id, symbol: r.symbol.toUpperCase(), name: r.name, priceUsd: r.current_price,
    change24hPct: r.price_change_percentage_24h_in_currency ?? null,
    change7dPct: r.price_change_percentage_7d_in_currency ?? null,
    change30dPct: r.price_change_percentage_30d_in_currency ?? null,
    source: "live" as const,
  };
}

export async function fetchMarkets(ids: string[]): Promise<LegPrice[]> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return ids.map((id) => samplePrice(id));
  const url =
    `${BASE_URL}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids.join(","))}` +
    `&price_change_percentage=24h,7d,30d`;
  const res = await fetch(url, { headers: { "x-cg-pro-api-key": key } });
  if (!res.ok) throw new Error(`CoinGecko /coins/markets failed: ${res.status}`);
  const rows = (await res.json()) as Array<{
    id: string; symbol: string; current_price: number;
    price_change_percentage_24h_in_currency?: number | null;
    price_change_percentage_7d_in_currency?: number | null;
    price_change_percentage_30d_in_currency?: number | null;
  }>;
  return rows.map((r) => ({
    id: r.id, symbol: r.symbol.toUpperCase(), priceUsd: r.current_price,
    change24hPct: r.price_change_percentage_24h_in_currency ?? null,
    change7dPct: r.price_change_percentage_7d_in_currency ?? null,
    change30dPct: r.price_change_percentage_30d_in_currency ?? null,
    source: "live" as const,
  }));
}

export async function fetchOnchainSolanaPrice(tokenAddress: string): Promise<number> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is required for onchain prices");
  const url = `${BASE_URL}/onchain/simple/networks/solana/token_price/${tokenAddress}?include_24hr_price_change=true`;
  const res = await fetch(url, { headers: { "x-cg-pro-api-key": key } });
  if (!res.ok) throw new Error(`CoinGecko onchain token_price failed: ${res.status}`);
  const data = (await res.json()) as { data: { attributes: { token_price_usd: string } } };
  return Number(data.data.attributes.token_price_usd);
}

function samplePrice(id: string): LegPrice {
  const s = SAMPLE_PRICES[id];
  if (!s) throw new Error(`No SAMPLE price for CoinGecko id "${id}" - add one or use --live with a real key`);
  return { ...s, source: "sample" };
}

/** 30-day (or 90-day) price history for one coin, as [timestamp, priceUsd] pairs. */
export async function fetchMarketChart(id: string, days: 30 | 90): Promise<Array<[number, number]>> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    // SAMPLE history: flat line from the sample price - labelled as sample.
    const now = Date.now();
    const p = SAMPLE_PRICES[id]?.priceUsd ?? 1;
    return [[now - days * 86400_000, p], [now, p]];
  }
  const url = `${BASE_URL}/coins/${id}/market_chart?vs_currency=usd&days=${days}`;
  const res = await fetch(url, { headers: { "x-cg-pro-api-key": key } });
  if (!res.ok) throw new Error(`CoinGecko market_chart failed for ${id}: ${res.status}`);
  const data = (await res.json()) as { prices: Array<[number, number]> };
  return data.prices;
}
