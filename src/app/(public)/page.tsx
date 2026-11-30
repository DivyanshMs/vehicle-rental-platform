import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site";

export default function HomePage() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <Badge variant="info">Phase 1 Foundation</Badge>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Find verified local vehicle rentals near you
        </h1>
        <p className="mt-3 text-base text-muted">
          Discover approved rental shops within {siteConfig.defaultRadiusKm} km (or customize your
          radius), compare individual vehicles, and choose shop pickup or delivery.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard/bookings">
            <Button size="lg">Customer Portal</Button>
          </Link>
          <Link href="/provider">
            <Button variant="outline" size="lg">
              Provider Portal
            </Button>
          </Link>
          <Link href="/admin">
            <Button variant="ghost" size="lg">
              Admin Console
            </Button>
          </Link>
        </div>
      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Location-First Discovery</CardTitle>
            <CardDescription>Browser geolocation &amp; manual location selection</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted">
            PostGIS-powered radius search defaulting to {siteConfig.defaultRadiusKm} km will be
            connected in Phase 4.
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
