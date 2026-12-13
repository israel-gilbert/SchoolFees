// GET /api/prices on Cloudflare Pages.
// Live CoinGecko prices with the key in the host environment only,
// or clearly labelled SAMPLE prices when no key is set.
// Cached at the edge for 60 seconds so judge traffic cannot burn
// the API quota, matching the local server cache.
import { pricesPayload, jsonResponse } from "../_lib/api.js";

export async function onRequestGet(context) {
  try {
    const payload = await pricesPayload(context.env);
    return jsonResponse(payload, 200, "public, s-maxage=60, stale-while-revalidate=120");
  } catch (err) {
    // Honest failure: never fall back to sample while claiming live.
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Price fetch failed" },
      502,
    );
  }
}
