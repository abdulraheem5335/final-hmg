/**
 * One-off backfill for the `Customer.branches` field added alongside the
 * branch-scoped RBAC change (see server/src/models/Customer.js and
 * utils/customerStats.js).
 *
 * Customer.branches is normally kept in sync automatically whenever a
 * booking is created or changes status (utils/customerStats.js). But any
 * Customer document that already existed before this field was added
 * won't have it populated until the next booking event touches that
 * customer - which could be a while for a repeat-but-infrequent client.
 * Until then, a branch admin's customer list (filtered by
 * Customer.branches) would incorrectly show that customer as having no
 * branch, i.e. invisible to every branch admin.
 *
 * This script resyncs every existing customer once, from the Booking
 * collection (the source of truth), so nobody is missing from a branch
 * admin's list on day one. Safe to re-run - it's the same recompute
 * logic that already runs continuously in normal operation.
 *
 * Usage:
 *   node scripts/backfill-customer-branches.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const env = require('../src/config/env');
const Customer = require('../src/models/Customer');
const { syncCustomerStats } = require('../src/utils/customerStats');

async function run() {
  await mongoose.connect(env.mongoUri);
  console.log(`[backfill] Connected to ${env.mongoUri}`);

  const customers = await Customer.find({}).select('phone name').lean();
  console.log(`[backfill] Resyncing ${customers.length} existing customer record(s)...`);

  let done = 0;
  for (const c of customers) {
    // eslint-disable-next-line no-await-in-loop
    await syncCustomerStats(c.phone, c.name);
    done += 1;
    if (done % 50 === 0) console.log(`[backfill] ${done}/${customers.length}...`);
  }

  console.log(`[backfill] Done. ${done} customer record(s) now have Customer.branches populated.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('[backfill] Failed:', err);
  process.exit(1);
});
