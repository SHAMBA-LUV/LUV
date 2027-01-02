// SPDX-License-Identifier: Apache-2.0
/* liqlock.chain.js: reading the chain and asking the wallet, for the LIQlock service pages. No dependencies and no key.
 * Everything is simulated as the connected account before the wallet is asked to sign. */
(function () {
  "use strict";
  const C = window.LIQLOCK, G = window.LIQGate, pad = (v) => (typeof v === "bigint" ? v.toString(16) : String(v).toLowerCase().replace(/^0x/, "")).padStart(64, "0");
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = x; return n; };
  const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase(), short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
  const words = (h) => (h.replace(/^0x/, "").match(/.{64}/g) || []).map((w) => BigInt("0x" + w)), adr = (w) => "0x" + w.toString(16).padStart(40, "0");
  const day = (t) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  let n = 0;
  async function rpc(method, params) {
    const r = await fetch(C.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) }), j = await r.json();
    if (j.error) throw Object.assign(new Error(j.error.message), { data: j.error.data }); return j.result;
  }
  const call = (to, data, from, value) => rpc("eth_call", [{ to, data, ...(from ? { from } : {}), ...(value ? { value: "0x" + value.toString(16) } : {}) }, "latest"]);
  const one = async (to, data) => { const w = words(await call(to, data)); if (!w.length) throw new Error("no answer from " + short(to)); return w[0]; };
  const WHY = { "0x8327ed03": "there is no such lock" };
  /** A whole amount as text: thousands separated, `dp` decimals at most, and never rounded up. */
  const fmt = (v, dec = 18, dp = 4) => { const b = 10n ** BigInt(dec), f = (v % b).toString().padStart(dec, "0").slice(0, dp).replace(/0+$/, ""), i = (v / b).toLocaleString("en-US"); return v > 0n && v / b === 0n && !f ? "less than 0." + "0".repeat(dp - 1) + "1" : f ? i + "." + f : i; };
  /** Text to a whole amount. Null when it is not a plain number with at most `dec` decimals. */
  const parse = (t, dec = 18) => { const m = /^(\d+)(?:\.(\d*))?$/.exec(String(t).trim()); return !m || (m[2] || "").length > dec ? null : BigInt(m[1]) * 10n ** BigInt(dec) + BigInt((m[2] || "").padEnd(dec, "0") || "0"); };
  const show = (v) => `${fmt(v, C.decimals)} ${C.unit}`;
  async function locks() {
    const head = await rpc("eth_getBlockByNumber", ["latest", false]), now = Number(BigInt(head.timestamp)), count = Number(await one(C.locker, "0x293f2067")), out = [], from = Math.max(0, count - 300);
    for (let i = count - 1; i >= from; i -= 20) (await Promise.all(Array.from({ length: Math.min(20, i - from + 1) }, (_, k) => i - k).map(async (id) => ({ id, w: words(await call(C.locker, "0xe1377a5b" + pad(BigInt(id)))), on: (await one(C.locker, "0x5f042807" + pad(BigInt(id)))) !== 0n })))).forEach(({ id, w, on }) => {
      const l = { id, token: adr(w[0]), beneficiary: adr(w[1]), amount: w[2], unlockAt: Number(w[3]), withdrawn: w[4] !== 0n, isLocked: on }; if (same(l.token, C.token)) out.push(l); });
    return { now, list: out, older: from };
  }
  async function right() {
    const p = G.provider(), id = "0x" + Number(C.chainId).toString(16); if (!p) throw new Error("connect a wallet first");
    if (BigInt(await p.request({ method: "eth_chainId" })) !== BigInt(C.chainId)) await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: id }] });
    if (BigInt(await p.request({ method: "eth_chainId" })) !== BigInt(C.chainId)) throw new Error("the wallet is not on " + C.chainName); return p;
  }
  /** Simulate, sign, wait for the block. True only when it was mined and did not revert. */
  async function send(btn, data, what, to, value = 0n) {
    const box = document.getElementById("log"), line = el("p", "fine", `${what}: checking…`), from = G.account(); box.prepend(line); btn.disabled = true;
    try {
      try { await call(to, data, from, value); } catch (e) { const d = typeof e.data === "string" ? e.data.slice(0, 10) : ""; line.textContent = `${what}: not sent. ${WHY[d] || e.message}`; return false; }
      const p = await right(); line.textContent = `${what}: confirm in your wallet.`;
      const hash = await p.request({ method: "eth_sendTransaction", params: [{ from, to, data, ...(value ? { value: "0x" + value.toString(16) } : {}) }] }), a = el("a", "", "see it on the explorer");
      a.href = `${C.explorer}/tx/${hash}`; a.target = "_blank"; a.rel = "noopener"; line.textContent = `${what}: sent, `; line.append(a, el("span", "", ". Waiting for the block…"));
      for (let i = 0; i < 90; i++) { await new Promise((r) => setTimeout(r, 4000)); const rc = await rpc("eth_getTransactionReceipt", [hash]); if (rc) { const ok = rc.status === "0x1"; line.lastChild.textContent = ok ? ". Done." : ". It failed, and nothing changed."; return ok; } }
      line.lastChild.textContent = ". Not in a block yet. Look in your wallet before trying again."; return false;
    } catch (e) { line.textContent = `${what}: ${e && e.code === 4001 ? "cancelled." : e.message || e}`; return false; } finally { btn.disabled = false; }
  }
  /** The planner (liqlock.split.js) for whoever is connected. */
  async function planner(box, reload) {
    const a = G.account(); box.replaceChildren(); if (!a) return;   // another account's plan never stays on screen
    const [held, L] = await Promise.all([one(C.token, "0x70a08231" + pad(a)), locks()]); if (G.account() !== a) return;
    window.LIQSplit.mount(box, { account: a, token: C.token, locker: C.locker, chainId: C.chainId, locks: L.list, balance: held, now: L.now, show, call, send: (b, d, w, to) => send(b, d, w, to), provider: () => G.provider(), reload });
  }
  window.LIQChain = { C, el, pad, same, short, words, adr, day, rpc, call, one, fmt, parse, show, locks, send, planner };
})();
