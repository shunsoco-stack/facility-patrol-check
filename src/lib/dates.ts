const japanOffset = 9 * 60 * 60 * 1000;
const dayMilliseconds = 24 * 60 * 60 * 1000;

export function localDateTime(instant: Date | string): string {
  const milliseconds = new Date(instant).getTime();
  return new Date(milliseconds + japanOffset).toISOString().slice(0, 16);
}

export function localDate(instant: Date | string): string {
  return localDateTime(instant).slice(0, 10);
}

export function localTime(instant: Date | string): string {
  return localDateTime(instant).slice(11);
}

export function parseLocalDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;

  const instant = new Date(`${value}:00+09:00`);
  if (Number.isNaN(instant.getTime()) || localDateTime(instant) !== value) return null;

  return instant;
}

export function relativeDay(now: Date, days: number): string {
  return localDate(new Date(now.getTime() + days * dayMilliseconds));
}
