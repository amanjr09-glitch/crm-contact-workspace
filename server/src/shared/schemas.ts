import { z } from 'zod';

/** Database ids are 64-bit integers. They travel as strings so JavaScript never rounds them. */
export const idSchema = z.string().regex(/^[1-9]\d{0,17}$/, 'Must be a numeric id');

export const idParamsSchema = z.object({ id: idSchema });

/** Tag names are short labels such as "Lead" or "VIP". */
export const tagNameSchema = z
  .string({ error: 'Tag name is required' })
  .trim()
  .min(1, 'Tag name is required')
  .max(30, 'Tag name can be at most 30 characters');
