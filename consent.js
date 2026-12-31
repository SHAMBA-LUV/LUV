'use strict';

/*
 * consent.js — the consent gate behind /consent.html (cypherpunk2048: consent over default).
 *
 * A social OAuth callback parks the verified identity in a 5-minute pending cookie and lands
 * here. GET /auth/pending shows WHO is about to enter; only the explicit ❤ enter click
 * (POST /auth/enter) provisions the wallet and mints the session. cancel (or walking away)
 * enters nothing.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const msg = (text, cls) => { const m = $('msg'); m.textContent = text; m.className = cls || ''; };

  const j = async (url, opts) => {
    const r = await fetch(url, Object.assign({ credentials: 'same-origin' }, opts));
    let body = {};
    try { body = await r.json(); } catch (e) { /* non-JSON error body */ }
    if (!r.ok) throw new Error(body.error || ('http_' + r.status));
    return body;
  };

  // Entering opens the wallet, where the drip has just started; walking away goes home.
  const home = () => { location.href = '/'; };
  const wallet = () => { location.href = 'dapp.html'; };

  $('enter').addEventListener('click', async () => {
    $('enter').disabled = true;
    $('cancel').disabled = true;
    msg('Signing you in…');
    try {
      await j('/auth/enter', { method: 'POST' });
      msg('Opening your wallet…', 'ok');
      wallet();
    } catch (e) {
      msg('That didn’t go through. Sign in again.', 'err');
      $('again').hidden = false;
      $('cancel').disabled = false;
    }
  });

  $('cancel').addEventListener('click', async () => {
    $('cancel').disabled = true;
    try { await j('/auth/cancel', { method: 'POST' }); } catch (e) { /* cookie expires anyway */ }
    home();
  });

  (async () => {
    try {
      const p = await j('/auth/pending');
      $('prov').textContent = { google: 'Google', github: 'GitHub', discord: 'Discord' }[p.provider] || p.provider;
      $('email').textContent = p.email || 'not shared';
      $('enter').disabled = false;
      msg('This choice expires in 5 minutes.');
    } catch (e) {
      $('prov').textContent = '—';
      $('email').textContent = '—';
      msg('There’s no sign-in waiting. It may have expired.', 'err');
      $('again').hidden = false;
      $('cancel').hidden = true; $('enter').hidden = true;
    }
  })();
})();
