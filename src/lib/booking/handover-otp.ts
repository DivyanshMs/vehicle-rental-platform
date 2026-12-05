import { randomInt } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export function generateHandoverOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

/**
 * Ensures a 6-digit handover OTP row exists for a confirmed booking.
 * Uses ignoreDuplicates so existing OTPs are preserved idempotently.
 * Never logs or returns raw OTP digits in audit logs.
 */
export async function ensureBookingHandoverOtp(
  adminClient: SupabaseClient,
  bookingId: string
): Promise<{ ok: boolean; error?: string }> {
  const otpCode = generateHandoverOtpCode();

  const { error } = await adminClient
    .from("booking_handover_otps")
    .upsert(
      {
        booking_id: bookingId,
        otp_code: otpCode,
      },
      {
        onConflict: "booking_id",
        ignoreDuplicates: true,
      }
    );

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
