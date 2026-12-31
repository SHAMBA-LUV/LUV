# ShambaLuv.sol

Source: [`contracts/ShambaLuv.sol`](../../contracts/ShambaLuv.sol) · 488 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `e838036cb57f4286`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `interface IDexRouter`



| | Declaration | What the source says |
|---|---|---|
| function | `function swapExactTokensForETHSupportingFeeOnTransferTokens( uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline ) external` |  |
| function | `function factory() external view returns (address)` |  |
| function | `function WETH() external view returns (address)` |  |

## `interface IDexFactory`



| | Declaration | What the source says |
|---|---|---|
| function | `function createPair(address tokenA, address tokenB) external returns (address pair)` |  |
| function | `function getPair(address tokenA, address tokenB) external view returns (address pair)` |  |

## `contract ShambaLuv`



| | Declaration | What the source says |
|---|---|---|
| function | `function totalFee() public view returns (uint256)` |  |
| event | `event Transfer(address indexed from, address indexed to, uint256 value)` | ───────────────────────── events ────────────────────────────────── |
| event | `event Approval(address indexed owner, address indexed spender, uint256 value)` |  |
| event | `event OwnershipTransferred(address indexed prev, address indexed next)` |  |
| event | `event AdminTransferred(address indexed prev, address indexed next)` |  |
| event | `event WalletUpdated(string kind, address indexed prev, address indexed next)` |  |
| event | `event RouterUpdated(address indexed prev, address indexed next, address weth)` |  |
| event | `event PairUpdated(address indexed pair)` |  |
| event | `event FeesLowered(uint256 reflection, uint256 liquidity, uint256 team)` |  |
| event | `event MaxTxUpdated(uint256 bps, uint256 amount)` |  |
| event | `event PayoutThresholdUpdated(uint256 threshold)` |  |
| event | `event WalletToWalletFeeExemptSet(bool enabled)` |  |
| event | `event FeesDistributed(uint256 tokensSwapped, uint256 ethToTeam, uint256 ethToLiquidity)` |  |
| event | `event ReflectionsDistributed(uint256 tokenAmount)` |  |
| event | `event FeesProcessed(uint256 reflectionTokens, uint256 ethToTeam, uint256 ethToLiquidity)` | the unified payout: reflection + team + liquidity in ONE call at the threshold |
| event | `event WalletToWalletTransfer(address indexed from, address indexed to, uint256 amount)` |  |
| error | `error NotOwner()` |  |
| error | `error NotAdmin()` |  |
| error | `error ZeroAddress()` |  |
| error | `error ZeroAmount()` |  |
| error | `error MaxTxExceeded()` |  |
| error | `error OnlyLower()` |  |
| error | `error OutOfRange()` |  |
| error | `error Reentrant()` |  |
| modifier | `modifier onlyOwner()` |  |
| modifier | `modifier onlyAdmin()` |  |
| modifier | `modifier lockSwap()` |  |
| constructor | `constructor(address teamWallet_, address liquidityWallet_, address router_, address weth_)` |  |
| receive | `receive() external payable` |  |
| function | `function totalSupply() public pure returns (uint256)` | ───────────────────────── ERC-20 views ──────────────────────────── |
| function | `function balanceOf(address account) public view returns (uint256)` |  |
| function | `function allowance(address holder, address spender) external view returns (uint256)` |  |
| function | `function approve(address spender, uint256 value) external returns (bool)` | ───────────────────────── ERC-20 mutators ───────────────────────── |
| function | `function transfer(address to, uint256 amount) external returns (bool)` |  |
| function | `function transferFrom(address from, address to, uint256 amount) external returns (bool)` |  |
| function | `function _approve(address holder, address spender, uint256 value) private` |  |
| function | `function _getRate() private view returns (uint256)` | ───────────────────────── RFI rate machinery ────────────────────── |
| function | `function _getCurrentSupply() private view returns (uint256 rSupply, uint256 tSupply)` | FIX #5: exclude excluded-account balances from the reflection denominator |
| function | `function _transfer(address from, address to, uint256 amount) private` | ───────────────────────── transfer core ─────────────────────────── |
| function | `function _tokenTransfer(address from, address to, uint256 t, bool takeFee) private` |  |
| function | `function _processFees() private lockSwap` | ───────────────────────── unified payout (3 events, 1 call) ─────── At the threshold, distribute ALL THREE fees in a single transaction: (1) reflection batch → all holders, (2) team → ETH, (3) liquidity → ETH. |
| function | `function processFees() external` | Anyone may trigger the unified payout once fees have accrued (no need to wait for a sell). |
| function | `function _swapTeamLiq(uint256 tokenAmount) private returns (uint256 toTeam, uint256 toLiq)` |  |
| function | `function _excludeFromReflection(address account) private` | ───────────────────────── reflection-exclusion mgmt ─────────────── |
| function | `function excludeFromReflection(address account) external onlyOwner` |  |
| function | `function includeInReflection(address account) external onlyOwner` |  |
| function | `function setTeamWallet(address w) external onlyOwner` | ───────────────────────── owner config (renounceable) ───────────── |
| function | `function setLiquidityWallet(address w) external onlyOwner` |  |
| function | `function setPair(address p) external onlyOwner` |  |
| function | `function lowerFees(uint256 reflection_, uint256 liquidity_, uint256 team_) external onlyOwner` | Fees can ONLY be lowered (matches the original guarantee). |
| function | `function setMaxTxBps(uint256 bps) external onlyOwner` | FIX #2: correct semantics — bps of supply, lower-bounded at 1% so trade can't be frozen. |
| function | `function setMaxTxEnabled(bool enabled) external onlyOwner` |  |
| function | `function setPayoutThreshold(uint256 threshold) external onlyOwner` | The UNIFIED payout threshold (reflection + team + liquidity fire together when reached). |
| function | `function setSwapEnabled(bool enabled) external onlyOwner` |  |
| function | `function setMaxSlippageBps(uint256 bps) external onlyOwner` |  |
| function | `function setWalletToWalletFeeExempt(bool enabled) external onlyOwner` |  |
| function | `function setFeeExemption(address account, bool status) external onlyOwner` |  |
| function | `function setMaxTxExemption(address account, bool status) external onlyOwner` |  |
| function | `function setAdmin(address a) external onlyOwner` |  |
| function | `function renounceOwnership() external onlyOwner` |  |
| function | `function updateRouter(address newRouter, address newWeth) external onlyAdmin` | ───────────────────────── admin maintenance (cross-chain) ───────── Re-point the router for another chain (AggLayer / L2). Re-approves correctly (FIX #1). |
| function | `function renounceAdmin() external onlyAdmin` |  |
| function | `function reflectionsEarned(address account) external view returns (uint256)` | ───────────────────────── views ─────────────────────────────────── |
| function | `function getConfig() external view returns (address router_, address weth_, address pair_, uint256 maxTx_, uint256 payoutAt_, uint256 fee_)` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
