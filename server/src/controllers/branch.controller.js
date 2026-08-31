const Branch = require('../models/Branch');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { uniqueSlug } = require('../utils/slugify');
const { getDayOfWeekInTZ, getDateStringInTZ } = require('../utils/time');
const { canAccessBranch, isBranchScoped } = require('../utils/branchScope');
const env = require('../config/env');

// Fields a branch admin (non-superadmin) may change on THEIR OWN branch
// only - day-to-day operational details, not identity/location facts.
// Renaming, relocating, or deactivating a branch stays superadmin-only.
const BRANCH_ADMIN_EDITABLE_FIELDS = ['openingHours', 'phone', 'whatsapp'];

const listBranches = asyncHandler(async (req, res) => {
  const filter = {};
  const isAdmin = Boolean(req.user);
  if (!isAdmin || req.query.includeInactive !== 'true') {
    filter.isActive = true;
  }

  const branches = await Branch.find(filter).sort({ name: 1 });

  // Attach a computed "openToday" / "opensAt" summary the frontend can show
  // directly on branch cards, e.g. "Open today · 10:00 AM – 10:00 PM".
  const now = new Date();
  const todayIdx = getDayOfWeekInTZ(now, env.timezone);
  const enriched = branches.map((b) => {
    const today = b.openingHours.find((d) => d.day === todayIdx);
    return {
      ...b.toObject(),
      today: today ? { isClosed: today.isClosed, open: today.open, close: today.close } : null,
    };
  });

  res.json({ success: true, data: enriched });
});

const getBranch = asyncHandler(async (req, res) => {
  const branch = await Branch.findById(req.params.id);
  if (!branch) throw ApiError.notFound('This branch could not be found.');
  res.json({ success: true, data: branch });
});

const DEFAULT_HOURS = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, isClosed: false, open: '10:00', close: '22:00' }));

const createBranch = asyncHandler(async (req, res) => {
  const slug = await uniqueSlug(Branch, req.body.name);
  const openingHours = req.body.openingHours && req.body.openingHours.length === 7 ? req.body.openingHours : DEFAULT_HOURS;
  const branch = await Branch.create({ ...req.body, openingHours, slug });
  res.status(201).json({ success: true, data: branch });
});

// PATCH /api/branches/:id
// Superadmin: full update, any branch (name/address/hours/isActive/etc).
// Branch-scoped (admin/staff): may update ONLY their own branch, and
// only the operational fields in BRANCH_ADMIN_EDITABLE_FIELDS - not
// name, address, slug, or isActive. Route-level auth only requires
// requireAuth (see branch.routes.js) precisely because this permission
// is conditional on "is it your own branch", which can't be expressed
// as a static role check.
const updateBranch = asyncHandler(async (req, res) => {
  const branch = await Branch.findById(req.params.id);
  if (!branch) throw ApiError.notFound('This branch could not be found.');

  let updates = { ...req.body };

  if (isBranchScoped(req.user)) {
    if (!canAccessBranch(req.user, branch._id)) {
      throw ApiError.notFound('This branch could not be found.');
    }
    const attemptedOutOfScope = Object.keys(updates).some((key) => !BRANCH_ADMIN_EDITABLE_FIELDS.includes(key));
    if (attemptedOutOfScope) {
      throw ApiError.forbidden(
        `Your account can only update ${BRANCH_ADMIN_EDITABLE_FIELDS.join(', ')} for your own branch.`
      );
    }
  }

  if (updates.name && updates.name !== branch.name) {
    updates.slug = await uniqueSlug(Branch, updates.name, branch._id);
  }

  Object.assign(branch, updates);
  await branch.save();
  res.json({ success: true, data: branch });
});

const deleteBranch = asyncHandler(async (req, res) => {
  const branch = await Branch.findById(req.params.id);
  if (!branch) throw ApiError.notFound('This branch could not be found.');
  branch.isActive = false;
  await branch.save();
  res.json({ success: true, data: { message: 'Branch deactivated.', branch } });
});

module.exports = { listBranches, getBranch, createBranch, updateBranch, deleteBranch };
