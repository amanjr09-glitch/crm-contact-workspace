import { z } from 'zod';
import { idSchema, tagNameSchema } from '../../shared/schemas.js';

/** "?q=" (an empty box in the UI) means "no filter", not "filter by empty string". */
const optionalFilter = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

/** A named time zone that this server knows. Offsets like "+05:30" are not accepted. */
function isTimeZone(zone: string) {
  if (!/^[A-Za-z]/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** A query-string switch: on only when it is exactly "true". */
const flag = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => value === 'true');

export const listQuerySchema = z.object({
  q: optionalFilter(100),
  company: optionalFilter(150),
  tagId: idSchema.optional(),
  // Days as "2026-01-31". Both ends are included.
  createdFrom: z.iso.date('Use a date like 2026-01-31').optional(),
  createdTo: z.iso.date('Use a date like 2026-01-31').optional(),
  // Where those days start and end, as a zone name like "Asia/Kolkata". Left out means UTC.
  timeZone: z.string().max(64).refine(isTimeZone, 'Use a zone like Asia/Kolkata').optional(),
  // "?noEmail=true" keeps only contacts without an email. Same for phone.
  noEmail: flag,
  noPhone: flag,
  // Left out means "no sort chosen": the service then lists the newest contacts first.
  sort: z.enum(['name', 'createdAt', 'company']).optional(),
  order: z.enum(['asc', 'desc']).default('asc'),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(500).optional(),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

/**
 * Only the filters of the list, without sort and paging. Used by the actions that work
 * on "everything that matches": export and bulk tagging. Unknown fields are rejected.
 */
export const filterSchema = z.strictObject(
  listQuerySchema.pick({
    q: true,
    tagId: true,
    company: true,
    createdFrom: true,
    createdTo: true,
    timeZone: true,
    noEmail: true,
    noPhone: true,
  }).shape,
);

export type ContactFilterInput = z.infer<typeof filterSchema>;

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(100, `${label} can be at most 100 characters`);

/** An optional field: a blank string or null clears it. */
const clearable = <T extends z.ZodType>(schema: T) =>
  z
    .preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
      schema.nullable(),
    )
    .optional();

const digitCount = (value: string) => value.replace(/\D/g, '').length;

/** The optional fields, shared by "create" and "update". A blank value clears the field. */
const optionalDetails = {
  email: clearable(
    z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address')),
  ),
  phone: clearable(
    z
      .string()
      .trim()
      .max(25, 'Phone can be at most 25 characters')
      .regex(/^\+?[\d\s().-]+$/, 'Phone can only contain digits, spaces and + ( ) . -')
      .refine((value) => digitCount(value) >= 7 && digitCount(value) <= 15, {
        error: 'Phone must have 7 to 15 digits',
      }),
  ),
  company: clearable(z.string().trim().max(150, 'Company can be at most 150 characters')),
};

export const createContactSchema = z.strictObject({
  firstName: name('First name'),
  lastName: name('Last name'),
  ...optionalDetails,
});

export type CreateContactInput = z.infer<typeof createContactSchema>;

/** One row of an import: a new contact, optionally with the names of its tags. */
export const importRowSchema = createContactSchema.extend({
  tags: z.array(tagNameSchema).max(10, 'A contact can have at most 10 tags').optional(),
});

export type ImportRow = z.infer<typeof importRowSchema>;

/**
 * An import request. The rows are checked one by one afterwards, so one bad row is
 * reported instead of failing the whole batch. 500 keeps a request small and quick;
 * the browser sends a larger file as several requests.
 */
export const importSchema = z.strictObject({
  contacts: z
    .array(z.unknown())
    .min(1, 'Send at least one contact')
    .max(500, 'Send at most 500 contacts per request'),
});

export const updateContactSchema = z.strictObject({
  // The version the client loaded. See "Concurrent updates" in docs/DESIGN.md.
  version: z.number({ error: 'version is required' }).int().positive(),
  firstName: name('First name').optional(),
  lastName: name('Last name').optional(),
  ...optionalDetails,
});

export type UpdateContactInput = z.infer<typeof updateContactSchema>;
