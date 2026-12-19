import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoveryView } from "@/components/customer/discovery-view";

export const metadata: Metadata = {
  title: "Explore Nearby Vehicles",
  description:
    "Search live availability for scooters, motorcycles, and cars from verified local rental shops nearby.",
};

export default function SearchPage() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-[-0.3px] text-foreground sm:text-[28px]">
          Explore nearby vehicles
        </h1>
        <p className="text-sm text-muted">
          Live PostGIS availability from verified local rental shops, sorted by distance.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-lg border border-border bg-surface" />
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="h-72 animate-pulse rounded-lg border border-border bg-surface lg:col-span-7" />
              <div className="h-72 animate-pulse rounded-lg border border-border bg-surface lg:col-span-5" />
            </div>
          </div>
        }
      >
        <DiscoveryView />
      </Suspense>
    </section>
  );
}
