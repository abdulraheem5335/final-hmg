const FAQ = require('../models/FAQ');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listFaqs = asyncHandler(async (req, res) => {
  const filter = {};
  if (!req.user || req.query.includeInactive !== 'true') filter.isActive = true;

  const faqs = await FAQ.find(filter).sort({ order: 1, createdAt: 1 });
  res.json({ success: true, data: faqs });
});

const createFaq = asyncHandler(async (req, res) => {
  const faq = await FAQ.create(req.body);
  res.status(201).json({ success: true, data: faq });
});

const updateFaq = asyncHandler(async (req, res) => {
  const faq = await FAQ.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!faq) throw ApiError.notFound('This FAQ could not be found.');
  res.json({ success: true, data: faq });
});

const deleteFaq = asyncHandler(async (req, res) => {
  const faq = await FAQ.findByIdAndDelete(req.params.id);
  if (!faq) throw ApiError.notFound('This FAQ could not be found.');
  res.json({ success: true, data: { message: 'FAQ removed.' } });
});

module.exports = { listFaqs, createFaq, updateFaq, deleteFaq };
