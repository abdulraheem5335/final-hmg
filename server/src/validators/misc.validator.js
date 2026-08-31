const { z } = require('zod');
const { GALLERY_CATEGORIES } = require('../models/Gallery');

const galleryBodySchema = z.object({
  imageUrl: z.string().trim().min(3).max(1000),
  altText: z.string().trim().min(2).max(200),
  category: z.enum(GALLERY_CATEGORIES),
  order: z.number().int().optional().default(0),
  isActive: z.boolean().optional().default(true),
});
const galleryPatchSchema = galleryBodySchema.partial();

const reviewBodySchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  rating: z.number().int().min(1).max(5),
  reviewText: z.string().trim().min(2).max(1000),
  date: z.string().optional(),
  isApproved: z.boolean().optional().default(false),
});
const reviewPatchSchema = reviewBodySchema.partial();

const faqBodySchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(3).max(2000),
  isActive: z.boolean().optional().default(true),
  order: z.number().int().optional().default(0),
});
const faqPatchSchema = faqBodySchema.partial();

const settingsBodySchema = z.object({
  businessName: z.string().trim().min(2).max(150).optional(),
  phone: z.string().trim().max(30).optional(),
  whatsapp: z.string().trim().max(30).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
  instagram: z.string().trim().max(200).optional(),
  bookingRules: z
    .object({
      minNoticeMinutes: z.number().int().min(0).max(1440).optional(),
      maxAdvanceDays: z.number().int().min(1).max(365).optional(),
      slotIntervalMinutes: z.number().int().min(5).max(120).optional(),
      bufferMinutes: z.number().int().min(0).max(120).optional(),
    })
    .optional(),
  cancellationPolicy: z.string().trim().max(1000).optional(),
  currency: z.string().trim().max(10).optional(),
  timezone: z.string().trim().max(50).optional(),
  content: z
    .object({
      hero: z
        .object({
          headline: z.string().trim().max(300).optional(),
          description: z.string().trim().max(500).optional(),
          ctaPrimaryLabel: z.string().trim().max(60).optional(),
          ctaSecondaryLabel: z.string().trim().max(60).optional(),
        })
        .optional(),
      story: z
        .object({
          title: z.string().trim().max(150).optional(),
          description: z.string().trim().max(500).optional(),
          image: z.string().trim().max(1000).optional(),
        })
        .optional(),
    })
    .optional(),
});

module.exports = {
  galleryBodySchema,
  galleryPatchSchema,
  reviewBodySchema,
  reviewPatchSchema,
  faqBodySchema,
  faqPatchSchema,
  settingsBodySchema,
};
