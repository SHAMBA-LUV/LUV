# LuvAccount.sol

Source: [`contracts/aa/LuvAccount.sol`](../../contracts/aa/LuvAccount.sol) · 187 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `271472758291e66a`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract LuvAccount is IAccount`

@title LuvAccount — in-house ERC-4337 smart account @notice The platform's smart wallet: one per social identity, deployed counterfactually by LuvAccountFactory. Replaces the hosted account-factory wallets with clean-house code. FEATURES • ERC-4337 v0.7 (`validateUserOp`, PackedUserOperation) against the canonical EntryPoint. • Owner-key ECDSA validation; `execute`/`executeBatch` callable by EntryPoint or owner. • ERC-1271 (`isValidSignature`) so the account can sign for dapps/permits. • ERC-1967 upgradeable (owner-gated `upgradeTo`) — deliberate, see 8141 note. • Receives ETH and any token (ERC-721/1155 receiver hooks included). EIP-8141 READINESS (native account abstraction, "Frame Transactions", CFI for Hegotá): 8141 replaces 4337's contract EntryPoint with protocol-level verification frames that the account terminates via the new APPROVE opcode (0xaa). Existing 4337 accounts cannot be reused as-is, and APPROVE does not exist on any live chain yet — so "implement as 8141" is not deployable today. This account is structured for a one-step migration instead: 1. all signer policy is isolated in `_isValidSigner(hash, sig)` — the only auth root; 2. the account is upgradeable, so when Hegotá ships, an implementation upgrade adds the verify-frame handler (calling APPROVE after `_isValidSigner`) without moving accounts, addresses, or assets; 3. ERC-1271 already exposes signature validity via STATICCALL, matching 8141's VERIFY-mode (staticcall) semantics.

| | Declaration | What the source says |
|---|---|---|
| event | `event LuvAccountInitialized(address indexed owner)` |  |
| event | `event OwnerUpdated(address indexed prev, address indexed next)` |  |
| event | `event Upgraded(address indexed implementation)` |  |
| event | `event Executed(address indexed target, uint256 value, bytes data)` |  |
| error | `error NotEntryPointOrOwner()` |  |
| error | `error NotSelfOrOwner()` |  |
| error | `error AlreadyInitialized()` |  |
| error | `error ZeroAddress()` |  |
| error | `error LengthMismatch()` |  |
| error | `error CallFailed(bytes result)` |  |
| modifier | `modifier onlyEntryPointOrOwner()` |  |
| modifier | `modifier onlySelfOrOwner()` | Owner acting directly, or the account acting on itself via execute() (i.e. a UserOp). |
| constructor | `constructor(IEntryPoint entryPoint_)` |  |
| function | `function initialize(address owner_) external` | Proxy initializer (called once by the factory). |
| function | `function validateUserOp(PackedUserOperation calldata userOp, bytes32 userOpHash, uint256 missingAccountFunds) external returns (uint256 validationData)` |  |
| function | `function execute(address target, uint256 value, bytes calldata data) external onlyEntryPointOrOwner` |  |
| function | `function executeBatch(address[] calldata targets, uint256[] calldata values, bytes[] calldata datas) external onlyEntryPointOrOwner` |  |
| function | `function _call(address target, uint256 value, bytes calldata data) private` |  |
| function | `function _isValidSigner(bytes32 hash, bytes calldata sig) internal view returns (bool)` | The ONLY place signatures are judged. 4337 today; an 8141 verify-frame handler reuses this untouched. Accepts the owner key over the EIP-191 eth-signed digest of `hash`. |
| function | `function isValidSignature(bytes32 hash, bytes calldata sig) external view returns (bytes4)` | ERC-1271 |
| function | `function setOwner(address next) external onlySelfOrOwner` |  |
| function | `function upgradeTo(address impl) external onlySelfOrOwner` | Upgrade the proxy implementation (the EIP-8141 migration hook). |
| function | `function getDeposit() external view returns (uint256)` |  |
| function | `function addDeposit() external payable` |  |
| function | `function withdrawDepositTo(address payable to, uint256 amount) external onlySelfOrOwner` |  |
| receive | `receive() external payable` |  |
| function | `function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4)` |  |
| function | `function onERC1155Received(address, address, uint256, uint256, bytes calldata) external pure returns (bytes4)` |  |
| function | `function onERC1155BatchReceived(address, address, uint256[] calldata, uint256[] calldata, bytes calldata) external pure returns (bytes4)` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
