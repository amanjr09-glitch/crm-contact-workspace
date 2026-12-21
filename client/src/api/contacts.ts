import { LOCAL_TIME_ZONE } from '../lib/format';
import { getSimulator } from '../lib/simulatorSettings';
import { BASE_URL, request } from './client';
import { teammateEdit } from './teammate';
import type {
  Activity,
  BulkTagResult,
  Contact,
  ContactChanges,
  ContactPage,
  ImportContact,
  ImportResult,
  WorkspaceActivityPage,
  NewContact,
  SortField,
  SortOrder,
  TagWithCount,
} from './types';

/** One function per backend endpoint. Nothing here knows about React. */

export interface ListContactsParams {
  q?: string;
  company?: string;
  tagId?: string;
  createdFrom?: string;
  createdTo?: string;
  noEmail?: boolean;
  noPhone?: boolean;
  sort?: SortField;
  order?: SortOrder;
  cursor?: string;
  limit?: number;
}

export function listContacts(params: ListContactsParams, signal?: AbortSignal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    // Empty text and switched-off filters are simply left out of the request.
    if (value !== undefined && value !== '' && value !== false) query.set(key, String(value));
  }
  // The table shows local dates, so a date filter is cut at local midnight too.
  if (params.createdFrom || params.createdTo) query.set('timeZone', LOCAL_TIME_ZONE);
  return request<ContactPage>(`/api/contacts?${query}`, { signal });
}

export const getContact = (id: string, signal?: AbortSignal) =>
  request<Contact>(`/api/contacts/${id}`, { signal });

export const createContact = (contact: NewContact) =>
  request<Contact>('/api/contacts', { method: 'POST', body: contact });

/** Sends one batch of an import (the server takes at most 500 rows per request). */
export const importContacts = (contacts: ImportContact[]) =>
  request<ImportResult>('/api/contacts/import', { method: 'POST', body: { contacts } });

/**
 * `version` is the version the form was loaded with. A stale one is rejected with 409.
 *
 * With the simulator's "conflicts" dial turned up, a pretend teammate sometimes saves
 * this contact a moment before this request goes out, which makes it stale for real.
 * `raw` skips that (and the simulated network), for the simulator's own saves.
 */
export async function updateContact(
  id: string,
  version: number,
  changes: ContactChanges,
  options: { raw?: boolean } = {},
) {
  if (!options.raw && Math.random() < getSimulator().conflictRate) await teammateEdit(id);
  return request<Contact>(`/api/contacts/${id}`, {
    method: 'PATCH',
    body: { version, ...changes },
    raw: options.raw,
  });
}

/** One page of every contact's changes, newest first; `before` continues from an older one. */
export const getWorkspaceActivity = (before: string | null, signal?: AbortSignal) =>
  request<WorkspaceActivityPage>(`/api/activity?limit=50${before ? `&before=${before}` : ''}`, {
    signal,
  });

export const getActivity = (contactId: string, signal?: AbortSignal) =>
  request<{ items: Activity[] }>(`/api/contacts/${contactId}/activity`, { signal }).then(
    (response) => response.items,
  );

export const listTags = (signal?: AbortSignal) =>
  request<{ items: TagWithCount[] }>('/api/tags', { signal }).then((response) => response.items);

/** Every company name once, for the filter's pick list. */
export const listCompanies = (signal?: AbortSignal) =>
  request<{ items: string[] }>('/api/companies', { signal }).then((response) => response.items);

export const addTag = (contactId: string, name: string) =>
  request<Contact>(`/api/contacts/${contactId}/tags`, { method: 'POST', body: { name } });

export const removeTag = (contactId: string, tagId: string) =>
  request<Contact>(`/api/contacts/${contactId}/tags/${tagId}`, { method: 'DELETE' });

/** Which contacts a bulk action applies to: ticked rows, or everything the filters match. */
export type BulkTarget = { contactIds: string[] } | { filter: Record<string, string> };

export const bulkAddTag = (target: BulkTarget, name: string) =>
  request<BulkTagResult>('/api/contacts/bulk/tags', {
    method: 'POST',
    body: { ...target, name },
  });

/** The address of the CSV file with every contact the filters match. */
export function exportUrl(filter: Record<string, string>) {
  const query = new URLSearchParams(filter).toString();
  return `${BASE_URL}/api/contacts/export${query ? `?${query}` : ''}`;
}
