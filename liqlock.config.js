// liqlock.config.js: who and what this page is about. Made with the LIQlock setup page. It grants nothing: the OVERLORD is the
// address this site recognizes, and the contract decides on its own who may extend a lock or take it out.
window.LIQLOCK = {
  name: "SHAMBA LUV",
  overlord: "0x10f7Ee226B16bea7f365Dc1eDEF159Fc1957D169",
  overlordName: "bankon.eth",
  token: "0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31",
  tokenName: "LUV/WETH",
  unit: "LP",
  decimals: 18,
  chainId: 1,
  chainName: "Ethereum",
  rpc: "https://ethereum-rpc.publicnode.com",
  explorer: "https://etherscan.io",
  locker: "0x111111f70cb3469B5285862d7a4e7Cb53d04f502",
  // who may add liquidity from provide.html: anyone. Leave `provide` out to switch that page off.
  provide: {
    router: "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D",   // Uniswap V2
    token: "0x2711111111683B8708cb9a48cBf36a51315F8254",
    symbol: "LUV",
    decimals: 18,
    native: "ETH",
    feeBps: 500,                 // what the token takes when a contract is on either side; 0 for a plain token
    feeExempt: "0x5342acb4",     // isExcludedFromFee(address); "" when the token has no such thing
  },
};
