-- Lets the list be sorted by company with the same cursor paging as name and date.
-- The index is on exactly the expression the query sorts by: the company in lower case,
-- with '' for contacts that have none (so they sort together, first), then the id to
-- break ties. COLLATE "C" compares plain bytes, which is what the cursor comparison uses.
CREATE INDEX contacts_sort_company_idx
  ON contacts ((coalesce(lower(company), '') COLLATE "C"), id);
