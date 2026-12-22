'use strict';

/*
 * review.js — operator CLI for the tasks rail (run as the service user, env loaded):
 *
 *   node src/actions/review.js list                 # queued submissions
 *   node src/actions/review.js approve <id|all>     # approve → the reward joins the LUVdrip tally
 *   node src/actions/review.js reject <id> [note]
 *   node src/actions/review.js sweep                # credit shares approved automatically, now
 *
 * On the VPS:  sudo -u luv -H bash -lc 'cd ~/DeltaVerse/shambaluv/auth &&
 *   set -a && . /home/luv/DeltaVerse/deploy/web2/luv.env && set +a && node src/actions/review.js list'
 */

const { payoutSweep, approveSubmission, rejectSubmission, listSubmissions } = require('./index');

const LUV = (wei) => (BigInt(wei || 0) / 10n ** 18n).toLocaleString('en-US') + ' LUV';

async function main() {
  const [cmd, arg, ...note] = process.argv.slice(2);
  if (cmd === 'list') {
    const rows = await listSubmissions(['queued', 'approved', 'failed'], 500);
    if (!rows.length) console.log('nothing awaiting review ❤');
    for (const x of rows) {
      console.log(`#${x.id} [${x.status}] ${x.action}/${x.platform} ${x.identity_key} ${x.proof_url}${x.shared_by ? ` (also sent by ${x.shared_by} other)` : ''}`);
    }
  } else if (cmd === 'approve') {
    const ids = arg === 'all' ? (await listSubmissions(['queued', 'approved', 'failed'], 500)).map((x) => x.id) : [Number(arg)];
    if (!ids.length) console.log('nothing to approve');
    for (const id of ids) {
      const out = await approveSubmission(id, 'cli');
      console.log(out.ok ? `#${id} credited ${LUV(out.amount)}` : `#${id} not credited: ${out.error}`);
    }
  } else if (cmd === 'reject') {
    const out = await rejectSubmission(Number(arg), note.join(' '), 'cli');
    console.log(out.ok ? `rejected #${arg}` : `#${arg}: ${out.error}`);
  } else if (cmd === 'sweep') {
    await payoutSweep();
    console.log('sweep complete');
  } else {
    console.log('usage: review.js list | approve <id|all> | reject <id> [note] | sweep');
  }
  process.exit(0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
