import { describe, expect, it } from 'vitest';
import type { Activity } from '../../api/types';
import { describeActivity } from './describeActivity';

const activity = (type: Activity['type'], details: Activity['details']): Activity => ({
  id: '1',
  contactId: '7',
  type,
  details,
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('describeActivity', () => {
  it('describes tag changes', () => {
    expect(describeActivity(activity('TAG_ADDED', { tagName: 'VIP' }))).toEqual([
      'Tag "VIP" added',
    ]);
    expect(describeActivity(activity('TAG_REMOVED', { tagName: 'Lead' }))).toEqual([
      'Tag "Lead" removed',
    ]);
  });

  it('describes each changed field of an update', () => {
    const lines = describeActivity(
      activity('CONTACT_UPDATED', {
        changes: {
          company: { from: 'Acme', to: 'Globex' },
          phone: { from: null, to: '415 555 0100' },
          email: { from: 'a@b.test', to: null },
        },
      }),
    );

    expect(lines).toEqual([
      'Company changed from "Acme" to "Globex"',
      'Phone set to "415 555 0100"',
      'Email cleared',
    ]);
  });

  it('falls back to a generic line when an update has no details', () => {
    expect(describeActivity(activity('CONTACT_UPDATED', {}))).toEqual(['Contact updated']);
  });
});
