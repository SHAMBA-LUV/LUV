# LuvAccountFactory.sol

Source: [`contracts/aa/LuvAccountFactory.sol`](../../contracts/aa/LuvAccountFactory.sol) · 87 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `d8559384cb21bda5`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract LuvProxy`

@title LuvProxy — minimal in-house ERC-1967 proxy @notice Delegates everything to the implementation stored in the ERC-1967 slot. Written in-repo (no OZ Proxy import) so the whole wallet stack is auditable in one place.

| | Declaration | What the source says |
|---|---|---|
| constructor | `constructor(address impl, bytes memory initData)` |  |
| fallback | `fallback() external payable` |  |
| receive | `receive() external payable` |  |

## `contract LuvAccountFactory`

@title LuvAccountFactory — counterfactual smart-account deployment @notice Replaces the hosted AA account factory. The backend derives each social identity's wallet address with getAddress(owner, salt) BEFORE anything is deployed — welcome drops and rewards can be sent to the address immediately; the account materializes on the user's first UserOperation (via ERC-4337 initCode) or an explicit call here.

| | Declaration | What the source says |
|---|---|---|
| event | `event AccountCreated(address indexed account, address indexed owner, uint256 salt)` |  |
| constructor | `constructor(IEntryPoint entryPoint)` |  |
| function | `function createAccount(address owner, uint256 salt) external returns (LuvAccount account)` | Idempotent: returns the existing account if already deployed (4337 factory convention). |
| function | `function getAddress(address owner, uint256 salt) public view returns (address)` | Counterfactual address for (owner, salt). |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
