const Service = require('../models/Service');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { uniqueSlug } = require('../utils/slugify');

// GET /api/services?category=Hair&includeInactive=true (includeInactive only honored for authenticated admins)
const listServices = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category) filter.category = req.query.category;

  const isAdmin = Boolean(req.user);
  if (!isAdmin || req.query.includeInactive !== 'true') {
    filter.isActive = true;
  }

  const services = await Service.find(filter).sort({ category: 1, sortOrder: 1, name: 1 });
  res.json({ success: true, data: services });
});

const getService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) throw ApiError.notFound('This service could not be found.');
  res.json({ success: true, data: service });
});

const createService = asyncHandler(async (req, res) => {
  const slug = await uniqueSlug(Service, req.body.name);
  const service = await Service.create({ ...req.body, slug });
  res.status(201).json({ success: true, data: service });
});

const updateService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) throw ApiError.notFound('This service could not be found.');

  const updates = { ...req.body };
  if (updates.name && updates.name !== service.name) {
    updates.slug = await uniqueSlug(Service, updates.name, service._id);
  }

  Object.assign(service, updates);
  await service.save();
  res.json({ success: true, data: service });
});

// Soft-delete: deactivate rather than destroy, so historical bookings keep
// a meaningful service name/price snapshot and reports don't break.
const deleteService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) throw ApiError.notFound('This service could not be found.');
  service.isActive = false;
  await service.save();
  res.json({ success: true, data: { message: 'Service deactivated.', service } });
});

module.exports = { listServices, getService, createService, updateService, deleteService };
