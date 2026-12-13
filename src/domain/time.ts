const BASE_MINUTES = 480; // 8:00 AM

export function parseTimeToMinutes(t: string): number {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(t.trim());
  if (!match) {
    throw new Error(`Invalid time format: "${t}"`);
  }

  const [, hourStr, minuteStr, periodRaw] = match;
  const period = periodRaw.toUpperCase();
  let hour = parseInt(hourStr, 10);
  const minute = parseInt(minuteStr, 10);

  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) {
    throw new Error(`Invalid time values: "${t}"`);
  }

  // 12-hour clock traps:
  //   12:00 AM → 0:00 (midnight)
  //   12:00 PM → 12:00 (noon)
  //   1:00 PM  → 13:00
  if (hour === 12) {
    hour = 0;
  }
  if (period === 'PM') {
    hour += 12;
  }

  return hour * 60 + minute - BASE_MINUTES;
}

export function formatMinutesToTime(m: number): string {
  const total = m + BASE_MINUTES;
  let hour24 = Math.floor(total / 60) % 24;
  const minute = ((total % 60) + 60) % 60;

  // Normalize negatives (e.g. -480 → 12:00 AM)
  if (hour24 < 0) {
    hour24 += 24;
  }

  const period = hour24 >= 12 ? 'PM' : 'AM';
  let hour12 = hour24 % 12;
  if (hour12 === 0) {
    hour12 = 12;
  }

  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}