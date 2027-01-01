// emotonomic-selftest.mjs: the dial's sensors on made-up readings. node test/emotonomic-selftest.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const E = require('../../emotonomic.js').DVEmotonomic;
let n = 0, bad = 0; const ok = (c, what) => { n++; if (!c) { bad++; console.log('not ok', what); } else console.log('ok', what); };
const now = 1_800_000_000_000, DAY = 864e5, by = (s, id) => s.find((x) => x.id === id);
const flat = Array.from({ length: 100 }, (_, i) => [now - (99 - i) * 1800e3, 2e-13 * (1 + i / 100), 1e-16]);   // dollars rise 2x, ETH price of LUV flat
const mkt = { liquidity: { quote: 0.051922968585348276 * 2 } };
let s = E.sense(mkt, flat, [], { count: 18 }, { participants: 1, collectingNow: 1, shares7d: 0 }, now);
ok(Math.abs(by(s, 'momentum').value - 50) < 1e-6 && Math.abs(by(s, 'h24').value - 50) < 1e-6, 'a dollar rise that is only ETH moves nothing: momentum and 24H read 50');
ok(Math.abs(by(s, 'depth').value - 75) < 1e-9, 'twice the seed reads 75');
ok(by(s, 'flow').value === null && by(s, 'activity').value === null, 'no trades: flow and activity are not scored, not set to 50');
ok(by(s, 'attention').value === null && /too few/.test(by(s, 'attention').read), 'one participant is shown and not scored');
ok(by(s, 'holders').value === null && /18 wallets/.test(by(s, 'holders').read), 'holders is a count, never a score');
const up = flat.map((p, i) => [p[0], p[1], 1e-16 * (i < 99 ? 1 : 1.1)]);
s = E.sense(mkt, up, null, null, null, now);
ok(by(s, 'momentum').value > 70 && Math.abs(by(s, 'h24').value - 60) < 1e-6, 'LUV up 10% in ETH: 24H reads 60, momentum rises');
ok(by(s, 'flow').read === 'not read' && by(s, 'attention').read === 'not read', 'a file that did not load says not read');
const T = (d, side, usd) => [now - d * DAY, 1, side, 1, 1, usd];
s = E.sense(mkt, flat, [T(20, 's', 100), T(0.5, 'b', 3), T(0.4, 'b', 3), T(0.2, 's', 2)], null, null, now);
ok(by(s, 'flow').value === 75 && /3 trades in 24 hours/.test(by(s, 'flow').read), 'flow is by dollars over the nearest window with three trades: 6 of 8 is 75');
ok(by(s, 'activity').value > 97, 'a trade five hours ago reads near 100');
s = E.sense(mkt, flat, [T(20, 'b', 5), T(6, 'b', 1), T(5, 's', 1), T(3, 's', 2)], null, { participants: 4, collectingNow: 1, shares7d: 2 }, now);
ok(by(s, 'flow').value === 25 && /7 days/.test(by(s, 'flow').read), 'with a quiet day it widens to 7 days');
ok(Math.abs(by(s, 'activity').value - 100 * 2 ** (-3 / 7)) < 1e-9, 'activity halves every 7 days');
ok(by(s, 'attention').value === 25, 'one of four participants collecting reads 25');
s = E.sense(null, null, null, null, null, now);
ok(s.length === 7 && s.every((x) => x.value === null), 'nothing read: seven sensors, none scored');
const d = new E.Dial({}); d.compute(mkt, flat, [T(0.5, 'b', 3), T(0.4, 'b', 3), T(0.2, 's', 2)], { count: 18 }, null, now);
d.compute(mkt, flat.slice(-10));   // the chart's two-argument feed
ok(d.parts.flow === 75 && /18 wallets/.test(by(d.sensors, 'holders').read) && /50-hour/.test(by(d.sensors, 'momentum').read), 'a two-argument feed from the chart keeps the dial\'s own history, trades and holders');
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
