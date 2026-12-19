export interface Tag {
  id: string;
  name: string;
}

/** A row of the contacts table, in the shape the API returns it. */
export interface ContactRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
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

export type SortField = 'name' | 'createdAt';

export interface ContactFilters {
  q?: string;
  tagId?: string;
  company?: string;
}

export interface ContactPage {
  items: Contact[];
  pageInfo: { nextCursor: string | null; prevCursor: string | null };
  /** `isCapped` means "at least this many": we stop counting at the cap. */
  total: { count: number; isCapped: boolean };
}
