import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site";
import { getDefaultPortalForRole, getPortalLabelForRole } from "@/lib/auth/guards";
import { getPageAuthContext } from "@/lib/auth/session";

async function HeroCtas() {
  const ctx = await getPageAuthContext();

  if (!ctx) {
    return (
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/search">
          <Button size="lg">Search Nearby Vehicles</Button>
        </Link>
        <Link href="/dashboard/bookings">
          <Button variant="outline" size="lg">
            Customer Portal
          </Button>
        </Link>
        <Link href="/provider">
          <Button variant="outline" size="lg">
            Provider Portal
          </Button>
        </Link>
      </div>
    );
  }

  const portalHref = getDefaultPortalForRole(ctx.profile.role);
  const portalLabel = getPortalLabelForRole(ctx.profile.role);

  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <Link href="/search">
        <Button size="lg">Search Nearby Vehicles</Button>
      </Link>
      <Link href={portalHref}>
        <Button variant="outline" size="lg">
          Go to {portalLabel}
        </Button>
      </Link>
    </div>
  );
}

export default function HomePage() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <Badge variant="info">Verified Local Fleet</Badge>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Find verified local vehicle rentals near you
        </h1>
        <p className="mt-3 text-base text-muted">
          Discover approved rental shops within {siteConfig.defaultRadiusKm} km (or customize your
          radius), compare individual vehicles, and choose shop pickup or delivery.
        </p>
        <Suspense
          fallback={
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/search">
                <Button size="lg">Search Nearby Vehicles</Button>
              </Link>
            </div>
          }
        >
          <HeroCtas />
        </Suspense>
      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Location-First Discovery</CardTitle>
            <CardDescription>Browser geolocation &amp; manual location selection</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted">
            PostGIS-powered radius search defaulting to {siteConfig.defaultRadiusKm} km filters
            nearby approved shops and real-time vehicle availability.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Physical Unit Inventory</CardTitle>
            <CardDescription>Zero double-booking guarantee</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted">
            Every physical vehicle is tracked individually with atomic reservation locking.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Multi-Provider Shops</CardTitle>
            <CardDescription>Verified providers &amp; shops</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted">
            Providers manage multiple shops and delivery options under strict tenant isolation.
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
