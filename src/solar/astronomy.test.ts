import { describe, expect, it } from 'vitest';
import {
  computeDaySummary,
  computeGnomonShadowTip,
  computeSolarPosition,
  computeSolarTermsForYear,
  dayOfYearToDate,
  daysInYear,
  equationOfTimeMinutes,
  formatIsoDate,
  formatSolarTime,
  localClockToSolarHour,
  monthDayToDayOfYear,
  normalizeHour,
  RAD2DEG,
  solarDeclinationRad,
  solarHourToLocalClock,
} from './astronomy';

describe('solar astronomy geometry', () => {
  it('computes accurate declination on solstices and equinoxes', () => {
    const terms2026 = computeSolarTermsForYear(2026, 'UTC');
    const byId = Object.fromEntries(terms2026.map((t) => [t.id, t]));

    const summerDeg = solarDeclinationRad(byId.summer.dayOfYear, 2026) * RAD2DEG;
    const winterDeg = solarDeclinationRad(byId.winter.dayOfYear, 2026) * RAD2DEG;
    const vernalDeg = solarDeclinationRad(byId.vernal.dayOfYear, 2026) * RAD2DEG;
    const autumnDeg = solarDeclinationRad(byId.autumn.dayOfYear, 2026) * RAD2DEG;

    expect(summerDeg).toBeCloseTo(23.44, 1);
    expect(winterDeg).toBeCloseTo(-23.44, 1);
    expect(Math.abs(vernalDeg)).toBeLessThan(0.3);
    expect(Math.abs(autumnDeg)).toBeLessThan(0.3);
  });

  it('computes exact current-year solar term dates across years and timezones', () => {
    // 2026 in Beijing Time (UTC+8): Mar 20, Jun 21, Sep 23, Dec 22
    const bj2026 = computeSolarTermsForYear(2026, 'Asia/Shanghai');
    expect(bj2026.map((t) => `${t.month}/${t.day}`)).toEqual(['3/20', '6/21', '9/23', '12/22']);

    // 2026 in UTC: Winter Solstice is Dec 21 20:50 UTC
    const utc2026 = computeSolarTermsForYear(2026, 'UTC');
    expect(utc2026.map((t) => `${t.month}/${t.day}`)).toEqual(['3/20', '6/21', '9/23', '12/21']);

    // 2026 in New York: Autumnal Equinox is Sep 22 20:05 EDT, Winter Solstice is Dec 21 15:50 EST
    const ny2026 = computeSolarTermsForYear(2026, 'America/New_York');
    expect(ny2026.map((t) => `${t.month}/${t.day}`)).toEqual(['3/20', '6/21', '9/22', '12/21']);

    // 2027 in Beijing Time: Vernal Equinox shifts to Mar 21
    const bj2027 = computeSolarTermsForYear(2027, 'Asia/Shanghai');
    expect(bj2027.map((t) => `${t.month}/${t.day}`)).toEqual(['3/21', '6/21', '9/23', '12/22']);

    // 2028 leap year in UTC: Summer Solstice is Jun 20 20:01 UTC, Autumnal Equinox Sep 22
    const utc2028 = computeSolarTermsForYear(2028, 'UTC');
    expect(utc2028.map((t) => `${t.month}/${t.day}`)).toEqual(['3/20', '6/20', '9/22', '12/21']);
  });

  it('converts true solar time to local timezone clock time with longitude, EoT, DST, and midnight wrap', () => {
    // Nanjing (118.80 E, Asia/Shanghai UTC+8) on 2026-12-27: AST 13:54 -> ~14:00 local time
    const njDay = monthDayToDayOfYear(12, 27, 2026);
    const nj = solarHourToLocalClock(13 + 54 / 60, 118.8, njDay, 2026, 'Asia/Shanghai');
    expect(nj.utcOffsetLabel).toBe('UTC+8');
    expect(nj.dayShift).toBe(0);
    expect(nj.timeLabel).toBe('14:00');

    // Beijing (116.41 E, UTC+8) on 2026-06-21: AST 10:30 -> ~10:46
    const summer2026 = monthDayToDayOfYear(6, 21, 2026);
    const bj = solarHourToLocalClock(10.5, 116.41, summer2026, 2026, 'Asia/Shanghai');
    expect(bj.utcOffsetLabel).toBe('UTC+8');
    expect(bj.timeLabel).toBe('10:46');

    // Lhasa (91.17 E, UTC+8) on 2026-06-21: solar noon is ~13:57 Beijing Time; 23:00 wraps to +1 day
    const lhasaNoon = solarHourToLocalClock(12, 91.17, summer2026, 2026, 'Asia/Shanghai');
    expect(lhasaNoon.timeLabel).toBe('13:57');
    expect(lhasaNoon.dayShift).toBe(0);
    const lhasaLate = solarHourToLocalClock(23, 91.17, summer2026, 2026, 'Asia/Shanghai');
    expect(lhasaLate.dayShift).toBe(1);
    expect(lhasaLate.timeLabel).toBe('00:57');

    // Tokyo (139.65 E, UTC+9): east of 135 E meridian so 00:05 AST wraps to previous day
    const tokyoEarly = solarHourToLocalClock(5 / 60, 139.65, summer2026, 2026, 'Asia/Tokyo');
    expect(tokyoEarly.utcOffsetLabel).toBe('UTC+9');
    expect(tokyoEarly.dayShift).toBe(-1);
    expect(tokyoEarly.timeLabel).toBe('23:48');

    // New York DST: EDT (UTC-4) in June vs EST (UTC-5) in December
    const nyJune = solarHourToLocalClock(12, -74.01, summer2026, 2026, 'America/New_York');
    const nyDec = solarHourToLocalClock(
      12,
      -74.01,
      monthDayToDayOfYear(12, 21, 2026),
      2026,
      'America/New_York'
    );
    expect(nyJune.utcOffsetLabel).toBe('UTC-4');
    expect(nyDec.utcOffsetLabel).toBe('UTC-5');
    expect(nyJune.localHour - nyDec.localHour).toBeGreaterThan(0.9);

    // Fractional UTC offsets: New Delhi (+5:30) and Kathmandu (+5:45)
    const delhi = solarHourToLocalClock(12, 77.21, summer2026, 2026, 'Asia/Kolkata');
    expect(delhi.utcOffsetLabel).toBe('UTC+5:30');
    const kathmandu = solarHourToLocalClock(12, 85.32, summer2026, 2026, 'Asia/Kathmandu');
    expect(kathmandu.utcOffsetLabel).toBe('UTC+5:45');
  });

  it('places Beijing noon sun due South with accurate summer/winter altitudes and shadows', () => {
    const summerNoon = computeSolarPosition(39.9, 172, 12, 2026);
    const winterNoon = computeSolarPosition(39.9, 355, 12, 2026);

    expect(summerNoon.azimuthDeg).toBeCloseTo(180, 1);
    expect(summerNoon.altitudeDeg).toBeCloseTo(73.54, 0);
    expect(summerNoon.shadowRatio).toBeCloseTo(
      1 / Math.tan((summerNoon.altitudeDeg * Math.PI) / 180),
      4
    );

    expect(winterNoon.azimuthDeg).toBeCloseTo(180, 1);
    expect(winterNoon.altitudeDeg).toBeCloseTo(26.66, 0);
    // Winter noon shadow in Beijing is roughly 2x building height, pointing North (-Z)
    expect(winterNoon.shadowRatio).toBeGreaterThan(1.9);
    const tip = computeGnomonShadowTip(winterNoon, 2.0, 10);
    expect(tip).not.toBeNull();
    expect(tip!.z).toBeLessThan(0); // North is -Z
    expect(Math.abs(tip!.x)).toBeLessThan(1e-6);
  });

  it('places Tropic of Cancer summer noon sun directly at zenith (zero shadow)', () => {
    const noon = computeSolarPosition(23.44, 172, 12, 2026);
    expect(noon.altitudeDeg).toBeGreaterThan(89.8);
    expect(noon.shadowRatio).not.toBeNull();
    expect(noon.shadowRatio!).toBeLessThan(0.01);
  });

  it('mirrors Southern Hemisphere (Sydney): noon sun due North and longer days in December', () => {
    const juneSummary = computeDaySummary(-33.87, 172, 2026);
    const decSummary = computeDaySummary(-33.87, 355, 2026);
    const decNoon = computeSolarPosition(-33.87, 355, 12, 2026);

    expect(decSummary.daylightHours).toBeGreaterThan(14);
    expect(juneSummary.daylightHours).toBeLessThan(10);
    expect(decNoon.azimuthDeg % 360).toBeLessThan(1); // Due North (0 deg)
    const tip = computeGnomonShadowTip(decNoon, 2.0, 10);
    expect(tip).not.toBeNull();
    expect(tip!.z).toBeGreaterThan(0); // Shadow falls South (+Z)
  });

  it('handles North Pole polar day and polar night with zero singularities', () => {
    const summerSummary = computeDaySummary(90, 172, 2026);
    const winterSummary = computeDaySummary(90, 355, 2026);

    expect(summerSummary.polarState).toBe('polar-day');
    expect(summerSummary.daylightHours).toBe(24);
    expect(winterSummary.polarState).toBe('polar-night');
    expect(winterSummary.daylightHours).toBe(0);

    // At North Pole summer solstice, altitude is constant all 24h while azimuth completes 360 deg
    const h0 = computeSolarPosition(90, 172, 0, 2026);
    const h6 = computeSolarPosition(90, 172, 6, 2026);
    const h12 = computeSolarPosition(90, 172, 12, 2026);
    const h18 = computeSolarPosition(90, 172, 18, 2026);

    expect(Number.isFinite(h0.altitudeDeg)).toBe(true);
    expect(h0.altitudeDeg).toBeCloseTo(h12.altitudeDeg, 4);
    expect(h6.azimuthDeg).toBeCloseTo(90, 1);
    expect(h12.azimuthDeg).toBeCloseTo(180, 1);
    expect(h18.azimuthDeg).toBeCloseTo(270, 1);
  });

  it('round-trips calendar dates cleanly across common (365) and leap (366) years', () => {
    for (const year of [2026, 2028]) {
      const total = daysInYear(year);
      for (let d = 1; d <= total; d++) {
        const info = dayOfYearToDate(d, year);
        expect(monthDayToDayOfYear(info.month, info.day, year)).toBe(d);
      }
    }
    expect(dayOfYearToDate(60, 2028).labelZh).toBe('2月29日');
    expect(dayOfYearToDate(60, 2026).labelZh).toBe('3月1日');
  });

  it('keeps local standard clock time invariant across the year when meanSolarHour is anchored', () => {
    const summerDay = monthDayToDayOfYear(6, 21, 2026);
    const meanHour = normalizeHour(10.5 - equationOfTimeMinutes(summerDay, 2026) / 60);

    for (const month of [1, 2, 4, 6, 9, 11, 12]) {
      const doy = monthDayToDayOfYear(month, 15, 2026);
      const ast = normalizeHour(meanHour + equationOfTimeMinutes(doy, 2026) / 60);
      const local = solarHourToLocalClock(ast, 116.41, doy, 2026, 'Asia/Shanghai');
      expect(local.timeLabel).toBe('10:46');
    }
  });

  it('round-trips exact HH:MM between local civil clock time and true solar time', () => {
    // Nanjing 2026-12-27 14:00 UTC+8 -> AST 13:54 -> back to 14:00
    const njDay = monthDayToDayOfYear(12, 27, 2026);
    const astNj = localClockToSolarHour(14, 118.8, njDay, 2026, 'Asia/Shanghai');
    const backNj = solarHourToLocalClock(astNj, 118.8, njDay, 2026, 'Asia/Shanghai');
    expect(backNj.timeLabel).toBe('14:00');
    expect(formatSolarTime(astNj)).toBe('13:54');

    // New York DST June (UTC-4) & Dec (UTC-5) exact-minute round-trip
    for (const [m, d, h, min, expectedOffset] of [
      [6, 21, 14, 23, 'UTC-4'],
      [12, 21, 9, 5, 'UTC-5'],
    ] as const) {
      const doy = monthDayToDayOfYear(m, d, 2026);
      const targetLocal = h + min / 60;
      const ast = localClockToSolarHour(targetLocal, -74.01, doy, 2026, 'America/New_York');
      const back = solarHourToLocalClock(ast, -74.01, doy, 2026, 'America/New_York');
      expect(back.utcOffsetLabel).toBe(expectedOffset);
      expect(back.timeLabel).toBe(
        `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
      );
    }

    expect(formatIsoDate(2028, 2, 29)).toBe('2028-02-29');
  });
});
