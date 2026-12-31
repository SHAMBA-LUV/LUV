# ShambaLuvAirdrop.sol

Source: [`contracts/ShambaLuvAirdrop.sol`](../../contracts/ShambaLuvAirdrop.sol) · 201 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `037243eb2902c152`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract ShambaLuvAirdrop`

❤️ ShambaLuvAirdrop — the "digital gesture": 1 trillion LUV to every real new signup. REPLACES the original claim contract, which was SYBIL-TRIVIAL: any address could call `claimAirdrop()` and pull 1T LUV, gated only by `hasClaimed[wallet]` — so one person with N wallets drained it; all anti-abuse lived off-chain and was bypassable. This version is SIGNATURE-GATED. Our self-hosted social-login backend provisions a wallet for each new social identity (Google/Apple/X/Discord/… — no thirdweb, no monthly fee) and signs ONE EIP-712 claim voucher per identity. Only a voucher signed by the configured `signer` can release LUV. The Sybil gate is therefore "one real social account = one claim", enforced cryptographically on-chain and by identity (not by wallet) off-chain. Self-contained (zero imports), inline EIP-712 + ECDSA (EIP-2 malleability rejected). claim(recipient, amount, nonce, deadline, signature)

| | Declaration | What the source says |
|---|---|---|
| event | `event Claimed(address indexed recipient, uint256 amount, uint256 indexed nonce)` | ───────── events ───────── |
| event | `event SignerUpdated(address indexed prev, address indexed next)` |  |
| event | `event ClaimAmountUpdated(uint256 amount)` |  |
| event | `event Deposited(address indexed from, uint256 amount)` |  |
| event | `event Withdrawn(address indexed to, uint256 amount)` |  |
| event | `event PausedSet(bool paused)` |  |
| event | `event OwnershipTransferred(address indexed prev, address indexed next)` |  |
| error | `error NotOwner()` |  |
| error | `error Paused()` |  |
| error | `error Expired()` |  |
| error | `error NonceUsed()` |  |
| error | `error AlreadyClaimed()` |  |
| error | `error CapReached()` |  |
| error | `error BadSignature()` |  |
| error | `error ZeroAddress()` |  |
| error | `error TransferFailed()` |  |
| error | `error Reentrant()` |  |
| modifier | `modifier onlyOwner()` |  |
| modifier | `modifier nonReentrant()` |  |
| constructor | `constructor(address token_, address signer_)` |  |
| function | `function claim(address recipient, uint256 amount, uint256 nonce, uint256 deadline, bytes calldata signature) external nonReentrant` | ───────── the gesture: signature-gated claim ───────── Redeem a backend-signed voucher. `amount` is signed (defaults to claimAmount off-chain), `nonce` is unique per social identity, `deadline` bounds voucher lifetime. |
| function | `function claimDigest(address recipient, uint256 amount, uint256 nonce, uint256 deadline) external view returns (bytes32)` | Off-chain helper: the exact digest the backend signs (so the server reproduces it 1:1). |
| function | `function setSigner(address s) external onlyOwner` | ───────── owner ops ───────── |
| function | `function setClaimAmount(uint256 a) external onlyOwner` |  |
| function | `function setPaused(bool p) external onlyOwner` |  |
| function | `function deposit(uint256 amount) external onlyOwner` | Fund the contract (owner pre-approves then deposits LUV to airdrop). |
| function | `function withdraw(address to, uint256 amount) external onlyOwner` | Recover unused LUV (or wrong tokens) — owner custody of the float. |
| function | `function renounceOwnership() external onlyOwner` |  |
| function | `function balance() external view returns (uint256)` | ───────── views ───────── |
| function | `function remainingClaims() external view returns (uint256)` |  |
| function | `function _safeTransfer(address to, uint256 amount) private` | ───────── internals ───────── |
| function | `function _pull(address from, uint256 amount) private returns (bool)` |  |
| function | `function _recover(bytes32 digest, bytes calldata sig) private pure returns (address)` |  |

## `interface IERC20Min`



| | Declaration | What the source says |
|---|---|---|
| function | `function transfer(address, uint256) external returns (bool)` |  |
| function | `function transferFrom(address, address, uint256) external returns (bool)` |  |
| function | `function balanceOf(address) external view returns (uint256)` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
