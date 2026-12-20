-- How many contacts have each tag, kept on the tag itself.
-- Counting contact_tags on every request took about 490 ms with one million links.
-- The number is updated in the same statement that adds or removes a link
-- (see attach and detach in tags.repository.ts), so it cannot drift.
ALTER TABLE tags ADD COLUMN contact_count INT NOT NULL DEFAULT 0 CHECK (contact_count >= 0);

UPDATE tags t
SET contact_count = (SELECT count(*) FROM contact_tags ct WHERE ct.tag_id = t.id);
