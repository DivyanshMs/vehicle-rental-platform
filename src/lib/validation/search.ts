import { siteConfig } from "@/config/site";
import { VEHICLE_CATEGORIES } from "./vehicle";

export interface ValidatedSearchParams {
  lat: number;
  lng: number;
  radius_km: number;
  start_time: string | null;
  end_time: string | null;
  category: string | null;
  delivery_only: boolean;
  min_price: number | null;
  max_price: number | null;
  limit: number;
  offset: number;
}

const VALID_CATEGORIES = new Set<string>(VEHICLE_CATEGORIES.map((c) => c.value));

/**
 * Validates public location-based shop & vehicle search parameters.
 */
export function validateSearchQuery(
  searchParams: URLSearchParams
): { ok: true; data: ValidatedSearchParams } | { ok: false; message: string } {
  const latRaw = searchParams.get("lat");
  const lngRaw = searchParams.get("lng");

  if (latRaw === null || lngRaw === null || latRaw.trim() === "" || lngRaw.trim() === "") {
    return { ok: false, message: "lat and lng coordinates are required." };
  }

  const lat = Number(latRaw);
  const lng = Number(lngRaw);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, message: "Invalid latitude: must be between -90 and 90." };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, message: "Invalid longitude: must be between -180 and 180." };
  }

  const radiusRaw = searchParams.get("radius_km");
  const radius_km =
    radiusRaw === null || radiusRaw.trim() === ""
      ? siteConfig.defaultRadiusKm
      : Number(radiusRaw);

  if (!Number.isFinite(radius_km) || radius_km < 1 || radius_km > 100) {
    return { ok: false, message: "radius_km must be between 1 and 100." };
  }

  const startRaw = searchParams.get("start_time");
  const endRaw = searchParams.get("end_time");
  let start_time: string | null = null;
  let end_time: string | null = null;

  if ((startRaw && !endRaw) || (!startRaw && endRaw)) {
    return { ok: false, message: "Both start_time and end_time must be provided together." };
  }

  if (startRaw && endRaw) {
    const startMs = Date.parse(startRaw);
    const endMs = Date.parse(endRaw);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return { ok: false, message: "Invalid rental window: end_time must be after start_time." };
    }
    start_time = new Date(startMs).toISOString();
    end_time = new Date(endMs).toISOString();
  }

  const categoryRaw = searchParams.get("category")?.trim() || null;
  if (categoryRaw && !VALID_CATEGORIES.has(categoryRaw)) {
    return { ok: false, message: "Invalid vehicle category." };
  }

  const minRaw = searchParams.get("min_price");
  const maxRaw = searchParams.get("max_price");
  const min_price = minRaw !== null && minRaw.trim() !== "" ? Number(minRaw) : null;
  const max_price = maxRaw !== null && maxRaw.trim() !== "" ? Number(maxRaw) : null;

  if (min_price !== null && (!Number.isFinite(min_price) || min_price < 0)) {
    return { ok: false, message: "min_price must be 0 or greater." };
  }
  if (max_price !== null && (!Number.isFinite(max_price) || max_price < 0)) {
    return { ok: false, message: "max_price must be 0 or greater." };
  }
  if (min_price !== null && max_price !== null && max_price < min_price) {
    return { ok: false, message: "max_price must be greater than or equal to min_price." };
  }

  const limitRaw = Number(searchParams.get("limit") ?? 20);
  const offsetRaw = Number(searchParams.get("offset") ?? 0);

  return {
    ok: true,
    data: {
      lat,
      lng,
      radius_km,
      start_time,
      end_time,
      category: categoryRaw,
      delivery_only: searchParams.get("delivery_only") === "true",
      min_price,
      max_price,
      limit: Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 20,
      offset: Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0,
    },
  };
}
