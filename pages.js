/* pages.js: shows the chosen page beside the list. On a phone, and without this script, the links simply open. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, links = [].slice.call(document.querySelectorAll('.list section a')), at = 0, wide = matchMedia('(min-width:801px)');
  function show(i, keep) {
    at = (i + links.length) % links.length; var a = links[at], path = a.getAttribute('href');
    links.forEach(function (x) { x.removeAttribute('aria-current'); }); a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest' });
    var f = $('frame'), n = f.cloneNode(false); n.src = path; f.replaceWith(n);   // a fresh frame each time, so Back leaves this page
    $('name').textContent = a.querySelector('b').textContent; $('open').href = path; if ($("live")) $('live').href = 'https://luv.pythai.net' + path;
    if (!keep) history.replaceState(null, '', '#' + path);
  }
  links.forEach(function (a, i) { a.addEventListener('click', function (e) { if (!wide.matches || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); show(i); }); });
  $('prev').onclick = function () { show(at - 1); }; $('next').onclick = function () { show(at + 1); };
  function size(phone) { document.querySelector('.stage').classList.toggle('phone', phone); $('phone').setAttribute('aria-pressed', phone); $('wide').setAttribute('aria-pressed', !phone); }
  $('phone').onclick = function () { size(true); }; $('wide').onclick = function () { size(false); };
  if (location.hostname === 'luv.pythai.net') $('live').remove();
  var want = decodeURIComponent(location.hash.slice(1)), k = links.findIndex(function (a) { return a.getAttribute('href') === want; });
  if (wide.matches) show(k < 0 ? 0 : k, k < 0);
})();
