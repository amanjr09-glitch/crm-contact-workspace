import { describe, expect, it } from 'vitest';
import { makeContact } from '../test/renderApp';
import { contactsToCsv } from './csv';

describe('contactsToCsv', () => {
  it('writes a header and one line per contact', () => {
    const csv = contactsToCsv([
      makeContact({
        tags: [
          { id: '1', name: 'Lead' },
          { id: '2', name: 'VIP' },
        ],
      }),
    ]);

    expect(csv.split('\r\n')).toEqual([
      'First name,Last name,Email,Phone,Company,Tags,Created',
      'Priya,Patel,priya@acme.test,415 555 0100,Acme,Lead; VIP,2026-01-01',
      '',
    ]);
  });

  it('quotes commas and quotes, leaves blanks empty, and defuses formulas', () => {
    const csv = contactsToCsv([
      makeContact({
        lastName: 'Say "hi"',
        email: null,
        phone: '+1 415 555 0100',
        company: '=SUM(A1), Inc.',
        tags: [],
      }),
    ]);

    expect(csv.split('\r\n')[1]).toBe(
      `Priya,"Say ""hi""",,+1 415 555 0100,"'=SUM(A1), Inc.",,2026-01-01`,
    );
  });
});
