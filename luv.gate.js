/* luv.gate.js: the OVERLORD gate, and the public liquidity figures on the landing.
 *
 * The gate recognizes one address, bankon.eth. CONNECT asks a wallet who it is; bankon.eth opens the liquidity admin
 * (liqlock.html#desk) and every other address is told that it does not. Nothing is signed to pass it. It decides what this
 * site shows, not what may be done: the locker contract itself lets only a lock's beneficiary extend or redeem it.
 */
(function () {
  "use strict";
  var OVERLORD = "0x10f7Ee226B16bea7f365Dc1eDEF159Fc1957D169", found = [], chosen = null, account = null, subs = [], heard = [];
  addEventListener("eip6963:announceProvider", function (e) {
    var d = e.detail; if (d && d.provider && !found.some(function (x) { return x.info.uuid === d.info.uuid; })) found.push(d);
  });
  dispatchEvent(new Event("eip6963:requestProvider"));
  function wallets() {
    dispatchEvent(new Event("eip6963:requestProvider"));   // ask again: a wallet may have woken up after the page did
    var l = found.map(function (d) { return { name: d.info.name, icon: d.info.icon, p: d.provider }; });
    if (!l.length && window.ethereum) (window.ethereum.providers || [window.ethereum]).forEach(function (p) {
      l.push({ name: p.isBraveWallet ? "Brave Wallet" : p.isRabby ? "Rabby" : p.isCoinbaseWallet ? "Coinbase Wallet" : p.isMetaMask ? "MetaMask" : "Browser wallet", p: p });
    });
    return l;
  }
  function is(a) { return !!a && a.toLowerCase() === OVERLORD.toLowerCase(); }
  function set(a, p) {
    chosen = p || chosen; account = a || null;
    if (p && p.on && heard.indexOf(p) < 0) { heard.push(p); p.on("accountsChanged", function (x) { if (p === chosen) set(mine(x), p); }); }
    subs.forEach(function (f) { f(account, is(account)); });
  }
  function mine(a) { return (a || []).filter(is)[0] || (a || [])[0] || null; }   // bankon.eth, if the wallet shares several
  // a wallet that already knows this site answers without a prompt; nothing pops up on arrival
  async function quiet() {
    await new Promise(function (r) { setTimeout(r, 150); });
    for (var w of wallets()) try {
      var a = mine(await w.p.request({ method: "eth_accounts" })); if (is(a)) { set(a, w.p); return true; }
    } catch (e) { /* locked, or not willing: CONNECT asks */ }
    return false;
  }
  // wallet_requestPermissions always opens the wallet and its account list. eth_requestAccounts alone answers silently
  // with the last account once a wallet knows the site, which looks like a dead button.
  async function ask(p) {
    try { await p.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] }); }
    catch (e) { var c = e && e.code; if (c === 4001 || c === -32002) throw e; }   // refused or already waiting; anything else: not supported
    set(mine(await p.request({ method: "eth_requestAccounts" })), p); return account;
  }
  function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; }
  /** CONNECT: a chooser of every wallet in this browser. bankon.eth goes through; any other account is told so. */
  function wire(btn, say, opened) {
    btn.addEventListener("click", function () {
      if (is(account)) return opened();
      var l = wallets(), box = el("dialog", "gatebox"), note = el("p"), run = 0; note.setAttribute("role", "status");
      box.append(el("h2", "", "Connect"), note);
      l.forEach(function (w) {
        var b = el("button"); b.type = "button";
        if (/^data:image\//.test(w.icon || "")) { var i = el("img"); i.src = w.icon; i.alt = ""; b.append(i); }
        b.append(el("span", "", w.name));
        b.addEventListener("click", async function () {
          var my = ++run; note.textContent = "Open " + w.name + " to continue.";
          try { await ask(w.p); if (my !== run) return; if (is(account)) { box.close(); say.textContent = ""; opened(); } else note.textContent = "That account is not bankon.eth. Choose again."; }
          catch (e) { if (my === run) note.textContent = e && e.code === 4001 ? "Cancelled." : e && e.code === -32002 ? w.name + " is already waiting. Open it from your browser's toolbar." : w.name + " did not connect. Unlock it and try again."; }
        });
        box.append(b);
      });
      if (!l.length) { note.textContent = "No wallet in this browser."; var a = el("a", "w", "Open in the MetaMask app"); a.href = "https://metamask.app.link/dapp/" + location.host + location.pathname; box.append(a); }
      var x = el("button", "x", "Cancel"); x.type = "button"; x.addEventListener("click", function () { box.close(); }); box.append(x);
      box.addEventListener("close", function () { run++; box.remove(); btn.focus(); });
      box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
      document.body.append(box); box.showModal();
    });
  }
  window.LUVGate = { OVERLORD: OVERLORD, wire: wire, quiet: quiet, is: function () { return is(account); }, account: function () { return account; },
    provider: function () { return chosen; }, on: function (f) { subs.push(f); } };

  // ── the landing: the lock and the pair, read from Ethereum by this browser ──
  var card = document.getElementById("liquidity"); if (!card) return;
  var RPC = "https://ethereum-rpc.publicnode.com", LOCKER = "0x111111f70cb3469B5285862d7a4e7Cb53d04f502", PAIR = "0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31", DAY = 86400;
  function pad(v) { return (typeof v === "bigint" ? v.toString(16) : String(v).toLowerCase().replace(/^0x/, "")).padStart(64, "0"); }
  function words(h) { var b = h.slice(2), o = []; for (var i = 0; i < b.length; i += 64) o.push(BigInt("0x" + b.slice(i, i + 64))); return o; }
  async function calls(list) {
    var r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(list.map(function (c, i) { return { jsonrpc: "2.0", id: i, method: "eth_call", params: [{ to: c[0], data: c[1] }, "latest"] }; })) });
    var a = await r.json(); if (!Array.isArray(a)) throw new Error("no answer");
    a.sort(function (x, y) { return x.id - y.id; }); return a.map(function (x) { if (!x.result) throw new Error("no answer"); return words(x.result); });
  }
  function put(k, t) { document.querySelectorAll("[data-liq-" + k + "]").forEach(function (e) { e.textContent = t; }); }
  function date(t) { return new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); }
  async function read() {
    try {
      var h = await calls([[LOCKER, "0x293f2067"], [LOCKER, "0x1f15f418" + pad(PAIR)], [PAIR, "0x18160ddd"]]), n = Number(h[0][0]), inside = h[1][0], all = h[2][0] - 1000n, q = [];
      for (var i = 0; i < n; i++) q.push([LOCKER, "0xe1377a5b" + pad(BigInt(i))], [LOCKER, "0x5f042807" + pad(BigInt(i))]);
      var r = n ? await calls(q) : [], locked = 0n, free = 0n, opens = 0, opened = 0;
      for (i = 0; i < n; i++) { var l = r[2 * i]; if (l[4] !== 0n || l[0] !== BigInt(PAIR)) continue; var t = Number(l[3]); if (r[2 * i + 1][0] !== 0n) { locked += l[2]; opens = Math.max(opens, t); } else { free += l[2]; opened = Math.max(opened, t); } }
      var share = function (v) { return all > 0n ? (Number(v * 10000n / all) / 100).toFixed(2).replace(/\.00$/, "") + "%" : "…"; };
      // the larger part says what the state is; a dust lock does not
      var on = locked > free, none = locked + free === 0n;
      put("share", share(inside)); put("state", none ? "Not in the locker" : on ? "Locked" : "Lock ended");
      put("when", none ? "" : on ? "until " + date(opens) : "on " + date(opened)); put("lp", (Number(inside / 10n ** 12n) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " LP");
      put("say", none ? "The liquidity has been taken out of the locker by the one who locked it." : on ? "Nobody can move it before then, not even the team that locked it." : "It is still in the locker. Until it is extended, bankon.eth can take it out at any time, and nobody else can.");
      put("read", "Read from Ethereum by your browser at " + new Date().toUTCString().slice(17, 22) + " UTC.");
      card.querySelectorAll("[data-liq-state]").forEach(function (e) { e.classList.toggle("ok", on); e.classList.toggle("warn", !on); });
    } catch (e) { put("read", "Ethereum did not answer just now. Trying again in a minute."); }
  }
  read(); setInterval(function () { if (!document.hidden) read(); }, 60000);
  function enter() { location.href = "liqlock.html#desk"; }
  quiet();
  wire(document.getElementById("liqconnect"), document.getElementById("liqsay"), enter);
  function hash() { if (location.hash === "#liquidity") { card.open = true; card.scrollIntoView(); } } hash(); addEventListener("hashchange", hash);
})();
