const Review = require('../models/Review');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// Public callers only ever see approved reviews. Admins (req.user set) can
// pass includeUnapproved=true to see everything in the admin dashboard.
const listReviews = asyncHandler(async (req, res) => {
  const filter = {};
  if (!req.user || req.query.includeUnapproved !== 'true') filter.isApproved = true;

  const reviews = await Review.find(filter).sort({ date: -1 });
  res.json({ success: true, data: reviews });
});

const createReview = asyncHandler(async (req, res) => {
  const review = await Review.create(req.body);
  res.status(201).json({ success: true, data: review });
});

const updateReview = asyncHandler(async (req, res) => {
  const review = await Review.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!review) throw ApiError.notFound('This review could not be found.');
  res.json({ success: true, data: review });
});

const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findByIdAndDelete(req.params.id);
  if (!review) throw ApiError.notFound('This review could not be found.');
  res.json({ success: true, data: { message: 'Review removed.' } });
});

module.exports = { listReviews, createReview, updateReview, deleteReview };
