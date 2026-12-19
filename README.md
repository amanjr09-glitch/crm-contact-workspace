# CRM Contact Workspace

> Browse, search, filter and edit contacts and their tags. Built so that search, filtering,
> sorting and pagination stay fast with millions of contacts.

### Table of Contents

- [Status](#status)
- [Tech Stack](#tech-stack)
- [How To Run](#how-to-run)
- [Folder Structure](#folder-structure)
- [Data Model](#data-model)
- [Important Technical Decisions](#important-technical-decisions)
- [Concurrent Update Approach](#concurrent-update-approach)
- [Measured Performance](#measured-performance)
- [Scale Considerations](#scale-considerations)
- [Testing](#testing)
- [Known Issues](#known-issues)
- [AI Usage](#ai-usage)

The reasoning behind each decision is written up in [docs/DESIGN.md](docs/DESIGN.md).

---

## Status

| Part | State |
| --- | --- |
| Backend API | Complete, 68 tests |
| Database schema, migrations, seed data | Complete |
| Frontend data layer (API client, query hooks, URL state) | Complete, 11 tests |
| Frontend screens | In progress |

## Tech Stack

**Backend**

- Node.js 22 + TypeScript
- Express 5
- PostgreSQL 17, queried with hand-written SQL through `pg`
- Zod (input validation)
- Vitest + Supertest (tests run against a real Postgres database)

**Frontend**

- React 19 + TypeScript
- Vite
- TanStack Query (server state and caching)
- React Router (the list's filters live in the URL)
- Vitest

---

## How To Run

You need Node 22+ and Docker.

```sh
# 1. Start PostgreSQL (port 5433)
docker compose up -d

# 2. Backend: http://localhost:4000
cd server
npm install
npm run seed      # 10,000 contacts
npm run dev

# 3. Frontend: http://localhost:5173
cd client
npm install
npm run dev
```

The backend applies database migrations on startup. No `.env` file is needed locally; the
defaults match `docker-compose.yml`. To change them, copy `server/.env.example` to `server/.env`.

| Script (in `server/`) | What it does |
| --- | --- |
| `npm run seed -- --reset` | Replace the data with a fresh 10,000 contacts |
| `npm run seed -- --reset --count=1000000` | Seed one million contacts (about a minute) |
| `npm test` | Run the tests |
| `npm run check` | Type check, lint and tests in one go |

---

## Folder Structure

```
server/
  migrations/            SQL migrations, applied in name order
  src/
    config/              Environment variables
    db/                  Connection pool, transactions, migration runner
    modules/
      contacts/          List, view and update contacts
      tags/              Add, remove and bulk-assign tags
      activity/          Contact activity history
    shared/              Error types, the error handler, shared validation
    scripts/             Migrate and seed commands
    test/                Test database setup and helpers
client/
  src/
    api/                 Typed API client and TanStack Query hooks
    features/            One folder per screen area
```

Each backend module has the same three layers:

- `*.routes.ts` validates the request and sends the response.
- `*.service.ts` holds the rules: transactions, conflicts, activity logging.
- `*.repository.ts` holds the SQL.

## Data Model

```
contacts                         tags
  id          bigint PK            id    bigint PK
  first_name  text                 name  text (unique, case-insensitive)
  last_name   text
  email       text unique        contact_tags
  phone       text                 contact_id  FK -> contacts
  company     text                 tag_id      FK -> tags
  version     int                  PK (contact_id, tag_id)
  created_at  timestamptz
  updated_at  timestamptz        activities
  sort_name   generated            id          bigint PK
  search_text generated            contact_id  FK -> contacts
                                   type        CONTACT_UPDATED | TAG_ADDED | TAG_REMOVED
                                   details     jsonb
                                   created_at  timestamptz
```

The full schema with a comment on every index is in
[server/migrations/001_init.sql](server/migrations/001_init.sql).

## Important Technical Decisions

- **PostgreSQL instead of SQLite.** It gives trigram indexes for search and real row locks,
  and the scale answers below are things the code already does.
- **Plain SQL, no ORM.** Every query and the index it uses can be read in one repository file.
- **Search uses one generated column.** `search_text` holds the lowercase name, email and
  phone digits. A GIN trigram index on it makes `LIKE '%term%'` an index lookup. Each word
  typed must match, in any order.
- **Cursor pagination, not page numbers.** The next page is "the 25 rows after this one",
  which is an index seek at any depth. The trade-off is Next and Previous only, with no
  jumping to page 400.
- **The result count is capped at 10,000.** Counting every match costs as much as reading
  every match, so the UI shows "10,000+".
- **Email uniqueness is enforced by the database.** A check in application code can be
  beaten by two requests arriving together; a `UNIQUE` constraint cannot.
- **Activity is written in the same transaction as the change it describes.**
- **Tags are fetched once per page.** One query loads the tags for all 25 rows.

## Concurrent Update Approach

Optimistic locking with a version number.

1. Every contact has a `version`. The client receives it when it loads the contact.
2. A save sends that version back with the changes.
3. The server locks the row, compares versions and only then updates, adding one to the version.
4. If the versions differ, someone else saved first. The server answers `409 VERSION_CONFLICT`
   with the current contact, and nothing is overwritten.

Nothing is locked while a user has a form open, so an abandoned tab never blocks anyone.

Adding or removing a tag does not use the version. Two users tagging the same contact both
succeed and nothing is lost, so there is no overwrite to prevent.

## Measured Performance

One million contacts and about 970,000 tag links, PostgreSQL 17 in Docker on a laptop.
Times are full HTTP requests, including the capped count and the tags query.

| Request | Time |
| --- | --- |
| First page, sorted by name | 3 ms |
| First page, newest first | 3 ms |
| Page from the middle of the list, by cursor | 3 ms |
| Search two words (`priya patel`, 420 matches) | 6 ms |
| Search by phone (`(415) 555-01`) | 7 ms |
| Search + tag filter + company filter | 14 ms |
| Company filter (`acme`) | 21 ms |
| Tag filter (VIP), newest first | 26 ms |
| Search a very common word (`smith`, about 20,000 matches) | 41 ms |
| Search two characters (cannot use the trigram index) | 57 ms |

Cursor against offset, reaching the same row 500,000 rows in (query time only):

| Approach | Rows read | Time |
| --- | --- | --- |
| `OFFSET 500000` | 500,025 | 51.8 ms |
| Cursor | 25 | 0.05 ms |

## Scale Considerations

**Millions of contacts per large account**

- Add `account_id` to every table and put it first in every index, so one account's queries
  never touch another account's rows.
- Partition `contacts` and `activities` by account (hash) once single tables get large.
- Move `activities` to time-based partitions and drop or archive old ones.

**Millions of contact updates per day**

- That is tens of writes per second on average, which one Postgres primary handles. The cost
  to watch is the trigram index, which is expensive to update.
- Move search to a dedicated engine (OpenSearch or similar), fed from Postgres through an
  outbox table, and drop the trigram index.
- Write activity through a queue so a burst of updates does not wait on history inserts.
- Run bulk tagging as a background job with progress, instead of inside one request.

**Frequent searches and filters**

- Send list and search reads to read replicas.
- Cache the tag list and other small, rarely changing lookups.
- Require at least three characters before searching, since shorter terms cannot use the index.
- Debounce the search box and cancel requests that are no longer needed (the client's query
  layer already cancels them).

**Many simultaneous users**

- Put PgBouncer in front of Postgres; connections are the first thing to run out.
- Run several stateless API instances behind a load balancer. The API holds no session state.
- Add rate limiting per user and a statement timeout so one bad query cannot hold a connection.
- Push live updates (SSE or WebSocket) so users see changes before they hit a conflict.

## Testing

```sh
cd server && npm test     # 68 tests, needs the Docker database running
cd client && npm test     # 11 tests
```

The backend tests make real HTTP requests against a real Postgres database, because the
riskiest behaviour lives in SQL. They concentrate on:

- **Concurrent updates:** a stale save is rejected, and of two simultaneous saves exactly one wins.
- **Pagination:** walking forward and back through rows with identical names and timestamps,
  in every sort order, never skips or repeats a row.
- **Data integrity:** duplicate emails (ignoring case) are rejected; many contacts may have no email.
- **Search and filters:** name, email, phone with punctuation, word order, and `%` as a literal.
- **Bulk tagging:** counts of added, already tagged and missing contacts, with activity only
  for contacts that actually changed.
- **Validation:** every rejected input returns 400 and names the field.

## Known Issues

- Frontend screens are still being built.
- Contacts cannot be created or deleted through the API; the brief asks for browse, view and update.
- No authentication and no multi-account support.
- Search terms shorter than three characters fall back to a scan (57 ms at one million rows).
- Bulk tagging accepts at most 1,000 contacts per request and cannot target "everything
  matching this filter".
- The client's TypeScript types are copied from the server's by hand.

## AI Usage

- **Tool:** Claude Code.
- **Used for:** discussing the design options, writing the tests and implementation, and
  running the one-million-row measurements above.
