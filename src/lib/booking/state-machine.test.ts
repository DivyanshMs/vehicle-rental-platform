import { describe, expect, it } from "vitest";
import {
  evaluateCustomerCancellation,
  isTerminalBookingStatus,
  resolveProviderTransition,
} from "./state-machine";

describe("Booking State Machine", () => {
  it("enforces valid provider lifecycle transitions", () => {
    expect(resolveProviderTransition("pending", "confirm")).toEqual({
      ok: true,
      nextStatus: "confirmed",
    });
    expect(resolveProviderTransition("confirmed", "start")).toEqual({
      ok: false,
      message: "Handover OTP verification is required to mark a booking active.",
    });
    expect(resolveProviderTransition("active", "complete")).toEqual({
      ok: true,
      nextStatus: "completed",
    });
  });

  it("blocks invalid or out-of-order transitions", () => {
    expect(resolveProviderTransition("pending", "complete").ok).toBe(false);
    expect(resolveProviderTransition("completed", "cancel").ok).toBe(false);
    expect(isTerminalBookingStatus("cancelled_by_customer")).toBe(true);
    expect(isTerminalBookingStatus("active")).toBe(false);
  });

  it("evaluates customer cancellation policy tiers (>= 24h free, < 24h late)", () => {
    const now = Date.parse("2026-12-10T10:00:00Z");
    expect(evaluateCustomerCancellation("confirmed", "2026-12-12T10:00:00Z", now)).toEqual({
      ok: true,
      nextStatus: "cancelled_by_customer",
      policyTier: "free_cancellation",
    });
    expect(evaluateCustomerCancellation("confirmed", "2026-12-10T20:00:00Z", now)).toEqual({
      ok: true,
      nextStatus: "cancelled_by_customer",
      policyTier: "late_cancellation",
    });
    expect(evaluateCustomerCancellation("active", "2026-12-12T10:00:00Z", now).ok).toBe(false);
  });
});
