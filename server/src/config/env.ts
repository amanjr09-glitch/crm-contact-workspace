import { z } from 'zod';

// Load server/.env when it exists. In production the host sets real environment variables.
try {
  process.loadEnvFile();
} catch {
  // No .env file, which is fine.
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().default('postgres://crm:crm@localhost:5433/crm'),
  // Comma-separated list of frontend origins allowed to call this API.
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
});

export const env = schema.parse(process.env);
