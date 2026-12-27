export interface LatitudeDetent {
  id: string;
  name: string;
  shortLabel: string;
  latitude: number;
}

export interface SolarTermDetent {
  id: 'vernal' | 'summer' | 'autumn' | 'winter';
  name: string;
  dayOfYear: number;
  dateLabel: string;
  colorToken: string;
}

export const SOLAR_TERMS: readonly SolarTermDetent[] = [
  {
    id: 'vernal',
    name: '春分',
    dayOfYear: 80,
    dateLabel: '3月21日',
    colorToken: 'var(--curve-equinox)',
  },
  {
    id: 'summer',
    name: '夏至',
    dayOfYear: 172,
    dateLabel: '6月21日',
    colorToken: 'var(--curve-summer)',
  },
  {
    id: 'autumn',
    name: '秋分',
    dayOfYear: 266,
    dateLabel: '9月23日',
    colorToken: 'var(--curve-equinox)',
  },
  {
    id: 'winter',
    name: '冬至',
    dayOfYear: 355,
    dateLabel: '12月21日',
    colorToken: 'var(--curve-winter)',
  },
] as const;

/**
 * Five canonical astronomical latitudes ordered South -> North to align with the -90..+90 slider.
 */
export const LATITUDE_PRESETS: readonly LatitudeDetent[] = [
  { id: 'south-pole', name: '南极点', shortLabel: '南极', latitude: -90.0 },
  { id: 'tropic-s', name: '南回归线', shortLabel: '南回归线', latitude: -23.44 },
  { id: 'equator', name: '赤道', shortLabel: '赤道', latitude: 0.0 },
  { id: 'tropic-n', name: '北回归线', shortLabel: '北回归线', latitude: 23.44 },
  { id: 'north-pole', name: '北极点', shortLabel: '北极', latitude: 90.0 },
] as const;

export const LATITUDE_SNAP_RADIUS_DEG = 2.4;
export const DAY_SNAP_RADIUS_DAYS = 5;
export const NOON_SNAP_RADIUS_HOURS = 0.25;

export interface SnapResult<T> {
  value: number;
  snapped: T | null;
}

/**
 * Snaps a raw slider value to the nearest detent if within `threshold`,
 * otherwise returns the raw value unchanged.
 */
export function snapToDetent<T>(
  rawValue: number,
  detents: readonly T[],
  getValue: (item: T) => number,
  threshold: number
): SnapResult<T> {
  let closest: T | null = null;
  let minDist = Infinity;

  for (const item of detents) {
    const dist = Math.abs(rawValue - getValue(item));
    if (dist <= threshold && dist < minDist) {
      minDist = dist;
      closest = item;
    }
  }

  if (closest !== null) {
    return { value: getValue(closest), snapped: closest };
  }
  return { value: rawValue, snapped: null };
}
