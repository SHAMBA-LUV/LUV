'use strict';
/*
 * admin.js — the rewards admin page.
 *
 * Two kinds of change, kept apart on purpose:
 *   settings, review, delivery → this site's server (/airdrop/admin/*), behind the owner's session;
 *   amounts, caps, funds       → transactions the owner signs in their own wallet. The server never
 *                                holds that key; it is only told the hash afterwards, for History.
 *
 * Contract reads on this page go through the owner's wallet, against `target`. That is the contract
 * the site uses, unless a new one was just deployed and is being set up before the site moves to it.
 */
(function () {
  const E = window.ethers;
  const API = '/airdrop/admin/';
  const WEI = 10n ** 18n;
  const $ = (id) => document.getElementById(id);
  const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

  /** Build an element. Text is always text: nothing on this page is parsed as HTML. */
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [evt, fn] of Object.entries(v)) n.addEventListener(evt, fn);
      else if (k === 'class') n.className = v;
      else if (k in n && k !== 'list') n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  }
  const button = (label, fn, cls, disabled) => el('button', { type: 'button', class: cls || 'btn', disabled, on: { click: fn } }, label);

  // ── amounts are whole LUV on screen, wei everywhere else ───────────────────
  const group = (n) => BigInt(n).toLocaleString('en-US');
  const luv = (wei) => (wei === null || wei === undefined ? 'unknown' : group(BigInt(wei) / WEI) + ' LUV');
  function toWei(text) {
    const s = String(text).replace(/[,\s_]/g, '');
    if (!/^\d{1,30}$/.test(s)) throw new Error('Enter a whole number of LUV.');
    return BigInt(s) * WEI;
  }
  function toInt(text, max, what) {
    const s = String(text).trim();
    if (!/^\d{1,10}$/.test(s) || Number(s) > max) throw new Error('Enter a whole number for ' + what + '.');
    return Number(s);
  }
  function toSecs(text) {
    const h = Number(text); if (String(text).trim() === '' || !(h >= 0 && h <= 8760)) throw new Error('Enter the hours between shares.');
    return Math.round(h * 3600);
  }
  const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : 'none');
  const when = (t) => (t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'never');
  const hrs = (s) => String(Number((s / 3600).toFixed(4)));
  const MILLION = 1000000n * WEI;
  const UNSET_CAP = 10n ** 30n; // what a contract is deployed with: nobody has chosen a cap yet

  // ── server ─────────────────────────────────────────────────────────────────
  const WHY = {
    not_owner: 'That wallet doesn’t own the rewards contract.',
    chain_unavailable: 'Ethereum can’t be reached right now. Try again shortly.',
    challenge_expired: 'That took too long. Try again.',
    bad_signature: 'The signature doesn’t match the wallet. Try again.',
    no_distributor: 'The server has no rewards contract configured.',
    pass_running: 'A pass is already running.',
    redeem_not_open: 'The contract isn’t accepting redeems. See the checklist on Overview.',
    unfunded: 'The contract doesn’t hold enough LUV.', budget_spent: 'Today’s redeem budget is used up. It resets at 00:00 UTC.',
    gas_too_high: 'Network fees are above your gas ceiling.', relayer_empty: 'The gas wallet is out of ETH.',
    sponsor_off: 'Paying redeem gas is switched off in Drip and gas.', no_relayer: 'The server has no gas wallet configured.',
    redeem_pending: 'Sent, and waiting for Ethereum to confirm.',
    not_found: 'It no longer exists.', not_a_share: 'That entry isn’t a share.', inactive_action: 'That award is switched off.',
    no_reward: 'That award pays nothing.', reward_over_max: 'The award is larger than the most one share can credit. Fix the amount in Awards.',
    already_final: 'It was already decided.', post_already_credited: 'That post was already credited.', daily_limit: 'They reached the daily limit that day.',
    registry_unavailable: 'The award amounts can’t be read right now.',
  };
  async function api(path, body) {
    const r = await fetch(API + path, {
      method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const out = await r.json().catch(() => ({}));
    if (r.ok) return out;
    if (r.status === 401 && path !== 'verify') lock(session ? 'Your admin session ended. Sign in again.' : '');
    throw Object.assign(new Error(out.error === 'invalid_setting' ? out.why : WHY[out.error] || (r.status === 429 ? 'Too many tries. Wait a few minutes.' : 'The server refused that (' + r.status + ').')), { api: out, status: r.status });
  }

  let session = null; let overview = null; let settings = null; let fields = null;
  const keep = (list) => { fields = Object.fromEntries(list.map((f) => [f.key, f])); };
  let target = null; // the contract this page reads and writes
  const PENDING = 'luv.admin.newDistributor';

  function notice(text, kind) { const n = $('notice'); n.hidden = !text; n.textContent = text || ''; n.className = 'note-bar' + (kind ? ' ' + kind : ''); }
  function state(kind, text) { $('state').dataset.state = kind; $('statetext').textContent = text; }
  function lock(why) {
    session = null; document.body.className = 'out'; state('off', 'Signed out');
    $('signinmsg').textContent = why || ''; notice('');
    for (const p of document.querySelectorAll('.when-in [role=tabpanel]')) p.replaceChildren();
  }

  // ── the owner's wallet ─────────────────────────────────────────────────────
  let web3 = null;
  function wallet() {
    if (!window.ethereum) throw new Error('No Ethereum wallet found in this browser.');
    if (!web3) web3 = new E.BrowserProvider(window.ethereum, 'any');
    return web3;
  }
  /** A signer for the signed-in owner, on the right network, or a sentence saying what is wrong. */
  async function owner() {
    const p = wallet();
    await p.send('eth_requestAccounts', []);
    const s = await p.getSigner();
    if (!same(await s.getAddress(), session.address)) throw new Error('Switch your wallet to ' + short(session.address) + ', the account you signed in with.');
    if (Number((await p.getNetwork()).chainId) !== session.chainId) {
      try { await p.send('wallet_switchEthereumChain', [{ chainId: '0x' + session.chainId.toString(16) }]); } catch (e) { throw new Error('Switch your wallet to ' + (session.chainId === 1 ? 'Ethereum mainnet' : 'chain ' + session.chainId) + '.'); }
      return p.getSigner();
    }
    return s;
  }

  const TOKEN = ['function balanceOf(address) view returns (uint256)', 'function transfer(address,uint256) returns (bool)',
    'function isExcludedFromFee(address) view returns (bool)', 'function isExcludedFromMaxTx(address) view returns (bool)', 'function owner() view returns (address)',
    'function setFeeExemption(address,bool)', 'function setMaxTxExemption(address,bool)'];
  let artifact = null;
  async function build() {
    if (!artifact) {
      const r = await fetch('deploy/IncentiveDistributor.json?v=1');
      if (!r.ok) throw new Error('The contract file could not be loaded.');
      artifact = await r.json();
    }
    return artifact;
  }
  const dist = async (runner, address) => new E.Contract(address || target, (await build()).abi, runner);
  const token = (runner) => new E.Contract(session.token, TOKEN, runner);

  const REVERT = {
    NotOwner: 'This wallet isn’t the contract’s owner.', AssetInUse: 'An active award or the drip still pays in this asset.',
    TransferFailed: 'The token refused the transfer. Check the balance.', ZeroAddress: 'The address can’t be empty.', ZeroAmount: 'The amount can’t be zero.', IsPaused: 'The contract is paused.',
  };
  function explain(e) {
    if (e && (e.code === 'ACTION_REJECTED' || e.code === 4001)) return 'Cancelled in your wallet. Nothing was changed.';
    if (e && e.revert && REVERT[e.revert.name]) return REVERT[e.revert.name];
    if (e && e.code === 'INSUFFICIENT_FUNDS') return 'This wallet doesn’t have enough ETH for the gas.';
    if (e && e.code === 'CALL_EXCEPTION') return 'The contract would refuse this, so nothing was sent.';
    return (e && (e.shortMessage || e.message)) || 'That didn’t work.';
  }

  /** Ask first, with every value spelled out. Resolves true only on the named button. */
  function confirm(title, rows, yes, warning) {
    $('c-title').textContent = title;
    $('c-body').replaceChildren(el('dl', {}, rows.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))), warning ? el('p', { class: 'warnline' }, warning) : '');
    $('c-yes').textContent = yes;
    const d = $('confirm'); d.returnValue = 'no'; d.showModal();
    return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }));
  }

  let working = false;
  /** Run one job at a time; whatever happens, say what happened. */
  async function run(btn, job) {
    if (working) { notice('One moment: the last action is still running.'); return; }
    working = true; if (btn) btn.disabled = true;
    try { await job(); } catch (e) { if (session) notice(explain(e), 'bad'); } finally { working = false; if (btn && btn.isConnected) btn.disabled = false; }
  }

  /** Check a contract call, confirm it, send it, wait for it, and record it. */
  async function transact({ title, rows, yes, warning, label, call, args }) {
    const s = await owner();
    const c = await call(s); // { contract, fn }
    await c.contract[c.fn].staticCall(...args); // a refusal shows up here, before any gas is spent
    if (!(await confirm(title, rows.concat([['Contract', short(await c.contract.getAddress())]]), yes || 'Sign in wallet', warning))) return false;
    notice('Confirm in your wallet…');
    return settle(await c.contract[c.fn](...args), label);
  }
  async function settle(tx, label) {
    notice('Sent. Waiting for Ethereum to confirm…');
    const rc = await tx.wait();
    if (!rc || rc.status !== 1) throw new Error('The transaction failed on chain. Nothing was changed.');
    // The change is made whether or not this record is written, so a failure here is only noted.
    // The server's node can lag the wallet's by a few seconds: try more than once.
    let kept = false;
    for (let i = 0; i < 4 && !kept; i++) {
      try { await api('transactions', { hash: tx.hash, label }); kept = true; } catch (e) { if (!session) break; await new Promise((r) => setTimeout(r, 2000)); }
    }
    await refresh();
    notice('Done: ' + label + '.' + (kept ? '' : ' It isn’t in History; the transaction is ' + tx.hash + '.'), 'good');
    return rc;
  }
  const onDist = (fn) => async (s) => ({ contract: await dist(s), fn });
  const onToken = (fn) => async (s) => ({ contract: token(s), fn });

  // ── reading the target contract ────────────────────────────────────────────
  /** Everything the Awards and Contract tabs show, straight from the chain through the wallet. */
  async function readTarget() {
    const p = wallet(); const c = await dist(p); const t = token(p);
    if ((await p.getCode(target)) === '0x') throw new Error('There is no contract at ' + target + ' on the network your wallet is using.');
    const maybe = (x) => x.then((v) => v, () => null);
    const [own, signer, paused, cap, rail, budget, left, dripAsset, all, bal, fee, max, mine, assets, tokenOwner] = await Promise.all([
      c.getFunction('owner')(), c.getFunction('signer')(), c.paused(), c.maxRewardPerTx(), maybe(c.dripPerDay()), maybe(c.redeemBudgetPerDay()), maybe(c.redeemBudgetRemaining()),
      maybe(c.dripToken()), c.getAllActions(), t.balanceOf(target), maybe(t.isExcludedFromFee(target)), maybe(t.isExcludedFromMaxTx(target)), t.balanceOf(session.address), maybe(c.assetBalances()), maybe(t.getFunction('owner')()),
    ]);
    const actions = Array.from(all[0], (name, i) => ({ name, token: all[1][i], reward: all[2][i], dailyLimit: Number(all[3][i]), cooldown: Number(all[4][i]), oneTime: all[5][i], active: all[6][i], done: all[7][i] }));
    return { owner: own, signer, paused, cap, perDay: rail, rail: rail !== null, budget, left, dripAsset, actions, balance: bal, feeExempt: fee, maxTxExempt: max, mine, tokenOwner,
      assets: assets ? Array.from(assets[0], (a, i) => ({ token: a, balance: assets[1][i] })) : [] };
  }
  function targetLine() {
    const pending = !same(target, session.distributor);
    return el('p', { class: 'ww-note' }, pending ? 'You are setting up the new contract ' : 'Contract ', el('a', { href: 'https://etherscan.io/address/' + target, target: '_blank', rel: 'noopener', class: 'mono' }, short(target)),
      pending ? '. The site still uses ' + short(session.distributor) + '. ' : '. ',
      pending ? button('Go back to the site’s contract', () => { localStorage.removeItem(PENDING); target = session.distributor; show(tab); }) : '');
  }
  const failed = (pane, e) => pane.replaceChildren(el('p', { class: 'ww-note warn' }, explain(e)), button('Try again', () => show(tab)));

  const NAMES = { welcome: 'First sign-in', tweet: 'Post on 𝕏', post: 'Post anywhere else', interaction: 'Reply, repost or star', return: 'Daily return' };
  // A task pays a tenth of a trillion; ten in a day, all awards together, make one trillion.
  const TASK = 100000n * MILLION;
  const TERMS = { welcome: [MILLION, 0, 0, true, true], tweet: [TASK, 10, 300, false, true], post: [TASK, 10, 300, false, true], interaction: [TASK, 10, 300, false, true] };

  // ── tabs ───────────────────────────────────────────────────────────────────
  const views = {
    async overview(pane) {
      const o = overview; const c = o.contract; const owed = BigInt(o.tally.banked) + BigInt(o.tally.held);
      const max = BigInt(o.settings.share_max_reward_luv) * WEI;
      const over = o.registry.actions.filter((a) => a.active && !a.oneTime && BigInt(a.reward) > max);
      const check = (ok, title, detail, go, goLabel) => el('li', { class: ok ? 'ok' : '' }, el('span', { class: 'mark' }, ok ? 'Ready' : 'To do'), el('span', { class: 'what' }, title, el('small', {}, detail)), !ok && go ? button(goLabel, () => show(go)) : '');
      const eth = o.relayer.wei === null ? 'unknown' : Number(E.formatEther(o.relayer.wei)).toFixed(5) + ' ETH';
      const paid = o.redemptions.find((r) => r.status === 'paid');
      pane.replaceChildren(
        el('h2', {}, 'Can people receive their LUV?'),
        el('ul', { class: 'checks' },
          check(c.redeemRail, 'The contract can redeem', c.redeemRail ? 'Redeeming is built in.' : 'The contract in use was made before redeeming existed and can’t be upgraded. A new one is needed.', 'contract', 'Set up a new contract'),
          check(same(c.signer, o.platformSigner), 'The site’s signing key is set', same(c.signer, o.platformSigner) ? short(c.signer) : 'The contract trusts ' + short(c.signer) + '; the site signs with ' + short(o.platformSigner) + '.', 'contract', 'Open Contract'),
          check(!!c.maxRewardPerTx && BigInt(c.maxRewardPerTx) > 0n && BigInt(c.maxRewardPerTx) !== UNSET_CAP && !!c.redeemBudgetPerDay && BigInt(c.redeemBudgetPerDay) > 0n, 'Payouts are capped', 'Per redeem: ' + luv(c.maxRewardPerTx) + '. Per day: ' + (c.redeemBudgetPerDay === null ? 'not available on this contract' : BigInt(c.redeemBudgetPerDay) === 0n ? 'no limit' : luv(c.redeemBudgetPerDay)) + '.', 'contract', 'Open Contract'),
          check(!over.length, 'Share awards are a sensible size', over.length ? over.map((a) => (NAMES[a.name] || a.name) + ' pays ' + luv(a.reward)).join('; ') + '. Approving these is blocked.' : 'All within ' + luv(max) + ' a share.', 'awards', 'Fix in Awards'),
          check(o.token.feeExempt === true, 'Payouts arrive whole', o.token.feeExempt ? 'The contract is exempt from the LUV trade fee.' : 'The contract isn’t exempt from the LUV trade fee yet.', 'contract', 'Open Contract'),
          check(c.luvBalance !== null && BigInt(c.luvBalance) >= owed && BigInt(c.luvBalance) > 0n, 'The contract holds enough LUV', 'Holds ' + luv(c.luvBalance) + '; people are owed ' + luv(owed) + '.', 'contract', 'Open Contract'),
          check(c.paused === false, 'The contract isn’t paused', c.paused ? 'Nobody can redeem while it is paused.' : c.paused === null ? 'Could not be read.' : 'Running.', 'contract', 'Open Contract'),
          check(!o.relayer.blocked, 'The site can pay redeem gas', (o.relayer.blocked ? (WHY[o.relayer.blocked] || o.relayer.blocked) + ' ' : '') + 'Gas wallet ' + short(o.relayer.address) + ' holds ' + eth + '.', 'drip', 'Open Drip and gas')),
        el('h2', {}, 'Right now'),
        el('dl', { class: 'figs' }, [
          ['People with a balance', group(o.tally.participants)], ['Dripping now', group(o.tally.dripping)], ['Collected, not redeemed', luv(o.tally.banked)],
          ['In unconfirmed redeems', luv(o.tally.held)], ['Redeemed so far', luv(o.tally.redeemed)], ['Redeems paid', group(paid ? paid.n : 0)],
          ['LUV in the contract', luv(c.luvBalance)], ['Shares waiting for review', group(o.awaitingReview)],
        ].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))));
    },

    async awards(pane) {
      pane.replaceChildren(el('p', { class: 'muted' }, 'Reading the contract…'));
      let t; try { t = await readTarget(); } catch (e) { failed(pane, e); return; }
      const max = BigInt(settings.share_max_reward_luv) * WEI;
      const rows = t.actions.map((a) => {
        const amount = el('input', { inputMode: 'numeric', value: group(a.reward / WEI), 'aria-label': 'Amount in LUV' });
        const limit = el('input', { inputMode: 'numeric', value: String(a.dailyLimit) }); const cool = el('input', { inputMode: 'decimal', value: hrs(a.cooldown) });
        const active = el('input', { type: 'checkbox', checked: a.active }); const once = el('input', { type: 'checkbox', checked: a.oneTime });
        const terms = TERMS[a.name]; const isLuv = same(a.token, session.token);
        const inTerms = !terms || (a.reward === terms[0] && a.dailyLimit === terms[1] && a.cooldown === terms[2] && a.oneTime === terms[3] && a.active === terms[4]);
        const save = button('Review and sign', (e) => run(e.target, async () => {
          const reward = toWei(amount.value); const lim = toInt(limit.value, 1e6, 'the daily limit');
          const secs = toSecs(cool.value);
          const line = (was, now) => (was === now ? now + ' (no change)' : was + ' → ' + now);
          const yn = (b) => (b ? 'yes' : 'no'); const lim$ = (n) => (n ? n + ' a day' : 'no limit');
          await transact({
            title: 'Change “' + (NAMES[a.name] || a.name) + '”', label: 'award ' + a.name + ' set to ' + luv(reward) + (active.checked ? '' : ', off'),
            rows: [['Amount', line(luv(a.reward), luv(reward))], ['Daily limit', line(lim$(a.dailyLimit), lim$(lim))], ['Wait between', line(hrs(a.cooldown) + ' h', hrs(secs) + ' h')], ['Once per person', line(yn(a.oneTime), yn(once.checked))], ['On', line(yn(a.active), yn(active.checked))]],
            warning: active.checked && !once.checked && reward > max ? 'This is above the most one share can credit (' + luv(max) + '), so approvals will be refused until one of them changes.' : '',
            call: onDist('setAction'), args: [a.name, a.token, reward, lim, secs, once.checked, active.checked],
          });
        }));
        return el('div', { class: 'award' },
          el('h3', {}, NAMES[a.name] || a.name), el('span', { class: 'now' }, a.active ? 'On' : 'Off', isLuv ? '' : ' · pays in ' + short(a.token)),
          a.active && !a.oneTime && a.reward > max ? el('p', { class: 'warnline' }, 'Pays ' + luv(a.reward) + ', more than one share can credit. Approvals are blocked until this is fixed.') : '',
          el('div', { class: 'fields' }, el('label', {}, 'Amount (LUV)', amount), el('label', {}, 'Times a day (0 = no limit)', limit), el('label', {}, 'Hours between', cool)),
          el('div', { class: 'checksrow' }, el('label', {}, active, 'On'), el('label', {}, once, 'Once per person'),
            !inTerms ? button('Fill in the published terms', () => { amount.value = group(terms[0] / WEI); limit.value = terms[1]; cool.value = hrs(terms[2]); once.checked = terms[3]; active.checked = terms[4]; }) : '', save));
      });
      const rate = el('input', { id: 'rate', inputMode: 'numeric', value: t.rail ? group(t.perDay / WEI) : '', disabled: !t.rail });
      pane.replaceChildren(el('h2', {}, 'LUVdrip'), targetLine(),
        el('div', { class: 'inline' }, el('label', { htmlFor: 'rate' }, 'LUV per person per day', rate), button('Review and sign', (e) => run(e.target, async () => {
          const v = toWei(rate.value);
          await transact({ title: 'Change the daily drip', label: 'daily drip set to ' + luv(v), rows: [['Per day', luv(t.perDay) + ' → ' + luv(v)]], warning: v === 0n ? 'Zero stops new drips. Balances stay as they are.' : 'Drips already running keep the amount they started with.', call: onDist('setDrip'), args: [session.token, v] });
        }), 'btn', !t.rail)),
        t.rail ? '' : el('p', { class: 'warnline' }, 'This contract has no drip rate, so the site uses its own figure of 1,000,000 LUV a day. Set up a new contract to change it here.'),
        el('h2', {}, 'Awards'), el('p', { class: 'ww-note' }, 'Approved shares add to the same balance as the drip. One wallet can send ' + (settings.share_daily_total || 'any number of') + ' a day, all awards together. Each change is a transaction you sign.'), ...newAward(t, max), el('h2', {}, 'Running now'), ...rows);
    },

    async drip(pane) {
      const r = await api('settings'); settings = r.values; keep(r.fields);
      const v = settings; const inputs = {};
      const row = (key, label, help, input, unit) => { inputs[key] = input; input.id = 's-' + key; return el('div', { class: 'set' }, el('label', { htmlFor: input.id }, label), el('small', {}, help), el('div', { class: 'ctl' }, input, unit ? el('span', { class: 'muted' }, unit) : '')); };
      const tick = (key) => el('input', { type: 'checkbox', checked: v[key] });
      const num = (key) => el('input', { inputMode: 'decimal', value: key.endsWith('_luv') ? group(v[key]) : String(v[key]) });
      const endDay = v.drip_season_end ? new Date(v.drip_season_end * 1000).toISOString().slice(0, 10) : '';
      const end = el('input', { type: 'date', value: endDay });
      const read = {
        drip_enabled: (i) => i.checked, loyalty_enabled: (i) => i.checked, sponsor_enabled: (i) => i.checked, share_auto_approve: (i) => i.checked, share_daily_login: (i) => i.checked,
        // the last day counts in full, in UTC; an untouched date is not a change
        drip_season_end: (i) => (i.value === endDay ? v.drip_season_end : i.value ? Date.parse(i.value + 'T23:59:59Z') / 1000 : 0),
      };
      const plain = (k, x) => (k === 'drip_season_end' ? (x ? new Date(x * 1000).toISOString().slice(0, 10) : 'none') : typeof x === 'boolean' ? (x ? 'on' : 'off') : Number(x).toLocaleString('en-US'));
      const save = button('Review changes', (e) => run(e.target, async () => {
        const changes = {};
        for (const [k, i] of Object.entries(inputs)) {
          i.removeAttribute('aria-invalid');
          const raw = i.value.replace(/[,\s]/g, '');
          const x = read[k] ? read[k](i) : raw === '' ? NaN : Number(raw);
          if (typeof x === 'number' && !Number.isFinite(x)) { i.setAttribute('aria-invalid', 'true'); i.focus(); throw new Error(fields[k].label + ': enter a number.'); }
          if (x !== v[k]) changes[k] = x;
        }
        const keys = Object.keys(changes);
        if (!keys.length) { notice('Nothing has changed.'); return; }
        if (!(await confirm('Save ' + (keys.length === 1 ? 'this setting' : 'these settings') + '?', keys.map((k) => [fields[k].label, plain(k, v[k]) + ' → ' + plain(k, changes[k])]), 'Save', changes.share_auto_approve ? 'With automatic approval, every link sent earns its award without anyone looking at it.' : ''))) return;
        try { await api('settings', { changes }); } catch (err) {
          const key = err.api && err.api.key; if (key && inputs[key]) { inputs[key].setAttribute('aria-invalid', 'true'); throw new Error(fields[key].label + ' ' + err.message + '.'); } throw err;
        }
        await refresh(); notice('Saved. It applies straight away.', 'good');
      }), 'bigbtn');
      pane.replaceChildren(
        el('h2', {}, 'LUVdrip'),
        row('drip_enabled', 'Drip on', 'Off stops new drips and collecting. Balances are kept.', tick('drip_enabled')),
        row('drip_season_end', 'Last day', 'Leave empty for no end date. Days are counted in UTC.', end),
        row('drip_min_redeem_luv', 'Smallest redeem', 'People can redeem from this balance up.', num('drip_min_redeem_luv'), 'LUV'),
        el('h2', {}, 'LOYALTY'),
        row('loyalty_enabled', 'LOYALTY on', 'Off: no new reward and every drip runs one day. People already loyal keep what they were given.', tick('loyalty_enabled')),
        row('loyalty_after_days', 'Loyal after', 'Days of drip a person must have collected, counted in LUV at the daily amount.', num('loyalty_after_days'), 'days'),
        row('loyalty_bonus_luv', 'Reward', 'Credited once, when a person becomes loyal. 0 is no reward.', num('loyalty_bonus_luv'), 'LUV'),
        row('loyalty_window_days', 'A loyal drip runs', 'One sign-in keeps a loyal person’s drip running this long.', num('loyalty_window_days'), 'days'),
        el('h2', {}, 'Paying the gas for people'),
        row('sponsor_enabled', 'Pay redeem gas', 'The site’s gas wallet pays so redeeming is free.', tick('sponsor_enabled')),
        row('sponsor_max_gwei', 'Gas ceiling', 'Above this price the site waits instead of sending.', num('sponsor_max_gwei'), 'gwei'),
        row('sponsor_auto_minutes', 'Automatic pass', 'Redeem for everyone who can, this often. 0 is off; otherwise 10 or more.', num('sponsor_auto_minutes'), 'minutes'),
        el('h2', {}, 'Shares'),
        row('share_max_reward_luv', 'Most one share can credit', 'A guard against a wrong amount on the contract.', num('share_max_reward_luv'), 'LUV'),
        row('share_daily_total', 'Shares a day per wallet', 'All awards together. Ten at 100 billion LUV make one trillion. 0 is no limit.', num('share_daily_total')),
        row('share_daily_login', 'Need a sign-in that day', 'Shares count only on days the person signs in.', tick('share_daily_login')),
        row('share_auto_approve', 'Approve automatically', 'Skips the Review tab.', tick('share_auto_approve')),
        el('div', { class: 'row' }, save));
    },

    async review(pane) {
      const [waiting, done] = await Promise.all([api('shares?show=waiting'), api('shares?show=done')]);
      const picked = new Set(); const go = button('Approve selected', null, 'bigbtn', true); const no = button('Reject selected', null, 'btn danger', true);
      const note = el('input', { placeholder: 'Reason, shown to the person', maxLength: 200, 'aria-label': 'Reason for rejecting' });
      const sync = () => { go.disabled = no.disabled = !picked.size; go.textContent = picked.size ? 'Approve ' + picked.size : 'Approve selected'; no.textContent = picked.size ? 'Reject ' + picked.size : 'Reject selected'; };
      const report = async (verb, res) => {
        const bad = res.filter((x) => !x.ok); await refresh();
        const why = [...new Set(bad.map((x) => WHY[x.error] || x.error))].join(' ');
        notice(verb + ' ' + (res.length - bad.length) + ' of ' + res.length + '.' + (bad.length ? ' ' + why : ''), bad.length ? 'bad' : 'good');
      };
      go.addEventListener('click', () => run(go, async () => {
        const rows = waiting.shares.filter((s) => picked.has(s.id)); const reg = Object.fromEntries(overview.registry.actions.map((a) => [a.name, BigInt(a.reward)]));
        const total = rows.reduce((n, s) => n + (reg[s.action] || 0n), 0n);
        if (!(await confirm('Approve ' + rows.length + (rows.length === 1 ? ' share?' : ' shares?'), [['Added to balances', luv(total)]], 'Approve', 'This can’t be undone.'))) return;
        await report('Approved', (await api('shares/approve', { ids: [...picked] })).results);
      }));
      no.addEventListener('click', () => run(no, async () => {
        if (!note.value.trim()) { note.focus(); throw new Error('Give a reason. The person sees it.'); }
        await report('Rejected', (await api('shares/reject', { ids: [...picked], note: note.value.trim() })).results);
      }));
      // a link sent by a participant: only http(s), and it learns nothing about this page
      const link = (u) => (/^https?:\/\//i.test(u || '') ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer nofollow' }, u.replace(/^https?:\/\/(www\.)?/, '')) : String(u || ''));
      const who = (k) => k.replace(/^([a-z]+):/, '$1 ');
      pane.replaceChildren(el('h2', {}, 'Waiting for review'),
        waiting.shares.length ? el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['', 'Post', 'Award', 'Person', 'Sent'].map((h) => el('th', { scope: 'col' }, h)))),
          el('tbody', {}, waiting.shares.map((s) => el('tr', {},
            el('td', {}, el('input', { type: 'checkbox', 'aria-label': 'Select share ' + s.id, on: { change: (e) => { if (e.target.checked) picked.add(s.id); else picked.delete(s.id); sync(); } } })),
            el('td', { class: 'wrapany' }, link(s.proof_url), s.shared_by > 0 ? el('p', { class: 'warnline' }, 'Someone else sent this post too.') : ''),
            el('td', {}, NAMES[s.action] || s.action), el('td', { class: 'wrapany' }, who(s.identity_key)), el('td', {}, when(s.created_at))))))) : el('p', { class: 'empty' }, 'Nothing to review.'),
        waiting.shares.length ? el('div', { class: 'row' }, go) : '', waiting.shares.length ? el('div', { class: 'inline' }, note, no) : '',
        el('h2', {}, 'Decided'),
        done.shares.length ? el('div', { class: 'scroll' }, el('table', {}, el('tbody', {}, done.shares.slice(0, 50).map((s) => el('tr', {}, el('td', { class: 'wrapany' }, link(s.proof_url)), el('td', {}, s.status === 'rejected' ? 'Rejected' + (s.error ? ': ' + s.error : '') : 'Approved'), el('td', { class: 'wrapany' }, who(s.identity_key)), el('td', {}, when(s.created_at))))))) : el('p', { class: 'empty' }, 'None yet.'));
    },

    async delivery(pane) {
      const d = await api('delivery'); const picked = new Set();
      const able = d.people.filter((p) => p.redeemable && p.wallet);
      const some = button('Redeem for selected', null, 'btn', true);
      const send = (body, n, total) => async () => {
        if (!(await confirm('Send LUV to ' + n + (n === 1 ? ' person?' : ' people?'), [['Up to', luv(total)], ['Gas paid by', 'the site’s gas wallet']], 'Send'))) return;
        notice('Sending. This can take a minute…');
        const out = await api('sponsor', body); await refresh();
        notice(out.error ? WHY[out.error] || out.error : out.sponsored ? 'Sent to ' + out.sponsored + (out.sponsored === 1 ? ' person.' : ' people.') : 'Nobody could be paid just now.', out.error || !out.sponsored ? 'bad' : 'good');
      };
      const sum = (list) => list.reduce((n, p) => n + BigInt(p.banked_wei), 0n);
      some.addEventListener('click', () => run(some, () => { const l = able.filter((p) => picked.has(p.identity_key)); return send({ identityKeys: l.map((p) => p.identity_key) }, l.length, sum(l))(); }));
      const V = { pending: 'Waiting', paid: 'Paid', expired: 'Returned to balance', released: 'Returned to balance' };
      pane.replaceChildren(el('h2', {}, 'People'),
        el('p', { class: 'ww-note' }, able.length + ' of ' + d.people.length + ' can redeem now.' + (d.people.length === 200 ? ' Showing the 200 largest balances.' : '')),
        d.people.length ? el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['', 'Person', 'Wallet'].map((h) => el('th', { scope: 'col' }, h)), ['Balance', 'Redeemed'].map((h) => el('th', { scope: 'col', class: 'n' }, h)), el('th', { scope: 'col' }, 'Last sign-in'))),
          el('tbody', {}, d.people.map((p) => el('tr', {}, el('td', {}, el('input', { type: 'checkbox', disabled: !(p.redeemable && p.wallet), 'aria-label': 'Select ' + p.identity_key, on: { change: (e) => { if (e.target.checked) picked.add(p.identity_key); else picked.delete(p.identity_key); some.disabled = !picked.size; } } })),
            el('td', { class: 'wrapany' }, p.identity_key.replace(':', ' ')), el('td', { class: 'mono' }, short(p.wallet)), el('td', { class: 'n' }, luv(p.banked_wei)), el('td', { class: 'n' }, luv(p.redeemed_wei)), el('td', {}, when(p.last_login_at))))))) : el('p', { class: 'empty' }, 'Nobody yet.'),
        el('div', { class: 'row' }, button('Redeem for everyone who can', (e) => run(e.target, send({ everyone: true }, able.length, sum(able))), 'bigbtn', !able.length), some,
          button('Check unconfirmed redeems', (e) => run(e.target, async () => { await api('reconcile', {}); await refresh(); notice('Checked against the chain.', 'good'); }))),
        el('h2', {}, 'Recent redeems'),
        d.vouchers.length ? el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['When', 'Person', 'Amount', 'Gas paid by', 'Status'].map((h) => el('th', { scope: 'col' }, h)))),
          el('tbody', {}, d.vouchers.map((x) => el('tr', {}, el('td', {}, when(x.created_at)), el('td', { class: 'wrapany' }, x.identity_key.replace(':', ' ')), el('td', {}, luv(x.amount_wei)), el('td', {}, x.payer === 'sponsor' ? 'Site' : 'Person'),
            el('td', {}, x.tx_hash ? el('a', { href: 'https://etherscan.io/tx/' + x.tx_hash, target: '_blank', rel: 'noopener' }, V[x.status] || x.status) : V[x.status] || x.status)))))) : el('p', { class: 'empty' }, 'None yet.'));
    },

    async contract(pane) {
      pane.replaceChildren(el('p', { class: 'muted' }, 'Reading the contract…'));
      let t; try { t = await readTarget(); } catch (e) { failed(pane, e); return; }
      const key = overview.platformSigner;
      const termsOk = Object.entries(TERMS).every(([n, x]) => { const a = t.actions.find((y) => y.name === n); return a && a.reward === x[0] && a.dailyLimit === x[1] && a.cooldown === x[2] && a.oneTime === x[3] && a.active === x[4]; });
      const CAP = 10n ** 31n; const BUDGET = 10n ** 32n; // ten full days for one person · a hundred full days for everyone
      const mineIsTokenOwner = same(t.tokenOwner, session.address);
      const steps = [
        [t.rail, 'Use a contract that can redeem', t.rail ? 'This one can.' : 'This contract can’t redeem or be upgraded. Deploy the new one; you become its owner.', () => deploy(key), 'Deploy'],
        [same(t.signer, key), 'Trust the site’s signing key', short(t.signer), () => transact({ title: 'Set the signing key', label: 'signing key set to ' + short(key), rows: [['Key', short(t.signer) + ' → ' + key]], call: onDist('setSigner'), args: [key] }), 'Set key'],
        [t.cap > 0n && t.cap !== UNSET_CAP, 'Cap one redeem', t.cap === 0n ? 'No limit.' : luv(t.cap), () => transact({ title: 'Cap one redeem', label: 'redeem cap set to ' + luv(CAP), rows: [['Most per redeem', luv(t.cap) + ' → ' + luv(CAP)]], call: onDist('setMaxRewardPerTx'), args: [CAP] }), 'Set 10 trillion'],
        [t.budget > 0n, 'Cap one day', t.budget === null ? 'Not available on this contract.' : t.budget === 0n ? 'No limit.' : luv(t.budget) + ', ' + luv(t.left) + ' left today.', () => transact({ title: 'Cap one day', label: 'daily redeem budget set to ' + luv(BUDGET), rows: [['Most per day, everyone together', luv(t.budget) + ' → ' + luv(BUDGET)]], call: onDist('setRedeemBudgetPerDay'), args: [BUDGET] }), 'Set 100 trillion'],
        [termsOk, 'Set the awards to the published terms', termsOk ? '100 billion LUV a task, 1,000,000 for a first sign-in.' : 'Each task at 100,000,000,000 LUV, a tenth of a trillion. First sign-in at 1,000,000 LUV. One signature each.', () => applyTerms(t), 'Set awards'],
        [t.feeExempt === true, 'Exempt it from the LUV trade fee', t.feeExempt ? 'Payouts arrive whole.' : mineIsTokenOwner ? 'Otherwise a payout could lose 5%.' : 'Only the LUV token’s owner can do this.', () => transact({ title: 'Exempt the contract from the trade fee', label: 'fee exemption for ' + short(target), rows: [['Exempt', target]], call: onToken('setFeeExemption'), args: [target, true] }), 'Exempt', !mineIsTokenOwner],
        [t.maxTxExempt === true, 'Exempt it from the transfer limit', t.maxTxExempt ? 'Any size can be sent in one go.' : 'So funding and payouts aren’t blocked by size.', () => transact({ title: 'Exempt the contract from the transfer limit', label: 'transfer limit exemption for ' + short(target), rows: [['Exempt', target]], call: onToken('setMaxTxExemption'), args: [target, true] }), 'Exempt', !mineIsTokenOwner],
      ];
      const signKey = el('input', { id: 'newkey', class: 'mono', value: t.signer });
      const limitRow = (id, label, now, fn, title, record) => {
        const i = el('input', { id: 'new' + id, inputMode: 'numeric', value: now === 0n ? '' : group(now / WEI), placeholder: now === 0n ? 'No limit' : '' });
        return el('div', { class: 'inline' }, el('label', { htmlFor: i.id }, label, i), button('Review and sign', (e) => run(e.target, async () => {
          const v = toWei(i.value); if (v === 0n) { i.focus(); throw new Error('Zero would mean no limit at all. Enter an amount.'); }
          if (v === now) { notice('Nothing has changed.'); return; }
          await transact({ title: 'Change “' + title + '”', label: record + luv(v), rows: [[title, (now === 0n ? 'no limit' : luv(now)) + ' → ' + luv(v)]], warning: v < TASK ? 'That is less than one task pays, so redeems would arrive in pieces or not at all.' : '', call: onDist(fn), args: [v] });
        })));
      };
      const wired = steps.every((s) => s[0]); const first = steps.findIndex((s) => !s[0]);
      const amount = el('input', { id: 'fundamt', inputMode: 'numeric', placeholder: '10,000,000,000,000' });
      const outAmt = el('input', { id: 'outamt', inputMode: 'numeric' }); const outTo = el('input', { id: 'outto', class: 'mono', value: session.address });
      const fund = button('Review and sign', (e) => run(e.target, async () => {
        const v = toWei(amount.value); if (v === 0n) throw new Error('Enter an amount.'); if (v > t.mine) throw new Error('Your wallet holds ' + luv(t.mine) + '.');
        await transact({ title: 'Fund the rewards', label: 'funded with ' + luv(v), rows: [['Send', luv(v)], ['It will then hold', luv(t.balance + v)]], call: onToken('transfer'), args: [target, v] });
      }), 'bigbtn', !wired);
      pane.replaceChildren(el('h2', {}, 'Set up'), targetLine(),
        el('ul', { class: 'checks' }, steps.map(([ok, title, detail, go, label, blocked], i) => el('li', { class: ok ? 'ok' : '' }, el('span', { class: 'mark' }, ok ? 'Done' : 'Step ' + (i + 1)), el('span', { class: 'what' }, title, el('small', {}, detail)),
          ok ? '' : button(label, (e) => run(e.target, go), i === first ? 'bigbtn' : 'btn', blocked || i !== first)))),
        el('h2', {}, 'Fund'), el('p', { class: 'ww-note' }, 'Holds ' + luv(t.balance) + '. People are owed ' + luv(BigInt(overview.tally.banked) + BigInt(overview.tally.held)) + '. Your wallet holds ' + luv(t.mine) + '.', wired ? '' : ' Finish the steps above first; funding comes last.'),
        el('div', { class: 'inline' }, el('label', { htmlFor: 'fundamt' }, 'Amount (LUV)', amount), fund),
        wired && !same(target, session.distributor) ? el('p', { class: 'ww-note' }, 'When it is funded, the site’s server has to be pointed at ', el('span', { class: 'mono' }, target), ' (INCENTIVE_DISTRIBUTOR_ADDRESS) and restarted.') : '',
        el('h2', {}, 'Limits and signing key'),
        limitRow('cap', 'Most per redeem (LUV)', t.cap, 'setMaxRewardPerTx', 'Most per redeem', 'redeem cap set to '),
        t.budget === null ? '' : limitRow('budget', 'Most per day, everyone together (LUV)', t.budget, 'setRedeemBudgetPerDay', 'Most per day', 'daily redeem budget set to '),
        el('div', { class: 'inline' }, el('label', { htmlFor: 'newkey' }, 'Signing key address', signKey), button('Review and sign', (e) => run(e.target, async () => {
          const a = signKey.value.trim(); if (!E.isAddress(a) || same(a, E.ZeroAddress)) throw new Error('That isn’t an address.');
          if (same(a, t.signer)) { notice('Nothing has changed.'); return; }
          await transact({ title: 'Change the signing key', label: 'signing key set to ' + short(a), rows: [['From', t.signer], ['To', E.getAddress(a)]], warning: same(a, key) ? '' : 'The site signs with ' + short(key) + '. With any other key here, nobody can redeem until the server uses it too.', call: onDist('setSigner'), args: [E.getAddress(a)] });
        }))),
        el('h2', {}, 'Pause and withdraw'),
        el('div', { class: 'row' }, button(t.paused ? 'Resume payouts' : 'Pause payouts', (e) => run(e.target, () => transact({ title: t.paused ? 'Resume payouts' : 'Pause payouts', label: t.paused ? 'payouts resumed' : 'payouts paused', rows: [['Paused', (t.paused ? 'yes → no' : 'no → yes')]], warning: t.paused ? '' : 'Nobody can redeem while paused. Balances are kept.', call: onDist('setPaused'), args: [!t.paused] })), t.paused ? 'btn' : 'btn danger')),
        el('div', { class: 'inline two' }, el('label', { htmlFor: 'outamt' }, 'Withdraw (LUV)', outAmt), el('label', { htmlFor: 'outto' }, 'To', outTo), button('Review and sign', (e) => run(e.target, async () => {
          const v = toWei(outAmt.value); if (v === 0n || v > t.balance) throw new Error('The contract holds ' + luv(t.balance) + '.');
          const to = outTo.value.trim(); if (!E.isAddress(to)) throw new Error('That isn’t an address.');
          await transact({ title: 'Withdraw LUV', label: 'withdrew ' + luv(v) + ' to ' + short(to), rows: [['Amount', luv(v)], ['To', to], ['Left in the contract', luv(t.balance - v)]], warning: t.balance - v < BigInt(overview.tally.banked) + BigInt(overview.tally.held) ? 'That leaves less than people are owed.' : '', call: onDist('withdraw'), args: [session.token, E.getAddress(to), v] });
        }), 'btn danger')),
        el('h2', {}, 'Assets held'), t.assets.length ? el('dl', { class: 'figs' }, t.assets.map((a) => el('div', {}, el('dt', {}, same(a.token, session.token) ? 'LUV' : short(a.token)), el('dd', {}, same(a.token, session.token) ? luv(a.balance) : group(a.balance) + ' units')))) : el('p', { class: 'empty' }, 'This contract doesn’t list its assets.'));
    },

    async history(pane) {
      const list = el('tbody', {}); const more = button('Show older', (e) => run(e.target, load)); let last = '';
      const say = (x) => {
        const d = x.detail || {};
        const show$ = (v) => (typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'number' ? v.toLocaleString('en-US') : String(v));
        if (x.event === 'setting') return ((fields && fields[d.key] && fields[d.key].label) || d.key) + ': ' + show$(d.from) + ' → ' + show$(d.to);
        if (x.event === 'transaction') return el('a', { href: 'https://etherscan.io/tx/' + d.hash, target: '_blank', rel: 'noopener' }, 'Signed: ' + d.label);
        if (x.event === 'admin_sign_in') return 'Signed in';
        if (x.event === 'share_credited') return 'Approved share ' + d.id + ' (' + (NAMES[d.action] || d.action) + '): ' + luv(d.amountWei) + ' added';
        if (x.event === 'share_rejected') return 'Rejected share ' + d.id + (d.note ? ': ' + d.note : '');
        if (x.event === 'sponsored_pass') {
          const line = 'Redeemed for ' + (d.people === 'everyone' ? 'everyone who could' : d.people + ' selected') + ': ' + (d.error ? WHY[d.error] || d.error : (d.sponsored || 0) + ' paid');
          return d.txHash ? el('a', { href: 'https://etherscan.io/tx/' + d.txHash, target: '_blank', rel: 'noopener' }, line) : line;
        }
        return x.event.replace(/_/g, ' ') + ' ' + Object.entries(d).filter(([, v]) => typeof v !== 'object').map(([k, v]) => k.replace(/_/g, ' ') + ' ' + (/wei$/i.test(k) || k === 'amount' ? luv(v) : v)).join(', ');
      };
      async function load() {
        const r = await api('history' + (last ? '?before=' + last : ''));
        for (const x of r.entries) { last = x.id; list.append(el('tr', {}, el('td', {}, when(x.at)), el('td', { class: 'wrapany' }, say(x)), el('td', { class: 'mono' }, /^0x/.test(x.actor) ? short(x.actor) : x.actor))); }
        more.hidden = r.entries.length < 100;
        if (!list.children.length) list.append(el('tr', {}, el('td', {}, 'Nothing yet.')));
      }
      if (!fields) keep((await api('settings')).fields);
      await load();
      pane.replaceChildren(el('h2', {}, 'History'), el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['When', 'What', 'Who'].map((h) => el('th', { scope: 'col' }, h)))), list)), more);
    },
  };

  /** Add an award people can earn by sending a link. The contract can't delete one, only switch it off. */
  function newAward(t, max) {
    const name = el('input', { id: 'new-name', maxLength: 40, placeholder: 'Write a review' });
    const amount = el('input', { id: 'new-amount', inputMode: 'numeric', value: group(TASK / WEI) });
    const limit = el('input', { id: 'new-limit', inputMode: 'numeric', value: '1' }); const cool = el('input', { id: 'new-hours', inputMode: 'decimal', value: '0' });
    const add = button('Review and sign', (e) => run(e.target, async () => {
      const n = name.value.trim().replace(/\s+/g, ' ');
      if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,39}$/u.test(n)) { name.focus(); throw new Error('Give the award a name of 2 to 40 letters, numbers or spaces.'); }
      const taken = t.actions.map((a) => a.name).concat(Object.keys(NAMES), Object.values(NAMES)).some((x) => x.toLowerCase() === n.toLowerCase());
      if (taken) { name.focus(); throw new Error('There is already an award with that name. Change it above.'); }
      const reward = toWei(amount.value); if (reward === 0n) throw new Error('Enter an amount.');
      const lim = toInt(limit.value, 1e6, 'the daily limit'); const secs = toSecs(cool.value);
      await transact({ title: 'Add “' + n + '”', label: 'award ' + n + ' added at ' + luv(reward),
        rows: [['Amount', luv(reward)], ['Daily limit', lim ? lim + ' a day' : 'no limit'], ['Wait between', hrs(secs) + ' h']],
        warning: reward > max ? 'This is above the most one share can credit (' + luv(max) + '), so approvals will be refused until one of them changes.' : 'The name can’t be changed or deleted later. You can switch the award off.',
        call: onDist('setAction'), args: [n, session.token, reward, lim, secs, false, true] });
    }));
    // A campaign is an award with a name people act on. Pick a start, change any figure, read the sentence, sign once.
    const STARTS = [['Write a review', 100000000000n, 1, 24], ['Make a video', 500000000000n, 1, 24], ['Bring a friend', 50000000000n, 3, 0], ['Post a meme', 100000000000n, 3, 1], ['Answer a question', 10000000000n, 10, 0]];
    const say = el('p', { class: 'campaign-say', role: 'status' });
    const sentence = () => {
      let r = 0n; try { r = toWei(amount.value); } catch (e) { /* being typed */ }
      const n = name.value.trim() || 'this'; const lim = Number(limit.value) || 0; const h = Number(cool.value) || 0;
      const total = BigInt(settings.share_daily_total || 0);
      const most = lim ? r * BigInt(lim) : total ? r * total : 0n;
      say.textContent = r === 0n ? 'Give the campaign a name and an amount.'
        : 'Anyone who does “' + n + '” and sends the link gets ' + luv(r) + ' once you approve it' + (lim ? ', up to ' + lim + (lim === 1 ? ' time' : ' times') + ' a day' : '') + (h ? ', ' + h + ' h apart' : '') + '.'
          + (most ? ' One wallet can earn at most ' + luv(most) + ' a day from it.' : '') + (r > max ? ' This is above the most one share can credit (' + luv(max) + ').' : '');
    };
    [name, amount, limit, cool].forEach((i) => i.addEventListener('input', sentence));
    const starts = el('div', { class: 'campaign-starts' }, ...STARTS.map(([n, a, l, h]) => button(n, () => { name.value = n; amount.value = group(a); limit.value = String(l); cool.value = String(h); sentence(); name.focus(); }, 'btn')));
    sentence();
    return [el('h2', {}, 'Start a campaign'), el('p', { class: 'ww-note' }, 'Three steps: choose a start (or type your own), read the sentence, sign once. People see the campaign by this name in their wallet’s Share tab and send a link for you to approve in Review. Nothing is paid without your approval.'),
      starts,
      el('div', { class: 'award', id: 'newaward' }, el('label', {}, 'Name people will see', name),
        el('div', { class: 'fields' }, el('label', {}, 'Amount (LUV)', amount), el('label', {}, 'Times a day (0 = no limit)', limit), el('label', {}, 'Hours between', cool)), say, el('div', { class: 'checksrow' }, add))];
  }
  async function applyTerms(t) {
    for (const [name, x] of Object.entries(TERMS)) {
      const a = t.actions.find((y) => y.name === name);
      if (a && a.reward === x[0] && a.dailyLimit === x[1] && a.cooldown === x[2] && a.oneTime === x[3] && a.active === x[4]) continue;
      const done = await transact({ title: 'Set “' + NAMES[name] + '”', label: 'award ' + name + ' set to the published terms',
        rows: [['Amount', (a ? luv(a.reward) + ' → ' : '') + luv(x[0])], ['Daily limit', x[1] ? x[1] + ' a day' : 'no limit'], ['Wait between', x[2] / 3600 + ' h'], ['Once per person', x[3] ? 'yes' : 'no']],
        call: onDist('setAction'), args: [name, session.token, ...x] });
      if (!done) return;
    }
  }
  async function deploy(key) {
    if (!key) throw new Error('The server’s signing key can’t be read, so the contract can’t be set up.');
    const s = await owner(); const b = await build();
    const f = new E.ContractFactory(b.abi, b.bytecode, s);
    const req = await f.getDeployTransaction(session.token, key);
    const [gas, fee] = await Promise.all([wallet().estimateGas({ ...req, from: session.address }), wallet().getFeeData()]);
    const cost = Number(E.formatEther(gas * (fee.maxFeePerGas || fee.gasPrice || 0n))).toFixed(5);
    if (!(await confirm('Deploy a new rewards contract', [['Pays in', 'LUV ' + short(session.token)], ['Signing key', key], ['Owner', session.address], ['Gas, at most about', cost + ' ETH']], 'Sign in wallet', 'The site keeps using the old contract until its server is switched over. Nothing can be paid until you fund the new one.'))) return;
    notice('Confirm in your wallet…');
    const c = await f.deploy(session.token, key); const at = await c.getAddress();
    localStorage.setItem(PENDING, at); // kept before waiting, so a closed tab doesn't lose it
    const tx = c.deploymentTransaction();
    try { await tx.wait(); } catch (e) { localStorage.removeItem(PENDING); throw e; }
    target = at; await settle(tx, 'new rewards contract at ' + at);
  }

  // ── moving around ──────────────────────────────────────────────────────────
  const tabs = Array.from(document.querySelectorAll('.ww-tabs [role=tab]'));
  let tab = 'overview'; let turn = 0;
  async function show(name, focus) {
    tab = name; const mine = ++turn;
    for (const b of tabs) { const on = b.id === 'tab-' + name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; if (on && focus) b.focus(); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    history.replaceState(null, '', '#' + name);
    try { await views[name]($('pane-' + name)); } catch (e) { if (session && mine === turn) failed($('pane-' + name), e); }
  }
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => { notice(''); show(b.id.slice(4)); });
    b.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (to === undefined) return;
      e.preventDefault(); show(tabs[(to + tabs.length) % tabs.length].id.slice(4), true);
    });
  });

  async function refresh() {
    overview = await api('overview'); settings = overview.settings;
    $('reviewcount').textContent = overview.awaitingReview ? String(overview.awaitingReview) : '';
    state('on', short(session.address));
    await show(tab);
  }
  let expiry = null;
  async function open() {
    session = await api('session');
    const kept = localStorage.getItem(PENDING);
    if (kept && (!E.isAddress(kept) || same(kept, session.distributor))) localStorage.removeItem(PENDING); // the site has moved to it
    target = localStorage.getItem(PENDING) || session.distributor;
    document.body.className = 'in';
    clearTimeout(expiry); expiry = setTimeout(() => lock('Your admin session ended. Sign in again.'), Math.max(0, session.expiresAt * 1000 - Date.now()));
    const want = location.hash.slice(1); if (Object.prototype.hasOwnProperty.call(views, want)) tab = want;
    await refresh();
  }

  // ── recognition (the OVERLORD protocol) ────────────────────────────────────
  // Nobody is offered a login. A wallet is recognised by what it is: the server reads the owner of
  // the rewards contract from the chain and answers only that wallet with a message to sign. Every
  // other wallet, and a browser with no wallet, is taken to its own LUVwallet.
  const HOME = 'dapp.html';
  let leaving = null;
  function away(text) {
    $('signin').hidden = true; $('signinmsg').textContent = text + ' Opening your LUVwallet…';
    clearTimeout(leaving); leaving = setTimeout(() => location.replace(HOME), 1800);
  }
  /** `ask` true: the wallet may show its connect prompt. false: only a wallet already connected is looked at. */
  async function recognise(ask) {
    const b = $('signin'); const say = (t) => { $('signinmsg').textContent = t; };
    if (!window.ethereum) { if (ask) away('No Ethereum wallet in this browser.'); return; }
    b.disabled = true;
    try {
      const p = wallet();
      const [address] = await p.send(ask ? 'eth_requestAccounts' : 'eth_accounts', []);
      if (!address) return;                       // nothing connected: the page waits, quietly
      let c;
      try { c = await api('challenge', { address }); } catch (err) {
        if (err.api && err.api.error === 'not_owner') { away('This wallet is not the OVERLORD.'); return; }
        throw err;
      }
      $('gatehead').textContent = 'OVERLORD recognised';
      $('gatelead').textContent = short(address) + ' owns the rewards contract. Sign one message to open the desk.';
      if (!ask) { b.textContent = 'Sign and open the desk'; return; }   // a signature is asked for only after a press
      say('Sign the message in your wallet…');
      await api('verify', { nonce: c.nonce, signature: await (await p.getSigner(address)).signMessage(c.message) });
      say(''); await open();
    } catch (err) { if (!session) say(explain(err)); else notice(explain(err), 'bad'); } finally { b.disabled = false; }
  }
  $('signin').addEventListener('click', () => recognise(true));
  $('signout').addEventListener('click', () => run(null, async () => { await api('sign-out', {}); lock('Signed out.'); }));
  $('reload').addEventListener('click', (e) => run(e.currentTarget, async () => { notice(''); await refresh(); }));

  open().catch((e) => { if (e.status === 401) { recognise(false); return; } if (session) { failed($('pane-overview'), e); return; } lock('The rewards server can’t be reached. Reload to try again.'); });
})();
