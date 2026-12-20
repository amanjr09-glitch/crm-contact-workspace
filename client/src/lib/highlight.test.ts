import { describe, expect, it } from 'vitest';
import { splitMatches } from './highlight';

describe('splitMatches', () => {
  it('returns the whole text unmarked when there is nothing to find', () => {
    expect(splitMatches('Priya Patel', '')).toEqual([{ text: 'Priya Patel', match: false }]);
    expect(splitMatches('Priya Patel', 'zzz')).toEqual([{ text: 'Priya Patel', match: false }]);
  });

  it('marks a match whatever its capitalisation', () => {
    expect(splitMatches('Priya Patel', 'pat')).toEqual([
      { text: 'Priya ', match: false },
      { text: 'Pat', match: true },
      { text: 'el', match: false },
    ]);
  });

  it('marks every word of the search', () => {
    expect(splitMatches('Priya Patel', 'patel pri')).toEqual([
      { text: 'Pri', match: true },
      { text: 'ya ', match: false },
      { text: 'Patel', match: true },
    ]);
  });

  it('treats characters like ( and . as plain text', () => {
    expect(splitMatches('a.b (c)', '(c) .')).toEqual([
      { text: 'a', match: false },
      { text: '.', match: true },
      { text: 'b ', match: false },
      { text: '(c)', match: true },
    ]);
  });
});
