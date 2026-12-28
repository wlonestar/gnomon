import { describe, expect, it } from 'vitest';
import { getDateTimeInTimeZone, isValidTimeZone } from './astronomy';
import { FEATURED_CITIES, searchLocalCities, WORLD_CITIES } from './cities';
import { findDefaultCityForTimeZone, matchCityByCoordinates } from './geolocation';
import {
  DAY_SNAP_RADIUS_DAYS,
  getSolarTermDetents,
  LATITUDE_PRESETS,
  LATITUDE_SNAP_RADIUS_DEG,
  snapToDetent,
} from './presets';

describe('canonical latitudes and world city search', () => {
  it('provides the seven canonical astronomical latitudes ordered South to North', () => {
    expect(LATITUDE_PRESETS.map((p) => p.name)).toEqual([
      '南极点',
      '南极圈',
      '南回归线',
      '赤道',
      '北回归线',
      '北极圈',
      '北极点',
    ]);
    for (let i = 1; i < LATITUDE_PRESETS.length; i++) {
      expect(LATITUDE_PRESETS[i].latitude).toBeGreaterThan(LATITUDE_PRESETS[i - 1].latitude);
    }
  });

  it('magnetically snaps latitudes and current-year solar-term dates inside capture radius and releases outside', () => {
    const tropicHit = snapToDetent(
      22.1,
      LATITUDE_PRESETS,
      (p) => p.latitude,
      LATITUDE_SNAP_RADIUS_DEG
    );
    expect(tropicHit.snapped?.name).toBe('北回归线');
    expect(tropicHit.value).toBe(23.44);

    const arcticHit = snapToDetent(
      65.2,
      LATITUDE_PRESETS,
      (p) => p.latitude,
      LATITUDE_SNAP_RADIUS_DEG
    );
    expect(arcticHit.snapped?.name).toBe('北极圈');
    expect(arcticHit.value).toBe(66.56);

    const antarcticHit = snapToDetent(
      -67.4,
      LATITUDE_PRESETS,
      (p) => p.latitude,
      LATITUDE_SNAP_RADIUS_DEG
    );
    expect(antarcticHit.snapped?.name).toBe('南极圈');
    expect(antarcticHit.value).toBe(-66.56);

    const eqHit = snapToDetent(-1.5, LATITUDE_PRESETS, (p) => p.latitude, LATITUDE_SNAP_RADIUS_DEG);
    expect(eqHit.snapped?.name).toBe('赤道');
    expect(eqHit.value).toBe(0);

    const latFree = snapToDetent(
      32.1,
      LATITUDE_PRESETS,
      (p) => p.latitude,
      LATITUDE_SNAP_RADIUS_DEG
    );
    expect(latFree.snapped).toBeNull();
    expect(latFree.value).toBe(32.1);

    const terms2026Bj = getSolarTermDetents(2026, 'Asia/Shanghai');
    const summerHit = snapToDetent(169, terms2026Bj, (t) => t.dayOfYear, DAY_SNAP_RADIUS_DAYS);
    expect(summerHit.snapped?.name).toBe('夏至');
    expect(summerHit.value).toBe(172);

    const winterHit = snapToDetent(359, terms2026Bj, (t) => t.dayOfYear, DAY_SNAP_RADIUS_DAYS);
    expect(winterHit.snapped?.name).toBe('冬至');
    expect(winterHit.value).toBe(356); // 2026-12-22 in Asia/Shanghai

    const dayFree = snapToDetent(200, terms2026Bj, (t) => t.dayOfYear, DAY_SNAP_RADIUS_DAYS);
    expect(dayFree.snapped).toBeNull();
    expect(dayFree.value).toBe(200);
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

  it('contains valid global coordinates and valid IANA timezones for every built-in city', () => {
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
      expect(isValidTimeZone(city.timeZone)).toBe(true);
    }
  });

  it('resolves timezone fallback cities, coordinate matching, and zoned current time', () => {
    expect(findDefaultCityForTimeZone('Asia/Shanghai').nameZh).toBe('北京');
    expect(findDefaultCityForTimeZone('Asia/Tokyo').nameZh).toBe('东京');
    expect(findDefaultCityForTimeZone('America/New_York').nameZh).toBe('纽约');
    expect(findDefaultCityForTimeZone('Europe/London').nameZh).toBe('伦敦');
    expect(findDefaultCityForTimeZone('Australia/Sydney').nameZh).toBe('悉尼');

    const nj = matchCityByCoordinates(32.06, 118.8, 'Nanjing', 'CN', 'Asia/Shanghai');
    expect(nj.nameZh).toBe('南京');
    expect(nj.timeZone).toBe('Asia/Shanghai');

    const nearSh = matchCityByCoordinates(31.22, 121.48, undefined, undefined, 'Asia/Shanghai');
    expect(nearSh.nameZh).toBe('上海');

    const remote = matchCityByCoordinates(40.12, -105.25, 'Boulder', 'US', 'America/Denver');
    expect(remote.nameZh).toBe('Boulder');
    expect(remote.lat).toBe(40.12);
    expect(remote.timeZone).toBe('America/Denver');

    // Fixed UTC instant 2026-12-28T04:45:00Z -> 12:45 in Asia/Shanghai, 23:45 Dec 27 in America/New_York
    const refUtc = new Date('2026-12-28T04:45:00Z');
    const bjNow = getDateTimeInTimeZone('Asia/Shanghai', refUtc);
    expect(bjNow.year).toBe(2026);
    expect(bjNow.month).toBe(12);
    expect(bjNow.day).toBe(28);
    expect(bjNow.localHour).toBeCloseTo(12.75, 4);

    const nyNow = getDateTimeInTimeZone('America/New_York', refUtc);
    expect(nyNow.month).toBe(12);
    expect(nyNow.day).toBe(27);
    expect(nyNow.localHour).toBeCloseTo(23.75, 4);
  });
});
