const { z } = require('zod');
const { timeString } = require('./common');

const openingHourSchema = z.object({
  day: z.number().int().min(0).max(6),
  isClosed: z.boolean().optional().default(false),
  open: timeString.optional().default('10:00'),
  close: timeString.optional().default('22:00'),
});

const branchBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(100).optional().default('Sargodha'),
  phone: z.string().trim().max(30).optional().default(''),
  whatsapp: z.string().trim().max(30).optional().default(''),
  openingHours: z
    .array(openingHourSchema)
    .length(7, 'Provide opening hours for all 7 days of the week.')
    .refine((arr) => new Set(arr.map((d) => d.day)).size === 7, 'Each day (0-6) must appear exactly once.'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  googleMapsUrl: z.string().trim().max(500).optional().default(''),
  image: z.string().trim().max(1000).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

const branchPatchSchema = branchBodySchema.partial();

module.exports = { branchBodySchema, branchPatchSchema };
