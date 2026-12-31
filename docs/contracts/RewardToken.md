# RewardToken.sol

Source: [`contracts/RewardToken.sol`](../../contracts/RewardToken.sol) · 78 lines · licence in the file: MIT · solidity ^0.8.24
· sha256 `609e1533f68ed819`

This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.

## `contract RewardToken is Owned`

@title RewardToken — minimal in-house ERC-20 for testing/demo incentives @notice CLEAN HOUSE: the previous version inherited OpenZeppelin's ERC20 template; this is a complete, dependency-free implementation with the same external behavior ("SocialReward"/"SRT", owner mint/burn).

| | Declaration | What the source says |
|---|---|---|
| event | `event Transfer(address indexed from, address indexed to, uint256 value)` |  |
| event | `event Approval(address indexed owner, address indexed spender, uint256 value)` |  |
| error | `error InsufficientBalance()` |  |
| error | `error InsufficientAllowance()` |  |
| constructor | `constructor(uint256 initialSupply) Owned(msg.sender)` |  |
| function | `function transfer(address to, uint256 amount) external returns (bool)` |  |
| function | `function transferFrom(address from, address to, uint256 amount) external returns (bool)` |  |
| function | `function approve(address spender, uint256 amount) external returns (bool)` |  |
| function | `function mint(address to, uint256 amount) external onlyOwner` |  |
| function | `function burn(uint256 amount) external onlyOwner` |  |
| function | `function _transfer(address from, address to, uint256 amount) private` |  |
| function | `function _mint(address to, uint256 amount) private` |  |

---
<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>
