const { z } = require('zod');

// Accepts 03001234567 or +923001234567 (Pakistani mobile numbers).
const pakistaniPhone = z
  .string()
  .trim()
  .regex(/^(\+92|0)3\d{9}$/, 'Enter a valid Pakistani mobile number, e.g. 03001234567.');

const objectId = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'That ID looks malformed.');

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.');

const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:MM (24h) format.');

module.exports = { pakistaniPhone, objectId, dateString, timeString };
