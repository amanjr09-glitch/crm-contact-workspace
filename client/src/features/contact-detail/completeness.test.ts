import { describe, expect, it } from 'vitest';
import { makeContact } from '../../test/renderApp';
import { completeness } from './completeness';

describe('completeness', () => {
  it('is 100% when email, phone, company and a tag are all there', () => {
    const result = completeness(makeContact());

    expect(result.percent).toBe(100);
    expect(result.steps.every((step) => step.done)).toBe(true);
  });

  it('counts each missing detail', () => {
    const result = completeness(makeContact({ phone: null, tags: [] }));

    expect(result.percent).toBe(50);
    expect(result.steps.filter((step) => !step.done).map((step) => step.label)).toEqual([
      'Add a phone number',
      'Add at least one tag',
    ]);
  });

  it('is 0% for a contact that only has a name', () => {
    expect(
      completeness(makeContact({ email: null, phone: null, company: null, tags: [] })).percent,
    ).toBe(0);
  });
});
