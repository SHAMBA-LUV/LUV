// SHAMBA LUV — site.js  (CSP-safe: no inline JS anywhere; same-origin reads only)
"use strict";
(function () {
  // 1. the second hand — LUV's first organ beats at 60 bpm = exactly 1 Hz.
  //    phase = wall clock, so every visitor's hand is in the same place.
  const hand = document.querySelector(".dial .hand");
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (hand) {
    const set = () => { const s = Math.floor(Date.now() / 1000) % 60; hand.style.transform = `translate(-50%,-100%) rotate(${s * 6}deg)`; };
    set();
    if (!reduce) { const tick = () => { set(); setTimeout(tick, 1000 - (Date.now() % 1000)); }; setTimeout(tick, 1000 - (Date.now() % 1000)); }
  }

  // 2. the price line — read from market.json (luv.oracle, same origin). Display only; the pair is the source.
  const fmtUsd = (v) => "$" + Number(v).toFixed(6);   // six decimals of USDC precision
  // the Uniswap quotes for ONE TRILLION LUV from the pair's reserves (V2 x·y=k, 0.3% pool fee, the trade's own impact)
  const quotesFrom = (luv, weth, ethUsd) => { const T = 1e12, buyEth = (weth * T * 1000) / ((luv - T) * 997), sellEth = (weth * T * 997) / (luv * 1000 + T * 997); return { amountLuv: T, buy1T: { eth: buyEth, usd: buyEth * ethUsd }, sell1T: { eth: sellEth, usd: sellEth * ethUsd }, mid1T: { eth: (weth / luv) * T, usd: (weth / luv) * T * ethUsd }, poolFeeBps: 30 }; };
  let prevOneT = null, dayAgo = 0;
  // what one LUV cost in dollars 24 hours ago, from the server's minute-by-minute history (read on arrival, then every ten minutes)
  function readDayAgo() {
    return fetch("market-history.json").then((r) => r.json()).then((h) => {
      const at = Date.now() - 864e5, p = h.points || []; let ref = null;
      for (const q of p) { if (q[0] <= at) ref = q; else break; }
      dayAgo = ref && at - ref[0] < 2 * 36e5 ? ref[1] : 0;   // a gap in the history is no answer
      if (lastShown) paintPrice(lastShown);
    }).catch(() => {});
  }
  let lastShown = null;
  const fmtBig = (n) => { if (n >= 1e12) return (n / 1e12).toFixed(2) + " T"; if (n >= 1e9) return (n / 1e9).toFixed(2) + " B"; return Math.round(n).toLocaleString(); };
  const pct = (x) => (x >= 0 ? "+" : "") + x.toFixed(1) + "%";
  function paintPrice(m) {
    lastShown = m;
    if (!m.quotes && m.reserves && m.reserves.luv > 0 && m.ethUsd > 0) m.quotes = quotesFrom(m.reserves.luv, m.reserves.weth, m.ethUsd);
    const oneT = m.quotes ? m.quotes.buy1T.usd : (m.oneTrillionUsd != null ? m.oneTrillionUsd : m.priceUsd * 1e12);
    document.querySelectorAll("[data-luv-sell]").forEach((el) => (el.textContent = m.quotes ? "sell 1T " + fmtUsd(m.quotes.sell1T.usd) : ""));
    document.querySelectorAll("[data-luv-mid]").forEach((el) => (el.textContent = m.quotes ? "mid " + fmtUsd(m.quotes.mid1T.usd) : ""));
    document.querySelectorAll("[data-luv-1t]").forEach((el) => {
      el.textContent = fmtUsd(oneT);
      if (prevOneT !== null && oneT !== prevOneT) { el.classList.remove("tick-up", "tick-dn"); void el.offsetWidth; el.classList.add(oneT > prevOneT ? "tick-up" : "tick-dn"); }
    });
    document.querySelectorAll("[data-luv-one18]").forEach((el) => { if (m.priceUsd > 0) el.textContent = "$" + m.priceUsd.toFixed(18); });
    document.querySelectorAll("[data-luv-one]").forEach((el) => { if (m.priceUsd > 0) el.textContent = "$" + m.priceUsd.toFixed(Math.min(20, 2 - Math.floor(Math.log10(m.priceUsd)))); });
    document.querySelectorAll("[data-luv-tick]").forEach((el) => { if (prevOneT !== null && oneT !== prevOneT) { el.textContent = oneT > prevOneT ? "▲" : "▼"; el.className = "d " + (oneT > prevOneT ? "up" : "dn"); } });
    prevOneT = oneT;
    // the two factors: the pair's own price (moves only on a LUV trade) × ETH/USD (moves all the time)
    document.querySelectorAll("[data-luv-mix]").forEach((el) => (el.textContent = (m.priceNative * 1e18).toFixed(4) + " wei per LUV × ETH $" + Number(m.ethUsd).toFixed(2)));
    document.querySelectorAll("[data-luv-mcap]").forEach((el) => (el.textContent = "$" + Math.round(m.marketCap).toLocaleString()));
    document.querySelectorAll("[data-luv-liq]").forEach((el) => (el.textContent = "$" + Math.round(m.liquidity.usd).toLocaleString()));
    // the pair's two reserves, each side valued in USD, and the two combined (a V2 pair holds equal value on each side)
    if (m.liquidity && m.liquidity.quote > 0) {
      const L = m.liquidity, side = L.quote * Number(m.ethUsd), luvQ = (n) => n >= 1e15 ? (n / 1e15).toFixed(4) + " quadrillion" : fmtBig(n);
      document.querySelectorAll("[data-luv-pool-luv]").forEach((el) => (el.textContent = luvQ(L.base) + " LUV"));
      document.querySelectorAll("[data-luv-pool-eth]").forEach((el) => (el.textContent = L.quote.toFixed(4) + " ETH"));
      document.querySelectorAll("[data-luv-pool-side]").forEach((el) => (el.textContent = "$" + side.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })));
      document.querySelectorAll("[data-luv-pool-total-eth]").forEach((el) => (el.textContent = (L.quote * 2).toFixed(4) + " ETH"));
      document.querySelectorAll("[data-luv-pool-total]").forEach((el) => (el.textContent = "$" + (side * 2).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })));
    }
    // market capitalization = supply × price, priced at the mid (spot) price, not the buy quote; FDV uses everything minted
    // (shown only once market.json has given the burned amount, so the supply is never overstated)
    if (m.burned != null) {
      const minted = m.totalSupply || 111111111111111111, burned = m.burned || 0, sup = minted - burned, q = (n) => (n / 1e15).toFixed(4) + " quadrillion";
      const money = (v) => "$" + Math.round(v).toLocaleString();
      document.querySelectorAll("[data-luv-supply]").forEach((el) => (el.textContent = q(sup) + " LUV"));
      document.querySelectorAll("[data-luv-supply-why]").forEach((el) => (el.textContent = q(minted) + " minted − " + q(burned) + " burned"));
      document.querySelectorAll("[data-luv-spot]").forEach((el) => (el.textContent = "$" + (m.priceUsd * 1e12).toFixed(6) + " per trillion"));
      document.querySelectorAll("[data-luv-mcap2]").forEach((el) => (el.textContent = money(m.priceUsd * sup)));
      document.querySelectorAll("[data-luv-fdv]").forEach((el) => (el.textContent = money(m.priceUsd * minted)));
    }
    document.querySelectorAll("[data-luv-x]").forEach((el) => (el.textContent = m.priceX.toFixed(2) + "x"));
    document.querySelectorAll("[data-luv-wei]").forEach((el) => (el.textContent = (m.priceNative * 1e18).toFixed(2) + " wei"));
    document.querySelectorAll("[data-luv-eth]").forEach((el) => {
      const v = Number(m.ethUsd), prev = el.dataset.prev ? Number(el.dataset.prev) : null;
      el.textContent = "$" + v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      if (prev !== null && v !== prev) { el.classList.remove("tick-up", "tick-dn"); void el.offsetWidth; el.classList.add(v > prev ? "tick-up" : "tick-dn"); const t = el.parentElement.querySelector("[data-luv-eth-tick]"); if (t) { t.textContent = v > prev ? "▲" : "▼"; t.className = v > prev ? "up" : "dn"; } }
      el.dataset.prev = String(v);
    });
    const c = dayAgo > 0 ? (m.priceUsd / dayAgo - 1) * 100 : null;   // in dollars, like the price beside it: it moves with ETH and with LUV's own trades
    document.querySelectorAll("[data-luv-h24]").forEach((el) => { el.textContent = c === null ? "" : pct(c) + " 24h"; el.classList.toggle("up", c !== null && c >= 0); el.classList.toggle("dn", c !== null && c < 0); });
    document.querySelectorAll("[data-luv-block]").forEach((el) => (el.textContent = "block " + (m.chronos && m.chronos.block_number ? m.chronos.block_number.toLocaleString() : "…")));
    document.querySelectorAll("[data-luv-per-usd]").forEach((el) => (el.textContent = fmtBig(1 / m.priceUsd) + " LUV"));
    document.querySelectorAll("[data-luv-at]").forEach((el) => (el.textContent = new Date(m.t).toUTCString().replace(" GMT", " UTC")));
  }
  // how fresh the figures are, said beside them: live from the chain, or the server's last reading. Up to four hours old is
  // fine for a casual look; older than that is said plainly.
  var liveAt = 0, LIVE_FOR = 60000, CASUAL = 4 * 3600 * 1000;
  function paintFresh(m, live) {
    var age = Date.now() - m.t, at = new Date(m.t).toUTCString().slice(5, 22) + " UTC", n = m.chronos && m.chronos.block_number;
    var t = live ? "Live from Ethereum" + (n ? ", block " + n.toLocaleString() : "") + ". Read again every 15 seconds while this page is open." : age <= CASUAL ? "Read from Ethereum at " + at + "." : "Last read at " + at + ", more than four hours ago. Uniswap has the price of this moment.";
    document.querySelectorAll("[data-luv-fresh]").forEach(function (el) { el.textContent = t; });
  }
  function loadPrice() {
    fetch("market.json", { cache: "no-store" }).then((r) => r.json()).then(paintPrice).catch(() => {
      document.querySelectorAll("[data-luv-1t]").forEach((el) => (el.textContent = "priced on Uniswap"));
    });
  }
  // the 15-second tick: the pair's reserves and the USDC/WETH reserves, read straight from Ethereum, laid over the
  // last market.json so the day's change and the market cap keep their fields. The chart page runs its own tick.
  var lastMarket = null, SEED_NATIVE = 1e-17, SEED_WETH = 0.051922968585348276;
  function readReserves() {
    var body = JSON.stringify([
      { jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: "0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31", data: "0x0902f1ac" }, "latest"] },
      { jsonrpc: "2.0", id: 2, method: "eth_call", params: [{ to: "0xB4e16d0168e52d35CaCD2c6185b44281Ec28C9Dc", data: "0x0902f1ac" }, "latest"] },
      { jsonrpc: "2.0", id: 3, method: "eth_blockNumber", params: [] },
      { jsonrpc: "2.0", id: 4, method: "eth_call", params: [{ to: "0xA478c2975Ab1Ea89e8196811F51A7B7Ade33eB11", data: "0x0902f1ac" }, "latest"] },
      { jsonrpc: "2.0", id: 5, method: "eth_call", params: [{ to: "0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640", data: "0x3850c7bd" }, "latest"] }]);
    return fetch("https://ethereum-rpc.publicnode.com", { method: "POST", headers: { "content-type": "application/json" }, body: body }).then(function (r) { return r.json(); }).then(function (rs) {
      rs.sort(function (a, b) { return a.id - b.id; });
      var w = function (hex) { var h = hex.replace(/^0x/, ""), o = []; for (var i = 0; i + 64 <= h.length; i += 64) o.push(Number(BigInt("0x" + h.slice(i, i + 64)))); return o; };
      var a = w(rs[0].result), b = w(rs[1].result), luv = a[0] / 1e18, weth = a[1] / 1e18;
      // ETH/USD = the median of three on-chain markets: V2 USDC/WETH, V2 DAI/WETH, and the V3 USDC/WETH 0.05% pool (moves every block)
      var e1 = (b[0] / 1e6) / (b[1] / 1e18), c = w(rs[3].result), e2 = (c[0] / 1e18) / (c[1] / 1e18);
      var sq = Number(BigInt("0x" + rs[4].result.slice(2, 66))) / Math.pow(2, 96), e3 = 1e12 / (sq * sq);
      var es = [e1, e2, e3].filter(function (x) { return isFinite(x) && x > 0; }).sort(function (x, y) { return x - y; }), med = es[Math.floor(es.length / 2)], ethUsd = (isFinite(e3) && e3 > 0 && Math.abs(e3 / med - 1) < 0.02) ? e3 : med; // the V3 pool leads (it moves every block); the V2 pairs bound it
      var nat = weth / luv, usd = nat * ethUsd;
      var m = lastMarket ? Object.assign({}, lastMarket) : { priceChange: { h24: 0 }, totalSupply: 111111111111111111, burned: null };
      m.t = Date.now(); m.priceUsd = usd; m.priceNative = nat; m.oneTrillionUsd = usd * 1e12; m.ethUsd = ethUsd; m.priceX = nat / SEED_NATIVE;
      m.liquidity = { usd: weth * ethUsd * 2, quote: weth, base: luv }; m.reserves = { luv: luv, weth: weth }; m.quotes = quotesFrom(luv, weth, ethUsd); m.marketCap = usd * ((m.totalSupply || 111111111111111111) - (m.burned || 0));
      m.chronos = { block_number: parseInt(rs[2].result, 16) };
      liveAt = Date.now(); paintPrice(m); paintFresh(m, true);
    }).catch(function () {});
  }
  if (document.querySelector("[data-luv-1t]")) {
    var poll = function () { fetch("market.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (m) { lastMarket = m; if (Date.now() - liveAt < LIVE_FOR) return; paintPrice(m); paintFresh(m, false); }).catch(function () {}); };   // the server's reading, a minute old, never covers a live one
    poll(); setInterval(poll, 60000); if (document.querySelector("[data-luv-h24]")) { readDayAgo(); setInterval(readDayAgo, 600000); }
    if (!document.getElementById("luvchart")) { setTimeout(readReserves, 1500); setInterval(function () { if (!document.hidden) readReserves(); }, 15000); document.addEventListener("visibilitychange", function () { if (!document.hidden) readReserves(); }); }
  }
  document.addEventListener("luv:market", function (e) { if (e.detail) { lastMarket = e.detail; liveAt = Date.now(); paintPrice(e.detail); } });

  // 3. copy the contract address (buttons carry the exact address; the code element is user-select:all as the no-JS fallback)
  document.querySelectorAll(".copybtn[data-copy]").forEach((b) => {
    const label = b.textContent;
    b.addEventListener("click", () => {
      const done = () => { b.textContent = "copied"; b.setAttribute("data-done", "1"); setTimeout(() => { b.textContent = label; b.removeAttribute("data-done"); }, 1800); };
      const text = b.dataset.copy;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => fallback());
      else fallback();
      function fallback() { const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) { b.textContent = "select and copy"; } document.body.removeChild(ta); }
    });
  });

  // 3b. add LUV to a wallet, on any chain LUV is on, or on all of them with one press.
  //     The wallet is found by EIP-6963 (so another wallet that took window.ethereum does not swallow the
  //     request), connected first (a wallet opens no popup for a site it does not know), put on the chain
  //     (offered to the wallet when it does not know it), and only then asked to watch LUV. LUV is never
  //     added while the wallet is on a different chain than the one named. Every refusal is said on the button.
  //     Read from each chain on 2027-01-01: the same address, symbol LUV, 18 decimals, on all ten.
  var LUV_ASSET = { type: "ERC20", options: { address: "0x2711111111683B8708cb9a48cBf36a51315F8254", symbol: "LUV", decimals: 18, image: "https://luv.pythai.net/gfx/luv-128.png" } };
  var LUV_CHAINS = [
    { key: "ethereum", id: 1, name: "Ethereum", coin: "ETH", rpc: "https://ethereum-rpc.publicnode.com", explorer: "https://etherscan.io" },
    { key: "base", id: 8453, name: "Base", coin: "ETH", rpc: "https://mainnet.base.org", explorer: "https://basescan.org" },
    { key: "arbitrum", id: 42161, name: "Arbitrum", coin: "ETH", rpc: "https://arb1.arbitrum.io/rpc", explorer: "https://arbiscan.io" },
    { key: "optimism", id: 10, name: "Optimism", coin: "ETH", rpc: "https://mainnet.optimism.io", explorer: "https://optimistic.etherscan.io" },
    { key: "polygon", id: 137, name: "Polygon", coin: "POL", rpc: "https://polygon-bor-rpc.publicnode.com", explorer: "https://polygonscan.com" },
    { key: "bnb", id: 56, name: "BNB Chain", coin: "BNB", rpc: "https://bsc-dataseed.binance.org", explorer: "https://bscscan.com" },
    { key: "avalanche", id: 43114, name: "Avalanche", coin: "AVAX", rpc: "https://api.avax.network/ext/bc/C/rpc", explorer: "https://snowtrace.io" },
    { key: "hedera", id: 295, name: "Hedera", coin: "HBAR", rpc: "https://mainnet.hashio.io/api", explorer: "https://hashscan.io/mainnet" },
    { key: "injective", id: 1776, name: "Injective", coin: "INJ", rpc: "https://sentry.evm-rpc.injective.network", explorer: "https://blockscout.injective.network" },
    { key: "zerog", id: 16661, name: "0G Aristotle", coin: "0G", rpc: "https://evmrpc.0g.ai", explorer: "https://chainscan.0g.ai" }
  ];
  window.LUV_CHAINS = LUV_CHAINS;
  var found = [];
  window.addEventListener("eip6963:announceProvider", function (e) { var d = e.detail; if (d && d.provider && d.info && !found.some(function (f) { return f.info.uuid === d.info.uuid; })) found.push(d); });
  try { window.dispatchEvent(new Event("eip6963:requestProvider")); } catch (e) { /* old browser */ }
  function metamask() {
    var hit = found.filter(function (f) { return f.info.rdns === "io.metamask" || /^io\.metamask\./.test(f.info.rdns || ""); })[0];
    if (hit) return hit.provider;
    var eth = window.ethereum; if (!eth) return found[0] ? found[0].provider : null;
    var many = Array.isArray(eth.providers) ? eth.providers.filter(function (p) { return p && p.isMetaMask && !p.isBraveWallet; })[0] : null;
    return many || eth;
  }
  var hex = function (n) { return "0x" + Number(n).toString(16); };
  function onChain(eth, c) { return eth.request({ method: "eth_chainId" }).then(function (cur) { return Number(cur) === c.id; }); }
  // Put the wallet on chain c. Resolves true only when the wallet itself reports that chain.
  function toChain(eth, c) {
    return onChain(eth, c).then(function (there) {
      if (there) return true;
      return eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex(c.id) }] })
        .catch(function (e) {
          if (e && (e.code === 4001 || e.code === -32002)) throw e;        // refused, or already asking: say so
          return eth.request({ method: "wallet_addEthereumChain", params: [{
            chainId: hex(c.id), chainName: c.name, rpcUrls: [c.rpc],
            nativeCurrency: { name: c.coin, symbol: c.coin, decimals: 18 }, blockExplorerUrls: [c.explorer]
          }] });
        })
        .then(function () { return onChain(eth, c); });
    });
  }
  function addOn(eth, c) {
    return toChain(eth, c).then(function (there) {
      if (!there) { var e = new Error("the wallet is not on " + c.name); e.code = "WRONG_CHAIN"; throw e; }
      return eth.request({ method: "wallet_watchAsset", params: LUV_ASSET });
    });
  }
  function refusal(e, c) {
    var k = e && e.code;
    return k === 4001 ? "cancelled" : k === -32002 ? "your wallet is waiting: open it" : k === 4100 ? "unlock your wallet, then press again"
      : k === "WRONG_CHAIN" ? "switch your wallet to " + c.name + ", then press again"
      : "the wallet said no" + (e && e.message ? ": " + String(e.message).slice(0, 60) : "");
  }
  // which: nothing or "ethereum" (as before), another chain's key, or "all" for every chain in turn.
  window.LUVAddToWallet = function (say, which) {
    var eth = metamask();
    if (!eth) { var mobile = /Android|iPhone|iPad/i.test(navigator.userAgent); window.open(mobile ? "https://metamask.app.link/dapp/luv.pythai.net" + location.pathname : "https://metamask.io/download/", "_blank", "noopener"); say("no wallet found in this browser", false); return; }
    var list = which === "all" ? LUV_CHAINS : LUV_CHAINS.filter(function (c) { return c.key === (which || "ethereum"); });
    if (!list.length) { say("unknown chain", false); return; }
    say("open your wallet…", null);
    var start = null; var done = []; var missed = [];
    eth.request({ method: "eth_requestAccounts" })
      .then(function () { return eth.request({ method: "eth_chainId" }); })
      .then(function (cur) {
        start = Number(cur);
        // one chain after another: a wallet answers one request at a time
        return list.reduce(function (p, c) {
          return p.then(function (go) {
            if (!go) return false;
            if (list.length > 1) say("LUV on " + c.name + ": confirm in your wallet…", null);
            return addOn(eth, c).then(function (r) { (r ? done : missed).push(c.name); return true; })
              .catch(function (e) {
                if (list.length === 1) throw Object.assign(e || {}, { chain: c });
                missed.push(c.name);
                return !(e && e.code === -32002);          // the wallet is busy: stop asking
              });
          });
        }, Promise.resolve(true));
      })
      .then(function () {
        // after "all chains", put the wallet back where it was
        var back = list.length > 1 && start ? LUV_CHAINS.filter(function (c) { return c.id === start; })[0] : null;
        return back ? toChain(eth, back).catch(function () {}) : null;
      })
      .then(function () {
        if (list.length === 1) say(done.length ? "LUV is in your wallet on " + list[0].name : "not added", !!done.length);
        else say(done.length === list.length ? "LUV is in your wallet on all " + list.length + " chains"
          : done.length ? "LUV added on " + done.join(", ") + ". Not on " + missed.join(", ") : "not added", done.length > 0);
      })
      .catch(function (e) { say(refusal(e, (e && e.chain) || list[0]), false); });
  };
  // Under every "Add LUV to MetaMask" button: one small button per chain, and one for all of them.
  function chainRow(say) {
    var row = document.createElement("span"); row.className = "addluv-chains"; row.setAttribute("role", "group"); row.setAttribute("aria-label", "Add LUV to your wallet on a chain");
    var lbl = document.createElement("span"); lbl.className = "addluv-lbl"; lbl.textContent = "add LUV on"; row.appendChild(lbl);
    LUV_CHAINS.concat([{ key: "all", name: "All " + LUV_CHAINS.length + " chains" }]).forEach(function (c) {
      var b = document.createElement("button"); b.type = "button"; b.className = "addluv-chain" + (c.key === "all" ? " all" : ""); b.textContent = c.name;
      b.title = c.key === "all" ? "Adds LUV to your wallet on every chain, one after another. Your wallet asks you to confirm each." : "Adds LUV (0x2711…8254, 18 decimals) to your wallet on " + c.name + ".";
      b.addEventListener("click", function () { window.LUVAddToWallet(say, c.key); });
      row.appendChild(b);
    });
    return row;
  }
  window.LUVAddChainRow = chainRow;
  document.querySelectorAll(".addmm").forEach(function (b) {
    var label = b.textContent, t = null;
    var say = function (text, ok) { b.textContent = text; if (ok === null) b.removeAttribute("data-done"); else b.setAttribute("data-done", ok ? "1" : "0"); clearTimeout(t); t = setTimeout(function () { b.textContent = label; b.removeAttribute("data-done"); }, ok === null ? 60000 : 7000); };
    b.addEventListener("click", function (ev) { ev.preventDefault(); window.LUVAddToWallet(say); });
    b.insertAdjacentElement("afterend", chainRow(say));
  });
  // the wallet page's own button (its press is wired in luv.dapp.js): the same row under it
  var own = document.getElementById("addtoken2");
  if (own) {
    var ownLabel = own.textContent, ownT = null;
    own.insertAdjacentElement("afterend", chainRow(function (text) { own.textContent = text; clearTimeout(ownT); ownT = setTimeout(function () { own.textContent = ownLabel; }, 7000); }));
  }

  // 4. nav — mark the page you are on
  const here = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav a.link").forEach((a) => { if (a.getAttribute("href") === here) a.setAttribute("aria-current", "page"); });

  // 5. depth meter — how deep the reader has gone (count of open details), for the small readout if present
  const meter = document.querySelector("[data-depth-meter]");
  if (meter) {
    const update = () => { const n = document.querySelectorAll("details[open]").length; meter.textContent = n === 0 ? "the face" : n < 4 ? "into the LUV" : "at the jewels"; };
    document.addEventListener("toggle", update, true); update();
  }
})();
