import { describe, expect, it } from "vitest";
import { cn } from "./cn";
import { formatCurrency, formatDateTime, formatDistanceKm } from "./format";

describe("cn", () => {
  it("joins truthy class names and ignores falsy values", () => {
    expect(cn("px-4", false, null, undefined, "py-2")).toBe("px-4 py-2");
  });
});

describe("formatDistanceKm", () => {
  it("formats sub-kilometer distances in meters", () => {
    expect(formatDistanceKm(0.45)).toBe("450 m away");
  });

  it("formats distances >= 1 km with one decimal place", () => {
    expect(formatDistanceKm(10)).toBe("10.0 km away");
  });
});

describe("formatCurrency", () => {
  it("formats INR amounts", () => {
    expect(formatCurrency(1500, "INR")).toContain("1,500");
  });
});

describe("formatDateTime", () => {
  it("formats ISO timestamps deterministically in IST", () => {
    expect(formatDateTime("2026-12-03T10:00:00.000Z")).toContain("IST");
    expect(formatDateTime("invalid-date")).toBe("invalid-date");
  });
});
