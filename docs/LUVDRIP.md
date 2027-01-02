# LUVdrip — a million LUV a day, earned by logging in

**Live substrate:** `substrate/luv-drip.js` (`DVLuvDrip`, the meter) · **ledger:**
`auth/src/actions/drip.js` (the server-side truth) · **rail:**
`IncentiveDistributor.redeemWithSignature` / `redeemBatch`.

## The rule

> **Log in, and a million LUV starts dripping.** It keeps dripping for the **entire 24 hours** that
> login armed — against the wall clock, tab open or closed, session alive or expired — until the
> whole **1,000,000 LUV** has landed. **The next million starts with the next log in.**

Logging in *is* the earning action. Nothing else is required, and nothing has to stay open.

| quantity | value |
|---|---|
| a day's drip | **1,000,000 LUV** (1e24 wei — *not* 1e27, *not* 1e30) |
| per second | **11.574074… LUV/s** ( = 1,000,000 ÷ 86,400 ) |
| per second, exact | **11,574,074,074,074,074,074.074 wei/s** (18-dp) |
| cadence | **one LUV every 86.4 ms** — a LUV lands ~11.57 times a second |
| window | **24 hours**, opened by a real sign-in |
| window cap | 1,000,000 LUV — the million fills the day and stops |
| next million | requires a **subsequent login** |

## The arithmetic — a pure function of time

Neither the meter nor the ledger counts per-second. What a window has earned is

```
window_wei = cap × min(now − window_started_at, 24h) ÷ 24h        (integer, floored)
```

so settling is **idempotent and drift-free**: ticking often, rarely, or never gives the same
answer, and no cron keeps LUV flowing. A closed tab, a slow frame, a page reload and a week
offline all resolve to the same number when the clock is next read. Full-width integer wei
throughout; rounding is display-only (cypherpunk4096: *precision without approximation*).

Because 86,400 = 2⁷·3³·5² and 3³ never divides a power of ten, the exact per-second rate does not
terminate — which is precisely why nothing is ever minted or credited per second. See
[the engine paper](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/LUV_ENGINE.md#iii-the-standard-cypherpunk2048) and [WEI_OF_LUV](WEI_OF_LUV.md).

## The window

* A **real sign-in** (the consent click / wallet signature — `upsertIdentity`) arms a window.
  A lingering session cookie is presence, not a login, and arms nothing.
* A login **inside** a still-flowing window changes nothing: that million is already flowing and
  keeps its own clock. Logging in five times in a day still earns one million that day.
* When the window's million is complete, the drip **stops** and waits. Three days away still
  yields one million, not three — the next million is the next login's to start.
* Social identities only. The Sybil unit is a social account; a wallet is free to mint endlessly.

## COLLECT — bank the flow, and start the million over

The participant's own act, and the only thing that turns the clock over early:

> **Press COLLECT and whatever has dripped is banked into your tally — then a fresh
> 1,000,000 LUV begins dripping from that moment.** Free, instant, off-chain, and yours to
> press whenever you like.

**It cannot be farmed, because the rate never changes.** A window always pays 1,000,000 LUV
across 24 hours, so collecting hourly and collecting daily earn exactly the same LUV per day —
proven in the e2e: two half-day collections total one million, not two. What COLLECT buys is
not more LUV, it is **control of the clock**: the flow no longer stops at the cap waiting for a
login, and the participant decides when the meter turns over.

Settlement is **continuous**, so the LUV was banked as it dripped rather than at the press. The
`collected` figure a press returns is therefore a *report of what that window contributed*,
never a second credit of the same LUV — the tally can only be counted once. A press below
**one LUV** is refused rather than restarting the clock for dust (`minCollectWei`), which is
also where the dashboard's button unlocks.

```
drip → COLLECT (free: banks it, clock restarts) → the tally grows → REDEEM (one tx, gas in ETH)
```

## LOYALTY — three days collected, then a week at a time

One day is 24 h × 60 min × 60 s = **86,400 seconds**. One day's LUV is 1,000,000, so the drip is
1,000,000 ÷ 86,400 = **11.574074074074074074 LUV per second**, with 2/27 of a wei left over each
second (in wei: 11,574,074,074,074,074,074 and remainder 6,400 of 86,400). The ledger never adds
that rate up; it computes `cap × elapsed ms ÷ window ms`, floored to the wei.

When the drip itself has paid a participant **three days' LUV (3,000,000)**, they are LOYAL:

- a **LOYALTY reward** joins COLLECTED, once (default 1,000,000 LUV);
- from then on a window is a **week**: 7,000,000 LUV over 604,800 seconds. Because
  `7·cap × elapsed ÷ (7·24h) = cap × elapsed ÷ 24h` before the floor, a week pays the same wei at
  every millisecond that seven back-to-back days would. One COLLECT (or one sign-in) a week keeps
  it flowing.

The measure is `drip_state.dripped_wei`: the lifetime LUV the clock has settled. Share rewards and
the loyalty reward are not in it. It is counted from the day the column was added (2026-12-31), so
LUV dripped before then does not count toward the mark. The mark is read on COLLECT and on a
sign-in that finds the window complete; the reward is written to `admin_audit` (`event = 'loyalty'`).

Admin settings (`reward_settings`, editable on the rewards desk): `loyalty_enabled` (true),
`loyalty_after_days` (3), `loyalty_bonus_luv` (1,000,000), `loyalty_window_days` (7). `GET
/airdrop/drip` adds `windowMs`, `windowDays`, `windowLuv`, `drippedWei`, `loyal`, `loyalAt`,
`loyaltyWei`, `loyaltyNeedWei`, `loyaltyBonusWei`, `loyaltyWindowDays`; `dailyWei` stays one day's
share and `capWei` is the whole window. Test: `npm run selftest:loyalty` (a real PostgreSQL, 22 checks).

## No end date

The drip is **ongoing** (operator, 2026-12-22). The first 100 days ran from 2026-08-12 to
2026-11-20; it now continues with no end date.

The rewards admin page can set a last day, or pause the drip, without a restart
([`REWARDS_ADMIN.md`](REWARDS_ADMIN.md)). `DRIP_SEASON_END` is only the default, and `0` means none.
If a last day is ever set:

- after it, no sign-in and no COLLECT starts a new million;
- a window already running keeps its full 24 hours;
- **every balance stays** exactly where it is and stays redeemable. Nothing expires.

`GET /airdrop/drip` publishes `seasonEndsAt` (null when there is none), `seasonOver` and `paused`.

## Shares join the same balance

An approved share adds its award to `banked_wei`, so one REDEEM delivers the drip and the shares
together. A share is credited once, a post is credited to one participant, and the daily limit and
the wait between shares are enforced when it is sent. An award above the admin page's limit
(100,000,000,000 LUV by default) cannot be approved, whatever the contract says.

A task pays **100,000,000,000 LUV**, a tenth of a trillion. One wallet can send ten shares a day,
all awards together, so a full day earns up to **one trillion LUV per wallet** beside the drip's million.

A wallet sign-in earns no drip, but it can earn from shares and redeem them.

## What the page is told

`redeemState` in `GET /airdrop/drip` is one word: `ready`, `below_minimum`, `not_open` (the contract
cannot redeem, is paused, or trusts another signing key), `unfunded`, `budget_spent` or `unknown`
(the chain could not be read). `POST /airdrop/redeem` answers `202` with `redeem_pending` when the
transaction was sent but not yet confirmed; that LUV stays held until the chain gives the answer.

## One login, one participant — what stops a farm

The drip is free value on a timer, so the only thing between it and a farm is how strictly a
participant is defined. Three bindings, each enforced by the **database** rather than a check
that can be raced:

| binding | how | what it stops |
|---|---|---|
| **one drip per identity** | `drip_state.identity_key` is the primary key | a second drip for the same login |
| **one drip per wallet** | `drip_state.wallet`, bound on first sight, partial UNIQUE index; `wallets.address` is UNIQUE too | many identities pooling into one address |
| **one drip per email** | checked at arming, case-insensitive, where the provider gives one | a second account on the same mailbox |

A voucher is refused outright (`wallet_shared`) for a wallet that already earns under another
identity, checked **before** any hold is taken.

**What is not claimed.** None of this can see one human holding two unrelated social accounts —
nothing on-chain or in a session can. That is precisely why the **social account** is the Sybil
unit here and a wallet is not: a wallet is free to mint by the thousand, a social account costs
something to make and something to keep. These bindings raise the price of a farm; they do not
pretend to have abolished one.

## The tally

Settled LUV accumulates in **one number** (`drip_state.banked_wei`) that keeps growing across
windows and collections, costs nothing to hold, and is never a queue of separate drops. It is
delivered on-chain only when someone decides it is worth a transaction.

## REDEEM — one transaction, two possible payers

> **State on 2027-01-01:** REDEEM is not open on any chain yet. The live distributor predates the redeem
> function and holds 0 LUV (see [CHAINS.md](CHAINS.md)). Everything below describes the rail as built and
> tested; COLLECTED is kept in the ledger until the new distributor is deployed and funded.

**REDEEM is possible at any time, and it is not recommended until the value of the LUV received far exceeds
the value of the gas of the transaction** (operator, 2026-12-31). **REDEEM is free of the LUV transfer fee and
still requires the gas of whichever chain it is redeemed on** (ETH on Ethereum): the distributor
`0x607E477AB12406A3294A7Ba63817103f92D8f806` is in the token's `isExcludedFromFee` (read true on 2026-12-31),
so every LUV redeemed arrives. The page never calls a redeem "free"; it says who pays the gas. Paying their own gas, a participant can
redeem from one LUV (`selfRedeemState`); the larger minimum (`drip_min_redeem_luv`) applies only when the
project pays the gas. The page measures both sides (COLLECTED at the pair's price, the gas at the current
fee) and recommends a redeem only when the LUV is worth at least ten times the gas; until then COLLECT is
the main action and Redeem stays one press away.

The backend signs an EIP-712 **Redeem** voucher naming the recipient and the accumulated amount:

```
Redeem(address user,address token,uint256 amount,bytes32 redemptionId,uint256 deadline)
```

Submitting it is **permissionless**, so **whoever sends the transaction pays its gas** — and the
LUV lands on `user` either way:

| | who sends it | who pays the ETH | endpoint |
|---|---|---|---|
| **self-paid** | the participant's own wallet | **the participant** (their wallet requires ETH) | `POST /airdrop/drip/voucher` → `{ to, data, chainId, voucher }`, sent via `eth_sendTransaction` |
| **sponsored** | the LUV project's relayer | **the project** (the participant needs no ETH) | `POST /airdrop/redeem` (one participant) · `redeemBatch` (a whole pass) |

One rail, two payers, no roles: the signature is the whole authority.

```
log in → the million drips all day → the tally grows → REDEEM (one tx: your ETH, or ours)
```

While a voucher is live its amount is held out of the tally (`held_wei`) so the same LUV can never
be redeemed twice; if the participant never sends it, the voucher expires (`DRIP_VOUCHER_TTL_SECONDS`,
default 6h) and **the LUV returns to the tally untouched**. Nothing is ever lost by waiting, and a
retry re-offers the same voucher rather than stranding LUV in a second one.

The reconciler (`drip.reconcile()`, every `DRIP_RECONCILE_INTERVAL_MS`) settles pending vouchers
against the chain — a self-paid redemption is sent by the participant's own wallet, so the **chain**,
not the browser, is what confirms it landed.

## Sponsoring the gas

The project can pay the gas and redeem on behalf of **everyone** or a **selected set** (activity
rewards), periodically or on demand:

```sh
node src/actions/dripctl.js candidates            # who holds a redeemable tally
node src/actions/dripctl.js sponsor all [limit]   # everyone — one redeemBatch per 75
node src/actions/dripctl.js sponsor github:123 google:456   # a chosen set
node src/actions/dripctl.js status [identity]     # the ledger, or one participant's meter
node src/actions/dripctl.js reconcile
node src/actions/dripctl.js import-legacy [--dry] # fold pre-drip 'accrued' rows in, at 1M/day
```

`redeemBatch` settles up to 75 participants in one Ethereum transaction (the contract takes 200; the gas limit does not) and **skips** (never reverts on)
stale, expired or already-redeemed entries, so one bad voucher cannot wedge a sponsorship run.
Guardrails mirror the sponsored-claim path: `SPONSOR_MAX_GWEI` ceiling + relayer balance (`--force`
overrides the ceiling deliberately). A standing periodic pass is available but **off by default**
(`DRIP_SPONSOR_AUTO_INTERVAL_MS=0`) — sponsorship is a decision the operator makes, not a silent
spend that starts by itself.

## Who a redeem is for

The participant chooses, and the page (`luv.ride.js`) shows the gas of each choice before anything is pressed:

- **Just me**, the default: `redeemWithSignature`.
- **Friends, straight to their wallets:** `redeemAndShare`. Each friend adds gas.
- **A circle of friends:** `redeemToCircle`. The gas is the same for any number of friends; each collects their share later.
- **Rides on the LUVbus**, off until switched on: the same transaction also carries the redeems of participants who asked
  for a ride (`multicall` with `redeemBatch`). The driver pays their gas; each rider's LUV goes to the rider's own wallet.

Driver and rider opt in separately. A friend's or circle's redeem can only be sent by the wallet the voucher names. The
choice appears only where the chain's LUVdrop can do it (`group.open` in `GET /airdrop/drip`). Measured gas is in
luv.contract.builder, `contracts/luvdrop/docs/LuvCircles.md`. End-to-end test: `auth/test/ride-e2e.mjs`.

## The reward amount is a VARIABLE — on-chain, retunable live

The day's amount and the asset it pays in live **on the distributor**, so the reward is governed
where every other reward is, and the chain is the final word:

```solidity
uint256 public dripPerDay;   // the day's amount, base units (deploy default: 1,000,000 LUV)
address public dripToken;    // the asset it pays in
function setDrip(address token, uint256 perDay) external onlyOwner;
```

The backend reads both (cached 60s) and falls back to `DRIP_DAILY_LUV` only when no distributor is
configured. **A window keeps the cap it was armed with**, so a retune never rewrites a day already
flowing — it takes effect on the next window a login arms. `GET /airdrop/drip` returns the current
window's figure as `dailyWei` and what the next login will arm as `nextDailyWei`.
`setDrip(token, 0)` **pauses** the drip: no new window is armed, and accumulated tallies are
untouched and still redeemable.

## Any ERC-20 — assets can be added and removed

The distributor is multi-token: it **holds LUV and any other ERC-20**, pays each action (and each
redemption) in the asset that action names, and keeps an enumerable registry of what it deals in.

```solidity
function addAsset(address token) external onlyOwner;             // register (idempotent)
function removeAsset(address token, address to) external onlyOwner; // sweep to `to` + deregister
function assets() external view returns (address[] memory);
function assetCount() external view returns (uint256);
function assetBalances() external view returns (address[] memory tokens, uint256[] memory balances);
mapping(address => bool) public isAsset;
```

- Funding an asset (`fund`), configuring an action that pays it (`setAction`), pointing the drip at
  it (`setDrip`) or paying it out all **register it automatically** — the registry never lies about
  what the contract holds.
- `removeAsset` sweeps the remaining balance to `to` (pass `address(0)` to leave it) and
  deregisters. It **refuses** while any ACTIVE action — or the drip itself — still pays in that
  asset, so a live reward can never be orphaned: deactivate those first. A removed asset can be
  added back at any time.
- A redemption may only name a **registered** asset — a further bound on the signer key.
- There is **no `receive()`**: the contract deals in ERC-20s only, so native ETH can never be sent
  here and stranded.

## Contract surface (IncentiveDistributor)

```solidity
function redeemWithSignature(address user, address token, uint256 amount,
                             bytes32 redemptionId, uint256 deadline, bytes signature) external;
function redeemBatch(Redemption[] calldata rs) external returns (uint256 delivered);
function redeemDigest(...) external view returns (bytes32);
function isRedeemed(bytes32 redemptionId) external view returns (bool);
function setRedeemBudgetPerDay(uint256 amount) external onlyOwner;   // 0 = unlimited
function redeemBudgetRemaining() external view returns (uint256);
```

The rail honours a **verified COLLECT**: whatever the backend has verified as earned — the daily
drip, and any other earning it credits to the tally — is delivered as one signed amount.

**Blast radius.** Unlike `claimWithSignature` (amount from the registry), the redeemed amount is
*signed* by the backend, so a compromised signer key could invent amounts. It is bounded three
ways — `maxRewardPerTx` per redemption, `redeemBudgetPerDay` across every redemption in a UTC day,
and single-use `redemptionId`s. **Set a per-day budget before funding the distributor** (audit D-H1).

## Configuration

| env | default | meaning |
|---|---|---|
| `DRIP_DAILY_LUV` | `1000000` | the day's drip, in whole LUV |
| `DRIP_MIN_REDEEM_LUV` | `1000000` | never spend a transaction on less |
| `DRIP_VOUCHER_TTL_SECONDS` | `21600` | how long a redemption voucher stays sendable |
| `DRIP_SPONSOR` | `true` | may the project sponsor gas at all |
| `DRIP_SPONSOR_BATCH_SIZE` | `75` | participants per sponsored transaction (Ethereum's 16,777,216 gas a transaction does not hold 100 first redeems) |
| `LUVBUS_RIDE_SEATS` | `10` | the most riders one participant's redeem can carry |
| `LUVBUS_RIDE_TTL_SECONDS` | `900` | how long a boarded voucher waits for its driver |
| `LUV_CIRCLES_ADDRESS` | `0x2742…8d79` | LuvCircles; used only when the chain says it belongs to our LUVdrop |
| `DRIP_SPONSOR_AUTO_INTERVAL_MS` | `0` (off) | standing periodic sponsored pass |
| `DRIP_RECONCILE_INTERVAL_MS` | `60000` | how often pending vouchers are checked on-chain |

## API

```
GET  /airdrop/drip           → { dailyLuv, dailyWei, nextDailyWei, perSecond, windowStartedAt, windowEndsAt,
                                 windowWei, windowRemainingWei, capWei, flowing, full,
                                 accrued, collectable, heldWei, redeemedWei, windows, needsLogin,
                                 minRedeemWei, minCollectWei, serverNow, voucher }
POST /airdrop/drip/collect   → { ok, collected, accrued, restarted } # bank the flow, restart the clock
POST /airdrop/drip/voucher   → { to, data, chainId, voucher, amount }   # you send it, you pay
POST /airdrop/redeem         → { ok, txHash, redeemed, payer:'sponsor' } # we send it, we pay
POST /airdrop/ride {want}     → { ok, wanted }          # ask for a ride on the LUVbus, or stop asking
POST /airdrop/bus/board {seats} → { ok, riders:[voucher] } # the driver, holding a live voucher, fills the seats offered
GET  /airdrop/gas            → …, gasNowWei, redeemGas, redeemFeeEth, redeemFeeUsd, sponsorActive
GET  /airdrop/breakeven      → { redeemGas, refreshedAt, chains:[{ key, name, gasCoin, open, feeWei, feeCoin, coinUsd, feeUsd, readAt }] }
                               # public; every chain in the registry, open or not; read at most once an hour
GET  /airdrop/pulse          → { participants, collectingNow, collected7d, shares24h, shares7d, readAt }   # public; counts only
GET  /airdrop/drop           → DEPRECATED alias mapping the drip onto the old field names
POST /airdrop/return         → DEPRECATED alias of /drip/collect (the old CLAIM button)
```

## Integration

```html
<div data-luvdrip data-daily="1000000"></div>
<script src="substrate/luv-drip.js?v=3"></script>
```

```js
const meter = document.querySelector('[data-luvdrip]').__drip;   // or new DVLuvDrip.Drip({mount})
meter.sync(await (await fetch('/airdrop/drip')).json());  // server state — window + tally + skew
meter.windowLuv();      // LUV earned inside this window, right now
meter.remaining();      // seconds until this million is complete
meter.accruedWei();     // the accumulated tally (wei string)
meter.full();           // this window's million is complete — the next needs a login
```

Styling hooks: `.drip-flow(.on)`, `.drip-amt` / `.drip-unit` / `.drip-of`, `.drip-bar > span`,
`.drip-meta` / `.drip-mode`, `.drip-tally`, `.drip-buy` (the Uniswap USDC → LUV preset). The mount
gets `data-drip-full="1"` when the day's million is complete.

## Properties

- **A million a day, for logging in** — the amount is 1,000,000 LUV, the standard gesture.
- **The full 24 hours** — presence-free: the drip does not require the tab, the session, or attention.
- **One growing tally** — accumulation is a value, not a queue; it costs nothing until delivered.
- **The gas is honest** — delivering on-chain costs ETH, and the dashboard shows the tally's USD value
  next to the estimated fee so the choice to redeem is informed and the participant's own.
- **Nobody is excluded for lack of ETH** — the project can sponsor the identical voucher.
- **Reduced motion** — the value still advances; the visual cadence slows to 1 s.
- **thanks a million** — the drip is the acknowledgement, paid a LUV at a time, all day long.

## On the wallet page, beside REDEEM

**"I accept LUV from redemption."** A toggle with a green check sits directly above the REDEEM button and is on
each time the page loads. While it is off, neither redeem path sends anything (the sponsored one or the self-paid
one) and the page says to turn it on. It is a gate in the page; the backend does not record it.

**When a redeem pays for its gas.** [chart.html#redeem-cost](https://luv.pythai.net/chart.html#redeem-cost) works
out, per chain, the balance whose market price equals the gas of one redeem, from `market.json` (`quotes.buy1T.usd`)
and `GET /airdrop/breakeven`. Below that balance, buying the same LUV costs less than redeeming it.

**Your wallet's record.** The page lists every LUV transfer in and out of the signed-in wallet's address on
Ethereum (`luv.record.js`). The rule (operator, 2027-01-01): the client is given only the public data of their own
block history, and it is saved in their own UI for reference. So the browser asks a public explorer
(eth.blockscout.com) for that one address, keeps the list in the browser's storage, and offers Update, Save a copy
and Forget here. The LUV server is not asked and keeps no copy. LUV transfers on Ethereum only.

## Tests

```sh
cd auth && npm run selftest:breakeven  # the redeem-gas reader (9)
cd auth && npm run selftest:emotonomic # the dial's seven sensors (14)
cd auth && npm run selftest:record     # the wallet's own record (11)
cd auth && npm run selftest:drip     # the arithmetic + the EIP-712 Redeem voucher (no db, no chain)
cd auth && npm run selftest:drip-e2e # the WHOLE flow against a real postgres + anvil: login arms a
                                     # million, it drips 24h unwatched, the tally accumulates, and
                                     # both rails deliver — the participant paying their own ETH,
                                     # and an ETH-less participant paid by a sponsored batch
forge test --match-path test/IncentiveDistributor.t.sol   # the on-chain rail: self-paid, sponsored,
                                     # replay, budget, batch-skip, signer rotation, the settable
                                     # drip rate, and the asset registry (add / pay / remove)
```

The e2e prints what actually happened, including the ETH the participant spent:

```
ok  - at 24 hours the tally is EXACTLY 1,000,000 LUV
ok  - the participant received 2,000,000 LUV on-chain
ok  - and PAID THE GAS themselves: 0.000141057535396601 ETH (138101 gas × 1021408501 wei)
ok  - the ETH-less participant received 1,000,000 LUV — gas paid by the project
```

---

<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
