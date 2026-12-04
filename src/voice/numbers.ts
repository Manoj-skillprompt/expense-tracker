/**
 * Spoken numbers → digits, keeping where each token came from so the Voice
 * screen can highlight the original words.
 *
 *   "four fifty"          → 450   (colloquial: hundreds said as a pair)
 *   "twelve hundred"      → 1200
 *   "two lakh fifty thousand" → 250000
 *   "1.5 lakh" / "2 hazar" → 150000 / 2000 (digit + scale always converts)
 *   "५००"                 → 500   (Devanagari digits)
 *
 * Plain number words are only converted when the sentence has no digit
 * amount, so "one momo 250" keeps 250 as the amount.
 */

export interface Token {
  /** Text handed to the parser (digits after conversion). */
  text: string;
  /** Range in the ORIGINAL string. */
  start: number;
  end: number;
  /** True if this token was produced from number words / a scale. */
  converted?: boolean;
}

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
/** Romanised Nepali units: only numbers when next to a scale word ("ek hajar", "dui sau"). */
const NEPALI_UNITS: Record<string, number> = {
  ek: 1, dui: 2, tin: 3, char: 4, chaar: 4, panch: 5, pach: 5, chha: 6, saat: 7, sat: 7, aath: 8, nau: 9, das: 10,
  bis: 20, tis: 30, chalis: 40, pachas: 50,
};
const HUNDRED = new Set(['hundred', 'sau', 'say', 'saya']);
const SCALES: Record<string, number> = {
  thousand: 1_000, hazar: 1_000, hajar: 1_000, hazaar: 1_000, hajaar: 1_000,
  lakh: 100_000, lakhs: 100_000, lac: 100_000, lacs: 100_000, lak: 100_000,
  crore: 10_000_000, crores: 10_000_000, karod: 10_000_000, karor: 10_000_000,
};

const DEVANAGARI_DIGITS = /[०-९]/g;
export const toAsciiDigits = (s: string) =>
  s.replace(DEVANAGARI_DIGITS, (d) => String(d.charCodeAt(0) - 0x0966));

const clean = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}.]+|[^\p{L}\p{N}]+$/gu, '');
const DIGIT_RE = /^(?:rs\.?)?\d[\d,]*(?:\.\d+)?k?$/i;

const isScale = (w: string) => HUNDRED.has(w) || w in SCALES;
/** Hundred-words that are also ordinary words ("let's say …"): never START a number. */
const AMBIGUOUS_SCALE = new Set(['say']);
const isSmall = (w: string) => w in UNITS || w in TENS;

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    out.push({ text: toAsciiDigits(m[0]), start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** Value of a run of number words, or null if it isn't one. */
export function wordsToNumber(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let last: 'none' | 'unit' | 'tens' | 'hundred' = 'none';
  let any = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    if (w === 'and') continue;
    let small: number | undefined = UNITS[w] ?? TENS[w];
    if (small === undefined && w in NEPALI_UNITS && next !== undefined && isScale(next)) small = NEPALI_UNITS[w];
    if (small === undefined && w === 'a' && next !== undefined && isScale(next)) small = 1;

    if (small !== undefined) {
      if (last === 'tens' && small < 10) current += small; // twenty five
      else if (last === 'unit' || last === 'tens') current = current * 100 + small; // four fifty, twelve fifty
      else current += small; // after "hundred" or at the start
      last = small >= 20 && small % 10 === 0 ? 'tens' : 'unit';
      any = true;
    } else if (HUNDRED.has(w)) {
      current = (current || 1) * 100;
      last = 'hundred';
      any = true;
    } else if (w in SCALES) {
      total += (current || 1) * SCALES[w];
      current = 0;
      last = 'none';
      any = true;
    } else {
      return null;
    }
  }
  return any ? total + current : null;
}

function digitValue(raw: string): number | null {
  const s = raw.toLowerCase().replace(/^rs\.?/, '').replace(/,/g, '');
  const k = s.endsWith('k');
  const n = Number(k ? s.slice(0, -1) : s);
  if (!Number.isFinite(n)) return null;
  return k ? n * 1000 : n;
}

/** Up to 2 decimal places, no trailing zeros ("150000", "12.5"). */
const fmt = (n: number) => String(Math.round(n * 100) / 100);

const scaleValue = (w: string) => (HUNDRED.has(w) ? 100 : SCALES[w]);

/** Last index of the number-word run starting at `i` ("twenty five", "two lakh and fifty thousand"). */
function runEnd(words: string[], i: number): number {
  let j = i;
  while (
    j + 1 < words.length &&
    (isSmall(words[j + 1]) ||
      isScale(words[j + 1]) ||
      (words[j + 1] === 'and' && j + 2 < words.length && (isSmall(words[j + 2]) || isScale(words[j + 2]))) ||
      (words[j + 1] in NEPALI_UNITS && j + 2 < words.length && isScale(words[j + 2])))
  ) {
    j++;
  }
  return j;
}

/** Convert spoken numbers in `text`; returns tokens that map back to the original. */
export function convertNumbers(text: string): Token[] {
  const tokens = tokenize(text);
  const words = tokens.map((t) => clean(t.text));
  const out: Token[] = [];
  const hasDigitAmount = words.some((w, i) => DIGIT_RE.test(w) && !(i + 1 < words.length && isScale(words[i + 1])));

  for (let i = 0; i < tokens.length; i++) {
    const w = words[i];

    // 1. digit + scale ("1.5 lakh", "2 hazar", "5 hundred") — always.
    if (DIGIT_RE.test(w) && i + 1 < tokens.length && isScale(words[i + 1])) {
      let j = i + 1;
      let value = (digitValue(w) ?? 0) * scaleValue(words[j]);
      // "1 lakh 20 thousand"
      while (j + 2 < tokens.length && DIGIT_RE.test(words[j + 1]) && isScale(words[j + 2])) {
        value += (digitValue(words[j + 1]) ?? 0) * scaleValue(words[j + 2]);
        j += 2;
      }
      // A smaller remainder after the last scale: "1 lakh 20,000", "2 thousand (and) 500",
      // "1 lakh twenty thousand". Only if it is below that scale, so it can't be a separate number.
      const lastScale = scaleValue(words[j]);
      const k = words[j + 1] === 'and' ? j + 2 : j + 1;
      if (k < tokens.length && DIGIT_RE.test(words[k]) && !isScale(words[k + 1] ?? '')) {
        const v = digitValue(words[k]);
        if (v !== null && v > 0 && v < lastScale) {
          value += v;
          j = k;
        }
      } else if (k < tokens.length && (isSmall(words[k]) || (words[k] in NEPALI_UNITS && isScale(words[k + 1] ?? '')))) {
        const e = runEnd(words, k);
        const v = wordsToNumber(words.slice(k, e + 1));
        if (v !== null && v > 0 && v < lastScale) {
          value += v;
          j = e;
        }
      }
      out.push({ text: fmt(value), start: tokens[i].start, end: tokens[j].end, converted: true });
      i = j;
      continue;
    }

    // 2. number words — only when there is no digit amount.
    const startsRun =
      isSmall(w) ||
      (isScale(w) && !AMBIGUOUS_SCALE.has(w)) ||
      ((w in NEPALI_UNITS || w === 'a') && i + 1 < words.length && isScale(words[i + 1]));
    if (!hasDigitAmount && startsRun && !(w === 'a' && !isScale(words[i + 1] ?? ''))) {
      const j = runEnd(words, i);
      // A lone "a"/"one" before a non-number is not an amount worth taking over a keyword.
      const value = wordsToNumber(words.slice(i, j + 1));
      if (value !== null && value > 0) {
        out.push({ text: fmt(value), start: tokens[i].start, end: tokens[j].end, converted: true });
        i = j;
        continue;
      }
    }

    out.push(tokens[i]);
  }
  return out;
}
