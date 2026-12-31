# Chains a REDEEM can land on: the registry

**Home:** https://luv.pythai.net · the wallet: https://luv.pythai.net/dapp.html

COLLECTED is a number in the ledger and belongs to no chain. Only the last step, the redeem
transaction, happens on one. `auth/src/chains.js` is the single place that says which chains
exist and which are open. **One is open: Ethereum.**

REDEEM is free of the LUV transfer fee and needs the gas of the chain it lands on. Cheaper gas
means a redeem is worth it at a smaller balance, which is the reason for this module.

## The registry today

| key | chain | id | gas coin | LUV token there | distributor there | open |
|---|---|---|---|---|---|---|
| `ethereum` | Ethereum | 1 | ETH | yes | `0x607E477AB12406A3294A7Ba63817103f92D8f806` | yes |
| `bnb` | BNB Chain | 56 | BNB | yes, same address | none | no |
| `injective` | Injective | 1776 | INJ | yes, same address | none | no |
| `zerog` | 0G Aristotle | 16661 | 0G | yes, same address | none | no |

Read from each chain on 2026-12-31: the token `0x2711111111683B8708cb9a48cBf36a51315F8254` has the
same 10,859 bytes of code on all four; the distributor has code on Ethereum only. Gas for one
redeem (125,000 gas) at that day's prices: Ethereum about $0.017 to $0.031, BNB Chain about
$0.003, Injective about $0.0001, 0G Aristotle about $0.00003. These move; measure again before
quoting them.

**Open in the registry is not the same as able to pay.** Read from Ethereum on 2026-12-31 (block
26,753,361): the distributor at `0x607E…f806` reverts on `redeemDigest` and `redeemBudgetRemaining`, so it
is the deployment from before the redeem function; it holds 0 LUV; and its `signer` is the owner, not the
backend's voucher signer. The backend reads this and answers `not_open`, so no voucher is issued and
nothing is held. The wallet page says "REDEEM is not open yet" and shows the chain as "not open yet".
Redeeming opens when the owner deploys the current IncentiveDistributor, sets its signer, exempts it from
the token's fee, funds it, and `INCENTIVE_DISTRIBUTOR_ADDRESS` points at it.

## When a chain is open

All of these, or it stays closed:

1. it is named in `REDEEM_CHAINS` (default `ethereum`);
2. it has an RPC and a well-formed distributor address;
3. its token address is known.

Naming a chain that has no distributor opens nothing. A redeem that asks for a closed or unknown
chain is refused, never sent somewhere else. With no choice given, a redeem goes to Ethereum.

Ethereum uses the settings the backend already had (`RPC_URL`, `CHAIN_ID`, `LUV_TOKEN_ADDRESS`,
`INCENTIVE_DISTRIBUTOR_ADDRESS`), so adding the registry changed nothing about a redeem.

## Opening another chain (not done; the checklist)

On that chain, signed by the owner:

1. deploy the IncentiveDistributor;
2. set its signer to the voucher signer, and allow the relayer if gas is to be paid for people;
3. exempt it from the token's fee (`setFeeExemption`), or 5% of every redeem is taken;
4. fund it with LUV;
5. there should be a market for LUV on that chain, or what people redeem cannot be traded.

Then in the backend's environment: `REDEEM_<KEY>_RPC_URL`, `REDEEM_<KEY>_DISTRIBUTOR`
(`KEY` = `BNB`, `INJECTIVE`, `ZEROG`), add the key to `REDEEM_CHAINS`, restart.

## The chooser (built 2026-12-31; Injective is the first chain it was built for)

Everything a second chain needs in the backend and on the wallet page is in place. Injective stays
closed only because it has no distributor yet: the day the checklist above is done and the three
settings are added, it appears as a choice with no further code.

- **Choosing.** `POST /airdrop/drip/voucher` and `POST /airdrop/redeem` take `{ "chain": "injective" }`.
  Nothing given means Ethereum. A closed or unknown chain answers `chain_not_open`.
- **One voucher, one chain.** A voucher's signature carries the chain id (EIP-712 domain), and the
  ledger records it (`drip_redemptions.chain_id`). The distributor sits at the same address on every
  chain, so this is what stops a voucher being used twice; the test sends each voucher to the other
  chain and both are refused. While a voucher is live on one chain the same LUV cannot be offered on
  another (`redeem_live_elsewhere`): it is sent there, or it expires and returns to COLLECTED.
- **Where it lands.** On Ethereum, the participant's wallet as before (the smart account when there
  is one). On any other chain, **always the key address**: the smart account is counterfactual and
  its factory exists on Ethereum only, so LUV sent to that address elsewhere could not be moved.
- **Settling.** Each pending voucher is checked against its own chain. One whose chain cannot be
  read stays held; LUV is never handed back on a guess.
- **Gas.** `GET /airdrop/gas?chain=injective` gives the fee in that chain's coin and in USD
  (coins.llama.fi price). Gas paid for people uses the same relayer key, which needs that chain's
  coin; the automatic gas-paid pass runs on Ethereum only.
- **The page.** "Redeem on" lists every known chain; open ones can be pressed, closed ones say
  "not open yet". For a chosen chain it shows that chain's gas, the address the LUV lands at, that
  the page reads Ethereum balances only, and whether LUV has a market there.

Not built: showing balances held on other chains, and bridging LUV between chains.

## What a page is told

`GET /airdrop/drip` carries `redeemChain` (the home chain), `redeemChains` (every known chain with
`enabled`, `market`, and a public `walletRpc` a wallet may be offered) and `redeemOn` (for each open
chain: whether this balance can be redeemed there now, and the address it would land at). The
backend's own RPC URLs are never sent.

## Test

`npm run selftest:chains` (16 checks, no network). `npm run selftest:chains-e2e` (38 checks: a real
PostgreSQL and two local chains, one with Injective's chain id; the header of the file says how to
start them).

---

<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
