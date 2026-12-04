/**
 * Voice utterance → draft entry. Wraps the typed-entry parser with what
 * speech needs: spoken numbers, more income phrases, "last night", a
 * confidence level and character spans for highlighting the transcript.
 *
 *   "Spent four fifty on momo at Thamel" → Rs 450 · Food · "Momo at Thamel"
 *   "Got salary 1,20,000"                → income Rs 1,20,000 · Salary
 */
import type { TxType } from '@/db/types';
import { dateFromOffset, normalizeWord, parseExpense, type ParsedExpense, type ParserContext } from '@/utils/expenseParser';

import { convertNumbers, type Token } from './numbers';

export type Confidence = 'high' | 'medium' | 'low';
export type Span = [start: number, end: number];

export interface ParsedUtterance extends ParsedExpense {
  confidence: Confidence;
  /** Character ranges in the original transcript. */
  spans: { amount: Span | null; category: Span | null };
}

const INCOME_WORDS = new Set([
  'got', 'received', 'receive', 'salary', 'earned', 'earn', 'income', 'refund', 'refunded', 'credited', 'bonus',
]);
/** Words dropped from the edges of the note (beyond the parser's own filler list). */
const EDGE_WORDS = new Set([...INCOME_WORDS, 'spent', 'spend', 'paid', 'pay', 'me', 'for', 'on', 'at', 'of', 'from', 'my', 'the', 'a']);

const sentenceCase = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function incomeHint(words: string[]): boolean {
  for (let i = 0; i < words.length; i++) {
    if (INCOME_WORDS.has(words[i])) return true;
    if (words[i] === 'paid' && words[i + 1] === 'me') return true;
  }
  return false;
}

function cleanNote(note: string): string {
  const parts = note.split(/\s+/).filter(Boolean);
  while (parts.length && EDGE_WORDS.has(normalizeWord(parts[0]))) parts.shift();
  while (parts.length && EDGE_WORDS.has(normalizeWord(parts[parts.length - 1]))) parts.pop();
  return sentenceCase(parts.join(' ').replace(/[.,!?]+$/, ''));
}

export function parseUtterance(transcript: string, ctx: ParserContext): ParsedUtterance {
  let tokens: Token[] = convertNumbers(transcript);

  // "last night" → yesterday, 9 pm.
  let atHour: number | null = null;
  const merged: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const w = normalizeWord(tokens[i].text);
    const next = tokens[i + 1] ? normalizeWord(tokens[i + 1].text) : '';
    if (w === 'last' && (next === 'night' || next === 'evening')) {
      merged.push({ text: 'yesterday', start: tokens[i].start, end: tokens[i + 1].end });
      atHour = next === 'night' ? 21 : 19;
      i++;
    } else {
      merged.push(tokens[i]);
    }
  }
  tokens = merged;

  const text = tokens.map((t) => t.text).join(' ');
  const base = parseExpense(text, ctx);
  const words = tokens.map((t) => normalizeWord(t.text));

  // Type: income phrases win; an income entry never keeps an expense category.
  let type: TxType = base.type === 'income' || incomeHint(words) ? 'income' : 'expense';
  let categoryId = base.categoryId;
  let categoryMatched = base.matched.category;
  const catType = categoryId ? ctx.categoryTypes.get(categoryId) : undefined;
  if (type === 'income' && catType !== 'income') {
    categoryId = [...ctx.categoryTypes].find(([, t]) => t === 'income')?.[0] ?? null;
    categoryMatched = false;
  }
  if (type === 'expense' && catType === 'income') type = 'income';

  let dateIso = base.dateIso;
  if (atHour !== null) {
    const d = dateFromOffset(ctx.now(), base.dayOffset);
    d.setHours(atHour, 0, 0, 0);
    dateIso = d.toISOString();
  }

  // Spans in the ORIGINAL transcript.
  // `text` is the tokens joined by single spaces, so the parser's word index is the token index.
  let amount: Span | null = null;
  const amountTok = base.amountIndex !== null ? tokens[base.amountIndex] : undefined;
  if (amountTok) amount = [amountTok.start, amountTok.end];
  let category: Span | null = null;
  if (categoryMatched && base.matchedKeyword) {
    const kw = base.matchedKeyword;
    const i = words.findIndex((w) => w === kw || w === `${kw}s`);
    if (i >= 0) category = [tokens[i].start, tokens[i].end];
  }

  const confidence: Confidence =
    base.amountPaisa === null ? 'low' : categoryMatched ? 'high' : 'medium';

  return {
    ...base,
    type,
    categoryId,
    dateIso,
    note: cleanNote(base.note),
    matchedKeyword: categoryMatched ? base.matchedKeyword : null,
    matched: { ...base.matched, category: categoryMatched },
    confidence,
    spans: { amount, category },
  };
}
