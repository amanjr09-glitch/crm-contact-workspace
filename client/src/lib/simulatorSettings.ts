import { useSyncExternalStore } from 'react';

/**
 * The simulator's dials. They live outside React because two very different places read
 * them: the panel that shows them, and the API layer that obeys them (api/client.ts
 * decides whether a request fails, api/contacts.ts whether a teammate gets in first).
 * Everything is off by default, so the app behaves normally until someone opens the panel.
 */
export interface SimulatorSettings {
  /** 0 to 1: the share of requests that fail on purpose. */
  failRate: number;
  /** What a failed request looks like: the network dropping, the server erroring, or either. */
  failType: 'mixed' | 'network' | 'server';
  /** Extra delay added to every request, picked at random between the two (milliseconds). */
  latencyMin: number;
  latencyMax: number;
  /** Every request fails, and updates from teammates wait until this is switched off. */
  offline: boolean;
  /** How many edits pretend teammates make each second. 0 means none. */
  editsPerSecond: number;
  paused: boolean;
  /** Teammates only edit contacts that are on screen, so their edits are easy to see. */
  onScreenOnly: boolean;
  /** 0 to 1: the chance that a teammate saves a contact just before my own save lands. */
  conflictRate: number;
}

export const SIMULATOR_OFF: SimulatorSettings = {
  failRate: 0,
  failType: 'mixed',
  latencyMin: 0,
  latencyMax: 0,
  offline: false,
  editsPerSecond: 0,
  paused: false,
  onScreenOnly: true,
  conflictRate: 0,
};

/** A lively setup for a demonstration: some failures, some delay, teammates at work. */
export const SIMULATOR_DEMO: SimulatorSettings = {
  ...SIMULATOR_OFF,
  failRate: 0.1,
  latencyMin: 200,
  latencyMax: 800,
  editsPerSecond: 2,
  conflictRate: 0.3,
};

let settings = SIMULATOR_OFF;
const listeners = new Set<() => void>();

export const getSimulator = () => settings;

export function setSimulator(changes: Partial<SimulatorSettings>) {
  settings = { ...settings, ...changes };
  listeners.forEach((listener) => listener());
}

export const resetSimulator = () => setSimulator(SIMULATOR_OFF);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: re-renders the component whenever a dial moves. */
export const useSimulator = () => useSyncExternalStore(subscribe, getSimulator);
