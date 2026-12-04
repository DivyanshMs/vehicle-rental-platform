"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import type { PlatformSettingsRow } from "@/types/database";

export function PlatformSettingsForm({ initialSettings }: { initialSettings: PlatformSettingsRow }) {
  const router = useRouter();
  const [radiusKm, setRadiusKm] = useState(String(initialSettings.default_search_radius_km));
  const [holdMinutes, setHoldMinutes] = useState(String(initialSettings.online_hold_minutes));
  const [cancelHours, setCancelHours] = useState(String(initialSettings.free_cancellation_hours));
  const [supportEmail, setSupportEmail] = useState(initialSettings.support_email);
  const [maintenanceMode, setMaintenanceMode] = useState(initialSettings.maintenance_mode);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_search_radius_km: Number(radiusKm),
          online_hold_minutes: Number(holdMinutes),
          free_cancellation_hours: Number(cancelHours),
          maintenance_mode: maintenanceMode,
          support_email: supportEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message ?? "Failed to update settings.");
        return;
      }
      setSuccess("Platform settings saved and recorded in audit logs.");
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-lg border border-border bg-surface p-6"
    >
      {error && (
        <p role="alert" className="rounded-[6px] bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-[6px] bg-success-container p-3 text-sm text-on-success-container">
          {success}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Default search radius (km)"
          type="number"
          min={1}
          max={100}
          value={radiusKm}
          onChange={(e) => setRadiusKm(e.target.value)}
          className="tabular-nums"
        />
        <Input
          label="Online payment hold window (minutes)"
          type="number"
          min={5}
          max={120}
          value={holdMinutes}
          onChange={(e) => setHoldMinutes(e.target.value)}
          className="tabular-nums"
        />
        <Input
          label="Free cancellation notice (hours)"
          type="number"
          min={0}
          max={168}
          value={cancelHours}
          onChange={(e) => setCancelHours(e.target.value)}
          className="tabular-nums"
        />
        <Input
          label="Support contact email"
          type="email"
          value={supportEmail}
          onChange={(e) => setSupportEmail(e.target.value)}
        />
      </div>

      <label className="flex cursor-pointer items-center justify-between rounded-[6px] border border-border bg-background p-4">
        <div>
          <span className="block text-sm font-semibold text-foreground">Maintenance mode</span>
          <span className="text-xs text-muted">
            Flag marketplace maintenance status for operational coordination.
          </span>
        </div>
        <input
          type="checkbox"
          checked={maintenanceMode}
          onChange={(e) => setMaintenanceMode(e.target.checked)}
          className="h-4 w-4 rounded-[4px] border-border text-primary focus:ring-primary"
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <span className="text-xs text-muted tabular-nums">
          Last updated: {formatDateTime(initialSettings.updated_at)}
        </span>
        <Button type="submit" variant="primary" isLoading={isSaving}>
          Save Settings
        </Button>
      </div>
    </form>
  );
}
