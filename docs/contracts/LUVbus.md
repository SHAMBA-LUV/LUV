# LUVbus.sol

Source: [`contracts/LUVbus.sol`](../../contracts/LUVbus.sol) · 320 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `c722434c6d5f2a63`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `interface IERC20`



| | Declaration | What the source says |
|---|---|---|
| function | `function transfer(address to, uint256 value) external returns (bool)` |  |
| function | `function balanceOf(address account) external view returns (uint256)` |  |

## `contract LUVbus`



| | Declaration | What the source says |
|---|---|---|
| error | `error NotOwner()` | ── errors (cheaper than strings) ──────────────────────────────────────── |
| error | `error NotPendingOwner()` |  |
| error | `error ZeroAddress()` |  |
| error | `error ZeroAmount()` |  |
| error | `error BadBatch()` |  |
| error | `error InsufficientBalance()` |  |
| error | `error TransferFailed()` |  |
| error | `error NoDefault()` |  |
| error | `error PerSeatZero()` |  |
| error | `error IsPaused()` |  |
| error | `error Reentrancy()` |  |
| error | `error IsRetired()` |  |
| event | `event MultiSendERC20(address indexed token, uint256 recipients, uint256 totalAmount)` |  |
| event | `event MultiSendNative(uint256 recipients, uint256 totalAmount)` |  |
| event | `event MaxBatchSizeUpdated(uint256 newMax)` |  |
| event | `event WithdrawERC20(address indexed token, address indexed to, uint256 amount)` |  |
| event | `event WithdrawNative(address indexed to, uint256 amount)` |  |
| event | `event DefaultAmountUpdated(address indexed token, uint256 amount)` |  |
| event | `event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner)` |  |
| event | `event OwnershipTransferred(address indexed previousOwner, address indexed newOwner)` |  |
| event | `event PausedSet(bool paused)` |  |
| event | `event RetiredForever()` |  |
| modifier | `modifier onlyOwner()` |  |
| modifier | `modifier nonReentrant()` |  |
| modifier | `modifier whenNotPaused()` |  |
| constructor | `constructor()` |  |
| function | `function chainId() external view returns (uint256)` | The rail is CHAIN-AWARE: one identical unit deploys on every chain (ETH anchor + POL/ARB/OPT/0G) and knows where it is — the skill is shared, the chain is read. |
| function | `function transferOwnership(address newOwner) external onlyOwner` |  |
| function | `function acceptOwnership() external` |  |
| function | `function transferOwnershipToAddress(address newOwner) external onlyOwner` | Direct one-transaction ownership handoff to an address (skips the two-step dance). Use the two-step transferOwnership/acceptOwnership when the receiver is unverified. |
| function | `function renounceOwnership() external onlyOwner` | ONE-WAY: renounce ownership forever. WARNING — every onlyOwner function dies with it, including withdraw/recover: sweep all balances off the bus BEFORE renouncing. |
| function | `function setMaxBatchSize(uint256 _max) external onlyOwner` | ── admin ──────────────────────────────────────────────────────────────── |
| function | `function setPaused(bool _paused) external onlyOwner` |  |
| function | `function retire() external onlyOwner` | ONE-WAY binary switch: flips pause to ON permanently. No unpause exists past this point — the bus is retired for sending, forever. Withdraw/recover stay live so no balance is ever stranded. |
| function | `function setDefaultERC20Amount(address token, uint256 amount) external onlyOwner` |  |
| function | `function _safeTransfer(address token, address to, uint256 value) private` | ── safe transfer (handles non-standard ERC20s), inlined ───────────────── |
| function | `function multiSendERC20( address token, address[] calldata recipients, uint256[] calldata amounts ) external onlyOwner nonReentrant whenNotPaused` | ── ERC20 multisend: variable amounts (heaviest calldata — last resort) ── |
| function | `function multiSendERC20Uniform( address token, address[] calldata recipients, uint256 amount ) external onlyOwner nonReentrant whenNotPaused` | ── ERC20 uniform: one amount word for the whole bus ───────────────────── |
| function | `function multiSendERC20UsingDefault( address token, address[] calldata recipients ) external onlyOwner nonReentrant whenNotPaused` | ── ERC20 using stored default: addresses-only calldata (cheapest) ─────── |
| function | `function multiSendERC20EqualSplit( address token, address[] calldata recipients, uint256 totalAmount ) external onlyOwner nonReentrant whenNotPaused` | ── ERC20 equal split of a total (remainder wei to the first seats) ────── |
| function | `function multiSendNative( address[] calldata recipients, uint256[] calldata amounts ) external payable onlyOwner nonReentrant whenNotPaused` | ── native ETH multisend: variable amounts ─────────────────────────────── |
| function | `function multiSendNativeUniform( address[] calldata recipients, uint256 amount ) external payable onlyOwner nonReentrant whenNotPaused` | ── native ETH uniform ─────────────────────────────────────────────────── |
| function | `function multiSendNativeEqualSplit( address[] calldata recipients, uint256 totalAmount ) external payable onlyOwner nonReentrant whenNotPaused` | ── native ETH equal split (remainder wei to the first seats) ──────────── |
| function | `function withdrawERC20(address token, address to, uint256 amount) external onlyOwner nonReentrant` | ── withdraw / sweep ───────────────────────────────────────────────────── |
| function | `function withdrawNative(address payable to, uint256 amount) external onlyOwner nonReentrant` |  |
| function | `function recoverStuckERC20(address token, address to) external onlyOwner nonReentrant` |  |
| function | `function recoverStuckNative(address payable to) external onlyOwner nonReentrant` |  |
| receive | `receive() external payable` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
