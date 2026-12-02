"use client";

import dynamic from "next/dynamic";
import type { MapShopMarker } from "./shop-discovery-map-inner";

const DynamicDiscoveryMap = dynamic(
  () => import("./shop-discovery-map-inner").then((m) => m.ShopDiscoveryMapInner),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] w-full items-center justify-center rounded-xl border border-border bg-surface-muted text-sm text-muted lg:h-[600px]">
        Loading map...
      </div>
    ),
  }
);

export function ShopDiscoveryMap({
  lat,
  lng,
  radiusKm,
  shops,
  onSelectLocation,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  shops: MapShopMarker[];
  onSelectLocation: (lat: number, lng: number) => void;
}) {
  return (
    <DynamicDiscoveryMap
      lat={lat}
      lng={lng}
      radiusKm={radiusKm}
      shops={shops}
      onSelectLocation={onSelectLocation}
    />
  );
}
