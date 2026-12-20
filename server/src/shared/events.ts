import { EventEmitter } from 'node:events';

/**
 * A tiny announcement board inside the server. When a contact changes, the service that
 * changed it calls `publish`; every browser connected to GET /api/events hears about it
 * and refreshes what it is showing. That is what makes the list update live.
 *
 * ponytail: this lives in one process's memory, so it only reaches browsers connected to
 * the same server instance. With several instances, publish through Postgres
 * LISTEN/NOTIFY or Redis instead; the rest of the code would not change.
 */
export type ChangeEvent =
  /** One contact was created or changed (its fields or its tags). */
  | { type: 'contact'; id: string }
  /** Many contacts changed at once: clients should refresh instead of tracking each one. */
  | { type: 'bulk' };

const emitter = new EventEmitter();
// One listener per connected browser, so the default warning at 10 would be noise.
emitter.setMaxListeners(0);

/** Call only after the change is committed, so nobody is told about a change that rolled back. */
export function publish(event: ChangeEvent) {
  emitter.emit('change', event);
}

/** Returns the function that stops listening. */
export function subscribe(listener: (event: ChangeEvent) => void): () => void {
  emitter.on('change', listener);
  return () => emitter.off('change', listener);
}
