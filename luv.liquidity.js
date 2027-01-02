// SPDX-License-Identifier: Apache-2.0
/* luv.liquidity.js: the public liquidity card on the landing, and its CONNECT, which opens the liquidity admin. */
(function () {
  "use strict";
  // ── the landing: the lock and the pair, read from Ethereum by this browser ──
  var card = document.getElementById("liquidity"); if (!card) return;
  var C = window.LIQLOCK, RPC = C.rpc, LOCKER = C.locker, PAIR = C.token;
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
  window.LIQGate.quiet();
  window.LIQGate.wire(document.getElementById("liqconnect"), document.getElementById("liqsay"), enter);
  function hash() { if (location.hash === "#liquidity") { card.open = true; card.scrollIntoView(); } } hash(); addEventListener("hashchange", hash);
})();
