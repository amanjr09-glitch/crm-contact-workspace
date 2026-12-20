import { describe, expect, it } from 'vitest';
import { formatDate, formatRelative, hueFor, initials } from './format';

const now = new Date('2026-06-15T12:00:00Z').getTime();
const ago = (ms: number) => new Date(now - ms).toISOString();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatRelative', () => {
  it('says "just now" for the last minute', () => {
    expect(formatRelative(ago(20_000), now)).toBe('just now');
  });

  it('counts minutes, hours and days', () => {
    expect(formatRelative(ago(5 * MINUTE), now)).toBe('5 minutes ago');
    expect(formatRelative(ago(3 * HOUR), now)).toBe('3 hours ago');
    expect(formatRelative(ago(1 * DAY), now)).toBe('yesterday');
    expect(formatRelative(ago(6 * DAY), now)).toBe('6 days ago');
  });

  it('switches to the date after 30 days', () => {
    expect(formatRelative(ago(45 * DAY), now)).toContain('2026');
  });
});

describe('initials', () => {
  it('takes the first letter of each name, in capitals', () => {
    expect(initials('priya', 'patel')).toBe('PP');
  });
});

describe('hueFor', () => {
  it('gives the same hue for the same text, between 0 and 359', () => {
    expect(hueFor('VIP')).toBe(hueFor('VIP'));
    expect(hueFor('VIP')).toBeGreaterThanOrEqual(0);
    expect(hueFor('VIP')).toBeLessThan(360);
  });

  it('gives different texts different hues', () => {
    expect(hueFor('VIP')).not.toBe(hueFor('Lead'));
  });
});

describe('formatDate', () => {
  it('shows a plain day ("2026-01-31") as that day, whatever the time zone', () => {
    expect(formatDate('2026-01-31')).toContain('31');
    expect(formatDate('2026-01-31')).toContain('2026');
  });
});
