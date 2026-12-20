import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client';
import type { Contact } from '../../api/types';
import { makeContact } from '../../test/renderApp';
import { runSaves, type LogEntry } from './simulate';

const contact = makeContact({ company: 'Acme', version: 3 });
const users = [
  { name: 'User A', value: 'A Corp' },
  { name: 'User B', value: 'B Corp' },
  { name: 'User C', value: 'C Corp' },
];

/** A stand-in for the server: the first save wins, every later one is stale. */
function fakeServer() {
  let current: Contact = contact;
  const calls: { version: number; company: string }[] = [];
  const update = async (_id: string, version: number, changes: { company?: string | null }) => {
    calls.push({ version, company: String(changes.company) });
    if (version !== current.version) {
      throw new ApiError(409, 'VERSION_CONFLICT', 'Changed by someone else.', { current });
    }
    current = { ...current, company: changes.company ?? null, version: current.version + 1 };
    return current;
  };
  return { update, calls };
}

describe('runSaves', () => {
  it('sends every save with the version all users loaded, and exactly one wins', async () => {
    const server = fakeServer();
    const outcomes = await runSaves({ contact, users, mode: 'together', update: server.update });

    expect(server.calls.map((call) => call.version)).toEqual([3, 3, 3]);
    expect(outcomes.map((outcome) => outcome.status)).toEqual(['saved', 'conflict', 'conflict']);
    expect(outcomes[0]).toMatchObject({ user: 'User A', version: 4 });
    // A refused user is told what the contact looks like now.
    expect(outcomes[1]).toMatchObject({ user: 'User B', version: 4, currentValue: 'A Corp' });
  });

  it('one after another: the first wins and the rest are stale', async () => {
    const server = fakeServer();
    const outcomes = await runSaves({ contact, users, mode: 'sequence', update: server.update });

    expect(outcomes.map((outcome) => outcome.status)).toEqual(['saved', 'conflict', 'conflict']);
  });

  it('reports each step as it happens', async () => {
    const log: LogEntry[] = [];
    await runSaves({
      contact,
      users: users.slice(0, 2),
      mode: 'together',
      update: fakeServer().update,
      onLog: (entry) => log.push(entry),
    });

    expect(log.map((entry) => entry.text)).toEqual([
      'User A and User B both have the contact open at version 3',
      'User A saves company "A Corp", saying it is based on version 3',
      'User B saves company "B Corp", saying it is based on version 3',
      'User A: saved. The contact is now version 4',
      'User B: refused. The contact had already moved to version 4 (company "A Corp")',
    ]);
  });

  it('reports a failure that is not a conflict as failed', async () => {
    const update = async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server.');
    };
    const [outcome] = await runSaves({
      contact,
      users: users.slice(0, 1),
      mode: 'together',
      update,
    });

    expect(outcome).toMatchObject({ status: 'failed', message: 'Could not reach the server.' });
  });
});
