"use client";

import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const DynamicLeafletMap = dynamic(
  () => import("./location-pin-picker-inner").then((mod) => mod.LocationPinPickerInner),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center rounded-lg border border-border bg-surface-muted text-xs text-muted">
        Loading interactive map...
      </div>
    ),
  }
);

export interface LocationPinPickerProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
}

/**
 * Combines Leaflet click-to-pin map selection, browser geolocation, and manual lat/lng inputs.
 */
export function LocationPinPicker({ latitude, longitude, onChange }: LocationPinPickerProps) {
  function handleUseCurrentLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((position) => {
      onChange(
        Number(position.coords.latitude.toFixed(6)),
        Number(position.coords.longitude.toFixed(6))
      );
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">
          Shop Coordinates (Click map to set exact pin)
        </p>
        <Button type="button" variant="outline" size="sm" onClick={handleUseCurrentLocation}>
          Use Current Location
        </Button>
      </div>

      <DynamicLeafletMap latitude={latitude} longitude={longitude} onChange={onChange} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Latitude"
          type="number"
          step="any"
          min={-90}
          max={90}
          required
          value={latitude}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (Number.isFinite(val)) onChange(val, longitude);
          }}
        />
        <Input
          label="Longitude"
          type="number"
          step="any"
          min={-180}
          max={180}
          required
          value={longitude}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (Number.isFinite(val)) onChange(latitude, val);
          }}
        />
      </div>
    </div>
  );
}
