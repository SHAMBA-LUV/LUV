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

const C = window.LIQLOCK;   // liqlock.config.js
const RPC = C.rpc;
const LOCKER = C.locker;
const PAIR = C.token;
const LUV = "0x2711111111683B8708cb9a48cBf36a51315F8254";
const TREASURY = C.overlord;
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
  { label: "lock #1 extended to 15 January 2027, 00:00 UTC, with every pool token still inside",
    hash: "0xe291637258436e44f0d16cb5422f98908c7effa9146c4f9c0e1fa7f56e64a044", block: 26763837 },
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
const date = (t) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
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
const lp = (v) => `${(Number(v / 10n ** 12n) / 1e6).toLocaleString("en-US", { maximumFractionDigits: v < 10n ** 18n ? 6 : 2 })} LP`;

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
    const circulating = supply - 1000n; // MINIMUM_LIQUIDITY is burned at pair creation

    const live = LOCKS.filter((l) => !l.withdrawn && same(l.token, PAIR));
    const sumOf = (a) => a.reduce((t, l) => t + l.amount, 0n);
    const locked = live.filter((l) => l.isLocked), ended = live.filter((l) => !l.isLocked);
    const pct = circulating > 0n ? Number(inLocker * 10000n / circulating) / 100 : 0;
    // the headline is the chain's word; the larger part says what the state is, a test lock does not
    const on = sumOf(locked) > sumOf(ended), none = !live.length, h1 = $("s-h1"), said = on ? locked : ended;
    const at = said.length ? said.reduce((m, l) => (l.amount > m.amount ? l : m)).unlockAt : 0;
    h1.classList.toggle("on", on);
    h1.innerHTML = none ? "The liquidity has been <em>taken out</em>." : on ? "The liquidity is <em>locked</em>." : "The lock has <em>ended</em>. The liquidity is still inside.";
    $("s-say").textContent = none ? "The one who locked it took it back after the lock ended." : on ? "Nobody can move it before the date below, not even the team that locked it."
      : `Until it is extended, ${C.overlordName} can take it out at any time. Nobody else can.`;
    $("s-pct").textContent = `${pct.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
    $("s-lp").textContent = `of the pair's tokens are in the locker: ${lp(inLocker)}`;
    const gap = (on ? (at - NOW) / DAY : (NOW - at) / DAY);
    $("s-date").textContent = none ? "none" : date(at);
    $("s-date-what").textContent = none ? "no lock is open" : on ? `it opens, in ${Math.ceil(gap)} days` : `it ended, ${Math.floor(gap)} days ago`;
    $("s-read").textContent = `Read from Ethereum by your browser at block ${block.toLocaleString("en-US")}, ${utc(NOW).slice(17, 22)} UTC. Updates every minute.`;
    $("maturity").hidden = !ended.length;
    if (ended.length) $("m-what").textContent = `${ended.length === 1 ? "Lock" : "Locks"} ${ended.map((l) => l.id).join(" and ")} ended on ${date(Math.max(...ended.map((l) => l.unlockAt)))}, and ${lp(sumOf(ended))} is still in the locker.`;

    renderLocks(LOCKS);
    const key = LOCKS.map((l) => `${l.id}:${l.withdrawn}:${l.isLocked}:${l.unlockAt}`).join("|") + "|" + ACCOUNT;
    if (!ACCOUNT) return;   // closed: the public figures above are all there is to paint
    if (key !== DESK_KEY) { DESK_KEY = key; await renderDesk(); } else resimulate();
  } catch (e) {
    $("s-read").textContent = `read failed: ${e.message} — the chain is the source; reload to try again`;
  }
}

function renderLocks(locks) {
  const box = $("locks"); box.replaceChildren();
  if (!locks.length) { box.append(el("p", "fine", "No locks yet.")); return; }
  const t = el("table", "locks"), head = el("thead"), hr = el("tr"), body = el("tbody");
  ["Lock", "Holds", "State", "Date"].forEach((x) => hr.append(el("th", null, x))); head.append(hr);
  for (const l of [...locks].sort((a, b) => (a.amount < b.amount ? 1 : -1))) {
    const r = el("tr"), cell = (txt, sub, cls) => { const c = el("td", cls, txt); if (sub) c.append(el("small", null, sub)); r.append(c); };
    cell(`Lock ${l.id}`, l.amount < 10n ** 16n && same(l.token, PAIR) ? "a first small test" : same(l.token, PAIR) ? "LUV/WETH" : "");
    cell(amt(l.token, l.amount), `for ${same(l.beneficiary, TREASURY) ? C.overlordName : short(l.beneficiary)}`);
    cell(l.withdrawn ? "Taken out" : l.isLocked ? "Locked" : "Ended, still inside", "", l.withdrawn ? "state-muted" : l.isLocked ? "state-ok" : "state-warn");
    cell(date(l.unlockAt), l.withdrawn ? "" : l.isLocked ? `opens in ${Math.ceil(Number(l.secsLeft) / DAY)} days` : `${Math.floor((NOW - l.unlockAt) / DAY)} days ago`);
    body.append(r);
  }
  t.append(head, body); box.append(t);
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
  const s = el("span", "sim", "checking…"); row.append(s);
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

  const big = [...live].sort((a, b) => (a.amount < b.amount ? 1 : -1));
  for (const l of big) {
    const mine = same(ACCOUNT, l.beneficiary), dust = same(l.token, PAIR) && l.amount < 10n ** 16n;
    let host = box; if (dust) { host = el("details", "more"); host.append(el("summary", null, `Lock ${l.id}, the small test: ${amt(l.token, l.amount)}`)); box.append(host); }
    // extend: pick the day it opens. The contract adds to the old date, so the page works out the difference.
    const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10), from = Math.max(NOW, l.unlockAt);
    const inp = el("input", "inp"); inp.type = "date"; inp.min = iso(from + DAY); inp.setAttribute("aria-label", "lock until"); inp.value = iso(from + (DEFAULT_DAYS + 1) * DAY);
    const target = () => Date.parse(inp.value + "T00:00:00Z") / 1000, add = () => BigInt(Math.max(1, target() - l.unlockAt || 1));
    const btn = button("Extend", true, false, (b) => send(b, SEL.extend_by + pad(l.id) + pad(add()), `Extend lock ${l.id} to ${date(target())}`));
    const sync = () => { const t = target(); btn.disabled = !(mine && t > from); btn.textContent = t > from ? `Lock until ${date(t)}` : "Choose a later day"; };
    const quick = [["90 days", DEFAULT_DAYS + 1], ["6 months", 184], ["1 year", 366]].map(([t, d]) => { const b = button(t, false, true, () => { inp.value = iso(from + d * DAY); sync(); resimulate(); }); b.classList.add("quiet"); return b; });
    inp.addEventListener("input", () => { sync(); resimulate(); }); sync();
    host.append(option(dust ? "Extend" : `Extend lock ${l.id}: ${amt(l.token, l.amount)}`, "", `${l.isLocked ? "Locked until" : "It ended on"} ${date(l.unlockAt)}. Choose how long from ${l.isLocked ? "then" : "today"}, or any day. It can be made longer later, never shorter.`,
      [...quick, inp, btn], { from: l.beneficiary, data: () => SEL.extend_by + pad(l.id) + pad(add()) }));
    if (!l.isLocked) { const out = el("details", "more"); out.append(el("summary", null, "Take it out instead"), option("Take it out of the locker", "", `All ${amt(l.token, l.amount)} goes back to ${same(l.beneficiary, TREASURY) ? C.overlordName : short(l.beneficiary)} and this lock closes for good. Locking again means a new lock.`,
      [button(`Take out lock ${l.id}`, false, mine, (b) => send(b, SEL.withdraw + pad(l.id), `Take out lock ${l.id}`))], { from: l.beneficiary, data: () => SEL.withdraw + pad(l.id) })); host.append(out); }
  }

  // 4 · lock afresh — open to any LP holder, the beneficiary included
  const holder = ACCOUNT || TREASURY;
  const [bal] = words(await call(PAIR, SEL.balanceOf + pad(holder)));
  ACCOUNT_LP = ACCOUNT ? bal : 0n;
  const dInp = el("input", "inp"); dInp.type = "number"; dInp.min = "1"; dInp.max = String(MAX_DAYS); dInp.value = String(DEFAULT_DAYS);
  const lockBtn = button("Lock", true, !!ACCOUNT && bal > 0n, (b) => lockAfresh(b, bal, Number(dInp.value)));
  const other = el("details", "more"); other.append(el("summary", null, "Lock something else: pool tokens, gold or bitcoin")); box.append(other);
  other.append(option("Pool tokens in this wallet", "approve(locker) → lock_for(pair, amount, days, self)",
    bal === 0n ? "This wallet holds no LUV/WETH pool tokens outside the locker." : `This wallet holds ${lp(bal)}. All of it is locked. Two signatures: the approval, then the lock.`,
    [dInp, el("span", "fine", "days"), lockBtn], null));
  other.lastChild.querySelector(".sim").textContent = "";

  // 5 · lock gold or bitcoin — the same locker, another token (v7)
  const tSel = el("select", "inp");
  for (const t of TOKENS) { const op = el("option", null, t.what); op.value = t.a; tSel.append(op); }
  const aInp = el("input", "inp"); aInp.type = "text"; aInp.inputMode = "decimal"; aInp.placeholder = "amount"; aInp.autocomplete = "off";
  const gDays = el("input", "inp"); gDays.type = "number"; gDays.min = "1"; gDays.max = String(MAX_DAYS); gDays.step = "1"; gDays.value = String(YEARS7);
  const again = el("input", "inp"); again.type = "text"; again.inputMode = "numeric"; again.placeholder = "type the days again"; again.autocomplete = "off";
  const gLbl = el("span", "fine", "");
  tSel.style.width = "auto"; again.style.width = "11em";
  const gBtn = button("Lock", true, !!ACCOUNT, (b) => lockToken(b, tSel.value, aInp.value, Number(gDays.value), again.value));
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
  other.append(option("Gold or bitcoin", "approve(locker) → lock_for(token, amount, days, self)",
    "Choose the token, the amount and the term. Only this wallet can extend the lock, or take the tokens back when it opens. Two signatures: the approval, then the lock.",
    [tSel, aInp, preset("7 years", YEARS7), preset("140 years", YEARS140), gDays, el("span", "fine", "days"), again, gBtn, gLbl], null));
  other.lastChild.querySelector(".sim").textContent = "";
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
      s.node.textContent = r.ok ? "✓ Ethereum would accept this" : "✗ " + r.why;
    }
  }, 250);
}

/* ── signing — only ever on the visitor's click, in the visitor's wallet ─────── */
function log(node) { $("txlog").prepend(node); }

// The OVERLORD gate (luv.gate.js): the controls are built only while bankon.eth is the connected wallet, and are taken
// away again when it is not. The contract is the real lock: it refuses anyone but a lock's beneficiary.
const GATE = window.LIQGate;
async function gate(account, isOverlord) {
  ACCOUNT = isOverlord ? account : null; DESK_KEY = "";
  $("admin").hidden = $("addliq").hidden = $("split").hidden = !isOverlord;
  $("connect").hidden = isOverlord;
  if (!isOverlord) { $("opts").replaceChildren(); $("add-body").replaceChildren(); SIMS.length = 0; $("gate-what").hidden = true; $("who").textContent = ""; return; }
  $("gate-what").hidden = false; $("who").textContent = C.overlordName + " recognized. Reading the locks…";
  await refresh(); await showRoles(); await renderSplit();
  if (location.hash === "#desk") $("desk").scrollIntoView();
}
// shares of the liquidity for different periods (liqlock.split.js)
async function renderSplit() {
  if (!ACCOUNT) { $("split-body").replaceChildren(); return; }
  const [held] = words(await call(PAIR, SEL.balanceOf + pad(ACCOUNT)));
  LIQSplit.mount($("split-body"), { account: ACCOUNT, token: PAIR, locker: LOCKER, chainId: C.chainId, locks: LOCKS, balance: held, now: NOW, show: lp, call, send, provider: () => GATE.provider(),
    reload: async () => { DESK_KEY = ""; await refresh(); await renderSplit(); } });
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
  const who = $("who"); who.replaceChildren(el("b", null, C.overlordName), ` connected. It holds ${(Number(luvBal / 10n ** 18n) / 1e15).toLocaleString("en-US", { maximumFractionDigits: 2 })} quadrillion LUV${lpBal > 0n ? ` and ${lp(lpBal)} outside the locker` : ""}.`);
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
  [["keep", "keep the pool tokens in this wallet"], ["lock", "then lock them"], ...(ZAP ? [["force", "lock them in the same transaction"]] : [])]
    .forEach(([v, t]) => { const o = el("option", null, t); o.value = v; mode.append(o); });
  const out = el("div", "d");
  const go = button("add liquidity", true, false, (b) => addLiquidity(b, eth.value, Number(days.value), Number(slip.value), mode.value));
  const row1 = el("div", "row"); row1.append(eth, el("span", "fine", "ETH  +  the matching LUV"), slip, el("span", "fine", "% slippage"));
  const dl = el("span", "fine", "days"), row2 = el("div", "row"); row2.append(mode, days, dl, go);
  box.append(row1, row2, out);
  const sync = () => {
    let e = 0n; try { e = toWei(eth.value); } catch (_) {}
    const luv = RES && RES.eth > 0n ? RES.luv * e / RES.eth : 0n;
    const m = mode.value;
    days.disabled = m === "keep";
    const taxed = m === "force" ? (FEE.zap ? 0 : 2) : (FEE.you ? 0 : 1);
    const lines = [
      `Adds ${fmt18(e, 4)} ETH and about ${Number(luv / 10n ** 18n).toLocaleString("en-US")} LUV, at the pool's ratio now. What is not used comes back.` + (taxed ? ` The LUV pays its 5% fee${taxed === 2 ? " twice" : ""}.` : ""),
      m === "lock" ? `Up to four signatures. They stay locked for ${days.value} days, and only this wallet can take them out after that.` : m === "force" ? "Two signatures." : "Up to two signatures. They can be locked later.",
    ];
    out.replaceChildren(...lines.map((t) => el("p", "fine", t)));
    dl.hidden = days.hidden = m === "keep";
    go.disabled = !ACCOUNT || e === 0n || (m === "force" && !ZAP);
    go.textContent = !ACCOUNT ? "connect to add" : m === "force" ? "Add and lock" : m === "lock" ? "Add, then lock" : "Add";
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

function openTo() {
  const t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), d = t && t.closest("details");
  if (d) { d.open = true; t.scrollIntoView(); }
}
mountStatic(); openTo(); addEventListener("hashchange", openTo);
refresh().then(() => GATE.quiet());
setInterval(refresh, 60_000);
