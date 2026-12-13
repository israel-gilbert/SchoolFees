// SchoolFees CLI demo.
//   npm run demo -- --fee 2000 --due 2027-09-01 --naira 2800000 [--live] [--child "Ada - Year 9"]
// Without --live, prices are SAMPLE (clearly labelled). With --live,
// COINGECKO_API_KEY must be set in .env - never commit it.
//   cp .env.example .env   # then put your key in .env
import { existsSync, readFileSync } from "node:fs";
import {
  fetchMarkets, fetchNgnPerUsd, fetchXstocksTop,
  SAMPLE_NGN_PER_USD, SAMPLE_PRICES, SAMPLE_XSTOCKS,
} from "./coingecko.js";
import { formatNaira } from "./basket.js";
import { planFee, verdictLine, LEG_LABELS, LEG_SYMBOLS, type PricedLeg } from "./schoolfees.js";

// Minimal .env loader (no dependency): KEY=value lines, no quoting tricks.
const envPath = new URL("../.env", import.meta.url);
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)=(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
  }
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const feeUsd = Number(arg("--fee") ?? "2000");
const due = arg("--due") ?? "2027-09-01";
const naira = Number(arg("--naira") ?? "2800000");
const child = arg("--child");
const live = process.argv.includes("--live");
if (!Number.isFinite(feeUsd) || feeUsd <= 0) { console.error("Pass a positive --fee in USD, e.g. --fee 2000"); process.exit(1); }
if (!Number.isFinite(naira) || naira <= 0) { console.error("Pass a positive --naira amount, e.g. --naira 2800000"); process.exit(1); }

let ngnPerUsd: number;
let rateSource: "live" | "sample";
let legs: PricedLeg[];

if (live) {
  const [markets, xstocks, rate] = await Promise.all([
    fetchMarkets(["usd-coin", "tether-gold", "bitcoin", "solana"]),
    fetchXstocksTop(),
    fetchNgnPerUsd(),
  ]);
  ngnPerUsd = rate.rate; rateSource = rate.source;
  const byId = new Map(markets.map((m) => [m.id, m]));
  const pick = (id: string) => {
    const p = byId.get(id);
    if (!p) throw new Error(`No live price for ${id}`);
    return p;
  };
  legs = [
    { label: LEG_LABELS[0], symbol: LEG_SYMBOLS[0], weight: 0, priceUsd: pick("usd-coin").priceUsd, change24hPct: pick("usd-coin").change24hPct, source: "live" },
    { label: LEG_LABELS[1], symbol: LEG_SYMBOLS[1], weight: 0, priceUsd: pick("tether-gold").priceUsd, change24hPct: pick("tether-gold").change24hPct, source: "live" },
    { label: LEG_LABELS[2], symbol: LEG_SYMBOLS[2], weight: 0, priceUsd: pick("bitcoin").priceUsd, change24hPct: pick("bitcoin").change24hPct, source: "live" },
    { label: `${LEG_LABELS[3]} - ${xstocks.name}`, symbol: xstocks.symbol, weight: 0, priceUsd: xstocks.priceUsd, change24hPct: xstocks.change24hPct, source: "live" },
    { label: LEG_LABELS[4], symbol: LEG_SYMBOLS[4], weight: 0, priceUsd: pick("solana").priceUsd, change24hPct: pick("solana").change24hPct, source: "live" },
  ];
} else {
  ngnPerUsd = Number(process.env.NGN_PER_USD ?? SAMPLE_NGN_PER_USD);
  rateSource = "sample";
  legs = [
    { label: LEG_LABELS[0], symbol: LEG_SYMBOLS[0], weight: 0, priceUsd: SAMPLE_PRICES["usd-coin"].priceUsd, change24hPct: 0, source: "sample" },
    { label: LEG_LABELS[1], symbol: LEG_SYMBOLS[1], weight: 0, priceUsd: SAMPLE_PRICES["tether-gold"].priceUsd, change24hPct: SAMPLE_PRICES["tether-gold"].change24hPct, source: "sample" },
    { label: LEG_LABELS[2], symbol: LEG_SYMBOLS[2], weight: 0, priceUsd: SAMPLE_PRICES.bitcoin.priceUsd, change24hPct: SAMPLE_PRICES.bitcoin.change24hPct, source: "sample" },
    { label: `${LEG_LABELS[3]} - ${SAMPLE_XSTOCKS.name}`, symbol: SAMPLE_XSTOCKS.symbol, weight: 0, priceUsd: SAMPLE_XSTOCKS.priceUsd, change24hPct: SAMPLE_XSTOCKS.change24hPct, source: "sample" },
    { label: LEG_LABELS[4], symbol: LEG_SYMBOLS[4], weight: 0, priceUsd: SAMPLE_PRICES.solana.priceUsd, change24hPct: SAMPLE_PRICES.solana.change24hPct, source: "sample" },
  ];
}

const plan = planFee({ feeUsd, dueDate: due, nairaNow: naira, ngnPerUsd, childLabel: child }, legs);

console.log(`\nSchoolFees - will the fees be covered?  |  Data by CoinGecko API  |  ${live ? "LIVE prices" : "SAMPLE prices - not live"}`);
if (child) console.log(`For: ${child}`);
console.log(`Fee: $${feeUsd.toLocaleString()} due ${due} (${plan.daysLeft} days left)  |  You have: ${formatNaira(naira)}`);
console.log(`Rate used: ${formatNaira(ngnPerUsd)} per US dollar (${rateSource}${live ? " - USDC priced in NGN via CoinGecko" : " - SAMPLE rate"})`);
console.log(`Glidepath: ${plan.glidepath}\n`);
console.log("What your Naira buys - exactly:");
console.log("  Leg                                   Weight      Naira          USD        Units");
for (const a of plan.allocations) {
  const units = a.units >= 100 ? a.units.toFixed(2) : a.units.toFixed(4);
  console.log(`  ${a.label.padEnd(36)} ${(a.targetWeight * 100).toFixed(0).padStart(3)}%  ${formatNaira(a.naira).padStart(12)}  $${a.usd.toFixed(2).padStart(10)}  ${units} ${a.symbol}`);
}
console.log(`\nBasket value: $${plan.basketUsd.toFixed(2)} (${formatNaira(plan.basketNaira)})`);
console.log(`Fee today:    $${feeUsd.toFixed(2)} (${formatNaira(plan.feeNairaToday)})`);
console.log(`\n${verdictLine(plan)}`);
if (plan.verdict === "short") {
  console.log(`Top up ${formatNaira(plan.topUpNaira)} ($${plan.topUpUsd.toFixed(2)}) and the fee is covered at today's rate.`);
}
console.log(`\nIf the Naira moves (fee is fixed in dollars, so the fee in Naira moves too):`);
console.log("  Rate            Fee in Naira    Basket in Naira      Gap");
for (const s of plan.scenarios) {
  const gap = s.gapNaira >= 0 ? `+${formatNaira(s.gapNaira)}` : `-${formatNaira(-s.gapNaira)}`;
  console.log(`  ₦${s.ngnPerUsd.toLocaleString().padEnd(10)} ${formatNaira(s.feeNaira).padStart(14)}  ${formatNaira(s.basketNaira).padStart(16)}  ${gap.padStart(12)}`);
}
console.log(`\n24h move per leg: ${legs.map((l) => `${l.symbol} ${l.change24hPct === null ? "n/a" : (l.change24hPct >= 0 ? "+" : "") + l.change24hPct.toFixed(1) + "%"}`).join("  ")}`);
console.log(`\nThis is a planning tool, not financial advice. Prices move; the basket can go down as well as up. Tokenized stocks carry issuer risk and are not available to US persons. Data by CoinGecko API.`);
