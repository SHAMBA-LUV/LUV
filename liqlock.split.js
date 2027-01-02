// SPDX-License-Identifier: Apache-2.0
/* liqlock.split.js: lock shares of the liquidity for different periods. Shared by the LUV page and the LIQlock service.
 *
 * The locker cannot divide a lock, and nothing opens one early. What it allows is any number of locks, each with its own date.
 * So a plan is: take the tokens from the wallet, or from a lock whose term has ended, and make one lock per part.
 * While the source is still locked the plan is kept in this browser and can be carried out on the day it opens.
 *
 * LIQSplit.mount(box, host). host: { account, token, locker, chainId, locks, balance, now, show(v), call(to, data), send(btn, data, what, to),
 * provider(), reload() }. Every amount is an integer; the last part takes the remainder, so nothing is lost to rounding.
 */
(function () {
  "use strict";
  const S = { lock: "0x702692ae", withdraw: "0x2e1a7d4d", approve: "0x095ea7b3", allowance: "0xdd62ed3e", balanceOf: "0x70a08231" }, DAY = 86400, MAX = 73050 * DAY;
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = x; return n; };
  const pad = (v) => (typeof v === "bigint" ? v.toString(16) : String(v).toLowerCase().replace(/^0x/, "")).padStart(64, "0");
  const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase(), iso = (t) => new Date(t * 1000).toISOString().slice(0, 10), at = (d) => Date.parse(d + "T00:00:00Z") / 1000;
  const day = (t) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const months = (t, n) => { const d = new Date(t * 1000); return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate() + 1) / 1000); };
  const TINT = ["#e3b25f", "#3ff0b0", "#8fa5ff", "#ff7fb0", "#c9a2ff", "#7fd6ff"];
  const PLANS = [["Thirds", [[3334, 3], [3333, 6], [3333, 12]]], ["Quarters", [[2500, 3], [2500, 6], [2500, 9], [2500, 12]]], ["Mostly long", [[1000, 3], [2000, 6], [7000, 24]]]];
  const bps = (txt) => { const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(String(txt).trim()); return m ? Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0")) : 0; };
  const pct = (b) => String(b / 100);

  /** Whole integer amounts for parts in basis points. At 100% the last part takes what rounding left. */
  function amounts(total, parts) {
    const sum = parts.reduce((t, p) => t + p.bps, 0), out = parts.map((p) => (total * BigInt(p.bps)) / 10000n);
    if (sum === 10000 && out.length) out[out.length - 1] += total - out.reduce((t, v) => t + v, 0n);
    return out;
  }

  function mount(box, h) {
    const key = ["liqsplit", h.chainId, h.locker, h.token, h.account].join(":").toLowerCase();
    const load = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }, save = (o) => { try { localStorage.setItem(key, JSON.stringify(o)); } catch (e) { /* private window */ } };
    const lockData = (amt, until) => S.lock + pad(h.token) + pad(amt) + pad(BigInt(until)) + pad(h.account);
    const saved = load(), mine = h.locks.filter((l) => !l.withdrawn && same(l.beneficiary, h.account) && same(l.token, h.token) && l.amount > 0n).sort((a, b) => (a.amount < b.amount ? 1 : -1));
    const src = [...(h.balance > 0n ? [{ id: "wallet", amount: h.balance, from: h.now, text: `this wallet: ${h.show(h.balance)}` }] : []),
      ...mine.map((l) => ({ id: String(l.id), lock: l, amount: l.amount, from: Math.max(h.now, l.unlockAt), text: `lock ${l.id}: ${h.show(l.amount)}, ${l.isLocked ? "opens " + day(l.unlockAt) : "term ended"}` }))];
    box.replaceChildren();
    if (saved.run) return resume(saved.run);
    if (!src.length) { box.append(el("p", "fine", "There is nothing to lock yet: no pool tokens in this wallet or in the locker.")); return; }
    let from = src.find((s) => s.id === saved.from) || src[0], parts = [], once = false;
    const mk = (b, t) => ({ bps: b, until: t });
    const usePlan = (p) => { parts = p[1].map(([b, m]) => mk(b, months(from.from, m))); };
    if (Array.isArray(saved.parts) && saved.parts.length) parts = saved.parts.map((p) => mk(p.bps, p.until)); else usePlan(PLANS[0]);

    const top = el("div", "row"), sel = el("select", "inp"), plans = el("div", "row"), bar = el("div", "sp-bar"), list = el("div", "sp-list"), foot = el("div", "row"), note = el("p", "fine"), sum = el("p", "sp-sum"), addB = el("button", "act quiet", "Add a part"), go = el("button", "act primary"), lab = el("label", "fine", "Lock from");
    sel.id = "sp-from"; lab.htmlFor = "sp-from"; addB.type = go.type = "button"; note.setAttribute("role", "status"); bar.setAttribute("aria-hidden", "true");
    src.forEach((s) => { const o = el("option", null, s.text); o.value = s.id; o.selected = s === from; sel.append(o); });
    sel.addEventListener("change", () => { from = src.find((s) => s.id === sel.value); parts.forEach((p) => { if (p.until <= from.from) p.until = months(from.from, 3); }); rows(); });
    top.append(lab, sel); PLANS.forEach((p) => { const b = el("button", "act quiet", p[0]); b.type = "button"; b.addEventListener("click", () => { usePlan(p); rows(); }); plans.append(b); });
    addB.addEventListener("click", () => { const left = 10000 - parts.reduce((t, p) => t + p.bps, 0); parts.push(mk(Math.max(left, 0), months(parts.length ? Math.max(...parts.map((p) => p.until)) : from.from, 3))); rows(); });
    const onceRow = el("label", "row sp-once"), onceIn = el("input"); onceIn.type = "checkbox"; onceRow.hidden = true; onceRow.append(onceIn, el("span", "fine", "")); onceIn.addEventListener("change", () => { once = onceIn.checked; paint(); });
    foot.append(addB, go); box.append(top, plans, bar, list, sum, onceRow, foot, note);

    function rows() {
      list.replaceChildren();
      parts.forEach((p, i) => {
        const r = el("div", "sp-row"), dot = el("i"), a = el("input", "inp sp-pct"), d = el("input", "inp"), amt = el("span", "sp-amt"), x = el("button", "act quiet", "Remove");
        dot.style.background = TINT[i % TINT.length]; a.inputMode = "decimal"; a.value = pct(p.bps); a.setAttribute("aria-label", `percent in part ${i + 1}`); d.type = "date"; d.value = iso(p.until); d.min = iso(from.from + DAY); d.setAttribute("aria-label", `part ${i + 1} is locked until`); x.type = "button"; x.setAttribute("aria-label", `remove part ${i + 1}`);
        a.addEventListener("input", () => { p.bps = bps(a.value); paint(); }); d.addEventListener("input", () => { p.until = at(d.value) || 0; paint(); }); x.addEventListener("click", () => { parts.splice(i, 1); rows(); });
        const pc = el("span", "sp-in"); pc.append(a, el("span", "fine", "% until")); r.append(dot, pc, d, amt, x); list.append(r);
      });
      paint();
    }
    function check() {
      const t = parts.reduce((s, p) => s + p.bps, 0);
      if (!parts.length) return "Add a part."; if (parts.length > 12) return "Twelve parts at most.";
      if (t > 10000) return `The parts come to ${pct(t)}%. Take off ${pct(t - 10000)}%.`;
      for (let i = 0; i < parts.length; i++) { const p = parts[i]; if (!p.bps) return `Part ${i + 1} needs a percentage.`; if (!(p.until > from.from)) return `Part ${i + 1} needs a day after ${day(from.from)}.`; if (p.until > h.now + MAX) return `Part ${i + 1} is beyond 200 years.`; }
      return amounts(from.amount, parts).some((v) => v === 0n) ? "A part is too small to lock." : "";
    }
    function paint() {
      const a = amounts(from.amount, parts), t = parts.reduce((s, p) => s + p.bps, 0), bad = check(), closed = from.lock && from.lock.isLocked;
      [...list.children].forEach((r, i) => { r.querySelector(".sp-amt").textContent = h.show(a[i]); });
      bar.replaceChildren(...parts.map((p, i) => { const s = el("span"); s.style.cssText = `width:${Math.min(p.bps, 10000) / 100}%;background:${TINT[i % TINT.length]}`; return s; }));
      sum.textContent = t < 10000 ? `${pct(10000 - t)}% is in no part and would stay unlocked in this wallet.` : t === 10000 ? "The parts cover all of it." : "";
      const n = (from.lock ? 1 : 0) + 1 + parts.length;
      go.disabled = !!bad || closed; go.textContent = closed ? `Ready on ${day(from.lock.unlockAt)}` : `Lock in ${parts.length} ${parts.length === 1 ? "part" : "parts"}: ${once ? 1 : n} to sign`;
      note.textContent = bad || (closed ? `Lock ${from.id} cannot be opened or divided before ${day(from.lock.unlockAt)}. This plan is saved in this browser. On that day, come back and sign it.`
        : once ? "Everything happens in one transaction, or nothing does." : from.lock ? "The tokens are in this wallet, unlocked, between the first signature and the last. Finish in one sitting." : "One signature to allow the locker, then one for each part.");
      save({ from: from.id, parts });
    }
    // a wallet that can send several calls as one removes the moment in which the tokens are unlocked
    (async () => {
      try {
        const id = "0x" + Number(h.chainId).toString(16), c = await h.provider().request({ method: "wallet_getCapabilities", params: [h.account, [id]] }), a = c && c[id] && c[id].atomic && c[id].atomic.status;
        if (a !== "supported") return;   // "ready" means the wallet would turn into a contract, and some tokens charge contracts a fee
        onceRow.hidden = false; onceRow.lastChild.textContent = "Sign once for all of it";
      } catch (e) { /* this wallet signs one call at a time */ }
    })();
    go.addEventListener("click", async () => {
      if (check() || (from.lock && from.lock.isLocked)) return;
      const a = amounts(from.amount, parts), run = { from: from.id, amount: String(from.amount), taken: !from.lock, parts: parts.map((p, i) => ({ bps: p.bps, until: p.until, amt: String(a[i]), done: false })) };
      if (!once) { save({ run }); box.replaceChildren(); return resume(run, true); }
      go.disabled = true; note.textContent = "Confirm in your wallet.";
      try {
        const total = a.reduce((t, v) => t + v, 0n), calls = [...(from.lock ? [{ to: h.locker, data: S.withdraw + pad(BigInt(from.id)) }] : []), { to: h.token, data: S.approve + pad(h.locker) + pad(total) }, ...parts.map((p, i) => ({ to: h.locker, data: lockData(a[i], p.until) }))].map((x) => ({ ...x, value: "0x0" }));
        const p = h.provider(), sent = await p.request({ method: "wallet_sendCalls", params: [{ version: "2.0.0", from: h.account, chainId: "0x" + Number(h.chainId).toString(16), atomicRequired: true, calls }] }), id = sent.id || sent;
        note.textContent = "Sent. Waiting for the block…";
        for (let i = 0; i < 120; i++) { await new Promise((r) => setTimeout(r, 3000)); const s = await p.request({ method: "wallet_getCallsStatus", params: [id] }); if (s.status === 200) { save({}); await h.reload(); return; } if (s.status >= 400) throw new Error("it did not go through, and nothing changed"); }
        note.textContent = "Not in a block yet. Look in your wallet before trying again.";
      } catch (e) { note.textContent = e && e.code === 4001 ? "Cancelled. Nothing changed." : "Not done: " + (e.message || e); go.disabled = false; }
    });

    // one signature at a time. The run is kept, so a closed window or a refused signature continues where it stopped.
    async function resume(run, now) {
      const ol = el("ol", "np-steps"), b = el("button", "act primary", "Continue"), n2 = el("p", "fine"), quit = el("button", "act quiet", "Drop this plan"); b.type = quit.type = "button"; n2.setAttribute("role", "status");
      const r = el("div", "row"); r.append(b, quit); box.append(ol, r, n2);
      const total = () => run.parts.filter((p) => !p.done).reduce((t, p) => t + BigInt(p.amt), 0n);
      const draw = () => { ol.replaceChildren(); const L = [...(run.from === "wallet" ? [] : [[`Take ${h.show(BigInt(run.amount))} out of lock ${run.from}`, run.taken]]), ["Allow the locker to take them back", run.allowed || run.parts.every((p) => p.done)], ...run.parts.map((p) => [`Lock ${pct(p.bps)}%, ${h.show(BigInt(p.amt))}, until ${day(p.until)}`, p.done])]; let nx = false;
        L.forEach(([t, d]) => { const li = el("li", d ? "done" : nx ? "" : "next", t); if (d) li.append(el("span", "", " done")); else nx = true; ol.append(li); }); };
      const fail = (t) => { b.disabled = quit.disabled = false; n2.textContent = t; };
      // a public node can be a block behind the one that answered last
      const seen = async (to, data, least) => { for (let i = 0; i < 8; i++) { if (BigInt(await h.call(to, data)) >= least) return true; await new Promise((ok) => setTimeout(ok, 1500)); } return false; };
      const go2 = async () => {
        b.disabled = quit.disabled = true;
        try {
          if (!run.taken) { n2.textContent = "Confirm in your wallet: take the tokens out."; if (!(await h.send(b, S.withdraw + pad(BigInt(run.from)), `Take out lock ${run.from}`, h.locker, true))) return fail("Stopped. Nothing after it was sent."); run.taken = true; save({ run }); draw(); b.disabled = true; }
          if (BigInt(await h.call(h.token, S.allowance + pad(h.account) + pad(h.locker))) < total()) { n2.textContent = "Confirm in your wallet: allow the locker."; if (!(await h.send(b, S.approve + pad(h.locker) + pad(total()), "Allow the locker", h.token, true))) return fail(run.from === "wallet" ? "Stopped." : "Stopped. The tokens are in your wallet, unlocked. Continue to lock them."); }
          run.allowed = true; save({ run }); draw();
          for (const p of run.parts) {
            if (p.done) continue; b.disabled = true;
            if (!(await seen(h.token, S.balanceOf + pad(h.account), BigInt(p.amt))) || !(await seen(h.token, S.allowance + pad(h.account) + pad(h.locker), BigInt(p.amt)))) return fail("This wallet no longer holds enough for the next part. Drop this plan and make a new one.");
            n2.textContent = `Confirm in your wallet: ${pct(p.bps)}% until ${day(p.until)}.`;
            if (!(await h.send(b, lockData(BigInt(p.amt), p.until), `Lock ${pct(p.bps)}% until ${day(p.until)}`, h.locker, true))) return fail("Stopped. What is not locked yet is in your wallet. Continue to lock it.");
            p.done = true; save({ run }); draw();
          }
          save({}); await h.reload();
        } catch (e) { fail("Stopped: " + (e.message || e)); }
      };
      b.addEventListener("click", go2); quit.addEventListener("click", () => { save({}); h.reload(); });
      draw(); if (now) go2(); else n2.textContent = "This plan was started and not finished. Continue where it stopped.";
    }
    rows();
  }
  window.LIQSplit = { mount, amounts };
})();
