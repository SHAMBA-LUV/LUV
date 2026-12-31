// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * luv.app.js — the LUVwallet window (app.html).
 *
 * One frame, four states on <body>: opening → out | in, and "out" again when a session ends.
 * The LUVdrip is on top with ONE main action chosen from the server's state; balances sit under
 * it; Wallet, Share, Security and Trade are tabs. app.js (custody) and luvwallet.js (the wallet on
 * this machine) drive their own ids inside the Security and Wallet tabs.
 *
 * CSP is `script-src 'self'`; every request here is same-origin:
 *   /auth/providers · /auth/me · /auth/logout · /auth/wallet/*
 *   /airdrop/drip · /airdrop/drip/collect · /airdrop/drip/voucher · /airdrop/redeem
 *   /airdrop/status · /airdrop/gas · /airdrop/actions* · market.json · luv.live.json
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
    if (!window.ethereum) return false;
    const want = '0x' + Number(cfg.chainId || 1).toString(16);
    try {
      const cur = await window.ethereum.request({ method: 'eth_chainId' });
      if (String(cur).toLowerCase() === want) return true;
      await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] });
      return true;
    } catch (e) { return false; }
  }
  const PROVIDER_LABEL = { google: 'Google', discord: 'Discord', github: 'GitHub', apple: 'Apple', x: 'X', metamask: 'MetaMask' };

  let cfg = { chainId: 1, explorer: 'https://etherscan.io', contracts: {} };
  let luvAddr = '0x2711111111683B8708cb9a48cBf36a51315F8254';
  let myProvider = null;
  let myWallet = null;
  let social = ['google', 'github'];

  // The rewards desk is shown to the OVERLORD alone, recognised from the wallet already connected in this
  // browser (never a prompt). Nobody else sees a link, a login or a hint of one; the desk itself still asks
  // for a signature, and the server checks the contract's owner on the chain.
  const OVERLORD = '0x10f7ee226b16bea7f365dc1edef159fc1957d169'; // bankon.eth
  async function overlordLink() {
    const a = $('desklink'); if (!a) return;
    let is = String(myWallet || '').toLowerCase() === OVERLORD;
    try { if (!is && window.ethereum) is = ((await window.ethereum.request({ method: 'eth_accounts' })) || []).some((x) => String(x).toLowerCase() === OVERLORD); } catch (e) { /* no wallet */ }
    a.hidden = !is;
  }

  // ── amounts ────────────────────────────────────────────────────────────────
  const WEI = 10n ** 18n;
  const big = (v) => { try { return BigInt(v || 0); } catch (e) { return 0n; } };
  const luv = (wei) => (big(wei) / WEI).toLocaleString('en-US');
  // to the hundredth of a LUV, cut and never rounded up, from the whole number of wei (no float)
  // The places shown are the participant's choice: whole → 2 → 6 → 18 → whole, by a press on any figure. Kept on this device.
  const DP_KEY = 'luv.decimals.v1';
  let dp = 2; try { const k = Number(localStorage.getItem(DP_KEY)); if ([0, 2, 6, 18].includes(k) && localStorage.getItem(DP_KEY) !== null) dp = k; } catch (e) { /* storage off */ }
  const luv2 = (wei) => { const w = big(wei) < 0n ? 0n : big(wei); return (w / WEI).toLocaleString('en-US') + (dp ? '.' + (w % WEI).toString().padStart(18, '0').slice(0, dp) : ''); };
  function setDp(n) {
    dp = n; try { localStorage.setItem(DP_KEY, String(n)); } catch (e) { /* storage off */ }
    document.documentElement.dataset.dp = String(n);
    if (meter && meter.dp !== n) meter.setDp(n);
    if (drip) paintDrip();
  }
  const nextDp = () => setDp(dp === 0 ? 2 : dp === 2 ? 6 : dp === 6 ? 18 : 0);
  document.documentElement.dataset.dp = String(dp);
  function usd(wei, market) {
    if (!market || market.oneTrillionUsd == null) return '';
    const v = Number(big(wei) / WEI) / 1e12 * market.oneTrillionUsd;
    if (!isFinite(v) || v === 0) return '';
    if (v < 1e-6) return 'less than $0.000001';
    return 'about $' + (v >= 1 ? v.toFixed(2) : v.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''));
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
      if (!window.ethereum) { // a phone browser without a wallet: reopen inside MetaMask
        location.href = 'https://metamask.app.link/dapp/' + location.host + location.pathname;
        return;
      }
      text('mmmsg', 'Choose an account in MetaMask…');
      const [address] = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const { message, challengeToken } = await post('/auth/wallet/challenge', { address });
      text('mmmsg', 'Sign the message to prove the wallet is yours. It costs nothing.');
      const signature = await window.ethereum.request({ method: 'personal_sign', params: [message, address] });
      await post('/auth/wallet/verify', { address, signature, challengeToken });
      location.href = 'app.html';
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
    const mm = make('button', 'ww-provider quiet', 'Use MetaMask'); mm.type = 'button'; mm.addEventListener('click', metamaskLogin);
    box.replaceChildren(...links, mm);
  }

  async function loadLive() {
    try { cfg = Object.assign(cfg, await j('luv.live.json')); } catch (e) { /* defaults stand */ }
    luvAddr = (cfg.contracts && cfg.contracts.ShambaLuv) || luvAddr;
    const btn = $('addtoken2');
    if (btn && window.ethereum) {
      btn.hidden = false;
      btn.addEventListener('click', () => {
        window.ethereum.request({ method: 'wallet_watchAsset', params: { type: 'ERC20', options: { address: luvAddr, symbol: 'LUV', decimals: 18 } } }).catch(() => {});
      });
    }
  }

  // ── expressions and value ──────────────────────────────────────────────────
  /** Light the tile for what just happened (DROPPED, SHARED): the act and its meaning, side by side. */
  function express(id) { const t = $(id); if (!t) return; t.classList.add('lit'); setTimeout(() => t.classList.remove('lit'), 8000); }
  let history = null; let heldWei = 0n;
  /** The participant's own LUV (COLLECTED + in the wallet) at each minute's measured mid price. Display only: floats are fine for a line. */
  function paintValue() {
    const c = $('valchart'); if (!c || !drip) return;
    const mine = Number((big(drip.accrued) + heldWei) / WEI);
    const money = (v) => (v >= 1 ? '$' + v.toFixed(2) : v > 0 ? '$' + v.toPrecision(3) : '$0');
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
  let drip = null; let gas = null; let market = null;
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
    redeem_not_open: REDEEM_WHY.not_open, unfunded: REDEEM_WHY.unfunded, budget_spent: REDEEM_WHY.budget_spent,
    gas_too_high: 'Network fees are high right now, so we’re not sending. Try again later.',
    relayer_empty: 'Free redeeming is paused while we top up its gas. Try again later.',
    sponsor_off: 'Free redeeming is off right now.', no_relayer: 'Free redeeming is off right now.',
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
  function tickCollect() {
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
    const ready = d.redeemState === 'ready';
    const free = !!(gas && gas.sponsorActive);
    const canPay = !!window.ethereum;

    text('accluv', luv2(accrued)); text('accusd', usd(accrued, market));
    const held = $('accheld');
    if (held) { held.hidden = big(d.heldWei) === 0n; held.textContent = luv(d.heldWei) + ' LUV is in a redeem that hasn’t confirmed yet. If it is never sent, it returns to your balance.'; }

    const mount = $('luvdripmeter');
    mount.hidden = !dripping;
    if (dripping) {
      if (!meter && window.DVLuvDrip) { meter = new window.DVLuvDrip.Drip({ mount, dp }); meter.onTick = tickCollect; meter.onDp = setDp; meter.start(); }
      if (meter) meter.sync(d);
    } else if (meter) { meter.stop(); meter = null; mount.replaceChildren(); }

    let state; let note = '';
    if (!d.social) { state = 'wallet'; note = 'The daily drip needs a Google or GitHub sign-in. With MetaMask you can still earn by sharing.'; }
    else if (d.paused) { state = 'paused'; note = 'The LUVdrip is paused. Your balance is saved.'; }
    else if (!dripping) { state = 'none'; note = d.seasonOver ? 'The LUVdrip has ended. Your balance stays yours.' : 'No drip is running on this account. Signing in starts one. If you have another account with the same email, the drip runs there.'; }
    else if (d.seasonOver && d.full) { state = 'ended'; note = 'The LUVdrip has ended. Your balance stays yours.'; }
    else if (d.full) { state = 'full'; note = 'Today’s ' + Number(d.dailyLuv).toLocaleString('en-US') + ' LUV is complete. COLLECT it to start the next.'; }
    else { state = 'flowing'; note = 'It keeps dripping when this page is closed.'; }
    if (d.seasonEndsAt && !d.seasonOver) note += ' The drip runs until ' + new Date(d.seasonEndsAt * 1000).toISOString().slice(0, 10) + '.';
    panel.dataset.view = state;
    text('dropmsg', note);

    // Redeeming: the project pays when it can; otherwise a connected wallet pays its own gas.
    const redeemLabel = 'Redeem ' + luv(accrued) + ' LUV' + (free ? ', free' : '');
    const redeem = ready && (free || canPay) ? (free ? redeemFree : redeemSelf) : null;
    let reason = '';
    if (ready && !redeem) reason = 'Redeeming is ready, but free redeeming is off right now. To pay the gas yourself, open this page in a browser with an Ethereum wallet.';
    else if (ready && !free) reason = 'You pay the Ethereum gas' + (gas && gas.redeemFeeEth ? ', about ' + Number(gas.redeemFeeEth).toFixed(6) + ' ETH' + (gas.redeemFeeUsd != null ? ' ($' + gas.redeemFeeUsd.toFixed(2) + ')' : '') : '') + '.';
    else if (d.redeemState === 'below_minimum') reason = 'You can redeem to your wallet from ' + luv(d.minRedeemWei) + ' LUV.';
    else reason = REDEEM_WHY[d.redeemState] || '';

    // Collecting comes first when the day is complete (nothing drips until it is pressed).
    const canCollect = dripping && !d.paused && !d.seasonOver;
    liveCollect = null;
    const amountLabel = (w) => 'COLLECT ' + luv2(w) + ' LUV';
    if (state === 'full') {
      setAction('dripmain', 'COLLECT ' + luv2(collectable) + ' LUV and start the next million', collect, false, collectKind());
      setAction('dripsecond', redeem ? redeemLabel : '', redeem);
    } else if (redeem) {
      setAction('dripmain', redeemLabel, redeem);
      const now2 = liveWei();
      setAction('dripsecond', canCollect && now2 >= WEI ? amountLabel(now2) + ' now and restart the 24 hours' : '', collect, false, collectKind());
      if (canCollect && now2 >= WEI) liveCollect = { id: 'dripsecond', min: WEI, text: (w) => amountLabel(w) + ' now and restart the 24 hours' };
    } else if (canCollect) {
      const now2 = liveWei();
      setAction('dripmain', amountLabel(now2), collect, now2 < WEI, collectKind());
      liveCollect = { id: 'dripmain', min: WEI, text: amountLabel };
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
  }

  function say(t, good) { const m = $('redeemmsg'); if (m) { m.className = 'taskmsg' + (good ? ' ok' : ''); m.textContent = t; } }
  function sayTx(t, hash) {
    say(t + ' ', true);
    if (!hash) return;
    const a = make('a', '', 'View the transaction'); a.href = cfg.explorer + '/tx/' + hash; a.target = '_blank'; a.rel = 'noopener';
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
      say('COLLECTED ' + luv2(r.collected) + ' LUV.' + (r.restarted ? ' The next million has started.' : ''), true);
    });
  }
  function redeemFree() {
    return act('Sending your LUV. This can take a minute…', async () => {
      const r = await post('/airdrop/redeem');
      if (r.error) { say(why(r)); return; } // sent, not confirmed yet
      sayTx(luv(r.redeemed) + ' LUV is in your wallet.', r.txHash);
    });
  }
  function redeemSelf() {
    return act('Open your Ethereum wallet to confirm…', async () => {
      const [from] = await window.ethereum.request({ method: 'eth_requestAccounts' });
      if (!(await ensureChain())) { say('Switch your wallet to Ethereum mainnet, then try again.'); return; }
      const v = await post('/airdrop/drip/voucher');
      say('Confirm in your wallet. You pay the gas in ETH; the LUV goes to your LUVwallet.');
      const hash = await window.ethereum.request({ method: 'eth_sendTransaction', params: [{ from, to: v.to, data: v.data }] });
      sayTx(luv(v.amount) + ' LUV is on its way to your wallet.', hash);
    });
  }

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
    gas = g.status === 'fulfilled' ? g.value : null;
    if (m.status === 'fulfilled') market = m.value;
    if (s.status === 'fulfilled' && s.value.luvBalance !== null) {
      heldWei = big(s.value.luvBalance); text('holdluv', luv(s.value.luvBalance)); text('holdsub', usd(s.value.luvBalance, market));
    } else if ($('holdluv').textContent === '…') text('holdluv', 'unavailable');
    paintValue();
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
    let me;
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
    const acc = $('accluv'); if (acc && !acc.dataset.dpReady) { acc.dataset.dpReady = '1'; acc.addEventListener('click', nextDp); acc.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nextDp(); } }); }
    view('in');
    text('youprovider', PROVIDER_LABEL[me.provider] || me.provider || 'your account');
    text('youwallet', myWallet || 'being created…');
    text('addrshort', myWallet ? myWallet.slice(0, 6) + '…' + myWallet.slice(-4) : 'no address yet');
    if (myWallet) $('walletexplorer').href = cfg.explorer + '/address/' + myWallet;
    if (me.smartAccount && me.ownerAddress && me.ownerAddress !== me.smartAccount) {
      $('ownerline').hidden = false; text('ownerline', 'Owner key address: ' + me.ownerAddress);
    }
    const pk = $('pkrow'); if (pk && (me.custody === 'platform' || me.custody === 'participant')) pk.hidden = false;
    // links such as app.html#share open that tab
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
    location.href = 'app.html';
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
  on('send-forget', 'click', () => { try { localStorage.removeItem(SAVED); } catch (e) { /* storage off */ } paintSaved(); });
  on('sendbtn', 'click', () => {
    const m = $('send-msg'); if (m) { m.className = 'taskmsg'; m.textContent = ''; }
    paintSaved(); openW('sendmodal');
    const to = $('send-to'); if (to) setTimeout(() => { to.focus(); to.select(); }, 30);   // the cursor goes to the 0x field
  });
  on('send-go', 'click', async () => {
    const msg = $('send-msg'); const btn = $('send-go');
    const to = checked(($('send-to').value || '').trim());
    const amt = ($('send-amt').value || '').trim();
    if (!to) { msg.className = 'taskmsg'; msg.textContent = 'Enter a valid 0x… address. If it has capital letters, one of them is wrong.'; $('send-to').focus(); return; }
    if ($('send-keep') && $('send-keep').checked) { try { localStorage.setItem(SAVED, JSON.stringify([to].concat(savedList().filter((a) => a.toLowerCase() !== to.toLowerCase())))); } catch (e) { /* storage off */ } paintSaved(); }
    if (!/^[0-9][0-9,_\s]*(\.[0-9]+)?$/.test(amt)) { msg.className = 'taskmsg'; msg.textContent = 'Enter an amount in LUV.'; return; }
    btn.disabled = true; msg.className = 'taskmsg'; msg.textContent = 'Sending…';
    try {
      if (myProvider === 'metamask') {
        // self-custody: send from MetaMask itself
        if (!window.ethereum) { msg.textContent = 'Open MetaMask to send.'; btn.disabled = false; return; }
        await ensureChain();
        const [from] = await window.ethereum.request({ method: 'eth_requestAccounts' });
        const clean = amt.replace(/[_,\s]/g, '');
        // exact to the wei: the whole part and up to 18 decimals, as whole numbers (no float)
        const [w, f = ''] = clean.split('.');
        if (f.length > 18) { msg.textContent = 'LUV has 18 decimal places, no more.'; btn.disabled = false; return; }
        const wei = (BigInt(w) * WEI + BigInt((f + '0'.repeat(18)).slice(0, 18))).toString(16);
        const data = '0xa9059cbb' + to.replace(/^0x/, '').toLowerCase().padStart(64, '0') + wei.padStart(64, '0');
        const tx = await window.ethereum.request({ method: 'eth_sendTransaction', params: [{ from, to: luvAddr, data }] });
        msg.className = 'taskmsg ok'; msg.textContent = 'Sent: ' + tx.slice(0, 12) + '…';
      } else {
        const r = await fetch('/auth/wallet/send', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: to, amount: amt }),
        });
        const body = await r.json().catch(() => ({}));
        if (r.ok) {
          msg.className = 'taskmsg ok';
          msg.textContent = 'Sent: ' + String(body.txHash || '').slice(0, 12) + '… We paid the gas.';
          setTimeout(refresh, 12000);
        } else {
          msg.textContent = body.error === 'insufficient_luv' ? 'Not enough LUV in your wallet.'
            : body.error === 'sponsor_unavailable' ? 'Sending is unavailable right now. Try again shortly.'
              : body.error === 'invalid_to' ? 'That address doesn’t look right.'
                : body.error === 'invalid_amount' ? 'Check the amount.'
                  : 'That didn’t go through. Try again.';
        }
      }
    } catch (e) { msg.textContent = String(e && e.code) === '4001' ? 'Cancelled.' : 'That didn’t go through. Try again.'; }
    finally { btn.disabled = false; }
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
    post('/auth/logout').finally(() => { location.href = 'app.html'; });
    return;
  }
  loadProviders();
  loadLive().then(() => loadSession());
})();
