import { defineConfig } from 'vitest/config';

// Tests run against a real Postgres database that is separate from the dev one.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://crm:crm@localhost:5433/crm_test';
process.env.DATABASE_URL = TEST_DATABASE_URL;

export default defineConfig({
  test: {
    env: { DATABASE_URL: TEST_DATABASE_URL, NODE_ENV: 'test' },
    globalSetup: './src/test/global-setup.ts',
    setupFiles: './src/test/setup.ts',
    // Every test file shares one database, so files run one after another.
    fileParallelism: false,
  },
});
