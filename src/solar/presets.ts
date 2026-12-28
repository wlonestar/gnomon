import {
  computeSolarTermsForYear,
  getCurrentYear,
  type SolarTermId,
  type SolarTermInstant,
} from './astronomy';

export interface LatitudeDetent {
  id: string;
  name: string;
  shortLabel: string;
  latitude: number;
}

export interface SolarTermDetent extends SolarTermInstant {
  colorToken: string;
}

const SOLAR_TERM_COLOR_TOKENS: Record<SolarTermId, string> = {
  vernal: 'var(--curve-equinox)',
  summer: 'var(--curve-summer)',
  autumn: 'var(--curve-equinox)',
  winter: 'var(--curve-winter)',
};

export function getSolarTermDetents(
  year = getCurrentYear(),
  timeZone?: string | null
): SolarTermDetent[] {
  return computeSolarTermsForYear(year, timeZone).map((term) => ({
    ...term,
    colorToken: SOLAR_TERM_COLOR_TOKENS[term.id],
  }));
}

/** Current-year solar terms in the runtime default timezone. */
export const SOLAR_TERMS: readonly SolarTermDetent[] = getSolarTermDetents(getCurrentYear());

/**
 * Seven canonical astronomical latitudes ordered South -> North to align with the -90..+90 slider.
 */
export const LATITUDE_PRESETS: readonly LatitudeDetent[] = [
  { id: 'south-pole', name: '南极点', shortLabel: '南极', latitude: -90.0 },
  { id: 'antarctic-circle', name: '南极圈', shortLabel: '南极圈', latitude: -66.56 },
  { id: 'tropic-s', name: '南回归线', shortLabel: '南回归线', latitude: -23.44 },
  { id: 'equator', name: '赤道', shortLabel: '赤道', latitude: 0.0 },
  { id: 'tropic-n', name: '北回归线', shortLabel: '北回归线', latitude: 23.44 },
  { id: 'arctic-circle', name: '北极圈', shortLabel: '北极圈', latitude: 66.56 },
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
