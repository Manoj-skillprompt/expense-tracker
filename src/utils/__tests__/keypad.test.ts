import { pressKey, type Key } from '@/utils/keypad';

const type = (keys: Key[], start = '0') => keys.reduce(pressKey, start);

describe('keypad', () => {
  it('replaces the leading zero and caps at 9 digits', () => {
    expect(type(['1', '2', '5', '0'])).toBe('1250');
    expect(type(['9', '9', '9', '9', '9', '9', '9', '9', '9', '9'])).toBe('999999999');
  });
  it('allows one decimal point and 2 decimals', () => {
    expect(type(['1', '.', '.', '5', '0', '7'])).toBe('1.50');
    expect(type(['.', '5'])).toBe('0.5');
  });
  it('backspace on one digit resets to 0', () => {
    expect(type(['7', 'del'])).toBe('0');
    expect(type(['del'])).toBe('0');
    expect(type(['1', '2', 'del'])).toBe('12'.slice(0, 1));
  });
});
