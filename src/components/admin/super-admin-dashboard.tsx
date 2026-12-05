"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";

export interface SuperAdminDashboardProps {
  kpis: {
    totalProviders: number;
    recentProviders30d: number;
    pendingProviders: number;
    totalShops: number;
    activeShops: number;
    pendingShops: number;
    totalVehicles: number;
    moderatedVehicles: number;
    totalBookings: number;
    recentBookings30d: number;
    activeCustomers: number;
    openComplaints: number;
    suspendedUsers: number;
  };
  bookingTimestamps: Array<{ created_at: string; status: string }>;
  fleetByCategory: Array<{ category: string; count: number }>;
  providerQueue: Array<{
    id: string;
    business_name: string;
    business_email: string;
    verification_status: string;
    created_at: string;
    applicant_name: string;
  }>;
  vehicleQueue: Array<{
    id: string;
    title: string;
    unit_identifier: string;
    shop_name: string;
    is_active: boolean;
    is_moderated_disabled: boolean;
    created_at: string;
    thumbnail_url: string | null;
  }>;
  recentBookings: Array<{
    id: string;
    booking_reference: string;
    customer_name: string;
    customer_email: string;
    vehicle_title: string;
    shop_name: string;
    start_time: string;
    end_time: string;
    status: string;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    actor_name: string;
    created_at: string;
  }>;
}

type ChartRange = "7d" | "30d" | "90d";

const PAGE_SIZE = 5;

function statusBadgeVariant(
  status: string
): "default" | "success" | "warning" | "danger" | "info" | "accent" {
  if (status === "approved" || status === "confirmed") return "success";
  if (status === "active") return "accent";
  if (status === "pending" || status === "under_review") return "warning";
  if (
    status === "rejected" ||
    status === "suspended" ||
    status.startsWith("cancelled") ||
    status === "no_show"
  ) {
    return "danger";
  }
  return "default";
}

function buildChartBuckets(
  rows: Array<{ created_at: string }>,
  range: ChartRange
): { labels: string[]; counts: number[]; total: number; maxCount: number } {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const bucketCount = range === "7d" ? 7 : 10;
  const bucketDays = days / bucketCount;
  const nowMs = Date.now();
  const windowStartMs = nowMs - days * 86_400_000;

  const counts = new Array<number>(bucketCount).fill(0);
  let total = 0;

  for (const row of rows) {
    const ms = Date.parse(row.created_at);
    if (!Number.isFinite(ms) || ms < windowStartMs || ms > nowMs) continue;
    const idx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor((ms - windowStartMs) / (bucketDays * 86_400_000)))
    );
    counts[idx] += 1;
    total += 1;
  }

  const labels = counts.map((_, i) => {
    const d = new Date(windowStartMs + (i + 0.5) * bucketDays * 86_400_000);
    return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", timeZone: "Asia/Kolkata" });
  });

  const maxCount = Math.max(1, ...counts);
  return { labels, counts, total, maxCount };
}

/**
 * RENT&GO Super Admin Dashboard client view backed by real PostgreSQL metrics and queues.
 */
export function SuperAdminDashboard({
  kpis,
  bookingTimestamps,
  fleetByCategory,
  providerQueue,
  vehicleQueue,
  recentBookings,
  recentActivity,
}: SuperAdminDashboardProps) {
  const [chartRange, setChartRange] = useState<ChartRange>("30d");
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatusFilter, setBookingStatusFilter] = useState("all");
  const [bookingPage, setBookingPage] = useState(1);

  const chart = useMemo(
    () => buildChartBuckets(bookingTimestamps, chartRange),
    [bookingTimestamps, chartRange]
  );

  const peakCount = useMemo(() => Math.max(0, ...chart.counts), [chart.counts]);

  const statusDistribution = useMemo(() => {
    const counts = {
      completed: 0,
      active: 0,
      confirmed: 0,
      pending: 0,
      cancelled: 0,
    };
    for (const row of bookingTimestamps) {
      if (row.status === "completed") counts.completed += 1;
      else if (row.status === "active") counts.active += 1;
      else if (row.status === "confirmed") counts.confirmed += 1;
      else if (row.status === "pending") counts.pending += 1;
      else counts.cancelled += 1;
    }
    const total = Math.max(1, bookingTimestamps.length);
    return [
      { key: "Completed", count: counts.completed, pct: Math.round((counts.completed / total) * 100), color: "bg-primary" },
      { key: "Active", count: counts.active, pct: Math.round((counts.active / total) * 100), color: "bg-accent" },
      { key: "Confirmed", count: counts.confirmed, pct: Math.round((counts.confirmed / total) * 100), color: "bg-success" },
      { key: "Pending", count: counts.pending, pct: Math.round((counts.pending / total) * 100), color: "bg-warning" },
      { key: "Cancelled / Other", count: counts.cancelled, pct: Math.round((counts.cancelled / total) * 100), color: "bg-danger" },
    ];
  }, [bookingTimestamps]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return recentBookings.filter((b) => {
      if (bookingStatusFilter !== "all") {
        if (bookingStatusFilter === "cancelled") {
          if (
            !b.status.startsWith("cancelled") &&
            b.status !== "expired" &&
            b.status !== "no_show"
          ) {
            return false;
          }
        } else if (b.status !== bookingStatusFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${b.booking_reference} ${b.customer_name} ${b.customer_email} ${b.vehicle_title} ${b.shop_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recentBookings, bookingSearch, bookingStatusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const safePage = Math.min(bookingPage, totalPages);
  const paginatedBookings = filteredBookings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const prioritizedAlerts = [
    kpis.pendingProviders > 0 && {
      title: `${kpis.pendingProviders} pending provider application${kpis.pendingProviders === 1 ? "" : "s"}`,
      subtitle: "Verification queue awaiting review",
      href: "/admin/providers",
      action: "Review",
      dotClass: "bg-danger",
    },
    kpis.pendingShops > 0 && {
      title: `${kpis.pendingShops} pending rental shop${kpis.pendingShops === 1 ? "" : "s"}`,
      subtitle: "Location & delivery verification",
      href: "/admin/shops",
      action: "Inspect",
      dotClass: "bg-warning",
    },
    kpis.moderatedVehicles > 0 && {
      title: `${kpis.moderatedVehicles} moderated vehicle${kpis.moderatedVehicles === 1 ? "" : "s"}`,
      subtitle: "Currently disabled by moderation",
      href: "/admin/vehicles",
      action: "Inspect",
      dotClass: "bg-warning",
    },
    kpis.openComplaints > 0 && {
      title: `${kpis.openComplaints} unresolved complaint${kpis.openComplaints === 1 ? "" : "s"}`,
      subtitle: "Open or under review",
      href: "/admin/complaints",
      action: "Open",
      dotClass: "bg-danger",
    },
    kpis.suspendedUsers > 0 && {
      title: `${kpis.suspendedUsers} suspended account${kpis.suspendedUsers === 1 ? "" : "s"}`,
      subtitle: "Account access restricted",
      href: "/admin/users",
      action: "Check",
      dotClass: "bg-muted",
    },
  ].filter(Boolean) as Array<{
    title: string;
    subtitle: string;
    href: string;
    action: string;
    dotClass: string;
  }>;

  return (
    <div className="flex flex-col gap-5">
      {/* SECTION A — PAGE HEADER */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[32px] sm:leading-[38px]">
            Overview
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Monitor and manage RENT&amp;GO marketplace operations.
          </p>
        </div>

        <div className="inline-flex items-center self-start rounded-[6px] border border-border bg-surface p-0.5 sm:self-auto">
          {(["7d", "30d", "90d"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setChartRange(r)}
              className={cn(
                "rounded-[4px] px-2.5 py-1 text-xs font-semibold uppercase transition-colors",
                chartRange === r
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground"
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </section>

      {/* SECTION B — PLATFORM OVERVIEW (Structured 6-Column KPI Strip) */}
      <section
        aria-label="Platform overview metrics"
        className="grid grid-cols-2 divide-y divide-border rounded-lg border border-border bg-surface md:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0"
      >
        <Link
          href="/admin/providers"
          className="flex flex-col justify-between gap-2 p-3.5 transition-colors hover:bg-surface-low"
        >
          <span className="text-xs font-medium text-muted">Total Providers</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {kpis.totalProviders}
            </span>
            <span className="text-xs tabular-nums text-success">+{kpis.recentProviders30d} / 30d</span>
          </div>
        </Link>

        <Link
          href="/admin/providers"
          className="flex flex-col justify-between gap-2 p-3.5 transition-colors hover:bg-surface-low"
        >
          <span className="text-xs font-medium text-muted">Pending Applications</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {kpis.pendingProviders}
            </span>
            {kpis.pendingProviders > 0 && <Badge variant="accent">Review</Badge>}
          </div>
        </Link>

        <Link
          href="/admin/shops"
          className="flex flex-col justify-between gap-2 p-3.5 transition-colors hover:bg-surface-low"
        >
          <span className="text-xs font-medium text-muted">Total Rental Shops</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {kpis.totalShops}
            </span>
            <span className="text-xs tabular-nums text-muted">{kpis.activeShops} active</span>
          </div>
        </Link>

        <Link
          href="/admin/vehicles"
          className="flex flex-col justify-between gap-2 p-3.5 transition-colors hover:bg-surface-low"
        >
          <span className="text-xs font-medium text-muted">Total Vehicles</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {kpis.totalVehicles}
            </span>
            <span className="text-xs tabular-nums text-muted">
              {kpis.moderatedVehicles} moderated
            </span>
          </div>
        </Link>

        <Link
          href="/admin/bookings"
          className="flex flex-col justify-between gap-2 p-3.5 transition-colors hover:bg-surface-low"
        >
          <span className="text-xs font-medium text-muted">Total Bookings</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {kpis.totalBookings}
            </span>
            <span className="text-xs tabular-nums text-success">+{kpis.recentBookings30d} / 30d</span>
          </div>
        </Link>

        <Link
          href="/admin/users"
          className="flex flex-col justify-between gap-2 p-3.5 transition-colors hover:bg-surface-low"
        >
          <span className="text-xs font-medium text-muted">Active Customers</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {kpis.activeCustomers}
            </span>
            <span className="text-xs text-muted">Accounts</span>
          </div>
        </Link>
      </section>

      {/* SECTION C — BOOKING ACTIVITY (Volume Over Time + Status & Category Distribution) */}
      <section aria-label="Booking activity and distribution" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Booking Volume Over Time (8 cols) */}
        <div className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Booking volume over time</h2>
              <p className="mt-0.5 text-xs text-muted">
                Reservations created over the last {chartRange === "7d" ? "7 days" : chartRange === "30d" ? "30 days" : "90 days"}
              </p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-foreground">
              Period total: {chart.total} booking{chart.total === 1 ? "" : "s"}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 720 180"
              className="h-44 w-full min-w-[460px]"
              role="img"
              aria-label="Booking volume chart"
            >
              <line x1="36" y1="20" x2="710" y2="20" stroke="#E4E4E2" strokeWidth="1" />
              <line x1="36" y1="60" x2="710" y2="60" stroke="#E4E4E2" strokeWidth="1" />
              <line x1="36" y1="100" x2="710" y2="100" stroke="#E4E4E2" strokeWidth="1" />
              <line x1="36" y1="140" x2="710" y2="140" stroke="#E4E4E2" strokeWidth="1" />

              <text x="28" y="24" textAnchor="end" fill="#5C5C5A" fontSize="11">
                {chart.maxCount}
              </text>
              <text x="28" y="84" textAnchor="end" fill="#5C5C5A" fontSize="11">
                {Math.round(chart.maxCount / 2)}
              </text>
              <text x="28" y="144" textAnchor="end" fill="#5C5C5A" fontSize="11">
                0
              </text>

              {chart.counts.map((count, index) => {
                const slotWidth = 650 / chart.counts.length;
                const barWidth = Math.min(36, Math.max(18, slotWidth * 0.52));
                const x = 48 + index * slotWidth + (slotWidth - barWidth) / 2;
                const barHeight = count > 0 ? Math.max(6, Math.round((count / chart.maxCount) * 116)) : 2;
                const y = 140 - barHeight;
                const isPeak = count > 0 && count === peakCount;

                return (
                  <g key={chart.labels[index]}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx="2"
                      fill={isPeak ? "#C3F832" : count > 0 ? "#292928" : "#E4E4E2"}
                      stroke={isPeak ? "#292928" : "none"}
                      strokeWidth={isPeak ? "1" : "0"}
                    />
                    {(index === 0 ||
                      index === Math.floor(chart.counts.length / 2) ||
                      index === chart.counts.length - 1) && (
                      <text
                        x={x + barWidth / 2}
                        y="164"
                        textAnchor="middle"
                        fill={index === chart.counts.length - 1 ? "#292928" : "#5C5C5A"}
                        fontSize="11"
                        fontWeight={index === chart.counts.length - 1 ? "600" : "400"}
                      >
                        {chart.labels[index]}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-3 text-xs text-muted">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-primary" />
                Intervals
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] border border-primary bg-accent" />
                Peak ({peakCount} booking{peakCount === 1 ? "" : "s"})
              </span>
            </div>
            <Link href="/admin/bookings" className="font-semibold text-foreground hover:underline">
              Open Booking Oversight &rarr;
            </Link>
          </div>
        </div>

        {/* Status Distribution & Fleet by Category (4 cols) */}
        <div className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-5 lg:col-span-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Status distribution</h2>
            <p className="mt-0.5 text-xs text-muted">Booking lifecycle breakdown</p>

            <div className="mt-4 flex h-3 w-full overflow-hidden rounded-[4px] border border-border bg-surface-muted">
              {statusDistribution.map((seg) =>
                seg.count > 0 ? (
                  <div
                    key={seg.key}
                    className={cn("h-full", seg.color)}
                    style={{ width: `${Math.max(4, seg.pct)}%` }}
                    title={`${seg.key}: ${seg.count} (${seg.pct}%)`}
                  />
                ) : null
              )}
            </div>

            <ul className="mt-3 space-y-1.5 text-xs">
              {statusDistribution.map((seg) => (
                <li key={seg.key} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-foreground">
                    <span className={cn("h-2 w-2 rounded-full", seg.color)} />
                    {seg.key}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {seg.count} ({seg.pct}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-border pt-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">Fleet by category</span>
              <span className="tabular-nums text-muted">{kpis.totalVehicles} units</span>
            </div>
            {fleetByCategory.length === 0 ? (
              <p className="text-xs text-muted">No vehicles registered yet.</p>
            ) : (
              <div className="space-y-1.5">
                {fleetByCategory.map((item) => (
                  <div
                    key={item.category}
                    className="flex items-center justify-between rounded-[6px] border border-border bg-background px-2.5 py-1.5 text-xs"
                  >
                    <span className="capitalize text-muted">{item.category}</span>
                    <span className="font-semibold tabular-nums text-foreground">{item.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION D (PROVIDER VERIFICATION QUEUE) + SECTION G (OPERATIONAL ALERTS) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section className="overflow-hidden rounded-lg border border-border bg-surface lg:col-span-8">
          <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3.5">
            <div>
              <h2 className="text-base font-semibold text-foreground">Provider verification queue</h2>
              <p className="text-xs text-muted">Review submitted business registrations and documents</p>
            </div>
            <Link
              href="/admin/providers"
              className="shrink-0 text-xs font-semibold text-foreground hover:underline"
            >
              Manage all &rarr;
            </Link>
          </div>

          {providerQueue.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No provider applications"
                description="Submitted provider onboarding applications will appear here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background text-muted">
                    <th className="px-4 py-2.5 font-semibold">Applicant / Business</th>
                    <th className="px-3 py-2.5 font-semibold">Submitted</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {providerQueue.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-low/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-foreground">{p.business_name}</p>
                        <p className="text-muted">
                          {p.applicant_name} · {p.business_email}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-muted">
                        {formatDateTime(p.created_at)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={statusBadgeVariant(p.verification_status)}>
                          {p.verification_status.replaceAll("_", " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link href="/admin/providers">
                          <Button variant="primary" size="sm">
                            Review
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-surface lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
            <h2 className="text-base font-semibold text-foreground">Operational alerts</h2>
            <Badge variant={prioritizedAlerts.length > 0 ? "accent" : "default"}>
              {prioritizedAlerts.length} active
            </Badge>
          </div>
          {prioritizedAlerts.length === 0 ? (
            <div className="p-5 text-xs text-muted">
              No pending escalations or open operational alerts.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {prioritizedAlerts.map((alert) => (
                <li key={alert.title} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", alert.dotClass)} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">{alert.title}</p>
                      <p className="truncate text-[11px] text-muted">{alert.subtitle}</p>
                    </div>
                  </div>
                  <Link
                    href={alert.href}
                    className="shrink-0 text-xs font-semibold text-foreground underline"
                  >
                    {alert.action}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* SECTION E (VEHICLE MODERATION) + SECTION H (RECENT ADMINISTRATIVE ACTIVITY) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section className="overflow-hidden rounded-lg border border-border bg-surface lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3.5">
            <div>
              <h2 className="text-base font-semibold text-foreground">Vehicle moderation</h2>
              <p className="text-xs text-muted">Latest listings &amp; moderation status</p>
            </div>
            <Link
              href="/admin/vehicles"
              className="shrink-0 text-xs font-semibold text-foreground hover:underline"
            >
              All vehicles &rarr;
            </Link>
          </div>

          {vehicleQueue.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No vehicles listed"
                description="Provider vehicles will appear here for moderation."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background text-muted">
                    <th className="px-4 py-2.5 font-semibold">Vehicle</th>
                    <th className="px-3 py-2.5 font-semibold">Shop</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {vehicleQueue.map((v) => (
                    <tr key={v.id} className="hover:bg-surface-low/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-10 shrink-0 overflow-hidden rounded-[4px] border border-border bg-surface-muted">
                            {v.thumbnail_url ? (
                              <img
                                src={v.thumbnail_url}
                                alt={v.title}
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">{v.title}</p>
                            <p className="text-[11px] text-muted">{v.unit_identifier}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-muted">{v.shop_name}</td>
                      <td className="px-3 py-3">
                        {v.is_moderated_disabled ? (
                          <Badge variant="danger">Moderated</Badge>
                        ) : v.is_active ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="default">Inactive</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link href="/admin/vehicles">
                          <Button variant="outline" size="sm">
                            Inspect
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-surface lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
            <h2 className="text-base font-semibold text-foreground">
              Recent administrative activity
            </h2>
            <Link
              href="/admin/activity"
              className="shrink-0 text-xs font-semibold text-foreground hover:underline"
            >
              Audit logs
            </Link>
          </div>
          {recentActivity.length === 0 ? (
            <div className="p-5 text-xs text-muted">No administrative actions recorded yet.</div>
          ) : (
            <ul className="divide-y divide-border">
              {recentActivity.map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {log.action} · {log.entity_type}
                    </p>
                    <p className="truncate text-[11px] text-muted">By {log.actor_name}</p>
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted">
                    {formatDateTime(log.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* SECTION F — RECENT BOOKINGS (Full-Width Operational Table with Search, Filters & Pagination) */}
      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-foreground">Recent bookings</h2>
            <p className="text-xs text-muted">Live reservation activity across RENT&amp;GO shops</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              type="search"
              placeholder="Search ref, customer, vehicle..."
              value={bookingSearch}
              onChange={(e) => {
                setBookingSearch(e.target.value);
                setBookingPage(1);
              }}
              className="h-9 w-56 text-xs"
            />
            <select
              aria-label="Filter bookings by status"
              value={bookingStatusFilter}
              onChange={(e) => {
                setBookingStatusFilter(e.target.value);
                setBookingPage(1);
              }}
              className="h-9 rounded-[6px] border border-border bg-surface px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="all">Status: All</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled / Closed</option>
            </select>
          </div>
        </div>

        {paginatedBookings.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No bookings match your search"
              description="Clear your booking reference or status filter to view recent reservations."
              action={
                (bookingSearch || bookingStatusFilter !== "all") && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setBookingSearch("");
                      setBookingStatusFilter("all");
                      setBookingPage(1);
                    }}
                  >
                    Reset filters
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background text-muted">
                  <th className="px-4 py-2.5 font-semibold">Booking Reference</th>
                  <th className="px-3 py-2.5 font-semibold">Customer</th>
                  <th className="px-3 py-2.5 font-semibold">Vehicle</th>
                  <th className="px-3 py-2.5 font-semibold">Rental Shop</th>
                  <th className="px-3 py-2.5 font-semibold">Rental Period</th>
                  <th className="px-4 py-2.5 font-semibold">Booking Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-surface-low/60">
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold tabular-nums text-foreground">
                      {b.booking_reference}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-foreground">
                      {b.customer_name}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-foreground">
                      {b.vehicle_title}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{b.shop_name}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-muted">
                      {formatDateTime(b.start_time)} &ndash; {formatDateTime(b.end_time)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge variant={statusBadgeVariant(b.status)}>
                        {b.status.replaceAll("_", " ")}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between gap-4 border-t border-border bg-background px-5 py-3 text-xs text-muted">
          <span className="tabular-nums">
            Showing {filteredBookings.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}&ndash;
            {Math.min(safePage * PAGE_SIZE, filteredBookings.length)} of {filteredBookings.length}{" "}
            recent bookings
          </span>
          <div className="inline-flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setBookingPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setBookingPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
