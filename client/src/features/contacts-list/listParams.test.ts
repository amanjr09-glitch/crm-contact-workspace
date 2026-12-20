import { describe, expect, it } from 'vitest';
import { parseListParams, toFilter, updateListParams } from './listParams';

const parse = (query: string) => parseListParams(new URLSearchParams(query));

describe('parseListParams', () => {
  it('uses the defaults for an empty URL', () => {
    expect(parse('')).toEqual({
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
    });
  });

  it('reads every filter from the URL', () => {
    expect(
      parse(
        'q=smith&company=acme&tagId=3&sort=createdAt&order=desc&cursor=abc' +
          '&createdFrom=2026-01-01&createdTo=2026-01-31&noEmail=true',
      ),
    ).toEqual({
      q: 'smith',
      company: 'acme',
      tagId: '3',
      sort: 'createdAt',
      order: 'desc',
      limit: 25,
      createdFrom: '2026-01-01',
      createdTo: '2026-01-31',
      noEmail: true,
      noPhone: false,
      cursor: 'abc',
    });
  });

  it('ignores a date that is not written as year-month-day', () => {
    expect(parse('createdFrom=yesterday&createdTo=01/02/2026')).toMatchObject({
      createdFrom: '',
      createdTo: '',
    });
  });

  it('reads the rows per page, and ignores a size the UI does not offer', () => {
    expect(parse('limit=50').limit).toBe(50);
    expect(parse('limit=7').limit).toBe(25);
    expect(parse('limit=abc').limit).toBe(25);
  });

  it('falls back to the defaults when the URL was edited by hand into something invalid', () => {
    expect(parse('sort=email&order=sideways&tagId=abc')).toMatchObject({
      sort: '',
      order: 'asc',
      tagId: '',
    });
  });
});

describe('updateListParams', () => {
  const current = new URLSearchParams('q=smith&sort=createdAt&order=desc&cursor=abc');

  it('goes back to the first page when a filter or the sort changes', () => {
    const next = updateListParams(current, { company: 'acme' });

    expect(next.get('company')).toBe('acme');
    expect(next.get('q')).toBe('smith');
    expect(next.has('cursor')).toBe(false);
  });

  it('keeps the other filters when only the page changes', () => {
    const next = updateListParams(current, { cursor: 'next-page' });

    expect(next.toString()).toBe('q=smith&sort=createdAt&order=desc&cursor=next-page');
  });

  it('goes back to the first page when the rows per page changes', () => {
    const next = updateListParams(current, { limit: 50 });

    expect(next.get('limit')).toBe('50');
    expect(next.has('cursor')).toBe(false);
  });

  it('writes the date range and the missing-detail switches to the URL', () => {
    const next = updateListParams(new URLSearchParams(), {
      createdFrom: '2026-01-01',
      noPhone: true,
      noEmail: false,
    });

    expect(next.toString()).toBe('createdFrom=2026-01-01&noPhone=true');
  });

  it('keeps a sort the user chose in the URL, even "name", so it shows as chosen', () => {
    expect(updateListParams(new URLSearchParams(), { sort: 'name' }).toString()).toBe('sort=name');
    expect(parse('sort=name').sort).toBe('name');
    expect(parse('sort=company').sort).toBe('company');
    expect(parse('').sort).toBe('');
  });

  it('leaves empty and default values out of the URL', () => {
    const next = updateListParams(current, { q: '', sort: '', order: 'asc', limit: 25 });

    expect(next.toString()).toBe('');
  });
});

describe('toFilter', () => {
  it('keeps only the filters that are switched on, without sort or paging', () => {
    const params = parse('q=priya&tagId=4&noPhone=true&sort=company&limit=50&cursor=abc');

    expect(toFilter(params)).toEqual({ q: 'priya', tagId: '4', noPhone: 'true' });
  });

  it('is empty when nothing is filtered', () => {
    expect(toFilter(parse(''))).toEqual({});
  });
});
