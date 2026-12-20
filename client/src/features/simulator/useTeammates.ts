import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { teammateEdit } from '../../api/teammate';
import type { Contact, ContactPage } from '../../api/types';
import { setNote } from '../../lib/liveChanges';
import { useSimulator } from '../../lib/simulatorSettings';

/** The ids of the contacts the user is looking at: the list page on screen, or the open profile. */
function idsOnScreen(queryClient: QueryClient): string[] {
  const cache = queryClient.getQueryCache();
  const inList = cache
    .findAll({ queryKey: ['contacts', 'list'], type: 'active' })
    .flatMap((query) => (query.state.data as ContactPage | undefined)?.items ?? []);
  const open = cache
    .findAll({ queryKey: ['contacts', 'detail'], type: 'active' })
    .map((query) => query.state.data as Contact | undefined)
    .filter((contact) => contact !== undefined);
  return [...inList, ...open].map((contact) => contact.id);
}

/**
 * One pretend teammate makes one real edit. With `onScreenOnly` it picks a contact the
 * user can see; otherwise any contact, which mostly lands off screen.
 */
export async function oneTeammateEdit(queryClient: QueryClient, onScreenOnly: boolean) {
  const visible = idsOnScreen(queryClient);
  if (visible.length === 0) return null;
  const highestId = Math.max(...visible.map(Number));
  const id = onScreenOnly
    ? visible[Math.floor(Math.random() * visible.length)]!
    : String(1 + Math.floor(Math.random() * highestId));

  const edit = await teammateEdit(id);
  if (edit) {
    setNote(id, edit.note);
    // The live connection normally brings the change in. Where there is none, reload directly.
    if (typeof EventSource === 'undefined') {
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
    }
  }
  return edit;
}

/**
 * Keeps the simulator's pretend teammates editing in the background, at the rate set
 * in the panel. Mounted once for the whole app, so it keeps going with the panel closed.
 */
export function useTeammates() {
  const { editsPerSecond, paused, onScreenOnly, offline } = useSimulator();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (paused || offline || editsPerSecond <= 0) return;
    const timer = setInterval(
      () => void oneTeammateEdit(queryClient, onScreenOnly),
      1000 / editsPerSecond,
    );
    return () => clearInterval(timer);
  }, [editsPerSecond, paused, onScreenOnly, offline, queryClient]);
}
