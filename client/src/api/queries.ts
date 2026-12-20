import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ApiError } from './client';
import * as api from './contacts';
import type { Contact, ContactChanges, NewContact } from './types';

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
  companies: ['companies'] as const,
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
    // No id (the top bar on the list page) means there is nothing to load.
    enabled: id !== '',
  });
}

export function useActivity(contactId: string) {
  return useQuery({
    queryKey: keys.activity(contactId),
    queryFn: ({ signal }) => api.getActivity(contactId, signal),
  });
}

/** Every contact's changes, a page at a time. Key: ['activity']. */
export function useWorkspaceActivity() {
  return useInfiniteQuery({
    queryKey: ['activity'],
    queryFn: ({ pageParam, signal }) => api.getWorkspaceActivity(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextBefore,
    // ponytail: a live update reloads every loaded page; cap pages if someone loads hundreds.
  });
}

/** The company names for the filter. They rarely change, so they stay fresh for 5 minutes. */
export function useCompanies() {
  return useQuery({
    queryKey: keys.companies,
    queryFn: ({ signal }) => api.listCompanies(signal),
    staleTime: 5 * 60_000,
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
    // An edit can introduce a company name that is not in the filter's list yet.
    void queryClient.invalidateQueries({ queryKey: keys.companies });
  };
}

export function useCreateContact() {
  // Stores the new contact (so its profile opens without another request) and refreshes
  // the lists and the company names, which may now include a new one.
  const onSuccess = useContactChanged();
  return useMutation({
    mutationFn: (contact: NewContact) => api.createContact(contact),
    onSuccess,
  });
}

export function useUpdateContact(id: string) {
  const onSuccess = useContactChanged();
  return useMutation({
    mutationFn: (input: { version: number; changes: ContactChanges }) =>
      api.updateContact(id, input.version, input.changes),
    onSuccess,
    // A conflict response carries the contact as it is now: show that on the page.
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
        onSuccess((error.details as { current: Contact }).current);
      }
    },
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
    mutationFn: (input: { target: api.BulkTarget; name: string }) =>
      api.bulkAddTag(input.target, input.name),
    // Many contacts changed at once, so refresh everything about contacts and tags.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
      void queryClient.invalidateQueries({ queryKey: keys.tags });
    },
  });
}

/**
 * Tags every contact the filters match. The server does one batch per request and says
 * whether more remain, so this repeats the same request until it is done, reporting the
 * running total after each batch. `shouldStop` lets the user cancel between batches;
 * what was tagged so far stays tagged.
 */
export function useTagEverything() {
  const queryClient = useQueryClient();
  return async (
    filter: Record<string, string>,
    name: string,
    onProgress: (added: number) => void,
    shouldStop: () => boolean,
  ) => {
    let added = 0;
    let tagName = name;
    try {
      for (;;) {
        const result = await api.bulkAddTag({ filter }, name);
        added += result.added;
        tagName = result.tag.name;
        onProgress(added);
        // "added === 0" guards against looping forever if nothing more can be tagged.
        if (!result.hasMore || result.added === 0 || shouldStop()) break;
      }
    } finally {
      // Refresh once at the end (also after a failure part-way), not after every batch.
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
      void queryClient.invalidateQueries({ queryKey: keys.tags });
    }
    return { added, tagName };
  };
}
