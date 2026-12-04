/**
 * Money helpers. All amounts are stored as integer paisa (1 Rs. = 100 paisa).
 * Parsing is string-based so we never round-trip through binary floats.
 */

export const CURRENCY_PREFIX = 'Rs';
/** U+2212 MINUS SIGN — the design uses a true minus, not a hyphen. */
export const MINUS = '\u2212';

/**
 * Convert user input ("250", "250.5", "1,250.75", "1.5k", 250.5) to integer paisa.
 * Returns null if the input is not a valid non-negative amount.
 * Extra decimal places beyond 2 are truncated (not rounded) to stay predictable.
 */
export function toPaisa(input: string | number): number | null {
  let s = typeof input === 'number' ? numberToPlainString(input) : input;
  s = s.trim().toLowerCase().replace(/^rs\.?\s*/, '').replace(/,/g, '');
  if (!s) return null;

  // "1.5k" → shift the decimal point 3 places right.
  let shift = 0;
  if (s.endsWith('k')) {
    shift = 3;
    s = s.slice(0, -1);
  }

  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[1] === '' && (m[2] ?? '') === '')) return null;

  const digits = (m[1] ?? '') + (m[2] ?? '');
  // Paisa = all digits up to 2 places past the (shifted) decimal point; pad with zeros.
  const keep = (m[1] ?? '').length + shift + 2;
  const paisaStr = (digits + '0'.repeat(keep)).slice(0, keep).replace(/^0+(?=\d)/, '');
  const paisa = Number(paisaStr || '0');
  if (!Number.isSafeInteger(paisa)) return null;
  return paisa;
}

function numberToPlainString(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '';
  // toFixed(6) avoids exponent notation; trailing digits get truncated by toPaisa.
  return n.toFixed(6);
}

/** Group an integer string the South-Asian way: 1,25,000. */
function groupIndian(intStr: string): string {
  if (intStr.length <= 3) return intStr;
  const last3 = intStr.slice(-3);
  const rest = intStr.slice(0, -3);
  return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
}

/**
 * Format paisa for display: "Rs 250" when whole, "Rs 250.50" when fractional,
 * with lakh-style grouping ("Rs 1,25,000"). Negative values get a leading minus.
 */
export function formatNPR(paisa: number, opts: { prefix?: boolean } = {}): string {
  const { prefix = true } = opts;
  const negative = paisa < 0;
  const abs = Math.abs(Math.trunc(paisa));
  const rupees = Math.floor(abs / 100);
  const cents = abs % 100;
  let body = groupIndian(String(rupees));
  if (cents !== 0) body += '.' + String(cents).padStart(2, '0');
  const sign = negative ? '-' : '';
  return prefix ? `${sign}${CURRENCY_PREFIX} ${body}` : `${sign}${body}`;
}

/** Plain decimal string for inputs/exports: 25050 → "250.50", 25000 → "250". */
export function paisaToInput(paisa: number): string {
  return formatNPR(paisa, { prefix: false }).replace(/,/g, '');
}

/** "−Rs 450" for expenses, "+Rs 1,20,000" for income. */
export function formatSigned(paisa: number, type: 'expense' | 'income'): string {
  return `${type === 'income' ? '+' : MINUS}${formatNPR(Math.abs(paisa))}`;
}

/** Whole rupees part + optional ".50" part, for the big balance ("Rs 84,250" + ".00"). */
export function splitNPR(paisa: number): { whole: string; fraction: string } {
  const negative = paisa < 0;
  const abs = Math.abs(Math.trunc(paisa));
  const whole = `${negative ? MINUS : ''}${CURRENCY_PREFIX} ${groupIndian(String(Math.floor(abs / 100)))}`;
  return { whole, fraction: `.${String(abs % 100).padStart(2, '0')}` };
}

/** Group a plain rupee string ("120000" or "1250.5") for the keypad display: "1,20,000" / "1,250.5". */
export function groupRupeeInput(input: string): string {
  const [int, frac] = input.split('.');
  const grouped = groupIndian(String(Number(int || '0')));
  return frac !== undefined ? `${grouped}.${frac}` : grouped;
}
