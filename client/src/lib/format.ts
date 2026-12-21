/** The viewer's zone, like "Asia/Kolkata". Sent with date filters so days match what is shown. */
export const LOCAL_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * "12 Jan 2026". A plain day such as "2026-01-12" is read as local time; JavaScript would
 * otherwise read it as midnight UTC, which is the day before in the Americas.
 */
export const formatDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** "12 Jan 2026, 14:05" */
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "just now", "5 minutes ago", "yesterday"; the plain date once it is over 30 days old. */
export function formatRelative(iso: string, now = Date.now()) {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return relative.format(-hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days <= 30) return relative.format(-days, 'day');
  return formatDate(iso);
}

/** "PP" for Priya Patel. Shown in the round avatar. */
export const initials = (firstName: string, lastName: string) =>
  ((firstName[0] ?? '') + (lastName[0] ?? '')).toUpperCase();

/**
 * A colour hue (0 to 359) worked out from the text, so the same tag or person always
 * gets the same colour without storing one.
 */
export function hueFor(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}
