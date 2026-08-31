const { z } = require('zod');
const { pakistaniPhone, objectId, dateString, timeString } = require('./common');

const createBookingSchema = z.object({
  branch: objectId,
  services: z.array(objectId).min(1, 'Select at least one service.').max(10, 'Select at most 10 services.'),
  date: dateString,
  startTime: timeString,
  customer: z.object({
    name: z.string().trim().min(2, 'Enter the full name.').max(80),
    phone: pakistaniPhone,
    email: z.union([z.string().trim().email('Enter a valid email address.'), z.literal('')]).optional(),
  }),
  notes: z.string().trim().max(500).optional().default(''),
  source: z.enum(['website', 'whatsapp', 'phone', 'admin']).optional().default('website'),
});

const updateBookingStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'completed', 'cancelled', 'no_show']),
  cancelReason: z.string().trim().max(300).optional(),
});

const rescheduleBookingSchema = z.object({
  date: dateString,
  startTime: timeString,
});

// Booking numbers (HMG-YYYYMMDD-001, 002, ...) are sequential and therefore
// guessable, so the guest lookup endpoint always requires the phone used at
// booking time alongside the number - see lookupBooking in the controller.
const lookupBookingSchema = z.object({
  bookingNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^HMG-\d{8}-\d{3}$/, 'Enter a booking number like HMG-20260823-001.'),
  phone: pakistaniPhone,
});

const availabilityQuerySchema = z.object({
  branch: objectId,
  date: dateString,
  services: z
    .string()
    .min(1, 'Provide at least one service id.')
    .transform((s) => s.split(',').map((x) => x.trim()))
    .refine((arr) => arr.every((id) => /^[0-9a-fA-F]{24}$/.test(id)), 'One or more service IDs look malformed.'),
});

module.exports = {
  createBookingSchema,
  updateBookingStatusSchema,
  rescheduleBookingSchema,
  lookupBookingSchema,
  availabilityQuerySchema,
};
