import type { Activity } from '../../api/types';
import { FIELDS } from '../contact-detail/formLogic';

const labelFor = (field: string) => FIELDS.find(({ name }) => name === field)?.label ?? field;

/** Turns one activity record into the sentences shown in the activity list. */
export function describeActivity(activity: Activity): string[] {
  const { type, details } = activity;
  if (type === 'TAG_ADDED') return [`Tag "${details.tagName}" added`];
  if (type === 'TAG_REMOVED') return [`Tag "${details.tagName}" removed`];

  const lines = Object.entries(details.changes ?? {}).map(([field, { from, to }]) => {
    const label = labelFor(field);
    if (to === null) return `${label} cleared`;
    if (from === null) return `${label} set to "${to}"`;
    return `${label} changed from "${from}" to "${to}"`;
  });
  return lines.length > 0 ? lines : ['Contact updated'];
}
