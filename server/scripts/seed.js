/**
 * Seed script for HMG by Salman.
 *
 * BRANCHES below are the real HMG by Salman locations (name, address,
 * phone, Google Maps link) as pulled from the business's live Google
 * Business Profile listings. Two gaps in that source data are flagged
 * inline where they occur:
 *   - Opening TIME (only closing time - "11pm" - is shown on the public
 *     listing for most branches) is assumed as 10:00 unless you correct
 *     it via /admin > Branches.
 *   - City Branch has no phone number and no street address on its
 *     Maps listing (only a Plus Code) - both are left blank/approximate
 *     and should be filled in via /admin before launch.
 * Services/pricing are still PLACEHOLDER data (not sourced from the
 * client) - see the "REPLACE BEFORE LAUNCH" checklist in README.md.
 *
 * This script ALSO seeds a realistic spread of demo bookings, customers,
 * notifications, reviews and gallery images so every admin page (Bookings,
 * Calendar, Customers, Dashboard, Reviews, Gallery) has something to test
 * against out of the box - including bookings dated today, so the
 * Dashboard's "Today" figures aren't just zeros on a fresh install. All of
 * this demo activity is clearly fabricated (not real customers) and is
 * safe to delete from /admin, or wipe entirely with `npm run seed:destroy`.
 *
 * Usage:
 *   npm run seed            seed/update baseline + demo data (safe to re-run)
 *   npm run seed:destroy    wipe all collections, then exit (no reseed)
 */

require('dotenv').config();
const mongoose = require('mongoose');
const env = require('../src/config/env');

const User = require('../src/models/User');
const Branch = require('../src/models/Branch');
const Service = require('../src/models/Service');
const FAQ = require('../src/models/FAQ');
const Setting = require('../src/models/Setting');
const Booking = require('../src/models/Booking');
const Customer = require('../src/models/Customer');
const Review = require('../src/models/Review');
const Gallery = require('../src/models/Gallery');
const Notification = require('../src/models/Notification');

const { slugify } = require('../src/utils/slugify');
const generateBookingNumber = require('../src/utils/generateBookingNumber');
const { syncCustomerStats } = require('../src/utils/customerStats');
const { getDateStringInTZ, timeToMinutes, minutesToTime, formatFriendlyDate } = require('../src/utils/time');

const DEFAULT_HOURS = (openHour = 10, closeHour = 22) =>
  [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    isClosed: false,
    open: `${String(openHour).padStart(2, '0')}:00`,
    close: `${String(closeHour).padStart(2, '0')}:00`,
  }));

/** "0314 1455003" -> "923141455003" (local 03xxxxxxxxx -> 92xxxxxxxxxx WhatsApp format). */
function toWhatsapp(localPhone) {
  const digits = String(localPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('92') ? digits : `92${digits.replace(/^0/, '')}`;
}

// Real branches, from the business's Google Maps listings (pulled Aug 2026).
// Star ratings noted in comments are from that listing for reference only -
// there's no field to store them (Branch has no rating field; on-site
// reviews live in the Review collection instead, see DEMO_REVIEWS below).
const BRANCHES = [
  {
    // 4.8 stars (177 reviews) on Google
    name: 'HMG by Salman — New Satellite Town',
    address: 'Shop No. 2, Abdullah Centre, Block W, New Satellite Town, Sargodha, 40100',
    city: 'Sargodha',
    phone: '03141455003',
    openingHours: DEFAULT_HOURS(10, 23), // listing shows "Closes 11 pm"; opening time assumed - confirm
    googleMapsUrl:
      'https://www.google.com/maps/dir//Shop+No.2,+HMG+by+Salman+-+New+Satellite+Town+Sargodha,+Abdullah+Centre,+Block+W+New+Satellite+Town,+Sargodha,+40100/data=!4m6!4m5!1m1!4e2!1m2!1m1!1s0x3921774e02261deb:0x3e8d1290e7aad25c?sa=X&ved=1t:57443&ictx=111',
    isActive: true,
  },
  {
    // 4.9 stars (470 reviews) on Google
    name: 'HMG by Salman — Executive Branch',
    address: 'Katchehry, GPO Chowk, Club Road, Sargodha, 40100',
    city: 'Sargodha',
    phone: '03141455003',
    openingHours: DEFAULT_HOURS(10, 23), // listing shows "Closes 11 pm"; opening time assumed - confirm
    googleMapsUrl:
      'https://www.google.com/maps/dir//HMG+by+Salman+-+Executive+Branch+(SGD),+Katchehry,+GPO+Chowk,+Club+Road,+Road,+Sargodha,+40100/data=!4m6!4m5!1m1!4e2!1m2!1m1!1s0x39217772ad3ca21f:0x5cfee343d29366d8?sa=X&ved=1t:57443&ictx=111',
    isActive: true,
  },
  {
    // 5.0 stars (360 reviews) on Google
    name: 'HMG by Salman — Premium Branch',
    address: "Shop 27, Sundar Business Complex, behind McDonald's, Mansoorabad, Sargodha, 40100",
    city: 'Sargodha',
    phone: '03141455003',
    openingHours: DEFAULT_HOURS(10, 22), // hours not shown on listing at all - PLACEHOLDER, confirm with client
    googleMapsUrl:
      "https://www.google.com/maps/dir//27,+HMG+by+Salman+-+Premium+Branch+(SGD),+Sundar+Business+Complex,+behind+McDonald's,+Mansoorabad,+Sargodha,+40100/data=!4m6!4m5!1m1!4e2!1m2!1m1!1s0x3921777db211b3b7:0x6b9f5e273a66d31b?sa=X&ved=1t:57443&ictx=111",
    isActive: true,
  },
  {
    // 4.9 stars (249 reviews) on Google
    name: 'HMG by Salman — City Branch',
    // Only a Plus Code + block was on the listing (no street address, no
    // phone number) - PLACEHOLDER, replace with the real street address
    // and phone via /admin before launch.
    address: '3MQ6+6J8, 10 Block, Sargodha, 40100',
    city: 'Sargodha',
    phone: '',
    openingHours: DEFAULT_HOURS(10, 22), // hours not shown on listing - PLACEHOLDER, confirm with client
    googleMapsUrl:
      'https://www.google.com/maps/dir//3MQ6%2B6J8+HMG+by+Salman+-+City+Branch,+10+Block,+Sargodha/data=!4m6!4m5!1m1!4e2!1m2!1m1!1s0x39217700009715dd:0xad499a46999ba00?sa=X&ved=1t:57443&ictx=111',
    isActive: true,
  },
  {
    // 4.7 stars (78 reviews) on Google
    name: 'HMG by Salman — SLW Road',
    address: 'Main Silanwali Road, opposite Society Colony, Model Park, Sargodha, 40100',
    city: 'Sargodha',
    phone: '03196155003',
    openingHours: DEFAULT_HOURS(10, 23), // listing shows "Closes 11 pm"; opening time assumed - confirm
    googleMapsUrl:
      'https://www.google.com/maps/dir//HMG+by+Salman-+SLW+Road+Sargodha,+Main+Silanwali,+Road,+opposite+Society+Colony,+Model+Park,+Sargodha,+40100/data=!4m6!4m5!1m1!4e2!1m2!1m1!1s0x3921771dd36e145b:0xfddad49062411bb4?sa=X&ved=1t:57443&ictx=111',
    isActive: true,
  },
];

const PLACEHOLDER_SERVICES = [
  { name: 'Signature Cut', category: 'Hair', description: 'Precision haircut tailored to your style.', price: 1500, duration: 45, sortOrder: 1 },
  { name: 'Classic Trim', category: 'Hair', description: 'A clean, low-maintenance tidy-up.', price: 900, duration: 30, sortOrder: 2 },
  { name: 'Skin Fade', category: 'Hair', description: 'Sharp, blended fade down to the skin.', price: 1800, duration: 50, sortOrder: 3 },
  { name: 'Beard Sculpt', category: 'Beard', description: 'Shape and define your beard line.', price: 800, duration: 30, sortOrder: 1 },
  { name: 'Beard Trim', category: 'Beard', description: 'Quick maintenance trim.', price: 500, duration: 20, sortOrder: 2 },
  { name: 'Hot Towel Shave', category: 'Shave', description: 'Traditional straight-razor shave with hot towels.', price: 1200, duration: 40, sortOrder: 1 },
  { name: 'Express Shave', category: 'Shave', description: 'A fast, clean shave for a tight schedule.', price: 700, duration: 20, sortOrder: 2 },
  { name: 'Facial Cleanup', category: 'Skin', description: 'Deep cleanse and refresh for tired skin.', price: 1500, duration: 35, sortOrder: 1 },
  { name: 'Signature Grooming Package', category: 'Packages', description: 'Signature Cut + Beard Sculpt + Hot Towel Shave.', price: 3200, duration: 110, sortOrder: 1 },
];

const PLACEHOLDER_FAQS = [
  { question: 'Do I need to book in advance, or can I walk in?', answer: 'Walk-ins are welcome when a chair is free, but booking ahead guarantees your preferred time and barber.', order: 1 },
  { question: 'What payment methods do you accept?', answer: 'We accept cash at all branches. Confirm card/mobile wallet support with your local branch. (PLACEHOLDER — confirm with client)', order: 2 },
  { question: 'Can I cancel or reschedule my appointment?', answer: 'Yes, appointments can be cancelled or rescheduled from your confirmation message or by contacting the branch directly.', order: 3 },
  { question: 'Do you offer services for kids?', answer: 'PLACEHOLDER — confirm with client whether kids\u2019 cuts are offered and at what price.', order: 4 },
];

// Fictional demo customers used only to populate test bookings below.
// "Abdur Raheem" matches whatever you may have already booked by hand
// while testing the public site - reusing that phone number just means
// his customer record picks up a fuller history instead of forking a
// second demo entry.
const DEMO_CUSTOMERS = [
  { name: 'Abdur Raheem', phone: '03024441077' },
  { name: 'Bilal Ahmed', phone: '03011234567' },
  { name: 'Hassan Raza', phone: '03219876543' },
  { name: 'Usman Tariq', phone: '03331122334' },
  { name: 'Fahad Sheikh', phone: '03215566778' },
  { name: 'Zeeshan Iqbal', phone: '03451239988' },
];

// customer/branch below are indexes into DEMO_CUSTOMERS / BRANCHES.
// offsetDays: negative = N days ago, 0 = today, positive = N days from now.
const DEMO_BOOKING_SPECS = [
  // --- Past (last ~20 days) - mostly completed, one no-show, one cancelled ---
  { customer: 0, branch: 0, services: ['Facial Cleanup'], offsetDays: -20, startTime: '12:15', status: 'completed', source: 'website' },
  { customer: 1, branch: 1, services: ['Skin Fade', 'Beard Sculpt'], offsetDays: -18, startTime: '15:00', status: 'completed', source: 'whatsapp' },
  { customer: 2, branch: 2, services: ['Signature Grooming Package'], offsetDays: -15, startTime: '11:00', status: 'completed', source: 'phone' },
  { customer: 3, branch: 4, services: ['Classic Trim'], offsetDays: -12, startTime: '17:30', status: 'completed', source: 'website' },
  { customer: 4, branch: 3, services: ['Hot Towel Shave'], offsetDays: -10, startTime: '13:00', status: 'completed', source: 'admin' },
  { customer: 5, branch: 0, services: ['Beard Trim', 'Express Shave'], offsetDays: -9, startTime: '16:00', status: 'no_show', source: 'website', cancelReason: 'Customer did not show up for the appointment.' },
  { customer: 1, branch: 1, services: ['Signature Cut'], offsetDays: -7, startTime: '12:00', status: 'completed', source: 'whatsapp' },
  { customer: 2, branch: 2, services: ['Beard Sculpt'], offsetDays: -5, startTime: '10:30', status: 'cancelled', source: 'phone', cancelReason: 'Customer requested cancellation - schedule conflict.' },
  { customer: 0, branch: 0, services: ['Signature Cut', 'Beard Trim'], offsetDays: -3, startTime: '14:00', status: 'completed', source: 'website' },
  // --- Today - so the Dashboard's "Today" figures aren't zero on a fresh seed ---
  { customer: 3, branch: 4, services: ['Skin Fade'], offsetDays: 0, startTime: '11:00', status: 'confirmed', source: 'website' },
  { customer: 4, branch: 1, services: ['Express Shave', 'Beard Trim'], offsetDays: 0, startTime: '14:30', status: 'pending', source: 'whatsapp' },
  { customer: 5, branch: 3, services: ['Facial Cleanup'], offsetDays: 0, startTime: '17:00', status: 'confirmed', source: 'phone' },
  // --- Upcoming - for testing the Calendar / booking list forward in time ---
  { customer: 0, branch: 2, services: ['Hot Towel Shave'], offsetDays: 2, startTime: '12:00', status: 'confirmed', source: 'website' },
  { customer: 1, branch: 0, services: ['Signature Grooming Package'], offsetDays: 4, startTime: '11:30', status: 'pending', source: 'whatsapp' },
  { customer: 2, branch: 4, services: ['Classic Trim', 'Beard Trim'], offsetDays: 8, startTime: '16:00', status: 'confirmed', source: 'admin' },
  { customer: 3, branch: 1, services: ['Skin Fade', 'Beard Sculpt'], offsetDays: 14, startTime: '10:00', status: 'pending', source: 'website' },
];
const DEMO_BOOKING_NOTE_TAG = '(seed demo data - safe to delete)';

const DEMO_REVIEWS = [
  { customerName: 'Ahmed Raza', rating: 5, reviewText: 'Best fade in Sargodha, hands down. The barber really listened to what I wanted and the shop is spotless.', isApproved: true },
  { customerName: 'Sana Malik', rating: 5, reviewText: 'Booked online in under a minute and was seen right on time. Loved the hot towel shave.', isApproved: true },
  { customerName: 'Waqas Ali', rating: 4, reviewText: 'Great service overall, just wish there was a bit more parking near the Executive branch.', isApproved: true },
  { customerName: 'Imran Sheikh', rating: 5, reviewText: 'Been coming here for two years. Consistent quality every single time.', isApproved: false },
  { customerName: 'Tayyab Hussain', rating: 4, reviewText: 'Good haircut, friendly staff. Would recommend to anyone looking for a proper barber.', isApproved: false },
];

const DEMO_GALLERY = [
  { imageUrl: 'https://picsum.photos/seed/hmg-hair-1/800/600', altText: 'Fresh signature haircut finished at HMG by Salman', category: 'Hair', order: 1 },
  { imageUrl: 'https://picsum.photos/seed/hmg-fade-1/800/600', altText: 'Sharp skin fade with clean blend', category: 'Fade', order: 1 },
  { imageUrl: 'https://picsum.photos/seed/hmg-beard-1/800/600', altText: 'Beard sculpting in progress', category: 'Beard', order: 1 },
  { imageUrl: 'https://picsum.photos/seed/hmg-shave-1/800/600', altText: 'Traditional hot towel shave setup', category: 'Shave', order: 1 },
  { imageUrl: 'https://picsum.photos/seed/hmg-interior-1/800/600', altText: 'HMG by Salman branch interior', category: 'Interior', order: 1 },
  { imageUrl: 'https://picsum.photos/seed/hmg-interior-2/800/600', altText: 'Waiting area and reception', category: 'Interior', order: 2 },
];

async function seed() {
  await mongoose.connect(env.mongoUri);
  console.log(`[seed] Connected to ${env.mongoUri}`);

  const destroy = process.argv.includes('--destroy');
  if (destroy) {
    await Promise.all([
      User.deleteMany({}),
      Branch.deleteMany({}),
      Service.deleteMany({}),
      FAQ.deleteMany({}),
      Booking.deleteMany({}),
      Customer.deleteMany({}),
      Review.deleteMany({}),
      Gallery.deleteMany({}),
      Notification.deleteMany({}),
    ]);
    console.log('[seed] All seeded collections wiped (Settings left intact). Exiting without reseeding.');
    await mongoose.disconnect();
    return;
  }

  // --- Admin user -----------------------------------------------------
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@hmgbysalman.com').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = new User({ name: 'Salman (Owner)', email: adminEmail, role: 'superadmin' });
    await admin.setPassword(adminPassword);
    await admin.save();
    console.log(`[seed] Created admin user: ${adminEmail} / ${adminPassword}`);
    console.log('[seed] IMPORTANT: sign in and change this password immediately.');
  } else {
    console.log(`[seed] Admin user already exists: ${adminEmail}`);
  }

  // --- Branches ---------------------------------------------------------
  const branchDocs = [];
  for (const b of BRANCHES) {
    const slug = slugify(b.name);
    const doc = await Branch.findOneAndUpdate(
      { slug },
      { ...b, slug, whatsapp: toWhatsapp(b.phone) },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    branchDocs.push(doc);
  }
  console.log(`[seed] Upserted ${BRANCHES.length} real branches from the Google Business listings.`);

  // The original scaffold seeded a second "University Road" branch that
  // isn't one of the real HMG locations above. Deactivate (not delete) it
  // so it drops off the public site while any bookings/history already
  // tied to it from earlier testing stay intact.
  const retiredResult = await Branch.updateOne({ slug: 'hmg-by-salman-university-road' }, { isActive: false });
  if (retiredResult.matchedCount) {
    console.log('[seed] Deactivated the old placeholder "University Road" branch (not a real HMG location).');
  }

  // --- Branch admin users -------------------------------------------------
  const branchAdminPassword = process.env.SEED_BRANCH_ADMIN_PASSWORD || 'ChangeMe123!';
  for (const branch of branchDocs) {
    const email = `${branch.slug}@hmgbysalman.com`;
    let branchAdmin = await User.findOne({ email });
    if (!branchAdmin) {
      branchAdmin = new User({ name: `${branch.name} (Branch Admin)`, email, role: 'admin', branch: branch._id });
      await branchAdmin.setPassword(branchAdminPassword);
      await branchAdmin.save();
      console.log(`[seed] Created branch admin: ${email} / ${branchAdminPassword} -> ${branch.name}`);
    } else if (!branchAdmin.branch || String(branchAdmin.branch) !== String(branch._id)) {
      branchAdmin.branch = branch._id;
      await branchAdmin.save();
      console.log(`[seed] Attached existing admin account ${email} to ${branch.name}.`);
    } else {
      console.log(`[seed] Branch admin already exists: ${email}`);
    }
  }
  console.log('[seed] IMPORTANT: sign in as each branch admin and change its password immediately.');

  // --- Services -----------------------------------------------------
  for (const s of PLACEHOLDER_SERVICES) {
    const slug = slugify(s.name);
    await Service.findOneAndUpdate({ slug }, { ...s, slug, isActive: true }, { upsert: true, new: true, setDefaultsOnInsert: true });
  }
  console.log(`[seed] Upserted ${PLACEHOLDER_SERVICES.length} services (PLACEHOLDER pricing - confirm with client).`);

  // --- FAQs -----------------------------------------------------------
  const existingFaqCount = await FAQ.countDocuments();
  if (existingFaqCount === 0) {
    await FAQ.insertMany(PLACEHOLDER_FAQS);
    console.log(`[seed] Inserted ${PLACEHOLDER_FAQS.length} starter FAQs.`);
  } else {
    console.log('[seed] FAQs already exist, skipping.');
  }

  // --- Settings ---------------------------------------------------------
  const settings = await Setting.getSingleton();
  settings.businessName = settings.businessName || 'HMG by Salman';
  settings.phone = settings.phone || '03141455003';
  settings.whatsapp = settings.whatsapp || env.whatsappNumber || toWhatsapp('03141455003');
  settings.currency = 'PKR';
  settings.timezone = 'Asia/Karachi';
  await settings.save();
  console.log('[seed] Settings ensured.');
  const tz = settings.timezone;

  // --- Demo bookings, customers & notifications --------------------------
  // Tagged via DEMO_BOOKING_NOTE_TAG so re-running `npm run seed` never
  // duplicates them, even though this collection may already contain real
  // bookings you created by hand while testing the public site.
  const existingDemoBookings = await Booking.countDocuments({ notes: DEMO_BOOKING_NOTE_TAG });
  if (existingDemoBookings === 0) {
    const serviceDocs = await Service.find({ name: { $in: PLACEHOLDER_SERVICES.map((s) => s.name) } }).lean();
    const serviceByName = new Map(serviceDocs.map((s) => [s.name, s]));
    const dateFromOffset = (offsetDays) => {
      const d = new Date();
      d.setDate(d.getDate() + offsetDays);
      return getDateStringInTZ(d, tz);
    };

    let created = 0;
    for (const spec of DEMO_BOOKING_SPECS) {
      const branch = branchDocs[spec.branch];
      const customer = DEMO_CUSTOMERS[spec.customer];
      const services = spec.services.map((name) => serviceByName.get(name)).filter(Boolean);
      if (!branch || services.length !== spec.services.length) continue; // guard against a renamed/removed service or branch

      const totalDuration = services.reduce((sum, s) => sum + s.duration, 0);
      const totalPrice = services.reduce((sum, s) => sum + s.price, 0);
      const endTime = minutesToTime(timeToMinutes(spec.startTime) + totalDuration);
      const date = dateFromOffset(spec.offsetDays);

      const bookingNumber = await generateBookingNumber();
      const booking = await Booking.create({
        bookingNumber,
        customer: { name: customer.name, phone: customer.phone, email: '' },
        branch: branch._id,
        services: services.map((s) => ({ service: s._id, name: s.name, price: s.price, duration: s.duration })),
        date,
        startTime: spec.startTime,
        endTime,
        totalPrice,
        totalDuration,
        notes: DEMO_BOOKING_NOTE_TAG,
        status: spec.status,
        source: spec.source,
        cancelReason: spec.cancelReason,
      });

      await Notification.create({
        type: 'new_booking',
        message: `New booking ${booking.bookingNumber} - ${customer.name} at ${branch.name}, ${formatFriendlyDate(date)}.`,
        relatedBooking: booking._id,
        branch: branch._id,
        isRead: spec.offsetDays <= -7,
      });
      created += 1;
    }

    for (const customer of DEMO_CUSTOMERS) {
      await syncCustomerStats(customer.phone, customer.name);
    }

    console.log(`[seed] Created ${created} demo bookings (past/today/upcoming, mixed statuses) across ${DEMO_CUSTOMERS.length} demo customers, plus matching notifications.`);
  } else {
    console.log('[seed] Demo bookings already exist, skipping (run `npm run seed:destroy` first to reset all data).');
  }

  // --- Demo reviews -------------------------------------------------------
  const existingReviewCount = await Review.countDocuments();
  if (existingReviewCount === 0) {
    await Review.insertMany(
      DEMO_REVIEWS.map((r, i) => ({ ...r, date: new Date(Date.now() - (i + 1) * 4 * 24 * 60 * 60 * 1000) }))
    );
    console.log(`[seed] Inserted ${DEMO_REVIEWS.length} demo reviews (mix of approved/pending, so the Reviews admin page has something to moderate).`);
  } else {
    console.log('[seed] Reviews already exist, skipping.');
  }

  // --- Demo gallery images -------------------------------------------------
  const existingGalleryCount = await Gallery.countDocuments();
  if (existingGalleryCount === 0) {
    await Gallery.insertMany(DEMO_GALLERY);
    console.log(`[seed] Inserted ${DEMO_GALLERY.length} placeholder gallery images (stock photos, NOT real HMG work - replace via /admin before launch).`);
  } else {
    console.log('[seed] Gallery already has images, skipping.');
  }

  console.log('\n[seed] Done. Reminder: branches are now real HMG data (see gaps flagged above); services/reviews/gallery/demo bookings are still test content.');
  console.log('[seed] See README.md \u2192 "Before you launch" for the full replace-before-launch checklist.\n');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
