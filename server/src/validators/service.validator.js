const { z } = require('zod');
const { SERVICE_CATEGORIES } = require('../models/Service');

const serviceBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().default(''),
  category: z.enum(SERVICE_CATEGORIES),
  price: z.number().min(0).max(1000000),
  duration: z.number().int().min(5).max(480),
  image: z.string().trim().max(1000).optional().default(''),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().optional().default(0),
});

const servicePatchSchema = serviceBodySchema.partial();

module.exports = { serviceBodySchema, servicePatchSchema };
