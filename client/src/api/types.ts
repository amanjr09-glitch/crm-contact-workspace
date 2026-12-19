/** The shapes the backend sends. They mirror server/src/modules/contacts/contacts.types.ts. */

export interface Tag {
  id: string;
  name: string;
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  tags: Tag[];
  /** Sent back with every edit so the server can detect a stale form. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type SortField = 'name' | 'createdAt';
export type SortOrder = 'asc' | 'desc';

export interface ContactPage {
  items: Contact[];
  pageInfo: { nextCursor: string | null; prevCursor: string | null };
  /** `isCapped` means "at least this many". */
  total: { count: number; isCapped: boolean };
}

export interface ContactChanges {
  firstName?: string;
  lastName?: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
}

export type ActivityType = 'CONTACT_UPDATED' | 'TAG_ADDED' | 'TAG_REMOVED';

export interface Activity {
  id: string;
  contactId: string;
  type: ActivityType;
  details: {
    /** Present on CONTACT_UPDATED. */
    changes?: Record<string, { from: string | null; to: string | null }>;
    /** Present on TAG_ADDED and TAG_REMOVED. */
    tagName?: string;
  };
  createdAt: string;
}

export interface BulkTagResult {
  tag: Tag;
  requested: number;
  added: number;
  alreadyTagged: number;
  notFound: string[];
}
