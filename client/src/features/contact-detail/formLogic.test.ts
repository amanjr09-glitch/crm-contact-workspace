import { describe, expect, it } from 'vitest';
import type { Contact } from '../../api/types';
import {
  diffChanges,
  EMPTY_VALUES,
  rebase,
  toFormValues,
  toNewContact,
  validate,
} from './formLogic';

const contact: Contact = {
  id: '7',
  firstName: 'Priya',
  lastName: 'Patel',
  email: 'priya@acme.test',
  phone: null,
  company: 'Acme',
  avatarUrl: null,
  tags: [],
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('toFormValues', () => {
  it('turns missing optional fields into empty strings', () => {
    expect(toFormValues(contact)).toEqual({
      firstName: 'Priya',
      lastName: 'Patel',
      email: 'priya@acme.test',
      phone: '',
      company: 'Acme',
    });
  });
});

describe('validate', () => {
  it('accepts a valid form', () => {
    expect(validate(toFormValues(contact))).toEqual({});
  });

  it('requires both names', () => {
    const errors = validate({ ...toFormValues(contact), firstName: '  ', lastName: '' });
    expect(errors.firstName).toBe('First name is required');
    expect(errors.lastName).toBe('Last name is required');
  });

  it('rejects a malformed email and a phone with too few digits', () => {
    const errors = validate({ ...toFormValues(contact), email: 'not-an-email', phone: '12-34' });
    expect(errors.email).toBe('Enter a valid email address');
    expect(errors.phone).toBe('Phone must have 7 to 15 digits');
  });

  it('allows email, phone and company to be blank', () => {
    expect(validate({ ...toFormValues(contact), email: '', phone: '', company: '' })).toEqual({});
  });
});

describe('diffChanges', () => {
  it('returns nothing when the form matches the contact', () => {
    expect(diffChanges(contact, toFormValues(contact))).toEqual({});
  });

  it('returns only the fields that changed, trimmed', () => {
    const values = { ...toFormValues(contact), company: '  Globex ', phone: '415 555 0100' };
    expect(diffChanges(contact, values)).toEqual({ company: 'Globex', phone: '415 555 0100' });
  });

  it('sends null when an optional field is cleared', () => {
    expect(diffChanges(contact, { ...toFormValues(contact), email: ' ' })).toEqual({ email: null });
  });

  it('does not treat a different email capitalisation as a change', () => {
    const values = { ...toFormValues(contact), email: 'Priya@Acme.test' };
    expect(diffChanges(contact, values)).toEqual({});
  });
});

describe('rebase', () => {
  // Someone else changed the phone while this user was editing the company.
  const theirs: Contact = { ...contact, phone: '415 555 0199', company: 'Initech', version: 2 };

  it('keeps my edits and takes their value for fields I did not touch', () => {
    const mine = { ...toFormValues(contact), company: 'Globex' };
    const rebased = rebase(contact, mine, theirs);

    expect(rebased.company).toBe('Globex');
    expect(rebased.phone).toBe('415 555 0199');
    // Saving now must not undo their phone change.
    expect(diffChanges(theirs, rebased)).toEqual({ company: 'Globex' });
  });
});

describe('toNewContact', () => {
  it('sends the names trimmed and leaves out the details that were left blank', () => {
    const values = { ...EMPTY_VALUES, firstName: ' Dana ', lastName: 'Lee', phone: '  ' };

    expect(toNewContact(values)).toEqual({ firstName: 'Dana', lastName: 'Lee' });
  });

  it('includes the details that were filled in, with the email in lower case', () => {
    const values = {
      firstName: 'Dana',
      lastName: 'Lee',
      email: ' Dana@X.io ',
      phone: '415 555 0100',
      company: 'Initech',
    };

    expect(toNewContact(values)).toEqual({
      firstName: 'Dana',
      lastName: 'Lee',
      email: 'dana@x.io',
      phone: '415 555 0100',
      company: 'Initech',
    });
  });
});
