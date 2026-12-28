import {
  DEG2RAD,
  getDefaultTimeZone,
  getTimezoneOffsetMinutes,
  isValidTimeZone,
} from './astronomy';
import { findCityByName, searchRemoteCities, WORLD_CITIES, type WorldCity } from './cities';

/** Great-circle distance in kilometers between two WGS84 coordinates. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG2RAD) *
      Math.cos(lat2 * DEG2RAD) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Synchronous 0ms fallback city matched from the browser's IANA timezone
 * (exact timezone match first, then closest UTC offset, finally Beijing).
 */
export function findDefaultCityForTimeZone(timeZone?: string | null): WorldCity {
  const tz = isValidTimeZone(timeZone) ? timeZone : getDefaultTimeZone();

  const exact = WORLD_CITIES.find((c) => c.timeZone === tz);
  if (exact) return exact;

  // Match by current UTC offset if browser uses an alias/regional zone not listed directly
  try {
    const now = new Date();
    const targetOffset = getTimezoneOffsetMinutes(tz, now);
    let best: WorldCity | null = null;
    let bestDiff = Infinity;
    for (const city of WORLD_CITIES) {
      if (!city.timeZone) continue;
      const diff = Math.abs(getTimezoneOffsetMinutes(city.timeZone, now) - targetOffset);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = city;
        if (diff === 0) break;
      }
    }
    if (best && bestDiff <= 60) return best;
  } catch {
    // ignore
  }

  return findCityByName('北京') ?? WORLD_CITIES[0];
}

/**
 * Matches detected `(lat, lon)` + optional city name against our built-in Chinese world city dataset
 * so known cities display crisp Chinese names while smaller towns preserve exact detected coordinates.
 */
export function matchCityByCoordinates(
  lat: number,
  lon: number,
  rawCityName?: string,
  rawCountry?: string,
  rawTimeZone?: string
): WorldCity {
  const tz = isValidTimeZone(rawTimeZone) ? rawTimeZone : getDefaultTimeZone();
  const cleanName = (rawCityName ?? '').trim();
  const qLower = cleanName.toLowerCase();

  let nearest: WorldCity | null = null;
  let nearestKm = Infinity;
  let namedMatch: WorldCity | null = null;
  let namedMatchKm = Infinity;

  for (const city of WORLD_CITIES) {
    const dist = haversineKm(lat, lon, city.lat, city.lon);
    if (dist < nearestKm) {
      nearestKm = dist;
      nearest = city;
    }
    if (
      qLower &&
      (city.nameEn.toLowerCase() === qLower || city.nameZh.toLowerCase() === qLower) &&
      dist < namedMatchKm
    ) {
      namedMatchKm = dist;
      namedMatch = city;
    }
  }

  if (namedMatch && namedMatchKm <= 120) {
    return {
      ...namedMatch,
      lat: Number(lat.toFixed(2)),
      lon: Number(lon.toFixed(2)),
      timeZone: namedMatch.timeZone ?? tz,
    };
  }

  // Only fall back to nearest built-in city when no explicit distinct city name was provided
  if (!cleanName && nearest && nearestKm <= 35) {
    return {
      ...nearest,
      lat: Number(lat.toFixed(2)),
      lon: Number(lon.toFixed(2)),
      timeZone: nearest.timeZone ?? tz,
    };
  }

  return {
    id: `detected-${lat.toFixed(2)}-${lon.toFixed(2)}`,
    nameZh: cleanName || '当前位置',
    nameEn: cleanName || 'Current Location',
    countryZh: rawCountry ?? '',
    lat: Number(lat.toFixed(2)),
    lon: Number(lon.toFixed(2)),
    timeZone: tz,
  };
}

interface RawGeoPayload {
  lat: number;
  lon: number;
  city?: string;
  country?: string;
  timeZone?: string;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function resolveChineseCityName(
  lat: number,
  lon: number,
  fallbackName?: string
): Promise<string | undefined> {
  // If we already have Chinese characters, keep as-is
  if (fallbackName && /[\u4e00-\u9fff]/.test(fallbackName)) {
    return fallbackName;
  }

  // Try Open-Meteo localized zh search when we have an English city name
  if (fallbackName && fallbackName.length >= 2) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 2200);
      const hits = await searchRemoteCities(fallbackName, controller.signal);
      window.clearTimeout(timer);
      const close = hits.find((h) => haversineKm(lat, lon, h.lat, h.lon) <= 80);
      if (close?.nameZh) return close.nameZh;
    } catch {
      // ignore
    }
  }

  // Fallback reverse geocoder in Simplified Chinese (free, CORS-enabled, no key)
  const bdc = await fetchJsonWithTimeout<{ city?: string; locality?: string }>(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(
      4
    )}&longitude=${lon.toFixed(4)}&localityLanguage=zh`,
    2500
  );
  const zh = (bdc?.city || bdc?.locality || '').trim().replace(/市$/, '');
  return zh || fallbackName;
}

async function fetchEdgeOrIpGeo(): Promise<RawGeoPayload | null> {
  // 1. Primary: same-origin Cloudflare Pages Function (/api/geo)
  const cfData = await fetchJsonWithTimeout<{
    ok?: boolean;
    lat?: number;
    lon?: number;
    city?: string;
    country?: string;
    timeZone?: string;
  }>('/api/geo', 2500);

  if (cfData?.ok && Number.isFinite(cfData.lat) && Number.isFinite(cfData.lon)) {
    return {
      lat: cfData.lat!,
      lon: cfData.lon!,
      city: cfData.city,
      country: cfData.country,
      timeZone: cfData.timeZone,
    };
  }

  // 2. Fallback for local dev / non-Cloudflare hosts: GeoJS HTTPS CORS endpoint
  const geoJs = await fetchJsonWithTimeout<{
    latitude?: string;
    longitude?: string;
    city?: string;
    country?: string;
    timezone?: string;
  }>('https://get.geojs.io/v1/ip/geo.json', 3200);

  const lat = geoJs?.latitude ? Number(geoJs.latitude) : Number.NaN;
  const lon = geoJs?.longitude ? Number(geoJs.longitude) : Number.NaN;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    return {
      lat,
      lon,
      city: geoJs?.city,
      country: geoJs?.country,
      timeZone: geoJs?.timezone,
    };
  }

  return null;
}

/**
 * Silent, permission-free automatic city detection for initial page load.
 * Uses Cloudflare Pages edge geolocation in production with GeoJS fallback.
 */
export async function detectInitialCity(): Promise<WorldCity | null> {
  const raw = await fetchEdgeOrIpGeo();
  if (!raw) return null;

  const matched = matchCityByCoordinates(raw.lat, raw.lon, raw.city, raw.country, raw.timeZone);
  if (/[\u4e00-\u9fff]/.test(matched.nameZh)) {
    return matched;
  }

  const localized = await resolveChineseCityName(raw.lat, raw.lon, raw.city);
  return {
    ...matched,
    nameZh: localized || matched.nameZh,
  };
}

/**
 * Explicit user-triggered GPS / browser geolocation for street-level precision.
 */
export async function requestPreciseCurrentLocation(): Promise<WorldCity> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation unavailable');
  }

  const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 300000,
    });
  });

  const lat = pos.coords.latitude;
  const lon = pos.coords.longitude;
  const tz = getDefaultTimeZone();

  const matched = matchCityByCoordinates(lat, lon, undefined, undefined, tz);
  if (/[\u4e00-\u9fff]/.test(matched.nameZh) && matched.nameZh !== '当前位置') {
    return matched;
  }

  const zhName = await resolveChineseCityName(lat, lon);
  return {
    ...matched,
    nameZh: zhName || '当前位置',
  };
}
