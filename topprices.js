/*! topprices.js: the BTC top price on the chart page, from the oracle's market.json (same origin). */
"use strict";
(function () {
  var el = document.querySelector("[data-top-btc]"); if (!el) return;
  function read() {
    fetch("market.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (m) {
      var v = Number(m && m.btcUsd);
      if (v > 0) el.textContent = "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }).catch(function () {});
  }
  read(); setInterval(read, 60000);
})();
