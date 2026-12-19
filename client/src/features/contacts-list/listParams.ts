import type { SortField, SortOrder } from '../../api/types';

/**
 * The list's search, filters, sort and page live in the URL, not in component state.
 * That makes the back button, refresh and sharing a link all work without extra code.
 */
export interface ListParams {
  q: string;
  company: string;
  tagId: string;
  sort: SortField;
  order: SortOrder;
  cursor?: string;
}

const DEFAULTS = { q: '', company: '', tagId: '', sort: 'name', order: 'asc' } as const;

export function parseListParams(search: URLSearchParams): ListParams {
  const sort = search.get('sort');
  const order = search.get('order');
  const tagId = search.get('tagId') ?? '';
  const cursor = search.get('cursor');

  return {
    q: search.get('q') ?? DEFAULTS.q,
    company: search.get('company') ?? DEFAULTS.company,
    // A URL can be edited by hand, so anything unexpected falls back to the default.
    tagId: /^\d+$/.test(tagId) ? tagId : DEFAULTS.tagId,
    sort: sort === 'createdAt' ? sort : DEFAULTS.sort,
    order: order === 'desc' ? order : DEFAULTS.order,
    ...(cursor && { cursor }),
  };
}

/**
 * Returns the URL params after applying `changes`.
 * Changing a filter or the sort drops the cursor: a position in the old list means
 * nothing in the new one, so the user starts again from the first page.
 */
export function updateListParams(
  current: URLSearchParams,
  changes: Partial<ListParams>,
): URLSearchParams {
  const merged: ListParams = { ...parseListParams(current), ...changes };
  if (!('cursor' in changes)) delete merged.cursor;

  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    const isDefault = value === DEFAULTS[key as keyof typeof DEFAULTS];
    if (value && !isDefault) next.set(key, value);
  }
  return next;
}
