'use strict';

/*
 * config.js — load + validate environment. Secrets ONLY come from env (never hardcoded).
 * Fails fast at boot if a required secret is missing, so we never silently fall back to an
 * insecure default (a fix for the old backend which had a hardcoded IP_SALT fallback).
 */

require('dotenv').config();

function req(name) {
  const v = process.env[name];
  if (v === undefined || v === null || String(v).trim() === '') {
    throw new Error(`Missing required env var: ${name}`);
  }
  return v;
}

function opt(name, fallback) {
  const v = process.env[name];
  return v === undefined || v === null || String(v).trim() === '' ? fallback : v;
}

function bool(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === null || String(v).trim() === '') return fallback;
  return /^(1|true|yes|on)$/i.test(String(v).trim());
}

// Parse a comma-separated CORS allowlist. STRICT: exact-origin match only, no substring,
// no "!origin" bypass. Empty => no cross-origin browser access allowed.
function parseOrigins(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const config = {
  env: opt('NODE_ENV', 'development'),
  port: parseInt(opt('PORT', '8787'), 10),

  // Sessions / auth
  jwtSecret: req('JWT_SECRET'),
  sessionSecret: req('SESSION_SECRET'),
  jwtTtlSeconds: parseInt(opt('JWT_TTL_SECONDS', '86400'), 10),
  cookieSecure: bool('COOKIE_SECURE', process.env.NODE_ENV === 'production'),

  // Public base URL the OAuth providers redirect back to.
  publicBaseUrl: opt('PUBLIC_BASE_URL', 'http://localhost:8787'),
  // Where to send the browser after a successful login (the dapp/app frontend).
  frontendSuccessUrl: opt('FRONTEND_SUCCESS_URL', 'http://localhost:5173/welcome'),
  frontendFailureUrl: opt('FRONTEND_FAILURE_URL', 'http://localhost:5173/login?error=auth'),
  // The consent gate a social callback parks on (cypherpunk2048: consent over default).
  // Empty ⇒ `${publicBaseUrl}/consent.html`.
  frontendConsentUrl: opt('FRONTEND_CONSENT_URL', ''),

  // CORS
  corsAllowlist: parseOrigins(opt('CORS_ALLOWLIST', '')),

  // Database
  databaseUrl: req('DATABASE_URL'),
  // DB SSL: configurable. Do NOT hardcode rejectUnauthorized:false.
  dbSsl: bool('DATABASE_SSL', false),
  dbSslRejectUnauthorized: bool('DATABASE_SSL_REJECT_UNAUTHORIZED', true),
  dbSslCa: opt('DATABASE_SSL_CA', ''), // optional PEM string or path handled in db.js

  // Privacy: salt for hashing client IPs before any rate-limit / abuse bookkeeping.
  // REQUIRED (no insecure fallback). Generate with: openssl rand -hex 32
  ipSalt: req('IP_SALT'),

  // Chain / contracts
  rpcUrl: req('RPC_URL'),
  chainId: parseInt(req('CHAIN_ID'), 10),
  luvTokenAddress: req('LUV_TOKEN_ADDRESS'),
  airdropContractAddress: req('AIRDROP_CONTRACT_ADDRESS'),

  // ── IncentiveDistributor tasks rail (earn LUV for social actions) ──
  // Empty ⇒ the tasks widget renders the seeded registry read-only and submissions queue
  // without payouts. VOUCHER_SIGNER_PRIVATE_KEY must equal the contract's `signer`.
  incentiveDistributorAddress: opt('INCENTIVE_DISTRIBUTOR_ADDRESS', ''),
  actionsAutoApprove: bool('ACTIONS_AUTO_APPROVE', false),
  actionsPayoutIntervalMs: parseInt(opt('ACTIONS_PAYOUT_INTERVAL_MS', '60000'), 10),
  // The daily-login timer (operator, 2026-08-05): earn actions (tweet/post/…) only count
  // on days the participant actually SIGNED IN — a lingering session cookie doesn't start
  // the day's timer. Toggle with ACTIONS_DAILY_LOGIN_GATE=false.
  dailyLoginGate: bool('ACTIONS_DAILY_LOGIN_GATE', true),
  // The most LUV one approved share may credit. A registry reward above it is refused, so a
  // contract still carrying its trillion-scale seed values cannot overpay.
  shareMaxRewardLuv: parseInt(opt('SHARE_MAX_REWARD_LUV', '100000000000'), 10),
  // Shares one wallet may send in a UTC day, every award together. Ten at 100 billion = a trillion.
  shareDailyTotal: parseInt(opt('SHARE_DAILY_TOTAL', '10'), 10),

  // ── the LUVdrip: A MILLION LUV A DAY, EARNED BY LOGGING IN ──
  // A real sign-in arms a 24-hour window in which DRIP_DAILY_LUV drips continuously against
  // the wall clock (presence-free — the tab may be closed) until that window's million is
  // complete; the next million starts on the next login. The tally accumulates until it is
  // redeemed on-chain. 1,000,000 LUV is the standard gesture — thanks a million.
  dripDailyLuv: BigInt(opt('DRIP_DAILY_LUV', '1000000')),
  // Never spend a transaction on less than this (whole LUV). Default: one day's drip.
  dripMinRedeemLuv: BigInt(opt('DRIP_MIN_REDEEM_LUV', '1000000')),
  // How long a redemption voucher stays valid. Long enough that a participant can fund their
  // wallet with ETH and send it themselves; expiry returns the LUV to the tally, never burns it.
  dripVoucherTtlSeconds: parseInt(opt('DRIP_VOUCHER_TTL_SECONDS', '21600'), 10), // 6h
  // Sponsorship: the project submits the participant's voucher and pays the gas itself, for
  // everyone or for a selected set (activity rewards). OFF ⇒ redeeming is self-paid only.
  dripSponsor: bool('DRIP_SPONSOR', true),
  dripSponsorBatchSize: parseInt(opt('DRIP_SPONSOR_BATCH_SIZE', '75'), 10), // Ethereum allows 16,777,216 gas a transaction: 100 new wallets do not fit, 75 do
  // LUVbus rides: another participant's redeem carries yours and pays the gas. Seats per ride, and how long
  // a boarded voucher waits for its driver before the LUV returns to the rider's balance.
  rideSeats: Math.max(1, Math.min(75, parseInt(opt('LUVBUS_RIDE_SEATS', '10'), 10) || 10)),
  rideTtlSeconds: parseInt(opt('LUVBUS_RIDE_TTL_SECONDS', '900'), 10),
  // LuvCircles, made by the LuvDropLauncher as its second contract. Used only when the chain says it belongs to our LUVdrop.
  luvCirclesAddress: opt('LUV_CIRCLES_ADDRESS', '0x274254B7be21F9923512EF69Ae3ef1C825858d79'),
  // A standing periodic sponsored pass (ms). 0 = OFF, the default: the project sponsors when
  // the operator says so (`node src/actions/dripctl.js sponsor …`), not on a silent timer.
  dripSponsorAutoIntervalMs: parseInt(opt('DRIP_SPONSOR_AUTO_INTERVAL_MS', '0'), 10),
  // An optional end date for EARNING. The drip is ongoing (operator, 2026-12-22), so the default
  // is no end. When one is set, no login after it starts a new million; a window already running
  // finishes, and every tally stays redeemable. Editable on the admin page.
  // Accepts an ISO date or epoch seconds; 0 = no end.
  dripSeasonEnd: (function (v) {
    if (!v || v === '0') return 0;
    const n = /^\d+$/.test(v) ? parseInt(v, 10) : Math.floor(Date.parse(v) / 1000);
    return Number.isFinite(n) ? n : 0;
  })(opt('DRIP_SEASON_END', '0')),
  // How often pending vouchers are reconciled against the chain (self-paid redemptions are
  // sent by the participant, so the chain — not the browser — is what tells us they landed).
  dripReconcileIntervalMs: parseInt(opt('DRIP_RECONCILE_INTERVAL_MS', '60000'), 10),

  // ── Voucher signer ── MUST equal ShambaLuvAirdrop.signer (a DEDICATED key, never bankon.eth).
  // PREFERRED: unlock it from a bankon-vault at runtime (key sealed AES-256-GCM at rest) —
  //   LUV_SIGNER_VAULT_FILE + LUV_SIGNER_VAULT_PASSPHRASE (or …_PASSPHRASE_FILE).
  //   Create it with scripts/create-luvdrop-signer.mjs.
  // FALLBACK (dev only): VOUCHER_SIGNER_PRIVATE_KEY as a raw hex key.
  signerVaultFile: opt('LUV_SIGNER_VAULT_FILE', ''),
  signerVaultPassphrase: opt('LUV_SIGNER_VAULT_PASSPHRASE', ''),
  signerVaultPassphraseFile: opt('LUV_SIGNER_VAULT_PASSPHRASE_FILE', ''),
  signerVaultEntry: opt('LUV_SIGNER_VAULT_ENTRY', 'luvdrop-signer'),
  voucherSignerPrivateKey: opt('VOUCHER_SIGNER_PRIVATE_KEY', ''),
  // In GESTURE_MODE=voucher (self-serve + LUVbus) the backend NEVER relays — riders/drivers pay
  // their own gas — so no relayer key is needed. It's still required for batch/direct push modes.
  relayerPrivateKey: process.env.GESTURE_MODE === 'voucher'
    ? opt('RELAYER_PRIVATE_KEY', '')
    : req('RELAYER_PRIVATE_KEY'),

  // ── Sponsored (gasless) claims ──
  // When ON and gas ≤ ceiling and the relayer holds ETH, the relayer submits claim() for the user
  // (they pay nothing, need no ETH). Above the ceiling / empty relayer / off → the frontend falls
  // back to self-serve (user pays their own gas). The relayer holds ONLY gas ETH (no LUV, no roles).
  sponsorClaims: bool('SPONSOR_CLAIMS', true),
  sponsorMaxGwei: parseFloat(opt('SPONSOR_MAX_GWEI', '10')),

  // ── Airdrop lifecycle ──
  // The free 1-trillion-LUV airdrop ran for one year. With AIRDROP_CLOSED=true the campaign is OVER:
  // login still provisions the wallet (send/receive stays working), but no new gestures are delivered
  // and every claim endpoint returns 410. Already-delivered balances are untouched — redeemed is redeemed.
  airdropClosed: bool('AIRDROP_CLOSED', false),

  // Wallet-at-rest encryption master key (hex, 32 bytes). Generate: openssl rand -hex 32
  walletEncryptionKey: req('WALLET_ENCRYPTION_KEY'),

  // ── ERC-4337 smart accounts (in-house LuvAccountFactory) ──
  // When AA_FACTORY_ADDRESS is set, each identity's wallet becomes the COUNTERFACTUAL
  // LuvAccount at factory.getAddress(ownerEOA, salt): the gesture is delivered there while
  // the account has no code (code.length==0 on both sides ⇒ wallet-to-wallet, 0 fee, full
  // trillion); the account materializes on the user's first UserOperation. Empty ⇒ legacy
  // EOA-only provisioning.
  aaFactoryAddress: opt('AA_FACTORY_ADDRESS', ''),
  aaEntryPoint: opt('AA_ENTRYPOINT', '0x0000000071727De22E5E9d8BAf0edAc6f37da032'),
  aaSalt: BigInt(opt('AA_SALT', '0')),

  // The gesture amount in base units (wei). Default 1 trillion LUV = 1e30.
  // 1_000_000_000_000 * 1e18 = 1e30.
  claimAmount: BigInt(opt('CLAIM_AMOUNT', '1000000000000000000000000000000')),

  // How long a signed voucher is valid for (seconds) before its deadline expires.
  voucherTtlSeconds: parseInt(opt('VOUCHER_TTL_SECONDS', '3600'), 10),

  // ── Batched gesture delivery (Ethereum gas saver) ──
  // 'direct'  → one treasury→signup transfer per signup (gesture.js; the original path)
  // 'batch'   → signups queue and the LuvBatchGesture contract delivers N per transaction
  //             (transferFrom treasury→signup stays EOA→EOA, so each hop is still 0-fee).
  gestureMode: opt('GESTURE_MODE', 'direct'),
  batchGestureAddress: opt('BATCH_GESTURE_ADDRESS', ''),
  batchMaxSize: parseInt(opt('BATCH_MAX_SIZE', '100'), 10), // flush when this many are queued…
  batchIntervalMs: parseInt(opt('BATCH_INTERVAL_MS', '300000'), 10), // …or every 5 min, whichever first
  batchMaxAttempts: parseInt(opt('BATCH_MAX_ATTEMPTS', '5'), 10), // then the row is marked failed

  // OAuth providers
  oauth: {
    google: {
      clientId: opt('GOOGLE_CLIENT_ID', ''),
      clientSecret: opt('GOOGLE_CLIENT_SECRET', ''),
    },
    discord: {
      clientId: opt('DISCORD_CLIENT_ID', ''),
      clientSecret: opt('DISCORD_CLIENT_SECRET', ''),
    },
    github: {
      clientId: opt('GITHUB_CLIENT_ID', ''),
      clientSecret: opt('GITHUB_CLIENT_SECRET', ''),
    },
    // Apple / X (Twitter) are pluggable — see src/auth/strategies.js TODO.
    apple: {
      clientId: opt('APPLE_CLIENT_ID', ''),
      teamId: opt('APPLE_TEAM_ID', ''),
      keyId: opt('APPLE_KEY_ID', ''),
      privateKey: opt('APPLE_PRIVATE_KEY', ''),
    },
    x: {
      clientId: opt('X_CLIENT_ID', ''),
      clientSecret: opt('X_CLIENT_SECRET', ''),
    },
  },
};

function enabledProviders() {
  const list = [];
  if (config.oauth.google.clientId && config.oauth.google.clientSecret) list.push('google');
  if (config.oauth.discord.clientId && config.oauth.discord.clientSecret) list.push('discord');
  if (config.oauth.github.clientId && config.oauth.github.clientSecret) list.push('github');
  return list;
}

module.exports = { config, enabledProviders };
