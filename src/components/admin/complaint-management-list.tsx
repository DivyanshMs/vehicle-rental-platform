"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import type { ComplaintRow } from "@/types/database";
import type { ComplaintStatus } from "@/types/domain";

export type AdminComplaintItem = ComplaintRow & {
  bookings: { id: string; booking_reference: string } | null;
  filer: { id: string; full_name: string; email: string } | null;
  against_provider: { id: string; business_name: string } | null;
};

export function ComplaintManagementList({
  initialComplaints,
}: {
  initialComplaints: AdminComplaintItem[];
}) {
  const router = useRouter();
  const [complaints, setComplaints] = useState(initialComplaints);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolveTarget, setResolveTarget] = useState<{
    complaint: AdminComplaintItem;
    status: ComplaintStatus;
  } | null>(null);
  const [notes, setNotes] = useState("");

  async function updateComplaint(
    complaint: AdminComplaintItem,
    status: ComplaintStatus,
    resolutionNotes?: string
  ) {
    setError(null);
    setBusyId(complaint.id);
    try {
      const res = await fetch(`/api/admin/complaints/${complaint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, resolution_notes: resolutionNotes }),
      });
      const data = await res.json();
      if (!res.ok || !data.complaint) {
        setError(data.error?.message ?? "Failed to update complaint.");
        return;
      }
      setComplaints((prev) =>
        prev.map((c) =>
          c.id === complaint.id
            ? {
                ...c,
                status: data.complaint.status,
                resolution_notes: data.complaint.resolution_notes,
              }
            : c
        )
      );
      setResolveTarget(null);
      setNotes("");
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

      {complaints.length === 0 ? (
        <EmptyState title="No complaints filed" description="Customer and provider dispute tickets will appear here." />
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => (
            <div key={c.id} className="rounded-lg border border-border bg-surface p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-muted">
                      {c.bookings?.booking_reference ?? c.booking_id}
                    </span>
                    <Badge
                      variant={
                        c.status === "resolved" || c.status === "closed"
                          ? "success"
                          : c.status === "under_review"
                          ? "info"
                          : "warning"
                      }
                    >
                      {c.status.replaceAll("_", " ")}
                    </Badge>
                    <span className="text-xs capitalize text-muted">{c.category}</span>
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-foreground">{c.subject}</h2>
                  <p className="mt-1 text-sm text-muted">{c.description}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {c.status === "open" && (
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={busyId === c.id}
                      onClick={() => updateComplaint(c, "under_review")}
                    >
                      Mark Under Review
                    </Button>
                  )}
                  {c.status !== "resolved" && c.status !== "closed" && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setResolveTarget({ complaint: c, status: "resolved" });
                        setNotes(c.resolution_notes ?? "");
                      }}
                    >
                      Resolve
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted">
                <span>
                  Filed by: {c.filer?.email ?? "User"}
                  {c.against_provider ? ` · Against: ${c.against_provider.business_name}` : ""}
                </span>
                <span className="tabular-nums">{formatDateTime(c.created_at)}</span>
              </div>
              {c.resolution_notes && (
                <p className="rounded-[6px] bg-surface-low p-3 text-xs text-foreground">
                  <strong>Resolution:</strong> {c.resolution_notes}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title={`Resolve complaint`}
        description="Enter resolution notes for the audit record."
      >
        <div className="space-y-4">
          <Input
            label="Resolution notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe the action taken and outcome"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setResolveTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={busyId === resolveTarget?.complaint.id}
              disabled={notes.trim().length === 0}
              onClick={() =>
                resolveTarget &&
                updateComplaint(resolveTarget.complaint, resolveTarget.status, notes)
              }
            >
              Confirm Resolution
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
