export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const AXIAL_TILT_DEG = 23.4393;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface EnuVector {
  east: number;
  north: number;
  up: number;
}

export interface SolarPosition {
  latitudeDeg: number;
  dayOfYear: number;
  solarHour: number;
  declinationDeg: number;
  hourAngleDeg: number;
  altitudeDeg: number;
  zenithDeg: number;
  azimuthDeg: number;
  isDaylight: boolean;
  enu: EnuVector;
  /** Three.js right-handed coordinates: +X = East, +Y = Up (Zenith), +Z = South (-Z = North) */
  sceneDir: Vec3;
  /** Shadow length to object height ratio (L / H = cot(altitude)); null below horizon or near grazing */
  shadowRatio: number | null;
  /** Compass bearing (0..360 deg clockwise from North) toward which the shadow falls */
  shadowDirectionDeg: number;
  /** Pure geometric cosine incidence factor sin(altitude), clamped to [0, 1] */
  cosIncidence: number;
  /** Clear-sky horizontal relative irradiance (0..1) using Kasten-Young air mass + Meinel transmittance */
  clearSkyIrradiance: number;
  /** Architectural Chinese compass reading, e.g. "南偏东 34.2°" */
  azimuthLabelZh: string;
}

export type PolarState = 'normal' | 'polar-day' | 'polar-night';

export interface DaySolarSummary {
  latitudeDeg: number;
  dayOfYear: number;
  declinationDeg: number;
  polarState: PolarState;
  sunriseHour: number | null;
  sunsetHour: number | null;
  daylightHours: number;
  noonAltitudeDeg: number;
  midnightAltitudeDeg: number;
  sunriseAzimuthDeg: number | null;
  sunsetAzimuthDeg: number | null;
}

export interface CalendarDateInfo {
  month: number;
  day: number;
  labelZh: string;
  shortLabel: string;
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeDayOfYear(dayOfYear: number): number {
  const wrapped = ((dayOfYear - 1) % 365 + 365) % 365;
  return wrapped + 1;
}

export function normalizeHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

export function dayOfYearToDate(dayOfYear: number): CalendarDateInfo {
  const dayInt = clamp(Math.floor(normalizeDayOfYear(dayOfYear)), 1, 365);
  let remaining = dayInt;
  for (let i = 0; i < MONTH_DAYS.length; i++) {
    const dim = MONTH_DAYS[i];
    if (remaining <= dim) {
      const month = i + 1;
      const day = remaining;
      return {
        month,
        day,
        labelZh: `${month}月${day}日`,
        shortLabel: `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`,
      };
    }
    remaining -= dim;
  }
  return { month: 12, day: 31, labelZh: '12月31日', shortLabel: '12/31' };
}

export function monthDayToDayOfYear(month: number, day: number): number {
  const m = clamp(Math.round(month), 1, 12);
  let total = 0;
  for (let i = 0; i < m - 1; i++) {
    total += MONTH_DAYS[i];
  }
  const d = clamp(Math.round(day), 1, MONTH_DAYS[m - 1]);
  return total + d;
}

export function formatSolarTime(hours: number): string {
  const norm = normalizeHour(hours);
  const totalMinutes = Math.round(norm * 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDurationHours(hours: number): string {
  if (hours <= 0.001) return '0h 00m';
  if (hours >= 23.999) return '24h 00m';
  const totalMinutes = Math.round(hours * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${hh}h ${String(mm).padStart(2, '0')}m`;
}

export function formatLatitudeZh(latitudeDeg: number): string {
  const abs = Math.abs(latitudeDeg);
  if (abs < 0.05) return '0.0° 赤道';
  return latitudeDeg > 0 ? `${abs.toFixed(1)}° N` : `${abs.toFixed(1)}° S`;
}

/**
 * Spencer (1971) Fourier approximation for solar declination in radians.
 * Accurate to ~0.03 deg across the full seasonal cycle.
 */
export function solarDeclinationRad(dayOfYear: number): number {
  const n = normalizeDayOfYear(dayOfYear);
  const gamma = ((2 * Math.PI) / 365) * (n - 1);
  return (
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)
  );
}

/**
 * Spencer (1971) Equation of Time in minutes (Apparent Solar Time - Mean Solar Time).
 */
export function equationOfTimeMinutes(dayOfYear: number): number {
  const n = normalizeDayOfYear(dayOfYear);
  const gamma = ((2 * Math.PI) / 365) * (n - 1);
  return (
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma))
  );
}

/**
 * Format compass azimuth (0 = N, 90 = E, 180 = S, 270 = W) into crisp architectural Chinese notation.
 */
export function formatAzimuthLabelZh(azimuthDeg: number): string {
  const a = ((azimuthDeg % 360) + 360) % 360;
  if (a < 0.5 || a > 359.5) return '正北';
  if (Math.abs(a - 90) < 0.5) return '正东';
  if (Math.abs(a - 180) < 0.5) return '正南';
  if (Math.abs(a - 270) < 0.5) return '正西';

  if (a > 0 && a < 90) {
    return a <= 45 ? `北偏东 ${a.toFixed(1)}°` : `东偏北 ${(90 - a).toFixed(1)}°`;
  }
  if (a > 90 && a < 180) {
    return a <= 135 ? `东偏南 ${(a - 90).toFixed(1)}°` : `南偏东 ${(180 - a).toFixed(1)}°`;
  }
  if (a > 180 && a < 270) {
    return a <= 225 ? `南偏西 ${(a - 180).toFixed(1)}°` : `西偏南 ${(270 - a).toFixed(1)}°`;
  }
  return a <= 315 ? `西偏北 ${(a - 270).toFixed(1)}°` : `北偏西 ${(360 - a).toFixed(1)}°`;
}

/**
 * Clear-sky horizontal irradiance relative to zenith clear sky (0..1),
 * using Kasten-Young (1989) air mass and Meinel direct transmittance.
 */
function computeClearSkyIrradiance(altitudeDeg: number): number {
  if (altitudeDeg <= 0) return 0;
  const sinAlt = Math.sin(altitudeDeg * DEG2RAD);
  const am = 1 / (sinAlt + 0.50572 * Math.pow(altitudeDeg + 6.07995, -1.6364));
  const transmittance = Math.pow(0.7, Math.pow(am, 0.678));
  // Normalize against zenith transmittance (AM = 1 => 0.7)
  return clamp((sinAlt * transmittance) / 0.7, 0, 1);
}

/**
 * Exact solar position in local ENU and Three.js scene coordinates using Apparent Solar Time.
 * Free of polar or zenith singularities.
 */
export function computeSolarPosition(
  latitudeDeg: number,
  dayOfYear: number,
  solarHour: number
): SolarPosition {
  const lat = clamp(latitudeDeg, -90, 90);
  const phi = lat * DEG2RAD;
  const delta = solarDeclinationRad(dayOfYear);
  const hourAngleDeg = (solarHour - 12) * 15;
  const H = hourAngleDeg * DEG2RAD;

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);
  const sinH = Math.sin(H);
  const cosH = Math.cos(H);

  // Exact projection of equatorial sun vector onto local (East, North, Up) basis
  const east = -cosDelta * sinH;
  const north = -sinPhi * cosDelta * cosH + cosPhi * sinDelta;
  const up = clamp(cosPhi * cosDelta * cosH + sinPhi * sinDelta, -1, 1);

  const altitudeRad = Math.asin(up);
  const altitudeDeg = altitudeRad * RAD2DEG;
  const zenithDeg = 90 - altitudeDeg;

  let azimuthDeg = Math.atan2(east, north) * RAD2DEG;
  if (azimuthDeg < 0) azimuthDeg += 360;
  if (Math.hypot(east, north) < 1e-7) {
    // At exact zenith, azimuth is undefined; use South/North convention cleanly
    azimuthDeg = lat >= 0 ? 180 : 0;
  }

  const isDaylight = altitudeDeg > 0;
  const shadowRatio = altitudeDeg > 0.5 ? 1 / Math.tan(altitudeRad) : null;
  const shadowDirectionDeg = (azimuthDeg + 180) % 360;

  return {
    latitudeDeg: lat,
    dayOfYear: normalizeDayOfYear(dayOfYear),
    solarHour: normalizeHour(solarHour),
    declinationDeg: delta * RAD2DEG,
    hourAngleDeg,
    altitudeDeg,
    zenithDeg,
    azimuthDeg,
    isDaylight,
    enu: { east, north, up },
    sceneDir: {
      x: east,
      y: up,
      z: -north,
    },
    shadowRatio,
    shadowDirectionDeg,
    cosIncidence: Math.max(0, up),
    clearSkyIrradiance: computeClearSkyIrradiance(altitudeDeg),
    azimuthLabelZh: formatAzimuthLabelZh(azimuthDeg),
  };
}

/**
 * Geometric day summary (horizon = 0 deg) matching the 3D horizon plate intersection exactly.
 */
export function computeDaySummary(latitudeDeg: number, dayOfYear: number): DaySolarSummary {
  const lat = clamp(latitudeDeg, -90, 90);
  const phi = lat * DEG2RAD;
  const delta = solarDeclinationRad(dayOfYear);
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);

  const noonSin = clamp(cosPhi * cosDelta + sinPhi * sinDelta, -1, 1);
  const midnightSin = clamp(-cosPhi * cosDelta + sinPhi * sinDelta, -1, 1);
  const noonAltitudeDeg = Math.asin(noonSin) * RAD2DEG;
  const midnightAltitudeDeg = Math.asin(midnightSin) * RAD2DEG;

  const denom = cosPhi * cosDelta;
  let polarState: PolarState = 'normal';
  let sunriseHour: number | null = null;
  let sunsetHour: number | null = null;
  let daylightHours = 0;

  if (Math.abs(denom) < 1e-9) {
    // Exactly at North or South Pole
    const poleSin = sinPhi * sinDelta;
    if (poleSin > 1e-6) {
      polarState = 'polar-day';
      daylightHours = 24;
    } else if (poleSin < -1e-6) {
      polarState = 'polar-night';
      daylightHours = 0;
    } else {
      polarState = 'normal';
      sunriseHour = 0;
      sunsetHour = 24;
      daylightHours = 12;
    }
  } else {
    const cosH0 = -(sinPhi * sinDelta) / denom;
    if (cosH0 <= -1) {
      polarState = 'polar-day';
      daylightHours = 24;
    } else if (cosH0 >= 1) {
      polarState = 'polar-night';
      daylightHours = 0;
    } else {
      const h0Rad = Math.acos(cosH0);
      const halfDayHours = (h0Rad * RAD2DEG) / 15;
      sunriseHour = 12 - halfDayHours;
      sunsetHour = 12 + halfDayHours;
      daylightHours = 2 * halfDayHours;
    }
  }

  const sunriseAzimuthDeg =
    sunriseHour !== null ? computeSolarPosition(lat, dayOfYear, sunriseHour).azimuthDeg : null;
  const sunsetAzimuthDeg =
    sunsetHour !== null ? computeSolarPosition(lat, dayOfYear, sunsetHour).azimuthDeg : null;

  return {
    latitudeDeg: lat,
    dayOfYear: normalizeDayOfYear(dayOfYear),
    declinationDeg: delta * RAD2DEG,
    polarState,
    sunriseHour,
    sunsetHour,
    daylightHours,
    noonAltitudeDeg,
    midnightAltitudeDeg,
    sunriseAzimuthDeg,
    sunsetAzimuthDeg,
  };
}

/**
 * Sample the full 24-hour solar arc for a given latitude and day of year.
 */
export function sampleDailyPath(
  latitudeDeg: number,
  dayOfYear: number,
  steps = 144
): SolarPosition[] {
  const result: SolarPosition[] = [];
  for (let i = 0; i <= steps; i++) {
    const hour = (i / steps) * 24;
    result.push(computeSolarPosition(latitudeDeg, dayOfYear, hour));
  }
  return result;
}

/**
 * Sample the sun position at a fixed clock time across all 365 days.
 * When includeEquationOfTime = true, traces the real figure-8 analemma for Mean Solar Time.
 */
export function sampleAnnualHourLoop(
  latitudeDeg: number,
  solarHour: number,
  includeEquationOfTime = true,
  steps = 180
): SolarPosition[] {
  const result: SolarPosition[] = [];
  for (let i = 0; i <= steps; i++) {
    const day = 1 + (i / steps) * 365;
    const adjustedHour = includeEquationOfTime
      ? solarHour + equationOfTimeMinutes(day) / 60
      : solarHour;
    result.push(computeSolarPosition(latitudeDeg, day, adjustedHour));
  }
  return result;
}

/**
 * Compute ground shadow tip position on y = 0 for a vertical gnomon of height H at origin.
 * Returns null if sun is below horizon or shadow exceeds maxRadius.
 */
export function computeGnomonShadowTip(
  pos: SolarPosition,
  gnomonHeight: number,
  maxRadius: number
): { x: number; z: number; length: number; clipped: boolean } | null {
  if (pos.enu.up <= 0.015) return null;
  const sx = (-gnomonHeight * pos.sceneDir.x) / pos.sceneDir.y;
  const sz = (-gnomonHeight * pos.sceneDir.z) / pos.sceneDir.y;
  const length = Math.hypot(sx, sz);
  if (length > maxRadius) {
    const scale = maxRadius / length;
    return { x: sx * scale, z: sz * scale, length, clipped: true };
  }
  return { x: sx, z: sz, length, clipped: false };
}
