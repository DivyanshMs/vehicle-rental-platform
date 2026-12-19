"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { RentalShopRow } from "@/types/database";
import type { VerificationStatus } from "@/types/domain";

export type AdminShopItem = RentalShopRow & {
  providers: { business_name: string; verification_status: string } | null;
};

const statusVariantMap = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
} as const;

type FilterTab = "all" | VerificationStatus;

export function ShopVerificationList({ initialShops }: { initialShops: AdminShopItem[] }) {
  const router = useRouter();
  const [shops, setShops] = useState(initialShops);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    shopId: string;
    action: "reject" | "suspend";
    name: string;
  } | null>(null);
  const [reasonText, setReasonText] = useState("");

  const visibleShops =
    filter === "all" ? shops : shops.filter((s) => s.verification_status === filter);

  async function runAction(
    shopId: string,
    action: "approve" | "reject" | "suspend",
    rejectionReason?: string
  ) {
    setError(null);
    setBusyId(shopId);
    try {
      const res = await fetch(`/api/admin/shops/${shopId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, rejection_reason: rejectionReason }),
      });

      const data = (await res.json()) as {
        shop?: RentalShopRow;
        error?: { message?: string };
      };

      if (!res.ok || !data.shop) {
        setError(data.error?.message ?? "Failed to update shop.");
        return;
      }

      setShops((prev) =>
        prev.map((s) => (s.id === shopId ? { ...s, ...data.shop! } : s))
      );
      setReasonModal(null);
      setReasonText("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["all", "pending", "approved", "rejected", "suspended"] as const).map((tab) => (
          <Button
            key={tab}
            variant={filter === tab ? "primary" : "outline"}
            size="sm"
            onClick={() => setFilter(tab)}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </Button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}

      {visibleShops.length === 0 ? (
        <EmptyState
          title="No rental shops"
          description="No shops match the selected verification status."
        />
      ) : (
        <div className="space-y-4">
          {visibleShops.map((shop) => (
            <Card key={shop.id}>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle>{shop.name}</CardTitle>
                  <CardDescription>
                    Provider: {shop.providers?.business_name ?? shop.provider_id} · {shop.address_line},{" "}
                    {shop.city}, {shop.state}
                  </CardDescription>
                </div>
                <Badge variant={statusVariantMap[shop.verification_status]}>
                  {shop.verification_status.toUpperCase()}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted">
                <div className="flex flex-wrap gap-3 text-xs">
                  <span className="font-mono">
                    Coords: {shop.latitude.toFixed(5)}, {shop.longitude.toFixed(5)}
                  </span>
                  <span>
                    Delivery:{" "}
                    {shop.delivery_enabled
                      ? `Enabled (${shop.delivery_radius_km ?? "any"} km · ₹${shop.delivery_fee})`
                      : "Disabled"}
                  </span>
                </div>

                {shop.rejection_reason && (
                  <p className="rounded-md bg-danger-container p-2 text-xs text-on-danger-container">
                    Reason: {shop.rejection_reason}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  {shop.verification_status !== "approved" && (
                    <Button
                      size="sm"
                      isLoading={busyId === shop.id}
                      onClick={() => runAction(shop.id, "approve")}
                    >
                      Approve Shop
                    </Button>
                  )}
                  {shop.verification_status === "pending" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setReasonModal({ shopId: shop.id, action: "reject", name: shop.name })
                      }
                    >
                      Reject
                    </Button>
                  )}
                  {shop.verification_status === "approved" && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() =>
                        setReasonModal({ shopId: shop.id, action: "suspend", name: shop.name })
                      }
                    >
                      Suspend
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(reasonModal)}
        onClose={() => {
          setReasonModal(null);
          setReasonText("");
        }}
        title={
          reasonModal?.action === "reject"
            ? `Reject ${reasonModal.name}`
            : `Suspend ${reasonModal?.name ?? "Shop"}`
        }
        description="Provide a clear reason for the audit log."
      >
        <div className="space-y-4">
          <Input
            label="Reason"
            required
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setReasonModal(null);
                setReasonText("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!reasonText.trim() || !reasonModal}
              isLoading={busyId === reasonModal?.shopId}
              onClick={() => {
                if (reasonModal) {
                  runAction(reasonModal.shopId, reasonModal.action, reasonText);
                }
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
