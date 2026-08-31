/** Parses "HH:MM" (24h) into minutes since midnight. */
function timeToMinutes(hhmm) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) throw new Error(`Invalid time string: "${hhmm}". Expected "HH:MM".`);
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Invalid time string: "${hhmm}".`);
  }
  return hours * 60 + minutes;
}

/** Formats minutes since midnight back into "HH:MM" (24h, zero-padded). */
function minutesToTime(totalMinutes) {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Formats a "HH:MM" 24h string as a friendly 12h label, e.g. "19:30" -> "7:30 PM". */
function formatFriendlyTime(hhmm) {
  const mins = timeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/** Returns the day-of-week index (0=Sun..6=Sat) for a Date, in a given IANA timezone. */
function getDayOfWeekInTZ(date, timeZone) {
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(date);
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[weekday];
}

/** Returns "YYYY-MM-DD" for a Date, in a given IANA timezone. */
function getDateStringInTZ(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}`;
}

/** Returns minutes-since-midnight for "now" in a given IANA timezone. */
function getNowMinutesInTZ(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return parseInt(lookup.hour, 10) * 60 + parseInt(lookup.minute, 10);
}

/** Returns the day-of-week index (0=Sun..6=Sat) for a "YYYY-MM-DD" string, timezone-agnostic. */
function getDayOfWeekFromDateString(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Friendly label for a "YYYY-MM-DD" string, e.g. "Saturday, 22 August". */
function formatFriendlyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
}

module.exports = {
  timeToMinutes,
  minutesToTime,
  formatFriendlyTime,
  getDayOfWeekInTZ,
  getDateStringInTZ,
  getNowMinutesInTZ,
  getDayOfWeekFromDateString,
  formatFriendlyDate,
};
