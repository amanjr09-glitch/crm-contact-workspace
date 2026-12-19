import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './contacts';
import type { Contact, ContactChanges } from './types';

/**
 * React hooks over the API. TanStack Query caches each response under a key and gives
 * every screen loading, error and data states for free.
 *
 * Keys:  ['contacts', 'list', params]   one page of the list
 *        ['contacts', 'detail', id]     one contact
 *        ['contacts', 'activity', id]   its recent activity
 *        ['tags']                       all tags
 */
const keys = {
  lists: ['contacts', 'list'] as const,
  list: (params: api.ListContactsParams) => ['contacts', 'list', params] as const,
  detail: (id: string) => ['contacts', 'detail', id] as const,
  activity: (id: string) => ['contacts', 'activity', id] as const,
  tags: ['tags'] as const,
};

export function useContacts(params: api.ListContactsParams) {
  return useQuery({
    queryKey: keys.list(params),
    queryFn: ({ signal }) => api.listContacts(params, signal),
    // Keep showing the current page while the next one loads, instead of flashing empty.
    placeholderData: keepPreviousData,
  });
}

export function useContact(id: string) {
  return useQuery({
    queryKey: keys.detail(id),
    queryFn: ({ signal }) => api.getContact(id, signal),
  });
}

export function useActivity(contactId: string) {
  return useQuery({
    queryKey: keys.activity(contactId),
    queryFn: ({ signal }) => api.getActivity(contactId, signal),
  });
}

export function useTags() {
  return useQuery({ queryKey: keys.tags, queryFn: ({ signal }) => api.listTags(signal) });
}

/** After any change to a contact: store the fresh copy and refresh what depends on it. */
function useContactChanged() {
  const queryClient = useQueryClient();
  return (contact: Contact) => {
    queryClient.setQueryData(keys.detail(contact.id), contact);
    void queryClient.invalidateQueries({ queryKey: keys.activity(contact.id) });
    void queryClient.invalidateQueries({ queryKey: keys.lists });
    void queryClient.invalidateQueries({ queryKey: keys.tags });
  };
}

export function useUpdateContact(id: string) {
  const onSuccess = useContactChanged();
  return useMutation({
    mutationFn: (input: { version: number; changes: ContactChanges }) =>
      api.updateContact(id, input.version, input.changes),
    onSuccess,
  });
}

export function useAddTag(contactId: string) {
  const onSuccess = useContactChanged();
  return useMutation({ mutationFn: (name: string) => api.addTag(contactId, name), onSuccess });
}

export function useRemoveTag(contactId: string) {
  const onSuccess = useContactChanged();
  return useMutation({ mutationFn: (tagId: string) => api.removeTag(contactId, tagId), onSuccess });
}

export function useBulkAddTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { contactIds: string[]; name: string }) =>
      api.bulkAddTag(input.contactIds, input.name),
    // Many contacts changed at once, so refresh everything about contacts and tags.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
      void queryClient.invalidateQueries({ queryKey: keys.tags });
    },
  });
}
