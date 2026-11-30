import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminOverviewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Admin Console</h1>
        <p className="text-sm text-muted">
          Verify providers and shops, moderate listings, and oversee bookings and complaints.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Verification &amp; Governance Queues</CardTitle>
          <CardDescription>Phases 2 &amp; 6 modules</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted">
          Provider/shop verification queues and operational oversight tools will be connected in
          upcoming phases.
        </CardContent>
      </Card>
    </div>
  );
}
