# Design

The decisions behind the CRM Contact Workspace, and why each was made.

## Goal

A contact workspace where users browse, search, filter, sort, view and edit
contacts and manage their tags. Search, filtering, sorting and pagination run
in the database, and the design assumes one account can hold millions of
contacts.

## Not in scope

- Deleting contacts (the brief only asks for browse, view, update). Adding a contact was
  included later so the list is not read-only; it writes no activity entry, because the
  brief defines only three activity types.
- Authentication and multiple accounts (see "Scale" in the README).
- Selecting "all contacts matching this filter" for a bulk action.

## Approaches considered

| Approach | Trade-off | Decision |
| --- | --- | --- |
| PostgreSQL | Needs Docker locally. Gives trigram indexes, real transactions and a free hosted tier that keeps data. | **Chosen** |
| SQLite | One file, zero setup. Free hosts wipe the disk, and the scale story becomes "what I would do" instead of "what I did". | Rejected |
| SQLite locally, Postgres deployed | Two SQL dialects to test and defend. | Rejected |

## Architecture

```
React (Vite)  ──HTTP/JSON──►  Express API  ──SQL──►  PostgreSQL
```

The backend has three layers, and each has one job:

| Layer | Job | Knows about |
| --- | --- | --- |
| `*.routes.ts` | Parse and validate the HTTP request, send the response | Express, Zod |
| `*.service.ts` | Business rules: transactions, conflicts, activity logging | Nothing about HTTP or SQL text |
| `*.repository.ts` | SQL queries and mapping rows to objects | `pg` |

SQL is written by hand instead of through an ORM, so every query and the index
it uses can be read and explained.

## Data model

```
contacts                         tags
  id          bigint PK            id    bigint PK
  first_name  text                 name  text (unique, case-insensitive)
  last_name   text
  email       text unique        contact_tags
  phone       text                 contact_id  FK ─► contacts
  company     text                 tag_id      FK ─► tags
  version     int                  PK (contact_id, tag_id)
  created_at  timestamptz
  updated_at  timestamptz        activities
  sort_name   generated            id          bigint PK
  search_text generated            contact_id  FK ─► contacts
                                   type        CONTACT_UPDATED | TAG_ADDED | TAG_REMOVED
                                   details     jsonb
                                   created_at  timestamptz
```

- `sort_name` is `lower(first_name || ' ' || last_name)`. It is stored so that
  "sort by name" can use a plain index.
- `search_text` is the lowercase name, email and phone digits joined together.
  One trigram index on it answers "search by name, email or phone".
- Email is stored lowercase. A `UNIQUE` constraint enforces "unique when
  present", because Postgres treats `NULL`s as different from each other.

## Key decisions

### Search: one generated column and a trigram index

`WHERE search_text LIKE '%term%'` normally scans the whole table. A GIN
trigram index (`pg_trgm`) lets Postgres answer it from the index. The search
string is split into words and every word must match, so "smith john" finds
John Smith.

Limit: a word shorter than three characters cannot use the trigram index.

### Pagination: cursors, not page numbers

`OFFSET 500000` makes the database read and throw away 500,000 rows. Cursor
(keyset) pagination instead says "give me the 25 rows after this one", which
is an index lookup no matter how deep the page is.

The cursor is the sort value and id of the last row on the page, base64
encoded. The id breaks ties, so rows with the same name or timestamp are never
skipped or repeated.

The cost: the UI has Next and Previous, but cannot jump to page 400.

### Result count is exact

The API counts every match, so the list shows the true total. Counting every match
is as slow as reading every match: with millions of rows and a broad filter, this is
the first query to cap ("10,000+") or replace with the planner's estimate.

### Concurrent updates: optimistic locking

Each contact has a `version` number. The client sends the version it loaded.
The update runs only if that version is still current, then adds one. A stale
save gets `409 VERSION_CONFLICT` with the current contact, and the UI shows
both versions so the user can decide.

Nothing is locked while a user has a form open, so an abandoned tab never
blocks anyone.

### Tags do not use the version check

Adding or removing a tag is a set operation: two users adding different tags
both succeed and neither loses anything. Requiring a version would create
conflicts with no data at risk.

### Activity is written in the same transaction as the change

A change and its activity row are committed together or not at all, so the
history can never disagree with the data.

## API

All errors use one shape: `{ "error": { "code", "message", "details" } }`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/contacts` | List. Query: `q`, `tagId`, `company`, `createdFrom`, `createdTo`, `noEmail`, `noPhone`, `sort`, `order`, `limit`, `cursor` |
| POST | `/api/contacts` | Add a contact. Only the names are required |
| POST | `/api/contacts/import` | Add up to 500 contacts, each judged on its own |
| GET | `/api/contacts/export` | The matching contacts as a CSV file, streamed |
| GET | `/api/activity` | Every contact's changes, newest first, paged with `before` |
| GET | `/api/events` | Live stream of changes (Server-Sent Events) |
| GET | `/api/contacts/:id` | One contact with its tags |
| PATCH | `/api/contacts/:id` | Update fields. Body must include `version` |
| GET | `/api/contacts/:id/activity` | Recent activity |
| POST | `/api/contacts/:id/tags` | Add a tag by name (created if new) |
| DELETE | `/api/contacts/:id/tags/:tagId` | Remove a tag |
| POST | `/api/contacts/bulk/tags` | Assign one tag to up to 1,000 contacts |
| GET | `/api/tags` | All tags, each with its contact count |
| GET | `/api/companies` | Every company name once, for the filter's pick list |
