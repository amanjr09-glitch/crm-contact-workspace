import { useSyncExternalStore } from 'react';

/**
 * What has just changed, kept outside React so the code that hears about a change
 * (api/useLiveUpdates.ts), the table row that flashes, and the header's "updates from
 * teammates" pill can all share it.
 */
const FLASH_MS = 2500;
const recent = new Set<string>();
const notes = new Map<string, string>();
let updates = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Marks a contact as just changed. The mark clears itself after a moment. */
export function markChanged(id: string) {
  recent.add(id);
  notify();
  setTimeout(() => {
    recent.delete(id);
    notify();
  }, FLASH_MS);
}

/** A short line shown in the contact's row for a moment, such as "Meera changed the company". */
export function setNote(id: string, note: string) {
  notes.set(id, note);
  notify();
  setTimeout(() => {
    if (notes.get(id) === note) notes.delete(id);
    notify();
  }, FLASH_MS + 1500);
}

/** Counts one change made by someone else, for the pill in the header. */
export function countUpdate() {
  updates += 1;
  notify();
}

export function clearUpdates() {
  updates = 0;
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True for a few seconds after this contact changed. */
export const useJustChanged = (id: string) => useSyncExternalStore(subscribe, () => recent.has(id));

/** The note for this contact's row, if there is one right now. */
export const useChangeNote = (id: string) => useSyncExternalStore(subscribe, () => notes.get(id));

/** How many changes by others have arrived since the user last pressed "Show". */
export const useUpdateCount = () => useSyncExternalStore(subscribe, () => updates);
