import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";

/**
 * Turns the shopper's GPS position into a delivery address for the checkout form.
 *
 * Uses Google's Geocoding API when GOOGLE_MAPS_API_KEY is set (better UAE street data),
 * otherwise OpenStreetMap's free Nominatim service. Nominatim allows light use only
 * (about one request per second, identified by User-Agent), which suits a checkout
 * button; the per-IP limit below keeps any one visitor from using it up.
 */

export interface ReverseGeocodeResult {
  address_1: string;
  city: string;
  postcode: string;
  country: string; // ISO 3166-1 alpha-2, upper case
}

const TIMEOUT_MS = 6000;
const USER_AGENT = "BossPerfumesStorefront/1.0 (+https://www.bossperfumes.com)";

function joinParts(parts: (string | undefined)[]): string {
  return [...new Set(parts.map((p) => p?.trim()).filter(Boolean) as string[])].join(", ");
}

async function fromGoogle(lat: number, lng: number, lang: string, key: string): Promise<ReverseGeocodeResult | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("latlng", `${lat},${lng}`);
  url.searchParams.set("language", lang);
  url.searchParams.set("key", key);

  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  if (!res.ok) return null;
  const data = await res.json();
  if (data.status !== "OK" || !data.results?.length) return null;

  const components: { long_name: string; short_name: string; types?: string[] }[] =
    data.results[0].address_components || [];
  const get = (type: string, short = false) => {
    const c = components.find((x) => x.types?.includes(type));
    return c ? (short ? c.short_name : c.long_name) : undefined;
  };

  const street = joinParts([get("premise"), [get("street_number"), get("route")].filter(Boolean).join(" ")]);
  return {
    address_1: joinParts([street, get("neighborhood"), get("sublocality_level_1") || get("sublocality")]),
    city: get("locality") || get("administrative_area_level_1") || "",
    postcode: get("postal_code") || "",
    country: (get("country", true) || "").toUpperCase(),
  };
}

async function fromNominatim(lat: number, lng: number, lang: string): Promise<ReverseGeocodeResult | null> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lng));
  url.searchParams.set("zoom", "18");
  url.searchParams.set("addressdetails", "1");

  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": lang },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = await res.json();
  const a = data?.address;
  if (!a) return null;

  // OpenStreetMap often stores "0" as a placeholder house number.
  const houseNumber = a.house_number && a.house_number !== "0" ? a.house_number : undefined;
  const street = [houseNumber, a.road].filter(Boolean).join(" ");
  return {
    address_1: joinParts([a.building || a.amenity, street, a.neighbourhood || a.quarter, a.suburb]),
    city: a.city || a.town || a.village || a.municipality || a.state || "",
    postcode: a.postcode || "",
    country: String(a.country_code || "").toUpperCase(),
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const lang = searchParams.get("lang") === "ar" ? "ar" : "en";

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  if (!(await checkRateLimit(`geocode_ip:${getClientIp(request)}`, 15, 10 * 60))) {
    return NextResponse.json({ error: "Too many requests. Please type your address." }, { status: 429 });
  }

  // ~11 cm precision is plenty for an address and avoids sending more than needed.
  const rLat = Math.round(lat * 1e6) / 1e6;
  const rLng = Math.round(lng * 1e6) / 1e6;

  try {
    const googleKey = process.env.GOOGLE_MAPS_API_KEY;
    const result = googleKey
      ? (await fromGoogle(rLat, rLng, lang, googleKey)) ?? (await fromNominatim(rLat, rLng, lang))
      : await fromNominatim(rLat, rLng, lang);

    if (!result || (!result.address_1 && !result.city)) {
      return NextResponse.json({ error: "Address not found for this location" }, { status: 404 });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Reverse geocode failed:", error);
    return NextResponse.json({ error: "Location lookup failed" }, { status: 502 });
  }
}
