"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import type { VehicleRow } from "@/types/database";

export type AdminVehicleItem = VehicleRow & {
  rental_shops: {
    id: string;
    name: string;
    city: string;
    providers: { id: string; business_name: string } | null;
  } | null;
};

export function VehicleModerationList({ initialVehicles }: { initialVehicles: AdminVehicleItem[] }) {
  const router = useRouter();
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [disableTarget, setDisableTarget] = useState<AdminVehicleItem | null>(null);
  const [reason, setReason] = useState("");

  async function moderate(vehicle: AdminVehicleItem, disable: boolean, modReason?: string) {
    setError(null);
    setBusyId(vehicle.id);
    try {
      const res = await fetch(`/api/admin/vehicles/${vehicle.id}/moderate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_moderated_disabled: disable, reason: modReason }),
      });
      const data = await res.json();
      if (!res.ok || !data.vehicle) {
        setError(data.error?.message ?? "Failed to update moderation status.");
        return;
      }
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === vehicle.id ? { ...v, is_moderated_disabled: data.vehicle.is_moderated_disabled } : v
        )
      );
      setDisableTarget(null);
      setReason("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-[6px] bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}

      {vehicles.length === 0 ? (
        <EmptyState title="No vehicles listed" description="Provider vehicles will appear here for moderation." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-low text-xs font-medium text-muted">
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-3 py-3">Shop / Provider</th>
                <th className="px-3 py-3">Daily Rate</th>
                <th className="px-3 py-3">Moderation</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-surface-low/50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{v.title}</p>
                    <p className="text-xs text-muted">
                      {v.unit_identifier} · {v.category}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-xs text-muted">
                    <p className="font-medium text-foreground">{v.rental_shops?.name ?? "Shop"}</p>
                    <p>{v.rental_shops?.providers?.business_name ?? "Provider"}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-medium tabular-nums text-foreground">
                    {formatCurrency(v.daily_rate, v.currency)}
                  </td>
                  <td className="px-3 py-3">
                    {v.is_moderated_disabled ? (
                      <Badge variant="danger">Moderated Disabled</Badge>
                    ) : v.is_active ? (
                      <Badge variant="success">Active</Badge>
                    ) : (
                      <Badge variant="default">Provider Inactive</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {v.is_moderated_disabled ? (
                      <Button
                        variant="outline"
                        size="sm"
                        isLoading={busyId === v.id}
                        onClick={() => moderate(v, false)}
                      >
                        Restore Listing
                      </Button>
                    ) : (
                      <Button
                        variant="danger"
                        size="sm"
                        isLoading={busyId === v.id}
                        onClick={() => {
                          setDisableTarget(v);
                          setReason("");
                        }}
                      >
                        Disable Listing
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={Boolean(disableTarget)}
        onClose={() => setDisableTarget(null)}
        title={`Disable ${disableTarget?.title ?? "vehicle"}`}
        description="Moderated vehicles are hidden from public search and cannot be re-enabled by the provider."
      >
        <div className="space-y-4">
          <Input
            label="Moderation reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Misleading photos or expired registration"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setDisableTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={busyId === disableTarget?.id}
              disabled={reason.trim().length === 0}
              onClick={() => disableTarget && moderate(disableTarget, true, reason)}
            >
              Confirm Disable
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
