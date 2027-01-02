/* luv.newpair.js: open LUV/PAXG or LUV/WBTC on Uniswap V2, from the liquidity admin. Loaded after liqlock.js, whose reads and
 * signing it uses. Built only behind the OVERLORD gate.
 *
 * You say how much gold or bitcoin. The LUV is worked out so both sides are worth the same at the price LUV has now in LUV/WETH,
 * because the first deposit sets a new pair's price and a wrong ratio is money for the first trader who sees it.
 *
 * The order matters. LUV pays reflections into any address that is not excluded, and what a V2 pair holds above its books can
 * be skimmed by anyone. So the pair is created, excluded from reflections (as LUV/WETH is), and only then funded.
 */
(function () {
  "use strict";
  const V2_FACTORY = "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f", ZERO = "0x" + "0".repeat(40);
  const CAP = (1n << 112n) - 1n;                       // the most a V2 pair can hold of one token
  const ETH_USD = "0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419";
  // pair: where the factory puts it (read by eth_call on 2027-01-02). pools: where the token is priced in ETH, the deepest first;
  // both tokens sort before WETH, so they are token0 there. feed: the independent check.
  const PRESETS = {
    paxg: { sym: "PAXG", what: "gold", a: PAXG, dec: 18, pair: "0xF3990eA1C1BB1F583b9Dd2A01F6719bC0E885726", start: "0.01",
      pools: [["v2", "0x9C4Fe5FFD9A9fC5678cFBd93Aa2D4FD684b67C4C"], ["v3", "0x8A7e585048bdA875e64024118c506B14f78166dd"]], feed: "0x214eD9Da11D2fbe465a6fc601a91E62EbEc1a0D6" },
    wbtc: { sym: "WBTC", what: "bitcoin", a: WBTC, dec: 8, pair: "0x082AE3004546153af5bb3C16900a443B460BD962", start: "0.001",
      pools: [["v3", "0xCBCdF9626bC03E24f779434178A73a0B4bad62eD"], ["v3", "0x4585FE77225b41b697C938B018E2Ac67Ac5a20c0"]], feed: "0xF4030086522a5bEEa4988F8cA5B36dbC97BeE88c" },
  };
  const S = { create: "0xc9c65396", getPair: "0xe6a43905", exclude: "0x27334a08", excluded: "0x7d459db3", add: "0xe8e33700", slot0: "0x3850c7bd", round: "0xfeaf968c" };
  const one = async (to, data) => words(await call(to, data))[0];
  const off = (a, b) => b === 0n ? 1 : Math.abs(Number(a) / Number(b) - 1);
  const n18 = (v) => (Number(v / 10n ** 12n) / 1e6);
  const num = (v, d = 2) => v.toLocaleString("en-US", { maximumFractionDigits: d });
  const usd = (v) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // what `amt` of the token is worth in wei of ETH: the first pool, refused unless the second pool and the feed agree
  async function worth(p, amt) {
    const got = [];
    for (const [kind, pool] of p.pools) {
      const w = words(await call(pool, kind === "v2" ? SEL.getReserves : S.slot0));
      got.push(kind === "v2" ? amt * w[1] / w[0] : amt * w[0] * w[0] >> 192n);
    }
    const f = words(await call(p.feed, S.round)), e = words(await call(ETH_USD, S.round));
    const fed = amt * 10n ** BigInt(18 - p.dec) * f[1] / e[1];
    if (off(got[1], got[0]) > 0.015 || off(fed, got[0]) > 0.04) throw new Error(`the sources for the price of ${p.sym} disagree right now, so no amount is offered`);
    return { eth: got[0], usd: Number(e[1]) / 1e8 };
  }

  async function plan(p, amt) {
    const r = words(await call(PAIR, SEL.getReserves)), w = await worth(p, amt), at = addr(await one(V2_FACTORY, S.getPair + pad(LUV) + pad(p.a)));
    if (at !== ZERO && !same(at, p.pair)) throw new Error("the factory names another address for this pair; nothing will be sent");
    const o = { amt, eth: w.eth, ethUsd: w.usd, exists: at !== ZERO, luv: w.eth * r[0] / r[1], luvFirst: BigInt(LUV) < BigInt(p.a) };
    o.held = await one(LUV, SEL.balanceOf + pad(ACCOUNT)); o.have = await one(p.a, SEL.balanceOf + pad(ACCOUNT));
    o.okToken = await one(p.a, SEL.allowance + pad(ACCOUNT) + pad(ROUTER)); o.okLuv = await one(LUV, SEL.allowance + pad(ACCOUNT) + pad(ROUTER));
    o.excluded = await one(LUV, S.excluded + pad(p.pair)) !== 0n;
    if (o.exists) {
      const q = words(await call(p.pair, SEL.getReserves)); o.inLuv = o.luvFirst ? q[0] : q[1]; o.inToken = o.luvFirst ? q[1] : q[0];
      o.lp = await one(p.pair, SEL.balanceOf + pad(ACCOUNT)); o.okLp = await one(p.pair, SEL.allowance + pad(ACCOUNT) + pad(LOCKER));
      // once it has reserves the pair's own ratio is used, and only while it agrees with the LUV/WETH price
      if (o.inLuv > 0n && o.inToken > 0n) { const own = amt * o.inLuv / o.inToken; o.drift = off(own, o.luv); o.luv = own; }
    }
    o.after = (o.inLuv || 0n) + o.luv;
    o.most = o.luv > 0n ? amt * CAP / o.luv : 0n;
    o.stop = o.after > CAP ? `Too much: a Uniswap V2 pool holds at most 5.19 quadrillion LUV. At today's price that is about ${shown(o.most, p)} ${p.sym}.`
      : o.drift > 0.05 ? `The pair's own price is ${(o.drift * 100).toFixed(1)}% away from LUV/WETH. Nothing will be added until they agree.`
      : o.have < amt ? `This wallet holds ${fmtUnits(o.have, p.dec)} ${p.sym}. Get ${fmtUnits(amt - o.have, p.dec)} more first.`
      : o.held < o.luv ? "This wallet does not hold enough LUV." : "";
    return o;
  }
  const shown = (v, p) => Number(fmtUnits(v, p.dec)).toPrecision(3);

  function mount() {
    const card = $("newpair"), box = $("newpair-body"); if (!card || box.childNodes.length) return;
    let P = PRESETS.paxg, O = null, seq = 0, busy = false, added = false, timer = null;
    const tabs = el("div", "row"), amtIn = el("input", "inp"), lockOn = el("input"), days = el("input", "inp"), sum = el("div", "np-sum"), steps = el("ol", "np-steps"), note = el("p", "fine"), go = el("button", "act primary", "Create the pair");
    Object.values(PRESETS).forEach((p) => { const b = el("button", "act", `LUV / ${p.sym}`); b.type = "button"; b.setAttribute("aria-pressed", String(p === P));
      b.addEventListener("click", () => { if (busy) return; P = p; added = locked = false; amtIn.value = p.start; [...tabs.children].forEach((x) => x.setAttribute("aria-pressed", String(x === b))); label(); read(); }); tabs.append(b); });
    amtIn.type = "text"; amtIn.inputMode = "decimal"; amtIn.value = P.start; amtIn.id = "np-amt"; lockOn.type = "checkbox"; lockOn.checked = true; lockOn.id = "np-lock";
    days.type = "number"; days.min = "1"; days.max = String(MAX_DAYS); days.value = String(DEFAULT_DAYS); days.setAttribute("aria-label", "days to lock the new liquidity"); go.type = "button"; note.setAttribute("role", "status");
    const al = el("label", "fine"); al.htmlFor = "np-amt"; const all = el("button", "act", "All I hold"); all.type = "button";
    all.addEventListener("click", () => { if (O && !busy) { amtIn.value = fmtUnits(O.have, P.dec); read(); } });
    const buy = link("", ""); const label = () => { al.textContent = `${P.sym} to put in`; buy.textContent = `Get ${P.sym} on Uniswap`; buy.href = `https://app.uniswap.org/swap?chain=mainnet&inputCurrency=ETH&outputCurrency=${P.a}`; };
    const r1 = el("div", "row"), r2 = el("div", "row"), ll = el("label", "fine", "lock the new liquidity for"); ll.htmlFor = "np-lock";
    r1.append(al, amtIn, all, buy); r2.append(lockOn, ll, days, el("span", "fine", "days"), go); box.append(tabs, r1, sum, steps, r2, note); label();

    // every step, in the order it must happen, and whether the chain already has it
    const list = (o) => {
      const d = Math.floor(Number(days.value)), L = [
        { t: "Create the pair", d: o.exists, run: (b) => send(b, S.create + pad(LUV) + pad(P.a), `create LUV/${P.sym}`, V2_FACTORY) },
        { t: "Keep reflections out of it, so nobody can skim them", d: o.excluded, run: (b) => send(b, S.exclude + pad(P.pair), `exclude LUV/${P.sym} from reflections`, LUV) },
        { t: `Allow Uniswap to take ${fmtUnits(o.amt, P.dec)} ${P.sym}`, d: added || o.okToken >= o.amt, run: (b) => send(b, SEL.approve + pad(ROUTER) + pad(o.amt), `allow ${P.sym}`, P.a) },
        { t: `Allow Uniswap to take ${num(n18(o.luv), 0)} LUV`, d: added || o.okLuv >= o.luv, run: (b) => send(b, SEL.approve + pad(ROUTER) + pad(o.luv * 102n / 100n), "allow LUV", LUV) },
        { t: "Put both in together", d: added, add: true, run: (b) => send(b, S.add + pad(LUV) + pad(P.a) + pad(o.luv) + pad(o.amt) + pad(o.luv * 99n / 100n) + pad(o.amt * 99n / 100n) + pad(ACCOUNT) + pad(BigInt(NOW0() + 1200)), `put ${fmtUnits(o.amt, P.dec)} ${P.sym} and LUV into the pair`, ROUTER) }];
      if (lockOn.checked) L.push(
        { t: "Allow the locker to take the pool tokens", d: added && o.lp > 0n && o.okLp >= o.lp || added && locked, run: (b) => send(b, SEL.approve + pad(LOCKER) + pad(o.lp), `allow the locker to take LUV/${P.sym} LP`, P.pair) },
        { t: `Lock them for ${d} days`, d: added && locked, run: async (b) => (locked = await send(b, SEL.lock_for + pad(P.pair) + pad(o.lp) + pad(BigInt(d * DAY)) + pad(ACCOUNT), `lock LUV/${P.sym} LP for ${d} days`)) });
      return L;
    };
    const NOW0 = () => Math.floor(Date.now() / 1000);
    let locked = false;
    function paint() {
      const o = O; sum.replaceChildren(); steps.replaceChildren(); if (!o) return;
      const cell = (a, b, c) => { const x = el("div", "cell"); x.append(el("span", "label", a), el("span", "value goldc", b), el("span", "fine", c)); return x; };
      const v = n18(o.eth) * o.ethUsd, g = el("div", "grid");
      const first = cell(`First token: ${o.luvFirst ? "LUV" : P.sym}`, "", ""), A = [`${num(n18(o.luv), 0)} LUV`, `worth ${usd(v)}`], B = [`${fmtUnits(o.amt, P.dec)} ${P.sym}`, `worth ${usd(v)}`], [x, y] = o.luvFirst ? [A, B] : [B, A];
      first.children[1].textContent = x[0]; first.children[2].textContent = x[1];
      g.append(first, cell(`Second token: ${o.luvFirst ? P.sym : "LUV"}`, y[0], y[1]), cell("The pair, both sides", usd(2 * v), `${(Number((added ? o.inLuv : o.after) * 1000n / CAP) / 10).toFixed(1)}% of the LUV this pool can hold`)); sum.append(g);
      const at = el("p", "fine", o.exists ? "The pair exists: " : "The pair will be at "); at.append(link(`${EXPLORER}/address/${P.pair}`, P.pair)); sum.append(at);
      let next = false; for (const s of list(o)) { const li = el("li", s.d ? "done" : next ? "" : "next", s.t); if (s.d) li.append(el("span", "fine", " done")); else next = true; steps.append(li); }
      const left = list(o).filter((s) => !s.d).length;
      go.textContent = !left ? "Finished" : added ? `Continue: ${left} to sign` : o.inLuv > 0n ? `Add to the pair: ${left} to sign` : `Create the pair: ${left} to sign`;
      go.disabled = busy || !left || (!added && !!o.stop) || !daysOk();
      note.textContent = busy ? note.textContent : !left ? `LUV/${P.sym} is open.` : added ? "The liquidity is in. Continue with the lock." : o.stop || (!daysOk() ? `Choose 1 to ${MAX_DAYS} days.` : o.after > CAP / 2n ? "This fills more than half of what the pool can hold. When it is full, nobody can sell LUV into it." : "Both sides are worth the same at the price LUV has now in LUV/WETH. You can stop after any step and continue later.");
    }
    const daysOk = () => !lockOn.checked || (Number(days.value) >= 1 && Number(days.value) <= MAX_DAYS);
    async function read() {
      const my = ++seq; if (!ACCOUNT) return;
      try { const a = toUnits(amtIn.value, P.dec); if (a <= 0n) throw new Error("write how much to put in"); const o = await plan(P, a); if (my === seq) { O = o; paint(); } }
      catch (e) { if (my === seq) { O = null; paint(); go.disabled = true; note.textContent = String(e.message || e); } }
    }
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    go.addEventListener("click", async () => {
      if (busy || !O) return; busy = true; [amtIn, days, lockOn, all].forEach((x) => { x.disabled = true; });
      const a = O.amt;
      try {
        for (let guard = 0; guard < 9; guard++) {
          O = await plan(P, a); if (!added && O.stop) throw new Error(O.stop);
          const i = list(O).findIndex((s) => !s.d); if (i < 0) break; const s = list(O)[i];
          paint(); go.disabled = true; note.textContent = `${s.t}: confirm in your wallet.`;
          const before = O.lp || 0n;
          if (!(await s.run(go))) throw new Error(`Stopped at: ${s.t}. Nothing after it was sent. Press the button to continue.`);
          if (s.add) { added = true; for (let k = 0; k < 12 && (await one(P.pair, SEL.balanceOf + pad(ACCOUNT))) <= before; k++) await pause(1500); }
          else for (let k = 0; k < 12; k++) { O = await plan(P, a); if (list(O)[i].d) break; await pause(1500); }   // wait until the node answers with it
        }
        busy = false;
      } catch (e) { busy = false; await read(); note.textContent = String(e.message || e); }
      [amtIn, days, lockOn, all].forEach((x) => { x.disabled = false; });
      const keep = note.textContent; if (!keep.startsWith("Stopped")) paint();
      go.disabled = !O || !list(O).some((s) => !s.d) || (!added && !!O.stop);
    });
    amtIn.addEventListener("input", () => { clearTimeout(timer); added = locked = false; timer = setTimeout(read, 350); });
    [days, lockOn].forEach((x) => x.addEventListener("input", () => { days.disabled = !lockOn.checked; paint(); }));
    read(); clearInterval(mount.t); mount.t = setInterval(() => { if (!busy && !added && !document.hidden) read(); }, 30000);
  }
  window.LUVGate.on((account, ok) => {
    $("newpair").hidden = !ok;
    if (ok) setTimeout(mount, 0); else { clearInterval(mount.t); $("newpair-body").replaceChildren(); }
  });
})();
