import { describe, expect, it } from "vitest";
import { validateSearchQuery } from "./search";

describe("validateSearchQuery", () => {
  it("defaults radius_km to 10 km when omitted", () => {
    const params = new URLSearchParams({ lat: "12.9716", lng: "77.5946" });
    const res = validateSearchQuery(params);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.radius_km).toBe(10);
    }
  });

  it("rejects invalid coordinates", () => {
    const res = validateSearchQuery(new URLSearchParams({ lat: "120", lng: "77.5" }));
    expect(res.ok).toBe(false);
  });

  it("rejects incomplete date windows", () => {
    const res = validateSearchQuery(
      new URLSearchParams({ lat: "12.97", lng: "77.59", start_time: "2026-12-10T10:00:00Z" })
    );
    expect(res.ok).toBe(false);
  });

  it("accepts configurable radius and price filters", () => {
    const res = validateSearchQuery(
      new URLSearchParams({
        lat: "12.97",
        lng: "77.59",
        radius_km: "25",
        category: "suv",
        min_price: "1000",
        max_price: "5000",
      })
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.radius_km).toBe(25);
      expect(res.data.category).toBe("suv");
      expect(res.data.min_price).toBe(1000);
      expect(res.data.max_price).toBe(5000);
    }
  });
});
