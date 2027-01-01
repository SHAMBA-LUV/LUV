'use strict';
/**
 * breakeven — what one REDEEM costs in gas on each chain LUV is on, in that chain's coin and in US dollars.
 *
 * Read with no key and no account, for every chain in the registry whether its redeem is open or not: the
 * question "is a redeem worth its gas there" is asked before a chain is opened. The page divides the dollar
 * cost by the live price of LUV to get the balance at which a redeem pays for itself.
 *
 * Each chain is read from its public node (eth_gasPrice) and priced from coins.llama.fi. A chain that does
 * not answer keeps its last good reading, with the time it was taken; a chain never read is given as null.
 * Nothing here is used to decide a payout.
 */
const TTL_MS = 60 * 60 * 1000;   // read again at most once an hour
const TIMEOUT_MS = 6000;

async function timed(fetchImpl, url, init) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try { const r = await fetchImpl(url, { ...(init || {}), signal: ac.signal }); if (!r.ok) throw new Error('http ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}

/** Wei as a decimal string of the coin, exactly (18 decimals), without a float in between. */
function coinOf(wei) {
  const s = wei.toString().padStart(19, '0');
  return (s.slice(0, -18) + '.' + s.slice(-18)).replace(/\.?0+$/, '') || '0';
}

function make({ chains, redeemGas, fetchImpl, now }) {
  const clock = now || Date.now; const f = fetchImpl || fetch;
  const kept = new Map();   // key → the last good row
  let at = 0; let running = null;

  async function gasPrice(c) {
    const out = await timed(f, c.walletRpc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_gasPrice', params: [] }) });
    if (!out || typeof out.result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(out.result)) throw new Error('no gas price');
    return BigInt(out.result);
  }

  async function read() {
    const list = chains().filter((c) => c.walletRpc && c.priceId);
    let prices = {};
    try { prices = (await timed(f, 'https://coins.llama.fi/prices/current/' + list.map((c) => c.priceId).join(','))).coins || {}; } catch (e) { prices = {}; }
    await Promise.all(list.map(async (c) => {
      try {
        const wei = (await gasPrice(c)) * BigInt(redeemGas);
        const px = prices[c.priceId] && Number(prices[c.priceId].price);
        const coinUsd = px > 0 ? px : (kept.get(c.key) || {}).coinUsd || null;
        const feeCoin = coinOf(wei);
        kept.set(c.key, { key: c.key, name: c.name, chainId: c.chainId, gasCoin: c.gasCoin, open: !!c.enabled, market: !!c.market,
          redeemGas: Number(redeemGas), feeWei: wei.toString(), feeCoin, coinUsd, feeUsd: coinUsd ? Number(feeCoin) * coinUsd : null, readAt: new Date(clock()).toISOString() });
      } catch (e) { /* keep the last good reading, if there is one */ }
    }));
    at = clock();
  }

  /** The rows, read again when the last reading is older than an hour. Never throws. */
  async function get() {
    if (clock() - at >= TTL_MS) { running = running || read().finally(() => { running = null; }); await running; }
    return { redeemGas: Number(redeemGas), refreshedAt: at ? new Date(at).toISOString() : null, everyMinutes: TTL_MS / 60000,
      chains: chains().map((c) => kept.get(c.key) || { key: c.key, name: c.name, chainId: c.chainId, gasCoin: c.gasCoin, open: !!c.enabled, market: !!c.market, feeUsd: null, feeCoin: null, readAt: null }) };
  }
  return { get, coinOf };
}

module.exports = { make, coinOf, TTL_MS };
