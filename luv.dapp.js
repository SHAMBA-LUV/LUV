// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * luv.dapp.js — the LUVwallet window (dapp.html).
 *
 * One frame, four states on <body>: opening → out | in, and "out" again when a session ends.
 * The LUVdrip is on top with ONE main action chosen from the server's state; balances sit under
 * it; Wallet, Share, Security and Trade are tabs. dapp.js (custody) and luvwallet.js (the wallet on
 * this machine) drive their own ids inside the Security and Wallet tabs.
 *
 * CSP is `script-src 'self'`; every request here is same-origin:
 *   /auth/providers · /auth/me · /auth/logout · /auth/wallet/*
 *   /airdrop/drip · /airdrop/drip/collect · /airdrop/drip/voucher · /airdrop/redeem
 *   /airdrop/status · /airdrop/gas · /airdrop/actions* · market.json · luv.live.json
 * and one that is not, allowed by name in the site's connect-src: the Ethereum RPC. The page reads the
 * chain itself (block, LUV balance, the token's fee rule) and broadcasts what the participant's own key signed.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const on = (id, evt, fn) => { const el = $(id); if (el) el.addEventListener(evt, fn); };
  const text = (id, t) => { const el = $(id); if (el && el.textContent !== t) el.textContent = t; };
  const make = (tag, cls, t) => { const n = document.createElement(tag); if (cls) n.className = cls; if (t !== undefined) n.textContent = t; return n; };

  /** Same-origin JSON. A refusal carries .status and the server's .error code. */
  const j = async (url, opts) => {
    const r = await fetch(url, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opts));
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error || 'http_' + r.status), { status: r.status, error: body.error, body });
    return body;
  };
  const post = (url, body) => j(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

  // Ensure the injected wallet is on the launch chain (Ethereum mainnet) before any write — a
  // claim sent from the wrong network wastes gas and never lands. Tries to switch; returns false
  // if the user declines or the wallet can't switch.
  async function ensureChain() {
    if (!eth()) return false;
    const want = '0x' + Number(cfg.chainId || 1).toString(16);
    try {
      const cur = await eth().request({ method: 'eth_chainId' });
      if (String(cur).toLowerCase() === want) return true;
      await eth().request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] });
      return true;
    } catch (e) { return false; }
  }
  // ── the participant's own wallet, found the standard way (EIP-6963), never assumed ──
  // A browser can hold several wallets, and the last one installed takes `window.ethereum`. Each wallet
  // announces itself; the participant picks one by name, and that choice is kept on this device.
  const RDNS_KEY = 'luv.wallet.rdns.v1';
  const found = [];            // [{ info: { uuid, name, rdns }, provider }]
  let chosen = null;
  const eth = () => chosen || window['ethereum'] || (found[0] && found[0].provider) || null;
  function choose(d) { chosen = d.provider; try { localStorage.setItem(RDNS_KEY, d.info.rdns || ''); } catch (e) { /* storage off */ } }
  window.addEventListener('eip6963:announceProvider', (e) => {
    const d = e.detail; if (!d || !d.provider || !d.info || found.some((f) => f.info.uuid === d.info.uuid)) return;
    found.push(d);
    try { if (!chosen && d.info.rdns && localStorage.getItem(RDNS_KEY) === d.info.rdns) chosen = d.provider; } catch (err) { /* storage off */ }
    if (document.body.classList.contains('out')) paintProviders();
  });
  try { window.dispatchEvent(new Event('eip6963:requestProvider')); } catch (e) { /* old browser */ }

  const PROVIDER_LABEL = { google: 'Google', discord: 'Discord', github: 'GitHub', apple: 'Apple', x: 'X', metamask: 'MetaMask' };

  let cfg = { chainId: 1, explorer: 'https://etherscan.io', contracts: {} };
  let luvAddr = '0x2711111111683B8708cb9a48cBf36a51315F8254';
  let myProvider = null;
  let myWallet = null;
  let me = null;               // the session, as /auth/me gave it
  let social = ['google', 'github'];

  // The rewards desk is shown to the OVERLORD alone, recognised from the wallet already connected in this
  // browser (never a prompt). Nobody else sees a link, a login or a hint of one; the desk itself still asks
  // for a signature, and the server checks the contract's owner on the chain.
  const OVERLORD = '0x10f7ee226b16bea7f365dc1edef159fc1957d169'; // bankon.eth
  async function overlordLink() {
    const a = $('desklink'); if (!a) return;
    let is = String(myWallet || '').toLowerCase() === OVERLORD;
    try { if (!is && eth()) is = ((await eth().request({ method: 'eth_accounts' })) || []).some((x) => String(x).toLowerCase() === OVERLORD); } catch (e) { /* no wallet */ }
    a.hidden = !is;
  }

  // ── amounts ────────────────────────────────────────────────────────────────
  const WEI = 10n ** 18n;
  const big = (v) => { try { return BigInt(v || 0); } catch (e) { return 0n; } };
  const luv = (wei) => (big(wei) / WEI).toLocaleString('en-US');
  // to the hundredth of a LUV, cut and never rounded up, from the whole number of wei (no float)
  // All 18 places are shown unless the participant chooses fewer: 18 → whole → 2 → 6 → 18, by a press on any figure. Kept on this device.
  const DP_KEY = 'luv.decimals.v2';   // v2: the standard is all 18 places; fewer is a choice
  let dp = 18; try { const k = Number(localStorage.getItem(DP_KEY)); if ([0, 2, 6, 18].includes(k) && localStorage.getItem(DP_KEY) !== null) dp = k; } catch (e) { /* storage off */ }
  const luv2 = (wei) => { const w = big(wei) < 0n ? 0n : big(wei); return (w / WEI).toLocaleString('en-US') + (dp ? '.' + (w % WEI).toString().padStart(18, '0').slice(0, dp) : ''); };
  function setDp(n) {
    dp = n; try { localStorage.setItem(DP_KEY, String(n)); } catch (e) { /* storage off */ }
    document.documentElement.dataset.dp = String(n);
    if (meter && meter.dp !== n) meter.setDp(n);
    if (drip) paintDrip(); else paintVault();
  }
  const nextDp = () => setDp(dp === 0 ? 2 : dp === 2 ? 6 : dp === 6 ? 18 : 0);
  document.documentElement.dataset.dp = String(dp);
  function usd(wei, market) {
    if (!market || market.oneTrillionUsd == null) return '';
    const v = Number(big(wei) / WEI) / 1e12 * market.oneTrillionUsd;
    if (!isFinite(v) || v === 0) return '';
    if (v < 1e-6) return 'less than $0.000001';
    return 'about $' + (v >= 1 ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''));
  }

  // ── the window's state ─────────────────────────────────────────────────────
  function view(state) { document.body.className = state; }
  function conn(state, label) { const c = $('connstate'); if (c) c.dataset.state = state; text('conntext', label); }
  let announced = '';
  function announce(t) { if (t !== announced) { announced = t; text('live', t); } }

  function signedOut(why) {
    stopRefreshing();
    view('out');
    conn('off', 'Signed out');
    const m = $('signinmsg');
    if (m) { m.hidden = !why; m.textContent = why || ''; }
  }
  function sessionEnded() {
    signedOut('Your session ended. Sign in again to carry on; your balance is saved.');
    announce('Your session ended. Sign in again.');
  }

  // ── signing in ─────────────────────────────────────────────────────────────
  async function metamaskLogin() {
    try {
      if (!eth()) { // a phone browser without a wallet: reopen inside MetaMask
        location.href = 'https://metamask.app.link/dapp/' + location.host + location.pathname;
        return;
      }
      text('mmmsg', 'Choose an account in your wallet…');
      const [address] = await eth().request({ method: 'eth_requestAccounts' });
      const { message, challengeToken } = await post('/auth/wallet/challenge', { address });
      text('mmmsg', 'Sign the message to prove the wallet is yours. It costs nothing.');
      const signature = await eth().request({ method: 'personal_sign', params: [message, address] });
      await post('/auth/wallet/verify', { address, signature, challengeToken });
      location.href = 'dapp.html';
    } catch (e) {
      text('mmmsg', String(e && e.code) === '4001' ? 'Cancelled. Nothing was sent.'
        : e && e.status === 429 ? 'Too many tries. Wait a few minutes, then try again.' : 'That didn’t go through. Try again.');
    }
  }
  async function loadProviders() {
    // The server's list is authoritative; the shipped pair is only for when it cannot be reached.
    try { const r = await j('/auth/providers'); if (Array.isArray(r.providers)) social = r.providers; } catch (e) { /* keep the pair */ }
    const box = $('providers'); if (!box) return;
    const links = social.map((p) => { const a = make('a', 'ww-provider', 'Continue with ' + (PROVIDER_LABEL[p] || p)); a.href = '/auth/' + p; return a; });
    box.replaceChildren(...links);
    paintProviders();
  }
  /** One button per wallet this browser holds, by the name the wallet gives itself. With none, a way to open one. */
  function paintProviders() {
    const box = $('providers'); if (!box) return;
    box.querySelectorAll('button.ww-provider').forEach((b) => b.remove());
    const btn = (label, fn) => { const b = make('button', 'ww-provider quiet', label); b.type = 'button'; b.addEventListener('click', fn); return b; };
    if (found.length) box.append(...found.map((d) => btn('Connect ' + String(d.info.name || 'wallet').slice(0, 32), () => { choose(d); metamaskLogin(); })));
    else box.append(btn(eth() ? 'Connect your wallet' : 'Open in MetaMask', metamaskLogin));
  }

  async function loadLive() {
    try { cfg = Object.assign(cfg, await j('luv.live.json')); } catch (e) { /* defaults stand */ }
    luvAddr = (cfg.contracts && cfg.contracts.ShambaLuv) || luvAddr;
    // Add LUV to MetaMask: site.js does it (connect, switch to mainnet, then ask), and says on the button what happened
    const btn = $('addtoken2');
    if (btn) btn.addEventListener('click', () => {
      if (!window.LUVAddToWallet) return;
      window.LUVAddToWallet((t) => { btn.textContent = t; clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = 'Add LUV to MetaMask'; }, 5000); });
    });
  }

  // ── expressions and value ──────────────────────────────────────────────────
  /** Light the tile for what just happened (DROPPED, SHARED): the act and its meaning, side by side. */
  function express(id) { const t = $(id); if (!t) return; t.classList.add('lit'); setTimeout(() => t.classList.remove('lit'), 8000); }
  let history = null; let heldWei = 0n;

  // ── Ethereum, read by this page ─────────────────────────────────────────────
  // The LUV in the wallet is not taken on the server's word: the page asks the chain, at a named block.
  let chain = null;            // { block, luvWei, ethWei, at }
  let serverHeld = null;       // the server's reading of the same balance, shown only when the chain cannot be read
  let rpcN = 0;
  const RPC = () => cfg.rpc || 'https://ethereum-rpc.publicnode.com';
  async function rpc(method, params) {
    const r = await fetch(RPC(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcN, method, params: params || [] }) });
    const b = await r.json();
    if (b.error) throw Object.assign(new Error(b.error.message || 'rpc_error'), { rpc: b.error });
    return b.result;
  }
  const pad32 = (h) => String(h).replace(/^0x/, '').toLowerCase().padStart(64, '0');
  const ethCall = (to, data, tag) => rpc('eth_call', [{ to, data }, tag || 'latest']);
  /** The address whose key signs. For a LUVwallet smart account that is its owner key; otherwise the wallet itself. */
  const keyAddress = () => (me && me.ownerAddress) || myWallet;
  let reading = null;
  function readChain() {
    if (!reading) reading = readChainNow().finally(() => { reading = null; });
    return reading;
  }
  async function readChainNow() {
    if (!myWallet) return;
    try {
      const bn = await rpc('eth_blockNumber');
      const q = '0x70a08231' + pad32(myWallet);          // balanceOf(address)
      let tag = bn; let bal;
      try { bal = await ethCall(luvAddr, q, tag); } catch (e) { tag = 'latest'; bal = await ethCall(luvAddr, q, tag); }   // a node a block behind
      if (!/^0x[0-9a-f]{64}$/i.test(bal)) throw new Error('not a balance');
      let ethWei = null; try { ethWei = BigInt(await rpc('eth_getBalance', [keyAddress(), tag])); } catch (e) { /* shown as unknown */ }
      chain = { block: parseInt(bn, 16), luvWei: BigInt(bal), ethWei, at: Date.now() };
    } catch (e) { /* the last reading stands, with its block number */ }
    paintVault();
  }
  const ethAmount = (wei) => (wei / WEI).toString() + '.' + (wei % WEI).toString().padStart(18, '0').slice(0, 6);

  /** The vault: what is in the wallet (the chain's figure), what is COLLECTED (the ledger's), and their sum. */
  function paintVault() {
    const d = drip || {};
    const wallet = chain ? chain.luvWei : serverHeld;
    const acc = big(d.accrued), held = big(d.heldWei);
    heldWei = wallet === null ? 0n : wallet;
    text('holdluv', wallet === null ? 'not read yet' : luv2(wallet));
    text('holdsub', wallet === null ? '' : [usd(wallet, market), chain ? 'Ethereum block ' + chain.block.toLocaleString('en-US') : 'the server’s reading'].filter(Boolean).join(' · '));
    text('accluv', luv2(acc)); text('accusd', usd(acc, market));
    const total = heldWei + acc + held;
    text('totluv', luv2(total));
    text('totsub', 'In your wallet plus COLLECTED' + (held > 0n ? ' plus what is on its way' : '') + '.' + (usd(total, market) ? ' ' + usd(total, market).replace(/^a/, 'A') + ' at the pair’s price.' : ''));
    const hr = $('row-held'); if (hr) hr.hidden = held === 0n; text('heldluv', luv2(held));
    const own = me && me.custody !== 'platform';
    text('chainline', chain
      ? 'Ethereum mainnet · block ' + chain.block.toLocaleString('en-US') + ' · read from the chain by this page'
        + (own && chain.ethWei !== null ? ' · ' + ethAmount(chain.ethWei) + ' ETH for gas at your key address' : '')
      : 'Ethereum could not be read just now. The balance shown is the server’s reading.');
    paintValue();
  }

  /** Who holds the key, said in one line at the top of the vault. */
  function paintKey() {
    const k = $('keyline'); if (!k || !me) return;
    const W = window.LUVWallet; const dev = !!(W && W.has() && W.address() && [me.ownerAddress, myWallet].filter(Boolean).some((a) => a.toLowerCase() === W.address().toLowerCase()));
    let state = 'yours'; let t;
    if (me.custody === 'platform') { state = 'ours'; t = 'The key: we hold an encrypted copy for you. Take it, and have ours shredded, under Security.'; }
    else if (dev) { state = W.unlocked() ? 'open' : 'yours'; t = 'The key: on this device, ' + (W.unlocked() ? 'unlocked for a few minutes.' : 'locked under your passphrase.') + ' Nobody else holds it.'; }
    else if (me.custody === 'external') t = 'The key: in your own wallet. We never see it.';
    else if (me.custody === 'participant') t = 'The key: yours alone. Our copy was shredded.';
    else t = 'The key: yours alone, made on your own device. It is not on this device now.';
    k.dataset.key = state; text('keytext', t);
  }
  document.addEventListener('luvwallet:state', paintKey);
  /** The participant's own LUV (COLLECTED + in the wallet) at each minute's measured mid price. Display only: floats are fine for a line. */
  function paintValue() {
    const c = $('valchart'); if (!c || !drip) return;
    const mine = Number((big(drip.accrued) + big(drip.heldWei) + heldWei) / WEI);
    // three figures that mean something, never in exponent form: $1.23 · $0.0123 · $0.000000460
    const money = (v) => (v >= 1 ? '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v > 0 ? '$' + v.toFixed(Math.min(18, 2 - Math.floor(Math.log10(v)))) : '$0');
    const now = market && market.priceUsd ? mine * market.priceUsd : null;
    text('valnow', now === null ? '…' : mine === 0 ? 'priceless' : money(now));
    const pts = history ? history.filter((p) => p && p[1] > 0) : [];
    const w = c.clientWidth || 600, h = 72, r = window.devicePixelRatio || 1;
    c.width = Math.round(w * r); c.height = Math.round(h * r);
    const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    if (pts.length < 2) return;
    const ys = pts.map((p) => p[1]); const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || hi || 1;
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0];
    const X = (t) => 2 + (w - 4) * (t - t0) / (t1 - t0 || 1), Y = (v) => h - 6 - (h - 12) * (v - lo) / span;
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
    g.lineWidth = 2; g.strokeStyle = '#f5d689'; g.lineJoin = 'round'; g.stroke();
    g.lineTo(X(t1), h); g.lineTo(X(t0), h); g.closePath();
    const fill = g.createLinearGradient(0, 0, 0, h); fill.addColorStop(0, 'rgba(227,178,95,.28)'); fill.addColorStop(1, 'rgba(227,178,95,0)'); g.fillStyle = fill; g.fill();
    g.beginPath(); g.arc(X(t1), Y(ys[ys.length - 1]), 3.5, 0, 6.2832); g.fillStyle = '#0ecb81'; g.fill();
    const chg = (ys[ys.length - 1] / ys[0] - 1) * 100; const el = $('valchg');
    if (el) { el.className = 'vd ' + (chg > 0 ? 'up' : chg < 0 ? 'down' : ''); el.textContent = (chg > 0 ? '+' : '') + chg.toFixed(2) + '% in ' + Math.round((t1 - t0) / 3600000) + ' h'; }
  }
  window.addEventListener('resize', paintValue);
  // The LUVwallet agreement: on by default, the holder's own to switch. Kept on this device; it gates nothing.
  (function () {
    const box = $('agree'); if (!box) return; const KEY = 'luv.agreement.v1';
    const say = () => text('agreemsg', box.checked ? 'On. Kept on this device.' : 'Off on this device. Nothing changes in your wallet: it is still yours.');
    try { if (localStorage.getItem(KEY) === 'off') box.checked = false; } catch (e) { /* storage off */ }
    say();
    box.addEventListener('change', () => { try { localStorage.setItem(KEY, box.checked ? 'on' : 'off'); } catch (e) { /* storage off */ } say(); });
  })();
  // TAKE IT · OWN IT · USE IT · SHARE IT: each word opens the place where it is done
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
    const tab = $(b.dataset.goto); if (tab) tab.click();
    const to = $(b.dataset.focus); if (!to || to.hidden) { if (tab) tab.scrollIntoView({ block: 'start' }); return; }
    if (!to.matches('button,a,input')) to.tabIndex = -1;
    to.scrollIntoView({ block: 'center' }); to.focus({ preventScroll: true });
  }));

  // ── the LUVdrip ────────────────────────────────────────────────────────────
  let meter = null;
  let drip = null; let homeGas = null; let market = null;
  let redeemKey = null;          // the chain chosen for a redeem; null is the home chain
  const gasBy = {};              // gas on a chosen chain other than home, by chain key
  let busy = false;

  const REDEEM_WHY = {
    not_open: 'Redeeming to your wallet isn’t open yet. Your balance keeps growing and is saved until it is.',
    unfunded: 'The reward pool is being refilled. Your balance is saved; try again later.',
    budget_spent: 'Today’s redeem limit has been reached. It resets at 00:00 UTC.',
    unknown: 'The Ethereum network can’t be reached right now, so redeeming is unavailable for the moment.',
  };
  const ACTION_ERR = {
    nothing_to_collect: 'Nothing to COLLECT yet. Give it a moment.',
    drip_paused: 'The LUVdrip is paused. Your balance is saved.',
    nothing_to_redeem: 'There isn’t enough to redeem yet.',
    no_drip: 'Sign in with Google or GitHub to start the drip.',
    chain_not_open: 'Redeeming on that chain is not open yet. Choose another chain.',
    redeem_live_elsewhere: 'A redeem for this LUV is already waiting on another chain. Send it there, or wait for it to expire: the LUV then returns to COLLECTED.',
    redeem_not_open: REDEEM_WHY.not_open, unfunded: REDEEM_WHY.unfunded, budget_spent: REDEEM_WHY.budget_spent,
    gas_too_high: 'Network fees are high right now, so we’re not sending. Try again later.',
    relayer_empty: 'Redeeming with the gas paid for you is paused while we top it up. Try again later.',
    sponsor_off: 'Paying the gas for you is off right now.', no_relayer: 'Paying the gas for you is off right now.',
    redeem_pending: 'Sent, and waiting for Ethereum to confirm. This page updates when it does.',
    wallet_shared: 'This wallet already belongs to another sign-in’s drip.',
    no_wallet: 'Your wallet isn’t ready yet. Reload in a minute.',
  };
  const why = (e) => ACTION_ERR[e && e.error] || (e && e.status === 429 ? 'Too many tries. Wait a few minutes.' : 'That didn’t go through. Your balance is saved; try again.');

  function setAction(id, label, fn, disabled, kind) {
    const b = $(id); if (!b) return;
    b.hidden = !label;
    b.classList.toggle('is-collect', kind === 'collect' || kind === 'collected');
    b.classList.toggle('is-collected', kind === 'collected');
    if (!label) { b.onclick = null; return; }
    if (b.textContent !== label) b.textContent = label;
    b.disabled = !!disabled || busy;
    b.onclick = fn || null;
  }
  // COLLECT follows the meter: the same whole number of wei, shown to the same two places.
  let liveCollect = null;            // { id, text(wei) → label, min } while a COLLECT button shows an amount
  let collectedAt = 0;               // the button turns candle green for a while after a collection
  const liveWei = () => (meter && meter.shownWei !== undefined ? meter.shownWei : big(drip && drip.collectable));
  const collectKind = () => (Date.now() - collectedAt < 12000 ? 'collected' : 'collect');
  let canCollectNow = false; let measuredAt = 0;
  function tickCollect() {
    const w0 = liveWei();
    text('dripluv', luv2(w0));
    const cb = $('collectbtn2'); if (cb && !busy) cb.disabled = !canCollectNow || w0 < WEI;
    if (Date.now() - measuredAt > 200) { measuredAt = Date.now(); paintMeasure(); }
    const c = liveCollect; if (!c) return;
    const b = $(c.id); if (!b || b.hidden) return;
    const w = liveWei(), label = c.text(w);
    if (b.textContent !== label) b.textContent = label;
    if (!busy) b.disabled = w < c.min;
    const kind = collectKind(); b.classList.toggle('is-collected', kind === 'collected');
  }

  /** Choose the one main action, and say plainly when something isn't available. */
  function paintDrip() {
    const d = drip; if (!d) return;
    const panel = $('droppanel');
    const accrued = big(d.accrued); const dripping = d.eligible && d.drips !== false;
    const collectable = big(d.collectable);
    // The chain this redeem would land on: the one chosen below, when it is open; else the home chain.
    const chainList = d.redeemChains || [];
    const homeChain = chainList.find((c) => c.home) || d.redeemChain || { key: 'ethereum', name: 'Ethereum', gasCoin: 'ETH', chainId: 1, home: true, market: true };
    const picked = chainList.find((c) => c.key === redeemKey && c.enabled && !c.home) || null;
    const rc = picked || homeChain;
    const onChain = picked ? (d.redeemOn || []).find((o) => o.key === picked.key) || {} : null;
    const ownFee = !picked && window.LUVRide ? window.LUVRide.fee(homeGas, d) : null;
    const gas = picked ? (gasBy[picked.key] || null) : ownFee ? { ...homeGas, ...ownFee } : homeGas;     // this chain's gas, in its own coin
    const redeemState = picked ? (onChain.state || 'unknown') : d.redeemState;
    const ready = redeemState === 'ready';                                  // enough for the project to pay the gas
    const selfReady = (picked ? onChain.selfState : (d.selfRedeemState || d.redeemState)) === 'ready';   // paying your own gas: any time, from one LUV
    const free = !!(gas && gas.sponsorActive);
    const canPay = !!eth();

    paintVault();
    const held = $('accheld');
    if (held) { held.hidden = big(d.heldWei) === 0n; held.textContent = luv(d.heldWei) + ' LUV is in a redeem that hasn’t confirmed yet. If it is never sent, it returns to your balance.'; }

    const mount = $('luvdripmeter');
    mount.hidden = !dripping;
    if (dripping) {
      if (!meter && window.DVLuvDrip) { meter = new window.DVLuvDrip.Drip({ mount, dp }); meter.onTick = tickCollect; meter.onDp = setDp; meter.start(); }
      if (meter) meter.sync(d);
    } else if (meter) { meter.stop(); meter = null; mount.replaceChildren(); }

    // a window is a day, or a week for a loyal participant; the server says which
    const week = Number(d.windowDays) > 1;
    const windowLuv = Number(d.windowLuv || d.dailyLuv || 0).toLocaleString('en-US');
    const nextWhat = d.loyal ? 'the next week' : 'the next million';
    const restartWhat = week ? 'the ' + Math.round(Number(d.windowDays)) + ' days' : 'the 24 hours';
    let state; let note = '';
    if (!d.social) { state = 'wallet'; note = 'The daily drip needs a Google or GitHub sign-in. With MetaMask you can still earn by sharing.'; }
    else if (d.paused) { state = 'paused'; note = 'The LUVdrip is paused. Your balance is saved.'; }
    else if (!dripping) { state = 'none'; note = d.seasonOver ? 'The LUVdrip has ended. Your balance stays yours.' : 'No drip is running on this account. Signing in starts one. If you have another account with the same email, the drip runs there.'; }
    else if (d.seasonOver && d.full) { state = 'ended'; note = 'The LUVdrip has ended. Your balance stays yours.'; }
    else if (d.full) { state = 'full'; note = (week ? 'This week’s ' : 'Today’s ') + windowLuv + ' LUV is complete. COLLECT it to start the next.'; }
    else { state = 'flowing'; note = 'It keeps dripping when this page is closed.'; }
    if (d.seasonEndsAt && !d.seasonOver) note += ' The drip runs until ' + new Date(d.seasonEndsAt * 1000).toISOString().slice(0, 10) + '.';
    panel.dataset.view = state;
    text('dropmsg', note);

    // Redeeming: the project pays when it can; otherwise a connected wallet pays its own gas.
    // Who it is for is the participant's choice (luv.ride.js). Friends and riders are carried by the participant's own
    // transaction, so choosing them always means paying the gas oneself.
    const ride = window.LUVRide;
    if (ride) ride.paint({ drip: d, gas: homeGas, home: !picked, canPay, free: ready && free, selfReady, accrued });
    const plan = ride && !picked ? ride.plan() : null;
    const redeem = plan ? (selfReady && canPay && plan.ready ? redeemPlan : null) : ready && free ? redeemFree : selfReady && canPay ? redeemSelf : null;
    const redeemLabel = plan ? plan.label(luv(accrued)) : 'Redeem ' + luv(accrued) + ' LUV' + (redeem === redeemFree ? ', gas paid for you' : '');
    const selfPays = redeem === redeemSelf || redeem === redeemPlan;
    // REDEEM is possible at any time, and not recommended until the LUV received is worth far more than
    // the gas of the transaction. Both sides are measured here; "far more" is ten times.
    const FAR = 10;
    const worthUsd = market && market.oneTrillionUsd != null ? Number(accrued / WEI) / 1e12 * market.oneTrillionUsd : null;
    const gasUsd = gas && gas.redeemFeeUsd != null ? Number(gas.redeemFeeUsd) : null;
    const advised = worthUsd === null || gasUsd === null ? null : worthUsd >= gasUsd * FAR;
    // the balance at which a redeem returns ten times its gas, at today's price and today's fee
    const needLuv = advised === false && market.oneTrillionUsd > 0 ? gasUsd * FAR / market.oneTrillionUsd * 1e12 : null;
    const bigLuv = (n) => (n >= 1e12 ? (n / 1e12).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' trillion' : n >= 1e9 ? (n / 1e9).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' billion' : Math.ceil(n).toLocaleString('en-US'));
    const suitable = needLuv ? ' At today’s price and gas, a suitable balance to redeem is about ' + bigLuv(needLuv) + ' LUV (worth ten times the gas). Both move, so this figure moves.' : '';
    const dollars = (v) => (v >= 1 ? '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v > 0 ? '$' + v.toFixed(Math.min(18, 2 - Math.floor(Math.log10(v)))) : '$0');
    // Is redeeming there at all on this chain? 'not_open' is the backend's reading of the chain: no redeem
    // contract, or one that is paused or has another signer. The page does not promise what the chain cannot do.
    const railOpen = redeemState !== 'not_open';
    const openOn = {}; (d.redeemOn || []).forEach((o) => { openOn[o.key] = o.state !== 'not_open'; });
    if (!railOpen) text('redeemadvice', 'REDEEM is not open yet' + (picked ? ' on ' + rc.name : '') + ': the contract that pays it out is not in place. COLLECT keeps banking your LUV, and the balance is kept until it opens. When it does, a redeem carries no LUV transfer fee and needs the gas of the chain it lands on.');
    else text('redeemadvice', 'REDEEM is free of the LUV transfer fee: every LUV you redeem arrives. It still needs the gas of the chain it is redeemed on, which is ' + rc.gasCoin + ' on ' + rc.name + '. So REDEEM is possible at any time, and not recommended until the LUV you receive is worth far more than that gas.'
      + (advised === null ? '' : ' Now: COLLECTED is worth about ' + dollars(worthUsd) + ' and the ' + rc.name + ' gas is about ' + dollars(gasUsd) + (selfPays || !free ? '' : ', paid for you this time')
        + (advised ? '. It is worth it now.' : '. Not yet: keep collecting.' + suitable))
      + (picked ? ' On ' + rc.name + ' the LUV lands at your key address' + (onChain.recipient ? ' ' + onChain.recipient : '') + ', and this page shows Ethereum balances only.'
        + (rc.market ? '' : ' There is no market for LUV on ' + rc.name + ' yet, so it cannot be traded there today.') : ''));
    paintChains(chainList, rc, openOn);
    const adv = $('redeemadvice'); if (adv) adv.dataset.advised = !railOpen || advised === null ? '' : advised ? 'yes' : 'no';
    let reason = '';
    if (plan) reason = plan.why;
    else if (selfReady && !redeem) reason = 'To redeem now you pay the gas yourself: open this page in a browser with an Ethereum wallet.' + (redeemState === 'below_minimum' ? ' We pay the gas from ' + luv(d.minRedeemWei) + ' LUV.' : '');
    else if (selfPays) reason = 'You pay the ' + rc.name + ' gas' + (gas && gas.redeemFeeEth ? ', about ' + Number(gas.redeemFeeEth).toFixed(6) + ' ' + rc.gasCoin + (gas.redeemFeeUsd != null ? ' ($' + gas.redeemFeeUsd.toFixed(2) + ')' : '') : '') + '.';
    else if (redeemState === 'below_minimum' && !selfReady) reason = 'You can redeem to your wallet from one LUV.';
    else reason = REDEEM_WHY[redeemState] || '';

    // Collecting comes first when the day is complete (nothing drips until it is pressed).
    const canCollect = dripping && !d.paused && !d.seasonOver;
    liveCollect = null;
    const amountLabel = (w) => 'COLLECT ' + luv2(w) + ' LUV';
    if (state === 'full') {
      setAction('dripmain', 'COLLECT ' + luv2(collectable) + ' LUV and start ' + nextWhat, collect, false, collectKind());
      setAction('dripsecond', redeem ? redeemLabel : '', redeem);
    } else if (redeem && advised === false && canCollect) {
      // not worth the gas yet: COLLECT leads, and REDEEM stays one press away, the participant's call
      const now2 = liveWei();
      setAction('dripmain', amountLabel(now2), collect, now2 < WEI, collectKind());
      liveCollect = { id: 'dripmain', min: WEI, text: amountLabel };
      setAction('dripsecond', redeemLabel + ' now (not recommended yet)', redeem);
    } else if (redeem) {
      setAction('dripmain', redeemLabel, redeem);
      const now2 = liveWei();
      setAction('dripsecond', canCollect && now2 >= WEI ? amountLabel(now2) + ' now and restart ' + restartWhat : '', collect, false, collectKind());
      if (canCollect && now2 >= WEI) liveCollect = { id: 'dripsecond', min: WEI, text: (w) => amountLabel(w) + ' now and restart ' + restartWhat };
    } else if (canCollect) {
      const now2 = liveWei();
      setAction('dripmain', amountLabel(now2), collect, now2 < WEI, collectKind());
      liveCollect = { id: 'dripmain', min: WEI, text: amountLabel };
      setAction('dripsecond', '');
    } else if ((state === 'wallet' || (state === 'none' && !d.seasonOver)) && social.length) {
      const p = social[0];
      setAction('dripmain', (state === 'wallet' ? 'Sign in with ' : 'Sign in again with ') + (PROVIDER_LABEL[p] || p), () => { location.href = '/auth/' + (social.includes(myProvider) ? myProvider : p); });
      setAction('dripsecond', '');
    } else {
      setAction('dripmain', ready ? 'Redeem' : 'Redeeming isn’t available', null, true);
      setAction('dripsecond', '');
    }
    text('dripreason', reason);
    announce(note);

    // the vault's own rows carry the same two acts, beside the figures they act on
    canCollectNow = canCollect;
    const rb = $('redeembtn2'); if (rb) { rb.disabled = !redeem || busy; rb.onclick = redeem; rb.textContent = 'Redeem'; rb.title = redeem ? (advised === false ? 'Possible now. Not recommended until the LUV is worth far more than the gas.' : '') : reason; }
    const cb = $('collectbtn2'); if (cb) { cb.disabled = !canCollect || liveWei() < WEI || busy; cb.onclick = collect; }
    const rowd = $('row-drip'); if (rowd) rowd.hidden = !dripping;
    text('dripsub', dripping ? 'of ' + windowLuv + ' LUV ' + (week ? 'this week' : 'today') : '');
    if (!dripping) text('dripluv', luv2(0n));
    paintLoyalty();
  }

  /** LOYALTY: how far the drip has paid toward the mark, or since when the participant is loyal. */
  function paintLoyalty() {
    const d = drip; const line = $('loyalline'); if (!line || !d) return;
    const need = d.loyaltyNeedWei ? big(d.loyaltyNeedWei) : 0n;
    if (!d.loyal && (!need || !d.eligible || d.drips === false)) { line.hidden = true; return; }
    line.hidden = false; line.classList.toggle('is-loyal', !!d.loyal);
    const bar = $('loyalbar');
    if (d.loyal) {
      text('loyaltext', 'You are LOYAL' + (d.loyalAt ? ' since ' + new Date(d.loyalAt * 1000).toISOString().slice(0, 10) : '') + '. Your LUVdrip runs ' + (d.loyaltyWindowDays || 7) + ' days at a time: one COLLECT a week keeps it flowing.'
        + (big(d.loyaltyWei) > 0n ? ' The LOYALTY reward of ' + luv(d.loyaltyWei) + ' LUV is in COLLECTED.' : ''));
      if (bar) bar.style.width = '100%';
      return;
    }
    const got = big(d.drippedWei) > need ? need : big(d.drippedWei);
    text('loyaltext', luv(got) + ' of ' + luv(need) + ' LUV dripped to you so far. COLLECT at ' + luv(need) + ' and you receive the LOYALTY reward'
      + (d.loyaltyBonusWei && big(d.loyaltyBonusWei) > 0n ? ' of ' + luv(d.loyaltyBonusWei) + ' LUV' : '') + ', and your LUVdrip runs ' + (d.loyaltyWindowDays || 7) + ' days at a time.');
    if (bar) bar.style.width = (Number(got * 10000n / need) / 100).toFixed(2) + '%';
  }

  /** The measure, in depth: every figure a whole number of wei, shown to all 18 places. */
  const f18 = (wei) => { const w = big(wei); return (w / WEI).toLocaleString('en-US') + '.' + (w % WEI).toString().padStart(18, '0'); };
  const gcd = (a, b) => { while (b) { [a, b] = [b, a % b]; } return a; };
  const frac = (n, dnm) => { n = big(n); if (n === 0n) return 'nothing'; const g = gcd(n, dnm); return (n / g) + '/' + (dnm / g) + ' of a wei'; };
  const hms = (ms) => new Date(ms).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');
  let measureRows = null;
  function paintMeasure() {
    const box = $('dripmeasure'), det = $('dripdepth'); if (!box || !det || !det.open || !meter) return;
    const m = meter.measure();
    const rows = [
      ['One day, in seconds', '24 h × 60 min × 60 s = 86,400 s = 86,400,000 ms'],
      ['One day’s LUV', f18(m.capWei) + ' LUV'],
      ['LUV per second', f18(m.perSecondWei) + ' LUV, and ' + frac(m.perSecondRem, 86400n) + ' more (day ÷ 86,400)'],
      ['LUV per millisecond', f18(m.perMsWei) + ' LUV, and ' + frac(m.perMsRem, 86400000n) + ' more'],
      ['One LUV lands every', (Number(86400000n * WEI * 1000n / big(m.capWei || 1)) / 1000).toLocaleString('en-US') + ' ms'],
      ['This window', (m.windowMs / 86400000) + (m.windowMs === 86400000 ? ' day' : ' days') + ', holding ' + f18(m.windowCapWei) + ' LUV'],
      ['Began', m.startMs ? hms(m.startMs) : 'not started'],
      ['Completes', m.endMs ? hms(m.endMs) : 'not started'],
      ['The ledger’s last reading', m.ledgerWei === null ? 'counted from the window’s start' : big(m.ledgerWei).toLocaleString('en-US') + ' wei, ' + (m.sinceMs / 1000).toFixed(1) + ' s ago'],
      ['Now, in wei', big(m.liveWei).toLocaleString('en-US')],
      ['Now, in LUV', f18(m.liveWei)],
    ];
    if (!measureRows || measureRows.length !== rows.length) {
      measureRows = rows.map(([k]) => { const div = make('div'); const dd = make('dd', 'mono'); div.append(make('dt', '', k), dd); return dd; });
      box.replaceChildren(...measureRows.map((dd) => dd.parentNode));
    }
    rows.forEach(([, v], i) => { if (measureRows[i].textContent !== v) measureRows[i].textContent = v; });
  }
  on('dripdepth', 'toggle', paintMeasure);

  function say(t, good) { const m = $('redeemmsg'); if (m) { m.className = 'taskmsg' + (good ? ' ok' : ''); m.textContent = t; } }
  function sayTx(t, hash, c) {
    say(t + ' ', true);
    if (!hash) return;
    const base = c ? c.explorer : cfg.explorer;
    if (!base) { $('redeemmsg').append(make('span', 'mono', 'Transaction ' + hash)); return; }
    const a = make('a', '', 'View the transaction'); a.href = base + '/tx/' + hash; a.target = '_blank'; a.rel = 'noopener';
    $('redeemmsg').append(a);
  }
  /** Run one action at a time; the buttons come back whatever happens. */
  async function act(label, fn) {
    if (busy) return;
    busy = true; paintDrip(); say(label);
    try { await fn(); } catch (e) {
      if (e && e.status === 401) { busy = false; sessionEnded(); return; }
      say(String(e && e.code) === '4001' ? 'Cancelled. Your balance is unchanged.'
        : /insufficient funds/i.test(String(e && e.message)) ? 'That wallet doesn’t have enough ETH for the gas.' : why(e));
    } finally { busy = false; }
    await refresh();
  }

  function collect() {
    return act('COLLECTING…', async () => {
      const r = await post('/airdrop/drip/collect');
      collectedAt = Date.now(); express('x-drop');
      say('COLLECTED ' + luv2(r.collected) + ' LUV.' + (r.restarted ? (r.windowDays > 1 ? ' The next ' + r.windowDays + ' days have started.' : ' The next million has started.') : '')
        + (r.loyaltyAwarded ? ' LOYALTY: ' + luv(r.loyaltyAwarded) + ' LUV more is in COLLECTED, and your LUVdrip now runs a week at a time. Thanks a million.' : ''), true);
      if (r.loyaltyAwarded) express('x-share');
    });
  }
  // ── the chain a redeem lands on ────────────────────────────────────────────
  // The registry (GET /airdrop/drip → redeemChains) says which chains exist and which are open.
  // An open one can be chosen; a closed one is shown, and cannot be pressed.
  function chosenChain() {
    const list = (drip && drip.redeemChains) || [];
    return list.find((c) => c.key === redeemKey && c.enabled && !c.home) || null;
  }
  function chooseChain(c) {
    redeemKey = c.home ? null : c.key;
    paintDrip();
    if (redeemKey && !gasBy[redeemKey]) j('/airdrop/gas?chain=' + redeemKey).then((g) => { gasBy[c.key] = g; paintDrip(); }).catch(() => {});
  }
  function paintChains(list, current, openOn) {
    const live = (c) => c.enabled && (openOn || {})[c.key] !== false;   // configured, and the chain says it can pay
    const box = $('redeemchains'); if (!box) return;
    const sig = list.map((c) => c.key + (c.enabled ? 1 : 0) + (live(c) ? 1 : 0)).join() + '|' + current.key;
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig; box.textContent = '';
    box.hidden = list.length < 2;
    if (box.hidden) return;
    box.append(make('span', 'rc-label', 'Redeem on'));
    list.forEach((c) => {
      const b = make('button', 'rc-chain', c.name);
      b.type = 'button'; b.disabled = !c.enabled;
      b.setAttribute('aria-pressed', c.key === current.key ? 'true' : 'false');
      b.append(make('small', '', live(c) ? 'gas in ' + c.gasCoin : 'not open yet'));
      b.title = live(c) ? 'Redeem on ' + c.name + '. Gas is paid in ' + c.gasCoin + '.' : 'Redeem on ' + c.name + ' is not open yet.';
      if (c.enabled) b.addEventListener('click', () => chooseChain(c));
      box.append(b);
    });
  }
  // Put the wallet on the chosen chain: switch to it, and offer it to the wallet when it is not known there.
  async function ensureChainFor(c) {
    if (!eth()) return false;
    const want = '0x' + Number(c.chainId).toString(16);
    const on = async () => String(await eth().request({ method: 'eth_chainId' })).toLowerCase() === want;
    try {
      if (await on()) return true;
      await eth().request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] });
      return on();
    } catch (e) {
      if (!(e && (e.code === 4902 || /unrecognized|not been added|unknown chain/i.test(String(e.message)))) || !c.walletRpc) return false;
      try {
        await eth().request({ method: 'wallet_addEthereumChain', params: [{
          chainId: want, chainName: c.name, rpcUrls: [c.walletRpc],
          nativeCurrency: { name: c.gasCoin, symbol: c.gasCoin, decimals: 18 },
          blockExplorerUrls: c.explorer ? [c.explorer] : [],
        }] });
        return on();
      } catch (e2) { return false; }
    }
  }
  // "I accept LUV from redemption": on by default, beside the REDEEM button. A redeem is sent only while it is on.
  function accepts() {
    const a = $('redeemaccept'); if (!a || a.checked) return true;
    say('Turn on “I accept LUV from redemption” to redeem.'); try { a.focus(); } catch (e) { /* not focusable */ }
    return false;
  }
  function redeemFree() {
    if (!accepts()) return;
    return act('Sending your LUV. This can take a minute…', async () => {
      const c = chosenChain();
      const r = await post('/airdrop/redeem', c ? { chain: c.key } : {});
      if (r.error) { say(why(r)); return; } // sent, not confirmed yet
      sayTx(luv(r.redeemed) + (c ? ' LUV is at ' + (r.recipient || 'your key address') + ' on ' + c.name + '.' : ' LUV is in your wallet.'), r.txHash, c);
    });
  }
  function redeemSelf() {
    if (!accepts()) return;
    return act('Open your Ethereum wallet to confirm…', async () => {
      const c = chosenChain();
      const [from] = await eth().request({ method: 'eth_requestAccounts' });
      if (!(c ? await ensureChainFor(c) : await ensureChain())) { say('Switch your wallet to ' + (c ? c.name : 'Ethereum mainnet') + ', then try again.'); return; }
      const v = await post('/airdrop/drip/voucher', c ? { chain: c.key } : {});
      // the voucher is signed for one chain: never send it from a wallet that is on another
      const cur = await eth().request({ method: 'eth_chainId' });
      if (Number(cur) !== Number(v.chainId)) { say('Your wallet is on another network. Switch to ' + (c ? c.name : 'Ethereum mainnet') + ' and press Redeem again.'); return; }
      say('Confirm in your wallet. You pay the gas in ' + (c ? c.gasCoin : 'ETH') + '; the LUV goes to ' + (c ? v.voucher.recipient + ' on ' + c.name : 'your LUVwallet') + '.');
      const hash = await eth().request({ method: 'eth_sendTransaction', params: [{ from, to: v.to, data: v.data }] });
      sayTx(luv(v.amount) + ' LUV is on its way' + (c ? ' on ' + c.name : ' to your wallet') + '.', hash, c);
    });
  }

  /** A redeem for friends, for a circle, or with riders: the participant's own transaction, and its exact gas said first. */
  function redeemPlan() {
    if (!accepts()) return;
    return act('Open your Ethereum wallet to confirm…', async () => {
      const [from] = await eth().request({ method: 'eth_requestAccounts' });
      if (!(await ensureChain())) { say('Switch your wallet to Ethereum mainnet, then try again.'); return; }
      const sent = await window.LUVRide.send({ from, eth: eth(), post, say, chainId: cfg.chainId });
      if (sent) sayTx(sent.text, sent.hash);
    });
  }
  window.LUVRideHost = { repaint: () => paintDrip(), post, say: (t, good) => say(t, good), eth, ensureChain, sayTx };

  // ── keeping it current ─────────────────────────────────────────────────────
  const EVERY = 60000;
  let timer = null; let tries = 0; let lastOk = null; let inFlight = null; let live = false;
  function stopRefreshing() { live = false; clearTimeout(timer); timer = null; }
  function next(ms) { clearTimeout(timer); if (live) timer = setTimeout(refresh, ms); }

  function refresh() {
    if (!inFlight) inFlight = pull().finally(() => { inFlight = null; });
    return inFlight;
  }
  async function pull() {
    if (!live) return;
    try {
      const d = await j('/airdrop/drip');
      d.receivedAt = Date.now(); drip = d; tries = 0; lastOk = new Date();
      conn('on', 'Connected');
    } catch (e) {
      if (e.status === 401) { sessionEnded(); return; }
      tries += 1;
      conn('bad', 'Reconnecting');
      const at = lastOk ? 'Last updated ' + lastOk.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.' : '';
      text('dropmsg', 'Can’t reach the LUV server. ' + (at || 'Your balance is saved there.') + ' Trying again…');
      if (!drip) { $('droppanel').dataset.view = 'loading'; setAction('dripmain', 'Waiting for connection', null, true); }
      next(Math.min(60000, 2000 * 2 ** Math.min(tries - 1, 5)));
      return;
    }
    // Prices, gas and the on-chain balance are extras: the drip shows without them.
    paintDrip();
    const [g, m, s, hy] = await Promise.allSettled([j('/airdrop/gas'), j('/market.json'), j('/airdrop/status'), history ? Promise.resolve({ points: history }) : j('/market-history.json')]);
    if (hy.status === 'fulfilled' && Array.isArray(hy.value.points)) history = hy.value.points;
    homeGas = g.status === 'fulfilled' ? g.value : null;
    if (redeemKey) { try { gasBy[redeemKey] = await j('/airdrop/gas?chain=' + redeemKey); } catch (e) { delete gasBy[redeemKey]; } }
    if (m.status === 'fulfilled') market = m.value;
    if (s.status === 'fulfilled' && s.value.luvBalance !== null) serverHeld = big(s.value.luvBalance);
    await readChain();
    if (live) { paintDrip(); next(EVERY); }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer); else if (live) refresh();
  });
  window.addEventListener('online', () => { if (live) refresh(); });

  // ── sharing ────────────────────────────────────────────────────────────────
  const SUB_CHIP = { queued: 'In review', approved: 'In review', credited: 'Added to your balance', paid: 'Paid', failed: 'In review', rejected: 'Not accepted', accrued: 'Added to your balance', migrated: 'Added to your balance' };
  const SUBMIT_ERR = {
    login_required_today: 'Shares count on days you sign in. Sign out, sign in again, then send it.',
    already_submitted: 'That post has already been sent. Each post counts once.',
    bad_proof_url: 'Paste the full https:// link to your post.',
    inactive_action: 'This reward is paused right now.',
    daily_total: 'You’ve sent all of today’s shares. The count resets at 00:00 UTC.',
    daily_limit: 'You’ve reached today’s limit for this one. It resets at 00:00 UTC.',
  };
  const TASK = {
    tweet: ['Post on 𝕏', 'Link to your 𝕏 post'],
    post: ['Post anywhere else', 'Link to your post'],
    interaction: ['Reply, repost or star', 'Link to it'],
  };
  const span = (s) => (s >= 3600 ? Math.round(s / 360) / 10 + ' h' : s >= 60 ? Math.ceil(s / 60) + ' min' : s + ' s');
  const today = () => new Date().toISOString().slice(0, 10);

  function renderSubs(subs) {
    const box = $('mysubs'); if (!box) return;
    if (!subs.length) { box.replaceChildren(make('p', 'taskmsg', 'None yet.')); return; }
    box.replaceChildren(...subs.filter((s) => s.proof_url && /^https?:/.test(s.proof_url)).map((s) => {
      const row = make('div', 'sub');
      const a = make('a', '', (TASK[s.action] || [s.action])[0]); a.href = s.proof_url; a.target = '_blank'; a.rel = 'noopener nofollow';
      row.append(a, make('span', 'chip ' + s.status, SUB_CHIP[s.status] || s.status));
      if (s.status === 'credited' || s.status === 'paid') row.append(make('span', '', luv(s.amount) + ' LUV'));
      if (s.status === 'rejected' && s.error) row.append(make('span', 'muted', s.error));
      return row;
    }));
  }

  async function loadTasks() {
    const list = $('tasklist'); if (!list) return;
    let reg; let mine;
    try { [reg, mine] = await Promise.all([j('/airdrop/actions'), j('/airdrop/actions/mine')]); } catch (e) {
      if (e.status === 401) { sessionEnded(); return; }
      const again = make('button', 'btn', 'Try again'); again.type = 'button'; again.addEventListener('click', loadTasks);
      list.replaceChildren(make('p', 'taskmsg', 'Couldn’t load the share rewards.'), again);
      return;
    }
    const subs = mine.submissions || [];
    renderSubs(subs);
    const total = reg.dailyTotal || 0; const line = $('sharetotal');
    const used = subs.filter((s) => s.status !== 'rejected' && !['welcome', 'return'].includes(s.action) && String(s.created_at).slice(0, 10) === today()).length;
    if (line) { line.hidden = !total; line.textContent = used + ' of ' + total + ' shares sent today.'; }
    const tasks = (reg.actions || []).filter((a) => a.active && !a.oneTime && a.name !== 'return');
    // the headline is the real figure: the day's shares at the best award that can be paid
    const best = tasks.filter((a) => !a.held).reduce((m, a) => (big(a.reward) > m ? big(a.reward) : m), 0n);
    const day = best * BigInt(total) / WEI;
    if (day > 0n && !tasks.some((a) => a.held)) text('sharehead', 'Earn ' + (day === 10n ** 12n ? '1 trillion' : day.toLocaleString('en-US')) + ' LUV a day');
    if (!tasks.length) { list.replaceChildren(make('p', 'taskmsg', 'No share rewards are open right now.')); return; }
    list.replaceChildren(...tasks.map((a) => {
      const [title, prompt] = TASK[a.name] || [a.name, 'Link to it'];
      const sent = subs.filter((s) => s.action === a.name && s.status !== 'rejected' && String(s.created_at).slice(0, 10) === today()).length;
      const card = make('form', 'task'); card.dataset.task = a.name;
      const head = make('div', 'taskhead');
      head.append(make('span', 'name', title), make('span', 'reward', a.held ? 'Amount being set' : luv(a.reward) + ' LUV'));
      const limits = [a.dailyLimit ? sent + ' of ' + a.dailyLimit + ' today' : '', a.cooldown ? span(a.cooldown) + ' between shares' : ''].filter(Boolean).join(' · ');
      if (limits) head.append(make('span', 'lim', limits));
      const row = make('div', 'taskform');
      const input = make('input'); input.type = 'url'; input.required = true; input.placeholder = 'https://…'; input.setAttribute('aria-label', prompt);
      const btn = make('button', 'btn', 'Send for review'); btn.type = 'submit';
      const msg = make('p', 'taskmsg'); msg.setAttribute('role', 'status');
      card.addEventListener('submit', async (e) => {
        e.preventDefault();
        btn.disabled = true; msg.className = 'taskmsg'; msg.textContent = 'Sending…';
        try {
          await post('/airdrop/actions/submit', { action: a.name, proofUrl: input.value.trim() });
          input.value = ''; msg.className = 'taskmsg ok'; msg.textContent = 'Shared. Sharing is caring: the reward joins COLLECTED once it’s approved.'; express('x-share');
          renderSubs((await j('/airdrop/actions/mine')).submissions || []);
        } catch (err) {
          if (err.status === 401) { sessionEnded(); return; }
          msg.textContent = err.error === 'cooldown' ? 'You can send the next one in ' + span(err.body.retryAfter) + '.'
            : SUBMIT_ERR[err.error] || (err.status === 429 ? 'Too many tries. Wait a few minutes.' : 'That didn’t go through. Try again.');
        }
        btn.disabled = false;
      });
      row.append(input, btn); card.append(head, row, msg);
      return card;
    }));
  }
  function openTask(name) {
    const box = $('tasklist'); if (!box) return;
    const el = box.querySelector('.task[data-task="' + name + '"]') || box.querySelector('.task');
    if (!el) return;
    box.querySelectorAll('.task.hot').forEach((t) => t.classList.remove('hot'));
    el.classList.add('hot');
    const input = el.querySelector('input'); if (input) input.focus();
  }
  document.querySelectorAll('[data-share-task]').forEach((a) => a.addEventListener('click', () => setTimeout(() => openTask(a.dataset.shareTask), 600)));
  if (navigator.share && $('share-native')) {
    $('share-native').hidden = false;
    on('share-native', 'click', async () => {
      try { await navigator.share({ title: 'SHAMBA LUV', text: 'LUV is priceless ❤ 1 LUV == 1 LUV — a million LUV a day just for logging in. HOLD LUV to watch LUV grow @shambaluv #SHAMBALUV', url: 'https://luv.pythai.net' }); openTask('post'); } catch (e) { /* dismissed */ }
    });
  }

  // ── tabs ───────────────────────────────────────────────────────────────────
  const tabs = Array.from(document.querySelectorAll('.ww-tabs [role=tab]'));
  let tasksLoaded = false;
  function pick(tab, focus) {
    for (const t of tabs) {
      const mine = t === tab;
      t.setAttribute('aria-selected', String(mine)); t.tabIndex = mine ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !mine;
    }
    if (focus) tab.focus();
    if (tab.id === 'tab-share' && !tasksLoaded) { tasksLoaded = true; loadTasks(); }
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t));
    t.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); pick(tabs[(to + tabs.length) % tabs.length], true);
    });
  });

  // ── the session ────────────────────────────────────────────────────────────
  async function loadSession(attempt) {
    try { me = await j('/auth/me'); } catch (e) {
      if (e.status === 401) {
        signedOut(new URLSearchParams(location.search).get('error') === 'auth' ? 'That sign-in didn’t complete. Try again.' : '');
        return;
      }
      // Not an answer, so don't claim to be signed out: say so and try again.
      conn('bad', 'Reconnecting');
      setTimeout(() => loadSession((attempt || 0) + 1), Math.min(30000, 2000 * 2 ** Math.min(attempt || 0, 4)));
      return;
    }
    myProvider = me.provider || null; myWallet = me.walletAddress || null;
    overlordLink();
    ['accluv', 'holdluv', 'totluv', 'dripluv'].forEach((id) => {
      const el = $(id); if (!el || el.dataset.dpReady) return; el.dataset.dpReady = '1';
      el.title = 'Press to change the decimal places shown';
      el.addEventListener('click', nextDp); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nextDp(); } });
    });
    paintKey(); paintVault();
    view('in');
    text('youprovider', PROVIDER_LABEL[me.provider] || me.provider || 'your account');
    text('youwallet', myWallet || 'being created…');
    text('addrshort', myWallet ? myWallet.slice(0, 6) + '…' + myWallet.slice(-4) : 'no address yet');
    if (myWallet) $('walletexplorer').href = cfg.explorer + '/address/' + myWallet;
    if (me.smartAccount && me.ownerAddress && me.ownerAddress !== me.smartAccount) {
      $('ownerline').hidden = false; text('ownerline', 'Owner key address: ' + me.ownerAddress);
    }
    const pk = $('pkrow'); if (pk && (me.custody === 'platform' || me.custody === 'participant')) pk.hidden = false;
    // links such as dapp.html#share open that tab
    const want = { '#share': 'tab-share', '#taskspanel': 'tab-share', '#security': 'tab-security', '#trade': 'tab-trade' }[location.hash];
    if (want) pick($(want));
    live = true;
    await refresh();
  }

  async function copy(btnId, idle) {
    if (!myWallet) return;
    try { await navigator.clipboard.writeText(myWallet); text(btnId, 'Copied'); } catch (e) { text(btnId, 'Copy blocked'); }
    setTimeout(() => text(btnId, idle), 1600);
  }
  on('copywallet', 'click', () => copy('copywallet', 'Copy address'));
  on('copyshort', 'click', () => copy('copyshortmsg', 'Copy'));
  on('logout', 'click', async () => {
    try { await post('/auth/logout'); } catch (e) { conn('bad', 'Sign-out failed'); return; }
    location.href = 'dapp.html';
  });

  // ── LUV wallet: Send / Receive (MetaMask-style) ─────────────────────────────
  const openW = (id) => { const m = $(id); if (m) m.classList.add('open'); };
  const closeW = (id) => { const m = $(id); if (m) m.classList.remove('open'); };
  ['recvmodal', 'sendmodal'].forEach((id) => on(id, 'click', (e) => { if (e.target === $(id)) closeW(id); }));
  on('recv-close', 'click', () => closeW('recvmodal'));
  on('send-close', 'click', () => closeW('sendmodal'));
  on('recvbtn', 'click', () => {
    const a = $('recv-addr'); if (a) a.textContent = myWallet || '(no wallet yet)';
    const ex = $('recv-explorer'); if (ex && myWallet) ex.href = (cfg.explorer || 'https://etherscan.io') + '/address/' + myWallet;
    openW('recvmodal');
  });
  on('recv-copy', 'click', async () => {
    if (!myWallet) return;
    try { await navigator.clipboard.writeText(myWallet); $('recv-copy').textContent = 'Copied'; setTimeout(() => { $('recv-copy').textContent = 'Copy'; }, 1500); } catch (e) { /* blocked */ }
  });
  // ── SEND ───────────────────────────────────────────────────────────────────
  // Three steps: say where and how much; the page checks it against Ethereum; read it and confirm.
  // Who signs depends on where the key is: the wallet on this device, the participant's own connected
  // wallet, or (only while we still hold an encrypted copy) the platform. The key is never moved to sign.

  // Receive addresses the participant chose to keep, on this device only. An address is public; nothing else is kept.
  const SAVED = 'luv.send.addresses.v1';
  const savedList = () => { try { const l = JSON.parse(localStorage.getItem(SAVED) || '[]'); return Array.isArray(l) ? l.filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a)).slice(0, 24) : []; } catch (e) { return []; } };
  function paintSaved() {
    const dl = $('send-saved'), forget = $('send-forget'), l = savedList(); if (!dl) return;
    dl.replaceChildren(...l.map((a) => { const o = document.createElement('option'); o.value = a; return o; }));
    if (forget) forget.hidden = !l.length;
  }
  /** The address as Ethereum writes it (EIP-55), or '' when it is not one. A wrong capital letter is a typing error caught here. */
  function checked(to) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(to)) return '';
    try { return window.ethers ? window.ethers.getAddress(/[A-F]/.test(to) && /[a-f]/.test(to.slice(2)) ? to : to.toLowerCase()) : to; } catch (e) { return ''; }
  }
  const DEAD = '0x000000000000000000000000000000000000dEaD';
  const ZERO = '0x' + '0'.repeat(40);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sendMsg = (t, ok) => { const m = $('send-msg'); if (m) { m.className = 'taskmsg' + (ok ? ' ok' : ''); m.textContent = t || ''; } };
  const step = (review) => { $('send-form').hidden = review; $('send-review').hidden = !review; };
  /** '1,000.5' → wei, as a whole number (no float). null when it is not an amount; 'deep' past 18 places. */
  function parseLuv(a) {
    const clean = String(a || '').trim().replace(/[_,\s]/g, '');
    if (!/^\d+(\.\d*)?$/.test(clean)) return null;
    const [w, f = ''] = clean.split('.');
    if (f.length > 18) return 'deep';
    return BigInt(w) * WEI + BigInt((f + '0'.repeat(18)).slice(0, 18));
  }
  const exact = (wei) => (wei / WEI).toLocaleString('en-US') + '.' + (wei % WEI).toString().padStart(18, '0');
  const plain = (wei) => (wei / WEI).toString() + '.' + (wei % WEI).toString().padStart(18, '0');
  const fours = (a) => a.slice(0, 2) + ' ' + a.slice(2).replace(/(.{4})/g, '$1 ').trim();
  const pct = (bps) => (Number(bps) / 100) + '%';

  // as it is typed: the address against its checksum and the chain, the amount against the balance
  let toSeq = 0;
  async function checkTo() {
    const el = $('send-tocheck'); const v = ($('send-to').value || '').trim(); const mine = ++toSeq;
    const put = (t, cls) => { if (mine === toSeq) { el.textContent = t; el.className = 'sendcheck' + (cls ? ' ' + cls : ''); } };
    if (!v) return put('');
    if (!/^0x[0-9a-fA-F]*$/.test(v)) return put('An address starts with 0x and uses only 0–9 and a–f.', 'bad');
    if (v.length !== 42) return put('An address is 0x and 40 characters. ' + (v.length - 2) + ' so far.');
    const a = checked(v);
    if (!a) return put('One of the capital letters is wrong: this address fails its checksum. Copy it again.', 'bad');
    if (myWallet && a.toLowerCase() === myWallet.toLowerCase()) return put('That is your own address.', 'bad');
    put('Checksum good. ' + fours(a), 'good');
    try { const code = await rpc('eth_getCode', [a, 'latest']); put('Checksum good. ' + (code === '0x' ? 'A plain wallet address.' : 'This address is a contract, not a plain wallet.') + ' ' + fours(a), code === '0x' ? 'good' : 'warn'); } catch (e) { /* the checksum line stands */ }
  }
  function checkAmt() {
    const el = $('send-amtcheck'); const wei = parseLuv($('send-amt').value);
    const put = (t, cls) => { el.textContent = t; el.className = 'sendcheck' + (cls ? ' ' + cls : ''); };
    if (!($('send-amt').value || '').trim()) return put(chain ? 'In your wallet: ' + exact(chain.luvWei) + ' LUV.' : '');
    if (wei === 'deep') return put('LUV has 18 decimal places, no more.', 'bad');
    if (wei === null) return put('Digits, and one point if you need it.', 'bad');
    if (chain && wei > chain.luvWei) return put('More than your wallet holds: ' + exact(chain.luvWei) + ' LUV.', 'bad');
    put('= ' + exact(wei) + ' LUV, to the wei' + (chain && wei === chain.luvWei && wei > 0n ? ': everything in your wallet.' : '.'), 'good');
  }
  on('send-to', 'input', checkTo); on('send-amt', 'input', checkAmt);
  on('send-paste', 'click', async () => {
    try { const t = (await navigator.clipboard.readText()).trim(); const hit = t.match(/0x[0-9a-fA-F]{40}/); $('send-to').value = hit ? hit[0] : t.slice(0, 64); checkTo(); if (hit) $('send-amt').focus(); }
    catch (e) { $('send-tocheck').textContent = 'This browser keeps the clipboard closed to pages. Press and hold in the field, then Paste.'; $('send-to').focus(); }
  });
  on('send-max', 'click', async () => { await readChain(); if (chain) { $('send-amt').value = plain(chain.luvWei); checkAmt(); } else sendMsg('Ethereum could not be read just now, so MAX is not known.'); });
  on('send-forget', 'click', () => { try { localStorage.removeItem(SAVED); } catch (e) { /* storage off */ } paintSaved(); });
  function openSend() {
    sendMsg(''); step(false); paintSaved(); openW('sendmodal'); verb('give'); checkTo(); checkAmt(); readChain().then(checkAmt);
    const to = $('send-to'); if (to) setTimeout(() => { to.focus(); to.select(); }, 30);   // the cursor goes to the 0x field
  }
  on('sendbtn', 'click', openSend); on('sendbtn2', 'click', openSend);
  on('send-back', 'click', () => { step(false); sendMsg(''); });

  // What a SEND can be. GIVE and KILL move LUV from here; the others lead to where that act is done.
  const VERBS = {
    give: 'GIVE: send LUV to any Ethereum address. Yours to give.',
    share: 'SHARE: sharing is caring. Opening the Share page.',
    take: 'TAKE: your receive address, to hand to whoever is sending.',
    earn: 'EARN: the LUVdrip pays you for arriving. Press COLLECT.',
    work: 'WORK: tasks that pay LUV when they are done.',
    buy: 'BUY: on Uniswap, from the pair. Set slippage to 10%.',
    trade: 'TRADE: on Uniswap. Market trades carry the 5% fee; wallet to wallet carries none.',
    lock: 'LOCK: locking your own LUV opens with the LUVfund, which is written and not deployed yet. Nothing to sign today.',
    vote: 'VOTE: no vote is open. When one is, it will be here, and it will be yours to cast.',
    kill: 'KILL: LUV sent to the dEaD address is gone forever. Nobody can bring it back: not you, not the team.',
  };
  let sendVerb = 'give';
  function verb(v) {
    sendVerb = v; const kill = v === 'kill';
    sendMsg('');
    document.querySelectorAll('#send-verbs [data-verb]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.verb === v)));
    text('send-say', VERBS[v]); const say = $('send-say'); if (say) say.classList.toggle('kill', kill);
    const to = $('send-to'), sign = $('send-sign'), fv = $('send-forever'), keep = $('send-keep');
    if (to) { to.readOnly = kill; if (kill) to.value = DEAD; else if (to.value === DEAD) to.value = ''; }
    if ($('send-paste')) $('send-paste').hidden = kill;
    if (fv) fv.hidden = !kill; if ($('send-confirm')) $('send-confirm').value = '';
    if (keep) { keep.checked = false; keep.closest('label').hidden = kill; }
    if (sign) { sign.textContent = kill ? 'KILL LUV' : 'SEND'; sign.classList.toggle('kill', kill); }
    text('send-head', kill ? 'KILL LUV' : 'SEND LUV');
    checkTo();
  }
  const leave = (tab, focus) => { closeW('sendmodal'); const t = $(tab); if (t) t.click(); const f = focus && $(focus); if (f) { f.scrollIntoView({ block: 'center' }); if (!f.matches('button,a,input')) f.tabIndex = -1; f.focus({ preventScroll: true }); } };
  const GO = {
    share: () => leave('tab-share', 'sharehead'), work: () => leave('tab-share', 'tasklist'), earn: () => leave('tab-wallet', 'dripmain'),
    buy: () => leave('tab-trade', 'pane-trade'), trade: () => leave('tab-trade', 'pane-trade'),
    take: () => { closeW('sendmodal'); const r = $('recvbtn'); if (r) r.click(); },
  };
  document.querySelectorAll('#send-verbs [data-verb]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.verb; verb(v);
    if (GO[v]) setTimeout(GO[v], 900); else if (v === 'kill') $('send-amt').focus(); else if (v === 'give') $('send-to').focus();
  }));

  /** Where the key is, and so who signs: 'platform' | 'device' | 'injected' | 'none'. */
  function signerKind() {
    if (!me || !myWallet) return 'none';
    if (me.custody === 'platform') return 'platform';
    const W = window.LUVWallet; const dev = W && W.has() && W.address();
    const mine = [me.ownerAddress, myWallet].filter(Boolean).map((a) => a.toLowerCase());
    if (dev && mine.includes(dev.toLowerCase())) return 'device';
    return eth() ? 'injected' : 'none';
  }
  const AA = () => new window.ethers.Interface([
    'function execute(address target, uint256 value, bytes data)',
    'function createAccount(address owner, uint256 salt)',
    'function getAddress(address owner, uint256 salt) view returns (address)',
  ]);
  /**
   * The transactions that move `wei` LUV to `to`, for the participant's own key to sign.
   * LUV at the key's own address: one transfer. LUV in a LUVwallet smart account: the owner key tells
   * the account to transfer, and the first time ever it opens the account on Ethereum first. The page
   * opens only the account whose address the factory itself derives from this key.
   */
  async function plan(to, wei) {
    const src = myWallet, key = keyAddress();
    const transfer = '0xa9059cbb' + pad32(to) + wei.toString(16).padStart(64, '0');   // transfer(address,uint256)
    if (src.toLowerCase() === key.toLowerCase()) return { from: key, account: false, txs: [{ to: luvAddr, data: transfer, what: 'the transfer' }] };
    const aa = AA(); const txs = [];
    const code = await rpc('eth_getCode', [src, 'latest']);
    if (code === '0x') {
      const f = cfg.contracts && cfg.contracts.LuvAccountFactory;
      if (!f) throw { error: 'account_unknown' };
      const got = await ethCall(f, aa.encodeFunctionData('getAddress', [key, 0]));
      if (('0x' + got.slice(-40)).toLowerCase() !== src.toLowerCase()) throw { error: 'account_unknown' };
      txs.push({ to: f, data: aa.encodeFunctionData('createAccount', [key, 0]), what: 'opening your LUVwallet account on Ethereum, once' });
    }
    txs.push({ to: src, data: aa.encodeFunctionData('execute', [luvAddr, 0, transfer]), what: 'the transfer' });
    return { from: key, account: true, txs };
  }
  async function feesNow() {
    const block = await rpc('eth_getBlockByNumber', ['latest', false]);
    const base = BigInt(block.baseFeePerGas || '0x0');
    let tip; try { tip = BigInt(await rpc('eth_maxPriorityFeePerGas')); } catch (e) { tip = 1000000000n; }
    return { base, tip, maxFee: base * 2n + tip };
  }
  const estimate = async (from, t) => BigInt(await rpc('eth_estimateGas', [{ from, to: t.to, data: t.data }])) * 13n / 10n;

  /** Everything that can be known before signing. Returns { stops, warns, fee, plan, gasWei }. */
  async function inspect(to, wei, kind) {
    const stops = []; const warns = []; const lo = to.toLowerCase();
    if (lo === ZERO) stops.push('That is the zero address. Nothing sent there can ever be reached.');
    if (lo === luvAddr.toLowerCase()) stops.push('That is the LUV token contract itself, not a wallet. LUV sent to it does not come back.');
    if (lo === myWallet.toLowerCase()) stops.push('That is your own address.');
    if (wei <= 0n) stops.push('Enter an amount above zero.');
    await readChain();
    if (!chain) warns.push('Ethereum could not be read just now, so the balance and the fee rule were not checked by this page.');
    else if (wei > chain.luvWei) stops.push('Your wallet holds ' + exact(chain.luvWei) + ' LUV. COLLECTED LUV is redeemed to your wallet first, then it can be sent.');
    let fee = null;
    try {
      const [codeTo, codeSrc, exTo, exSrc, w2w, bps] = await Promise.all([
        rpc('eth_getCode', [to, 'latest']), rpc('eth_getCode', [myWallet, 'latest']),
        ethCall(luvAddr, '0x5342acb4' + pad32(to)), ethCall(luvAddr, '0x5342acb4' + pad32(myWallet)),   // isExcludedFromFee(address)
        ethCall(luvAddr, '0x7e855848'), ethCall(luvAddr, '0x1df4ccfc'),                                   // walletToWalletFeeExempt() · totalFee()
      ]);
      const yes = (h) => BigInt(h) !== 0n;
      // a LUVwallet smart account has code by the time it sends, even if it is opened by this very SEND
      const srcIsContract = codeSrc !== '0x' || myWallet.toLowerCase() !== keyAddress().toLowerCase();
      const toIsContract = codeTo !== '0x';
      const takes = !(yes(exTo) || yes(exSrc) || (yes(w2w) && !srcIsContract && !toIsContract));
      fee = { takes, bps: BigInt(bps), toIsContract, srcIsContract };
      if (toIsContract && sendVerb !== 'kill') warns.push('The receiving address is a contract, not a plain wallet. Send only if you know it can hold LUV and give it back.');
      if (takes) warns.push('The token takes its ' + pct(fee.bps) + ' fee on this transfer, because ' + (toIsContract ? 'the receiving address is a contract' : 'your LUVwallet is a smart account on Ethereum, and the fee-free rule is for plain wallet to plain wallet') + '. ' + exact(wei - wei * fee.bps / 10000n) + ' LUV arrives.');
    } catch (e) { warns.push('The token’s fee rule could not be read just now.'); }
    let p = null; let gasWei = null;
    if (kind !== 'platform' && !stops.length) {
      try { p = await plan(to, wei); } catch (e) {
        stops.push(e && e.error === 'account_unknown' ? 'This page could not derive your LUVwallet account from your key, so it will not guess. Nothing was sent.' : 'Ethereum could not be reached to prepare the transfer. Nothing was sent.');
      }
      if (p) {
        try {
          // the rehearsal: Ethereum runs the first transaction without sending it
          const g = await estimate(p.from, p.txs[0]); const f = await feesNow();
          const units = p.txs.length > 1 ? g + 300000n : g;
          gasWei = units * (f.base + f.tip);
          if (chain && chain.ethWei !== null && chain.ethWei < gasWei) {
            (kind === 'device' ? stops : warns).push('Gas: your key address ' + p.from + ' holds ' + ethAmount(chain.ethWei) + ' ETH, and this needs about ' + ethAmount(gasWei) + ' ETH. Send a little ETH to that address first.');
          }
        } catch (e) {
          if (e && e.rpc) stops.push('Ethereum rehearsed this transfer and it would fail' + (e.message ? ': ' + String(e.message).slice(0, 120) : '') + '. Nothing was sent.');
          else warns.push('The transfer could not be rehearsed just now.');
        }
      }
    }
    return { stops, warns, fee, plan: p, gasWei };
  }

  let pending = null;          // { to, wei, kind, plan } between Review and SEND
  on('send-go', 'click', async () => {
    const btn = $('send-go');
    const to = checked(($('send-to').value || '').trim());
    const wei = parseLuv($('send-amt').value);
    if (sendVerb !== 'give' && sendVerb !== 'kill') { verb('give'); $('send-to').focus(); return; }
    if (sendVerb === 'kill' && ($('send-confirm').value || '').trim() !== 'FOREVER') { sendMsg('Type FOREVER, in capitals, to kill this LUV.'); $('send-confirm').focus(); return; }
    if (!to) { sendMsg('Enter a valid 0x… address. If it has capital letters, one of them is wrong.'); $('send-to').focus(); return; }
    if (sendVerb !== 'kill' && to.toLowerCase() === DEAD.toLowerCase()) { sendMsg('That is the dEaD address. LUV sent there is gone forever: choose KILL, under “More you can do”, if you mean it.'); return; }
    if (wei === 'deep') { sendMsg('LUV has 18 decimal places, no more.'); $('send-amt').focus(); return; }
    if (wei === null) { sendMsg('Enter an amount in LUV.'); $('send-amt').focus(); return; }
    const kind = signerKind();
    if (kind === 'none') { sendMsg('The key to this wallet is not on this device. Open the wallet that holds it in this browser, or import the key under Security, then SEND.'); return; }
    btn.disabled = true; sendMsg('Checking with Ethereum…');
    let r;
    try { r = await inspect(to, wei, kind); } catch (e) { r = { stops: ['Ethereum could not be reached. Nothing was sent.'], warns: [] }; }
    btn.disabled = false;
    if (r.stops.length) { sendMsg(r.stops[0]); return; }
    if (sendVerb === 'give' && $('send-keep') && $('send-keep').checked) { try { localStorage.setItem(SAVED, JSON.stringify([to].concat(savedList().filter((a) => a.toLowerCase() !== to.toLowerCase())))); } catch (e) { /* storage off */ } paintSaved(); }
    pending = { to, wei, kind, plan: r.plan };
    const W = window.LUVWallet;
    const who = kind === 'platform' ? 'Us, with the encrypted copy of your key that we hold. We pay the gas.'
      : kind === 'device' ? 'The wallet on this device. The key does not leave it.' : 'Your own connected wallet. It will ask you to confirm.';
    const facts = [
      ['From', myWallet], ['To', fours(to)], ['Amount', exact(wei) + ' LUV'], ['In wei', wei.toLocaleString('en-US')],
      ['Arrives', r.fee && r.fee.takes ? exact(wei - wei * r.fee.bps / 10000n) + ' LUV, after the token’s ' + pct(r.fee.bps) + ' fee' : r.fee ? exact(wei) + ' LUV. No fee: 1 LUV == 1 LUV' : 'not checked'],
      ['Signed by', who],
    ];
    if (kind !== 'platform') facts.push(['Gas', r.gasWei !== null ? 'about ' + ethAmount(r.gasWei) + ' ETH, paid from ' + r.plan.from : 'set by your wallet']);
    if (r.plan && r.plan.txs.length > 1) facts.push(['Steps', r.plan.txs.length + ' transactions: ' + r.plan.txs.map((t) => t.what).join(', then ') + '.']);
    $('send-facts').replaceChildren(...facts.map(([k, v]) => { const d = make('div'); d.append(make('dt', '', k), make('dd', 'mono', v)); return d; }));
    $('send-warn').replaceChildren(...r.warns.map((w) => make('li', '', w)));
    const needPass = kind === 'device' && W && !W.unlocked();
    $('send-passrow').hidden = !needPass; $('send-pass').value = '';
    sendMsg(''); step(true);
    (needPass ? $('send-pass') : $('send-sign')).focus();
  });

  async function waitFor(hash) {
    for (let i = 0; i < 120; i++) {
      await sleep(i ? 4000 : 1500);
      const rc = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);
      if (rc) { if (BigInt(rc.status) !== 1n) throw { error: 'reverted', hash }; return rc; }
    }
    throw { error: 'slow', hash };
  }
  /** Sign with the participant's own key, one transaction at a time, and hand each to Ethereum. Returns the last hash. */
  async function signAndSend(kind, p) {
    let hash = null;
    const n = p.txs.length;
    const label = (i) => (n > 1 ? ' Step ' + (i + 1) + ' of ' + n + ': ' + p.txs[i].what + '.' : '');
    if (kind === 'injected') {
      const [from] = await eth().request({ method: 'eth_requestAccounts' });
      if (String(from).toLowerCase() !== p.from.toLowerCase()) throw { error: 'wrong_account', have: from, want: p.from };
      if (!(await ensureChain())) throw { error: 'wrong_chain' };
      for (let i = 0; i < n; i++) {
        sendMsg('Confirm in your wallet.' + label(i));
        hash = await eth().request({ method: 'eth_sendTransaction', params: [{ from, to: p.txs[i].to, data: p.txs[i].data, value: '0x0' }] });
        if (i < n - 1) { sendMsg('Waiting for Ethereum to confirm.' + label(i)); await waitFor(hash); }
      }
      return hash;
    }
    const W = window.LUVWallet;
    for (let i = 0; i < n; i++) {
      sendMsg('Signing on this device.' + label(i));
      const t = p.txs[i];
      const gasLimit = await estimate(p.from, t);          // rehearsed again at the moment of signing
      const f = await feesNow();
      const nonce = parseInt(await rpc('eth_getTransactionCount', [p.from, 'pending']), 16);
      const raw = await W.signTransaction({ type: 2, chainId: 1, to: t.to, data: t.data, value: 0n, nonce, gasLimit, maxFeePerGas: f.maxFee, maxPriorityFeePerGas: f.tip });
      hash = await rpc('eth_sendRawTransaction', [raw]);
      if (i < n - 1) { sendMsg('Waiting for Ethereum to confirm.' + label(i)); await waitFor(hash); }
    }
    return hash;
  }
  function sent(hash, tail) {
    const m = $('send-msg'); if (!m) return;
    m.className = 'taskmsg ok'; m.textContent = (sendVerb === 'kill' ? 'Killed. ' : 'Sent. ') + (tail || '') + ' ';
    if (hash) { const a = make('a', '', 'View the transaction'); a.href = cfg.explorer + '/tx/' + hash; a.target = '_blank'; a.rel = 'noopener'; m.append(a); }
  }
  on('send-sign', 'click', async () => {
    const s0 = pending; if (!s0) { step(false); return; }
    const btn = $('send-sign'); btn.disabled = true;
    try {
      if (s0.kind === 'platform') {
        sendMsg('Sending…');
        const r = await fetch('/auth/wallet/send', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: s0.to, amount: plain(s0.wei) }) });
        const body = await r.json().catch(() => ({}));
        if (r.status === 401) { closeW('sendmodal'); sessionEnded(); return; }
        if (!r.ok) {
          sendMsg(body.error === 'insufficient_luv' ? 'Not enough LUV in your wallet.'
            : body.error === 'sponsor_unavailable' ? 'Sending is unavailable right now. Try again shortly.'
              : body.error === 'invalid_to' ? 'That address doesn’t look right.'
                : body.error === 'invalid_amount' ? 'Check the amount.' : 'That didn’t go through. Nothing was sent. Try again.');
          return;
        }
        pending = null; step(false); $('send-amt').value = ''; checkAmt(); sent(body.txHash, 'We paid the gas.');
        waitFor(body.txHash).then(() => { sent(body.txHash, 'Ethereum has confirmed it.'); readChain(); }).catch(() => readChain());
        return;
      }
      const W = window.LUVWallet;
      if (s0.kind === 'device' && !W.unlocked()) {
        const pw = $('send-pass').value; if (!pw) { sendMsg('Enter the passphrase for the wallet on this device.'); $('send-pass').focus(); return; }
        sendMsg('Unlocking the wallet on this device…');
        try { await W.unlock(pw); } catch (e) { sendMsg('That passphrase does not open the wallet on this device.'); $('send-pass').focus(); return; }
        finally { $('send-pass').value = ''; }
        $('send-passrow').hidden = true;
      }
      const hash = await signAndSend(s0.kind, s0.plan);
      pending = null; step(false); $('send-amt').value = ''; checkAmt(); sent(hash, 'Waiting for Ethereum to confirm.');
      waitFor(hash).then((rc) => { sent(hash, 'Ethereum confirmed it in block ' + parseInt(rc.blockNumber, 16).toLocaleString('en-US') + '.'); readChain(); })
        .catch((e) => { if (e && e.error === 'reverted') { const m = $('send-msg'); m.className = 'taskmsg'; m.textContent = 'Ethereum refused the transfer. Your LUV has not moved.'; } readChain(); });
    } catch (e) {
      sendMsg(String(e && e.code) === '4001' || String(e && e.code) === 'ACTION_REJECTED' ? 'Cancelled. Nothing was sent.'
        : e && e.error === 'wrong_account' ? 'Your wallet is on ' + e.have + '. This LUV is moved by ' + e.want + ': switch to that account in your wallet, then SEND.'
          : e && e.error === 'wrong_chain' ? 'Switch your wallet to Ethereum mainnet, then SEND.'
            : e && e.error === 'reverted' ? 'Ethereum refused a step of the transfer. Your LUV has not moved.'
              : e && e.error === 'slow' ? 'Ethereum has not confirmed the first step yet. Look at the transaction on Etherscan before trying again.'
                : /insufficient funds/i.test(String(e && e.message)) ? 'The key address does not hold enough ETH for the gas. Nothing was sent.'
                  : 'That didn’t go through. Nothing was sent. Try again.');
    } finally { btn.disabled = false; }
  });

  // a share is one press: the phone's own share sheet where there is one, the Share tab everywhere
  on('vshare-go', 'click', async () => {
    const t = $('tab-share'); if (t) t.click();
    if (navigator.share) { try { await navigator.share({ title: 'SHAMBA LUV', text: 'LUV is priceless ❤ 1 LUV == 1 LUV — a million LUV a day just for logging in. HOLD LUV to watch LUV grow @shambaluv #SHAMBALUV', url: 'https://luv.pythai.net' }); } catch (e) { /* dismissed */ } }
    const h = $('sharehead'); if (h) { h.scrollIntoView({ block: 'start' }); }
    setTimeout(() => openTask('post'), 400);
  });

  // ── private key: revealed ONLY while the button is pressed and held ──────────
  // Fetch on hold, show while held, mask the instant it's released / the tab loses focus.
  // The key is never rendered unless actively held, and never persisted.
  (function wirePkReveal() {
    const btn = $('revealpk'); const field = $('pkfield');
    if (!btn || !field) return;
    const MASK = '•••• hidden — press & hold to reveal ••••';
    let holding = false; let reqId = 0;
    async function reveal(e) {
      if (e && e.preventDefault) e.preventDefault();
      holding = true; btn.classList.add('holding');
      const myReq = ++reqId;
      field.textContent = 'unlocking…';
      let pk;
      try {
        pk = (await j('/auth/wallet/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).privateKey;
      } catch (err) { if (holding && myReq === reqId) field.textContent = 'could not unlock — release and try again'; return; }
      if (holding && myReq === reqId) { field.textContent = pk; field.classList.add('shown'); }
    }
    function hide() { holding = false; reqId++; field.textContent = MASK; field.classList.remove('shown'); btn.classList.remove('holding'); }
    btn.addEventListener('pointerdown', reveal);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, hide));
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
  })();

  // ?logout — clear the session from a link
  if (new URLSearchParams(location.search).get('logout') !== null) {
    post('/auth/logout').finally(() => { location.href = 'dapp.html'; });
    return;
  }
  loadProviders();
  loadLive().then(() => loadSession());
})();
