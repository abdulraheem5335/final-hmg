const Gallery = require('../models/Gallery');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listGallery = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category) filter.category = req.query.category;
  if (!req.user || req.query.includeInactive !== 'true') filter.isActive = true;

  const images = await Gallery.find(filter).sort({ category: 1, order: 1, createdAt: -1 });
  res.json({ success: true, data: images });
});

const createGalleryImage = asyncHandler(async (req, res) => {
  const image = await Gallery.create(req.body);
  res.status(201).json({ success: true, data: image });
});

const updateGalleryImage = asyncHandler(async (req, res) => {
  const image = await Gallery.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!image) throw ApiError.notFound('This image could not be found.');
  res.json({ success: true, data: image });
});

const deleteGalleryImage = asyncHandler(async (req, res) => {
  const image = await Gallery.findByIdAndDelete(req.params.id);
  if (!image) throw ApiError.notFound('This image could not be found.');
  res.json({ success: true, data: { message: 'Image removed.' } });
});

module.exports = { listGallery, createGalleryImage, updateGalleryImage, deleteGalleryImage };
