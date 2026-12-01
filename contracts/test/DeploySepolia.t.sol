// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {DeploySepolia} from "../script/DeploySepolia.s.sol";

contract DeploySepoliaTest is Test {
    function test_RejectsOtherChains() public {
        DeploySepolia script = new DeploySepolia();
        vm.chainId(1);
        vm.expectRevert(abi.encodeWithSelector(DeploySepolia.SepoliaRequired.selector, 1));
        script.run(address(this), 1000 ether, 1000);

        vm.chainId(31337);
        vm.expectRevert(abi.encodeWithSelector(DeploySepolia.SepoliaRequired.selector, 31337));
        script.run(address(this), 1000 ether, 1000);
    }
}
