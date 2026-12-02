import { Suspense } from "react";
import { DiscoveryView } from "@/components/customer/discovery-view";

export default function SearchPage() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Discover Nearby Rental Shops
        </h1>
        <p className="text-sm text-muted">
          Search approved local rental shops by geolocation or manual location, sorted by distance.
        </p>
      </div>
      <Suspense fallback={<div className="text-sm text-muted">Loading search...</div>}>
        <DiscoveryView />
      </Suspense>
    </section>
  );
}
