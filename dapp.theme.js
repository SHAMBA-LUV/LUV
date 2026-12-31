// SPDX-License-Identifier: GPL-3.0-or-later
// dapp.theme.js — the LUV theme the participant chose, applied before the page paints. Kept on this device.
"use strict";
(function () {
  var KEY = "luv.theme.v1", NAMES = ["luv", "heart", "vault", "midnight"];
  function set(name, keep) {
    if (NAMES.indexOf(name) < 0) name = "luv";
    if (name === "luv") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", name);
    if (keep) { try { localStorage.setItem(KEY, name); } catch (e) { /* storage off */ } }
    var b = document.querySelectorAll("[data-theme-pick]");
    for (var i = 0; i < b.length; i++) b[i].setAttribute("aria-pressed", String(b[i].getAttribute("data-theme-pick") === name));
  }
  var saved = "luv"; try { saved = localStorage.getItem(KEY) || "luv"; } catch (e) { /* storage off */ }
  set(saved, false);
  document.addEventListener("DOMContentLoaded", function () {
    set(saved, false);
    var b = document.querySelectorAll("[data-theme-pick]");
    for (var i = 0; i < b.length; i++) b[i].addEventListener("click", function () { saved = this.getAttribute("data-theme-pick"); set(saved, true); });
  });
})();
