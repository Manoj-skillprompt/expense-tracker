import { formatNPR, paisaToInput, toPaisa } from '@/utils/currency';

describe('toPaisa', () => {
  it.each<[string | number, number | null]>([
    ['250', 25000],
    ['250.5', 25050],
    ['250.50', 25050],
    ['250.505', 25050], // truncates beyond 2 dp
    ['0.05', 5],
    ['.5', 50],
    ['1,250.75', 125075],
    ['Rs. 99', 9900],
    ['rs 99.9', 9990],
    ['1.5k', 150000],
    ['2k', 200000],
    ['0.1', 10], // no float drift
    [0.1 + 0.2, 30],
    [250.5, 25050],
    ['', null],
    ['abc', null],
    ['.', null],
    ['-5', null],
    [-5, null],
  ])('%p → %p', (input, expected) => {
    expect(toPaisa(input)).toBe(expected);
  });
});

describe('formatNPR', () => {
  it.each<[number, string]>([
    [25000, 'Rs 250'],
    [25050, 'Rs 250.50'],
    [5, 'Rs 0.05'],
    [0, 'Rs 0'],
    [100000, 'Rs 1,000'],
    [12500000, 'Rs 1,25,000'],
    [1234567890, 'Rs 1,23,45,678.90'],
    [-25000, '-Rs 250'],
  ])('%p → %p', (paisa, expected) => {
    expect(formatNPR(paisa)).toBe(expected);
  });

  it('can omit prefix', () => {
    expect(formatNPR(25050, { prefix: false })).toBe('250.50');
  });
});

describe('paisaToInput', () => {
  it('drops grouping for editable input', () => {
    expect(paisaToInput(12500050)).toBe('125000.50');
    expect(paisaToInput(25000)).toBe('250');
  });
});

describe('design formatting', () => {
  const { formatSigned, splitNPR, groupRupeeInput } = jest.requireActual('@/utils/currency');
  it('signs amounts with a true minus', () => {
    expect(formatSigned(45000, 'expense')).toBe('\u2212Rs 450');
    expect(formatSigned(12000000, 'income')).toBe('+Rs 1,20,000');
  });
  it('splits the balance into whole and paisa parts', () => {
    expect(splitNPR(8425000)).toEqual({ whole: 'Rs 84,250', fraction: '.00' });
    expect(splitNPR(-5050)).toEqual({ whole: '\u2212Rs 50', fraction: '.50' });
  });
  it('groups keypad input', () => {
    expect(groupRupeeInput('120000')).toBe('1,20,000');
    expect(groupRupeeInput('1250.')).toBe('1,250.');
    expect(groupRupeeInput('0')).toBe('0');
  });
});
