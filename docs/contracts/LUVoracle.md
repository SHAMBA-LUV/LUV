<!-- written by hand -->
# LUVoracle.sol

Source: [`contracts/LUVoracle.sol`](../../contracts/LUVoracle.sol) · tests: [`test/LUVoracle.t.sol`](../../test/LUVoracle.t.sol) · GPL-3.0-or-later · solidity ^0.8.24

**Status: written and self-tested (11 tests, one on a fork of Ethereum). Not audited. Not deployed.**

The code carries almost no comments, to keep it small. Everything is explained here.

## What it is

1 LUV is 1 LUV. A LUV in a pool is the same exact LUV as one in a wallet, so a pool's reserves can be
counted exactly and a price derived from them. Exchange is the measurement of value; this contract is
where the measurement can be read. It does four things:

1. **Reads LUV's pairs.** For each quote token given at construction it asks the Uniswap-V2-style
   factory for the pair on every call, so a pair made later appears with no new deployment.
2. **Holds LUV as an instrument.** Anyone can deposit LUV as *principal*. LUV pays reflections to
   holders, so the balance grows. `reflection = held − principal` is a direct on-chain measurement of
   what holding earns.
3. **Stamps a reading.** `stamp()` returns the block, the time, the pool and the holding in one call.
4. **Chains proofs.** `measure()` hashes a reading together with the previous proof and stores the
   result, so the series cannot be reordered or have an entry removed without changing every proof
   after it. `qsig()` records a signature over a reading's digest.

## Free to read

Every function marked *view* below costs nothing through `eth_call`. Example, with `cast`:

```sh
cast call <oracle> 'pairs()((address,address,uint8,uint112,uint112,uint32,uint256)[])' --rpc-url <rpc>
cast call <oracle> 'price(address)(uint256,uint256)' 0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2 --rpc-url <rpc>
```

## What it is not

Reserves are the pool's state at this block. A trade earlier in the same block, or a flash loan inside
one transaction, moves them. Use `price`, `mid`, `poolBuy` and `poolSell` to show or record a price.
**Do not settle money in another contract on them.** For that, take `luvCumulative` from two readings a
chosen time apart and divide the difference by the seconds between (the V2 time-weighted average).

The pool quotes leave out the LUV token's own market fee (5% when the pair is a side of the transfer).

## Construction

`constructor(address luv_, address factory_, address[] quotes_, address qsigVerifier_)`

| Argument | Meaning | Ethereum mainnet |
|---|---|---|
| `luv_` | the LUV token | `0x2711111111683B8708cb9a48cBf36a51315F8254` |
| `factory_` | the V2 factory the pairs live on | `0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f` (read from the pair's own `factory()`) |
| `quotes_` | quote tokens to look for; the first is the *hub* | WETH first, then USDC, WBTC as wanted |
| `qsigVerifier_` | a contract that checks qsig signatures, or the zero address | zero until a verifier is written |

Reverts if an address is zero, a quote is LUV itself, or a quote is given twice. On 31 December 2026
LUV has one pair: LUV/WETH at `0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31`. No LUV/USDC, LUV/WBTC,
LUV/USDT or LUV/DAI pair exists on V2, and no LUV/WETH pool exists on V3.

## Storage

| Slot | Holds | Why |
|---|---|---|
| 0 | `principal` (uint128) · `count` (uint64) · `lastBlock` (uint64) | one slot: `measure()` and `deposit()` each write it once |
| 1 | `head` (bytes32) | the latest proof |
| 2 | `principalOf` (mapping) | each depositor's principal |
| 3 | the quotes array | written once, at construction |

`luv`, `factory`, `hub` and `qsigVerifier` are immutables: they live in the code, not in storage.

## Functions

### Pairs (all view)

| Function | Returns |
|---|---|
| `quotes()` | the quote tokens looked for, hub first |
| `pairOf(quote)` | the pair's address, or zero when there is none |
| `pairs()` | a `Reading` for every pair that exists now |
| `reading(quote)` | one `Reading`; reverts `NoPair` |
| `price(quote)` | `(num, den)`: `num` smallest units of quote for `den` wei of LUV. Nothing is divided |
| `priceVia(quote)` | the same ratio reached through the hub (LUV → hub → quote), for a quote with no LUV pair. Four numbers of at most 112 bits, so neither product can overflow |
| `mid(quote, luvWei)` | what `luvWei` is worth at the mid price, rounded down. Refuses above 2^128 |
| `poolBuy(quote, luvWei)` | what the pool asks to give out `luvWei`: `rQ·out·1000 / ((rL − out)·997) + 1` |
| `poolSell(quote, luvWei)` | what the pool pays for `luvWei` arriving: `in·997·rQ / (rL·1000 + in·997)` |

`Reading`: `quote`, `pair`, `quoteDecimals` (18 when the token does not say), `reserveLuv`,
`reserveQuote`, `lastTrade` (timestamp of the block that last changed the reserves), `luvCumulative`
(the V2 cumulative price of LUV in quote, UQ112x112 times seconds).

### The LUV held

| Function | Kind | What it does |
|---|---|---|
| `held()` | view | LUV at this address |
| `principal()` | view | all principal deposited and not sent |
| `principalOf(who)` | view | one depositor's principal |
| `reflection()` | view | `held − principal`, or zero |
| `deposit(amount)` | writes | pulls `amount` from the caller (approve first) and adds what **arrived** to the caller's principal |
| `send(to, amount)` | writes | sends `amount` of the **caller's own** principal to `to` |

Three facts decide how `deposit` counts:

- **The token may keep a fee on the way in.** LUV treats a transfer as wallet to wallet only when
  neither side has code. This contract has code, so a deposit pays the 5% market fee unless the token's
  owner sets a fee exemption for this address. `deposit` counts what arrived, not what was asked.
- **Reflections can land during the transfer.** LUV settles its fees at the top of a transfer, which can
  raise this contract's balance inside the same call. The arrived amount is capped at `amount`, so a
  reflection is never booked as someone's principal. (This is the fault fixed in the rewritten vault.)
- **The oracle must stay included in reflections** on the token, or it measures nothing.

**There is no owner and no admin.** Nobody can move another depositor's principal. Reflections are not
sendable by anyone: they stay as the measured quantity. A depositor who wants the reflections as well
should use the LUVfund ([luv-locker](https://github.com/SHAMBA-LUV/luv-locker)), which is built to pay
them out; this contract is built to measure them. Any LUV sent in by a plain transfer, without
`deposit`, counts as reflection and stays.

### Diagnostics

`stamp()` (view) returns a `Stamp`:

| Field | Meaning |
|---|---|
| `chainId`, `blockNumber`, `timestamp`, `baseFee`, `parentHash` | where and when the reading was taken |
| `held`, `principal`, `reflection` | the holding |
| `supply` | LUV's total supply |
| `reserveLuv`, `reserveQuote`, `lastTrade` | the hub pair (zeros when it does not exist) |
| `count`, `lastBlock`, `head` | the proof chain so far |

### Proofs

`proofNow()` (view) returns what `measure()` would write at this block, free:

```
m      = abi.encode(head, chainId, address(this), blockNumber, timestamp,
                    held, principal, reserveLuv, reserveQuote, count + 1)
proof  = keccak256(m)      // the chain's link
digest = sha256(m)         // the same reading under SHA-256, for qsig
```

`measure()` (writes, anyone) stores `proof` as the new `head`, adds one to `count`, records the block,
and emits `Measured(n, proof, digest, held, principal, reserveLuv, reserveQuote)`. The event carries
every input except the block's own number and time, which the log already has, so anyone can rebuild
`m` and check each link back to the first, whose `head` was zero.

`qsig(digest, keyId, signature)` (writes, anyone) records a quantumsig signature over a digest.
[quantumsig](https://github.com/cypherpunk4096/quantumsig) rests on SHA-256, which is why `measure`
gives a SHA-256 digest. `signature` is `bytes` of any length, so a post-quantum signature fits.

- With `qsigVerifier` zero: the signature's keccak hash is logged with `checked = false`. The bytes
  stay in the transaction's input. **Nothing is checked on chain**; check it off chain with quantumsig.
- With a verifier set: `verify(digest, signature)` must return true or the call reverts
  `BadSignature`, and the event says `checked = true`.

No on-chain qsig verifier exists yet. QS-HASH-1 is hash-based and could be checked in a contract with
the SHA-256 precompile; Ed25519 has no precompile on Ethereum. QS-HASH-1 is in-house, unaudited and
not FIPS 205.

## Errors

`NoPair(quote)` · `EmptyPool(pair)` · `TooMuch()` (more than a pool holds, more than your principal, or
past the size the arithmetic is safe for) · `TransferFailed()` · `BadSignature()`.

## Gas

Measured by `forge test --gas-report` against test doubles, solc 0.8.24, 200 runs, via IR:

| Call | Gas |
|---|---|
| `measure()` | 60,447 to 77,547 |
| `deposit()` | 64,526 to 116,780 |
| `send()` | 24,385 to 72,025 |
| `qsig()` with no verifier | about 26,000 for a short signature, before calldata |
| deployment | about 1.72 million, 8.4 kB of code |

How the cost is kept down: immutables in place of storage; three counters in one slot; custom errors;
fixed selectors in place of interface calls for the token; the signature kept out of the event; and
comments kept here, not in the bytecode's source.

## Against the cypherpunk4096 standard

The mark is all-or-nothing and belongs to a deployed artifact. This is not deployed, so it claims
nothing; each commitment is reported.

| | Commitment | Status | How |
|---|---|---|---|
| I | determinism | not yet | to be deployed through Create3d at one address per chain; no salt chosen |
| II | zero dependencies | met | imports nothing; builds offline |
| III | the green checkmark | not yet | no bytecode on a chain. Self-tested, which is not "verified" |
| IV | precision | met | whole numbers only; prices as ratios; division last and rounded down |
| V | quantum | met in shape | signatures are `bytes`; the verifier is fixed at construction, so a change of scheme is a new deployment, not a migration. No fixed `(v,r,s)` anywhere |

Not-accepted patterns: none found (no proxy, no owner, no pause, no `tx.origin`, no `selfdestruct`,
no `delegatecall`).

## Tests

`forge test --offline --skip MultiSend.sol --skip LUVLockerModern.sol --match-contract LUVoracleTest`

On a fork: add `--fork-url <rpc> --match-test test_live`. It builds the oracle with the mainnet
addresses and checks that `pairs()` finds exactly the one real pair and matches its reserves.

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
