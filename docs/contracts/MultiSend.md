# MultiSend.sol

Source: [`contracts/MultiSend.sol`](../../contracts/MultiSend.sol) · 258 lines · licence in the file: MIT · solidity ^0.8.23
· sha256 `714816214123c386`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract MultiSend is Ownable2Step, ReentrancyGuard, Pausable`

@title MultiSend @notice Owner-operated multisend for ERC20 tokens and native MATIC on Polygon. - Variable and uniform distributions - Gas-efficient loops with unchecked increments - Pausable & non-reentrant - Recover functions for stuck balances SUITE NOTE (multisend suite): the MAINTAINED multichain rail — LUV mints on POL, ARB, OPT and 0G, and this OpenZeppelin-based version serves those chains ("native" = the chain's own gas coin: POL on Polygon, ETH on Arbitrum/Optimism, 0G on 0G — the code is chain-agnostic). For Ethereum mainnet use LUVbus.sol (same rail, zero dependencies, custom errors, calldata-lean modes, one-way retire switch) — see docs/MULTISEND.md.

| | Declaration | What the source says |
|---|---|---|
| event | `event MultiSendERC20(address indexed token, uint256 recipients, uint256 totalAmount)` |  |
| event | `event MultiSendNative(uint256 recipients, uint256 totalAmount)` |  |
| event | `event MaxBatchSizeUpdated(uint256 newMax)` |  |
| event | `event WithdrawERC20(address indexed token, address indexed to, uint256 amount)` |  |
| event | `event WithdrawNative(address indexed to, uint256 amount)` |  |
| event | `event RecoverERC20(address indexed token, address indexed to, uint256 amount)` |  |
| event | `event RecoverNative(address indexed to, uint256 amount)` |  |
| event | `event DefaultAmountUpdated(address indexed token, uint256 amount)` |  |
| constructor | `constructor() Ownable(msg.sender)` |  |
| function | `function chainId() external view returns (uint256)` | CHAIN-AWARE (maintained addition): the same unit serves POL/ARB/OPT/0G and knows which chain it is on — one skill shared across the chains. |
| function | `function setMaxBatchSize(uint256 _max) external onlyOwner` | Admin controls |
| function | `function pause() external onlyOwner` |  |
| function | `function unpause() external onlyOwner` |  |
| function | `function setDefaultERC20Amount(address token, uint256 amount) external onlyOwner` | -------- Default amount config -------- |
| function | `function multiSendERC20( address token, address[] calldata recipients, uint256[] calldata amounts ) external onlyOwner nonReentrant whenNotPaused` | -------- ERC20 multisend (variable amounts) -------- |
| function | `function multiSendERC20Uniform( address token, address[] calldata recipients, uint256 amount ) external onlyOwner nonReentrant whenNotPaused` | Uniform amount per recipient (cheaper) |
| function | `function multiSendERC20UsingDefault( address token, address[] calldata recipients ) external onlyOwner nonReentrant whenNotPaused` | Use stored default amount for token |
| function | `function multiSendERC20EqualSplit( address token, address[] calldata recipients, uint256 totalAmount ) external onlyOwner nonReentrant whenNotPaused` | Split a total amount equally across recipients (distributes remainder to first addresses) |
| function | `function multiSendNative( address[] calldata recipients, uint256[] calldata amounts ) external onlyOwner nonReentrant whenNotPaused` | -------- Native MATIC multisend (variable amounts) -------- |
| function | `function multiSendNativeUniform( address[] calldata recipients, uint256 amount ) external onlyOwner nonReentrant whenNotPaused` | Uniform native |
| function | `function multiSendNativeEqualSplit( address[] calldata recipients, uint256 totalAmount ) external onlyOwner nonReentrant whenNotPaused` | Split native total equally across recipients (distributes remainder wei to first addresses) |
| function | `function withdrawERC20(address token, address to, uint256 amount) external onlyOwner nonReentrant` | Withdraw/sweep (partial) |
| function | `function withdrawNative(address payable to, uint256 amount) external onlyOwner nonReentrant` |  |
| function | `function recoverStuckERC20(address token, address to) external onlyOwner nonReentrant` | Recover stuck full balances |
| function | `function recoverStuckNative(address payable to) external onlyOwner nonReentrant` |  |
| receive | `receive() external payable` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
