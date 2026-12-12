import { MAX_AMOUNT_PAISE } from './constants';
import { createUnprocessableError } from './errors';

export function assertSafeInt(value: number, label = 'amount'): number {
  if (!Number.isSafeInteger(value)) {
    throw createUnprocessableError(`${label} must be a safe integer`);
  }
  return value;
}

export function assertNonNegativePaise(value: number, label = 'amountPaise'): number {
  assertSafeInt(value, label);
  if (value < 0) {
    throw createUnprocessableError(`${label} cannot be negative`);
  }
  return value;
}

export function assertPositivePaise(value: number, label = 'amountPaise'): number {
  assertSafeInt(value, label);
  if (value < 1 || value > MAX_AMOUNT_PAISE) {
    throw createUnprocessableError(
      `${label} must be between 1 and ${String(MAX_AMOUNT_PAISE)} paise`,
    );
  }
  return value;
}

export function assertWithinSingleAmountLimit(value: number, label = 'amountPaise'): number {
  assertNonNegativePaise(value, label);
  if (value > MAX_AMOUNT_PAISE) {
    throw createUnprocessableError(
      `${label} cannot exceed ${String(MAX_AMOUNT_PAISE)} paise`,
    );
  }
  return value;
}

export function safeAddPaise(a: number, b: number, label = 'sum'): number {
  assertSafeInt(a, `${label} left operand`);
  assertSafeInt(b, `${label} right operand`);
  const result = a + b;
  if (!Number.isSafeInteger(result)) {
    throw createUnprocessableError(`${label} overflows safe integer bounds`);
  }
  return result;
}

export function subtractPaise(a: number, b: number, label = 'difference'): number {
  assertSafeInt(a, `${label} left operand`);
  assertSafeInt(b, `${label} right operand`);
  const result = a - b;
  if (!Number.isSafeInteger(result)) {
    throw createUnprocessableError(`${label} overflows safe integer bounds`);
  }
  return result;
}

export function sumPaise(values: readonly number[], label = 'total'): number {
  let acc = 0;
  for (const v of values) {
    acc = safeAddPaise(acc, v, label);
  }
  return acc;
}

const RUPEE_INPUT_REGEX = /^\s*([0-9][0-9,]*)(?:\.([0-9]{1,2}))?\s*$/;

export function parseRupeesToPaise(input: string): number {
  const match = RUPEE_INPUT_REGEX.exec(input);
  if (!match) {
    throw createUnprocessableError('Invalid rupee amount format');
  }
  const wholePartRaw = match[1];
  if (wholePartRaw === undefined) {
    throw createUnprocessableError('Invalid rupee amount format');
  }
  const wholeDigits = wholePartRaw.replaceAll(',', '');
  const fractionalRaw = match[2] ?? '';
  const paiseDigits = fractionalRaw.padEnd(2, '0');

  const wholeNum = Number(wholeDigits);
  const paiseNum = Number(paiseDigits);
  if (!Number.isSafeInteger(wholeNum) || !Number.isSafeInteger(paiseNum)) {
    throw createUnprocessableError('Rupee amount overflows safe integer bounds');
  }

  const totalPaise = wholeNum * 100 + paiseNum;
  if (!Number.isSafeInteger(totalPaise) || totalPaise > MAX_AMOUNT_PAISE) {
    throw createUnprocessableError(
      `Amount cannot exceed ${String(MAX_AMOUNT_PAISE)} paise`,
    );
  }
  return totalPaise;
}

const IN_INT_FORMATTER = new Intl.NumberFormat('en-IN');

export function formatPaiseToRupees(
  paise: number,
  options: { showSymbol?: boolean; showSign?: boolean } = {},
): string {
  assertSafeInt(paise, 'paise');
  const { showSymbol = true, showSign = false } = options;

  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  if (!Number.isSafeInteger(absPaise)) {
    throw createUnprocessableError('paise overflows safe integer bounds');
  }

  const wholeRupees = Math.trunc(absPaise / 100);
  const remPaise = absPaise % 100;
  const formattedWhole = IN_INT_FORMATTER.format(wholeRupees);
  const formattedPaise = String(remPaise).padStart(2, '0');

  const signPrefix = isNegative ? '-' : showSign && paise > 0 ? '+' : '';
  const symbolPrefix = showSymbol ? '₹' : '';

  return `${signPrefix}${symbolPrefix}${formattedWhole}.${formattedPaise}`;
}
