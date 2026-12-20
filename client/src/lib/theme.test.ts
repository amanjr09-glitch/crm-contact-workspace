import { describe, expect, it } from 'vitest';
import { pickTheme } from './theme';

describe('pickTheme', () => {
  it('uses the saved choice when there is one', () => {
    expect(pickTheme('dark', false)).toBe('dark');
    expect(pickTheme('light', true)).toBe('light');
  });

  it('follows the computer setting when nothing is saved', () => {
    expect(pickTheme(null, true)).toBe('dark');
    expect(pickTheme(null, false)).toBe('light');
  });

  it('ignores a saved value it does not know', () => {
    expect(pickTheme('purple', true)).toBe('dark');
  });
});
