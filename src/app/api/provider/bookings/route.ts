import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { fetchProviderBookings } from "@/lib/booking/provider-bookings";

/**
 * GET /api/provider/bookings?status=...&shop_id=...
 * Lists bookings for all rental shops owned by the authenticated provider.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("provider_portal");
  if (!auth.ok) return auth.response;
  if (!auth.ctx.provider) {
    return NextResponse.json({ bookings: [] });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const shopId = searchParams.get("shop_id");

  const { bookings, error } = await fetchProviderBookings(auth.ctx.provider.id, {
    status,
    shopId,
    includePayments: true,
  });

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error } }, { status: 400 });
  }

  return NextResponse.json({ bookings });
}
