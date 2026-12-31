// SPDX-License-Identifier: GPL-3.0-or-later
/*!
 * luvwallet.js — the client controller. The standard: the key is generated and held on the client's machine, in the
 * client's wallet; the platform only ever verifies a signature. Vendored ethers v6 (substrate/ethers.umd.min.js), no
 * network for key work. Keystore = the wallet's own encrypted JSON (scrypt + AES-128-CTR), stored in THIS browser's
 * localStorage under a passphrase only the client knows; also downloadable, so the wallet travels (MetaMask imports it).
 * shred: the stored keystore is overwritten with random bytes seven times before removal.
 */
"use strict";
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var E = window.ethers; if (!E) return;
  var KS = "luvwallet.keystore.v1", KA = "luvwallet.address.v1", PASSES = 7;
  var wallet = null, timer = null;
  var st = $("cwstate"), addrEl = $("cwaddr"), msg = $("cwmsg"), box = $("clientwallet");
  if (!box) return;
  function say(t, ok) { if (msg) { msg.textContent = t; msg.className = "taskmsg" + (ok ? " ok" : ""); } }
  function stored() { try { return localStorage.getItem(KS); } catch (e) { return null; } }
  function storedAddr() { try { return localStorage.getItem(KA); } catch (e) { return null; } }
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function paint() {
    var has = !!stored(), a = storedAddr();
    $("cw-create").hidden = has; $("cw-import").hidden = has; $("cw-pass").hidden = has;
    $("cw-unlock").hidden = !has || !!wallet; $("cw-lock").hidden = !wallet; $("cw-bind").hidden = !wallet; $("cw-sign").hidden = !wallet;
    $("cw-export").hidden = !has; $("cw-reveal").hidden = !wallet; $("cw-shred").hidden = !has;
    if ($("cw-phrase")) $("cw-phrase").hidden = !(wallet && wallet.mnemonic && wallet.mnemonic.phrase);
    if ($("cw-secretrow") && has) { $("cw-secretrow").hidden = true; $("cw-secret").value = ""; }
    if (!wallet) hideWords();
    addrEl.textContent = a || "no wallet on this machine yet";
    st.textContent = has ? (wallet ? "unlocked on this machine · the key never leaves it" : "locked on this machine") : "none on this machine";
    st.className = "state " + (has ? "client" : "");
    document.dispatchEvent(new CustomEvent("luvwallet:state", { detail: { address: a, unlocked: !!wallet } }));
  }
  // The recovery phrase: twelve words that ARE the wallet. Shown as a numbered list for a minute, then
  // overwritten in the page and removed; hidden at once when the tab loses focus or the wallet locks.
  var wordsTimer = null;
  function hideWords() {
    var ol = $("cw-words"); if (!ol) return; clearTimeout(wordsTimer); wordsTimer = null;
    for (var i = 0; i < PASSES; i++) Array.prototype.forEach.call(ol.children, function (li) { li.textContent = rnd(4); });
    ol.replaceChildren(); ol.hidden = true;
  }
  function showWords(w, secs) {
    var ol = $("cw-words"); if (!ol || !w || !w.mnemonic || !w.mnemonic.phrase) return false;
    ol.replaceChildren.apply(ol, w.mnemonic.phrase.split(" ").map(function (word) { var li = document.createElement("li"); li.textContent = word; return li; }));
    ol.hidden = false; clearTimeout(wordsTimer); wordsTimer = setTimeout(hideWords, (secs || 60) * 1000);
    return true;
  }
  window.addEventListener("blur", hideWords);
  document.addEventListener("visibilitychange", function () { if (document.hidden) hideWords(); });
  function passphrase() { var v = ($("cw-pass") && $("cw-pass").value) || ""; if (v.length < 8) { say("choose a passphrase of at least 8 characters — it protects the keystore on this machine"); return null; } return v; }
  async function save(w, pw) {
    say("encrypting the keystore on this machine…");
    var json = await w.encrypt(pw);   // scrypt N = 2^17 (the library default), AES-128-CTR; an options object here is taken for a progress callback and throws
    try { localStorage.setItem(KS, json); localStorage.setItem(KA, w.address); } catch (e) { say("this browser refused to store the keystore (private mode?) — download it instead"); }
    wallet = w; paint();
    var shown = showWords(w, 120);
    say("wallet on this machine: " + w.address + ". " + (shown ? "Write down the 12 words below, in order, on paper: they restore this wallet anywhere, and they are shown for two minutes. " : "") + "Download the keystore and keep the passphrase.", true);
  }
  $("cw-create").addEventListener("click", async function () { var pw = passphrase(); if (!pw) return; await save(E.Wallet.createRandom(), pw); });
  $("cw-import").addEventListener("click", async function () {
    var pw = passphrase(); if (!pw) return;
    var row = $("cw-secretrow"), field = $("cw-secret");
    if (row && row.hidden) { row.hidden = false; field.focus(); say("paste your 12 or 24 words, a private key, or a keystore’s text in the field, then press import again"); return; }
    var raw = ((field && field.value) || "").trim(); if (!raw) { say("nothing to import yet: paste it in the field"); if (field) field.focus(); return; }
    try {
      var w;
      if (raw.charAt(0) === "{") { try { w = await E.Wallet.fromEncryptedJson(raw, pw); } catch (e1) { w = await E.Wallet.fromEncryptedJson(raw, prompt("the keystore's own passphrase") || ""); } }
      else if (/^(0x)?[0-9a-fA-F]{64}$/.test(raw)) w = new E.Wallet(raw);
      else {
        var words = raw.toLowerCase().split(/[\s,]+/).filter(Boolean);
        if ([12, 15, 18, 21, 24].indexOf(words.length) < 0) throw new Error("a recovery phrase is 12 or 24 words; this is " + words.length);
        w = E.Wallet.fromPhrase(words.join(" "));     // checks every word and the phrase's checksum
      }
      field.value = "";
      await save(w, pw);
    } catch (e) { say("could not import: " + String((e && (e.shortMessage || e.message)) || e).slice(0, 140)); }
  });
  if ($("cw-phrase")) $("cw-phrase").addEventListener("click", function () { if (wallet && !showWords(wallet, 60)) say("this wallet was imported from a key, so it has no recovery words: download the keystore instead"); });
  function lock(why) { wallet = null; clearTimeout(timer); paint(); say(why || "locked"); }
  async function unlock(pw) {
    if (!stored()) throw new Error("no wallet on this machine");
    var w = await E.Wallet.fromEncryptedJson(stored(), pw);   // throws on a wrong passphrase
    wallet = w; paint(); clearTimeout(timer); timer = setTimeout(function () { lock("locked again after 10 minutes"); }, 600000);
    return w.address;
  }
  $("cw-unlock").addEventListener("click", async function () {
    var pw = prompt("passphrase for the keystore on this machine"); if (!pw) return;
    try { say("unlocking…"); await unlock(pw); say("unlocked", true); }
    catch (e) { say("wrong passphrase"); }
  });
  $("cw-lock").addEventListener("click", function () { lock(); });
  // What the rest of the page may ask of this wallet. The key itself never leaves this closure: the
  // page hands over a transaction and gets a signature back. The signer is narrow on purpose. It signs
  // for Ethereum mainnet only, and nothing that carries ETH: this wallet's ETH is for gas, so no error
  // elsewhere on the page can make it send ETH away.
  window.LUVWallet = Object.freeze({
    has: function () { return !!stored(); },
    address: function () { return storedAddr(); },
    unlocked: function () { return !!wallet; },
    unlock: unlock,
    lock: function () { lock(); },
    signTransaction: async function (tx) {
      if (!wallet) throw Object.assign(new Error("the wallet on this machine is locked"), { code: "LOCKED" });
      if (!tx || Number(tx.chainId) !== 1) throw new Error("this wallet signs for Ethereum mainnet only");
      if (tx.value !== undefined && BigInt(tx.value) !== 0n) throw new Error("this wallet does not send ETH from this page");
      if (!tx.to || !tx.data || tx.data === "0x") throw new Error("not a contract call");
      return wallet.signTransaction(tx);
    },
  });
  $("cw-export").addEventListener("click", function () {
    var json = stored(); if (!json) return; var a = storedAddr() || "wallet";
    var blob = new Blob([json], { type: "application/json" }), u = URL.createObjectURL(blob), l = document.createElement("a"); l.href = u; l.download = "LUVwallet-keystore-" + a.slice(0, 10) + ".json"; document.body.appendChild(l); l.click(); document.body.removeChild(l); setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
    say("keystore downloaded — MetaMask imports it with the same passphrase", true);
  });
  $("cw-reveal").addEventListener("click", function () {
    if (!wallet) return; var f = $("cw-key"); f.hidden = false; f.textContent = wallet.privateKey; var left = 30;
    var t = setInterval(function () { left--; if (left <= 0) { clearInterval(t); for (var i = 0; i < PASSES; i++) f.textContent = "0x" + rnd(32); f.textContent = ""; f.hidden = true; } }, 1000);
  });
  $("cw-shred").addEventListener("click", function () {
    if (!confirm("Shred the keystore on this machine? Make sure you downloaded it or hold the key elsewhere. This cannot be undone.")) return;
    try { var len = (stored() || "").length || 512; for (var i = 0; i < PASSES; i++) localStorage.setItem(KS, rnd(Math.ceil(len / 2))); localStorage.removeItem(KS); localStorage.removeItem(KA); } catch (e) {}
    wallet = null; paint(); say("shredded on this machine: " + PASSES + " random overwrites, then removed", true);
  });
  // bind: the platform verifies a signature, never sees the key
  $("cw-bind").addEventListener("click", async function () {
    if (!wallet) return; say("asking the platform for a challenge…");
    try {
      var ch = await fetch("/auth/wallet/challenge", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: wallet.address }) }).then(function (r) { return r.json(); });
      if (!ch.message) throw new Error(ch.error || "no challenge");
      var sig = await wallet.signMessage(ch.message);
      var r = await fetch("/auth/wallet/bind", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: wallet.address, signature: sig, challengeToken: ch.challengeToken }) });
      var j = await r.json();
      if (r.ok) { say("bound by signature: the platform now delivers to " + (j.walletAddress || wallet.address) + " and holds no key", true); document.dispatchEvent(new CustomEvent("luvwallet:bound", { detail: j })); setTimeout(function () { location.reload(); }, 1800); }
      else if (j.error === "take_the_key_first") say("take and shred the platform-held key above first, then bind this one");
      else if (j.error === "address_in_use") say("that address is already bound to another sign-in");
      else say("could not bind: " + (j.error || r.status));
    } catch (e) { say("could not bind: " + (e.message || e)); }
  });
  // sign an arbitrary message — proof of control, computed on this machine
  $("cw-sign").addEventListener("click", async function () {
    if (!wallet) return; var m = prompt("message to sign with this wallet"); if (!m) return;
    try { var sig = await wallet.signMessage(m); $("cw-key").hidden = false; $("cw-key").textContent = "signature: " + sig; } catch (e) { say("could not sign"); }
  });
  paint();
})();
