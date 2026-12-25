// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TwTestQ} from "./TwTestQ.sol";
import {PackedUserOperation, IEntryPoint} from "../contracts/aa/AAInterfaces.sol";
import {ILuvVerifier} from "../contracts/aa/ILuvVerifier.sol";
import {EcdsaVerifier} from "../contracts/aa/EcdsaVerifier.sol";
import {HybridVerifier} from "../contracts/aa/HybridVerifier.sol";
import {LuvAccountQ} from "../contracts/aa/LuvAccountQ.sol";
import {LuvAccountQFactory} from "../contracts/aa/LuvAccountQFactory.sol";

/// Just enough EntryPoint for the account's deposit helpers and prefund.
contract MockEntryPoint {
    mapping(address => uint256) public balanceOf;

    function depositTo(address account) external payable {
        balanceOf[account] += msg.value;
    }

    function withdrawTo(address payable to, uint256 amount) external {
        balanceOf[msg.sender] -= amount;
        (bool ok,) = to.call{value: amount}("");
        require(ok);
    }

    receive() external payable {}
}

/// TEST ONLY. Not a signature scheme and not secure: anyone who knows the key can "sign".
/// It exists to prove that a 2,420-byte signature (the size of ML-DSA-44) flows through the
/// account and the hybrid verifier. Rule: signature = 2,420 bytes, every 32-byte word (and
/// the 20-byte tail) equal to keccak256(key, hash).
contract MockLongSigVerifier is ILuvVerifier {
    uint256 internal constant LEN = 2420;

    function verify(bytes calldata key, bytes32 hash, bytes calldata signature) external pure returns (bool) {
        if (signature.length != LEN) return false;
        bytes32 word = keccak256(abi.encodePacked(key, hash));
        for (uint256 i = 0; i < LEN; i += 32) {
            uint256 n = LEN - i < 32 ? LEN - i : 32;
            for (uint256 j = 0; j < n; j++) {
                if (signature[i + j] != word[j]) return false;
            }
        }
        return true;
    }
}

contract RevertingVerifier is ILuvVerifier {
    function verify(bytes calldata, bytes32, bytes calldata) external pure returns (bool) {
        revert("no");
    }
}

/// Returns 2 instead of a clean bool.
contract GarbageVerifier {
    fallback() external {
        assembly {
            mstore(0, 2)
            return(0, 32)
        }
    }
}

/// Returns 64 bytes whose first word is 1.
contract OversizeVerifier {
    fallback() external {
        assembly {
            mstore(0, 1)
            mstore(32, 1)
            return(0, 64)
        }
    }
}

contract Sink {
    uint256 public hits;

    function hit() external payable {
        hits++;
    }
}

contract LuvAccountQTest is TwTestQ {
    uint256 constant PK_A = 0xA11CE;
    uint256 constant PK_B = 0xB0B;
    uint64 constant DELAY = 2 days;

    MockEntryPoint ep;
    EcdsaVerifier ecdsa;
    MockLongSigVerifier longSig;
    HybridVerifier hybrid;
    LuvAccountQFactory factory;
    LuvAccountQ acct;
    address ownerA;
    address ownerB;
    Sink sink;

    function setUp() public {
        vm.warp(1_800_000_000);
        ep = new MockEntryPoint();
        ecdsa = new EcdsaVerifier();
        longSig = new MockLongSigVerifier();
        hybrid = new HybridVerifier(ecdsa, longSig);
        factory = new LuvAccountQFactory(IEntryPoint(address(ep)));
        ownerA = vm.addr(PK_A);
        ownerB = vm.addr(PK_B);
        acct = factory.createAccount(abi.encode(ownerA), ecdsa, 0);
        sink = new Sink();
    }

    // ───────────────────────── helpers ─────────────────────────

    function _ecdsaSig(uint256 pk, bytes32 hash) internal returns (bytes memory) {
        bytes32 ethHash = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", hash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, ethHash);
        return abi.encodePacked(r, s, v);
    }

    function _longSig(bytes memory key, bytes32 hash) internal pure returns (bytes memory sig) {
        bytes32 word = keccak256(abi.encodePacked(key, hash));
        sig = new bytes(2420);
        for (uint256 i = 0; i < 2420; i++) {
            sig[i] = word[i % 32];
        }
    }

    function _op(address sender, bytes memory sig) internal pure returns (PackedUserOperation memory op) {
        op.sender = sender;
        op.signature = sig;
    }

    function _validate(LuvAccountQ a, bytes32 hash, bytes memory sig) internal returns (uint256) {
        vm.prank(address(ep));
        return a.validateUserOp(_op(address(a), sig), hash, 0);
    }

    function _asSelf(LuvAccountQ a, bytes memory data) internal {
        vm.prank(address(ep));
        a.execute(address(a), 0, data);
    }

    // ───────────────────────── ECDSA-keyed account ─────────────────────────

    function test_ecdsa_validateUserOp_goodAndBad() public {
        bytes32 h = keccak256("op");
        assertEq(_validate(acct, h, _ecdsaSig(PK_A, h)), 0);
        assertEq(_validate(acct, h, _ecdsaSig(PK_B, h)), 1); // wrong key: 1, no revert
        assertEq(_validate(acct, keccak256("other"), _ecdsaSig(PK_A, h)), 1); // wrong hash
    }

    function test_validateUserOp_onlyEntryPoint() public {
        bytes32 h = keccak256("op");
        bytes memory sig = _ecdsaSig(PK_A, h);
        vm.expectRevert(LuvAccountQ.NotEntryPoint.selector);
        acct.validateUserOp(_op(address(acct), sig), h, 0);
    }

    function test_validateUserOp_paysPrefund() public {
        vm.deal(address(acct), 1 ether);
        bytes32 h = keccak256("op");
        bytes memory sig = _ecdsaSig(PK_A, h);
        vm.prank(address(ep));
        acct.validateUserOp(_op(address(acct), sig), h, 0.1 ether);
        assertEq(address(ep).balance, 0.1 ether);
        assertEq(address(acct).balance, 0.9 ether);
    }

    function test_erc1271_goodAndBad() public {
        bytes32 h = keccak256("msg");
        assertEq4(acct.isValidSignature(h, _ecdsaSig(PK_A, h)), 0x1626ba7e);
        assertEq4(acct.isValidSignature(h, _ecdsaSig(PK_B, h)), 0xffffffff);
    }

    function test_oddLengthSignatures_doNotRevert() public {
        bytes32 h = keccak256("op");
        bytes memory good = _ecdsaSig(PK_A, h);
        bytes memory s64 = new bytes(64);
        for (uint256 i = 0; i < 64; i++) s64[i] = good[i];
        bytes memory s66 = abi.encodePacked(good, bytes1(0x00));
        assertEq(_validate(acct, h, s64), 1);
        assertEq(_validate(acct, h, s66), 1);
        assertEq(_validate(acct, h, ""), 1);
        assertEq4(acct.isValidSignature(h, s64), 0xffffffff);
        assertEq4(acct.isValidSignature(h, s66), 0xffffffff);
    }

    function test_ecdsa_rejectsHighS() public {
        bytes32 h = keccak256("op");
        bytes32 ethHash = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", h));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(PK_A, ethHash);
        uint256 n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        bytes memory flipped = abi.encodePacked(r, bytes32(n - uint256(s)), v == 27 ? uint8(28) : uint8(27));
        assertEq(_validate(acct, h, flipped), 1);
    }

    function test_ecdsaVerifier_rejectsMalformedKey() public {
        bytes32 h = keccak256("op");
        bytes memory sig = _ecdsaSig(PK_A, h);
        assertTrue(ecdsa.verify(abi.encode(ownerA), h, sig));
        assertFalse(ecdsa.verify(abi.encodePacked(ownerA), h, sig)); // 20 bytes, not 32
        assertFalse(ecdsa.verify(abi.encode(uint256(uint160(ownerA)) | (1 << 200)), h, sig)); // dirty top bytes
        assertFalse(ecdsa.verify(abi.encode(address(0)), h, sig));
    }

    // ───────────────────────── execution ─────────────────────────

    function test_execute_onlyEntryPointOrSelf() public {
        vm.deal(address(acct), 1 ether);
        vm.prank(ownerA); // the key holder has no direct path
        vm.expectRevert(LuvAccountQ.NotEntryPointOrSelf.selector);
        acct.execute(address(sink), 0, abi.encodeCall(Sink.hit, ()));

        vm.prank(address(ep));
        acct.execute(address(sink), 0.25 ether, abi.encodeCall(Sink.hit, ()));
        assertEq(sink.hits(), 1);
        assertEq(address(sink).balance, 0.25 ether);
    }

    function test_executeBatch() public {
        address[] memory t = new address[](2);
        uint256[] memory v = new uint256[](2);
        bytes[] memory d = new bytes[](2);
        t[0] = t[1] = address(sink);
        d[0] = d[1] = abi.encodeCall(Sink.hit, ());
        vm.prank(address(ep));
        acct.executeBatch(t, v, d);
        assertEq(sink.hits(), 2);

        uint256[] memory bad = new uint256[](1);
        vm.prank(address(ep));
        vm.expectRevert(LuvAccountQ.LengthMismatch.selector);
        acct.executeBatch(t, bad, d);

        vm.prank(ownerA);
        vm.expectRevert(LuvAccountQ.NotEntryPointOrSelf.selector);
        acct.executeBatch(t, v, d);
    }

    function test_deposit_helpers() public {
        vm.deal(address(this), 1 ether);
        acct.addDeposit{value: 0.5 ether}();
        assertEq(acct.getDeposit(), 0.5 ether);

        vm.prank(ownerA);
        vm.expectRevert(LuvAccountQ.NotSelf.selector);
        acct.withdrawDepositTo(payable(ownerA), 0.1 ether);

        _asSelf(acct, abi.encodeCall(LuvAccountQ.withdrawDepositTo, (payable(ownerB), 0.2 ether)));
        assertEq(acct.getDeposit(), 0.3 ether);
        assertEq(ownerB.balance, 0.2 ether);
    }

    function test_receivesEthAndNftHooks() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(acct).call{value: 1 ether}("");
        assertTrue(ok);
        assertEq(address(acct).balance, 1 ether);
        assertEq4(acct.onERC721Received(address(0), address(0), 0, ""), 0x150b7a02);
        assertEq4(acct.onERC1155Received(address(0), address(0), 0, 0, ""), 0xf23a6e61);
    }

    // ───────────────────────── changing the scheme ─────────────────────────

    function test_migration_fullPath() public {
        vm.deal(address(acct), 3 ether);
        address addrBefore = address(acct);
        bytes32 h = keccak256("op");
        bytes memory keyB = abi.encode(ownerB);

        _asSelf(acct, abi.encodeCall(LuvAccountQ.proposeVerifier, (ecdsa, keyB)));
        (ILuvVerifier pv, bytes memory pk, uint64 readyAt) = acct.pendingVerifier();
        assertEq(address(pv), address(ecdsa));
        assertEq32(keccak256(pk), keccak256(keyB));
        assertEq(uint256(readyAt), block.timestamp + DELAY);

        // during the delay the old key still rules and the new one does not
        assertEq(_validate(acct, h, _ecdsaSig(PK_A, h)), 0);
        assertEq(_validate(acct, h, _ecdsaSig(PK_B, h)), 1);

        vmq.expectRevert(abi.encodeWithSelector(LuvAccountQ.NotReady.selector, readyAt));
        acct.activateVerifier();
        vm.warp(uint256(readyAt) - 1);
        vmq.expectRevert(abi.encodeWithSelector(LuvAccountQ.NotReady.selector, readyAt));
        acct.activateVerifier();

        vm.warp(readyAt);
        vm.prank(address(0xCAFE)); // anyone
        acct.activateVerifier();

        assertEq(_validate(acct, h, _ecdsaSig(PK_A, h)), 1); // old key rejected
        assertEq(_validate(acct, h, _ecdsaSig(PK_B, h)), 0); // new key accepted
        assertEq4(acct.isValidSignature(h, _ecdsaSig(PK_A, h)), 0xffffffff);
        assertEq4(acct.isValidSignature(h, _ecdsaSig(PK_B, h)), 0x1626ba7e);
        assertEq(address(acct), addrBefore);
        assertEq(address(acct).balance, 3 ether);
        assertEq32(keccak256(acct.key()), keccak256(keyB));

        (,, uint64 cleared) = acct.pendingVerifier();
        assertEq(uint256(cleared), 0);
        vm.expectRevert(LuvAccountQ.NothingPending.selector);
        acct.activateVerifier();
    }

    function test_migration_ecdsaToHybrid_sameAddress() public {
        vm.deal(address(acct), 1 ether);
        bytes memory pqKey = abi.encodePacked(keccak256("pq public key"));
        bytes memory hKey = abi.encode(abi.encode(ownerA), pqKey);
        _asSelf(acct, abi.encodeCall(LuvAccountQ.proposeVerifier, (hybrid, hKey)));
        vm.warp(block.timestamp + DELAY);
        acct.activateVerifier();

        bytes32 h = keccak256("op");
        bytes memory classical = _ecdsaSig(PK_A, h);
        assertEq(_validate(acct, h, classical), 1); // classical alone no longer enough
        assertEq(_validate(acct, h, abi.encode(classical, _longSig(pqKey, h))), 0);
        assertEq(address(acct).balance, 1 ether);
    }

    function test_cancel_clearsPending() public {
        _asSelf(acct, abi.encodeCall(LuvAccountQ.proposeVerifier, (ecdsa, abi.encode(ownerB))));
        _asSelf(acct, abi.encodeCall(LuvAccountQ.cancelVerifierChange, ()));
        (ILuvVerifier pv, bytes memory pk, uint64 readyAt) = acct.pendingVerifier();
        assertEq(address(pv), address(0));
        assertEq(pk.length, 0);
        assertEq(uint256(readyAt), 0);

        vm.warp(block.timestamp + DELAY + 1);
        vm.expectRevert(LuvAccountQ.NothingPending.selector);
        acct.activateVerifier();

        bytes32 h = keccak256("op");
        assertEq(_validate(acct, h, _ecdsaSig(PK_A, h)), 0); // key unchanged
    }

    function test_repropose_restartsClock() public {
        _asSelf(acct, abi.encodeCall(LuvAccountQ.proposeVerifier, (ecdsa, abi.encode(ownerB))));
        vm.warp(block.timestamp + DELAY - 1);
        _asSelf(acct, abi.encodeCall(LuvAccountQ.proposeVerifier, (ecdsa, abi.encode(address(0xBEEF)))));
        vm.warp(block.timestamp + 1);
        vm.expectRevert(); // NotReady: the first proposal's time no longer counts
        acct.activateVerifier();
    }

    function test_onlySelf_proposeAndCancel() public {
        bytes memory keyB = abi.encode(ownerB);
        vm.prank(ownerA);
        vm.expectRevert(LuvAccountQ.NotSelf.selector);
        acct.proposeVerifier(ecdsa, keyB);

        vm.prank(address(ep)); // not even the EntryPoint directly: it must go through execute
        vm.expectRevert(LuvAccountQ.NotSelf.selector);
        acct.proposeVerifier(ecdsa, keyB);

        vm.prank(address(factory));
        vm.expectRevert(LuvAccountQ.NotSelf.selector);
        acct.proposeVerifier(ecdsa, keyB);

        _asSelf(acct, abi.encodeCall(LuvAccountQ.proposeVerifier, (ecdsa, keyB)));
        vm.prank(ownerA);
        vm.expectRevert(LuvAccountQ.NotSelf.selector);
        acct.cancelVerifierChange();
        vm.prank(address(ep));
        vm.expectRevert(LuvAccountQ.NotSelf.selector);
        acct.cancelVerifierChange();
    }

    function test_propose_rejectsNonContractAndEmptyKey() public {
        vm.prank(address(acct));
        vm.expectRevert(LuvAccountQ.BadVerifier.selector);
        acct.proposeVerifier(ILuvVerifier(address(0xDEAD)), abi.encode(ownerB));

        vm.prank(address(acct));
        vm.expectRevert(LuvAccountQ.EmptyKey.selector);
        acct.proposeVerifier(ecdsa, "");
    }

    // ───────────────────────── hybrid ─────────────────────────

    function test_hybrid_requiresBoth_andCarries2420Bytes() public {
        bytes memory pqKey = abi.encodePacked(keccak256("pq public key"));
        bytes memory hKey = abi.encode(abi.encode(ownerA), pqKey);
        LuvAccountQ h = factory.createAccount(hKey, hybrid, 7);

        bytes32 hash = keccak256("op");
        bytes memory sigA = _ecdsaSig(PK_A, hash);
        bytes memory sigB = _longSig(pqKey, hash);
        assertEq(sigB.length, 2420);

        assertEq(_validate(h, hash, abi.encode(sigA, sigB)), 0);
        assertEq4(h.isValidSignature(hash, abi.encode(sigA, sigB)), 0x1626ba7e);

        bytes memory badB = _longSig(pqKey, keccak256("other"));
        assertEq(_validate(h, hash, abi.encode(sigA, badB)), 1); // classical only
        assertEq(_validate(h, hash, abi.encode(_ecdsaSig(PK_B, hash), sigB)), 1); // long only
        assertEq(_validate(h, hash, abi.encode(sigA, "")), 1);
        assertEq(_validate(h, hash, sigA), 1); // not abi-encoded as a pair: decode reverts inside, 1 outside
        assertEq(_validate(h, hash, sigB), 1);
        assertEq(_validate(h, hash, ""), 1);
    }

    function test_hybrid_constructorChecks() public {
        vm.expectRevert(HybridVerifier.BadVerifier.selector);
        new HybridVerifier(ecdsa, ILuvVerifier(address(0xDEAD)));
        vm.expectRevert(HybridVerifier.BadVerifier.selector);
        new HybridVerifier(ecdsa, ecdsa);
    }

    // ───────────────────────── factory ─────────────────────────

    function test_factory_counterfactualAndIdempotent() public {
        bytes memory k = abi.encode(ownerB);
        address predicted = factory.getAddress(k, ecdsa, 42);
        assertEq(predicted.code.length, 0);

        vm.deal(predicted, 1 ether); // funds can arrive before the account exists
        LuvAccountQ a = factory.createAccount(k, ecdsa, 42);
        assertEq(address(a), predicted);
        assertEq(predicted.balance, 1 ether);
        assertEq(address(a.verifier()), address(ecdsa));
        assertEq32(keccak256(a.key()), keccak256(k));
        assertEq(uint256(a.verifierDelay()), DELAY);
        assertEq(address(a.entryPoint()), address(ep));

        LuvAccountQ again = factory.createAccount(k, ecdsa, 42); // no revert
        assertEq(address(again), predicted);
    }

    function test_factory_addressDependsOnKeyVerifierSalt() public {
        bytes memory k = abi.encode(ownerB);
        address base = factory.getAddress(k, ecdsa, 1);
        assertTrue(base != factory.getAddress(abi.encode(ownerA), ecdsa, 1));
        assertTrue(base != factory.getAddress(k, longSig, 1));
        assertTrue(base != factory.getAddress(k, ecdsa, 2));
    }

    function test_cloneIsTheFixed45ByteRuntime() public {
        bytes memory expected = abi.encodePacked(
            hex"363d3d373d3d3d363d73", address(factory.accountImplementation()), hex"5af43d82803e903d91602b57fd5bf3"
        );
        assertEq32(keccak256(address(acct).code), keccak256(expected));
        assertEq(address(acct).code.length, 45);
    }

    function test_factory_rejectsNonContractVerifier() public {
        vm.expectRevert(LuvAccountQ.BadVerifier.selector);
        factory.createAccount(abi.encode(ownerA), ILuvVerifier(address(0xDEAD)), 0);
    }

    function test_initialize_onceOnly_andImplementationLocked() public {
        LuvAccountQ impl = factory.accountImplementation();
        vm.expectRevert(LuvAccountQ.AlreadyInitialized.selector);
        impl.initialize(ecdsa, abi.encode(ownerA));

        vm.expectRevert(LuvAccountQ.AlreadyInitialized.selector);
        acct.initialize(ecdsa, abi.encode(ownerB));

        // the implementation has no verifier: nothing can be signed for it
        bytes32 h = keccak256("op");
        assertEq(_validate(impl, h, _ecdsaSig(PK_A, h)), 1);
    }

    function test_implementation_delayFloor() public {
        vm.expectRevert(LuvAccountQ.DelayTooShort.selector);
        new LuvAccountQ(IEntryPoint(address(ep)), 0);
        vm.expectRevert(LuvAccountQ.DelayTooShort.selector);
        new LuvAccountQ(IEntryPoint(address(ep)), 1 days - 1);
    }

    // ───────────────────────── hostile verifiers ─────────────────────────

    function _acctWith(address v) internal returns (LuvAccountQ) {
        return factory.createAccount(abi.encode(ownerA), ILuvVerifier(v), 99);
    }

    function test_revertingVerifier_failsNotReverts() public {
        LuvAccountQ a = _acctWith(address(new RevertingVerifier()));
        bytes32 h = keccak256("op");
        assertEq(_validate(a, h, _ecdsaSig(PK_A, h)), 1);
        assertEq4(a.isValidSignature(h, _ecdsaSig(PK_A, h)), 0xffffffff);
    }

    function test_garbageAndOversizeReturn_fail() public {
        bytes32 h = keccak256("op");
        LuvAccountQ g = _acctWith(address(new GarbageVerifier()));
        assertEq(_validate(g, h, _ecdsaSig(PK_A, h)), 1);
        LuvAccountQ o = _acctWith(address(new OversizeVerifier()));
        assertEq(_validate(o, h, _ecdsaSig(PK_A, h)), 1);
    }

    function test_nonContractVerifier_failsNotReverts() public {
        // initialize and propose refuse an address with no code, so strip the code afterwards
        vmq.etch(address(ecdsa), "");
        assertEq(address(ecdsa).code.length, 0);
        bytes32 h = keccak256("op");
        assertEq(_validate(acct, h, _ecdsaSig(PK_A, h)), 1);
        assertEq4(acct.isValidSignature(h, _ecdsaSig(PK_A, h)), 0xffffffff);
    }

    // ───────────────────────── fuzz ─────────────────────────

    function testFuzz_randomSignature_neverReverts_ecdsa(bytes32 hash, bytes calldata sig) public {
        assertEq(_validate(acct, hash, sig), 1);
        assertEq4(acct.isValidSignature(hash, sig), 0xffffffff);
    }

    function testFuzz_randomSignature_neverReverts_hybrid(bytes32 hash, bytes calldata sig) public {
        bytes memory hKey = abi.encode(abi.encode(ownerA), abi.encodePacked(keccak256("pq public key")));
        LuvAccountQ h = factory.createAccount(hKey, hybrid, 7);
        assertEq(_validate(h, hash, sig), 1);
        assertEq4(h.isValidSignature(hash, sig), 0xffffffff);
    }

    function testFuzz_randomSignature_neverReverts_hybridWellFormed(bytes32 hash, bytes calldata a, bytes calldata b)
        public
    {
        bytes memory hKey = abi.encode(abi.encode(ownerA), abi.encodePacked(keccak256("pq public key")));
        LuvAccountQ h = factory.createAccount(hKey, hybrid, 7);
        assertEq(_validate(h, hash, abi.encode(a, b)), 1);
    }

    function testFuzz_randomKey_neverReverts(bytes calldata rawKey, bytes32 hash, bytes calldata sig) public {
        if (rawKey.length == 0) return;
        LuvAccountQ e = factory.createAccount(rawKey, ecdsa, 1);
        LuvAccountQ h = factory.createAccount(rawKey, hybrid, 1);
        _validate(e, hash, sig); // must not revert; a random key may not be asserted invalid
        _validate(h, hash, sig);
    }
}
