import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BookingCheckoutClient } from "@/components/customer/booking-checkout-client";
import { EmptyState } from "@/components/shared/empty-state";
import { requireCustomerPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { RentalShopRow, VehicleImageRow, VehicleRow } from "@/types/database";

export const instant = false;

export default async function BookingCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ vehicleId: string }>;
  searchParams: Promise<{
    start?: string;
    end?: string;
    fulfillment?: string;
    address?: string;
  }>;
}) {
  await connection();
  const { vehicleId } = await params;
  const query = await searchParams;

  const returnPath = `/vehicles/${vehicleId}/checkout${
    query.start && query.end
      ? `?start=${encodeURIComponent(query.start)}&end=${encodeURIComponent(query.end)}${
          query.fulfillment ? `&fulfillment=${encodeURIComponent(query.fulfillment)}` : ""
        }${query.address ? `&address=${encodeURIComponent(query.address)}` : ""}`
      : ""
  }`;
  await requireCustomerPage(returnPath);

  const supabase = createSupabaseAdminClient();
  const { data: vehicle } = await supabase
    .from("vehicles")
    .select(
      "*, vehicle_images(*), rental_shops!inner(id, name, address_line, city, state, postal_code, phone, delivery_enabled, delivery_fee, delivery_radius_km, verification_status, is_active, providers!inner(verification_status, is_suspended))"
    )
    .eq("id", vehicleId)
    .eq("is_active", true)
    .eq("is_moderated_disabled", false)
    .eq("rental_shops.verification_status", "approved")
    .eq("rental_shops.is_active", true)
    .eq("rental_shops.providers.verification_status", "approved")
    .eq("rental_shops.providers.is_suspended", false)
    .maybeSingle<
      VehicleRow & {
        vehicle_images: VehicleImageRow[];
        rental_shops: RentalShopRow;
      }
    >();

  if (!vehicle) {
    notFound();
  }

  const startDate = query.start ? new Date(query.start) : null;
  const endDate = query.end ? new Date(query.end) : null;
  const hasValidWindow =
    startDate &&
    endDate &&
    !Number.isNaN(startDate.getTime()) &&
    !Number.isNaN(endDate.getTime()) &&
    endDate.getTime() > startDate.getTime();

  if (!hasValidWindow) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <EmptyState
          title="Select rental dates first"
          description="Choose your pickup and return window on the vehicle page to review pricing and confirm your booking."
          action={
            <Link
              href={`/vehicles/${vehicle.id}`}
              className="inline-flex h-10 items-center justify-center rounded-[6px] bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[background-color,border-color,color,filter] duration-[120ms] ease-out hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Back to {vehicle.title}
            </Link>
          }
        />
      </section>
    );
  }

  const images = [...(vehicle.vehicle_images ?? [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order
  );
  const primaryImageUrl = images[0]?.public_url ?? null;

  return (
    <BookingCheckoutClient
      vehicle={{
        id: vehicle.id,
        title: vehicle.title,
        category: vehicle.category,
        daily_rate: vehicle.daily_rate,
        currency: vehicle.currency,
        primary_image_url: primaryImageUrl,
      }}
      shop={{
        id: vehicle.rental_shops.id,
        name: vehicle.rental_shops.name,
        address_line: vehicle.rental_shops.address_line,
        city: vehicle.rental_shops.city,
        state: vehicle.rental_shops.state,
        postal_code: vehicle.rental_shops.postal_code,
        phone: vehicle.rental_shops.phone,
        delivery_enabled: vehicle.rental_shops.delivery_enabled,
        delivery_fee: vehicle.rental_shops.delivery_fee,
        delivery_radius_km: vehicle.rental_shops.delivery_radius_km,
      }}
      startTimeIso={startDate.toISOString()}
      endTimeIso={endDate.toISOString()}
      initialFulfillment={query.fulfillment === "delivery" ? "delivery" : "pickup"}
      initialDeliveryAddress={query.address ?? ""}
    />
  );
}
