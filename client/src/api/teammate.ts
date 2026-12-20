import { request } from './client';
import type { Contact } from './types';

/**
 * A pretend teammate's edit, used by the simulator. The teammate is pretend but the edit
 * is real: it loads the contact and saves a change through the same API as everyone
 * else. Its requests are marked `raw`, so the simulator's own failures and delays do not
 * apply to them.
 */

const NAMES = ['Meera', 'Arjun', 'Sofia', 'Daniel', 'Yuki', 'Omar'];
const COMPANIES = [
  'Acme Corp',
  'Globex',
  'Initech',
  'Northwind Traders',
  'Umbra Security',
  'Vertex Pharma',
];

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)]!;

export interface TeammateEdit {
  contactId: string;
  /** For example: "Meera changed the company". */
  note: string;
}

/** Returns null when the contact does not exist or the save did not go through. */
export async function teammateEdit(contactId: string): Promise<TeammateEdit | null> {
  try {
    const contact = await request<Contact>(`/api/contacts/${contactId}`, { raw: true });
    const who = pick(NAMES);
    // Either a different company, or a new phone number.
    const changes =
      Math.random() < 0.6
        ? { company: pick(COMPANIES.filter((company) => company !== contact.company)) }
        : { phone: `+1 (415) 555-${String(Math.floor(Math.random() * 10_000)).padStart(4, '0')}` };

    await request<Contact>(`/api/contacts/${contactId}`, {
      method: 'PATCH',
      body: { version: contact.version, ...changes },
      raw: true,
    });
    return { contactId, note: `${who} changed the ${'company' in changes ? 'company' : 'phone'}` };
  } catch {
    // Somebody else saved in between, or the contact is gone. A teammate just moves on.
    return null;
  }
}
