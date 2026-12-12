import {
  MAX_AMOUNT_PAISE,
  formatPaiseToRupees,
  parseRupeesToPaise,
  safeAddPaise,
  subtractPaise,
  sumPaise,
} from '../src';

describe('money helpers', () => {
  test('parses rupee strings to integer paise without float drift', () => {
    expect(parseRupeesToPaise('0')).toBe(0);
    expect(parseRupeesToPaise('0.01')).toBe(1);
    expect(parseRupeesToPaise('0.1')).toBe(10);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
    expect(parseRupeesToPaise('100.00')).toBe(10000);
    expect(parseRupeesToPaise('1,23,456.78')).toBe(12345678);
    expect(parseRupeesToPaise('1000000.00')).toBe(MAX_AMOUNT_PAISE);
  });

  test('rejects invalid or overflowing rupee strings', () => {
    expect(() => parseRupeesToPaise('-10.00')).toThrow();
    expect(() => parseRupeesToPaise('10.123')).toThrow();
    expect(() => parseRupeesToPaise('abc')).toThrow();
    expect(() => parseRupeesToPaise('1000000.01')).toThrow();
  });

  test('formats paise using Indian digit grouping', () => {
    expect(formatPaiseToRupees(0)).toBe('₹0.00');
    expect(formatPaiseToRupees(1)).toBe('₹0.01');
    expect(formatPaiseToRupees(10000)).toBe('₹100.00');
    expect(formatPaiseToRupees(12345600)).toBe('₹1,23,456.00');
    expect(formatPaiseToRupees(-10050)).toBe('-₹100.50');
    expect(formatPaiseToRupees(10050, { showSign: true })).toBe('+₹100.50');
    expect(formatPaiseToRupees(10050, { showSymbol: false })).toBe('100.50');
  });

  test('detects safe integer overflow and non-integers', () => {
    expect(sumPaise([100, 200, 300])).toBe(600);
    expect(subtractPaise(500, 200)).toBe(300);
    expect(() => safeAddPaise(Number.MAX_SAFE_INTEGER, 1)).toThrow();
    expect(() => safeAddPaise(1.5, 2)).toThrow();
  });
});
