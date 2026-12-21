export interface Tag {
  id: string;
  name: string;
}

/** A tag in the tag list, with how many contacts carry it. */
export interface TagWithCount extends Tag {
  contactCount: number;
}

/** A row of the contacts table, in the shape the API returns it. */
export interface ContactRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  /** The address of a profile picture, or null to show initials. */
  avatarUrl: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Contact extends ContactRecord {
  tags: Tag[];
}

/** The fields a user is allowed to edit. */
export type ContactChanges = Partial<
  Pick<ContactRecord, 'firstName' | 'lastName' | 'email' | 'phone' | 'company'>
>;

export type SortField = 'name' | 'createdAt' | 'company';

export interface ContactFilters {
  q?: string;
  tagId?: string;
  company?: string;
  /** Days as "2026-01-31", both included. */
  createdFrom?: string;
  createdTo?: string;
  /** The zone those days are cut in, like "Asia/Kolkata". Left out means UTC. */
  timeZone?: string;
  noEmail?: boolean;
  noPhone?: boolean;
  /** Only contacts that do not have this tag yet. Used when tagging in batches. */
  withoutTagId?: string;
}

export interface ContactPage {
  items: Contact[];
  pageInfo: { nextCursor: string | null; prevCursor: string | null };
  /** How many contacts the filters match, on every page. */
  total: { count: number };
}
