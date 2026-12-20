/** The shapes the backend sends. They mirror server/src/modules/contacts/contacts.types.ts. */

export interface Tag {
  id: string;
  name: string;
}

/** A tag in the tag list, with how many contacts carry it. */
export interface TagWithCount extends Tag {
  contactCount: number;
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  /** The address of a profile picture, or null to show initials. */
  avatarUrl: string | null;
  tags: Tag[];
  /** Sent back with every edit so the server can detect a stale form. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type SortField = 'name' | 'createdAt' | 'company';
export type SortOrder = 'asc' | 'desc';

export interface ContactPage {
  items: Contact[];
  pageInfo: { nextCursor: string | null; prevCursor: string | null };
  /** How many contacts the search and filters match, on every page. */
  total: { count: number };
}

export interface ContactChanges {
  firstName?: string;
  lastName?: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
}

/** What the server needs to create a contact. Everything but the names is optional. */
export interface NewContact {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  company?: string;
}

/** One contact of an import: a new contact, optionally with the names of its tags. */
export interface ImportContact extends NewContact {
  tags?: string[];
}

/** What the server did with one batch of an import. Positions count from 0. */
export interface ImportResult {
  created: number;
  /** Rows skipped because their email is already used. */
  duplicates: number[];
  /** Rows the server did not accept, with the reason per field. */
  invalid: { index: number; fields: Record<string, string> }[];
}

/** One entry of the workspace-wide feed: an activity plus the name of its contact. */
export interface WorkspaceActivity extends Activity {
  contactName: string;
}

/** A page of the feed. `nextBefore` asks for the page of older entries; null at the end. */
export interface WorkspaceActivityPage {
  items: WorkspaceActivity[];
  nextBefore: string | null;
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
  /** Only when tagging "everything that matches": true while more batches remain. */
  hasMore?: boolean;
}
