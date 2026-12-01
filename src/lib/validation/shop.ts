export type WeekdayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface DayHours {
  open: string;
  close: string;
  closed: boolean;
}

export type OperatingHoursMap = Record<WeekdayKey, DayHours>;

export const WEEKDAYS: Array<{ key: WeekdayKey; label: string }> = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];

export const DEFAULT_OPERATING_HOURS: OperatingHoursMap = {
  mon: { open: "09:00", close: "20:00", closed: false },
  tue: { open: "09:00", close: "20:00", closed: false },
  wed: { open: "09:00", close: "20:00", closed: false },
  thu: { open: "09:00", close: "20:00", closed: false },
  fri: { open: "09:00", close: "20:00", closed: false },
  sat: { open: "09:00", close: "20:00", closed: false },
  sun: { open: "10:00", close: "18:00", closed: false },
};

export interface ValidatedShopInput {
  name: string;
  description: string | null;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  timezone: string;
  latitude: number;
  longitude: number;
  operating_hours: OperatingHoursMap;
  delivery_enabled: boolean;
  delivery_radius_km: number | null;
  delivery_fee: number;
  is_active?: boolean;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function asRequiredString(value: unknown, field: string, errors: string[]): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${field} is required.`);
    return "";
  }
  return value.trim();
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validateOperatingHours(raw: unknown, errors: string[]): OperatingHoursMap {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_OPERATING_HOURS;
  }

  const input = raw as Record<string, unknown>;
  const result = { ...DEFAULT_OPERATING_HOURS };

  for (const { key } of WEEKDAYS) {
    const entry = input[key];
    if (!entry || typeof entry !== "object") continue;
    const day = entry as Record<string, unknown>;
    const closed = Boolean(day.closed);
    const open = typeof day.open === "string" ? day.open.trim() : result[key].open;
    const close = typeof day.close === "string" ? day.close.trim() : result[key].close;

    if (!closed) {
      if (!TIME_PATTERN.test(open) || !TIME_PATTERN.test(close)) {
        errors.push(`Invalid operating hours format for ${key} (expected HH:MM).`);
      } else if (close <= open) {
        errors.push(`Closing time must be after opening time for ${key}.`);
      }
    }

    result[key] = { open, close, closed };
  }

  return result;
}

/**
 * Validates shop creation and profile update payloads.
 */
export function validateShopPayload(
  body: Record<string, unknown>
): { ok: true; data: ValidatedShopInput } | { ok: false; errors: string[] } {
  const errors: string[] = [];

  const name = asRequiredString(body.name, "name", errors);
  const phone = asRequiredString(body.phone, "phone", errors);
  const address_line = asRequiredString(body.address_line, "address_line", errors);
  const city = asRequiredString(body.city, "city", errors);
  const state = asRequiredString(body.state, "state", errors);
  const postal_code = asRequiredString(body.postal_code, "postal_code", errors);
  const country = asRequiredString(body.country, "country", errors);
  const description = asOptionalString(body.description);
  const timezone = asOptionalString(body.timezone) ?? "Asia/Kolkata";

  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    errors.push("latitude must be a valid number between -90 and 90.");
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    errors.push("longitude must be a valid number between -180 and 180.");
  }

  const operating_hours = validateOperatingHours(body.operating_hours, errors);
  const delivery_enabled = Boolean(body.delivery_enabled);

  let delivery_radius_km: number | null = null;
  if (delivery_enabled && body.delivery_radius_km !== undefined && body.delivery_radius_km !== null && body.delivery_radius_km !== "") {
    const radius = Number(body.delivery_radius_km);
    if (!Number.isFinite(radius) || radius <= 0 || radius > 100) {
      errors.push("delivery_radius_km must be between 0.1 and 100.");
    } else {
      delivery_radius_km = Number(radius.toFixed(2));
    }
  }

  let delivery_fee = 0;
  if (delivery_enabled && body.delivery_fee !== undefined && body.delivery_fee !== null && body.delivery_fee !== "") {
    const fee = Number(body.delivery_fee);
    if (!Number.isFinite(fee) || fee < 0) {
      errors.push("delivery_fee must be 0 or greater.");
    } else {
      delivery_fee = Number(fee.toFixed(2));
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      name,
      description,
      phone,
      address_line,
      city,
      state,
      postal_code,
      country,
      timezone,
      latitude,
      longitude,
      operating_hours,
      delivery_enabled,
      delivery_radius_km,
      delivery_fee,
      is_active: typeof body.is_active === "boolean" ? body.is_active : undefined,
    },
  };
}
