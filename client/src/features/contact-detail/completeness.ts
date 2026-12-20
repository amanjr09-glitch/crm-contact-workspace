import type { Contact } from '../../api/types';

export interface Completeness {
  /** 0 to 100. */
  percent: number;
  steps: { label: string; done: boolean }[];
}

/**
 * How complete a contact's record is, for the checklist on the profile page.
 * Worked out from the contact itself: nothing extra is stored for it.
 */
export function completeness(contact: Contact): Completeness {
  const steps = [
    { label: 'Add an email address', done: contact.email !== null },
    { label: 'Add a phone number', done: contact.phone !== null },
    { label: 'Add a company', done: contact.company !== null },
    { label: 'Add at least one tag', done: contact.tags.length > 0 },
  ];
  const done = steps.filter((step) => step.done).length;
  return { percent: Math.round((done / steps.length) * 100), steps };
}
