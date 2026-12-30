export type SeasonChartMode = 'total' | 'perMatch' | 'teamShare';
export type AssistChartMode = 'count' | 'percent';

export function formatPercentTick(value: number): string {
  return `${Math.abs(value)}%`;
}

export function formatDecimalTick(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

export function getSeasonChartAriaLabel(mode: SeasonChartMode): string {
  if (mode === 'perMatch') {
    return 'Gemiddeld aantal doelpunten en assists per wedstrijd per seizoen';
  }
  if (mode === 'teamShare') {
    return 'Aandeel van speler in teamgoals per seizoen';
  }
  return 'Doelpunten en assists per seizoen';
}

export function buildSymmetricAxis(rawMax: number): {
  max: number;
  ticks: number[];
} {
  const safeMax = Math.max(1, rawMax);
  const candidates = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100];
  const step =
    candidates.find((candidate) => candidate * 3 >= safeMax) ??
    Math.ceil(safeMax / 3 / 10) * 10;
  const halfTickCount = Math.ceil(safeMax / step);
  const max = halfTickCount * step;
  const ticks = Array.from(
    { length: halfTickCount * 2 + 1 },
    (_, index) => -max + index * step,
  );
  return { max, ticks };
}

export function formatButterflyTick(
  value: number,
  mode: AssistChartMode,
): string {
  const abs = Math.abs(value);
  return mode === 'percent' ? `${abs}%` : String(abs);
}

export function formatButterflyLabel(
  value: unknown,
  mode: AssistChartMode,
): string {
  const abs = Math.abs(Number(value ?? 0));
  if (abs === 0) {
    return '';
  }
  return mode === 'percent' ? `${abs}%` : String(abs);
}
