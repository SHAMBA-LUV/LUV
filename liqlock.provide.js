// SPDX-License-Identifier: Apache-2.0
/* liqlock.provide.js: anyone adds liquidity to the pair, keeps the pool tokens, and locks any share of them for any period.
 * The pool tokens go from the router to the provider's own wallet. This page never holds anything and takes nothing. */
(function () {
  "use strict";
  const { C, el, pad, one, words, call, fmt, parse, show, send, planner } = window.LIQChain, G = window.LIQGate, $ = (i) => document.getElementById(i), P = C.provide;
  if (!P) { $("form").textContent = "Providing liquidity is not set up for this project."; return; }
  let pool = null, mine = null, turn = 0;
  const eth = $("eth"), slip = $("slip"), go = $("go"), sum = $("sum"); $("name").textContent = C.name; $("sym").textContent = P.symbol;
  async function read() {
    const a = G.account(), [r, t0, supply] = await Promise.all([call(C.token, "0x0902f1ac"), one(C.token, "0x0dfe1681"), one(C.token, "0x18160ddd")]), w = words(r), first = t0 === BigInt(P.token); pool = { tok: first ? w[0] : w[1], eth: first ? w[1] : w[0], supply };
    if (a) { const [tok, e, lp, free] = await Promise.all([one(P.token, "0x70a08231" + pad(a)), window.LIQChain.rpc("eth_getBalance", [a, "latest"]), one(C.token, "0x70a08231" + pad(a)), P.feeExempt ? one(P.token, P.feeExempt + pad(a)) : 0n]); mine = { tok, eth: BigInt(e), lp, free: free !== 0n }; } else mine = null;
    $("depth").textContent = `The pool holds ${fmt(pool.eth, 18, 6)} ${P.native} and ${fmt(pool.tok, P.decimals, 0)} ${P.symbol}.`; paint();
  }
  const plan = () => { const e = parse(eth.value), s = Number(slip.value); if (!pool || !e || !pool.eth || !(s > 0 && s <= 50)) return null; const fee = mine && mine.free ? 0 : P.feeBps || 0, full = (e * pool.supply) / pool.eth; return { e, s, fee, tok: (e * pool.tok) / pool.eth, lp: (full * BigInt(10000 - fee)) / 10000n }; };
  function paint() {
    const p = plan(); go.disabled = true; if (!p) { sum.textContent = eth.value ? "Enter an amount, for example 0.01." : ""; go.textContent = "Add liquidity"; return; }
    sum.textContent = `Adds ${fmt(p.e, 18, 6)} ${P.native} and ${fmt(p.tok, P.decimals, 0)} ${P.symbol}. You get about ${show(p.lp)}, ${(Number((p.lp * 1000000n) / (pool.supply + p.lp)) / 10000).toLocaleString("en-US")}% of the pool.`;
    $("cost").textContent = p.fee ? `${P.symbol} takes ${p.fee / 100}% of every transfer to or from a contract, so about ${p.fee / 100}% of what you put in is not yours afterwards, and it takes ${p.fee / 100}% of the ${P.symbol} again when you take the liquidity out.` : "";
    const short = !mine ? "Connect to add liquidity" : p.tok > mine.tok ? `This wallet needs ${fmt(p.tok - mine.tok, P.decimals, 0)} more ${P.symbol}` : p.e + 300000000000000n > mine.eth ? `This wallet needs more ${P.native}` : ""; go.textContent = short || "Add liquidity"; go.disabled = !!short;
  }
  go.addEventListener("click", async () => {
    const p = plan(), a = G.account(), my = ++turn; if (!p || !a) return;
    if ((await one(P.token, "0xdd62ed3e" + pad(a) + pad(P.router))) < p.tok && !(await send(go, "0x095ea7b3" + pad(P.router) + pad(p.tok), `Allow the router to take ${fmt(p.tok, P.decimals, 0)} ${P.symbol}`, P.token))) return;
    if (my !== turn || G.account() !== a) return; go.disabled = true;
    const min = (v) => (v * BigInt(Math.round((100 - p.s) * 100))) / 10000n, now = Math.floor(Date.now() / 1000), head = await window.LIQChain.rpc("eth_getBlockByNumber", ["latest", false]), until = BigInt(Math.max(now, Number(BigInt(head.timestamp))) + 1200);
    const had = mine.lp; if (!(await send(go, "0xf305d719" + pad(P.token) + pad(p.tok) + pad(min(p.tok)) + pad(min(p.e)) + pad(a) + pad(until), `Add ${fmt(p.e, 18, 6)} ${P.native} and ${P.symbol}`, P.router, p.e))) return paint();
    await all(); $("got").textContent = `You received ${show(mine.lp - had)}. They are in your wallet, and you can lock any share of them below.`;
  });
  [eth, slip].forEach((i) => i.addEventListener("input", paint));
  async function all() { try { await read(); $("yours").hidden = !G.account(); if (G.account()) await planner($("split"), all); } catch (e) { $("depth").textContent = `${C.chainName} did not answer (${e.message}). Reload to try again.`; } }
  G.wire($("connect"), $("say"), () => {}, true); G.on((a) => { $("connect").textContent = a ? "Connected" : "CONNECT"; $("got").textContent = ""; all(); });
  all(); G.quiet();
})();
