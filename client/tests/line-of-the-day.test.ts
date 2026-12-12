import { describe, expect, test } from 'vitest';

import { pickTagline } from '../src/lib/lineOfTheDay';

const lines = ['one', 'two', 'three', 'four', 'five', 'six'];

describe('pickTagline', () => {
  test('never returns the previous index', () => {
    const randomValues = [0, 0.25, 0.5, 0.75];

    for (const randomValue of randomValues) {
      expect(pickTagline(lines, 2, () => randomValue)).not.toBe(2);
    }
  });

  test('can select every index when there is no previous index', () => {
    const selectedIndexes = lines.map((_, index) =>
      pickTagline(lines, null, () => (index + 0.5) / lines.length),
    );

    expect(selectedIndexes).toEqual(lines.map((_, index) => index));
  });

  test('returns zero for a single-item list', () => {
    expect(pickTagline(['only'], 0, () => 0.5)).toBe(0);
  });
});
