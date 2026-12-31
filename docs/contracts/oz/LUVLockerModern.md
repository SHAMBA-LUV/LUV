# LUVLockerModern.sol

Source: [`contracts/oz/LUVLockerModern.sol`](../../contracts/oz/LUVLockerModern.sol) · 431 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `c986fafd2770dace`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract LUVLockerModern is Ownable2Step, ReentrancyGuard, Pausable`

@title LUVLockerModern — the third LUVLocker: OpenZeppelin build of the CURRENT LIVE vault @notice Successor line: LUVLocker (in-house, live) → LUVLockerOZ (OZ reference of the early vault) → LUVLockerModern (this: OZ v5 build with full live-feature parity PLUS the audit fixes from the 2026-08-03 review of the live contract). What it locks: • LUV principal — reflection-earning lock ("spend the reflections, never the principal"): balance-index accounting turns the 3% trade reflections that land on this contract into harvestable interest while principal stays timelocked. • Any ERC-20 via asset timelocks — INCLUDING the Uniswap ETH/LUV LP token, which is how liquidity is provably locked: deposit the pair token under an unlock time and the pool depth cannot be pulled before it. Audit fixes over the live contract (see docs/AUDIT_LUVLOCKER.md): A1  extendLock is SELF-ONLY. In the live vault the owner may extend ANY user's lock repeatedly (grief vector for third-party depositors). Here only the account itself can extend its lock — extend-only culture, minus the hostage risk. A2  Asset locks (incl. LP locks) gain extend-only extension — a liquidity lock can be lengthened as commitment proof, never shortened. A3  Asset locks accept an optional beneficiary — lock LP (or anything) FOR someone: only the beneficiary can withdraw at maturity. A4  Deposits are pausable for incident response; WITHDRAWALS ARE NEVER PAUSABLE — user exit paths stay open under every condition, owner included. A5  Ownable2Step — no fat-finger ownership loss on the vault that holds the locks. Operational note (unchanged from live): for reflection interest to accrue, this contract must NOT be excluded from reflections on the LUV token.

| | Declaration | What the source says |
|---|---|---|
| event | `event Deposit(address indexed user, uint256 amount)` | ── events ── |
| event | `event Withdraw(address indexed user, uint256 amount)` |  |
| event | `event LockExtended(address indexed user, uint256 oldUnlockAt, uint256 newUnlockAt)` |  |
| event | `event LockDurationSet(uint256 oldDuration, uint256 newDuration)` |  |
| event | `event Harvest(address indexed user, address indexed payout, uint256 amount)` |  |
| event | `event InterestCompounded(address indexed user, uint256 amount)` |  |
| event | `event InterestModeSet(address indexed user, bool lockInterest)` |  |
| event | `event AutoConfig(address indexed user, uint256 threshold, address payout)` |  |
| event | `event Poked(address indexed caller, address indexed user, bool paid, uint256 amount)` |  |
| event | `event AssetLocked(address indexed beneficiary, uint256 indexed lockId, address token, uint256 amount, uint64 unlockAt, address indexed funder)` |  |
| event | `event AssetLockExtended(address indexed beneficiary, uint256 indexed lockId, uint64 oldUnlockAt, uint64 newUnlockAt)` |  |
| event | `event AssetWithdrawn(address indexed beneficiary, uint256 indexed lockId, address token, uint256 amount)` |  |
| event | `event Rescued(address indexed token, address indexed to, uint256 amount)` |  |
| error | `error ZeroAddress()` |  |
| error | `error AmountZero()` |  |
| error | `error InsufficientPrincipal()` |  |
| error | `error TimeLockActive()` |  |
| error | `error NotShortenable()` |  |
| error | `error DurationTooLong()` |  |
| error | `error BlockLockActive()` |  |
| error | `error NoRewards()` |  |
| error | `error BadUnlockTime()` |  |
| error | `error LockNotFound()` |  |
| error | `error StillLocked()` |  |
| error | `error AlreadyWithdrawn()` |  |
| error | `error NothingToRescue()` |  |
| constructor | `constructor(address luv, uint256 lockDuration_, uint256 minBlockDelta_) Ownable(msg.sender)` |  |
| function | `function setLockDuration(uint256 newDuration) external onlyOwner` |  |
| function | `function pause() external onlyOwner` |  |
| function | `function unpause() external onlyOwner` |  |
| function | `function extendLock(uint256 newUnlockAt) external` |  |
| function | `function setInterestMode(bool lockInterest_) external nonReentrant` |  |
| function | `function setAutoPayout(uint256 threshold, address payout) external nonReentrant` |  |
| function | `function deposit(uint256 amount) external nonReentrant whenNotPaused` |  |
| function | `function withdraw(uint256 amount) external nonReentrant` |  |
| function | `function harvest() external nonReentrant` |  |
| function | `function poke(address user) external nonReentrant` |  |
| function | `function lockAsset(address token, uint256 amount, uint64 unlockAt, address beneficiary) external nonReentrant whenNotPaused returns (uint256 lockId)` | @notice Lock any ERC-20 (including the ETH/LUV pair token) until `unlockAt`, for `beneficiary` (default: the funder). Only the beneficiary withdraws. |
| function | `function extendAssetLock(uint256 lockId, uint64 newUnlockAt) external` | @notice Extend an asset lock — extend-only, beneficiary-only. The liquidity lock can be lengthened as proof of commitment, never shortened. |
| function | `function withdrawAsset(uint256 lockId) external nonReentrant` |  |
| function | `function assetLockCount(address beneficiary) external view returns (uint256)` |  |
| function | `function assetLockAt(address beneficiary, uint256 lockId) external view returns (address token, uint256 amount, uint64 unlockAt, bool withdrawn)` |  |
| modifier | `modifier whenNotEntered()` |  |
| function | `function isLocked(address user) external view whenNotEntered returns (bool)` |  |
| function | `function pendingRewards(address user) external view whenNotEntered returns (uint256)` |  |
| function | `function surplus(address token) external view whenNotEntered returns (uint256)` |  |
| function | `function rescue(address token, address to) external onlyOwner nonReentrant` |  |
| function | `function _surplus(address token) internal view returns (uint256)` |  |
| function | `function _rewardBalance() internal view returns (uint256)` |  |
| function | `function _accrue() internal` |  |
| function | `function _settle(address user) internal` |  |
| function | `function _maybeAutoPay(address user) internal` |  |
| function | `function _payAccrued(address user) internal returns (uint256 paid)` |  |
| function | `function _syncRewardBalance() internal` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
