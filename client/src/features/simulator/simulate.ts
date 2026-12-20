import { ApiError } from '../../api/client';
import type { Contact, ContactChanges } from '../../api/types';

/**
 * The logic of the simultaneous-edit simulator, kept free of React so it can be tested.
 * Several pretend users load the same contact (so they all hold the same version) and
 * then save different values. The saves are real requests to the real server.
 */

export interface SimUser {
  name: string;
  /** The company name this user types. */
  value: string;
}

export interface Outcome {
  user: string;
  value: string;
  status: 'saved' | 'conflict' | 'failed';
  /** The contact's version after this request: the new one if saved, the server's if refused. */
  version?: number;
  /** For a refused save: the company the server has now, written by whoever won. */
  currentValue?: string | null;
  message?: string;
  /** How long the request took. */
  ms: number;
}

export interface LogEntry {
  /** Milliseconds since the run started. */
  at: number;
  text: string;
  kind: 'info' | 'saved' | 'conflict' | 'failed';
}

type Update = (id: string, version: number, changes: ContactChanges) => Promise<Contact>;

interface Run {
  contact: Contact;
  users: SimUser[];
  /** 'together' fires every save at the same instant; 'sequence' waits for each in turn. */
  mode: 'together' | 'sequence';
  update: Update;
  onLog?: (entry: LogEntry) => void;
}

/** "A and B both", "A, B and C all". */
function everyone(names: string[]) {
  if (names.length === 2) return `${names[0]} and ${names[1]} both`;
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} all`;
}

export async function runSaves({ contact, users, mode, update, onLog }: Run): Promise<Outcome[]> {
  const startedAt = performance.now();
  const log = (text: string, kind: LogEntry['kind'] = 'info') =>
    onLog?.({ at: Math.round(performance.now() - startedAt), text, kind });

  if (users.length > 1) {
    log(
      `${everyone(users.map((user) => user.name))} have the contact open at version ${contact.version}`,
    );
  }

  /** One user's save. Every user sends the version they loaded, which is the same for all. */
  async function save(user: SimUser): Promise<Outcome> {
    const sentAt = performance.now();
    const took = () => Math.round(performance.now() - sentAt);
    log(
      `${user.name} saves company "${user.value}", saying it is based on version ${contact.version}`,
    );
    try {
      const saved = await update(contact.id, contact.version, { company: user.value });
      log(`${user.name}: saved. The contact is now version ${saved.version}`, 'saved');
      return {
        user: user.name,
        value: user.value,
        status: 'saved',
        version: saved.version,
        ms: took(),
      };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
        // The server refused and sent back the contact as it is now.
        const { current } = error.details as { current: Contact };
        log(
          `${user.name}: refused. The contact had already moved to version ${current.version} (company "${current.company}")`,
          'conflict',
        );
        return {
          user: user.name,
          value: user.value,
          status: 'conflict',
          version: current.version,
          currentValue: current.company,
          ms: took(),
        };
      }
      const message = error instanceof Error ? error.message : 'Unknown error';
      log(`${user.name}: failed. ${message}`, 'failed');
      return { user: user.name, value: user.value, status: 'failed', message, ms: took() };
    }
  }

  if (mode === 'together') return Promise.all(users.map(save));

  const outcomes: Outcome[] = [];
  for (const user of users) outcomes.push(await save(user));
  return outcomes;
}
