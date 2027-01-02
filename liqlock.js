// SPDX-License-Identifier: Apache-2.0
// liqlock.js — the public page for the SHAMBA LUV liquidity locker.
// Self-contained: no library, no build step. Selectors are hardcoded from the verified ABI; every
// number is an eth_call your browser makes. Reading needs no wallet.
//
// v5 (2026-11-28): the page says what the chain says. A matured lock is shown as matured, never as
// "locked", and the beneficiary is treated as a client of the locker: its options (redeem · extend ·
// lock afresh) are simulated against Ethereum as the beneficiary would
// send them. v8 (2027-01-02): those options are the liquidity admin, behind the OVERLORD gate (luv.gate.js);
// the locks, their state and the proof stay public. The contract itself accepts only a lock's beneficiary.
// Contract source + tests: https://github.com/SHAMBA-LUV/liq-locker
"use strict";

const RPC = "https://ethereum-rpc.publicnode.com";
const LOCKER = "0x111111f70cb3469B5285862d7a4e7Cb53d04f502";
const PAIR = "0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31";
const LUV = "0x2711111111683B8708cb9a48cBf36a51315F8254";
const TREASURY = "0x10f7Ee226B16bea7f365Dc1eDEF159Fc1957D169";
const EXPLORER = "https://etherscan.io";
const ROUTER = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D"; // Uniswap V2 router (the token's own constant)
// liquidity_zap — the forced lock as a service (SHAMBA-LUV/liq-locker src/liquidity_zap.sol, published with its deploy).
// Tested on a mainnet fork against this pair and this locker; NOT DEPLOYED until the OVERLORD signs.
// Set the address here once it is deployed and verified; until then the forced-lock option says so.
const ZAP = null;
const DAY = 86400;
const DEFAULT_DAYS = 90;            // DEFAULT_LOCK_DURATION
const MAX_DAYS = 73050;             // MAX_LOCK_DURATION (≈ 200 years)

// selectors, from the Etherscan-verified ABI (cast sig)
const SEL = {
  lock_count: "0x293f2067",           // lock_count()
  total_locked: "0x1f15f418",         // total_locked(address)
  lock_at: "0xe1377a5b",              // lock_at(uint256) → (token, beneficiary, amount, unlock_at, withdrawn)
  time_remaining: "0x5c036855",       // time_remaining(uint256) → (seconds_left, blocks_left)
  is_locked: "0x5f042807",            // is_locked(uint256)
  totalSupply: "0x18160ddd",
  balanceOf: "0x70a08231",
  allowance: "0xdd62ed3e",            // allowance(address,address)
  // writes — the beneficiary's options
  withdraw: "0x2e1a7d4d",             // withdraw(uint256)
  extend_default: "0xb6b4d7e5",       // extend_default(uint256)          +90 d on the CURRENT maturity
  extend_by: "0x670b98b6",            // extend_by(uint256,uint256)       +seconds on the CURRENT maturity
  lock_for: "0xa7864665",             // lock_for(address,uint256,uint256,address)
  approve: "0x095ea7b3",              // approve(address,uint256)
  locks_of: "0xdb83f4ca",             // locks_of(address) → uint256[]
  getReserves: "0x0902f1ac",          // pair: (reserve0 = LUV, reserve1 = WETH, ts)
  isExcludedFromFee: "0x5342acb4",    // LUV: isExcludedFromFee(address)
  addLiquidityETH: "0xf305d719",      // router: addLiquidityETH(token, amountTokenDesired, amountTokenMin, amountETHMin, to, deadline)
  add_and_lock: "0xf85f0861",         // zap: add_and_lock(token_amount, token_min, eth_min, duration, beneficiary, deadline)
};
const ERRORS = {
  "0xb06bc0f2": "not_beneficiary — only the lock's beneficiary can do this",
  "0x65032c6a": "still_locked — the gates have not both passed",
  "0x09a15552": "already_withdrawn",
  "0x7d7fec23": "not_shortenable — a lock can only be made longer",
  "0x4eccc25f": "bad_unlock_time",
  "0xf8fc8df4": "duration_too_long — beyond the 200-year horizon",
  "0xf79efaa8": "timestamp_overflow",
  "0x73c4b506": "amount_zero",
  "0x9fc29c60": "zero_address",
};

const TRAIL = [
  { label: "deploy — Create3d → the locker, at a deterministic every-chain address",
    hash: "0x113ba138d140f7ec0ca75c8697d69b7e8a931d508515ded6cee1523c5627f38d", block: 25822914 },
  { label: "approve — the pair permits the locker to pull LP",
    hash: "0xf2ab3e27efd82cee3cc57c17397119a57d2d6b8615304405f12d1451a963c422", block: 25827621 },
  { label: "lock #0 — 0.001 LP, the dust rehearsal, 90 days",
    hash: "0x30748af283c482f0bc8746e53f9f40ce1496ed4c6e64c46d5839a25f03670b72", block: 25827695 },
  { label: "lock #1 — THE FULL POSITION: 16,419,484.36 LP, 100% of circulating liquidity, 90 days",
    hash: "0xc2c3c73d2bfa216807e900abb17eff4a98808b45768cf11f23e829e52a10390d", block: 25827873 },
  { label: "maturity — both locks matured 2026-11-22 (21:21 and 21:57 UTC), by plan: a live test of redemption and/or continuation",
    hash: null, block: null },
];

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const link = (href, text) => {
  const a = el("a", "lk", text);
  a.href = href; a.target = "_blank"; a.rel = "noopener";
  return a;
};
const pad = (v) => (typeof v === "bigint" ? v.toString(16) : String(v).toLowerCase().replace(/^0x/, "")).padStart(64, "0");
const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const utc = (t) => new Date(t * 1000).toUTCString().replace(" GMT", " UTC");
const day = (t) => new Date(t * 1000).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

async function rpc(method, params) {
  const res = await fetch(RPC, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) { const e = new Error(json.error.message || "rpc error"); e.data = json.error.data; throw e; }
  return json.result;
}
const call = (to, data, from) => rpc("eth_call", [from ? { from, to, data } : { to, data }, "latest"]);
const words = (hex) => {
  const b = hex.replace(/^0x/, "");
  return Array.from({ length: b.length / 64 }, (_, i) => BigInt("0x" + (b.slice(i * 64, i * 64 + 64) || "0")));
};
const addr = (w) => "0x" + w.toString(16).padStart(40, "0");

// full-width integer → human units at 18 decimals; rounding is display-only
function fmt18(v, places = 6) {
  const neg = v < 0n; if (neg) v = -v;
  const whole = v / 10n ** 18n;
  const frac = (v % 10n ** 18n).toString().padStart(18, "0").slice(0, places);
  return `${neg ? "-" : ""}${whole}${places ? "." + frac : ""}`;
}
const lp = (v) => `${fmt18(v, v < 10n ** 18n ? 6 : 3)} LP`;

// v7 (2026-12-31): the locker takes any token, so the page can lock gold and bitcoin as well as LP.
// Symbol and decimals were read from each contract on Ethereum on 2026-12-31 (symbol(), decimals()).
const WBTC = "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599";
const PAXG = "0x45804880De22913dAFE09f4980848ECE6EcbAf78";
const XAUT = "0x68749665FF8D2d112Fa859AA293F07A622782F38";
const TOKENS = [
  { a: WBTC, sym: "WBTC", dec: 8, what: "bitcoin (WBTC)" },
  { a: PAXG, sym: "PAXG", dec: 18, what: "gold (PAXG)" },
  { a: XAUT, sym: "XAUt", dec: 6, what: "gold (XAUt)" },
];
// the pool tokens of the two pairs luv.newpair.js opens, so a lock of them reads by name
const LP_TOKENS = [
  { a: "0xF3990eA1C1BB1F583b9Dd2A01F6719bC0E885726", sym: "LUV/PAXG LP", dec: 18 },
  { a: "0x082AE3004546153af5bb3C16900a443B460BD962", sym: "LUV/WBTC LP", dec: 18 },
];
const tokenOf = (a) => [...TOKENS, ...LP_TOKENS].find((t) => same(t.a, a));
// exact: integer units → decimal text, nothing rounded
function fmtUnits(v, dec) {
  const base = 10n ** BigInt(dec);
  const frac = dec ? (v % base).toString().padStart(dec, "0").replace(/0+$/, "") : "";
  return `${v / base}${frac ? "." + frac : ""}`;
}
// exact: decimal text → integer units; refuses anything it would have to round
function toUnits(txt, dec) {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(String(txt).trim());
  if (!m) throw new Error("write the amount as a plain number, like 0.5");
  const frac = m[2] || "";
  if (frac.length > dec) throw new Error(`this token has ${dec} decimal places, no more`);
  return BigInt(m[1]) * 10n ** BigInt(dec) + BigInt(frac.padEnd(dec, "0") || "0");
}
// a locked amount in its own token's units; LP reads exactly as before
const amt = (token, v) => {
  if (same(token, PAIR)) return lp(v);
  const t = tokenOf(token);
  return t ? `${fmtUnits(v, t.dec)} ${t.sym}` : `${v} units of ${short(token)}`;
};
const YEARS7 = 2557, YEARS140 = 51135;   // 7 × 365.25 and 140 × 365.25 days, rounded up to whole days
const LONG_DAYS = 3650;                  // past ten years the page asks for the number to be typed again

// simulate a write exactly as `from` would send it; never signs anything
async function simulate(from, data, to = LOCKER) {
  try { await call(to, data, from); return { ok: true, why: "would succeed" }; }
  catch (e) {
    const d = typeof e.data === "string" ? e.data : (e.data && e.data.data) || "";
    return { ok: false, why: ERRORS[String(d).slice(0, 10)] || e.message };
  }
}

/* ── state ──────────────────────────────────────────────────────────────────── */
let LOCKS = [], NOW = 0, ACCOUNT = null, ACCOUNT_LP = 0n, DESK_KEY = "";

async function readLocks() {
  const [count] = words(await call(LOCKER, SEL.lock_count));
  const out = [];
  for (let id = 0n; id < count; id++) {
    const w = words(await call(LOCKER, SEL.lock_at + pad(id)));
    const [secsLeft, blocksLeft] = words(await call(LOCKER, SEL.time_remaining + pad(id)));
    const isLocked = words(await call(LOCKER, SEL.is_locked + pad(id)))[0] !== 0n;
    out.push({ id, token: addr(w[0]), beneficiary: addr(w[1]), amount: w[2], unlockAt: Number(w[3]),
               withdrawn: w[4] !== 0n, isLocked, secsLeft, blocksLeft });
  }
  return out;
}

async function refresh() {
  try {
    const head = await rpc("eth_getBlockByNumber", ["latest", false]);
    NOW = Number(BigInt(head.timestamp));
    const block = Number(BigInt(head.number));
    LOCKS = await readLocks();
    const [inLocker] = words(await call(LOCKER, SEL.total_locked + pad(PAIR)));
    const [supply] = words(await call(PAIR, SEL.totalSupply));
    const [treasuryLP] = words(await call(PAIR, SEL.balanceOf + pad(TREASURY)));
    const circulating = supply - 1000n; // MINIMUM_LIQUIDITY is burned at pair creation

    const live = LOCKS.filter((l) => !l.withdrawn && same(l.token, PAIR));
    const under = live.filter((l) => l.isLocked).reduce((s, l) => s + l.amount, 0n);
    const matured = live.filter((l) => !l.isLocked).reduce((s, l) => s + l.amount, 0n);
    const pctOf = (v) => circulating > 0n ? Number(v) / Number(circulating) * 100 : 0;
    const pctTxt = (p) => p === 0 ? "0 %" : p < 0.01 ? `${p.toExponential(1)} %` : `${p.toFixed(2)} %`;

    // the headline is the chain's word, in every state
    const h1 = $("s-h1");
    if (matured > 0n) h1.innerHTML = "The lock has <em>matured</em>.<br>The liquidity is still in the locker.";
    else if (under > 0n) h1.innerHTML = "The liquidity is <em>locked</em>.<br>Check it yourself.";
    else if (LOCKS.length) h1.innerHTML = "The liquidity was <em>redeemed</em>.<br>Check it yourself.";
    $("s-locked").textContent = lp(under);
    $("s-matured").textContent = lp(matured);
    $("s-pct").textContent = pctTxt(pctOf(under));
    $("s-locks").textContent = String(LOCKS.length);
    $("s-treasury").textContent =
      `In the locker, exactly: ${inLocker} LP wei (${pctTxt(pctOf(inLocker))} of all withdrawable LP) — ` +
      `${under} under lock, ${matured} matured and claimable by the beneficiary. ` +
      `The treasury wallet holds ${fmt18(treasuryLP, 3)} LP outside the locker (${treasuryLP} wei).`;
    $("s-read").textContent = `read live from Ethereum at block ${block.toLocaleString("en-US")}, ${utc(NOW)} — refreshes every minute`;

    // the maturity notice — only while something has matured and is still in the locker
    const m = $("maturity");
    m.hidden = matured === 0n;
    if (matured > 0n) {
      const ml = live.filter((l) => !l.isLocked);
      $("m-what").innerHTML = "";
      $("m-what").append(
        el("b", null, `${ml.length === 1 ? "Lock" : "Locks"} ${ml.map((l) => "#" + l.id).join(" and ")} matured on ${day(Math.max(...ml.map((l) => l.unlockAt)))}`),
        ` and ${ml.length === 1 ? "has" : "have"} been neither withdrawn nor extended. ${lp(matured)} — ` +
        `${pctTxt(pctOf(matured))} of all withdrawable LP — is still in the locker, claimable by the beneficiary ` +
        `${short(ml[0].beneficiary)} alone.`);
    }

    renderLocks(LOCKS);
    const key = LOCKS.map((l) => `${l.id}:${l.withdrawn}:${l.isLocked}:${l.unlockAt}`).join("|") + "|" + ACCOUNT;
    if (!ACCOUNT) return;   // closed: the public figures above are all there is to paint
    if (key !== DESK_KEY) { DESK_KEY = key; await renderDesk(); } else resimulate();
  } catch (e) {
    $("s-read").textContent = `read failed: ${e.message} — the chain is the source; reload to try again`;
  }
}

function renderLocks(locks) {
  const box = $("locks");
  box.replaceChildren();
  if (!locks.length) { box.append(el("p", "fine", "no locks yet")); return; }
  for (const l of locks) {
    const head = el("div", "head");
    head.append(el("span", "dot"), el("span", "kicker", `LOCK #${l.id}`));
    head.append(el("span", l.withdrawn ? "net state-muted" : l.isLocked ? "net state-ok" : "net state-warn",
      l.withdrawn ? "redeemed (withdrawn)" : l.isLocked ? "🔒 LOCKED" : "⏳ MATURED — in the locker, claimable"));
    box.append(head);
    const grid = el("div", "grid");
    const cell = (label, value, cls) => {
      const c = el("div", "cell");
      c.append(el("span", "label", label), el("span", "value " + (cls || ""), value));
      return c;
    };
    const overdue = !l.isLocked && !l.withdrawn ? ((NOW - l.unlockAt) / DAY).toFixed(1) + " d ago" : null;
    grid.append(
      cell("Amount", amt(l.token, l.amount), "green"),
      cell(l.isLocked ? "Opens" : "Opened", day(l.unlockAt)),
      cell(l.isLocked ? "Days left" : "Matured", l.isLocked ? (Number(l.secsLeft) / DAY).toFixed(1) : overdue || "—", "big goldc"),
      cell("Gates", l.blocksLeft > 0n ? "time + block height" : "time"));
    box.append(grid);
    box.append(el("p", "fine", `Exactly ${l.amount} ${same(l.token, PAIR) ? "LP wei" : "base units of " + ((tokenOf(l.token) || {}).sym || l.token)} · beneficiary ${l.beneficiary} · unlock ${utc(l.unlockAt)}`));
  }
}

/* ── the beneficiary's desk ─────────────────────────────────────────────────── */
// Built only behind the gate. Every option is simulated `from` the beneficiary, and the button arms
// only when the connected wallet is the address the contract would accept.
const SIMS = []; // [{ node, from, data(), to }]

function option(title, tag, desc, controls, sim) {
  const o = el("div", "opt");
  const t = el("div", "t", title); t.append(el("small", null, tag));
  o.append(t, el("div", "d", desc));
  const row = el("div", "row"); controls.forEach((c) => row.append(c));
  const s = el("span", "sim", "simulating…"); row.append(s);
  o.append(row);
  if (sim) SIMS.push(Object.assign({ node: s }, sim));
  return o;
}
function button(label, primary, armed, onClick) {
  const b = el("button", "act" + (primary ? " primary" : ""), label);
  b.type = "button"; b.disabled = !armed; b.addEventListener("click", () => onClick(b));
  return b;
}

async function renderDesk() {
  const box = $("opts");
  box.replaceChildren(); SIMS.length = 0;
  const live = LOCKS.filter((l) => !l.withdrawn);
  if (!live.length) box.append(el("p", "fine", "No open locks: every lock has been redeemed. Lock afresh below."));

  for (const l of live) {
    const mine = same(ACCOUNT, l.beneficiary);
    const h = el("div", "head"); h.append(el("span", "kicker", `LOCK #${l.id} · ${amt(l.token, l.amount)} · ${l.isLocked ? "locked to " + day(l.unlockAt) : "matured " + day(l.unlockAt)}`));
    box.append(h);

    // 1 · redeem
    box.append(option("Redeem", "withdraw(" + l.id + ")",
      l.isLocked ? `Opens ${utc(l.unlockAt)}. Until then nobody can redeem it — the beneficiary included.`
                 : `The ${same(l.token, PAIR) ? "LP" : (tokenOf(l.token) || {}).sym || "token"} returns to the beneficiary ${short(l.beneficiary)}, to the last unit. The lock is closed for good; continuing afterwards means a new lock (below).`,
      [button("redeem", false, mine && !l.isLocked, (b) => send(b, SEL.withdraw + pad(l.id), `redeem lock #${l.id}`))],
      { from: l.beneficiary, data: () => SEL.withdraw + pad(l.id) }));

    // 2 · continue: +90 days on the current maturity
    const plus90 = l.unlockAt + DEFAULT_DAYS * DAY;
    const stillPast = plus90 <= NOW;
    box.append(option("Continue — extend 90 days", "extend_default(" + l.id + ")",
      `New maturity ${utc(plus90)}. Extensions add to the current maturity, not to today, so extending late never shortens a lock.` +
      (stillPast ? " That date is already past: the lock would stay matured — use a longer extension below." : ""),
      [button("extend +90 d", true, mine && !stillPast, (b) => send(b, SEL.extend_default + pad(l.id), `extend lock #${l.id} to ${day(plus90)}`))],
      { from: l.beneficiary, data: () => SEL.extend_default + pad(l.id) }));

    // 3 · continue: any length, from the current maturity
    const inp = el("input", "inp"); inp.type = "number"; inp.min = "1"; inp.max = String(MAX_DAYS); inp.step = "1";
    // default: ninety days from today, expressed as days past the current maturity
    inp.value = String(l.isLocked ? 365 : Math.ceil((NOW - l.unlockAt) / DAY) + DEFAULT_DAYS);
    const target = () => l.unlockAt + Math.max(0, Math.floor(Number(inp.value) || 0)) * DAY;
    const lbl = el("span", "fine", ""); lbl.style.margin = "0";
    const btn = button("extend", false, false, (b) => send(b, SEL.extend_by + pad(l.id) + pad(BigInt(Math.floor(Number(inp.value)) * DAY)), `extend lock #${l.id} to ${day(target())}`));
    const sync = () => {
      const t = target(), ok = t > NOW && Number(inp.value) >= 1;
      lbl.textContent = `days past the current maturity → ${ok ? utc(t) : "still in the past — the contract would accept it, this page will not send it"}`;
      btn.disabled = !(mine && ok);
    };
    inp.addEventListener("input", () => { sync(); resimulate(); });
    sync();
    box.append(option("Continue — extend by any length", "extend_by(" + l.id + ", days × 86400)",
      "Up to the 200-year horizon. The contract accepts an extension whose new date is still in the past (it can only refuse a shorter one); this page refuses to send one, so an extension always re-locks.",
      [inp, lbl, btn],
      { from: l.beneficiary, data: () => SEL.extend_by + pad(l.id) + pad(BigInt(Math.max(1, Math.floor(Number(inp.value) || 1)) * DAY)) }));
  }

  // 4 · lock afresh — open to any LP holder, the beneficiary included
  const holder = ACCOUNT || TREASURY;
  const [bal] = words(await call(PAIR, SEL.balanceOf + pad(holder)));
  ACCOUNT_LP = ACCOUNT ? bal : 0n;
  const dInp = el("input", "inp"); dInp.type = "number"; dInp.min = "1"; dInp.max = String(MAX_DAYS); dInp.value = String(DEFAULT_DAYS);
  const lockBtn = button("approve + lock", true, !!ACCOUNT && bal > 0n, (b) => lockAfresh(b, bal, Number(dInp.value)));
  const lh = el("div", "head"); lh.append(el("span", "kicker", "LOCK AFRESH")); box.append(lh);
  box.append(option("Lock", "approve(locker) → lock_for(pair, amount, days, self)",
    `Any LP holder can lock their own LP here, for 1 day to 200 years; the beneficiary is the one who locks. ` +
    `${ACCOUNT ? "Your wallet" : "The treasury wallet"} holds ${lp(bal)} outside the locker` +
    (bal === 0n ? " — redeem first, or add liquidity, to have something to lock." : " — all of it would be locked.") +
    " Two signatures: the approval, then the lock.",
    [dInp, el("span", "fine", "days"), lockBtn], null));
  box.lastChild.querySelector(".sim").textContent = bal > 0n ? "simulated at signing time" : "nothing to lock yet";

  // 5 · lock gold or bitcoin — the same locker, another token (v7)
  const gh = el("div", "head"); gh.append(el("span", "kicker", "LOCK GOLD OR BITCOIN")); box.append(gh);
  const tSel = el("select", "inp");
  for (const t of TOKENS) { const op = el("option", null, t.what); op.value = t.a; tSel.append(op); }
  const aInp = el("input", "inp"); aInp.type = "text"; aInp.inputMode = "decimal"; aInp.placeholder = "amount"; aInp.autocomplete = "off";
  const gDays = el("input", "inp"); gDays.type = "number"; gDays.min = "1"; gDays.max = String(MAX_DAYS); gDays.step = "1"; gDays.value = String(YEARS7);
  const again = el("input", "inp"); again.type = "text"; again.inputMode = "numeric"; again.placeholder = "type the days again"; again.autocomplete = "off";
  const gLbl = el("span", "fine", "");
  tSel.style.width = "auto"; again.style.width = "11em";
  const gBtn = button("approve + lock", true, !!ACCOUNT, (b) => lockToken(b, tSel.value, aInp.value, Number(gDays.value), again.value));
  const preset = (label, d) => button(label, false, true, () => { gDays.value = String(d); gSync(); });
  let gHeld = null;
  const gSync = () => {
    const t = tokenOf(tSel.value), d = Math.floor(Number(gDays.value));
    const okDays = d >= 1 && d <= MAX_DAYS;
    again.hidden = !(okDays && d > LONG_DAYS);
    gLbl.textContent = (gHeld === null ? "" : `${ACCOUNT ? "your wallet" : "the treasury"} holds ${fmtUnits(gHeld, t.dec)} ${t.sym} · `) +
      (okDays ? `${d} days → opens ${day(NOW + d * DAY)}` + (d > LONG_DAYS ? ". A lock can be made longer, never shorter. Type the number of days again to confirm." : "")
              : `choose 1 to ${MAX_DAYS} days`);
  };
  const gRead = async () => {
    gHeld = null; gSync();
    try { gHeld = words(await call(tSel.value, SEL.balanceOf + pad(ACCOUNT || TREASURY)))[0]; } catch (e) { gHeld = null; }
    gSync();
  };
  tSel.addEventListener("change", gRead);
  [gDays, again].forEach((x) => x.addEventListener("input", gSync));
  box.append(option("Lock gold or bitcoin", "approve(locker) → lock_for(token, amount, days, self)",
    "The locker holds any token, not only LP. Choose the token, write the amount, choose the term. " +
    "The one who locks is the beneficiary: only that address can extend the lock, or take the tokens back when it opens. " +
    "Two signatures: the approval, then the lock. Nothing is sent before it has been simulated against Ethereum.",
    [tSel, aInp, preset("7 years", YEARS7), preset("140 years", YEARS140), gDays, el("span", "fine", "days"), again, gBtn, gLbl], null));
  box.lastChild.querySelector(".sim").textContent = "simulated at signing time";
  gRead();

  resimulate();
}

let simTimer = null;
function resimulate() {
  clearTimeout(simTimer);
  simTimer = setTimeout(async () => {
    for (const s of SIMS) {
      const r = await simulate(s.from, s.data(), s.to);
      s.node.className = "sim " + (r.ok ? "ok" : "no");
      s.node.textContent = (r.ok ? "✓ simulated as the beneficiary: " : "✗ simulated as the beneficiary: ") + r.why;
    }
  }, 250);
}

/* ── signing — only ever on the visitor's click, in the visitor's wallet ─────── */
function log(node) { $("txlog").prepend(node); }

// The OVERLORD gate (luv.gate.js): the controls are built only while bankon.eth is the connected wallet, and are taken
// away again when it is not. The contract is the real lock: it refuses anyone but a lock's beneficiary.
const GATE = window.LUVGate;
async function gate(account, isOverlord) {
  ACCOUNT = isOverlord ? account : null; DESK_KEY = "";
  $("admin").hidden = $("addliq").hidden = !isOverlord;
  $("connect").hidden = isOverlord;
  if (!isOverlord) { $("opts").replaceChildren(); $("add-body").replaceChildren(); SIMS.length = 0; $("gate-what").hidden = false; $("who").textContent = "Closed."; return; }
  $("gate-what").hidden = true; $("who").textContent = "bankon.eth recognized. Reading the locks…";
  await refresh(); await showRoles();
  if (location.hash === "#desk") $("desk").scrollIntoView();
}
async function onEthereum() {
  const p = GATE.provider();
  if (await p.request({ method: "eth_chainId" }) !== "0x1") await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x1" }] });
  if (await p.request({ method: "eth_chainId" }) !== "0x1") throw new Error("switch the wallet to Ethereum mainnet first");
}

async function send(btn, data, what, to = LOCKER) {
  btn.disabled = true;
  const line = el("div", null, `${what}: simulating as ${short(ACCOUNT)}…`); log(line);
  try {
    const sim = await simulate(ACCOUNT, data, to);
    if (!sim.ok) { line.textContent = `${what}: not sent — ${sim.why}`; btn.disabled = false; return false; }
    line.textContent = `${what}: waiting for your signature…`;
    await onEthereum();
    const hash = await GATE.provider().request({ method: "eth_sendTransaction", params: [{ from: ACCOUNT, to, data }] });
    line.textContent = `${what}: sent · `; line.append(link(`${EXPLORER}/tx/${hash}`, hash.slice(0, 22) + "… ↗"), " · waiting for the block…");
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      const rc = await rpc("eth_getTransactionReceipt", [hash]);
      if (rc) {
        const ok = rc.status === "0x1";
        line.lastChild.textContent = ok ? ` · ✓ mined in block ${Number(BigInt(rc.blockNumber))}` : " · ✗ reverted";
        DESK_KEY = ""; await refresh(); await showRoles();
        btn.disabled = false;
        return ok;
      }
    }
    line.lastChild.textContent = " · not mined yet — reload later; the chain will say";
  } catch (e) { line.textContent = `${what}: ${e.message || e}`; }
  btn.disabled = false;
  return false;
}

async function lockAfresh(btn, amount, days) {
  days = Math.floor(days);
  if (!(days >= 1 && days <= MAX_DAYS)) { log(el("div", null, `lock: choose 1 to ${MAX_DAYS} days`)); return; }
  const [allow] = words(await call(PAIR, SEL.allowance + pad(ACCOUNT) + pad(LOCKER)));
  if (allow < amount) {
    const ok = await send(btn, SEL.approve + pad(LOCKER) + pad(amount), `approve the locker for ${lp(amount)}`, PAIR);
    if (!ok) return;
  }
  await send(btn, SEL.lock_for + pad(PAIR) + pad(amount) + pad(BigInt(days * DAY)) + pad(ACCOUNT), `lock ${lp(amount)} for ${days} days`);
}

// v7: lock a token that is not the LP (gold, bitcoin). Same locker call as lockAfresh, with that token's address.
async function lockToken(btn, token, amountTxt, days, typedAgain) {
  const t = tokenOf(token);
  if (!ACCOUNT || !t) { log(el("div", null, "lock: connect a wallet first")); return; }
  days = Math.floor(days);
  if (!(days >= 1 && days <= MAX_DAYS)) { log(el("div", null, `lock: choose 1 to ${MAX_DAYS} days`)); return; }
  if (days > LONG_DAYS && String(typedAgain).trim() !== String(days)) {
    log(el("div", null, `lock: ${days} days is ${(days / 365.25).toFixed(1)} years and cannot be shortened. Type ${days} in the second box to confirm.`)); return;
  }
  let amount;
  try { amount = toUnits(amountTxt, t.dec); } catch (e) { log(el("div", null, `lock: ${e.message}`)); return; }
  if (amount === 0n) { log(el("div", null, "lock: the amount is zero")); return; }
  const [held] = words(await call(token, SEL.balanceOf + pad(ACCOUNT)));
  if (held < amount) { log(el("div", null, `lock: this wallet holds ${fmtUnits(held, t.dec)} ${t.sym}, less than ${fmtUnits(amount, t.dec)}`)); return; }
  const what = `${fmtUnits(amount, t.dec)} ${t.sym}`;
  const [allow] = words(await call(token, SEL.allowance + pad(ACCOUNT) + pad(LOCKER)));
  if (allow < amount) {
    // Tether-style tokens refuse to change a non-zero approval: clear it first
    if (allow > 0n && !(await send(btn, SEL.approve + pad(LOCKER) + pad(0n), `clear the old approval of ${t.sym}`, token))) return;
    if (!(await send(btn, SEL.approve + pad(LOCKER) + pad(amount), `approve the locker for ${what}`, token))) return;
  }
  await send(btn, SEL.lock_for + pad(token) + pad(amount) + pad(BigInt(days * DAY)) + pad(ACCOUNT),
    `lock ${what} for ${days} days, to ${day(NOW + days * DAY)}`);
}

/* ── who is connected: the roles the chain gives this address ───────────────── */
async function showRoles() {
  if (!ACCOUNT) return;
  const [lpBal] = words(await call(PAIR, SEL.balanceOf + pad(ACCOUNT)));
  const [luvBal] = words(await call(LUV, SEL.balanceOf + pad(ACCOUNT)));
  const ids = words(await call(LOCKER, SEL.locks_of + pad(ACCOUNT))).slice(2).map(String);
  const live = LOCKS.filter((l) => same(l.beneficiary, ACCOUNT) && !l.withdrawn);
  const lockedLp = live.filter((l) => same(l.token, PAIR)).reduce((t, l) => t + l.amount, 0n);   // v7: LP only; other tokens are listed by the desk
  const roles = [];
  if (lockedLp > 0n) roles.push(`LP OWNER — ${lp(lockedLp)} in the locker (lock${live.length > 1 ? "s" : ""} ${live.filter((l) => same(l.token, PAIR)).map((l) => "#" + l.id).join(", ")})`);
  if (lpBal > 0n) roles.push(`LP OWNER — ${lp(lpBal)} in your wallet, unlocked`);
  if (ids.length && !live.length) roles.push(`past beneficiary of lock${ids.length > 1 ? "s" : ""} #${ids.join(", #")} (redeemed)`);
  if (luvBal > 0n) roles.push(`LUV holder — ${fmt18(luvBal, 0)} LUV`);
  const who = $("who"); who.replaceChildren();
  who.append(el("b", null, short(ACCOUNT)), " · ");
  if (!roles.length) who.append("no LP, no lock, no LUV yet — every option is visible; add liquidity below to become an LP owner");
  roles.forEach((r, i) => { if (i) who.append(" · "); who.append(el("span", r.startsWith("LP OWNER") ? "state-ok" : "state-muted", r)); });
  if (live.length) who.append(el("div", "fine", "Your locks' options above are armed: redeem at maturity, or continue by extending."));
  renderAdd();
}

/* ── add to the liquidity: keep it, lock it, or have it locked for you ──────── */
let RES = null, FEE = { you: false, zap: false };
async function readPool() {
  const w = words(await call(PAIR, SEL.getReserves));
  RES = { luv: w[0], eth: w[1] };
  if (ACCOUNT) FEE.you = words(await call(LUV, SEL.isExcludedFromFee + pad(ACCOUNT)))[0] !== 0n;
  if (ZAP) FEE.zap = words(await call(LUV, SEL.isExcludedFromFee + pad(ZAP)))[0] !== 0n;
}
const toWei = (x) => { const [w, f = ""] = String(x).trim().split("."); return BigInt(w || "0") * 10n ** 18n + BigInt((f + "0".repeat(18)).slice(0, 18) || "0"); };

async function renderAdd() {
  const box = $("add-body"); if (!box || !ACCOUNT) return;
  await readPool();
  box.replaceChildren();
  const eth = el("input", "inp"); eth.type = "text"; eth.value = "0.01"; eth.style.width = "8em";
  const days = el("input", "inp"); days.type = "number"; days.min = "1"; days.max = String(MAX_DAYS); days.value = String(DEFAULT_DAYS);
  const slip = el("input", "inp"); slip.type = "number"; slip.min = "1"; slip.max = "50"; slip.value = "10"; slip.style.width = "5em";
  const mode = el("select", "inp"); mode.style.width = "auto";
  [["keep", "keep the LP — unlocked, in my wallet"], ["lock", "add, then lock it (optional lock)"], ["force", "forced lock — one transaction, the LP never touches my wallet"]]
    .forEach(([v, t]) => { const o = el("option", null, t); o.value = v; mode.append(o); });
  const out = el("div", "d");
  const go = button("add liquidity", true, false, (b) => addLiquidity(b, eth.value, Number(days.value), Number(slip.value), mode.value));
  const row1 = el("div", "row"); row1.append(eth, el("span", "fine", "ETH  +  the matching LUV"), slip, el("span", "fine", "% slippage"));
  const row2 = el("div", "row"); row2.append(mode, days, el("span", "fine", "days locked"), go);
  box.append(row1, row2, out);
  const sync = () => {
    let e = 0n; try { e = toWei(eth.value); } catch (_) {}
    const luv = RES && RES.eth > 0n ? RES.luv * e / RES.eth : 0n;
    const m = mode.value;
    days.disabled = m === "keep";
    const taxed = m === "force" ? (FEE.zap ? 0 : 2) : (FEE.you ? 0 : 1);
    const lines = [
      `Adds ${fmt18(e, 4)} ETH and about ${fmt18(luv, 0)} LUV (+ headroom for the fee; what the router does not take comes back) at the pool's ratio right now.`,
      taxed === 0 ? "No transfer fee on this path: the sender is fee-exempt." :
        `LUV is fee-on-transfer: about 5% of the LUV leg goes to the token's fee (3% to holders, 1% to liquidity, 1% to the team)${taxed === 2 ? ", charged twice on the zap path (you → zap, zap → pair) unless the token owner exempts the zap" : ""}. The matching share of the ETH leg stays in the pool, deepening it. Your LP reflects what the pair actually received.`,
      m === "keep" ? "Two signatures at most: approve LUV for the router (once), then add. The LP lands in your wallet, unlocked: you may lock it later here." :
      m === "lock" ? `Up to four signatures: approve LUV, add, approve the LP for the locker, lock for ${days.value} days. Optional means optional: until the last signature the LP is in your wallet and you may stop.` :
        (ZAP ? `Two signatures: approve LUV for the zap (once), then one transaction that adds and locks for ${days.value} days. The LP goes from the pair straight into the lock, with you as the beneficiary.` :
               "Not available yet: the zap contract (liquidity_zap) is written and tested on a mainnet fork against this pair and this locker, and waits for the OVERLORD's deploy signature. Until then, use \"add, then lock\"."),
      m !== "keep" ? `Redemption from maturity: after ${days.value} days the lock appears in the desk above for you alone — redeem it (the LP comes back, to the wei) or continue it (extend from the old maturity). Nobody can open it early, you included.` : "",
    ].filter(Boolean);
    out.replaceChildren(...lines.map((t) => el("p", "body", t)));
    go.disabled = !ACCOUNT || e === 0n || (m === "force" && !ZAP);
    go.textContent = !ACCOUNT ? "connect to add" : m === "force" ? "add + lock (one tx)" : m === "lock" ? "add, then lock" : "add liquidity";
  };
  [eth, days, slip, mode].forEach((x) => x.addEventListener("input", sync));
  sync();
}

async function balanceOf(token, who) { return words(await call(token, SEL.balanceOf + pad(who)))[0]; }

async function addLiquidity(btn, ethTxt, days, slipPct, mode) {
  try {
    const eth = toWei(ethTxt); await readPool();
    days = Math.floor(days); if (mode !== "keep" && !(days >= 1 && days <= MAX_DAYS)) throw new Error(`choose 1 to ${MAX_DAYS} days`);
    const slip = BigInt(Math.min(50, Math.max(1, Math.floor(slipPct || 10))));
    const luv = RES.luv * eth / RES.eth * 110n / 100n;                  // +10% headroom for the fee and drift
    const luvBal = await balanceOf(LUV, ACCOUNT);
    if (luvBal < luv) throw new Error(`needs ~${fmt18(luv, 0)} LUV, wallet holds ${fmt18(luvBal, 0)}`);
    const ethMin = eth * (100n - slip) / 100n;
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);
    const spender = mode === "force" ? ZAP : ROUTER;
    const [allow] = words(await call(LUV, SEL.allowance + pad(ACCOUNT) + pad(spender)));
    if (allow < luv && !(await send(btn, SEL.approve + pad(spender) + pad(luv), `approve ${fmt18(luv, 0)} LUV for the ${mode === "force" ? "zap" : "router"}`, LUV))) return;
    if (mode === "force") {
      await sendValue(btn, ZAP, SEL.add_and_lock + pad(luv) + pad(0n) + pad(ethMin) + pad(BigInt(days * DAY)) + pad(0n) + pad(deadline), eth,
        `add ${fmt18(eth, 4)} ETH + LUV and lock the LP for ${days} days`);
      return;
    }
    const lp0 = await balanceOf(PAIR, ACCOUNT);
    if (!(await sendValue(btn, ROUTER, SEL.addLiquidityETH + pad(LUV) + pad(luv) + pad(0n) + pad(ethMin) + pad(ACCOUNT) + pad(deadline), eth,
      `add ${fmt18(eth, 4)} ETH + LUV to the pair`))) return;
    if (mode === "lock") {
      const got = (await balanceOf(PAIR, ACCOUNT)) - lp0;
      if (got <= 0n) throw new Error("no new LP measured in the wallet");
      await lockAfresh(btn, got, days);
    }
  } catch (e) { log(el("div", null, `add liquidity: ${e.message || e}`)); }
}

// like send(), with ETH attached
async function sendValue(btn, to, data, value, what) {
  btn.disabled = true;
  const line = el("div", null, `${what}: simulating…`); log(line);
  try {
    try { await rpc("eth_call", [{ from: ACCOUNT, to, data, value: "0x" + value.toString(16) }, "latest"]); }
    catch (e) { const d = typeof e.data === "string" ? e.data : ""; line.textContent = `${what}: not sent — ${ERRORS[d.slice(0, 10)] || e.message}`; btn.disabled = false; return false; }
    line.textContent = `${what}: waiting for your signature…`;
    await onEthereum();
    const hash = await GATE.provider().request({ method: "eth_sendTransaction", params: [{ from: ACCOUNT, to, data, value: "0x" + value.toString(16) }] });
    line.textContent = `${what}: sent · `; line.append(link(`${EXPLORER}/tx/${hash}`, hash.slice(0, 22) + "… ↗"), " · waiting for the block…");
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      const rc = await rpc("eth_getTransactionReceipt", [hash]);
      if (rc) { const ok = rc.status === "0x1"; line.lastChild.textContent = ok ? ` · ✓ mined in block ${Number(BigInt(rc.blockNumber))}` : " · ✗ reverted"; DESK_KEY = ""; await refresh(); await showRoles(); btn.disabled = false; return ok; }
    }
    line.lastChild.textContent = " · not mined yet — reload later; the chain will say";
  } catch (e) { line.textContent = `${what}: ${e.message || e}`; }
  btn.disabled = false; return false;
}

function mountStatic() {
  $("c-locker").replaceChildren(link(`${EXPLORER}/address/${LOCKER}#code`, LOCKER));
  $("c-pair").replaceChildren(link(`${EXPLORER}/address/${PAIR}`, PAIR));
  $("c-luv").replaceChildren(link(`${EXPLORER}/token/${LUV}`, LUV));
  const trail = $("trail");
  for (const t of TRAIL) {
    const row = el("div", "trailrow");
    row.append(el("span", "what", t.label));
    const who = el("span", "who");
    if (t.hash) { who.append(`block ${t.block} · `); who.append(link(`${EXPLORER}/tx/${t.hash}`, t.hash.slice(0, 22) + "… ↗")); }
    else who.append("no transaction — maturity is the clock, not a signature");
    row.append(who);
    trail.append(row);
  }
  GATE.wire($("connect"), $("who"), () => {});
  GATE.on(gate);
}

mountStatic();
refresh().then(() => GATE.quiet());
setInterval(refresh, 60_000);
