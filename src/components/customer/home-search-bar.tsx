"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

const CITY_OPTIONS = [
  { label: "Bengaluru (MG Road)", lat: 12.9716, lng: 77.5946 },
  { label: "Dehradun (Clock Tower)", lat: 30.3165, lng: 78.0322 },
  { label: "Mumbai (Bandra)", lat: 19.0596, lng: 72.8295 },
  { label: "Delhi (Connaught Place)", lat: 28.6315, lng: 77.2167 },
  { label: "Hyderabad (HITEC City)", lat: 17.4435, lng: 78.3772 },
  { label: "Pune (Koregaon Park)", lat: 18.5362, lng: 73.894 },
];

export function HomeSearchBar() {
  const router = useRouter();
  const [selectedCityIdx, setSelectedCityIdx] = useState(0);
  const [customCoords, setCustomCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoLabel, setGeoLabel] = useState<string | null>(null);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  function handleUseCurrentLocation() {
    setError(null);
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser. Please pick a city.");
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGeoLabel("Current GPS location");
        setIsLocating(false);
      },
      () => {
        setError("Location permission denied. Select a city from the list.");
        setIsLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if ((startTime && !endTime) || (!startTime && endTime)) {
      setError("Select both start and end date/time, or leave both blank.");
      return;
    }

    if (startTime && endTime) {
      const startMs = Date.parse(startTime);
      const endMs = Date.parse(endTime);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        setError("End date/time must be strictly after start date/time.");
        return;
      }
    }

    const coords = customCoords ?? CITY_OPTIONS[selectedCityIdx];
    const params = new URLSearchParams({
      lat: String(coords.lat),
      lng: String(coords.lng),
      radius_km: String(siteConfig.defaultRadiusKm),
    });

    if (startTime && endTime) {
      params.set("start_time", new Date(startTime).toISOString());
      params.set("end_time", new Date(endTime).toISOString());
    }

    router.push(`/search?${params.toString()}`);
  }

  return (
    <div className="space-y-2">
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 items-stretch gap-2 rounded-lg border border-border bg-background p-2 lg:grid-cols-12"
      >
        <div className="flex items-center gap-2.5 rounded-[6px] border border-border bg-surface px-3.5 py-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 lg:col-span-5">
          <svg
            className="h-5 w-5 shrink-0 text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 21s-6-5.686-6-10a6 6 0 1112 0c0 4.314-6 10-6 10z"
            />
            <circle cx="12" cy="11" r="2.25" />
          </svg>
          <div className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-muted">Pickup or delivery location</span>
            {geoLabel ? (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-foreground">{geoLabel}</span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomCoords(null);
                    setGeoLabel(null);
                  }}
                  className="text-xs font-medium text-muted underline hover:text-foreground"
                >
                  Change
                </button>
              </div>
            ) : (
              <select
                aria-label="Select city"
                value={selectedCityIdx}
                onChange={(e) => {
                  setSelectedCityIdx(Number(e.target.value));
                  setCustomCoords(null);
                }}
                className="w-full border-0 bg-transparent p-0 text-sm font-medium text-foreground focus:outline-none"
              >
                {CITY_OPTIONS.map((city, idx) => (
                  <option key={city.label} value={idx}>
                    {city.label}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isLocating}
            title="Use current location"
            className="shrink-0 rounded-[4px] border border-border bg-surface-low px-2 py-1 text-xs font-medium text-foreground transition-colors duration-[120ms] hover:border-primary disabled:opacity-50"
          >
            {isLocating ? "Locating..." : "Near me"}
          </button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-[6px] border border-border bg-surface px-3.5 py-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 lg:col-span-2">
          <div className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-muted">Start date</span>
            <input
              type="datetime-local"
              aria-label="Start date and time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full border-0 bg-transparent p-0 text-xs tabular-nums text-foreground focus:outline-none"
            />
          </div>
        </label>

        <label className="flex cursor-pointer items-center gap-2 rounded-[6px] border border-border bg-surface px-3.5 py-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 lg:col-span-2">
          <div className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-muted">End date</span>
            <input
              type="datetime-local"
              aria-label="End date and time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full border-0 bg-transparent p-0 text-xs tabular-nums text-foreground focus:outline-none"
            />
          </div>
        </label>

        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="h-auto min-h-11 w-full lg:col-span-3"
        >
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <span>Search vehicles</span>
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
