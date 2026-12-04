export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'] as const;
export type Key = (typeof KEYS)[number];
const MAX_DIGITS = 9;

/** Keypad rules from the design: max 9 digits, one ".", 2 decimals, ⌫ on one digit → "0". */
export function pressKey(amount: string, key: Key): string {
  if (key === 'del') return amount.length > 1 ? amount.slice(0, -1) : '0';
  if (key === '.') return amount.includes('.') ? amount : `${amount}.`;
  const [, frac] = amount.split('.');
  if (frac !== undefined && frac.length >= 2) return amount;
  if (amount.replace('.', '').length >= MAX_DIGITS) return amount;
  return (amount === '0' ? '' : amount) + key;
}
