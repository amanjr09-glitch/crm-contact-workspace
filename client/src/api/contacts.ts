import { request } from './client';
import type {
  Activity,
  BulkTagResult,
  Contact,
  ContactChanges,
  ContactPage,
  SortField,
  SortOrder,
  Tag,
} from './types';

/** One function per backend endpoint. Nothing here knows about React. */

export interface ListContactsParams {
  q?: string;
  company?: string;
  tagId?: string;
  sort?: SortField;
  order?: SortOrder;
  cursor?: string;
  limit?: number;
}

export function listContacts(params: ListContactsParams, signal?: AbortSignal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return request<ContactPage>(`/api/contacts?${query}`, { signal });
}

export const getContact = (id: string, signal?: AbortSignal) =>
  request<Contact>(`/api/contacts/${id}`, { signal });

/** `version` is the version the form was loaded with. A stale one is rejected with 409. */
export const updateContact = (id: string, version: number, changes: ContactChanges) =>
  request<Contact>(`/api/contacts/${id}`, { method: 'PATCH', body: { version, ...changes } });

export const getActivity = (contactId: string, signal?: AbortSignal) =>
  request<{ items: Activity[] }>(`/api/contacts/${contactId}/activity`, { signal }).then(
    (response) => response.items,
  );

export const listTags = (signal?: AbortSignal) =>
  request<{ items: Tag[] }>('/api/tags', { signal }).then((response) => response.items);

export const addTag = (contactId: string, name: string) =>
  request<Contact>(`/api/contacts/${contactId}/tags`, { method: 'POST', body: { name } });

export const removeTag = (contactId: string, tagId: string) =>
  request<Contact>(`/api/contacts/${contactId}/tags/${tagId}`, { method: 'DELETE' });

export const bulkAddTag = (contactIds: string[], name: string) =>
  request<BulkTagResult>('/api/contacts/bulk/tags', {
    method: 'POST',
    body: { contactIds, name },
  });
