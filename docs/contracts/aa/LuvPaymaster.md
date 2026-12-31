# LuvPaymaster.sol

Source: [`contracts/aa/LuvPaymaster.sol`](../../contracts/aa/LuvPaymaster.sol) · 148 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `2fca7179222f591f`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract LuvPaymaster is IPaymaster, Owned`

@title LuvPaymaster — verifying paymaster (gas sponsorship) @notice Replaces the hosted paymaster service: the platform sponsors users' gas so claiming rewards and interacting never requires holding ETH. The backend approves each UserOperation off-chain (rate limits, abuse checks — same policy layer that verifies tweets/posts) and signs it; only ops carrying that signature get sponsored. paymasterAndData layout (ERC-4337 v0.7): [0:20]  paymaster address [20:36] paymasterVerificationGasLimit [36:52] paymasterPostOpGasLimit [52:58] validUntil  (uint48) [58:64] validAfter  (uint48) [64:]   backend signature (65 bytes, EIP-191 over getHash(...))

| | Declaration | What the source says |
|---|---|---|
| event | `event SignerUpdated(address indexed prev, address indexed next)` |  |
| error | `error NotEntryPoint()` |  |
| error | `error BadPaymasterDataLength()` |  |
| modifier | `modifier onlyEntryPoint()` |  |
| constructor | `constructor(IEntryPoint entryPoint_, address verifyingSigner_) Owned(msg.sender)` |  |
| function | `function validatePaymasterUserOp(PackedUserOperation calldata userOp, bytes32, uint256) external view onlyEntryPoint returns (bytes memory context, uint256 validationData)` |  |
| function | `function postOp(PostOpMode, bytes calldata, uint256, uint256) external onlyEntryPoint` |  |
| function | `function getHash(PackedUserOperation calldata userOp, uint48 validUntil, uint48 validAfter) public view returns (bytes32)` | The digest the backend signs to sponsor an op. Binds every gas-relevant field plus chain + paymaster so a voucher can't be replayed elsewhere. |
| function | `function _parse(bytes calldata paymasterAndData) private pure returns (uint48 validUntil, uint48 validAfter, bytes calldata sig)` |  |
| function | `function _recover(bytes32 digest, bytes calldata sig) private pure returns (address)` |  |
| function | `function setVerifyingSigner(address s) external onlyOwner` |  |
| function | `function deposit() external payable` |  |
| function | `function withdrawTo(address payable to, uint256 amount) external onlyOwner` |  |
| function | `function addStake(uint32 unstakeDelaySec) external payable onlyOwner` |  |
| function | `function unlockStake() external onlyOwner` |  |
| function | `function withdrawStake(address payable to) external onlyOwner` |  |
| function | `function getDeposit() external view returns (uint256)` |  |
| receive | `receive() external payable` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
