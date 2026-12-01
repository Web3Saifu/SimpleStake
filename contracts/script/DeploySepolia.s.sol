// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {StakingPool} from "../src/StakingPool.sol";

contract DeploySepolia is Script {
    error SepoliaRequired(uint256 chainId);
    error InvalidDeploymentInputs();

    function run(address deployer, uint128 budget, uint64 duration)
        external
        returns (MockERC20 stk, MockERC20 rwd, StakingPool pool)
    {
        if (block.chainid != 11155111) revert SepoliaRequired(block.chainid);
        if (deployer == address(0) || duration == 0 || budget < duration) revert InvalidDeploymentInputs();

        vm.startBroadcast(deployer);
        stk = new MockERC20("SimpleStake Token", "STK", deployer);
        rwd = new MockERC20("SimpleStake Reward", "RWD", deployer);
        pool = new StakingPool(address(stk), address(rwd), deployer);
        rwd.mint(address(pool), budget);
        pool.activate(budget, duration);
        vm.stopBroadcast();
    }
}
