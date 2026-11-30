import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ProviderOverviewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Provider Overview</h1>
        <p className="text-sm text-muted">
          Manage your verification application, rental shops, vehicles, and bookings.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Provider Onboarding</CardTitle>
          <CardDescription>Phase 2 module</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted">
          Provider application submission and multi-shop management will be implemented in Phase 2.
        </CardContent>
      </Card>
    </div>
  );
}
