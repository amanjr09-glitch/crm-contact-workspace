import { z } from 'zod';
import { idSchema } from '../../shared/schemas.js';

/** "?q=" (an empty box in the UI) means "no filter", not "filter by empty string". */
const optionalFilter = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

export const listQuerySchema = z.object({
  q: optionalFilter(100),
  company: optionalFilter(150),
  tagId: idSchema.optional(),
  sort: z.enum(['name', 'createdAt']).default('name'),
  order: z.enum(['asc', 'desc']).default('asc'),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(500).optional(),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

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

export const updateContactSchema = z.strictObject({
  // The version the client loaded. See "Concurrent updates" in docs/DESIGN.md.
  version: z.number({ error: 'version is required' }).int().positive(),
  firstName: name('First name').optional(),
  lastName: name('Last name').optional(),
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
});

export type UpdateContactInput = z.infer<typeof updateContactSchema>;
