const Setting = require('../models/Setting');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/settings - public subset only (never leak internal booking-rule
// tuning knobs or anything sensitive to the storefront).
const getPublicSettings = asyncHandler(async (req, res) => {
  const s = await Setting.getSingleton();
  res.json({
    success: true,
    data: {
      businessName: s.businessName,
      phone: s.phone,
      whatsapp: s.whatsapp,
      email: s.email,
      instagram: s.instagram,
      currency: s.currency,
      timezone: s.timezone,
      cancellationPolicy: s.cancellationPolicy,
      bookingRules: {
        minNoticeMinutes: s.bookingRules.minNoticeMinutes,
        maxAdvanceDays: s.bookingRules.maxAdvanceDays,
      },
      content: s.content,
    },
  });
});

// GET /api/settings/admin - full document, admin only
const getAdminSettings = asyncHandler(async (req, res) => {
  const s = await Setting.getSingleton();
  res.json({ success: true, data: s });
});

// PATCH /api/settings - admin only, deep-merges provided fields
const updateSettings = asyncHandler(async (req, res) => {
  const s = await Setting.getSingleton();

  const body = req.body;
  const simpleFields = ['businessName', 'phone', 'whatsapp', 'email', 'instagram', 'cancellationPolicy', 'currency', 'timezone'];
  for (const field of simpleFields) {
    if (body[field] !== undefined) s[field] = body[field];
  }
  if (body.bookingRules) Object.assign(s.bookingRules, body.bookingRules);
  if (body.content?.hero) Object.assign(s.content.hero, body.content.hero);
  if (body.content?.story) Object.assign(s.content.story, body.content.story);

  await s.save();
  res.json({ success: true, data: s });
});

module.exports = { getPublicSettings, getAdminSettings, updateSettings };
