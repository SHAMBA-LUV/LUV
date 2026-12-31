'use strict';
/**
 * chains — the registry of chains a REDEEM can land on.
 *
 * COLLECTED is a number in the ledger and belongs to no chain. Only the last step, the redeem
 * transaction, happens on one. This module is the single place that says which chains exist,
 * what each needs, and which are open. Today one is open: Ethereum.
 *
 * A chain is OPEN only when all of these hold:
 *   1. it is named in REDEEM_CHAINS (default: "ethereum");
 *   2. it has an RPC and a distributor address;
 *   3. its token address is known.
 * A listed chain with no distributor stays closed whatever the environment says, so a typo in
 * REDEEM_CHAINS cannot open a rail that has nothing behind it.
 *
 * Ethereum's values come from the settings this backend already runs on (RPC_URL, CHAIN_ID,
 * LUV_TOKEN_ADDRESS, INCENTIVE_DISTRIBUTOR_ADDRESS). Another chain is configured with
 *   REDEEM_<KEY>_RPC_URL  and  REDEEM_<KEY>_DISTRIBUTOR      (KEY = BNB, INJECTIVE, ZEROG)
 * and then named in REDEEM_CHAINS. Before that, on that chain, the owner must have deployed the
 * distributor, funded it with LUV, set its signer and exempted it from the token's fee, and
 * there should be a market for the LUV received. docs/CHAINS.md has the checklist.
 */

const LUV = '0x2711111111683B8708cb9a48cBf36a51315F8254';   // the same address on every chain LUV is on

// What is known about each chain. Facts only; nothing here opens a chain.
const KNOWN = [
  { key: 'ethereum', name: 'Ethereum', chainId: 1, gasCoin: 'ETH', priceId: 'coingecko:ethereum', explorer: 'https://etherscan.io', walletRpc: 'https://ethereum-rpc.publicnode.com', market: true, home: true },
  { key: 'bnb', name: 'BNB Chain', chainId: 56, gasCoin: 'BNB', priceId: 'coingecko:binancecoin', explorer: 'https://bscscan.com', walletRpc: 'https://bsc-rpc.publicnode.com' },
  { key: 'injective', name: 'Injective', chainId: 1776, gasCoin: 'INJ', priceId: 'coingecko:injective-protocol', explorer: '', walletRpc: 'https://sentry.evm-rpc.injective.network' },
  { key: 'zerog', name: '0G Aristotle', chainId: 16661, gasCoin: '0G', priceId: 'coingecko:zero-gravity', explorer: '', walletRpc: 'https://evmrpc.0g.ai' },
];

const isAddress = (a) => typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a);

/** Build the registry from the backend's config and the environment. Pure: no network, no globals. */
function build(config, env) {
  const e = env || {};
  const wanted = String(e.REDEEM_CHAINS == null ? 'ethereum' : e.REDEEM_CHAINS)
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const list = KNOWN.map((k) => {
    const K = k.key.toUpperCase();
    const c = {
      key: k.key, name: k.name, chainId: k.chainId, gasCoin: k.gasCoin, priceId: k.priceId, explorer: k.explorer, home: !!k.home,
      market: !!k.market,             // is there a market for LUV on this chain (2026-12-31: Ethereum only)
      walletRpc: k.walletRpc || '',   // a public RPC a wallet may be told about; never the backend's own
      rpcUrl: k.home ? config.rpcUrl : (e[`REDEEM_${K}_RPC_URL`] || ''),
      token: k.home ? config.luvTokenAddress : (e[`REDEEM_${K}_TOKEN`] || LUV),
      distributor: k.home ? (config.incentiveDistributorAddress || '') : (e[`REDEEM_${K}_DISTRIBUTOR`] || ''),
    };
    if (k.home && Number(config.chainId) !== k.chainId) {       // a test network stands in for the home chain
      c.chainId = Number(config.chainId); c.name = `chain ${c.chainId}`; c.explorer = ''; c.walletRpc = '';
    }
    const missing = [];
    if (!wanted.includes(c.key)) missing.push('not named in REDEEM_CHAINS');
    if (!c.rpcUrl) missing.push('no RPC');
    if (!isAddress(c.distributor)) missing.push('no distributor');
    if (!isAddress(c.token)) missing.push('no token address');
    c.enabled = missing.length === 0;
    c.closedBecause = missing;
    return Object.freeze(c);
  });
  const unknown = wanted.filter((w) => !KNOWN.some((k) => k.key === w));
  const home = list.find((c) => c.home);
  const api = {
    all: () => list,
    enabled: () => list.filter((c) => c.enabled),
    /** By key or chain id; null when the registry has no such chain. */
    get: (id) => list.find((c) => c.key === String(id).toLowerCase() || c.chainId === Number(id)) || null,
    /**
     * The chain a redeem goes to. With no choice given it is the home chain. A choice that is not
     * an open chain is refused (null), never silently sent somewhere else.
     */
    redeemChain: (choice) => {
      if (choice == null || choice === '') return home;
      const c = api.get(choice);
      return c && c.enabled ? c : null;
    },
    home: () => home,
    unknown: () => unknown,
    /** What a page may be told: no RPC URLs (they can carry keys). */
    publicList: () => list.map((c) => ({
      key: c.key, name: c.name, chainId: c.chainId, gasCoin: c.gasCoin, explorer: c.explorer, walletRpc: c.walletRpc, market: c.market,
      token: c.token, distributor: c.distributor || null, enabled: c.enabled, home: c.home,
    })),
  };
  return Object.freeze(api);
}

let _live = null;
/** The registry this backend runs on. Built on first use, so requiring this file needs no env. */
function live() {
  if (!_live) _live = build(require('./config').config, process.env);
  return _live;
}

module.exports = {
  KNOWN, LUV, build, live,
  all: () => live().all(), enabled: () => live().enabled(), get: (id) => live().get(id),
  redeemChain: (choice) => live().redeemChain(choice), home: () => live().home(),
  publicList: () => live().publicList(), unknown: () => live().unknown(),
};
