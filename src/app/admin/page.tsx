import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function AdminOverviewPage() {
  await requireAdminPage("/admin");
  const adminClient = createSupabaseAdminClient();

  const [{ count: pendingProviders }, { count: approvedProviders }, { count: pendingShops }, { count: approvedShops }] =
    await Promise.all([
      adminClient
        .from("providers")
        .select("*", { count: "exact", head: true })
        .eq("verification_status", "pending"),
      adminClient
        .from("providers")
        .select("*", { count: "exact", head: true })
        .eq("verification_status", "approved"),
      adminClient
        .from("rental_shops")
        .select("*", { count: "exact", head: true })
        .eq("verification_status", "pending"),
      adminClient
        .from("rental_shops")
        .select("*", { count: "exact", head: true })
        .eq("verification_status", "approved"),
    ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Admin Console</h1>
        <p className="text-sm text-muted">
          Verify providers and shops, moderate listings, and oversee bookings and complaints.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Provider Applications</CardTitle>
            <CardDescription>Verification queue</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-sm text-muted">
              <span className="text-2xl font-bold text-foreground">{pendingProviders ?? 0}</span>{" "}
              pending · {approvedProviders ?? 0} approved
            </div>
            <Link href="/admin/providers">
              <Button size="sm">Review Providers</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rental Shops</CardTitle>
            <CardDescription>Location &amp; profile verification</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-sm text-muted">
              <span className="text-2xl font-bold text-foreground">{pendingShops ?? 0}</span>{" "}
              pending · {approvedShops ?? 0} approved
            </div>
            <Link href="/admin/shops">
              <Button size="sm">Review Shops</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
