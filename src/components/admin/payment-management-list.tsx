"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { PaymentRow } from "@/types/database";

export type AdminPaymentItem = PaymentRow & {
  bookings: { id: string; booking_reference: string; status: string } | null;
  profiles: { id: string; full_name: string; email: string } | null;
  providers: { id: string; business_name: string } | null;
};

export function PaymentManagementList({ initialPayments }: { initialPayments: AdminPaymentItem[] }) {
  const router = useRouter();
  const [payments, setPayments] = useState(initialPayments);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<AdminPaymentItem | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");

  async function handleReconcile(payment: AdminPaymentItem) {
    setError(null);
    setMessage(null);
    setBusyId(payment.id);
    try {
      const res = await fetch(`/api/admin/payments/${payment.id}/reconcile`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message ?? "Reconciliation failed.");
        return;
      }
      setMessage(data.message ?? `Reconciled payment for ${payment.bookings?.booking_reference ?? payment.id}.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRefund() {
    if (!refundTarget) return;
    setError(null);
    setMessage(null);
    setBusyId(refundTarget.id);
    try {
      const res = await fetch(`/api/admin/payments/${refundTarget.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          refund_amount: Number(refundAmount),
          reason: refundReason,
          trigger_gateway: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.payment) {
        setError(data.error?.message ?? "Refund failed.");
        return;
      }
      setPayments((prev) =>
        prev.map((p) =>
          p.id === refundTarget.id
            ? {
                ...p,
                status: data.payment.status,
                refunded_amount: data.payment.refunded_amount,
              }
            : p
        )
      );
      setMessage(`Refund recorded (${formatCurrency(Number(refundAmount), refundTarget.currency)}).`);
      setRefundTarget(null);
      setRefundAmount("");
      setRefundReason("");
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
      {message && (
        <p role="status" className="rounded-[6px] bg-success-container p-3 text-sm text-on-success-container">
          {message}
        </p>
      )}

      {payments.length === 0 ? (
        <EmptyState title="No payment records" description="Booking payment transactions will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-low text-xs font-medium text-muted">
                <th className="px-4 py-3">Booking</th>
                <th className="px-3 py-3">Customer / Provider</th>
                <th className="px-3 py-3">Amount / Refunded</th>
                <th className="px-3 py-3">Method / Gateway</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((p) => {
                const refundable =
                  (p.status === "paid" || p.status === "partially_refunded") &&
                  Number(p.amount) > Number(p.refunded_amount);
                return (
                  <tr key={p.id} className="hover:bg-surface-low/50">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold tabular-slashed text-foreground">
                        {p.bookings?.booking_reference ?? p.booking_id}
                      </p>
                      <p className="text-xs text-muted tabular-nums">{formatDateTime(p.created_at)}</p>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <p className="font-medium text-foreground">{p.profiles?.email ?? "Customer"}</p>
                      <p className="text-muted">{p.providers?.business_name ?? "Provider"}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums">
                      <p className="font-semibold text-foreground">
                        {formatCurrency(p.amount, p.currency)}
                      </p>
                      {Number(p.refunded_amount) > 0 && (
                        <p className="text-danger">
                          Refunded: {formatCurrency(p.refunded_amount, p.currency)}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      <p className="capitalize">{p.payment_method.replaceAll("_", " ")}</p>
                      {p.gateway_order_id && (
                        <p className="font-mono text-xs tabular-slashed">{p.gateway_order_id}</p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <Badge
                        variant={
                          p.status === "paid"
                            ? "success"
                            : p.status === "failed"
                            ? "danger"
                            : p.status === "refunded" || p.status === "partially_refunded"
                            ? "warning"
                            : "default"
                        }
                      >
                        {p.status.replaceAll("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {p.gateway_order_id && p.status !== "paid" && p.status !== "refunded" && (
                          <Button
                            variant="outline"
                            size="sm"
                            isLoading={busyId === p.id}
                            onClick={() => handleReconcile(p)}
                          >
                            Reconcile
                          </Button>
                        )}
                        {refundable && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => {
                              setRefundTarget(p);
                              setRefundAmount(
                                String(Number((Number(p.amount) - Number(p.refunded_amount)).toFixed(2)))
                              );
                              setRefundReason("");
                            }}
                          >
                            Refund
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Refund ${refundTarget?.bookings?.booking_reference ?? "payment"}`}
        description="Process a partial or full refund. Recorded in payment history and audit logs."
      >
        <div className="space-y-4">
          <Input
            label={`Refund amount (${refundTarget?.currency ?? "INR"})`}
            type="number"
            step="0.01"
            min="0.01"
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            className="tabular-nums"
          />
          <Input
            label="Refund reason"
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
            placeholder="e.g. Cancelled before pickup / late payment conflict"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setRefundTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={busyId === refundTarget?.id}
              disabled={Number(refundAmount) <= 0 || refundReason.trim().length === 0}
              onClick={handleRefund}
            >
              Confirm Refund
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
