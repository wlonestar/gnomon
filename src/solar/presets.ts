export interface LatitudePreset {
  id: string;
  name: string;
  latitude: number;
}

export interface SolarTermPreset {
  id: 'vernal' | 'summer' | 'autumn' | 'winter';
  name: string;
  dayOfYear: number;
  dateLabel: string;
  colorToken: string;
}

export const SOLAR_TERMS: readonly SolarTermPreset[] = [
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
 * Five canonical astronomical latitudes ordered South -> North to align spatially
 * with the -90°..+90° latitude slider directly above them.
 */
export const LATITUDE_PRESETS: readonly LatitudePreset[] = [
  { id: 'south-pole', name: '南极点', latitude: -90.0 },
  { id: 'tropic-s', name: '南回归线', latitude: -23.44 },
  { id: 'equator', name: '赤道', latitude: 0.0 },
  { id: 'tropic-n', name: '北回归线', latitude: 23.44 },
  { id: 'north-pole', name: '北极点', latitude: 90.0 },
] as const;
