# Chains a REDEEM can land on: the registry

**Home:** https://luv.pythai.net · the wallet: https://luv.pythai.net/app.html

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

Still to build before a second chain is switched on: the redeem endpoints take a chain choice
(today they use the home chain), each redemption row records its chain, the reconciler reads each
open chain, the gas estimate is per chain in that chain's coin, and the wallet page offers the
choice. The registry is the base those pieces read from.

## What a page is told

`GET /airdrop/drip` carries `redeemChain` (key, name, chainId, gasCoin, explorer) and
`redeemChains` (every known chain with `enabled`). RPC URLs are never sent.

## Test

`npm run selftest:chains` (16 checks, no network).

---

<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
