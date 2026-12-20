import type { Contact, ContactChanges, NewContact } from '../../api/types';

/**
 * The edit form's logic, kept free of React so it can be unit-tested:
 * what the form holds, when it is valid, and what to send to the server.
 */

/** Inputs always hold strings. A missing email, phone or company is an empty string. */
export interface FormValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
}

export type FieldName = keyof FormValues;
export type FieldErrors = Partial<Record<FieldName, string>>;

interface Field {
  name: FieldName;
  label: string;
  type: string;
  /** An example shown in the empty input. */
  placeholder: string;
  /** A line of help under the input. Names have none: they are simply required. */
  hint?: string;
  required?: boolean;
  /** Tells the browser what the field is, so it can offer to fill it in. */
  autoComplete: string;
}

export const FIELDS: Field[] = [
  {
    name: 'firstName',
    label: 'First name',
    type: 'text',
    placeholder: 'Dana',
    required: true,
    autoComplete: 'given-name',
  },
  {
    name: 'lastName',
    label: 'Last name',
    type: 'text',
    placeholder: 'Lee',
    required: true,
    autoComplete: 'family-name',
  },
  {
    name: 'email',
    label: 'Email',
    type: 'email',
    placeholder: 'dana.lee@company.com',
    hint: 'No two contacts can share an email.',
    autoComplete: 'email',
  },
  {
    name: 'phone',
    label: 'Phone',
    type: 'tel',
    placeholder: '+1 415 555 0100',
    hint: '7 to 15 digits. Spaces and + ( ) . - are fine.',
    autoComplete: 'tel',
  },
  {
    name: 'company',
    label: 'Company',
    type: 'text',
    placeholder: 'Acme Corp',
    hint: 'Where this person works.',
    autoComplete: 'organization',
  },
];

/** How the form groups its fields under headings. */
export const FIELD_GROUPS: { title: string; fields: FieldName[] }[] = [
  { title: 'Name', fields: ['firstName', 'lastName'] },
  { title: 'Contact details', fields: ['email', 'phone'] },
  { title: 'Work', fields: ['company'] },
];

/** What the form holds before anything is typed: the Add contact dialog starts from this. */
export const EMPTY_VALUES: FormValues = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  company: '',
};

export function toFormValues(contact: Contact): FormValues {
  return {
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    company: contact.company ?? '',
  };
}

/**
 * The same rules as the server (server/src/modules/contacts/contacts.schemas.ts).
 * Checking here gives instant feedback; the server still checks, because it is the
 * only place that can be trusted.
 */
export function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  const email = values.email.trim();
  const phone = values.phone.trim();
  const digits = phone.replace(/\D/g, '').length;

  if (!values.firstName.trim()) errors.firstName = 'First name is required';
  if (!values.lastName.trim()) errors.lastName = 'Last name is required';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address';
  }
  if (phone && (digits < 7 || digits > 15)) errors.phone = 'Phone must have 7 to 15 digits';
  return errors;
}

/** How a form value is stored: trimmed, emails lowercase, blank optional fields as null. */
function normalise(name: FieldName, value: string): string | null {
  const trimmed = name === 'email' ? value.trim().toLowerCase() : value.trim();
  return trimmed || null;
}

/** Only the fields the user actually changed. An empty object means "nothing to save". */
export function diffChanges(base: Contact, values: FormValues): ContactChanges {
  const changes: Record<string, string | null> = {};
  for (const { name } of FIELDS) {
    const next = normalise(name, values[name]);
    if (next !== base[name]) changes[name] = next;
  }
  return changes;
}

/**
 * After a conflict: keep the fields I edited, and take the other person's value for
 * every field I did not touch. Without this, saving again would silently undo their
 * changes to fields I never looked at.
 */
export function rebase(base: Contact, mine: FormValues, theirs: Contact): FormValues {
  const edited = diffChanges(base, mine);
  const latest = toFormValues(theirs);
  const result = { ...mine };
  for (const { name } of FIELDS) {
    if (!(name in edited)) result[name] = latest[name];
  }
  return result;
}

/** What to send to create a contact: the names, plus only the details that were filled in. */
export function toNewContact(values: FormValues): NewContact {
  const contact: Record<string, string> = {};
  for (const { name } of FIELDS) {
    const value = normalise(name, values[name]);
    if (value !== null) contact[name] = value;
  }
  return contact as unknown as NewContact;
}
