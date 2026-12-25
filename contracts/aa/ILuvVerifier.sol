// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ILuvVerifier — one signature scheme, behind one address
 * @notice A LuvAccountQ does not know how its own signatures are checked. It holds a verifier
 *         address and an opaque public key, and asks the verifier. Changing the scheme
 *         (secp256k1 today, a post-quantum scheme later) means pointing the account at another
 *         verifier, behind the account's timelock. The account and its assets do not move.
 *
 * @dev    Rules for an implementation:
 *         - `key` and `signature` are opaque `bytes` of any length. The verifier defines their
 *           layout and documents it.
 *         - MUST be stateless (immutables are fine): ERC-4337 validation forbids reading the
 *           storage of a contract other than the account.
 *         - MUST have no owner and no way to change its answer after deployment.
 *         - SHOULD return false for a malformed key or signature. It MAY revert instead:
 *           the account treats a revert as false.
 */
interface ILuvVerifier {
    function verify(bytes calldata key, bytes32 hash, bytes calldata signature) external view returns (bool);
}
