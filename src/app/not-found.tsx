import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-4 py-16 text-foreground">
      <Card className="w-full max-w-md text-center shadow-sm">
        <CardHeader className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">404 — Not Found</p>
          <CardTitle className="text-2xl font-bold">Page or vehicle not found</CardTitle>
          <CardDescription>
            The page, rental shop, or vehicle you are looking for may have been removed or is no longer available.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href="/">
            <Button variant="outline">Back to Home</Button>
          </Link>
          <Link href="/search">
            <Button>Explore Vehicles</Button>
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
