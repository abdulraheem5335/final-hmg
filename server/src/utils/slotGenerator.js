const { timeToMinutes, minutesToTime } = require('./time');

/**
 * Generates candidate appointment slots for a single branch/day and marks
 * each as available or not, based on opening hours, existing bookings,
 * and (if the date is today) a minimum-notice cutoff.
 *
 * This is a pure function: it does not touch the database or the clock
 * directly, which makes it straightforward to unit test.
 *
 * @param {object} params
 * @param {boolean} params.isClosed - branch is closed this day
 * @param {string} [params.openTime] - "HH:MM", required if !isClosed
 * @param {string} [params.closeTime] - "HH:MM", required if !isClosed
 * @param {number} params.totalDurationMinutes - combined duration of the selected services
 * @param {Array<{startTime: string, endTime: string}>} [params.existingBookings] - "HH:MM" ranges that block the branch (pending/confirmed only — caller filters status)
 * @param {number} [params.slotIntervalMinutes=15] - granularity of candidate start times
 * @param {number} [params.bufferMinutes=0] - gap kept between back-to-back appointments
 * @param {boolean} [params.isToday=false] - whether the requested date is "today" in branch timezone
 * @param {number} [params.nowMinutes=0] - current minutes-since-midnight in branch timezone (only used if isToday)
 * @param {number} [params.minNoticeMinutes=30] - minimum lead time required for same-day bookings
 * @returns {Array<{ time: string, available: boolean, reason?: string }>}
 */
function generateSlots({
  isClosed,
  openTime,
  closeTime,
  totalDurationMinutes,
  existingBookings = [],
  slotIntervalMinutes = 15,
  bufferMinutes = 0,
  isToday = false,
  nowMinutes = 0,
  minNoticeMinutes = 30,
}) {
  if (isClosed) return [];
  if (!totalDurationMinutes || totalDurationMinutes <= 0) {
    throw new Error('totalDurationMinutes must be a positive number.');
  }

  const open = timeToMinutes(openTime);
  const close = timeToMinutes(closeTime);
  if (close <= open) {
    throw new Error(`closeTime (${closeTime}) must be after openTime (${openTime}).`);
  }

  const blockedRanges = existingBookings.map((b) => ({
    start: timeToMinutes(b.startTime),
    end: timeToMinutes(b.endTime),
  }));

  const earliestBookable = isToday ? nowMinutes + minNoticeMinutes : -Infinity;

  const slots = [];
  for (let start = open; start + totalDurationMinutes <= close; start += slotIntervalMinutes) {
    const end = start + totalDurationMinutes;

    let available = true;
    let reason;

    if (start < earliestBookable) {
      available = false;
      reason = 'past_cutoff';
    } else {
      const overlaps = blockedRanges.some(
        (r) => start < r.end + bufferMinutes && end + bufferMinutes > r.start
      );
      if (overlaps) {
        available = false;
        reason = 'booked';
      }
    }

    slots.push(available ? { time: minutesToTime(start), available: true } : { time: minutesToTime(start), available: false, reason });
  }

  return slots;
}

/** Groups a flat slot list into Morning (<12:00) / Afternoon (12:00-16:59) / Evening (>=17:00) buckets. */
function groupSlotsByPeriod(slots) {
  const groups = { morning: [], afternoon: [], evening: [] };
  for (const slot of slots) {
    const mins = timeToMinutes(slot.time);
    if (mins < 12 * 60) groups.morning.push(slot);
    else if (mins < 17 * 60) groups.afternoon.push(slot);
    else groups.evening.push(slot);
  }
  return groups;
}

module.exports = { generateSlots, groupSlotsByPeriod };
