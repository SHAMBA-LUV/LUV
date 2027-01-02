/*!
 * luv-lockgate.js: the door of the OVERLORD pages (lock.html, contractaudit.html). One sign: CONNECT.
 *
 * v3 (2027-01-02): CONNECT opens luv.gate.js's chooser of every wallet in the browser, and the wallet always asks which
 * account. Before, the door asked one wallet only, and a wallet that already knew the site under another account was sent to
 * the home page without a word. Nobody is sent away now. bankon.eth sees the page; the door stays shut for anyone else.
 * It decides what is shown, nothing more: this page is a public file, and no secret belongs in it.
 */
(function () {
  'use strict';
  var g = window.LUVGate, door = document.getElementById('lock-gate'), page = document.getElementById('lock-instructions');
  g.on(function (account, open) { door.hidden = open; page.hidden = !open; });
  g.wire(document.getElementById('lockgate-connect'), document.getElementById('lock-status'), function () {});
  g.quiet();
})();
