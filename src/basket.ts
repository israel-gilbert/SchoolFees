// Basket maths for Dollar Basket: allocation, drift, rebalance.
// Pure functions - no network, no keys. All amounts in Naira unless stated.

export interface BasketLeg {
  label: string;
  symbol: string;
  weight: number; // target weight, 0..1; legs must sum to 1
  priceUsd: number;
}

export interface Allocation {
  label: string;
  symbol: string;
  targetWeight: number;
  naira: number;
  usd: number;
  units: number;
}

/** Split a Naira amount across legs at target weights. */
export function allocate(nairaAmount: number, ngnPerUsd: number, legs: BasketLeg[]): Allocation[] {
  if (nairaAmount <= 0) throw new Error("Naira amount must be positive");
  if (ngnPerUsd <= 0) throw new Error("NGN per USD must be positive");
  const totalWeight = legs.reduce((s, l) => s + l.weight, 0);
  if (Math.abs(totalWeight - 1) > 0.001) throw new Error(`Leg weights must sum to 1, got ${totalWeight}`);
  return legs.map((leg) => {
    const naira = nairaAmount * leg.weight;
    const usd = naira / ngnPerUsd;
    return { label: leg.label, symbol: leg.symbol, targetWeight: leg.weight, naira, usd, units: usd / leg.priceUsd };
  });
}

/**
 * Drift: given current values per leg (in Naira), how far is each leg
 * from its target weight? Returns the rebalance moves in Naira:
 * positive = buy more of this leg, negative = sell some.
 */
export function driftAndRebalance(
  legs: Array<{ label: string; symbol: string; targetWeight: number; currentNaira: number }>
): Array<{ label: string; symbol: string; targetWeight: number; currentWeight: number; driftPctPoints: number; moveNaira: number }> {
  const total = legs.reduce((s, l) => s + l.currentNaira, 0);
  if (total <= 0) throw new Error("Total current value must be positive");
  return legs.map((leg) => {
    const currentWeight = leg.currentNaira / total;
    return {
      label: leg.label,
      symbol: leg.symbol,
      targetWeight: leg.targetWeight,
      currentWeight,
      driftPctPoints: (currentWeight - leg.targetWeight) * 100,
      moveNaira: leg.targetWeight * total - leg.currentNaira,
    };
  });
}

/** Basket value in Naira at a past date, from per-leg past prices. */
export function basketValueAtPastPrices(
  allocations: Allocation[],
  pastPricesUsd: Record<string, number>,
  ngnPerUsd: number
): number {
  return allocations.reduce((sum, a) => sum + a.units * (pastPricesUsd[a.symbol] ?? 0) * ngnPerUsd, 0);
}

export function formatNaira(n: number): string {
  return "₦" + Math.round(n).toLocaleString("en-NG");
}
