const test = require('node:test');
const assert = require('node:assert/strict');
const { generateSlots, groupSlotsByPeriod } = require('../src/utils/slotGenerator');
const { timeToMinutes, minutesToTime, formatFriendlyTime, getDayOfWeekFromDateString } = require('../src/utils/time');

test('generateSlots: closed day returns no slots', () => {
  const slots = generateSlots({ isClosed: true, totalDurationMinutes: 30 });
  assert.deepEqual(slots, []);
});

test('generateSlots: basic open day, no existing bookings, all slots available', () => {
  const slots = generateSlots({
    isClosed: false,
    openTime: '10:00',
    closeTime: '11:00',
    totalDurationMinutes: 30,
    slotIntervalMinutes: 30,
  });
  // 10:00 and 10:30 are the only starts where start+30 <= 11:00
  assert.deepEqual(slots.map((s) => s.time), ['10:00', '10:30']);
  assert.ok(slots.every((s) => s.available));
});

test('generateSlots: a booked range blocks overlapping slots only', () => {
  const slots = generateSlots({
    isClosed: false,
    openTime: '10:00',
    closeTime: '12:00',
    totalDurationMinutes: 30,
    slotIntervalMinutes: 30,
    existingBookings: [{ startTime: '10:30', endTime: '11:00' }],
  });
  const map = Object.fromEntries(slots.map((s) => [s.time, s.available]));
  assert.equal(map['10:00'], true); // 10:00-10:30 does not overlap 10:30-11:00
  assert.equal(map['10:30'], false); // exact overlap
  assert.equal(map['11:00'], true); // starts exactly when the booking ends
  assert.equal(map['11:30'], true);
});

test('generateSlots: partial overlap is still blocked', () => {
  const slots = generateSlots({
    isClosed: false,
    openTime: '10:00',
    closeTime: '12:00',
    totalDurationMinutes: 45,
    slotIntervalMinutes: 15,
    existingBookings: [{ startTime: '10:30', endTime: '11:00' }],
  });
  const map = Object.fromEntries(slots.map((s) => [s.time, s.available]));
  // 10:15-11:00 overlaps 10:30-11:00 -> blocked
  assert.equal(map['10:15'], false);
  // 10:00-10:45 overlaps 10:30-11:00 -> blocked
  assert.equal(map['10:00'], false);
  // 11:00-11:45 starts exactly when booking ends -> free
  assert.equal(map['11:00'], true);
});

test('generateSlots: buffer minutes extend the blocked window on both sides', () => {
  const slots = generateSlots({
    isClosed: false,
    openTime: '10:00',
    closeTime: '12:00',
    totalDurationMinutes: 30,
    slotIntervalMinutes: 15,
    bufferMinutes: 15,
    existingBookings: [{ startTime: '10:30', endTime: '11:00' }],
  });
  const map = Object.fromEntries(slots.map((s) => [s.time, s.available]));
  // 11:00 starts exactly when booking ends, but a 15 min buffer should block it
  assert.equal(map['11:00'], false);
  // 11:15 is 15 min after the booking ends -> just outside the buffer -> free
  assert.equal(map['11:15'], true);
});

test('generateSlots: same-day cutoff blocks past & too-soon slots', () => {
  const slots = generateSlots({
    isClosed: false,
    openTime: '09:00',
    closeTime: '18:00',
    totalDurationMinutes: 30,
    slotIntervalMinutes: 30,
    isToday: true,
    nowMinutes: timeToMinutes('11:00'),
    minNoticeMinutes: 30,
  });
  const map = Object.fromEntries(slots.map((s) => [s.time, s.available]));
  assert.equal(map['10:30'], false); // in the past relative to "now"
  assert.equal(map['11:00'], false); // now, but inside the notice window
  assert.equal(map['11:30'], true); // exactly at the notice cutoff
  assert.equal(map['12:00'], true);
});

test('generateSlots: throws on invalid duration', () => {
  assert.throws(() => generateSlots({ isClosed: false, openTime: '10:00', closeTime: '12:00', totalDurationMinutes: 0 }));
});

test('generateSlots: throws when close is before open', () => {
  assert.throws(() =>
    generateSlots({ isClosed: false, openTime: '18:00', closeTime: '10:00', totalDurationMinutes: 30 })
  );
});

test('groupSlotsByPeriod: buckets correctly at boundaries', () => {
  const slots = [
    { time: '09:00', available: true },
    { time: '11:59', available: true },
    { time: '12:00', available: true },
    { time: '16:59', available: true },
    { time: '17:00', available: true },
    { time: '21:00', available: true },
  ];
  const groups = groupSlotsByPeriod(slots);
  assert.deepEqual(groups.morning.map((s) => s.time), ['09:00', '11:59']);
  assert.deepEqual(groups.afternoon.map((s) => s.time), ['12:00', '16:59']);
  assert.deepEqual(groups.evening.map((s) => s.time), ['17:00', '21:00']);
});

test('time helpers: round-trip and formatting', () => {
  assert.equal(timeToMinutes('09:05'), 545);
  assert.equal(minutesToTime(545), '09:05');
  assert.equal(formatFriendlyTime('19:30'), '7:30 PM');
  assert.equal(formatFriendlyTime('00:00'), '12:00 AM');
  assert.equal(formatFriendlyTime('12:00'), '12:00 PM');
});

test('time helpers: rejects malformed time strings', () => {
  assert.throws(() => timeToMinutes('25:00'));
  assert.throws(() => timeToMinutes('9:5'));
  assert.throws(() => timeToMinutes('not-a-time'));
});

test('getDayOfWeekFromDateString matches known calendar days', () => {
  // 2026-08-22 is a Saturday
  assert.equal(getDayOfWeekFromDateString('2026-08-22'), 6);
  // 2026-08-16 is a Sunday
  assert.equal(getDayOfWeekFromDateString('2026-08-16'), 0);
});
