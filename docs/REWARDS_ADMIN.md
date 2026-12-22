# The rewards admin page

https://luv.pythai.net/admin.html · for the wallet that owns the IncentiveDistributor (bankon.eth).

## Signing in

You sign one message; it sends no transaction. The server checks on chain that the wallet owns the
contract, then opens a 30-minute session. Ownership is re-checked while the session lives. Restarting
the server signs you out.

## What each tab does

| tab | what it is for | takes effect |
|---|---|---|
| Overview | a checklist of what still stops people receiving LUV, and the totals | read only |
| Awards | the daily drip, and each award's amount, daily limit and wait | when your transaction confirms |
| Drip and gas | drip on/off, last day, smallest redeem, who pays the gas, gas ceiling, share rules | at once |
| Review | approve or reject shares; approving adds the award to that person's balance | at once, once per share |
| Delivery | redeem for selected people or everyone who can, and see recent redeems | when the transaction confirms |
| Contract | set up a new contract step by step, fund, pause, withdraw | when your transaction confirms |
| History | who changed what, from which value to which | read only |

**Contract changes are signed in your own wallet.** The server never holds the owner key.

## Moving to a new distributor

1. In **Contract**, follow the steps: deploy, cap one redeem at 10 trillion LUV, cap one day at
   100 trillion LUV, set the awards (100 billion LUV a task, 1,000,000 for a first sign-in), exempt the
   contract from the LUV trade fee and transfer limit. Funding stays locked until these are done.
2. **Fund** it.
3. Verify the source on Etherscan: solc 0.8.24, optimizer 200 runs, `via_ir` off, constructor
   `(LUV, platform signing key)`. Only the green checkmark counts as verified.
4. On the server, set `INCENTIVE_DISTRIBUTOR_ADDRESS` in `luv.env` to the new address and run
   `systemctl restart luv.service`. Update the address in `luv.live.json` too.
5. Open **Overview**: every line should read Ready. Then redeem once each way, free and self-paid.

The page remembers a new contract in the browser that deployed it until the server moves to it.

## Adding an award

In **Awards**, "Add an award" takes a name, an amount, a daily limit and a wait. People see it in
their wallet's Share tab and send a link for review. The contract keeps the name for good: an award
is retired by switching it off. Once-only awards aren't offered, because a share can't earn one.

## Limits and the signing key

In **Contract**, the most per redeem, the most per day and the signing key can be changed at any
time. Zero is refused, because the contract reads it as "no limit". The signing key must be the one
the server signs with, or nobody can redeem.

## Settings and their defaults

Saved in the `reward_settings` table. Until a value is saved, the server's environment decides.

| setting | default |
|---|---|
| Last day | none (`DRIP_SEASON_END`) |
| Smallest redeem | 1,000,000 LUV (`DRIP_MIN_REDEEM_LUV`) |
| Pay redeem gas | on (`DRIP_SPONSOR`) |
| Gas ceiling | 10 gwei (`SPONSOR_MAX_GWEI`) |
| Automatic pass | off |
| Most one share can credit | 100,000,000,000 LUV (`SHARE_MAX_REWARD_LUV`) |
| Shares a day per wallet, all awards together | 10 (`SHARE_DAILY_TOTAL`) |
| Approve automatically | off (`ACTIONS_AUTO_APPROVE`) |

The command-line tools `dripctl.js` and `review.js` still work and use the same rules.

## Tests

`npm run selftest:rewards-e2e` in `auth/` covers settings, access, shares and delivery against a
throwaway Postgres and anvil. It empties the database it is given, so it only accepts one named
`luvadmin`.

---

<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
