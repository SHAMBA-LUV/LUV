'use strict';

/*
 * server.js — Express app: helmet, STRICT CORS, sane rate limits, JSON body limit, JWT sessions,
 * passport, routes, /health.
 *
 * Security posture (fixes vs. the old dataluv/luvdat backend):
 *   - auth required on every state-changing route (see routes/airdrop.js requireAuth)
 *   - req.ip is the real client IP (trust proxy configured), never read from the body
 *   - CORS is an exact-origin allowlist — no substring match, no `!origin` bypass
 *   - rate limits are sane and tighter on auth/claim
 *   - IP_SALT is required from env (no hardcoded fallback) — see config.js
 *   - no PII (raw IPs / full request bodies) in logs
 *   - all SQL parameterized; secrets only from env
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const passport = require('passport');

const { config } = require('./config');
const { register: registerStrategies } = require('./auth/strategies');
const authRoutes = require('./routes/auth');
const airdropRoutes = require('./routes/airdrop');

function createApp() {
  const app = express();

  // Real client IP behind a proxy/load balancer. Configurable via TRUST_PROXY
  // (e.g. "1", "loopback", "uniquelocal"). Default 1 hop. NEVER trust the body for IP.
  app.set('trust proxy', process.env.TRUST_PROXY || 1);

  app.use(helmet());
  app.use(cookieParser());

  // STRICT CORS: only origins explicitly in the allowlist are permitted. No substring match,
  // no `origin === undefined` (curl / same-origin) auto-allow for credentialed routes.
  const allowlist = new Set(config.corsAllowlist);
  app.use(
    cors({
      origin(origin, cb) {
        // Browser cross-origin requests always send an Origin header. Requests with no Origin
        // (same-origin, server-to-server) are not granted CORS headers but are not blocked at
        // the network layer; they simply receive no ACAO. We only echo allowlisted origins.
        if (!origin) return cb(null, false);
        if (allowlist.has(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
    })
  );

  // JSON body with a tight limit (no giant payloads).
  app.use(express.json({ limit: '16kb' }));
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));

  // Passport (stateless — no server session store; we mint JWTs).
  registerStrategies();
  app.use(passport.initialize());

  // ---- Rate limiters ----
  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300, // the dashboard is read-heavy (status/gas/stats/actions + polling) — must not throttle claims
    standardHeaders: true,
    legacyHeaders: false,
    // keyGenerator uses req.ip (real client IP via trust proxy). No raw IP is logged.
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20, // tighter on the OAuth + login surface
    standardHeaders: true,
    legacyHeaders: false,
    // Reading who is signed in happens on every page load and moves nothing. Counting it here
    // meant a few reloads could block a sign-in; the general limiter still covers it.
    skip: (req) => (req.method === 'GET' && ['/me', '/providers', '/pending'].includes(req.path))
      || (req.method === 'POST' && ['/logout', '/cancel'].includes(req.path)),
  });
  // (The tight per-client limiter for the sensitive WRITE endpoints lives in routes/airdrop.js,
  // applied per-route, so the read-heavy /airdrop mount is not throttled.)

  app.use(generalLimiter);

  // ---- Health (no auth, no PII) ----
  app.get('/health', (req, res) => {
    res.json({ ok: true, env: config.env });
  });

  // ---- Routes ----
  app.use('/auth', authLimiter, authRoutes);
  app.use('/airdrop', airdropRoutes); // reads covered by generalLimiter; writes throttled per-route

  // 404
  app.use((req, res) => res.status(404).json({ error: 'not_found' }));

  // Error handler — never leak stack traces / PII.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // eslint-disable-next-line no-console
    console.error('[server] error:', err.message);
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}

function start() {
  const app = createApp();
  if (config.gestureMode === 'batch') {
    const { startBatchFlusher } = require('./airdrop/batch');
    startBatchFlusher();
    // eslint-disable-next-line no-console
    console.log(`[shambaluv-auth] batch gesture mode: flush every ${config.batchIntervalMs}ms or at ${config.batchMaxSize} queued`);
  }
  {
    const chains = require('./chains');
    const open = chains.enabled().map((c) => `${c.name} (${c.chainId})`).join(', ') || 'none';
    const closed = chains.all().filter((c) => !c.enabled).map((c) => c.name).join(', ');
    // eslint-disable-next-line no-console
    console.log(`[shambaluv-auth] redeem chains open: ${open}${closed ? ` · known, closed: ${closed}` : ''}${chains.unknown().length ? ` · unknown names in REDEEM_CHAINS: ${chains.unknown().join(', ')}` : ''}`);
  }
  if (config.incentiveDistributorAddress) {
    const { startPayoutWorker } = require('./actions');
    startPayoutWorker();
    // eslint-disable-next-line no-console
    console.log(`[shambaluv-auth] tasks rail live: distributor ${config.incentiveDistributorAddress}, sweep every ${config.actionsPayoutIntervalMs}ms`);
    // The LUVdrip reconciler: self-paid redemptions are sent by the participant's own wallet,
    // so the CHAIN is what tells us they landed. Expired-unsent vouchers hand their LUV back.
    const drip = require('./actions/drip');
    drip.startReconciler();
    drip.startSponsorPass(); // idle until an interval is set on the admin page
    // eslint-disable-next-line no-console
    console.log(`[shambaluv-auth] LUVdrip live: ${config.dripDailyLuv} LUV/day per login-armed 24h window`
      + `, reconcile every ${config.dripReconcileIntervalMs}ms`
      + ', settings from the admin page');
  }
  const server = app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`[shambaluv-auth] listening on :${config.port} (${config.env})`);
  });
  return server;
}

if (require.main === module) {
  start();
}

module.exports = { createApp, start };
