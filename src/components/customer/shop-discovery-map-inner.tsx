"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

export interface MapShopMarker {
  shop_id: string;
  shop_name: string;
  city: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  available_vehicle_count: number;
}

export interface ShopDiscoveryMapInnerProps {
  lat: number;
  lng: number;
  radiusKm: number;
  shops: MapShopMarker[];
  onSelectLocation: (lat: number, lng: number) => void;
}

/**
 * Interactive Leaflet map rendering search center, radius circle, and nearby shop markers.
 */
export function ShopDiscoveryMapInner({
  lat,
  lng,
  radiusKm,
  shops,
  onSelectLocation,
}: ShopDiscoveryMapInnerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([lat, lng], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      onSelectLocation(
        Number(event.latlng.lat.toFixed(6)),
        Number(event.latlng.lng.toFixed(6))
      );
    });

    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    // Search center marker
    L.circleMarker([lat, lng], {
      radius: 8,
      color: "#1e3a8a",
      weight: 3,
      fillColor: "#3b82f6",
      fillOpacity: 0.9,
    })
      .bindPopup("Search Center")
      .addTo(layerGroup);

    // Search radius circle
    L.circle([lat, lng], {
      radius: radiusKm * 1000,
      color: "#2563eb",
      weight: 1.5,
      fillColor: "#3b82f6",
      fillOpacity: 0.08,
    }).addTo(layerGroup);

    // Approved nearby shop markers
    for (const shop of shops) {
      L.circleMarker([shop.latitude, shop.longitude], {
        radius: 9,
        color: "#065f46",
        weight: 2,
        fillColor: "#10b981",
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<strong>${shop.shop_name}</strong><br/>${shop.distance_km.toFixed(1)} km away · ${shop.available_vehicle_count} vehicle(s)<br/><a href="/shops/${shop.shop_id}" style="color:#1d4ed8;text-decoration:underline;">View Shop</a>`
        )
        .addTo(layerGroup);
    }

    map.setView([lat, lng], radiusKm <= 10 ? 12 : radiusKm <= 25 ? 11 : 10);
  }, [lat, lng, radiusKm, shops]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full rounded-xl border border-border lg:h-[600px] z-0"
      aria-label="Nearby rental shops map"
    />
  );
}
