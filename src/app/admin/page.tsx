import { SuperAdminDashboard } from "@/components/admin/super-admin-dashboard";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

function getWindowCutoffs() {
  const now = Date.now();
  return {
    thirtyDaysAgoIso: new Date(now - 30 * 86_400_000).toISOString(),
    ninetyDaysAgoIso: new Date(now - 90 * 86_400_000).toISOString(),
  };
}

export default async function AdminOverviewPage() {
  await requireAdminPage("/admin");
  const adminClient = createSupabaseAdminClient();

  const { thirtyDaysAgoIso, ninetyDaysAgoIso } = getWindowCutoffs();

  const [
    { count: totalProviders },
    { count: recentProviders30d },
    { count: pendingProviders },
    { count: totalShops },
    { count: activeShops },
    { count: pendingShops },
    { count: totalVehicles },
    { count: moderatedVehicles },
    { count: totalBookings },
    { count: recentBookings30d },
    { count: activeCustomers },
    { count: openComplaints },
    { count: suspendedUsers },
    { data: bookingStatsRows },
    { data: vehicleCategoryRows },
    { data: providerRows },
    { data: vehicleRows },
    { data: bookingRows },
    { data: auditRows },
  ] = await Promise.all([
    adminClient.from("providers").select("*", { count: "exact", head: true }),
    adminClient
      .from("providers")
      .select("*", { count: "exact", head: true })
      .gte("created_at", thirtyDaysAgoIso),
    adminClient
      .from("providers")
      .select("*", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    adminClient.from("rental_shops").select("*", { count: "exact", head: true }),
    adminClient
      .from("rental_shops")
      .select("*", { count: "exact", head: true })
      .eq("verification_status", "approved")
      .eq("is_active", true),
    adminClient
      .from("rental_shops")
      .select("*", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    adminClient.from("vehicles").select("*", { count: "exact", head: true }),
    adminClient
      .from("vehicles")
      .select("*", { count: "exact", head: true })
      .eq("is_moderated_disabled", true),
    adminClient.from("bookings").select("*", { count: "exact", head: true }),
    adminClient
      .from("bookings")
      .select("*", { count: "exact", head: true })
      .gte("created_at", thirtyDaysAgoIso),
    adminClient
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "customer")
      .eq("is_suspended", false),
    adminClient
      .from("complaints")
      .select("*", { count: "exact", head: true })
      .in("status", ["open", "under_review"]),
    adminClient
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("is_suspended", true),
    adminClient
      .from("bookings")
      .select("created_at, status")
      .gte("created_at", ninetyDaysAgoIso)
      .order("created_at", { ascending: true })
      .limit(1000)
      .returns<Array<{ created_at: string; status: string }>>(),
    adminClient
      .from("vehicles")
      .select("category")
      .limit(1000)
      .returns<Array<{ category: string }>>(),
    adminClient
      .from("providers")
      .select(
        "id, business_name, business_email, verification_status, created_at, profiles!providers_user_id_fkey(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<
        Array<{
          id: string;
          business_name: string;
          business_email: string;
          verification_status: string;
          created_at: string;
          profiles: { full_name: string } | { full_name: string }[] | null;
        }>
      >(),
    adminClient
      .from("vehicles")
      .select(
        "id, title, unit_identifier, is_active, is_moderated_disabled, created_at, rental_shops(name), vehicle_images(public_url, is_primary)"
      )
      .order("is_moderated_disabled", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<
        Array<{
          id: string;
          title: string;
          unit_identifier: string;
          is_active: boolean;
          is_moderated_disabled: boolean;
          created_at: string;
          rental_shops: { name: string } | { name: string }[] | null;
          vehicle_images: Array<{ public_url: string; is_primary: boolean | null }> | null;
        }>
      >(),
    adminClient
      .from("bookings")
      .select(
        "id, booking_reference, start_time, end_time, status, profiles!bookings_customer_id_fkey(full_name, email), vehicles(title), rental_shops(name)"
      )
      .order("created_at", { ascending: false })
      .limit(25)
      .returns<
        Array<{
          id: string;
          booking_reference: string;
          start_time: string;
          end_time: string;
          status: string;
          profiles: { full_name: string; email: string } | { full_name: string; email: string }[] | null;
          vehicles: { title: string } | { title: string }[] | null;
          rental_shops: { name: string } | { name: string }[] | null;
        }>
      >(),
    adminClient
      .from("audit_logs")
      .select("id, action, entity_type, entity_id, created_at, profiles!audit_logs_actor_id_fkey(full_name, email)")
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<
        Array<{
          id: string;
          action: string;
          entity_type: string;
          entity_id: string;
          created_at: string;
          profiles: { full_name: string; email: string } | { full_name: string; email: string }[] | null;
        }>
      >(),
  ]);

  const categoryCounts = new Map<string, number>();
  for (const v of vehicleCategoryRows ?? []) {
    const key = v.category || "other";
    categoryCounts.set(key, (categoryCounts.get(key) ?? 0) + 1);
  }
  const fleetByCategory = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const pickOne = <T,>(val: T | T[] | null | undefined): T | null =>
    !val ? null : Array.isArray(val) ? (val[0] ?? null) : val;

  return (
    <SuperAdminDashboard
      kpis={{
        totalProviders: totalProviders ?? 0,
        recentProviders30d: recentProviders30d ?? 0,
        pendingProviders: pendingProviders ?? 0,
        totalShops: totalShops ?? 0,
        activeShops: activeShops ?? 0,
        pendingShops: pendingShops ?? 0,
        totalVehicles: totalVehicles ?? 0,
        moderatedVehicles: moderatedVehicles ?? 0,
        totalBookings: totalBookings ?? 0,
        recentBookings30d: recentBookings30d ?? 0,
        activeCustomers: activeCustomers ?? 0,
        openComplaints: openComplaints ?? 0,
        suspendedUsers: suspendedUsers ?? 0,
      }}
      bookingTimestamps={bookingStatsRows ?? []}
      fleetByCategory={fleetByCategory}
      providerQueue={(providerRows ?? []).map((p) => ({
        id: p.id,
        business_name: p.business_name,
        business_email: p.business_email,
        verification_status: p.verification_status,
        created_at: p.created_at,
        applicant_name: pickOne(p.profiles)?.full_name || "Applicant",
      }))}
      vehicleQueue={(vehicleRows ?? []).map((v) => {
        const imgs = v.vehicle_images ?? [];
        const primary = imgs.find((i) => i.is_primary) ?? imgs[0];
        return {
          id: v.id,
          title: v.title,
          unit_identifier: v.unit_identifier,
          shop_name: pickOne(v.rental_shops)?.name ?? "Shop",
          is_active: v.is_active,
          is_moderated_disabled: v.is_moderated_disabled,
          created_at: v.created_at,
          thumbnail_url: primary?.public_url ?? null,
        };
      })}
      recentBookings={(bookingRows ?? []).map((b) => {
        const cust = pickOne(b.profiles);
        return {
          id: b.id,
          booking_reference: b.booking_reference,
          customer_name: cust?.full_name || cust?.email || "Customer",
          customer_email: cust?.email || "",
          vehicle_title: pickOne(b.vehicles)?.title ?? "Vehicle",
          shop_name: pickOne(b.rental_shops)?.name ?? "Shop",
          start_time: b.start_time,
          end_time: b.end_time,
          status: b.status,
        };
      })}
      recentActivity={(auditRows ?? []).map((a) => {
        const actor = pickOne(a.profiles);
        return {
          id: a.id,
          action: a.action,
          entity_type: a.entity_type,
          entity_id: a.entity_id,
          actor_name: actor?.full_name || actor?.email || "Admin",
          created_at: a.created_at,
        };
      })}
    />
  );
}
