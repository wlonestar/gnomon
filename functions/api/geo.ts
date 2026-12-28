interface CfGeo {
  city?: string;
  region?: string;
  country?: string;
  latitude?: string;
  longitude?: string;
  timezone?: string;
}

interface PagesContext {
  request: Request & { cf?: CfGeo };
}

/**
 * Cloudflare Pages Function returning the visitor's edge-resolved city, coordinates,
 * and IANA timezone from `request.cf` with zero third-party requests or API keys.
 */
export function onRequestGet(context: PagesContext): Response {
  const cf = context.request.cf;
  const lat = cf?.latitude ? Number(cf.latitude) : Number.NaN;
  const lon = cf?.longitude ? Number(cf.longitude) : Number.NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      city: cf?.city ?? '',
      region: cf?.region ?? '',
      country: cf?.country ?? '',
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      timeZone: cf?.timezone ?? '',
    }),
    {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    }
  );
}
