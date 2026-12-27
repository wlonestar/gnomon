export interface LatitudePreset {
  id: string;
  name: string;
  region: string;
  latitude: number;
  note: string;
}

export interface SolarTermPreset {
  id: 'vernal' | 'summer' | 'autumn' | 'winter';
  name: string;
  enShort: string;
  dayOfYear: number;
  dateLabel: string;
  colorToken: string;
}

export const SOLAR_TERMS: readonly SolarTermPreset[] = [
  {
    id: 'vernal',
    name: '春分',
    enShort: 'EQUINOX',
    dayOfYear: 80,
    dateLabel: '3月21日',
    colorToken: 'var(--curve-equinox)',
  },
  {
    id: 'summer',
    name: '夏至',
    enShort: 'SOLSTICE N',
    dayOfYear: 172,
    dateLabel: '6月21日',
    colorToken: 'var(--curve-summer)',
  },
  {
    id: 'autumn',
    name: '秋分',
    enShort: 'EQUINOX',
    dayOfYear: 266,
    dateLabel: '9月23日',
    colorToken: 'var(--curve-equinox)',
  },
  {
    id: 'winter',
    name: '冬至',
    enShort: 'SOLSTICE S',
    dayOfYear: 355,
    dateLabel: '12月21日',
    colorToken: 'var(--curve-winter)',
  },
] as const;

export const LATITUDE_PRESETS: readonly LatitudePreset[] = [
  {
    id: 'beijing',
    name: '北京',
    region: '中纬季风区',
    latitude: 39.9,
    note: '冬夏高度角跨度 46.9°，经典采光对照',
  },
  {
    id: 'equator',
    name: '赤道 · 基多',
    region: '0° 纬线',
    latitude: 0.0,
    note: '春秋分正午直射天顶，全年昼夜近等长',
  },
  {
    id: 'tropic-n',
    name: '北回归线 · 汕头',
    region: '23.4° N',
    latitude: 23.44,
    note: '夏至正午 90° 立竿无影',
  },
  {
    id: 'shanghai',
    name: '上海',
    region: '31.2° N',
    latitude: 31.23,
    note: '长三角建筑日照标准纬度带',
  },
  {
    id: 'arctic-circle',
    name: '北极圈 · 罗瓦涅米',
    region: '66.6° N',
    latitude: 66.56,
    note: '夏至出现午夜太阳，冬至太阳掠过地平线',
  },
  {
    id: 'svalbard',
    name: '朗伊尔城',
    region: '78.2° N',
    latitude: 78.22,
    note: '高纬极昼极夜交替，光线长期低角斜射',
  },
  {
    id: 'north-pole',
    name: '北极点',
    region: '90.0° N',
    latitude: 90.0,
    note: '太阳沿水平圆环绕行，半年极昼半年极夜',
  },
  {
    id: 'sydney',
    name: '悉尼',
    region: '33.9° S',
    latitude: -33.87,
    note: '南半球镜像：正午太阳位于正北天空',
  },
] as const;
