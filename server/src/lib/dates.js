// Date helpers. All "date" values are local calendar dates in YYYY-MM-DD form.
// We deliberately avoid UTC conversions so activity days stay correct for the user.

export function pad(n) {
  return String(n).padStart(2, '0');
}

/** Format a JS Date (local) to YYYY-MM-DD. */
export function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parse YYYY-MM-DD into a local Date at midnight. */
export function parseDateStr(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayStr() {
  return toDateStr(new Date());
}

export function isValidDateStr(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseDateStr(s).getTime());
}

export function isValidTime(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** 0 = Sunday ... 6 = Saturday (JS getDay). */
export function weekdayOf(dateStr) {
  return parseDateStr(dateStr).getDay();
}

export function addDays(dateStr, n) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function monthRange(year, month) {
  const start = `${year}-${pad(month)}-01`;
  const end = `${year}-${pad(month)}-${pad(daysInMonth(year, month))}`;
  return { start, end };
}

/** Iterate each date string from start to end inclusive. */
export function eachDate(start, end) {
  const out = [];
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 1000) {
    out.push(cur);
    cur = addDays(cur, 1);
    guard++;
  }
  return out;
}

export function startOfWeek(dateStr, weekStart = 1) {
  const d = parseDateStr(dateStr);
  const day = d.getDay();
  const diff = (day - weekStart + 7) % 7;
  d.setDate(d.getDate() - diff);
  return toDateStr(d);
}
