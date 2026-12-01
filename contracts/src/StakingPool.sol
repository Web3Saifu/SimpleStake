// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @notice Holds standard STK deposits and returns principal to its depositor.
contract StakingPool is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    error InvalidToken();
    error ZeroAmount();
    error InsufficientDeposit();
    error ScheduleAlreadyStarted();
    error InvalidSchedule();
    error InsufficientFunding();
    error ScheduleInactive();

    event Staked(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event ScheduleStarted(uint256 budget, uint256 rate, uint256 endsAt);
    event RewardClaimed(address indexed user, uint256 amount);

    uint256 private constant SCALE = 1e18;
    IERC20 public immutable stakingToken;
    IERC20 public immutable rewardToken;
    mapping(address user => uint256 amount) public deposits;
    uint256 public totalDeposits;
    uint256 public rewardRate;
    uint256 public endsAt;
    uint256 public lastUpdate;
    uint256 public rewardPerTokenStored;
    mapping(address user => uint256 amount) public claimable;
    mapping(address user => uint256 accumulator) public userRewardPerTokenPaid;

    constructor(address token, address reward, address initialOwner) Ownable(initialOwner) {
        if (token == reward || token.code.length == 0 || reward.code.length == 0) revert InvalidToken();
        stakingToken = IERC20(token);
        rewardToken = IERC20(reward);
    }

    function activate(uint128 budget, uint64 duration) external onlyOwner {
        if (endsAt != 0) revert ScheduleAlreadyStarted();
        if (duration == 0 || budget < duration || block.timestamp > type(uint64).max - duration) {
            revert InvalidSchedule();
        }
        if (rewardToken.balanceOf(address(this)) < budget) revert InsufficientFunding();

        rewardRate = uint256(budget) / duration;
        lastUpdate = block.timestamp;
        endsAt = block.timestamp + duration;
        emit ScheduleStarted(budget, rewardRate, endsAt);
    }

    function rewardPerToken() public view returns (uint256) {
        if (totalDeposits == 0) return rewardPerTokenStored;
        uint256 elapsed = Math.min(block.timestamp, endsAt) - lastUpdate;
        return rewardPerTokenStored + elapsed * rewardRate * SCALE / totalDeposits;
    }

    function earned(address user) public view returns (uint256) {
        return claimable[user] + Math.mulDiv(deposits[user], rewardPerToken() - userRewardPerTokenPaid[user], SCALE);
    }

    function stake(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (block.timestamp >= endsAt) revert ScheduleInactive();

        _checkpoint(msg.sender);
        deposits[msg.sender] += amount;
        totalDeposits += amount;
        stakingToken.safeTransferFrom(msg.sender, address(this), amount);
        emit Staked(msg.sender, amount);
    }

    function withdraw(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 deposited = deposits[msg.sender];
        if (amount > deposited) revert InsufficientDeposit();

        _checkpoint(msg.sender);
        deposits[msg.sender] = deposited - amount;
        totalDeposits -= amount;
        stakingToken.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function claim() external nonReentrant {
        _checkpoint(msg.sender);
        uint256 amount = claimable[msg.sender];
        if (amount == 0) return;
        claimable[msg.sender] = 0;
        rewardToken.safeTransfer(msg.sender, amount);
        emit RewardClaimed(msg.sender, amount);
    }

    function _checkpoint(address user) private {
        uint256 accumulator = rewardPerToken();
        claimable[user] += Math.mulDiv(deposits[user], accumulator - userRewardPerTokenPaid[user], SCALE);
        userRewardPerTokenPaid[user] = accumulator;
        rewardPerTokenStored = accumulator;
        lastUpdate = Math.min(block.timestamp, endsAt);
    }
}
