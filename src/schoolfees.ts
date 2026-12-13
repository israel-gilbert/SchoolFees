// SchoolFees core: turn "fees in dollars, due on a date, money in Naira now"
// into a fee-covering basket and a plain-Naira answer: covered, short, or ahead.
//
// The core idea the user asked for: the app BUYS the stuff for them -
// it shows exactly what the Naira amount buys, leg by leg, in units,
// Naira and dollars, at live CoinGecko prices. No real money moves in
// this core: it is a planning/allocation engine (devnet/sample first).
// Wallet connect + on-chain holding is a later step, not the front door.
//
// All amounts in Naira unless a field says USD. Prices come from
// CoinGecko API (see src/coingecko.ts). This file is pure maths: no
// network, no keys, so it is easy to test.

import { allocate, driftAndRebalance, formatNaira, type Allocation } from "./basket.js";

export interface FeePlanInput {
  feeUsd: number; // fee fixed in US dollars
  dueDate: string; // YYYY-MM-DD
  nairaNow: number; // Naira the parent has today
  ngnPerUsd: number; // Naira per US dollar (live from CoinGecko, or SAMPLE)
  childLabel?: string; // e.g. "Ada - Year 9" (optional, shown on the plan)
}

export interface PricedLeg {
  label: string;
  symbol: string;
  weight: number; // target weight, 0..1
  priceUsd: number;
  change24hPct: number | null;
  source: "live" | "sample";
}

export type Verdict = "covered" | "short" | "ahead";

export interface FeePlan {
  input: FeePlanInput;
  daysLeft: number;
  glidepath: string;
  allocations: Allocation[];
  basketUsd: number;
  basketNaira: number;
  feeNairaToday: number;
  gapUsd: number; // basket USD minus fee USD (positive = ahead)
  gapNaira: number; // same gap, in Naira at today's rate
  verdict: Verdict;
  topUpNaira: number; // 0 when covered/ahead: Naira needed to close the gap
  topUpUsd: number;
  /** Fee and basket value in Naira if the Naira moves to each rate. */
  scenarios: Array<{ ngnPerUsd: number; feeNaira: number; basketNaira: number; gapNaira: number }>;
}

/**
 * Glidepath: the closer the due date, the more the basket de-risks
 * toward USDC. Far out it can carry growth legs; close in it must
 * mostly be dollars, because the fee is fixed in dollars.
 */
export function glidepathWeights(daysLeft: number): { weights: PricedLeg["weight"][]; name: string } {
  if (daysLeft > 180) {
    return { name: "Growth - more than 6 months to go", weights: [0.4, 0.2, 0.15, 0.15, 0.1] };
  }
  if (daysLeft > 90) {
    return { name: "Balanced - 3 to 6 months to go", weights: [0.55, 0.2, 0.1, 0.1, 0.05] };
  }
  return { name: "Protect - under 3 months to go", weights: [0.7, 0.15, 0.05, 0.1, 0.0] };
}

/** Leg order is fixed: USDC, tokenized gold, BTC, tokenized stocks, SOL. */
export const LEG_LABELS = [
  "USDC (stablecoin)",
  "Tokenized gold (Tether Gold)",
  "Bitcoin",
  "Tokenized stocks (Solana)",
  "Solana",
] as const;

export const LEG_SYMBOLS = ["USDC", "XAUt", "BTC", "xSTK", "SOL"] as const;

export function planFee(input: FeePlanInput, pricedLegs: PricedLeg[]): FeePlan {
  if (input.feeUsd <= 0) throw new Error("Fee in USD must be positive");
  if (input.nairaNow <= 0) throw new Error("Naira amount must be positive");
  if (input.ngnPerUsd <= 0) throw new Error("NGN per USD must be positive");
  const due = new Date(input.dueDate + "T00:00:00Z");
  if (Number.isNaN(due.getTime())) throw new Error(`Due date "${input.dueDate}" is not a valid YYYY-MM-DD date`);
  const daysLeft = Math.max(
    0,
    Math.round((due.getTime() - Date.now()) / 86_400_000)
  );
  const { weights, name } = glidepathWeights(daysLeft);
  const legs = pricedLegs
    .map((leg, i) => ({ ...leg, weight: weights[i] ?? 0 }))
    .filter((leg) => leg.weight > 0);
  // Renormalise in case a leg is dropped (e.g. SOL at 0% close to the date).
  const wSum = legs.reduce((s, l) => s + l.weight, 0);
  const allocations = allocate(
    input.nairaNow,
    input.ngnPerUsd,
    legs.map((l) => ({ label: l.label, symbol: l.symbol, weight: l.weight / wSum, priceUsd: l.priceUsd }))
  );
  const basketUsd = allocations.reduce((s, a) => s + a.usd, 0);
  const basketNaira = input.nairaNow; // by construction: the basket IS the Naira put in
  const feeNairaToday = input.feeUsd * input.ngnPerUsd;
  // Round the gap so an exactly-covered fee never reads as "SHORT by ₦0"
  // through floating-point dust (e.g. -0.0000001 USD).
  const gapUsd = Math.round((basketUsd - input.feeUsd) * 100) / 100 || 0;
  const gapNaira = Math.round(gapUsd * input.ngnPerUsd) || 0;
  const verdict: Verdict = gapUsd >= 0 ? (Math.abs(gapUsd) < 0.01 ? "covered" : "ahead") : "short";
  const topUpNaira = gapUsd < 0 ? -gapNaira : 0;
  const scenarioRates = [input.ngnPerUsd, 1500, 1600, 1800, 2000]
    .filter((r, i, arr) => arr.indexOf(r) === i)
    .sort((a, b) => a - b);
  const scenarios = scenarioRates.map((rate) => ({
    ngnPerUsd: rate,
    feeNaira: input.feeUsd * rate,
    basketNaira: basketUsd * rate,
    gapNaira: Math.round((basketUsd - input.feeUsd) * rate) || 0,
  }));
  return {
    input, daysLeft, glidepath: name, allocations, basketUsd, basketNaira,
    feeNairaToday, gapUsd, gapNaira, verdict, topUpNaira, topUpUsd: gapUsd < 0 ? -gapUsd : 0,
    scenarios,
  };
}

export function verdictLine(plan: FeePlan): string {
  const { verdict, gapNaira, topUpNaira, daysLeft } = plan;
  if (verdict === "ahead") return `AHEAD by ${formatNaira(gapNaira)} - the basket covers the fee, with ${formatNaira(gapNaira)} to spare.`;
  if (verdict === "covered") return `COVERED - the basket exactly covers the fee.`;
  return `SHORT by ${formatNaira(-gapNaira)} - top up ${formatNaira(topUpNaira)} to cover the fee. ${daysLeft} days left.`;
}

/** Drift check for a basket the parent already holds: what to move to restore target weights. */
export function driftCheck(plan: FeePlan, currentNairaBySymbol: Record<string, number>) {
  return driftAndRebalance(
    plan.allocations.map((a) => ({
      label: a.label, symbol: a.symbol, targetWeight: a.targetWeight,
      currentNaira: currentNairaBySymbol[a.symbol] ?? a.naira,
    }))
  );
}
