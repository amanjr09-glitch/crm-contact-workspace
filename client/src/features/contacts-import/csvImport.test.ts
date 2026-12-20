import { describe, expect, it } from 'vitest';
import { csvToContacts, parseCsv } from './csvImport';

describe('parseCsv', () => {
  it('splits lines and values', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('handles quotes: commas, line breaks and doubled quotes inside a value', () => {
    expect(parseCsv('name,note\r\n"Lee, Ann","said ""hi""\nthen left"\r\n')).toEqual([
      ['name', 'note'],
      ['Lee, Ann', 'said "hi"\nthen left'],
    ]);
  });

  it('ignores empty lines and the invisible mark some programs put at the start', () => {
    expect(parseCsv('\uFEFFa,b\n\n1,2\n\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('csvToContacts', () => {
  it('reads the file the Export button writes', () => {
    const file =
      'First name,Last name,Email,Phone,Company,Tags,Created\r\n' +
      'Ann,Lee,ann@acme.com,+1 415 555 0101,"Acme, Inc.",Lead; VIP,2024-01-02\r\n' +
      'Ben,Ray,,,,,2024-02-03\r\n';

    const result = csvToContacts(file);

    expect(result.fileProblem).toBeUndefined();
    expect(result.problems).toEqual([]);
    expect(result.ready).toEqual([
      {
        line: 2,
        contact: {
          firstName: 'Ann',
          lastName: 'Lee',
          email: 'ann@acme.com',
          phone: '+1 415 555 0101',
          company: 'Acme, Inc.',
          tags: ['Lead', 'VIP'],
        },
      },
      { line: 3, contact: { firstName: 'Ben', lastName: 'Ray' } },
    ]);
  });

  it('recognises common other names for the columns, in any order and capitalisation', () => {
    const result = csvToContacts(
      'E-MAIL,surname,First,Mobile,Organisation\nann@x.io,Lee,Ann,415 555 0100,Acme\n',
    );

    expect(result.ready[0]?.contact).toEqual({
      firstName: 'Ann',
      lastName: 'Lee',
      email: 'ann@x.io',
      phone: '415 555 0100',
      company: 'Acme',
    });
  });

  it('splits a single "Name" column into first and last name', () => {
    const result = csvToContacts('Name,Email\nAnn Maria Lee,ann@x.io\n');

    expect(result.ready[0]?.contact).toMatchObject({ firstName: 'Ann', lastName: 'Maria Lee' });
  });

  it('sets aside rows that are not valid, with the line and the reason', () => {
    const result = csvToContacts(
      'First name,Last name,Email,Phone\nAnn,Lee,nope,\n,Ray,,\nCy,Fox,,12\n',
    );

    expect(result.ready).toEqual([]);
    expect(result.problems).toEqual([
      { line: 2, message: 'Enter a valid email address' },
      { line: 3, message: 'First name is required' },
      { line: 4, message: 'Phone must have 7 to 15 digits' },
    ]);
  });

  it('undoes the apostrophe the export puts before a value that looks like a formula', () => {
    const result = csvToContacts("First name,Last name,Company\nAnn,Lee,'=SUM(A1)\n");

    expect(result.ready[0]?.contact.company).toBe('=SUM(A1)');
  });

  it('says so when the file has no name columns', () => {
    expect(csvToContacts('Email,Phone\nann@x.io,123\n').fileProblem).toMatch(
      /first name and last name/i,
    );
  });

  it('says so when the file has a header but no rows', () => {
    expect(csvToContacts('First name,Last name\n').fileProblem).toMatch(/no contacts/i);
  });
});
