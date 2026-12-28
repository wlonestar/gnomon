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
  year: number;
  month: number;
  day: number;
  labelZh: string;
  fullLabelZh: string;
  shortLabel: string;
}

export type SolarTermId = 'vernal' | 'summer' | 'autumn' | 'winter';

export interface SolarTermInstant {
  id: SolarTermId;
  name: string;
  year: number;
  month: number;
  day: number;
  dayOfYear: number;
  dateLabel: string;
  timeLabel: string;
  utcOffsetLabel: string;
  utcDate: Date;
}

export interface LocalClockInfo {
  /** Local standard/DST clock time in hours [0, 24) */
  localHour: number;
  hh: number;
  mm: number;
  /** Formatted HH:MM */
  timeLabel: string;
  /** Relative day shift from the selected Apparent Solar Time calendar date (-1, 0, or +1) */
  dayShift: number;
  /** UTC offset in minutes (e.g. +480 for UTC+8, -240 for UTC-4) */
  offsetMinutes: number;
  /** Compact offset label (e.g. "UTC+8", "UTC-4", "UTC+5:30", "UTC+0") */
  utcOffsetLabel: string;
  /** Equation of time applied in minutes (AST - MST) */
  equationOfTimeMin: number;
}

const COMMON_MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const LEAP_MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/**
 * Meeus Ch. 27 Table 27.C periodic terms (A, B, C) for sub-minute equinox & solstice instants.
 */
const MEEUS_TERM_PERIODICS: readonly (readonly [number, number, number])[] = [
  [485, 324.96, 1934.136],
  [203, 337.23, 32964.467],
  [199, 342.08, 20.186],
  [182, 27.85, 445267.112],
  [156, 73.14, 45036.886],
  [136, 171.52, 22518.443],
  [77, 222.54, 65928.934],
  [74, 296.72, 3034.906],
  [70, 243.58, 9037.513],
  [58, 119.81, 33718.147],
  [52, 297.17, 150.678],
  [50, 21.02, 2281.226],
  [45, 247.54, 29929.562],
  [44, 325.15, 31555.956],
  [29, 60.93, 4443.417],
  [18, 155.12, 67555.328],
  [17, 288.79, 4562.452],
  [16, 198.04, 62894.029],
  [14, 199.76, 31436.921],
  [12, 95.39, 14577.848],
  [12, 287.11, 31931.756],
  [12, 320.81, 34777.259],
  [9, 227.73, 1222.114],
  [8, 15.45, 16859.074],
];

const SOLAR_TERM_NAMES: Record<SolarTermId, string> = {
  vernal: '春分',
  summer: '夏至',
  autumn: '秋分',
  winter: '冬至',
};

const dtfPartsCache = new Map<string, Intl.DateTimeFormat>();

function getTzPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = dtfPartsCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    dtfPartsCache.set(timeZone, fmt);
  }
  return fmt;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function getMonthDays(year: number): readonly number[] {
  return isLeapYear(year) ? LEAP_MONTH_DAYS : COMMON_MONTH_DAYS;
}

export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone) return false;
  try {
    getTzPartsFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export function getDefaultTimeZone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(resolved)) return resolved;
  } catch {
    // ignore
  }
  return 'Asia/Shanghai';
}

export function normalizeDayOfYear(dayOfYear: number, year = getCurrentYear()): number {
  const total = daysInYear(year);
  const wrapped = (((dayOfYear - 1) % total) + total) % total;
  return wrapped + 1;
}

export function normalizeHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

export function dayOfYearToDate(dayOfYear: number, year = getCurrentYear()): CalendarDateInfo {
  const total = daysInYear(year);
  const monthDays = getMonthDays(year);
  const dayInt = clamp(Math.floor(normalizeDayOfYear(dayOfYear, year)), 1, total);
  let remaining = dayInt;
  for (let i = 0; i < monthDays.length; i++) {
    const dim = monthDays[i];
    if (remaining <= dim) {
      const month = i + 1;
      const day = remaining;
      return {
        year,
        month,
        day,
        labelZh: `${month}月${day}日`,
        fullLabelZh: `${year}年${month}月${day}日`,
        shortLabel: `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`,
      };
    }
    remaining -= dim;
  }
  return {
    year,
    month: 12,
    day: 31,
    labelZh: '12月31日',
    fullLabelZh: `${year}年12月31日`,
    shortLabel: '12/31',
  };
}

export function monthDayToDayOfYear(month: number, day: number, year = getCurrentYear()): number {
  const monthDays = getMonthDays(year);
  const m = clamp(Math.round(month), 1, 12);
  let total = 0;
  for (let i = 0; i < m - 1; i++) {
    total += monthDays[i];
  }
  const d = clamp(Math.round(day), 1, monthDays[m - 1]);
  return total + d;
}

export interface HmParts {
  hh: number;
  mm: number;
}

export function hoursToHM(hours: number): HmParts {
  const norm = normalizeHour(hours);
  const totalMinutes = Math.round(norm * 60) % 1440;
  return {
    hh: Math.floor(totalMinutes / 60),
    mm: totalMinutes % 60,
  };
}

export function formatSolarTime(hours: number): string {
  const { hh, mm } = hoursToHM(hours);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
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
  if (abs < 0.05) return '0.0°';
  return latitudeDeg > 0 ? `${abs.toFixed(1)}° N` : `${abs.toFixed(1)}° S`;
}

export function formatUtcOffsetLabel(offsetMinutes: number): string {
  const rounded = Math.round(offsetMinutes);
  if (rounded === 0) return 'UTC+0';
  const sign = rounded > 0 ? '+' : '-';
  const absMin = Math.abs(rounded);
  const hh = Math.floor(absMin / 60);
  const mm = absMin % 60;
  return mm === 0 ? `UTC${sign}${hh}` : `UTC${sign}${hh}:${String(mm).padStart(2, '0')}`;
}

interface ZonedCalendarParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getZonedParts(date: Date, timeZone: string): ZonedCalendarParts {
  const parts = getTzPartsFormatter(timeZone).formatToParts(date);
  let year = 0;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const p of parts) {
    if (p.type === 'year') year = Number(p.value);
    else if (p.type === 'month') month = Number(p.value);
    else if (p.type === 'day') day = Number(p.value);
    else if (p.type === 'hour') hour = Number(p.value);
    else if (p.type === 'minute') minute = Number(p.value);
    else if (p.type === 'second') second = Number(p.value);
  }

  return { year, month, day, hour, minute, second };
}

export interface ZonedNowInfo {
  year: number;
  month: number;
  day: number;
  dayOfYear: number;
  localHour: number;
}

/**
 * Returns the current calendar date and clock hour (0..24) in `timeZone`.
 */
export function getDateTimeInTimeZone(
  timeZone?: string | null,
  date = new Date()
): ZonedNowInfo {
  const tz = isValidTimeZone(timeZone) ? timeZone : getDefaultTimeZone();
  const p = getZonedParts(date, tz);
  const hh = p.hour % 24;
  return {
    year: p.year,
    month: p.month,
    day: p.day,
    dayOfYear: monthDayToDayOfYear(p.month, p.day, p.year),
    localHour: hh + p.minute / 60,
  };
}

/**
 * Computes the exact IANA timezone UTC offset in minutes at a given UTC instant,
 * automatically respecting historical and seasonal DST rules.
 */
export function getTimezoneOffsetMinutes(timeZone: string, utcDate: Date): number {
  const p = getZonedParts(utcDate, timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  // Strip sub-second ms from utcDate before diffing to avoid rounding drift
  const refMs = Math.floor(utcDate.getTime() / 1000) * 1000;
  return Math.round((asUtcMs - refMs) / 60000);
}

/**
 * Exact UTC instant of an equinox or solstice for `year` (Meeus Ch. 27, sub-minute accuracy).
 */
export function computeSolarTermInstantUTC(year: number, id: SolarTermId): Date {
  const Y = (year - 2000) / 1000;
  const Y2 = Y * Y;
  const Y3 = Y2 * Y;
  const Y4 = Y2 * Y2;

  let jde0: number;
  if (id === 'vernal') {
    jde0 = 2451623.80984 + 365242.37404 * Y + 0.05169 * Y2 - 0.00411 * Y3 - 0.00057 * Y4;
  } else if (id === 'summer') {
    jde0 = 2451716.56767 + 365241.62603 * Y + 0.00325 * Y2 + 0.00888 * Y3 - 0.0003 * Y4;
  } else if (id === 'autumn') {
    jde0 = 2451810.21715 + 365242.01767 * Y - 0.11575 * Y2 + 0.00337 * Y3 + 0.00078 * Y4;
  } else {
    jde0 = 2451900.05952 + 365242.74049 * Y - 0.06223 * Y2 - 0.00823 * Y3 + 0.00032 * Y4;
  }

  const T = (jde0 - 2451545.0) / 36525.0;
  const W = 35999.373 * T - 2.47;
  const dLambda = 1 + 0.0334 * Math.cos(W * DEG2RAD) + 0.0007 * Math.cos(2 * W * DEG2RAD);

  let S = 0;
  for (const [A, B, C] of MEEUS_TERM_PERIODICS) {
    S += A * Math.cos((B + C * T) * DEG2RAD);
  }

  const jde = jde0 + (0.00001 * S) / dLambda;
  // Polynomial ΔT (TT - UT in seconds) for 2000..2050+ (Espenak & Meeus)
  const dtYears = year - 2000;
  const deltaTSec = 62.92 + 0.32217 * dtYears + 0.005589 * dtYears * dtYears;
  const jdUtc = jde - deltaTSec / 86400;
  const utcMs = (jdUtc - 2440587.5) * 86400000;
  return new Date(utcMs);
}

/**
 * Computes the four major solar terms (春分, 夏至, 秋分, 冬至) for `year`
 * resolved into the calendar date and clock time of `timeZone`.
 */
export function computeSolarTermsForYear(
  year = getCurrentYear(),
  timeZone?: string | null
): SolarTermInstant[] {
  const tz = isValidTimeZone(timeZone) ? timeZone : getDefaultTimeZone();
  const ids: readonly SolarTermId[] = ['vernal', 'summer', 'autumn', 'winter'];

  return ids.map((id) => {
    const utcDate = computeSolarTermInstantUTC(year, id);
    const parts = getZonedParts(utcDate, tz);
    const offsetMinutes = getTimezoneOffsetMinutes(tz, utcDate);
    const hourNorm = parts.hour % 24;
    const doy = monthDayToDayOfYear(parts.month, parts.day, parts.year);

    return {
      id,
      name: SOLAR_TERM_NAMES[id],
      year: parts.year,
      month: parts.month,
      day: parts.day,
      dayOfYear: doy,
      dateLabel: `${parts.month}月${parts.day}日`,
      timeLabel: `${String(hourNorm).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`,
      utcOffsetLabel: formatUtcOffsetLabel(offsetMinutes),
      utcDate,
    };
  });
}

function julianDayForDayOfYear(dayOfYear: number, year: number): number {
  const n = normalizeDayOfYear(dayOfYear, year);
  const utcMs = Date.UTC(year, 0, 1) + (n - 1 + 0.5) * 86400000;
  return utcMs / 86400000 + 2440587.5;
}

function computeSolarEphemeris(dayOfYear: number, year: number): {
  declinationRad: number;
  equationOfTimeMin: number;
} {
  const jd = julianDayForDayOfYear(dayOfYear, year);
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = (((280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360) + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mrad = M * DEG2RAD;

  const C =
    Math.sin(Mrad) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * Mrad) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * Mrad) * 0.000289;

  const trueLon = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLon - 0.00569 - 0.00478 * Math.sin(omega * DEG2RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - 0.001813 * T))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * DEG2RAD);

  const epsRad = eps * DEG2RAD;
  const declinationRad = Math.asin(Math.sin(epsRad) * Math.sin(lambda * DEG2RAD));

  const y = Math.pow(Math.tan(epsRad / 2), 2);
  const L0rad = L0 * DEG2RAD;
  const equationOfTimeMin =
    4 *
    RAD2DEG *
    (y * Math.sin(2 * L0rad) -
      2 * e * Math.sin(Mrad) +
      4 * e * y * Math.sin(Mrad) * Math.cos(2 * L0rad) -
      0.5 * y * y * Math.sin(4 * L0rad) -
      1.25 * e * e * Math.sin(2 * Mrad));

  return { declinationRad, equationOfTimeMin };
}

/**
 * NOAA/Meeus solar declination in radians for `(dayOfYear, year)`.
 * Accurate to < 0.01 deg and tracks leap-year / seasonal drift automatically.
 */
export function solarDeclinationRad(dayOfYear: number, year = getCurrentYear()): number {
  return computeSolarEphemeris(dayOfYear, year).declinationRad;
}

/**
 * NOAA/Meeus Equation of Time in minutes (Apparent Solar Time - Mean Solar Time).
 */
export function equationOfTimeMinutes(dayOfYear: number, year = getCurrentYear()): number {
  return computeSolarEphemeris(dayOfYear, year).equationOfTimeMin;
}

/**
 * Converts Apparent Solar Time (真太阳时) at `(longitudeDeg, dayOfYear, year)` into
 * local civil clock time in `timeZone` (handling longitude, EoT, and DST).
 */
export function solarHourToLocalClock(
  solarHour: number,
  longitudeDeg: number,
  dayOfYear: number,
  year: number,
  timeZone: string
): LocalClockInfo {
  const ast = normalizeHour(solarHour);
  const eotMin = equationOfTimeMinutes(dayOfYear, year);
  const dayIndex = Math.floor(normalizeDayOfYear(dayOfYear, year)) - 1;
  const utcHours = ast - longitudeDeg / 15 - eotMin / 60;
  const utcMs = Date.UTC(year, 0, 1) + (dayIndex * 24 + utcHours) * 3600000;
  const offsetMinutes = getTimezoneOffsetMinutes(timeZone, new Date(utcMs));

  const rawLocalHour = utcHours + offsetMinutes / 60;
  const totalMinutes = Math.round(rawLocalHour * 60);
  const dayShift = Math.floor(totalMinutes / 1440);
  const minOfDay = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(minOfDay / 60);
  const mm = minOfDay % 60;

  return {
    localHour: minOfDay / 60,
    hh,
    mm,
    timeLabel: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    dayShift,
    offsetMinutes,
    utcOffsetLabel: formatUtcOffsetLabel(offsetMinutes),
    equationOfTimeMin: eotMin,
  };
}

/**
 * Inverse of `solarHourToLocalClock`: converts a desired local civil clock hour (0..24)
 * on `(year, dayOfYear)` in `timeZone` into Apparent Solar Time (真太阳时) hours [0, 24).
 */
export function localClockToSolarHour(
  localHour: number,
  longitudeDeg: number,
  dayOfYear: number,
  year: number,
  timeZone: string
): number {
  const normLocal = normalizeHour(localHour);
  const dayIndex = Math.floor(normalizeDayOfYear(dayOfYear, year)) - 1;
  const wallAsUtcMs = Date.UTC(year, 0, 1) + (dayIndex * 24 + normLocal) * 3600000;
  // Two-pass timezone resolution handles DST transition hours cleanly
  const off1 = getTimezoneOffsetMinutes(timeZone, new Date(wallAsUtcMs));
  const off2 = getTimezoneOffsetMinutes(timeZone, new Date(wallAsUtcMs - off1 * 60000));
  const tzOffsetHours = off2 / 60;

  const eotMin = equationOfTimeMinutes(dayOfYear, year);
  const astRaw = normLocal - tzOffsetHours + longitudeDeg / 15 + eotMin / 60;
  return normalizeHour(astRaw);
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
  solarHour: number,
  year = getCurrentYear()
): SolarPosition {
  const lat = clamp(latitudeDeg, -90, 90);
  const phi = lat * DEG2RAD;
  const delta = solarDeclinationRad(dayOfYear, year);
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
    dayOfYear: normalizeDayOfYear(dayOfYear, year),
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
export function computeDaySummary(
  latitudeDeg: number,
  dayOfYear: number,
  year = getCurrentYear()
): DaySolarSummary {
  const lat = clamp(latitudeDeg, -90, 90);
  const phi = lat * DEG2RAD;
  const delta = solarDeclinationRad(dayOfYear, year);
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
    sunriseHour !== null ? computeSolarPosition(lat, dayOfYear, sunriseHour, year).azimuthDeg : null;
  const sunsetAzimuthDeg =
    sunsetHour !== null ? computeSolarPosition(lat, dayOfYear, sunsetHour, year).azimuthDeg : null;

  return {
    latitudeDeg: lat,
    dayOfYear: normalizeDayOfYear(dayOfYear, year),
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
  steps = 144,
  year = getCurrentYear()
): SolarPosition[] {
  const result: SolarPosition[] = [];
  for (let i = 0; i <= steps; i++) {
    const hour = (i / steps) * 24;
    result.push(computeSolarPosition(latitudeDeg, dayOfYear, hour, year));
  }
  return result;
}

/**
 * Sample the sun position at a fixed clock time across all days of `year`.
 * When includeEquationOfTime = true, traces the real figure-8 analemma for Mean Solar Time.
 */
export function sampleAnnualHourLoop(
  latitudeDeg: number,
  solarHour: number,
  includeEquationOfTime = true,
  steps = 180,
  year = getCurrentYear()
): SolarPosition[] {
  const result: SolarPosition[] = [];
  const total = daysInYear(year);
  for (let i = 0; i <= steps; i++) {
    const day = 1 + (i / steps) * total;
    const adjustedHour = includeEquationOfTime
      ? solarHour + equationOfTimeMinutes(day, year) / 60
      : solarHour;
    result.push(computeSolarPosition(latitudeDeg, day, adjustedHour, year));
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
