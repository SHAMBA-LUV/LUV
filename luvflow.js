/*!
 * luvflow.js — the short paths on the LUVwallet page (CSP: script-src 'self'; same-origin only).
 *   1. an invite link (?invite=CODE) is remembered until the visitor signs in
 *   2. "use my connected wallet" fills the collect-to address from the browser wallet
 *   3. invites: 3 links a day, the bonus for both sides, while supplies last
 *   4. the two-press handoff: download the key, then sign with it to prove it works, and only
 *      then is the platform's copy shredded. The key lives in a local variable for the length
 *      of one function call and is never stored.
 */
"use strict";
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var say = function (id, t) { var el = $(id); if (el) el.textContent = t; };
  function api(url, body, method) {
    var o = { method: method || (body ? "POST" : "GET"), credentials: "same-origin", cache: "no-store" };
    if (o.method === "POST") { o.headers = { "Content-Type": "application/json" }; o.body = JSON.stringify(body || {}); }
    return fetch(url, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._ok = r.ok; j._status = r.status; return j; }); });
  }
  function whole(wei) { // whole LUV with thousands separators, exact (BigInt), display only
    try { return (BigInt(wei) / 1000000000000000000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); } catch (e) { return "?"; }
  }

  // 1 ── remember an invite ------------------------------------------------------------------
  var code = new URLSearchParams(location.search).get("invite");
  if (code && /^[A-Za-z0-9_-]{12,32}$/.test(code)) {
    document.cookie = "luv_invite=" + code + "; path=/; max-age=604800; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
  }
  if (/(?:^|; )luv_invite=/.test(document.cookie) && $("invitebanner")) $("invitebanner").hidden = false;

  // 2 ── collect to the connected wallet ------------------------------------------------------
  var mm = $("collectmm");
  if (mm) mm.addEventListener("click", function () {
    if (!window.ethereum) { say("collecttomsg", "No browser wallet found. Paste the address instead."); return; }
    window.ethereum.request({ method: "eth_requestAccounts" }).then(function (a) {
      if (a && a[0]) { $("collectto").value = window.ethers ? window.ethers.getAddress(a[0]) : a[0]; say("collecttomsg", "Your next collect goes to this address."); }
    }).catch(function () { say("collecttomsg", "The wallet did not share an address."); });
  });
  var ct = $("collectto");
  if (ct) ct.addEventListener("input", function () {
    var v = ct.value.trim(), ok = false;
    if (!v) { say("collecttomsg", ""); return; }
    try { ok = !!window.ethers && /^0x[0-9a-fA-F]{40}$/.test(v) && !!window.ethers.getAddress(v); } catch (e) { ok = false; }
    say("collecttomsg", ok ? "Your next collect goes to this address." : "Not a valid Ethereum address yet.");
  });

  // 3 ── invites ------------------------------------------------------------------------------
  var box = $("invites");
  function paint(d) {
    if (!box || !d || !d._ok) return;
    box.hidden = false;
    say("inv-left", d.left + " of " + d.perDay + " left today");
    var s = d.supply || {};
    say("inv-supply", s.known
      ? whole(s.remainingWei) + " LUV left in the contract, enough for " + s.invitesLeft + " more invites."
      : "The contract could not be read just now.");
    $("inv-make").disabled = d.left <= 0 || (s.known && !s.open);
    say("inv-earned", d.joined ? d.joined + " joined through your links. You earned " + whole(d.earnedWei) + " LUV." : "");
    var ul = $("inv-list"); ul.textContent = "";
    (d.links || []).forEach(function (l) {
      var li = document.createElement("li");
      if (l.used) { li.className = "used"; li.textContent = "✓ joined · " + new Date(l.usedAt).toISOString().slice(0, 10); }
      else {
        var inp = document.createElement("input"); inp.readOnly = true; inp.value = l.url; inp.setAttribute("aria-label", "Invite link");
        var b = document.createElement("button"); b.className = "btn"; b.type = "button"; b.textContent = "copy";
        b.addEventListener("click", function () { inp.select(); if (navigator.clipboard) navigator.clipboard.writeText(l.url).then(function () { b.textContent = "copied"; }); });
        li.appendChild(inp); li.appendChild(b);
        // share it: the wallet page (above) or the buy page, each carrying this invite
        var buy = location.origin + "/buy.html?invite=" + l.code;
        var words = "LUV is priceless ❤ 1 LUV == 1 LUV. Join on my invite and 50,000,000,000 LUV lands for both of us, while supplies last.";
        function link(label, href) { var a = document.createElement("a"); a.className = "btn"; a.textContent = label; a.href = href; a.target = "_blank"; a.rel = "noopener"; li.appendChild(a); }
        if (navigator.share) {
          var sh = document.createElement("button"); sh.className = "btn"; sh.type = "button"; sh.textContent = "share…";
          sh.addEventListener("click", function () { navigator.share({ title: "SHAMBA LUV", text: words, url: buy }).catch(function () {}); });
          li.appendChild(sh);
        }
        link("𝕏", "https://twitter.com/intent/tweet?text=" + encodeURIComponent(words + " @shambaluv") + "&url=" + encodeURIComponent(buy));
        link("Telegram", "https://t.me/share/url?url=" + encodeURIComponent(buy) + "&text=" + encodeURIComponent(words));
        link("buy page", buy);
      }
      ul.appendChild(li);
    });
  }
  if (box) {
    api("/airdrop/invites").then(paint).catch(function () {});
    $("inv-make").addEventListener("click", function () {
      $("inv-make").disabled = true;
      api("/airdrop/invites", {}).then(function (d) {
        if (d._ok) { say("inv-msg", "Link made. Send it to one person."); paint(d); return; }
        say("inv-msg", d.error === "no_links_left" ? "That is today's three. The next opens " + new Date(d.nextAt).toLocaleString() + "."
          : d.error === "supplies_ended" ? "Supplies have run out: the contract cannot pay another invite."
          : "That did not go through. Try again.");
        api("/airdrop/invites").then(paint);
      }).catch(function () { say("inv-msg", "That did not go through. Try again."); $("inv-make").disabled = false; });
    });
  }

  // 4 ── the two-press handoff ----------------------------------------------------------------
  var take = $("qk-take"), prove = $("qk-prove");
  function exportKey() {
    return api("/auth/wallet/export", {}).then(function (j) {
      if (!j._ok || !j.privateKey) throw new Error(j._status === 410 ? "The platform no longer holds this key." : "Could not unlock the key. Try again.");
      return j;
    });
  }
  if (take && prove && window.ethers) {
    take.addEventListener("click", function () {
      take.disabled = true; say("qk-msg", "Unlocking…");
      exportKey().then(function (j) {
        var blob = new Blob(["SHAMBA LUV wallet\naddress: " + j.address + "\nprivate key: " + j.privateKey + "\n\nAnyone with this key controls the wallet. Keep it offline.\n"], { type: "text/plain" });
        var a = document.createElement("a"), u = URL.createObjectURL(blob);
        a.href = u; a.download = "LUVwallet-" + j.address + ".txt"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
        prove.disabled = false; take.disabled = false;
        say("qk-msg", "Saved as LUVwallet-" + j.address.slice(0, 8) + "….txt. Open it and check the key is there. Then press step 2.");
      }).catch(function (e) { take.disabled = false; say("qk-msg", e.message); });
    });
    prove.addEventListener("click", function () {
      prove.disabled = true; say("qk-msg", "Signing with your key, in this browser…");
      exportKey().then(function (j) {
        var w = new window.ethers.Wallet(j.privateKey); j = null;
        return api("/auth/wallet/challenge", { address: w.address }).then(function (c) {
          if (!c._ok) throw new Error("Could not get a challenge. Try again.");
          return w.signMessage(c.message).then(function (sig) {
            w = null;
            return api("/auth/wallet/relinquish", { signature: sig, challengeToken: c.challengeToken });
          });
        });
      }).then(function (r) {
        if (!r._ok) throw new Error("The proof was not accepted (" + (r.error || r._status) + "). Nothing was shredded.");
        say("qk-msg", "Done. Your key signed the proof and our copy is shredded. You alone hold this wallet.");
        setTimeout(function () { location.reload(); }, 2500);
      }).catch(function (e) { prove.disabled = false; say("qk-msg", e.message); });
    });
  }
})();
