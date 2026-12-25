// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ILuvVerifier} from "./ILuvVerifier.sol";

/**
 * @title EcdsaVerifier — today's secp256k1 keys, as a replaceable verifier
 * @notice Stateless, ownerless. The same checks LuvAccount made inline: the EIP-191
 *         eth-signed digest of `hash`, low-s, v of 27 or 28, a non-zero recovered address.
 *
 *         key       = abi.encode(address signer)   (exactly 32 bytes, top 12 bytes zero)
 *         signature = r (32) ++ s (32) ++ v (1)    (exactly 65 bytes)
 *
 *         The fixed 65-byte layout lives here and only here. The account never sees it, so
 *         this contract is the part that gets replaced when the scheme changes.
 *
 *         This is a classical scheme. It is NOT quantum resistant.
 */
contract EcdsaVerifier is ILuvVerifier {
    uint256 private constant _HALF_N = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    function verify(bytes calldata key, bytes32 hash, bytes calldata signature) external pure returns (bool) {
        if (key.length != 32 || signature.length != 65) return false;
        uint256 keyWord;
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            keyWord := calldataload(key.offset)
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        if (keyWord == 0 || keyWord >> 160 != 0) return false;
        if (uint256(s) > _HALF_N) return false;
        if (v != 27 && v != 28) return false;
        bytes32 ethHash = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", hash));
        address recovered = ecrecover(ethHash, v, r, s);
        return recovered != address(0) && recovered == address(uint160(keyWord));
    }
}
