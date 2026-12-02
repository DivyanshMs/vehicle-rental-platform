export const VEHICLE_CATEGORIES = [
  { value: "car", label: "Car (Hatchback / Sedan)" },
  { value: "suv", label: "SUV / MUV" },
  { value: "scooter", label: "Scooter" },
  { value: "motorcycle", label: "Motorcycle" },
  { value: "van", label: "Van / Tempo" },
  { value: "bicycle", label: "Bicycle / E-Bike" },
] as const;

export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number]["value"];
export type MaintenanceStatus = "operational" | "in_maintenance";

export interface CategorySpecField {
  key: string;
  label: string;
  type: "text" | "number" | "boolean";
  placeholder?: string;
}

export const CATEGORY_SPEC_FIELDS: Record<VehicleCategory, CategorySpecField[]> = {
  car: [
    { key: "doors", label: "Doors", type: "number", placeholder: "4" },
    { key: "air_conditioning", label: "Air Conditioning", type: "boolean" },
    { key: "luggage_bags", label: "Luggage Capacity (bags)", type: "number", placeholder: "2" },
  ],
  suv: [
    { key: "doors", label: "Doors", type: "number", placeholder: "5" },
    { key: "air_conditioning", label: "Air Conditioning", type: "boolean" },
    { key: "all_wheel_drive", label: "AWD / 4x4", type: "boolean" },
  ],
  scooter: [
    { key: "engine_cc", label: "Engine (cc) / Battery (kWh)", type: "text", placeholder: "110 cc" },
    { key: "helmets_included", label: "Helmets Included", type: "number", placeholder: "1" },
  ],
  motorcycle: [
    { key: "engine_cc", label: "Engine Displacement (cc)", type: "number", placeholder: "350" },
    { key: "abs", label: "ABS Braking", type: "boolean" },
    { key: "helmets_included", label: "Helmets Included", type: "number", placeholder: "1" },
  ],
  van: [
    { key: "air_conditioning", label: "Air Conditioning", type: "boolean" },
    { key: "luggage_bags", label: "Cargo / Luggage Capacity", type: "number", placeholder: "6" },
  ],
  bicycle: [
    { key: "electric_assist", label: "Electric Assist", type: "boolean" },
    { key: "range_km", label: "Range (km)", type: "number", placeholder: "45" },
  ],
};

export interface ValidatedVehicleInput {
  shop_id: string;
  unit_identifier: string;
  title: string;
  category: VehicleCategory;
  make: string;
  model: string;
  year: number;
  transmission: "manual" | "automatic";
  fuel_type: "petrol" | "diesel" | "electric" | "hybrid" | "none";
  seating_capacity: number;
  hourly_rate: number | null;
  daily_rate: number;
  currency: string;
  is_active: boolean;
  specs: Record<string, unknown>;
}

const VALID_CATEGORIES = new Set<string>(VEHICLE_CATEGORIES.map((c) => c.value));
const VALID_TRANSMISSIONS = new Set(["manual", "automatic"]);
const VALID_FUELS = new Set(["petrol", "diesel", "electric", "hybrid", "none"]);

function reqStr(val: unknown, field: string, errors: string[]): string {
  if (typeof val !== "string" || val.trim().length === 0) {
    errors.push(`${field} is required.`);
    return "";
  }
  return val.trim();
}

/**
 * Validates physical vehicle creation and update payloads.
 */
export function validateVehiclePayload(
  body: Record<string, unknown>
): { ok: true; data: ValidatedVehicleInput } | { ok: false; errors: string[] } {
  const errors: string[] = [];

  const shop_id = reqStr(body.shop_id, "shop_id", errors);
  const unit_identifier = reqStr(body.unit_identifier, "unit_identifier", errors).toUpperCase();
  const title = reqStr(body.title, "title", errors);
  const make = reqStr(body.make, "make", errors);
  const model = reqStr(body.model, "model", errors);

  const category = typeof body.category === "string" ? body.category.trim() : "";
  if (!VALID_CATEGORIES.has(category)) {
    errors.push("Invalid vehicle category.");
  }

  const transmission = typeof body.transmission === "string" ? body.transmission.trim() : "";
  if (!VALID_TRANSMISSIONS.has(transmission)) {
    errors.push("transmission must be manual or automatic.");
  }

  const fuel_type = typeof body.fuel_type === "string" ? body.fuel_type.trim() : "";
  if (!VALID_FUELS.has(fuel_type)) {
    errors.push("Invalid fuel_type.");
  }

  const year = Number(body.year);
  if (!Number.isInteger(year) || year < 1950 || year > 2100) {
    errors.push("year must be an integer between 1950 and 2100.");
  }

  const seating_capacity = Number(body.seating_capacity);
  if (!Number.isInteger(seating_capacity) || seating_capacity < 1 || seating_capacity > 60) {
    errors.push("seating_capacity must be an integer between 1 and 60.");
  }

  const daily_rate = Number(body.daily_rate);
  if (!Number.isFinite(daily_rate) || daily_rate <= 0) {
    errors.push("daily_rate must be greater than 0.");
  }

  let hourly_rate: number | null = null;
  if (body.hourly_rate !== undefined && body.hourly_rate !== null && body.hourly_rate !== "") {
    const parsedHourly = Number(body.hourly_rate);
    if (!Number.isFinite(parsedHourly) || parsedHourly < 0) {
      errors.push("hourly_rate must be 0 or greater.");
    } else {
      hourly_rate = Number(parsedHourly.toFixed(2));
    }
  }

  const securityDepositRaw =
    body.security_deposit !== undefined && body.security_deposit !== null && body.security_deposit !== ""
      ? Number(body.security_deposit)
      : 0;
  if (!Number.isFinite(securityDepositRaw) || securityDepositRaw < 0) {
    errors.push("security_deposit must be 0 or greater.");
  }

  const maintenance_status: MaintenanceStatus =
    body.maintenance_status === "in_maintenance" ? "in_maintenance" : "operational";

  const is_active =
    maintenance_status === "in_maintenance"
      ? false
      : typeof body.is_active === "boolean"
        ? body.is_active
        : true;

  const rawSpecs =
    body.specs && typeof body.specs === "object" && !Array.isArray(body.specs)
      ? (body.specs as Record<string, unknown>)
      : {};

  const specs: Record<string, unknown> = {
    ...rawSpecs,
    security_deposit: Number(securityDepositRaw.toFixed(2)),
    maintenance_status,
  };

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      shop_id,
      unit_identifier,
      title,
      category: category as VehicleCategory,
      make,
      model,
      year,
      transmission: transmission as "manual" | "automatic",
      fuel_type: fuel_type as ValidatedVehicleInput["fuel_type"],
      seating_capacity,
      hourly_rate,
      daily_rate: Number(daily_rate.toFixed(2)),
      currency:
        typeof body.currency === "string" && body.currency.trim()
          ? body.currency.trim().toUpperCase()
          : "INR",
      is_active,
      specs,
    },
  };
}
