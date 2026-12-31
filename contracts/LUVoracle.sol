// SPDX-License-Identifier: GPL-3.0-or-later
pragma solidity ^0.8.24;

// LUVoracle: reads LUV's pairs, holds LUV as principal and reflection, chains proofs.
// Every function and number is explained in docs/contracts/LUVoracle.md.

interface IV2Factory { function getPair(address, address) external view returns (address); }
interface IV2Pair {
    function token0() external view returns (address);
    function getReserves() external view returns (uint112, uint112, uint32);
    function price0CumulativeLast() external view returns (uint256);
    function price1CumulativeLast() external view returns (uint256);
}
interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function totalSupply() external view returns (uint256);
}
interface IQsigVerifier { function verify(bytes32 digest, bytes calldata signature) external view returns (bool); }

contract LUVoracle {
    uint256 public constant ONE_LUV = 1e18;
    uint256 private constant KEPT = 997;

    address public immutable luv;
    address public immutable factory;
    address public immutable hub;
    address public immutable qsigVerifier;

    // one slot
    uint128 public principal;
    uint64 public count;
    uint64 public lastBlock;
    bytes32 public head;
    mapping(address => uint256) public principalOf;

    address[] private _quotes;

    struct Reading { address quote; address pair; uint8 quoteDecimals; uint112 reserveLuv; uint112 reserveQuote; uint32 lastTrade; uint256 luvCumulative; }
    struct Stamp {
        uint256 chainId; uint256 blockNumber; uint256 timestamp; uint256 baseFee; bytes32 parentHash;
        uint256 held; uint256 principal; uint256 reflection; uint256 supply;
        uint112 reserveLuv; uint112 reserveQuote; uint32 lastTrade;
        uint64 count; uint64 lastBlock; bytes32 head;
    }

    event Deposited(address indexed from, uint256 asked, uint256 received);
    event Sent(address indexed from, address indexed to, uint256 amount);
    event Measured(uint64 indexed n, bytes32 proof, bytes32 digest, uint256 held, uint256 principal, uint112 reserveLuv, uint112 reserveQuote);
    event Qsig(bytes32 indexed digest, bytes32 indexed keyId, bytes32 signatureHash, bool checked);

    error NoPair(address quote);
    error EmptyPool(address pair);
    error TooMuch();
    error TransferFailed();
    error BadSignature();

    constructor(address luv_, address factory_, address[] memory quotes_, address qsigVerifier_) {
        require(luv_ != address(0) && factory_ != address(0) && quotes_.length != 0, "args");
        luv = luv_; factory = factory_; hub = quotes_[0]; qsigVerifier = qsigVerifier_;
        for (uint256 i; i < quotes_.length; ++i) {
            require(quotes_[i] != address(0) && quotes_[i] != luv_, "quote");
            for (uint256 j; j < i; ++j) require(quotes_[j] != quotes_[i], "twice");
            _quotes.push(quotes_[i]);
        }
    }

    // ── pairs (views) ──

    function quotes() external view returns (address[] memory) { return _quotes; }

    function pairOf(address quote) public view returns (address) { return IV2Factory(factory).getPair(luv, quote); }

    function pairs() external view returns (Reading[] memory out) {
        uint256 n = _quotes.length;
        Reading[] memory all = new Reading[](n);
        uint256 k;
        for (uint256 i; i < n; ++i) {
            address p = pairOf(_quotes[i]);
            if (p != address(0)) all[k++] = _read(_quotes[i], p);
        }
        out = new Reading[](k);
        for (uint256 i; i < k; ++i) out[i] = all[i];
    }

    function reading(address quote) public view returns (Reading memory) {
        address p = pairOf(quote);
        if (p == address(0)) revert NoPair(quote);
        return _read(quote, p);
    }

    function price(address quote) public view returns (uint256 num, uint256 den) {
        Reading memory r = reading(quote);
        if (r.reserveLuv == 0 || r.reserveQuote == 0) revert EmptyPool(r.pair);
        return (r.reserveQuote, r.reserveLuv);
    }

    function priceVia(address quote) external view returns (uint256 num, uint256 den) {
        (uint256 n, uint256 d) = price(hub);
        if (quote == hub) return (n, d);
        address p = IV2Factory(factory).getPair(hub, quote);
        if (p == address(0)) revert NoPair(quote);
        (uint112 r0, uint112 r1,) = IV2Pair(p).getReserves();
        (uint256 rHub, uint256 rQuote) = IV2Pair(p).token0() == hub ? (uint256(r0), uint256(r1)) : (uint256(r1), uint256(r0));
        if (rHub == 0 || rQuote == 0) revert EmptyPool(p);
        return (n * rQuote, d * rHub);
    }

    function mid(address quote, uint256 luvWei) external view returns (uint256) {
        (uint256 num, uint256 den) = price(quote);
        if (luvWei > type(uint128).max) revert TooMuch();
        return luvWei * num / den;
    }

    function poolBuy(address quote, uint256 luvWei) external view returns (uint256) {
        Reading memory r = reading(quote);
        if (luvWei >= r.reserveLuv) revert TooMuch();
        return (uint256(r.reserveQuote) * luvWei * 1000) / ((uint256(r.reserveLuv) - luvWei) * KEPT) + 1;
    }

    function poolSell(address quote, uint256 luvWei) external view returns (uint256) {
        Reading memory r = reading(quote);
        if (r.reserveLuv == 0 || r.reserveQuote == 0) revert EmptyPool(r.pair);
        if (luvWei > type(uint112).max) revert TooMuch();
        uint256 kept = luvWei * KEPT;
        return (kept * r.reserveQuote) / (uint256(r.reserveLuv) * 1000 + kept);
    }

    // ── the LUV held (views) ──

    function held() public view returns (uint256) { return IERC20(luv).balanceOf(address(this)); }

    function reflection() public view returns (uint256) {
        uint256 h = held(); uint256 p = principal;
        return h > p ? h - p : 0;
    }

    function stamp() public view returns (Stamp memory s) {
        s.chainId = block.chainid; s.blockNumber = block.number; s.timestamp = block.timestamp; s.baseFee = block.basefee;
        s.parentHash = blockhash(block.number - 1);
        s.held = held(); s.principal = principal; s.reflection = s.held > s.principal ? s.held - s.principal : 0;
        s.supply = IERC20(luv).totalSupply();
        address p = pairOf(hub);
        if (p != address(0)) {
            (uint112 r0, uint112 r1, uint32 t) = IV2Pair(p).getReserves();
            (s.reserveLuv, s.reserveQuote) = IV2Pair(p).token0() == luv ? (r0, r1) : (r1, r0);
            s.lastTrade = t;
        }
        s.count = count; s.lastBlock = lastBlock; s.head = head;
    }

    // ── proofs ──

    function proofNow() public view returns (bytes32 proof, bytes32 digest, Stamp memory s) {
        s = stamp();
        bytes memory m = abi.encode(s.head, s.chainId, address(this), s.blockNumber, s.timestamp, s.held, s.principal, s.reserveLuv, s.reserveQuote, s.count + 1);
        proof = keccak256(m);
        digest = sha256(m);
    }

    function measure() external returns (bytes32 proof, bytes32 digest) {
        Stamp memory s;
        (proof, digest, s) = proofNow();
        head = proof;
        uint64 n = s.count + 1;
        count = n; lastBlock = uint64(block.number);
        emit Measured(n, proof, digest, s.held, s.principal, s.reserveLuv, s.reserveQuote);
    }

    function qsig(bytes32 digest, bytes32 keyId, bytes calldata signature) external returns (bool checked) {
        address v = qsigVerifier;
        if (v != address(0)) {
            if (!IQsigVerifier(v).verify(digest, signature)) revert BadSignature();
            checked = true;
        }
        emit Qsig(digest, keyId, keccak256(signature), checked);
    }

    // ── LUV in and out ──

    function deposit(uint256 amount) external returns (uint256 received) {
        uint256 b = held();
        _call(abi.encodeWithSelector(0x23b872dd, msg.sender, address(this), amount));
        received = held() - b;
        if (received > amount) received = amount;
        if (received > type(uint128).max - principal) revert TooMuch();
        principal += uint128(received);
        unchecked { principalOf[msg.sender] += received; }
        emit Deposited(msg.sender, amount, received);
    }

    function send(address to, uint256 amount) external {
        uint256 mine = principalOf[msg.sender];
        if (amount > mine) revert TooMuch();
        unchecked { principalOf[msg.sender] = mine - amount; principal -= uint128(amount); }
        _call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        emit Sent(msg.sender, to, amount);
    }

    // ── inside ──

    function _call(bytes memory data) private {
        (bool ok, bytes memory out) = luv.call(data);
        if (!ok || (out.length != 0 && !abi.decode(out, (bool)))) revert TransferFailed();
    }

    function _read(address quote, address p) private view returns (Reading memory r) {
        (uint112 r0, uint112 r1, uint32 t) = IV2Pair(p).getReserves();
        bool first = IV2Pair(p).token0() == luv;
        r.quote = quote; r.pair = p; r.quoteDecimals = _decimals(quote);
        (r.reserveLuv, r.reserveQuote) = first ? (r0, r1) : (r1, r0);
        r.lastTrade = t;
        r.luvCumulative = first ? IV2Pair(p).price0CumulativeLast() : IV2Pair(p).price1CumulativeLast();
    }

    function _decimals(address token) private view returns (uint8) {
        (bool ok, bytes memory out) = token.staticcall(abi.encodeWithSelector(0x313ce567));
        if (!ok || out.length < 32) return 18;
        uint256 d = abi.decode(out, (uint256));
        return d > 255 ? 18 : uint8(d);
    }
}
