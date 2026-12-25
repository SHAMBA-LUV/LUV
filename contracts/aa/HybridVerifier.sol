// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ILuvVerifier} from "./ILuvVerifier.sol";

/**
 * @title HybridVerifier — two schemes, both must accept
 * @notice Stateless, ownerless. Built for the change-over from a classical key to a
 *         post-quantum one: a signature passes only if verifier A accepts its half AND
 *         verifier B accepts its half, both over the same hash. Breaking one scheme alone
 *         is then not enough.
 *
 *         key       = abi.encode(bytes keyA, bytes keyB)
 *         signature = abi.encode(bytes sigA, bytes sigB)
 *
 *         Malformed input makes abi.decode revert; a sub-verifier may revert too. The
 *         account treats any revert as "not valid".
 *
 *         This contract is only as strong as the two verifiers it is built with. No
 *         post-quantum verifier is live on Ethereum mainnet today, so nothing in this
 *         repository deploys one of these yet.
 */
contract HybridVerifier is ILuvVerifier {
    ILuvVerifier public immutable verifierA;
    ILuvVerifier public immutable verifierB;

    error BadVerifier();

    constructor(ILuvVerifier a, ILuvVerifier b) {
        if (address(a).code.length == 0 || address(b).code.length == 0 || address(a) == address(b)) {
            revert BadVerifier();
        }
        verifierA = a;
        verifierB = b;
    }

    function verify(bytes calldata key, bytes32 hash, bytes calldata signature) external view returns (bool) {
        (bytes memory keyA, bytes memory keyB) = abi.decode(key, (bytes, bytes));
        (bytes memory sigA, bytes memory sigB) = abi.decode(signature, (bytes, bytes));
        return verifierA.verify(keyA, hash, sigA) && verifierB.verify(keyB, hash, sigB);
    }
}
