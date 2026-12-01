// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {StakingPool} from "../src/StakingPool.sol";

contract DeployPool is Script {
    error LocalChainRequired(uint256 chainId);
    error InvalidStakingToken();

    function run(address token, address reward) external {
        if (block.chainid != 31337) revert LocalChainRequired(block.chainid);
        if (
            token.code.length == 0 || keccak256(bytes(MockERC20(token).name())) != keccak256("SimpleStake Token")
                || keccak256(bytes(MockERC20(token).symbol())) != keccak256("STK") || MockERC20(token).decimals() != 18
        ) revert InvalidStakingToken();
        if (
            reward.code.length == 0 || keccak256(bytes(MockERC20(reward).name())) != keccak256("SimpleStake Reward")
                || keccak256(bytes(MockERC20(reward).symbol())) != keccak256("RWD")
                || MockERC20(reward).decimals() != 18
        ) revert InvalidStakingToken();

        vm.startBroadcast(msg.sender);
        new StakingPool(token, reward, msg.sender);
        vm.stopBroadcast();
    }
}
