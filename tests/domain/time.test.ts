import { describe, it, expect } from 'vitest';
import { parseTimeToMinutes, formatMinutesToTime } from '../../src/domain/time';

describe('parseTimeToMinutes', () => {
  it('parses 12-hour times relative to the 8:00 AM base', () => {
    expect(parseTimeToMinutes('8:00 AM')).toBe(0);
    expect(parseTimeToMinutes('8:30 AM')).toBe(30);
    expect(parseTimeToMinutes('12:00 PM')).toBe(240);
    expect(parseTimeToMinutes('1:15 PM')).toBe(315);
  });

  it('handles midnight (12:00 AM) relative to the 8 AM base', () => {
    // 12:00 AM is 8 hours before 8:00 AM → -480.
    expect(parseTimeToMinutes('12:00 AM')).toBe(-480);
  });

  it('documents current behavior for invalid input', () => {
    // Characterization only — capture what the prototype does today, do not fix.
    // Replace `toThrow` with `toBe(<sentinel>)` if the prototype returns a value instead.
    expect(() => parseTimeToMinutes('not a time')).toThrow();
  });
});

describe('formatMinutesToTime', () => {
  it('formats minutes back into 12-hour prototype strings', () => {
    expect(formatMinutesToTime(0)).toBe('8:00 AM');
    expect(formatMinutesToTime(30)).toBe('8:30 AM');
    expect(formatMinutesToTime(240)).toBe('12:00 PM');
    expect(formatMinutesToTime(315)).toBe('1:15 PM');
    expect(formatMinutesToTime(-480)).toBe('12:00 AM');
  });
});