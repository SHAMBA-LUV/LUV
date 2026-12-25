# LuvAccountQ

A LUV smart account whose signature scheme can be changed without moving the account.

**Status: source and tests only. Not deployed. Not audited.** Nothing here holds LUV today.

## What it is

`LuvAccountQ` is an ERC-4337 (v0.7) smart account, like `LuvAccount`, with one difference
that matters: it does not check signatures itself.

1. The account stores a **verifier** (a contract address) and a **key** (opaque bytes).
2. Every signature it is asked about, a UserOperation or an ERC-1271 query, is `bytes` of
   any length. The account hands key, hash and signature to the verifier and takes its yes or no.
3. To change the scheme, the account points itself at another verifier and key. The address
   stays the same. The LUV, ETH and NFTs in it do not move.

The files, all in `contracts/aa/`:

| file | what it does |
|---|---|
| `ILuvVerifier.sol` | the one-function interface: `verify(bytes key, bytes32 hash, bytes signature) → bool` |
| `EcdsaVerifier.sol` | today's secp256k1 keys. Key is `abi.encode(address)`, signature is the usual 65 bytes. Classical, not quantum resistant |
| `HybridVerifier.sol` | two verifiers, both must accept. Key is `abi.encode(bytes keyA, bytes keyB)`, signature is `abi.encode(bytes sigA, bytes sigB)` |
| `LuvAccountQ.sol` | the account |
| `LuvAccountQFactory.sol` | puts an account at an address computable in advance from key, verifier and salt |

## Changing the scheme

1. **Propose.** The account calls `proposeVerifier(next, nextKey)` on itself. That takes a
   UserOperation signed with the current key, whose call is
   `execute(account, 0, proposeVerifier(...))`. An event publishes the new verifier, the
   hash of the new key and the time it becomes ready.
2. **Wait.** Two days (`VERIFIER_DELAY` in the factory; fixed in bytecode, never zero, and no
   account can shorten it). The current key keeps working. `cancelVerifierChange()`, again
   only from the account itself, drops the proposal.
3. **Activate.** After the delay anyone may call `activateVerifier()`. The old key stops
   working; the new one starts.

What the delay does not do:

- It does not protect a stolen key. Whoever can sign can move the assets at once, and can
  cancel the holder's own proposal.
- It does not test the new key. If a wrong key is proposed and activated, the account is
  locked for good. Compare the published key hash with your own during the two days, and
  cancel if it differs.

## What is deliberately absent

- **No upgrade.** Each account is a 45-byte EIP-1167 clone that forwards to one
  implementation whose address is part of the clone's bytecode. There is no implementation
  slot and no function that changes the code.
- **No owner, no admin.** The factory and the deployer have no power over an account.
  `execute` answers only to the EntryPoint and to the account itself. A key holder cannot
  call the account directly; every action is a signed UserOperation.
- **No signature length rule in the account.** A 64- or 66-byte signature, an empty one, a
  reverting verifier or a verifier with no code all end the same way: validation returns
  "failed" and does not revert.

## cypherpunk4096, commitment by commitment

The mark is all-or-nothing and belongs to a deployed artifact. This code is not deployed and
does not claim the mark. Standard: <https://github.com/cypherpunk4096/standard>

| | commitment | status | how |
|---|---|---|---|
| C1 | determinism as identity | not yet | accounts come from CREATE2 and `getAddress` matches in tests, but the factory's own address and salt are fixed only at deployment |
| C2 | zero dependencies | met in code | the five contracts import only each other and `AAInterfaces.sol`; tests use the in-repo `TwTest` base; the suite builds with `--offline` |
| C3 | the green checkmark | not yet | not deployed, so there is no bytecode on an explorer to match |
| C4 | precision without approximation | met in code | integers only; the one sum is `readyAt = block.timestamp + delay` |
| C5 | quantum compliance | met in code | every signature is `bytes`; ERC-1271 is honoured; the verifier changes behind a fixed timelock with the assets in place; a 2,420-byte signature passes through a hybrid account in tests |

C5 "met in code" describes the account's shape: it can accept a post-quantum signature and
can change schemes. It does not make any key quantum resistant. An account using
`EcdsaVerifier` is exactly as strong as a secp256k1 key.

Not-accepted patterns, checked by grep over the five files: no `tx.origin`, no
`selfdestruct`, no upgrade function, no owner modifier, no hardcoded gas, no package
imports. `ecrecover` appears once, inside `EcdsaVerifier`, which is the replaceable part.

## Moving from LuvAccount to LuvAccountQ

Once a factory is deployed:

1. Compute the new address with `getAddress(key, verifier, salt)`. The same secp256k1 key
   can be used: `key = abi.encode(ownerAddress)`, `verifier = EcdsaVerifier`.
2. Send the LUV from the old `LuvAccount` to the new address in one transfer.
3. The new account is created by its first UserOperation, or by anyone calling
   `createAccount`. LUV sent before that waits at the address.

**Fee: check before promising none.** `ShambaLuv.sol` in this repository waives the fee
only when neither side of a transfer has code (`from.code.length == 0 && to.code.length == 0`).
A deployed `LuvAccount` has code, so under that rule a transfer out of it is not treated as
wallet-to-wallet and carries the fee unless one side is fee-exempt. Confirm how the live
token treats smart accounts, or arrange the exemption, before telling holders the move is free.

## What is not there

- **No post-quantum verifier.** None is live on Ethereum mainnet, and this repository does
  not contain one. `HybridVerifier` needs a real one as its second half before it is of any
  use. The long-signature verifier in `test/LuvAccountQ.t.sol` is a test double with no
  security at all.
- **No cross-account separation for ERC-1271.** The hash goes to the verifier as given. Two
  accounts with the same key accept each other's ERC-1271 signatures (the same is true of
  `LuvAccount`). UserOperations are not affected: their hash already includes the account.
- **No proof that a proposed key can sign.** See "What the delay does not do".
- **No audit.** The tests are self-tests: 32 pass, including fuzzed random signatures.
  That is not a review by anyone else.
- **Plain `transfer` of ETH may fail.** The clone's forwarding hop can exceed the 2,300 gas
  of `transfer`/`send`. Send ETH with `call`.

## Run the tests

```
forge test --offline --skip MultiSend.sol --skip LUVLockerModern.sol --match-path test/LuvAccountQ.t.sol -vv
```

The two skipped files import OpenZeppelin, which this project does not vendor; they do not
compile here with or without this change.

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
