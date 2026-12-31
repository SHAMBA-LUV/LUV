// SPDX-License-Identifier: GPL-3.0-or-later
// A link to an answer inside a folded part opens every fold around it, then scrolls to it.
(function () {
  'use strict';
  function open() {
    var id = decodeURIComponent(location.hash.slice(1)); if (!id) return;
    var el = document.getElementById(id); if (!el) return;
    for (var n = el; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true;
    el.scrollIntoView({ block: 'start' });
  }
  window.addEventListener('hashchange', open);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open); else open();
})();
