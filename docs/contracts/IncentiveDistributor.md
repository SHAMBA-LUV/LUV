# IncentiveDistributor.sol

Source: [`contracts/IncentiveDistributor.sol`](../../contracts/IncentiveDistributor.sol) · 738 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `a25aa892e62553db`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract IncentiveDistributor is Owned, Guarded, Pausable, EIP712Verifier`



| | Declaration | What the source says |
|---|---|---|
| event | `event ActionConfigured( bytes32 indexed id, string name, address token, uint256 reward, uint32 dailyLimit, uint32 cooldown, bool oneTime, bool active )` |  |
| event | `event ActionStatusSet(bytes32 indexed id, bool active)` |  |
| event | `event RewardPaid(address indexed user, bytes32 indexed actionType, bytes32 indexed actionKey, address token, uint256 amount)` |  |
| event | `event DistributorSet(address indexed who, bool allowed)` |  |
| event | `event SignerUpdated(address indexed prev, address indexed next)` |  |
| event | `event Funded(address indexed token, address indexed from, uint256 amount)` |  |
| event | `event Withdrawn(address indexed token, address indexed to, uint256 amount)` |  |
| event | `event MaxRewardPerTxSet(uint256 amount)` |  |
| event | `event Redeemed(address indexed user, bytes32 indexed redemptionId, address token, uint256 amount, address payer)` | `payer` is whoever paid the gas: the participant themselves, or a sponsor settling on their behalf. |
| event | `event RedeemBudgetPerDaySet(uint256 amount)` |  |
| event | `event AssetAdded(address indexed token)` |  |
| event | `event AssetRemoved(address indexed token, address indexed to, uint256 swept)` |  |
| event | `event DripSet(address indexed token, uint256 perDay)` |  |
| error | `error NotDistributor()` |  |
| error | `error UnknownAction()` |  |
| error | `error InactiveAction()` |  |
| error | `error ActionAlreadyClaimed()` |  |
| error | `error OneTimeAlreadyDone()` |  |
| error | `error DailyLimitReached()` |  |
| error | `error CooldownActive()` |  |
| error | `error Expired()` |  |
| error | `error WrongSigner()` |  |
| error | `error ZeroAmount()` |  |
| error | `error RewardTooLarge()` |  |
| error | `error LengthMismatch()` |  |
| error | `error BatchTooLarge()` |  |
| error | `error NameEmpty()` |  |
| error | `error ExceedsMaxReward()` |  |
| error | `error AlreadyRedeemed()` |  |
| error | `error RedeemBudgetExhausted()` |  |
| error | `error BadSignatureLength()` |  |
| error | `error UnknownAsset()` |  |
| error | `error AssetInUse()` |  |
| modifier | `modifier onlyDistributor()` |  |
| constructor | `constructor(address defaultToken, address signer_) Owned(msg.sender) EIP712Verifier("IncentiveDistributor", "2")` |  |
| function | `function setAction( string calldata name, address token, uint256 reward, uint32 dailyLimit, uint32 cooldown, bool oneTime, bool active ) external onlyOwner` |  |
| function | `function setActionActive(string calldata name, bool active) external onlyOwner` |  |
| function | `function _setAction( string memory name, address token, uint256 reward, uint32 dailyLimit, uint32 cooldown, bool oneTime, bool active ) private` |  |
| function | `function setDistributor(address who, bool allowed) external onlyOwner` |  |
| function | `function setSigner(address s) external onlyOwner` |  |
| function | `function setMaxRewardPerTx(uint256 m) external onlyOwner` |  |
| function | `function setDrip(address token, uint256 perDay) external onlyOwner` | The LUVdrip's reward is a VARIABLE, retunable live: how much drips per login-armed 24-hour window, and in which asset. The backend reads this and the chain is the final word. Setting it registers the asset. `perDay = 0` pauses the published rate. |
| function | `function addAsset(address token) external onlyOwner` | Register an ERC-20 this distributor deals in. Idempotent. Funding an asset or paying with it registers it automatically, so this is only needed to declare one up front. |
| function | `function removeAsset(address token, address to) external onlyOwner` | Deregister an asset and sweep its balance to `to` (pass address(0) to leave the balance where it is). Refuses while any ACTIVE action still pays in it, so a live reward can never be orphaned — deactivate those actions first. A removed asset can be re-added. |
| function | `function _trackAsset(address token) private` |  |
| function | `function assets() external view returns (address[] memory)` | Every asset this distributor currently deals in. |
| function | `function assetCount() external view returns (uint256)` |  |
| function | `function assetAt(uint256 i) external view returns (address)` |  |
| function | `function assetBalances() external view returns (address[] memory tokens, uint256[] memory balances)` | The whole treasury in one call: every registered asset and what the contract holds of it. |
| function | `function fund(address token, uint256 amount) external` | Fund the distributor with any ERC-20 (requires an allowance). A plain `transfer` to this address works too — use `addAsset` to declare the asset when funding that way. |
| function | `function withdraw(address token, address to, uint256 amount) external onlyOwner` |  |
| function | `function setPaused(bool p) external onlyOwner` |  |
| function | `function distribute(address user, string calldata actionType, string calldata actionId) external whenNotPaused nonReentrant onlyDistributor` |  |
| function | `function distributeBatch( address[] calldata recipients, string[] calldata actionTypes_, string[] calldata actionIds ) external whenNotPaused nonReentrant onlyDistributor` |  |
| function | `function claimWithSignature( address user, string calldata actionType, string calldata actionId, uint256 deadline, bytes calldata signature ) external whenNotPaused nonReentrant` |  |
| function | `function claimDigest(address user, string calldata actionType, string calldata actionId, uint256 deadline) external view returns (bytes32)` |  |
| function | `function setRedeemBudgetPerDay(uint256 amount) external onlyOwner` | Cap the total redeemable per UTC day across all participants (0 = unlimited). |
| function | `function redeemWithSignature( address user, address token, uint256 amount, bytes32 redemptionId, uint256 deadline, bytes calldata signature ) external whenNotPaused nonReentrant` | Deliver one backend-signed accrued balance. Permissionless: the participant pays their own gas, or a sponsor pays it for them — the voucher is identical either way. |
| function | `function redeemBatch(Redemption[] calldata rs) external whenNotPaused nonReentrant returns (uint256 delivered)` | Sponsored sweep: settle many participants in one transaction, the sender paying for all of them. Invalid/expired/already-redeemed entries are SKIPPED (never reverted on) so one stale voucher can't wedge a whole sponsorship run. Returns how many were delivered. |
| function | `function redeemDigest(address user, address token, uint256 amount, bytes32 redemptionId, uint256 deadline) external view returns (bytes32)` | Off-chain helper: the exact digest the backend must sign for redeemWithSignature/redeemBatch. |
| function | `function isRedeemed(bytes32 redemptionId) external view returns (bool)` |  |
| function | `function redeemBudgetRemaining() external view returns (uint256)` | What the day's redeem budget still allows (type(uint256).max when unlimited). |
| function | `function _redeem( address user, address token, uint256 amount, bytes32 redemptionId, uint256 deadline, bytes calldata signature, bool skip ) private returns (bool)` | `skip` = batch mode: a failing entry returns false instead of reverting the whole call. |
| function | `function _spendRedeemBudget(uint256 amount, bool skip) private returns (bool)` |  |
| function | `function distributeReward(address user, uint256 amount) external whenNotPaused nonReentrant onlyDistributor returns (bool)` |  |
| function | `function distributeWelcome(address user) external whenNotPaused nonReentrant onlyDistributor` |  |
| function | `function _key(string calldata actionId) private pure returns (bytes32)` | NOTE (audit M3): the replay key is keccak256(actionId) alone. actionIds MUST therefore be globally unique across all users AND action types — a hard backend invariant (the auth backend namespaces per submission). A non-namespaced id lets a relayer pre-burn an id a pending voucher will use. Keyed on actionId (not user+type) so the isActionClaimed(actionId) view + backend ABI stay valid. |
| function | `function _payout(address user, bytes32 typeId, bytes32 actionKey) private` |  |
| function | `function _pay(address user, bytes32 typeId, bytes32 actionKey, address token, uint256 amount) private` |  |
| function | `function _rollDay(UserActionStat storage s) private` |  |
| function | `function _eligible(address user, bytes32 typeId) private view returns (bool)` |  |
| function | `function actionCount() external view returns (uint256)` |  |
| function | `function actionIdAt(uint256 index) external view returns (bytes32)` |  |
| function | `function getAction(string calldata name) external view returns (address token, uint256 reward, uint32 dailyLimit, uint32 cooldown, bool oneTime, bool active)` |  |
| function | `function getAllActions() external view returns ( string[] memory names, address[] memory tokens, uint256[] memory rewards, uint32[] memory dailyLimits, uint32[] memory cooldowns, bool[] memory oneTimes, bool[] memory actives, uint256[] memory completions )` |  |
| function | `function canPerform(address user, string calldata actionType) external view returns (bool)` |  |
| function | `function getUserActionStats(address user, string calldata actionType) external view returns (uint256 earned, uint64 count, uint32 countToday, uint64 lastAt)` |  |
| function | `function isActionClaimed(string calldata actionId) external view returns (bool)` |  |
| function | `function getUserStats(address user) external view returns (uint256 rewardsEarned, uint256 actionsCompleted, uint256 actionsToday, uint256 nextRewardAmount)` |  |
| function | `function getContractStats() external view returns (uint256 totalRewards, uint256 totalActions, uint256 currentBalance)` |  |
| function | `function tokenBalance(address token) external view returns (uint256)` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
