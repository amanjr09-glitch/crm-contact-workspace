import type { SortField, SortOrder } from '../../api/types';
import { LOCAL_TIME_ZONE } from '../../lib/format';

/**
 * The list's search, filters, sort and page live in the URL, not in component state.
 * That makes the back button, refresh and sharing a link all work without extra code.
 */
export interface ListParams {
  q: string;
  company: string;
  tagId: string;
  /** '' means the user has not chosen a sort; the server then lists the newest contacts first. */
  sort: SortField | '';
  order: SortOrder;
  /** Rows per page. */
  limit: number;
  /** Created between these days ("2026-01-31"), both included. Empty means no limit. */
  createdFrom: string;
  createdTo: string;
  /** Only contacts that have no email / no phone. */
  noEmail: boolean;
  noPhone: boolean;
  cursor?: string;
}

export const PAGE_SIZES = [10, 25, 50, 100];

const DEFAULTS = {
  q: '',
  company: '',
  tagId: '',
  sort: '',
  order: 'asc',
  limit: 25,
  createdFrom: '',
  createdTo: '',
  noEmail: false,
  noPhone: false,
} as const;

const isDay = (value: string | null): value is string => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');

export function parseListParams(search: URLSearchParams): ListParams {
  const sort = search.get('sort');
  const order = search.get('order');
  const tagId = search.get('tagId') ?? '';
  const cursor = search.get('cursor');
  const limit = Number(search.get('limit'));
  const createdFrom = search.get('createdFrom');
  const createdTo = search.get('createdTo');

  return {
    q: search.get('q') ?? DEFAULTS.q,
    company: search.get('company') ?? DEFAULTS.company,
    // A URL can be edited by hand, so anything unexpected falls back to the default.
    tagId: /^\d+$/.test(tagId) ? tagId : DEFAULTS.tagId,
    sort: sort === 'createdAt' || sort === 'name' || sort === 'company' ? sort : DEFAULTS.sort,
    order: order === 'desc' ? order : DEFAULTS.order,
    limit: PAGE_SIZES.includes(limit) ? limit : DEFAULTS.limit,
    createdFrom: isDay(createdFrom) ? createdFrom : DEFAULTS.createdFrom,
    createdTo: isDay(createdTo) ? createdTo : DEFAULTS.createdTo,
    noEmail: search.get('noEmail') === 'true',
    noPhone: search.get('noPhone') === 'true',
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
    if (value && !isDefault) next.set(key, String(value));
  }
  return next;
}

/**
 * Only the filters, in the form the server takes them. Used by the actions that work on
 * "everything that matches" (tag all, export all), which ignore sort and paging.
 */
export function toFilter(params: ListParams): Record<string, string> {
  const filter: Record<string, string> = {};
  if (params.q) filter.q = params.q;
  if (params.tagId) filter.tagId = params.tagId;
  if (params.company) filter.company = params.company;
  if (params.createdFrom) filter.createdFrom = params.createdFrom;
  if (params.createdTo) filter.createdTo = params.createdTo;
  if (params.createdFrom || params.createdTo) filter.timeZone = LOCAL_TIME_ZONE;
  if (params.noEmail) filter.noEmail = 'true';
  if (params.noPhone) filter.noPhone = 'true';
  return filter;
}
