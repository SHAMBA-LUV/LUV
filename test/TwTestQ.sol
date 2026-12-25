// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {TwTest} from "./TwTest.sol";

/// The extra cheatcodes the LuvAccountQ suite needs, kept out of TwTest.sol.
interface VmQ {
    function etch(address, bytes calldata) external;
    function expectRevert(bytes calldata) external;
}

abstract contract TwTestQ is TwTest {
    VmQ internal constant vmq = VmQ(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);

    error AssertEqBytes32(bytes32 a, bytes32 b);

    function assertEq4(bytes4 a, bytes4 b) internal pure {
        if (a != b) revert AssertEqBytes32(a, b);
    }

    function assertEq32(bytes32 a, bytes32 b) internal pure {
        if (a != b) revert AssertEqBytes32(a, b);
    }
}
