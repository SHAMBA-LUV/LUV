// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IAccount, IEntryPoint, PackedUserOperation} from "./AAInterfaces.sol";
import {ILuvVerifier} from "./ILuvVerifier.sol";

/**
 * @title LuvAccountQ — ERC-4337 smart account with a replaceable signature scheme
 * @notice The account holds a verifier address and an opaque public key. Every signature it
 *         judges (a UserOperation, an ERC-1271 query) is `bytes` of any length, handed to the
 *         verifier. The scheme changes by pointing the account at another verifier behind a
 *         timelock: the account address and everything it holds stay where they are.
 *
 * WHAT IS NOT HERE, ON PURPOSE
 *   - No upgrade. There is no function that changes this account's code. Accounts are
 *     EIP-1167 minimal clones of one implementation whose address is baked into the clone's
 *     bytecode (see LuvAccountQFactory). This source contains no code-forwarding opcode and
 *     no implementation slot.
 *   - No owner address and no admin. Nobody but the account itself (through a validly signed
 *     UserOperation) can move assets, propose a verifier or cancel a proposal. The factory
 *     and the deployer have no power over an account after it is initialized.
 *   - No direct-call path for a key holder. `execute` is EntryPoint-or-self only: once the
 *     key may be post-quantum there is no "owner address" to compare msg.sender with, and a
 *     side door that only classical keys could use would be a second auth root.
 *   - No signature length check. Lengths belong to the verifier.
 *
 * CHANGING THE SCHEME
 *   1. proposeVerifier(next, nextKey)  — the account itself, i.e. a signed UserOperation
 *      whose callData is execute(address(this), 0, proposeVerifier(...)). Starts the clock.
 *   2. wait `verifierDelay` seconds (fixed for the life of the account). The current key
 *      keeps working; cancelVerifierChange() (self only) drops the proposal.
 *   3. activateVerifier()  — anyone. Swaps verifier and key. The old key stops working.
 *
 * WHAT THE TIMELOCK DOES AND DOES NOT DO
 *   It makes every scheme change visible on-chain for `verifierDelay` before it takes effect.
 *   It does not protect against a stolen key: whoever can sign can move the assets directly,
 *   and can cancel the holder's own proposal. And it does not check that the new key works:
 *   a wrong `nextKey` that is activated locks the account for good. Check the pending key
 *   hash during the delay; cancel if it is wrong.
 */
contract LuvAccountQ is IAccount {
    /// Shortest delay an implementation may be built with. The delay is never zero.
    uint64 public constant MIN_VERIFIER_DELAY = 1 days;

    bytes4 private constant _ERC1271_OK = 0x1626ba7e;
    bytes4 private constant _ERC1271_BAD = 0xffffffff;

    IEntryPoint public immutable entryPoint;
    /// Seconds between proposeVerifier and the earliest activateVerifier. Immutable: it is
    /// part of the implementation's bytecode, so no account can shorten its own timelock.
    uint64 public immutable verifierDelay;

    struct PendingVerifier {
        ILuvVerifier verifier;
        bytes key;
        uint64 readyAt; // 0 = nothing pending
    }

    bool private _initialized;
    ILuvVerifier public verifier;
    bytes public key;
    PendingVerifier public pendingVerifier;

    event LuvAccountQInitialized(ILuvVerifier indexed verifier, bytes32 indexed keyHash);
    event VerifierProposed(ILuvVerifier indexed next, bytes32 indexed nextKeyHash, uint64 readyAt);
    event VerifierActivated(ILuvVerifier indexed verifier, bytes32 indexed keyHash);
    event VerifierChangeCancelled(ILuvVerifier indexed next, bytes32 indexed nextKeyHash);
    event Executed(address indexed target, uint256 value, bytes data);

    error NotEntryPoint();
    error NotEntryPointOrSelf();
    error NotSelf();
    error AlreadyInitialized();
    error ZeroAddress();
    error BadVerifier();
    error EmptyKey();
    error DelayTooShort();
    error NothingPending();
    error NotReady(uint64 readyAt);
    error LengthMismatch();
    error CallFailed(bytes result);

    modifier onlyEntryPointOrSelf() {
        if (msg.sender != address(entryPoint) && msg.sender != address(this)) revert NotEntryPointOrSelf();
        _;
    }

    /// The account acting on itself: a signed UserOperation -> execute -> this function.
    modifier onlySelf() {
        if (msg.sender != address(this)) revert NotSelf();
        _;
    }

    constructor(IEntryPoint entryPoint_, uint64 verifierDelay_) {
        if (address(entryPoint_) == address(0)) revert ZeroAddress();
        if (verifierDelay_ < MIN_VERIFIER_DELAY) revert DelayTooShort();
        entryPoint = entryPoint_;
        verifierDelay = verifierDelay_;
        _initialized = true; // the implementation itself can never be initialized or used
    }

    /// Runs once per clone, in the same transaction that creates it (the factory does both).
    function initialize(ILuvVerifier verifier_, bytes calldata key_) external {
        if (_initialized) revert AlreadyInitialized();
        _checkVerifier(verifier_, key_);
        _initialized = true;
        verifier = verifier_;
        key = key_;
        emit LuvAccountQInitialized(verifier_, keccak256(key_));
    }

    // ───────────────────────── ERC-4337 ─────────────────────────

    function validateUserOp(PackedUserOperation calldata userOp, bytes32 userOpHash, uint256 missingAccountFunds)
        external
        returns (uint256 validationData)
    {
        if (msg.sender != address(entryPoint)) revert NotEntryPoint();
        validationData = _isValid(userOpHash, userOp.signature) ? 0 : 1;
        if (missingAccountFunds != 0) {
            (bool ok,) = msg.sender.call{value: missingAccountFunds}("");
            (ok); // EntryPoint checks its own balance; a failed prefund fails there
        }
    }

    // ───────────────────────── execution ─────────────────────────

    function execute(address target, uint256 value, bytes calldata data) external onlyEntryPointOrSelf {
        _call(target, value, data);
    }

    function executeBatch(address[] calldata targets, uint256[] calldata values, bytes[] calldata datas)
        external
        onlyEntryPointOrSelf
    {
        if (targets.length != values.length || targets.length != datas.length) revert LengthMismatch();
        for (uint256 i = 0; i < targets.length; i++) {
            _call(targets[i], values[i], datas[i]);
        }
    }

    function _call(address target, uint256 value, bytes calldata data) private {
        (bool ok, bytes memory result) = target.call{value: value}(data);
        if (!ok) revert CallFailed(result);
        emit Executed(target, value, data);
    }

    // ───────────────────────── signatures (single auth root) ─────────────────────────

    /// The ONLY place a signature is judged. Asks the current verifier; anything other than
    /// a clean 32-byte `true` (a revert, no code at the address, garbage, an oversized
    /// return) counts as false, so validation fails instead of reverting. Only the first
    /// 32 bytes of return data are ever copied.
    function _isValid(bytes32 hash, bytes calldata sig) internal view returns (bool) {
        bytes memory callData = abi.encodeCall(ILuvVerifier.verify, (key, hash, sig));
        address v = address(verifier);
        bool ok;
        uint256 out;
        assembly {
            mstore(0, 0)
            ok := staticcall(gas(), v, add(callData, 32), mload(callData), 0, 32)
            ok := and(ok, eq(returndatasize(), 32))
            out := mload(0)
        }
        return ok && out == 1;
    }

    /// ERC-1271. `sig` is whatever the current verifier expects, of any length.
    /// Note: `hash` is passed to the verifier as given. Two accounts that share one key
    /// accept each other's ERC-1271 signatures, as with LuvAccount; dapps that care must
    /// put the account address in what they ask to be signed (EIP-712 domains do).
    function isValidSignature(bytes32 hash, bytes calldata sig) external view returns (bytes4) {
        return _isValid(hash, sig) ? _ERC1271_OK : _ERC1271_BAD;
    }

    // ───────────────────────── changing the scheme ─────────────────────────

    /// Start (or restart) the clock on a new verifier and key. Replaces any pending proposal.
    function proposeVerifier(ILuvVerifier next, bytes calldata nextKey) external onlySelf {
        _checkVerifier(next, nextKey);
        uint64 readyAt = uint64(block.timestamp) + verifierDelay;
        pendingVerifier = PendingVerifier({verifier: next, key: nextKey, readyAt: readyAt});
        emit VerifierProposed(next, keccak256(nextKey), readyAt);
    }

    /// Anyone may finish a proposal once its time has come: the decision was already made,
    /// and signed for, at proposeVerifier.
    function activateVerifier() external {
        PendingVerifier storage p = pendingVerifier;
        uint64 readyAt = p.readyAt;
        if (readyAt == 0) revert NothingPending();
        if (block.timestamp < readyAt) revert NotReady(readyAt);
        ILuvVerifier next = p.verifier;
        bytes memory nextKey = p.key;
        delete pendingVerifier;
        verifier = next;
        key = nextKey;
        emit VerifierActivated(next, keccak256(nextKey));
    }

    function cancelVerifierChange() external onlySelf {
        PendingVerifier storage p = pendingVerifier;
        if (p.readyAt == 0) revert NothingPending();
        emit VerifierChangeCancelled(p.verifier, keccak256(p.key));
        delete pendingVerifier;
    }

    function _checkVerifier(ILuvVerifier v, bytes calldata k) private view {
        if (address(v).code.length == 0) revert BadVerifier();
        if (k.length == 0) revert EmptyKey();
    }

    // ───────────────────────── EntryPoint gas deposit ─────────────────────────

    function getDeposit() external view returns (uint256) {
        return entryPoint.balanceOf(address(this));
    }

    function addDeposit() external payable {
        entryPoint.depositTo{value: msg.value}(address(this));
    }

    function withdrawDepositTo(address payable to, uint256 amount) external onlySelf {
        entryPoint.withdrawTo(to, amount);
    }

    // ───────────────────────── receivers ─────────────────────────

    receive() external payable {}

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    function onERC1155Received(address, address, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC1155Received.selector;
    }

    function onERC1155BatchReceived(address, address, uint256[] calldata, uint256[] calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        return this.onERC1155BatchReceived.selector;
    }
}
