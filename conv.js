/*! conv.js: the LUV / wei converter. Exact integer arithmetic (BigInt) on the pair's reserves, read from
 *  Ethereum; 18 decimals shown, nothing rounded before display. Mid price: no pool fee, no token fee. */
"use strict";
(function () {
  var box = document.getElementById("conv"); if (!box) return;
  var $ = function (id) { return document.getElementById(id); };
  var PAIR = "0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31", RPC = "https://ethereum-rpc.publicnode.com";
  var E18 = 10n ** 18n, r0 = 0n, r1 = 0n, ethUsd6 = 0n, last = "luv";
  function rpc(method, params) {
    return fetch(RPC, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (j.error) throw new Error(j.error.message); return j.result; });
  }
  // "1,234.5" -> integer with 18 decimals; null when it is not a number
  function parse18(t) {
    t = String(t).replace(/[,\s_]/g, "");
    if (!/^\d*\.?\d*$/.test(t) || t === "" || t === ".") return null;
    var p = t.split("."), f = (p[1] || "").slice(0, 18);
    return BigInt(p[0] || "0") * E18 + BigInt((f + "000000000000000000").slice(0, 18));
  }
  // integer with 18 decimals -> "1,234.500000000000000000"
  function show18(v) {
    var w = (v / E18).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","), f = (v % E18).toString().padStart(18, "0");
    return w + "." + f;
  }
  // USDC has 6 decimals: integer in millionths of a dollar -> "1,234.500000"
  function show6(v) {
    var M = 1000000n;
    return (v / M).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + (v % M).toString().padStart(6, "0");
  }
  function paint() {
    if (r0 === 0n) return;
    // 1 LUV in wei, carried to 18 decimals of a wei: r1 * 1e18 / r0 is wei per LUV, so scale once more by 1e18
    $("conv-rate").textContent = show18(r1 * E18 * E18 / r0) + " wei";
    $("conv-rate-eth").textContent = show18(r1 * E18 / r0) + " ETH";
    var luv, eth;
    if (last === "luv") { luv = parse18($("conv-luv").value); if (luv === null) return; eth = luv * r1 / r0; $("conv-eth").value = show18(eth).replace(/,/g, ""); }
    else { eth = parse18($("conv-eth").value); if (eth === null) return; luv = eth * r0 / r1; $("conv-luv").value = show18(luv).replace(/,/g, ""); }
    $("conv-wei").textContent = eth.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " wei";
    $("conv-usd").textContent = ethUsd6 > 0n ? "$" + show6(eth * ethUsd6 / E18) + " USDC" : "…";
  }
  function read() {
    Promise.all([rpc("eth_call", [{ to: PAIR, data: "0x0902f1ac" }, "latest"]), rpc("eth_blockNumber", [])]).then(function (a) {
      var h = a[0].slice(2); r0 = BigInt("0x" + h.slice(0, 64)); r1 = BigInt("0x" + h.slice(64, 128)); // token0 = LUV, token1 = WETH
      $("conv-at").textContent = "pair reserves at block " + parseInt(a[1], 16).toLocaleString("en-US");
      paint();
    }).catch(function () { $("conv-at").textContent = "could not read the pair just now"; });
  }
  window.addEventListener("luv:market", function (e) { var v = e.detail && Number(e.detail.ethUsd); if (v > 0) { ethUsd6 = BigInt(Math.round(v * 1e6)); paint(); } });
  fetch("market.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (m) { var v = Number(m.ethUsd); if (v > 0 && ethUsd6 === 0n) { ethUsd6 = BigInt(Math.round(v * 1e6)); paint(); } }).catch(function () {});
  $("conv-luv").addEventListener("input", function () { last = "luv"; paint(); });
  $("conv-eth").addEventListener("input", function () { last = "eth"; paint(); });
  read(); setInterval(read, 15000);
})();
