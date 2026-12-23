const BASE_MINUTES = 480; // 8:00 AM
const MIN_MS = 60_000;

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

  if (hour === 12) hour = 0;
  if (period === 'PM') hour += 12;

  return hour * 60 + minute - BASE_MINUTES;
}

export function formatMinutesToTime(m: number): string {
  const total = m + BASE_MINUTES;
  let hour24 = Math.floor(total / 60) % 24;
  const minute = ((total % 60) + 60) % 60;

  if (hour24 < 0) hour24 += 24;

  const period = hour24 >= 12 ? 'PM' : 'AM';
  let hour12 = hour24 % 12;
  if (hour12 === 0) hour12 = 12;

  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function formatTimestamp(ts: number, format: '12h' | '24h'): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) {
    return '—';
  }
  const d = new Date(ts);
  const h24 = d.getUTCHours();
  const m = d.getUTCMinutes();

  if (format === '24h') {
    return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const period = h24 >= 12 ? 'PM' : 'AM';
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function computeDurationMins(startTs: number, endTs: number): number {
  if (
    !Number.isFinite(startTs) ||
    !Number.isFinite(endTs) ||
    endTs <= startTs
  ) {
    return 0;
  }
  return Math.round(((endTs - startTs) / MIN_MS) * 10) / 10;
}