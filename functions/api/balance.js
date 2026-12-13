// GET /api/balance?address=... on Cloudflare Pages.
// Read-only Solana mainnet balances. No keys, no signing.
import { balancePayload, jsonResponse } from "../_lib/api.js";

export async function onRequestGet(context) {
  try {
    const address = new URL(context.request.url).searchParams.get("address") ?? "";
    return jsonResponse(await balancePayload(address));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Balance fetch failed";
    return jsonResponse({ error: message }, message === "Invalid Solana address" ? 400 : 502);
  }
}
