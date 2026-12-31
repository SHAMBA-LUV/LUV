# The map of SHAMBA LUV

Every public repository of [github.com/SHAMBA-LUV](https://github.com/SHAMBA-LUV), folder by folder and file by file. Read from GitHub on 2026-12-31 by [`tools/orgmap.py`](../tools/orgmap.py); the sentences are written by hand, the tables are not.

11 repositories of our own, 3 forks kept for reference, 7 private (working repositories and earlier iterations, not listed here).

**Home:** https://luv.pythai.net · [the FAQ](https://luv.pythai.net/faq.html) · [the contracts, file by file](contracts/README.md)

## At a glance

| Repository | Files | Size | Licence on GitHub | Last push | What it holds |
|---|---:|---:|---|---|---|
| [LUV](#luv) | 232 | 7,256 kB | NOASSERTION | 2026-12-31 | The live platform. What luv.pythai.net serves is the root of this repository; the Ethereum contracts, the self-hosted sign-in and rewards backend, and the protocol papers sit beside it. |
| [SHAMBALUV](#shambaluv) | 90 | 1,317 kB | none stated | 2026-12-31 | The canonical documents and the contract lineage: the LUV paper, the whitepaper, emotonomics, reflections, the lock, security, firstLUV, and the deployment records. |
| [liq-locker](#liq-locker) | 74 | 862 kB | Apache-2.0 | 2026-08-25 | The ownerless liquidity timelock that holds 100% of the LUV/WETH position: extend-only, TIME and BLOCK gates, with its dapp, tests and deployment report. |
| [luv-locker](#luv-locker) | 35 | 236 kB | Apache-2.0 | 2026-10-13 | The reflection vault, rewritten: principal on an extend-only timer, reflections harvestable by the depositor, no owner. The LUVfund's contract. Not deployed. |
| [vesting](#vesting) | 1242 | 15.4 MB | Apache-2.0 | 2026-08-23 | Two ways to vest or lock a reflection token, side by side with tests: a fork of the OpenZeppelin method and the in-house standard. `lib/` is vendored third-party code. |
| [luv-site-archive](#luv-site-archive) | 193 | 4,408 kB | none stated | 2026-09-05 | The complete first luv.pythai.net, frozen on 2026-09-05, with its own MAP.md. |
| [MultiSend](#multisend) | 9 | 19 kB | none stated | 2025-08-10 | The first multisend test, from the Polygon test era. The origin of LUVbus. |
| [luvdrop](#luvdrop) | 18 | 432 kB | none stated | 2025-08-13 | The first claim page: a UI for the drop contract. |
| [luvdat](#luvdat) | 62 | 996 kB | none stated | 2025-08-15 | A first airdrop application (React, a PostgreSQL backend, social sign-in). The flow it pioneered is now self-hosted in LUV. |
| [dataluv](#dataluv) | 57 | 1,005 kB | none stated | 2025-08-12 | The sibling of luvdat: the same first airdrop application at another stage. |
| [.github](#github) | 2 | 3,307 B | none stated | 2026-03-20 | The organisation profile shown on github.com/SHAMBA-LUV. |

A licence of "none stated" means GitHub found no licence file it recognises; "NOASSERTION" means there is one it could not classify. Neither is a grant: read the file in the repository.

## LUV

The live platform. What luv.pythai.net serves is the root of this repository; the Ethereum contracts, the self-hosted sign-in and rewards backend, and the protocol papers sit beside it.

[https://github.com/SHAMBA-LUV/LUV](https://github.com/SHAMBA-LUV/LUV) · branch `main` · 232 files · 7,256 kB · main language JavaScript

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 77 | 1,063 kB | the site as served: pages, their scripts and styles, market data files, llms.txt |
| `_deploy/` | 2 | 2,283 B | the redirects and the content security policy for the web server |
| `auth/` | 37 | 497 kB | the backend (Node, Express, PostgreSQL): sign-in, wallets, the LUVdrip ledger, awards, the rewards admin API |
| `contracts/` | 12 | 134 kB | the Solidity sources: the token, the airdrop, the distributor, LUVbus, the smart account |
| `deploy/` | 6 | 95 kB | deployment records and launch pages |
| `docs/` | 11 | 179 kB | the protocol papers and operating documents |
| `gfx/` | 34 | 1,713 kB | images, the brand kit, the heartbeat frames |
| `luv-stock/` | 4 | 21 kB | stock artwork |
| `rainbow3d/` | 14 | 2,304 kB | the 3D Bitcoin rainbow, with its vendored renderer |
| `substrate/` | 27 | 1,204 kB | the page organs: the drip meter, the pulse, the market reader, vendored ethers and QR |
| `test/` | 4 | 23 kB | Foundry tests with no outside library |
| `worlddebt/` | 4 | 21 kB | the world debt page and its data |

<details><summary><code>(root)</code>: 77 files</summary>

| File | Size |
|---|---:|
| [`.gitignore`](https://github.com/SHAMBA-LUV/LUV/blob/main/.gitignore) | 277 B |
| [`404.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/404.html) | 868 B |
| [`LICENSE`](https://github.com/SHAMBA-LUV/LUV/blob/main/LICENSE) | 719 B |
| [`LICENSE.GPLv3`](https://github.com/SHAMBA-LUV/LUV/blob/main/LICENSE.GPLv3) | 34 kB |
| [`LUV.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/LUV.html) | 19 kB |
| [`LUV.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/LUV.md) | 27 kB |
| [`README.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/README.md) | 6,612 B |
| [`SECURITY.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/SECURITY.md) | 3,720 B |
| [`SITE.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/SITE.md) | 3,851 B |
| [`admin.css`](https://github.com/SHAMBA-LUV/LUV/blob/main/admin.css) | 4,441 B |
| [`admin.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/admin.html) | 4,084 B |
| [`admin.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/admin.js) | 55 kB |
| [`dapp.css`](https://github.com/SHAMBA-LUV/LUV/blob/main/dapp.css) | 19 kB |
| [`dapp.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/dapp.html) | 22 kB |
| [`dapp.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/dapp.js) | 6,923 B |
| [`authorize.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/authorize.html) | 4,025 B |
| [`authorize.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/authorize.js) | 2,232 B |
| [`card.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/card.html) | 8,001 B |
| [`card.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/card.js) | 3,962 B |
| [`chart.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/chart.html) | 19 kB |
| [`consent.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/consent.html) | 2,780 B |
| [`consent.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/consent.js) | 2,309 B |
| [`contractaudit.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/contractaudit.html) | 9,095 B |
| [`conv.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/conv.js) | 3,655 B |
| [`docs.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs.html) | 530 B |
| [`emotonomic.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/emotonomic.js) | 9,293 B |
| [`emotonomics.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/emotonomics.html) | 626 B |
| [`engine.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/engine.html) | 602 B |
| [`enter.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/enter.html) | 515 B |
| [`exabyte.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/exabyte.html) | 671 B |
| [`faq.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/faq.html) | 95 kB |
| [`firstluv.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/firstluv.html) | 614 B |
| [`foundry.toml`](https://github.com/SHAMBA-LUV/LUV/blob/main/foundry.toml) | 250 B |
| [`index.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/index.html) | 28 kB |
| [`liqlock.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/liqlock.html) | 30 kB |
| [`liqlock.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/liqlock.js) | 30 kB |
| [`llm.txt`](https://github.com/SHAMBA-LUV/LUV/blob/main/llm.txt) | 2,673 B |
| [`llms-trading.txt`](https://github.com/SHAMBA-LUV/LUV/blob/main/llms-trading.txt) | 11 kB |
| [`llms.txt`](https://github.com/SHAMBA-LUV/LUV/blob/main/llms.txt) | 4,383 B |
| [`lock.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/lock.html) | 9,639 B |
| [`luv.dapp.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/luv.dapp.js) | 41 kB |
| [`luv.live.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/luv.live.json) | 1,063 B |
| [`luvbus.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/luvbus.html) | 16 kB |
| [`luvbus.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/luvbus.js) | 15 kB |
| [`luvchart.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/luvchart.html) | 515 B |
| [`luvchart.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/luvchart.js) | 45 kB |
| [`luveth.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/luveth.html) | 515 B |
| [`luvstory.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/luvstory.html) | 515 B |
| [`luvwallet.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/luvwallet.js) | 7,470 B |
| [`rainbow.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow.html) | 28 kB |
| [`rainbow.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow.js) | 13 kB |
| [`rainbowchart.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbowchart.html) | 14 kB |
| [`rainbowchart.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbowchart.js) | 7,553 B |
| [`rbfaq.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/rbfaq.html) | 44 kB |
| [`rbfaq.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rbfaq.js) | 716 B |
| [`roadmap.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/roadmap.html) | 34 kB |
| [`robots.txt`](https://github.com/SHAMBA-LUV/LUV/blob/main/robots.txt) | 115 B |
| [`role-agent.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-agent.html) | 515 B |
| [`role-expired.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-expired.html) | 515 B |
| [`role-free.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-free.html) | 515 B |
| [`role-member.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-member.html) | 515 B |
| [`role-model.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-model.html) | 515 B |
| [`role-overlord.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-overlord.html) | 515 B |
| [`role-overseer.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-overseer.html) | 515 B |
| [`role-sovereign.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/role-sovereign.html) | 515 B |
| [`sentiment.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/sentiment.html) | 599 B |
| [`shambalha-2026-schedule.pdf`](https://github.com/SHAMBA-LUV/LUV/blob/main/shambalha-2026-schedule.pdf) | 261 kB |
| [`share.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/share.js) | 2,157 B |
| [`site.css`](https://github.com/SHAMBA-LUV/LUV/blob/main/site.css) | 21 kB |
| [`site.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/site.js) | 14 kB |
| [`sitemap.xml`](https://github.com/SHAMBA-LUV/LUV/blob/main/sitemap.xml) | 2,156 B |
| [`stock.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/stock.html) | 318 B |
| [`suites.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/suites.json) | 3,365 B |
| [`topprices.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/topprices.js) | 566 B |
| [`verse.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/verse.html) | 515 B |
| [`view.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/view.html) | 515 B |
| [`wei.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/wei.html) | 602 B |

</details>

<details><summary><code>_deploy/</code>: 2 files</summary>

| File | Size |
|---|---:|
| [`_deploy/csp.txt`](https://github.com/SHAMBA-LUV/LUV/blob/main/_deploy/csp.txt) | 586 B |
| [`_deploy/redirects.conf`](https://github.com/SHAMBA-LUV/LUV/blob/main/_deploy/redirects.conf) | 1,697 B |

</details>

<details><summary><code>auth/</code>: 37 files</summary>

| File | Size |
|---|---:|
| [`auth/.env.example`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/.env.example) | 2,871 B |
| [`auth/README.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/README.md) | 12 kB |
| [`auth/db/schema.sql`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/db/schema.sql) | 14 kB |
| [`auth/package-lock.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/package-lock.json) | 53 kB |
| [`auth/package.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/package.json) | 1,732 B |
| [`auth/scripts/create-luvdrop-signer.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/scripts/create-luvdrop-signer.mjs) | 4,208 B |
| [`auth/src/actions/drip.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/actions/drip.js) | 45 kB |
| [`auth/src/actions/dripctl.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/actions/dripctl.js) | 7,579 B |
| [`auth/src/actions/index.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/actions/index.js) | 18 kB |
| [`auth/src/actions/review.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/actions/review.js) | 2,131 B |
| [`auth/src/airdrop/batch.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/airdrop/batch.js) | 8,458 B |
| [`auth/src/airdrop/gesture.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/airdrop/gesture.js) | 5,731 B |
| [`auth/src/airdrop/voucher.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/airdrop/voucher.js) | 15 kB |
| [`auth/src/auth/identity.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/auth/identity.js) | 5,443 B |
| [`auth/src/auth/session.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/auth/session.js) | 2,140 B |
| [`auth/src/auth/strategies.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/auth/strategies.js) | 4,648 B |
| [`auth/src/config.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/config.js) | 11 kB |
| [`auth/src/db.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/db.js) | 1,765 B |
| [`auth/src/eip712.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/eip712.js) | 2,603 B |
| [`auth/src/ethers.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/ethers.js) | 1,571 B |
| [`auth/src/internal/calculation.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/internal/calculation.js) | 4,506 B |
| [`auth/src/migrate.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/migrate.js) | 662 B |
| [`auth/src/participants.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/participants.js) | 2,594 B |
| [`auth/src/rainbow.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/rainbow.svg) | 111 kB |
| [`auth/src/routes/admin.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/routes/admin.js) | 16 kB |
| [`auth/src/routes/airdrop.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/routes/airdrop.js) | 25 kB |
| [`auth/src/routes/auth.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/routes/auth.js) | 22 kB |
| [`auth/src/server.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/server.js) | 5,906 B |
| [`auth/src/settings.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/settings.js) | 5,944 B |
| [`auth/src/signer-vault.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/signer-vault.js) | 2,985 B |
| [`auth/src/wallet/provision.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/wallet/provision.js) | 7,365 B |
| [`auth/src/wallet/send.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/src/wallet/send.js) | 3,951 B |
| [`auth/test/batch-selftest.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/test/batch-selftest.mjs) | 7,158 B |
| [`auth/test/drip-e2e.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/test/drip-e2e.mjs) | 27 kB |
| [`auth/test/drip-selftest.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/test/drip-selftest.mjs) | 9,502 B |
| [`auth/test/rewards-e2e.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/test/rewards-e2e.mjs) | 23 kB |
| [`auth/test/voucher-selftest.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/auth/test/voucher-selftest.mjs) | 4,948 B |

</details>

<details><summary><code>contracts/</code>: 12 files</summary>

| File | Size |
|---|---:|
| [`contracts/IncentiveDistributor.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/IncentiveDistributor.sol) | 32 kB |
| [`contracts/LUVbus.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/LUVbus.sol) | 14 kB |
| [`contracts/MultiSend.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/MultiSend.sol) | 9,896 B |
| [`contracts/RewardToken.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/RewardToken.sol) | 2,747 B |
| [`contracts/ShambaLuv.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/ShambaLuv.sol) | 24 kB |
| [`contracts/ShambaLuvAirdrop.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/ShambaLuvAirdrop.sol) | 8,694 B |
| [`contracts/aa/AAInterfaces.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/aa/AAInterfaces.sol) | 2,130 B |
| [`contracts/aa/LuvAccount.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/aa/LuvAccount.sol) | 8,374 B |
| [`contracts/aa/LuvAccountFactory.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/aa/LuvAccountFactory.sol) | 3,267 B |
| [`contracts/aa/LuvPaymaster.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/aa/LuvPaymaster.sol) | 5,514 B |
| [`contracts/base/InHouse.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/base/InHouse.sol) | 6,692 B |
| [`contracts/oz/LUVLockerModern.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/oz/LUVLockerModern.sol) | 17 kB |

</details>

<details><summary><code>deploy/</code>: 6 files</summary>

| File | Size |
|---|---:|
| [`deploy/IncentiveDistributor.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/deploy/IncentiveDistributor.json) | 61 kB |
| [`deploy/deploy-and-test-anvil.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/deploy/deploy-and-test-anvil.mjs) | 11 kB |
| [`deploy/deploy-full-anvil.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/deploy/deploy-full-anvil.mjs) | 4,380 B |
| [`deploy/deploy-launch-anvil.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/deploy/deploy-launch-anvil.mjs) | 11 kB |
| [`deploy/deploy-luv-anvil.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/deploy/deploy-luv-anvil.mjs) | 3,696 B |
| [`deploy/fee-exempt.mjs`](https://github.com/SHAMBA-LUV/LUV/blob/main/deploy/fee-exempt.mjs) | 2,694 B |

</details>

<details><summary><code>docs/</code>: 11 files</summary>

| File | Size |
|---|---:|
| [`docs/LUVDRIP.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/LUVDRIP.md) | 18 kB |
| [`docs/LUVDROP_GO_LIVE.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/LUVDROP_GO_LIVE.md) | 13 kB |
| [`docs/LUV_ENGINE.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/LUV_ENGINE.md) | 32 kB |
| [`docs/MULTISEND.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/MULTISEND.md) | 6,831 B |
| [`docs/OAUTH_SETUP.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/OAUTH_SETUP.md) | 7,380 B |
| [`docs/REWARDS_ADMIN.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/REWARDS_ADMIN.md) | 3,694 B |
| [`docs/SENTIMENT.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/SENTIMENT.md) | 55 kB |
| [`docs/SIGNER_VAULT.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/SIGNER_VAULT.md) | 3,371 B |
| [`docs/THE_EXABYTE_THE_ETHER_AND_THE_LUV.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/THE_EXABYTE_THE_ETHER_AND_THE_LUV.md) | 9,427 B |
| [`docs/WEI_OF_LUV.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/WEI_OF_LUV.md) | 15 kB |
| [`docs/passed.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/docs/passed.md) | 15 kB |

</details>

<details><summary><code>gfx/</code>: 34 files</summary>

| File | Size |
|---|---:|
| [`gfx/brand/README.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/README.md) | 879 B |
| [`gfx/brand/etherscan_wordmark_dark.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/etherscan_wordmark_dark.svg) | 9,495 B |
| [`gfx/brand/etherscan_wordmark_light.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/etherscan_wordmark_light.svg) | 9,493 B |
| [`gfx/brand/metamask-fox.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/metamask-fox.svg) | 1,412 B |
| [`gfx/brand/uniswap_horizontal_pink.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/uniswap_horizontal_pink.svg) | 11 kB |
| [`gfx/brand/uniswap_horizontal_white.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/uniswap_horizontal_white.svg) | 11 kB |
| [`gfx/brand/uniswap_icon_pink.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/uniswap_icon_pink.svg) | 8,076 B |
| [`gfx/brand/uniswap_icon_white.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/brand/uniswap_icon_white.svg) | 8,058 B |
| [`gfx/dollar-180.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/dollar-180.png) | 22 kB |
| [`gfx/dollar-96.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/dollar-96.png) | 9,718 B |
| [`gfx/dollar.ico`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/dollar.ico) | 15 kB |
| [`gfx/heart-512.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-512.png) | 70 kB |
| [`gfx/heart-beat/a0.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a0.png) | 1,307 B |
| [`gfx/heart-beat/a1.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a1.png) | 1,284 B |
| [`gfx/heart-beat/a2.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a2.png) | 1,085 B |
| [`gfx/heart-beat/a3.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a3.png) | 1,046 B |
| [`gfx/heart-beat/a4.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a4.png) | 1,085 B |
| [`gfx/heart-beat/a5.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a5.png) | 1,307 B |
| [`gfx/heart-beat/a6.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a6.png) | 1,307 B |
| [`gfx/heart-beat/a7.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/a7.png) | 1,307 B |
| [`gfx/heart-beat/n0.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n0.png) | 1,307 B |
| [`gfx/heart-beat/n1.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n1.png) | 1,210 B |
| [`gfx/heart-beat/n2.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n2.png) | 1,049 B |
| [`gfx/heart-beat/n3.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n3.png) | 1,061 B |
| [`gfx/heart-beat/n4.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n4.png) | 1,049 B |
| [`gfx/heart-beat/n5.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n5.png) | 1,307 B |
| [`gfx/heart-beat/n6.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n6.png) | 1,307 B |
| [`gfx/heart-beat/n7.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart-beat/n7.png) | 1,307 B |
| [`gfx/heart.svg`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/heart.svg) | 529 B |
| [`gfx/logo-transparent.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/logo-transparent.png) | 418 kB |
| [`gfx/logo.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/logo.png) | 365 kB |
| [`gfx/luv-128.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/luv-128.png) | 25 kB |
| [`gfx/og-card.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/og-card.png) | 412 kB |
| [`gfx/rainbow.png`](https://github.com/SHAMBA-LUV/LUV/blob/main/gfx/rainbow.png) | 300 kB |

</details>

<details><summary><code>luv-stock/</code>: 4 files</summary>

| File | Size |
|---|---:|
| [`luv-stock/README.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/luv-stock/README.md) | 1,505 B |
| [`luv-stock/luvstock.py`](https://github.com/SHAMBA-LUV/LUV/blob/main/luv-stock/luvstock.py) | 9,103 B |
| [`luv-stock/main.py`](https://github.com/SHAMBA-LUV/LUV/blob/main/luv-stock/main.py) | 10 kB |
| [`luv-stock/requirements.txt`](https://github.com/SHAMBA-LUV/LUV/blob/main/luv-stock/requirements.txt) | 143 B |

</details>

<details><summary><code>rainbow3d/</code>: 14 files</summary>

| File | Size |
|---|---:|
| [`rainbow3d/data/backtest.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/data/backtest.json) | 14 kB |
| [`rainbow3d/data/prices.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/data/prices.json) | 78 kB |
| [`rainbow3d/index.html`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/index.html) | 4,482 B |
| [`rainbow3d/main.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/main.js) | 25 kB |
| [`rainbow3d/model/house.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/model/house.json) | 1,894 B |
| [`rainbow3d/model/modern.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/model/modern.json) | 2,063 B |
| [`rainbow3d/model/rainbow.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/model/rainbow.json) | 2,526 B |
| [`rainbow3d/rainbow.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/rainbow.js) | 3,815 B |
| [`rainbow3d/vendor/OrbitControls.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/vendor/OrbitControls.js) | 40 kB |
| [`rainbow3d/vendor/README.txt`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/vendor/README.txt) | 345 B |
| [`rainbow3d/vendor/THREE-LICENSE`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/vendor/THREE-LICENSE) | 1,081 B |
| [`rainbow3d/vendor/VRButton.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/vendor/VRButton.js) | 6,129 B |
| [`rainbow3d/vendor/three.core.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/vendor/three.core.js) | 1,466 kB |
| [`rainbow3d/vendor/three.module.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/rainbow3d/vendor/three.module.js) | 659 kB |

</details>

<details><summary><code>substrate/</code>: 27 files</summary>

| File | Size |
|---|---:|
| [`substrate/d3.min.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/d3.min.js) | 273 kB |
| [`substrate/emotonomic.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/emotonomic.js) | 9,293 B |
| [`substrate/ethers.umd.min.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/ethers.umd.min.js) | 494 kB |
| [`substrate/heart.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/heart.js) | 8,132 B |
| [`substrate/luv-automindx.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-automindx.js) | 19 kB |
| [`substrate/luv-cardshare.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-cardshare.js) | 6,065 B |
| [`substrate/luv-drip.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-drip.js) | 13 kB |
| [`substrate/luv-engine.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-engine.js) | 33 kB |
| [`substrate/luv-enter.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-enter.js) | 5,809 B |
| [`substrate/luv-frame.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-frame.js) | 13 kB |
| [`substrate/luv-lockgate.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-lockgate.js) | 2,862 B |
| [`substrate/luv-luvchart.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-luvchart.js) | 41 kB |
| [`substrate/luv-market.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-market.js) | 36 kB |
| [`substrate/luv-market.js.xml`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-market.js.xml) | 853 B |
| [`substrate/luv-price.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-price.js) | 14 kB |
| [`substrate/luv-pulse.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-pulse.js) | 8,900 B |
| [`substrate/luv-pulse.js.xml`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-pulse.js.xml) | 1,459 B |
| [`substrate/luv-rainbow.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-rainbow.js) | 50 kB |
| [`substrate/luv-rainbowchart.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-rainbowchart.js) | 38 kB |
| [`substrate/luv-role.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-role.js) | 4,320 B |
| [`substrate/luv-screener.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-screener.js) | 17 kB |
| [`substrate/luv-share.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-share.js) | 18 kB |
| [`substrate/luv-story.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-story.js) | 8,766 B |
| [`substrate/luv-wei.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/luv-wei.js) | 2,112 B |
| [`substrate/qrcode.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/qrcode.js) | 55 kB |
| [`substrate/sane.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/sane.js) | 21 kB |
| [`substrate/substrate-probe.js`](https://github.com/SHAMBA-LUV/LUV/blob/main/substrate/substrate-probe.js) | 11 kB |

</details>

<details><summary><code>test/</code>: 4 files</summary>

| File | Size |
|---|---:|
| [`test/MockRouter.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/test/MockRouter.sol) | 2,345 B |
| [`test/ShambaLuv.t.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/test/ShambaLuv.t.sol) | 14 kB |
| [`test/ShambaLuvAirdrop.t.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/test/ShambaLuvAirdrop.t.sol) | 4,479 B |
| [`test/TwTest.sol`](https://github.com/SHAMBA-LUV/LUV/blob/main/test/TwTest.sol) | 2,189 B |

</details>

<details><summary><code>worlddebt/</code>: 4 files</summary>

| File | Size |
|---|---:|
| [`worlddebt/ANALYSIS.md`](https://github.com/SHAMBA-LUV/LUV/blob/main/worlddebt/ANALYSIS.md) | 4,476 B |
| [`worlddebt/data/worlddebt.json`](https://github.com/SHAMBA-LUV/LUV/blob/main/worlddebt/data/worlddebt.json) | 5,527 B |
| [`worlddebt/diagnostics.py`](https://github.com/SHAMBA-LUV/LUV/blob/main/worlddebt/diagnostics.py) | 5,777 B |
| [`worlddebt/fetch_worlddebt.py`](https://github.com/SHAMBA-LUV/LUV/blob/main/worlddebt/fetch_worlddebt.py) | 5,279 B |

</details>

## SHAMBALUV

The canonical documents and the contract lineage: the LUV paper, the whitepaper, emotonomics, reflections, the lock, security, firstLUV, and the deployment records.

[https://github.com/SHAMBA-LUV/SHAMBALUV](https://github.com/SHAMBA-LUV/SHAMBALUV) · branch `main` · 90 files · 1,317 kB · main language Solidity

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 8 | 102 kB |  |
| `auth/` | 19 | 71 kB |  |
| `contracts/` | 17 | 651 kB |  |
| `deploy/` | 14 | 166 kB |  |
| `docs/` | 22 | 243 kB |  |
| `luvdrop/` | 6 | 61 kB |  |
| `test/` | 4 | 23 kB |  |

<details><summary><code>(root)</code>: 8 files</summary>

| File | Size |
|---|---:|
| [`.gitignore`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/.gitignore) | 37 B |
| [`AUDIT.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/AUDIT.md) | 9,468 B |
| [`DeploymentDetails.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/DeploymentDetails.md) | 7,562 B |
| [`LUV.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/LUV.md) | 27 kB |
| [`README.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/README.md) | 14 kB |
| [`SUMMARY.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/SUMMARY.md) | 11 kB |
| [`TECHNICAL.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/TECHNICAL.md) | 33 kB |
| [`foundry.toml`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/foundry.toml) | 940 B |

</details>

<details><summary><code>auth/</code>: 19 files</summary>

| File | Size |
|---|---:|
| [`auth/.env.example`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/.env.example) | 2,871 B |
| [`auth/README.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/README.md) | 11 kB |
| [`auth/db/schema.sql`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/db/schema.sql) | 2,896 B |
| [`auth/package.json`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/package.json) | 1,515 B |
| [`auth/src/airdrop/gesture.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/airdrop/gesture.js) | 5,731 B |
| [`auth/src/airdrop/voucher.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/airdrop/voucher.js) | 8,700 B |
| [`auth/src/auth/identity.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/auth/identity.js) | 2,492 B |
| [`auth/src/auth/session.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/auth/session.js) | 1,883 B |
| [`auth/src/auth/strategies.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/auth/strategies.js) | 4,648 B |
| [`auth/src/config.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/config.js) | 4,516 B |
| [`auth/src/db.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/db.js) | 1,765 B |
| [`auth/src/eip712.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/eip712.js) | 2,603 B |
| [`auth/src/ethers.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/ethers.js) | 1,571 B |
| [`auth/src/migrate.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/migrate.js) | 662 B |
| [`auth/src/routes/airdrop.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/routes/airdrop.js) | 2,012 B |
| [`auth/src/routes/auth.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/routes/auth.js) | 3,082 B |
| [`auth/src/server.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/server.js) | 4,169 B |
| [`auth/src/wallet/provision.js`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/src/wallet/provision.js) | 5,244 B |
| [`auth/test/voucher-selftest.mjs`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/auth/test/voucher-selftest.mjs) | 4,948 B |

</details>

<details><summary><code>contracts/</code>: 17 files</summary>

| File | Size |
|---|---:|
| [`contracts/CC.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/CC.sol) | 19 kB |
| [`contracts/LUV.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV.sol) | 30 kB |
| [`contracts/LUV100Q.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV100Q.sol) | 89 kB |
| [`contracts/LUV2.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV2.sol) | 31 kB |
| [`contracts/LUV3.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV3.sol) | 31 kB |
| [`contracts/LUV4.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV4.sol) | 36 kB |
| [`contracts/LUV5.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV5.sol) | 39 kB |
| [`contracts/LUV6.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV6.sol) | 43 kB |
| [`contracts/LUV7.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV7.sol) | 50 kB |
| [`contracts/LUV8.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV8.sol) | 50 kB |
| [`contracts/LUV8_flattened.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV8_flattened.sol) | 84 kB |
| [`contracts/LUV_polygonscan.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/LUV_polygonscan.sol) | 81 kB |
| [`contracts/MultiSend.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/MultiSend.sol) | 9,212 B |
| [`contracts/ShambaLuv.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/ShambaLuv.sol) | 24 kB |
| [`contracts/ShambaLuvAirdop_VERIFICATION.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/ShambaLuvAirdop_VERIFICATION.sol) | 21 kB |
| [`contracts/ShambaLuvAirdrop.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/ShambaLuvAirdrop.sol) | 8,694 B |
| [`contracts/basis.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/contracts/basis.sol) | 5,462 B |

</details>

<details><summary><code>deploy/</code>: 14 files</summary>

| File | Size |
|---|---:|
| [`deploy/AirdropDeploy.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/AirdropDeploy.md) | 8,049 B |
| [`deploy/LUV8_verification.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/LUV8_verification.sol) | 84 kB |
| [`deploy/ShambaLuvAirdrop_Deployment.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/ShambaLuvAirdrop_Deployment.md) | 8,063 B |
| [`deploy/VERIFICATION.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/VERIFICATION.md) | 5,321 B |
| [`deploy/VERIFICATION_GUIDE.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/VERIFICATION_GUIDE.md) | 6,798 B |
| [`deploy/deploy-airdrop.sh`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/deploy-airdrop.sh) | 11 kB |
| [`deploy/deploy-and-test-anvil.mjs`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/deploy-and-test-anvil.mjs) | 11 kB |
| [`deploy/deploy-full-anvil.mjs`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/deploy-full-anvil.mjs) | 4,380 B |
| [`deploy/deploy-live.sh`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/deploy-live.sh) | 8,573 B |
| [`deploy/deploy-luv-anvil.mjs`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/deploy-luv-anvil.mjs) | 3,696 B |
| [`deploy/fee-exempt.mjs`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/fee-exempt.mjs) | 2,694 B |
| [`deploy/luv-suites.json`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/luv-suites.json) | 3,365 B |
| [`deploy/verify-airdrop.sh`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/verify-airdrop.sh) | 830 B |
| [`deploy/verify_contract.sh`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/deploy/verify_contract.sh) | 9,196 B |

</details>

<details><summary><code>docs/</code>: 22 files</summary>

| File | Size |
|---|---:|
| [`docs/ACCURACY.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/ACCURACY.md) | 8,262 B |
| [`docs/COMPREHENSIVE.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/COMPREHENSIVE.md) | 20 kB |
| [`docs/EMOTONOMICS.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/EMOTONOMICS.md) | 31 kB |
| [`docs/HOLDER_BALANCE_CALCULATION.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/HOLDER_BALANCE_CALCULATION.md) | 3,656 B |
| [`docs/LIQLOCK.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/LIQLOCK.md) | 10,103 B |
| [`docs/LUVPAPER.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/LUVPAPER.md) | 8,866 B |
| [`docs/MAXTRANSFER.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/MAXTRANSFER.md) | 19 kB |
| [`docs/NFT.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/NFT.md) | 246 B |
| [`docs/PHASE4.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/PHASE4.md) | 16 kB |
| [`docs/POLYGON_DEPLOYMENT_GUIDE.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/POLYGON_DEPLOYMENT_GUIDE.md) | 1,271 B |
| [`docs/REFLECTIONS.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/REFLECTIONS.md) | 18 kB |
| [`docs/REFLECTION_TEST_SUMMARY.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/REFLECTION_TEST_SUMMARY.md) | 5,959 B |
| [`docs/SECURITY.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/SECURITY.md) | 16 kB |
| [`docs/SECURITY_ENHANCEMENTS.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/SECURITY_ENHANCEMENTS.md) | 19 kB |
| [`docs/TEAM.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/TEAM.md) | 21 kB |
| [`docs/TIMELOCK_DELAY.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/TIMELOCK_DELAY.md) | 7,649 B |
| [`docs/TRILLIONS_CALCULATION.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/TRILLIONS_CALCULATION.md) | 5,199 B |
| [`docs/TeamFeeTracker.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/TeamFeeTracker.md) | 5,179 B |
| [`docs/WHITEPAPER.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/WHITEPAPER.md) | 14 kB |
| [`docs/firstLUV.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/firstLUV.md) | 10,187 B |
| [`docs/resonate.svg`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/resonate.svg) | 2,229 B |
| [`docs/wallets.txt`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/docs/wallets.txt) | 906 B |

</details>

<details><summary><code>luvdrop/</code>: 6 files</summary>

| File | Size |
|---|---:|
| [`luvdrop/README.md`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/luvdrop/README.md) | 14 kB |
| [`luvdrop/check-2026-11-09.json`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/luvdrop/check-2026-11-09.json) | 21 kB |
| [`luvdrop/check.mjs`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/luvdrop/check.mjs) | 6,468 B |
| [`luvdrop/delivery-map.json`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/luvdrop/delivery-map.json) | 3,981 B |
| [`luvdrop/polygon-holders-96988358.csv`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/luvdrop/polygon-holders-96988358.csv) | 8,787 B |
| [`luvdrop/polygon-holders-96988358.json`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/luvdrop/polygon-holders-96988358.json) | 8,225 B |

</details>

<details><summary><code>test/</code>: 4 files</summary>

| File | Size |
|---|---:|
| [`test/MockRouter.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/test/MockRouter.sol) | 2,345 B |
| [`test/ShambaLuv.t.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/test/ShambaLuv.t.sol) | 14 kB |
| [`test/ShambaLuvAirdrop.t.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/test/ShambaLuvAirdrop.t.sol) | 4,479 B |
| [`test/TwTest.sol`](https://github.com/SHAMBA-LUV/SHAMBALUV/blob/main/test/TwTest.sol) | 2,189 B |

</details>

## liq-locker

The ownerless liquidity timelock that holds 100% of the LUV/WETH position: extend-only, TIME and BLOCK gates, with its dapp, tests and deployment report.

[https://github.com/SHAMBA-LUV/liq-locker](https://github.com/SHAMBA-LUV/liq-locker) · branch `main` · 74 files · 862 kB · main language Solidity

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 13 | 89 kB |  |
| `.history/` | 1 | 1,569 B |  |
| `dapp/` | 18 | 482 kB |  |
| `deploy/` | 3 | 5,751 B |  |
| `docs/` | 14 | 40 kB |  |
| `script/` | 1 | 2,619 B |  |
| `src/` | 7 | 61 kB |  |
| `test/` | 17 | 179 kB |  |

<details><summary><code>(root)</code>: 13 files</summary>

| File | Size |
|---|---:|
| [`.gitignore`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/.gitignore) | 170 B |
| [`.gitmodules`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/.gitmodules) | 97 B |
| [`AUDIT.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/AUDIT.md) | 20 kB |
| [`GATE_ATTACK_RESULTS.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/GATE_ATTACK_RESULTS.md) | 6,985 B |
| [`LICENSE`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/LICENSE) | 11 kB |
| [`Makefile`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/Makefile) | 1,368 B |
| [`PRODUCTION.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/PRODUCTION.md) | 11 kB |
| [`README.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/README.md) | 6,803 B |
| [`foundry.toml`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/foundry.toml) | 1,704 B |
| [`remappings.txt`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/remappings.txt) | 30 B |
| [`technical.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/technical.md) | 12 kB |
| [`test.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test.md) | 11 kB |
| [`usage.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/usage.md) | 8,023 B |

</details>

<details><summary><code>.history/</code>: 1 files</summary>

| File | Size |
|---|---:|
| [`.history/0x10f7ee226b16bea7f365dc1edef159fc1957d169.jsonl`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/.history/0x10f7ee226b16bea7f365dc1edef159fc1957d169.jsonl) | 1,569 B |

</details>

<details><summary><code>dapp/</code>: 18 files</summary>

| File | Size |
|---|---:|
| [`dapp/abi.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/abi.js) | 19 kB |
| [`dapp/dapp.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/dapp.js) | 8,651 B |
| [`dapp/app.ts`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/app.ts) | 10 kB |
| [`dapp/boot.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/boot.js) | 471 B |
| [`dapp/build-abi.py`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/build-abi.py) | 787 B |
| [`dapp/dapp.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/dapp.js) | 7,624 B |
| [`dapp/dapp.tsx`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/dapp.tsx) | 7,257 B |
| [`dapp/gfx/logo.png`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/gfx/logo.png) | 365 kB |
| [`dapp/index.html`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/index.html) | 772 B |
| [`dapp/interact.css`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/interact.css) | 2,253 B |
| [`dapp/interact.html`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/interact.html) | 5,858 B |
| [`dapp/interact.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/interact.js) | 25 kB |
| [`dapp/liqlock.html`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/liqlock.html) | 14 kB |
| [`dapp/liqlock.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/liqlock.js) | 6,910 B |
| [`dapp/modules/augmented.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/modules/augmented.js) | 1,869 B |
| [`dapp/modules/augmented.ts`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/modules/augmented.ts) | 1,798 B |
| [`dapp/modules/keccak.js`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/modules/keccak.js) | 2,550 B |
| [`dapp/styled.css`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/dapp/styled.css) | 3,997 B |

</details>

<details><summary><code>deploy/</code>: 3 files</summary>

| File | Size |
|---|---:|
| [`deploy/autotauribuild.sh`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/deploy/autotauribuild.sh) | 2,321 B |
| [`deploy/mainnet.json`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/deploy/mainnet.json) | 2,828 B |
| [`deploy/tauri.conf.template.json`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/deploy/tauri.conf.template.json) | 602 B |

</details>

<details><summary><code>docs/</code>: 14 files</summary>

| File | Size |
|---|---:|
| [`docs/DEPLOYMENT.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/DEPLOYMENT.md) | 8,012 B |
| [`docs/RECOGNITION_REQUESTS.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/RECOGNITION_REQUESTS.md) | 5,096 B |
| [`docs/deploy.s.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/deploy.s.md) | 1,799 B |
| [`docs/ecdsa_lib.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/ecdsa_lib.md) | 1,921 B |
| [`docs/eip712_lib.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/eip712_lib.md) | 1,851 B |
| [`docs/i_signature_verifier.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/i_signature_verifier.md) | 1,474 B |
| [`docs/in_house.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/in_house.md) | 2,503 B |
| [`docs/liquidity_locker.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/liquidity_locker.md) | 3,585 B |
| [`docs/liquidity_locker.t.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/liquidity_locker.t.md) | 2,268 B |
| [`docs/locker_door.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/locker_door.md) | 4,902 B |
| [`docs/locker_door.t.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/locker_door.t.md) | 2,063 B |
| [`docs/mocks.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/mocks.md) | 1,681 B |
| [`docs/time_base.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/time_base.md) | 2,257 B |
| [`docs/verifier_ecdsa.md`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/docs/verifier_ecdsa.md) | 1,277 B |

</details>

<details><summary><code>script/</code>: 1 files</summary>

| File | Size |
|---|---:|
| [`script/deploy.s.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/script/deploy.s.sol) | 2,619 B |

</details>

<details><summary><code>src/</code>: 7 files</summary>

| File | Size |
|---|---:|
| [`src/ecdsa_lib.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/src/ecdsa_lib.sol) | 3,158 B |
| [`src/eip712_lib.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/src/eip712_lib.sol) | 1,857 B |
| [`src/i_signature_verifier.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/src/i_signature_verifier.sol) | 972 B |
| [`src/in_house.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/src/in_house.sol) | 3,909 B |
| [`src/liquidity_locker.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/src/liquidity_locker.sol) | 36 kB |
| [`src/locker_door.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/src/locker_door.sol) | 15 kB |
| [`src/verifier_ecdsa.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/src/verifier_ecdsa.sol) | 1,086 B |

</details>

<details><summary><code>test/</code>: 17 files</summary>

| File | Size |
|---|---:|
| [`test/audit_regressions.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/audit_regressions.t.sol) | 7,509 B |
| [`test/ecdsa_differential.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/ecdsa_differential.t.sol) | 9,333 B |
| [`test/gate_attack.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/gate_attack.t.sol) | 16 kB |
| [`test/liquidity_locker.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/liquidity_locker.t.sol) | 15 kB |
| [`test/liquidity_locker_across_time.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/liquidity_locker_across_time.t.sol) | 12 kB |
| [`test/liquidity_locker_fork.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/liquidity_locker_fork.t.sol) | 14 kB |
| [`test/liquidity_locker_gates.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/liquidity_locker_gates.t.sol) | 16 kB |
| [`test/liquidity_locker_interest.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/liquidity_locker_interest.t.sol) | 12 kB |
| [`test/liquidity_locker_invariant.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/liquidity_locker_invariant.t.sol) | 10 kB |
| [`test/liquidity_locker_time.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/liquidity_locker_time.t.sol) | 6,420 B |
| [`test/locker_door.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/locker_door.t.sol) | 14 kB |
| [`test/locks_of_gas.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/locks_of_gas.t.sol) | 5,618 B |
| [`test/malicious_verifier.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/malicious_verifier.t.sol) | 11 kB |
| [`test/mocks.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/mocks.sol) | 4,777 B |
| [`test/redemption_fork.t.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/redemption_fork.t.sol) | 13 kB |
| [`test/reference/OZ_ECDSA.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/reference/OZ_ECDSA.sol) | 12 kB |
| [`test/time_base.sol`](https://github.com/SHAMBA-LUV/liq-locker/blob/main/test/time_base.sol) | 1,498 B |

</details>

## luv-locker

The reflection vault, rewritten: principal on an extend-only timer, reflections harvestable by the depositor, no owner. The LUVfund's contract. Not deployed.

[https://github.com/SHAMBA-LUV/luv-locker](https://github.com/SHAMBA-LUV/luv-locker) · branch `main` · 35 files · 236 kB · main language Solidity

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 13 | 80 kB |  |
| `docs/` | 6 | 15 kB |  |
| `script/` | 2 | 4,050 B |  |
| `src/` | 3 | 50 kB |  |
| `test/` | 11 | 88 kB |  |

<details><summary><code>(root)</code>: 13 files</summary>

| File | Size |
|---|---:|
| [`.gitignore`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/.gitignore) | 170 B |
| [`.gitmodules`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/.gitmodules) | 97 B |
| [`AUDIT.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/AUDIT.md) | 18 kB |
| [`GATE_ATTACK_RESULTS.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/GATE_ATTACK_RESULTS.md) | 7,552 B |
| [`LICENSE`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/LICENSE) | 11 kB |
| [`Makefile`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/Makefile) | 1,204 B |
| [`PRODUCTION.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/PRODUCTION.md) | 7,443 B |
| [`README.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/README.md) | 3,837 B |
| [`foundry.toml`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/foundry.toml) | 1,247 B |
| [`remappings.txt`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/remappings.txt) | 30 B |
| [`technical.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/technical.md) | 7,797 B |
| [`test.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test.md) | 17 kB |
| [`usage.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/usage.md) | 5,421 B |

</details>

<details><summary><code>docs/</code>: 6 files</summary>

| File | Size |
|---|---:|
| [`docs/deploy.s.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/docs/deploy.s.md) | 1,304 B |
| [`docs/in_house.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/docs/in_house.md) | 2,503 B |
| [`docs/luv_locker.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/docs/luv_locker.md) | 5,033 B |
| [`docs/luv_locker.t.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/docs/luv_locker.t.md) | 2,574 B |
| [`docs/mocks.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/docs/mocks.md) | 1,439 B |
| [`docs/time_base.md`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/docs/time_base.md) | 2,257 B |

</details>

<details><summary><code>script/</code>: 2 files</summary>

| File | Size |
|---|---:|
| [`script/deploy.s.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/script/deploy.s.sol) | 2,248 B |
| [`script/test_200y.sh`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/script/test_200y.sh) | 1,802 B |

</details>

<details><summary><code>src/</code>: 3 files</summary>

| File | Size |
|---|---:|
| [`src/in_house.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/src/in_house.sol) | 3,180 B |
| [`src/luv_locker.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/src/luv_locker.sol) | 23 kB |
| [`src/luv_locker_200y.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/src/luv_locker_200y.sol) | 24 kB |

</details>

<details><summary><code>test/</code>: 11 files</summary>

| File | Size |
|---|---:|
| [`test/gate_attack.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/gate_attack.t.sol) | 13 kB |
| [`test/luv_locker.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker.t.sol) | 12 kB |
| [`test/luv_locker_200y.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker_200y.t.sol) | 4,722 B |
| [`test/luv_locker_dust.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker_dust.t.sol) | 11 kB |
| [`test/luv_locker_fork.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker_fork.t.sol) | 13 kB |
| [`test/luv_locker_invariant.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker_invariant.t.sol) | 11 kB |
| [`test/luv_locker_reflect_on_transfer.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker_reflect_on_transfer.t.sol) | 6,197 B |
| [`test/luv_locker_review_2026_10.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker_review_2026_10.t.sol) | 7,356 B |
| [`test/luv_locker_time.t.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/luv_locker_time.t.sol) | 7,103 B |
| [`test/mocks.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/mocks.sol) | 2,522 B |
| [`test/time_base.sol`](https://github.com/SHAMBA-LUV/luv-locker/blob/main/test/time_base.sol) | 1,498 B |

</details>

## vesting

Two ways to vest or lock a reflection token, side by side with tests: a fork of the OpenZeppelin method and the in-house standard. `lib/` is vendored third-party code.

[https://github.com/SHAMBA-LUV/vesting](https://github.com/SHAMBA-LUV/vesting) · branch `main` · 1242 files · 15.4 MB · main language Solidity

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `.github/` | 1 | 403 B |  |
| `(root)` | 6 | 20 kB |  |
| `docs/` | 17 | 201 kB |  |
| `lib/` | 1203 | 15.0 MB |  |
| `src/` | 10 | 120 kB |  |
| `test/` | 5 | 40 kB |  |

<details><summary><code>.github/</code>: 1 files</summary>

| File | Size |
|---|---:|
| [`.github/workflows/test.yml`](https://github.com/SHAMBA-LUV/vesting/blob/main/.github/workflows/test.yml) | 403 B |

</details>

<details><summary><code>(root)</code>: 6 files</summary>

| File | Size |
|---|---:|
| [`.gitignore`](https://github.com/SHAMBA-LUV/vesting/blob/main/.gitignore) | 48 B |
| [`LICENSE`](https://github.com/SHAMBA-LUV/vesting/blob/main/LICENSE) | 11 kB |
| [`NOTICE`](https://github.com/SHAMBA-LUV/vesting/blob/main/NOTICE) | 803 B |
| [`README.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/README.md) | 7,285 B |
| [`foundry.toml`](https://github.com/SHAMBA-LUV/vesting/blob/main/foundry.toml) | 498 B |
| [`remappings.txt`](https://github.com/SHAMBA-LUV/vesting/blob/main/remappings.txt) | 93 B |

</details>

<details><summary><code>docs/</code>: 17 files</summary>

| File | Size |
|---|---:|
| [`docs/README.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/README.md) | 2,625 B |
| [`docs/src/inhouse/LIQlocker.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/LIQlocker.md) | 27 kB |
| [`docs/src/inhouse/LUVlocker.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/LUVlocker.md) | 18 kB |
| [`docs/src/inhouse/contract_builder.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/contract_builder.md) | 9,330 B |
| [`docs/src/inhouse/ecdsa_lib.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/ecdsa_lib.md) | 8,781 B |
| [`docs/src/inhouse/in_house.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/in_house.md) | 7,985 B |
| [`docs/src/inhouse/lock_deed_1155.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/lock_deed_1155.md) | 12 kB |
| [`docs/src/inhouse/locker.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/locker.md) | 19 kB |
| [`docs/src/inhouse/wallet_factory.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/inhouse/wallet_factory.md) | 13 kB |
| [`docs/src/method/luv_vesting_factory.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/method/luv_vesting_factory.md) | 7,744 B |
| [`docs/src/method/luv_vesting_wallet.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/src/method/luv_vesting_wallet.md) | 9,812 B |
| [`docs/test/inhouse/casebook.t.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/test/inhouse/casebook.t.md) | 9,318 B |
| [`docs/test/inhouse/two_centuries.t.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/test/inhouse/two_centuries.t.md) | 7,243 B |
| [`docs/test/method/difference.t.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/test/method/difference.t.md) | 3,975 B |
| [`docs/test/method/luv_vesting_wallet.t.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/test/method/luv_vesting_wallet.t.md) | 6,863 B |
| [`docs/test/method/mocks.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/test/method/mocks.md) | 3,423 B |
| [`docs/vesting.md`](https://github.com/SHAMBA-LUV/vesting/blob/main/docs/vesting.md) | 36 kB |

</details>

<details><summary><code>lib/</code>: 1203 files, vendored, not listed</summary></details>

<details><summary><code>src/</code>: 10 files</summary>

| File | Size |
|---|---:|
| [`src/inhouse/LIQlocker.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/LIQlocker.sol) | 36 kB |
| [`src/inhouse/LUVlocker.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/LUVlocker.sol) | 22 kB |
| [`src/inhouse/contract_builder.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/contract_builder.sol) | 5,037 B |
| [`src/inhouse/ecdsa_lib.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/ecdsa_lib.sol) | 3,110 B |
| [`src/inhouse/in_house.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/in_house.sol) | 3,172 B |
| [`src/inhouse/lock_deed_1155.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/lock_deed_1155.sol) | 11 kB |
| [`src/inhouse/locker.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/locker.sol) | 25 kB |
| [`src/inhouse/wallet_factory.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/inhouse/wallet_factory.sol) | 6,356 B |
| [`src/method/luv_vesting_factory.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/method/luv_vesting_factory.sol) | 3,470 B |
| [`src/method/luv_vesting_wallet.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/src/method/luv_vesting_wallet.sol) | 7,314 B |

</details>

<details><summary><code>test/</code>: 5 files</summary>

| File | Size |
|---|---:|
| [`test/inhouse/casebook.t.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/test/inhouse/casebook.t.sol) | 15 kB |
| [`test/inhouse/two_centuries.t.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/test/inhouse/two_centuries.t.sol) | 9,228 B |
| [`test/method/difference.t.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/test/method/difference.t.sol) | 4,234 B |
| [`test/method/luv_vesting_wallet.t.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/test/method/luv_vesting_wallet.t.sol) | 8,265 B |
| [`test/method/mocks.sol`](https://github.com/SHAMBA-LUV/vesting/blob/main/test/method/mocks.sol) | 2,966 B |

</details>

## luv-site-archive

The complete first luv.pythai.net, frozen on 2026-09-05, with its own MAP.md.

[https://github.com/SHAMBA-LUV/luv-site-archive](https://github.com/SHAMBA-LUV/luv-site-archive) · branch `main` · 193 files · 4,408 kB · main language HTML

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 3 | 16 kB |  |
| `_infra/` | 5 | 8,030 B |  |
| `site/` | 185 | 4,384 kB |  |

<details><summary><code>(root)</code>: 3 files</summary>

| File | Size |
|---|---:|
| [`.gitignore`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/.gitignore) | 61 B |
| [`MAP.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/MAP.md) | 15 kB |
| [`README.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/README.md) | 858 B |

</details>

<details><summary><code>_infra/</code>: 5 files</summary>

| File | Size |
|---|---:|
| [`_infra/luv-market.service`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/_infra/luv-market.service) | 260 B |
| [`_infra/luv-market.timer`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/_infra/luv-market.timer) | 147 B |
| [`_infra/luv.env.redacted`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/_infra/luv.env.redacted) | 1,724 B |
| [`_infra/luv.pythai.net.conf`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/_infra/luv.pythai.net.conf) | 3,779 B |
| [`_infra/luv.service`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/_infra/luv.service) | 2,120 B |

</details>

<details><summary><code>site/</code>: 185 files</summary>

| File | Size |
|---|---:|
| [`site/.btc-cache.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/.btc-cache.json) | 62 B |
| [`site/.gitignore`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/.gitignore) | 238 B |
| [`site/404.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/404.html) | 4,622 B |
| [`site/404.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/404.js) | 388 B |
| [`site/LUV.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/LUV.html) | 19 kB |
| [`site/LUV.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/LUV.md) | 27 kB |
| [`site/README.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/README.md) | 6,550 B |
| [`site/SECURITY.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/SECURITY.md) | 3,658 B |
| [`site/auth/.env.example`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/.env.example) | 2,871 B |
| [`site/auth/README.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/README.md) | 11 kB |
| [`site/auth/db/schema.sql`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/db/schema.sql) | 11 kB |
| [`site/auth/package-lock.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/package-lock.json) | 53 kB |
| [`site/auth/package.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/package.json) | 1,675 B |
| [`site/auth/reconcile.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/reconcile.js) | 4,111 B |
| [`site/auth/scripts/create-luvdrop-signer.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/scripts/create-luvdrop-signer.mjs) | 4,208 B |
| [`site/auth/src/actions/drip.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/actions/drip.js) | 37 kB |
| [`site/auth/src/actions/dripctl.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/actions/dripctl.js) | 7,549 B |
| [`site/auth/src/actions/index.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/actions/index.js) | 13 kB |
| [`site/auth/src/actions/review.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/actions/review.js) | 2,262 B |
| [`site/auth/src/airdrop/batch.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/airdrop/batch.js) | 8,458 B |
| [`site/auth/src/airdrop/gesture.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/airdrop/gesture.js) | 5,731 B |
| [`site/auth/src/airdrop/voucher.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/airdrop/voucher.js) | 15 kB |
| [`site/auth/src/auth/identity.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/auth/identity.js) | 5,443 B |
| [`site/auth/src/auth/session.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/auth/session.js) | 2,140 B |
| [`site/auth/src/auth/strategies.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/auth/strategies.js) | 4,648 B |
| [`site/auth/src/config.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/config.js) | 11 kB |
| [`site/auth/src/db.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/db.js) | 1,765 B |
| [`site/auth/src/eip712.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/eip712.js) | 2,603 B |
| [`site/auth/src/ethers.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/ethers.js) | 1,571 B |
| [`site/auth/src/internal/calculation.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/internal/calculation.js) | 4,494 B |
| [`site/auth/src/migrate.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/migrate.js) | 662 B |
| [`site/auth/src/participants.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/participants.js) | 2,594 B |
| [`site/auth/src/rainbow.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/rainbow.svg) | 111 kB |
| [`site/auth/src/routes/airdrop.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/routes/airdrop.js) | 25 kB |
| [`site/auth/src/routes/auth.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/routes/auth.js) | 14 kB |
| [`site/auth/src/server.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/server.js) | 5,666 B |
| [`site/auth/src/signer-vault.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/signer-vault.js) | 2,985 B |
| [`site/auth/src/wallet/provision.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/wallet/provision.js) | 7,230 B |
| [`site/auth/src/wallet/send.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/src/wallet/send.js) | 3,951 B |
| [`site/auth/test/batch-selftest.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/test/batch-selftest.mjs) | 7,158 B |
| [`site/auth/test/drip-e2e.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/test/drip-e2e.mjs) | 27 kB |
| [`site/auth/test/drip-selftest.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/test/drip-selftest.mjs) | 9,502 B |
| [`site/auth/test/voucher-selftest.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/auth/test/voucher-selftest.mjs) | 4,948 B |
| [`site/authorize.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/authorize.html) | 4,016 B |
| [`site/authorize.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/authorize.js) | 2,232 B |
| [`site/consent.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/consent.html) | 4,441 B |
| [`site/consent.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/consent.js) | 2,090 B |
| [`site/contractaudit.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contractaudit.html) | 9,095 B |
| [`site/contracts/IncentiveDistributor.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/IncentiveDistributor.sol) | 32 kB |
| [`site/contracts/LUVbus.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/LUVbus.sol) | 14 kB |
| [`site/contracts/MultiSend.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/MultiSend.sol) | 9,896 B |
| [`site/contracts/RewardToken.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/RewardToken.sol) | 2,747 B |
| [`site/contracts/ShambaLuv.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/ShambaLuv.sol) | 24 kB |
| [`site/contracts/ShambaLuvAirdrop.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/ShambaLuvAirdrop.sol) | 8,694 B |
| [`site/contracts/aa/AAInterfaces.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/aa/AAInterfaces.sol) | 2,130 B |
| [`site/contracts/aa/LuvAccount.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/aa/LuvAccount.sol) | 8,374 B |
| [`site/contracts/aa/LuvAccountFactory.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/aa/LuvAccountFactory.sol) | 3,267 B |
| [`site/contracts/aa/LuvPaymaster.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/aa/LuvPaymaster.sol) | 5,514 B |
| [`site/contracts/base/InHouse.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/base/InHouse.sol) | 6,692 B |
| [`site/contracts/oz/LUVLockerModern.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/contracts/oz/LUVLockerModern.sol) | 17 kB |
| [`site/deploy/deploy-and-test-anvil.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/deploy/deploy-and-test-anvil.mjs) | 11 kB |
| [`site/deploy/deploy-full-anvil.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/deploy/deploy-full-anvil.mjs) | 4,380 B |
| [`site/deploy/deploy-launch-anvil.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/deploy/deploy-launch-anvil.mjs) | 11 kB |
| [`site/deploy/deploy-luv-anvil.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/deploy/deploy-luv-anvil.mjs) | 3,696 B |
| [`site/deploy/fee-exempt.mjs`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/deploy/fee-exempt.mjs) | 2,694 B |
| [`site/diagnostics/diag.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/diagnostics/diag.js) | 7,906 B |
| [`site/diagnostics/index.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/diagnostics/index.html) | 7,299 B |
| [`site/docs.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs.html) | 34 kB |
| [`site/docs/LUVDRIP.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/LUVDRIP.md) | 17 kB |
| [`site/docs/LUVDROP_GO_LIVE.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/LUVDROP_GO_LIVE.md) | 14 kB |
| [`site/docs/LUV_ENGINE.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/LUV_ENGINE.md) | 31 kB |
| [`site/docs/MULTISEND.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/MULTISEND.md) | 6,769 B |
| [`site/docs/OAUTH_SETUP.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/OAUTH_SETUP.md) | 7,318 B |
| [`site/docs/SENTIMENT.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/SENTIMENT.md) | 52 kB |
| [`site/docs/SIGNER_VAULT.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/SIGNER_VAULT.md) | 3,309 B |
| [`site/docs/THE_EXABYTE_THE_ETHER_AND_THE_LUV.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/THE_EXABYTE_THE_ETHER_AND_THE_LUV.md) | 8,711 B |
| [`site/docs/WEI_OF_LUV.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/WEI_OF_LUV.md) | 15 kB |
| [`site/docs/passed.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/docs/passed.md) | 15 kB |
| [`site/emotonomics.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/emotonomics.html) | 35 kB |
| [`site/engine.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/engine.html) | 84 kB |
| [`site/enter.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/enter.html) | 8,303 B |
| [`site/exabyte.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/exabyte.html) | 26 kB |
| [`site/exabyte.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/exabyte.js) | 9,258 B |
| [`site/faq.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/faq.html) | 85 kB |
| [`site/firstluv.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/firstluv.html) | 26 kB |
| [`site/foundry.toml`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/foundry.toml) | 250 B |
| [`site/gfx/brand/etherscan_wordmark_dark.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/brand/etherscan_wordmark_dark.svg) | 9,495 B |
| [`site/gfx/brand/etherscan_wordmark_light.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/brand/etherscan_wordmark_light.svg) | 9,493 B |
| [`site/gfx/brand/uniswap_horizontal_pink.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/brand/uniswap_horizontal_pink.svg) | 11 kB |
| [`site/gfx/brand/uniswap_horizontal_white.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/brand/uniswap_horizontal_white.svg) | 11 kB |
| [`site/gfx/brand/uniswap_icon_pink.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/brand/uniswap_icon_pink.svg) | 8,076 B |
| [`site/gfx/brand/uniswap_icon_white.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/brand/uniswap_icon_white.svg) | 8,058 B |
| [`site/gfx/heart-512.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-512.png) | 70 kB |
| [`site/gfx/heart-beat/a0.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a0.png) | 1,307 B |
| [`site/gfx/heart-beat/a1.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a1.png) | 1,284 B |
| [`site/gfx/heart-beat/a2.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a2.png) | 1,085 B |
| [`site/gfx/heart-beat/a3.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a3.png) | 1,046 B |
| [`site/gfx/heart-beat/a4.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a4.png) | 1,085 B |
| [`site/gfx/heart-beat/a5.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a5.png) | 1,307 B |
| [`site/gfx/heart-beat/a6.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a6.png) | 1,307 B |
| [`site/gfx/heart-beat/a7.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/a7.png) | 1,307 B |
| [`site/gfx/heart-beat/n0.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n0.png) | 1,307 B |
| [`site/gfx/heart-beat/n1.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n1.png) | 1,210 B |
| [`site/gfx/heart-beat/n2.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n2.png) | 1,049 B |
| [`site/gfx/heart-beat/n3.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n3.png) | 1,061 B |
| [`site/gfx/heart-beat/n4.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n4.png) | 1,049 B |
| [`site/gfx/heart-beat/n5.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n5.png) | 1,307 B |
| [`site/gfx/heart-beat/n6.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n6.png) | 1,307 B |
| [`site/gfx/heart-beat/n7.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart-beat/n7.png) | 1,307 B |
| [`site/gfx/heart.svg`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/heart.svg) | 529 B |
| [`site/gfx/logo-transparent.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/logo-transparent.png) | 418 kB |
| [`site/gfx/logo.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/logo.png) | 365 kB |
| [`site/gfx/og-card.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/og-card.png) | 379 kB |
| [`site/gfx/rainbow.png`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/gfx/rainbow.png) | 300 kB |
| [`site/index.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/index.html) | 80 kB |
| [`site/liqlock.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/liqlock.html) | 14 kB |
| [`site/liqlock.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/liqlock.js) | 6,910 B |
| [`site/llm.txt`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/llm.txt) | 17 kB |
| [`site/llms-trading.txt`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/llms-trading.txt) | 11 kB |
| [`site/llms.txt`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/llms.txt) | 17 kB |
| [`site/lock.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/lock.html) | 9,637 B |
| [`site/luv.dapp.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/luv.dapp.js) | 53 kB |
| [`site/luv.live.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/luv.live.json) | 1,063 B |
| [`site/luvbus.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/luvbus.html) | 15 kB |
| [`site/luvbus.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/luvbus.js) | 15 kB |
| [`site/luvchart.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/luvchart.html) | 31 kB |
| [`site/luveth.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/luveth.html) | 18 kB |
| [`site/luvstory.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/luvstory.html) | 30 kB |
| [`site/market-holders.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/market-holders.json) | 2,492 B |
| [`site/market-trades.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/market-trades.json) | 7,751 B |
| [`site/rainbow.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/rainbow.html) | 27 kB |
| [`site/rainbow.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/rainbow.js) | 13 kB |
| [`site/rainbowchart.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/rainbowchart.html) | 14 kB |
| [`site/rainbowchart.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/rainbowchart.js) | 7,553 B |
| [`site/rbfaq.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/rbfaq.html) | 43 kB |
| [`site/rbfaq.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/rbfaq.js) | 716 B |
| [`site/robots.txt`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/robots.txt) | 1,292 B |
| [`site/role-agent.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-agent.html) | 8,170 B |
| [`site/role-expired.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-expired.html) | 8,388 B |
| [`site/role-free.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-free.html) | 8,185 B |
| [`site/role-member.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-member.html) | 8,284 B |
| [`site/role-model.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-model.html) | 8,174 B |
| [`site/role-overlord.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-overlord.html) | 8,730 B |
| [`site/role-overseer.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-overseer.html) | 8,610 B |
| [`site/role-sovereign.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/role-sovereign.html) | 8,310 B |
| [`site/sentiment.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/sentiment.html) | 72 kB |
| [`site/shambalha-2026-schedule.pdf`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/shambalha-2026-schedule.pdf) | 261 kB |
| [`site/share.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/share.js) | 2,157 B |
| [`site/sitemap.xml`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/sitemap.xml) | 4,301 B |
| [`site/substrate/d3.min.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/d3.min.js) | 273 kB |
| [`site/substrate/emotonomic.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/emotonomic.js) | 9,293 B |
| [`site/substrate/heart.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/heart.js) | 8,132 B |
| [`site/substrate/luv-automindx.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-automindx.js) | 19 kB |
| [`site/substrate/luv-cardshare.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-cardshare.js) | 6,065 B |
| [`site/substrate/luv-drip.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-drip.js) | 9,601 B |
| [`site/substrate/luv-engine.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-engine.js) | 33 kB |
| [`site/substrate/luv-enter.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-enter.js) | 5,809 B |
| [`site/substrate/luv-frame.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-frame.js) | 13 kB |
| [`site/substrate/luv-lockgate.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-lockgate.js) | 2,862 B |
| [`site/substrate/luv-luvchart.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-luvchart.js) | 41 kB |
| [`site/substrate/luv-market.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-market.js) | 36 kB |
| [`site/substrate/luv-market.js.xml`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-market.js.xml) | 853 B |
| [`site/substrate/luv-price.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-price.js) | 14 kB |
| [`site/substrate/luv-pulse.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-pulse.js) | 8,900 B |
| [`site/substrate/luv-pulse.js.xml`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-pulse.js.xml) | 1,459 B |
| [`site/substrate/luv-rainbow.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-rainbow.js) | 50 kB |
| [`site/substrate/luv-rainbowchart.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-rainbowchart.js) | 38 kB |
| [`site/substrate/luv-role.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-role.js) | 4,320 B |
| [`site/substrate/luv-screener.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-screener.js) | 17 kB |
| [`site/substrate/luv-share.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-share.js) | 18 kB |
| [`site/substrate/luv-story.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-story.js) | 8,766 B |
| [`site/substrate/luv-wei.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/luv-wei.js) | 2,112 B |
| [`site/substrate/sane.js`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/substrate/sane.js) | 21 kB |
| [`site/suites.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/suites.json) | 3,365 B |
| [`site/test/MockRouter.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/test/MockRouter.sol) | 2,345 B |
| [`site/test/ShambaLuv.t.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/test/ShambaLuv.t.sol) | 14 kB |
| [`site/test/ShambaLuvAirdrop.t.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/test/ShambaLuvAirdrop.t.sol) | 4,479 B |
| [`site/test/TwTest.sol`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/test/TwTest.sol) | 2,189 B |
| [`site/verse.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/verse.html) | 10,132 B |
| [`site/view.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/view.html) | 41 kB |
| [`site/wei.html`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/wei.html) | 29 kB |
| [`site/worlddebt/ANALYSIS.md`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/worlddebt/ANALYSIS.md) | 4,414 B |
| [`site/worlddebt/data/worlddebt.json`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/worlddebt/data/worlddebt.json) | 5,527 B |
| [`site/worlddebt/diagnostics.py`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/worlddebt/diagnostics.py) | 5,777 B |
| [`site/worlddebt/fetch_worlddebt.py`](https://github.com/SHAMBA-LUV/luv-site-archive/blob/main/site/worlddebt/fetch_worlddebt.py) | 5,279 B |

</details>

## MultiSend

The first multisend test, from the Polygon test era. The origin of LUVbus.

[https://github.com/SHAMBA-LUV/MultiSend](https://github.com/SHAMBA-LUV/MultiSend) · branch `main` · 9 files · 19 kB · main language Solidity

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 9 | 19 kB |  |

<details><summary><code>(root)</code>: 9 files</summary>

| File | Size |
|---|---:|
| [`.env.example`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/.env.example) | 378 B |
| [`.gitignore`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/.gitignore) | 210 B |
| [`MultiSend.sol`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/MultiSend.sol) | 9,206 B |
| [`README.md`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/README.md) | 2,267 B |
| [`deploy_multisend.sh`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/deploy_multisend.sh) | 5,095 B |
| [`deployment-info.txt`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/deployment-info.txt) | 410 B |
| [`foundry.toml`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/foundry.toml) | 272 B |
| [`summary.md`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/summary.md) | 841 B |
| [`verify-multisend.sh`](https://github.com/SHAMBA-LUV/MultiSend/blob/main/verify-multisend.sh) | 547 B |

</details>

## luvdrop

The first claim page: a UI for the drop contract.

[https://github.com/SHAMBA-LUV/luvdrop](https://github.com/SHAMBA-LUV/luvdrop) · branch `master` · 18 files · 432 kB · main language TypeScript

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 18 | 432 kB |  |

<details><summary><code>(root)</code>: 18 files</summary>

| File | Size |
|---|---:|
| [`.gitignore`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/.gitignore) | 25 B |
| [`AirdropUI.tsx`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/AirdropUI.tsx) | 30 kB |
| [`README.md`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/README.md) | 3,714 B |
| [`ShambaLuvAirdrop.sol`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/ShambaLuvAirdrop.sol) | 11 kB |
| [`abi.ts`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/abi.ts) | 12 kB |
| [`fund-airdrop.js`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/fund-airdrop.js) | 7,528 B |
| [`index.css`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/index.css) | 642 B |
| [`index.html`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/index.html) | 364 B |
| [`index.tsx`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/index.tsx) | 897 B |
| [`package-lock.json`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/package-lock.json) | 352 kB |
| [`package.json`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/package.json) | 968 B |
| [`postcss.config.js`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/postcss.config.js) | 80 B |
| [`summary.md`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/summary.md) | 5,609 B |
| [`tailwind.config.js`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/tailwind.config.js) | 209 B |
| [`tsconfig.json`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/tsconfig.json) | 622 B |
| [`tsconfig.node.json`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/tsconfig.node.json) | 213 B |
| [`ui-preview.html`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/ui-preview.html) | 6,084 B |
| [`vite.config.ts`](https://github.com/SHAMBA-LUV/luvdrop/blob/master/vite.config.ts) | 210 B |

</details>

## luvdat

A first airdrop application (React, a PostgreSQL backend, social sign-in). The flow it pioneered is now self-hosted in LUV.

[https://github.com/SHAMBA-LUV/luvdat](https://github.com/SHAMBA-LUV/luvdat) · branch `main` · 62 files · 996 kB · main language TypeScript

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 17 | 511 kB |  |
| `backend/` | 18 | 252 kB |  |
| `contracts/` | 2 | 44 kB |  |
| `docs/` | 12 | 88 kB |  |
| `public/` | 1 | 1,622 B |  |
| `src/` | 12 | 100 kB |  |

<details><summary><code>(root)</code>: 17 files</summary>

| File | Size |
|---|---:|
| [`.env.clean`](https://github.com/SHAMBA-LUV/luvdat/blob/main/.env.clean) | 82 B |
| [`.env.example`](https://github.com/SHAMBA-LUV/luvdat/blob/main/.env.example) | 863 B |
| [`.gitignore`](https://github.com/SHAMBA-LUV/luvdat/blob/main/.gitignore) | 293 B |
| [`.prettierrc`](https://github.com/SHAMBA-LUV/luvdat/blob/main/.prettierrc) | 43 B |
| [`README.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/README.md) | 6,697 B |
| [`index.html`](https://github.com/SHAMBA-LUV/luvdat/blob/main/index.html) | 4,826 B |
| [`package-lock.json`](https://github.com/SHAMBA-LUV/luvdat/blob/main/package-lock.json) | 312 kB |
| [`package.json`](https://github.com/SHAMBA-LUV/luvdat/blob/main/package.json) | 875 B |
| [`postcss.config.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/postcss.config.js) | 82 B |
| [`tailwind.config.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/tailwind.config.js) | 172 B |
| [`test-airdrop.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/test-airdrop.js) | 4,537 B |
| [`test-complete-system.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/test-complete-system.js) | 4,117 B |
| [`test-contract.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/test-contract.js) | 2,598 B |
| [`tsconfig.json`](https://github.com/SHAMBA-LUV/luvdat/blob/main/tsconfig.json) | 559 B |
| [`tsconfig.node.json`](https://github.com/SHAMBA-LUV/luvdat/blob/main/tsconfig.node.json) | 233 B |
| [`vite.config.ts`](https://github.com/SHAMBA-LUV/luvdat/blob/main/vite.config.ts) | 166 B |
| [`yarn.lock`](https://github.com/SHAMBA-LUV/luvdat/blob/main/yarn.lock) | 173 kB |

</details>

<details><summary><code>backend/</code>: 18 files</summary>

| File | Size |
|---|---:|
| [`backend/.env.example`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/.env.example) | 1,019 B |
| [`backend/database/schema.sql`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/database/schema.sql) | 8,537 B |
| [`backend/migrations/001_create_tables.sql`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/migrations/001_create_tables.sql) | 4,507 B |
| [`backend/migrations/002_create_indexes.sql`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/migrations/002_create_indexes.sql) | 3,803 B |
| [`backend/migrations/003_create_functions.sql`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/migrations/003_create_functions.sql) | 6,189 B |
| [`backend/migrations/004_insert_default_data.sql`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/migrations/004_insert_default_data.sql) | 1,012 B |
| [`backend/migrations/005_fix_country_code_length.sql`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/migrations/005_fix_country_code_length.sql) | 261 B |
| [`backend/package-lock.json`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/package-lock.json) | 191 kB |
| [`backend/package.json`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/package.json) | 886 B |
| [`backend/src/database/connection.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/database/connection.js) | 5,517 B |
| [`backend/src/database/migrate.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/database/migrate.js) | 6,076 B |
| [`backend/src/routes/airdrops.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/routes/airdrops.js) | 5,008 B |
| [`backend/src/routes/analytics.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/routes/analytics.js) | 1,397 B |
| [`backend/src/routes/ips.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/routes/ips.js) | 1,095 B |
| [`backend/src/routes/users.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/routes/users.js) | 3,965 B |
| [`backend/src/server.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/server.js) | 5,416 B |
| [`backend/src/utils/logger.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/utils/logger.js) | 1,620 B |
| [`backend/src/utils/security.js`](https://github.com/SHAMBA-LUV/luvdat/blob/main/backend/src/utils/security.js) | 5,956 B |

</details>

<details><summary><code>contracts/</code>: 2 files</summary>

| File | Size |
|---|---:|
| [`contracts/LUV.sol`](https://github.com/SHAMBA-LUV/luvdat/blob/main/contracts/LUV.sol) | 32 kB |
| [`contracts/ShambaLuvAirdrop.sol`](https://github.com/SHAMBA-LUV/luvdat/blob/main/contracts/ShambaLuvAirdrop.sol) | 12 kB |

</details>

<details><summary><code>docs/</code>: 12 files</summary>

| File | Size |
|---|---:|
| [`docs/AUTO_DROP_IMPLEMENTATION.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/AUTO_DROP_IMPLEMENTATION.md) | 7,334 B |
| [`docs/BURN_FUNCTIONS_ADDED.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/BURN_FUNCTIONS_ADDED.md) | 4,075 B |
| [`docs/DATABASE_SETUP.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/DATABASE_SETUP.md) | 8,459 B |
| [`docs/DEPLOY.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/DEPLOY.md) | 7,843 B |
| [`docs/IMMEDIATE_AIRDROP_UPDATE.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/IMMEDIATE_AIRDROP_UPDATE.md) | 5,535 B |
| [`docs/LICENSE.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/LICENSE.md) | 11 kB |
| [`docs/LUVsummary.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/LUVsummary.md) | 11 kB |
| [`docs/SUPPLY_ANALYSIS.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/SUPPLY_ANALYSIS.md) | 7,340 B |
| [`docs/ShambaLuvAirdrop_Audit.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/ShambaLuvAirdrop_Audit.md) | 8,612 B |
| [`docs/THIRDWEB_SETUP.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/THIRDWEB_SETUP.md) | 3,680 B |
| [`docs/airdrop_smart_wallet_analysis.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/airdrop_smart_wallet_analysis.md) | 6,941 B |
| [`docs/explanation.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/docs/explanation.md) | 8,050 B |

</details>

<details><summary><code>public/</code>: 1 files</summary>

| File | Size |
|---|---:|
| [`public/gfx/README.md`](https://github.com/SHAMBA-LUV/luvdat/blob/main/public/gfx/README.md) | 1,622 B |

</details>

<details><summary><code>src/</code>: 12 files</summary>

| File | Size |
|---|---:|
| [`src/AirdropApp.tsx`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/AirdropApp.tsx) | 26 kB |
| [`src/App.tsx`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/App.tsx) | 38 kB |
| [`src/client.ts`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/client.ts) | 1,709 B |
| [`src/favicon.svg`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/favicon.svg) | 529 B |
| [`src/index.css`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/index.css) | 1,415 B |
| [`src/main.tsx`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/main.tsx) | 237 B |
| [`src/thirdweb.svg`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/thirdweb.svg) | 5,960 B |
| [`src/tokens.ts`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/tokens.ts) | 6,578 B |
| [`src/utils/airdropProtection.ts`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/utils/airdropProtection.ts) | 8,900 B |
| [`src/utils/apiClient.ts`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/utils/apiClient.ts) | 7,470 B |
| [`src/utils/walletCollection.ts`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/utils/walletCollection.ts) | 4,124 B |
| [`src/vite-env.d.ts`](https://github.com/SHAMBA-LUV/luvdat/blob/main/src/vite-env.d.ts) | 38 B |

</details>

## dataluv

The sibling of luvdat: the same first airdrop application at another stage.

[https://github.com/SHAMBA-LUV/dataluv](https://github.com/SHAMBA-LUV/dataluv) · branch `main` · 57 files · 1,005 kB · main language TypeScript

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 15 | 502 kB |  |
| `backend/` | 18 | 284 kB |  |
| `contracts/` | 2 | 61 kB |  |
| `docs/` | 9 | 66 kB |  |
| `public/` | 1 | 1,622 B |  |
| `src/` | 12 | 90 kB |  |

<details><summary><code>(root)</code>: 15 files</summary>

| File | Size |
|---|---:|
| [`.env.clean`](https://github.com/SHAMBA-LUV/dataluv/blob/main/.env.clean) | 82 B |
| [`.env.example`](https://github.com/SHAMBA-LUV/dataluv/blob/main/.env.example) | 770 B |
| [`.gitignore`](https://github.com/SHAMBA-LUV/dataluv/blob/main/.gitignore) | 268 B |
| [`.prettierrc`](https://github.com/SHAMBA-LUV/dataluv/blob/main/.prettierrc) | 43 B |
| [`README.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/README.md) | 11 kB |
| [`index.html`](https://github.com/SHAMBA-LUV/dataluv/blob/main/index.html) | 4,775 B |
| [`package-lock.json`](https://github.com/SHAMBA-LUV/dataluv/blob/main/package-lock.json) | 308 kB |
| [`package.json`](https://github.com/SHAMBA-LUV/dataluv/blob/main/package.json) | 850 B |
| [`postcss.config.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/postcss.config.js) | 82 B |
| [`tailwind.config.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/tailwind.config.js) | 172 B |
| [`test-complete-system.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/test-complete-system.js) | 4,117 B |
| [`tsconfig.json`](https://github.com/SHAMBA-LUV/dataluv/blob/main/tsconfig.json) | 559 B |
| [`tsconfig.node.json`](https://github.com/SHAMBA-LUV/dataluv/blob/main/tsconfig.node.json) | 233 B |
| [`vite.config.ts`](https://github.com/SHAMBA-LUV/dataluv/blob/main/vite.config.ts) | 166 B |
| [`yarn.lock`](https://github.com/SHAMBA-LUV/dataluv/blob/main/yarn.lock) | 171 kB |

</details>

<details><summary><code>backend/</code>: 18 files</summary>

| File | Size |
|---|---:|
| [`backend/.env.example`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/.env.example) | 1,029 B |
| [`backend/database/schema.sql`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/database/schema.sql) | 8,537 B |
| [`backend/migrations/001_create_tables.sql`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/migrations/001_create_tables.sql) | 4,507 B |
| [`backend/migrations/002_create_indexes.sql`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/migrations/002_create_indexes.sql) | 3,803 B |
| [`backend/migrations/003_create_functions.sql`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/migrations/003_create_functions.sql) | 6,189 B |
| [`backend/migrations/004_insert_default_data.sql`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/migrations/004_insert_default_data.sql) | 1,012 B |
| [`backend/migrations/005_fix_country_code_length.sql`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/migrations/005_fix_country_code_length.sql) | 261 B |
| [`backend/package-lock.json`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/package-lock.json) | 197 kB |
| [`backend/package.json`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/package.json) | 1,149 B |
| [`backend/src/database/connection.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/database/connection.js) | 1,918 B |
| [`backend/src/database/migrate.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/database/migrate.js) | 6,076 B |
| [`backend/src/routes/airdrops.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/routes/airdrops.js) | 12 kB |
| [`backend/src/routes/analytics.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/routes/analytics.js) | 10,066 B |
| [`backend/src/routes/ips.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/routes/ips.js) | 6,752 B |
| [`backend/src/routes/users.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/routes/users.js) | 13 kB |
| [`backend/src/server.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/server.js) | 5,133 B |
| [`backend/src/utils/logger.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/utils/logger.js) | 1,620 B |
| [`backend/src/utils/security.js`](https://github.com/SHAMBA-LUV/dataluv/blob/main/backend/src/utils/security.js) | 5,956 B |

</details>

<details><summary><code>contracts/</code>: 2 files</summary>

| File | Size |
|---|---:|
| [`contracts/LUV.sol`](https://github.com/SHAMBA-LUV/dataluv/blob/main/contracts/LUV.sol) | 50 kB |
| [`contracts/ShambaLuvAirdrop.sol`](https://github.com/SHAMBA-LUV/dataluv/blob/main/contracts/ShambaLuvAirdrop.sol) | 11 kB |

</details>

<details><summary><code>docs/</code>: 9 files</summary>

| File | Size |
|---|---:|
| [`docs/BURN_FUNCTIONS_ADDED.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/BURN_FUNCTIONS_ADDED.md) | 4,075 B |
| [`docs/DATABASE_SETUP.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/DATABASE_SETUP.md) | 8,459 B |
| [`docs/DEPLOY.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/DEPLOY.md) | 7,843 B |
| [`docs/IMMEDIATE_AIRDROP_UPDATE.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/IMMEDIATE_AIRDROP_UPDATE.md) | 5,535 B |
| [`docs/LICENSE.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/LICENSE.md) | 11 kB |
| [`docs/LUVsummary.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/LUVsummary.md) | 11 kB |
| [`docs/SUPPLY_ANALYSIS.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/SUPPLY_ANALYSIS.md) | 7,340 B |
| [`docs/ShambaLuvAirdrop_Audit.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/ShambaLuvAirdrop_Audit.md) | 8,620 B |
| [`docs/THIRDWEB_SETUP.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/docs/THIRDWEB_SETUP.md) | 3,680 B |

</details>

<details><summary><code>public/</code>: 1 files</summary>

| File | Size |
|---|---:|
| [`public/gfx/README.md`](https://github.com/SHAMBA-LUV/dataluv/blob/main/public/gfx/README.md) | 1,622 B |

</details>

<details><summary><code>src/</code>: 12 files</summary>

| File | Size |
|---|---:|
| [`src/AirdropApp.tsx`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/AirdropApp.tsx) | 23 kB |
| [`src/App.tsx`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/App.tsx) | 34 kB |
| [`src/client.ts`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/client.ts) | 1,261 B |
| [`src/favicon.svg`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/favicon.svg) | 529 B |
| [`src/index.css`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/index.css) | 1,186 B |
| [`src/main.tsx`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/main.tsx) | 337 B |
| [`src/thirdweb.svg`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/thirdweb.svg) | 5,960 B |
| [`src/tokens.ts`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/tokens.ts) | 4,075 B |
| [`src/utils/airdropProtection.ts`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/utils/airdropProtection.ts) | 7,661 B |
| [`src/utils/apiClient.ts`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/utils/apiClient.ts) | 7,470 B |
| [`src/utils/walletCollection.ts`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/utils/walletCollection.ts) | 4,124 B |
| [`src/vite-env.d.ts`](https://github.com/SHAMBA-LUV/dataluv/blob/main/src/vite-env.d.ts) | 38 B |

</details>

## .github

The organisation profile shown on github.com/SHAMBA-LUV.

[https://github.com/SHAMBA-LUV/.github](https://github.com/SHAMBA-LUV/.github) · branch `main` · 2 files · 3,307 B · main language none

| Folder | Files | Size | What it is |
|---|---:|---:|---|
| `(root)` | 1 | 2,251 B |  |
| `profile/` | 1 | 1,056 B |  |

<details><summary><code>(root)</code>: 1 files</summary>

| File | Size |
|---|---:|
| [`README.md`](https://github.com/SHAMBA-LUV/.github/blob/main/README.md) | 2,251 B |

</details>

<details><summary><code>profile/</code>: 1 files</summary>

| File | Size |
|---|---:|
| [`profile/README.md`](https://github.com/SHAMBA-LUV/.github/blob/main/profile/README.md) | 1,056 B |

</details>

## Forks kept for reference

Unchanged copies of other projects, kept so a known version stays at hand. They are not our work.

| Fork | Of | Branch |
|---|---|---|
| [modular-contracts](https://github.com/SHAMBA-LUV/modular-contracts) | [thirdweb-dev/modular-contracts](https://github.com/thirdweb-dev/modular-contracts) | `dev` |
| [web3.js](https://github.com/SHAMBA-LUV/web3.js) | [web3/web3.js](https://github.com/web3/web3.js) | `4.x` |
| [numpy](https://github.com/SHAMBA-LUV/numpy) | [numpy/numpy](https://github.com/numpy/numpy) | `main` |

## Beside the organisation

| Where | What |
|---|---|
| [cypherpunk4096/standard](https://github.com/cypherpunk4096/standard) | the standard LUV builds to |
| [cypherpunk4096/scientific](https://github.com/cypherpunk4096/scientific) | SCIEN·TIFIC, the reference token that proved the multichain rail |
| [cypherpunk4096/emotonomics](https://github.com/cypherpunk4096/emotonomics) | emotonomics, the field paper |
| [cypherpunk4096/LUVwallet](https://github.com/cypherpunk4096/LUVwallet) | the LUVwallet project: custody handoff and the smart account |
| [cypherpunk4096/quantumsig](https://github.com/cypherpunk4096/quantumsig) | qsig: signatures that can change scheme |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
