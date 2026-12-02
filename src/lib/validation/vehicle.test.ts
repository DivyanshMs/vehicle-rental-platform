import { describe, expect, it } from "vitest";
import { validateVehiclePayload } from "./vehicle";

describe("validateVehiclePayload", () => {
  const validVehicle = {
    shop_id: "shop-1",
    unit_identifier: "ka-01-ab-1234",
    title: "2024 Honda City",
    category: "car",
    make: "Honda",
    model: "City",
    year: 2024,
    transmission: "automatic",
    fuel_type: "petrol",
    seating_capacity: 5,
    hourly_rate: 250,
    daily_rate: 2200,
    security_deposit: 5000,
    maintenance_status: "operational",
    is_active: true,
    specs: { doors: 4, air_conditioning: true },
  };

  it("validates and normalizes a physical vehicle payload", () => {
    const result = validateVehiclePayload(validVehicle);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.unit_identifier).toBe("KA-01-AB-1234");
      expect(result.data.specs.security_deposit).toBe(5000);
      expect(result.data.specs.maintenance_status).toBe("operational");
      expect(result.data.is_active).toBe(true);
    }
  });

  it("forces is_active = false when maintenance_status is in_maintenance", () => {
    const result = validateVehiclePayload({
      ...validVehicle,
      maintenance_status: "in_maintenance",
      is_active: true,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.is_active).toBe(false);
    }
  });

  it("rejects negative security deposit or zero daily rate", () => {
    const result = validateVehiclePayload({
      ...validVehicle,
      daily_rate: 0,
      security_deposit: -100,
    });
    expect(result.ok).toBe(false);
  });
});
