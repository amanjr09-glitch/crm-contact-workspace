import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { countUpdate, markChanged } from '../lib/liveChanges';
import { getSimulator } from '../lib/simulatorSettings';
import { BASE_URL } from './client';
import type { ContactPage } from './types';

type ChangeEvent = { type: 'contact'; id: string } | { type: 'bulk' };

/**
 * Keeps the screen in step with the server. The server announces every saved change on
 * GET /api/events (Server-Sent Events); this listens and reloads what is affected, so a
 * change made by someone else shows up without a refresh.
 *
 * It only reloads what is on screen: a change to a contact that is not in a loaded list
 * and not open costs nothing.
 */
export function useLiveUpdates() {
  const queryClient = useQueryClient();

  useEffect(() => {
    // Not every environment has EventSource (the tests' browser stand-in does not).
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource(`${BASE_URL}/api/events`);
    let timer: ReturnType<typeof setTimeout> | undefined;

    /** Reloads the lists once per burst of changes, not once per change. */
    function reloadListsSoon() {
      timer ??= setTimeout(() => {
        timer = undefined;
        void queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
        void queryClient.invalidateQueries({ queryKey: ['tags'] });
      }, 250);
    }

    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as ChangeEvent;
      // A change that arrives while none of my own saves is running was made by someone
      // else: count it for the "updates from teammates" pill in the header.
      if (queryClient.isMutating() === 0) countUpdate();
      // Simulated offline: nothing can be fetched, so the update waits behind that pill.
      if (getSimulator().offline) return;
      // The Activity page, if it is open, shows the new entry (it does nothing otherwise).
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
      if (event.type === 'bulk') return reloadListsSoon();

      // An open profile of this contact reloads (it does nothing if none is open).
      void queryClient.invalidateQueries({ queryKey: ['contacts', 'detail', event.id] });
      void queryClient.invalidateQueries({ queryKey: ['contacts', 'activity', event.id] });

      // The list reloads only if this contact is in a page that is loaded.
      const onScreen = queryClient
        .getQueriesData<ContactPage>({ queryKey: ['contacts', 'list'] })
        .some(([, page]) => page?.items.some((contact) => contact.id === event.id));
      if (onScreen) {
        markChanged(event.id);
        reloadListsSoon();
      }
    };

    return () => {
      source.close();
      clearTimeout(timer);
    };
  }, [queryClient]);
}
