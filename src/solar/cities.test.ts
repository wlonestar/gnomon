import { describe, expect, it } from 'vitest';
import { FEATURED_CITIES, searchLocalCities, WORLD_CITIES } from './cities';
import { LATITUDE_PRESETS } from './presets';

describe('canonical latitudes and world city search', () => {
  it('provides the five canonical astronomical latitudes ordered South to North', () => {
    expect(LATITUDE_PRESETS.map((p) => p.name)).toEqual([
      '南极点',
      '南回归线',
      '赤道',
      '北回归线',
      '北极点',
    ]);
    for (let i = 1; i < LATITUDE_PRESETS.length; i++) {
      expect(LATITUDE_PRESETS[i].latitude).toBeGreaterThan(LATITUDE_PRESETS[i - 1].latitude);
    }
  });

  it('returns curated featured cities when query is empty', () => {
    const results = searchLocalCities('');
    expect(results.length).toBe(FEATURED_CITIES.length);
    expect(results.some((c) => c.nameZh === '北京')).toBe(true);
    expect(results.some((c) => c.nameZh === '悉尼')).toBe(true);
  });

  it('matches cities by Chinese name, English name, pinyin initials, and country', () => {
    expect(searchLocalCities('南京')[0]?.nameZh).toBe('南京');
    expect(searchLocalCities('nanjing')[0]?.nameZh).toBe('南京');
    expect(searchLocalCities('nj').some((c) => c.nameZh === '南京')).toBe(true);
    expect(searchLocalCities('Reykjavik')[0]?.nameZh).toBe('雷克雅未克');
    expect(searchLocalCities('冰岛').some((c) => c.nameZh === '雷克雅未克')).toBe(true);
    expect(searchLocalCities('乌斯怀亚')[0]?.lat).toBeLessThan(-50);
  });

  it('contains valid global coordinates across both hemispheres', () => {
    expect(WORLD_CITIES.length).toBeGreaterThan(140);
    const hasNorth = WORLD_CITIES.some((c) => c.lat > 66.5);
    const hasSouth = WORLD_CITIES.some((c) => c.lat < -50);
    expect(hasNorth).toBe(true);
    expect(hasSouth).toBe(true);
    for (const city of WORLD_CITIES) {
      expect(city.lat).toBeGreaterThanOrEqual(-90);
      expect(city.lat).toBeLessThanOrEqual(90);
      expect(city.lon).toBeGreaterThanOrEqual(-180);
      expect(city.lon).toBeLessThanOrEqual(180);
    }
  });
});
