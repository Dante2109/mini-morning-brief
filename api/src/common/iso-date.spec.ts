import { isIsoDate } from './iso-date';

describe('isIsoDate', () => {
  it('accepts real calendar dates', () => {
    expect(isIsoDate('2026-12-17')).toBe(true);
    expect(isIsoDate('2026-02-28')).toBe(true);
  });

  it('rejects invalid formats and impossible dates', () => {
    expect(isIsoDate('17-12-2026')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-12-17T00:00:00Z')).toBe(false);
  });
});
