# InHouse.sol

Source: [`contracts/base/InHouse.sol`](../../contracts/base/InHouse.sol) · 185 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `a4d369321ba6eb25`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `interface IERC20Min`

Minimal ERC-20 surface the platform needs. Works with non-standard tokens (USDT-style missing return values) because callers go through SafeToken below.

| | Declaration | What the source says |
|---|---|---|
| function | `function transfer(address to, uint256 amount) external returns (bool)` |  |
| function | `function transferFrom(address from, address to, uint256 amount) external returns (bool)` |  |
| function | `function balanceOf(address who) external view returns (uint256)` |  |
| function | `function decimals() external view returns (uint8)` |  |
| function | `function symbol() external view returns (string memory)` |  |

## `abstract contract Owned`

Single-owner access control with two-step transfer (prevents fat-finger loss of admin).

| | Declaration | What the source says |
|---|---|---|
| event | `event OwnershipTransferStarted(address indexed from, address indexed to)` |  |
| event | `event OwnershipTransferred(address indexed from, address indexed to)` |  |
| error | `error NotOwner()` |  |
| error | `error NotPendingOwner()` |  |
| error | `error ZeroAddress()` |  |
| modifier | `modifier onlyOwner()` |  |
| constructor | `constructor(address owner_)` |  |
| function | `function transferOwnership(address to) external onlyOwner` |  |
| function | `function acceptOwnership() external` |  |
| function | `function renounceOwnership() external onlyOwner` | Irreversible. Config freezes as-is; funds already in flight keep working. |

## `abstract contract Guarded`

Gas-cheap mutex (transient-storage-free so it works on every EVM chain).

| | Declaration | What the source says |
|---|---|---|
| error | `error Reentrant()` |  |
| modifier | `modifier nonReentrant()` |  |
| modifier | `modifier whenNotEntered()` | read-only reentrancy guard: a VIEW marked with this reverts if called mid-transaction (during a token callback inside a nonReentrant body), so integrators can't be fed transient/inconsistent state. |

## `abstract contract Pausable`

Circuit breaker.

| | Declaration | What the source says |
|---|---|---|
| event | `event PausedSet(bool paused)` |  |
| error | `error IsPaused()` |  |
| modifier | `modifier whenNotPaused()` |  |
| function | `function _setPaused(bool p) internal` |  |

## `library SafeToken`

Safe ERC-20 calls tolerating tokens that return nothing (and rejecting ones returning false).

| | Declaration | What the source says |
|---|---|---|
| error | `error TransferFailed()` |  |
| function | `function safeTransfer(address token, address to, uint256 amount) internal` |  |
| function | `function safeTransferFrom(address token, address from, address to, uint256 amount) internal` |  |

## `abstract contract EIP712Verifier`

EIP-712 domain + strict ECDSA recovery (EIP-2 low-s enforced, v ∈ {27,28}, zero-signer rejected). The domain separator is cached but recomputed if the chain forks to a new chainId.

| | Declaration | What the source says |
|---|---|---|
| error | `error BadSignature()` |  |
| constructor | `constructor(string memory name, string memory version)` |  |
| function | `function domainSeparator() public view returns (bytes32)` |  |
| function | `function _buildDomainSeparator() private view returns (bytes32)` |  |
| function | `function _hashTypedData(bytes32 structHash) internal view returns (bytes32)` |  |
| function | `function _recoverSigner(bytes32 digest, bytes calldata sig) internal pure returns (address)` |  |

## `library MerkleVerify`

Sorted-pair Merkle proof verification (identical semantics to the OZ implementation).

| | Declaration | What the source says |
|---|---|---|
| function | `function verify(bytes32[] calldata proof, bytes32 root, bytes32 leaf) internal pure returns (bool)` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
