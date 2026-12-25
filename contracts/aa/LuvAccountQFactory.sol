// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IEntryPoint} from "./AAInterfaces.sol";
import {ILuvVerifier} from "./ILuvVerifier.sol";
import {LuvAccountQ} from "./LuvAccountQ.sol";

/**
 * @title LuvAccountQFactory — counterfactual LuvAccountQ deployment
 * @notice createAccount(key, verifier, salt) puts an account at an address that anyone can
 *         compute beforehand with getAddress(key, verifier, salt). LUV can be sent to the
 *         address before the account exists.
 *
 * WHY A MINIMAL CLONE (EIP-1167) AND NOT A FULL CONTRACT PER ACCOUNT
 *   Each account is the standard 45-byte EIP-1167 runtime. It forwards every call to ONE
 *   implementation whose address is part of the clone's own bytecode. That address is not
 *   in storage, so there is nothing to overwrite: no implementation slot, no upgrade
 *   function, no admin. The code an account runs on day one is the code it runs forever.
 *   The alternative, deploying the whole LuvAccountQ per account, removes even the fixed
 *   forwarding hop but costs roughly twenty times the creation gas for every participant.
 *   Trade-off accepted: one fixed hop, which also means a plain 2,300-gas `transfer` of ETH
 *   to an account can run out of gas (send ETH with `call`).
 *
 *   The factory has no owner and keeps no power over an account. It deploys the clone and
 *   initializes it in the same call, so nobody can initialize it first with another key.
 *   The CREATE2 salt commits to key, verifier and the caller's salt, so a different key or
 *   verifier is a different address.
 */
contract LuvAccountQFactory {
    /// Timelock on every account's verifier change. Fixed for all accounts of this factory.
    uint64 public constant VERIFIER_DELAY = 2 days;

    LuvAccountQ public immutable accountImplementation;

    event AccountCreated(address indexed account, ILuvVerifier indexed verifier, bytes32 indexed keyHash, uint256 salt);

    error CreateFailed();

    constructor(IEntryPoint entryPoint) {
        accountImplementation = new LuvAccountQ(entryPoint, VERIFIER_DELAY);
    }

    /// Idempotent: returns the existing account if already deployed (ERC-4337 convention).
    function createAccount(bytes calldata key, ILuvVerifier verifier, uint256 salt)
        external
        returns (LuvAccountQ account)
    {
        address predicted = getAddress(key, verifier, salt);
        if (predicted.code.length > 0) {
            return LuvAccountQ(payable(predicted));
        }
        bytes memory code = _cloneCode();
        bytes32 s = _salt(key, verifier, salt);
        address deployed;
        assembly {
            deployed := create2(0, add(code, 32), mload(code), s)
        }
        if (deployed == address(0)) revert CreateFailed();
        account = LuvAccountQ(payable(deployed));
        account.initialize(verifier, key);
        emit AccountCreated(deployed, verifier, keccak256(key), salt);
    }

    /// Counterfactual address for (key, verifier, salt).
    function getAddress(bytes calldata key, ILuvVerifier verifier, uint256 salt) public view returns (address) {
        return address(
            uint160(
                uint256(
                    keccak256(
                        abi.encodePacked(bytes1(0xff), address(this), _salt(key, verifier, salt), keccak256(_cloneCode()))
                    )
                )
            )
        );
    }

    function _salt(bytes calldata key, ILuvVerifier verifier, uint256 salt) private pure returns (bytes32) {
        return keccak256(abi.encode(keccak256(key), verifier, salt));
    }

    /// EIP-1167 creation code: 10-byte constructor ++ 45-byte runtime with the implementation
    /// address embedded.
    function _cloneCode() private view returns (bytes memory) {
        return abi.encodePacked(
            hex"3d602d80600a3d3981f3363d3d373d3d3d363d73", address(accountImplementation), hex"5af43d82803e903d91602b57fd5bf3"
        );
    }
}
