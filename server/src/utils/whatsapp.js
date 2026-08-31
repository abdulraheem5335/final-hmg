const { formatFriendlyTime } = require('./time');

/**
 * Builds a wa.me deep link that pre-fills a professional booking-confirmation
 * message. The WhatsApp number always comes from Settings/env, never
 * hardcoded in the frontend.
 */
function buildBookingWhatsAppLink({ whatsappNumber, branchName, serviceNames, dateLabel, startTime, customerName, customerPhone, bookingNumber }) {
  const digitsOnly = String(whatsappNumber || '').replace(/[^\d]/g, '');

  const lines = [
    'Assalam-o-Alaikum HMG by Salman,',
    '',
    "I'd like to book an appointment.",
    '',
    'Branch:',
    branchName,
    '',
    'Services:',
    ...serviceNames,
    '',
    'Date:',
    dateLabel,
    '',
    'Time:',
    formatFriendlyTime(startTime),
    '',
    'Name:',
    customerName,
    '',
    'Phone:',
    customerPhone,
    '',
    'Booking ID:',
    bookingNumber,
  ];

  const text = encodeURIComponent(lines.join('\n'));
  return digitsOnly ? `https://wa.me/${digitsOnly}?text=${text}` : null;
}

module.exports = { buildBookingWhatsAppLink };
