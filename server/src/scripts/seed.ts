/**
 * Fills the database with realistic contacts.
 *
 *   npm run seed                      10,000 contacts
 *   npm run seed -- --count=1000000   one million, for performance testing
 *   npm run seed -- --reset           delete existing data first
 *
 * The data is generated from a fixed random seed, so every run produces the same contacts.
 */
import { parseArgs } from 'node:util';
import { migrate } from '../db/migrate.js';
import { pool } from '../db/pool.js';

const { values } = parseArgs({
  options: { count: { type: 'string', default: '10000' }, reset: { type: 'boolean' } },
});
const COUNT = Number(values.count);
const BATCH_SIZE = 5000;
if (!Number.isInteger(COUNT) || COUNT < 1)
  throw new Error('--count must be a positive whole number');

const FIRST_NAMES = [
  'Aarav',
  'Aisha',
  'Alice',
  'Amara',
  'Ananya',
  'Andre',
  'Bob',
  'Camila',
  'Carol',
  'Chen',
  'Dana',
  'Daniel',
  'Diego',
  'Elena',
  'Emma',
  'Ethan',
  'Fatima',
  'Felix',
  'Grace',
  'Hana',
  'Hugo',
  'Ibrahim',
  'Ines',
  'Isla',
  'Jack',
  'James',
  'Jin',
  'Kavya',
  'Kenji',
  'Layla',
  'Leo',
  'Liam',
  'Lucas',
  'Maria',
  'Mateo',
  'Maya',
  'Mei',
  'Mia',
  'Noah',
  'Nora',
  'Olivia',
  'Omar',
  'Priya',
  'Rahul',
  'Ravi',
  'Rosa',
  'Sara',
  'Sofia',
  'Tariq',
  'Yuki',
];
const LAST_NAMES = [
  'Ahmed',
  'Ali',
  'Anderson',
  'Bailey',
  'Brown',
  'Chen',
  'Clark',
  'Costa',
  'Davis',
  'Diaz',
  'Evans',
  'Fernandez',
  'Garcia',
  'Gupta',
  'Hall',
  'Hassan',
  'Ito',
  'Jackson',
  'Johnson',
  'Jones',
  'Kapoor',
  'Khan',
  'Kim',
  'Kumar',
  'Lee',
  'Lopez',
  'Martin',
  'Mehta',
  'Miller',
  'Moore',
  'Nguyen',
  'Novak',
  'Okafor',
  'Patel',
  'Perez',
  'Reddy',
  'Rossi',
  'Santos',
  'Sato',
  'Shah',
  'Singh',
  'Smith',
  'Suzuki',
  'Tanaka',
  'Taylor',
  'Thomas',
  'Walker',
  'Wang',
  'Wilson',
  'Young',
];
const COMPANIES = [
  'Acme Corp',
  'Acme Labs',
  'Apex Logistics',
  'Bluebird Health',
  'Brightside Media',
  'Cedar Finance',
  'Cobalt Systems',
  'Evergreen Foods',
  'Globex',
  'Harbor Freight Co',
  'Initech',
  'Juniper Networks',
  'Kestrel Aviation',
  'Lumen Energy',
  'Maple Retail',
  'Northwind Traders',
  'Orbit Software',
  'Pioneer Robotics',
  'Quartz Insurance',
  'Redwood Bank',
  'Summit Outdoors',
  'Tidal Analytics',
  'Umbra Security',
  'Vertex Pharma',
  'Zenith Motors',
];
// Listed with how common each one should be (out of 100 contacts).
const TAGS: Array<[name: string, percent: number]> = [
  ['Lead', 35],
  ['Customer', 30],
  ['Prospect', 20],
  ['VIP', 5],
  ['Partner', 4],
  ['Churned', 3],
];

/** A small deterministic random number generator (mulberry32). Returns numbers in [0, 1). */
function createRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = createRandom(42);
const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)]!;
const digits = (n: number) => String(Math.floor(random() * 10 ** n)).padStart(n, '0');

function phone(): string {
  const area = 200 + Math.floor(random() * 800);
  const style = random();
  if (style < 0.4) return `+1 (${area}) 555-${digits(4)}`;
  if (style < 0.7) return `${area}-555-${digits(4)}`;
  return `+44 20 7946 ${digits(4)}`;
}

const THREE_YEARS_MS = 3 * 365 * 24 * 60 * 60 * 1000;
const NEWEST = Date.parse('2026-12-01T00:00:00Z');

await migrate(pool);

const existing = await pool.query<{ count: number }>('SELECT count(*)::int AS count FROM contacts');
if (existing.rows[0]!.count > 0) {
  if (!values.reset) {
    console.log('The database already has contacts. Run with --reset to replace them.');
    await pool.end();
    process.exit(0);
  }
  await pool.query('TRUNCATE contacts, tags, contact_tags, activities RESTART IDENTITY CASCADE');
}

const tagIds: string[] = [];
for (const [name] of TAGS) {
  const result = await pool.query<{ id: string }>(
    'INSERT INTO tags (name) VALUES ($1) RETURNING id',
    [name],
  );
  tagIds.push(result.rows[0]!.id);
}

const startedAt = Date.now();
for (let offset = 0; offset < COUNT; offset += BATCH_SIZE) {
  const size = Math.min(BATCH_SIZE, COUNT - offset);
  const firstNames: string[] = [];
  const lastNames: string[] = [];
  const emails: (string | null)[] = [];
  const phones: (string | null)[] = [];
  const companies: (string | null)[] = [];
  const createdAts: string[] = [];

  for (let i = 0; i < size; i++) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const company = random() < 0.95 ? pick(COMPANIES) : null;
    const domain = company ? `${company.toLowerCase().replace(/[^a-z]/g, '')}.com` : 'mail.com';
    firstNames.push(first);
    lastNames.push(last);
    // The running number keeps every email unique. About 8% of contacts have no email.
    emails.push(
      random() < 0.92 ? `${first}.${last}${offset + i + 1}@${domain}`.toLowerCase() : null,
    );
    phones.push(random() < 0.9 ? phone() : null);
    companies.push(company);
    createdAts.push(new Date(NEWEST - Math.floor(random() * THREE_YEARS_MS)).toISOString());
  }

  // One INSERT per batch: unnest() turns the arrays into rows.
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO contacts (first_name, last_name, email, phone, company, created_at, updated_at)
     SELECT * FROM unnest(
       $1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
       $6::timestamptz[], $6::timestamptz[])
     RETURNING id`,
    [firstNames, lastNames, emails, phones, companies, createdAts],
  );

  const taggedContacts: string[] = [];
  const taggedWith: string[] = [];
  for (const { id } of inserted.rows) {
    TAGS.forEach(([, percent], index) => {
      if (random() * 100 < percent) {
        taggedContacts.push(id);
        taggedWith.push(tagIds[index]!);
      }
    });
  }
  await pool.query(
    `INSERT INTO contact_tags (contact_id, tag_id)
     SELECT * FROM unnest($1::bigint[], $2::bigint[])`,
    [taggedContacts, taggedWith],
  );

  if ((offset / BATCH_SIZE) % 20 === 0 && COUNT > BATCH_SIZE) {
    console.log(`  ${(offset + size).toLocaleString()} / ${COUNT.toLocaleString()}`);
  }
}

// Refresh the planner's statistics so it picks good query plans straight away.
await pool.query('ANALYZE');

const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
console.log(`Seeded ${COUNT.toLocaleString()} contacts in ${seconds}s.`);
await pool.end();
