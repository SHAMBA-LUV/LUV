/*
 * flow-selftest.mjs — pins the pure rules behind collect-to-any-address, invites and
 * while-supplies-last. Run: node test/flow-selftest.mjs   (no database, no chain)
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
Object.assign(process.env, {
  NODE_ENV: 'test', JWT_SECRET: 'x'.repeat(32), SESSION_SECRET: 'y'.repeat(32),
  DATABASE_URL: 'postgres://localhost/none', IP_SALT: 'z'.repeat(32), RPC_URL: 'http://127.0.0.1:8545',
  CHAIN_ID: '1', LUV_TOKEN_ADDRESS: '0x2711111111683B8708cb9a48cBf36a51315F8254',
  AIRDROP_CONTRACT_ADDRESS: '0x0000000000000000000000000000000000000001',
  WALLET_ENCRYPTION_KEY: 'a'.repeat(64), GESTURE_MODE: 'voucher',
});
const drip = require('../src/actions/drip.js');
const invite = require('../src/actions/invite.js');
let failures = 0;
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); failures++; } else console.log('ok  -', m); };

const OWN = '0x10f7Ee226B16bea7f365Dc1eDEF159Fc1957D169';
const TOKEN = '0x2711111111683B8708cb9a48cBf36a51315F8254', PAIR = '0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31';
const refused = [TOKEN, PAIR, null];
const c = (r, own) => drip.chooseRecipient(r, own === undefined ? OWN : own, refused);
assert(c(undefined).address === OWN && c('').address === OWN && c(null).address === OWN, 'no address given: the LUVwallet');
assert(c(undefined, null).error === 'no_wallet', 'no address and no wallet: no_wallet');
assert(c('0xe7a4c0BC457e0D722595Da55E86724B81B20D685').address === '0xe7a4c0BC457e0D722595Da55E86724B81B20D685', 'a checksummed external address is used');
assert(c('0xe7a4c0bc457e0d722595da55e86724b81b20d685').address === '0xe7a4c0BC457e0D722595Da55E86724B81B20D685', 'lower case is checksummed');
assert(c('0xE7a4c0BC457e0D722595Da55E86724B81B20D685').error === 'bad_recipient', 'a wrong checksum (a typo) is refused');
assert(c('0x1234').error === 'bad_recipient' && c(42).error === 'bad_recipient' && c('bankon.eth').error === 'bad_recipient', 'not an address: refused');
assert(c('0x0000000000000000000000000000000000000000').error === 'recipient_refused', 'the zero address is refused');
assert(c('0x000000000000000000000000000000000000dEaD').error === 'recipient_refused', 'the dead address is refused');
assert(c(TOKEN).error === 'recipient_refused' && c(PAIR.toLowerCase()).error === 'recipient_refused', 'the token and the pair are refused');

const D = 86_400_000, now = 1_800_000_000_000;
assert(invite.bonusWei() === 50_000_000_000n * 10n ** 18n, 'the bonus is 50,000,000,000 LUV = 5e28 wei');
assert(invite.bonusWei() * 20n === 10n ** 12n * 10n ** 18n, 'which is exactly 5% of a trillion LUV');
assert(invite.perDay() === 3, 'three links a day');
assert(invite.linksLeft([], now, 3) === 3 && invite.linksLeft([now - 1, now - 2], now, 3) === 1, 'links left counts the trailing 24 hours');
assert(invite.linksLeft([now - 1, now - 2, now - 3], now, 3) === 0, 'the fourth link is refused');
assert(invite.linksLeft([now - D - 1, now - 2, now - 3], now, 3) === 1, 'a link older than 24 hours no longer counts');
assert(invite.nextLinkAt([now - 5000, now - 2, now - 3], now, 3) === now - 5000 + D, 'the next link opens 24h after the oldest of the three');
assert(invite.nextLinkAt([now - 2], now, 3) === 0, 'no wait while links remain');
const link = { inviter_key: 'google:1', used_by: null };
assert(invite.claimDecision(null, 'github:2', true) === 'unknown_code', 'unknown code');
assert(invite.claimDecision({ ...link, used_by: 'github:9' }, 'github:2', true) === 'already_used', 'a link is honoured once');
assert(invite.claimDecision(link, 'google:1', true) === 'own_link', 'nobody invites themselves');
assert(invite.claimDecision(link, 'github:2', true) === 'ok', 'a social newcomer is honoured');
assert(invite.claimDecision(link, 'metamask:0xabc', true) === 'ok', 'a wallet newcomer is honoured when wallet invites are on');
assert(invite.claimDecision(link, 'metamask:0xabc', false) === 'not_social', 'and refused when they are off');
assert(invite.claimDecision({ inviter_key: 'metamask:0xabc', used_by: null }, 'github:2', true) === 'not_social', 'a wallet-only sign-in cannot be the inviter');
const B = invite.bonusWei();
assert(invite.supplyState(null, B).known === false && invite.supplyState(null, B).open === true, 'unreadable chain: nothing claimed either way');
assert(invite.supplyState(0n, B).open === false, 'an empty contract: supplies have ended');
assert(invite.supplyState(B * 2n - 1n, B).open === false, 'one wei short of a pair: ended');
const s = invite.supplyState(B * 7n, B);
assert(s.open && s.invitesLeft === '3' && s.remainingWei === (B * 7n).toString(), '7 bonuses in the contract = 3 more invites, remainder shown exactly');
assert(invite.CODE_RE.test('abcDEF123_-xyzQ0') && !invite.CODE_RE.test('short') && !invite.CODE_RE.test('bad code;drop'), 'code format');
if (failures) { console.error(failures + ' FAILED'); process.exit(1); } console.log('all green');
process.exit(0);
