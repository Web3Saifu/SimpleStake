// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {StakingPool} from "../src/StakingPool.sol";

contract PoolActions is Test {
    StakingPool internal immutable pool;
    MockERC20 internal immutable stk;
    address[3] public users;
    uint256 public stakes;
    uint256 public withdrawals;
    uint256 public claims;

    constructor(StakingPool pool_, MockERC20 stk_) {
        pool = pool_;
        stk = stk_;
        users = [makeAddr("alice"), makeAddr("bob"), makeAddr("carol")];
    }

    function stake(uint256 actor, uint256 rawAmount) external {
        address user = users[actor % users.length];
        uint256 balance = stk.balanceOf(user);
        if (balance == 0 || block.timestamp >= pool.endsAt()) return;
        uint256 amount = bound(rawAmount, 1, balance);
        vm.startPrank(user);
        stk.approve(address(pool), amount);
        pool.stake(amount);
        vm.stopPrank();
        ++stakes;
    }

    function withdraw(uint256 actor, uint256 rawAmount) external {
        address user = users[actor % users.length];
        uint256 balance = pool.deposits(user);
        if (balance == 0) return;
        vm.prank(user);
        pool.withdraw(bound(rawAmount, 1, balance));
        ++withdrawals;
    }

    function claim(uint256 actor) external {
        address user = users[actor % users.length];
        if (pool.earned(user) == 0) return;
        vm.prank(user);
        pool.claim();
        ++claims;
    }

    function advance(uint256 secondsSeed) external {
        vm.warp(block.timestamp + bound(secondsSeed, 1, 100));
    }
}

contract StakingPoolInvariantTest is Test {
    uint256 internal constant BUDGET = 1000 ether;
    MockERC20 internal stk;
    MockERC20 internal rwd;
    StakingPool internal pool;
    PoolActions internal actions;

    function setUp() public {
        stk = new MockERC20("SimpleStake Token", "STK", address(this));
        rwd = new MockERC20("SimpleStake Reward", "RWD", address(this));
        pool = new StakingPool(address(stk), address(rwd), address(this));
        actions = new PoolActions(pool, stk);
        for (uint256 i; i < 3; ++i) {
            stk.mint(actions.users(i), 100 ether);
        }
        rwd.mint(address(pool), BUDGET);
        pool.activate(uint128(BUDGET), 1000);

        bytes4[] memory selectors = new bytes4[](4);
        selectors[0] = PoolActions.stake.selector;
        selectors[1] = PoolActions.withdraw.selector;
        selectors[2] = PoolActions.claim.selector;
        selectors[3] = PoolActions.advance.selector;
        targetContract(address(actions));
        targetSelector(FuzzSelector(address(actions), selectors));
    }

    function invariant_PrincipalAndRewardsStayCovered() public view {
        uint256 deposits;
        uint256 earned;
        uint256 paid;
        for (uint256 i; i < 3; ++i) {
            address user = actions.users(i);
            deposits += pool.deposits(user);
            earned += pool.earned(user);
            paid += rwd.balanceOf(user);
        }
        assertEq(deposits, pool.totalDeposits());
        assertGe(stk.balanceOf(address(pool)), deposits);
        assertGe(rwd.balanceOf(address(pool)), earned);
        assertLe(paid + earned, pool.rewardRate() * 1000);
    }

    function testFuzz_SoleStakerRewardAndPrincipal(uint96 stakeSeed, uint16 timeSeed) public {
        uint256 amount = bound(stakeSeed, 1, 100 ether);
        uint256 elapsed = bound(timeSeed, 1, 2000);
        address user = actions.users(0);
        actions.stake(0, amount);
        vm.warp(block.timestamp + elapsed);
        uint256 emitted = (elapsed > 1000 ? 1000 : elapsed) * pool.rewardRate();
        uint256 expected = (emitted * 1e18 / amount) * amount / 1e18;
        assertEq(pool.earned(user), expected);
        actions.withdraw(0, amount);
        actions.claim(0);
        assertEq(stk.balanceOf(user), 100 ether);
        assertEq(rwd.balanceOf(user), expected);
        assertEq(pool.earned(user), 0);
    }
}
