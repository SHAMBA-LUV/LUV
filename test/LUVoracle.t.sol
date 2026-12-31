// SPDX-License-Identifier: GPL-3.0-or-later
pragma solidity ^0.8.24;

import {TwTest} from "./TwTest.sol";
import {LUVoracle, IV2Pair} from "../contracts/LUVoracle.sol";

contract FakePair {
    address public token0; uint112 r0; uint112 r1; uint256 public price0CumulativeLast = 7; uint256 public price1CumulativeLast = 9;
    constructor(address t0, uint112 a, uint112 b) { token0 = t0; r0 = a; r1 = b; }
    function getReserves() external view returns (uint112, uint112, uint32) { return (r0, r1, 1234); }
    function set(uint112 a, uint112 b) external { r0 = a; r1 = b; }
}
contract FakeFactory {
    mapping(address => mapping(address => address)) public getPair;
    function set(address a, address b, address p) external { getPair[a][b] = p; getPair[b][a] = p; }
}
contract Six { function decimals() external pure returns (uint8) { return 6; } }
/// A token that can take a fee on the way in and add reflections to a holder.
contract FakeLuv {
    mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
    uint256 public totalSupply; uint256 public feeBps; address public bonusTo; uint256 public bonus;
    function mint(address to, uint256 a) external { balanceOf[to] += a; totalSupply += a; }
    function approve(address s, uint256 a) external returns (bool) { allowance[msg.sender][s] = a; return true; }
    function setFee(uint256 b) external { feeBps = b; }
    function reflectDuringTransfer(address to, uint256 a) external { bonusTo = to; bonus = a; }
    function transfer(address to, uint256 a) external returns (bool) { _move(msg.sender, to, a); return true; }
    function transferFrom(address f, address to, uint256 a) external returns (bool) { allowance[f][msg.sender] -= a; _move(f, to, a); return true; }
    function _move(address f, address to, uint256 a) private {
        if (bonus != 0) { balanceOf[bonusTo] += bonus; totalSupply += bonus; bonus = 0; }
        balanceOf[f] -= a; uint256 fee = a * feeBps / 10000; balanceOf[to] += a - fee; totalSupply -= fee;
    }
}
contract GoodVerifier { function verify(bytes32, bytes calldata s) external pure returns (bool) { return s.length == 3; } }
contract Stranger { function trySend(LUVoracle o) external { o.send(address(this), 1); } }

contract LUVoracleTest is TwTest {
    address constant WETH = address(0x2222);
    FakeFactory f; FakeLuv luv; LUVoracle o; address usdc; FakePair pair;

    function _make(address verifier) internal returns (LUVoracle) {
        address[] memory q = new address[](2); q[0] = WETH; q[1] = usdc;
        return new LUVoracle(address(luv), address(f), q, verifier);
    }
    function setUp() public {
        f = new FakeFactory(); usdc = address(new Six()); luv = new FakeLuv();
        pair = new FakePair(address(luv), 1_000_000e18, 10e18);
        f.set(address(luv), WETH, address(pair));
        f.set(WETH, usdc, address(new FakePair(usdc, 300_000e6, 100e18)));
        o = _make(address(0));
        luv.mint(address(this), 1000e18); luv.approve(address(o), type(uint256).max);
    }

    function test_pairs_lists_only_what_exists() public view {
        LUVoracle.Reading[] memory r = o.pairs();
        assertEq(r.length, 1); assertEq(r[0].quote, WETH);
        assertEq(uint256(r[0].reserveLuv), 1_000_000e18); assertEq(uint256(r[0].reserveQuote), 10e18);
        assertEq(uint256(r[0].quoteDecimals), 18); assertEq(uint256(r[0].lastTrade), 1234); assertEq(r[0].luvCumulative, 7);
    }
    function test_a_pair_made_later_appears() public {
        f.set(address(luv), usdc, address(new FakePair(usdc, 5e6, 2e18)));
        LUVoracle.Reading[] memory r = o.pairs();
        assertEq(r.length, 2); assertEq(uint256(r[1].reserveLuv), 2e18); assertEq(uint256(r[1].reserveQuote), 5e6);
        assertEq(uint256(r[1].quoteDecimals), 6); assertEq(r[1].luvCumulative, 9);
    }
    function test_price_is_the_exact_ratio() public view {
        (uint256 n, uint256 d) = o.price(WETH);
        assertEq(n, 10e18); assertEq(d, 1_000_000e18);
        assertEq(o.mid(WETH, 1e18), 1e13);
        (n, d) = o.priceVia(usdc);
        assertEq(1e18 * n / d, 30_000);
    }
    function test_pool_quotes_match_the_v2_formula() public view {
        assertEq(o.poolSell(WETH, 1000e18), (uint256(1000e18) * 997 * 10e18) / (uint256(1_000_000e18) * 1000 + uint256(1000e18) * 997));
        assertEq(o.poolBuy(WETH, 1000e18), (uint256(10e18) * 1000e18 * 1000) / ((uint256(1_000_000e18) - 1000e18) * 997) + 1);
    }
    function test_deposit_counts_what_arrived() public {
        assertEq(o.deposit(100e18), 100e18);
        assertEq(uint256(o.principal()), 100e18); assertEq(o.reflection(), 0);
        luv.setFee(500);                                             // the token keeps 5% on the way in
        assertEq(o.deposit(100e18), 95e18);
        assertEq(uint256(o.principal()), 195e18); assertEq(o.held(), 195e18);
    }
    function test_reflection_landing_mid_deposit_is_not_principal() public {
        luv.reflectDuringTransfer(address(o), 7e18);                 // the balance rises by more than was sent
        assertEq(o.deposit(100e18), 100e18);
        assertEq(uint256(o.principal()), 100e18); assertEq(o.reflection(), 7e18);
    }
    function test_reflection_is_held_minus_principal() public {
        o.deposit(100e18); luv.mint(address(o), 3e18);               // reflections arrive
        assertEq(o.held(), 103e18); assertEq(o.reflection(), 3e18);
        LUVoracle.Stamp memory s = o.stamp();
        assertEq(s.held, 103e18); assertEq(s.principal, 100e18); assertEq(s.reflection, 3e18);
        assertEq(s.blockNumber, block.number); assertEq(s.timestamp, block.timestamp); assertEq(s.chainId, block.chainid);
        assertEq(uint256(s.reserveLuv), 1_000_000e18);
    }
    function test_send_moves_only_your_own_principal() public {
        o.deposit(100e18); luv.mint(address(o), 3e18);
        Stranger s = new Stranger();
        try s.trySend(o) { assertTrue(false); } catch (bytes memory e) { assertTrue(bytes4(e) == LUVoracle.TooMuch.selector); }   // nothing of theirs is here
        o.send(address(0xBEEF), 40e18);
        assertEq(luv.balanceOf(address(0xBEEF)), 40e18); assertEq(uint256(o.principal()), 60e18); assertEq(o.principalOf(address(this)), 60e18);
        assertEq(o.reflection(), 3e18);                              // the reflection stays, measured
        try o.send(address(0xBEEF), 61e18) { assertTrue(false); } catch (bytes memory e) { assertTrue(bytes4(e) == LUVoracle.TooMuch.selector); }
        o.send(address(0xBEEF), 60e18);
        assertEq(uint256(o.principal()), 0); assertEq(o.held(), 3e18); assertEq(o.reflection(), 3e18);
    }
    function test_measure_chains_proofs() public {
        o.deposit(100e18);
        (bytes32 want, bytes32 wantDigest,) = o.proofNow();
        (bytes32 p1, bytes32 d1) = o.measure();
        assertTrue(p1 == want); assertTrue(d1 == wantDigest); assertTrue(o.head() == p1); assertEq(uint256(o.count()), 1);
        bytes memory m = abi.encode(bytes32(0), block.chainid, address(o), block.number, block.timestamp, uint256(100e18), uint256(100e18), uint112(1_000_000e18), uint112(10e18), uint64(1));
        assertTrue(p1 == keccak256(m)); assertTrue(d1 == sha256(m));
        pair.set(900_000e18, 11e18);
        (bytes32 p2,) = o.measure();
        assertTrue(p2 != p1); assertEq(uint256(o.count()), 2); assertEq(uint256(o.lastBlock()), block.number);
    }
    function test_qsig_records_and_checks() public {
        assertFalse(o.qsig(bytes32(uint256(1)), bytes32(uint256(2)), hex"aabb"));      // no verifier: recorded, not checked
        LUVoracle v = _make(address(new GoodVerifier()));
        assertTrue(v.qsig(bytes32(uint256(1)), bytes32(uint256(2)), hex"aabbcc"));
        try v.qsig(bytes32(uint256(1)), bytes32(uint256(2)), hex"aabb") { assertTrue(false); } catch (bytes memory e) { assertTrue(bytes4(e) == LUVoracle.BadSignature.selector); }
    }
    function test_live_reads_the_real_pair() public {
        if (block.chainid != 1) return;
        address[] memory q = new address[](3);
        q[0] = 0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2; q[1] = 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48; q[2] = 0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599;
        LUVoracle live = new LUVoracle(0x2711111111683B8708cb9a48cBf36a51315F8254, 0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f, q, address(0));
        LUVoracle.Reading[] memory r = live.pairs();
        assertEq(r.length, 1); assertEq(r[0].pair, 0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31);
        (uint112 a, uint112 b,) = IV2Pair(r[0].pair).getReserves();
        assertEq(uint256(r[0].reserveLuv), uint256(a)); assertEq(uint256(r[0].reserveQuote), uint256(b));
        (uint256 n, uint256 d) = live.priceVia(q[1]); assertGt(n, 0); assertGt(d, 0);
        LUVoracle.Stamp memory s = live.stamp(); assertEq(uint256(s.reserveLuv), uint256(a)); assertGt(s.supply, 0);
        (bytes32 p,) = live.measure(); assertTrue(p != bytes32(0));
    }
}
