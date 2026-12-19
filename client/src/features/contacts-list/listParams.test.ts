import { describe, expect, it } from 'vitest';
import { parseListParams, updateListParams } from './listParams';

const parse = (query: string) => parseListParams(new URLSearchParams(query));

describe('parseListParams', () => {
  it('uses the defaults for an empty URL', () => {
    expect(parse('')).toEqual({ q: '', company: '', tagId: '', sort: 'name', order: 'asc' });
  });

  it('reads every filter from the URL', () => {
    expect(parse('q=smith&company=acme&tagId=3&sort=createdAt&order=desc&cursor=abc')).toEqual({
      q: 'smith',
      company: 'acme',
      tagId: '3',
      sort: 'createdAt',
      order: 'desc',
      cursor: 'abc',
    });
  });

  it('falls back to the defaults when the URL was edited by hand into something invalid', () => {
    expect(parse('sort=email&order=sideways&tagId=abc')).toMatchObject({
      sort: 'name',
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

  it('leaves empty and default values out of the URL', () => {
    const next = updateListParams(current, { q: '', sort: 'name', order: 'asc' });

    expect(next.toString()).toBe('');
  });
});
