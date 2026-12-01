import { describe, expect, it } from "vitest";
import { DEFAULT_OPERATING_HOURS, validateShopPayload } from "./shop";

describe("validateShopPayload", () => {
  const validPayload = {
    name: "Downtown Hub",
    phone: "9876543210",
    address_line: "123 MG Road",
    city: "Bengaluru",
    state: "Karnataka",
    postal_code: "560001",
    country: "India",
    latitude: 12.9716,
    longitude: 77.5946,
    operating_hours: DEFAULT_OPERATING_HOURS,
    delivery_enabled: true,
    delivery_radius_km: 15,
    delivery_fee: 99,
  };

  it("accepts a valid shop payload", () => {
    const result = validateShopPayload(validPayload);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.name).toBe("Downtown Hub");
      expect(result.data.delivery_radius_km).toBe(15);
      expect(result.data.delivery_fee).toBe(99);
    }
  });

  it("rejects out-of-range coordinates", () => {
    const result = validateShopPayload({ ...validPayload, latitude: 120, longitude: -200 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes("latitude"))).toBe(true);
      expect(result.errors.some((e) => e.includes("longitude"))).toBe(true);
    }
  });

  it("rejects closing time before opening time", () => {
    const result = validateShopPayload({
      ...validPayload,
      operating_hours: {
        ...DEFAULT_OPERATING_HOURS,
        mon: { open: "18:00", close: "09:00", closed: false },
      },
    });
    expect(result.ok).toBe(false);
  });

  it("clears delivery radius and fee when delivery is disabled", () => {
    const result = validateShopPayload({
      ...validPayload,
      delivery_enabled: false,
      delivery_radius_km: 25,
      delivery_fee: 150,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.delivery_radius_km).toBeNull();
      expect(result.data.delivery_fee).toBe(0);
    }
  });
});
