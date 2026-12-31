# AAInterfaces.sol

Source: [`contracts/aa/AAInterfaces.sol`](../../contracts/aa/AAInterfaces.sol) · 54 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `afea8bb79867db7c`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `interface IAccount`



| | Declaration | What the source says |
|---|---|---|
| function | `function validateUserOp(PackedUserOperation calldata userOp, bytes32 userOpHash, uint256 missingAccountFunds) external returns (uint256 validationData)` | validationData: (sigFailed ? 1 : 0) \| (validUntil << 160) \| (validAfter << 208) |

## `interface IPaymaster`



| | Declaration | What the source says |
|---|---|---|
| function | `function validatePaymasterUserOp(PackedUserOperation calldata userOp, bytes32 userOpHash, uint256 maxCost) external returns (bytes memory context, uint256 validationData)` |  |
| function | `function postOp(PostOpMode mode, bytes calldata context, uint256 actualGasCost, uint256 actualUserOpFeePerGas) external` |  |

## `interface IEntryPoint`

The EntryPoint surface the account/paymaster/factory actually use.

| | Declaration | What the source says |
|---|---|---|
| function | `function depositTo(address account) external payable` |  |
| function | `function balanceOf(address account) external view returns (uint256)` |  |
| function | `function withdrawTo(address payable to, uint256 amount) external` |  |
| function | `function addStake(uint32 unstakeDelaySec) external payable` |  |
| function | `function unlockStake() external` |  |
| function | `function withdrawStake(address payable to) external` |  |
| function | `function getNonce(address sender, uint192 key) external view returns (uint256)` |  |
| function | `function getUserOpHash(PackedUserOperation calldata userOp) external view returns (bytes32)` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
