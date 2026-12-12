export function pickTagline(
  lines: readonly string[],
  lastIndex: number | null,
  rng: () => number = Math.random,
): number {
  if (lines.length === 0) {
    throw new RangeError('At least one tagline is required');
  }
  if (lines.length === 1) {
    return 0;
  }

  const hasValidLastIndex =
    lastIndex !== null && Number.isInteger(lastIndex) && lastIndex >= 0 && lastIndex < lines.length;
  const availableCount = lines.length - (hasValidLastIndex ? 1 : 0);
  const randomValue = rng();
  if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) {
    throw new RangeError('Random value must be in the range [0, 1)');
  }

  let selectedIndex = Math.floor(randomValue * availableCount);
  if (hasValidLastIndex && selectedIndex >= lastIndex) {
    selectedIndex += 1;
  }
  return selectedIndex;
}
