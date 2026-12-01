import { EmptyState } from "@/components/shared/empty-state";

export const instant = false;

export default function CustomerBookingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">My Bookings</h1>
        <p className="text-sm text-muted">Track upcoming, active, and past vehicle rentals.</p>
      </div>
      <EmptyState
        title="No bookings yet"
        description="Booking creation and status tracking will be enabled in Phase 5."
      />
    </div>
  );
}
