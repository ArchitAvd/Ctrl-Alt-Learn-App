// Dates are plain local "YYYY-MM-DD" strings; arithmetic goes through UTC noon so clock changes cannot shift a day.
const pad = (n: number) => String(n).padStart(2, '0');
export const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const utc = (s: string) => new Date(`${s}T12:00:00Z`);
export const addDays = (s: string, n: number) => {
  const d = utc(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** 0 = Sunday */
export const weekday = (s: string) => utc(s).getUTCDay();
export const weekStart = (s: string) => addDays(s, -((weekday(s) + 6) % 7));
export const weekDates = (s: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(s), i));
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayOfMonth = (s: string) => Number(s.slice(8));
export const shortDate = (s: string) => `${dayOfMonth(s)} ${MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3)}`;
export const longDate = (s: string) => `${DAY_LONG[weekday(s)]}, ${dayOfMonth(s)} ${MONTHS[Number(s.slice(5, 7)) - 1]}`;
