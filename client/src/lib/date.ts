export function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function toDateStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDateStr(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayStr() {
  return toDateStr(new Date());
}

export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatLong(dateStr: string) {
  const d = parseDateStr(dateStr);
  return `${WEEKDAY_LONG[d.getDay()]}, ${d.getDate()} ${MONTH_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatMedium(dateStr: string) {
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShort(dateStr: string) {
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}

export function formatMonthYear(year: number, month: number) {
  return `${MONTH_LONG[month - 1]} ${year}`;
}

export function formatMonthKey(year: number, month: number) {
  return `${year}-${pad(month)}`;
}

export function parseMonthKey(key: string) {
  const [y, m] = key.split('-').map(Number);
  return { year: y, month: m };
}

export function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

/** Convert 24h "HH:MM" to "hh:mm AM/PM". */
export function formatTime12(time: string) {
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${pad(hour)}:${pad(m)} ${suffix}`;
}

/**
 * Build a 6x7 calendar matrix for the given month.
 * Week starts on Monday (index 1 by default).
 */
export function calendarMatrix(year: number, month: number, weekStart = 1) {
  const first = new Date(year, month - 1, 1);
  const offset = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(year, month - 1, 1 - offset);
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({ date: toDateStr(d), inMonth: d.getMonth() === month - 1 });
  }
  return cells;
}

export function weekdayHeaders(weekStart = 1) {
  return Array.from({ length: 7 }, (_, i) => WEEKDAY_SHORT[(i + weekStart) % 7]);
}

export function currencySymbol(code: string) {
  switch (code) {
    case 'INR':
      return '₹';
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    default:
      return code + ' ';
  }
}

export function formatMoney(amount: number, currency = 'INR') {
  const symbol = currencySymbol(currency);
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? '-' : ''}${symbol}${formatted}`;
}
