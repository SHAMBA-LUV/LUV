/* luv.ride.js: who a redeem is for, and what each choice costs.
 *
 *   Just me            the participant's own redeem (the default)
 *   Friends, direct    the same redeem, paid straight into each friend's wallet
 *   A circle           the same redeem, paid into a circle; each friend collects their share later
 *   + LUVbus rides     off until switched on: the same transaction carries redeems that other participants asked to have
 *                      carried. Their LUV goes to their own wallets; this participant pays their gas.
 *
 * Every price is shown before anything is pressed. The gas figures were measured on a fork of Ethereum with the real LUV
 * (2027-01-02, luv.contract.builder contracts/luvdrop/results); the exact gas of the transaction is read from the chain
 * and said before the wallet is asked. Shown only where the chain's LUVdrop can do it (GET /airdrop/drip → group.open).
 */
(function () {
  'use strict';
  var E = window.ethers; if (!E) return;
  var G = { me: 193000, first: 70400, meFirst: 87000, share: 171700, friend: 38600, circle: 231300, circleFirst: 34200, rider: 168000, bus: 4500,
    make: 76000, maker: 25400, collect: 136000 };
  var MAX = 300, KEY = 'luv.circles.v1', ZERO = '0x0000000000000000000000000000000000000000';
  var DROP = new E.Interface([
    'function redeemWithSignature(address user,address token,uint256 amount,bytes32 redemptionId,uint256 deadline,bytes signature)',
    'function redeemBatch((address user,address token,uint256 amount,bytes32 redemptionId,uint256 deadline,bytes signature)[] rs) returns (uint256)',
    'function redeemAndShare(address token,uint256 amount,bytes32 redemptionId,uint256 deadline,bytes signature,uint256[] slots)',
    'function redeemToCircle(address token,uint256 amount,bytes32 redemptionId,uint256 deadline,bytes signature,address circles,uint256 circleId)',
    'function multicall(bytes[] calls)']);
  var CIRCLES = new E.Interface(['function create(address[] friends,uint32[] shares) returns (uint256)', 'function collect(uint256 id)',
    'function due(uint256 id,address who) view returns (uint256)', 'function circles(uint256) view returns (uint32 shares,uint224 units)',
    'event CircleCreated(uint256 indexed id,address indexed by,address[] friends,uint32[] shares)']);

  var s = { mode: 'me', rides: false, seats: 1, friends: '', withMe: true, circle: null }, ctx = null, ui = null;
  var saved = []; try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { saved = []; }
  if (!Array.isArray(saved)) saved = [];
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private window: kept for this visit */ } }

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function host() { return window.LUVRideHost; }
  function plural(n, one, many) { return n.toLocaleString('en-US') + ' ' + (n === 1 ? one : many); }
  function short(a) { return a.slice(0, 6) + '…' + a.slice(-4); }
  function myWallet() { var on = (ctx.drip.redeemOn || []).filter(function (o) { return o.home; })[0]; return on && on.recipient ? E.getAddress(on.recipient) : null; }

  // ── money ────────────────────────────────────────────────────────────────
  function price() { var g = ctx && ctx.gas; if (!g) return null; var wei = Number(g.gasNowWei || g.gasPriceWei); return wei > 0 ? { wei: wei, usd: g.ethUsd || null } : null; }
  function cost(gas) {
    var p = price(); if (!p) return plural(Math.round(gas), 'gas', 'gas');
    var eth = gas * p.wei / 1e18, usd = p.usd ? eth * p.usd : null;
    return usd === null ? eth.toFixed(7) + ' ETH' : usd >= 0.995 ? '$' + usd.toFixed(2) : '$' + usd.toFixed(3);
  }
  function inEth(gas) { var p = price(); return p ? (gas * p.wei / 1e18).toFixed(7) + ' ETH' : ''; }

  // ── friends: one a line, an address and optionally a number of shares ──────
  function readFriends() {
    var out = [], bad = [], seen = {};
    s.friends.split(/\n/).forEach(function (line) {
      var t = line.trim(); if (!t) return;
      var m = /^(0x[0-9a-fA-F]{40})(?:[\s,;x×]+(\d{1,6}))?$/.exec(t), a = null;
      if (m) try { a = E.getAddress(/[A-F]/.test(m[1].slice(2)) && /[a-f]/.test(m[1]) ? m[1] : m[1].toLowerCase()); } catch (e) { a = null; }
      var n = m && m[2] ? Number(m[2]) : 1;
      if (!a || a === ZERO || !n) { bad.push(t); return; }
      if (seen[a]) { bad.push(t + ' (twice)'); return; }
      seen[a] = 1; out.push({ a: a, n: n });
    });
    var me = myWallet(); if (s.withMe && me && !seen[me]) out.push({ a: me, n: 1, me: true });
    return { list: out, bad: bad };
  }
  function friendCount() { return Math.max(readFriends().list.length, s.withMe ? 2 : 1); }   // before anyone is named: you and one friend

  function gasOf(mode) {
    var first = ctx.drip.redeemedWei === '0', c = s.circle && saved.filter(function (x) { return x.id === s.circle; })[0];
    if (mode === 'me') return G.me + (first ? G.meFirst : 0);
    if (mode === 'share') return G.share + G.friend * friendCount() + (first ? G.first : 0);
    return G.circle + (c && c.fed ? 0 : G.circleFirst) + (first ? G.first : 0);
  }
  function ride() { return ctx.drip.ride || { waiting: 0, seats: 0, wanted: false }; }
  function seats() { return s.rides ? Math.min(s.seats, ride().waiting, ride().seats) : 0; }
  function ridersGas() { var n = seats(); return n ? n * G.rider + G.bus : 0; }

  // ── the panel, built once; painting only changes its text ──────────────────
  function build(box) {
    ui = { rows: {} };
    box.append(el('h3', 'who-h', 'Who is this redeem for?'));
    var group = el('div', 'who-opts'); group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', 'Who this redeem is for');
    [['me', 'Just me', 'All of it goes to your own wallet.'],
      ['share', 'Friends, straight to their wallets', 'Everyone is paid in this one transaction. Each friend adds to the gas.'],
      ['circle', 'A circle of friends', 'The gas is the same for any number of friends. Each one collects their share when they like, and pays for that.']].forEach(function (o) {
      var l = el('label', 'who-opt'), i = el('input'); i.type = 'radio'; i.name = 'redeemfor'; i.value = o[0]; i.checked = s.mode === o[0];
      var t = el('span', 'who-t'); t.append(el('b', '', o[1]), el('small', '', o[2]));
      var c = el('span', 'who-c'), main = el('b'), diff = el('small'); c.append(main, diff);
      i.addEventListener('change', function () { s.mode = o[0]; changed(); });
      l.append(i, t, c); group.append(l); ui.rows[o[0]] = { row: l, main: main, diff: diff };
    });
    box.append(group);

    ui.friends = el('div', 'who-box');
    var fl = el('label', 'who-l', 'Your friends’ addresses, one a line. Put a number after an address to give it more shares.'); fl.htmlFor = 'whofriends';
    var ta = el('textarea'); ta.id = 'whofriends'; ta.rows = 4; ta.spellcheck = false; ta.placeholder = '0x… 1\n0x… 2'; ta.value = s.friends;
    ta.addEventListener('input', function () { s.friends = ta.value; changed(); }); ui.ta = ta;
    ui.me = check('Keep a share for me', s.withMe, function (v) { s.withMe = v; changed(); });
    ui.split = el('p', 'small'); ui.split.setAttribute('role', 'status');
    ui.make = el('button', 'who-b', 'Make this circle'); ui.make.type = 'button'; ui.make.addEventListener('click', makeCircle);
    ui.friends.append(fl, ta, ui.me.row, ui.split, ui.make);
    ui.circle = el('div', 'who-box');
    var cl = el('label', 'who-l', 'Your circles'); cl.htmlFor = 'whocircle';
    ui.pick = el('select'); ui.pick.id = 'whocircle'; ui.pick.addEventListener('change', function () { s.circle = ui.pick.value === 'new' ? null : ui.pick.value; changed(); });
    ui.circle.append(cl, ui.pick);
    box.append(ui.circle, ui.friends);

    ui.bus = el('div', 'who-bus');
    ui.rides = check('Offer rides on the LUVbus', s.rides, function (v) { s.rides = v; changed(); });
    ui.busText = el('p', 'small'); ui.step = el('div', 'who-step');
    ui.less = el('button', 'who-b', '−'); ui.more = el('button', 'who-b', '+'); ui.seats = el('b');
    ui.less.type = ui.more.type = 'button'; ui.less.setAttribute('aria-label', 'One seat less'); ui.more.setAttribute('aria-label', 'One seat more');
    ui.less.addEventListener('click', function () { s.seats = Math.max(1, seats() - 1); changed(); });
    ui.more.addEventListener('click', function () { s.seats = Math.min(ride().waiting, ride().seats, seats() + 1); changed(); });
    ui.step.append(ui.less, ui.seats, ui.more); ui.bus.append(ui.rides.row, ui.busText, ui.step); box.append(ui.bus);

    ui.sum = el('dl', 'who-sum'); box.append(ui.sum);
    ui.note = el('p', 'small'); box.append(ui.note);

    var more = el('details', 'ww-depth'); more.append(el('summary', '', 'Rides and circles for you'));
    ui.want = check('I’d take a ride: another participant’s redeem may carry mine', false, askRide);
    more.append(ui.want.row, el('p', 'small', 'They pay the gas and your LUV goes to your own wallet, nowhere else. They see your address and the amount, as anyone can once it is on Ethereum. Turn it off at any time.'));
    var cf = el('div', 'who-collect'), ci = el('input'), cb = el('button', 'who-b', 'See my share'), ct = el('p', 'small');
    var ll = el('label', 'who-l', 'Collect from a circle a friend put you in. Its number:'); ll.htmlFor = 'whocollect';
    ci.id = 'whocollect'; ci.inputMode = 'numeric'; ci.placeholder = '1'; cb.type = 'button'; ct.setAttribute('role', 'status');
    ui.ci = ci; ui.cb = cb; ui.ct = ct; ui.due = null;
    ci.addEventListener('input', function () { ui.due = null; cb.textContent = 'See my share'; ct.textContent = ''; }); cb.addEventListener('click', collectShare);
    cf.append(ci, cb); ui.collect = el('div'); ui.collect.append(ll, cf, ct); more.append(ui.collect); box.append(more);
  }
  function check(label, on, fn) {
    var l = el('label', 'ww-accept'), i = el('input'), m = el('span', 'ww-check'); i.type = 'checkbox'; i.checked = on; m.setAttribute('aria-hidden', 'true');
    i.addEventListener('change', function () { fn(i.checked); }); l.append(i, m, el('span', '', label)); return { row: l, input: i };
  }
  function changed() { if (host()) host().repaint(); }
  function put(n, t) { if (n.textContent !== t) n.textContent = t; }

  function paint(c) {
    ctx = c; var box = document.getElementById('redeemwho'); if (!box) return;
    var open = !!(c.drip.group && c.drip.group.open && c.home);
    box.hidden = !open; if (!open) return;
    if (!ui) build(box);
    var circles = !!c.drip.group.circles, r = ride(), base = gasOf('me');
    if (!circles && s.mode === 'circle') s.mode = 'me';
    Object.keys(ui.rows).forEach(function (k) {
      var x = ui.rows[k], g = gasOf(k), d = g - base;
      x.row.hidden = k === 'circle' && !circles; x.row.classList.toggle('on', s.mode === k);
      var gift = k === 'me' && c.free && !s.rides;
      put(x.main, gift ? 'Paid for you' : cost(g));
      put(x.diff, gift ? 'otherwise ' + cost(g) : k === 'me' ? 'to compare with' : (d >= 0 ? '+' : '−') + cost(Math.abs(d)) + (k === 'share' ? ' for ' + plural(friendCount(), 'wallet', 'wallets') : ' at any size'));
    });
    var f = readFriends(), fresh = s.mode === 'circle' && !s.circle;
    ui.circle.hidden = s.mode !== 'circle'; ui.friends.hidden = !(s.mode === 'share' || fresh); ui.make.hidden = !fresh;
    var sig = saved.map(function (x) { return x.id; }).join() + '|' + s.circle;
    if (ui.pick.dataset.sig !== sig) {
      ui.pick.dataset.sig = sig; ui.pick.textContent = '';
      saved.forEach(function (x) { var o = el('option', '', 'Circle ' + x.id + ': ' + plural(x.n, 'friend', 'friends')); o.value = x.id; ui.pick.append(o); });
      var o = el('option', '', 'Make a new circle'); o.value = 'new'; ui.pick.append(o); ui.pick.value = s.circle || 'new';
    }
    var total = f.list.reduce(function (a, x) { return a + x.n; }, 0);
    put(ui.split, f.bad.length ? 'Not an address I can pay: ' + f.bad[0] : !f.list.length ? 'Add at least one friend.' : f.list.length > MAX ? 'At most ' + MAX + ' wallets fit in one transaction.'
      : f.list.slice(0, 6).map(function (x) { return (x.me ? 'You' : short(x.a)) + ' ' + (100 * x.n / total).toFixed(1).replace(/\.0$/, '') + '%'; }).join(' · ') + (f.list.length > 6 ? ' · and ' + (f.list.length - 6) + ' more' : ''));
    ui.make.disabled = !f.list.length || !!f.bad.length || f.list.length > MAX || !c.canPay;
    put(ui.make, 'Make this circle, once, for about ' + cost(G.make + G.maker * f.list.length));

    var n = seats(); ui.rides.input.disabled = !r.waiting; if (!r.waiting && s.rides) { s.rides = false; } ui.rides.input.checked = s.rides;
    put(ui.busText, !r.waiting ? 'Nobody is waiting for a ride at this moment.'
      : (r.waiting === 1 ? '1 person is' : r.waiting.toLocaleString('en-US') + ' people are') + ' waiting for a ride. You would pay their gas, up to ' + cost(G.rider) + ' each. Their LUV goes to them, not to you.' + (s.rides ? '' : ' Off: your transaction carries nobody.'));
    ui.step.hidden = !s.rides; put(ui.seats, plural(n, 'seat', 'seats')); ui.less.disabled = n <= 1; ui.more.disabled = n >= Math.min(r.waiting, r.seats);

    var mine = gasOf(s.mode), rows = [[s.mode === 'me' ? 'Your redeem' : 'A redeem for yourself', base]];
    if (s.mode === 'share') rows.push(['Your friends add', mine - base]); if (s.mode === 'circle') rows.push(['The circle adds', mine - base]);
    if (n) rows.push([plural(n, 'rider adds', 'riders add') + ', up to', ridersGas()]);
    rows.push(['You pay', mine + ridersGas(), 1]);
    var gift = s.mode === 'me' && c.free && !n;
    ui.sum.replaceChildren.apply(ui.sum, rows.map(function (x) {
      var d = el('div', x[2] ? 'tot' : ''), v = gift && x[2] ? '$0, the gas is paid for you' : (x[1] < 0 ? '−' : '') + cost(Math.abs(x[1])) + (x[2] && price() && price().usd ? ' (' + inEth(x[1]) + ')' : '');
      d.append(el('dt', '', x[0]), el('dd', 'mono', v)); return d;
    }));
    put(ui.note, gift ? 'Adding friends or riders makes it your own transaction, so you would pay its gas.'
      : s.mode === 'circle' ? 'Each friend then pays about ' + cost(G.collect) + ' to collect, once for everything that has built up. The exact gas is read from Ethereum and shown before your wallet asks.'
        : 'Gas moves from minute to minute. The exact gas is read from Ethereum and shown before your wallet asks.');
    if (document.activeElement !== ui.want.input) ui.want.input.checked = !!r.wanted;
    ui.collect.hidden = !circles;
  }

  // ── what the one button will do ────────────────────────────────────────────
  function plan() {
    if (!ctx || !ctx.home || !ctx.drip.group || !ctx.drip.group.open) return null;
    var n = seats(); if (s.mode === 'me' && !n) return null;                       // the page's own redeem, unchanged
    var f = readFriends(), ok = true, why = '';
    if (s.mode !== 'me' && !myWallet()) { ok = false; why = 'Your account has no wallet to redeem from yet.'; }
    else if (s.mode === 'circle' && !s.circle) { ok = false; why = 'Make the circle first, then redeem into it.'; }
    else if (s.mode === 'share' && (f.bad.length || !f.list.length || f.list.length > MAX)) { ok = false; why = 'Check the list of friends.'; }
    else if (!ctx.canPay) { ok = false; why = 'Open this page in a browser with an Ethereum wallet: you pay the gas for this choice.'; }
    else why = 'You pay about ' + cost(gasOf(s.mode) + ridersGas()) + ' of gas.';
    return { ready: ok, why: why, label: function (luv) {
      return 'Redeem ' + luv + ' LUV' + (s.mode === 'share' ? ' to ' + plural(f.list.length, 'wallet', 'wallets') : s.mode === 'circle' ? (s.circle ? ' to circle ' + s.circle : ' to a circle') : '') + (n ? ', with ' + plural(n, 'rider', 'riders') : '');
    } };
  }
  function encode(v, riders) {
    var x = v.voucher, head = [x.token, BigInt(x.amount), x.redemptionId, BigInt(x.deadline), x.signature], mine;
    if (s.mode === 'share') mine = DROP.encodeFunctionData('redeemAndShare', head.concat([readFriends().list.map(function (f) { return (BigInt(f.n) << 160n) | BigInt(f.a); })]));
    else if (s.mode === 'circle') mine = DROP.encodeFunctionData('redeemToCircle', head.concat([ctx.drip.group.circles, BigInt(s.circle)]));
    else mine = DROP.encodeFunctionData('redeemWithSignature', [x.recipient].concat(head));
    if (!riders.length) return mine;
    return DROP.encodeFunctionData('multicall', [[mine, DROP.encodeFunctionData('redeemBatch', [riders.map(function (r) { return [r.recipient, r.token, BigInt(r.amount), r.redemptionId, BigInt(r.deadline), r.signature]; })])]]);
  }
  async function send(o) {
    if (s.mode !== 'me' && E.getAddress(o.from) !== myWallet()) {
      o.say('Only the wallet that owns this redeem can turn it toward friends. Connect ' + short(myWallet()) + ', or choose Just me.'); return null;
    }
    var v = await o.post('/airdrop/drip/voucher', {}), want = seats(), riders = [];
    if (Number(await o.eth.request({ method: 'eth_chainId' })) !== Number(v.chainId)) { o.say('Your wallet is on another network. Switch to Ethereum mainnet and press Redeem again.'); return null; }
    if (want) { try { riders = (await o.post('/airdrop/bus/board', { seats: want })).riders || []; } catch (e) { riders = []; } }
    var tx = { from: o.from, to: v.to, data: encode(v, riders) }, gas = null;
    try { gas = Number(await o.eth.request({ method: 'eth_estimateGas', params: [tx] })); } catch (e) { o.say('Ethereum would refuse this transaction, so nothing was sent and no gas was spent. Try again in a minute, or choose Just me.'); return null; }
    var who = s.mode === 'share' ? 'your ' + plural(readFriends().list.length, 'wallet', 'wallets') : s.mode === 'circle' ? 'circle ' + s.circle : 'your wallet';
    o.say('Confirm in your wallet. This exact transaction costs about ' + cost(gas) + ' (' + gas.toLocaleString('en-US') + ' gas) and goes to ' + who
      + (want ? riders.length ? ', carrying ' + plural(riders.length, 'rider', 'riders') : '. No rider could board this time' : '') + '.');
    // a quarter more than the estimate: what is not used is not paid
    var hash = await o.eth.request({ method: 'eth_sendTransaction', params: [Object.assign({ gas: '0x' + Math.ceil(gas * 1.25).toString(16) }, tx)] });
    if (s.mode === 'circle') { saved.forEach(function (c) { if (c.id === s.circle) c.fed = 1; }); keep(); }
    return { hash: hash, text: 'Your redeem is on its way to ' + who + (riders.length ? ', with ' + plural(riders.length, 'rider', 'riders') : '') + '.' };
  }

  // ── circles ────────────────────────────────────────────────────────────────
  async function wallet() {
    var h = host(), from = (await h.eth().request({ method: 'eth_requestAccounts' }))[0];
    if (!(await h.ensureChain())) throw new Error('Switch your wallet to Ethereum mainnet, then try again.');
    return { h: h, from: from, rq: function (m, p) { return h.eth().request({ method: m, params: p }); } };
  }
  async function mined(w, hash) {
    for (var i = 0; i < 150; i++) { var r = await w.rq('eth_getTransactionReceipt', [hash]); if (r) return r; await new Promise(function (ok) { setTimeout(ok, 2000); }); }
    throw new Error('Not confirmed yet. Look at the transaction in your wallet before trying again.');
  }
  function fault(e) { return String(e && e.code) === '4001' ? 'Cancelled. Nothing was sent.' : /insufficient funds/i.test(String(e && e.message)) ? 'That wallet doesn’t have enough ETH for the gas.' : String((e && e.message) || 'That did not work.').slice(0, 160); }
  async function makeCircle() {
    var f = readFriends(); ui.make.disabled = true;
    try {
      var w = await wallet(), to = ctx.drip.group.circles;
      w.h.say('Confirm in your wallet: it makes a circle of ' + plural(f.list.length, 'friend', 'friends') + '. The friends and their shares cannot be changed afterwards.');
      var hash = await w.rq('eth_sendTransaction', [{ from: w.from, to: to, data: CIRCLES.encodeFunctionData('create', [f.list.map(function (x) { return x.a; }), f.list.map(function (x) { return x.n; })]) }]);
      w.h.sayTx('Making the circle…', hash);
      var r = await mined(w, hash), id = null;
      (r.logs || []).forEach(function (l) { if (l.address.toLowerCase() !== to.toLowerCase()) return; var p = CIRCLES.parseLog({ topics: l.topics, data: l.data }); if (p && p.name === 'CircleCreated') id = p.args.id.toString(); });
      if (Number(r.status) !== 1 || !id) throw new Error('The circle was not made.');
      saved.push({ id: id, n: f.list.length }); keep(); s.circle = id;
      w.h.say('Circle ' + id + ' is made. Give your friends its number: they collect their shares with it.', true);
    } catch (e) { host().say(fault(e)); }
    changed();
  }
  async function collectShare() {
    var id = ui.ci.value.trim(); if (!/^\d{1,18}$/.test(id)) { ui.ct.textContent = 'Write the circle’s number.'; return; }
    ui.cb.disabled = true;
    try {
      var w = await wallet(), to = ctx.drip.group.circles;
      if (!ui.due) {
        var d = BigInt(await w.rq('eth_call', [{ to: to, data: CIRCLES.encodeFunctionData('due', [BigInt(id), w.from]) }, 'latest']));
        ui.ct.textContent = d ? short(w.from) + ' has ' + (d / 10n ** 18n).toLocaleString('en-US') + ' LUV waiting in circle ' + id + '. Collecting costs about ' + cost(G.collect) + ' of gas.' : 'Nothing is waiting for ' + short(w.from) + ' in circle ' + id + '.';
        ui.due = d || null; ui.cb.textContent = d ? 'Collect it' : 'See my share';
      } else {
        var hash = await w.rq('eth_sendTransaction', [{ from: w.from, to: to, data: CIRCLES.encodeFunctionData('collect', [BigInt(id)]) }]);
        ui.ct.textContent = 'On its way. Waiting for Ethereum…'; var r = await mined(w, hash);
        ui.ct.textContent = Number(r.status) === 1 ? 'Collected. It is in ' + short(w.from) + '.' : 'Ethereum refused it. Nothing was collected.'; ui.due = null; ui.cb.textContent = 'See my share';
      }
    } catch (e) { ui.ct.textContent = fault(e); }
    ui.cb.disabled = false;
  }
  async function askRide(on) {
    try { var r = await host().post('/airdrop/ride', { want: on }); ctx.drip.ride.wanted = r.wanted; } catch (e) { ui.want.input.checked = !on; host().say('That could not be saved. Try again in a moment.'); }
  }

  /** What the participant's own redeem costs, by the same figures as the panel, so the page never shows two prices for one act. */
  function fee(gas, d) {
    if (!(d.group && d.group.open) || !gas) return null;
    var wei = Number(gas.gasNowWei || gas.gasPriceWei) * (G.me + (d.redeemedWei === '0' ? G.meFirst : 0)), eth = wei / 1e18;
    return wei > 0 ? { redeemFeeEth: eth, redeemFeeUsd: gas.ethUsd ? eth * gas.ethUsd : null } : null;
  }

  window.LUVRide = { paint: paint, plan: plan, send: send, fee: fee };
})();
