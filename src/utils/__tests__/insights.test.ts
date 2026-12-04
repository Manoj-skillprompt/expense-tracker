import { naturePercents } from '@/utils/insights';

describe('naturePercents', () => {
  it('returns zeros when nothing was spent', () => {
    expect(naturePercents({ must: 0, need: 0, want: 0 })).toEqual({ must: 0, need: 0, want: 0 });
  });

  it('always sums to 100 using largest remainders', () => {
    expect(naturePercents({ must: 1, need: 1, want: 1 })).toEqual({ must: 34, need: 33, want: 33 });
    const p = naturePercents({ must: 123456, need: 78901, want: 2345 });
    expect(p.must + p.need + p.want).toBe(100);
  });

  it('handles a single bucket', () => {
    expect(naturePercents({ must: 0, need: 0, want: 999 })).toEqual({ must: 0, need: 0, want: 100 });
  });
});
