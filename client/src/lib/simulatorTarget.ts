import { useSyncExternalStore } from 'react';
import type { Contact } from '../api/types';

/**
 * The contact the simulator's "several users" part runs on. The screens set it (the list
 * to its ticked or first row, a profile to its contact), and the simulator, which lives
 * above them so it never disappears, reads it. It keeps the last contact it was given.
 */
let target: Contact | null = null;
const listeners = new Set<() => void>();

export function setSimulatorTarget(contact: Contact) {
  if (contact === target) return;
  target = contact;
  listeners.forEach((listener) => listener());
}

/** Forgets the contact. Used by the tests, which share this module between cases. */
export function clearSimulatorTarget() {
  target = null;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useSimulatorTarget = () => useSyncExternalStore(subscribe, () => target);
