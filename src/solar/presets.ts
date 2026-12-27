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

export const LATITUDE_PRESETS: readonly LatitudePreset[] = [
  { id: 'beijing', name: '北京', latitude: 39.9 },
  { id: 'equator', name: '赤道', latitude: 0.0 },
  { id: 'tropic-n', name: '北回归线', latitude: 23.44 },
  { id: 'shanghai', name: '上海', latitude: 31.23 },
  { id: 'arctic-circle', name: '北极圈', latitude: 66.56 },
  { id: 'svalbard', name: '朗伊尔城', latitude: 78.22 },
  { id: 'north-pole', name: '北极点', latitude: 90.0 },
  { id: 'sydney', name: '悉尼', latitude: -33.87 },
] as const;
