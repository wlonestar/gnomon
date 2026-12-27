import { describe, expect, it } from 'vitest';
import {
  computeDaySummary,
  computeGnomonShadowTip,
  computeSolarPosition,
  dayOfYearToDate,
  monthDayToDayOfYear,
  solarDeclinationRad,
  RAD2DEG,
} from './astronomy';

describe('solar astronomy geometry', () => {
  it('computes accurate declination on solstices and equinoxes', () => {
    const summerDeg = solarDeclinationRad(172) * RAD2DEG;
    const winterDeg = solarDeclinationRad(355) * RAD2DEG;
    const vernalDeg = solarDeclinationRad(80) * RAD2DEG;
    const autumnDeg = solarDeclinationRad(266) * RAD2DEG;

    expect(summerDeg).toBeCloseTo(23.44, 0);
    expect(winterDeg).toBeCloseTo(-23.44, 0);
    expect(Math.abs(vernalDeg)).toBeLessThan(0.6);
    expect(Math.abs(autumnDeg)).toBeLessThan(0.6);
  });

  it('places Beijing noon sun due South with accurate summer/winter altitudes and shadows', () => {
    const summerNoon = computeSolarPosition(39.9, 172, 12);
    const winterNoon = computeSolarPosition(39.9, 355, 12);

    expect(summerNoon.azimuthDeg).toBeCloseTo(180, 1);
    expect(summerNoon.altitudeDeg).toBeCloseTo(73.54, 0);
    expect(summerNoon.shadowRatio).toBeCloseTo(1 / Math.tan((summerNoon.altitudeDeg * Math.PI) / 180), 4);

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
    const noon = computeSolarPosition(23.44, 172, 12);
    expect(noon.altitudeDeg).toBeGreaterThan(89.8);
    expect(noon.shadowRatio).not.toBeNull();
    expect(noon.shadowRatio!).toBeLessThan(0.01);
  });

  it('mirrors Southern Hemisphere (Sydney): noon sun due North and longer days in December', () => {
    const juneSummary = computeDaySummary(-33.87, 172);
    const decSummary = computeDaySummary(-33.87, 355);
    const decNoon = computeSolarPosition(-33.87, 355, 12);

    expect(decSummary.daylightHours).toBeGreaterThan(14);
    expect(juneSummary.daylightHours).toBeLessThan(10);
    expect(decNoon.azimuthDeg % 360).toBeLessThan(1); // Due North (0 deg)
    const tip = computeGnomonShadowTip(decNoon, 2.0, 10);
    expect(tip).not.toBeNull();
    expect(tip!.z).toBeGreaterThan(0); // Shadow falls South (+Z)
  });

  it('handles North Pole polar day and polar night with zero singularities', () => {
    const summerSummary = computeDaySummary(90, 172);
    const winterSummary = computeDaySummary(90, 355);

    expect(summerSummary.polarState).toBe('polar-day');
    expect(summerSummary.daylightHours).toBe(24);
    expect(winterSummary.polarState).toBe('polar-night');
    expect(winterSummary.daylightHours).toBe(0);

    // At North Pole summer solstice, altitude is constant all 24h while azimuth completes 360 deg
    const h0 = computeSolarPosition(90, 172, 0);
    const h6 = computeSolarPosition(90, 172, 6);
    const h12 = computeSolarPosition(90, 172, 12);
    const h18 = computeSolarPosition(90, 172, 18);

    expect(Number.isFinite(h0.altitudeDeg)).toBe(true);
    expect(h0.altitudeDeg).toBeCloseTo(h12.altitudeDeg, 4);
    expect(h6.azimuthDeg).toBeCloseTo(90, 1);
    expect(h12.azimuthDeg).toBeCloseTo(180, 1);
    expect(h18.azimuthDeg).toBeCloseTo(270, 1);
  });

  it('round-trips calendar dates cleanly across the 365-day year', () => {
    for (let d = 1; d <= 365; d++) {
      const info = dayOfYearToDate(d);
      expect(monthDayToDayOfYear(info.month, info.day)).toBe(d);
    }
  });
});
