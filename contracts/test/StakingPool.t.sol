// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {StakingPool} from "../src/StakingPool.sol";

contract StakingPoolTest is Test {
    MockERC20 internal token;
    MockERC20 internal reward;
    StakingPool internal pool;
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    function setUp() public {
        token = new MockERC20("SimpleStake Token", "STK", address(this));
        reward = new MockERC20("SimpleStake Reward", "RWD", address(this));
        pool = new StakingPool(address(token), address(reward), address(this));
        reward.mint(address(pool), 1000 ether);
        pool.activate(1000 ether, 1000);
        token.mint(alice, 10 ether);
        token.mint(bob, 10 ether);
    }

    function test_PartialAndFullWithdrawal() public {
        deposit(alice, 5 ether);
        vm.startPrank(alice);
        pool.withdraw(2 ether);
        assertEq(pool.deposits(alice), 3 ether);
        assertEq(pool.totalDeposits(), 3 ether);
        assertEq(token.balanceOf(address(pool)), 3 ether);
        assertEq(token.balanceOf(alice), 7 ether);
        pool.withdraw(3 ether);
        vm.stopPrank();
        assertEq(pool.deposits(alice), 0);
        assertEq(pool.totalDeposits(), 0);
        assertEq(token.balanceOf(address(pool)), 0);
        assertEq(token.balanceOf(alice), 10 ether);
    }

    function test_DepositsAreIsolated() public {
        deposit(alice, 5 ether);
        vm.expectRevert(StakingPool.InsufficientDeposit.selector);
        vm.prank(bob);
        pool.withdraw(1 ether);
        deposit(bob, 2 ether);
        vm.prank(bob);
        pool.withdraw(1 ether);
        assertEq(pool.deposits(alice), 5 ether);
        assertEq(pool.deposits(bob), 1 ether);
        assertEq(pool.totalDeposits(), 6 ether);
        assertEq(token.balanceOf(address(pool)), 6 ether);
    }

    function test_RejectsZeroAmounts() public {
        vm.expectRevert(StakingPool.ZeroAmount.selector);
        pool.stake(0);
        vm.expectRevert(StakingPool.ZeroAmount.selector);
        pool.withdraw(0);
    }

    function test_RejectsWithdrawalAboveDeposit() public {
        deposit(alice, 1 ether);
        vm.expectRevert(StakingPool.InsufficientDeposit.selector);
        vm.prank(alice);
        pool.withdraw(2 ether);
        assertEq(pool.deposits(alice), 1 ether);
        assertEq(pool.totalDeposits(), 1 ether);
    }

    function test_InsufficientAllowanceLeavesAccountingIntact() public {
        deposit(alice, 1 ether);
        vm.expectRevert(
            abi.encodeWithSignature("ERC20InsufficientAllowance(address,uint256,uint256)", address(pool), 0, 2 ether)
        );
        vm.prank(alice);
        pool.stake(2 ether);
        assertEq(pool.deposits(alice), 1 ether);
        assertEq(pool.totalDeposits(), 1 ether);
        assertEq(token.balanceOf(address(pool)), 1 ether);
    }

    function test_DirectTransferDoesNotCreateDeposit() public {
        deposit(alice, 5 ether);
        vm.prank(bob);
        token.transfer(address(pool), 1 ether);
        vm.prank(alice);
        pool.withdraw(5 ether);
        assertEq(pool.deposits(bob), 0);
        assertEq(pool.totalDeposits(), 0);
        assertEq(token.balanceOf(address(pool)), 1 ether);
    }

    function test_RejectsMissingTokenCode() public {
        vm.expectRevert(StakingPool.InvalidToken.selector);
        new StakingPool(address(0), address(reward), address(this));
    }

    function test_StaggeredDepositsAndPartialWithdrawal() public {
        uint256 start = block.timestamp;
        deposit(alice, 5 ether);
        vm.warp(start + 100);
        deposit(bob, 5 ether);
        vm.warp(start + 200);
        assertEq(pool.earned(alice), 150 ether);
        assertEq(pool.earned(bob), 50 ether);

        vm.prank(alice);
        pool.withdraw(2 ether);
        vm.warp(start + 280);
        assertEq(pool.earned(alice), 180 ether);
        assertEq(pool.earned(bob), 100 ether);
        assertEq(token.balanceOf(address(pool)), pool.totalDeposits());
    }

    function test_EmptyIntervalsAndExpiration() public {
        uint256 end = pool.endsAt();
        vm.warp(end - 100);
        deposit(alice, 1 ether);
        vm.warp(end);
        vm.expectRevert(StakingPool.ScheduleInactive.selector);
        vm.prank(bob);
        pool.stake(1 ether);

        vm.warp(end + 50);
        vm.startPrank(alice);
        pool.withdraw(1 ether);
        assertEq(pool.earned(alice), 100 ether);
        pool.claim();
        pool.claim();
        vm.stopPrank();
        assertEq(pool.earned(alice), 0);
        assertEq(reward.balanceOf(alice), 100 ether);
        assertEq(reward.balanceOf(address(pool)), 900 ether);
        assertEq(token.balanceOf(alice), 10 ether);
    }

    function test_ActivationChecks() public {
        StakingPool fresh = new StakingPool(address(token), address(reward), address(this));
        vm.expectRevert(StakingPool.ScheduleInactive.selector);
        fresh.stake(1);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", bob));
        vm.prank(bob);
        fresh.activate(10, 10);
        vm.expectRevert(StakingPool.InvalidSchedule.selector);
        fresh.activate(10, 0);
        vm.expectRevert(StakingPool.InvalidSchedule.selector);
        fresh.activate(9, 10);
        vm.expectRevert(StakingPool.InvalidSchedule.selector);
        fresh.activate(type(uint128).max, type(uint64).max);
        vm.expectRevert(StakingPool.InsufficientFunding.selector);
        fresh.activate(10, 10);
        reward.mint(address(fresh), 10);
        fresh.activate(10, 10);
        vm.expectRevert(StakingPool.ScheduleAlreadyStarted.selector);
        fresh.activate(10, 10);
    }

    function test_RoundingLeavesUnallocatedReward() public {
        StakingPool fresh = new StakingPool(address(token), address(reward), address(this));
        reward.mint(address(fresh), 11);
        fresh.activate(11, 10);
        vm.startPrank(alice);
        token.approve(address(fresh), 3 ether);
        fresh.stake(3 ether);
        vm.warp(fresh.endsAt());
        assertEq(fresh.earned(alice), 9);
        fresh.claim();
        vm.stopPrank();
        assertEq(reward.balanceOf(address(fresh)), 2);
    }

    function test_DistinctTokensRequired() public {
        vm.expectRevert(StakingPool.InvalidToken.selector);
        new StakingPool(address(token), address(token), address(this));
    }

    function deposit(address user, uint256 amount) internal {
        vm.startPrank(user);
        token.approve(address(pool), amount);
        pool.stake(amount);
        vm.stopPrank();
    }
}
