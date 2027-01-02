// SPDX-License-Identifier: Apache-2.0
/* liqlock.gate.js: recognizes one address, the OVERLORD named in liqlock.config.js, and opens the admin for it.
 *
 * CONNECT lists every wallet in the browser and the wallet asks which account. Nothing is signed to pass. The gate decides what
 * the page shows, not what may be done: the locker contract lets only a lock's own beneficiary extend it or take it out.
 */
(function () {
  "use strict";
  var C = window.LIQLOCK || {}, OVERLORD = C.overlord || "", NAME = C.overlordName || (OVERLORD ? OVERLORD.slice(0, 6) + "…" + OVERLORD.slice(-4) : "the OVERLORD"), found = [], chosen = null, account = null, subs = [], heard = [];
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
  function is(a) { return !!a && !!OVERLORD && a.toLowerCase() === OVERLORD.toLowerCase(); }
  function set(a, p) {
    chosen = p || chosen; account = a || null;
    if (p && p.on && heard.indexOf(p) < 0) { heard.push(p); p.on("accountsChanged", function (x) { if (p === chosen) set(mine(x), p); }); }
    subs.forEach(function (f) { f(account, is(account)); });
  }
  function mine(a) { return (a || []).filter(is)[0] || (a || [])[0] || null; }   // the OVERLORD, if the wallet shares several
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
  /** CONNECT: a chooser of every wallet in this browser. The OVERLORD goes through; any other account is told so. `any` takes whoever connects. */
  function wire(btn, say, opened, any) {
    btn.addEventListener("click", function () {
      if (!any && is(account)) return opened();
      var l = wallets(), box = el("dialog", "gatebox"), note = el("p"), run = 0; note.setAttribute("role", "status");
      box.append(el("h2", "", "Connect"), note);
      l.forEach(function (w) {
        var b = el("button"); b.type = "button";
        if (/^data:image\//.test(w.icon || "")) { var i = el("img"); i.src = w.icon; i.alt = ""; b.append(i); }
        b.append(el("span", "", w.name));
        b.addEventListener("click", async function () {
          var my = ++run; note.textContent = "Open " + w.name + " to continue.";
          try { await ask(w.p); if (my !== run) return; if (any ? account : is(account)) { box.close(); say.textContent = ""; opened(account); } else note.textContent = "That account is not " + NAME + ". Choose again."; }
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
  window.LIQGate = { OVERLORD: OVERLORD, name: NAME, wire: wire, quiet: quiet, is: function () { return is(account); }, account: function () { return account; },
    provider: function () { return chosen; }, on: function (f) { subs.push(f); } };
})();
